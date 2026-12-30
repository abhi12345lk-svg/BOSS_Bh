const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Task = require('../models/Task');
const TaskComment = require('../models/TaskComment');
const ScheduleEvent = require('../models/ScheduleEvent');
const Reminder = require('../models/Reminder');
const DailyReport = require('../models/DailyReport');
const Notification = require('../models/Notification');
const { getIstDateKey } = require('../utils/dateRange');
const { ACTIVE_STATUSES, COMPLETED_STATUSES } = require('../utils/taskHelpers');
const { logActivity } = require('../utils/activityLogger');
const { createNotification } = require('../utils/notifyHelper');

const getSettings = async (req, res) => {
  return res.json({ user: req.user.toSafeObject() });
};

const updateProfile = async (req, res) => {
  try {
    const { name, email, notificationPrefs } = req.body;

    if (name !== undefined) {
      if (!String(name).trim()) {
        return res.status(400).json({ message: 'Name is required' });
      }
      req.user.name = String(name).trim();
    }

    if (email !== undefined) {
      const nextEmail = String(email).toLowerCase().trim();
      if (!nextEmail) {
        return res.status(400).json({ message: 'Email / Login ID is required' });
      }
      const isValidAdminLogin =
        req.user.role === 'BOSS' && /^[^\s@]+@[^\s@]+$/.test(nextEmail);
      const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail);
      if (!isValidEmail && !isValidAdminLogin) {
        return res.status(400).json({ message: 'Enter a valid email address' });
      }
      const existing = await User.findOne({ email: nextEmail, _id: { $ne: req.user._id } });
      if (existing) {
        return res.status(409).json({ message: 'That email is already in use' });
      }
      req.user.email = nextEmail;
    }

    if (notificationPrefs && typeof notificationPrefs === 'object') {
      const currentPrefs = req.user.notificationPrefs || {};
      req.user.notificationPrefs = {
        taskAlerts:
          notificationPrefs.taskAlerts !== undefined
            ? Boolean(notificationPrefs.taskAlerts)
            : currentPrefs.taskAlerts !== false,
        meetingAlerts:
          notificationPrefs.meetingAlerts !== undefined
            ? Boolean(notificationPrefs.meetingAlerts)
            : currentPrefs.meetingAlerts !== false,
        dailyReportReminder:
          notificationPrefs.dailyReportReminder !== undefined
            ? Boolean(notificationPrefs.dailyReportReminder)
            : currentPrefs.dailyReportReminder !== false,
      };
    }

    await req.user.save();
    return res.json({ user: req.user.toSafeObject() });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to update profile' });
  }
};

const updatePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Current password and new password are required' });
    }

    if (String(newPassword).length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters' });
    }

    const matches = await bcrypt.compare(currentPassword, req.user.passwordHash);
    if (!matches) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }

    if (String(newPassword) === String(currentPassword)) {
      return res.status(400).json({ message: 'New password must be different from your current password' });
    }

    req.user.passwordHash = await bcrypt.hash(newPassword, 10);
    await req.user.save();
    return res.json({ message: 'Password updated' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to update password' });
  }
};

const updateCompany = async (req, res) => {
  try {
    if (req.user.role !== 'BOSS') {
      return res.status(403).json({ message: 'Only the Admin can update company settings' });
    }

    const { companyName, timezone, removeLogo } = req.body;
    const update = {};

    if (companyName !== undefined) {
      update.companyName = String(companyName).trim() || 'Inext Software Solutions';
    }
    if (timezone !== undefined) {
      update.timezone = String(timezone).trim() || 'Asia/Kolkata';
    }
    if (req.file) {
      update.companyLogo = `/uploads/${req.file.filename}`;
    } else if (String(removeLogo) === 'true') {
      update.companyLogo = '';
    }

    if (Object.keys(update).length > 0) {
      await User.updateMany({}, { $set: update });
    }

    const refreshed = await User.findById(req.user._id);
    return res.json({ user: refreshed.toSafeObject() });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to update company settings' });
  }
};

