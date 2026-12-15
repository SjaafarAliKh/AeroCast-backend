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
            default: () => crypto.randomBytes(4).toString("hex"),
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
    },
    { timestamps: true }
);

module.exports = mongoose.model("Production", productionSchema);