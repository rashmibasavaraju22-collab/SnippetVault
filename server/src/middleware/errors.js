class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
const badRequest = (m, d) => new AppError(400, 'BAD_REQUEST', m, d);
const unauthorized = (m = 'Authentication required') => new AppError(401, 'UNAUTHORIZED', m);
const forbidden = (m = 'You are not allowed to do that') => new AppError(403, 'FORBIDDEN', m);
const notFound = (m = 'Not found') => new AppError(404, 'NOT_FOUND', m);
const conflict = (m, d) => new AppError(409, 'CONFLICT', m, d);
const invalid = (m, d) => new AppError(422, 'VALIDATION_ERROR', m, d);

const sendError = (res, status, code, message, details) =>
  res.status(status).json({ error: { code, message, ...(details ? { details } : {}) } });

function notFoundHandler(req, res) {
  sendError(res, 404, 'NOT_FOUND', `No route for ${req.method} ${req.originalUrl.split("?")[0]}`);
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) return sendError(res, err.status, err.code, err.message, err.details);
  if (err.type === 'entity.parse.failed') return sendError(res, 400, 'BAD_REQUEST', 'Request body is not valid JSON');
  if (err.type === 'entity.too.large') return sendError(res, 413, 'BAD_REQUEST', 'Request body is too large');
  console.error(err);
  sendError(res, 500, 'INTERNAL', 'Something went wrong on the server');
}

module.exports = { AppError, badRequest, unauthorized, forbidden, notFound, conflict, invalid, sendError, notFoundHandler, errorHandler };
