import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, fence, load, casesFrom } from './_cr.mjs';

const M = 'tracing';

// ---------- build-time references ----------
function loopIterationsRef(start, end, step, inclusive) {
  let n = 0;
  for (let i = start; inclusive ? i <= end : i < end; i += step) n++;
  return n;
}
const val = (regs, v) => (/^-?\d+$/.test(v) ? Number(v) : regs[v] ?? 0);
function stepMachine(program, regs, pc) {
  const [op, r, v] = program[pc].split(' ');
  if (op === 'set') regs[r] = val(regs, v);
  else if (op === 'add') regs[r] = (regs[r] ?? 0) + val(regs, v);
  else if (op === 'sub') regs[r] = (regs[r] ?? 0) - val(regs, v);
  else if (op === 'jnz') return val(regs, r) !== 0 ? pc + Number(v) : pc + 1;
  return pc + 1;
}
function runRegistersRef(program) {
  const regs = {};
  let pc = 0;
  let steps = 0;
  while (pc >= 0 && pc < program.length && steps < 10000) { pc = stepMachine(program, regs, pc); steps++; }
  return regs;
}
function traceTableRef(program, maxSteps = 50) {
  const regs = {};
  const rows = [];
  let pc = 0;
  while (pc >= 0 && pc < program.length && rows.length < maxSteps) {
    const at = pc;
    pc = stepMachine(program, regs, pc);
    const state = Object.keys(regs).sort().map((k) => k + '=' + regs[k]).join(' ');
    rows.push(at + ': ' + program[at] + ' | ' + state);
  }
  return rows;
}
function eventOrderRef(tasks) {
  const sync = tasks.filter((x) => x.kind === 'sync').map((x) => x.label);
  const micro = tasks.filter((x) => x.kind === 'micro').map((x) => x.label);
  const timers = tasks.map((x, i) => ({ ...x, i })).filter((x) => x.kind === 'timer').sort((a, b) => a.delay - b.delay || a.i - b.i).map((x) => x.label);
  return [...sync, ...micro, ...timers];
}
function debounceRef(calls, wait) {
  const fires = [];
  for (let i = 0; i < calls.length; i++) {
    const next = calls[i + 1];
    if (next === undefined || next - calls[i] >= wait) fires.push(calls[i] + wait);
  }
  return fires;
}
function throttleRef(calls, interval) {
  const fires = [];
  let last = -Infinity;
  for (const c of calls) if (c - last >= interval) { fires.push(c); last = c; }
  return fires;
}
function runEventLoopRef(program) {
  const logs = [];
  const micro = [];
  const timers = [];
  let clock = 0;
  let seq = 0;
  const exec = (actions) => {
    for (const a of actions) {
      if (a[0] === 'log') logs.push(clock + ' ' + a[1]);
      else if (a[0] === 'micro') micro.push(a[1]);
      else if (a[0] === 'timer') timers.push({ name: a[1], due: clock + a[2], seq: seq++ });
    }
  };
  const drain = () => { while (micro.length) exec(program[micro.shift()]); };
  exec(program.main);
  drain();
  while (timers.length) {
    timers.sort((a, b) => a.due - b.due || a.seq - b.seq);
    const next = timers.shift();
    clock = next.due;
    exec(program[next.name]);
    drain();
  }
  return logs;
}

const PAIRS_LEGACY = code`
  function countPairs(n) {
    let pairs = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        pairs++;
      }
    }
    return pairs;
  }
`;
const pairsLegacy = load(PAIRS_LEGACY, 'countPairs');

const GRID_STARTER = code`
  export function makeGrid(rows, cols) {
    return new Array(rows).fill(new Array(cols).fill('.'));
  }

  export function place(grid, r, c, mark) {
    grid[r][c] = mark;
    return grid;
  }

  export function render(grid) {
    return grid.map((row) => row.join('')).join('\\n');
  }
`;

const PAGINATE_STARTER = code`
  // Pages are numbered from 1.
  export function totalPages(count, size) {
    return Math.floor(count / size);
  }

  export function pageItems(items, page, size) {
    const start = page * size;
    return items.slice(start, start + size);
  }

  export function pageLabel(items, page, size) {
    const shown = pageItems(items, page, size);
    return 'Page ' + page + ' of ' + totalPages(items.length, size) + ' (' + shown.length + ' items)';
  }
`;

// ---------- Lesson 1: tracing state by hand ----------

