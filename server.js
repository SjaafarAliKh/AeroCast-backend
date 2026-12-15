const express = require("express");
const dotenv = require("dotenv").config();
const cors = require("cors");
const authRoutes = require("./routes/auth.routes");
const connectToDB = require("./config/db");
const productionRoutes = require("./routes/production.routes");
const sourceRoutes = require("./routes/source.routes");


const app = express();

// Middleware
app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json());
app.use("/auth", authRoutes);
app.use("/productions", productionRoutes);
app.use(sourceRoutes);

// Test Route
app.get("/", (req, res) => res.json({ message: "AeroCast API is running" }));

// Start Server
async function startServer() {
  await connectToDB();
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`AeroCast running on port ${PORT}`));
}

startServer();