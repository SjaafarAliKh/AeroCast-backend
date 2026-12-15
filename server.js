const express = require("express");
const dotenv = require("dotenv").config();
const cors = require("cors");
const http = require("http");
const connectToDB = require("./config/db");
const setupSocket = require("./config/socket");

const authRoutes = require("./routes/auth.routes");
const productionRoutes = require("./routes/production.routes");
const sourceRoutes = require("./routes/source.routes");


const app = express();

app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:5173",
  credentials: true,
})
);
app.use(express.json());

app.use("/auth", authRoutes);
app.use("/productions", productionRoutes);
app.use(sourceRoutes);

app.get("/", (req, res) => res.json({ message: "AeroCast API is running" }));

async function startServer() {
  try {
    await connectToDB();

    const server = http.createServer(app);
    const io = setupSocket(server);
    app.set("io", io);

    const PORT = process.env.PORT || 3000;
    server.listen(PORT, () =>
      console.log(`AeroCast running on port ${PORT}`)
    );
  } catch (error) {
    console.error("Failed to start server:", error.message);
  }
}

startServer();