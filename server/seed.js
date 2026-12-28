require('dotenv').config();

const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const User = require('./models/User');

const accounts = [
  {
    name: 'WorkDesk Boss',
    email: 'boss@workdesk.com',
    password: 'Boss@123',
    role: 'BOSS',
  },
  {
    name: 'WorkDesk Business Head',
    email: 'head@workdesk.com',
    password: 'Head@123',
    role: 'BUSINESS_HEAD',
  },
];

const seed = async () => {
  await connectDB();

  for (const account of accounts) {
    const existing = await User.findOne({ email: account.email });

    if (existing) {
      console.log(`Skipped existing account: ${account.email}`);
      continue;
    }

    const passwordHash = await bcrypt.hash(account.password, 10);

    await User.create({
      name: account.name,
      email: account.email,
      passwordHash,
      role: account.role,
      isActive: true,
      companyName: 'WorkDesk',
      timezone: 'Asia/Kolkata',
    });

    console.log(`Created ${account.role} account: ${account.email}`);
  }

  await mongoose.disconnect();
  console.log('Seed complete');
};

seed().catch(async (error) => {
  console.error('Seed failed:', error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
