const TakeLog = require("../models/TakeLog");
const Production = require("../models/Production");

async function getTakeLogs(req, res) {
  try {
    const { productionId } = req.params;
    const production = await Production.findById(productionId);
    if (!production) return res.status(404).json({ message: "Production not found." });
    if (production.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Not authorized." });
    }

    const logs = await TakeLog.find({ production: productionId })
      .populate("source", "name videoUrl type")
      .populate("performedBy", "username")
      .sort({ createdAt: -1 });

    return res.status(200).json(logs);
  } catch (error) {
    console.error("Get take logs error:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
}

module.exports = { getTakeLogs };