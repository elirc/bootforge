// Real-DOM core items for Browser & DOM (wave 15, review B-04). Every domEx runs in jsdom with DOM Testing
// Library: the page in `html` is reset before each test and the learner's module is imported fresh.
// Each lesson's array is appended to that lesson's exercise list; these items are the lesson's core.
import { writtenEx, code } from '../_lib.mjs';
import { domEx } from '../_dom.mjs';

const explain = ({ slug, title, prompt, solution, rubric, hints = [], explanation, skills = ['dom-events'] }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills, difficulty: 2, tier: 'core' });

// ---------------------------------------------------------------- dom-tree / node-model

export const NODE_MODEL = [
  domEx({
    slug: 'dom-summarize-list', title: 'Summarize a real list', tier: 'core',
    html: '<ul id="list">\n  <li>Milk</li>\n  <li class="done">Bread <b>fresh</b></li>\n  <li>Eggs</li>\n</ul>\n<p id="summary"></p>',
    prompt: [
      'This exercise runs in a real DOM (jsdom). The page is:',
      '```html\n<ul id="list">\n  <li>Milk</li>\n  <li class="done">Bread <b>fresh</b></li>\n  <li>Eggs</li>\n</ul>\n<p id="summary"></p>\n```',
      'Export `summarize()`. Read the `<li>` **elements** of `#list` (not the whitespace text nodes between them) and write this text into `#summary`, then return it:',
      '`3 items, 1 done: Milk, Bread fresh, Eggs`',
      'That is the element count, the number of items with the class `done`, and each item\'s `textContent` trimmed, joined with `", "`. When the list has no items, write and return `No items`. Read the page each time `summarize()` is called; the list can change.',
    ].join('\n\n'),
    starter: code`
      export function summarize() {
        const list = document.querySelector('#list');
        // your code here
      }
    `,
    solution: code`
      export function summarize() {
        const items = [...document.querySelector('#list').children];
        const done = items.filter((li) => li.classList.contains('done')).length;
        const names = items.map((li) => li.textContent.trim());
        const text = items.length ? items.length + ' items, ' + done + ' done: ' + names.join(', ') : 'No items';
        document.querySelector('#summary').textContent = text;
        return text;
      }
    `,
    tests: [
      { name: 'counts elements, not whitespace nodes', code: `assert.equal(typeof mod.summarize, 'function', 'export a function named summarize');
mod.summarize();
assert.equal(document.querySelector('#summary').textContent, '3 items, 1 done: Milk, Bread fresh, Eggs');` },
      { name: 'returns the same text', code: `assert.equal(mod.summarize(), '3 items, 1 done: Milk, Bread fresh, Eggs');` },
      { name: 'reads the live page', code: `const li = document.createElement('li');
li.className = 'done';
li.textContent = '  Jam  ';
document.querySelector('#list').append(li);
assert.equal(mod.summarize(), '4 items, 2 done: Milk, Bread fresh, Eggs, Jam');` },
      { name: 'an empty list says No items', code: `document.querySelector('#list').replaceChildren(document.createTextNode('\\n  '));
assert.equal(mod.summarize(), 'No items');
assert.equal(document.querySelector('#summary').textContent, 'No items');` },
    ],
    hints: ['`list.children` holds only element nodes; `list.childNodes` also holds the whitespace text nodes.', '`classList.contains("done")` and `textContent.trim()` give the two pieces of data per item.'],
    explanation: '`children` is the element-only view of the tree, so the newline-and-indent text nodes between the `<li>` tags never become items. `textContent` concatenates every descendant text node in order, which is why the `<b>` inside "Bread" still reads as "Bread fresh". Spreading the live `HTMLCollection` into an array gives you `filter` and `map`.',
  }),
  explain({
    slug: 'explain-children-vs-childnodes', title: 'Explain it back: children vs childNodes',
    prompt: 'For `<ul>\\n  <li>A</li>\\n  <li>B</li>\\n</ul>`, `ul.childNodes.length` is 5 but `ul.children.length` is 2. In 2–3 sentences, explain where the extra three nodes come from and which collection you would loop over to render an item count, and why.',
    solution: 'The parser keeps the newline and indentation between the tags as text nodes, so the list has three whitespace text nodes besides the two <li> elements. childNodes returns every node and children returns only elements. To count or render items I loop over children (or querySelectorAll("li")), because whitespace nodes have no tag or attributes.',
    rubric: [
      { id: 'whitespace-text-nodes', label: 'Says the extra nodes are whitespace text nodes created from the newlines and indentation in the markup.' },
      { id: 'element-only', label: 'Says `children` contains only element nodes while `childNodes` contains all node types.' },
      { id: 'loop-choice', label: 'Chooses `children` (or an element query) for counting items, with the reason that text nodes are not items.' },
    ],
    explanation: 'Whitespace between tags is real text in the DOM. Most "my first child is undefined" bugs come from reading `firstChild` (a text node) when `firstElementChild` was meant.',
  }),
];

// ---------------------------------------------------------------- dom-tree / queries-traversal

const INBOX = '<ul id="inbox">\n  <li data-id="m1"><label><input type="checkbox"> Invoice</label></li>\n  <li data-id="m2"><label><input type="checkbox"> Lunch?</label></li>\n  <li data-id="m3"><label><input type="checkbox"> Build failed</label></li>\n</ul>\n<button id="archive">Archive selected</button>\n<p id="status" role="status"></p>';

export const QUERIES = [
  domEx({
    slug: 'dom-selected-ids', title: 'Archive the checked messages', tier: 'core',
    html: INBOX,
    prompt: [
      'Real DOM. The page:',
      '```html\n' + INBOX + '\n```',
      '1. Export `selectedIds()`: the `data-id` of the `<li>` around every **checked** checkbox, in document order. Use a selector for checked boxes and `closest()` to climb to the row.',
      '2. When this module loads, wire the **Archive selected** button: remove the selected rows and write `Archived N` into `#status` (N = how many rows were removed).',
    ].join('\n\n'),
    starter: code`
      export function selectedIds() {
        // your code here
      }

      document.querySelector('#archive').addEventListener('click', () => {
        // your code here
      });
    `,
    solution: code`
      export function selectedIds() {
        return [...document.querySelectorAll('#inbox input[type="checkbox"]:checked')]
          .map((box) => box.closest('li').dataset.id);
      }

      document.querySelector('#archive').addEventListener('click', () => {
        const ids = selectedIds();
        for (const id of ids) document.querySelector('#inbox li[data-id="' + id + '"]').remove();
        document.querySelector('#status').textContent = 'Archived ' + ids.length;
      });
    `,
    tests: [
      { name: 'ids come back in document order, not click order', code: `assert.equal(typeof mod.selectedIds, 'function', 'export a function named selectedIds');
await userEvent.click(getByLabelText('Build failed'));
await userEvent.click(getByLabelText('Invoice'));
assert.deepStrictEqual(mod.selectedIds(), ['m1', 'm3']);` },
      { name: 'nothing checked gives an empty array', code: `assert.deepStrictEqual(mod.selectedIds(), []);` },
      { name: 'unchecking removes an id again', code: `await userEvent.click(getByLabelText('Lunch?'));
await userEvent.click(getByLabelText('Invoice'));
await userEvent.click(getByLabelText('Lunch?'));
assert.deepStrictEqual(mod.selectedIds(), ['m1']);` },
      { name: 'Archive removes the checked rows and reports the count', code: `await userEvent.click(getByLabelText('Lunch?'));
await userEvent.click(getByLabelText('Build failed'));
await userEvent.click(getByRole('button', { name: 'Archive selected' }));
assert.equal(queryByLabelText('Lunch?'), null);
assert.equal(queryByLabelText('Build failed'), null);
assert.equal(getAllByRole('checkbox').length, 1);
assert.equal(getByRole('status').textContent, 'Archived 2');` },
    ],
    hints: ['`:checked` matches checked checkboxes; `querySelectorAll` returns them in document order.', '`box.closest("li")` walks up from the checkbox to its row; `dataset.id` reads `data-id`.'],
    explanation: '`querySelectorAll` always returns matches in document order, whatever order the user clicked in, and its result is a static snapshot, so removing rows while looping over the ids is safe. `closest()` starts at the element itself and climbs ancestors until the selector matches, which is the standard way to get from a control to "its" row.',
  }),
  explain({
    slug: 'explain-closest', title: 'Explain it back: closest()',
    prompt: 'A click handler receives `event.target`, which might be the checkbox, the label text or an icon inside a row. In 2–3 sentences, explain how `target.closest("li[data-id]")` finds the row in every case and what it returns when the click was outside any row.',
    solution: 'closest() tests the element itself first and then each ancestor in turn, returning the first one that matches the selector. Whether the target is the checkbox, the label or an icon, walking up reaches the same li, so I read its data-id. If no ancestor matches, closest() returns null, so the handler must check for null before using it.',
    rubric: [
      { id: 'self-then-ancestors', label: 'Says `closest` checks the element itself and then walks up the ancestors.' },
      { id: 'same-row', label: 'Explains that every inner target reaches the same row element.' },
      { id: 'null-case', label: 'Says it returns `null` when nothing matches and the code must handle that.' },
    ],
    explanation: '`closest` is the read-side twin of delegation: the event tells you where the click landed, and `closest` turns that into the meaningful element.',
  }),
];

