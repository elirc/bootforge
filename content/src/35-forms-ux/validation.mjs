import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested, withItems } from './_kit.mjs';
import { RULES, SCHEMAS } from './_real.mjs';
import { nativeValidation } from './new-lessons.mjs';

const C = 'forms-ux/validation';

const RULES_PRE = `const req = (msg = 'Required') => (v) => (v === undefined || v === null || String(v).trim() === '' ? msg : null);
const min = (n) => (v) => (v && String(v).length < n ? 'Must be at least ' + n + ' characters' : null);
const digits = (v) => (v && !/^\\d+$/.test(v) ? 'Digits only' : null);`;

// ---------------------------------------------------------------- Lesson 1

const rules = lesson('rule-combinators', 'Composable Validation Rules', `
## A rule is a tiny function

The simplest useful definition: a **rule** takes a value (and optionally all form values) and returns an error message, or \`null\` when the value is fine.

\`\`\`js
const required = (msg = 'Required') => (v) =>
  v === undefined || v === null || String(v).trim() === '' ? msg : null;
const minLength = (n) => (v) =>
  v && v.length < n ? \`Must be at least \${n} characters\` : null;
const compose = (...rules) => (v, values) => {
  for (const rule of rules) {
    const msg = rule(v, values);
    if (msg) return msg;
  }
  return null;
};
const username = compose(required(), minLength(3));
username('');    // 'Required'
username('ab');  // 'Must be at least 3 characters'
username('ada'); // null
\`\`\`

Walk through it:

1. \`required()\` and \`minLength(3)\` are **factories**: they return rules configured by their arguments.
2. \`minLength\` passes on an empty value (\`v && ...\`). Only \`required\` reports emptiness. That way an *optional* field with a minimum length accepts "blank" but rejects "ab".
3. \`compose\` tries rules in order and returns the **first** message, so a field shows one clear problem at a time.

Because every rule has the same shape, you can build new ones from old ones: \`when(predicate, rule)\` applies a rule only when other values say so (a company name is required only for business accounts), and \`collectAll\` returns every message for a live password checklist.

### Rules as data

Forms built from configuration (an admin panel, a survey builder) store rules as data, such as \`{ rule: "minLength", n: 3 }\`, and an interpreter turns them into checks. Same idea, serializable form.

### Common mistakes

- Making every rule fail on empty input, so optional fields can never be left blank.
- Returning \`false\`/\`true\` instead of a message, which forces another lookup to explain the error.
- Validating untrimmed input, so \`"   "\` passes "required".
- Off-by-one comparisons: "at least 3" means \`length < 3\` fails, not \`length <= 3\`.
`, [
  quiz({
    slug: 'quiz-empty-passes',
    prompt: 'Why should rules like `minLength`, `email`, and `pattern` return `null` (no error) for an empty value?',
    options: [
      'So only `required` decides whether blank is allowed',
      'Because empty strings cannot be measured',
      'To make validation faster by skipping most rule calls',
      'Because browsers never submit empty fields to the server',
    ],
    answer: 0,
    hints: ['Think about an optional "website" field with a URL rule.'],
    explanation: 'If every rule failed on blank input, an optional field with a format rule could never be left empty. Letting `required` own emptiness keeps the rules independent: add `required()` to make a field mandatory, leave it out to make it optional.',
    skills: ['crud-validation'],
  }),
  outputEx({
    slug: 'output-compose-order',
    prompt: 'Predict what each call prints. `compose` returns the first message from its rules.',
    code: code`
      const required = (v) => (v.trim() === '' ? 'Required' : null);
      const min3 = (v) => (v && v.length < 3 ? 'Too short' : null);
      const noSpaces = (v) => (v.includes(' ') ? 'No spaces' : null);
      const compose = (...rules) => (v) => {
        for (const r of rules) { const m = r(v); if (m) return m; }
        return null;
      };
      const username = compose(required, min3, noSpaces);
      console.log(username(''));
      console.log(username('a b'));
      console.log(username('a  bc'));
      console.log(username('ada'));`,
    hints: ['`"a b"` has length 3.', 'Check the rules in order and stop at the first message.'],
    explanation: '`""` fails `required`. `"a b"` has length 3, so it passes `min3` and then fails `noSpaces`. `"a  bc"` is long enough and fails `noSpaces`. `"ada"` passes every rule, so `compose` returns `null`.',
    skills: ['higher-order-functions'],
  }),
  stepsEx({
    slug: 'worked-when-rule', tier: 'core',
    title: 'A rule that depends on another field',
    prompt: 'A signup form has `accountType` (`"personal"` or `"business"`) and `company`. The company name is required only for business accounts. Build it from small rules.',
    steps: [
      { text: 'Rules receive `(value, values)`. The second argument gives access to other fields, so a rule for `company` can read `values.accountType`.',
        question: 'Which wrapper fits "apply this rule only if a condition on the values holds"?', options: ['`when(predicate, rule)`', '`compose(rule, predicate)`', '`required(predicate)`'], answer: 0 },
      { text: '`when` takes a predicate over all values and a rule:\n\n```js\nconst when = (pred, rule) => (v, values) => (pred(values) ? rule(v, values) : null);\n```',
        question: 'What does `when((vals) => vals.accountType === "business", required())` return for `company: ""` on a **personal** account?', options: ['`null`', '`"Required"`', 'It throws'], answer: 0 },
      { text: 'The predicate is false, so the wrapped rule never runs and the result is `null`. For a business account the same input gives `"Required"`.',
        question: 'The user switches from business to personal. When should the company field be re-validated?', options: ['When accountType changes, since the rule reads it', 'Only when the company field itself is edited again later', 'Never, because the rule already ran once'], answer: 0 },
      { text: 'A rule that reads another field is a **dependency**. When `accountType` changes, re-run the company rule too, or a stale "Required" message stays on screen after it no longer applies. Many libraries call this `deps` or "trigger".' },
    ],
    hints: ['The second argument of a rule is the whole values object.'],
    explanation: 'Conditional requirements are just rules that read other values. Wrapping them with `when` keeps each rule simple, and remembering the dependency keeps the error display in sync when the controlling field changes.',
    skills: ['higher-order-functions', 'crud-validation'],
  }),
  tested({
    slug: 'rule-factories', title: 'Rule factories', difficulty: 1,
    prompt: [
      'Export three factories that each return a rule `(value) => message | null`:',
      '- `required(msg = "Required")`: fails for `undefined`, `null`, a whitespace-only string, or an empty array.',
      '- `minLength(n)`: `"Must be at least n characters"` when the value is non-empty and shorter than `n`.',
      '- `maxLength(n)`: `"Must be at most n characters"` when longer than `n`.',
      'Length rules pass on empty values.',
    ].join('\n'),
    fn: 'minLength', params: 'n',
    starter: 'export function required(msg = \'Required\') {\n  // your code here\n}\n\nexport function minLength(n) {\n  // your code here\n}\n\nexport function maxLength(n) {\n  // your code here\n}\n',
    sol: code`
      const isEmpty = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);
      export function required(msg = 'Required') {
        return (v) => (isEmpty(v) ? msg : null);
      }
      export function minLength(n) {
        return (v) => (!isEmpty(v) && v.length < n ? 'Must be at least ' + n + ' characters' : null);
      }
      export function maxLength(n) {
        return (v) => (!isEmpty(v) && v.length > n ? 'Must be at most ' + n + ' characters' : null);
      }`,
    tests: [
      ['required', `assert.equal(typeof mod.required, 'function', 'export required');
const r = mod.required(); assert.equal(r(''), 'Required'); assert.equal(r('   '), 'Required'); assert.equal(r(null), 'Required'); assert.equal(r([]), 'Required'); assert.equal(r('x'), null); assert.equal(r(0), null);
assert.equal(mod.required('Enter your name')(undefined), 'Enter your name');`],
      ['minLength boundary', `const m = mod.minLength(3); assert.equal(m('ab'), 'Must be at least 3 characters'); assert.equal(m('abc'), null); assert.equal(m(''), null);`],
      ['maxLength boundary', `assert.equal(typeof mod.maxLength, 'function', 'export maxLength');
const m = mod.maxLength(5); assert.equal(m('abcdef'), 'Must be at most 5 characters'); assert.equal(m('abcde'), null); assert.equal(m(''), null);`],
    ],
    hints: ['Write one `isEmpty` helper and share it.', '"At least 3" fails only when the length is below 3.'],
    why: 'Factories bake configuration into a closure, so `minLength(3)` and `minLength(8)` are two different rules from one definition. Sharing `isEmpty` keeps "blank" consistent: whitespace counts as empty for `required`, and the length rules stay silent on it.',
    skills: ['closures', 'crud-validation'],
  }),
  tested({
    slug: 'compose', tier: 'core', title: 'compose: first failing rule wins',
    prompt: 'Export `compose(...rules)`. It returns a rule `(value, values) => message | null` that runs each rule in order with both arguments and returns the first non-null message, or `null` if all pass. Later rules must not run once one fails.',
    fn: 'compose', params: '...rules',
    sol: code`
      export function compose(...rules) {
        return (value, values) => {
          for (const rule of rules) {
            const msg = rule(value, values);
            if (msg) return msg;
          }
          return null;
        };
      }`,
    pre: RULES_PRE,
    tests: [
      ['order and first message', `const pin = mod.compose(req(), digits, min(4));
assert.equal(pin(''), 'Required'); assert.equal(pin('12a'), 'Digits only'); assert.equal(pin('12'), 'Must be at least 4 characters'); assert.equal(pin('1234'), null);`],
      ['passes all values to each rule', `let seen; const spy = (v, all) => { seen = all; return null; };
mod.compose(spy)('x', { a: 1 }); assert.deepStrictEqual(seen, { a: 1 });`],
      ['short-circuits', `let calls = 0; const count = () => { calls++; return null; };
mod.compose(() => 'stop', count)('x', {}); assert.equal(calls, 0, 'rules after a failure must not run');`],
      ['no rules means valid', `assert.equal(mod.compose()('anything', {}), null);`],
    ],
    hints: ['Return a new function; loop inside it.'],
    why: 'Short-circuiting means the field shows the most basic problem first ("Required" before "Too short") and skips expensive checks once one fails. Passing `values` through lets composed rules include cross-field checks.',
    skills: ['higher-order-functions'],
  }),
  tested({
    slug: 'collect-all', title: 'collectAll for live checklists',
    prompt: 'Password fields often show a live checklist instead of one message. Export `collectAll(...rules)`, which returns a function `(value, values) => string[]` containing every non-null message, in rule order.',
    fn: 'collectAll', params: '...rules',
    sol: code`
      export function collectAll(...rules) {
        return (value, values) => rules.map((rule) => rule(value, values)).filter(Boolean);
      }`,
    pre: `const len8 = (v) => (v.length < 8 ? 'At least 8 characters' : null);
const upper = (v) => (!/[A-Z]/.test(v) ? 'One uppercase letter' : null);
const num = (v) => (!/\\d/.test(v) ? 'One number' : null);`,
    tests: [
      ['all failing', `assert.deepStrictEqual(mod.collectAll(len8, upper, num)('abc'), ['At least 8 characters', 'One uppercase letter', 'One number']);`],
      ['some failing', `assert.deepStrictEqual(mod.collectAll(len8, upper, num)('abcdefgh1'), ['One uppercase letter']);`],
      ['all passing', `assert.deepStrictEqual(mod.collectAll(len8, upper, num)('Abcdefg1'), []);`],
    ],
    hints: ['`map` every rule, then `filter(Boolean)` removes the nulls.'],
    why: 'A checklist tells the user every remaining requirement at once, which is kinder than revealing them one at a time. It is the same rules as `compose`, collected instead of short-circuited.',
    skills: ['higher-order-functions'],
  }),
  tested({
    slug: 'when-rule', title: 'when: conditional rules',
    prompt: 'Export `when(predicate, rule)`. It returns a rule `(value, values) => message | null` that calls `rule(value, values)` only when `predicate(values)` is truthy, and returns `null` otherwise.',
    fn: 'when', params: 'predicate, rule',
    sol: code`
      export function when(predicate, rule) {
        return (value, values) => (predicate(values) ? rule(value, values) : null);
      }`,
    pre: RULES_PRE + `\nconst isBiz = (vals) => vals.accountType === 'business';`,
    tests: [
      ['applies when the condition holds', `assert.equal(mod.when(isBiz, req())('', { accountType: 'business' }), 'Required');`],
      ['skips otherwise', `assert.equal(mod.when(isBiz, req())('', { accountType: 'personal' }), null);`],
      ['the rule sees value and values', `let got; mod.when(() => true, (v, all) => { got = [v, all.k]; return null; })('x', { k: 1 }); assert.deepStrictEqual(got, ['x', 1]);`],
      ['the rule does not run when skipped', `let ran = false; mod.when(() => false, () => { ran = true; return 'x'; })('v', {}); assert.equal(ran, false);`],
    ],
    hints: ['A ternary inside the returned function is enough.'],
    why: '`when` turns a business condition ("only for business accounts") into an ordinary rule, so it composes with everything else. Remember the dependency: the field must be re-validated when the controlling field changes.',
    skills: ['higher-order-functions', 'crud-validation'],
  }),
  drill({
    slug: 'date-range', title: 'Cross-field rule: a booking range',
    prompt: [
      'Export `dateRangeErrors({ start, end })`. Dates are `"YYYY-MM-DD"` strings or `""`. Return an errors object:',
      '- missing `start`: `start: "Required"`; missing `end`: `end: "Required"`.',
      '- if both exist and `end` is before `start`: `end: "End date must be on or after the start date"`.',
      '- if the stay is longer than 30 nights: `end: "Stays are limited to 30 nights"`.',
      'Put cross-field errors on `end`, the field the user should change.',
    ].join('\n'),
    fn: 'dateRangeErrors', params: '{ start, end }',
    sol: code`
      export function dateRangeErrors({ start, end }) {
        const errors = {};
        if (!start) errors.start = 'Required';
        if (!end) errors.end = 'Required';
        if (start && end) {
          const nights = (Date.parse(end + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z')) / 86400000;
          if (nights < 0) errors.end = 'End date must be on or after the start date';
          else if (nights > 30) errors.end = 'Stays are limited to 30 nights';
        }
        return errors;
      }`,
    cases: [
      [[{ start: '2026-10-01', end: '2026-10-05' }], {}],
      [[{ start: '', end: '' }], { start: 'Required', end: 'Required' }],
      [[{ start: '2026-10-05', end: '2026-10-01' }], { end: 'End date must be on or after the start date' }],
      [[{ start: '2026-10-01', end: '2026-10-01' }], {}],
      [[{ start: '2026-10-01', end: '2026-11-01' }], { end: 'Stays are limited to 30 nights' }],
      [[{ start: '2026-10-01', end: '2026-10-31' }], {}],
    ],
    hints: ['Parse as UTC midnight so the day difference is exact.', 'Only compare once both dates are present.'],
    why: 'Cross-field rules belong to the form, but their messages must live on a field so the user knows what to change. The later date is the natural place. Parsing at UTC midnight avoids daylight-saving shifts that would make a day 23 or 25 hours long.',
    skills: ['crud-validation', 'date-math'],
  }),
  drill({
    slug: 'normalize', title: 'Normalize before you validate', frozen: true,
    prompt: 'Export `normalize(values, spec)`. `spec` maps field names to a list of steps applied in order: `"trim"`, `"lower"`, `"collapse"` (runs of whitespace become one space), and `"digits"` (remove every non-digit). Fields not in `spec` and non-string values are returned unchanged. Return a new object.',
    fn: 'normalize', params: 'values, spec',
    sol: code`
      const STEPS = {
        trim: (s) => s.trim(),
        lower: (s) => s.toLowerCase(),
        collapse: (s) => s.replace(/\\s+/g, ' '),
        digits: (s) => s.replace(/\\D/g, ''),
      };
      export function normalize(values, spec) {
        const out = { ...values };
        for (const [field, steps] of Object.entries(spec)) {
          if (typeof out[field] !== 'string') continue;
          out[field] = steps.reduce((s, step) => STEPS[step](s), out[field]);
        }
        return out;
      }`,
    cases: [
      [[{ email: '  Ada@Example.COM ' }, { email: ['trim', 'lower'] }], { email: 'ada@example.com' }],
      [[{ phone: '(555) 123-4567' }, { phone: ['digits'] }], { phone: '5551234567' }],
      [[{ name: '  Ada   Lovelace ' }, { name: ['collapse', 'trim'] }], { name: 'Ada Lovelace' }],
      [[{ age: 36, bio: ' hi ' }, { age: ['trim'] }], { age: 36, bio: ' hi ' }],
    ],
    hints: ['A lookup table of step functions plus `reduce` applies the steps in order.'],
    why: 'Normalizing first means validation checks the value you will actually store, and users are not punished for a stray space or for typing their phone number with dashes. Doing it from a spec keeps it declarative and testable.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-compose', title: 'Build compose',
    prompt: 'Arrange the lines into `compose(...rules)`, which returns the first error message from its rules.',
    lines: [
      'function compose(...rules) {',
      '  return (value, values) => {',
      '    for (const rule of rules) {',
      '      const msg = rule(value, values);',
      '      if (msg) return msg;',
      '    }',
      '    return null;',
      '  };',
      '}',
    ],
    distractors: ['    return rules.map((rule) => rule(value, values));'],
    hints: ['`return null` belongs after the loop, inside the returned function.'],
    explanation: 'The outer function captures the rules and returns a new rule. Inside it, the loop returns the first message it finds, and `return null` only runs after every rule passed. The `map` distractor would collect every result, which is `collectAll`, not `compose`.',
    skills: ['higher-order-functions'],
  }),
  spotEx({
    slug: 'spot-min-off-by-one', title: 'Three characters rejected',
    prompt: 'A username rule says "at least 3 characters", but typing `"ada"` still shows "Must be at least 3 characters". Click the buggy line.',
    code: code`
      const minLength = (n) => (value) => {
        if (!value) return null;
        if (value.length <= n) {
          return 'Must be at least ' + n + ' characters';
        }
        return null;
      };`,
    bugLines: [3],
    hints: ['Is a length of exactly `n` allowed?'],
    explanation: 'Line 3 uses `<=`, so a value of exactly `n` characters fails. "At least 3" means only lengths below 3 fail: `value.length < n`.',
    skills: ['debugging', 'crud-validation'],
  }),
  fillEx({
    slug: 'fill-pattern-rule', title: 'A pattern rule',
    prompt: 'Complete the `pattern` factory: it passes empty values, and otherwise returns `message` when the regular expression does not match.',
    template: 'const pattern = (re, message) => (value) => {\n  if (value === ___) return null;\n  return re.___(value) ? ___ : message;\n};',
    blanks: [["''", '""'], ['test'], ['null']],
    hints: ['Which RegExp method returns a boolean?'],
    explanation: 'Empty values pass so `required` stays in charge of blanks. `re.test(value)` returns `true` on a match, in which case the rule returns `null` (no error).',
    skills: ['regex-basics'],
  }),
  drill({
    slug: 'validate-rules', title: 'Challenge: rule strings', difficulty: 3,
    prompt: [
      'Some back-office tools store rules as strings, like `"required|min:3|max:20"`. Export `validateRules(values, rules)` returning `{ field: message }` for the first failing rule of each field (omit valid fields). Rules, checked left to right:',
      '- `required`: fails on `undefined`, `null`, or a whitespace-only string. Message: `"<field> is required"`.',
      '- `numeric`: must be a number or a numeric string. `"<field> must be a number"`.',
      '- `min:n` / `max:n`: if the field also has `numeric`, compare the numeric value: `"<field> must be at least n"` / `"<field> must be at most n"`; otherwise compare string length: `"<field> must be at least n characters"` / `"... at most n characters"`.',
      '- `email`: matches `/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/`. `"<field> must be a valid email"`.',
      '- `same:other`: must equal `values[other]`. `"<field> must match <other>"`.',
      'Every rule except `required` passes on an empty value.',
    ].join('\n'),
    fn: 'validateRules', params: 'values, rules',
    sol: code`
      const isEmpty = (v) => v === undefined || v === null || String(v).trim() === '';
      export function validateRules(values, rules) {
        const errors = {};
        for (const [field, spec] of Object.entries(rules)) {
          const list = spec.split('|').map((r) => r.split(':'));
          const numeric = list.some(([name]) => name === 'numeric');
          const v = values[field];
          for (const [name, arg] of list) {
            let msg = null;
            if (name === 'required') {
              if (isEmpty(v)) msg = field + ' is required';
            } else if (isEmpty(v)) {
              continue;
            } else if (name === 'numeric') {
              if (!Number.isFinite(Number(v))) msg = field + ' must be a number';
            } else if (name === 'min' || name === 'max') {
              const n = Number(arg);
              const size = numeric ? Number(v) : String(v).length;
              const unit = numeric ? '' : ' characters';
              if (name === 'min' && size < n) msg = field + ' must be at least ' + n + unit;
              if (name === 'max' && size > n) msg = field + ' must be at most ' + n + unit;
            } else if (name === 'email') {
              if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(v)) msg = field + ' must be a valid email';
            } else if (name === 'same') {
              if (v !== values[arg]) msg = field + ' must match ' + arg;
            }
            if (msg) { errors[field] = msg; break; }
          }
        }
        return errors;
      }`,
    cases: [
      [[{ name: '' }, { name: 'required|min:2' }], { name: 'name is required' }],
      [[{ name: 'A' }, { name: 'required|min:2' }], { name: 'name must be at least 2 characters' }],
      [[{ age: '15' }, { age: 'required|numeric|min:18' }], { age: 'age must be at least 18' }],
      [[{ age: 'ten' }, { age: 'numeric|min:18' }], { age: 'age must be a number' }],
      [[{ age: '' }, { age: 'numeric|min:18' }], {}],
      [[{ bio: 'abcdef' }, { bio: 'max:5' }], { bio: 'bio must be at most 5 characters' }],
      [[{ bio: 'abcde', name: 'Al', age: '18' }, { bio: 'max:5', name: 'required|min:2', age: 'numeric|min:18|max:18' }], {}],
      [[{ email: 'ada@x' }, { email: 'required|email' }], { email: 'email must be a valid email' }],
      [[{ password: 'secret1', confirm: 'secret2' }, { password: 'required|min:6', confirm: 'required|same:password' }], { confirm: 'confirm must match password' }],
      [[{ email: 'ada@x.io', qty: '3' }, { email: 'required|email', qty: 'numeric|max:10' }], {}],
    ],
    hints: ['Split on `|`, then each rule on `:` into a name and an argument.', 'Decide `numeric` once per field before checking `min`/`max`.', 'Skip non-required rules when the value is empty; stop at the first message.'],
    why: 'This is a small interpreter: rule strings are data, and the loop turns them into checks. Knowing whether a field is numeric changes what `min` means, which is why Laravel-style validators look at the whole rule list before checking sizes.',
    skills: ['crud-validation'],
  }),
  drill({
    slug: 'validate-spec', title: 'Rules as JSON data',
    prompt: [
      'Export `validateSpec(values, spec)`. `spec` maps fields to arrays of rule objects; return `{ field: message }` for the first failing rule (omit valid fields):',
      '- `{ rule: "required" }`: `"Required"` for `undefined`, `null`, or whitespace-only strings.',
      '- `{ rule: "minLength", n }` / `{ rule: "maxLength", n }`: `"Must be at least n characters"` / `"Must be at most n characters"`.',
      '- `{ rule: "pattern", source, message }`: build a `RegExp` from `source`; fail with `message`.',
      '- `{ rule: "oneOf", values }`: `"Choose one of: a, b"` (values joined with `", "`).',
      'All rules except `required` pass on empty values.',
    ].join('\n'),
    fn: 'validateSpec', params: 'values, spec',
    sol: code`
      const isEmpty = (v) => v === undefined || v === null || String(v).trim() === '';
      function check(r, v) {
        if (r.rule === 'required') return isEmpty(v) ? 'Required' : null;
        if (isEmpty(v)) return null;
        if (r.rule === 'minLength') return String(v).length < r.n ? 'Must be at least ' + r.n + ' characters' : null;
        if (r.rule === 'maxLength') return String(v).length > r.n ? 'Must be at most ' + r.n + ' characters' : null;
        if (r.rule === 'pattern') return new RegExp(r.source).test(v) ? null : r.message;
        if (r.rule === 'oneOf') return r.values.includes(v) ? null : 'Choose one of: ' + r.values.join(', ');
        return null;
      }
      export function validateSpec(values, spec) {
        const errors = {};
        for (const [field, list] of Object.entries(spec)) {
          for (const r of list) {
            const msg = check(r, values[field]);
            if (msg) { errors[field] = msg; break; }
          }
        }
        return errors;
      }`,
    cases: [
      [[{ zip: '' }, { zip: [{ rule: 'required' }, { rule: 'pattern', source: '^\\d{5}$', message: 'Use 5 digits' }] }], { zip: 'Required' }],
      [[{ zip: '1234' }, { zip: [{ rule: 'required' }, { rule: 'pattern', source: '^\\d{5}$', message: 'Use 5 digits' }] }], { zip: 'Use 5 digits' }],
      [[{ size: 'XL' }, { size: [{ rule: 'oneOf', values: ['S', 'M', 'L'] }] }], { size: 'Choose one of: S, M, L' }],
      [[{ nick: '' }, { nick: [{ rule: 'minLength', n: 3 }] }], {}],
      [[{ nick: 'abc', tag: 'abcdefgh' }, { nick: [{ rule: 'minLength', n: 3 }], tag: [{ rule: 'maxLength', n: 8 }] }], {}],
      [[{ nick: 'toolongname', zip: '12345' }, { nick: [{ rule: 'maxLength', n: 8 }], zip: [{ rule: 'pattern', source: '^\\d{5}$', message: 'Use 5 digits' }] }], { nick: 'Must be at most 8 characters' }],
    ],
    hints: ['Write `check(ruleObject, value)` for one rule, then loop with an early `break`.'],
    why: 'Storing rules as JSON lets a non-developer configure a form, and the same spec can be sent to the server so both sides validate identically. Interpreting objects instead of strings avoids parsing and makes rules easy to extend with new fields.',
    skills: ['crud-validation'],
    reviewOf: `${C}/rule-combinators/validate-rules`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const schemas = lesson('schemas', 'Schemas: Parse, Don\'t Just Validate', `
## From rules to schemas

A **schema** describes the whole shape of a form's data in one object: which fields exist, their types, constraints, defaults, and nesting. Libraries like Zod, Yup, and Valibot work this way. Instead of asking "is this valid?", a schema **parses**: it takes untrusted input and returns either clean, typed data or a list of issues.

\`\`\`js
const schema = {
  type: 'object',
  fields: {
    name: { type: 'string', min: 2 },
    items: { type: 'array', of: { type: 'object', fields: { qty: { type: 'number', min: 1 } } } },
  },
};
parse(schema, { name: 'A', items: [{ qty: 2 }, { qty: 0 }], admin: true });
// { success: false, data: null, issues: [
//   { path: 'name', message: 'Must be at least 2 characters' },
//   { path: 'items.1.qty', message: 'Must be at least 1' } ] }
\`\`\`

Walk through what happened:

1. The parser walks the schema and the input **together**, recursively.
2. Each issue carries a **path** (\`items.1.qty\`). Paths are how an error finds its way back to the right input on screen.
3. The parser collects **all** issues, not just the first, so every broken field can be marked at once. Within one field, it reports the first problem.
4. \`admin: true\` is not in the schema, so it is **stripped** from the output. Unknown keys never sneak into your data.

### Parse, don't validate

A validator answers yes or no and leaves you holding the same untyped input. A parser hands back new data you can trust: trimmed, coerced (the string \`"3"\` becomes the number \`3\` when you ask for coercion), defaults filled in, and unknown keys removed. Code after the parse never needs to re-check.

### One schema, many uses

The same schema can validate on the client, validate again on the server (never trust the client), generate HTML constraint attributes such as \`required\` and \`maxlength\`, and produce TypeScript types.

### Common mistakes

- Building paths from the key alone, so every \`qty\` error lands on the first row.
- Stopping at the first issue in the whole form, forcing the user through one error per submit.
- Forgetting that \`0\` and \`false\` are real values, not "missing".
`, [
  flashcard({
    slug: 'card-parse-not-validate',
    front: 'What does "parse, don\'t validate" mean for form data?',
    back: 'Turn untrusted input into new, trusted data in one step: coerce types, apply defaults, strip unknown keys, and return either clean data or a list of issues. Later code uses the parsed result and never re-checks.',
    explanation: 'A yes/no validator leaves you with the original untyped input; a parser gives you something whose shape is guaranteed.',
    skills: ['crud-validation'],
  }),
  quiz({
    slug: 'quiz-collect-all-issues',
    prompt: 'A signup form has five broken fields. How should a schema parser report them?',
    options: [
      'One issue per broken field, all at once, each with a path',
      'Only the first broken field, so the user is not overwhelmed',
      'A single message: "Form invalid"',
      'Every failing rule of every field, in one long list on top',
    ],
    answer: 0,
    hints: ['How many times should the user have to press Submit to find all the problems?'],
    explanation: 'Reporting all broken fields at once, each with its first problem, lets the user fix everything in one pass. Stopping at the first field makes them submit five times; listing every rule of every field is noise.',
  }),
  stepsEx({
    slug: 'worked-paths', tier: 'core',
    title: 'How an issue gets its path',
    prompt: 'Parse `{ items: [{ qty: 2 }, { qty: 0 }] }` against `items: array of { qty: number, min 1 }`. Follow the path as the parser recurses.',
    steps: [
      { text: 'The root is an object. The parser visits field `items` with path `"items"`.',
        question: 'The array has two elements. What path does the second element get?', options: ['`"items.1"`', '`"1"`', '`"items[2]"`'], answer: 0 },
      { text: 'Array elements extend the path with their index: `"items.0"` and `"items.1"` (zero-based).',
        question: 'Inside `items.1`, the parser checks `qty`. What is the full path of its issue?', options: ['`"items.1.qty"`', '`"items.qty.1"`', '`"items[1].qty"`'], answer: 0 },
      { text: 'Each level appends its key: `"items" + ".1" + ".qty"`. The issue is `{ path: "items.1.qty", message: "Must be at least 1" }`.',
        question: 'The input field for that row is named `items.1.qty`. What does the form do with the issue?', options: ['Shows it next to the second row\'s qty field', 'Shows it once at the top of the form only', 'Shows it next to every qty field in the list'], answer: 0 },
      { text: 'Because paths use the same dotted names as the inputs, mapping issues to fields is a direct lookup. That is why the path must be built from the full prefix at every level, not just the last key.' },
    ],
    hints: ['Every recursive call receives the path so far.'],
    explanation: 'Paths are built by passing a prefix down the recursion and appending one key or index per level. Matching path syntax with input names turns error placement into a simple lookup.',
    skills: ['recursion'],
  }),
  drill({
    slug: 'check-primitive', title: 'Check a primitive schema', difficulty: 1,
    prompt: [
      'Export `checkType(schema, value)` returning a message or `null`:',
      '- `{ type: "string", min?, max? }`: `"Expected a string"`, `"Must be at least n characters"`, `"Must be at most n characters"`.',
      '- `{ type: "number", int?, min?, max? }`: `"Expected a number"` (also for `NaN`/`Infinity`), `"Must be a whole number"`, `"Must be at least n"`, `"Must be at most n"`.',
      '- `{ type: "boolean" }`: `"Expected true or false"`.',
      '- `{ type: "enum", values }`: `"Must be one of: a, b"`.',
      'Check the type first, then constraints in the order listed.',
    ].join('\n'),
    fn: 'checkType', params: 'schema, value',
    sol: code`
      export function checkType(s, v) {
        if (s.type === 'string') {
          if (typeof v !== 'string') return 'Expected a string';
          if (s.min !== undefined && v.length < s.min) return 'Must be at least ' + s.min + ' characters';
          if (s.max !== undefined && v.length > s.max) return 'Must be at most ' + s.max + ' characters';
        } else if (s.type === 'number') {
          if (typeof v !== 'number' || !Number.isFinite(v)) return 'Expected a number';
          if (s.int && !Number.isInteger(v)) return 'Must be a whole number';
          if (s.min !== undefined && v < s.min) return 'Must be at least ' + s.min;
          if (s.max !== undefined && v > s.max) return 'Must be at most ' + s.max;
        } else if (s.type === 'boolean') {
          if (typeof v !== 'boolean') return 'Expected true or false';
        } else if (s.type === 'enum') {
          if (!s.values.includes(v)) return 'Must be one of: ' + s.values.join(', ');
        }
        return null;
      }`,
    cases: [
      [[{ type: 'string', min: 2 }, 'A'], 'Must be at least 2 characters'],
      [[{ type: 'string', max: 3 }, 'abcd'], 'Must be at most 3 characters'],
      [[{ type: 'string' }, 42], 'Expected a string'],
      [[{ type: 'number', int: true, min: 1 }, 1.5], 'Must be a whole number'],
      [[{ type: 'number', min: 1 }, 0], 'Must be at least 1'],
      [[{ type: 'number', max: 10 }, 10], null],
      [[{ type: 'number', min: 1 }, 1], null],
      [[{ type: 'string', min: 2, max: 3 }, 'ab'], null],
      [[{ type: 'string', min: 2, max: 3 }, 'abc'], null],
      [[{ type: 'string', min: 2 }, ['a']], 'Expected a string'],
      [[{ type: 'number', min: 5 }, '3'], 'Expected a number'],
      [[{ type: 'number' }, '3'], 'Expected a number'],
      [[{ type: 'boolean' }, 'true'], 'Expected true or false'],
      [[{ type: 'enum', values: ['S', 'M'] }, 'L'], 'Must be one of: S, M'],
    ],
    hints: ['Use `!== undefined` checks so a `min` of 0 still counts.'],
    why: 'Checking the type before constraints guarantees each constraint sees the kind of value it expects. Comparing against `undefined` matters because `min: 0` is a real constraint that a truthiness check would skip.',
    skills: ['type-narrowing'],
  }),
  drill({
    slug: 'parse-object', tier: 'core', title: 'Parse a flat object',
    prompt: [
      'Export `parseObject(schema, input)`. `schema.fields` maps names to primitive schemas (string, number, enum) that may also have `optional: true` or a `default`.',
      'For each field: a value of `undefined`, `null`, or `""` is **missing**. Missing with a `default` uses the default; missing and optional is left out; otherwise the error is `"Required"`. Present values must pass the type and constraint checks: string `min` gives `"Must be at least n characters"`, number `min` gives `"Must be at least n"`, a wrong type gives `"Expected a string"` / `"Expected a number"`, enum gives `"Must be one of: a, b"`.',
      'Unknown input keys are dropped. Return `{ ok: true, data }` or `{ ok: false, errors }` with one message per field.',
    ].join('\n'),
    fn: 'parseObject', params: 'schema, input',
    sol: code`
      function check(s, v) {
        if (s.type === 'string') {
          if (typeof v !== 'string') return 'Expected a string';
          if (s.min !== undefined && v.length < s.min) return 'Must be at least ' + s.min + ' characters';
        }
        if (s.type === 'number') {
          if (typeof v !== 'number' || !Number.isFinite(v)) return 'Expected a number';
          if (s.min !== undefined && v < s.min) return 'Must be at least ' + s.min;
        }
        if (s.type === 'enum' && !s.values.includes(v)) return 'Must be one of: ' + s.values.join(', ');
        return null;
      }
      export function parseObject(schema, input) {
        const data = {};
        const errors = {};
        for (const [name, s] of Object.entries(schema.fields)) {
          const v = input[name];
          if (v === undefined || v === null || v === '') {
            if ('default' in s) data[name] = s.default;
            else if (!s.optional) errors[name] = 'Required';
            continue;
          }
          const msg = check(s, v);
          if (msg) errors[name] = msg;
          else data[name] = v;
        }
        return Object.keys(errors).length ? { ok: false, errors } : { ok: true, data };
      }`,
    cases: [
      [[{ fields: { name: { type: 'string', min: 2 }, plan: { type: 'enum', values: ['free', 'pro'], default: 'free' } } }, { name: 'Ada', admin: true }],
        { ok: true, data: { name: 'Ada', plan: 'free' } }],
      [[{ fields: { name: { type: 'string', min: 2 }, age: { type: 'number', min: 13 } } }, { name: '', age: 9 }],
        { ok: false, errors: { name: 'Required', age: 'Must be at least 13' } }],
      [[{ fields: { nick: { type: 'string', optional: true }, qty: { type: 'number' } } }, { nick: '', qty: 0 }],
        { ok: true, data: { qty: 0 } }],
      [[{ fields: { qty: { type: 'number' } } }, { qty: '3' }], { ok: false, errors: { qty: 'Expected a number' } }],
      [[{ fields: { age: { type: 'number', min: 13 }, name: { type: 'string', min: 2 } } }, { age: '5', name: ['a'] }], { ok: false, errors: { age: 'Expected a number', name: 'Expected a string' } }],
      [[{ fields: { age: { type: 'number', min: 13 }, name: { type: 'string', min: 2 } } }, { age: 13, name: 'Al' }], { ok: true, data: { age: 13, name: 'Al' } }],
      [[{ fields: { plan: { type: 'enum', values: ['free', 'pro'] } } }, { plan: 'gold' }], { ok: false, errors: { plan: 'Must be one of: free, pro' } }],
    ],
    hints: ['Handle the missing case first, with its three outcomes.', 'Build `data` only from schema fields, which strips unknown keys automatically.'],
    why: 'Iterating over the schema rather than the input is what strips unknown keys such as `admin`. Note that `0` is present (only `undefined`, `null`, and `""` are missing), so a quantity of zero is checked rather than reported as required.',
    skills: ['crud-validation'],
  }),
  drill({
    slug: 'parse-nested', title: 'Nested objects and arrays with paths',
    prompt: [
      'Export `parseNested(schema, input)` returning `{ ok, issues }`, where `issues` is a list of `{ path, message }` in visiting order. Schemas:',
      '- `{ type: "object", fields }`: non-objects (or arrays) give `"Expected an object"`; otherwise check each field at `path.field`.',
      '- `{ type: "array", of, min? }`: non-arrays give `"Expected a list"`; fewer than `min` items give `"Must have at least n items"` (and stop); otherwise check each item at `path.index`.',
      '- `{ type: "string", min? }` and `{ type: "number", min? }` as before (`"Expected a string"`, `"Must be at least n characters"`, `"Expected a number"`, `"Must be at least n"`).',
      '`undefined` or `null` gives `"Required"`. The root path is `""`, so a root field\'s path is just its name.',
    ].join('\n'),
    fn: 'parseNested', params: 'schema, input',
    sol: code`
      const join = (path, key) => (path === '' ? String(key) : path + '.' + key);
      function walk(s, v, path, issues) {
        const fail = (message) => issues.push({ path, message });
        if (v === undefined || v === null) return fail('Required');
        if (s.type === 'object') {
          if (typeof v !== 'object' || Array.isArray(v)) return fail('Expected an object');
          for (const [k, child] of Object.entries(s.fields)) walk(child, v[k], join(path, k), issues);
        } else if (s.type === 'array') {
          if (!Array.isArray(v)) return fail('Expected a list');
          if (s.min !== undefined && v.length < s.min) return fail('Must have at least ' + s.min + ' items');
          v.forEach((item, i) => walk(s.of, item, join(path, i), issues));
        } else if (s.type === 'string') {
          if (typeof v !== 'string') return fail('Expected a string');
          if (s.min !== undefined && v.length < s.min) fail('Must be at least ' + s.min + ' characters');
        } else if (s.type === 'number') {
          if (typeof v !== 'number' || !Number.isFinite(v)) return fail('Expected a number');
          if (s.min !== undefined && v < s.min) fail('Must be at least ' + s.min);
        }
      }
      export function parseNested(schema, input) {
        const issues = [];
        walk(schema, input, '', issues);
        return { ok: issues.length === 0, issues };
      }`,
    cases: [
      [[{ type: 'object', fields: { name: { type: 'string', min: 2 }, items: { type: 'array', of: { type: 'object', fields: { qty: { type: 'number', min: 1 } } } } } }, { name: 'A', items: [{ qty: 2 }, { qty: 0 }] }],
        { ok: false, issues: [{ path: 'name', message: 'Must be at least 2 characters' }, { path: 'items.1.qty', message: 'Must be at least 1' }] }],
      [[{ type: 'object', fields: { address: { type: 'object', fields: { city: { type: 'string' }, zip: { type: 'string' } } } } }, { address: { city: 'Paris' } }],
        { ok: false, issues: [{ path: 'address.zip', message: 'Required' }] }],
      [[{ type: 'object', fields: { tags: { type: 'array', of: { type: 'string' }, min: 1 } } }, { tags: [] }],
        { ok: false, issues: [{ path: 'tags', message: 'Must have at least 1 items' }] }],
      [[{ type: 'object', fields: { tags: { type: 'array', of: { type: 'string' } } } }, { tags: 'js' }],
        { ok: false, issues: [{ path: 'tags', message: 'Expected a list' }] }],
      [[{ type: 'object', fields: { a: { type: 'number' } } }, { a: 0 }], { ok: true, issues: [] }],
      [[{ type: 'object', fields: { name: { type: 'string', min: 2 }, items: { type: 'array', min: 2, of: { type: 'object', fields: { qty: { type: 'number', min: 1 } } } } } }, { name: 'Al', items: [{ qty: 1 }, { qty: 1 }] }], { ok: true, issues: [] }],
      [[{ type: 'object', fields: { tags: { type: 'array', of: { type: 'string' }, min: 3 } } }, { tags: 'js' }], { ok: false, issues: [{ path: 'tags', message: 'Expected a list' }] }],
    ],
    hints: ['Write a recursive `walk(schema, value, path, issues)`.', 'Join paths carefully so the root does not produce a leading dot.'],
    why: 'Passing the path down the recursion gives every issue its full address, which is exactly the input name in a nested form. Collecting into one shared list visits fields in schema order, so the error summary lists them in the same order as the form.',
    skills: ['recursion', 'crud-validation'],
  }),
  drill({
    slug: 'issues-to-fields', title: 'Issues to a field error map',
    prompt: 'Parsers often report paths as arrays: `{ path: ["items", 1, "qty"], message }`. Export `issuesToFields(issues)` returning an object keyed by dotted path (`"items.1.qty"`). Keep only the first message per path. An empty path is a form-level error: store it under `"_form"`.',
    fn: 'issuesToFields', params: 'issues',
    sol: code`
      export function issuesToFields(issues) {
        const out = {};
        for (const { path, message } of issues) {
          const key = path.length ? path.join('.') : '_form';
          if (!(key in out)) out[key] = message;
        }
        return out;
      }`,
    cases: [
      [[[{ path: ['email'], message: 'Invalid email' }]], { email: 'Invalid email' }],
      [[[{ path: ['items', 1, 'qty'], message: 'Too small' }, { path: ['items', 1, 'qty'], message: 'Not an integer' }]], { 'items.1.qty': 'Too small' }],
      [[[{ path: [], message: 'Passwords do not match' }, { path: ['name'], message: 'Required' }]], { _form: 'Passwords do not match', name: 'Required' }],
      [[[]], {}],
    ],
    hints: ['`path.join(".")` handles numbers too.'],
    why: 'A flat map keyed by the input name is what the form UI wants: each field looks up its own message. Keeping the first message per field matches the "one problem at a time" rule, and the `_form` bucket catches errors that belong to no single input.',
    skills: ['data-transformation', 'forms'],
  }),
  tested({
    slug: 'string-builder', title: 'A chainable, immutable string schema',
    prompt: [
      'Export `string()`, which returns a schema object with chainable methods:',
      '- `.min(n)`, `.max(n)`, `.trim()`: each returns a **new** schema; the original is unchanged.',
      '- `.parse(value)`: returns `{ ok: true, value }` or `{ ok: false, error }`. Non-strings fail with `"Expected a string"`. If `trim()` was used, trim first, then check. Messages: `"Must be at least n characters"`, `"Must be at most n characters"`. The returned value is the trimmed one.',
    ].join('\n'),
    fn: 'string', params: '',
    sol: code`
      function make(opts) {
        return {
          min: (n) => make({ ...opts, min: n }),
          max: (n) => make({ ...opts, max: n }),
          trim: () => make({ ...opts, trim: true }),
          parse(value) {
            if (typeof value !== 'string') return { ok: false, error: 'Expected a string' };
            const v = opts.trim ? value.trim() : value;
            if (opts.min !== undefined && v.length < opts.min) return { ok: false, error: 'Must be at least ' + opts.min + ' characters' };
            if (opts.max !== undefined && v.length > opts.max) return { ok: false, error: 'Must be at most ' + opts.max + ' characters' };
            return { ok: true, value: v };
          },
        };
      }
      export function string() {
        return make({});
      }`,
    tests: [
      ['plain string', `assert.deepStrictEqual(mod.string().parse('hi'), { ok: true, value: 'hi' }); assert.deepStrictEqual(mod.string().parse(5), { ok: false, error: 'Expected a string' });`],
      ['min and max', `const s = mod.string().min(2).max(4);
assert.deepStrictEqual(s.parse('a'), { ok: false, error: 'Must be at least 2 characters' });
assert.deepStrictEqual(s.parse('abcde'), { ok: false, error: 'Must be at most 4 characters' });
assert.deepStrictEqual(s.parse('abc'), { ok: true, value: 'abc' });
assert.deepStrictEqual(s.parse('ab'), { ok: true, value: 'ab' });
assert.deepStrictEqual(s.parse('abcd'), { ok: true, value: 'abcd' });`],
      ['trim happens before checks', `const s = mod.string().trim().min(2);
assert.deepStrictEqual(s.parse('  a  '), { ok: false, error: 'Must be at least 2 characters' });
assert.deepStrictEqual(s.parse('  ab '), { ok: true, value: 'ab' });`],
      ['methods return new schemas', `const base = mod.string(); const strict = base.min(5);
assert.deepStrictEqual(base.parse('ab'), { ok: true, value: 'ab' }, 'base must be unchanged');
assert.equal(strict.parse('ab').ok, false);`],
    ],
    hints: ['Store options in a closure and have each method call a `make(newOptions)` helper.', 'Spread the old options into the new object so nothing is mutated.'],
    why: 'Immutable builders let you share a base schema safely: `const name = string().trim()` can be extended with `.min(2)` in one place and `.max(50)` in another without either affecting the other. This is how Zod-style APIs are built.',
    skills: ['closures', 'immutability'],
  }),
  drill({
    slug: 'parse-contact', title: 'A discriminated contact preference',
    prompt: [
      'Export `parseContact(input)`. `input.method` decides which other field matters:',
      '- `"email"`: `email` must contain an `@` followed later by a `.`; data is `{ method, email }`. Error on `email`: `"Enter an email address"` when empty, `"Enter a valid email address"` otherwise.',
      '- `"phone"`: remove spaces, dashes, and parentheses from `phone`; it must be exactly 10 digits; data is `{ method, phone: digits }`. Error on `phone`: `"Enter a 10-digit phone number"`.',
      '- `"none"`: data is `{ method: "none" }`.',
      '- anything else: error on `method`: `"Choose how we should contact you"`.',
      'Return `{ ok: true, data }` (fields for other methods are dropped) or `{ ok: false, errors }`.',
    ].join('\n'),
    fn: 'parseContact', params: 'input',
    sol: code`
      export function parseContact(input) {
        const { method } = input;
        if (method === 'email') {
          const email = (input.email ?? '').trim();
          if (!email) return { ok: false, errors: { email: 'Enter an email address' } };
          if (!/@.*\\./.test(email)) return { ok: false, errors: { email: 'Enter a valid email address' } };
          return { ok: true, data: { method, email } };
        }
        if (method === 'phone') {
          const digits = (input.phone ?? '').replace(/[\\s()-]/g, '');
          if (!/^\\d{10}$/.test(digits)) return { ok: false, errors: { phone: 'Enter a 10-digit phone number' } };
          return { ok: true, data: { method, phone: digits } };
        }
        if (method === 'none') return { ok: true, data: { method } };
        return { ok: false, errors: { method: 'Choose how we should contact you' } };
      }`,
    cases: [
      [[{ method: 'email', email: 'ada@x.io', phone: '555' }], { ok: true, data: { method: 'email', email: 'ada@x.io' } }],
      [[{ method: 'email', email: '' }], { ok: false, errors: { email: 'Enter an email address' } }],
      [[{ method: 'email', email: 'ada.x@io' }], { ok: false, errors: { email: 'Enter a valid email address' } }],
      [[{ method: 'phone', phone: '(555) 123-4567' }], { ok: true, data: { method: 'phone', phone: '5551234567' } }],
      [[{ method: 'phone', phone: '555-1234' }], { ok: false, errors: { phone: 'Enter a 10-digit phone number' } }],
      [[{ method: 'none', email: 'x' }], { ok: true, data: { method: 'none' } }],
      [[{}], { ok: false, errors: { method: 'Choose how we should contact you' } }],
    ],
    hints: ['Branch on `method` first; each branch validates only its own field.'],
    why: 'This is a discriminated union in form clothing: one field (the tag) decides which other fields are required. Dropping fields from the inactive branch keeps stale data, such as a phone number typed before switching to email, out of what you store.',
    skills: ['discriminated-unions', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-walk-object', title: 'Recurse into an object schema',
    prompt: 'Arrange the lines into the object branch of a schema walker that builds full paths for each field.',
    lines: [
      'function walkObject(schema, value, path, issues) {',
      "  if (typeof value !== 'object' || value === null) {",
      "    issues.push({ path, message: 'Expected an object' });",
      '    return;',
      '  }',
      '  for (const [key, child] of Object.entries(schema.fields)) {',
      "    walk(child, value[key], path ? path + '.' + key : key, issues);",
      '  }',
      '}',
    ],
    distractors: ['    walk(child, value[key], key, issues);'],
    hints: ['A nested field\'s path must include its parent\'s path.'],
    explanation: 'The type guard returns early so the loop never indexes into a non-object. Each child gets `path + "." + key` (or just `key` at the root). The distractor passes only `key`, which loses the parent and sends nested errors to the wrong field.',
    skills: ['recursion'],
  }),
  spotEx({
    slug: 'spot-lost-index', title: 'Every row error lands on row one',
    prompt: 'An order form has three item rows. Row 3 has `qty: 0`, but the error appears under the **first** row\'s quantity, because its path is `"qty"` instead of `"items.2.qty"`. Click the line that loses the path.',
    code: code`
      function walk(schema, value, path, issues) {
        if (schema.type === 'array') {
          value.forEach((item, i) => walk(schema.of, item, path + '.' + i, issues));
        } else if (schema.type === 'object') {
          for (const [key, child] of Object.entries(schema.fields)) {
            walk(child, value[key], key, issues);
          }
        } else if (schema.type === 'number' && value < schema.min) {
          issues.push({ path, message: 'Must be at least ' + schema.min });
        }
      }`,
    bugLines: [6],
    hints: ['Compare how the array branch and the object branch build the child path.'],
    explanation: 'Line 6 passes `key` alone, throwing away `"items.2"`. The array branch is correct; the object branch must also extend the prefix: `path ? path + "." + key : key`. The symptom shows up in the UI, but the cause is here.',
    skills: ['debugging', 'recursion'],
  }),
  matchEx({
    slug: 'match-schema-terms', title: 'Schema vocabulary',
    prompt: 'Match each schema feature with what it does.',
    pairs: [
      ['Coercion', 'Turns the string "3" into the number 3'],
      ['Default', 'Fills in a value when the field is missing'],
      ['Strip unknown keys', 'Drops fields the schema does not declare'],
      ['Refinement', 'Adds a custom check, such as two fields matching'],
      ['Transform', 'Changes a valid value, such as trimming or lowercasing'],
      ['Issue path', 'Says which input an error belongs to'],
    ],
    hints: ['Two of these change values; one removes data.'],
    explanation: 'Coercion and transforms change values, defaults add missing ones, and stripping removes undeclared ones. Refinements add checks the basic types cannot express, and issue paths connect each failure back to an input.',
    skills: ['crud-validation'],
  }),
  drill({
    slug: 'mini-schema', title: 'Challenge: a mini schema parser', difficulty: 3,
    prompt: [
      'Export `parse(schema, input)` returning `{ success, data, issues }` (`data` is `null` when there are issues). Node types: `string`, `number`, `boolean`, `enum`, `object`, `array`. Any node may have `optional`, `default`, or `coerce`.',
      '- **Missing** is `undefined` or `null` (and, for coerced number/boolean nodes, a blank string). Missing with `default` uses the default; optional is omitted from the parent object; otherwise issue `"Required"`.',
      '- **Coerce**: a coerced `number` turns a numeric string into a number; a coerced `boolean` maps `"true"`/`"on"` to `true` and `"false"`/`"off"` to `false`.',
      '- `string` (`min`, `max` on length): `"Expected a string"`, `"Must be at least n characters"`, `"Must be at most n characters"`.',
      '- `number` (`min`, `max`): `"Expected a number"`, `"Must be at least n"`, `"Must be at most n"`. `boolean`: `"Expected a boolean"`. `enum`: `"Must be one of: a, b"`.',
      '- `object` (`fields`, strip unknown keys): `"Expected an object"`. `array` (`of`, `min`, `max` items): `"Expected a list"`, `"Must have at least n items"`, `"Must have at most n items"`.',
      'Collect every issue as `{ path, message }`, one per node, with dotted paths (root `""`).',
    ].join('\n'),
    fn: 'parse', params: 'schema, input',
    sol: code`
      const join = (p, k) => (p === '' ? String(k) : p + '.' + k);
      const MISSING = Symbol('missing');
      function coerce(s, v) {
        if (!s.coerce || typeof v !== 'string') return v;
        const t = v.trim();
        if (t === '' && (s.type === 'number' || s.type === 'boolean')) return null;
        if (s.type === 'number' && Number.isFinite(Number(t))) return Number(t);
        if (s.type === 'boolean') {
          if (t === 'true' || t === 'on') return true;
          if (t === 'false' || t === 'off') return false;
        }
        return v;
      }
      function walk(s, raw, path, issues) {
        const v = coerce(s, raw);
        const fail = (message) => { issues.push({ path, message }); return MISSING; };
        if (v === undefined || v === null) {
          if ('default' in s) return s.default;
          if (s.optional) return MISSING;
          return fail('Required');
        }
        switch (s.type) {
          case 'string':
            if (typeof v !== 'string') return fail('Expected a string');
            if (s.min !== undefined && v.length < s.min) return fail('Must be at least ' + s.min + ' characters');
            if (s.max !== undefined && v.length > s.max) return fail('Must be at most ' + s.max + ' characters');
            return v;
          case 'number':
            if (typeof v !== 'number' || !Number.isFinite(v)) return fail('Expected a number');
            if (s.min !== undefined && v < s.min) return fail('Must be at least ' + s.min);
            if (s.max !== undefined && v > s.max) return fail('Must be at most ' + s.max);
            return v;
          case 'boolean':
            return typeof v === 'boolean' ? v : fail('Expected a boolean');
          case 'enum':
            return s.values.includes(v) ? v : fail('Must be one of: ' + s.values.join(', '));
          case 'object': {
            if (typeof v !== 'object' || Array.isArray(v)) return fail('Expected an object');
            const out = {};
            for (const [k, child] of Object.entries(s.fields)) {
              const r = walk(child, v[k], join(path, k), issues);
              if (r !== MISSING) out[k] = r;
            }
            return out;
          }
          case 'array': {
            if (!Array.isArray(v)) return fail('Expected a list');
            if (s.min !== undefined && v.length < s.min) return fail('Must have at least ' + s.min + ' items');
            if (s.max !== undefined && v.length > s.max) return fail('Must have at most ' + s.max + ' items');
            return v.map((item, i) => walk(s.of, item, join(path, i), issues));
          }
          default:
            return v;
        }
      }
      export function parse(schema, input) {
        const issues = [];
        const data = walk(schema, input, '', issues);
        return issues.length ? { success: false, data: null, issues } : { success: true, data: data === MISSING ? null : data, issues };
      }`,
    cases: [
      [[{ type: 'object', fields: { name: { type: 'string', min: 2 }, age: { type: 'number', coerce: true, min: 13 }, news: { type: 'boolean', coerce: true, default: false } } }, { name: 'Ada', age: '36', role: 'admin' }],
        { success: true, data: { name: 'Ada', age: 36, news: false }, issues: [] }],
      [[{ type: 'object', fields: { age: { type: 'number', coerce: true } } }, { age: '  ' }],
        { success: false, data: null, issues: [{ path: 'age', message: 'Required' }] }],
      [[{ type: 'object', fields: { agree: { type: 'boolean', coerce: true } } }, { agree: 'on' }],
        { success: true, data: { agree: true }, issues: [] }],
      [[{ type: 'object', fields: { nick: { type: 'string', optional: true }, size: { type: 'enum', values: ['S', 'M'] } } }, { size: 'L' }],
        { success: false, data: null, issues: [{ path: 'size', message: 'Must be one of: S, M' }] }],
      [[{ type: 'object', fields: { items: { type: 'array', min: 1, max: 2, of: { type: 'object', fields: { qty: { type: 'number', min: 1 } } } } } }, { items: [{ qty: 1 }, { qty: 0 }] }],
        { success: false, data: null, issues: [{ path: 'items.1.qty', message: 'Must be at least 1' }] }],
      [[{ type: 'object', fields: { items: { type: 'array', max: 1, of: { type: 'string' } } } }, { items: ['a', 'b'] }],
        { success: false, data: null, issues: [{ path: 'items', message: 'Must have at most 1 items' }] }],
      [[{ type: 'object', fields: { a: { type: 'string' }, b: { type: 'object', fields: { c: { type: 'number' } } } } }, { a: 5, b: [] }],
        { success: false, data: null, issues: [{ path: 'a', message: 'Expected a string' }, { path: 'b', message: 'Expected an object' }] }],
      [[{ type: 'object', fields: { qty: { type: 'number', coerce: true } } }, { qty: '3x' }],
        { success: false, data: null, issues: [{ path: 'qty', message: 'Expected a number' }] }],
      [[{ type: 'object', fields: { news: { type: 'boolean', optional: true, default: false } } }, {}],
        { success: true, data: { news: false }, issues: [] }],
      [[{ type: 'object', fields: { age: { type: 'number', min: 13 }, tags: { type: 'array', min: 2, of: { type: 'string' } } } }, { age: 13, tags: ['a', 'b'] }],
        { success: true, data: { age: 13, tags: ['a', 'b'] }, issues: [] }],
    ],
    hints: ['Coerce first, then handle missing, then switch on the type.', 'Use a sentinel value to mean "omit this key" for optional fields.', 'Pass the path down and append one key or index per level.'],
    why: 'The parser does three jobs in a fixed order: coerce raw input, settle missing values (default, optional, or required), then check the type and constraints. Returning new values from each level builds clean data while the shared issue list collects every failure with its path. Unknown keys disappear because objects are rebuilt from the schema.',
    skills: ['crud-validation', 'recursion'],
  }),
  drill({
    slug: 'schema-to-fields', title: 'Constraint attributes from a schema',
    prompt: [
      'One schema can also drive the HTML. Export `schemaToFields(schema)` for an object schema (fields may be nested objects; no arrays). Return a list, in field order, of `{ name, input, required, attrs }`:',
      '- `name`: dotted path. `input`: `"text"` for strings (`"email"` when `format: "email"`), `"number"`, `"checkbox"` for booleans, `"select"` for enums.',
      '- `required`: true unless the node is `optional` or has a `default`.',
      '- `attrs`: strings map `min`/`max` to `minlength`/`maxlength`; numbers keep `min`/`max`; enums get `options` (the values). Only include constraints that exist.',
    ].join('\n'),
    fn: 'schemaToFields', params: 'schema',
    sol: code`
      export function schemaToFields(schema, prefix = '') {
        const out = [];
        for (const [k, s] of Object.entries(schema.fields)) {
          const name = prefix + k;
          if (s.type === 'object') { out.push(...schemaToFields(s, name + '.')); continue; }
          const attrs = {};
          let input = 'text';
          if (s.type === 'string') {
            input = s.format === 'email' ? 'email' : 'text';
            if (s.min !== undefined) attrs.minlength = s.min;
            if (s.max !== undefined) attrs.maxlength = s.max;
          } else if (s.type === 'number') {
            input = 'number';
            if (s.min !== undefined) attrs.min = s.min;
            if (s.max !== undefined) attrs.max = s.max;
          } else if (s.type === 'boolean') input = 'checkbox';
          else if (s.type === 'enum') { input = 'select'; attrs.options = s.values; }
          out.push({ name, input, required: !s.optional && !('default' in s), attrs });
        }
        return out;
      }`,
    cases: [
      [[{ fields: { email: { type: 'string', format: 'email', max: 100 }, age: { type: 'number', min: 13, optional: true } } }],
        [{ name: 'email', input: 'email', required: true, attrs: { maxlength: 100 } }, { name: 'age', input: 'number', required: false, attrs: { min: 13 } }]],
      [[{ fields: { address: { type: 'object', fields: { city: { type: 'string', min: 2 } } }, plan: { type: 'enum', values: ['free', 'pro'], default: 'free' } } }],
        [{ name: 'address.city', input: 'text', required: true, attrs: { minlength: 2 } }, { name: 'plan', input: 'select', required: false, attrs: { options: ['free', 'pro'] } }]],
      [[{ fields: { agree: { type: 'boolean' } } }], [{ name: 'agree', input: 'checkbox', required: true, attrs: {} }]],
    ],
    hints: ['Recurse into nested objects with a dotted prefix, like `changedPaths`.'],
    why: 'Generating `required`, `minlength`, and `max` from the same schema the parser uses means the browser\'s built-in hints and your validation can never disagree. The server still re-parses, because client attributes are only a convenience, never a security boundary.',
    reviewOf: `${C}/schemas/mini-schema`,
  }),
]);

export default module_('validation', 'Validation Rules & Schemas', [nativeValidation, withItems(rules, RULES), withItems(schemas, SCHEMAS)]);
