// House API conventions (D-12): the one page the CRUD craft track (63-65) and the task-api project follow.
// Other CRUD lessons link here (HOUSE_LINK) and label any rule that differs with a "House note".
import { lesson, quiz, fnEx, matchEx, writtenEx, reviewEx, retrieve, code } from '../_lib.mjs';
import { crudHelpers, pureFnEx, HOUSE_LINK } from '../_crud.mjs';

const { S } = crudHelpers('crud-updates');

/** Markdown link to this lesson, for the other CRUD lessons (defined in _crud.mjs). */
export { HOUSE_LINK };

const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

const houseConventions = lesson('house-conventions', 'House API Conventions', `
## Retrieve first: statuses by scenario

Two earlier lessons own the status codes: what each one means ([Status Codes](/lesson/http-rest/http/status-codes)) and the house answer for the cases where two codes sound right ([Decide the Ambiguous Status Codes](/lesson/api-design/error-contracts/choosing-status-codes)). This page is the version the CRUD craft track and the *Task Tracker API* project follow, with the two things those lessons leave open: a version sent in the body, and the cursor shape.

## The house table

| Outcome | Status | Body |
|---|---|---|
| Created | **201** with \`Location: /tasks/7\` | the stored resource |
| Updated (PATCH), or a retried action that already took effect | **200** | the current resource, with its new \`version\` |
| Deleted | **204** | none |
| The request cannot be read: not JSON, a body that is not an object (\`null\`, \`[]\`), a query value or cursor that does not parse | **400** | \`{ error: { code } }\` naming the parameter |
| The body was read, and a field breaks a rule: missing, wrong type, unknown key, empty patch, too many ids | **422** \`validation_failed\` | every field error at once |
| Missing, **or not yours**: another owner, another tenant, a child reached through the wrong parent, a row already deleted | **404** \`not_found\` | the same body in every case |
| Visible to the caller, but this role or this state may not change these fields | **403** \`forbidden_fields\` | the field list |
| A stale \`version\` sent **in the body** | **409** \`version_conflict\` | \`currentVersion\` |
| A transition the current state does not allow, a delete blocked by children, an undo window that has passed | **409** with a specific code | the state that blocks it |
| A stale \`If-Match\` header | **412** | none needed: re-fetch |
| A required \`If-Match\` header is missing | **428** | none needed: send it |

### 409 or 412: where did the client put its expectation?

The project's PATCH carries \`{ "version": 3, ... }\` in the body. If the task is at version 4, the body conflicts with the current state: **409** \`version_conflict\`, with \`currentVersion\` so the client can re-fetch. An API that sends the version as an ETag in \`If-Match\` (as in *Full-Stack CRUD*) has an HTTP precondition, and a false precondition is **412**. Same idea, two places, two statuses; pick one per endpoint and document it.

### Errors

Every failure uses one envelope, \`{ "error": { "code": "...", ... } }\`. Clients branch on the status and the machine \`code\`, never on a message. This track puts field errors in \`fields: { title: 'is required' }\`; the project calls the same thing \`details\`.

## Lists: the cursor shape

\`\`\`json
{ "items": [{ "id": 9, "title": "..." }], "nextCursor": "eyJ2IjoxLCJzb3J0IjoiY3JlYXRlZEF0In0" }
\`\`\`

- \`nextCursor\` is \`null\` on the last page, never \`""\` and never a cursor to an empty page.
- The cursor is opaque base64url JSON such as \`{ v: 1, sort: 'createdAt', after: [value, id] }\`: the sort value of the last item and its id, because every sort ends with the id as a tie-breaker.
- A cursor that does not decode, has another version, or was made for another sort is a **400** naming \`cursor\`. Never restart silently from page one: an infinite-scroll client would loop over the same rows.
- \`limit\` is a whole number from 1 to 100 (default 20); anything else is a **400** naming \`limit\`.

## How a lesson labels a different rule

Real APIs differ, so some lessons deliberately follow another rule. Each one says so in a line that starts with **House note:**, names the rule it uses and why. The known ones:

| Where | What it does | House rule |
|---|---|---|
| *Express APIs*, auth middleware | 403 for a record that belongs to someone else, to keep 401 and 403 apart | 404, the same as a missing record |
| *API Design* and *Full-Stack CRUD*, offset lists | \`data\` plus \`meta\`; an oversized \`limit\` is clamped to the maximum | same meaning; the project rejects it with a 400 |
| A ticket or PR review with its own team rule | what the ticket says | inside that exercise, the ticket wins |

A rule matters less than having one: clients, tests and on-call engineers depend on which status wins.

### Common mistakes

- 403 for a record that exists but is not the caller's. It confirms the id and lets anyone probe for records.
- 400 for every failure, so a client cannot tell "fix the field" from "this request makes no sense".
- 201 without \`Location\`, so the client has to guess the new URL.
- Treating a garbage cursor as "start again" instead of a client error.
`, [
  retrieve('http-rest/http/status-by-scenario', quiz({
    slug: 'retrieve-create-status',
    title: 'The status for a create',
    prompt: '`POST /tasks` validates the body and stores it as task 7. What does a house handler answer?',
    options: [
      '201 with `Location: /tasks/7` and the stored task',
      '200 with the stored task and no extra headers',
      '204 with a `Location: /tasks/7` header and no body',
      '201 with an empty body, since the client sent the data',
    ],
    answer: 0,
    hints: ['Something new exists, and the client needs its URL and server-set fields.'],
    explanation: '201 says "created". `Location` gives the new URL, and the body returns what the server added (`id`, `version`, timestamps). 204 has no body at all, and a 200 hides that a resource was created.',
    skills: ['http-semantics'],
  })),
  retrieve('api-design/error-contracts/house-status-conventions', quiz({
    slug: 'retrieve-not-yours',
    title: 'A task that is not yours',
    prompt: 'Ana requests `GET /tasks/77`. Task 77 exists, but it belongs to Ben in another organisation. What is the house answer?',
    options: [
      '404 `not_found`, the same body as for an id that does not exist',
      '403 `forbidden`, because Ana is signed in but may not read it',
      '401, because Ana is not authorised for that organisation',
      '200 with only the title, and every other field removed',
    ],
    answer: 0,
    hints: ['What does a 403 tell Ana that a 404 does not?'],
    explanation: 'A 403 confirms that task 77 exists, so anyone can probe ids across organisations. Missing and not-yours get the same 404 and the same body. 401 means nobody is signed in, and a partial 200 still leaks.',
    skills: ['authorization', 'error-contracts'],
  })),
  retrieve('fullstack-crud/api-patterns/etags-and-idempotency-keys', quiz({
    slug: 'retrieve-if-match',
    title: 'A stale If-Match',
    prompt: 'A client sends `PATCH /docs/7` with `If-Match: "v3"`. Another editor saved the document a minute ago, so its ETag is now `"v4"`. What does the server answer?',
    options: [
      '412 Precondition Failed, and nothing is written',
      '409 Conflict, with both versions in the body',
      '200, after applying the patch on top of v4',
      '428 Precondition Required, asking for a new ETag',
    ],
    answer: 0,
    hints: ['The client sent a condition in a header. Is it true?'],
    explanation: 'The client said "only if it is still v3", and it is not: that is exactly 412. The client re-fetches, re-applies its change and sends `If-Match: "v4"`. 428 is for a request that sent no `If-Match` at all.',
    skills: ['consistency', 'http-semantics'],
  })),
  quiz({
    slug: 'quiz-409-or-412',
    title: 'A stale version in the body',
    prompt: 'The project\'s `PATCH /tasks/5` sends `{ "version": 3, "title": "Ship" }` in the body, with no `If-Match` header. Task 5 is at version 4. What does the house answer?',
    options: [
      '409 `version_conflict` with `currentVersion: 4`',
      '412, because the version precondition is false',
      '422, because `version` holds a value that is not allowed',
      '200, saving the title over whatever version 4 holds',
    ],
    answer: 0,
    hints: ['Where did the client put its expectation: in a header or in the body?'],
    explanation: 'The expectation travels in the body, so the body conflicts with the current state of the task: 409, with the current version so the client can re-fetch and retry. 412 belongs to the `If-Match` header. The `version` value is well-formed, so it is not a 422, and saving anyway is the lost update the version exists to prevent.',
    skills: ['consistency', 'error-contracts'],
  }),
  quiz({
    slug: 'quiz-400-or-422',
    title: 'Which one is a 400?',
    prompt: 'Under the house conventions, which request to `POST /tasks` gets **400** rather than 422?',
    options: [
      'The body is `["Ship"]`, an array where an object is expected',
      'The body is `{ "title": "" }` and titles need one character',
      'The body is `{ "title": "Ship", "colour": "red" }`, an unknown key',
      'The body is `{ "title": "Ship", "estimate": -2 }`, a negative estimate',
    ],
    answer: 0,
    hints: ['Which body cannot even be read as the object the contract describes?'],
    explanation: 'An array is not the object the contract describes, so no field can be checked: 400. The other three are objects that were read and then refused by a rule (minimum length, unknown key, minimum value): 422 with a field error each.',
    skills: ['crud-validation', 'error-contracts'],
  }),
  pureFnEx({
    slug: 'to-http',
    tier: 'core',
    title: 'Map service results to house responses',
    prompt: `Export \`toHttp(result)\`. Services return results; one function at the edge turns them into \`{ status, headers, body }\` by the house table:

- \`{ ok: true, kind: 'created', value, location }\` → \`201\`, \`headers: { location }\`, \`body: value\`.
- \`{ ok: true, kind: 'updated' }\` or \`kind: 'unchanged'\` with a \`value\` → \`200\`, \`headers: {}\`, \`body: value\`.
- \`{ ok: true, kind: 'deleted' }\` → \`204\`, \`headers: {}\`, \`body: null\`.
- Failures \`{ ok: false, error, ... }\`, always with \`headers: {}\` and \`body: { error: { code, ... } }\`:
  - \`'unreadable'\` → \`400\`, code \`result.code\`;
  - \`'invalid'\` → \`422\`, code \`'validation_failed'\` plus \`fields: result.fields\`;
  - \`'not_found'\` and \`'not_yours'\` → \`404\`, exactly \`{ error: { code: 'not_found' } }\` (nothing else from the result);
  - \`'forbidden_fields'\` → \`403\`, code \`'forbidden_fields'\` plus \`fields\`;
  - \`'version_conflict'\` → \`409\`, plus \`currentVersion\`;
  - \`'invalid_transition'\` → \`409\`, plus \`from\`;
  - \`'precondition_failed'\` → \`412\`; \`'precondition_required'\` → \`428\` (the code is the error name);
  - anything else (including names like \`'constructor'\`) → \`500\` with exactly \`{ error: { code: 'internal' } }\`.

Never copy other fields of a failure into the body. The tests freeze the result.`,
    fn: 'toHttp',
    starter: S('toHttp(result)'),
    solution: `const FAILURES = {
  unreadable: (r) => [400, { code: r.code }],
  invalid: (r) => [422, { code: 'validation_failed', fields: r.fields }],
  not_found: () => [404, { code: 'not_found' }],
  not_yours: () => [404, { code: 'not_found' }],
  forbidden_fields: (r) => [403, { code: 'forbidden_fields', fields: r.fields }],
  version_conflict: (r) => [409, { code: 'version_conflict', currentVersion: r.currentVersion }],
  invalid_transition: (r) => [409, { code: 'invalid_transition', from: r.from }],
  precondition_failed: () => [412, { code: 'precondition_failed' }],
  precondition_required: () => [428, { code: 'precondition_required' }],
};

export function toHttp(result) {
  if (result.ok) {
    if (result.kind === 'created') return { status: 201, headers: { location: result.location }, body: result.value };
    if (result.kind === 'deleted') return { status: 204, headers: {}, body: null };
    return { status: 200, headers: {}, body: result.value };
  }
  const make = Object.hasOwn(FAILURES, result.error) ? FAILURES[result.error] : () => [500, { code: 'internal' }];
  const [status, error] = make(result);
  return { status, headers: {}, body: { error } };
}`,
    cases: [
      { args: [{ ok: true, kind: 'created', value: { id: 7, title: 'Ship', version: 1 }, location: '/tasks/7' }], expect: { status: 201, headers: { location: '/tasks/7' }, body: { id: 7, title: 'Ship', version: 1 } } },
      { args: [{ ok: true, kind: 'updated', value: { id: 7, version: 2 } }], expect: { status: 200, headers: {}, body: { id: 7, version: 2 } } },
      { args: [{ ok: true, kind: 'unchanged', value: { id: 7, version: 2 } }], expect: { status: 200, headers: {}, body: { id: 7, version: 2 } } },
      { args: [{ ok: true, kind: 'deleted' }], expect: { status: 204, headers: {}, body: null } },
      { args: [{ ok: false, error: 'unreadable', code: 'invalid_json' }], expect: { status: 400, headers: {}, body: { error: { code: 'invalid_json' } } } },
      { args: [{ ok: false, error: 'invalid', fields: { title: 'is required' } }], expect: { status: 422, headers: {}, body: { error: { code: 'validation_failed', fields: { title: 'is required' } } } } },
      { args: [{ ok: false, error: 'not_found' }], expect: { status: 404, headers: {}, body: { error: { code: 'not_found' } } } },
      { args: [{ ok: false, error: 'not_yours', ownerId: 9 }], expect: { status: 404, headers: {}, body: { error: { code: 'not_found' } } } },
      { args: [{ ok: false, error: 'forbidden_fields', fields: ['amount'] }], expect: { status: 403, headers: {}, body: { error: { code: 'forbidden_fields', fields: ['amount'] } } } },
      { args: [{ ok: false, error: 'version_conflict', currentVersion: 4 }], expect: { status: 409, headers: {}, body: { error: { code: 'version_conflict', currentVersion: 4 } } } },
      { args: [{ ok: false, error: 'invalid_transition', from: 'paid' }], expect: { status: 409, headers: {}, body: { error: { code: 'invalid_transition', from: 'paid' } } } },
      { args: [{ ok: false, error: 'precondition_failed' }], expect: { status: 412, headers: {}, body: { error: { code: 'precondition_failed' } } } },
      { args: [{ ok: false, error: 'precondition_required' }], expect: { status: 428, headers: {}, body: { error: { code: 'precondition_required' } } } },
      { args: [{ ok: false, error: 'exploded', detail: 'SQLITE_BUSY at tasks.update' }], expect: { status: 500, headers: {}, body: { error: { code: 'internal' } } } },
      { args: [{ ok: false, error: 'constructor' }], expect: { status: 500, headers: {}, body: { error: { code: 'internal' } } } },
    ],
    hints: [
      'Handle the three success kinds first, then look the failure up in a table keyed by the error name.',
      'A table of small functions (error name → `[status, errorBody]`) keeps every rule on one line. Look the name up with `Object.hasOwn`, so `constructor` falls through to the 500.',
      'Shape of the `not_yours` row: `() => [404, { code: \'not_found\' }]`, which ignores the result entirely, so nothing about the real owner can leak.',
    ],
    explanation: 'The table is the house page in code: business code speaks in outcomes, and only this function knows numbers. Building each error body from named fields (instead of spreading the result) is what keeps `ownerId` and internal details out of responses, and makes "missing" and "not yours" byte-for-byte identical. An unknown outcome is a server bug, so it is a plain 500.',
    skills: ['error-contracts', 'http-semantics'],
  }),
  retrieve('fullstack-crud/api-patterns/cursor-over-offset', fnEx({
    slug: 'read-cursor',
    title: 'Reject a cursor you did not issue',
    prompt: `Export \`readCursor(token, sort)\`. A house cursor is base64url JSON \`{ v: 1, sort, after: [value, id] }\`. Return \`{ ok: true, after }\` when all of these hold, otherwise \`{ ok: false }\` (the handler answers 400 naming \`cursor\`):

- \`token\` is a non-empty string of base64url characters (\`A-Z a-z 0-9 - _\`);
- it decodes (\`Buffer.from(token, 'base64url')\`) to JSON that parses to a plain object;
- \`v === 1\` and \`sort\` equals the \`sort\` argument (a cursor made for another sort is not valid here);
- \`after\` is an array of exactly two items whose second item is a positive safe integer (the id).`,
    fn: 'readCursor',
    starter: S('readCursor(token, sort)'),
    solution: `export function readCursor(token, sort) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]+$/.test(token)) return { ok: false };
  let payload;
  try {
    payload = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
  } catch {
    return { ok: false };
  }
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) return { ok: false };
  if (payload.v !== 1 || payload.sort !== sort) return { ok: false };
  const after = payload.after;
  if (!Array.isArray(after) || after.length !== 2 || !Number.isSafeInteger(after[1]) || after[1] <= 0) return { ok: false };
  return { ok: true, after };
}`,
    cases: [
      { args: [b64({ v: 1, sort: 'createdAt', after: ['2026-03-01T10:00:00Z', 9] }), 'createdAt'], expect: { ok: true, after: ['2026-03-01T10:00:00Z', 9] } },
      { args: [b64({ v: 1, sort: 'title', after: ['Ship', 4] }), 'title'], expect: { ok: true, after: ['Ship', 4] } },
      { args: [b64({ v: 1, sort: 'title', after: ['Ship', 4] }), 'createdAt'], expect: { ok: false } },
      { args: [b64({ v: 2, sort: 'title', after: ['Ship', 4] }), 'title'], expect: { ok: false } },
      { args: [b64({ v: 1, sort: 'title', after: ['Ship'] }), 'title'], expect: { ok: false } },
      { args: [b64({ v: 1, sort: 'title', after: ['Ship', '4'] }), 'title'], expect: { ok: false } },
      { args: [b64({ v: 1, sort: 'title', after: ['Ship', 0] }), 'title'], expect: { ok: false } },
      { args: [b64({ v: 1, sort: 'title', after: ['Apples', 1] }), 'title'], expect: { ok: true, after: ['Apples', 1] } },
      { args: [b64([1, 'title']), 'title'], expect: { ok: false } },
      { args: [b64(null), 'title'], expect: { ok: false } },
      { args: ['not a cursor!', 'title'], expect: { ok: false } },
      { args: [Buffer.from('{"v":1,').toString('base64url'), 'title'], expect: { ok: false } },
      { args: ['', 'title'], expect: { ok: false } },
      { args: [null, 'title'], expect: { ok: false } },
    ],
    hints: [
      'Check the characters first, then decode and parse inside `try`, then check the fields one by one.',
      '`JSON.parse` can return `null`, a number or an array; only a plain object can be a cursor.',
      'Shape of the last check: `Array.isArray(after) && after.length === 2 && Number.isSafeInteger(after[1]) && after[1] > 0`.',
    ],
    explanation: '*Full-Stack CRUD* built the keyset query that consumes `after`. The house adds the edge rules: a cursor is client input, so every way it can be wrong (garbage, a truncated token, an old format, a cursor from another sort order) becomes one clear 400 instead of a crash or a silent restart. Binding the cursor to its sort is what stops a "next page" of one ordering from being applied to another.',
    skills: ['pagination', 'crud-validation'],
  })),
  reviewEx({
    slug: 'review-house-handlers',
    tier: 'core',
    title: 'Review: task routes against the house page',
    prompt: 'This router is about to be merged into a service that follows the house conventions. Flag each line that breaks one of them and tag it (bug or security). Leave correct lines alone.',
    code: code`
      // tasks/routes.js: follows the house conventions page.
      export function routes(service, sendError) {
        return {
          create(req, res) {
            const result = service.create(req.user, req.body);
            if (!result.ok) return res.status(400).json({ error: { code: 'validation_failed', fields: result.fields } });
            return res.status(201).json(result.task);
          },
          get(req, res) {
            const task = service.find(Number(req.params.id));
            if (!task) return res.status(404).json({ error: { code: 'not_found' } });
            if (task.ownerId !== req.user.id) return res.status(403).json({ error: { code: 'forbidden' } });
            return res.status(200).json(task);
          },
          update(req, res) {
            const result = service.update(req.user, Number(req.params.id), req.body, req.get('If-Match'));
            if (!result.ok && result.error === 'stale_etag') return res.status(409).json({ error: { code: 'version_conflict' } });
            if (!result.ok) return sendError(res, result);
            return res.status(200).json(result.task);
          },
          remove(req, res) {
            const result = service.remove(req.user, Number(req.params.id));
            if (!result.ok) return sendError(res, result);
            return res.status(204).end();
          },
        };
      }
    `,
    issues: [
      { match: "res.status(400).json({ error: { code: 'validation_failed'", category: 'bug', note: 'A body that was read and broke a field rule is a 422 `validation_failed`; 400 is only for a request that cannot be read.' },
      { match: 'res.status(201).json(result.task)', category: 'bug', note: 'A create answers 201 **with** a `Location` header (`res.set(\'Location\', \'/tasks/\' + result.task.id)`), so the client does not have to build the URL.' },
      { match: "res.status(403).json({ error: { code: 'forbidden' } })", category: 'security', note: 'A 403 confirms that the id exists. Another owner\'s task gets the same 404 `not_found` as a missing one (better: let `service.find` scope by owner).' },
      { match: "res.status(409).json({ error: { code: 'version_conflict' } })", category: 'bug', note: 'The version came in the `If-Match` header, so a stale one is a 412. 409 `version_conflict` is the answer when the version travels in the body.' },
    ],
    explanation: 'The `remove` handler is correct: `sendError` maps its failures by the house table, and a successful delete is a 204 with no body.',
    skills: ['code-reading', 'error-contracts'],
  }),
  matchEx({
    slug: 'match-house-outcomes',
    title: 'Outcome → house status',
    prompt: 'Match each outcome with the house status.',
    pairs: [
      ['The body is valid JSON but `title` is missing', '422'],
      ['The query has `cursor=abc` that does not decode', '400'],
      ['A comment reached through a task of another project', '404'],
      ['A reviewer patches the `amount` field', '403'],
      ['`version: 3` in the body; the row is at version 4', '409'],
      ['`If-Match` is missing where the endpoint requires it', '428'],
    ],
    hints: ['Ask what the client should do next: fix a field, fix the request, stop, drop the field, re-fetch, or send the header.'],
    explanation: 'Each status tells the client its next move. The cursor is a query value that cannot be read (400); the comment through the wrong parent does not exist for this URL (404); the reviewer may see the expense but not change that field (403).',
    skills: ['error-contracts'],
  }),
  writtenEx({
    slug: 'explain-house-conventions',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: the house conventions',
    prompt: 'In 2–3 sentences, state the house answer for a field error, for a stale version sent in the body versus in `If-Match`, and for a record that exists but is not the caller\'s, and say why the track writes these on one page.',
    solution: 'A field error is a 422; 400 is only for a request that cannot be read. A stale version in the body is a 409 version_conflict, a stale If-Match a 412, and a record that is not yours is a 404 like a missing one. One page matters because clients and tests depend on which status wins.',
    rubric: [
      { id: 'statuses', label: 'States 422 for field errors (400 only when unreadable), and 409 for a stale body version vs 412 for a stale If-Match.' },
      { id: 'not-yours', label: 'States that a record that is not the caller\'s is a 404 with the same body as a missing one.' },
      { id: 'why-one-page', label: 'Why: clients, tests and the project depend on which status wins, so every lesson must use the same rule.' },
    ],
    hints: ['Name each case with its status, then the reason for writing them down once.'],
    explanation: 'The individual codes are http-rest\'s; the house page decides the ambiguous pairs once so the CRUD lessons and the project never mark each other wrong.',
    skills: ['error-contracts'],
  }),
]);

export default houseConventions;
