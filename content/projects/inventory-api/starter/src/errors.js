// One error format for the whole API: { "error": { "code", "message", "details"? } }.
// You built this in the task-api project; here it is ready to use. Throw an ApiError from any handler
// (synchronous code only: Express 4 does not catch errors from async handlers by itself).

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const notFound = (message) => new ApiError(404, 'not_found', message);

/** `details` is a list of { field, message }, one entry per problem. */
export const validationFailed = (details) => new ApiError(400, 'validation_failed', 'The request is not valid.', details);

/** A 409: the request is valid, but the current state does not allow it. */
export const conflict = (code, message, details) => new ApiError(409, code, message, details);

export function notFoundHandler(req, res, next) {
  next(notFound(`There is no ${req.method} ${req.path} endpoint.`));
}

// Express recognises an error handler by its four parameters, so `next` has to stay.
export function errorHandler(error, req, res, next) {
  if (error instanceof ApiError) {
    const body = { code: error.code, message: error.message };
    if (error.details !== undefined) body.details = error.details;
    return res.status(error.status).json({ error: body });
  }
  if (error?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'invalid_json', message: 'The request body is not valid JSON.' } });
  }
  if (error?.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'too_large', message: 'The request body is too large.' } });
  }
  // Anything else is a bug or an outage. Log it for yourself; tell the client nothing about the internals.
  if (process.env.NODE_ENV !== 'test') console.error(error);
  res.status(500).json({ error: { code: 'internal', message: 'Something went wrong.' } });
}
