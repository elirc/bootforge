// Real-DOM exercises (review B-04): the learner's module runs in jsdom and the tests use DOM Testing Library.
// Owned by the grader (server/grade-runner.mjs, env: 'dom'); see the "domEx" section of CONTENT_GUIDE.md.
import { codeEx } from './_lib.mjs';
import { withRules } from './_ts.mjs';

/**
 * Plain-DOM code exercise (language js or ts), graded in jsdom.
 *
 * Before EVERY test the grader sets `document.body.innerHTML = html`, removes listeners the learner's code added
 * to `window`/`document`, and imports a fresh copy of the learner's module. So a script that wires up the page
 * at import time (`document.querySelector('#form').addEventListener(...)`) works, and so does a module that
 * exports `mount(root)` / `render(list, items)` for the tests to call.
 *
 * Test bodies (plain JS, like every test) get these as globals and on `rtl`:
 *   screen, within, waitFor, fireEvent, userEvent, prettyDOM, and every screen query bound to document.body
 *   (getByRole, getAllByRole, queryByRole, findByRole, getByLabelText, getByText, getByPlaceholderText,
 *   getByDisplayValue, getByTestId, ...). `document`, `window` and the DOM classes are globals too.
 * Prefer role and label queries: they compute the accessible name, so they test the markup a screen reader sees.
 * Time and network are not available: inject them (`mount(root, { delay, fetch })`).
 *
 *   domEx({
 *     slug: 'greet-form', title: 'Greet on submit',
 *     html: '<form id="greet"><label>Name <input name="name"></label><button>Greet</button></form><p role="status"></p>',
 *     prompt: 'When the form is submitted, show "Hello, <name>!" in the status paragraph without reloading the page.',
 *     starter: "const form = document.querySelector('#greet');\n",
 *     solution: code`
 *       const form = document.querySelector('#greet');
 *       const status = document.querySelector('[role="status"]');
 *       form.addEventListener('submit', (event) => {
 *         event.preventDefault();
 *         status.textContent = 'Hello, ' + form.elements.name.value + '!';
 *       });
 *     `,
 *     tests: [{ name: 'greets by name', code: `
 *       await userEvent.type(getByLabelText('Name'), 'Ada');
 *       await userEvent.click(getByRole('button', { name: 'Greet' }));
 *       assert.equal(getByRole('status').textContent, 'Hello, Ada!');` }],
 *     explanation: '…',
 *   })
 *
 * `forbid` and `structure` work here too (see _ts.mjs withRules).
 */
export function domEx({ html = '', language = 'js', forbid, structure, ...rest }) {
  if (!['js', 'ts'].includes(language)) throw new Error(`domEx ${rest.slug}: language must be js or ts (use componentEx for jsx/tsx)`);
  if (typeof html !== 'string') throw new Error(`domEx ${rest.slug}: html must be a string`);
  if (!Array.isArray(rest.tests) || !rest.tests.length) throw new Error(`domEx ${rest.slug}: needs tests`);
  for (const t of rest.tests) if (typeof t?.name !== 'string' || typeof t.code !== 'string') throw new Error(`domEx ${rest.slug}: each test needs a name and code`);
  return withRules({ ...codeEx({ ...rest, language }), env: 'dom', html }, { forbid, structure });
}
