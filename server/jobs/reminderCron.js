const cron = require('node-cron');
const Reminder = require('../models/Reminder');
const Task = require('../models/Task');
const DailyReport = require('../models/DailyReport');
const User = require('../models/User');
const { createNotification } = require('../utils/notifyHelper');
const { getIstDateKey, getIstHourMinute } = require('../utils/dateRange');

const formatIstDateTime = (value) =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(value);

const dispatchDueReminders = async (now) => {
  const dueReminders = await Reminder.find({
    isSent: false,
    remindAt: { $lte: now },
  }).populate('userId', 'notificationPrefs');

  for (const reminder of dueReminders) {
    const prefs = reminder.userId?.notificationPrefs || {};
    const isMeeting = Boolean(reminder.eventId);
    const allowed = isMeeting ? prefs.meetingAlerts !== false : prefs.taskAlerts !== false;

    if (allowed && reminder.userId) {
      await createNotification({
        userId: reminder.userId._id || reminder.userId,
        title: reminder.title,
        message: `Reminder due at ${formatIstDateTime(reminder.remindAt)} IST`,
        type: 'REMINDER',
      });
    }

    reminder.isSent = true;
    await reminder.save();
  }
};

const notifyOverdueTasks = async (now) => {
  const overdueTasks = await Task.find({
    dueAt: { $lte: now },
    overdueNotified: { $ne: true },
    isArchived: { $ne: true },
    status: { $nin: ['COMPLETED', 'REVIEWED', 'CANCELLED'] },
  }).populate('assignedTo', 'notificationPrefs');

  for (const task of overdueTasks) {
    const assigneePrefs = task.assignedTo?.notificationPrefs || {};
    if (assigneePrefs.taskAlerts !== false && task.assignedTo) {
      await createNotification({
        userId: task.assignedTo._id || task.assignedTo,
        title: 'Task overdue',
        message: `${task.title} is overdue`,
        type: 'TASK_OVERDUE',
      });
    }

    const boss = await User.findOne({ role: 'BOSS', isActive: true });
    if (boss && boss.notificationPrefs?.taskAlerts !== false) {
      await createNotification({
        userId: boss._id,
        title: 'Employee task overdue',
        message: `${task.title} is overdue`,
        type: 'TASK_OVERDUE',
      });
    }

    task.overdueNotified = true;
    await task.save();
  }
};

const notifyStartedScheduledTasks = async (now) => {
  const dueToStart = await Task.find({
    startAt: { $lte: now },
    startNotified: { $ne: true },
    isArchived: { $ne: true },
    status: { $in: ['PENDING', 'IN_PROGRESS', 'DELAYED'] },
  }).populate('assignedTo', 'notificationPrefs');

  for (const task of dueToStart) {
    const prefs = task.assignedTo?.notificationPrefs || {};
    if (prefs.taskAlerts !== false && task.assignedTo) {
      await createNotification({
        userId: task.assignedTo._id || task.assignedTo,
        title: 'Scheduled task is active',
        message: `"${task.title}" is now active`,
        type: 'TASK_SCHEDULED_ACTIVE',
      });
    }
    task.startNotified = true;
    await task.save();
  }
};

const sendDailyReportReminders = async (now) => {
  const { hour } = getIstHourMinute(now);
  if (hour < 17) return;

  const todayKey = getIstDateKey(now);
  const users = await User.find({ isActive: true });

  for (const user of users) {
    if (user.notificationPrefs?.dailyReportReminder === false) continue;
    if (user.lastDailyReportReminderDate === todayKey) continue;

    const report = await DailyReport.findOne({ userId: user._id, reportDate: todayKey });
    if (!report) {
      await createNotification({
        userId: user._id,
        title: 'Daily report reminder',
        message: 'Please submit today’s daily report.',
        type: 'DAILY_REPORT_REMINDER',
      });
    }

    user.lastDailyReportReminderDate = todayKey;
    await user.save();
  }
};

const runReminderJobs = async () => {
  const now = new Date();
  try {
    await dispatchDueReminders(now);
    await notifyOverdueTasks(now);
    await notifyStartedScheduledTasks(now);
    await sendDailyReportReminders(now);
  } catch (error) {
    console.error('Reminder cron failed:', error.message);
  }
};

const startReminderCron = () => {
  cron.schedule('* * * * *', () => {
    runReminderJobs();
  });
  console.log('Reminder cron started (every 1 minute)');
};

module.exports = {
  startReminderCron,
  runReminderJobs,
  sendDailyReportReminders,
};
