const mongoose = require('mongoose');

const bossCommentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    comment: {
      type: String,
      required: true,
      trim: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const dailyReportSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reportDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    completedWork: {
      type: String,
      default: '',
    },
    pendingWork: {
      type: String,
      default: '',
    },
    blockers: {
      type: String,
      default: '',
    },
    tomorrowPlan: {
      type: String,
      default: '',
    },
    additionalNotes: {
      type: String,
      default: '',
    },
    bossComments: [bossCommentSchema],
  },
  { timestamps: true }
);

dailyReportSchema.index({ userId: 1, reportDate: 1 }, { unique: true });

module.exports = mongoose.model('DailyReport', dailyReportSchema);
