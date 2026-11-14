import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, fence, load, casesFrom } from './_cr.mjs';

const M = 'strategies';

// ---------- build-time references ----------
function reachableRef(graph, entry) {
  const seen = new Set();
  const stack = [entry];
  while (stack.length) {
    const name = stack.pop();
    if (seen.has(name) || !(name in graph)) continue;
    seen.add(name);
    for (const c of graph[name]) stack.push(c);
  }
  return [...seen].sort();
}
function readingOrderRef(graph, entry) {
  const out = [];
  const seen = new Set([entry]);
  const queue = [entry];
  if (!(entry in graph)) return [];
  while (queue.length) {
    const name = queue.shift();
    out.push(name);
    for (const c of graph[name]) {
      if (!seen.has(c) && c in graph) { seen.add(c); queue.push(c); }
    }
  }
  return out;
}

const CHECKOUT_GRAPH = {
  handleCheckout: ['loadCart', 'priceCart', 'applyCoupon', 'formatReceipt'],
  loadCart: ['readSession'],
  priceCart: ['lineTotal'],
  lineTotal: [],
  applyCoupon: ['findCoupon'],
  findCoupon: [],
  formatReceipt: ['formatMoney'],
  formatMoney: [],
  readSession: [],
  legacyTotal: ['lineTotal'],
  exportCsv: ['formatMoney'],
};
const NOTIFY_GRAPH = {
  sendDigest: ['loadUser', 'collectUnread', 'renderDigest', 'markSent'],
  loadUser: [],
  collectUnread: ['isUnread'],
  isUnread: [],
  renderDigest: ['renderItem', 'renderFooter'],
  renderItem: ['escapeHtml'],
  renderFooter: [],
  escapeHtml: [],
  markSent: [],
  renderLegacyDigest: ['renderItem'],
  retryQueue: ['sendDigest', 'retryQueue'],
};

// ---------- Lesson 1: entry points and call graphs ----------

const CHECKOUT_SNIPPET = code`
  const log = [];

  function loadCart(id) {
    log.push('load ' + id);
    return { id, items: [{ price: 500, qty: 2 }, { price: 250, qty: 1 }] };
  }

  function priceCart(cart) {
    log.push('price');
    return cart.items.reduce((sum, item) => sum + item.price * item.qty, 0);
  }

  function applyCoupon(total, coupon) {
    log.push('coupon ' + coupon);
    return coupon === 'TENOFF' ? total - 1000 : total;
  }

  function formatReceipt(total) {
    log.push('format');
    return '$' + (total / 100).toFixed(2);
  }

  function handleCheckout(cartId, coupon) {
    const cart = loadCart(cartId);
    const subtotal = priceCart(cart);
    const total = coupon ? applyCoupon(subtotal, coupon) : subtotal;
    return formatReceipt(total);
  }

  console.log(handleCheckout('c1', 'TENOFF'));
  console.log(log.join(' > '));
  console.log(handleCheckout('c2'));
  console.log(log.length);
`;

