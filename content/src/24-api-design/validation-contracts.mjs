import { lesson, module_, codeEx, fnEx, quiz, outputEx, code } from '../_lib.mjs';

// ---------- Lesson: schema-validation ----------

const schemaValidationLesson = lesson(
  'schema-validation',
  'One Schema per Payload',
  `
## Retrieve first: validate at the edge

HTTP & REST taught the rules a body is checked against and why every field error comes back at once ([Validating Request Bodies](/lesson/http-rest/rest-and-urls/request-validation)), and Full-Stack CRUD built the one validation step that sanitizes, coerces and validates against a spec ([The validation pipeline](/lesson/fullstack-crud/integration/validation-pipeline)). This course builds no new validator: it decides what the **schema** promises to clients.

## One schema per payload is the contract

The schema that the validator runs is the same object the OpenAPI document publishes under \`components/schemas\`. So it is worth writing as data, once per payload:

\`\`\`js
const NewTask = {
  type: 'object',
  required: ['title'],
  additionalProperties: false,
  properties: {
    title:    { type: 'string', minLength: 1, maxLength: 100 },
    dueDate:  { type: 'string', format: 'date' },
    priority: { type: 'string', enum: ['low', 'normal', 'high'], default: 'normal' },
  },
};
\`\`\`

Walk through what it promises: \`title\` must be sent; \`dueDate\` and \`priority\` may be; anything else is an error, because \`additionalProperties: false\`; and a create without \`priority\` stores \`'normal'\`.

### Decide the ambiguous cases

| Case | House decision | Why |
|---|---|---|
| The body is not JSON, or not an object | **400** \`MALFORMED_BODY\` | The request cannot be read at all. |
| Valid JSON that breaks a schema rule | **422** \`VALIDATION_FAILED\` with every field error | It was understood and refused. (Some teams use 400 for both; the rule is to pick one and use it everywhere.) |
| An unknown field such as \`isAdmin\` | Reject it as a field error (code \`unknown\`), never strip it silently | A silent strip hides client bugs; copying it is mass assignment. |
| The PATCH body | A **derived** schema: same properties, nothing required, at least one field, **no defaults** | A default in a PATCH would overwrite the stored value the client did not mention. |
| Where an error points | A path to the exact value: \`items[2].qty\` | The client places the message next to that input. |

Each error is data the client can act on, and its \`field\` is a **path**, not just a name: \`{ field: 'items[2].qty', code: 'minimum' }\`. The path is built from the keys and indexes the validator walked through, so \`['items', 2, 'qty']\` prints as \`items[2].qty\`. The envelope lesson puts this array under \`details.fields\`.

### Common mistakes

- Writing a second, hand-made schema for PATCH that drifts from the create schema.
- Applying defaults on PATCH, so \`{ title: 'x' }\` resets \`priority\` to \`'normal'\`.
- Reporting \`field: 'qty'\` for a line item: the client cannot tell which of the five lines is wrong.
`,
  [
    quiz({
      slug: 'quiz-error-arrays',
      prompt: 'Why do validation endpoints return an ARRAY of field-level errors instead of the first failure as a message string?',
      options: [
        'Arrays compress better over the wire',
        'So the client can fix everything in one round trip and mark each field by name',
        'Because HTTP requires arrays in error bodies',
        'Strings cannot be serialized to JSON',
      ],
      answer: 1,
      skills: ['request-validation'],
      explanation:
        "One error per round trip means a six-field form takes six submissions to fix. A complete array of `{ field, code }` lets the client mark every broken field at once, and the machine-readable `field` key is what connects each error to its input element. The string message, if any, is for logs — the structure is for software.",
    }),
  ]
);

// ---------- Lesson: coercion-dto ----------

