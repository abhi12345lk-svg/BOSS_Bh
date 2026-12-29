const ScheduleEvent = require('../models/ScheduleEvent');
const Reminder = require('../models/Reminder');
const Task = require('../models/Task');
const User = require('../models/User');
const { logActivity } = require('../utils/activityLogger');
const { createNotification } = require('../utils/notifyHelper');
const { getIstDateKey, getIstDayBounds, isIstDateKey } = require('../utils/dateRange');
const {
  ACTIVE_STATUSES,
  idsEqual,
  isTaskActiveOnDate,
  parseDate,
  resolveReminderAt,
  serializeTask,
} = require('../utils/taskHelpers');

const EVENT_TYPES = ['TASK', 'MEETING', 'CALL', 'FOLLOW_UP', 'PERSONAL'];

const populateEvent = (query) =>
  query
    .populate('userId', 'name email role')
    .populate('participants', 'name email role');

const serializeEvent = (event) => {
  const plain = typeof event.toObject === 'function' ? event.toObject() : { ...event };
  return { ...plain, id: plain._id };
};

const getBossUsers = async () => User.find({ role: 'BOSS', isActive: true }).select('_id name');

const getOtherUsers = async (currentUser) =>
  User.find({
    role: currentUser.role === 'BOSS' ? 'BUSINESS_HEAD' : 'BOSS',
    isActive: true,
  }).select('_id name');

const normalizeView = (req, rawView) => {
  const lowered = String(rawView || '').toLowerCase();
  if (req.user.role === 'BOSS') {
    if (lowered === 'own' || lowered === 'other' || lowered === 'all') return lowered;
    return 'all';
  }
  return lowered === 'other' ? 'other' : 'own';
};

const canManageEvent = (user, event) => {
  if (idsEqual(event.userId, user._id)) return true;
  return user.role === 'BOSS';
};

const taskAppearsOnDay = (task, dayStart, dayEnd, dateKey, todayKey, now) => {
  const due = task.dueAt ? new Date(task.dueAt) : null;
  const startAt = task.startAt ? new Date(task.startAt) : null;
  if (due && due >= dayStart && due <= dayEnd) return true;
  if (startAt && startAt >= dayStart && startAt <= dayEnd) return true;
  if (startAt && due && startAt <= dayEnd && due >= dayStart) return true;
  if (dateKey === todayKey && isTaskActiveOnDate(task, dayStart, dayEnd, now)) return true;
  return false;
};

const buildTaskFilter = async (req, view, userFilterId = '') => {
  const filter = {
    isArchived: { $ne: true },
    $nor: [{ isRequest: true, requestStatus: 'PENDING' }],
    status: { $in: ACTIVE_STATUSES },
  };

  if (view === 'all' && req.user.role === 'BOSS') {
    if (userFilterId) {
      const target = await User.findOne({ _id: userFilterId, isActive: true }).select('_id');
      if (!target) return { empty: true };
      filter.assignedTo = target._id;
    }
    return { filter };
  }

  if (view === 'other') {
    // Employees only see Admin's non-private shared calendar events, never Admin's personal tasks.
    if (req.user.role !== 'BOSS') {
      return { empty: true };
    }
    const otherUsers = await getOtherUsers(req.user);
    if (!otherUsers.length) {
      return { empty: true };
    }
    if (userFilterId) {
      const allowed = otherUsers.some((u) => String(u._id) === String(userFilterId));
      if (!allowed) return { empty: true };
      filter.assignedTo = userFilterId;
    } else {
      filter.assignedTo = { $in: otherUsers.map((u) => u._id) };
    }
  } else {
    filter.assignedTo = req.user._id;
  }

  return { filter };
};