const tracingState = lesson('tracing-state', 'Tracing State by Hand', `
## Be the computer

Tracing means running code in your head (or on paper) one line at a time, writing down every variable that changes. It is slow, and that is the point. When you skim, you see what you **expect** the code to do. When you trace, you see what it **does**.

The tool for this is a **trace table**: one column per variable, one row per step.

### Worked example

~~~js
function compress(text) {
  let out = '';
  let count = 1;
  for (let i = 1; i <= text.length; i++) {
    if (text[i] === text[i - 1]) count++;
    else { out += text[i - 1] + (count > 1 ? count : ''); count = 1; }
  }
  return out;
}
compress('aab');
~~~

| i | text[i] | text[i-1] | count | out |
|---|---|---|---|---|
| 1 | a | a | 2 | '' |
| 2 | b | a | 1 | 'a2' |
| 3 | undefined | b | 1 | 'a2b' |

Row 3 is the interesting one. The loop runs while \`i <= text.length\`, so it reads one past the end on purpose: \`undefined\` never equals the last character, which flushes the final run. A skim would flag \`<=\` as an off-by-one bug. The trace shows it is deliberate.

## References are not copies

Objects and arrays are passed by reference. If two variables point at the same array, a \`push\` through one is visible through the other. \`{ ...obj }\` and \`Object.assign({}, obj)\` copy only the top level: nested arrays are still shared. When you trace, draw an arrow from each variable to the object it refers to.

### Common mistakes

- Tracing what a line *should* do instead of what it says. Read each operator literally.
- Forgetting that \`return\` inside a loop ends the whole function, not just the loop.
- Treating a shallow copy as a deep copy, then being surprised that a nested array changed.
`, [
  outputEx({
    slug: 'trace-compress', title: 'Trace a run-length encoder', skills: ['code-reading'],
    prompt: 'Build a trace table in your head (or on paper). Predict exactly what this prints.',
    code: code`
      function compress(text) {
        let out = '';
        let count = 1;
        for (let i = 1; i <= text.length; i++) {
          if (text[i] === text[i - 1]) {
            count++;
          } else {
            out += text[i - 1] + (count > 1 ? count : '');
            count = 1;
          }
        }
        return out;
      }

      console.log(compress('aaabccdddd'));
      console.log(compress('abc'));
      console.log(JSON.stringify(compress('')));
    `,
    hints: ['The loop reads one index past the end, where `text[i]` is `undefined`.', 'A run of length 1 adds only the character, with no number.'],
    explanation: 'Each time the character changes, the previous run is flushed as the character plus its count (counts of 1 are omitted). The extra iteration at `i === text.length` flushes the last run. For the empty string the loop condition `1 <= 0` is false at once, so the result is `""`.',
  }),
  flashcard({
    slug: 'card-trace-table',
    front: 'What is a trace table and when should you build one?',
    back: 'A table with one column per variable and one row per step, filled in as you execute code by hand. Build one when a loop or a chain of updates does not behave the way you expect.',
    explanation: 'Writing values down stops your memory from "correcting" them to what you expected.',
  }),
  quiz({
    slug: 'quiz-spread-depth', title: 'How deep is a spread?',
    prompt: '`const copy = { ...draft };` and `draft` is `{ title: "Hi", tags: ["news"] }`. What does `copy.tags.push("urgent")` do to `draft.tags`?',
    options: ['It adds `"urgent"` to `draft.tags` too, because both objects share the same array', 'Nothing; the spread made a deep copy', 'It throws, because the spread froze the array', 'It replaces `draft.tags` with a new array'],
    answer: 0,
    hints: ['A spread copies each property value. What is the value of `tags`?'],
    explanation: 'Spread copies the top level only. The `tags` property holds a reference, so both objects point at one array. Use `structuredClone` or copy the nested array explicitly when you need independence.',
    skills: ['immutability'],
  }),
  stepsEx({
    slug: 'worked-trace-references', title: 'Drawing reference arrows', skills: ['code-reading', 'immutability'],
    prompt: 'Trace this code and predict what it logs.\n\n' + fence(code`
      function addTag(post, tag) {
        post.tags.push(tag);
        return post;
      }
      const draft = { title: 'Hi', tags: ['news'] };
      const copy = { ...draft, title: 'Copy' };
      addTag(copy, 'urgent');
      console.log(draft.title, draft.tags);
    `),
    steps: [
      { text: 'Line 5 creates one object for `draft` and one array for its `tags`. Draw `draft` with an arrow to the object, and the object\'s `tags` with an arrow to the array `["news"]`.',
        question: 'After line 6, how many arrays exist?', options: ['One, shared by both objects', 'Two: the spread copies the array into each object', 'Zero'], answer: 0 },
      { text: 'The spread makes a new object and copies each property. `title` is overwritten with `"Copy"`, but `tags` copies the **reference**, so there is still exactly one array.',
        question: 'Inside `addTag`, what does `post.tags.push(tag)` modify?', options: ['The single shared array', 'A private copy of the array', 'Only `copy`, because `post` is `copy`'], answer: 0 },
      { text: '`post` refers to `copy`, and `copy.tags` refers to the shared array, so `push` changes the one array both objects see.',
        question: 'What does the last line log?', options: ['`Hi [ \'news\', \'urgent\' ]`', '`Hi [ \'news\' ]`', '`Copy [ \'news\', \'urgent\' ]`'], answer: 0 },
      { text: '`draft.title` is still `"Hi"` (the top level was copied), but `draft.tags` now has two entries. To keep the draft safe, copy the nested array: `{ ...draft, tags: [...draft.tags] }`.' },
    ],
    hints: ['Draw an arrow for every object and array. Copies make new boxes; references make new arrows.'],
    explanation: 'Drawing boxes and arrows makes shallow copies obvious. The top-level property changed independently, while the nested array stayed shared, which is the most common surprise when tracing object code.',
  }),
  outputEx({
    slug: 'trace-defaults-alias', title: 'Shared defaults', difficulty: 2, skills: ['code-reading', 'immutability'],
    prompt: 'This item factory looks harmless. Trace it and predict exactly what it prints.',
    code: code`
      const DEFAULTS = { qty: 0, tags: [] };

      function makeItem(sku, overrides) {
        return Object.assign({}, DEFAULTS, { sku }, overrides);
      }

      const a = makeItem('A1');
      const b = makeItem('B2', { qty: 3 });
      a.qty += 5;
      a.tags.push('sale');
      console.log(a.qty, b.qty, DEFAULTS.qty);
      console.log(b.tags.length, DEFAULTS.tags.length);

      const c = makeItem('C3', { tags: ['new'] });
      c.tags.push('hot');
      console.log(c.tags.join('+'), DEFAULTS.tags.join('+'));
    `,
    hints: ['Numbers are copied by value; arrays are copied by reference.', '`c` gets its own `tags` array from `overrides`.'],
    explanation: '`qty` is a number, so each item gets its own copy and only `a` changes. `tags` is an array, so `a`, `b`, and `DEFAULTS` all share one array and see the `"sale"` push. `c` overrides `tags` with its own array, so its push does not touch the shared one.',
  }),
  outputEx({
    slug: 'trace-early-returns', title: 'Shipping rules', difficulty: 2, skills: ['code-reading'],
    prompt: 'Each early `return` ends the whole function. Predict exactly what this prints.',
    code: code`
      function shippingFor(order) {
        if (order.items.length === 0) return 0;
        if (order.country !== 'US') return 2500;
        let weight = 0;
        for (const item of order.items) {
          if (item.digital) continue;
          weight += item.grams * item.qty;
          if (weight > 5000) return 1500;
        }
        return weight === 0 ? 0 : 700;
      }

      const orders = [
        { country: 'US', items: [{ grams: 2000, qty: 2 }, { grams: 2000, qty: 1 }] },
        { country: 'CA', items: [] },
        { country: 'US', items: [{ digital: true, grams: 0, qty: 1 }] },
        { country: 'FR', items: [{ grams: 10, qty: 1 }] },
        { country: 'US', items: [{ grams: 1000, qty: 3 }] },
      ];
      console.log(orders.map(shippingFor).join(' '));
    `,
    hints: ['The empty-items check runs before the country check.', 'Heavy orders return from inside the loop as soon as the running weight passes 5000.'],
    explanation: 'Order 1 reaches 6000 grams on its second item and returns 1500 from inside the loop. Order 2 has no items, so it returns 0 before the country check. Order 3 has only a digital item, so the weight stays 0. Order 4 is international (2500), and order 5 weighs 3000 (700).',
  }),
  spotEx({
    slug: 'spot-grid-alias', title: 'Every row gets the mark',
    prompt: '`place(makeGrid(3, 3), 0, 1, "X")` should mark one cell, but `render` shows an `X` in column 1 of **every** row. Click the line that causes it.',
    code: code`
      function makeGrid(rows, cols) {
        return new Array(rows).fill(new Array(cols).fill('.'));
      }
      function place(grid, r, c, mark) {
        grid[r][c] = mark;
        return grid;
      }
      function render(grid) {
        return grid.map((row) => row.join('')).join('\\n');
      }`,
    bugLines: [2],
    hints: ['How many times is `new Array(cols)` evaluated?'],
    explanation: 'The symptom appears after `place`, but the cause is line 2. `fill` puts the **same** row array into every slot, because its argument is evaluated once. Build each row separately with `Array.from({ length: rows }, () => new Array(cols).fill("."))`.',
    skills: ['debugging', 'immutability'],
  }),
  parsonsEx({
    slug: 'parsons-running-max', title: 'Running maximum',
    prompt: 'Arrange the lines into `runningMax(nums)`, which returns the largest value seen so far at each position: `[3, 1, 4, 1, 5]` → `[3, 3, 4, 4, 5]`. It must work for all-negative input too.',
    lines: [
      'function runningMax(nums) {',
      '  const out = [];',
      '  let best = -Infinity;',
      '  for (const n of nums) {',
      '    if (n > best) best = n;',
      '    out.push(best);',
      '  }',
      '  return out;',
      '}',
    ],
    distractors: ['  let best = 0;'],
    hints: ['Trace `[-5, -2]` with each possible starting value of `best`.'],
    explanation: 'Starting at `-Infinity` means the first element always becomes the best. The distractor starts at 0, so a trace of `[-5, -2]` would produce `[0, 0]`. The push happens after the update so each position includes its own value.',
  }),
  fnEx({
    slug: 'loop-iterations', title: 'Count loop iterations',
    prompt: 'Off-by-one bugs hide in loop headers. Export `loopIterations(start, end, step, inclusive)`: how many times does the body of `for (let i = start; i < end; i += step)` run (or `i <= end` when `inclusive` is true)? `step` is a positive integer. Compute it with arithmetic or a loop, but return the exact count.',
    fn: 'loopIterations',
    cases: casesFrom(loopIterationsRef, [
      [0, 10, 1, false], [0, 10, 1, true], [1, 10, 3, false], [1, 10, 3, true], [5, 5, 1, false], [5, 5, 1, true], [10, 0, 2, false], [0, 9, 2, true],
    ]),
    starter: S('loopIterations(start, end, step, inclusive)'),
    solution: code`
      export function loopIterations(start, end, step, inclusive) {
        const span = inclusive ? end - start + 1 : end - start;
        if (span <= 0) return 0;
        return Math.ceil(span / step);
      }
    `,
    hints: ['With `<`, the values are start, start + step, ... while still below end.', 'An inclusive loop behaves like an exclusive one ending at `end + 1` (for integers).'],
    explanation: 'An exclusive loop covers `end - start` integers, and stepping by `step` visits `ceil(span / step)` of them. Making the header inclusive adds one to the span. When `start` is already past the end, the body never runs.',
    skills: ['code-reading'],
  }),
  fnEx({
    slug: 'pairs-fast', title: 'Replace the nested loop',
    prompt: 'Trace this function for n = 0 through 5 and find the pattern.\n\n' + fence(PAIRS_LEGACY) + '\n\nExport `pairsFast(n)` that returns the same value **without loops**. The tests include n = 1,000,000, where the nested loop would take far too long.',
    fn: 'pairsFast',
    cases: [0, 1, 2, 5, 10].map((n) => ({ args: [n], expect: pairsLegacy(n) })).concat([{ args: [1000000], expect: (1000000 * 999999) / 2 }]),
    starter: S('pairsFast(n)'),
    solution: code`
      export function pairsFast(n) {
        if (n < 2) return 0;
        return (n * (n - 1)) / 2;
      }
    `,
    hints: ['For each `i`, the inner loop runs `n - 1 - i` times.', 'The sum (n-1) + (n-2) + ... + 0 has a closed form.'],
    explanation: 'Tracing small values gives 0, 0, 1, 3, 6, 10: the triangular numbers. The inner loop runs n-1, n-2, ..., 0 times, which sums to n(n-1)/2. Tracing a few small inputs is often the fastest way to see what a loop computes.',
  }),
  codeEx({
    slug: 'fix-grid', title: 'Fix the shared rows',
    prompt: 'This module has the bug from the spot-the-bug exercise: marking one cell marks the whole column. Fix `makeGrid` so every row is its own array. Keep all three exports working.',
    starter: GRID_STARTER,
    solution: code`
      export function makeGrid(rows, cols) {
        return Array.from({ length: rows }, () => new Array(cols).fill('.'));
      }

      export function place(grid, r, c, mark) {
        grid[r][c] = mark;
        return grid;
      }

      export function render(grid) {
        return grid.map((row) => row.join('')).join('\\n');
      }
    `,
    tests: [
      t('one mark changes one cell', `${has('makeGrid')}${has('place')}${has('render')}
        const g = mod.place(mod.makeGrid(3, 3), 0, 1, 'X');
        assert.equal(mod.render(g), '.X.\\n...\\n...');`),
      t('rows are distinct arrays', `${has('makeGrid')}
        const g = mod.makeGrid(2, 4);
        assert.notEqual(g[0], g[1]);
        assert.deepStrictEqual(g, [['.', '.', '.', '.'], ['.', '.', '.', '.']]);`),
      t('several marks', `${has('makeGrid')}
        let g = mod.makeGrid(2, 2);
        g = mod.place(mod.place(g, 0, 0, 'A'), 1, 1, 'B');
        assert.equal(mod.render(g), 'A.\\n.B');`),
    ],
    hints: ['`fill(value)` reuses one value for every slot.', '`Array.from({ length: n }, () => ...)` calls the function once per slot.'],
    explanation: 'The callback form of `Array.from` builds a fresh row for each index, so rows no longer alias each other. Inner `fill(".")` is fine because strings are immutable values, not shared containers.',
    skills: ['immutability'],
  }),
  codeEx({
    slug: 'fix-pagination', title: 'Fix the page math',
    prompt: 'A support ticket says: "with 25 items and 10 per page, the label says `Page 1 of 2 (10 items)` and page 1 shows items 11-20." Pages are numbered from 1, as the comment says. Trace `pageLabel(items, 1, 10)` and `pageLabel(items, 3, 10)`, then fix the module so pages are 1-based and the page count includes a final partial page.',
    starter: PAGINATE_STARTER,
    solution: code`
      // Pages are numbered from 1.
      export function totalPages(count, size) {
        return Math.ceil(count / size);
      }

      export function pageItems(items, page, size) {
        const start = (page - 1) * size;
        return items.slice(start, start + size);
      }

      export function pageLabel(items, page, size) {
        const shown = pageItems(items, page, size);
        return 'Page ' + page + ' of ' + totalPages(items.length, size) + ' (' + shown.length + ' items)';
      }
    `,
    tests: [
      t('page 1 starts at the first item', `${has('pageItems')}
        const items = Array.from({ length: 25 }, (_, i) => i + 1);
        assert.deepStrictEqual(mod.pageItems(items, 1, 10), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        assert.deepStrictEqual(mod.pageItems(items, 3, 10), [21, 22, 23, 24, 25]);`),
      t('the page count includes a partial page', `${has('totalPages')}
        assert.equal(mod.totalPages(25, 10), 3);
        assert.equal(mod.totalPages(20, 10), 2);
        assert.equal(mod.totalPages(0, 10), 0);`),
      t('labels', `${has('pageLabel')}
        const items = Array.from({ length: 25 }, (_, i) => i + 1);
        assert.equal(mod.pageLabel(items, 1, 10), 'Page 1 of 3 (10 items)');
        assert.equal(mod.pageLabel(items, 3, 10), 'Page 3 of 3 (5 items)');`),
    ],
    hints: ['For page 1 the start index must be 0.', '25 / 10 is 2.5. Which rounding keeps the last 5 items on their own page?'],
    explanation: 'Two bugs hid behind one symptom: `page * size` skipped the first page, and `Math.floor` dropped the partial last page. Tracing a concrete page number through `pageLabel` exposed both. The comment stated the contract; the code did not follow it.',
    skills: ['pagination'],
  }),
  codeEx({
    slug: 'with-trace', title: 'A tracing wrapper',
    prompt: 'Sometimes tracing by hand is too slow, so you instrument the code. Export `withTrace(fn, name, log)`: return a function that calls `fn` with the same arguments and returns its result, and pushes one line onto the `log` array per call:\n\n- success: `name(args) -> result`, where `args` is each argument passed through `JSON.stringify` and joined with `", "`, and `result` is `JSON.stringify(result)`\n- failure: `name(args) threw <error message>`, then rethrow the same error',
    starter: S('withTrace(fn, name, log)'),
    solution: code`
      export function withTrace(fn, name, log) {
        return function (...args) {
          const shown = name + '(' + args.map((a) => JSON.stringify(a)).join(', ') + ')';
          try {
            const result = fn.apply(this, args);
            log.push(shown + ' -> ' + JSON.stringify(result));
            return result;
          } catch (err) {
            log.push(shown + ' threw ' + err.message);
            throw err;
          }
        };
      }
    `,
    tests: [
      t('logs calls and results', `${has('withTrace')}
        const log = [];
        const add = mod.withTrace((a, b) => a + b, 'add', log);
        assert.equal(add(2, 3), 5);
        const tag = mod.withTrace((s) => ({ tag: s }), 'tag', log);
        assert.deepStrictEqual(tag('x'), { tag: 'x' });
        assert.deepStrictEqual(log, ['add(2, 3) -> 5', 'tag("x") -> {"tag":"x"}']);`),
      t('logs and rethrows errors', `${has('withTrace')}
        const log = [];
        const boom = new Error('bad id');
        const load = mod.withTrace((id) => { throw boom; }, 'load', log);
        assert.throws(() => load(7), (e) => e === boom);
        assert.deepStrictEqual(log, ['load(7) threw bad id']);`),
      t('works with no arguments', `${has('withTrace')}
        const log = [];
        const f = mod.withTrace(() => [1, 2], 'list', log);
        f();
        assert.deepStrictEqual(log, ['list() -> [1,2]']);`),
    ],
    hints: ['Return a new function that uses rest parameters: `(...args) => ...`.', 'Wrap the call in try/catch, log in both branches, and rethrow in the catch.'],
    explanation: 'A wrapper records exactly what flowed in and out of a function without editing the function. Rethrowing the original error keeps behavior identical, which matters when you instrument code you are still trying to understand.',
    skills: ['higher-order-functions'],
  }),
  fnEx({
    slug: 'run-registers', title: 'Run a tiny machine',
    reviewOf: ref(M, 'tracing-state', 'trace-table'),
    prompt: 'Tracing is executing. Export `runRegisters(program)` for a tiny machine. `program` is an array of instruction strings; registers start missing and read as 0. A value is an integer literal or a register name.\n\n- `set r v`: r = v\n- `add r v`: r = r + v\n- `sub r v`: r = r - v\n- `jnz r k`: if register r is not 0, jump `k` instructions (k may be negative); otherwise go to the next instruction\n\nStart at index 0 and stop when the index leaves the program (or after 10,000 steps). Return the registers object.',
    fn: 'runRegisters',
    cases: casesFrom(runRegistersRef, [
      [['set a 5', 'set b 2', 'add a b']],
      [['set n 4', 'set total 0', 'add total n', 'sub n 1', 'jnz n -2']],
      [['set x 3', 'jnz 0 5', 'add x x', 'jnz 1 2', 'set x 99']],
      [['set a 1', 'set b 1', 'set i 5', 'set t a', 'add t b', 'set a b', 'set b t', 'sub i 1', 'jnz i -5']],
    ]),
    starter: S('runRegisters(program)'),
    solution: code`
      export function runRegisters(program) {
        const regs = {};
        const value = (v) => (/^-?\\d+$/.test(v) ? Number(v) : regs[v] ?? 0);
        let pc = 0;
        let steps = 0;
        while (pc >= 0 && pc < program.length && steps < 10000) {
          const [op, r, v] = program[pc].split(' ');
          steps++;
          if (op === 'jnz') { pc += value(r) !== 0 ? Number(v) : 1; continue; }
          if (op === 'set') regs[r] = value(v);
          else if (op === 'add') regs[r] = (regs[r] ?? 0) + value(v);
          else if (op === 'sub') regs[r] = (regs[r] ?? 0) - value(v);
          pc++;
        }
        return regs;
      }
    `,
    hints: ['Split each instruction on spaces into op, register, value.', 'Only `jnz` changes the program counter by something other than 1.'],
    explanation: 'An interpreter is a trace table that fills itself in. The `jnz n -2` loop in the second program adds 4 + 3 + 2 + 1, and the last program computes Fibonacci numbers. Notice that `jnz` can test a literal, so `jnz 1 2` is an unconditional jump.',
  }),
  fnEx({
    slug: 'trace-table', title: 'Challenge: generate a trace table', difficulty: 3,
    prompt: 'Use the machine from "Run a tiny machine" (`set`, `add`, `sub`, `jnz`, with the same rules). Export `traceTable(program, maxSteps = 50)` that returns one row per executed instruction, in execution order:\n\n`"<index>: <instruction> | <registers>"`\n\nwhere `<registers>` lists every register that exists **after** the instruction ran, sorted by name, as `name=value` separated by single spaces (empty when none exist yet, so the row ends with `"| "`). Stop when the index leaves the program or after `maxSteps` rows.',
    fn: 'traceTable',
    cases: casesFrom(traceTableRef, [
      [['set b 2', 'set a 5', 'add a b']],
      [['set n 3', 'add sum n', 'sub n 1', 'jnz n -2']],
      [['jnz 0 3', 'set x 1', 'jnz x -2'], 4],
      [['add a 1', 'jnz 1 -1'], 5],
      [[]],
    ]),
    starter: S('traceTable(program, maxSteps = 50)'),
    solution: code`
      export function traceTable(program, maxSteps = 50) {
        const regs = {};
        const value = (v) => (/^-?\\d+$/.test(v) ? Number(v) : regs[v] ?? 0);
        const rows = [];
        let pc = 0;
        while (pc >= 0 && pc < program.length && rows.length < maxSteps) {
          const at = pc;
          const [op, r, v] = program[pc].split(' ');
          if (op === 'jnz') pc += value(r) !== 0 ? Number(v) : 1;
          else {
            if (op === 'set') regs[r] = value(v);
            else if (op === 'add') regs[r] = (regs[r] ?? 0) + value(v);
            else if (op === 'sub') regs[r] = (regs[r] ?? 0) - value(v);
            pc++;
          }
          const state = Object.keys(regs).sort().map((k) => k + '=' + regs[k]).join(' ');
          rows.push(at + ': ' + program[at] + ' | ' + state);
        }
        return rows;
      }
    `,
    hints: ['Remember the index **before** executing, because `jnz` changes it.', '`jnz` creates no register, even when it reads one.', 'The infinite loop case is stopped by `maxSteps`.'],
    explanation: 'The row records the instruction that ran and the state it left behind, exactly like a hand-written trace table. Saving the index before executing matters because jumps move it. The step cap keeps an infinite loop from hanging the tracer, which is how real debuggers protect themselves too.',
    skills: ['code-reading'],
  }),
]);

