const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const Production = require("../models/Production");

const roomState = new Map();

function setupSocket(server) {
    // Initialize Socket.io server with CORS matching the frontend origin
    const io = new Server(server, {
        cors: {
            origin: process.env.CLIENT_URL || "http://localhost:5173",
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
         * Updates the room state and broadcasts the new PGM to all viewers in that room.
         */
        const handleProgramSwitch = (socket, payload, type = "CUT", durationMs = 0) => {
            const shareToken = payload?.shareToken || socket.data.shareToken;
            const {
                sourceId,
                videoUrl,
                name,
                currentTime = 0,
                playbackRate = 1,
                isPlaying = true,
            } = payload || {};

            if (!shareToken || !sourceId) return;

            const prev = roomState.get(shareToken) || {};

            const state = {
                ...prev,
                pgmSourceId: sourceId,
                videoUrl: videoUrl ?? prev.videoUrl ?? "",
                name: name ?? prev.name ?? "",
                currentTime,
                playbackRate,
                isPlaying,
                transitionType: type,
                durationMs,
                updatedAt: Date.now(),
            };

            roomState.set(shareToken, state);

            // Broadcast the new PGM state to all viewers in this room only
            viewerNs.to(shareToken).emit("pgm_change", state);
        };

        // Instant cut from PVW to PGM
        socket.on("cut_pgm", (payload) =>
            handleProgramSwitch(socket, payload, "CUT", 0)
        );

        // Timed auto transition (defaults to 800ms)
        socket.on("auto_pgm", (payload) =>
            handleProgramSwitch(socket, payload, "AUTO", payload?.durationMs || 800)
        );

        /**
         * Synchronize playback metadata (currentTime, playbackRate, isPlaying).
         * Used for replay slow-motion and to keep late joiners in sync.
         */
        socket.on("sync_playback", (payload) => {
            const shareToken = payload?.shareToken || socket.data.shareToken;
            if (!shareToken) return;

            const prev = roomState.get(shareToken);
            if (!prev) return;

            const updated = {
                ...prev,
                currentTime:
                    typeof payload.currentTime === "number" ? payload.currentTime : prev.currentTime,
                playbackRate:
                    typeof payload.playbackRate === "number" ? payload.playbackRate : prev.playbackRate,
                isPlaying:
                    typeof payload.isPlaying === "boolean" ? payload.isPlaying : prev.isPlaying,
                updatedAt: Date.now(),
            };

            roomState.set(shareToken, updated);

            // Push only the playback fields to viewers
            viewerNs.to(shareToken).emit("playback_sync", {
                pgmSourceId: updated.pgmSourceId,
                currentTime: updated.currentTime,
                playbackRate: updated.playbackRate,
                isPlaying: updated.isPlaying,
                updatedAt: updated.updatedAt,
            });
        });
    });

    return io;
}

module.exports = setupSocket;