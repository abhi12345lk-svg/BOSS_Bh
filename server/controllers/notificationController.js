const Notification = require('../models/Notification');
const { dispatchDueRemindersForUser } = require('../jobs/reminderCron');

const listNotifications = async (req, res) => {
  try {
    await dispatchDueRemindersForUser(req.user._id);
    const notifications = await Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(100);
    return res.json({ notifications });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to load notifications' });
  }
};

const unreadCount = async (req, res) => {
  try {
    await dispatchDueRemindersForUser(req.user._id);
    const [count, latest] = await Promise.all([
      Notification.countDocuments({ userId: req.user._id, isRead: false }),
      Notification.findOne({ userId: req.user._id, isRead: false })
        .sort({ createdAt: -1 })
        .select('_id title message type createdAt')
        .lean(),
    ]);
    return res.json({ count, latest: latest || null });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to load unread count' });
  }
};

const markRead = async (req, res) => {
  try {
    const notification = await Notification.findOne({ _id: req.params.id, userId: req.user._id });
    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }
    notification.isRead = true;
    await notification.save();
    return res.json({ notification });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to mark notification as read' });
  }
};

const markAllRead = async (req, res) => {
  try {
    await Notification.updateMany({ userId: req.user._id, isRead: false }, { $set: { isRead: true } });
    return res.json({ message: 'All notifications marked as read' });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to mark notifications as read' });
  }
};

const deleteNotification = async (req, res) => {
  try {
    const deleted = await Notification.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!deleted) {
      return res.status(404).json({ message: 'Notification not found' });
    }
    return res.json({ message: 'Notification deleted' });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to delete notification' });
  }
};

const clearReadNotifications = async (req, res) => {
  try {
    const result = await Notification.deleteMany({ userId: req.user._id, isRead: true });
    return res.json({ message: 'Read notifications cleared', deletedCount: result.deletedCount || 0 });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to clear read notifications' });
  }
};

module.exports = {
  listNotifications,
  unreadCount,
  markRead,
  markAllRead,
  deleteNotification,
  clearReadNotifications,
};
