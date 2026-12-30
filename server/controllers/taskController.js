const Task = require('../models/Task');
const User = require('../models/User');
const Reminder = require('../models/Reminder');
const TaskComment = require('../models/TaskComment');
const ActivityLog = require('../models/ActivityLog');
const { isValidObjectId } = require('../middleware/validateObjectId');
const { logActivity } = require('../utils/activityLogger');
const { createNotification } = require('../utils/notifyHelper');
const { getIstDateKey, getIstDayBounds, isIstDateKey } = require('../utils/dateRange');
const {
  COMPLETED_STATUSES,
  ACTIVE_STATUSES,
  idsEqual,
  escapeRegex,
  parseDate,
  serializeTask,
  canViewTask,
  resolveReminderAt,
  isTaskActiveOnDate,
} = require('../utils/taskHelpers');

const WORKLOG_STATUSES = ['PENDING', 'IN_PROGRESS', 'DONE'];
const TIME_HHMM_RE = /^\d{2}:\d{2}$/;

const populateTask = (query) =>
  query
    .populate('assignedBy', 'name email role')
    .populate('assignedTo', 'name email role')
    .populate('workLogs.addedBy', 'name role');

const normalizeWorkLogs = (rawLogs, userId, fallbackDateKey = '') => {
  if (!Array.isArray(rawLogs)) return { items: [] };
  const defaultDate = isIstDateKey(fallbackDateKey) ? fallbackDateKey : getIstDateKey();
  const items = [];

  for (const row of rawLogs) {
    const title = String(row?.title || '').trim();
    const remark = String(row?.remark || '').trim();
    const startTime = String(row?.startTime || '').trim();
    const endTime = String(row?.endTime || '').trim();
    const rawDate = String(row?.dateKey || '').trim();

    if (!title && !remark && !startTime && !endTime) {
      continue;
    }
    if (!title) {
      return { error: 'Each day task entry needs a title' };
    }
    if (startTime && !TIME_HHMM_RE.test(startTime)) {
      return { error: 'Start time must be HH:MM' };
    }
    if (endTime && !TIME_HHMM_RE.test(endTime)) {
      return { error: 'End time must be HH:MM' };
    }
    if (startTime && endTime && endTime <= startTime) {
      return { error: `End time must be after start time for "${title}"` };
    }

    const rawStatus = String(row?.status || 'DONE').toUpperCase();
    const status = WORKLOG_STATUSES.includes(rawStatus) ? rawStatus : 'DONE';
    const dateKey = isIstDateKey(rawDate) ? rawDate : defaultDate;

    items.push({
      ...(row?._id && isValidObjectId(row._id) ? { _id: row._id } : {}),
      title,
      dateKey,
      startTime,
      endTime,
      status,
      remark,
      addedBy: row?.addedBy?._id || row?.addedBy || userId,
    });
  }

  return { items };
};

const loadTask = (id) => populateTask(Task.findById(id));

const findUserById = async (id) => User.findOne({ _id: id, isActive: true });

const getBossUsers = async () => User.find({ role: 'BOSS', isActive: true });

const notifyBossUsers = async (payload) => {
  const bosses = await getBossUsers();
  await Promise.all(
    bosses.map((boss) => createNotification({ userId: boss._id, ...payload }))
  );
};

const recordStatusRemark = async ({ taskId, userId, text, remarkType }) => {
  const comment = String(text || '').trim();
  if (!comment) return;
  await TaskComment.create({
    taskId,
    userId,
    comment,
    remarkType: remarkType || 'GENERAL',
  });
};

const requireEmployeeRemark = (user, task, remark) => {
  const isAssignee = idsEqual(task.assignedTo, user._id);
  const isPersonal = idsEqual(task.assignedBy, user._id) && isAssignee;
  if (isPersonal) return null;
  if (!isAssignee) return null;
  if (!String(remark || '').trim()) {
    return 'A remark is required when you update task status';
  }
  return null;
};

const createTaskReminder = async ({ task, userId, reminderPreset, customRemindAt }) => {
  const remindAt = resolveReminderAt({
    reminderPreset,
    customRemindAt,
    dueAt: task.dueAt,
    startAt: task.startAt,
  });

  if (!remindAt) return null;

  return Reminder.create({
    userId,
    taskId: task._id,
    title: `Reminder: ${task.title}`,
    remindAt,
    isSent: false,
  });
};

const deleteTaskReminders = async (taskId) => {
  await Reminder.deleteMany({ taskId });
};

const attachLatestRemarks = async (tasks, now = new Date()) => {
  if (!tasks.length) return [];
  const taskIds = tasks.map((t) => t._id);
  const latestByTask = await TaskComment.aggregate([
    { $match: { taskId: { $in: taskIds } } },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: '$taskId',
        count: { $sum: 1 },
        comment: { $first: '$comment' },
        remarkType: { $first: '$remarkType' },
        createdAt: { $first: '$createdAt' },
        userId: { $first: '$userId' },
      },
    },
  ]);

  const userIds = [...new Set(latestByTask.map((row) => String(row.userId)).filter(Boolean))];
  const authors = userIds.length
    ? await User.find({ _id: { $in: userIds } }).select('name role').lean()
    : [];
  const authorMap = new Map(authors.map((a) => [String(a._id), a]));
  const remarkMap = new Map(latestByTask.map((row) => [String(row._id), row]));

  return tasks.map((task) => {
    const serialized = serializeTask(task, now);
    const agg = remarkMap.get(String(task._id));
    if (agg) {
      const author = authorMap.get(String(agg.userId));
      return {
        ...serialized,
        remarkCount: agg.count,
        latestRemark: {
          text: agg.comment,
          remarkType: agg.remarkType || 'GENERAL',
          createdAt: agg.createdAt,
          byName: author?.name || '',
          byRole: author?.role || '',
        },
      };
    }

    const fallbackText =
      task.adminFeedback || task.completionNotes || task.latestProgressRemark || '';
    return {
      ...serialized,
      remarkCount: fallbackText ? 1 : 0,
      latestRemark: fallbackText
        ? {
            text: fallbackText,
            remarkType: task.adminFeedback
              ? 'ADMIN_FEEDBACK'
              : task.completionNotes
                ? 'COMPLETION'
                : 'PROGRESS',
            createdAt: task.updatedAt || task.createdAt,
            byName: '',
            byRole: '',
          }
        : null,
    };
  });
};

