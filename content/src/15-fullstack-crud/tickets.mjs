// "Work in an existing codebase" tickets (format: 'ticket'). Each starter is a working module of
// 60-150 lines; the prompt is the ticket; the tests cover the new behaviour AND the existing
// behaviour, so a change that breaks what already worked fails. Appended to the end of their
// lessons by withTickets().
import { codeEx, code } from '../_lib.mjs';

// ---------------------------------------------------------------- pagination: cursor mode
const LIST_MODULE = code`
  // tasks/list.mjs: the logic behind GET /tasks. The route handler passes req.query in and
  // sends the result as JSON; a BadRequest becomes a 400.

  export const DEFAULT_LIMIT = 10;
  export const MAX_LIMIT = 50;
  const STATUSES = ['open', 'done'];

  export class BadRequest extends Error {
    constructor(message) {
      super(message);
      this.name = 'BadRequest';
      this.status = 400;
    }
  }

  function toPositiveInt(value, name, fallback) {
    if (value === undefined) return fallback;
    if (typeof value !== 'string' || !/^[0-9]+$/.test(value) || Number(value) < 1) {
      throw new BadRequest(name + ' must be a positive integer');
    }
    return Number(value);
  }

  export function parseListQuery(query = {}) {
    const page = toPositiveInt(query.page, 'page', 1);
    const limit = Math.min(MAX_LIMIT, toPositiveInt(query.limit, 'limit', DEFAULT_LIMIT));
    const status = query.status;
    if (status !== undefined && !STATUSES.includes(status)) {
      throw new BadRequest('status must be open or done');
    }
    return { page, limit, status };
  }

  // Newest first. Ties on createdAt are broken by id (higher first), so the order is total.
  export function compareTasks(a, b) {
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
    return b.id - a.id;
  }

  // Internal fields (ownerId, notes...) never leave the module.
  function toPublic(task) {
    return { id: task.id, title: task.title, status: task.status, createdAt: task.createdAt };
  }

  function matching(tasks, status) {
    return tasks.filter((t) => status === undefined || t.status === status).sort(compareTasks);
  }

  /**
   * tasks: every task the caller may see, in any order. query: req.query (strings).
   * Returns { data, meta: { page, limit, total, totalPages } }.
   */
  export function listTasks(tasks, query) {
    const { page, limit, status } = parseListQuery(query);
    const rows = matching(tasks, status);
    const total = rows.length;
    const start = (page - 1) * limit;
    const data = rows.slice(start, start + limit).map(toPublic);
    return {
      data,
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }
`;

const LIST_SOLUTION = code`
  // tasks/list.mjs: the logic behind GET /tasks. The route handler passes req.query in and
  // sends the result as JSON; a BadRequest becomes a 400.

  export const DEFAULT_LIMIT = 10;
  export const MAX_LIMIT = 50;
  const STATUSES = ['open', 'done'];

  export class BadRequest extends Error {
    constructor(message) {
      super(message);
      this.name = 'BadRequest';
      this.status = 400;
    }
  }

  function toPositiveInt(value, name, fallback) {
    if (value === undefined) return fallback;
    if (typeof value !== 'string' || !/^[0-9]+$/.test(value) || Number(value) < 1) {
      throw new BadRequest(name + ' must be a positive integer');
    }
    return Number(value);
  }

  export function parseListQuery(query = {}) {
    if (query.cursor !== undefined && query.page !== undefined) {
      throw new BadRequest('use page or cursor, not both');
    }
    const page = toPositiveInt(query.page, 'page', 1);
    const limit = Math.min(MAX_LIMIT, toPositiveInt(query.limit, 'limit', DEFAULT_LIMIT));
    const status = query.status;
    if (status !== undefined && !STATUSES.includes(status)) {
      throw new BadRequest('status must be open or done');
    }
    const cursor = query.cursor === undefined ? undefined : decodeCursor(query.cursor);
    return { page, limit, status, cursor };
  }

  // Newest first. Ties on createdAt are broken by id (higher first), so the order is total.
  export function compareTasks(a, b) {
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
    return b.id - a.id;
  }

  // A cursor names the sort key of the last task the client saw: opaque to clients.
  function encodeCursor(task) {
    return Buffer.from(JSON.stringify([task.createdAt, task.id])).toString('base64url');
  }

  function decodeCursor(raw) {
    try {
      const key = JSON.parse(Buffer.from(String(raw), 'base64url').toString('utf8'));
      if (Array.isArray(key) && key.length === 2 && typeof key[0] === 'string' && Number.isInteger(key[1])) {
        return { createdAt: key[0], id: key[1] };
      }
    } catch {}
    throw new BadRequest('invalid cursor');
  }

  // Internal fields (ownerId, notes...) never leave the module.
  function toPublic(task) {
    return { id: task.id, title: task.title, status: task.status, createdAt: task.createdAt };
  }

  function matching(tasks, status) {
    return tasks.filter((t) => status === undefined || t.status === status).sort(compareTasks);
  }

  /**
   * tasks: every task the caller may see, in any order. query: req.query (strings).
   * Offset mode: { data, meta: { page, limit, total, totalPages, nextCursor } }.
   * Cursor mode: { data, meta: { limit, total, nextCursor } }.
   */
  export function listTasks(tasks, query) {
    const { page, limit, status, cursor } = parseListQuery(query);
    const rows = matching(tasks, status);
    const total = rows.length;
    // Keyset: everything strictly after the cursor's position, whether or not that task still exists.
    const start = cursor ? rows.findIndex((t) => compareTasks(t, cursor) > 0) : (page - 1) * limit;
    const pageRows = start === -1 ? [] : rows.slice(start, start + limit);
    const more = start !== -1 && start + limit < rows.length;
    const nextCursor = more ? encodeCursor(pageRows[pageRows.length - 1]) : null;
    const data = pageRows.map(toPublic);
    if (cursor) return { data, meta: { limit, total, nextCursor } };
    return {
      data,
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)), nextCursor },
    };
  }
`;

