const express = require("express");
const dotenv = require("dotenv").config();
const cors = require("cors");
const helmet = require("helmet");
const http = require("http");
const connectToDB = require("./config/db");
const setupSocket = require("./config/socket");

const { authLimiter, standardLimiter } = require("./middleware/rateLimiters");

const authRoutes = require("./routes/auth.routes");
const productionRoutes = require("./routes/production.routes");
const sourceRoutes = require("./routes/source.routes");
const takeLogRoutes = require("./routes/takeLog.routes");

if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is required");


const app = express();
app.set("trust proxy", 1); // behind Render's proxy
app.use(helmet({ contentSecurityPolicy: false })); // CSP off to allow media/websocket


const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
  })
);

app.use(express.json());

app.get("/health", (req, res) => res.status(200).json({ status: "ok" }));
app.get("/", (req, res) => res.json({ message: "AeroCast API is running" }));

// Rate limiters
app.use(standardLimiter);
app.use("/auth/sign-in", authLimiter);
app.use("/auth/sign-up", authLimiter);


app.use("/auth", authRoutes);
app.use("/productions", productionRoutes);
app.use(sourceRoutes);
app.use(takeLogRoutes);


async function startServer() {
  try {
    await connectToDB();

    const server = http.createServer(app);
    const io = setupSocket(server);
    app.set("io", io);

    const PORT = process.env.PORT || 3000;
    server.listen(PORT, () => console.log(`AeroCast running on port ${PORT}`)
    );
  } catch (error) {
    console.error("Failed to start server:", error.message);
  }
}

startServer();