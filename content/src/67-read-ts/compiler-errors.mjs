// Lesson: reading real compiler errors. "Fix the type error" exercises graded by the TypeScript
// compiler (strict) through typeTests, plus run-time tests for behaviour. Appended to the end of the
// types-as-docs module by the course file, after the existing lessons.
import { lesson, quiz, matchEx, typeEx, code } from '../_lib.mjs';
import { withRules } from '../_ts.mjs';
import { EXPLAIN_BACKS } from './explain-backs.mjs';

// D-13: the prompts rule out any, as casts (as const is allowed), ! and @ts- comments; the grader now enforces it.
const FORBID = ['any', 'as', 'non-null', 'ts-ignore'];

const RULES =
  'Change the code so it compiles under `strict`. Do not use `any`, `as` casts, `!` non-null assertions or `@ts-` comments, and do not change the exported types: the type tests pin them, and the run-time tests check the behaviour.';

// A fenced block of compiler output for a `code` template, where it sits at 6 spaces of indentation
// (`code` dedents by the smallest indent, so every interpolated line must carry it too).
const errorBlock = (lines) => ['```text', ...lines, '```'].join('\n      ');

const explanationMd = `
## Reading a compiler error

Every error from \`tsc\` has the same parts: **where** (line:column), a **code** (\`TS2339\`), a first line
that states the problem, and indented lines that explain *why*, from the outside in. Reading all of it
usually tells you the fix; the first line alone often does not.

### Worked example

\`\`\`ts
type Reply = { status: 'sent'; messageId: string } | { status: 'bounced'; reason: string };

function summary(r: Reply): string {
  if (r.reason) return 'bounced: ' + r.reason;   // line 4
  return 'sent as ' + r.messageId;
}
\`\`\`

\`\`\`text
4:9 TS2339 Property 'reason' does not exist on type 'Reply'.
  Property 'reason' does not exist on type '{ status: "sent"; messageId: string; }'.
\`\`\`

Walk it:

1. **4:9** points at \`r.reason\` in the \`if\`.
2. **TS2339** is "property does not exist". On a union, a property is readable only if *every* member has it.
3. The indented line names the member that lacks it: the sent shape. So the compiler is not saying the
   field is wrong, it is saying you have not yet proved which member you hold.
4. The fix is a check the compiler understands: \`if (r.status === 'bounced') return 'bounced: ' + r.reason;\`.
   Inside the \`if\`, \`r\` is narrowed to the bounced member, and below it to the sent member, so
   \`r.messageId\` compiles too.

### Codes you will meet most

- **TS2322 / TS2345**: a value is not assignable to the target type (an assignment or an argument). Read
  the indented lines down to the property that differs.
- **TS18048 / TS2532**: a value may be \`undefined\`. Handle the missing case; do not silence it with \`!\`.
- **TS2339**: the property is not on the type (or not on every member of a union). Narrow first.
- **TS7006 / TS7053**: something is implicitly \`any\` (an untyped parameter, an index into \`{}\`). Give it a type.
- **TS1064**: an \`async\` function declared with a non-\`Promise\` return type.

### Common mistakes

- Reaching for \`as\`, \`!\` or \`any\`. Each makes the error go away and keeps the bug: the compiler was
  describing a real case (a missing product, a failed result) that the code does not handle.
- Fixing the line the error points at when the cause is elsewhere. A widened \`status: string\` is reported
  where the object is used, but the cause is where it was declared.
- Changing the shared type to fit the broken code (adding \`error?: string\` to the success shape) instead of
  fixing the code to fit the type.

In the exercises below, the starter is the code that fails and the prompt shows the compiler's output.
They are graded by the compiler and by run-time tests.
`;