const attachMyReminders = async (events, userId) => {
  if (!events.length) return [];
  const eventIds = events.map((e) => e._id);
  const reminders = await Reminder.find({
    userId,
    eventId: { $in: eventIds },
    isSent: false,
  })
    .select('_id eventId title remindAt')
    .sort({ remindAt: 1 })
    .lean();

  const byEventId = new Map();
  for (const r of reminders) {
    const key = String(r.eventId);
    if (!byEventId.has(key)) {
      byEventId.set(key, { _id: r._id, id: r._id, title: r.title, remindAt: r.remindAt });
    }
  }

  return events.map((event) => ({
    ...serializeEvent(event),
    myReminder: byEventId.get(String(event._id)) || null,
  }));
};

const resolveParticipants = async (req, rawParticipants) => {
  if (!Array.isArray(rawParticipants) || rawParticipants.length === 0) {
    return [];
  }
  const uniqueIds = [...new Set(rawParticipants.map((id) => String(id)).filter(Boolean))]
    .filter((id) => id !== String(req.user._id));
  if (!uniqueIds.length) return [];

  if (req.user.role !== 'BOSS') {
    const bossUsers = await User.find({ _id: { $in: uniqueIds }, role: 'BOSS', isActive: true }).select('_id');
    return bossUsers.map((u) => u._id);
  }

  const validUsers = await User.find({
    _id: { $in: uniqueIds },
    role: 'BUSINESS_HEAD',
    isActive: true,
  }).select('_id');
  return validUsers.map((u) => u._id);
};

const createEventReminder = async ({ event, reminderPreset, customRemindAt }) => {
  const remindAt = resolveReminderAt({
    reminderPreset,
    customRemindAt,
    dueAt: event.startAt,
    startAt: event.startAt,
  });

  if (!remindAt) return null;

  return Reminder.create({
    userId: event.userId,
    eventId: event._id,
    title: `Reminder: ${event.title}`,
    remindAt,
    isSent: false,
  });
};

const buildViewFilter = async (req, view, userFilterId = '') => {
  const filter = {};

  if (view === 'all' && req.user.role === 'BOSS') {
    if (userFilterId) {
      const target = await User.findOne({ _id: userFilterId, isActive: true }).select('_id');
      if (!target) return { empty: true };
      filter.$or = [{ userId: target._id }, { participants: target._id }];
    }
    return { filter };
  }

  if (view === 'other') {
    const otherUsers = await getOtherUsers(req.user);
    if (!otherUsers.length) {
      return { empty: true };
    }
    if (req.user.role === 'BOSS' && userFilterId) {
      const allowed = otherUsers.some((u) => String(u._id) === String(userFilterId));
      if (!allowed) return { empty: true };
      filter.userId = userFilterId;
    } else {
      filter.userId = { $in: otherUsers.map((user) => user._id) };
    }
    // Admin oversees ALL Employee schedules (including personal/legacy private items).
    // Employees only see Admin's non-private shared items.
    if (req.user.role !== 'BOSS') {
      filter.isPrivate = false;
    }
  } else {
    filter.$or = [{ userId: req.user._id }, { participants: req.user._id }];
  }

  return { filter };
};

