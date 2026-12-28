const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const {
  listReminders,
  createReminder,
  updateReminder,
  deleteReminder,
} = require('../controllers/reminderController');

const router = express.Router();

router.use(authMiddleware);
router.get('/', listReminders);
router.post('/', createReminder);
router.put('/:id', updateReminder);
router.delete('/:id', deleteReminder);

module.exports = router;