const entryPoints = lesson('entry-points', 'Entry Points and Call Graphs', `
## Start where the program starts

When you open an unfamiliar file, the worst strategy is to read it from line 1 to the end. Files are ordered for the author's convenience, not yours. Helpers often sit at the top, and the function that actually runs first is buried at the bottom.

Start at an **entry point** instead: the place where control enters this code. Common entry points are:

- the module's **exports** (what other files are allowed to call),
- a route table or command handler (\`app.post('/checkout', handleCheckout)\`),
- a \`main()\` function or the last lines of a script,
- the tests, which call the public functions directly.

From the entry point, build a rough **call graph**: which functions does it call, and which do those call? Read only signatures and return statements at first. You are mapping the territory, not inspecting every tree.

### Worked example

~~~js
export function handleCheckout(cartId, coupon) {
  const cart = loadCart(cartId);
  const subtotal = priceCart(cart);
  const total = coupon ? applyCoupon(subtotal, coupon) : subtotal;
  return formatReceipt(total);
}
~~~

Line 1: this is exported, so it is an entry point. Line 2: \`loadCart\` turns an id into a cart object. Line 3: \`priceCart\` turns the cart into a number. Line 4: the coupon is optional and only \`applyCoupon\` knows how discounts work. Line 5: the result is a formatted string. Without opening a single helper you now know the data flow (id → cart → number → number → string) and which helper to open for a coupon bug. The call graph so far:

~~~text
handleCheckout
├── loadCart
├── priceCart
├── applyCoupon   (only when a coupon is given)
└── formatReceipt
~~~

Functions that no entry point can reach are **dead code**, and you can usually skip them while reading.

### Common mistakes

- Reading top to bottom and getting lost in helpers before you know why they exist.
- Diving into the first helper you see. Finish the outline of the entry point first, then descend.
- Forgetting that a function can be reached from more than one entry point. Check callers before you change it.
`, [
  quiz({
    slug: 'quiz-find-entry', title: 'Where do you start?',
    prompt: 'A module contains these top-level lines. Where should you start reading to learn what it does for the rest of the app?\n\n' + fence(code`
      function normalizeEmail(raw) { /* ... */ }
      function isDisposable(domain) { /* ... */ }
      function scoreSignup(email, ip) { /* ... */ }
      export function reviewSignup(form) { /* calls the three above */ }
    `),
    options: ['`reviewSignup`, the only export', '`normalizeEmail`, because it is first in the file', '`isDisposable`, because it is the smallest', '`scoreSignup`, because it has the most parameters'],
    answer: 0,
    hints: ['Which function can other files actually call?'],
    explanation: 'Only `reviewSignup` is exported, so every use of this module enters through it. Reading it first tells you why the helpers exist and in which order they run. File order says nothing about importance.',
  }),
  flashcard({
    slug: 'card-read-order',
    front: 'In an unfamiliar module, what do you read before any function body?',
    back: 'The **exports and their signatures**, then the places that call them (routes, other modules, tests). That tells you what the module promises before you learn how it works.',
    explanation: 'The public surface is small and stable. The bodies are large and full of detail that only makes sense once you know the purpose.',
  }),
  outputEx({
    slug: 'trace-call-order', title: 'Trace a checkout', difficulty: 2, skills: ['code-reading'],
    prompt: 'Start at the entry point and follow each call. Predict exactly what this prints.',
    code: CHECKOUT_SNIPPET,
    hints: ['The cart is the same for both ids: 2 × 500 + 1 × 250.', 'The second checkout has no coupon, so `applyCoupon` never runs and never logs.'],
    explanation: 'The subtotal is 1250 cents. With `TENOFF` it drops to 250, so the first receipt is `$2.50` and the log has four entries in call order. The second call skips `applyCoupon` because `coupon` is `undefined`, so it adds only three entries: 4 + 3 = 7. Reading only the entry point already told you which helpers run in which case.',
  }),
  stepsEx({
    slug: 'worked-call-graph', title: 'Mapping a notifications module', skills: ['code-reading'],
    prompt: 'You must fix "digest emails show raw HTML tags". The module has these calls (each line lists who a function calls):\n\n' + fence(code`
      sendDigest         -> loadUser, collectUnread, renderDigest, markSent
      collectUnread      -> isUnread
      renderDigest       -> renderItem, renderFooter
      renderItem         -> escapeHtml
      renderLegacyDigest -> renderItem
      retryQueue         -> sendDigest, retryQueue
    `, 'text') + '\n\nOnly `sendDigest` and `retryQueue` are exported.',
    steps: [
      { text: 'Start with the exports. `sendDigest` is the real work; `retryQueue` just calls `sendDigest` again (and itself, to keep retrying).',
        question: 'Which functions does `sendDigest` call directly?', options: ['loadUser, collectUnread, renderDigest, markSent', 'renderItem and escapeHtml, which do the HTML work', 'Every function in the module, directly or not'], answer: 0 },
      { text: 'Its direct callees are the four on its line. The symptom is about HTML in the email body, so the rendering branch is the one to follow: `renderDigest`.',
        question: 'Which function most likely contains the bug?', options: ['`escapeHtml` or how `renderItem` uses it', '`markSent`, which runs after the email is built', '`loadUser`, since the name comes from there'], answer: 0 },
      { text: 'Raw tags mean escaping happens twice or in the wrong place, so open `renderItem` and `escapeHtml`. Now notice `renderLegacyDigest`: it calls `renderItem` too.',
        question: 'Can any export reach `renderLegacyDigest`?', options: ['No: it is dead code you can skip', 'Yes, through `retryQueue` when a send fails', 'Yes, through `renderDigest` for old accounts'], answer: 0 },
      { text: 'No export reaches `renderLegacyDigest`, so it is dead code. But `renderItem` is shared, so a fix there changes every caller that is still alive. Your reading plan:\n\n```text\nsendDigest -> renderDigest -> renderItem -> escapeHtml   (open these)\nloadUser, collectUnread, markSent, renderFooter          (skip for now)\nrenderLegacyDigest                                        (dead, ignore)\n```' },
    ],
    hints: ['Follow the branch of the call graph that matches the symptom.'],
    explanation: 'A call graph turns "read the whole module" into "read four functions". Starting from exports also exposes dead code, which you can ignore, and shared helpers, which you must change carefully.',
  }),
  matchEx({
    slug: 'match-file-roles', title: 'What does this file probably do?',
    prompt: 'Match each file name with its most likely role in a Node service.',
    pairs: [
      ['`server.js`', 'Starts the process and listens on a port'],
      ['`routes.js`', 'Maps URLs and methods to handler functions'],
      ['`utils/money.js`', 'Small pure helpers shared by many files'],
      ['`orders.test.js`', 'Runnable examples of how the code is used'],
      ['`config.js`', 'Reads environment variables into settings'],
    ],
    hints: ['Names are hints, not guarantees, but they are where you start.'],
    explanation: 'File names tell you where to look first. Start at `server.js` or `routes.js` to find entry points, and use tests as examples. Then confirm what each file really does by reading its exports.',
  }),
  parsonsEx({
    slug: 'parsons-handler', title: 'Rebuild the entry point', difficulty: 1,
    prompt: 'Arrange the lines into `handleCheckout(cartId, coupon)`: load the cart, price it, apply the optional coupon to the subtotal, and return the formatted receipt.',
    lines: [
      'function handleCheckout(cartId, coupon) {',
      '  const cart = loadCart(cartId);',
      '  const subtotal = priceCart(cart);',
      '  const total = coupon ? applyCoupon(subtotal, coupon) : subtotal;',
      '  return formatReceipt(total);',
      '}',
    ],
    distractors: ['  const total = applyCoupon(cart, coupon);'],
    hints: ['Each line uses the value produced by the line before it.'],
    explanation: 'The order is forced by data flow: each line consumes the previous result. The distractor passes the whole cart to `applyCoupon` and always applies it, which breaks both the type flow (cart, not a number) and the optional-coupon rule.',
  }),
  spotEx({
    slug: 'spot-arg-order', title: 'Coupon never applies',
    prompt: '`checkout([{ price: 2000, qty: 1 }], "TENOFF")` returns the string `"TENOFF"` instead of the number `1000`. Click the line that causes it.',
    code: code`
      function applyCoupon(code, total) {
        if (code === 'TENOFF') return total - 1000;
        return total;
      }
      function priceCart(items) {
        return items.reduce((sum, it) => sum + it.price * it.qty, 0);
      }
      function checkout(items, coupon) {
        const subtotal = priceCart(items);
        const total = applyCoupon(subtotal, coupon);
        return total;
      }`,
    bugLines: [10],
    hints: ['Compare the parameter order in the definition with the argument order at the call.'],
    explanation: '`applyCoupon` is declared as `(code, total)`, but line 10 calls it with `(subtotal, coupon)`. Inside, `code` is 2000 and `total` is `"TENOFF"`, so the check fails and the function returns the coupon string. Comparing the signature of a helper with each call site is a basic reading habit.',
    skills: ['debugging', 'code-reading'],
  }),
  quiz({
    slug: 'quiz-skim-first', title: 'Twenty minutes, two thousand lines',
    prompt: 'A checkout request fails with a 500 in a 2,000-line service you have never seen. You have 20 minutes. What is the best first move?',
    options: [
      'Read the service file from top to bottom so nothing is missed',
      'Follow only the calls on the failing request path',
      'Rewrite the checkout code in a style you understand first',
      'Read every test file first, then the code they import',
    ],
    answer: 1,
    hints: ['Which lines can actually run during the failing request?'],
    explanation: 'The failing request enters through one route and touches a small slice of the code. Following that path gives you a focused reading list. Tests help, but only the ones for that path.',
  }),
  fnEx({
    slug: 'callers-of', title: 'Who calls this?',
    prompt: 'A call graph is an object mapping each function name to the array of functions it calls, for example `{ main: ["load", "save"], load: [], save: [] }`. Before you change a function you need its callers. Export `callersOf(graph, name)`: return the names of every function whose list includes `name`, sorted alphabetically, each once.',
    fn: 'callersOf',
    cases: [
      { args: [CHECKOUT_GRAPH, 'formatMoney'], expect: ['exportCsv', 'formatReceipt'] },
      { args: [CHECKOUT_GRAPH, 'lineTotal'], expect: ['legacyTotal', 'priceCart'] },
      { args: [CHECKOUT_GRAPH, 'handleCheckout'], expect: [] },
      { args: [NOTIFY_GRAPH, 'retryQueue'], expect: ['retryQueue'] },
      { args: [{ a: ['b', 'b'], b: [], c: ['b'] }, 'b'], expect: ['a', 'c'] },
    ],
    starter: S('callersOf(graph, name)'),
    solution: code`
      export function callersOf(graph, name) {
        return Object.keys(graph)
          .filter((fn) => graph[fn].includes(name))
          .sort();
      }
    `,
    hints: ['Loop over the keys and check each callee list.', '`includes` answers "does this list mention the name?" once, even if it appears twice.'],
    explanation: 'Reversing the edges of a call graph answers "what breaks if I change this?". A recursive function lists itself as a caller, which is worth noticing when you read it.',
  }),
  fnEx({
    slug: 'reachable', title: 'Everything an entry point can reach',
    prompt: 'Export `reachable(graph, entry)`: return every function reachable from `entry` (including `entry` itself), sorted alphabetically. Ignore callee names that are not keys of `graph` (they are library calls). The graph may contain cycles. Return `[]` if `entry` is not in the graph.',
    fn: 'reachable',
    cases: [
      [CHECKOUT_GRAPH, 'handleCheckout'],
      [CHECKOUT_GRAPH, 'priceCart'],
      [NOTIFY_GRAPH, 'retryQueue'],
      [{ a: ['b', 'console.log'], b: ['a'] }, 'a'],
      [{ a: [] }, 'missing'],
    ].map((args) => ({ args, expect: reachableRef(...args) })),
    starter: S('reachable(graph, entry)'),
    solution: code`
      export function reachable(graph, entry) {
        const seen = new Set();
        const stack = [entry];
        while (stack.length) {
          const name = stack.pop();
          if (seen.has(name) || !(name in graph)) continue;
          seen.add(name);
          for (const callee of graph[name]) stack.push(callee);
        }
        return [...seen].sort();
      }
    `,
    hints: ['Keep a set of names you have already visited so cycles stop.', 'A stack (or recursion) visits callees of callees.'],
    explanation: 'This is depth-first search with a visited set. The set prevents infinite loops on recursive functions like `retryQueue`. The result is exactly the slice of a module you may need to read for one entry point.',
    skills: ['code-reading'],
  }),
  fnEx({
    slug: 'dead-code', title: 'Find dead code',
    prompt: 'Export `deadCode(graph, entries)`: return the functions (keys of `graph`) that no entry in `entries` can reach, sorted alphabetically. Entries themselves are alive.',
    fn: 'deadCode',
    cases: [
      { args: [CHECKOUT_GRAPH, ['handleCheckout']], expect: ['exportCsv', 'legacyTotal'] },
      { args: [CHECKOUT_GRAPH, ['handleCheckout', 'exportCsv']], expect: ['legacyTotal'] },
      { args: [NOTIFY_GRAPH, ['sendDigest', 'retryQueue']], expect: ['renderLegacyDigest'] },
      { args: [{ a: ['b'], b: [], c: ['c'] }, []], expect: ['a', 'b', 'c'] },
    ],
    starter: S('deadCode(graph, entries)'),
    solution: code`
      export function deadCode(graph, entries) {
        const alive = new Set();
        const stack = [...entries];
        while (stack.length) {
          const name = stack.pop();
          if (alive.has(name) || !(name in graph)) continue;
          alive.add(name);
          stack.push(...graph[name]);
        }
        return Object.keys(graph).filter((fn) => !alive.has(fn)).sort();
      }
    `,
    hints: ['Start the search from all entries at once.', 'Dead code is every key that the search never marked.'],
    explanation: 'Seeding the search with every entry point finds everything alive in one pass. What remains can be skipped while reading. Note that a self-recursive function with no outside caller (like `c`) is still dead.',
  }),
  fnEx({
    slug: 'declared-functions', title: 'List the functions in a file',
    prompt: 'A quick outline of a file is a list of the functions it declares. Export `declaredFunctions(source)` returning names in source order. Check each line (after leading spaces) for these forms, with an optional `export ` prefix:\n\n- `function name(` or `async function name(`\n- `const name = (`... `=>`, `const name = async (`, `const name = x =>`, or `const name = function` (also `let`/`var`)\n\nOther lines are ignored.',
    fn: 'declaredFunctions',
    cases: [
      { args: ['function a() {}\nconst b = (x) => x;\nexport async function c(y) {\n  return y;\n}'], expect: ['a', 'b', 'c'] },
      { args: ['const limit = 10;\nlet handler = function () {};\nconst double = n => n * 2;\nexport const load = async (id) => id;'], expect: ['handler', 'double', 'load'] },
      { args: ['// function commented() {}\nconst user = { name: "x" };\n  function inner() {}\nconst result = compute(1);'], expect: ['inner'] },
      { args: [''], expect: [] },
    ],
    starter: S('declaredFunctions(source)'),
    solution: code`
      const DECL = /^(?:export\\s+)?(?:async\\s+)?function\\s+([A-Za-z_$][\\w$]*)\\s*\\(/;
      const ARROW = /^(?:export\\s+)?(?:const|let|var)\\s+([A-Za-z_$][\\w$]*)\\s*=\\s*(?:async\\s+)?(?:function\\b|\\([^)]*\\)\\s*=>|[A-Za-z_$][\\w$]*\\s*=>)/;

      export function declaredFunctions(source) {
        const names = [];
        for (const raw of source.split('\\n')) {
          const line = raw.trimStart();
          const m = line.match(DECL) || line.match(ARROW);
          if (m) names.push(m[1]);
        }
        return names;
      }
    `,
    hints: ['Handle one line at a time with `split("\\n")` and `trimStart()`.', 'Two regular expressions are easier to read than one giant one: declarations and assigned functions.'],
    explanation: 'An outline is the cheapest map of a file. A comment starts with `//`, so it never matches the anchored patterns, and `const result = compute(1)` is a call, not a function, because no `=>` or `function` follows the `=`.',
  }),
  fnEx({
    slug: 'call-depth', title: 'How deep does it go?',
    prompt: 'Export `callDepth(graph, entry)`: the number of functions on the **longest** call chain starting at `entry`. `entry` alone counts as 1. Ignore callee names that are not keys of `graph`. You may assume the graph has no cycles.',
    fn: 'callDepth',
    cases: [
      { args: [CHECKOUT_GRAPH, 'handleCheckout'], expect: 3 },
      { args: [CHECKOUT_GRAPH, 'lineTotal'], expect: 1 },
      { args: [{ a: ['b', 'c'], b: ['d'], c: [], d: ['e'], e: ['fetch'] }, 'a'], expect: 4 },
      { args: [{ main: ['x'], x: ['y'], y: [] }, 'main'], expect: 3 },
    ],
    starter: S('callDepth(graph, entry)'),
    solution: code`
      export function callDepth(graph, entry) {
        let deepest = 0;
        for (const callee of graph[entry]) {
          if (callee in graph) deepest = Math.max(deepest, callDepth(graph, callee));
        }
        return 1 + deepest;
      }
    `,
    hints: ['The depth of a function is 1 plus the deepest of its callees.', 'A function with no known callees has depth 1.'],
    explanation: 'Recursion mirrors the definition: one for this function plus the deepest callee. Deep chains are where readers lose track, so knowing the depth tells you how much state you will need to hold in your head.',
    skills: ['recursion'],
  }),
  codeEx({
    slug: 'build-call-graph', title: 'Challenge: build a call graph from source', difficulty: 3,
    prompt: 'Export `buildCallGraph(source)`. The source contains only top-level function declarations: each starts with a line `function name(...) {` at column 0 and ends with a line that is exactly `}`. Return an object whose keys are the declared names in declaration order. Each value is the sorted, de-duplicated list of **declared** functions called inside that body. A call is an identifier followed by `(` that is not preceded by a `.` or another identifier character, so `items.map(` and `console.log(` do not count. Recursive calls count. Ignore the header line itself.',
    starter: S('buildCallGraph(source)'),
    solution: code`
      export function buildCallGraph(source) {
        const lines = source.split('\\n');
        const bodies = {};
        let current = null;
        for (const line of lines) {
          const header = line.match(/^function\\s+([A-Za-z_$][\\w$]*)\\s*\\(/);
          if (header) { current = header[1]; bodies[current] = []; continue; }
          if (line === '}') { current = null; continue; }
          if (current) bodies[current].push(line);
        }
        const names = Object.keys(bodies);
        const graph = {};
        for (const name of names) {
          const found = new Set();
          for (const m of bodies[name].join('\\n').matchAll(/(?<![\\w$.])([A-Za-z_$][\\w$]*)\\s*\\(/g)) {
            if (names.includes(m[1])) found.add(m[1]);
          }
          graph[name] = [...found].sort();
        }
        return graph;
      }
    `,
    tests: [
      t('a small checkout module', `${has('buildCallGraph')}
        const src = [
          'function handleCheckout(id, coupon) {',
          '  const cart = loadCart(id);',
          '  const total = priceCart(cart);',
          '  return formatReceipt(coupon ? applyCoupon(total, coupon) : total);',
          '}',
          'function loadCart(id) {',
          '  return db.get(id);',
          '}',
          'function priceCart(cart) {',
          '  return cart.items.map((it) => lineTotal(it)).reduce((a, b) => a + b, 0);',
          '}',
          'function lineTotal(it) {',
          '  return it.price * it.qty;',
          '}',
          'function applyCoupon(total, code) {',
          '  return total - 100;',
          '}',
          'function formatReceipt(total) {',
          "  console.log('formatting');",
          "  return '$' + (total / 100).toFixed(2);",
          '}',
        ].join('\\n');
        const g = mod.buildCallGraph(src);
        assert.deepStrictEqual(Object.keys(g), ['handleCheckout', 'loadCart', 'priceCart', 'lineTotal', 'applyCoupon', 'formatReceipt']);
        assert.deepStrictEqual(g.handleCheckout, ['applyCoupon', 'formatReceipt', 'loadCart', 'priceCart']);
        assert.deepStrictEqual(g.priceCart, ['lineTotal']);
        assert.deepStrictEqual(g.loadCart, []);
        assert.deepStrictEqual(g.formatReceipt, []);`),
      t('recursion, duplicates, and method calls', `${has('buildCallGraph')}
        const src = [
          'function walk(node) {',
          '  if (!node) return 0;',
          '  visit(node); visit (node);',
          '  return walk(node.left) + walk(node.right) + helper.walk(node);',
          '}',
          'function visit(node) {',
          '  return node.walk();',
          '}',
        ].join('\\n');
        assert.deepStrictEqual(mod.buildCallGraph(src), { walk: ['visit', 'walk'], visit: [] });`),
      t('the header line is not a call', `${has('buildCallGraph')}
        const src = 'function a() {\\n  return 1;\\n}\\nfunction b() {\\n  return a() + a();\\n}';
        assert.deepStrictEqual(mod.buildCallGraph(src), { a: [], b: ['a'] });`),
    ],
    hints: ['First split the source into bodies: a header line starts a body, a lone `}` ends it.', 'Then scan each body with a global regex and keep only names that were declared.', 'A lookbehind like `(?<![\\w$.])` rejects `items.map(` and `xwalk(`.'],
    explanation: 'Splitting first and analyzing second keeps each step simple. Filtering to declared names removes library calls, and the lookbehind skips method calls, which belong to other objects. Real tools use a parser, but this is enough to map a small module before you read it.',
    skills: ['code-reading'],
  }),
  fnEx({
    slug: 'reading-order', title: 'A top-down reading order',
    reviewOf: ref(M, 'entry-points', 'build-call-graph'),
    prompt: 'Read breadth-first: the entry point, then everything it calls, then the next level down. Export `readingOrder(graph, entry)`: start with `entry`, then visit callees level by level in the order they are listed, each function once. Skip names that are not keys of `graph`. Return `[]` if `entry` is not a key.',
    fn: 'readingOrder',
    cases: [
      [CHECKOUT_GRAPH, 'handleCheckout'],
      [NOTIFY_GRAPH, 'retryQueue'],
      [{ a: ['c', 'b'], b: ['d'], c: ['d', 'e'], d: [], e: ['a'] }, 'a'],
      [{ a: [] }, 'zzz'],
    ].map((args) => ({ args, expect: readingOrderRef(...args) })),
    starter: S('readingOrder(graph, entry)'),
    solution: code`
      export function readingOrder(graph, entry) {
        if (!(entry in graph)) return [];
        const order = [];
        const seen = new Set([entry]);
        const queue = [entry];
        while (queue.length) {
          const name = queue.shift();
          order.push(name);
          for (const callee of graph[name]) {
            if (!seen.has(callee) && callee in graph) {
              seen.add(callee);
              queue.push(callee);
            }
          }
        }
        return order;
      }
    `,
    hints: ['Use a queue instead of a stack to go level by level.', 'Mark a function as seen when you enqueue it, not when you dequeue it.'],
    explanation: 'Breadth-first order matches how you should read: the outline first, details later. Marking names when they are enqueued stops a function from appearing twice when two callers at the same level share it.',
  }),
]);

