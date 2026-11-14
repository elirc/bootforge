import { outputEx, quiz, retrieve, traceStateEx, code } from '../_lib.mjs';
import { explainBack } from '../01-js-fundamentals/_explain.mjs';

// Wave 15 finishing pass for functions-deep (c01): one explain-back per core lesson, retrieval openers for ideas
// owned by arrays-objects (owner rule A-12), and explicit core marks where a lesson gains a new-format core item.

/**
 * finishLesson(lesson, { explain, core, prepend, append, retrieves })
 *   explain    the core explain-back (built with explainBack)
 *   core       slugs to mark tier 'core' (they replace the derived code picks)
 *   prepend    retrieval items placed first (retrieve(...) items)
 *   append     extra items added before the explain-back
 *   retrieves  { slug: ideaId }: existing items that re-ask an idea owned by an earlier course
 */
export function finishLesson(lesson, { explain, core = [], prepend = [], append = [], retrieves = {} }) {
  const known = new Set(lesson.exercises.map((ex) => ex.id));
  for (const slug of [...core, ...Object.keys(retrieves)]) if (!known.has(slug)) throw new Error(`finishLesson ${lesson.id}: no exercise ${slug}`);
  const exercises = lesson.exercises.map((ex) => {
    const marked = core.includes(ex.id) ? { ...ex, tier: 'core' } : ex;
    return retrieves[ex.id] ? retrieve(retrieves[ex.id], marked) : marked;
  });
  return { ...lesson, exercises: [...prepend, ...exercises, ...append, ...(explain ? [explain] : [])] };
}

