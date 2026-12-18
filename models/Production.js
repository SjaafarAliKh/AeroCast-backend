const mongoose = require("mongoose");
const crypto = require("crypto");

const productionSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
        },
        status: {
            type: String,
            enum: ["draft", "live", "ended"],
            default: "draft",
        },
        shareToken: {
            type: String,
            unique: true,
            default: () => crypto.randomBytes(12).toString("base64url"),
        },
        owner: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        pgmSourceId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Source",
            default: null,
        },
        pvwSourceId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Source",
            default: null,
        },
        programStartedAt: {
            type: Date,
            default: null,
        },
        // Media position, in seconds, at the moment Program was taken
        programMediaTime: {
            type: Number,
            default: 0,
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model("Production", productionSchema);