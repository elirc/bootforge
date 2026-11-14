import { badRequest, validationFailed } from './errors.js';

const STATUSES = ['todo', 'doing', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];

/** True for a calendar date that exists, written as YYYY-MM-DD. '2026-02-30' is not one. */
function isRealDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Checks the fields a client may write. Returns the cleaned values and every problem found,
 * so the client can fix the whole form in one go. Fields that are not named here are dropped.
 */
function checkFields(body, { titleRequired }) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest([{ field: 'body', message: 'Send a JSON object.' }]);
  }
  const clean = {};
  const problems = [];
  const fail = (field, message) => problems.push({ field, message });

  if (body.title !== undefined || titleRequired) {
    if (typeof body.title !== 'string' || !body.title.trim()) fail('title', 'Title is required.');
    else if (body.title.trim().length > 200) fail('title', 'Title must be at most 200 characters.');
    else clean.title = body.title.trim();
  }
  if (body.description !== undefined) {
    if (typeof body.description !== 'string' || body.description.length > 2000) fail('description', 'Description must be text of at most 2000 characters.');
    else clean.description = body.description;
  }
  if (body.priority !== undefined) {
    if (!PRIORITIES.includes(body.priority)) fail('priority', `Priority must be one of: ${PRIORITIES.join(', ')}.`);
    else clean.priority = body.priority;
  }
  if (body.dueDate !== undefined) {
    if (body.dueDate !== null && !isRealDate(body.dueDate)) fail('dueDate', 'Due date must be a real date written as YYYY-MM-DD, or null.');
    else clean.dueDate = body.dueDate;
  }
  if (body.tags !== undefined) {
    const tags = Array.isArray(body.tags) && body.tags.every((tag) => typeof tag === 'string')
      ? [...new Set(body.tags.map((tag) => tag.trim().toLowerCase()))]
      : null;
    if (!tags || tags.length > 10 || tags.some((tag) => tag.length < 1 || tag.length > 30)) fail('tags', 'Tags must be a list of at most 10 labels of 1 to 30 characters.');
    else clean.tags = tags;
  }
  return { clean, problems };
}

/** Returns a complete, trusted input for a new task, or throws a 422 listing every problem. */
export function validateCreate(body) {
  const { clean, problems } = checkFields(body, { titleRequired: true });
  if (problems.length) throw validationFailed(problems);
  return { description: '', priority: 'medium', dueDate: null, tags: [], ...clean };
}

/** Returns { version, changes }: only the fields the client sent, cleaned. */
export function validatePatch(body) {
  const { clean, problems } = checkFields(body, { titleRequired: false });
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) problems.push({ field: 'status', message: `Status must be one of: ${STATUSES.join(', ')}.` });
    else clean.status = body.status;
  }
  if (!Number.isInteger(body.version) || body.version < 1) {
    problems.push({ field: 'version', message: 'Send the version of the task you are editing.' });
  }
  if (problems.length) throw validationFailed(problems);
  return { version: body.version, changes: clean };
}