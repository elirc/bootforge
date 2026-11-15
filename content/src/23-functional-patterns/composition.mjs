import { lesson, module_, codeEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: pipeline-combinators ----------

const pipelineCombinatorsLesson = lesson(
  'pipeline-combinators',
  'Pipeline Combinators',
  `
## Beyond pipe and compose

You built \`pipe\` and \`compose\` in Functions Deep Dive — a variadic \`pipe(...fns)\` threads a value left to right through every function. This lesson is about the **combinators** that make real pipelines expressive: small higher-order functions that wrap a step so it logs, branches, or fans out without breaking the chain.

\`\`\`js
const pipe = (...fns) => (x) => fns.reduce((acc, fn) => fn(acc), x);
const tap = (fn) => (x) => { fn(x); return x; };
const when = (pred, fn) => (x) => (pred(x) ? fn(x) : x);

const normalize = pipe(
  (s) => s.trim(),
  tap((s) => console.log('after trim:', s)),
  when((s) => s.length > 5, (s) => s.slice(0, 5))
);
normalize('  hello world  '); // logs 'after trim: hello world', returns 'hello'
\`\`\`

Line by line: \`tap(fn)\` returns a pipeline step that calls \`fn\` purely for its side effect and then returns the ORIGINAL input — \`fn\`'s return value is thrown away, so logging never corrupts the data flowing through. \`when(pred, fn)\` returns a step that applies \`fn\` only if the predicate holds; otherwise the value passes through untouched. Both are curried configuration-first, data-last — exactly the shape the previous module drilled — so they drop straight between other steps.

### Common mistakes

- Writing \`tap\` as \`(fn) => (x) => fn(x)\` — that returns the LOGGER's return value (usually \`undefined\`) and destroys the pipeline. Tap must return \`x\`.
- Forgetting that a combinator computes nothing when you call it with its configuration: \`when(isNeg, abs)\` is a function waiting for data, not a result.
`,
  [
    quiz({
      slug: 'quiz-tap-return',
      prompt:
        'With `const tap = (fn) => (x) => { fn(x); return x; };` — in `pipe(double, tap(console.log), addOne)(5)`, what value does `addOne` receive?',
      options: [
        'The doubled value, unchanged — tap passes its input through',
        '`undefined`, because console.log returns undefined and tap passes that on',
        'The original 5',
        'Whatever console.log returns',
      ],
      answer: 0,
      skills: ['composition'],
      explanation:
        "Tap runs its function purely for the side effect and then returns the input it was given, so the pipeline value flows through untouched: addOne receives 10. If tap returned fn's result instead, every tap would replace the pipeline value with undefined — the #1 tap-writing bug.",
    }),
    quiz({
      slug: 'quiz-combinator-configures',
      prompt: 'What does the expression `when((n) => n < 0, (n) => -n)` evaluate to?',
      options: [
        'A new pipeline step — a function waiting for a value',
        'The absolute value of n',
        '`true` or `false`',
        'It throws, because no number was supplied to check against',
      ],
      answer: 0,
      skills: ['composition'],
      explanation:
        'Combinators follow the configure-then-use split from the currying module: calling `when` with a predicate and a transform only CONFIGURES a step. Nothing is computed until the returned function receives data — `when(isNeg, negate)(−3)` would then produce 3.',
    }),
    outputEx({
      slug: 'output-tap-pipeline',
      code: code`
        const pipe = (...fns) => (x) => fns.reduce((acc, fn) => fn(acc), x);
        const tap = (fn) => (x) => { fn(x); return x; };
        const result = pipe(
          (n) => n * 2,
          tap((n) => console.log('doubled:', n)),
          (n) => n + 1
        )(5);
        console.log('result:', result);
      `,
      difficulty: 2,
      hints: ['tap logs the intermediate value but forwards it unchanged.'],
      skills: ['composition'],
      explanation:
        "The pipeline doubles 5 to 10; tap logs 'doubled: 10' and returns 10 untouched; the last step adds 1. Taps are debugging windows into a pipeline — you can insert or remove them without changing the result.",
    }),
    ...variants(
      [
        {
          slug: 'tap',
          vocab: ['higher-order-functions'],
          title: 'tap',
          prompt:
            "Export `tap(fn)` returning a pipeline step: it calls `fn(x)` for its side effect, ignores fn's return value, and returns `x` unchanged.",
          starter: 'export function tap(fn) {\n  // your code here\n}\n',
          sol: 'export function tap(fn) {\n  return (x) => {\n    fn(x);\n    return x;\n  };\n}',
          tests: [
            { name: 'returns the input unchanged', code: "assert.equal(typeof mod.tap, 'function', 'export tap'); assert.equal(mod.tap(() => 999)(7), 7, 'tap must return its input, not what fn returns');" },
            { name: 'runs the side effect with the value', code: 'const seen = []; const step = mod.tap((x) => seen.push(x)); assert.equal(step(3), 3); assert.equal(step(4), 4); assert.deepStrictEqual(seen, [3, 4]);' },
            { name: 'passes objects through by reference', code: "const obj = { n: 1 }; let got; assert.equal(mod.tap((o) => { got = o; return { n: 2 }; })(obj), obj); assert.equal(got, obj);" },
          ],
          nudge: "tap is for side effects: whatever fn returns, the value flowing through the pipeline must not change.",
          hint: "Call fn(x), then return x — never return fn's result.",
          why: "Tap separates OBSERVING a value from TRANSFORMING it. Because the wrapper discards fn's return and forwards x, you can splice logging, metrics, or assertions into any pipeline position with zero effect on the data — and remove them just as freely.",
        },
        {
          slug: 'when',
          vocab: ['higher-order-functions'],
          title: 'when',
          prompt: 'Export `when(pred, fn)` returning a step: if `pred(x)` is truthy return `fn(x)`, otherwise return `x` unchanged.',
          starter: 'export function when(pred, fn) {\n  // your code here\n}\n',
          sol: 'export function when(pred, fn) {\n  return (x) => (pred(x) ? fn(x) : x);\n}',
          tests: [
            { name: 'applies fn when pred holds', code: "assert.equal(typeof mod.when, 'function', 'export when'); const absNeg = mod.when((n) => n < 0, (n) => -n); assert.equal(absNeg(-4), 4);" },
            { name: 'passes through otherwise', code: 'const absNeg = mod.when((n) => n < 0, (n) => -n); assert.equal(absNeg(9), 9);' },
            { name: 'conditional transform in map', code: "assert.deepStrictEqual([-1, 2, -3].map(mod.when((n) => n < 0, (n) => 0)), [0, 2, 0]);" },
          ],
          nudge: "The step either transforms x or hands it back unchanged, depending on the predicate.",
          hint: 'A ternary inside the returned arrow: pred(x) ? fn(x) : x.',
          why: 'When turns an if-statement into a composable value: the condition and the transform are packaged together as one step. Pipelines stay linear — no step ever needs to know that another step was conditional.',
        },
        {
          slug: 'unless',
          vocab: ['higher-order-functions'],
          title: 'unless',
          prompt: "Export `unless(pred, fn)` — the mirror of when: if `pred(x)` is truthy return `x` unchanged, otherwise return `fn(x)`. Example: `unless((s) => s.endsWith('.'), (s) => s + '.')` adds a period only when one is missing.",
          starter: 'export function unless(pred, fn) {\n  // your code here\n}\n',
          sol: 'export function unless(pred, fn) {\n  return (x) => (pred(x) ? x : fn(x));\n}',
          tests: [
            { name: 'applies fn when pred fails', code: "assert.equal(typeof mod.unless, 'function', 'export unless'); const dot = mod.unless((s) => s.endsWith('.'), (s) => s + '.'); assert.equal(dot('hi'), 'hi.');" },
            { name: 'passes through when pred holds', code: "const dot = mod.unless((s) => s.endsWith('.'), (s) => s + '.'); assert.equal(dot('done.'), 'done.');" },
            { name: 'normalizes a batch', code: "assert.deepStrictEqual(['a', 'b.'].map(mod.unless((s) => s.endsWith('.'), (s) => s + '.')), ['a.', 'b.']);" },
          ],
          nudge: "This is when with the condition inverted.",
          hint: 'Same ternary as when, with the branches swapped.',
          why: "Unless reads the way you'd say the rule out loud: 'add a period unless there is one'. Encoding default-unless-already-fine logic as a step keeps normalization pipelines declarative — each line states a rule, not control flow.",
        },
        {
          slug: 'juxt',
          vocab: ['higher-order-functions'],
          title: 'juxt — fan out',
          prompt: 'Export `juxt(...fns)` returning a function that applies EVERY fn to the same input and returns the array of results: `juxt(f, g)(x)` → `[f(x), g(x)]`.',
          starter: 'export function juxt(...fns) {\n  // your code here\n}\n',
          sol: 'export function juxt(...fns) {\n  return (x) => fns.map((fn) => fn(x));\n}',
          tests: [
            { name: 'two views of one value', code: "assert.equal(typeof mod.juxt, 'function', 'export juxt'); assert.deepStrictEqual(mod.juxt((n) => n + 1, (n) => n * 2)(5), [6, 10]);" },
            { name: 'min and max of an array', code: 'const extent = mod.juxt((a) => Math.min(...a), (a) => Math.max(...a)); assert.deepStrictEqual(extent([3, 1, 4, 1, 5]), [1, 5]);' },
            { name: 'no functions → empty array', code: 'assert.deepStrictEqual(mod.juxt()(42), []);' },
          ],
          nudge: "Every function gets the same input, and the results come back in an array in the same order.",
          hint: 'Map over the collected fns, calling each with the same x.',
          why: 'Pipelines are linear, but analysis often needs several views of the SAME value at once. Juxt fans one input out into parallel results — the extent test computes min and max in one step without reading the array twice in caller code.',
        },
        {
          slug: 'converge',
          vocab: ['higher-order-functions'],
          title: 'converge — fan out, then combine',
          prompt: code`
            Export \`converge(combiner, fns)\` (fns is an array). The returned function applies every fn to its input,
            then passes all results to \`combiner\` as separate arguments:
            \`converge(f, [g, h])(x)\` → \`f(g(x), h(x))\`.
            Example: an average is converge(divide, [sum, count]).
          `,
          starter: 'export function converge(combiner, fns) {\n  // your code here\n}\n',
          sol: 'export function converge(combiner, fns) {\n  return (x) => combiner(...fns.map((fn) => fn(x)));\n}',
          tests: [
            { name: 'average via sum and count', code: "assert.equal(typeof mod.converge, 'function', 'export converge'); const avg = mod.converge((sum, count) => sum / count, [(a) => a.reduce((s, n) => s + n, 0), (a) => a.length]); assert.equal(avg([2, 4, 6]), 4);" },
            { name: 'joins two projections', code: "const fullName = mod.converge((a, b) => a + ' ' + b, [(o) => o.first, (o) => o.last]); assert.equal(fullName({ first: 'Ada', last: 'Lovelace' }), 'Ada Lovelace');" },
            { name: 'three branches', code: 'const mid = mod.converge((a, b, c) => b, [(n) => n - 1, (n) => n, (n) => n + 1]); assert.equal(mid(7), 7);' },
          ],
          nudge: "First apply each fn to the input, then hand those results to combiner as separate arguments, not as one array.",
          hint: 'Map the fns over x, then spread the results into combiner.',
          why: 'Converge is juxt plus a merge step: fan the input out through several functions, then recombine. It lets you write average, full-name, or ratio computations point-free — the input is mentioned zero times, yet flows to every branch.',
        },
        {
          slug: 'apply-times',
          vocab: ['higher-order-functions'],
          reviewOf: 'functional-patterns/composition/pipeline-combinators/safe-pipe-challenge',
          title: 'Apply a function n times',
          prompt: 'Export `applyTimes(fn, n)` returning a function that applies `fn` to its input `n` times in a row: `applyTimes(double, 3)(1)` → `8`. With `n` of 0 it returns the input unchanged.',
          starter: 'export function applyTimes(fn, n) {\n  // your code here\n}\n',
          sol: 'export function applyTimes(fn, n) {\n  return (x) => {\n    let acc = x;\n    for (let i = 0; i < n; i++) acc = fn(acc);\n    return acc;\n  };\n}',
          tests: [
            { name: 'doubles three times', code: "assert.equal(typeof mod.applyTimes, 'function', 'export applyTimes'); assert.equal(mod.applyTimes((n) => n * 2, 3)(1), 8);" },
            { name: 'zero applications → identity', code: 'assert.equal(mod.applyTimes((n) => n * 2, 0)(7), 7);' },
            { name: 'works on strings', code: "assert.equal(mod.applyTimes((s) => s + '!', 2)('go'), 'go!!');" },
          ],
          nudge: "Each application uses the previous result as its input; n of 0 leaves the value alone.",
          hint: 'Loop n times, feeding each result back in as the next input.',
          why: "Self-composition generalizes 'do it again': applyTimes(fn, n) is fn composed with itself n times. The n = 0 case returning the input untouched is the identity function — the same empty-pipeline behavior reduce gives pipe when no functions are supplied.",
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
          reviewOf: p.reviewOf,
          skills: ['composition', ...(p.vocab || [])],
        })
    ),
    codeEx({
      slug: 'safe-pipe-challenge',
      title: 'Challenge: short-circuiting pipe',
      prompt: code`
        Export \`safePipe(...fns)\` returning a function of one value. Run the value through the functions
        left to right — but if the incoming value OR any step's result is \`null\` or \`undefined\`,
        stop immediately (later steps must NOT run) and return \`null\`.
        \`safePipe()(5)\` → \`5\` (no steps, value passes through).
      `,
      difficulty: 3,
      starter: 'export function safePipe(...fns) {\n  // your code here\n}\n',
      solution: code`
        export function safePipe(...fns) {
          return (x) => {
            let acc = x;
            for (const fn of fns) {
              if (acc === null || acc === undefined) return null;
              acc = fn(acc);
            }
            return acc === null || acc === undefined ? null : acc;
          };
        }
      `,
      tests: [
        { name: 'happy path pipes left to right', code: "assert.equal(typeof mod.safePipe, 'function', 'export safePipe'); assert.equal(mod.safePipe((s) => s.trim(), (s) => s.length)(' hi '), 2);" },
        { name: 'a null step result short-circuits', code: "const calls = []; const out = mod.safePipe((x) => { calls.push('a'); return null; }, (x) => { calls.push('b'); return x; })(1); assert.equal(out, null); assert.deepStrictEqual(calls, ['a'], 'steps after the null must not run');" },
        { name: 'undefined counts as missing too', code: 'assert.equal(mod.safePipe((x) => undefined, (x) => x + 1)(1), null);' },
        { name: 'nullish input runs nothing', code: 'const calls = []; assert.equal(mod.safePipe((x) => { calls.push(1); return x; })(null), null); assert.equal(calls.length, 0);' },
        { name: 'empty safePipe is identity', code: 'assert.equal(mod.safePipe()(5), 5);' },
      ],
      hints: [
        'Loop over fns with an accumulator, like pipe — but check the accumulator before each step.',
        'Check for BOTH null and undefined, and normalize the final answer to null.',
        'Return null the moment the check fails; the loop must not continue.',
      ],
      explanation:
        "This is the Maybe/Option pattern without the wrapper type: a lookup chain like find-user → get-address → get-city can fail at any link, and safePipe turns every failure into one uniform null instead of a TypeError three steps later. The short-circuit matters for more than correctness — later steps may be expensive or assume non-null input, so they must never run after a miss. Optional chaining (a?.b?.c) is this exact idea built into the language for property access.",
      skills: ['composition', 'higher-order-functions'],
    }),
  ]
);

// ---------- Lesson: record-transforms ----------

const recordTransformsLesson = lesson(
  'record-transforms',
  'Point-Free Record Transforms',
  `
## Pipelines over records

Most real pipeline data is an array of plain-object **records**. This lesson builds the standard record helpers — \`pick\`, \`omit\`, \`mapValues\`, \`evolve\` — as curried, configuration-first functions, then chains them **point-free**: definitions that never mention the data argument at all.

\`\`\`js
const pick = (keys) => (obj) => {
  const out = {};
  for (const k of keys) {
    if (k in obj) out[k] = obj[k];
  }
  return out;
};

const publicUser = pick(['id', 'name']);        // point-free definition
users.map(publicUser);                          // strips secrets from every record
\`\`\`

Line by line: \`pick\` takes the key list first (configuration) and the object last (data). It builds a NEW object, copying only the requested keys that actually exist — the input is never touched. \`publicUser\` is defined without ever naming a user: that is point-free style. Because every helper returns a fresh object and takes data last, they chain with \`pipe\` and slot into \`map\` directly.

The payoff shows up in API code: shaping a database row into a response is \`pipe(defaults(...), renameKeys(...), pick([...]))\` — three declarative lines instead of a hand-rolled loop per endpoint.

### Common mistakes

- Mutating the input (\`delete obj[k]\` for omit) instead of building a fresh object — callers still holding the record see it change under them.
- Over-using point-free style: \`pick(['id'])\` is clearer than an inline arrow, but contorting simple logic just to avoid naming an argument hurts readability. Use it where it reads better.
`,
  [
    quiz({
      slug: 'quiz-point-free',
      prompt: 'Which definition of `shout` is written point-free?',
      options: [
        '`const shout = pipe(trim, toUpper)` — built purely by combining functions',
        '`const shout = (s) => toUpper(trim(s))`',
        '`function shout(s) { return s.trim().toUpperCase(); }`',
        '`const shout = (s) => pipe(trim, toUpper)(s)`, since it is built with pipe',
      ],
      answer: 0,
      skills: ['composition'],
      explanation:
        'Point-free means the definition never names the data argument — the function is assembled entirely from other functions. The other three all declare an `s` parameter and thread it through by hand. Point-free definitions read as WHAT the transform is, not HOW the value moves.',
    }),
    outputEx({
      slug: 'output-record-pipeline',
      code: code`
        const pick = (keys) => (obj) => {
          const out = {};
          for (const k of keys) {
            if (k in obj) out[k] = obj[k];
          }
          return out;
        };
        const users = [
          { id: 1, name: 'Ada', password: 'x1' },
          { id: 2, name: 'Bo', password: 'x2' },
        ];
        const safe = users.map(pick(['id', 'name']));
        console.log(JSON.stringify(safe));
        console.log('original intact:', 'password' in users[0]);
      `,
      difficulty: 2,
      hints: ['pick copies only the listed keys into fresh objects; the originals keep every field.'],
      skills: ['composition', 'immutability', 'data-transformation'],
      explanation:
        "`pick(['id', 'name'])` is a configured unary transform, so `users.map(...)` applies it per record, producing new objects without the password field. The originals are untouched — `'password' in users[0]` is still true — because pick builds output objects instead of deleting from inputs.",
    }),
    ...variants(
      [
        {
          slug: 'pick',
          vocab: ['data-transformation'],
          title: 'pick',
          prompt: 'Export `pick(keys)` returning a transform: given an object, return a NEW object containing only the listed keys that exist on the input. Never modify the input.',
          starter: 'export function pick(keys) {\n  // return (obj) => new object\n}\n',
          sol: 'export function pick(keys) {\n  return (obj) => {\n    const out = {};\n    for (const k of keys) {\n      if (k in obj) out[k] = obj[k];\n    }\n    return out;\n  };\n}',
          tests: [
            { name: 'keeps only listed keys', code: "assert.equal(typeof mod.pick, 'function', 'export pick'); assert.deepStrictEqual(mod.pick(['a', 'c'])({ a: 1, b: 2, c: 3 }), { a: 1, c: 3 });" },
            { name: 'missing keys are skipped, not set to undefined', code: "const r = mod.pick(['a', 'z'])({ a: 1 }); assert.deepStrictEqual(r, { a: 1 }); assert.equal('z' in r, false, 'absent keys must not appear at all');" },
            { name: 'input object untouched', code: "const o = { a: 1, b: 2 }; mod.pick(['a'])(o); assert.deepStrictEqual(o, { a: 1, b: 2 });" },
          ],
          nudge: "Build a new object from the listed keys, and skip a key the input does not have.",
          hint: 'Loop the keys, copy a key only when `k in obj`.',
          why: "The `k in obj` guard is the subtle part: without it, picking an absent key would create a property explicitly set to undefined, which serializes differently and breaks 'key exists' checks downstream. Building a fresh object (rather than deleting from a copy) makes the no-mutation guarantee free.",
        },
        {
          slug: 'omit',
          vocab: ['data-transformation'],
          title: 'omit',
          prompt: 'Export `omit(keys)` returning a transform: given an object, return a NEW object with every key EXCEPT the listed ones. Never modify the input.',
          starter: 'export function omit(keys) {\n  // your code here\n}\n',
          sol: 'export function omit(keys) {\n  return (obj) => {\n    const out = {};\n    for (const k of Object.keys(obj)) {\n      if (!keys.includes(k)) out[k] = obj[k];\n    }\n    return out;\n  };\n}',
          tests: [
            { name: 'drops listed keys', code: "assert.equal(typeof mod.omit, 'function', 'export omit'); assert.deepStrictEqual(mod.omit(['password'])({ id: 1, password: 'x' }), { id: 1 });" },
            { name: 'omitting an absent key is harmless', code: "assert.deepStrictEqual(mod.omit(['nope'])({ a: 1 }), { a: 1 });" },
            { name: 'input object untouched', code: "const o = { id: 1, password: 'x' }; mod.omit(['password'])(o); assert.equal(o.password, 'x');" },
          ],
          nudge: "The opposite of pick: walk the object's own keys and leave out the listed ones.",
          hint: 'Loop Object.keys(obj) this time, copying keys NOT in the list.',
          why: 'Omit iterates the OBJECT keys while pick iterates the requested keys — the right loop direction follows from which set is authoritative. Omit is the safer default for stripping secrets when the record shape may grow: pick would silently drop new legitimate fields, omit only removes what you named.',
        },
        {
          slug: 'map-values',
          vocab: ['data-transformation'],
          title: 'mapValues',
          prompt: 'Export `mapValues(fn)` returning a transform: given an object, return a NEW object with the same keys where each value is replaced by `fn(value)`.',
          starter: 'export function mapValues(fn) {\n  // your code here\n}\n',
          sol: 'export function mapValues(fn) {\n  return (obj) => {\n    const out = {};\n    for (const k of Object.keys(obj)) {\n      out[k] = fn(obj[k]);\n    }\n    return out;\n  };\n}',
          tests: [
            { name: 'transforms every value', code: "assert.equal(typeof mod.mapValues, 'function', 'export mapValues'); assert.deepStrictEqual(mod.mapValues((n) => n * 2)({ a: 1, b: 2 }), { a: 2, b: 4 });" },
            { name: 'empty object → empty object', code: 'assert.deepStrictEqual(mod.mapValues((n) => n)({}), {});' },
            { name: 'input untouched', code: 'const o = { a: 1 }; mod.mapValues((n) => n + 1)(o); assert.equal(o.a, 1);' },
          ],
          nudge: "Keys stay the same; only each value goes through fn, in a new object.",
          hint: 'Object.keys, copy each key, but store fn(obj[k]).',
          why: "mapValues is map for objects: same keys, transformed values. Arrays got .map built in; plain objects never did, so every FP toolkit ships this three-liner. It pairs naturally with pick/omit — shape the keys, then normalize the values.",
        },
        {
          slug: 'rename-keys',
          vocab: ['data-transformation'],
          title: 'renameKeys',
          prompt: "Export `renameKeys(mapping)` returning a transform: for each key of the input object, if `mapping` has that key use `mapping[key]` as the new name, otherwise keep the old name. Values are unchanged; return a NEW object. `renameKeys({ user_id: 'userId' })({ user_id: 7, age: 30 })` → `{ userId: 7, age: 30 }`.",
          starter: 'export function renameKeys(mapping) {\n  // your code here\n}\n',
          sol: 'export function renameKeys(mapping) {\n  return (obj) => {\n    const out = {};\n    for (const k of Object.keys(obj)) {\n      const newKey = k in mapping ? mapping[k] : k;\n      out[newKey] = obj[k];\n    }\n    return out;\n  };\n}',
          tests: [
            { name: 'renames mapped keys', code: "assert.equal(typeof mod.renameKeys, 'function', 'export renameKeys'); assert.deepStrictEqual(mod.renameKeys({ user_id: 'userId' })({ user_id: 7, age: 30 }), { userId: 7, age: 30 });" },
            { name: 'renames several at once', code: "assert.deepStrictEqual(mod.renameKeys({ a: 'x', b: 'y' })({ a: 1, b: 2, c: 3 }), { x: 1, y: 2, c: 3 });" },
            { name: 'input untouched', code: "const o = { user_id: 7 }; mod.renameKeys({ user_id: 'userId' })(o); assert.deepStrictEqual(o, { user_id: 7 });" },
          ],
          nudge: "Values stay where they are; each key either gets its new name from mapping or keeps its own.",
          hint: 'Look each key up in the mapping with `k in mapping`; fall back to the key itself.',
          why: 'Key renaming is the bread and butter of boundary code — databases speak snake_case, JavaScript speaks camelCase, and renameKeys is the declarative bridge. Keeping unmapped keys as-is means one mapping object handles records that grow new fields without edits.',
        },
        {
          slug: 'with-defaults',
          vocab: ['data-transformation'],
          title: 'defaults',
          prompt: 'Export `defaults(defs)` returning a transform: return a NEW object with every key of the input, plus — for each key of `defs` NOT present on the input — the default value. Existing keys always win, even when their value is falsy.',
          starter: 'export function defaults(defs) {\n  // your code here\n}\n',
          sol: 'export function defaults(defs) {\n  return (obj) => {\n    const out = { ...obj };\n    for (const k of Object.keys(defs)) {\n      if (!(k in out)) out[k] = defs[k];\n    }\n    return out;\n  };\n}',
          tests: [
            { name: 'fills missing keys', code: "assert.equal(typeof mod.defaults, 'function', 'export defaults'); assert.deepStrictEqual(mod.defaults({ role: 'user', active: true })({ name: 'Ada' }), { name: 'Ada', role: 'user', active: true });" },
            { name: 'existing falsy values are kept', code: "assert.deepStrictEqual(mod.defaults({ count: 10 })({ count: 0 }), { count: 0 }, 'a present key must win even when falsy');" },
            { name: 'input untouched', code: "const o = { name: 'Ada' }; mod.defaults({ role: 'user' })(o); assert.equal('role' in o, false);" },
          ],
          nudge: "A key the input already has wins even when its value is falsy, so test whether the key exists, not its value.",
          hint: 'Spread the input into a copy first, then fill only keys that fail an `in` check.',
          why: "The falsy test is the trap this drill exists for: `out[k] = out[k] || defs[k]` would stomp a legitimate 0, '' or false. Presence (`k in out`) and truthiness are different questions, and defaults must ask the first one.",
        },
        {
          slug: 'evolve',
          vocab: ['data-transformation'],
          reviewOf: 'functional-patterns/composition/record-transforms/make-transform-challenge',
          title: 'evolve',
          prompt: code`
            Export \`evolve(transforms)\` returning a transform: for each key of the INPUT object,
            if \`transforms\` has a function under that key, the output gets \`transforms[key](value)\`;
            otherwise the value is copied as-is. Keys that exist only in \`transforms\` are ignored.
            \`evolve({ price: (n) => n * 2 })({ price: 10, name: 'tea' })\` → \`{ price: 20, name: 'tea' }\`.
          `,
          starter: 'export function evolve(transforms) {\n  // your code here\n}\n',
          sol: 'export function evolve(transforms) {\n  return (obj) => {\n    const out = {};\n    for (const k of Object.keys(obj)) {\n      out[k] = k in transforms ? transforms[k](obj[k]) : obj[k];\n    }\n    return out;\n  };\n}',
          tests: [
            { name: 'applies per-key transforms', code: "assert.equal(typeof mod.evolve, 'function', 'export evolve'); assert.deepStrictEqual(mod.evolve({ price: (n) => n * 2 })({ price: 10, name: 'tea' }), { price: 20, name: 'tea' });" },
            { name: 'several keys at once', code: "assert.deepStrictEqual(mod.evolve({ name: (s) => s.toUpperCase(), qty: (n) => n + 1 })({ name: 'tea', qty: 1, id: 9 }), { name: 'TEA', qty: 2, id: 9 });" },
            { name: 'transforms for absent keys are ignored', code: "assert.deepStrictEqual(mod.evolve({ nope: (n) => n * 100 })({ a: 1 }), { a: 1 });" },
            { name: 'input untouched', code: 'const o = { price: 10 }; mod.evolve({ price: (n) => n * 2 })(o); assert.equal(o.price, 10);' },
          ],
          nudge: "Walk the input's keys, not the transforms' keys, so keys that exist only in transforms never appear.",
          hint: 'Loop the OBJECT keys; consult transforms with `k in transforms` per key.',
          why: "Evolve is a declarative patch: the transforms object is a picture of which fields change and how, and everything else flows through. Iterating the input's keys (not the transforms') is what makes absent-key transforms harmless — you can share one evolve spec across records of slightly different shapes.",
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
          reviewOf: p.reviewOf,
          skills: ['composition', 'immutability', ...(p.vocab || [])],
        })
    ),
    codeEx({
      slug: 'make-transform-challenge',
      title: 'Challenge: declarative record transformer',
      prompt: code`
        Export \`makeTransform(spec)\` where \`spec\` may contain any of:
        - \`defaults\`: an object of fallback values for missing keys,
        - \`rename\`: an old-name → new-name mapping,
        - \`pick\`: an array of key names to keep.
        Return a transform that applies the present steps IN THAT ORDER (defaults, then rename, then pick)
        and returns a new object. Note: pick runs after rename, so it uses the NEW names.
        An empty spec returns a shallow copy of the input. Never modify the input.
      `,
      difficulty: 3,
      starter: 'export function makeTransform(spec) {\n  // defaults → rename → pick\n}\n',
      solution: code`
        export function makeTransform(spec) {
          return (obj) => {
            let out = { ...obj };
            if (spec.defaults) {
              for (const k of Object.keys(spec.defaults)) {
                if (!(k in out)) out[k] = spec.defaults[k];
              }
            }
            if (spec.rename) {
              const renamed = {};
              for (const k of Object.keys(out)) {
                const newKey = k in spec.rename ? spec.rename[k] : k;
                renamed[newKey] = out[k];
              }
              out = renamed;
            }
            if (spec.pick) {
              const picked = {};
              for (const k of spec.pick) {
                if (k in out) picked[k] = out[k];
              }
              out = picked;
            }
            return out;
          };
        }
      `,
      tests: [
        {
          name: 'applies all three steps in order',
          code: "assert.equal(typeof mod.makeTransform, 'function', 'export makeTransform'); const t = mod.makeTransform({ defaults: { role: 'user' }, rename: { user_id: 'userId' }, pick: ['userId', 'role'] }); assert.deepStrictEqual(t({ user_id: 7, password: 'x' }), { userId: 7, role: 'user' });",
        },
        {
          name: 'pick sees the renamed keys',
          code: "const t = mod.makeTransform({ rename: { id: 'userId' }, pick: ['userId'] }); assert.deepStrictEqual(t({ id: 1, extra: true }), { userId: 1 });",
        },
        {
          name: 'partial spec: only pick',
          code: "const t = mod.makeTransform({ pick: ['a'] }); assert.deepStrictEqual(t({ a: 1, b: 2 }), { a: 1 });",
        },
        {
          name: 'empty spec → shallow copy',
          code: 'const o = { a: 1 }; const r = mod.makeTransform({})(o); assert.deepStrictEqual(r, { a: 1 }); assert.notStrictEqual(r, o, "must be a copy, not the same object");',
        },
        {
          name: 'input never mutated',
          code: "const o = { user_id: 7 }; mod.makeTransform({ defaults: { role: 'u' }, rename: { user_id: 'userId' } })(o); assert.deepStrictEqual(o, { user_id: 7 });",
        },
      ],
      hints: [
        'Start from a shallow copy; apply each step only if the spec has it.',
        'Each step produces the input of the next — defaults first, pick last.',
        'For rename and pick, build a fresh object rather than deleting keys.',
      ],
      explanation:
        'This challenge turns the individual helpers into a tiny declarative engine: the spec is DATA describing a transform, which means it can live in a config file, be logged, or be built at runtime. The fixed defaults-rename-pick order is a real design decision — pick must run on the final key names or the spec author has to reason about intermediate states. DTO mappers and serializer layers in API frameworks are exactly this pattern grown up.',
      skills: ['composition', 'immutability', 'data-transformation'],
    }),
  ]
);

export default module_('composition', 'Composition & Point-Free Pipelines', [
  pipelineCombinatorsLesson,
  recordTransformsLesson,
]);
