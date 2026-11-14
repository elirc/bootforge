// Real-DOM core items for Accessible Forms & UX (wave 15, review B-04). Every domEx runs in jsdom with DOM
// Testing Library and is graded by role and label, so the tests check what a screen reader is given.
import { writtenEx, code } from '../_lib.mjs';
import { domEx } from '../_dom.mjs';

const explain = ({ slug, title, prompt, solution, rubric, hints = [], explanation, skills = ['forms'] }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills, difficulty: 2, tier: 'core' });

const DEFERRED = `const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
`;
// The grader's globals keep Node's own FormData, which cannot read a <form>; use the DOM's (as a browser would).
const FD = `globalThis.FormData = window.FormData;
`;

// ---------------------------------------------------------------- form-markup / labels-groups (new lesson)

export const LABELS = [
  domEx({
    slug: 'dom-build-signup', title: 'Markup a screen reader can use', tier: 'core',
    html: '<div id="root"></div>',
    prompt: [
      'Real DOM. Export `renderSignup(root)`, which puts a sign-up form into `root`. You may write it as an HTML string or build it with DOM methods. The tests find every control **by its label or role**, the way assistive technology does.',
      '- **Email**: a labelled `type="email"` input named `email`, `autocomplete="email"`, required.',
      '- **Password**: a labelled `type="password"` input named `password`, `autocomplete="new-password"`, required, whose hint text `At least 12 characters` is linked with `aria-describedby`.',
      '- **Plan**: a group named "Plan" (a `<fieldset>` with a `<legend>`) holding two radios, **Free** (checked) and **Pro**, with the same `name`.',
      '- A submit button **Create account** inside the form.',
      'Every input needs a real label. A placeholder is not one.',
    ].join('\n\n'),
    starter: code`
      export function renderSignup(root) {
        root.innerHTML = \`
          <form>
            <input name="email" placeholder="Email">
            <input name="password" placeholder="Password (at least 12 characters)">
            <p>Plan</p>
            <input type="radio" name="plan" value="free" checked> Free
            <input type="radio" name="plan" value="pro"> Pro
            <div class="btn">Create account</div>
          </form>\`;
      }
    `,
    solution: code`
      export function renderSignup(root) {
        root.innerHTML = \`
          <form>
            <label for="email">Email</label>
            <input id="email" name="email" type="email" autocomplete="email" required>
            <label for="password">Password</label>
            <input id="password" name="password" type="password" autocomplete="new-password" required aria-describedby="password-hint">
            <p id="password-hint">At least 12 characters</p>
            <fieldset>
              <legend>Plan</legend>
              <label><input type="radio" name="plan" value="free" checked> Free</label>
              <label><input type="radio" name="plan" value="pro"> Pro</label>
            </fieldset>
            <button type="submit">Create account</button>
          </form>\`;
      }
    `,
    tests: [
      { name: 'Email is a labelled email field', code: `assert.equal(typeof mod.renderSignup, 'function', 'export a function named renderSignup');
mod.renderSignup(document.querySelector('#root'));
const email = getByLabelText('Email');
assert.equal(email.type, 'email');
assert.equal(email.name, 'email');
assert.equal(email.getAttribute('autocomplete'), 'email');
assert.equal(email.required, true);` },
      { name: 'Password has its hint linked', code: `mod.renderSignup(document.querySelector('#root'));
const pw = getByLabelText('Password');
assert.equal(pw.type, 'password');
assert.equal(pw.getAttribute('autocomplete'), 'new-password');
assert.equal(pw.required, true);
const ids = (pw.getAttribute('aria-describedby') || '').split(/\\s+/).filter(Boolean);
assert.ok(ids.some((id) => document.getElementById(id)?.textContent.trim() === 'At least 12 characters'), 'aria-describedby should point at the hint');` },
      { name: 'Plan is a named group of radios', code: `mod.renderSignup(document.querySelector('#root'));
const group = getByRole('group', { name: 'Plan' });
const radios = within(group).getAllByRole('radio');
assert.equal(radios.length, 2);
assert.ok(within(group).getByRole('radio', { name: 'Free', checked: true }));
assert.ok(within(group).getByRole('radio', { name: 'Pro', checked: false }));
assert.ok(radios[0].name && radios[0].name === radios[1].name, 'radios in one group share a name');` },
      { name: 'every input has a label, not just a placeholder', code: `mod.renderSignup(document.querySelector('#root'));
const inputs = [...document.querySelectorAll('input')];
assert.equal(inputs.length, 4);
for (const input of inputs) assert.ok(input.labels.length > 0, (input.name || input.type) + ' has no <label>');` },
      { name: 'a real submit button inside the form', code: `mod.renderSignup(document.querySelector('#root'));
const button = getByRole('button', { name: 'Create account' });
assert.equal(button.type, 'submit');
assert.ok(button.closest('form'), 'the button must be inside the form');` },
    ],
    hints: ['`<label for="email">` plus `<input id="email">`, or wrap the input inside the `<label>`.', 'A `<fieldset>` whose first child is `<legend>Plan</legend>` gives the group its name.', '`aria-describedby="password-hint"` on the input and `id="password-hint"` on the hint paragraph.'],
    explanation: 'Testing Library\'s `getByLabelText` and `getByRole` compute the accessible name the same way screen readers do, so passing these tests means the markup announces itself correctly: "Email, edit text, required", "Plan, group", "Free, radio button, checked, 1 of 2". Placeholders vanish when typing starts and are not reliably read as names; `autocomplete` tokens let browsers and password managers fill the right data; the fieldset gives the radios a question to answer.',
  }),
  explain({
    slug: 'explain-placeholder-label', title: 'Explain it back: why a placeholder is not a label',
    prompt: 'In 2–3 sentences, explain why `<input placeholder="Email">` is not a substitute for a `<label>`, and what a real label gives sighted mouse users as well.',
    solution: 'The placeholder disappears as soon as the user types, so they lose the question while answering it, and it is often low contrast and inconsistently announced. A label stays visible, gives the input its accessible name for screen readers, and makes the label text a click target that focuses the field (or toggles a checkbox), which helps everyone.',
    rubric: [
      { id: 'disappears', label: 'Says the placeholder disappears once the user types (and is often low contrast).' },
      { id: 'accessible-name', label: 'Says a label provides the accessible name screen readers announce.' },
      { id: 'click-target', label: 'Mentions that clicking the label focuses or toggles the control, a benefit for all users.' },
    ],
    explanation: 'A placeholder can show an example format ("name@example.com"); the label says what the field is.',
  }),
];

// ---------------------------------------------------------------- form-markup / aria-states-live (new lesson)

const DISCLOSURE = '<button id="toggle" aria-expanded="false" aria-controls="shipping">Shipping details</button>\n<div id="shipping" hidden>\n  <p>Ships in 2 days.</p>\n  <label>Gift note <input name="note"></label>\n</div>';
const CART = '<ul>\n  <li>Mug <button data-product="Mug">Add Mug to cart</button></li>\n  <li>Tea <button data-product="Tea">Add Tea to cart</button></li>\n</ul>\n<p role="status" id="cart-status"></p>';

