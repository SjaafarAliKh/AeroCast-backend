const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const Production = require("../models/Production");
const TakeLog = require("../models/TakeLog");
const Source = require("../models/Source");

// In-memory store mapping shareToken -> latest PGM broadcast state for late joiners
const roomState = new Map();

function setupSocket(server) {
    const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean);

    // Initialize Socket.io server with CORS matching the frontend origin
    const io = new Server(server, {
        cors: {
            origin: (origin, callback) => {
                if (!origin || allowedOrigins.includes(origin)) {
                    return callback(null, true);
                }
                return callback(new Error(`Socket CORS blocked for origin: ${origin}`));
            },
            methods: ["GET", "POST"],
        },
    });

    // =====================================================================
    // VIEWER NAMESPACE (public, read-only)
    // =====================================================================
    const viewerNs = io.of("/viewer");

    viewerNs.on("connection", (socket) => {
        /**
         * Viewer joins a room identified by shareToken.
         * Immediately receives the current PGM state if one exists (late-joiner support).
         */
        socket.on("join_room", (shareToken) => {
            if (!shareToken || typeof shareToken !== "string") return;

            socket.join(shareToken);

            const state = roomState.get(shareToken);
            if (state) {
                // Send the current PGM state to the late joiner
                socket.emit("pgm_change", state);
            }
        });

        // Viewers cannot send control events. Any other event is ignored.
    });

    // =====================================================================
    // CONTROL NAMESPACE (authenticated Director only)
    // =====================================================================
    const controlNs = io.of("/control");

    /**
     * Authentication middleware for /control namespace.
     * Extracts the JWT from the handshake auth or Authorization header and verifies it.
     */
    controlNs.use((socket, next) => {
        const rawToken =
            socket.handshake.auth?.token ||
            socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, "");

        if (!rawToken) return next(new Error("Authentication token required"));

        try {
            const decoded = jwt.verify(rawToken, process.env.JWT_SECRET);
            socket.data.user = decoded;
            return next();
        } catch (err) {
            return next(new Error("Invalid or expired token"));
        }
    });

    controlNs.on("connection", (socket) => {
        /**
         * Director joins a control room by shareToken.
         * Verifies that the production exists and that the connected user owns it.
         */
        socket.on("join_control", async ({ shareToken }) => {
            try {
                if (!shareToken) return;

                const production = await Production.findOne({ shareToken });
                if (!production) {
                    return socket.emit("control_error", { message: "Production not found" });
                }

                const userId = socket.data.user?.id || socket.data.user?._id;
                if (production.owner && production.owner.toString() !== String(userId)) {
                    return socket.emit("control_error", {
                        message: "Not authorized for this production",
                    });
                }

                socket.join(shareToken);
                socket.data.shareToken = shareToken;
            } catch (err) {
                socket.emit("control_error", { message: "Failed to join control room" });
            }
        });

        /**
         * Common handler for switching the Program source (CUT or AUTO).
         * Verifies ownership & source, records TakeLog, updates Production, and broadcasts PGM.
         */
        const handleProgramSwitch = async (socket, payload, type = "CUT") => {
            try {
                const {
                    productionId,
                    sourceId,
                    currentTime = 0,
                    playbackRate = 1,
                    isPlaying = true,
                } = payload || {};
                if (!productionId || !sourceId) return;

                // 1. Verify production exists and belongs to the authenticated user
                const production = await Production.findById(productionId);
                const userId = socket.data.user?._id || socket.data.user?.id;
                if (!production || production.owner.toString() !== userId?.toString()) {
                    return socket.emit("control_error", { message: "Not authorized." });
                }

                // 2. Verify the selected source belongs to this production
                const source = await Source.findOne({ _id: sourceId, production: productionId });
                if (!source) {
                    return socket.emit("control_error", {
                        message: "Source not found in this production.",
                    });
                }

                // 3. Record TakeLog entry and update active PGM state on Production
                const [log] = await Promise.all([
                    TakeLog.create({
                        production: productionId,
                        source: sourceId,
                        performedBy: userId,
                        action: type,
                    }),
                    Production.updateOne(
                        { _id: productionId },
                        { pgmSourceId: sourceId, programStartedAt: new Date() }
                    ),
                ]);

                // 4. Build broadcast state payload for viewers and late joiners
                const state = {
                    pgmSourceId: sourceId,
                    videoUrl: source.videoUrl,
                    name: source.name,
                    currentTime,
                    playbackRate,
                    isPlaying,
                    transitionType: type,
                    updatedAt: Date.now(),
                };

                // 5. Cache latest room state and emit PGM switch to viewers in this room
                roomState.set(production.shareToken, state);
                viewerNs.to(production.shareToken).emit("pgm_change", state);

                // 6. Confirm take log creation back to the director
                socket.emit("take_logged", log);
            } catch (err) {
                console.error("handleProgramSwitch error:", err);
                socket.emit("control_error", { message: "Failed to process switch." });
            }
        };

        // Instant cut from PVW to PGM
        socket.on("cut_pgm", (payload) => handleProgramSwitch(socket, payload, "CUT"));

        // Timed auto transition from PVW to PGM
        socket.on("auto_pgm", (payload) => handleProgramSwitch(socket, payload, "AUTO"));
    });

    return io;
}

module.exports = setupSocket;