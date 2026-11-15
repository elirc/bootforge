import { lesson, module_, quiz, parsonsEx, fillEx, spotEx, stepsEx, code } from '../_lib.mjs';
import { formStateExtras, submitFlowExtras } from './w16-key-ideas.mjs';
import { ref, S, drill, tested, PARSE_AMOUNT, CENTS_TO_INPUT, IS_ISO_DATE, CATEGORIES_JS, ELEMENTS } from './_kit.mjs';

const M = 'forms';

const VALIDATE_FORM = `${PARSE_AMOUNT}

${IS_ISO_DATE}

${CATEGORIES_JS}

export function validateExpenseForm(values, today) {
  const errors = {};
  const cents = parseAmount(values.amount);
  if (cents === null) errors.amount = 'Enter an amount like 12.50';
  else if (cents <= 0) errors.amount = 'Amount must be more than $0.00';
  else if (cents > 100000000) errors.amount = 'Amount must be at most $1,000,000.00';
  if (!CATEGORIES.includes(values.category)) errors.category = 'Pick a category';
  if (!isIsoDate(values.date)) errors.date = 'Enter a date as YYYY-MM-DD';
  else if (values.date > today) errors.date = 'Date cannot be in the future';
  if (values.note.trim().length > 140) errors.note = 'Keep the note to 140 characters or fewer';
  return errors;
}`;

const V = (amount, category = 'food', date = '2026-10-16', note = '') => ({ amount, category, note, date });

// ---------- Lesson 1: form state ----------

