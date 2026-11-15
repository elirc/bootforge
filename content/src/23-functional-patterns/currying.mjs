import { lesson, module_, codeEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: curry-by-hand ----------

const curryByHandLesson = lesson(
  'curry-by-hand',
  'Currying by Hand',
  `
## One argument at a time

A **curried** function takes its arguments one at a time, each call returning a new function that remembers everything so far and waits for the next piece:

\`\`\`js
const multiply = (a) => (b) => a * b;

const double = multiply(2);  // nothing multiplied yet — a function waiting for b
double(5);                   // 10
multiply(3)(4);              // 12 — both steps in one expression
\`\`\`

Line by line: \`multiply\` is an arrow returning another arrow. Calling \`multiply(2)\` runs only the OUTER arrow; it returns the inner \`(b) => a * b\` with \`a\` locked to 2 (a closure — you built these in Functions Deep Dive). \`double\` is that inner function, so \`double(5)\` finally computes \`2 * 5\`. The chained spelling \`multiply(3)(4)\` calls the outer arrow and immediately calls its result.

Why bother? Currying splits a function into a **configure step** and a **use step**. You pay for the configuration once (\`multiply(2)\`) and reuse the configured function everywhere — especially inside \`map\`, \`filter\`, and pipelines, which want functions of ONE argument.

### Common mistakes

- Calling a curried function with every argument at once: \`multiply(2, 5)\` does NOT multiply — the outer arrow takes one parameter, the extra \`5\` is silently ignored, and you get the inner function back.
- Writing the data parameter first. Put configuration first and data LAST, so the configured function slots straight into \`map(fn)\`.
`,
  [
    quiz({
      slug: 'quiz-curried-call',
      prompt: 'Given `const add = (a) => (b) => a + b;` — which expression evaluates to `3`?',
      options: ['`add(1, 2)`', '`add(1)(2)`', '`add(1 + 2)`', '`add[1](2)`'],
      answer: 1,
      skills: ['currying'],
      explanation:
        'A curried function takes one argument per call: `add(1)` returns the inner function with `a` fixed to 1, and the second call `(2)` supplies `b`. `add(1, 2)` ignores the 2 and returns a function, not a number.',
    }),
    quiz({
      slug: 'quiz-extra-arg-ignored',
      prompt: 'Still with `const add = (a) => (b) => a + b;` — what does `add(1, 2)` evaluate to?',
      options: [
        '`3`',
        'A function — the inner `(b) => a + b` with `a = 1`; the extra `2` is ignored',
        '`NaN`',
        'A TypeError is thrown',
      ],
      answer: 1,
      skills: ['currying'],
      explanation:
        'The outer arrow declares exactly one parameter, and JavaScript silently drops extra arguments. So `add(1, 2)` is just `add(1)`: a function waiting for `b`. This silent-function-instead-of-value result is the #1 currying bug to recognize.',
    }),
    outputEx({
      slug: 'output-curried-steps',
      code: code`
        const multiply = (a) => (b) => a * b;
        const double = multiply(2);
        console.log(typeof double);
        console.log(double(5));
        console.log(multiply(3)(4));
      `,
      skills: ['currying'],
      explanation:
        "The first call only configures: `multiply(2)` returns the inner function, so `typeof double` is 'function'. `double(5)` supplies `b` and computes 10. The chained `multiply(3)(4)` performs both steps in one expression, giving 12.",
    }),
    outputEx({
      slug: 'output-capture-config',
      code: code`
        const makeTag = (name) => (content) =>
          '<' + name + '>' + content + '</' + name + '>';
        const bold = makeTag('b');
        const item = makeTag('li');
        console.log(bold('hi'));
        console.log(item('one'));
        console.log(bold('again'));
      `,
      skills: ['currying', 'closures'],
      explanation:
        'Each call of `makeTag` creates an independent inner function with its own captured `name` — `bold` always wraps in `<b>`, `item` in `<li>`. Configured functions are reusable: `bold` works as many times as you like without reconfiguring.',
    }),
    ...variants(
      [
        {
          slug: 'curried-add3',
          vocab: ['closures'],
          title: 'Three-step addition',
          prompt:
            'Export `curriedAdd(a)` so that `curriedAdd(a)(b)(c)` returns `a + b + c` — three calls, one argument each.',
          starter: 'export function curriedAdd(a) {\n  // return a function that takes b, which returns a function that takes c\n}\n',
          sol: 'export function curriedAdd(a) {\n  return (b) => (c) => a + b + c;\n}',
          tests: [
            { name: 'curriedAdd(1)(2)(3) → 6', code: "assert.equal(typeof mod.curriedAdd, 'function', 'export curriedAdd'); assert.equal(mod.curriedAdd(1)(2)(3), 6);" },
            { name: 'partial reuse', code: 'const add10 = mod.curriedAdd(10); assert.equal(add10(5)(1), 16); assert.equal(add10(0)(0), 10);' },
          ],
          hint: 'Nest two arrows inside the function body: return (b) => (c) => ...',
          why: 'Each arrow closes over everything collected so far: the innermost body sees `a`, `b`, and `c` at once. Stopping after one call gives you a reusable partially-configured adder — the test holds `add10` and calls it twice.',
        },
        {
          slug: 'make-repeater',
          vocab: ['closures'],
          title: 'Configured repeater',
          prompt: "Export `repeatTimes(n)` so that `repeatTimes(n)(s)` returns the string `s` repeated `n` times. `repeatTimes(3)('ab')` → `'ababab'`.",
          starter: 'export function repeatTimes(n) {\n  // your code here\n}\n',
          sol: 'export function repeatTimes(n) {\n  return (s) => s.repeat(n);\n}',
          tests: [
            { name: "repeatTimes(3)('ab') → 'ababab'", code: "assert.equal(typeof mod.repeatTimes, 'function', 'export repeatTimes'); assert.equal(mod.repeatTimes(3)('ab'), 'ababab');" },
            { name: 'works in map', code: "const twice = mod.repeatTimes(2); assert.deepStrictEqual(['x', 'yo'].map(twice), ['xx', 'yoyo']);" },
            { name: 'zero repeats', code: "assert.equal(mod.repeatTimes(0)('hi'), '');" },
          ],
          nudge: "repeatTimes(n) must return a function; that inner function receives the string.",
          hint: 'Configuration (n) comes first; the string comes last so the result drops into map.',
          why: 'With the count configured first and the data last, `repeatTimes(2)` is a plain unary function — exactly the shape `map` wants, as the second test shows. Data-last ordering is the convention that makes curried helpers composable.',
        },
        {
          slug: 'make-between',
          vocab: ['closures'],
          title: 'Range predicate',
          prompt: 'Export `between(min)` so that `between(min)(max)(n)` returns `true` when `min <= n <= max` (inclusive on both ends).',
          starter: 'export function between(min) {\n  // two more arrows to go\n}\n',
          sol: 'export function between(min) {\n  return (max) => (n) => n >= min && n <= max;\n}',
          tests: [
            { name: 'inside the range', code: "assert.equal(typeof mod.between, 'function', 'export between'); assert.equal(mod.between(1)(10)(5), true);" },
            { name: 'boundaries are inclusive', code: 'const r = mod.between(1)(10); assert.equal(r(1), true); assert.equal(r(10), true);' },
            { name: 'outside is false', code: 'const r = mod.between(1)(10); assert.equal(r(0), false); assert.equal(r(11), false);' },
            { name: 'filters an array', code: 'assert.deepStrictEqual([0, 3, 7, 12].filter(mod.between(1)(10)), [3, 7]);' },
          ],
          nudge: "Each call takes one argument and returns the next function, until the last call returns the boolean.",
          hint: 'between returns (max) => (n) => a boolean comparing n against both bounds.',
          why: 'The two configuration steps (min, then max) produce a predicate of one number — which filter consumes directly in the last test. Each intermediate function is a real value you can name, store, and reuse.',
        },
        {
          slug: 'make-wrap',
          vocab: ['closures'],
          reviewOf: 'functional-patterns/currying/curry-by-hand/tag-challenge',
          title: 'Bracketing text',
          prompt: "Export `wrapWith(open)` so that `wrapWith(open)(close)(s)` returns `open + s + close`. Example: `wrapWith('[')(']')('hi')` → `'[hi]'`.",
          starter: 'export function wrapWith(open) {\n  // your code here\n}\n',
          sol: 'export function wrapWith(open) {\n  return (close) => (s) => open + s + close;\n}',
          tests: [
            { name: 'brackets', code: "assert.equal(typeof mod.wrapWith, 'function', 'export wrapWith'); assert.equal(mod.wrapWith('[')(']')('hi'), '[hi]');" },
            { name: 'reusable quoter', code: 'const q = mod.wrapWith(String.fromCharCode(34))(String.fromCharCode(34)); assert.equal(q(\'a\'), String.fromCharCode(34) + \'a\' + String.fromCharCode(34));' },
            { name: 'maps over words', code: "assert.deepStrictEqual(['a', 'b'].map(mod.wrapWith('<')('>')), ['<a>', '<b>']);" },
          ],
          nudge: "Three calls, three arguments: each function remembers what it was given and waits for the next one.",
          hint: 'Three nested arrows; the innermost concatenates open + s + close.',
          why: 'Both delimiters are captured before any text arrives, so one configured wrapper formats any number of strings. The map test shows the payoff: `wrapWith(open)(close)` is a ready-made unary transformer.',
        },
        {
          slug: 'make-prop-getter',
          vocab: ['closures'],
          title: 'Curried property access',
          prompt: "Export `prop(key)` so that `prop(key)(obj)` returns `obj[key]`. Example: `prop('id')({ id: 7 })` → `7`.",
          starter: 'export function prop(key) {\n  // your code here\n}\n',
          sol: 'export function prop(key) {\n  return (obj) => obj[key];\n}',
          tests: [
            { name: 'reads a property', code: "assert.equal(typeof mod.prop, 'function', 'export prop'); assert.equal(mod.prop('id')({ id: 7 }), 7);" },
            { name: 'plucks with map', code: "assert.deepStrictEqual([{ name: 'Ada' }, { name: 'Bo' }].map(mod.prop('name')), ['Ada', 'Bo']);" },
            { name: 'missing key → undefined', code: "assert.equal(mod.prop('nope')({}), undefined);" },
          ],
          nudge: "The key is known first and the object later, so return a function that takes the object.",
          hint: 'Configure the key first, take the object last.',
          why: "`prop('name')` turns a property NAME (data) into an accessor FUNCTION (behavior) — the bridge that lets plain records flow through function pipelines. `users.map(prop('name'))` reads better than an inline arrow and reuses one definition everywhere.",
        },
        {
          slug: 'make-divisible-by',
          vocab: ['closures'],
          title: 'Divisibility predicate',
          prompt: 'Export `divisibleBy(d)` so that `divisibleBy(d)(n)` returns `true` when `n` is evenly divisible by `d`.',
          starter: 'export function divisibleBy(d) {\n  // your code here\n}\n',
          sol: 'export function divisibleBy(d) {\n  return (n) => n % d === 0;\n}',
          tests: [
            { name: 'divisible', code: "assert.equal(typeof mod.divisibleBy, 'function', 'export divisibleBy'); assert.equal(mod.divisibleBy(3)(9), true);" },
            { name: 'not divisible', code: 'assert.equal(mod.divisibleBy(3)(10), false);' },
            { name: 'filters multiples', code: 'assert.deepStrictEqual([1, 2, 3, 4, 5, 6].filter(mod.divisibleBy(2)), [2, 4, 6]);' },
          ],
          nudge: "The inner function sees both d (through the closure) and n. What does evenly divisible mean in terms of a remainder?",
          hint: 'The remainder operator % against the captured divisor.',
          why: 'One definition produces an unlimited family of predicates: `divisibleBy(2)` is isEven, `divisibleBy(5)` checks for multiples of five. The divisor is configuration; the number being tested is data — config first, data last.',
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
          skills: ['currying', ...(p.vocab || [])],
        })
    ),
    codeEx({
      slug: 'tag-challenge',
      title: 'Challenge: curried HTML tag builder',
      prompt: code`
        Export \`tag(name)\` so that \`tag(name)(attrs)(content)\` builds an HTML-style string.
        \`attrs\` is a plain object; render each attribute as \` key="value"\` (leading space) in insertion order.
        Examples:
        - \`tag('p')({})('hey')\` → \`'<p>hey</p>'\`
        - \`tag('a')({ href: '#' })('go')\` → \`'<a href="#">go</a>'\`
      `,
      difficulty: 3,
      starter: 'export function tag(name) {\n  // tag(name)(attrs)(content)\n}\n',
      solution: code`
        export function tag(name) {
          return (attrs) => (content) => {
            const attrText = Object.entries(attrs)
              .map(([key, value]) => ' ' + key + '="' + value + '"')
              .join('');
            return '<' + name + attrText + '>' + content + '</' + name + '>';
          };
        }
      `,
      tests: [
        { name: 'no attributes', code: "assert.equal(typeof mod.tag, 'function', 'export tag'); assert.equal(mod.tag('p')({})('hey'), '<p>hey</p>');" },
        { name: 'one attribute', code: 'assert.equal(mod.tag(\'a\')({ href: \'#\' })(\'go\'), \'<a href="#">go</a>\');' },
        { name: 'two attributes in insertion order', code: 'assert.equal(mod.tag(\'img\')({ src: \'x.png\', alt: \'pic\' })(\'\'), \'<img src="x.png" alt="pic"></img>\');' },
        { name: 'partial reuse per level', code: "const link = mod.tag('a'); const home = link({ href: '/' }); assert.equal(home('Home'), '<a href=\"/\">Home</a>'); assert.equal(home('Start'), '<a href=\"/\">Start</a>'); assert.equal(link({ href: '/x' })('X'), '<a href=\"/x\">X</a>');" },
      ],
      hints: [
        'Three levels: name, then attrs, then content — each its own arrow.',
        'Object.entries(attrs) gives [key, value] pairs to format.',
        "Format each pair as ' ' + key + '=\"' + value + '\"' and join with ''.",
      ],
      explanation:
        'Every currying level is a reusable checkpoint: `tag(\'a\')` is "any anchor", `link({ href: \'/\' })` is "the home link awaiting its text", and the final call supplies content. The last test proves each configured level is independent — calling `home` twice or reconfiguring `link` never interferes, because every call created fresh closures.',
      skills: ['currying', 'closures'],
    }),
  ]
);

// ---------- Lesson: curry-and-partial ----------

const curryAndPartialLesson = lesson(
  'curry-and-partial',
  'curry2, curry3, partial and flip',
  `
## Transforming functions you already have

Writing curried arrows by hand is fine for new code, but most functions you meet are ordinary multi-argument ones. The fix is **adapter functions** that convert between the two shapes:

\`\`\`js
const curry2 = (fn) => (a) => (b) => fn(a, b);
const partial = (fn, ...preset) => (...rest) => fn(...preset, ...rest);

const sub = (a, b) => a - b;
const csub = curry2(sub);     // now callable as csub(10)(4)
csub(10)(4);                  // 6

const greet = (greeting, name) => greeting + ', ' + name + '!';
const hello = partial(greet, 'Hello');
hello('Ada');                 // 'Hello, Ada!'
\`\`\`

Line by line: \`curry2\` takes a binary function and returns nested unary arrows whose innermost body finally calls \`fn(a, b)\` — it restructures HOW arguments arrive without touching what the function does. \`partial\` is looser: it presets any number of leading arguments **right now** (\`...preset\` is captured when you call \`partial\`) and forwards whatever arrives later after them.

The two are often confused. **Currying** restructures a function into a chain of single-argument calls. **Partial application** fixes some arguments of an ordinary function and leaves it ordinary. \`curry2(sub)(10)\` and \`partial(sub, 10)\` produce equivalent one-argument functions by different routes.

### Common mistakes

- Expecting \`partial\` to re-read variables later: preset values are evaluated once, at the moment \`partial(...)\` runs.
- Passing a multi-argument callback where one argument is expected: \`['1','2','3'].map(parseInt)\` breaks because map also passes the index — the \`unary\` adapter below is the standard fix.
`,
  [
    quiz({
      slug: 'quiz-curry-vs-partial',
      prompt: 'What is the difference between currying and partial application?',
      options: [
        'They are the same thing with different names',
        'Currying turns a function into a chain of one-argument calls; partial application presets some arguments',
        'Partial application always runs the function immediately',
        'Currying only works on functions with exactly two arguments, while partial application works on any function',
      ],
      answer: 1,
      skills: ['currying', 'partial-application'],
      explanation:
        'Currying changes the SHAPE of a function (one argument per call, all the way down); partial application keeps the shape and just fills in some leading arguments early. Both produce a "configured, waiting" function — which is why they are so often mixed up.',
    }),
    quiz({
      slug: 'quiz-preset-capture',
      prompt: `Using the \`partial\` from this lesson:

\`\`\`js
let greeting = 'Hi';
const greet = (g, name) => g + ', ' + name + '!';
const hey = partial(greet, greeting);
greeting = 'Yo';
\`\`\`

What does \`hey('Ada')\` return?`,
      options: ["`'Hi, Ada!'` — preset arguments are evaluated when partial() is called", "`'Yo, Ada!'` — presets track the variable's latest value at each call", "`'undefined, Ada!'`", 'It throws a ReferenceError'],
      answer: 0,
      skills: ['partial-application'],
      explanation:
        "Arguments are passed by value: `partial(greet, greeting)` reads `greeting` ONCE, at that moment, and stores the string 'Hi' in its closure. Reassigning the outer variable later cannot reach into that captured argument list — unlike a closure over the variable itself, which would see the update.",
    }),
    outputEx({
      slug: 'output-partial',
      code: code`
        const partial = (fn, ...preset) => (...rest) => fn(...preset, ...rest);
        const greet = (greeting, name) => greeting + ', ' + name + '!';
        const hello = partial(greet, 'Hello');
        console.log(hello('Ada'));
        console.log(hello('Grace'));
        console.log(greet('Hi', 'Bob'));
      `,
      difficulty: 2,
      hints: ['hello has the first argument locked in; greet is still usable directly.'],
      skills: ['partial-application'],
      explanation:
        "`partial` captures 'Hello' in `preset` and returns a function that prepends it to each call's arguments. `hello('Ada')` therefore runs `greet('Hello', 'Ada')`. The original `greet` is untouched — partials are new functions, not modifications.",
    }),
    ...variants(
      [
        {
          slug: 'curry2',
          vocab: ['higher-order-functions'],
          title: 'curry2',
          prompt: 'Export `curry2(fn)` that converts a two-argument function into its curried form: `curry2(fn)(a)(b)` must equal `fn(a, b)`.',
          starter: 'export function curry2(fn) {\n  // your code here\n}\n',
          sol: 'export function curry2(fn) {\n  return (a) => (b) => fn(a, b);\n}',
          tests: [
            { name: 'curried subtraction', code: "assert.equal(typeof mod.curry2, 'function', 'export curry2'); assert.equal(mod.curry2((a, b) => a - b)(10)(4), 6);" },
            { name: 'first step is reusable', code: 'const from100 = mod.curry2((a, b) => a - b)(100); assert.equal(from100(30), 70); assert.equal(from100(1), 99);' },
            { name: 'argument order preserved', code: "assert.equal(mod.curry2((a, b) => a + b)('x')('y'), 'xy');" },
          ],
          nudge: "The curried form takes one argument per call and only calls fn once it has both.",
          hint: 'Return (a) => (b) => fn(a, b) — the adapter never computes anything itself.',
          why: 'curry2 is a pure adapter: it collects `a`, then `b`, then delegates to the original function with both. The middle test shows the practical win — `from100` is a configured function you created WITHOUT writing a new curried definition by hand.',
          skills: ['currying'],
        },
        {
          slug: 'curry3',
          vocab: ['higher-order-functions'],
          title: 'curry3',
          prompt: 'Export `curry3(fn)` converting a three-argument function so that `curry3(fn)(a)(b)(c)` equals `fn(a, b, c)`.',
          starter: 'export function curry3(fn) {\n  // your code here\n}\n',
          sol: 'export function curry3(fn) {\n  return (a) => (b) => (c) => fn(a, b, c);\n}',
          tests: [
            { name: 'curried clamp', code: "assert.equal(typeof mod.curry3, 'function', 'export curry3'); const clamp = mod.curry3((min, max, n) => Math.min(Math.max(n, min), max)); assert.equal(clamp(0)(10)(15), 10);" },
            { name: 'clamps low and passes middle', code: 'const clamp = mod.curry3((min, max, n) => Math.min(Math.max(n, min), max)); assert.equal(clamp(0)(10)(-3), 0); assert.equal(clamp(0)(10)(7), 7);' },
            { name: 'two-step configuration maps', code: 'const clamp01to10 = mod.curry3((min, max, n) => Math.min(Math.max(n, min), max))(1)(10); assert.deepStrictEqual([0, 5, 99].map(clamp01to10), [1, 5, 10]);' },
          ],
          nudge: "Same idea as curry2, with one more nested function before fn is called.",
          hint: 'One more nesting level than curry2.',
          why: 'Three nested arrows collect three arguments across three calls. The map test is the whole point: `clamp(1)(10)` yields a unary clamper ready for array work — the original 3-argument clamp never could have been passed to map directly.',
          skills: ['currying'],
        },
        {
          slug: 'uncurry2',
          vocab: ['higher-order-functions'],
          title: 'uncurry2',
          prompt: 'Export `uncurry2(fn)` — the reverse adapter: given a CURRIED function `fn(a)(b)`, return an ordinary two-argument function `(a, b) => fn(a)(b)`.',
          starter: 'export function uncurry2(fn) {\n  // your code here\n}\n',
          sol: 'export function uncurry2(fn) {\n  return (a, b) => fn(a)(b);\n}',
          tests: [
            { name: 'flattens a curried add', code: "assert.equal(typeof mod.uncurry2, 'function', 'export uncurry2'); assert.equal(mod.uncurry2((a) => (b) => a + b)(2, 3), 5);" },
            { name: 'usable where two args are supplied together', code: 'const pow = mod.uncurry2((base) => (exp) => Math.pow(base, exp)); assert.deepStrictEqual([[2, 3], [10, 2]].map(([a, b]) => pow(a, b)), [8, 100]);' },
            { name: 'calls fn(a) first, then its result with b', code: "const calls = []; const f = mod.uncurry2((a) => { calls.push('a:' + a); return (b) => { calls.push('b:' + b); return a * 10 + b; }; }); assert.equal(f(4, 2), 42); assert.deepStrictEqual(calls, ['a:4', 'b:2']);" },
          ],
          nudge: "This goes the other way from curry2: accept both arguments at once and feed them in one at a time.",
          hint: 'Take (a, b) together, make the two calls fn(a)(b) yourself.',
          why: 'Adapters go both directions: uncurry2 wraps the two-step calling convention back into one familiar call. APIs sometimes hand you curried functions (or you built one); uncurrying lets code that supplies both arguments at once keep its natural shape.',
          skills: ['currying'],
        },
        {
          slug: 'partial',
          vocab: ['higher-order-functions'],
          reviewOf: 'functional-patterns/currying/curry-and-partial/curry-n-challenge',
          title: 'partial',
          prompt: 'Export `partial(fn, ...preset)` returning a new function that calls `fn` with the preset arguments first, followed by any arguments given later.',
          starter: 'export function partial(fn, ...preset) {\n  // your code here\n}\n',
          sol: 'export function partial(fn, ...preset) {\n  return (...rest) => fn(...preset, ...rest);\n}',
          tests: [
            { name: 'presets the greeting', code: "assert.equal(typeof mod.partial, 'function', 'export partial'); const greet = (g, name) => g + ', ' + name + '!'; const hello = mod.partial(greet, 'Hello'); assert.equal(hello('Ada'), 'Hello, Ada!'); assert.equal(hello('Bo'), 'Hello, Bo!');" },
            { name: 'presets two of three', code: "const join3 = (a, b, c) => a + '-' + b + '-' + c; assert.equal(mod.partial(join3, 'x', 'y')('z'), 'x-y-z');" },
            { name: 'no presets → plain wrapper', code: 'assert.equal(mod.partial((n) => n * 2)(4), 8);' },
          ],
          nudge: "Some arguments are known now and the rest arrive later; fn must get them all, presets first.",
          hint: 'Rest-collect the presets now, rest-collect the rest later, spread both into fn in order.',
          why: 'Two rest/spread pairs do all the work: `preset` is captured at configuration time, `rest` arrives at call time, and the spread concatenates them in order. Unlike curry2, partial handles ANY number of preset and remaining arguments.',
          skills: ['partial-application'],
        },
        {
          slug: 'partial-right',
          vocab: ['higher-order-functions'],
          title: 'partialRight',
          prompt: 'Export `partialRight(fn, ...preset)` — like partial, but the preset arguments go AFTER the call-time arguments: `partialRight(join3, \'y\', \'z\')(\'x\')` calls `join3(\'x\', \'y\', \'z\')`.',
          starter: 'export function partialRight(fn, ...preset) {\n  // your code here\n}\n',
          sol: 'export function partialRight(fn, ...preset) {\n  return (...rest) => fn(...rest, ...preset);\n}',
          tests: [
            { name: 'presets trailing args', code: "assert.equal(typeof mod.partialRight, 'function', 'export partialRight'); const join3 = (a, b, c) => a + '-' + b + '-' + c; assert.equal(mod.partialRight(join3, 'y', 'z')('x'), 'x-y-z');" },
            { name: 'unit suffixer', code: "const addUnit = mod.partialRight((value, unit) => value + unit, 'px'); assert.equal(addUnit(12), '12px'); assert.equal(addUnit(0), '0px');" },
          ],
          hint: 'Identical to partial with the spread order flipped: fn(...rest, ...preset).',
          why: 'Which side you preset depends on the target function’s parameter order. Here the varying value comes first and the fixed unit last, so partialRight fits; the one-character difference from partial (spread order) decides which arguments get locked.',
          skills: ['partial-application'],
        },
        {
          slug: 'unary',
          vocab: ['higher-order-functions'],
          title: 'The unary adapter',
          prompt:
            'Export `unary(fn)` returning a function that passes along ONLY its first argument. Classic use: `[\'1\', \'2\', \'3\'].map(parseInt)` is broken because map also passes the index — `map(unary(parseInt))` fixes it.',
          starter: 'export function unary(fn) {\n  // your code here\n}\n',
          sol: 'export function unary(fn) {\n  return (x) => fn(x);\n}',
          tests: [
            { name: 'fixes map(parseInt)', code: "assert.equal(typeof mod.unary, 'function', 'export unary'); assert.deepStrictEqual(['1', '2', '3'].map(mod.unary(parseInt)), [1, 2, 3]);" },
            { name: 'extra args never reach fn', code: "let seen = -1; const probe = mod.unary((...args) => { seen = args.length; return args[0]; }); probe('a', 'b', 'c'); assert.equal(seen, 1, 'only the first argument may be forwarded');" },
            { name: 'forwards the first argument and returns the result', code: "const f = mod.unary((x, y) => [x, y]); assert.deepStrictEqual(f('only', 'extra'), ['only', undefined]); assert.equal(mod.unary((s) => s.toUpperCase())('ok'), 'OK');" },
          ],
          nudge: "Whatever the caller passes, fn must see exactly one argument.",
          hint: 'The wrapper declares one parameter and forwards exactly that.',
          why: "`map` calls its callback with (element, index, array); `parseInt` treats a second argument as a radix, so index 1 parses '2' in base 1 → NaN. `unary` is an arity adapter: it narrows any function to one argument, immunizing it against hosts that pass extras.",
          skills: ['partial-application'],
        },
        {
          slug: 'flip-curried',
          vocab: ['higher-order-functions'],
          title: 'Flip a curried function',
          prompt: 'Export `flipC(fn)` for CURRIED two-step functions: `flipC(fn)(a)(b)` must equal `fn(b)(a)`. (The uncurried version, swapArgs, was built in Functions Deep Dive.)',
          starter: 'export function flipC(fn) {\n  // your code here\n}\n',
          sol: 'export function flipC(fn) {\n  return (a) => (b) => fn(b)(a);\n}',
          tests: [
            { name: 'flips curried division', code: "assert.equal(typeof mod.flipC, 'function', 'export flipC'); const divide = (a) => (b) => a / b; assert.equal(divide(10)(2), 5); assert.equal(mod.flipC(divide)(10)(2), 0.2);" },
            { name: 'flips curried concat', code: "assert.equal(mod.flipC((a) => (b) => a + b)('a')('b'), 'ba');" },
            { name: 'fn receives b first, then a', code: "const calls = []; const fn = (x) => { calls.push(x); return (y) => x + '/' + y; }; const g = mod.flipC(fn)('a'); assert.deepStrictEqual(calls, [], 'fn cannot be called before b arrives'); assert.equal(g('b'), 'b/a'); assert.deepStrictEqual(calls, ['b']);" },
          ],
          nudge: "You still take a and then b one call at a time; only the order they reach fn changes.",
          hint: 'Collect a then b as usual, but call fn with them in the other order: fn(b)(a).',
          why: "Curried utilities fix their FIRST argument first — if a library curried `divide(numerator)(denominator)` but you want to configure the denominator, flipC reverses the configuration order without rewriting the function: `flipC(divide)(10)` is 'divide things BY 10'.",
          skills: ['currying'],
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
          skills: [...p.skills, ...(p.vocab || [])],
        })
    ),
    codeEx({
      slug: 'curry-n-challenge',
      title: 'Challenge: auto-curry',
      prompt: code`
        Export \`curryN(fn, n)\`: the returned function collects arguments across ANY mix of calls —
        \`curryN(f, 3)(1)(2)(3)\`, \`curryN(f, 3)(1, 2)(3)\`, and \`curryN(f, 3)(1, 2, 3)\` all work.
        As soon as at least \`n\` arguments have been collected, call \`fn\` with the first \`n\` of them and return the result; until then, return a function awaiting more.
      `,
      difficulty: 3,
      starter: 'export function curryN(fn, n) {\n  // your code here\n}\n',
      solution: code`
        export function curryN(fn, n) {
          return function collect(...args) {
            if (args.length >= n) return fn(...args.slice(0, n));
            return (...more) => collect(...args, ...more);
          };
        }
      `,
      tests: [
        { name: 'one at a time', code: "assert.equal(typeof mod.curryN, 'function', 'export curryN'); const add3 = (a, b, c) => a + b + c; assert.equal(mod.curryN(add3, 3)(1)(2)(3), 6);" },
        { name: 'two then one', code: 'const add3 = (a, b, c) => a + b + c; assert.equal(mod.curryN(add3, 3)(1, 2)(3), 6);' },
        { name: 'one then two', code: 'const add3 = (a, b, c) => a + b + c; assert.equal(mod.curryN(add3, 3)(1)(2, 3), 6);' },
        { name: 'all at once, extras ignored', code: 'const add3 = (a, b, c) => a + b + c; assert.equal(mod.curryN(add3, 3)(1, 2, 3), 6); assert.equal(mod.curryN(add3, 3)(1, 2, 3, 99), 6);' },
        { name: 'intermediate steps are reusable', code: 'const add3 = (a, b, c) => a + b + c; const step = mod.curryN(add3, 3)(10); assert.equal(step(1)(2), 13); assert.equal(step(5, 5), 20);' },
      ],
      hints: [
        'Write a named inner function that takes ...args and checks args.length against n.',
        'When short, return (...more) => collect(...args, ...more) — accumulate and recurse.',
        'When you have enough, call fn with args.slice(0, n) to drop extras.',
      ],
      explanation:
        'This is how Ramda and lodash/fp curry works: a collector function recurses with the accumulated argument list until the target arity is reached. Each partial call builds a NEW closure over the args gathered so far, which is why `step` in the last test can branch into independent continuations — nothing is shared or mutated between them.',
      skills: ['currying', 'partial-application', 'higher-order-functions'],
    }),
  ]
);

// ---------- Lesson: configurable-tools ----------

const configurableToolsLesson = lesson(
  'configurable-tools',
  'Configurable Validators & Formatters',
  `
## Curried pieces, assembled into tools

Currying earns its keep when you build families of small, configured functions and assemble them. The convention that makes this work: **configuration first, data last**, and a consistent return contract. For validators we use: return \`null\` when the value is fine, or a human-readable message string when it is not.

\`\`\`js
const minLength = (n) => (s) =>
  s.length >= n ? null : 'must be at least ' + n + ' characters';

const usernameRule = minLength(3);
usernameRule('ada');   // null  (ok)
usernameRule('ab');    // 'must be at least 3 characters'
\`\`\`

Line by line: \`minLength\` is a **rule factory** — \`n\` is configuration, captured once. The returned rule takes only the value, so it can be stored in arrays, passed around, and combined with other rules that share the same contract. \`usernameRule\` is a concrete, reusable rule; calling it is cheap and pure.

The same shape works for formatters: \`currency('$')\` returns a cents-to-string formatter; \`padLeftWith('0', 2)\` returns a zero-padder. Because every configured tool is a plain unary function, they all drop into \`map\`, \`filter\`, and the pipelines of the next module.

### Common mistakes

- Returning \`true\`/\`false\` from validators, losing the message a user needs. The \`null\`-or-message contract keeps "valid" and "why not" in one call.
- Hard-coding the configuration inside the function body — then you need a copy per variation instead of one factory.
`,
  [
    quiz({
      slug: 'quiz-data-last',
      prompt: 'Why do curried utilities put the DATA argument last (e.g. `minLength(3)(value)` rather than `minLength(value)(3)`)?',
      options: [
        'It is required by the JavaScript engine',
        'So the configured function takes only the data: the one-argument shape map, filter and pipelines expect',
        'Because data arguments are larger in memory, so passing them last lets the engine avoid copying them twice',
        'To make the function run faster',
      ],
      answer: 1,
      skills: ['currying'],
      explanation:
        'Configuration-first means that after the config calls, what remains is a clean unary function of the data. `values.filter(minLength(3))` works directly; data-first currying would leave you a function configured by DATA, which is useless for reuse.',
    }),
    outputEx({
      slug: 'output-validator-demo',
      code: code`
        const minLength = (n) => (s) => s.length >= n;
        const startsWith = (prefix) => (s) => s.startsWith(prefix);
        const names = ['ada', 'bo', 'grace', 'al'];
        console.log(names.filter(minLength(3)).join(','));
        console.log(names.filter(startsWith('a')).join(','));
      `,
      skills: ['currying'],
      explanation:
        "`minLength(3)` and `startsWith('a')` are configured predicates built on the spot and handed straight to filter. The first keeps names with 3+ characters ('ada', 'grace'); the second keeps names starting with 'a' ('ada', 'al'). No intermediate variables needed — configuration happens inline.",
    }),
    ...variants(
      [
        {
          slug: 'rule-min-length',
          vocab: ['crud-validation'],
          title: 'Rule: minimum length',
          prompt:
            "Export `minLength(n)` returning a rule: given a string, return `null` when its length is at least `n`, otherwise return the message `'must be at least ' + n + ' characters'`.",
          starter: 'export function minLength(n) {\n  // return a rule function\n}\n',
          sol: "export function minLength(n) {\n  return (s) => (s.length >= n ? null : 'must be at least ' + n + ' characters');\n}",
          tests: [
            { name: 'long enough → null', code: "assert.equal(typeof mod.minLength, 'function', 'export minLength'); assert.equal(mod.minLength(3)('ada'), null);" },
            { name: 'too short → message', code: "assert.equal(mod.minLength(3)('ab'), 'must be at least 3 characters');" },
            { name: 'boundary is inclusive', code: "assert.equal(mod.minLength(2)('ab'), null);" },
          ],
          nudge: "minLength(n) returns the rule; the rule takes the string and returns null or a message.",
          hint: 'Ternary: length ok → null, otherwise build the message with the captured n.',
          why: 'The captured `n` appears in both the check AND the message, so configuration happens exactly once. Returning null-or-message (instead of a boolean) means a form library can show the reason without a second lookup.',
        },
        {
          slug: 'rule-one-of',
          vocab: ['crud-validation'],
          title: 'Rule: allowed values',
          prompt:
            "Export `oneOf(allowed)` (an array) returning a rule: `null` when the value is in `allowed`, otherwise `'must be one of: ' + allowed.join(', ')`.",
          starter: 'export function oneOf(allowed) {\n  // your code here\n}\n',
          sol: "export function oneOf(allowed) {\n  return (v) => (allowed.includes(v) ? null : 'must be one of: ' + allowed.join(', '));\n}",
          tests: [
            { name: 'allowed value → null', code: "assert.equal(typeof mod.oneOf, 'function', 'export oneOf'); assert.equal(mod.oneOf(['red', 'green'])('red'), null);" },
            { name: 'other value → message', code: "assert.equal(mod.oneOf(['red', 'green'])('blue'), 'must be one of: red, green');" },
            { name: 'strict comparison; the message lists every allowed value', code: "const rule = mod.oneOf([1, 2, 3]); assert.equal(rule(2), null); assert.equal(rule('2'), 'must be one of: 1, 2, 3'); assert.equal(mod.oneOf(['a'])('b'), 'must be one of: a');" },
          ],
          nudge: "The rule needs the allowed list for both the check and the message, and the closure gives it both.",
          hint: 'includes() for the check; join(", ") for the message.',
          why: 'The allowed list is captured by the closure, so the rule carries its own documentation — the error message is derived from the same array that does the checking, and the two can never drift apart.',
        },
        {
          slug: 'rule-in-range',
          vocab: ['crud-validation'],
          title: 'Rule: numeric range',
          prompt:
            "Export `inRange(min, max)` returning a rule for numbers: `null` when `min <= n <= max`, otherwise `'must be between ' + min + ' and ' + max`.",
          starter: 'export function inRange(min, max) {\n  // your code here\n}\n',
          sol: "export function inRange(min, max) {\n  return (n) => (n >= min && n <= max ? null : 'must be between ' + min + ' and ' + max);\n}",
          tests: [
            { name: 'inside → null', code: "assert.equal(typeof mod.inRange, 'function', 'export inRange'); assert.equal(mod.inRange(1, 10)(5), null);" },
            { name: 'outside → message', code: "assert.equal(mod.inRange(1, 10)(11), 'must be between 1 and 10');" },
            { name: 'boundaries pass', code: 'assert.equal(mod.inRange(1, 10)(1), null); assert.equal(mod.inRange(1, 10)(10), null);' },
          ],
          nudge: "Both bounds arrive in the configuring call; the returned rule takes the number.",
          hint: 'Two bounds in one config call — currying does not require one argument per call for configuration.',
          why: 'Configuration can take several values at once (min AND max); what matters is that the DATA still arrives last, alone. This two-then-one shape (config pair, then value) is the most common real-world currying layout.',
        },
        {
          slug: 'fmt-currency',
          vocab: ['closures'],
          title: 'Formatter: currency',
          prompt:
            "Export `currency(symbol)` returning a formatter: given an integer amount in cents, return the symbol followed by the amount in whole units with two decimals. `currency('$')(1999)` → `'$19.99'`.",
          starter: 'export function currency(symbol) {\n  // your code here\n}\n',
          sol: 'export function currency(symbol) {\n  return (cents) => symbol + (cents / 100).toFixed(2);\n}',
          tests: [
            { name: 'dollars', code: "assert.equal(typeof mod.currency, 'function', 'export currency'); assert.equal(mod.currency('$')(1999), '$19.99');" },
            { name: 'round amount keeps two decimals', code: "assert.equal(mod.currency('€')(500), '€5.00');" },
            { name: 'maps over a price list', code: "assert.deepStrictEqual([100, 250].map(mod.currency('£')), ['£1.00', '£2.50']);" },
          ],
          nudge: "Cents to whole units is a division by 100, and the output always shows two decimals.",
          hint: 'Divide by 100 and use toFixed(2); the symbol is already captured.',
          why: 'The symbol is presentation configuration, the cents are data — splitting them means one formatter definition serves every locale the app supports. toFixed(2) guarantees the trailing zeros a currency display needs.',
        },
        {
          slug: 'fmt-pad',
          vocab: ['closures'],
          title: 'Formatter: left pad',
          prompt:
            "Export `padLeftWith(ch, width)` returning a formatter that left-pads the INPUT STRING to `width` using `ch`. `padLeftWith('0', 3)('7')` → `'007'`.",
          starter: 'export function padLeftWith(ch, width) {\n  // your code here\n}\n',
          sol: 'export function padLeftWith(ch, width) {\n  return (s) => s.padStart(width, ch);\n}',
          tests: [
            { name: 'zero-pads', code: "assert.equal(typeof mod.padLeftWith, 'function', 'export padLeftWith'); assert.equal(mod.padLeftWith('0', 3)('7'), '007');" },
            { name: 'already wide enough → unchanged', code: "assert.equal(mod.padLeftWith('0', 3)('1234'), '1234');" },
            { name: 'maps over ids', code: "assert.deepStrictEqual(['1', '42'].map(mod.padLeftWith(' ', 4)), ['   1', '  42']);" },
          ],
          nudge: "Configure the fill character and width once; the returned formatter pads whatever string it gets.",
          hint: 'String.prototype.padStart(width, ch) does the padding.',
          why: 'padStart never truncates — strings already at or past the width pass through, which the second test pins down. Configured padders shine in table/report rendering where every column has its own width and fill character.',
        },
        {
          slug: 'fmt-truncate',
          vocab: ['closures'],
          title: 'Formatter: truncate',
          prompt:
            "Export `truncate(max)` returning a formatter: strings of length `max` or less pass through unchanged; longer strings become the first `max` characters followed by `'...'`. `truncate(5)('hello world')` → `'hello...'`.",
          starter: 'export function truncate(max) {\n  // your code here\n}\n',
          sol: "export function truncate(max) {\n  return (s) => (s.length <= max ? s : s.slice(0, max) + '...');\n}",
          tests: [
            { name: 'long string truncated', code: "assert.equal(typeof mod.truncate, 'function', 'export truncate'); assert.equal(mod.truncate(5)('hello world'), 'hello...');" },
            { name: 'short string unchanged', code: "assert.equal(mod.truncate(5)('hey'), 'hey');" },
            { name: 'exact length unchanged', code: "assert.equal(mod.truncate(5)('hello'), 'hello');" },
          ],
          nudge: "Strings at or under the limit come back unchanged; only longer ones are cut and get '...'.",
          hint: 'Compare length to max first; only slice when strictly longer.',
          why: "The exact-length case matters: truncating 'hello' at max 5 must NOT add dots, because nothing was removed. Checking `length <= max` before slicing encodes that rule; a naive unconditional slice-and-append would mangle boundary inputs.",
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
          skills: ['currying', ...(p.vocab || [])],
        })
    ),
    codeEx({
      slug: 'all-errors',
      title: 'Combine rules: report every failure',
      prompt: code`
        Rules from this lesson take one value and return \`null\` or a message string.
        Export \`allErrors(...rules)\` returning ONE combined check for a single value: it runs EVERY rule
        (no stopping at the first failure) and returns the array of all non-null messages, in rule order.
        An empty array means the value passed. A password field typically shows its whole checklist this way.
      `,
      difficulty: 2,
      starter: 'export function allErrors(...rules) {\n  // return (value) => array of messages\n}\n',
      solution: code`
        export function allErrors(...rules) {
          return (value) => {
            const messages = [];
            for (const rule of rules) {
              const message = rule(value);
              if (message !== null) messages.push(message);
            }
            return messages;
          };
        }
      `,
      tests: [
        { name: 'passing value → empty array', code: "assert.equal(typeof mod.allErrors, 'function', 'export allErrors'); const check = mod.allErrors((s) => (s.length >= 3 ? null : 'too short')); assert.deepStrictEqual(check('abcd'), []);" },
        { name: 'collects every failing message in rule order', code: "const check = mod.allErrors((s) => (s.length >= 8 ? null : 'at least 8 characters'), (s) => (/[0-9]/.test(s) ? null : 'needs a digit'), (s) => (/[A-Z]/.test(s) ? null : 'needs an uppercase letter')); assert.deepStrictEqual(check('abc'), ['at least 8 characters', 'needs a digit', 'needs an uppercase letter']); assert.deepStrictEqual(check('abcdefgh1'), ['needs an uppercase letter']);" },
        { name: 'does not stop after the first failure', code: "let runs = 0; const failing = (v) => { runs += 1; return 'bad'; }; const check = mod.allErrors(failing, failing, failing); assert.deepStrictEqual(check('x'), ['bad', 'bad', 'bad']); assert.equal(runs, 3, 'every rule must run');" },
        { name: 'no rules → always passes', code: "assert.deepStrictEqual(mod.allErrors()('anything'), []);" },
        { name: 'combined check is reusable', code: "const check = mod.allErrors((n) => (n > 0 ? null : 'must be positive')); assert.deepStrictEqual(check(-1), ['must be positive']); assert.deepStrictEqual(check(5), []); assert.deepStrictEqual(check(0), ['must be positive']);" },
      ],
      hints: [
        'The rules are captured once; the returned function receives the value.',
        'Loop over every rule and push each non-null result into a fresh array — create the array INSIDE the returned function.',
        'Do not break on a failure: the point is the full list of messages.',
      ],
      explanation:
        'Rules that share the null-or-message contract compose without knowing about each other, so the combinator can pick a reporting POLICY: this one reports everything, while a form validator might stop at the first failure per field. Building the messages array inside the returned function matters — an array created once in the outer scope would leak messages from one call into the next.',
      skills: ['currying', 'crud-validation'],
      reviewOf: 'functional-patterns/currying/configurable-tools/make-validator-challenge',
    }),
    codeEx({
      slug: 'make-validator-challenge',
      title: 'Challenge: assemble a validator',
      prompt: code`
        Export \`makeValidator(rules)\` where \`rules\` maps field names to ARRAYS of rule functions
        (each rule takes the field's value and returns \`null\` or a message string).
        Return a function that takes an object and returns \`{ valid, errors }\`:
        - \`errors\` contains, for each failing field, the FIRST failing rule's message (passing fields are omitted entirely);
        - \`valid\` is \`true\` exactly when \`errors\` is empty.
      `,
      difficulty: 3,
      starter: 'export function makeValidator(rules) {\n  // return (obj) => ({ valid, errors })\n}\n',
      solution: code`
        export function makeValidator(rules) {
          return (obj) => {
            const errors = {};
            for (const field of Object.keys(rules)) {
              for (const rule of rules[field]) {
                const message = rule(obj[field]);
                if (message !== null) {
                  errors[field] = message;
                  break;
                }
              }
            }
            return { valid: Object.keys(errors).length === 0, errors };
          };
        }
      `,
      tests: [
        {
          name: 'all rules pass',
          code: "assert.equal(typeof mod.makeValidator, 'function', 'export makeValidator'); const v = mod.makeValidator({ name: [(x) => (typeof x === 'string' && x.length >= 2 ? null : 'name too short')] }); assert.deepStrictEqual(v({ name: 'Ada' }), { valid: true, errors: {} });",
        },
        {
          name: 'collects first failure per field',
          code: "const v = mod.makeValidator({ name: [(x) => (typeof x === 'string' && x.length >= 2 ? null : 'name too short')], age: [(x) => (typeof x === 'number' ? null : 'age must be a number'), (x) => (x >= 0 ? null : 'age must be positive')] }); assert.deepStrictEqual(v({ name: 'A', age: -5 }), { valid: false, errors: { name: 'name too short', age: 'age must be positive' } });",
        },
        {
          name: 'stops at the FIRST failing rule',
          code: "const v = mod.makeValidator({ age: [(x) => (typeof x === 'number' ? null : 'age must be a number'), (x) => (x >= 0 ? null : 'age must be positive')] }); assert.deepStrictEqual(v({ age: 'x' }).errors, { age: 'age must be a number' });",
        },
        {
          name: 'no rules → always valid',
          code: 'const v = mod.makeValidator({}); assert.deepStrictEqual(v({ anything: 1 }), { valid: true, errors: {} });',
        },
      ],
      hints: [
        'Loop over Object.keys(rules); for each field, run its rules in order.',
        'break out of the inner loop on the first non-null message.',
        'valid is just: no keys landed in errors.',
      ],
      explanation:
        'The validator never inspects values itself — it only orchestrates rule functions that follow the shared null-or-message contract. Stopping at the first failure per field mirrors real form UX (show one actionable error, not five), and it also means later rules can safely assume earlier ones passed: the `age >= 0` rule never sees a non-number. This factory-of-validators built from curried rule factories is exactly how schema libraries like Zod and Yup are layered internally.',
      skills: ['currying', 'crud-validation'],
    }),
  ]
);

export default module_('currying', 'Currying & Partial Application', [
  curryByHandLesson,
  curryAndPartialLesson,
  configurableToolsLesson,
]);
