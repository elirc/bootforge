import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';
import { sqlTodoRepo, listMineHandler } from './capstone-alternates.mjs';

const tokenOf = (payload) => Buffer.from(JSON.stringify(payload)).toString('base64url');

// Fake res factory used throughout codeEx tests (as a JS source string).
const MK_RES =
  'const mkRes = () => ({ statusCode: 200, body: undefined, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; } });\n';

// ---------- Lesson: validation-pipeline ----------

const TODO_SPEC = {
  title: { required: true, type: 'string' },
  priority: { type: 'number', min: 0, max: 5 },
  status: { type: 'string', enum: ['todo', 'doing', 'done'] },
};

const validationLesson = lesson(
  'validation-pipeline',
  'Validation & Sanitization',
  `
## The 422 factory

Every request body is a stranger. A **validation pipeline** turns strangers into trusted values in two steps: **sanitize** (trim strings, coerce the number-ish), then **validate** against a declarative spec, collecting *every* problem into a field-keyed error object the client can render next to its form inputs.

The status follows the house rule ([House API Conventions](/lesson/crud-updates/patch-semantics/house-conventions)): a body that was read but breaks the spec is a **422** carrying every field error; **400** is only for a request that cannot be read at all (malformed JSON, a body that is not an object, a query value that does not parse).

### The spec format for this lesson

\`\`\`js
const spec = {
  title:    { required: true, type: 'string' },
  priority: { type: 'number', min: 0, max: 5 },
  status:   { type: 'string', enum: ['todo', 'doing', 'done'] },
};
\`\`\`

### Worked example: validating one field

\`\`\`js
function fieldErrors(value, rules) {
  if (value === undefined) {
    return rules.required ? ['required'] : [];   // absent + optional = fine
  }
  if (rules.type && typeof value !== rules.type) {
    return ['expected ' + rules.type];           // wrong type: stop here
  }
  const errors = [];
  if (rules.min !== undefined && value < rules.min) errors.push('must be >= ' + rules.min);
  if (rules.max !== undefined && value > rules.max) errors.push('must be <= ' + rules.max);
  if (rules.enum && !rules.enum.includes(value)) errors.push('must be one of: ' + rules.enum.join(', '));
  if (rules.pattern && !new RegExp(rules.pattern).test(value)) errors.push('invalid format');
  return errors;
}
\`\`\`

The ordering is a contract: absence is checked first (an absent optional field skips everything), a type mismatch short-circuits (no point range-checking a string against numeric bounds), and only then do the value rules each contribute an error. Every rule after the type check can fire together — a value can be both below min and outside the enum.

### Common mistakes

- Checking \`!value\` for absence — that also rejects \`0\`, \`''\`, and \`false\`. Absence is \`=== undefined\`.
- Returning on the first error. Collect them all; the client fixes the form in one pass.
- Validating before sanitizing — \`'  alice  '\` fails a pattern its trimmed self would pass.
`,
  [
    quiz({
      slug: 'quiz-absence',
      prompt: 'Why must "field is absent" be tested with `value === undefined` rather than `!value`?',
      options: [
        '`!value` is also true for 0, `""`, false, and null',
        '`=== undefined` is faster, because it skips the truthiness conversion',
        '`!value` throws on undefined',
        'JSON bodies never contain falsy values, so both checks behave the same',
      ],
      answer: 0,
      explanation:
        'A priority of 0, an empty-string note, an unchecked boolean — all are real values a form legitimately submits, and all are falsy. Conflating them with "not sent at all" makes `required` misfire and optional-field defaults clobber real input. Absence is exactly `undefined`, nothing else.',
    }),
    quiz({
      slug: 'quiz-field-keyed',
      prompt: 'Why return errors keyed by field (`{ title: ["required"], priority: ["must be <= 5"] }`) instead of a flat list of strings?',
      options: [
        'The client can show each message next to its input',
        'Objects compress better than arrays, so the error response is smaller',
        'HTTP requires error objects to be keyed',
        'Flat lists cannot hold more than one error',
      ],
      answer: 0,
      explanation:
        'The error shape is UI-facing API design: field-keyed errors map one-to-one onto form inputs, so the client needs zero parsing to show "required" under the title box. Collecting all fields (not failing fast) is the other half of the ergonomics — one submission, complete feedback.',
    }),
    outputEx({
      slug: 'output-collect-errors',
      code: code`
        const errors = {};
        function addError(field, message) {
          if (!errors[field]) errors[field] = [];
          errors[field].push(message);
        }
        addError('title', 'required');
        addError('priority', 'must be >= 0');
        addError('priority', 'must be one of: 1, 2, 3');
        console.log(JSON.stringify(errors));
        console.log(Object.keys(errors).length === 0);
      `,
      explanation:
        'The create-array-on-first-error pattern (`if (!errors[field]) errors[field] = []`) lets one field accumulate several messages. The final check — are there any keys? — is how `validate` decides between `{ ok: true }` and `{ ok: false, errors }`.',
    }),
    ...variants(
      [
        {
          slug: 'check-required',
          title: 'Rule: required',
          fn: 'checkRequired',
          desc: "takes `body` and an array of required field names; returns the names whose value in `body` is `undefined`, in order (note: `null`, `0`, and `''` are present, not missing)",
          cases: [
            { args: [{ title: 'a' }, ['title', 'status']], expect: ['status'] },
            { args: [{ title: 0, note: '' }, ['title', 'note']], expect: [] },
            { args: [{}, ['a', 'b']], expect: ['a', 'b'] },
          ],
          sol: code`
            export function checkRequired(body, fields) {
              return fields.filter((f) => body[f] === undefined);
            }
          `,
          hint: 'filter the field list by body[f] === undefined.',
          why: 'One filter, one strict comparison. The second case is the teeth: 0 and the empty string are present values and must survive a required check — which `!body[f]` would fail.',
        },
        {
          slug: 'check-type',
          title: 'Rule: type',
          fn: 'checkType',
          desc: "takes a value and a type name ('string' | 'number' | 'boolean') and returns `null` when `typeof value` matches, else the error string `'expected ' + type`",
          cases: [
            { args: ['hi', 'string'], expect: null },
            { args: ['5', 'number'], expect: 'expected number' },
            { args: [false, 'boolean'], expect: null },
            { args: [5, 'string'], expect: 'expected string' },
          ],
          sol: code`
            export function checkType(value, type) {
              return typeof value === type ? null : 'expected ' + type;
            }
          `,
          hint: 'typeof comparison; null means "no error".',
          why: "JSON already did the parsing, so types are checkable with plain typeof. The '5' vs 5 case is the classic: strings of digits are not numbers, and a validator that coerces here hides client bugs — coercion belongs in the explicit sanitize step.",
        },
        {
          slug: 'check-range',
          title: 'Rule: min/max',
          fn: 'checkRange',
          desc: "takes a number and `{ min, max }` (either may be undefined) and returns an array of errors: `'must be >= ' + min` when below, `'must be <= ' + max` when above, possibly empty",
          cases: [
            { args: [3, { min: 0, max: 5 }], expect: [] },
            { args: [-1, { min: 0, max: 5 }], expect: ['must be >= 0'] },
            { args: [9, { min: 0, max: 5 }], expect: ['must be <= 5'] },
            { args: [9, {}], expect: [] },
            { args: [0, { min: 0, max: 5 }], expect: [] },
            { args: [5, { min: 0, max: 5 }], expect: [] },
          ],
          sol: code`
            export function checkRange(value, { min, max }) {
              const errors = [];
              if (min !== undefined && value < min) errors.push('must be >= ' + min);
              if (max !== undefined && value > max) errors.push('must be <= ' + max);
              return errors;
            }
          `,
          hint: 'Each bound applies only when it is defined — check with !== undefined.',
          why: 'Bounds are optional per-field, so each check is gated on the bound existing. `min !== undefined` (not `if (min)`) matters when the bound itself is 0 — a min of 0 is a real constraint.',
        },
        {
          slug: 'check-enum',
          title: 'Rule: enum',
          fn: 'checkEnum',
          desc: "takes a value and an array of allowed values; returns `null` when included, else `'must be one of: ' + allowed.join(', ')`",
          cases: [
            { args: ['todo', ['todo', 'doing', 'done']], expect: null },
            { args: ['archived', ['todo', 'doing', 'done']], expect: 'must be one of: todo, doing, done' },
            { args: [2, [1, 2, 3]], expect: null },
          ],
          sol: code`
            export function checkEnum(value, allowed) {
              return allowed.includes(value) ? null : 'must be one of: ' + allowed.join(', ');
            }
          `,
          hint: 'includes, and build the message from join.',
          why: 'Echoing the legal values in the message turns a rejection into documentation — the client learns the contract from the error itself. includes uses strict equality, consistent with the rest of the pipeline.',
        },
        {
          slug: 'check-pattern',
          title: 'Rule: pattern',
          fn: 'checkPattern',
          desc: "takes a string value and a regex **source string** (e.g. `'^[a-z0-9-]+$'`); returns `null` when `new RegExp(pattern).test(value)` passes, else `'invalid format'`",
          cases: [
            { args: ['my-slug-1', '^[a-z0-9-]+$'], expect: null },
            { args: ['My Slug!', '^[a-z0-9-]+$'], expect: 'invalid format' },
            { args: ['ada@example.com', '^[^@]+@[^@]+$'], expect: null },
          ],
          sol: code`
            export function checkPattern(value, pattern) {
              return new RegExp(pattern).test(value) ? null : 'invalid format';
            }
          `,
          hint: 'new RegExp(pattern).test(value).',
          why: "Specs store patterns as strings (they travel through JSON), so the rule compiles them with new RegExp at check time. The message is deliberately generic — echoing a raw regex at users helps nobody; the spec's documentation explains the format.",
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'validate-body',
      title: 'validate(body, spec)',
      prompt: code`
        Export \`validate(body, spec)\`. Each spec entry may have \`required\`, \`type\`, \`min\`, \`max\`, \`enum\`, \`pattern\`. Per field, in this order:
        1. \`body[field] === undefined\`: error \`'required'\` if required, otherwise skip the field entirely.
        2. \`type\` set and \`typeof\` mismatch: single error \`'expected ' + type\` (skip the remaining rules for this field).
        3. Otherwise collect all that apply: \`min\`/\`max\` (\`'must be >= N'\` / \`'must be <= N'\`), \`enum\` (\`'must be one of: a, b'\`), \`pattern\` (\`'invalid format'\`, via \`new RegExp\`).
        Return \`{ ok: true }\` when nothing failed, else \`{ ok: false, errors }\` with errors keyed by field (arrays of messages). Fields not in the spec are ignored.
      `,
      fn: 'validate',
      cases: [
        { args: [{ title: 'Ship it', priority: 3, status: 'doing' }, TODO_SPEC], expect: { ok: true } },
        {
          args: [{ priority: 9 }, TODO_SPEC],
          expect: { ok: false, errors: { title: ['required'], priority: ['must be <= 5'] } },
        },
        {
          args: [{ title: 7, status: 'archived' }, TODO_SPEC],
          expect: {
            ok: false,
            errors: { title: ['expected string'], status: ['must be one of: todo, doing, done'] },
          },
        },
        { args: [{ title: 'x', extra: 'ignored' }, TODO_SPEC], expect: { ok: true } },
        { args: [{ title: 'x', priority: 5 }, TODO_SPEC], expect: { ok: true } },
        {
          args: [{ slug: 'Bad Slug', n: -2 }, { slug: { type: 'string', pattern: '^[a-z-]+$' }, n: { type: 'number', min: 0, max: 1 } }],
          expect: { ok: false, errors: { slug: ['invalid format'], n: ['must be >= 0'] } },
        },
      ],
      difficulty: 3,
      starter: 'export function validate(body, spec) {\n  // your code here\n}\n',
      solution: code`
        export function validate(body, spec) {
          const errors = {};
          for (const [field, rules] of Object.entries(spec)) {
            const value = body[field];
            if (value === undefined) {
              if (rules.required) errors[field] = ['required'];
              continue;
            }
            if (rules.type && typeof value !== rules.type) {
              errors[field] = ['expected ' + rules.type];
              continue;
            }
            const fieldErrors = [];
            if (rules.min !== undefined && value < rules.min) fieldErrors.push('must be >= ' + rules.min);
            if (rules.max !== undefined && value > rules.max) fieldErrors.push('must be <= ' + rules.max);
            if (rules.enum && !rules.enum.includes(value))
              fieldErrors.push('must be one of: ' + rules.enum.join(', '));
            if (rules.pattern && !new RegExp(rules.pattern).test(value))
              fieldErrors.push('invalid format');
            if (fieldErrors.length > 0) errors[field] = fieldErrors;
          }
          if (Object.keys(errors).length === 0) return { ok: true };
          return { ok: false, errors };
        }
      `,
      hints: [
        'Iterate Object.entries(spec), not the body — unknown body fields are ignored by construction.',
        'Two early-continue cases (absent, wrong type), then the collecting phase.',
        'ok is decided once at the end by Object.keys(errors).length.',
      ],
      explanation:
        "Driving the loop off the spec (not the body) gives you the ignore-unknown-fields behavior for free and makes the validator total: every spec'd field gets a verdict. The absent/type short-circuits prevent nonsense cascades — a number compared against a pattern, a missing value compared against bounds — while the collecting phase lets real value errors stack per field.",
    }),
    fnEx({
      slug: 'sanitize-body',
      title: 'sanitize(body, spec)',
      prompt: code`
        Export \`sanitize(body, spec)\` returning a **new** object containing only the spec'd fields that are present (\`!== undefined\`) in body, with two cleanups:
        - string values are trimmed;
        - for fields whose spec \`type\` is \`'number'\`, a **string** value that converts cleanly (\`Number(trimmed)\` not NaN, and the trimmed string is non-empty) becomes that number; otherwise the value is kept as-is (validate will flag it).
      `,
      fn: 'sanitize',
      cases: [
        {
          args: [{ title: '  Ship it  ', priority: '3', junk: 'x' }, TODO_SPEC],
          expect: { title: 'Ship it', priority: 3 },
        },
        {
          args: [{ title: 'a', priority: 'abc' }, TODO_SPEC],
          expect: { title: 'a', priority: 'abc' },
        },
        { args: [{ priority: 4 }, TODO_SPEC], expect: { priority: 4 } },
        { args: [{ priority: '' }, TODO_SPEC], expect: { priority: '' } },
      ],
      difficulty: 2,
      starter: 'export function sanitize(body, spec) {\n  // your code here\n}\n',
      solution: code`
        export function sanitize(body, spec) {
          const clean = {};
          for (const [field, rules] of Object.entries(spec)) {
            let value = body[field];
            if (value === undefined) continue;
            if (typeof value === 'string') value = value.trim();
            if (rules.type === 'number' && typeof value === 'string' && value !== '') {
              const n = Number(value);
              if (!Number.isNaN(n)) value = n;
            }
            clean[field] = value;
          }
          return clean;
        }
      `,
      hints: [
        'Spec-driven again: loop the spec, pick present fields, clean as you copy.',
        "Coerce only when it round-trips cleanly — 'abc' and '' stay strings for validate to reject.",
      ],
      explanation:
        "Sanitize is the forgiving half, validate the strict half: trimming and number coercion fix what HTML forms mangle (everything arrives as a string), while anything that will not convert cleanly is passed through untouched so validate can produce the honest 'expected number' error. Dropping un-spec'd fields here is mass-assignment protection — `isAdmin: true` in the body dies at this line.",
    }),
    fnEx({
      slug: 'clean-and-validate',
      title: 'Compose the pipeline',
      prompt: code`
        Export \`cleanAndValidate(body, spec)\`: run \`sanitize\` (previous exercise's rules), then \`validate\` (same message rules as before) on the sanitized result. Return \`{ ok: true, value }\` (the sanitized object) or \`{ ok: false, errors }\`.
      `,
      fn: 'cleanAndValidate',
      cases: [
        {
          args: [{ title: '  Ship it ', priority: '3' }, TODO_SPEC],
          expect: { ok: true, value: { title: 'Ship it', priority: 3 } },
        },
        {
          args: [{ title: '  x ', priority: 'abc' }, TODO_SPEC],
          expect: { ok: false, errors: { priority: ['expected number'] } },
        },
        {
          args: [{}, TODO_SPEC],
          expect: { ok: false, errors: { title: ['required'] } },
        },
        {
          args: [{ title: 'x', priority: ' 9 ' }, TODO_SPEC],
          expect: { ok: false, errors: { priority: ['must be <= 5'] } },
        },
        {
          args: [{ title: 'x', priority: '5' }, TODO_SPEC],
          expect: { ok: true, value: { title: 'x', priority: 5 } },
        },
      ],
      difficulty: 2,
      starter: 'export function cleanAndValidate(body, spec) {\n  // your code here\n}\n',
      solution: code`
        function sanitize(body, spec) {
          const clean = {};
          for (const [field, rules] of Object.entries(spec)) {
            let value = body[field];
            if (value === undefined) continue;
            if (typeof value === 'string') value = value.trim();
            if (rules.type === 'number' && typeof value === 'string' && value !== '') {
              const n = Number(value);
              if (!Number.isNaN(n)) value = n;
            }
            clean[field] = value;
          }
          return clean;
        }

        function validate(body, spec) {
          const errors = {};
          for (const [field, rules] of Object.entries(spec)) {
            const value = body[field];
            if (value === undefined) {
              if (rules.required) errors[field] = ['required'];
              continue;
            }
            if (rules.type && typeof value !== rules.type) {
              errors[field] = ['expected ' + rules.type];
              continue;
            }
            const fieldErrors = [];
            if (rules.min !== undefined && value < rules.min) fieldErrors.push('must be >= ' + rules.min);
            if (rules.max !== undefined && value > rules.max) fieldErrors.push('must be <= ' + rules.max);
            if (rules.enum && !rules.enum.includes(value))
              fieldErrors.push('must be one of: ' + rules.enum.join(', '));
            if (rules.pattern && !new RegExp(rules.pattern).test(value))
              fieldErrors.push('invalid format');
            if (fieldErrors.length > 0) errors[field] = fieldErrors;
          }
          if (Object.keys(errors).length === 0) return { ok: true };
          return { ok: false, errors };
        }

        export function cleanAndValidate(body, spec) {
          const value = sanitize(body, spec);
          const result = validate(value, spec);
          if (!result.ok) return result;
          return { ok: true, value };
        }
      `,
      hints: [
        'Sanitize FIRST — validation judges the cleaned values.',
        'On success, return the sanitized object as value; handlers must never touch the raw body again.',
      ],
      explanation:
        "The order is the whole lesson: sanitize-then-validate means `'  3 '` becomes the valid number 3 instead of failing a type check, while `'abc'` survives sanitization unchanged and fails honestly. Returning the cleaned value on success establishes the downstream contract — after this function, handlers work exclusively with trusted, typed data.",
    }),
    quiz({
      slug: 'quiz-sanitize-first',
      prompt: "The pipeline is sanitize → validate, in that order. What breaks if you validate first?",
      options: [
        "Honest input like '  3 ' fails a check its trimmed value would pass",
        'Nothing: the two steps are independent, so their order never changes a result',
        'Validation runs twice per field, so every error message appears in duplicate',
        'Sanitize would throw on invalid input',
      ],
      answer: 0,
      explanation:
        'HTML forms and query strings deliver everything as (often padded) strings; sanitize is the normalization that makes validation judge what the user *meant*. Validate-first punishes users for whitespace and stringly-typed transport. The pair is one unit: normalize, then judge the normalized value.',
    }),
    ...variants(
      [
        {
          slug: 'trim-strings',
          title: 'Sanitizer: trimStrings',
          fn: 'trimStrings',
          desc: 'returns a **new** object with every string property trimmed and every non-string property untouched',
          cases: [
            { args: [{ a: '  x  ', b: 5, c: ' y' }], expect: { a: 'x', b: 5, c: 'y' } },
            { args: [{}], expect: {} },
            { args: [{ n: 0, f: false }], expect: { n: 0, f: false } },
          ],
          sol: code`
            export function trimStrings(obj) {
              const out = {};
              for (const [key, value] of Object.entries(obj)) {
                out[key] = typeof value === 'string' ? value.trim() : value;
              }
              return out;
            }
          `,
          hint: 'Object.entries loop; trim only when typeof is string.',
          why: 'The typeof guard is the whole exercise: calling .trim() on a number throws, so a generic sanitizer must check before it touches. Building a new object keeps the raw body available for logging/debugging.',
        },
        {
          slug: 'pick-fields',
          title: 'Sanitizer: pickFields',
          fn: 'pickFields',
          desc: 'returns a **new** object containing only the keys listed in `allowed` that are present (`!== undefined`) in `obj` (args: obj, allowed)',
          cases: [
            { args: [{ title: 'a', isAdmin: true }, ['title', 'done']], expect: { title: 'a' } },
            { args: [{ a: 1, b: 2 }, ['b']], expect: { b: 2 } },
            { args: [{ a: 0 }, ['a']], expect: { a: 0 } },
          ],
          sol: code`
            export function pickFields(obj, allowed) {
              const out = {};
              for (const key of allowed) {
                if (obj[key] !== undefined) out[key] = obj[key];
              }
              return out;
            }
          `,
          hint: 'Loop the ALLOWLIST, not the object.',
          why: 'pickFields is mass-assignment protection distilled: iterate the allowlist so unknown keys never even get looked at. The !== undefined check keeps falsy-but-real values (0, false, "") while skipping truly absent ones.',
        },
        {
          slug: 'coerce-number-fields',
          title: 'Sanitizer: coerceNumberFields',
          fn: 'coerceNumberFields',
          desc: "returns a **new** object where each key listed in `fields` that holds a non-empty string converting cleanly via `Number(...)` becomes that number; everything else (other keys, failed conversions, empty strings) is copied unchanged (args: obj, fields)",
          cases: [
            { args: [{ page: '2', q: '3' }, ['page']], expect: { page: 2, q: '3' } },
            { args: [{ page: 'abc' }, ['page']], expect: { page: 'abc' } },
            { args: [{ page: '' }, ['page']], expect: { page: '' } },
            { args: [{ page: 7 }, ['page']], expect: { page: 7 } },
          ],
          sol: code`
            export function coerceNumberFields(obj, fields) {
              const out = { ...obj };
              for (const field of fields) {
                const value = out[field];
                if (typeof value === 'string' && value !== '') {
                  const n = Number(value);
                  if (!Number.isNaN(n)) out[field] = n;
                }
              }
              return out;
            }
          `,
          hint: "Three gates before converting: is a string, non-empty, Number() not NaN.",
          why: "The empty-string gate exists because Number('') is 0 — a silent data-corruption classic where a cleared form field becomes zero. Coerce only what round-trips cleanly; let validation name everything else.",
        },
      ],
      (p) =>
        pureFnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}. Never mutate the input.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'validation-middleware-challenge',
      title: 'Challenge: the 422 middleware',
      prompt: code`
        Express-style convention: handlers are \`(req, res)\`; tests build a fake \`res\`: \`{ statusCode: 200, body: undefined, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; } }\`.

        Export \`withValidation(spec, handler)\` returning a handler \`(req, res)\` that:
        1. Sanitizes \`req.body\` by the previous rules (spec'd present fields only; trim strings; clean string→number coercion for \`type: 'number'\`).
        2. Validates the sanitized body (same ordered rules and messages as \`validate\`).
        3. On failure: \`res.status(422).json({ errors })\` (the body was read; its fields break rules) and never call \`handler\`.
        4. On success: set \`req.body\` to the sanitized object and call \`handler(req, res)\`.
      `,
      difficulty: 3,
      starter: code`
        export function withValidation(spec, handler) {
          return (req, res) => {
            // your code here
          };
        }
      `,
      solution: code`
        function sanitize(body, spec) {
          const clean = {};
          for (const [field, rules] of Object.entries(spec)) {
            let value = body[field];
            if (value === undefined) continue;
            if (typeof value === 'string') value = value.trim();
            if (rules.type === 'number' && typeof value === 'string' && value !== '') {
              const n = Number(value);
              if (!Number.isNaN(n)) value = n;
            }
            clean[field] = value;
          }
          return clean;
        }

        function validate(body, spec) {
          const errors = {};
          for (const [field, rules] of Object.entries(spec)) {
            const value = body[field];
            if (value === undefined) {
              if (rules.required) errors[field] = ['required'];
              continue;
            }
            if (rules.type && typeof value !== rules.type) {
              errors[field] = ['expected ' + rules.type];
              continue;
            }
            const fieldErrors = [];
            if (rules.min !== undefined && value < rules.min) fieldErrors.push('must be >= ' + rules.min);
            if (rules.max !== undefined && value > rules.max) fieldErrors.push('must be <= ' + rules.max);
            if (rules.enum && !rules.enum.includes(value))
              fieldErrors.push('must be one of: ' + rules.enum.join(', '));
            if (rules.pattern && !new RegExp(rules.pattern).test(value))
              fieldErrors.push('invalid format');
            if (fieldErrors.length > 0) errors[field] = fieldErrors;
          }
          if (Object.keys(errors).length === 0) return { ok: true };
          return { ok: false, errors };
        }

        export function withValidation(spec, handler) {
          return (req, res) => {
            const clean = sanitize(req.body, spec);
            const result = validate(clean, spec);
            if (!result.ok) {
              res.status(422).json({ errors: result.errors });
              return;
            }
            req.body = clean;
            handler(req, res);
          };
        }
      `,
      tests: [
        {
          name: 'valid body: handler sees the sanitized version',
          code:
            "assert.equal(typeof mod.withValidation, 'function', 'export withValidation');\n" +
            "const spec = { title: { required: true, type: 'string' }, priority: { type: 'number', min: 0, max: 5 } };\n" +
            'let seen = null;\n' +
            'const wrapped = mod.withValidation(spec, (req, res) => { seen = req.body; res.status(201).json(req.body); });\n' +
            MK_RES +
            'const res = mkRes();\n' +
            "wrapped({ body: { title: '  Ship it  ', priority: '3', isAdmin: true } }, res);\n" +
            "assert.deepStrictEqual(seen, { title: 'Ship it', priority: 3 }, 'handler must receive trimmed, coerced, stripped body');\n" +
            'assert.equal(res.statusCode, 201);',
        },
        {
          name: 'invalid body: 422 with field-keyed errors, handler never runs',
          code:
            "const spec = { title: { required: true, type: 'string' }, priority: { type: 'number', min: 0, max: 5 } };\n" +
            'let called = false;\n' +
            'const wrapped = mod.withValidation(spec, () => { called = true; });\n' +
            MK_RES +
            'const res = mkRes();\n' +
            'wrapped({ body: { priority: 9 } }, res);\n' +
            'assert.equal(called, false);\n' +
            'assert.equal(res.statusCode, 422);\n' +
            "assert.deepStrictEqual(res.body, { errors: { title: ['required'], priority: ['must be <= 5'] } });",
        },
        {
          name: 'coercion failure surfaces as a type error',
          code:
            "const spec = { priority: { type: 'number' } };\n" +
            'const wrapped = mod.withValidation(spec, () => {});\n' +
            MK_RES +
            'const res = mkRes();\n' +
            "wrapped({ body: { priority: 'abc' } }, res);\n" +
            'assert.equal(res.statusCode, 422);\n' +
            "assert.deepStrictEqual(res.body, { errors: { priority: ['expected number'] } });",
        },
        {
          name: 'min and max are inclusive',
          code:
            "const spec = { priority: { type: 'number', min: 0, max: 5 } };\n" +
            'const seen = [];\n' +
            'const wrapped = mod.withValidation(spec, (req) => { seen.push(req.body.priority); });\n' +
            MK_RES +
            "for (const priority of ['0', '5']) wrapped({ body: { priority } }, mkRes());\n" +
            'assert.deepStrictEqual(seen, [0, 5]);\n' +
            'const res = mkRes();\n' +
            "wrapped({ body: { priority: '-1' } }, res);\n" +
            "assert.deepStrictEqual([res.statusCode, res.body], [422, { errors: { priority: ['must be >= 0'] } }]);",
        },
      ],
      hints: [
        'Same wrapper shape as withAuth: return a function, early-return on failure.',
        'Overwrite req.body with the sanitized object — downstream code must never see the raw one.',
        'The mass-assignment test sends isAdmin: true; your sanitize step is what strips it.',
      ],
      explanation:
        'Composed with withAuth from the API module, this gives the canonical middleware stack: by the time the real handler runs, `req.userId` is verified and `req.body` is trimmed, typed, and stripped of fields the spec never mentioned. The `isAdmin: true` in the first test is the mass-assignment attack, and it dies in sanitize — not because anyone wrote an isAdmin check, but because the spec is an allowlist.',
    }),
  ]
);