// ---------- Lesson 2: closures, callbacks, async order ----------

const BUTTONS_STARTER = code`
  // Each handler should report its own label and position.
  export function makeButtons(labels) {
    var handlers = [];
    for (var i = 0; i < labels.length; i++) {
      handlers.push(function () {
        return labels[i] + ' (#' + (i + 1) + ')';
      });
    }
    return handlers;
  }
`;

const SIZE_STARTER = code`
  // stat(path) returns a Promise of { size }.
  export async function totalSize(paths, stat) {
    let total = 0;
    paths.forEach(async (p) => {
      const info = await stat(p);
      total += info.size;
    });
    return total;
  }
`;

const CHECKOUT_CB = code`
  function checkoutCb(cartId, deps, done) {
    deps.loadCart(cartId, function (err, cart) {
      if (err) return done(err);
      if (cart.items.length === 0) return done(new Error('empty cart'));
      deps.charge(cart.total, function (err, receipt) {
        if (err) return done(err);
        deps.sendEmail(cart.email, receipt.id, function (err) {
          // a failed email must not fail the checkout
          done(null, { ok: true, receiptId: receipt.id, emailed: !err });
        });
      });
    });
  }
`;

const tracingAsync = lesson('tracing-async', 'Tracing Closures, Callbacks and Async Order', `
## Code that runs later

Synchronous code runs top to bottom. Callbacks, promises, and timers break that rule: you read a function on line 10, but it runs after line 40. To trace such code you need two extra tools.

**Closures.** A function remembers the *variables* of the scope where it was created, not their values at that moment. If the variable changes later, the function sees the new value. A \`let\` declared in a \`for\` header gets a fresh binding per iteration; a \`var\` is one variable shared by every iteration.

**The event loop.** Node runs the current synchronous code to completion. Then it drains the **microtask queue** (promise callbacks and the code after each \`await\`). Only then does it run the next **task**, such as a \`setTimeout\` callback.

### Worked example

~~~js
console.log('A');
setTimeout(() => console.log('B'), 0);
Promise.resolve().then(() => console.log('C'));
(async () => { console.log('D'); await null; console.log('E'); })();
console.log('F');
~~~

Line 1 prints \`A\`. Line 2 schedules a timer task (B waits). Line 3 queues a microtask (C waits). Line 4 runs the async function body synchronously up to the \`await\`, printing \`D\`, then queues the rest (E) as a microtask. Line 5 prints \`F\`. The sync part is done, so microtasks run in queue order: \`C\`, then \`E\`. Finally the timer: \`B\`. Output: A D F C E B.

### Common mistakes

- Thinking \`setTimeout(fn, 0)\` runs "now". It runs after all pending microtasks.
- Forgetting that an \`async\` function runs synchronously until its first \`await\`.
- Using \`forEach\` with an \`async\` callback and expecting the outer function to wait. \`forEach\` ignores the returned promises.
- Expecting a closure created in a \`var\` loop to remember the loop index of its own iteration.
`, [
  quiz({
    slug: 'quiz-microtask-first', title: 'Which runs first?', skills: ['async-control-flow'],
    prompt: 'In what order do the letters print?\n\n' + fence(code`
      setTimeout(() => console.log('t'), 0);
      Promise.resolve().then(() => console.log('p'));
      console.log('s');
    `),
    options: ['s p t', 't p s', 's t p', 'p s t'],
    answer: 0,
    hints: ['Synchronous code first, then microtasks, then timers.'],
    explanation: 'The synchronous `console.log("s")` runs first. Then Node drains microtasks (the `.then` callback prints `p`), and only after that runs the timer task (`t`).',
  }),
  outputEx({
    slug: 'trace-closure-loop', title: 'Closures remember variables', difficulty: 2, skills: ['closures', 'code-reading'],
    prompt: 'Predict exactly what this prints.',
    code: code`
      const handlers = [];
      for (var i = 0; i < 3; i++) handlers.push(() => i);

      const fixed = [];
      for (let j = 0; j < 3; j++) fixed.push(() => j);

      function makeCounter(start) {
        let n = start;
        return { inc: () => ++n, get: () => n };
      }
      const a = makeCounter(10);
      const b = makeCounter(10);
      a.inc();
      a.inc();
      b.inc();

      console.log(handlers.map((h) => h()).join(','));
      console.log(fixed.map((h) => h()).join(','));
      console.log(a.get(), b.get());
    `,
    hints: ['There is only one `var i`. What is its value when the handlers finally run?', 'Each call to `makeCounter` creates a new `n`.'],
    explanation: 'All three `var` handlers share one `i`, which is 3 after the loop ends. The `let` loop creates a fresh `j` per iteration, so each closure keeps its own value. Each `makeCounter` call has a separate `n`, so `a` reaches 12 and `b` reaches 11.',
  }),
  outputEx({
    slug: 'trace-event-order', title: 'Await, then, and timers', difficulty: 2, skills: ['async-control-flow', 'code-reading'],
    prompt: 'The log is printed once everything has run. Predict exactly what it prints.',
    code: code`
      const log = [];
      function step(name) { log.push(name); }

      async function save(id) {
        step('save:start ' + id);
        await null;
        step('save:after-await ' + id);
        return id;
      }

      setTimeout(() => step('timer'), 0);
      save(1).then((id) => step('saved ' + id));
      Promise.resolve().then(() => step('micro'));
      step('sync end');

      setTimeout(() => console.log(log.join('\\n')), 20);
    `,
    hints: ['`save` runs synchronously until its `await`.', 'The `.then` on `save(1)` can only be queued after `save` returns, which happens in a microtask.'],
    explanation: '`save:start 1` and `sync end` are synchronous. The `await` queues the rest of `save` first, then `micro` is queued. When `save` finishes, its promise resolves and only then is the `saved 1` callback queued, so it comes after `micro`. The timer runs last, after all microtasks.',
  }),
  stepsEx({
    slug: 'worked-foreach-async', title: 'Why the total is zero', skills: ['async-control-flow', 'code-reading'],
    prompt: '`totalSize(["a.txt", "b.txt"], stat)` resolves to `0`, even though `stat` reports sizes of 100 and 250. Trace it.\n\n' + fence(code`
      async function totalSize(paths, stat) {
        let total = 0;
        paths.forEach(async (p) => {
          const info = await stat(p);
          total += info.size;
        });
        return total;
      }
    `),
    steps: [
      { text: '`forEach` calls the async callback for `a.txt`. The callback runs synchronously until `await stat(p)`, then pauses and returns a promise.',
        question: 'What does `forEach` do with that returned promise?', options: ['Ignores it and moves to the next element', 'Waits for it before moving to the next element', 'Collects it into an array'], answer: 0 },
      { text: '`forEach` ignores return values, so it starts `b.txt` right away, which also pauses at its `await`. `forEach` returns, and both callbacks are still waiting.',
        question: 'What is `total` when `return total` runs?', options: ['0', '100', '350'], answer: 0 },
      { text: 'No `+=` has run yet, so `totalSize` resolves to 0. The additions happen later, after the caller already has its answer.',
        question: 'Which rewrite makes the function wait for every size?', options: ['`const infos = await Promise.all(paths.map((p) => stat(p)));` then sum `infos`', 'Add `await` before `paths.forEach(...)`', 'Make the callback a normal function'], answer: 0 },
      { text: '`Promise.all` turns the array of promises into one promise you can await, so the sum happens after all sizes arrive:\n\n```js\nasync function totalSize(paths, stat) {\n  const infos = await Promise.all(paths.map((p) => stat(p)));\n  return infos.reduce((sum, info) => sum + info.size, 0);\n}\n```\n\n`await paths.forEach(...)` would not help, because `forEach` returns `undefined`.' },
    ],
    hints: ['What does `forEach` return?'],
    explanation: 'Tracing the async callback shows that `forEach` never waits, so the function returns before any addition. `Promise.all` over `map` gives you a promise for all results, which is what the outer `await` needs.',
  }),
  spotEx({
    slug: 'spot-foreach-async', title: 'Totals are always zero',
    prompt: '`await totalSize(["a", "b"], stat)` returns `0` even though `stat` resolves `{ size: 100 }` and `{ size: 250 }`. Click the line that causes it.',
    code: code`
      async function totalSize(paths, stat) {
        let total = 0;
        paths.forEach(async (p) => {
          const info = await stat(p);
          total += info.size;
        });
        return total;
      }`,
    bugLines: [3],
    hints: ['Which line starts work that nobody waits for?'],
    explanation: 'Line 3 hands async callbacks to `forEach`, which ignores their promises. The function reaches `return total` before any `+=` runs. Use `await Promise.all(paths.map(...))` or a `for...of` loop with `await`.',
    skills: ['debugging', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-sequential-await', title: 'Load one at a time',
    prompt: 'Arrange the lines into `loadAll(ids, fetchOne)`, which fetches items **one after another** (never two at once) and resolves to the results in order.',
    lines: [
      'async function loadAll(ids, fetchOne) {',
      '  const results = [];',
      '  for (const id of ids) {',
      '    const item = await fetchOne(id);',
      '    results.push(item);',
      '  }',
      '  return results;',
      '}',
    ],
    distractors: ['  ids.forEach(async (id) => {'],
    hints: ['Which loop actually pauses at each `await`?'],
    explanation: 'A `for...of` loop inside an async function pauses at each `await`, so requests run one at a time and results stay in order. The `forEach` distractor would start every fetch at once and return before any finished.',
    skills: ['async-control-flow'],
  }),
  matchEx({
    slug: 'match-when-it-runs', title: 'When does it run?',
    prompt: 'Match each piece of code with when it runs, relative to the code currently executing.',
    pairs: [
      ['A `console.log` in the current function body', 'Right now, as part of the current task'],
      ['A `.then(cb)` callback on a resolved promise', 'As a microtask once the current sync code ends'],
      ['The line after `await somePromise`', 'In a microtask after that promise settles'],
      ['`setTimeout(fn, 0)`', 'In a later task, after the microtask queue drains'],
      ['`setTimeout(fn, 50)`', 'In a task at least 50 ms later'],
    ],
    hints: ['Order: current code, microtasks, then timers.'],
    explanation: 'Knowing which queue a callback lands in lets you trace async code by hand. Microtasks always drain before the next timer, so even a 0 ms timer waits behind every promise callback.',
    skills: ['async-control-flow'],
  }),
  codeEx({
    slug: 'fix-buttons', title: 'Fix the shared loop variable',
    prompt: 'Every handler returned by this module reports `undefined (#4)` for three labels. Trace one handler to see why, then fix it so handler `k` returns `"<label> (#k+1)"`, for example `"Save (#1)"`.',
    starter: BUTTONS_STARTER,
    solution: code`
      // Each handler should report its own label and position.
      export function makeButtons(labels) {
        const handlers = [];
        for (let i = 0; i < labels.length; i++) {
          handlers.push(function () {
            return labels[i] + ' (#' + (i + 1) + ')';
          });
        }
        return handlers;
      }
    `,
    tests: [
      t('each handler keeps its own index', `${has('makeButtons')}
        const hs = mod.makeButtons(['Save', 'Undo', 'Share']);
        assert.deepStrictEqual(hs.map((h) => h()), ['Save (#1)', 'Undo (#2)', 'Share (#3)']);`),
      t('handlers called in any order', `${has('makeButtons')}
        const hs = mod.makeButtons(['a', 'b']);
        assert.equal(hs[1](), 'b (#2)');
        assert.equal(hs[0](), 'a (#1)');`),
      t('empty list', `${has('makeButtons')}
        assert.deepStrictEqual(mod.makeButtons([]), []);`),
    ],
    hints: ['When the handlers run, the loop has finished. What is `i` then?', 'A `let` in the loop header creates a new binding for each iteration.'],
    explanation: 'With `var`, all handlers close over one `i`, which equals `labels.length` after the loop, so `labels[i]` is `undefined`. Switching to `let` gives each iteration its own `i`. Mapping over the labels with `labels.map((label, i) => () => ...)` works too.',
    skills: ['closures'],
  }),
  codeEx({
    slug: 'fix-total-size', title: 'Wait for every size',
    prompt: 'Fix `totalSize(paths, stat)` so it resolves to the sum of all sizes. `stat(path)` returns a Promise of `{ size }`. Start all `stat` calls at once (in parallel), and let a rejection from any `stat` reject `totalSize`.',
    starter: SIZE_STARTER,
    solution: code`
      // stat(path) returns a Promise of { size }.
      export async function totalSize(paths, stat) {
        const infos = await Promise.all(paths.map((p) => stat(p)));
        return infos.reduce((sum, info) => sum + info.size, 0);
      }
    `,
    tests: [
      t('sums all sizes', `${has('totalSize')}
        const sizes = { a: 100, b: 250, c: 5 };
        const stat = (p) => new Promise((r) => setTimeout(() => r({ size: sizes[p] }), 5));
        assert.equal(await mod.totalSize(['a', 'b', 'c'], stat), 355);
        assert.equal(await mod.totalSize([], stat), 0);`),
      t('runs stat calls in parallel', `${has('totalSize')}
        let active = 0; let peak = 0;
        const stat = async () => { active++; peak = Math.max(peak, active); await new Promise((r) => setTimeout(r, 5)); active--; return { size: 1 }; };
        assert.equal(await mod.totalSize(['a', 'b', 'c'], stat), 3);
        assert.equal(peak, 3, 'all stat calls should be in flight together');`),
      t('rejections propagate', `${has('totalSize')}
        const stat = async (p) => { if (p === 'bad') throw new Error('ENOENT'); return { size: 1 }; };
        await assert.rejects(mod.totalSize(['a', 'bad'], stat), /ENOENT/);`),
    ],
    hints: ['`paths.map((p) => stat(p))` gives an array of promises.', '`await Promise.all(...)` waits for all of them and rejects if any rejects.'],
    explanation: '`Promise.all` starts nothing by itself: the `map` already started every call, so they overlap. Awaiting the combined promise gives every result in order, and a single rejection rejects the whole call, which `forEach` could never do.',
    skills: ['async-control-flow'],
  }),
  fnEx({
    slug: 'event-order', title: 'Model the event loop',
    prompt: 'Export `eventOrder(tasks)`, a simplified event-loop model. Each task is `{ kind, label }` with `kind` one of `"sync"`, `"micro"`, or `"timer"` (timers also have `delay`). They are listed in the order the code schedules them. Return labels in execution order: every sync task in order, then every micro task in order, then timers by `delay` ascending, keeping script order for equal delays.',
    fn: 'eventOrder',
    cases: casesFrom(eventOrderRef, [
      [[{ kind: 'timer', label: 't', delay: 0 }, { kind: 'micro', label: 'p' }, { kind: 'sync', label: 's' }]],
      [[{ kind: 'timer', label: 'slow', delay: 50 }, { kind: 'timer', label: 'fast', delay: 10 }, { kind: 'timer', label: 'fast2', delay: 10 }, { kind: 'sync', label: 'a' }]],
      [[{ kind: 'micro', label: 'm1' }, { kind: 'sync', label: 's1' }, { kind: 'micro', label: 'm2' }, { kind: 'sync', label: 's2' }]],
      [[]],
    ]),
    starter: S('eventOrder(tasks)'),
    solution: code`
      export function eventOrder(tasks) {
        const labels = (kind) => tasks.filter((x) => x.kind === kind);
        const timers = labels('timer')
          .map((x, i) => ({ ...x, i }))
          .sort((a, b) => a.delay - b.delay || a.i - b.i);
        return [...labels('sync'), ...labels('micro'), ...timers].map((x) => x.label);
      }
    `,
    hints: ['Split the tasks into three groups and concatenate them.', 'Array sort is stable in modern JavaScript, but adding the original index as a tie-breaker makes the intent explicit.'],
    explanation: 'This captures the core rule: current code, then microtasks, then timers in due order. Real programs add nesting (a microtask can queue another), which the challenge models, but this first approximation already predicts most "what prints first" questions.',
  }),
  fnEx({
    slug: 'debounce-fires', title: 'When does a debounced call fire?',
    prompt: 'A trailing debounce with `wait` ms fires once the calls have stopped for `wait` ms. Export `debounceFires(calls, wait)`: `calls` is a sorted array of call times in ms. Return the times when the debounced function actually runs. A call fires at `time + wait` only if the next call comes at least `wait` ms later (or there is no next call).',
    fn: 'debounceFires',
    cases: casesFrom(debounceRef, [
      [[0, 100, 200, 1000], 300],
      [[0, 300, 600], 300],
      [[0, 10, 20, 30], 50],
      [[], 100],
      [[5], 100],
    ]),
    starter: S('debounceFires(calls, wait)'),
    solution: code`
      export function debounceFires(calls, wait) {
        const fires = [];
        for (let i = 0; i < calls.length; i++) {
          const next = calls[i + 1];
          if (next === undefined || next - calls[i] >= wait) fires.push(calls[i] + wait);
        }
        return fires;
      }
    `,
    hints: ['Each new call cancels the pending timer and starts a new one.', 'Only the last call of each burst survives long enough to fire.'],
    explanation: 'Tracing timers on a timeline is the only reliable way to read debounce code. Each call resets the timer, so only a call followed by a quiet gap of at least `wait` fires. A gap of exactly `wait` lets the timer fire before the next call arrives.',
  }),
  fnEx({
    slug: 'throttle-fires', title: 'When does a throttled call fire?',
    prompt: 'A leading-edge throttle runs the function on a call only if at least `interval` ms have passed since the last time it ran; other calls are dropped. Export `throttleFires(calls, interval)` returning the call times that actually run. `calls` is sorted.',
    fn: 'throttleFires',
    cases: casesFrom(throttleRef, [
      [[0, 100, 200, 1000], 300],
      [[0, 300, 600], 300],
      [[0, 10, 20, 30, 60], 25],
      [[], 100],
    ]),
    starter: S('throttleFires(calls, interval)'),
    solution: code`
      export function throttleFires(calls, interval) {
        const fires = [];
        let last = -Infinity;
        for (const time of calls) {
          if (time - last >= interval) {
            fires.push(time);
            last = time;
          }
        }
        return fires;
      }
    `,
    hints: ['Track when the function last **ran**, not when it was last called.', "Start with `last = -Infinity` so the first call always fires. A call fires when `time - last >= interval`; only then update `last`."],
    explanation: 'Throttle measures from the last run, so a steady stream of calls still produces regular runs. Starting `last` at `-Infinity` makes the first call always run. Compare this with debounce, where a steady stream produces no runs at all until it stops.',
  }),
  codeEx({
    slug: 'callbacks-to-async', title: 'Rewrite a callback pyramid',
    prompt: 'Read this callback-style checkout carefully, including what happens on each error.\n\n' + fence(CHECKOUT_CB) + '\n\nExport `async checkout(cartId, deps)` with the same behavior, where `deps.loadCart(id)`, `deps.charge(amount)` and `deps.sendEmail(email, receiptId)` now return promises. Resolve to `{ ok, receiptId, emailed }` and reject with the same errors.',
    starter: 'export async function checkout(cartId, deps) {\n  // your code here\n}\n',
    solution: code`
      export async function checkout(cartId, deps) {
        const cart = await deps.loadCart(cartId);
        if (cart.items.length === 0) throw new Error('empty cart');
        const receipt = await deps.charge(cart.total);
        let emailed = true;
        try {
          await deps.sendEmail(cart.email, receipt.id);
        } catch {
          emailed = false;
        }
        return { ok: true, receiptId: receipt.id, emailed };
      }
    `,
    tests: [
      t('happy path, in order', `${has('checkout')}
        const calls = [];
        const deps = {
          loadCart: async (id) => { calls.push('load ' + id); return { items: [1], total: 900, email: 'a@x.test' }; },
          charge: async (amt) => { calls.push('charge ' + amt); return { id: 'r_1' }; },
          sendEmail: async (to, id) => { calls.push('email ' + to + ' ' + id); },
        };
        assert.deepStrictEqual(await mod.checkout('c9', deps), { ok: true, receiptId: 'r_1', emailed: true });
        assert.deepStrictEqual(calls, ['load c9', 'charge 900', 'email a@x.test r_1']);`),
      t('an email failure does not fail checkout', `${has('checkout')}
        const deps = {
          loadCart: async () => ({ items: [1], total: 5, email: 'b@x.test' }),
          charge: async () => ({ id: 'r_2' }),
          sendEmail: async () => { throw new Error('smtp down'); },
        };
        assert.deepStrictEqual(await mod.checkout('c1', deps), { ok: true, receiptId: 'r_2', emailed: false });`),
      t('empty carts and charge errors stop the chain', `${has('checkout')}
        let charged = false;
        const empty = { loadCart: async () => ({ items: [], total: 0 }), charge: async () => { charged = true; }, sendEmail: async () => {} };
        await assert.rejects(mod.checkout('c2', empty), /empty cart/);
        assert.equal(charged, false);
        let emailed = false;
        const declined = { loadCart: async () => ({ items: [1], total: 5 }), charge: async () => { throw new Error('card declined'); }, sendEmail: async () => { emailed = true; } };
        await assert.rejects(mod.checkout('c3', declined), /card declined/);
        assert.equal(emailed, false);`),
      t('load errors propagate', `${has('checkout')}
        const deps = { loadCart: async () => { throw new Error('no such cart'); }, charge: async () => {}, sendEmail: async () => {} };
        await assert.rejects(mod.checkout('zz', deps), /no such cart/);`),
    ],
    hints: ['Each `if (err) return done(err)` becomes "let the awaited rejection propagate".', 'The email step is the one place where an error is swallowed. Wrap only that call in try/catch.'],
    explanation: 'Reading the pyramid level by level gives the contract: load, reject empty carts, charge, then email with failures tolerated. In async/await form, errors propagate on their own, so only the deliberate exception (the email) needs a try/catch. The structure becomes flat, but the behavior is unchanged.',
    skills: ['async-control-flow', 'error-handling'],
  }),
  fnEx({
    slug: 'run-event-loop', title: 'Challenge: an event loop with nesting', difficulty: 3,
    prompt: 'Export `runEventLoop(program)`. `program.main` and every other key hold a list of actions:\n\n- `["log", text]`: record `"<clock> <text>"`\n- `["micro", name]`: queue the actions of `program[name]` as a microtask\n- `["timer", name, delay]`: schedule `program[name]` to run at `clock + delay`\n\nRules: the clock starts at 0. Run `main`, then drain the microtask queue (FIFO; microtasks may queue more microtasks, which also run before any timer). Then repeatedly take the timer with the smallest due time (ties: the one scheduled first), set the clock to its due time, run it, and drain microtasks again. Return the log.',
    fn: 'runEventLoop',
    cases: casesFrom(runEventLoopRef, [
      [{ main: [['log', 'start'], ['timer', 't1', 0], ['micro', 'm1'], ['log', 'end']], m1: [['log', 'micro 1'], ['micro', 'm2']], m2: [['log', 'micro 2']], t1: [['log', 'timer 1']] }],
      [{ main: [['timer', 'slow', 50], ['timer', 'fast', 10]], fast: [['log', 'fast'], ['timer', 'again', 40], ['micro', 'after']], after: [['log', 'after fast']], again: [['log', 'again']], slow: [['log', 'slow']] }],
      [{ main: [['timer', 'a', 5], ['timer', 'b', 5]], a: [['log', 'a'], ['timer', 'c', 0]], b: [['log', 'b']], c: [['log', 'c']] }],
      [{ main: [] }],
    ]),
    starter: S('runEventLoop(program)'),
    solution: code`
      export function runEventLoop(program) {
        const log = [];
        const micro = [];
        const timers = [];
        let clock = 0;
        let seq = 0;
        const run = (actions) => {
          for (const [kind, name, delay] of actions) {
            if (kind === 'log') log.push(clock + ' ' + name);
            else if (kind === 'micro') micro.push(name);
            else if (kind === 'timer') timers.push({ name, due: clock + delay, seq: seq++ });
          }
        };
        const drain = () => {
          while (micro.length) run(program[micro.shift()]);
        };
        run(program.main);
        drain();
        while (timers.length) {
          timers.sort((a, b) => a.due - b.due || a.seq - b.seq);
          const next = timers.shift();
          clock = next.due;
          run(program[next.name]);
          drain();
        }
        return log;
      }
    `,
    hints: ['Keep three things: a microtask FIFO, a list of timers with due times, and the clock.', 'Give each timer a sequence number when it is scheduled, to break ties.', 'Drain microtasks completely after main and after every timer.'],
    explanation: 'Nested scheduling is where hand-tracing usually goes wrong: a microtask queued by a microtask still runs before any timer, and a timer scheduled at time 10 with delay 40 is due at 50, tying with an earlier 50 ms timer that wins because it was scheduled first. Building the model makes those rules explicit.',
    skills: ['async-control-flow'],
  }),
  fnEx({
    slug: 'event-order-mixed', title: 'Order a mixed script',
    reviewOf: ref(M, 'tracing-async', 'run-event-loop'),
    prompt: 'Export `scriptOrder(lines)`. Each line of a tiny script is one of `"log X"`, `"then X"` (a `.then` on a resolved promise that logs X), or `"timeout X ms"` (a `setTimeout` that logs X after `ms`). Return the logged X values in the order Node would print them: logs in order, then thens in order, then timeouts by delay (ties in script order).',
    fn: 'scriptOrder',
    cases: [
      { args: [['timeout a 0', 'then b', 'log c']], expect: ['c', 'b', 'a'] },
      { args: [['log start', 'timeout late 100', 'timeout soon 10', 'then p1', 'log end', 'then p2']], expect: ['start', 'end', 'p1', 'p2', 'soon', 'late'] },
      { args: [['timeout x 5', 'timeout y 5', 'timeout z 1']], expect: ['z', 'x', 'y'] },
      { args: [[]], expect: [] },
    ],
    starter: S('scriptOrder(lines)'),
    solution: code`
      export function scriptOrder(lines) {
        const logs = [];
        const thens = [];
        const timeouts = [];
        lines.forEach((line, i) => {
          const [kind, label, ms] = line.split(' ');
          if (kind === 'log') logs.push(label);
          else if (kind === 'then') thens.push(label);
          else timeouts.push({ label, ms: Number(ms), i });
        });
        timeouts.sort((a, b) => a.ms - b.ms || a.i - b.i);
        return [...logs, ...thens, ...timeouts.map((x) => x.label)];
      }
    `,
    hints: ['Parse each line into a kind, a label, and an optional delay.', 'Convert the delay to a number before sorting.'],
    explanation: 'Parsing the script into the three queues and concatenating them reproduces Node\'s order for flat scripts. Sorting delays as numbers matters: as strings, `"100"` would sort before `"5"`.',
    skills: ['async-control-flow'],
  }),
]);

export default module_(M, 'Tracing Execution', [tracingState, tracingAsync]);