const listTasks = async (req, res) => {
  try {
    const now = new Date();
    const { status, priority, view, search, archived, assignedTo } = req.query;
    const filter = {};

    if (archived === 'true') {
      filter.isArchived = true;
    } else if (archived !== 'all') {
      filter.isArchived = { $ne: true };
    }

    if (req.user.role !== 'BOSS') {
      filter.assignedTo = req.user._id;
    }

    if (status) {
      filter.status = String(status).toUpperCase();
    }

    if (priority) {
      filter.priority = String(priority).toUpperCase();
    }

    if (req.user.role === 'BOSS' && assignedTo && isValidObjectId(assignedTo)) {
      filter.assignedTo = assignedTo;
    }

    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      filter.$and = [
        ...(filter.$and || []),
        {
          $or: [
            { title: pattern },
            { description: pattern },
            { 'workLogs.title': pattern },
            { 'workLogs.remark': pattern },
          ],
        },
      ];
    }

    const normalizedView = String(view || 'all').toLowerCase();

    const excludePendingRequests = {
      $nor: [{ isRequest: true, requestStatus: 'PENDING' }],
    };
    // Admin oversees all non-archived tasks across the team and personal workspace.
    const bossScopeClause = excludePendingRequests;

    if (req.user.role === 'BOSS') {
      filter.$and = [...(filter.$and || []), bossScopeClause];
    }

    if (req.user.role !== 'BOSS' && ['requests', 'employee_personal'].includes(normalizedView)) {
      return res.status(403).json({ message: 'You do not have access to this task view' });
    }

    if (normalizedView === 'requests' || normalizedView === 'sent_requests') {
      return res.status(400).json({ message: 'Task request workflow is disabled' });
    }

    if (normalizedView === 'my') {
      filter.assignedTo = req.user._id;
    }

    if (normalizedView === 'pending') {
      filter.status = 'PENDING';
      filter.$and = [...(filter.$and || []), excludePendingRequests];
    }

    if (normalizedView === 'active') {
      filter.status = filter.status || { $in: ACTIVE_STATUSES };
      filter.$and = [...(filter.$and || []), excludePendingRequests];
    }

    if (normalizedView === 'overdue') {
      filter.dueAt = { $lt: now };
      filter.status = filter.status || { $nin: COMPLETED_STATUSES };
      filter.$and = [...(filter.$and || []), excludePendingRequests];
    }

    if (normalizedView === 'upcoming') {
      filter.startAt = { $gt: now };
      if (!status) filter.status = 'PENDING';
      filter.$and = [...(filter.$and || []), excludePendingRequests];
    }

    if (normalizedView === 'awaiting_approval') {
      filter.status = 'COMPLETED';
      filter.$and = [...(filter.$and || []), excludePendingRequests];
    }

    if (normalizedView === 'completed') {
      filter.status = filter.status || 'REVIEWED';
    }

    if (normalizedView === 'in_progress') {
      filter.status = 'IN_PROGRESS';
    }

    if (normalizedView === 'delayed') {
      filter.status = 'DELAYED';
    }

    if (normalizedView === 'assigned') {
      if (req.user.role === 'BOSS') {
        filter.assignedTo = { $ne: req.user._id };
      } else {
        filter.assignedTo = req.user._id;
        filter.assignedBy = { $ne: req.user._id };
      }
      filter.$and = [...(filter.$and || []), excludePendingRequests];
    }

    if (normalizedView === 'personal') {
      if (req.user.role === 'BOSS') {
        filter.assignedTo = req.user._id;
      } else {
        filter.assignedTo = req.user._id;
        filter.assignedBy = req.user._id;
      }
      filter.$and = [...(filter.$and || []), excludePendingRequests];
    }

    if (normalizedView === 'employee_personal' && req.user.role === 'BOSS') {
      filter.$and = [
        ...(filter.$and || []),
        excludePendingRequests,
        { assignedTo: { $ne: req.user._id } },
        { $expr: { $eq: ['$assignedBy', '$assignedTo'] } },
      ];
    }

    if (status && normalizedView === 'all') {
      if (String(status).toUpperCase() === 'PENDING') {
        filter.$and = [...(filter.$and || []), excludePendingRequests];
      }
    }

    // Build tab counts across the user's visible scope (respecting priority/assignedTo/search filters if any)
    const countBase = { isArchived: { $ne: true } };
    if (req.user.role === 'BOSS') {
      countBase.$and = [bossScopeClause];
      if (assignedTo && isValidObjectId(assignedTo) && normalizedView !== 'personal') {
        countBase.assignedTo = assignedTo;
      }
    } else {
      countBase.assignedTo = req.user._id;
      countBase.$and = [excludePendingRequests];
    }

    const { start: todayStart, end: todayEnd } = getIstDayBounds(now);

    const [rawTasks, scopeTasks] = await Promise.all([
      populateTask(Task.find(filter).sort({ dueAt: 1, createdAt: -1 })),
      Task.find(countBase).select('assignedBy assignedTo status isRequest requestStatus startAt dueAt'),
    ]);

    const finalTasks =
      normalizedView === 'today'
        ? rawTasks.filter((task) => isTaskActiveOnDate(task, todayStart, todayEnd, now))
        : rawTasks;

    const counts = {
      all: scopeTasks.length,
      my: 0,
      assigned: 0,
      personal: 0,
      employee_personal: 0,
      today: 0,
      upcoming: 0,
      pending: 0,
      in_progress: 0,
      delayed: 0,
      overdue: 0,
      awaiting_approval: 0,
      completed: 0,
    };

    for (const item of scopeTasks) {
      const isPendingReq = item.isRequest && item.requestStatus === 'PENDING';
      const isToMe = idsEqual(item.assignedTo, req.user._id);
      const isByMe = idsEqual(item.assignedBy, req.user._id);
      const isSelfOwned = idsEqual(item.assignedBy, item.assignedTo);

      if (isPendingReq) {
        continue;
      }

      if (isToMe) counts.my += 1;
      if (req.user.role === 'BOSS') {
        if (!isToMe) {
          counts.assigned += 1;
          if (isSelfOwned) counts.employee_personal += 1;
        }
        if (isToMe) counts.personal += 1;
      } else {
        if (isToMe && isByMe) counts.personal += 1;
        if (isToMe && !isByMe) counts.assigned += 1;
      }

      if (isTaskActiveOnDate(item, todayStart, todayEnd, now)) counts.today += 1;
      if (item.status === 'PENDING' && item.startAt && new Date(item.startAt) > now) counts.upcoming += 1;
      if (item.status === 'PENDING') counts.pending += 1;
      if (item.status === 'IN_PROGRESS') counts.in_progress += 1;
      if (item.status === 'DELAYED') counts.delayed += 1;
      if (item.dueAt && new Date(item.dueAt) < now && !COMPLETED_STATUSES.includes(item.status)) {
        counts.overdue += 1;
      }
      if (item.status === 'COMPLETED') counts.awaiting_approval += 1;
      if (item.status === 'REVIEWED') counts.completed += 1;
    }

    return res.json({
      tasks: await attachLatestRemarks(finalTasks, now),
      counts,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to load tasks' });
  }
};

const loadTaskDetail = async (taskId) => {
  const task = await loadTask(taskId);
  if (!task) return null;

  const [comments, history] = await Promise.all([
    TaskComment.find({ taskId: task._id })
      .populate('userId', 'name email role')
      .sort({ createdAt: 1 }),
    ActivityLog.find({ entityType: 'Task', entityId: task._id })
      .populate('userId', 'name email role')
      .sort({ createdAt: -1 }),
  ]);

  return {
    task: serializeTask(task),
    comments,
    history,
  };
};

const getTask = async (req, res) => {
  try {
    const task = await loadTask(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (!canViewTask(req.user, task)) {
      return res.status(403).json({ message: 'You do not have permission to view this task' });
    }

    const detail = await loadTaskDetail(task._id);
    return res.json(detail);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to load task' });
  }
};

const buildAssigneePlan = async (user, assignedTo, assignedToIds) => {
  const rawIds = Array.isArray(assignedToIds) ? assignedToIds : assignedTo ? [assignedTo] : [];
  const uniqueIds = [...new Set(rawIds.map((id) => String(id)).filter(Boolean))];

  if (!uniqueIds.length) {
    return { plans: [{ assignee: user, isRequest: false, requestStatus: 'NONE' }] };
  }

  const plans = [];

  for (const id of uniqueIds) {
    const assignee = await findUserById(id);
    if (!assignee) {
      return { error: 'One or more assignees were not found', status: 400 };
    }

    if (user.role === 'BOSS') {
      if (!['BOSS', 'BUSINESS_HEAD'].includes(assignee.role)) {
        return { error: 'Admin can assign tasks only to Admin or Employee accounts', status: 400 };
      }
      plans.push({ assignee, isRequest: false, requestStatus: 'NONE' });
    } else if (user.role === 'BUSINESS_HEAD') {
      if (!idsEqual(assignee._id, user._id)) {
        return { error: 'Employees can only create tasks for their own queue', status: 403 };
      }
      plans.push({ assignee, isRequest: false, requestStatus: 'NONE' });
    }
  }

  return { plans };
};

const createTask = async (req, res) => {
  try {
    const {
      title,
      description,
      remark,
      workLogs,
      assignedTo,
      assignedToIds,
      priority,
      startAt,
      dueAt,
      reminderPreset,
      customRemindAt,
    } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'Title is required' });
    }

    const parsedStartAt = parseDate(startAt);
    const parsedDueAt = parseDate(dueAt);

    if (parsedStartAt && parsedDueAt && parsedDueAt < parsedStartAt) {
      return res.status(400).json({ message: 'Due date & time cannot be earlier than start date & time' });
    }

    const planResult = await buildAssigneePlan(req.user, assignedTo, assignedToIds);
    if (planResult.error) {
      return res.status(planResult.status).json({ message: planResult.error });
    }

    const assigningOthers =
      req.user.role === 'BOSS' &&
      planResult.plans.some((plan) => !idsEqual(plan.assignee._id, req.user._id));

    if (assigningOthers && !parsedDueAt) {
      return res.status(400).json({ message: 'Set a due date & time when assigning tasks to Employees' });
    }

    const normalizedPreset = String(reminderPreset || 'none').toLowerCase();
    const hasRequestsOnly = planResult.plans.every((plan) => plan.isRequest);
    if (!hasRequestsOnly && normalizedPreset !== 'none') {
      if (normalizedPreset === 'custom') {
        const customDate = parseDate(customRemindAt);
        if (!customDate) {
          return res.status(400).json({ message: 'Select a valid custom reminder date & time' });
        }
        if (customDate <= new Date()) {
          return res.status(400).json({ message: 'Reminder time must be in the future (IST)' });
        }
      } else if (!parsedDueAt && !parsedStartAt) {
        return res.status(400).json({ message: 'Set a start or due date/time to use a relative reminder' });
      }
    }

    const normalizedLogsResult = normalizeWorkLogs(
      workLogs,
      req.user._id,
      parsedStartAt ? getIstDateKey(parsedStartAt) : parsedDueAt ? getIstDateKey(parsedDueAt) : ''
    );
    if (normalizedLogsResult.error) {
      return res.status(400).json({ message: normalizedLogsResult.error });
    }

    const created = [];

    for (const plan of planResult.plans) {
      const { assignee, isRequest, requestStatus } = plan;

      const cleanRemark = String(remark || '').trim();
      const task = await Task.create({
        title: String(title).trim(),
        description: description || '',
        assignedBy: req.user._id,
        assignedTo: assignee._id,
        priority: ['HIGH', 'MEDIUM', 'LOW'].includes(String(priority || 'MEDIUM').toUpperCase())
          ? String(priority || 'MEDIUM').toUpperCase()
          : 'MEDIUM',
        status: 'PENDING',
        isRequest,
        requestStatus,
        startAt: parsedStartAt,
        dueAt: parsedDueAt,
        workLogs: normalizedLogsResult.items,
        ...(cleanRemark
          ? req.user.role === 'BOSS'
            ? { adminFeedback: cleanRemark }
            : { latestProgressRemark: cleanRemark }
          : {}),
      });

      if (cleanRemark) {
        await recordStatusRemark({
          taskId: task._id,
          userId: req.user._id,
          text: cleanRemark,
          remarkType: req.user.role === 'BOSS' ? 'ADMIN_FEEDBACK' : 'GENERAL',
        });
      }

      if (!isRequest) {
        await createTaskReminder({
          task,
          userId: assignee._id,
          reminderPreset,
          customRemindAt,
        });
      }

      await logActivity({
        userId: req.user._id,
        action: isRequest ? 'TASK_REQUEST_CREATED' : 'TASK_CREATED',
        entityType: 'Task',
        entityId: task._id,
      });

      if (req.user.role === 'BUSINESS_HEAD') {
        await notifyBossUsers({
          title: 'Employee added task',
          message: `${req.user.name} created: ${task.title}`,
          type: 'TASK_CREATED',
        });
      } else if (!idsEqual(assignee._id, req.user._id)) {
        const startDate = task.startAt ? new Date(task.startAt) : null;
        const isFuture = startDate && startDate > new Date();
        await createNotification({
          userId: assignee._id,
          title: isFuture ? 'Task scheduled' : 'New task assigned',
          message: isFuture
            ? `${req.user.name} scheduled "${task.title}" for ${startDate.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`
            : `${req.user.name} assigned you: ${task.title}`,
          type: 'TASK_ASSIGNED',
        });
      }

      const populated = await loadTask(task._id);
      created.push(serializeTask(populated));
    }

    if (created.length === 1) {
      return res.status(201).json({ task: created[0], tasks: created });
    }

    return res.status(201).json({ tasks: created, task: created[0] });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to create task' });
  }
};

const updateTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (task.isArchived || task.status === 'CANCELLED') {
      return res.status(400).json({ message: 'Cancelled tasks cannot be edited' });
    }

    const isBoss = req.user.role === 'BOSS';
    const isOwnerOrAssignee =
      idsEqual(task.assignedBy, req.user._id) || idsEqual(task.assignedTo, req.user._id);

    if (!isBoss && !isOwnerOrAssignee) {
      return res.status(403).json({ message: 'You can edit only your own or assigned tasks' });
    }

    const isEmployeeAssigneeOnly =
      !isBoss &&
      idsEqual(task.assignedTo, req.user._id) &&
      !idsEqual(task.assignedBy, req.user._id);

    if (isEmployeeAssigneeOnly) {
      return res.status(403).json({
        message: 'Assigned tasks can be updated via status, remarks, attachments, and comments only',
      });
    }

    const {
      title,
      description,
      remark,
      workLogs,
      assignedTo,
      priority,
      startAt,
      dueAt,
      completionNotes,
    } = req.body;
    const prevDueMs = task.dueAt ? new Date(task.dueAt).getTime() : null;
    const prevPriority = task.priority;
    let reassigned = false;

    if (title !== undefined) {
      if (!String(title).trim()) {
        return res.status(400).json({ message: 'Title is required' });
      }
      task.title = String(title).trim();
    }

    if (description !== undefined) task.description = description;
    if (priority && ['HIGH', 'MEDIUM', 'LOW'].includes(priority)) task.priority = priority;
    if (startAt !== undefined) {
      const nextStartAt = parseDate(startAt);
      task.startAt = nextStartAt;
      if (!nextStartAt || nextStartAt > new Date()) {
        task.startNotified = false;
      }
    }
    if (dueAt !== undefined) {
      const nextDueAt = parseDate(dueAt);
      task.dueAt = nextDueAt;
      if (!nextDueAt || nextDueAt > new Date()) {
        task.overdueNotified = false;
      }
    }
    if (task.startAt && task.dueAt && task.dueAt < task.startAt) {
      return res.status(400).json({ message: 'Due date & time cannot be earlier than start date & time' });
    }
    if (completionNotes !== undefined) task.completionNotes = completionNotes;

    if (assignedTo !== undefined) {
      const assignee = await findUserById(assignedTo);
      if (!assignee) {
        return res.status(400).json({ message: 'Assigned user was not found' });
      }

      const previousAssignee = String(task.assignedTo);

      if (isBoss) {
        task.assignedTo = assignee._id;
      } else if (!idsEqual(assignee._id, req.user._id)) {
        return res.status(403).json({ message: 'Employee cannot reassign a task to the Admin' });
      } else {
        task.assignedTo = assignee._id;
      }

      if (previousAssignee !== String(task.assignedTo)) {
        reassigned = true;
        await logActivity({
          userId: req.user._id,
          action: 'TASK_REASSIGNED',
          entityType: 'Task',
          entityId: task._id,
        });
        if (!idsEqual(assignee._id, req.user._id)) {
          await createNotification({
            userId: assignee._id,
            title: 'Task reassigned',
            message: `${req.user.name} assigned you: ${task.title}`,
            type: 'TASK_ASSIGNED',
          });
        }
      }
    }

    if (workLogs !== undefined) {
      const normalizedLogsResult = normalizeWorkLogs(
        workLogs,
        req.user._id,
        task.startAt ? getIstDateKey(task.startAt) : task.dueAt ? getIstDateKey(task.dueAt) : ''
      );
      if (normalizedLogsResult.error) {
        return res.status(400).json({ message: normalizedLogsResult.error });
      }
      task.workLogs = normalizedLogsResult.items;
    }

    const cleanRemark = String(remark || '').trim();
    if (cleanRemark) {
      if (isBoss) task.adminFeedback = cleanRemark;
      else task.latestProgressRemark = cleanRemark;
      await recordStatusRemark({
        taskId: task._id,
        userId: req.user._id,
        text: cleanRemark,
        remarkType: isBoss ? 'ADMIN_FEEDBACK' : 'GENERAL',
      });
    }

    await task.save();

    const nextDueMs = task.dueAt ? new Date(task.dueAt).getTime() : null;
    const scheduleOrPriorityChanged = prevDueMs !== nextDueMs || prevPriority !== task.priority;
    if (!reassigned && scheduleOrPriorityChanged && !idsEqual(task.assignedTo, req.user._id)) {
      await createNotification({
        userId: task.assignedTo,
        title: 'Task updated',
        message: `${req.user.name} updated deadline or priority on "${task.title}"`,
        type: 'TASK_UPDATED',
      });
    } else if (!isBoss) {
      await notifyBossUsers({
        title: 'Employee updated task',
        message: `${req.user.name} updated: ${task.title}`,
        type: 'TASK_UPDATED',
      });
    }

    await logActivity({
      userId: req.user._id,
      action: 'TASK_UPDATED',
      entityType: 'Task',
      entityId: task._id,
    });

    const populated = await loadTask(task._id);
    return res.json({ task: serializeTask(populated) });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to update task' });
  }
};

