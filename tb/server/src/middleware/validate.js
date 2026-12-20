const { AppError } = require('../utils/errors');

module.exports = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    const fields = {};
    for (const issue of result.error.issues) fields[issue.path.join('.') || 'form'] = issue.message;
    return next(new AppError(400, 'Please check the form and try again', fields));
  }
  req.body = result.data;
  next();
};
