const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const { validateObjectIdParam } = require('../middleware/validateObjectId');
const {
  listNotifications,
  unreadCount,
  markRead,
  markAllRead,
} = require('../controllers/notificationController');

const router = express.Router();
const notificationId = validateObjectIdParam('id');

router.use(authMiddleware);
router.get('/', listNotifications);
router.get('/unread-count', unreadCount);
router.patch('/read-all', markAllRead);
router.patch('/:id/read', notificationId, markRead);

module.exports = router;