// ---------- Lesson 2: names, shapes and data flow ----------

const PIPELINE_SNIPPET = code`
  const rows = [
    'ana, 2024-03-01, 1250',
    'ben, 2024-03-01, 400',
    'ana, 2024-03-02, 300',
    ' ben ,2024-03-03, 900',
  ];

  function parseRow(line) {
    const [name, date, cents] = line.split(',').map((part) => part.trim());
    return { name, date, cents: Number(cents) };
  }

  function groupByName(records) {
    const groups = {};
    for (const r of records) {
      (groups[r.name] ??= []).push(r);
    }
    return groups;
  }

  function summarize(groups) {
    return Object.entries(groups).map(([name, list]) => ({
      name,
      orders: list.length,
      total: list.reduce((sum, r) => sum + r.cents, 0),
    }));
  }

  const summary = summarize(groupByName(rows.map(parseRow)));
  for (const s of summary) console.log(s.name + ': ' + s.orders + ' orders, ' + s.total);
  console.log(Object.keys(groupByName(rows.map(parseRow))).length);
`;

const REVENUE_LEGACY = code`
  function proc(d) {
    var r = {}, i, x, k;
    for (i = 0; i < d.length; i++) {
      x = d[i];
      if (x.s !== 'void') {
        k = x.c.toLowerCase();
        if (r[k] === undefined) { r[k] = 0; }
        r[k] = r[k] + x.q * x.p;
      }
    }
    return r;
  }
`;
const revenueLegacy = load(REVENUE_LEGACY, 'proc');