const updateTaskStatus = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (!canViewTask(req.user, task)) {
      return res.status(403).json({ message: 'You do not have permission to update this task' });
    }

    if (task.isArchived || task.status === 'CANCELLED') {
      return res.status(400).json({ message: 'Cancelled tasks cannot change status' });
    }

    if (task.isRequest && task.requestStatus === 'PENDING') {
      return res.status(400).json({ message: 'This task request must be accepted before work can start' });
    }

    const remark = req.body.remark ?? req.body.comment;
    const nextStatus = String(req.body.status || '').toUpperCase();
    const sendBack = Boolean(req.body.sendBack);
    const isBoss = req.user.role === 'BOSS';
    const isAssignee = idsEqual(task.assignedTo, req.user._id);
    const isOwnPersonalTask = idsEqual(task.assignedBy, req.user._id) && isAssignee;

    if (sendBack || nextStatus === 'REVIEWED') {
      if (!isBoss) {
        return res.status(403).json({
          message:
            nextStatus === 'REVIEWED'
              ? 'Only the Admin can approve a completed task'
              : 'Only the Admin can send a task back for more work',
        });
      }
    } else if (!isAssignee) {
      return res.status(403).json({ message: 'Only the assignee can update task status' });
    }

    if (sendBack) {
      if (task.status !== 'COMPLETED') {
        return res.status(400).json({ message: 'Only submitted completions can be sent back' });
      }
      const feedback = String(req.body.adminFeedback || remark || '').trim();
      if (!feedback) {
        return res.status(400).json({ message: 'Admin feedback is required when sending a task back' });
      }
      task.status = 'IN_PROGRESS';
      task.completedAt = null;
      task.adminFeedback = feedback;
      await recordStatusRemark({
        taskId: task._id,
        userId: req.user._id,
        text: feedback,
        remarkType: 'ADMIN_FEEDBACK',
      });
      await createNotification({
        userId: task.assignedTo,
        title: 'Task needs more work',
        message: `${req.user.name} returned "${task.title}" with feedback`,
        type: 'TASK_FEEDBACK',
      });
    } else if (nextStatus === 'IN_PROGRESS') {
      if (!['PENDING', 'DELAYED'].includes(task.status)) {
        return res.status(400).json({ message: 'Only pending or delayed tasks can be started' });
      }
      const remarkError = requireEmployeeRemark(req.user, task, remark);
      if (remarkError) return res.status(400).json({ message: remarkError });
      task.status = 'IN_PROGRESS';
      if (remark) {
        task.latestProgressRemark = String(remark).trim();
        await recordStatusRemark({
          taskId: task._id,
          userId: req.user._id,
          text: remark,
          remarkType: 'PROGRESS',
        });
      }
      if (!isBoss) {
        await notifyBossUsers({
          title: 'Employee started task',
          message: `${req.user.name} started working on: ${task.title}`,
          type: 'TASK_UPDATED',
        });
      }
    } else if (nextStatus === 'DELAYED') {
      if (!['PENDING', 'IN_PROGRESS', 'DELAYED'].includes(task.status)) {
        return res.status(400).json({ message: 'This task cannot be marked as delayed' });
      }
      const remarkError = requireEmployeeRemark(req.user, task, remark);
      if (remarkError) return res.status(400).json({ message: remarkError });
      const expectedAt = parseDate(req.body.expectedCompletionAt);
      if (!expectedAt) {
        return res.status(400).json({ message: 'Expected completion date and time is required' });
      }
      if (expectedAt <= new Date()) {
        return res.status(400).json({ message: 'Expected completion date & time must be in the future (IST)' });
      }
      task.status = 'DELAYED';
      task.expectedCompletionAt = expectedAt;
      task.revisedDueAt = expectedAt;
      task.revisedDueReason = String(remark).trim();
      task.revisedDueStatus = 'PENDING';
      await recordStatusRemark({
        taskId: task._id,
        userId: req.user._id,
        text: remark,
        remarkType: 'DELAY',
      });
      await notifyBossUsers({
        title: 'Task delayed',
        message: `${req.user.name} reported a delay on "${task.title}"`,
        type: 'TASK_DELAY',
      });
    } else if (nextStatus === 'COMPLETED') {
      const canCompleteDirectly = isOwnPersonalTask && ['PENDING', 'IN_PROGRESS', 'DELAYED'].includes(task.status);
      const canCompleteNormally = ['IN_PROGRESS', 'DELAYED'].includes(task.status);

      if (!canCompleteDirectly && !canCompleteNormally) {
        return res.status(400).json({ message: 'Start or resume the task before marking it completed' });
      }

      const completionText = String(req.body.completionNotes || remark || '').trim();
      if (!isOwnPersonalTask && !completionText) {
        return res.status(400).json({ message: 'Completion remark is required' });
      }

      task.status = isOwnPersonalTask ? 'REVIEWED' : 'COMPLETED';
      task.completedAt = new Date();
      if (task.revisedDueStatus === 'PENDING') {
        task.revisedDueStatus = 'NONE';
      }
      if (completionText) {
        task.completionNotes = completionText;
        await recordStatusRemark({
          taskId: task._id,
          userId: req.user._id,
          text: completionText,
          remarkType: 'COMPLETION',
        });
      }

      if (!isOwnPersonalTask) {
        await notifyBossUsers({
          title: 'Task submitted for approval',
          message: `${req.user.name} completed: ${task.title}`,
          type: 'TASK_REVIEW',
        });
      } else if (!isBoss) {
        await notifyBossUsers({
          title: 'Employee completed task',
          message: `${req.user.name} completed: ${task.title}`,
          type: 'TASK_UPDATED',
        });
      }
    } else if (nextStatus === 'REVIEWED') {
      if (task.status !== 'COMPLETED') {
        return res.status(400).json({ message: 'Only completed tasks can be approved' });
      }
      const feedback = String(req.body.adminFeedback || remark || '').trim();
      task.status = 'REVIEWED';
      if (feedback) {
        task.adminFeedback = feedback;
        await recordStatusRemark({
          taskId: task._id,
          userId: req.user._id,
          text: feedback,
          remarkType: 'ADMIN_FEEDBACK',
        });
      }
      await createNotification({
        userId: task.assignedTo,
        title: 'Task approved',
        message: `${req.user.name} approved "${task.title}"`,
        type: 'TASK_APPROVED',
      });
    } else {
      return res.status(400).json({ message: 'Unsupported status change' });
    }

    await task.save();

    if (['COMPLETED', 'REVIEWED'].includes(task.status)) {
      await Reminder.deleteMany({ taskId: task._id, isSent: false });
    }

    await logActivity({
      userId: req.user._id,
      action: sendBack ? 'TASK_SENT_BACK' : `TASK_STATUS_${task.status}`,
      entityType: 'Task',
      entityId: task._id,
    });

    const populated = await loadTask(task._id);
    return res.json({ task: serializeTask(populated) });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to update task status' });
  }
};