const TASKS_FIXTURE = code`
  assert.equal(typeof mod.listTasks, 'function', 'export listTasks');
  const at = (h) => '2026-03-0' + h + 'T09:00:00.000Z';
  const make = () => [
    { id: 1, title: 'Plan sprint', status: 'done', createdAt: at(1), ownerId: 7 },
    { id: 2, title: 'Write spec', status: 'open', createdAt: at(2), ownerId: 7 },
    { id: 3, title: 'Review spec', status: 'open', createdAt: at(2), ownerId: 7 },
    { id: 4, title: 'Fix login', status: 'open', createdAt: at(3), ownerId: 7 },
    { id: 5, title: 'Deploy', status: 'done', createdAt: at(4), ownerId: 7 },
    { id: 6, title: 'Retro', status: 'open', createdAt: at(5), ownerId: 7 },
  ];
  const ids = (res) => res.data.map((t) => t.id);
`;

const paginationTicket = codeEx({
  slug: 'ticket-cursor-mode',
  title: 'Ticket: add cursor pagination to listTasks',
  format: 'ticket',
  difficulty: 2,
  skills: ['pagination', 'crud-validation'],
  prompt: code`
    **TASK-212: Mobile shows duplicate tasks while scrolling**

    The mobile app loads \`GET /tasks?page=1\`, then \`page=2\` as the user scrolls. When someone adds a task in between, every task shifts down one place, so the first task of page 2 is the one the user already saw. We want cursor pagination for scrolling clients. \`tasks/list.mjs\` (the starter) is the module behind the route.

    **Acceptance criteria**

    1. Every response's \`meta\` gains \`nextCursor\`: a string the client passes back as \`query.cursor\` to get the next page, or \`null\` when no matching tasks come after this page. The cursor is opaque to clients (encode it however you like; base64url of the sort key is typical).
    2. With \`query.cursor\`, return the \`limit\` matching tasks that come **after** the cursor's position in the list order (newest first, ties by higher id). This must work even if tasks were added before that position, or the task the cursor came from was deleted. In cursor mode \`meta\` is \`{ limit, total, nextCursor }\`.
    3. \`cursor\` and \`page\` together → \`BadRequest('use page or cursor, not both')\`. A cursor that cannot be decoded → \`BadRequest('invalid cursor')\`.
    4. Offset mode is otherwise unchanged: same filtering, order, limit clamping, errors, \`toPublic\` fields and \`meta\` (plus \`nextCursor\`).

    The tests import \`listTasks\` and \`BadRequest\` from your module.
  `,
  starter: LIST_MODULE,
  solution: LIST_SOLUTION,
  tests: [
    { name: 'offset mode is unchanged and gains nextCursor', code: TASKS_FIXTURE + '\n' + code`
      const first = mod.listTasks(make(), { limit: '2' });
      assert.deepStrictEqual(ids(first), [6, 5]);
      assert.deepStrictEqual(first.data[0], { id: 6, title: 'Retro', status: 'open', createdAt: at(5) }, 'internal fields stay hidden');
      assert.deepStrictEqual({ ...first.meta, nextCursor: undefined }, { page: 1, limit: 2, total: 6, totalPages: 3, nextCursor: undefined });
      assert.equal(typeof first.meta.nextCursor, 'string', 'meta.nextCursor should be a string when more tasks follow');
      const last = mod.listTasks(make(), { limit: '3', page: '2' });
      assert.deepStrictEqual(ids(last), [3, 2, 1], 'ties on createdAt: higher id first');
      assert.equal(last.meta.nextCursor, null, 'no cursor on the last page');
    ` },
    { name: 'following cursors walks every task exactly once', code: TASKS_FIXTURE + '\n' + code`
      const seen = [];
      let res = mod.listTasks(make(), { limit: '4' });
      seen.push(...ids(res));
      res = mod.listTasks(make(), { limit: '4', cursor: res.meta.nextCursor });
      seen.push(...ids(res));
      assert.deepStrictEqual(seen, [6, 5, 4, 3, 2, 1]);
      assert.deepStrictEqual(res.meta, { limit: 4, total: 6, nextCursor: null });
    ` },
    { name: 'a task added between pages causes no duplicate', code: TASKS_FIXTURE + '\n' + code`
      const tasks = make();
      const page1 = mod.listTasks(tasks, { limit: '3' });
      tasks.push({ id: 7, title: 'Hotfix', status: 'open', createdAt: at(6), ownerId: 7 });
      const page2 = mod.listTasks(tasks, { limit: '3', cursor: page1.meta.nextCursor });
      assert.deepStrictEqual([ids(page1), ids(page2)], [[6, 5, 4], [3, 2, 1]]);
      const offsetPage2 = mod.listTasks(tasks, { limit: '3', page: '2' });
      assert.deepStrictEqual(ids(offsetPage2), [4, 3, 2], 'offset mode still shifts (that is the bug cursors fix)');
    ` },
    { name: 'the cursor still works after its task is deleted, and with a filter', code: TASKS_FIXTURE + '\n' + code`
      const tasks = make();
      const page1 = mod.listTasks(tasks, { limit: '2', status: 'open' });
      assert.deepStrictEqual(ids(page1), [6, 4]);
      const without4 = tasks.filter((t) => t.id !== 4);
      const page2 = mod.listTasks(without4, { limit: '2', status: 'open', cursor: page1.meta.nextCursor });
      assert.deepStrictEqual(ids(page2), [3, 2]);
      assert.equal(page2.meta.nextCursor, null);
      assert.equal(page2.meta.total, 3);
    ` },
    { name: 'bad input is a BadRequest', code: TASKS_FIXTURE + '\n' + code`
      const cursor = mod.listTasks(make(), { limit: '2' }).meta.nextCursor;
      const throwsBad = (query, message) => assert.throws(() => mod.listTasks(make(), query), (err) => err instanceof mod.BadRequest && err.status === 400 && err.message === message, JSON.stringify(query));
      throwsBad({ cursor, page: '2' }, 'use page or cursor, not both');
      throwsBad({ cursor: 'not-a-cursor' }, 'invalid cursor');
      throwsBad({ cursor: Buffer.from('hello').toString('base64url') }, 'invalid cursor');
      throwsBad({ cursor: '' }, 'invalid cursor');
      throwsBad({ page: '0' }, 'page must be a positive integer');
      throwsBad({ status: 'archived' }, 'status must be open or done');
      assert.equal(mod.listTasks(make(), { limit: '500' }).meta.limit, 50, 'limit is still clamped');
    ` },
  ],
  hints: [
    'Encode the sort key of the last task on the page (createdAt and id), not its position. Decode it with a try/catch so garbage becomes a BadRequest.',
    'In cursor mode the page starts at the first row for which `compareTasks(row, cursorKey) > 0`; `findIndex` gives you that index (or -1).',
    '`nextCursor` exists only when rows remain after this page: `start + limit < rows.length`, encoded from the last row you return.',
  ],
  explanation:
    'Offset pagination says "skip n rows", so any insert above the reading position shifts every later page. A keyset cursor says "rows after this sort key" instead: the client\'s position is a value, not a count, so inserts above it and deletes of the cursor row itself do not move it. Because `compareTasks` is a total order (createdAt, then id), "after" is always well defined, even for tasks created at the same moment. Encoding the key as base64url JSON keeps it opaque, and decoding inside a `try` turns any tampered value into a 400. The most common wrong answer encodes the offset or page number in the cursor, which reproduces the duplicate this ticket is about. The second most common builds the cursor from the first row of the next page instead of the last row returned, which skips one task per page.',
});

