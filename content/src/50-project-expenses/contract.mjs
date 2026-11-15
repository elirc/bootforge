import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, stepsEx, code } from '../_lib.mjs';
import { centsMathExtras } from './w16-key-ideas.mjs';
import { ref, S, drill, tsDrill, tested, TS_TYPES, TS_GUARDS, PARSE_AMOUNT, FORMAT_USD, SPLIT_EVENLY, ALLOCATE } from './_kit.mjs';

const M = 'contract';
const TS = (sig) => `${TS_TYPES}\n\nexport function ${sig} {\n  // your code here\n}\n`;

// ---------- Lesson 1: typed DTOs ----------

const dtoTypes = lesson('dto-types', 'The API Contract: Typed DTOs', `
## What you are building

Over this course you build an **expense tracker**: a React-style front end and a JSON API that agree on one contract. You will write the shared types, the money math, a reducer that drives the UI, the expense form, budgets, monthly reports, and an offline outbox that survives sync conflicts. Each lesson adds a layer.

Everything runs as plain Node. Components are **simulated**: pure functions that return \`{ type, props, children }\` element trees, as in courses 12 to 14. The server is a set of pure handlers, and the network is a fake client. Nothing here starts a browser or a server.

### Contract first

Before writing a screen or a route, write down what crosses the wire. These **DTOs** (data transfer objects) live in one shared file that both sides import:

\`\`\`ts
type Category = 'food' | 'transport' | 'housing' | 'fun' | 'other';
interface ExpenseDto {
  id: string; amountCents: number; currency: 'USD';
  category: Category; note: string; spentOn: string; // 'YYYY-MM-DD'
  version: number;
}
interface CreateExpenseRequest { amountCents: number; category: Category; note: string; spentOn: string }
type Result<T> = { ok: true; data: T } | { ok: false; error: ApiError };
\`\`\`

Notice the choices. Money is an **integer number of cents**, never a float. The date is a calendar day string, not a timestamp, because "I bought lunch on the 16th" has no time zone. \`id\` is a string so the server can change how ids are made. \`version\` lets the server detect stale edits later in the course.

### Types are erased: parse at the boundary

TypeScript types disappear at runtime. A request body is really \`unknown\` until you check it. A **type guard** does the check and tells the compiler what it proved:

\`\`\`ts
const CATEGORIES: readonly Category[] = ['food', 'transport', 'housing', 'fun', 'other'];
function isCategory(x: unknown): x is Category {
  return typeof x === 'string' && (CATEGORIES as readonly string[]).includes(x);
}
\`\`\`

Walk it through. \`isCategory('food')\` passes the \`typeof\` check and is in the list, so it returns \`true\`, and inside an \`if (isCategory(v))\` block TypeScript now treats \`v\` as \`Category\`. \`isCategory('Food')\` is \`false\` because the comparison is exact. \`isCategory(3)\` stops at \`typeof\`.

A parser builds on guards: check the shape, collect a message per bad field, and return a \`Result\`. Only fields you copied by name reach the rest of the program, so extra junk in the body is dropped.

### Common mistakes

- Writing \`const body = req.body as CreateExpenseRequest\` and trusting it. A cast checks nothing.
- Forgetting that \`typeof null === 'object'\`.
- Sending money as \`12.5\` dollars. Floats drift, and \`12.5\` is ambiguous about the currency's minor unit.
- Letting the client and server each declare their own copy of the types, so they drift apart.
`, [
  quiz({
    slug: 'quiz-contract-first',
    prompt: 'The front-end and back-end developers start the expense tracker on the same day. What is the main benefit of agreeing on the DTO types first?',
    options: [
      'Both sides can build and test against the same shapes, so integration does not reveal mismatched field names or units',
      'TypeScript then checks request bodies at runtime automatically',
      'The server no longer needs to validate input',
      'The DTO types make the API faster',
    ],
    answer: 0,
    hints: ['Types are erased at runtime, so the benefit is not runtime checking.'],
    explanation: 'A shared contract lets each side work independently against the same field names, units and error shapes. It does not validate anything at runtime; the server still parses every body.',
  }),
  stepsEx({
    slug: 'worked-parse-dto',
    title: 'Parse a request body',
    prompt: 'Goal: turn an `unknown` request body into a `CreateExpenseRequest` or a list of field errors. Predict each step.',
    steps: [
      { text: 'Body: `{ "amountCents": 1250, "category": "Food", "spentOn": "2026-10-16" }`. First check: is it a non-null object that is not an array?',
        question: 'Does the object check pass?', options: ['Yes, it is a plain object', 'No, because it has a string field', 'No, because `note` is missing'], answer: 0 },
      { text: 'It passes. Next, `amountCents` must be a positive safe integer. `1250` is fine. Then `category` goes through `isCategory`.',
        question: 'What does `isCategory("Food")` return?', options: ['`false`', '`true`', 'It throws'], answer: 0 },
      { text: 'The list is lowercase and the comparison is exact, so `"Food"` fails and the parser records `fields.category = "unknown category"`. `spentOn` passes `isIsoDate`. `note` is missing, which is allowed.',
        question: 'What does the parser return?', options: ['`{ ok: false, error: { code: "validation", message: "invalid expense", fields: { category: "unknown category" } } }`', '`{ ok: true, data: { amountCents: 1250, category: "food", note: "", spentOn: "2026-10-16" } }`', '`{ ok: false, error: { code: "validation", message: "unknown category" } }`'], answer: 0 },
      { text: 'One bad field means the whole body is rejected, and the error names the field so the form can show the message next to the right input. The parser does not guess that "Food" meant "food": silently fixing input hides client bugs.' },
    ],
    hints: ['Check each field independently and collect every error.'],
    explanation: 'A parser checks the outer shape first, then each field, collecting messages. The `Result` is either fully valid data or a structured error the client can map onto its form.',
    skills: ['crud-validation'],
  }),
  tsDrill({
    slug: 'is-category',
    title: 'A category type guard',
    language: 'ts',
    prompt: 'Export `isCategory(x: unknown): x is Category`. It returns `true` only for one of the five category strings, compared exactly.',
    fn: 'isCategory',
    starter: TS('isCategory(x: unknown): x is Category'),
    solution: `${TS_TYPES}\n\n${TS_GUARDS}`,
    cases: [
      [['food'], true],
      [['other'], true],
      [['Food'], false],
      [['toString'], false],
      [[null], false],
      [[3], false],
    ],
    hints: ['Check `typeof x === "string"` before searching the list.', 'Use an array and `includes`, not an object lookup, so `"toString"` is not found.'],
    explanation: 'The `typeof` check narrows `unknown` to `string`, and `includes` does an exact comparison against the allowed list. An object lookup like `x in MAP` would wrongly accept inherited names such as `toString`.',
    skills: ['type-narrowing'],
  }),
  tsDrill({
    slug: 'is-iso-date',
    title: 'A calendar-day guard',
    prompt: 'Export `isIsoDate(x: unknown): x is string`. Accept only strings shaped `YYYY-MM-DD` that name a real calendar day. Build the day with `Date.UTC` and check that year, month and day survive unchanged (so `2026-02-30` is rejected).',
    fn: 'isIsoDate',
    starter: TS('isIsoDate(x: unknown): x is string'),
    solution: `${TS_TYPES}\n\n${TS_GUARDS}`,
    cases: [
      [['2026-10-16'], true],
      [['2024-02-29'], true],
      [['2026-02-29'], false],
      [['2026-13-01'], false],
      [['2026-1-5'], false],
      [['2026-10-16T00:00'], false],
      [[20261016], false],
    ],
    hints: ['A regex checks the shape; it cannot know about February.', '`Date.UTC(2026, 1, 30)` rolls over into March. Compare the parts after building the date.'],
    explanation: 'The regex enforces the exact shape, and the round trip through `Date.UTC` catches impossible days because JavaScript rolls them over into the next month. Using UTC avoids any dependence on the server time zone.',
    skills: ['type-narrowing', 'date-math'],
  }),
  parsonsEx({
    slug: 'parsons-is-expense-dto',
    title: 'A DTO guard',
    prompt: 'Arrange a guard that checks a response really is an `ExpenseDto` before the UI trusts it.',
    lines: [
      'function isExpenseDto(x: unknown): x is ExpenseDto {',
      "  if (typeof x !== 'object' || x === null) return false;",
      '  const o = x as Record<string, unknown>;',
      "  if (typeof o.id !== 'string' || !Number.isInteger(o.amountCents)) return false;",
      '  return isCategory(o.category) && isIsoDate(o.spentOn);',
      '}',
    ],
    distractors: ["  if (typeof x !== 'object') return false;"],
    hints: ['You may only read properties after proving `x` is a non-null object.'],
    explanation: 'The null-safe object check must come first, then the cast to a record so properties can be read, then the field checks. The distractor forgets that `typeof null` is `"object"`, so `null` would crash on the next line.',
    skills: ['type-narrowing'],
  }),
  tsDrill({
    slug: 'parse-create-request',
    title: 'Parse a create request',
    prompt: `Export \`parseCreateExpense(input: unknown): Result<CreateExpenseRequest>\` (include \`isCategory\` and \`isIsoDate\` in your file).

- If \`input\` is not a non-null, non-array object: \`{ ok: false, error: { code: 'validation', message: 'body must be a JSON object' } }\`.
- Otherwise collect field errors into \`fields\`:
  - \`amountCents\`: a safe integer from 1 to 100000000, else \`'amountCents must be a positive integer of cents'\`.
  - \`category\`: must pass \`isCategory\`, else \`'unknown category'\`.
  - \`spentOn\`: must pass \`isIsoDate\`, else \`'spentOn must be YYYY-MM-DD'\`.
  - \`note\`: optional (missing means \`''\`). If given it must be a string of at most 200 characters after trimming, else \`'note must be text up to 200 characters'\`.
- Any errors: \`{ ok: false, error: { code: 'validation', message: 'invalid expense', fields } }\`.
- Success: \`{ ok: true, data: { amountCents, category, note, spentOn } }\` with the note trimmed. Ignore other keys.`,
    fn: 'parseCreateExpense',
    starter: TS('parseCreateExpense(input: unknown): Result<CreateExpenseRequest>'),
    solution: `${TS_TYPES}

${TS_GUARDS}

export function parseCreateExpense(input: unknown): Result<CreateExpenseRequest> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, error: { code: 'validation', message: 'body must be a JSON object' } };
  }
  const o = input as Record<string, unknown>;
  const fields: Record<string, string> = {};
  const amount = o.amountCents;
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount < 1 || amount > 100000000) {
    fields.amountCents = 'amountCents must be a positive integer of cents';
  }
  if (!isCategory(o.category)) fields.category = 'unknown category';
  if (!isIsoDate(o.spentOn)) fields.spentOn = 'spentOn must be YYYY-MM-DD';
  const rawNote = o.note === undefined ? '' : o.note;
  const note = typeof rawNote === 'string' ? rawNote.trim() : '';
  if (typeof rawNote !== 'string' || note.length > 200) fields.note = 'note must be text up to 200 characters';
  if (Object.keys(fields).length) return { ok: false, error: { code: 'validation', message: 'invalid expense', fields } };
  return { ok: true, data: { amountCents: amount as number, category: o.category as Category, note, spentOn: o.spentOn as string } };
}`,
    cases: [
      [[{ amountCents: 1250, category: 'food', spentOn: '2026-10-16' }], { ok: true, data: { amountCents: 1250, category: 'food', note: '', spentOn: '2026-10-16' } }],
      [[{ amountCents: 899, category: 'fun', spentOn: '2026-10-01', note: '  Movie  ', userId: 7 }], { ok: true, data: { amountCents: 899, category: 'fun', note: 'Movie', spentOn: '2026-10-01' } }],
      [[{ amountCents: 12.5, category: 'Food', spentOn: '2026-02-30', note: 5 }], { ok: false, error: { code: 'validation', message: 'invalid expense', fields: { amountCents: 'amountCents must be a positive integer of cents', category: 'unknown category', spentOn: 'spentOn must be YYYY-MM-DD', note: 'note must be text up to 200 characters' } } }],
      [[{ amountCents: 0, category: 'food', spentOn: '2026-10-16' }], { ok: false, error: { code: 'validation', message: 'invalid expense', fields: { amountCents: 'amountCents must be a positive integer of cents' } } }],
      [[null], { ok: false, error: { code: 'validation', message: 'body must be a JSON object' } }],
      [[[1, 2]], { ok: false, error: { code: 'validation', message: 'body must be a JSON object' } }],
    ],
    hints: ['Check the outer shape before reading any field.', 'Collect every field error, then decide.', 'Build `data` from named fields so extra keys like `userId` never get through.'],
    explanation: 'The parser turns `unknown` into either fully valid data or one structured error that names every bad field. Copying fields by name drops anything the contract does not mention, which also stops a client from smuggling in fields like `userId`.',
    skills: ['crud-validation', 'type-narrowing'],
  }),
  spotEx({
    slug: 'spot-null-body',
    title: 'The crash on null',
    prompt: 'Posting the JSON body `null` should return a validation error. Instead the handler crashes with `TypeError: Cannot read properties of null (reading \'amountCents\')`. Click the line that causes it.',
    code: code`
      function parseCreateExpense(input: unknown): Result<CreateExpenseRequest> {
        if (typeof input !== 'object') {
          return { ok: false, error: { code: 'validation', message: 'body must be a JSON object' } };
        }
        const o = input as Record<string, unknown>;
        const fields: Record<string, string> = {};
        if (!Number.isInteger(o.amountCents)) fields.amountCents = 'must be an integer';
        if (!isCategory(o.category)) fields.category = 'unknown category';
        return Object.keys(fields).length ? fail(fields) : ok(o);
      }`,
    bugLines: [2],
    hints: ['What does `typeof null` return?'],
    explanation: 'The crash surfaces on line 7, but it is caused on line 2: `typeof null` is `"object"`, so `null` slips past the guard. The check needs `|| input === null` (and ideally `Array.isArray(input)` too).',
    skills: ['debugging', 'type-narrowing'],
  }),
  fillEx({
    slug: 'fill-result-narrow',
    title: 'Narrow a Result',
    prompt: 'Complete `describe` so TypeScript knows which branch of the `Result` union it is in.',
    template: "function describe(r: Result<ExpenseDto>): string {\n  if (r.___) return 'saved ' + r.data.id;\n  return 'failed: ' + r.___.code;\n}",
    blanks: [['ok'], ['error']],
    hints: ['The union is tagged by one boolean field.'],
    explanation: '`ok` is the discriminant. Inside `if (r.ok)` TypeScript knows `r.data` exists; after the early return, only the `{ ok: false; error }` branch is left, so `r.error` is safe.',
    skills: ['discriminated-unions'],
  }),
  tsDrill({
    slug: 'to-dto',
    title: 'Map a database row to a DTO',
    prompt: 'Export `toDto(row)`. A row looks like `{ id: 7, amount_cents: 1250, category: "food", note: null, spent_on: "2026-10-16", version: 1 }`. Return the `ExpenseDto`: `id` as a string, camelCase keys, `currency: "USD"`, and `note` as `""` when it is `null`.',
    fn: 'toDto',
    starter: `${TS_TYPES}

interface ExpenseRow { id: number; amount_cents: number; category: Category; note: string | null; spent_on: string; version: number }

export function toDto(row: ExpenseRow): ExpenseDto {
  // your code here
}
`,
    solution: `${TS_TYPES}

interface ExpenseRow { id: number; amount_cents: number; category: Category; note: string | null; spent_on: string; version: number }

export function toDto(row: ExpenseRow): ExpenseDto {
  return {
    id: String(row.id),
    amountCents: row.amount_cents,
    currency: 'USD',
    category: row.category,
    note: row.note ?? '',
    spentOn: row.spent_on,
    version: row.version,
  };
}`,
    cases: [
      [[{ id: 7, amount_cents: 1250, category: 'food', note: null, spent_on: '2026-10-16', version: 1 }], { id: '7', amountCents: 1250, currency: 'USD', category: 'food', note: '', spentOn: '2026-10-16', version: 1 }],
      [[{ id: 42, amount_cents: 90000, category: 'housing', note: 'Rent', spent_on: '2026-10-01', version: 3 }], { id: '42', amountCents: 90000, currency: 'USD', category: 'housing', note: 'Rent', spentOn: '2026-10-01', version: 3 }],
      [[{ id: 1, amount_cents: 5, category: 'other', note: '', spent_on: '2026-01-31', version: 2 }], { id: '1', amountCents: 5, currency: 'USD', category: 'other', note: '', spentOn: '2026-01-31', version: 2 }],
    ],
    hints: ['Build the object field by field so no `snake_case` key leaks into the response.', 'Use `??` so an empty note stays empty.'],
    explanation: 'The mapper is the one place that knows both the storage shape and the wire shape. Building the DTO by name means a new database column never leaks to clients by accident, and `null` becomes the `""` the contract promises.',
  }),
  tsDrill({
    slug: 'error-response',
    title: 'Error envelope and status',
    prompt: `Export \`toErrorResponse(code: ApiErrorCode, message: string, fields?: Record<string, string>)\`. Return \`{ status, body }\` where \`body\` is \`{ ok: false, error: { code, message } }\`, plus \`fields\` inside \`error\` only when it was given. Status by code: \`validation\` 422, \`unauthorized\` 401, \`not_found\` 404, \`conflict\` 409, \`internal\` 500. Use a \`Record<ApiErrorCode, number>\` table.`,
    fn: 'toErrorResponse',
    starter: TS('toErrorResponse(code: ApiErrorCode, message: string, fields?: Record<string, string>)'),
    solution: `${TS_TYPES}

const STATUS: Record<ApiErrorCode, number> = { validation: 422, unauthorized: 401, not_found: 404, conflict: 409, internal: 500 };

export function toErrorResponse(code: ApiErrorCode, message: string, fields?: Record<string, string>) {
  const error: ApiError = fields ? { code, message, fields } : { code, message };
  return { status: STATUS[code], body: { ok: false as const, error } };
}`,
    cases: [
      [['validation', 'invalid expense', { amountCents: 'required' }], { status: 422, body: { ok: false, error: { code: 'validation', message: 'invalid expense', fields: { amountCents: 'required' } } } }],
      [['not_found', 'expense not found'], { status: 404, body: { ok: false, error: { code: 'not_found', message: 'expense not found' } } }],
      [['conflict', 'stale version'], { status: 409, body: { ok: false, error: { code: 'conflict', message: 'stale version' } } }],
      [['unauthorized', 'sign in'], { status: 401, body: { ok: false, error: { code: 'unauthorized', message: 'sign in' } } }],
      [['internal', 'oops'], { status: 500, body: { ok: false, error: { code: 'internal', message: 'oops' } } }],
    ],
    hints: ['A `Record<ApiErrorCode, number>` forces you to list every code.', 'Only add `fields` when it was passed.'],
    explanation: 'Typing the table as `Record<ApiErrorCode, number>` makes the compiler complain if a new error code is added without a status. Every error shares one envelope, so the client handles failures with one code path.',
    skills: ['error-contracts', 'http-semantics'],
  }),
  tsDrill({
    slug: 'parse-patch',
    title: 'Challenge: parse a partial update',
    difficulty: 3,
    prompt: `Export \`parsePatchExpense(input: unknown)\` for \`PATCH /api/expenses/:id\` (include the guards). The editable fields are \`amountCents\`, \`category\`, \`note\` and \`spentOn\`, all optional; \`version\` is required.

- Non-object input (or \`null\` or an array): \`{ ok: false, error: { code: 'validation', message: 'body must be a JSON object' } }\`.
- Collect \`fields\` errors:
  - \`version\` missing or not a positive integer: \`'version is required'\`.
  - Each editable field that is present uses the create rules: \`'amountCents must be a positive integer of cents'\` (1 to 100000000), \`'unknown category'\`, \`'spentOn must be YYYY-MM-DD'\`, \`'note must be text up to 200 characters'\`. A \`null\` note means \`''\`.
  - Any other key: \`'unknown field'\` under that key.
  - If there are no other errors and no editable field is present: \`_body: 'nothing to update'\`.
- Errors: \`{ ok: false, error: { code: 'validation', message: 'invalid patch', fields } }\`.
- Success: \`{ ok: true, data }\` with \`version\` plus only the editable fields that were sent (note trimmed).`,
    fn: 'parsePatchExpense',
    starter: TS('parsePatchExpense(input: unknown)'),
    solution: `${TS_TYPES}

${TS_GUARDS}

type PatchExpenseRequest = Partial<CreateExpenseRequest> & { version: number };
const EDITABLE = ['amountCents', 'category', 'note', 'spentOn'];

export function parsePatchExpense(input: unknown): Result<PatchExpenseRequest> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, error: { code: 'validation', message: 'body must be a JSON object' } };
  }
  const o = input as Record<string, unknown>;
  const fields: Record<string, string> = {};
  const data: Record<string, unknown> = {};
  if (typeof o.version !== 'number' || !Number.isInteger(o.version) || o.version < 1) fields.version = 'version is required';
  else data.version = o.version;
  for (const key of Object.keys(o)) {
    if (key !== 'version' && !EDITABLE.includes(key)) fields[key] = 'unknown field';
  }
  if ('amountCents' in o) {
    const a = o.amountCents;
    if (typeof a !== 'number' || !Number.isSafeInteger(a) || a < 1 || a > 100000000) fields.amountCents = 'amountCents must be a positive integer of cents';
    else data.amountCents = a;
  }
  if ('category' in o) {
    if (isCategory(o.category)) data.category = o.category;
    else fields.category = 'unknown category';
  }
  if ('spentOn' in o) {
    if (isIsoDate(o.spentOn)) data.spentOn = o.spentOn;
    else fields.spentOn = 'spentOn must be YYYY-MM-DD';
  }
  if ('note' in o) {
    const n = o.note === null ? '' : o.note;
    if (typeof n === 'string' && n.trim().length <= 200) data.note = n.trim();
    else fields.note = 'note must be text up to 200 characters';
  }
  if (!Object.keys(fields).length && !EDITABLE.some((k) => k in o)) fields._body = 'nothing to update';
  if (Object.keys(fields).length) return { ok: false, error: { code: 'validation', message: 'invalid patch', fields } };
  return { ok: true, data: data as PatchExpenseRequest };
}`,
    cases: [
      [[{ version: 2, note: '  Lunch with Sam ' }], { ok: true, data: { version: 2, note: 'Lunch with Sam' } }],
      [[{ version: 1, amountCents: 1999, category: 'transport' }], { ok: true, data: { version: 1, amountCents: 1999, category: 'transport' } }],
      [[{ version: 4, note: null }], { ok: true, data: { version: 4, note: '' } }],
      [[{ amountCents: 100 }], { ok: false, error: { code: 'validation', message: 'invalid patch', fields: { version: 'version is required' } } }],
      [[{ version: 3 }], { ok: false, error: { code: 'validation', message: 'invalid patch', fields: { _body: 'nothing to update' } } }],
      [[{ version: 3, id: '9', spentOn: '2026-02-30' }], { ok: false, error: { code: 'validation', message: 'invalid patch', fields: { id: 'unknown field', spentOn: 'spentOn must be YYYY-MM-DD' } } }],
      [[{ version: 0, category: 'Food', amountCents: -5 }], { ok: false, error: { code: 'validation', message: 'invalid patch', fields: { version: 'version is required', category: 'unknown category', amountCents: 'amountCents must be a positive integer of cents' } } }],
      [['nope'], { ok: false, error: { code: 'validation', message: 'body must be a JSON object' } }],
    ],
    hints: ['Use `key in o` to tell "not sent" apart from "sent as undefined or null".', 'Loop over `Object.keys(o)` to find unknown keys.', 'Only report `nothing to update` when everything else is valid.'],
    explanation: 'A PATCH body is a partial update, so "missing" means "leave it alone" and must be distinguished from "present but invalid". Rejecting unknown keys catches client typos like `ammountCents` that would otherwise be silently ignored, and the required `version` sets up conflict detection later in the course.',
    skills: ['crud-validation', 'type-narrowing'],
  }),
  tsDrill({
    slug: 'parse-list-query',
    title: 'Parse list filters from a query string',
    prompt: `Export \`parseListQuery(query: Record<string, string | undefined>)\` for \`GET /api/expenses?month=2026-10&category=food&limit=20\`. Query values are always strings.

- \`month\`: required, \`YYYY-MM\` with a month 01-12, else \`'month must be YYYY-MM'\`.
- \`category\`: optional; missing or \`'all'\` means no filter; otherwise it must be a category, else \`'unknown category'\`.
- \`limit\`: optional, default 50; if given it must be all digits and 1-100, else \`'limit must be 1-100'\`.
- Errors: \`{ ok: false, error: { code: 'validation', message: 'invalid query', fields } }\`.
- Success: \`{ ok: true, data: { month, limit } }\`, plus \`category\` only when filtering.`,
    fn: 'parseListQuery',
    starter: TS('parseListQuery(query: Record<string, string | undefined>)'),
    solution: `${TS_TYPES}

${TS_GUARDS}

interface ListQuery { month: string; category?: Category; limit: number }

export function parseListQuery(query: Record<string, string | undefined>): Result<ListQuery> {
  const fields: Record<string, string> = {};
  const month = query.month ?? '';
  if (!/^\\d{4}-(0[1-9]|1[0-2])$/.test(month)) fields.month = 'month must be YYYY-MM';
  const cat = query.category;
  if (cat !== undefined && cat !== 'all' && !isCategory(cat)) fields.category = 'unknown category';
  let limit = 50;
  if (query.limit !== undefined) {
    limit = /^\\d+$/.test(query.limit) ? Number(query.limit) : NaN;
    if (!(limit >= 1 && limit <= 100)) fields.limit = 'limit must be 1-100';
  }
  if (Object.keys(fields).length) return { ok: false, error: { code: 'validation', message: 'invalid query', fields } };
  const data: ListQuery = { month, limit };
  if (cat !== undefined && cat !== 'all') data.category = cat as Category;
  return { ok: true, data };
}`,
    cases: [
      [[{ month: '2026-10' }], { ok: true, data: { month: '2026-10', limit: 50 } }],
      [[{ month: '2026-10', category: 'food', limit: '20' }], { ok: true, data: { month: '2026-10', limit: 20, category: 'food' } }],
      [[{ month: '2026-01', category: 'all' }], { ok: true, data: { month: '2026-01', limit: 50 } }],
      [[{ month: '2026-13', limit: '0' }], { ok: false, error: { code: 'validation', message: 'invalid query', fields: { month: 'month must be YYYY-MM', limit: 'limit must be 1-100' } } }],
      [[{ category: 'Food', limit: '1e2' }], { ok: false, error: { code: 'validation', message: 'invalid query', fields: { month: 'month must be YYYY-MM', category: 'unknown category', limit: 'limit must be 1-100' } } }],
    ],
    hints: ['Every query value is a string or missing.', '`Number("1e2")` is 100, so check the digits with a regex first.'],
    explanation: 'Query strings are untyped text, so the server parses them into a typed `ListQuery` just like a body. Checking `/^\\d+$/` before `Number` rejects tricks like `1e2` or `" 5"` that `Number` would happily accept.',
    skills: ['crud-validation'],
    reviewOf: ref(M, 'dto-types', 'parse-patch'),
  }),
]);