// ---------------------------------------------------------------- events / propagation

const MENU = '<div class="menu">\n  <button id="menu-button" aria-expanded="false" aria-controls="menu-list">Options</button>\n  <ul id="menu-list" hidden>\n    <li><button>Rename</button></li>\n    <li><button>Delete</button></li>\n  </ul>\n</div>\n<p>Other content <button>Elsewhere</button></p>';

export const PROPAGATION = [
  domEx({
    slug: 'dom-outside-click', title: 'Close a menu on an outside click', tier: 'core',
    html: MENU,
    prompt: [
      'Real DOM. The page:',
      '```html\n' + MENU + '\n```',
      'When this module loads, wire the menu:',
      '- Clicking **Options** toggles the list (`hidden`) and keeps `aria-expanded` in sync (`"true"` / `"false"`).',
      '- A click anywhere **outside** `.menu` closes it. A click inside the menu (on Rename, say) leaves it open.',
      'Use one `click` listener on `document` and `Node.contains`. Do not call `stopPropagation()`: other code on the page listens for clicks too.',
    ].join('\n\n'),
    starter: code`
      const menu = document.querySelector('.menu');
      const button = document.querySelector('#menu-button');
      const list = document.querySelector('#menu-list');

      button.addEventListener('click', () => {
        const open = button.getAttribute('aria-expanded') !== 'true';
        button.setAttribute('aria-expanded', String(open));
        list.hidden = !open;
      });

      // close on outside clicks: your code here
    `,
    solution: code`
      const menu = document.querySelector('.menu');
      const button = document.querySelector('#menu-button');
      const list = document.querySelector('#menu-list');

      function setOpen(open) {
        button.setAttribute('aria-expanded', String(open));
        list.hidden = !open;
      }

      button.addEventListener('click', () => setOpen(button.getAttribute('aria-expanded') !== 'true'));

      document.addEventListener('click', (event) => {
        if (!menu.contains(event.target)) setOpen(false);
      });
    `,
    tests: [
      { name: 'Options toggles the menu and aria-expanded', code: `await userEvent.click(getByRole('button', { name: 'Options' }));
assert.ok(getByRole('button', { name: 'Options', expanded: true }));
assert.ok(getByRole('button', { name: 'Rename' }));
await userEvent.click(getByRole('button', { name: 'Options' }));
assert.ok(getByRole('button', { name: 'Options', expanded: false }));
assert.equal(queryByRole('button', { name: 'Rename' }), null);` },
      { name: 'a click outside closes it', code: `await userEvent.click(getByRole('button', { name: 'Options' }));
await userEvent.click(getByRole('button', { name: 'Elsewhere' }));
assert.ok(getByRole('button', { name: 'Options', expanded: false }));
assert.equal(queryByRole('button', { name: 'Rename' }), null);` },
      { name: 'a click inside keeps it open', code: `await userEvent.click(getByRole('button', { name: 'Options' }));
await userEvent.click(getByRole('button', { name: 'Rename' }));
assert.ok(getByRole('button', { name: 'Options', expanded: true }));` },
      { name: 'clicks still reach other listeners on document', code: `let seen = 0;
document.addEventListener('click', () => { seen++; });
await userEvent.click(getByRole('button', { name: 'Options' }));
await userEvent.click(getByRole('button', { name: 'Rename' }));
assert.equal(seen, 2, 'a click inside the menu must still bubble to document');` },
    ],
    hints: ['Every click bubbles up to `document`, so one listener there sees them all.', '`menu.contains(event.target)` is true for the button, the list and everything inside them.'],
    explanation: 'Because clicks bubble, a single `document` listener hears every click on the page, and `contains` answers "did this happen inside the menu?" without any per-element wiring. Stopping propagation inside the menu would also work for this one widget, but it silently breaks every other listener higher up (analytics, other menus, delegated handlers), which is what the last test checks.',
  }),
  explain({
    slug: 'explain-stop-vs-prevent', title: 'Explain it back: stopPropagation vs preventDefault',
    prompt: 'In 2–3 sentences, explain the difference between `event.stopPropagation()` and `event.preventDefault()`, and why "close on outside click" is better built with `contains()` than with `stopPropagation()` inside the menu.',
    solution: 'stopPropagation stops the event travelling to further nodes but leaves the browser default (following a link, submitting) alone; preventDefault cancels that default but lets the event keep bubbling. Stopping propagation inside a menu hides its clicks from every listener above it, so delegated handlers and other widgets break; a document listener that checks contains() needs no such side effect.',
    rubric: [
      { id: 'stop-travel', label: 'Says `stopPropagation` stops the event reaching further nodes, not the default action.' },
      { id: 'prevent-default', label: 'Says `preventDefault` cancels the browser default action and does not stop bubbling.' },
      { id: 'side-effect', label: 'Explains that stopping propagation breaks other listeners higher up, which the `contains` approach avoids.' },
    ],
    explanation: 'The two methods answer different questions: "should anyone else hear this?" and "should the browser do its usual thing?" Mixing them up is one of the most common event bugs.',
  }),
];

// ---------------------------------------------------------------- events / delegation

const TODOS = '<ul id="todos">\n  <li data-id="1"><span>Buy milk</span> <button data-action="done" aria-label="Mark Buy milk done">Done</button> <button data-action="delete" aria-label="Delete Buy milk"><svg aria-hidden="true"><path d="M0 0"></path></svg></button></li>\n  <li data-id="2"><span>Call Sam</span> <button data-action="done" aria-label="Mark Call Sam done">Done</button> <button data-action="delete" aria-label="Delete Call Sam"><svg aria-hidden="true"><path d="M0 0"></path></svg></button></li>\n</ul>';

