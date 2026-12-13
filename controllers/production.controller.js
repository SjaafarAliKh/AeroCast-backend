const Production = require("../models/Production");

// 1. Create a Production
async function createProduction(req, res) {
  try {
    const { title, type } = req.body;
    
    const production = await Production.create({
      title,
      type,
      owner: req.user._id, // من الـ verifyToken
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

    // منع تحديث الـ owner أو الـ shareToken
    const { title, type, status } = req.body;
    const updatedProduction = await Production.findByIdAndUpdate(
      req.params.id,
      { $set: { title, type, status } },
      { new: true, runValidators: true }
    );

    return res.status(200).json(updatedProduction);
  } catch (error) {
    return res.status(500).json({ message: "Internal Server Error" });
  }
}

// 5. Delete a Production
async function deleteProduction(req, res) {
  try {
    const production = await Production.findById(req.params.id);
    if (!production) return res.status(404).json({ message: "Production not found." });

    if (production.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Not authorized." });
    }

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
