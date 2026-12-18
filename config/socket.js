const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const Production = require("../models/Production");
const TakeLog = require("../models/TakeLog");
const Source = require("../models/Source");

const roomState = new Map();

function fallbackState(production, src) {
    return {
        pgmSourceId: src._id,
        videoUrl: src.videoUrl,
        name: src.name,
        status: src.status,
        currentTime: production.programMediaTime || 0,
        playbackRate: 1,
        isPlaying: true,
        transitionType: "CUT",
        updatedAt: production.programStartedAt
            ? new Date(production.programStartedAt).getTime()
            : Date.now(),
    };
}

function withServerTime(state) {
    return { ...state, serverTime: Date.now() };
}

function setupSocket(server) {
    const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean);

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

    // Viewer namespace (public, read-only)
    const viewerNs = io.of("/viewer");

    viewerNs.on("connection", (socket) => {
        socket.on("join_room", async (shareToken) => {
            try {
                if (!shareToken || typeof shareToken !== "string") return;

                const production = await Production.findOne({ shareToken }).populate("pgmSourceId");
                if (!production) return socket.emit("room_error", { message: "Invalid link" });

                socket.join(shareToken);

                // Prefer cached state; fall back to DB after server restart
                let state = roomState.get(shareToken);
                if (!state && production.pgmSourceId) {
                    state = fallbackState(production, production.pgmSourceId);
                }

                if (state) {
                    socket.emit("pgm_change", withServerTime(state));
                }
            } catch (err) {
                console.error("join_room error:", err);
            }
        });
    });

    // Control namespace (authenticated director only)
    const controlNs = io.of("/control");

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
        socket.on("join_control", async ({ shareToken }) => {
            try {
                if (!shareToken) return;

                const production = await Production.findOne({ shareToken }).populate("pgmSourceId");
                if (!production) return socket.emit("control_error", { message: "Production not found" });

                const userId = socket.data.user?.id || socket.data.user?._id;
                if (production.owner && production.owner.toString() !== String(userId)) {
                    return socket.emit("control_error", {
                        message: "Not authorized for this production",
                    });
                }

                socket.join(shareToken);
                socket.data.shareToken = shareToken;

                let state = roomState.get(shareToken);
                if (!state && production.pgmSourceId?.videoUrl) {
                    state = fallbackState(production, production.pgmSourceId);
                }
                if (state) socket.emit("pgm_change", withServerTime(state));
            } catch (err) {
                socket.emit("control_error", { message: "Failed to join control room" });
            }
        });

        socket.on("set_pvw", async ({ productionId, sourceId }) => {
            try {
                if (!productionId || !sourceId) return;

                const production = await Production.findById(productionId);
                const userId = socket.data.user?._id || socket.data.user?.id;
                if (!production || production.owner.toString() !== userId?.toString()) {
                    return socket.emit("control_error", { message: "Not authorized." });
                }

                const source = await Source.findOne({ _id: sourceId, production: productionId });
                if (!source) {
                    return socket.emit("control_error", { message: "Source not found." });
                }

                await Production.updateOne(
                    { _id: productionId },
                    { $set: { pvwSourceId: sourceId } }
                );
            } catch (err) {
                console.error("set_pvw error:", err);
            }
        });

        const handleProgramSwitch = async (socket, payload, type = "CUT") => {
            const takenAt = Date.now();
            try {
                const {
                    productionId,
                    sourceId,
                    currentTime = 0,
                    playbackRate = 1,
                    isPlaying = true,
                } = payload || {};
                if (!productionId || !sourceId) return;

                const production = await Production.findById(productionId);
                const userId = socket.data.user?._id || socket.data.user?.id;
                if (!production || production.owner.toString() !== userId?.toString()) {
                    return socket.emit("control_error", { message: "Not authorized." });
                }

                const source = await Source.findOne({ _id: sourceId, production: productionId });
                if (!source) {
                    return socket.emit("control_error", {
                        message: "Source not found in this production.",
                    });
                }

                const previousState = roomState.get(production.shareToken);

                const [log] = await Promise.all([
                    TakeLog.create({
                        production: productionId,
                        source: sourceId,
                        performedBy: userId,
                        action: type,
                    }),
                    Production.updateOne(
                        { _id: productionId },
                        {
                            pgmSourceId: sourceId,
                            programStartedAt: new Date(takenAt),
                            programMediaTime: currentTime,
                        }
                    ),
                ]);

                const state = {
                    pgmSourceId: sourceId,
                    videoUrl: source.videoUrl,
                    name: source.name,
                    status: source.status,
                    currentTime,
                    playbackRate,
                    isPlaying,
                    transitionType: type,
                    transitionDuration: type === "AUTO" ? 1000 : 0,
                    previousVideoUrl:
                        type === "AUTO" ? previousState?.videoUrl || null : null,
                    previousSourceId:
                        type === "AUTO" ? previousState?.pgmSourceId || null : null,
                    previousCurrentTime:
                        type === "AUTO" ? previousState?.currentTime ?? 0 : 0,
                    previousPlaybackRate:
                        type === "AUTO" ? previousState?.playbackRate ?? 1 : 1,
                    previousIsPlaying:
                        type === "AUTO" ? previousState?.isPlaying !== false : false,
                    previousUpdatedAt:
                        type === "AUTO" ? previousState?.updatedAt ?? takenAt : null,
                    updatedAt: takenAt,
                };

                roomState.set(production.shareToken, state);
                const message = withServerTime(state);
                viewerNs.to(production.shareToken).emit("pgm_change", message);
                socket.emit("pgm_change", message);
                socket.emit("take_logged", log);
            } catch (err) {
                console.error("handleProgramSwitch error:", err);
                socket.emit("control_error", { message: "Failed to process switch." });
            }
        };

        socket.on("cut_pgm", (payload) => handleProgramSwitch(socket, payload, "CUT"));
        socket.on("auto_pgm", (payload) => handleProgramSwitch(socket, payload, "AUTO"));

        socket.on("pgm_sync", async (payload) => {
            try {
                const {
                    productionId,
                    sourceId,
                    currentTime = 0,
                    playbackRate = 1,
                    isPlaying = true,
                } = payload || {};
                if (!productionId || !sourceId) return;

                const production = await Production.findById(productionId);
                const userId = socket.data.user?._id || socket.data.user?.id;
                if (!production || production.owner.toString() !== userId?.toString()) {
                    return socket.emit("control_error", { message: "Not authorized." });
                }

                const currentState = roomState.get(production.shareToken);
                if (!currentState || String(currentState.pgmSourceId) !== String(sourceId)) {
                    return;
                }

                const syncedAt = Date.now();
                const nextState = {
                    ...currentState,
                    currentTime,
                    playbackRate,
                    isPlaying,
                    transitionType: "CUT",
                    transitionDuration: 0,
                    previousVideoUrl: null,
                    previousSourceId: null,
                    updatedAt: syncedAt,
                };

                roomState.set(production.shareToken, nextState);
                await Production.updateOne(
                    { _id: productionId },
                    { $set: { programMediaTime: currentTime } }
                );

                const message = withServerTime(nextState);
                viewerNs.to(production.shareToken).emit("pgm_change", message);
                socket.emit("pgm_change", message);
            } catch (err) {
                console.error("pgm_sync error:", err);
            }
        });
    });

    return io;
}

module.exports = setupSocket;