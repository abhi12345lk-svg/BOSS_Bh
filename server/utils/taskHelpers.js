const COMPLETED_STATUSES = ['COMPLETED', 'REVIEWED', 'CANCELLED'];
const FINISHED_STATUSES = ['COMPLETED', 'REVIEWED'];
const ACTIVE_STATUSES = ['PENDING', 'IN_PROGRESS', 'DELAYED'];
const REMINDER_OFFSETS_MS = {
  '5m': 5 * 60 * 1000,
  '15m': 15 * 60 * 1000,
  '30m': 30 * 60 * 1000,
  '1h': 60 * 60 * 1000,
};

const idsEqual = (left, right) => String(left?._id || left) === String(right?._id || right);

const isPendingRequest = (task) => Boolean(task?.isRequest && task?.requestStatus === 'PENDING');

const isOverdueTask = (task, now = new Date()) =>
  !isPendingRequest(task) &&
  Boolean(task?.dueAt) &&
  new Date(task.dueAt) < now &&
  !COMPLETED_STATUSES.includes(task.status);

const isUpcomingTask = (task, now = new Date()) => {
  if (isPendingRequest(task) || !task?.startAt || task.status !== 'PENDING') return false;
  return new Date(task.startAt) > now;
};

const isTaskActiveOnDate = (task, start, end, now = new Date()) => {
  if (isPendingRequest(task) || !ACTIVE_STATUSES.includes(task.status)) return false;
  const due = task.dueAt ? new Date(task.dueAt) : null;
  const startAt = task.startAt ? new Date(task.startAt) : null;
  if (due && due >= start && due <= end) return true;
  if (startAt && startAt >= start && startAt <= end) return true;
  if (startAt && due && startAt <= end && due >= start) return true;
  if (due && due < now) return true;
  return false;
};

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
    isUpcoming: isUpcomingTask(plain, now),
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
  FINISHED_STATUSES,
  ACTIVE_STATUSES,
  REMINDER_OFFSETS_MS,
  idsEqual,
  isPendingRequest,
  isOverdueTask,
  isUpcomingTask,
  isTaskActiveOnDate,
  escapeRegex,
  parseDate,
  serializeTask,
  canViewTask,
  resolveReminderAt,
};
