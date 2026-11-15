import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { ref, t, has, S, testEx, PAGE, PAGE_NOTE } from './_local.mjs';
import { flakesExtras } from './w16-key-ideas.mjs';

const M = 'test-strategy';

// ---------------------------------------------------------------- candidate app for the journey test
const journeyApp = (o = {}) => `() => {
    const [user, setUser] = useState(null);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [tasks, setTasks] = useState([]);
    const [title, setTitle] = useState('');
    const logIn = (event) => {
      event.preventDefault();
      if (email === 'ana@example.test' && ${o.anyPassword ? 'true' : "password === 'correct-horse'"}) { setUser(email); setError(''); ${o.keepPassword ? '' : "setPassword('');"} }
      else { ${o.noAlert ? '' : "setError('Wrong email or password');"} }
    };
    const add = (event) => {
      event.preventDefault();
      if (!title.trim()) return;
      setTasks(${o.prepend ? '[title.trim(), ...tasks]' : '[...tasks, title.trim()]'});
      ${o.noClear ? '' : "setTitle('');"}
    };
    const logOut = () => { ${o.noLogout ? '' : 'setUser(null);'} };
    if (!user) return h('main', null,
      h('h1', null, 'Log in'),
      h('form', { onSubmit: logIn },
        h('label', { htmlFor: 'email' }, 'Email'),
        h('input', { id: 'email', value: email, onChange: (e) => setEmail(e.target.value) }),
        h('label', { htmlFor: 'password' }, 'Password'),
        h('input', { id: 'password', type: 'password', value: password, onChange: (e) => setPassword(e.target.value) }),
        error ? h('p', { role: 'alert' }, error) : null,
        h('button', { type: 'submit' }, 'Log in')));
    return h('main', null,
      h('h1', null, 'Tasks for ' + user),
      h('form', { onSubmit: add },
        h('label', { htmlFor: 'new' }, 'New task'),
        h('input', { id: 'new', value: title, onChange: (e) => setTitle(e.target.value) }),
        h('button', { type: 'submit' }, 'Add')),
      tasks.length ? h('ul', null, tasks.map((task) => h('li', null, task))) : h('p', null, 'No tasks yet'),
      h('button', { onClick: logOut }, 'Log out'));
  }`;

// A fake Playwright-style page that records actions (for the page-object exercise).
const FAKE_PAGE = `const makePage = (visible = {}) => { const log = []; const ticks = async (n) => { for (let k = 0; k < n; k++) await null; }; const loc = (key, slow) => ({ fill: async (value) => { await ticks(slow); log.push('fill ' + key + ' = ' + value); }, click: async () => { await ticks(1); log.push('click ' + key); }, isVisible: async () => key in visible, textContent: async () => { if (!(key in visible)) throw new Error('no element: ' + key); return visible[key]; } }); return { log, getByLabel: (text) => loc('label:' + text, text === 'Email' ? 9 : 5), getByRole: (role, opts) => loc(role + ':' + (opts && opts.name !== undefined ? opts.name : ''), 1) }; };\n`;