export const ARIA = [
  domEx({
    slug: 'dom-disclosure', title: 'A disclosure that reports its state', tier: 'core',
    html: DISCLOSURE,
    prompt: [
      'Real DOM. The page:',
      '```html\n' + DISCLOSURE + '\n```',
      'When this module loads, make the button toggle the panel: show or hide `#shipping` with `hidden`, and keep `aria-expanded` on the button in sync (`"true"` when open). Keep the button\'s name the same.',
    ].join('\n\n'),
    starter: code`
      const button = document.querySelector('#toggle');
      const panel = document.querySelector('#shipping');

      button.addEventListener('click', () => {
        panel.hidden = !panel.hidden;
      });
    `,
    solution: code`
      const button = document.querySelector('#toggle');
      const panel = document.querySelector('#shipping');

      button.addEventListener('click', () => {
        const open = button.getAttribute('aria-expanded') !== 'true';
        button.setAttribute('aria-expanded', String(open));
        panel.hidden = !open;
      });
    `,
    tests: [
      { name: 'click opens the panel and reports expanded', code: `assert.ok(getByRole('button', { name: 'Shipping details', expanded: false }));
await userEvent.click(getByRole('button', { name: 'Shipping details' }));
assert.ok(getByRole('button', { name: 'Shipping details', expanded: true }));
assert.ok(getByRole('textbox', { name: 'Gift note' }));` },
      { name: 'a second click closes it again', code: `await userEvent.click(getByRole('button', { name: 'Shipping details' }));
await userEvent.click(getByRole('button', { name: 'Shipping details' }));
assert.ok(getByRole('button', { name: 'Shipping details', expanded: false }));
assert.equal(queryByRole('textbox', { name: 'Gift note' }), null);` },
      { name: 'works from the keyboard', code: `getByRole('button', { name: 'Shipping details' }).focus();
await userEvent.keyboard('{Enter}');
assert.ok(getByRole('button', { name: 'Shipping details', expanded: true }));
await userEvent.keyboard(' ');
assert.ok(getByRole('button', { name: 'Shipping details', expanded: false }));` },
      { name: 'the panel and the attribute never disagree', code: `const panel = document.querySelector('#shipping');
for (let i = 0; i < 3; i++) {
  await userEvent.click(getByRole('button', { name: 'Shipping details' }));
  assert.equal(getByRole('button', { name: 'Shipping details' }).getAttribute('aria-expanded'), String(!panel.hidden));
}` },
    ],
    hints: ['Read the current state from `aria-expanded`, flip it, then set both the attribute and `hidden` from the one value.'],
    explanation: 'Sighted users see the panel open; screen reader users only learn it from `aria-expanded`, which the button announces as "collapsed" or "expanded". Deriving both from one boolean keeps them from drifting apart. Because the trigger is a real `<button>`, Enter and Space work with no extra code, which is the "first rule of ARIA" in action: use native elements and add ARIA only for state the element cannot express.',
  }),
  domEx({
    slug: 'dom-cart-status', title: 'Announce a change politely', tier: 'core',
    html: CART,
    prompt: [
      'Real DOM. The page:',
      '```html\n' + CART + '\n```',
      'When this module loads, wire the Add buttons: keep a count of items in the cart and, on each click, write `Added Mug. 1 item in cart.` (or `Added Tea. 2 items in cart.`) into the **existing** `role="status"` paragraph.',
      'Do not create new live regions or use `role="alert"`: a region inserted together with its text is often not announced at all, and alerts interrupt.',
    ].join('\n\n'),
    starter: code`
      let count = 0;
      document.querySelector('ul').addEventListener('click', (event) => {
        const button = event.target.closest('button[data-product]');
        if (!button) return;
        count++;
        const note = document.createElement('p');
        note.setAttribute('role', 'alert');
        note.textContent = 'Added ' + button.dataset.product;
        document.body.append(note);
      });
    `,
    solution: code`
      const status = document.querySelector('#cart-status');
      let count = 0;

      document.querySelector('ul').addEventListener('click', (event) => {
        const button = event.target.closest('button[data-product]');
        if (!button) return;
        count++;
        status.textContent = 'Added ' + button.dataset.product + '. ' + count + (count === 1 ? ' item' : ' items') + ' in cart.';
      });
    `,
    tests: [
      { name: 'the status region says what happened', code: `await userEvent.click(getByRole('button', { name: 'Add Mug to cart' }));
assert.equal(getByRole('status').textContent, 'Added Mug. 1 item in cart.');` },
      { name: 'the count grows and the plural changes', code: `await userEvent.click(getByRole('button', { name: 'Add Mug to cart' }));
await userEvent.click(getByRole('button', { name: 'Add Tea to cart' }));
assert.equal(getByRole('status').textContent, 'Added Tea. 2 items in cart.');` },
      { name: 'one existing region, no alerts', code: `const region = getByRole('status');
await userEvent.click(getByRole('button', { name: 'Add Tea to cart' }));
await userEvent.click(getByRole('button', { name: 'Add Tea to cart' }));
assert.ok(getByRole('status') === region, 'reuse the region that was on the page from the start');
assert.equal(queryAllByRole('alert').length, 0);
assert.equal(document.querySelectorAll('[role="status"], [role="alert"], [aria-live]').length, 1);` },
    ],
    hints: ['Grab `#cart-status` once and only ever change its `textContent`.'],
    explanation: 'Screen readers watch live regions that already exist and read changes to their text. `role="status"` is polite: it waits until the user pauses. Creating a fresh region with its text already inside is frequently missed, and `role="alert"` interrupts whatever the user is doing, which is right for "your session expired" but not for "added to cart".',
  }),
  explain({
    slug: 'explain-first-rule-aria', title: 'Explain it back: the first rule of ARIA',
    prompt: 'In 2–3 sentences, explain the first rule of ARIA and why `<div role="button">` is worse than `<button>`, then say what ARIA is genuinely needed for in a disclosure widget.',
    solution: 'The first rule is: if a native element has the semantics and behaviour you need, use it instead of adding ARIA. role="button" only changes what is announced; the div still is not focusable and ignores Enter and Space. ARIA earns its place for state HTML cannot express, such as aria-expanded on the disclosure button telling screen readers whether the panel is open.',
    rubric: [
      { id: 'native-first', label: 'States the rule: prefer native elements over ARIA roles.' },
      { id: 'role-is-announcement', label: 'Explains that a role changes the announcement but adds no behaviour (focus, keys).' },
      { id: 'state-needed', label: 'Names state that needs ARIA, such as `aria-expanded` (or live regions, `aria-invalid`).' },
    ],
    explanation: 'ARIA is a promise to assistive technology. Every role you add is behaviour you now owe.',
  }),
];

// ---------------------------------------------------------------- validation / native-validation (new lesson)

const SET = `const set = (label, value) => fireEvent.input(getByLabelText(label), { target: { value } });
`;
const PASSWORDS = '<form id="pw" novalidate>\n  <label>New password <input name="password" type="password" required minlength="12"></label>\n  <label>Confirm password <input name="confirm" type="password" required></label>\n  <button>Save</button>\n</form>';
const VALIDITY = '<form novalidate>\n  <label>Email <input name="email" type="email" required></label>\n  <label>Seats <input name="seats" type="number" min="1" max="10" required></label>\n  <label>Code <input name="code" pattern="[A-Z]{3}-[0-9]{3}" title="Three capitals, a dash and three digits, like ABC-123"></label>\n</form>';

