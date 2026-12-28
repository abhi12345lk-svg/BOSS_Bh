const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const { validateObjectIdParam } = require('../middleware/validateObjectId');
const {
  listSchedule,
  createScheduleEvent,
  updateScheduleEvent,
  deleteScheduleEvent,
} = require('../controllers/scheduleController');

const router = express.Router();
const eventId = validateObjectIdParam('id');

router.use(authMiddleware);

router.get('/', listSchedule);
router.post('/', createScheduleEvent);
router.put('/:id', eventId, updateScheduleEvent);
router.delete('/:id', eventId, deleteScheduleEvent);

module.exports = router;
