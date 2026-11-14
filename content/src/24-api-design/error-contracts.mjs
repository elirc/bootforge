import { lesson, module_, fnEx, quiz, code } from '../_lib.mjs';

// Wave 15 (c12): the contract angle only. Status mechanics, the envelope and the error middleware are owned by
// http-rest and express-api; these lessons decide the ambiguous cases (house conventions) and the code catalog.

// ---------- Lesson: choosing-status-codes ----------

const choosingStatusCodesLesson = lesson(
  'choosing-status-codes',
  'Decide the Ambiguous Status Codes',
  `
## Retrieve first: the status by scenario

HTTP & REST owns the status codes: 201 with Location for a create, 204 with no body, 401 for "who are you?", 403 for "no", 404, 409 and 429, checked in a fixed order ([Status Codes](/lesson/http-rest/http/status-codes)). This lesson decides only the cases where two codes both sound right, once, as **house conventions** every endpoint in this track follows.

## The house conventions

| Scenario | House answer | Not | Why |
|---|---|---|---|
| Body is not JSON, or a query value cannot be parsed | **400** | 422 | The request cannot be read at all. |
| Valid JSON that breaks a rule (title too long) | **422** | 400 | Understood, then refused; the body lists every field error. |
| Username already taken | **409** | 422 | Valid on its own; it collides with data the client cannot see. |
| \`If-Match\` sent and the ETag is stale | **412** | 409 | The client's own precondition failed; it should re-fetch and retry the edit. |
| An update that needs \`If-Match\` arrives without one | **428** | 412 | Nothing was compared; the client must send the precondition. |
| Cancel an order that has already shipped | **409** | 422 | The body is fine; the resource's state forbids the transition. |
| A task in someone else's project | **404** | 403 | Same answer as "missing", so ids cannot be probed. 403 is for a resource the caller may see but not change. |
| DELETE of a row that is already gone | **404** | 204 | The house answers what is true now; the effect is still idempotent (the row stays gone). |
| PATCH succeeded | **200** with the updated resource | 204 | The client needs the new version and ETag. |
| Work accepted to run later (an export) | **202** with a status URL | 201 | Nothing has been created yet. |

One function at the edge applies the table, so business code speaks in outcomes and never in numbers:

\`\`\`js
const STATUS = { created: 201, deleted: 204, 'validation-failed': 422, conflict: 409,
                 'precondition-failed': 412, 'precondition-required': 428, 'not-found': 404 };
function statusForOutcome(outcome) {
  return STATUS[outcome] ?? 500;
}
statusForOutcome('precondition-failed')  // 412
statusForOutcome('exploded')             // 500
\`\`\`

Line by line: one lookup object is the single source of truth; the \`?? 500\` fallback is the honest answer for an outcome nobody planned, because an unknown failure is a server bug by definition. A service that hides "not yours" returns \`'not-found'\` for it, and the table never needs to know.

### Common mistakes

- \`200\` with \`{ "error": ... }\` in the body: caches, monitors and clients all read the status first.
- 403 for a resource the caller must not learn exists: it confirms the id is real.
- 409 for a stale \`If-Match\`: the client cannot tell "your copy is old" from "this name is taken".
`,
  [
    quiz({
      slug: 'quiz-created',
      prompt: 'A POST successfully creates a resource. The most informative success response is:',
      options: [
        '`200 OK` with the resource in the body and no extra headers',
        "`201 Created`, with a `Location` header",
        '`204 No Content`, because the client already has the data it sent',
        '`302 Found`, redirecting the client to the new resource',
      ],
      answer: 1,
      skills: ['error-contracts', 'http-semantics'],
      explanation:
        "201 says specifically 'your request created something', and the Location header tells the client where that something now lives — enabling the POST-then-GET pattern without guessing URLs. 200 is not wrong, just mute; 204 discards the one thing the client most wants after a create (the new id).",
    }),
    quiz({
      slug: 'quiz-conflict',
      prompt: 'A client registers a username that already exists (a unique constraint). The conventional status is:',
      options: [
        '`409` — it collides with current state',
        '`422` — validation of the username failed',
        '`500` — the database threw a constraint error',
        '`403` — the client is not allowed to take that name',
      ],
      answer: 0,
      skills: ['error-contracts', 'http-semantics'],
      explanation:
        "The payload is well-formed AND valid in isolation — it just collides with state the client could not see. That is exactly what 409 exists for (duplicates, version conflicts, double-processing). Surfacing it as 500 is the classic leak of an unhandled database constraint error; mapping constraint violations to 409 is an explicit design task in every CRUD API.",
    }),
    fnEx({
      slug: 'status-for-outcome',
      title: 'Domain outcome → status',
      prompt: code`
        Export \`statusForOutcome(outcome)\` mapping domain outcome strings to status codes:
        \`'ok'\` → 200, \`'created'\` → 201, \`'deleted'\` → 204, \`'unauthenticated'\` → 401, \`'forbidden'\` → 403, \`'not-found'\` → 404, \`'conflict'\` → 409, \`'precondition-failed'\` → 412, \`'precondition-required'\` → 428, \`'validation-failed'\` → 422, \`'rate-limited'\` → 429. Anything unknown → 500, including names such as \`'toString'\` that every object inherits.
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
        { args: ['precondition-failed'], expect: 412 },
        { args: ['precondition-required'], expect: 428 },
        { args: ['rate-limited'], expect: 429 },
        { args: ['ok'], expect: 200 },
        { args: ['exploded'], expect: 500 },
        { args: ['toString'], expect: 500 },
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
          'precondition-failed': 412,
          'precondition-required': 428,
          'validation-failed': 422,
          'rate-limited': 429,
        };
        export function statusForOutcome(outcome) {
          return Object.hasOwn(STATUS, outcome) ? STATUS[outcome] : 500;
        }
      `,
      hints: ['One lookup object, with 500 as the fallback.', "A name every object inherits ('toString') must still count as unknown: check Object.hasOwn before reading the table."],
      explanation:
        'This table is the single source of truth a well-designed API keeps for the domain→HTTP translation: business code speaks in outcomes (`conflict`, `not-found`), ONE place converts them to wire codes, and every endpoint is automatically consistent. The 500 fallback is the honest default for "an outcome nobody anticipated" — an unknown failure is a server bug by definition.',
    }),
  ]
);

