// Lessons absorbed from web-a11y-html (archived in wave 15): form markup, ARIA state and live regions,
// and the browser's own constraint validation. Graded on a real DOM with getByRole / getByLabelText.
import { lesson, module_, quiz, spotEx, stepsEx, code } from '../_lib.mjs';
import { LABELS, ARIA, NATIVE } from './_real.mjs';

const labelsGroups = lesson('labels-groups', 'Labels, Groups and Input Types', `
## The markup is the interface for assistive technology

A screen reader announces a field by its **accessible name** (usually its label), its **role** (edit text, checkbox, radio) and its **state** (required, invalid, checked). Get the markup right and most of the accessibility work is done before you write any JavaScript.

- **Label every control.** Either \`<label for="email">Email</label><input id="email">\` or wrap the input: \`<label>Email <input></label>\`. Clicking the label then focuses the field (or toggles the checkbox), which helps mouse and touch users too.
- **Group related choices.** A set of radios or checkboxes answers one question, so put them in a \`<fieldset>\` whose \`<legend>\` asks it. Screen readers say "Plan, group" before "Free, radio button, 1 of 2".
- **Pick the right type.** \`type="email"\`, \`tel\`, \`url\` and \`number\` bring the right mobile keyboard and built-in validation; \`autocomplete="email"\` or \`"new-password"\` lets browsers and password managers fill fields correctly.
- **Link hints.** A hint paragraph is only read with the field when the input names it: \`aria-describedby="password-hint"\`.

### Worked example: from placeholder-only to labelled

\`\`\`html
<!-- before -->
<input name="email" placeholder="Email">
<!-- after -->
<label for="email">Email</label>
<input id="email" name="email" type="email" autocomplete="email" required>
\`\`\`

1. The placeholder vanished as soon as the user typed, so the field lost its question. The label stays.
2. \`for\`/\`id\` connect them: \`getByLabelText('Email')\` in a test, and "Email, edit text" in a screen reader.
3. \`type="email"\` gives the @ keyboard and a free format check; \`required\` is announced and enforced.

### Common mistakes

- Placeholders as labels, or labels that are just bold text with no \`for\`.
- \`for\` pointing at an id that does not exist (a typo, or ids changed by a component library).
- Radios with no fieldset, so "Yes" and "No" are announced without the question.
- Two inputs sharing one id, so the second label points at the first input.
`, [
  quiz({
    slug: 'quiz-radio-fieldset', tier: 'core',
    prompt: 'A form asks "Contact me by" with three radios: Email, Phone, Post. Each radio has its own `<label>`. What does adding `<fieldset><legend>Contact me by</legend>…</fieldset>` change for a screen reader user?',
    options: [
      'Nothing, because every radio already has a label of its own',
      'The radios become one Tab stop that arrow keys move through',
      'They hear the question "Contact me by" with the choices',
      'The radios become required, so one must be picked to submit',
    ],
    answer: 2,
    hints: ['A label names one radio. What names the set of them?'],
    explanation: 'Each label names one choice ("Email"); the legend names the question the group answers, and screen readers announce it when focus enters the group. Radios that share a `name` are already one Tab stop with arrow-key movement, with or without a fieldset, and a fieldset does not make anything required.',
    skills: ['forms'],
  }),
  spotEx({
    slug: 'spot-label-for-typo', title: 'The label that labels nothing',
    prompt: 'Clicking the text "Email" does not focus the field, and the screen reader announces the input as just "edit text". Which line is the bug?',
    code: code`
      <form>
        <label for="e-mail">Email</label>
        <input id="email" name="email" type="email" autocomplete="email" required>
        <label for="pw">Password</label>
        <input id="pw" name="password" type="password" autocomplete="current-password" required>
        <button>Sign in</button>
      </form>
    `,
    bugLines: [2],
    hints: ['Compare each `for` with the `id` it should match.'],
    explanation: 'Line 2 says `for="e-mail"` but the input\'s id is `email`, so the label is connected to nothing: no click-to-focus and no accessible name. Fix the `for` (or wrap the input in the label so no ids are needed). Tests that query with `getByLabelText("Email")` catch this immediately.',
    skills: ['forms'],
  }),
  ...LABELS,
]);