const handleRevisedDue = async (req, res) => {
  try {
    if (req.user.role !== 'BOSS') {
      return res.status(403).json({ message: 'Only the Admin can review revised deadlines' });
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (task.revisedDueStatus !== 'PENDING' || !task.revisedDueAt) {
      return res.status(400).json({ message: 'There is no pending revised deadline on this task' });
    }

    const action = String(req.body.action || '').toUpperCase();
    const feedback = String(req.body.adminFeedback || '').trim();

    if (action === 'APPROVE') {
      task.dueAt = task.revisedDueAt;
      task.revisedDueStatus = 'APPROVED';
      task.overdueNotified = false;
      if (task.status === 'DELAYED') {
        task.status = 'IN_PROGRESS';
      }
      await createNotification({
        userId: task.assignedTo,
        title: 'Revised deadline approved',
        message: `New due time for "${task.title}" was approved`,
        type: 'TASK_REVISION',
      });
    } else if (action === 'REJECT') {
      task.revisedDueStatus = 'REJECTED';
      task.revisedDueAt = null;
      if (feedback) {
        task.adminFeedback = feedback;
        await recordStatusRemark({
          taskId: task._id,
          userId: req.user._id,
          text: feedback,
          remarkType: 'REVISION',
        });
      }
      await createNotification({
        userId: task.assignedTo,
        title: 'Revised deadline rejected',
        message: feedback || `Admin did not approve the new timeline for "${task.title}"`,
        type: 'TASK_REVISION',
      });
    } else {
      return res.status(400).json({ message: 'Action must be APPROVE or REJECT' });
    }

    await task.save();
    await logActivity({
      userId: req.user._id,
      action: action === 'APPROVE' ? 'TASK_REVISED_DUE_APPROVED' : 'TASK_REVISED_DUE_REJECTED',
      entityType: 'Task',
      entityId: task._id,
    });

    const populated = await loadTask(task._id);
    return res.json({ task: serializeTask(populated) });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to update revised deadline' });
  }
};

const cancelTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (task.isArchived || task.status === 'CANCELLED') {
      return res.status(400).json({ message: 'Task is already cancelled' });
    }

    if (task.status === 'REVIEWED') {
      return res.status(400).json({ message: 'Completed and approved tasks cannot be cancelled' });
    }

    const isBoss = req.user.role === 'BOSS';
    const isSelfCreatedPersonal =
      idsEqual(task.assignedBy, req.user._id) && idsEqual(task.assignedTo, req.user._id);
    const isPendingOwnRequest =
      task.isRequest &&
      task.requestStatus === 'PENDING' &&
      idsEqual(task.assignedBy, req.user._id);

    if (!isBoss && !isSelfCreatedPersonal && !isPendingOwnRequest) {
      return res.status(403).json({ message: 'You can cancel only self-created personal tasks or pending requests' });
    }

    if (isPendingOwnRequest) {
      task.isRequest = false;
      task.requestStatus = 'REJECTED';
    }

    task.status = 'CANCELLED';
    task.isArchived = true;
    if (task.revisedDueStatus === 'PENDING') {
      task.revisedDueStatus = 'NONE';
    }
    await task.save();
    await deleteTaskReminders(task._id);

    await logActivity({
      userId: req.user._id,
      action: 'TASK_CANCELLED',
      entityType: 'Task',
      entityId: task._id,
    });

    const notifyUserId = idsEqual(task.assignedTo, req.user._id) ? task.assignedBy : task.assignedTo;
    if (notifyUserId && !idsEqual(notifyUserId, req.user._id)) {
      await createNotification({
        userId: notifyUserId,
        title: 'Task cancelled',
        message: `${req.user.name} cancelled: ${task.title}`,
        type: 'TASK_CANCELLED',
      });
    }

    const populated = await loadTask(task._id);
    return res.json({ task: serializeTask(populated) });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to cancel task' });
  }
};

