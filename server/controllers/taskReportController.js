const Task = require('../models/Task');
const User = require('../models/User');
const { getIstDateKey, getIstDayBounds } = require('../utils/dateRange');
const { COMPLETED_STATUSES, ACTIVE_STATUSES, isOverdueTask } = require('../utils/taskHelpers');

const subtractDays = (key, days) => {
  const date = new Date(`${key}T12:00:00.000+05:30`);
  date.setDate(date.getDate() - days);
  return getIstDateKey(date);
};

const getTaskReports = async (req, res) => {
  try {
    const period = String(req.query.period || 'week').toLowerCase();
    const now = new Date();
    const todayKey = getIstDateKey(now);

    let startKey = todayKey;
    if (period === 'day') {
      startKey = todayKey;
    } else if (period === 'month') {
      startKey = subtractDays(todayKey, 29);
    } else {
      startKey = subtractDays(todayKey, 6);
    }

    const rangeStart = getIstDayBounds(startKey).start;
    const rangeEnd = getIstDayBounds(todayKey).end;

    const filter = {
      isArchived: { $ne: true },
      createdAt: { $gte: rangeStart, $lte: rangeEnd },
    };

    if (req.user.role !== 'BOSS') {
      filter.assignedTo = req.user._id;
    }

    const tasks = await Task.find(filter)
      .populate('assignedTo', 'name email role')
      .populate('assignedBy', 'name email role');

    const summary = {
      total: tasks.length,
      assigned: 0,
      completed: 0,
      pending: 0,
      inProgress: 0,
      delayed: 0,
      overdue: 0,
      completionRate: 0,
    };

    const byEmployee = {};

    tasks.forEach((task) => {
      const status = task.status;
      if (ACTIVE_STATUSES.includes(status)) summary.pending += 1;
      if (status === 'IN_PROGRESS') summary.inProgress += 1;
      if (status === 'DELAYED') summary.delayed += 1;
      if (COMPLETED_STATUSES.includes(status)) summary.completed += 1;
      if (isOverdueTask(task, now)) summary.overdue += 1;
      if (task.assignedTo && String(task.assignedTo._id) !== String(req.user._id)) {
        summary.assigned += 1;
      }

      const employeeId = String(task.assignedTo?._id || task.assignedTo || 'unknown');
      if (!byEmployee[employeeId]) {
        byEmployee[employeeId] = {
          user: task.assignedTo,
          total: 0,
          completed: 0,
          pending: 0,
          delayed: 0,
          overdue: 0,
        };
      }
      const bucket = byEmployee[employeeId];
      bucket.total += 1;
      if (COMPLETED_STATUSES.includes(status)) bucket.completed += 1;
      if (ACTIVE_STATUSES.includes(status)) bucket.pending += 1;
      if (status === 'DELAYED') bucket.delayed += 1;
      if (isOverdueTask(task, now)) bucket.overdue += 1;
    });

    summary.completionRate =
      summary.total === 0 ? 0 : Math.round((summary.completed / summary.total) * 100);

    const delayRecords = tasks
      .filter((task) => task.revisedDueReason || task.status === 'DELAYED')
      .map((task) => ({
        taskId: task._id,
        title: task.title,
        assignee: task.assignedTo,
        status: task.status,
        revisedDueReason: task.revisedDueReason,
        revisedDueAt: task.revisedDueAt,
        revisedDueStatus: task.revisedDueStatus,
        dueAt: task.dueAt,
      }))
      .slice(0, 40);

    let adminPersonal = null;
    if (req.user.role === 'BOSS') {
      const personalTasks = tasks.filter(
        (task) =>
          String(task.assignedTo?._id || task.assignedTo) === String(req.user._id) &&
          String(task.assignedBy?._id || task.assignedBy) === String(req.user._id)
      );
      adminPersonal = {
        total: personalTasks.length,
        completed: personalTasks.filter((t) => COMPLETED_STATUSES.includes(t.status)).length,
        pending: personalTasks.filter((t) => ACTIVE_STATUSES.includes(t.status)).length,
        overdue: personalTasks.filter((t) => isOverdueTask(t, now)).length,
      };
    }

    return res.json({
      period,
      range: { start: startKey, end: todayKey },
      summary,
      byEmployee: Object.values(byEmployee).filter(
        (row) => row.user?.role === 'BUSINESS_HEAD' || String(row.user?._id) !== String(req.user._id)
      ),
      adminPersonal,
      delayRecords,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to load task reports' });
  }
};

module.exports = { getTaskReports };