const LEADERBOARD_LEGACY = code`
  function lb(a, o) {
    o = o || {};
    var m = o.min == null ? 1 : o.min;
    var n = o.top || 3;
    var t = {};
    var c = {};
    a.forEach(function (g) {
      if (!(g.p in t)) { t[g.p] = 0; c[g.p] = 0; }
      t[g.p] += g.pts;
      c[g.p]++;
    });
    var out = [];
    for (var p in t) {
      if (c[p] >= m) out.push([p, t[p], c[p]]);
    }
    out.sort(function (x, y) {
      if (y[1] !== x[1]) return y[1] - x[1];
      if (x[2] !== y[2]) return x[2] - y[2];
      return x[0] < y[0] ? -1 : 1;
    });
    return out.slice(0, n).map(function (r, i) {
      return (i + 1) + '. ' + r[0] + ' ' + r[1];
    });
  }
`;
const leaderboardLegacy = load(LEADERBOARD_LEGACY, 'lb');
const GAMES = [
  { p: 'ana', pts: 30 }, { p: 'ben', pts: 50 }, { p: 'cy', pts: 20 }, { p: 'ana', pts: 20 },
  { p: 'dee', pts: 50 }, { p: 'cy', pts: 35 }, { p: 'ben', pts: 0 }, { p: 'eve', pts: 10 },
];

