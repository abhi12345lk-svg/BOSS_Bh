const COMPLETED_STATUSES = ['COMPLETED', 'REVIEWED', 'CANCELLED'];
const ACTIVE_STATUSES = ['PENDING', 'IN_PROGRESS'];
const REMINDER_OFFSETS_MS = {
  '5m': 5 * 60 * 1000,
  '15m': 15 * 60 * 1000,
  '30m': 30 * 60 * 1000,
  '1h': 60 * 60 * 1000,
};

const idsEqual = (left, right) => String(left?._id || left) === String(right?._id || right);

const isOverdueTask = (task, now = new Date()) =>
  Boolean(task?.dueAt) &&
  new Date(task.dueAt) < now &&
  !COMPLETED_STATUSES.includes(task.status);

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parseDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const serializeTask = (task, now = new Date()) => {
  const plain = typeof task.toObject === 'function' ? task.toObject() : { ...task };
  return {
    ...plain,
    id: plain._id,
    isOverdue: isOverdueTask(plain, now),
  };
};

const canViewTask = (user, task) => {
  if (user.role === 'BOSS') return true;
  return idsEqual(task.assignedBy, user._id) || idsEqual(task.assignedTo, user._id);
};

const resolveReminderAt = ({ reminderPreset, customRemindAt, dueAt, startAt }) => {
  if (!reminderPreset || reminderPreset === 'none' || reminderPreset === 'NONE') {
    return null;
  }

  if (reminderPreset === 'custom' || reminderPreset === 'CUSTOM') {
    return parseDate(customRemindAt);
  }

  const offset = REMINDER_OFFSETS_MS[reminderPreset];
  const anchor = parseDate(dueAt) || parseDate(startAt);
  if (!offset || !anchor) return null;
  return new Date(anchor.getTime() - offset);
};

module.exports = {
  COMPLETED_STATUSES,
  ACTIVE_STATUSES,
  REMINDER_OFFSETS_MS,
  idsEqual,
  isOverdueTask,
  escapeRegex,
  parseDate,
  serializeTask,
  canViewTask,
  resolveReminderAt,
};
