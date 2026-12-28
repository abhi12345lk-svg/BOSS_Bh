const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const { login, me, forgotPassword } = require('../controllers/authController');

const router = express.Router();

router.post('/login', login);
router.get('/me', authMiddleware, me);
router.post('/forgot-password', forgotPassword);

module.exports = router;
