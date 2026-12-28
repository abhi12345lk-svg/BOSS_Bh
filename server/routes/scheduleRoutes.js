const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const {
  listSchedule,
  createScheduleEvent,
  updateScheduleEvent,
  deleteScheduleEvent,
} = require('../controllers/scheduleController');

const router = express.Router();

router.use(authMiddleware);

router.get('/', listSchedule);
router.post('/', createScheduleEvent);
router.put('/:id', updateScheduleEvent);
router.delete('/:id', deleteScheduleEvent);

module.exports = router;
