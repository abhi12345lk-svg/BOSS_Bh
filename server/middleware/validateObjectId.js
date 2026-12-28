const mongoose = require('mongoose');

const isValidObjectId = (value) => {
  if (value == null || value === '') return false;
  if (!mongoose.Types.ObjectId.isValid(value)) return false;
  return String(new mongoose.Types.ObjectId(value)) === String(value);
};

const validateObjectIdParam =
  (paramName = 'id') =>
  (req, res, next) => {
    if (!isValidObjectId(req.params[paramName])) {
      return res.status(404).json({ message: 'Resource not found' });
    }
    return next();
  };

module.exports = { isValidObjectId, validateObjectIdParam };