const ariaStates = lesson('aria-states-live', 'ARIA State and Live Regions', `
## Use ARIA for what HTML cannot say

The first rule of ARIA: **if a native element does the job, use it.** \`role="button"\` on a \`<div>\` changes what a screen reader announces and nothing else: no focus, no Enter or Space, no \`disabled\`. ARIA earns its place for **state and relationships** that HTML has no attribute for:

| Need | ARIA |
|---|---|
| A button that shows or hides a panel | \`aria-expanded="true"/"false"\` (and \`aria-controls\`) |
| A field whose value is wrong | \`aria-invalid="true"\` |
| Extra text read with a field | \`aria-describedby="hint-id error-id"\` |
| Text changes that should be read out | a live region: \`role="status"\` (polite) or \`role="alert"\` (interrupts) |

### Worked example: a live region that is actually heard

\`\`\`html
<p role="status" id="cart-status"></p>   <!-- on the page from the start, empty -->
\`\`\`
\`\`\`js
status.textContent = 'Added Mug. 1 item in cart.';
\`\`\`

1. The region exists **before** anything is announced. Screen readers start watching regions when the page loads; a region inserted together with its text is often missed.
2. Changing its \`textContent\` queues the message. \`role="status"\` waits until the user pauses.
3. \`role="alert"\` would interrupt whatever they are doing, which is right for "Your session has expired" and wrong for "Added to cart".

### aria-hidden is a sharp tool

\`aria-hidden="true"\` removes an element and everything inside it from the accessibility tree, but not from the Tab order. Hiding a container that still holds a focusable button leaves keyboard users focused on something the screen reader says does not exist.

### Common mistakes

- \`role="button"\` instead of \`<button>\`.
- Toggling a panel without updating \`aria-expanded\`.
- Creating a new \`role="alert"\` element for every message.
- \`aria-hidden="true"\` on content that contains links or buttons.
`, [
  quiz({
    slug: 'quiz-status-vs-alert', tier: 'core',
    prompt: 'A search page shows "12 results" after each search. Which markup announces the count without interrupting the user?',
    options: [
      'A `<p role="alert">` created after each search with the count',
      'An empty `<p role="status">` on the page whose text is updated',
      'A `<p aria-hidden="true">` with the count, updated as they type',
      'An `<h2>` that receives focus after every search finishes',
    ],
    answer: 1,
    hints: ['Polite or assertive? And does the region exist before the text changes?'],
    explanation: 'A status region that is already on the page is watched from the start, and `role="status"` is polite, so the count is read when the user pauses. An alert interrupts and, when created with its text inside, is often not announced at all; `aria-hidden` hides the text from assistive technology entirely; moving focus on every search yanks the user away from the search box.',
    skills: ['forms'],
  }),
  spotEx({
    slug: 'spot-aria-hidden-focusable', title: 'A button that is not there',
    prompt: 'Keyboard users can Tab onto something in the cookie banner, but their screen reader announces nothing, or "blank". Which line is the bug?',
    code: code`
      <div class="cookie-banner" aria-hidden="true">
        <p>We use cookies to keep you signed in.</p>
        <button type="button">Accept</button>
        <a href="/privacy">Privacy policy</a>
      </div>
    `,
    bugLines: [1],
    hints: ['What does `aria-hidden` remove, and what does it leave alone?'],
    explanation: '`aria-hidden="true"` on line 1 hides the banner and its button and link from the accessibility tree, but they stay focusable, so focus lands on elements the screen reader treats as absent. If the banner is visible and interactive, drop `aria-hidden`; if it should be gone, use the `hidden` attribute (or `display: none`), which removes it for everyone.',
    skills: ['forms'],
  }),
  ...ARIA,
]);

export const formMarkup = module_('form-markup', 'Accessible Form Markup', [labelsGroups, ariaStates]);

