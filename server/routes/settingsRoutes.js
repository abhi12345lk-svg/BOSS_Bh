const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const { uploadCompanyLogo } = require('../middleware/uploadMiddleware');
const {
  getSettings,
  updateProfile,
  updatePassword,
  updateCompany,
  listManagedUsers,
  toggleUserActive,
} = require('../controllers/settingsController');

const router = express.Router();

router.use(authMiddleware);
router.get('/', getSettings);
router.put('/profile', updateProfile);
router.put('/password', updatePassword);
router.put('/company', authorizeRoles('BOSS'), uploadCompanyLogo, updateCompany);
router.get('/users', authorizeRoles('BOSS'), listManagedUsers);
router.patch('/users/:id/toggle', authorizeRoles('BOSS'), toggleUserActive);

module.exports = router;
