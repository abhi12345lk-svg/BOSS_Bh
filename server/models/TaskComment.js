const mongoose = require('mongoose');

const taskCommentSchema = new mongoose.Schema(
  {
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
    },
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
    remarkType: {
      type: String,
      enum: ['GENERAL', 'PROGRESS', 'COMPLETION', 'DELAY', 'ADMIN_FEEDBACK', 'REVISION'],
      default: 'GENERAL',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('TaskComment', taskCommentSchema);
