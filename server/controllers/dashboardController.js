const Task = require('../models/Task');
const ScheduleEvent = require('../models/ScheduleEvent');
const DailyReport = require('../models/DailyReport');
const Reminder = require('../models/Reminder');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { getIstDateKey, getIstDayBounds } = require('../utils/dateRange');
const {
  COMPLETED_STATUSES,
  FINISHED_STATUSES,
  ACTIVE_STATUSES,
  serializeTask,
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
      upcomingRemindersCount,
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
        .limit(5),
      Reminder.countDocuments({
        userId,
        isSent: false,
        remindAt: { $gte: now },
      }),
      ScheduleEvent.findOne({
        $or: [{ userId }, { participants: userId }],
        endAt: { $gte: now },
      }).sort({ startAt: 1 }),
      DailyReport.findOne({ userId, reportDate: todayKey }),
    ]);

    const todayMeetings = todaySchedule.filter((event) => event.eventType === 'MEETING');

    // Real 7-day IST task activity (created vs submitted/completed)
    const dayKeys = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(now.getTime() - offset * 24 * 60 * 60 * 1000);
      dayKeys.push(getIstDateKey(d));
    }
    const windowStart = getIstDayBounds(dayKeys[0]).start;
    const windowEnd = end;
    const scopeFilter =
      req.user.role === 'BOSS'
        ? {
            isArchived: { $ne: true },
            $nor: [{ isRequest: true, requestStatus: 'PENDING' }],
          }
        : assignedToMe;

    const [createdDocs, completedDocs] = await Promise.all([
      Task.find({
        ...scopeFilter,
        createdAt: { $gte: windowStart, $lte: windowEnd },
      }).select('createdAt'),
      Task.find({
        ...scopeFilter,
        status: { $in: ['COMPLETED', 'REVIEWED'] },
        completedAt: { $gte: windowStart, $lte: windowEnd },
      }).select('completedAt'),
    ]);

    const createdByDay = new Map();
    const completedByDay = new Map();
    createdDocs.forEach((doc) => {
      const k = getIstDateKey(doc.createdAt);
      createdByDay.set(k, (createdByDay.get(k) || 0) + 1);
    });
    completedDocs.forEach((doc) => {
      if (!doc.completedAt) return;
      const k = getIstDateKey(doc.completedAt);
      completedByDay.set(k, (completedByDay.get(k) || 0) + 1);
    });

    const activity7Days = dayKeys.map((key) => {
      const label = new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
      }).format(new Date(`${key}T12:00:00.000+05:30`));
      return {
        dateKey: key,
        label,
        created: createdByDay.get(key) || 0,
        completed: completedByDay.get(key) || 0,
      };
    });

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
      activity7Days,
      todaySchedule,
      todayMeetings,
      todayReportStatus: todayReport ? 'submitted' : 'pending',
      upcomingReminders,
      upcomingRemindersCount,
      nextScheduledEvent,
    };

    if (req.user.role === 'BOSS') {
      const employees = await User.find({ role: 'BUSINESS_HEAD', isActive: true })
        .select('name email role')
        .sort({ name: 1 });
      const employeeIds = employees.map((user) => user._id);

      const employeeTaskBase = {
        assignedTo: { $in: employeeIds },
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
                  statusPending: [{ $match: { status: 'PENDING' } }, { $count: 'n' }],
                  statusInProgress: [{ $match: { status: 'IN_PROGRESS' } }, { $count: 'n' }],
                  statusDelayed: [{ $match: { status: 'DELAYED' } }, { $count: 'n' }],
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
              statusPending: row?.statusPending?.[0]?.n ?? 0,
              statusInProgress: row?.statusInProgress?.[0]?.n ?? 0,
              statusDelayed: row?.statusDelayed?.[0]?.n ?? 0,
              completed: row?.completed?.[0]?.n ?? 0,
              awaitingApproval: row?.awaitingApproval?.[0]?.n ?? 0,
              overdue: row?.overdue?.[0]?.n ?? 0,
            }))
          : Promise.resolve({
              pending: 0,
              statusPending: 0,
              statusInProgress: 0,
              statusDelayed: 0,
              completed: 0,
              awaitingApproval: 0,
              overdue: 0,
            });

      const [
        employeeStats,
        perEmployeeStats,
        dailyReportsToday,
        remindedNotifsToday,
        statusGroups,
        pendingReviews,
        pendingRevisions,
      ] = await Promise.all([
        employeeTaskStats(),
        employeeIds.length
          ? Task.aggregate([
              { $match: employeeTaskBase },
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
            ])
          : [],
        employeeIds.length
          ? DailyReport.find({ userId: { $in: employeeIds }, reportDate: todayKey }).populate(
              'bossComments.userId',
              'name email role'
            )
          : [],
        employeeIds.length
          ? Notification.find({
              userId: { $in: employeeIds },
              type: 'DAILY_REPORT_REMINDER',
              createdAt: { $gte: start, $lte: end },
            }).select('userId')
          : [],
        Task.aggregate([
          {
            $match: {
              isArchived: { $ne: true },
              $nor: [{ isRequest: true, requestStatus: 'PENDING' }],
            },
          },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ]),
        employeeIds.length
          ? populateTask(
              Task.find({
                assignedTo: { $in: employeeIds },
                isArchived: { $ne: true },
                $nor: [{ isRequest: true, requestStatus: 'PENDING' }],
                status: 'COMPLETED',
              }).sort({ completedAt: -1 })
            )
          : [],
        employeeIds.length
          ? populateTask(
              Task.find({
                assignedTo: { $in: employeeIds },
                isArchived: { $ne: true },
                $nor: [{ isRequest: true, requestStatus: 'PENDING' }],
                revisedDueStatus: 'PENDING',
                status: { $nin: FINISHED_STATUSES },
              }).sort({ updatedAt: -1 })
            )
          : [],
      ]);

      const perEmpMap = new Map(perEmployeeStats.map((row) => [String(row._id), row]));
      const remindedSet = new Set(remindedNotifsToday.map((n) => String(n.userId)));

      const employeeDaily = employees
        .map((employee) => {
          const stats = perEmpMap.get(String(employee._id)) || {};
          const report = dailyReportsToday.find((row) => String(row.userId) === String(employee._id));
          return {
            user: {
              id: employee._id,
              name: employee.name,
              email: employee.email,
              role: employee.role,
            },
            activeTasks: stats.activeTasks || 0,
            awaitingApprovalTasks: stats.awaitingApprovalTasks || 0,
            completedTasks: stats.completedTasks || 0,
            overdueTasks: stats.overdueTasks || 0,
            submitted: Boolean(report),
            remindedToday: !report && remindedSet.has(String(employee._id)),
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
        })
        .sort((a, b) => {
          if (b.overdueTasks !== a.overdueTasks) return b.overdueTasks - a.overdueTasks;
          if (b.awaitingApprovalTasks !== a.awaitingApprovalTasks) {
            return b.awaitingApprovalTasks - a.awaitingApprovalTasks;
          }
          if (b.activeTasks !== a.activeTasks) return b.activeTasks - a.activeTasks;
          if (Number(b.submitted) !== Number(a.submitted)) return Number(b.submitted) - Number(a.submitted);
          if (b.completedTasks !== a.completedTasks) return b.completedTasks - a.completedTasks;
          return String(a.user.name).localeCompare(String(b.user.name));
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

      // Preserve Admin's own personal counts before overriding top-level KPIs with team stats
      payload.personalPendingCount = pendingTasksCount;
      payload.personalOverdueCount = overdueTasksCount;
      payload.personalCompletedCount = completedTasksCount;

      payload.pendingTasksCount = employeeStats.pending;
      payload.awaitingApprovalCount = employeeStats.awaitingApproval;
      payload.completedTasksCount = employeeStats.completed;
      payload.overdueTasksCount = employeeStats.overdue;

      payload.teamStatusCounts = {
        PENDING: employeeStats.statusPending,
        IN_PROGRESS: employeeStats.statusInProgress,
        DELAYED: employeeStats.statusDelayed,
        COMPLETED: employeeStats.awaitingApproval,
        REVIEWED: employeeStats.completed,
      };

      payload.bossOverview = {
        employeeDaily,
        overdueAssignedCount: employeeStats.overdue,
        allTasksSummary,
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
