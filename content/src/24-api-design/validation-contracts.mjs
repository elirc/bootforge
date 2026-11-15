import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: schema-validation ----------

const schemaValidationLesson = lesson(
  'schema-validation',
  'A Tiny Schema Validator',
  `
## Validation is a data structure, not an if-cascade

Hand-written validation rots: fifteen \`if\` statements, each formatting its own error string, each stopping at the first problem. Production APIs validate **declaratively** — a schema describes the contract, one engine enforces it:

\`\`\`js
const SIGNUP = {
  email: { required: true, type: 'string', min: 3 },
  age:   { type: 'integer', min: 13 },
  role:  { type: 'string', enum: ['admin', 'member'] },
};
validateBody({ age: 'x' }, SIGNUP)
// { valid: false, errors: [
//     { field: 'email', code: 'required' },
//     { field: 'age',   code: 'type' } ] }
\`\`\`

Walk through what the engine did: it visited each schema field in order; \`email\` was absent and required → one error; \`age\` was present but the wrong type → another error; \`role\` was absent but optional → no error. Two design decisions matter more than any individual check:

1. **Collect every error, then report.** A client that fixes one field per round trip hates you. Build an array; return it whole.
2. **Errors are data**: \`{ field, code }\`, machine-readable, so a form can highlight each field. Prose messages can be layered on top; codes come first.

The check *order* within one field also matters: if the type is wrong, stop checking that field — \`min: 13\` compared against the string \`'x'\` is meaningless. Type gates the rest.

One subtlety JavaScript forces on you: \`typeof null === 'object'\` and \`typeof [] === 'object'\`. A real validator needs its own type function that distinguishes \`null\`, \`array\`, and \`object\`.

### Common mistakes

- Throwing on the first invalid field — you get fix-one-resubmit loops.
- Validating \`min\` before \`type\` — \`'x' < 13\` is \`false\`, silently passing nonsense.
- Using raw \`typeof\`, which calls both \`null\` and arrays "object".
`,
  [
    quiz({
      slug: 'quiz-error-arrays',
      prompt: 'Why do validation endpoints return an ARRAY of field-level errors instead of the first failure as a message string?',
      options: [
        'Arrays compress better over the wire',
        'So the client can fix everything in one round trip and highlight each offending form field by name',
        'Because the HTTP specification requires error bodies to list their problems in an array, one entry per field',
        'Strings cannot be serialized to JSON',
      ],
      answer: 1,
      skills: ['request-validation'],
      explanation:
        "One error per round trip means a six-field form takes six submissions to fix. A complete array of `{ field, code }` lets the client mark every broken field at once, and the machine-readable `field` key is what connects each error to its input element. The string message, if any, is for logs — the structure is for software.",
    }),
    quiz({
      slug: 'quiz-type-gate',
      prompt: "A rule is `{ type: 'number', min: 13 }` and the value is the string `'x'`. What should the validator report?",
      options: [
        "Both a 'type' and a 'min' error",
        "Only 'type' — when the type is wrong, range checks on that value are meaningless, so type gates the rest",
        "Only 'min' — it is the more specific check, so it replaces the more general type error for the same field",
        "Nothing — 'x' < 13 is false, so min passes",
      ],
      answer: 1,
      skills: ['request-validation'],
      explanation:
        "Comparing a string against a numeric minimum produces nonsense either way (`'x' < 13` is false via NaN; `'5' < 13` would be true via coercion) — none of it is information. Reporting just the type error tells the client the one thing that must change first; once the type is right, min/max run meaningfully on the next request.",
    }),
    outputEx({
      slug: 'output-typeof-traps',
      code: code`
        console.log(typeof null);
        console.log(typeof [1, 2]);
        console.log(Array.isArray([1, 2]));
        console.log(Number.isInteger(5));
        console.log(Number.isInteger(5.5));
      `,
      skills: ['request-validation'],
      hints: ['typeof has two famous lies in this list.'],
      explanation:
        "`typeof null` is `'object'` (a bug standardized since 1995) and arrays are also `'object'` — so a validator that trusts raw `typeof` will accept `null` where an object is required and an array where an object is expected. `Array.isArray` and an explicit null check fix both; `Number.isInteger` cleanly separates `5` from `5.5`.",
    }),
    fnEx({
      slug: 'type-of',
      title: 'An honest typeof',
      prompt:
        "Export `typeOf(value)` returning `'null'`, `'array'`, `'string'`, `'number'`, `'boolean'`, or `'object'` — fixing typeof's lies about null and arrays.",
      fn: 'typeOf',
      cases: [
        { args: [null], expect: 'null' },
        { args: [[1, 2]], expect: 'array' },
        { args: [{ a: 1 }], expect: 'object' },
        { args: ['x'], expect: 'string' },
        { args: [4], expect: 'number' },
        { args: [true], expect: 'boolean' },
      ],
      difficulty: 2,
      skills: ['request-validation'],
      starter: 'export function typeOf(value) {\n  // your code here\n}\n',
      solution: code`
        export function typeOf(value) {
          if (value === null) return 'null';
          if (Array.isArray(value)) return 'array';
          return typeof value;
        }
      `,
      hints: ["typeof says 'object' for both null and arrays. Handle those two before trusting typeof.", 'Check null and Array.isArray BEFORE falling back to typeof.'],
      explanation:
        "Two guards before the fallback: `null` first (since `typeof null` lies), arrays second (since they are objects to `typeof`), then the built-in operator handles the honest cases. Every schema validator ships some version of this function — the JSON type system and JavaScript's do not quite line up, and this is the adapter.",
    }),
    fnEx({
      slug: 'check-required',
      title: 'Required fields',
      prompt:
        "Export `checkRequired(body, requiredFields)` returning `[{ field, code: 'required' }]` for every listed field that is `undefined` or `null` on the body — in the order of `requiredFields`. Present-but-empty values (like `''`) are NOT missing.",
      fn: 'checkRequired',
      cases: [
        { args: [{ name: 'a' }, ['name', 'email']], expect: [{ field: 'email', code: 'required' }] },
        { args: [{}, ['a', 'b']], expect: [{ field: 'a', code: 'required' }, { field: 'b', code: 'required' }] },
        { args: [{ a: null }, ['a']], expect: [{ field: 'a', code: 'required' }] },
        { args: [{ a: '' }, ['a']], expect: [] },
        { args: [{ a: 0 }, ['a']], expect: [] },
      ],
      difficulty: 2,
      skills: ['request-validation', 'crud-validation'],
      starter: 'export function checkRequired(body, requiredFields) {\n  // your code here\n}\n',
      solution: code`
        export function checkRequired(body, requiredFields) {
          const errors = [];
          for (const field of requiredFields) {
            if (body[field] === undefined || body[field] === null) {
              errors.push({ field, code: 'required' });
            }
          }
          return errors;
        }
      `,
      hints: ['Loop the required list, not the body — order and completeness both come from the list.', "Missing means undefined OR null; '' and 0 are real values."],
      explanation:
        "Defining 'missing' precisely is the whole exercise: `undefined` (absent key) and `null` (explicitly cleared) both fail the requirement, while `''` and `0` are legitimate present values — rejecting them belongs to min-length or range rules with their own error codes, not to 'required'. Conflating the two is how APIs end up unable to accept a quantity of zero.",
    }),
    fnEx({
      slug: 'check-type',
      title: 'One type check',
      prompt:
        "Export `checkType(value, expected)` → boolean. `expected` is `'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object'`; `'integer'` uses `Number.isInteger`, `'object'` means a non-null, non-array object.",
      fn: 'checkType',
      cases: [
        { args: [5, 'number'], expect: true },
        { args: [5, 'integer'], expect: true },
        { args: [5.5, 'integer'], expect: false },
        { args: ['5', 'number'], expect: false },
        { args: [null, 'object'], expect: false },
        { args: [[1], 'array'], expect: true },
        { args: [[1], 'object'], expect: false },
        { args: [{ a: 1 }, 'object'], expect: true },
      ],
      difficulty: 2,
      skills: ['request-validation', 'crud-validation'],
      starter: 'export function checkType(value, expected) {\n  // your code here\n}\n',
      solution: code`
        export function checkType(value, expected) {
          if (expected === 'integer') return Number.isInteger(value);
          if (value === null) return false;
          if (Array.isArray(value)) return expected === 'array';
          return typeof value === expected;
        }
      `,
      hints: ["'integer' is special-cased with Number.isInteger.", "null matches nothing; arrays match only 'array'."],
      explanation:
        "The ordering of guards does the work: integer first (it is a refinement of number, not a typeof result), then the two typeof liars (null, arrays) are eliminated, and the final `typeof` comparison is safe for everything left. `'5'` failing `'number'` is deliberate — coercion is a separate, opt-in step covered in the next lesson, never something a type CHECK does silently.",
    }),
    fnEx({
      slug: 'validate-field',
      title: 'Validate one field against a rule',
      prompt: code`
        Export \`validateField(field, value, rule)\` returning an array of \`{ field, code }\` errors. \`rule\` may contain \`type\`, \`min\`, \`max\`, \`enum\`. Semantics:
        - Wrong \`type\` (same rules as \`checkType\`) → return ONLY \`[{ field, code: 'type' }]\` — type gates everything else.
        - For numbers, \`min\`/\`max\` bound the value; for strings they bound the LENGTH. Violations push \`'min'\` / \`'max'\`.
        - \`enum\`: value must be strictly included → else push \`'enum'\`.
        - Collect all non-type errors in order min, max, enum. Valid → \`[]\`.
      `,
      fn: 'validateField',
      cases: [
        { args: ['age', 'x', { type: 'number' }], expect: [{ field: 'age', code: 'type' }] },
        { args: ['age', 16, { type: 'number', min: 18 }], expect: [{ field: 'age', code: 'min' }] },
        { args: ['name', 'ab', { type: 'string', min: 3, max: 10 }], expect: [{ field: 'name', code: 'min' }] },
        { args: ['role', 'root', { type: 'string', enum: ['admin', 'member'] }], expect: [{ field: 'role', code: 'enum' }] },
        { args: ['age', 30, { type: 'number', min: 18, max: 120 }], expect: [] },
        { args: ['n', 200, { type: 'number', max: 100, enum: [1, 2] }], expect: [{ field: 'n', code: 'max' }, { field: 'n', code: 'enum' }] },
      ],
      difficulty: 2,
      skills: ['request-validation', 'crud-validation'],
      starter: 'export function validateField(field, value, rule) {\n  // your code here\n}\n',
      solution: code`
        function checkType(value, expected) {
          if (expected === 'integer') return Number.isInteger(value);
          if (value === null) return false;
          if (Array.isArray(value)) return expected === 'array';
          return typeof value === expected;
        }
        export function validateField(field, value, rule) {
          if (rule.type !== undefined && !checkType(value, rule.type)) {
            return [{ field, code: 'type' }];
          }
          const errors = [];
          const size = typeof value === 'string' ? value.length : value;
          if (typeof value === 'number' || typeof value === 'string') {
            if (rule.min !== undefined && size < rule.min) errors.push({ field, code: 'min' });
            if (rule.max !== undefined && size > rule.max) errors.push({ field, code: 'max' });
          }
          if (rule.enum !== undefined && !rule.enum.includes(value)) errors.push({ field, code: 'enum' });
          return errors;
        }
      `,
      hints: [
        'The type check returns early with exactly one error.',
        'min/max measure the value for numbers and the LENGTH for strings — compute the measured quantity once.',
        'enum is includes() — strict comparison for free.',
      ],
      explanation:
        'The early return on a type failure encodes the gating rule: every later check assumes a well-typed value, so running them against a mistyped one would produce noise, not information. Treating string min/max as length bounds matches every schema language (JSON Schema’s minLength, SQL’s VARCHAR(n)) — one rule object describes both shapes because the measured quantity differs by type, not the rule.',
    }),
    fnEx({
      slug: 'validate-body',
      title: 'The validation engine',
      prompt: code`
        Export \`validateBody(body, schema)\` where \`schema\` maps field names to rules (\`required\`, \`type\`, \`min\`, \`max\`, \`enum\`). For each schema field in order:
        - Absent (\`undefined\`/\`null\`): push \`{ field, code: 'required' }\` if required, else skip silently.
        - Present: apply the \`validateField\` semantics from the previous exercise.

        Return \`{ valid, errors }\`. Fields on the body that the schema does not mention are ignored.
      `,
      fn: 'validateBody',
      cases: [
        {
          args: [{ email: 'a@b.c', age: 20 }, { email: { required: true, type: 'string', min: 3 }, age: { type: 'integer', min: 13 }, role: { type: 'string', enum: ['admin', 'member'] } }],
          expect: { valid: true, errors: [] },
        },
        {
          args: [{ age: '20' }, { email: { required: true, type: 'string', min: 3 }, age: { type: 'integer', min: 13 }, role: { type: 'string', enum: ['admin', 'member'] } }],
          expect: { valid: false, errors: [{ field: 'email', code: 'required' }, { field: 'age', code: 'type' }] },
        },
        {
          args: [{ email: 'ab', age: 12, role: 'root' }, { email: { required: true, type: 'string', min: 3 }, age: { type: 'integer', min: 13 }, role: { type: 'string', enum: ['admin', 'member'] } }],
          expect: { valid: false, errors: [{ field: 'email', code: 'min' }, { field: 'age', code: 'min' }, { field: 'role', code: 'enum' }] },
        },
        {
          args: [{ email: 'a@b.c', extra: 'ignored' }, { email: { required: true, type: 'string', min: 3 }, age: { type: 'integer', min: 13 } }],
          expect: { valid: true, errors: [] },
        },
      ],
      difficulty: 2,
      skills: ['request-validation', 'crud-validation'],
      starter: 'export function validateBody(body, schema) {\n  // your code here\n}\n',
      solution: code`
        function checkType(value, expected) {
          if (expected === 'integer') return Number.isInteger(value);
          if (value === null) return false;
          if (Array.isArray(value)) return expected === 'array';
          return typeof value === expected;
        }
        function validateField(field, value, rule) {
          if (rule.type !== undefined && !checkType(value, rule.type)) {
            return [{ field, code: 'type' }];
          }
          const errors = [];
          const size = typeof value === 'string' ? value.length : value;
          if (typeof value === 'number' || typeof value === 'string') {
            if (rule.min !== undefined && size < rule.min) errors.push({ field, code: 'min' });
            if (rule.max !== undefined && size > rule.max) errors.push({ field, code: 'max' });
          }
          if (rule.enum !== undefined && !rule.enum.includes(value)) errors.push({ field, code: 'enum' });
          return errors;
        }
        export function validateBody(body, schema) {
          const errors = [];
          for (const [field, rule] of Object.entries(schema)) {
            const value = body[field];
            if (value === undefined || value === null) {
              if (rule.required) errors.push({ field, code: 'required' });
              continue;
            }
            errors.push(...validateField(field, value, rule));
          }
          return { valid: errors.length === 0, errors };
        }
      `,
      hints: [
        'Drive the loop from Object.entries(schema) — the schema, not the body, defines the contract.',
        'Absence splits two ways: required → error, optional → continue.',
        'Spread the per-field errors into one flat array; valid is just errors.length === 0.',
      ],
      explanation:
        'Driving iteration from the schema is what makes this an engine instead of an if-cascade: adding a field to the contract is a one-line schema edit, with no new code path to forget. The absent/present fork comes first because every other rule presumes a value exists — `required` is the only rule that fires on absence. Collected errors across ALL fields arrive in schema order, giving clients a deterministic, complete fix list.',
    }),
    fnEx({
      slug: 'validate-list',
      title: 'Validate an array field, item by item',
      prompt: code`
        A product body carries \`tags: ['sale', 'new']\`. Export \`validateList(field, value, rule)\` returning an array of \`{ field, code }\` errors. \`rule\` may contain \`minItems\`, \`maxItems\` and \`items\` (an item rule with \`type\`, \`min\`, \`max\`, \`enum\` — the \`validateField\` semantics: a type failure is the only error for that item; min/max bound numbers by value and strings by length; then enum).
        - \`value\` not an array → ONLY \`[{ field, code: 'type' }]\`.
        - Too few / too many items → \`{ field, code: 'minItems' }\` / \`{ field, code: 'maxItems' }\`.
        - Then validate each item against \`rule.items\`, reporting INDEXED paths: \`{ field: 'tags[1]', code: 'enum' }\`.
        - Order: count errors first, then item errors in index order. Valid → \`[]\`.
      `,
      fn: 'validateList',
      cases: [
        { args: ['tags', ['sale', 'new'], { maxItems: 5, items: { type: 'string', enum: ['sale', 'new', 'eco'] } }], expect: [] },
        { args: ['tags', 'sale', { items: { type: 'string' } }], expect: [{ field: 'tags', code: 'type' }] },
        { args: ['tags', ['sale', 'cheap'], { items: { type: 'string', enum: ['sale', 'new'] } }], expect: [{ field: 'tags[1]', code: 'enum' }] },
        { args: ['scores', [5, 'x', 200], { items: { type: 'number', min: 0, max: 100 } }], expect: [{ field: 'scores[1]', code: 'type' }, { field: 'scores[2]', code: 'max' }] },
        { args: ['tags', [], { minItems: 1, items: { type: 'string' } }], expect: [{ field: 'tags', code: 'minItems' }] },
        { args: ['tags', ['a', 'bb', 'ccc'], { maxItems: 2, items: { type: 'string', min: 2 } }], expect: [{ field: 'tags', code: 'maxItems' }, { field: 'tags[0]', code: 'min' }] },
        { args: ['ids', [1, null], { items: { type: 'number' } }], expect: [{ field: 'ids[1]', code: 'type' }] },
      ],
      difficulty: 2,
      skills: ['request-validation', 'crud-validation'],
      reviewOf: 'api-design/validation-contracts/schema-validation/validate-nested',
      starter: 'export function validateList(field, value, rule) {\n  // your code here\n}\n',
      solution: code`
        function checkType(value, expected) {
          if (expected === 'integer') return Number.isInteger(value);
          if (value === null) return false;
          if (Array.isArray(value)) return expected === 'array';
          return typeof value === expected;
        }
        function validateField(field, value, rule) {
          if (rule.type !== undefined && !checkType(value, rule.type)) return [{ field, code: 'type' }];
          const errors = [];
          const size = typeof value === 'string' ? value.length : value;
          if (typeof value === 'number' || typeof value === 'string') {
            if (rule.min !== undefined && size < rule.min) errors.push({ field, code: 'min' });
            if (rule.max !== undefined && size > rule.max) errors.push({ field, code: 'max' });
          }
          if (rule.enum !== undefined && !rule.enum.includes(value)) errors.push({ field, code: 'enum' });
          return errors;
        }
        export function validateList(field, value, rule) {
          if (!Array.isArray(value)) return [{ field, code: 'type' }];
          const errors = [];
          if (rule.minItems !== undefined && value.length < rule.minItems) errors.push({ field, code: 'minItems' });
          if (rule.maxItems !== undefined && value.length > rule.maxItems) errors.push({ field, code: 'maxItems' });
          if (rule.items !== undefined) {
            value.forEach((item, i) => errors.push(...validateField(field + '[' + i + ']', item, rule.items)));
          }
          return errors;
        }
      `,
      hints: [
        'Gate on Array.isArray first — a string has a length too, so do not let it through.',
        'Copy the validateField logic into this file; call it once per item with the path field + "[" + i + "]".',
        'Push the count errors before looping over the items, then spread each item\'s errors in index order.',
      ],
      explanation:
        'Arrays need two kinds of checks: rules about the list itself (type, minItems, maxItems) and the same per-value rules applied to every element. Reusing `validateField` per item with a computed path like `tags[1]` lets a client highlight the exact bad entry, the same way dotted paths point into nested objects. The array gate comes first because a string also has `.length` and indexes, so it would otherwise pass for a list of characters.',
    }),
    fnEx({
      slug: 'validate-nested',
      title: 'Challenge: nested objects, dotted paths',
      prompt: code`
        Export \`validateDeep(body, schema)\` extending the engine: a rule may be \`{ type: 'object', fields: { ...nested schema } }\`. Rules:
        - A present object value with \`fields\` recurses; nested errors report DOTTED paths: \`{ field: 'customer.name', code: 'required' }\`.
        - A required-but-absent nested object reports just its own path (\`{ field: 'customer', code: 'required' }\`) — do not descend.
        - A value failing the object type check reports \`{ field: 'customer', code: 'type' }\` — do not descend.
        - Everything else behaves exactly like \`validateBody\`. Return \`{ valid, errors }\`.
      `,
      fn: 'validateDeep',
      cases: [
        {
          args: [
            { customer: { name: 'Ada' }, total: 10 },
            { customer: { required: true, type: 'object', fields: { name: { required: true, type: 'string' }, email: { type: 'string', min: 3 } } }, total: { required: true, type: 'number', min: 0 } },
          ],
          expect: { valid: true, errors: [] },
        },
        {
          args: [
            { total: -5 },
            { customer: { required: true, type: 'object', fields: { name: { required: true, type: 'string' } } }, total: { required: true, type: 'number', min: 0 } },
          ],
          expect: { valid: false, errors: [{ field: 'customer', code: 'required' }, { field: 'total', code: 'min' }] },
        },
        {
          args: [
            { customer: { email: 'ab' }, total: 1 },
            { customer: { required: true, type: 'object', fields: { name: { required: true, type: 'string' }, email: { type: 'string', min: 3 } } }, total: { required: true, type: 'number', min: 0 } },
          ],
          expect: { valid: false, errors: [{ field: 'customer.name', code: 'required' }, { field: 'customer.email', code: 'min' }] },
        },
        {
          args: [
            { customer: 'nope', total: 1 },
            { customer: { required: true, type: 'object', fields: { name: { required: true, type: 'string' } } }, total: { required: true, type: 'number', min: 0 } },
          ],
          expect: { valid: false, errors: [{ field: 'customer', code: 'type' }] },
        },
      ],
      difficulty: 3,
      skills: ['request-validation', 'crud-validation', 'recursion'],
      starter: 'export function validateDeep(body, schema) {\n  // your code here\n}\n',
      solution: code`
        function checkType(value, expected) {
          if (expected === 'integer') return Number.isInteger(value);
          if (value === null) return false;
          if (Array.isArray(value)) return expected === 'array';
          return typeof value === expected;
        }
        function walk(body, schema, prefix, errors) {
          for (const [name, rule] of Object.entries(schema)) {
            const path = prefix === '' ? name : prefix + '.' + name;
            const value = body[name];
            if (value === undefined || value === null) {
              if (rule.required) errors.push({ field: path, code: 'required' });
              continue;
            }
            if (rule.type !== undefined && !checkType(value, rule.type)) {
              errors.push({ field: path, code: 'type' });
              continue;
            }
            if (rule.fields !== undefined) {
              walk(value, rule.fields, path, errors);
              continue;
            }
            const size = typeof value === 'string' ? value.length : value;
            if (typeof value === 'number' || typeof value === 'string') {
              if (rule.min !== undefined && size < rule.min) errors.push({ field: path, code: 'min' });
              if (rule.max !== undefined && size > rule.max) errors.push({ field: path, code: 'max' });
            }
            if (rule.enum !== undefined && !rule.enum.includes(value)) errors.push({ field: path, code: 'enum' });
          }
        }
        export function validateDeep(body, schema) {
          const errors = [];
          walk(body, schema, '', errors);
          return { valid: errors.length === 0, errors };
        }
      `,
      hints: [
        'Write an inner walk(body, schema, prefix, errors) and recurse when a rule has `fields`.',
        "The dotted path is prefix + '.' + name — except at the top, where it is just name.",
        'Required-absent and wrong-type both stop descent: you cannot meaningfully validate the fields of a thing that is missing or not an object.',
      ],
      explanation:
        'Recursion falls out naturally once the path is threaded as a parameter: each level prepends its own name, so leaf errors carry their full address (`customer.email`) and a client can highlight a field nested three levels into a form. The two do-not-descend rules prevent error cascades — a missing `customer` is ONE problem, not one-plus-every-child, and reporting it that way keeps the error list proportional to what the user must actually fix.',
    }),
  ]
);

