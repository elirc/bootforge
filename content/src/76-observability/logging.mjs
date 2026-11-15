import { lesson, module_, codeEx, fnEx, quiz, outputEx, fillEx, spotEx, matchEx, stepsEx, parsonsEx, code } from '../_lib.mjs';
import { typedFlashcard, reviewEx } from '../_formats.mjs';
import { ref, t, has, S, L, SINK } from './_local.mjs';

const M = 'structured-logging';

// ---------------------------------------------------------------- Lesson 1: structured logs and levels
const structured = lesson('structured-logs', 'Structured Logs and Levels', `
## Logs are data, not sentences

\`console.log('user ' + id + ' failed to pay: ' + err)\` is easy to write and hard to use: you cannot filter it by user, count it by error type, or join it with other events without a regex. A **structured log** is one JSON object per line with fixed keys and named fields:

~~~json
{"time":"2026-11-14T09:30:00.000Z","level":"error","msg":"payment failed","userId":42,"err":{"name":"CardDeclined","message":"insufficient funds"}}
~~~

Log platforms (Loki, Elasticsearch, CloudWatch, Datadog) index the fields, so \`level=error userId=42\` is a query, not a grep.

### Worked example: a tiny logger

~~~js
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
function createLogger({ level = 'info', write, now, fields = {} }) {
  const log = (lvl, msg, extra = {}) => {
    if (LEVELS[lvl] < LEVELS[level]) return;          // below the threshold: skip
    write(JSON.stringify({ time: new Date(now()).toISOString(), level: lvl, msg, ...fields, ...extra }));
  };
  return { info: (m, e) => log('info', m, e), error: (m, e) => log('error', m, e) /* ... */ };
}
~~~

Line by line: levels are numbers so "at least warn" is a comparison; \`write\` and \`now\` are injected so tests can capture output and control time; bound \`fields\` (service name, request id) are merged into every line.

### Levels

- **debug**: detail for developers, usually off in production.
- **info**: normal events worth keeping (request finished, job done).
- **warn**: something unexpected that the system handled (a retry, a fallback).
- **error**: an operation failed and someone may need to act.

### Errors need help

\`JSON.stringify(new Error('boom'))\` is \`'{}'\`: \`message\` and \`stack\` are not enumerable. Serialize errors explicitly as \`{ name, message }\` (and \`stack\` where your platform wants it).

### Common mistakes

- String concatenation instead of fields, so nothing can be filtered.
- Logging an \`Error\` straight into JSON and getting \`{}\`.
- Letting a field called \`level\` or \`time\` overwrite the logger's own keys.
- Everything at \`error\`, so real errors drown and alerts fire on noise.
`, [
  quiz({
    slug: 'quiz-why-structured',
    prompt: 'Why do teams log one JSON object per line instead of formatted sentences?',
    options: [
      'Fields can be indexed, filtered and counted',
      'JSON lines are smaller than plain sentences',
      'Log files cannot store free-form text',
      'Only JSON can contain timestamps',
    ],
    answer: 0,
    hints: ['Think about the query you run during an incident.'],
    explanation: 'Named fields turn "find every failed payment for user 42" into an indexed query. JSON is usually *bigger* than a sentence; the value is in the structure, not the size.',
    skills: ['structured-logging'],
  }),
  outputEx({
    slug: 'out-stringify-error',
    prompt: 'What does this print?',
    code: code`
      const err = new Error('card declined');
      console.log(JSON.stringify({ msg: 'payment failed', err }));
      console.log(JSON.stringify({ msg: 'payment failed', err: { name: err.name, message: err.message } }));
    `,
    hints: ['Are `message` and `stack` enumerable own properties of an Error?'],
    explanation: '`JSON.stringify` only includes enumerable own properties, and an Error\'s `message` and `stack` are not enumerable, so the first line logs `"err":{}`. Copying `name` and `message` into a plain object keeps them. This is the most common reason error logs are useless.',
    skills: ['structured-logging'],
  }),
  fillEx({
    slug: 'fill-level-check',
    prompt: 'Complete the threshold check so a logger configured at `warn` drops `debug` and `info` lines.',
    template: "const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };\nif (LEVELS[lvl] ___ LEVELS[configured]) return; // skip this line",
    blanks: [['<']],
    hints: ['A line is written when its level is at least the configured one.'],
    explanation: 'Lines whose level number is below the threshold are skipped; `warn` (30) and `error` (40) pass a `warn` logger.',
  }),
  fnEx({
    slug: 'serialize-error',
    title: 'Serialize an error for a log line',
    prompt: [
      'Export `serializeError(value)`, used before putting a caught value into a log line:',
      '',
      '- an object with string `name` and `message` (an Error, or anything shaped like one) becomes `{ name, message }`, plus `code` when the value has a string or number `code`, plus `cause` (serialized the same way) when it has a `cause`;',
      '- any other value becomes `{ name: \'NonError\', message: String(value) }`.',
      '',
      'Never include `stack` (these lines go to a shared log index).',
    ].join('\n'),
    fn: 'serializeError',
    starter: S('serializeError(value)'),
    solution: L(
      'export function serializeError(value) {',
      "  if (value && typeof value === 'object' && typeof value.name === 'string' && typeof value.message === 'string') {",
      '    const out = { name: value.name, message: value.message };',
      "    if (typeof value.code === 'string' || typeof value.code === 'number') out.code = value.code;",
      "    if ('cause' in value && value.cause !== undefined) out.cause = serializeError(value.cause);",
      '    return out;',
      '  }',
      "  return { name: 'NonError', message: String(value) };",
      '}',
    ),
    cases: [
      { args: [{ name: 'TypeError', message: 'x is not a function' }], expect: { name: 'TypeError', message: 'x is not a function' } },
      { args: ['boom'], expect: { name: 'NonError', message: 'boom' } },
      { args: [{ name: 'DbError', message: 'locked', code: 'SQLITE_BUSY' }], expect: { name: 'DbError', message: 'locked', code: 'SQLITE_BUSY' }, label: 'string codes are kept' },
      { args: [{ name: 'HttpError', message: 'bad gateway', code: 502 }], expect: { name: 'HttpError', message: 'bad gateway', code: 502 }, label: 'numeric codes are kept' },
      { args: [{ name: 'E', message: 'outer', cause: { name: 'F', message: 'inner' } }], expect: { name: 'E', message: 'outer', cause: { name: 'F', message: 'inner' } }, label: 'causes are serialized too' },
      { args: [{ name: 'E', message: 'm', stack: 'at secret.js:1' }], expect: { name: 'E', message: 'm' }, label: 'stacks are never copied' },
      { args: [null], expect: { name: 'NonError', message: 'null' }, label: 'null is a non-error' },
      { args: [{ message: 'no name' }], expect: { name: 'NonError', message: '[object Object]' }, label: 'an object without a name is not error-shaped' },
    ],
    check: (c, i) => (i === 0 ? "assert.deepStrictEqual(mod.serializeError(new RangeError('too big')), { name: 'RangeError', message: 'too big' }, 'real Error instances work');" : ''),
    hints: ['Check for string `name` and `message` first; everything else is a NonError.', 'Recurse on `cause`; copy `code` only when it is a string or a number.'],
    explanation: 'Copying `name` and `message` by hand works for real Errors (whose properties are not enumerable) and for error-shaped objects from libraries. Following `cause` keeps the root failure (`SQLITE_BUSY` under `order failed`) in the same line, and leaving `stack` out keeps file paths out of a shared index.',
    skills: ['structured-logging', 'error-handling'],
  }),
  codeEx({
    slug: 'create-logger',
    title: 'A leveled JSON logger with child loggers',
    prompt: [
      "Export `createLogger({ level = 'info', write, now, fields = {} })` returning `{ debug, info, warn, error, child }`:",
      '',
      '- Each level method takes `(msg, extra = {})` and, when the level is at least the configured one (debug < info < warn < error), calls `write` with **one JSON string**: `time` (ISO string of `now()`), `level`, `msg`, then the bound `fields`, then `extra`.',
      '- `time`, `level` and `msg` always come from the logger: keys with those names in `fields` or `extra` are ignored.',
      '- `child(more)` returns a logger with the same level, `write` and `now`, and `fields` merged with `more` (`more` wins).',
    ].join('\n'),
    starter: S("createLogger({ level = 'info', write, now, fields = {} })"),
    solution: L(
      'const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };',
      'const RESERVED = new Set([\'time\', \'level\', \'msg\']);',
      'const clean = (obj) => Object.fromEntries(Object.entries(obj).filter(([key]) => !RESERVED.has(key)));',
      '',
      "export function createLogger({ level = 'info', write, now, fields = {} }) {",
      '  const log = (lvl, msg, extra = {}) => {',
      '    if (LEVELS[lvl] < LEVELS[level]) return;',
      '    write(JSON.stringify({ time: new Date(now()).toISOString(), level: lvl, msg, ...clean(fields), ...clean(extra) }));',
      '  };',
      '  return {',
      "    debug: (msg, extra) => log('debug', msg, extra),",
      "    info: (msg, extra) => log('info', msg, extra),",
      "    warn: (msg, extra) => log('warn', msg, extra),",
      "    error: (msg, extra) => log('error', msg, extra),",
      '    child: (more) => createLogger({ level, write, now, fields: { ...fields, ...more } }),',
      '  };',
      '}',
    ),
    tests: [
      t('writes one JSON line with time, level and msg first', has('createLogger') + SINK + "const log = mod.createLogger({ write, now: () => 0 });\nlog.info('started', { port: 8080 });\nassert.equal(out.length, 1);\nassert.equal(out[0], '{\"time\":\"1970-01-01T00:00:00.000Z\",\"level\":\"info\",\"msg\":\"started\",\"port\":8080}');"),
      t('levels below the threshold are dropped', SINK + "const log = mod.createLogger({ level: 'warn', write, now: () => 0 });\nlog.debug('a'); log.info('b'); log.warn('c'); log.error('d');\nassert.deepStrictEqual(lines().map((l) => l.msg), ['c', 'd']);"),
      t('the default level is info', SINK + "const log = mod.createLogger({ write, now: () => 0 });\nlog.debug('hidden'); log.info('shown');\nassert.deepStrictEqual(lines().map((l) => l.msg), ['shown']);"),
      t('reserved keys cannot be overwritten', SINK + "const log = mod.createLogger({ write, now: () => 0, fields: { level: 'debug' } });\nlog.error('real', { msg: 'fake', time: 'never', level: 'info' });\nassert.deepStrictEqual(lines()[0], { time: '1970-01-01T00:00:00.000Z', level: 'error', msg: 'real' });"),
      t('child loggers merge fields without changing the parent', SINK + "const log = mod.createLogger({ write, now: () => 1000, fields: { service: 'api', region: 'eu' } });\nconst req = log.child({ requestId: 'r1', region: 'us' });\nreq.info('a'); log.info('b');\nassert.deepStrictEqual(lines(), [\n  { time: '1970-01-01T00:00:01.000Z', level: 'info', msg: 'a', service: 'api', region: 'us', requestId: 'r1' },\n  { time: '1970-01-01T00:00:01.000Z', level: 'info', msg: 'b', service: 'api', region: 'eu' },\n]);"),
    ],
    hints: ['Give levels numbers and compare: skip when the line\'s number is below the configured one.', 'Build the object in order (time, level, msg, fields, extra) after removing reserved keys from fields and extra; `child` calls `createLogger` again with merged fields.'],
    explanation: 'Numeric levels make the threshold one comparison. Injecting `write` and `now` is what makes the logger testable (and lets production write to stdout for the platform to collect). Filtering reserved keys protects the fields every dashboard depends on; a `child` that builds a new logger instead of mutating `fields` keeps request-scoped data out of the parent.',
    skills: ['structured-logging', 'closures'],
    reviewOf: ref(M, 'request-context', 'als-logger'),
  }),
  spotEx({
    slug: 'spot-empty-error',
    prompt: 'Every error line in production reads `"err":{}`, so nobody can tell why payments fail. Which line causes it?',
    code: code`
      export async function pay(order, log) {
        try {
          await gateway.charge(order.total, order.cardToken);
          log.info('payment ok', { orderId: order.id });
        } catch (err) {
          log.error('payment failed', { orderId: order.id, err });
          throw err;
        }
      }
    `,
    bugLines: [6],
    hints: ['What does `JSON.stringify` do with an Error instance?'],
    explanation: 'Line 6 puts the raw Error into a field, and the logger\'s `JSON.stringify` drops its non-enumerable `message` and `stack`. Pass `err: serializeError(err)` (or configure the logger with an error serializer).',
    skills: ['structured-logging'],
  }),
  typedFlashcard({
    slug: 'card-level-for-retry',
    front: 'A request to a payment provider timed out, was retried, and the retry succeeded. Which log level fits?',
    back: '`warn`: something unexpected happened, and the system handled it.',
    accept: ['warn', 'warning'],
    explanation: '`error` is for operations that failed; a handled retry is worth a warning (and a metric), not a page.',
  }),
]);

