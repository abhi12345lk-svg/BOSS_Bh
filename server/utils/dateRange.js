const IST = 'Asia/Kolkata';

const getIstDateKey = (value = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: IST,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(value instanceof Date ? value : new Date(value));

const isIstDateKey = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));

const getIstDayBoundsFromKey = (key) => ({
  key,
  start: new Date(`${key}T00:00:00.000+05:30`),
  end: new Date(`${key}T23:59:59.999+05:30`),
});

const getIstDayBounds = (value = new Date()) => {
  if (typeof value === 'string' && isIstDateKey(value)) {
    return getIstDayBoundsFromKey(value);
  }
  return getIstDayBoundsFromKey(getIstDateKey(value));
};

const getIstHourMinute = (value = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(value instanceof Date ? value : new Date(value));
  const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    hour: Number(lookup.hour),
    minute: Number(lookup.minute),
  };
};

module.exports = { IST, getIstDateKey, getIstDayBounds, getIstDayBoundsFromKey, isIstDateKey, getIstHourMinute };
