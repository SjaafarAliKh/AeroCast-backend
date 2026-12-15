const mongoose = require('mongoose');

const sourceSchema = new mongoose.Schema(
  {
    production: { type: mongoose.Schema.Types.ObjectId, ref: 'Production', required: true },
    name: { type: String, required: true, trim: true }, // CAM1, CAM2, EVS Replay
    videoUrl: { type: String, required: true, trim: true },
    type: { type: String, enum: ['camera', 'replay', 'graphics'], default: 'camera' },
    status: { type: String, enum: ['ok', 'down'], default: 'ok' },
  },
  { timestamps: true }
);

sourceSchema.index({ production: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('Source', sourceSchema);