export const NATIVE = [
  domEx({
    slug: 'dom-validity-messages', title: 'Messages from the validity flags', tier: 'core',
    html: VALIDITY,
    prompt: [
      'Real DOM. The form uses built-in constraints (`required`, `type="email"`, `min`/`max`, `pattern`) with `novalidate`, so the browser checks values but lets you show your own messages:',
      '```html\n' + VALIDITY + '\n```',
      'Export `messageFor(input)`, reading `input.validity` and returning the first message that applies, in this order:',
      '1. `valueMissing` → `Fill in this field`',
      '2. `typeMismatch` → `Enter an email address like name@example.com`',
      '3. `rangeUnderflow` → `Use at least ` + the `min` attribute; `rangeOverflow` → `Use at most ` + the `max` attribute',
      '4. `patternMismatch` → the input\'s `title`',
      '5. `customError` → `input.validationMessage`',
      'A valid input gives `""`.',
    ].join('\n\n'),
    starter: code`
      export function messageFor(input) {
        return input.validationMessage;
      }
    `,
    solution: code`
      export function messageFor(input) {
        const v = input.validity;
        if (v.valueMissing) return 'Fill in this field';
        if (v.typeMismatch) return 'Enter an email address like name@example.com';
        if (v.rangeUnderflow) return 'Use at least ' + input.min;
        if (v.rangeOverflow) return 'Use at most ' + input.max;
        if (v.patternMismatch) return input.title;
        if (v.customError) return input.validationMessage;
        return '';
      }
    `,
    tests: [
      { name: 'required and type', code: `assert.equal(typeof mod.messageFor, 'function', 'export a function named messageFor');
const email = getByLabelText('Email');
assert.equal(mod.messageFor(email), 'Fill in this field');
email.value = 'ada';
assert.equal(mod.messageFor(email), 'Enter an email address like name@example.com');
email.value = 'ada@example.com';
assert.equal(mod.messageFor(email), '');` },
      { name: 'number ranges use the attributes', code: `const seats = getByLabelText('Seats');
seats.value = '0';
assert.equal(mod.messageFor(seats), 'Use at least 1');
seats.value = '11';
assert.equal(mod.messageFor(seats), 'Use at most 10');
seats.max = '20';
assert.equal(mod.messageFor(seats), '');
seats.value = '';
assert.equal(mod.messageFor(seats), 'Fill in this field');` },
      { name: 'pattern uses the title; empty optional field is valid', code: `const codeBox = getByLabelText('Code');
assert.equal(mod.messageFor(codeBox), '');
codeBox.value = 'abc-123';
assert.equal(mod.messageFor(codeBox), 'Three capitals, a dash and three digits, like ABC-123');
codeBox.value = 'ABC-123';
assert.equal(mod.messageFor(codeBox), '');` },
      { name: 'custom errors pass through', code: `const email = getByLabelText('Email');
email.value = 'ada@example.com';
email.setCustomValidity('That address is already registered');
assert.equal(mod.messageFor(email), 'That address is already registered');
email.setCustomValidity('');
assert.equal(mod.messageFor(email), '');` },
    ],
    hints: ['`input.validity` has one boolean per kind of problem: `valueMissing`, `typeMismatch`, `rangeUnderflow`, …', 'Check them in the order given and return early.'],
    explanation: 'The browser already knows why a value is invalid; `validity` exposes that as flags, so your code only chooses the words. Reading `min`, `max` and `title` from the element keeps the message and the rule in one place. An optional field that is empty is valid even with a `pattern`: constraints other than `required` only apply to values that exist. The server must still check everything, because none of this runs for a crafted request.',
  }),
  domEx({
    slug: 'dom-confirm-password', title: 'A cross-field rule with setCustomValidity',
    html: PASSWORDS,
    prompt: [
      'Real DOM. The page:',
      '```html\n' + PASSWORDS + '\n```',
      'When this module loads, keep **Confirm password** invalid while it does not match: on every `input` event of **either** field, call `setCustomValidity("Passwords do not match")` on the confirm field when it is non-empty and differs from the password, and `setCustomValidity("")` otherwise (an empty confirm field is left to `required`).',
    ].join('\n\n'),
    starter: code`
      const form = document.querySelector('#pw');
      const confirm = form.elements.confirm;

      confirm.addEventListener('input', () => {
        confirm.setCustomValidity(confirm.value !== form.elements.password.value ? 'Passwords do not match' : '');
      });
    `,
    solution: code`
      const form = document.querySelector('#pw');
      const password = form.elements.password;
      const confirm = form.elements.confirm;

      function check() {
        const mismatch = confirm.value !== '' && confirm.value !== password.value;
        confirm.setCustomValidity(mismatch ? 'Passwords do not match' : '');
      }

      password.addEventListener('input', check);
      confirm.addEventListener('input', check);
    `,
    tests: [
      { name: 'a mismatch makes the form invalid', code: SET + `set('New password', 'horse-battery');
set('Confirm password', 'horse');
const confirm = getByLabelText('Confirm password');
assert.equal(confirm.validity.customError, true);
assert.equal(confirm.validationMessage, 'Passwords do not match');
assert.equal(document.querySelector('#pw').checkValidity(), false);` },
      { name: 'a match clears the custom error', code: SET + `set('New password', 'horse-battery');
set('Confirm password', 'horse');
await userEvent.type(getByLabelText('Confirm password'), '-battery');
assert.equal(getByLabelText('Confirm password').validity.customError, false);
assert.equal(document.querySelector('#pw').checkValidity(), true);` },
      { name: 'changing the password later re-checks the confirmation', code: SET + `set('New password', 'horse-battery');
set('Confirm password', 'horse-battery');
assert.equal(getByLabelText('Confirm password').validity.customError, false);
await userEvent.type(getByLabelText('New password'), '!');
assert.equal(getByLabelText('Confirm password').validity.customError, true);` },
      { name: 'an empty confirmation is left to required', code: SET + `set('New password', 'horse-battery');
set('Confirm password', 'x');
set('Confirm password', '');
const confirm = getByLabelText('Confirm password');
assert.equal(confirm.validity.customError, false);
assert.equal(confirm.validity.valueMissing, true);` },
    ],
    hints: ['Write one `check()` function and call it from both fields\' `input` listeners.', '`setCustomValidity("")` is how you mark the field valid again.'],
    explanation: '`setCustomValidity` plugs a rule the browser cannot express (two fields must match) into the same validity system as `required` and `pattern`, so `checkValidity()`, the `:invalid` selector and your own message code all see it. Forgetting to listen on the first field is the classic bug: the user fixes the password, the confirmation now matches, and the form still refuses to submit (or the reverse).',
  }),
  explain({
    slug: 'explain-novalidate', title: 'Explain it back: novalidate is not "no validation"',
    prompt: 'In 2–3 sentences, explain what `<form novalidate>` turns off and what it keeps, and why the server must validate anyway.',
    solution: 'novalidate only stops the browser from blocking submit and showing its own bubbles; the constraints still run, so input.validity and checkValidity() keep working and you can show your own accessible messages. The server must still validate because anything in the browser can be bypassed: a crafted request never runs the page at all.',
    rubric: [
      { id: 'turns-off', label: 'Says novalidate turns off the browser\'s submit blocking and built-in error bubbles.' },
      { id: 'keeps-validity', label: 'Says `validity` / `checkValidity()` still work, so custom messages can use them.' },
      { id: 'server', label: 'Says server-side validation is still required because client checks can be bypassed.' },
    ],
    explanation: 'Built-in constraints are free, accurate and keyboard friendly; `novalidate` lets you keep them and own the presentation.',
  }),
];

// ---------------------------------------------------------------- form-state / state-shape

const PROFILE = '<form id="profile">\n  <label>Name <input name="name" value="Ada"></label>\n  <label>Age <input name="age" type="number" value="36"></label>\n  <fieldset><legend>Topics</legend>\n    <label><input type="checkbox" name="topics" value="js" checked> JavaScript</label>\n    <label><input type="checkbox" name="topics" value="css"> CSS</label>\n    <label><input type="checkbox" name="topics" value="sql" checked> SQL</label>\n  </fieldset>\n  <label><input type="checkbox" name="newsletter"> Newsletter</label>\n  <label>Plan <select name="plan"><option value="free">Free</option><option value="pro" selected>Pro</option></select></label>\n</form>';

export const SHAPE = [
  domEx({
    slug: 'dom-read-form', title: 'Read a real form with FormData', tier: 'core',
    html: PROFILE,
    prompt: [
      'Real DOM. The form:',
      '```html\n' + PROFILE + '\n```',
      'Export `readForm(form)`. Use `new FormData(form)` and return `{ name, age, topics, newsletter, plan }`:',
      '- `name`: the trimmed string;',
      '- `age`: a number, or `null` when the box is empty;',
      '- `topics`: an array of **every** checked value (in document order);',
      '- `newsletter`: a boolean (an unchecked box is simply missing from the form data);',
      '- `plan`: the selected option\'s value.',
    ].join('\n\n'),
    starter: code`
      export function readForm(form) {
        return Object.fromEntries(new FormData(form));
      }
    `,
    solution: code`
      export function readForm(form) {
        const data = new FormData(form);
        const age = data.get('age');
        return {
          name: String(data.get('name') ?? '').trim(),
          age: age === '' || age === null ? null : Number(age),
          topics: data.getAll('topics'),
          newsletter: data.has('newsletter'),
          plan: data.get('plan'),
        };
      }
    `,
    tests: [
      { name: 'reads the initial values with real types', code: FD + `assert.equal(typeof mod.readForm, 'function', 'export a function named readForm');
assert.deepStrictEqual(mod.readForm(document.querySelector('#profile')), { name: 'Ada', age: 36, topics: ['js', 'sql'], newsletter: false, plan: 'pro' });` },
      { name: 'an empty number box is null, not 0', code: FD + `await userEvent.clear(getByLabelText('Age'));
assert.equal(mod.readForm(document.querySelector('#profile')).age, null);` },
      { name: 'checkbox groups give every checked value; single boxes give booleans', code: FD + `await userEvent.click(getByLabelText('CSS'));
await userEvent.click(getByLabelText('Newsletter'));
const v = mod.readForm(document.querySelector('#profile'));
assert.deepStrictEqual(v.topics, ['js', 'css', 'sql']);
assert.equal(v.newsletter, true);
await userEvent.click(getByLabelText('JavaScript'));
await userEvent.click(getByLabelText('CSS'));
await userEvent.click(getByLabelText('SQL'));
assert.deepStrictEqual(mod.readForm(document.querySelector('#profile')).topics, []);` },
      { name: 'trims the name and follows the select', code: FD + `const name = getByLabelText('Name');
await userEvent.clear(name);
await userEvent.type(name, '  Lin  ');
await userEvent.selectOptions(getByLabelText('Plan'), 'free');
await userEvent.clear(getByLabelText('Age'));
await userEvent.type(getByLabelText('Age'), '7');
const v = mod.readForm(document.querySelector('#profile'));
assert.equal(v.name, 'Lin');
assert.equal(v.plan, 'free');
assert.equal(v.age, 7);` },
    ],
    hints: ['`data.getAll("topics")` returns every value for a repeated name; `data.get` returns only the first.', 'An unchecked checkbox contributes nothing, so `data.has("newsletter")` is the boolean.', 'Every value from FormData is a string: convert `age` yourself.'],
    explanation: '`FormData` reads exactly what the browser would submit: every value is a string, a repeated name (a checkbox group) appears once per checked box, and unchecked boxes are absent. `Object.fromEntries` keeps only the last value for a repeated name, which silently drops topics. Coercing in one function at the edge means the rest of the app sees real numbers, arrays and booleans.',
  }),
  explain({
    slug: 'explain-strings-at-edge', title: 'Explain it back: coerce at the edge',
    prompt: 'In 2–3 sentences, explain why every value read from a form is a string (or missing), what goes wrong if `Number("")` is used for an empty age, and where the conversion belongs.',
    solution: 'Forms submit text, so input.value and FormData give strings even for type="number", and an unchecked box gives nothing. Number("") is 0, so an unanswered age silently becomes a real answer of zero. Convert once, in the function that reads the form, mapping empty to null, so the rest of the code only sees real types.',
    rubric: [
      { id: 'strings', label: 'Says form values arrive as strings (or are absent for unchecked boxes).' },
      { id: 'empty-zero', label: 'Says `Number("")` is 0, turning "not answered" into a value.' },
      { id: 'one-place', label: 'Says to coerce in one place at the edge, with empty mapped to `null`.' },
    ],
    explanation: 'Coercion bugs hide because the wrong value has the right type.',
  }),
];