const listSchedule = async (req, res) => {
  try {
    const view = normalizeView(req, req.query.view);
    const monthKey = String(req.query.month || '');
    const userFilterId = String(req.query.userId || '');

    if (req.query.upcoming === 'true') {
      const viewResult = await buildViewFilter(req, view, userFilterId);
      if (viewResult.empty) {
        return res.json({ view, events: [] });
      }
      const events = await populateEvent(
        ScheduleEvent.find({
          ...viewResult.filter,
          endAt: { $gte: new Date() },
        })
          .sort({ startAt: 1 })
          .limit(100)
      );
      return res.json({
        view,
        events: await attachMyReminders(events, req.user._id),
      });
    }

    if (monthKey) {
      if (!/^\d{4}-\d{2}$/.test(monthKey)) {
        return res.status(400).json({ message: 'month must be YYYY-MM' });
      }

      const [year, monthNum] = monthKey.split('-').map((part) => Number(part));
      const nextMonthStartKey =
        monthNum === 12 ? `${year + 1}-01-01` : `${year}-${String(monthNum + 1).padStart(2, '0')}-01`;
      const monthStart = getIstDayBounds(`${monthKey}-01`).start;
      const monthEnd = new Date(getIstDayBounds(nextMonthStartKey).start.getTime() - 1);
      const now = new Date();
      const todayKey = getIstDateKey(now);

      const [viewResult, taskViewResult] = await Promise.all([
        buildViewFilter(req, view, userFilterId),
        buildTaskFilter(req, view, userFilterId),
      ]);

      const [events, monthTasks] = await Promise.all([
        viewResult.empty
          ? Promise.resolve([])
          : ScheduleEvent.find({
              ...viewResult.filter,
              startAt: { $lte: monthEnd },
              endAt: { $gte: monthStart },
            })
              .select('startAt endAt')
              .sort({ startAt: 1 }),
        taskViewResult.empty
          ? Promise.resolve([])
          : Task.find(taskViewResult.filter).select('startAt dueAt status isRequest requestStatus'),
      ]);

      const busyDates = [
        ...new Set(
          events.flatMap((event) => {
            const keys = new Set();
            let cursor = getIstDayBounds(event.startAt).start;
            const last = new Date(event.endAt);
            let guard = 0;
            while (cursor <= last && guard < 62) {
              keys.add(getIstDateKey(cursor));
              cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000);
              guard += 1;
            }
            return [...keys];
          })
        ),
      ].sort();

      const busyTaskSet = new Set();
      if (monthTasks.length) {
        const lastDay = new Date(monthEnd.getTime() - 1000);
        const totalDays = Number(getIstDateKey(lastDay).slice(8, 10));
        for (let d = 1; d <= totalDays; d += 1) {
          const dayKey = `${monthKey}-${String(d).padStart(2, '0')}`;
          const { start: dayStart, end: dayEnd } = getIstDayBounds(dayKey);
          if (monthTasks.some((task) => taskAppearsOnDay(task, dayStart, dayEnd, dayKey, todayKey, now))) {
            busyTaskSet.add(dayKey);
          }
        }
      }

      return res.json({
        month: monthKey,
        view,
        busyDates,
        busyTaskDates: [...busyTaskSet].sort(),
        events: [],
      });
    }

    const dateKey = req.query.date || getIstDateKey();
    if (!isIstDateKey(dateKey)) {
      return res.status(400).json({ message: 'date must be YYYY-MM-DD' });
    }

    const { start, end } = getIstDayBounds(dateKey);
    const now = new Date();
    const todayKey = getIstDateKey(now);
    const [viewResult, taskViewResult] = await Promise.all([
      buildViewFilter(req, view, userFilterId),
      buildTaskFilter(req, view, userFilterId),
    ]);

    const [events, candidateTasks] = await Promise.all([
      viewResult.empty
        ? Promise.resolve([])
        : populateEvent(
            ScheduleEvent.find({
              ...viewResult.filter,
              startAt: { $lte: end },
              endAt: { $gte: start },
            }).sort({ startAt: 1 })
          ),
      taskViewResult.empty
        ? Promise.resolve([])
        : Task.find(taskViewResult.filter)
            .populate('assignedBy', 'name email role')
            .populate('assignedTo', 'name email role')
            .sort({ dueAt: 1, priority: 1 }),
    ]);

    const dayTasks = candidateTasks
      .filter((task) => taskAppearsOnDay(task, start, end, dateKey, todayKey, now))
      .map((task) => serializeTask(task, now));

    return res.json({
      date: dateKey,
      view,
      events: await attachMyReminders(events, req.user._id),
      tasks: dayTasks,
      tasksVisible: !(view === 'other' && req.user.role !== 'BOSS'),
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to load schedule' });
  }
};

const createScheduleEvent = async (req, res) => {
  try {
    const {
      title,
      description,
      eventType,
      startAt,
      endAt,
      location,
      isPrivate,
      participants,
      reminderPreset,
      customRemindAt,
    } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'Title is required' });
    }

    if (!EVENT_TYPES.includes(eventType)) {
      return res.status(400).json({ message: 'Invalid event type' });
    }

    const start = parseDate(startAt);
    const end = parseDate(endAt);
    if (!start || !end) {
      return res.status(400).json({ message: 'Start and end times are required' });
    }
    if (end <= start) {
      return res.status(400).json({ message: 'End time must be after start time' });
    }

    const normalizedPreset = String(reminderPreset || 'none').toLowerCase();
    if (normalizedPreset === 'custom') {
      const customDate = parseDate(customRemindAt);
      if (!customDate) {
        return res.status(400).json({ message: 'Select a valid custom reminder date & time' });
      }
      if (customDate <= new Date()) {
        return res.status(400).json({ message: 'Reminder time must be in the future (IST)' });
      }
    } else if (normalizedPreset !== 'none') {
      const computed = resolveReminderAt({
        reminderPreset: normalizedPreset,
        customRemindAt,
        dueAt: start,
        startAt: start,
      });
      if (!computed || computed <= new Date()) {
        return res.status(400).json({ message: 'Reminder time has already passed. Pick a shorter offset or custom time.' });
      }
    }

    const resolvedParticipants = await resolveParticipants(req, participants);

    const eventIsPrivate =
      req.user.role === 'BOSS' && !resolvedParticipants.length ? Boolean(isPrivate) : false;

    const event = await ScheduleEvent.create({
      userId: req.user._id,
      title: String(title).trim(),
      description: description || '',
      eventType,
      startAt: start,
      endAt: end,
      location: location || '',
      isPrivate: eventIsPrivate,
      participants: resolvedParticipants,
    });

    await createEventReminder({ event, reminderPreset, customRemindAt });

    const invitedIds = new Set(resolvedParticipants.map((id) => String(id)));
    const istTimeLabel = start.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
    const notifications = resolvedParticipants.map((participantId) =>
      createNotification({
        userId: participantId,
        title: `Schedule invite: ${event.title}`,
        message: `${req.user.name} scheduled "${event.title}" on ${istTimeLabel} IST`,
        type: 'SCHEDULE_UPDATED',
      })
    );

    if (req.user.role !== 'BOSS') {
      const bosses = await getBossUsers();
      bosses.forEach((boss) => {
        if (!invitedIds.has(String(boss._id))) {
          notifications.push(
            createNotification({
              userId: boss._id,
              title: 'Employee added schedule',
              message: `${req.user.name} scheduled "${event.title}" on ${istTimeLabel} IST`,
              type: 'SCHEDULE_UPDATED',
            })
          );
        }
      });
    }

    await Promise.all(notifications);

    await logActivity({
      userId: req.user._id,
      action: 'SCHEDULE_CREATED',
      entityType: 'ScheduleEvent',
      entityId: event._id,
    });

    const populated = await populateEvent(ScheduleEvent.findById(event._id));
    const [enriched] = await attachMyReminders([populated], req.user._id);
    return res.status(201).json({ event: enriched });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to create schedule item' });
  }
};

