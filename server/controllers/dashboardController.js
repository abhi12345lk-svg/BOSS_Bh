const Task = require('../models/Task');
const ScheduleEvent = require('../models/ScheduleEvent');
const DailyReport = require('../models/DailyReport');
const Reminder = require('../models/Reminder');
const User = require('../models/User');
const { getIstDayBounds } = require('../utils/dateRange');
const {
  COMPLETED_STATUSES,
  FINISHED_STATUSES,
  ACTIVE_STATUSES,
  serializeTask,
  isOverdueTask,
} = require('../utils/taskHelpers');

const populateTask = (query) =>
  query.populate('assignedBy', 'name email role').populate('assignedTo', 'name email role');

const getDashboard = async (req, res) => {
  try {
    const now = new Date();
    const { key: todayKey, start, end } = getIstDayBounds(now);
    const userId = req.user._id;

    const assignedToMe = {
      assignedTo: userId,
      isArchived: { $ne: true },
      $nor: [{ isRequest: true, requestStatus: 'PENDING' }],
    };

    const [
      todayTasks,
      pendingTasksCount,
      awaitingApprovalCount,
      completedTasksCount,
      overdueTasksCount,
      statusPendingCount,
      statusInProgressCount,
      statusDelayedCount,
      todaySchedule,
      upcomingReminders,
      nextScheduledEvent,
      todayReport,
    ] = await Promise.all([
      populateTask(
        Task.find({
          ...assignedToMe,
          status: { $in: ACTIVE_STATUSES },
          $or: [
            { dueAt: { $gte: start, $lte: end } },
            { startAt: { $gte: start, $lte: end } },
            { startAt: { $lte: end }, dueAt: { $gte: start } },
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
        status: 'COMPLETED',
      }),
      Task.countDocuments({
        ...assignedToMe,
        status: 'REVIEWED',
      }),
      Task.countDocuments({
        ...assignedToMe,
        dueAt: { $lt: now },
        status: { $nin: COMPLETED_STATUSES },
      }),
      Task.countDocuments({
        ...assignedToMe,
        status: 'PENDING',
      }),
      Task.countDocuments({
        ...assignedToMe,
        status: 'IN_PROGRESS',
      }),
      Task.countDocuments({
        ...assignedToMe,
        status: 'DELAYED',
      }),
      ScheduleEvent.find({
        $or: [{ userId }, { participants: userId }],
        startAt: { $lte: end },
        endAt: { $gte: start },
      }).sort({ startAt: 1 }),
      Reminder.find({
        userId,
        isSent: false,
        remindAt: { $gte: now },
      })
        .populate('taskId', 'title')
        .populate('eventId', 'title')
        .sort({ remindAt: 1 })
        .limit(8),
      ScheduleEvent.findOne({
        $or: [{ userId }, { participants: userId }],
        endAt: { $gte: now },
      }).sort({ startAt: 1 }),
      DailyReport.findOne({ userId, reportDate: todayKey }),
    ]);

    const todayMeetings = todaySchedule.filter((event) => event.eventType === 'MEETING');

    const payload = {
      todayKey,
      todayTasks: todayTasks.map((task) => serializeTask(task, now)),
      pendingTasksCount,
      awaitingApprovalCount,
      completedTasksCount,
      overdueTasksCount,
      myStatusCounts: {
        PENDING: statusPendingCount,
        IN_PROGRESS: statusInProgressCount,
        DELAYED: statusDelayedCount,
        COMPLETED: awaitingApprovalCount,
        REVIEWED: completedTasksCount,
      },
      todaySchedule,
      todayMeetings,
      todayReportStatus: todayReport ? 'submitted' : 'pending',
      upcomingReminders,
      nextScheduledEvent,
    };

    if (req.user.role === 'BOSS') {
      const employees = await User.find({ role: 'BUSINESS_HEAD', isActive: true }).select('name email role');
      const employeeIds = employees.map((user) => user._id);

      const employeeTaskBase = {
        assignedTo: { $in: employeeIds },
        assignedBy: userId,
        isArchived: { $ne: true },
        $nor: [{ isRequest: true, requestStatus: 'PENDING' }],
      };

      const employeeTaskStats = () =>
        employeeIds.length
          ? Task.aggregate([
              { $match: employeeTaskBase },
              {
                $facet: {
                  pending: [{ $match: { status: { $in: ACTIVE_STATUSES } } }, { $count: 'n' }],
                  completed: [{ $match: { status: 'REVIEWED' } }, { $count: 'n' }],
                  awaitingApproval: [{ $match: { status: 'COMPLETED' } }, { $count: 'n' }],
                  overdue: [
                    { $match: { dueAt: { $lt: now }, status: { $nin: COMPLETED_STATUSES } } },
                    { $count: 'n' },
                  ],
                },
              },
            ]).then(([row]) => ({
              pending: row?.pending?.[0]?.n ?? 0,
              completed: row?.completed?.[0]?.n ?? 0,
              awaitingApproval: row?.awaitingApproval?.[0]?.n ?? 0,
              overdue: row?.overdue?.[0]?.n ?? 0,
            }))
          : Promise.resolve({ pending: 0, completed: 0, awaitingApproval: 0, overdue: 0 });

      const [
        employeePendingTasks,
        employeeStats,
        dailyReportsToday,
        statusGroups,
        pendingTaskRequests,
        pendingReviews,
        pendingRevisions,
        personalPendingCount,
      ] = await Promise.all([
          populateTask(
            Task.find({
              ...employeeTaskBase,
              status: { $in: ACTIVE_STATUSES },
            }).sort({ dueAt: 1, createdAt: -1 })
          ),
          employeeTaskStats(),
          employeeIds.length
            ? DailyReport.find({ userId: { $in: employeeIds }, reportDate: todayKey }).populate(
                'bossComments.userId',
                'name email role'
              )
            : [],
          Task.aggregate([
            {
              $match: {
                isArchived: { $ne: true },
                $or: [{ assignedBy: userId }, { assignedTo: userId }],
                $nor: [{ isRequest: true, requestStatus: 'PENDING' }],
              },
            },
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
              status: { $nin: FINISHED_STATUSES },
            }).sort({ updatedAt: -1 })
          ),
          Task.countDocuments({
            assignedTo: userId,
            isArchived: { $ne: true },
            $nor: [{ isRequest: true, requestStatus: 'PENDING' }],
            status: { $in: ACTIVE_STATUSES },
          }),
        ]);

      const employeeDaily = employees.map((employee) => {
        const report = dailyReportsToday.find((row) => String(row.userId) === String(employee._id));
        const bhTasks = employeePendingTasks.filter(
          (task) => String(task.assignedTo?._id || task.assignedTo) === String(employee._id)
        );
        const overdueTasks = bhTasks.filter((task) => isOverdueTask(task, now)).length;
        return {
          user: { id: employee._id, name: employee.name, email: employee.email, role: employee.role },
          activeTasks: bhTasks.length,
          overdueTasks,
          submitted: Boolean(report),
          report: report
            ? {
                _id: report._id,
                reportDate: report.reportDate,
                completedWork: report.completedWork,
                pendingWork: report.pendingWork,
                blockers: report.blockers,
                tomorrowPlan: report.tomorrowPlan,
                additionalNotes: report.additionalNotes,
                updatedAt: report.updatedAt,
                bossComments: report.bossComments || [],
              }
            : null,
        };
      });

      const allTasksSummary = {
        total: 0,
        PENDING: 0,
        IN_PROGRESS: 0,
        DELAYED: 0,
        COMPLETED: 0,
        REVIEWED: 0,
      };

      statusGroups.forEach((group) => {
        if (Object.prototype.hasOwnProperty.call(allTasksSummary, group._id)) {
          allTasksSummary[group._id] = group.count;
          allTasksSummary.total += group.count;
        }
      });

      const overdueAssigned = employeePendingTasks.filter((task) => isOverdueTask(task, now));

      payload.personalPendingCount = personalPendingCount;
      payload.pendingTasksCount = employeeStats.pending;
      payload.completedTasksCount = employeeStats.completed;
      payload.overdueTasksCount = employeeStats.overdue;

      payload.bossOverview = {
        employeePendingTasks: employeePendingTasks.map((task) => serializeTask(task, now)),
        employeeDaily,
        overdueAssignedCount: overdueAssigned.length,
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