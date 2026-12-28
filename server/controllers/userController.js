const User = require('../models/User');

const listUsers = async (req, res) => {
  try {
    let query = { isActive: true };

    if (req.user.role !== 'BOSS') {
      query = {
        isActive: true,
        $or: [{ _id: req.user._id }, { role: 'BOSS' }],
      };
    }

    const users = await User.find(query).select('name email role').sort({ role: 1, name: 1 });

    return res.json({
      users: users.map((user) => ({
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      })),
    });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to load users' });
  }
};

module.exports = { listUsers };