// Reference shuffle (used to compute expected values at build time).
function shuffleWithSeed(items, seed) {
  const out = [...items];
  let state = seed % 65537;
  for (let i = out.length - 1; i > 0; i--) {
    state = (state * 75 + 74) % 65537;
    const j = state % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f'];
const J = JSON.stringify;

const TAP = [
  'TAP version 13',
  'ok 1 - parses ids',
  'not ok 2 - rejects blank titles',
  '  ---',
  "  message: 'expected 400, got 201'",
  "  location: 'test/tasks.test.js:42:5'",
  '  ...',
  'ok 3 - lists tasks',
  'not ok 4 - deletes a task',
  '  ---',
  "  message: 'expected 204, got 500'",
  '  ...',
  '1..4',
  '# pass 2',
  '# fail 2',
].join('\n');

// ---------------------------------------------------------------- Lesson 1
const levels = lesson('levels', 'What to Test at Which Level', `
## Every level buys something and costs something

You now have four kinds of test: pure-function tests (*Testing & Code Quality*), handler tests through \`inject\`, database integration tests, and component tests. Above them sit **end-to-end (e2e)** tests that drive the deployed app through a real browser. The question for any behaviour is: *what is the cheapest level that can catch this bug?*

| Level | Catches | Cost |
|---|---|---|
| Unit (pure logic, with doubles) | wrong calculations, branching, edge cases | milliseconds; blind to wiring |
| Integration (HTTP in-process, real database, component) | wiring, queries, constraints, rendering and interaction | still fast; needs setup and isolation |
| End-to-end (browser + server + database) | broken journeys, config, things only the real stack shows | slow, most prone to flakiness, failures are hard to localise |

Two well-known shapes summarise how to spread effort. The **test pyramid** says: many unit tests, fewer integration tests, very few e2e tests, because cost and flakiness grow as you go up. The **testing trophy** puts the bulk in integration tests, arguing that for typical web apps most bugs are in the wiring and that integration tests give the most confidence per test. They disagree less than it looks: both say "few e2e", and both are advice about trade-offs, not quotas. A pricing engine wants a pyramid; a thin CRUD app whose logic is mostly queries and forms leans toward the trophy.

### Worked example: placing the tests for "discount codes"

~~~text
Rule: 10% off orders over 50.00, never below zero        -> unit: pure function, boundary at 50.00
Code must exist, be unexpired, be unused by this user      -> DB integration: query + unique constraint
POST /orders applies the code; 400 for an invalid one      -> handler test via inject
Field labelled "Discount code", error shown as an alert    -> component test
A customer can check out with a code and sees the new total -> ONE e2e journey
~~~

Line by line: the arithmetic has many edge cases and no dependencies, so it is tested exhaustively where tests are cheapest. The "unused by this user" rule lives in the database, so that is where it is tested. The HTTP contract and the form behaviour each get their own integration test. Only the last line needs the whole stack, and it checks one happy journey, not every edge case again.

### End-to-end thinking and page objects

An e2e test should read like a user story. A **page object** makes that possible: a small object per screen that hides *how* to operate the page (which labels, which buttons) behind methods named after *what the user does*. When the login form changes, one page object changes, not forty tests.

> **The real thing this maps to.** In Playwright, a page object wraps locators such as \`page.getByLabel('Email')\` and \`page.getByRole('button', { name: 'Log in' })\` and exposes methods like \`login(email, password)\`. Cypress projects use the same pattern or custom commands. This lesson uses a modelled \`page\` with the same locator names.

### Common mistakes

- Re-testing every validation rule through the browser. Slow, flaky, and it fails far from the cause.
- No test at all at the level where the risk lives (a query tested only through mocks).
- Treating the pyramid or the trophy as a target ratio instead of asking where each risk is cheapest to catch.
- E2e tests full of selectors and waits, with no page objects, so one UI change breaks dozens of tests.
`, [
  quiz({
    slug: 'quiz-cheapest-level-query',
    title: 'Cheapest level that can catch it',
    prompt: 'Bug: the "my invoices" query forgets to filter by the current tenant. Which is the cheapest test level that can catch it?',
    options: [
      'A unit test of the handler with a stubbed repository',
      'A database integration test that seeds two tenants',
      'A component test of the invoice table',
      'Only an end-to-end test through a real browser can see it',
    ],
    answer: 1,
    hints: ['Where does the missing filter live?'],
    explanation: 'The bug is in the SQL, so the test has to run the SQL against data from two tenants. A stubbed repository replaces the query and cannot see it. An e2e test could catch it too, but at far higher cost and with a failure message far from the cause.',
    skills: ['test-design'],
  }),
  matchEx({
    slug: 'match-risk-to-level',
    title: 'Risk and level',
    prompt: 'Match each risk with the cheapest level that can catch it.',
    pairs: [
      ['Rounding in a tax calculation', 'Unit test of a pure function'],
      ['A route missing its auth middleware', 'In-process HTTP test'],
      ['A missing UNIQUE constraint', 'Database integration test'],
      ['An input with no label', 'Component test by label query'],
      ['Login cookie not sent after redirect', 'End-to-end test in a browser'],
    ],
    hints: ['Ask where each bug physically lives: a function, the wiring, the schema, the markup, the browser.'],
    explanation: 'Each risk has a home, and the cheapest test is the one that runs exactly that home. The cookie case needs a real browser because cookie handling across redirects is browser behaviour that no in-process test reproduces.',
    skills: ['test-design'],
  }),
  flashcard({
    slug: 'card-pyramid-vs-trophy',
    front: 'Test pyramid vs testing trophy: what does each recommend, and what do they agree on?',
    back: '**Pyramid**: mostly unit tests, fewer integration, very few e2e. **Trophy**: the bulk in integration tests, with unit and e2e around it. Both agree on few e2e tests and on choosing by cost versus confidence. Logic-heavy code leans pyramid; wiring-heavy CRUD leans trophy.',
    explanation: 'They are summaries of trade-offs for different kinds of code, not rules about ratios.',
    skills: ['test-design'],
  }),
  fnEx({
    slug: 'assign-levels',
    title: 'Push each risk to its cheapest level',
    prompt: 'A small planning model. Export `assignLevels(risks, costs)`.\n\n- `risks` is an array of `{ name, catchableAt }`, where `catchableAt` lists the levels able to catch that risk, for example `["integration", "e2e"]`.\n- `costs` maps a level name to the cost of one test there, for example `{ unit: 1, integration: 10, e2e: 100 }`.\n\nAssign each risk to the **cheapest** level in its `catchableAt` (on a tie, the one listed first). Return an object mapping each level that received at least one risk to the array of risk names (in input order). A risk with an empty `catchableAt` goes under the key `"untestable"`.',
    fn: 'assignLevels',
    starter: S('assignLevels(risks, costs)'),
    solution: code`
      export function assignLevels(risks, costs) {
        const plan = {};
        for (const risk of risks) {
          let best = 'untestable';
          for (const level of risk.catchableAt) {
            if (best === 'untestable' || costs[level] < costs[best]) best = level;
          }
          (plan[best] ??= []).push(risk.name);
        }
        return plan;
      }
    `,
    cases: [
      { args: [[{ name: 'rounding', catchableAt: ['unit', 'integration', 'e2e'] }], { unit: 1, integration: 10, e2e: 100 }], expect: { unit: ['rounding'] } },
      { args: [[{ name: 'tenant filter', catchableAt: ['e2e', 'integration'] }, { name: 'rounding', catchableAt: ['unit'] }, { name: 'unique email', catchableAt: ['integration', 'e2e'] }], { unit: 1, integration: 10, e2e: 100 }], expect: { integration: ['tenant filter', 'unique email'], unit: ['rounding'] } },
      { args: [[{ name: 'cookie on redirect', catchableAt: ['e2e'] }, { name: 'pixel-perfect logo', catchableAt: [] }], { unit: 1, integration: 10, e2e: 100 }], expect: { e2e: ['cookie on redirect'], untestable: ['pixel-perfect logo'] } },
      { args: [[{ name: 'tie', catchableAt: ['component', 'http'] }, { name: 'tie 2', catchableAt: ['http', 'component'] }], { component: 5, http: 5 }], expect: { component: ['tie'], http: ['tie 2'] } },
      { args: [[], { unit: 1 }], expect: {} },
    ],
    hints: ['For each risk, scan its `catchableAt` keeping the cheapest level seen so far.', 'Replace the best only when a level is strictly cheaper, so ties keep the first one listed.', 'Create each array lazily, so levels with no risks do not appear.'],
    explanation: 'The model encodes the lesson\'s question: among the levels that can catch a bug, pick the cheapest. Real planning has more inputs (how likely the bug is, how bad), but the direction is the same. Risks that land under `e2e` are the short list your browser tests should cover.',
    skills: ['test-design', 'data-transformation'],
  }),
  quiz({
    slug: 'quiz-what-belongs-in-e2e',
    title: 'What goes in the e2e suite?',
    prompt: 'A team has 40 minutes of end-to-end tests that fail somewhere most days. Which change addresses the cause?',
    options: [
      'Keep a few critical journeys; move rule checks to lower levels',
      'Retry every failing e2e test three times',
      'Add more e2e tests so that failures are easier to pin down to a specific rule',
      'Run the e2e suite less often',
    ],
    answer: 0,
    hints: ['Why were validation rules being checked through a browser in the first place?'],
    explanation: 'E2e tests pay the full price of the stack for every assertion, so they should carry only what needs the full stack: a handful of journeys that prove the pieces are connected. The individual rules are cheaper, faster and more precise to test lower down. Retries and rarer runs hide the cost without reducing it.',
    skills: ['test-design'],
  }),
  codeEx({
    slug: 'login-page-object',
    title: 'A page object for the login screen',
    reviewOf: ref(M, 'levels', 'test-journey'),
    prompt: 'Export `createLoginPage(page)`. `page` is a Playwright-style page: `page.getByLabel(text)` and `page.getByRole(role, { name })` return locators with async methods `fill(value)`, `click()`, `isVisible()` and `textContent()`.\n\nReturn an object with three async methods:\n\n- `login(email, password)`: fill the field labelled `Email`, then the field labelled `Password`, then click the button named `Log in`, each step awaited before the next.\n- `errorMessage()`: the text of the element with role `alert`, or `null` when no alert is visible. (Calling `textContent()` on an element that is not there throws; check visibility first.)\n- `isLoggedIn()`: `true` when a button named `Log out` is visible.\n\n*(The page is a recording fake in the tests; nothing here needs a browser. Its fields respond at different speeds, so steps that are started together, or not awaited, land out of order.)*',
    starter: S('createLoginPage(page)'),
    solution: code`
      export function createLoginPage(page) {
        return {
          async login(email, password) {
            await page.getByLabel('Email').fill(email);
            await page.getByLabel('Password').fill(password);
            await page.getByRole('button', { name: 'Log in' }).click();
          },
          async errorMessage() {
            const alert = page.getByRole('alert');
            return (await alert.isVisible()) ? alert.textContent() : null;
          },
          async isLoggedIn() {
            return page.getByRole('button', { name: 'Log out' }).isVisible();
          },
        };
      }
    `,
    tests: [
      t('login fills both fields and clicks, in order', has('createLoginPage') + FAKE_PAGE + "const page = makePage(); await mod.createLoginPage(page).login('ana@example.test', 'pw-1'); assert.deepEqual(page.log, ['fill label:Email = ana@example.test', 'fill label:Password = pw-1', 'click button:Log in']);"),
      t('login resolves only after the click happened', FAKE_PAGE + "const page = makePage(); const done = mod.createLoginPage(page).login('a', 'b'); assert.equal(typeof done.then, 'function'); await done; assert.equal(page.log.length, 3);"),
      t('errorMessage returns the alert text', FAKE_PAGE + "const page = makePage({ 'alert:': 'Wrong email or password' }); assert.equal(await mod.createLoginPage(page).errorMessage(), 'Wrong email or password');"),
      t('errorMessage is null when there is no alert', FAKE_PAGE + "const page = makePage(); assert.equal(await mod.createLoginPage(page).errorMessage(), null);"),
      t('isLoggedIn looks for the Log out button', FAKE_PAGE + "assert.equal(await mod.createLoginPage(makePage({ 'button:Log out': 'Log out' })).isLoggedIn(), true); assert.equal(await mod.createLoginPage(makePage({ 'button:Log in': 'Log in' })).isLoggedIn(), false);"),
      t('the page object performs no actions until asked', FAKE_PAGE + "const page = makePage(); mod.createLoginPage(page); assert.deepEqual(page.log, []);"),
    ],
    hints: ['Each method is `async` and awaits the locator calls one after another.', 'For `errorMessage`, keep the alert locator in a variable and ask `isVisible()` before `textContent()`.', '`isLoggedIn` is a single `isVisible()` on the Log out button.'],
    explanation: 'The page object turns three locator calls into one sentence, `login(email, password)`, and gives tests questions to ask (`errorMessage`, `isLoggedIn`) in place of selectors. If the button is renamed to "Sign in", this file changes and every journey test keeps reading the same. Awaiting each step keeps the actions in user order.',
    skills: ['async-control-flow', 'design-patterns'],
  }),
  spotEx({
    slug: 'spot-page-object-order',
    title: 'The login that never works',
    prompt: 'Every journey test that calls `loginPage.login(...)` fails with the app showing "Password is required". Click the line that causes it.',
    code: code`
      function createLoginPage(page) {
        return {
          async login(email, password) {
            await page.getByLabel('Email').fill(email);
            await page.getByRole('button', { name: 'Log in' }).click();
            await page.getByLabel('Password').fill(password);
          },
        };
      }
    `,
    bugLines: [5],
    hints: ['Read the method as a user would perform it.'],
    explanation: 'The click on line 5 submits the form before the password has been filled in on line 6. Moving the click to the end fixes every journey at once, which is the benefit of a page object: the knowledge of how to log in lives in one place, so its bug has one place too.',
    skills: ['debugging'],
  }),
  parsonsEx({
    slug: 'parsons-journey-test',
    title: 'A journey that reads like a story',
    prompt: 'Arrange the lines into an end-to-end journey test built on page objects.',
    lines: [
      "test('a member can add a task', async ({ page }) => {",
      '  const [login, tasks] = [createLoginPage(page), createTasksPage(page)];',
      "  await login.login('ana@example.test', 'correct-horse');",
      "  await tasks.add('Write tests');",
      "  expect(await tasks.titles()).toEqual(['Write tests']);",
      '});',
    ],
    hints: ['The page objects are created before the first step of the journey.', 'A task can only be added after logging in.'],
    explanation: 'With page objects the test body is three user-level sentences: log in, add, check. No selectors appear, so a markup change does not touch this file. The test covers one journey across two screens, which is the job of the e2e level.',
    skills: ['testing'],
  }),
  testEx({
    slug: 'test-journey',
    title: 'Challenge: write a journey test with page objects',
    difficulty: 3,
    prelude: PAGE,
    call: 'mod.verify(candidate, openPage)',
    signature: 'verify(App, openPage)',
    prompt: 'Candidate: a small task app, `App`. Open it with `const page = openPage(App)`. The only account is `ana@example.test` with password `correct-horse`.\n\nContract:\n\n1. **Login screen**: heading `Log in`, fields labelled `Email` and `Password`, button `Log in`. Wrong credentials show an alert with the text `Wrong email or password` and stay on the login screen.\n2. **After logging in**: heading `Tasks for ana@example.test`, the text `No tasks yet`, a field labelled `New task`, buttons `Add` and `Log out`.\n3. **Adding**: `Add` appends the title as a list item and clears the `New task` field; tasks appear in the order they were added.\n4. **Logging out** returns to the login screen, and the `Password` field is empty.\n\nExport `verify(App, openPage)`. Write the journey as a user story: wrong password, log in, add two tasks, log out. Put the "how" in small page objects (functions that take `page`), as in the previous exercise.',
    note: PAGE_NOTE,
    solution: code`
      import assert from 'node:assert/strict';

      const loginPage = (page) => ({
        async login(email, password) {
          await page.getByLabel('Email').fill(email);
          await page.getByLabel('Password').fill(password);
          await page.getByRole('button', { name: 'Log in' }).click();
        },
        error: () => page.getByRole('alert').textContent(),
        password: () => page.getByLabel('Password').inputValue(),
      });

      const tasksPage = (page) => ({
        async add(title) {
          await page.getByLabel('New task').fill(title);
          await page.getByRole('button', { name: 'Add' }).click();
        },
        titles: () => page.getByRole('listitem').allTextContents(),
        draft: () => page.getByLabel('New task').inputValue(),
        logOut: () => page.getByRole('button', { name: 'Log out' }).click(),
      });

      export async function verify(App, openPage) {
        const page = openPage(App);
        const login = loginPage(page);
        const tasks = tasksPage(page);
        const heading = () => page.getByRole('heading').textContent();

        await login.login('ana@example.test', 'wrong-password');
        assert.equal(await login.error(), 'Wrong email or password');
        assert.equal(await heading(), 'Log in');

        await login.login('ana@example.test', 'correct-horse');
        assert.equal(await heading(), 'Tasks for ana@example.test');
        assert.equal(await page.getByText('No tasks yet').isVisible(), true);

        await tasks.add('Write tests');
        assert.equal(await tasks.draft(), '');
        await tasks.add('Ship it');
        assert.deepEqual(await tasks.titles(), ['Write tests', 'Ship it']);

        await tasks.logOut();
        assert.equal(await heading(), 'Log in');
        assert.equal(await login.password(), '');
      }
    `,
    candidates: [
      ['accepts the reference app', journeyApp(), true],
      ['detects any password being accepted', journeyApp({ anyPassword: true }), false],
      ['detects a failed login with no error message', journeyApp({ noAlert: true }), false],
      ['detects new tasks being added at the top', journeyApp({ prepend: true }), false],
      ['detects a New task field that is not cleared', journeyApp({ noClear: true }), false],
      ['detects a Log out button that does nothing', journeyApp({ noLogout: true }), false],
      ['detects the password left in the form after logging out', journeyApp({ keepPassword: true }), false],
    ],
    hints: [
      'Start with the failing login: assert the alert text and that the heading still says `Log in`.',
      'After a real login, add two tasks. Check the field is empty after the first and compare the list of item texts after the second.',
      'Finish by logging out and reading the heading and the Password field\'s `inputValue()`.',
    ],
    explanation: 'One journey crosses every screen and transition: refused login, login, two writes, logout. Each assertion is something the user could confirm by looking. The page objects keep labels and button names in two small functions, so the story in `verify` would survive a redesign of either screen. Edge cases of each rule belong in lower-level tests; this test proves the pieces are connected.',
    skills: ['testing', 'test-design'],
  }),
  stepsEx({
    slug: 'steps-place-password-reset',
    title: 'Worked example: place the tests for password reset',
    prompt: 'Decide the level for each part of a "reset my password" feature.',
    steps: [
      {
        text: 'Feature: a user requests a reset link by email; the link contains a token valid for 30 minutes and usable once; the new password must be at least 12 characters.\n\nStart with: "a token is valid for 30 minutes".',
        question: 'Cheapest level for the 30-minute rule?',
        options: ['Unit test with an injected clock', 'End-to-end test that waits 30 minutes', 'Component test', 'Manual testing only'],
        answer: 0,
      },
      {
        text: 'A **unit test**: `isExpired(token, now)` with the clock injected, checked at 29:59 and at 30:00, the boundary pair from *Testing & Code Quality*.\n\nNext: "a token can be used only once".',
        question: 'Where does "only once" have to be tested?',
        options: ['In a unit test with a stubbed repo', 'Against a real database', 'In the browser', 'It cannot be tested'],
        answer: 1,
      },
      {
        text: '**Database integration**: "used" is a row state, and the guard is a conditional update or a constraint. Use the token twice and assert the second attempt is refused and the password did not change again.\n\nNext: "POST /reset answers 400 with a field error for an 11-character password".',
        question: 'Which level?',
        options: ['In-process HTTP test', 'End-to-end', 'Unit test of the email template', 'Database test'],
        answer: 0,
      },
      {
        text: 'A **handler test via inject**, with 11 and 12 characters. The form\'s own error display gets a **component test**.\n\nFinally the whole flow: request link, open it, set a password, log in with it.',
        question: 'How many e2e tests does this feature need?',
        options: ['One per validation rule', 'One happy-path journey', 'None', 'One per browser per rule'],
        answer: 1,
      },
      {
        text: '**One journey**, reading the token from a test mailbox or the database. It proves the email link, the page, the API and the login fit together. Every rule already has a faster, more precise test below it.\n\nTally: 2 unit tests, 2 database tests, 3 handler tests, 2 component tests, 1 e2e test.',
      },
    ],
    hints: ['For each sentence of the feature, ask where a bug in it would live.'],
    explanation: 'Splitting a feature sentence by sentence makes the levels fall out naturally: time logic is pure, single use is data, the contract is HTTP, the form is a component, and the journey is the only part that needs everything. The result is ten tests, nine of which run in milliseconds.',
    skills: ['test-design'],
  }),
  writtenEx({
    slug: 'plan-csv-import-tests',
    title: 'Plan the tests for a CSV import',
    difficulty: 2,
    prompt: 'Feature: an admin uploads a CSV of contacts (`name,email`). The server parses it, skips blank lines, rejects the whole file if any row has an invalid email (reporting the row numbers), inserts all rows in one transaction, ignores emails that already exist, and the page then shows "Imported N contacts, skipped M duplicates".\n\nWrite a test plan. For each behaviour, name the level (unit, database integration, in-process HTTP, component, e2e) and say in one line why that level. State how many e2e tests you would write and what they cover. Name one thing you would deliberately **not** test at the e2e level.',
    starter: 'Unit:\n\nDatabase integration:\n\nHTTP (in-process):\n\nComponent:\n\nEnd-to-end:\n\nDeliberately not in e2e:\n',
    solution: 'Unit: the parser as a pure function (text in, rows or errors out): blank lines skipped, quoted fields, invalid emails reported with row numbers, empty file. Many edge cases, no dependencies, so the cheapest level.\n\nDatabase integration: the insert step against a real database: all-or-nothing (a failure in the middle leaves zero rows), duplicates ignored thanks to the unique constraint, counts of inserted and skipped returned correctly. These rules live in the transaction and the constraint.\n\nHTTP in-process: POST /imports with a valid file answers 200 with { imported, skipped }; an invalid file answers 400 with the row numbers and stores nothing; a non-admin gets 403; no file gets 400. This proves routing, auth and the error contract.\n\nComponent: the upload form shows the success summary text, and shows row errors in an alert, given stubbed responses.\n\nEnd-to-end: one journey: an admin logs in, uploads a small valid file, sees "Imported 2 contacts, skipped 1 duplicates", and the contacts appear in the list.\n\nNot in e2e: the individual parsing and validation cases (bad emails, blank lines, quoting). They are covered exhaustively by unit tests, and repeating them through a browser would be slow and would fail far from the cause.',
    rubric: [
      { id: 'parser-unit', label: 'Places parsing/validation edge cases in unit tests of a pure function and says why (many cases, no dependencies).' },
      { id: 'transaction-db', label: 'Places all-or-nothing behaviour and duplicate handling in tests against a real database.' },
      { id: 'http-contract', label: 'Includes in-process HTTP tests covering success, the validation error response and an authorization refusal.' },
      { id: 'few-e2e', label: 'Limits e2e to one or two journeys and says what they prove (the pieces are connected).' },
      { id: 'not-in-e2e', label: 'Names something deliberately left out of e2e and justifies it by cost, speed or failure localisation.' },
    ],
    hints: ['Take the feature description one clause at a time and ask where a bug in that clause would live.', 'What can only the full stack show?'],
    explanation: 'A plan like this is the practical form of the pyramid/trophy discussion: no ratios, just each risk at its cheapest level, and a short e2e list. Writing down what you chose not to test at a level is as useful as the list of what you did.',
    skills: ['test-design'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2
const flakes = lesson('flakes-and-signals', 'Flakes, CI Failures, Coverage and Mutants', `
## When the suite itself needs debugging

A **flaky** test passes and fails on the same code. *Testing & Code Quality* listed the hidden inputs behind flakes (real time, randomness, shared fixtures, test order, timing races) and cured them in pure code. In app tests they return in new clothes, joined by one that pure code never had, the network:

| Family | Typical symptom | Cure |
|---|---|---|
| **Time** | fails near midnight, month end, or on a slow machine | inject the clock; wait for conditions, not durations |
| **Order** | fails only after (or only without) another test | a known state per test |
| **Shared state** | fails when tests run in parallel | separate databases, ports, files per worker |
| **Network** | fails when a third party is slow or down | fake the external service at your boundary |
| **Randomness** | fails "one run in twenty" | seed the generator and print the seed |

**Triage** is deciding which family you are in before changing anything: rerun on the same commit (is it really flaky?), run the test alone (order?), run it serially (shared state?), look at the clock and the calendar (time?), look for real URLs and random values. A flaky test you cannot fix today is **quarantined**: moved out of the blocking suite with an owner and a date, not retried until green and forgotten.

### Reading a CI failure

A red build prints hundreds of lines. Read it in this order: the **first** failing test (later ones are often consequences), its **assertion message** (expected versus actual), the **location** (file and line), and only then the stack trace. Then ask whether it fails locally on the same commit.

### Worked example: mutation thinking

Coverage says which lines **ran**. It cannot say whether any assertion would notice a change. Mutation thinking asks exactly that: *if I broke this line, which test would fail?*

~~~js
function shippingCents(totalCents) {
  return totalCents >= 5000 ? 0 : 499;     // free shipping from 50.00
}

test('shipping', () => {
  assert.equal(shippingCents(10000), 0);
  assert.equal(shippingCents(1000), 499);
});
~~~

Line by line: both branches run, so line and branch coverage are 100%. Now mutate \`>=\` to \`>\`. Both assertions still pass: the **mutant survives**, which tells you no test stands on the boundary. Adding \`assert.equal(shippingCents(5000), 0)\` **kills** it. Every "write the test" exercise in this course graded you this way: your suite against a set of mutants.

> **The real thing this maps to.** Coverage comes from tools such as c8, Istanbul/nyc or the test runner's built-in coverage flag. Mutation testing tools such as Stryker generate the mutants and run your suite against each one, reporting a mutation score.

### Common mistakes

- Rerunning a red build until it is green and calling it fixed.
- Reading the last error in the log instead of the first failing test.
- Treating a coverage percentage as a goal. Uncovered code is a useful signal; covered code proves little.
- Expecting a 100% mutation score. Some mutants are **equivalent** (they change the code but not the behaviour) and cannot be killed.
`, [
  quiz({
    slug: 'quiz-flake-family-time',
    title: 'Name the flake family',
    prompt: 'A test builds "tomorrow\'s reminders" using the real current date. It has failed three times this year, each time in a run that started shortly before midnight. Which family is this?',
    options: ['Order', 'Time', 'Network', 'Randomness'],
    answer: 1,
    hints: ['What changed between the arrange step and the assert step in those runs?'],
    explanation: 'The date rolled over between two reads of the real clock, so "tomorrow" meant two different days within one test. Injecting a fixed clock removes the hidden input. Failures that cluster around midnight, month ends or daylight-saving changes are the signature of the time family.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-flake-symptoms',
    title: 'Symptom and family',
    prompt: 'Match each symptom with the flake family it points to.',
    pairs: [
      ['Fails only when run after another test', 'Order'],
      ['Fails only with parallel workers', 'Shared state'],
      ['Fails when a partner API is slow', 'Network'],
      ['Fails about one run in twenty, anywhere', 'Randomness'],
      ['Fails on the last day of the month', 'Time'],
    ],
    hints: ['Each symptom names the condition under which the hidden input changes.'],
    explanation: 'The condition under which a test fails is the best clue to its hidden input: sequence, concurrency, an outside service, a random draw, or the calendar. Triage means finding that condition before touching the test.',
    skills: ['debugging'],
  }),
  fnEx({
    slug: 'classify-tests',
    title: 'Flaky, regressed, failing or passing?',
    prompt: '*Testing & Code Quality* found flaky tests among several runs of **one** commit. A real CI history spans many commits, and the first triage question is whether a red test is a flake or a regression.\n\nExport `classifyTests(runs)`. `runs` is the CI history in chronological order: an array of `{ commit, test, passed }`.\n\nReturn an object mapping each test name to one of:\n\n- `"flaky"`: on at least one commit, the test has both a passing and a failing run (same code, different result);\n- otherwise `"regressed"`: its most recent run failed and some earlier run passed;\n- otherwise `"failing"`: its most recent run failed and it has never passed;\n- otherwise `"passing"`.',
    fn: 'classifyTests',
    starter: S('classifyTests(runs)'),
    solution: code`
      export function classifyTests(runs) {
        const seen = new Map();
        const latest = {};
        const everPassed = new Set();
        const flaky = new Set();
        for (const { commit, test, passed } of runs) {
          const key = test + '@' + commit;
          if (seen.has(key) && seen.get(key) !== passed) flaky.add(test);
          seen.set(key, passed);
          latest[test] = passed;
          if (passed) everPassed.add(test);
        }
        const result = {};
        for (const test of Object.keys(latest)) {
          if (flaky.has(test)) result[test] = 'flaky';
          else if (latest[test]) result[test] = 'passing';
          else result[test] = everPassed.has(test) ? 'regressed' : 'failing';
        }
        return result;
      }
    `,
    cases: [
      { args: [[{ commit: 'a1', test: 'login', passed: true }, { commit: 'a2', test: 'login', passed: true }]], expect: { login: 'passing' } },
      { args: [[{ commit: 'a1', test: 'login', passed: true }, { commit: 'a2', test: 'login', passed: false }]], expect: { login: 'regressed' } },
      { args: [[{ commit: 'a1', test: 'login', passed: false }, { commit: 'a2', test: 'login', passed: true }]], expect: { login: 'passing' } },
      { args: [[{ commit: 'a1', test: 'export', passed: false }, { commit: 'a2', test: 'export', passed: false }]], expect: { export: 'failing' } },
      { args: [[{ commit: 'a1', test: 'upload', passed: false }, { commit: 'a1', test: 'upload', passed: true }, { commit: 'a2', test: 'upload', passed: true }]], expect: { upload: 'flaky' } },
      { args: [[{ commit: 'a1', test: 'upload', passed: true }, { commit: 'a1', test: 'upload', passed: false }, { commit: 'a2', test: 'upload', passed: false }]], expect: { upload: 'flaky' } },
      { args: [[{ commit: 'a1', test: 'x', passed: true }, { commit: 'a1', test: 'y', passed: false }, { commit: 'a1', test: 'x', passed: true }, { commit: 'a1', test: 'y', passed: false }]], expect: { x: 'passing', y: 'failing' } },
      { args: [[{ commit: 'a1', test: 'x', passed: true }, { commit: 'a1', test: 'y', passed: false }, { commit: 'a2', test: 'x', passed: false }, { commit: 'a1', test: 'x', passed: false }]], expect: { x: 'flaky', y: 'failing' } },
      { args: [[{ commit: 'a1', test: 'x', passed: true }, { commit: 'a2', test: 'x', passed: false }, { commit: 'a3', test: 'x', passed: false }, { commit: 'a1', test: 'y', passed: true }]], expect: { x: 'regressed', y: 'passing' } },
      { args: [[]], expect: {} },
    ],
    hints: ['Group by test AND commit: a flake is two different results for the same pair.', 'A `Map` keyed by `test + "@" + commit` holding the last result is enough to spot a disagreement.', 'Track each test\'s most recent result and whether it has ever passed, for the regressed / failing / passing decision.'],
    explanation: 'The definition of flaky is precise: different results on the same commit. A test that passed on an earlier commit and fails now, with every commit consistent, is a regression: a code change broke it, and retrying will not help. One that has never passed is simply failing. Keeping the three apart is the first step of triage, because each needs a different response.',
    skills: ['data-transformation', 'debugging'],
  }),
  codeEx({
    slug: 'shuffle-with-seed',
    title: 'A reproducible random order',
    prompt: 'Running tests in random order exposes order dependence, but only helps if a failing order can be replayed. Export `shuffleWithSeed(items, seed)`, a Fisher-Yates shuffle driven by a tiny seeded generator.\n\n- Do not modify `items`; return a new array.\n- Start with `state = seed % 65537`.\n- For `i` from the last index down to 1: first advance the generator, `state = (state * 75 + 74) % 65537`; then let `j = state % (i + 1)` and swap positions `i` and `j`.\n\nThe same seed must always give the same order. No `Math.random()`.',
    starter: S('shuffleWithSeed(items, seed)'),
    solution: code`
      export function shuffleWithSeed(items, seed) {
        const out = [...items];
        let state = seed % 65537;
        for (let i = out.length - 1; i > 0; i--) {
          state = (state * 75 + 74) % 65537;
          const j = state % (i + 1);
          [out[i], out[j]] = [out[j], out[i]];
        }
        return out;
      }
    `,
    tests: [
      t('matches the specified algorithm for seed 1', has('shuffleWithSeed') + `assert.deepEqual(mod.shuffleWithSeed(${J(LETTERS)}, 1), ${J(shuffleWithSeed(LETTERS, 1))});`),
      t('matches for seeds 42 and 2025', `assert.deepEqual(mod.shuffleWithSeed(${J(LETTERS)}, 42), ${J(shuffleWithSeed(LETTERS, 42))}); assert.deepEqual(mod.shuffleWithSeed(${J(LETTERS)}, 2025), ${J(shuffleWithSeed(LETTERS, 2025))});`),
      t('large seeds are reduced modulo 65537', `assert.deepEqual(mod.shuffleWithSeed([1, 2, 3, 4, 5], 65537 + 9), ${J(shuffleWithSeed([1, 2, 3, 4, 5], 9))});`),
      t('the same seed gives the same order every time', `const a = mod.shuffleWithSeed(${J(LETTERS)}, 7); const b = mod.shuffleWithSeed(${J(LETTERS)}, 7); assert.deepEqual(a, b);`),
      t('the input is not modified and the result is a permutation', `const items = ${J(LETTERS)}; const out = mod.shuffleWithSeed(items, 99); assert.deepEqual(items, ${J(LETTERS)}); assert.notEqual(out, items); assert.deepEqual([...out].sort(), ${J(LETTERS)});`),
      t('empty and single-item arrays', "assert.deepEqual(mod.shuffleWithSeed([], 5), []); assert.deepEqual(mod.shuffleWithSeed(['only'], 5), ['only']);"),
    ],
    hints: ['Copy the array first; shuffle the copy in place.', 'Loop `for (let i = out.length - 1; i > 0; i--)`, advancing `state` before computing `j`.', 'Swap with destructuring: `[out[i], out[j]] = [out[j], out[i]]`.'],
    explanation: 'A seeded generator turns "random" into "random but replayable": print the seed with the test run, and any order-dependent failure can be reproduced exactly by running with that seed again. That is how randomised test ordering stays debuggable. The generator here is a toy; the principle is injected randomness.',
    skills: ['testing'],
  }),
  spotEx({
    slug: 'spot-random-collision',
    title: 'One run in ten',
    prompt: 'This test fails roughly one run in ten with `UNIQUE constraint failed: users.email`. Click the line that makes it flaky.',
    code: code`
      test('two users can share a project', () => {
        const db = newDb(SCHEMA);
        const suffix = () => Math.floor(Math.random() * 10);
        const ana = insertUser(db, { email: 'user' + suffix() + '@example.test' });
        const ben = insertUser(db, { email: 'user' + suffix() + '@example.test' });
        const project = insertProject(db, { owner_id: ana.id });
        addMember(db, project.id, ben.id);
        assert.equal(countMembers(db, project.id), 2);
      });
    `,
    bugLines: [3],
    hints: ['How many different emails can this test produce?'],
    explanation: 'Line 3 draws one of ten suffixes at random, so the two emails collide about one time in ten. Random test data is a hidden input. A counter (as in the factory from Module 3) gives unique values deterministically; if you do want random data, seed the generator and print the seed.',
    skills: ['debugging'],
  }),
  codeEx({
    slug: 'first-failure',
    title: 'Find the first failure in a CI log',
    prompt: 'Test runners can print results in TAP style, one line per test:\n\n~~~text\n' + TAP + '\n~~~\n\nExport `firstFailure(log)`. Find the **first** line that starts with `not ok` and return `{ number, name, message, location }`:\n\n- `number` (a Number) and `name` come from the `not ok N - NAME` line;\n- `message` and `location` come from the indented `message:` / `location:` lines that follow it, **before the next line that is not indented**, with the surrounding single quotes removed; use `null` for one that is missing.\n\nReturn `null` when no test failed.',
    starter: S('firstFailure(log)'),
    solution: code`
      export function firstFailure(log) {
        const lines = log.split('\\n');
        const start = lines.findIndex((line) => line.startsWith('not ok '));
        if (start === -1) return null;
        const head = /^not ok (\\d+) - (.*)$/.exec(lines[start]);
        const failure = { number: Number(head[1]), name: head[2], message: null, location: null };
        for (let i = start + 1; i < lines.length && lines[i].startsWith(' '); i++) {
          const detail = /^\\s+(message|location): '(.*)'$/.exec(lines[i]);
          if (detail) failure[detail[1]] = detail[2];
        }
        return failure;
      }
    `,
    tests: [
      t('returns the first failing test with its details', has('firstFailure') + `assert.deepEqual(mod.firstFailure(${J(TAP)}), { number: 2, name: 'rejects blank titles', message: 'expected 400, got 201', location: 'test/tasks.test.js:42:5' });`),
      t('returns null when everything passed', "assert.equal(mod.firstFailure('TAP version 13\\nok 1 - a\\nok 2 - b\\n1..2\\n# pass 2'), null);"),
      t('missing details are null', "assert.deepEqual(mod.firstFailure('ok 1 - a\\nnot ok 2 - b\\nok 3 - c'), { number: 2, name: 'b', message: null, location: null });"),
      t('does not take details from a later failure', "assert.deepEqual(mod.firstFailure(\"not ok 1 - first\\n  ---\\n  location: 'a.test.js:3:1'\\n  ...\\nnot ok 2 - second\\n  ---\\n  message: 'belongs to second'\\n  ...\"), { number: 1, name: 'first', message: null, location: 'a.test.js:3:1' });"),
      t('details stop at the first line that is not indented', "assert.deepEqual(mod.firstFailure(\"not ok 1 - a\\n# a comment line\\n  message: 'belongs to nothing'\\nok 2 - b\"), { number: 1, name: 'a', message: null, location: null });"),
      t('names may contain dashes and the words not ok', "assert.deepEqual(mod.firstFailure(\"ok 1 - says not ok - really\\nnot ok 12 - retry - gives up after 3\\n  ---\\n  message: 'expected 3, got 4'\\n  ...\"), { number: 12, name: 'retry - gives up after 3', message: 'expected 3, got 4', location: null });"),
      t('messages may contain quotes and colons', "assert.deepEqual(mod.firstFailure(\"not ok 1 - a\\n  message: 'expected 'x': got 'y''\\n\").message, \"expected 'x': got 'y'\");"),
    ],
    hints: ['Split the log into lines and find the first one that starts with `not ok `.', 'A regular expression such as `/^not ok (\\d+) - (.*)$/` gives the number and the name.', 'Walk forward while lines start with a space; stop at the first line that does not.'],
    explanation: 'The first failing test is where reading starts, because later failures are often knock-on effects of the first. Its message carries expected versus actual, and the location says where to look. Pulling those three facts out of a long log is most of "reading a CI failure".',
    skills: ['debugging', 'regex-basics'],
  }),
  stepsEx({
    slug: 'steps-read-ci-failure',
    title: 'Worked example: reading a red build',
    prompt: 'Work through a failed CI run in the order that finds the cause fastest.',
    steps: [
      {
        text: 'The build is red. The log is 900 lines; its final lines are:\n\n~~~text\nError: Process completed with exit code 1.\n~~~\n\nThat line only says that something failed.',
        question: 'What do you look for first?',
        options: ['The last stack trace', 'The first failing test', 'The total run time', 'Warnings about deprecated packages'],
        answer: 1,
      },
      {
        text: 'Searching for the first `not ok` (or the first `FAIL`) finds:\n\n~~~text\nnot ok 14 - POST /orders applies a discount code\n  message: \'expected status 201, got 500: {"error":"internal error"}\'\n  location: \'test/orders.test.js:88:3\'\n~~~\n\nNine more tests fail after it, all in `orders.test.js`.',
        question: 'What do the nine later failures most likely mean?',
        options: ['Nine separate bugs', 'Consequences of the same cause', 'A flaky suite', 'A broken CI machine'],
        answer: 1,
      },
      {
        text: 'Probably one cause. The message says the server answered **500** where 201 was expected: the handler threw. The test log cannot say why, because the error handler correctly hides internals from the response.',
        question: 'Where is the real error?',
        options: ['In the response body of the request', 'In the server\'s log output', 'In the test file', 'Nowhere'],
        answer: 1,
      },
      {
        text: 'The server log, printed earlier in the same CI output, shows `SqliteError: no such column: discount_code`. The migration that adds the column is in the pull request but was never applied to the test database setup.\n\nOrder that worked: first failing test, its message, its location, then the server-side error. Last step before fixing: run test 14 locally on the same commit to confirm it fails there too, which rules out a flake.',
      },
    ],
    hints: ['The end of a log tells you that the build failed; the first failure tells you why.'],
    explanation: 'A fixed reading order keeps you from chasing the wrong line: first failure, assertion message, location, then logs from the system under test. Confirming locally on the same commit separates a real regression from a flake before any code changes.',
    skills: ['debugging', 'deployment'],
  }),
  outputEx({
    slug: 'output-line-vs-branch-coverage',
    title: 'Covered, but not checked',
    prompt: 'This snippet counts by hand which lines and which branches one test call executes. Predict the output.',
    code: code`
      const hit = { line: 0, vip: 0, standard: 0 };

      function feeCents(customer) {
        hit.line++;
        return customer.vip ? (hit.vip++, 0) : (hit.standard++, 250);
      }

      feeCents({ vip: true }); // the only test call, and it asserts nothing

      const branchesHit = [hit.vip, hit.standard].filter((n) => n > 0).length;
      console.log('lines hit: ' + (hit.line > 0 ? 1 : 0) + '/1');
      console.log('branches hit: ' + branchesHit + '/2');
      console.log('assertions made: 0');
    `,
    hints: ['A conditional expression is one line with two branches.'],
    explanation: 'One call executes the only line, so line coverage is 100%, while only the VIP branch ran: branch coverage is 50%. And nothing was asserted, so even the covered branch is unprotected. Coverage numbers describe execution; they are silent about checking.',
    skills: ['testing'],
  }),
  quiz({
    slug: 'quiz-coverage-signal',
    title: 'Which coverage fact is informative?',
    prompt: 'A coverage report shows `billing/refunds.js` at 0% and `billing/invoices.js` at 95%. Which conclusion is justified?',
    options: [
      'Invoices are well tested',
      'Refunds have no tests that even execute them',
      'Refunds are known to contain a number of serious bugs',
      'Invoices need five percent more tests',
    ],
    answer: 1,
    hints: ['Coverage records execution. Which statement is only about execution?'],
    explanation: 'Zero coverage is a hard fact: no test runs that code, so no test can catch a bug in it. High coverage only says the code ran during tests, not that results were checked. Use coverage to find untested areas, then judge the tests themselves by what they would catch.',
    skills: ['test-design'],
  }),
  ...flakesExtras,
  fillEx({
    slug: 'fill-kill-the-mutant',
    title: 'Kill the surviving mutant',
    prompt: 'The suite below passes for the mutant `age > 18` as well as for the correct `age >= 18`. Fill in one assertion that kills the mutant.',
    template: code`
      // contract: adults are 18 and over
      assert.equal(isAdult(30), true);
      assert.equal(isAdult(10), false);
      assert.equal(isAdult(___), ___);
    `,
    blanks: ['18', 'true'],
    hints: ['Where do `>` and `>=` give different answers?'],
    explanation: '`>` and `>=` differ only at the boundary value itself. At 18 the correct function returns `true` and the mutant returns `false`, so this one assertion kills it. A surviving mutant is usually a boundary or branch nobody stood on.',
    skills: ['test-design'],
  }),
  fnEx({
    slug: 'mutation-report',
    title: 'Summarise a mutation run',
    reviewOf: ref(M, 'flakes-and-signals', 'run-mutants'),
    prompt: 'Export `mutationReport(results)`. Each result is `{ mutant, failedTests }`: the mutant\'s name and the names of the tests that failed when it was run (an empty array means the mutant **survived**).\n\nReturn `{ total, killed, survived, score }`:\n\n- `total`: number of mutants; `killed`: how many made at least one test fail;\n- `survived`: the names of the surviving mutants, in input order;\n- `score`: killed as a percentage of total, rounded to the nearest integer, or `null` when there are no mutants.',
    fn: 'mutationReport',
    starter: S('mutationReport(results)'),
    solution: code`
      export function mutationReport(results) {
        const survived = results.filter((r) => r.failedTests.length === 0).map((r) => r.mutant);
        const total = results.length;
        const killed = total - survived.length;
        return { total, killed, survived, score: total === 0 ? null : Math.round((killed / total) * 100) };
      }
    `,
    cases: [
      { args: [[{ mutant: '>= to >', failedTests: [] }, { mutant: 'remove return', failedTests: ['t1', 't2'] }, { mutant: '0 to 1', failedTests: ['t2'] }]], expect: { total: 3, killed: 2, survived: ['>= to >'], score: 67 } },
      { args: [[{ mutant: 'a', failedTests: ['t'] }, { mutant: 'b', failedTests: ['t'] }]], expect: { total: 2, killed: 2, survived: [], score: 100 } },
      { args: [[{ mutant: 'a', failedTests: [] }, { mutant: 'b', failedTests: [] }, { mutant: 'c', failedTests: [] }]], expect: { total: 3, killed: 0, survived: ['a', 'b', 'c'], score: 0 } },
      { args: [[{ mutant: 'a', failedTests: ['t'] }, { mutant: 'b', failedTests: [] }, { mutant: 'c', failedTests: [] }, { mutant: 'd', failedTests: [] }, { mutant: 'e', failedTests: [] }, { mutant: 'f', failedTests: [] }, { mutant: 'g', failedTests: [] }, { mutant: 'h', failedTests: [] }]], expect: { total: 8, killed: 1, survived: ['b', 'c', 'd', 'e', 'f', 'g', 'h'], score: 13 } },
      { args: [[{ mutant: 'a', failedTests: ['t'] }, { mutant: 'b', failedTests: [] }, { mutant: 'c', failedTests: [] }]], expect: { total: 3, killed: 1, survived: ['b', 'c'], score: 33 } },
      { args: [[]], expect: { total: 0, killed: 0, survived: [], score: null } },
    ],
    hints: ['A mutant is killed when `failedTests` is not empty.', 'Guard the division: no mutants means there is nothing to score.'],
    explanation: 'The mutation score is the share of deliberately injected bugs your suite notices. The list of survivors is the useful part: each is either a missing test or an equivalent mutant, and reading them one by one is how suites get stronger. A score from zero mutants is undefined, so reporting `null` is more honest than 100.',
    skills: ['testing', 'data-transformation'],
  }),
  quiz({
    slug: 'quiz-surviving-mutant',
    title: 'A mutant survives',
    prompt: 'A mutation tool changes `if (items.length === 0) return 0;` into `if (false) return 0;` in a `sum(items)` function that otherwise loops and adds. All tests still pass, including `sum([])`. What does that tell you?',
    options: [
      'The suite is missing a test for the empty array',
      'The mutant is equivalent: the loop already returns 0 for an empty array',
      'The mutation tool is broken',
      'The early return is a bug that should be reported to the tool\'s maintainers',
    ],
    answer: 1,
    hints: ['What does the loop compute when there are no items?'],
    explanation: 'With the guard removed, the loop runs zero times and the function still returns 0, so behaviour is unchanged and no test could ever fail. That is an equivalent mutant. It cannot be killed, which is one reason a 100% mutation score is not a sensible target; it may also hint that the guard is unnecessary.',
    skills: ['test-design'],
  }),
  codeEx({
    slug: 'run-mutants',
    title: 'Challenge: a tiny mutation runner',
    difficulty: 3,
    prompt: 'Build the harness that has been grading your "write the test" exercises. Export `runMutants(original, mutants, tests)`.\n\n- `tests` is an array of `{ name, run }`; `run(impl)` throws when the test fails for that implementation.\n- `mutants` is an array of `{ name, impl }`.\n\nSteps:\n\n1. Run every test against `original`. If one fails, throw `Error("suite fails on the original: NAME")` for the first failing test (a suite that fails on correct code proves nothing).\n2. Run every test against every mutant. A mutant is **killed** by each test that throws.\n\nReturn `{ score, survivors, killers, idleTests }`:\n\n- `killers`: an object mapping each mutant name to the array of test names that killed it (test order; empty if it survived);\n- `survivors`: names of mutants no test killed, in order;\n- `score`: percentage of mutants killed, rounded to the nearest integer; `null` with no mutants;\n- `idleTests`: names of tests that killed **no** mutant, in order.',
    starter: S('runMutants(original, mutants, tests)'),
    solution: code`
      const fails = (test, impl) => {
        try {
          test.run(impl);
          return false;
        } catch {
          return true;
        }
      };

      export function runMutants(original, mutants, tests) {
        const broken = tests.find((test) => fails(test, original));
        if (broken) throw new Error('suite fails on the original: ' + broken.name);

        const killers = {};
        const useful = new Set();
        for (const mutant of mutants) {
          killers[mutant.name] = tests.filter((test) => fails(test, mutant.impl)).map((test) => test.name);
          killers[mutant.name].forEach((name) => useful.add(name));
        }
        const survivors = mutants.filter((m) => killers[m.name].length === 0).map((m) => m.name);
        const score = mutants.length === 0 ? null : Math.round(((mutants.length - survivors.length) / mutants.length) * 100);
        return { score, survivors, killers, idleTests: tests.filter((test) => !useful.has(test.name)).map((test) => test.name) };
      }
    `,
    tests: [
      t('reports killers, survivors and the score', has('runMutants') + "const eq = (a, b) => { if (a !== b) throw new Error(a + ' !== ' + b); }; const original = (n) => (n >= 5000 ? 0 : 499); const tests = [{ name: 'expensive', run: (f) => eq(f(10000), 0) }, { name: 'cheap', run: (f) => eq(f(1000), 499) }]; const mutants = [{ name: '>= to >', impl: (n) => (n > 5000 ? 0 : 499) }, { name: 'always free', impl: () => 0 }, { name: 'fee 500', impl: (n) => (n >= 5000 ? 0 : 500) }]; assert.deepEqual(mod.runMutants(original, mutants, tests), { score: 67, survivors: ['>= to >'], killers: { '>= to >': [], 'always free': ['cheap'], 'fee 500': ['cheap'] }, idleTests: ['expensive'] });"),
      t('a boundary test kills the boundary mutant', "const eq = (a, b) => { if (a !== b) throw new Error('x'); }; const original = (n) => (n >= 5000 ? 0 : 499); const tests = [{ name: 'boundary', run: (f) => eq(f(5000), 0) }, { name: 'cheap', run: (f) => eq(f(1000), 499) }]; const r = mod.runMutants(original, [{ name: '>= to >', impl: (n) => (n > 5000 ? 0 : 499) }, { name: 'never free', impl: () => 499 }], tests); assert.deepEqual(r, { score: 100, survivors: [], killers: { '>= to >': ['boundary'], 'never free': ['boundary'] }, idleTests: ['cheap'] });"),
      t('throws when the suite fails on the original', "const tests = [{ name: 'fine', run: () => {} }, { name: 'wrong expectation', run: (f) => { if (f(1) !== 3) throw new Error('no'); } }, { name: 'also wrong', run: () => { throw new Error('no'); } }]; assert.throws(() => mod.runMutants((n) => n + 1, [{ name: 'm', impl: (n) => n }], tests), { message: 'suite fails on the original: wrong expectation' });"),
      t('the score is rounded to the nearest integer', "const tests = [{ name: 'doubles 2', run: (f) => { if (f(2) !== 4) throw new Error('x'); } }]; const r = mod.runMutants((n) => n * 2, [{ name: 'square', impl: (n) => n * n }, { name: 'plus two', impl: (n) => n + 2 }, { name: 'triple', impl: (n) => n * 3 }], tests); assert.equal(r.score, 33); assert.deepEqual(r.survivors, ['square', 'plus two']);"),
      t('no mutants gives a null score and every test idle', "assert.deepEqual(mod.runMutants((n) => n, [], [{ name: 'a', run: () => {} }]), { score: null, survivors: [], killers: {}, idleTests: ['a'] });"),
      t('a mutant that crashes counts as killed', "const tests = [{ name: 'calls it', run: (f) => { f(1); } }]; assert.deepEqual(mod.runMutants((n) => n, [{ name: 'throws', impl: () => { throw new TypeError('boom'); } }], tests), { score: 100, survivors: [], killers: { throws: ['calls it'] }, idleTests: [] });"),
      t('several tests can kill one mutant, in test order', "const need = (ok) => { if (!ok) throw new Error('x'); }; const tests = [{ name: 't1', run: (f) => need(f(2) === 4) }, { name: 't2', run: (f) => need(f(3) === 6) }, { name: 't3', run: (f) => need(f(0) === 0) }]; assert.deepEqual(mod.runMutants((n) => n * 2, [{ name: 'square', impl: (n) => n * n }, { name: 'plus two', impl: (n) => n + 2 }], tests), { score: 100, survivors: [], killers: { square: ['t2'], 'plus two': ['t2', 't3'] }, idleTests: ['t1'] });"),
    ],
    hints: ['Write one helper `fails(test, impl)` that returns a boolean using try/catch; everything else is built from it.', 'Check the original first and throw for the first failing test.', 'Build `killers` per mutant, then derive survivors, score and idle tests from it.'],
    explanation: 'A mutation runner is two nested loops around one question: does this test notice this change? Requiring the suite to pass on the original mirrors the "correct implementations must pass" half of your graded exercises. The by-products are as useful as the score: survivors show missing tests, and idle tests show assertions that never distinguished anything, at least for this set of mutants.',
    skills: ['testing', 'higher-order-functions'],
  }),
  flashcard({
    slug: 'card-quarantine',
    front: 'You cannot fix a flaky test today. What is the difference between retrying it and quarantining it?',
    back: '**Retrying** reruns it until it passes and keeps it in the blocking suite: the flake stays hidden, real intermittent bugs are masked, and builds get slower. **Quarantining** moves it out of the blocking suite, with an owner and a deadline to fix or delete it, so the main suite stays trustworthy and the problem stays visible.',
    explanation: 'A suite people trust is worth more than one extra test. The owner and deadline are what stop a quarantine from becoming a graveyard.',
    skills: ['test-design'],
  }),
  writtenEx({
    slug: 'triage-flaky-report',
    title: 'Triage a flaky test',
    difficulty: 2,
    format: 'incident',
    prompt: 'A teammate reports: "`shows the newest orders first` is flaky. It failed on CI twice this week and passed on rerun both times. Locally it always passes."\n\nFacts you can find in the repository: the test file opens one database at the top and has 14 tests; CI runs test files in parallel with 4 workers, and all workers use the same database file; locally the default is 1 worker; the test inserts three orders with `created_at: new Date()` and asserts their order.\n\nWrite your triage: list the candidate families (time, order, shared state, network, randomness) with the evidence for or against each, name the two or three experiments you would run to tell them apart, and say what you would do with the test today if the fix takes longer than a day.',
    starter: 'Candidate causes and evidence:\n\nExperiments:\n\nMost likely fix:\n\nIf it cannot be fixed today:\n',
    solution: 'Candidates. Time: strong. Three orders created with new Date() in a row can get identical timestamps (same millisecond), so "newest first" has ties and the result order is arbitrary. Shared state: strong. CI uses 4 workers on one database file while local runs use 1 worker, which matches "fails on CI, never locally"; other files\' orders can appear in this test\'s query. Order: possible. One database for 14 tests in the file means earlier tests\' rows are visible; but then it would likely fail locally too. Network: no evidence, nothing external is called. Randomness: no evidence of random data.\n\nExperiments: (1) run the file locally with 4 workers against one database file; if it starts failing, shared state is confirmed. (2) run only this test, many times in a loop; failures here point at timestamp ties (time), since nothing else is running. (3) inspect a failing run\'s actual versus expected rows: extra rows mean pollution, the same rows in a different order mean ties.\n\nFix: give the three orders explicit, distinct created_at values (injected, not new Date()), add a deterministic tie-break to the query if the product needs one, and give each worker its own database (or each test a fresh one).\n\nIf not fixed today: quarantine the test (out of the blocking suite) with my name and a date on it and a link to this analysis. Do not add automatic retries, which would hide both this flake and real ordering bugs.',
    rubric: [
      { id: 'families-with-evidence', label: 'Weighs at least time and shared state with specific evidence from the facts given (same-millisecond timestamps; 4 workers on one database file vs 1 locally).' },
      { id: 'rules-out', label: 'Explicitly rules out or deprioritises at least one family (network or randomness) with a reason.' },
      { id: 'experiments', label: 'Proposes at least two concrete experiments that would distinguish the causes (e.g. local run with 4 workers; looped single-test run; inspect the failing diff).' },
      { id: 'real-fix', label: 'Proposes a fix at the cause: explicit timestamps / injected clock and isolated databases, not a longer timeout or a retry.' },
      { id: 'quarantine', label: 'For the cannot-fix-today case, quarantines with an owner and deadline and rejects blind retries.' },
    ],
    hints: ['What differs between CI and the local run?', 'Can three `new Date()` calls in a row produce the same value?'],
    explanation: 'Triage is matching symptoms to families before touching code. Here two families fit the evidence, and the experiments are chosen to separate them. Fixing the hidden inputs (clock and shared database) removes the flake; a retry would only hide it.',
    skills: ['debugging', 'test-design'],
  }),
]);

export default module_(M, 'Test Strategy', [levels, flakes]);