// ---------- Lesson: error-envelopes ----------

const errorEnvelopesLesson = lesson(
  'error-envelopes',
  'Error Codes as a Contract',
  `
## Retrieve first: one envelope, one handler

HTTP & REST fixed the envelope, \`{ error: { code, message, details? } }\` with the matching status ([JSON APIs](/lesson/http-rest/rest-and-urls/json-apis)), and the Express course routes every failure through one error middleware that logs the detail and answers a generic 500 ([Error responses](/lesson/express-api/handlers/error-responses)). This lesson treats the **codes** inside the envelope as a published contract: clients write \`switch (body.error.code)\`, so the list of codes is as much a part of the API as its URLs.

## The code catalog

| Code | Status | Meaning |
|---|---|---|
| \`VALIDATION_FAILED\` | 422 | \`details.fields\` lists every field error with its path |
| \`MALFORMED_BODY\` / \`INVALID_QUERY\` / \`INVALID_CURSOR\` | 400 | The request could not be read |
| \`NOT_FOUND\` | 404 | Missing, or not yours (the same code, on purpose) |
| \`CONFLICT\` / \`PRECONDITION_FAILED\` | 409 / 412 | State collision / stale \`If-Match\` |
| \`RATE_LIMITED\` | 429 | Comes with \`Retry-After\` |
| \`INTERNAL\` | 500 | Nothing else: the detail is in the logs under the request id |

The mapping layer applies it: business code returns *domain* errors (\`{ kind: 'not-found' }\`) with no knowledge of HTTP, and one function at the edge turns them into a status and an envelope:

\`\`\`js
const TABLE = { 'not-found': { status: 404, code: 'NOT_FOUND' }, conflict: { status: 409, code: 'CONFLICT' } };
function mapDomainError(err) {
  const hit = TABLE[err.kind];
  if (!hit) return { status: 500, body: { error: { code: 'INTERNAL', message: 'internal error' } } };
  return { status: hit.status, body: { error: { code: hit.code, message: err.message } } };
}
\`\`\`

Line by line: known kinds keep their message, because it was written for the client; an unknown kind gets a body that says **nothing true**, because its message may hold SQL, hostnames or stack frames.

### Decide the ambiguous cases

| Case | House decision |
|---|---|
| A new failure kind ships | Add a **new** code; never reuse an old one with a new meaning. Clients must treat an unknown code by its status. |
| A message needs rewording | Free to change: clients branch on \`code\`, never on \`message\`. |
| Two failures share a status (bad cursor, bad filter) | Two codes, one status. |
| Support needs to find the failure | Every error body carries \`requestId\`, the same id as the log line. |

### Common mistakes

- Branching on \`error.message\` text in clients: messages change; codes are forever.
- Renaming \`CONFLICT\` to \`ALREADY_EXISTS\` in a minor release: every client's \`switch\` misses it.
- Passing a caught exception's \`.message\` into a 500 body: that string was written for your logs, not for strangers.
`,
  [
    quiz({
      slug: 'quiz-stable-codes',
      prompt: 'Why does the envelope carry `code: "RATE_LIMITED"` when the HTTP status 429 already says that?',
      options: [
        'It does not — the code field is redundant',
        'Codes can be finer-grained than statuses and stay stable while messages change',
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
        "A generic envelope such as `{ error: { code: 'INTERNAL' } }`; the real message goes to the logs",
        'The full stack trace and message, so that bug reports from clients point at the exact line that failed',
        'Nothing: close the connection without a response, so that no detail of the failure can leak to the client',
      ],
      answer: 1,
      skills: ['error-contracts'],
      explanation:
        "That message just told an attacker your database engine, internal hostname, and port. Unexpected errors were never written with strangers in mind, so the edge replaces them wholesale: generic envelope out, full detail (message, stack, request id) into the logs. The request id can even go in BOTH — letting support correlate a user report with the log line without leaking anything.",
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
      hints: ['Build { code, message } first; conditionally attach details; wrap in { error }.'],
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
      hints: ['Fixed code and message; the field array slots into details.fields.'],
      explanation:
        'This is where module 3 meets module 4: the validator produces `[{ field, code }]` (each `field` a path such as `items[2].qty`), and this wrapper gives that array its standard place in the envelope — under `details.fields`, with the outer code fixed at `VALIDATION_FAILED`. Clients learn ONE drill: see `VALIDATION_FAILED`, walk `details.fields`, mark each named form field.',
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
  ]
);

export default module_('error-contracts', 'Error Contracts & Status Codes', [
  choosingStatusCodesLesson,
  errorEnvelopesLesson,
]);