// ---------------------------------------------------------------- repositories: tags
const REPO_MODULE = code`
  // todos/repo.mjs: the only module that reads or writes stored todos.
  // Rows are copied on the way in and on the way out, so callers never hold a reference into the store.

  export class ValidationError extends Error {
    constructor(field, message) {
      super(message);
      this.name = 'ValidationError';
      this.field = field;
    }
  }

  const copy = (row) => ({ ...row });

  function checkTitle(title) {
    if (typeof title !== 'string' || title.trim() === '') throw new ValidationError('title', 'title is required');
    if (title.trim().length > 80) throw new ValidationError('title', 'title is too long');
    return title.trim();
  }

  function checkDone(done) {
    if (typeof done !== 'boolean') throw new ValidationError('done', 'done must be a boolean');
    return done;
  }

  /** seed: rows { id, title, done, createdAt, updatedAt }. now(): ISO timestamp. */
  export function makeTodoRepo(seed, { now }) {
    const rows = seed.map(copy);
    let nextId = rows.reduce((max, r) => Math.max(max, r.id), 0) + 1;
    const locate = (id) => rows.find((r) => r.id === id);

    return {
      findAll({ done } = {}) {
        return rows.filter((r) => done === undefined || r.done === done).map(copy);
      },

      findById(id) {
        const row = locate(id);
        return row ? copy(row) : null;
      },

      insert({ title }) {
        const stamp = now();
        const row = { id: nextId++, title: checkTitle(title), done: false, createdAt: stamp, updatedAt: stamp };
        rows.push(row);
        return copy(row);
      },

      // Validates the whole patch before changing anything; id and createdAt never change.
      update(id, patch) {
        const row = locate(id);
        if (!row) return null;
        const next = { ...row };
        if (patch.title !== undefined) next.title = checkTitle(patch.title);
        if (patch.done !== undefined) next.done = checkDone(patch.done);
        next.updatedAt = now();
        Object.assign(row, next);
        return copy(row);
      },

      remove(id) {
        const i = rows.findIndex((r) => r.id === id);
        if (i === -1) return false;
        rows.splice(i, 1);
        return true;
      },

      count() {
        return rows.length;
      },
    };
  }
`;

const REPO_SOLUTION = code`
  // todos/repo.mjs: the only module that reads or writes stored todos.
  // Rows are copied on the way in and on the way out, so callers never hold a reference into the store.

  export class ValidationError extends Error {
    constructor(field, message) {
      super(message);
      this.name = 'ValidationError';
      this.field = field;
    }
  }

  // tags is an array: a spread alone would share it, so copy it too.
  const copy = (row) => ({ ...row, tags: [...row.tags] });

  function checkTitle(title) {
    if (typeof title !== 'string' || title.trim() === '') throw new ValidationError('title', 'title is required');
    if (title.trim().length > 80) throw new ValidationError('title', 'title is too long');
    return title.trim();
  }

  function checkDone(done) {
    if (typeof done !== 'boolean') throw new ValidationError('done', 'done must be a boolean');
    return done;
  }

  function checkTags(tags) {
    if (!Array.isArray(tags) || tags.some((t) => typeof t !== 'string' || t.trim() === '')) {
      throw new ValidationError('tags', 'tags must be non-empty strings');
    }
    const clean = [...new Set(tags.map((t) => t.trim().toLowerCase()))].sort();
    if (clean.length > 5) throw new ValidationError('tags', 'at most 5 tags');
    return clean;
  }

  /** seed: rows { id, title, done, createdAt, updatedAt, tags? }. now(): ISO timestamp. */
  export function makeTodoRepo(seed, { now }) {
    const rows = seed.map((r) => copy({ ...r, tags: r.tags ?? [] }));
    let nextId = rows.reduce((max, r) => Math.max(max, r.id), 0) + 1;
    const locate = (id) => rows.find((r) => r.id === id);

    return {
      findAll({ done, tag } = {}) {
        return rows
          .filter((r) => done === undefined || r.done === done)
          .filter((r) => tag === undefined || r.tags.includes(tag))
          .map(copy);
      },

      findById(id) {
        const row = locate(id);
        return row ? copy(row) : null;
      },

      insert({ title, tags = [] }) {
        const stamp = now();
        const row = { id: nextId++, title: checkTitle(title), done: false, createdAt: stamp, updatedAt: stamp, tags: checkTags(tags) };
        rows.push(row);
        return copy(row);
      },

      // Validates the whole patch before changing anything; id and createdAt never change.
      update(id, patch) {
        const row = locate(id);
        if (!row) return null;
        const next = { ...row };
        if (patch.title !== undefined) next.title = checkTitle(patch.title);
        if (patch.done !== undefined) next.done = checkDone(patch.done);
        if (patch.tags !== undefined) next.tags = checkTags(patch.tags);
        next.updatedAt = now();
        Object.assign(row, next);
        return copy(row);
      },

      remove(id) {
        const i = rows.findIndex((r) => r.id === id);
        if (i === -1) return false;
        rows.splice(i, 1);
        return true;
      },

      count() {
        return rows.length;
      },
    };
  }
`;

const REPO_FIXTURE = code`
  assert.equal(typeof mod.makeTodoRepo, 'function', 'export makeTodoRepo');
  let tick = 0;
  const now = () => '2026-04-01T10:00:0' + (tick++) + '.000Z';
  const seed = [
    { id: 1, title: 'Write spec', done: true, createdAt: 'c1', updatedAt: 'u1' },
    { id: 2, title: 'Build API', done: false, createdAt: 'c2', updatedAt: 'u2', tags: ['api', 'backend'] },
  ];
  const repo = mod.makeTodoRepo(seed, { now });
  const isValidation = (field, message) => (err) => err instanceof mod.ValidationError && err.field === field && err.message === message;
`;

