import { lesson, codeEx, quiz, outputEx, spotEx, reviewEx, code } from '../_lib.mjs';

// ---------- Lesson: error-causes (wave 15, A-13: `new Error(msg, { cause })`) ----------

export default lesson(
  'error-causes',
  'Error Causes: Wrap, Don\'t Replace',
  `
## Add context without losing the original

When a low-level error crosses a boundary (a repository, a file loader, an HTTP client), the layer above usually wants to say what it was trying to do. The old habit concatenated messages, which kept the words and threw away the original error: its class, its \`code\` and its stack. Since ES2022 every \`Error\` takes a **cause**:

\`\`\`js
async function loadInvoice(db, id) {
  try {
    return await db.get('SELECT * FROM invoices WHERE id = ?', id);
  } catch (err) {
    throw new Error('could not load invoice ' + id, { cause: err });
  }
}
\`\`\`

Line by line: the \`try\` awaits the query, so a rejection lands in \`catch\` (the \`return await\` rule from the warm-up). The new error's message says what failed **at this level**. \`{ cause: err }\` stores the original object unchanged on \`.cause\`, so code further up can still check \`err.cause.code === 'SQLITE_BUSY'\` or \`instanceof\`, and Node prints the whole chain (\`[cause]: Error: SQLITE_BUSY ...\`) when the error is logged.

### Walking the chain

A wrapped error is a linked list: \`err\`, \`err.cause\`, \`err.cause.cause\`, and so on. Decisions such as "should we retry?" belong to the **root cause**, so handlers walk the chain:

\`\`\`js
function findCode(err, code) {
  for (let e = err, depth = 0; e instanceof Error && depth < 10; e = e.cause, depth++) {
    if (e.code === code) return e;
  }
  return null;
}
\`\`\`

The depth cap protects against a cycle (\`a.cause = b; b.cause = a\`), which would otherwise loop forever.

### Several failures at once

\`Promise.any\` rejects with an **\`AggregateError\`** when every input fails; its \`.errors\` array holds each reason. You can build one yourself (\`new AggregateError(errors, 'all mirrors failed')\`) or wrap it as a cause.

### Common mistakes

- \`throw new Error('load failed: ' + err.message)\`: the type and \`code\` are gone, so nothing upstream can tell a lock timeout from a missing row.
- Wrapping at every function. Wrap once per boundary, where you can add real context.
- Sending the chain to the client. Log the full chain; return only the top-level message.
`,
  [
    quiz({
      slug: 'quiz-why-cause',
      skills: ['error-handling'],
      prompt: "Why write `throw new Error('could not load invoice 7', { cause: err })` instead of `throw new Error('could not load invoice 7: ' + err.message)`?",
      options: [
        'It is shorter, and Node prints a cause faster than it formats a long message',
        'The original error object survives, with its class, `code` and stack',
        'A cause makes the error catchable by `instanceof Error`, which concatenation does not',
        'Messages longer than 80 characters are truncated, so the cause is the only safe place',
      ],
      answer: 1,
      hints: ['After concatenation, what is left of the original error besides its words?'],
      explanation:
        'Concatenation copies the text and drops the object. With `{ cause }`, a handler two layers up can still read `err.cause.code` or test `err.cause instanceof NotFoundError`, and the stack of the original failure is still printed when the error is logged.',
    }),
    quiz({
      slug: 'quiz-where-is-cause',
      skills: ['error-handling'],
      prompt: "After `const e = new Error('save failed', { cause: dbErr })`, where is `dbErr`?",
      options: ['On `e.cause`', 'Appended to `e.message`', 'On `e.errors[0]`', 'Inside `e.stack` only, as text'],
      answer: 0,
      hints: ['The option name is also the property name.'],
      explanation:
        'The constructor copies `options.cause` onto the new error\'s own `cause` property, unchanged. `errors` belongs to `AggregateError`, the message is not touched, and the stack holds only the new error\'s frames (loggers print the cause after it).',
    }),
    quiz({
      slug: 'quiz-aggregate-error',
      skills: ['error-handling', 'async-control-flow'],
      prompt: '`await Promise.any([mirrorA(), mirrorB(), mirrorC()])` and all three reject. What does the `catch` receive?',
      options: [
        'The first rejection reason, from whichever mirror failed first',
        'An `AggregateError` whose `.errors` holds all three reasons',
        'The last rejection reason, because the others were overwritten',
        'An array of three errors, thrown as a plain value',
      ],
      answer: 1,
      hints: ['`any` only rejects when there is nothing left to wait for. What would you want to see then?'],
      explanation:
        '`Promise.any` rejects with an `AggregateError` once every input has rejected, and its `errors` array lists the reasons in input order. It is a real `Error` subclass, so it has a message and a stack, and it can itself be the `cause` of a higher-level error.',
    }),
    quiz({
      slug: 'quiz-wrap-where',
      skills: ['error-handling'],
      prompt: 'A database error travels through `db.get` → `invoiceRepo.load` → `invoiceService.send` → the request handler. Where should it be wrapped with a cause?',
      options: [
        'In every function on the way up, so each layer adds its name',
        'Nowhere; rethrow the raw database error so the handler sees it',
        'At the repository boundary, once, saying what it was loading',
        'In the handler only, just before the response is sent',
      ],
      answer: 2,
      hints: ['Which layer knows "what we were trying to load" and is also the boundary of the database code?'],
      explanation:
        'Wrap where you can add context the next layer does not have: the repository knows it was loading invoice 7. Wrapping at every layer buries the root cause under repetition, and leaving it raw forces the handler to understand database errors. The handler logs the chain and maps the top-level error to a response.',
    }),
    outputEx({
      slug: 'output-cause-chain',
      skills: ['error-handling'],
      code: code`
        const low = new Error('database is locked');
        low.code = 'SQLITE_BUSY';
        const mid = new Error('could not load invoice 7', { cause: low });
        const top = new Error('GET /invoices/7 failed', { cause: mid });
        console.log(top.message);
        console.log(top.cause.message);
        console.log(top.cause.cause.code);
        console.log(top.cause.cause.cause);
      `,
      hints: ['Follow `.cause` one hop per line. What is the cause of an error created without one?'],
      explanation:
        'Each `.cause` hop goes one level down: the request-level message, then the repository message, then the original error\'s `code`. The original was created without a cause, so the last hop is `undefined`, which is how a chain walker knows it has reached the root.',
    }),
    outputEx({
      slug: 'output-concat-loses-code',
      skills: ['error-handling'],
      difficulty: 2,
      code: code`
        function load() {
          const err = new Error('database is locked');
          err.code = 'SQLITE_BUSY';
          throw err;
        }
        try {
          load();
        } catch (err) {
          const concatenated = new Error('load failed: ' + err.message);
          const wrapped = new Error('load failed', { cause: err });
          console.log(concatenated.message, concatenated.code);
          console.log(wrapped.message, wrapped.cause.code);
        }
      `,
      hints: ['Which of the two new errors still has a path to `err.code`?'],
      explanation:
        'The concatenated error keeps the words but has no `code` of its own and no link back, so its `code` is `undefined`. The wrapped error keeps a short message and reaches the original through `cause`, so `SQLITE_BUSY` is still there for a retry policy to see.',
    }),
    codeEx({
      slug: 'load-config-with-cause',
      skills: ['error-handling'],
      title: 'Wrap failures with a cause',
      tier: 'core',
      prompt: code`
        Export async \`loadConfig(read, path)\`. \`read(path)\` is injected and resolves to the file's text (or rejects).
        - If \`read\` rejects, throw \`new Error('config ' + path + ' unreadable', { cause: err })\`.
        - If the text is not valid JSON, throw \`new Error('config ' + path + ' is not valid JSON', { cause: err })\`, where \`err\` is the \`SyntaxError\` from \`JSON.parse\`.
        - Otherwise resolve with the parsed object.
      `,
      starter: 'export async function loadConfig(read, path) {\n  // your code here\n}\n',
      solution: code`
        export async function loadConfig(read, path) {
          let text;
          try {
            text = await read(path);
          } catch (err) {
            throw new Error('config ' + path + ' unreadable', { cause: err });
          }
          try {
            return JSON.parse(text);
          } catch (err) {
            throw new Error('config ' + path + ' is not valid JSON', { cause: err });
          }
        }
      `,
      tests: [
        { name: 'parses a good file', code: "assert.equal(typeof mod.loadConfig, 'function', 'export loadConfig'); assert.deepStrictEqual(await mod.loadConfig(async () => '{\"port\":3000}', 'app.json'), { port: 3000 });" },
        { name: 'a read failure is wrapped, original kept as cause', code: "const original = Object.assign(new Error('ENOENT: no such file'), { code: 'ENOENT' }); const err = await mod.loadConfig(async () => { throw original; }, 'app.json').then(() => null, (e) => e); assert.ok(err instanceof Error, 'loadConfig should reject'); assert.equal(err.message, 'config app.json unreadable'); assert.equal(err.cause, original, 'cause must be the original error object, not a copy'); assert.equal(err.cause.code, 'ENOENT');" },
        { name: 'bad JSON is wrapped with the SyntaxError as cause', code: "const err = await mod.loadConfig(async () => '{ port: 3000 ', 'app.json').then(() => null, (e) => e); assert.ok(err instanceof Error, 'loadConfig should reject'); assert.equal(err.message, 'config app.json is not valid JSON'); assert.ok(err.cause instanceof SyntaxError, 'cause should be the SyntaxError from JSON.parse');" },
        { name: 'read is called with the path', code: "const seen = []; await mod.loadConfig(async (p) => { seen.push(p); return '{}'; }, 'conf/dev.json'); assert.deepStrictEqual(seen, ['conf/dev.json']);" },
      ],
      hints: [
        'Two separate try/catch blocks: one around the read, one around the parse, each with its own message.',
        "`new Error(message, { cause: err })` stores the original on `.cause`.",
      ],
      explanation:
        'Two failure modes get two messages, because "the file is missing" and "the file is broken" need different fixes. Both keep the original as `cause`, so the ENOENT `code` and the SyntaxError position survive for logs and for code that decides what to do. Wrapping `read` and `JSON.parse` in one try block would give both failures the same, less useful message.',
    }),
    codeEx({
      slug: 'cause-chain',
      skills: ['error-handling'],
      title: 'List the chain of causes',
      tier: 'core',
      prompt: code`
        Export \`causeChain(err)\`, returning the messages from \`err\` down through \`.cause\`, outermost first.
        - Follow \`.cause\` while it is an \`Error\`.
        - If the last cause is some other value (a string, say), add \`String(value)\` at the end; stop at \`undefined\` or \`null\`.
        - Never return more than 10 entries, so a cycle (\`a.cause = b; b.cause = a\`) cannot loop forever.
      `,
      starter: 'export function causeChain(err) {\n  // your code here\n}\n',
      solution: code`
        export function causeChain(err) {
          const messages = [];
          let current = err;
          while (current !== undefined && current !== null && messages.length < 10) {
            if (current instanceof Error) {
              messages.push(current.message);
              current = current.cause;
            } else {
              messages.push(String(current));
              break;
            }
          }
          return messages;
        }
      `,
      tests: [
        { name: 'three levels, outermost first', code: "assert.equal(typeof mod.causeChain, 'function', 'export causeChain'); const low = new Error('locked'); const mid = new Error('load invoice 7', { cause: low }); const top = new Error('GET /invoices/7', { cause: mid }); assert.deepStrictEqual(mod.causeChain(top), ['GET /invoices/7', 'load invoice 7', 'locked']);" },
        { name: 'an error without a cause', code: "assert.deepStrictEqual(mod.causeChain(new Error('alone')), ['alone']);" },
        { name: 'a non-Error cause ends the chain', code: "assert.deepStrictEqual(mod.causeChain(new Error('upload failed', { cause: 'quota exceeded' })), ['upload failed', 'quota exceeded']);" },
        { name: 'a cycle stops at 10 entries', code: "const a = new Error('a'); const b = new Error('b', { cause: a }); a.cause = b; const out = mod.causeChain(b); assert.equal(out.length, 10); assert.deepStrictEqual(out.slice(0, 3), ['b', 'a', 'b']);" },
        { name: 'works with Error subclasses', code: "class NotFoundError extends Error {} const e = new TypeError('bad id', { cause: new NotFoundError('no row') }); assert.deepStrictEqual(mod.causeChain(e), ['bad id', 'no row']);" },
      ],
      hints: [
        'A loop that moves `current = current.cause` until there is nothing left.',
        'Check the count in the loop condition, so a cycle stops by itself.',
        'Inside the loop: an Error adds its message and continues; any other value adds `String(value)` and stops.',
      ],
      explanation:
        'A wrapped error is a linked list, and walking it is an ordinary loop with three exits: no more cause, a non-Error cause, or the safety cap. Logging libraries do exactly this to print `[cause]:` lines, and retry policies do it to find the root failure. The cap matters because `cause` is a plain writable property: nothing stops a cycle.',
    }),
    codeEx({
      slug: 'retryable-root-cause',
      skills: ['error-handling', 'reliability'],
      title: 'Retry by root cause',
      prompt: code`
        Export \`isRetryable(err)\`: return \`true\` if \`err\` or any error in its \`.cause\` chain has a \`code\` of \`'SQLITE_BUSY'\`, \`'ECONNRESET'\` or \`'ETIMEDOUT'\`; otherwise \`false\`. Check at most 10 levels.
      `,
      starter: 'export function isRetryable(err) {\n  // your code here\n}\n',
      solution: code`
        const TRANSIENT = new Set(['SQLITE_BUSY', 'ECONNRESET', 'ETIMEDOUT']);

        export function isRetryable(err) {
          let current = err;
          for (let depth = 0; current instanceof Error && depth < 10; depth++) {
            if (TRANSIENT.has(current.code)) return true;
            current = current.cause;
          }
          return false;
        }
      `,
      tests: [
        { name: 'a transient code at the root', code: "assert.equal(typeof mod.isRetryable, 'function', 'export isRetryable'); const low = Object.assign(new Error('locked'), { code: 'SQLITE_BUSY' }); const top = new Error('save task', { cause: new Error('repo', { cause: low }) }); assert.equal(mod.isRetryable(top), true);" },
        { name: 'a transient code on the error itself', code: "assert.equal(mod.isRetryable(Object.assign(new Error('reset'), { code: 'ECONNRESET' })), true);" },
        { name: 'a permanent root cause', code: "const low = Object.assign(new Error('UNIQUE constraint failed'), { code: 'SQLITE_CONSTRAINT' }); assert.equal(mod.isRetryable(new Error('save', { cause: low })), false);" },
        { name: 'no codes at all', code: "assert.equal(mod.isRetryable(new Error('plain')), false); assert.equal(mod.isRetryable('not an error'), false);" },
        { name: 'a cycle without a transient code ends', code: "const a = new Error('a'); const b = new Error('b', { cause: a }); a.cause = b; assert.equal(mod.isRetryable(b), false);" },
        { name: 'a transient code exactly at the 10th level counts; the 11th does not', code: "const chain = (n) => { let e = Object.assign(new Error('root'), { code: 'ETIMEDOUT' }); for (let i = 1; i < n; i++) e = new Error('level ' + i, { cause: e }); return e; }; assert.equal(mod.isRetryable(chain(10)), true); assert.equal(mod.isRetryable(chain(11)), false);" },
      ],
      hints: ['Walk the chain as in `causeChain`, but return `true` as soon as a code matches.'],
      explanation:
        'Whether to retry is a property of the root failure: a lock timeout three wrappers deep is still a lock timeout. Because every layer wrapped with `cause` instead of concatenating, the code is still there to check. A permanent failure such as a constraint violation must not be retried, however it is wrapped.',
    }),
    codeEx({
      slug: 'mirrors-aggregate',
      skills: ['error-handling', 'async-control-flow'],
      title: 'Report every mirror that failed',
      prompt: code`
        Export async \`fetchFromMirrors(mirrors)\`, where each mirror is a zero-argument async function. Resolve with the first value any mirror fulfills with (use \`Promise.any\`). If every mirror rejects, throw:

        \`new Error('all N mirrors failed: ' + messages, { cause: aggregate })\`

        where N is the number of mirrors, \`messages\` is the rejection messages joined with \`'; '\` in mirror order, and \`aggregate\` is the \`AggregateError\` from \`Promise.any\`.
      `,
      starter: 'export async function fetchFromMirrors(mirrors) {\n  // your code here\n}\n',
      solution: code`
        export async function fetchFromMirrors(mirrors) {
          try {
            return await Promise.any(mirrors.map((mirror) => mirror()));
          } catch (aggregate) {
            const messages = aggregate.errors.map((e) => e.message).join('; ');
            throw new Error('all ' + mirrors.length + ' mirrors failed: ' + messages, { cause: aggregate });
          }
        }
      `,
      tests: [
        { name: 'first success wins', code: "assert.equal(typeof mod.fetchFromMirrors, 'function', 'export fetchFromMirrors'); const out = await mod.fetchFromMirrors([async () => { throw new Error('a down'); }, async () => 'from b']); assert.equal(out, 'from b');" },
        { name: 'all failed: message lists them in mirror order', code: "const slow = () => new Promise((resolve, reject) => setTimeout(() => reject(new Error('a timeout')), 10)); const err = await mod.fetchFromMirrors([slow, async () => { throw new Error('b refused'); }]).then(() => null, (e) => e); assert.ok(err instanceof Error, 'should reject'); assert.equal(err.message, 'all 2 mirrors failed: a timeout; b refused');" },
        { name: 'the AggregateError is kept as the cause', code: "const err = await mod.fetchFromMirrors([async () => { throw new Error('x'); }]).then(() => null, (e) => e); assert.ok(err.cause instanceof AggregateError, 'cause should be the AggregateError'); assert.equal(err.cause.errors.length, 1);" },
      ],
      hints: [
        'Wrap `await Promise.any(...)` in try/catch: the catch receives an AggregateError.',
        '`aggregate.errors` is in input order, whatever order the mirrors failed in.',
      ],
      explanation:
        '`Promise.any` already collects every reason into `AggregateError.errors`, in input order. The wrapper turns that into one readable message for logs and alerts while keeping the full aggregate as `cause`, so a debugger can still inspect each mirror\'s original error.',
    }),
    spotEx({
      slug: 'spot-lost-cause',
      skills: ['error-handling'],
      title: 'Declined cards retried three times',
      prompt: "The retry policy stops on `err.cause?.code === 'card_declined'`, and the gateway does reject declined cards with that code. Yet every declined card is retried three times. Click the line that causes it.",
      code: code`
        async function chargeCard(gateway, order) {
          try {
            return await gateway.charge(order.cardToken, order.totalCents);
          } catch (err) {
            log.error('charge failed', { orderId: order.id });
            throw new PaymentError('payment failed: ' + err.message);
          }
        }
      `,
      bugLines: [6],
      hints: ['What does the retry policy look for, and does the thrown error have it?'],
      explanation:
        'Line 6 copies the gateway\'s message and drops the error itself, so `err.cause` is `undefined` and the policy never sees `card_declined`. Pass the original along: `throw new PaymentError(\'payment failed\', { cause: err })` (with a `PaymentError` constructor that forwards its options to `super`).',
    }),
    reviewEx({
      slug: 'review-error-wrapping',
      skills: ['error-handling'],
      title: 'Review: wrapping an invoice lookup',
      prompt: 'This change adds error handling to an invoice lookup that a request handler turns into a response. Flag each line with a problem and tag it.',
      before: code`
        async function getInvoice(repo, id) {
          const invoice = await repo.load(id);
          return { status: 200, body: invoice };
        }
      `,
      after: code`
        async function getInvoice(repo, id, log) {
          try {
            const invoice = await repo.load(id);
            return { status: 200, body: invoice };
          } catch (err) {
            const wrapped = new Error('invoice lookup failed: ' + err.message);
            log.error(wrapped.message);
            return { status: 500, body: { error: wrapped.message, detail: err.stack } };
          }
        }
      `,
      issues: [
        { match: "new Error('invoice lookup failed: ' + err.message)", category: 'bug', note: 'Concatenation drops the original error: no `cause`, so its class and `code` are lost. Use `new Error(\'invoice lookup failed\', { cause: err })`.' },
        { match: 'log.error(wrapped.message)', category: 'bug', note: 'Logging only the top message hides the root cause. Log the error object itself so the `[cause]` chain and stacks are recorded.' },
        { match: 'detail: err.stack', category: 'security', note: 'The stack trace (file paths, SQL, library versions) goes to the client. Keep it in the log; send a generic message.' },
      ],
      hints: ['Ask of each new line: what reaches the log, and what reaches the client?'],
      explanation:
        'Good error handling at a boundary does three things: keep the original as `cause`, log the whole chain on the server, and send the client only what it needs. This change gets all three backwards.',
    }),
  ]
);