// ---------- Lesson: service-layer ----------

const serviceLesson = lesson(
  'service-layer',
  'Services, Results & Dependency Injection',
  `
## Business logic without HTTP

A **service** holds the business rules — "titles must be unique", "completing twice is a conflict" — with no knowledge of req/res. It returns a **Result** instead of throwing:

\`\`\`js
const ok  = (value) => ({ ok: true, value });
const err = (code, message) => ({ ok: false, error: { code, message } });
\`\`\`

Error **codes** (\`'NOT_FOUND'\`, \`'CONFLICT'\`, \`'VALIDATION'\`) are the service's vocabulary; a thin mapping turns them into HTTP statuses at the boundary. The service never says "404" — that is the transport's word.

### Worked example: dependency injection

\`\`\`js
function makeTodoService({ repo, now, idGen }) {
  return {
    create(title) {
      if (typeof title !== 'string' || title.trim() === '') {
        return err('VALIDATION', 'title is required');
      }
      const todo = { id: idGen(), title: title.trim(), done: false, createdAt: now() };
      repo.insert(todo);
      return ok(todo);
    },
  };
}
\`\`\`

Everything impure arrives through the factory: the repo (storage), \`now\` (time), \`idGen\` (identity). Tests hand in a stub repo, a frozen clock, and a counter — and every assertion becomes exact: *this* id, *this* timestamp, deep-equal, no regexes, no "roughly now".

### Common mistakes

- Throwing for expected outcomes. "Not found" is a normal Tuesday, not an exception; Results make the caller handle it or visibly ignore it.
- Letting services touch \`res\`. The moment a service calls \`res.status(...)\`, it can never be reused by a CLI, a queue worker, or a test.
- Hard-coding \`Date.now()\`/\`Math.random()\` inside — the determinism leak that makes tests flaky.
`,
  [
    quiz({
      slug: 'quiz-result-vs-throw',
      prompt: 'Why do services in this course return `{ ok: false, error }` for "todo not found" instead of throwing an exception?',
      options: [
        'Not-found is an expected outcome the call site must handle',
        'Node services cannot throw, because an uncaught exception stops the process',
        'Throwing is slower, and performance dominates the design',
        'Results and exceptions are interchangeable; this is pure style',
      ],
      answer: 0,
      explanation:
        'Exceptions shine for the *unexpected* — the database is gone, the invariant broke. Expected branches encoded as Results keep control flow visible: `if (!result.ok)` reads like the business rule it is. The split is operational too: thrown errors page someone at 3am; Result errors are Tuesday.',
    }),
    quiz({
      slug: 'quiz-di-idgen',
      prompt: 'The service takes `idGen` and `now` as factory parameters. What does this buy the test suite?',
      options: [
        'Determinism: tests can assert exact ids and timestamps',
        'Faster execution, since Date.now() is slow',
        'Nothing — tests could monkey-patch the globals instead, which is equivalent and equally safe',
        'It lets the service create unique ids without ever touching a database',
      ],
      answer: 0,
      explanation:
        'With injected `idGen: () => "id-" + n++` and `now: () => 1700000000`, the expected object is knowable to the byte before the test runs. Monkey-patching globals "works" until two tests run concurrently or a library reads the patched global — injection scopes the fake to exactly one service instance.',
    }),
    ...variants(
      [
        {
          slug: 'result-ctors',
          title: 'ok / err constructors',
          fn: 'ok',
          desc: "returns `{ ok: true, value }`; ALSO export `err(code, message)` returning `{ ok: false, error: { code, message } }`",
          cases: [
            { args: [{ id: 1 }], expect: { ok: true, value: { id: 1 } } },
            { args: ['plain'], expect: { ok: true, value: 'plain' } },
          ],
          sol: code`
            export function ok(value) {
              return { ok: true, value };
            }

            export function err(code, message) {
              return { ok: false, error: { code, message } };
            }
          `,
          hint: 'Two tiny constructors; the shapes must match exactly.',
          why: 'Constructors pin the shape in one place — nobody hand-builds `{ ok: flase }` typos across forty call sites. The discriminant field `ok` is what every consumer branches on.',
        },
        {
          slug: 'is-ok-unwrap',
          title: 'unwrapOr',
          fn: 'unwrapOr',
          desc: 'takes a Result and a fallback; returns `result.value` when `result.ok` is true, else the fallback',
          cases: [
            { args: [{ ok: true, value: 5 }, 0], expect: 5 },
            { args: [{ ok: false, error: { code: 'NOT_FOUND', message: 'x' } }, 0], expect: 0 },
            { args: [{ ok: true, value: null }, 'fb'], expect: null },
          ],
          sol: code`
            export function unwrapOr(result, fallback) {
              return result.ok ? result.value : fallback;
            }
          `,
          hint: 'Branch on result.ok, not on truthiness of value.',
          why: 'The third case is the point: a successful Result holding `null` must yield `null`, not the fallback — branch on the discriminant `ok`, never on the value. unwrapOr is the ergonomic exit for callers with a sensible default.',
        },
        {
          slug: 'first-error-message',
          title: 'Collect error messages',
          fn: 'errorMessages',
          desc: 'takes an array of Results and returns the `error.message` strings of the failed ones, in order',
          cases: [
            {
              args: [
                [
                  { ok: true, value: 1 },
                  { ok: false, error: { code: 'VALIDATION', message: 'bad title' } },
                  { ok: false, error: { code: 'CONFLICT', message: 'dup' } },
                ],
              ],
              expect: ['bad title', 'dup'],
            },
            { args: [[{ ok: true, value: 1 }]], expect: [] },
          ],
          sol: code`
            export function errorMessages(results) {
              return results.filter((r) => !r.ok).map((r) => r.error.message);
            }
          `,
          hint: 'filter the failures, map out the messages.',
          why: 'Batch operations return arrays of Results, and summarizing the failures is a one-line filter/map — this composability over plain data is the practical payoff of not throwing.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'status-for-error',
      title: 'Domain code → HTTP status',
      prompt: code`
        Export \`statusForError(code)\` mapping the service vocabulary to HTTP:
        \`'NOT_FOUND'\` → 404, \`'CONFLICT'\` → 409, \`'VALIDATION'\` → 422, \`'UNAUTHORIZED'\` → 401, anything else → 500.
      `,
      fn: 'statusForError',
      cases: [
        { args: ['NOT_FOUND'], expect: 404 },
        { args: ['CONFLICT'], expect: 409 },
        { args: ['VALIDATION'], expect: 422 },
        { args: ['UNAUTHORIZED'], expect: 401 },
        { args: ['DATABASE_ON_FIRE'], expect: 500 },
      ],
      difficulty: 2,
      starter: 'export function statusForError(code) {\n  // your code here\n}\n',
      solution: code`
        const STATUS = {
          NOT_FOUND: 404,
          CONFLICT: 409,
          VALIDATION: 422,
          UNAUTHORIZED: 401,
        };

        export function statusForError(code) {
          return STATUS[code] ?? 500;
        }
      `,
      hints: ['A lookup object with ?? 500 beats an if-chain.', 'Unknown codes are server errors — fail loud, not 200.'],
      explanation:
        'This tiny table IS the boundary between domain and transport: services speak codes, HTTP speaks numbers, and exactly one file knows the correspondence. Defaulting unknown codes to 500 is deliberate — an unmapped code is a programming error, and 500 is the status that gets it noticed.',
    }),
    codeEx({
      slug: 'result-to-response',
      title: 'Result → response',
      prompt: code`
        Express-style convention: tests build a fake \`res\`: \`{ statusCode: 200, body: undefined, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; } }\`.

        Export \`sendResult(res, result, successStatus = 200)\`:
        - ok result → \`res.status(successStatus).json(result.value)\`
        - error result → \`res.status(statusForError(result.error.code)).json({ error: result.error })\` using the mapping from the previous exercise (404/409/422/401, else 500).
      `,
      difficulty: 2,
      starter: code`
        export function sendResult(res, result, successStatus = 200) {
          // your code here
        }
      `,
      solution: code`
        const STATUS = {
          NOT_FOUND: 404,
          CONFLICT: 409,
          VALIDATION: 422,
          UNAUTHORIZED: 401,
        };

        export function sendResult(res, result, successStatus = 200) {
          if (result.ok) {
            res.status(successStatus).json(result.value);
            return;
          }
          res.status(STATUS[result.error.code] ?? 500).json({ error: result.error });
        }
      `,
      tests: [
        {
          name: 'ok result: success status and raw value',
          code:
            "assert.equal(typeof mod.sendResult, 'function', 'export sendResult');\n" +
            MK_RES +
            'const res = mkRes();\n' +
            'mod.sendResult(res, { ok: true, value: { id: 1 } }, 201);\n' +
            'assert.equal(res.statusCode, 201);\n' +
            'assert.deepStrictEqual(res.body, { id: 1 });',
        },
        {
          name: 'default success status is 200',
          code:
            MK_RES +
            'const res = mkRes();\n' +
            "mod.sendResult(res, { ok: true, value: [1, 2] });\n" +
            'assert.equal(res.statusCode, 200);',
        },
        {
          name: 'NOT_FOUND maps to 404 with the error envelope',
          code:
            MK_RES +
            'const res = mkRes();\n' +
            "mod.sendResult(res, { ok: false, error: { code: 'NOT_FOUND', message: 'todo 9 not found' } });\n" +
            'assert.equal(res.statusCode, 404);\n' +
            "assert.deepStrictEqual(res.body, { error: { code: 'NOT_FOUND', message: 'todo 9 not found' } });",
        },
        {
          name: 'unknown codes map to 500',
          code:
            MK_RES +
            'const res = mkRes();\n' +
            "mod.sendResult(res, { ok: false, error: { code: 'MYSTERY', message: 'x' } });\n" +
            'assert.equal(res.statusCode, 500);',
        },
      ],
      hints: [
        'Branch once on result.ok; each branch is a single res call.',
        'The error envelope is { error: result.error } — code and message travel to the client.',
      ],
      explanation:
        'With sendResult, every handler collapses to "call service, forward result" — the transport logic exists once, tested once. The asymmetric envelope (bare value on success, `{ error }` wrapper on failure) is a common, client-friendly convention: success payloads stay clean, failures are unmistakably failures.',
    }),
    codeEx({
      slug: 'todo-service-create-get',
      title: 'makeTodoService: create & get',
      prompt: code`
        Export \`makeTodoService({ repo, now, idGen })\` — all three injected (\`repo\` has \`findAll()\`, \`findById(id)\`, \`insert(row)\`; \`now\` and \`idGen\` are functions). Methods:
        - \`create(title)\`:
          - not a string or blank after trim → \`{ ok: false, error: { code: 'VALIDATION', message: 'title is required' } }\`
          - a todo with the same trimmed title already exists (check \`repo.findAll()\`) → \`{ ok: false, error: { code: 'CONFLICT', message: 'title already exists' } }\`
          - else build \`{ id: idGen(), title: trimmed, done: false, createdAt: now() }\`, \`repo.insert\` it, return \`{ ok: true, value: todo }\`.
        - \`get(id)\`: found → ok with the row; missing → \`{ ok: false, error: { code: 'NOT_FOUND', message: 'todo ' + id + ' not found' } }\`.
        No \`Date.now()\`, no \`Math.random()\`.
      `,
      difficulty: 2,
      starter: code`
        export function makeTodoService({ repo, now, idGen }) {
          // your code here
        }
      `,
      solution: code`
        const ok = (value) => ({ ok: true, value });
        const err = (code, message) => ({ ok: false, error: { code, message } });

        export function makeTodoService({ repo, now, idGen }) {
          return {
            create(title) {
              if (typeof title !== 'string' || title.trim() === '') {
                return err('VALIDATION', 'title is required');
              }
              const trimmed = title.trim();
              if (repo.findAll().some((t) => t.title === trimmed)) {
                return err('CONFLICT', 'title already exists');
              }
              const todo = { id: idGen(), title: trimmed, done: false, createdAt: now() };
              repo.insert(todo);
              return ok(todo);
            },
            get(id) {
              const todo = repo.findById(id);
              if (!todo) return err('NOT_FOUND', 'todo ' + id + ' not found');
              return ok(todo);
            },
          };
        }
      `,
      tests: [
        {
          name: 'create builds a fully deterministic todo',
          code:
            "assert.equal(typeof mod.makeTodoService, 'function', 'export makeTodoService');\n" +
            'const rows = [];\n' +
            'const repo = { findAll: () => rows.map((r) => ({ ...r })), findById: (id) => rows.find((r) => r.id === id) ?? null, insert: (row) => { rows.push({ ...row }); } };\n' +
            "let n = 0;\n" +
            "const service = mod.makeTodoService({ repo, now: () => 1700000000, idGen: () => 'id-' + ++n });\n" +
            "const result = service.create('  Ship it  ');\n" +
            "assert.deepStrictEqual(result, { ok: true, value: { id: 'id-1', title: 'Ship it', done: false, createdAt: 1700000000 } });\n" +
            "assert.equal(rows.length, 1, 'the todo must be inserted into the repo');",
        },
        {
          name: 'blank and non-string titles are VALIDATION errors',
          code:
            'const repo = { findAll: () => [], findById: () => null, insert: () => {} };\n' +
            "const service = mod.makeTodoService({ repo, now: () => 0, idGen: () => 'x' });\n" +
            "assert.deepStrictEqual(service.create('   '), { ok: false, error: { code: 'VALIDATION', message: 'title is required' } });\n" +
            "assert.deepStrictEqual(service.create(42), { ok: false, error: { code: 'VALIDATION', message: 'title is required' } });",
        },
        {
          name: 'duplicate titles are CONFLICT (after trimming)',
          code:
            "const rows = [{ id: 'a', title: 'Ship it', done: false, createdAt: 0 }];\n" +
            'const repo = { findAll: () => rows.map((r) => ({ ...r })), findById: () => null, insert: (row) => rows.push(row) };\n' +
            "const service = mod.makeTodoService({ repo, now: () => 0, idGen: () => 'b' });\n" +
            "assert.deepStrictEqual(service.create(' Ship it '), { ok: false, error: { code: 'CONFLICT', message: 'title already exists' } });\n" +
            'assert.equal(rows.length, 1);',
        },
        {
          name: 'get: found and not-found',
          code:
            "const rows = [{ id: 'a', title: 'x', done: false, createdAt: 0 }];\n" +
            'const repo = { findAll: () => [], findById: (id) => rows.find((r) => r.id === id) ?? null, insert: () => {} };\n' +
            "const service = mod.makeTodoService({ repo, now: () => 0, idGen: () => 'z' });\n" +
            "assert.deepStrictEqual(service.get('a'), { ok: true, value: { id: 'a', title: 'x', done: false, createdAt: 0 } });\n" +
            "assert.deepStrictEqual(service.get('nope'), { ok: false, error: { code: 'NOT_FOUND', message: 'todo nope not found' } });",
        },
      ],
      hints: [
        'Local ok/err helpers keep the method bodies readable.',
        'Validate → check conflict → build → insert → ok: the rule order determines which error wins when both apply.',
        'Everything nondeterministic comes from the injected now/idGen — the first test deep-equals the entire todo.',
      ],
      explanation:
        'The first test is the dependency-injection dividend: with a frozen clock and a counting idGen, the *entire* created object is predictable and one deepStrictEqual covers id, title, flag, and timestamp. Rule ordering is business logic too — a blank duplicate title reports VALIDATION, not CONFLICT, because validation runs first, and the tests would catch the swap.',
    }),
    codeEx({
      slug: 'todo-service-complete',
      title: 'makeTodoService: complete',
      prompt: code`
        Extend the service: export \`makeTodoService({ repo, now, idGen })\` (repo additionally has \`update(id, patch)\` returning the updated row or null) with a method
        \`complete(id)\`:
        - no such todo → \`{ ok: false, error: { code: 'NOT_FOUND', message: 'todo ' + id + ' not found' } }\`
        - \`todo.done\` already true → \`{ ok: false, error: { code: 'CONFLICT', message: 'already completed' } }\`
        - else \`repo.update(id, { done: true, completedAt: now() })\` and return ok with the updated row.
        (Only \`complete\` is tested here, but the factory shape stays the same.)
      `,
      difficulty: 2,
      starter: code`
        export function makeTodoService({ repo, now, idGen }) {
          return {
            complete(id) {
              // your code here
            },
          };
        }
      `,
      solution: code`
        const ok = (value) => ({ ok: true, value });
        const err = (code, message) => ({ ok: false, error: { code, message } });

        export function makeTodoService({ repo, now, idGen }) {
          return {
            complete(id) {
              const todo = repo.findById(id);
              if (!todo) return err('NOT_FOUND', 'todo ' + id + ' not found');
              if (todo.done) return err('CONFLICT', 'already completed');
              const updated = repo.update(id, { done: true, completedAt: now() });
              return ok(updated);
            },
          };
        }
      `,
      tests: [
        {
          name: 'completes an open todo with the injected timestamp',
          code:
            "assert.equal(typeof mod.makeTodoService, 'function', 'export makeTodoService');\n" +
            "const rows = [{ id: 1, title: 'x', done: false }];\n" +
            'const repo = {\n' +
            '  findById: (id) => { const r = rows.find((x) => x.id === id); return r ? { ...r } : null; },\n' +
            '  update: (id, patch) => { const i = rows.findIndex((x) => x.id === id); if (i === -1) return null; rows[i] = { ...rows[i], ...patch, id }; return { ...rows[i] }; },\n' +
            '};\n' +
            "const service = mod.makeTodoService({ repo, now: () => 555, idGen: () => 'unused' });\n" +
            'const result = service.complete(1);\n' +
            "assert.deepStrictEqual(result, { ok: true, value: { id: 1, title: 'x', done: true, completedAt: 555 } });",
        },
        {
          name: 'missing todo: NOT_FOUND',
          code:
            'const repo = { findById: () => null, update: () => null };\n' +
            "const service = mod.makeTodoService({ repo, now: () => 0, idGen: () => 'u' });\n" +
            "assert.deepStrictEqual(service.complete(9), { ok: false, error: { code: 'NOT_FOUND', message: 'todo 9 not found' } });",
        },
        {
          name: 'double-complete: CONFLICT, and update is never called',
          code:
            "const rows = [{ id: 1, title: 'x', done: true, completedAt: 100 }];\n" +
            'let updateCalls = 0;\n' +
            'const repo = { findById: (id) => ({ ...rows[0] }), update: () => { updateCalls++; return null; } };\n' +
            "const service = mod.makeTodoService({ repo, now: () => 0, idGen: () => 'u' });\n" +
            "assert.deepStrictEqual(service.complete(1), { ok: false, error: { code: 'CONFLICT', message: 'already completed' } });\n" +
            "assert.equal(updateCalls, 0, 'a conflicting complete must not write');",
        },
      ],
      hints: [
        'Read, then two guards, then write — the write happens only on the one clean path.',
        'The CONFLICT test counts update calls: rejecting must have zero side effects.',
      ],
      explanation:
        'complete is a state *transition*, not a setter — open→done is legal, done→done is a conflict worth telling the client about (its UI is probably stale). The zero-side-effect assertion on the conflict path is the kind of test that catches "oops, we update then check" refactors years later.',
    }),
    fnEx({
      slug: 'result-from-nullable',
      title: 'Nullable → Result',
      prompt:
        'Export `resultFromNullable(value, code, message)`: when `value` is `null` (or `undefined`), return `{ ok: false, error: { code, message } }`; otherwise `{ ok: true, value }` — note that `0`, `""`, and `false` are successes.',
      fn: 'resultFromNullable',
      cases: [
        { args: [{ id: 1 }, 'NOT_FOUND', 'missing'], expect: { ok: true, value: { id: 1 } } },
        { args: [null, 'NOT_FOUND', 'todo 9 not found'], expect: { ok: false, error: { code: 'NOT_FOUND', message: 'todo 9 not found' } } },
        { args: [0, 'NOT_FOUND', 'missing'], expect: { ok: true, value: 0 } },
      ],
      difficulty: 2,
      starter: 'export function resultFromNullable(value, code, message) {\n  // your code here\n}\n',
      solution: code`
        export function resultFromNullable(value, code, message) {
          if (value === null || value === undefined) {
            return { ok: false, error: { code, message } };
          }
          return { ok: true, value };
        }
      `,
      hints: ['Check null/undefined explicitly — == null covers both; truthiness does not.'],
      explanation:
        'Repositories speak in nullables (findById → row or null); services speak in Results. This adapter is the one-liner bridging them: `resultFromNullable(repo.findById(id), "NOT_FOUND", ...)`. The 0-is-success case re-pins the lesson from unwrapOr: branch on presence, never on truthiness.',
    }),
    fnEx({
      slug: 'combine-results',
      title: 'All-or-first-failure',
      prompt:
        'Export `combineResults(results)`: when every Result in the array is ok, return `{ ok: true, value }` with `value` = the array of their values (in order; `[]` for an empty input). Otherwise return the **first** failing Result unchanged.',
      fn: 'combineResults',
      cases: [
        {
          args: [[{ ok: true, value: 1 }, { ok: true, value: 2 }]],
          expect: { ok: true, value: [1, 2] },
        },
        {
          args: [
            [
              { ok: true, value: 1 },
              { ok: false, error: { code: 'VALIDATION', message: 'bad' } },
              { ok: false, error: { code: 'CONFLICT', message: 'later' } },
            ],
          ],
          expect: { ok: false, error: { code: 'VALIDATION', message: 'bad' } },
        },
        { args: [[]], expect: { ok: true, value: [] } },
      ],
      difficulty: 2,
      starter: 'export function combineResults(results) {\n  // your code here\n}\n',
      solution: code`
        export function combineResults(results) {
          const firstFailure = results.find((r) => !r.ok);
          if (firstFailure) return firstFailure;
          return { ok: true, value: results.map((r) => r.value) };
        }
      `,
      hints: ['find the first failure; if none, map out the values.'],
      explanation:
        'This is Promise.all semantics for Results: everything must succeed, the first failure wins, and the empty collection is vacuously successful. Services composing several lookups ("load the todo AND its owner AND the project") use exactly this to short-circuit into one coherent error.',
    }),
    quiz({
      slug: 'quiz-thin-handlers',
      prompt: 'After this refactor the HTTP handler is ~3 lines: parse input, call the service, send the Result. What is the architectural payoff?',
      options: [
        'The business rules become transport-independent',
        'Shorter files parse faster in Node',
        'It removes the need for validation',
        'Express can now cache each handler\'s response without extra code',
      ],
      answer: 0,
      explanation:
        'When rules live in services that take plain values and return Results, HTTP becomes one adapter among possible many — the same `todoService.create` serves a REST route, a bulk importer, and a test calling it directly. The thinness of the handler is the *measurement* of that separation: anything fatter is business logic leaking into transport.',
    }),
    codeEx({
      slug: 'service-handler-challenge',
      title: 'Challenge: handler = service + sendResult',
      prompt: code`
        Express-style convention: fake \`res\` as before (\`status(c)\` chains, \`json(b)\` records).
        Export \`makeCreateTodoHandler(service)\` returning a handler \`(req, res)\` that:
        1. Calls \`service.create(req.body.title)\`.
        2. Sends the Result exactly like \`sendResult\` with success status **201** (ok → \`res.status(201).json(value)\`; error → status from the code map NOT_FOUND 404 / CONFLICT 409 / VALIDATION 422 / UNAUTHORIZED 401 / else 500, body \`{ error }\`).
      `,
      difficulty: 3,
      starter: code`
        export function makeCreateTodoHandler(service) {
          return (req, res) => {
            // your code here
          };
        }
      `,
      solution: code`
        const STATUS = {
          NOT_FOUND: 404,
          CONFLICT: 409,
          VALIDATION: 422,
          UNAUTHORIZED: 401,
        };

        export function makeCreateTodoHandler(service) {
          return (req, res) => {
            const result = service.create(req.body.title);
            if (result.ok) {
              res.status(201).json(result.value);
              return;
            }
            res.status(STATUS[result.error.code] ?? 500).json({ error: result.error });
          };
        }
      `,
      tests: [
        {
          name: 'created: 201 with the todo',
          code:
            "assert.equal(typeof mod.makeCreateTodoHandler, 'function', 'export makeCreateTodoHandler');\n" +
            "const service = { create: (title) => ({ ok: true, value: { id: 'id-1', title, done: false, createdAt: 7 } }) };\n" +
            'const handler = mod.makeCreateTodoHandler(service);\n' +
            MK_RES +
            'const res = mkRes();\n' +
            "handler({ body: { title: 'Ship it' } }, res);\n" +
            'assert.equal(res.statusCode, 201);\n' +
            "assert.deepStrictEqual(res.body, { id: 'id-1', title: 'Ship it', done: false, createdAt: 7 });",
        },
        {
          name: 'validation failure: 422',
          code:
            "const service = { create: () => ({ ok: false, error: { code: 'VALIDATION', message: 'title is required' } }) };\n" +
            'const handler = mod.makeCreateTodoHandler(service);\n' +
            MK_RES +
            'const res = mkRes();\n' +
            'handler({ body: {} }, res);\n' +
            'assert.equal(res.statusCode, 422);\n' +
            "assert.deepStrictEqual(res.body, { error: { code: 'VALIDATION', message: 'title is required' } });",
        },
        {
          name: 'conflict: 409',
          code:
            "const service = { create: () => ({ ok: false, error: { code: 'CONFLICT', message: 'title already exists' } }) };\n" +
            'const handler = mod.makeCreateTodoHandler(service);\n' +
            MK_RES +
            'const res = mkRes();\n' +
            "handler({ body: { title: 'dup' } }, res);\n" +
            'assert.equal(res.statusCode, 409);',
        },
      ],
      hints: [
        'The handler body is two lines of real logic: call the service, send the Result.',
        'Note the tests stub the service entirely — the handler is tested without any business logic present.',
      ],
      explanation:
        'The handler has become almost nothing — and that is the architecture working. Because it only translates (body in, Result out, status across), the tests stub the service with canned Results and never touch storage, ids, or clocks. Business rules get tested in service tests; translation gets tested here; neither suite breaks when the other layer changes.',
    }),
  ]
);

// ---------- Lesson: optimistic-ui-sync ----------

const BASE_STATE = {
  serverItems: [
    { id: 1, title: 'Write spec', done: true },
    { id: 2, title: 'Build API', done: false },
  ],
  pending: [],
};

const optimisticLesson = lesson(
  'optimistic-ui-sync',
  'Optimistic UI & Reconciliation',
  `
## Show it before the server says yes

Click "add todo" and the item appears **instantly** — the request is still in flight. That is an optimistic update. The client keeps two things:

- \`serverItems\` — the last state the server confirmed;
- \`pending\` — operations applied locally but not yet acknowledged.

What the user **sees** is derived, never stored: \`project(state)\` replays the pending ops over the server items. The ops in this lesson:

\`\`\`js
{ opId: 'op-1', type: 'add',    item: { id: 'tmp-1', title: 'New', done: false } }
{ opId: 'op-2', type: 'update', id: 1, patch: { done: true } }
{ opId: 'op-3', type: 'remove', id: 2 }
\`\`\`

### Worked example: applying one op

\`\`\`js
function applyOp(items, op) {
  if (op.type === 'add')    return [...items, { ...op.item }];
  if (op.type === 'update') return items.map((it) => (it.id === op.id ? { ...it, ...op.patch } : it));
  if (op.type === 'remove') return items.filter((it) => it.id !== op.id);
  return items;
}
\`\`\`

Every branch returns a **new** array — these are pure reducers, the exact discipline React state demands. Add appends a copy; update maps with a merge; remove filters.

The lifecycle: an op is born into \`pending\` (appears instantly in the projection) → the server confirms (op leaves \`pending\`, its effect arrives in the next \`serverItems\`) → or the server rejects (op leaves \`pending\` — the UI visibly rolls back, because the projection no longer includes it).

### Common mistakes

- Storing the projected list and trying to "un-apply" a failed op by hand. Derive, don't store — rollback is then just removing the op.
- Trusting the optimistic temp id. The server assigns the real id; reconciliation replaces the whole item.
`,
  [
    quiz({
      slug: 'quiz-derive-not-store',
      prompt: 'Why is the visible list computed as `project(serverItems, pending)` on every render instead of stored and edited in place?',
      options: [
        'Rollback is dropping the failed op from `pending`',
        'Projection is faster, since reading a stored array copies it on every render',
        'UI frameworks cannot render an array that is stored in component state',
        'It avoids keeping serverItems in memory',
      ],
      answer: 0,
      explanation:
        'If you store the merged list, undoing a failed "add" means writing the inverse (remove), undoing an update means remembering the old values — error-prone bookkeeping. Deriving means the pending list IS the truth about what is tentative: delete the op, re-project, done. This is the same derive-don\'t-store principle behind React\'s "computed during render" guidance.',
    }),
    quiz({
      slug: 'quiz-reconcile-truth',
      prompt: 'When the server responds to a confirmed add with its canonical state, who wins — the optimistic item (temp id) or the server row (real id)?',
      options: [
        'The server: replace serverItems and drop the confirmed op',
        'The optimistic item — the user saw it first',
        'They are merged field by field, client fields winning',
        'Whichever copy has the newer `updatedAt` timestamp wins the merge',
      ],
      answer: 0,
      explanation:
        'The server is the source of truth: it assigned the real id, applied defaults, maybe normalized data. The optimistic version existed only to hide latency. Reconciliation = replace serverItems with the authoritative copy + drop the acknowledged op; the projection then shows the real row seamlessly.',
    }),
    ...variants(
      [
        {
          slug: 'apply-op-add',
          title: 'Reducer: add',
          fn: 'applyAdd',
          desc: "takes `items` and an add op `{ opId, type: 'add', item }` and returns a new array with a copy of `op.item` appended",
          cases: [
            {
              args: [[{ id: 1, title: 'a' }], { opId: 'op-1', type: 'add', item: { id: 'tmp-1', title: 'b' } }],
              expect: [
                { id: 1, title: 'a' },
                { id: 'tmp-1', title: 'b' },
              ],
            },
            {
              args: [[], { opId: 'op-1', type: 'add', item: { id: 'tmp-9', title: 'first' } }],
              expect: [{ id: 'tmp-9', title: 'first' }],
            },
          ],
          sol: code`
            export function applyAdd(items, op) {
              return [...items, { ...op.item }];
            }
          `,
          hint: 'Spread the array, spread the item.',
          why: "Two spreads: a new array (so the old render's props are untouched) holding a copy of the item (so later mutations of the op cannot reach into rendered state). Temp ids like 'tmp-1' mark rows the server has not blessed yet.",
        },
        {
          slug: 'apply-op-update',
          title: 'Reducer: update',
          fn: 'applyUpdate',
          desc: "takes `items` and an update op `{ opId, type: 'update', id, patch }` and returns a new array where the matching item has the patch merged over it; no match → equal array",
          cases: [
            {
              args: [
                [
                  { id: 1, title: 'a', done: false },
                  { id: 2, title: 'b', done: false },
                ],
                { opId: 'op-1', type: 'update', id: 2, patch: { done: true } },
              ],
              expect: [
                { id: 1, title: 'a', done: false },
                { id: 2, title: 'b', done: true },
              ],
            },
            {
              args: [[{ id: 1, title: 'a' }], { opId: 'op-1', type: 'update', id: 99, patch: { title: 'z' } }],
              expect: [{ id: 1, title: 'a' }],
            },
          ],
          sol: code`
            export function applyUpdate(items, op) {
              return items.map((it) => (it.id === op.id ? { ...it, ...op.patch } : it));
            }
          `,
          hint: 'map with a conditional merge.',
          why: 'map + spread-merge is the canonical immutable update. The no-match case quietly returning an equivalent array matters: the target may have been deleted server-side while this op waited — the reducer must not crash.',
        },
        {
          slug: 'apply-op-remove',
          title: 'Reducer: remove',
          fn: 'applyRemove',
          desc: "takes `items` and a remove op `{ opId, type: 'remove', id }` and returns a new array without the matching item",
          cases: [
            {
              args: [
                [
                  { id: 1, title: 'a' },
                  { id: 2, title: 'b' },
                ],
                { opId: 'op-1', type: 'remove', id: 1 },
              ],
              expect: [{ id: 2, title: 'b' }],
            },
            {
              args: [[{ id: 1, title: 'a' }], { opId: 'op-1', type: 'remove', id: 42 }],
              expect: [{ id: 1, title: 'a' }],
            },
          ],
          sol: code`
            export function applyRemove(items, op) {
              return items.filter((it) => it.id !== op.id);
            }
          `,
          hint: 'filter out the id.',
          why: 'Removal by filtration again — the pattern carries straight over from the repository lesson, because immutable collection updates are the same three moves everywhere: append-copy, map-merge, filter-out.',
        },
      ],
      (p) =>
        pureFnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}. Pure: never mutate the inputs.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(items, op) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    pureFnEx({
      slug: 'project-state',
      title: 'project: what the user sees',
      prompt: code`
        Export \`project(state)\` where \`state = { serverItems, pending }\`. Replay every pending op (in order) over \`serverItems\` using the three reducers: add appends a copy of \`op.item\`; update merges \`op.patch\` into the matching id; remove filters the id out. Ops of any other type are ignored. Pure — inputs untouched.
      `,
      fn: 'project',
      cases: [
        { args: [BASE_STATE], expect: BASE_STATE.serverItems },
        {
          args: [
            {
              serverItems: BASE_STATE.serverItems,
              pending: [
                { opId: 'op-1', type: 'add', item: { id: 'tmp-1', title: 'New', done: false } },
                { opId: 'op-2', type: 'update', id: 2, patch: { done: true } },
              ],
            },
          ],
          expect: [
            { id: 1, title: 'Write spec', done: true },
            { id: 2, title: 'Build API', done: true },
            { id: 'tmp-1', title: 'New', done: false },
          ],
        },
        {
          args: [
            {
              serverItems: BASE_STATE.serverItems,
              pending: [{ opId: 'op-3', type: 'remove', id: 1 }],
            },
          ],
          expect: [{ id: 2, title: 'Build API', done: false }],
        },
      ],
      difficulty: 2,
      starter: 'export function project(state) {\n  // your code here\n}\n',
      solution: code`
        function applyOp(items, op) {
          if (op.type === 'add') return [...items, { ...op.item }];
          if (op.type === 'update')
            return items.map((it) => (it.id === op.id ? { ...it, ...op.patch } : it));
          if (op.type === 'remove') return items.filter((it) => it.id !== op.id);
          return items;
        }

        export function project(state) {
          return state.pending.reduce(applyOp, state.serverItems);
        }
      `,
      hints: [
        'reduce over pending with applyOp — serverItems is the seed.',
        'Each reducer branch already returns a new array, so serverItems is never touched.',
      ],
      explanation:
        'One reduce is the entire rendering model: confirmed truth as the seed, tentative ops folded over it in order. Because each reducer is pure, `project` is pure, and calling it on every render is safe — which is precisely how this pattern slots into React\'s render loop or a Zustand selector.',
    }),
    fnEx({
      slug: 'optimistic-lifecycle',
      title: 'enqueue / confirm / rollback',
      prompt: code`
        Export three pure functions over \`state = { serverItems, pending }\`:
        - \`enqueue(state, op)\` → new state with \`op\` appended to \`pending\`.
        - \`confirm(state, opId, serverItems)\` → new state where that op is removed from \`pending\` and \`serverItems\` is replaced by the given (authoritative) array.
        - \`rollback(state, opId)\` → new state where that op is removed from \`pending\` (serverItems untouched).
      `,
      fn: 'enqueue',
      cases: [
        {
          args: [BASE_STATE, { opId: 'op-1', type: 'remove', id: 1 }],
          expect: {
            serverItems: BASE_STATE.serverItems,
            pending: [{ opId: 'op-1', type: 'remove', id: 1 }],
          },
        },
      ],
      difficulty: 2,
      starter:
        'export function enqueue(state, op) {\n  // your code here\n}\n\nexport function confirm(state, opId, serverItems) {\n  // your code here\n}\n\nexport function rollback(state, opId) {\n  // your code here\n}\n',
      solution: code`
        export function enqueue(state, op) {
          return { ...state, pending: [...state.pending, op] };
        }

        export function confirm(state, opId, serverItems) {
          return {
            serverItems,
            pending: state.pending.filter((op) => op.opId !== opId),
          };
        }

        export function rollback(state, opId) {
          return { ...state, pending: state.pending.filter((op) => op.opId !== opId) };
        }
      `,
      hints: [
        'All three are one-liners built from spread and filter.',
        'confirm swaps in the server truth AND drops the op in the same transition.',
      ],
      explanation:
        'The op lifecycle as three transitions. Notice confirm and rollback share the "drop the op" half — the difference is only whether new server truth arrives with it. Rollback does not need to know what the op *did*: the projection recomputes without it, and the optimistic effect evaporates. That asymmetry (easy rollback, no inverse ops) is why the derive-don\'t-store architecture wins.',
    }),
    fnEx({
      slug: 'mark-failed-retry',
      title: 'Failure bookkeeping',
      prompt: code`
        Export two pure functions:
        - \`markFailed(state, opId)\` → new state where that pending op gets \`failed: true\` and \`retries\` = its current \`retries\` (or 0) + 1. Other ops untouched.
        - \`retryable(state, maxRetries)\` → the \`opId\`s of pending ops with \`failed: true\` and \`retries < maxRetries\`, in order.
      `,
      fn: 'retryable',
      cases: [
        {
          args: [
            {
              serverItems: [],
              pending: [
                { opId: 'a', type: 'remove', id: 1, failed: true, retries: 1 },
                { opId: 'b', type: 'remove', id: 2 },
                { opId: 'c', type: 'remove', id: 3, failed: true, retries: 3 },
              ],
            },
            3,
          ],
          expect: ['a'],
        },
        { args: [{ serverItems: [], pending: [] }, 3], expect: [] },
      ],
      difficulty: 2,
      starter:
        'export function markFailed(state, opId) {\n  // your code here\n}\n\nexport function retryable(state, maxRetries) {\n  // your code here\n}\n',
      solution: code`
        export function markFailed(state, opId) {
          return {
            ...state,
            pending: state.pending.map((op) =>
              op.opId === opId ? { ...op, failed: true, retries: (op.retries ?? 0) + 1 } : op
            ),
          };
        }

        export function retryable(state, maxRetries) {
          return state.pending
            .filter((op) => op.failed === true && (op.retries ?? 0) < maxRetries)
            .map((op) => op.opId);
        }
      `,
      hints: [
        'markFailed is a map-with-merge keyed on opId; (op.retries ?? 0) + 1 handles the first failure.',
        'retryable: filter on failed && retries below the cap, map to ids.',
      ],
      explanation:
        'Keeping a failed op in `pending` (flagged, counted) instead of dropping it is a product decision: the UI can show "retrying..." on the affected row because the projection still includes the op. The retry cap is where that optimism ends — beyond it, the app rolls the op back and tells the user. `?? 0` makes the counter self-initializing.',
    }),
    ...variants(
      [
        {
          slug: 'has-pending-for',
          title: 'Is this row tentative?',
          fn: 'hasPendingFor',
          desc: "returns `true` when any pending op touches the item with the given id — an update/remove op whose `op.id` matches, or an add op whose `op.item.id` matches (args: state, id)",
          cases: [
            {
              args: [
                { serverItems: [], pending: [{ opId: 'a', type: 'update', id: 2, patch: {} }] },
                2,
              ],
              expect: true,
            },
            {
              args: [
                { serverItems: [], pending: [{ opId: 'a', type: 'add', item: { id: 'tmp-1', title: 'x' } }] },
                'tmp-1',
              ],
              expect: true,
            },
            {
              args: [{ serverItems: [], pending: [{ opId: 'a', type: 'remove', id: 9 }] }, 2],
              expect: false,
            },
          ],
          sol: code`
            export function hasPendingFor(state, id) {
              return state.pending.some(
                (op) => op.id === id || (op.item !== undefined && op.item.id === id)
              );
            }
          `,
          hint: 'some() over pending; add ops carry the id inside op.item.',
          why: 'UIs dim or spin rows with in-flight changes, and this predicate is that lookup. The two id locations (op.id for update/remove, op.item.id for add) reflect the op shapes — a small asymmetry worth encapsulating once instead of re-deriving in every component.',
        },
        {
          slug: 'next-temp-id',
          title: 'Mint a temp id',
          fn: 'nextTempId',
          desc: "returns the next optimistic id: scan items for ids matching `'tmp-N'` (N an integer), and return `'tmp-' + (highest N + 1)`; with no temp ids present return `'tmp-1'`",
          cases: [
            { args: [[{ id: 1 }, { id: 'tmp-2' }, { id: 'tmp-5' }]], expect: 'tmp-6' },
            { args: [[{ id: 1 }, { id: 2 }]], expect: 'tmp-1' },
            { args: [[]], expect: 'tmp-1' },
          ],
          sol: code`
            export function nextTempId(items) {
              let highest = 0;
              for (const item of items) {
                const match = /^tmp-(\\d+)$/.exec(String(item.id));
                if (match) highest = Math.max(highest, Number(match[1]));
              }
              return 'tmp-' + (highest + 1);
            }
          `,
          hint: 'A regex with a capture group pulls N out; track the max.',
          why: "Temp ids must be unmistakably not-server-ids (hence the prefix) and unique among themselves (hence max+1). When the server confirms, reconciliation swaps the whole row for one with a real id — 'tmp-' never reaches the database.",
        },
        {
          slug: 'is-synced',
          title: 'Sync indicator',
          fn: 'isSynced',
          desc: 'returns `true` exactly when `state.pending` is empty — everything the user sees is server-confirmed',
          cases: [
            { args: [{ serverItems: [{ id: 1 }], pending: [] }], expect: true },
            { args: [{ serverItems: [], pending: [{ opId: 'a', type: 'remove', id: 1 }] }], expect: false },
          ],
          sol: 'export function isSynced(state) {\n  return state.pending.length === 0;\n}',
          hint: 'pending.length === 0.',
          why: 'The "All changes saved" label in every editor is literally this predicate on the pending queue. Its triviality is the architecture’s virtue: because tentative-ness is reified as a queue, "are we synced?" is a length check rather than a diff.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'process-responses-challenge',
      title: 'Challenge: processResponses',
      prompt: code`
        Export \`processResponses(state, responses)\` — \`responses\` is an array of \`{ opId, ok, serverItems? }\` processed **in order** against \`state = { serverItems, pending }\`:
        - \`ok: true\` → remove that op from pending; if the response carries \`serverItems\`, it replaces the state's serverItems.
        - \`ok: false\` → mark that op \`failed: true\` and increment \`retries\` (from 0 if absent). Then, if its retries have now **reached 3**, remove it from pending entirely (giving up).
        Responses for unknown opIds change nothing. Pure function; return the final state.
      `,
      fn: 'processResponses',
      cases: [
        {
          args: [
            {
              serverItems: [{ id: 1, title: 'a', done: false }],
              pending: [
                { opId: 'op-1', type: 'add', item: { id: 'tmp-1', title: 'b', done: false } },
                { opId: 'op-2', type: 'update', id: 1, patch: { done: true } },
              ],
            },
            [
              {
                opId: 'op-1',
                ok: true,
                serverItems: [
                  { id: 1, title: 'a', done: false },
                  { id: 2, title: 'b', done: false },
                ],
              },
              { opId: 'op-2', ok: false },
            ],
          ],
          expect: {
            serverItems: [
              { id: 1, title: 'a', done: false },
              { id: 2, title: 'b', done: false },
            ],
            pending: [{ opId: 'op-2', type: 'update', id: 1, patch: { done: true }, failed: true, retries: 1 }],
          },
        },
        {
          args: [
            {
              serverItems: [],
              pending: [{ opId: 'x', type: 'remove', id: 1, failed: true, retries: 2 }],
            },
            [{ opId: 'x', ok: false }],
          ],
          expect: { serverItems: [], pending: [] },
        },
        {
          args: [
            { serverItems: [{ id: 1 }], pending: [{ opId: 'a', type: 'remove', id: 1 }] },
            [{ opId: 'ghost', ok: true }],
          ],
          expect: { serverItems: [{ id: 1 }], pending: [{ opId: 'a', type: 'remove', id: 1 }] },
        },
      ],
      difficulty: 3,
      starter: 'export function processResponses(state, responses) {\n  // your code here\n}\n',
      solution: code`
        export function processResponses(state, responses) {
          let current = state;
          for (const response of responses) {
            const target = current.pending.find((op) => op.opId === response.opId);
            if (!target) continue;
            if (response.ok) {
              current = {
                serverItems: response.serverItems ?? current.serverItems,
                pending: current.pending.filter((op) => op.opId !== response.opId),
              };
            } else {
              const retries = (target.retries ?? 0) + 1;
              current = {
                ...current,
                pending:
                  retries >= 3
                    ? current.pending.filter((op) => op.opId !== response.opId)
                    : current.pending.map((op) =>
                        op.opId === response.opId ? { ...op, failed: true, retries } : op
                      ),
              };
            }
          }
          return current;
        }
      `,
      hints: [
        'Fold the responses over the state: let current = state; reassign per response.',
        'Failure path: compute the NEW retry count first, then decide mark-vs-drop.',
        'Unknown opIds: find returns undefined → continue without touching state.',
      ],
      explanation:
        'This is the client\'s sync loop: a batch of server verdicts folded over local state, each one either promoting an op into confirmed truth or pushing it toward the retry cliff. Computing the new retry count *before* choosing mark-or-drop is the subtle bit — at 2 prior retries, this failure is the third strike and the op is abandoned, which the second case pins exactly. The unknown-opId guard makes the loop safe against duplicate or late responses.',
    }),
  ]
);

// ---------- Lesson: capstone-drills ----------

const capstoneLesson = lesson(
  'capstone-drills',
  'Capstone: Assembling the API',
  `
## Everything, wired together

This lesson wires the course's parts into one todos API: route matching → auth middleware → validation → service rules → repository → response envelope. It is a **rehearsal**: requests and responses here are plain objects, so you can run it in the browser. The real assembly is the task-api project in your own editor (linked at the end of this lesson), with Express, SQLite and tests checked by \`bf check\`. The convention in these drills:

- Requests are plain objects: \`{ method, path, params, query, body, headers }\`.
- Tests build a fake \`res\` recorder: \`{ statusCode: 200, body: undefined, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; } }\`.
- An API is a factory returning \`{ handle(req, res) }\`, with its state held in the factory closure — consecutive \`handle\` calls see each other's writes, exactly like requests hitting one server process.

### Worked example: matching a route pattern

\`\`\`js
function matchRoute(pattern, path) {
  const patternParts = pattern.split('/');
  const pathParts = path.split('/');
  if (patternParts.length !== pathParts.length) return null;
  const params = {};
  for (let i = 0; i < patternParts.length; i++) {
    if (patternParts[i].startsWith(':')) {
      params[patternParts[i].slice(1)] = pathParts[i];   // capture
    } else if (patternParts[i] !== pathParts[i]) {
      return null;                                        // literal mismatch
    }
  }
  return params;
}
\`\`\`

Split both on \`/\`; lengths must agree; each pattern segment either captures (\`:id\` stores the path segment under \`id\`) or must match literally. \`matchRoute('/todos/:id', '/todos/42')\` → \`{ id: '42' }\` — note the value is a **string**; converting to a number is the handler's job.

### Common mistakes

- Forgetting that captured params are strings — \`findById(42)\` vs \`findById('42')\` with strict equality.
- Responding twice (e.g. a 404 then falling through to a 200). One request, one response, early returns.
- Status code drift: created is **201**, deleted-with-no-body is **204**, missing is **404** — the capstone tests pin every one.
`,
  [
    quiz({
      slug: 'quiz-middleware-order',
      prompt: 'In the stack auth → validation → service, why does auth run first?',
      options: [
        'So unauthenticated callers cost no further work and learn nothing',
        'Auth sets the session cookie, which the body parser needs to read the body',
        'The order never matters, as long as all three checks run before the service',
        'Because 401 is numerically lower than 422',
      ],
      answer: 0,
      explanation:
        'Order is both economics and security: rejecting at the door costs one header parse, and an anonymous caller must not be able to probe which bodies validate or which ids exist (a 422-before-401 would leak exactly that). Generally: cheapest and most security-critical checks first.',
    }),
    quiz({
      slug: 'quiz-status-codes',
      prompt: 'A REST API: successful POST creating a todo, successful DELETE with nothing to say, GET for a missing id. The three status codes?',
      options: ['201, 204, 404', '200, 200, 400', '201, 200, 500', '204, 201, 404'],
      answer: 0,
      explanation:
        '201 Created acknowledges a new resource (body: the created row). 204 No Content is success with deliberately no body — the standard DELETE answer. 404 for an id that is not there. Clients and tooling key behavior off these exact numbers, which is why the capstone tests pin them.',
    }),
    fnEx({
      slug: 'match-route',
      title: 'matchRoute',
      prompt: code`
        Export \`matchRoute(pattern, path)\`: split both on \`/\`; same segment count required; \`:name\` segments capture the path segment (as a string) under \`name\`; literal segments must match exactly. Return the params object (\`{}\` when the pattern has no captures), or \`null\` on any mismatch.
      `,
      fn: 'matchRoute',
      cases: [
        { args: ['/todos/:id', '/todos/42'], expect: { id: '42' } },
        { args: ['/todos', '/todos'], expect: {} },
        { args: ['/todos/:id', '/users/42'], expect: null },
        { args: ['/todos/:id', '/todos'], expect: null },
        { args: ['/users/:userId/todos/:id', '/users/7/todos/9'], expect: { userId: '7', id: '9' } },
      ],
      difficulty: 2,
      starter: 'export function matchRoute(pattern, path) {\n  // your code here\n}\n',
      solution: code`
        export function matchRoute(pattern, path) {
          const patternParts = pattern.split('/');
          const pathParts = path.split('/');
          if (patternParts.length !== pathParts.length) return null;
          const params = {};
          for (let i = 0; i < patternParts.length; i++) {
            if (patternParts[i].startsWith(':')) {
              params[patternParts[i].slice(1)] = pathParts[i];
            } else if (patternParts[i] !== pathParts[i]) {
              return null;
            }
          }
          return params;
        }
      `,
      hints: [
        'Length check first — /todos cannot match /todos/:id.',
        'slice(1) strips the colon to get the param name.',
      ],
      explanation:
        'This 15-line function is the core of Express routing: patterns are segment templates, params are captured text. Returning `{}` (truthy-ish but empty) for a parameterless match versus `null` for a miss lets callers write `if (params)` — but note captured values stay strings, a fact two exercises from now will care about.',
    }),
    fnEx({
      slug: 'find-route',
      title: 'Route table lookup',
      prompt: code`
        Export \`findRoute(routes, method, path)\` where \`routes\` is an array of \`{ method, pattern, name }\`. Return \`{ name, params }\` for the **first** route whose method matches (exact string) and whose pattern matches the path by the \`matchRoute\` rules — or \`null\` if none match.
      `,
      fn: 'findRoute',
      cases: [
        {
          args: [
            [
              { method: 'GET', pattern: '/todos', name: 'list' },
              { method: 'POST', pattern: '/todos', name: 'create' },
              { method: 'GET', pattern: '/todos/:id', name: 'show' },
            ],
            'GET',
            '/todos/8',
          ],
          expect: { name: 'show', params: { id: '8' } },
        },
        {
          args: [
            [
              { method: 'GET', pattern: '/todos', name: 'list' },
              { method: 'POST', pattern: '/todos', name: 'create' },
            ],
            'POST',
            '/todos',
          ],
          expect: { name: 'create', params: {} },
        },
        {
          args: [[{ method: 'GET', pattern: '/todos', name: 'list' }], 'DELETE', '/todos'],
          expect: null,
        },
      ],
      difficulty: 2,
      starter: 'export function findRoute(routes, method, path) {\n  // your code here\n}\n',
      solution: code`
        function matchRoute(pattern, path) {
          const patternParts = pattern.split('/');
          const pathParts = path.split('/');
          if (patternParts.length !== pathParts.length) return null;
          const params = {};
          for (let i = 0; i < patternParts.length; i++) {
            if (patternParts[i].startsWith(':')) {
              params[patternParts[i].slice(1)] = pathParts[i];
            } else if (patternParts[i] !== pathParts[i]) {
              return null;
            }
          }
          return params;
        }

        export function findRoute(routes, method, path) {
          for (const route of routes) {
            if (route.method !== method) continue;
            const params = matchRoute(route.pattern, path);
            if (params !== null) return { name: route.name, params };
          }
          return null;
        }
      `,
      hints: [
        'Loop in order; first match wins — registration order is precedence.',
        'Check params !== null, not truthiness: {} is a successful parameterless match.',
      ],
      explanation:
        'First-match-wins makes route order meaningful, exactly as in Express — register `/todos/stats` before `/todos/:id` or `stats` becomes an id. The `params !== null` check is the trap this exercise exists for: an empty params object is a *successful* match, and `if (params)` would accidentally work while `if (params.length)` or similar would not.',
    }),
    codeEx({
      slug: 'respond-helpers',
      title: 'Response helpers',
      prompt: code`
        Fake-res convention as usual (\`status(c)\` chains, \`json(b)\` records).
        Export three helpers:
        - \`sendJson(res, status, body)\` → \`res.status(status).json(body)\`.
        - \`sendNotFound(res)\` → status 404, body \`{ error: 'not found' }\`.
        - \`sendNoContent(res)\` → status 204, body \`null\` (via \`json(null)\`).
      `,
      difficulty: 1,
      starter:
        'export function sendJson(res, status, body) {\n  // your code here\n}\n\nexport function sendNotFound(res) {\n  // your code here\n}\n\nexport function sendNoContent(res) {\n  // your code here\n}\n',
      solution: code`
        export function sendJson(res, status, body) {
          res.status(status).json(body);
        }

        export function sendNotFound(res) {
          res.status(404).json({ error: 'not found' });
        }

        export function sendNoContent(res) {
          res.status(204).json(null);
        }
      `,
      tests: [
        {
          name: 'sendJson sets both status and body',
          code:
            "assert.equal(typeof mod.sendJson, 'function', 'export sendJson');\n" +
            MK_RES +
            'const res = mkRes();\n' +
            'mod.sendJson(res, 201, { id: 1 });\n' +
            'assert.equal(res.statusCode, 201);\n' +
            'assert.deepStrictEqual(res.body, { id: 1 });',
        },
        {
          name: 'sendNotFound is the canonical 404',
          code:
            MK_RES +
            'const res = mkRes();\n' +
            'mod.sendNotFound(res);\n' +
            'assert.equal(res.statusCode, 404);\n' +
            "assert.deepStrictEqual(res.body, { error: 'not found' });",
        },
        {
          name: 'sendNoContent is 204 with null body',
          code:
            MK_RES +
            'const res = mkRes();\n' +
            'mod.sendNoContent(res);\n' +
            'assert.equal(res.statusCode, 204);\n' +
            'assert.equal(res.body, null);',
        },
      ],
      hints: ['Each helper is one chained res call.'],
      explanation:
        'Named response helpers keep the big handlers below readable and make the API\'s error vocabulary consistent — every 404 in the capstone says exactly `{ error: \'not found\' }` because exactly one function says it. Boring functions, disproportionate payoff.',
    }),
    quiz({
      slug: 'quiz-single-response',
      prompt: 'A handler calls `res.status(404).json({...})` for a missing row but forgets to `return`, so execution continues into the 200 path. In our fake-res model, what does the test observe?',
      options: [
        'statusCode 200 and the success body',
        'The fake res throws on the second json call',
        'Both responses are recorded as an array',
        'statusCode 404 is kept because the first write wins',
      ],
      answer: 0,
      explanation:
        'The recorder (like a real res, roughly) just keeps assigning — last write wins, so the forgotten return turns a correct 404 into a bogus 200. Real Express logs "headers already sent" instead, which is louder but still a bug. Either way the cure is the same discipline used in every exercise here: respond and `return`, one response per request.',
    }),
    fnEx({
      slug: 'parse-query-string',
      title: 'Parse a query string',
      prompt: code`
        Export \`parseQuery(raw)\` turning \`'done=true&page=2'\` into \`{ done: 'true', page: '2' }\`:
        - an empty string returns \`{}\`;
        - split on \`&\`, then each pair on the FIRST \`=\` (a pair without \`=\` gets value \`''\`);
        - decode keys and values with \`decodeURIComponent\`.
        All values stay strings.
      `,
      fn: 'parseQuery',
      cases: [
        { args: ['done=true&page=2'], expect: { done: 'true', page: '2' } },
        { args: [''], expect: {} },
        { args: ['q=hello%20world'], expect: { q: 'hello world' } },
        { args: ['flag'], expect: { flag: '' } },
      ],
      difficulty: 2,
      starter: 'export function parseQuery(raw) {\n  // your code here\n}\n',
      solution: code`
        export function parseQuery(raw) {
          if (raw === '') return {};
          const out = {};
          for (const pair of raw.split('&')) {
            const eq = pair.indexOf('=');
            const key = eq === -1 ? pair : pair.slice(0, eq);
            const value = eq === -1 ? '' : pair.slice(eq + 1);
            out[decodeURIComponent(key)] = decodeURIComponent(value);
          }
          return out;
        }
      `,
      hints: [
        "Guard '' first (''.split('&') is [''], not []).",
        'indexOf("=") handles values that themselves contain = (slice, not split).',
      ],
      explanation:
        "This is what populated `req.query` all along. Everything stays a string on purpose — '2' not 2, 'true' not true — because the query string has no types; the parse/clamp/translate steps you built in pagination and the final boss are the typed layer on top. First-equals splitting keeps values like base64 cursors (which can contain '=') intact.",
    }),
    fnEx({
      slug: 'normalize-path',
      title: 'Normalize the path',
      prompt:
        "Export `normalizePath(path)`: strip a single trailing `/` (so `'/todos/'` matches the `'/todos'` route), but leave the root path `'/'` alone, and leave paths without a trailing slash unchanged.",
      fn: 'normalizePath',
      cases: [
        { args: ['/todos/'], expect: '/todos' },
        { args: ['/todos'], expect: '/todos' },
        { args: ['/'], expect: '/' },
        { args: ['/todos/42/'], expect: '/todos/42' },
      ],
      difficulty: 2,
      starter: 'export function normalizePath(path) {\n  // your code here\n}\n',
      solution: code`
        export function normalizePath(path) {
          if (path.length > 1 && path.endsWith('/')) return path.slice(0, -1);
          return path;
        }
      `,
      hints: ['Two conditions guard the slice: longer than 1, and actually ends with /.'],
      explanation:
        "Browsers, proxies, and humans disagree about trailing slashes, so routers normalize before matching — otherwise `/todos/` 404s while `/todos` works and the bug report says \"it works sometimes\". The `length > 1` guard protects the root path, whose slash is the entire path.",
    }),
    fnEx({
      slug: 'build-path',
      title: 'matchRoute in reverse',
      prompt:
        "Export `buildPath(pattern, params)` — the inverse of `matchRoute`: replace each `:name` segment of the pattern with `String(params[name])`, leaving literal segments alone. `buildPath('/todos/:id', { id: 42 })` → `'/todos/42'`.",
      fn: 'buildPath',
      cases: [
        { args: ['/todos/:id', { id: 42 }], expect: '/todos/42' },
        { args: ['/users/:userId/todos/:id', { userId: 7, id: 9 }], expect: '/users/7/todos/9' },
        { args: ['/todos', {}], expect: '/todos' },
      ],
      difficulty: 2,
      starter: 'export function buildPath(pattern, params) {\n  // your code here\n}\n',
      solution: code`
        export function buildPath(pattern, params) {
          return pattern
            .split('/')
            .map((part) => (part.startsWith(':') ? String(params[part.slice(1)]) : part))
            .join('/');
        }
      `,
      hints: ['split / map / join; the map swaps :name segments for their param values.'],
      explanation:
        'Clients need this half: the server matches patterns to paths, the client builds paths from patterns — one route table, two directions, as in every router library (`router.url("show", { id })`). Keeping both functions over the same pattern syntax means a route renamed in one place updates every link.',
    }),
    codeEx({
      slug: 'flow-auth-validate-create',
      title: 'One route, full stack',
      prompt: code`
        Fake-res convention as usual. Export \`makeCreateHandler({ repo, now, idGen, nowMs })\` returning a handler \`(req, res)\` for \`POST /todos\` that runs the full stack in order:
        1. **Auth**: \`req.headers.authorization\` must be \`'Bearer <token>'\` with token = base64url JSON \`{ sub: string, exp: number }\` and \`exp > nowMs\`. Failures → 401 with \`{ error: 'missing token' | 'invalid token' | 'token expired' }\` (same rules as the auth lesson).
        2. **Validate**: \`req.body.title\` must be a string that is non-blank after trim → else 422 \`{ errors: { title: ['required'] } }\`.
        3. **Create**: \`{ id: idGen(), title: trimmed, done: false, createdAt: now(), ownerId: payload.sub }\`, insert via \`repo.insert\`, respond **201** with the todo.
      `,
      difficulty: 3,
      starter: code`
        export function makeCreateHandler({ repo, now, idGen, nowMs }) {
          return (req, res) => {
            // your code here
          };
        }
      `,
      solution: code`
        function authenticate(req, nowMs) {
          const header = req.headers.authorization;
          if (typeof header !== 'string' || !header.startsWith('Bearer ') || header.length <= 7) {
            return { ok: false, error: 'missing token' };
          }
          let payload;
          try {
            payload = JSON.parse(Buffer.from(header.slice(7), 'base64url').toString());
          } catch {
            payload = null;
          }
          if (
            payload === null ||
            typeof payload !== 'object' ||
            typeof payload.sub !== 'string' ||
            typeof payload.exp !== 'number'
          ) {
            return { ok: false, error: 'invalid token' };
          }
          if (payload.exp <= nowMs) return { ok: false, error: 'token expired' };
          return { ok: true, userId: payload.sub };
        }

        export function makeCreateHandler({ repo, now, idGen, nowMs }) {
          return (req, res) => {
            const auth = authenticate(req, nowMs);
            if (!auth.ok) {
              res.status(401).json({ error: auth.error });
              return;
            }
            const title = req.body?.title;
            if (typeof title !== 'string' || title.trim() === '') {
              res.status(422).json({ errors: { title: ['required'] } });
              return;
            }
            const todo = {
              id: idGen(),
              title: title.trim(),
              done: false,
              createdAt: now(),
              ownerId: auth.userId,
            };
            repo.insert(todo);
            res.status(201).json(todo);
          };
        }
      `,
      tests: [
        {
          name: 'happy path: 201 with the deterministic todo',
          code:
            "assert.equal(typeof mod.makeCreateHandler, 'function', 'export makeCreateHandler');\n" +
            'const inserted = [];\n' +
            'const repo = { insert: (row) => inserted.push(row) };\n' +
            'let n = 0;\n' +
            "const handler = mod.makeCreateHandler({ repo, now: () => 900, idGen: () => 'id-' + ++n, nowMs: 1000 });\n" +
            "const token = Buffer.from(JSON.stringify({ sub: 'u1', exp: 5000 })).toString('base64url');\n" +
            MK_RES +
            'const res = mkRes();\n' +
            "handler({ headers: { authorization: 'Bearer ' + token }, body: { title: '  Ship it ' } }, res);\n" +
            'assert.equal(res.statusCode, 201);\n' +
            "assert.deepStrictEqual(res.body, { id: 'id-1', title: 'Ship it', done: false, createdAt: 900, ownerId: 'u1' });\n" +
            'assert.equal(inserted.length, 1);',
        },
        {
          name: 'no token: 401 before validation (no insert)',
          code:
            'const inserted = [];\n' +
            'const repo = { insert: (row) => inserted.push(row) };\n' +
            "const handler = mod.makeCreateHandler({ repo, now: () => 0, idGen: () => 'x', nowMs: 1000 });\n" +
            MK_RES +
            'const res = mkRes();\n' +
            'handler({ headers: {}, body: {} }, res);\n' +
            'assert.equal(res.statusCode, 401);\n' +
            "assert.deepStrictEqual(res.body, { error: 'missing token' });\n" +
            'assert.equal(inserted.length, 0);',
        },
        {
          name: 'expired token: 401 token expired',
          code:
            'const repo = { insert: () => {} };\n' +
            "const handler = mod.makeCreateHandler({ repo, now: () => 0, idGen: () => 'x', nowMs: 9999 });\n" +
            "const token = Buffer.from(JSON.stringify({ sub: 'u1', exp: 500 })).toString('base64url');\n" +
            MK_RES +
            'const res = mkRes();\n' +
            "handler({ headers: { authorization: 'Bearer ' + token }, body: { title: 'ok' } }, res);\n" +
            'assert.equal(res.statusCode, 401);\n' +
            "assert.deepStrictEqual(res.body, { error: 'token expired' });",
        },
        {
          name: 'authenticated but blank title: 422 with field errors',
          code:
            'const repo = { insert: () => {} };\n' +
            "const handler = mod.makeCreateHandler({ repo, now: () => 0, idGen: () => 'x', nowMs: 10 });\n" +
            "const token = Buffer.from(JSON.stringify({ sub: 'u1', exp: 5000 })).toString('base64url');\n" +
            MK_RES +
            'const res = mkRes();\n' +
            "handler({ headers: { authorization: 'Bearer ' + token }, body: { title: '   ' } }, res);\n" +
            'assert.equal(res.statusCode, 422);\n' +
            "assert.deepStrictEqual(res.body, { errors: { title: ['required'] } });",
        },
        {
          name: 'auth edges: a bare "Bearer ", exp equal to now, and a token whose payload is null',
          code:
            'const repo = { insert: () => {} };\n' +
            "const handler = mod.makeCreateHandler({ repo, now: () => 0, idGen: () => 'x', nowMs: 1000 });\n" +
            MK_RES +
            "const run = (authorization, res) => handler({ headers: { authorization }, body: { title: 'ok' } }, res);\n" +
            "const at = (p) => 'Bearer ' + Buffer.from(JSON.stringify(p)).toString('base64url');\n" +
            "for (const [authorization, error] of [['Bearer ', 'missing token'], [at({ sub: 'u1', exp: 1000 }), 'token expired'], [at(null), 'invalid token']]) {\n" +
            '  const res = mkRes();\n' +
            '  run(authorization, res);\n' +
            "  assert.deepStrictEqual([res.statusCode, res.body], [401, { error }], 'authorization ' + JSON.stringify(authorization));\n" +
            '}',
        },
      ],
      hints: [
        'Three stages, three early returns; the create code only runs when both gates passed.',
        'ownerId comes from the TOKEN (auth.userId), never from the body — clients do not pick their identity.',
        'The no-insert assertions enforce that failed gates have zero side effects.',
      ],
      explanation:
        'The ownership line is the one that matters most: `ownerId` is taken from the verified token, so a client cannot create todos as someone else by lying in the body — identity flows from auth, data flows from validation, and they meet only in the create step. The test ordering (401 before 400, both before any insert) pins the gate sequence the quiz argued for.',
    }),
    codeEx({
      slug: 'make-api-memory',
      title: 'Challenge: makeApi() — in-memory todos',
      prompt: code`
        Fake-res convention as usual. Export \`makeApi()\` returning \`{ handle(req, res) }\` with in-memory state in the closure and these routes (match on \`req.method\` and \`req.path\`; the \`:id\` segment is numeric — convert with \`Number(...)\`):
        - \`POST /todos\` — body \`{ title }\`; missing/non-string/blank-after-trim → 422 \`{ error: 'title is required' }\`; else create \`{ id, title: trimmed, done: false }\` (ids 1, 2, 3, ... in creation order, never reused) → 201 with the todo.
        - \`GET /todos\` — 200 with the array of all todos (creation order).
        - \`GET /todos/:id\` — 200 with the todo, or 404 \`{ error: 'not found' }\`.
        - \`PATCH /todos/:id\` — merge \`body.title\` (string) and/or \`body.done\` (boolean) if present; ignore other fields; 200 with the updated todo, or 404.
        - \`DELETE /todos/:id\` — remove; 204 with \`json(null)\`, or 404.
        - anything else → 404 \`{ error: 'not found' }\`.
      `,
      difficulty: 3,
      starter: code`
        export function makeApi() {
          // your state here
          return {
            handle(req, res) {
              // your code here
            },
          };
        }
      `,
      solution: code`
        export function makeApi() {
          const todos = [];
          let nextId = 1;

          const notFound = (res) => res.status(404).json({ error: 'not found' });

          return {
            handle(req, res) {
              const { method, path } = req;
              const idMatch = path.match(/^\\/todos\\/([^/]+)$/);

              if (method === 'POST' && path === '/todos') {
                const title = req.body?.title;
                if (typeof title !== 'string' || title.trim() === '') {
                  res.status(422).json({ error: 'title is required' });
                  return;
                }
                const todo = { id: nextId++, title: title.trim(), done: false };
                todos.push(todo);
                res.status(201).json({ ...todo });
                return;
              }

              if (method === 'GET' && path === '/todos') {
                res.status(200).json(todos.map((t) => ({ ...t })));
                return;
              }

              if (idMatch) {
                const id = Number(idMatch[1]);
                const index = todos.findIndex((t) => t.id === id);
                if (method === 'GET') {
                  if (index === -1) return void notFound(res);
                  res.status(200).json({ ...todos[index] });
                  return;
                }
                if (method === 'PATCH') {
                  if (index === -1) return void notFound(res);
                  const patch = {};
                  if (typeof req.body?.title === 'string') patch.title = req.body.title;
                  if (typeof req.body?.done === 'boolean') patch.done = req.body.done;
                  todos[index] = { ...todos[index], ...patch, id };
                  res.status(200).json({ ...todos[index] });
                  return;
                }
                if (method === 'DELETE') {
                  if (index === -1) return void notFound(res);
                  todos.splice(index, 1);
                  res.status(204).json(null);
                  return;
                }
              }

              notFound(res);
            },
          };
        }
      `,
      tests: [
        {
          name: 'create → list → get: the full read path',
          code:
            "assert.equal(typeof mod.makeApi, 'function', 'export makeApi');\n" +
            'const api = mod.makeApi();\n' +
            MK_RES +
            'let res = mkRes();\n' +
            "api.handle({ method: 'POST', path: '/todos', body: { title: '  Ship it ' }, headers: {}, query: {}, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 201);\n' +
            "assert.deepStrictEqual(res.body, { id: 1, title: 'Ship it', done: false });\n" +
            'res = mkRes();\n' +
            "api.handle({ method: 'POST', path: '/todos', body: { title: 'Write tests' }, headers: {}, query: {}, params: {} }, res);\n" +
            "assert.deepStrictEqual(res.body, { id: 2, title: 'Write tests', done: false });\n" +
            'res = mkRes();\n' +
            "api.handle({ method: 'GET', path: '/todos', body: null, headers: {}, query: {}, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 200);\n' +
            'assert.equal(res.body.length, 2);\n' +
            'res = mkRes();\n' +
            "api.handle({ method: 'GET', path: '/todos/2', body: null, headers: {}, query: {}, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 200);\n' +
            "assert.deepStrictEqual(res.body, { id: 2, title: 'Write tests', done: false });",
        },
        {
          name: 'patch merges only title/done and protects the id',
          code:
            'const api = mod.makeApi();\n' +
            MK_RES +
            'let res = mkRes();\n' +
            "api.handle({ method: 'POST', path: '/todos', body: { title: 'a' }, headers: {}, query: {}, params: {} }, res);\n" +
            'res = mkRes();\n' +
            "api.handle({ method: 'PATCH', path: '/todos/1', body: { done: true, id: 999, hacker: 'x' }, headers: {}, query: {}, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 200);\n' +
            "assert.deepStrictEqual(res.body, { id: 1, title: 'a', done: true });",
        },
        {
          name: 'delete → 204, then the id is gone (404) and ids are not reused',
          code:
            'const api = mod.makeApi();\n' +
            MK_RES +
            'let res = mkRes();\n' +
            "api.handle({ method: 'POST', path: '/todos', body: { title: 'a' }, headers: {}, query: {}, params: {} }, res);\n" +
            'res = mkRes();\n' +
            "api.handle({ method: 'DELETE', path: '/todos/1', body: null, headers: {}, query: {}, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 204);\n' +
            'assert.equal(res.body, null);\n' +
            'res = mkRes();\n' +
            "api.handle({ method: 'GET', path: '/todos/1', body: null, headers: {}, query: {}, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 404);\n' +
            "assert.deepStrictEqual(res.body, { error: 'not found' });\n" +
            'res = mkRes();\n' +
            "api.handle({ method: 'POST', path: '/todos', body: { title: 'b' }, headers: {}, query: {}, params: {} }, res);\n" +
            "assert.equal(res.body.id, 2, 'deleted ids must never be reused');",
        },
        {
          name: 'blank title 422; unknown routes 404',
          code:
            'const api = mod.makeApi();\n' +
            MK_RES +
            'let res = mkRes();\n' +
            "api.handle({ method: 'POST', path: '/todos', body: { title: '  ' }, headers: {}, query: {}, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 422);\n' +
            "assert.deepStrictEqual(res.body, { error: 'title is required' });\n" +
            'res = mkRes();\n' +
            "api.handle({ method: 'GET', path: '/users', body: null, headers: {}, query: {}, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 404);\n' +
            'res = mkRes();\n' +
            "api.handle({ method: 'PUT', path: '/todos/1', body: {}, headers: {}, query: {}, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 404);',
        },
      ],
      hints: [
        'Keep todos and a nextId counter in the factory closure; a separate counter (not max+1) makes never-reuse trivial.',
        'Dispatch: exact-path routes first, then one regex/split for /todos/:id with the method switch inside.',
        'PATCH builds an explicit patch object from the two allowed fields — never spread req.body.',
      ],
      explanation:
        'A real REST resource in ~50 lines, and every design decision earlier lessons argued for shows up in a test: sequential never-reused ids (the counter outlives deletes), allowlisted PATCH fields (the `hacker` key dies silently), 201/204/404 pinned per route, and state that persists across `handle` calls because the closure *is* the server process. This is the reference model to keep in your head whenever you stand up a real Express app.',
    }),
    codeEx({
      slug: 'make-api-sqlite',
      title: 'Challenge: SQL-backed makeApi(db)',
      prompt: code`
        Fake-res convention as usual. Export \`makeApi(db)\` — same routes and status codes as the in-memory version, but backed by the table \`todos (id INTEGER PRIMARY KEY, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0)\` (already created by the test; \`done\` is 0/1 in responses):
        - \`POST /todos\` — blank/missing title → 422 \`{ error: 'title is required' }\`; else INSERT (trimmed title), 201 with \`{ id, title, done: 0 }\` (id from \`Number(info.lastInsertRowid)\`).
        - \`GET /todos\` — 200, all rows ordered by id, each spread into a plain object.
        - \`GET /todos/:id\` — 200 with the row or 404 \`{ error: 'not found' }\`.
        - \`PATCH /todos/:id\` — \`body.title\` (string) and/or \`body.done\` (0 or 1 number) if present; 200 with the updated row, or 404.
        - \`DELETE /todos/:id\` — 204/\`json(null)\` when \`changes === 1\`, else 404.
        - anything else → 404.
        Use \`?\` parameters for every value.
      `,
      difficulty: 3,
      starter: code`
        export function makeApi(db) {
          return {
            handle(req, res) {
              // your code here
            },
          };
        }
      `,
      solution: code`
        export function makeApi(db) {
          const notFound = (res) => res.status(404).json({ error: 'not found' });
          const getById = (id) => {
            const row = db.prepare('SELECT id, title, done FROM todos WHERE id = ?').get(id);
            return row ? { ...row } : null;
          };

          return {
            handle(req, res) {
              const { method, path } = req;
              const idMatch = path.match(/^\\/todos\\/([^/]+)$/);

              if (method === 'POST' && path === '/todos') {
                const title = req.body?.title;
                if (typeof title !== 'string' || title.trim() === '') {
                  res.status(422).json({ error: 'title is required' });
                  return;
                }
                const info = db.prepare('INSERT INTO todos (title) VALUES (?)').run(title.trim());
                const id = Number(info.lastInsertRowid);
                res.status(201).json(getById(id));
                return;
              }

              if (method === 'GET' && path === '/todos') {
                const rows = db
                  .prepare('SELECT id, title, done FROM todos ORDER BY id')
                  .all()
                  .map((r) => ({ ...r }));
                res.status(200).json(rows);
                return;
              }

              if (idMatch) {
                const id = Number(idMatch[1]);
                if (method === 'GET') {
                  const row = getById(id);
                  if (!row) return void notFound(res);
                  res.status(200).json(row);
                  return;
                }
                if (method === 'PATCH') {
                  const row = getById(id);
                  if (!row) return void notFound(res);
                  const title = typeof req.body?.title === 'string' ? req.body.title : row.title;
                  const done = typeof req.body?.done === 'number' ? req.body.done : row.done;
                  db.prepare('UPDATE todos SET title = ?, done = ? WHERE id = ?').run(title, done, id);
                  res.status(200).json(getById(id));
                  return;
                }
                if (method === 'DELETE') {
                  const info = db.prepare('DELETE FROM todos WHERE id = ?').run(id);
                  if (info.changes !== 1) return void notFound(res);
                  res.status(204).json(null);
                  return;
                }
              }

              notFound(res);
            },
          };
        }
      `,
      tests: [
        {
          name: 'create → get → list against a real database',
          code:
            "assert.equal(typeof mod.makeApi, 'function', 'export makeApi');\n" +
            "const { DatabaseSync } = await import('node:sqlite');\n" +
            "const db = new DatabaseSync(':memory:');\n" +
            "db.exec('CREATE TABLE todos (id INTEGER PRIMARY KEY, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0);');\n" +
            'const api = mod.makeApi(db);\n' +
            MK_RES +
            'let res = mkRes();\n' +
            "api.handle({ method: 'POST', path: '/todos', body: { title: ' Ship it ' }, headers: {}, query: {}, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 201);\n' +
            "assert.deepStrictEqual(res.body, { id: 1, title: 'Ship it', done: 0 });\n" +
            'res = mkRes();\n' +
            "api.handle({ method: 'GET', path: '/todos/1', body: null, headers: {}, query: {}, params: {} }, res);\n" +
            "assert.deepStrictEqual(res.body, { id: 1, title: 'Ship it', done: 0 });\n" +
            'res = mkRes();\n' +
            "api.handle({ method: 'GET', path: '/todos', body: null, headers: {}, query: {}, params: {} }, res);\n" +
            "assert.deepStrictEqual(res.body, [{ id: 1, title: 'Ship it', done: 0 }]);",
        },
        {
          name: 'patch persists to the database',
          code:
            "const { DatabaseSync } = await import('node:sqlite');\n" +
            "const db = new DatabaseSync(':memory:');\n" +
            "db.exec('CREATE TABLE todos (id INTEGER PRIMARY KEY, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0);');\n" +
            'const api = mod.makeApi(db);\n' +
            MK_RES +
            'let res = mkRes();\n' +
            "api.handle({ method: 'POST', path: '/todos', body: { title: 'a' }, headers: {}, query: {}, params: {} }, res);\n" +
            'res = mkRes();\n' +
            "api.handle({ method: 'PATCH', path: '/todos/1', body: { done: 1 }, headers: {}, query: {}, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 200);\n' +
            "assert.deepStrictEqual(res.body, { id: 1, title: 'a', done: 1 });\n" +
            "assert.equal(db.prepare('SELECT done FROM todos WHERE id = 1').get().done, 1, 'the write must hit the database');",
        },
        {
          name: 'delete removes the row; double delete is 404',
          code:
            "const { DatabaseSync } = await import('node:sqlite');\n" +
            "const db = new DatabaseSync(':memory:');\n" +
            "db.exec('CREATE TABLE todos (id INTEGER PRIMARY KEY, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0);');\n" +
            'const api = mod.makeApi(db);\n' +
            MK_RES +
            'let res = mkRes();\n' +
            "api.handle({ method: 'POST', path: '/todos', body: { title: 'a' }, headers: {}, query: {}, params: {} }, res);\n" +
            'res = mkRes();\n' +
            "api.handle({ method: 'DELETE', path: '/todos/1', body: null, headers: {}, query: {}, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 204);\n' +
            "assert.equal(db.prepare('SELECT COUNT(*) AS n FROM todos').get().n, 0);\n" +
            'res = mkRes();\n' +
            "api.handle({ method: 'DELETE', path: '/todos/1', body: null, headers: {}, query: {}, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 404);',
        },
        {
          name: 'validation and unknown-route behavior match the in-memory API',
          code:
            "const { DatabaseSync } = await import('node:sqlite');\n" +
            "const db = new DatabaseSync(':memory:');\n" +
            "db.exec('CREATE TABLE todos (id INTEGER PRIMARY KEY, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0);');\n" +
            'const api = mod.makeApi(db);\n' +
            MK_RES +
            'let res = mkRes();\n' +
            "api.handle({ method: 'POST', path: '/todos', body: {}, headers: {}, query: {}, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 422);\n' +
            'res = mkRes();\n' +
            "api.handle({ method: 'GET', path: '/nope', body: null, headers: {}, query: {}, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 404);',
        },
        {
          name: 'GET /todos lists in id order even when SQLite scans backwards',
          code:
            "const { DatabaseSync } = await import('node:sqlite');\n" +
            "const db = new DatabaseSync(':memory:');\n" +
            "db.exec('CREATE TABLE todos (id INTEGER PRIMARY KEY, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0);');\n" +
            'const api = mod.makeApi(db);\n' +
            MK_RES +
            "for (const title of ['a', 'b', 'c']) api.handle({ method: 'POST', path: '/todos', body: { title }, headers: {}, query: {}, params: {} }, mkRes());\n" +
            "db.exec('PRAGMA reverse_unordered_selects = ON;');\n" +
            'const res = mkRes();\n' +
            "api.handle({ method: 'GET', path: '/todos', body: null, headers: {}, query: {}, params: {} }, res);\n" +
            "assert.deepStrictEqual(res.body.map((t) => t.id), [1, 2, 3], 'GET /todos must say ORDER BY id');",
        },
      ],
      hints: [
        'Same dispatch skeleton as the in-memory version — only the five data operations change.',
        'lastInsertRowid is a BigInt: Number(...) before building the response.',
        'node:sqlite rows have a null prototype — spread them ({ ...row }) before res.json for clean deep-equals.',
        'A read-then-write PATCH (SELECT, compute final values, one UPDATE) is the simplest correct shape here.',
      ],
      explanation:
        'Identical routes, identical tests-facing behavior, completely different storage — the proof of the repository argument, now at the API level. The sharp edges are all node:sqlite specifics the course flagged before: BigInt ids, null-prototype rows needing a spread, 0/1 booleans. The last test exists to make the equivalence explicit: a client cannot tell this API from the in-memory one.',
    }),
    sqlTodoRepo,
    codeEx({
      slug: 'final-boss',
      title: 'Final boss: auth + filter + pagination',
      prompt: code`
        Fake-res convention as usual. Export \`makeApi({ todos, nowMs })\` — \`todos\` is the initial array (objects like \`{ id, title, done }\`, ascending ids), \`nowMs\` the current time for token checks. One route: \`GET /todos\`.
        1. **Auth** (exact rules from the auth lesson): \`authorization\` must be \`'Bearer <token>'\`, token = base64url JSON \`{ sub: string, exp: number }\`, \`exp > nowMs\`. Failures → 401 \`{ error: 'missing token' | 'invalid token' | 'token expired' }\`.
        2. **Filter**: \`req.query.done\` of \`'true'\`/\`'false'\` filters by the boolean \`done\`; absent → no filter; any other value → 400 \`{ error: 'done must be true or false' }\`.
        3. **Paginate** the filtered rows: \`page\`/\`limit\` from \`req.query\` (strings), defaults 1 and 10; NaN/sub-1 page → 1; NaN limit → 10, then clamped to [1, 50].
        4. Respond 200 with \`{ data, meta: { page, totalPages, total } }\` (\`total\` = filtered count, \`totalPages = Math.ceil(total / limit)\`).
        Any other method/path → 404 \`{ error: 'not found' }\`.
      `,
      difficulty: 3,
      starter: code`
        export function makeApi({ todos, nowMs }) {
          return {
            handle(req, res) {
              // your code here
            },
          };
        }
      `,
      solution: code`
        function authenticate(req, nowMs) {
          const header = req.headers.authorization;
          if (typeof header !== 'string' || !header.startsWith('Bearer ') || header.length <= 7) {
            return { ok: false, error: 'missing token' };
          }
          let payload;
          try {
            payload = JSON.parse(Buffer.from(header.slice(7), 'base64url').toString());
          } catch {
            payload = null;
          }
          if (
            payload === null ||
            typeof payload !== 'object' ||
            typeof payload.sub !== 'string' ||
            typeof payload.exp !== 'number'
          ) {
            return { ok: false, error: 'invalid token' };
          }
          if (payload.exp <= nowMs) return { ok: false, error: 'token expired' };
          return { ok: true, userId: payload.sub };
        }

        export function makeApi({ todos, nowMs }) {
          const rows = todos.map((t) => ({ ...t }));

          return {
            handle(req, res) {
              if (req.method !== 'GET' || req.path !== '/todos') {
                res.status(404).json({ error: 'not found' });
                return;
              }

              const auth = authenticate(req, nowMs);
              if (!auth.ok) {
                res.status(401).json({ error: auth.error });
                return;
              }

              const query = req.query ?? {};
              let filtered = rows;
              if (query.done !== undefined) {
                if (query.done !== 'true' && query.done !== 'false') {
                  res.status(400).json({ error: 'done must be true or false' });
                  return;
                }
                const want = query.done === 'true';
                filtered = rows.filter((t) => t.done === want);
              }

              let page = Number.parseInt(query.page, 10);
              if (Number.isNaN(page) || page < 1) page = 1;
              let limit = Number.parseInt(query.limit, 10);
              if (Number.isNaN(limit)) limit = 10;
              limit = Math.min(50, Math.max(1, limit));

              const total = filtered.length;
              const start = (page - 1) * limit;
              res.status(200).json({
                data: filtered.slice(start, start + limit).map((t) => ({ ...t })),
                meta: { page, totalPages: Math.ceil(total / limit), total },
              });
            },
          };
        }
      `,
      tests: [
        {
          name: 'authorized, filtered, paginated — all together',
          code:
            "assert.equal(typeof mod.makeApi, 'function', 'export makeApi');\n" +
            'const todos = [];\n' +
            "for (let i = 1; i <= 7; i++) todos.push({ id: i, title: 'todo-' + i, done: i % 2 === 0 });\n" +
            'const api = mod.makeApi({ todos, nowMs: 1000 });\n' +
            "const token = Buffer.from(JSON.stringify({ sub: 'u1', exp: 5000 })).toString('base64url');\n" +
            MK_RES +
            'let res = mkRes();\n' +
            "api.handle({ method: 'GET', path: '/todos', headers: { authorization: 'Bearer ' + token }, query: { done: 'false', page: '1', limit: '2' }, body: null, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 200);\n' +
            "assert.deepStrictEqual(res.body.data.map((t) => t.id), [1, 3]);\n" +
            'assert.deepStrictEqual(res.body.meta, { page: 1, totalPages: 2, total: 4 });\n' +
            'res = mkRes();\n' +
            "api.handle({ method: 'GET', path: '/todos', headers: { authorization: 'Bearer ' + token }, query: { done: 'false', page: '2', limit: '2' }, body: null, params: {} }, res);\n" +
            'assert.deepStrictEqual(res.body.data.map((t) => t.id), [5, 7]);',
        },
        {
          name: 'auth failures short-circuit everything',
          code:
            "const api = mod.makeApi({ todos: [{ id: 1, title: 'a', done: false }], nowMs: 1000 });\n" +
            MK_RES +
            'let res = mkRes();\n' +
            "api.handle({ method: 'GET', path: '/todos', headers: {}, query: {}, body: null, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 401);\n' +
            "assert.deepStrictEqual(res.body, { error: 'missing token' });\n" +
            "const expired = Buffer.from(JSON.stringify({ sub: 'u1', exp: 500 })).toString('base64url');\n" +
            'res = mkRes();\n' +
            "api.handle({ method: 'GET', path: '/todos', headers: { authorization: 'Bearer ' + expired }, query: {}, body: null, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 401);\n' +
            "assert.deepStrictEqual(res.body, { error: 'token expired' });",
        },
        {
          name: 'bad done value is a 400; defaults and clamping apply',
          code:
            'const todos = [];\n' +
            "for (let i = 1; i <= 60; i++) todos.push({ id: i, title: 't' + i, done: false });\n" +
            'const api = mod.makeApi({ todos, nowMs: 0 });\n' +
            "const token = Buffer.from(JSON.stringify({ sub: 'u1', exp: 99 })).toString('base64url');\n" +
            MK_RES +
            'let res = mkRes();\n' +
            "api.handle({ method: 'GET', path: '/todos', headers: { authorization: 'Bearer ' + token }, query: { done: 'maybe' }, body: null, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 400);\n' +
            "assert.deepStrictEqual(res.body, { error: 'done must be true or false' });\n" +
            'res = mkRes();\n' +
            "api.handle({ method: 'GET', path: '/todos', headers: { authorization: 'Bearer ' + token }, query: {}, body: null, params: {} }, res);\n" +
            "assert.equal(res.body.data.length, 10, 'default limit is 10');\n" +
            'assert.deepStrictEqual(res.body.meta, { page: 1, totalPages: 6, total: 60 });\n' +
            'res = mkRes();\n' +
            "api.handle({ method: 'GET', path: '/todos', headers: { authorization: 'Bearer ' + token }, query: { limit: '500' }, body: null, params: {} }, res);\n" +
            "assert.equal(res.body.data.length, 50, 'limit must clamp to 50');",
        },
        {
          name: 'unknown routes are 404 (before auth is even considered)',
          code:
            'const api = mod.makeApi({ todos: [], nowMs: 0 });\n' +
            MK_RES +
            'const res = mkRes();\n' +
            "api.handle({ method: 'POST', path: '/todos', headers: {}, query: {}, body: {}, params: {} }, res);\n" +
            'assert.equal(res.statusCode, 404);',
        },
        {
          name: 'auth edges: a bare "Bearer ", exp equal to now, and a token whose payload is null',
          code:
            "const api = mod.makeApi({ todos: [{ id: 1, title: 'a', done: false }], nowMs: 1000 });\n" +
            MK_RES +
            "const run = (authorization, res) => api.handle({ method: 'GET', path: '/todos', headers: { authorization }, query: {}, body: null, params: {} }, res);\n" +
            "const at = (p) => 'Bearer ' + Buffer.from(JSON.stringify(p)).toString('base64url');\n" +
            "for (const [authorization, error] of [['Bearer ', 'missing token'], [at({ sub: 'u1', exp: 1000 }), 'token expired'], [at(null), 'invalid token']]) {\n" +
            '  const res = mkRes();\n' +
            '  run(authorization, res);\n' +
            "  assert.deepStrictEqual([res.statusCode, res.body], [401, { error }], 'authorization ' + JSON.stringify(authorization));\n" +
            '}',
        },
        {
          name: 'page 0 falls back to page 1',
          code:
            'const todos = [];\n' +
            "for (let i = 1; i <= 5; i++) todos.push({ id: i, title: 't' + i, done: false });\n" +
            'const api = mod.makeApi({ todos, nowMs: 0 });\n' +
            "const token = Buffer.from(JSON.stringify({ sub: 'u1', exp: 99 })).toString('base64url');\n" +
            MK_RES +
            'const res = mkRes();\n' +
            "api.handle({ method: 'GET', path: '/todos', headers: { authorization: 'Bearer ' + token }, query: { page: '0', limit: '2' }, body: null, params: {} }, res);\n" +
            'assert.deepStrictEqual(res.body.data.map((t) => t.id), [1, 2]);\n' +
            'assert.deepStrictEqual(res.body.meta, { page: 1, totalPages: 3, total: 5 });',
        },
      ],
      hints: [
        'Pipeline order: route → auth → filter-validate → parse pagination → slice → envelope. Each stage early-returns.',
        'meta is computed from the FILTERED rows; total is their count before slicing.',
        "query.done is a STRING ('true'/'false') — translate it to a boolean before comparing against t.done.",
      ],
      explanation:
        'Every module of the course in one handler: the 401 trio and injected clock from auth-tokens, the string-to-boolean query translation and whitelist-style validation from filtering, the parse/clamp/envelope from pagination, and the closure-held state from the repository lesson. If you can write this function from the prompt alone, you can read any Express/Fastify codebase and know exactly where each of these responsibilities lives.',
    }),
    listMineHandler,
  ]
);

export default module_('integration', 'Integration', [
  validationLesson,
  serviceLesson,
  optimisticLesson,
  capstoneLesson,
]);
