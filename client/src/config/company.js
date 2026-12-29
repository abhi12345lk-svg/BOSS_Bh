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
  formSubtitle: 'Enter your User ID and password to continue.',
  roleLabel: 'Role',
  userIdLabel: 'User ID',
  passwordLabel: 'Password',
  submitLabel: 'Sign in',
  footer: 'Authorized users only.',
};

export const QUICK_LOGINS = [
  {
    key: 'boss',
    roleLabel: 'Admin',
    loginId: 'boss',
    password: 'test',
    email: 'test@test.com',
  },
  {
    key: 'bh',
    roleLabel: 'Employee',
    loginId: 'emp',
    password: 'test',
    email: 'head@inextsoftware.in',
  },
];

const LOGIN_ID_ALIASES = {
  test: 'test@test.com',
  boss: 'test@test.com',
  emp: 'head@inextsoftware.in',
  employee: 'head@inextsoftware.in',
  bh: 'head@inextsoftware.in',
  head: 'head@inextsoftware.in',
};

export const normalizeLoginId = (value) => {
  const id = String(value || '').trim().toLowerCase();
  if (!id) return '';
  if (LOGIN_ID_ALIASES[id]) return LOGIN_ID_ALIASES[id];
  if (!id.includes('@')) return `${id}@inextsoftware.in`;
  return id;
};