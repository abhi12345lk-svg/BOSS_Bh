export const COMPANY = {
  name: 'Inext Software Solutions',
  shortName: 'INS',
  tagline: 'Information services, software development & AI solutions',
  locationLine: 'Civil Lines, Raipur, Chhattisgarh 492001',
  address: '47/333, Civil Lines, Raipur, Chhattisgarh 492001',
  hoursNote: 'Office hours: 9:00 AM – 7:00 PM IST',
};

export const LOGIN_COPY = {
  heroTitle: 'Task assignment, progress tracking, and daily reporting.',
  heroText: 'Admin and Employee panels for scheduled work, remarks, deadlines, and approvals.',
  formTitle: 'Sign in',
  formSubtitle: 'Enter your email and password to continue.',
  roleLabel: 'Role',
  userIdLabel: 'Email / User ID',
  passwordLabel: 'Password',
  submitLabel: 'Sign in',
  footer: 'Authorized users only.',
};

export const ROLE_OPTIONS = [
  {
    key: 'boss',
    roleLabel: 'Admin',
    role: 'BOSS',
  },
  {
    key: 'bh',
    roleLabel: 'Employee',
    role: 'BUSINESS_HEAD',
  },
];

const LOGIN_ID_ALIASES = {
  test: 'test@test.com',
  boss: 'test@test.com',
};

export const normalizeLoginId = (value) => {
  const id = String(value || '').trim().toLowerCase();
  if (!id) return '';
  if (LOGIN_ID_ALIASES[id]) return LOGIN_ID_ALIASES[id];
  if (!id.includes('@')) return `${id}@inextsoftware.in`;
  return id;
};