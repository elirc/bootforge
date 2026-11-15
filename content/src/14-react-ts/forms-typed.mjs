import { lesson, quiz, outputEx, variants, code } from '../_lib.mjs';
import { tsFnEx, tsCodeEx, tsPureFnEx, TS_CONVENTION } from './_shared.mjs';

export default lesson(
  'forms-typed',
  'Typed Forms: FormState<T>, Validators, Submit Gates',
  `
${TS_CONVENTION}

## One generic shape for every form

A form over values \`T\` tracks three parallel records:

\`\`\`ts
interface FormState<T> {
  values: T;                                    // what the user typed
  errors: Partial<Record<keyof T, string>>;     // field → message (absent = valid)
  touched: Partial<Record<keyof T, boolean>>;   // has the user visited the field?
}
\`\`\`

The mapped types are doing real work: \`errors\` can ONLY have keys that exist in \`T\` — a typo like \`errors.emial\` is a compile error. \`Partial\` makes every key optional, encoding "no entry means no error".

Why \`touched\`? UX: you validate on every keystroke but only SHOW a field's error once the user has been there — otherwise a fresh form screams red everywhere.

### Validators are data

\`\`\`ts
type Validator = (value: string) => string | null;   // null = valid

const required: Validator = (v) => (v.trim() === '' ? 'Required' : null);
const minLength = (n: number): Validator =>
  (v) => (v.length < n ? 'Must be at least ' + n + ' characters' : null);
\`\`\`

\`minLength\` is a validator FACTORY — configuration in, validator out (the same closure pattern as updater factories). Running a rules map over values produces the errors record; \`canSubmit\` derives from it. Nothing here is React-specific — which is why it is all unit-testable.

### Common mistakes

- Storing \`isValid\` in state instead of deriving it from errors.
- Validating only on submit — then \`touched\` has no purpose and users get one giant error dump.
- Returning \`''\` for "valid" — empty string is falsy but still a string; use \`null\` so the type says what it means.
`,
  [
    quiz({
      slug: 'quiz-partial-record',
      prompt: 'In `errors: Partial<Record<keyof T, string>>`, what does each piece contribute?',
      options: [
        'Record makes it an array; Partial sorts it',
        'Keys are real field names, values are messages, and each one is optional',
        'Partial allows extra unknown keys',
        'It is equivalent to `{ [k: string]: string }`, just with a longer name for readers',
      ],
      answer: 1,
      explanation:
        'Three types compose into a precise contract: only real fields (keyof T), each mapped to a message (Record), each omittable (Partial). The plain index signature in option 4 would accept `errors.anything` — including typos — which is exactly what keyof exists to prevent.',
    }),
    quiz({
      slug: 'quiz-touched-why',
      prompt: 'Why track `touched` separately instead of just showing every error?',
      options: [
        'Errors are expensive to compute, so they are only worked out for visited fields',
        'A field\'s error shows only after the user visited it, not on a fresh form',
        'touched is required by the DOM',
        'It prevents double submits',
      ],
      answer: 1,
      explanation:
        'Validation state and PRESENTATION state are different things: errors are recomputed continuously (so canSubmit is always accurate), but each field shows its message only once touched (or after a submit attempt, which conventionally marks everything touched). Deriving "visible errors" = errors ∩ touched.',
    }),
    outputEx({
      slug: 'output-validator-run',
      title: 'Predict the output: running a rules map',
      language: 'ts',
      code: code`
        type Validator = (v: string) => string | null;
        const required: Validator = (v) => (v.trim() === '' ? 'Required' : null);
        const min3: Validator = (v) => (v.length < 3 ? 'Too short' : null);

        const rules: Record<string, Validator[]> = {
          name: [required, min3],
          bio: [],
        };
        const values: Record<string, string> = { name: 'Al', bio: '' };

        for (const field of Object.keys(rules)) {
          let message: string | null = null;
          for (const rule of rules[field]) {
            message = rule(values[field]);
            if (message !== null) break;
          }
          console.log(field + ': ' + message);
        }
      `,
      difficulty: 2,
      hints: ['First failing rule wins; a field with no rules yields null.'],
      explanation:
        "name: Too short (required passes — 'Al' is non-empty — then min3 fails and the loop breaks), bio: null (no rules, message stays null). First-failure-wins gives users ONE actionable message per field instead of a stack.",
    }),
    tsFnEx({
      slug: 'make-form-state',
      title: 'makeFormState',
      prompt: code`
        Export \`makeFormState(values)\` returning the initial \`FormState<T>\` for any values object:
        \`{ values, errors: {}, touched: {} }\` (the SAME values reference is fine; errors/touched fresh empty objects).
      `,
      fn: 'makeFormState',
      cases: [
        {
          args: [{ email: '', password: '' }],
          expect: { values: { email: '', password: '' }, errors: {}, touched: {} },
        },
        { args: [{}], expect: { values: {}, errors: {}, touched: {} } },
      ],
      difficulty: 1,
      starter: code`
        interface FormState<T> {
          values: T;
          errors: Partial<Record<keyof T & string, string>>;
          touched: Partial<Record<keyof T & string, boolean>>;
        }

        export function makeFormState<T>(values: T): FormState<T> {
          // your code here
        }
      `,
      solution: code`
        interface FormState<T> {
          values: T;
          errors: Partial<Record<keyof T & string, string>>;
          touched: Partial<Record<keyof T & string, boolean>>;
        }

        export function makeFormState<T>(values: T): FormState<T> {
          return { values, errors: {}, touched: {} };
        }
      `,
      hints: ['One object literal; empty records start pristine.'],
      explanation:
        'The constructor fixes the invariant shape every other form function relies on. Empty errors = valid-so-far; empty touched = pristine. The generic means ONE constructor serves the login form, the checkout form, and the settings form.',
    }),
    tsPureFnEx({
      slug: 'set-field-value',
      title: 'setFieldValue',
      prompt: code`
        Export \`setFieldValue(state, field, value)\` over FormState (values/errors/touched): return a NEW state with
        \`values[field]\` set to value (new values object), errors and touched passed through UNCHANGED (same references are fine). No mutation.
      `,
      fn: 'setFieldValue',
      cases: [
        {
          args: [{ values: { email: '', pw: '' }, errors: {}, touched: {} }, 'email', 'a@b.c'],
          expect: { values: { email: 'a@b.c', pw: '' }, errors: {}, touched: {} },
          freshRef: 0,
        },
        {
          args: [{ values: { q: 'x' }, errors: { q: 'bad' }, touched: { q: true } }, 'q', 'y'],
          expect: { values: { q: 'y' }, errors: { q: 'bad' }, touched: { q: true } },
          freshRef: 0,
        },
        { args: [{ values: { email: 'a@b.c', pw: 'x' }, errors: { pw: 'Too short' }, touched: { pw: true } }, 'pw', 'longer-pw'], expect: {"values":{"email":"a@b.c","pw":"longer-pw"},"errors":{"pw":"Too short"},"touched":{"pw":true}}, label: "errors and touched pass through" },
      ],
      difficulty: 2,
      starter: code`
        interface FormState<T> {
          values: T;
          errors: Partial<Record<keyof T & string, string>>;
          touched: Partial<Record<keyof T & string, boolean>>;
        }

        export function setFieldValue<T>(state: FormState<T>, field: keyof T & string, value: T[keyof T]): FormState<T> {
          // your code here
        }
      `,
      solution: code`
        interface FormState<T> {
          values: T;
          errors: Partial<Record<keyof T & string, string>>;
          touched: Partial<Record<keyof T & string, boolean>>;
        }

        export function setFieldValue<T>(state: FormState<T>, field: keyof T & string, value: T[keyof T]): FormState<T> {
          return { ...state, values: { ...state.values, [field]: value } };
        }
      `,
      hints: ['Nested update: spread state, spread values, computed key.', "return { ...state, values: { ...state.values, [field]: value } };"],
      explanation:
        'The form version of the nested-update catalog entry: two spreads along the changed path, computed key for the dynamic field. `T[keyof T]` types the value as "whatever this form’s fields hold" — precise enough without per-field overloads.',
    }),
    tsPureFnEx({
      slug: 'touch-field',
      title: 'touchField',
      prompt: code`
        Export \`touchField(state, field)\` returning a NEW FormState with \`touched[field] = true\` (new touched object), values and errors passed through. Touching an already-touched field is fine (same result). No mutation.
      `,
      fn: 'touchField',
      cases: [
        {
          args: [{ values: { a: '' }, errors: {}, touched: {} }, 'a'],
          expect: { values: { a: '' }, errors: {}, touched: { a: true } },
          freshRef: 0,
        },
        {
          args: [{ values: { a: '' }, errors: {}, touched: { a: true } }, 'a'],
          expect: { values: { a: '' }, errors: {}, touched: { a: true } },
        },
      ],
      difficulty: 1,
      starter: code`
        export function touchField(state, field) {
          // spread state; spread touched; set [field]: true
        }
      `,
      solution: code`
        interface AnyForm {
          values: object;
          errors: object;
          touched: Record<string, boolean>;
        }

        export function touchField<T extends AnyForm>(state: T, field: string): T {
          return { ...state, touched: { ...state.touched, [field]: true } };
        }
      `,
      hints: ['Same two-spread shape as setFieldValue, aimed at touched.'],
      explanation:
        'Wired to the input’s blur event: leaving a field marks it visited, which is what finally lets its (already-computed) error show. Idempotent by construction — spreading `true` over `true` changes nothing.',
    }),
    ...variants(
      [
        {
          slug: 'validator-required',
          fn: 'required',
          sig: "required(value: string): string | null",
          desc: "returns 'Required' when the trimmed value is empty, else null.",
          cases: [
            { args: [''], expect: 'Required' },
            { args: ['   '], expect: 'Required' },
            { args: ['x'], expect: null },
          ],
          sol: "export function required(value: string): string | null {\n  return value.trim() === '' ? 'Required' : null;\n}",
          hint: 'Trim first — whitespace-only is empty for humans.',
          hint2: "return value.trim() === '' ? 'Required' : null;",
          why: 'The null-means-valid convention makes validators composable: the runner keeps the first non-null. Trimming inside the validator means every form gets the "spaces are not content" rule for free.',
        },
        {
          slug: 'validator-minlength',
          fn: 'minLength',
          sig: "minLength(n: number): (value: string) => string | null",
          desc: "is a validator FACTORY: `minLength(8)` returns a validator that returns 'Must be at least 8 characters' (with the right n) for shorter values, else null.",
          cases: [],
          custom: [
            {
              name: 'returns a validator function',
              codeStr: `assert.equal(typeof mod.minLength, 'function', 'export minLength'); assert.equal(typeof mod.minLength(8), 'function', 'minLength(n) must return a validator');`,
            },
            {
              name: 'rejects short values with the message',
              codeStr: `assert.equal(mod.minLength(8)('short'), 'Must be at least 8 characters');`,
            },
            {
              name: 'accepts values at or above the limit',
              codeStr: `assert.equal(mod.minLength(3)('abc'), null); assert.equal(mod.minLength(3)('abcd'), null);`,
            },
          ],
          sol: code`
            export function minLength(n: number): (value: string) => string | null {
              return (value: string) =>
                value.length < n ? 'Must be at least ' + n + ' characters' : null;
            }
          `,
          nudge: "minLength(n) does not validate anything itself; it returns the function that does.",
          hint: 'Close over n; return the validator arrow.',
          why: 'Configuration (the 8) flows in through the factory, so rule sets read declaratively: `password: [required, minLength(8)]`. The closure keeps the message and the check in lockstep with the same n.',
        },
        {
          slug: 'validator-email',
          fn: 'emailish',
          sig: "emailish(value: string): string | null",
          desc: "returns 'Invalid email' unless the value contains exactly one '@' with at least one character before it and a '.' somewhere after it; else null. (Pragmatic check, not RFC.)",
          cases: [
            { args: ['a@b.c'], expect: null },
            { args: ['missing'], expect: 'Invalid email' },
            { args: ['@b.c'], expect: 'Invalid email' },
            { args: ['a@b'], expect: 'Invalid email' },
            { args: ['a@@b.c'], expect: 'Invalid email' },
          ],
          sol: code`
            export function emailish(value: string): string | null {
              const at = value.indexOf('@');
              if (at < 1) return 'Invalid email';
              if (value.indexOf('@', at + 1) !== -1) return 'Invalid email';
              if (!value.slice(at + 1).includes('.')) return 'Invalid email';
              return null;
            }
          `,
          nudge: "Check the rules in order: exactly one @, something before it, and a dot somewhere after it.",
          hint: 'indexOf for the first @, indexOf from at+1 for a second one, then look for a dot in the tail.',
          why: 'Front-end email validation should be a cheap sanity gate — the real verification is the confirmation email. Three string checks catch the common typos without the infamous 400-character RFC regex that still gets it wrong.',
        },
        {
          slug: 'validator-range',
          fn: 'numberBetween',
          sig: "numberBetween(min: number, max: number): (value: string) => string | null",
          desc: "is a factory: the returned validator parses the string with Number(...) and returns 'Must be a number' when NaN (or the string is empty), 'Must be between <min> and <max>' when out of range (inclusive bounds), else null.",
          cases: [],
          custom: [
            {
              name: 'valid number in range',
              codeStr: `assert.equal(typeof mod.numberBetween, 'function', 'export numberBetween'); assert.equal(mod.numberBetween(1, 10)('5'), null); assert.equal(mod.numberBetween(1, 10)('1'), null); assert.equal(mod.numberBetween(1, 10)('10'), null);`,
            },
            {
              name: 'non-numbers rejected',
              codeStr: `assert.equal(mod.numberBetween(1, 10)('abc'), 'Must be a number'); assert.equal(mod.numberBetween(1, 10)(''), 'Must be a number');`,
            },
            {
              name: 'out of range message carries the bounds',
              codeStr: `assert.equal(mod.numberBetween(18, 99)('12'), 'Must be between 18 and 99'); assert.equal(mod.numberBetween(18, 99)('120'), 'Must be between 18 and 99');`,
            },
          ],
          sol: code`
            export function numberBetween(min: number, max: number): (value: string) => string | null {
              return (value: string) => {
                if (value.trim() === '') return 'Must be a number';
                const n = Number(value);
                if (Number.isNaN(n)) return 'Must be a number';
                if (n < min || n > max) return 'Must be between ' + min + ' and ' + max;
                return null;
              };
            }
          `,
          nudge: "The value arrives as a string from an input; convert it, and treat an empty string as not a number.",
          hint: "Empty-string guard first (Number('') is 0!), then NaN, then the range.",
          why: 'Two distinct failure messages from one validator: WHAT is wrong (not a number) vs WHERE it falls (out of range) — users fix different mistakes differently. The empty-string guard dodges the `Number("") === 0` trap yet again; it will bite every form that forgets it.',
        },
      ],
      (p) =>
        p.custom
          ? tsCodeEx({
              slug: p.slug,
              title: `Validator: ${p.fn}`,
              prompt: `Export \`${p.sig}\` that ${p.desc}`,
              difficulty: 2,
              starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
              solution: p.sol,
              tests: p.custom.map((t) => ({ name: t.name, code: t.codeStr })),
              hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
              explanation: p.why,
            })
          : tsFnEx({
              slug: p.slug,
              title: `Validator: ${p.fn}`,
              prompt: `Export \`${p.sig}\` that ${p.desc}`,
              fn: p.fn,
              cases: p.cases,
              difficulty: 2,
              starter: `export function ${p.fn}(value: string): string | null {\n  // your code here\n}\n`,
              solution: p.sol,
              hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
              explanation: p.why,
            })
    ),
    tsCodeEx({
      slug: 'validate-all',
      title: 'Run a rules map',
      prompt: code`
        Export \`validateAll<T>(values: T, rules: { [K in keyof T]?: Array<(v: string) => string | null> })\`
        returning the errors record: for each field WITH rules, run them in order against \`values[field]\` (a string);
        the FIRST non-null message becomes \`errors[field]\`; fields whose rules all pass get NO entry (not null — absent).
        Fields without rules get no entry either.
      `,
      difficulty: 2,
      starter: code`
        export function validateAll<T extends Record<string, string>>(
          values: T,
          rules: { [K in keyof T]?: Array<(v: string) => string | null> }
        ): Partial<Record<keyof T & string, string>> {
          // your code here
        }
      `,
      solution: code`
        export function validateAll<T extends Record<string, string>>(
          values: T,
          rules: { [K in keyof T]?: Array<(v: string) => string | null> }
        ): Partial<Record<keyof T & string, string>> {
          const errors: Partial<Record<keyof T & string, string>> = {};
          for (const field of Object.keys(rules) as Array<keyof T & string>) {
            const fieldRules = rules[field];
            if (!fieldRules) continue;
            for (const rule of fieldRules) {
              const message = rule(values[field]);
              if (message !== null) {
                errors[field] = message;
                break;
              }
            }
          }
          return errors;
        }
      `,
      tests: [
        {
          name: 'first failure wins per field; passing fields absent',
          code: `
            assert.equal(typeof mod.validateAll, 'function', 'export validateAll');
            const required = (v) => (v.trim() === '' ? 'Required' : null);
            const min3 = (v) => (v.length < 3 ? 'Too short' : null);
            const errors = mod.validateAll(
              { name: '', email: 'ok@x.io' },
              { name: [required, min3], email: [required] }
            );
            assert.deepStrictEqual(errors, { name: 'Required' });
            assert.equal('email' in errors, false, 'valid fields must have NO entry');
          `,
        },
        {
          name: 'later rule fires when earlier passes',
          code: `
            const required = (v) => (v.trim() === '' ? 'Required' : null);
            const min3 = (v) => (v.length < 3 ? 'Too short' : null);
            assert.deepStrictEqual(mod.validateAll({ name: 'Al' }, { name: [required, min3] }), { name: 'Too short' });
          `,
        },
        {
          name: 'no rules → no errors',
          code: `
            assert.deepStrictEqual(mod.validateAll({ bio: '' }, {}), {});
          `,
        },
      ],
      hints: [
        'Loop over Object.keys(rules), inner loop over that field’s validators, break on the first message.',
        'Only assign errors[field] when a message appeared — absence IS the valid signal.',
      ],
      explanation:
        'The engine that turns declarative rule maps into the errors record. Absent-not-null matters: `canSubmit` can then be `Object.keys(errors).length === 0`, and the UI can use `field in errors` — both clean checks that null entries would corrupt.',
    }),
    tsFnEx({
      slug: 'visible-errors',
      title: 'Visible errors = errors ∩ touched',
      prompt: code`
        Export \`visibleErrors(errors, touched)\` (both records keyed by field): return a new record containing only the
        error entries whose field is \`true\` in touched. \`visibleErrors({a:'bad',b:'worse'}, {a:true})\` → \`{a:'bad'}\`.
      `,
      fn: 'visibleErrors',
      cases: [
        { args: [{ a: 'bad', b: 'worse' }, { a: true }], expect: { a: 'bad' } },
        { args: [{ a: 'bad' }, {}], expect: {} },
        { args: [{}, { a: true }], expect: {} },
      ],
      difficulty: 2,
      starter: code`
        export function visibleErrors(
          errors: Record<string, string>,
          touched: Record<string, boolean>
        ): Record<string, string> {
          // your code here
        }
      `,
      solution: code`
        export function visibleErrors(
          errors: Record<string, string>,
          touched: Record<string, boolean>
        ): Record<string, string> {
          const out: Record<string, string> = {};
          for (const field of Object.keys(errors)) {
            if (touched[field]) out[field] = errors[field];
          }
          return out;
        }
      `,
      hints: ['Loop the errors; copy the entry only when touched[field] is truthy.', "const out = {}; for (const [field, msg] of Object.entries(errors)) if (touched[field]) out[field] = msg; return out;"],
      explanation:
        'The UX rule as a pure intersection: validation stays always-on (errors is complete), display is gated by touched. On submit, mark every field touched and the full error set becomes visible through this same function — no special "submitted" rendering path.',
    }),
    ...variants(
      [
        {
          slug: 'validator-maxlength',
          fn: 'maxLength',
          factory: true,
          sig: 'maxLength(n: number): (value: string) => string | null',
          desc: "is a factory: the validator returns 'Must be at most <n> characters' for longer values, else null.",
          custom: [
            {
              name: 'rejects long values',
              codeStr: `assert.equal(typeof mod.maxLength, 'function', 'export maxLength'); assert.equal(mod.maxLength(5)('toolong'), 'Must be at most 5 characters');`,
            },
            {
              name: 'accepts at and under the limit',
              codeStr: `assert.equal(mod.maxLength(5)('12345'), null); assert.equal(mod.maxLength(5)(''), null);`,
            },
          ],
          sol: code`
            export function maxLength(n: number): (value: string) => string | null {
              return (value: string) =>
                value.length > n ? 'Must be at most ' + n + ' characters' : null;
            }
          `,
          hint: 'Mirror minLength with > and "at most".',
          why: 'Min and max pair into range constraints declaratively: `[minLength(3), maxLength(20)]`. Note maxLength ACCEPTS empty — emptiness is required’s job; validators stay single-purpose so rule arrays compose without overlap.',
        },
        {
          slug: 'validator-matches',
          fn: 'matches',
          factory: true,
          sig: 'matches(pattern: RegExp, message: string): (value: string) => string | null',
          desc: 'is a factory: the validator returns `message` when the value does NOT match the pattern, else null.',
          custom: [
            {
              name: 'rejects non-matching values with the custom message',
              codeStr: `assert.equal(typeof mod.matches, 'function', 'export matches'); const v = mod.matches(/^[a-z0-9-]+$/, 'Lowercase letters, digits and dashes only'); assert.equal(v('Bad Slug!'), 'Lowercase letters, digits and dashes only');`,
            },
            {
              name: 'accepts matching values',
              codeStr: `const v = mod.matches(/^[a-z0-9-]+$/, 'nope'); assert.equal(v('good-slug-42'), null);`,
            },
            { name: 'each validator keeps its own pattern and message', codeStr: "const digits = mod.matches(/^[0-9]+$/, 'digits only'); const lower = mod.matches(/^[a-z]+$/, 'lowercase only'); assert.equal(digits('123'), null); assert.equal(digits('12a'), 'digits only'); assert.equal(lower('abc'), null); assert.equal(lower('ABC'), 'lowercase only'); assert.equal(digits(''), 'digits only');" },
          ],
          sol: code`
            export function matches(pattern: RegExp, message: string): (value: string) => string | null {
              return (value: string) => (pattern.test(value) ? null : message);
            }
          `,
          nudge: "The factory stores pattern and message; the returned validator tests one value.",
          hint: 'pattern.test(value); the message comes from the factory.',
          why: 'Taking the message as a parameter keeps the factory generic: the same `matches` builds slug, zip-code, and username validators, each with copy written for ITS field. Validators are configuration; `matches` is the engine.',
        },
      ],
      (p) =>
        tsCodeEx({
          slug: p.slug,
          title: `Validator: ${p.fn}`,
          prompt: `Export \`${p.sig}\` that ${p.desc}`,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          tests: p.custom.map((t) => ({ name: t.name, code: t.codeStr })),
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    tsPureFnEx({
      slug: 'mark-all-touched',
      title: 'markAllTouched (the submit gesture)',
      prompt: code`
        Export \`markAllTouched(state)\` over FormState: return a NEW state where \`touched\` has \`true\` for EVERY key of
        \`values\` (values and errors pass through). This is what a submit attempt does so all errors become visible.
      `,
      fn: 'markAllTouched',
      cases: [
        {
          args: [{ values: { a: '', b: 'x' }, errors: { a: 'Required' }, touched: {} }],
          expect: { values: { a: '', b: 'x' }, errors: { a: 'Required' }, touched: { a: true, b: true } },
          freshRef: 0,
        },
        {
          args: [{ values: {}, errors: {}, touched: {} }],
          expect: { values: {}, errors: {}, touched: {} },
        },
        { args: [{ values: { q: '' }, errors: {}, touched: { q: false } }], expect: {"values":{"q":""},"errors":{},"touched":{"q":true}}, label: "overwrites false" },
      ],
      difficulty: 2,
      starter: code`
        export function markAllTouched(state) {
          // touched: one true per key of state.values
        }
      `,
      solution: code`
        interface AnyForm {
          values: Record<string, unknown>;
          errors: object;
          touched: Record<string, boolean>;
        }

        export function markAllTouched<T extends AnyForm>(state: T): T {
          const touched: Record<string, boolean> = {};
          for (const key of Object.keys(state.values)) {
            touched[key] = true;
          }
          return { ...state, touched };
        }
      `,
      hints: ['Build the touched record from Object.keys(state.values), then spread it in.', "const touched = Object.fromEntries(Object.keys(state.values).map((k) => [k, true])); return { ...state, touched };"],
      explanation:
        'The submit gesture in form UX: validation was always running, but touching everything flips every error visible at once through visibleErrors — no separate "submitted" rendering mode needed. Driving the keys from VALUES (not from errors) marks even currently-valid fields, which keeps later errors visible too.',
    }),
    tsFnEx({
      slug: 'is-dirty',
      title: 'isDirty: compare against initial values',
      prompt: code`
        Export \`isDirty(values, initial)\` — both flat records of strings: return true when ANY key differs between them
        (compare the union of both key sets; a key present in one but not the other counts as different).
      `,
      fn: 'isDirty',
      cases: [
        { args: [{ a: 'x' }, { a: 'x' }], expect: false },
        { args: [{ a: 'y' }, { a: 'x' }], expect: true },
        { args: [{ a: 'x', b: '' }, { a: 'x' }], expect: true },
        { args: [{}, {}], expect: false },
      ],
      difficulty: 2,
      starter: code`
        export function isDirty(values: Record<string, string>, initial: Record<string, string>): boolean {
          // your code here
        }
      `,
      solution: code`
        export function isDirty(values: Record<string, string>, initial: Record<string, string>): boolean {
          const keys = new Set([...Object.keys(values), ...Object.keys(initial)]);
          for (const key of keys) {
            if (values[key] !== initial[key]) return true;
          }
          return false;
        }
      `,
      hints: ['Union the key sets with a Set, compare each; missing keys read as undefined and differ naturally.', "const keys = new Set([...Object.keys(values), ...Object.keys(initial)]); return [...keys].some((k) => values[k] !== initial[k]);"],
      explanation:
        'isDirty powers "unsaved changes" warnings and disabled Save buttons — and it is a DERIVATION over values + the remembered initial snapshot, never a flag toggled by handlers (which drifts the first time code mutates values some other way). The key-union handles added/removed dynamic fields.',
    }),
    tsFnEx({
      slug: 'reset-form',
      title: 'resetForm',
      prompt: code`
        Export \`resetForm(initial)\`: return a fresh FormState — \`{ values: { ...initial }, errors: {}, touched: {} }\`.
        The values must be a COPY of initial (so later edits cannot corrupt the snapshot used by isDirty).
      `,
      fn: 'resetForm',
      cases: [
        {
          args: [{ email: 'a@b.c', name: 'Ada' }],
          expect: { values: { email: 'a@b.c', name: 'Ada' }, errors: {}, touched: {} },
          freshRef: 0,
        },
        { args: [{}], expect: { values: {}, errors: {}, touched: {} } },
      ],
      difficulty: 1,
      starter: code`
        export function resetForm(initial: Record<string, string>) {
          // your code here
        }
      `,
      solution: code`
        export function resetForm(initial: Record<string, string>) {
          return { values: { ...initial }, errors: {}, touched: {} };
        }
      `,
      hints: ['Like makeFormState, but spread initial into a fresh copy.'],
      explanation:
        'The copy is the point: if reset shared the initial reference, the next keystroke’s setFieldValue would... actually be safe (it copies) — but any code that mutates values in place would silently rewrite the comparison baseline and break isDirty forever. Defensive copies at ownership boundaries are cheap insurance.',
    }),
    tsPureFnEx({
      slug: 'form-reducer',
      title: 'The form reducer',
      prompt: code`
        Tie the form to the reducer pattern. Export \`formReducer(state, action)\` over FormState (flat string values) with:
        \`\`\`ts
        type FormAction =
          | { type: 'change'; field: string; value: string }   // set the value AND delete that field's error entry
          | { type: 'blur'; field: string }                    // touched[field] = true
          | { type: 'setErrors'; errors: Record<string, string> }  // REPLACE errors
          | { type: 'reset'; initial: Record<string, string> };    // fresh state from initial
        \`\`\`
        Unknown → state unchanged. No mutation.
      `,
      fn: 'formReducer',
      cases: [
        {
          args: [
            { values: { a: '' }, errors: { a: 'Required' }, touched: {} },
            { type: 'change', field: 'a', value: 'hi' },
          ],
          expect: { values: { a: 'hi' }, errors: {}, touched: {} },
          freshRef: 0,
        },
        {
          args: [{ values: { a: '' }, errors: {}, touched: {} }, { type: 'blur', field: 'a' }],
          expect: { values: { a: '' }, errors: {}, touched: { a: true } },
        },
        {
          args: [
            { values: { a: 'x' }, errors: {}, touched: { a: true } },
            { type: 'setErrors', errors: { a: 'Bad' } },
          ],
          expect: { values: { a: 'x' }, errors: { a: 'Bad' }, touched: { a: true } },
        },
        {
          args: [
            { values: { a: 'x' }, errors: { a: 'Bad' }, touched: { a: true } },
            { type: 'reset', initial: { a: '' } },
          ],
          expect: { values: { a: '' }, errors: {}, touched: {} },
        },
        {
          args: [{ values: { a: 'x' }, errors: {}, touched: {} }, { type: 'wobble' }],
          expect: { values: { a: 'x' }, errors: {}, touched: {} },
        },
      ],
      difficulty: 2,
      starter: code`
        interface FormState {
          values: Record<string, string>;
          errors: Record<string, string>;
          touched: Record<string, boolean>;
        }

        type FormAction =
          | { type: 'change'; field: string; value: string }
          | { type: 'blur'; field: string }
          | { type: 'setErrors'; errors: Record<string, string> }
          | { type: 'reset'; initial: Record<string, string> };

        export function formReducer(state: FormState, action: FormAction): FormState {
          // your code here
        }
      `,
      solution: code`
        interface FormState {
          values: Record<string, string>;
          errors: Record<string, string>;
          touched: Record<string, boolean>;
        }

        type FormAction =
          | { type: 'change'; field: string; value: string }
          | { type: 'blur'; field: string }
          | { type: 'setErrors'; errors: Record<string, string> }
          | { type: 'reset'; initial: Record<string, string> };

        export function formReducer(state: FormState, action: FormAction): FormState {
          switch (action.type) {
            case 'change': {
              const { [action.field]: _gone, ...restErrors } = state.errors;
              return {
                ...state,
                values: { ...state.values, [action.field]: action.value },
                errors: restErrors,
              };
            }
            case 'blur':
              return { ...state, touched: { ...state.touched, [action.field]: true } };
            case 'setErrors':
              return { ...state, errors: action.errors };
            case 'reset':
              return { values: { ...action.initial }, errors: {}, touched: {} };
            default:
              return state;
          }
        }
      `,
      hints: [
        'change does TWO things: nested value update + computed-key removal from errors.',
        'The remove-key destructuring from the state course handles the error clearing.',
      ],
      explanation:
        '"Typing in a field clears its stale error" is beloved UX, and encoding it IN the reducer means no handler can forget it. Every technique converges here: computed keys, remove-key destructuring, nested spreads, a discriminated action union — the whole form in one testable function.',
    }),
    outputEx({
      slug: 'output-submit-flow',
      title: 'Predict the output: a submit attempt',
      language: 'ts',
      code: code`
        const values: Record<string, string> = { email: '', password: 'longenough' };
        const errors: Record<string, string> = {};
        if (values.email.trim() === '') errors.email = 'Required';
        if (values.password.length < 8) errors.password = 'Too short';

        const touched: Record<string, boolean> = {};
        for (const k of Object.keys(values)) touched[k] = true;

        const visible: string[] = [];
        for (const field of Object.keys(errors)) {
          if (touched[field]) visible.push(field + ': ' + errors[field]);
        }
        console.log('canSubmit=' + (Object.keys(errors).length === 0));
        console.log(visible.join('; '));
      `,
      difficulty: 2,
      hints: ['Only email fails; the submit touches everything, so its error is visible.'],
      explanation:
        'canSubmit=false, then "email: Required". The whole pipeline in miniature: validate → touch all → intersect → render. Password passes (10 ≥ 8), so only email’s message survives the intersection. Note canSubmit derived from errors — never stored.',
    }),
    quiz({
      slug: 'quiz-derive-cansubmit',
      prompt: 'Where should `canSubmit` come from?',
      options: [
        'A useState updated by every input handler',
        'Derived each render: `Object.keys(validateAll(values, rules)).length === 0`',
        'A useEffect that sets a canSubmit state when errors change',
        'The submit button’s onClick checks it after the click',
      ],
      answer: 1,
      explanation:
        'canSubmit is a derivation of values (through validation) — the derived-state rule from the state course applies unchanged in TypeScript. The state and effect versions both create a second truth that can lag; checking only on click (option 4) works but leaves the button enabled-looking while invalid.',
    }),
    ...variants(
      [
        {
          slug: 'first-error-field',
          fn: 'firstErrorField',
          desc: "finds where to move focus after a failed submit: `firstErrorField(fieldOrder: string[], errors: Record<string, string>)` returns the first field IN FIELDORDER that has an error, or null when none do. (Object key order is not reliable — the explicit order array is the point.)",
          cases: [
            { args: [['email', 'password', 'confirm'], { confirm: 'x', email: 'y' }], expect: 'email' },
            { args: [['email', 'password'], { password: 'z' }], expect: 'password' },
            { args: [['email'], {}], expect: null },
          ],
          sol: code`
            export function firstErrorField(
              fieldOrder: string[],
              errors: Record<string, string>
            ): string | null {
              for (const field of fieldOrder) {
                if (field in errors) return field;
              }
              return null;
            }
          `,
          hint: 'Walk fieldOrder (not Object.keys(errors)) and return the first hit.',
          hint2: "return fieldOrder.find((f) => errors[f]) ?? null;",
          why: 'Focus must land on the first error THE USER SEES — visual order — which only the explicit fieldOrder knows. Iterating the errors object instead would focus whatever key insertion order happened to produce: a classic subtle a11y bug.',
          d: 2,
        },
        {
          slug: 'count-problems',
          fn: 'errorSummary',
          desc: `builds the submit-banner text: \`errorSummary(errors: Record<string, string>)\` returns null for no errors, \`'1 field needs attention'\` for one, and \`'<n> fields need attention'\` for more.`,
          cases: [
            { args: [{}], expect: null },
            { args: [{ a: 'x' }], expect: '1 field needs attention' },
            { args: [{ a: 'x', b: 'y', c: 'z' }], expect: '3 fields need attention' },
          ],
          sol: code`
            export function errorSummary(errors: Record<string, string>): string | null {
              const n = Object.keys(errors).length;
              if (n === 0) return null;
              return n === 1 ? '1 field needs attention' : n + ' fields need attention';
            }
          `,
          hint: 'Count the keys; three-way branch for 0 / 1 / many.',
          why: 'Pluralization is a real branch, not string concatenation with an "s" — and returning null (rather than an empty string) lets the component decide between rendering a banner or nothing with a plain truthiness check.',
          d: 1,
        },
        {
          slug: 'trim-on-submit',
          fn: 'trimValues',
          desc: 'normalizes before validation: `trimValues(values: Record<string, string>)` returns a NEW record with every value trimmed (keys unchanged).',
          cases: [
            { args: [{ email: '  a@b.c ', name: 'Ada' }], expect: { email: 'a@b.c', name: 'Ada' } },
            { args: [{}], expect: {} },
          ],
          sol: code`
            export function trimValues(values: Record<string, string>): Record<string, string> {
              const out: Record<string, string> = {};
              for (const key of Object.keys(values)) {
                out[key] = values[key].trim();
              }
              return out;
            }
          `,
          hint: 'Rebuild the record, trimming each value.',
          why: 'Run once at submit (validate the trimmed values, send the trimmed payload) so " a@b.c " never fails email validation or reaches the API with padding. Trimming on every keystroke instead would fight users typing multi-word values.',
          d: 1,
        },
      ],
      (p) =>
        tsFnEx({
          slug: p.slug,
          title: `Form helper: ${p.fn}`,
          prompt: `Export \`${p.fn}\` that ${p.desc}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: p.d,
          starter: `export function ${p.fn}(/* typed params */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    quiz({
      slug: 'quiz-generic-form-payoff',
      prompt: 'FormState<T>, validateAll<T>, formReducer — after all this typing, what is the practical payoff when you build the NEXT form?',
      options: [
        'The next form needs no validation, because the generic types already check it all',
        'A new form is just a values type plus rules; the rest is reused',
        'Forms render faster',
        'TypeScript generates the form UI',
      ],
      answer: 1,
      explanation:
        'That is the generic-abstraction endgame: invest once in typed machinery, then each concrete form is declarative data (field types + rules) with every field name checked against T everywhere it appears. Form libraries (react-hook-form, formik) are this idea productized — you now know what their types are doing.',
    }),
    tsCodeEx({
      slug: 'registration-challenge',
      title: 'Challenge: the registration form, end to end',
      prompt: code`
        Values: \`{ email: string; password: string; confirm: string }\`. Export TWO functions:

        1. \`validateRegistration(values)\` returning \`Partial<Record<'email'|'password'|'confirm', string>>\`:
           - email: 'Required' when blank (trimmed), else 'Invalid email' unless it has one '@' (not first char) and a '.' after it.
           - password: 'Required' when blank, else 'Must be at least 8 characters' when shorter than 8.
           - confirm: 'Passwords do not match' when it differs from password (only checked when password has no error; a blank confirm with a valid password IS a mismatch).
           First applicable message per field; valid fields absent.

        2. \`submitRegistration(values)\` returning a discriminated union:
           - invalid → \`{ ok: false, errors }\` (the record from validateRegistration)
           - valid → \`{ ok: true, payload: { email, password } }\` where email is trimmed and lowercased; confirm is NOT in the payload.
      `,
      difficulty: 3,
      starter: code`
        interface RegValues { email: string; password: string; confirm: string }

        type RegErrors = Partial<Record<'email' | 'password' | 'confirm', string>>;

        export function validateRegistration(values: RegValues): RegErrors {
          // your code here
        }

        export function submitRegistration(
          values: RegValues
        ): { ok: false; errors: RegErrors } | { ok: true; payload: { email: string; password: string } } {
          // your code here
        }
      `,
      solution: code`
        interface RegValues { email: string; password: string; confirm: string }

        type RegErrors = Partial<Record<'email' | 'password' | 'confirm', string>>;

        export function validateRegistration(values: RegValues): RegErrors {
          const errors: RegErrors = {};
          const email = values.email.trim();
          if (email === '') {
            errors.email = 'Required';
          } else {
            const at = email.indexOf('@');
            const valid = at > 0 && email.indexOf('@', at + 1) === -1 && email.slice(at + 1).includes('.');
            if (!valid) errors.email = 'Invalid email';
          }
          if (values.password === '') {
            errors.password = 'Required';
          } else if (values.password.length < 8) {
            errors.password = 'Must be at least 8 characters';
          } else if (values.confirm !== values.password) {
            errors.confirm = 'Passwords do not match';
          }
          return errors;
        }

        export function submitRegistration(
          values: RegValues
        ): { ok: false; errors: RegErrors } | { ok: true; payload: { email: string; password: string } } {
          const errors = validateRegistration(values);
          if (Object.keys(errors).length > 0) {
            return { ok: false, errors };
          }
          return {
            ok: true,
            payload: { email: values.email.trim().toLowerCase(), password: values.password },
          };
        }
      `,
      tests: [
        {
          name: 'all-blank form: email and password required',
          code: `
            assert.equal(typeof mod.validateRegistration, 'function', 'export validateRegistration');
            const errors = mod.validateRegistration({ email: '', password: '', confirm: '' });
            assert.deepStrictEqual(errors, { email: 'Required', password: 'Required' });
          `,
        },
        {
          name: 'bad email, short password',
          code: `
            const errors = mod.validateRegistration({ email: 'nope', password: 'short', confirm: 'short' });
            assert.deepStrictEqual(errors, { email: 'Invalid email', password: 'Must be at least 8 characters' });
          `,
        },
        {
          name: 'mismatch only checked once password is valid',
          code: `
            const errors = mod.validateRegistration({ email: 'a@b.co', password: 'longenough', confirm: 'different' });
            assert.deepStrictEqual(errors, { confirm: 'Passwords do not match' });
            const blank = mod.validateRegistration({ email: 'a@b.co', password: 'longenough', confirm: '' });
            assert.deepStrictEqual(blank, { confirm: 'Passwords do not match' });
          `,
        },
        {
          name: 'valid form: ok payload, normalized email, no confirm',
          code: `
            assert.equal(typeof mod.submitRegistration, 'function', 'export submitRegistration');
            const res = mod.submitRegistration({ email: '  Ada@Example.COM ', password: 'longenough', confirm: 'longenough' });
            assert.deepStrictEqual(res, { ok: true, payload: { email: 'ada@example.com', password: 'longenough' } });
          `,
        },
        {
          name: 'invalid form: ok false with the errors',
          code: `
            const res = mod.submitRegistration({ email: '', password: '', confirm: '' });
            assert.equal(res.ok, false);
            assert.deepStrictEqual(res.errors, { email: 'Required', password: 'Required' });
          `,
        },
      ],
      hints: [
        'Per field: a chain of guards assigning at most one message.',
        'The confirm check lives in the password chain’s final else-if — that encodes "only when password is valid".',
        'submitRegistration: validate, branch on Object.keys(errors).length, build the payload WITHOUT confirm and with the email normalized.',
      ],
      explanation:
        'The full form lifecycle in two pure functions: validation producing the errors record (with cross-field logic — confirm depends on password — expressed by WHERE the check sits in the chain), and a submit gate returning a discriminated union so callers must handle both branches. The payload deliberately differs from the form values: trimmed, lowercased, and confirm dropped — what the user TYPES is not what the API should RECEIVE.',
    }),
  ]
);