const listManagedUsers = async (req, res) => {
  try {
    if (req.user.role !== 'BOSS') {
      return res.status(403).json({ message: 'Only the Admin can manage users' });
    }

    const users = await User.find({ role: 'BUSINESS_HEAD' })
      .select('name email role isActive createdAt')
      .sort({ isActive: -1, createdAt: 1 });

    const userIds = users.map((user) => user._id);
    const { key: todayKey, start: todayStart, end: todayEnd } = require('../utils/dateRange').getIstDayBounds();
    const now = new Date();

    const [taskStats, todayReports, remindedNotifs, eventCounts] = userIds.length
      ? await Promise.all([
          Task.aggregate([
            {
              $match: {
                assignedTo: { $in: userIds },
                isArchived: { $ne: true },
                $nor: [{ isRequest: true, requestStatus: 'PENDING' }],
              },
            },
            {
              $group: {
                _id: '$assignedTo',
                activeTasks: {
                  $sum: { $cond: [{ $in: ['$status', ACTIVE_STATUSES] }, 1, 0] },
                },
                awaitingApprovalTasks: {
                  $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] },
                },
                completedTasks: {
                  $sum: { $cond: [{ $eq: ['$status', 'REVIEWED'] }, 1, 0] },
                },
                overdueTasks: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $lt: ['$dueAt', now] },
                          { $ne: ['$dueAt', null] },
                          { $not: [{ $in: ['$status', COMPLETED_STATUSES] }] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
              },
            },
          ]),
          DailyReport.find({ userId: { $in: userIds }, reportDate: todayKey }).select('userId'),
          Notification.find({
            userId: { $in: userIds },
            type: 'DAILY_REPORT_REMINDER',
            createdAt: { $gte: todayStart, $lte: todayEnd },
          }).select('userId'),
          ScheduleEvent.find({
            endAt: { $gte: now },
            $or: [{ userId: { $in: userIds } }, { participants: { $in: userIds } }],
          }).select('userId participants'),
        ])
      : [[], [], [], []];

    const statsMap = new Map(taskStats.map((row) => [String(row._id), row]));
    const submittedSet = new Set(todayReports.map((row) => String(row.userId)));
    const remindedSet = new Set(remindedNotifs.map((row) => String(row.userId)));
    const employeeIdSet = new Set(userIds.map((id) => String(id)));
    const upcomingEventsMap = new Map();
    eventCounts.forEach((ev) => {
      const seenForEvent = new Set();
      const ownerKey = String(ev.userId);
      if (employeeIdSet.has(ownerKey)) seenForEvent.add(ownerKey);
      (ev.participants || []).forEach((pid) => {
        const pKey = String(pid);
        if (employeeIdSet.has(pKey)) seenForEvent.add(pKey);
      });
      seenForEvent.forEach((uid) => {
        upcomingEventsMap.set(uid, (upcomingEventsMap.get(uid) || 0) + 1);
      });
    });

    return res.json({
      todayKey,
      users: users.map((user) => {
        const stats = statsMap.get(String(user._id)) || {};
        const submitted = submittedSet.has(String(user._id));
        return {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          isActive: user.isActive,
          createdAt: user.createdAt,
          activeTasks: stats.activeTasks || 0,
          overdueTasks: stats.overdueTasks || 0,
          awaitingApprovalTasks: stats.awaitingApprovalTasks || 0,
          completedTasks: stats.completedTasks || 0,
          upcomingEventsCount: upcomingEventsMap.get(String(user._id)) || 0,
          todaySummarySubmitted: submitted,
          remindedToday: !submitted && remindedSet.has(String(user._id)),
        };
      }),
    });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to load users' });
  }
};

const createBusinessHead = async (req, res) => {
  try {
    if (req.user.role !== 'BOSS') {
      return res.status(403).json({ message: 'Only the Admin can add Employee accounts' });
    }

    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').toLowerCase().trim();
    const password = String(req.body.password || '');

    if (!name) {
      return res.status(400).json({ message: 'Name is required' });
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'A valid email address is required' });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await User.create({
      name,
      email,
      passwordHash,
      role: 'BUSINESS_HEAD',
      isActive: true,
      companyName: req.user.companyName || 'Inext Software Solutions',
      companyLogo: req.user.companyLogo || '',
      timezone: req.user.timezone || 'Asia/Kolkata',
    });

    await logActivity({
      userId: req.user._id,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: created._id,
    });

    await createNotification({
      userId: created._id,
      title: 'Welcome to WorkDesk',
      message: `${req.user.name} activated your Employee account for ${created.companyName}.`,
      type: 'ACCOUNT_WELCOME',
      skipPrefCheck: true,
    });

    return res.status(201).json({
      user: {
        id: created._id,
        name: created.name,
        email: created.email,
        role: created.role,
        isActive: created.isActive,
        createdAt: created.createdAt,
      },
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }
    console.error(error);
    return res.status(500).json({ message: 'Unable to add Employee account' });
  }
};

