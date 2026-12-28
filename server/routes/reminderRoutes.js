const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const { validateObjectIdParam } = require('../middleware/validateObjectId');
const {
  listReminders,
  createReminder,
  updateReminder,
  deleteReminder,
} = require('../controllers/reminderController');

const router = express.Router();
const reminderId = validateObjectIdParam('id');

router.use(authMiddleware);
router.get('/', listReminders);
router.post('/', createReminder);
router.put('/:id', reminderId, updateReminder);
router.delete('/:id', reminderId, deleteReminder);

module.exports = router;
