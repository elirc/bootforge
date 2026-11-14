import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { compileQuiz } from '../_ts.mjs';
import { pureFnEx } from '../_crud.mjs';
import warmupLesson from './warmup.mjs';
import { withExplain } from './explain.mjs';

// All code exercises in this course use language: 'ts'.
// Core items (wave 15, A-04): untyped starter, `typeTests` (Expect<Equal> + @ts-expect-error) and forbid any/as,
// so the learner writes the types and the compiler grades them. `pure: true` deep-freezes every case's inputs.
const tsFn = (p) =>
  (p.pure ? pureFnEx : fnEx)({
    slug: p.slug,
    skills: p.skills,
    reviewOf: p.reviewOf,
    title: p.title ?? p.fn,
    prompt: p.prompt ?? `Export a function \`${p.sig}\` that ${p.desc}.`,
    fn: p.fn,
    cases: p.cases,
    difficulty: p.difficulty ?? 2,
    language: 'ts',
    starter: p.starter,
    solution: p.sol,
    hints: p.hints,
    explanation: p.why,
    tier: p.tier,
    typeTests: p.typeTests,
    forbid: p.forbid,
  });

/** Rules for every core TypeScript code item: the types are the exercise, so no escape hatches. */
const NO_ESCAPE = ['any', 'as'];

// ---------- Lesson: primitives-and-annotations ----------

const primitivesLesson = lesson(
  'primitives-and-annotations',
  'Annotating Primitives',
  `
## Types on the label

TypeScript is JavaScript plus **annotations** — little \`: type\` labels on parameters, return values, and variables that the compiler checks before your code ever runs:

\`\`\`ts
function applyDiscount(priceCents: number, percent: number): number {
  return Math.round(priceCents * (1 - percent / 100));
}

const sale: number = applyDiscount(2000, 25);  // 1500 ✓
applyDiscount('2000', 25);                      // ✗ compile error!
\`\`\`

Line by line: \`priceCents: number\` declares what each parameter must be, and the \`: number\` after the parentheses declares what the function returns. The last line is the payoff — passing the *string* \`'2000'\` is caught **at compile time**, before the bug ships. In plain JavaScript, \`'2000' * 0.75\` would coerce and this exact mistake (form inputs are always strings!) is a classic CRUD bug.

The primitive types match JavaScript: \`string\`, \`number\`, \`boolean\` (plus \`null\`, \`undefined\`, \`bigint\`, \`symbol\`). Variables are usually **inferred** — \`const n = 5\` is already a \`number\` without an annotation — so annotate function boundaries, let inference handle locals.

One warning: the type \`any\` opts a value out of checking entirely. Every \`any\` is a hole in the safety net.

### Common mistakes

- Annotating everything. \`const total: number = a + b\` adds noise; inference knows.
- Reaching for \`any\` to silence an error instead of fixing the type.
- Forgetting types are erased at runtime: annotations check code, they don't convert values.
`,
  [
    compileQuiz({
      slug: 'compile-form-string',
      title: 'Will it compile? A price from a form',
      code: code`
        function applyDiscount(priceCents: number, percent: number): number {
          return Math.round(priceCents * (1 - percent / 100));
        }
        const fromForm = '2000';
        export const sale = applyDiscount(fromForm, 25);
      `,
      answer: 2345,
      line: 5,
      choices: [
        { code: 2345, text: 'Line 5: a string goes where a number is expected.' },
        { code: 2322, text: 'Line 2: `Math.round` might not return a `number` here.' },
        { code: 7005, text: 'Line 4: `fromForm` needs an explicit type annotation.' },
      ],
      explanation:
        '`fromForm` is inferred as a string (form fields always are), and the annotated parameter demands a number, so the call on line 5 is rejected before the code ever runs. Locals never need annotations to be checked: inference gives `fromForm` its type, and `Math.round` is declared to return `number`.',
    }),
    quiz({
      slug: 'quiz-annotation-syntax',
      prompt: 'Which is the correct TypeScript annotation for a function taking a string and returning a number?',
      options: [
        'function len(s: string): number { return s.length; }',
        'function len(string s) -> number { return s.length; }',
        'function len(s as string) number { return s.length; }',
        'function len<string, number>(s) { return s.length; }',
      ],
      answer: 0,
      explanation:
        'TypeScript annotations follow the name: `param: type` for each parameter, and `: returnType` after the parameter list. The other forms borrow syntax from Java, Python, and generics that TypeScript does not use this way.',
    }),
    quiz({
      slug: 'quiz-what-tsc-catches',
      prompt: 'Given `function double(n: number): number { return n * 2; }`, which call does the TypeScript compiler reject?',
      options: [
        '`double(21)`',
        '`double(-1)`',
        "`double('21')`",
        '`double(-0.75)`',
      ],
      answer: 2,
      explanation:
        "`'21'` is a string, and the parameter demands a number — a compile-time error before the code runs. The compiler checks *types*, not *values*: negatives and fractions are perfectly valid numbers, so rejecting them would need runtime validation, not annotations.",
    }),
    quiz({
      slug: 'quiz-inference',
      prompt: 'Is the annotation needed in `const count: number = 3`?',
      options: [
        'Yes — without it `count` would be typed `any`',
        'No — the initializer already types it',
        'Yes — or `count` could later be given a string',
        'No — but then `count` is only checked at runtime',
      ],
      answer: 1,
      explanation:
        'Initialized variables get their type inferred from the value, so the annotation is redundant noise. (For a `const`, TypeScript even infers the literal type `3`, which fits anywhere a `number` is expected.) The convention: explicit types at API edges (parameters, return types, exported constants) where they document contracts; inference everywhere else.',
    }),
    quiz({
      slug: 'quiz-any-hole',
      prompt: 'What does typing a parameter as `any` do?',
      options: [
        'Accepts any value but still checks operations on it',
        'Turns off checking: any operation on it compiles',
        'Converts the value to a string when the function runs',
        'It is an alias for `string | number | boolean`',
      ],
      answer: 1,
      explanation:
        '`any` is the opt-out: `x.definitely.not.there()` compiles without complaint when `x: any`. It silences errors by silencing *checking* — the bug just moves to runtime. (The safer "I don’t know yet" type is `unknown`, which forces you to narrow before use.)',
    }),
    quiz({
      slug: 'quiz-erasure',
      prompt: 'At runtime, what remains of the annotation in `function greet(name: string) { ... }`?',
      difficulty: 2,
      options: [
        'A runtime check that throws when name is not a string',
        'Nothing; the compiler strips it from the output',
        'A hidden `typeof` guard inserted by the compiler',
        'Metadata the engine reads to optimize the call',
      ],
      answer: 1,
      explanation:
        'Compilation strips every type; the output is plain JavaScript. So annotations protect you from mistakes *in code the compiler can see* — data arriving at runtime (JSON bodies, form input) still needs real validation, because nothing enforces types at the boundary.',
    }),
    quiz({
      slug: 'quiz-concat-type',
      prompt: 'In TypeScript, what is the type of `"id-" + 42`?',
      difficulty: 2,
      options: [
        '`number`, since 42 is the numeric operand',
        '`string`, the same as JavaScript gives',
        'A compile error: mixing types is forbidden',
        '`string | number`, depending on the operands',
      ],
      answer: 1,
      explanation:
        'TypeScript models JavaScript’s real semantics: string concatenation with `+` is legal and yields `string`. The checker is not a different language — it formalizes what JS does, and flags only the combinations that are *likely bugs* (like `"a" - 1`... which it rejects).',
    }),
    outputEx({
      slug: 'output-annotated-run',
      language: 'ts',
      code: code`
        function applyDiscount(priceCents: number, percent: number): number {
          return Math.round(priceCents * (1 - percent / 100));
        }
        const price: number = 2000;
        console.log(applyDiscount(price, 25));
        console.log(applyDiscount(999, 10));
      `,
      explanation:
        'The annotations guide the compiler but the arithmetic is ordinary JavaScript: 2000 × 0.75 = 1500, and 999 × 0.9 = 899.1 rounds to 899. After compilation the type labels are gone; only the math remains.',
    }),
    outputEx({
      slug: 'output-typed-locals',
      language: 'ts',
      difficulty: 2,
      code: code`
        function label(name: string, qty: number, inStock: boolean): string {
          const suffix: string = inStock ? 'available' : 'sold out';
          return name + ' x' + qty + ' (' + suffix + ')';
        }
        console.log(label('mug', 3, true));
        console.log(label('lamp', 1, false));
      `,
      hints: ['Follow the string concatenation; the boolean picks the suffix.'],
      explanation:
        "Three primitive annotations cover the whole signature; the boolean parameter drives the ternary. 'mug x3 (available)' and 'lamp x1 (sold out)'. Note `qty` is concatenated into a string — allowed, because `+` with a string operand stringifies, and TypeScript knows that rule too.",
    }),
    ...variants(
      [
        {
          slug: 'ts-square',
          fn: 'square',
          sig: 'square(n: number): number',
          desc: 'returns `n * n`, with both the parameter and return type annotated as `number`',
          cases: [{ args: [5], expect: 25 }, { args: [-3], expect: 9 }, { args: [0], expect: 0 }],
          difficulty: 1,
          starter: 'export function square(n: number): number {\n  // your code here\n}\n',
          sol: 'export function square(n: number): number {\n  return n * n;\n}',
          hints: ['The body is one return statement; the exercise is the annotated signature.'],
          why: 'The annotated signature is a checked contract: callers cannot pass strings, and the body cannot return one. With `: number` declared, even `return String(n * n)` would be a compile error — return annotations catch bugs inside the function, not just at call sites.',
        },
        {
          slug: 'ts-greet',
          fn: 'greet',
          sig: 'greet(name: string): string',
          desc: "returns `'Hello, <name>!'` using a template literal",
          cases: [{ args: ['Ada'], expect: 'Hello, Ada!' }, { args: ['world'], expect: 'Hello, world!' }],
          difficulty: 1,
          starter: 'export function greet(name: string): string {\n  // your code here\n}\n',
          sol: 'export function greet(name: string): string {\n  return `Hello, ${name}!`;\n}',
          hints: ['Template literal with the parameter interpolated.'],
          why: 'A `string` in, a `string` out — with the annotation, calling `greet(42)` is impossible to compile. In a JS codebase this function silently produces "Hello, 42!"; the type makes the mistake loud and early.',
        },
        {
          slug: 'ts-is-adult',
          fn: 'isAdult',
          sig: 'isAdult(age: number): boolean',
          desc: 'returns whether `age >= 18`',
          cases: [{ args: [18], expect: true }, { args: [17], expect: false }, { args: [40], expect: true }],
          difficulty: 1,
          starter: 'export function isAdult(age: number): boolean {\n  // your code here\n}\n',
          sol: 'export function isAdult(age: number): boolean {\n  return age >= 18;\n}',
          hints: ['Return the comparison directly — it already evaluates to a boolean.'],
          why: 'The `: boolean` return type documents that this is a predicate, and would flag a refactor that accidentally returned the age itself. Returning the comparison expression directly beats `if/else return true/false` — same value, less code.',
        },
        {
          slug: 'ts-celsius',
          fn: 'celsiusToFahrenheit',
          sig: 'celsiusToFahrenheit(c: number): number',
          desc: 'converts Celsius to Fahrenheit with the formula `c * 9 / 5 + 32`',
          cases: [{ args: [0], expect: 32 }, { args: [100], expect: 212 }, { args: [-40], expect: -40 }],
          starter: 'export function celsiusToFahrenheit(c: number): number {\n  // your code here\n}\n',
          sol: 'export function celsiusToFahrenheit(c: number): number {\n  return (c * 9) / 5 + 32;\n}',
          hints: ['Multiply by 9, divide by 5, add 32.'],
          why: 'Unit conversions are where number-vs-string confusion hurts most: `"100" * 9 / 5 + 32` happens to work in JS by coercion, but `"100" + 32` elsewhere would concatenate. The annotation guarantees arithmetic semantics throughout. (−40 is the famous point where the scales meet.)',
        },
        {
          slug: 'ts-repeat-word',
          fn: 'repeatWord',
          sig: 'repeatWord(word: string, times: number): string',
          desc: "repeats the word with spaces between: `repeatWord('go', 3)` → `'go go go'`. Return `''` when times is 0",
          cases: [{ args: ['go', 3], expect: 'go go go' }, { args: ['hi', 1], expect: 'hi' }, { args: ['x', 0], expect: '' }],
          starter: 'export function repeatWord(word: string, times: number): string {\n  // your code here\n}\n',
          sol: 'export function repeatWord(word: string, times: number): string {\n  return Array(times).fill(word).join(\' \');\n}',
          hints: ['Array(times).fill(word).join(" ") — or a loop collecting into an array.'],
          why: 'Two differently-typed parameters make the argument ORDER checkable: `repeatWord(3, "go")` is a compile error, where JavaScript would happily compute nonsense. fill/join handles the zero case for free: an empty array joins to the empty string.',
        },
        {
          slug: 'ts-minutes',
          fn: 'minutesToSeconds',
          sig: 'minutesToSeconds(minutes: number): number',
          desc: 'converts minutes to seconds',
          cases: [{ args: [2], expect: 120 }, { args: [0.5], expect: 30 }, { args: [0], expect: 0 }],
          difficulty: 1,
          starter: 'export function minutesToSeconds(minutes: number): number {\n  // your code here\n}\n',
          sol: 'export function minutesToSeconds(minutes: number): number {\n  return minutes * 60;\n}',
          hints: ['Multiply by 60.'],
          why: 'Trivial body, meaningful signature: in a larger codebase, `number`-typed duration helpers chain safely (`minutesToSeconds(hoursToMinutes(2))`) while a stray string anywhere in the chain fails compilation instead of producing "260" (the string "2" + 60 coerced).',
        },
        {
          slug: 'ts-format-score',
          fn: 'formatScore',
          sig: 'formatScore(name: string, points: number): string',
          desc: "returns `'<name>: <points> pts'`, e.g. `('Ada', 1200)` → `'Ada: 1200 pts'`",
          cases: [{ args: ['Ada', 1200], expect: 'Ada: 1200 pts' }, { args: ['Bob', 0], expect: 'Bob: 0 pts' }],
          starter: 'export function formatScore(name: string, points: number): string {\n  // your code here\n}\n',
          sol: 'export function formatScore(name: string, points: number): string {\n  return `${name}: ${points} pts`;\n}',
          hints: ['One template literal interpolating both parameters.'],
          why: 'Interpolating a number into a template literal stringifies it — a *deliberate*, visible conversion at the display edge. TypeScript’s philosophy in miniature: keep data numeric for as long as math might happen; convert to string only when formatting.',
        },
        {
          slug: 'ts-apply-discount',
          reviewOf: 'ts-basics/type-annotations/primitives-and-annotations/ts-price-label-challenge',
          fn: 'applyDiscount',
          tier: 'core',
          forbid: NO_ESCAPE,
          prompt:
            'Export `applyDiscount(priceCents, percent)` returning the discounted price in cents, rounded with `Math.round`: `(2000, 25)` → `1500`. The starter has no types: annotate both parameters and the return type so a price typed into a form (a string) cannot be passed in. No `any`, no `as`.',
          cases: [{ args: [2000, 25], expect: 1500 }, { args: [999, 10], expect: 899 }, { args: [500, 0], expect: 500 }],
          starter: 'export function applyDiscount(priceCents, percent) {\n  // your code here\n}\n',
          typeTests: code`
            // test: both parameters are numbers
            const params: Expect<Equal<Parameters<typeof mod.applyDiscount>, [priceCents: number, percent: number]>> = true;
            // test: returns a number
            const result: Expect<Equal<ReturnType<typeof mod.applyDiscount>, number>> = true;
            // test: a string price from a form does not compile
            // @ts-expect-error
            mod.applyDiscount('2000', 25);
          `,
          sol: 'export function applyDiscount(priceCents: number, percent: number): number {\n  return Math.round(priceCents * (1 - percent / 100));\n}',
          hints: ['Multiply by (1 - percent/100), then Math.round back to integer cents.'],
          why: 'The money-in-cents discipline from JavaScript carries over, now compiler-assisted: both inputs are guaranteed numeric, so the one remaining risk is the arithmetic itself (round exactly once, at the end). A `"25"` percent from a form field cannot reach this function uncoerced.',
        },
        {
          slug: 'ts-clamp-volume',
          fn: 'clampVolume',
          sig: 'clampVolume(v: number): number',
          desc: 'clamps a volume to the range 0-100',
          cases: [{ args: [50], expect: 50 }, { args: [-10], expect: 0 }, { args: [150], expect: 100 }],
          starter: 'export function clampVolume(v: number): number {\n  // your code here\n}\n',
          sol: 'export function clampVolume(v: number): number {\n  return Math.min(100, Math.max(0, v));\n}',
          hints: ['Math.max enforces the floor, Math.min the ceiling.'],
          why: 'Types and runtime guards are complementary: `: number` ensures the *kind* of value at compile time, while the clamp constrains its *range* at runtime. Annotations never replace range checks — they just eliminate the whole category of wrong-type bugs first.',
        },
        {
          slug: 'ts-initials2',
          fn: 'initialsOf',
          sig: 'initialsOf(first: string, last: string): string',
          desc: "returns the two upper-cased initials joined: `('ada', 'lovelace')` → `'AL'`",
          cases: [{ args: ['ada', 'lovelace'], expect: 'AL' }, { args: ['Grace', 'Hopper'], expect: 'GH' }],
          starter: 'export function initialsOf(first: string, last: string): string {\n  // your code here\n}\n',
          sol: "export function initialsOf(first: string, last: string): string {\n  return (first[0] + last[0]).toUpperCase();\n}",
          hints: ['Index each string at 0, concatenate, upper-case once.'],
          why: 'Indexing a `string` yields a `string` in TypeScript’s eyes, so the chain type-checks end to end. Two same-typed parameters are the one case annotations cannot help with argument order — naming (`first`, `last`) has to do that job.',
        },
        {
          slug: 'ts-hypotenuse',
          fn: 'hypotenuse',
          sig: 'hypotenuse(a: number, b: number): number',
          desc: 'returns the hypotenuse of a right triangle: `Math.sqrt(a * a + b * b)`',
          cases: [{ args: [3, 4], expect: 5 }, { args: [5, 12], expect: 13 }, { args: [0, 7], expect: 7 }],
          starter: 'export function hypotenuse(a: number, b: number): number {\n  // your code here\n}\n',
          sol: 'export function hypotenuse(a: number, b: number): number {\n  return Math.sqrt(a * a + b * b);\n}',
          hints: ['Square both, add, Math.sqrt.'],
          why: 'Math helpers like `Math.sqrt` are themselves typed (`(x: number) => number` in the standard library declarations), so your annotations connect to a fully-typed chain — the standard library is the biggest interface you program against.',
        },
        {
          slug: 'ts-yes-no',
          fn: 'yesNo',
          sig: "yesNo(value: boolean): string",
          desc: "converts a boolean to `'yes'` or `'no'`",
          cases: [{ args: [true], expect: 'yes' }, { args: [false], expect: 'no' }],
          difficulty: 1,
          starter: 'export function yesNo(value: boolean): string {\n  // your code here\n}\n',
          sol: "export function yesNo(value: boolean): string {\n  return value ? 'yes' : 'no';\n}",
          hints: ['A single ternary.'],
          why: 'Boolean-to-label conversion belongs at the display edge, in one typed function — scattering `b ? "yes" : "no"` ternaries through templates is how inconsistent wording ("Yes", "y", "true") creeps into UIs.',
        },
      ],
      (p) => tsFn(p)
    ),
    // Annotation-only fixes are graded by the type checker (typeTests), not by running the code.
    codeEx({
      slug: 'fix-line-total-types',
      title: 'Fix the types, keep the logic',
      language: 'ts',
      tier: 'core',
      forbid: NO_ESCAPE,
      prompt: code`
        This function's annotations disagree with what its body does, so it does not compile. Fix the **signature only** (the body stays exactly as it is) so it describes what the code really does. No \`any\`, no \`as\`.
      `,
      starter: code`
        export function lineTotal(item: string, qty: string, priceCents: number): number {
          const total = (qty * priceCents) / 100;
          return item + ': $' + total.toFixed(2);
        }
      `,
      solution: code`
        export function lineTotal(item: string, qty: number, priceCents: number): string {
          const total = (qty * priceCents) / 100;
          return item + ': $' + total.toFixed(2);
        }
      `,
      tests: [
        { name: 'exports lineTotal', code: "assert.equal(typeof mod.lineTotal, 'function', 'export lineTotal');" },
        { name: "lineTotal('mug', 3, 250) → 'mug: $7.50'", code: "assert.equal(mod.lineTotal('mug', 3, 250), 'mug: $7.50');" },
        { name: "lineTotal('pen', 1, 99) → 'pen: $0.99'", code: "assert.equal(mod.lineTotal('pen', 1, 99), 'pen: $0.99');" },
      ],
      typeTests: code`
        // test: item is a string, qty and priceCents are numbers
        const params: Expect<Equal<Parameters<typeof mod.lineTotal>, [item: string, qty: number, priceCents: number]>> = true;
        // test: returns the label string
        const result: Expect<Equal<ReturnType<typeof mod.lineTotal>, string>> = true;
        // test: a quantity typed as a string does not compile
        // @ts-expect-error
        mod.lineTotal('mug', '3', 250);
      `,
      hints: [
        'What does the body DO with qty? It multiplies, so its annotation must be number.',
        'What does the body return? A concatenated string.',
      ],
      explanation:
        'Annotations are claims, and wrong claims are worse than none: every caller would be forced to pass a string qty and expect a number back. Read the body to find the true types: qty is multiplied (number) and the result is string concatenation (string). The compiler checks consistency, but a human decides which side, annotation or implementation, is wrong.',
    }),
    codeEx({
      slug: 'ts-price-label-challenge',
      title: 'Challenge: price formatter',
      language: 'ts',
      difficulty: 3,
      prompt: code`
        Export \`priceLabel(cents: number, currency: string): string\` producing:
        - the amount as dollars with two decimals (divide by 100, use \`toFixed(2)\`)
        - prefixed by the currency symbol: \`'USD'\` → \`'$'\`, \`'EUR'\` → \`'€'\`, anything else → the currency code plus a space
        - negative amounts wrapped in parentheses WITHOUT a minus sign
        Examples: \`(1999, 'USD')\` → \`'$19.99'\`; \`(500, 'EUR')\` → \`'€5.00'\`; \`(500, 'SEK')\` → \`'SEK 5.00'\`; \`(-1250, 'USD')\` → \`'($12.50)'\`.
      `,
      starter: 'export function priceLabel(cents: number, currency: string): string {\n  // your code here\n}\n',
      solution: code`
        export function priceLabel(cents: number, currency: string): string {
          const abs = Math.abs(cents);
          const amount = (abs / 100).toFixed(2);
          let symbol: string;
          if (currency === 'USD') symbol = '$';
          else if (currency === 'EUR') symbol = '€';
          else symbol = currency + ' ';
          const body = symbol + amount;
          return cents < 0 ? '(' + body + ')' : body;
        }
      `,
      tests: [
        { name: 'exports priceLabel', code: "assert.equal(typeof mod.priceLabel, 'function', 'export priceLabel');" },
        { name: 'USD', code: "assert.equal(mod.priceLabel(1999, 'USD'), '$19.99');" },
        { name: 'EUR', code: "assert.equal(mod.priceLabel(500, 'EUR'), '€5.00');" },
        { name: 'unknown currency uses code + space', code: "assert.equal(mod.priceLabel(500, 'SEK'), 'SEK 5.00');" },
        { name: 'negative wrapped in parens', code: "assert.equal(mod.priceLabel(-1250, 'USD'), '($12.50)');" },
        { name: 'zero', code: "assert.equal(mod.priceLabel(0, 'USD'), '$0.00');" },
      ],
      hints: [
        'Take Math.abs(cents) first so toFixed never renders a minus sign.',
        'Resolve the symbol with an if/else chain; declare it `let symbol: string` before the branches.',
        'Decide on parentheses last, from the ORIGINAL sign of cents.',
      ],
      explanation:
        'A real formatting function has stages — normalize (abs), convert (cents to decimal string), decorate (symbol), wrap (negative styling) — and doing them in that order keeps each concern separate. The `let symbol: string` declaration shows annotation on a variable assigned across branches: TypeScript verifies every branch assigns a string before use.',
    }),
  ]
);