const repoTicket = codeEx({
  slug: 'ticket-todo-tags',
  title: 'Ticket: add tags to the todo repository',
  format: 'ticket',
  difficulty: 2,
  skills: ['immutability', 'crud-validation'],
  prompt: code`
    **TODO-88: Tags on todos**

    Product wants to tag todos ("work", "home") and filter by tag. \`todos/repo.mjs\` (the starter) is the in-memory repository every route uses. Add tags to it, end to end.

    **Acceptance criteria**

    1. \`insert({ title, tags })\` and \`update(id, { tags })\` accept an optional \`tags\` array. Each tag is trimmed and lower-cased; duplicates are removed; the stored array is sorted.
    2. Not an array, or any element not a non-empty string → \`ValidationError\` with \`field: 'tags'\` and message \`tags must be non-empty strings\`. More than 5 tags after cleaning → message \`at most 5 tags\`. As today, a failing update changes nothing.
    3. Every todo the repository returns has \`tags\` (an empty array by default, including seed rows that have none).
    4. \`findAll({ tag })\` returns only todos with that tag, and combines with the existing \`done\` filter.
    5. The store must not share arrays with callers: changing a returned todo's \`tags\`, or the array a caller passed in (to \`insert\`, \`update\` or the seed), must not change what is stored.
    6. Everything else behaves as before: ids, timestamps, validation messages, copies, \`remove\`, \`count\`.
  `,
  starter: REPO_MODULE,
  solution: REPO_SOLUTION,
  tests: [
    { name: 'insert cleans, dedupes and sorts tags', code: REPO_FIXTURE + '\n' + code`
      const created = repo.insert({ title: ' Pay rent ', tags: [' Home', 'money', 'home'] });
      assert.deepStrictEqual(created, { id: 3, title: 'Pay rent', done: false, createdAt: '2026-04-01T10:00:00.000Z', updatedAt: '2026-04-01T10:00:00.000Z', tags: ['home', 'money'] });
      assert.deepStrictEqual(repo.insert({ title: 'No tags' }).tags, [], 'tags default to []');
      assert.deepStrictEqual(repo.findById(1).tags, [], 'seed rows without tags get []');
      assert.deepStrictEqual(repo.findById(2).tags, ['api', 'backend']);
    ` },
    { name: 'bad tags are a ValidationError and change nothing', code: REPO_FIXTURE + '\n' + code`
      assert.throws(() => repo.insert({ title: 'x', tags: 'home' }), isValidation('tags', 'tags must be non-empty strings'));
      assert.throws(() => repo.insert({ title: 'x', tags: ['ok', '  '] }), isValidation('tags', 'tags must be non-empty strings'));
      assert.throws(() => repo.insert({ title: 'x', tags: ['a', 'b', 'c', 'd', 'e', 'f'] }), isValidation('tags', 'at most 5 tags'));
      assert.equal(repo.count(), 2, 'nothing was inserted');
      assert.deepStrictEqual(repo.insert({ title: 'x', tags: ['a', 'b', 'c', 'd', 'e', 'A'] }).tags, ['a', 'b', 'c', 'd', 'e'], 'the limit applies after deduping');
      const before = repo.findById(2);
      assert.throws(() => repo.update(2, { title: 'Renamed', tags: [42] }), isValidation('tags', 'tags must be non-empty strings'));
      assert.deepStrictEqual(repo.findById(2), before, 'a failing update changes nothing');
    ` },
    { name: 'update replaces tags; findAll filters by tag and done', code: REPO_FIXTURE + '\n' + code`
      repo.insert({ title: 'Deploy', tags: ['backend', 'ops'] });
      assert.deepStrictEqual(repo.update(1, { tags: ['Docs'] }).tags, ['docs']);
      assert.deepStrictEqual(repo.update(2, { done: true }).tags, ['api', 'backend'], 'an update without tags keeps them');
      assert.deepStrictEqual(repo.findAll({ tag: 'backend' }).map((t) => t.id), [2, 3]);
      assert.deepStrictEqual(repo.findAll({ tag: 'backend', done: false }).map((t) => t.id), [3]);
      assert.deepStrictEqual(repo.findAll({ tag: 'nothing' }), []);
      assert.deepStrictEqual(repo.findAll().map((t) => t.id), [1, 2, 3]);
    ` },
    { name: 'no arrays are shared with callers', code: REPO_FIXTURE + '\n' + code`
      const input = ['work'];
      const created = repo.insert({ title: 'Plan', tags: input });
      input.push('hacked');
      created.tags.push('hacked');
      repo.findById(created.id).tags.push('hacked');
      repo.findAll()[2].tags.push('hacked');
      seed[1].tags.push('hacked');
      const patchTags = ['x'];
      repo.update(1, { tags: patchTags });
      patchTags.push('hacked');
      assert.deepStrictEqual(repo.findById(created.id).tags, ['work']);
      assert.deepStrictEqual(repo.findById(2).tags, ['api', 'backend']);
      assert.deepStrictEqual(repo.findById(1).tags, ['x']);
    ` },
    { name: 'title rules are unchanged: type check first, then the 80-character limit', code: REPO_FIXTURE + '\n' + code`
      assert.throws(() => repo.insert({ title: 42 }), isValidation('title', 'title is required'));
      assert.throws(() => repo.insert({ title: 'x'.repeat(81) }), isValidation('title', 'title is too long'));
      assert.equal(repo.insert({ title: 'x'.repeat(80) }).title.length, 80, 'exactly 80 characters is allowed');
    ` },
    { name: 'existing behaviour is unchanged', code: REPO_FIXTURE + '\n' + code`
      assert.throws(() => repo.insert({ title: '   ' }), isValidation('title', 'title is required'));
      assert.throws(() => repo.update(1, { done: 'yes' }), isValidation('done', 'done must be a boolean'));
      assert.equal(repo.update(99, { title: 'x' }), null);
      const updated = repo.update(1, { title: 'Spec v2', id: 50, createdAt: 'hacked' });
      assert.deepStrictEqual([updated.id, updated.title, updated.createdAt, updated.done], [1, 'Spec v2', 'c1', true]);
      const row = repo.findById(2);
      row.title = 'changed by caller';
      assert.equal(repo.findById(2).title, 'Build API', 'returned rows are copies');
      assert.deepStrictEqual([repo.remove(2), repo.remove(2), repo.count()], [true, false, 1]);
      assert.ok(repo.insert({ title: 'Next' }).id > 2, 'ids are never reused after a remove');
    ` },
  ],
  hints: [
    'Add one `checkTags` that validates and normalises (trim, lower-case, dedupe with a `Set`, sort, then check the count), and call it from `insert` and `update`.',
    '`{ ...row }` is a shallow copy: the new object still points at the same `tags` array. Copying out and copying in both need `tags: [...row.tags]`.',
    'Normalise the seed once: `seed.map((r) => copy({ ...r, tags: r.tags ?? [] }))`, and make `copy` copy the array.',
  ],
  explanation:
    'The repository was safe because its rows were flat: `{ ...row }` copied everything. Adding an array field breaks that quietly, because a spread copies the reference, not the array. Every boundary therefore copies `tags` explicitly: the seed and the caller\'s input on the way in, and every returned row on the way out. Normalising in one `checkTags` keeps insert and update consistent, and the update still validates the whole patch before `Object.assign`. The most common wrong answer adds the field and the filter but keeps `copy = (row) => ({ ...row })`: every test of the new behaviour passes except the sharing test, where one caller\'s `push` changes the stored todo for every later reader.',
});

