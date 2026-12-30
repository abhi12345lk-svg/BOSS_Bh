const DailyReport = require('../models/DailyReport');
const User = require('../models/User');
const { logActivity } = require('../utils/activityLogger');
const { createNotification } = require('../utils/notifyHelper');
const { getIstDateKey, isIstDateKey } = require('../utils/dateRange');

const populateReport = (query) =>
  query.populate('userId', 'name email role').populate('bossComments.userId', 'name email role');

const serializeReport = (report) => {
  const plain = typeof report.toObject === 'function' ? report.toObject() : { ...report };
  return { ...plain, id: plain._id };
};

const getSubmissionStatus = async (todayKey) => {
  const [boss, employees] = await Promise.all([
    User.findOne({ role: 'BOSS', isActive: true }),
    User.find({ role: 'BUSINESS_HEAD', isActive: true }).select('name email role'),
  ]);

  const employeeIds = employees.map((user) => user._id);
  const employeeReports = employeeIds.length
    ? await DailyReport.find({ reportDate: todayKey, userId: { $in: employeeIds } })
    : [];

  const employeeDaily = employees.map((employee) => {
    const report = employeeReports.find((row) => String(row.userId) === String(employee._id));
    return {
      user: {
        id: employee._id,
        name: employee.name,
        email: employee.email,
        role: employee.role,
      },
      submitted: Boolean(report),
      updatedAt: report?.updatedAt || null,
    };
  });

  const bossReport = boss
    ? await DailyReport.findOne({ userId: boss._id, reportDate: todayKey })
    : null;

  const submittedCount = employeeDaily.filter((row) => row.submitted).length;

  return {
    reportDate: todayKey,
    bossSubmitted: Boolean(bossReport),
    employeeDaily,
    employeesTotal: employeeDaily.length,
    employeesSubmitted: submittedCount,
    employeesPending: employeeDaily.length - submittedCount,
    businessHeadSubmitted: submittedCount > 0 && employeeDaily.every((row) => row.submitted),
  };
};

const upsertTodayReport = async (req, res) => {
  try {
    const todayKey = getIstDateKey();
    const reportDate = req.body.reportDate || todayKey;

    if (!isIstDateKey(reportDate)) {
      return res.status(400).json({ message: 'reportDate must be YYYY-MM-DD' });
    }

    if (reportDate !== todayKey) {
      return res.status(400).json({ message: 'Only today\'s IST report can be created or edited' });
    }

    const payload = {
      completedWork: req.body.completedWork || '',
      pendingWork: req.body.pendingWork || '',
      blockers: req.body.blockers || '',
      tomorrowPlan: req.body.tomorrowPlan || '',
      additionalNotes: req.body.additionalNotes || '',
    };

    let report = await DailyReport.findOne({ userId: req.user._id, reportDate });
    const isUpdate = Boolean(report);

    if (report) {
      Object.assign(report, payload);
      await report.save();
    } else {
      report = await DailyReport.create({
        userId: req.user._id,
        reportDate,
        ...payload,
      });
    }

    await logActivity({
      userId: req.user._id,
      action: isUpdate ? 'REPORT_UPDATED' : 'REPORT_SUBMITTED',
      entityType: 'DailyReport',
      entityId: report._id,
    });

    if (req.user.role === 'BUSINESS_HEAD') {
      const bosses = await User.find({ role: 'BOSS', isActive: true }).select('_id');
      await Promise.all(
        bosses.map((boss) =>
          createNotification({
            userId: boss._id,
            title: isUpdate ? 'Daily summary updated' : 'Daily summary submitted',
            message: `${req.user.name} ${isUpdate ? 'updated' : 'submitted'} today's work summary`,
            type: 'DAILY_REPORT',
          })
        )
      );
    }

    const populated = await populateReport(DailyReport.findById(report._id));
    return res.status(isUpdate ? 200 : 201).json({ report: serializeReport(populated) });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'A report already exists for this date' });
    }
    console.error(error);
    return res.status(500).json({ message: 'Unable to save daily report' });
  }
};