export default lesson('compiler-errors', 'Fix the Type Error: Reading Compiler Messages', explanationMd, [
  quiz({
    slug: 'quiz-union-property-error',
    title: 'What is TS2339 telling you?',
    difficulty: 2,
    skills: ['code-reading', 'type-narrowing'],
    prompt: code`
      \`\`\`ts
      type Shape = { kind: 'circle'; radius: number } | { kind: 'square'; side: number };

      export function area(s: Shape): number {
        return s.side * s.side;
      }
      \`\`\`

      The compiler reports (twice, once per \`s.side\`):

      ${errorBlock(["4:12 TS2339 Property 'side' does not exist on type 'Shape'.", "  Property 'side' does not exist on type '{ kind: \"circle\"; radius: number; }'."])}

      What does it mean?
    `,
    options: [
      'The union needs a `side?: number` field added to its circle member',
      'Nothing proved which member `s` is, and circles have no `side`',
      'The property is misspelled, and the square member names this field differently',
      'TypeScript cannot read fields of a union until it is cast to one member',
    ],
    answer: 1,
    explanation:
      'On a union you may read a property only when every member has it. The indented line names the member that lacks `side`, so the fix is to narrow first (`switch (s.kind)` with a case per shape), not to change the type or cast. Adding an optional `side` to the circle would compile, but it would allow a circle with a side and still compute the wrong area for circles.',
  }),
  matchEx({
    slug: 'match-error-codes',
    title: 'Error code to fix',
    skills: ['code-reading', 'type-narrowing'],
    prompt: 'Match each compiler error to the fix that addresses its cause.',
    pairs: [
      ["`TS18048 'product' is possibly 'undefined'.`", 'Handle the not-found case before using it'],
      ["`TS2322 Type 'string' is not assignable to type 'Status'.`", 'Keep the literal type where the value is declared'],
      ["`TS7053 Element implicitly has an 'any' type ... type '{}'.`", 'Give the accumulator a Record type'],
      ["`TS2339 Property 'id' does not exist on type 'T'.`", 'Constrain the type parameter'],
      ['`TS1064 The return type of an async function ... must be ... Promise<T>`', 'Declare the result as a Promise'],
    ],
    hints: ['Read the type named at the end of each message: it tells you what the compiler had to work with.'],
    explanation:
      'Each code names a different gap. "Possibly undefined" is a missing branch. "Not assignable to Status" usually comes from a literal widened to `string` where it was declared. An index into `{}` means the empty object was never given a type. A property missing on `T` means the generic promised nothing about `T`. An `async` function always returns a Promise, so its declared type must be one.',
  }),
  withRules(typeEx({
    slug: 'fix-possibly-undefined',
    title: 'Fix: \'product\' is possibly \'undefined\'',
    language: 'ts',
    format: 'debugging',
    tier: 'core',
    difficulty: 2,
    skills: ['code-reading', 'debugging', 'error-handling'],
    prompt: code`
      \`priceOf\` does not compile:

      ${errorBlock(["5:10 TS18048 'product' is possibly 'undefined'."])}

      \`find\` returns \`undefined\` when nothing matches, and the code does not handle that. Make an unknown
      sku throw \`Error('unknown sku: ' + sku)\`; a known sku returns its price.

      ${RULES}
    `,
    starter: code`
      export type Product = { sku: string; name: string; price: number };

      export function priceOf(products: Product[], sku: string): number {
        const product = products.find((p) => p.sku === sku);
        return product.price;
      }
    `,
    solution: code`
      export type Product = { sku: string; name: string; price: number };

      export function priceOf(products: Product[], sku: string): number {
        const product = products.find((p) => p.sku === sku);
        if (product === undefined) throw new Error('unknown sku: ' + sku);
        return product.price;
      }
    `,
    typeTests: code`
      // test: priceOf still takes products and a sku and returns a number
      const r: Expect<Equal<ReturnType<typeof mod.priceOf>, number>> = true;
      const p: Expect<Equal<Parameters<typeof mod.priceOf>[0], mod.Product[]>> = true;

      // test: Product is unchanged
      const t: Expect<Equal<mod.Product, { sku: string; name: string; price: number }>> = true;
    `,
    tests: [
      {
        name: 'a known sku returns its price',
        code: `
          assert.equal(typeof mod.priceOf, 'function', 'export priceOf');
          const products = [{ sku: 'A1', name: 'Mug', price: 900 }, { sku: 'B2', name: 'Pen', price: 150 }];
          assert.equal(mod.priceOf(products, 'B2'), 150);
        `,
      },
      {
        name: 'an unknown sku throws a clear error',
        code: `
          assert.throws(() => mod.priceOf([{ sku: 'A1', name: 'Mug', price: 900 }], 'Z9'), /unknown sku: Z9/);
        `,
      },
    ],
    hints: [
      'Add a check between the `find` and the `return`.',
      'After `if (product === undefined) throw ...`, the compiler narrows `product` to `Product`.',
    ],
    explanation:
      'TS18048 is the compiler pointing at a real run-time case: a discontinued product makes `find` return `undefined`, and `product.price` would throw a `TypeError` far from the cause. A check that throws a named error handles the case and narrows `product` for the next line. Writing `product!.price` would compile and keep the crash.',
  }), { forbid: FORBID }),
  withRules(typeEx({
    slug: 'fix-widened-literal',
    title: 'Fix: Type \'string\' is not assignable to type \'Status\'',
    language: 'ts',
    format: 'debugging',
    difficulty: 2,
    skills: ['code-reading', 'debugging'],
    prompt: code`
      \`newTicket\` does not compile:

      ${errorBlock([
        "7:3 TS2322 Type '{ title: string; id: number; status: string; }' is not assignable to type 'Ticket'.",
        "  Types of property 'status' are incompatible.",
        "    Type 'string' is not assignable to type 'Status'.",
      ])}

      The error is reported on line 7, but the cause is on line 4. Fix the declaration so \`status\` keeps the
      type \`Status\`. Behaviour stays the same: defaults are \`title: 'Untitled'\`, \`status: 'open'\`, and a
      non-empty \`title\` argument replaces the default title.

      ${RULES.replace('`as` casts', '`as` casts (`as const` and `satisfies` are fine)')}
    `,
    starter: code`
      export type Status = 'open' | 'closed';
      export type Ticket = { id: number; title: string; status: Status };

      const defaults = { title: 'Untitled', status: 'open' };

      export function newTicket(id: number, title?: string): Ticket {
        return { ...defaults, id, ...(title ? { title } : {}) };
      }
    `,
    solution: code`
      export type Status = 'open' | 'closed';
      export type Ticket = { id: number; title: string; status: Status };

      const defaults: Omit<Ticket, 'id'> = { title: 'Untitled', status: 'open' };

      export function newTicket(id: number, title?: string): Ticket {
        return { ...defaults, id, ...(title ? { title } : {}) };
      }
    `,
    typeTests: code`
      // test: newTicket returns a Ticket whose status is Status
      const r: Expect<Equal<ReturnType<typeof mod.newTicket>, mod.Ticket>> = true;
      const t = mod.newTicket(1);
      const s: Expect<Equal<typeof t.status, mod.Status>> = true;

      // test: the exported types are unchanged
      const st: Expect<Equal<mod.Status, 'open' | 'closed'>> = true;
      const tk: Expect<Equal<mod.Ticket, { id: number; title: string; status: mod.Status }>> = true;
    `,
    tests: [
      {
        name: 'defaults apply',
        code: `
          assert.equal(typeof mod.newTicket, 'function', 'export newTicket');
          assert.deepStrictEqual(mod.newTicket(1), { title: 'Untitled', status: 'open', id: 1 });
        `,
      },
      {
        name: 'a title replaces the default',
        code: `
          assert.deepStrictEqual(mod.newTicket(2, 'Login fails'), { title: 'Login fails', status: 'open', id: 2 });
          assert.equal(mod.newTicket(3, '').title, 'Untitled');
        `,
      },
    ],
    hints: [
      'Hover `defaults` in your head: without an annotation, `{ status: \'open\' }` is inferred as `{ status: string }`.',
      'Annotate `defaults` (`Omit<Ticket, \'id\'>` or `{ title: string; status: Status }`), or keep the literal with `satisfies`/`as const`.',
    ],
    explanation:
      'A `const` object\'s properties are mutable, so TypeScript widens `\'open\'` to `string` when it infers the object\'s type. The mismatch only surfaces when the object meets `Ticket` on line 7, three lines from the cause. Annotating the declaration (or using `satisfies`) keeps `status` as `Status` from the start, and the error disappears where it was reported.',
  }), { forbid: FORBID }),
  withRules(typeEx({
    slug: 'fix-untyped-accumulator',
    title: 'Fix: implicit any when indexing {}',
    language: 'ts',
    format: 'debugging',
    difficulty: 2,
    skills: ['code-reading', 'debugging', 'data-transformation'],
    prompt: code`
      \`countBy\` does not compile:

      ${errorBlock([
        "3:5 TS7053 Element implicitly has an 'any' type because expression of type 'string' can't be used to index type '{}'.",
        "  No index signature with a parameter of type 'string' was found on type '{}'.",
        "3:21 TS7053 Element implicitly has an 'any' type because expression of type 'string' can't be used to index type '{}'.",
        "  No index signature with a parameter of type 'string' was found on type '{}'.",
      ])}

      \`reduce\` takes its accumulator type from the initial value, and \`{}\` has no keys. Give the accumulator
      the type \`Record<string, number>\` so \`countBy(['a', 'b', 'a'])\` returns \`{ a: 2, b: 1 }\` and its
      return type is \`Record<string, number>\`.

      ${RULES}
    `,
    starter: code`
      export function countBy(items: string[]) {
        return items.reduce((counts, item) => {
          counts[item] = (counts[item] ?? 0) + 1;
          return counts;
        }, {});
      }
    `,
    solution: code`
      export function countBy(items: string[]) {
        return items.reduce<Record<string, number>>((counts, item) => {
          counts[item] = (counts[item] ?? 0) + 1;
          return counts;
        }, {});
      }
    `,
    typeTests: code`
      // test: countBy returns Record<string, number>
      const r: Expect<Equal<ReturnType<typeof mod.countBy>, Record<string, number>>> = true;

      // test: countBy takes an array of strings
      const p: Expect<Equal<Parameters<typeof mod.countBy>[0], string[]>> = true;
    `,
    tests: [
      {
        name: 'counts each item',
        code: `
          assert.equal(typeof mod.countBy, 'function', 'export countBy');
          assert.deepStrictEqual(mod.countBy(['a', 'b', 'a']), { a: 2, b: 1 });
          assert.deepStrictEqual(mod.countBy([]), {});
        `,
      },
    ],
    hints: [
      '`reduce` has a type parameter for the accumulator: `items.reduce<T>(fn, initial)`.',
      'Either `items.reduce<Record<string, number>>(...)` or a typed variable `const start: Record<string, number> = {}` passed as the initial value.',
    ],
    explanation:
      'Without a type argument, `reduce` infers the accumulator from its second argument, and the type of `{}` is an object with no known keys, so indexing it with a string is implicitly `any`. Passing the type argument tells `reduce` what the accumulator is from the start, which types both the callback and the return value. `{} as Record<string, number>` also compiles, but it is a cast where a type argument says the same thing without overriding the checker.',
  }), { forbid: FORBID }),
  withRules(typeEx({
    slug: 'fix-narrow-result',
    title: 'Fix: Property \'error\' does not exist on type \'Result\'',
    language: 'ts',
    format: 'debugging',
    tier: 'core',
    difficulty: 2,
    skills: ['code-reading', 'debugging', 'discriminated-unions'],
    prompt: code`
      \`describe\` does not compile:

      ${errorBlock([
        "4:9 TS2339 Property 'error' does not exist on type 'Result'.",
        "  Property 'error' does not exist on type '{ ok: true; value: number; }'.",
        "4:38 TS2339 Property 'error' does not exist on type 'Result'.",
        "  Property 'error' does not exist on type '{ ok: true; value: number; }'.",
        "5:21 TS2339 Property 'value' does not exist on type 'Result'.",
        "  Property 'value' does not exist on type '{ ok: false; error: string; }'.",
      ])}

      Narrow on the discriminant so both branches compile: a failure returns \`'failed: ' + error\`, a success
      returns \`'got ' + value\`. Do not change \`Result\`.

      ${RULES}
    `,
    starter: code`
      export type Result = { ok: true; value: number } | { ok: false; error: string };

      export function describe(r: Result): string {
        if (r.error) return 'failed: ' + r.error;
        return 'got ' + r.value;
      }
    `,
    solution: code`
      export type Result = { ok: true; value: number } | { ok: false; error: string };

      export function describe(r: Result): string {
        if (!r.ok) return 'failed: ' + r.error;
        return 'got ' + r.value;
      }
    `,
    typeTests: code`
      // test: Result is unchanged
      const t: Expect<Equal<mod.Result, { ok: true; value: number } | { ok: false; error: string }>> = true;

      // test: describe takes a Result and returns a string
      const p: Expect<Equal<Parameters<typeof mod.describe>[0], mod.Result>> = true;
      const r: Expect<Equal<ReturnType<typeof mod.describe>, string>> = true;
    `,
    tests: [
      {
        name: 'describes a failure',
        code: `
          assert.equal(typeof mod.describe, 'function', 'export describe');
          assert.equal(mod.describe({ ok: false, error: 'timeout' }), 'failed: timeout');
        `,
      },
      {
        name: 'describes a success, including zero',
        code: `
          assert.equal(mod.describe({ ok: true, value: 42 }), 'got 42');
          assert.equal(mod.describe({ ok: true, value: 0 }), 'got 0');
        `,
      },
      {
        name: 'a failure with an empty message is still a failure',
        code: `
          assert.equal(mod.describe({ ok: false, error: '' }), 'failed: ');
        `,
      },
    ],
    hints: [
      'Which field do both members have? That is the one you can test first.',
      '`if (!r.ok)` narrows `r` to the failure member inside the `if` and to the success member after it.',
    ],
    explanation:
      'A property is readable on a union only if every member has it; `ok` is the one shared field, and its literal types `true`/`false` let the compiler pick the member. Testing `r.error` was also a run-time bug: a failure with an empty message is falsy and would have been reported as `got undefined`. `\'error\' in r` would narrow too, but the discriminant states the intent and survives a later member that also has an `error` field.',
  }), { forbid: FORBID }),
  withRules(typeEx({
    slug: 'fix-optional-options',
    title: 'Fix: \'opts.retries\' is possibly \'undefined\'',
    language: 'ts',
    format: 'debugging',
    difficulty: 2,
    skills: ['code-reading', 'debugging', 'reliability'],
    prompt: code`
      \`backoffDelays\` does not compile:

      ${errorBlock([
        "5:23 TS18048 'opts.retries' is possibly 'undefined'.",
        "5:54 TS18048 'opts.baseMs' is possibly 'undefined'.",
      ])}

      Both options are optional, and the code never says what happens when they are left out. Default
      \`retries\` to 3 and \`baseMs\` to 100 (an explicit \`0\` is a real value and must be kept). The result is
      \`baseMs * 2 ** i\` for each retry \`i\`.

      ${RULES}
    `,
    starter: code`
      export type RetryOptions = { label: string; retries?: number; baseMs?: number };

      export function backoffDelays(opts: RetryOptions): number[] {
        const delays: number[] = [];
        for (let i = 0; i < opts.retries; i++) delays.push(opts.baseMs * 2 ** i);
        return delays;
      }
    `,
    solution: code`
      export type RetryOptions = { label: string; retries?: number; baseMs?: number };

      export function backoffDelays(opts: RetryOptions): number[] {
        const retries = opts.retries ?? 3;
        const baseMs = opts.baseMs ?? 100;
        const delays: number[] = [];
        for (let i = 0; i < retries; i++) delays.push(baseMs * 2 ** i);
        return delays;
      }
    `,
    typeTests: code`
      // test: RetryOptions is unchanged
      const t: Expect<Equal<mod.RetryOptions, { label: string; retries?: number; baseMs?: number }>> = true;

      // test: backoffDelays returns number[]
      const r: Expect<Equal<ReturnType<typeof mod.backoffDelays>, number[]>> = true;
    `,
    tests: [
      {
        name: 'defaults are 3 retries from 100 ms',
        code: `
          assert.equal(typeof mod.backoffDelays, 'function', 'export backoffDelays');
          assert.deepStrictEqual(mod.backoffDelays({ label: 'sync' }), [100, 200, 400]);
        `,
      },
      {
        name: 'given options are used',
        code: `
          assert.deepStrictEqual(mod.backoffDelays({ label: 'sync', retries: 2, baseMs: 50 }), [50, 100]);
        `,
      },
      {
        name: 'zero is a value, not a missing option',
        code: `
          assert.deepStrictEqual(mod.backoffDelays({ label: 'sync', retries: 0 }), []);
          assert.deepStrictEqual(mod.backoffDelays({ label: 'sync', retries: 2, baseMs: 0 }), [0, 0]);
        `,
      },
    ],
    hints: [
      'Resolve each option into a local `number` before the loop.',
      'Use `??`, not `||`: `opts.retries || 3` turns an explicit 0 into 3.',
    ],
    explanation:
      'At run time `i < undefined` is false and `undefined * 2` is `NaN`, so the starter would return no delays when `retries` is missing and `[NaN, ...]` when only `baseMs` is. The compiler error is that bug found early. Reading each option once with `??` gives a `number`, keeps a deliberate 0, and puts the defaults in one visible place.',
  }), { forbid: FORBID }),
  withRules(typeEx({
    slug: 'fix-unconstrained-generic',
    title: 'Fix: Property \'id\' does not exist on type \'T\'',
    language: 'ts',
    format: 'debugging',
    difficulty: 2,
    skills: ['code-reading', 'debugging', 'generics'],
    prompt: code`
      \`indexById\` does not compile:

      ${errorBlock(["3:44 TS2339 Property 'id' does not exist on type 'T'."])}

      Inside a generic function, \`T\` could be anything, so the compiler allows only what every type has.
      Fix the signature so it accepts any items that have a string \`id\`, still returns
      \`Map<string, T>\` with the caller's full item type, and rejects items without an \`id\`.

      ${RULES}
    `,
    starter: code`
      export function indexById<T>(items: readonly T[]): Map<string, T> {
        const index = new Map<string, T>();
        for (const item of items) index.set(item.id, item);
        return index;
      }
    `,
    solution: code`
      export function indexById<T extends { id: string }>(items: readonly T[]): Map<string, T> {
        const index = new Map<string, T>();
        for (const item of items) index.set(item.id, item);
        return index;
      }
    `,
    typeTests: code`
      // test: the result keeps the caller's item type
      const m = mod.indexById([{ id: 'a', title: 'Write docs', done: false }]);
      const keep: Expect<Equal<typeof m, Map<string, { id: string; title: string; done: boolean }>>> = true;

      // test: items without a string id do not compile
      // @ts-expect-error
      mod.indexById([{ name: 'x' }]);
      // @ts-expect-error
      mod.indexById([{ id: 7 }]);
    `,
    tests: [
      {
        name: 'indexes items by id',
        code: `
          assert.equal(typeof mod.indexById, 'function', 'export indexById');
          const a = { id: 'a', n: 1 };
          const b = { id: 'b', n: 2 };
          const m = mod.indexById([a, b]);
          assert.equal(m.size, 2);
          assert.strictEqual(m.get('b'), b);
        `,
      },
    ],
    hints: [
      'A constraint goes on the type parameter: `<T extends ...>`.',
      '`<T extends { id: string }>` lets the body read `item.id` and still returns the caller\'s own `T`.',
    ],
    explanation:
      'An unconstrained `T` promises nothing, so `item.id` is not allowed. `T extends { id: string }` states the one thing the function needs, and the caller keeps their full type: the map holds `{ id, title, done }`, not just `{ id }`. Replacing `T` with `{ id: string }` would also compile, but every caller would get back a map of bare `{ id }` objects and lose their fields.',
  }), { forbid: FORBID }),
  withRules(typeEx({
    slug: 'fix-async-return-type',
    title: 'Fix: async function with a non-Promise return type',
    language: 'ts',
    format: 'debugging',
    difficulty: 1,
    skills: ['code-reading', 'debugging', 'async-control-flow'],
    prompt: code`
      \`loadName\` does not compile:

      ${errorBlock(["3:87 TS1064 The return type of an async function or method must be the global Promise<T> type. Did you mean to write 'Promise<string>'?"])}

      Fix the declared return type. Callers must get a \`Promise\` that resolves to the user's name.

      ${RULES}
    `,
    starter: code`
      export type User = { id: number; name: string };

      export async function loadName(fetchUser: (id: number) => Promise<User>, id: number): string {
        const user = await fetchUser(id);
        return user.name;
      }
    `,
    solution: code`
      export type User = { id: number; name: string };

      export async function loadName(fetchUser: (id: number) => Promise<User>, id: number): Promise<string> {
        const user = await fetchUser(id);
        return user.name;
      }
    `,
    typeTests: code`
      // test: loadName returns Promise<string>
      const r: Expect<Equal<ReturnType<typeof mod.loadName>, Promise<string>>> = true;

      // test: the result must be awaited before use as a string
      declare const fetchUser: (id: number) => Promise<mod.User>;
      // @ts-expect-error
      const upper: string = mod.loadName(fetchUser, 1).toUpperCase();
    `,
    tests: [
      {
        name: 'resolves to the name',
        code: `
          assert.equal(typeof mod.loadName, 'function', 'export loadName');
          const name = await mod.loadName(async (id) => ({ id, name: 'Ada' }), 1);
          assert.equal(name, 'Ada');
        `,
      },
    ],
    hints: ['The message suggests the fix: what does an `async` function always return?'],
    explanation:
      'An `async` function always returns a Promise, whatever its body returns, so its declared type must be `Promise<...>`. The type test shows why that matters to callers: with the right type, using the result as a string without `await` is a compile error instead of a `[object Promise]` on screen.',
  }), { forbid: FORBID }),
  EXPLAIN_BACKS['types-as-docs/compiler-errors'],
]);
