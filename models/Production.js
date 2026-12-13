const mongoose = require("mongoose");
const crypto = require("crypto");

const productionSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ["match", "studio"],
      required: true,
    },
    status: {
      type: String,
      enum: ["draft", "live", "done"],
      default: "draft",
    },
    shareToken: {
      type: String,
      unique: true,
      default: () => crypto.randomBytes(4).toString("hex"), // Token فريد للجمهور
    },
    currentSource: {
      type: String,
      default: null, // سيحفظ CAM1 أو CAM2 إلخ
    },
    startedAt: {
      type: Date,
      default: null,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Production", productionSchema);