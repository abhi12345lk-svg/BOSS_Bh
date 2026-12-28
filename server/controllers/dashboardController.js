const Task = require('../models/Task');
const ScheduleEvent = require('../models/ScheduleEvent');
const DailyReport = require('../models/DailyReport');
const Reminder = require('../models/Reminder');
const User = require('../models/User');
const { getIstDayBounds } = require('../utils/dateRange');
const { ACTIVE_STATUSES, serializeTask } = require('../utils/taskHelpers');

const populateTask = (query) =>
  query.populate('assignedBy', 'name email role').populate('assignedTo', 'name email role');

const getDashboard = async (req, res) => {
  try {
    const now = new Date();
    const { key: todayKey, start, end } = getIstDayBounds(now);
    const userId = req.user._id;

    const assignedToMe = { assignedTo: userId, isArchived: { $ne: true } };

    const [todayTasks, pendingTasksCount, completedTasksCount, todaySchedule, upcomingReminders, nextScheduledEvent, todayReport] =
      await Promise.all([
        populateTask(
          Task.find({
            ...assignedToMe,
            status: { $in: ACTIVE_STATUSES },
            $or: [
              { dueAt: { $gte: start, $lte: end } },
              { startAt: { $gte: start, $lte: end } },
              { dueAt: { $lt: now } },
            ],
          }).sort({ dueAt: 1, priority: 1 })
        ),
        Task.countDocuments({
          ...assignedToMe,
          status: { $in: ACTIVE_STATUSES },
        }),
        Task.countDocuments({
          ...assignedToMe,
          status: { $in: ['COMPLETED', 'REVIEWED'] },
        }),
        ScheduleEvent.find({
          userId,
          startAt: { $lte: end },
          endAt: { $gte: start },
        }).sort({ startAt: 1 }),
        Reminder.find({
          userId,
          isSent: false,
          remindAt: { $gte: now },
        })
          .sort({ remindAt: 1 })
          .limit(8),
        ScheduleEvent.findOne({
          userId,
          endAt: { $gte: now },
        }).sort({ startAt: 1 }),
        DailyReport.findOne({ userId, reportDate: todayKey }),
      ]);

    const todayMeetings = todaySchedule.filter((event) => event.eventType === 'MEETING');

    const payload = {
      todayTasks: todayTasks.map((task) => serializeTask(task, now)),
      pendingTasksCount,
      completedTasksCount,
      todaySchedule,
      todayMeetings,
      todayReportStatus: todayReport ? 'submitted' : 'pending',
      upcomingReminders,
      nextScheduledEvent,
    };

    if (req.user.role === 'BOSS') {
      const businessHead = await User.findOne({ role: 'BUSINESS_HEAD', isActive: true });

      const [bhPendingTasks, bhTodayReport, statusGroups, pendingTaskRequests, pendingReviews, pendingRevisions] =
        await Promise.all([
        businessHead
          ? populateTask(
              Task.find({
                assignedTo: businessHead._id,
                isArchived: { $ne: true },
                status: { $in: ACTIVE_STATUSES },
              }).sort({ dueAt: 1, createdAt: -1 })
            )
          : [],
        businessHead ? DailyReport.findOne({ userId: businessHead._id, reportDate: todayKey }) : null,
        Task.aggregate([
          { $match: { isArchived: { $ne: true } } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ]),
        populateTask(
          Task.find({
            isArchived: { $ne: true },
            isRequest: true,
            requestStatus: 'PENDING',
          }).sort({ createdAt: -1 })
        ),
        populateTask(
          Task.find({
            isArchived: { $ne: true },
            status: 'COMPLETED',
            assignedTo: { $ne: userId },
          }).sort({ completedAt: -1 })
        ),
        populateTask(
          Task.find({
            isArchived: { $ne: true },
            revisedDueStatus: 'PENDING',
          }).sort({ updatedAt: -1 })
        ),
      ]);

      const allTasksSummary = {
        total: 0,
        PENDING: 0,
        IN_PROGRESS: 0,
        DELAYED: 0,
        COMPLETED: 0,
        REVIEWED: 0,
        CANCELLED: 0,
      };

      statusGroups.forEach((group) => {
        allTasksSummary[group._id] = group.count;
        allTasksSummary.total += group.count;
      });

      payload.bossOverview = {
        bhPendingTasks: bhPendingTasks.map((task) => serializeTask(task, now)),
        bhTodayReport: {
          status: bhTodayReport ? 'submitted' : 'pending',
          report: bhTodayReport,
        },
        allTasksSummary,
        pendingTaskRequests: pendingTaskRequests.map((task) => serializeTask(task, now)),
        pendingReviews: pendingReviews.map((task) => serializeTask(task, now)),
        pendingRevisions: pendingRevisions.map((task) => serializeTask(task, now)),
      };
    }

    return res.json(payload);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to load dashboard' });
  }
};

module.exports = { getDashboard };
