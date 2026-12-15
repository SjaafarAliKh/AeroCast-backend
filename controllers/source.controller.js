const Production = require('../models/Production');
const Source = require('../models/Source');

async function getOwnedProduction(productionId, userId) {
  const production = await Production.findById(productionId);
  if (!production) return { error: 404, message: 'Production not found.' };
  if (production.owner.toString() !== userId.toString()) return { error: 403, message: 'Not your production.' };
  return { production };
}

function handleError(err, res) {
  if (err.name === 'ValidationError') return res.status(400).json({ message: err.message });
  if (err.code === 11000) return res.status(409).json({ message: 'A source with this name already exists.' });
  return res.status(500).json({ message: 'Server error' });
}

exports.createSource = async (req, res) => {
  try {
    const { error, message, production } = await getOwnedProduction(req.params.productionId, req.user._id);
    if (error) return res.status(error).json({ message });
    
    const { name, videoUrl, type } = req.body;
    const source = await Source.create({ production: production._id, name, videoUrl, type });
    res.status(201).json(source);
  } catch (err) { handleError(err, res); }
};

exports.getSources = async (req, res) => {
  try {
    const { error, message, production } = await getOwnedProduction(req.params.productionId, req.user._id);
    if (error) return res.status(error).json({ message });
    
    const sources = await Source.find({ production: production._id }).sort({ createdAt: 1 });
    res.json(sources);
  } catch (err) { handleError(err, res); }
};

exports.deleteSource = async (req, res) => {
  try {
    const source = await Source.findById(req.params.sourceId);
    if (!source) return res.status(404).json({ message: 'Source not found.' });
    
    const { error, message } = await getOwnedProduction(source.production, req.user._id);
    if (error) return res.status(error).json({ message });
    
    await source.deleteOne();
    res.json({ message: 'Source deleted.' });
  } catch (err) { handleError(err, res); }
};
