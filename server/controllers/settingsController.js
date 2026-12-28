const bcrypt = require('bcryptjs');
const User = require('../models/User');

const getSettings = async (req, res) => {
  return res.json({ user: req.user.toSafeObject() });
};

const updateProfile = async (req, res) => {
  try {
    const { name, email, notificationPrefs } = req.body;

    if (name !== undefined) {
      if (!String(name).trim()) {
        return res.status(400).json({ message: 'Name is required' });
      }
      req.user.name = String(name).trim();
    }

    if (email !== undefined) {
      const nextEmail = String(email).toLowerCase().trim();
      if (!nextEmail) {
        return res.status(400).json({ message: 'Email is required' });
      }
      const existing = await User.findOne({ email: nextEmail, _id: { $ne: req.user._id } });
      if (existing) {
        return res.status(409).json({ message: 'That email is already in use' });
      }
      req.user.email = nextEmail;
    }

    if (notificationPrefs && typeof notificationPrefs === 'object') {
      req.user.notificationPrefs = {
        taskAlerts:
          notificationPrefs.taskAlerts !== undefined
            ? Boolean(notificationPrefs.taskAlerts)
            : req.user.notificationPrefs.taskAlerts,
        meetingAlerts:
          notificationPrefs.meetingAlerts !== undefined
            ? Boolean(notificationPrefs.meetingAlerts)
            : req.user.notificationPrefs.meetingAlerts,
        dailyReportReminder:
          notificationPrefs.dailyReportReminder !== undefined
            ? Boolean(notificationPrefs.dailyReportReminder)
            : req.user.notificationPrefs.dailyReportReminder,
      };
    }

    await req.user.save();
    return res.json({ user: req.user.toSafeObject() });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to update profile' });
  }
};

const updatePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Current password and new password are required' });
    }

    if (String(newPassword).length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters' });
    }

    const matches = await bcrypt.compare(currentPassword, req.user.passwordHash);
    if (!matches) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }

    req.user.passwordHash = await bcrypt.hash(newPassword, 10);
    await req.user.save();
    return res.json({ message: 'Password updated' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to update password' });
  }
};

const updateCompany = async (req, res) => {
  try {
    if (req.user.role !== 'BOSS') {
      return res.status(403).json({ message: 'Only the Admin can update company settings' });
    }

    const { companyName, timezone, removeLogo } = req.body;
    const update = {};

    if (companyName !== undefined) {
      update.companyName = String(companyName).trim() || 'Inext Software Solutions';
    }
    if (timezone !== undefined) {
      update.timezone = String(timezone).trim() || 'Asia/Kolkata';
    }
    if (req.file) {
      update.companyLogo = `/uploads/${req.file.filename}`;
    } else if (String(removeLogo) === 'true') {
      update.companyLogo = '';
    }

    if (Object.keys(update).length > 0) {
      await User.updateMany({}, { $set: update });
    }

    const refreshed = await User.findById(req.user._id);
    return res.json({ user: refreshed.toSafeObject() });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Unable to update company settings' });
  }
};

const listManagedUsers = async (req, res) => {
  try {
    if (req.user.role !== 'BOSS') {
      return res.status(403).json({ message: 'Only the Admin can manage users' });
    }

    const users = await User.find({ role: 'BUSINESS_HEAD' }).select('name email role isActive');
    return res.json({
      users: users.map((user) => ({
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
      })),
    });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to load users' });
  }
};

const toggleUserActive = async (req, res) => {
  try {
    if (req.user.role !== 'BOSS') {
      return res.status(403).json({ message: 'Only the Admin can manage users' });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (user.role !== 'BUSINESS_HEAD') {
      return res.status(400).json({ message: 'Only the Business Head account can be toggled' });
    }

    user.isActive = !user.isActive;
    await user.save();

    return res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
      },
    });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to update user access' });
  }
};

module.exports = {
  getSettings,
  updateProfile,
  updatePassword,
  updateCompany,
  listManagedUsers,
  toggleUserActive,
};