// ---------- Lesson: coercion-dto ----------

const coercionDtoLesson = lesson(
  'coercion-dto',
  'Coercion & DTO Mapping',
  `
## The boundary between strings and your model

Two conversions happen at the edge of every API, and both go wrong silently if left to JavaScript's defaults.

**Coercion.** Query strings and headers deliver only strings; your code wants numbers and booleans. JavaScript's built-in coercions are booby-trapped — \`Number('')\` is \`0\`, \`Boolean('false')\` is \`true\` — so APIs coerce *explicitly*, returning a sentinel for failure instead of a wrong value:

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

**DTO mapping.** The objects in your database (models) and the objects in your JSON (DTOs — data transfer objects) are different things. Models have \`password_hash\`, \`is_admin\`, snake_case names; DTOs have camelCase and only the fields clients may see. The mapping must be an **explicit allowlist** in both directions: outbound, unmapped model fields never leak; inbound, unmapped client fields are rejected — that inbound rule is the defense against *mass assignment*, where a client helpfully POSTs \`"isAdmin": true\` and a naive spread copies it onto the model.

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
        "`false` — JavaScript parses the string",
        "`true` — ANY non-empty string is truthy, including 'false'; you must compare against the literal spellings",
        '`null` — query values have no boolean form, so the truthiness check rejects the string and reports nothing at all',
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
      hints: ["Normalise the casing, then accept only the four listed spellings. Anything else is null, including non-strings.", 'Allowlist the four spellings; everything else is null, not a guess.'],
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
      hints: ["Dispatch on the type name and reuse the coercion helpers from the earlier exercises.", 'Three branches delegating to the helpers; unknown types fail closed with null.'],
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
        'This is the same engine shape as `validateBody` — spec-driven loop, collected errors, all-or-nothing result — applied one layer earlier in the pipeline. After `coerceQuery` succeeds, handler code works exclusively with typed values; after it fails, the client gets every bad parameter named at once. Skipping absent params keeps coercion orthogonal to requiredness, which stays the validator’s job.',
    }),
    ...variants(
      [
        {
          slug: 'snake-to-camel',
          fn: 'snakeToCamel',
          desc: "converts one snake_case identifier to camelCase: `'created_at'` → `'createdAt'`",
          cases: [
            { args: ['created_at'], expect: 'createdAt' },
            { args: ['is_admin_user'], expect: 'isAdminUser' },
            { args: ['name'], expect: 'name' },
          ],
          sol: "export function snakeToCamel(str) {\n  return str.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());\n}",
          nudge: "Each underscore and the letter after it become one uppercase letter.",
          hint: 'A regex replace with a function: match _x, emit X.',
          why: 'The replacer function receives each captured letter after an underscore and uppercases it — the underscore itself is consumed by the match and vanishes. Databases speak snake_case, JSON speaks camelCase; this one-liner (and its inverse) is why your API layer can let each side keep its own convention.',
        },
        {
          slug: 'camel-to-snake',
          fn: 'camelToSnake',
          desc: "converts one camelCase identifier to snake_case: `'createdAt'` → `'created_at'`",
          cases: [
            { args: ['createdAt'], expect: 'created_at' },
            { args: ['isAdminUser'], expect: 'is_admin_user' },
            { args: ['name'], expect: 'name' },
          ],
          sol: "export function camelToSnake(str) {\n  return str.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());\n}",
          nudge: "Every uppercase letter marks a word boundary.",
          hint: 'Replace each capital with underscore + its lowercase form.',
          why: "The inverse direction: every capital letter marks a word boundary, so it becomes an underscore plus its lowercase self. Together with snakeToCamel it forms a lossless round trip for conventional identifiers — the pair sits at the DTO boundary translating between your database's dialect and your JSON's.",
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export \`${p.fn}(str)\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          skills: ['request-validation'],
          starter: `export function ${p.fn}(str) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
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
      hints: ["Only the keys change, so convert each key and keep its value as it is.", 'Object.entries → map the key through the converter → Object.fromEntries.'],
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
      hints: ["Let fieldMap decide which fields appear; a model field not in it must never reach the output.", 'Loop the MAP, not the model — that is what makes it an allowlist.'],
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
