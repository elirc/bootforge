import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole DOM & Browser APIs course, reviewed through the teaching-method formats.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: the DOM tree, events, rendering, storage, fetch, and routing. **Answer it in your head, or out loud, before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back tomorrow.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Which phase runs first when you click a nested button: capture or bubble?*

1. Commit to an answer first, for example "bubble, because the button is clicked first".
2. Flip: capture runs first. The event travels down from the top of the tree to the target, then bubbles back up.
3. You were wrong, so press **Again**. Seeing the correction right after a wrong guess is one of the strongest ways to learn.

### Common mistakes

- Flipping right away. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Skipping cards on topics you "already know". Those quick wins keep the knowledge fresh.
`, [
  flashcard({ slug: 'card-childnodes', front: 'What is the difference between `element.children` and `element.childNodes`?', back: '`children` lists only element children. `childNodes` also includes text nodes, including whitespace-only text from indentation.', explanation: 'Forgetting whitespace text nodes is why `firstChild` is often a text node and not the element you expected.', skills: ['dom-events'] }),
  flashcard({ slug: 'card-document-order', front: 'In what order does `querySelectorAll` return matches?', back: 'Document order: a depth-first, pre-order walk. A parent comes before its descendants, and an earlier sibling\'s whole subtree comes before a later sibling. The list is static.', explanation: 'Static means the NodeList does not update when the DOM changes afterwards.', skills: ['dom-events'] }),
  flashcard({ slug: 'card-closest', front: 'What does `element.closest(selector)` check first?', back: 'The element itself. Then it climbs through its ancestors and returns the first match, or `null`.', explanation: 'That is why `event.target.closest("button")` works whether the click hit the button or an icon inside it.', skills: ['dom-events'] }),
  flashcard({ slug: 'card-phases', front: 'Name the three event phases in order.', back: 'Capture (top down to the target\'s parent), target (capture listeners first, then ordinary ones), and bubble (from the target\'s parent back up).', explanation: 'Non-bubbling events such as `focus` stop after the target phase.', skills: ['dom-events'] }),
  flashcard({ slug: 'card-stop-vs-prevent', front: 'How do `stopPropagation()` and `preventDefault()` differ?', back: '`stopPropagation` stops the event from reaching further nodes. `preventDefault` cancels the browser\'s default action, such as following a link, and only works on cancelable events. They are independent.', explanation: 'Mixing them up leads to links that still navigate or delegated handlers that never run.', skills: ['dom-events'] }),
  flashcard({ slug: 'card-remove-listener', front: 'What must match for `removeEventListener` to remove a listener?', back: 'The event type, the **same function reference**, and the same `capture` flag as the `addEventListener` call.', explanation: 'Passing a new arrow function removes nothing. An `AbortController` signal avoids the problem entirely.', skills: ['dom-events'] }),
  flashcard({ slug: 'card-textcontent-safe', front: 'Why is `el.textContent = userInput` safe when `el.innerHTML = userInput` is not?', back: '`textContent` creates a text node, which is never parsed as HTML. `innerHTML` runs the HTML parser, so markup in the input becomes real elements and handlers.', explanation: 'Escaping is only needed when you build an HTML string; building nodes avoids the problem.', skills: ['injection-defense'] }),
  flashcard({ slug: 'card-keys', front: 'Why should list keys be stable ids rather than array indexes?', back: 'Index keys follow positions. After an insert, delete, or reorder, existing DOM nodes (with their state) get attached to different items. Id keys keep each node with its item.', explanation: 'The bug shows up as a checked box or typed text jumping to the wrong row.', skills: ['react-rendering'] }),
  flashcard({ slug: 'card-storage-strings', front: 'What does `localStorage.getItem` return, and for a missing key?', back: 'Always a string, because values are coerced with `String()` on write. For a missing key it returns `null`.', explanation: 'Convert explicitly (`Number`, `JSON.parse`) and compare with `null`, not `undefined`.' }),
  flashcard({ slug: 'card-fetch-reject', front: 'When does the `fetch` promise reject?', back: 'Only when no HTTP response arrives: network failure, CORS block, or an abort. A 404 or 500 resolves with `response.ok === false`.', explanation: 'That is why every fetch wrapper checks `res.ok`.', skills: ['http-semantics'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them back in order. It isolates **program structure**: what must happen first, what goes inside a block, and when to return.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: a delegated click handler. Scrambled:

\`\`\`js
  if (!btn) return;
list.addEventListener('click', (e) => {
});
  const btn = e.target.closest('button');
  remove(btn.dataset.id);
\`\`\`

Reasoning: the \`addEventListener\` line opens the block and \`});\` closes it. Inside, you must find the button before you can test it, and you must guard against \`null\` before using it. So: find, guard, act. The indentation tells you which lines live inside the callback.

### Common mistakes

- Ignoring indentation. It is a strong hint about nesting.
- Using a value before the line that computes it.
- Picking a distractor that looks almost right, such as \`currentTarget\` where \`target\` is needed. Read each candidate line closely.
`, [
  parsonsEx({
    slug: 'parsons-text-content', title: 'Recursive textContent', difficulty: 1,
    prompt: 'Arrange the lines into `textContent(node)` for the course\'s tree model (`{ text }` or `{ tag, attrs, children }`).',
    lines: [
      'function textContent(node) {',
      "  if ('text' in node) return node.text;",
      "  let out = '';",
      '  for (const child of node.children) {',
      '    out += textContent(child);',
      '  }',
      '  return out;',
      '}',
    ],
    distractors: ['    return textContent(child);'],
    hints: ['The base case comes first.', 'Returning inside the loop would stop after one child.'],
    explanation: 'Text nodes end the recursion. Elements accumulate every child\'s text in order and return after the loop. The distractor returns from inside the loop and would only visit the first child.',
    skills: ['recursion'],
  }),
  parsonsEx({
    slug: 'parsons-query-all', title: 'Collect matches in document order',
    prompt: 'Arrange the lines into `queryAll(root, test)`, which returns every descendant element for which `test(el)` is true, in document order.',
    lines: [
      'function queryAll(root, test) {',
      '  const out = [];',
      '  (function walk(node) {',
      '    for (const c of node.children) {',
      "      if (!('tag' in c)) continue;",
      '      if (test(c)) out.push(c);',
      '      walk(c);',
      '    }',
      '  })(root);',
      '  return out;',
      '}',
    ],
    hints: ['A node is checked before its own children are walked.'],
    explanation: 'Checking a child, pushing it, and then walking into it before moving to its next sibling gives pre-order, which is document order. Text nodes are skipped before the test runs.',
    skills: ['dom-events', 'recursion'],
  }),
  parsonsEx({
    slug: 'parsons-capture-pass', title: 'The capture pass',
    prompt: 'Arrange the lines into `capturePass(path, type, event)`, which runs capture listeners on every ancestor of the target, root first. `path` is root-first and ends with the target.',
    lines: [
      'function capturePass(path, type, event) {',
      '  for (let i = 0; i < path.length - 1; i++) {',
      '    event.currentTarget = path[i];',
      '    for (const l of path[i].listeners) {',
      '      if (l.type === type && l.capture) l.fn(event);',
      '    }',
      '  }',
      '}',
    ],
    distractors: ['  for (let i = path.length - 2; i >= 0; i--) {'],
    hints: ['Capture travels from the top of the tree downward.'],
    explanation: 'Capture walks the path forward from the root and stops before the target, which gets its own phase. The distractor walks backwards, which is the bubble order.',
    skills: ['dom-events'],
  }),
  parsonsEx({
    slug: 'parsons-safe-row', title: 'Build a row safely',
    prompt: 'Arrange the lines into `renderRow(user)`, which builds an `<li>` containing a `<span>` that shows the user\'s name as plain text, then returns the `<li>`.',
    lines: [
      'function renderRow(user) {',
      "  const li = document.createElement('li');",
      "  const label = li.appendChild(document.createElement('span'));",
      '  label.textContent = user.name;',
      '  return li;',
      '}',
    ],
    distractors: ['  label.innerHTML = user.name;'],
    hints: ['`appendChild` returns the node it appended.', 'Only one of the two candidate lines keeps the name from being parsed.'],
    explanation: 'Each line uses the value created by the line before it: the `<li>`, then the `<span>` appended to it, then its text. `textContent` keeps the name inert; the `innerHTML` distractor would parse it as markup.',
    skills: ['injection-defense'],
  }),
  parsonsEx({
    slug: 'parsons-ttl-read', title: 'Read with expiry',
    prompt: 'Arrange the lines into `readWithTTL(raw, now)`, which returns the stored value or `null` when missing, corrupt, or expired.',
    lines: [
      'function readWithTTL(raw, now) {',
      '  if (raw === null) return null;',
      '  try {',
      '    const e = JSON.parse(raw);',
      '    return now < e.exp ? e.v : null;',
      '  } catch {',
      '    return null;',
      '  }',
      '}',
    ],
    distractors: ['    return now > e.exp ? e.v : null;'],
    hints: ['A value is fresh while the current time is still before its expiry.'],
    explanation: 'The missing case is handled before parsing, the parse is guarded, and the value is returned only while `now < exp`. The distractor inverts the comparison and would return only expired values.',
    skills: ['caching', 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-latest-search', title: 'Latest request wins',
    prompt: 'Arrange the lines into `search(q)`, which cancels the previous request before starting a new one and ignores cancelled calls.',
    lines: [
      'async function search(q) {',
      '  current?.abort();',
      '  current = new AbortController();',
      '  try {',
      "    const res = await fetch('/search?q=' + encodeURIComponent(q), { signal: current.signal });",
      '    return await res.json();',
      '  } catch (err) {',
      "    if (err.name === 'AbortError') return null;",
      '    throw err;',
      '  }',
      '}',
    ],
    hints: ['The old controller must be aborted before it is replaced.'],
    explanation: 'Aborting the previous controller first, then creating a new one, guarantees that only the newest request can resolve with data. The catch block turns the expected `AbortError` into `null` and rethrows anything else.',
    skills: ['async-control-flow'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. Each blank is one decision: a method name, an option, an operator, or a word. Type exactly what belongs there. Extra spaces don't matter.

Read the whole snippet before filling anything in. The comments and the surrounding lines tell you what each blank must do, and later lines often depend on earlier blanks.

### Worked example

\`\`\`js
list.addEventListener('click', (event) => {
  const row = event.___.closest('li');
});
\`\`\`

The blank needs the innermost element that was clicked, so the lookup can climb from there. That is \`target\`. \`currentTarget\` would be the list itself, and \`closest('li')\` from the list would never find a row inside it.

### Common mistakes

- Typing a whole line when the blank is one token.
- Forgetting that JavaScript is case-sensitive: \`AbortController\`, not \`abortController\`.
- Choosing a word that is almost right, such as \`children\` where \`childNodes\` is meant. Check what each blank's comment asks for.
`, [
  fillEx({
    slug: 'fill-traversal', title: 'Traversal properties',
    prompt: 'Fill in the real DOM properties described by the comments.',
    template: "const all = ul.___;            // includes whitespace text nodes\nconst items = ul.___;          // elements only\nconst next = item.___;         // next sibling that is an element\nconst row = icon.___('tr');    // nearest matching ancestor or itself",
    blanks: [['childNodes'], ['children'], ['nextElementSibling'], ['closest']],
    hints: ['Two collections differ only in whether text nodes are included.'],
    explanation: '`childNodes` keeps every node, `children` keeps elements, `nextElementSibling` skips text, and `closest` climbs from the element itself to the nearest match.',
    skills: ['dom-events'],
  }),
  fillEx({
    slug: 'fill-propagation-words', title: 'Propagation vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'An event first travels down the tree in the ___ phase. Ordinary listeners on ancestors run in the ___ phase. Handling clicks for many children with one listener on their container is called event ___.',
    blanks: [['capture', 'capturing'], ['bubble', 'bubbling'], ['delegation']],
    hints: ['Down, then up.'],
    explanation: 'Capture goes down to the target, bubbling comes back up, and delegation relies on bubbling so one container listener can serve every descendant.',
    skills: ['dom-events'],
  }),
  fillEx({
    slug: 'fill-delegation', title: 'A delegated handler',
    prompt: 'Complete the delegated handler so clicks on any child of a `.remove` button still work, and clicks elsewhere are ignored.',
    template: "list.addEventListener('click', (event) => {\n  const btn = event.___.closest('.remove');\n  if (!btn || !list.___(btn)) return;\n  removeTodo(btn.___.id);\n});",
    blanks: [['target'], ['contains'], ['dataset']],
    hints: ['Start from the clicked element; guard containment; read a data attribute.'],
    explanation: '`event.target` is where the click landed, `list.contains(btn)` keeps the match inside the list, and `btn.dataset.id` reads `data-id`.',
    skills: ['dom-events'],
  }),
  fillEx({
    slug: 'fill-listener-cleanup', title: 'Clean up with a signal',
    prompt: 'Complete the code so one call removes both listeners.',
    template: "const controller = new AbortController();\nwindow.addEventListener('resize', onResize, { ___: controller.signal });\nwindow.addEventListener('scroll', onScroll, { signal: controller.signal });\n// later, when the component goes away:\ncontroller.___();",
    blanks: [['signal'], ['abort']],
    hints: ['The option name matches the controller property.'],
    explanation: 'Passing `{ signal }` ties each listener to the controller, and `controller.abort()` removes all of them at once. You never need the original function references.',
    skills: ['dom-events'],
  }),
  fillEx({
    slug: 'fill-escape-order', title: 'Escape in the right order',
    prompt: 'Complete `escapeText` so it never double-escapes. Fill in the characters being replaced.',
    template: "function escapeText(s) {\n  return s\n    .replace(/___/g, '&amp;')\n    .replace(/</g, '&lt;')\n    .replace(/___/g, '&gt;');\n}",
    blanks: [['&'], ['>']],
    hints: ['The ampersand must be handled before any entity is introduced.'],
    explanation: 'Replacing `&` first means the `&` characters inside `&lt;` and `&gt;` are added later and never escaped again. Then `<` and `>` are replaced.',
    skills: ['injection-defense'],
  }),
  fillEx({
    slug: 'fill-storage-json', title: 'Persist an object',
    prompt: 'Complete the code that saves and restores settings, falling back to defaults.',
    template: "localStorage.setItem('settings', JSON.___(settings));\nconst raw = localStorage.getItem('settings');\nlet loaded = defaults;\nif (raw !== ___) {\n  try { loaded = JSON.parse(raw); } catch { loaded = defaults; }\n}",
    blanks: [['stringify'], ['null']],
    hints: ['A missing key gives `null`.'],
    explanation: '`JSON.stringify` serializes the object, since storage keeps only strings. `getItem` returns `null` for a missing key, and the guarded parse handles corrupt data.',
    skills: ['error-handling'],
  }),
  fillEx({
    slug: 'fill-fetch-check', title: 'Check the response',
    prompt: 'Complete the fetch wrapper so HTTP errors reject and requests can time out.',
    template: "async function getJSON(url) {\n  const res = await fetch(url, { signal: AbortSignal.___(5000) });\n  if (!res.___) throw new Error('HTTP ' + res.status);\n  return res.___();\n}",
    blanks: [['timeout'], ['ok'], ['json']],
    hints: ['A static helper on AbortSignal creates a deadline.'],
    explanation: '`AbortSignal.timeout(5000)` aborts after five seconds with a `TimeoutError`. `res.ok` is false for non-2xx statuses, and `res.json()` parses the body.',
    skills: ['http-semantics', 'async-control-flow'],
  }),
  fillEx({
    slug: 'fill-routing-words', title: 'Routing vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Calling history.___State adds an entry without loading a page. When the user presses back, the browser fires a ___ event. Repeated query values such as tag=a&tag=b are read with searchParams.get___.',
    blanks: [['push'], ['popstate'], ['all']],
    hints: ['The second word is the name of the event, in lowercase.'],
    explanation: '`pushState` writes a new history entry silently, `popstate` reports back/forward navigation, and `getAll` returns every value of a repeated query key.',
    skills: ['event-driven'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a description of how it misbehaves. Read the code, trace the example in your head, and click the line that **causes** the bug.

Browser bugs often show up far from their cause. A wrong row gets deleted because of a lookup, or a counter reads "111" because of a missing conversion two lines earlier. Practice tracing back to the origin.

### Worked example

\`\`\`js
list.addEventListener('click', (event) => {
  const row = event.currentTarget.closest('li');
  if (row) row.remove();
});
\`\`\`

Symptom: clicking a row never removes anything. Trace it: \`currentTarget\` is the list, and \`closest('li')\` from the list climbs **upward**, away from the rows, so it returns \`null\`. The bug is on line 2. It should start from \`event.target\`.

### Common mistakes

- Clicking the line where the wrong value shows up, instead of where it is created.
- Assuming the DOM API works the way its name suggests without checking. For example, \`removeEventListener\` needs the same function reference.
- Missing a bug that is a missing check. The faulty line is the one whose condition is too loose.
`, [
  spotEx({
    slug: 'spot-text-node-tag', title: 'Undefined tags',
    prompt: '`tagsOf(ul)` for a pretty-printed list returns `[undefined, "li", undefined, "li", undefined]`. Click the buggy line.',
    code: code`
      function tagsOf(node) {
        const out = [];
        for (const child of node.children) {
          out.push(child.tag);
        }
        return out;
      }`,
    bugLines: [4],
    hints: ['Pretty-printed HTML has whitespace between tags.'],
    explanation: 'Whitespace text nodes have no `tag`, so line 4 pushes `undefined` for them. Skip text nodes first, for example `if ("tag" in child) out.push(child.tag);`.',
    skills: ['debugging', 'dom-events'],
  }),
  spotEx({
    slug: 'spot-closest-start', title: 'Delete does nothing',
    prompt: 'Clicking a row\'s delete button never removes the row. Click the buggy line.',
    code: code`
      table.addEventListener('click', (event) => {
        const btn = event.currentTarget.closest('[data-action="delete"]');
        if (!btn) return;
        deleteRow(btn.dataset.id);
      });`,
    bugLines: [2],
    hints: ['Where does the lookup start?'],
    explanation: '`event.currentTarget` is the table, and `closest` climbs upward from there, so it can never find a button inside the table. Start from `event.target`.',
    skills: ['debugging', 'dom-events'],
  }),
  spotEx({
    slug: 'spot-capture-target', title: 'Parent fires too early',
    prompt: 'A form\'s analytics listener should log clicks **after** the button\'s own handler runs, but it logs before. Click the buggy line.',
    code: code`
      const form = document.querySelector('form');
      const button = form.querySelector('button');
      button.addEventListener('click', saveDraft);
      form.addEventListener('click', logClick, { capture: true });`,
    bugLines: [4],
    hints: ['Which phase runs before the target phase?'],
    explanation: 'Line 4 registers the form listener for the capture phase, which runs on the way down, before the button\'s target-phase handler. Drop `{ capture: true }` so it runs while bubbling, after the button.',
    skills: ['debugging', 'dom-events'],
  }),
  spotEx({
    slug: 'spot-innerhtml-name', title: 'A comment that runs code',
    prompt: 'A comment containing `<img src=x onerror=alert(1)>` triggers an alert when the list renders. Click the buggy line.',
    code: code`
      function renderComment(comment) {
        const li = document.createElement('li');
        const author = document.createElement('b');
        author.textContent = comment.author;
        li.append(author);
        li.insertAdjacentHTML('beforeend', ': ' + comment.text);
        return li;
      }`,
    bugLines: [6],
    hints: ['Which line hands user data to the HTML parser?'],
    explanation: 'Line 6 parses `comment.text` as HTML, so markup in the comment becomes live elements. Append a text node instead: `li.append(": " + comment.text)`, since `append` with a string creates a text node.',
    skills: ['debugging', 'injection-defense'],
  }),
  spotEx({
    slug: 'spot-index-key', title: 'Checkbox jumps rows',
    prompt: 'After deleting the first todo, the checked state appears on the todo that moved into its place. Click the buggy line.',
    code: code`
      function rowsFor(todos) {
        return todos.map((todo, index) => ({
          key: index,
          title: todo.title,
          done: todo.done,
        }));
      }`,
    bugLines: [3],
    hints: ['What happens to every key when the first item is removed?'],
    explanation: 'Line 3 keys rows by position, so after a delete every remaining item gets the key (and the reused DOM state) of the row before it. Key by a stable id: `key: todo.id`.',
    skills: ['debugging', 'react-rendering'],
  }),
  spotEx({
    slug: 'spot-storage-object', title: 'Settings come back broken',
    prompt: 'After a reload, `loadSettings()` returns `null` and the console shows a JSON parse error for `"[object Object]"`. Click the line that causes it.',
    code: code`
      function saveSettings(settings) {
        localStorage.setItem('settings', settings);
      }
      function loadSettings() {
        try {
          return JSON.parse(localStorage.getItem('settings'));
        } catch {
          return null;
        }
      }`,
    bugLines: [2],
    hints: ['What does storage do with an object value?'],
    explanation: 'The parse error is reported in `loadSettings`, but the cause is line 2: storage coerced the object with `String()`, storing `"[object Object]"`. Save `JSON.stringify(settings)` instead.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-abort-as-error', title: 'Error flashes while typing',
    prompt: 'Typing quickly in a search box flashes "Something went wrong" even though every request is fine. Requests are cancelled with an AbortController when a new one starts. Click the buggy line.',
    code: code`
      async function runSearch(q) {
        controller?.abort();
        controller = new AbortController();
        try {
          const res = await fetch('/search?q=' + encodeURIComponent(q), { signal: controller.signal });
          render(await res.json());
        } catch (err) {
          showError('Something went wrong');
        }
      }`,
    bugLines: [8],
    hints: ['What error does a superseded request reject with?'],
    explanation: 'Every cancelled request rejects with an `AbortError`, and line 8 reports it as a failure. Ignore that case first: `if (err.name === "AbortError") return;` and only show an error for real failures.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-router-modifier', title: 'Cannot open in new tab',
    prompt: 'Users report that Ctrl-click and Cmd-click on internal links navigate in the same tab instead of opening a new one. Click the buggy line.',
    code: code`
      document.addEventListener('click', (e) => {
        const a = e.target.closest('a');
        if (!a || e.defaultPrevented || e.button !== 0) return;
        if (a.target === '_blank' || a.hasAttribute('download')) return;
        if (new URL(a.href).origin !== location.origin) return;
        e.preventDefault();
        navigate(new URL(a.href).pathname);
      });`,
    bugLines: [3],
    hints: ['Which kinds of click are filtered out? Which are missing?'],
    explanation: 'Line 3 is the guard for clicks the router should leave alone, and it never checks the modifier keys. Add `|| e.metaKey || e.ctrlKey || e.shiftKey || e.altKey` so new-tab and new-window gestures keep their native behavior.',
    skills: ['debugging', 'dom-events'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas, such as an API and what it does, or a symptom and its cause. Seeing similar concepts side by side helps you tell apart things that are easy to confuse, such as \`target\` and \`currentTarget\`, or \`localStorage\` and \`sessionStorage\`.

### Worked example

Match each API with its scope: \`localStorage\` → shared by every tab of the origin, \`sessionStorage\` → one tab only, an \`HttpOnly\` cookie → sent to the server and unreadable by page scripts.

Start with the pairs you are sure of. Each pair you place leaves fewer choices for the rest. For the last one or two, check that the meaning really fits rather than accepting whatever is left over.

### Common mistakes

- Guessing early. Do the certain pairs first, then reason about the rest.
- Matching on a shared keyword instead of the meaning. Two options can both mention "event" and still describe very different things.
`, [
  matchEx({
    slug: 'match-symptom-cause', title: 'Symptom to cause', difficulty: 2,
    prompt: 'Match each symptom with its most likely cause.',
    pairs: [
      ['Delegated handler never finds the button', 'Lookup starts from currentTarget'],
      ['Listener still runs after cleanup', 'Removed with a new function reference'],
      ['Visit counter shows 1, 11, 111', 'String from storage used in arithmetic'],
      ['404 page data rendered as a user', 'Missing response.ok check'],
      ['Old search results replace new ones', 'Earlier request not aborted'],
    ],
    hints: ['Each symptom maps to one lesson of the course.'],
    explanation: 'Each symptom is a signature bug from one lesson: delegation, listener cleanup, storage strings, fetch status handling, and request races.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-event-apis', title: 'Event APIs',
    prompt: 'Match each API with its effect.',
    pairs: [
      ['`{ capture: true }`', 'Listener runs on the way down'],
      ['`{ once: true }`', 'Listener removes itself after one call'],
      ['`stopImmediatePropagation()`', 'Skips remaining listeners even on this node'],
      ['`preventDefault()`', 'Cancels the browser default if cancelable'],
      ['`focusin`', 'Bubbling version of focus'],
    ],
    explanation: 'Listener options change when or how often a listener runs, the event methods control propagation and defaults, and `focusin` exists so focus can be delegated.',
    skills: ['dom-events'],
  }),
  matchEx({
    slug: 'match-storage-scope', title: 'Storage scopes',
    prompt: 'Match each place with how it behaves.',
    pairs: [
      ['localStorage', 'Shared by all tabs of the origin, persists'],
      ['sessionStorage', 'One tab only, gone when it closes'],
      ['HttpOnly cookie', 'Sent to the server, hidden from scripts'],
      ['IndexedDB', 'Large structured data with indexes'],
      ['In-memory variable', 'Lost on reload'],
    ],
    explanation: 'Choose storage by lifetime, scope, and who can read it. Tokens belong in HttpOnly cookies, preferences in localStorage, per-tab progress in sessionStorage, and big datasets in IndexedDB.',
    skills: ['authentication'],
  }),
  matchEx({
    slug: 'match-network-routing', title: 'Network and routing tools',
    prompt: 'Match each tool with the job it does.',
    pairs: [
      ['`AbortSignal.timeout(ms)`', 'Deadline for a slow request'],
      ['`res.clone()`', 'Read one body twice'],
      ['`URLSearchParams`', 'Encode and parse query strings'],
      ['`history.replaceState()`', 'Fix the URL without a new entry'],
      ['`new URL(href, base)`', 'Resolve a relative link'],
    ],
    explanation: 'These are the standard built-ins for robust requests (timeouts, cloned bodies) and URL handling (encoding, resolution, quiet history updates). All of them also exist in Node.',
    skills: ['http-semantics'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, as long as you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively.

### Worked example

Try this sequence on each exercise:

1. Read the step.
2. Answer the checkpoint: what should happen next?
3. Lock it in, then compare with the next step. If you were wrong, work out what you missed before moving on.

The examples here combine ideas from several lessons, the way real browser features do. A todo list uses the DOM, delegation, safe rendering, and storage together.

### Common mistakes

- Clicking through without predicting. Without the predictions you won't learn much from the example.
- Moving on after a wrong prediction without understanding why it was wrong.
`, [
  stepsEx({
    slug: 'worked-todo-feature', title: 'A persistent todo list',
    prompt: 'Build a todo list that renders safely, handles clicks with one listener, and survives reloads.',
    steps: [
      { text: 'Start with data, not DOM: `todos = [{ id, title, done }]`. Rendering is a function of this array.',
        question: 'How should each todo title be put on the page?', options: ['`li.innerHTML = todo.title`', '`li.textContent = todo.title`', '`li.outerHTML = todo.title` after appending'], answer: 1 },
      { text: 'Use `textContent` so titles are never parsed. Give each row `data-id` and a button with `data-action="toggle"` or `"delete"`.',
        question: 'How many click listeners does the list need?', options: ['One per button', 'One on the list, using delegation', 'One per row'], answer: 1 },
      { text: 'One listener on the `<ul>`: `const btn = e.target.closest("[data-action]")`, then look up the todo by `btn.closest("li").dataset.id` and update the array.',
        question: 'After updating the array, how should it be saved?', options: ['`localStorage.setItem("todos", todos)`', '`localStorage.setItem("todos", JSON.stringify(todos))`'], answer: 1 },
      { text: 'Serialize with `JSON.stringify`, then re-render. On startup, read with a guarded `JSON.parse` that falls back to `[]` for missing or corrupt data.',
        question: 'Rows are re-rendered after every change. What keeps a row\'s focus and state attached to the right todo?', options: ['Keying rows by array index', 'Keying rows by todo id'], answer: 1 },
      { text: 'Key rows by id when reconciling, so reordering or deleting never moves state to the wrong item. The feature now combines safe rendering, delegation, storage, and keyed updates.' },
    ],
    hints: ['Each step uses a different module of the course.'],
    explanation: 'Real features stack the course\'s ideas: data drives rendering, text nodes keep it safe, delegation handles events for rows that come and go, storage persists the array as JSON, and stable keys keep UI state with the right item.',
    skills: ['dom-events'],
  }),
  stepsEx({
    slug: 'worked-modal-close', title: 'Closing a modal correctly',
    prompt: 'A modal should close when the user clicks the dark backdrop or presses Escape, but not when they click inside the dialog box.',
    steps: [
      { text: 'Put one click listener on the backdrop element, which contains the dialog box.',
        question: 'A click inside the dialog bubbles to the backdrop listener. How do you tell it apart from a click on the backdrop itself?', options: ['Check `event.target === backdrop`', 'Check `event.currentTarget === backdrop`', 'Call `stopPropagation` in every dialog child'], answer: 0 },
      { text: '`event.target === backdrop` is true only when the click landed on the backdrop itself. `currentTarget` is always the backdrop, so it cannot distinguish. Calling `stopPropagation` everywhere would break other listeners.',
        question: 'Where should the Escape key listener go?', options: ['On the dialog box', 'On `document`, added when the modal opens', 'On every input'], answer: 1 },
      { text: 'Keyboard events go to the focused element and bubble to `document`, so listen there. Add the listeners when the modal opens.',
        question: 'How do you remove both listeners reliably when it closes?', options: ['Call `removeEventListener` with new arrow functions', 'Pass one AbortController signal to both and call `abort()`'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction openModal(backdrop, close) {\n  const c = new AbortController();\n  backdrop.addEventListener(\'click\', (e) => { if (e.target === backdrop) done(); }, { signal: c.signal });\n  document.addEventListener(\'keydown\', (e) => { if (e.key === \'Escape\') done(); }, { signal: c.signal });\n  function done() { c.abort(); close(); }\n}\n```' },
    ],
    hints: ['Compare `target` and `currentTarget` for a click inside the dialog.'],
    explanation: 'Comparing `event.target` with the backdrop separates outside clicks from inside ones without stopping propagation. A document-level key listener catches Escape wherever focus is, and one AbortController removes both listeners when the modal closes.',
    skills: ['dom-events'],
  }),
  stepsEx({
    slug: 'worked-filter-url', title: 'Filters that live in the URL',
    prompt: 'A product list has a search box and a page number. Make the view shareable and keep the back button working.',
    steps: [
      { text: 'Treat the URL as the source of truth: on load, read `q` and `page` with `new URL(location.href).searchParams`, validating `page`.',
        question: 'The user types a new search term. Which History call fits best?', options: ['`pushState` for every keystroke', '`replaceState` while typing', 'Neither, never change the URL'], answer: 1 },
      { text: 'Typing should not create dozens of history entries, so update the URL with `replaceState`. Changing the page **is** a navigation the user may want to undo with back.',
        question: 'And for clicking "Next page"?', options: ['`pushState`', '`replaceState`'], answer: 0 },
      { text: 'Use `pushState` for page changes. Build the query with `URLSearchParams` so terms such as `rock & roll` are encoded correctly.',
        question: 'The user presses back. What tells your code to re-render with the previous page?', options: ['The `popstate` event', 'The `pushState` return value', 'A `storage` event'], answer: 0 },
      { text: 'On `popstate`, read the filters from `location` again and re-render. Fetch results with an AbortController so a slow response for the old page cannot overwrite the new one.' },
    ],
    hints: ['Decide which changes deserve their own history entry.'],
    explanation: 'Keeping filters in the URL makes the view shareable and reload-safe. `replaceState` handles small edits without polluting history, `pushState` records real navigations, `popstate` re-renders on back and forward, and aborting stale requests prevents races.',
    skills: ['event-driven', 'async-control-flow'],
  }),
  stepsEx({
    slug: 'worked-cross-tab-logout', title: 'Logging out every tab',
    prompt: 'When the user logs out in one tab, other open tabs of the app should also show the logged-out screen.',
    steps: [
      { text: 'The server session is cleared by the logout request. Other tabs still show private data until they notice.',
        question: 'Which browser mechanism lets other tabs learn about a change made in this tab?', options: ['The `storage` event', 'The `popstate` event', '`sessionStorage`'], answer: 0 },
      { text: 'Writing to `localStorage` fires a `storage` event in every other same-origin tab. The logging-out tab writes a marker such as `localStorage.setItem("logout", String(timestamp))`.',
        question: 'Why write a fresh timestamp instead of a fixed value like `"1"`?', options: ['Timestamps are smaller', 'Writing the same value again fires no event', 'Storage events only fire for numeric values'], answer: 1 },
      { text: 'Same-value writes are silent, so a changing value guarantees the event fires every time. Other tabs listen with `addEventListener("storage", e => ...)`.',
        question: 'What should the listener check before reacting?', options: ['`e.key === "logout"`', '`e.target === window`', 'Nothing, react to every event'], answer: 0 },
      { text: 'Final version:\n\n```js\n// in the tab that logs out\nlocalStorage.setItem(\'logout\', String(Date.now()));\n// in every tab\nwindow.addEventListener(\'storage\', (e) => {\n  if (e.key === \'logout\') showLoggedOut();\n});\n```\n\nThe token itself stays in an HttpOnly cookie; only the harmless marker goes in storage.' },
    ],
    hints: ['Remember which tabs receive storage events.'],
    explanation: 'The `storage` event is a simple cross-tab broadcast channel: other tabs receive it, the writer does not, and only real changes fire it. Filtering on `e.key` keeps unrelated writes from triggering a logout, and keeping the token out of storage preserves security.',
    skills: ['event-driven', 'authentication'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
