const Production = require('../models/Production');
const Source = require('../models/Source');

// Helper: verify production exists and belongs to the user
async function getOwnedProduction(productionId, userId) {
  const production = await Production.findById(productionId);
  if (!production) return { error: 404, message: 'Production not found.' };
  if (production.owner.toString() !== userId.toString()) return { error: 403, message: 'Not your production.' };
  return { production };
}

// Central error handler for source operations
function handleError(err, res) {
  if (err.name === 'ValidationError') return res.status(400).json({ message: err.message });
  if (err.code === 11000) return res.status(409).json({ message: 'A source with this name already exists.' });
  return res.status(500).json({ message: 'Server error' });
}

// CREATE
exports.createSource = async (req, res) => {
  try {
    const { error, message, production } = await getOwnedProduction(req.params.productionId, req.user._id);
    if (error) return res.status(error).json({ message });

    const { name, videoUrl, type } = req.body;
    const source = await Source.create({ production: production._id, name, videoUrl, type });

    res.status(201).json(source);
  } catch (err) {
    handleError(err, res);
  }
};

// READ (all sources for a production)
exports.getSources = async (req, res) => {
  try {
    const { error, message, production } = await getOwnedProduction(req.params.productionId, req.user._id);
    if (error) return res.status(error).json({ message });

    const sources = await Source.find({ production: production._id }).sort({ createdAt: 1 });
    res.json(sources);
  } catch (err) { handleError(err, res); }
};

// UPDATE
exports.updateSource = async (req, res) => {
  try {
    const source = await Source.findById(req.params.sourceId);
    if (!source) return res.status(404).json({ message: "Source not found." });

    const { error, message } = await getOwnedProduction(source.production, req.user._id);
    if (error) return res.status(error).json({ message });

    // Only update fields that were actually sent
    const { name, videoUrl, type, status } = req.body;
    const updates = Object.fromEntries(
      Object.entries({ name, videoUrl, type, status }).filter(([, v]) => v !== undefined)
    );

    Object.assign(source, updates);
    await source.save();

    if (status !== undefined) {
      const production = await Production.findById(source.production);
      if (production && production.pgmSourceId?.toString() === source._id.toString()) {
        const io = req.app.get("io");
        if (io) {
          io.of("/viewer").to(production.shareToken).emit("pgm_status", { status });
        }
      }
    }

    res.json(source);
  } catch (err) {
    handleError(err, res);
  }
};

// DELETE (clear dangling PGM/PVW references)
exports.deleteSource = async (req, res) => {
  try {
    const source = await Source.findById(req.params.sourceId);
    if (!source) return res.status(404).json({ message: 'Source not found.' });

    const { error, message } = await getOwnedProduction(source.production, req.user._id);
    if (error) return res.status(error).json({ message });

    const production = await Production.findById(source.production);

    // Clear dangling references from Production if this source is on air
    await Production.updateOne(
      { _id: source.production, pgmSourceId: source._id },
      { $set: { pgmSourceId: null } }
    );
    await Production.updateOne(
      { _id: source.production, pvwSourceId: source._id },
      { $set: { pvwSourceId: null } }
    );

    if (production && production.pgmSourceId?.toString() === source._id.toString()) {
      const io = req.app.get("io");
      if (io) {
        io.of("/viewer").to(production.shareToken).emit("pgm_status", { status: "down" });
      }
    }

    await source.deleteOne();
    res.json({ message: 'Source deleted.' });
  } catch (err) {
    handleError(err, res);
  }
};