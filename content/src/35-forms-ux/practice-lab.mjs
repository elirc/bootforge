import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Forms, Validation & UX course, reviewed through the teaching-method formats.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: form state, validation rules and schemas, error messages, accessible errors, async and server validation, submission states, and wizards. **Answer in your head, or out loud, before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back tomorrow.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *When should a field's error message become visible?*

1. Commit to an answer first, for example "as soon as the value is invalid".
2. Flip: only once the field has been touched (blurred) or a submit was attempted. After that, it updates live.
3. Your answer missed the timing rule, so press **Again**. Seeing the correction right after a wrong guess is one of the strongest ways to learn.

### Common mistakes

- Flipping right away. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Skipping cards on topics you "already know". Quick wins keep the knowledge fresh.
`, [
  flashcard({ slug: 'card-initial-values', front: 'Name three things you can do only because a form keeps `initialValues` next to `values`.', back: 'Detect whether the form is dirty, compute exactly which fields changed (for a PATCH or an audit log), and reset the form.', explanation: 'Once the original data is overwritten, none of these questions can be answered.' }),
  flashcard({ slug: 'card-number-input', front: 'What does `input.value` give you for an empty `<input type="number">`, and how should you store it?', back: 'The empty string `""`. Store it as `null` ("not answered"); `Number("")` would turn it into `0`.', explanation: 'Coercing at the edge, in one place, keeps the rest of the form working with real types.' }),
  flashcard({ slug: 'card-validation-modes', front: 'How does the `onTouched` validation mode behave?', back: 'It validates a field first when it is blurred, and on every change after that.', explanation: 'It stays quiet while the user types the first time, then gives live feedback once they have engaged.' }),
  flashcard({ slug: 'card-rules-empty', front: 'Why should `minLength` or `email` rules pass on an empty value?', back: 'So `required` alone decides whether blank is allowed. Optional fields with format rules can then be left empty.', explanation: 'Independent rules compose cleanly: add `required()` to make a field mandatory.', skills: ['crud-validation'] }),
  flashcard({ slug: 'card-issue-path', front: 'What is an issue path in a schema parser, and why does it matter?', back: 'The dotted location of a failure, such as `items.1.qty`. It matches the input name, so the form can show the message next to the right field.', explanation: 'Paths are built by passing a prefix down the recursion and appending one key or index per level.', skills: ['recursion'] }),
  flashcard({ slug: 'card-message-parts', front: 'What two things should every field error message tell the user?', back: 'What is wrong, and how to fix it, in the words of the label. For example: "Enter a date like 17/10/2026".', explanation: 'Generic messages like "Invalid" leave the user guessing which rule they broke.' }),
  flashcard({ slug: 'card-describedby', front: 'How should code add an error id to `aria-describedby`?', back: 'Treat the attribute as a space-separated set of ids: split, add the error id if missing, join. Never overwrite it, or the hint id is lost.', explanation: 'Hints, counters, and errors can all describe one input at the same time.' }),
  flashcard({ slug: 'card-stale-response', front: 'How do you stop an old async validation response from overwriting a newer one?', back: 'Give each request a ticket (`const id = ++latest`) before awaiting, and after the await ignore the answer if `id !== latest`.', explanation: 'Arrival order then stops mattering; only the latest request can update the field.', skills: ['async-control-flow'] }),
  flashcard({ slug: 'card-server-error-edit', front: 'When should a field\'s server error disappear?', back: 'As soon as the user changes that field, because the server judged the submitted value, not the new one.', explanation: 'Other fields keep their server errors until they change or a fresh submit answers.' }),
  flashcard({ slug: 'card-idempotency-retry', front: 'After a network error, should a retry use the same idempotency key or a new one?', back: 'The same key: it is the same intent, and the first request may have succeeded. A new submission or changed data gets a new key.', explanation: 'The server replays its stored response for a repeated key instead of acting twice.', skills: ['idempotency'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them back in order. It isolates **program structure**: what must happen first, what goes inside a block, and when to return.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: a rule factory for minimum length. Scrambled:

\`\`\`js
  };
const minLength = (n) => (value) => {
  return value.length < n ? 'Too short' : null;
  if (!value) return null;
\`\`\`

Reasoning: the factory header comes first and the closing \`};\` last. Inside, the empty check must run before the length check, because only \`required\` should complain about blank values. So: header, empty guard, length check, close.

### Common mistakes

- Ignoring indentation. It shows what lives inside which block.
- Using a value before the line that computes it.
- Picking a distractor that looks almost right, such as an \`||\` where \`??\` is needed. Read each candidate line closely.
`, [
  parsonsEx({
    slug: 'parsons-set-in', title: 'Immutable setIn',
    prompt: 'Arrange the lines into `setIn(obj, path, value)`, which writes a value at a dotted path without mutating `obj`.',
    lines: [
      'function setIn(obj, path, value) {',
      "  const [key, ...rest] = path.split('.');",
      "  const child = rest.length ? setIn(obj?.[key] ?? {}, rest.join('.'), value) : value;",
      '  return Array.isArray(obj) ? Object.assign(obj.slice(), { [key]: child }) : { ...obj, [key]: child };',
      '}',
    ],
    distractors: ['  obj[key] = child;'],
    hints: ['Build the new child first, then return a copy of this level that contains it.'],
    explanation: 'The path is split, the new child is built (recursively for deeper paths), and a copy of the current level is returned with that child in place (arrays stay arrays). The distractor writes into the original object, which is exactly the mutation that breaks reset and change detection.',
    skills: ['immutability'],
  }),
  parsonsEx({
    slug: 'parsons-blur-case', title: 'The blur case',
    prompt: 'Arrange the lines into a reducer that handles `blur` by marking the field touched, and returns the state unchanged for anything else.',
    lines: [
      'function formReducer(state, action) {',
      "  if (action.type === 'blur') {",
      '    return { ...state, touched: { ...state.touched, [action.name]: true } };',
      '  }',
      '  return state;',
      '}',
    ],
    distractors: ['    state.touched[action.name] = true;'],
    hints: ['Reducers return new objects instead of changing the old ones.'],
    explanation: 'The blur branch returns a new state with a new `touched` object. Unknown actions fall through to `return state`. The distractor mutates the previous state, which hides the change from anything comparing references.',
    skills: ['reducers'],
  }),
  parsonsEx({
    slug: 'parsons-when', title: 'A conditional rule',
    prompt: 'Arrange the lines into `when(predicate, rule)`, which applies `rule` only when `predicate(values)` is true.',
    lines: [
      'function when(predicate, rule) {',
      '  return (value, values) => {',
      '    if (!predicate(values)) return null;',
      '    return rule(value, values);',
      '  };',
      '}',
    ],
    distractors: ['    if (!predicate(value)) return null;'],
    hints: ['The condition is about other fields.'],
    explanation: 'The returned rule receives both the field value and all values. The predicate reads the whole values object (such as `values.accountType`), so the distractor that passes only `value` would test the wrong thing.',
    skills: ['higher-order-functions'],
  }),
  parsonsEx({
    slug: 'parsons-apply-error', title: 'Apply an error accessibly',
    prompt: 'Arrange the lines into `applyError(attrs, errorId)`, which marks the input invalid and adds the error id to `aria-describedby` without losing existing ids.',
    lines: [
      'function applyError(attrs, errorId) {',
      "  const ids = (attrs['aria-describedby'] ?? '').split(/\\s+/).filter(Boolean);",
      '  if (!ids.includes(errorId)) ids.push(errorId);',
      "  return { ...attrs, 'aria-invalid': 'true', 'aria-describedby': ids.join(' ') };",
      '}',
    ],
    distractors: ["  return { ...attrs, 'aria-describedby': errorId };"],
    hints: ['A hint id may already be in the list.'],
    explanation: 'The existing ids are parsed, the error id is added once, and the new attributes keep everything else. The distractor overwrites the list, silencing the hint, and forgets `aria-invalid`.',
  }),
  parsonsEx({
    slug: 'parsons-cached', title: 'Cache async checks by promise',
    prompt: 'Arrange the lines into `cachedCheck(check)`, which shares in-flight requests and forgets failures.',
    lines: [
      'function cachedCheck(check) {',
      '  const cache = new Map();',
      '  return (value) => {',
      '    if (!cache.has(value)) cache.set(value, check(value));',
      '    const p = cache.get(value);',
      '    p.catch(() => cache.delete(value));',
      '    return p;',
      '  };',
      '}',
    ],
    distractors: ['    if (!cache.has(value)) cache.set(value, await check(value));'],
    hints: ['What should a second caller get while the first request is still in flight?'],
    explanation: 'Caching the promise itself lets concurrent callers share one request, the lookup must happen after the `if` so new values are found, and the `catch` removes failed entries so a retry can happen. The distractor awaits before caching, so concurrent calls would each start their own request (and it is not even inside an async function).',
    skills: ['caching', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-next-step', title: 'Next in a wizard',
    prompt: 'Arrange the lines into `next(state, ids, validate)`: validate the current step, stay on errors, otherwise move to the next visible step.',
    lines: [
      'function next(state, ids, validate) {',
      '  const errors = validate(state.current, state.values);',
      '  if (Object.keys(errors).length) return { ...state, errors };',
      '  const last = ids.length - 1;',
      '  return { ...state, current: ids[Math.min(ids.indexOf(state.current) + 1, last)], errors };',
      '}',
    ],
    hints: ['Validation decides whether to move at all.'],
    explanation: 'Only the current step is validated, so `errors` must exist before anything else. With errors the state keeps its step and shows them. Otherwise `errors` is empty and the wizard moves one visible step forward, capped at the last step (where the caller submits).',
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. They sit between reading code and writing it: you focus on the one decision each blank represents.

Type exactly what belongs in each blank. Extra spaces do not matter. Prose blanks (marked in the prompt) are not case-sensitive.

### Worked example

\`\`\`js
const showError = Boolean(error) ___ (touched || submitCount > 0);
\`\`\`

The message should appear only when there is an error **and** the user has earned seeing it. That is \`&&\`. An \`||\` would show a message even when there is no error at all.

### Common mistakes

- Typing a whole line when the blank is one token.
- Forgetting that code is case-sensitive: \`TouchedFields\` is not \`touched\`.
- Choosing an operator that works for the example but fails for \`0\` or \`""\`.
`, [
  fillEx({
    slug: 'fill-coerce-number', title: 'Coerce a number input',
    prompt: 'Store `null` for an empty number box and a real number otherwise.',
    template: "const qty = raw.trim() ___ '' ? ___ : Number(raw);",
    blanks: [['===', '=='], ['null']],
    hints: ['What does `Number("")` return, and why is that a problem?'],
    explanation: 'Checking for the empty string first keeps "not answered" as `null`, because `Number("")` would silently produce `0`.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-compose-loop', title: 'Inside compose',
    prompt: 'Complete `compose` so it returns the first error message.',
    template: 'const compose = (...rules) => (value, values) => {\n  for (const rule ___ rules) {\n    const msg = rule(value, values);\n    if (msg) ___ msg;\n  }\n  return ___;\n};',
    blanks: [['of'], ['return'], ['null']],
    hints: ['`for...of` iterates values; `null` means "no error".'],
    explanation: 'The loop visits rules in order, returns the first message, and falls back to `null` when every rule passed.',
    skills: ['higher-order-functions'],
  }),
  fillEx({
    slug: 'fill-path-join', title: 'Build an issue path',
    prompt: 'Complete the helper that appends a key to a path, without a leading dot at the root.',
    template: "const join = (path, key) => (path === ___ ? String(key) : path + ___ + key);",
    blanks: [["''", '""'], ["'.'", '"."']],
    hints: ['The root path is the empty string.'],
    explanation: 'At the root the child path is just the key; deeper down, keys are joined with a dot, giving paths like `items.1.qty`.',
    skills: ['recursion'],
  }),
  fillEx({
    slug: 'fill-message-terms', title: 'Error message vocabulary', mode: 'text',
    prompt: 'Fill in the missing words (prose, not code).',
    template: 'Validators should return ___ with parameters, and a message ___ turns them into words for each locale. Remove an error as soon as the input is valid (reward ___), but wait for blur or submit before showing a new one (punish late).',
    blanks: [['codes', 'error codes'], ['catalog', 'catalogue'], ['early']],
    hints: ['Think about where translators work.'],
    explanation: 'Separating codes from words lets copy and translations change without touching validation. "Reward early, punish late" sums up the timing rule for inline errors.',
  }),
  fillEx({
    slug: 'fill-latest-guard', title: 'Ignore stale responses',
    prompt: 'Complete the latest-wins guard.',
    template: 'const id = ___latest;\nconst taken = ___ api.isTaken(value);\nif (id ___ latest) return;\nshow(taken);',
    blanks: [['++'], ['await'], ['!==', '!=']],
    hints: ['Take the ticket before awaiting; compare after.'],
    explanation: 'Pre-increment gives this call a fresh ticket, `await` waits for the answer, and a mismatch after the await means a newer request started, so the answer is dropped.',
    skills: ['async-control-flow'],
  }),
  fillEx({
    slug: 'fill-guard-finally', title: 'Release the guard',
    prompt: 'Complete the guarded submit so the flag is always released.',
    template: "if (inFlight) return;\ninFlight = true;\n___ {\n  await send(values);\n} ___ {\n  inFlight = ___;\n}",
    blanks: [['try'], ['finally'], ['false']],
    hints: ['Which block runs on success and on failure?'],
    explanation: '`try/finally` guarantees the flag is reset whether `send` resolves or throws, so one failure cannot lock the form.',
    skills: ['error-handling'],
  }),
  fillEx({
    slug: 'fill-status-kinds', title: 'Submission statuses', mode: 'text',
    prompt: 'Fill in the status names (prose).',
    template: 'A submission starts ___, becomes ___ while the request is in flight, and ends in success or ___. Only the in-flight status disables the button.',
    blanks: [['idle'], ['submitting', 'pending'], ['error', 'failure']],
    hints: ['Four statuses in total.'],
    explanation: 'One status field with these values replaces contradictory booleans. The UI (label, disabled, spinner) is derived from it.',
  }),
  fillEx({
    slug: 'fill-visible-steps', title: 'Visible wizard steps',
    prompt: 'Complete the filter that keeps unconditional steps and steps whose condition matches.',
    template: 'const visible = steps.filter((s) => ___s.when ___ values[s.when.field] === s.when.equals);',
    blanks: [['!'], ['||']],
    hints: ['A step without `when` is always shown.'],
    explanation: '`!s.when` is true for unconditional steps, and `||` short-circuits so the condition is only read when it exists.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet has a described symptom: what the user did and what went wrong. Click the line that **causes** the bug. That is not always the line where the symptom shows up.

### Worked example

Symptom: after a failed submit, typing in Name hides the Email error too.

\`\`\`js
case 'change':
  return { ...state, values: { ...state.values, [action.name]: action.value }, errors: {} };
\`\`\`

The reducer wipes every error on any change. The fault is the \`errors: {}\` part of that line: it should copy the errors and delete only the changed field's entry.

### How to approach each one

1. Restate the symptom as input and wrong output.
2. Trace the code with that input, line by line.
3. Stop at the first line whose result differs from what it should be.

### Common mistakes

- Clicking where the error surfaces instead of where it is caused.
- Fixing a symptom (for example adding a special case) instead of the faulty logic.
`, [
  spotEx({
    slug: 'spot-handle-checkbox', title: 'Checkbox stores "on"',
    prompt: 'Unchecking the "Subscribe" box still submits `subscribe: "on"`. Click the buggy line.',
    code: code`
      function handleInput(values, event) {
        if (event.type === 'number') {
          return { ...values, [event.name]: event.value === '' ? null : Number(event.value) };
        }
        if (event.type === 'checkbox') {
          return { ...values, [event.name]: event.value };
        }
        return { ...values, [event.name]: event.value };
      }`,
    bugLines: [6],
    hints: ['Which property of a checkbox changes when you click it?'],
    explanation: 'A checkbox\'s `value` is the constant `"on"`; its state is in `checked`. Line 6 should store `event.checked`.',
    skills: ['debugging', 'forms'],
  }),
  spotEx({
    slug: 'spot-show-error-or', title: 'Errors on untouched fields',
    prompt: 'On page load, before the user does anything, every empty required field shows "Required". Click the buggy line.',
    code: code`
      function fieldMeta(state, name) {
        const error = state.errors[name] ?? null;
        const touched = Boolean(state.touched[name]);
        const showError = error !== null || touched || state.submitCount > 0;
        return { error, touched, showError };
      }`,
    bugLines: [4],
    hints: ['Should an error be shown when there is no reason to reveal it yet?'],
    explanation: 'Line 4 joins all three conditions with `||`, so any existing error is shown immediately. It should be `error !== null && (touched || state.submitCount > 0)`.',
    skills: ['debugging', 'forms'],
  }),
  spotEx({
    slug: 'spot-zero-required', title: 'Zero is "Required"',
    prompt: 'A quantity field with value `0` (a valid answer for "extra bags") shows "Required". Click the buggy line.',
    code: code`
      function required(msg = 'Required') {
        return (value) => {
          if (!value) return msg;
          return null;
        };
      }`,
    bugLines: [3],
    hints: ['Which values does `!value` treat as missing?'],
    explanation: 'Line 3 uses a falsy check, so `0` and `false` count as empty. Check explicitly for `undefined`, `null`, and whitespace-only strings instead.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-key-order-focus', title: 'Focus jumps to the bottom',
    prompt: 'After a failed submit, focus goes to the Postcode field at the bottom, although Name at the top is also invalid. The server added the postcode error first. Click the buggy line.',
    code: code`
      function focusFirstError(fields, errors, focus) {
        const names = Object.keys(errors);
        for (const name of names) {
          const field = fields.find((f) => f.name === name);
          if (field && !field.hidden) return focus(name);
        }
      }`,
    bugLines: [2],
    hints: ['Which list is in document order?'],
    explanation: 'Line 2 iterates the error object, whose key order is the order errors were added. Iterate `fields` (document order) and pick the first one that has an error.',
    skills: ['debugging', 'forms'],
  }),
  spotEx({
    slug: 'spot-debounce-no-clear', title: 'Five requests for five keystrokes',
    prompt: 'The username check is "debounced", yet typing `adams` quickly still sends five requests, each 400 ms after its keystroke. Click the buggy line.',
    code: code`
      let timer = null;
      function onInput(value) {
        timer = setTimeout(() => {
          timer = null;
          checkUsername(value);
        }, 400);
      }`,
    bugLines: [3],
    hints: ['What happens to the previous timer when a new keystroke arrives?'],
    explanation: 'Line 3 schedules a new timer without cancelling the previous one, so every keystroke fires. Call `clearTimeout(timer)` before scheduling the new one; that is what makes it a debounce.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-pointer-leading', title: 'Server errors never match a field',
    prompt: 'The server sends `{ pointer: "/email" }`, but the error always ends up in the form-level list instead of under the email field. Click the buggy line.',
    code: code`
      function mapServerErrors(errors, fields) {
        const fieldErrors = {};
        const formErrors = [];
        for (const { pointer, detail } of errors) {
          const path = pointer.split('/').join('.');
          if (fields.includes(path)) fieldErrors[path] = detail;
          else formErrors.push(detail);
        }
        return { fieldErrors, formErrors };
      }`,
    bugLines: [5],
    hints: ['What does `"/email".split("/")` return?'],
    explanation: 'Line 5 splits the pointer with its leading slash, producing `["", "email"]` and the path `".email"`, which matches no field. Remove the leading slash first: `pointer.slice(1).split("/").join(".")`.',
    skills: ['debugging', 'error-contracts'],
  }),
  spotEx({
    slug: 'spot-new-key-retry', title: 'Duplicate orders after a timeout',
    prompt: 'When the first request times out but actually succeeded, the automatic retry creates a second order, even though the server supports idempotency keys. Click the buggy line.',
    code: code`
      async function placeOrder(order, send) {
        for (let attempt = 1; attempt <= 3; attempt++) {
          const key = crypto.randomUUID();
          try {
            return await send(order, key);
          } catch (err) {
            if (attempt === 3) throw err;
          }
        }
      }`,
    bugLines: [3],
    hints: ['Should each attempt of the same order look like a new intent to the server?'],
    explanation: 'Line 3 creates a fresh key on every attempt, so the server sees each retry as a new order. Generate the key once, before the loop, so all retries share it and the server can replay the first result.',
    skills: ['debugging', 'idempotency'],
  }),
  spotEx({
    slug: 'spot-hidden-submitted', title: 'VAT error for personal accounts',
    prompt: 'A user switched from business to personal and submitted. The server rejects the request with "Invalid VAT number", a field the user can no longer see. Click the buggy line.',
    code: code`
      function submitWizard(steps, values, send) {
        const visible = steps.filter((s) => !s.when || values[s.when.field] === s.when.equals);
        const payload = { ...values };
        for (const s of visible) {
          for (const f of s.fields) payload[f] = values[f];
        }
        return send(payload);
      }`,
    bugLines: [3],
    hints: ['What does the payload contain before the loop runs?'],
    explanation: 'Line 3 starts the payload from all values, so fields of the hidden company step (such as `vat`) are sent. Start from an empty object, or delete the fields of hidden steps, so only visible answers are submitted.',
    skills: ['debugging', 'forms'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the concepts

Matching exercises check that you can tell related ideas apart. Each left item has exactly one partner on the right.

### Worked example

Pair each state flag with its meaning:

- **touched** goes with "the user focused and left the field".
- **dirty** goes with "the value differs from the initial value".

Both describe a field, which is why they are easy to mix up. The distinguishing detail is *what caused it*: a blur for touched, a value change for dirty.

### Strategy

1. Start with the pairs you are sure about. That shrinks the options for the rest.
2. For the remaining ones, find the word in each right item that only fits one left item.
3. Read your final pairs once more as full sentences.

### Common mistakes

- Matching on a shared keyword instead of the meaning.
- Not rechecking earlier pairs when a later one does not fit.
`, [
  matchEx({
    slug: 'match-form-meta', title: 'Form metadata',
    prompt: 'Match each piece of form state with what it records.',
    pairs: [
      ['`touched`', 'The user visited and left the field'],
      ['`dirty`', 'The value differs from where it started'],
      ['`submitCount`', 'How many times the user tried to send'],
      ['`errors`', 'Current validation messages per field'],
      ['`initialValues`', 'The snapshot used for reset'],
    ],
    hints: ['Two of these are about fields, one about the whole form history.'],
    explanation: 'Touched and dirty describe each field from different angles, errors hold current messages, submitCount records attempts (it reveals errors on untouched fields), and initialValues make reset and change detection possible.',
  }),
  matchEx({
    slug: 'match-validation-tools', title: 'Validation building blocks',
    prompt: 'Match each building block with its job.',
    pairs: [
      ['`compose`', 'Returns the first failing rule\'s message'],
      ['`collectAll`', 'Returns every failing message for a checklist'],
      ['`when`', 'Applies a rule only if other answers say so'],
      ['Schema parser', 'Returns clean data or issues with paths'],
      ['Normalizer', 'Trims and reshapes input before checks'],
    ],
    hints: ['Two of these differ only in how many messages they return.'],
    explanation: '`compose` short-circuits and `collectAll` collects. `when` adds a condition, a schema parser checks the whole shape and returns clean data, and a normalizer cleans input first so validation sees what will be stored.',
    skills: ['crud-validation'],
  }),
  matchEx({
    slug: 'match-a11y-attrs', title: 'Accessible error wiring',
    prompt: 'Match each technique with its purpose.',
    pairs: [
      ['`aria-invalid="true"`', 'Reports the field as invalid'],
      ['`aria-describedby`', 'Links hint and error text to the input'],
      ['Error summary with focus', 'Announces all problems after submit'],
      ['Polite live region', 'Speaks status changes without interrupting'],
    ],
    hints: ['Only one of these moves focus.'],
    explanation: 'Each piece covers a different gap: the invalid state, the message content, the overview after submit, and announcements of later changes.',
  }),
  matchEx({
    slug: 'match-response-handling', title: 'Responses and reactions',
    prompt: 'Match each response with the right reaction in the form.',
    pairs: [
      ['422 with field errors', 'Show messages on the matching fields'],
      ['409 Conflict', 'Offer to review the other person\'s changes'],
      ['429 Too Many Requests', 'Wait for Retry-After before trying again'],
      ['Network error', 'Keep values and offer a retry with the same key'],
      ['201 Created', 'Confirm success and forget the key'],
    ],
    hints: ['Only one of these is a success.'],
    explanation: 'Every outcome keeps the user\'s work. Field errors go to fields, conflicts get a review, rate limits get a wait, network failures retry safely with the same idempotency key, and success confirms and resets the key.',
    skills: ['http-semantics', 'error-contracts'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through a solution one step at a time. At each checkpoint, **predict the next step before you reveal it**. Predicting turns passive reading into active practice, and a wrong prediction shows you exactly where your mental model differs.

### Worked example

Problem: an async username field shows "taken" for \`adam\`.

1. Predict: what could make a correct check show the wrong answer? (An old response arriving late.)
2. Reveal: the request for \`ada\` returned after the request for \`adam\`.
3. Predict: what fixes it without changing the API? (A ticket per request, checked after the await.)
4. Reveal and confirm: only the latest request may update the field.

### How to get the most out of these

- Write your prediction down, even as one word, before revealing.
- When you are wrong, reread the step that explains why before moving on.
- After the last step, try to rebuild the whole solution from memory.

### Common mistakes

- Clicking through without predicting. That turns practice into reading.
- Skipping the final summary step, which ties the pieces together.
`, [
  stepsEx({
    slug: 'worked-signup-form', title: 'Designing a signup form end to end',
    prompt: 'A signup form has name, email (must be unique), and password. Plan its state, validation, and timing.',
    steps: [
      { text: 'State: `initialValues`, `values`, `touched`, `errors`, `submitCount`, and a submission `status`. Validation mode: onTouched.',
        question: 'Which rules can run in the browser on every change after the field is touched?', options: ['required, length, email format, password checklist', 'Email uniqueness', 'All of them, including uniqueness, on every keystroke'], answer: 0 },
      { text: 'Local rules run instantly. Uniqueness needs the server, so it is an async check: sync rules first, then a debounced, latest-wins request with a cache.',
        question: 'The user submits while the uniqueness check is still in flight. What should happen?', options: ['Submit anyway; the server re-checks uniqueness and may answer 422', 'Block forever until the check returns, however slow the server is', 'Skip server validation'], answer: 0 },
      { text: 'The async check is a convenience. The server re-validates everything, so a 422 "email already registered" maps to the email field through its pointer.',
        question: 'The user double-clicks "Create account". What prevents two accounts?', options: ['An in-flight guard plus an idempotency key', 'Disabling the button only, nothing else on the server', 'A longer debounce'], answer: 0 },
      { text: 'Final design: one state object, composed local rules shown after touch or submit, a debounced async uniqueness hint, server errors mapped by path, accessible error wiring with a summary on failed submit, and a guarded, idempotent submission.' },
    ],
    hints: ['Separate what the browser can know from what only the server knows.'],
    explanation: 'Each layer of the course has a job: state tracks progress, rules give instant feedback, async checks give early hints, the server decides, and the submission machinery keeps one click one account.',
    skills: ['forms', 'crud-validation'],
  }),
  stepsEx({
    slug: 'worked-schema-errors', title: 'From schema issues to screen messages',
    prompt: 'A parser returns `[{ path: ["items", 1, "qty"], code: "too_small", params: { min: 1 } }]`. Get a correct, accessible message on screen.',
    steps: [
      { text: 'Convert the path array to the input name with `join(".")`.',
        question: 'What name do you get?', options: ['`items.1.qty`', '`items[1][qty]`', '`qty`'], answer: 0 },
      { text: 'The name is `items.1.qty`. Next, turn the code into words with the catalog: `too_small: "{label} must be at least {min}"`.',
        question: 'There is no label for `items.1.qty`. What is a sensible fallback?', options: ['Humanize the last non-numeric segment: "Qty"', 'Use the raw path', 'Leave the label empty and show the raw path'], answer: 0 },
      { text: 'The message becomes "Qty must be at least 1" (better still, give the field a real label like "Quantity").',
        question: 'How is the message connected to the input for screen readers?', options: ['An error element with an id, added to the input\'s `aria-describedby`, plus `aria-invalid="true"`', 'By coloring the border red', 'With a tooltip on hover over each field, shown only to mouse users who point at it'], answer: 0 },
      { text: 'The error element gets an id derived from the path (`order-items-1-qty-error`), the input lists it in `aria-describedby` next to its hint, and `aria-invalid` is set. On submit, the summary links to `#order-items-1-qty`.' },
    ],
    hints: ['Path, words, wiring.'],
    explanation: 'Three small transformations connect validation to the user: a path finds the field, a catalog produces the words, and ARIA wiring makes the message perceivable to everyone.',
    skills: ['forms', 'data-transformation'],
  }),
  stepsEx({
    slug: 'worked-checkout-submit', title: 'A checkout submit that survives bad networks',
    prompt: 'The Pay button sends `{ cart, card }`. Requests sometimes time out after the server has already charged the card.',
    steps: [
      { text: 'First defence: a synchronous in-flight guard and a `"submitting"` status that disables the button and sets `aria-busy`.',
        question: 'The request times out. What should the client do with the idempotency key?', options: ['Keep it and retry with the same key', 'Generate a new one for the retry attempt', 'Drop it and send without a key'], answer: 0 },
      { text: 'The retry reuses the key, so if the first charge went through, the server replays its stored response instead of charging again.',
        question: 'Between attempts, the user changes the delivery address. Same key or new key?', options: ['New key, because the data and so the intent changed', 'Same key, because it is the same browser session as before', 'No key'], answer: 0 },
      { text: 'Changed data is a new intent, so it gets a new key. The server would reject reusing a key with a different body anyway.',
        question: 'The server answers 201. What happens to the status and the key?', options: ['Status success, key forgotten, confirmation shown', 'Status idle, key kept', 'Form reset without a message, keeping the key for next time'], answer: 0 },
      { text: 'Success clears the key (a future order is a new intent), shows a confirmation, and later returns to idle. Guard on the client plus keys on the server means one click, one charge, even when the network misbehaves.' },
    ],
    hints: ['A key identifies an intent, not an HTTP request.'],
    explanation: 'Client guards stop duplicate clicks; idempotency keys stop duplicate effects from retries after unknown outcomes. Knowing when to keep or renew the key is the whole skill.',
    skills: ['idempotency', 'async-control-flow'],
  }),
  stepsEx({
    slug: 'worked-wizard-branch', title: 'A wizard with a branch and a draft',
    prompt: 'An insurance quote wizard: `driver`, `vehicle`, `business-use` (only when `usage` is `"business"`), `review`. Drafts are saved after each step.',
    steps: [
      { text: 'Visible steps are computed from values. With `usage: "personal"`, they are driver, vehicle, review.',
        question: 'On vehicle, what does the progress label say?', options: ['Step 2 of 3', 'Step 2 of 4', 'Step 3 of 4'], answer: 0 },
      { text: 'Progress counts visible steps only: Step 2 of 3. The user changes usage to business on the vehicle step and presses Next.',
        question: 'Where does Next go now?', options: ['business-use, which just became visible', 'review', 'driver'], answer: 0 },
      { text: 'Next validates vehicle and moves to the next visible step, business-use. The draft is saved with a version and timestamp.',
        question: 'Which field must never be written into the draft?', options: ['A password or card number', 'The usage choice', 'The current step id, kept in the URL'], answer: 0 },
      { text: 'Secrets are omitted from drafts. On reload, the draft is ignored if its version is old or it has expired. At submit, every visible step is validated in order and hidden-step fields are pruned from the payload.' },
    ],
    hints: ['Visibility is recomputed whenever answers change.'],
    explanation: 'Wizards are one form state plus derived visibility. Navigation, progress, validation, drafts, and the payload all read the same visible list, which keeps them consistent when a branch appears or disappears.',
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