// ---------------------------------------------------------------- form-state / form-reducer

export const REDUCER = [
  explain({
    slug: 'explain-touched-dirty', title: 'Explain it back: touched, dirty, submitted',
    prompt: 'In 2–3 sentences, explain the difference between a field being touched and being dirty, and why errors are usually shown only once a field is touched or a submit was attempted.',
    solution: 'Touched means the user has visited and left the field (blur); dirty means its value differs from the initial value. Showing errors before either is true scolds people for fields they have not reached yet, so errors appear after blur or after the first submit attempt, and from then on update live as the user fixes them.',
    rubric: [
      { id: 'touched', label: 'Defines touched as visited and left (blur), independent of the value.' },
      { id: 'dirty', label: 'Defines dirty as the value differing from the initial value.' },
      { id: 'timing', label: 'Explains showing errors after blur or a submit attempt, then live, to avoid premature errors.' },
    ],
    explanation: 'Meta state is what turns "valid or not" into "what should the user see right now".',
  }),
];

// ---------------------------------------------------------------- validation / rule-combinators and schemas

export const RULES = [
  explain({
    slug: 'explain-empty-passes', title: 'Explain it back: empty passes every rule but required',
    prompt: 'In 2–3 sentences, explain why rules such as `minLength(3)` or `email()` should return "no error" for an empty value, and what that buys when you compose rules.',
    solution: 'Emptiness is a separate question owned by required. If every rule also failed on an empty value, an optional field would always be invalid and a required one would show several errors at once. Letting other rules pass on empty means compose(required, minLength(3)) reports one clear message, and the same minLength works for optional fields.',
    rubric: [
      { id: 'required-owns-empty', label: 'Says only `required` decides about empty values.' },
      { id: 'optional-fields', label: 'Explains that otherwise optional fields could never be valid (or errors pile up).' },
      { id: 'composition', label: 'Says this makes rules reusable and composed messages clear (one error at a time).' },
    ],
    explanation: 'Small rules with one job compose; rules that each re-check emptiness fight each other.',
  }),
];

export const SCHEMAS = [
  explain({
    slug: 'explain-parse-dont-validate', title: 'Explain it back: parse, don\'t just validate',
    prompt: 'In 2–3 sentences, explain the difference between a validator that returns `true`/`false` and a parser that returns `{ ok, value }` or issues with paths, and why the parser is better for a form.',
    solution: 'A boolean validator says something is wrong but not what or where, and the code still uses the raw, untyped input afterwards. A parser returns either a clean, typed value (trimmed strings, numbers, defaults applied) or a list of issues with paths like items.2.qty, so the form can put each message on the right field and the rest of the app only handles parsed data.',
    rubric: [
      { id: 'boolean-limits', label: 'Says a boolean gives no message or location and leaves raw input in use.' },
      { id: 'clean-value', label: 'Says the parser returns a cleaned or typed value on success.' },
      { id: 'issue-paths', label: 'Says issues carry paths so messages can be attached to the right fields.' },
    ],
    explanation: 'Libraries such as Zod and Valibot follow this shape; the hand-built version here shows why.',
  }),
];

// ---------------------------------------------------------------- error-ux / message-design

export const MESSAGES = [
  explain({
    slug: 'explain-good-message', title: 'Explain it back: an error message people can act on',
    prompt: 'Rewrite "Invalid input" for a date-of-birth field, then in 2–3 sentences explain what makes your version better and when it should first appear.',
    solution: 'Better: "Enter your date of birth as DD/MM/YYYY, for example 07/03/1990." It says which field, what is expected and gives an example, in plain words without blame or codes. It should appear after the user leaves the field or submits, not while they are still typing, and disappear as soon as the value is fixed.',
    rubric: [
      { id: 'specific', label: 'The rewrite names the field and the expected format, ideally with an example.' },
      { id: 'tone', label: 'Avoids blame, jargon and error codes.' },
      { id: 'timing', label: 'Says when it appears (blur or submit) and that it clears when fixed.' },
    ],
    explanation: 'An error message is instructions. If the user cannot act on it, it is only a complaint.',
  }),
];

// ---------------------------------------------------------------- error-ux / accessible-errors

const SIGNUP = '<form id="signup" novalidate>\n  <div id="summary" tabindex="-1" hidden></div>\n  <label for="email">Email</label>\n  <input id="email" name="email" aria-describedby="email-hint">\n  <p id="email-hint">We only use it for receipts.</p>\n  <label for="password">Password</label>\n  <input id="password" name="password" type="password">\n  <button>Create account</button>\n</form>';