// ---------- Lesson 2: integer cents ----------

const centsMath = lesson('cents-math', 'Money Math in Integer Cents', `
## Why cents

JavaScript numbers are binary floating point. Many decimal fractions have no exact binary form, so arithmetic on dollars drifts:

\`\`\`js
0.1 + 0.2            // 0.30000000000000004
19.99 * 3            // 59.97000000000001
\`\`\`

The fix is to store and compute money as **integers of the smallest unit**: \`1999\` cents, not \`19.99\` dollars. Integer addition and multiplication by whole numbers are exact up to \`Number.MAX_SAFE_INTEGER\`, which is about 90 trillion dollars in cents. Convert to dollars only when you display a value.

### Parsing user input without floats

\`parseFloat("19.99") * 100\` is \`1998.9999999999998\`. Rounding usually saves you, but flooring does not, and the habit is fragile. Parse the text instead:

\`\`\`js
const m = /^(-)?\\$?(\\d{1,3}(?:,\\d{3})+|\\d*)(?:\\.(\\d{1,2}))?$/.exec(text.trim());
const whole = Number(m[2].replace(/,/g, '') || '0');
const frac = Number((m[3] ?? '').padEnd(2, '0'));
const cents = whole * 100 + frac;
\`\`\`

Walk \`"$1,234.5"\` through it. The regex captures an optional minus, skips an optional \`$\`, captures \`1,234\` (either correctly grouped thousands or plain digits), and captures \`5\` after the dot. Removing commas gives \`1234\`. Padding \`"5"\` to two digits gives \`"50"\`, so the cents part is 50, not 5. The result is \`1234 * 100 + 50 = 123450\`. A third decimal digit like \`"12.345"\` does not match, so the parser returns \`null\` instead of silently rounding.

### Splitting without losing a cent

Splitting $10.00 three ways cannot give three equal integer amounts. Give everyone the floor, then hand the leftover cents out one at a time: \`[334, 333, 333]\`. For uneven shares (weights), the **largest remainder method** gives each part its floor, then gives the leftover cents to the parts with the biggest fractional remainders. The parts always add back up to the total.

### Common mistakes

- Multiplying a parsed float by 100 and flooring.
- Dividing and rounding each part separately, so the parts add up to one cent more or less than the total.
- Applying a percentage and forgetting to round, leaving fractional cents in state.
- Treating \`"12.5"\` as 5 cents instead of 50.
`, [
  outputEx({
    slug: 'output-float-drift',
    prompt: 'Predict exactly what this prints.',
    code: code`
      console.log(0.1 + 0.2);
      console.log(19.99 * 3);
      console.log(1999 * 3);
      console.log(Math.floor(parseFloat('19.99') * 100));
    `,
    hints: ['Only the integer line is exact.', '`19.99 * 100` lands just below 1999.'],
    explanation: 'The first two lines show float drift. The integer cents version is exact. The last line is the classic parsing bug: `19.99 * 100` is `1998.9999999999998`, so flooring loses a cent.',
  }),
  stepsEx({
    slug: 'worked-parse-amount',
    title: 'Parse "12.5" into cents',
    prompt: 'Goal: turn the text a user typed into an integer number of cents. Predict each step.',
    steps: [
      { text: 'Input: `"  12.5 "`. First, trim and match the regex. The groups are: sign, whole part, fraction digits.',
        question: 'What are the whole and fraction groups?', options: ['`"12"` and `"5"`', '`"12.5"` and `undefined`', '`"125"` and `"0"`'], answer: 0 },
      { text: 'The whole part is `"12"` and the fraction is `"5"`. Next, pad the fraction to two digits with `padEnd(2, "0")`.',
        question: 'What does the fraction become?', options: ['`"50"`', '`"05"`', '`"5"`'], answer: 0 },
      { text: 'Padding on the **end** gives `"50"`: half a dollar. (`padStart` would give `"05"`, five cents, which is wrong.) Now combine: `whole * 100 + frac`.',
        question: 'What is the result?', options: ['`1250`', '`1205`', '`125`'], answer: 0 },
      { text: 'Result: `1250` cents. No float ever existed, so there was nothing to round. Inputs with three decimals, letters, or bad thousands grouping fail the regex and return `null`.' },
    ],
    hints: ['A decimal fraction is padded on the right.'],
    explanation: 'Parsing the text keeps the arithmetic in integers from the start. The important detail is padding the fraction on the right, because `.5` means fifty hundredths.',
  }),
  drill({
    slug: 'parse-amount',
    title: 'Parse an amount',
    prompt: 'Export `parseAmount(text)`: return integer cents, or `null` for invalid input. Trim first. Accept an optional leading `-`, an optional `$`, a whole part that is either plain digits or correctly grouped thousands (`1,234,567`), and an optional `.` followed by 1-2 digits. `".5"` is 50. Never use `parseFloat`. Return `0` (not `-0`) for `"-0"`.',
    fn: 'parseAmount',
    starter: S('parseAmount(text)'),
    solution: PARSE_AMOUNT,
    cases: [
      [['12'], 1200],
      [['12.5'], 1250],
      [['  $1,234.56 '], 123456],
      [['19.99'], 1999],
      [['.5'], 50],
      [['-3.05'], -305],
      [['-0'], 0],
      [['12.345'], null],
      [['1,23'], null],
      [['abc'], null],
      [[''], null],
      [['12.'], null],
    ],
    hints: ['One regex can capture the sign, whole digits and fraction digits.', 'Pad the fraction with `padEnd(2, "0")`.', 'Return `null` when the regex fails or when there are no digits at all.'],
    explanation: 'A strict regex accepts only well-formed amounts, so `12.345` and `1,23` are rejected instead of being guessed at. Building cents as `whole * 100 + frac` keeps the computation in exact integers.',
    skills: ['regex-basics', 'crud-validation'],
  }),
  drill({
    slug: 'total-cents',
    title: 'Total the visible expenses',
    prompt: 'Export `totalCents(expenses)`: the sum of `amountCents` over expenses that are not marked `deleted: true`. An empty list totals `0`.',
    fn: 'totalCents',
    starter: S('totalCents(expenses)'),
    solution: `export function totalCents(expenses) {
  return expenses.reduce((sum, e) => (e.deleted ? sum : sum + e.amountCents), 0);
}`,
    cases: [
      [[[]], 0],
      [[[{ amountCents: 1999 }, { amountCents: 1999 }, { amountCents: 1999 }]], 5997],
      [[[{ amountCents: 10 }, { amountCents: 20 }, { amountCents: 70 }]], 100],
      [[[{ amountCents: 500 }, { amountCents: 250, deleted: true }, { amountCents: 1 }]], 501],
    ],
    hints: ['`reduce` with a starting value of 0.', "`expenses.reduce((sum, e) => (e.deleted === true ? sum : sum + e.amountCents), 0)` skips deleted rows and returns 0 for an empty list."],
    explanation: 'Summing integers is exact, so three $19.99 items total exactly 5997 cents. The initial value of 0 also makes the empty list safe.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-split-evenly',
    title: 'Split a bill evenly',
    prompt: 'Arrange `splitEvenly(totalCents, n)` so the parts always add up to the total.',
    lines: [
      'function splitEvenly(totalCents, n) {',
      '  const base = Math.floor(totalCents / n);',
      '  const extra = totalCents - base * n;',
      '  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0));',
      '}',
    ],
    distractors: ['  const base = Math.round(totalCents / n);'],
    hints: ['`extra` is computed from `base`.'],
    explanation: 'Everyone gets the floor, and the first `extra` people get one more cent. With `Math.round`, `base` could be too big and `extra` negative, so the parts would exceed the total.',
  }),
  drill({
    slug: 'split-evenly',
    title: 'Split evenly',
    prompt: 'Export `splitEvenly(totalCents, n)` for a non-negative total and `n >= 1`. Return `n` integer parts that add up to `totalCents`; the leftover cents go one each to the first parts.',
    fn: 'splitEvenly',
    starter: S('splitEvenly(totalCents, n)'),
    solution: SPLIT_EVENLY,
    cases: [
      [[1000, 3], [334, 333, 333]],
      [[1000, 4], [250, 250, 250, 250]],
      [[5, 3], [2, 2, 1]],
      [[2, 4], [1, 1, 0, 0]],
      [[0, 2], [0, 0]],
    ],
    hints: ['Floor first, then count the leftover cents.', "`const base = Math.floor(totalCents / n)` and `const extra = totalCents % n`; part `i` is `base + (i < extra ? 1 : 0)`."],
    explanation: 'The leftover is always less than `n`, so giving one cent each to the first `leftover` parts distributes it exactly. The parts differ by at most one cent and always sum to the total.',
  }),
  spotEx({
    slug: 'spot-tax-fraction',
    title: 'Fractional cents',
    prompt: '`taxCents(1999, 825)` (8.25% expressed in basis points) should return `165`, but returns `164.91750000000002`, and that value ends up in state. Click the faulty line.',
    code: code`
      function taxCents(amountCents, rateBps) {
        if (rateBps < 0) throw new RangeError('negative rate');
        const tax = amountCents * rateBps / 10000;
        return tax;
      }`,
    bugLines: [3],
    hints: ['A percentage of an integer is usually not an integer.'],
    explanation: 'Line 3 computes an exact-looking fraction but never rounds it back to whole cents. It should be `Math.round(amountCents * rateBps / 10000)`. Rounding once, at the point where the fraction appears, keeps every stored amount an integer.',
    skills: ['debugging'],
  }),
  fillEx({
    slug: 'fill-cents-to-text',
    title: 'Cents to a plain decimal',
    prompt: 'Complete the conversion from cents to text like `"12.05"` without floats.',
    template: "const abs = Math.abs(cents);\nconst whole = Math.___(abs / 100);\nconst frac = String(abs % 100).___(2, '0');\nreturn (cents < 0 ? '-' : '') + whole + '.' + frac;",
    blanks: [['floor', 'trunc'], ['padStart']],
    hints: ['5 cents must print as `05`.'],
    explanation: '`Math.floor` keeps the whole dollars of the absolute value and `% 100` keeps the cents. The cents need a leading zero, so `padStart(2, "0")` turns `5` into `"05"`. (Earlier, parsing padded on the end; formatting pads at the start.)',
  }),
  drill({
    slug: 'tax-cents',
    title: 'Apply a rate in basis points',
    prompt: 'Export `taxCents(amountCents, rateBps)`: the tax on a non-negative amount at a rate given in basis points (1 bp = 0.01%, so 825 = 8.25%). Round to the nearest cent, with halves rounding up.',
    fn: 'taxCents',
    starter: S('taxCents(amountCents, rateBps)'),
    solution: `export function taxCents(amountCents, rateBps) {
  return Math.round((amountCents * rateBps) / 10000);
}`,
    cases: [
      [[1999, 825], 165],
      [[10000, 825], 825],
      [[100, 50], 1],
      [[99, 50], 0],
      [[0, 1000], 0],
      [[12345, 0], 0],
    ],
    hints: ['Multiply before dividing so the intermediate stays an integer.', "`Math.round((amountCents * rateBps) / 10000)` rounds halves up for non-negative amounts."],
    explanation: 'Rates in basis points are integers, so `amountCents * rateBps` is an exact integer and only the final division produces a fraction. Rounding that once gives a whole number of cents. 100 cents at 0.5% is exactly half a cent, which rounds up to 1.',
  }),
  drill({
    slug: 'allocate-weights',
    title: 'Largest remainder allocation',
    prompt: 'Export `allocate(totalCents, weights)`: split a non-negative total in proportion to positive `weights`. Give each part the floor of its exact share, then give the leftover cents one at a time to the parts with the largest fractional remainders (ties go to the earlier index). The parts must add up to the total.',
    fn: 'allocate',
    starter: S('allocate(totalCents, weights)'),
    solution: ALLOCATE,
    cases: [
      [[100, [1, 1, 1]], [34, 33, 33]],
      [[1000, [50, 30, 20]], [500, 300, 200]],
      [[1001, [1, 2]], [334, 667]],
      [[10, [3, 3, 3, 1]], [3, 3, 3, 1]],
      [[7, [1, 1, 1, 1]], [2, 2, 2, 1]],
      [[0, [2, 5]], [0, 0]],
    ],
    hints: ['Compute exact shares, then floors, then how many cents are left over.', 'Sort indices by fractional part, descending, breaking ties by index.'],
    explanation: 'Flooring every share can only lose less than one cent per part, so the leftover is smaller than the number of parts. Handing it out by largest remainder keeps each part as close as possible to its exact share while the total stays exact.',
  }),
  ...centsMathExtras,
  tested({
    slug: 'settle-shared',
    title: 'Challenge: settle shared expenses',
    difficulty: 3,
    fn: 'settleBalances',
    prompt: `Housemates share some expenses. Export \`settleBalances(expenses)\`. Each expense is \`{ paidBy, amountCents, splitAmong }\` where \`splitAmong\` is a non-empty list of names.

- Split each expense with \`splitEvenly\` across \`splitAmong\` **in that order** (leftover cents go to the first names).
- The payer is credited the full amount; each person in \`splitAmong\` is debited their share.
- Return \`[{ name, netCents }]\` for everyone who appears as a payer or in a split, sorted by name. Positive \`netCents\` means the person is owed money. Use \`0\`, never \`-0\`.
- The net amounts always add up to \`0\`.`,
    starter: S('settleBalances(expenses)'),
    solution: `${SPLIT_EVENLY}

export function settleBalances(expenses) {
  const net = new Map();
  const add = (name, cents) => net.set(name, (net.get(name) ?? 0) + cents);
  for (const e of expenses) {
    add(e.paidBy, e.amountCents);
    const shares = splitEvenly(e.amountCents, e.splitAmong.length);
    e.splitAmong.forEach((name, i) => add(name, -shares[i]));
  }
  return [...net.keys()].sort().map((name) => ({ name, netCents: net.get(name) + 0 }));
}`,
    tests: [
      ['one dinner split three ways', `assert.deepStrictEqual(mod.settleBalances([{ paidBy: 'ana', amountCents: 1000, splitAmong: ['ana', 'ben', 'cy'] }]), [{ name: 'ana', netCents: 666 }, { name: 'ben', netCents: -333 }, { name: 'cy', netCents: -333 }]);`],
      ['leftover cents follow the split order', `assert.deepStrictEqual(mod.settleBalances([{ paidBy: 'cy', amountCents: 1000, splitAmong: ['ben', 'cy', 'ana'] }]), [{ name: 'ana', netCents: -333 }, { name: 'ben', netCents: -334 }, { name: 'cy', netCents: 667 }]);`],
      ['payer outside the split', `assert.deepStrictEqual(mod.settleBalances([{ paidBy: 'dee', amountCents: 501, splitAmong: ['ana', 'ben'] }]), [{ name: 'ana', netCents: -251 }, { name: 'ben', netCents: -250 }, { name: 'dee', netCents: 501 }]);`],
      ['several expenses cancel out', `const r = mod.settleBalances([{ paidBy: 'ana', amountCents: 2000, splitAmong: ['ana', 'ben'] }, { paidBy: 'ben', amountCents: 2000, splitAmong: ['ana', 'ben'] }]); assert.deepStrictEqual(r, [{ name: 'ana', netCents: 0 }, { name: 'ben', netCents: 0 }]); assert.ok(r.every((x) => !Object.is(x.netCents, -0)), 'use 0, not -0');`],
      ['nets always sum to zero', `const r = mod.settleBalances([{ paidBy: 'a', amountCents: 997, splitAmong: ['a', 'b', 'c'] }, { paidBy: 'b', amountCents: 1301, splitAmong: ['c', 'd'] }, { paidBy: 'd', amountCents: 7, splitAmong: ['a', 'b', 'c', 'd'] }]); assert.equal(r.reduce((s, x) => s + x.netCents, 0), 0); assert.deepStrictEqual(r.map((x) => x.name), ['a', 'b', 'c', 'd']);`],
      ['empty input', `assert.deepStrictEqual(mod.settleBalances([]), []);`],
    ],
    hints: ['Keep a `Map` from name to running net cents.', 'Credit the payer with the whole amount, then debit each share.', 'Adding `0` turns `-0` into `0`.'],
    explanation: 'Because `splitEvenly` always returns parts that add up to the amount, each expense adds exactly zero to the group total, so the nets sum to zero. Following the split order makes the leftover cents predictable, which matters when two people compare their phones.',
    skills: ['data-transformation'],
  }),
  drill({
    slug: 'refund-by-item',
    title: 'Spread a refund across line items',
    prompt: 'A store refunds part of a multi-item receipt. Export `refundByItem(items, refundCents)`. Each item is `{ name, amountCents }` (all positive). Spread the refund in proportion to the item amounts using the largest remainder method (ties to the earlier item) and return `[{ name, refundCents }]`. If the refund is negative or larger than the receipt total, return `null`.',
    fn: 'refundByItem',
    starter: S('refundByItem(items, refundCents)'),
    solution: `${ALLOCATE}

export function refundByItem(items, refundCents) {
  const total = items.reduce((s, i) => s + i.amountCents, 0);
  if (refundCents < 0 || refundCents > total) return null;
  const parts = allocate(refundCents, items.map((i) => i.amountCents));
  return items.map((item, k) => ({ name: item.name, refundCents: parts[k] }));
}`,
    cases: [
      [[[{ name: 'shirt', amountCents: 3000 }, { name: 'socks', amountCents: 1000 }], 2000], [{ name: 'shirt', refundCents: 1500 }, { name: 'socks', refundCents: 500 }]],
      [[[{ name: 'a', amountCents: 100 }, { name: 'b', amountCents: 100 }, { name: 'c', amountCents: 100 }], 100], [{ name: 'a', refundCents: 34 }, { name: 'b', refundCents: 33 }, { name: 'c', refundCents: 33 }]],
      [[[{ name: 'tv', amountCents: 49999 }, { name: 'cable', amountCents: 1 }], 50000], [{ name: 'tv', refundCents: 49999 }, { name: 'cable', refundCents: 1 }]],
      [[[{ name: 'x', amountCents: 500 }], 501], null],
      [[[{ name: 'x', amountCents: 500 }], -1], null],
    ],
    hints: ['Reuse `allocate` with the item amounts as weights.', "Check the refund range first; then floor each share, and hand the leftover cents to the items with the largest remainders (earlier item on ties)."],
    explanation: 'Proportional splitting is the same problem as a weighted bill split, so the largest remainder method applies directly. The parts add up to the refund exactly, and a full refund gives every item back its own amount.',
    reviewOf: ref(M, 'cents-math', 'settle-shared'),
  }),
]);

