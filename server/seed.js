require('dotenv').config();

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
    name: 'INS Business Head',
    email: 'head@inextsoftware.in',
    password: 'test',
    role: 'BUSINESS_HEAD',
  },
  {
    name: 'INS Director',
    email: 'boss@workdesk.com',
    password: 'Boss@123',
    role: 'BOSS',
  },
  {
    name: 'INS Business Head',
    email: 'head@workdesk.com',
    password: 'Head@123',
    role: 'BUSINESS_HEAD',
  },
];

const upsertAccount = async (account) => {
  const passwordHash = await bcrypt.hash(account.password, 10);
  const email = String(account.email).toLowerCase().trim();
  const existing = await User.findOne({ email });

  if (existing) {
    existing.name = account.name;
    existing.passwordHash = passwordHash;
    existing.role = account.role;
    existing.isActive = true;
    existing.companyName = company.name;
    existing.timezone = company.timezone;
    await existing.save();
    console.log(`Updated account: ${email}`);
    return;
  }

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

  for (const account of accounts) {
    await upsertAccount(account);
  }

  await User.updateMany(
    {},
    {
      $set: {
        companyName: company.name,
        timezone: company.timezone,
      },
    }
  );

  await mongoose.disconnect();
  console.log('Seed complete');
};

seed().catch(async (error) => {
  console.error('Seed failed:', error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});