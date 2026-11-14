import { lesson, codeEx, fnEx, quiz, outputEx, code } from '../_lib.mjs';
import { compileQuiz } from '../_ts.mjs';

// ---------- Lesson: unknown-and-any (wave 15, review A-04 salvage: "unknown vs any" as core) ----------

const NO_ESCAPE = ['any', 'as'];

export default lesson(
  'unknown-and-any',
  'unknown vs any',
  `
## Two ways to say "I don't know the type"

Data from outside your code (a JSON body, \`localStorage\`, a message from another service) has no type the compiler can trust. TypeScript has two types for it, and they behave in opposite ways:

\`\`\`ts
const a: any = JSON.parse(body);
a.user.name.trim();          // ✓ compiles... and crashes at runtime if user is missing

const u: unknown = JSON.parse(body);
u.user;                      // ✗ compile error: 'u' is of type 'unknown'
\`\`\`

- **\`any\` switches checking off.** Every property read, call and assignment compiles, and the \`any\` spreads: \`const qty: number = a.qty\` compiles even when \`qty\` is really the string \`"3"\`.
- **\`unknown\` accepts any value but allows almost nothing** until you prove what it is. You can store it, pass it along and compare it with \`===\`; to read a property or call a method you must narrow it first.

\`JSON.parse\` is declared to return \`any\`, so the habit is to put its result straight into an \`unknown\`.

### Narrowing an unknown, without casts

The checks are ordinary JavaScript, and the compiler follows them:

\`\`\`ts
function readUserId(body: unknown): number | null {
  if (typeof body === 'object' && body !== null && 'id' in body && typeof body.id === 'number') {
    return body.id;          // body is narrowed: it has an id, and the id is a number
  }
  return null;
}
\`\`\`

Line by line: \`typeof body === 'object'\` leaves \`object | null\`; \`body !== null\` removes \`null\`; \`'id' in body\` tells TypeScript the property exists (its type is still \`unknown\`); \`typeof body.id === 'number'\` narrows the property itself. No \`as\` anywhere: every claim is backed by a check that really runs.

In strict mode, the variable in \`catch (err)\` is also \`unknown\`, because anything can be thrown. Check \`err instanceof Error\` before reading \`err.message\`.

### Common mistakes

- Typing parsed JSON as \`any\` "for now". The \`any\` leaks into every function it reaches.
- Silencing an \`unknown\` with \`as User\`. The cast checks nothing; the bug moves to runtime.
- Checking \`typeof x === 'object'\` and forgetting that \`null\` (and arrays) pass it too.
`,
  [
    compileQuiz({
      slug: 'compile-unknown-property',
      title: 'Will it compile? Reading an unknown',
      code: code`
        export function readName(body: unknown): string {
          return body.name;
        }
      `,
      answer: 18046,
      line: 2,
      choices: [
        { code: 18046, text: "Line 2: `body` is of type `unknown`." },
        { code: 2339, text: "Line 2: `name` is missing on type `object`." },
        { code: 2322, text: 'Line 2: `unknown` is not assignable to `string`.' },
      ],
      explanation:
        '`unknown` accepts every value, so the compiler cannot assume it has a `name` (it might be `null`, a number, an array). The very first operation is rejected. Narrow with `typeof body === "object" && body !== null && "name" in body` and check the property\'s own type before returning it.',
    }),
    compileQuiz({
      slug: 'compile-any-spreads',
      title: 'Will it compile? A quantity from JSON',
      code: code`
        const body: any = JSON.parse('{"qty":"3"}');
        const qty: number = body.qty;
        export const total = qty * 250;
      `,
      answer: 'compiles',
      choices: [
        { code: 'compiles', text: 'It compiles without errors.' },
        { code: 2322, text: "Line 2: `string` is not assignable to `number`." },
        { code: 18046, text: "Line 2: `body` is of type `unknown`." },
        { code: 2362, text: 'Line 3: the left side of `*` must be a number.' },
      ],
      difficulty: 2,
      explanation:
        'It compiles, which is the problem. `body` is `any`, so `body.qty` is `any` too, and `any` is assignable to `number` without a check. The compiler now believes `qty` is a number while it holds the string `"3"`. Typed as `unknown`, the same code fails on line 2 and makes you validate the field.',
    }),
    quiz({
      slug: 'quiz-json-parse-type',
      prompt: 'You parse a request body with `JSON.parse(text)`. Which type should the result get before you validate it?',
      options: [
        '`any`, because the shape is not known yet',
        '`unknown`',
        'The expected `User` type, written as `as User`',
        '`object`, since JSON always parses to an object',
      ],
      answer: 1,
      explanation:
        '`unknown` is the honest type: it says "some value" and forces a check before use. `any` silently switches checking off, `as User` asserts a shape nobody verified, and `object` is wrong (JSON can be a number, a string, an array or `null`) and still lets you read nothing useful.',
    }),
    quiz({
      slug: 'quiz-unknown-allowed',
      prompt: 'Which of these is allowed on `value: unknown` **without** narrowing it first?',
      difficulty: 2,
      options: [
        '`value.toString()`',
        '`value === null`',
        '`value.length > 0`',
        '`value + 1`',
      ],
      answer: 1,
      explanation:
        'Comparing with `===`, storing the value and passing it on are allowed: none of them assumes anything about it. Property reads, method calls and arithmetic all assume a shape, so each one needs narrowing first (`typeof value === "number"` before `value + 1`).',
    }),
    quiz({
      slug: 'quiz-catch-unknown',
      prompt: 'Under strict TypeScript, what is the type of `err` in `try { ... } catch (err) { ... }`?',
      difficulty: 2,
      options: [
        '`Error`, since only errors can be thrown',
        '`unknown`',
        '`any`, as it always has been in JavaScript',
        '`Error | undefined`, in case nothing was thrown',
      ],
      answer: 1,
      explanation:
        'JavaScript can `throw` anything (a string, a number, an object), so strict mode types the catch variable as `unknown`. Check `err instanceof Error` before reading `err.message`, and fall back to a generic message otherwise.',
    }),
    outputEx({
      slug: 'output-any-concat',
      language: 'ts',
      difficulty: 2,
      code: code`
        const body: any = JSON.parse('{"qty":"3","priceCents":250}');
        const subtotal: number = body.qty + body.priceCents;
        console.log(subtotal);
        console.log(typeof subtotal);
      `,
      hints: ['What type is `body.qty` at runtime, whatever the annotation on `subtotal` says?'],
      explanation:
        '`body.qty` is the string `"3"`, so `+` concatenates: `"3" + 250` is `"3250"`. The annotation `: number` did not convert anything; `any` let a string flow into a variable typed `number`, and `typeof` reveals the truth at runtime.',
    }),
    fnEx({
      slug: 'parse-quantity',
      title: 'Parse a quantity from unknown input',
      language: 'ts',
      tier: 'core',
      forbid: NO_ESCAPE,
      fn: 'parseQuantity',
      prompt:
        "A quantity can arrive from JSON (a number) or a form (a string). Export `parseQuantity(input)` taking an `unknown` and returning a `number | null`: a whole number of 0 or more is returned as is; a string of digits only (like `'12'`) is converted with `Number`; anything else (negative, fractional, `'12a'`, `''`, `null`, an array) returns `null`. The starter has no types. No `any`, no `as`.",
      cases: [
        { args: [3], expect: 3 },
        { args: [0], expect: 0 },
        { args: ['12'], expect: 12 },
        { args: [-1], expect: null },
        { args: [2.5], expect: null },
        { args: ['12a'], expect: null },
        { args: [''], expect: null },
        { args: [null], expect: null },
        { args: [[4]], expect: null },
      ],
      starter: 'export function parseQuantity(input) {\n  // your code here\n}\n',
      solution: code`
        export function parseQuantity(input: unknown): number | null {
          if (typeof input === 'number') {
            return Number.isInteger(input) && input >= 0 ? input : null;
          }
          if (typeof input === 'string' && /^\\d+$/.test(input)) {
            return Number(input);
          }
          return null;
        }
      `,
      typeTests: code`
        // test: takes unknown and returns number | null
        const params: Expect<Equal<Parameters<typeof mod.parseQuantity>, [input: unknown]>> = true;
        const result: Expect<Equal<ReturnType<typeof mod.parseQuantity>, number | null>> = true;
        // test: the result must be checked for null before doing arithmetic
        // @ts-expect-error
        const doubled: number = mod.parseQuantity('2') * 2;
      `,
      hints: [
        'Branch on `typeof input` first: a number branch and a string branch, and `null` for everything else.',
        'In the number branch, `Number.isInteger(input) && input >= 0`; in the string branch, a `/^\\d+$/` test before converting.',
      ],
      explanation:
        'With `unknown` as the parameter type, the compiler makes you prove each case: inside `typeof input === "number"` the value is a number, inside the string branch it is a string, and every other value falls through to `null`. The `number | null` result then forces callers to handle "not a quantity" before using it, which is exactly the check a form handler needs before it touches the database.',
    }),
    fnEx({
      slug: 'read-user-id',
      title: 'Read an id from an unknown body',
      language: 'ts',
      tier: 'core',
      forbid: NO_ESCAPE,
      fn: 'readUserId',
      prompt:
        "Export `readUserId(body)` taking a parsed request body typed `unknown`. Return `body.id` when the body is a non-null object with a numeric `id`; otherwise return `null`. Narrow with `typeof`, `!== null` and `in`; a cast does not count. The starter has no types. No `any`, no `as`.",
      cases: [
        { args: [{ id: 7, name: 'Ada' }], expect: 7 },
        { args: [{ id: '7' }], expect: null },
        { args: [{ name: 'Ada' }], expect: null },
        { args: [null], expect: null },
        { args: ['7'], expect: null },
        { args: [[7]], expect: null },
      ],
      starter: 'export function readUserId(body) {\n  // your code here\n}\n',
      solution: code`
        export function readUserId(body: unknown): number | null {
          if (typeof body === 'object' && body !== null && 'id' in body && typeof body.id === 'number') {
            return body.id;
          }
          return null;
        }
      `,
      typeTests: code`
        // test: takes unknown and returns number | null
        const params: Expect<Equal<Parameters<typeof mod.readUserId>, [body: unknown]>> = true;
        const result: Expect<Equal<ReturnType<typeof mod.readUserId>, number | null>> = true;
      `,
      hints: [
        'Chain the checks with `&&`: object, not null, has `id`, and the id is a number.',
        '`\'id\' in body` makes `body.id` readable (as `unknown`); the last `typeof` check narrows it to `number`.',
      ],
      explanation:
        'Each check in the chain narrows `body` a little further, and the compiler tracks all of it: after `\'id\' in body` the property exists, after `typeof body.id === "number"` it is a number, so `return body.id` type-checks with no cast. Arrays pass `typeof === "object"` but have no `id`, so they fall through to `null` too.',
    }),
    codeEx({
      slug: 'error-message-of',
      title: 'A message from anything thrown',
      language: 'ts',
      forbid: NO_ESCAPE,
      prompt:
        "In strict mode, `catch (err)` gives you an `unknown`. Export `messageOf(err: unknown): string`: an `Error` gives its `message`, a string is returned as is, and anything else gives `'Unknown error'`. No `any`, no `as`.",
      starter: 'export function messageOf(err: unknown): string {\n  // your code here\n}\n',
      solution: code`
        export function messageOf(err: unknown): string {
          if (err instanceof Error) return err.message;
          if (typeof err === 'string') return err;
          return 'Unknown error';
        }
      `,
      tests: [
        { name: 'exports messageOf', code: "assert.equal(typeof mod.messageOf, 'function', 'export messageOf');" },
        { name: 'an Error gives its message', code: "assert.equal(mod.messageOf(new Error('disk full')), 'disk full');" },
        { name: 'a TypeError is an Error too', code: "assert.equal(mod.messageOf(new TypeError('bad input')), 'bad input');" },
        { name: 'a thrown string is returned', code: "assert.equal(mod.messageOf('timeout'), 'timeout');" },
        { name: 'anything else is unknown', code: "assert.equal(mod.messageOf(42), 'Unknown error'); assert.equal(mod.messageOf(null), 'Unknown error'); assert.equal(mod.messageOf({ message: 'fake' }), 'Unknown error');" },
      ],
      hints: ['`instanceof Error` narrows to `Error`; `typeof err === "string"` narrows to string.'],
      explanation:
        '`instanceof` is a narrowing check like `typeof`: inside it, `err.message` is a known `string`. A plain object with a `message` field is deliberately not trusted here: it did not come from the `Error` constructor, so the safe answer is the generic message. This helper is the standard first line of every `catch` that reports an error to a user or a log.',
    }),
  ]
);
