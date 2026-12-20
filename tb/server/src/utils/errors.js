class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function idParam(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw new AppError(404, 'Not found');
  return n;
}
const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });

module.exports = { AppError, asyncHandler, idParam, ok };
