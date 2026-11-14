// Wave 15 core shape for fullstack-crud (A-06, README §3):
//   - one explain-back (`written`, tier core) per core lesson;
//   - "Build it for real" pointers from each lesson to the matching step of the real projects (task-api, task-web);
//   - the HMAC-signed token exercise (A-02 follow-up) and a few new-format items (trace, testEx, review);
//   - explicit core marks where the derived set would pick the wrong items (auth-tokens, capstone-drills).
// withCore(module) appends the items and the project section to the lessons it knows; unknown ids throw.
import { codeEx, writtenEx, reviewEx, traceStateEx, code } from '../_lib.mjs';
import { testEx } from '../_testing.mjs';
import { createHmac } from 'node:crypto';

const b64url = (s) => Buffer.from(s).toString('base64url');
const signed = (payload, secret) => {
  const body = b64url(JSON.stringify(payload));
  return body + '.' + createHmac('sha256', secret).update(body).digest('base64url');
};

const FREEZE = 'const freeze = (v) => { if (v && typeof v === "object" && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(freeze); } return v; };\n';

const API = (step, title) => `[task-api, step: ${title}](/projects/task-api?step=${step})`;
const WEB = (step, title) => `[task-web, step: ${title}](/projects/task-web?step=${step})`;

/** One explain-back: "In 2–3 sentences, explain …", 2–3 rubric items, a model answer of about 200–350 characters. */
const explain = ({ slug, title, prompt, solution, rubric, skills, hint }) => writtenEx({
  slug, title, prompt: `In 2–3 sentences, ${prompt}`, solution, difficulty: 2, tier: 'core',
  rubric: rubric.map(([id, label]) => ({ id, label })),
  hints: [hint],
  explanation: 'Explaining a mechanism in your own words is the check that you can use it, not just recognise it. Compare your answer with the model and tick only the points you actually made.',
  ...(skills ? { skills } : {}),
});

// ---------------------------------------------------------------- per-lesson additions

