import { lesson, fnEx, quiz, outputEx, code, retrieve } from '../_lib.mjs';
import { NO_ESCAPE } from './_core.mjs';

// Warmup bridge: re-tests the TypeScript Basics skills this course builds on. Every item retrieves a ts-basics key
// idea (the owner rule); the three marked core keep the warm-up's short core set.
const RETRIEVES = {
  'quiz-annotation-placement': ['ts-basics/type-annotations/annotate-boundaries', 'core'],
  'quiz-union-members': ['ts-basics/unions-narrowing/unions-for-alternatives'],
  'quiz-typeof-null': ['ts-basics/unions-narrowing/narrow-before-use'],
  'output-narrowing-flow': ['ts-basics/unions-narrowing/narrow-before-use', 'core'],
  'format-id': ['ts-basics/unions-narrowing/unions-for-alternatives'],
  'count-items': ['ts-basics/unions-narrowing/narrow-before-use'],
  'describe-unknown': ['ts-basics/unions-narrowing/unknown-not-any', 'core'],
};

const warmup = lesson(
  'warmup-bridge',
  'Warmup: what this course builds on',
  `
## What you should already have

This course stacks application-level techniques (generics, discriminated unions, runtime validation, DTO mapping) on top of three skills from **TypeScript Basics**. Every lesson here assumes you can use them without thinking:

1. **Annotations.** You write parameter and return types (\`function total(xs: number[]): number\`) and let inference handle local variables.
2. **Union types.** You model "one of several shapes" with \`|\`, as in \`string | number\` or \`'idle' | 'loading' | 'done'\`, and you know a union value only offers the members that *all* parts share.
3. **Narrowing.** You use \`typeof\`, \`Array.isArray\`, \`in\`, equality checks and early returns to prove which branch of a union you are in. After that check the compiler lets you use branch-specific methods.

### Worked example

\`\`\`ts
function label(id: string | number | null): string {
  if (id === null) return 'anonymous';      // narrowed away null
  if (typeof id === 'number') {             // id: number here
    return '#' + id.toFixed(0);
  }
  return id.trim().toUpperCase();           // only string is left
}
\`\`\`

Line by line: the annotation says the input is a three-way union and the output is always a string. The equality check removes \`null\`, and the \`typeof\` check splits the rest. Each \`return\` also narrows everything after it. So by the last line \`id\` can only be a \`string\`, and \`.trim()\` is allowed. Types disappear at runtime, which is why every check here is an ordinary JavaScript expression.

### Common mistakes

- **Using \`typeof x === 'object'\` to detect objects.** It is also true for \`null\` and for arrays, so check \`x !== null\` and \`Array.isArray\` too.
- **Narrowing with truthiness.** \`if (count)\` throws away \`0\`, and \`if (name)\` throws away \`''\`. Compare with \`=== undefined\` or \`=== null\` when those values are legal.
- **Annotating everything.** Annotate function boundaries and let inference handle the body.

The exercises below re-test exactly these three skills. If any of them feels shaky, revisit TypeScript Basics before you start Generic Functions.
`,
  [
    quiz({
      slug: 'quiz-annotation-placement',
      prompt: 'Which signature annotates a function that takes a list of prices and returns their total?',
      options: [
        '`function total(prices: number): number[]`',
        '`function total(prices: number[]): number`',
        '`function total<number>(prices: number[]): void`',
        '`function total(prices): number[]`',
      ],
      answer: 1,
      hints: ['Parameter types go after each parameter name; the return type goes after the parameter list.'],
      explanation:
        'Parameter annotations follow each name (`prices: number[]`) and the return annotation follows the closing parenthesis (`): number`). The other options either swap the input and output types or misuse generic syntax. Annotating the boundary like this lets inference handle everything inside the body.',
    }),
    quiz({
      slug: 'quiz-union-members',
      prompt: 'Given `let v: string | number`, which expression compiles WITHOUT any narrowing?',
      options: ['`v.toUpperCase()`', '`v.toFixed(2)`', '`v.toString()`', '`v.length`'],
      answer: 2,
      skills: ['type-narrowing'],
      hints: ['On a union you can only use members that exist on EVERY member type.'],
      explanation:
        'Before narrowing, a union value only offers the members that all of its types share. Both `string` and `number` have `toString()`, so that call is allowed. `toUpperCase` and `length` exist only on strings, and `toFixed` exists only on numbers, so each needs a narrowing check first.',
    }),
    quiz({
      slug: 'quiz-typeof-null',
      prompt: 'A value typed `unknown` passes `typeof value === "object"`. What can it still be?',
      options: [
        'Only a plain object with at least one key',
        'A plain object, an array, or `null`',
        'Any value except `undefined`',
        'An object, an array, or a function',
      ],
      answer: 1,
      skills: ['type-narrowing'],
      hints: ['Two famous JavaScript values report "object" even though you rarely want them in an object branch.'],
      explanation:
        '`typeof null` is `"object"` (a historical bug), and arrays are objects too. A real object check is `typeof v === "object" && v !== null && !Array.isArray(v)`. Functions report `"function"`, so they are not in this set.',
    }),
    outputEx({
      slug: 'output-narrowing-flow',
      language: 'ts',
      code: code`
        function show(x: string | number | boolean): string {
          if (typeof x === 'boolean') return x ? 'yes' : 'no';
          if (typeof x === 'number') return (x * 2).toString();
          return x.length + ':' + x;
        }
        console.log(show(21));
        console.log(show('ab'));
        console.log(show(false));
        console.log(show(''));
      `,
      skills: ['type-narrowing'],
      hints: ['Follow each call to the first `typeof` branch it matches.', 'The empty string is a string, not a falsy skip: it reaches the last line.'],
      explanation:
        '21 is a number, so it doubles to "42". `"ab"` falls through to the string branch and prints its length, a colon and itself: "2:ab". `false` takes the boolean branch and prints "no". `""` is still a string, so it prints "0:" — the `typeof` checks never test truthiness.',
    }),
    fnEx({
      slug: 'format-id',
      title: 'formatId',
      prompt:
        'Export `formatId(id: string | number): string`. Numbers become `"#"` followed by the number padded with zeros to 4 digits (`7` → `"#0007"`). Strings are trimmed and upper-cased (`" ab-1 "` → `"AB-1"`).',
      fn: 'formatId',
      language: 'ts',
      difficulty: 1,
      cases: [
        { args: [7], expect: '#0007' },
        { args: [12345], expect: '#12345' },
        { args: [' ab-1 '], expect: 'AB-1' },
        { args: [0], expect: '#0000' },
      ],
      starter: 'export function formatId(id: string | number): string {\n  // your code here\n}\n',
      solution:
        "export function formatId(id: string | number): string {\n  if (typeof id === 'number') return '#' + String(id).padStart(4, '0');\n  return id.trim().toUpperCase();\n}",
      skills: ['type-narrowing'],
      hints: ['Branch on `typeof id`.', "In the number branch use `String(id).padStart(4, '0')`. Whatever reaches the end must be a string."],
      explanation:
        'One `typeof` check splits the union, and the early return narrows the rest of the function to `string`. The `0` case makes sure you did not narrow with truthiness: `if (id)` would send 0 down the wrong path. `padStart` leaves numbers that are already long enough unchanged.',
    }),
    fnEx({
      slug: 'count-items',
      title: 'countItems',
      prompt:
        'Export `countItems(input: string | string[] | null): number`. A `null` counts as 0, an array counts its elements, and a string counts its comma-separated non-empty parts after trimming (`"a, b,,c "` → 3, `""` → 0).',
      fn: 'countItems',
      language: 'ts',
      difficulty: 2,
      cases: [
        { args: [null], expect: 0 },
        { args: [['x', 'y']], expect: 2 },
        { args: [[]], expect: 0 },
        { args: ['a, b,,c '], expect: 3 },
        { args: [''], expect: 0 },
      ],
      starter: 'export function countItems(input: string | string[] | null): number {\n  // your code here\n}\n',
      solution:
        "export function countItems(input: string | string[] | null): number {\n  if (input === null) return 0;\n  if (Array.isArray(input)) return input.length;\n  return input.split(',').map((s) => s.trim()).filter((s) => s !== '').length;\n}",
      skills: ['type-narrowing'],
      hints: ['Handle `null` first, then use `Array.isArray`.', 'The string branch is split → trim → drop empty parts → count.'],
      explanation:
        'Three members means three narrowing steps. The `null` equality check comes first, `Array.isArray` separates arrays (`typeof` would report "object"), and only a string can reach the end. Filtering empty parts after trimming covers both the doubled comma and the empty input.',
    }),
    fnEx({
      slug: 'describe-unknown',
      title: 'describeUnknown',
      prompt:
        'Export `describeUnknown(value)`, which takes a value of unknown origin and returns `"null"`, `"array(<length>)"`, `"object(<key count>)"`, or the `typeof` result for everything else. Examples: `[1, 2]` → `"array(2)"`, `{ a: 1 }` → `"object(1)"`, `"hi"` → `"string"`. The starter has no types: type the parameter so callers can pass anything and the body must narrow before use, and type the return. No `any`, no `as`.',
      fn: 'describeUnknown',
      language: 'ts',
      difficulty: 2,
      forbid: NO_ESCAPE,
      typeTests: code`
        // test: takes unknown (not any) and returns string
        const params: Expect<Equal<Parameters<typeof mod.describeUnknown>, [value: unknown]>> = true;
        const result: Expect<Equal<ReturnType<typeof mod.describeUnknown>, string>> = true;
      `,
      cases: [
        { args: [null], expect: 'null' },
        { args: [[1, 2]], expect: 'array(2)' },
        { args: [{ a: 1, b: 2 }], expect: 'object(2)' },
        { args: [{}], expect: 'object(0)' },
        { args: ['hi'], expect: 'string' },
        { args: [0], expect: 'number' },
        { args: [false], expect: 'boolean' },
      ],
      starter: 'export function describeUnknown(value) {\n  // your code here\n}\n',
      solution:
        "export function describeUnknown(value: unknown): string {\n  if (value === null) return 'null';\n  if (Array.isArray(value)) return 'array(' + value.length + ')';\n  if (typeof value === 'object') return 'object(' + Object.keys(value).length + ')';\n  return typeof value;\n}",
      skills: ['type-narrowing'],
      hints: ['`unknown` lets you do nothing until you narrow it.', 'The order matters: null, then arrays, then objects, then the `typeof` fallback.'],
      explanation:
        'With `unknown` you have to narrow before you can touch the value; `any` would have let `value.length` compile on a number. Checking `null` and arrays before `typeof === "object"` avoids both traps from the lesson, and after those checks `Object.keys(value)` is safe. You will use this same order in the Runtime Validation lesson.',
    }),
  ]
);

export default {
  ...warmup,
  exercises: warmup.exercises.map((ex) => {
    const [idea, tier] = RETRIEVES[ex.id] ?? [];
    if (!idea) throw new Error(`ts-apps warmup: no retrieval idea for ${ex.id}`);
    return retrieve(idea, tier ? { ...ex, tier } : ex);
  }),
};