const updateScheduleEvent = async (req, res) => {
  try {
    const event = await ScheduleEvent.findById(req.params.id);

    if (!event) {
      return res.status(404).json({ message: 'Schedule item not found' });
    }

    if (!canManageEvent(req.user, event)) {
      return res.status(403).json({ message: 'You do not have permission to edit this schedule item' });
    }

    const {
      title,
      description,
      eventType,
      startAt,
      endAt,
      location,
      isPrivate,
      participants,
      reminderPreset,
      customRemindAt,
    } = req.body;

    const previousTitle = event.title;
    const previousStartAtMs = new Date(event.startAt).getTime();
    const previousParticipants = (event.participants || []).map((pid) => String(pid));

    if (title !== undefined) {
      if (!String(title).trim()) {
        return res.status(400).json({ message: 'Title is required' });
      }
      event.title = String(title).trim();
    }
    if (description !== undefined) event.description = description;
    if (eventType !== undefined) {
      if (!EVENT_TYPES.includes(eventType)) {
        return res.status(400).json({ message: 'Invalid event type' });
      }
      event.eventType = eventType;
    }
    if (startAt !== undefined) event.startAt = parseDate(startAt);
    if (endAt !== undefined) event.endAt = parseDate(endAt);
    if (location !== undefined) event.location = location;
    if (participants !== undefined && idsEqual(event.userId, req.user._id)) {
      event.participants = await resolveParticipants(req, participants);
      if (event.participants.length) {
        event.isPrivate = false;
      }
    }
    if (isPrivate !== undefined && idsEqual(event.userId, req.user._id) && !(event.participants || []).length) {
      event.isPrivate = req.user.role === 'BOSS' ? Boolean(isPrivate) : false;
    } else if (req.user.role !== 'BOSS') {
      event.isPrivate = false;
    }

    if (!event.startAt || !event.endAt || event.endAt <= event.startAt) {
      return res.status(400).json({ message: 'End time must be after start time' });
    }

    const normalizedPreset =
      reminderPreset === undefined || reminderPreset === null || reminderPreset === ''
        ? 'keep'
        : String(reminderPreset).toLowerCase();

    let nextRemindAt = null;
    if (normalizedPreset !== 'keep' && normalizedPreset !== 'none') {
      if (normalizedPreset === 'custom') {
        nextRemindAt = parseDate(customRemindAt);
        if (!nextRemindAt) {
          return res.status(400).json({ message: 'Select a valid custom reminder date & time' });
        }
      } else {
        nextRemindAt = resolveReminderAt({
          reminderPreset: normalizedPreset,
          customRemindAt,
          dueAt: event.startAt,
          startAt: event.startAt,
        });
      }
      if (!nextRemindAt || nextRemindAt <= new Date()) {
        return res.status(400).json({ message: 'Reminder time must be in the future (IST)' });
      }
    }

    await event.save();

    const startDeltaMs = new Date(event.startAt).getTime() - previousStartAtMs;
    const titleChanged = event.title !== previousTitle;

    if (normalizedPreset === 'none') {
      await Reminder.deleteMany({ eventId: event._id, userId: req.user._id, isSent: false });
    } else if (normalizedPreset !== 'keep' && nextRemindAt) {
      const existingMine = await Reminder.findOne({
        eventId: event._id,
        userId: req.user._id,
        isSent: false,
      }).sort({ remindAt: 1 });
      if (existingMine) {
        existingMine.title = `Reminder: ${event.title}`;
        existingMine.remindAt = nextRemindAt;
        await existingMine.save();
        await Reminder.deleteMany({
          eventId: event._id,
          userId: req.user._id,
          isSent: false,
          _id: { $ne: existingMine._id },
        });
      } else {
        await Reminder.create({
          userId: req.user._id,
          eventId: event._id,
          title: `Reminder: ${event.title}`,
          remindAt: nextRemindAt,
          isSent: false,
        });
      }
    }

    // Keep any untouched unsent reminders synced with updated event title/start time.
    if (titleChanged || startDeltaMs !== 0) {
      const unsentReminders = await Reminder.find({ eventId: event._id, isSent: false });
      const now = new Date();
      await Promise.all(
        unsentReminders.map(async (rem) => {
          let dirty = false;
          if (titleChanged && rem.title === `Reminder: ${previousTitle}`) {
            rem.title = `Reminder: ${event.title}`;
            dirty = true;
          }
          if (startDeltaMs !== 0 && !(normalizedPreset !== 'keep' && idsEqual(rem.userId, req.user._id))) {
            const shifted = new Date(new Date(rem.remindAt).getTime() + startDeltaMs);
            if (shifted > now) {
              rem.remindAt = shifted;
              dirty = true;
            }
          }
          if (dirty) await rem.save();
        })
      );
    }

    await logActivity({
      userId: req.user._id,
      action: 'SCHEDULE_UPDATED',
      entityType: 'ScheduleEvent',
      entityId: event._id,
    });

    const currentParticipants = (event.participants || []).map((pid) => String(pid));
    const currentSet = new Set(currentParticipants);
    const removedParticipants = previousParticipants.filter(
      (pid) => !currentSet.has(pid) && pid !== String(req.user._id)
    );

    const notifyTargets = new Set();
    if (!idsEqual(event.userId, req.user._id)) {
      notifyTargets.add(String(event.userId));
    }
    currentParticipants.forEach((pid) => {
      if (pid !== String(req.user._id)) notifyTargets.add(pid);
    });
    const removedSet = new Set(removedParticipants);
    const updateNotifications = [
      ...[...notifyTargets].map((uid) =>
        createNotification({
          userId: uid,
          title: 'Schedule updated',
          message: `${req.user.name} updated "${event.title}"`,
          type: 'SCHEDULE_UPDATED',
        })
      ),
      ...removedParticipants.map((uid) =>
        createNotification({
          userId: uid,
          title: 'Removed from schedule',
          message: `${req.user.name} removed you from "${event.title}"`,
          type: 'SCHEDULE_UPDATED',
        })
      ),
    ];

    if (req.user.role !== 'BOSS') {
      const bosses = await getBossUsers();
      bosses.forEach((boss) => {
        const bid = String(boss._id);
        if (!notifyTargets.has(bid) && !removedSet.has(bid)) {
          updateNotifications.push(
            createNotification({
              userId: boss._id,
              title: 'Employee updated schedule',
              message: `${req.user.name} updated "${event.title}"`,
              type: 'SCHEDULE_UPDATED',
            })
          );
        }
      });
    }

    await Promise.all(updateNotifications);

    const populated = await populateEvent(ScheduleEvent.findById(event._id));
    const [enriched] = await attachMyReminders([populated], req.user._id);
    return res.json({ event: enriched });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to update schedule item' });
  }
};