export const DELEGATION = [
  domEx({
    slug: 'dom-delegated-todos', title: 'One listener for every row', tier: 'core',
    html: TODOS,
    prompt: [
      'Real DOM. The page:',
      '```html\n' + TODOS + '\n```',
      'When this module loads, add **one** `click` listener to `#todos` that handles every row, including rows added later:',
      '- find the button with `event.target.closest("button[data-action]")` (a click can land on the `<svg>` inside a button), and ignore clicks that are not on one;',
      '- `done` toggles the class `done` on the row; `delete` removes the row.',
      'Also export `addTodo(id, text)`, which appends a row of the same shape, built with DOM methods (`text` is user input: it must appear as text, never as markup).',
    ].join('\n\n'),
    starter: code`
      const list = document.querySelector('#todos');

      export function addTodo(id, text) {
        // your code here
      }

      // one delegated listener: your code here
    `,
    solution: code`
      const list = document.querySelector('#todos');

      function button(action, label, content) {
        const b = document.createElement('button');
        b.dataset.action = action;
        b.setAttribute('aria-label', label);
        b.textContent = content;
        return b;
      }

      export function addTodo(id, text) {
        const li = document.createElement('li');
        li.dataset.id = String(id);
        const span = document.createElement('span');
        span.textContent = text;
        li.append(span, ' ', button('done', 'Mark ' + text + ' done', 'Done'), ' ', button('delete', 'Delete ' + text, 'x'));
        list.append(li);
        return li;
      }

      list.addEventListener('click', (event) => {
        const btn = event.target.closest('button[data-action]');
        if (!btn || !list.contains(btn)) return;
        const row = btn.closest('li');
        if (btn.dataset.action === 'done') row.classList.toggle('done');
        if (btn.dataset.action === 'delete') row.remove();
      });
    `,
    tests: [
      { name: 'delete removes the right row', code: `await userEvent.click(getByRole('button', { name: 'Delete Call Sam' }));
assert.equal(queryByText('Call Sam'), null);
assert.ok(getByText('Buy milk'));` },
      { name: 'a click on the icon inside the button still works', code: `fireEvent.click(document.querySelector('[data-id="1"] path'));
assert.equal(queryByText('Buy milk'), null);` },
      { name: 'done toggles the class on the row', code: `await userEvent.click(getByRole('button', { name: 'Mark Buy milk done' }));
assert.equal(document.querySelector('[data-id="1"]').classList.contains('done'), true);
await userEvent.click(getByRole('button', { name: 'Mark Buy milk done' }));
assert.equal(document.querySelector('[data-id="1"]').classList.contains('done'), false);` },
      { name: 'rows added later work without new listeners', code: `assert.equal(typeof mod.addTodo, 'function', 'export a function named addTodo');
mod.addTodo(3, 'Water plants');
await userEvent.click(getByRole('button', { name: 'Mark Water plants done' }));
assert.equal(document.querySelector('[data-id="3"]').classList.contains('done'), true);
await userEvent.click(getByRole('button', { name: 'Delete Water plants' }));
assert.equal(queryByText('Water plants'), null);` },
      { name: 'addTodo renders user text as text', code: `mod.addTodo(4, '<img src=x onerror=alert(1)>');
assert.ok(getByText('<img src=x onerror=alert(1)>'));
assert.equal(document.querySelector('#todos img'), null);` },
      { name: 'clicks on the row text are ignored', code: `await userEvent.click(getByText('Buy milk'));
assert.equal(getAllByRole('listitem').length, 2);` },
    ],
    hints: ['Put the listener on `#todos`; clicks on any button bubble up to it.', '`event.target.closest("button[data-action]")` returns `null` for clicks that are not on an action button.', 'Build new rows with `createElement` and `textContent`; the same listener handles them.'],
    explanation: 'Delegation puts one listener on a stable ancestor and works out the real target from `event.target`. `closest` handles clicks that land on a child of the button (the `<svg>` or its `<path>`), and because the listener sits on the list, rows appended later are covered without any extra wiring. Building rows with `textContent` keeps user text inert.',
  }),
  explain({
    slug: 'explain-delegation', title: 'Explain it back: why delegate',
    prompt: 'In 2–3 sentences, explain why one `click` listener on a list beats one listener per row button, and what the handler must do because `event.target` may be a child of the button.',
    solution: 'One listener on the list hears every row\'s clicks through bubbling, so rows added or removed later need no wiring and there is nothing to clean up per row. Because the click can land on an icon or span inside the button, the handler calls closest("button[data-action]") on event.target to find the button, and ignores the click when that returns null.',
    rubric: [
      { id: 'bubbling', label: 'Explains that clicks bubble to the list, so one listener covers every row.' },
      { id: 'dynamic-rows', label: 'Mentions that rows added later work without new listeners (and nothing leaks when rows are removed).' },
      { id: 'closest-target', label: 'Says the handler resolves the button with `closest` and ignores non-matching clicks.' },
    ],
    explanation: 'Delegation trades many listeners for one lookup per event. The lookup is the part people forget.',
  }),
];

// ---------------------------------------------------------------- events / keyboard-focus (new lesson)

const TOOLBAR = '<div role="toolbar" aria-label="Text formatting">\n  <button tabindex="0">Bold</button>\n  <button tabindex="-1">Italic</button>\n  <button tabindex="-1">Underline</button>\n</div>';
const DIALOG = '<button id="open">Edit profile</button>\n<div id="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" hidden>\n  <h2 id="dialog-title">Edit profile</h2>\n  <label>Name <input name="name"></label>\n  <button id="close">Close</button>\n</div>';

export const KEYBOARD = [
  domEx({
    slug: 'dom-roving-toolbar', title: 'Arrow keys in a toolbar', tier: 'core',
    html: TOOLBAR,
    prompt: [
      'Real DOM. The page:',
      '```html\n' + TOOLBAR + '\n```',
      'A toolbar is **one** Tab stop; arrow keys move between its buttons (a "roving tabindex"). When this module loads, add one `keydown` listener to the toolbar:',
      '- `ArrowRight` / `ArrowLeft` move focus to the next / previous button, wrapping around at the ends;',
      '- `Home` / `End` move to the first / last button;',
      '- the focused button gets `tabindex="0"` and every other button `tabindex="-1"`;',
      '- call `preventDefault()` for the keys you handle and ignore every other key.',
    ].join('\n\n'),
    starter: code`
      const toolbar = document.querySelector('[role="toolbar"]');
      const buttons = [...toolbar.querySelectorAll('button')];

      // your code here
    `,
    solution: code`
      const toolbar = document.querySelector('[role="toolbar"]');
      const buttons = [...toolbar.querySelectorAll('button')];

      function moveTo(index) {
        buttons.forEach((b, i) => { b.tabIndex = i === index ? 0 : -1; });
        buttons[index].focus();
      }

      toolbar.addEventListener('keydown', (event) => {
        const current = buttons.indexOf(document.activeElement);
        if (current === -1) return;
        const last = buttons.length - 1;
        const next = { ArrowRight: current === last ? 0 : current + 1, ArrowLeft: current === 0 ? last : current - 1, Home: 0, End: last }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        moveTo(next);
      });
    `,
    tests: [
      { name: 'ArrowRight moves focus and the single tab stop', code: `getByRole('button', { name: 'Bold' }).focus();
await userEvent.keyboard('{ArrowRight}');
assert.equal(document.activeElement.textContent, 'Italic');
assert.deepStrictEqual(getAllByRole('button').map((b) => b.getAttribute('tabindex')), ['-1', '0', '-1']);` },
      { name: 'arrows wrap at both ends', code: `getByRole('button', { name: 'Bold' }).focus();
await userEvent.keyboard('{ArrowLeft}');
assert.equal(document.activeElement.textContent, 'Underline');
await userEvent.keyboard('{ArrowRight}');
assert.equal(document.activeElement.textContent, 'Bold');` },
      { name: 'Home and End jump to the ends', code: `getByRole('button', { name: 'Italic' }).focus();
await userEvent.keyboard('{End}');
assert.equal(document.activeElement.textContent, 'Underline');
await userEvent.keyboard('{Home}');
assert.equal(document.activeElement.textContent, 'Bold');
assert.deepStrictEqual(getAllByRole('button').map((b) => b.getAttribute('tabindex')), ['0', '-1', '-1']);` },
      { name: 'Tab comes back to the last focused button', code: `getByRole('button', { name: 'Bold' }).focus();
await userEvent.keyboard('{ArrowRight}{ArrowRight}');
document.activeElement.blur();
await userEvent.tab();
assert.equal(document.activeElement.textContent, 'Underline');` },
      { name: 'other keys are left alone', code: `getByRole('button', { name: 'Bold' }).focus();
const ev = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
document.activeElement.dispatchEvent(ev);
assert.equal(ev.defaultPrevented, false);
assert.equal(document.activeElement.textContent, 'Bold');` },
    ],
    hints: ['Find the current index with `buttons.indexOf(document.activeElement)`.', 'Compute the next index per key, then set every `tabIndex` and call `.focus()` on the new one.'],
    explanation: 'A roving tabindex keeps exactly one item in the Tab order (`tabindex="0"`) and moves that slot with the arrow keys, so a keyboard user tabs into the toolbar once and tabs out once instead of stepping through every button. Remembering the last position means Tab returns to where the user left off. Only the handled keys call `preventDefault`, so typing shortcuts elsewhere keep working.',
  }),
  domEx({
    slug: 'dom-dialog-focus', title: 'Open and close a dialog with focus',
    html: DIALOG,
    prompt: [
      'Real DOM. The page:',
      '```html\n' + DIALOG + '\n```',
      'When this module loads, wire the dialog:',
      '- **Edit profile** shows it (remove `hidden`) and moves focus to the Name field;',
      '- **Close**, or `Escape` pressed while focus is inside the dialog, hides it again and returns focus to the button that opened it.',
    ].join('\n\n'),
    starter: code`
      const opener = document.querySelector('#open');
      const dialog = document.querySelector('#dialog');

      opener.addEventListener('click', () => {
        dialog.hidden = false;
      });
    `,
    solution: code`
      const opener = document.querySelector('#open');
      const dialog = document.querySelector('#dialog');

      function close() {
        dialog.hidden = true;
        opener.focus();
      }

      opener.addEventListener('click', () => {
        dialog.hidden = false;
        dialog.querySelector('input').focus();
      });
      document.querySelector('#close').addEventListener('click', close);
      dialog.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') close();
      });
    `,
    tests: [
      { name: 'opening moves focus into the dialog', code: `await userEvent.click(getByRole('button', { name: 'Edit profile' }));
assert.ok(getByRole('dialog', { name: 'Edit profile' }));
assert.ok(document.activeElement === getByLabelText('Name'), 'focus should be on the Name field');` },
      { name: 'Escape closes and returns focus to the opener', code: `await userEvent.click(getByRole('button', { name: 'Edit profile' }));
await userEvent.keyboard('{Escape}');
assert.equal(queryByRole('dialog'), null);
assert.ok(document.activeElement === getByRole('button', { name: 'Edit profile' }), 'focus should return to the opener');` },
      { name: 'Close does the same', code: `await userEvent.click(getByRole('button', { name: 'Edit profile' }));
await userEvent.click(getByRole('button', { name: 'Close' }));
assert.equal(queryByRole('dialog'), null);
assert.ok(document.activeElement === getByRole('button', { name: 'Edit profile' }), 'focus should return to the opener');` },
      { name: 'other keys do not close it', code: `await userEvent.click(getByRole('button', { name: 'Edit profile' }));
await userEvent.keyboard('Ada');
assert.ok(getByRole('dialog', { name: 'Edit profile' }));
assert.equal(getByLabelText('Name').value, 'Ada');` },
    ],
    hints: ['After showing the dialog, call `.focus()` on its first field.', 'One `close()` function, used by the button and by a `keydown` listener that checks `event.key === "Escape"`.'],
    explanation: 'Focus is where keyboard and screen reader users are. If it stays on the opener behind the dialog, they cannot reach the dialog; if it is dropped on `<body>` when the dialog closes, they lose their place. Moving focus in on open and back to the opener on close is the minimum contract for any dialog, and the native `<dialog>` element with `showModal()` does the same for you.',
  }),
  explain({
    slug: 'explain-native-button', title: 'Explain it back: why a real button',
    prompt: 'A teammate built a clickable `<div class="btn" onclick="save()">Save</div>`. In 2–3 sentences, explain what keyboard and screen reader users lose compared with `<button>`, and what the div would need to match it.',
    solution: 'A div is not focusable, has no role and ignores Enter and Space, so keyboard users cannot reach or press it and screen readers do not announce it as a button. To match <button> it would need role="button", tabindex="0" and a keydown handler for Enter and Space, plus disabled handling; using <button type="button"> gives all of that for free.',
    rubric: [
      { id: 'focus-and-keys', label: 'Says the div is not focusable and does not respond to Enter/Space.' },
      { id: 'role-announced', label: 'Says assistive technology does not announce it as a button (no role or name semantics).' },
      { id: 'what-it-needs', label: 'Lists what the div would need (role, tabindex, key handling) or recommends the native button.' },
    ],
    explanation: 'The first rule of ARIA is to use the native element when one exists. Every piece of behaviour you rebuild on a div is a piece you can forget.',
  }),
];

