import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_kit.mjs';

const M = 'logging-bisection';

// ---------- Lesson 1: logging strategies ----------

const logging = lesson('logging-strategies', 'Logging strategies', `
## Logs are evidence you collect in advance

\`console.log("here")\` is fine for a two-minute hunt on your laptop. In a running service you cannot add a log after the fact, so the logs you wrote *before* the bug decide whether you can debug it at all. Good logs share a few habits:

- **Structured, not prose.** Log objects (or \`key=value\` text) like \`{ level: "error", msg: "payment declined", orderId: 881, code: "card_expired" }\`. You can filter and count structured fields. You cannot reliably grep a sentence.
- **Levels.** \`debug\` for detail you only want while investigating, \`info\` for normal milestones, \`warn\` for something odd that was handled, \`error\` for a failure someone should look at. A threshold hides everything below it.
- **Context.** Every line carries the identifiers you will search by: a request id (\`reqId\`), user id, order id. A **child logger** adds them once, so every later line includes them automatically.
- **Decisions and inputs.** Log *why* the code chose a branch ("skipping email: user unsubscribed"), not only that it ran.
- **No secrets.** Passwords, tokens, and cookies must be redacted before a line is written. Logs are copied to many systems and kept for a long time.

### Worked example: bracketing with logs

A discount total comes out wrong. Put logs around the suspect steps:

\`\`\`js
log.debug('cart loaded', { subtotal });        // 100: correct
const discounted = applyDiscount(subtotal, code);
log.debug('after discount', { discounted });   // 90: correct
const total = addTax(discounted, region);
log.debug('after tax', { total });             // 117: expected 99
\`\`\`

The value was right after the discount and wrong after tax, so the bug is inside \`addTax\`. Two log lines cut the search space down to one function. This is the same idea as bisection, applied to the steps of one request.

### Common mistakes

- Logging \`"user " + user\`, which prints \`user [object Object]\`.
- Logging errors with \`JSON.stringify(err)\`, which prints \`{}\`.
- Leaving the level comparison backwards, so production prints debug noise and hides errors.
- Logging a whole request object, headers and all, and leaking an \`Authorization\` token.
- Lines with no request id, so you cannot tell which lines belong to the failing request.
`, [
  quiz({
    slug: 'quiz-useful-log',
    prompt: 'A customer says their payment failed at 14:02. Which log line will help you most?',
    options: [
      '`{"level":"error","msg":"payment declined","orderId":881,"code":"card_expired","reqId":"r-17"}`',
      '`ERROR: something failed!!!`',
      '`payment.js: here`',
      '`{"level":"info","msg":"processing order","service":"payments","host":"web-3","pid":4121}`',
    ],
    answer: 0,
    hints: ['Which line can you search for, and which explains what happened?'],
    explanation: 'The structured line has a level, a specific message, the order to look up, the provider\'s reason, and a request id that links it to every other line of that request. The others confirm that *something* happened but give you nothing to search by.',
  }),
  outputEx({
    slug: 'output-level-filter',
    title: 'Which lines survive the threshold?',
    prompt: 'The threshold is `info`. Predict exactly what is printed.',
    code: code`
      const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
      const threshold = LEVELS.info;
      const entries = [
        ['debug', 'cache miss user:7'],
        ['info', 'request start'],
        ['warn', 'slow query 912ms'],
        ['debug', 'retrying'],
        ['error', 'db timeout'],
      ];
      for (const [level, msg] of entries) {
        if (LEVELS[level] >= threshold) console.log(level.toUpperCase().padEnd(5), msg);
      }
    `,
    hints: ['Only levels with a number at or above 20 print.', '`padEnd(5)` pads `INFO` and `WARN` with one space.'],
    explanation: 'Both `debug` lines (10) are below the threshold (20) and are dropped. `info`, `warn`, and `error` print. `padEnd(5)` lines up the messages, and `console.log` adds a space between its two arguments.',
  }),
  stepsEx({
    slug: 'worked-bracketing',
    title: 'Narrowing a wrong total with logs',
    prompt: 'An order total is `117` but should be `99`. The pipeline is `loadCart → applyDiscount → addTax → round`. Use logs to narrow it down.',
    steps: [
      { text: 'Rather than logging inside every function, log the value **between** steps. Start in the middle: log after `applyDiscount`.',
        question: 'The log shows `discounted: 90`, which is correct. What does that tell you?', options: ['The bug is in `addTax` or `round`', 'The bug is in `loadCart` or `applyDiscount`', 'Nothing yet'], answer: 0 },
      { text: 'Everything up to the discount is fine, so only `addTax` and `round` remain. Log after `addTax`.',
        question: 'It shows `117`. With a tax rate of 10%, what should it have been?', options: ['99', '117', '90'], answer: 0 },
      { text: '90 plus 10% is 99, so `addTax` is wrong. 117 is 90 times 1.3. Inside `addTax`, the rate comes from `RATES[region]`, and the log shows `region: "CA"` while the order says `"ca"`.',
        question: 'What is the likely cause?', options: ['A case mismatch makes the lookup miss and fall back to a default 30% rate', 'Floating point rounding', 'The discount ran twice, once in the cart and again at checkout, so 15% became 30%'], answer: 0 },
      { text: 'The lookup misses on `"CA"` and the code falls back to a 30% default. Normalize the region before the lookup and add a test for an uppercase region. Two log lines, placed between steps, found the function; one more field found the line.' },
    ],
    hints: ['Each log between steps cuts the pipeline in half.'],
    explanation: 'Logging between steps is bisection over the pipeline: a correct value means everything before is fine, a wrong one means the bug is before that point. Logging the inputs a function used (the region) then turned "addTax is wrong" into a precise cause.',
    skills: ['observability'],
  }),
  fnEx({
    slug: 'parse-logfmt',
    title: 'Parse key=value log lines',
    prompt:
      'Many services write logs as `key=value` pairs ("logfmt"). Export `parseLogfmt(line)` that returns an object of string values.\n\n' +
      '- Pairs are separated by spaces. Each pair is `key=value`.\n' +
      '- A value may be wrapped in double quotes, in which case it may contain spaces, and `\\"` inside it means a literal `"`.\n' +
      '- Values stay strings (no number conversion). Extra spaces between pairs are ignored.',
    fn: 'parseLogfmt',
    cases: [
      { args: ['level=info msg="user login" userId=42 reqId=r-1'], expect: { level: 'info', msg: 'user login', userId: '42', reqId: 'r-1' } },
      { args: ['level=warn   msg="said \\"hi\\" twice" dur=12ms'], expect: { level: 'warn', msg: 'said "hi" twice', dur: '12ms' } },
      { args: ['path=/api/orders?id=7 status=500'], expect: { path: '/api/orders?id=7', status: '500' } },
      { args: ['msg=""'], expect: { msg: '' } },
      { args: [''], expect: {} },
    ],
    starter: S('parseLogfmt(line)'),
    solution: code`
      export function parseLogfmt(line) {
        const out = {};
        let i = 0;
        while (i < line.length) {
          while (line[i] === ' ') i++;
          if (i >= line.length) break;
          const eq = line.indexOf('=', i);
          const key = line.slice(i, eq);
          i = eq + 1;
          let value = '';
          if (line[i] === '"') {
            i++;
            while (i < line.length && line[i] !== '"') {
              if (line[i] === '\\\\' && line[i + 1] === '"') { value += '"'; i += 2; }
              else { value += line[i]; i++; }
            }
            i++;
          } else {
            while (i < line.length && line[i] !== ' ') { value += line[i]; i++; }
          }
          out[key] = value;
        }
        return out;
      }
    `,
    hints: ['Splitting on spaces breaks quoted values. Walk the string with an index instead.', 'Only the first `=` in a pair separates key from value; later ones belong to the value.', 'Inside quotes, treat a backslash followed by `"` as a literal quote.'],
    explanation: 'A character-by-character scanner handles quoted values, escaped quotes, and `=` signs inside values, all of which break a naive `split(" ")`. Once lines are objects, you can filter by any field instead of hoping a grep pattern matches.',
    skills: ['observability'],
  }),
  fnEx({
    slug: 'filter-logs',
    title: 'Filter log entries',
    prompt:
      'Export `filterLogs(entries, query)`. Entries are objects like `{ ts, level, msg, ...fields }` with `ts` in milliseconds. Levels rank `debug < info < warn < error`. Every part of `query` is optional:\n\n' +
      '- `minLevel`: keep entries at that level or above.\n' +
      '- `since` (inclusive) and `until` (exclusive): keep entries with `ts` in that window.\n' +
      '- `text`: keep entries whose `msg` contains it, case-insensitively.\n' +
      '- `fields`: an object; keep entries where every listed field is strictly equal.\n\n' +
      'Return the matching entries in their original order.',
    fn: 'filterLogs',
    cases: [
      { args: [[{ ts: 1, level: 'debug', msg: 'cache miss', reqId: 'a' }, { ts: 2, level: 'info', msg: 'Request start', reqId: 'a' }, { ts: 3, level: 'error', msg: 'DB timeout', reqId: 'b' }, { ts: 4, level: 'warn', msg: 'slow request', reqId: 'a' }], { minLevel: 'info' }],
        expect: [{ ts: 2, level: 'info', msg: 'Request start', reqId: 'a' }, { ts: 3, level: 'error', msg: 'DB timeout', reqId: 'b' }, { ts: 4, level: 'warn', msg: 'slow request', reqId: 'a' }] },
      { args: [[{ ts: 1, level: 'debug', msg: 'cache miss', reqId: 'a' }, { ts: 2, level: 'info', msg: 'Request start', reqId: 'a' }, { ts: 3, level: 'error', msg: 'DB timeout', reqId: 'b' }, { ts: 4, level: 'warn', msg: 'slow request', reqId: 'a' }], { text: 'REQUEST', fields: { reqId: 'a' } }],
        expect: [{ ts: 2, level: 'info', msg: 'Request start', reqId: 'a' }, { ts: 4, level: 'warn', msg: 'slow request', reqId: 'a' }] },
      { args: [[{ ts: 1, level: 'debug', msg: 'x' }, { ts: 2, level: 'info', msg: 'y' }, { ts: 3, level: 'error', msg: 'z' }], { since: 2, until: 3 }], expect: [{ ts: 2, level: 'info', msg: 'y' }] },
      { args: [[{ ts: 1, level: 'info', msg: 'a', status: 500 }, { ts: 2, level: 'info', msg: 'b', status: '500' }], { fields: { status: 500 } }], expect: [{ ts: 1, level: 'info', msg: 'a', status: 500 }] },
      { args: [[{ ts: 1, level: 'info', msg: 'a' }], {}], expect: [{ ts: 1, level: 'info', msg: 'a' }] },
    ],
    starter: S('filterLogs(entries, query)'),
    solution: code`
      const RANK = { debug: 10, info: 20, warn: 30, error: 40 };

      export function filterLogs(entries, query) {
        const { minLevel, since, until, text, fields } = query;
        return entries.filter((e) => {
          if (minLevel !== undefined && RANK[e.level] < RANK[minLevel]) return false;
          if (since !== undefined && e.ts < since) return false;
          if (until !== undefined && e.ts >= until) return false;
          if (text !== undefined && !e.msg.toLowerCase().includes(text.toLowerCase())) return false;
          if (fields && !Object.entries(fields).every(([k, v]) => e[k] === v)) return false;
          return true;
        });
      }
    `,
    hints: ['Map level names to numbers so you can compare them.', 'Check each optional part only if it was given; reject as soon as one fails.'],
    explanation: 'Each filter narrows the evidence: by severity, by time window around an incident, by message, and by identifiers such as a request id. Strict field equality matters: a status stored as the string `"500"` is a different value from the number 500, and a filter should not hide that mismatch.',
    skills: ['observability', 'data-transformation'],
  }),
  codeEx({
    slug: 'create-logger',
    title: 'A structured logger with child contexts',
    prompt:
      'Export `createLogger({ level = "info", sink, base = {}, now })`. It returns `{ debug, info, warn, error, child }`.\n\n' +
      '- Each level method takes `(msg, fields = {})`. If the method\'s level is at or above the logger\'s threshold (`debug < info < warn < error`), call `sink(entry)` with `entry = { ...base, ...fields, ts: now(), level, msg }`. Otherwise do nothing (and do not call `now`).\n' +
      '- `child(fields)` returns a new logger with the same threshold, sink, and clock, whose `base` is the parent\'s base merged with `fields`.\n' +
      '- `ts`, `level`, and `msg` always win over base and field values with the same names.',
    starter: S('createLogger({ level = "info", sink, base = {}, now })'),
    solution: code`
      const RANK = { debug: 10, info: 20, warn: 30, error: 40 };

      export function createLogger({ level = 'info', sink, base = {}, now }) {
        const threshold = RANK[level];
        const write = (lvl) => (msg, fields = {}) => {
          if (RANK[lvl] < threshold) return;
          sink({ ...base, ...fields, ts: now(), level: lvl, msg });
        };
        return {
          debug: write('debug'),
          info: write('info'),
          warn: write('warn'),
          error: write('error'),
          child(fields) {
            return createLogger({ level, sink, base: { ...base, ...fields }, now });
          },
        };
      }
    `,
    tests: [
      t('respects the threshold', `${has('createLogger')}
        const out = []; let t = 100;
        const log = mod.createLogger({ level: 'warn', sink: (e) => out.push(e), now: () => t++ });
        log.debug('d'); log.info('i'); log.warn('slow', { ms: 900 }); log.error('boom');
        assert.deepStrictEqual(out, [{ ms: 900, ts: 100, level: 'warn', msg: 'slow' }, { ts: 101, level: 'error', msg: 'boom' }]);`),
      t('defaults to info', `${has('createLogger')}
        const out = [];
        const log = mod.createLogger({ sink: (e) => out.push(e), now: () => 5 });
        log.debug('hidden'); log.info('shown');
        assert.deepStrictEqual(out, [{ ts: 5, level: 'info', msg: 'shown' }]);`),
      t('child loggers add context', `${has('createLogger')}
        const out = [];
        const log = mod.createLogger({ level: 'debug', sink: (e) => out.push(e), base: { service: 'api' }, now: () => 1 });
        const req = log.child({ reqId: 'r-9' });
        const user = req.child({ userId: 42 });
        user.debug('loaded cart', { items: 3 });
        log.info('tick');
        assert.deepStrictEqual(out, [
          { service: 'api', reqId: 'r-9', userId: 42, items: 3, ts: 1, level: 'debug', msg: 'loaded cart' },
          { service: 'api', ts: 1, level: 'info', msg: 'tick' },
        ]);`),
      t('reserved fields win', `${has('createLogger')}
        const out = [];
        const log = mod.createLogger({ sink: (e) => out.push(e), base: { level: 'fake' }, now: () => 7 });
        log.error('real', { msg: 'spoofed', ts: 0 });
        assert.deepStrictEqual(out, [{ level: 'error', msg: 'real', ts: 7 }]);`),
    ],
    hints: ['Write one `write(level)` factory that returns a method.', '`child` can just call `createLogger` again with a merged base.', 'Put `ts`, `level`, and `msg` last in the object literal so they win.'],
    explanation: 'A child logger is how request ids end up on every line without anyone remembering to pass them. Injecting `now` and `sink` keeps the logger testable, and putting the reserved fields last means a stray `msg` field in data can never disguise what a line is.',
    skills: ['observability', 'closures'],
  }),
  codeEx({
    slug: 'redact-fix',
    title: 'Ticket: tokens leaked into the logs',
    prompt:
      'Ticket #651 (security): an access token showed up in the logs under `req.headers.Authorization`, and an API key under `user.apiToken`. The current `redact` only checks a few exact top-level keys.\n\n' +
      'Fix `redact(entry)` so it returns a deep copy where, **at any depth** (inside nested objects and arrays), the value of every key is replaced with `"[REDACTED]"` when the key, lowercased, contains `password`, `token`, or `secret`, or equals `authorization` or `cookie`. Do not mutate `entry`.',
    starter: code`
      const SECRET_KEYS = ['password', 'token', 'authorization'];

      export function redact(entry) {
        const out = { ...entry };
        for (const key of SECRET_KEYS) {
          if (key in out) out[key] = '[REDACTED]';
        }
        return out;
      }
    `,
    solution: code`
      function isSecret(key) {
        const k = key.toLowerCase();
        return k.includes('password') || k.includes('token') || k.includes('secret') || k === 'authorization' || k === 'cookie';
      }

      export function redact(entry) {
        if (Array.isArray(entry)) return entry.map(redact);
        if (entry === null || typeof entry !== 'object') return entry;
        const out = {};
        for (const [key, value] of Object.entries(entry)) {
          out[key] = isSecret(key) ? '[REDACTED]' : redact(value);
        }
        return out;
      }
    `,
    tests: [
      t('nested headers and users', `${has('redact')}
        const entry = { msg: 'request', req: { method: 'GET', headers: { Authorization: 'Bearer abc', Accept: 'json' } }, user: { id: 7, apiToken: 'k-1' } };
        assert.deepStrictEqual(mod.redact(entry), { msg: 'request', req: { method: 'GET', headers: { Authorization: '[REDACTED]', Accept: 'json' } }, user: { id: 7, apiToken: '[REDACTED]' } });
        assert.equal(entry.req.headers.Authorization, 'Bearer abc', 'do not mutate the input');`),
      t('arrays and other secret names', `${has('redact')}
        const entry = { attempts: [{ password: 'p1', ok: false }, { newPassword: 'p2' }], Cookie: 'sid=1', clientSecret: 's', refresh_token: 'r', count: 2 };
        assert.deepStrictEqual(mod.redact(entry), { attempts: [{ password: '[REDACTED]', ok: false }, { newPassword: '[REDACTED]' }], Cookie: '[REDACTED]', clientSecret: '[REDACTED]', refresh_token: '[REDACTED]', count: 2 });`),
      t('non-secret values pass through', `${has('redact')}
        assert.deepStrictEqual(mod.redact({ a: null, b: [1, 'x'], c: { d: true }, author: 'Ada' }), { a: null, b: [1, 'x'], c: { d: true }, author: 'Ada' });`),
    ],
    hints: ['Write a recursive function that handles arrays, plain objects, and other values.', 'Check the lowercased key, not the exact spelling.', '`author` contains "auth" but is not `authorization`: use equality for that one.'],
    explanation: 'Secrets rarely sit at the top level of a log entry. They hide inside headers, nested users, and arrays of attempts, and they come in many spellings. A recursive, case-insensitive redactor applied to every entry before it is written is the only reliable defense.',
    format: 'debugging',
    skills: ['debugging', 'observability'],
  }),
  fnEx({
    slug: 'trace-request',
    title: 'One request\'s timeline',
    prompt:
      'Export `traceRequest(entries, reqId)`. Entries are `{ ts, reqId, msg }` and may be out of order (they came from several servers). Return the messages for `reqId` sorted by `ts` (keep the original order for equal timestamps), each formatted as `"+<ms since the first entry>ms <msg>"`. Return `[]` if there are none.',
    fn: 'traceRequest',
    cases: [
      { args: [[{ ts: 1012, reqId: 'r1', msg: 'db query' }, { ts: 1000, reqId: 'r1', msg: 'start' }, { ts: 1005, reqId: 'r2', msg: 'start' }, { ts: 1450, reqId: 'r1', msg: 'payment call' }, { ts: 1460, reqId: 'r1', msg: 'done' }], 'r1'], expect: ['+0ms start', '+12ms db query', '+450ms payment call', '+460ms done'] },
      { args: [[{ ts: 5, reqId: 'a', msg: 'x' }, { ts: 5, reqId: 'a', msg: 'y' }], 'a'], expect: ['+0ms x', '+0ms y'] },
      { args: [[{ ts: 5, reqId: 'a', msg: 'x' }], 'zzz'], expect: [] },
    ],
    starter: S('traceRequest(entries, reqId)'),
    solution: code`
      export function traceRequest(entries, reqId) {
        const mine = entries.filter((e) => e.reqId === reqId).sort((a, b) => a.ts - b.ts);
        if (mine.length === 0) return [];
        const start = mine[0].ts;
        return mine.map((e) => '+' + (e.ts - start) + 'ms ' + e.msg);
      }
    `,
    hints: ['Filter first, then sort a copy by `ts`. `Array.prototype.sort` is stable.', 'After sorting, the first entry\'s `ts` is the zero point: each line is `"+" + (e.ts - start) + "ms " + e.msg`.'],
    explanation: 'A request id stitches together lines from many machines into one story, and relative times show where the request spent its time. In the first case the 438 ms gap before "payment call" is the obvious place to look for a slow request.',
    skills: ['observability', 'data-transformation'],
    reviewOf: ref(M, 'logging-strategies', 'explain-failures'),
  }),
  fnEx({
    slug: 'first-divergence',
    title: 'Diff a good run against a bad run',
    prompt:
      'Comparing the logs of a working run and a failing run often shows exactly where they part ways. Export `firstLogDivergence(goodLines, badLines)`.\n\n' +
      '- Each line starts with a timestamp token and a space, like `"10:00:01.120 loaded 3 items"`. Ignore that first token when comparing.\n' +
      '- Return `{ index, good, bad }` for the first index where the remaining text differs, using `null` for a side that has run out of lines. `good` and `bad` are the texts **without** the timestamp.\n' +
      '- Return `null` if both runs match completely.',
    fn: 'firstLogDivergence',
    cases: [
      { args: [['10:00:01.000 start', '10:00:01.020 loaded 3 items', '10:00:01.050 applied coupon SAVE10', '10:00:01.090 total 81.00'], ['11:42:07.000 start', '11:42:07.031 loaded 3 items', '11:42:07.060 coupon SAVE10 expired', '11:42:07.070 total 90.00']], expect: { index: 2, good: 'applied coupon SAVE10', bad: 'coupon SAVE10 expired' } },
      { args: [['1 a', '2 b'], ['9 a']], expect: { index: 1, good: 'b', bad: null } },
      { args: [['1 a'], ['5 a', '6 extra']], expect: { index: 1, good: null, bad: 'extra' } },
      { args: [['1 a b c', '2 d'], ['7 a b c', '8 d']], expect: null },
    ],
    starter: S('firstLogDivergence(goodLines, badLines)'),
    solution: code`
      const strip = (line) => line.slice(line.indexOf(' ') + 1);

      export function firstLogDivergence(goodLines, badLines) {
        const n = Math.max(goodLines.length, badLines.length);
        for (let i = 0; i < n; i++) {
          const good = i < goodLines.length ? strip(goodLines[i]) : null;
          const bad = i < badLines.length ? strip(badLines[i]) : null;
          if (good !== bad) return { index: i, good, bad };
        }
        return null;
      }
    `,
    hints: ['Strip everything up to and including the first space.', 'Loop to the longer length so a missing line counts as a difference.'],
    explanation: 'Timestamps always differ between runs, so they must be ignored, but everything after them should match until the runs take different paths. The first divergence is usually one step after the real cause: here the coupon had expired, which a log of the coupon\'s expiry date would confirm.',
    skills: ['debugging', 'observability'],
  }),
  codeEx({
    slug: 'format-log-fix',
    title: 'Ticket: logs say [object Object]',
    prompt:
      'Ticket #660: every log line from the cart service reads like `cart updated [object Object]`, and error lines read `save failed {}`.\n\n' +
      'Fix `formatLog(msg, data)`:\n\n' +
      '- `data` is `undefined`: return `msg`.\n' +
      '- `data` is a string: return `msg + " " + data`.\n' +
      '- `data` is an `Error`: return `msg + " " + name + ": " + message`.\n' +
      '- Anything else: return `msg + " " + JSON.stringify(data)`.',
    starter: code`
      export function formatLog(msg, data) {
        if (data instanceof Error) return msg + ' ' + JSON.stringify(data);
        return msg + ' ' + data;
      }
    `,
    solution: code`
      export function formatLog(msg, data) {
        if (data === undefined) return msg;
        if (typeof data === 'string') return msg + ' ' + data;
        if (data instanceof Error) return msg + ' ' + data.name + ': ' + data.message;
        return msg + ' ' + JSON.stringify(data);
      }
    `,
    tests: [
      t('objects become JSON', `${has('formatLog')}
        assert.equal(mod.formatLog('cart updated', { id: 7, items: 2 }), 'cart updated {"id":7,"items":2}');
        assert.equal(mod.formatLog('ids', [1, 2]), 'ids [1,2]');
        assert.equal(mod.formatLog('count', 3), 'count 3');`),
      t('errors show name and message', `${has('formatLog')}
        assert.equal(mod.formatLog('save failed', new RangeError('id too large')), 'save failed RangeError: id too large');`),
      t('strings and missing data', `${has('formatLog')}
        assert.equal(mod.formatLog('user', 'ada'), 'user ada');
        assert.equal(mod.formatLog('tick'), 'tick');`),
    ],
    hints: ['String concatenation calls `toString()`, which gives `[object Object]` for plain objects.', '`JSON.stringify` of an Error is `{}` because its fields are not enumerable.'],
    explanation: 'Concatenating an object calls its `toString`, which for plain objects is the useless `[object Object]`. Errors need special handling because `JSON.stringify` skips their non-enumerable `name` and `message`. Both bugs destroy evidence silently, which is why they survive so long in real code.',
    format: 'debugging',
    skills: ['debugging', 'observability'],
  }),
  parsonsEx({
    slug: 'parsons-child-logger',
    title: 'Log with request context',
    prompt: 'Arrange a handler that creates a child logger with the request id, logs the start, does the work, and logs the result with its duration. `log`, `now`, and `loadOrder` are provided.',
    lines: [
      'async function handle(req, { log, now, loadOrder }) {',
      '  const reqLog = log.child({ reqId: req.id });',
      '  const started = now();',
      "  reqLog.info('order lookup start', { orderId: req.params.id });",
      '  const order = await loadOrder(req.params.id);',
      "  reqLog.info('order lookup done', { found: Boolean(order), ms: now() - started });",
      '  return order;',
      '}',
    ],
    distractors: ["  console.log('here');"],
    hints: ['The child logger must exist before the first log line uses it.', 'The duration needs a start time recorded before the work.'],
    explanation: 'The child logger attaches `reqId` to both lines, so they can be found together among thousands of others. Recording the start before the `await` lets the second line report the duration, and logging `found` records the decision, not just that the code ran.',
    skills: ['observability'],
  }),
  spotEx({
    slug: 'spot-level-inverted',
    title: 'Production is full of debug noise',
    prompt: 'With the threshold set to `"warn"`, `shouldLog("debug", "warn")` returns `true` and `shouldLog("error", "warn")` returns `false`. Click the line that causes it.',
    code: code`
      const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
      function shouldLog(level, threshold) {
        return LEVELS[level] <= LEVELS[threshold];
      }`,
    bugLines: [3],
    hints: ['Should a higher-numbered level pass or fail the check?'],
    explanation: 'A line should be written when its level is at or **above** the threshold: `LEVELS[level] >= LEVELS[threshold]`. The inverted comparison prints everything below the threshold and hides the errors you most need.',
    skills: ['debugging', 'observability'],
  }),
  matchEx({
    slug: 'match-log-levels',
    title: 'Pick the level',
    prompt: 'Match each log message with the level it belongs at.',
    pairs: [
      ['`cache miss for user:7, loading from db`', 'debug'],
      ['`server listening on port 8080`', 'info'],
      ['`payment provider slow (2.4s), retried once and succeeded`', 'warn'],
      ['`could not charge order 881: card_expired`', 'error'],
    ],
    hints: ['Ask: would someone need to act on this, and would you want it in production?'],
    explanation: 'Debug is detail for investigations, info marks normal milestones, warn flags something unusual that was handled, and error marks a failure someone needs to look at. Consistent levels make thresholds and alerts trustworthy.',
  }),
  fnEx({
    slug: 'explain-failures',
    title: 'Challenge: summarize failed requests',
    difficulty: 3,
    prompt:
      'Export `explainFailures(entries)`. Entries are `{ ts, reqId, level, msg }`, possibly out of order. Sort them by `ts` (stable) first.\n\n' +
      'For every `reqId` that has at least one `error` entry, produce `{ reqId, error, lastStep, durationMs }`:\n\n' +
      '- `error`: the `msg` of its first error entry.\n' +
      '- `lastStep`: the `msg` of its last non-error entry **before** that error, or `null` if there is none.\n' +
      '- `durationMs`: the first error\'s `ts` minus the `ts` of the request\'s first entry.\n\n' +
      'Return the summaries sorted by the time of their first error.',
    fn: 'explainFailures',
    cases: [
      {
        args: [[
          { ts: 120, reqId: 'b', level: 'info', msg: 'start' },
          { ts: 100, reqId: 'a', level: 'info', msg: 'start' },
          { ts: 130, reqId: 'a', level: 'debug', msg: 'loaded cart' },
          { ts: 400, reqId: 'a', level: 'error', msg: 'payment timeout' },
          { ts: 410, reqId: 'a', level: 'error', msg: 'rollback failed' },
          { ts: 150, reqId: 'b', level: 'info', msg: 'done' },
          { ts: 160, reqId: 'c', level: 'error', msg: 'bad request body' },
          { ts: 300, reqId: 'b', level: 'warn', msg: 'late callback' },
        ]],
        expect: [
          { reqId: 'c', error: 'bad request body', lastStep: null, durationMs: 0 },
          { reqId: 'a', error: 'payment timeout', lastStep: 'loaded cart', durationMs: 300 },
        ],
      },
      { args: [[{ ts: 1, reqId: 'x', level: 'info', msg: 'ok' }]], expect: [] },
      { args: [[{ ts: 9, reqId: 'x', level: 'error', msg: 'second' }, { ts: 5, reqId: 'x', level: 'warn', msg: 'retrying' }, { ts: 1, reqId: 'x', level: 'info', msg: 'start' }]], expect: [{ reqId: 'x', error: 'second', lastStep: 'retrying', durationMs: 8 }] },
    ],
    starter: S('explainFailures(entries)'),
    solution: code`
      export function explainFailures(entries) {
        const sorted = [...entries].sort((a, b) => a.ts - b.ts);
        const byReq = new Map();
        for (const e of sorted) {
          if (!byReq.has(e.reqId)) byReq.set(e.reqId, { reqId: e.reqId, start: e.ts, last: null, failure: null });
          const r = byReq.get(e.reqId);
          if (r.failure) continue;
          if (e.level === 'error') r.failure = { reqId: e.reqId, error: e.msg, lastStep: r.last, durationMs: e.ts - r.start, at: e.ts };
          else r.last = e.msg;
        }
        return [...byReq.values()]
          .filter((r) => r.failure)
          .map((r) => r.failure)
          .sort((a, b) => a.at - b.at)
          .map(({ at, ...rest }) => rest);
      }
    `,
    hints: ['Sort once, then walk the entries keeping per-request state in a `Map`.', 'Track the last non-error message seen so far; freeze it when the first error arrives.', 'Remember when each first error happened so you can sort the summaries.'],
    explanation: 'The last step before an error is often the best single clue: "payment timeout after loaded cart" points at the payment call, not the cart. Producing this summary from raw logs is what you do by hand in an incident; writing it once as code makes it repeatable.',
    skills: ['observability', 'data-transformation'],
  }),
]);

