require('./config/loadEnv');

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const authRoutes = require('./routes/authRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const taskRoutes = require('./routes/taskRoutes');
const userRoutes = require('./routes/userRoutes');
const reportRoutes = require('./routes/reportRoutes');
const scheduleRoutes = require('./routes/scheduleRoutes');
const reminderRoutes = require('./routes/reminderRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const syncRoutes = require('./routes/syncRoutes');
const authMiddleware = require('./middleware/authMiddleware');
const User = require('./models/User');
const { serveUploadedFile } = require('./utils/fileStore');
const { runReminderJobs } = require('./jobs/reminderCron');
const { publishSyncEvent } = require('./utils/syncHub');

require('./models/User');
require('./models/Task');
require('./models/DailyReport');
require('./models/ScheduleEvent');
require('./models/Reminder');
require('./models/TaskComment');
require('./models/Notification');
require('./models/ActivityLog');

const app = express();

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }

      if (
        allowedOrigins.includes(origin) ||
        origin.endsWith('.vercel.app') ||
        /^http:\/\/localhost:\d+$/.test(origin)
      ) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Broadcast real-time SSE sync signal whenever any mutating API call succeeds.
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !req.path.startsWith('/auth/')) {
    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 400) {
        publishSyncEvent({ path: req.path, method: req.method });
      }
    });
  }
  next();
});

// Local Node uses a 1-minute cron. Vercel Hobby cron can run only once a day,
// so serverless traffic also drains due reminder jobs at most once a minute.
let lastReminderRun = 0;
app.use((req, res, next) => {
  if (req.path === '/api/health') {
    return next();
  }
  if (Date.now() - lastReminderRun > 60 * 1000) {
    lastReminderRun = Date.now();
    runReminderJobs().catch((error) => {
      console.error('Reminder job failed:', error.message);
    });
  }
  next();
});

app.get('/uploads/:filename', async (req, res) => {
  try {
    const filename = require('path').basename(req.params.filename || '');
    if (!filename) {
      return res.status(400).json({ message: 'File name is required' });
    }

    const isLogo = await User.exists({ companyLogo: `/uploads/${filename}` });
    if (isLogo) {
      return serveUploadedFile(req, res, { publicAccess: true });
    }

    return authMiddleware(req, res, () => serveUploadedFile(req, res));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to load file' });
  }
});

app.get('/api/health', (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  res.status(dbConnected ? 200 : 503).json({
    status: dbConnected ? 'ok' : 'degraded',
    service: 'inext-boss-bh-api',
    db: dbConnected ? 'connected' : 'disconnected',
  });
});

app.get('/api/internal/reminders', async (req, res) => {
  const secret = process.env.CRON_SECRET;
  const isProd = Boolean(process.env.VERCEL || process.env.NODE_ENV === 'production');
  if (!secret && isProd) {
    return res.status(503).json({ message: 'CRON_SECRET is not configured' });
  }
  if (secret && req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  await runReminderJobs();
  return res.json({ ok: true });
});

app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/users', userRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/schedule', scheduleRoutes);
app.use('/api/reminders', reminderRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/sync', syncRoutes);

app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ message: err.message || 'Server error' });
});

module.exports = app;
