const connectDB = require('../server/config/db');
const app = require('../server/app');

module.exports = async (req, res) => {
  try {
    await connectDB();

    const slug = req.query.path;
    const parts = Array.isArray(slug) ? slug : slug ? [slug] : [];
    const queryIndex = req.url.indexOf('?');
    const search = queryIndex >= 0 ? req.url.slice(queryIndex) : '';

    if (!req.url.startsWith('/api/')) {
      req.url = `/api/${parts.join('/')}${search}`;
    }

    return app(req, res);
  } catch (error) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ message: error.message || 'Server error' }));
  }
};
