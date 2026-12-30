const Reminder = require('../models/Reminder');
const Task = require('../models/Task');
const ScheduleEvent = require('../models/ScheduleEvent');
const User = require('../models/User');
const { dispatchDueRemindersForUser } = require('../jobs/reminderCron');
const { createNotification } = require('../utils/notifyHelper');
const { canViewTask, idsEqual, parseDate, resolveReminderAt } = require('../utils/taskHelpers');

const formatIstReminderTime = (value) =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(value));

const notifyReminderActivity = async ({ actor, ownerId, reminder, action }) => {
  const type = reminder.eventId ? 'MEETING_REMINDER' : 'REMINDER';
  const whenLabel = reminder.remindAt ? `${formatIstReminderTime(reminder.remindAt)} IST` : '';

  if (actor.role !== 'BOSS') {
    const bosses = await User.find({ role: 'BOSS', isActive: true }).select('_id');
    const actionLabel =
      action === 'created' ? 'added' : action === 'updated' ? 'updated' : 'removed';
    await Promise.all(
      bosses.map((boss) =>
        createNotification({
          userId: boss._id,
          title: `Employee ${actionLabel} reminder`,
          message:
            action === 'removed'
              ? `${actor.name} removed reminder "${reminder.title}"`
              : `${actor.name} ${actionLabel} reminder "${reminder.title}" (${whenLabel})`,
          type,
        })
      )
    );
    return;
  }

  if (ownerId && !idsEqual(ownerId, actor._id)) {
    const title =
      action === 'created'
        ? 'New reminder scheduled'
        : action === 'updated'
          ? 'Reminder updated'
          : 'Reminder removed';
    const message =
      action === 'removed'
        ? `${actor.name} removed reminder "${reminder.title}"`
        : `${actor.name} ${action === 'created' ? 'scheduled' : 'updated'} reminder "${reminder.title}" (${whenLabel})`;
    await createNotification({
      userId: ownerId,
      title,
      message,
      type,
    });
  }
};

const populateReminder = (query) =>
  query
    .populate('userId', 'name email role')
    .populate('taskId', 'title dueAt status')
    .populate('eventId', 'title startAt eventType');

const serializeReminder = (reminder) => {
  const plain = typeof reminder.toObject === 'function' ? reminder.toObject() : { ...reminder };
  return { ...plain, id: plain._id };
};

const canManageReminder = (user, reminder) => user.role === 'BOSS' || idsEqual(reminder.userId, user._id);

const resolveOwnerId = async (req) => {
  if (req.body.userId && !idsEqual(req.body.userId, req.user._id)) {
    if (req.user.role !== 'BOSS') return { error: 'You can create reminders only for yourself', status: 403 };
    const owner = await User.findOne({ _id: req.body.userId, isActive: true });
    if (!owner) return { error: 'Reminder owner was not found', status: 400 };
    return { ownerId: owner._id };
  }
  return { ownerId: req.user._id };
};

const assertLinkedResources = async (user, taskId, eventId) => {
  if (taskId && eventId) {
    return { error: 'Link a reminder to either a task or an event, not both', status: 400 };
  }

  if (taskId) {
    const task = await Task.findById(taskId);
    if (!task) return { error: 'Linked task was not found', status: 400 };
    if (!canViewTask(user, task)) return { error: 'You cannot attach a reminder to that task', status: 403 };
  }

  if (eventId) {
    const event = await ScheduleEvent.findById(eventId);
    if (!event) return { error: 'Linked event was not found', status: 400 };
    const ownsEvent = idsEqual(event.userId, user._id);
    const isParticipant = (event.participants || []).some((pid) => idsEqual(pid, user._id));
    if (user.role !== 'BOSS' && !ownsEvent && !isParticipant && event.isPrivate) {
      return { error: 'You cannot attach a reminder to that event', status: 403 };
    }
  }

  return {};
};

const computeRemindAt = async ({ reminderPreset, customRemindAt, remindAt, taskId, eventId }) => {
  if (remindAt) return parseDate(remindAt);
  if (reminderPreset === 'custom' || reminderPreset === 'CUSTOM') {
    return parseDate(customRemindAt);
  }

  let dueAt = null;
  let startAt = null;

  if (taskId) {
    const task = await Task.findById(taskId);
    dueAt = task?.dueAt;
    startAt = task?.startAt;
  } else if (eventId) {
    const event = await ScheduleEvent.findById(eventId);
    startAt = event?.startAt;
    dueAt = event?.startAt;
  }

  return resolveReminderAt({ reminderPreset, customRemindAt, dueAt, startAt });
};