const addAttachments = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (!canViewTask(req.user, task)) {
      return res.status(403).json({ message: 'You do not have permission to update this task' });
    }

    if (task.isArchived || task.status === 'CANCELLED') {
      return res.status(400).json({ message: 'Cancelled tasks cannot receive attachments' });
    }

    const files = req.files || [];
    if (!files.length) {
      return res.status(400).json({ message: 'Select at least one file to upload' });
    }

    const uploadedAt = new Date();
    files.forEach((file) => {
      task.attachments.push({
        filename: file.filename,
        originalName: file.originalname,
        path: `/uploads/${file.filename}`,
        uploadedAt,
      });
    });

    await task.save();

    if (['COMPLETED', 'REVIEWED'].includes(task.status)) {
      await Reminder.deleteMany({ taskId: task._id, isSent: false });
    }

    await logActivity({
      userId: req.user._id,
      action: 'TASK_ATTACHMENT_UPLOADED',
      entityType: 'Task',
      entityId: task._id,
    });

    const recipientIds = [task.assignedBy, task.assignedTo]
      .map((value) => String(value))
      .filter((value, index, list) => list.indexOf(value) === index)
      .filter((value) => value !== String(req.user._id));

    await Promise.all(
      recipientIds.map((userId) =>
        createNotification({
          userId,
          title: 'New task attachment',
          message: `${req.user.name} uploaded ${files.length === 1 ? 'a file' : `${files.length} files`} on: ${task.title}`,
          type: 'TASK_ATTACHMENT',
        })
      )
    );

    const detail = await loadTaskDetail(task._id);
    return res.status(201).json(detail);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to upload attachments' });
  }
};

