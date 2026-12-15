const router = require("express").Router();
const verifyToken = require("../middleware/verifyToken");
const { getTakeLogs } = require("../controllers/takeLog.controller");

router.use(verifyToken);
router.get("/productions/:productionId/takes", getTakeLogs);

module.exports = router;