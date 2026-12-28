const Task = require('../models/Task');
const User = require('../models/User');
const Reminder = require('../models/Reminder');
const TaskComment = require('../models/TaskComment');
const ActivityLog = require('../models/ActivityLog');
const { logActivity } = require('../utils/activityLogger');
const { createNotification } = require('../utils/notifyHelper');
const {
  COMPLETED_STATUSES,
  idsEqual,
  escapeRegex,
  parseDate,
  serializeTask,
  canViewTask,
  resolveReminderAt,
} = require('../utils/taskHelpers');

const populateTask = (query) =>
  query.populate('assignedBy', 'name email role').populate('assignedTo', 'name email role');

const loadTask = (id) => populateTask(Task.findById(id));

const findUserById = async (id) => User.findOne({ _id: id, isActive: true });

const getBossUser = async () => User.findOne({ role: 'BOSS', isActive: true });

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

const listTasks = async (req, res) => {
  try {
    const now = new Date();
    const { status, priority, view, search, archived } = req.query;
    const filter = {};

    if (archived === 'true') {
      filter.isArchived = true;
    } else if (archived !== 'all') {
      filter.isArchived = { $ne: true };
    }

    if (req.user.role !== 'BOSS') {
      filter.$or = [{ assignedBy: req.user._id }, { assignedTo: req.user._id }];
    }

    if (status) {
      filter.status = String(status).toUpperCase();
    }

    if (priority) {
      filter.priority = String(priority).toUpperCase();
    }

    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      filter.$and = [...(filter.$and || []), { $or: [{ title: pattern }, { description: pattern }] }];
    }

    const normalizedView = String(view || 'all').toLowerCase();

    if (normalizedView === 'my') {
      filter.assignedTo = req.user._id;
    }

    if (normalizedView === 'overdue') {
      filter.dueAt = { $lt: now };
      filter.status = filter.status || { $nin: COMPLETED_STATUSES };
    }

    if (normalizedView === 'requests') {
      filter.isRequest = true;
      filter.requestStatus = 'PENDING';
    }

    const tasks = await populateTask(Task.find(filter).sort({ dueAt: 1, createdAt: -1 }));

    return res.json({
      tasks: tasks.map((task) => serializeTask(task, now)),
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

const createTask = async (req, res) => {
  try {
    const {
      title,
      description,
      assignedTo,
      priority,
      startAt,
      dueAt,
      reminderPreset,
      customRemindAt,
    } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'Title is required' });
    }

    const assignee = assignedTo ? await findUserById(assignedTo) : req.user;

    if (!assignee) {
      return res.status(400).json({ message: 'Assigned user was not found' });
    }

    let isRequest = false;
    let requestStatus = 'NONE';

    if (req.user.role === 'BOSS') {
      if (!['BOSS', 'BUSINESS_HEAD'].includes(assignee.role)) {
        return res.status(400).json({ message: 'Boss can assign tasks only to Boss or Business Head' });
      }
    } else if (req.user.role === 'BUSINESS_HEAD') {
      if (idsEqual(assignee._id, req.user._id)) {
        isRequest = false;
        requestStatus = 'NONE';
      } else if (assignee.role === 'BOSS') {
        isRequest = true;
        requestStatus = 'PENDING';
      } else {
        return res.status(403).json({ message: 'Business Head can assign tasks only to self or request the Boss' });
      }
    }

    const task = await Task.create({
      title: String(title).trim(),
      description: description || '',
      assignedBy: req.user._id,
      assignedTo: assignee._id,
      priority: ['HIGH', 'MEDIUM', 'LOW'].includes(priority) ? priority : 'MEDIUM',
      status: 'PENDING',
      isRequest,
      requestStatus,
      startAt: parseDate(startAt),
      dueAt: parseDate(dueAt),
    });

    await createTaskReminder({
      task,
      userId: assignee._id,
      reminderPreset,
      customRemindAt,
    });

    await logActivity({
      userId: req.user._id,
      action: isRequest ? 'TASK_REQUEST_CREATED' : 'TASK_CREATED',
      entityType: 'Task',
      entityId: task._id,
    });

    if (isRequest) {
      await createNotification({
        userId: assignee._id,
        title: 'New task request',
        message: `${req.user.name} requested: ${task.title}`,
        type: 'TASK_REQUEST',
      });
    } else if (!idsEqual(assignee._id, req.user._id)) {
      await createNotification({
        userId: assignee._id,
        title: 'New task assigned',
        message: `${req.user.name} assigned you: ${task.title}`,
        type: 'TASK_ASSIGNED',
      });
    }

    const populated = await loadTask(task._id);
    return res.status(201).json({ task: serializeTask(populated) });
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

    const { title, description, assignedTo, priority, startAt, dueAt, completionNotes } = req.body;

    if (title !== undefined) {
      if (!String(title).trim()) {
        return res.status(400).json({ message: 'Title is required' });
      }
      task.title = String(title).trim();
    }

    if (description !== undefined) task.description = description;
    if (priority && ['HIGH', 'MEDIUM', 'LOW'].includes(priority)) task.priority = priority;
    if (startAt !== undefined) task.startAt = parseDate(startAt);
    if (dueAt !== undefined) {
      const nextDueAt = parseDate(dueAt);
      task.dueAt = nextDueAt;
      if (!nextDueAt || nextDueAt > new Date()) {
        task.overdueNotified = false;
      }
    }
    if (completionNotes !== undefined) task.completionNotes = completionNotes;

    if (assignedTo !== undefined) {
      const assignee = await findUserById(assignedTo);
      if (!assignee) {
        return res.status(400).json({ message: 'Assigned user was not found' });
      }

      if (isBoss) {
        task.assignedTo = assignee._id;
      } else if (!idsEqual(assignee._id, req.user._id)) {
        return res.status(403).json({ message: 'Business Head cannot reassign a task to the Boss' });
      } else {
        task.assignedTo = assignee._id;
      }
    }

    await task.save();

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

    const nextStatus = String(req.body.status || '').toUpperCase();
    const isBoss = req.user.role === 'BOSS';
    const isAssignee = idsEqual(task.assignedTo, req.user._id);
    const isOwnBossTask = isBoss && isAssignee;

    if (!isBoss && !isAssignee) {
      return res.status(403).json({ message: 'Only the assignee or Boss can update task status' });
    }

    if (nextStatus === 'IN_PROGRESS') {
      if (task.status !== 'PENDING') {
        return res.status(400).json({ message: 'Only pending tasks can be started' });
      }
      task.status = 'IN_PROGRESS';
    } else if (nextStatus === 'COMPLETED') {
      const canCompleteDirectly = isOwnBossTask && ['PENDING', 'IN_PROGRESS'].includes(task.status);
      const canCompleteNormally = task.status === 'IN_PROGRESS';

      if (!canCompleteDirectly && !canCompleteNormally) {
        return res.status(400).json({ message: 'Task must be in progress before it can be completed' });
      }

      task.status = 'COMPLETED';
      task.completedAt = new Date();
      if (req.body.completionNotes !== undefined) {
        task.completionNotes = req.body.completionNotes;
      }

      if (!isBoss) {
        const boss = await getBossUser();
        if (boss) {
          await createNotification({
            userId: boss._id,
            title: 'Task ready for review',
            message: `${req.user.name} completed: ${task.title}`,
            type: 'TASK_REVIEW',
          });
        }
      }
    } else if (nextStatus === 'REVIEWED') {
      if (!isBoss) {
        return res.status(403).json({ message: 'Only the Boss can approve a completed task' });
      }
      if (task.status !== 'COMPLETED') {
        return res.status(400).json({ message: 'Only completed tasks can be reviewed' });
      }
      task.status = 'REVIEWED';
    } else {
      return res.status(400).json({ message: 'Unsupported status change' });
    }

    await task.save();

    await logActivity({
      userId: req.user._id,
      action: `TASK_STATUS_${task.status}`,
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

const handleRequestAction = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (!task.isRequest || task.requestStatus !== 'PENDING') {
      return res.status(400).json({ message: 'This task is not a pending request' });
    }

    const action = String(req.body.action || '').toUpperCase();
    const businessHeadId = task.assignedBy;

    if (action === 'ACCEPT') {
      task.requestStatus = 'ACCEPTED';
      task.isRequest = false;
      task.status = 'PENDING';
    } else if (action === 'REJECT') {
      task.requestStatus = 'REJECTED';
      task.status = 'CANCELLED';
    } else {
      return res.status(400).json({ message: 'Action must be ACCEPT or REJECT' });
    }

    await task.save();

    await logActivity({
      userId: req.user._id,
      action: action === 'ACCEPT' ? 'TASK_REQUEST_ACCEPTED' : 'TASK_REQUEST_REJECTED',
      entityType: 'Task',
      entityId: task._id,
    });

    await createNotification({
      userId: businessHeadId,
      title: action === 'ACCEPT' ? 'Task request accepted' : 'Task request rejected',
      message:
        action === 'ACCEPT'
          ? `Boss accepted your request: ${task.title}`
          : `Boss rejected your request: ${task.title}`,
      type: 'TASK_REQUEST',
    });

    const populated = await loadTask(task._id);
    return res.json({ task: serializeTask(populated) });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to update task request' });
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

    const isBoss = req.user.role === 'BOSS';
    const isSelfCreatedPersonal =
      idsEqual(task.assignedBy, req.user._id) && idsEqual(task.assignedTo, req.user._id);

    if (!isBoss && !isSelfCreatedPersonal) {
      return res.status(403).json({ message: 'You can cancel only self-created personal tasks' });
    }

    task.status = 'CANCELLED';
    task.isArchived = true;
    await task.save();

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

    await logActivity({
      userId: req.user._id,
      action: 'TASK_ATTACHMENT_UPLOADED',
      entityType: 'Task',
      entityId: task._id,
    });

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

    const commentText = String(req.body.comment || '').trim();
    if (!commentText) {
      return res.status(400).json({ message: 'Comment is required' });
    }

    await TaskComment.create({
      taskId: task._id,
      userId: req.user._id,
      comment: commentText,
    });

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
      return res.status(403).json({ message: 'Only the assignee or Boss can update completion notes' });
    }

    if (task.isArchived || task.status === 'CANCELLED') {
      return res.status(400).json({ message: 'Cancelled tasks cannot be updated' });
    }

    task.completionNotes = String(req.body.completionNotes || '');
    await task.save();

    await logActivity({
      userId: req.user._id,
      action: 'TASK_COMPLETION_NOTES_UPDATED',
      entityType: 'Task',
      entityId: task._id,
    });

    const detail = await loadTaskDetail(task._id);
    return res.json(detail);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to update completion notes' });
  }
};

module.exports = {
  listTasks,
  getTask,
  createTask,
  updateTask,
  updateTaskStatus,
  handleRequestAction,
  cancelTask,
  addAttachments,
  addComment,
  updateCompletionNotes,
};