// ---------------------------------------------------------------- rendering / building-nodes

const UNSAFE_COMMENTS = code`
  export function renderComments(list, comments) {
    if (comments.length === 0) {
      list.innerHTML = '<li>No comments yet</li>';
      return;
    }
    list.innerHTML = comments
      .map((c) => '<li><strong>' + c.author + '</strong> <span>' + c.body + '</span></li>')
      .join('');
  }
`;

export const BUILDING = [
  domEx({
    slug: 'dom-render-comments', title: 'Fix the comment renderer', tier: 'core', format: 'debugging',
    html: '<ul id="comments"></ul>',
    prompt: [
      'Real DOM. The starter renders comments by gluing strings into `innerHTML`. A comment body of `<img src=x onerror="alert(1)">` becomes a real image whose error handler runs: stored XSS.',
      'Rewrite `renderComments(list, comments)` with DOM methods so user data is always text:',
      '- one `<li>` per comment: `<strong>` with the author, a space, then a `<span>` with the body;',
      '- calling it again replaces the old rows (no duplicates);',
      '- an empty array renders a single `<li>` reading `No comments yet`.',
    ].join('\n\n'),
    starter: UNSAFE_COMMENTS,
    solution: code`
      export function renderComments(list, comments) {
        if (comments.length === 0) {
          const empty = document.createElement('li');
          empty.textContent = 'No comments yet';
          list.replaceChildren(empty);
          return;
        }
        list.replaceChildren(...comments.map((c) => {
          const li = document.createElement('li');
          const author = document.createElement('strong');
          author.textContent = c.author;
          const body = document.createElement('span');
          body.textContent = c.body;
          li.append(author, ' ', body);
          return li;
        }));
      }
    `,
    tests: [
      { name: 'markup in a body stays text', code: `assert.equal(typeof mod.renderComments, 'function', 'export a function named renderComments');
const list = document.querySelector('#comments');
mod.renderComments(list, [{ author: 'Mallory', body: '<img src=x onerror="alert(1)">' }]);
assert.equal(list.querySelector('img'), null, 'no <img> element may be created');
assert.ok(getByText('<img src=x onerror="alert(1)">'));` },
      { name: 'markup in an author name stays text', code: `const list = document.querySelector('#comments');
mod.renderComments(list, [{ author: '</strong><b>boss</b>', body: 'hi' }]);
assert.equal(list.querySelector('b'), null);
assert.equal(within(list).getByText('</strong><b>boss</b>').tagName, 'STRONG');` },
      { name: 'author in <strong>, body in <span>', code: `const list = document.querySelector('#comments');
mod.renderComments(list, [{ author: 'Ada', body: 'Nice' }, { author: 'Lin', body: 'Agreed' }]);
assert.deepStrictEqual(getAllByRole('listitem').map((li) => li.textContent), ['Ada Nice', 'Lin Agreed']);
assert.equal(within(list).getByText('Ada').tagName, 'STRONG');
assert.equal(within(list).getByText('Agreed').tagName, 'SPAN');` },
      { name: 'rendering again replaces the rows', code: `const list = document.querySelector('#comments');
mod.renderComments(list, [{ author: 'Ada', body: 'one' }, { author: 'Ada', body: 'two' }]);
mod.renderComments(list, [{ author: 'Lin', body: 'three' }]);
assert.deepStrictEqual(getAllByRole('listitem').map((li) => li.textContent), ['Lin three']);` },
      { name: 'no comments shows the empty state', code: `const list = document.querySelector('#comments');
mod.renderComments(list, [{ author: 'Ada', body: 'old' }]);
mod.renderComments(list, []);
assert.deepStrictEqual(getAllByRole('listitem').map((li) => li.textContent), ['No comments yet']);` },
    ],
    hints: ['`document.createElement` plus `textContent` never parses markup.', '`list.replaceChildren(...rows)` removes the old rows and inserts the new ones in one call.'],
    explanation: '`innerHTML` hands the whole string to the HTML parser, so any `<` in user data becomes markup. Setting `textContent` (or passing strings to `append`) creates text nodes, which the browser never interprets. `replaceChildren` makes re-rendering idempotent. Escaping strings by hand is the fallback for server templates; in the browser, DOM methods are the safe default.',
  }),
  explain({
    slug: 'explain-textcontent-safe', title: 'Explain it back: textContent vs innerHTML',
    prompt: 'In 2–3 sentences, explain why `el.textContent = userInput` is safe while `el.innerHTML = userInput` is not, and name one case where escaping the string still is not enough.',
    solution: 'innerHTML sends the string through the HTML parser, so tags and event-handler attributes in user input become live elements and scripts run. textContent creates a single text node, which is never parsed. Escaping is not enough for URLs: an escaped "javascript:alert(1)" placed in href is still a working javascript: link, so the scheme must be checked.',
    rubric: [
      { id: 'parser', label: 'Says `innerHTML` parses the string as HTML, so markup and handlers in user data become live.' },
      { id: 'text-node', label: 'Says `textContent` creates text that is never parsed as markup.' },
      { id: 'beyond-escaping', label: 'Names a context where escaping is not enough (URL schemes in `href`/`src`, inline scripts, event attributes).' },
    ],
    explanation: 'The safe default is "data goes in as text". Each other context (attributes, URLs, CSS) has its own rule, which the next lessons cover.',
    skills: ['injection-defense'],
  }),
];

// ---------------------------------------------------------------- rendering / keyed-lists