const formState = lesson('form-state', 'The Expense Form: State and Validation', `
## Form values are text

An \`<input>\` holds a string. While someone types an amount they pass through states like \`""\`, \`"1"\`, \`"12."\` and \`"12.5"\`. If the form stored cents, \`"12."\` would have no representation, and the input would fight the user. So the form keeps **raw strings**, and converts to cents only when validating or submitting:

\`\`\`js
const formState = {
  values: { amount: '12.5', category: 'food', note: '', date: '2026-10-16' },
  touched: { amount: true },   // fields the user has left at least once
  submitted: false,            // has the user tried to submit?
};
\`\`\`

Errors are **derived**, like the totals in the previous module: \`validateExpenseForm(values, today)\` computes them from the values every render. Storing errors would mean remembering to recompute them on every change.

### Worked example: validating one form

\`\`\`js
const errors = {};
const cents = parseAmount(values.amount);
if (cents === null) errors.amount = 'Enter an amount like 12.50';
else if (cents <= 0) errors.amount = 'Amount must be more than $0.00';
if (!isIsoDate(values.date)) errors.date = 'Enter a date as YYYY-MM-DD';
else if (values.date > today) errors.date = 'Date cannot be in the future';
\`\`\`

Take \`{ amount: '0', date: '2026-10-20' }\` with \`today = '2026-10-16'\`. \`parseAmount('0')\` is \`0\`, which parses but fails the positive check, so the amount message explains the real problem instead of "invalid number". The date is well formed, so the second check runs: ISO day strings compare correctly as text, and \`'2026-10-20' > '2026-10-16'\`, so it is flagged as a future date. \`today\` is a parameter, not \`new Date()\`, so the function is pure and testable.

### When to show errors

Showing "Enter an amount" before the user has typed anything is hostile. A common rule: show a field's error once it has been **touched** (blurred), or after a **submit attempt** shows them all.

### Editing an existing expense

To edit, convert the stored expense back into form strings: \`1250\` cents becomes \`"12.50"\`, built from integers with \`padStart\`, never from \`(cents / 100).toString()\`, which prints \`12.5\`.

### Common mistakes

- Converting the amount with \`parseFloat(text) * 100\`.
- Storing \`errors\` in state and forgetting to update them.
- Comparing dates with \`new Date()\` inside the validator, which makes tests depend on the clock.
- Validating the trimmed note but submitting the untrimmed one.
`, [
  quiz({
    slug: 'quiz-amount-string',
    prompt: 'Why does the expense form keep `values.amount` as the raw string the user typed, instead of converting it to cents on every keystroke?',
    options: [
      'Intermediate text like "12." has no cents value, so converting on each keystroke would fight the user; convert when validating or submitting',
      'Strings use less memory than numbers',
      'Reducers cannot store numbers',
      'Intl.NumberFormat only accepts strings',
    ],
    answer: 0,
    hints: ['Type "12.50" one character at a time.'],
    explanation: 'An input passes through many partial states that are not valid amounts. Keeping the raw text lets the user type freely; validation and submission are the moments to turn it into cents.',
  }),
  stepsEx({
    slug: 'worked-validate-form',
    title: 'Validate a form',
    prompt: 'Goal: run `validateExpenseForm` on `{ amount: "$1,000,000.01", category: "", note: "", date: "2026-10-16" }` with `today = "2026-10-16"`. Predict each step.',
    steps: [
      { text: 'First, `parseAmount("$1,000,000.01")`. The grouping and the two decimals are valid.',
        question: 'What does it return?', options: ['`100000001`', '`null`', '`1000000.01`'], answer: 0 },
      { text: 'It returns `100000001` cents. That parses, but it is one cent above the 100000000 limit.',
        question: 'Which amount message is recorded?', options: ['`"Amount must be at most $1,000,000.00"`', '`"Enter an amount like 12.50"`', 'No message; it parsed'], answer: 0 },
      { text: 'Next, `category` is `""`, which is not in the list, so `"Pick a category"` is recorded. The date is valid and not after `today`.',
        question: 'Is `"2026-10-16" > "2026-10-16"`?', options: ['No, they are equal, so today is allowed', 'Yes, so it is a future date', 'It throws because strings cannot be compared'], answer: 0 },
      { text: 'The final errors are `{ amount: "Amount must be at most $1,000,000.00", category: "Pick a category" }`. Each message says what to do, and the most specific check for each field wins.' },
    ],
    hints: ['Parsing and range checks are separate steps.'],
    explanation: 'Each field runs its checks from "can I read it" to "is it in range", stopping at the first failure. That ordering gives the user the most useful message for what they actually typed.',
    skills: ['forms', 'crud-validation'],
  }),
  drill({
    slug: 'cents-to-input',
    title: 'Cents back to input text',
    prompt: 'Export `centsToInput(cents)` that turns integer cents into the text an edit form shows: `1250` → `"12.50"`, `5` → `"0.05"`, `-350` → `"-3.50"`. No thousands separators, always two decimals, and no floats.',
    fn: 'centsToInput',
    starter: S('centsToInput(cents)'),
    solution: CENTS_TO_INPUT,
    cases: [
      [[1250], '12.50'],
      [[5], '0.05'],
      [[-350], '-3.50'],
      [[0], '0.00'],
      [[123456789], '1234567.89'],
    ],
    hints: ['Work on the absolute value and add the sign at the end.', '`padStart(2, "0")` for the cents.'],
    explanation: 'Integer division and remainder split cents into dollars and cents exactly. The form shows plain digits without separators so `parseAmount` can read the text back unchanged.',
  }),
  drill({
    slug: 'validate-expense-form',
    title: 'Validate the expense form',
    prompt: `Export \`validateExpenseForm(values, today)\`. \`values\` is \`{ amount, category, note, date }\` (all strings) and \`today\` is \`YYYY-MM-DD\`. Include your \`parseAmount\` and an \`isIsoDate\` helper. Return an errors object (empty when valid):

- \`amount\`: unparseable → \`'Enter an amount like 12.50'\`; \`<= 0\` → \`'Amount must be more than $0.00'\`; above 100000000 cents → \`'Amount must be at most $1,000,000.00'\`.
- \`category\`: not one of the five → \`'Pick a category'\`.
- \`date\`: not a real \`YYYY-MM-DD\` day → \`'Enter a date as YYYY-MM-DD'\`; after \`today\` → \`'Date cannot be in the future'\`.
- \`note\`: more than 140 characters after trimming → \`'Keep the note to 140 characters or fewer'\`.`,
    fn: 'validateExpenseForm',
    starter: S('validateExpenseForm(values, today)'),
    solution: VALIDATE_FORM,
    cases: [
      [[V('12.50'), '2026-10-16'], {}],
      [[V('abc', 'food', '2026-10-20'), '2026-10-16'], { amount: 'Enter an amount like 12.50', date: 'Date cannot be in the future' }],
      [[V('0', '', '2026-02-30'), '2026-10-16'], { amount: 'Amount must be more than $0.00', category: 'Pick a category', date: 'Enter a date as YYYY-MM-DD' }],
      [[V('$1,000,000.01'), '2026-10-16'], { amount: 'Amount must be at most $1,000,000.00' }],
      [[V('5', 'fun', '2026-10-01', '  ' + 'x'.repeat(140) + '  '), '2026-10-16'], {}],
      [[V('5', 'fun', '2026-10-01', 'x'.repeat(141)), '2026-10-16'], { note: 'Keep the note to 140 characters or fewer' }],
    ],
    hints: ['Parse once, then run the range checks on the cents.', 'ISO day strings compare correctly with `>`.', 'Pass `today` in; never read the clock.'],
    explanation: 'Errors are a pure function of the values and today\'s date, so the form can recompute them on every render and tests need no fake clock. Each field reports the most specific problem first.',
    skills: ['forms', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-form-reducer',
    title: 'Change and blur',
    prompt: 'Arrange a form reducer that updates a value on `change` and marks a field touched on `blur`.',
    lines: [
      'function formReducer(state, action) {',
      "  if (action.type === 'change') {",
      '    return { ...state, values: { ...state.values, [action.field]: action.value } };',
      '  }',
      "  if (action.type === 'blur') {",
      '    return { ...state, touched: { ...state.touched, [action.field]: true } };',
      '  }',
      '  return state;',
      '}',
    ],
    distractors: ['    state.values[action.field] = action.value;'],
    hints: ['Each branch returns a new state with one nested object replaced.'],
    explanation: 'Both branches copy the outer state and replace one nested object, keeping the rest. The fallthrough returns the same state for actions this reducer does not handle. The distractor mutates the values object in place.',
    skills: ['reducers', 'forms'],
  }),
  tested({
    slug: 'form-reducer',
    title: 'The form reducer',
    fn: 'formReducer',
    prompt: 'Export `formReducer(state, action)` over `{ values, touched, submitted }`. Actions: `change` `{ field, value }` sets one value (only for fields already in `values`; an unknown field returns the same state); `blur` `{ field }` sets `touched[field] = true`; `submitAttempted` sets `submitted: true`; `reset` `{ values }` returns `{ values, touched: {}, submitted: false }`. Unknown actions return the same state. Never mutate.',
    starter: S('formReducer(state, action)'),
    solution: `export function formReducer(state, action) {
  switch (action.type) {
    case 'change':
      if (!Object.hasOwn(state.values, action.field)) return state;
      return { ...state, values: { ...state.values, [action.field]: action.value } };
    case 'blur':
      return { ...state, touched: { ...state.touched, [action.field]: true } };
    case 'submitAttempted':
      return { ...state, submitted: true };
    case 'reset':
      return { values: action.values, touched: {}, submitted: false };
    default:
      return state;
  }
}`,
    pre: `const freeze = (o) => { Object.freeze(o); Object.values(o).forEach((v) => v && typeof v === 'object' && freeze(v)); return o; }; const s0 = () => freeze({ values: ${JSON.stringify(V('', 'food'))}, touched: {}, submitted: false });`,
    tests: [
      ['change updates one value', `const s = mod.formReducer(s0(), { type: 'change', field: 'amount', value: '12.5' }); assert.equal(s.values.amount, '12.5'); assert.equal(s.values.category, 'food'); assert.deepStrictEqual(s.touched, {});`],
      ['unknown field is ignored', `const s = s0(); assert.strictEqual(mod.formReducer(s, { type: 'change', field: 'userId', value: '7' }), s);`],
      ['blur and submit attempt', `let s = mod.formReducer(s0(), { type: 'blur', field: 'amount' }); s = mod.formReducer(freeze(s), { type: 'submitAttempted' }); assert.deepStrictEqual(s.touched, { amount: true }); assert.equal(s.submitted, true);`],
      ['reset', `let s = mod.formReducer(s0(), { type: 'blur', field: 'note' }); s = mod.formReducer(freeze(s), { type: 'reset', values: ${JSON.stringify(V('9.99', 'fun'))} }); assert.deepStrictEqual(s, { values: ${JSON.stringify(V('9.99', 'fun'))}, touched: {}, submitted: false });`],
      ['unknown action', `const s = s0(); assert.strictEqual(mod.formReducer(s, { type: 'focus' }), s);`],
    ],
    hints: ['`Object.hasOwn(state.values, field)` tells you whether the field exists.', 'The tests freeze the state, so mutation throws.'],
    explanation: 'The reducer only records what the user did: typed, left a field, tried to submit, or reset. Errors are not here because they are derived from `values`. Ignoring unknown fields keeps stray input names from adding keys to the request.',
    skills: ['reducers', 'forms'],
  }),
  spotEx({
    slug: 'spot-parsefloat-amount',
    title: 'One cent short',
    prompt: 'A user types `19.99` and the saved expense is `1998` cents. Click the line that loses the cent.',
    code: code`
      function toCreateRequest(values) {
        const amountCents = Math.floor(parseFloat(values.amount) * 100);
        return {
          amountCents,
          category: values.category,
          note: values.note.trim(),
          spentOn: values.date,
        };
      }`,
    bugLines: [2],
    hints: ['What is `19.99 * 100` in floating point?'],
    explanation: '`19.99 * 100` is `1998.9999999999998`, and `Math.floor` drops it to 1998. Parse the text directly into cents with `parseAmount`, which never creates a float.',
    skills: ['debugging'],
  }),
  fillEx({
    slug: 'fill-visible-errors',
    title: 'Show only relevant errors',
    prompt: 'Complete `visibleErrors` so a field\'s error shows once it is touched, or for every field after a submit attempt.',
    template: "const out = {};\nfor (const field of Object.___(errors)) {\n  if (submitted ___ touched[field]) out[field] = errors[field];\n}\nreturn out;",
    blanks: [['keys'], ['||']],
    hints: ['Either condition is enough to show the message.'],
    explanation: '`Object.keys(errors)` lists the fields that have a problem. `||` shows the message when either condition holds, so a submit attempt reveals every error, including fields the user never visited.',
    skills: ['forms'],
  }),
  drill({
    slug: 'visible-errors',
    title: 'Visible errors',
    prompt: 'Export `visibleErrors(errors, touched, submitted)` returning a new object with only the errors for touched fields, or all errors when `submitted` is true.',
    fn: 'visibleErrors',
    starter: S('visibleErrors(errors, touched, submitted)'),
    solution: `export function visibleErrors(errors, touched, submitted) {
  const out = {};
  for (const field of Object.keys(errors)) {
    if (submitted || touched[field]) out[field] = errors[field];
  }
  return out;
}`,
    cases: [
      [[{ amount: 'Enter an amount like 12.50', category: 'Pick a category' }, {}, false], {}],
      [[{ amount: 'Enter an amount like 12.50', category: 'Pick a category' }, { amount: true }, false], { amount: 'Enter an amount like 12.50' }],
      [[{ amount: 'Enter an amount like 12.50', category: 'Pick a category' }, {}, true], { amount: 'Enter an amount like 12.50', category: 'Pick a category' }],
      [[{}, { amount: true }, true], {}],
    ],
    hints: ['Loop over the error fields, not the touched ones.', "For each field in `errors`, copy it when `submitted` is true or `touched[field]` is true."],
    explanation: 'Validity and visibility are separate concerns: the form is invalid as soon as an error exists, but the message appears only when it will not feel premature. The submit button can still check the full errors object.',
    skills: ['forms'],
  }),
  drill({
    slug: 'form-from-expense',
    title: 'Load an expense into the form',
    prompt: 'Export `formFromExpense(expense)` (include `centsToInput`) that turns an `ExpenseDto` into form values `{ amount, category, note, date }`.',
    fn: 'formFromExpense',
    starter: S('formFromExpense(expense)'),
    solution: `${CENTS_TO_INPUT}

export function formFromExpense(expense) {
  return { amount: centsToInput(expense.amountCents), category: expense.category, note: expense.note, date: expense.spentOn };
}`,
    cases: [
      [[{ id: 'e1', amountCents: 1250, currency: 'USD', category: 'food', note: 'Lunch', spentOn: '2026-10-16', version: 3 }], { amount: '12.50', category: 'food', note: 'Lunch', date: '2026-10-16' }],
      [[{ id: 'e2', amountCents: 90000, currency: 'USD', category: 'housing', note: '', spentOn: '2026-10-01', version: 1 }], { amount: '900.00', category: 'housing', note: '', date: '2026-10-01' }],
      [[{"id":"e9","amountCents":5,"currency":"USD","category":"other","note":"","spentOn":"2026-01-31","version":1}], {"amount":"0.05","category":"other","note":"","date":"2026-01-31"}],
    ],
    hints: ['Rename `spentOn` to `date` and format the cents as input text.', "`centsToInput(1250)` is `'12.50'`: whole dollars, a dot, and the cents padded to two digits. Copy `category` and `note` as they are."],
    explanation: 'The edit form starts from the same string shape as the create form, so one validator and one reducer serve both. Ids and versions stay outside the form values; the submit step adds them back.',
  }),
  ...formStateExtras,
  drill({
    slug: 'form-to-request',
    title: 'Challenge: form values to a request',
    difficulty: 3,
    prompt: `Export \`toRequest(values, today, original)\` (include \`validateExpenseForm\` and its helpers). \`original\` is \`null\` when creating, or the \`ExpenseDto\` being edited.

- If \`validateExpenseForm(values, today)\` has errors, return \`{ ok: false, errors }\`.
- Creating: return \`{ ok: true, request: { amountCents, category, note, spentOn } }\` with the note trimmed.
- Editing: compare each field with \`original\` (\`amountCents\`, \`category\`, trimmed \`note\`, \`spentOn\`). Return \`{ ok: true, request: { version: original.version, ...onlyTheChangedFields } }\`, or \`{ ok: true, request: null }\` when nothing changed.`,
    fn: 'toRequest',
    starter: S('toRequest(values, today, original)'),
    solution: `${VALIDATE_FORM}

export function toRequest(values, today, original) {
  const errors = validateExpenseForm(values, today);
  if (Object.keys(errors).length) return { ok: false, errors };
  const next = { amountCents: parseAmount(values.amount), category: values.category, note: values.note.trim(), spentOn: values.date };
  if (original === null) return { ok: true, request: next };
  const changed = {};
  for (const key of ['amountCents', 'category', 'note', 'spentOn']) {
    if (next[key] !== original[key]) changed[key] = next[key];
  }
  if (Object.keys(changed).length === 0) return { ok: true, request: null };
  return { ok: true, request: { version: original.version, ...changed } };
}`,
    cases: [
      [[V('12.5', 'food', '2026-10-16', ' Lunch '), '2026-10-16', null], { ok: true, request: { amountCents: 1250, category: 'food', note: 'Lunch', spentOn: '2026-10-16' } }],
      [[V('x', 'food'), '2026-10-16', null], { ok: false, errors: { amount: 'Enter an amount like 12.50' } }],
      [[V('12.50', 'food', '2026-10-16', 'Lunch '), '2026-10-16', { id: 'e1', amountCents: 1250, currency: 'USD', category: 'food', note: 'Lunch', spentOn: '2026-10-16', version: 4 }], { ok: true, request: null }],
      [[V('13', 'fun', '2026-10-16', 'Lunch'), '2026-10-16', { id: 'e1', amountCents: 1250, currency: 'USD', category: 'food', note: 'Lunch', spentOn: '2026-10-16', version: 4 }], { ok: true, request: { version: 4, amountCents: 1300, category: 'fun' } }],
      [[V('12.50', 'food', '2026-10-15', ''), '2026-10-16', { id: 'e1', amountCents: 1250, currency: 'USD', category: 'food', note: 'Lunch', spentOn: '2026-10-16', version: 2 }], { ok: true, request: { version: 2, note: '', spentOn: '2026-10-15' } }],
      [[V('12.50', 'food', '2026-10-17'), '2026-10-16', { id: 'e1', amountCents: 1250, currency: 'USD', category: 'food', note: '', spentOn: '2026-10-16', version: 2 }], { ok: false, errors: { date: 'Date cannot be in the future' } }],
    ],
    hints: ['Validate first; only valid values become a request.', 'Build the full request, then compare it field by field with the original.', 'Compare cents, not the amount text, so "12.5" and "12.50" are the same.'],
    explanation: 'Converting to the contract types happens once, at the edge of the form. Comparing the converted values rather than the raw strings means retyping "12.50" as "12.5" is not a change, and a minimal PATCH avoids overwriting fields another device may have edited.',
    skills: ['forms', 'crud-validation'],
  }),
  drill({
    slug: 'dirty-fields',
    title: 'Which fields are dirty?',
    prompt: 'Export `dirtyFields(values, initial)` (include `parseAmount`). Both are form value objects `{ amount, category, note, date }`. Return the names of changed fields in the order `amount`, `category`, `note`, `date`. Amounts compare by cents when both parse (so `"12.5"` equals `"12.50"`), otherwise by trimmed text. Notes compare trimmed. Other fields compare exactly.',
    fn: 'dirtyFields',
    starter: S('dirtyFields(values, initial)'),
    solution: `${PARSE_AMOUNT}

export function dirtyFields(values, initial) {
  const out = [];
  const a = parseAmount(values.amount);
  const b = parseAmount(initial.amount);
  const amountSame = a !== null && b !== null ? a === b : values.amount.trim() === initial.amount.trim();
  if (!amountSame) out.push('amount');
  if (values.category !== initial.category) out.push('category');
  if (values.note.trim() !== initial.note.trim()) out.push('note');
  if (values.date !== initial.date) out.push('date');
  return out;
}`,
    cases: [
      [[V('12.5'), V('12.50')], []],
      [[V('12.51'), V('12.50')], ['amount']],
      [[V('abc'), V('abc ')], []],
      [[V('12', 'fun', '2026-10-15', 'Taxi '), V('12', 'food', '2026-10-16', 'Taxi')], ['category', 'date']],
      [[V('', 'food', '2026-10-16', 'new'), V('1', 'food', '2026-10-16', '')], ['amount', 'note']],
    ],
    hints: ['Parse both amounts and compare cents when you can.', "Compare `category` and `date` exactly and `note` after trimming; for `amount`, compare cents when both `parseAmount` calls succeed, else compare the trimmed text."],
    explanation: 'Dirty tracking drives the "unsaved changes" warning and the Save button. Comparing meaning instead of raw text avoids false alarms when someone retypes the same amount in a different form.',
    skills: ['forms'],
    reviewOf: ref(M, 'form-state', 'form-to-request'),
  }),
]);

// ---------- Lesson 2: submitting ----------

const SUBMIT_REDUCER = `export function submitReducer(state, action) {
  switch (action.type) {
    case 'submit':
      if (state.status === 'submitting') return state;
      return {
        ...state,
        status: 'submitting',
        attempt: state.attempt + 1,
        key: state.status === 'failed' && state.key ? state.key : action.key,
        error: null,
      };
    case 'succeeded':
      if (state.status !== 'submitting') return state;
      return { ...state, status: 'succeeded', saved: action.expense };
    case 'failed':
      if (state.status !== 'submitting') return state;
      return { ...state, status: 'failed', error: action.error };
    case 'edited':
      if (state.status === 'submitting') return state;
      return { ...state, status: 'idle', key: null, error: null };
    default:
      return state;
  }
}`;

const MAP_SERVER_ERRORS = `const FIELD_MAP = { amountCents: 'amount', category: 'category', note: 'note', spentOn: 'date' };

export function mapServerErrors(error) {
  if (error.code !== 'validation' || !error.fields) return { _form: error.message };
  const out = {};
  const extra = [];
  for (const [field, message] of Object.entries(error.fields)) {
    if (Object.hasOwn(FIELD_MAP, field)) out[FIELD_MAP[field]] = message;
    else extra.push(message);
  }
  if (extra.length) out._form = extra.join('; ');
  return out;
}`;

const submitFlow = lesson('submit-flow', 'Submitting: States, Server Errors and Retries', `
## A submission is a small state machine

Clicking Save starts a request that can succeed, fail, or hang. The form tracks it explicitly:

| status | meaning | button |
|---|---|---|
| \`idle\` | nothing in flight | Save |
| \`submitting\` | request in flight | disabled, "Saving…" |
| \`succeeded\` | saved | (form closes) |
| \`failed\` | the last attempt failed | Retry |

While \`submitting\`, a second click does nothing. That alone prevents most double submits from impatient users.

### The network can lie: idempotency keys

A request can reach the server, create the expense, and then lose the response on the way back. The client sees a timeout and retries, and without protection the server creates the expense twice. The fix is an **idempotency key**: a unique id the client generates once per *intended* submission and sends with every attempt. The server remembers the response for each key and replays it for repeats.

The rule for the client is exact: **a retry of the same values reuses the key; any edit to the values starts a new submission with a new key.**

### Worked example: a guarded submit

\`\`\`js
async function submit(state, dispatch, api) {
  if (state.status === 'submitting') return;
  dispatch({ type: 'submit', key: newKey() });
  const res = await api.createExpense(state.request, state.key);
  if (res.ok) dispatch({ type: 'succeeded', expense: res.data });
  else dispatch({ type: 'failed', error: res.error });
}
\`\`\`

Line 2 refuses to start a second request. Line 3 moves to \`submitting\`; the reducer keeps the old key if the previous attempt failed, and uses the fresh one otherwise. Line 4 awaits the fake API. Lines 5 and 6 record the outcome. Every state change goes through the reducer, so the button, the spinner and the error banner all read from one place.

### Mapping server errors back to fields

The server speaks the contract: \`fields: { amountCents: '...', spentOn: '...' }\`. The form's fields are \`amount\` and \`date\`. A small map translates them so the message lands under the right input; anything unmapped goes to a form-level banner.

### Common mistakes

- Generating a new idempotency key inside the retry, which defeats its purpose.
- Reusing the old key after the user changed the amount; the server would replay the old response.
- Showing a validation error from the server as a generic "Something went wrong".
- Disabling the button but not guarding the submit function, so a keyboard Enter still submits twice.
`, [
  quiz({
    slug: 'quiz-retry-key',
    prompt: 'A save request times out. The user clicks Retry without changing anything. What idempotency key should the retry send?',
    options: [
      'The same key as the first attempt, so the server can recognize a repeat and replay its stored response',
      'A new key, because the first request failed',
      'No key, because retries are always safe',
      'The expense id, because it is unique',
    ],
    answer: 0,
    hints: ['The first request may have succeeded on the server.'],
    explanation: 'A timeout does not mean the server did nothing. Reusing the key lets the server answer "already done, here is the expense" instead of creating a duplicate. A new key is only right when the user changes the values.',
    skills: ['idempotency'],
  }),
  stepsEx({
    slug: 'worked-submit-lifecycle',
    title: 'Follow a failed save and a retry',
    prompt: 'Goal: trace the submission reducer through a timeout and a retry. Predict each step.',
    steps: [
      { text: 'Start: `{ status: "idle", attempt: 0, key: null }`. The user clicks Save; the click handler dispatches `{ type: "submit", key: "k1" }`.',
        question: 'What is the new state?', options: ['`{ status: "submitting", attempt: 1, key: "k1" }`', '`{ status: "submitting", attempt: 0, key: null }`', '`{ status: "succeeded", attempt: 1, key: "k1" }`'], answer: 0 },
      { text: 'Now `submitting` with key `k1`. The user clicks again while waiting; `submit` arrives with key `"k2"`.',
        question: 'What happens?', options: ['Nothing; the same state is returned', 'The key becomes k2', 'attempt becomes 2'], answer: 0 },
      { text: 'The duplicate click is ignored. The request times out and `{ type: "failed", error: { code: "network" } }` moves to `failed`. The user clicks Retry, which dispatches `submit` with a fresh key `"k3"`.',
        question: 'Which key does the retry use?', options: ['`"k1"`', '`"k3"`', '`null`'], answer: 0 },
      { text: 'Because the last status was `failed`, the reducer keeps `k1`. If the first request did reach the server, the server replays the stored response and no duplicate is created. Had the user edited a value first, an `edited` action would have cleared the key, and the next submit would use a new one.' },
    ],
    hints: ['A retry is the same intended submission.'],
    explanation: 'The reducer encodes both rules: ignore submits while one is in flight, and keep the key across a retry of unchanged values. That covers double clicks and lost responses.',
    skills: ['idempotency', 'reducers'],
  }),
  tested({
    slug: 'submit-reducer',
    title: 'The submission reducer',
    fn: 'submitReducer',
    prompt: `Export \`submitReducer(state, action)\` over \`{ status, attempt, key, error }\` (status \`idle\`, \`submitting\`, \`succeeded\` or \`failed\`).

- \`submit\` \`{ key }\`: ignored (same state) while \`submitting\`. Otherwise \`status: 'submitting'\`, \`attempt + 1\`, \`error: null\`, and \`key\`: keep the existing key if the status was \`failed\` and a key exists, else use \`action.key\`.
- \`succeeded\` \`{ expense }\`: only from \`submitting\`; sets \`status: 'succeeded'\` and \`saved: expense\`.
- \`failed\` \`{ error }\`: only from \`submitting\`; sets \`status: 'failed'\` and \`error\`.
- \`edited\`: ignored while \`submitting\`; otherwise \`status: 'idle'\`, \`key: null\`, \`error: null\`.
- Anything else, or an action not allowed in the current status, returns the same state.`,
    starter: S('submitReducer(state, action)'),
    solution: SUBMIT_REDUCER,
    pre: "const R = mod.submitReducer; const idle = () => Object.freeze({ status: 'idle', attempt: 0, key: null, error: null });",
    tests: [
      ['first submit uses the new key', `const s = R(idle(), { type: 'submit', key: 'k1' }); assert.deepStrictEqual(s, { status: 'submitting', attempt: 1, key: 'k1', error: null });`],
      ['double submit is ignored', `const s = Object.freeze(R(idle(), { type: 'submit', key: 'k1' })); assert.strictEqual(R(s, { type: 'submit', key: 'k2' }), s);`],
      ['retry after failure keeps the key', `let s = R(idle(), { type: 'submit', key: 'k1' }); s = R(s, { type: 'failed', error: { code: 'network', message: 'timeout' } }); assert.equal(s.status, 'failed'); s = R(s, { type: 'submit', key: 'k3' }); assert.equal(s.key, 'k1'); assert.equal(s.attempt, 2); assert.equal(s.error, null);`],
      ['editing after failure starts a new submission', `let s = R(idle(), { type: 'submit', key: 'k1' }); s = R(s, { type: 'failed', error: { code: 'network', message: 'x' } }); s = R(s, { type: 'edited' }); assert.equal(s.status, 'idle'); assert.equal(s.key, null); s = R(s, { type: 'submit', key: 'k9' }); assert.equal(s.key, 'k9');`],
      ['success is recorded only while submitting', `const i = idle(); assert.strictEqual(R(i, { type: 'succeeded', expense: {} }), i); assert.strictEqual(R(i, { type: 'failed', error: {} }), i); let s = R(i, { type: 'submit', key: 'k1' }); s = R(s, { type: 'succeeded', expense: { id: 'e1' } }); assert.equal(s.status, 'succeeded'); assert.deepStrictEqual(s.saved, { id: 'e1' });`],
      ['edits while submitting are ignored', `const s = Object.freeze(R(idle(), { type: 'submit', key: 'k1' })); assert.strictEqual(R(s, { type: 'edited' }), s); assert.strictEqual(R(s, { type: 'other' }), s);`],
    ],
    hints: ['Guard each action by the current status first.', 'The key decision looks at the status **before** the transition.'],
    explanation: 'Making the submission a reducer turns the double-submit and retry rules into a few testable lines. The key is preserved exactly when the user is retrying the same intended save, which is what lets the server deduplicate.',
    skills: ['reducers', 'idempotency'],
  }),
  drill({
    slug: 'map-server-errors',
    title: 'Map server errors onto the form',
    prompt: 'Export `mapServerErrors(error)` where `error` is the `ApiError` from a failed response. For `code: "validation"` with `fields`, map `amountCents` → `amount`, `spentOn` → `date`, `category` → `category`, `note` → `note`; join the messages of any other fields with `"; "` under `_form`. For any other error (or no `fields`), return `{ _form: error.message }`.',
    fn: 'mapServerErrors',
    starter: S('mapServerErrors(error)'),
    solution: MAP_SERVER_ERRORS,
    cases: [
      [[{ code: 'validation', message: 'invalid expense', fields: { amountCents: 'too large', spentOn: 'bad date' } }], { amount: 'too large', date: 'bad date' }],
      [[{ code: 'validation', message: 'invalid patch', fields: { category: 'unknown category', id: 'unknown field', _body: 'nothing to update' } }], { category: 'unknown category', _form: 'unknown field; nothing to update' }],
      [[{ code: 'conflict', message: 'This expense changed on another device' }], { _form: 'This expense changed on another device' }],
      [[{ code: 'validation', message: 'body must be a JSON object' }], { _form: 'body must be a JSON object' }],
      [[{ code: 'validation', message: 'x', fields: { constructor: 'odd' } }], { _form: 'odd' }],
    ],
    hints: ['Use `Object.hasOwn` on the map so `"constructor"` is not treated as a known field.', "Check `error.code === 'validation' && error.fields` first; collect the unknown fields' messages in an array and join them only if there are any."],
    explanation: 'The API speaks in contract field names and the form in input names; one table bridges them. Unknown fields still reach the user through the banner instead of disappearing, and non-validation errors become a form-level message.',
    skills: ['error-contracts', 'forms'],
  }),
  parsonsEx({
    slug: 'parsons-guarded-submit',
    title: 'A guarded submit',
    prompt: 'Arrange the submit handler so a second click is ignored and every outcome goes through the reducer.',
    lines: [
      'async function submit(state, dispatch, api) {',
      "  if (state.status === 'submitting') return;",
      "  dispatch({ type: 'submit', key: newKey() });",
      '  const res = await api.createExpense(state.request, state.key);',
      "  if (res.ok) dispatch({ type: 'succeeded', expense: res.data });",
      "  else dispatch({ type: 'failed', error: res.error });",
      '}',
    ],
    distractors: ['  const res = api.createExpense(state.request, state.key);'],
    hints: ['The guard comes before anything changes.', 'An `else` follows its `if`.'],
    explanation: 'Guard, mark as submitting, await, then record the outcome. The distractor forgets `await`, so `res` is a promise whose `ok` is `undefined`, and every save would be reported as failed.',
    skills: ['async-control-flow'],
  }),
  drill({
    slug: 'submit-button',
    title: 'SubmitButton',
    prompt: `Export \`SubmitButton(state)\`. ${ELEMENTS} Return \`{ type: "button", props: { type: "submit", disabled, "aria-busy" }, children: [label] }\`. While \`submitting\`: \`disabled: true\`, \`"aria-busy": "true"\`, label \`"Saving…"\`. When \`failed\`: label \`"Retry"\`. Otherwise label \`"Save"\`. Outside \`submitting\`, \`disabled\` is \`false\` and \`"aria-busy"\` is \`"false"\`.`,
    fn: 'SubmitButton',
    starter: S('SubmitButton(state)'),
    solution: `export function SubmitButton(state) {
  const busy = state.status === 'submitting';
  const label = busy ? 'Saving…' : state.status === 'failed' ? 'Retry' : 'Save';
  return { type: 'button', props: { type: 'submit', disabled: busy, 'aria-busy': String(busy) }, children: [label] };
}`,
    cases: [
      [[{ status: 'idle' }], { type: 'button', props: { type: 'submit', disabled: false, 'aria-busy': 'false' }, children: ['Save'] }],
      [[{ status: 'submitting' }], { type: 'button', props: { type: 'submit', disabled: true, 'aria-busy': 'true' }, children: ['Saving…'] }],
      [[{ status: 'failed' }], { type: 'button', props: { type: 'submit', disabled: false, 'aria-busy': 'false' }, children: ['Retry'] }],
      [[{ status: 'succeeded' }], { type: 'button', props: { type: 'submit', disabled: false, 'aria-busy': 'false' }, children: ['Save'] }],
    ],
    hints: ['Derive everything from `state.status`.', "`disabled` and `aria-busy` are both true only while submitting; pick the label from the status."],
    explanation: 'The button is a pure view of the submission state. `aria-busy` tells assistive technology that work is in progress, and the Retry label tells the user that pressing again repeats the same save.',
  }),
  spotEx({
    slug: 'spot-new-key-on-retry',
    title: 'The duplicate expense',
    prompt: 'A save times out after the server already stored the expense. The automatic retry succeeds, and the list now shows the lunch twice. Click the line that causes the duplicate.',
    code: code`
      async function saveWithRetry(api, request) {
        let res;
        for (let attempt = 1; attempt <= 3; attempt++) {
          const key = crypto.randomUUID();
          res = await api.createExpense(request, key);
          if (res.ok || res.error.code !== 'network') break;
        }
        return res;
      }`,
    bugLines: [4],
    hints: ['How does the server know the second attempt is a repeat?'],
    explanation: 'Line 4 creates a fresh key on every attempt, so the server sees each retry as a brand-new submission. Generate the key once, before the loop, and send it with every attempt.',
    skills: ['debugging', 'idempotency'],
  }),
  fillEx({
    slug: 'fill-key-rule',
    title: 'The key rule',
    mode: 'text',
    prompt: 'Complete the rule for idempotency keys in the expense form.',
    template: 'A retry of the same values must send the ___ idempotency key. When the user edits any value, the next submit uses a ___ key.',
    blanks: [['same', 'original', 'existing', 'old'], ['new', 'fresh', 'different']],
    hints: ['Think about what the server should do in each case.'],
    explanation: 'The key identifies one intended submission. Repeats of that intention must share it so the server can replay the stored result; a changed form is a new intention and must not replay the old response.',
    skills: ['idempotency'],
  }),
  tested({
    slug: 'create-handler',
    title: 'An idempotent create handler',
    fn: 'createExpense',
    prompt: `Export \`createExpense(store, request, key)\` for the server. \`store\` is \`{ expenses: [], responses: {}, nextId: 1 }\` and \`request\` is an already-parsed \`CreateExpenseRequest\`.

- If \`key\` was seen before with the same request (compare \`JSON.stringify([amountCents, category, note, spentOn])\`), return the stored response object again without creating anything.
- If \`key\` was seen with a different request, return \`{ status: 422, body: { ok: false, error: { code: 'validation', message: 'idempotency key reused with a different body' } } }\`.
- Otherwise create \`{ id: 'e' + nextId, ...request, currency: 'USD', version: 1 }\`, push it, increment \`nextId\`, store and return \`{ status: 201, body: { ok: true, data: expense } }\`.`,
    starter: S('createExpense(store, request, key)'),
    solution: `export function createExpense(store, request, key) {
  const fingerprint = JSON.stringify([request.amountCents, request.category, request.note, request.spentOn]);
  const seen = store.responses[key];
  if (seen) {
    if (seen.fingerprint === fingerprint) return seen.response;
    return { status: 422, body: { ok: false, error: { code: 'validation', message: 'idempotency key reused with a different body' } } };
  }
  const expense = { id: 'e' + store.nextId, ...request, currency: 'USD', version: 1 };
  store.nextId += 1;
  store.expenses.push(expense);
  const response = { status: 201, body: { ok: true, data: expense } };
  store.responses[key] = { fingerprint, response };
  return response;
}`,
    pre: "const store = { expenses: [], responses: {}, nextId: 1 }; const lunch = { amountCents: 1250, category: 'food', note: 'Lunch', spentOn: '2026-10-16' };",
    tests: [
      ['creates with 201', `const r = mod.createExpense(store, lunch, 'k1'); assert.equal(r.status, 201); assert.deepStrictEqual(r.body, { ok: true, data: { id: 'e1', ...lunch, currency: 'USD', version: 1 } }); assert.equal(store.expenses.length, 1);`],
      ['a repeat replays without creating', `const a = mod.createExpense(store, lunch, 'k1'); const b = mod.createExpense(store, { ...lunch }, 'k1'); assert.deepStrictEqual(b, a); assert.equal(store.expenses.length, 1);`],
      ['a different body with the same key is rejected', `mod.createExpense(store, lunch, 'k1'); const r = mod.createExpense(store, { ...lunch, amountCents: 1300 }, 'k1'); assert.equal(r.status, 422); assert.equal(r.body.error.message, 'idempotency key reused with a different body'); assert.equal(store.expenses.length, 1);`],
      ['different keys create separate expenses', `mod.createExpense(store, lunch, 'k1'); const r = mod.createExpense(store, lunch, 'k2'); assert.equal(r.body.data.id, 'e2'); assert.equal(store.expenses.length, 2);`],
    ],
    hints: ['Store both a fingerprint and the response under the key.', 'Check the key before creating anything.'],
    explanation: 'The server side of idempotency is a lookup before the write. Storing the fingerprint catches a client bug where an old key is reused with new values, which would otherwise silently return the wrong expense.',
    skills: ['idempotency'],
  }),
  tested({
    slug: 'submit-once',
    title: 'Share an in-flight request',
    fn: 'makeSubmitter',
    prompt: 'Export `makeSubmitter(api)` where `api(request)` returns a promise. Return `submit(request)`. While a submission is in flight, every call returns the **same** promise without calling `api` again. Once it settles (resolves or rejects), the next call starts a new request.',
    starter: S('makeSubmitter(api)'),
    solution: `export function makeSubmitter(api) {
  let inFlight = null;
  return function submit(request) {
    if (inFlight) return inFlight;
    inFlight = Promise.resolve()
      .then(() => api(request))
      .finally(() => { inFlight = null; });
    return inFlight;
  };
}`,
    pre: 'let calls = 0; const api = async (req) => { calls++; await new Promise((r) => setTimeout(r, 5)); if (req.fail) throw new Error("boom"); return { id: "e" + calls }; };',
    tests: [
      ['double click shares one request', `const submit = mod.makeSubmitter(api); const a = submit({}); const b = submit({}); assert.strictEqual(a, b); assert.deepStrictEqual(await a, { id: 'e1' }); assert.equal(calls, 1);`],
      ['after settling, a new request starts', `const submit = mod.makeSubmitter(api); await submit({}); const r = await submit({}); assert.deepStrictEqual(r, { id: 'e2' }); assert.equal(calls, 2);`],
      ['a rejection also frees the submitter', `const submit = mod.makeSubmitter(api); await assert.rejects(submit({ fail: true }), /boom/); assert.deepStrictEqual(await submit({}), { id: 'e2' });`],
    ],
    hints: ['Keep the in-flight promise in a closure variable.', 'Clear it in `finally` so both outcomes reset it.'],
    explanation: 'The closure remembers the pending promise, so double clicks share one request and one result. `finally` resets the guard whether the request succeeded or failed, so a failed save can be retried.',
    skills: ['async-control-flow', 'closures'],
  }),
  ...submitFlowExtras,
  tested({
    slug: 'save-flow',
    title: 'Challenge: the whole save flow',
    difficulty: 3,
    fn: 'saveExpense',
    prompt: `Export \`async saveExpense(values, ctx)\` (include \`parseAmount\`, an \`isIsoDate\` helper and \`mapServerErrors\`). \`ctx\` is \`{ api, newKey }\`; \`api.create(request, key)\` resolves to a contract \`Result\`, or \`{ ok: false, error: { code: 'network', message } }\` when the fake network drops it.

1. Validate locally: \`amount\` must parse to positive cents (\`'Enter an amount like 12.50'\`), \`category\` must be one of the five (\`'Pick a category'\`), \`date\` must be a real \`YYYY-MM-DD\` day (\`'Enter a date as YYYY-MM-DD'\`). If anything fails, return \`{ status: 'invalid', errors }\` without calling the API.
2. Call \`ctx.newKey()\` exactly once and build \`{ amountCents, category, note: note.trim(), spentOn: date }\`.
3. Call \`api.create\` with that request and key. Retry only on \`network\` errors, up to 3 attempts in total, always with the same key.
4. Return \`{ status: 'saved', expense: res.data, attempts }\` on success, \`{ status: 'invalid', errors: mapServerErrors(res.error), attempts }\` for a \`validation\` error, and otherwise \`{ status: 'failed', errors: { _form: res.error.message }, attempts }\`.`,
    starter: 'export async function saveExpense(values, ctx) {\n  // your code here\n}\n',
    solution: `${PARSE_AMOUNT}

${IS_ISO_DATE}

${CATEGORIES_JS}

${MAP_SERVER_ERRORS}

export async function saveExpense(values, ctx) {
  const errors = {};
  const cents = parseAmount(values.amount);
  if (cents === null || cents <= 0) errors.amount = 'Enter an amount like 12.50';
  if (!CATEGORIES.includes(values.category)) errors.category = 'Pick a category';
  if (!isIsoDate(values.date)) errors.date = 'Enter a date as YYYY-MM-DD';
  if (Object.keys(errors).length) return { status: 'invalid', errors };
  const key = ctx.newKey();
  const request = { amountCents: cents, category: values.category, note: values.note.trim(), spentOn: values.date };
  let res;
  let attempts = 0;
  while (attempts < 3) {
    attempts++;
    res = await ctx.api.create(request, key);
    if (res.ok || res.error.code !== 'network') break;
  }
  if (res.ok) return { status: 'saved', expense: res.data, attempts };
  if (res.error.code === 'validation') return { status: 'invalid', errors: mapServerErrors(res.error), attempts };
  return { status: 'failed', errors: { _form: res.error.message }, attempts };
}`,
    pre: `const values = ${JSON.stringify(V('12.5', 'food', '2026-10-16', ' Lunch '))};
const fake = (script) => { const calls = []; let n = 0; return { calls, api: { create: async (request, key) => { calls.push({ request, key }); const r = script[Math.min(n, script.length - 1)]; n++; return typeof r === 'function' ? r(request) : r; } } }; };
const keys = () => { let n = 0; const f = () => 'k' + (++n); f.count = () => n; return f; };
const NET = { ok: false, error: { code: 'network', message: 'timeout' } };`,
    tests: [
      ['saves on the first try', `const f = fake([(req) => ({ ok: true, data: { id: 'e1', ...req, currency: 'USD', version: 1 } })]); const k = keys(); const r = await mod.saveExpense(values, { api: f.api, newKey: k }); assert.equal(r.status, 'saved'); assert.equal(r.attempts, 1); assert.deepStrictEqual(f.calls[0].request, { amountCents: 1250, category: 'food', note: 'Lunch', spentOn: '2026-10-16' }); assert.equal(r.expense.id, 'e1');`],
      ['local validation skips the API', `const f = fake([NET]); const k = keys(); const r = await mod.saveExpense({ ...values, amount: '0', category: 'Food', date: '2026-02-30' }, { api: f.api, newKey: k }); assert.deepStrictEqual(r, { status: 'invalid', errors: { amount: 'Enter an amount like 12.50', category: 'Pick a category', date: 'Enter a date as YYYY-MM-DD' } }); assert.equal(f.calls.length, 0); assert.equal(k.count(), 0);`],
      ['retries network errors with the same key', `const f = fake([NET, NET, { ok: true, data: { id: 'e9' } }]); const k = keys(); const r = await mod.saveExpense(values, { api: f.api, newKey: k }); assert.equal(r.status, 'saved'); assert.equal(r.attempts, 3); assert.deepStrictEqual(f.calls.map((c) => c.key), ['k1', 'k1', 'k1']); assert.equal(k.count(), 1);`],
      ['gives up after three attempts', `const f = fake([NET]); const r = await mod.saveExpense(values, { api: f.api, newKey: keys() }); assert.deepStrictEqual(r, { status: 'failed', errors: { _form: 'timeout' }, attempts: 3 }); assert.equal(f.calls.length, 3);`],
      ['maps server validation errors without retrying', `const f = fake([{ ok: false, error: { code: 'validation', message: 'invalid expense', fields: { spentOn: 'too old' } } }]); const r = await mod.saveExpense(values, { api: f.api, newKey: keys() }); assert.deepStrictEqual(r, { status: 'invalid', errors: { date: 'too old' }, attempts: 1 }); assert.equal(f.calls.length, 1);`],
      ['other errors fail without retrying', `const f = fake([{ ok: false, error: { code: 'unauthorized', message: 'Sign in again' } }]); const r = await mod.saveExpense(values, { api: f.api, newKey: keys() }); assert.deepStrictEqual(r, { status: 'failed', errors: { _form: 'Sign in again' }, attempts: 1 });`],
    ],
    hints: ['Validate before you create the key, so invalid forms never consume one.', 'Create the key once, outside the retry loop.', 'Break out of the loop on success or on any non-network error.'],
    explanation: 'The flow joins every piece of the module: local validation, conversion to the contract, an idempotent retry loop and error mapping. Only network failures are retried, because a validation or authorization error will fail the same way every time, and the single key makes the retries safe.',
    skills: ['async-control-flow', 'idempotency'],
  }),
  tested({
    slug: 'retry-network',
    title: 'Retry only what can succeed',
    fn: 'withRetry',
    prompt: 'Export `async withRetry(call, maxAttempts)`. `call()` resolves to a `Result`. Call it up to `maxAttempts` times, retrying only while the result is `{ ok: false }` with `error.code === "network"`. Resolve to `{ result, attempts }` with the last result.',
    starter: 'export async function withRetry(call, maxAttempts) {\n  // your code here\n}\n',
    solution: `export async function withRetry(call, maxAttempts) {
  let result;
  let attempts = 0;
  do {
    attempts++;
    result = await call();
  } while (!result.ok && result.error.code === 'network' && attempts < maxAttempts);
  return { result, attempts };
}`,
    pre: 'const seq = (...rs) => { let i = 0; const f = async () => { f.n = (f.n ?? 0) + 1; return rs[Math.min(i++, rs.length - 1)]; }; return f; }; const NET = { ok: false, error: { code: "network", message: "x" } };',
    tests: [
      ['stops at the first success', `const c = seq(NET, { ok: true, data: 1 }); assert.deepStrictEqual(await mod.withRetry(c, 5), { result: { ok: true, data: 1 }, attempts: 2 }); assert.equal(c.n, 2);`],
      ['respects maxAttempts', `const c = seq(NET); const r = await mod.withRetry(c, 4); assert.equal(r.attempts, 4); assert.deepStrictEqual(r.result, NET); assert.equal(c.n, 4);`],
      ['never retries other errors', `const bad = { ok: false, error: { code: 'validation', message: 'no' } }; const c = seq(bad, { ok: true }); assert.deepStrictEqual(await mod.withRetry(c, 3), { result: bad, attempts: 1 });`],
      ['one attempt means no retry', `const c = seq(NET, { ok: true }); assert.equal((await mod.withRetry(c, 1)).attempts, 1);`],
    ],
    hints: ['A `do...while` loop always makes the first call.', "Count attempts; keep looping while the result is a network failure and `attempts < maxAttempts`, then return `{ result, attempts }`."],
    explanation: 'Retrying is only useful for failures that might go away. A validation error will fail identically every time, so retrying it only wastes requests and delays the message the user needs to see.',
    skills: ['reliability', 'async-control-flow'],
    reviewOf: ref(M, 'submit-flow', 'save-flow'),
  }),
]);

export default module_(M, 'The Expense Form', [formState, submitFlow]);