// ---------- Lesson 3: currency formatting ----------

const currencyFormat = lesson('currency-format', 'Formatting Currency with Intl', `
## Display is the only place dollars appear

State, requests and the database all hold integer cents. The single place cents turn into a human string is the formatter at the edge of the UI. \`Intl.NumberFormat\` does the hard parts: the symbol, thousands separators, and the right number of decimals.

### Pin the locale and currency

Formatting depends on the locale. \`1234.5\` is \`$1,234.50\` in \`en-US\` but \`1.234,50 €\` with a German locale and euros. If you call \`toLocaleString()\` with no arguments, the output depends on whatever machine runs it, which makes tests flaky and server output inconsistent. This app pins both: \`'en-US'\` and \`'USD'\`.

### Worked example

\`\`\`js
const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
function formatUsd(cents) {
  return USD.format(cents / 100);
}
formatUsd(123456);  // "$1,234.56"
formatUsd(-505);    // "-$5.05"
\`\`\`

Line 1 builds the formatter **once**. Creating one is relatively expensive, so do not build a new one per row. Line 3 divides by 100 at the last moment. That division can produce a float like \`12.34\`, but the formatter rounds to two decimals for display, so the drift never shows and never gets stored.

### Useful options

- \`signDisplay: 'exceptZero'\` shows \`+$12.00\` for refunds or income, \`-$3.50\` for spending, and plain \`$0.00\`.
- \`currencySign: 'accounting'\` shows negatives in parentheses: \`($12.50)\`.
- \`formatToParts(value)\` returns typed pieces (\`currency\`, \`integer\`, \`group\`, \`decimal\`, \`fraction\`, \`minusSign\`), which lets a component style the cents smaller.

### Minor units differ

Not every currency has two decimals. The yen has none: 500 yen is stored as \`500\`, not \`50000\`. If you ever handle several currencies, keep a table of minor-unit digits and divide by \`10 ** digits\`.

### Common mistakes

- Rounding to whole dollars before formatting.
- Calling \`toLocaleString()\` without a locale.
- Formatting \`-0\`: \`USD.format(-0)\` prints \`-$0.00\`. Normalize with \`cents + 0\` or avoid creating \`-0\`.
- Parsing formatted strings back into numbers. Keep the cents; the string is for people.
`, [
  outputEx({
    slug: 'output-intl-usd',
    prompt: 'Predict exactly what this prints. The formatters are pinned to `en-US`.',
    code: code`
      const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
      const eur = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'EUR' });
      console.log(usd.format(123456 / 100));
      console.log(usd.format(-505 / 100));
      console.log(usd.format(5 / 100));
      console.log(eur.format(1200 / 100));
    `,
    hints: ['Currency style always shows two decimals for USD and EUR.'],
    explanation: 'The formatter adds the symbol, the thousands separator and exactly two decimals. The minus sign goes before the symbol in `en-US`. The EUR formatter still uses `en-US` conventions, so it prints `€12.00` with the symbol first.',
  }),
  quiz({
    slug: 'quiz-pin-locale',
    prompt: 'A test asserts `formatUsd(123456) === "$1,234.56"`. It passes on your laptop and fails on the CI server. The function calls `(cents / 100).toLocaleString(undefined, { style: "currency", currency: "USD" })`. What is the most likely cause?',
    options: [
      'The locale is not pinned, so the output follows the default locale of the machine running it',
      'Division by 100 is not exact on Linux',
      'The CI server has a different version of the USD currency',
      'toLocaleString only works in browsers',
    ],
    answer: 0,
    hints: ['What does `undefined` mean as the locale argument?'],
    explanation: 'Passing `undefined` uses the runtime default locale, which differs between machines. A locale like `de-DE` uses `.` for thousands and `,` for decimals. Pinning `en-US` makes the output deterministic.',
  }),
  stepsEx({
    slug: 'worked-format-parts',
    title: 'Style the cents with formatToParts',
    prompt: 'Goal: split a formatted amount so a component can render the cents in a smaller font. Predict each step.',
    steps: [
      { text: 'Start with `USD.formatToParts(-1234.56)`. The formatter returns an array of `{ type, value }` pieces in display order.',
        question: 'Which type comes first?', options: ['`minusSign`', '`currency`', '`integer`'], answer: 0 },
      { text: 'The pieces are `minusSign "-"`, `currency "$"`, `integer "1"`, `group ","`, `integer "234"`, `decimal "."`, `fraction "56"`. To get the whole-dollar text, join the `integer` and `group` values in order.',
        question: 'What is the whole-dollar text?', options: ['`"1,234"`', '`"1234"`', '`"-$1,234"`'], answer: 0 },
      { text: 'Joining `integer` and `group` pieces gives `"1,234"`. The fraction piece is `"56"`. Now build the element: the big part and a smaller `<sup>` for the cents.',
        question: 'Why use parts instead of `formatted.split(".")`?', options: ['Parts are typed, so the code does not depend on which character a locale uses as the decimal separator', 'split is slower than formatToParts for short strings', 'split cannot handle a minus sign'], answer: 0 },
      { text: 'Result: `{ sign: "-", symbol: "$", whole: "1,234", fraction: "56" }`, rendered as `-$1,234` followed by a small `56`. The code never guesses at punctuation, so it would keep working if the locale changed.' },
    ],
    hints: ['Each part has a `type` and a `value`.'],
    explanation: '`formatToParts` exposes the formatter\'s own structure. Picking parts by type is safer than splitting the formatted string on characters that differ between locales.',
  }),
  drill({
    slug: 'format-usd',
    title: 'Format cents as dollars',
    prompt: 'Export `formatUsd(cents)` using one module-level `Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })`. Divide by 100 only inside the call.',
    fn: 'formatUsd',
    starter: S('formatUsd(cents)'),
    solution: FORMAT_USD,
    cases: [
      [[0], '$0.00'],
      [[5], '$0.05'],
      [[1999], '$19.99'],
      [[123456], '$1,234.56'],
      [[-505], '-$5.05'],
      [[100000000], '$1,000,000.00'],
    ],
    hints: ['Create the formatter outside the function.', "Call `formatter.format(cents / 100)` inside the function; building a new `Intl.NumberFormat` on every call is slow."],
    explanation: 'Building the formatter once and dividing at the last moment keeps cents as the source of truth. The formatter supplies the symbol, separators, sign placement and two decimals.',
  }),
  drill({
    slug: 'format-signed',
    title: 'Signed amounts',
    prompt: 'Refunds and income show with a plus sign. Export `formatSigned(cents)` that returns `"+$12.00"` for positive amounts, `"-$3.50"` for negative ones, and `"$0.00"` for zero (including `-0`). Use the `signDisplay` option.',
    fn: 'formatSigned',
    starter: S('formatSigned(cents)'),
    solution: `const SIGNED = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', signDisplay: 'exceptZero' });

export function formatSigned(cents) {
  return SIGNED.format((cents + 0) / 100);
}`,
    cases: [
      [[1200], '+$12.00'],
      [[-350], '-$3.50'],
      [[0], '$0.00'],
      [[1], '+$0.01'],
      [[-123456], '-$1,234.56'],
    ],
    hints: ['`signDisplay: "exceptZero"` puts a sign on everything except zero.', "Create one formatter with `{ style: 'currency', currency: 'USD', signDisplay: 'exceptZero' }` and format `cents / 100`; it already treats `-0` as zero."],
    explanation: '`exceptZero` adds `+` to positive values, keeps `-` on negatives, and shows zero without a sign. Adding `0` first turns a stray `-0` into `0`, which would otherwise print as `-$0.00` under the default sign display.',
  }),
  parsonsEx({
    slug: 'parsons-minor-units',
    title: 'Format any supported currency',
    prompt: 'Arrange `formatMoney(amountMinor, currency)` so yen amounts are not divided by 100.',
    lines: [
      'const MINOR = { USD: 2, EUR: 2, GBP: 2, JPY: 0 };',
      'function formatMoney(amountMinor, currency) {',
      '  const digits = MINOR[currency];',
      "  if (digits === undefined) throw new RangeError('unsupported currency ' + currency);",
      "  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amountMinor / 10 ** digits);",
      '}',
    ],
    distractors: ["  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amountMinor / 100);"],
    hints: ['The digits lookup comes before its check, and the check before the return.'],
    explanation: 'The table says how many minor-unit digits each currency has, so `10 ** digits` is 100 for dollars and 1 for yen. The distractor always divides by 100, which would show 500 yen as ¥5.',
  }),
  spotEx({
    slug: 'spot-rounded-dollars',
    title: 'Where did the cents go?',
    prompt: 'The list shows `$12.00` for an expense stored as `1234` cents. Click the line that loses the cents.',
    code: code`
      const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
      function formatUsd(cents) {
        const dollars = Math.round(cents / 100);
        return USD.format(dollars);
      }`,
    bugLines: [3],
    hints: ['The formatter already handles the decimals.'],
    explanation: 'Line 3 rounds to whole dollars before the formatter sees the value, so `12.34` becomes `12`. Pass `cents / 100` straight to `format`; the formatter shows two decimals and rounds only for display.',
    skills: ['debugging'],
  }),
  fillEx({
    slug: 'fill-accounting',
    title: 'Accounting style',
    prompt: 'Complete the formatter so negative amounts print in parentheses, like `($12.50)`.',
    template: "const ACCOUNTING = new Intl.NumberFormat('en-US', {\n  style: '___',\n  currency: 'USD',\n  currencySign: '___',\n});",
    blanks: [["currency"], ["accounting"]],
    hints: ['The second option is named after the profession that uses parentheses for negatives.'],
    explanation: '`style: "currency"` turns on currency formatting and `currencySign: "accounting"` switches negatives from a minus sign to parentheses, a convention in finance reports.',
  }),
  drill({
    slug: 'format-money-minor',
    title: 'Format with minor units',
    prompt: 'Export `formatMoney(amountMinor, currency)` for `USD`, `EUR` and `GBP` (2 minor digits) and `JPY` (0 digits), using `en-US` formatting. Return `null` for any other currency code.',
    fn: 'formatMoney',
    starter: S('formatMoney(amountMinor, currency)'),
    solution: `const MINOR = { USD: 2, EUR: 2, GBP: 2, JPY: 0 };

export function formatMoney(amountMinor, currency) {
  if (!Object.hasOwn(MINOR, currency)) return null;
  const fmt = new Intl.NumberFormat('en-US', { style: 'currency', currency });
  return fmt.format(amountMinor / 10 ** MINOR[currency]);
}`,
    cases: [
      [[1999, 'USD'], '$19.99'],
      [[1200, 'EUR'], '€12.00'],
      [[50, 'GBP'], '£0.50'],
      [[500, 'JPY'], '¥500'],
      [[123456, 'JPY'], '¥123,456'],
      [[100, 'XYZ'], null],
      [[100, 'toString'], null],
    ],
    hints: ['Use `Object.hasOwn` so `"toString"` is not found on the prototype.', "Keep a table from currency to its minor digits, then format `amountMinor / 10 ** digits` with `minimumFractionDigits` and `maximumFractionDigits` set to those digits."],
    explanation: 'Storing amounts in each currency\'s minor unit keeps them integers. The formatter needs the major-unit value, so divide by `10 ** digits`. An own-property check rejects codes the table does not list.',
  }),
  drill({
    slug: 'split-formatted',
    title: 'Split an amount into parts',
    prompt: 'Export `splitFormatted(cents)` using `formatToParts` on an `en-US` USD formatter. Return `{ sign, symbol, whole, fraction }`: `sign` is `"-"` or `""`, `symbol` is the currency part, `whole` joins the `integer` and `group` parts, and `fraction` is the fraction part.',
    fn: 'splitFormatted',
    starter: S('splitFormatted(cents)'),
    solution: `const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function splitFormatted(cents) {
  const parts = USD.formatToParts(cents / 100);
  const pick = (type) => parts.filter((p) => p.type === type).map((p) => p.value).join('');
  return {
    sign: pick('minusSign'),
    symbol: pick('currency'),
    whole: parts.filter((p) => p.type === 'integer' || p.type === 'group').map((p) => p.value).join(''),
    fraction: pick('fraction'),
  };
}`,
    cases: [
      [[123456], { sign: '', symbol: '$', whole: '1,234', fraction: '56' }],
      [[-505], { sign: '-', symbol: '$', whole: '5', fraction: '05' }],
      [[7], { sign: '', symbol: '$', whole: '0', fraction: '07' }],
      [[123456789], { sign: '', symbol: '$', whole: '1,234,567', fraction: '89' }],
    ],
    hints: ['Filter parts by `type` and join their values.', "`sign` comes from the `minusSign` part, `symbol` from `currency`, `whole` from the `integer` and `group` parts in order, and `fraction` from `fraction`."],
    explanation: 'Selecting parts by type keeps the code independent of punctuation. The whole-dollar text has several `integer` pieces separated by `group` pieces, so joining both types in order rebuilds `1,234,567`.',
  }),
  drill({
    slug: 'summary-line',
    title: 'Challenge: a multi-currency summary line',
    difficulty: 3,
    prompt: `A traveller's expenses can be in several currencies. Export \`summaryLine(expenses)\`. Each expense is \`{ amountMinor, currency }\` with currency \`USD\`, \`EUR\`, \`GBP\` or \`JPY\`.

- Total the amounts per currency (never add different currencies together).
- Format each total with \`en-US\` and the right minor units (\`JPY\` has 0).
- Sort the totals by currency code and join them with \`" + "\`.
- Prefix with the count: \`"1 expense: "\` or \`"N expenses: "\`.
- An empty list returns \`"0 expenses: $0.00"\`.

Example: \`"3 expenses: €12.00 + ¥500 + $3.50"\`.`,
    fn: 'summaryLine',
    starter: S('summaryLine(expenses)'),
    solution: `const MINOR = { USD: 2, EUR: 2, GBP: 2, JPY: 0 };
const fmt = (amount, currency) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount / 10 ** MINOR[currency]);

export function summaryLine(expenses) {
  const label = expenses.length === 1 ? '1 expense: ' : expenses.length + ' expenses: ';
  if (expenses.length === 0) return label + fmt(0, 'USD');
  const totals = new Map();
  for (const e of expenses) totals.set(e.currency, (totals.get(e.currency) ?? 0) + e.amountMinor);
  const codes = [...totals.keys()].sort();
  return label + codes.map((c) => fmt(totals.get(c), c)).join(' + ');
}`,
    cases: [
      [[[{ amountMinor: 1200, currency: 'EUR' }, { amountMinor: 500, currency: 'JPY' }, { amountMinor: 350, currency: 'USD' }]], '3 expenses: €12.00 + ¥500 + $3.50'],
      [[[{ amountMinor: 999, currency: 'USD' }]], '1 expense: $9.99'],
      [[[{ amountMinor: 100, currency: 'USD' }, { amountMinor: 250, currency: 'GBP' }, { amountMinor: 1, currency: 'USD' }, { amountMinor: 1000, currency: 'JPY' }, { amountMinor: 2000, currency: 'JPY' }]], '5 expenses: £2.50 + ¥3,000 + $1.01'],
      [[[]], '0 expenses: $0.00'],
    ],
    hints: ['Group by currency in a `Map` before formatting anything.', 'Sort the currency codes, not the formatted strings.', 'Each currency needs its own formatter and divisor.'],
    explanation: 'Adding dollars to yen is meaningless, so totals are grouped by currency first, each kept in its own minor unit. Sorting by code gives a stable order, and each total is formatted with its currency\'s digits only at the end.',
    skills: ['data-transformation'],
  }),
  drill({
    slug: 'format-remaining',
    title: 'Budget remaining label',
    prompt: 'Export `formatRemaining(budgetCents, spentCents)` using `en-US` USD formatting. Return `"$12.00 left"` when under budget, `"$3.50 over"` when over (show the overspend as a positive amount), and `"On budget"` when they are equal.',
    fn: 'formatRemaining',
    starter: S('formatRemaining(budgetCents, spentCents)'),
    solution: `${FORMAT_USD}

export function formatRemaining(budgetCents, spentCents) {
  const left = budgetCents - spentCents;
  if (left === 0) return 'On budget';
  return left > 0 ? formatUsd(left) + ' left' : formatUsd(-left) + ' over';
}`,
    cases: [
      [[50000, 48800], '$12.00 left'],
      [[10000, 10350], '$3.50 over'],
      [[2500, 2500], 'On budget'],
      [[100000, 0], '$1,000.00 left'],
      [[0, 1], '$0.01 over'],
    ],
    hints: ['Do the subtraction in cents, then format the absolute value.', "`const diff = budgetCents - spentCents`: zero is `'On budget'`, positive is `format(diff) + ' left'`, negative is `format(-diff) + ' over'`."],
    explanation: 'The math happens in integer cents and only the final label is formatted. Showing the overspend as a positive number with the word "over" is easier to read than a negative currency value.',
    reviewOf: ref(M, 'currency-format', 'summary-line'),
  }),
]);

export default module_(M, 'API Contract & Money', [dtoTypes, centsMath, currencyFormat]);
