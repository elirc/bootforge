import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// The fake-res recorder the tests construct for handler exercises (same convention as the Express course).
const RES =
  'const res = { statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b){ this.body = b; return this; } };';

// Shared prompt tail restating the simulation convention.
const CONV =
  '\n\n*(Simulation convention, as in the Express course: there is no network and no Express here — `res` is a recorder the tests provide: `statusCode` starts at 200, `body` starts undefined, and `status(code)` / `json(body)` record their argument and return `res` so calls chain. A 204 response never calls `json`.)*';

// ---------- Lesson: choosing-status-codes ----------

const choosingStatusCodesLesson = lesson(
  'choosing-status-codes',
  'Choosing Status Codes',
  `
## Codes are API design decisions

The HTTP course taught what the status classes mean. Designing an API means making the *judgment calls* between near-neighbors — and writing them down so every endpoint answers the same way. The decisions that come up weekly:

- **201 vs 200**: creation returns \`201 Created\` (classically with a \`Location\` header pointing at the new resource). Returning 200 for a create works but throws away information clients can use.
- **204 vs 200**: a successful DELETE (or an update with nothing to say) returns \`204 No Content\` — status only, no body.
- **400 vs 422**: a convention this course adopts: \`400\` for requests that are malformed at the protocol level (unparseable JSON, invalid cursor), \`422 Unprocessable Entity\` for well-formed JSON that fails *business validation* (email too short). Some APIs use 400 for both; what matters is picking one rule and applying it everywhere.
- **401 vs 403**: 401 "we don't know who you are" (missing/bad credentials — try authenticating); 403 "we know exactly who you are, and the answer is no".
- **404 vs 403**: returning 404 for resources the caller may not know exist avoids confirming their existence — a deliberate information-hiding choice.
- **409**: the request conflicts with current state — duplicate unique value, version conflict, already-processed.

### Worked example: is it retryable?

\`\`\`js
const RETRYABLE = [408, 429, 502, 503, 504];
RETRYABLE.includes(503)  // true — the server said "temporarily unavailable"
RETRYABLE.includes(400)  // false — the request itself is wrong; retrying resends the bug
\`\`\`

Line by line: 408/429 mean "timing problem" (timeout, rate limit), 502/503/504 mean "infrastructure hiccup between client and app" — all plausibly transient, so automated retry is reasonable. A 4xx validation failure or a plain 500 is not on the list: retrying an unchanged broken request cannot succeed, and blind 500 retries can double-charge a card.

### Common mistakes

- \`200\` with \`{ "error": ... }\` in the body — caches, monitors, and clients all read the status first.
- 401 for "logged in but not allowed" (that is 403).
- Retrying POST on 500 without an idempotency key (module 5 fixes this properly).
`,
  [
    quiz({
      slug: 'quiz-created',
      prompt: 'A POST successfully creates a resource. The most informative success response is:',
      options: [
        '`200 OK` with the resource',
        "`201 Created` (classically with a `Location` header naming the new resource's URL)",
        '`204 No Content`',
        '`302 Found`, redirecting the client straight to the URL of the newly created resource',
      ],
      answer: 1,
      skills: ['error-contracts', 'http-semantics'],
      explanation:
        "201 says specifically 'your request created something', and the Location header tells the client where that something now lives — enabling the POST-then-GET pattern without guessing URLs. 200 is not wrong, just mute; 204 discards the one thing the client most wants after a create (the new id).",
    }),
    quiz({
      slug: 'quiz-delete-success',
      prompt: 'DELETE `/sessions/42` succeeds and there is nothing useful to return. The response is:',
      options: [
        '`200` with `{ "deleted": true }`',
        '`204 No Content` — success signaled by status alone, body absent',
        '`404 Not Found` — after the delete, the resource no longer exists at that URL',
        '`202 Accepted`',
      ],
      answer: 1,
      skills: ['error-contracts', 'http-semantics'],
      explanation:
        "204 is the precise fit: the operation succeeded and the body is intentionally absent — clients must not even try to parse one. Answering 404 after a successful delete confuses 'it is gone because I deleted it' with 'it was never here'; 202 means 'queued, not done yet', which is a different promise entirely.",
    }),
    quiz({
      slug: 'quiz-400-vs-422',
      prompt: "Under this course's convention, a request with syntactically valid JSON whose `email` field fails validation gets:",
      options: [
        '`400` — all client errors are 400',
        '`422` — the request was well-formed but fails business validation; `400` is reserved for malformed requests (unparseable JSON, bad cursor)',
        '`500` — validation happens on the server',
        '`406 Not Acceptable`',
      ],
      answer: 1,
      skills: ['error-contracts', 'http-semantics'],
      explanation:
        "The split gives clients a useful signal: 400 means 'your request never made it past parsing — fix the encoding/syntax', 422 means 'we understood you perfectly and the DATA is wrong — show the field errors to the user'. Plenty of respectable APIs collapse both into 400; the design sin is not picking 400 over 422, it is being inconsistent between endpoints.",
    }),
    quiz({
      slug: 'quiz-401-403',
      prompt: 'A correctly authenticated user requests a resource their role cannot access. The status is:',
      options: [
        '`401` — authorization failed',
        "`403 Forbidden` — identity is known, permission is denied; `401` means missing or invalid credentials",
        '`404` is never acceptable here',
        '`400 Bad Request` — the request itself was wrong, since this user should never have sent it at all',
      ],
      answer: 1,
      skills: ['error-contracts', 'http-semantics'],
      explanation:
        "The names mislead: 401 is labeled 'Unauthorized' but means UNAUTHENTICATED (who are you? — retry with credentials); 403 means authenticated-but-forbidden (we know who you are; no). The distinction drives client behavior: 401 → show the login screen; 403 → show 'access denied'. (And some APIs deliberately answer 404 instead of 403 to avoid confirming a resource exists — an information-hiding choice, which is why option 3 is wrong.)",
    }),
    quiz({
      slug: 'quiz-conflict',
      prompt: 'A client registers a username that already exists (a unique constraint). The conventional status is:',
      options: [
        '`409 Conflict` — the request is valid but collides with current server state',
        '`422` — validation failed, because the submitted value is already taken by another record',
        '`500` — the database threw',
        '`403` — not allowed',
      ],
      answer: 0,
      skills: ['error-contracts', 'http-semantics'],
      explanation:
        "The payload is well-formed AND valid in isolation — it just collides with state the client could not see. That is exactly what 409 exists for (duplicates, version conflicts, double-processing). Surfacing it as 500 is the classic leak of an unhandled database constraint error; mapping constraint violations to 409 is an explicit design task in every CRUD API.",
    }),
    outputEx({
      slug: 'output-status-classes',
      code: code`
        const codes = [201, 204, 404, 422, 503];
        for (const code of codes) {
          console.log(code + ' -> ' + Math.floor(code / 100) + 'xx');
        }
      `,
      skills: ['error-contracts', 'http-semantics'],
      hints: ['Integer-divide by 100 to get the class digit.'],
      explanation:
        'The class is just the hundreds digit, which is why generic client code can branch on `Math.floor(code / 100)` without knowing every individual code: 2 = success, 4 = your fault, 5 = our fault. Specific codes refine the story; the class is the contract every intermediary understands.',
    }),
    fnEx({
      slug: 'status-class',
      title: 'Classify a status code',
      prompt:
        "Export `statusClass(code)` → `'informational'` (1xx), `'success'` (2xx), `'redirect'` (3xx), `'client-error'` (4xx), `'server-error'` (5xx).",
      fn: 'statusClass',
      cases: [
        { args: [102], expect: 'informational' },
        { args: [204], expect: 'success' },
        { args: [308], expect: 'redirect' },
        { args: [429], expect: 'client-error' },
        { args: [503], expect: 'server-error' },
      ],
      difficulty: 2,
      skills: ['error-contracts', 'http-semantics'],
      starter: 'export function statusClass(code) {\n  // your code here\n}\n',
      solution: code`
        export function statusClass(code) {
          const classes = {
            1: 'informational',
            2: 'success',
            3: 'redirect',
            4: 'client-error',
            5: 'server-error',
          };
          return classes[Math.floor(code / 100)];
        }
      `,
      hints: ["The first digit of the code decides the class.", 'Math.floor(code / 100) gives the class digit; a lookup object maps it to the name.'],
      explanation:
        'A lookup table beats an if-chain here: the mapping IS data, and reading it as data makes the function self-documenting. This classification is what fetch wrappers, monitoring dashboards, and retry policies all branch on before (or instead of) looking at specific codes.',
    }),
    fnEx({
      slug: 'is-retryable',
      title: 'Retry policy',
      prompt:
        'Export `isRetryable(code)` → `true` exactly for `408, 429, 502, 503, 504` — the transient timing/infrastructure failures. Everything else (including 400, 404, and plain 500) → `false`.',
      fn: 'isRetryable',
      cases: [
        { args: [429], expect: true },
        { args: [503], expect: true },
        { args: [504], expect: true },
        { args: [400], expect: false },
        { args: [404], expect: false },
        { args: [500], expect: false },
      ],
      difficulty: 2,
      skills: ['error-contracts', 'http-semantics'],
      starter: 'export function isRetryable(code) {\n  // your code here\n}\n',
      solution: 'const RETRYABLE = [408, 429, 502, 503, 504];\n\nexport function isRetryable(code) {\n  return RETRYABLE.includes(code);\n}',
      hints: ["The retryable codes are not a contiguous range, so a range check gets 500 and 501 wrong.", 'An explicit allowlist array and includes — not a range check.'],
      explanation:
        "The list is an allowlist on purpose: retrying is only safe when the failure is plausibly transient AND retrying cannot make things worse. A 4xx means the request itself is wrong — resending it verbatim resends the bug. Plain 500 is excluded because the request may have PARTIALLY succeeded (did the charge go through?); safe 500-retries require idempotency keys, which module 5 builds.",
    }),
    fnEx({
      slug: 'status-for-outcome',
      title: 'Domain outcome → status',
      prompt: code`
        Export \`statusForOutcome(outcome)\` mapping domain outcome strings to status codes:
        \`'ok'\` → 200, \`'created'\` → 201, \`'deleted'\` → 204, \`'unauthenticated'\` → 401, \`'forbidden'\` → 403, \`'not-found'\` → 404, \`'conflict'\` → 409, \`'validation-failed'\` → 422, \`'rate-limited'\` → 429. Anything unknown → 500.
      `,
      fn: 'statusForOutcome',
      cases: [
        { args: ['created'], expect: 201 },
        { args: ['deleted'], expect: 204 },
        { args: ['validation-failed'], expect: 422 },
        { args: ['unauthenticated'], expect: 401 },
        { args: ['forbidden'], expect: 403 },
        { args: ['not-found'], expect: 404 },
        { args: ['conflict'], expect: 409 },
        { args: ['rate-limited'], expect: 429 },
        { args: ['ok'], expect: 200 },
        { args: ['exploded'], expect: 500 },
      ],
      difficulty: 2,
      skills: ['error-contracts', 'http-semantics'],
      starter: 'export function statusForOutcome(outcome) {\n  // your code here\n}\n',
      solution: code`
        const STATUS = {
          ok: 200,
          created: 201,
          deleted: 204,
          unauthenticated: 401,
          forbidden: 403,
          'not-found': 404,
          conflict: 409,
          'validation-failed': 422,
          'rate-limited': 429,
        };
        export function statusForOutcome(outcome) {
          return STATUS[outcome] ?? 500;
        }
      `,
      hints: ["A fixed mapping from string to number, with a default for anything not listed.", 'One lookup object, with ?? 500 as the fallback.'],
      explanation:
        'This table is the single source of truth a well-designed API keeps for the domain→HTTP translation: business code speaks in outcomes (`conflict`, `not-found`), ONE place converts them to wire codes, and every endpoint is automatically consistent. The 500 fallback is the honest default for "an outcome nobody anticipated" — an unknown failure is a server bug by definition.',
    }),
    fnEx({
      slug: 'parse-retry-after',
      title: 'Read a Retry-After header',
      prompt: code`
        Before a client can honour the server's Retry-After, it has to parse the header, and HTTP allows two forms: delay-seconds (\`'120'\`) or an HTTP-date (\`'Wed, 21 Oct 2026 07:28:00 GMT'\`). Export \`parseRetryAfter(value, nowMs)\` returning the wait in milliseconds, or \`null\` when the header is unusable:
        - \`null\`/\`undefined\`/empty → \`null\`.
        - Only digits (after trimming) → seconds × 1000.
        - A string ending in \`' GMT'\` that \`Date.parse\` understands → \`date - nowMs\`, but never below \`0\` (a date in the past means "retry now").
        - Anything else (\`'soon'\`, \`'-5'\`, \`'1.5'\`) → \`null\`. Clients must not guess.
      `,
      fn: 'parseRetryAfter',
      cases: [
        { args: ['120', 0], expect: 120000 },
        { args: [' 3 ', 0], expect: 3000 },
        { args: ['Wed, 21 Oct 2026 07:28:00 GMT', 1792567650000], expect: 30000 },
        { args: ['Wed, 21 Oct 2026 07:28:00 GMT', 1792567740000], expect: 0 },
        { args: ['soon', 0], expect: null },
        { args: ['-5', 0], expect: null },
        { args: ['1.5', 0], expect: null },
        { args: [null, 0], expect: null },
        { args: ['', 0], expect: null },
      ],
      difficulty: 2,
      skills: ['error-contracts', 'http-semantics'],
      reviewOf: 'api-design/error-contracts/choosing-status-codes/retry-plan',
      starter: 'export function parseRetryAfter(value, nowMs) {\n  // your code here\n}\n',
      solution: code`
        export function parseRetryAfter(value, nowMs) {
          if (typeof value !== 'string') return null;
          const v = value.trim();
          if (v === '') return null;
          if (/^\\d+$/.test(v)) return Number(v) * 1000;
          if (v.endsWith(' GMT')) {
            const at = Date.parse(v);
            if (Number.isFinite(at)) return Math.max(0, at - nowMs);
          }
          return null;
        }
      `,
      hints: [
        'Check the digits-only form first with a regex like /^\\d+$/ — it rejects signs and decimals for free.',
        'For the date form, Date.parse returns NaN on failure; compare against nowMs and clamp with Math.max(0, ...).',
        'Every other input is null — do not fall back to Number(value) or a default delay.',
      ],
      explanation:
        'Retry-After is the server telling the client when capacity returns, but the value crosses the network as text in one of two formats, so the client must parse it strictly. The digits-only regex accepts exactly the delay-seconds grammar (no `-5`, no `1.5`). Clamping a past date to 0 handles clock skew between client and server. Returning `null` for anything else lets the caller fall back to its own backoff instead of acting on a misread header.',
    }),
    fnEx({
      slug: 'retry-plan',
      title: 'Challenge: a retry planner',
      prompt: code`
        Export \`retryPlan(code, attempt, retryAfterSeconds)\` deciding what a client should do after a failed request:
        - Non-retryable code (not in 408/429/502/503/504) → \`{ retry: false }\`.
        - Retryable with \`retryAfterSeconds\` a number (the server's Retry-After header) → \`{ retry: true, delayMs: retryAfterSeconds * 1000 }\` — the server's word overrides everything.
        - Retryable with \`retryAfterSeconds\` \`null\` → exponential backoff: \`delayMs = 100 * 2 ** attempt\`, capped at 5000. (\`attempt\` is 0-based.)
      `,
      fn: 'retryPlan',
      cases: [
        { args: [404, 0, null], expect: { retry: false } },
        { args: [503, 0, null], expect: { retry: true, delayMs: 100 } },
        { args: [503, 3, null], expect: { retry: true, delayMs: 800 } },
        { args: [502, 10, null], expect: { retry: true, delayMs: 5000 } },
        { args: [429, 1, 30], expect: { retry: true, delayMs: 30000 } },
        { args: [400, 2, 30], expect: { retry: false } },
      ],
      difficulty: 3,
      skills: ['error-contracts', 'http-semantics'],
      starter: 'export function retryPlan(code, attempt, retryAfterSeconds) {\n  // your code here\n}\n',
      solution: code`
        const RETRYABLE = [408, 429, 502, 503, 504];
        export function retryPlan(code, attempt, retryAfterSeconds) {
          if (!RETRYABLE.includes(code)) return { retry: false };
          if (typeof retryAfterSeconds === 'number') {
            return { retry: true, delayMs: retryAfterSeconds * 1000 };
          }
          return { retry: true, delayMs: Math.min(100 * 2 ** attempt, 5000) };
        }
      `,
      hints: [
        'Three rules, in priority order: not retryable → server-specified delay → computed backoff.',
        '2 ** attempt doubles each time; Math.min applies the cap.',
        'A Retry-After on a non-retryable code changes nothing — the retryability check comes first.',
      ],
      explanation:
        'The priority order encodes who knows best: the allowlist knows which failures can EVER succeed on retry; the server’s Retry-After (when present) knows exactly when capacity returns, so it overrides the guess; exponential backoff is the polite default guess that spaces retries out instead of stampeding a recovering service. The cap keeps attempt 30 from computing a 34-year delay. The last case is the subtle one: a Retry-After header on a 400 is noise — the request is wrong, and no amount of waiting fixes it.',
    }),
  ]
);

