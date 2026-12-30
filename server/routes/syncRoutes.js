const express = require('express');
const jwt = require('jsonwebtoken');
const authMiddleware = require('../middleware/authMiddleware');
const User = require('../models/User');
const Task = require('../models/Task');
const ScheduleEvent = require('../models/ScheduleEvent');
const Reminder = require('../models/Reminder');
const DailyReport = require('../models/DailyReport');
const Notification = require('../models/Notification');
const { dispatchDueRemindersForUser } = require('../jobs/reminderCron');
const { syncEmitter, getSyncRevision } = require('../utils/syncHub');

const router = express.Router();

const latestTs = async (Model, filter = {}) => {
  const doc = await Model.findOne(filter).sort({ updatedAt: -1 }).select('updatedAt').lean();
  return doc?.updatedAt ? new Date(doc.updatedAt).getTime() : 0;
};

/**
 * Lightweight change-detection pulse (~100B response) that reflects updates across
 * both Admin and Employee panels on Vercel Serverless and local Node alike.
 */
router.get('/pulse', authMiddleware, async (req, res) => {
  try {
    const userId = req.user._id;
    const isBoss = req.user.role === 'BOSS';

    const hasDueReminder = await Reminder.exists({
      userId,
      isSent: false,
      remindAt: { $lte: new Date() },
    });
    if (hasDueReminder) {
      await dispatchDueRemindersForUser(userId);
    }

    const taskScope = isBoss
      ? {}
      : {
          $or: [
            { assignedTo: userId },
            { assignedBy: userId },
          ],
        };

    const scheduleScope = isBoss
      ? {}
      : {
          $or: [{ userId }, { participants: userId }, { isPrivate: false }],
        };

    const [
      taskTs,
      taskCount,
      scheduleTs,
      scheduleCount,
      reminderTs,
      reminderCount,
      reportTs,
      reportCount,
      notifTs,
      unreadCount,
      userTs,
      activeUsersCount,
    ] = await Promise.all([
      latestTs(Task, taskScope),
      Task.countDocuments(taskScope),
      latestTs(ScheduleEvent, scheduleScope),
      ScheduleEvent.countDocuments(scheduleScope),
      latestTs(Reminder, { userId }),
      Reminder.countDocuments({ userId }),
      latestTs(DailyReport, isBoss ? {} : { userId }),
      DailyReport.countDocuments(isBoss ? {} : { userId }),
      latestTs(Notification, { userId }),
      Notification.countDocuments({ userId, isRead: false }),
      latestTs(User, {}),
      User.countDocuments({ role: 'BUSINESS_HEAD', isActive: true }),
    ]);

    const version = [
      taskTs,
      taskCount,
      scheduleTs,
      scheduleCount,
      reminderTs,
      reminderCount,
      reportTs,
      reportCount,
      notifTs,
      unreadCount,
      userTs,
      activeUsersCount,
    ].join(':');

    res.set('Cache-Control', 'no-store');
    return res.json({
      version,
      unreadCount,
      sse: !Boolean(process.env.VERCEL),
    });
  } catch (error) {
    console.error('Sync pulse error:', error.message);
    return res.status(500).json({ message: 'Unable to check sync state' });
  }
});

/**
 * Real-time Server-Sent Events (SSE) stream for long-running Node servers.
 * On Vercel Serverless, returns 204 so the client cleanly uses fast pulse polling.
 */
router.get('/stream', async (req, res) => {
  if (process.env.VERCEL) {
    return res.status(204).end();
  }

  try {
    const header = req.headers.authorization || '';
    const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const token = String(req.query.token || bearer || '').trim();

    if (!token) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('_id role isActive');

    if (!user || !user.isActive) {
      return res.status(401).json({ message: 'Invalid or inactive user' });
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    res.write(`event: connected\ndata: ${JSON.stringify({ v: getSyncRevision() })}\n\n`);

    const onSync = (payload) => {
      res.write(`event: sync\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    const pingTimer = setInterval(() => {
      res.write(': ping\n\n');
    }, 20000);

    syncEmitter.on('sync', onSync);

    req.on('close', () => {
      clearInterval(pingTimer);
      syncEmitter.off('sync', onSync);
    });
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
});

module.exports = router;
