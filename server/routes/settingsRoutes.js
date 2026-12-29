const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const { validateObjectIdParam } = require('../middleware/validateObjectId');
const { uploadCompanyLogo } = require('../middleware/uploadMiddleware');
const {
  getSettings,
  updateProfile,
  updatePassword,
  updateCompany,
  listManagedUsers,
  createBusinessHead,
  updateBusinessHead,
  toggleUserActive,
  deleteBusinessHead,
} = require('../controllers/settingsController');

const router = express.Router();
const userId = validateObjectIdParam('id');

router.use(authMiddleware);
router.get('/', getSettings);
router.put('/profile', updateProfile);
router.put('/password', updatePassword);
router.put('/company', authorizeRoles('BOSS'), uploadCompanyLogo, updateCompany);
router.get('/users', authorizeRoles('BOSS'), listManagedUsers);
router.post('/users', authorizeRoles('BOSS'), createBusinessHead);
router.put('/users/:id', userId, authorizeRoles('BOSS'), updateBusinessHead);
router.patch('/users/:id/toggle', userId, authorizeRoles('BOSS'), toggleUserActive);
router.delete('/users/:id', userId, authorizeRoles('BOSS'), deleteBusinessHead);

module.exports = router;