export const ACCESSIBLE = [
  domEx({
    slug: 'dom-wire-errors', title: 'Errors a screen reader announces', tier: 'core',
    html: SIGNUP,
    prompt: [
      'Real DOM. The form:',
      '```html\n' + SIGNUP + '\n```',
      'Export `showErrors(form, errors)`; `errors` maps field names to messages, e.g. `{ email: "Enter an email address like name@example.com" }`. It is called after every validation run, so it must also clear what is fixed. For each input, in document order:',
      '- **with an error**: `aria-invalid="true"`, a `<p id="<name>-error">` holding the message right after the input, and that id **added** to `aria-describedby` without losing existing ids (the email hint);',
      '- **without one**: no `aria-invalid`, no error paragraph, and its id removed from `aria-describedby`.',
      'Then the summary: with errors, unhide `#summary`, fill it with `<h2>There is 1 problem</h2>` (or `There are N problems`) and a list of links `<a href="#email">Email: message</a>` (label text, colon, message), and move focus to it. With no errors, hide and empty it.',
    ].join('\n\n'),
    starter: code`
      export function showErrors(form, errors) {
        for (const [name, message] of Object.entries(errors)) {
          const input = form.querySelector('[name="' + name + '"]');
          const p = document.createElement('p');
          p.id = name + '-error';
          p.textContent = message;
          input.after(p);
          input.setAttribute('aria-describedby', p.id);
        }
      }
    `,
    solution: code`
      export function showErrors(form, errors) {
        const problems = [];
        for (const input of form.querySelectorAll('input[name]')) {
          const id = input.name + '-error';
          form.querySelector('#' + id)?.remove();
          const tokens = (input.getAttribute('aria-describedby') || '').split(/\\s+/).filter((t) => t && t !== id);
          const message = errors[input.name];
          if (message) {
            const p = document.createElement('p');
            p.id = id;
            p.textContent = message;
            input.after(p);
            tokens.push(id);
            input.setAttribute('aria-invalid', 'true');
            problems.push({ input, message });
          } else {
            input.removeAttribute('aria-invalid');
          }
          if (tokens.length) input.setAttribute('aria-describedby', tokens.join(' '));
          else input.removeAttribute('aria-describedby');
        }

        const summary = form.querySelector('#summary');
        if (!problems.length) {
          summary.hidden = true;
          summary.replaceChildren();
          return;
        }
        const heading = document.createElement('h2');
        heading.textContent = problems.length === 1 ? 'There is 1 problem' : 'There are ' + problems.length + ' problems';
        const list = document.createElement('ul');
        for (const { input, message } of problems) {
          const link = document.createElement('a');
          link.href = '#' + input.id;
          link.textContent = form.querySelector('label[for="' + input.id + '"]').textContent + ': ' + message;
          const item = document.createElement('li');
          item.append(link);
          list.append(item);
        }
        summary.replaceChildren(heading, list);
        summary.hidden = false;
        summary.focus();
      }
    `,
    tests: [
      { name: 'the error is read with the field, after the hint', code: `assert.equal(typeof mod.showErrors, 'function', 'export a function named showErrors');
mod.showErrors(document.querySelector('#signup'), { email: 'Enter an email address like name@example.com' });
const email = getByRole('textbox', { name: 'Email', description: 'We only use it for receipts. Enter an email address like name@example.com' });
assert.equal(email.getAttribute('aria-invalid'), 'true');` },
      { name: 'fixed fields are cleared, hints kept', code: `const form = document.querySelector('#signup');
mod.showErrors(form, { email: 'Enter an email address like name@example.com', password: 'Use at least 12 characters' });
mod.showErrors(form, { password: 'Use at least 12 characters' });
const email = getByLabelText('Email');
assert.equal(email.getAttribute('aria-invalid'), null);
assert.equal(email.getAttribute('aria-describedby'), 'email-hint');
assert.equal(document.querySelector('#email-error'), null);
const pw = getByLabelText('Password');
assert.equal(pw.getAttribute('aria-invalid'), 'true');
assert.equal(pw.getAttribute('aria-describedby'), 'password-error');
assert.equal(document.querySelector('#password-error').textContent, 'Use at least 12 characters');` },
      { name: 'running twice does not duplicate anything', code: `const form = document.querySelector('#signup');
mod.showErrors(form, { email: 'First message' });
mod.showErrors(form, { email: 'Second message' });
assert.equal(getByLabelText('Email').getAttribute('aria-describedby'), 'email-hint email-error');
assert.equal(document.querySelectorAll('#email-error').length, 1);
assert.equal(document.querySelector('#email-error').textContent, 'Second message');` },
      { name: 'the summary lists links in document order and takes focus', code: `const form = document.querySelector('#signup');
mod.showErrors(form, { password: 'Use at least 12 characters', email: 'Enter an email address' });
const summary = document.querySelector('#summary');
assert.equal(summary.hidden, false);
assert.ok(document.activeElement === summary, 'focus moves to the summary');
assert.equal(within(summary).getByRole('heading').textContent, 'There are 2 problems');
const links = within(summary).getAllByRole('link');
assert.deepStrictEqual(links.map((a) => a.textContent), ['Email: Enter an email address', 'Password: Use at least 12 characters']);
assert.equal(links[0].getAttribute('href'), '#email');` },
      { name: 'one problem, then none', code: `const form = document.querySelector('#signup');
mod.showErrors(form, { email: 'Enter an email address' });
assert.equal(within(document.querySelector('#summary')).getByRole('heading').textContent, 'There is 1 problem');
mod.showErrors(form, {});
assert.equal(document.querySelector('#summary').hidden, true);
assert.equal(document.querySelector('#summary').children.length, 0);
assert.equal(getByLabelText('Email').getAttribute('aria-describedby'), 'email-hint');` },
    ],
    hints: ['Treat `aria-describedby` as a list: split on spaces, drop the error id, add it back only if there is an error.', 'Remove any old `#name-error` paragraph first, then add a fresh one when needed; that makes repeated calls safe.', 'Loop over `form.querySelectorAll("input[name]")` for document order, not over `Object.keys(errors)`.'],
    explanation: 'The description test reads the field the way a screen reader does: "Email, edit text, invalid entry, We only use it for receipts. Enter an email address…". Merging into `aria-describedby` keeps the hint; replacing it would silence the hint exactly when the user needs it. Rebuilding from a clean state on every call makes the function idempotent, and walking inputs in document order makes the summary and focus follow the page, not the order the validator happened to report.',
  }),
  explain({
    slug: 'explain-error-summary', title: 'Explain it back: summary or first field?',
    prompt: 'In 2–3 sentences, explain where focus should go after a failed submit of a long form, and why a red border plus moving focus to nothing is not enough.',
    solution: 'Move focus to an error summary at the top that says how many problems there are and links to each field, or, for a short form, to the first invalid field in document order. Colour alone is invisible to screen reader users and unclear to colour-blind users, and without moving focus a keyboard user does not even learn that the submit failed.',
    rubric: [
      { id: 'focus-target', label: 'Names a focus target: the summary with links, or the first invalid field in document order.' },
      { id: 'colour-not-enough', label: 'Explains that colour alone is not perceivable by everyone (text and aria-invalid are needed).' },
      { id: 'learn-it-failed', label: 'Says that without a focus move, keyboard and screen reader users may not know the submit failed.' },
    ],
    explanation: 'The GOV.UK error summary pattern is the well-tested reference for this.',
  }),
];

// ---------------------------------------------------------------- async-validation / async-checks

const USERNAME = '<label for="username">Username</label>\n<input id="username" name="username" aria-describedby="username-status">\n<p id="username-status" role="status"></p>';