// ---------- Lesson: interfaces-and-object-types ----------

const interfacesLesson = lesson(
  'interfaces-and-object-types',
  'Interfaces & Object Types',
  `
## Describing object shapes

Most bugs in CRUD apps are shape bugs: a function expects \`{ id, title }\` and receives \`{ id, name }\`. An **interface** names a shape once, and every use is checked:

\`\`\`ts
interface User {
  id: number;
  name: string;
  email?: string;          // ? = optional: string | undefined
  readonly createdAt: string;  // cannot be reassigned after creation
}

function displayName(user: User): string {
  return user.name;            // ✓ checked property access
  // return user.nmae;         // ✗ compile error: typo caught!
}

const u: User = { id: 1, name: 'Ada', createdAt: '2024-01-01' };
// email omitted — fine, it's optional
\`\`\`

Line by line: each property gets a name and type. The \`?\` on \`email\` makes it optional — omitting it is legal, and reading it gives \`string | undefined\`, forcing you to handle the missing case. \`readonly\` forbids assignment after creation (\`u.createdAt = '...'\` is a compile error) — note this is **compile-time only**; the emitted JavaScript object is still mutable.

TypeScript is **structural**: any object with the right properties satisfies the interface, no \`implements\` declaration needed. Functions taking typed objects are where interfaces shine — the parameter annotation documents and enforces the whole contract at once.

### Common mistakes

- Using an optional property without handling \`undefined\` — that's the bug \`?\` exists to surface.
- Expecting \`readonly\` to protect objects at runtime. It doesn't; it's a compiler rule.
- Writing \`user: object\` — that says "some object", checking nothing useful. Name the shape.
`,
  [
    compileQuiz({
      slug: 'compile-excess-property',
      title: 'Will it compile? An extra property',
      code: code`
        interface User { id: number; name: string }
        function save(user: User): void {}
        save({ id: 1, name: 'Ada', role: 'admin' });
      `,
      answer: 2353,
      line: 3,
      choices: [
        { code: 2353, text: 'Line 3: `role` is not a property of `User`.' },
        { code: 2345, text: 'Line 3: the argument is missing a required member.' },
        { code: 2355, text: 'Line 2: `save` must return a value, not `void`.' },
      ],
      explanation:
        'Structural typing accepts extra properties on a *variable* that holds a User-shaped object, but an object literal written straight into the call gets an **excess property check**: an unknown key there is almost always a typo or a misunderstanding, so the compiler flags it. `void` means "returns nothing useful", so an empty body is fine.',
    }),
    quiz({
      slug: 'quiz-interface-syntax',
      prompt: 'Which correctly declares an interface for `{ id: 7, title: "Hi" }`?',
      options: [
        'interface Post { id: number; title: string; }',
        'interface Post = { id: number, title: string }',
        'interface Post { id: 7; title: "Hi"; }  // required',
        'type Post implements { id: number; title: string }',
      ],
      answer: 0,
      explanation:
        'An interface block lists `name: type;` members — no equals sign (that is `type` alias syntax). Option C is actually legal TypeScript (literal types!) but would accept ONLY id 7 and title "Hi", which is not what "an interface for posts" means.',
    }),
    quiz({
      slug: 'quiz-optional-prop',
      prompt: 'In `interface User { nickname?: string }`, what does the `?` mean for reading `user.nickname`?',
      options: [
        'It defaults to `""` when the object omits it',
        'The read is typed `string | undefined`',
        'Only code inside the interface can read it',
        'The read throws if the property is missing',
      ],
      answer: 1,
      explanation:
        'Optional means "may not be there", and the type system makes you face it: `user.nickname.toUpperCase()` is a compile error until you guard (`if (user.nickname)`) or default (`user.nickname ?? ""`). This converts the classic "undefined is not a function" runtime crash into a red squiggle.',
    }),
    quiz({
      slug: 'quiz-readonly',
      skills: ['immutability'],
      prompt: 'What does `readonly id: number` in an interface actually enforce?',
      difficulty: 2,
      options: [
        'The property is frozen at runtime, like `Object.freeze`',
        'Assigning to it is a compile error; at runtime nothing changes',
        'The property can be read only once per object',
        'The value must be a literal known at compile time',
      ],
      answer: 1,
      explanation:
        '`readonly` lives entirely in the type system: `user.id = 5` won’t compile, which prevents whole classes of accidental mutation — but the emitted JavaScript has no protection, so code outside TypeScript (or using `any`) can still mutate. For runtime immutability you need `Object.freeze`.',
    }),
    quiz({
      slug: 'quiz-structural',
      skills: ['type-narrowing'],
      prompt: 'Function `save(user: User)` expects `interface User { id: number; name: string }`. You call it with a variable holding `{ id: 1, name: "Ada", role: "admin" }`. What happens?',
      difficulty: 2,
      options: [
        'A compile error: `role` is not a member of `User`',
        'It compiles: the variable has every member `User` needs',
        'It compiles, but `save` throws when it reads `role`',
        'It compiles, and `role` is stripped before `save` runs',
      ],
      answer: 1,
      explanation:
        'Structural typing asks "does it have what User needs?" — extra properties on a variable are fine. (Passing a fresh object literal *directly* triggers stricter excess-property checking, a lint-like safeguard against typos.) Nothing is ever deleted; types don’t touch runtime values.',
    }),
    outputEx({
      slug: 'output-interface-use',
      language: 'ts',
      code: code`
        interface Product {
          name: string;
          priceCents: number;
          tags?: string[];
        }
        function describe(p: Product): string {
          const tagCount = p.tags ? p.tags.length : 0;
          return p.name + ' (' + tagCount + ' tags)';
        }
        console.log(describe({ name: 'mug', priceCents: 900, tags: ['kitchen', 'gift'] }));
        console.log(describe({ name: 'lamp', priceCents: 4500 }));
      `,
      explanation:
        'The optional `tags` forces the guard: present for the mug (2 tags), absent for the lamp (the ternary falls to 0 rather than crashing on `undefined.length`). Interfaces are erased at runtime — what executes is just property access and a ternary.',
    }),
    outputEx({
      slug: 'output-nested-object',
      language: 'ts',
      difficulty: 2,
      code: code`
        interface Address { city: string; zip: string; }
        interface Customer { name: string; address: Address; }
        function label(c: Customer): string {
          return c.name + ' — ' + c.address.city + ' ' + c.address.zip;
        }
        const cust: Customer = { name: 'Ada', address: { city: 'London', zip: 'E1' } };
        console.log(label(cust));
        console.log(cust.address.city.toUpperCase());
      `,
      hints: ['Interfaces nest by referencing other interfaces.'],
      explanation:
        'Shapes compose: `Customer` embeds `Address` by name, and the checker verifies the whole tree — `c.address.city` is known to be a string, so chaining `.toUpperCase()` is safe. "Ada — London E1" then "LONDON".',
    }),
    ...variants(
      [
        {
          slug: 'ts-full-name',
          fn: 'fullName',
          tier: 'core',
          forbid: NO_ESCAPE,
          prompt:
            "Export an interface `Person` with a string `first` and a string `last`, and export `fullName(p)` that takes a `Person` and returns `'<first> <last>'`. Write every type yourself: the starter has none. No `any`, no `as`.",
          cases: [
            { args: [{ first: 'Ada', last: 'Lovelace' }], expect: 'Ada Lovelace' },
            { args: [{ first: 'Grace', last: 'Hopper' }], expect: 'Grace Hopper' },
          ],
          starter: 'export interface Person {\n  // ...\n}\n\nexport function fullName(p) {\n  // your code here\n}\n',
          typeTests: code`
            // test: Person has exactly a string first and a string last
            const shape: Expect<Equal<mod.Person, { first: string; last: string }>> = true;
            // test: fullName takes a Person and returns a string
            const params: Expect<Equal<Parameters<typeof mod.fullName>, [p: mod.Person]>> = true;
            const result: Expect<Equal<ReturnType<typeof mod.fullName>, string>> = true;
            // test: an object missing last does not compile
            // @ts-expect-error
            mod.fullName({ first: 'Ada' });
          `,
          sol: code`
            export interface Person {
              first: string;
              last: string;
            }

            export function fullName(p: Person): string {
              return \`\${p.first} \${p.last}\`;
            }
          `,
          hints: ['Two string members in the interface; one template literal in the body.'],
          why: 'The interface turns a loose convention ("pass me something with first and last") into a checked contract. Every property read in the body is verified against it — rename `last` to `surname` in the interface and the compiler lists every line to update.',
        },
        {
          slug: 'ts-display-name',
          skills: ['type-narrowing'],
          fn: 'displayName',
          prompt: "Define `User { id: number; name: string; nickname?: string }` and export `displayName(u: User): string` returning the nickname when present, otherwise the name.",
          cases: [
            { args: [{ id: 1, name: 'Augusta Ada King', nickname: 'Ada' }], expect: 'Ada' },
            { args: [{ id: 2, name: 'Grace Hopper' }], expect: 'Grace Hopper' },
          ],
          starter: 'interface User {\n  // ...\n}\n\nexport function displayName(u: User): string {\n  // your code here\n}\n',
          sol: code`
            interface User {
              id: number;
              name: string;
              nickname?: string;
            }

            export function displayName(u: User): string {
              return u.nickname ?? u.name;
            }
          `,
          hints: ['The ? makes nickname string | undefined — `??` picks the fallback.'],
          why: 'The optional property and `??` are made for each other: the type system says "this might be undefined", and nullish coalescing is the one-token answer. A missing nickname falls through to name; an empty-string nickname (weird but present) would be kept — exactly what `??` means.',
        },
        {
          slug: 'ts-price-with-tax',
          fn: 'priceWithTax',
          prompt: "Define `Product { name: string; priceCents: number; taxRate: number }` and export `priceWithTax(p: Product): number` returning the price with tax, rounded: `Math.round(priceCents * (1 + taxRate))`.",
          cases: [
            { args: [{ name: 'mug', priceCents: 1000, taxRate: 0.08 }], expect: 1080 },
            { args: [{ name: 'pen', priceCents: 333, taxRate: 0.05 }], expect: 350 },
          ],
          starter: 'interface Product {\n  // ...\n}\n\nexport function priceWithTax(p: Product): number {\n  // your code here\n}\n',
          sol: code`
            interface Product {
              name: string;
              priceCents: number;
              taxRate: number;
            }

            export function priceWithTax(p: Product): number {
              return Math.round(p.priceCents * (1 + p.taxRate));
            }
          `,
          hints: ['One multiplication and one Math.round, reading both numeric members.'],
          why: 'Both numeric fields come pre-checked, so the only concern left is the money rule (round once, at the end). In plain JS, a `priceCents: "1000"` from a JSON import would coerce into "10001.08"-style chaos; the interface makes that a load-time type error instead.',
        },
        {
          slug: 'ts-make-user',
          fn: 'makeUser',
          prompt: "Define `User { id: number; username: string; active: boolean }` and export `makeUser(id: number, username: string): User` returning a new user with `active` defaulting to `true`.",
          cases: [
            { args: [1, 'ada'], expect: { id: 1, username: 'ada', active: true } },
            { args: [42, 'grace'], expect: { id: 42, username: 'grace', active: true } },
          ],
          starter: 'interface User {\n  // ...\n}\n\nexport function makeUser(id: number, username: string): User {\n  // your code here\n}\n',
          sol: code`
            interface User {
              id: number;
              username: string;
              active: boolean;
            }

            export function makeUser(id: number, username: string): User {
              return { id, username, active: true };
            }
          `,
          hints: ['Return an object literal; shorthand `{ id, username }` works when names match.'],
          why: 'A factory with a declared return type is self-verifying: forget `active` and the function no longer compiles, because the literal doesn’t satisfy `User`. This inverts the usual testing burden — the shape is proven at compile time, and tests only pin the VALUES.',
        },
        {
          slug: 'ts-update-email',
          pure: true,
          skills: ['immutability'],
          fn: 'updateEmail',
          prompt: "Define `Account { id: number; email: string; verified: boolean }` and export `updateEmail(acc: Account, email: string): Account` returning a NEW account object with the new email and `verified` reset to `false` (changing email requires re-verification). Do not mutate the input.",
          cases: [
            { args: [{ id: 1, email: 'old@x.io', verified: true }, 'new@x.io'], expect: { id: 1, email: 'new@x.io', verified: false } },
            { args: [{ id: 7, email: 'ada@x.io', verified: false }, 'ada@forge.dev'], expect: { id: 7, email: 'ada@forge.dev', verified: false } },
          ],
          starter: 'interface Account {\n  // ...\n}\n\nexport function updateEmail(acc: Account, email: string): Account {\n  // your code here\n}\n',
          sol: code`
            interface Account {
              id: number;
              email: string;
              verified: boolean;
            }

            export function updateEmail(acc: Account, email: string): Account {
              return { ...acc, email, verified: false };
            }
          `,
          hints: ['Spread the original, then override email and verified.'],
          why: 'Spread-and-override is the immutable update idiom, and the return annotation keeps it honest: the result must still be a complete `Account`. The business rule riding along (re-verification on email change) is the kind of invariant that belongs in exactly one function like this.',
        },
        {
          slug: 'ts-task-line',
          skills: ['type-narrowing'],
          fn: 'taskLine',
          prompt: "Define `Task { title: string; done: boolean; dueDate?: string }` and export `taskLine(t: Task): string` returning `'[x] <title>'` when done or `'[ ] <title>'` when not, appending `' (due <dueDate>)'` when dueDate is present. E.g. `{title:'ship', done:false, dueDate:'2024-04-01'}` → `'[ ] ship (due 2024-04-01)'`.",
          cases: [
            { args: [{ title: 'ship', done: false, dueDate: '2024-04-01' }], expect: '[ ] ship (due 2024-04-01)' },
            { args: [{ title: 'review', done: true }], expect: '[x] review' },
          ],
          starter: 'interface Task {\n  // ...\n}\n\nexport function taskLine(t: Task): string {\n  // your code here\n}\n',
          sol: code`
            interface Task {
              title: string;
              done: boolean;
              dueDate?: string;
            }

            export function taskLine(t: Task): string {
              const box = t.done ? '[x]' : '[ ]';
              const due = t.dueDate ? \` (due \${t.dueDate})\` : '';
              return \`\${box} \${t.title}\${due}\`;
            }
          `,
          hints: ['Build the checkbox and the optional suffix separately, then combine.'],
          why: 'Both conditional pieces resolve to strings before the final assembly — flat and readable versus one nested ternary. The optional `dueDate` again forces the presence check; the empty-string suffix is the neutral element that makes the final template unconditional.',
        },
        {
          slug: 'ts-move-point',
          skills: ['immutability'],
          fn: 'moveBy',
          prompt: "Define `Point { x: number; y: number }` and export `moveBy(p: Point, dx: number, dy: number): Point` returning a NEW point shifted by the deltas.",
          cases: [
            { args: [{ x: 1, y: 2 }, 3, -1], expect: { x: 4, y: 1 } },
            { args: [{ x: 0, y: 0 }, 0, 0], expect: { x: 0, y: 0 } },
          ],
          starter: 'interface Point {\n  // ...\n}\n\nexport function moveBy(p: Point, dx: number, dy: number): Point {\n  // your code here\n}\n',
          sol: code`
            interface Point {
              x: number;
              y: number;
            }

            export function moveBy(p: Point, dx: number, dy: number): Point {
              return { x: p.x + dx, y: p.y + dy };
            }
          `,
          hints: ['Return a fresh object literal computed from the old one.'],
          why: 'Small immutable value types like Point are where interfaces feel most natural: the function is a pure transformation from one Point to another, trivially testable. Returning a new object (not `p.x += dx`) keeps the caller’s point untouched.',
        },
        {
          slug: 'ts-contact-card',
          skills: ['type-narrowing'],
          fn: 'contactCard',
          prompt: "Define `Contact { name: string; email?: string; phone?: string }` and export `contactCard(c: Contact): string` returning the name, then `' · <email>'` if present, then `' · <phone>'` if present: `{name:'Ada', email:'a@x.io'}` → `'Ada · a@x.io'`.",
          cases: [
            { args: [{ name: 'Ada', email: 'a@x.io', phone: '555-1234' }], expect: 'Ada · a@x.io · 555-1234' },
            { args: [{ name: 'Bob', phone: '555-9999' }], expect: 'Bob · 555-9999' },
            { args: [{ name: 'Eve' }], expect: 'Eve' },
          ],
          starter: 'interface Contact {\n  // ...\n}\n\nexport function contactCard(c: Contact): string {\n  // your code here\n}\n',
          sol: code`
            interface Contact {
              name: string;
              email?: string;
              phone?: string;
            }

            export function contactCard(c: Contact): string {
              const parts = [c.name];
              if (c.email) parts.push(c.email);
              if (c.phone) parts.push(c.phone);
              return parts.join(' · ');
            }
          `,
          hints: ['Collect present parts into an array, then join — no separator bookkeeping.'],
          why: 'With two optional fields there are four shape combinations, and the collect-then-join pattern handles all of them without a single separator bug — the classic alternative (string concatenation with manual " · ") gets at least one combination wrong on the first try.',
        },
        {
          slug: 'ts-cart-item-total',
          reviewOf: 'ts-basics/type-annotations/interfaces-and-object-types/ts-invoice-challenge',
          fn: 'itemTotal',
          tier: 'core',
          forbid: NO_ESCAPE,
          prompt:
            'A cart line has a `sku` (text), a `priceCents` and a `qty` (both numbers), and the sku can never be changed once the line exists. Export an interface `CartItem` for it (use `readonly` for the sku) and export `itemTotal(item)` returning `priceCents * qty`. The starter has no types. No `any`, no `as`.',
          cases: [
            { args: [{ sku: 'A1', priceCents: 450, qty: 3 }], expect: 1350 },
            { args: [{ sku: 'B2', priceCents: 199, qty: 0 }], expect: 0 },
            { args: [{ sku: 'C3', priceCents: 1, qty: 7 }], expect: 7 },
          ],
          starter: 'export interface CartItem {\n  // ...\n}\n\nexport function itemTotal(item) {\n  // your code here\n}\n',
          typeTests: code`
            // test: CartItem has a readonly string sku and numeric priceCents and qty
            const shape: Expect<Equal<mod.CartItem, { readonly sku: string; priceCents: number; qty: number }>> = true;
            // test: itemTotal takes a CartItem and returns a number
            const params: Expect<Equal<Parameters<typeof mod.itemTotal>, [item: mod.CartItem]>> = true;
            const result: Expect<Equal<ReturnType<typeof mod.itemTotal>, number>> = true;
            // test: a quantity from a form (a string) does not compile
            // @ts-expect-error
            mod.itemTotal({ sku: 'A1', priceCents: 450, qty: '3' });
            // test: the sku cannot be reassigned
            const line: mod.CartItem = { sku: 'A1', priceCents: 450, qty: 3 };
            // @ts-expect-error
            line.sku = 'B2';
          `,
          sol: code`
            export interface CartItem {
              readonly sku: string;
              priceCents: number;
              qty: number;
            }

            export function itemTotal(item: CartItem): number {
              return item.priceCents * item.qty;
            }
          `,
          hints: ['One multiplication of two interface members.'],
          why: 'CartItem is the archetypal CRUD shape, and this one-liner is where JS carts go wrong: a qty arriving as the string "3" from a form multiplies fine but then `+= total` concatenates elsewhere. With the interface, string quantities are stopped at the boundary where the object is first typed.',
        },
        {
          slug: 'ts-progress',
          fn: 'progressPercent',
          prompt: "Define `Progress { done: number; total: number }` and export `progressPercent(p: Progress): number` returning the percentage complete rounded with `Math.round` — and `0` when total is `0`.",
          cases: [
            { args: [{ done: 3, total: 4 }], expect: 75 },
            { args: [{ done: 0, total: 0 }], expect: 0 },
            { args: [{ done: 1, total: 3 }], expect: 33 },
          ],
          starter: 'interface Progress {\n  // ...\n}\n\nexport function progressPercent(p: Progress): number {\n  // your code here\n}\n',
          sol: code`
            interface Progress {
              done: number;
              total: number;
            }

            export function progressPercent(p: Progress): number {
              if (p.total === 0) return 0;
              return Math.round((p.done / p.total) * 100);
            }
          `,
          hints: ['Guard the zero-total case first — 0/0 is NaN, not an error.'],
          why: 'Types eliminate the wrong-kind bugs but not the wrong-value ones: `total: 0` is a perfectly typed input that still needs the runtime guard against NaN. Interface for shape, guard for values — both layers, every time.',
        },
        {
          slug: 'ts-book-label',
          fn: 'bookLabel',
          prompt: "Define `Book { title: string; author: string; year: number }` and export `bookLabel(b: Book): string` returning `'<title> by <author> (<year>)'`.",
          cases: [
            { args: [{ title: 'SICP', author: 'Abelson', year: 1985 }], expect: 'SICP by Abelson (1985)' },
          ],
          starter: 'interface Book {\n  // ...\n}\n\nexport function bookLabel(b: Book): string {\n  // your code here\n}\n',
          sol: code`
            interface Book {
              title: string;
              author: string;
              year: number;
            }

            export function bookLabel(b: Book): string {
              return \`\${b.title} by \${b.author} (\${b.year})\`;
            }
          `,
          hints: ['One template literal reading all three members.'],
          why: 'Formatting functions that take the whole typed object (rather than three loose parameters) stay stable as the shape grows: add a `subtitle` to Book and this signature doesn’t change, while a `(title, author, year)` parameter list would churn at every call site.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          language: 'ts',
          prompt: p.prompt,
          starter: p.starter,
          solution: p.sol,
          tests: [
            { name: `${p.fn} is exported`, code: `assert.equal(typeof mod.${p.fn}, 'function', 'export a function named ${p.fn}');` },
            ...p.cases.map((c) => ({
              name: `${p.fn}(${c.args.map((a) => JSON.stringify(a)).join(', ')}) → ${JSON.stringify(c.expect)}${p.pure ? ' (inputs frozen)' : ''}`,
              code: p.pure
                ? `const freeze = (v) => { if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(freeze); } return v; };
                   const args = freeze(${JSON.stringify(c.args)});
                   let got;
                   try { got = mod.${p.fn}(...args); } catch (error) { if (error instanceof TypeError) assert.fail('${p.fn} must not modify its input (' + error.message + ')'); throw error; }
                   assert.deepStrictEqual(got, ${JSON.stringify(c.expect)});`
                : `assert.deepStrictEqual(mod.${p.fn}(...${JSON.stringify(c.args)}), ${JSON.stringify(c.expect)});`,
            })),
          ],
          hints: p.hints,
          explanation: p.why,
          tier: p.tier,
          typeTests: p.typeTests,
          forbid: p.forbid,
        })
    ),
    quiz({
      slug: 'quiz-object-type',
      prompt: 'Why is `function save(user: object)` a poor annotation compared to `function save(user: User)`?',
      options: [
        '`object` makes property reads slower at runtime',
        '`object` lets you read no named property at all',
        '`object` accepts only empty objects like `{}`',
        '`object` is not a type TypeScript can check',
      ],
      answer: 1,
      explanation:
        '`user: object` rules out primitives but that’s all: `user.name` is a compile error (the type has no known members), so code devolves into casts. A named shape gives you checked property access, autocompletion, and refactoring support — the actual value of TypeScript.',
    }),
    quiz({
      slug: 'quiz-interface-runtime',
      prompt: 'Your API returns JSON you cast as `User`. The server actually sent `{ id: "1" }` (a string id). What does TypeScript do?',
      difficulty: 2,
      options: [
        'It throws a `TypeError` when the JSON is parsed',
        'Nothing: the cast is never checked at runtime',
        'It converts the string id to a number for you',
        'It refuses to compile code that calls `JSON.parse`',
      ],
      answer: 1,
      explanation:
        'An interface is a compile-time *promise*, and casting JSON just asserts the promise without checking it. The classic production failure: everything compiles, then `user.id + 1` produces "11". At network/file/form boundaries, validate the shape at runtime; types take over from there inward.',
    }),
    codeEx({
      slug: 'ts-no-mutation',
      skills: ['immutability'],
      title: 'Immutability check',
      language: 'ts',
      prompt:
        "Define `Settings { theme: string; fontSize: number }` and export `withTheme(s: Settings, theme: string): Settings` returning a new settings object with the theme replaced — the ORIGINAL object must be unchanged afterwards (the test checks!).",
      starter: 'interface Settings {\n  // ...\n}\n\nexport function withTheme(s: Settings, theme: string): Settings {\n  // your code here\n}\n',
      solution: code`
        interface Settings {
          theme: string;
          fontSize: number;
        }

        export function withTheme(s: Settings, theme: string): Settings {
          return { ...s, theme };
        }
      `,
      tests: [
        { name: 'exports withTheme', code: "assert.equal(typeof mod.withTheme, 'function', 'export withTheme');" },
        { name: 'replaces the theme', code: "assert.deepStrictEqual(mod.withTheme({ theme: 'light', fontSize: 14 }, 'dark'), { theme: 'dark', fontSize: 14 });" },
        { name: 'does not mutate the input', code: "const original = { theme: 'light', fontSize: 14 }; mod.withTheme(original, 'dark'); assert.deepStrictEqual(original, { theme: 'light', fontSize: 14 }, 'input object must be unchanged');" },
      ],
      hints: ['Spread, then override: `{ ...s, theme }`.'],
      explanation:
        'TypeScript can mark properties `readonly`, but plain interfaces don’t stop `s.theme = theme` — immutability here is a discipline the test enforces at runtime. The `{ ...s, theme }` shape is how React state updates, reducer transitions, and good API layers all produce "the same thing, but with one change".',
    }),
    codeEx({
      slug: 'ts-invoice-challenge',
      skills: ['data-transformation'],
      title: 'Challenge: invoice totals',
      language: 'ts',
      difficulty: 3,
      prompt: code`
        Define the shapes \`Line { description: string; qty: number; unitCents: number }\` and \`Invoice { customer: string; lines: Line[]; taxRate: number }\`, then export \`invoiceTotal(inv: Invoice): { subtotalCents: number; taxCents: number; totalCents: number }\`:
        - subtotal = sum of \`qty * unitCents\` over the lines
        - tax = \`Math.round(subtotal * taxRate)\`
        - total = subtotal + tax
      `,
      starter: code`
        interface Line {
          // ...
        }
        interface Invoice {
          // ...
        }

        export function invoiceTotal(inv: Invoice): { subtotalCents: number; taxCents: number; totalCents: number } {
          // your code here
        }
      `,
      solution: code`
        interface Line {
          description: string;
          qty: number;
          unitCents: number;
        }

        interface Invoice {
          customer: string;
          lines: Line[];
          taxRate: number;
        }

        export function invoiceTotal(inv: Invoice): { subtotalCents: number; taxCents: number; totalCents: number } {
          let subtotalCents = 0;
          for (const line of inv.lines) {
            subtotalCents += line.qty * line.unitCents;
          }
          const taxCents = Math.round(subtotalCents * inv.taxRate);
          return { subtotalCents, taxCents, totalCents: subtotalCents + taxCents };
        }
      `,
      tests: [
        { name: 'exports invoiceTotal', code: "assert.equal(typeof mod.invoiceTotal, 'function', 'export invoiceTotal');" },
        {
          name: 'two-line invoice with 8% tax',
          code: "assert.deepStrictEqual(mod.invoiceTotal({ customer: 'Ada', lines: [{ description: 'mug', qty: 2, unitCents: 900 }, { description: 'pen', qty: 3, unitCents: 150 }], taxRate: 0.08 }), { subtotalCents: 2250, taxCents: 180, totalCents: 2430 });",
        },
        { name: 'empty invoice', code: "assert.deepStrictEqual(mod.invoiceTotal({ customer: 'Bob', lines: [], taxRate: 0.1 }), { subtotalCents: 0, taxCents: 0, totalCents: 0 });" },
        { name: 'rounds tax to nearest cent', code: "assert.deepStrictEqual(mod.invoiceTotal({ customer: 'Eve', lines: [{ description: 'x', qty: 1, unitCents: 333 }], taxRate: 0.05 }), { subtotalCents: 333, taxCents: 17, totalCents: 350 });" },
      ],
      hints: [
        'An interface member can be an array of another interface: `lines: Line[]`.',
        'Accumulate the subtotal in a loop (or reduce), then round the tax ONCE.',
        'The return type is an inline object type — braces in the annotation position.',
      ],
      explanation:
        'Nested shapes (`Invoice` containing `Line[]`) mirror how JSON actually arrives, and the checker follows the nesting: `line.qty * line.unitCents` is verified numeric two levels deep. The inline return type shows annotations don’t require named interfaces — though if several functions returned this triple, naming it (e.g. `Totals`) would be the next refactor. The money rules (integer cents, round once) now have compiler support end to end.',
    }),
  ]
);