// ---------------------------------------------------------------- Lesson 2: redaction
const redaction = lesson('redaction', 'Redacting Secrets and Personal Data', `
## Logs leak

Logs are copied to more places, kept longer and read by more people than the database. A password, a session cookie or an API key in a log line is a credential leak, and an email address or a home address there is personal data you now have to protect and delete on request.

### Redact by key, deeply

Redaction usually works on **keys**: before writing a line, replace the value of any field whose name matches a deny list, at any depth:

~~~js
const SECRET = /pass(word)?|secret|token|api[-_]?key|authorization|cookie/i;
redact({ user: 'ada', password: 'hunter2', headers: { Authorization: 'Bearer x' } }, SECRET);
// { user: 'ada', password: '[REDACTED]', headers: { Authorization: '[REDACTED]' } }
~~~

Walk through it: the function copies the object (never mutating what the caller passed, which may be the real request), tests each key, replaces matching values with a marker (so you can see a value *was* there), and recurses into nested objects and arrays.

### Mask what you need to correlate

Sometimes support needs to recognise a value without seeing it: log \`a***@example.com\` for an email, the last four digits of a card, or a keyed hash of a user id.

### Common mistakes

- Logging whole request headers or bodies "temporarily" (the Authorization header and the password field go with them).
- Redacting only top-level keys, so \`body.user.password\` slips through.
- Mutating the original object while redacting, which breaks the handler that still needs the token.
- A case-sensitive deny list that misses \`Authorization\` or \`X-API-Key\`.
`, [
  quiz({
    slug: 'quiz-why-redact',
    prompt: 'Why is a password in a log line worse than the same password in a database column that stores a hash?',
    options: [
      'Logs are copied widely, kept long and read by many people',
      'Log files are never encrypted by any platform',
      'A hash in a database column can always be reversed',
      'Logs are public on the internet by default',
    ],
    answer: 0,
    hints: ['Who can read the logs, and where do they end up?'],
    explanation: 'Log pipelines copy every line to indexes, archives, laptops and third-party tools, often kept for months and readable by many engineers. The log line holds the plaintext; a good password hash cannot be reversed.',
    skills: ['secrets-management'],
  }),
  outputEx({
    slug: 'out-redact-in-place',
    prompt: 'A logging helper redacts the request before logging it. What does this print?',
    code: code`
      const req = { headers: { authorization: 'Bearer abc123' }, path: '/me' };
      function redactInPlace(value) {
        value.headers.authorization = '[REDACTED]';
        return value;
      }
      const logged = redactInPlace(req);
      console.log(logged.headers.authorization);
      console.log(req.headers.authorization);
      console.log(logged === req);
    `,
    hints: ['Does `redactInPlace` copy anything?'],
    explanation: 'The helper changes the object it was given, so the request itself loses its Authorization header (`logged === req` is `true`), and any middleware that runs after the log line can no longer authenticate the call. A redactor must build a new object.',
    skills: ['immutability', 'secrets-management'],
  }),
  fnEx({
    slug: 'redact-deep',
    title: 'Deep redaction by key',
    prompt: [
      'Export `redact(value)`. It returns a **new** value (the input must not be modified) in which, at any depth inside objects and arrays, the value of every key matching (case-insensitively) `password`, `secret`, `token`, `apikey`, `api_key`, `api-key`, `authorization` or `cookie` **anywhere in the key name** is replaced with the string `\'[REDACTED]\'`.',
      '',
      'So `accessToken`, `X-API-Key`, `set-cookie` and even `tokenCount` are redacted (the rule is deliberately broad); `user` is not. Primitives are returned unchanged.',
    ].join('\n'),
    fn: 'redact',
    starter: S('redact(value)'),
    solution: L(
      'const SECRET = /password|secret|token|api[-_]?key|authorization|cookie/i;',
      '',
      'export function redact(value) {',
      '  if (Array.isArray(value)) return value.map(redact);',
      "  if (value && typeof value === 'object') {",
      '    const out = {};',
      "    for (const [key, v] of Object.entries(value)) out[key] = SECRET.test(key) ? '[REDACTED]' : redact(v);",
      '    return out;',
      '  }',
      '  return value;',
      '}',
    ),
    cases: [
      { args: [{ user: 'ada', password: 'hunter2' }], expect: { user: 'ada', password: '[REDACTED]' } },
      { args: [{ headers: { Authorization: 'Bearer x', 'X-API-Key': 'k', accept: 'json' } }], expect: { headers: { Authorization: '[REDACTED]', 'X-API-Key': '[REDACTED]', accept: 'json' } } },
      { args: [{ body: { user: { name: 'a', newPassword: 'p' } } }], expect: { body: { user: { name: 'a', newPassword: '[REDACTED]' } } }, label: 'nested objects' },
      { args: [{ items: [{ token: 't1' }, { id: 2 }] }], expect: { items: [{ token: '[REDACTED]' }, { id: 2 }] }, label: 'objects inside arrays' },
      { args: [{ 'set-cookie': ['a=1', 'b=2'] }], expect: { 'set-cookie': '[REDACTED]' }, label: 'a matching key redacts the whole value' },
      { args: [{ client_secret: 's', api_key: 'k', apikey: 'k2' }], expect: { client_secret: '[REDACTED]', api_key: '[REDACTED]', apikey: '[REDACTED]' }, label: 'the separators variants' },
      { args: ['plain'], expect: 'plain', label: 'primitives pass through' },
      { args: [{ count: 0, ok: false, note: null }], expect: { count: 0, ok: false, note: null }, label: 'falsy values are kept' },
    ],
    hints: ['Recurse: arrays map over items, objects build a new object key by key.', 'One case-insensitive regex such as `/password|secret|token|api[-_]?key|authorization|cookie/i` covers every variant.'],
    explanation: 'Redacting by key, recursively, catches secrets wherever a framework nests them (`req.headers.authorization`, `body.user.password`). Building new objects instead of assigning in place matters because the logger is often handed the live request object. Replacing with a marker rather than deleting the key shows reviewers that a value was present.',
    skills: ['secrets-management', 'immutability'],
  }),
  fnEx({
    slug: 'mask-email',
    title: 'Mask an email for support logs',
    prompt: [
      'Export `maskEmail(email)`: keep the first character of the local part, replace the rest of the local part with `***`, and keep the domain: `ada@example.com` → `a***@example.com`.',
      '',
      'If the string has no `@`, or the `@` is the first or last character, return `\'[invalid email]\'`. Use the **last** `@` (local parts may contain a quoted `@`).',
    ].join('\n'),
    fn: 'maskEmail',
    starter: S('maskEmail(email)'),
    solution: L(
      'export function maskEmail(email) {',
      "  const at = email.lastIndexOf('@');",
      "  if (at <= 0 || at === email.length - 1) return '[invalid email]';",
      "  return email[0] + '***' + email.slice(at);",
      '}',
    ),
    cases: [
      { args: ['ada@example.com'], expect: 'a***@example.com' },
      { args: ['b@x.io'], expect: 'b***@x.io' },
      { args: ['no-at-sign'], expect: '[invalid email]', label: 'no @' },
      { args: ['@example.com'], expect: '[invalid email]', label: 'empty local part' },
      { args: ['ada@'], expect: '[invalid email]', label: 'empty domain' },
      { args: ['"a@b"@example.com'], expect: '"***@example.com', label: 'the last @ separates the domain' },
    ],
    hints: ['Find the separator first; the domain is everything from it to the end.', '`lastIndexOf(\'@\')` finds the separator; check it is not at position 0 or at the end.'],
    explanation: 'Masking keeps enough to correlate ("the a-something user at example.com") without storing the address. Always masking to `***` (not one star per character) also hides the length. The edge cases matter because a masker that throws on bad input takes the log line, and the evidence, with it.',
    skills: ['secrets-management'],
  }),
  reviewEx({
    slug: 'review-debug-logging',
    title: 'Review: temporary debug logging',
    prompt: 'A teammate added logging to chase a login bug. Flag every line that should not ship, with its category.',
    diff: code`
      @@ -12,8 +12,14 @@ app.post('/login', async (req, res) => {
      +  const startedAt = Date.now();
      +  log.info('login attempt', { headers: req.headers });
      +  log.debug('login body', { body: req.body });
         const user = await users.findByEmail(req.body.email);
      +  log.info('user lookup', { email: req.body.email, found: Boolean(user) });
         if (!user || !(await verify(user.passwordHash, req.body.password))) {
      +    log.warn('login failed', { userId: user?.id });
           return res.status(401).json({ error: 'invalid credentials' });
         }
         req.session.userId = user.id;
      +  log.info('login ok', { userId: user.id, ms: Date.now() - startedAt });
         res.json({ ok: true });
       });`,
    issues: [
      { find: '{ headers: req.headers }', category: 'security', note: 'Logs the Authorization and Cookie headers: session and token leak.' },
      { find: '{ body: req.body }', category: 'security', note: 'Logs the plaintext password from the body (debug lines are often enabled during incidents).' },
      { find: "{ email: req.body.email, found", category: 'security', note: 'Raw email (personal data) in every login line; mask it or log a user id.' },
    ],
    allowedExtra: 1,
    hints: ['What is inside the headers and the body of a login request?'],
    explanation: 'Login handlers are where credentials pass through, so they are where "temporary" logging leaks the most. Log outcomes and ids (`userId`, `found`), never headers or bodies, and mask personal data you genuinely need.',
    skills: ['secrets-management', 'structured-logging'],
  }),
  matchEx({
    slug: 'match-what-to-log',
    prompt: 'Match each value with how it should appear in logs.',
    pairs: [
      ['a session cookie', 'never: redact it'],
      ['a customer email', 'masked, such as a***@example.com'],
      ['an internal user id', 'as is, as a field'],
      ['a card number', 'last four digits only'],
      ['a request id', 'on every line of the request'],
    ],
    hints: ['Separate secrets, personal data and ids.'],
    explanation: 'Secrets are never logged, personal data is masked to what support needs, and internal ids are logged freely because they are what you correlate with.',
  }),
]);