// ---------------------------------------------------------------- validation-pipeline: bug fix
const VALIDATE_BUGGY = code`
  // http/validate.mjs: schema-driven validation for request bodies.
  // A schema maps each field to a list of rules; rules run in order and the first failure wins.
  // validate() returns { ok: true, value } with only the schema's fields, or { ok: false, errors }.

  const SKIP = Symbol('skip remaining rules');

  export const required = (value) => (value === undefined || value === null || value === '' ? 'is required' : undefined);
  // Missing optional fields are left out of the value and skip their remaining rules.
  export const optional = (value) => (!value ? SKIP : undefined);
  export const string = (value) => (typeof value === 'string' ? undefined : 'must be a string');
  export const boolean = (value) => (typeof value === 'boolean' ? undefined : 'must be true or false');
  export const integer = (value) => (Number.isInteger(value) ? undefined : 'must be an integer');
  export const maxLength = (n) => (value) => (value.length <= n ? undefined : 'must be at most ' + n + ' characters');
  export const range = (min, max) => (value) => (value >= min && value <= max ? undefined : 'must be between ' + min + ' and ' + max);
  export const oneOf = (...choices) => (value) => (choices.includes(value) ? undefined : 'must be one of ' + choices.join(', '));
  export const pattern = (re, message) => (value) => (re.test(value) ? undefined : message);

  export function validate(schema, body) {
    const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
    const value = {};
    const errors = {};
    for (const [field, rules] of Object.entries(schema)) {
      const raw = typeof input[field] === 'string' ? input[field].trim() : input[field];
      let failed = false;
      for (const rule of rules) {
        const result = rule(raw);
        if (result === SKIP) break;
        if (result !== undefined) {
          errors[field] = result;
          failed = true;
          break;
        }
      }
      if (!failed && raw !== undefined && raw !== null) value[field] = raw;
    }
    return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
  }

  // Express middleware: replaces req.body with the validated value, or answers 422.
  // Usage:
  //   app.post('/todos', validateBody(todoSchema), (req, res) => { ... req.body is clean here ... });
  // Fields that are not in the schema never reach the handler.
  export function validateBody(schema) {
    return (req, res, next) => {
      const result = validate(schema, req.body);
      if (!result.ok) {
        return res.status(422).json({ error: { code: 'VALIDATION', message: 'invalid request body', fields: result.errors } });
      }
      req.body = result.value;
      next();
    };
  }

  export const todoSchema = {
    title: [required, string, maxLength(80)],
    notes: [optional, string, maxLength(500)],
    priority: [optional, integer, range(1, 5)],
    done: [optional, boolean],
    status: [optional, oneOf('open', 'blocked', 'done')],
    dueDate: [optional, string, pattern(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/, 'must be a date like 2026-03-01')],
  };
`;

const validateFixed = (() => {
  const from = "export const optional = (value) => (!value ? SKIP : undefined);";
  const to = "export const optional = (value) => (value === undefined || value === null ? SKIP : undefined);";
  if (!VALIDATE_BUGGY.includes(from)) throw new Error('ticket-optional-falsy: fix did not apply');
  return VALIDATE_BUGGY.replace(from, to)
    .replace('// Missing optional fields are left out of the value and skip their remaining rules.', '// Missing (undefined or null) optional fields are left out and skip their remaining rules.\n// Falsy values such as 0, false and \'\' are present: they must still be checked.');
})();

const VALIDATE_FIXTURE = code`
  assert.equal(typeof mod.validate, 'function', 'export validate');
  assert.equal(typeof mod.todoSchema, 'object', 'export todoSchema');
  const v = (body) => mod.validate(mod.todoSchema, body);
`;

