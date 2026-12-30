const IST = 'Asia/Kolkata';

const toDate = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const formatISTDate = (value) => {
  const date = toDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
};

export const formatISTTime = (value) => {
  const date = toDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
};

export const formatISTDateTime = (value) => {
  const date = toDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
};

export const toISTDateKey = (value = new Date()) => {
  const date = toDate(value);
  if (!date) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
};

export const istLocalToIso = (value) => {
  if (!value) return null;
  const normalized = value.length === 16 ? `${value}:00` : value;
  const date = new Date(`${normalized}+05:30`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

export const getIstWeekdayIndex = (dateKey) => {
  const date = new Date(`${dateKey}T12:00:00.000+05:30`);
  const label = new Intl.DateTimeFormat('en-US', { timeZone: IST, weekday: 'short' }).format(date);
  const map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return map[label] ?? 0;
};

export const daysInMonthKey = (monthKey) => {
  const [year, month] = monthKey.split('-').map((part) => Number(part));
  const next =
    month === 12
      ? new Date(`${year + 1}-01-01T12:00:00.000+05:30`)
      : new Date(`${year}-${String(month + 1).padStart(2, '0')}-01T12:00:00.000+05:30`);
  const last = new Date(next.getTime() - 24 * 60 * 60 * 1000);
  return Number(
    new Intl.DateTimeFormat('en-US', { timeZone: IST, day: 'numeric' }).format(last)
  );
};

export const shiftMonthKey = (monthKey, delta) => {
  const [year, month] = monthKey.split('-').map((part) => Number(part));
  const date = new Date(`${monthKey}-15T12:00:00.000+05:30`);
  date.setMonth(date.getMonth() + delta);
  return toISTDateKey(date).slice(0, 7);
};

export const monthKeyFromDateKey = (dateKey) => dateKey.slice(0, 7);

export const formatMonthTitle = (monthKey) => {
  const date = new Date(`${monthKey}-15T12:00:00.000+05:30`);
  return new Intl.DateTimeFormat('en-IN', { timeZone: IST, month: 'long', year: 'numeric' }).format(date);
};

export const buildMonthCalendarCells = (monthKey) => {
  const totalDays = daysInMonthKey(monthKey);
  const firstWeekday = getIstWeekdayIndex(`${monthKey}-01`);
  const cells = [];

  for (let i = 0; i < firstWeekday; i += 1) {
    cells.push({ type: 'pad', key: `pad-start-${i}` });
  }

  for (let day = 1; day <= totalDays; day += 1) {
    const dateKey = `${monthKey}-${String(day).padStart(2, '0')}`;
    cells.push({ type: 'day', dateKey, day });
  }

  while (cells.length % 7 !== 0) {
    cells.push({ type: 'pad', key: `pad-end-${cells.length}` });
  }

  return cells;
};

export const getIstMinutesFromMidnight = (value) => {
  const date = toDate(value);
  if (!date) return 0;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return Number(lookup.hour) * 60 + Number(lookup.minute);
};

export const isoToIstLocal = (value) => {
  const date = toDate(value);
  if (!date) return '';

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${lookup.year}-${lookup.month}-${lookup.day}T${lookup.hour}:${lookup.minute}`;
};

export const formatTimeHHMM = (value) => {
  if (!value || !/^\d{2}:\d{2}$/.test(String(value))) return '';
  const [h, m] = String(value).split(':').map(Number);
  const period = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
};
