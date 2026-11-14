import { lesson, codeEx, fnEx, quiz, outputEx, code, retrieve } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';

// ---------- Lesson: warmup-bridge ----------
// Plain-JavaScript warmup (language: 'js'): TypeScript adds labels to values,
// objects, and functions you already know, so this re-tests exactly those.

// Every item retrieves a key idea from an earlier course (the owner rule); the three marked core keep the warm-up's
// short core set.
const RETRIEVES = {
  'quiz-typeof-null': ['js-fundamentals/values/null-undefined-typeof', 'core'],
  'output-typeof-tour': ['js-fundamentals/values/null-undefined-typeof'],
  'output-copy-vs-reference': ['arrays-objects/objects/shallow-copy-trap'],
  'describe-value': ['js-fundamentals/values/null-undefined-typeof', 'core'],
  'to-number-or-null': ['js-fundamentals/control-flow/guard-clauses'],
  'pick-fields': ['arrays-objects/objects/missing-vs-undefined'],
  'apply-n-times': ['functions-deep/higher-order/callback-contract', 'core'],
  'quiz-no-return-value': ['js-fundamentals/values/return-not-print'],
};

const warmup = lesson(
  'warmup-bridge',
  'Warmup: what this course builds on',
  `
## TypeScript describes JavaScript you already write

TypeScript does not change how code runs. It writes down facts about the JavaScript values you already use and checks them before the program starts. Every type in this course corresponds to something from *JavaScript Fundamentals*, *Arrays & Objects*, and *Functions Deep Dive*:

- **Values and \`typeof\`**: \`number\`, \`string\`, \`boolean\`, \`undefined\`, and \`null\` become the primitive types. The runtime \`typeof\` checks you already write are what TypeScript's **narrowing** follows.
- **Objects**: a TypeScript \`interface\` describes an object's properties. Copying with spread instead of mutating carries over unchanged.
- **Functions**: parameter types, return types, and callback types describe functions you have been passing around since the higher-order functions lessons.

### Worked example

~~~js
function describe(value) {
  if (value === null) return 'null';           // 1. typeof null is 'object', so check it first
  if (Array.isArray(value)) return 'array';    // 2. arrays are objects too
  return typeof value;                         // 3. 'number', 'string', 'boolean', 'object', ...
}
describe(null);   // 'null'
describe([1, 2]); // 'array'
describe(7);      // 'number'
~~~

Line 1 handles JavaScript's oldest quirk: \`typeof null\` is \`'object'\`. Line 2 separates arrays, which \`typeof\` also reports as \`'object'\`. Line 3 trusts \`typeof\` for everything else. In TypeScript, the parameter would be annotated with a union type, and the compiler would track the narrowed type after each \`if\`. The runtime logic stays exactly the same.

### Common mistakes

- **Trusting \`typeof x === 'object'\`** to mean "a plain object". It is also true for \`null\` and arrays.
- **Treating a function with no \`return\` as returning nothing.** It returns \`undefined\`, which TypeScript calls \`void\` in a return position.
- **Assuming \`const\` freezes an object.** \`const\` stops reassignment of the variable; the object's properties can still be mutated.
`,
  [
    quiz({
      slug: 'quiz-typeof-null',
      title: 'typeof null',
      prompt: 'What does `typeof null` evaluate to in JavaScript?',
      options: ["'null'", "'undefined'", "'object'", "'number'"],
      answer: 2,
      skills: ['type-narrowing'],
      hints: ['It is a famous historical bug that can never be fixed.'],
      explanation:
        "`typeof null` is `'object'`, a bug from the first JavaScript engine that was kept for compatibility. So a check like `typeof v === 'object'` lets `null` through, and in TypeScript you narrow out `null` with `v === null` or `v !== null` before touching properties.",
    }),
    outputEx({
      slug: 'output-typeof-tour',
      title: 'A typeof tour',
      code: code`
        const values = [42, 'hi', true, undefined, null, [1], { a: 1 }, () => 1];
        console.log(values.map((v) => typeof v).join(' '));
      `,
      skills: ['type-narrowing'],
      hints: ['Two of these report something surprising; functions get their own answer.'],
      explanation:
        "`typeof` has a short list of answers. Primitives report their own type, functions report `'function'`, and everything else, including `null` and arrays, reports `'object'`. TypeScript narrowing works with these same runtime checks.",
    }),
    outputEx({
      slug: 'output-copy-vs-reference',
      title: 'Copy or shared reference?',
      code: code`
        const original = { name: 'Ada', tags: ['admin'] };
        const alias = original;
        const copy = { ...original, name: 'Grace' };
        alias.name = 'Linus';
        copy.tags.push('beta');
        console.log(original.name, copy.name, original.tags.length);
      `,
      skills: ['immutability'],
      hints: ['Assignment copies the reference; spread copies the top level only.'],
      explanation:
        "`alias` points at the same object, so renaming through it changes `original.name` to 'Linus'. The spread creates a new top-level object, so `copy.name` is independent, but `tags` is still the same array in both objects, and pushing through `copy` grows `original.tags` to 2. TypeScript's `readonly` helps describe these intentions, but at runtime this is still plain JavaScript.",
    }),
    fnEx({
      slug: 'describe-value',
      title: 'A better typeof',
      difficulty: 2,
      prompt:
        "Export `describeValue(v)` returning `'null'` for null, `'array'` for arrays, and `typeof v` for everything else (`'number'`, `'string'`, `'boolean'`, `'object'`, `'undefined'`, ...).",
      fn: 'describeValue',
      starter: 'export function describeValue(v) {\n  // your code here\n}\n',
      solution: code`
        export function describeValue(v) {
          if (v === null) return 'null';
          if (Array.isArray(v)) return 'array';
          return typeof v;
        }
      `,
      cases: [
        { args: [null], expect: 'null' },
        { args: [[1, 2]], expect: 'array' },
        { args: [[]], expect: 'array' },
        { args: [{ a: 1 }], expect: 'object' },
        { args: ['x'], expect: 'string' },
        { args: [0], expect: 'number' },
        { args: [false], expect: 'boolean' },
      ],
      skills: ['type-narrowing'],
      hints: ['Handle the two cases where typeof says "object" misleadingly before falling back to typeof.'],
      explanation:
        'Order matters: the `null` and array checks must come before the general `typeof` fallback, because `typeof` reports both as `\'object\'`. This ordered ladder of checks is exactly the shape of TypeScript narrowing, where each `if` removes possibilities for the code below it.',
    }),
    fnEx({
      slug: 'to-number-or-null',
      title: 'Normalize a maybe-number',
      difficulty: 2,
      prompt:
        "Export `toNumberOrNull(v)`: a number is returned unchanged; a string is trimmed and, if non-empty and `Number(trimmed)` is not NaN, returned as that number; everything else (empty strings, unparseable strings, booleans, null, objects) returns `null`.",
      fn: 'toNumberOrNull',
      starter: 'export function toNumberOrNull(v) {\n  // your code here\n}\n',
      solution: code`
        export function toNumberOrNull(v) {
          if (typeof v === 'number') return v;
          if (typeof v === 'string') {
            const trimmed = v.trim();
            if (trimmed === '') return null;
            const n = Number(trimmed);
            return Number.isNaN(n) ? null : n;
          }
          return null;
        }
      `,
      cases: [
        { args: [7], expect: 7 },
        { args: [' 3.5 '], expect: 3.5 },
        { args: ['abc'], expect: null },
        { args: ['   '], expect: null },
        { args: [true], expect: null },
        { args: [null], expect: null },
        { args: [{ n: 1 }], expect: null },
      ],
      skills: ['type-narrowing', 'crud-validation'],
      hints: ['Branch on typeof first: number, then string, then everything else.', "Check for the empty trimmed string explicitly, because Number('') is 0."],
      explanation:
        "Each `typeof` branch handles one kind of input, and the final `return null` covers whatever is left. The empty-string check matters because `Number('')` and `Number('   ')` are `0`, not NaN. In TypeScript this function's parameter would be `unknown`, and these same checks are what let the compiler accept the `.trim()` call.",
    }),
    pureFnEx({
      slug: 'pick-fields',
      title: 'Pick object fields',
      difficulty: 2,
      prompt:
        'Export `pick(obj, keys)` returning a NEW object containing only the listed keys that actually exist on `obj` (use `key in obj`). Keys that are missing are skipped, and `obj` is not modified.',
      fn: 'pick',
      starter: 'export function pick(obj, keys) {\n  // your code here\n}\n',
      solution: code`
        export function pick(obj, keys) {
          const out = {};
          for (const key of keys) {
            if (key in obj) out[key] = obj[key];
          }
          return out;
        }
      `,
      cases: [
        { args: [{ id: 1, name: 'Ada', email: 'a@x.io' }, ['id', 'name']], expect: { id: 1, name: 'Ada' } },
        { args: [{ id: 1 }, ['id', 'missing']], expect: { id: 1 } },
        { args: [{ a: null, b: 0 }, ['a', 'b']], expect: { a: null, b: 0 } },
        { args: [{ a: 1 }, []], expect: {} },
      ],
      skills: ['data-transformation'],
      hints: ['Build a fresh object and copy only the requested keys.', 'Use `in` rather than truthiness so values like 0 and null are kept.'],
      explanation:
        'Building a new object leaves the input untouched, and the `in` check keeps legitimately falsy values such as `0` and `null`. TypeScript later describes this exact operation with the built-in `Pick<T, K>` type, and the `in` operator reappears as a narrowing tool.',
    }),
    codeEx({
      slug: 'apply-n-times',
      title: 'Functions as values',
      difficulty: 2,
      prompt:
        'Export `applyN(fn, n, x)` that applies `fn` to `x` repeatedly, `n` times in total, and returns the result: `applyN(double, 3, 1)` is `double(double(double(1)))` = 8. With `n` = 0 it returns `x` unchanged.',
      starter: 'export function applyN(fn, n, x) {\n  // your code here\n}\n',
      solution: code`
        export function applyN(fn, n, x) {
          let value = x;
          for (let i = 0; i < n; i++) value = fn(value);
          return value;
        }
      `,
      tests: [
        { name: 'doubles three times', code: "assert.equal(typeof mod.applyN, 'function', 'export a function named applyN'); assert.equal(mod.applyN((v) => v * 2, 3, 1), 8);" },
        { name: 'zero applications', code: "let calls = 0; assert.equal(mod.applyN(() => { calls++; return 0; }, 0, 'same'), 'same'); assert.equal(calls, 0);" },
        { name: 'works on strings', code: "assert.equal(mod.applyN((s) => s + '!', 2, 'hi'), 'hi!!');" },
      ],
      skills: ['higher-order-functions'],
      hints: ['Keep a running `value`, starting at x.', 'Loop n times, replacing value with fn(value).'],
      explanation:
        'The function receives behavior (`fn`) as an argument and feeds each output back in as the next input. In TypeScript this signature becomes `(fn: (v: number) => number, n: number, x: number) => number`, which is the kind of callback type the functions-and-signatures lesson teaches.',
    }),
    quiz({
      slug: 'quiz-no-return-value',
      title: 'A function with no return',
      prompt: 'function log(msg) { console.log(msg); } — what does `const r = log("hi")` store in `r`?',
      options: ['"hi"', 'null', 'undefined', 'The function itself'],
      answer: 2,
      hints: ['Every JavaScript function call produces some value.'],
      explanation:
        'A function that finishes without a `return` statement returns `undefined`. TypeScript writes that return type as `void`, meaning "callers should not use the result". You will annotate functions like this in the first lesson.',
    }),
  ]
);

export default {
  ...warmup,
  exercises: warmup.exercises.map((ex) => {
    const [idea, tier] = RETRIEVES[ex.id] ?? [];
    if (!idea) throw new Error(`ts-basics warmup: no retrieval idea for ${ex.id}`);
    return retrieve(idea, tier ? { ...ex, tier } : ex);
  }),
};