export const nativeValidation = lesson('native-validation', 'Built-in Constraint Validation', `
## The browser already validates

Before writing a validation library, look at what HTML gives you. These attributes are checked by the browser on every input:

| Attribute | Problem flag in \`input.validity\` |
|---|---|
| \`required\` | \`valueMissing\` |
| \`type="email"\`, \`type="url"\` | \`typeMismatch\` |
| \`min\`, \`max\` (numbers and dates) | \`rangeUnderflow\`, \`rangeOverflow\` |
| \`minlength\`, \`maxlength\` | \`tooShort\`, \`tooLong\` |
| \`pattern\` | \`patternMismatch\` |
| \`setCustomValidity(msg)\` | \`customError\` |

\`input.checkValidity()\` and \`form.checkValidity()\` return \`false\` while any flag is set, and \`validity.valid\` sums them up. By default the browser also blocks the submit and shows its own message bubbles. **\`<form novalidate>\`** turns off only that part: the flags still work, so you can write accessible messages yourself.

### Worked example: a rule HTML cannot express

\`\`\`js
function check() {
  const mismatch = confirm.value !== '' && confirm.value !== password.value;
  confirm.setCustomValidity(mismatch ? 'Passwords do not match' : '');
}
password.addEventListener('input', check);
confirm.addEventListener('input', check);
\`\`\`

1. \`setCustomValidity('…')\` marks the field invalid with your message; \`setCustomValidity('')\` marks it valid again. Forgetting the second call leaves the field invalid forever.
2. Both fields listen, because editing **either** one can create or fix the mismatch.
3. An empty confirmation is left to \`required\`, so the user sees one message at a time.

### Common mistakes

- Treating \`novalidate\` as "no validation" and rewriting \`required\` and email checks by hand.
- Calling \`setCustomValidity\` with a message and never clearing it.
- Assuming optional fields with a \`pattern\` reject empty values: they do not, only \`required\` does.
- Skipping server validation because the browser checks. Requests can be crafted without the page.
`, [
  quiz({
    slug: 'quiz-validity-flag', tier: 'core',
    prompt: '`<input name="age" type="number" min="18" required>` is left empty and the form is submitted. Which `validity` flag is `true`?',
    options: ['`rangeUnderflow`, since empty is below 18', '`valueMissing`, because the `required` rule fails', '`typeMismatch`, since "" is not a number', '`badInput`, since nothing could be parsed'],
    answer: 1,
    hints: ['Constraints other than `required` only look at values that exist.'],
    explanation: 'An empty value is "missing", so only `required` fires: `valueMissing` is `true`. `min` and `pattern` checks apply only to non-empty values, which is why an optional field with `min="18"` accepts an empty box. `typeMismatch` is for email and URL syntax, and `badInput` is for text the browser could not parse as a number at all.',
    skills: ['forms'],
  }),
  stepsEx({
    slug: 'worked-novalidate-flow', title: 'Native rules, your own messages', tier: 'core',
    prompt: 'A sign-up form uses `required` and `type="email"`, but the team wants accessible messages under each field instead of browser bubbles. Walk through the submit handler.',
    steps: [
      { text: 'The form gets `novalidate`, so the browser no longer blocks submit or shows bubbles. A `submit` listener runs instead.',
        question: 'Inside the listener, how do you find out whether the email field is acceptable?', options: ['Re-implement the email check with a regex', 'Read `email.validity` and `checkValidity()`', 'Nothing can tell you once novalidate is set'], answer: 1 },
      { text: 'The constraints still run: `email.validity.typeMismatch` or `valueMissing` say exactly what is wrong. Only the presentation was switched off.',
        question: 'Some fields are invalid. What should the handler do first?', options: ['Call `event.preventDefault()` first', 'Clear every field so the user can start again', 'Send the form anyway and let the server reply'], answer: 0 },
      { text: 'Stop the submit, then for each invalid field write a message from its flags, set `aria-invalid="true"` and link the message with `aria-describedby`.',
        question: 'Where should focus go once the messages are on screen?', options: ['To the submit button, ready to try again', 'To the first invalid field in document order', 'Nowhere, so the user can read the messages'], answer: 1 },
      { text: 'Focus the first invalid field (or an error summary for a long form). The server still validates everything when the corrected form is sent.' },
    ],
    hints: ['`novalidate` switches off the browser\'s UI, not its checks.'],
    explanation: 'This combination is the sweet spot: the browser keeps doing accurate, locale-aware checks for free, and your code owns the words, the ARIA wiring and the focus move.',
    skills: ['forms'],
  }),
  ...NATIVE,
]);