const validationTicket = codeEx({
  slug: 'ticket-optional-falsy',
  title: 'Ticket: priority 0 gets through validation',
  format: 'ticket',
  difficulty: 2,
  skills: ['crud-validation', 'debugging'],
  prompt: code`
    **BUG-311: priority 0 is accepted, and done: false is lost**

    Support forwarded two reports against \`POST /todos\`. The request log shows:

    \`\`\`
    POST /todos {"title":"Call bank","priority":0}   -> 201 {"data":{"id":41,"title":"Call bank","priority":null}}
    POST /todos {"title":"Draft","done":false}       -> 201 {"data":{"id":42,"title":"Draft","done":true}}
    POST /todos {"title":"Note","notes":""}          -> 201 {"data":{"id":43,"title":"Note"}}
    \`\`\`

    Priority must be 1 to 5, so the first request should have been a 422. The second one was saved with the column default (\`done = true\` in that table) because \`done\` never reached the handler. The starter is \`http/validate.mjs\`, the validation module every route uses.

    **Acceptance criteria**

    1. \`{ priority: 0 }\` fails with \`errors.priority === 'must be between 1 and 5'\`.
    2. \`{ done: false }\` passes and \`value.done === false\`.
    3. An optional field is missing only when it is \`undefined\` or \`null\`; then it is left out of \`value\` and its other rules do not run. Any other value (\`0\`, \`false\`, \`''\`) is checked by the remaining rules and kept if it passes (so \`notes: ''\` is kept as \`''\`).
    4. Nothing else changes: the error shape, \`required\`, trimming, unknown fields being dropped, and the \`validateBody\` middleware.

    Find the cause; do not special-case \`priority\` or \`done\`.
  `,
  starter: VALIDATE_BUGGY,
  solution: validateFixed,
  tests: [
    { name: 'priority 0 is rejected (the bug report)', code: VALIDATE_FIXTURE + '\n' + code`
      assert.deepStrictEqual(v({ title: 'Call bank', priority: 0 }), { ok: false, errors: { priority: 'must be between 1 and 5' } });
    ` },
    { name: 'done: false is kept', code: VALIDATE_FIXTURE + '\n' + code`
      assert.deepStrictEqual(v({ title: 'Draft', done: false }), { ok: true, value: { title: 'Draft', done: false } });
    ` },
    { name: 'falsy values are checked by every rule; only undefined and null are missing', code: VALIDATE_FIXTURE + '\n' + code`
      assert.deepStrictEqual(v({ title: 'Note', notes: '' }), { ok: true, value: { title: 'Note', notes: '' } });
      assert.deepStrictEqual(v({ title: 'x', status: '' }), { ok: false, errors: { status: 'must be one of open, blocked, done' } });
      assert.deepStrictEqual(v({ title: 'x', done: 0 }), { ok: false, errors: { done: 'must be true or false' } });
      assert.deepStrictEqual(v({ title: 'x', priority: null, notes: undefined }), { ok: true, value: { title: 'x' } });
      const custom = mod.validate({ count: [mod.optional, mod.integer, mod.range(0, 3)] }, { count: 0 });
      assert.deepStrictEqual(custom, { ok: true, value: { count: 0 } }, 'the fix is in the shared rule, not in the todo schema');
    ` },
    { name: 'existing validation is unchanged', code: VALIDATE_FIXTURE + '\n' + code`
      assert.deepStrictEqual(v({ title: '  Ship it  ', priority: 3, status: 'open', admin: true }), { ok: true, value: { title: 'Ship it', priority: 3, status: 'open' } });
      assert.deepStrictEqual(v({}), { ok: false, errors: { title: 'is required' } });
      assert.deepStrictEqual(v({ title: '   ' }), { ok: false, errors: { title: 'is required' } });
      assert.deepStrictEqual(v(null), { ok: false, errors: { title: 'is required' } });
      assert.deepStrictEqual(v({ title: 'x'.repeat(81), priority: 2.5, done: 'yes' }), { ok: false, errors: { title: 'must be at most 80 characters', priority: 'must be an integer', done: 'must be true or false' } });
      assert.deepStrictEqual(v({ title: 'x', priority: 6 }), { ok: false, errors: { priority: 'must be between 1 and 5' } });
      assert.deepStrictEqual(v({ title: 'x'.repeat(80), priority: 5 }), { ok: true, value: { title: 'x'.repeat(80), priority: 5 } }, 'both upper bounds are inclusive');
      assert.deepStrictEqual(v({ title: 'x', dueDate: ' 2026-05-01 ' }), { ok: true, value: { title: 'x', dueDate: '2026-05-01' } });
      assert.deepStrictEqual(v({ title: 'x', dueDate: 'May 1' }), { ok: false, errors: { dueDate: 'must be a date like 2026-03-01' } });
    ` },
    { name: 'the validateBody middleware is unchanged', code: VALIDATE_FIXTURE + '\n' + code`
      const run = (body) => {
        const req = { body };
        const res = { statusCode: 200, body: undefined, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
        let nextCalls = 0;
        mod.validateBody(mod.todoSchema)(req, res, () => { nextCalls++; });
        return { req, res, nextCalls };
      };
      const good = run({ title: 'A', done: false, extra: 1 });
      assert.deepStrictEqual([good.nextCalls, good.req.body], [1, { title: 'A', done: false }]);
      const bad = run({ title: 'A', priority: 0 });
      assert.equal(bad.nextCalls, 0);
      assert.deepStrictEqual([bad.res.statusCode, bad.res.body], [422, { error: { code: 'VALIDATION', message: 'invalid request body', fields: { priority: 'must be between 1 and 5' } } }]);
    ` },
  ],
  hints: [
    'Run the first log line through `validate` by hand. Which rule decides that `priority: 0` should skip the range check?',
    '`!value` is true for `0`, `false` and `\'\'`, not only for missing values.',
    'Make `optional` return `SKIP` only for `value === undefined || value === null`.',
  ],
  explanation:
    'All three log lines have one cause: `optional` used `!value` to mean "missing", and `0`, `false` and `\'\'` are all falsy. The rule returned `SKIP`, so the range check never ran for `priority: 0`, and since `SKIP` ends the loop before the value is written, `done: false` and `notes: \'\'` were dropped too; the database then filled in its defaults. Fixing the shared rule fixes every schema that uses it, which is why the ticket asks for the cause rather than a patch on `priority`. The most common wrong answer adds a special case such as `if (field === \'priority\' && raw === 0)` or changes the `todoSchema`, which closes the reported bug and leaves the same hole in every other optional field (the custom-schema test catches it).',
});

