const connectDB = require('../server/config/db');
const app = require('../server/app');

const isHealthRequest = (req) => {
  const path = (req.url || '').split('?')[0];
  return path === '/api/health' || path.endsWith('/health');
};

module.exports = async (req, res) => {
  try {
    if (!isHealthRequest(req)) {
      await connectDB();
    }
    return app(req, res);
  } catch (error) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ message: error.message || 'Server error' }));
  }
};