export const KEYED = [
  domEx({
    slug: 'dom-keyed-render', title: 'Reorder without losing checkboxes', tier: 'core',
    html: '<ul id="list"></ul>',
    prompt: [
      'Real DOM. Export `renderList(list, items)`; each item is `{ id, label }`. Each row is',
      '```html\n<li data-key="ID"><label><input type="checkbox"> <span>LABEL</span></label></li>\n```',
      'Render by **key**:',
      '- reuse the existing `<li>` for an id that is already on the page (update its label text, keep the node);',
      '- create rows for new ids and remove rows whose id is gone;',
      '- leave the rows in the order of `items`.',
      'Rebuilding every row from scratch would uncheck the boxes the user ticked; the tests check that a ticked row stays ticked after a reorder.',
    ].join('\n\n'),
    starter: code`
      export function renderList(list, items) {
        // Rebuilds every row: checked boxes are lost on each render.
        list.innerHTML = '';
        for (const item of items) {
          const li = document.createElement('li');
          li.dataset.key = String(item.id);
          const label = document.createElement('label');
          const box = document.createElement('input');
          box.type = 'checkbox';
          const text = document.createElement('span');
          text.textContent = item.label;
          label.append(box, ' ', text);
          li.append(label);
          list.append(li);
        }
      }
    `,
    solution: code`
      function createRow(id) {
        const li = document.createElement('li');
        li.dataset.key = id;
        const label = document.createElement('label');
        const box = document.createElement('input');
        box.type = 'checkbox';
        label.append(box, ' ', document.createElement('span'));
        li.append(label);
        return li;
      }

      export function renderList(list, items) {
        const existing = new Map([...list.children].map((li) => [li.dataset.key, li]));
        const rows = items.map((item) => {
          const key = String(item.id);
          const li = existing.get(key) ?? createRow(key);
          li.querySelector('span').textContent = item.label;
          return li;
        });
        list.replaceChildren(...rows);
      }
    `,
    tests: [
      { name: 'renders one labelled row per item', code: `assert.equal(typeof mod.renderList, 'function', 'export a function named renderList');
const list = document.querySelector('#list');
mod.renderList(list, [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }]);
assert.deepStrictEqual(getAllByRole('listitem').map((li) => li.dataset.key), ['a', 'b']);
assert.ok(getByLabelText('Alpha'));
assert.ok(getByLabelText('Beta'));` },
      { name: 'a ticked row stays ticked after a reorder', code: `const list = document.querySelector('#list');
mod.renderList(list, [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }, { id: 'c', label: 'Gamma' }]);
await userEvent.click(getByLabelText('Beta'));
mod.renderList(list, [{ id: 'c', label: 'Gamma' }, { id: 'b', label: 'Beta' }, { id: 'a', label: 'Alpha' }]);
assert.deepStrictEqual(getAllByRole('listitem').map((li) => li.textContent.trim()), ['Gamma', 'Beta', 'Alpha']);
assert.equal(getByLabelText('Beta').checked, true);
assert.equal(getByLabelText('Alpha').checked, false);` },
      { name: 'the same node is reused for the same key', code: `const list = document.querySelector('#list');
mod.renderList(list, [{ id: 1, label: 'One' }, { id: 2, label: 'Two' }]);
const before = list.querySelector('[data-key="2"]');
mod.renderList(list, [{ id: 2, label: 'Two (edited)' }, { id: 1, label: 'One' }]);
assert.ok(list.querySelector('[data-key="2"]') === before, 'the row for id 2 should be the same element');
assert.ok(getByLabelText('Two (edited)'));` },
      { name: 'gone rows are removed, new rows created', code: `const list = document.querySelector('#list');
mod.renderList(list, [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }]);
await userEvent.click(getByLabelText('Beta'));
mod.renderList(list, [{ id: 'b', label: 'Beta' }, { id: 'd', label: 'Delta' }]);
assert.deepStrictEqual(getAllByRole('listitem').map((li) => li.dataset.key), ['b', 'd']);
assert.equal(getByLabelText('Beta').checked, true);
assert.equal(getByLabelText('Delta').checked, false);
assert.equal(queryByLabelText('Alpha'), null);` },
    ],
    hints: ['Index the current rows in a `Map` by `li.dataset.key` before building the new list.', 'For each item, take the existing row or create one, set its label text, then `list.replaceChildren(...rows)` moves them into order.'],
    explanation: 'State that lives in the DOM (a checkbox\'s `checked`, an input\'s value, focus, scroll position) belongs to a specific node. Keyed rendering finds that node again by id and moves it, so the state travels with the row. `replaceChildren` with existing nodes moves them instead of copying, and drops whatever is not in the new list. This is the same job React\'s `key` does for components.',
  }),
  explain({
    slug: 'explain-keys', title: 'Explain it back: keys and DOM state',
    prompt: 'In 2–3 sentences, explain why rebuilding every row on each render loses a checkbox the user ticked, and how matching rows by a stable id fixes it. Why is the array index not a good key?',
    solution: 'The checked state lives on the input element itself, so throwing the rows away and creating new ones resets every box. Reusing the existing row for the same id keeps that element and its state, and only moves it. The index is not stable: after a delete or reorder, index 1 points at a different item, so the state ends up on the wrong row.',
    rubric: [
      { id: 'state-in-node', label: 'Says the checked state belongs to the DOM element, which a rebuild replaces.' },
      { id: 'reuse-by-id', label: 'Explains that matching by id reuses (moves) the same element, keeping its state.' },
      { id: 'index-unstable', label: 'Explains that an index changes meaning after inserts, deletes or reorders, attaching state to the wrong item.' },
    ],
    explanation: 'Keys are identity. Anything that can move needs an identity that moves with it.',
  }),
];

// ---------------------------------------------------------------- rendering / escaping-contexts (new lesson)

export const ESCAPING = [
  domEx({
    slug: 'dom-safe-profile-link', title: 'Only link to http and https', tier: 'core',
    html: '<p id="profile"></p>',
    prompt: [
      'Real DOM. Export `renderProfile(el, user)`; `user` is `{ name, website }` straight from a profile form.',
      '- If `website` parses as an absolute URL with `new URL(website)` and its `protocol` is `http:` or `https:`, render a link: `<a href="…" rel="noopener noreferrer">NAME</a>`.',
      '- Otherwise (a `javascript:` URL, a typo, an empty string) render just the name as text, with no link.',
      'Replace whatever `el` contained before. Use DOM methods: the name is text, and the URL goes in through `href`, never through `innerHTML`.',
    ].join('\n\n'),
    starter: code`
      export function renderProfile(el, user) {
        // Escaping the URL does not stop a javascript: link.
        const a = document.createElement('a');
        a.href = user.website;
        a.textContent = user.name;
        el.replaceChildren(a);
      }
    `,
    solution: code`
      function safeUrl(value) {
        try {
          const url = new URL(value);
          return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
        } catch {
          return null;
        }
      }

      export function renderProfile(el, user) {
        const href = safeUrl(user.website);
        if (!href) {
          el.replaceChildren(document.createTextNode(user.name));
          return;
        }
        const a = document.createElement('a');
        a.href = href;
        a.rel = 'noopener noreferrer';
        a.textContent = user.name;
        el.replaceChildren(a);
      }
    `,
    tests: [
      { name: 'an https website becomes a link', code: `assert.equal(typeof mod.renderProfile, 'function', 'export a function named renderProfile');
const el = document.querySelector('#profile');
mod.renderProfile(el, { name: 'Ada', website: 'https://ada.example/about' });
const link = getByRole('link', { name: 'Ada' });
assert.equal(link.href, 'https://ada.example/about');
assert.equal(link.getAttribute('rel'), 'noopener noreferrer');` },
      { name: 'a javascript: URL renders no link', code: `const el = document.querySelector('#profile');
mod.renderProfile(el, { name: 'Mallory', website: 'javascript:alert(1)' });
assert.equal(queryByRole('link'), null);
assert.equal(el.textContent, 'Mallory');` },
      { name: 'case and leading spaces do not sneak past the check', code: `const el = document.querySelector('#profile');
mod.renderProfile(el, { name: 'Mallory', website: '  JaVaScRiPt:alert(1)' });
assert.equal(queryByRole('link'), null);
mod.renderProfile(el, { name: 'Mallory', website: 'data:text/html,<script>alert(1)</script>' });
assert.equal(queryByRole('link'), null);` },
      { name: 'text that is not an absolute URL renders no link', code: `const el = document.querySelector('#profile');
mod.renderProfile(el, { name: 'Lin', website: 'lin.example' });
assert.equal(queryByRole('link'), null);
mod.renderProfile(el, { name: 'Lin', website: '' });
assert.equal(queryByRole('link'), null);
assert.equal(el.textContent, 'Lin');` },
      { name: 'the name stays text and old content is replaced', code: `const el = document.querySelector('#profile');
mod.renderProfile(el, { name: 'Old', website: 'http://old.example/' });
mod.renderProfile(el, { name: '<b>Bo</b>', website: 'http://bo.example/' });
assert.equal(el.querySelector('b'), null);
assert.equal(getAllByRole('link').length, 1);
assert.ok(getByRole('link', { name: '<b>Bo</b>' }));` },
    ],
    hints: ['`new URL(value)` throws for anything that is not an absolute URL; wrap it in `try`/`catch`.', 'Compare `url.protocol` against an allowlist (`http:`, `https:`). The parser has already lowercased it and stripped leading spaces.'],
    explanation: 'HTML escaping protects the markup, but a URL attribute has its own meaning: `javascript:` and `data:` URLs run code or render documents when followed. Parsing with `new URL` and allowlisting the scheme handles case tricks, leading whitespace and embedded tabs the same way the browser does, which a `startsWith("javascript:")` check does not. A Content-Security-Policy that blocks inline script is the second layer if a check like this is ever missed.',
    skills: ['injection-defense'],
  }),
  explain({
    slug: 'explain-escaping-contexts', title: 'Explain it back: one rule per context',
    prompt: 'In 2–3 sentences, explain why "escape everything with `escapeHtml`" is not a complete XSS defence, using the `href` attribute as the example, and what a Content-Security-Policy adds on top.',
    solution: 'escapeHtml stops user text from closing a tag or attribute, but "javascript:alert(1)" contains nothing to escape, so in an href it is still a working script link. URLs need their own rule: parse them and allow only http and https. A CSP that forbids inline script is a second layer: if an injection slips through, the browser refuses to run it.',
    rubric: [
      { id: 'escape-scope', label: 'Says HTML escaping only stops markup from breaking out, not dangerous values that contain no special characters.' },
      { id: 'url-rule', label: 'Gives the URL rule: parse and allowlist schemes (http/https).' },
      { id: 'csp-layer', label: 'Describes CSP as a second layer that blocks inline or unknown scripts when the first defence fails.' },
    ],
    explanation: 'Each output context (element text, attribute, URL, script, CSS) has its own encoding rule. Use the DOM APIs for text and attributes, allowlists for URLs, and CSP as defence in depth.',
    skills: ['injection-defense'],
  }),
];

