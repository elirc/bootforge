import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: stacks ----------

const stacksLesson = lesson(
  'stacks',
  'Stacks: last in, first out',
  `
## LIFO: the most recent thing matters most

A **stack** supports two O(1) operations: \`push\` (add on top) and \`pop\` (remove the top). The newest item always leaves first — Last In, First Out. In JavaScript a plain array IS a stack: \`push\` and \`pop\` both work on the end, where arrays are cheap.

Stacks shine whenever the most recently opened thing must close first. The classic is **balanced brackets**:

\`\`\`js
function isBalanced(str) {
  const pairs = { ')': '(', ']': '[', '}': '{' };
  const stack = [];
  for (const ch of str) {
    if (ch === '(' || ch === '[' || ch === '{') {
      stack.push(ch);                      // opener: remember it
    } else if (pairs[ch]) {                // closer: must match the top
      if (stack.pop() !== pairs[ch]) return false;
    }
  }
  return stack.length === 0;               // nothing left unclosed
}
\`\`\`

Line by line: every opener is pushed. When a closer arrives, the only opener it may close is the most recent unclosed one — exactly the stack's top, so \`pop()\` and compare. A mismatch (or popping \`undefined\` from an empty stack) means the string is broken. After the loop, leftover openers like \`'(('\` mean unclosed brackets, so the final emptiness check is part of the contract.

### Common mistakes

- Forgetting the final \`stack.length === 0\` check — \`'(('\` would wrongly pass.
- Using \`shift\`/\`unshift\` (the front of the array): correct order-wise for a queue, but O(n) per call, and the wrong END for a stack.
- Not handling pop-on-empty: \`[].pop()\` returns \`undefined\` silently, which can hide bugs unless you compare its result.
`,
  [
    quiz({
      slug: 'quiz-lifo-order',
      prompt: "You run stack.push('a'), push('b'), push('c'), then pop() twice. What is left on the stack?",
      options: ["['a']", "['c']", "['a', 'b']", "['b', 'c']"],
      answer: 0,
      skills: ['stacks'],
      hints: ['Pop removes the MOST RECENTLY pushed item each time.'],
      explanation:
        "LIFO means the pops come out in reverse push order: the first pop removes 'c', the second removes 'b', leaving only 'a' at the bottom. If you expected ['c'], you were thinking of a queue (FIFO), where removals happen at the oldest end instead.",
    }),
    outputEx({
      slug: 'output-stack-trace',
      code: code`
        const stack = [];
        for (const ch of ['a', 'b', 'c']) {
          stack.push(ch);
          console.log('push -> ' + stack.join(''));
        }
        while (stack.length > 0) {
          const top = stack.pop();
          console.log('pop ' + top + ' -> ' + (stack.join('') || '(empty)'));
        }
      `,
      skills: ['stacks'],
      hints: ['Three pushes print the growing stack; then pops remove c, b, a in that order.'],
      explanation:
        "Pushes grow the stack left to right: a, ab, abc. Pops then unwind it in reverse: c leaves (ab remains), b leaves (a remains), a leaves (empty). Reading push/pop traces like this is the fastest way to internalize that a stack REVERSES the order of what passes through it.",
    }),
    ...variants(
      [
        {
          slug: 'simulate-stack',
          fn: 'simulateStack',
          desc: 'takes an array of operations — `["push", value]` or `["pop"]` — applies them to an initially empty stack, and returns the final stack as an array (bottom first). A `"pop"` on an empty stack does nothing',
          cases: [
            { args: [[['push', 5], ['push', 2], ['pop'], ['push', 7]]], expect: [5, 7] },
            { args: [[['pop'], ['push', 1]]], expect: [1] },
            { args: [[]], expect: [] },
            { args: [[['push', 1], ['pop'], ['pop']]], expect: [] },
          ],
          sol: "export function simulateStack(ops) {\n  const stack = [];\n  for (const op of ops) {\n    if (op[0] === 'push') stack.push(op[1]);\n    else if (stack.length > 0) stack.pop();\n  }\n  return stack;\n}",
          nudge: "An array's push and pop already behave like a stack, with the end of the array as the top.",
          hint: 'Branch on op[0]; guard pop with a length check so empty pops are ignored.',
          why: 'The simulation makes the data structure contract executable: push appends, pop removes the newest, and the empty-pop guard encodes a policy decision (ignore) that real APIs must document. The final array reads bottom-to-top because push appends at the end — index 0 is the OLDEST surviving element.',
        },
        {
          slug: 'is-balanced',
          fn: 'isBalanced',
          desc: 'returns `true` when every bracket in the string — `()`, `[]`, `{}` — closes in the correct order, `false` otherwise. Non-bracket characters are allowed and ignored. Empty and bracket-free strings are balanced',
          cases: [
            { args: ['(a[b]{c})'], expect: true },
            { args: ['([)]'], expect: false },
            { args: ['(('], expect: false },
            { args: [''], expect: true },
            { args: [')('], expect: false },
          ],
          sol: "export function isBalanced(str) {\n  const pairs = { ')': '(', ']': '[', '}': '{' };\n  const stack = [];\n  for (const ch of str) {\n    if (ch === '(' || ch === '[' || ch === '{') {\n      stack.push(ch);\n    } else if (pairs[ch]) {\n      if (stack.pop() !== pairs[ch]) return false;\n    }\n  }\n  return stack.length === 0;\n}",
          nudge: "The most recent unclosed opener is the one the next closer must match. Which structure gives you the most recent item?",
          hint: 'Push openers; on a closer, pop and compare with the matching opener; finish by checking the stack is empty.',
          why: 'Nesting is inherently LIFO: the most recently opened bracket must close first, so the top of the stack is always the only legal match for an incoming closer. Popping from an empty stack returns undefined, which fails the comparison — handling the \')(\' case without extra code. The final emptiness check catches unclosed openers that a loop-only version would miss.',
        },
        {
          slug: 'remove-adjacent-dupes',
          fn: 'removeAdjacentDuplicates',
          desc: "repeatedly deletes PAIRS of equal adjacent characters until none remain and returns the result: `removeAdjacentDuplicates('abbaca')` → `'ca'` (remove 'bb' leaving 'aaca', then 'aa' leaving 'ca'). Use one stack pass, not repeated string surgery",
          cases: [
            { args: ['abbaca'], expect: 'ca' },
            { args: ['azxxzy'], expect: 'ay' },
            { args: ['abc'], expect: 'abc' },
            { args: [''], expect: '' },
            { args: ['aaaa'], expect: '' },
          ],
          sol: "export function removeAdjacentDuplicates(str) {\n  const stack = [];\n  for (const ch of str) {\n    if (stack.length > 0 && stack[stack.length - 1] === ch) stack.pop();\n    else stack.push(ch);\n  }\n  return stack.join('');\n}",
          nudge: "Removing one pair can make two new neighbours equal. A stack keeps the last surviving character ready to compare.",
          hint: 'If the incoming character equals the stack top, pop (they annihilate); otherwise push it.',
          why: "The stack holds the surviving prefix. When an incoming character equals the top, the pair annihilates — and crucially, the pop may EXPOSE a new match for the next character, which is how cascades like 'abba' fully collapse in a single pass. 'azxxzy': xx annihilates, exposing z to meet z — gone too, leaving 'ay'. One O(n) pass replaces repeated O(n) scan-and-splice rounds.",
        },
        {
          slug: 'typed-result',
          fn: 'typedResult',
          desc: "returns the final text after typing the string where `'#'` means backspace (delete the previous surviving character; backspacing empty text does nothing): `typedResult('ab#c')` → `'ac'`",
          cases: [
            { args: ['ab#c'], expect: 'ac' },
            { args: ['a##b'], expect: 'b' },
            { args: ['#a#'], expect: '' },
            { args: ['abc'], expect: 'abc' },
          ],
          sol: "export function typedResult(str) {\n  const stack = [];\n  for (const ch of str) {\n    if (ch === '#') {\n      if (stack.length > 0) stack.pop();\n    } else {\n      stack.push(ch);\n    }\n  }\n  return stack.join('');\n}",
          nudge: "A backspace removes the most recent surviving character, so keep the typed characters in a stack.",
          hint: "Push normal characters; '#' pops one (if any). Join the stack at the end.",
          why: 'Backspace deletes the most recent surviving character — a textbook LIFO sentence, so the stack is the natural model. The empty-guard on pop encodes "backspace at the start of the document does nothing." This exact technique answers the interview classic backspaceCompare(a, b): compute both typed results and compare.',
        },
        {
          slug: 'eval-rpn',
          fn: 'evalRPN',
          desc: "evaluates a Reverse Polish Notation expression given as an array of tokens (number strings and the operators `'+'`, `'-'`, `'*'`, `'/'`) and returns the numeric result: `evalRPN(['2','3','+','4','*'])` → `20`. Operands arrive before their operator; for `-` and `/` the FIRST-popped value is the right-hand side",
          cases: [
            { args: [['2', '3', '+', '4', '*']], expect: 20 },
            { args: [['8', '2', '/']], expect: 4 },
            { args: [['5', '1', '2', '+', '4', '*', '+', '3', '-']], expect: 14 },
            { args: [['7']], expect: 7 },
          ],
          sol: "export function evalRPN(tokens) {\n  const stack = [];\n  for (const t of tokens) {\n    if (t === '+' || t === '-' || t === '*' || t === '/') {\n      const b = stack.pop();\n      const a = stack.pop();\n      if (t === '+') stack.push(a + b);\n      else if (t === '-') stack.push(a - b);\n      else if (t === '*') stack.push(a * b);\n      else stack.push(a / b);\n    } else {\n      stack.push(Number(t));\n    }\n  }\n  return stack.pop();\n}",
          nudge: "Keep operands on a stack until an operator arrives. Order matters for - and /.",
          hint: 'Numbers get pushed; an operator pops TWO values (b first, then a), computes a op b, pushes the result.',
          why: "RPN needs no parentheses because the stack IS the precedence: by the time an operator arrives, its two operands are the top two values. The pop order is the classic trap — the first pop is the RIGHT operand, so '8 2 /' computes 8 / 2 = 4, not 2 / 8. The final answer is the lone value left on the stack. Compilers and calculators evaluate expression trees exactly this way.",
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          skills: ['stacks'],
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          reviewOf: p.reviewOf,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'min-stack',
      title: 'Challenge: a stack that knows its minimum',
      prompt: code`
        Export \`createMinStack()\` returning a stack object with O(1) operations:
        - \`push(v)\` — push a number
        - \`pop()\` — remove and return the top value, or \`null\` when empty
        - \`min()\` — return the smallest value currently ON the stack, or \`null\` when empty
        - \`size()\` — how many values are on the stack

        The trick: keep a SECOND stack that records, for every pushed value, the minimum
        as of that moment. \`min()\` must stay correct as values are popped — rescanning
        all values in \`min()\` is the O(n) approach you are asked to beat.
      `,
      difficulty: 3,
      skills: ['stacks'],
      starter: code`
        export function createMinStack() {
          // const values = [];
          // const mins = [];  // mins[i] = smallest value among values[0..i]
          return {
            push(v) {
              // your code here
            },
            pop() {
              // your code here
            },
            min() {
              // your code here
            },
            size() {
              // your code here
            },
          };
        }
      `,
      solution: code`
        export function createMinStack() {
          const values = [];
          const mins = [];
          return {
            push(v) {
              values.push(v);
              const prev = mins.length > 0 ? mins[mins.length - 1] : Infinity;
              mins.push(v < prev ? v : prev);
            },
            pop() {
              if (values.length === 0) return null;
              mins.pop();
              return values.pop();
            },
            min() {
              return mins.length > 0 ? mins[mins.length - 1] : null;
            },
            size() {
              return values.length;
            },
          };
        }
      `,
      tests: [
        {
          name: 'min tracks pushes and pops',
          code: "assert.equal(typeof mod.createMinStack, 'function', 'export a function named createMinStack'); const s = mod.createMinStack(); assert.equal(s.min(), null, 'min() on an empty stack is null'); s.push(5); s.push(1); s.push(3); assert.equal(s.min(), 1); assert.equal(s.pop(), 3); assert.equal(s.min(), 1, 'popping 3 keeps min 1'); assert.equal(s.pop(), 1); assert.equal(s.min(), 5, 'after popping 1, min is 5 again');",
        },
        {
          name: 'two stacks are independent and size works',
          code: "const a = mod.createMinStack(); const b = mod.createMinStack(); a.push(1); assert.equal(b.min(), null, 'stacks must not share state'); assert.equal(a.size(), 1); assert.equal(b.size(), 0); a.push(0); assert.equal(a.size(), 2); assert.equal(a.min(), 0);",
        },
        {
          name: 'duplicate minimums and pop-on-empty',
          code: "const s = mod.createMinStack(); s.push(2); s.push(2); s.push(5); s.pop(); s.pop(); assert.equal(s.min(), 2, 'popping one copy of the minimum keeps the other'); s.pop(); assert.equal(s.min(), null); assert.equal(s.pop(), null, 'pop on empty returns null'); assert.equal(s.size(), 0);",
        },
      ],
      hints: [
        'Keep two parallel arrays: values, and mins where mins[i] is the minimum of everything up to position i.',
        'On push(v): push v to values, and push Math.min(v, current top of mins) to mins. On pop: pop BOTH.',
        'min() just reads the top of mins — no scanning. Closure variables keep each created stack independent.',
      ],
      explanation:
        'The parallel mins stack snapshots "the minimum as of this depth" at every level, so popping automatically restores the older minimum — no rescan, O(1) for every operation, at the cost of O(n) extra memory. The duplicate-minimum test is why mins must get an entry on EVERY push (using <, the equal value still records the same min): popping one copy of the minimum must not forget the other. Closures over values and mins give each createMinStack() call its own private state.',
    }),
  ]
);

// ---------- Lesson: queues & history ----------

const queuesLesson = lesson(
  'queues',
  'Queues, turns & undo history',
  `
## FIFO: first come, first served

A **queue** removes items in the order they arrived — First In, First Out. With a JavaScript array: \`push\` to enqueue at the back, \`shift\` to dequeue from the front. One warning: \`shift\` is O(n), because every remaining element slides left one slot. Fine for small queues; for heavy use, the **two-stack queue** below fixes it.

The two-stack queue keeps an \`inbox\` and an \`outbox\`:

\`\`\`js
function dequeue(inbox, outbox) {
  if (outbox.length === 0) {
    while (inbox.length > 0) outbox.push(inbox.pop()); // flip: reverses order
  }
  return outbox.length > 0 ? outbox.pop() : null;
}
\`\`\`

Line by line: enqueues always \`push\` onto \`inbox\`. To dequeue, pop from \`outbox\` — its top is the OLDEST element, because the flip reversed the inbox. The flip only happens when the outbox is empty, and each element is moved at most once in its lifetime, so the cost averages out to O(1) per operation (**amortized** O(1)) even though a single dequeue occasionally does more work.

Queues also model **turn-taking** (round-robin schedulers, elimination games) and pair with a second stack to implement **undo/redo**: past states on one stack, undone states on the other.

### Common mistakes

- Using \`pop\` to dequeue — that removes the NEWEST element, silently turning the queue into a stack.
- Forgetting that the outbox flip must only happen when the outbox is EMPTY — flipping early interleaves old and new elements out of order.
- In undo/redo: forgetting to CLEAR the redo stack when a new change arrives after an undo.
`,
  [
    quiz({
      slug: 'quiz-fifo-order',
      prompt: "You enqueue 'a', then 'b', then 'c' into a queue, then dequeue once. What does the dequeue return?",
      options: ["'c', the most recent item", "'a', the oldest item", "'b', the middle item", 'undefined — you must dequeue all three at once'],
      answer: 1,
      skills: ['queues'],
      hints: ['First In, First Out: who has been waiting longest?'],
      explanation:
        "A queue serves the element that has waited longest — 'a' entered first, so 'a' leaves first. This is the defining difference from a stack, which would return 'c'. Choosing stack vs queue is really choosing WHICH element your problem considers most urgent: the newest or the oldest.",
    }),
    quiz({
      slug: 'quiz-shift-cost',
      prompt: 'Why is draining an n-element array queue with repeated `arr.shift()` calls O(n²) overall?',
      options: [
        'shift must re-sort the array every call',
        'Each shift moves every remaining element one slot left, costing O(n) per call',
        'shift allocates and returns a brand-new copy of the whole array on every call',
        'It is not — shift is O(1) just like pop',
      ],
      answer: 1,
      skills: ['queues', 'big-o'],
      hints: ['After removing index 0, what happens to the elements at indexes 1..n-1?'],
      explanation:
        'Arrays are contiguous: removing index 0 forces every remaining element to shift down one position, an O(n) operation. Doing that n times costs n + (n-1) + ... + 1 = O(n²). pop() has no such problem because the end needs no re-indexing — which is exactly why the two-stack queue builds FIFO behavior out of end-only operations.',
    }),
    outputEx({
      slug: 'output-queue-trace',
      code: code`
        const queue = [];
        queue.push('a');
        queue.push('b');
        console.log(queue.shift());
        queue.push('c');
        console.log(queue.shift());
        console.log(queue.shift());
        console.log('left: ' + queue.length);
      `,
      skills: ['queues'],
      hints: ['push adds at the back, shift removes from the front — arrival order is preserved.'],
      explanation:
        "Dequeues come out in arrival order regardless of interleaving: 'a' (oldest), then 'b', then 'c', leaving length 0. The mid-stream push of 'c' simply joins the back of the line. If the snippet had used pop() instead of shift(), the output would have been b, c, a — a stack wearing a queue costume, and a classic bug.",
    }),
    ...variants(
      [
        {
          slug: 'simulate-queue',
          fn: 'simulateQueue',
          desc: 'takes an array of operations — `["enqueue", value]` or `["dequeue"]` — applies them to an initially empty queue, and returns the final queue as an array (front first). A `"dequeue"` on an empty queue does nothing',
          cases: [
            { args: [[['enqueue', 1], ['enqueue', 2], ['dequeue'], ['enqueue', 3]]], expect: [2, 3] },
            { args: [[['dequeue'], ['enqueue', 9]]], expect: [9] },
            { args: [[]], expect: [] },
            { args: [[['enqueue', 1], ['dequeue'], ['dequeue']]], expect: [] },
          ],
          sol: "export function simulateQueue(ops) {\n  const queue = [];\n  for (const op of ops) {\n    if (op[0] === 'enqueue') queue.push(op[1]);\n    else if (queue.length > 0) queue.shift();\n  }\n  return queue;\n}",
          nudge: "Add to the back and remove from the front; an empty queue ignores a dequeue.",
          hint: 'push for enqueue, shift (guarded by a length check) for dequeue.',
          why: 'Enqueue and dequeue work on OPPOSITE ends — push at the back, shift at the front — which is what preserves arrival order. Compare with simulateStack where both operations share the same end. The guard makes dequeue-on-empty a silent no-op, a policy the prompt fixes so every correct solution agrees.',
        },
        {
          slug: 'hot-potato',
          fn: 'hotPotato',
          desc: 'plays the elimination game: people stand in a circle (array order, front of the queue first). The potato is passed `k - 1` times — each pass moves the FRONT person to the BACK — then the person now at the front is eliminated. Repeat until one person remains and return their name (args: names, k). `names` is non-empty and `k >= 1`',
          cases: [
            { args: [['a', 'b', 'c', 'd'], 2], expect: 'a' },
            { args: [['a', 'b', 'c'], 1], expect: 'c' },
            { args: [['x'], 5], expect: 'x' },
            { args: [['p', 'q', 'r', 's', 't'], 3], expect: 's' },
          ],
          sol: 'export function hotPotato(names, k) {\n  const queue = [...names];\n  while (queue.length > 1) {\n    for (let i = 0; i < k - 1; i++) {\n      queue.push(queue.shift());\n    }\n    queue.shift();\n  }\n  return queue[0];\n}',
          nudge: "Model the circle as a queue: passing the potato moves the front person to the back.",
          hint: 'Rotate k - 1 people from front to back, then shift (eliminate) the front; loop while more than one remains.',
          why: 'The circle is simulated by rotation: moving the front person to the back is "passing the potato" one step, so after k - 1 moves the k-th person stands at the front and is eliminated. Copying names first keeps the function pure. This is the Josephus problem; the queue simulation is O(n·k), and a closed-form O(n) recurrence exists for when k is large.',
        },
        {
          slug: 'finish-order',
          fn: 'finishOrder',
          desc: 'processes tasks round-robin: `tasks` is an array of `[name, units]` pairs. Repeatedly take the front task, spend ONE unit on it; if it still needs units, send it to the back, otherwise it finishes. Return the array of task names in the order they FINISH. `finishOrder([["a",2],["b",1],["c",3]])` → `["b","a","c"]`',
          cases: [
            { args: [[['a', 2], ['b', 1], ['c', 3]]], expect: ['b', 'a', 'c'] },
            { args: [[['x', 1]]], expect: ['x'] },
            { args: [[['a', 3], ['b', 3]]], expect: ['a', 'b'] },
            { args: [[]], expect: [] },
          ],
          sol: 'export function finishOrder(tasks) {\n  const queue = tasks.map(([name, units]) => ({ name, units }));\n  const done = [];\n  while (queue.length > 0) {\n    const task = queue.shift();\n    task.units--;\n    if (task.units === 0) done.push(task.name);\n    else queue.push(task);\n  }\n  return done;\n}',
          nudge: "Each round handles only the front task. It either finishes now or goes back in line.",
          hint: 'Dequeue, decrement, then either record the finish or re-enqueue at the back.',
          why: 'Round-robin scheduling is a queue that recycles unfinished work to the back, giving every task a fair share of turns — this is literally how simple CPU schedulers interleave processes. Mapping the pairs into fresh objects avoids mutating the caller\'s input. Trace the first case: a→1 re-queued, b→0 finishes, c→2 re-queued, a→0 finishes, c→1, c→0 — order b, a, c.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          skills: ['queues'],
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          reviewOf: p.reviewOf,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'queue-two-stacks',
      reviewOf: 'algorithms/stacks-queues/stacks/min-stack',
      title: 'Queue built from two stacks',
      prompt: code`
        Export \`createQueue()\` returning a FIFO queue built from TWO internal stacks
        (arrays used only via \`push\` and \`pop\` — no \`shift\`/\`unshift\`):
        - \`enqueue(v)\` — add to the back
        - \`dequeue()\` — remove and return the front value, or \`null\` when empty
        - \`size()\` — current number of queued values

        Enqueues push onto an \`inbox\`. Dequeues pop from an \`outbox\`; when the outbox is
        empty, first move every inbox element over (pop from inbox, push to outbox), which
        reverses them into arrival order.
      `,
      difficulty: 2,
      skills: ['queues', 'stacks'],
      starter: code`
        export function createQueue() {
          // const inbox = [];
          // const outbox = [];
          return {
            enqueue(v) {
              // your code here
            },
            dequeue() {
              // move inbox -> outbox only when outbox is empty
              // your code here
            },
            size() {
              // your code here
            },
          };
        }
      `,
      solution: code`
        export function createQueue() {
          const inbox = [];
          const outbox = [];
          return {
            enqueue(v) {
              inbox.push(v);
            },
            dequeue() {
              if (outbox.length === 0) {
                while (inbox.length > 0) outbox.push(inbox.pop());
              }
              return outbox.length > 0 ? outbox.pop() : null;
            },
            size() {
              return inbox.length + outbox.length;
            },
          };
        }
      `,
      tests: [
        {
          name: 'FIFO order over simple enqueues',
          code: "assert.equal(typeof mod.createQueue, 'function', 'export a function named createQueue'); const q = mod.createQueue(); q.enqueue(1); q.enqueue(2); q.enqueue(3); assert.equal(q.dequeue(), 1); assert.equal(q.dequeue(), 2); assert.equal(q.dequeue(), 3); assert.equal(q.dequeue(), null, 'dequeue on empty returns null');",
        },
        {
          name: 'interleaved enqueues and dequeues keep arrival order',
          code: "const q = mod.createQueue(); q.enqueue('a'); q.enqueue('b'); assert.equal(q.dequeue(), 'a'); q.enqueue('c'); q.enqueue('d'); assert.equal(q.dequeue(), 'b', 'b arrived before c and d'); assert.equal(q.dequeue(), 'c'); assert.equal(q.dequeue(), 'd');",
        },
        {
          name: 'size counts both internal stacks; queues are independent',
          code: "const q = mod.createQueue(); assert.equal(q.size(), 0); q.enqueue(1); q.enqueue(2); q.dequeue(); q.enqueue(3); assert.equal(q.size(), 2, 'one dequeued of three'); const other = mod.createQueue(); assert.equal(other.size(), 0, 'queues must not share state');",
        },
      ],
      hints: [
        'enqueue is one line: inbox.push(v).',
        'In dequeue, when the outbox is empty, drain the inbox into it with pop/push — that reverses the elements into FIFO order.',
        'size() is inbox.length + outbox.length; only flip when the outbox is EMPTY or you will scramble the order.',
      ],
      explanation:
        'One reversal (stack) turns LIFO into... backwards. TWO reversals restore arrival order: elements reverse once entering the outbox, and popping reverses again. The flip-only-when-empty rule is the correctness heart — outbox elements are all older than anything in the inbox, so they must ALL leave before another flip. Each element is pushed and popped at most twice total, so n operations cost O(n): amortized O(1) per operation, beating shift-based queues that pay O(n) per dequeue.',
    }),
    fnEx({
      slug: 'browser-nav',
      title: 'Replay browser back/forward navigation',
      prompt: code`
        Export \`browse(start, ops)\` that replays a browser tab's navigation log and returns
        \`{ current, backCount, forwardCount }\`: the page shown at the end and how many
        pages each button could still step through.

        The tab opens on \`start\`. Each op is one of:
        - \`['visit', url]\`: open a new page. The current page goes onto the back history and
          the forward history is CLEARED. Visiting the page that is already current is ignored
          (a reload records no history).
        - \`['back']\`: return to the previous page; the page you left becomes available to
          Forward. Does nothing when there is no back history.
        - \`['forward']\`: the reverse of back. Does nothing when there is no forward history.
      `,
      fn: 'browse',
      cases: [
        { args: ['home', [['visit', 'a'], ['visit', 'b'], ['back'], ['back']]], expect: { current: 'home', backCount: 0, forwardCount: 2 } },
        { args: ['home', [['visit', 'a'], ['back'], ['visit', 'c'], ['forward']]], expect: { current: 'c', backCount: 1, forwardCount: 0 } },
        { args: ['home', [['back'], ['forward']]], expect: { current: 'home', backCount: 0, forwardCount: 0 } },
        { args: ['x', [['visit', 'y'], ['visit', 'z'], ['back'], ['back'], ['forward']]], expect: { current: 'y', backCount: 1, forwardCount: 1 } },
        { args: ['home', [['visit', 'a'], ['visit', 'a'], ['back']]], expect: { current: 'home', backCount: 0, forwardCount: 1 } },
      ],
      difficulty: 2,
      skills: ['stacks', 'queues'],
      reviewOf: 'algorithms/stacks-queues/queues/undo-history',
      starter: code`
        export function browse(start, ops) {
          // let current = start; const back = []; const forward = [];
          // replay each op, then report the current page and both stack sizes
          // your code here
        }
      `,
      solution: code`
        export function browse(start, ops) {
          let current = start;
          const back = [];
          const forward = [];
          for (const op of ops) {
            if (op[0] === 'visit') {
              if (op[1] === current) continue;
              back.push(current);
              current = op[1];
              forward.length = 0;
            } else if (op[0] === 'back') {
              if (back.length === 0) continue;
              forward.push(current);
              current = back.pop();
            } else if (op[0] === 'forward') {
              if (forward.length === 0) continue;
              back.push(current);
              current = forward.pop();
            }
          }
          return { current, backCount: back.length, forwardCount: forward.length };
        }
      `,
      hints: [
        'Keep the current page in its own variable, plus one stack for Back and one for Forward.',
        'Back moves the current page onto the forward stack and pops the back stack; Forward mirrors it.',
        'A real visit pushes onto back AND empties forward; a visit to the current page must change nothing.',
      ],
      explanation:
        'Browser history is two stacks around a cursor: Back pops the most recent page you left, and Forward pops the most recent page you backed out of. A new visit starts a new timeline, so the forward stack is emptied, which the second case catches when Forward afterwards has nowhere to go. The empty-stack guards and the same-page rule are policy decisions the replay must encode exactly, because a log replay that is off by one entry reports the wrong page.',
    }),
    codeEx({
      slug: 'undo-history',
      title: 'Challenge: undo/redo history',
      prompt: code`
        Export \`createHistory(initial)\` — the state model behind every editor's undo:
        - \`value()\` — the current value
        - \`set(v)\` — change the value (records the old one for undo; CLEARS any redo future)
        - \`undo()\` — step back to the previous value and return it; no-op (returning the
          current value) when there is nothing to undo
        - \`redo()\` — step forward again and return the value; no-op (returning the current
          value) when there is nothing to redo

        Use two stacks: \`past\` and \`future\`. undo pushes the current value onto \`future\`
        and pops from \`past\`; redo does the reverse. A new \`set\` after undos must clear
        \`future\` — the old timeline is gone.
      `,
      difficulty: 3,
      skills: ['stacks', 'queues'],
      starter: code`
        export function createHistory(initial) {
          // let current = initial;
          // const past = [];
          // const future = [];
          return {
            value() {
              // your code here
            },
            set(v) {
              // your code here
            },
            undo() {
              // your code here
            },
            redo() {
              // your code here
            },
          };
        }
      `,
      solution: code`
        export function createHistory(initial) {
          let current = initial;
          const past = [];
          const future = [];
          return {
            value() {
              return current;
            },
            set(v) {
              past.push(current);
              current = v;
              future.length = 0;
            },
            undo() {
              if (past.length === 0) return current;
              future.push(current);
              current = past.pop();
              return current;
            },
            redo() {
              if (future.length === 0) return current;
              past.push(current);
              current = future.pop();
              return current;
            },
          };
        }
      `,
      tests: [
        {
          name: 'set, undo, redo round trip',
          code: "assert.equal(typeof mod.createHistory, 'function', 'export a function named createHistory'); const h = mod.createHistory('a'); assert.equal(h.value(), 'a'); h.set('b'); h.set('c'); assert.equal(h.value(), 'c'); assert.equal(h.undo(), 'b'); assert.equal(h.undo(), 'a'); assert.equal(h.redo(), 'b'); assert.equal(h.redo(), 'c');",
        },
        {
          name: 'undo/redo past the ends are safe no-ops',
          code: "const h = mod.createHistory(1); assert.equal(h.undo(), 1, 'undo with no past returns current'); h.set(2); assert.equal(h.redo(), 2, 'redo with no future returns current'); h.undo(); assert.equal(h.undo(), 1, 'second undo hits the floor and stays');",
        },
        {
          name: 'a new set clears the redo future',
          code: "const h = mod.createHistory('a'); h.set('b'); h.set('c'); h.undo(); assert.equal(h.value(), 'b'); h.set('x'); assert.equal(h.redo(), 'x', \"redo after a new set must NOT return 'c' — that timeline was discarded\"); assert.equal(h.undo(), 'b'); assert.equal(h.undo(), 'a');",
        },
      ],
      hints: [
        'Three pieces of state in the closure: current, past (stack), future (stack).',
        'undo: push current onto future, pop past into current. redo is the mirror image.',
        'set must do THREE things: push current onto past, replace current, and empty future (future.length = 0).',
      ],
      explanation:
        'Undo/redo is two stacks facing each other with the current value between them: undo shuttles the present into the future stack and revives the top of the past; redo shuttles it back. The subtle rule — and the third test — is that a NEW edit after undos invalidates the redo branch: real editors discard it (future.length = 0) because two futures cannot coexist on a linear timeline. The no-op guards make over-undoing safe, which callers rely on when mashing Ctrl+Z.',
    }),
  ]
);

export default module_('stacks-queues', 'Stacks & Queues', [stacksLesson, queuesLesson]);
