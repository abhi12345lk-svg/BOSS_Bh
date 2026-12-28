const ActivityLog = require('../models/ActivityLog');

const logActivity = async ({ userId, action, entityType, entityId }) => {
  try {
    if (!userId || !action || !entityType || !entityId) return null;
    return await ActivityLog.create({ userId, action, entityType, entityId });
  } catch (error) {
    console.error('Failed to write activity log:', error.message);
    return null;
  }
};

module.exports = { logActivity };
