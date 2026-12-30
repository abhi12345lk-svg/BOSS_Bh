require('./config/loadEnv');

const connectDB = require('./config/db');
const app = require('./app');
const { startReminderCron } = require('./jobs/reminderCron');

const PORT = process.env.PORT || 5000;

const start = async () => {
  try {
    await connectDB();
    startReminderCron();
    const server = app.listen(PORT, () => {
      console.log(`API running on http://localhost:${PORT}`);
    });
    server.on('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        console.error(`Port ${PORT} is already in use. Stop the other API process, then run npm run dev again.`);
        process.exit(1);
      }
      console.error('Failed to start server:', error.message);
      process.exit(1);
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
};

start();