const toggleUserActive = async (req, res) => {
  try {
    if (req.user.role !== 'BOSS') {
      return res.status(403).json({ message: 'Only the Admin can manage users' });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (user.role !== 'BUSINESS_HEAD') {
      return res.status(400).json({ message: 'Only Employee accounts can be toggled' });
    }

    user.isActive = !user.isActive;
    await user.save();

    await logActivity({
      userId: req.user._id,
      action: 'USER_UPDATED',
      entityType: 'User',
      entityId: user._id,
    });

    return res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
      },
    });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to update user access' });
  }
};

const updateBusinessHead = async (req, res) => {
  try {
    if (req.user.role !== 'BOSS') {
      return res.status(403).json({ message: 'Only the Admin can edit Employee accounts' });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'Employee account not found' });
    }
    if (user.role !== 'BUSINESS_HEAD') {
      return res.status(400).json({ message: 'Only Employee accounts can be edited here' });
    }

    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').toLowerCase().trim();
    const password = String(req.body.password || '');

    if (!name) {
      return res.status(400).json({ message: 'Name is required' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'A valid email address is required' });
    }

    const duplicate = await User.findOne({ email, _id: { $ne: user._id } });
    if (duplicate) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }

    user.name = name;
    user.email = email;

    if (password) {
      if (password.length < 6) {
        return res.status(400).json({ message: 'New password must be at least 6 characters' });
      }
      user.passwordHash = await bcrypt.hash(password, 10);
    }

    await user.save();
    await logActivity({
      userId: req.user._id,
      action: 'USER_UPDATED',
      entityType: 'User',
      entityId: user._id,
    });

    return res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }
    console.error(error);
    return res.status(500).json({ message: 'Unable to update Employee account' });
  }
};

const deleteBusinessHead = async (req, res) => {
  try {
    if (req.user.role !== 'BOSS') {
      return res.status(403).json({ message: 'Only the Admin can delete Employee accounts' });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'Employee account not found' });
    }
    if (user.role !== 'BUSINESS_HEAD' || String(user._id) === String(req.user._id)) {
      return res.status(400).json({ message: 'Only Employee accounts can be deleted' });
    }

    const [employeeTasks, employeeEvents] = await Promise.all([
      Task.find({ $or: [{ assignedTo: user._id }, { assignedBy: user._id }] }).select('_id'),
      ScheduleEvent.find({ userId: user._id }).select('_id'),
    ]);

    const taskIds = employeeTasks.map((doc) => doc._id);
    const eventIds = employeeEvents.map((doc) => doc._id);

    const commentOr = [{ userId: user._id }];
    if (taskIds.length) commentOr.push({ taskId: { $in: taskIds } });

    const reminderOr = [{ userId: user._id }];
    if (taskIds.length) reminderOr.push({ taskId: { $in: taskIds } });
    if (eventIds.length) reminderOr.push({ eventId: { $in: eventIds } });

    await Promise.all([
      TaskComment.deleteMany({ $or: commentOr }),
      Reminder.deleteMany({ $or: reminderOr }),
      taskIds.length ? Task.deleteMany({ _id: { $in: taskIds } }) : Promise.resolve(),
      ScheduleEvent.deleteMany({ userId: user._id }),
      ScheduleEvent.updateMany({ participants: user._id }, { $pull: { participants: user._id } }),
      DailyReport.deleteMany({ userId: user._id }),
      Notification.deleteMany({ userId: user._id }),
    ]);

    await User.deleteOne({ _id: user._id });

    await logActivity({
      userId: req.user._id,
      action: 'USER_DELETED',
      entityType: 'User',
      entityId: user._id,
    });

    return res.json({
      message: 'Employee account deleted',
      deletedId: String(user._id),
      deletedTasksCount: taskIds.length,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to delete Employee account' });
  }
};

module.exports = {
  getSettings,
  updateProfile,
  updatePassword,
  updateCompany,
  listManagedUsers,
  createBusinessHead,
  updateBusinessHead,
  toggleUserActive,
  deleteBusinessHead,
};
