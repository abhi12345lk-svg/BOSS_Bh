const connectDB = require('../server/config/db');
const { serveUploadedFile } = require('../server/utils/fileStore');

module.exports = async (req, res) => {
  try {
    await connectDB();
    req.params = { ...(req.params || {}), filename: req.query.filename };
    return serveUploadedFile(req, res);
  } catch (error) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ message: error.message || 'Server error' }));
  }
};