// ---------------------------------------------------------------- Lesson 3: request context
const context = lesson('request-context', 'Request IDs and AsyncLocalStorage', `
## Which lines belong to this request?

A busy server interleaves the log lines of hundreds of requests. A **request id** on every line lets you pull out one request's story. Take it from an incoming \`X-Request-Id\` header when a trusted proxy set one (and it looks sane), otherwise generate one, and send it back in the response so a user can quote it in a bug report.

### Passing it without passing it

Threading \`requestId\` through every function signature is painful. A module-level variable is worse: concurrent requests overwrite each other across \`await\`s. Node's **AsyncLocalStorage** (\`node:async_hooks\`) keeps a value per asynchronous call chain:

~~~js
import { AsyncLocalStorage } from 'node:async_hooks';
const als = new AsyncLocalStorage();

app.use((req, res, next) => {
  const requestId = pickRequestId(req.headers);
  res.setHeader('x-request-id', requestId);
  als.run({ requestId }, next);          // everything started from here sees this store
});

function log(msg, fields) {
  const ctx = als.getStore() ?? {};
  write(JSON.stringify({ msg, requestId: ctx.requestId, ...fields }));
}
~~~

Walk through it: \`als.run(store, fn)\` calls \`fn\` with the store active. Promises, timers and callbacks created inside it inherit the store, so after any number of \`await\`s, \`als.getStore()\` still returns this request's object, while another request running at the same time sees its own.

### Common mistakes

- A global \`currentRequestId\` variable, which is overwritten by whichever request ran last.
- Trusting any incoming header: a client can send a 10 KB "request id" or one with newlines. Validate the format and length.
- Reading the store outside \`run\` (at module load), where it is \`undefined\`.
`, [
  quiz({
    slug: 'quiz-global-request-id',
    prompt: 'A server stores the current request id in a module-level variable set at the start of each request. Under load, log lines show the wrong ids. Why?',
    options: [
      'Requests interleave at each `await`, and the last writer wins',
      'Module variables are reset whenever the event loop is idle',
      'JSON loggers cannot read module-level variables',
      'Each request runs in its own thread with its own copy',
    ],
    answer: 0,
    hints: ['What runs while one request is waiting on its database query?'],
    explanation: 'Node runs many requests on one thread, switching at every `await`. Request B overwrites the variable while request A is waiting, and A\'s later lines carry B\'s id. AsyncLocalStorage gives each async call chain its own store.',
    skills: ['async-control-flow', 'structured-logging'],
  }),
  outputEx({
    slug: 'out-global-context',
    prompt: 'Two requests run concurrently and share a module-level "current request" variable. What does this print?',
    code: code`
      let current = null;
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      async function handle(id, ms) {
        current = id;
        await sleep(ms);
        console.log(id + ' logs as ' + current);
      }
      await Promise.all([handle('A', 20), handle('B', 10)]);
    `,
    hints: ['Both handlers set `current` before either one resumes.'],
    explanation: 'A sets `current = A`, then B sets `current = B`, and both are waiting. B resumes first and logs `B logs as B`; A resumes later and logs `A logs as B`. The shared variable was overwritten while A was waiting.',
    skills: ['async-control-flow'],
  }),
  fnEx({
    slug: 'pick-request-id',
    title: 'Accept or replace an incoming request id',
    prompt: [
      'Export `pickRequestId(headers, fallback)`. `headers` is a plain object with lower-case keys (as Node gives them); `fallback` is a freshly generated id.',
      '',
      '- If `headers[\'x-request-id\']` is a string of 8 to 64 characters made only of letters, digits and `-`, return it.',
      '- Otherwise (missing, an array, too short, too long, other characters) return `fallback`.',
    ].join('\n'),
    fn: 'pickRequestId',
    starter: S('pickRequestId(headers, fallback)'),
    solution: L(
      'export function pickRequestId(headers, fallback) {',
      "  const incoming = headers['x-request-id'];",
      "  if (typeof incoming === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(incoming)) return incoming;",
      '  return fallback;',
      '}',
    ),
    cases: [
      { args: [{ 'x-request-id': 'abc-12345' }, 'gen-0001'], expect: 'abc-12345' },
      { args: [{}, 'gen-0001'], expect: 'gen-0001' },
      { args: [{ 'x-request-id': 'short' }, 'gen-0001'], expect: 'gen-0001', label: 'under 8 characters' },
      { args: [{ 'x-request-id': 'a'.repeat(65) }, 'gen-0001'], expect: 'gen-0001', label: 'over 64 characters' },
      { args: [{ 'x-request-id': 'abc12345\ninjected' }, 'gen-0001'], expect: 'gen-0001', label: 'newlines are rejected' },
      { args: [{ 'x-request-id': ['abc-12345', 'def-67890'] }, 'gen-0001'], expect: 'gen-0001', label: 'a repeated header arrives as an array' },
      { args: [{ 'x-request-id': 'a'.repeat(64) }, 'gen-0001'], expect: 'a'.repeat(64), label: 'exactly 64 is fine' },
      { args: [{ 'x-request-id': 'abc_12345' }, 'gen-0002'], expect: 'gen-0002', label: 'underscores are not allowed' },
    ],
    hints: ['The header is client input: check its type, its characters and its length.', 'Anchor the pattern and give it a length range: `/^[A-Za-z0-9-]{8,64}$/`.'],
    explanation: 'The header comes from the client, so it is untrusted: an unchecked value can inject fake log lines (newlines), blow up index sizes, or be an array when the header repeats. Accepting only a bounded, simple format keeps the useful case (a proxy or caller passing its id along) and replaces everything else.',
    skills: ['crud-validation', 'structured-logging'],
  }),
  codeEx({
    slug: 'als-logger',
    title: 'A request-scoped logger with AsyncLocalStorage',
    difficulty: 3,
    prompt: [
      'Using `AsyncLocalStorage` from `node:async_hooks`, export:',
      '',
      '- `withRequest(requestId, fn)`: runs `fn()` (it may be async) with a store `{ requestId }` active and returns what `fn` returns.',
      '- `currentRequestId()`: the active request id, or `null` outside `withRequest`.',
      '- `makeLog(write)`: returns `log(msg, fields = {})`, which calls `write(JSON.stringify({ msg, requestId: currentRequestId(), ...fields }))`.',
      '',
      'Concurrent requests must each see their own id after any number of awaits and timers.',
    ].join('\n'),
    starter: L(
      'let current = null;',
      'export function withRequest(requestId, fn) {',
      '  current = requestId;',
      '  return fn();',
      '}',
      'export function currentRequestId() {',
      '  return current;',
      '}',
      'export function makeLog(write) {',
      '  return (msg, fields = {}) => write(JSON.stringify({ msg, requestId: currentRequestId(), ...fields }));',
      '}',
    ),
    solution: L(
      "import { AsyncLocalStorage } from 'node:async_hooks';",
      '',
      'const als = new AsyncLocalStorage();',
      '',
      'export function withRequest(requestId, fn) {',
      '  return als.run({ requestId }, fn);',
      '}',
      '',
      'export function currentRequestId() {',
      '  return als.getStore()?.requestId ?? null;',
      '}',
      '',
      'export function makeLog(write) {',
      '  return (msg, fields = {}) => write(JSON.stringify({ msg, requestId: currentRequestId(), ...fields }));',
      '}',
    ),
    tests: [
      t('the id is visible inside, null outside', has('withRequest') + "assert.equal(mod.currentRequestId(), null);\nconst seen = mod.withRequest('r1', () => mod.currentRequestId());\nassert.equal(seen, 'r1');\nassert.equal(mod.currentRequestId(), null);"),
      t('returns what fn returns, including promises', "assert.equal(mod.withRequest('r', () => 42), 42);\nassert.equal(await mod.withRequest('r', async () => 'ok'), 'ok');"),
      t('concurrent requests keep their own ids across awaits', SINK + "const log = mod.makeLog(write);\nconst sleep = (ms) => new Promise((r) => setTimeout(r, ms));\nconst handle = (id, ms) => mod.withRequest(id, async () => { log('start'); await sleep(ms); await null; log('end', { ms }); });\nawait Promise.all([handle('A', 30), handle('B', 5), handle('C', 15)]);\nfor (const line of lines()) assert.ok(['A', 'B', 'C'].includes(line.requestId), 'every line has an id');\nconst ends = lines().filter((l) => l.msg === 'end');\nassert.deepStrictEqual(ends.map((l) => [l.requestId, l.ms]), [['B', 5], ['C', 15], ['A', 30]]);"),
      t('nested withRequest restores the outer id', "const inner = [];\nawait mod.withRequest('outer', async () => {\n  await mod.withRequest('inner', async () => { inner.push(mod.currentRequestId()); });\n  inner.push(mod.currentRequestId());\n});\nassert.deepStrictEqual(inner, ['inner', 'outer']);"),
    ],
    hints: ['`new AsyncLocalStorage()` once at module level; `als.run(store, fn)` returns `fn()`\'s result.', '`als.getStore()` is `undefined` outside `run`, so return `?.requestId ?? null`.'],
    explanation: 'AsyncLocalStorage follows the asynchronous call chain: timers and promises created inside `run` keep the store, so request C\'s `end` line still carries C after A and B have run in between. The starter\'s module variable fails exactly the concurrency test, which is the production bug: correct in development, wrong under load.',
    skills: ['async-control-flow', 'structured-logging'],
  }),
  parsonsEx({
    slug: 'parsons-request-middleware',
    prompt: 'Arrange the Express middleware that assigns a request id, echoes it in the response, and runs the rest of the request inside the store.',
    lines: [
      'app.use((req, res, next) => {',
      '  const requestId = pickRequestId(req.headers, randomUUID());',
      "  res.setHeader('x-request-id', requestId);",
      '  als.run({ requestId }, next);',
      '});',
    ],
    distractors: ['  next();'],
    hints: ['`next` must run inside the store, not before it.'],
    explanation: 'Calling `next` through `als.run` is what makes every later middleware and handler (and everything they await) see the id. A plain `next()` would run them outside the store.',
  }),
  stepsEx({
    slug: 'steps-follow-request',
    prompt: 'A user reports "it said something went wrong, reference 7f3a-91c2". Follow the request id.',
    steps: [
      { text: 'The API returned `x-request-id: 7f3a-91c2` and the error page showed it. You search the log index for `requestId="7f3a-91c2"`.', question: 'What should the search return?', options: ['Every line that request wrote, across handlers', 'Only the final error line', 'All lines from that minute', 'Lines from the user\'s other requests'], answer: 0 },
      { text: 'Every line carries the id, so you get the whole story: request start, a cache miss, a database call with `ms: 4800`, then `level: error` "query timeout".', question: 'Which field tells you where the time went?', options: ['`ms` on the database line', '`level` on the error line', '`time` on the first line', '`msg` on the cache line'], answer: 0 },
      { text: 'The database line\'s `ms: 4800` explains the timeout. The fix starts there; a trace (next module) would show the same timeline as spans.' },
    ],
    hints: ['A request id is a join key across lines.'],
    explanation: 'Echoing the request id to the user and logging it on every line turns a vague bug report into one indexed query that returns the request\'s full timeline.',
    skills: ['structured-logging'],
  }),
]);

export default module_(M, 'Structured Logging', [structured, redaction, context]);
