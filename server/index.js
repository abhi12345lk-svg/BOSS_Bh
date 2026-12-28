require('dotenv').config();

const connectDB = require('./config/db');
const app = require('./app');
const { startReminderCron } = require('./jobs/reminderCron');

const PORT = process.env.PORT || 5000;

const start = async () => {
  try {
    await connectDB();
    startReminderCron();
    app.listen(PORT, () => {
      console.log(`WorkDesk API running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
};

start();