export const ASYNC = [
  domEx({
    slug: 'dom-username-check', title: 'Live availability check, latest wins', tier: 'core',
    html: USERNAME,
    prompt: [
      'Real DOM. The page:',
      '```html\n' + USERNAME + '\n```',
      'Export `mount({ checkName })`; `checkName(name)` returns a promise of `true` (available) or `false` (taken). On every `input` event, with `name` = the trimmed value:',
      '- empty: clear the status; 1–2 characters: `Use at least 3 characters`. Do not call `checkName` for either.',
      '- otherwise set `Checking…` and call `checkName(name)`. When it resolves, **only if no newer input happened since**, write `<name> is available` or `<name> is taken`; when it rejects, `Could not check right now`.',
      '- `aria-invalid="true"` on the input only while the latest answer says taken.',
    ].join('\n\n'),
    starter: code`
      export function mount({ checkName }) {
        const input = document.querySelector('#username');
        const status = document.querySelector('#username-status');
        input.addEventListener('input', async () => {
          const name = input.value.trim();
          status.textContent = 'Checking…';
          const ok = await checkName(name);
          status.textContent = name + (ok ? ' is available' : ' is taken');
        });
      }
    `,
    solution: code`
      export function mount({ checkName }) {
        const input = document.querySelector('#username');
        const status = document.querySelector('#username-status');
        let latest = 0;

        input.addEventListener('input', async () => {
          const ticket = ++latest;
          const name = input.value.trim();
          input.removeAttribute('aria-invalid');
          if (name.length === 0) { status.textContent = ''; return; }
          if (name.length < 3) { status.textContent = 'Use at least 3 characters'; return; }
          status.textContent = 'Checking…';
          try {
            const available = await checkName(name);
            if (ticket !== latest) return;
            status.textContent = name + (available ? ' is available' : ' is taken');
            if (!available) input.setAttribute('aria-invalid', 'true');
          } catch {
            if (ticket === latest) status.textContent = 'Could not check right now';
          }
        });
      }
    `,
    tests: [
      { name: 'short names are not sent', code: DEFERRED + `assert.equal(typeof mod.mount, 'function', 'export a function named mount');
const calls = [];
mod.mount({ checkName: (n) => { calls.push(n); return deferred().promise; } });
fireEvent.input(getByLabelText('Username'), { target: { value: 'ad' } });
assert.equal(getByRole('status').textContent, 'Use at least 3 characters');
fireEvent.input(getByLabelText('Username'), { target: { value: '  ' } });
assert.equal(getByRole('status').textContent, '');
assert.deepStrictEqual(calls, []);` },
      { name: 'available and taken, announced with the field', code: DEFERRED + `const pending = [];
mod.mount({ checkName: (n) => { const d = deferred(); pending.push(d); return d.promise; } });
fireEvent.input(getByLabelText('Username'), { target: { value: ' ada ' } });
assert.equal(getByRole('status').textContent, 'Checking…');
pending[0].resolve(false);
await waitFor(() => assert.equal(getByRole('status').textContent, 'ada is taken'));
assert.ok(getByRole('textbox', { name: 'Username', description: 'ada is taken' }));
assert.equal(getByLabelText('Username').getAttribute('aria-invalid'), 'true');
fireEvent.input(getByLabelText('Username'), { target: { value: 'ada_l' } });
pending[1].resolve(true);
await waitFor(() => assert.equal(getByRole('status').textContent, 'ada_l is available'));
assert.equal(getByLabelText('Username').getAttribute('aria-invalid'), null);` },
      { name: 'a stale answer never overwrites the latest', code: DEFERRED + `const pending = {};
mod.mount({ checkName: (n) => { pending[n] = deferred(); return pending[n].promise; } });
fireEvent.input(getByLabelText('Username'), { target: { value: 'adam' } });
fireEvent.input(getByLabelText('Username'), { target: { value: 'ada' } });
pending.ada.resolve(false);
await waitFor(() => assert.equal(getByRole('status').textContent, 'ada is taken'));
pending.adam.resolve(true);
await flush();
await flush();
assert.equal(getByRole('status').textContent, 'ada is taken');
assert.equal(getByLabelText('Username').getAttribute('aria-invalid'), 'true');` },
      { name: 'a stale answer is ignored even after the field was shortened', code: DEFERRED + `const pending = [];
mod.mount({ checkName: () => { const d = deferred(); pending.push(d); return d.promise; } });
fireEvent.input(getByLabelText('Username'), { target: { value: 'adam' } });
fireEvent.input(getByLabelText('Username'), { target: { value: 'ad' } });
pending[0].resolve(false);
await flush();
await flush();
assert.equal(getByRole('status').textContent, 'Use at least 3 characters');
assert.equal(getByLabelText('Username').getAttribute('aria-invalid'), null);` },
      { name: 'a failed check says so', code: DEFERRED + `const pending = [];
mod.mount({ checkName: () => { const d = deferred(); pending.push(d); return d.promise; } });
fireEvent.input(getByLabelText('Username'), { target: { value: 'grace' } });
pending[0].reject(new Error('network'));
await waitFor(() => assert.equal(getByRole('status').textContent, 'Could not check right now'));` },
    ],
    hints: ['Increment a counter on every input and remember its value in the handler; after `await`, bail out if the counter moved on.', 'The short-name branches must also bump the counter, or an older answer can land after them.'],
    explanation: 'Responses arrive in whatever order the network delivers them, so "the last response wins" is not "the latest question wins". A request ticket (or an AbortController per request) ties each answer to the input that asked it. The status paragraph is both a live region and the input\'s description, so the result is announced once and read again whenever the field is focused.',
    skills: ['forms', 'async-control-flow'],
  }),
  explain({
    slug: 'explain-latest-wins', title: 'Explain it back: why the last response is not the right one',
    prompt: 'In 2–3 sentences, explain how a username field can end up saying "adam is available" while the box contains "ada", and one way to prevent it.',
    solution: 'Each keystroke starts a request, and the network can answer them out of order: the check for "ada" can return before the slower one for "adam", and then the stale "adam" answer overwrites it. Prevent it by giving each request a ticket number and ignoring answers whose ticket is not the latest, or by aborting the previous request with an AbortController.',
    rubric: [
      { id: 'out-of-order', label: 'Explains that responses can arrive out of order, so an older one lands last.' },
      { id: 'ticket-or-abort', label: 'Gives a fix: a request counter/ticket check, or aborting superseded requests.' },
      { id: 'debounce-not-enough', label: 'Notes that debouncing alone reduces but does not remove the race (optional but strong).' },
    ],
    explanation: 'Debounce cuts the number of requests; only a ticket or abort makes the result correct.',
    skills: ['forms', 'async-control-flow'],
  }),
];

// ---------------------------------------------------------------- async-validation / server-errors

const PROFILE_FORM = '<form id="profile" novalidate>\n  <p id="form-error" role="alert"></p>\n  <p id="saved" role="status"></p>\n  <label for="email">Email</label>\n  <input id="email" name="email">\n  <p id="email-error"></p>\n  <label for="handle">Handle</label>\n  <input id="handle" name="handle">\n  <p id="handle-error"></p>\n  <button>Save</button>\n</form>';

export const SERVER = [
  domEx({
    slug: 'dom-server-errors', title: 'Put server errors on the right fields', tier: 'core',
    html: PROFILE_FORM,
    prompt: [
      'Real DOM. The form:',
      '```html\n' + PROFILE_FORM + '\n```',
      'Export `mount(form, { save })`. On submit, prevent the page load, clear the previous errors and messages, and call `save({ email, handle })`, which resolves to `{ status, body }` (or rejects on a network failure).',
      '- **200 or 201**: write `Saved` into `#saved`.',
      '- **422**: `body.errors` is a list of `{ field, message }`. For a known field, write the message into `#<field>-error`, set `aria-invalid="true"` and `aria-describedby="<field>-error"` on its input. Messages for unknown fields go into `#form-error` (joined with a space). Then focus the **first invalid input in document order**.',
      '- **anything else, or a rejection**: `#form-error` says `Something went wrong. Your changes are still here, so try again.`',
      'Never clear what the user typed.',
    ].join('\n\n'),
    starter: code`
      export function mount(form, { save }) {
        form.addEventListener('submit', async (event) => {
          event.preventDefault();
          const { status, body } = await save(Object.fromEntries(new FormData(form)));
          if (status === 422) {
            for (const e of body.errors) form.querySelector('#' + e.field + '-error').textContent = e.message;
          }
          form.reset();
        });
      }
    `,
    solution: code`
      const GENERIC = 'Something went wrong. Your changes are still here, so try again.';

      export function mount(form, { save }) {
        const formError = form.querySelector('#form-error');
        const saved = form.querySelector('#saved');
        const inputs = [...form.querySelectorAll('input[name]')];

        form.addEventListener('submit', async (event) => {
          event.preventDefault();
          for (const input of inputs) {
            input.removeAttribute('aria-invalid');
            input.removeAttribute('aria-describedby');
            form.querySelector('#' + input.name + '-error').textContent = '';
          }
          formError.textContent = '';
          saved.textContent = '';

          let response;
          try {
            response = await save(Object.fromEntries(new FormData(form)));
          } catch {
            formError.textContent = GENERIC;
            return;
          }
          const { status, body } = response;
          if (status === 200 || status === 201) {
            saved.textContent = 'Saved';
            return;
          }
          if (status !== 422) {
            formError.textContent = GENERIC;
            return;
          }
          const unknown = [];
          for (const { field, message } of body.errors) {
            const input = inputs.find((i) => i.name === field);
            if (!input) { unknown.push(message); continue; }
            input.setAttribute('aria-invalid', 'true');
            input.setAttribute('aria-describedby', field + '-error');
            form.querySelector('#' + field + '-error').textContent = message;
          }
          formError.textContent = unknown.join(' ');
          inputs.find((i) => i.getAttribute('aria-invalid') === 'true')?.focus();
        });
      }
    `,
    tests: [
      { name: 'sends the values and reports success', code: FD + `assert.equal(typeof mod.mount, 'function', 'export a function named mount');
const sent = [];
mod.mount(document.querySelector('#profile'), { save: async (v) => { sent.push(v); return { status: 200, body: {} }; } });
await userEvent.type(getByLabelText('Email'), 'ada@example.com');
await userEvent.type(getByLabelText('Handle'), 'ada');
await userEvent.click(getByRole('button', { name: 'Save' }));
await waitFor(() => assert.equal(getByRole('status').textContent, 'Saved'));
assert.deepStrictEqual(sent, [{ email: 'ada@example.com', handle: 'ada' }]);` },
      { name: '422 errors land on their fields, focus follows the page', code: FD + `mod.mount(document.querySelector('#profile'), { save: async () => ({ status: 422, body: { errors: [{ field: 'handle', message: 'That handle is taken' }, { field: 'email', message: 'Already registered' }] } }) });
await userEvent.type(getByLabelText('Email'), 'ada@example.com');
await userEvent.type(getByLabelText('Handle'), 'ada');
await userEvent.click(getByRole('button', { name: 'Save' }));
await waitFor(() => assert.ok(getByRole('textbox', { name: 'Handle', description: 'That handle is taken' })));
assert.ok(getByRole('textbox', { name: 'Email', description: 'Already registered' }));
assert.equal(getByLabelText('Email').getAttribute('aria-invalid'), 'true');
assert.ok(document.activeElement === getByLabelText('Email'), 'focus the first invalid field in document order');
assert.equal(getByLabelText('Email').value, 'ada@example.com', 'keep what the user typed');` },
      { name: 'errors for unknown fields go to the form message', code: FD + `mod.mount(document.querySelector('#profile'), { save: async () => ({ status: 422, body: { errors: [{ field: 'plan', message: 'Your plan does not allow this.' }] } }) });
await userEvent.click(getByRole('button', { name: 'Save' }));
await waitFor(() => assert.equal(getByRole('alert').textContent, 'Your plan does not allow this.'));` },
      { name: 'a second submit clears the old errors', code: FD + `let reply = { status: 422, body: { errors: [{ field: 'email', message: 'Already registered' }] } };
mod.mount(document.querySelector('#profile'), { save: async () => reply });
await userEvent.click(getByRole('button', { name: 'Save' }));
await waitFor(() => assert.equal(getByLabelText('Email').getAttribute('aria-invalid'), 'true'));
reply = { status: 201, body: {} };
await userEvent.click(getByRole('button', { name: 'Save' }));
await waitFor(() => assert.equal(getByRole('status').textContent, 'Saved'));
assert.equal(getByLabelText('Email').getAttribute('aria-invalid'), null);
assert.equal(document.querySelector('#email-error').textContent, '');` },
      { name: 'server and network failures keep the values', code: FD + `let fail = 'status';
mod.mount(document.querySelector('#profile'), { save: async () => { if (fail === 'network') throw new TypeError('Failed to fetch'); return { status: 503, body: {} }; } });
await userEvent.type(getByLabelText('Handle'), 'ada');
await userEvent.click(getByRole('button', { name: 'Save' }));
await waitFor(() => assert.equal(getByRole('alert').textContent, 'Something went wrong. Your changes are still here, so try again.'));
fail = 'network';
document.querySelector('#form-error').textContent = '';
await userEvent.click(getByRole('button', { name: 'Save' }));
await waitFor(() => assert.equal(getByRole('alert').textContent, 'Something went wrong. Your changes are still here, so try again.'));
assert.equal(getByLabelText('Handle').value, 'ada');` },
    ],
    hints: ['Reset the error state at the start of every submit, then apply what this response says.', 'Look fields up among the form\'s inputs; anything you cannot place goes into `#form-error`.', 'For focus, walk the inputs in page order and take the first with `aria-invalid="true"`.'],
    explanation: 'The server is the final judge (uniqueness, permissions, rules the client does not know), so its 422 has to land where the client\'s own errors would: on the field, wired for assistive technology, with focus moved by page order. Messages that do not belong to a field still need a home. And a failed save must never cost the user their typing: `form.reset()` after an error is the most frustrating bug in form UX.',
  }),
  explain({
    slug: 'explain-server-decides', title: 'Explain it back: the server always decides',
    prompt: 'In 2–3 sentences, explain why a form that validates every field on the client still needs to handle a 422 from the server, with one example of a rule only the server can check.',
    solution: 'Client checks are a convenience: they can be bypassed and they cannot see data they do not have, so the server must validate again and may still reject the request. Uniqueness is the classic example: only the server knows whether the email is already registered at the moment of saving. The form must map those errors onto its fields like its own and keep the user\'s values.',
    rubric: [
      { id: 'bypass', label: 'Says client validation can be bypassed, so the server re-validates.' },
      { id: 'server-only-rule', label: 'Gives a server-only rule (uniqueness, permissions, stock, race with another user).' },
      { id: 'map-and-keep', label: 'Says the form maps server errors to fields and keeps the entered values.' },
    ],
    explanation: 'Write the 422 handling first; the client checks are the optimisation.',
  }),
];