const addComment = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (!canViewTask(req.user, task)) {
      return res.status(403).json({ message: 'You do not have permission to comment on this task' });
    }

    if (task.isArchived || task.status === 'CANCELLED') {
      return res.status(400).json({ message: 'Cancelled tasks cannot receive comments' });
    }

    const commentText = String(req.body.comment ?? req.body.remark ?? '').trim();
    if (!commentText) {
      return res.status(400).json({ message: 'Remark is required' });
    }

    const isBoss = req.user.role === 'BOSS';
    await TaskComment.create({
      taskId: task._id,
      userId: req.user._id,
      comment: commentText,
      remarkType: isBoss ? 'ADMIN_FEEDBACK' : 'GENERAL',
    });

    if (isBoss) {
      task.adminFeedback = commentText;
    } else {
      task.latestProgressRemark = commentText;
    }
    await task.save();

    await logActivity({
      userId: req.user._id,
      action: 'TASK_COMMENT_ADDED',
      entityType: 'Task',
      entityId: task._id,
    });

    const recipientIds = [task.assignedBy, task.assignedTo]
      .map((value) => String(value))
      .filter((value, index, list) => list.indexOf(value) === index)
      .filter((value) => value !== String(req.user._id));

    await Promise.all(
      recipientIds.map((userId) =>
        createNotification({
          userId,
          title: 'New task comment',
          message: `${req.user.name} commented on: ${task.title}`,
          type: 'TASK_COMMENT',
        })
      )
    );

    const detail = await loadTaskDetail(task._id);
    return res.status(201).json(detail);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to add comment' });
  }
};

const updateCompletionNotes = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const isBoss = req.user.role === 'BOSS';
    const isAssignee = idsEqual(task.assignedTo, req.user._id);

    if (!isBoss && !isAssignee) {
      return res.status(403).json({ message: 'Only the assignee or Admin can update completion notes' });
    }

    if (task.isArchived || task.status === 'CANCELLED') {
      return res.status(400).json({ message: 'Cancelled tasks cannot be updated' });
    }

    task.completionNotes = String(req.body.completionNotes || '');
    await task.save();

    if (['COMPLETED', 'REVIEWED'].includes(task.status)) {
      await Reminder.deleteMany({ taskId: task._id, isSent: false });
    }

    await logActivity({
      userId: req.user._id,
      action: 'TASK_COMPLETION_NOTES_UPDATED',
      entityType: 'Task',
      entityId: task._id,
    });

    if (req.user.role === 'BUSINESS_HEAD') {
      await notifyBossUsers({
        title: 'Employee updated completion note',
        message: `${req.user.name} updated completion notes on: ${task.title}`,
        type: 'TASK_UPDATED',
      });
    } else if (!idsEqual(task.assignedTo, req.user._id)) {
      await createNotification({
        userId: task.assignedTo,
        title: 'Completion notes updated',
        message: `${req.user.name} updated completion notes on: ${task.title}`,
        type: 'TASK_UPDATED',
      });
    }

    const detail = await loadTaskDetail(task._id);
    return res.json(detail);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to update completion notes' });
  }
};

