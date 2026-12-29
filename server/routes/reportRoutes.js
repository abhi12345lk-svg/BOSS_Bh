const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const { upsertTodayReport, listReports, addBossComment, remindDailyReport } = require('../controllers/reportController');
const { getTaskReports } = require('../controllers/taskReportController');
const { validateObjectIdParam } = require('../middleware/validateObjectId');

const router = express.Router();

router.use(authMiddleware);

router.get('/tasks', getTaskReports);
router.get('/', listReports);
router.post('/', upsertTodayReport);
router.post('/remind/:employeeId', validateObjectIdParam('employeeId'), authorizeRoles('BOSS'), remindDailyReport);
router.post('/:id/comment', validateObjectIdParam('id'), authorizeRoles('BOSS'), addBossComment);

module.exports = router;