const STOCK_LEGACY = code`
  function chk(inv, ord) {
    var res = [], ok = true, j, it, have;
    for (j = 0; j < ord.length; j++) {
      it = ord[j];
      have = inv[it.sku] ? inv[it.sku] : 0;
      if (have - it.qty < 0) { ok = false; res.push(it.sku + ':' + (it.qty - have)); }
    }
    return ok ? 'OK' : 'SHORT ' + res.join(',');
  }
`;
const stockLegacy = load(STOCK_LEGACY, 'chk');

function shapeOfRef(v) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return v.length ? shapeOfRef(v[0]) + '[]' : 'unknown[]';
  if (typeof v === 'object') {
    const keys = Object.keys(v);
    return keys.length ? '{ ' + keys.map((k) => k + ': ' + shapeOfRef(v[k])).join(', ') + ' }' : '{}';
  }
  return typeof v;
}

const namesAndFlow = lesson('names-and-data-flow', 'Names, Shapes and Data Flow', `
## Names are hypotheses

A good name is the cheapest documentation there is. \`isExpired\` probably returns a boolean. \`usersById\` is probably an object keyed by id. \`fetchOrders\` probably does I/O and returns a Promise. \`toCents\` probably returns a new value without changing its input.

Treat each name as a **hypothesis** and confirm it with one quick look at the return statement. Names drift: someone adds a cache write to \`getUser\`, and now a "getter" has a side effect. When the code and the name disagree, believe the code and note the surprise.

## Follow one piece of data

The second strategy is to pick one value and follow it through the program, writing down its **shape** at each step. Shapes are more useful than values when you read: you want to know "an array of \`{ name, cents }\`" more than "the third row".

### Worked example

~~~js
const summary = summarize(groupByName(rows.map(parseRow)));
~~~

Read it inside-out, the order it runs:

1. \`rows\` is \`string[]\`, lines like \`'ana, 2024-03-01, 1250'\`.
2. \`rows.map(parseRow)\` is \`{ name, date, cents }[]\`. Open \`parseRow\` once to confirm \`cents\` becomes a number.
3. \`groupByName(...)\` is an object: \`{ [name]: record[] }\`.
4. \`summarize(...)\` is \`{ name, orders, total }[]\`.

Now any question about the output ("why is Ben's total wrong?") tells you which step to open. A bad total with a correct order count points at \`summarize\` or at the \`cents\` parsing, not at grouping.

### Common mistakes

- Trusting a name without checking. \`sortedByPrice(list)\` might sort the caller's array in place.
- Tracking values instead of shapes, and drowning in detail.
- Missing mutation. Watch for \`push\`, \`sort\`, \`splice\`, \`delete\`, and assignment to a parameter's properties. These change data that the caller can still see.
`, [
  flashcard({
    slug: 'card-name-hypothesis',
    front: 'Why treat a function name as a hypothesis rather than a fact?',
    back: 'Names drift as code changes. Confirm the name with a quick look at the return value and any side effects. When the name and the code disagree, the code is what runs.',
    explanation: 'A wrong name is one of the most common sources of reading mistakes, because you stop looking once the name seems to answer your question.',
  }),
  quiz({
    slug: 'quiz-get-vs-fetch', title: 'get or fetch?',
    prompt: 'A codebase has both `getUser(id)` and `fetchUser(id)`. Following common naming conventions, which one most likely returns a Promise and talks to the network?',
    options: ['`fetchUser`', '`getUser`', 'Neither; names never carry that information', 'Both, because they take the same argument'],
    answer: 0,
    hints: ['Which verb usually implies I/O?'],
    explanation: '"fetch" and "load" usually mean I/O, so the result is async. "get" usually reads something already in memory. Confirm by looking for `async` or `await` in the body.',
  }),
  matchEx({
    slug: 'match-name-patterns', title: 'Name patterns',
    prompt: 'Match each name with what you should expect before reading its body.',
    pairs: [
      ['`isActive(user)`', 'Returns true or false'],
      ['`usersById`', 'An object keyed by user id'],
      ['`toCents(amount)`', 'Returns a converted value and leaves its input alone'],
      ['`fetchOrders()`', 'Async work that reaches outside the process'],
      ['`ensureIndex()`', 'Creates something only if missing; safe to call twice'],
      ['`onSubmit`', 'A callback that runs when an event fires'],
    ],
    hints: ['Prefixes like is, to, fetch, ensure, and on carry strong conventions.'],
    explanation: 'Conventions let you guess a function\'s contract from its name. They are not enforced by the language, so a quick check of the body is still part of reading.',
  }),
  outputEx({
    slug: 'trace-pipeline-shape', title: 'Follow the rows', difficulty: 2, skills: ['code-reading', 'data-transformation'],
    prompt: 'Follow the data through all three steps. Predict exactly what this prints.',
    code: PIPELINE_SNIPPET,
    hints: ['`trim()` runs on every part, so `" ben "` becomes `"ben"`.', 'Group first, then count and sum each group.'],
    explanation: '`parseRow` trims each part, so the stray spaces around `ben` vanish and both Ben rows land in the same group. Ana has 1250 + 300 = 1550 over 2 orders; Ben has 400 + 900 = 1300 over 2 orders. There are 2 groups. Without the trim there would be a third "customer" named " ben ".',
  }),
  stepsEx({
    slug: 'worked-shape-tracking', title: 'Writing down shapes', skills: ['code-reading', 'data-transformation'],
    prompt: 'A report shows Ben with **three** orders, but he placed two. You read the pipeline from the lesson, `summarize(groupByName(rows.map(parseRow)))`, but this version of `parseRow` is:\n\n' + fence(code`
      function parseRow(line) {
        const [name, date, cents] = line.split(',');
        return { name, date, cents: Number(cents) };
      }
    `),
    steps: [
      { text: 'Write the shape after each step. `rows` is `string[]`. After `map(parseRow)` it is `{ name, date, cents }[]`.',
        question: 'For the line `" ben ,2024-03-03, 900"`, what is `name`?', options: ['`" ben "` with spaces', '`"ben"`, already trimmed by split', '`undefined`, since the field is padded'], answer: 0 },
      { text: 'This `parseRow` does not trim, so `name` keeps its spaces: `" ben "`. `Number(" 900")` is still 900, because `Number` ignores surrounding whitespace, so the cents look fine.',
        question: 'What does `groupByName` produce for the Ben rows?', options: ['Two keys: `"ben"` and `" ben "`', 'One key `"ben"` with both rows in it', 'An error about a duplicate key'], answer: 0 },
      { text: 'The groups object now has keys `ana`, `ben`, and `" ben "`. When a report prints names, `" ben "` and `ben` look almost the same.',
        question: 'Where should the fix go?', options: ['In `parseRow`, where the bad value is created', 'In the report printer, by trimming names when printing', 'In `summarize`, by merging similar keys'], answer: 0 },
      { text: 'Fix it where the value is created: trim each part in `parseRow`. Every later step then receives clean data. Shapes told you which step owns the problem: grouping was correct, and its input was wrong.\n\n```js\nconst [name, date, cents] = line.split(\',\').map((part) => part.trim());\n```' },
    ],
    hints: ['Look at what `split(",")` leaves around each value.'],
    explanation: 'Tracking shapes and one concrete row exposes the difference between "grouping is broken" and "grouping received two different keys". The fix belongs where the bad value is created, so every consumer benefits.',
  }),
  spotEx({
    slug: 'spot-sorted-copy', title: 'The catalog reorders itself',
    prompt: 'After `renderCatalog(products)` runs, the editors\' hand-picked order in `products` is gone: the array is now sorted by price, and the rendered list is too. Click the line that causes it.',
    code: code`
      function sortedByPrice(products) {
        return products.sort((a, b) => a.price - b.price);
      }
      function cheapest(products) {
        return sortedByPrice(products)[0];
      }
      function renderCatalog(products) {
        const first = cheapest(products);
        return products.map((p) => (p === first ? '* ' : '  ') + p.name).join('\\n');
      }`,
    bugLines: [2],
    hints: ['The name says "sorted copy". Does `sort` make a copy?'],
    explanation: '`Array.prototype.sort` sorts in place and returns the same array, so line 2 reorders the caller\'s `products`. The name promises a fresh sorted list. Copy first with `[...products].sort(...)` or use `toSorted`.',
    skills: ['debugging', 'immutability'],
  }),
  parsonsEx({
    slug: 'parsons-pipeline', title: 'Order a pipeline',
    prompt: 'Arrange the lines into `totalsByCustomer(lines)`: parse each line, group by name, summarize the groups, and return only customers with a positive total.',
    lines: [
      'function totalsByCustomer(lines) {',
      '  const records = lines.map(parseRow);',
      '  const groups = groupByName(records);',
      '  const summary = summarize(groups);',
      '  return summary.filter((s) => s.total > 0);',
      '}',
    ],
    distractors: ['  const groups = groupByName(lines);'],
    hints: ['Each helper expects a specific shape. Which shape does `groupByName` need?'],
    explanation: 'The shapes force the order: strings → records → groups → summaries. The distractor groups raw strings, which have no `name` property, so every row would land under `undefined`.',
    skills: ['data-transformation'],
  }),
  quiz({
    slug: 'quiz-mutation-signal', title: 'Which one mutates?',
    prompt: 'Judging only by name and convention, which function most likely changes the array you pass in?',
    options: ['`sortInPlace(list)`', '`toSorted(list)`', '`sortedCopy(list)`', '`compareByPrice(a, b)`'],
    answer: 0,
    hints: ['"In place" is a technical phrase with a precise meaning.'],
    explanation: '"In place" means the input itself is modified. `toSorted` and `sortedCopy` promise a new array, and a comparator only compares two items. Verify by looking for `sort`, `splice`, or `push` on the parameter.',
  }),
  fnEx({
    slug: 'shape-of', title: 'Write down a shape',
    prompt: 'Export `shapeOf(value)`, a helper for noting shapes while you read. Rules: `null` → `"null"`; arrays → the shape of the first element plus `"[]"`, or `"unknown[]"` when empty; plain objects → `"{ key: shape, ... }"` in key order, or `"{}"` when empty; anything else → its `typeof`.',
    fn: 'shapeOf',
    cases: casesFrom(shapeOfRef, [
      [{ name: 'ana', cents: 1250 }],
      [[{ id: 1, tags: ['a', 'b'], owner: null }]],
      [[]],
      [{ groups: { ana: [] }, ok: true }],
      ['hello'],
      [[[1, 2], [3]]],
      [{}],
    ]),
    starter: S('shapeOf(value)'),
    solution: code`
      export function shapeOf(value) {
        if (value === null) return 'null';
        if (Array.isArray(value)) return value.length ? shapeOf(value[0]) + '[]' : 'unknown[]';
        if (typeof value === 'object') {
          const keys = Object.keys(value);
          if (!keys.length) return '{}';
          return '{ ' + keys.map((k) => k + ': ' + shapeOf(value[k])).join(', ') + ' }';
        }
        return typeof value;
      }
    `,
    hints: ['Check `null` and arrays before the general `typeof value === "object"` test.', 'Recurse on each property and on the first array element.'],
    explanation: 'The order of checks matters because `typeof null` and `typeof []` are both `"object"`. Recursion gives nested shapes like `{ id: number, tags: string[] }[]`, which is exactly the note you want next to a pipeline step.',
    skills: ['recursion'],
  }),
  fnEx({
    slug: 'naming-warnings', title: 'Names that lie',
    prompt: 'Export `namingWarnings(fns)`. Each item is `{ name, returns }`, where `returns` is a type label such as `"boolean"`, `"string"`, `"Promise"`, `"undefined"`, or `"object"`. Produce warnings in input order:\n\n- names starting with `is`, `has`, `can`, or `should` followed by an uppercase letter must return `"boolean"` → `"<name>: expected boolean"`\n- names starting with `fetch` or `load` followed by an uppercase letter must return `"Promise"` → `"<name>: expected Promise"`\n- names starting with `to` followed by an uppercase letter must not return `"undefined"` → `"<name>: expected a value"`',
    fn: 'namingWarnings',
    cases: [
      { args: [[{ name: 'isExpired', returns: 'boolean' }, { name: 'hasAccess', returns: 'string' }, { name: 'fetchOrders', returns: 'object' }]], expect: ['hasAccess: expected boolean', 'fetchOrders: expected Promise'] },
      { args: [[{ name: 'toCents', returns: 'undefined' }, { name: 'total', returns: 'undefined' }, { name: 'loadUser', returns: 'Promise' }]], expect: ['toCents: expected a value'] },
      { args: [[{ name: 'island', returns: 'string' }, { name: 'tokenize', returns: 'undefined' }, { name: 'canEdit', returns: 'undefined' }]], expect: ['canEdit: expected boolean'] },
      { args: [[]], expect: [] },
    ],
    starter: S('namingWarnings(fns)'),
    solution: code`
      export function namingWarnings(fns) {
        const warnings = [];
        for (const { name, returns } of fns) {
          if (/^(is|has|can|should)[A-Z]/.test(name) && returns !== 'boolean') warnings.push(name + ': expected boolean');
          else if (/^(fetch|load)[A-Z]/.test(name) && returns !== 'Promise') warnings.push(name + ': expected Promise');
          else if (/^to[A-Z]/.test(name) && returns === 'undefined') warnings.push(name + ': expected a value');
        }
        return warnings;
      }
    `,
    hints: ['The uppercase letter is what separates `island` from `isLand`.', 'A regex like `/^(is|has)[A-Z]/` checks the prefix and the capital at once.'],
    explanation: 'Requiring an uppercase letter after the prefix avoids false alarms on words like `island` and `tokenize`. A lint rule like this flags exactly the names that would mislead a reader.',
  }),
  fnEx({
    slug: 'usages-of', title: 'Find every reference',
    prompt: 'Export `usagesOf(source, name)`: return the 1-based line numbers where `name` appears as a whole identifier. It must not be part of a longer identifier (letters, digits, `_`, `$` on either side). Ignore everything after `//` on a line. List each line once.',
    fn: 'usagesOf',
    cases: [
      { args: ['const total = 0;\nfunction add(x) {\n  return total + x; // total so far\n}\nconst subtotal = add(total);', 'total'], expect: [1, 3, 5] },
      { args: ['let $id = 1;\nconst id = $id + id_2;\nconsole.log(id, id);', 'id'], expect: [2, 3] },
      { args: ['// cart is loaded here\nconst carts = [];\ncart.push(1);', 'cart'], expect: [3] },
      { args: ['a.b.c', 'b'], expect: [1] },
    ],
    starter: S('usagesOf(source, name)'),
    solution: code`
      export function usagesOf(source, name) {
        const escaped = name.replace(/[$]/g, '\\\\$');
        const pattern = new RegExp('(?<![\\\\w$])' + escaped + '(?![\\\\w$])');
        const lines = [];
        source.split('\\n').forEach((line, i) => {
          const code = line.split('//')[0];
          if (pattern.test(code)) lines.push(i + 1);
        });
        return lines;
      }
    `,
    hints: ['Cut each line at `//` before searching.', 'Lookarounds such as `(?<![\\w$])` and `(?![\\w$])` enforce whole identifiers.'],
    explanation: 'Whole-identifier matching is what an editor\'s "find references" approximates. Without the boundaries, searching for `id` would also hit `$id` and `id_2`, and the noise hides the real uses. Property access like `a.b.c` still counts here because `.` is not an identifier character.',
  }),
  fnEx({
    slug: 'mutated-keys', title: 'What did that call change?',
    prompt: 'When you suspect a function mutates its argument, snapshot the object before and after the call. Export `mutatedKeys(before, after)`: return the sorted top-level keys that were added, removed, or whose value changed. Compare values with `JSON.stringify`.',
    fn: 'mutatedKeys',
    cases: [
      { args: [{ id: 1, items: [1, 2], total: 3 }, { id: 1, items: [1, 2, 9], total: 12 }], expect: ['items', 'total'] },
      { args: [{ a: 1, b: 2 }, { a: 1, c: 2 }], expect: ['b', 'c'] },
      { args: [{ user: { name: 'ana' } }, { user: { name: 'ana' } }], expect: [] },
      { args: [{}, { cachedAt: 5 }], expect: ['cachedAt'] },
    ],
    starter: S('mutatedKeys(before, after)'),
    solution: code`
      export function mutatedKeys(before, after) {
        const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
        return [...keys]
          .filter((k) => !(k in before) || !(k in after) || JSON.stringify(before[k]) !== JSON.stringify(after[k]))
          .sort();
      }
    `,
    hints: ['Collect the keys from both objects into one set.', 'A key is changed if it is missing on one side or its JSON differs.'],
    explanation: 'Comparing snapshots turns a suspicion ("this getter writes a cache field") into evidence. Remember that the "before" snapshot must be a copy, such as `structuredClone(obj)`, or it will change along with the original.',
    skills: ['immutability'],
  }),
  fnEx({
    slug: 'untangle-revenue', title: 'Untangle a revenue report',
    prompt: 'This legacy function is still called in production. Its fields are `c` (customer), `s` (status), `q` (quantity) and `p` (unit price in cents).\n\n' + fence(REVENUE_LEGACY) + '\n\nExport `revenueByCustomer(orders)` that returns exactly the same results, written with clear names.',
    fn: 'revenueByCustomer',
    cases: casesFrom(revenueLegacy, [
      [[{ c: 'Ana', s: 'paid', q: 2, p: 500 }, { c: 'ben', s: 'paid', q: 1, p: 900 }, { c: 'ANA', s: 'paid', q: 1, p: 100 }]],
      [[{ c: 'ana', s: 'void', q: 5, p: 500 }, { c: 'cy', s: 'refunded', q: 1, p: 300 }]],
      [[{ c: 'dee', s: 'void', q: 1, p: 1 }]],
      [[]],
    ]),
    starter: S('revenueByCustomer(orders)'),
    solution: code`
      export function revenueByCustomer(orders) {
        const totals = {};
        for (const order of orders) {
          if (order.s === 'void') continue;
          const customer = order.c.toLowerCase();
          totals[customer] = (totals[customer] ?? 0) + order.q * order.p;
        }
        return totals;
      }
    `,
    hints: ['Which orders are skipped? Only one status is excluded.', 'Customer keys are lowercased, so "Ana" and "ANA" are one customer.'],
    explanation: 'Reading the legacy code line by line gives the contract: skip void orders, lowercase the customer, and add quantity × price. Refunded orders still count, which is surprising but is the current behavior, so a faithful rewrite keeps it and someone files a question about it.',
    skills: ['code-reading', 'data-transformation'],
  }),
  fnEx({
    slug: 'untangle-leaderboard', title: 'Challenge: untangle a leaderboard', difficulty: 3,
    prompt: 'Read this legacy leaderboard carefully. Each game is `{ p: player, pts: points }`.\n\n' + fence(LEADERBOARD_LEGACY) + '\n\nExport `leaderboard(games, options)` with the same behavior, written clearly. Every quirk counts: decide what `min` and `top` default to, what `top: 0` does, and how ties are broken.',
    fn: 'leaderboard',
    cases: casesFrom(leaderboardLegacy, [
      [GAMES],
      [GAMES, { top: 5 }],
      [GAMES, { min: 2, top: 10 }],
      [GAMES, { top: 0 }],
      [GAMES, { min: 0, top: 2 }],
      [[{ p: 'zed', pts: 10 }, { p: 'amy', pts: 10 }, { p: 'kim', pts: 5 }, { p: 'kim', pts: 5 }], { top: 3 }],
      [[]],
    ]),
    starter: S('leaderboard(games, options)'),
    solution: code`
      export function leaderboard(games, options = {}) {
        const minGames = options.min ?? 1;
        const top = options.top || 3; // top: 0 falls back to 3, like the original
        const stats = new Map();
        for (const { p: player, pts } of games) {
          const s = stats.get(player) ?? { player, points: 0, games: 0 };
          s.points += pts;
          s.games += 1;
          stats.set(player, s);
        }
        return [...stats.values()]
          .filter((s) => s.games >= minGames)
          .sort((a, b) => b.points - a.points || a.games - b.games || (a.player < b.player ? -1 : 1))
          .slice(0, top)
          .map((s, i) => (i + 1) + '. ' + s.player + ' ' + s.points);
      }
    `,
    hints: ['`o.min == null` is true for both `null` and `undefined`. `o.top || 3` treats 0 as missing.', 'Ties: more points first, then fewer games, then name alphabetically.', 'Called with no options, `o || {}` makes the defaults apply.'],
    explanation: 'The legacy code packs three decisions into cryptic lines: defaults (`min` 1, `top` 3 even when `top` is 0), aggregation (points and games per player), and a three-level sort. Naming each piece makes the quirks visible. The `top: 0` behavior is probably a bug, but a faithful rewrite keeps it and raises it separately.',
    skills: ['code-reading', 'data-transformation'],
  }),
  fnEx({
    slug: 'untangle-stock', title: 'Untangle a stock check',
    reviewOf: ref(M, 'names-and-data-flow', 'untangle-leaderboard'),
    prompt: 'Another legacy helper. `inv` maps SKU → units on hand; `ord` is an array of `{ sku, qty }` order lines.\n\n' + fence(STOCK_LEGACY) + '\n\nExport `stockCheck(inventory, orderLines)` with the same behavior and clear names.',
    fn: 'stockCheck',
    cases: casesFrom(stockLegacy, [
      [{ A1: 5, B2: 0 }, [{ sku: 'A1', qty: 3 }]],
      [{ A1: 5, B2: 0 }, [{ sku: 'A1', qty: 7 }, { sku: 'B2', qty: 1 }, { sku: 'C3', qty: 2 }]],
      [{ A1: 2 }, [{ sku: 'A1', qty: 2 }, { sku: 'A1', qty: 2 }]],
      [{}, []],
    ]),
    starter: S('stockCheck(inventory, orderLines)'),
    solution: code`
      export function stockCheck(inventory, orderLines) {
        const shortages = [];
        for (const { sku, qty } of orderLines) {
          const onHand = inventory[sku] || 0;
          if (qty > onHand) shortages.push(sku + ':' + (qty - onHand));
        }
        return shortages.length ? 'SHORT ' + shortages.join(',') : 'OK';
      }
    `,
    hints: ['A missing SKU counts as zero on hand.', 'Each line is checked on its own; stock is never decremented.'],
    explanation: 'The `ok` flag is just "were there any shortages", so the clear version uses the list length. Note what the code does **not** do: two lines for the same SKU are each checked against the full stock, so `A1` with 2 on hand passes two orders of 2. Reading carefully exposes that gap.',
    skills: ['code-reading'],
  }),
]);

export default module_(M, 'Reading Strategies', [entryPoints, namesAndFlow]);
