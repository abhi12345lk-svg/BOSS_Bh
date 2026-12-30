require('../server/config/loadEnv');

const connectDB = require('../server/config/db');
const authMiddleware = require('../server/middleware/authMiddleware');
const User = require('../server/models/User');
const { serveUploadedFile } = require('../server/utils/fileStore');

const runAuth = (req, res) =>
  new Promise((resolve, reject) => {
    authMiddleware(req, res, (error) => {
      if (error) reject(error);
      else resolve();
    });
  });

module.exports = async (req, res) => {
  try {
    await connectDB();
    const filename = req.query.filename;
    req.params = { ...(req.params || {}), filename };

    const isLogo = filename ? await User.exists({ companyLogo: `/uploads/${filename}` }) : false;
    if (isLogo) {
      return serveUploadedFile(req, res, { publicAccess: true });
    }

    await runAuth(req, res);
    if (res.headersSent || res.writableEnded) {
      return;
    }
    return serveUploadedFile(req, res);
  } catch (error) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ message: error.message || 'Server error' }));
  }
};
