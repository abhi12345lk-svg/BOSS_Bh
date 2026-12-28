const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ['BOSS', 'BUSINESS_HEAD'],
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    companyName: {
      type: String,
      default: 'Inext Software Solutions',
    },
    companyLogo: {
      type: String,
      default: '',
    },
    timezone: {
      type: String,
      default: 'Asia/Kolkata',
    },
    notificationPrefs: {
      taskAlerts: { type: Boolean, default: true },
      meetingAlerts: { type: Boolean, default: true },
      dailyReportReminder: { type: Boolean, default: true },
    },
    resetPasswordToken: {
      type: String,
      default: null,
    },
    resetPasswordExpires: {
      type: Date,
      default: null,
    },
    lastDailyReportReminderDate: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

userSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    role: this.role,
    isActive: this.isActive,
    companyName: this.companyName,
    companyLogo: this.companyLogo,
    timezone: this.timezone,
    notificationPrefs: this.notificationPrefs,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.model('User', userSchema);
