const mongoose = require('mongoose');

const workLogSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  dateKey: { type: String, default: '' },
  startTime: { type: String, default: '' },
  endTime: { type: String, default: '' },
  status: {
    type: String,
    enum: ['PENDING', 'IN_PROGRESS', 'DONE'],
    default: 'DONE',
  },
  remark: { type: String, default: '', trim: true },
  addedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  createdAt: { type: Date, default: Date.now },
});

const attachmentSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true },
    originalName: { type: String, required: true },
    path: { type: String, required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    priority: {
      type: String,
      enum: ['HIGH', 'MEDIUM', 'LOW'],
      default: 'MEDIUM',
    },
    status: {
      type: String,
      enum: ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'REVIEWED', 'CANCELLED', 'DELAYED'],
      default: 'PENDING',
    },
    isRequest: {
      type: Boolean,
      default: false,
    },
    requestStatus: {
      type: String,
      enum: ['NONE', 'PENDING', 'ACCEPTED', 'REJECTED'],
      default: 'NONE',
    },
    startAt: Date,
    dueAt: Date,
    completedAt: Date,
    completionNotes: {
      type: String,
      default: '',
    },
    latestProgressRemark: {
      type: String,
      default: '',
    },
    expectedCompletionAt: Date,
    adminFeedback: {
      type: String,
      default: '',
    },
    revisedDueAt: Date,
    revisedDueReason: {
      type: String,
      default: '',
    },
    revisedDueStatus: {
      type: String,
      enum: ['NONE', 'PENDING', 'APPROVED', 'REJECTED'],
      default: 'NONE',
    },
    startNotified: {
      type: Boolean,
      default: false,
    },
    attachments: [attachmentSchema],
    workLogs: [workLogSchema],
    isArchived: {
      type: Boolean,
      default: false,
    },
    overdueNotified: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Task', taskSchema);
