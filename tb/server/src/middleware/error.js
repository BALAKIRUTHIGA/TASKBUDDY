const { AppError } = require('../utils/errors');

exports.notFound = (req, res, next) => next(new AppError(404, 'Not found'));

// eslint-disable-next-line no-unused-vars
exports.errorHandler = (err, req, res, next) => {
  if (err instanceof AppError) {
    return res.status(err.status).json({ success: false, error: { message: err.message, details: err.details } });
  }
  if (err && err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ success: false, error: { message: 'That record already exists' } });
  }
  console.error(err); // full detail stays in server logs only
  res.status(500).json({ success: false, error: { message: 'Something went wrong on our side. Please try again' } });
};