// ---------------------------------------------------------------- storage / storage-semantics

const DRAFT = '<label for="comment">Comment</label>\n<textarea id="comment"></textarea>\n<p id="saved" role="status"></p>';

export const STORAGE = [
  domEx({
    slug: 'dom-remember-draft', title: 'Keep a draft across reloads', tier: 'core',
    html: DRAFT,
    prompt: [
      'Real DOM with a real `localStorage`. The page:',
      '```html\n' + DRAFT + '\n```',
      'Export `mount(storage = localStorage)`. The tests call it once per simulated page load.',
      '- On mount, read the key `draft:comment`. A valid draft is JSON for `{ v: 1, text: <string> }`: put its text in the textarea and write `Draft restored` into the status.',
      '- Anything else under that key (bad JSON, a different shape) must not crash the page: remove the key and start empty.',
      '- On every `input` event, save `{ v: 1, text }` as JSON under the same key.',
    ].join('\n\n'),
    starter: code`
      export function mount(storage = localStorage) {
        const box = document.querySelector('#comment');
        box.value = JSON.parse(storage.getItem('draft:comment')).text;
        box.addEventListener('input', () => {
          storage.setItem('draft:comment', box.value);
        });
      }
    `,
    solution: code`
      const KEY = 'draft:comment';

      function readDraft(storage) {
        const raw = storage.getItem(KEY);
        if (raw === null) return null;
        try {
          const data = JSON.parse(raw);
          if (data && data.v === 1 && typeof data.text === 'string') return data.text;
        } catch {}
        storage.removeItem(KEY);
        return null;
      }

      export function mount(storage = localStorage) {
        const box = document.querySelector('#comment');
        const text = readDraft(storage);
        if (text !== null) {
          box.value = text;
          document.querySelector('#saved').textContent = 'Draft restored';
        }
        box.addEventListener('input', () => {
          storage.setItem(KEY, JSON.stringify({ v: 1, text: box.value }));
        });
      }
    `,
    tests: [
      { name: 'typing saves a versioned JSON draft', code: `assert.equal(typeof mod.mount, 'function', 'export a function named mount');
localStorage.clear();
mod.mount();
await userEvent.type(getByLabelText('Comment'), 'Hi');
assert.deepStrictEqual(JSON.parse(localStorage.getItem('draft:comment')), { v: 1, text: 'Hi' });` },
      { name: 'the next page load restores it', code: `localStorage.clear();
localStorage.setItem('draft:comment', JSON.stringify({ v: 1, text: 'Saved text' }));
mod.mount();
assert.equal(getByLabelText('Comment').value, 'Saved text');
assert.equal(getByRole('status').textContent, 'Draft restored');` },
      { name: 'no draft: empty box, no message', code: `localStorage.clear();
mod.mount();
assert.equal(getByLabelText('Comment').value, '');
assert.equal(getByRole('status').textContent, '');` },
      { name: 'corrupt JSON is removed, not thrown', code: `localStorage.clear();
localStorage.setItem('draft:comment', '{oops');
mod.mount();
assert.equal(getByLabelText('Comment').value, '');
assert.equal(localStorage.getItem('draft:comment'), null);` },
      { name: 'a draft of the wrong shape is removed', code: `localStorage.clear();
localStorage.setItem('draft:comment', JSON.stringify('just text'));
mod.mount();
assert.equal(localStorage.getItem('draft:comment'), null);
localStorage.setItem('draft:comment', JSON.stringify({ v: 2, text: 'future format' }));
mod.mount();
assert.equal(localStorage.getItem('draft:comment'), null);` },
      { name: 'uses the storage it is given', code: `localStorage.clear();
const map = new Map([['draft:comment', JSON.stringify({ v: 1, text: 'from fake' })]]);
const fake = { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
mod.mount(fake);
assert.equal(getByLabelText('Comment').value, 'from fake');
await userEvent.type(getByLabelText('Comment'), '!');
assert.deepStrictEqual(JSON.parse(map.get('draft:comment')), { v: 1, text: 'from fake!' });
assert.equal(localStorage.getItem('draft:comment'), null);` },
    ],
    hints: ['`getItem` returns `null` for a missing key; `JSON.parse` throws on bad text.', 'Check the parsed value\'s shape (`v === 1`, `typeof text === "string"`) before trusting it, and `removeItem` when it fails.'],
    explanation: 'Storage outlives your code: a value written by last month\'s version, a half-written value or a hand-edited one will be there on the next load. Treat it like any untrusted input: parse inside `try`, check the shape, and discard what you cannot read instead of crashing the page. A version field lets a later release migrate old drafts. Passing the storage in makes the module testable with a fake.',
  }),
  explain({
    slug: 'explain-storage-strings', title: 'Explain it back: storage is strings',
    prompt: 'In 2–3 sentences, explain what `localStorage.setItem("count", 1)` followed by `getItem("count") + 1` gives and why, and how you store and read an object safely.',
    solution: 'Storage only holds strings, so setItem converts 1 to "1" and getItem returns "1"; adding 1 concatenates and gives "11". Objects must be stored with JSON.stringify and read back with JSON.parse inside try/catch, then checked for the expected shape, because the stored value may be missing, corrupt or from an older version.',
    rubric: [
      { id: 'strings-only', label: 'Says values are converted to strings and the result is "11" (string concatenation).' },
      { id: 'json-roundtrip', label: 'Says objects go through `JSON.stringify` / `JSON.parse`.' },
      { id: 'defensive-read', label: 'Mentions guarding the read (try/catch, shape or version check) because stored data can be bad.' },
    ],
    explanation: 'Every storage bug in this lesson starts from forgetting one of those two facts: it is strings, and it is old data.',
  }),
];

// ---------------------------------------------------------------- storage / persistence-patterns

const THEME = '<p>Theme: <span id="theme-name"></span></p>';