// ---------- Lesson 2: bisection ----------

const bisection = lesson('bisection', 'Bisection', `
## Halve the search space on every test

**Bisection** finds the first bad item in an ordered list by testing the middle and throwing away the half that cannot contain the answer. With 1,000 commits between "worked last week" and "broken today", you need about 10 tests instead of 1,000. The same technique works on anything ordered:

- **History**: commits, deploys, dependency versions (git bisect does this for commits).
- **Input**: rows of a failing import, items in a list, characters of a string.
- **Configuration**: half of the feature flags on, half off.
- **Code**: comment out half a function, or log between steps (the bracketing from the previous lesson).

Bisection needs a **monotonic predicate**: everything before the first bad item is good and everything from it on is bad. When that holds, the answer is always inside \`[lo, hi]\`, and each test shrinks the range.

### Worked example: first bad build

\`\`\`js
function firstBad(n, isBad) {
  let lo = 0;
  let hi = n;              // n means "none are bad"
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (isBad(mid)) hi = mid;      // mid might be the first bad one: keep it
    else lo = mid + 1;             // mid is good: the answer is after it
  }
  return lo === n ? -1 : lo;
}
\`\`\`

The answer always stays in \`[lo, hi]\`. When \`mid\` is bad, it could itself be the first bad build, so \`hi = mid\` keeps it. When \`mid\` is good, everything up to it is good, so \`lo = mid + 1\`. The loop ends when \`lo === hi\`, which is the answer. Builds 0 to 99 with the first bad at 37: tests 50 (bad), 25 (good), 38 (bad), 32 (good), 35 (good), 37 (bad), 36 (good), and then \`lo = hi = 37\`.

### Common mistakes

- \`hi = mid - 1\` after a bad result, which can skip the first bad item.
- Forgetting \`Math.floor\`, so \`mid\` is 2.5 and \`list[mid]\` is \`undefined\`.
- Bisecting a flaky test. One false "good" sends the search into the wrong half. Rerun each test several times, or fix the flakiness first.
- Untestable points (a commit that does not build). Skip them and test a neighbor instead of guessing.
`, [
  quiz({
    slug: 'quiz-bisect-count',
    prompt: 'A bug appeared somewhere in the last 1,000 commits. Each test run takes 5 minutes. About how many runs does bisection need in the worst case?',
    options: ['10', '100', '500', '1,000'],
    answer: 0,
    hints: ['How many times can you halve 1,000 before reaching 1?'],
    explanation: 'Each test halves the candidates: 1,000, 500, 250, 125, 63, 32, 16, 8, 4, 2, 1. That is 10 tests, since 2 to the 10th is 1,024, so about 50 minutes instead of days of checking commits one by one.',
  }),
  outputEx({
    slug: 'output-bisect-trace',
    title: 'Trace a bisection',
    prompt: 'The first bad build is 37. Predict exactly what this bisection prints.',
    code: code`
      const isBad = (i) => i >= 37;
      let lo = 0;
      let hi = 100;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        const bad = isBad(mid);
        console.log('test ' + mid + ': ' + (bad ? 'bad' : 'good'));
        if (bad) hi = mid;
        else lo = mid + 1;
      }
      console.log('first bad: ' + lo);
    `,
    hints: ['Start with mid = 50. After a bad result, hi becomes mid; after a good one, lo becomes mid + 1.'],
    explanation: 'The range `[lo, hi]` shrinks from [0, 100] to [0, 50], [26, 50], [26, 38], [33, 38], [36, 38], [36, 37], then [37, 37]. Seven tests find the first bad build among 100, and `lo` ends exactly on it.',
  }),
  stepsEx({
    slug: 'worked-bisect-deps',
    title: 'Which dependency upgrade broke the build?',
    prompt: 'After upgrading a date library from 2.0.0 to 2.8.0, a test fails. Versions in between: 2.1.0, 2.2.0, 2.3.0, 2.4.0, 2.5.0, 2.6.0, 2.7.0.',
    steps: [
      { text: 'You know 2.0.0 is good and 2.8.0 is bad. There are 7 untested versions between them.',
        question: 'Which version do you test first?', options: ['2.4.0, the middle', '2.1.0, the oldest', '2.7.0, the newest'], answer: 0 },
      { text: 'Testing the middle splits the 7 candidates into 3 below and 3 above. 2.4.0 passes, so 2.0.0 to 2.4.0 are all good.',
        question: 'Which range is left, and what do you test?', options: ['2.5.0 to 2.8.0; test 2.6.0', '2.1.0 to 2.4.0; test 2.2.0', '2.5.0 to 2.8.0; test 2.5.0'], answer: 0 },
      { text: 'The first bad version is now 2.5.0, 2.6.0, 2.7.0, or 2.8.0. Testing 2.6.0 fails, so the first bad version is 2.5.0 or 2.6.0.',
        question: 'What is the last test?', options: ['Test 2.5.0: if it fails it is the first bad, otherwise 2.6.0 is', 'Test 2.7.0 again to be sure it really fails before you test anything else', 'Test 2.4.0 again'], answer: 0 },
      { text: '2.5.0 passes, so 2.6.0 is the first bad version. Three tests instead of seven. Now read only the 2.6.0 changelog, which mentions "parse() now returns UTC by default". That is a precise lead for the failing test.' },
    ],
    hints: ['Always test the middle of the versions that are still unknown.'],
    explanation: 'Bisection turned "something in eight releases" into one changelog entry. The final answer is the boundary between the last good and the first bad version, and every test moved one side of that boundary.',
  }),
  fnEx({
    slug: 'max-bisect-steps',
    title: 'How many tests?',
    difficulty: 1,
    prompt: 'Export `maxBisectSteps(n)`: the worst-case number of tests bisection needs to identify one item among `n` candidates (`n >= 1`). It is the smallest `k` with `2 ** k >= n`, so 1 candidate needs 0 tests.',
    fn: 'maxBisectSteps',
    cases: [
      { args: [1], expect: 0 },
      { args: [2], expect: 1 },
      { args: [8], expect: 3 },
      { args: [1000], expect: 10 },
      { args: [1024], expect: 10 },
      { args: [1025], expect: 11 },
    ],
    starter: S('maxBisectSteps(n)'),
    solution: code`
      export function maxBisectSteps(n) {
        let k = 0;
        while (2 ** k < n) k++;
        return k;
      }
    `,
    hints: ['Count how many doublings of 1 it takes to reach at least `n`.'],
    explanation: 'Each test halves the candidates, so k tests can tell apart up to 2 to the k items. A loop avoids floating-point surprises from `Math.log2` on exact powers of two. Knowing the number up front tells you whether bisection is worth setting up: 20 tests cover a million candidates.',
  }),
  codeEx({
    slug: 'first-bad',
    title: 'Bisect over a predicate',
    prompt:
      'Export `firstBad(n, isBad)` that returns the smallest index in `0 .. n - 1` for which `isBad(index)` is `true`, or `-1` if none is.\n\n' +
      'Assume the predicate is monotonic (once true, true for every later index). Use bisection: the tests check that you call `isBad` at most `Math.ceil(Math.log2(n + 1))` times.',
    starter: S('firstBad(n, isBad)'),
    solution: code`
      export function firstBad(n, isBad) {
        let lo = 0;
        let hi = n;
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (isBad(mid)) hi = mid;
          else lo = mid + 1;
        }
        return lo === n ? -1 : lo;
      }
    `,
    tests: [
      t('finds every possible boundary', `${has('firstBad')}
        for (let n = 1; n <= 40; n++) {
          for (let first = 0; first <= n; first++) {
            const got = mod.firstBad(n, (i) => i >= first);
            assert.equal(got, first === n ? -1 : first, 'n=' + n + ', first bad=' + first);
          }
        }`),
      t('uses logarithmically many tests', `${has('firstBad')}
        for (const [n, first] of [[1000, 637], [1000000, 4242], [1024, 1023]]) {
          let calls = 0;
          const got = mod.firstBad(n, (i) => { calls++; return i >= first; });
          assert.equal(got, first);
          assert.ok(calls <= Math.ceil(Math.log2(n + 1)), 'n=' + n + ': used ' + calls + ' calls');
        }`),
      t('never tests out of range', `${has('firstBad')}
        mod.firstBad(10, (i) => { assert.ok(Number.isInteger(i) && i >= 0 && i < 10, 'tested index ' + i); return false; });`),
    ],
    hints: ['Keep the answer inside `[lo, hi]`, using `hi = n` to mean "none".', 'If `mid` is bad, it may be the answer: `hi = mid`. If good: `lo = mid + 1`.'],
    explanation: 'The invariant "the answer is in [lo, hi]" drives every line: a bad mid keeps itself as a candidate, a good mid eliminates itself and everything before it. Using `n` as the "none bad" sentinel means you never have to test an index that might not exist.',
    skills: ['debugging'],
  }),
  codeEx({
    slug: 'bisect-versions',
    title: 'Bisect a version list',
    prompt:
      'Export `bisectVersions(versions, isBad)`. `versions` is ordered oldest to newest. The first version is known good and the last is known bad, so **do not test them**.\n\n' +
      'Return `{ lastGood, firstBad, tested }`, where `lastGood` and `firstBad` are adjacent versions and `tested` lists the versions you passed to `isBad`, in order. Always test the middle of the unknown range: `Math.floor((goodIndex + badIndex) / 2)`. Throw an `Error` if there are fewer than 2 versions.',
    starter: S('bisectVersions(versions, isBad)'),
    solution: code`
      export function bisectVersions(versions, isBad) {
        if (versions.length < 2) throw new Error('need a known-good and a known-bad version');
        let good = 0;
        let bad = versions.length - 1;
        const tested = [];
        while (bad - good > 1) {
          const mid = Math.floor((good + bad) / 2);
          tested.push(versions[mid]);
          if (isBad(versions[mid])) bad = mid;
          else good = mid;
        }
        return { lastGood: versions[good], firstBad: versions[bad], tested };
      }
    `,
    tests: [
      t('finds the breaking release', `${has('bisectVersions')}
        const versions = ['2.0.0', '2.1.0', '2.2.0', '2.3.0', '2.4.0', '2.5.0', '2.6.0', '2.7.0', '2.8.0'];
        const badFrom = versions.indexOf('2.6.0');
        const out = mod.bisectVersions(versions, (v) => versions.indexOf(v) >= badFrom);
        assert.deepStrictEqual(out, { lastGood: '2.5.0', firstBad: '2.6.0', tested: ['2.4.0', '2.6.0', '2.5.0'] });`),
      t('adjacent endpoints need no tests', `${has('bisectVersions')}
        const out = mod.bisectVersions(['a', 'b'], () => { throw new Error('should not test'); });
        assert.deepStrictEqual(out, { lastGood: 'a', firstBad: 'b', tested: [] });`),
      t('never tests the known endpoints', `${has('bisectVersions')}
        const versions = Array.from({ length: 50 }, (_, i) => 'v' + i);
        for (let first = 1; first < 50; first++) {
          const out = mod.bisectVersions(versions, (v) => { assert.ok(v !== 'v0' && v !== 'v49', 'tested an endpoint'); return Number(v.slice(1)) >= first; });
          assert.equal(out.firstBad, 'v' + first);
          assert.equal(out.lastGood, 'v' + (first - 1));
        }`),
      t('rejects too few versions', `${has('bisectVersions')}
        assert.throws(() => mod.bisectVersions(['only'], () => true), Error);`),
    ],
    hints: ['Track the index of the last known good and the first known bad.', 'Loop while they are more than one apart.'],
    explanation: 'With both endpoints known, the search keeps a good index and a bad index and moves one of them to the middle each time. The `tested` list is your bisect log: it is what you would paste into a bug report to show how the culprit was found.',
    skills: ['debugging'],
    reviewOf: ref(M, 'bisection', 'bisect-with-skips'),
  }),
  codeEx({
    slug: 'blame-build-fix',
    title: 'Ticket: bisect blamed a good build',
    prompt:
      'Ticket #707: the team\'s bisect helper sometimes blames a build that passes when tested by hand.\n\n' +
      'Fix `blameBuild(n, isBad)`. Builds are numbered `0 .. n - 1`, the last build is always bad, and the predicate is monotonic. Return the index of the first bad build.',
    starter: code`
      export function blameBuild(n, isBad) {
        let lo = 0;
        let hi = n - 1;
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (isBad(mid)) hi = mid - 1;
          else lo = mid + 1;
        }
        return lo;
      }
    `,
    solution: code`
      export function blameBuild(n, isBad) {
        let lo = 0;
        let hi = n - 1;
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (isBad(mid)) hi = mid;
          else lo = mid + 1;
        }
        return lo;
      }
    `,
    tests: [
      t('every boundary position', `${has('blameBuild')}
        for (let n = 1; n <= 30; n++) {
          for (let first = 0; first < n; first++) {
            assert.equal(mod.blameBuild(n, (i) => i >= first), first, 'n=' + n + ', first bad=' + first);
          }
        }`),
      t('the reported case', `${has('blameBuild')}
        assert.equal(mod.blameBuild(10, (i) => i >= 7), 7);`),
      t('uses a logarithmic number of checks', `${has('blameBuild')}
        let calls = 0;
        assert.equal(mod.blameBuild(1000000, (i) => { calls++; return i >= 123457; }), 123457);
        assert.ok(calls <= 21, 'expected about log2(n) checks, got ' + calls);`),
    ],
    hints: ['When `mid` is bad, could `mid` itself be the first bad build?', 'Keep the first bad build inside `[lo, hi]`: on a bad `mid` set `hi = mid`, not `mid - 1`; on a good one set `lo = mid + 1`.'],
    explanation: '`hi = mid - 1` throws away `mid` even though a bad `mid` might be the first bad build, so the search can end on the good build just before it. Keeping `hi = mid` preserves the invariant that the answer is inside `[lo, hi]`.',
    format: 'debugging',
    skills: ['debugging'],
  }),
  codeEx({
    slug: 'find-bad-record',
    title: 'Find the record that breaks the import',
    prompt:
      'A 10,000-row import fails, and you know exactly one record causes it. Export `findBadRecord(records, importFails)`, where `importFails(subset)` returns `true` when importing that array fails.\n\n' +
      'Halve the range: test the first half of the current range; if it fails, keep that half, otherwise keep the second half. Return the **index** (in `records`) of the bad record. Do not call `importFails` on a range of size 1, and use at most `Math.ceil(Math.log2(records.length))` calls.',
    starter: S('findBadRecord(records, importFails)'),
    solution: code`
      export function findBadRecord(records, importFails) {
        let lo = 0;
        let hi = records.length;
        while (hi - lo > 1) {
          const mid = Math.floor((lo + hi) / 2);
          if (importFails(records.slice(lo, mid))) hi = mid;
          else lo = mid;
        }
        return lo;
      }
    `,
    tests: [
      t('finds the bad row in a big import', `${has('findBadRecord')}
        const rows = Array.from({ length: 10000 }, (_, i) => ({ id: i, email: 'u' + i + '@x.io' }));
        rows[6173].email = null;
        let calls = 0;
        const fails = (subset) => { calls++; return subset.some((r) => r.email === null); };
        assert.equal(mod.findBadRecord(rows, fails), 6173);
        assert.ok(calls <= 14, 'used ' + calls + ' calls');`),
      t('every position in a small list', `${has('findBadRecord')}
        for (let n = 1; n <= 20; n++) for (let bad = 0; bad < n; bad++) {
          const rows = Array.from({ length: n }, (_, i) => i);
          assert.equal(mod.findBadRecord(rows, (s) => { assert.ok(s.length >= 1); return s.includes(bad); }), bad, 'n=' + n + ' bad=' + bad);
        }`),
      t('call budget holds everywhere, and one record needs no test', `${has('findBadRecord')}
        const rows = Object.freeze(Array.from({ length: 1000 }, (_, i) => i));
        for (let bad = 0; bad < 1000; bad += 37) {
          let calls = 0;
          assert.equal(mod.findBadRecord(rows, (s) => { calls++; return s.includes(bad); }), bad, 'bad=' + bad);
          assert.ok(calls <= 10, 'bad=' + bad + ': used ' + calls + ' calls, the budget is 10');
        }
        let single = 0;
        assert.equal(mod.findBadRecord(['only'], () => { single++; return true; }), 0);
        assert.equal(single, 0, 'a range of size 1 must not be tested');`),
    ],
    hints: ['Keep a half-open range `[lo, hi)` that contains the bad record.', 'Test `records.slice(lo, mid)`; if it does not fail, the record is in `[mid, hi)`.'],
    explanation: 'Because exactly one record is guilty, one test tells you which half it is in, so 10,000 rows need at most 14 imports. If more than one record could be involved, this simple halving breaks down and you need a reducer like `ddmin` from the first module.',
    skills: ['debugging'],
  }),
  codeEx({
    slug: 'first-bad-flaky',
    title: 'Bisect a flaky test',
    prompt:
      'A flaky test can pass on a bad build, which sends bisection into the wrong half. Export `firstBadFlaky(n, run, retries)`.\n\n' +
      '- Builds are `0 .. n - 1`; the last build is known bad and is not tested.\n' +
      '- To test build `i`, call `run(i)` up to `retries` times. `run` returns `true` for a pass and `false` for a failure. The build is bad as soon as one run fails (stop running it then); it is good only if all `retries` runs pass.\n' +
      '- Bisect as in `firstBad`. Return `{ index, runs }`: the first bad build and the total number of `run` calls.',
    starter: S('firstBadFlaky(n, run, retries)'),
    solution: code`
      export function firstBadFlaky(n, run, retries) {
        let runs = 0;
        const isBad = (i) => {
          for (let k = 0; k < retries; k++) {
            runs++;
            if (!run(i)) return true;
          }
          return false;
        };
        let lo = 0;
        let hi = n - 1;
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (isBad(mid)) hi = mid;
          else lo = mid + 1;
        }
        return { index: lo, runs };
      }
    `,
    tests: [
      t('retries catch an intermittent failure', `${has('firstBadFlaky')}
        // Builds from 40 on are broken, but the test only fails on every third run of a broken build.
        const counts = new Map();
        const run = (i) => { const c = (counts.get(i) ?? 0) + 1; counts.set(i, c); return i < 40 || c % 3 !== 0; };
        const out = mod.firstBadFlaky(100, run, 3);
        assert.equal(out.index, 40);
        const total = [...counts.values()].reduce((a, b) => a + b, 0);
        assert.equal(out.runs, total, 'runs must count every call to run');
        assert.ok(!counts.has(99), 'the last build is known bad and should not be tested');`),
      t('stops running a build after its first failure', `${has('firstBadFlaky')}
        const counts = new Map();
        const out = mod.firstBadFlaky(16, (i) => { counts.set(i, (counts.get(i) ?? 0) + 1); return i < 5; }, 4);
        assert.equal(out.index, 5);
        for (const [i, c] of counts) assert.equal(c, i < 5 ? 4 : 1, 'build ' + i + ' ran ' + c + ' times');`),
      t('one retry behaves like plain bisection', `${has('firstBadFlaky')}
        const out = mod.firstBadFlaky(8, (i) => i < 3, 1);
        assert.deepStrictEqual(out, { index: 3, runs: 3 });`),
    ],
    hints: ['Wrap the retries in an `isBad(i)` helper that counts runs.', 'Return early from the retry loop on the first failure.'],
    explanation: 'Retrying turns a 1-in-3 failure into a 70% chance of detection with 3 runs. Stopping at the first failure saves time, because a single failure is proof the build is bad. A good result is only "probably good", which is why fixing flakiness first is often the better move.',
    skills: ['debugging', 'testing'],
  }),
  parsonsEx({
    slug: 'parsons-first-bad',
    title: 'Bisection loop',
    prompt: 'Arrange `firstBad(n, isBad)` so it returns the first bad index, or `-1` if none is bad.',
    lines: [
      'function firstBad(n, isBad) {',
      '  let lo = 0;',
      '  let hi = n;',
      '  while (lo < hi) {',
      '    const mid = Math.floor((lo + hi) / 2);',
      '    if (isBad(mid)) hi = mid;',
      '    else lo = mid + 1;',
      '  }',
      '  return lo === n ? -1 : lo;',
      '}',
    ],
    distractors: ['    if (isBad(mid)) hi = mid - 1;'],
    hints: ['A bad `mid` might be the answer itself.'],
    explanation: 'The range `[lo, hi]` always contains the answer, with `hi = n` meaning "none". A bad `mid` stays a candidate (`hi = mid`), and a good one is excluded (`lo = mid + 1`). The distractor can skip past the first bad index.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-mid-float',
    title: 'Bisect crashes on the first step',
    prompt: 'With four versions `[{ build: 1 }, { build: 2 }, { build: 3 }, { build: 4 }]` and `isBad = (v) => v.build >= 3`, this throws `TypeError: Cannot read properties of undefined (reading \'build\')`. Click the line that causes it.',
    code: code`
      function firstBadVersion(versions, isBad) {
        let lo = 0;
        let hi = versions.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) / 2;
          if (isBad(versions[mid])) hi = mid;
          else lo = mid + 1;
        }
        return versions[lo];
      }`,
    bugLines: [5],
    hints: ['What is `(0 + 3) / 2`?'],
    explanation: 'The crash surfaces inside `isBad` on line 6, but line 5 causes it: `(0 + 3) / 2` is 1.5, and `versions[1.5]` is `undefined`. Use `Math.floor((lo + hi) / 2)`.',
    skills: ['debugging'],
  }),
  fillEx({
    slug: 'fill-bisect',
    title: 'Complete the bisection',
    prompt: 'Fill the blanks so the loop finds the first bad index.',
    template: 'while (lo < hi) {\n  const mid = Math.___((lo + hi) / 2);\n  if (isBad(mid)) hi = ___;\n  else lo = ___;\n}',
    blanks: [['floor'], ['mid'], ['mid + 1', 'mid+1', '1 + mid']],
    hints: ['A bad mid may be the answer; a good mid cannot be.'],
    explanation: '`Math.floor` keeps `mid` a whole index. A bad result keeps `mid` in range with `hi = mid`, and a good one moves past it with `lo = mid + 1`, so the range always shrinks and always contains the answer.',
  }),
  matchEx({
    slug: 'match-bisect-targets',
    title: 'What can you bisect?',
    prompt: 'Match each situation with what you would bisect over.',
    pairs: [
      ['It worked last Tuesday; it fails on main today', 'The commits between the two'],
      ['A 20,000-row CSV import crashes', 'The rows of the file'],
      ['Turning on our 16 new feature flags broke checkout', 'Which flags are enabled'],
      ['Upgrading a library from 3.0 to 3.9 broke a test', 'The released library versions'],
      ['A 200-line function returns a wrong value', 'Steps in the function, logged in between'],
    ],
    hints: ['Look for an ordered sequence with a known good end and a known bad end.'],
    explanation: 'Anything you can order and test can be bisected: history, input, configuration, versions, or the steps inside one function. Recognizing the ordered dimension in a bug is often the moment it becomes easy.',
  }),
  codeEx({
    slug: 'bisect-with-skips',
    title: 'Challenge: bisect with untestable commits',
    difficulty: 3,
    prompt:
      'Some commits cannot be tested (they do not build). Export `bisectWithSkips(n, test)`. Commits are `0 .. n - 1`; commit 0 is known good and commit `n - 1` is known bad, and neither is tested. `test(i)` returns `"good"`, `"bad"`, or `"skip"`.\n\n' +
      '- Keep `good` and `bad` indexes and a set of skipped commits.\n' +
      '- While some commit strictly between `good` and `bad` is neither tested nor skipped: let `mid = Math.floor((good + bad) / 2)` and pick the untested, unskipped commit closest to `mid` inside the range, preferring the lower one on ties (check `mid`, then `mid - 1`, `mid + 1`, `mid - 2`, ...). Test it and update `good`, `bad`, or the skip set.\n' +
      '- When nothing is left to test: if `bad - good === 1`, return `{ firstBad: bad, candidates: [bad], tested }`. Otherwise every commit between them was skipped, so return `{ firstBad: null, candidates: [good + 1, ..., bad], tested }`.\n\n' +
      '`tested` lists every index passed to `test`, in order.',
    starter: S('bisectWithSkips(n, test)'),
    solution: code`
      export function bisectWithSkips(n, test) {
        let good = 0;
        let bad = n - 1;
        const skipped = new Set();
        const tested = [];
        const pick = () => {
          const mid = Math.floor((good + bad) / 2);
          for (let d = 0; d <= bad - good; d++) {
            for (const i of [mid - d, mid + d]) {
              if (i > good && i < bad && !skipped.has(i)) return i;
            }
          }
          return null;
        };
        for (let i = pick(); i !== null; i = pick()) {
          tested.push(i);
          const result = test(i);
          if (result === 'good') good = i;
          else if (result === 'bad') bad = i;
          else skipped.add(i);
        }
        if (bad - good === 1) return { firstBad: bad, candidates: [bad], tested };
        const candidates = [];
        for (let i = good + 1; i <= bad; i++) candidates.push(i);
        return { firstBad: null, candidates, tested };
      }
    `,
    tests: [
      t('no skips behaves like bisection', `${has('bisectWithSkips')}
        const out = mod.bisectWithSkips(10, (i) => (i >= 6 ? 'bad' : 'good'));
        assert.equal(out.firstBad, 6);
        assert.deepStrictEqual(out.candidates, [6]);
        assert.deepStrictEqual(out.tested, [4, 6, 5]);`),
      t('steps around a skipped commit', `${has('bisectWithSkips')}
        const skips = new Set([4]);
        const out = mod.bisectWithSkips(10, (i) => (skips.has(i) ? 'skip' : i >= 6 ? 'bad' : 'good'));
        assert.equal(out.firstBad, 6);
        assert.deepStrictEqual(out.tested, [4, 3, 6, 5]);`),
      t('ambiguous when the boundary is hidden by skips', `${has('bisectWithSkips')}
        const skips = new Set([5, 6]);
        const out = mod.bisectWithSkips(10, (i) => (skips.has(i) ? 'skip' : i >= 6 ? 'bad' : 'good'));
        assert.equal(out.firstBad, null);
        assert.deepStrictEqual(out.candidates, [5, 6, 7]);
        assert.equal(new Set(out.tested).size, out.tested.length, 'never test a commit twice');
        assert.ok(!out.tested.includes(0) && !out.tested.includes(9), 'do not test the known endpoints');`),
      t('exhaustive check against the true answer', `${has('bisectWithSkips')}
        for (let n = 2; n <= 14; n++) for (let first = 1; first < n; first++) {
          const skip = (i) => i % 3 === 1 && i !== first;
          const out = mod.bisectWithSkips(n, (i) => (skip(i) ? 'skip' : i >= first ? 'bad' : 'good'));
          assert.ok(out.candidates.includes(first), 'n=' + n + ' first=' + first + ': true culprit missing from candidates');
          if (out.firstBad !== null) assert.equal(out.firstBad, first);
        }`),
    ],
    hints: ['Write a `pick()` helper that searches outward from `mid` for a testable index strictly between `good` and `bad`.', 'A skip adds to the set but does not move `good` or `bad`.', 'When `pick()` returns null, decide between a single answer and a candidate range.'],
    explanation: 'Real histories contain broken commits. Testing a neighbor of the midpoint keeps the search nearly as fast, and when skips hide the exact boundary the honest answer is a short list of candidates, which is exactly what git bisect reports in the same situation.',
    skills: ['debugging'],
  }),
]);

export default module_(M, 'Logging & Bisection', [logging, bisection]);
