const router = require("express").Router();
const verifyToken = require("../middleware/verifyToken");
const productionController = require("../controllers/production.controller");

router.use(verifyToken);

router.post("/", productionController.createProduction);
router.get("/", productionController.getMyProductions);
router.get("/:id", productionController.getProductionById);
router.put("/:id", productionController.updateProduction);
router.delete("/:id", productionController.deleteProduction);

module.exports = router;