const listReminders = async (req, res) => {
  try {
    await dispatchDueRemindersForUser(req.user._id);
    const filter = {};
    if (req.user.role !== 'BOSS') {
      filter.userId = req.user._id;
    } else if (req.query.userId) {
      filter.userId = req.query.userId;
    }

    if (req.query.upcoming === 'true') {
      filter.isSent = false;
      filter.remindAt = { $gte: new Date() };
    }

    const reminders = await populateReminder(Reminder.find(filter).sort({ remindAt: 1 }));
    return res.json({ reminders: reminders.map(serializeReminder) });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to load reminders' });
  }
};

const createReminder = async (req, res) => {
  try {
    const ownerResult = await resolveOwnerId(req);
    if (ownerResult.error) {
      return res.status(ownerResult.status).json({ message: ownerResult.error });
    }
    const ownerId = ownerResult.ownerId;

    const linked = await assertLinkedResources(req.user, req.body.taskId, req.body.eventId);
    if (linked.error) {
      return res.status(linked.status).json({ message: linked.error });
    }

    const title = String(req.body.title || '').trim();
    if (!title) {
      return res.status(400).json({ message: 'Title is required' });
    }

    const remindAt = await computeRemindAt(req.body);
    if (!remindAt) {
      return res.status(400).json({ message: 'A valid reminder time is required (linked item must have a date for relative presets)' });
    }
    if (remindAt <= new Date()) {
      return res.status(400).json({ message: 'Reminder time must be in the future (IST)' });
    }

    const reminder = await Reminder.create({
      userId: ownerId,
      taskId: req.body.taskId || null,
      eventId: req.body.eventId || null,
      title,
      remindAt,
      isSent: false,
    });

    await notifyReminderActivity({
      actor: req.user,
      ownerId,
      reminder,
      action: 'created',
    });

    const populated = await populateReminder(Reminder.findById(reminder._id));
    return res.status(201).json({ reminder: serializeReminder(populated) });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to create reminder' });
  }
};

const updateReminder = async (req, res) => {
  try {
    const reminder = await Reminder.findById(req.params.id);
    if (!reminder) {
      return res.status(404).json({ message: 'Reminder not found' });
    }
    if (!canManageReminder(req.user, reminder)) {
      return res.status(403).json({ message: 'You can manage only your own reminders' });
    }

    if (req.body.title !== undefined) {
      const title = String(req.body.title).trim();
      if (!title) return res.status(400).json({ message: 'Title is required' });
      reminder.title = title;
    }

    if (req.body.taskId !== undefined) reminder.taskId = req.body.taskId || null;
    if (req.body.eventId !== undefined) reminder.eventId = req.body.eventId || null;

    const linked = await assertLinkedResources(req.user, reminder.taskId, reminder.eventId);
    if (linked.error) {
      return res.status(linked.status).json({ message: linked.error });
    }

    if (req.body.remindAt || req.body.reminderPreset || req.body.customRemindAt) {
      const remindAt = await computeRemindAt({
        reminderPreset: req.body.reminderPreset,
        customRemindAt: req.body.customRemindAt,
        remindAt: req.body.remindAt,
        taskId: reminder.taskId,
        eventId: reminder.eventId,
      });
      if (!remindAt) {
        return res.status(400).json({ message: 'A valid reminder time is required' });
      }
      if (remindAt <= new Date()) {
        return res.status(400).json({ message: 'Reminder time must be in the future (IST)' });
      }
      reminder.remindAt = remindAt;
      reminder.isSent = false;
    }

    if (req.body.userId && !idsEqual(req.body.userId, reminder.userId)) {
      if (req.user.role !== 'BOSS') {
        return res.status(403).json({ message: 'You can manage only your own reminders' });
      }
      const nextOwner = await User.findOne({ _id: req.body.userId, isActive: true });
      if (!nextOwner) {
        return res.status(400).json({ message: 'Reminder owner was not found' });
      }
      reminder.userId = nextOwner._id;
    }

    await reminder.save();

    await notifyReminderActivity({
      actor: req.user,
      ownerId: reminder.userId,
      reminder,
      action: 'updated',
    });

    const populated = await populateReminder(Reminder.findById(reminder._id));
    return res.json({ reminder: serializeReminder(populated) });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to update reminder' });
  }
};

const deleteReminder = async (req, res) => {
  try {
    const reminder = await Reminder.findById(req.params.id);
    if (!reminder) {
      return res.status(404).json({ message: 'Reminder not found' });
    }
    if (!canManageReminder(req.user, reminder)) {
      return res.status(403).json({ message: 'You can manage only your own reminders' });
    }

    const snapshot = {
      title: reminder.title,
      remindAt: reminder.remindAt,
      eventId: reminder.eventId,
      userId: reminder.userId,
    };
    await reminder.deleteOne();

    await notifyReminderActivity({
      actor: req.user,
      ownerId: snapshot.userId,
      reminder: snapshot,
      action: 'removed',
    });

    return res.json({ message: 'Reminder deleted' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to delete reminder' });
  }
};

module.exports = {
  listReminders,
  createReminder,
  updateReminder,
  deleteReminder,
};
