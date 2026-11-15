import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: esm-imports-exports ----------

const esmLesson = lesson(
  'esm-imports-exports',
  'ES Modules: import & export',
  `
## One file, one module

Every \`.mjs\`/ESM file is a **module**: its top-level variables are private, and only what you \`export\` is visible outside. Two kinds of exports:

\`\`\`js
// math.js
export const TAU = 6.283185307179586;      // named export
export function double(n) { return n * 2; } // named export
export default function square(n) {         // THE default export (max one)
  return n * n;
}
\`\`\`

\`\`\`js
// app.js
import square, { TAU, double } from './math.js';
import { double as twice } from './math.js';   // rename on import
import * as math from './math.js';             // namespace object
math.double(2);      // 4
math.default(3);     // 9 — the default lives on the namespace as 'default'
\`\`\`

Line by line: named exports are imported inside \`{ }\` **by their exact names**; the default is imported bare, under **any name you like** (it's position, not name, that binds it). \`as\` renames a named import. \`import * as math\` bundles everything into one object — including the default export under the key \`default\`.

Re-exporting lets an \`index.js\` act as a public façade: \`export { double } from './math.js';\`

### Common mistakes

- \`import { square } from './math.js'\` when \`square\` is the *default* export — named imports must match declared names, defaults don't have one.
- Two \`export default\` statements in one file — a syntax error.
- Expecting \`export\` to copy values: imports are **live bindings** to the module's variables, not snapshots.
`,
  [
    quiz({
      slug: 'quiz-named-vs-default',
      skills: ['modules'],
      prompt: 'What is the key difference between importing a named export and a default export?',
      options: [
        'Named imports can be renamed with `as`; default imports cannot be renamed and must always use the original exported name',
        'A named import must match the exported name (inside `{ }`); a default import is bare and the local name is your choice',
        'Default exports are faster to load',
        'Named exports only work for functions',
      ],
      answer: 1,
      explanation:
        'Named exports bind by name: `import { double }` fails unless the module exported something called `double`. The default export is anonymous from the importer’s perspective — `import anything from "./math.js"` works, which is also why typos in default-import names go unnoticed.',
    }),
    quiz({
      slug: 'quiz-one-default',
      prompt: 'How many `export default` statements may one module contain?',
      options: ['As many as you like', 'One per declared function', 'Exactly one at most — a second is a syntax error', 'Zero — default exports are deprecated'],
      answer: 2,
      explanation:
        'The default export is a single special slot per module. You can have any number of named exports alongside it (or no default at all), but writing `export default` twice fails at parse time.',
    }),
    quiz({
      slug: 'quiz-rename-import',
      prompt: 'Your file already has a local `double`, and you also need `double` from `./math.js`. Which import works?',
      options: [
        "`import { double: twice } from './math.js'`",
        "`import { double as twice } from './math.js'`",
        "`import twice from './math.js'`",
        "`import { twice } from './math.js'`",
      ],
      answer: 1,
      explanation:
        'The `as` keyword renames a named import: `{ double as twice }` binds the module’s `double` to the local name `twice`. The colon syntax is destructuring, not imports; the bare form grabs the default; and `{ twice }` asks for a named export that doesn’t exist.',
    }),
    quiz({
      slug: 'quiz-namespace-import',
      skills: ['modules'],
      prompt: "After `import * as utils from './utils.js'`, where is the module's default export?",
      options: [
        'It is lost — namespace imports skip the default',
        'It is spread into the namespace under its original variable name',
        "On `utils.default`",
        'On `utils[0]`',
      ],
      answer: 2,
      explanation:
        "A namespace import collects every export into one frozen object, keyed by export name — and the default export's name is literally `default`. That's also a reminder of what `export default x` really is: a named export with the reserved name `default`.",
    }),
    quiz({
      slug: 'quiz-reexport',
      skills: ['modules'],
      prompt: "What does `export { slugify } from './strings.js';` do in an `index.js`?",
      options: [
        'Imports slugify for local use only',
        'Re-exports slugify as part of THIS module’s public API, without creating a local binding',
        'Copies the source code of slugify into index.js at build time, so the original file is no longer needed',
        'Makes slugify global',
      ],
      answer: 1,
      explanation:
        'Re-export is pass-through: consumers can now `import { slugify } from "./index.js"` while the implementation stays in strings.js. Note it does NOT let index.js itself call `slugify` — no local binding is created unless you also import it.',
    }),
    quiz({
      slug: 'quiz-missing-named',
      prompt: "Module `./a.js` exports only `foo`. What happens on `import { bar } from './a.js'`?",
      options: [
        '`bar` is `undefined` and code runs normally',
        'A SyntaxError/module resolution error at load time — the requested binding does not exist',
        '`bar` is `null`',
        'The import silently falls back to the module\'s default export, so `bar` holds whatever that is',
      ],
      answer: 1,
      explanation:
        'Unlike destructuring an object (which would give `undefined`), ESM imports are verified when the module graph loads: requesting a non-existent named export is an immediate error, before any code runs. This early failure is one of ESM’s best features — typos can’t limp into production.',
    }),
    quiz({
      slug: 'quiz-import-path',
      prompt: "In Node ESM, what distinguishes `import express from 'express'` from `import helpers from './helpers.js'`?",
      options: [
        'Nothing — both search node_modules',
        "A bare specifier ('express') resolves from node_modules; a relative one starts with './' or '../' and includes the extension",
        "Relative imports are asynchronous while bare ones aren't, so every relative import must be awaited before its exports are used",
        'Bare specifiers only work for default exports',
      ],
      answer: 1,
      explanation:
        "The first character decides the lookup: bare names go through package resolution (node_modules), while your own files need an explicit relative path — and in Node ESM the '.js' extension is mandatory, unlike the bundler-era habit of omitting it. `import helpers from 'helpers.js'` (no ./) would be treated as a package name.",
    }),
    outputEx({
      slug: 'output-module-scope',
      skills: ['modules'],
      code: code`
        const secret = 'module-private';
        export function reveal() {
          return secret.length;
        }
        console.log(typeof secret);
        console.log(reveal());
      `,
      explanation:
        "Top-level module variables like `secret` are real, usable bindings inside the module — but invisible outside it unless exported. `reveal` closes over `secret`, so exporting the function selectively exposes *behavior* without exposing the data: 'string' then 13.",
    }),
    outputEx({
      slug: 'output-export-usage',
      difficulty: 2,
      code: code`
        export const RATE = 0.2;
        export function withTax(cents) {
          return Math.round(cents * (1 + RATE));
        }
        export default function describe(cents) {
          return 'total: ' + withTax(cents);
        }
        console.log(withTax(1000));
        console.log(describe(500));
      `,
      hints: ['Exported functions are still ordinary functions inside their own module.'],
      explanation:
        'Exporting changes nothing about local use: the module calls its own `withTax` and `describe` directly. 1000 × 1.2 = 1200, and 500 × 1.2 = 600 gives "total: 600". The default export is just one more function that happens to fill the default slot.',
    }),
    ...variants(
      [
        {
          slug: 'export-named-constant',
          skills: ['modules'],
          title: 'Export named constants',
          promptBody: "Export two named constants: `APP_NAME` with the string `'bootforge'` and `MAX_USERS` with the number `50`.",
          starter: '// export APP_NAME and MAX_USERS\n',
          sol: "export const APP_NAME = 'bootforge';\nexport const MAX_USERS = 50;",
          tests: [
            { name: 'APP_NAME exported', code: "assert.equal(mod.APP_NAME, 'bootforge', 'export const APP_NAME');" },
            { name: 'MAX_USERS exported', code: "assert.equal(mod.MAX_USERS, 50, 'export const MAX_USERS');" },
            { name: 'the constants have the right types', code: "assert.strictEqual(typeof mod.APP_NAME, 'string'); assert.strictEqual(typeof mod.MAX_USERS, 'number', 'MAX_USERS must be a number, not a string');" },
          ],
          hints: ["Named exports are declarations with the export keyword in front.", '`export const NAME = value;` — the export keyword goes right on the declaration.'],
          why: 'Exporting a `const` declaration in place is the idiomatic way to publish module constants. Consumers import exactly these names: `import { APP_NAME, MAX_USERS } from ...` — any other spelling fails at load time.',
        },
        {
          slug: 'export-default-fn',
          skills: ['modules'],
          title: 'Export a default function',
          promptBody: 'Export a **default** function that takes a number and returns it squared. (It needs no name — defaults are imported by position, not name.)',
          starter: '// export default ...\n',
          sol: 'export default function (n) {\n  return n * n;\n}',
          tests: [
            { name: 'default export is a function', code: "assert.equal(typeof mod.default, 'function', 'export default a function');" },
            { name: 'squares its input', code: 'assert.equal(mod.default(5), 25); assert.equal(mod.default(-3), 9);' },
            { name: 'zero and decimals', code: "assert.equal(mod.default(0), 0); assert.equal(mod.default(1.5), 2.25);" },
          ],
          hints: ["A module has at most one default export, and it does not need a name.", '`export default function (n) { ... }` — anonymous is fine here.'],
          why: 'On the module namespace, the default export lives under the literal key `default` — which is how the test reaches it as `mod.default`. An importer would write `import square from "./this.js"` and pick any local name.',
        },
        {
          slug: 'export-mixed',
          skills: ['modules'],
          title: 'Mix named and default',
          promptBody: "Export a named function `add(a, b)` returning the sum, a named function `sub(a, b)` returning the difference, and a **default** function `mul(a, b)` returning the product.",
          starter: '// named: add, sub — default: multiply\n',
          sol: 'export function add(a, b) {\n  return a + b;\n}\nexport function sub(a, b) {\n  return a - b;\n}\nexport default function mul(a, b) {\n  return a * b;\n}',
          tests: [
            { name: 'add works', code: "assert.equal(typeof mod.add, 'function', 'export add'); assert.equal(mod.add(2, 3), 5);" },
            { name: 'sub works', code: "assert.equal(typeof mod.sub, 'function', 'export sub'); assert.equal(mod.sub(7, 3), 4);" },
            { name: 'default multiplies', code: "assert.equal(typeof mod.default, 'function', 'export a default function'); assert.equal(mod.default(4, 5), 20);" },
          ],
          hints: ["Two named exports and one default can live in the same module.", 'A module can freely combine named exports with one default.'],
          why: 'This is the classic utility-module shape: the "main" operation takes the default slot while helpers ride along as named exports. A consumer writes `import mul, { add, sub } from "./math.js"` — default first, names in braces.',
        },
        {
          slug: 'export-default-object',
          skills: ['modules'],
          title: 'Default-export a config object',
          promptBody: "Export a default object `{ port: 3000, host: 'localhost', debug: false }`, plus a named constant `VERSION` set to `'1.0.0'`.",
          starter: '// default: config object — named: VERSION\n',
          sol: "export const VERSION = '1.0.0';\nexport default {\n  port: 3000,\n  host: 'localhost',\n  debug: false,\n};",
          tests: [
            { name: 'default is the config object', code: "assert.deepStrictEqual(mod.default, { port: 3000, host: 'localhost', debug: false });" },
            { name: 'VERSION named export', code: "assert.equal(mod.VERSION, '1.0.0');" },
            { name: 'VERSION is separate from the default object', code: "assert.equal(mod.VERSION, '1.0.0'); assert.equal(mod.default.VERSION, undefined, 'VERSION is a named export, not a key of the default object');" },
          ],
          hints: ["The default export can be any value, including an object literal, next to a named export.", '`export default { ... };` — any expression can fill the default slot.'],
          why: '`export default` accepts an arbitrary expression, so an object literal works directly — a common pattern for configuration modules. Named constants that tooling needs to grab individually (like VERSION) stay named for precise imports.',
        },
        {
          slug: 'export-renamed',
          skills: ['modules'],
          title: 'Export under a different name',
          promptBody: "Declare a function `internalFormat(s)` that returns the string wrapped in `[` and `]` (e.g. `'hi'` → `'[hi]'`), but export it under the PUBLIC name `format` using an export list with `as`. Do NOT export the name `internalFormat`.",
          starter: "function internalFormat(s) {\n  // your code here\n}\n// export it as 'format'\n",
          sol: "function internalFormat(s) {\n  return '[' + s + ']';\n}\n\nexport { internalFormat as format };",
          tests: [
            { name: 'format is exported', code: "assert.equal(typeof mod.format, 'function', 'export the function under the name format'); assert.equal(mod.format('hi'), '[hi]');" },
            { name: 'internalFormat is NOT exported', code: "assert.equal(mod.internalFormat, undefined, 'do not export internalFormat');" },
            { name: 'wraps any string, including an empty one', code: "assert.equal(mod.format(''), '[]'); assert.equal(mod.format('a b'), '[a b]');" },
          ],
          hints: ["Keep the internal name inside the module and choose the public name in an export list.", 'Declare normally, then at the bottom: `export { internalFormat as format };`'],
          why: 'The export-list form decouples internal naming from the public API — you can rename inside the module without breaking consumers, or expose a stable name over an implementation that changes. The test for `undefined` confirms the private name stayed private.',
        },
        {
          slug: 'export-class',
          title: 'Export a class',
          promptBody: "Export a named class `Point` whose constructor takes `(x, y)` and stores them as properties, with a method `distanceFromOrigin()` returning `Math.sqrt(x*x + y*y)`.",
          starter: '// export class Point ...\n',
          sol: code`
            export class Point {
              constructor(x, y) {
                this.x = x;
                this.y = y;
              }

              distanceFromOrigin() {
                return Math.sqrt(this.x * this.x + this.y * this.y);
              }
            }
          `,
          tests: [
            { name: 'Point exported', code: "assert.equal(typeof mod.Point, 'function', 'export class Point');" },
            { name: 'stores coordinates', code: 'const p = new mod.Point(3, 4); assert.equal(p.x, 3); assert.equal(p.y, 4);' },
            { name: 'distanceFromOrigin', code: 'assert.equal(new mod.Point(3, 4).distanceFromOrigin(), 5); assert.equal(new mod.Point(0, 0).distanceFromOrigin(), 0);' },
          ],
          hints: ["A class is exported just like a function: put export in front of the declaration.", '`export class Point { ... }` — classes export like any other declaration.'],
          why: 'Classes are values too, so `export class` works exactly like `export function` or `export const`. Consumers import the name and `new` it — which is how error classes travelled between modules in the previous module of this course.',
        },
        {
          slug: 'export-helpers-private',
          skills: ['modules'],
          title: 'Public API, private helper',
          promptBody: "Write a module where a helper `cap(s)` (upper-cases the first character) exists but is NOT exported, while `titleize(s)` IS exported and uses it to capitalize every space-separated word: `'hello brave world'` → `'Hello Brave World'` (assume already-lowercase input).",
          starter: "function cap(s) {\n  // not exported\n}\n\nexport function titleize(s) {\n  // uses cap\n}\n",
          sol: code`
            function cap(s) {
              return s[0].toUpperCase() + s.slice(1);
            }

            export function titleize(s) {
              return s.split(' ').map(cap).join(' ');
            }
          `,
          tests: [
            { name: 'titleize works', code: "assert.equal(typeof mod.titleize, 'function', 'export titleize'); assert.equal(mod.titleize('hello brave world'), 'Hello Brave World');" },
            { name: 'single word', code: "assert.equal(mod.titleize('solo'), 'Solo');" },
            { name: 'cap stays private', code: "assert.equal(mod.cap, undefined, 'cap must NOT be exported');" },
          ],
          hints: ['Just omit `export` on the helper — module scope hides it automatically.', 'map can take `cap` directly: `.map(cap)`.'],
          why: 'Module privacy is the default: anything without `export` is invisible outside, no ceremony needed. Small unexported helpers keep the public API minimal — every export is a promise you must maintain, so export deliberately, not reflexively.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.promptBody,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: p.hints,
          explanation: p.why,
        })
    ),
    outputEx({
      slug: 'output-module-singleton',
      skills: ['modules'],
      difficulty: 2,
      code: code`
        const registry = [];
        export function register(name) {
          registry.push(name);
          return registry.length;
        }
        console.log(register('auth'));
        console.log(register('billing'));
        console.log(registry.join(','));
      `,
      hints: ['Top-level module state persists across calls to exported functions.'],
      explanation:
        'Top-level module variables live for the life of the process (modules are evaluated once and cached), so `registry` accumulates: 1, then 2, then both names joined. Exported functions closing over module-level state is exactly how in-memory registries, caches, and connection pools are built.',
    }),
    codeEx({
      slug: 'module-facade',
      reviewOf: 'errors-modules/modules-and-data/esm-imports-exports/stats-module-challenge',
      skills: ['modules'],
      title: 'Shape a public API',
      prompt: code`
        Build a tiny "user formatting" module with exactly this public shape:
        - named export \`displayName(user)\` → returns \`user.name\`, or \`'user #' + user.id\` when name is missing/empty
        - named export \`initials(user)\` → first letter of each space-separated word of \`user.name\`, upper-cased (assume name present, e.g. \`{name: 'ada lovelace'}\` → \`'AL'\`)
        - default export: an object \`{ displayName, initials }\` bundling both
      `,
      starter: 'export function displayName(user) {\n  // ...\n}\n\nexport function initials(user) {\n  // ...\n}\n\n// default export bundle\n',
      solution: code`
        export function displayName(user) {
          if (!user.name || user.name.trim() === '') return 'user #' + user.id;
          return user.name;
        }

        export function initials(user) {
          return user.name
            .split(' ')
            .map((w) => w[0].toUpperCase())
            .join('');
        }

        export default { displayName, initials };
      `,
      tests: [
        { name: 'displayName uses name', code: "assert.equal(typeof mod.displayName, 'function', 'export displayName'); assert.equal(mod.displayName({ id: 1, name: 'Ada' }), 'Ada');" },
        { name: 'displayName falls back to id', code: "assert.equal(mod.displayName({ id: 7, name: '' }), 'user #7'); assert.equal(mod.displayName({ id: 9 }), 'user #9');" },
        { name: 'initials', code: "assert.equal(typeof mod.initials, 'function', 'export initials'); assert.equal(mod.initials({ name: 'ada lovelace' }), 'AL'); assert.equal(mod.initials({ name: 'grace brewster murray hopper' }), 'GBMH');" },
        { name: 'default bundles both', code: "assert.equal(mod.default.displayName, mod.displayName, 'default.displayName should be the same function'); assert.equal(mod.default.initials, mod.initials);" },
      ],
      hints: [
        'Write the two named functions first; the default is just `export default { displayName, initials }`.',
        'The shorthand `{ displayName, initials }` reuses the same function objects — which the test verifies with ===.',
      ],
      explanation:
        'Offering both granular named exports and a bundled default is a common library courtesy: `import { initials } from ...` for tree-shakeable precision, or `import users from ...` for a grab-bag. The identity test (`mod.default.displayName === mod.displayName`) shows exports are references to the same function, never copies.',
    }),
    quiz({
      slug: 'quiz-live-bindings',
      skills: ['modules'],
      prompt: 'Module A does `export let count = 0; export function inc() { count++; }`. Module B imports both, calls `inc()`, then reads `count`. What does B see?',
      difficulty: 2,
      options: [
        '`0` — imports are copies of the exported values, made once at import time and never updated afterwards',
        '`1` — imports are live bindings that always reflect the current value in the exporting module',
        '`undefined` — let exports are not allowed',
        'A TypeError — B cannot read a mutated export',
      ],
      answer: 1,
      explanation:
        'ESM imports are *live bindings*, not snapshots: B’s `count` is a read-only view of A’s variable, so A’s mutation is visible immediately. (B still can’t assign to `count` itself — imported bindings are read-only from the outside.)',
    }),
    quiz({
      slug: 'quiz-single-eval',
      prompt: 'Three different files all `import "./setup.js"`. How many times does the code in setup.js run?',
      difficulty: 2,
      options: ['Three times — once per import', 'Once — modules are evaluated a single time and cached', 'Zero — side-effect imports are ignored by the module loader', 'It depends on import order'],
      answer: 1,
      explanation:
        'A module is evaluated exactly once per process; every subsequent import receives the same cached module namespace. This is what makes top-level module state (connection pools, registries, counters in a closure) behave like a singleton for free.',
    }),
    codeEx({
      slug: 'stats-module-challenge',
      skills: ['modules'],
      title: 'Challenge: a stats module',
      prompt: code`
        Export named functions \`min(nums)\`, \`max(nums)\`, and \`mean(nums)\` (mean of an empty array is \`0\`; min/max may assume non-empty input), plus a **default** export \`summarize(nums)\` that returns \`{ min, max, mean }\` for the array — computed by calling your three named functions, and returning \`{ min: 0, max: 0, mean: 0 }\` for an empty array.
      `,
      difficulty: 3,
      starter: code`
        export function min(nums) {
          // ...
        }
        export function max(nums) {
          // ...
        }
        export function mean(nums) {
          // ...
        }
        export default function summarize(nums) {
          // ...
        }
      `,
      solution: code`
        export function min(nums) {
          return Math.min(...nums);
        }

        export function max(nums) {
          return Math.max(...nums);
        }

        export function mean(nums) {
          if (nums.length === 0) return 0;
          let sum = 0;
          for (const n of nums) sum += n;
          return sum / nums.length;
        }

        export default function summarize(nums) {
          if (nums.length === 0) return { min: 0, max: 0, mean: 0 };
          return { min: min(nums), max: max(nums), mean: mean(nums) };
        }
      `,
      tests: [
        { name: 'named exports exist', code: "for (const k of ['min', 'max', 'mean']) assert.equal(typeof mod[k], 'function', 'export ' + k);" },
        { name: 'min and max', code: 'assert.equal(mod.min([3, 1, 2]), 1); assert.equal(mod.max([3, 1, 2]), 3);' },
        { name: 'mean with empty-array guard', code: 'assert.equal(mod.mean([2, 4, 6]), 4); assert.equal(mod.mean([]), 0);' },
        { name: 'default summarize', code: "assert.equal(typeof mod.default, 'function', 'export default summarize'); assert.deepStrictEqual(mod.default([1, 2, 3]), { min: 1, max: 3, mean: 2 });" },
        { name: 'summarize empty array', code: 'assert.deepStrictEqual(mod.default([]), { min: 0, max: 0, mean: 0 });' },
      ],
      hints: [
        '`Math.min(...nums)` spreads the array into arguments.',
        'summarize guards the empty case itself — Math.min() with no args is Infinity.',
        'Call your own named exports from summarize; inside the module they are ordinary local functions.',
      ],
      explanation:
        'The default export composes the named ones — a realistic module design where consumers choose granular (`import { mean }`) or holistic (`import summarize`) access. The empty-array guard in `summarize` exists because `Math.min()` of nothing is `Infinity`, one of those silent JavaScript surprises defensive code intercepts.',
    }),
  ]
);

