const express = require('express');
const router = express.Router();
const verifyToken = require('../middleware/verifyToken'); 
const sourceController = require('../controllers/source.controller');

router.use(verifyToken);

router.post('/productions/:productionId/sources', sourceController.createSource);
router.get('/productions/:productionId/sources', sourceController.getSources);
router.delete('/sources/:sourceId', sourceController.deleteSource);

module.exports = router;