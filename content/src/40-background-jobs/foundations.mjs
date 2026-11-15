import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_jobs.mjs';

const M = 'foundations';

// ---------- Lesson 1: what belongs in a job ----------

const requestVsJob = lesson('request-vs-job', 'What belongs in a background job', `
## Why move work out of the request

A web request has a person waiting on the other end. Every millisecond you spend before responding is a millisecond they stare at a spinner. Some work is needed to answer them (validate the input, save the row, return the new id). Other work only needs to happen *eventually*: send the welcome email, resize the avatar, notify a webhook, rebuild a search index.

A **background job** is that second kind of work, written down as data and handed to a separate process. The request handler is the **producer**: it saves a small record that says "run \`send-welcome\` for user 42". A **worker** is the consumer: it picks records up, runs them, and records the outcome.

Moving work into a job buys you three things:

- **Latency.** The response no longer waits for a slow email provider.
- **Isolation.** If the email provider is down, signups still succeed. The job retries later.
- **Control.** You decide how many jobs run at once, how often they retry, and what happens when they keep failing.

The price is that the work now happens later, maybe twice, and maybe after the data changed. The rest of this course is about paying that price safely.

### Worked example: deferring an email

\`\`\`js
async function signup(req, { users, queue }) {
  const email = String(req.body.email ?? '').trim().toLowerCase();
  if (!email.includes('@')) return { status: 400 };
  const user = await users.insert({ email });
  await queue.enqueue('send-welcome', { userId: user.id });
  return { status: 201, body: { id: user.id } };
}
\`\`\`

Line by line: normalize and validate the input (the user needs that answer now). Insert the row, because the response must include the new id. Enqueue a job whose **payload is just the id**. The worker will load the user fresh when it runs. Then respond. Sending the email is no longer on the request path.

### Choosing a payload

Put **identifiers** in payloads, not whole records. By the time the job runs, the record may have changed or been deleted, and the worker should see the current state. Small payloads are also cheaper to store, and they keep secrets such as password hashes out of your queue. Payloads must be plain JSON: no functions, \`Date\` objects, or class instances, because the job is serialized and may run in a different process.

### Common mistakes

- Enqueuing **before** the database write succeeds. If the insert fails, a worker still runs a job for a user that never existed.
- Deferring work the caller needs in the response, such as the id or a validation result.
- Stuffing the entire object into the payload, so the worker acts on stale data.
- Putting non-JSON values in a payload and discovering it only when a worker in another process fails to parse it.
`, [
  quiz({
    slug: 'quiz-what-to-defer',
    prompt: 'A signup endpoint does the four things below. Which one is the best candidate to move into a background job?',
    options: [
      'Sending the welcome email through an external provider',
      'Checking that the email address is not already taken',
      'Inserting the user row so the response can include its id',
      'Validating that the email contains an @',
    ],
    answer: 0,
    hints: ['Which step does the user not need to finish before they see a response?'],
    explanation: 'The user needs validation, the uniqueness check, and the new id to get a correct response. The welcome email can arrive a few seconds later, and it depends on a slow external service, so it is the natural job.',
  }),
  flashcard({
    slug: 'card-ids-not-objects',
    front: 'Why should a job payload carry `{ userId: 42 }` instead of the whole user object?',
    back: 'The record may change before the job runs, so the worker should load fresh data by id. Small id-only payloads are also cheaper to store and keep secrets such as password hashes out of the queue.',
    explanation: 'A job is a promise to do something later. Later, the truth lives in the database, not in a snapshot taken at enqueue time.',
  }),
  stepsEx({
    slug: 'worked-defer-email',
    title: 'Moving an email out of the request',
    prompt: 'Goal: take a slow signup handler and move its email into a background job without changing what the client sees.',
    steps: [
      { text: 'The original handler validates, inserts the user, then calls `await mailer.send(...)`. The provider takes about 900 ms, and when it is down the whole signup returns 500.',
        question: 'Which part should move into a job?', options: ['The `mailer.send` call', 'The insert', 'The validation of the form'], answer: 0 },
      { text: 'The email is the only step the client does not need in its response. Replace it with `await queue.enqueue("send-welcome", { userId: user.id })`.',
        question: 'Where must the enqueue go relative to the insert?', options: ['After the insert succeeds', 'Before the insert, to save time', 'It does not matter'], answer: 0 },
      { text: 'Enqueue only after the insert succeeds. Otherwise a failed insert (for example a duplicate email) would still leave a job for a user that does not exist.',
        question: 'What does the worker need in the payload to send the email?', options: ['Only the user id; it loads the user itself', 'The full user row including the password hash', 'The rendered email HTML'], answer: 0 },
      { text: 'The worker loads the user by id, renders the email, and sends it. The response time drops from about 950 ms to about 50 ms, and a provider outage now delays emails instead of breaking signups.' },
    ],
    hints: ['Ask what the client needs to see in the response.'],
    explanation: 'The pattern is always the same: keep work the response depends on, move the rest to a job, enqueue after the data it refers to is safely stored, and pass ids so the worker reads current data.',
  }),
  fnEx({
    slug: 'where-to-run',
    title: 'Inline or job?',
    difficulty: 1,
    prompt:
      'Export `whereToRun(task)`, where `task` is `{ userNeedsResult, expectedMs, callsExternalService }`. Return `"inline"` or `"job"` using these rules, checked in order:\n\n' +
      '1. If the user needs the result in the response, return `"inline"`.\n' +
      '2. If the task calls an external service, return `"job"`.\n' +
      '3. If it is expected to take more than 100 ms, return `"job"`.\n' +
      '4. Otherwise return `"inline"`.',
    fn: 'whereToRun',
    cases: [
      { args: [{ userNeedsResult: true, expectedMs: 900, callsExternalService: true }], expect: 'inline' },
      { args: [{ userNeedsResult: false, expectedMs: 20, callsExternalService: true }], expect: 'job' },
      { args: [{ userNeedsResult: false, expectedMs: 250, callsExternalService: false }], expect: 'job' },
      { args: [{ userNeedsResult: false, expectedMs: 100, callsExternalService: false }], expect: 'inline' },
      { args: [{ userNeedsResult: false, expectedMs: 5, callsExternalService: false }], expect: 'inline' },
    ],
    starter: S('whereToRun(task)'),
    solution: code`
      export function whereToRun(task) {
        if (task.userNeedsResult) return 'inline';
        if (task.callsExternalService) return 'job';
        if (task.expectedMs > 100) return 'job';
        return 'inline';
      }
    `,
    hints: ['Check the rules in the order given and return early.', 'Exactly 100 ms is not "more than 100".'],
    explanation: 'The first rule wins even for slow work: if the response needs the result, deferring it would break the response. External calls go to jobs even when usually fast, because their failures should not fail the request.',
    skills: ['background-jobs'],
  }),
  fnEx({
    slug: 'make-job',
    title: 'Build a job record',
    prompt:
      'Export `makeJob({ id, name, payload, now, delayMs = 0, maxAttempts = 3, priority = 0 })` that returns a new job record:\n\n' +
      '`{ id, name, payload, status, attempts: 0, maxAttempts, priority, createdAt: now, runAt: now + delayMs }`\n\n' +
      '`status` is `"scheduled"` when `delayMs > 0` and `"queued"` otherwise. The time comes in as `now` (milliseconds) so the function stays deterministic.',
    fn: 'makeJob',
    cases: [
      { args: [{ id: 'j1', name: 'send-welcome', payload: { userId: 42 }, now: 1000 }],
        expect: { id: 'j1', name: 'send-welcome', payload: { userId: 42 }, status: 'queued', attempts: 0, maxAttempts: 3, priority: 0, createdAt: 1000, runAt: 1000 } },
      { args: [{ id: 'j2', name: 'resize-avatar', payload: { imageId: 7 }, now: 5000, delayMs: 60000 }],
        expect: { id: 'j2', name: 'resize-avatar', payload: { imageId: 7 }, status: 'scheduled', attempts: 0, maxAttempts: 3, priority: 0, createdAt: 5000, runAt: 65000 } },
      { args: [{ id: 'j3', name: 'charge-card', payload: { orderId: 9 }, now: 0, maxAttempts: 1, priority: 10 }],
        expect: { id: 'j3', name: 'charge-card', payload: { orderId: 9 }, status: 'queued', attempts: 0, maxAttempts: 1, priority: 10, createdAt: 0, runAt: 0 } },
    ],
    starter: S('makeJob({ id, name, payload, now, delayMs = 0, maxAttempts = 3, priority = 0 })'),
    solution: code`
      export function makeJob({ id, name, payload, now, delayMs = 0, maxAttempts = 3, priority = 0 }) {
        return {
          id,
          name,
          payload,
          status: delayMs > 0 ? 'scheduled' : 'queued',
          attempts: 0,
          maxAttempts,
          priority,
          createdAt: now,
          runAt: now + delayMs,
        };
      }
    `,
    hints: ['Destructuring defaults handle the optional fields.', 'Compute `runAt` from `now` and `delayMs`.'],
    explanation: 'A job record holds everything a worker needs to decide whether and how to run it: what to run, with which data, when it becomes eligible, and how many tries it gets. Passing `now` in keeps the function pure, which is how the whole course stays testable.',
    skills: ['background-jobs'],
  }),
  codeEx({
    slug: 'to-job-payload',
    title: 'Make a payload JSON-safe',
    prompt:
      'Jobs are serialized and may run in another process, so payloads must be plain JSON. Export `toJobPayload(value)` that returns a **deep copy** of `value` when it is JSON-safe, and otherwise throws a `TypeError` whose message contains the **path** of the first bad value.\n\n' +
      '- Allowed: `null`, booleans, strings, finite numbers, arrays, and plain objects (prototype is `Object.prototype` or `null`).\n' +
      '- Rejected: `undefined`, functions, symbols, bigints, `NaN`/`Infinity`, and any other object (`Date`, `Map`, class instances).\n' +
      '- Paths start at `payload`, add `.key` for object keys and `[i]` for array indexes, for example `payload.items[1].at`.',
    starter: S('toJobPayload(value)'),
    solution: code`
      function isPlain(v) {
        const proto = Object.getPrototypeOf(v);
        return proto === Object.prototype || proto === null;
      }

      function copy(v, path) {
        if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
        if (typeof v === 'number') {
          if (!Number.isFinite(v)) throw new TypeError(path + ' is not a finite number');
          return v;
        }
        if (Array.isArray(v)) return v.map((item, i) => copy(item, path + '[' + i + ']'));
        if (typeof v === 'object' && isPlain(v)) {
          const out = {};
          for (const [k, item] of Object.entries(v)) out[k] = copy(item, path + '.' + k);
          return out;
        }
        throw new TypeError(path + ' is not JSON-safe (' + (typeof v === 'object' ? v.constructor?.name ?? 'object' : typeof v) + ')');
      }

      export function toJobPayload(value) {
        return copy(value, 'payload');
      }
    `,
    tests: [
      t('plain JSON values are deep-copied', `${has('toJobPayload')}
        const input = { userId: 42, tags: ['a', 'b'], meta: { retry: true, note: null } };
        const out = mod.toJobPayload(input);
        assert.deepStrictEqual(out, input);
        assert.notEqual(out, input, 'return a copy, not the same object');
        assert.notEqual(out.meta, input.meta, 'nested objects must be copied too');
        input.tags.push('c');
        assert.deepStrictEqual(out.tags, ['a', 'b'], 'later changes to the input must not leak into the payload');
        assert.equal(mod.toJobPayload('hi'), 'hi');
        assert.equal(mod.toJobPayload(null), null);`),
      t('rejects non-JSON values with their path', `${has('toJobPayload')}
        assert.throws(() => mod.toJobPayload({ user: { createdAt: new Date(0) } }), (e) => e instanceof TypeError && e.message.includes('payload.user.createdAt'));
        assert.throws(() => mod.toJobPayload({ items: [{ ok: 1 }, { cb: () => 1 }] }), (e) => e instanceof TypeError && e.message.includes('payload.items[1].cb'));
        assert.throws(() => mod.toJobPayload({ n: NaN }), (e) => e instanceof TypeError && e.message.includes('payload.n'));
        assert.throws(() => mod.toJobPayload({ x: undefined }), (e) => e instanceof TypeError && e.message.includes('payload.x'));
        assert.throws(() => mod.toJobPayload({ big: 10n }), TypeError);
        assert.throws(() => mod.toJobPayload(new Map()), TypeError);
        class Order { constructor() { this.id = 1; } }
        assert.throws(() => mod.toJobPayload({ order: new Order() }), (e) => e instanceof TypeError && e.message.includes('payload.order'));`),
      t('null-prototype objects are allowed', `${has('toJobPayload')}
        const bare = Object.create(null); bare.a = 1;
        assert.deepStrictEqual({ ...mod.toJobPayload({ bare }).bare }, { a: 1 });`),
    ],
    hints: ['Write a recursive `copy(value, path)` helper.', 'Check primitives first, then arrays, then plain objects; everything else throws.', '`Object.getPrototypeOf(v) === Object.prototype` detects a plain object.'],
    explanation: '`JSON.stringify` silently drops `undefined` and functions and turns `Date` into a string, so a bad payload would not fail until a worker misread it. Validating at enqueue time with a path in the message turns a mysterious worker bug into a clear error at the line that created the job.',
    skills: ['background-jobs', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-signup-enqueue',
    title: 'Enqueue from a handler',
    prompt: 'Arrange the lines into a signup handler that validates, saves the user, enqueues a welcome email job, and responds `201` without waiting for the email.',
    lines: [
      'async function signup(req, { users, queue }) {',
      "  const email = String(req.body.email ?? '').trim().toLowerCase();",
      "  if (!email.includes('@')) return { status: 400 };",
      '  const user = await users.insert({ email });',
      "  await queue.enqueue('send-welcome', { userId: user.id });",
      '  return { status: 201, body: { id: user.id } };',
      '}',
    ],
    distractors: ["  await mailer.send(email, 'Welcome!');"],
    hints: ['The job needs the new user id, so the insert must come first.', 'The point of the job is that the handler never talks to the mailer.'],
    explanation: 'Validation runs first so bad input never touches the database. The insert produces the id the job needs, the enqueue follows it, and the handler responds. Calling the mailer directly (the distractor) is exactly the slow, fragile work the job replaces.',
    skills: ['background-jobs'],
  }),
  spotEx({
    slug: 'spot-enqueue-before-insert',
    title: 'Emails for users who do not exist',
    prompt: 'When someone signs up with an email that is already taken, `users.insert` throws a unique-constraint error and the client gets a 500. Yet a few seconds later the worker logs `send-welcome: user 318 not found`. Click the two lines that must change.',
    code: code`
      async function signup(req, { users, queue }) {
        const email = req.body.email.toLowerCase();
        const id = await users.nextId();
        await queue.enqueue('send-welcome', { userId: id });
        await users.insert({ id, email });
        return { status: 201, body: { id } };
      }`,
    bugLines: [4, 5],
    hints: ['What has already happened by the time the insert throws?', 'Two lines need to trade places.'],
    explanation: 'The job is enqueued on line 4 before the insert on line 5 has succeeded, so a failed insert leaves an orphan job behind. Swapping the two lines means a job exists only for users that were actually saved.',
    skills: ['debugging', 'background-jobs'],
  }),
  codeEx({
    slug: 'deduping-queue',
    title: 'Skip duplicate enqueues',
    prompt:
      'Producers retry too: a handler that times out may enqueue the same job twice. Export `createDedupingQueue()` returning `{ enqueue(job), take(), size() }`. Jobs have a deterministic `id` (such as `"ev-1:send-receipt"`).\n\n' +
      '- `enqueue(job)`: if a job with the same `id` is already waiting, ignore it and return `false`; otherwise add it to the back and return `true`.\n' +
      '- `take()`: remove and return the oldest waiting job, or `null`. Once taken, the same id may be enqueued again (a later, legitimate run).\n' +
      '- `size()`: the number of waiting jobs.',
    starter: S('createDedupingQueue()'),
    solution: code`
      export function createDedupingQueue() {
        const waiting = new Map();
        return {
          enqueue(job) {
            if (waiting.has(job.id)) return false;
            waiting.set(job.id, job);
            return true;
          },
          take() {
            const first = waiting.entries().next();
            if (first.done) return null;
            waiting.delete(first.value[0]);
            return first.value[1];
          },
          size() {
            return waiting.size;
          },
        };
      }
    `,
    tests: [
      t('duplicates of a waiting job are ignored', `${has('createDedupingQueue')}
        const q = mod.createDedupingQueue();
        assert.equal(q.enqueue({ id: 'ev-1:send-receipt', n: 1 }), true);
        assert.equal(q.enqueue({ id: 'ev-1:update-stats', n: 2 }), true);
        assert.equal(q.enqueue({ id: 'ev-1:send-receipt', n: 3 }), false);
        assert.equal(q.size(), 2);
        assert.deepStrictEqual(q.take(), { id: 'ev-1:send-receipt', n: 1 }, 'the first copy is kept');
        assert.deepStrictEqual(q.take(), { id: 'ev-1:update-stats', n: 2 });
        assert.equal(q.take(), null); assert.equal(q.size(), 0);`),
      t('a taken id can be enqueued again, at the back', `${has('createDedupingQueue')}
        const q = mod.createDedupingQueue();
        q.enqueue({ id: 'a' }); q.enqueue({ id: 'b' });
        assert.equal(q.take().id, 'a');
        assert.equal(q.enqueue({ id: 'a' }), true);
        assert.deepStrictEqual([q.take().id, q.take().id, q.take()], ['b', 'a', null]);`),
      t('size counts waiting jobs only; an empty queue gives null', `${has('createDedupingQueue')} const q = mod.createDedupingQueue(); assert.equal(q.take(), null); assert.equal(q.size(), 0); assert.equal(q.enqueue({ id: 'k' }), true); assert.equal(q.enqueue({ id: 'k' }), false); assert.equal(q.enqueue({ id: 'k' }), false); assert.equal(q.size(), 1); assert.deepStrictEqual(q.take(), { id: 'k' }); assert.equal(q.size(), 0); assert.equal(q.take(), null); assert.equal(q.enqueue({ id: 'k' }), true); assert.equal(q.size(), 1);`),
    ],
    hints: ['A `Map` keyed by id gives both a fast duplicate check and insertion order.', '`map.entries().next()` returns the oldest entry.'],
    explanation: 'Deterministic job ids turn producer retries into harmless no-ops. Deduplicating only while a job waits is a deliberate choice: once it has run, the same id may describe a new legitimate run, and handler idempotency covers anything that slips through.',
    skills: ['background-jobs', 'idempotency'],
  }),
  codeEx({
    slug: 'signup-handler',
    title: 'A signup handler that enqueues',
    prompt:
      'Export `createSignupHandler({ users, queue })` returning `async (req) => response`. The fakes provide `users.findByEmail(email)` (a user or `null`), `users.insert({ email })` (returns `{ id, email }`), and `queue.enqueue(name, payload)`.\n\n' +
      '- Normalize `req.body.email` (trim, lowercase). If it is missing or has no `@`, return `{ status: 400, body: { error: "invalid email" } }`.\n' +
      '- If a user with that email exists, return `{ status: 409, body: { error: "email taken" } }` and enqueue nothing.\n' +
      '- Otherwise insert the user, then enqueue `"send-welcome"` with payload `{ userId }` only, and return `{ status: 201, body: { id } }`.',
    starter: S('createSignupHandler({ users, queue })'),
    solution: code`
      export function createSignupHandler({ users, queue }) {
        return async (req) => {
          const email = String(req.body?.email ?? '').trim().toLowerCase();
          if (!email.includes('@')) return { status: 400, body: { error: 'invalid email' } };
          if (await users.findByEmail(email)) return { status: 409, body: { error: 'email taken' } };
          const user = await users.insert({ email });
          await queue.enqueue('send-welcome', { userId: user.id });
          return { status: 201, body: { id: user.id } };
        };
      }
    `,
    tests: [
      t('creates the user and enqueues an id-only job', `${has('createSignupHandler')}
        const rows = []; const jobs = [];
        const users = { findByEmail: async (e) => rows.find((r) => r.email === e) ?? null, insert: async (u) => { const row = { id: rows.length + 1, ...u }; rows.push(row); jobs.push('insert'); return row; } };
        const queue = { enqueue: async (name, payload) => { jobs.push({ name, payload }); } };
        const handle = mod.createSignupHandler({ users, queue });
        const res = await handle({ body: { email: '  Ada@Example.COM ' } });
        assert.deepStrictEqual(res, { status: 201, body: { id: 1 } });
        assert.deepStrictEqual(rows, [{ id: 1, email: 'ada@example.com' }]);
        assert.deepStrictEqual(jobs, ['insert', { name: 'send-welcome', payload: { userId: 1 } }], 'insert first, then an id-only payload');`),
      t('duplicates and bad input enqueue nothing', `${has('createSignupHandler')}
        const rows = [{ id: 1, email: 'ada@example.com' }]; const jobs = [];
        const users = { findByEmail: async (e) => rows.find((r) => r.email === e) ?? null, insert: async () => { throw new Error('should not insert'); } };
        const queue = { enqueue: async (name, payload) => { jobs.push({ name, payload }); } };
        const handle = mod.createSignupHandler({ users, queue });
        assert.deepStrictEqual(await handle({ body: { email: 'ADA@example.com' } }), { status: 409, body: { error: 'email taken' } });
        assert.deepStrictEqual(await handle({ body: { email: 'no-at-sign' } }), { status: 400, body: { error: 'invalid email' } });
        assert.deepStrictEqual(await handle({ body: {} }), { status: 400, body: { error: 'invalid email' } });
        assert.deepStrictEqual(jobs, []);`),
      t('a failed insert leaves no job', `${has('createSignupHandler')}
        const jobs = [];
        const users = { findByEmail: async () => null, insert: async () => { throw new Error('UNIQUE constraint failed'); } };
        const queue = { enqueue: async (name, payload) => { jobs.push({ name, payload }); } };
        const handle = mod.createSignupHandler({ users, queue });
        await assert.rejects(handle({ body: { email: 'grace@example.com' } }), /UNIQUE/);
        assert.deepStrictEqual(jobs, []);`),
    ],
    hints: ['Use optional chaining and `?? ""` so a missing body does not crash.', 'Await the insert before you enqueue, and let its error propagate.'],
    explanation: 'The handler does only what the response depends on and leaves the email to a worker. Ordering the enqueue after the insert, and letting an insert failure propagate, guarantees there is never a job for a user who was not saved.',
    skills: ['background-jobs', 'crud-validation'],
  }),
  codeEx({
    slug: 'job-registry',
    title: 'Challenge: a typed job registry',
    difficulty: 3,
    prompt:
      'Real job systems keep a registry of job types so that a typo or a bad payload fails at enqueue time, not hours later in a worker. Export `createJobRegistry({ now })`, where `now()` returns the current time in ms. Return an object with:\n\n' +
      '- `define(name, { validate, maxAttempts = 3, queue = "default" })`: register a job type. `validate(payload)` returns an array of error strings (empty when valid). Defining the same name twice throws an `Error` mentioning `already defined`.\n' +
      '- `enqueue(name, payload, { delayMs = 0 } = {})`: throw an `Error` mentioning `unknown job` for an undefined name. Run `validate`; if it returns errors, throw a `TypeError` with message `invalid payload for <name>: <errors joined by "; ">`. Otherwise store and return a job `{ id, name, queue, payload, attempts: 0, maxAttempts, runAt, status }` where `id` is `<name>-<n>` (n counts all enqueues from 1), `runAt = now() + delayMs`, `status` is `"scheduled"` if `delayMs > 0` else `"queued"`, and `payload` is a deep copy (later changes to the caller\'s object must not affect the job).\n' +
      '- `jobs(queue?)`: the stored jobs in enqueue order, optionally only those for one queue.',
    starter: S('createJobRegistry({ now })'),
    solution: code`
      export function createJobRegistry({ now }) {
        const types = new Map();
        const stored = [];
        let n = 0;
        return {
          define(name, { validate = () => [], maxAttempts = 3, queue = 'default' } = {}) {
            if (types.has(name)) throw new Error('job ' + name + ' already defined');
            types.set(name, { validate, maxAttempts, queue });
          },
          enqueue(name, payload, { delayMs = 0 } = {}) {
            const type = types.get(name);
            if (!type) throw new Error('unknown job: ' + name);
            const errors = type.validate(payload);
            if (errors.length) throw new TypeError('invalid payload for ' + name + ': ' + errors.join('; '));
            n += 1;
            const job = {
              id: name + '-' + n,
              name,
              queue: type.queue,
              payload: JSON.parse(JSON.stringify(payload)),
              attempts: 0,
              maxAttempts: type.maxAttempts,
              runAt: now() + delayMs,
              status: delayMs > 0 ? 'scheduled' : 'queued',
            };
            stored.push(job);
            return job;
          },
          jobs(queue) {
            return stored.filter((j) => queue === undefined || j.queue === queue);
          },
        };
      }
    `,
    tests: [
      t('define and enqueue with defaults and ids', `${has('createJobRegistry')}
        let time = 1000;
        const reg = mod.createJobRegistry({ now: () => time });
        reg.define('send-welcome', { validate: (p) => (Number.isInteger(p.userId) ? [] : ['userId must be an integer']) });
        reg.define('charge-card', { validate: () => [], maxAttempts: 1, queue: 'payments' });
        const a = reg.enqueue('send-welcome', { userId: 7 });
        assert.deepStrictEqual(a, { id: 'send-welcome-1', name: 'send-welcome', queue: 'default', payload: { userId: 7 }, attempts: 0, maxAttempts: 3, runAt: 1000, status: 'queued' });
        time = 2000;
        const b = reg.enqueue('charge-card', { orderId: 3 }, { delayMs: 500 });
        assert.deepStrictEqual(b, { id: 'charge-card-2', name: 'charge-card', queue: 'payments', payload: { orderId: 3 }, attempts: 0, maxAttempts: 1, runAt: 2500, status: 'scheduled' });
        assert.deepStrictEqual(reg.jobs().map((j) => j.id), ['send-welcome-1', 'charge-card-2']);
        assert.deepStrictEqual(reg.jobs('payments').map((j) => j.id), ['charge-card-2']);
        assert.deepStrictEqual(reg.jobs('nope'), []);`),
      t('unknown names, duplicates, and invalid payloads fail loudly', `${has('createJobRegistry')}
        const reg = mod.createJobRegistry({ now: () => 0 });
        reg.define('resize', { validate: (p) => [...(p.imageId ? [] : ['imageId required']), ...(p.width > 0 ? [] : ['width must be positive'])] });
        assert.throws(() => reg.define('resize', { validate: () => [] }), /already defined/);
        assert.throws(() => reg.enqueue('resise', {}), /unknown job/);
        assert.throws(() => reg.enqueue('resize', { width: 0 }), (e) => e instanceof TypeError && e.message === 'invalid payload for resize: imageId required; width must be positive');
        assert.deepStrictEqual(reg.jobs(), [], 'failed enqueues store nothing');
        reg.enqueue('resize', { imageId: 1, width: 64 });
        assert.equal(reg.jobs()[0].id, 'resize-1', 'the counter only advances on success');`),
      t('payloads are copied at enqueue time', `${has('createJobRegistry')}
        const reg = mod.createJobRegistry({ now: () => 0 });
        reg.define('notify', { validate: () => [] });
        const payload = { userIds: [1, 2] };
        reg.enqueue('notify', payload);
        payload.userIds.push(3);
        assert.deepStrictEqual(reg.jobs()[0].payload, { userIds: [1, 2] });`),
    ],
    hints: ['Keep a `Map` from name to its definition and an array of stored jobs.', 'Validate before you advance the id counter.', '`JSON.parse(JSON.stringify(payload))` or `structuredClone` makes the copy.'],
    explanation: 'A registry turns two late, silent failures (a typo in a job name, a malformed payload) into immediate errors at the producer. It also centralizes per-type policy such as `maxAttempts` and the target queue, so producers cannot forget it.',
    skills: ['background-jobs', 'closures'],
  }),
  fnEx({
    slug: 'jobs-for-event',
    title: 'Turn a domain event into jobs',
    reviewOf: ref(M, 'request-vs-job', 'job-registry'),
    prompt:
      'Export `jobsForEvent(event, subscriptions)`. `event` is `{ id, type, data }`. Each subscription is `{ on, job, pick }`: `on` is an exact event type (`"order.placed"`) or a prefix wildcard (`"order.*"` matches any type starting with `"order."`), `job` is a job name, and `pick` lists the `data` fields to copy into the payload.\n\n' +
      'Return one job per matching subscription, in subscription order: `{ id: "<event.id>:<job>", name: job, payload }`. If any picked field is missing from `data`, skip that subscription. The deterministic id means enqueuing the same event twice can be deduplicated.',
    fn: 'jobsForEvent',
    cases: [
      { args: [{ id: 'ev-1', type: 'order.placed', data: { orderId: 5, userId: 9, total: 1200 } }, [
        { on: 'order.placed', job: 'send-receipt', pick: ['orderId', 'userId'] },
        { on: 'order.*', job: 'update-stats', pick: ['total'] },
        { on: 'user.created', job: 'send-welcome', pick: ['userId'] },
      ]], expect: [
        { id: 'ev-1:send-receipt', name: 'send-receipt', payload: { orderId: 5, userId: 9 } },
        { id: 'ev-1:update-stats', name: 'update-stats', payload: { total: 1200 } },
      ] },
      { args: [{ id: 'ev-2', type: 'order.refunded', data: { orderId: 5 } }, [
        { on: 'order.placed', job: 'send-receipt', pick: ['orderId'] },
        { on: 'order.*', job: 'update-stats', pick: ['total'] },
        { on: 'order.*', job: 'audit', pick: ['orderId'] },
      ]], expect: [{ id: 'ev-2:audit', name: 'audit', payload: { orderId: 5 } }] },
      { args: [{ id: 'ev-3', type: 'orders.archived', data: { orderId: 1 } }, [
        { on: 'order.*', job: 'audit', pick: ['orderId'] },
      ]], expect: [] },
      { args: [{ id: 'ev-4', type: 'user.created', data: { userId: 0 } }, [
        { on: 'user.created', job: 'send-welcome', pick: ['userId'] },
      ]], expect: [{ id: 'ev-4:send-welcome', name: 'send-welcome', payload: { userId: 0 } }] },
    ],
    starter: S('jobsForEvent(event, subscriptions)'),
    solution: code`
      function matches(on, type) {
        if (on.endsWith('.*')) return type.startsWith(on.slice(0, -1));
        return on === type;
      }

      export function jobsForEvent(event, subscriptions) {
        const jobs = [];
        for (const sub of subscriptions) {
          if (!matches(sub.on, event.type)) continue;
          if (!sub.pick.every((f) => Object.hasOwn(event.data, f))) continue;
          const payload = {};
          for (const f of sub.pick) payload[f] = event.data[f];
          jobs.push({ id: event.id + ':' + sub.job, name: sub.job, payload });
        }
        return jobs;
      }
    `,
    hints: ['For `"order.*"`, keep the dot: test `type.startsWith("order.")`.', 'A field whose value is `0` is present. Check with `Object.hasOwn`, not truthiness.'],
    explanation: 'Mapping events to jobs keeps producers ignorant of every downstream task. Keeping the dot in the wildcard prefix stops `"order.*"` from matching `"orders.archived"`, and checking presence with `hasOwn` keeps a legitimate `0` id. The `eventId:job` id makes every enqueue retry-safe.',
    skills: ['background-jobs', 'idempotency'],
  }),
]);

// ---------- Lesson 2: job lifecycle ----------

const TRANSITIONS_MD = `
| from | allowed next states |
|---|---|
| \`scheduled\` | \`queued\`, \`cancelled\` |
| \`queued\` | \`active\`, \`cancelled\` |
| \`active\` | \`completed\`, \`queued\`, \`scheduled\`, \`dead\` |
| \`dead\` | \`queued\` (a manual redrive) |
| \`completed\`, \`cancelled\` | none (terminal) |
`;

const APPLY_EVENT = code`
  function applyEvent(job, event, now) {
    const bad = () => { throw new Error('cannot ' + event.type + ' a ' + job.status + ' job'); };
    switch (event.type) {
      case 'start':
        if (job.status !== 'queued') bad();
        return { ...job, status: 'active', attempts: job.attempts + 1, startedAt: now };
      case 'succeed':
        if (job.status !== 'active') bad();
        return { ...job, status: 'completed', finishedAt: now, result: event.result };
      case 'fail': {
        if (job.status !== 'active') bad();
        const failed = { ...job, lastError: event.error };
        if (job.attempts >= job.maxAttempts) return { ...failed, status: 'dead', finishedAt: now };
        return { ...failed, status: event.retryAt > now ? 'scheduled' : 'queued', runAt: event.retryAt };
      }
      case 'cancel':
        if (job.status !== 'queued' && job.status !== 'scheduled') bad();
        return { ...job, status: 'cancelled', finishedAt: now };
      default:
        bad();
    }
  }
`;

const lifecycle = lesson('job-lifecycle', 'Job records and the state machine', `
## A job is a small state machine

Once a job is written down, it moves through a handful of states. Making those states explicit, and refusing illegal moves, is what lets a job system survive crashes and retries without losing or duplicating work.

The states used throughout this course:

- **scheduled**: waiting for its \`runAt\` time (a delayed job or a retry with backoff).
- **queued**: eligible to run now.
- **active**: a worker has claimed it and is running it. \`attempts\` goes up by one here.
- **completed**: finished successfully. Terminal.
- **dead**: failed and has no attempts left. It waits for a human to inspect it or redrive it.
- **cancelled**: withdrawn before it ran. Terminal.

${TRANSITIONS_MD}

Why keep an **active** state instead of deleting the job when a worker picks it up? Because workers crash. If the job vanished on pickup, a crash mid-run would lose it forever. While it is \`active\`, a supervisor can notice that it has been running too long and put it back.

Why count attempts on **start** and not on failure? Because a worker that crashes never reports a failure. If you only counted failures, a job that kills its worker every time would be retried forever.

### Worked example: one attempt that fails

\`\`\`js
let job = { id: 'j1', status: 'queued', attempts: 0, maxAttempts: 2, runAt: 0 };
job = applyEvent(job, { type: 'start' }, 1000);
// { status: 'active', attempts: 1, startedAt: 1000 }
job = applyEvent(job, { type: 'fail', error: 'timeout', retryAt: 31000 }, 1500);
// attempts 1 < maxAttempts 2, retryAt is in the future -> { status: 'scheduled', runAt: 31000 }
\`\`\`

Each event returns a **new** object rather than mutating the old one. Pure transitions are easy to test, easy to log, and easy to replay from a history of events.

### Common mistakes

- Allowing any status to jump anywhere, so a completed job can be "started" again by a confused worker.
- Incrementing \`attempts\` when a job succeeds or fails instead of when it starts.
- Mutating the job in place, which makes history and logging lie about what the job looked like before.
- Treating \`dead\` as \`completed\`. Dead jobs need attention; completed ones do not.
`, [
  outputEx({
    slug: 'output-status-trace',
    code: code`
      const next = {
        queued: { start: 'active', cancel: 'cancelled' },
        active: { succeed: 'completed', fail: 'queued' },
      };
      let status = 'queued';
      for (const event of ['start', 'fail', 'start', 'succeed', 'start']) {
        const to = next[status]?.[event];
        console.log(event, to ? status + '->' + to : 'rejected');
        if (to) status = to;
      }
    `,
    hints: ['Track `status` after every accepted event.', '`completed` has no entry in the table.'],
    explanation: 'The table only allows listed moves. After `start, fail, start, succeed` the job is `completed`, and `next.completed` is `undefined`, so the final `start` is rejected instead of running a finished job again.',
  }),
  flashcard({
    slug: 'card-why-active',
    front: 'Why does a job stay in an `active` state while it runs instead of being deleted when a worker picks it up?',
    back: 'So a crash does not lose it. A supervisor can find `active` jobs that have run too long (their worker died) and put them back in the queue.',
    explanation: 'Removing a job on pickup gives at-most-once delivery: fast, but a crash loses work. Keeping it active until acknowledged gives at-least-once delivery.',
  }),
  matchEx({
    slug: 'match-states',
    title: 'Job states',
    prompt: 'Match each job state with what it means.',
    pairs: [
      ['`scheduled`', 'Waiting until its runAt time arrives'],
      ['`queued`', 'Eligible to run right now'],
      ['`active`', 'Claimed by a worker that is running it'],
      ['`completed`', 'Finished successfully, nothing left to do'],
      ['`dead`', 'Out of attempts and waiting for a human'],
      ['`cancelled`', 'Withdrawn before it ever ran'],
    ],
    explanation: 'Each state answers one operational question: can it run yet, is someone running it, did it work, and does anyone need to look at it.',
  }),
  fnEx({
    slug: 'can-transition',
    title: 'Allowed transitions',
    difficulty: 1,
    prompt: `Export \`canTransition(from, to)\` that returns \`true\` only for the moves in this table (and \`false\` for anything else, including unknown states):\n${TRANSITIONS_MD}`,
    fn: 'canTransition',
    cases: [
      { args: ['queued', 'active'], expect: true },
      { args: ['scheduled', 'queued'], expect: true },
      { args: ['active', 'dead'], expect: true },
      { args: ['dead', 'queued'], expect: true },
      { args: ['completed', 'active'], expect: false },
      { args: ['queued', 'completed'], expect: false },
      { args: ['cancelled', 'queued'], expect: false },
      { args: ['paused', 'queued'], expect: false },
    ],
    starter: S('canTransition(from, to)'),
    solution: code`
      const NEXT = {
        scheduled: ['queued', 'cancelled'],
        queued: ['active', 'cancelled'],
        active: ['completed', 'queued', 'scheduled', 'dead'],
        dead: ['queued'],
        completed: [],
        cancelled: [],
      };

      export function canTransition(from, to) {
        return (NEXT[from] ?? []).includes(to);
      }
    `,
    hints: ['Store the table as an object from state to an array of next states.', 'Unknown states should fall back to an empty list.'],
    explanation: 'Encoding the state machine as data keeps the rules in one place. `queued -> completed` is rejected because a job must be started (and its attempt counted) before it can finish.',
    skills: ['background-jobs'],
  }),
  codeEx({
    slug: 'apply-event',
    title: 'A job transition function',
    prompt:
      'Export `applyEvent(job, event, now)` that returns a **new** job (never mutate the input):\n\n' +
      '- `{ type: "start" }`: only from `queued`. Status `active`, `attempts + 1`, `startedAt: now`.\n' +
      '- `{ type: "succeed", result }`: only from `active`. Status `completed`, `finishedAt: now`, `result`.\n' +
      '- `{ type: "fail", error, retryAt }`: only from `active`. Set `lastError: error`. If `attempts >= maxAttempts`, status `dead` with `finishedAt: now`. Otherwise set `runAt: retryAt` and status `scheduled` when `retryAt > now`, else `queued`.\n' +
      '- `{ type: "cancel" }`: only from `queued` or `scheduled`. Status `cancelled`, `finishedAt: now`.\n\n' +
      'Any other combination throws an `Error` with message `cannot <type> a <status> job`.',
    starter: S('applyEvent(job, event, now)'),
    solution: `export ${APPLY_EVENT}\n`,
    tests: [
      t('start, then succeed', `${has('applyEvent')}
        const job = { id: 'j1', status: 'queued', attempts: 0, maxAttempts: 3, runAt: 0 };
        const active = mod.applyEvent(job, { type: 'start' }, 100);
        assert.deepStrictEqual(active, { id: 'j1', status: 'active', attempts: 1, maxAttempts: 3, runAt: 0, startedAt: 100 });
        assert.equal(job.status, 'queued', 'do not mutate the input');
        const done = mod.applyEvent(active, { type: 'succeed', result: { sent: true } }, 250);
        assert.equal(done.status, 'completed'); assert.equal(done.finishedAt, 250); assert.deepStrictEqual(done.result, { sent: true });`),
      t('fail retries, then dies when out of attempts', `${has('applyEvent')}
        let job = { id: 'j2', status: 'queued', attempts: 0, maxAttempts: 2, runAt: 0 };
        job = mod.applyEvent(job, { type: 'start' }, 1000);
        job = mod.applyEvent(job, { type: 'fail', error: 'timeout', retryAt: 31000 }, 1500);
        assert.equal(job.status, 'scheduled'); assert.equal(job.runAt, 31000); assert.equal(job.lastError, 'timeout');
        job = { ...job, status: 'queued' };
        job = mod.applyEvent(job, { type: 'start' }, 31000);
        assert.equal(job.attempts, 2);
        const immediate = mod.applyEvent({ ...job, maxAttempts: 5 }, { type: 'fail', error: 'x', retryAt: 31000 }, 31000);
        assert.equal(immediate.status, 'queued', 'retryAt not in the future means queued');
        job = mod.applyEvent(job, { type: 'fail', error: 'boom', retryAt: 99000 }, 32000);
        assert.equal(job.status, 'dead'); assert.equal(job.finishedAt, 32000); assert.equal(job.lastError, 'boom');`),
      t('cancel and illegal moves', `${has('applyEvent')}
        const sched = { id: 'j3', status: 'scheduled', attempts: 0, maxAttempts: 3, runAt: 9000 };
        assert.equal(mod.applyEvent(sched, { type: 'cancel' }, 10).status, 'cancelled');
        assert.throws(() => mod.applyEvent(sched, { type: 'start' }, 10), { message: 'cannot start a scheduled job' });
        const done = { id: 'j4', status: 'completed', attempts: 1, maxAttempts: 3, runAt: 0 };
        assert.throws(() => mod.applyEvent(done, { type: 'start' }, 10), { message: 'cannot start a completed job' });
        assert.throws(() => mod.applyEvent(done, { type: 'fail', error: 'x', retryAt: 0 }, 10), { message: 'cannot fail a completed job' });
        assert.throws(() => mod.applyEvent({ ...done, status: 'active' }, { type: 'cancel' }, 10), { message: 'cannot cancel a active job' });`),
    ],
    hints: ['A `switch (event.type)` with a guard at the top of each case keeps this readable.', 'Spread the job (`{ ...job, ... }`) to build each new version.'],
    explanation: 'Every legal move is spelled out and everything else throws, so a confused worker cannot finish a job twice or resurrect a cancelled one. Counting the attempt on `start` means even a crash that never reports a failure uses up an attempt.',
    skills: ['background-jobs', 'reducers'],
  }),
  stepsEx({
    slug: 'worked-trace-attempts',
    title: 'Tracing attempts to the dead state',
    prompt: 'Follow a job with `maxAttempts: 3` through repeated failures. Predict each next state.',
    steps: [
      { text: 'The job starts `queued` with `attempts: 0`. A worker sends `start` at t=0.',
        question: 'What are the status and attempts after `start`?', options: ['active, attempts 1', 'active, attempts 0', 'queued, attempts 1'], answer: 0 },
      { text: 'Status is `active` and `attempts` is 1, because attempts are counted on start. The handler throws, and the worker sends `fail` with `retryAt: 30000` at t=200.',
        question: 'What is the status after this fail?', options: ['scheduled, runAt 30000', 'dead', 'queued, runAt 0 right away'], answer: 0 },
      { text: 'One attempt used, two remain, and the retry time is in the future, so the job is `scheduled` until t=30000. It is promoted to `queued`, started (attempts 2), and fails again; then started a third time (attempts 3) and fails again.',
        question: 'With attempts 3 and maxAttempts 3, what does the third `fail` produce?', options: ['dead', 'scheduled for another retry', 'completed'], answer: 0 },
      { text: '`attempts >= maxAttempts`, so the job becomes `dead` and keeps its `lastError`. It stays there until someone fixes the cause and redrives it (`dead -> queued`), which is the only way out.' },
    ],
    hints: ['Attempts go up on start, not on fail.'],
    explanation: 'Following the counter by hand shows why "3 attempts" means 3 runs in total (1 try plus 2 retries) and why the dead state needs a manual exit.',
  }),
  fnEx({
    slug: 'is-runnable',
    title: 'Can this job run now?',
    difficulty: 1,
    prompt: 'Export `isRunnable(job, now)`. A job is runnable when its status is `queued`, or it is `scheduled` and `runAt <= now`, **and** it has not expired: `job.expiresAt` is missing (`undefined` or `null`) or `now < job.expiresAt`.',
    fn: 'isRunnable',
    cases: [
      { args: [{ status: 'queued', runAt: 0 }, 10], expect: true },
      { args: [{ status: 'scheduled', runAt: 500 }, 499], expect: false },
      { args: [{ status: 'scheduled', runAt: 500 }, 500], expect: true },
      { args: [{ status: 'active', runAt: 0 }, 10], expect: false },
      { args: [{ status: 'queued', runAt: 0, expiresAt: 100 }, 100], expect: false },
      { args: [{ status: 'queued', runAt: 0, expiresAt: null }, 100], expect: true },
      { args: [{ status: 'completed', runAt: 0 }, 10], expect: false },
    ],
    starter: S('isRunnable(job, now)'),
    solution: code`
      export function isRunnable(job, now) {
        const ready = job.status === 'queued' || (job.status === 'scheduled' && job.runAt <= now);
        const fresh = job.expiresAt == null || now < job.expiresAt;
        return ready && fresh;
      }
    `,
    hints: ['Split it into two booleans: ready and not expired.', '`x == null` is true for both `null` and `undefined`.'],
    explanation: 'Expiry protects against stale work: a "your code is 123456" SMS that sat in a backlog for an hour is worse than useless. The `<=` lets a job run at exactly its scheduled millisecond.',
    skills: ['background-jobs'],
  }),
  parsonsEx({
    slug: 'parsons-start-job',
    title: 'Start a job safely',
    prompt: 'Arrange the lines into `startJob(job, now)`, which refuses to start anything that is not queued and otherwise returns a new active job with the attempt counted.',
    lines: [
      'function startJob(job, now) {',
      "  if (job.status !== 'queued') {",
      "    throw new Error('cannot start a ' + job.status + ' job');",
      '  }',
      "  return { ...job, status: 'active', attempts: job.attempts + 1, startedAt: now };",
      '}',
    ],
    distractors: ["  job.status = 'active';"],
    hints: ['Guard first, then build the new object.', 'The function must not change the job it was given.'],
    explanation: 'The guard rejects illegal starts before anything happens. The spread returns a new object with the attempt counted. The distractor mutates the input, which breaks history and any caller still holding the old object.',
    skills: ['background-jobs', 'immutability'],
  }),
  spotEx({
    slug: 'spot-attempts-on-success',
    title: 'Retried forever',
    prompt: 'A job that crashes the worker process (out of memory) is picked up again and again. Its `attempts` stays at 0 forever, so it never reaches `dead`. Click the buggy lines.',
    code: code`
      function applyEvent(job, event, now) {
        switch (event.type) {
          case 'start':
            return { ...job, status: 'active', startedAt: now };
          case 'succeed':
            return { ...job, status: 'completed', attempts: job.attempts + 1 };
          case 'fail':
            if (job.attempts >= job.maxAttempts) return { ...job, status: 'dead' };
            return { ...job, status: 'queued', runAt: event.retryAt };
        }
      }`,
    bugLines: [4, 6],
    hints: ['A crashing worker never sends `succeed` or `fail`. Which event always happens?', 'The counter is incremented in the wrong case.'],
    explanation: 'Line 6 counts the attempt on success, and line 4 never counts it at all. A crash skips both `succeed` and `fail`, so the counter never moves. Counting on `start` (line 4) and removing it from line 6 makes every run, including crashed ones, use up an attempt.',
    skills: ['debugging', 'background-jobs'],
  }),
  fnEx({
    slug: 'queue-stats',
    title: 'Count jobs by state',
    prompt:
      'Export `queueStats(jobs, now)` returning `{ scheduled, queued, active, completed, dead, cancelled, oldestQueuedMs }`. The first six are counts by status (0 when none). `oldestQueuedMs` is how long the oldest **queued** job has been eligible: `now - runAt` for the queued job with the smallest `runAt`, or `0` when nothing is queued.',
    fn: 'queueStats',
    cases: [
      { args: [[
        { status: 'queued', runAt: 1000 }, { status: 'queued', runAt: 400 }, { status: 'active', runAt: 100 },
        { status: 'dead', runAt: 0 }, { status: 'scheduled', runAt: 9000 }, { status: 'completed', runAt: 50 },
      ], 2000], expect: { scheduled: 1, queued: 2, active: 1, completed: 1, dead: 1, cancelled: 0, oldestQueuedMs: 1600 } },
      { args: [[], 500], expect: { scheduled: 0, queued: 0, active: 0, completed: 0, dead: 0, cancelled: 0, oldestQueuedMs: 0 } },
      { args: [[{ status: 'cancelled', runAt: 0 }, { status: 'active', runAt: 10 }], 99], expect: { scheduled: 0, queued: 0, active: 1, completed: 0, dead: 0, cancelled: 1, oldestQueuedMs: 0 } },
    ],
    starter: S('queueStats(jobs, now)'),
    solution: code`
      export function queueStats(jobs, now) {
        const stats = { scheduled: 0, queued: 0, active: 0, completed: 0, dead: 0, cancelled: 0, oldestQueuedMs: 0 };
        let oldest = Infinity;
        for (const job of jobs) {
          stats[job.status] += 1;
          if (job.status === 'queued') oldest = Math.min(oldest, job.runAt);
        }
        if (oldest !== Infinity) stats.oldestQueuedMs = now - oldest;
        return stats;
      }
    `,
    hints: ['Start every count at 0 so missing statuses still appear.', 'Track the smallest `runAt` among queued jobs only.'],
    explanation: 'Counts tell you where work is piling up, and the age of the oldest queued job tells you how late work is running. Age is often the better alarm: 10,000 queued jobs that are 2 seconds old is fine, while 5 jobs that are 2 hours old is not.',
    skills: ['background-jobs', 'observability'],
  }),
  fnEx({
    slug: 'expire-stale',
    title: 'Expire stale jobs',
    difficulty: 1,
    prompt: 'Export `expireStale(jobs, now)` returning `{ jobs, expired }`. Every `queued` or `scheduled` job whose `expiresAt` is set and `<= now` becomes `{ ...job, status: "cancelled", cancelReason: "expired" }`; all other jobs are unchanged. `expired` lists the ids that changed, in order.',
    fn: 'expireStale',
    cases: [
      { args: [[{ id: 'otp-1', status: 'queued', expiresAt: 300 }, { id: 'otp-2', status: 'queued', expiresAt: 900 }, { id: 'rep', status: 'scheduled' }], 300],
        expect: { jobs: [{ id: 'otp-1', status: 'cancelled', expiresAt: 300, cancelReason: 'expired' }, { id: 'otp-2', status: 'queued', expiresAt: 900 }, { id: 'rep', status: 'scheduled' }], expired: ['otp-1'] } },
      { args: [[{ id: 'a', status: 'active', expiresAt: 10 }, { id: 'b', status: 'scheduled', expiresAt: 10 }, { id: 'c', status: 'queued', expiresAt: null }], 50],
        expect: { jobs: [{ id: 'a', status: 'active', expiresAt: 10 }, { id: 'b', status: 'cancelled', expiresAt: 10, cancelReason: 'expired' }, { id: 'c', status: 'queued', expiresAt: null }], expired: ['b'] } },
      { args: [[], 0], expect: { jobs: [], expired: [] } },
    ],
    starter: S('expireStale(jobs, now)'),
    solution: code`
      export function expireStale(jobs, now) {
        const expired = [];
        const next = jobs.map((job) => {
          const waiting = job.status === 'queued' || job.status === 'scheduled';
          if (!waiting || job.expiresAt == null || job.expiresAt > now) return job;
          expired.push(job.id);
          return { ...job, status: 'cancelled', cancelReason: 'expired' };
        });
        return { jobs: next, expired };
      }
    `,
    hints: ['Only waiting jobs can expire; an active job is already running.', '`expiresAt == null` covers both a missing value and `null`.'],
    explanation: 'Expiring stale work is a cancel transition with a reason, so it follows the state machine: only waiting jobs move, and the reason tells an operator why a one-time code was never sent. Running jobs are left alone because cancelling mid-run needs cooperation from the handler.',
    skills: ['background-jobs', 'immutability'],
  }),
  codeEx({
    slug: 'job-store',
    title: 'Challenge: a job store with history',
    difficulty: 3,
    prompt:
      `Export \`createJobStore({ now })\` returning an object with:\n\n` +
      `- \`add(job)\`: store a copy of the job (it must have \`id\`, \`status\`, \`attempts\`, \`maxAttempts\`, \`runAt\`). Throw if the id already exists.\n` +
      `- \`get(id)\`: a copy of the current job (changing it must not change the store), or \`undefined\`.\n` +
      `- \`apply(id, event)\`: apply an event using exactly the rules of the earlier \`applyEvent\` exercise (start, succeed, fail, cancel) at time \`now()\`, plus one more: \`{ type: "redrive" }\` moves a \`dead\` job to \`queued\` with \`attempts: 0\` and \`runAt: now()\`. Append \`{ type, from, to, at }\` to that job's history and return the new job. Throw an \`Error\` for an unknown id or an illegal move (message \`cannot <type> a <status> job\`), and leave the job and its history unchanged.\n` +
      `- \`history(id)\`: the history array for that job (empty for a job with no events).\n` +
      `- \`list(status)\`: copies of all jobs with that status, in insertion order.`,
    starter: S('createJobStore({ now })'),
    solution: `${APPLY_EVENT}

` + code`
      export function createJobStore({ now }) {
        const jobs = new Map();
        const logs = new Map();
        return {
          add(job) {
            if (jobs.has(job.id)) throw new Error('duplicate job id ' + job.id);
            jobs.set(job.id, { ...job });
            logs.set(job.id, []);
          },
          get(id) {
            const job = jobs.get(id);
            return job && { ...job };
          },
          apply(id, event) {
            const job = jobs.get(id);
            if (!job) throw new Error('unknown job ' + id);
            const at = now();
            let next;
            if (event.type === 'redrive') {
              if (job.status !== 'dead') throw new Error('cannot redrive a ' + job.status + ' job');
              next = { ...job, status: 'queued', attempts: 0, runAt: at };
            } else {
              next = applyEvent(job, event, at);
            }
            jobs.set(id, next);
            logs.get(id).push({ type: event.type, from: job.status, to: next.status, at });
            return { ...next };
          },
          history(id) {
            return [...(logs.get(id) ?? [])];
          },
          list(status) {
            return [...jobs.values()].filter((j) => j.status === status).map((j) => ({ ...j }));
          },
        };
      }
    `,
    tests: [
      t('applies events and records history', `${has('createJobStore')}
        let time = 0;
        const store = mod.createJobStore({ now: () => time });
        store.add({ id: 'a', status: 'queued', attempts: 0, maxAttempts: 1, runAt: 0 });
        store.add({ id: 'b', status: 'queued', attempts: 0, maxAttempts: 3, runAt: 0 });
        time = 10; store.apply('a', { type: 'start' });
        time = 20; const dead = store.apply('a', { type: 'fail', error: 'boom', retryAt: 99 });
        assert.equal(dead.status, 'dead');
        time = 30; const back = store.apply('a', { type: 'redrive' });
        assert.equal(back.status, 'queued'); assert.equal(back.attempts, 0); assert.equal(back.runAt, 30);
        assert.deepStrictEqual(store.history('a'), [
          { type: 'start', from: 'queued', to: 'active', at: 10 },
          { type: 'fail', from: 'active', to: 'dead', at: 20 },
          { type: 'redrive', from: 'dead', to: 'queued', at: 30 },
        ]);
        assert.deepStrictEqual(store.history('b'), []);
        assert.deepStrictEqual(store.list('queued').map((j) => j.id), ['a', 'b']);`),
      t('illegal moves change nothing', `${has('createJobStore')}
        let time = 5;
        const store = mod.createJobStore({ now: () => time });
        store.add({ id: 'c', status: 'queued', attempts: 0, maxAttempts: 3, runAt: 0 });
        assert.throws(() => store.apply('c', { type: 'succeed' }), { message: 'cannot succeed a queued job' });
        assert.throws(() => store.apply('c', { type: 'redrive' }), { message: 'cannot redrive a queued job' });
        assert.throws(() => store.apply('zzz', { type: 'start' }), Error);
        assert.throws(() => store.add({ id: 'c', status: 'queued', attempts: 0, maxAttempts: 1, runAt: 0 }), Error);
        assert.equal(store.get('c').status, 'queued');
        assert.deepStrictEqual(store.history('c'), []);
        store.apply('c', { type: 'start' });
        const done = store.apply('c', { type: 'succeed', result: 42 });
        assert.equal(done.result, 42);
        assert.throws(() => store.apply('c', { type: 'start' }), { message: 'cannot start a completed job' });
        assert.equal(store.history('c').length, 2);`),
      t('returned jobs are copies', `${has('createJobStore')}
        const store = mod.createJobStore({ now: () => 0 });
        const original = { id: 'd', status: 'queued', attempts: 0, maxAttempts: 3, runAt: 0 };
        store.add(original);
        original.status = 'completed';
        assert.equal(store.get('d').status, 'queued', 'add must copy');
        const copy = store.get('d'); copy.status = 'dead';
        assert.equal(store.get('d').status, 'queued', 'get must copy');
        store.list('queued')[0].status = 'dead';
        assert.equal(store.get('d').status, 'queued', 'list must copy');
        assert.equal(store.get('nope'), undefined);`),
      t('edge: a retry due right now is queued, a later one is scheduled', `${has('createJobStore')}
        let time = 50;
        const store = mod.createJobStore({ now: () => time });
        store.add({ id: 'e', status: 'queued', attempts: 0, maxAttempts: 3, runAt: 0 });
        store.apply('e', { type: 'start' });
        const now = store.apply('e', { type: 'fail', error: 'flaky', retryAt: 50 });
        assert.equal(now.status, 'queued', 'retryAt equal to now() means the job may run again immediately: queued, not scheduled');
        assert.equal(now.runAt, 50);
        store.apply('e', { type: 'start' });
        const later = store.apply('e', { type: 'fail', error: 'flaky', retryAt: 51 });
        assert.equal(later.status, 'scheduled');
        assert.deepStrictEqual(store.history('e').map((h) => h.to), ['active', 'queued', 'active', 'scheduled']);`),
    ],
    hints: ['Reuse your `applyEvent` logic as a private helper.', 'Compute the next job first; only write it and its history entry if no error was thrown.', 'Copy on the way in (`add`) and on the way out (`get`, `list`).'],
    explanation: 'Validation before writing keeps the store consistent: an illegal event leaves no half-applied change and no misleading history entry. The history is what you read during an incident to answer "what happened to job 123?", so it must only record moves that really happened.',
    skills: ['background-jobs', 'reducers'],
  }),
  codeEx({
    slug: 'replay-events',
    title: 'Rebuild a job from its event log',
    reviewOf: ref(M, 'job-lifecycle', 'job-store'),
    prompt:
      'Some job systems store only an append-only event log and rebuild the current job by replaying it. Export `replayEvents(initial, events)` where each event is `{ type, at, ...fields }` using the rules of `applyEvent` (start, succeed, fail, cancel) with `at` as the time.\n\n' +
      'Return `{ job, rejected }`: `job` is the final state after applying every legal event in order, and `rejected` lists the **indexes** of events that were illegal at that point (they are skipped, not fatal). Do not mutate `initial`.',
    starter: S('replayEvents(initial, events)'),
    solution: `${APPLY_EVENT}

` + code`
      export function replayEvents(initial, events) {
        let job = initial;
        const rejected = [];
        events.forEach((event, i) => {
          try {
            job = applyEvent(job, event, event.at);
          } catch {
            rejected.push(i);
          }
        });
        return { job, rejected };
      }
    `,
    tests: [
      t('replays a retry history', `${has('replayEvents')}
        const initial = { id: 'r1', status: 'queued', attempts: 0, maxAttempts: 3, runAt: 0 };
        const { job, rejected } = mod.replayEvents(initial, [
          { type: 'start', at: 10 },
          { type: 'fail', at: 20, error: 'timeout', retryAt: 20 },
          { type: 'start', at: 30 },
          { type: 'succeed', at: 40, result: 'ok' },
        ]);
        assert.deepStrictEqual(rejected, []);
        assert.equal(job.status, 'completed'); assert.equal(job.attempts, 2); assert.equal(job.finishedAt, 40); assert.equal(job.lastError, 'timeout');
        assert.equal(initial.status, 'queued', 'do not mutate the initial job');`),
      t('skips illegal events and reports their indexes', `${has('replayEvents')}
        const initial = { id: 'r2', status: 'queued', attempts: 0, maxAttempts: 1, runAt: 0 };
        const { job, rejected } = mod.replayEvents(initial, [
          { type: 'succeed', at: 5 },
          { type: 'start', at: 10 },
          { type: 'start', at: 11 },
          { type: 'fail', at: 20, error: 'bad input', retryAt: 50 },
          { type: 'cancel', at: 30 },
        ]);
        assert.deepStrictEqual(rejected, [0, 2, 4]);
        assert.equal(job.status, 'dead'); assert.equal(job.lastError, 'bad input');`),
      t('an empty log returns the initial job', `${has('replayEvents')}
        const initial = { id: 'r3', status: 'scheduled', attempts: 0, maxAttempts: 3, runAt: 100 };
        assert.deepStrictEqual(mod.replayEvents(initial, []), { job: initial, rejected: [] });`),
    ],
    hints: ['Reuse the transition function and wrap each call in `try/catch`.', 'Keep the previous job when an event throws.'],
    explanation: 'Because each transition is pure, replaying the log always reproduces the same state, which is the idea behind event sourcing. Reporting rejected indexes instead of crashing shows exactly where duplicated or out-of-order events entered the log.',
    skills: ['background-jobs', 'reducers'],
  }),
]);

export default module_(M, 'Why Background Work', [requestVsJob, lifecycle]);