// ---------------------------------------------------------------- submission-wizards / submission-states

const ORDER = '<form id="order">\n  <label>Quantity <input name="qty" type="number" value="1"></label>\n  <button type="submit">Place order</button>\n  <p role="status" id="status"></p>\n</form>';

export const SUBMISSION = [
  domEx({
    slug: 'dom-guarded-submit', title: 'One order per click, however fast', tier: 'core',
    html: ORDER,
    prompt: [
      'Real DOM. The form:',
      '```html\n' + ORDER + '\n```',
      'Export `mount(form, { submit })`; `submit({ qty })` returns a promise. On a form submit (prevent the page load):',
      '- If a submission is already in flight, ignore this one. Guard in code: a disabled button does not stop Enter in a field or a script calling `requestSubmit()`.',
      '- While in flight: the button is disabled with the text `Placing order…`, the form has `aria-busy="true"`, and the status is empty.',
      '- Success: status `Order placed`. Failure: status `Could not place the order. Try again.`',
      '- Either way, afterwards: the button is enabled with its original text, `aria-busy` is removed, and a new submit works again.',
    ].join('\n\n'),
    starter: code`
      export function mount(form, { submit }) {
        const button = form.querySelector('button');
        const status = form.querySelector('#status');
        form.addEventListener('submit', async (event) => {
          event.preventDefault();
          button.disabled = true;
          await submit({ qty: Number(form.elements.qty.value) });
          status.textContent = 'Order placed';
          button.disabled = false;
        });
      }
    `,
    solution: code`
      export function mount(form, { submit }) {
        const button = form.querySelector('button[type="submit"]');
        const status = form.querySelector('#status');
        const label = button.textContent;
        let busy = false;

        form.addEventListener('submit', async (event) => {
          event.preventDefault();
          if (busy) return;
          busy = true;
          button.disabled = true;
          button.textContent = 'Placing order…';
          form.setAttribute('aria-busy', 'true');
          status.textContent = '';
          try {
            await submit({ qty: Number(form.elements.qty.value) });
            status.textContent = 'Order placed';
          } catch {
            status.textContent = 'Could not place the order. Try again.';
          } finally {
            busy = false;
            button.disabled = false;
            button.textContent = label;
            form.removeAttribute('aria-busy');
          }
        });
      }
    `,
    tests: [
      { name: 'a double submit sends one order', code: DEFERRED + `assert.equal(typeof mod.mount, 'function', 'export a function named mount');
const form = document.querySelector('#order');
const calls = [];
mod.mount(form, { submit: (v) => { calls.push(v); return deferred().promise; } });
fireEvent.submit(form);
fireEvent.submit(form);
form.requestSubmit();
assert.deepStrictEqual(calls, [{ qty: 1 }]);` },
      { name: 'the in-flight state is visible and announced', code: DEFERRED + `const form = document.querySelector('#order');
mod.mount(form, { submit: () => deferred().promise });
await userEvent.click(getByRole('button', { name: 'Place order' }));
const button = getByRole('button', { name: 'Placing order…' });
assert.equal(button.disabled, true);
assert.equal(form.getAttribute('aria-busy'), 'true');` },
      { name: 'success resets the button', code: DEFERRED + `const form = document.querySelector('#order');
const d = deferred();
mod.mount(form, { submit: () => d.promise });
await userEvent.click(getByRole('button', { name: 'Place order' }));
d.resolve({ id: 7 });
await waitFor(() => assert.equal(getByRole('status').textContent, 'Order placed'));
assert.equal(getByRole('button', { name: 'Place order' }).disabled, false);
assert.equal(form.getAttribute('aria-busy'), null);` },
      { name: 'a failure releases the guard so the user can retry', code: DEFERRED + `const form = document.querySelector('#order');
const replies = [deferred(), deferred()];
let n = 0;
mod.mount(form, { submit: () => replies[n++].promise });
await userEvent.clear(getByLabelText('Quantity'));
await userEvent.type(getByLabelText('Quantity'), '3');
fireEvent.submit(form);
replies[0].reject(new Error('503'));
await waitFor(() => assert.equal(getByRole('status').textContent, 'Could not place the order. Try again.'));
assert.equal(getByRole('button', { name: 'Place order' }).disabled, false);
assert.equal(form.getAttribute('aria-busy'), null);
fireEvent.submit(form);
assert.equal(n, 2, 'a new submit must reach submit() again');
assert.equal(getByLabelText('Quantity').value, '3');` },
    ],
    hints: ['A `busy` flag checked at the top of the handler is the real guard; the disabled button is feedback.', 'Put the clean-up in `finally` so a rejected promise cannot leave the form stuck.'],
    explanation: 'Double submits come from impatient double-clicks, Enter pressed twice and retries on slow networks; a disabled button covers only the first. The in-code guard makes the handler itself idempotent while a request is in flight, and `finally` guarantees the guard is released on failure, which is exactly the bug in this lesson\'s "Submit stops working after one failure". `aria-busy` and the changed button text tell everyone something is happening. Server-side idempotency keys cover what the client cannot (a retry after a timeout).',
  }),
  explain({
    slug: 'explain-double-submit', title: 'Explain it back: disabled is not a guard',
    prompt: 'In 2–3 sentences, explain why disabling the submit button does not fully prevent duplicate orders, and what two other layers close the gap.',
    solution: 'A disabled button only blocks that button: Enter in a field, a second script call or a retry after a timeout can still submit, and the button is often re-enabled before the server finished. An in-flight flag in the submit handler (released in finally) stops client duplicates, and an idempotency key sent with the request lets the server recognise a retried order and return the first result.',
    rubric: [
      { id: 'other-paths', label: 'Names a path the disabled button does not cover (Enter key, requestSubmit, retry after timeout).' },
      { id: 'client-guard', label: 'Describes an in-flight guard in the handler, released in `finally`.' },
      { id: 'server-idempotency', label: 'Describes a server-side idempotency key that deduplicates retries.' },
    ],
    explanation: 'UI state, handler state and server state: each layer catches what the one before misses.',
  }),
];