export const PERSISTENCE = [
  domEx({
    slug: 'dom-cross-tab-theme', title: 'Follow a setting changed in another tab', tier: 'core',
    html: THEME,
    prompt: [
      'Real DOM. Settings live in `localStorage` under `settings` as JSON `{ theme: "light" | "dark" }`. The page shows `<span id="theme-name">`.',
      'Export `mount(win = window)`:',
      '- show the stored theme on mount, or `light` when nothing valid is stored;',
      '- listen for the `storage` event on `win`, which fires in **other** tabs when one tab writes. When `event.key` is `settings`, show the theme from `event.newValue`. When `event.key` is `null` (another tab called `localStorage.clear()`) or `newValue` is `null` or unreadable, show `light`. Ignore events for other keys.',
    ].join('\n\n'),
    starter: code`
      export function mount(win = window) {
        const out = document.querySelector('#theme-name');
        out.textContent = JSON.parse(localStorage.getItem('settings')).theme;
      }
    `,
    solution: code`
      function themeFrom(raw) {
        try {
          const theme = JSON.parse(raw)?.theme;
          return theme === 'dark' || theme === 'light' ? theme : 'light';
        } catch {
          return 'light';
        }
      }

      export function mount(win = window) {
        const out = document.querySelector('#theme-name');
        out.textContent = themeFrom(localStorage.getItem('settings'));
        win.addEventListener('storage', (event) => {
          if (event.key !== null && event.key !== 'settings') return;
          out.textContent = event.key === null ? 'light' : themeFrom(event.newValue);
        });
      }
    `,
    tests: [
      { name: 'shows the stored theme, else light', code: `assert.equal(typeof mod.mount, 'function', 'export a function named mount');
localStorage.clear();
mod.mount();
assert.equal(document.querySelector('#theme-name').textContent, 'light');
document.body.innerHTML = '<p>Theme: <span id="theme-name"></span></p>';
localStorage.setItem('settings', JSON.stringify({ theme: 'dark' }));
mod.mount();
assert.equal(document.querySelector('#theme-name').textContent, 'dark');
localStorage.clear();` },
      { name: 'a write in another tab updates the page', code: `localStorage.clear();
mod.mount();
window.dispatchEvent(new StorageEvent('storage', { key: 'settings', oldValue: null, newValue: JSON.stringify({ theme: 'dark' }) }));
assert.equal(document.querySelector('#theme-name').textContent, 'dark');` },
      { name: 'other keys are ignored', code: `localStorage.clear();
mod.mount();
window.dispatchEvent(new StorageEvent('storage', { key: 'settings', newValue: JSON.stringify({ theme: 'dark' }) }));
window.dispatchEvent(new StorageEvent('storage', { key: 'cart', newValue: '[1,2]' }));
assert.equal(document.querySelector('#theme-name').textContent, 'dark');` },
      { name: 'clear() in another tab and removed or bad values fall back to light', code: `localStorage.clear();
mod.mount();
const fire = (init) => window.dispatchEvent(new StorageEvent('storage', init));
fire({ key: 'settings', newValue: JSON.stringify({ theme: 'dark' }) });
fire({ key: null, newValue: null });
assert.equal(document.querySelector('#theme-name').textContent, 'light');
fire({ key: 'settings', newValue: JSON.stringify({ theme: 'dark' }) });
fire({ key: 'settings', newValue: null });
assert.equal(document.querySelector('#theme-name').textContent, 'light');
fire({ key: 'settings', newValue: JSON.stringify({ theme: 'dark' }) });
fire({ key: 'settings', newValue: '{not json' });
assert.equal(document.querySelector('#theme-name').textContent, 'light');` },
      { name: 'listens on the window it is given', code: `localStorage.clear();
const fake = new EventTarget();
mod.mount(fake);
const ev = new Event('storage');
Object.assign(ev, { key: 'settings', newValue: JSON.stringify({ theme: 'dark' }) });
fake.dispatchEvent(ev);
assert.equal(document.querySelector('#theme-name').textContent, 'dark');` },
    ],
    hints: ['`win.addEventListener("storage", …)`; the event has `key`, `oldValue` and `newValue`.', '`key === null` means the other tab cleared everything; parse `newValue` inside `try`.'],
    explanation: 'The `storage` event is how tabs of the same origin keep in sync: it fires in every **other** tab when one writes, never in the tab that wrote. It carries the key and the new string, which can be `null` (removed) or anything another version of your app wrote, so it gets the same defensive parsing as `getItem`. Taking `win` as a parameter lets tests and other windows drive it.',
  }),
  explain({
    slug: 'explain-where-to-store', title: 'Explain it back: where should it live?',
    prompt: 'In 2–3 sentences, explain what belongs in `localStorage` and what must not, using a session token and a list draft as the two examples.',
    solution: 'localStorage is readable by any script on the origin, survives the tab and is synchronous, so it suits small, non-secret preferences and drafts that can be lost. A session token must not go there, because one XSS bug lets an attacker read it; it belongs in an HttpOnly cookie. A list draft is fine, versioned and parsed defensively, with the server as the source of truth.',
    rubric: [
      { id: 'readable-by-scripts', label: 'Says any script on the origin can read localStorage, so secrets do not belong there.' },
      { id: 'token-cookie', label: 'Puts the session token in an HttpOnly cookie (or keeps it out of storage).' },
      { id: 'draft-ok', label: 'Says a draft or preference is fine, as loseable data with the server as the source of truth.' },
    ],
    explanation: 'Storage is a convenience cache for the user, not a vault and not a database.',
  }),
];

// ---------------------------------------------------------------- network-routing / fetch-abort

const SEARCH = '<form id="search" role="search"><label>Search <input name="q" type="search"></label></form>\n<p id="status" role="status"></p>\n<ul id="results"></ul>';
const FAKE_FETCH = `const calls = [];
const fakeFetch = (url, opts = {}) => new Promise((resolve, reject) => {
  const call = { url, opts, respond: (status, body) => resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })) };
  calls.push(call);
  opts.signal?.addEventListener('abort', () => reject(new DOMException('The operation was aborted.', 'AbortError')));
});
const flush = () => new Promise((r) => setTimeout(r, 0));
const search = (value) => { const box = getByRole('searchbox', { name: 'Search' }); fireEvent.input(box, { target: { value } }); };
const texts = () => queryAllByRole('listitem').map((li) => li.textContent);
`;

export const FETCH = [
  domEx({
    slug: 'dom-search-box', title: 'A search box that cancels stale requests', tier: 'core',
    html: SEARCH,
    prompt: [
      'Real DOM. The page:',
      '```html\n' + SEARCH + '\n```',
      'Export `mount({ fetch })` (the tests pass a fake `fetch` that behaves like the real one, including rejecting with an `AbortError` when its signal aborts). On every `input` event of the search box:',
      '1. Abort the previous request, if any.',
      '2. If the trimmed query is empty: clear the results and the status, and do not fetch.',
      '3. Otherwise set the status to `Searching…` and call `fetch("/api/search?q=" + encodeURIComponent(query), { signal })`.',
      '4. On a 2xx response, render one `<li>` per string in the JSON array and set the status to `N found`. On any other status, clear the results and set `Search failed (STATUS)`.',
      '5. An aborted request must not change the page.',
    ].join('\n\n'),
    starter: code`
      export function mount({ fetch }) {
        const box = document.querySelector('#search input');
        const status = document.querySelector('#status');
        const results = document.querySelector('#results');
        box.addEventListener('input', async () => {
          status.textContent = 'Searching…';
          const res = await fetch('/api/search?q=' + box.value);
          const names = await res.json();
          results.replaceChildren(...names.map((n) => Object.assign(document.createElement('li'), { textContent: n })));
          status.textContent = names.length + ' found';
        });
      }
    `,
    solution: code`
      export function mount({ fetch }) {
        const box = document.querySelector('#search input');
        const status = document.querySelector('#status');
        const results = document.querySelector('#results');
        let controller = null;

        box.addEventListener('input', async () => {
          controller?.abort();
          const query = box.value.trim();
          if (!query) {
            controller = null;
            results.replaceChildren();
            status.textContent = '';
            return;
          }
          const mine = new AbortController();
          controller = mine;
          status.textContent = 'Searching…';
          try {
            const res = await fetch('/api/search?q=' + encodeURIComponent(query), { signal: mine.signal });
            if (!res.ok) {
              results.replaceChildren();
              status.textContent = 'Search failed (' + res.status + ')';
              return;
            }
            const names = await res.json();
            if (mine.signal.aborted) return;
            results.replaceChildren(...names.map((name) => {
              const li = document.createElement('li');
              li.textContent = name;
              return li;
            }));
            status.textContent = names.length + ' found';
          } catch (err) {
            if (err.name !== 'AbortError') throw err;
          }
        });
      }
    `,
    tests: [
      { name: 'encodes the query and shows Searching…', code: FAKE_FETCH + `assert.equal(typeof mod.mount, 'function', 'export a function named mount');
mod.mount({ fetch: fakeFetch });
search('a&b c');
assert.equal(calls.length, 1);
assert.equal(calls[0].url, '/api/search?q=a%26b%20c');
assert.ok(calls[0].opts.signal, 'pass an AbortSignal');
assert.equal(getByRole('status').textContent, 'Searching…');` },
      { name: 'renders results and the count', code: FAKE_FETCH + `mod.mount({ fetch: fakeFetch });
search('ad');
calls[0].respond(200, ['Ada', 'Adele']);
await waitFor(() => assert.deepStrictEqual(texts(), ['Ada', 'Adele']));
assert.equal(getByRole('status').textContent, '2 found');` },
      { name: 'a newer query aborts the older one, whose result never shows', code: FAKE_FETCH + `mod.mount({ fetch: fakeFetch });
search('a');
search('ad');
assert.equal(calls[0].opts.signal.aborted, true, 'the first request should be aborted');
assert.equal(calls[1].opts.signal.aborted, false);
await flush();
assert.equal(getByRole('status').textContent, 'Searching…', 'an aborted request must not change the page');
calls[1].respond(200, ['Ada']);
calls[0].respond(200, ['Alan', 'Ada', 'Amy']);
await waitFor(() => assert.equal(getByRole('status').textContent, '1 found'));
await flush();
assert.deepStrictEqual(texts(), ['Ada']);` },
      { name: 'a failed response is shown, not rendered as data', code: FAKE_FETCH + `mod.mount({ fetch: fakeFetch });
search('ok');
calls[0].respond(200, ['One']);
await waitFor(() => assert.deepStrictEqual(texts(), ['One']));
search('boom');
calls[1].respond(503, { error: 'busy' });
await waitFor(() => assert.equal(getByRole('status').textContent, 'Search failed (503)'));
assert.deepStrictEqual(texts(), []);` },
      { name: 'an empty query clears the page and does not fetch', code: FAKE_FETCH + `mod.mount({ fetch: fakeFetch });
search('ad');
calls[0].respond(200, ['Ada']);
await waitFor(() => assert.deepStrictEqual(texts(), ['Ada']));
search('   ');
assert.equal(calls.length, 1, 'no request for an empty query');
assert.deepStrictEqual(texts(), []);
assert.equal(getByRole('status').textContent, '');` },
      { name: 'clearing the box also cancels the request in flight', code: FAKE_FETCH + `mod.mount({ fetch: fakeFetch });
search('slow');
search('');
assert.equal(calls[0].opts.signal.aborted, true);
await flush();
assert.equal(getByRole('status').textContent, '');` },
    ],
    hints: ['Keep the current `AbortController` in a variable outside the listener; call `abort()` on it first thing.', '`fetch` resolves for 404 and 503 too: check `res.ok` before reading the body as results.', 'Catch the `AbortError` and return quietly; rethrow anything else.'],
    explanation: 'Typing fires one request per keystroke, and responses can arrive in any order, so without cancellation an old, slow response can overwrite the newest results. Aborting the previous controller both saves bandwidth and makes the stale `fetch` reject with an `AbortError`, which the handler swallows. `fetch` only rejects for network failures and aborts; HTTP errors arrive as normal responses, so `res.ok` decides whether the body is data or an error.',
    skills: ['async-control-flow'],
  }),
  explain({
    slug: 'explain-fetch-ok', title: 'Explain it back: what fetch rejects for',
    prompt: 'In 2–3 sentences, explain the four ways a search request in the UI can end (data, HTTP error, network failure, abort), what the page should show for each, and why an aborted request must not show an error.',
    solution: 'A 2xx response is data to render; a 404 or 500 still resolves, so check res.ok and show a failure message; a network failure rejects and also gets a message. An abort means a newer request replaced this one, so the handler returns quietly: showing it as an error, or rendering its late data, would overwrite the newest state.',
    rubric: [
      { id: 'http-errors-resolve', label: 'Says HTTP error statuses resolve with `ok === false`, so the UI checks `res.ok` before rendering the body as data.' },
      { id: 'network-rejects', label: 'Says a network failure rejects and gets its own message.' },
      { id: 'abort-quiet', label: 'Says an abort is expected (a newer request superseded it), so it changes nothing on the page, which keeps stale results from overwriting fresh ones.' },
    ],
    explanation: 'Retrieves HTTP & REST (check `res.ok`) and Async JavaScript (abort), and adds the UI rule: four outcomes, four renderings, and silence for the one the user caused.',
    skills: ['async-control-flow'],
  }),
];

