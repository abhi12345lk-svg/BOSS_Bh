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
    const count = await Notification.countDocuments({ userId: req.user._id, isRead: false });
    return res.json({ count });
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

module.exports = {
  listNotifications,
  unreadCount,
  markRead,
  markAllRead,
};