const coercionDtoLesson = lesson(
  'coercion-dto',
  'Coercion & DTO Contracts',
  `
## Retrieve first: strings in, explicit mappers out

Two owners cover the mechanics: query and route values are strings you parse and default ([Route params and query](/lesson/express-api/handlers/route-params-and-query)), and rows become API objects through an explicit mapper that never passes \`password_hash\` through ([Transformations](/lesson/arrays-objects/data-shaping/transformations)). This lesson writes those rules into the contract: which strings coerce to what, and which fields may cross the boundary in each direction.

## Coerce by the declared type, deliberately

The query contract declares a type per parameter (\`limit: number\`, \`archived: boolean\`). JavaScript's built-in coercions are booby-trapped, \`Number('')\` is \`0\` and \`Boolean('false')\` is \`true\`, so the API coerces *explicitly*, returning a sentinel for failure instead of a wrong value:

\`\`\`js
function coerceNumber(value) {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
coerceNumber('42')   // 42
coerceNumber('')     // null  (NOT 0!)
coerceNumber('abc')  // null
\`\`\`

Line by line: the guard rejects non-strings and whitespace-only input *before* \`Number\` gets a chance to turn \`''\` into \`0\`; then \`Number.isFinite\` rejects \`NaN\` and \`Infinity\` in one test. The caller gets a number or \`null\` — never a lie.

### Decide the ambiguous cases

| Case | House decision |
|---|---|
| \`?archived=yes\` on a boolean parameter | Only \`true\`/\`1\` and \`false\`/\`0\` (any case) are booleans; anything else is a **400** naming the parameter. |
| \`?limit=\` (present but empty) | Not a number: \`null\`, then the documented default applies. |
| Wire naming | camelCase on the wire, snake_case in the database, converted in **one** mapper per direction. |
| An inbound field the DTO does not list (\`isAdmin\`) | Rejected with code \`unknown\` (the inbound allowlist is the defence against *mass assignment*). |
| A read-only field sent on PATCH (\`id\`, \`createdAt\`) | Rejected the same way: the contract lists what a client may write. |

### Common mistakes

- \`Number(query.page)\` with no guards — \`''\` becomes 0, and page 0 breaks your offset math.
- \`{ ...model }\` as a response body — today it works, next month someone adds \`password_hash\` to the model.
- \`{ ...model, ...req.body }\` on update — mass assignment in one line.
`,
  [
    quiz({
      slug: 'quiz-boolean-trap',
      prompt: "A query arrives as `?archived=false`. What is `Boolean(req.query.archived)` and why is it a bug?",
      options: [
        "`false`, because JavaScript parses the string, but only for this exact lowercase spelling",
        "`true`, because any non-empty string is truthy, including `'false'`",
        '`null`, because query values have no boolean form and `Boolean` cannot convert them',
        'A TypeError',
      ],
      answer: 1,
      skills: ['request-validation'],
      explanation:
        "`Boolean(x)` asks 'is this value truthy?', not 'what boolean does this string spell?'. The seven falsy values do not include the string `'false'`, so every non-empty string — `'false'`, `'0'`, `'no'` — coerces to `true`. Explicit comparison (`value === 'true'`) or an allowlist parser is the only correct route from string to boolean.",
    }),
    outputEx({
      slug: 'output-coercion-traps',
      code: code`
        console.log(Number(''));
        console.log(Number('abc'));
        console.log(Boolean('false'));
        console.log(Number.parseInt('42px', 10));
      `,
      skills: ['request-validation'],
      hints: ['Each line is a famous coercion footgun.'],
      explanation:
        "Four traps in four lines: `Number('')` is `0` (not NaN — empty means zero to the spec), `Number('abc')` is `NaN`, `Boolean('false')` is `true` (non-empty string), and `parseInt` happily reads the leading digits of `'42px'` and discards the rest. Every explicit coercion helper exists to fence off one of these.",
    }),
    fnEx({
      slug: 'coerce-number',
      title: 'String → number, honestly',
      prompt:
        "Export `coerceNumber(value)` → the number, or `null` for anything that is not a clean numeric string: non-strings, `''`, whitespace-only, `'abc'`. (`Number.isFinite` after a trim-empty guard.)",
      fn: 'coerceNumber',
      cases: [
        { args: ['42'], expect: 42 },
        { args: ['3.5'], expect: 3.5 },
        { args: ['-2'], expect: -2 },
        { args: [''], expect: null },
        { args: ['abc'], expect: null },
        { args: ['  7 '], expect: 7 },
      ],
      difficulty: 2,
      skills: ['request-validation'],
      starter: 'export function coerceNumber(value) {\n  // your code here\n}\n',
      solution: code`
        export function coerceNumber(value) {
          if (typeof value !== 'string' || value.trim() === '') return null;
          const n = Number(value);
          return Number.isFinite(n) ? n : null;
        }
      `,
      hints: ["Guard the empty/whitespace string BEFORE calling Number — Number('') is 0.", 'Number.isFinite rejects NaN and Infinity in one check.'],
      explanation:
        "The guard order is the lesson: `Number('')` returning `0` is the trap, so emptiness is rejected before `Number` runs. `Number.isFinite` (unlike global `isFinite`) does not coerce, so it cleanly rejects `NaN` without re-introducing the problem. `'  7 '` works because `Number` itself trims — the guard only needs to catch the all-whitespace case.",
    }),
    fnEx({
      slug: 'coerce-boolean',
      title: 'String → boolean, honestly',
      prompt:
        "Export `coerceBoolean(value)`: case-insensitively `'true'`/`'1'` → `true`, `'false'`/`'0'` → `false`, anything else (including non-strings) → `null`.",
      fn: 'coerceBoolean',
      cases: [
        { args: ['true'], expect: true },
        { args: ['FALSE'], expect: false },
        { args: ['1'], expect: true },
        { args: ['0'], expect: false },
        { args: ['yes'], expect: null },
        { args: [''], expect: null },
      ],
      difficulty: 2,
      skills: ['request-validation'],
      starter: 'export function coerceBoolean(value) {\n  // your code here\n}\n',
      solution: code`
        export function coerceBoolean(value) {
          if (typeof value !== 'string') return null;
          const v = value.toLowerCase();
          if (v === 'true' || v === '1') return true;
          if (v === 'false' || v === '0') return false;
          return null;
        }
      `,
      hints: ['Allowlist the four spellings; everything else is null, not a guess.'],
      explanation:
        "An allowlist of spellings is the only honest string-to-boolean conversion — `Boolean()` answers a different question entirely. Returning `null` for `'yes'` instead of guessing pushes the decision to the caller, which can then 400 the request with a message naming the accepted values. Accepting `'1'`/`'0'` costs nothing and matches what HTML forms and some clients send.",
    }),
    fnEx({
      slug: 'coerce-value',
      title: 'Coerce by declared type',
      prompt:
        "Export `coerceValue(value, type)` dispatching on `type`: `'string'` returns the value unchanged (if it is a string), `'number'` and `'boolean'` apply the previous exercises' rules. Failures and unknown types → `null`.",
      fn: 'coerceValue',
      cases: [
        { args: ['42', 'number'], expect: 42 },
        { args: ['true', 'boolean'], expect: true },
        { args: ['hello', 'string'], expect: 'hello' },
        { args: ['abc', 'number'], expect: null },
        { args: ['x', 'date'], expect: null },
        { args: [7, 'string'], expect: null },
      ],
      difficulty: 2,
      skills: ['request-validation', 'crud-validation'],
      starter: 'export function coerceValue(value, type) {\n  // your code here\n}\n',
      solution: code`
        function coerceNumber(value) {
          if (typeof value !== 'string' || value.trim() === '') return null;
          const n = Number(value);
          return Number.isFinite(n) ? n : null;
        }
        function coerceBoolean(value) {
          if (typeof value !== 'string') return null;
          const v = value.toLowerCase();
          if (v === 'true' || v === '1') return true;
          if (v === 'false' || v === '0') return false;
          return null;
        }
        export function coerceValue(value, type) {
          if (type === 'string') return typeof value === 'string' ? value : null;
          if (type === 'number') return coerceNumber(value);
          if (type === 'boolean') return coerceBoolean(value);
          return null;
        }
      `,
      hints: ['Three branches delegating to the helpers; unknown types fail closed with null.'],
      explanation:
        'The dispatcher is what lets coercion be DRIVEN BY A SPEC (`{ page: \'number\' }`) instead of scattered through handler code — the next exercise does exactly that. Unknown types returning `null` rather than passing the value through is failing closed: a typo in a spec surfaces as a visible validation failure, not as an unvalidated string sneaking deeper into the system.',
    }),
    fnEx({
      slug: 'coerce-query',
      title: 'Coerce a whole query by spec',
      prompt: code`
        Export \`coerceQuery(query, spec)\` where \`query\` holds raw strings and \`spec\` maps param names to types (\`'string' | 'number' | 'boolean'\`).
        - Params absent from the query are skipped (not errors).
        - Each present param coerces by its declared type; failures collect \`{ param, code: 'invalid' }\` in spec order.
        - Return \`{ ok: true, values }\` (coerced values only) or \`{ ok: false, errors }\`.
      `,
      fn: 'coerceQuery',
      cases: [
        {
          args: [{ page: '2', active: 'true' }, { page: 'number', active: 'boolean', q: 'string' }],
          expect: { ok: true, values: { page: 2, active: true } },
        },
        {
          args: [{ page: 'abc' }, { page: 'number' }],
          expect: { ok: false, errors: [{ param: 'page', code: 'invalid' }] },
        },
        {
          args: [{}, { page: 'number' }],
          expect: { ok: true, values: {} },
        },
        {
          args: [{ page: 'x', active: 'maybe' }, { page: 'number', active: 'boolean' }],
          expect: { ok: false, errors: [{ param: 'page', code: 'invalid' }, { param: 'active', code: 'invalid' }] },
        },
      ],
      difficulty: 2,
      skills: ['request-validation', 'crud-validation'],
      starter: 'export function coerceQuery(query, spec) {\n  // your code here\n}\n',
      solution: code`
        function coerceNumber(value) {
          if (typeof value !== 'string' || value.trim() === '') return null;
          const n = Number(value);
          return Number.isFinite(n) ? n : null;
        }
        function coerceBoolean(value) {
          if (typeof value !== 'string') return null;
          const v = value.toLowerCase();
          if (v === 'true' || v === '1') return true;
          if (v === 'false' || v === '0') return false;
          return null;
        }
        function coerceValue(value, type) {
          if (type === 'string') return typeof value === 'string' ? value : null;
          if (type === 'number') return coerceNumber(value);
          if (type === 'boolean') return coerceBoolean(value);
          return null;
        }
        export function coerceQuery(query, spec) {
          const values = {};
          const errors = [];
          for (const [param, type] of Object.entries(spec)) {
            const raw = query[param];
            if (raw === undefined) continue;
            const coerced = coerceValue(raw, type);
            if (coerced === null) errors.push({ param, code: 'invalid' });
            else values[param] = coerced;
          }
          return errors.length > 0 ? { ok: false, errors } : { ok: true, values };
        }
      `,
      hints: [
        'Iterate the SPEC (it defines the contract), look each param up in the query.',
        'Absent is fine; present-but-uncoercible is an error.',
        'Collect every error before deciding ok.',
      ],
      explanation:
        'A spec-driven loop, collected errors, all-or-nothing result — applied one layer earlier in the pipeline. After `coerceQuery` succeeds, handler code works exclusively with typed values; after it fails, the client gets every bad parameter named at once. Skipping absent params keeps coercion orthogonal to requiredness, which stays the validator’s job.',
    }),
    fnEx({
      slug: 'keys-to-camel',
      title: 'Rename all keys',
      prompt:
        "Export `keysToCamel(obj)` returning a new object with every top-level key converted from snake_case to camelCase (values untouched). `{ created_at: 'x', id: 1 }` → `{ createdAt: 'x', id: 1 }`.",
      fn: 'keysToCamel',
      cases: [
        { args: [{ created_at: 'x', id: 1 }], expect: { createdAt: 'x', id: 1 } },
        { args: [{ is_admin: true, display_name: 'Ada' }], expect: { isAdmin: true, displayName: 'Ada' } },
        { args: [{}], expect: {} },
      ],
      difficulty: 2,
      skills: ['request-validation', 'data-transformation'],
      starter: 'export function keysToCamel(obj) {\n  // your code here\n}\n',
      solution: code`
        function snakeToCamel(str) {
          return str.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
        }
        export function keysToCamel(obj) {
          return Object.fromEntries(Object.entries(obj).map(([key, value]) => [snakeToCamel(key), value]));
        }
      `,
      hints: ['Object.entries → map the key through the converter → Object.fromEntries.'],
      explanation:
        'entries → transform → fromEntries is the standard object-rewriting pipeline: it builds a NEW object (the input survives untouched) and expresses "same values, renamed keys" in one readable line. Note it is shallow by design — nested objects are usually mapped by their own DTO functions rather than blind recursion, because depth is where accidental exposure hides.',
    }),
    fnEx({
      slug: 'map-to-dto',
      title: 'Model → DTO (allowlist out)',
      prompt: code`
        Export \`mapToDTO(model, fieldMap)\` where \`fieldMap\` maps model keys to DTO keys, e.g. \`{ id: 'id', email: 'email', created_at: 'createdAt' }\`. Only mapped fields appear in the output (an unmapped \`password_hash\` can never leak); mapped fields missing from the model are skipped.
      `,
      fn: 'mapToDTO',
      cases: [
        {
          args: [
            { id: 1, email: 'a@b.c', password_hash: 'x9f', created_at: '2024-01-01' },
            { id: 'id', email: 'email', created_at: 'createdAt' },
          ],
          expect: { id: 1, email: 'a@b.c', createdAt: '2024-01-01' },
        },
        {
          args: [{ id: 1 }, { id: 'id', email: 'email' }],
          expect: { id: 1 },
        },
        {
          args: [{ secret: 'x' }, {}],
          expect: {},
        },
      ],
      difficulty: 2,
      skills: ['request-validation', 'crud-validation', 'data-transformation'],
      starter: 'export function mapToDTO(model, fieldMap) {\n  // your code here\n}\n',
      solution: code`
        export function mapToDTO(model, fieldMap) {
          const dto = {};
          for (const [modelKey, dtoKey] of Object.entries(fieldMap)) {
            if (model[modelKey] !== undefined) dto[dtoKey] = model[modelKey];
          }
          return dto;
        }
      `,
      hints: ['Loop the MAP, not the model — that is what makes it an allowlist.'],
      explanation:
        'Driving the loop from the field map inverts the failure mode: when someone adds `password_hash` to the model next quarter, the DTO does not change — leaking would require someone to explicitly map the field. Compare with `{ ...model }`, where every new model field leaks by default. Allowlists make the safe thing the lazy thing, which is the only kind of safety that survives staff turnover.',
    }),
    fnEx({
      slug: 'from-dto',
      title: 'DTO → model (reject unknowns in)',
      prompt: code`
        Export \`fromDTO(dto, fieldMap)\` — the inbound direction, same \`fieldMap\` orientation (\`{ modelKey: dtoKey }\`). Every key on the dto must correspond to a mapped dto key; unknown keys collect \`{ field, code: 'unknown' }\` in dto key order. Return \`{ ok: true, model }\` or \`{ ok: false, errors }\`.
      `,
      fn: 'fromDTO',
      cases: [
        {
          args: [{ email: 'a@b.c', displayName: 'Ada' }, { email: 'email', display_name: 'displayName' }],
          expect: { ok: true, model: { email: 'a@b.c', display_name: 'Ada' } },
        },
        {
          args: [{ email: 'a@b.c', isAdmin: true }, { email: 'email', display_name: 'displayName' }],
          expect: { ok: false, errors: [{ field: 'isAdmin', code: 'unknown' }] },
        },
        {
          args: [{}, { email: 'email' }],
          expect: { ok: true, model: {} },
        },
      ],
      difficulty: 2,
      skills: ['request-validation', 'crud-validation'],
      reviewOf: 'api-design/validation-contracts/coercion-dto/patch-resource',
      starter: 'export function fromDTO(dto, fieldMap) {\n  // your code here\n}\n',
      solution: code`
        export function fromDTO(dto, fieldMap) {
          const reverse = {};
          for (const [modelKey, dtoKey] of Object.entries(fieldMap)) reverse[dtoKey] = modelKey;
          const errors = [];
          const model = {};
          for (const [key, value] of Object.entries(dto)) {
            if (reverse[key] === undefined) errors.push({ field: key, code: 'unknown' });
            else model[reverse[key]] = value;
          }
          return errors.length > 0 ? { ok: false, errors } : { ok: true, model };
        }
      `,
      hints: [
        'Build the reverse lookup (dtoKey → modelKey) once, then walk the dto.',
        'An unmapped incoming key is an ERROR, not something to silently drop — tell the client.',
      ],
      explanation:
        'This is the mass-assignment defense: a client sending `"isAdmin": true` gets a named 400 instead of a privilege escalation, because only mapped keys can reach the model at all. Rejecting (rather than silently dropping) unknown keys is the kinder contract too — it catches client typos like `dispalyName` that silent dropping would turn into "my updates mysteriously don’t save".',
    }),
    fnEx({
      slug: 'patch-resource',
      title: 'Challenge: a safe PATCH',
      prompt: code`
        Export \`patchResource(model, patch, allowed)\` implementing a guarded partial update. \`allowed\` maps PATCHABLE dto field names to \`{ model, type }\` — e.g. \`{ displayName: { model: 'display_name', type: 'string' } }\`. For each key of \`patch\` in order:
        - not in \`allowed\` → \`{ field, code: 'unknown' }\`
        - value fails the type (use honest typeOf semantics: null/array are not 'object' etc.) → \`{ field, code: 'type' }\`

        Any errors → \`{ ok: false, errors }\` and NO update. Otherwise → \`{ ok: true, model }\` with a NEW model object: original fields plus the renamed updates.
      `,
      fn: 'patchResource',
      cases: [
        {
          args: [
            { id: 1, display_name: 'Ada', age: 36, password_hash: 'x' },
            { displayName: 'Grace' },
            { displayName: { model: 'display_name', type: 'string' }, age: { model: 'age', type: 'number' } },
          ],
          expect: { ok: true, model: { id: 1, display_name: 'Grace', age: 36, password_hash: 'x' } },
        },
        {
          args: [
            { id: 1, display_name: 'Ada' },
            { isAdmin: true },
            { displayName: { model: 'display_name', type: 'string' } },
          ],
          expect: { ok: false, errors: [{ field: 'isAdmin', code: 'unknown' }] },
        },
        {
          args: [
            { id: 1, age: 36 },
            { age: '37' },
            { age: { model: 'age', type: 'number' } },
          ],
          expect: { ok: false, errors: [{ field: 'age', code: 'type' }] },
        },
        {
          args: [
            { id: 1, display_name: 'Ada', age: 36 },
            { displayName: 'G', age: 40 },
            { displayName: { model: 'display_name', type: 'string' }, age: { model: 'age', type: 'number' } },
          ],
          expect: { ok: true, model: { id: 1, display_name: 'G', age: 40 } },
        },
        {
          args: [
            { id: 1, age: 36 },
            { age: 'x', nope: 1 },
            { age: { model: 'age', type: 'number' } },
          ],
          expect: { ok: false, errors: [{ field: 'age', code: 'type' }, { field: 'nope', code: 'unknown' }] },
        },
      ],
      difficulty: 3,
      skills: ['request-validation', 'crud-validation', 'immutability'],
      starter: 'export function patchResource(model, patch, allowed) {\n  // your code here\n}\n',
      solution: code`
        function typeOf(value) {
          if (value === null) return 'null';
          if (Array.isArray(value)) return 'array';
          return typeof value;
        }
        export function patchResource(model, patch, allowed) {
          const errors = [];
          const updates = {};
          for (const [field, value] of Object.entries(patch)) {
            const rule = allowed[field];
            if (rule === undefined) {
              errors.push({ field, code: 'unknown' });
              continue;
            }
            if (typeOf(value) !== rule.type) {
              errors.push({ field, code: 'type' });
              continue;
            }
            updates[rule.model] = value;
          }
          if (errors.length > 0) return { ok: false, errors };
          return { ok: true, model: { ...model, ...updates } };
        }
      `,
      hints: [
        'Walk the PATCH keys (clients choose what to send); look each up in allowed.',
        'Collect updates into a separate object; only merge after you know there are zero errors.',
        '{ ...model, ...updates } builds the new model without touching the original.',
      ],
      explanation:
        'All-or-nothing is the key property: updates accumulate in a staging object and merge only after validation finishes clean, so a patch that is half-valid changes nothing — no torn writes, no "it saved two of my three fields". The allowlist + rename in one table means `password_hash` and `is_admin` are not merely hidden but UNADDRESSABLE from the outside, and the immutable merge keeps the original model safe for whoever else holds a reference to it.',
    }),
  ]
);

export default module_('validation-contracts', 'Validation & Data Contracts', [
  schemaValidationLesson,
  coercionDtoLesson,
]);
