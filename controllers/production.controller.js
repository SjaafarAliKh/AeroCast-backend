const Production = require("../models/Production");
const Source = require("../models/Source");
const TakeLog = require("../models/TakeLog");

// 1. Create a Production
async function createProduction(req, res) {
  try {
    const { title, type } = req.body;

    const production = await Production.create({
      title,
      type,
      owner: req.user._id,
    });

    return res.status(201).json(production);
  } catch (error) {
    if (error.name === "ValidationError") return res.status(400).json({ message: error.message });
    return res.status(500).json({ message: "Internal Server Error" });
  }
}

// 2. Get all Productions for the logged-in user
async function getMyProductions(req, res) {
  try {
    const productions = await Production.find({ owner: req.user._id }).sort({ createdAt: -1 });
    return res.status(200).json(productions);
  } catch (error) {
    return res.status(500).json({ message: "Internal Server Error" });
  }
}

// 3. Get a specific Production by ID
async function getProductionById(req, res) {
  try {
    const production = await Production.findById(req.params.id);
    if (!production) return res.status(404).json({ message: "Production not found." });

    // Security check
    if (production.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Not authorized to access this production." });
    }

    return res.status(200).json(production);
  } catch (error) {
    if (error.name === "CastError") return res.status(400).json({ message: "Invalid ID format." });
    return res.status(500).json({ message: "Internal Server Error" });
  }
}

// 4. Update a Production
async function updateProduction(req, res) {
  try {
    const production = await Production.findById(req.params.id);
    if (!production) return res.status(404).json({ message: "Production not found." });

    if (production.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Not authorized." });
    }

    // Prevent updating owner or shareToken
    const { title, status } = req.body;
    const updates = {};
    if (title !== undefined) updates.title = title;
    if (status !== undefined) updates.status = status;

    const updatedProduction = await Production.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    return res.status(200).json(updatedProduction);
  } catch (error) {
    if (error.name === "ValidationError") return res.status(400).json({ message: error.message });
    return res.status(500).json({ message: "Internal Server Error" });
  }
}

// 5. Delete a Production (cascade: Sources + TakeLogs)
async function deleteProduction(req, res) {
  try {
    const production = await Production.findById(req.params.id);
    if (!production) return res.status(404).json({ message: "Production not found." });

    if (production.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Not authorized." });
    }

    // Delete related records first to avoid orphan data
    await Promise.all([
      Source.deleteMany({ production: production._id }),
      TakeLog.deleteMany({ production: production._id }),
    ]);

    await production.deleteOne();
    
    return res.status(200).json({ message: "Production deleted successfully." });
  } catch (error) {
    return res.status(500).json({ message: "Internal Server Error" });
  }
}

module.exports = {
  createProduction,
  getMyProductions,
  getProductionById,
  updateProduction,
  deleteProduction,
};
