import { retrieve, lesson, codeEx, quiz, outputEx, code } from '../_lib.mjs';

// ---------- Lesson: warmup-bridge ----------
// Re-tests the two ideas every async API is built from: callbacks (functions
// passed in to be called later) and closures (functions that remember state).

const warmupLesson = lesson(
  'warmup-bridge',
  'Warmup: what this course builds on',
  `
## Two ideas you already know

Asynchronous JavaScript does not add a new kind of function. It reuses two skills from **Functions Deep Dive** and **JavaScript Fundamentals**:

1. **Callbacks** — a function is a value, so you can hand it to someone else who calls it *when they are ready*. Every event handler, every \`setTimeout\`, and every \`.then\` is a callback.
2. **Closures** — a function remembers the variables that were in scope where it was created. When a callback finally runs, possibly much later, it still sees those variables.

A promise is little more than an object that stores callbacks in a closure and calls them once a result arrives. If both ideas feel solid, the rest of this course is about *when* the callbacks run.

### Worked example

~~~js
function makeQueue() {
  const jobs = [];                         // 1. private state, captured by the closures below
  return {
    add(fn) { jobs.push(fn); },            // 2. store the callback, do NOT call it yet
    runAll() {
      const results = [];
      while (jobs.length) results.push(jobs.shift()()); // 3. call each later, in FIFO order
      return results;
    },
  };
}
const q = makeQueue();
q.add(() => 'a');
q.add(() => 'b');
q.runAll(); // ['a', 'b']
~~~

Line 1 creates \`jobs\`, which only \`add\` and \`runAll\` can reach — that is the closure. Line 2 receives a callback and stores it without calling it. Line 3 calls the stored callbacks later, in the order they were added. The JavaScript event loop is this same pattern on a grand scale: a queue of callbacks drained in order.

### Common mistakes

- **Calling instead of passing:** \`q.add(work())\` runs \`work\` immediately and stores its *result*. Pass \`work\` or \`() => work()\`.
- **Assuming a closure snapshots values:** a closure sees the variable's *current* value when it runs, not the value at creation time.
- **Sharing state by accident:** two \`makeQueue()\` calls produce two independent \`jobs\` arrays — state lives per call, not per function definition.
`,
  [
    quiz({
      slug: 'quiz-pass-vs-call',
      title: 'Passing a callback',
      prompt: 'You want `onDone` to run after `save` finishes. Which call hands `save` a callback instead of running `onDone` right now?',
      options: ['save(onDone())', 'save(onDone)', 'save(return onDone)', 'save(onDone.result)'],
      answer: 1,
      skills: ['higher-order-functions'],
      hints: ['Parentheses after a function name mean "call it now".'],
      explanation:
        '`save(onDone)` passes the function value itself, so `save` decides when to call it. `save(onDone())` calls `onDone` immediately and passes whatever it returned, often `undefined`. That mistake is the most common callback bug, and it carries straight over to `.then(fn)` vs `.then(fn())`.',
    }),
    outputEx({
      slug: 'output-closure-counter',
      title: 'Two counters, two closures',
      code: code`
        function makeCounter() {
          let count = 0;
          return () => {
            count += 1;
            return count;
          };
        }
        const a = makeCounter();
        const b = makeCounter();
        a();
        a();
        console.log(a(), b());
      `,
      skills: ['closures'],
      hints: ['Each makeCounter() call creates a fresh `count` variable.'],
      explanation:
        'Every call to `makeCounter` creates a new `count`, and the returned arrow function closes over that specific variable. `a` has been called twice already, so its third call returns 3; `b` has its own untouched counter and returns 1.',
    }),
    outputEx({
      slug: 'output-callback-order',
      title: 'When does the callback run?',
      code: code`
        function withEach(items, cb) {
          console.log('start');
          for (const item of items) cb(item);
          console.log('end');
        }
        withEach(['x', 'y'], (item) => console.log('got ' + item));
        console.log('after');
      `,
      skills: ['higher-order-functions'],
      hints: ['Nothing here is asynchronous: each line finishes before the next begins.'],
      explanation:
        'A callback is not automatically asynchronous. `withEach` calls `cb` synchronously inside its loop, so both "got" lines print between "start" and "end", and "after" waits until `withEach` returns. Later lessons show what changes when a callback is queued instead of called directly.',
    }),
    codeEx({
      slug: 'map-with-index',
      title: 'Write a callback-taking helper',
      difficulty: 1,
      prompt:
        'Export `mapWith(items, cb)` that calls `cb(item, index)` for every element, in order, and returns a NEW array of the callback results. Do not use `Array.prototype.map` (write the loop yourself).',
      starter: 'export function mapWith(items, cb) {\n  // your code here\n}\n',
      solution: code`
        export function mapWith(items, cb) {
          const out = [];
          for (let i = 0; i < items.length; i++) {
            out.push(cb(items[i], i));
          }
          return out;
        }
      `,
      tests: [
        { name: 'passes item and index', code: "assert.equal(typeof mod.mapWith, 'function', 'export a function named mapWith'); assert.deepStrictEqual(mod.mapWith(['a', 'b'], (s, i) => s + i), ['a0', 'b1']);" },
        { name: 'returns a new array', code: "const input = [1, 2, 3]; const out = mod.mapWith(input, (n) => n * 10); assert.deepStrictEqual(out, [10, 20, 30]); assert.notStrictEqual(out, input); assert.deepStrictEqual(input, [1, 2, 3]);" },
        { name: 'empty input never calls cb', code: "let calls = 0; assert.deepStrictEqual(mod.mapWith([], () => calls++), []); assert.equal(calls, 0);" },
      ],
      skills: ['higher-order-functions'],
      hints: ['Loop with an index variable so you can pass both values.', 'Push `cb(items[i], i)` into a fresh array and return it.'],
      explanation:
        '`mapWith` accepts behavior as an argument and decides when to invoke it, which is the core of every callback API. Collecting into a new array leaves the input untouched. Later in the course, `mapAsync` and `mapSeries` follow the same shape, except that the callback returns a promise.',
    }),
    codeEx({
      slug: 'make-tally',
      title: 'Private running total',
      difficulty: 2,
      prompt:
        'Export `makeTally()` returning `{ add(n), total() }`. `add` adds `n` to a private running total and returns the new total; `total()` returns it without changing it. Two tallies must not share state, and the total must not be reachable as a property.',
      starter: 'export function makeTally() {\n  // your code here\n}\n',
      solution: code`
        export function makeTally() {
          let sum = 0;
          return {
            add(n) {
              sum += n;
              return sum;
            },
            total() {
              return sum;
            },
          };
        }
      `,
      tests: [
        { name: 'adds and reports', code: "assert.equal(typeof mod.makeTally, 'function', 'export a function named makeTally'); const t = mod.makeTally(); assert.equal(t.add(5), 5); assert.equal(t.add(2), 7); assert.equal(t.total(), 7);" },
        { name: 'independent instances', code: "const a = mod.makeTally(); const b = mod.makeTally(); a.add(10); assert.equal(b.total(), 0); b.add(1); assert.equal(a.total(), 10);" },
        { name: 'state is private', code: "const t = mod.makeTally(); t.add(3); assert.deepStrictEqual(Object.keys(t).sort(), ['add', 'total']);" },
      ],
      skills: ['closures'],
      hints: ['Declare `let sum = 0` inside makeTally, not at module level.', 'Return an object whose two methods both read and write that same `sum`.'],
      explanation:
        'Both methods close over the same `sum` variable, which exists once per `makeTally()` call. That gives independent instances and true privacy, since `sum` is not a property anyone can reach. Promise implementations keep their state and pending callbacks private in exactly this way.',
    }),
    codeEx({
      slug: 'make-job-queue',
      title: 'A tiny callback queue',
      difficulty: 2,
      prompt: code`
        Export \`makeQueue()\` returning \`{ add(fn), size(), runAll() }\`:
        - \`add(fn)\` stores the callback WITHOUT calling it
        - \`size()\` returns how many callbacks are waiting
        - \`runAll()\` calls the waiting callbacks in the order they were added (FIFO), empties the queue, and returns an array of their return values

        A callback added WHILE \`runAll\` is running must also run before \`runAll\` returns, after the ones already queued. This is the same rule the microtask queue follows.
      `,
      starter: 'export function makeQueue() {\n  // your code here\n}\n',
      solution: code`
        export function makeQueue() {
          const jobs = [];
          return {
            add(fn) {
              jobs.push(fn);
            },
            size() {
              return jobs.length;
            },
            runAll() {
              const results = [];
              while (jobs.length > 0) {
                const job = jobs.shift();
                results.push(job());
              }
              return results;
            },
          };
        }
      `,
      tests: [
        { name: 'add does not call', code: "assert.equal(typeof mod.makeQueue, 'function', 'export a function named makeQueue'); const q = mod.makeQueue(); let called = false; q.add(() => { called = true; }); assert.equal(called, false); assert.equal(q.size(), 1);" },
        { name: 'runs FIFO and empties', code: "const q = mod.makeQueue(); q.add(() => 'a'); q.add(() => 'b'); q.add(() => 'c'); assert.deepStrictEqual(q.runAll(), ['a', 'b', 'c']); assert.equal(q.size(), 0); assert.deepStrictEqual(q.runAll(), []);" },
        { name: 'jobs added during runAll run last', code: "const q = mod.makeQueue(); q.add(() => { q.add(() => 'late'); return 'first'; }); q.add(() => 'second'); assert.deepStrictEqual(q.runAll(), ['first', 'second', 'late']);" },
        { name: 'separate queues', code: "const a = mod.makeQueue(); const b = mod.makeQueue(); a.add(() => 1); assert.equal(b.size(), 0);" },
      ],
      skills: ['closures', 'higher-order-functions'],
      hints: [
        'Keep a private `jobs` array in the closure.',
        'Use `while (jobs.length)` with `shift()` instead of `for...of` over a snapshot, so jobs added mid-run are picked up.',
      ],
      explanation:
        'The queue combines both prerequisites: callbacks are stored as values and called later, and the `jobs` array lives privately in a closure. The `while` + `shift` loop drains jobs that are added mid-run, the same behaviour that lets a `.then` callback queue another microtask that still runs before any timer.',
    }),
    quiz({
      slug: 'quiz-closure-sees-latest',
      title: 'Closures see the current value',
      difficulty: 2,
      prompt:
        'let status = "idle"; const report = () => status; status = "busy"; — what does report() return when it is finally called?',
      options: [
        '"idle", because the closure copied the value when the function was created',
        '"busy", because the closure reads the variable when it runs',
        'undefined: the variable was reassigned',
        'It throws a ReferenceError',
      ],
      answer: 1,
      skills: ['closures'],
      hints: ['A closure keeps a live link to the variable, not a copy of its value.'],
      explanation:
        'Closures capture variables, not snapshots. `report` reads `status` when it runs, and by then the variable holds "busy". This explains why a callback that runs after an `await` or a timer sees state that changed in the meantime, and why async code needs care with shared mutable variables.',
    }),
  ]
);

// Every warm-up item retrieves a key idea of an earlier course (owner rule, opus55review/r2/rv-reinforce-a.md 4.8).
// The core items keep their place in the warm-up core; the rest are optional.
const RETRIEVES = {
  'quiz-pass-vs-call': 'js-fundamentals/functions/pass-dont-call',
  'output-closure-counter': 'functions-deep/higher-order/closure-per-instance-state',
  'output-callback-order': 'functions-deep/higher-order/callback-contract',
  'map-with-index': 'functions-deep/higher-order/callback-contract',
  'make-tally': 'functions-deep/higher-order/closure-per-instance-state',
  'make-job-queue': 'functions-deep/higher-order/callback-contract',
  'quiz-closure-sees-latest': 'functions-deep/higher-order/stale-closure'
};
const CORE = new Set(['quiz-pass-vs-call','map-with-index','make-job-queue']);
export default {
  ...warmupLesson,
  exercises: warmupLesson.exercises.map((ex) => {
    if (!RETRIEVES[ex.id]) throw new Error(`warm-up item ${ex.id} has no key idea to retrieve`);
    return retrieve(RETRIEVES[ex.id], CORE.has(ex.id) ? { ...ex, tier: 'core' } : ex);
  }),
};
