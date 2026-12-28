const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const { upsertTodayReport, listReports, addBossComment } = require('../controllers/reportController');
const { getTaskReports } = require('../controllers/taskReportController');

const router = express.Router();

router.use(authMiddleware);

router.get('/tasks', getTaskReports);
router.get('/', listReports);
router.post('/', upsertTodayReport);
router.post('/:id/comment', authorizeRoles('BOSS'), addBossComment);

module.exports = router;