const addWorkLog = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }
    if (!canViewTask(req.user, task)) {
      return res.status(403).json({ message: 'You do not have permission to update this task' });
    }
    if (task.isArchived || task.status === 'CANCELLED') {
      return res.status(400).json({ message: 'Cancelled tasks cannot receive day task entries' });
    }

    const normalized = normalizeWorkLogs([req.body], req.user._id, req.body?.dateKey);
    if (normalized.error) {
      return res.status(400).json({ message: normalized.error });
    }
    if (!normalized.items.length) {
      return res.status(400).json({ message: 'Enter a task title for this day entry' });
    }

    const entry = normalized.items[0];
    task.workLogs.push(entry);
    await task.save();

    await logActivity({
      userId: req.user._id,
      action: 'TASK_WORKLOG_ADDED',
      entityType: 'Task',
      entityId: task._id,
    });

    if (req.user.role === 'BUSINESS_HEAD') {
      await notifyBossUsers({
        title: 'Employee added day task entry',
        message: `${req.user.name} logged "${entry.title}" on: ${task.title}`,
        type: 'TASK_UPDATED',
      });
    } else if (!idsEqual(task.assignedTo, req.user._id)) {
      await createNotification({
        userId: task.assignedTo,
        title: 'Admin added day task entry',
        message: `${req.user.name} added "${entry.title}" on: ${task.title}`,
        type: 'TASK_UPDATED',
      });
    }

    const detail = await loadTaskDetail(task._id);
    return res.status(201).json(detail);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to add day task entry' });
  }
};

const updateWorkLog = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }
    if (!canViewTask(req.user, task)) {
      return res.status(403).json({ message: 'You do not have permission to update this task' });
    }
    if (task.isArchived || task.status === 'CANCELLED') {
      return res.status(400).json({ message: 'Cancelled tasks cannot be updated' });
    }

    const entry = task.workLogs.id(req.params.logId);
    if (!entry) {
      return res.status(404).json({ message: 'Day task entry not found' });
    }

    const candidate = {
      _id: entry._id,
      title: req.body.title !== undefined ? req.body.title : entry.title,
      dateKey: req.body.dateKey !== undefined ? req.body.dateKey : entry.dateKey,
      startTime: req.body.startTime !== undefined ? req.body.startTime : entry.startTime,
      endTime: req.body.endTime !== undefined ? req.body.endTime : entry.endTime,
      status: req.body.status !== undefined ? req.body.status : entry.status,
      remark: req.body.remark !== undefined ? req.body.remark : entry.remark,
      addedBy: entry.addedBy,
    };

    const normalized = normalizeWorkLogs([candidate], req.user._id, candidate.dateKey);
    if (normalized.error) {
      return res.status(400).json({ message: normalized.error });
    }
    if (!normalized.items.length) {
      return res.status(400).json({ message: 'Title is required' });
    }

    Object.assign(entry, normalized.items[0]);
    await task.save();

    await logActivity({
      userId: req.user._id,
      action: 'TASK_WORKLOG_UPDATED',
      entityType: 'Task',
      entityId: task._id,
    });

    if (req.user.role === 'BUSINESS_HEAD') {
      await notifyBossUsers({
        title: 'Employee updated day task',
        message: `${req.user.name} updated "${entry.title}" on: ${task.title}`,
        type: 'TASK_UPDATED',
      });
    } else if (!idsEqual(task.assignedTo, req.user._id)) {
      await createNotification({
        userId: task.assignedTo,
        title: 'Admin updated day task',
        message: `${req.user.name} updated "${entry.title}" on: ${task.title}`,
        type: 'TASK_UPDATED',
      });
    }

    const detail = await loadTaskDetail(task._id);
    return res.json(detail);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to update day task entry' });
  }
};

const deleteWorkLog = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }
    if (task.isArchived || task.status === 'CANCELLED') {
      return res.status(400).json({ message: 'Cancelled tasks cannot be updated' });
    }

    const entry = task.workLogs.id(req.params.logId);
    if (!entry) {
      return res.status(404).json({ message: 'Day task entry not found' });
    }

    const canDelete =
      req.user.role === 'BOSS' ||
      idsEqual(entry.addedBy, req.user._id) ||
      idsEqual(task.assignedBy, req.user._id);

    if (!canDelete) {
      return res.status(403).json({ message: 'You can delete only your own day task entries' });
    }

    const entryTitle = entry.title;
    entry.deleteOne();
    await task.save();

    if (req.user.role === 'BUSINESS_HEAD') {
      await notifyBossUsers({
        title: 'Employee removed day task',
        message: `${req.user.name} removed "${entryTitle}" from: ${task.title}`,
        type: 'TASK_UPDATED',
      });
    } else if (!idsEqual(task.assignedTo, req.user._id)) {
      await createNotification({
        userId: task.assignedTo,
        title: 'Admin removed day task',
        message: `${req.user.name} removed "${entryTitle}" from: ${task.title}`,
        type: 'TASK_UPDATED',
      });
    }

    const detail = await loadTaskDetail(task._id);
    return res.json(detail);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to delete day task entry' });
  }
};

const deleteTask = async (req, res) => {
  try {
    if (req.user.role !== 'BOSS') {
      return res.status(403).json({ message: 'Only the Admin can delete tasks' });
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    await Promise.all([
      TaskComment.deleteMany({ taskId: task._id }),
      deleteTaskReminders(task._id),
      ActivityLog.deleteMany({ entityType: 'Task', entityId: task._id }),
      Task.deleteOne({ _id: task._id }),
    ]);

    if (!idsEqual(task.assignedTo, req.user._id)) {
      await createNotification({
        userId: task.assignedTo,
        title: 'Task removed',
        message: `${req.user.name} removed task: ${task.title}`,
        type: 'TASK_DELETED',
      });
    }

    return res.json({ message: 'Task deleted', deletedId: String(task._id) });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to delete task' });
  }
};

module.exports = {
  listTasks,
  getTask,
  createTask,
  updateTask,
  updateTaskStatus,
  handleRevisedDue,
  cancelTask,
  deleteTask,
  addAttachments,
  addComment,
  updateCompletionNotes,
  addWorkLog,
  updateWorkLog,
  deleteWorkLog,
};