export const explainBacks = {
  'functions-as-values': explainBack({
    slug: 'explain-store-not-call',
    title: 'Explain it back: storing a function',
    prompt: 'Explain the difference between storing `handler` and storing `handler()` in a dispatch table, and who decides when a stored function runs.',
    rubric: [
      ['value-not-call', 'Says `handler` is the function value itself, while `handler()` runs it immediately and stores whatever it returned.'],
      ['receiver-decides', 'Says the code that looks the function up (a table, `map`, an event system) decides when it runs and with which arguments.'],
      ['why-contract', 'Says why it matters: a higher-order API only works if you hand it a function and know what arguments it will pass.'],
    ],
    model:
      '`handler` is the function itself, a value I can keep in an object or pass on; `handler()` runs it right now and keeps its result. In a dispatch table I store the function, and the code that looks it up decides when it runs and with which arguments.',
    explanation: 'Every callback API (map, sort, event listeners, middleware) is built on this: you hand over a function, and the receiver calls it later on its own terms.',
  }),
  callbacks: explainBack({
    slug: 'explain-callback-return',
    title: 'Explain it back: what the callback returns',
    prompt: 'Explain what `map` does with the value your callback returns, and what goes wrong when a `map` callback has braces but no `return`, or when you build a result with `forEach`.',
    rubric: [
      ['return-is-used', 'Says `map` puts each return value into the new array at the same index.'],
      ['no-return-undefined', 'Says a braces body without `return` gives `undefined`, and `forEach` ignores return values entirely.'],
      ['contract', 'Says each higher-order function has its own contract for the return value (filter reads truthiness, sort a number), and you must know it to use the function.'],
    ],
    model:
      'map calls my callback with each item and its index and puts whatever I return into the new array at the same position. With braces and no return, every slot becomes undefined. forEach throws return values away, so it cannot build a result. filter reads truthiness, sort a number.',
    explanation: 'Reading a higher-order function means answering two questions: what does it pass to my callback, and what does it do with my return value?',
  }),
  closures: explainBack({
    slug: 'explain-closure-state',
    title: 'Explain it back: private state',
    prompt: 'Explain why two counters made by two calls of `makeCounter()` never share their count, and why callbacks created in a `for (var i ...)` loop all see the final `i`.',
    rubric: [
      ['fresh-scope-per-call', 'Says each call of the factory creates a new scope, so each returned function keeps its own private variable alive.'],
      ['reads-at-run-time', 'Says a closure reads the variable when it runs, not a snapshot; `var` gives the whole loop one shared binding, while `let` makes a new one per iteration.'],
      ['why-private-state', 'Says why it matters: once, memoize caches and counters rely on per-instance state, and stale values are a classic callback bug.'],
    ],
    model:
      'Each call of makeCounter runs its body again and creates a new count; the returned function keeps that one alive, so two counters never share. A closure reads its variable when it runs, not when it was made: var gives the loop one shared i, let a fresh i per pass.',
    explanation: 'Closures are how JavaScript does private state without classes. The same rule explains React stale state: a callback sees the variables of the render that created it.',
  }),
  'function-factories': explainBack({
    slug: 'explain-factory-config',
    title: 'Explain it back: factories',
    prompt: 'Explain how `makeValidator(rules)` turns configuration into a function, and why that is handier than passing `rules` along with every value to check.',
    rubric: [
      ['config-captured', 'Says the factory runs once with the configuration and returns a function that remembers it through a closure.'],
      ['call-sites-simple', 'Says the returned function takes only the per-call input, so call sites stay short and one configured function can be named, reused and tested.'],
    ],
    model:
      'makeValidator runs once with the rules and returns a small function that closes over them. Each call then passes only the value to check, so a form builds one validator per field, names it, passes it around and tests it, instead of repeating the rules at every call site.',
    explanation: 'Factories and partial application are configuration as code: makeGetUser(store), makeLogger(prefix) and Express middleware factories all follow this shape.',
  }),
  'pure-functions': explainBack({
    slug: 'explain-pure-core',
    title: 'Explain it back: a pure core',
    prompt: 'Explain what makes a function pure, and why keeping the clock, the database and logging out of your decision logic makes that logic easy to test.',
    rubric: [
      ['same-input-same-output', 'Says a pure function returns the same output for the same inputs and has no side effects: no mutation, no I/O, no hidden reads of globals or the clock.'],
      ['io-at-edges', 'Says the I/O stays in the caller (or comes in as a parameter), so the decision logic is a plain function a test can call and assert on without mocks.'],
    ],
    model:
      "A pure function's result depends only on its arguments, and it changes nothing outside itself: no mutated inputs, no logging, no clock or database reads. If the clock and the database stay in the caller, the decision logic is input in, value out, so a test just calls it and asserts.",
    explanation: 'This is the shape of testable backends: a thin shell does I/O, and a pure core decides. You will write tests for exactly such functions in the testing lesson of this module.',
  }),
  recursion: explainBack({
    slug: 'explain-base-case',
    title: 'Explain it back: recursion',
    prompt: 'Explain the two parts every recursive function needs, and why recursion fits nested data such as a comment thread better than a loop.',
    rubric: [
      ['base-case', 'Says there must be a base case that returns without recursing, or the calls never stop (stack overflow).'],
      ['smaller-step', 'Says each call works on a strictly smaller piece (the rest of a list, one child node), so it reaches the base case.'],
      ['trees', 'Says nested data of unknown depth (replies to replies, category trees) is walked by calling the same function on each child.'],
    ],
    model:
      'A recursive function needs a base case that returns without calling itself, and a step that calls itself on a smaller piece, such as the rest of the list or one child node. Without both it never stops. A comment thread nests to any depth, so calling the same function on each reply walks it.',
    explanation: 'Loops are fine for flat lists; recursion earns its place when the data is a tree. Each frame handles one node and trusts the recursive call for the rest.',
  }),
  composition: explainBack({
    slug: 'explain-pipe-order',
    title: 'Explain it back: pipelines',
    prompt: 'Explain in which order `pipe(trim, lower, slugify)` runs its functions, and why a pipeline of small single-purpose functions beats one big function.',
    rubric: [
      ['left-to-right', 'Says pipe runs left to right, feeding each result into the next function (compose runs right to left).'],
      ['small-parts', 'Says each step is small and testable on its own, and steps can be reused or reordered in other pipelines (validators, request handlers).'],
    ],
    model:
      'pipe(trim, lower, slugify) calls trim first, hands its result to lower, and that result to slugify; compose would run them right to left. Each step does one thing, so I can test it alone and reuse it in another pipeline, like a validator chain, instead of untangling one big function.',
    explanation: 'Middleware stacks, validation chains and data pipelines are all composition: small functions with the same input and output shape, run in a fixed order.',
  }),
  'this-and-methods': explainBack({
    slug: 'explain-lost-this',
    title: 'Explain it back: losing this',
    prompt: 'Explain why `const f = counter.inc; f()` loses `this`, and two ways to fix it when you pass a method as a callback.',
    rubric: [
      ['call-site', 'Says `this` is set by how the function is called: `counter.inc()` sets it to counter, while a bare `f()` leaves it undefined in a module.'],
      ['fixes', 'Names a fix: `counter.inc.bind(counter)`, a wrapping arrow `() => counter.inc()`, or an object built with closures that never uses `this`.'],
    ],
    model:
      'this is decided by the call, not by where the method was written. counter.inc() sets this to counter, but f() is a plain call, so this is undefined in a module and the method throws. I can pass counter.inc.bind(counter), wrap it as () => counter.inc(), or use closures instead of this.',
    explanation: 'Event handlers and setTimeout callbacks are the usual place this bug appears: the method is passed as a value, and the caller invokes it without the object.',
  }),
};