// ---------- Lesson: error-envelopes ----------

const errorEnvelopesLesson = lesson(
  'error-envelopes',
  'Error Envelopes & Domain Mapping',
  `
## Every error, same shape

Clients write error-handling code ONCE if — and only if — every error your API emits has the same shape. This course standardizes on the envelope used in the Express course:

\`\`\`js
{ error: { code: 'NOT_FOUND', message: 'user not found' } }
// and, for validation:
{ error: { code: 'VALIDATION_FAILED', message: 'validation failed',
           details: { fields: [{ field: 'email', code: 'min' }] } } }
\`\`\`

Three rules make the envelope work:

1. **\`code\` is a stable, SCREAMING_SNAKE machine string.** Clients branch on it (\`if (body.error.code === 'RATE_LIMITED')\`). Messages are for humans and may be reworded any time; codes are contract and never change meaning.
2. **\`details\` is optional and structured** — the validation field array from module 3 slots straight in.
3. **500s say nothing true.** An unexpected error's message often contains stack frames, SQL, file paths — reconnaissance gold. The envelope for an unmapped failure is always the generic \`{ code: 'INTERNAL', message: 'internal error' }\`, while the real error goes to your logs.

The second half of this lesson is the **mapping layer**: business logic throws/returns *domain* errors (\`{ kind: 'not-found' }\`) with no knowledge of HTTP, and one function at the edge translates them to a status + envelope. Handlers written this way are testable with the same fake-\`res\` recorder as the Express course — \`status()\` and \`json()\` record what you send, tests inspect the recording.

### Common mistakes

- Branching on \`error.message\` text in clients — messages change; codes are forever.
- Different shapes per endpoint (\`{ err: ... }\` here, \`{ errors: [...] }\` there) — clients end up with per-endpoint parsing.
- Passing a caught exception's \`.message\` into a 500 body — that string was written for your logs, not for strangers.
`,
  [
    quiz({
      slug: 'quiz-stable-codes',
      prompt: 'Why does the envelope carry `code: "RATE_LIMITED"` when the HTTP status 429 already says that?',
      options: [
        'It does not — the code field is redundant',
        'Machine-readable codes can be FINER-grained than status codes (one 422 can be VALIDATION_FAILED or BUSINESS_RULE), stay stable while messages change, and survive proxies that rewrite statuses',
        'HTTP statuses are not visible to JavaScript clients',
        'Codes make responses smaller',
      ],
      answer: 1,
      skills: ['error-contracts'],
      explanation:
        'A status code is one of ~60 standardized values; your domain has more failure kinds than that. The body code subdivides (`CURSOR_INVALID` vs `FILTER_INVALID`, both 400) and gives clients something stable to branch on — while the human message stays free to improve. When both exist, keep them consistent: the course maps each code to exactly one status.',
    }),
    quiz({
      slug: 'quiz-500-leak',
      prompt: 'An unhandled exception reaches your error handler: `Error: connect ECONNREFUSED db.internal:5432`. What goes in the 500 response body?',
      options: [
        'The message — clients deserve details',
        "A generic envelope like `{ error: { code: 'INTERNAL', message: 'internal error' } }`; the real message is only logged",
        'The full stack trace, for easier bug reports',
        'Nothing at all — close the connection without sending any response, so no internal detail can possibly leak to the client',
      ],
      answer: 1,
      skills: ['error-contracts'],
      explanation:
        "That message just told an attacker your database engine, internal hostname, and port. Unexpected errors were never written with strangers in mind, so the edge replaces them wholesale: generic envelope out, full detail (message, stack, request id) into the logs. The request id can even go in BOTH — letting support correlate a user report with the log line without leaking anything.",
    }),
    outputEx({
      slug: 'output-envelope-recorder',
      code: code`
        const res = {
          statusCode: 200,
          body: undefined,
          status(c) { this.statusCode = c; return this; },
          json(b) { this.body = b; return this; },
        };
        function reject(req, res) {
          res.status(422).json({ error: { code: 'VALIDATION_FAILED', message: 'validation failed' } });
        }
        reject({ body: {} }, res);
        console.log(res.statusCode);
        console.log(res.body.error.code);
      `,
      skills: ['error-contracts'],
      hints: ['The recorder stores whatever status/json were called with.'],
      explanation:
        'The same fake-res recorder from the Express course: the handler chains `status().json()`, the recorder stores both, the test (here, console.log) inspects the recording. No server, no network — and everything you practice transfers to real Express unchanged.',
    }),
    fnEx({
      slug: 'error-body',
      title: 'Build the envelope',
      prompt:
        "Export `errorBody(code, message, details)` → `{ error: { code, message } }`, including a `details` key inside `error` ONLY when the third argument is provided.",
      fn: 'errorBody',
      cases: [
        { args: ['NOT_FOUND', 'user not found'], expect: { error: { code: 'NOT_FOUND', message: 'user not found' } } },
        {
          args: ['VALIDATION_FAILED', 'validation failed', { fields: [{ field: 'email', code: 'min' }] }],
          expect: { error: { code: 'VALIDATION_FAILED', message: 'validation failed', details: { fields: [{ field: 'email', code: 'min' }] } } },
        },
        { args: ['RATE_LIMITED', 'too many requests'], expect: { error: { code: 'RATE_LIMITED', message: 'too many requests' } } },
      ],
      difficulty: 2,
      skills: ['error-contracts'],
      starter: 'export function errorBody(code, message, details) {\n  // your code here\n}\n',
      solution: code`
        export function errorBody(code, message, details) {
          const error = { code, message };
          if (details !== undefined) error.details = details;
          return { error };
        }
      `,
      hints: ["details is optional: when it is not passed, the key must not appear at all, not even with an undefined value.", 'Build { code, message } first; conditionally attach details; wrap in { error }.'],
      explanation:
        'Conditionally ATTACHING the key (rather than always setting `details: undefined`) keeps the serialized JSON clean — `JSON.stringify` drops undefined values inconsistently between objects and arrays, so explicit omission is the predictable choice. Funneling every error through one builder function is how an API guarantees the envelope never drifts between endpoints.',
    }),
    fnEx({
      slug: 'validation-error-body',
      title: 'The validation envelope',
      prompt:
        "Export `validationErrorBody(fieldErrors)` wrapping module 3's field-error arrays in the standard envelope: `{ error: { code: 'VALIDATION_FAILED', message: 'validation failed', details: { fields: fieldErrors } } }`.",
      fn: 'validationErrorBody',
      cases: [
        {
          args: [[{ field: 'email', code: 'required' }]],
          expect: { error: { code: 'VALIDATION_FAILED', message: 'validation failed', details: { fields: [{ field: 'email', code: 'required' }] } } },
        },
        {
          args: [[{ field: 'age', code: 'min' }, { field: 'role', code: 'enum' }]],
          expect: { error: { code: 'VALIDATION_FAILED', message: 'validation failed', details: { fields: [{ field: 'age', code: 'min' }, { field: 'role', code: 'enum' }] } } },
        },
        { args: [[{ field: 'name', code: 'too_long' }, { field: 'age', code: 'type' }]], expect: { error: { code: 'VALIDATION_FAILED', message: 'validation failed', details: { fields: [{ field: 'name', code: 'too_long' }, { field: 'age', code: 'type' }] } } }, label: 'several field errors keep their order' },
      ],
      difficulty: 2,
      skills: ['error-contracts', 'crud-validation'],
      starter: 'export function validationErrorBody(fieldErrors) {\n  // your code here\n}\n',
      solution: code`
        export function validationErrorBody(fieldErrors) {
          return {
            error: {
              code: 'VALIDATION_FAILED',
              message: 'validation failed',
              details: { fields: fieldErrors },
            },
          };
        }
      `,
      hints: ["Only the field list varies; the code and message are fixed strings.", 'Fixed code and message; the field array slots into details.fields.'],
      explanation:
        'This is where module 3 meets module 4: the validator produces `[{ field, code }]`, and this wrapper gives that array its standard place in the envelope — under `details.fields`, with the outer code fixed at `VALIDATION_FAILED`. Clients learn ONE drill: see `VALIDATION_FAILED`, walk `details.fields`, mark each named form field.',
    }),
    codeEx({
      slug: 'send-error',
      title: 'Send an error through res',
      prompt: `Export \`sendError(res, status, code, message)\` that responds with the given status and the standard envelope \`{ error: { code, message } }\`.${CONV}`,
      difficulty: 2,
      skills: ['error-contracts'],
      starter: 'export function sendError(res, status, code, message) {\n  // your code here\n}\n',
      solution: code`
        export function sendError(res, status, code, message) {
          res.status(status).json({ error: { code, message } });
        }
      `,
      tests: [
        {
          name: 'records status and envelope',
          code: `assert.equal(typeof mod.sendError, 'function', 'export sendError'); ${RES} mod.sendError(res, 404, 'NOT_FOUND', 'no such user'); assert.equal(res.statusCode, 404); assert.deepStrictEqual(res.body, { error: { code: 'NOT_FOUND', message: 'no such user' } });`,
        },
        {
          name: 'works for any status/code pair',
          code: `${RES} mod.sendError(res, 429, 'RATE_LIMITED', 'too many requests'); assert.equal(res.statusCode, 429); assert.deepStrictEqual(res.body, { error: { code: 'RATE_LIMITED', message: 'too many requests' } });`,
        },
        {
          name: 'another status and envelope',
          code: `${RES} mod.sendError(res, 503, 'UNAVAILABLE', 'try again later'); assert.equal(res.statusCode, 503); assert.deepStrictEqual(res.body, { error: { code: 'UNAVAILABLE', message: 'try again later' } });`,
        },
      ],
      hints: ["The recorder's status() returns res, so you can chain json() on it.", 'One chained statement: status(...).json(envelope).'],
      explanation:
        'Every error an API sends should pass through one function like this — it is the chokepoint that makes the envelope impossible to get wrong per-endpoint. The chain works because `status()` returns `res` (in the recorder and in real Express alike); the recorder then holds both values for the test to inspect.',
    }),
    codeEx({
      slug: 'get-user-handler',
      title: 'Fetch-or-404',
      prompt: `Export \`getUserHandler(req, res, users)\` where \`users\` is the injected array of user objects (each with a numeric \`id\`). Look up the user whose id matches \`req.params.id\` (a STRING — compare \`String(user.id) === req.params.id\`). Found → \`200\` with \`{ data: user }\`; not found → \`404\` with \`{ error: { code: 'NOT_FOUND', message: 'user not found' } }\`.${CONV}`,
      difficulty: 2,
      skills: ['error-contracts'],
      starter: 'export function getUserHandler(req, res, users) {\n  // your code here\n}\n',
      solution: code`
        export function getUserHandler(req, res, users) {
          const user = users.find((u) => String(u.id) === req.params.id);
          if (user === undefined) {
            res.status(404).json({ error: { code: 'NOT_FOUND', message: 'user not found' } });
            return;
          }
          res.status(200).json({ data: user });
        }
      `,
      tests: [
        {
          name: 'found user → 200 with data envelope',
          code: `assert.equal(typeof mod.getUserHandler, 'function', 'export getUserHandler'); ${RES} const USERS = [{ id: 1, name: 'Ada' }, { id: 2, name: 'Grace' }]; mod.getUserHandler({ params: { id: '2' } }, res, USERS); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { data: { id: 2, name: 'Grace' } });`,
        },
        {
          name: 'missing user → 404 envelope',
          code: `${RES} const USERS = [{ id: 1, name: 'Ada' }]; mod.getUserHandler({ params: { id: '99' } }, res, USERS); assert.equal(res.statusCode, 404); assert.deepStrictEqual(res.body, { error: { code: 'NOT_FOUND', message: 'user not found' } });`,
        },
        {
          name: 'users are not stored in id order',
          code: `${RES} const USERS = [{ id: 5, name: 'Eve' }, { id: 1, name: 'Ada' }]; mod.getUserHandler({ params: { id: '1' } }, res, USERS); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { data: { id: 1, name: 'Ada' } });`,
        },
      ],
      hints: [
        'req.params.id is a string; the user ids are numbers — compare on a common type.',
        'Respond-and-return on the 404 path, then the success path needs no else.',
      ],
      explanation:
        'Fetch-or-404 is the most common handler shape in any API, and both halves speak the standard envelopes: `{ data }` on success, `{ error }` on failure — a client can tell them apart by shape alone. The `String(u.id)` comparison handles the eternal path-params-are-strings mismatch, and the early `return` after responding is the double-respond vaccine the Express course drilled.',
    }),
    codeEx({
      slug: 'create-note-handler',
      title: 'Validate-or-422',
      prompt: `Export \`createNoteHandler(req, res)\`. If \`req.body.text\` is a nonempty string (after trim), respond \`201\` with \`{ data: { id: 1, text: req.body.text } }\` (this simulation always assigns id 1). Otherwise respond \`422\` with the validation envelope: \`{ error: { code: 'VALIDATION_FAILED', message: 'validation failed', details: { fields: [{ field: 'text', code: 'required' }] } } }\`.${CONV}`,
      difficulty: 2,
      skills: ['error-contracts', 'crud-validation'],
      starter: 'export function createNoteHandler(req, res) {\n  // your code here\n}\n',
      solution: code`
        export function createNoteHandler(req, res) {
          const text = req.body?.text;
          if (typeof text !== 'string' || text.trim() === '') {
            res.status(422).json({
              error: {
                code: 'VALIDATION_FAILED',
                message: 'validation failed',
                details: { fields: [{ field: 'text', code: 'required' }] },
              },
            });
            return;
          }
          res.status(201).json({ data: { id: 1, text } });
        }
      `,
      tests: [
        {
          name: 'valid body → 201 with created note',
          code: `assert.equal(typeof mod.createNoteHandler, 'function', 'export createNoteHandler'); ${RES} mod.createNoteHandler({ body: { text: 'hello' } }, res); assert.equal(res.statusCode, 201); assert.deepStrictEqual(res.body, { data: { id: 1, text: 'hello' } });`,
        },
        {
          name: 'missing text → 422 validation envelope',
          code: `${RES} mod.createNoteHandler({ body: {} }, res); assert.equal(res.statusCode, 422); assert.deepStrictEqual(res.body, { error: { code: 'VALIDATION_FAILED', message: 'validation failed', details: { fields: [{ field: 'text', code: 'required' }] } } });`,
        },
        {
          name: 'whitespace-only text is also invalid',
          code: `${RES} mod.createNoteHandler({ body: { text: '   ' } }, res); assert.equal(res.statusCode, 422);`,
        },
      ],
      hints: [
        "Guard first: typeof text !== 'string' || text.trim() === ''.",
        'The 422 body is exactly the validationErrorBody shape from earlier in this lesson.',
      ],
      explanation:
        'Guard-first (reject, respond, return) keeps the happy path unindented at the bottom — the shape that scales when validation grows to ten fields. The whitespace-only test is there because `\'   \'` passes a truthiness check but is not a note anyone meant to write; `trim()` in the guard is the difference. 201 + the created resource (with its new id) completes the create contract from the status-codes lesson.',
    }),
    codeEx({
      slug: 'delete-user-handler',
      title: 'Delete-or-404 (and the 204 rule)',
      prompt: `Export \`deleteUserHandler(req, res, users)\`: if a user with \`String(user.id) === req.params.id\` exists in the injected \`users\` array, respond \`204\` and do NOT call \`json\` at all (the body must stay \`undefined\`); otherwise respond \`404\` with \`{ error: { code: 'NOT_FOUND', message: 'user not found' } }\`.${CONV}`,
      difficulty: 2,
      skills: ['error-contracts', 'http-semantics'],
      starter: 'export function deleteUserHandler(req, res, users) {\n  // your code here\n}\n',
      solution: code`
        export function deleteUserHandler(req, res, users) {
          const exists = users.some((u) => String(u.id) === req.params.id);
          if (!exists) {
            res.status(404).json({ error: { code: 'NOT_FOUND', message: 'user not found' } });
            return;
          }
          res.status(204);
        }
      `,
      tests: [
        {
          name: 'existing user → 204 with NO body',
          code: `assert.equal(typeof mod.deleteUserHandler, 'function', 'export deleteUserHandler'); ${RES} mod.deleteUserHandler({ params: { id: '1' } }, res, [{ id: 1 }]); assert.equal(res.statusCode, 204); assert.equal(res.body, undefined, '204 must not carry a body — do not call json');`,
        },
        {
          name: 'missing user → 404 envelope',
          code: `${RES} mod.deleteUserHandler({ params: { id: '9' } }, res, [{ id: 1 }]); assert.equal(res.statusCode, 404); assert.deepStrictEqual(res.body, { error: { code: 'NOT_FOUND', message: 'user not found' } });`,
        },
        {
          name: 'finds a user that is not first in the array',
          code: `${RES} mod.deleteUserHandler({ params: { id: '7' } }, res, [{ id: 3 }, { id: 7 }]); assert.equal(res.statusCode, 204); assert.equal(res.body, undefined, '204 must not carry a body');`,
        },
      ],
      hints: ['204 means status(204) and nothing else — no json call.', 'some() is enough; you do not need the user object itself.'],
      explanation:
        "The 204 contract has a negative space: what you DON'T call matters. The test pins `res.body === undefined`, which only holds if `json` never ran — sending `json({})` with a 204 violates the spec (and real Express would strip it inconsistently). The 404 side keeps the uniform envelope, so clients distinguish 'deleted' from 'never existed' by status alone.",
    }),
    fnEx({
      slug: 'map-domain-error',
      title: 'Domain error → status + body',
      prompt: code`
        Export \`mapDomainError(err)\` translating a domain error \`{ kind, message, fields? }\` into \`{ status, body }\`:
        - \`'not-found'\` → 404 \`NOT_FOUND\` · \`'forbidden'\` → 403 \`FORBIDDEN\` · \`'unauthenticated'\` → 401 \`UNAUTHORIZED\` · \`'conflict'\` → 409 \`CONFLICT\` — body \`{ error: { code, message: err.message } }\`.
        - \`'validation'\` → 422 \`VALIDATION_FAILED\`, additionally \`details: { fields: err.fields }\` when \`err.fields\` is present.
        - Any other kind → 500 with EXACTLY \`{ error: { code: 'INTERNAL', message: 'internal error' } }\` — never the domain message.
      `,
      fn: 'mapDomainError',
      cases: [
        {
          args: [{ kind: 'not-found', message: 'user not found' }],
          expect: { status: 404, body: { error: { code: 'NOT_FOUND', message: 'user not found' } } },
        },
        {
          args: [{ kind: 'conflict', message: 'username taken' }],
          expect: { status: 409, body: { error: { code: 'CONFLICT', message: 'username taken' } } },
        },
        {
          args: [{ kind: 'validation', message: 'validation failed', fields: [{ field: 'email', code: 'min' }] }],
          expect: { status: 422, body: { error: { code: 'VALIDATION_FAILED', message: 'validation failed', details: { fields: [{ field: 'email', code: 'min' }] } } } },
        },
        {
          args: [{ kind: 'db-on-fire', message: 'connect ECONNREFUSED db.internal:5432' }],
          expect: { status: 500, body: { error: { code: 'INTERNAL', message: 'internal error' } } },
        },
      ],
      difficulty: 2,
      skills: ['error-contracts'],
      starter: 'export function mapDomainError(err) {\n  // your code here\n}\n',
      solution: code`
        const TABLE = {
          'not-found': { status: 404, code: 'NOT_FOUND' },
          forbidden: { status: 403, code: 'FORBIDDEN' },
          unauthenticated: { status: 401, code: 'UNAUTHORIZED' },
          conflict: { status: 409, code: 'CONFLICT' },
          validation: { status: 422, code: 'VALIDATION_FAILED' },
        };
        export function mapDomainError(err) {
          const entry = TABLE[err.kind];
          if (entry === undefined) {
            return { status: 500, body: { error: { code: 'INTERNAL', message: 'internal error' } } };
          }
          const error = { code: entry.code, message: err.message };
          if (err.kind === 'validation' && err.fields !== undefined) {
            error.details = { fields: err.fields };
          }
          return { status: entry.status, body: { error } };
        }
      `,
      hints: [
        'A lookup table of kind → { status, code }; the fallback branch is the 500.',
        'Only mapped kinds may carry their message outward. The fallback uses a FIXED generic message.',
      ],
      explanation:
        'The table defines a trust boundary: kinds listed in it are errors the domain layer DESIGNED for the outside world, so their messages pass through; anything else is by definition unexpected, and its message (which could contain hostnames, SQL, stack frames — see the last case) is replaced wholesale. Business logic never learns HTTP numbers, HTTP code never learns business rules, and this one pure function is the entire interface between them.',
    }),
    codeEx({
      slug: 'async-handler',
      title: 'Catch what async handlers throw',
      prompt: code`
        Not every failure arrives as a tidy domain error. Some handlers simply \`throw\` or return a rejected promise. Export \`asyncHandler(handler)\` returning a NEW async function \`(req, res)\` that awaits \`handler(req, res)\` and, if it throws or rejects, responds with an error envelope that carries \`requestId: req.id\`:
        - The thrown error has \`expose === true\` and a numeric \`status\` from 400 to 499 → respond with that status and \`{ error: { code: err.code, message: err.message, requestId } }\` (a deliberate client error).
        - Anything else (a TypeError, a database error, an exposed error with a 5xx status) → \`500\` with \`{ error: { code: 'INTERNAL', message: 'internal error', requestId } }\`. Leak nothing.
        - A handler that succeeds is left alone: its own response stands.${CONV}
      `,
      difficulty: 2,
      skills: ['error-contracts', 'error-handling'],
      reviewOf: 'api-design/error-contracts/error-envelopes/handle-error',
      starter: 'export function asyncHandler(handler) {\n  // your code here\n}\n',
      solution: code`
        export function asyncHandler(handler) {
          return async (req, res) => {
            try {
              await handler(req, res);
            } catch (err) {
              const requestId = req.id;
              const isClientError =
                err !== null && typeof err === 'object' && err.expose === true &&
                typeof err.status === 'number' && err.status >= 400 && err.status <= 499;
              if (isClientError) {
                res.status(err.status).json({ error: { code: err.code, message: err.message, requestId } });
                return;
              }
              res.status(500).json({ error: { code: 'INTERNAL', message: 'internal error', requestId } });
            }
          };
        }
      `,
      tests: [
        {
          name: 'a successful handler keeps its own response',
          code: `assert.equal(typeof mod.asyncHandler, 'function', 'export asyncHandler'); ${RES} const wrapped = mod.asyncHandler(async (req, res) => { res.status(201).json({ data: { id: 1 } }); }); assert.equal(typeof wrapped, 'function', 'asyncHandler must return a function'); await wrapped({ id: 'req-1' }, res); assert.equal(res.statusCode, 201); assert.deepStrictEqual(res.body, { data: { id: 1 } });`,
        },
        {
          name: 'a rejected promise becomes a generic 500 with requestId',
          code: `${RES} const wrapped = mod.asyncHandler(async () => { throw new Error('connect ECONNREFUSED db.internal:5432'); }); await wrapped({ id: 'req-2' }, res); assert.equal(res.statusCode, 500); assert.deepStrictEqual(res.body, { error: { code: 'INTERNAL', message: 'internal error', requestId: 'req-2' } }); assert.ok(!JSON.stringify(res.body).includes('db.internal'), 'must not leak the internal message');`,
        },
        {
          name: 'a synchronous throw is caught too',
          code: `${RES} const wrapped = mod.asyncHandler((req) => req.body.missing.field); await wrapped({ id: 'req-3', body: {} }, res); assert.equal(res.statusCode, 500); assert.equal(res.body.error.code, 'INTERNAL'); assert.equal(res.body.error.requestId, 'req-3');`,
        },
        {
          name: 'an exposed 4xx error passes its status, code and message through',
          code: `${RES} const wrapped = mod.asyncHandler(async () => { const e = new Error('plan limit reached'); e.status = 409; e.code = 'PLAN_LIMIT'; e.expose = true; throw e; }); await wrapped({ id: 'req-4' }, res); assert.equal(res.statusCode, 409); assert.deepStrictEqual(res.body, { error: { code: 'PLAN_LIMIT', message: 'plan limit reached', requestId: 'req-4' } });`,
        },
        {
          name: 'expose on a 5xx status, or a status without expose, still gets the generic 500',
          code: `const r1 = { statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b){ this.body = b; return this; } }; const e1 = new Error('upstream secret'); e1.status = 503; e1.code = 'UPSTREAM'; e1.expose = true; await mod.asyncHandler(async () => { throw e1; })({ id: 'req-5' }, r1); assert.equal(r1.statusCode, 500); assert.deepStrictEqual(r1.body, { error: { code: 'INTERNAL', message: 'internal error', requestId: 'req-5' } }); const r2 = { statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b){ this.body = b; return this; } }; const e2 = new Error('row 7 locked'); e2.status = 400; e2.code = 'LOCKED'; await mod.asyncHandler(async () => { throw e2; })({ id: 'req-6' }, r2); assert.equal(r2.statusCode, 500); assert.equal(r2.body.error.message, 'internal error');`,
        },
      ],
      hints: [
        'Return an async arrow function; inside it, wrap `await handler(req, res)` in try/catch. Awaiting also catches synchronous throws.',
        'Treat an error as a client error only when ALL of these hold: expose === true, status is a number, and 400 <= status <= 499.',
        'Both catch branches put req.id into the envelope; only the 4xx branch may use err.message.',
      ],
      explanation:
        'Express 4 does not catch rejected promises from handlers, so real codebases wrap every async handler in exactly this function. The new failure case here is the unplanned exception: a TypeError or a database error carries internal details, so the safe default is the generic 500. An error can opt in to being shown only by being explicitly marked (`expose: true`) AND being a client-error status, which is the convention the http-errors package uses. The requestId goes on every path so a failed request can still be found in the logs.',
    }),
    codeEx({
      slug: 'handle-error',
      title: 'Challenge: the edge error handler',
      prompt: code`
        Export \`handleError(res, err, requestId)\` — the function the whole API funnels failures through. \`err\` is a domain error \`{ kind, message, fields? }\`; map it with the table from \`mapDomainError\` (not-found/forbidden/unauthenticated/conflict/validation, unknown → 500 INTERNAL with the generic message). Then:
        - The envelope's \`error\` object must ALWAYS include \`requestId\`.
        - Validation errors include \`details: { fields }\` when fields are present.
        - Unknown kinds must leak NOTHING from \`err.message\`.
        - Respond via \`res.status(...).json(...)\`.${CONV}
      `,
      difficulty: 3,
      skills: ['error-contracts'],
      starter: 'export function handleError(res, err, requestId) {\n  // your code here\n}\n',
      solution: code`
        const TABLE = {
          'not-found': { status: 404, code: 'NOT_FOUND' },
          forbidden: { status: 403, code: 'FORBIDDEN' },
          unauthenticated: { status: 401, code: 'UNAUTHORIZED' },
          conflict: { status: 409, code: 'CONFLICT' },
          validation: { status: 422, code: 'VALIDATION_FAILED' },
        };
        export function handleError(res, err, requestId) {
          const entry = TABLE[err.kind];
          if (entry === undefined) {
            res.status(500).json({ error: { code: 'INTERNAL', message: 'internal error', requestId } });
            return;
          }
          const error = { code: entry.code, message: err.message, requestId };
          if (err.kind === 'validation' && err.fields !== undefined) {
            error.details = { fields: err.fields };
          }
          res.status(entry.status).json({ error });
        }
      `,
      tests: [
        {
          name: 'known kind → mapped status, envelope carries requestId',
          code: `assert.equal(typeof mod.handleError, 'function', 'export handleError'); ${RES} mod.handleError(res, { kind: 'not-found', message: 'user not found' }, 'req-7'); assert.equal(res.statusCode, 404); assert.deepStrictEqual(res.body, { error: { code: 'NOT_FOUND', message: 'user not found', requestId: 'req-7' } });`,
        },
        {
          name: 'validation carries the field details',
          code: `${RES} mod.handleError(res, { kind: 'validation', message: 'validation failed', fields: [{ field: 'email', code: 'required' }] }, 'req-8'); assert.equal(res.statusCode, 422); assert.deepStrictEqual(res.body, { error: { code: 'VALIDATION_FAILED', message: 'validation failed', requestId: 'req-8', details: { fields: [{ field: 'email', code: 'required' }] } } });`,
        },
        {
          name: 'unknown kind → 500, generic message, nothing leaked',
          code: `${RES} mod.handleError(res, { kind: 'panic', message: 'stack: /srv/app/db.js:42 password=hunter2' }, 'req-9'); assert.equal(res.statusCode, 500); assert.deepStrictEqual(res.body, { error: { code: 'INTERNAL', message: 'internal error', requestId: 'req-9' } }); assert.ok(!JSON.stringify(res.body).includes('hunter2'), 'must not leak internal details');`,
        },
        {
          name: 'forbidden maps to 403',
          code: `${RES} mod.handleError(res, { kind: 'forbidden', message: 'admins only' }, 'req-a'); assert.equal(res.statusCode, 403); assert.equal(res.body.error.code, 'FORBIDDEN'); assert.equal(res.body.error.requestId, 'req-a');`,
        },
      ],
      hints: [
        'Start from mapDomainError and add requestId into the error object on every path — including the 500.',
        'The leak test serializes the whole body and greps for the secret: nothing from err.message may survive on the unknown path.',
        'Respond and return on the unknown branch; the known branch builds the error object then sends once.',
      ],
      explanation:
        'This is the function that makes "consistent errors" an architectural property instead of a team habit: every failure path converges here, so the envelope, the requestId, and the no-leak rule are enforced in one place. The requestId on EVERY path (especially the 500) is what turns a user’s screenshot into a findable log line — observability and security pulling the same direction: generic message out, correlation id out, real detail only in the logs.',
    }),
  ]
);

export default module_('error-contracts', 'Error Contracts & Status Codes', [
  choosingStatusCodesLesson,
  errorEnvelopesLesson,
]);