// ---------------------------------------------------------------- service-layer: assignment
const SERVICE_MODULE = code`
  // todos/service.mjs: business rules for todos. No HTTP in here: every method returns a Result,
  // and toResponse() turns a Result into { status, body } for the route handler.

  export const ok = (value) => ({ ok: true, value });
  export const fail = (kind, message) => ({ ok: false, error: { kind, message } });

  const STATUS = { validation: 422, not_found: 404, conflict: 409 };

  export function toResponse(result, successStatus = 200) {
    if (result.ok) return { status: successStatus, body: { data: result.value } };
    return { status: STATUS[result.error.kind] ?? 500, body: { error: result.error } };
  }

  /**
   * todos: Map id → todo. users: Map id → { id, name, role }. now(): ISO timestamp.
   * actor: the authenticated user making the call.
   */
  export function makeTodoService({ todos, users, now }) {
    let nextId = Math.max(0, ...todos.keys()) + 1;
    const view = (todo) => ({ ...todo });
    const notFound = (id) => fail('not_found', 'todo ' + id + ' not found');

    return {
      create(actor, input) {
        const title = typeof input?.title === 'string' ? input.title.trim() : '';
        if (!title) return fail('validation', 'title is required');
        if (title.length > 80) return fail('validation', 'title is too long');
        const todo = {
          id: nextId++, title, ownerId: actor.id, assigneeId: null,
          done: false, createdAt: now(), completedAt: null,
        };
        todos.set(todo.id, todo);
        return ok(view(todo));
      },

      get(actor, id) {
        const todo = todos.get(id);
        return todo ? ok(view(todo)) : notFound(id);
      },

      complete(actor, id) {
        const todo = todos.get(id);
        if (!todo) return notFound(id);
        if (todo.done) return fail('conflict', 'todo ' + id + ' is already done');
        todo.done = true;
        todo.completedAt = now();
        return ok(view(todo));
      },

      // Todos the actor owns or is assigned to, by id.
      listMine(actor) {
        const mine = [...todos.values()].filter((t) => t.ownerId === actor.id || t.assigneeId === actor.id);
        return ok(mine.sort((a, b) => a.id - b.id).map(view));
      },

      userName(id) {
        return users.get(id)?.name ?? null;
      },
    };
  }
`;

const serviceSolution = (() => {
  let s = SERVICE_MODULE;
  const swap = (from, to) => {
    if (!s.includes(from)) throw new Error('ticket-assign-todos: solution edit did not apply: ' + from.slice(0, 40));
    s = s.replace(from, to);
  };
  swap("const STATUS = { validation: 422, not_found: 404, conflict: 409 };", "const STATUS = { validation: 422, forbidden: 403, not_found: 404, conflict: 409 };");
  swap("  const notFound = (id) => fail('not_found', 'todo ' + id + ' not found');",
    "  const notFound = (id) => fail('not_found', 'todo ' + id + ' not found');\n  const isAdmin = (actor) => actor.role === 'admin';");
  swap("done: false, createdAt: now(), completedAt: null,", "assignedAt: null, done: false, createdAt: now(), completedAt: null,");
  swap("      if (!todo) return notFound(id);\n      if (todo.done) return fail('conflict', 'todo ' + id + ' is already done');",
    "      if (!todo) return notFound(id);\n      if (actor.id !== todo.ownerId && actor.id !== todo.assigneeId && !isAdmin(actor)) {\n        return fail('forbidden', 'only the owner, the assignee or an admin can complete');\n      }\n      if (todo.done) return fail('conflict', 'todo ' + id + ' is already done');");
  swap("    // Todos the actor owns or is assigned to, by id.",
    [
      "    // Checks run in a fixed order: not found, forbidden, validation, conflict.",
      "    assign(actor, id, assigneeId) {",
      "      const todo = todos.get(id);",
      "      if (!todo) return notFound(id);",
      "      if (actor.id !== todo.ownerId && !isAdmin(actor)) return fail('forbidden', 'only the owner or an admin can assign');",
      "      if (!users.has(assigneeId)) return fail('validation', 'assignee ' + assigneeId + ' does not exist');",
      "      if (todo.done) return fail('conflict', 'todo ' + id + ' is done');",
      "      if (todo.assigneeId !== assigneeId) {",
      "        todo.assigneeId = assigneeId;",
      "        todo.assignedAt = now();",
      "      }",
      "      return ok(view(todo));",
      "    },",
      "",
      "    // Todos the actor owns or is assigned to, by id.",
    ].join('\n'));
  return s;
})();

const SERVICE_FIXTURE = code`
  assert.equal(typeof mod.makeTodoService, 'function', 'export makeTodoService');
  let tick = 0;
  const now = () => 'T' + (++tick);
  const users = new Map([[1, { id: 1, name: 'Ada', role: 'member' }], [2, { id: 2, name: 'Grace', role: 'member' }], [3, { id: 3, name: 'Root', role: 'admin' }]]);
  const [ada, grace, root] = [users.get(1), users.get(2), users.get(3)];
  const todos = new Map();
  const svc = mod.makeTodoService({ todos, users, now });
  const errOf = (r) => (r.ok ? 'ok' : r.error.kind + ': ' + r.error.message);
`;