// ---------- Lesson: closures-for-encapsulation ----------

const closuresLesson = lesson(
  'closures-for-encapsulation',
  'Closures & Private State',
  `
## Functions that remember

A **closure** is a function plus the variables it can see from where it was *defined*. Those variables stay alive as long as the function does — which gives JavaScript truly private state:

\`\`\`js
function makeCounter() {
  let count = 0;                 // private — nothing outside can touch it
  return {
    increment() { count += 1; return count; },
    current()   { return count; },
  };
}

const a = makeCounter();
const b = makeCounter();
a.increment();   // 1
a.increment();   // 2
b.increment();   // 1  ← b has its OWN count
a.count;         // undefined — not a property, a closed-over variable
\`\`\`

Line by line: each call to \`makeCounter\` creates a *fresh* \`count\` variable, then returns an object whose methods close over it. The two counters are fully independent because each call produced its own scope. And \`count\` is unreachable from outside — not "private by convention" like \`_count\`, but genuinely inaccessible. The only way in is through the functions you chose to return.

This **factory function** pattern is the module pattern in miniature: expose a small API, hide the state behind it. ES modules themselves work this way — top-level module variables are closed over by exported functions.

### Common mistakes

- Expecting \`a.count\` to exist — closure variables are not properties.
- Sharing state accidentally by creating the closure once and reusing it where independent instances were needed.
- Returning internal arrays/objects directly, letting callers mutate "private" state — return copies.
`,
  [
    quiz({
      slug: 'quiz-closure-def',
      skills: ['closures'],
      prompt: 'What exactly does a returned inner function "close over"?',
      options: [
        'A copy of the outer variables, frozen at the moment the outer function returns its result',
        'The outer function’s live variables from the scope where the inner function was defined',
        'Only the outer function’s parameters',
        'The global scope only',
      ],
      answer: 1,
      explanation:
        'Closures capture *variables*, not values: the inner function keeps a live link to the outer scope, so mutations remain visible (that’s how a counter counts). If it were a frozen copy, `increment` could never make `current()` return something new.',
    }),
    quiz({
      slug: 'quiz-independent-instances',
      prompt: 'Why do `const a = makeCounter(); const b = makeCounter();` not share a count?',
      options: [
        'Because objects are always deep-copied',
        'Each CALL of makeCounter creates a new scope with its own `count` variable; each returned API closes over its own',
        'Because `let` variables cannot be shared',
        'They do share a count, because every returned API refers to the same single module-level count variable, so the example is wrong',
      ],
      answer: 1,
      explanation:
        'The scope is created per call, not per function definition. Two calls, two scopes, two independent `count`s. Call the factory once and hand the same object to two places, and they WOULD share — which is sometimes exactly what you want (a shared cache), chosen by where you call the factory.',
    }),
    quiz({
      slug: 'quiz-truly-private',
      skills: ['closures'],
      prompt: 'A counter is built as `function makeCounter() { let count = 0; return { inc: () => ++count }; }`. How can outside code set `count` to 999?',
      options: [
        '`counter.count = 999`',
        '`counter.inc.count = 999`',
        'It cannot — no reference to the variable escapes except through the returned functions',
        'Using `Object.assign`',
      ],
      answer: 2,
      explanation:
        'That is the entire point of closure-based encapsulation: `count` is a variable in a scope nobody else can name. Writing `counter.count = 999` just creates an unrelated *property* on the object — the closed-over variable, and therefore `inc`’s behavior, is untouched.',
    }),
    quiz({
      slug: 'quiz-closure-lifetime',
      prompt: 'An outer function has returned. Its local variable is still referenced by a returned inner function. What happens to the variable?',
      options: [
        'It is garbage-collected as soon as the outer function returns its value',
        'It stays alive as long as any closure referencing it is reachable',
        'It becomes `undefined` but keeps its name',
        'It is copied onto the inner function as a property',
      ],
      answer: 1,
      explanation:
        'Scope lifetime follows reachability, not call stack: as long as some reachable function closes over the variable, the engine keeps it alive. That is the mechanism behind every factory in this lesson — and also why an unnecessary closure over a huge object can be a memory leak.',
    }),
    quiz({
      slug: 'quiz-closure-vs-global',
      prompt: 'Compared with keeping state in a global variable, what does closure-held state give you?',
      options: [
        'Faster variable access',
        'Multiple independent instances on demand, plus protection from any outside code reading or writing the state directly',
        'Automatic persistence to disk',
        'Nothing — they are equivalent',
      ],
      answer: 1,
      explanation:
        'A global is a single shared slot that anything can clobber; a factory closure mints a fresh, sealed scope per call. You get instantiation (two counters, two carts, two games) and encapsulation (mutation only through the exposed API) — the two properties globals fundamentally lack.',
    }),
    outputEx({
      slug: 'output-two-counters',
      skills: ['closures'],
      code: code`
        function makeCounter() {
          let count = 0;
          return function () {
            count += 1;
            return count;
          };
        }
        const a = makeCounter();
        const b = makeCounter();
        console.log(a());
        console.log(a());
        console.log(b());
        console.log(a());
      `,
      explanation:
        'Each factory call creates an independent `count`. `a` ticks 1, 2 — then `b` starts from its own zero and prints 1 — then `a` continues from where *it* left off: 3. Interleaving the calls is what proves the states are separate.',
    }),
    outputEx({
      slug: 'output-shared-closure',
      skills: ['closures'],
      difficulty: 2,
      code: code`
        function makeScore() {
          let score = 0;
          const add = (n) => { score += n; };
          const read = () => score;
          return { add, read };
        }
        const game = makeScore();
        const sameGame = game;
        game.add(10);
        sameGame.add(5);
        console.log(game.read());
        console.log(sameGame.read());
      `,
      hints: ['How many times was makeScore called?'],
      explanation:
        'Only one factory call happened, so there is only one `score` — `sameGame` is just a second reference to the same object and the same closure. Both adds hit the same variable: 15 twice. Independence comes from calling the factory again, not from assigning to a new variable name.',
    }),
    ...variants(
      [
        {
          slug: 'make-adder',
          skills: ['closures', 'higher-order-functions'],
          title: 'makeAdder',
          promptBody: "Export `makeAdder(n)` that returns a NEW function which adds `n` to its argument: `const add5 = makeAdder(5); add5(3)` → `8`.",
          starter: 'export function makeAdder(n) {\n  // return a function\n}\n',
          sol: 'export function makeAdder(n) {\n  return (x) => x + n;\n}',
          tests: [
            { name: 'returns a function', code: "assert.equal(typeof mod.makeAdder, 'function', 'export makeAdder'); assert.equal(typeof mod.makeAdder(5), 'function', 'makeAdder must return a function');" },
            { name: 'add5(3) → 8', code: 'assert.equal(mod.makeAdder(5)(3), 8);' },
            { name: 'independent adders', code: 'const add2 = mod.makeAdder(2); const add10 = mod.makeAdder(10); assert.equal(add2(1), 3); assert.equal(add10(1), 11); assert.equal(add2(1), 3);' },
          ],
          hints: ['Return an arrow function that references the parameter `n`.'],
          why: 'The returned arrow closes over the parameter `n` — parameters are closure-captured variables like any other. Each `makeAdder` call bakes in a different `n`, giving a family of specialized functions from one general recipe (partial application).',
        },
        {
          slug: 'make-counter-start',
          title: 'Counter with a start value',
          promptBody: 'Export `makeCounter(start)` returning an object with `next()` — returns the current value then advances by 1 (first call returns `start`) — and `peek()` — returns the upcoming value without advancing.',
          starter: 'export function makeCounter(start) {\n  // your code here\n}\n',
          sol: code`
            export function makeCounter(start) {
              let current = start;
              return {
                next() {
                  const value = current;
                  current += 1;
                  return value;
                },
                peek() {
                  return current;
                },
              };
            }
          `,
          tests: [
            { name: 'next returns start first', code: "const c = mod.makeCounter(10); assert.equal(c.next(), 10); assert.equal(c.next(), 11);" },
            { name: 'peek does not advance', code: 'const c = mod.makeCounter(5); assert.equal(c.peek(), 5); assert.equal(c.peek(), 5); assert.equal(c.next(), 5); assert.equal(c.peek(), 6);' },
            { name: 'independent counters', code: 'const a = mod.makeCounter(1); const b = mod.makeCounter(100); a.next(); assert.equal(b.next(), 100);' },
          ],
          hints: ["Keep the current value in a closure; next returns it and then moves it on, peek only looks.", 'Store `current` in a let; next() must save the value BEFORE incrementing.'],
          why: 'The save-then-increment dance in `next` implements return-current-then-advance semantics, while `peek` reads without touching — a read-only window into private state. Both methods share the same closed-over `current`, which is what keeps them consistent.',
        },
        {
          slug: 'make-id-gen',
          skills: ['closures'],
          title: 'ID generator',
          promptBody: "Export `makeIdGen(prefix)` returning a function that yields `'<prefix>-1'`, `'<prefix>-2'`, ... on successive calls.",
          starter: 'export function makeIdGen(prefix) {\n  // your code here\n}\n',
          sol: code`
            export function makeIdGen(prefix) {
              let n = 0;
              return () => {
                n += 1;
                return \`\${prefix}-\${n}\`;
              };
            }
          `,
          tests: [
            { name: 'sequential ids', code: "const gen = mod.makeIdGen('user'); assert.equal(gen(), 'user-1'); assert.equal(gen(), 'user-2'); assert.equal(gen(), 'user-3');" },
            { name: 'prefixes independent', code: "const u = mod.makeIdGen('user'); const p = mod.makeIdGen('post'); u(); assert.equal(p(), 'post-1'); assert.equal(u(), 'user-2');" },
          ],
          hints: ['A let counter plus a template literal with the prefix.'],
          why: 'An ID generator is a counter wearing a string costume — and the closure guarantees nobody can reset or skip the sequence, because `n` has no name outside. Every in-memory store needs exactly this for assigning keys.',
        },
        {
          slug: 'make-toggle',
          title: 'Toggle',
          promptBody: 'Export `makeToggle(initial)` returning an object with `flip()` — inverts the boolean state and returns the new value — and `isOn()` — returns the current state.',
          starter: 'export function makeToggle(initial) {\n  // your code here\n}\n',
          sol: code`
            export function makeToggle(initial) {
              let on = initial;
              return {
                flip() {
                  on = !on;
                  return on;
                },
                isOn() {
                  return on;
                },
              };
            }
          `,
          tests: [
            { name: 'flips from false', code: 'const t = mod.makeToggle(false); assert.equal(t.isOn(), false); assert.equal(t.flip(), true); assert.equal(t.isOn(), true);' },
            { name: 'flips back', code: 'const t = mod.makeToggle(true); assert.equal(t.flip(), false); assert.equal(t.flip(), true);' },
          ],
          hints: ['`on = !on` is the whole flip.'],
          why: 'The smallest possible state machine: one private boolean, two methods. UI code is full of these (dark mode, mute, sidebar open) and the closure version can’t be corrupted by a stray `component.isOn = true` from elsewhere.',
        },
        {
          slug: 'make-accumulator',
          skills: ['closures'],
          title: 'Running total',
          promptBody: 'Export `makeAccumulator()` returning a function that adds its argument to a running total and returns the new total: first call `acc(10)` → 10, then `acc(5)` → 15.',
          starter: 'export function makeAccumulator() {\n  // your code here\n}\n',
          sol: code`
            export function makeAccumulator() {
              let total = 0;
              return (n) => {
                total += n;
                return total;
              };
            }
          `,
          tests: [
            { name: 'accumulates', code: 'const acc = mod.makeAccumulator(); assert.equal(acc(10), 10); assert.equal(acc(5), 15); assert.equal(acc(-3), 12);' },
            { name: 'instances independent', code: 'const a = mod.makeAccumulator(); const b = mod.makeAccumulator(); a(100); assert.equal(b(1), 1);' },
          ],
          hints: ['Same shape as a counter, but add the argument instead of 1.'],
          why: 'Compare with `makeAdder`: there the closed-over value was *read-only* configuration; here it is *mutable* state. Same mechanism, two uses — closures handle both "remember a setting" and "remember what happened".',
        },
        {
          slug: 'make-limiter',
          skills: ['closures', 'higher-order-functions'],
          title: 'Limited attempts',
          promptBody: "Export `makeLimiter(maxCalls, fn)` returning a wrapped function: the first `maxCalls` calls run `fn(arg)` and return its result; every call after that returns the string `'limit reached'` without calling `fn`.",
          starter: 'export function makeLimiter(maxCalls, fn) {\n  // your code here\n}\n',
          sol: code`
            export function makeLimiter(maxCalls, fn) {
              let used = 0;
              return (arg) => {
                if (used >= maxCalls) return 'limit reached';
                used += 1;
                return fn(arg);
              };
            }
          `,
          tests: [
            { name: 'allows maxCalls calls', code: 'const f = mod.makeLimiter(2, (n) => n * 10); assert.equal(f(1), 10); assert.equal(f(2), 20);' },
            { name: 'blocks after the limit', code: "let runs = 0; const f = mod.makeLimiter(1, () => { runs += 1; return 'ok'; }); assert.equal(f(), 'ok'); assert.equal(f(), 'limit reached'); assert.equal(f(), 'limit reached'); assert.equal(runs, 1, 'fn must not run after the limit');" },
          ],
          hints: ['Check the private counter BEFORE calling fn; increment only on allowed calls.'],
          why: 'Rate limiting in miniature: the wrapper owns the call count, and the wrapped function cannot be invoked around it because callers only ever hold the wrapper. Check-then-increment ordering matters — incrementing first would off-by-one the budget.',
        },
        {
          slug: 'make-greeter',
          title: 'Configured greeter',
          promptBody: "Export `makeGreeter(greeting)` returning a function that greets a name: `makeGreeter('Hola')('Ada')` → `'Hola, Ada!'`.",
          starter: 'export function makeGreeter(greeting) {\n  // your code here\n}\n',
          sol: code`
            export function makeGreeter(greeting) {
              return (name) => \`\${greeting}, \${name}!\`;
            }
          `,
          tests: [
            { name: 'greets with the configured word', code: "assert.equal(mod.makeGreeter('Hola')('Ada'), 'Hola, Ada!');" },
            { name: 'different greeters coexist', code: "const hi = mod.makeGreeter('Hi'); const yo = mod.makeGreeter('Yo'); assert.equal(hi('Bob'), 'Hi, Bob!'); assert.equal(yo('Bob'), 'Yo, Bob!'); assert.equal(hi('Eve'), 'Hi, Eve!');" },
          ],
          hints: ['Return an arrow that interpolates both the captured greeting and its own parameter.'],
          why: 'Configuration via closure: the factory bakes in the parts known early (the greeting) and the returned function supplies the parts known late (the name). This two-phase shape is everywhere — loggers configured with a prefix, formatters with a currency, API clients with a base URL.',
        },
        {
          slug: 'make-stack',
          skills: ['closures'],
          title: 'Stack with closure state',
          promptBody: 'Export `makeStack()` returning `{ push, pop, size }`: `push(v)` adds to the top, `pop()` removes and returns the top value (or `undefined` when empty), `size()` returns the count. The backing array must not be exposed.',
          starter: 'export function makeStack() {\n  // your code here\n}\n',
          sol: code`
            export function makeStack() {
              const items = [];
              return {
                push(v) {
                  items.push(v);
                },
                pop() {
                  return items.pop();
                },
                size() {
                  return items.length;
                },
              };
            }
          `,
          tests: [
            { name: 'LIFO order', code: "const s = mod.makeStack(); s.push(1); s.push(2); s.push(3); assert.equal(s.pop(), 3); assert.equal(s.pop(), 2); assert.equal(s.size(), 1);" },
            { name: 'pop on empty → undefined', code: 'const s = mod.makeStack(); assert.equal(s.pop(), undefined);' },
            { name: 'no items property', code: "const s = mod.makeStack(); assert.equal(s.items, undefined, 'keep the array private');" },
          ],
          hints: ['Array push/pop already implement LIFO — the exercise is keeping the array private.'],
          why: 'The native array methods do all the work; the value added is the boundary. Because `items` never escapes, the stack discipline (top-only access) cannot be violated by any caller — an array property could be spliced in the middle by anyone.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.promptBody,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: p.hints,
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'make-store',
      skills: ['closures'],
      title: 'Key-value store',
      prompt:
        "Export `makeStore()` returning an object with `set(key, value)` (stores, returns nothing in particular), `get(key)` (returns the value or `undefined`), and `has(key)` (boolean). The backing object must be private — no `data` property on the returned object.",
      starter: 'export function makeStore() {\n  // your code here\n}\n',
      solution: code`
        export function makeStore() {
          const data = {};
          return {
            set(key, value) {
              data[key] = value;
            },
            get(key) {
              return data[key];
            },
            has(key) {
              return key in data;
            },
          };
        }
      `,
      tests: [
        { name: 'set then get', code: "const s = mod.makeStore(); s.set('a', 1); assert.equal(s.get('a'), 1);" },
        { name: 'has', code: "const s = mod.makeStore(); assert.equal(s.has('x'), false); s.set('x', null); assert.equal(s.has('x'), true);" },
        { name: 'missing key → undefined', code: "const s = mod.makeStore(); assert.equal(s.get('nope'), undefined);" },
        { name: 'backing object is private', code: "const s = mod.makeStore(); assert.equal(s.data, undefined, 'do not expose the backing object');" },
        { name: 'stores independent', code: "const a = mod.makeStore(); const b = mod.makeStore(); a.set('k', 'A'); assert.equal(b.get('k'), undefined);" },
      ],
      hints: [
        'A `const data = {}` above the return; three methods closing over it.',
        '`key in data` distinguishes "stored null/undefined" from "never stored" — unlike a get-and-compare.',
      ],
      explanation:
        'All three methods share one closed-over `data` object, forming a coherent capsule: the only operations possible are the three you defined. The `has` using `in` matters when stored values can be `null` — `s.get(k) !== undefined` would misreport them (as the second test shows by storing null).',
    }),
    codeEx({
      slug: 'make-bank',
      reviewOf: 'errors-modules/modules-and-data/closures-for-encapsulation/todo-store-challenge',
      skills: ['closures', 'crud-validation'],
      title: 'Guarded mutations',
      prompt: code`
        Export \`makeBank(openingCents)\` returning \`{ deposit, withdraw, balance }\`:
        - \`balance()\` → current balance in cents
        - \`deposit(cents)\` → adds and returns the new balance; throws \`new Error('invalid amount')\` unless cents is an integer >= 1
        - \`withdraw(cents)\` → same validation, plus throws \`new Error('insufficient funds')\` when cents exceeds the balance; returns the new balance
        The balance itself must be unreachable from outside.
      `,
      starter: 'export function makeBank(openingCents) {\n  // your code here\n}\n',
      solution: code`
        export function makeBank(openingCents) {
          let balanceCents = openingCents;
          const assertAmount = (cents) => {
            if (!Number.isInteger(cents) || cents < 1) throw new Error('invalid amount');
          };
          return {
            balance() {
              return balanceCents;
            },
            deposit(cents) {
              assertAmount(cents);
              balanceCents += cents;
              return balanceCents;
            },
            withdraw(cents) {
              assertAmount(cents);
              if (cents > balanceCents) throw new Error('insufficient funds');
              balanceCents -= cents;
              return balanceCents;
            },
          };
        }
      `,
      tests: [
        { name: 'deposit and balance', code: 'const b = mod.makeBank(100); assert.equal(b.deposit(50), 150); assert.equal(b.balance(), 150);' },
        { name: 'withdraw', code: 'const b = mod.makeBank(100); assert.equal(b.withdraw(30), 70);' },
        { name: 'validates amounts', code: "const b = mod.makeBank(100); assert.throws(() => b.deposit(0), /invalid amount/); assert.throws(() => b.deposit(1.5), /invalid amount/); assert.throws(() => b.withdraw(-5), /invalid amount/);" },
        { name: 'blocks overdraft', code: "const b = mod.makeBank(10); assert.throws(() => b.withdraw(11), /insufficient funds/); assert.equal(b.balance(), 10, 'failed withdrawal must not change the balance');" },
        { name: 'balance not a property', code: "const b = mod.makeBank(5); b.balanceCents = 999999; assert.equal(b.balance(), 5, 'the real balance must be closure state, not a property');" },
      ],
      hints: [
        'Keep the balance in a closed-over let; expose it only through balance().',
        'Validate BEFORE mutating — the overdraft test checks the balance is unchanged after a failed withdraw.',
        'A small private helper function inside the factory can share the validation between deposit and withdraw.',
      ],
      explanation:
        'Encapsulation earns its keep the moment invariants appear: because every path to `balanceCents` goes through deposit/withdraw, the "never negative, integer cents only" rule is enforced in exactly one place. The last test demonstrates why properties would fail — outside code can scribble on properties, but not on a closed-over variable. Note also the validate-then-mutate ordering from the errors module.',
    }),
    codeEx({
      slug: 'make-once',
      skills: ['closures', 'higher-order-functions'],
      title: 'Run only once',
      prompt:
        'Export `once(fn)` returning a wrapped function: the first call runs `fn` with the same arguments and caches the result; every later call returns the cached result WITHOUT calling `fn` again.',
      difficulty: 2,
      starter: 'export function once(fn) {\n  // your code here\n}\n',
      solution: code`
        export function once(fn) {
          let called = false;
          let result;
          return (...args) => {
            if (!called) {
              called = true;
              result = fn(...args);
            }
            return result;
          };
        }
      `,
      tests: [
        { name: 'first call runs fn', code: 'const w = mod.once((n) => n * 2); assert.equal(w(21), 42);' },
        { name: 'later calls return cached result', code: 'let runs = 0; const w = mod.once(() => { runs += 1; return runs; }); assert.equal(w(), 1); assert.equal(w(), 1); assert.equal(w(), 1); assert.equal(runs, 1);' },
        { name: 'cached even with new args', code: "const w = mod.once((n) => n + 1); assert.equal(w(1), 2); assert.equal(w(100), 2, 'second call must return the FIRST result');" },
      ],
      hints: [
        'Two pieces of private state: a called flag and the stored result.',
        'Track "was it called" with a separate boolean — testing `result === undefined` breaks when fn legitimately returns undefined.',
      ],
      explanation:
        'The wrapper closes over `called` and `result`, turning any function into an initialize-exactly-once operation (setup routines, lazy singletons). The separate boolean flag is the subtle part: it distinguishes "never ran" from "ran and returned undefined", a distinction a result-only check cannot make.',
    }),
    outputEx({
      slug: 'output-closure-in-loop',
      skills: ['closures'],
      difficulty: 2,
      code: code`
        const fns = [];
        for (let i = 1; i <= 3; i++) {
          fns.push(() => i * 10);
        }
        console.log(fns[0]());
        console.log(fns[1]());
        console.log(fns[2]());
      `,
      hints: ['`let` in a for-head creates a fresh binding per iteration.'],
      explanation:
        'With `let`, each loop iteration gets its own `i`, and each pushed arrow closes over its own copy: 10, 20, 30. The historical trap: `var i` would have created ONE shared variable left at 4 after the loop, so all three functions would print 40. This is the main reason `let` loop headers matter with closures.',
    }),
    codeEx({
      slug: 'memoize-unary',
      skills: ['memoization', 'closures'],
      title: 'Memoize a function',
      prompt:
        'Export `memoize(fn)` for single-argument functions: return a wrapper that calls `fn(arg)` the FIRST time each distinct argument is seen, caches the result (an object keyed by the argument works), and returns the cached value on repeats.',
      difficulty: 2,
      starter: 'export function memoize(fn) {\n  // your code here\n}\n',
      solution: code`
        export function memoize(fn) {
          const cache = {};
          return (arg) => {
            if (!(arg in cache)) {
              cache[arg] = fn(arg);
            }
            return cache[arg];
          };
        }
      `,
      tests: [
        { name: 'returns correct results', code: 'const m = mod.memoize((n) => n * 2); assert.equal(m(5), 10); assert.equal(m(7), 14);' },
        { name: 'caches per argument', code: 'let runs = 0; const m = mod.memoize((n) => { runs += 1; return n + 1; }); m(1); m(1); m(1); assert.equal(runs, 1); m(2); assert.equal(runs, 2); m(1); assert.equal(runs, 2);' },
        { name: 'caches falsy results too', code: 'let runs = 0; const m = mod.memoize(() => { runs += 1; return 0; }); assert.equal(m(9), 0); assert.equal(m(9), 0); assert.equal(runs, 1);' },
      ],
      hints: [
        'Private cache object; check membership with `in`, not by comparing the value.',
        "The falsy-result test is why `if (!cache[arg])` fails — a cached 0 would look like a miss.",
      ],
      explanation:
        "The cache lives in the closure, invisible and per-wrapper. The subtle requirement is the membership check: `arg in cache` distinguishes \"never computed\" from \"computed and got a falsy value\" — `if (!cache[arg])` would re-run the function forever when the answer is 0, '', or false. The same never-ran-vs-returned-undefined issue appeared in `once`.",
    }),
    codeEx({
      slug: 'todo-store-challenge',
      skills: ['closures', 'immutability'],
      title: 'Challenge: encapsulated todo store',
      prompt: code`
        Export \`makeTodoStore()\` returning \`{ add, complete, list, stats }\`:
        - \`add(title)\` → creates \`{ id, title, done: false }\` with ids 1, 2, 3... and returns the new todo's id
        - \`complete(id)\` → marks that todo done, returning \`true\`; returns \`false\` when the id doesn't exist
        - \`list()\` → returns a NEW array of COPIES of the todos (mutating the returned array or its objects must not affect the store)
        - \`stats()\` → \`{ total, done }\` counts
      `,
      difficulty: 3,
      starter: 'export function makeTodoStore() {\n  // your code here\n}\n',
      solution: code`
        export function makeTodoStore() {
          const todos = [];
          let nextId = 1;
          return {
            add(title) {
              const todo = { id: nextId, title, done: false };
              nextId += 1;
              todos.push(todo);
              return todo.id;
            },
            complete(id) {
              const todo = todos.find((t) => t.id === id);
              if (!todo) return false;
              todo.done = true;
              return true;
            },
            list() {
              return todos.map((t) => ({ ...t }));
            },
            stats() {
              return {
                total: todos.length,
                done: todos.filter((t) => t.done).length,
              };
            },
          };
        }
      `,
      tests: [
        { name: 'add returns sequential ids', code: "const s = mod.makeTodoStore(); assert.equal(s.add('a'), 1); assert.equal(s.add('b'), 2);" },
        { name: 'list returns the todos', code: "const s = mod.makeTodoStore(); s.add('milk'); assert.deepStrictEqual(s.list(), [{ id: 1, title: 'milk', done: false }]);" },
        { name: 'complete marks done', code: "const s = mod.makeTodoStore(); const id = s.add('x'); assert.equal(s.complete(id), true); assert.equal(s.list()[0].done, true);" },
        { name: 'complete of unknown id → false', code: 'const s = mod.makeTodoStore(); assert.equal(s.complete(99), false);' },
        { name: 'stats', code: "const s = mod.makeTodoStore(); s.add('a'); s.add('b'); s.complete(1); assert.deepStrictEqual(s.stats(), { total: 2, done: 1 });" },
        { name: 'list is a defensive copy', code: "const s = mod.makeTodoStore(); s.add('a'); const out = s.list(); out[0].done = true; out.push({ id: 99 }); assert.deepStrictEqual(s.stats(), { total: 1, done: 0 }, 'mutating the returned list must not affect the store'); assert.equal(s.list()[0].done, false);" },
      ],
      hints: [
        'Private state: a todos array AND a nextId counter.',
        'list() must copy two levels: a new array (`map`) of new objects (`{ ...t }`).',
        'complete() uses find; returning false instead of throwing is a design choice the tests pin down.',
      ],
      explanation:
        'The defensive-copy test is the heart of this challenge: returning `todos` directly would let callers reach around the API and mutate private state, silently breaking `stats`. `todos.map((t) => ({ ...t }))` copies the array *and* each object — one level of spread per level of mutability you need to protect. This store is the in-memory seed of every CRUD backend you will write.',
    }),
  ]
);

// ---------- Lesson: dates ----------

const datesLesson = lesson(
  'dates',
  'Dates Without Tears',
  `
## Dates, deterministically

A \`Date\` is a wrapper around one number: milliseconds since 1970-01-01T00:00:00Z (the *epoch*). For predictable code — and testable code — construct dates from **fixed ISO strings with a Z** (UTC) and read them with **UTC getters**:

\`\`\`js
const d = new Date('2024-03-15T00:00:00Z');
d.getTime();          // 1710460800000 — ms since epoch
d.getUTCFullYear();   // 2024
d.getUTCMonth();      // 2   ← MARCH! months are 0-indexed
d.getUTCDate();       // 15  — day of month
d.getUTCDay();        // 5   — day of week (0 = Sunday)
d.toISOString();      // '2024-03-15T00:00:00.000Z'
\`\`\`

Line by line: the \`Z\` suffix pins the string to UTC, so the same code gives the same answers on every machine in every timezone. \`getUTCMonth\` returning 2 for March is the most famous Date trap — months run 0-11 while days of the month run 1-31. \`getUTCDay\` is the *weekday* (0-6 from Sunday), a different thing from \`getUTCDate\`.

Date math works through milliseconds:

\`\`\`js
const MS_PER_DAY = 86400000;  // 24 * 60 * 60 * 1000
const diffDays = Math.round((b.getTime() - a.getTime()) / MS_PER_DAY);
const later = new Date(d.getTime() + 7 * MS_PER_DAY);   // a week later
later.toISOString().slice(0, 10);                        // 'YYYY-MM-DD'
\`\`\`

### Common mistakes

- \`Date.now()\` or \`new Date()\` in logic you want to test — inject the "current" date as a parameter instead.
- Local getters (\`getMonth\`, \`getDate\`) on UTC data — answers change with the machine's timezone.
- Forgetting months are 0-indexed when constructing from parts.
`,
  [
    quiz({
      slug: 'quiz-month-index',
      prompt: "What does `new Date('2024-12-25T00:00:00Z').getUTCMonth()` return?",
      options: ['`12`', '`11`', "`'December'`", '`25`'],
      answer: 1,
      explanation:
        'Months are 0-indexed: January is 0, December is 11. Days of the month are 1-indexed. This asymmetry causes endless off-by-one bugs — any time you convert a month to a name or a label, the 0-index must be accounted for.',
    }),
    quiz({
      slug: 'quiz-gettime',
      prompt: 'What does `date.getTime()` return?',
      options: [
        'The time portion as a string like "14:30"',
        'Milliseconds elapsed since 1970-01-01T00:00:00Z — the single number the Date wraps',
        'Seconds since the year 0',
        'The timezone offset',
      ],
      answer: 1,
      explanation:
        'Every Date is really just this one number; the getters are projections of it. That makes `getTime()` the foundation of all date arithmetic: differences, comparisons, and offsets all operate on milliseconds and then convert back.',
    }),
    quiz({
      slug: 'quiz-date-now-tests',
      skills: ['timestamps'],
      prompt: 'Why should `dueInDays(task)` take a `nowIso` parameter instead of calling `Date.now()` inside?',
      options: [
        '`Date.now()` is slow',
        'Functions that read the real clock give different answers every run — untestable and irreproducible; injecting "now" makes them pure and deterministic',
        '`Date.now()` only works in browsers',
        'Parameters are always faster than function calls',
      ],
      answer: 1,
      explanation:
        'A hidden clock read is a hidden input: the same arguments produce different results tomorrow, so tests flake and bugs can’t be replayed. Passing "now" in makes the function a pure calculation — the caller (and the test) controls time. This is dependency injection in its smallest form.',
    }),
    quiz({
      slug: 'quiz-day-vs-date',
      prompt: "For `new Date('2024-03-15T00:00:00Z')` (a Friday), what do `getUTCDay()` and `getUTCDate()` return respectively?",
      difficulty: 2,
      options: ['`15` and `5`', '`5` and `15`', "`'Friday'` and `15`", '`4` and `15`'],
      answer: 1,
      explanation:
        'The confusingly-named pair: `getUTCDay()` is the day of the WEEK (0 = Sunday, so Friday is 5); `getUTCDate()` is the day of the MONTH (15). Misreading one for the other produces plausible-looking wrong numbers, the worst kind.',
    }),
    quiz({
      slug: 'quiz-invalid-date',
      prompt: "What does `new Date('not a date')` produce?",
      difficulty: 2,
      options: [
        'It throws a TypeError',
        '`null`',
        'An "Invalid Date" object whose `getTime()` is `NaN` — and it does NOT throw',
        'The current date and time',
      ],
      answer: 2,
      explanation:
        'Unparseable input yields a real Date object in a broken state: every getter returns NaN and `toISOString()` is what finally throws. Because construction fails *silently*, boundary code should check `Number.isNaN(d.getTime())` right after parsing untrusted date strings.',
    }),
    outputEx({
      slug: 'output-date-getters',
      code: code`
        const d = new Date('2024-07-04T12:30:00Z');
        console.log(d.getUTCFullYear());
        console.log(d.getUTCMonth());
        console.log(d.getUTCDate());
        console.log(d.getUTCHours());
        console.log(d.toISOString());
      `,
      explanation:
        'Year 2024; July is month 6 (0-indexed!); day-of-month 4; hour 12 UTC. `toISOString` always renders UTC with milliseconds: 2024-07-04T12:30:00.000Z. The fixed Z-suffixed input makes every one of these answers machine-independent.',
    }),
    outputEx({
      slug: 'output-date-math',
      skills: ['date-math'],
      difficulty: 2,
      code: code`
        const MS_PER_DAY = 86400000;
        const start = new Date('2024-01-01T00:00:00Z');
        const end = new Date('2024-01-15T00:00:00Z');
        console.log(end.getTime() - start.getTime());
        console.log((end.getTime() - start.getTime()) / MS_PER_DAY);
        const next = new Date(start.getTime() + 2 * MS_PER_DAY);
        console.log(next.toISOString().slice(0, 10));
      `,
      hints: ['86400000 ms per day; toISOString().slice(0, 10) yields YYYY-MM-DD.'],
      explanation:
        '14 days apart is 14 × 86400000 = 1209600000 ms, dividing back gives 14. Adding 2 days of milliseconds to Jan 1 lands on Jan 3, and slicing the first 10 chars of the ISO string is the standard way to format YYYY-MM-DD.',
    }),
    ...variants(
      [
        {
          slug: 'year-of',
          fn: 'yearOf',
          desc: "takes an ISO date string (always with a `Z`) and returns the UTC year as a number, e.g. `'2024-03-15T00:00:00Z'` → `2024`",
          cases: [
            { args: ['2024-03-15T00:00:00Z'], expect: 2024 },
            { args: ['1999-12-31T23:59:59Z'], expect: 1999 },
            { args: ['1999-12-31T23:59:59Z'], expect: 1999, label: 'last second of the year' },
          ],
          sol: "export function yearOf(iso) {\n  return new Date(iso).getUTCFullYear();\n}",
          nudge: "Build a Date from the string and read the year with a UTC getter.",
          hint: 'Construct the Date, call getUTCFullYear().',
          why: 'Constructing from the full ISO-with-Z string and reading with the UTC getter keeps the answer timezone-independent — the local `getFullYear()` could return 1999 OR 2000 for that New Year’s Eve timestamp depending on the machine.',
        },
        {
          slug: 'format-ymd',
          skills: ['timestamps'],
          fn: 'formatYMD',
          desc: "takes an ISO datetime string and returns just the UTC calendar date as `'YYYY-MM-DD'`, e.g. `'2024-03-05T14:30:00Z'` → `'2024-03-05'`",
          cases: [
            { args: ['2024-03-05T14:30:00Z'], expect: '2024-03-05' },
            { args: ['2024-12-25T00:00:00Z'], expect: '2024-12-25' },
            { args: ['2024-12-31T23:59:59.999Z'], expect: '2024-12-31', label: 'the end of the day stays on that date' },
          ],
          sol: "export function formatYMD(iso) {\n  return new Date(iso).toISOString().slice(0, 10);\n}",
          nudge: "The canonical ISO string already starts with the date part you need.",
          hint: 'toISOString() always starts with YYYY-MM-DD — slice it.',
          why: '`toISOString()` is normalized and zero-padded by spec, so slicing its first 10 characters is the most reliable YYYY-MM-DD formatter — no manual padding of single-digit months, no locale surprises from `toLocaleDateString`.',
        },
        {
          slug: 'month-name',
          fn: 'monthName',
          desc: "takes an ISO date string and returns the English UTC month name: `'January'` ... `'December'`. E.g. `'2024-03-15T00:00:00Z'` → `'March'`",
          cases: [
            { args: ['2024-03-15T00:00:00Z'], expect: 'March' },
            { args: ['2024-01-01T00:00:00Z'], expect: 'January' },
            { args: ['2024-12-31T00:00:00Z'], expect: 'December' },
          ],
          sol: code`
            const MONTHS = [
              'January', 'February', 'March', 'April', 'May', 'June',
              'July', 'August', 'September', 'October', 'November', 'December',
            ];

            export function monthName(iso) {
              return MONTHS[new Date(iso).getUTCMonth()];
            }
          `,
          nudge: "Months come back as numbers from 0 to 11, which index straight into a list of names.",
          hint: 'An array of 12 names, indexed by getUTCMonth() — the 0-indexing becomes an asset.',
          why: 'Here 0-indexed months finally help: `getUTCMonth()` is directly a valid array index, no `- 1` needed. A lookup table beats a 12-branch switch for pure data-to-data mappings.',
        },
        {
          slug: 'is-weekend',
          fn: 'isWeekend',
          desc: "takes an ISO date string and returns `true` when the UTC day is Saturday or Sunday. `'2024-03-16T00:00:00Z'` is a Saturday",
          cases: [
            { args: ['2024-03-16T00:00:00Z'], expect: true },
            { args: ['2024-03-17T00:00:00Z'], expect: true },
            { args: ['2024-03-15T00:00:00Z'], expect: false },
            { args: ['2024-03-18T00:00:00Z'], expect: false },
          ],
          sol: code`
            export function isWeekend(iso) {
              const day = new Date(iso).getUTCDay();
              return day === 0 || day === 6;
            }
          `,
          nudge: "Read the UTC day of the week and check for the two weekend values.",
          hint: 'getUTCDay(): 0 is Sunday, 6 is Saturday.',
          why: '`getUTCDay()` numbers the week from Sunday = 0, so the weekend is the pair {0, 6} — not {6, 7}. Business-day logic (deadlines, SLA timers, delivery estimates) is built on exactly this check.',
        },
        {
          slug: 'days-between',
          skills: ['date-math'],
          fn: 'daysBetween',
          desc: 'takes two ISO date strings and returns the whole number of days from the first to the second (positive when the second is later). Use getTime() and 86400000 ms per day with Math.round',
          cases: [
            { args: ['2024-01-01T00:00:00Z', '2024-01-15T00:00:00Z'], expect: 14 },
            { args: ['2024-01-15T00:00:00Z', '2024-01-01T00:00:00Z'], expect: -14 },
            { args: ['2024-02-28T00:00:00Z', '2024-03-01T00:00:00Z'], expect: 2 },
            { args: ['2024-05-05T00:00:00Z', '2024-05-05T00:00:00Z'], expect: 0 },
          ],
          sol: code`
            const MS_PER_DAY = 86400000;

            export function daysBetween(fromIso, toIso) {
              const from = new Date(fromIso).getTime();
              const to = new Date(toIso).getTime();
              return Math.round((to - from) / MS_PER_DAY);
            }
          `,
          nudge: "Turn both dates into milliseconds, subtract, and convert to days.",
          hint: 'Subtract the getTime() values, divide by 86400000, Math.round.',
          why: 'All date differences reduce to millisecond subtraction. The leap-year test (2024-02-28 → 03-01 is 2 days, because Feb 29 exists) passes with zero special-casing — the epoch milliseconds already encode the calendar. Math.round guards against daylight-saving-length days when inputs aren’t pure UTC.',
        },
        {
          slug: 'add-days',
          skills: ['date-math'],
          fn: 'addDays',
          desc: "takes an ISO date string and a day count (possibly negative) and returns the resulting UTC date as `'YYYY-MM-DD'`, e.g. `('2024-01-30T00:00:00Z', 3)` → `'2024-02-02'`",
          cases: [
            { args: ['2024-01-30T00:00:00Z', 3], expect: '2024-02-02' },
            { args: ['2024-03-01T00:00:00Z', -1], expect: '2024-02-29' },
            { args: ['2024-12-30T00:00:00Z', 5], expect: '2025-01-04' },
          ],
          sol: code`
            const MS_PER_DAY = 86400000;

            export function addDays(iso, days) {
              const t = new Date(iso).getTime() + days * MS_PER_DAY;
              return new Date(t).toISOString().slice(0, 10);
            }
          `,
          nudge: "Work in milliseconds: move the timestamp by whole days and format the result as a date.",
          hint: 'getTime() + days * 86400000, wrap in new Date, format with toISOString().slice(0, 10).',
          why: 'Adding at the millisecond level delegates every hard calendar question — month ends, leap days (note 2024-03-01 minus a day is Feb 29), year rollovers — to the Date engine. Hand-incrementing the day-of-month field is how the classic "Jan 32nd" bugs are born.',
        },
        {
          slug: 'compare-dates',
          skills: ['timestamps'],
          fn: 'earliest',
          desc: 'takes an array of ISO date strings and returns the earliest one (the original string). Assume non-empty input',
          cases: [
            { args: [['2024-05-01T00:00:00Z', '2024-01-15T00:00:00Z', '2024-03-10T00:00:00Z']], expect: '2024-01-15T00:00:00Z' },
            { args: [['2024-01-01T00:00:00Z']], expect: '2024-01-01T00:00:00Z' },
            { args: [['2024-01-01T00:00:00Z', '2023-12-31T23:00:00-02:00']], expect: '2024-01-01T00:00:00Z', label: 'offsets are compared as instants' },
          ],
          sol: code`
            export function earliest(isoDates) {
              let best = isoDates[0];
              for (const iso of isoDates) {
                if (new Date(iso).getTime() < new Date(best).getTime()) best = iso;
              }
              return best;
            }
          `,
          nudge: "Compare the dates as points in time, but return the original string of the winner.",
          hint: 'Track the best-so-far string; compare via getTime().',
          why: 'Comparing through `getTime()` is explicit and always correct. (Full ISO-with-Z strings of the same format also sort correctly as plain strings — a useful property of the format — but converting to numbers states the intent and survives mixed formats.)',
        },
        {
          slug: 'day-name',
          fn: 'dayName',
          desc: "takes an ISO date string and returns the English UTC weekday name (`'Sunday'` ... `'Saturday'`). `'2024-03-15T00:00:00Z'` is a Friday",
          cases: [
            { args: ['2024-03-15T00:00:00Z'], expect: 'Friday' },
            { args: ['2024-03-17T00:00:00Z'], expect: 'Sunday' },
            { args: ['2024-03-16T00:00:00Z'], expect: 'Saturday' },
          ],
          sol: code`
            const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

            export function dayName(iso) {
              return DAYS[new Date(iso).getUTCDay()];
            }
          `,
          nudge: "Weekdays come back as numbers starting with Sunday; use them as an index into a list of names.",
          hint: 'A 7-element lookup array indexed by getUTCDay() — remember it starts at Sunday.',
          why: 'Same lookup-table shape as monthName, with the crucial detail that `getUTCDay()` numbers from Sunday, not Monday — put Monday first in the array and every label shifts by one day, a bug that looks right six days a week in testing.',
        },
        {
          slug: 'last-day-of-month',
          skills: ['date-math'],
          fn: 'lastDayOfMonth',
          desc: "takes an ISO date string and returns the number of days in that UTC month, e.g. February 2024 → `29` (leap year). Hint: `Date.UTC(year, month + 1, 0)` is the timestamp of the LAST day of `month`",
          cases: [
            { args: ['2024-02-10T00:00:00Z'], expect: 29 },
            { args: ['2023-02-10T00:00:00Z'], expect: 28 },
            { args: ['2024-04-01T00:00:00Z'], expect: 30 },
            { args: ['2024-01-31T00:00:00Z'], expect: 31 },
          ],
          sol: code`
            export function lastDayOfMonth(iso) {
              const d = new Date(iso);
              return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
            }
          `,
          nudge: "Ask the Date engine for the day before the 1st of the next month.",
          hint: 'Day 0 of NEXT month rolls back to the final day of this one; read it with getUTCDate().',
          why: "`Date.UTC(y, m + 1, 0)` exploits Date's field normalization: day 0 is 'one before day 1', i.e. the last day of the previous month. The engine handles 28/29/30/31 and leap years — encoding those rules yourself is a rite of passage nobody needs.",
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'format-long',
      title: 'Human-readable date',
      prompt:
        "Export `formatLong(iso)` returning `'<MonthName> <day>, <year>'` using UTC values — e.g. `'2024-03-05T00:00:00Z'` → `'March 5, 2024'` (day without leading zero).",
      fn: 'formatLong',
      cases: [
        { args: ['2024-03-05T00:00:00Z'], expect: 'March 5, 2024' },
        { args: ['1999-12-31T00:00:00Z'], expect: 'December 31, 1999' },
        { args: ['2024-01-01T00:00:00Z'], expect: 'January 1, 2024' },
      ],
      starter: 'export function formatLong(iso) {\n  // your code here\n}\n',
      solution: code`
        const MONTHS = [
          'January', 'February', 'March', 'April', 'May', 'June',
          'July', 'August', 'September', 'October', 'November', 'December',
        ];

        export function formatLong(iso) {
          const d = new Date(iso);
          return \`\${MONTHS[d.getUTCMonth()]} \${d.getUTCDate()}, \${d.getUTCFullYear()}\`;
        }
      `,
      hints: ["Three UTC parts: month name, day without padding, and year, assembled into one string.", 'Month lookup table + getUTCDate() (already unpadded) + getUTCFullYear() in one template literal.'],
      explanation:
        '`getUTCDate()` returns a plain number, so "5" needs no de-padding — unlike slicing it from the ISO string, which would give "05". Choosing getters vs string slicing depends on the target format: machine formats slice the ISO string; human formats use the numeric getters.',
    }),
    fnEx({
      slug: 'quarter-of',
      title: 'Fiscal quarter',
      prompt:
        "Export `quarterOf(iso)` returning the calendar quarter 1-4 of the UTC month: Jan-Mar → 1, Apr-Jun → 2, Jul-Sep → 3, Oct-Dec → 4.",
      fn: 'quarterOf',
      cases: [
        { args: ['2024-01-15T00:00:00Z'], expect: 1 },
        { args: ['2024-03-31T00:00:00Z'], expect: 1 },
        { args: ['2024-04-01T00:00:00Z'], expect: 2 },
        { args: ['2024-09-30T00:00:00Z'], expect: 3 },
        { args: ['2024-10-01T00:00:00Z'], expect: 4 },
      ],
      starter: 'export function quarterOf(iso) {\n  // your code here\n}\n',
      solution: code`
        export function quarterOf(iso) {
          return Math.floor(new Date(iso).getUTCMonth() / 3) + 1;
        }
      `,
      hints: ["Every three months form one quarter; work from the 0-based month number.", 'Months 0-2 are Q1, 3-5 Q2... integer-divide the 0-indexed month by 3, then + 1.'],
      explanation:
        'The arithmetic trick: 0-indexed months divide evenly into quarters with `Math.floor(month / 3)`, giving 0-3, then `+ 1` humanizes it. The boundary tests (Mar 31 vs Apr 1, Sep 30 vs Oct 1) pin the edges where off-by-one bugs live.',
    }),
    fnEx({
      slug: 'sort-dates-asc',
      skills: ['timestamps', 'immutability'],
      title: 'Sort ISO dates',
      prompt:
        'Export `sortDatesAsc(isoDates)` returning a NEW array of the ISO strings sorted earliest-first (do not mutate the input). Compare via `getTime()`.',
      fn: 'sortDatesAsc',
      cases: [
        {
          args: [['2024-05-01T00:00:00Z', '2024-01-15T00:00:00Z', '2024-03-10T00:00:00Z']],
          expect: ['2024-01-15T00:00:00Z', '2024-03-10T00:00:00Z', '2024-05-01T00:00:00Z'],
        },
        { args: [[]], expect: [] },
        { args: [['2024-01-01T23:00:00-05:00', '2024-01-02T00:00:00Z', '2023-06-01T00:00:00Z']], expect: ['2023-06-01T00:00:00Z', '2024-01-02T00:00:00Z', '2024-01-01T23:00:00-05:00'], label: 'offsets sort by instant, not by text' },
      ],
      starter: 'export function sortDatesAsc(isoDates) {\n  // your code here\n}\n',
      solution: code`
        export function sortDatesAsc(isoDates) {
          return [...isoDates].sort(
            (a, b) => new Date(a).getTime() - new Date(b).getTime()
          );
        }
      `,
      hints: ['Copy first (`[...arr]`) — sort mutates in place.', 'The comparator subtracts timestamps: negative means a comes first.'],
      explanation:
        'Two habits combine here: copy-before-sort (because `Array.prototype.sort` mutates, and the caller’s array is not yours to reorder) and the numeric comparator over `getTime()`. Sorting timelines — posts, events, messages — is this exact function with different field access.',
    }),
    fnEx({
      slug: 'age-in-days',
      reviewOf: 'errors-modules/modules-and-data/dates/due-status-challenge',
      skills: ['date-math'],
      title: 'Age of a record',
      prompt:
        "Export `ageInDays(createdIso, nowIso)` returning how many whole days old a record is — `Math.floor` of the millisecond difference divided by 86400000. A record created 36 hours ago is 1 day old.",
      fn: 'ageInDays',
      cases: [
        { args: ['2024-03-10T00:00:00Z', '2024-03-15T00:00:00Z'], expect: 5 },
        { args: ['2024-03-14T12:00:00Z', '2024-03-16T00:00:00Z'], expect: 1 },
        { args: ['2024-03-15T00:00:00Z', '2024-03-15T23:00:00Z'], expect: 0 },
      ],
      starter: 'export function ageInDays(createdIso, nowIso) {\n  // your code here\n}\n',
      solution: code`
        const MS_PER_DAY = 86400000;

        export function ageInDays(createdIso, nowIso) {
          const diff = new Date(nowIso).getTime() - new Date(createdIso).getTime();
          return Math.floor(diff / MS_PER_DAY);
        }
      `,
      hints: ["Only completed days count, so round down.", 'Same subtraction as daysBetween, but Math.floor — partial days don’t count toward age.'],
      explanation:
        'The rounding mode is the design decision: `floor` means "completed days only", so 36 hours is 1 day and 23 hours is 0 — matching how people read "N days old". `round` would call 36 hours "2 days". Pick floor/round/ceil deliberately per use case; they differ on every partial day.',
    }),
    codeEx({
      slug: 'due-status-challenge',
      skills: ['date-math'],
      title: 'Challenge: due-date status',
      prompt: code`
        Export \`dueStatus(dueIso, nowIso)\` comparing a task's due date to an injected "now" (both full ISO strings with Z). Compute the whole-day difference (due minus now, via getTime and 86400000, Math.round) and return:
        - \`'overdue'\` when the difference is negative
        - \`'due-today'\` when it is 0
        - \`'due-soon'\` when it is 1 to 3 days
        - \`'ok'\` for anything later
      `,
      difficulty: 3,
      starter: 'export function dueStatus(dueIso, nowIso) {\n  // your code here\n}\n',
      solution: code`
        const MS_PER_DAY = 86400000;

        export function dueStatus(dueIso, nowIso) {
          const diffDays = Math.round(
            (new Date(dueIso).getTime() - new Date(nowIso).getTime()) / MS_PER_DAY
          );
          if (diffDays < 0) return 'overdue';
          if (diffDays === 0) return 'due-today';
          if (diffDays <= 3) return 'due-soon';
          return 'ok';
        }
      `,
      tests: [
        { name: 'exports dueStatus', code: "assert.equal(typeof mod.dueStatus, 'function', 'export dueStatus');" },
        { name: 'overdue', code: "assert.equal(mod.dueStatus('2024-03-10T00:00:00Z', '2024-03-15T00:00:00Z'), 'overdue');" },
        { name: 'due today', code: "assert.equal(mod.dueStatus('2024-03-15T00:00:00Z', '2024-03-15T00:00:00Z'), 'due-today');" },
        { name: 'due soon boundaries', code: "assert.equal(mod.dueStatus('2024-03-16T00:00:00Z', '2024-03-15T00:00:00Z'), 'due-soon'); assert.equal(mod.dueStatus('2024-03-18T00:00:00Z', '2024-03-15T00:00:00Z'), 'due-soon');" },
        { name: 'ok at 4+ days', code: "assert.equal(mod.dueStatus('2024-03-19T00:00:00Z', '2024-03-15T00:00:00Z'), 'ok');" },
        { name: 'works across a month boundary', code: "assert.equal(mod.dueStatus('2024-04-01T00:00:00Z', '2024-03-30T00:00:00Z'), 'due-soon');" },
      ],
      hints: [
        'First compute diffDays exactly like daysBetween; then it is a pure classification problem.',
        'Order the branches from most negative to most positive — each check can then be a simple threshold.',
        'The 3/4 day boundary: 3 is still due-soon, 4 is ok.',
      ],
      explanation:
        'Injecting `nowIso` is what makes a time-dependent feature testable: the tests freeze "now" at a chosen instant and every boundary can be pinned exactly. The function decomposes into the two skills of this lesson — millisecond subtraction for the difference, then an ordered threshold ladder for classification. In the real app, only the outermost caller touches the actual clock: `dueStatus(task.due, new Date().toISOString())`.',
    }),
  ]
);

// ---------- Lesson: regex-basics ----------

const regexLesson = lesson(
  'regex-basics',
  'Regex: test, match, replace',
  `
## Pattern matching, minimally

A regular expression describes a text pattern. You need a small, honest subset:

\`\`\`js
/\\d/.test('abc123')        // true  — is there a digit anywhere?
/^\\d+$/.test('123')        // true  — ONLY digits, start (^) to end ($)
'a1b22'.match(/\\d+/g)      // ['1', '22']  — all digit runs (g = global)
'a1b2'.replace(/\\d/g, '#') // 'a#b#'
'post-123'.match(/(\\d+)$/) // the (capture group) grabs '123'
\`\`\`

The pieces used above: \`\\d\` is any digit, \`+\` means "one or more of the previous thing", \`^\` and \`$\` anchor the pattern to the start/end of the string, \`g\` makes match/replace find **all** occurrences instead of the first, and parentheses **capture** part of the match for extraction.

### Worked example: extracting an id

\`\`\`js
function idFromSlug(slug) {          // 'post-123' → 123
  const m = slug.match(/(\\d+)$/);   // digits at the END
  return m ? Number(m[1]) : null;   // m[1] = first capture group
}
\`\`\`

Line by line: \`match\` returns \`null\` when nothing matches — always handle it. On success, \`m[0]\` is the whole match and \`m[1]\` is the first parenthesized group. \`Number(...)\` converts the captured text.

Also useful: \`[a-z]\` character ranges, \`\\s\` whitespace, \`.\` any character, \`?\` optional.

### Common mistakes

- Forgetting \`^...$\` anchors: \`/\\d+/.test('abc1')\` is true — it asks "contains", not "is".
- Forgetting the \`g\` flag on \`replace\`, which then replaces only the first occurrence.
- Not handling \`match\` returning \`null\`.
`,
  [
    quiz({
      slug: 'quiz-test-return',
      prompt: 'What does `/\\d+/.test("abc")` return?',
      options: ['`null`', '`false`', "`['abc']`", '`0`'],
      answer: 1,
      explanation:
        '`.test` is the yes/no method: a boolean, nothing more. `"abc"` contains no digit, so false. When you only need existence, prefer `test` over `match` — no null-handling required.',
    }),
    quiz({
      slug: 'quiz-anchors',
      skills: ['regex-basics'],
      prompt: 'Why does `/\\d+/.test("item42")` return `true`, and how do you make a pattern that only accepts ALL-digit strings?',
      options: [
        'It is a bug in the engine, because `test` is supposed to check the whole string from its first character to its last',
        'Unanchored patterns match anywhere inside the string; anchor with `/^\\d+$/` to require digits from start to end',
        'Add the `g` flag',
        'Use `.match` instead of `.test`',
      ],
      answer: 1,
      explanation:
        'A regex scans for its pattern *anywhere* unless told otherwise — "item42" contains the digit run "42", so the unanchored test passes. `^` pins the match to the start and `$` to the end, leaving no room for other characters. Forgotten anchors are the top validation-regex bug.',
    }),
    quiz({
      slug: 'quiz-match-null',
      prompt: "What does `'hello'.match(/\\d+/)` return?",
      options: ["`[]`", '`null` — and reading `[0]` from it would throw', "`['']`", '`false`'],
      answer: 1,
      explanation:
        '`match` returns `null` on no match, not an empty array — so `s.match(re)[0]` is a TypeError waiting for the first non-matching input. Either check the result first or use optional chaining: `s.match(re)?.[0]`.',
    }),
    quiz({
      slug: 'quiz-global-flag',
      skills: ['regex-basics'],
      prompt: "What is the difference between `'a1b2'.replace(/\\d/, '#')` and `'a1b2'.replace(/\\d/g, '#')`?",
      options: [
        'No difference',
        "Without `g` only the FIRST match is replaced ('a#b2'); with `g` all matches are ('a#b#')",
        'The `g` flag makes the pattern case-insensitive, so both results are \'a#b#\' whatever the input',
        'Without `g` replace throws on multiple matches',
      ],
      answer: 1,
      explanation:
        "`replace` with a non-global regex stops after one substitution — a notorious silent bug since the code works perfectly on single-occurrence test data. The `g` flag means 'all occurrences'. (For plain strings, `replaceAll` is the modern alternative.)",
    }),
    quiz({
      slug: 'quiz-escape-dot',
      prompt: 'Why does `/v1.2/.test("v132")` return `true`, and what pattern tests for the literal text "v1.2"?',
      difficulty: 2,
      options: [
        'It is a browser bug; the pattern is fine, because `.` only ever matches a literal dot character in a regex',
        'An unescaped `.` matches ANY character, so it matched the 3; escape it as `/v1\\.2/` for a literal dot',
        'The pattern needs the `g` flag',
        '`test` ignores punctuation by default',
      ],
      answer: 1,
      explanation:
        "The dot is a wildcard — `v1.2` means 'v1, any character, 2', which 'v132' satisfies. `\\.` turns it back into a literal period. Dots in version numbers, filenames, and domains are the most common place this wildcard silently over-matches.",
    }),
    outputEx({
      slug: 'output-regex-basics',
      code: code`
        console.log(/\\d/.test('abc'));
        console.log(/\\d/.test('a1c'));
        console.log(/^cat/.test('catalog'));
        console.log(/^cat$/.test('catalog'));
        console.log('x9y88z'.match(/\\d+/g).join(','));
      `,
      explanation:
        "No digit in 'abc' (false); one in 'a1c' (true). 'catalog' starts with 'cat' so the start-anchored test passes, but with both anchors the whole string must BE 'cat' — false. The global match collects every digit run: '9' and '88'.",
    }),
    outputEx({
      slug: 'output-capture-group',
      skills: ['regex-basics'],
      difficulty: 2,
      code: code`
        const m = 'order-2024-0042'.match(/order-(\\d{4})-(\\d+)/);
        console.log(m[0]);
        console.log(m[1]);
        console.log(m[2]);
        console.log(Number(m[2]));
      `,
      hints: ['m[0] is the entire match; m[1] and m[2] are the parenthesized groups in order. \\d{4} is exactly four digits.'],
      explanation:
        'The full match occupies index 0, then each capture group in left-to-right order: the four-digit year "2024", then the digit run "0042". `Number("0042")` strips the leading zeros → 42. Capture groups are how regex goes from "does it match" to "pull the pieces out".',
    }),
    ...variants(
      [
        {
          slug: 'has-digit',
          fn: 'hasDigit',
          desc: 'returns `true` when the string contains at least one digit',
          cases: [
            { args: ['abc1'], expect: true },
            { args: ['abc'], expect: false },
            { args: ['42'], expect: true },
            { args: [''], expect: false },
          ],
          sol: 'export function hasDigit(s) {\n  return /\\d/.test(s);\n}',
          nudge: "You only need to know whether a digit appears anywhere.",
          hint: 'One \\d, no anchors — "contains" is the unanchored default.',
          why: '`test` with an unanchored single `\\d` asks exactly "is there a digit anywhere?" — password rules, input heuristics, and validators compose from tiny checks like this.',
        },
        {
          slug: 'is-digits-only',
          skills: ['regex-basics'],
          fn: 'isDigitsOnly',
          desc: 'returns `true` when the string is non-empty and consists ONLY of digits',
          cases: [
            { args: ['123'], expect: true },
            { args: ['12a3'], expect: false },
            { args: [''], expect: false },
            { args: ['007'], expect: true },
          ],
          sol: 'export function isDigitsOnly(s) {\n  return /^\\d+$/.test(s);\n}',
          nudge: "The whole string must be digits, and the empty string must fail.",
          hint: 'Anchor both ends and use + (one or more) so the empty string fails.',
          why: 'The three pieces each earn their place: `^`/`$` forbid any non-digit sneaking in at the edges, and `+` (rather than `*`) requires at least one digit, rejecting the empty string. This is the pattern for ids arriving as URL path segments.',
        },
        {
          slug: 'extract-digits',
          skills: ['regex-basics'],
          fn: 'extractDigits',
          desc: "returns all digits of the string concatenated, e.g. `'a1b22c'` → `'122'`, and `''` when there are none",
          cases: [
            { args: ['a1b22c'], expect: '122' },
            { args: ['no digits'], expect: '' },
            { args: ['(555) 123-4567'], expect: '5551234567' },
          ],
          sol: code`
            export function extractDigits(s) {
              const m = s.match(/\\d/g);
              return m ? m.join('') : '';
            }
          `,
          nudge: "Find every digit and join them together; a string with no digits returns ''.",
          hint: 'match(/\\d/g) gives an array of single digits — or null, which you must handle.',
          why: 'The global match collects every digit, and the null-guard turns "no match" into the sensible empty string. Normalizing phone numbers (the third case) is this function’s day job. An equivalent: `s.replace(/\\D/g, "")` — delete all NON-digits.',
        },
        {
          slug: 'is-emailish',
          skills: ['regex-basics', 'crud-validation'],
          fn: 'isEmailish',
          desc: "loosely validates an email with ONE regex: one or more non-space/non-@ characters, then `@`, then more such characters, a literal dot, and more such characters. Use the pattern `/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/`",
          cases: [
            { args: ['ada@example.com'], expect: true },
            { args: ['no-at.com'], expect: false },
            { args: ['a b@x.com'], expect: false },
            { args: ['x@domain'], expect: false },
            { args: ['x@sub.domain.io'], expect: true },
          ],
          sol: 'export function isEmailish(s) {\n  return /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(s);\n}',
          nudge: "Describe the three parts in order (name, @, domain with a dot) and anchor both ends.",
          hint: '[^\\s@] is a negated character class: any char EXCEPT whitespace and @. The dot must be escaped: \\.',
          why: 'Reading the pattern: `[^\\s@]+` = a run of characters that are neither whitespace nor `@`; the escaped `\\.` is a literal dot (unescaped `.` matches anything). This deliberately loose shape — something@something.something — is what practical forms use; real validation is clicking the confirmation link.',
        },
        {
          slug: 'id-from-slug',
          reviewOf: 'errors-modules/modules-and-data/regex-basics/parse-route-challenge',
          skills: ['regex-basics'],
          fn: 'idFromSlug',
          desc: "extracts the trailing numeric id from a slug as a NUMBER: `'post-123'` → `123`. Return `null` when the slug does not end in digits",
          cases: [
            { args: ['post-123'], expect: 123 },
            { args: ['user-7'], expect: 7 },
            { args: ['about'], expect: null },
            { args: ['v2-intro'], expect: null },
          ],
          sol: code`
            export function idFromSlug(slug) {
              const m = slug.match(/(\\d+)$/);
              return m ? Number(m[1]) : null;
            }
          `,
          nudge: "The digits must be at the very end; capture them and convert to a number.",
          hint: 'Capture (\\d+) anchored to the end with $; convert m[1] with Number.',
          why: "The `$` anchor is what rejects 'v2-intro' — it has digits, but not at the end. Capture + convert + null-on-miss is the complete extraction idiom: routing layers pull entity ids out of URLs exactly this way.",
        },
        {
          slug: 'mask-digits',
          fn: 'maskDigits',
          desc: "replaces every digit with `'*'`, e.g. `'card 1234'` → `'card ****'`",
          cases: [
            { args: ['card 1234'], expect: 'card ****' },
            { args: ['no digits'], expect: 'no digits' },
            { args: ['1a2b3'], expect: '*a*b*'},
          ],
          sol: "export function maskDigits(s) {\n  return s.replace(/\\d/g, '*');\n}",
          nudge: "Replace every digit, not just the first one.",
          hint: 'replace with /\\d/g — the g flag is the whole exercise.',
          why: 'Without `g`, only the 1 in "1234" would be masked — the classic partial-redaction bug, dangerous precisely because the output still looks redacted. Regex `replace` shines where plain `replaceAll` cannot: the thing being replaced is a *pattern*, not a fixed string.',
        },
        {
          slug: 'normalize-spaces',
          skills: ['regex-basics'],
          fn: 'normalizeSpaces',
          desc: "collapses every run of whitespace to a single space and trims the ends: `'  a   b  '` → `'a b'`",
          cases: [
            { args: ['  a   b  '], expect: 'a b' },
            { args: ['one two'], expect: 'one two' },
            { args: ['tabs\tand\nnewlines'], expect: 'tabs and newlines' },
          ],
          sol: "export function normalizeSpaces(s) {\n  return s.replace(/\\s+/g, ' ').trim();\n}",
          nudge: "Two jobs: collapse each run of whitespace to one space, and remove spaces at the ends.",
          hint: '\\s+ matches a run of ANY whitespace (spaces, tabs, newlines); replace with one space, then trim.',
          why: '`\\s` covers tabs and newlines too — which `replaceAll(\"  \", \" \")` never could, and `+` collapses a whole run in one replacement. Cleaning pasted user input before storage is the canonical use.',
        },
        {
          slug: 'count-words',
          fn: 'countWords',
          desc: 'returns the number of words in the string, where words are runs of non-whitespace. The empty or all-whitespace string has 0 words',
          cases: [
            { args: ['one two three'], expect: 3 },
            { args: ['  padded   out  '], expect: 2 },
            { args: [''], expect: 0 },
            { args: ['   '], expect: 0 },
          ],
          sol: code`
            export function countWords(s) {
              const m = s.match(/\\S+/g);
              return m ? m.length : 0;
            }
          `,
          nudge: "Count runs of non-whitespace; a string with none has 0 words.",
          hint: '\\S (capital) is the opposite of \\s: non-whitespace. Match globally, count the array.',
          why: 'Matching the words (`\\S+` globally) and counting beats splitting on spaces, which produces phantom empty strings for leading/trailing/double whitespace. The capital-letter negations (`\\S`, `\\D`) read as "anything but".',
        },
        {
          slug: 'starts-with-upper',
          fn: 'startsWithUpper',
          desc: 'returns `true` when the string starts with an uppercase letter A-Z',
          cases: [
            { args: ['Hello'], expect: true },
            { args: ['hello'], expect: false },
            { args: ['9Lives'], expect: false },
            { args: [''], expect: false },
          ],
          sol: 'export function startsWithUpper(s) {\n  return /^[A-Z]/.test(s);\n}',
          nudge: "Only the first character matters, and it must be an uppercase letter.",
          hint: 'Anchor to the start with ^ and use the character range [A-Z].',
          why: 'A `^` anchor plus a character range checks exactly one position — the first. Note the empty string: with nothing at position 0 the pattern cannot match, so no special guard is needed; the regex handles the edge case naturally.',
        },
        {
          slug: 'extract-hashtags',
          skills: ['regex-basics'],
          fn: 'extractHashtags',
          desc: "returns an array of all hashtags in the text WITHOUT their `#`, e.g. `'love #js and #regex'` → `['js', 'regex']`, and `[]` when there are none. A hashtag is `#` followed by one or more letters/digits (pattern `/#([a-z0-9]+)/g` on lowercase input; assume lowercase)",
          cases: [
            { args: ['love #js and #regex'], expect: ['js', 'regex'] },
            { args: ['no tags here'], expect: [] },
            { args: ['#one#two'], expect: ['one', 'two'] },
          ],
          sol: code`
            export function extractHashtags(text) {
              const matches = text.match(/#[a-z0-9]+/g);
              return matches ? matches.map((m) => m.slice(1)) : [];
            }
          `,
          nudge: "Find every # followed by word characters, then drop the # from each one.",
          hint: 'Global match keeps the # — strip it afterwards with slice(1). (matchAll gives groups directly, but match+slice is simpler here.)',
          why: 'With the `g` flag, `match` returns whole matches only (groups are dropped), so the pragmatic move is matching `#tag` and slicing the prefix off. The null-to-empty-array normalization at the end means callers can always `.map` the result.',
        },
        {
          slug: 'strip-non-alnum',
          fn: 'stripNonAlnum',
          desc: "removes every character that is not a letter or digit, e.g. `'he!!o, w0rld?'` → `'heow0rld'`",
          cases: [
            { args: ['he!!o, w0rld?'], expect: 'heow0rld' },
            { args: ['abc123'], expect: 'abc123' },
            { args: ['...'], expect: '' },
          ],
          sol: "export function stripNonAlnum(s) {\n  return s.replace(/[^a-zA-Z0-9]/g, '');\n}",
          nudge: "Describe the characters to remove, and replace all of them with nothing.",
          hint: 'A negated class [^a-zA-Z0-9] matches the characters you want GONE; replace them with the empty string.',
          why: 'Deleting with a negated class — "replace everything that is NOT allowed with nothing" — is often simpler than keeping what is allowed. The `g` flag again: without it, only the first `!` would vanish.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'valid-slug',
      skills: ['regex-basics', 'crud-validation'],
      title: 'Validate a URL slug',
      prompt:
        "Export `isValidSlug(s)` returning `true` when `s` consists only of lowercase letters, digits, and hyphens, does not start or end with a hyphen, and is non-empty. Suggested pattern: `/^[a-z0-9]+(-[a-z0-9]+)*$/`.",
      fn: 'isValidSlug',
      cases: [
        { args: ['hello-world'], expect: true },
        { args: ['post-123'], expect: true },
        { args: ['Hello-World'], expect: false },
        { args: ['-leading'], expect: false },
        { args: ['trailing-'], expect: false },
        { args: ['double--hyphen'], expect: false },
        { args: [''], expect: false },
      ],
      difficulty: 2,
      starter: 'export function isValidSlug(s) {\n  // your code here\n}\n',
      solution: 'export function isValidSlug(s) {\n  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s);\n}',
      hints: [
        'Think in segments: one alphanumeric run, then zero or more (hyphen + run) groups.',
        'The segment structure automatically forbids leading, trailing, and doubled hyphens.',
      ],
      explanation:
        'Instead of listing the forbidden placements of hyphens, the pattern describes the legal *structure* — `segment(-segment)*` — and every hyphen rule falls out for free: no leading (the string must start with a segment), no trailing or doubled (each hyphen must be followed by a segment). Describing valid structure usually beats patching exceptions.',
    }),
    fnEx({
      slug: 'swap-name-order',
      skills: ['regex-basics'],
      title: 'Rearrange with capture groups',
      prompt:
        "Export `swapNameOrder(s)` converting `'Last, First'` to `'First Last'` using `replace` with capture groups: pattern `/^(\\w+), (\\w+)$/` and replacement `'$2 $1'`. Return the input unchanged when it doesn't match the pattern.",
      fn: 'swapNameOrder',
      cases: [
        { args: ['Lovelace, Ada'], expect: 'Ada Lovelace' },
        { args: ['Hopper, Grace'], expect: 'Grace Hopper' },
        { args: ['just-a-username'], expect: 'just-a-username' },
      ],
      difficulty: 2,
      starter: 'export function swapNameOrder(s) {\n  // your code here\n}\n',
      solution: "export function swapNameOrder(s) {\n  return s.replace(/^(\\w+), (\\w+)$/, '$2 $1');\n}",
      hints: ['In a replacement string, $1 and $2 refer to the capture groups.', 'replace returns the string unchanged when the pattern does not match — no guard needed.'],
      explanation:
        'Capture groups work in replacements too: `$1`/`$2` splice the captured pieces into a new arrangement — a one-line reformat that would otherwise take split/trim/join gymnastics. And `replace` on a non-matching string is a no-op, which handles the fallback case for free.',
    }),
    fnEx({
      slug: 'redact-emails',
      skills: ['regex-basics'],
      title: 'Redact every email',
      prompt:
        "Export `redactEmails(text)` replacing every email-looking token (pattern `/[^\\s@]+@[^\\s@]+\\.[^\\s@]+/g`) with `'[email]'`.",
      fn: 'redactEmails',
      cases: [
        { args: ['contact ada@x.io or grace@navy.mil now'], expect: 'contact [email] or [email] now' },
        { args: ['no emails here'], expect: 'no emails here' },
        { args: ['no emails here, just @ signs and a.b'], expect: 'no emails here, just @ signs and a.b', label: 'text without emails is unchanged' },
      ],
      difficulty: 2,
      starter: 'export function redactEmails(text) {\n  // your code here\n}\n',
      solution: "export function redactEmails(text) {\n  return text.replace(/[^\\s@]+@[^\\s@]+\\.[^\\s@]+/g, '[email]');\n}",
      hints: ["Use the given pattern with the global flag so every email is replaced.", 'Reuse the loose email pattern from isEmailish — minus the anchors, plus the g flag.'],
      explanation:
        'The same pattern serves validation and redaction with two adjustments: anchors come OFF (we are hunting inside text now, not checking a whole string) and `g` goes ON (all occurrences). Knowing when a pattern needs anchors is half of practical regex.',
    }),
    codeEx({
      slug: 'parse-route-challenge',
      skills: ['regex-basics'],
      title: 'Challenge: parse a route',
      prompt: code`
        Export \`parseRoute(path)\` for URL paths shaped like \`'/posts/123'\` or \`'/users/7/comments'\`. Match with the pattern \`/^\\/([a-z]+)\\/(\\d+)(?:\\/([a-z]+))?$/\` (or equivalent) and return:
        - \`{ resource, id, sub }\` — resource as string, id as NUMBER, sub as string or \`null\` when the third segment is absent
        - \`null\` when the path does not match at all
        E.g. \`'/posts/123'\` → \`{ resource: 'posts', id: 123, sub: null }\`; \`'/users/7/comments'\` → \`{ resource: 'users', id: 7, sub: 'comments' }\`.
      `,
      difficulty: 3,
      starter: 'export function parseRoute(path) {\n  // your code here\n}\n',
      solution: code`
        export function parseRoute(path) {
          const m = path.match(/^\\/([a-z]+)\\/(\\d+)(?:\\/([a-z]+))?$/);
          if (!m) return null;
          return {
            resource: m[1],
            id: Number(m[2]),
            sub: m[3] ?? null,
          };
        }
      `,
      tests: [
        { name: 'exports parseRoute', code: "assert.equal(typeof mod.parseRoute, 'function', 'export parseRoute');" },
        { name: 'two segments', code: "assert.deepStrictEqual(mod.parseRoute('/posts/123'), { resource: 'posts', id: 123, sub: null });" },
        { name: 'three segments', code: "assert.deepStrictEqual(mod.parseRoute('/users/7/comments'), { resource: 'users', id: 7, sub: 'comments' });" },
        { name: 'no match → null', code: "assert.equal(mod.parseRoute('/posts'), null); assert.equal(mod.parseRoute('posts/123'), null); assert.equal(mod.parseRoute('/posts/abc'), null);" },
        { name: 'id is a number', code: "assert.strictEqual(mod.parseRoute('/posts/042').id, 42);" },
      ],
      hints: [
        'Slashes inside the pattern must be escaped: \\/ . The (?: ... )? wrapper makes the whole third segment optional without capturing the slash.',
        'When the optional group did not participate, its capture is undefined — convert to null with ?? null.',
        'Convert the id capture with Number().',
      ],
      explanation:
        'This is a toy version of what every web router does: one anchored pattern both *validates* the path shape and *extracts* its parts. The two regex features doing the heavy lifting: `(?: ... )` groups without capturing (so the optional slash doesn’t pollute the captures), and `?` makes that whole group optional — with an unparticipating group yielding `undefined`, normalized to `null` at the boundary. Anchors reject partial matches like `\'posts/123\'` missing its leading slash.',
    }),
  ]
);

export default module_('modules-and-data', 'Modules, Closures, Dates & Regex', [
  esmLesson,
  closuresLesson,
  datesLesson,
  regexLesson,
]);
