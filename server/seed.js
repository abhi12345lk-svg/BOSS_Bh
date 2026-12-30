require('./config/loadEnv');

const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const company = require('./config/company');
const User = require('./models/User');

const accounts = [
  {
    name: 'INS Director',
    email: 'test@test.com',
    password: 'test',
    role: 'BOSS',
  },
  {
    name: 'INS Employee',
    email: 'head@inextsoftware.in',
    password: 'test',
    role: 'BUSINESS_HEAD',
  },
];

const LEGACY_EMAILS = ['boss@workdesk.com', 'head@workdesk.com'];

const upsertAccount = async (account) => {
  const email = String(account.email).toLowerCase().trim();
  const existing = await User.findOne({ email });

  if (existing) {
    console.log(`Skipped existing account: ${email}`);
    return;
  }

  const passwordHash = await bcrypt.hash(account.password, 10);
  await User.create({
    name: account.name,
    email,
    passwordHash,
    role: account.role,
    isActive: true,
    companyName: company.name,
    timezone: company.timezone,
  });

  console.log(`Created ${account.role} account: ${email}`);
};

const seed = async () => {
  await connectDB();
  console.log(`Seeding database: ${mongoose.connection.name}`);

  for (const account of accounts) {
    await upsertAccount(account);
  }

  // Deactivate only the known legacy demo logins. Live employee accounts stay unchanged.
  const legacy = await User.updateMany(
    { email: { $in: LEGACY_EMAILS }, isActive: true },
    { $set: { isActive: false } }
  );
  if (legacy.modifiedCount) {
    console.log(`Deactivated ${legacy.modifiedCount} legacy demo account(s)`);
  }

  await mongoose.disconnect();
  console.log('Seed complete');
};

seed().catch(async (error) => {
  console.error('Seed failed:', error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});