const deleteScheduleEvent = async (req, res) => {
  try {
    const event = await ScheduleEvent.findById(req.params.id);

    if (!event) {
      return res.status(404).json({ message: 'Schedule item not found' });
    }

    if (!canManageEvent(req.user, event)) {
      return res.status(403).json({ message: 'You do not have permission to delete this schedule item' });
    }

    await Reminder.deleteMany({ eventId: event._id });
    const eventOwnerId = event.userId;
    const eventParticipants = [...(event.participants || [])];
    const eventTitle = event.title;
    await event.deleteOne();

    await logActivity({
      userId: req.user._id,
      action: 'SCHEDULE_DELETED',
      entityType: 'ScheduleEvent',
      entityId: event._id,
    });

    const notifyTargets = new Set();
    if (!idsEqual(eventOwnerId, req.user._id)) {
      notifyTargets.add(String(eventOwnerId));
    }
    eventParticipants.forEach((pid) => {
      if (String(pid) !== String(req.user._id)) notifyTargets.add(String(pid));
    });
    const deleteNotifications = [...notifyTargets].map((uid) =>
      createNotification({
        userId: uid,
        title: 'Schedule item removed',
        message: `${req.user.name} removed "${eventTitle}"`,
        type: 'SCHEDULE_UPDATED',
      })
    );

    if (req.user.role !== 'BOSS') {
      const bosses = await getBossUsers();
      bosses.forEach((boss) => {
        if (!notifyTargets.has(String(boss._id))) {
          deleteNotifications.push(
            createNotification({
              userId: boss._id,
              title: 'Employee removed schedule',
              message: `${req.user.name} removed "${eventTitle}"`,
              type: 'SCHEDULE_UPDATED',
            })
          );
        }
      });
    }

    await Promise.all(deleteNotifications);

    return res.json({ message: 'Schedule item deleted' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to delete schedule item' });
  }
};

module.exports = {
  listSchedule,
  createScheduleEvent,
  updateScheduleEvent,
  deleteScheduleEvent,
};