// ---------- Lesson: arrays-and-tuples ----------

const arraysLesson = lesson(
  'arrays-and-tuples',
  'Typed Arrays & Tuples',
  `
## Many of one, or one of each

An **array type** is "any number of the same thing": \`number[]\`, \`string[]\`, \`Task[]\`. A **tuple** is the opposite — a fixed-length array where *each position* has its own type:

\`\`\`ts
const scores: number[] = [90, 85, 72];
scores.push('98');              // ✗ compile error — strings can't get in

const entry: [string, number] = ['ada', 1200];   // tuple: name, then score
const [name, score] = entry;    // name: string, score: number — destructured with types intact

function minMax(nums: number[]): [number, number] {
  return [Math.min(...nums), Math.max(...nums)];
}
const [lo, hi] = minMax([3, 1, 4]);   // lo = 1, hi = 4
\`\`\`

Line by line: the \`number[]\` annotation protects the array *forever* — every push, every assignment is checked, so a \`number[]\` can never secretly contain a string (the way JS arrays accumulate junk). The tuple \`[string, number]\` gives each slot a type: \`entry[0]\` is a string, \`entry[1]\` is a number, and \`entry[2]\` doesn't exist. Tuples are how typed functions return **two values at once** — \`minMax\` hands back a pair, and destructuring names the halves.

\`Array<number>\` is identical to \`number[]\` — two spellings, same type. Transforms keep types flowing: \`nums.map(n => n * 2)\` is still \`number[]\`, while \`words.map(w => w.length)\` turns \`string[]\` into \`number[]\`.

### Common mistakes

- Using an array where a tuple is meant: \`number[]\` says nothing about length or position meaning.
- Expecting tuple length to be enforced at runtime — like all types, it's compile-time only.
`,
  [
    compileQuiz({
      slug: 'compile-tuple-index',
      title: 'Will it compile? Reading past a tuple',
      code: code`
        function minMax(nums: number[]): [number, number] {
          return [Math.min(...nums), Math.max(...nums)];
        }
        const range = minMax([3, 9, 4]);
        export const third = range[2];
      `,
      answer: 2493,
      line: 5,
      choices: [
        { code: 2493, text: 'Line 5: the tuple has no element at index 2.' },
        { code: 2322, text: 'Line 2: a `number[]` is not a `[number, number]`.' },
        { code: 2556, text: 'Line 2: spreading `nums` into `Math.min` is not allowed.' },
      ],
      explanation:
        'The return type promises exactly two positions, so `range[2]` is rejected: a plain `number[]` would have let it through and handed you `undefined` at runtime. The array literal on line 2 is checked against the declared tuple, and spreading an array into `Math.min` is ordinary JavaScript.',
    }),
    quiz({
      slug: 'quiz-tuple-runtime',
      prompt: 'At runtime, what is a TypeScript tuple like `["ada", 1200]`?',
      difficulty: 2,
      options: [
        'A frozen `Tuple` object whose length cannot change',
        'A plain JavaScript array',
        'An object with the keys `0` and `1` but no `length`',
        'Two values the engine stores as separate variables',
      ],
      answer: 1,
      explanation:
        'Tuples compile to ordinary arrays; `Array.isArray` is true and `push` physically works (though the type checker scolds you). Like every type, the tuple-ness is erased — so data from JSON claiming to be a tuple deserves a runtime length check at the boundary.',
    }),
    quiz({
      slug: 'quiz-array-syntax',
      prompt: 'Which two annotations declare "an array of numbers"?',
      options: [
        '`number[]` and `Array<number>`',
        '`[number]` and `number[]`',
        '`Array(number)` and `number[]`',
        '`number[]` and `ReadonlyArray`',
      ],
      answer: 0,
      explanation:
        '`number[]` and `Array<number>` are interchangeable spellings; most style guides prefer the bracket form. Careful with `[number]`: that is a TUPLE of exactly one number, not an array of any length.',
    }),
    quiz({
      slug: 'quiz-tuple-vs-array',
      prompt: 'What does `[string, number]` promise that `(string | number)[]` does not?',
      difficulty: 2,
      options: [
        'Nothing: both accept the same arrays',
        'Two elements: a string, then a number',
        'That the array is frozen and cannot be pushed to',
        'At least one string and at least one number',
      ],
      answer: 1,
      explanation:
        'The tuple fixes both length and per-position types: `t[0]` is a string, `t[1]` is a number, `t[2]` is an error. The union array could be `[]`, `[1, 2, 3]`, or all strings — reading an element gives the mushy `string | number` requiring narrowing. Position-meaningful data wants tuples.',
    }),
    quiz({
      slug: 'quiz-push-wrong-type',
      prompt: "`const ids: number[] = [1, 2]; ids.push('3');` — what happens?",
      options: [
        "It compiles, and the array becomes `[1, 2, '3']`",
        'A compile error: a string is not a `number`',
        "It compiles, and `'3'` is converted to `3`",
        'It compiles, then throws a `TypeError` at runtime',
      ],
      answer: 1,
      explanation:
        'The element type governs every mutation method — push, unshift, splice, index assignment. This is the quiet superpower of typed arrays: a `number[]` stays homogeneous for its whole life, so downstream `ids.reduce((a, b) => a + b)` can never hit string concatenation.',
    }),
    quiz({
      slug: 'quiz-map-type-flow',
      skills: ['data-transformation'],
      prompt: 'Given `const words: string[]`, what is the type of `words.map(w => w.length)`?',
      options: ['`string[]`', '`number[]`', '`any[]`, since the callback has no annotation', '`(string | number)[]`'],
      answer: 1,
      explanation:
        'TypeScript tracks types through callbacks: inside the arrow, `w` is a string (inferred from the array), `w.length` is a number, so the mapped result is `number[]`. Transform pipelines stay fully typed without a single annotation — inference carries it all.',
    }),
    outputEx({
      slug: 'output-typed-transform',
      skills: ['data-transformation'],
      language: 'ts',
      code: code`
        const prices: number[] = [900, 1500, 250];
        const doubled: number[] = prices.map((p) => p * 2);
        const total: number = prices.reduce((sum, p) => sum + p, 0);
        console.log(doubled.join(','));
        console.log(total);
        console.log(prices.filter((p) => p >= 500).length);
      `,
      explanation:
        'map doubles each element (1800,3000,500), reduce sums the originals (2650), filter keeps the two prices ≥ 500. All three callbacks had their parameter type inferred from `number[]` — the annotations on `doubled` and `total` are documentation, not necessity.',
    }),
    outputEx({
      slug: 'output-tuple-destructure',
      language: 'ts',
      difficulty: 2,
      code: code`
        function divide(a: number, b: number): [number, number] {
          return [Math.floor(a / b), a % b];
        }
        const [quotient, remainder] = divide(17, 5);
        console.log(quotient);
        console.log(remainder);
        const pair: [string, number] = ['attempts', quotient + remainder];
        console.log(pair[0] + ': ' + pair[1]);
      `,
      hints: ['divide returns quotient and remainder as a pair.'],
      explanation:
        '17 ÷ 5 is quotient 3 remainder 2 — returned together as a tuple and destructured into two correctly-typed locals. The explicit pair at the end shows tuple indexing: `pair[0]` is known to be the string, `pair[1]` the number (3 + 2 = 5), printing "attempts: 5".',
    }),
    ...variants(
      [
        {
          slug: 'ts-sum-all',
          skills: ['data-transformation'],
          fn: 'sumAll',
          tier: 'core',
          forbid: NO_ESCAPE,
          prompt:
            "Export `sumAll(nums)` returning the sum of an array of numbers (0 for an empty array). The starter has no types: type the parameter as an array of numbers and the return as a number, so `sumAll(['1', '2'])` cannot compile. No `any`, no `as`.",
          cases: [{ args: [[1, 2, 3]], expect: 6 }, { args: [[]], expect: 0 }, { args: [[-5, 5]], expect: 0 }, { args: [[7]], expect: 7 }],
          starter: 'export function sumAll(nums) {\n  // your code here\n}\n',
          typeTests: code`
            // test: accepts an array of numbers and returns a number
            const asDeclared: (nums: number[]) => number = mod.sumAll;
            const result: Expect<Equal<ReturnType<typeof mod.sumAll>, number>> = true;
            // test: the parameter is not any
            const notAny: Expect<Equal<IsAny<Parameters<typeof mod.sumAll>[0]>, false>> = true;
            // test: an array of strings does not compile
            // @ts-expect-error
            mod.sumAll(['1', '2']);
          `,
          sol: 'export function sumAll(nums: number[]): number {\n  return nums.reduce((sum, n) => sum + n, 0);\n}',
          hints: ['reduce with initial value 0 — which also handles the empty array.'],
          why: 'The `0` initial value does double duty: it makes the empty-array case return 0 instead of throwing, and it tells TypeScript the accumulator is a number. Because the input is `number[]`, the `sum + n` inside can never become string concatenation.',
        },
        {
          slug: 'ts-longest-word',
          skills: ['data-transformation'],
          fn: 'longestWord',
          sig: 'longestWord(words: string[]): string',
          desc: "returns the longest string (first wins on ties). Assume a non-empty array",
          cases: [{ args: [['hi', 'hello', 'hey']], expect: 'hello' }, { args: [['abc', 'xyz']], expect: 'abc' }],
          starter: 'export function longestWord(words: string[]): string {\n  // your code here\n}\n',
          sol: code`
            export function longestWord(words: string[]): string {
              let best = words[0];
              for (const w of words) {
                if (w.length > best.length) best = w;
              }
              return best;
            }
          `,
          hints: ['Track best-so-far; strictly-greater keeps the first on ties.'],
          why: 'The strictly-greater comparison (`>` not `>=`) is what implements "first wins on ties" — flip it and the last tie-winner is returned instead. Inside the loop, `w` is inferred as `string` from `string[]`, so `.length` is always legal.',
        },
        {
          slug: 'ts-evens-only',
          pure: true,
          skills: ['data-transformation'],
          fn: 'evensOnly',
          sig: 'evensOnly(nums: number[]): number[]',
          desc: 'returns a new array with only the even numbers, preserving order',
          cases: [{ args: [[1, 2, 3, 4]], expect: [2, 4] }, { args: [[1, 3]], expect: [] }, { args: [[0, -2]], expect: [0, -2] }],
          starter: 'export function evensOnly(nums: number[]): number[] {\n  // your code here\n}\n',
          sol: 'export function evensOnly(nums: number[]): number[] {\n  return nums.filter((n) => n % 2 === 0);\n}',
          hints: ['filter with the n % 2 === 0 predicate.'],
          why: 'filter preserves the element type — `number[]` in, `number[]` out — and never mutates the input. Note 0 and −2 pass: `0 % 2` and `-2 % 2` are both 0, so the predicate is sign-agnostic.',
        },
        {
          slug: 'ts-word-lengths',
          skills: ['data-transformation'],
          fn: 'wordLengths',
          sig: 'wordLengths(words: string[]): number[]',
          desc: 'maps each word to its length',
          cases: [{ args: [['a', 'ab', 'abc']], expect: [1, 2, 3] }, { args: [[]], expect: [] }],
          difficulty: 1,
          starter: 'export function wordLengths(words: string[]): number[] {\n  // your code here\n}\n',
          sol: 'export function wordLengths(words: string[]): number[] {\n  return words.map((w) => w.length);\n}',
          hints: ['One map call.'],
          why: 'The signature tells the story before the body does: strings become numbers. This type-changing map is the simplest case of a typed pipeline — the compiler verifies the callback really does produce the declared output element type.',
        },
        {
          slug: 'ts-min-max',
          fn: 'minMax',
          sig: 'minMax(nums: number[]): [number, number]',
          desc: 'returns the tuple `[smallest, largest]`. Assume a non-empty array',
          cases: [{ args: [[3, 1, 4, 1, 5]], expect: [1, 5] }, { args: [[7]], expect: [7, 7] }],
          starter: 'export function minMax(nums: number[]): [number, number] {\n  // your code here\n}\n',
          sol: 'export function minMax(nums: number[]): [number, number] {\n  return [Math.min(...nums), Math.max(...nums)];\n}',
          hints: ['Spread the array into Math.min and Math.max; return both in one array literal.'],
          why: 'The tuple return type is the headline: one call yields two related values with their positions documented — callers destructure `const [lo, hi] = minMax(...)`. A plain `number[]` return would compile too, but would promise nothing about length or order.',
        },
        {
          slug: 'ts-split-name',
          fn: 'splitName',
          sig: 'splitName(full: string): [string, string]',
          desc: "splits a two-word name on the space into a `[first, last]` tuple: `'Ada Lovelace'` → `['Ada', 'Lovelace']`",
          cases: [{ args: ['Ada Lovelace'], expect: ['Ada', 'Lovelace'] }, { args: ['Grace Hopper'], expect: ['Grace', 'Hopper'] }],
          starter: 'export function splitName(full: string): [string, string] {\n  // your code here\n}\n',
          sol: code`
            export function splitName(full: string): [string, string] {
              const parts = full.split(' ');
              return [parts[0], parts[1]];
            }
          `,
          hints: ['split gives a string[]; return the first two elements as a tuple literal.'],
          why: '`split` returns `string[]` — unknown length — so repacking the two pieces into an explicit tuple literal is what upgrades the type to `[string, string]`. The function boundary converts loose data into a precise shape, which is most of what typed code does.',
        },
        {
          slug: 'ts-pair-distance',
          fn: 'distance',
          sig: 'distance(a: [number, number], b: [number, number]): number',
          desc: "computes the Euclidean distance between two `[x, y]` points: `([0,0], [3,4])` → `5`",
          cases: [{ args: [[0, 0], [3, 4]], expect: 5 }, { args: [[1, 1], [1, 1]], expect: 0 }],
          starter: 'export function distance(a: [number, number], b: [number, number]): number {\n  // your code here\n}\n',
          sol: code`
            export function distance(a: [number, number], b: [number, number]): number {
              const dx = b[0] - a[0];
              const dy = b[1] - a[1];
              return Math.sqrt(dx * dx + dy * dy);
            }
          `,
          hints: ['Subtract per coordinate, then Math.sqrt(dx² + dy²).'],
          why: 'Coordinate pairs are the canonical tuple: `[number, number]` says "exactly x then y", where `number[]` would accept `[1]` or `[1,2,3]`. Destructuring in the parameter list (`([x1, y1]: [number, number], ...)`) would work too — same types, different style.',
        },
        {
          slug: 'ts-entries-to-object',
          reviewOf: 'ts-basics/type-annotations/arrays-and-tuples/ts-scoreboard-challenge',
          skills: ['data-transformation'],
          fn: 'entriesToObject',
          tier: 'core',
          forbid: NO_ESCAPE,
          prompt:
            "Export `entriesToObject(entries)` converting an array of `[key, value]` pairs (a text key, then a numeric value) into an object: `[['a', 1], ['b', 2]]` → `{ a: 1, b: 2 }`; later duplicates overwrite earlier ones. The starter has no types: type each pair as a **tuple** (so a pair written the wrong way round cannot compile) and the result as `Record<string, number>`. No `any`, no `as`.",
          cases: [
            { args: [[['a', 1], ['b', 2]]], expect: { a: 1, b: 2 } },
            { args: [[]], expect: {} },
            { args: [[['x', 1], ['x', 9]]], expect: { x: 9 } },
          ],
          starter: 'export function entriesToObject(entries) {\n  // your code here\n}\n',
          typeTests: code`
            // test: accepts [string, number] pairs and returns Record<string, number>
            const asDeclared: (entries: [string, number][]) => Record<string, number> = mod.entriesToObject;
            const result: Expect<Equal<ReturnType<typeof mod.entriesToObject>, Record<string, number>>> = true;
            // test: a pair with the value first does not compile
            // @ts-expect-error
            mod.entriesToObject([[1, 'a']]);
            // test: a pair with a string value does not compile
            // @ts-expect-error
            mod.entriesToObject([['a', '1']]);
          `,
          sol: code`
            export function entriesToObject(entries: [string, number][]): Record<string, number> {
              const out: Record<string, number> = {};
              for (const [key, value] of entries) {
                out[key] = value;
              }
              return out;
            }
          `,
          hints: ['`for (const [key, value] of entries)` destructures each tuple.', '`Record<string, number>` is the type for "object with string keys and number values".'],
          why: '`[string, number][]` reads inside-out: an array of pairs — exactly what `Object.entries` produces and `Object.fromEntries` consumes (which is a one-line alternative solution). `Record<K, V>` is the standard type for dictionary-shaped objects; you will use it constantly for lookups and tallies.',
        },
        {
          slug: 'ts-average-above',
          fn: 'countAbove',
          sig: 'countAbove(scores: number[], threshold: number): number',
          desc: 'counts how many scores are strictly greater than the threshold',
          cases: [{ args: [[50, 80, 90], 75], expect: 2 }, { args: [[50], 50], expect: 0 }, { args: [[], 10], expect: 0 }],
          difficulty: 1,
          starter: 'export function countAbove(scores: number[], threshold: number): number {\n  // your code here\n}\n',
          sol: 'export function countAbove(scores: number[], threshold: number): number {\n  return scores.filter((s) => s > threshold).length;\n}',
          hints: ['filter then .length — or a loop with a counter.'],
          why: 'filter-then-length is the idiomatic "count matching" one-liner. The boundary case (50 is not above 50) is pinned by a test because strictly-vs-inclusive is precisely the kind of spec detail types cannot express — tests and types cover different failure modes.',
        },
        {
          slug: 'ts-reverse-copy',
          pure: true,
          skills: ['immutability'],
          fn: 'reverseCopy',
          sig: 'reverseCopy(items: string[]): string[]',
          desc: 'returns a NEW array with the elements in reverse order, leaving the input unchanged',
          cases: [{ args: [['a', 'b', 'c']], expect: ['c', 'b', 'a'] }, { args: [[]], expect: [] }],
          starter: 'export function reverseCopy(items: string[]): string[] {\n  // your code here\n}\n',
          sol: 'export function reverseCopy(items: string[]): string[] {\n  return [...items].reverse();\n}',
          hints: ['reverse() mutates — spread into a copy first.'],
          why: '`reverse` is one of the mutating array methods (with sort and splice), so the spread-copy guards the caller’s data. The types don’t catch mutation — `items.reverse()` compiles fine — which is why the no-mutation rule stays a convention tests must enforce.',
        },
        {
          slug: 'ts-top-n',
          pure: true,
          skills: ['data-transformation', 'immutability'],
          fn: 'topN',
          sig: 'topN(scores: number[], n: number): number[]',
          desc: 'returns the `n` largest scores in descending order, without mutating the input',
          cases: [
            { args: [[10, 50, 30, 20], 2], expect: [50, 30] },
            { args: [[5], 3], expect: [5] },
            { args: [[], 2], expect: [] },
          ],
          starter: 'export function topN(scores: number[], n: number): number[] {\n  // your code here\n}\n',
          sol: 'export function topN(scores: number[], n: number): number[] {\n  return [...scores].sort((a, b) => b - a).slice(0, n);\n}',
          hints: ['Copy, sort descending with (a, b) => b - a, slice the first n.'],
          why: 'Copy-sort-slice is the leaderboard idiom. The descending comparator `b - a` trips people up (positive means "a after b"), and `slice(0, n)` gracefully handles n larger than the array — no bounds check needed.',
        },
        {
          slug: 'ts-range-pairs',
          skills: ['data-transformation'],
          fn: 'indexPairs',
          sig: 'indexPairs(words: string[]): [number, string][]',
          desc: "pairs each word with its index: `['a', 'b']` → `[[0, 'a'], [1, 'b']]`",
          cases: [
            { args: [['a', 'b']], expect: [[0, 'a'], [1, 'b']] },
            { args: [[]], expect: [] },
          ],
          starter: 'export function indexPairs(words: string[]): [number, string][] {\n  // your code here\n}\n',
          sol: 'export function indexPairs(words: string[]): [number, string][] {\n  return words.map((w, i): [number, string] => [i, w]);\n}',
          hints: ['map’s callback receives (element, index) — return them as a tuple.', 'Annotate the callback’s return as [number, string] so the literal is read as a tuple, not a mixed array.'],
          why: 'An array of tuples — `[number, string][]` — is the typed version of what `Array.entries()` yields. The callback return annotation matters: without it TypeScript infers each `[i, w]` literal as `(number | string)[]` (a loose mixed array), which would not satisfy the declared tuple-array return type.',
        },
      ],
      (p) => tsFn(p)
    ),
    codeEx({
      slug: 'ts-swap-pair',
      title: 'Swap a typed pair',
      language: 'ts',
      prompt:
        'Export `swapPair(pair: [string, number]): [number, string]` returning the elements in reverse order — the RETURN tuple type is reversed too.',
      starter: 'export function swapPair(pair: [string, number]): [number, string] {\n  // your code here\n}\n',
      solution: 'export function swapPair(pair: [string, number]): [number, string] {\n  return [pair[1], pair[0]];\n}',
      tests: [
        { name: 'exports swapPair', code: "assert.equal(typeof mod.swapPair, 'function', 'export swapPair');" },
        { name: 'swaps', code: "assert.deepStrictEqual(mod.swapPair(['ada', 1]), [1, 'ada']);" },
        { name: 'another pair', code: "assert.deepStrictEqual(mod.swapPair(['x', 99]), [99, 'x']);" },
      ],
      hints: ['Index 1 first, index 0 second, in a new tuple literal.'],
      explanation:
        'Tuples track types per position, so swapping values swaps types: the signature `[string, number] → [number, string]` *is* the documentation. Returning `[pair[0], pair[1]]` by mistake would be a compile error — a reversed-order bug caught by the type checker alone.',
    }),
    codeEx({
      slug: 'ts-scoreboard-challenge',
      skills: ['data-transformation'],
      title: 'Challenge: scoreboard',
      language: 'ts',
      difficulty: 3,
      prompt: code`
        Export \`scoreboard(entries: [string, number][]): { winner: string; totalPoints: number; average: number }\` for an array of \`[playerName, points]\` tuples:
        - \`winner\`: the name with the highest points (first wins ties)
        - \`totalPoints\`: sum of all points
        - \`average\`: totalPoints / number of entries, rounded with \`Math.round\`
        Assume at least one entry.
      `,
      starter: 'export function scoreboard(entries: [string, number][]): { winner: string; totalPoints: number; average: number } {\n  // your code here\n}\n',
      solution: code`
        export function scoreboard(entries: [string, number][]): { winner: string; totalPoints: number; average: number } {
          let winner = entries[0][0];
          let best = entries[0][1];
          let totalPoints = 0;
          for (const [name, points] of entries) {
            totalPoints += points;
            if (points > best) {
              best = points;
              winner = name;
            }
          }
          return { winner, totalPoints, average: Math.round(totalPoints / entries.length) };
        }
      `,
      tests: [
        { name: 'exports scoreboard', code: "assert.equal(typeof mod.scoreboard, 'function', 'export scoreboard');" },
        { name: 'full scoreboard', code: "assert.deepStrictEqual(mod.scoreboard([['ada', 90], ['bob', 70], ['eve', 85]]), { winner: 'ada', totalPoints: 245, average: 82 });" },
        { name: 'first wins ties', code: "assert.equal(mod.scoreboard([['first', 50], ['second', 50]]).winner, 'first');" },
        { name: 'single entry', code: "assert.deepStrictEqual(mod.scoreboard([['solo', 10]]), { winner: 'solo', totalPoints: 10, average: 10 });" },
      ],
      hints: [
        'One pass can track the running total AND the best-so-far simultaneously.',
        'Destructure each tuple in the loop head: for (const [name, points] of entries).',
        'Strictly-greater (>) keeps the first winner on ties.',
      ],
      explanation:
        'A single loop carries three pieces of state (total, best score, best name), demonstrating the tuple-heavy data flow of leaderboards and analytics: pairs in, summary object out. The destructuring loop head keeps the body readable, and every variable stays correctly typed without one annotation inside the function — the signature at the boundary did all the work.',
    }),
  ]
);

