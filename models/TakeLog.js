const mongoose = require("mongoose");

const takeLogSchema = new mongoose.Schema(
    {
        production: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Production",
            required: true
        },
        source: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Source",
            required: true
        },
        performedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        action: {
            type: String,
            enum: ["CUT", "AUTO"],
            required: true
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model("TakeLog", takeLogSchema);