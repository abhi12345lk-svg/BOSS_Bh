const ScheduleEvent = require('../models/ScheduleEvent');
const Reminder = require('../models/Reminder');
const User = require('../models/User');
const { logActivity } = require('../utils/activityLogger');
const { createNotification } = require('../utils/notifyHelper');
const { getIstDateKey, getIstDayBounds, isIstDateKey } = require('../utils/dateRange');
const { idsEqual, parseDate, resolveReminderAt } = require('../utils/taskHelpers');

const EVENT_TYPES = ['TASK', 'MEETING', 'CALL', 'FOLLOW_UP', 'PERSONAL'];

const populateEvent = (query) => query.populate('userId', 'name email role');

const serializeEvent = (event) => {
  const plain = typeof event.toObject === 'function' ? event.toObject() : { ...event };
  return { ...plain, id: plain._id };
};

const getOtherUsers = async (currentUser) =>
  User.find({
    role: currentUser.role === 'BOSS' ? 'BUSINESS_HEAD' : 'BOSS',
    isActive: true,
  }).select('_id name');

const canManageEvent = (user, event) => {
  if (idsEqual(event.userId, user._id)) return true;
  return user.role === 'BOSS' && event.isPrivate === false;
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

const buildViewFilter = async (req, view) => {
  const filter = {};

  if (view === 'other') {
    const otherUsers = await getOtherUsers(req.user);
    if (!otherUsers.length) {
      return { empty: true };
    }
    filter.userId = { $in: otherUsers.map((user) => user._id) };
    filter.isPrivate = false;
  } else {
    filter.userId = req.user._id;
  }

  return { filter };
};

const listSchedule = async (req, res) => {
  try {
    const view = String(req.query.view || 'own').toLowerCase();
    const monthKey = String(req.query.month || '');

    if (req.query.upcoming === 'true') {
      const viewResult = await buildViewFilter(req, view);
      if (viewResult.empty) {
        return res.json({ view, events: [] });
      }
      const events = await populateEvent(
        ScheduleEvent.find({
          ...viewResult.filter,
          endAt: { $gte: new Date() },
        }).sort({ startAt: 1 }).limit(100)
      );
      return res.json({
        view: view === 'other' ? 'other' : 'own',
        events: events.map(serializeEvent),
      });
    }

    if (monthKey) {
      if (!/^\d{4}-\d{2}$/.test(monthKey)) {
        return res.status(400).json({ message: 'month must be YYYY-MM' });
      }

      const viewResult = await buildViewFilter(req, view);
      if (viewResult.empty) {
        return res.json({ month: monthKey, view, busyDates: [], events: [] });
      }

      const [year, monthNum] = monthKey.split('-').map((part) => Number(part));
      const nextMonthStartKey =
        monthNum === 12 ? `${year + 1}-01-01` : `${year}-${String(monthNum + 1).padStart(2, '0')}-01`;
      const monthStart = getIstDayBounds(`${monthKey}-01`).start;
      const monthEnd = new Date(getIstDayBounds(nextMonthStartKey).start.getTime() - 1);

      const filter = {
        ...viewResult.filter,
        startAt: { $lte: monthEnd },
        endAt: { $gte: monthStart },
      };

      const events = await ScheduleEvent.find(filter).select('startAt endAt').sort({ startAt: 1 });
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

      return res.json({
        month: monthKey,
        view: view === 'other' ? 'other' : 'own',
        busyDates,
        events: [],
      });
    }

    const dateKey = req.query.date || getIstDateKey();
    if (!isIstDateKey(dateKey)) {
      return res.status(400).json({ message: 'date must be YYYY-MM-DD' });
    }

    const { start, end } = getIstDayBounds(dateKey);
    const viewResult = await buildViewFilter(req, view);
    if (viewResult.empty) {
      return res.json({ date: dateKey, view, events: [] });
    }

    const filter = {
      ...viewResult.filter,
      startAt: { $lte: end },
      endAt: { $gte: start },
    };

    const events = await populateEvent(ScheduleEvent.find(filter).sort({ startAt: 1 }));
    return res.json({
      date: dateKey,
      view: view === 'other' ? 'other' : 'own',
      events: events.map(serializeEvent),
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to load schedule' });
  }
};

const createScheduleEvent = async (req, res) => {
  try {
    const { title, description, eventType, startAt, endAt, location, isPrivate, reminderPreset, customRemindAt } =
      req.body;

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

    const event = await ScheduleEvent.create({
      userId: req.user._id,
      title: String(title).trim(),
      description: description || '',
      eventType,
      startAt: start,
      endAt: end,
      location: location || '',
      isPrivate: Boolean(isPrivate),
    });

    await createEventReminder({ event, reminderPreset, customRemindAt });

    await logActivity({
      userId: req.user._id,
      action: 'SCHEDULE_CREATED',
      entityType: 'ScheduleEvent',
      entityId: event._id,
    });

    const populated = await populateEvent(ScheduleEvent.findById(event._id));
    return res.status(201).json({ event: serializeEvent(populated) });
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

    const { title, description, eventType, startAt, endAt, location, isPrivate } = req.body;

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
    if (isPrivate !== undefined && idsEqual(event.userId, req.user._id)) {
      event.isPrivate = Boolean(isPrivate);
    }

    if (!event.startAt || !event.endAt || event.endAt <= event.startAt) {
      return res.status(400).json({ message: 'End time must be after start time' });
    }

    await event.save();

    await logActivity({
      userId: req.user._id,
      action: 'SCHEDULE_UPDATED',
      entityType: 'ScheduleEvent',
      entityId: event._id,
    });

    if (!idsEqual(event.userId, req.user._id)) {
      await createNotification({
        userId: event.userId,
        title: 'Shared schedule updated',
        message: `${req.user.name} updated "${event.title}"`,
        type: 'SCHEDULE_UPDATED',
      });
    }

    const populated = await populateEvent(ScheduleEvent.findById(event._id));
    return res.json({ event: serializeEvent(populated) });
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
    const eventTitle = event.title;
    await event.deleteOne();

    await logActivity({
      userId: req.user._id,
      action: 'SCHEDULE_DELETED',
      entityType: 'ScheduleEvent',
      entityId: event._id,
    });

    if (!idsEqual(eventOwnerId, req.user._id)) {
      await createNotification({
        userId: eventOwnerId,
        title: 'Shared schedule removed',
        message: `${req.user.name} removed "${eventTitle}"`,
        type: 'SCHEDULE_UPDATED',
      });
    }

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