const listReports = async (req, res) => {
  try {
    const todayKey = getIstDateKey();
    const filter = {};

    if (req.query.date) {
      if (!isIstDateKey(req.query.date)) {
        return res.status(400).json({ message: 'date must be YYYY-MM-DD' });
      }
      filter.reportDate = req.query.date;
    }

    if (req.user.role !== 'BOSS') {
      if (req.query.userId && String(req.query.userId) !== String(req.user._id)) {
        return res.status(403).json({ message: 'You can view only your own daily reports' });
      }
      filter.userId = req.user._id;
    } else if (req.query.userId) {
      filter.userId = req.query.userId;
    }

    const reports = await populateReport(DailyReport.find(filter).sort({ reportDate: -1, updatedAt: -1 }));

    let submissionStatus;
    if (req.user.role === 'BOSS') {
      submissionStatus = await getSubmissionStatus(todayKey);
    } else {
      const ownToday = await DailyReport.findOne({ userId: req.user._id, reportDate: todayKey });
      submissionStatus = {
        reportDate: todayKey,
        submitted: Boolean(ownToday),
        updatedAt: ownToday?.updatedAt || null,
      };
    }

    return res.json({
      reports: reports.map(serializeReport),
      submissionStatus,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to load reports' });
  }
};

const addBossComment = async (req, res) => {
  try {
    if (req.user.role !== 'BOSS') {
      return res.status(403).json({ message: 'Only the Admin can comment on daily reports' });
    }

    const report = await DailyReport.findById(req.params.id);

    if (!report) {
      return res.status(404).json({ message: 'Report not found' });
    }

    const comment = String(req.body.comment || '').trim();
    if (!comment) {
      return res.status(400).json({ message: 'Comment is required' });
    }

    report.bossComments.push({
      userId: req.user._id,
      comment,
      createdAt: new Date(),
    });
    await report.save();

    await logActivity({
      userId: req.user._id,
      action: 'REPORT_COMMENT_ADDED',
      entityType: 'DailyReport',
      entityId: report._id,
    });

    if (report.userId && String(report.userId) !== String(req.user._id)) {
      await createNotification({
        userId: report.userId,
        title: 'Admin commented on your report',
        message: comment,
        type: 'REPORT_COMMENT',
      });
    }

    const populated = await populateReport(DailyReport.findById(report._id));
    return res.status(201).json({ report: serializeReport(populated) });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to add report comment' });
  }
};

const remindDailyReport = async (req, res) => {
  try {
    if (req.user.role !== 'BOSS') {
      return res.status(403).json({ message: 'Only the Admin can send daily report reminders' });
    }

    const employee = await User.findOne({
      _id: req.params.employeeId,
      role: 'BUSINESS_HEAD',
      isActive: true,
    }).select('_id name email');

    if (!employee) {
      return res.status(404).json({ message: 'Active Employee not found' });
    }

    const todayKey = getIstDateKey();
    const existing = await DailyReport.findOne({ userId: employee._id, reportDate: todayKey }).select('_id');
    if (existing) {
      return res.status(400).json({ message: `${employee.name} has already submitted today's summary` });
    }

    await createNotification({
      userId: employee._id,
      title: 'Daily report reminder',
      message: `${req.user.name} requested today's (${todayKey} IST) daily work report from you.`,
      type: 'DAILY_REPORT_REMINDER',
    });

    await logActivity({
      userId: req.user._id,
      action: 'REPORT_REMINDER_SENT',
      entityType: 'User',
      entityId: employee._id,
    });

    return res.status(201).json({ message: `Daily report reminder sent to ${employee.name}` });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to send daily report reminder' });
  }
};

module.exports = {
  upsertTodayReport,
  listReports,
  addBossComment,
  remindDailyReport,
};
