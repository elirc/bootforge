import { lesson, quiz, fnEx, variants, code } from '../_lib.mjs';
import { immutEx } from './_react.mjs';
import { outputFormEvents } from './outputs.mjs';

export default lesson(
  'controlled-forms-logic',
  'Controlled Forms as Pure Logic',
  `
## The form is an object

In a **controlled form**, the single source of truth is a state object; inputs display it and events update it:

\`\`\`jsx
const [form, setForm] = useState({ email: '', password: '' });

<input
  name="email"
  value={form.email}                                        // display FROM state
  onChange={(e) => setForm(updateField(form, e.target.name, e.target.value))}  // update INTO state
/>
\`\`\`

The input shows exactly \`form.email\` — always. Typing fires onChange, which computes the next form object; the re-render pushes the new value back into the input. The loop state → input → event → state is the controlled-input mental model, and everything interesting in it is **pure logic**:

\`\`\`js
function updateField(form, name, value) {
  return { ...form, [name]: value };        // one handler serves every field
}
const errors = validate(form);              // derived — never stored
const canSubmit = Object.keys(errors).length === 0;
\`\`\`

Validation is last lesson's derivation discipline applied to forms: errors are **computed from the form on every render**, not stored next to it, so they can never go stale. The remaining refinement is *when to show them* — the \`touched\` pattern tracks which fields the user has visited so pristine fields aren't shouting "Required" before anyone typed.

This lesson builds the whole kit: field updaters, validators, visibility rules, submit gates, serializers.

### Common mistakes

- Storing errors in state and updating them "when things change" — they drift. Derive them.
- One onChange per field, each hard-coding its own key. The \`name\` attribute + computed property handles all fields with one function.
- Parsing as the user types ("age must be a number" while they typed \`1\`…). Keep raw strings in form state; parse on validate/submit.
`,
  [
    quiz({
      slug: 'quiz-controlled-meaning',
      prompt: 'What makes an input "controlled"?',
      options: [
        'Its value prop comes from state, and its onChange handler updates that state',
        'It is disabled until the form is valid, so React controls when it accepts typing',
        'Its value is set once through defaultValue, and React reads it back from the DOM on submit',
        'It is rendered with the special <ControlledInput> element instead of a plain input',
      ],
      answer: 0,
      explanation:
        'Controlled means the component owns the value: what the input shows IS form state, keystroke by keystroke, never the input\'s own memory. An input with only defaultValue is uncontrolled. The payoff: validation, formatting, clearing, and prefilling are all plain state operations — no reaching into the DOM to ask an input what it currently holds.',
    }),
    quiz({
      slug: 'quiz-single-handler',
      prompt: 'How does ONE onChange handler serve ten different form fields?',
      options: [
        'Each input has a name; the handler sets that key: { ...form, [name]: value }',
        'It cannot; React requires one handler per field',
        "By position: React passes the input's index as a second argument",
        'By parsing the input placeholder text',
      ],
      answer: 0,
      explanation:
        'The event tells you which field fired (target.name) and what it now holds (target.value); a computed-property spread does the rest. Adding an eleventh field means adding an input with a name — zero new handler code. This is the updateField you are about to write.',
    }),
    quiz({
      slug: 'quiz-errors-derived',
      prompt: 'Where should validation errors live?',
      options: [
        'Nowhere: derive them from the form state on every render',
        'In their own useState, set from each onChange handler next to the field it checks',
        'In the DOM, as a data attribute on each input, read back when needed',
        'On the server only, since checks in the browser can be bypassed',
      ],
      answer: 0,
      explanation:
        'Errors are a pure function of the form: validate(form) recomputed each render is always exactly current, so store only the form (and perhaps which fields were touched). Stored errors are the drift bug again — fix the email, submit, and the stale "invalid email" blocks you. touched is genuine state (it records user behavior); errors never are.',
    }),
    quiz({
      slug: 'quiz-touched-why',
      prompt: 'A fresh signup form shows "Required" under every empty field before the user types anything. The standard fix?',
      options: [
        'Track touched per field (set on blur) and only SHOW an error once its field is touched',
        'Validate only on submit, so no error exists before the first submit',
        'Start every field with placeholder text so nothing is empty',
        'Delay validation with a timer',
      ],
      answer: 0,
      explanation:
        'Two separate derivations: whether a field IS invalid (from form) and whether to SAY so (from touched). Submit-only validation loses live feedback; the touched gate keeps feedback immediate but polite. visibleErrors(errors, touched) below implements exactly this.',
    }),
    outputFormEvents,
    ...variants(
      [
        {
          slug: 'update-field',
          fn: 'updateField',
          kind: 'immut',
          desc: "the universal field updater: takes `(form, name, value)` and returns a new form object with that key set: `updateField({ email: '', pw: '' }, 'email', 'a@b.c')` → `{ email: 'a@b.c', pw: '' }`.",
          cases: [
            { args: [{ email: '', pw: '' }, 'email', 'a@b.c'], expect: { email: 'a@b.c', pw: '' } },
            { args: [{ email: 'x', pw: '' }, 'pw', 'secret'], expect: { email: 'x', pw: 'secret' } },
          ],
          sol: code`
            export function updateField(form, name, value) {
              return { ...form, [name]: value };
            }
          `,
          hint: 'Spread plus computed property — one line.',
          why: 'The heart of every controlled form: one immutable setter for all fields, driven by the input\'s name. Every keystroke in every field of every form you will build flows through this exact line.',
        },
        {
          slug: 'update-nested-field',
          fn: 'updateAddress',
          kind: 'immut',
          desc: "takes `(form, key, value)` where form is `{ name, address: { city, zip } }`, and sets a key INSIDE address immutably: both the form object AND the address object must be new: `updateAddress({ name: 'A', address: { city: '', zip: '' } }, 'city', 'Berlin')` → address `{ city: 'Berlin', zip: '' }`.",
          cases: [
            {
              args: [{ name: 'A', address: { city: '', zip: '' } }, 'city', 'Berlin'],
              expect: { name: 'A', address: { city: 'Berlin', zip: '' } },
            },
            {
              args: [{ name: 'A', address: { city: 'X', zip: '1' } }, 'zip', '2'],
              expect: { name: 'A', address: { city: 'X', zip: '2' } },
            },
          ],
          sol: code`
            export function updateAddress(form, key, value) {
              return { ...form, address: { ...form.address, [key]: value } };
            }
          `,
          hint: 'Two spreads: the outer form and the inner address.',
          why: 'Nested state needs a new object at EVERY level along the changed path — the shallow-spread trap from the events lesson, solved by spreading each layer. Deeply nested forms are why many teams keep form state flat.',
        },
      ],
      (p) =>
        immutEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export \`${p.fn}\` — ${p.desc}\n\n**Immutability is graded:** inputs are snapshotted and must be unchanged; the return value must be a new object.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'email-error',
          fn: 'emailError',
          desc: "takes an email string and returns `''` when it looks plausible (contains exactly one `@` with at least one character before it and a `.` somewhere after it), else `'Invalid email'`.",
          cases: [
            { args: ['ada@example.com'], expect: '' },
            { args: ['nope'], expect: 'Invalid email' },
            { args: ['@x.com'], expect: 'Invalid email' },
            { args: ['a@b'], expect: 'Invalid email' },
            { args: ['a@@b.com'], expect: 'Invalid email' },
            { args: ['a@b.co'], expect: '' },
          ],
          sol: code`
            export function emailError(email) {
              const first = email.indexOf('@');
              const last = email.lastIndexOf('@');
              if (first < 1 || first !== last) return 'Invalid email';
              const domain = email.slice(first + 1);
              if (!domain.includes('.')) return 'Invalid email';
              return '';
            }
          `,
          hint: 'indexOf/lastIndexOf for the single-@ rule; check the domain part for a dot.',
          why: 'A pragmatic plausibility check — real email validation is "send a confirmation link"; the client just catches obvious typos. indexOf twice detects duplicates without a regex, and slicing after the @ scopes the dot requirement to the domain.',
        },
        {
          slug: 'match-error',
          fn: 'confirmError',
          desc: "takes `(password, confirm)` and returns `''` when they match, else `'Passwords do not match'`. An empty confirm returns the error too (it certainly doesn't match).",
          cases: [
            { args: ['abc12345', 'abc12345'], expect: '' },
            { args: ['abc12345', 'abc1234'], expect: 'Passwords do not match' },
            { args: ['abc12345', ''], expect: 'Passwords do not match' },
          ],
          sol: code`
            export function confirmError(password, confirm) {
              return password === confirm ? '' : 'Passwords do not match';
            }
          `,
          hint: 'Strict string equality.',
          why: 'A cross-field validator: it reads TWO form fields, which is why validate(form) takes the whole form rather than running field validators in isolation. Field rules compose; cross-field rules need the full picture.',
        },
        {
          slug: 'password-checks',
          fn: 'passwordChecks',
          desc: 'takes a password and returns the checklist object `{ minLength, hasNumber, hasUpper }` — booleans for: at least 8 chars, contains a digit, contains an uppercase letter. (This powers those live requirement checklists.)',
          cases: [
            { args: ['abc'], expect: { minLength: false, hasNumber: false, hasUpper: false } },
            { args: ['Abcdefg1'], expect: { minLength: true, hasNumber: true, hasUpper: true } },
            { args: ['abcdefg1'], expect: { minLength: true, hasNumber: true, hasUpper: false } },
          ],
          sol: code`
            export function passwordChecks(pw) {
              return {
                minLength: pw.length >= 8,
                hasNumber: /[0-9]/.test(pw),
                hasUpper: /[A-Z]/.test(pw),
              };
            }
          `,
          hint: 'Three independent booleans; character-class regexes for the two scans.',
          why: 'The live checklist UI (as you type, requirements tick green) is this derivation re-run per keystroke — controlled inputs make it trivial because state always holds the current text. Each ✓/✗ row renders one boolean.',
        },
        {
          slug: 'validate-login',
          fn: 'validateLogin',
          desc: "takes a login form `{ email, password }` and returns an errors object containing ONLY the failing fields: email required ('Required' for empty-after-trim) else must contain '@' ('Invalid email'); password required ('Required'). Valid form → `{}`.",
          cases: [
            { args: [{ email: '', password: '' }], expect: { email: 'Required', password: 'Required' } },
            { args: [{ email: 'nope', password: 'x' }], expect: { email: 'Invalid email' } },
            { args: [{ email: 'a@b.c', password: 'x' }], expect: {} },
          ],
          sol: code`
            export function validateLogin(form) {
              const errors = {};
              if (form.email.trim() === '') errors.email = 'Required';
              else if (!form.email.includes('@')) errors.email = 'Invalid email';
              if (form.password === '') errors.password = 'Required';
              return errors;
            }
          `,
          hint: 'Build an empty object, add keys only for failures; required beats format.',
          why: 'The errors-object convention: keys mirror form fields, absence means valid, and {} means submittable. The else-if encodes rule priority — "Required" and "Invalid email" should never stack on one field.',
        },
        {
          slug: 'can-submit',
          fn: 'canSubmit',
          desc: 'takes `(errors, submitting)` and returns whether the submit button is enabled: no error keys AND not already submitting.',
          cases: [
            { args: [{}, false], expect: true },
            { args: [{}, true], expect: false },
            { args: [{ email: 'Required' }, false], expect: false },
          ],
          sol: code`
            export function canSubmit(errors, submitting) {
              return Object.keys(errors).length === 0 && !submitting;
            }
          `,
          hint: 'Two conditions ANDed.',
          why: 'The submit gate combines a derivation (validity) with genuine state (an in-flight request). Disabling during submit is the no-double-order guard — the same idempotency instinct as the SQL course\'s guarded UPDATE.',
        },
        {
          slug: 'visible-errors',
          fn: 'visibleErrors',
          desc: 'takes `(errors, touched)` and returns only the error entries whose field is touched: `visibleErrors({ email: "Required", pw: "Required" }, { email: true })` → `{ email: "Required" }`.',
          cases: [
            {
              args: [{ email: 'Required', pw: 'Required' }, { email: true }],
              expect: { email: 'Required' },
            },
            { args: [{ email: 'Required' }, {}], expect: {} },
            { args: [{}, { email: true }], expect: {} },
          ],
          sol: code`
            export function visibleErrors(errors, touched) {
              const out = {};
              for (const key of Object.keys(errors)) {
                if (touched[key]) out[key] = errors[key];
              }
              return out;
            }
          `,
          hint: 'Copy over only the error keys that are true in touched.',
          why: 'The polite-forms pattern as a pure function: validity (errors) and visibility (touched) stay separate concerns, intersected at the last moment. Submit buttons check errors; error MESSAGES render from visibleErrors.',
        },
        {
          slug: 'touch-all',
          fn: 'touchAll',
          desc: "takes a form object and returns a touched object with every form key set to true — used when the user hits Submit, so all errors become visible at once: `touchAll({ email: '', pw: '' })` → `{ email: true, pw: true }`.",
          cases: [
            { args: [{ email: '', pw: '' }], expect: { email: true, pw: true } },
            { args: [{}], expect: {} },
          ],
          sol: code`
            export function touchAll(form) {
              const out = {};
              for (const key of Object.keys(form)) out[key] = true;
              return out;
            }
          `,
          hint: 'Map the form keys to true in a fresh object.',
          why: 'The submit-click companion to per-field blur: pressing Submit means the user has implicitly "visited" everything, so visibility gates open everywhere and every problem shows at once instead of one blur at a time.',
        },
        {
          slug: 'parse-number-field',
          fn: 'parseQuantityField',
          desc: "takes the raw string from a quantity input and returns the integer when the TRIMMED string is all digits and at least 1 (`'3'` → 3), else `null` — for `''`, `'abc'`, `'1.5'`, `'0'`, and `'-2'` alike.",
          cases: [
            { args: ['3'], expect: 3 },
            { args: [' 12 '], expect: 12 },
            { args: ['abc'], expect: null },
            { args: ['1.5'], expect: null },
            { args: ['0'], expect: null },
            { args: [''], expect: null },
            { args: ['1'], expect: 1 },
          ],
          sol: code`
            export function parseQuantityField(raw) {
              const s = raw.trim();
              if (!/^[0-9]+$/.test(s)) return null;
              const n = Number(s);
              return n >= 1 ? n : null;
            }
          `,
          hint: 'Validate the string shape with a regex first, then convert and range-check.',
          why: "Form state kept the raw string while typing; this is the parse-at-the-boundary step. The all-digits regex rejects what Number() would sloppily accept ('1.5' → 1.5, '' → 0), and null — not NaN, not 0 — is the unambiguous \"not valid\" signal.",
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}`,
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
      slug: 'challenge-signup-logic',
      title: 'Challenge: the whole signup form brain',
      prompt: `Export \`signupState(form, touched, submitting)\` — the complete derived state for a signup form \`{ email, password, confirm }\`:

Validation rules (errors object contains only failing fields, first matching rule wins per field):
- email: \`'Required'\` when empty after trim, else \`'Invalid email'\` when it doesn't contain \`'@'\`
- password: \`'Required'\` when empty, else \`'Password too weak'\` unless it has ≥8 chars AND a digit AND an uppercase letter
- confirm: \`'Passwords do not match'\` when it differs from password (an empty confirm with an empty password matches, so no error)

Return \`{ errors, visibleErrors, canSubmit }\`:
- \`errors\`: the full validation result
- \`visibleErrors\`: only the error entries whose field is true in \`touched\`
- \`canSubmit\`: no errors at all AND not \`submitting\``,
      fn: 'signupState',
      cases: [
        {
          args: [{ email: '', password: '', confirm: '' }, { email: true }, false],
          expect: {
            errors: { email: 'Required', password: 'Required' },
            visibleErrors: { email: 'Required' },
            canSubmit: false,
          },
        },
        {
          args: [{ email: 'a@b.c', password: 'Abcdefg1', confirm: 'Abcdefg1' }, {}, false],
          expect: { errors: {}, visibleErrors: {}, canSubmit: true },
        },
        {
          args: [{ email: 'a@b.c', password: 'Abcdefg1', confirm: 'nope' }, { confirm: true }, false],
          expect: {
            errors: { confirm: 'Passwords do not match' },
            visibleErrors: { confirm: 'Passwords do not match' },
            canSubmit: false,
          },
        },
        {
          args: [{ email: 'a@b.c', password: 'Abcdefg1', confirm: 'Abcdefg1' }, {}, true],
          expect: { errors: {}, visibleErrors: {}, canSubmit: false },
        },
        {
          args: [{ email: 'a@b.c', password: 'weak', confirm: 'weak' }, { password: true, confirm: true }, false],
          expect: {
            errors: { password: 'Password too weak' },
            visibleErrors: { password: 'Password too weak' },
            canSubmit: false,
          },
        },
      ],
      difficulty: 3,
      starter: code`
        export function signupState(form, touched, submitting) {
          // 1. build errors from the rules
          // 2. gate them through touched for visibleErrors
          // 3. compute canSubmit
        }
      `,
      solution: code`
        export function signupState(form, touched, submitting) {
          const errors = {};
          if (form.email.trim() === '') errors.email = 'Required';
          else if (!form.email.includes('@')) errors.email = 'Invalid email';
          if (form.password === '') errors.password = 'Required';
          else if (!(form.password.length >= 8 && /[0-9]/.test(form.password) && /[A-Z]/.test(form.password))) {
            errors.password = 'Password too weak';
          }
          if (form.confirm !== form.password) errors.confirm = 'Passwords do not match';
          const visibleErrors = {};
          for (const key of Object.keys(errors)) {
            if (touched[key]) visibleErrors[key] = errors[key];
          }
          const canSubmit = Object.keys(errors).length === 0 && !submitting;
          return { errors, visibleErrors, canSubmit };
        }
      `,
      hints: [
        'Build the three pieces in order — errors first; the other two derive from it.',
        'Per field: required check first, else-if the format/strength check.',
        'The confirm rule compares the two fields directly; empty-vs-empty is a match, hence no error.',
      ],
      explanation:
        'The entire form brain as one pure, exhaustively-testable function: rules with per-field priority, a cross-field match check, the touched visibility gate, and the submit gate with the in-flight guard. A component using it stores only form, touched, and submitting — three honest pieces of state — and derives every pixel of feedback from this call. That is the controlled-form mental model, complete.',
    }),
  ]
);
