const Notification = require('../models/Notification');
const User = require('../models/User');

const TASK_NOTIFICATION_TYPES = new Set([
  'TASK_CREATED',
  'TASK_ASSIGNED',
  'TASK_REVIEW',
  'TASK_APPROVED',
  'TASK_FEEDBACK',
  'TASK_DELAY',
  'TASK_REVISION',
  'TASK_REQUEST',
  'TASK_CANCELLED',
  'TASK_DELETED',
  'TASK_COMMENT',
  'TASK_ATTACHMENT',
  'TASK_UPDATED',
  'TASK_OVERDUE',
  'TASK_SCHEDULED_ACTIVE',
]);

const REPORT_NOTIFICATION_TYPES = new Set([
  'DAILY_REPORT',
  'DAILY_REPORT_REMINDER',
  'REPORT_COMMENT',
]);

const MEETING_NOTIFICATION_TYPES = new Set([
  'MEETING_REMINDER',
  'SCHEDULE_REMINDER',
  'SCHEDULE_UPDATED',
]);

const isAllowedByPrefs = (prefs = {}, type = '') => {
  if (TASK_NOTIFICATION_TYPES.has(type)) return prefs.taskAlerts !== false;
  if (REPORT_NOTIFICATION_TYPES.has(type)) return prefs.dailyReportReminder !== false;
  if (MEETING_NOTIFICATION_TYPES.has(type)) return prefs.meetingAlerts !== false;
  return true;
};

const createNotification = async ({ userId, title, message, type, skipPrefCheck = false }) => {
  try {
    if (!userId || !title || !message || !type) return null;

    if (!skipPrefCheck) {
      const user = await User.findById(userId).select('isActive notificationPrefs');
      if (!user || !user.isActive) return null;
      if (!isAllowedByPrefs(user.notificationPrefs, type)) return null;
    }

    return await Notification.create({
      userId,
      title,
      message,
      type,
      isRead: false,
    });
  } catch (error) {
    console.error('Failed to create notification:', error.message);
    return null;
  }
};

module.exports = { createNotification, isAllowedByPrefs };