const LESSONS = {
  pagination: {
    project: `The real list endpoint is ${API('list', 'List with filters, sorting and cursor pages')} in your own Express app, and its client side is ${WEB('filters', 'Filters in the URL and cursor pages')}. Both are checked by \`bf check\` against your code, not by these drills.`,
    exercises: [
      await traceStateEx({
        slug: 'trace-keyset-loop', title: 'Trace a keyset paging loop', skills: ['pagination'],
        prompt: 'A client walks every page with a cursor. Work out the values at each checkpoint, then the final cursor. Type values as JavaScript literals.',
        code: code`
          const rows = [{ id: 2 }, { id: 5 }, { id: 9 }, { id: 12 }, { id: 15 }];
          let cursor = 0;
          const pages = [];
          while (true) {
            const page = rows.filter((r) => r.id > cursor).slice(0, 2);
            if (page.length === 0) break;
            pages.push(page.map((r) => r.id));
            cursor = page[page.length - 1].id;
          }
          console.log(pages.length, cursor);
        `,
        probes: { 7: ['cursor', 'page.map((r) => r.id)'], 10: ['cursor'] },
        ask: [{ line: 7, visit: 2 }, { line: 7, visit: 3 }, { line: 10 }],
        explanation: 'Each page starts strictly after the last id of the previous page, so the cursor walks 0 → 5 → 12 → 15. The fourth pass finds no rows after 15 and stops: three pages, and no row is read twice.',
      }),
      testEx({
        slug: 'test-paginate', title: 'Write the tests for paginate', subject: 'paginate.js', difficulty: 2,
        skills: ['pagination', 'testing'],
        prompt: 'Three regressions have shipped in this helper over the years: pages counted from zero, a last partial page that disappeared from `totalPages`, and pages one row short. Write tests that would have caught all three.',
        implementation: 'export function paginate(rows, { page, limit }) {\n  const total = rows.length;\n  const start = (page - 1) * limit;\n  return { data: rows.slice(start, start + limit), meta: { page, totalPages: Math.ceil(total / limit), total } };\n}\n',
        bugs: [
          { name: 'pages counted from zero', replace: ['(page - 1) * limit', 'page * limit'] },
          { name: 'partial last page not counted', replace: ['Math.ceil', 'Math.floor'] },
          { name: 'pages one row short', replace: ['start + limit)', 'start + limit - 1)'] },
        ],
        solution: code`
          import { test } from 'node:test';
          import assert from 'node:assert/strict';
          import { paginate } from './paginate.js';

          const rows = [1, 2, 3, 4, 5, 6, 7].map((id) => ({ id }));

          test('page 1 holds the first limit rows', () => {
            assert.deepEqual(paginate(rows, { page: 1, limit: 3 }).data.map((r) => r.id), [1, 2, 3]);
          });

          test('the partial last page is counted and holds the remainder', () => {
            const res = paginate(rows, { page: 3, limit: 3 });
            assert.deepEqual(res.data.map((r) => r.id), [7]);
            assert.deepEqual(res.meta, { page: 3, totalPages: 3, total: 7 });
          });
        `,
        hints: ['Use 7 rows and a limit of 3: that gives two full pages and one partial page.', 'Assert the exact ids on page 1 and on the last page, and the whole meta object.'],
        explanation: 'Seven rows at limit 3 is the smallest input that exercises every branch: a full first page pins the offset formula, and the single-row third page pins both `Math.ceil` and the slice end. Asserting exact ids beats asserting lengths, because a shifted page has the right length and the wrong rows.',
      }),
    ],
    explain: {
      slug: 'explain-offset-vs-cursor', title: 'Explain it: offset or cursor?',
      prompt: 'explain when you would choose cursor (keyset) pagination over offset pagination for a list endpoint, and what the cursor must encode.',
      solution: 'Offset pages are simple and let a user jump to page N, but inserts or deletes between requests shift the window, so rows repeat or vanish, and a large OFFSET makes the database read and discard every skipped row. A cursor names the last row seen (its sort key plus the id as a tiebreaker), so the next page starts right after it, stays stable under writes and uses the index.',
      rubric: [
        ['shifting-window', 'Says offset pages repeat or skip rows when rows are inserted or deleted between requests.'],
        ['cost', 'Mentions that a large offset reads and discards every skipped row, or that a keyset query can use the index.'],
        ['cursor-content', 'Says the cursor encodes the last row\'s sort key plus a unique tiebreaker such as the id.'],
      ],
      hint: 'Think about what happens to page 2 if someone inserts a row at the top while you read page 1.',
    },
  },
  'filtering-sorting': {
    project: `Filters and sorting land in ${API('list', 'List with filters, sorting and cursor pages')}; keeping them in the URL is ${WEB('filters', 'Filters in the URL and cursor pages')}.`,
    explain: {
      slug: 'explain-sort-allowlist', title: 'Explain it: why an allowlist?',
      prompt: 'explain why a list endpoint checks `?sort=` and filter fields against an allowlist instead of passing them to the query, and what it should answer for an unknown field.',
      solution: 'Client text that reaches ORDER BY or a WHERE column name is an injection point, and even a harmless-looking sort by a hidden column such as password_hash leaks data through the order of the rows. An allowlist maps the few public fields to known columns; anything else gets a 400 that names every unknown field, so the client can fix the request in one go.',
      rubric: [
        ['injection', 'Says raw sort or filter text reaching the SQL is an injection point.'],
        ['leak', 'Explains that sorting or filtering by a private column leaks its values even without injection.'],
        ['reject', 'Rejects unknown fields with a 400 that lists them, instead of ignoring them silently.'],
      ],
      hint: 'There are two different harms: changing the query, and learning something from the order of the rows.',
    },
  },
  'auth-tokens': {
    project: `Real sign-in, with scrypt hashes and server-side sessions, is ${API('auth', 'Sign-in, sessions and ownership')}; the browser side is ${WEB('auth', 'Sign-in against task-api')}.`,
    tiers: { 'verify-password': 'core' },
    exercises: [
      codeEx({
        slug: 'sign-verify-token', title: 'Sign and verify a token with HMAC', difficulty: 2, tier: 'core',
        skills: ['tokens', 'authentication'],
        prompt: code`
          The unsigned token from this lesson can be minted by anyone. Sign it with a server-only secret.
          - Export \`signToken(payload, secret)\`: \`body\` is the base64url of \`JSON.stringify(payload)\`, and \`sig\` is \`createHmac('sha256', secret).update(body).digest('base64url')\`. Return \`body + '.' + sig\`.
          - Export \`verifyToken(token, secret, nowMs)\`: return the payload only when every check passes, else \`null\` (never throw):
            1. \`token\` is a string of exactly two non-empty parts separated by \`.\`;
            2. the signature equals the HMAC of the body, compared with \`timingSafeEqual\` (check the lengths first, because it throws on a mismatch);
            3. the body decodes to an object with a string \`sub\` and a number \`exp\`, and \`exp > nowMs\`.
        `,
        starter: "import { createHmac, timingSafeEqual } from 'node:crypto';\n\nexport function signToken(payload, secret) {\n  // your code here\n}\n\nexport function verifyToken(token, secret, nowMs) {\n  // your code here\n}\n",
        solution: code`
          import { createHmac, timingSafeEqual } from 'node:crypto';

          const mac = (body, secret) => createHmac('sha256', secret).update(body).digest('base64url');

          export function signToken(payload, secret) {
            const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
            return body + '.' + mac(body, secret);
          }

          export function verifyToken(token, secret, nowMs) {
            if (typeof token !== 'string') return null;
            const parts = token.split('.');
            if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
            const [body, sig] = parts;
            const expected = Buffer.from(mac(body, secret));
            const actual = Buffer.from(sig);
            if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
            let payload;
            try {
              payload = JSON.parse(Buffer.from(body, 'base64url').toString());
            } catch {
              return null;
            }
            if (payload === null || typeof payload !== 'object' || typeof payload.sub !== 'string' || typeof payload.exp !== 'number') return null;
            return payload.exp > nowMs ? payload : null;
          }
        `,
        tests: [
          {
            name: 'signs as body.signature and verifies its own tokens',
            code:
              "assert.equal(typeof mod.signToken, 'function', 'export signToken');\n" +
              "assert.equal(typeof mod.verifyToken, 'function', 'export verifyToken');\n" +
              `assert.equal(mod.signToken({ sub: 'u1', exp: 5000 }, 's3cret'), ${JSON.stringify(signed({ sub: 'u1', exp: 5000 }, 's3cret'))});\n` +
              `assert.equal(mod.signToken({ sub: 'ada', exp: 9 }, 'other'), ${JSON.stringify(signed({ sub: 'ada', exp: 9 }, 'other'))});\n` +
              `assert.deepStrictEqual(mod.verifyToken(${JSON.stringify(signed({ sub: 'u1', exp: 5000 }, 's3cret'))}, 's3cret', 1000), { sub: 'u1', exp: 5000 });`,
          },
          {
            name: 'a forged body, a wrong secret or a missing signature is rejected',
            code:
              `const good = ${JSON.stringify(signed({ sub: 'u1', exp: 5000 }, 's3cret'))};\n` +
              `const forged = ${JSON.stringify(b64url(JSON.stringify({ sub: 'admin', exp: 5000 })))} + '.' + good.split('.')[1];\n` +
              "assert.equal(mod.verifyToken(forged, 's3cret', 1000), null, 'an edited body must fail the signature check');\n" +
              "assert.equal(mod.verifyToken(good, 'wrong', 1000), null, 'a token signed with another secret must fail');\n" +
              `assert.equal(mod.verifyToken(${JSON.stringify(b64url(JSON.stringify({ sub: 'u1', exp: 5000 })))}, 's3cret', 1000), null, 'an unsigned token must fail');\n` +
              "assert.equal(mod.verifyToken(good.split('.')[0] + '.', 's3cret', 1000), null);\n" +
              "assert.equal(mod.verifyToken(good + '.extra', 's3cret', 1000), null);\n" +
              "assert.equal(mod.verifyToken(good.slice(0, -3), 's3cret', 1000), null, 'a shorter signature returns null, it must not throw');\n" +
              "assert.equal(mod.verifyToken(undefined, 's3cret', 1000), null);",
          },
          {
            name: 'expiry and payload shape are checked after the signature',
            code:
              `assert.equal(mod.verifyToken(${JSON.stringify(signed({ sub: 'u1', exp: 1000 }, 'k'))}, 'k', 1000), null, 'exp equal to now is expired');\n` +
              `assert.deepStrictEqual(mod.verifyToken(${JSON.stringify(signed({ sub: 'u1', exp: 1001 }, 'k'))}, 'k', 1000), { sub: 'u1', exp: 1001 });\n` +
              `assert.equal(mod.verifyToken(${JSON.stringify(signed({ sub: 'u1' }, 'k'))}, 'k', 0), null, 'a signed payload without exp is still invalid');\n` +
              `assert.equal(mod.verifyToken(${JSON.stringify(signed({ sub: 7, exp: 99 }, 'k'))}, 'k', 0), null);\n` +
              `assert.equal(mod.verifyToken(${JSON.stringify(signed(null, 'k'))}, 'k', 0), null);`,
          },
        ],
        hints: [
          'Sign the base64url body text, not the payload object: the verifier recomputes the HMAC over exactly the text it received.',
          'Verify in order: shape of the token, then the signature, then the payload. Never trust the payload before the signature matches.',
          'Buffer.from(sig) and Buffer.from(expected) must have the same length before timingSafeEqual.',
        ],
        explanation: 'The HMAC is a keyed fingerprint of the body: without the secret nobody can produce a matching signature, so an edited `sub` fails the check. Checking the signature before reading the payload means forged data is never parsed as trusted, and `timingSafeEqual` keeps the comparison time independent of how many characters match. This is the shape of a JWT with HS256; in production use a maintained library and rotate the secret.',
      }),
    ],
    explain: {
      slug: 'explain-signed-token', title: 'Explain it: signatures and password hashes',
      prompt: 'explain what the HMAC signature adds to a base64url token, and why passwords are stored with scrypt and a per-user salt rather than sha256.',
      solution: 'base64url is only an encoding, so anyone can mint a token with any sub; an HMAC over the body with a server-only secret lets the server detect any edit, compared with timingSafeEqual. Passwords need the opposite of speed: scrypt is slow on purpose, so each guess is expensive, and a per-user salt stops one precomputed table from cracking every account.',
      rubric: [
        ['forgery', 'Says an unsigned token can be forged and that an HMAC with a server-only secret detects tampering.'],
        ['slow-hash', 'Explains that a fast hash such as sha256 lets attackers try billions of guesses, while scrypt makes each guess expensive.'],
        ['salt', 'Says a per-user salt makes identical passwords hash differently, which defeats precomputed tables.'],
      ],
      hint: 'One half is about integrity (who made this token?), the other about cost (how fast can a stolen hash be guessed?).',
      skills: ['tokens', 'authentication'],
    },
  },
  'caching-idempotency': {
    project: `Conditional requests and concurrency tokens come back in ${API('update', 'PATCH and optimistic concurrency')}, and the client that must handle the 409 is ${WEB('edit', 'Edit, and handle a 409 conflict')}.`,
    explain: {
      slug: 'explain-idempotency-key', title: 'Explain it: idempotency keys and ETags',
      prompt: 'explain how an `Idempotency-Key` makes a retried POST safe, and why a 304 from an ETag check saves bandwidth but not server work.',
      solution: 'The server stores the first response under the client\'s key and replays it for every retry with that key, so a timeout followed by a retry still creates one order; a new key means a new action. With If-None-Match the server still loads and fingerprints the resource, but a matching ETag lets it answer 304 with no body, so only the transfer is saved.',
      rubric: [
        ['replay', 'Says the first result is stored under the key and replayed for retries instead of running the action again.'],
        ['new-key', 'Distinguishes a retry (same key) from a new intended action (new key).'],
        ['etag-cost', 'Explains that the 304 skips sending the body while the server still computes the ETag.'],
      ],
      hint: 'What does the server remember between the first request and the retry?',
      skills: ['idempotency', 'http-semantics'],
    },
  },
  repositories: {
    project: `Your own repository over SQLite is ${API('create-read', 'Create and read tasks')}.`,
    explain: {
      slug: 'explain-repository-copies', title: 'Explain it: what the repository promises',
      prompt: 'explain why a repository copies rows in and out and returns `null` for a missing id, and what a handler gains from depending only on the repository\'s methods.',
      solution: 'Handing out the stored object lets any caller change shared state by accident, so the repository copies rows on the way in and out. A missing row is an expected result, so findById returns null and the handler turns it into a 404. Because handlers only call methods such as findById and create, the in-memory store in tests can be swapped for SQLite without touching them.',
      rubric: [
        ['copies', 'Explains that returning the stored object lets callers mutate shared state, so rows are copied.'],
        ['null-404', 'Says a missing id returns null and the handler maps it to 404.'],
        ['swap', 'Says the storage can change (memory to SQLite) without changing the handlers.'],
      ],
      hint: 'Picture a handler that sets `row.title = ""` for display. Who else sees that change?',
    },
  },
  'sql-crud-integration': {
    project: `The schema and queries are yours to write in ${API('schema', 'Schema and migrations')} and ${API('list', 'List with filters, sorting and cursor pages')}.`,
    explain: {
      slug: 'explain-parameters-order', title: 'Explain it: parameters and ORDER BY',
      prompt: 'explain why every value goes into the SQL as a `?` parameter and why every list query ends with an ORDER BY on a unique key.',
      solution: 'A bound parameter travels separately from the SQL text, so a hostile title or search term can never change the statement: that closes SQL injection without any escaping. Without ORDER BY the database may return rows in any order, so pages repeat or skip rows and tests pass by luck; ordering by a unique key such as id makes every page stable.',
      rubric: [
        ['injection', 'Says parameters keep values out of the SQL text, which prevents injection.'],
        ['order', 'Says that without ORDER BY the row order is unspecified, so pages and tests are unreliable.'],
        ['tiebreak', 'Orders by a unique key (or adds one as a tiebreaker) so the order is total.'],
      ],
      hint: 'What decides the row order when the query does not say?',
      skills: ['injection-defense', 'pagination'],
    },
  },
  'transactions-and-consistency': {
    project: `Version checks and atomic writes are ${API('update', 'PATCH and optimistic concurrency')} and ${API('delete', 'Delete, soft delete and restore')}.`,
    explain: {
      slug: 'explain-transaction-boundary', title: 'Explain it: the transaction boundary',
      prompt: 'explain what must sit inside the transaction for a money transfer, and how optimistic concurrency detects a lost update.',
      solution: 'The balance check and both UPDATEs belong in one transaction, so a crash or a concurrent transfer cannot leave half a transfer or spend the same money twice, and every exit path must COMMIT or ROLLBACK. Optimistic concurrency puts the version the client read into the UPDATE\'s WHERE: if someone saved first, no row matches, changes is 0 and the API answers 409.',
      rubric: [
        ['check-inside', 'Puts the balance check and both writes inside the same transaction.'],
        ['exit-paths', 'Says every path out of the transaction ends with COMMIT or ROLLBACK.'],
        ['version', 'Explains the version in the WHERE clause, changes === 0, and the 409.'],
      ],
      hint: 'What can another request do between a check before BEGIN and the first UPDATE?',
      skills: ['sql-transactions', 'data-integrity'],
    },
  },
  'migrations-thinking': {
    project: `Your migrations run for real in ${API('schema', 'Schema and migrations')}.`,
    explain: {
      slug: 'explain-migration-ledger', title: 'Explain it: the migration ledger',
      prompt: 'explain how a migration runner decides what to run, why each migration and its ledger row share a transaction, and how you fix a migration that already ran.',
      solution: 'The runner reads the applied ids from the _migrations ledger and runs only the missing ones, in order. Running the SQL and inserting its ledger row in one transaction means a crash leaves both or neither, so a retry never repeats half a migration. An applied migration is never edited: you add a new migration that corrects it.',
      rubric: [
        ['ledger', 'Says the runner compares the migration list with the ledger and runs only the pending ones in order.'],
        ['atomic', 'Explains that the migration and its ledger row commit together, so a crash cannot leave a half-applied state.'],
        ['append-only', 'Fixes an applied migration with a new migration instead of editing the old file.'],
      ],
      hint: 'The ledger records ids, not file contents. What does that mean for an edited file?',
      skills: ['schema-migrations'],
    },
  },
  'validation-pipeline': {
    project: `One error format for every bad request is ${API('validation', 'Validation and one error format')}; showing those errors next to the right field is ${WEB('create', 'A create form with accessible errors')}.`,
    explain: {
      slug: 'explain-validation-pipeline', title: 'Explain it: sanitize, validate, report',
      prompt: 'explain why the pipeline sanitizes before it validates, why absence is tested with `=== undefined`, and why it reports every field error at once.',
      solution: 'Sanitizing first means the rules judge the cleaned value, so an honest " 3 " becomes 3 and passes a number check. Testing absence with === undefined keeps legitimate values such as 0, "" and false from being reported as missing. Collecting every field\'s errors into one 400 lets the client fix the whole form in a single round trip.',
      rubric: [
        ['order', 'Explains that validating the cleaned value avoids rejecting honest input.'],
        ['absence', 'Says !value would wrongly treat 0, empty strings or false as missing.'],
        ['all-errors', 'Says all field errors are returned together so the client fixes the form in one pass.'],
      ],
      hint: 'Run `{ qty: " 3 " }` and `{ qty: 0 }` through the pipeline in your head.',
      skills: ['crud-validation'],
    },
  },
  'service-layer': {
    extraTests: {
      'result-ctors': [{
        name: 'err builds the failure shape',
        code: "assert.equal(typeof mod.err, 'function', 'export err');\n" +
          "assert.deepStrictEqual(mod.err('not_found', 'todo 3 not found'), { ok: false, error: { code: 'not_found', message: 'todo 3 not found' } });\n" +
          "assert.deepStrictEqual(mod.err('conflict', 'stale'), { ok: false, error: { code: 'conflict', message: 'stale' } });",
      }],
    },
    project: `The same split of handler, service and repository is what ${API('validation', 'Validation and one error format')} and ${API('update', 'PATCH and optimistic concurrency')} ask for.`,
    explain: {
      slug: 'explain-result-boundary', title: 'Explain it: results and status codes',
      prompt: 'explain why the service returns `{ ok: false, error }` for expected failures, and where that error becomes an HTTP status.',
      solution: 'Not found or a conflict is a normal outcome the caller must handle, so the service returns a Result with a domain code instead of throwing, and real bugs still throw. The service knows nothing about HTTP: a thin handler maps codes to statuses (not_found to 404, conflict to 409) in one place, so the same service also works for a CLI or a job.',
      rubric: [
        ['expected', 'Separates expected outcomes (returned as results) from bugs (thrown).'],
        ['boundary', 'Says the mapping from domain code to HTTP status happens once, in the handler layer.'],
        ['reuse', 'Notes the service stays independent of HTTP, so it can be reused or tested without a server.'],
      ],
      hint: 'Which layer is allowed to know that 404 exists?',
      skills: ['error-contracts'],
    },
  },
  'optimistic-ui-sync': {
    extraTests: {
      'apply-op-add': [{
        name: 'the appended item is a copy of op.item',
        code: "const op = { opId: 'op-1', type: 'add', item: { id: 'tmp-1', title: 'b' } };\n" +
          'const out = mod.applyAdd([], op);\n' +
          "out[0].title = 'changed';\n" +
          "assert.equal(op.item.title, 'b', 'append a copy of op.item, not the op\\'s own object');",
      }],
      'optimistic-lifecycle': [{
        name: 'enqueue, confirm and rollback on a frozen state',
        code: FREEZE +
          "const state = freeze({ serverItems: [{ id: 1, title: 'a' }], pending: [{ opId: 'op-1', type: 'add', item: { id: 'tmp-1', title: 'b' } }, { opId: 'op-2', type: 'remove', id: 1 }] });\n" +
          "assert.deepStrictEqual(mod.enqueue(state, { opId: 'op-3', type: 'remove', id: 9 }).pending.map((o) => o.opId), ['op-1', 'op-2', 'op-3']);\n" +
          "const server = [{ id: 1, title: 'a' }, { id: 7, title: 'b' }];\n" +
          "assert.deepStrictEqual(mod.confirm(state, 'op-1', server), { serverItems: server, pending: [state.pending[1]] });\n" +
          "assert.deepStrictEqual(mod.rollback(state, 'op-2'), { serverItems: state.serverItems, pending: [state.pending[0]] });\n" +
          "assert.equal(mod.rollback(state, 'nope').pending.length, 2, 'an unknown opId changes nothing');",
      }],
      'mark-failed-retry': [{
        name: 'markFailed flags and counts only the named op',
        code: FREEZE +
          "const state = freeze({ serverItems: [], pending: [{ opId: 'a', type: 'remove', id: 1 }, { opId: 'b', type: 'remove', id: 2, failed: true, retries: 2 }] });\n" +
          "assert.deepStrictEqual(mod.markFailed(state, 'b').pending, [{ opId: 'a', type: 'remove', id: 1 }, { opId: 'b', type: 'remove', id: 2, failed: true, retries: 3 }]);\n" +
          "assert.deepStrictEqual(mod.markFailed(state, 'a').pending[0], { opId: 'a', type: 'remove', id: 1, failed: true, retries: 1 });\n" +
          "assert.deepStrictEqual(mod.markFailed(state, 'zzz').pending, state.pending);",
      }],
    },
    project: `Build it in React against your own API: ${WEB('toggle', 'Optimistic toggle with rollback')} and ${WEB('edit', 'Edit, and handle a 409 conflict')}.`,
    explain: {
      slug: 'explain-optimistic-projection', title: 'Explain it: optimistic updates',
      prompt: 'explain how an optimistic update shows a change instantly, and how it is rolled back when the server rejects it.',
      solution: 'The client keeps the confirmed serverItems plus a queue of pending operations, and derives the visible list by replaying the pending ops over the server state. A new todo appears at once because its op is queued; if the server rejects it, removing that op is the whole rollback, and on success the server state with the real id replaces the temporary one.',
      rubric: [
        ['derive', 'Says the visible list is derived from confirmed server state plus pending operations.'],
        ['rollback', 'Says rollback means dropping the failed operation, not hand-editing the visible list.'],
        ['reconcile', 'Says a success is reconciled with the server\'s state, including the real id.'],
      ],
      hint: 'What are the two sources of truth, and which one does the screen show?',
      skills: ['reducers', 'state-management'],
    },
  },
  'capstone-drills': {
    project: `These drills fake the request and response objects. The real assembly is the project: build ${API('health', 'App factory and a health route')} through ${API('tests', 'Write the tests')} in your own editor (Express, SQLite, sessions, tests, checked by \`bf check\`), then put a React client on it with ${WEB('list', 'A fetch client and the task list')}. The two challenges marked core here, \`make-api-sqlite\` and \`final-boss\`, are the in-browser rehearsal for that work.`,
    tiers: { 'make-api-sqlite': 'core', 'final-boss': 'core' },
    exercises: [
      reviewEx({
        slug: 'review-create-handler', title: 'Review: admins can create todos for others', skills: ['authorization', 'injection-defense'],
        prompt: 'A teammate\'s pull request lets admins create todos for other users and adds a search route. Review the diff: flag each problem line and tag it. Leave the correct lines alone.',
        before: code`
          router.post('/todos', requireAuth, (req, res) => {
            const title = String(req.body.title ?? '').trim();
            if (!title) return res.status(422).json({ error: 'title is required' });
            const info = db.prepare('INSERT INTO todos (owner_id, title) VALUES (?, ?)').run(req.user.id, title);
            res.status(201).json({ id: Number(info.lastInsertRowid), title, done: 0 });
          });
        `,
        after: code`
          router.post('/todos', requireAuth, (req, res) => {
            const title = String(req.body.title ?? '').trim();
            if (!title) return res.status(422).json({ error: 'title is required' });
            const ownerId = req.body.ownerId ?? req.user.id;
            const info = db.prepare('INSERT INTO todos (owner_id, title) VALUES (?, ?)').run(ownerId, title);
            res.status(200).json({ id: Number(info.lastInsertRowid), title, done: 0 });
          });

          router.get('/todos/search', requireAuth, (req, res) => {
            const rows = db.prepare(\`SELECT id, title FROM todos WHERE owner_id = ? AND title LIKE '%\${req.query.q}%'\`).all(req.user.id);
            res.json(rows);
          });
        `,
        issues: [
          { match: 'req.body.ownerId', category: 'security', note: 'Ownership comes from the body, so any signed-in user can create todos as anyone. Read it from the session, and allow another owner only after an explicit admin role check.' },
          { match: 'status(200)', category: 'bug', note: 'Creating a resource answers 201 Created; the old code was right, and clients and tests key off the number.' },
          { match: "LIKE '%${req.query.q}%'", category: 'security', note: 'The search term is pasted into the SQL text: SQL injection. Bind it: `title LIKE \'%\' || ? || \'%\'`.' },
        ],
        explanation: 'Each issue is one of the course\'s rules broken in a plausible way: identity flows from auth, never from the body; status codes are part of the contract; every value is a bound parameter. A reviewer who checks those three things on every handler catches most CRUD security bugs before they ship.',
      }),
    ],
    explain: {
      slug: 'explain-request-pipeline', title: 'Explain it: the request pipeline',
      prompt: 'explain the order of the stages a create request passes through (auth, validation, service, repository), and why the owner comes from the token rather than the body.',
      solution: 'Auth runs first, so an anonymous caller gets a 401 before it can learn anything from validation errors; then validation answers 422 for a body that breaks a field rule, the service applies the business rules and the repository writes the row. The owner comes from the verified token because the body is client-controlled: trusting it would let anyone create rows as another user.',
      rubric: [
        ['order', 'Gives the order auth, validation, service, repository and says each stage can stop the request.'],
        ['auth-first', 'Explains why auth runs before validation (cheap rejection, nothing leaks to anonymous callers).'],
        ['identity', 'Says the owner id comes from the verified session or token, never from the request body.'],
      ],
      hint: 'Which stage would leak information if it ran before auth?',
      skills: ['authorization', 'crud-validation'],
    },
  },
};

/** Adds the explain-backs, project pointers, extra items and core marks to a module's lessons. */
export function withCore(mod) {
  return {
    ...mod,
    lessons: mod.lessons.map((l) => {
      const add = LESSONS[l.id];
      if (!add) return l;
      const ids = new Set(l.exercises.map((e) => e.id));
      for (const slug of [...Object.keys(add.tiers ?? {}), ...Object.keys(add.extraTests ?? {})]) if (!ids.has(slug)) throw new Error(`withCore: ${l.id} has no exercise ${slug}`);
      const patched = (e) => ({
        ...e,
        ...(add.tiers?.[e.id] ? { tier: add.tiers[e.id] } : {}),
        ...(add.extraTests?.[e.id] ? { tests: [...e.tests, ...add.extraTests[e.id]] } : {}),
      });
      const exercises = [
        ...l.exercises.map(patched),
        ...(add.exercises ?? []),
        explain(add.explain),
      ];
      return { ...l, explanation: `${l.explanation.trimEnd()}\n\n### Build it for real\n\n${add.project}\n`, exercises };
    }),
  };
}

export const CORE_LESSONS = Object.keys(LESSONS);