// ---------------------------------------------------------------- network-routing / urls-routing

const NAV = '<nav><a href="/" data-link>Home</a> <a href="/about" data-link>About</a> <a href="/tasks/7" data-link>Task 7</a> <a href="https://example.com/docs">Docs</a></nav>\n<main id="view"></main>';

export const ROUTING = [
  domEx({
    slug: 'dom-history-router', title: 'A router on the History API', tier: 'core',
    html: NAV,
    prompt: [
      'Real DOM with a real `history` and `location` (the page starts at `http://localhost/`). The page:',
      '```html\n' + NAV + '\n```',
      'Export `mount()`:',
      '1. Render the view for `location.pathname` into `#view` as a single `<h1 tabindex="-1">`: `/` → `Home`, `/about` → `About`, `/tasks/<id>` → `Task <id>`, anything else → `Not found`.',
      '2. Intercept clicks on links with `data-link` (use `closest`): for a plain left click (no Ctrl, Meta, Shift or Alt) call `preventDefault()`, `history.pushState` the link\'s path, render, and move focus to the new heading. Leave every other click alone.',
      '3. On `popstate` (the Back and Forward buttons), render the view for the new URL.',
    ].join('\n\n'),
    starter: code`
      function render() {
        // your code here
      }

      export function mount() {
        render();
      }
    `,
    solution: code`
      const view = () => document.querySelector('#view');

      function titleFor(path) {
        if (path === '/') return 'Home';
        if (path === '/about') return 'About';
        const task = path.match(/^\\/tasks\\/([^/]+)$/);
        return task ? 'Task ' + decodeURIComponent(task[1]) : 'Not found';
      }

      function render() {
        const h1 = document.createElement('h1');
        h1.tabIndex = -1;
        h1.textContent = titleFor(location.pathname);
        view().replaceChildren(h1);
        return h1;
      }

      export function mount() {
        render();
        document.addEventListener('click', (event) => {
          const link = event.target.closest('a[data-link]');
          if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          history.pushState(null, '', link.getAttribute('href'));
          render().focus();
        });
        window.addEventListener('popstate', render);
      }
    `,
    tests: [
      { name: 'renders the current path on mount', code: `assert.equal(typeof mod.mount, 'function', 'export a function named mount');
history.replaceState(null, '', '/about');
mod.mount();
assert.equal(getByRole('heading', { level: 1 }).textContent, 'About');
history.replaceState(null, '', '/nope');
document.querySelector('#view').replaceChildren();
mod.mount();
assert.equal(getByRole('heading', { level: 1 }).textContent, 'Not found');` },
      { name: 'a link click changes the URL and view without a reload', code: `history.replaceState(null, '', '/');
mod.mount();
await userEvent.click(getByRole('link', { name: 'Task 7' }));
assert.equal(location.pathname, '/tasks/7');
assert.equal(getByRole('heading', { level: 1 }).textContent, 'Task 7');
assert.ok(document.activeElement === getByRole('heading', { level: 1 }), 'focus moves to the new heading');` },
      { name: 'Back renders the previous view', code: `history.replaceState(null, '', '/');
mod.mount();
await userEvent.click(getByRole('link', { name: 'About' }));
assert.equal(getByRole('heading', { level: 1 }).textContent, 'About');
history.back();
await waitFor(() => assert.equal(location.pathname, '/'));
await waitFor(() => assert.equal(getByRole('heading', { level: 1 }).textContent, 'Home'));` },
      { name: 'Ctrl-click is left to the browser', code: `history.replaceState(null, '', '/');
mod.mount();
const notPrevented = fireEvent.click(getByRole('link', { name: 'About' }), { ctrlKey: true });
assert.equal(notPrevented, true, 'a modified click must not be prevented');
assert.equal(location.pathname, '/');` },
      { name: 'links without data-link are left alone', code: `history.replaceState(null, '', '/');
mod.mount();
const notPrevented = fireEvent.click(getByRole('link', { name: 'Docs' }));
assert.equal(notPrevented, true);
assert.equal(getByRole('heading', { level: 1 }).textContent, 'Home');` },
    ],
    hints: ['One `click` listener on `document`; `event.target.closest("a[data-link]")` finds the link.', '`history.pushState(null, "", href)` changes the URL without loading; it does not fire `popstate`, so render yourself.', 'Back and Forward fire `popstate` on `window`: render again there.'],
    explanation: '`pushState` updates the address bar and the history list without a request, and it never fires `popstate`, so the code that called it renders the new view itself. `popstate` fires only when the user (or `history.back()`) moves through entries. Leaving modified clicks alone keeps "open in new tab" working, and moving focus to the new heading tells screen reader users that the page changed, which a full page load would have done for them.',
  }),
  explain({
    slug: 'explain-pushstate-popstate', title: 'Explain it back: pushState and popstate',
    prompt: 'In 2–3 sentences, explain why a router that only listens for `popstate` shows the wrong page after a link click, and what a router must do after `pushState`.',
    solution: 'pushState changes the URL and adds a history entry but does not fire popstate; popstate only fires when the user goes Back or Forward. So a router that only renders in popstate leaves the old view on screen after a click. After pushState the router must render the new route itself (and move focus to the new heading), and render again on popstate.',
    rubric: [
      { id: 'no-event', label: 'Says `pushState` does not fire `popstate`.' },
      { id: 'popstate-when', label: 'Says `popstate` fires on Back/Forward navigation through entries.' },
      { id: 'render-after-push', label: 'Says the router renders after `pushState` itself (and on `popstate`).' },
    ],
    explanation: 'Two paths into one `render()` function: the one you start (a click) and the one the browser starts (Back/Forward).',
  }),
];
