const mongoose = require("mongoose");

async function connectToDB() {
  try {
    const connection = await mongoose.connect(process.env.MONGODB_URI);
    console.log(`Connected to DB: ${connection.connection.name}`);
  } catch (error) {
    console.log("Database connection error:", error);
    process.exit(1);
  }
}

module.exports = connectToDB;