// ---------- Lesson: functions-and-signatures ----------

const functionsLesson = lesson(
  'functions-and-signatures',
  'Function Types & Signatures',
  `
## Functions describing functions

Callbacks are values, so they have types too. A **function type** spells out parameters and return: \`(n: number) => boolean\` is "takes a number, gives a boolean":

\`\`\`ts
function countMatching(nums: number[], predicate: (n: number) => boolean): number {
  let count = 0;
  for (const n of nums) {
    if (predicate(n)) count++;
  }
  return count;
}
countMatching([1, 2, 3, 4], (n) => n % 2 === 0);   // 2 — n is inferred as number!
\`\`\`

Line by line: the second parameter's type is itself a signature. At the call site, the arrow function's \`n\` needs no annotation — TypeScript infers it from the expected callback type (*contextual typing*). Pass \`(s) => s.toUpperCase()\` instead and the compiler objects: strings don't come out of a \`number[]\`.

Parameters can be **optional** (\`port?: number\` — becomes \`number | undefined\`) or **defaulted** (\`greeting = 'Hello'\` — type inferred, caller may omit). Optional/defaulted parameters must come after required ones.

Two special return types: \`void\` means "returns nothing useful — don't use the result"; \`never\` means "never returns at all" (always throws, or loops forever).

### Common mistakes

- Writing \`callback: Function\` — that's the \`any\` of function types; spell out the signature.
- Putting an optional parameter before a required one — a compile error with a confusing message.
- Confusing \`void\` (returns, but nothing) with \`never\` (doesn't return).
`,
  [
    compileQuiz({
      slug: 'compile-callback-param',
      title: 'Will it compile? A typed predicate',
      code: code`
        function countMatching(nums: number[], predicate: (n: number) => boolean): number {
          return nums.filter(predicate).length;
        }
        export const long = countMatching([120, 45], (n) => n.length > 2);
      `,
      answer: 2339,
      line: 4,
      choices: [
        { code: 2339, text: 'Line 4: `n` is a number, which has no `length`.' },
        { code: 7006, text: 'Line 4: `n` needs an annotation inside the arrow.' },
        { code: 2345, text: 'Line 2: `filter` cannot take the predicate as is.' },
      ],
      explanation:
        'The arrow is written where a `(n: number) => boolean` is expected, so TypeScript gives `n` the type `number` without any annotation (contextual typing). That is exactly why the mistake is caught: numbers have no `length`. Passing the predicate straight to `filter` is fine, because its type matches what `filter` wants.',
    }),
    quiz({
      slug: 'quiz-callback-type',
      skills: ['higher-order-functions'],
      prompt: 'Which annotation says "fn takes a string and returns a number"?',
      options: [
        'fn: (s: string) => number',
        'fn: string => number()',
        'fn: Function<string, number>',
        'fn: callback(string): number',
      ],
      answer: 0,
      explanation:
        'Function types mirror arrow syntax: parenthesized, annotated parameters, fat arrow, return type. The parameter NAME (`s`) is required in the type but purely documentary — `(input: string) => number` is the same type.',
    }),
    quiz({
      slug: 'quiz-void',
      prompt: 'What does a return type of `void` mean?',
      options: [
        'The function returns `null` to signal it has no result',
        'Nothing useful comes back; callers ignore the result',
        'The function must contain no `return` statement at all',
        'The function may return a value of any type it likes',
      ],
      answer: 1,
      explanation:
        '`void` marks "nothing meaningful comes back" — loggers, event handlers, forEach callbacks. A bare `return;` is allowed. Assigning a void call’s result and using it is the mistake the annotation exists to flag.',
    }),
    quiz({
      slug: 'quiz-never',
      prompt: 'Which function is correctly typed as returning `never`?',
      difficulty: 2,
      options: [
        'function f(): never { return undefined; }',
        'function fail(m: string): never { throw Error(m); }',
        'function g(): never { console.log("never"); }',
        'async function h(): never { await stop(); }',
      ],
      answer: 1,
      explanation:
        '`never` means control NEVER comes back normally: the function always throws (or loops forever). `fail` qualifies — every call ends in a throw. Returning undefined or falling off the end returns normally, which is `void` territory, not `never`.',
    }),
    quiz({
      slug: 'quiz-optional-param-order',
      prompt: 'Why is `function f(tag?: string, value: number)` rejected by the compiler?',
      options: [
        'Optional parameters are allowed only in arrow functions',
        'A required parameter cannot follow an optional one',
        '`tag` needs a default value, because `?` is not enough',
        'An optional parameter cannot have a primitive type',
      ],
      answer: 1,
      explanation:
        'Arguments bind by position, so with an optional first slot, `f(5)` can’t tell whether 5 is the tag (wrong type) or the value (then what’s the tag?). Required-first ordering removes the ambiguity, which is why the rule exists in every language with optional parameters.',
    }),
    quiz({
      slug: 'quiz-default-param',
      prompt: "In `function greet(name: string, greeting = 'Hello')`, what is the type of `greeting` and can callers omit it?",
      options: [
        '`any`, and callers must always pass it',
        '`string`, and callers may omit it',
        '`string | undefined` inside the body, and it may be omitted',
        "`'Hello'` only, so no other greeting is accepted",
      ],
      answer: 1,
      explanation:
        'A default value does two jobs: it makes the parameter optional AND lets its type be inferred (string, from ‘Hello’). Unlike `greeting?: string`, inside the body the type is plain `string` — the default has already filled the undefined hole for you.',
    }),
    quiz({
      slug: 'quiz-function-type-bad',
      prompt: 'Why is `callback: Function` considered the `any` of function types?',
      difficulty: 2,
      options: [
        'It accepts named functions only, never arrows',
        'Calls through it check no arguments or result',
        'It is deprecated syntax that strict mode rejects',
        'It forces the callback to run synchronously',
      ],
      answer: 1,
      explanation:
        '`Function` says "it’s callable" and nothing more: you can invoke it with the wrong arguments and use its result as anything. Spelling out the signature — `(item: string) => boolean` — is what makes callback-passing code actually safe.',
    }),
    outputEx({
      slug: 'output-callback-use',
      skills: ['higher-order-functions'],
      language: 'ts',
      code: code`
        function twice(fn: (n: number) => number, start: number): number {
          return fn(fn(start));
        }
        console.log(twice((n) => n + 3, 10));
        console.log(twice((n) => n * 2, 5));
      `,
      explanation:
        'Applying the callback twice: 10 +3 +3 = 16, then 5 ×2 ×2 = 20. The arrows’ parameter `n` is contextually typed as number from the declared callback signature — no annotation needed at the call sites.',
    }),
    outputEx({
      slug: 'output-default-params',
      language: 'ts',
      difficulty: 2,
      code: code`
        function box(text: string, pad = 1, edge = '*'): string {
          const spaces = ' '.repeat(pad);
          return edge + spaces + text + spaces + edge;
        }
        console.log(box('hi'));
        console.log(box('hi', 3));
        console.log(box('hi', 0, '|'));
      `,
      hints: ['Each call fills the defaults left to right.'],
      explanation:
        "Defaults fill from the left: box('hi') uses pad 1 and '*' → '* hi *'; box('hi', 3) overrides just pad → '*   hi   *'; the third call overrides both → '|hi|'. To override a later default you must supply the earlier ones — positional parameters have no skipping.",
    }),
    ...variants(
      [
        {
          slug: 'ts-apply-twice',
          skills: ['higher-order-functions'],
          fn: 'applyTwice',
          tier: 'core',
          forbid: NO_ESCAPE,
          prompt:
            'Export `applyTwice(fn, n)` that applies `fn` to the number `n`, then applies it again to the result: `applyTwice((x) => x + 1, 5)` → `7`. The starter has no types: give `fn` a function type that takes a number and returns a number, and annotate `n` and the return. No `any`, no `Function`, no `as`.',
          starter: 'export function applyTwice(fn, n) {\n  // your code here\n}\n',
          typeTests: code`
            // test: fn is (n: number) => number, n is a number, the result is a number
            const params: Expect<Equal<Parameters<typeof mod.applyTwice>, [fn: (n: number) => number, n: number]>> = true;
            const result: Expect<Equal<ReturnType<typeof mod.applyTwice>, number>> = true;
            // test: a callback that returns a string does not compile
            // @ts-expect-error
            mod.applyTwice((x: number) => String(x), 5);
            // test: inside the callback, x is inferred as a number
            mod.applyTwice((x) => x.toFixed(0).length, 5);
          `,
          sol: 'export function applyTwice(fn: (n: number) => number, n: number): number {\n  return fn(fn(n));\n}',
          tests: [
            { name: 'applies twice', code: 'assert.equal(mod.applyTwice((n) => n + 1, 5), 7);' },
            { name: 'with doubling', code: 'assert.equal(mod.applyTwice((n) => n * 3, 2), 18);' },
          ],
          hints: ['Nest the calls: fn(fn(n)).'],
          why: 'The function-type annotation documents and enforces the whole protocol: whatever callers pass must accept and return a number, so `fn(fn(n))` composes safely — the inner result is guaranteed to be valid input for the outer call.',
        },
        {
          slug: 'ts-count-matching',
          reviewOf: 'ts-basics/type-annotations/functions-and-signatures/ts-filter-map-challenge',
          skills: ['higher-order-functions'],
          fn: 'countMatching',
          tier: 'core',
          forbid: NO_ESCAPE,
          prompt:
            'Export `countMatching(nums, predicate)` counting how many numbers in the array satisfy the predicate: `countMatching([1, 2, 3, 4], (n) => n % 2 === 0)` → `2`. The starter has no types: type the array, the predicate (a number in, a boolean out) and the return. No `any`, no `Function`, no `as`.',
          starter: 'export function countMatching(nums, predicate) {\n  // your code here\n}\n',
          typeTests: code`
            // test: takes number[] and a (n: number) => boolean predicate
            const asDeclared: (nums: number[], predicate: (n: number) => boolean) => number = mod.countMatching;
            const result: Expect<Equal<ReturnType<typeof mod.countMatching>, number>> = true;
            const notAny: Expect<Equal<IsAny<Parameters<typeof mod.countMatching>[1]>, false>> = true;
            // test: the predicate parameter is inferred as a number
            mod.countMatching([1, 2], (n) => n.toFixed(1) === '1.0');
            // test: an array of strings does not compile
            // @ts-expect-error
            mod.countMatching(['1', '2'], () => true);
          `,
          sol: 'export function countMatching(nums: number[], predicate: (n: number) => boolean): number {\n  return nums.filter(predicate).length;\n}',
          tests: [
            { name: 'counts evens', code: 'assert.equal(mod.countMatching([1, 2, 3, 4], (n) => n % 2 === 0), 2);' },
            { name: 'none match', code: 'assert.equal(mod.countMatching([1, 3], (n) => n > 10), 0);' },
            { name: 'empty array', code: 'assert.equal(mod.countMatching([], () => true), 0);' },
          ],
          hints: ['The predicate slots straight into filter.'],
          why: 'A predicate parameter — `(n: number) => boolean` — is the most common callback shape in application code. Passing it directly to `filter` works because the types line up exactly; the compiler verifies that compatibility rather than you hoping.',
        },
        {
          slug: 'ts-transform-all',
          skills: ['higher-order-functions', 'data-transformation'],
          fn: 'transformAll',
          prompt: 'Export `transformAll(words: string[], fn: (s: string) => string): string[]` applying `fn` to every element and returning the new array.',
          starter: 'export function transformAll(words: string[], fn: (s: string) => string): string[] {\n  // your code here\n}\n',
          sol: 'export function transformAll(words: string[], fn: (s: string) => string): string[] {\n  return words.map(fn);\n}',
          tests: [
            { name: 'uppercases', code: "assert.deepStrictEqual(mod.transformAll(['a', 'b'], (s) => s.toUpperCase()), ['A', 'B']);" },
            { name: 'adds suffix', code: "assert.deepStrictEqual(mod.transformAll(['x'], (s) => s + '!'), ['x!']);" },
            { name: 'returns a new array and leaves the input alone', code: "const words = Object.freeze(['a', 'b']); const out = mod.transformAll(words, (s) => s + s); assert.deepStrictEqual(out, ['aa', 'bb']); assert.notEqual(out, words); assert.deepStrictEqual(words, ['a', 'b']);" },
          ],
          hints: ['map takes the callback directly.'],
          why: 'This is `map` with the types written out loud — useful mostly as a reading exercise: the signature alone tells you everything the function can do. With both element types fixed to string, the callback can only be a string transformer.',
        },
        {
          slug: 'ts-build-url',
          fn: 'buildUrl',
          prompt: "Export `buildUrl(host: string, path: string, port?: number): string`: return `'https://<host>:<port><path>'` when port is given, else `'https://<host><path>'`. E.g. `('api.example.com', '/users', 8080)` → `'https://api.example.com:8080/users'`.",
          starter: 'export function buildUrl(host: string, path: string, port?: number): string {\n  // your code here\n}\n',
          sol: code`
            export function buildUrl(host: string, path: string, port?: number): string {
              const portPart = port === undefined ? '' : \`:\${port}\`;
              return \`https://\${host}\${portPart}\${path}\`;
            }
          `,
          tests: [
            { name: 'with port', code: "assert.equal(mod.buildUrl('api.example.com', '/users', 8080), 'https://api.example.com:8080/users');" },
            { name: 'without port', code: "assert.equal(mod.buildUrl('example.com', '/'), 'https://example.com/');" },
          ],
          hints: ['Check `port === undefined` — an optional parameter arrives as undefined when omitted.', 'Build the optional ":port" piece first, then one template literal.'],
          why: 'Inside the body, `port` is `number | undefined`, and the explicit `=== undefined` check narrows it — safer than truthiness, which would also treat port 0 as absent. Building the optional fragment separately keeps the final template linear.',
        },
        {
          slug: 'ts-greet-default',
          fn: 'greetWith',
          prompt: "Export `greetWith(name: string, greeting = 'Hello'): string` returning `'<greeting>, <name>!'`. Callers may omit the greeting.",
          starter: "export function greetWith(name: string, greeting = 'Hello'): string {\n  // your code here\n}\n",
          sol: "export function greetWith(name: string, greeting = 'Hello'): string {\n  return `${greeting}, ${name}!`;\n}",
          tests: [
            { name: 'default greeting', code: "assert.equal(mod.greetWith('Ada'), 'Hello, Ada!');" },
            { name: 'custom greeting', code: "assert.equal(mod.greetWith('Ada', 'Hola'), 'Hola, Ada!');" },
          ],
          hints: ['The default goes in the parameter list; the body never checks for undefined.'],
          why: 'Compare with an optional `greeting?: string`: the default version keeps the body clean (greeting is always a string inside) and centralizes the fallback in the signature where readers see it. Prefer defaults over optionals whenever a sensible fallback exists.',
        },
        {
          slug: 'ts-join-with',
          fn: 'joinWith',
          prompt: "Export `joinWith(parts: string[], separator = ', '): string` joining the parts with the separator (default comma-space).",
          starter: "export function joinWith(parts: string[], separator = ', '): string {\n  // your code here\n}\n",
          sol: "export function joinWith(parts: string[], separator = ', '): string {\n  return parts.join(separator);\n}",
          tests: [
            { name: 'default separator', code: "assert.equal(mod.joinWith(['a', 'b', 'c']), 'a, b, c');" },
            { name: 'custom separator', code: "assert.equal(mod.joinWith(['a', 'b'], ' | '), 'a | b');" },
            { name: 'empty array', code: "assert.equal(mod.joinWith([]), '');" },
          ],
          hints: ['Delegate to Array.prototype.join.'],
          why: 'A thin typed wrapper over a builtin still adds value: the default separator becomes team policy in one place, and the signature advertises it. The inferred type of `separator` is string — defaults propagate types without annotations.',
        },
        {
          slug: 'ts-make-multiplier',
          skills: ['higher-order-functions', 'closures'],
          fn: 'makeMultiplier',
          prompt: 'Export `makeMultiplier(factor: number): (n: number) => number` returning a function that multiplies its argument by `factor`. Note the RETURN type is itself a function type.',
          starter: 'export function makeMultiplier(factor: number): (n: number) => number {\n  // your code here\n}\n',
          sol: 'export function makeMultiplier(factor: number): (n: number) => number {\n  return (n) => n * factor;\n}',
          tests: [
            { name: 'returns a working function', code: 'const triple = mod.makeMultiplier(3); assert.equal(triple(7), 21);' },
            { name: 'independent multipliers', code: 'const x2 = mod.makeMultiplier(2); const x10 = mod.makeMultiplier(10); assert.equal(x2(5), 10); assert.equal(x10(5), 50);' },
          ],
          hints: ['Return an arrow closing over factor; its parameter type is inferred from the declared return type.'],
          why: 'Closures and types meet: the returned arrow closes over `factor` (JavaScript) while the annotation `(n: number) => number` types the product (TypeScript). The arrow’s `n` needs no annotation — the declared return type contextually types it.',
        },
        {
          slug: 'ts-tally-with',
          skills: ['higher-order-functions'],
          fn: 'tallyWith',
          prompt: 'Export `tallyWith(items: string[], score: (item: string) => number): number` that sums `score(item)` across all items.',
          starter: 'export function tallyWith(items: string[], score: (item: string) => number): number {\n  // your code here\n}\n',
          sol: code`
            export function tallyWith(items: string[], score: (item: string) => number): number {
              let total = 0;
              for (const item of items) {
                total += score(item);
              }
              return total;
            }
          `,
          tests: [
            { name: 'sums lengths', code: "assert.equal(mod.tallyWith(['ab', 'cde'], (s) => s.length), 5);" },
            { name: 'constant scorer', code: "assert.equal(mod.tallyWith(['x', 'y', 'z'], () => 10), 30);" },
            { name: 'empty', code: 'assert.equal(mod.tallyWith([], (s) => s.length), 0);' },
          ],
          hints: ['Loop and accumulate — or reduce with the scorer inside.'],
          why: 'The callback here is a *projection* (string → number) rather than a predicate — the second great callback species. Separating "how to walk the data" (this function) from "how to value each item" (the callback) is the decomposition underlying map/reduce and most analytics code.',
        },
        {
          slug: 'ts-any-match',
          skills: ['higher-order-functions'],
          fn: 'anyMatch',
          prompt: 'Export `anyMatch(nums: number[], predicate: (n: number) => boolean): boolean` returning `true` when at least one element satisfies the predicate, stopping at the first hit.',
          starter: 'export function anyMatch(nums: number[], predicate: (n: number) => boolean): boolean {\n  // your code here\n}\n',
          sol: 'export function anyMatch(nums: number[], predicate: (n: number) => boolean): boolean {\n  return nums.some(predicate);\n}',
          tests: [
            { name: 'finds a match', code: 'assert.equal(mod.anyMatch([1, 3, 4], (n) => n % 2 === 0), true);' },
            { name: 'no match', code: 'assert.equal(mod.anyMatch([1, 3], (n) => n % 2 === 0), false);' },
            { name: 'empty array → false', code: 'assert.equal(mod.anyMatch([], () => true), false);' },
            { name: 'short-circuits', code: 'let calls = 0; mod.anyMatch([2, 4, 6], (n) => { calls++; return n === 2; }); assert.equal(calls, 1);' },
          ],
          hints: ['Array.prototype.some does exactly this, including the early exit.'],
          why: '`some` is the existential quantifier with built-in short-circuiting, which the call-counting test verifies. Its sibling `every` is the universal one; together with filter/map/reduce they cover nearly all typed collection logic without manual loops.',
        },
        {
          slug: 'ts-repeat-call',
          skills: ['higher-order-functions'],
          fn: 'collectCalls',
          prompt: 'Export `collectCalls(times: number, fn: (i: number) => string): string[]` calling `fn` with each index `0 .. times-1` and collecting the results in order.',
          starter: 'export function collectCalls(times: number, fn: (i: number) => string): string[] {\n  // your code here\n}\n',
          sol: code`
            export function collectCalls(times: number, fn: (i: number) => string): string[] {
              const out: string[] = [];
              for (let i = 0; i < times; i++) {
                out.push(fn(i));
              }
              return out;
            }
          `,
          tests: [
            { name: 'collects indexed results', code: "assert.deepStrictEqual(mod.collectCalls(3, (i) => 'row' + i), ['row0', 'row1', 'row2']);" },
            { name: 'zero times', code: 'assert.deepStrictEqual(mod.collectCalls(0, () => "x"), []);' },
          ],
          hints: ['A classic indexed for loop pushing fn(i).'],
          why: 'Generating N things from a function of the index is the typed version of "render N rows" — the callback receives the position and decides the content. The annotation `(i: number) => string` keeps the division of labor explicit.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          language: 'ts',
          prompt: p.prompt,
          starter: p.starter,
          solution: p.sol,
          tests: [
            { name: `${p.fn} is exported`, code: `assert.equal(typeof mod.${p.fn}, 'function', 'export a function named ${p.fn}');` },
            ...p.tests,
          ],
          hints: p.hints,
          explanation: p.why,
          tier: p.tier,
          typeTests: p.typeTests,
          forbid: p.forbid,
        })
    ),
    codeEx({
      slug: 'ts-fail-never',
      skills: ['error-handling'],
      title: 'A never-returning helper',
      language: 'ts',
      prompt:
        "Export `fail(message: string): never` that always throws `new Error(message)`, plus `firstOrFail(items: string[]): string` returning the first element — or calling `fail('empty list')` when the array is empty.",
      starter: code`
        export function fail(message: string): never {
          // your code here
        }

        export function firstOrFail(items: string[]): string {
          // your code here
        }
      `,
      solution: code`
        export function fail(message: string): never {
          throw new Error(message);
        }

        export function firstOrFail(items: string[]): string {
          if (items.length === 0) fail('empty list');
          return items[0];
        }
      `,
      tests: [
        { name: 'exports both', code: "assert.equal(typeof mod.fail, 'function', 'export fail'); assert.equal(typeof mod.firstOrFail, 'function', 'export firstOrFail');" },
        { name: 'fail always throws', code: "assert.throws(() => mod.fail('boom'), /boom/);" },
        { name: 'firstOrFail returns first', code: "assert.equal(mod.firstOrFail(['a', 'b']), 'a');" },
        { name: 'firstOrFail throws on empty', code: "assert.throws(() => mod.firstOrFail([]), /empty list/);" },
      ],
      hints: [
        'fail’s entire body is one throw statement — that is what makes `never` accurate.',
        'firstOrFail can return items[0] after the guard; the never-returning call satisfies the string return type on the empty path.',
      ],
      explanation:
        'Because `fail` is typed `never`, the compiler knows code after it is unreachable — so `firstOrFail` type-checks: on the empty path control provably never reaches the end, and on the other path a string is returned. Assertion helpers like this (`fail`, `assertNever`, `unreachable`) let you fail fast while keeping return types honest.',
    }),
    codeEx({
      slug: 'ts-compose',
      skills: ['higher-order-functions'],
      title: 'Compose two functions',
      language: 'ts',
      prompt:
        'Export `compose(f: (n: number) => number, g: (n: number) => number): (n: number) => number` returning a NEW function that computes `f(g(n))` — g first, then f.',
      starter: 'export function compose(f: (n: number) => number, g: (n: number) => number): (n: number) => number {\n  // your code here\n}\n',
      solution: 'export function compose(f: (n: number) => number, g: (n: number) => number): (n: number) => number {\n  return (n) => f(g(n));\n}',
      tests: [
        { name: 'exports compose', code: "assert.equal(typeof mod.compose, 'function', 'export compose');" },
        { name: 'g runs first', code: 'const addThenDouble = mod.compose((n) => n * 2, (n) => n + 1); assert.equal(addThenDouble(5), 12);' },
        { name: 'order matters', code: 'const doubleThenAdd = mod.compose((n) => n + 1, (n) => n * 2); assert.equal(doubleThenAdd(5), 11);' },
      ],
      hints: ['Return an arrow: (n) => f(g(n)).', 'The "order matters" test distinguishes f(g(n)) from g(f(n)) — read it carefully.'],
      explanation:
        'Functions in, function out: all three positions share the `(n: number) => number` type, so composition is closed — you can compose compositions. The two tests pin the order convention (mathematical: compose(f, g) applies g first), the exact detail that bites when someone assumes pipeline order.',
    }),
    codeEx({
      slug: 'ts-filter-map-challenge',
      skills: ['higher-order-functions', 'data-transformation'],
      title: 'Challenge: filterMap',
      language: 'ts',
      difficulty: 3,
      prompt: code`
        Export \`filterMap(nums: number[], keep: (n: number) => boolean, transform: (n: number) => string): string[]\` — in ONE pass over the input (a single loop), collect \`transform(n)\` for every element where \`keep(n)\` is true, preserving order.
      `,
      starter: 'export function filterMap(nums: number[], keep: (n: number) => boolean, transform: (n: number) => string): string[] {\n  // your code here\n}\n',
      solution: code`
        export function filterMap(nums: number[], keep: (n: number) => boolean, transform: (n: number) => string): string[] {
          const out: string[] = [];
          for (const n of nums) {
            if (keep(n)) {
              out.push(transform(n));
            }
          }
          return out;
        }
      `,
      tests: [
        { name: 'exports filterMap', code: "assert.equal(typeof mod.filterMap, 'function', 'export filterMap');" },
        { name: 'filters then transforms', code: "assert.deepStrictEqual(mod.filterMap([1, 2, 3, 4], (n) => n % 2 === 0, (n) => 'n' + n), ['n2', 'n4']);" },
        { name: 'nothing kept', code: "assert.deepStrictEqual(mod.filterMap([1, 3], (n) => n > 10, String), []);" },
        { name: 'everything kept in order', code: "assert.deepStrictEqual(mod.filterMap([3, 1, 2], () => true, (n) => String(n * 10)), ['30', '10', '20']);" },
        { name: 'transform only called on kept items', code: "let calls = 0; mod.filterMap([1, 2, 3], (n) => n === 2, (n) => { calls++; return String(n); }); assert.equal(calls, 1, 'transform must run only for kept elements');" },
      ],
      hints: [
        'One loop, one `if`, one push — not .filter().map(), which would be two passes (and the last test counts transform calls).',
        'Annotate the accumulator: const out: string[] = [].',
        'The two callbacks have different types: predicate returns boolean, transform returns string.',
      ],
      explanation:
        'Two differently-typed callbacks cooperate under one roof: the predicate gates, the transformer converts, and the declared types make it impossible to pass them in the wrong order (`(n) => boolean` is not assignable where `(n) => string` is expected). The single-pass requirement — enforced by counting transform calls — is the standard efficiency refinement over chaining filter().map(), worth knowing even though the chained version is fine for small arrays.',
    }),
  ]
);

export default module_('type-annotations', 'Type Annotations', [
  warmupLesson,
  ...[primitivesLesson, interfacesLesson, arraysLesson, functionsLesson].map(withExplain),
]);