// ---------------------------------------------------------------- submission-wizards / wizards

const WIZARD = '<form id="wizard" novalidate>\n  <section data-step="1" aria-labelledby="s1">\n    <h2 id="s1" tabindex="-1">Step 1 of 2: Account</h2>\n    <label>Email <input name="email" type="email" required></label>\n  </section>\n  <section data-step="2" aria-labelledby="s2" hidden>\n    <h2 id="s2" tabindex="-1">Step 2 of 2: Address</h2>\n    <label>City <input name="city" required></label>\n  </section>\n  <p id="wizard-error" role="alert"></p>\n  <button type="button" id="back" hidden>Back</button>\n  <button type="button" id="next">Next</button>\n</form>';

export const WIZARDS = [
  domEx({
    slug: 'dom-wizard-steps', title: 'A two-step form that keeps focus', tier: 'core',
    html: WIZARD,
    prompt: [
      'Real DOM. The form:',
      '```html\n' + WIZARD + '\n```',
      'Export `mount(form, { onDone })`.',
      '- **Next**: check the current step\'s inputs with `checkValidity()`. If any is invalid, set `aria-invalid="true"` on each invalid one, write `Fix the highlighted field` into `#wizard-error` and focus the first invalid input. Otherwise hide this step, show the next, move focus to its heading, show **Back**, and on the last step change Next\'s text to `Finish`.',
      '- **Finish** (Next on the last step, when valid): call `onDone({ email, city })`.',
      '- **Back**: show the previous step (values kept), focus its heading, and restore the Next text.',
      'Clear the error message and stale `aria-invalid` whenever a step is shown.',
    ].join('\n\n'),
    starter: code`
      export function mount(form, { onDone }) {
        const steps = [...form.querySelectorAll('section[data-step]')];
        let current = 0;
        form.querySelector('#next').addEventListener('click', () => {
          steps[current].hidden = true;
          current++;
          steps[current].hidden = false;
        });
      }
    `,
    solution: code`
      export function mount(form, { onDone }) {
        const steps = [...form.querySelectorAll('section[data-step]')];
        const back = form.querySelector('#back');
        const next = form.querySelector('#next');
        const error = form.querySelector('#wizard-error');
        let current = 0;

        function show(i) {
          current = i;
          steps.forEach((step, j) => { step.hidden = j !== i; });
          for (const input of form.querySelectorAll('input')) input.removeAttribute('aria-invalid');
          error.textContent = '';
          back.hidden = i === 0;
          next.textContent = i === steps.length - 1 ? 'Finish' : 'Next';
          steps[i].querySelector('h2').focus();
        }

        next.addEventListener('click', () => {
          const invalid = [...steps[current].querySelectorAll('input')].filter((input) => !input.checkValidity());
          if (invalid.length) {
            for (const input of invalid) input.setAttribute('aria-invalid', 'true');
            error.textContent = 'Fix the highlighted field';
            invalid[0].focus();
            return;
          }
          if (current === steps.length - 1) onDone(Object.fromEntries(new FormData(form)));
          else show(current + 1);
        });
        back.addEventListener('click', () => show(current - 1));
      }
    `,
    tests: [
      { name: 'an invalid step blocks Next and points at the field', code: FD + `assert.equal(typeof mod.mount, 'function', 'export a function named mount');
mod.mount(document.querySelector('#wizard'), { onDone: () => {} });
await userEvent.type(getByLabelText('Email'), 'not-an-email');
await userEvent.click(getByRole('button', { name: 'Next' }));
assert.equal(getByRole('alert').textContent, 'Fix the highlighted field');
assert.equal(getByLabelText('Email').getAttribute('aria-invalid'), 'true');
assert.ok(document.activeElement === getByLabelText('Email'), 'focus the invalid field');
assert.equal(queryByRole('heading', { name: 'Step 2 of 2: Address' }), null);` },
      { name: 'a valid step moves on and focuses the new heading', code: FD + `mod.mount(document.querySelector('#wizard'), { onDone: () => {} });
await userEvent.type(getByLabelText('Email'), 'ada@example.com');
await userEvent.click(getByRole('button', { name: 'Next' }));
const heading = getByRole('heading', { name: 'Step 2 of 2: Address' });
assert.ok(document.activeElement === heading, 'focus moves to the step heading');
assert.ok(getByRole('button', { name: 'Back' }));
assert.ok(getByRole('button', { name: 'Finish' }));
assert.equal(getByRole('alert').textContent, '');` },
      { name: 'Back keeps the values and focuses step 1', code: FD + `mod.mount(document.querySelector('#wizard'), { onDone: () => {} });
await userEvent.type(getByLabelText('Email'), 'ada@example.com');
await userEvent.click(getByRole('button', { name: 'Next' }));
await userEvent.click(getByRole('button', { name: 'Back' }));
assert.ok(document.activeElement === getByRole('heading', { name: 'Step 1 of 2: Account' }));
assert.equal(getByLabelText('Email').value, 'ada@example.com');
assert.ok(getByRole('button', { name: 'Next' }));
assert.equal(queryByRole('button', { name: 'Back' }), null);` },
      { name: 'Finish validates the last step, then hands over the values', code: FD + `const done = [];
mod.mount(document.querySelector('#wizard'), { onDone: (v) => done.push(v) });
await userEvent.type(getByLabelText('Email'), 'ada@example.com');
await userEvent.click(getByRole('button', { name: 'Next' }));
await userEvent.click(getByRole('button', { name: 'Finish' }));
assert.equal(done.length, 0, 'an empty city must block Finish');
assert.ok(document.activeElement === getByLabelText('City'));
await userEvent.type(getByLabelText('City'), 'Leeds');
await userEvent.click(getByRole('button', { name: 'Finish' }));
assert.deepStrictEqual(done, [{ email: 'ada@example.com', city: 'Leeds' }]);` },
    ],
    hints: ['Write one `show(i)` that sets `hidden` on every step, the Back/Next buttons and focus; call it from both buttons.', '`input.checkValidity()` uses the `required` and `type="email"` rules already in the markup.'],
    explanation: 'Hiding a step removes the element that had focus, so without a deliberate focus move keyboard and screen reader users land on `<body>` and hear nothing. Focusing the new step\'s heading (made focusable with `tabindex="-1"`) announces "Step 2 of 2: Address" and starts them at the top of the step. Reusing the browser\'s constraint checks per step keeps the rules in the markup, and keeping every step in one `<form>` means values survive going back.',
  }),
  explain({
    slug: 'explain-wizard-focus', title: 'Explain it back: focus between steps',
    prompt: 'In 2–3 sentences, explain where focus should go when a wizard moves to the next step, why, and why a progress label such as "Step 2 of 3" belongs in the step heading.',
    solution: 'When the step changes, the focused Next button\'s section is hidden, so focus should move to the new step\'s heading (tabindex="-1"); otherwise keyboard and screen reader users are dropped on the page body without being told anything changed. Putting "Step 2 of 3" in that heading means the focus move itself announces where they are and how much is left.',
    rubric: [
      { id: 'focus-heading', label: 'Says focus moves to the new step\'s heading (or first field), made focusable if needed.' },
      { id: 'why-lost', label: 'Explains that otherwise focus is lost or nothing is announced.' },
      { id: 'progress-announced', label: 'Says the progress text in the heading is announced by the focus move.' },
    ],
    explanation: 'Single-page step changes need the announcement a full page load would have given for free.',
  }),
];
