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

const dispatchDueReminders = async (now, userId = null) => {
  const filter = {
    isSent: false,
    remindAt: { $lte: now },
    ...(userId ? { userId } : {}),
  };
  const dueReminders = await Reminder.find(filter).populate('userId', 'isActive notificationPrefs');

  for (const reminder of dueReminders) {
    // Atomically claim the reminder so concurrent requests/cron never emit duplicate alerts.
    const claimed = await Reminder.findOneAndUpdate(
      { _id: reminder._id, isSent: false },
      { $set: { isSent: true } },
      { new: true }
    );
    if (!claimed) continue;

    const owner = reminder.userId;
    const prefs = owner?.notificationPrefs || {};
    const allowed = reminder.eventId
      ? prefs.meetingAlerts !== false
      : reminder.taskId
        ? prefs.taskAlerts !== false
        : true;

    if (owner && owner.isActive && allowed) {
      await createNotification({
        userId: owner._id || owner,
        title: reminder.title,
        message: `Reminder due at ${formatIstDateTime(reminder.remindAt)} IST`,
        type: reminder.eventId ? 'MEETING_REMINDER' : 'REMINDER',
        skipPrefCheck: true,
      });
    }
  }
};

const dispatchDueRemindersForUser = async (userId, now = new Date()) => {
  if (!userId) return;
  try {
    await dispatchDueReminders(now, userId);
  } catch (error) {
    console.error('User reminder dispatch failed:', error.message);
  }
};

const notifyOverdueTasks = async (now) => {
  const overdueTasks = await Task.find({
    dueAt: { $lte: now },
    overdueNotified: { $ne: true },
    isArchived: { $ne: true },
    $nor: [{ isRequest: true, requestStatus: 'PENDING' }],
    status: { $nin: ['COMPLETED', 'REVIEWED', 'CANCELLED'] },
  }).populate('assignedTo', 'role isActive notificationPrefs');

  const bosses = await User.find({ role: 'BOSS', isActive: true }).select('_id notificationPrefs');

  for (const task of overdueTasks) {
    const claimed = await Task.findOneAndUpdate(
      { _id: task._id, overdueNotified: { $ne: true } },
      { $set: { overdueNotified: true } }
    );
    if (!claimed) continue;

    const assignee = task.assignedTo;
    const assigneePrefs = assignee?.notificationPrefs || {};
    if (assignee && assignee.isActive && assigneePrefs.taskAlerts !== false) {
      await createNotification({
        userId: assignee._id || assignee,
        title: 'Task overdue',
        message: `${task.title} is overdue`,
        type: 'TASK_OVERDUE',
        skipPrefCheck: true,
      });
    }

    if (assignee && assignee.role !== 'BOSS') {
      for (const boss of bosses) {
        if (boss.notificationPrefs?.taskAlerts !== false) {
          await createNotification({
            userId: boss._id,
            title: 'Employee task overdue',
            message: `${task.title} is overdue`,
            type: 'TASK_OVERDUE',
            skipPrefCheck: true,
          });
        }
      }
    }
  }
};

const notifyStartedScheduledTasks = async (now) => {
  const dueToStart = await Task.find({
    startAt: { $lte: now },
    startNotified: { $ne: true },
    isArchived: { $ne: true },
    $nor: [{ isRequest: true, requestStatus: 'PENDING' }],
    status: 'PENDING',
  }).populate('assignedTo', 'isActive notificationPrefs');

  for (const task of dueToStart) {
    const claimed = await Task.findOneAndUpdate(
      { _id: task._id, startNotified: { $ne: true } },
      { $set: { startNotified: true } }
    );
    if (!claimed) continue;

    const assignee = task.assignedTo;
    const prefs = assignee?.notificationPrefs || {};
    if (assignee && assignee.isActive && prefs.taskAlerts !== false) {
      await createNotification({
        userId: assignee._id || assignee,
        title: 'Scheduled task is active',
        message: `"${task.title}" is now active`,
        type: 'TASK_SCHEDULED_ACTIVE',
        skipPrefCheck: true,
      });
    }
  }
};

const sendDailyReportReminders = async (now) => {
  const { hour } = getIstHourMinute(now);
  if (hour < 17) return;

  const todayKey = getIstDateKey(now);
  // Only Employees submit daily work summaries.
  const users = await User.find({ role: 'BUSINESS_HEAD', isActive: true });

  for (const user of users) {
    if (user.notificationPrefs?.dailyReportReminder === false) continue;
    if (user.lastDailyReportReminderDate === todayKey) continue;

    const report = await DailyReport.findOne({ userId: user._id, reportDate: todayKey });
    if (!report) {
      await createNotification({
        userId: user._id,
        title: 'Daily summary reminder',
        message: 'Please submit today’s work summary from your Dashboard.',
        type: 'DAILY_REPORT_REMINDER',
        skipPrefCheck: true,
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
  dispatchDueRemindersForUser,
  sendDailyReportReminders,
};
