/** An error the client caused or can act on. The error handler turns it into a response. */
export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const notFound = (message) => new ApiError(404, 'not_found', message);

/**
 * The body was read, and fields break rules: 422. `details` is a list of { field, message }, one entry per problem.
 * (The house rule: 400 only when the request cannot be read, 422 for field errors.)
 */
export const validationFailed = (details) => new ApiError(422, 'validation_failed', 'The request is not valid.', details);

/** The request cannot be read: a body that is not a JSON object, or a query parameter that does not parse. Same shape, 400. */
export const badRequest = (details) => new ApiError(400, 'validation_failed', 'The request cannot be read.', details);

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
  // express.json() reports a body it could not parse with this type.
  if (error?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'invalid_json', message: 'The request body is not valid JSON.' } });
  }
  // Anything else is a bug or an outage. Log it for yourself; tell the client nothing about the internals.
  console.error(error);
  res.status(500).json({ error: { code: 'internal', message: 'Something went wrong.' } });
}