/** Retrieval openers (owner rule): ideas owned by arrays-objects, re-asked before this course's new angle. */
export const callbacksOpeners = [
  retrieve('arrays-objects/arrays/reduce-with-initial', outputEx({
    slug: 'output-reduce-seed',
    title: 'The reduce seed',
    prompt: 'From course 2: predict exactly what this prints.',
    code: code`
      const carts = [[], [2, 5]];
      for (const items of carts) {
        console.log(items.reduce((sum, n) => sum + n, 0));
      }
      try {
        [].reduce((sum, n) => sum + n);
      } catch (err) {
        console.log(err.constructor.name);
      }
    `,
    hints: ['The seed is the first accumulator. What does reduce have to start from when the array is empty and there is no seed?'],
    explanation:
      'With a seed of 0, the empty cart totals 0 and the other one 7. Without a seed, reduce uses the first element as the accumulator, so an empty array has nothing to start from and throws a TypeError. Arrays & Objects owns this rule; this lesson adds the other side: writing the function that calls your callback.',
  })),
];

export const pureFunctionsOpeners = [
  retrieve('arrays-objects/data-shaping/immutable-update-recipes', quiz({
    slug: 'quiz-update-recipe',
    title: 'The update recipe',
    prompt: 'From course 2: `todos` is React state. Which expression marks the todo with `id === 3` as done without mutating anything?',
    options: [
      '`todos.map((t) => (t.id === 3 ? { ...t, done: true } : t))`',
      '`todos.filter((t) => t.id === 3).map((t) => ({ ...t, done: true }))`',
      '`todos.map((t) => { if (t.id === 3) t.done = true; return t; })`',
      '`[...todos].find((t) => t.id === 3).done = true`',
    ],
    answer: 0,
    hints: ['A correct update keeps every todo, copies only the changed one and touches nothing in place.'],
    explanation:
      'map with a ternary keeps every todo and builds one new object for the match. The filter version drops the other todos, the forEach-style map writes into the existing object, and copying the array with spread still shares the todo objects, so the last one mutates state. Arrays & Objects owns these recipes; this lesson asks why they make functions pure.',
  })),
];

/** Closures: trace the per-instance state (new-format core item for the higher-order module). */
export const closureTrace = await traceStateEx({
  slug: 'trace-two-counters',
  tier: 'core',
  title: 'Trace two counters',
  prompt: 'Trace this code by hand. At each checkpoint, type the value of `count` **just before** that line runs. Which counter is running each time?',
  skills: ['closures'],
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
    const first = b();
    console.log(a(), first);
  `,
  probes: { 4: ['count'] },
  ask: [{ line: 4, visit: 2, vars: ['count'] }, { line: 4, visit: 3, vars: ['count'] }, { line: 4, visit: 4, vars: ['count'] }],
  explanation:
    'The second visit is `a` running again: its own `count` is already 1. The third visit is the first call of `b`, which has its own `count`, still 0. The fourth is `a` again, back to its variable at 2, so the program prints `3 1`. Each `makeCounter()` call made a separate variable, and each arrow function keeps its own one alive.',
});