const serviceTicket = codeEx({
  slug: 'ticket-assign-todos',
  title: 'Ticket: assign todos to teammates',
  format: 'ticket',
  difficulty: 2,
  skills: ['authorization', 'error-contracts'],
  prompt: code`
    **TODO-140: Assign a todo to a teammate**

    \`todos/service.mjs\` (the starter) holds the todo rules; routes call it and send \`toResponse(result)\`. Todos already have an \`assigneeId\` field that nothing sets yet. Add assignment.

    **Acceptance criteria**

    1. New method \`assign(actor, id, assigneeId)\`. Checks run in this order and the first failure is returned:
       - no such todo → \`not_found\` (\`todo 9 not found\`, as elsewhere);
       - the actor is neither the todo's owner nor an \`admin\` → new kind \`forbidden\`, message \`only the owner or an admin can assign\`;
       - \`assigneeId\` is not a key of \`users\` → \`validation\`, message \`assignee 9 does not exist\`;
       - the todo is done → \`conflict\`, message \`todo 3 is done\`.
    2. On success set \`assigneeId\` and \`assignedAt = now()\`, and return \`ok(todo)\`. Assigning the current assignee again succeeds without changing \`assignedAt\` (no extra \`now()\` call).
    3. New todos have \`assignedAt: null\` (next to \`assigneeId: null\`).
    4. \`complete\` is now allowed only for the owner, the assignee or an admin; anyone else gets \`forbidden\` with message \`only the owner, the assignee or an admin can complete\`, checked after not-found and before the already-done conflict.
    5. \`toResponse\` maps \`forbidden\` to **403**. Everything else is unchanged.
  `,
  starter: SERVICE_MODULE,
  solution: serviceSolution,
  tests: [
    { name: 'the owner assigns a teammate', code: SERVICE_FIXTURE + '\n' + code`
      const created = svc.create(ada, { title: 'Write spec' });
      assert.deepStrictEqual(created.value, { id: 1, title: 'Write spec', ownerId: 1, assigneeId: null, assignedAt: null, done: false, createdAt: 'T1', completedAt: null });
      const r = svc.assign(ada, 1, 2);
      assert.equal(errOf(r), 'ok');
      assert.deepStrictEqual([r.value.assigneeId, r.value.assignedAt], [2, 'T2']);
      assert.deepStrictEqual(svc.listMine(grace).value.map((t) => t.id), [1], 'the assignee now sees it');
      const again = svc.assign(ada, 1, 2);
      assert.deepStrictEqual([errOf(again), again.value.assignedAt, tick], ['ok', 'T2', 2], 'reassigning the same person changes nothing');
    ` },
    { name: 'assign checks run in order: not found, forbidden, validation, conflict', code: SERVICE_FIXTURE + '\n' + code`
      svc.create(ada, { title: 'Write spec' });
      assert.equal(errOf(svc.assign(ada, 9, 2)), 'not_found: todo 9 not found');
      assert.equal(errOf(svc.assign(grace, 1, 99)), 'forbidden: only the owner or an admin can assign');
      assert.equal(errOf(svc.assign(ada, 1, 99)), 'validation: assignee 99 does not exist');
      assert.equal(errOf(svc.assign(root, 1, 2)), 'ok', 'an admin may assign');
      svc.complete(ada, 1);
      assert.equal(errOf(svc.assign(ada, 1, 3)), 'conflict: todo 1 is done');
      assert.equal(errOf(svc.assign(ada, 1, 99)), 'validation: assignee 99 does not exist', 'validation comes before the conflict check');
      assert.equal(todos.get(1).assigneeId, 2, 'a failed assign changes nothing');
    ` },
    { name: 'complete is limited to owner, assignee or admin', code: SERVICE_FIXTURE + '\n' + code`
      svc.create(ada, { title: 'A' });
      svc.create(ada, { title: 'B' });
      svc.create(ada, { title: 'C' });
      assert.equal(errOf(svc.complete(grace, 1)), 'forbidden: only the owner, the assignee or an admin can complete');
      assert.equal(todos.get(1).done, false);
      svc.assign(ada, 1, 2);
      assert.equal(errOf(svc.complete(grace, 1)), 'ok', 'the assignee may complete');
      assert.equal(errOf(svc.complete(root, 2)), 'ok', 'an admin may complete');
      assert.equal(errOf(svc.complete(grace, 2)), 'forbidden: only the owner, the assignee or an admin can complete', 'forbidden is checked before already-done');
      assert.equal(errOf(svc.complete(ada, 2)), 'conflict: todo 2 is already done');
      assert.equal(errOf(svc.complete(ada, 3)), 'ok');
    ` },
    { name: 'toResponse maps forbidden to 403 and keeps the other codes', code: SERVICE_FIXTURE + '\n' + code`
      svc.create(ada, { title: 'A' });
      assert.deepStrictEqual(mod.toResponse(svc.assign(grace, 1, 2)), { status: 403, body: { error: { kind: 'forbidden', message: 'only the owner or an admin can assign' } } });
      assert.equal(mod.toResponse(mod.fail('validation', 'x')).status, 422);
      assert.equal(mod.toResponse(mod.fail('not_found', 'x')).status, 404);
      assert.equal(mod.toResponse(mod.fail('conflict', 'x')).status, 409);
      assert.equal(mod.toResponse(mod.fail('weird', 'x')).status, 500);
      assert.deepStrictEqual(mod.toResponse(mod.ok(1), 201), { status: 201, body: { data: 1 } });
    ` },
    { name: 'existing behaviour is unchanged', code: SERVICE_FIXTURE + '\n' + code`
      todos.set(5, { id: 5, title: 'Seeded', ownerId: 2, assigneeId: null, assignedAt: null, done: false, createdAt: 'S', completedAt: null });
      const svc2 = mod.makeTodoService({ todos, users, now });
      assert.equal(errOf(svc2.create(ada, { title: '  ' })), 'validation: title is required');
      assert.equal(errOf(svc2.create(ada, { title: 'x'.repeat(81) })), 'validation: title is too long');
      assert.equal(errOf(mod.makeTodoService({ todos: new Map(), users, now }).create(ada, { title: 'x'.repeat(80) })), 'ok', 'exactly 80 characters is allowed');
      const made = svc2.create(ada, { title: ' Next ' });
      assert.deepStrictEqual([made.value.id, made.value.title], [6, 'Next'], 'ids continue after the highest key');
      made.value.title = 'changed by caller';
      assert.equal(svc2.get(ada, 6).value.title, 'Next', 'results are copies');
      assert.equal(errOf(svc2.get(ada, 77)), 'not_found: todo 77 not found');
      assert.deepStrictEqual(svc2.listMine(grace).value.map((t) => t.id), [5]);
      assert.equal(svc2.userName(3), 'Root');
    ` },
  ],
  hints: [
    'Follow the order in the ticket literally: each check is one `if` that returns a `fail(...)`. Reuse `notFound` and add a small `isAdmin(actor)`.',
    'Only call `now()` when the assignee actually changes: compare `todo.assigneeId !== assigneeId` first.',
    'Three edits outside `assign`: `forbidden: 403` in `STATUS`, `assignedAt: null` in `create`, and the actor check in `complete` between not-found and already-done.',
  ],
  explanation:
    'The service returns Results, so a new rule is a new `fail` kind plus one line in `toResponse`; no route changes. The order of checks is part of the contract: not-found first, then forbidden, so a stranger cannot learn whether a todo is done by trying to assign it, and conflict last, because it only matters for an allowed, valid request. Comparing the assignee before writing makes repeated assigns idempotent, which matters when a client retries. The most common wrong answer adds `assign` and forgets the other edits: `forbidden` then falls through to 500 in `toResponse`, and `complete` still lets anyone finish anyone\'s todo, which the existing-route tests and the complete test both catch.',
});

/** lessonId → tickets, appended to the end of each lesson. */
export const tickets = {
  pagination: [paginationTicket],
  repositories: [repoTicket],
  'validation-pipeline': [validationTicket],
  'service-layer': [serviceTicket],
};

export function withTickets(mod) {
  return {
    ...mod,
    lessons: mod.lessons.map((l) => {
      const extra = tickets[l.id];
      if (!extra) return l;
      const ids = new Set(l.exercises.map((ex) => ex.id));
      for (const ex of extra) if (ids.has(ex.id)) throw new Error(`fullstack-crud tickets: duplicate slug ${l.id}/${ex.id}`);
      return { ...l, exercises: [...l.exercises, ...extra] };
    }),
  };
}
