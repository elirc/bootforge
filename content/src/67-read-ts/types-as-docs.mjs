import { lesson, module_, quiz, matchEx, stepsEx, flashcard, retrieve, code } from '../_lib.mjs';
import { huntTest, spotFix, fixEx, tracedOut, checkedQuiz, traceViz, annotateViz, fence, has, t } from '../_reading.mjs';
import { EXPLAIN_BACKS } from './explain-backs.mjs';

const C = 'read-ts';
const M = 'types-as-docs';
const ref = (lessonId, slug) => `${C}/${M}/${lessonId}/${slug}`;

// ---------------------------------------------------------------- lesson 1: signatures
const CART = code`
  type Money = { cents: number; currency: 'USD' | 'EUR' };
  type LineItem = { sku: string; qty: number; unit: Money };
  type Discount =
    | { kind: 'percent'; percent: number }
    | { kind: 'fixed'; off: Money }
    | { kind: 'bogo'; sku: string };

  interface Cart {
    readonly id: string;
    items: LineItem[];
    discount?: Discount;
  }

  function subtotal(cart: Cart): Money {
    const cents = cart.items.reduce((sum, i) => sum + i.qty * i.unit.cents, 0);
    return { cents, currency: cart.items[0]?.unit.currency ?? 'USD' };
  }

  function discountCents(cart: Cart, base: number): number {
    const d = cart.discount;
    if (!d) return 0;
    switch (d.kind) {
      case 'percent':
        return Math.round((base * d.percent) / 100);
      case 'fixed':
        return Math.min(d.off.cents, base);
      case 'bogo': {
        const line = cart.items.find((i) => i.sku === d.sku);
        return line ? Math.floor(line.qty / 2) * line.unit.cents : 0;
      }
    }
  }

  function total(cart: Cart): Money {
    const sub = subtotal(cart);
    return { ...sub, cents: sub.cents - discountCents(cart, sub.cents) };
  }

  const cart: Cart = {
    id: 'c1',
    items: [
      { sku: 'tea', qty: 3, unit: { cents: 400, currency: 'USD' } },
      { sku: 'mug', qty: 1, unit: { cents: 900, currency: 'USD' } },
    ],
    discount: { kind: 'bogo', sku: 'tea' },
  };
  console.log(total(cart));
`;

const signaturesMd = `
## Read the types first, then the code

> **Recap** from [Generic functions](/lesson/ts-apps/generics/generic-functions): a type parameter links an input type to an output type, and a constraint limits what callers may pass. This lesson reads signatures like that as a map of what the code may do before reading its body.

In a TypeScript codebase, the type declarations at the top of a file are a **summary written by the author**. Reading them first tells you what the code below is allowed to do, before you read a single statement:

- A **union of object types with a shared literal field** (\`kind: 'percent' | 'fixed' | 'bogo'\`) is a *discriminated union*. Somewhere there will be a \`switch\` on that field, and each \`case\` sees only that variant's fields.
- \`?\` on a property (\`discount?: Discount\`) means **absent is normal**. Look for the check that handles it.
- \`readonly\` means "this code promises not to reassign it" (and only at compile time).
- A generic parameter (\`<T, K extends keyof T>\`) tells you what flows from the input to the output: if \`T\` appears in both, the function preserves the type of what you pass in.

### Worked example: a cart with three kinds of discount

${annotateViz({
  title: 'cart.ts: types as the table of contents',
  lang: 'ts',
  code: CART,
  regions: [
    { lines: [1, 2], kind: 'note', label: 'Value types', note: 'Money is in **cents**, with a fixed set of currencies. No floats for money.' },
    { lines: [3, 6], kind: 'flow', label: 'Discriminated union', note: 'Three discount shapes, told apart by `kind`. Expect a `switch (d.kind)` below.' },
    { lines: [8, 12], kind: 'state', label: 'Cart', note: '`discount?` is optional, so code must handle "no discount".' },
    { lines: [19, 21], kind: 'io', label: 'Absent case first', note: 'The optional field is handled before the switch.' },
    { lines: [22, 31], kind: 'flow', label: 'Exhaustive switch', note: 'Inside each `case`, TypeScript narrows `d` to that variant: `d.percent` only exists in the percent case.' },
  ],
})}

${await traceViz({
  title: 'total(cart) with a buy-one-get-one discount',
  lang: 'ts',
  code: CART,
  probes: { 15: ['cart.items.length'], 20: ['base'], 28: ['d'], 29: ['line'], 36: ['sub'] },
  notes: {
    15: '3 × 400 + 1 × 900 = 2100 cents.',
    20: '`discountCents` receives the subtotal as `base`.',
    28: '`d.kind` is `bogo`, so `d` is narrowed to `{ kind: "bogo"; sku: string }`.',
    29: 'Three teas: `floor(3 / 2) = 1` free tea, worth 400 cents.',
    36: '`sub` is the subtotal; the result spreads it and replaces `cents`.',
  },
})}

### Common mistakes

- Reading the \`switch\` before the union. The union tells you how many cases there *should* be.
- Treating \`?\` as rare. An optional field is absent in plenty of real data.
- Believing the types at runtime. They are erased: TypeScript checks what you wrote, not what arrives over the network. The next lesson is about exactly that.
`;

const CART_FIXED = code`
      type Item = { id: string; qty: number };
      type State = { items: Item[] };
      type Action =
        | { type: 'add'; id: string }
        | { type: 'remove'; id: string }
        | { type: 'setQty'; id: string; qty: number }
        | { type: 'clear' };

      export function cart(state: State, action: Action): State {
        switch (action.type) {
          case 'add': {
            const found = state.items.find((i) => i.id === action.id);
            return found
              ? { items: state.items.map((i) => (i.id === action.id ? { ...i, qty: i.qty + 1 } : i)) }
              : { items: [...state.items, { id: action.id, qty: 1 }] };
          }
          case 'remove':
            return { items: state.items.filter((i) => i.id !== action.id) };
          case 'setQty':
            return action.qty <= 0
              ? { items: state.items.filter((i) => i.id !== action.id) }
              : { items: state.items.map((i) => (i.id === action.id ? { ...i, qty: action.qty } : i)) };
          case 'clear':
            return { items: [] };
          default: {
            const unhandled: never = action;
            throw new Error('unhandled action ' + JSON.stringify(unhandled));
          }
        }
      }
`;

const signatures = lesson('signatures', 'Reading Signatures, Unions & Generics', signaturesMd, [
  await tracedOut({
    slug: 'trace-discount-kinds', title: 'Three carts, three discounts', difficulty: 2, language: 'ts', skills: ['code-reading', 'discriminated-unions'],
    prompt: 'Using the same cart types, predict the four totals (in cents) that this prints.',
    code: code`
      type Discount =
        | { kind: 'percent'; percent: number }
        | { kind: 'fixed'; off: number }
        | { kind: 'bogo'; sku: string };
      type Item = { sku: string; qty: number; cents: number };

      function discountCents(items: Item[], base: number, d?: Discount): number {
        if (!d) return 0;
        switch (d.kind) {
          case 'percent':
            return Math.round((base * d.percent) / 100);
          case 'fixed':
            return Math.min(d.off, base);
          case 'bogo': {
            const line = items.find((i) => i.sku === d.sku);
            return line ? Math.floor(line.qty / 2) * line.cents : 0;
          }
        }
      }

      const items: Item[] = [{ sku: 'tea', qty: 5, cents: 300 }, { sku: 'mug', qty: 1, cents: 1000 }];
      const base = items.reduce((s, i) => s + i.qty * i.cents, 0);
      const discounts: (Discount | undefined)[] = [
        { kind: 'percent', percent: 15 },
        { kind: 'fixed', off: 5000 },
        { kind: 'bogo', sku: 'tea' },
        undefined,
      ];
      console.log(discounts.map((d) => base - discountCents(items, base, d)).join(' '));
    `,
    trace: { title: 'discountCents for each kind', probes: { 9: ['d.kind', 'base'] } },
    hints: ['The base is 5 × 300 + 1000 = 2500.', 'A fixed discount can never exceed the base (`Math.min`). BOGO on 5 teas gives `floor(5 / 2)` free.'],
    explanation: 'Base = 2500. 15% off is 375, giving 2125. The fixed 5000 is capped at the base, giving 0. BOGO on 5 teas gives 2 free teas (600), giving 1900. No discount gives 2500. Reading the union first told you there are exactly three cases plus "absent".',
  }),
  await spotFix({
    slug: 'spot-in-narrowing', title: 'Every response looks like an error', lang: 'ts', skills: ['code-reading', 'debugging', 'type-narrowing'],
    prompt: 'The API wrapper always reports failure, even for successful responses: `describe(ok)` returns `failed: null`. Click the line that causes it.',
    code: code`
      type Success = { data: { id: string; name: string }; error: null };
      type Failure = { data: null; error: { code: number; message: string } };
      type ApiResult = Success | Failure;

      function describe(res: ApiResult): string {
        if ('error' in res) {
          return \`failed: \${res.error?.message ?? null}\`;
        }
        return \`loaded \${res.data.name}\`;
      }

      const ok: ApiResult = { data: { id: '7', name: 'Ada' }, error: null };
      const bad: ApiResult = { data: null, error: { code: 404, message: 'not found' } };
    `,
    fixed: code`
      type Success = { data: { id: string; name: string }; error: null };
      type Failure = { data: null; error: { code: number; message: string } };
      type ApiResult = Success | Failure;

      function describe(res: ApiResult): string {
        if (res.error !== null) {
          return \`failed: \${res.error?.message ?? null}\`;
        }
        return \`loaded \${res.data.name}\`;
      }

      const ok: ApiResult = { data: { id: '7', name: 'Ada' }, error: null };
      const bad: ApiResult = { data: null, error: { code: 404, message: 'not found' } };
    `,
    check: { driver: `console.log(describe(ok));\nconsole.log(describe(bad));`, buggy: 'failed: null\nfailed: not found', fixed: 'loaded Ada\nfailed: not found' },
    hints: ['Read both types. Which of them has an `error` property?', '`"key" in obj` checks whether the property **exists**, not whether its value is truthy or non-null.'],
    explanation: 'Both variants declare an `error` property; success just sets it to `null`. So `\'error\' in res` is always `true`, and every response takes the failure branch. The discriminant here is the *value* of `error`, so test `res.error !== null`, which also narrows `res` to `Failure` for the compiler. Use `in` only when the property is absent from the other variants.',
  }),
  fixEx({
    slug: 'fix-missing-action-case', title: 'Fix: "Clear cart" does nothing', difficulty: 2,  tier: 'core', language: 'ts', skills: ['code-reading', 'debugging', 'discriminated-unions', 'reducers'],
    prompt: 'A teammate added a `clear` action to the cart reducer\'s union, but the button does nothing, and the compiler never complained. Read the reducer, find out why the new action falls through, and fix it so that:\n\n- `add` appends an item (or increments qty if the id exists);\n- `remove` removes by id;\n- `setQty` sets the quantity, and a qty ≤ 0 removes the item;\n- `clear` empties the cart;\n- the reducer never mutates the incoming state.\n\nAlso make it impossible for a future action to be silently ignored. (TypeScript isn\'t type-checked here, so the tests check behavior. Use a `never` check in the default branch anyway.)',
    buggy: code`
      type Item = { id: string; qty: number };
      type State = { items: Item[] };
      type Action =
        | { type: 'add'; id: string }
        | { type: 'remove'; id: string }
        | { type: 'setQty'; id: string; qty: number }
        | { type: 'clear' };

      export function cart(state: State, action: Action): State {
        switch (action.type) {
          case 'add': {
            const found = state.items.find((i) => i.id === action.id);
            return found
              ? { items: state.items.map((i) => (i.id === action.id ? { ...i, qty: i.qty + 1 } : i)) }
              : { items: [...state.items, { id: action.id, qty: 1 }] };
          }
          case 'remove':
            return { items: state.items.filter((i) => i.id !== action.id) };
          case 'setQty':
            return { items: state.items.map((i) => (i.id === action.id ? { ...i, qty: action.qty } : i)) };
          default:
            return state;
        }
      }
    `,
    fixed: CART_FIXED,
    tests: [
      t('clear empties the cart', has('cart') + `assert.deepStrictEqual(mod.cart({ items: [{ id: 'a', qty: 2 }] }, { type: 'clear' }), { items: [] });`),
      t('add appends or increments', `let s = mod.cart({ items: [] }, { type: 'add', id: 'a' }); s = mod.cart(s, { type: 'add', id: 'a' }); s = mod.cart(s, { type: 'add', id: 'b' }); assert.deepStrictEqual(s, { items: [{ id: 'a', qty: 2 }, { id: 'b', qty: 1 }] });`),
      t('setQty to 0 or less removes the item', `const s = { items: [{ id: 'a', qty: 2 }, { id: 'b', qty: 1 }] }; assert.deepStrictEqual(mod.cart(s, { type: 'setQty', id: 'a', qty: 0 }), { items: [{ id: 'b', qty: 1 }] }); assert.deepStrictEqual(mod.cart(s, { type: 'setQty', id: 'b', qty: 5 }), { items: [{ id: 'a', qty: 2 }, { id: 'b', qty: 5 }] });`),
      t('remove and no mutation', `const s = Object.freeze({ items: Object.freeze([Object.freeze({ id: 'a', qty: 1 })]) }); assert.deepStrictEqual(mod.cart(s, { type: 'remove', id: 'a' }), { items: [] }); assert.deepStrictEqual(s, { items: [{ id: 'a', qty: 1 }] });`),
      t('unknown actions are not silently ignored', `assert.throws(() => mod.cart({ items: [] }, { type: 'checkout' }));`),
      t('add and setQty leave the input untouched; setQty 1 keeps the item', `const s = Object.freeze({ items: Object.freeze([Object.freeze({ id: 'a', qty: 2 })]) }); assert.deepStrictEqual(mod.cart(s, { type: 'add', id: 'a' }), { items: [{ id: 'a', qty: 3 }] }); assert.deepStrictEqual(mod.cart(s, { type: 'add', id: 'b' }), { items: [{ id: 'a', qty: 2 }, { id: 'b', qty: 1 }] }); assert.deepStrictEqual(mod.cart(s, { type: 'setQty', id: 'a', qty: 1 }), { items: [{ id: 'a', qty: 1 }] }); assert.deepStrictEqual(s, { items: [{ id: 'a', qty: 2 }] });`),
    ],
    hints: ['The `default` branch returns `state` unchanged. Which action ends up there?', 'With `const x: never = action` in `default`, the compiler reports any union member that has no `case`.', 'Also read the prompt\'s `setQty` rule carefully: the current code never removes an item.'],
    explanation: 'A `default: return state` makes the switch "complete" in the compiler\'s eyes, so a newly added union member silently falls into it. Assigning `action` to a `never` variable in `default` turns that into a compile error (and here, a runtime throw) the moment someone forgets a case. The `setQty` rule was a second gap: reading the requirements against each `case` is how you find it.',
  }),
  await huntTest(null, {
    base: CART_FIXED.replace('export function cart', 'function cart'), lang: 'ts',
    slug: 'test-cart-reducer', title: 'Write the tests: a reducer over a union', difficulty: 2, tier: 'core', subject: 'cart.js', exports: ['cart'],
    retrieves: 'testing-quality/test-writing/suites-judged-by-bugs-caught',
    bugs: [
      { name: 'lets clear fall through', replace: ["    case 'clear':\n      return { items: [] };\n", ''] },
      { name: 'adds by pushing onto the old array', replace: ['{ items: [...state.items, { id: action.id, qty: 1 }] }', '(state.items.push({ id: action.id, qty: 1 }), state)'] },
      { name: 'keeps an item set to quantity 0', replace: ['action.qty <= 0', 'action.qty < 0'], hidden: true },
    ],
    prompt: 'This is the fixed `cart(state, action)` reducer. Write tests for its promises: every action in the union has an effect (`clear` empties the cart), the state passed in is never changed (React compares by reference), and `setQty` with a quantity of 0 or less removes the item.',
    solution: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { cart } from './cart.js';

      test('clear empties the cart', () => {
        assert.deepEqual(cart({ items: [{ id: 'a', qty: 2 }] }, { type: 'clear' }), { items: [] });
      });

      test('add returns new state and leaves the old one untouched', () => {
        const before = { items: [{ id: 'a', qty: 1 }] };
        const after = cart(before, { type: 'add', id: 'b' });
        assert.deepEqual(after, { items: [{ id: 'a', qty: 1 }, { id: 'b', qty: 1 }] });
        assert.deepEqual(before, { items: [{ id: 'a', qty: 1 }] });
      });

      test('setQty 0 removes the item, 1 keeps it', () => {
        const s = { items: [{ id: 'a', qty: 2 }] };
        assert.deepEqual(cart(s, { type: 'setQty', id: 'a', qty: 0 }), { items: [] });
        assert.deepEqual(cart(s, { type: 'setQty', id: 'a', qty: 1 }), { items: [{ id: 'a', qty: 1 }] });
      });
    `,
    hints: ['One test per union member is the minimum. Which member is newest?', 'Keep the state you passed in and compare it afterwards.', 'Try the quantities on both sides of "0 or less".'],
    explanation: 'A reducer over a union has one obvious test plan (one case per action) and one easy-to-miss promise (never change the input). The before/after comparison catches the push bug that a result-only test misses, and testing 0 next to 1 pins the removal rule at its boundary.',
  }),
  matchEx({
    slug: 'match-utility-types', title: 'Utility types in signatures', skills: ['code-reading', 'generics'],
    prompt: 'When you see these types in a function signature, what do they tell you about the function?',
    pairs: [
      ['`update(id: string, patch: Partial<User>)`', 'Any subset of fields may be sent'],
      ['`toCard(u: Pick<User, \'id\' | \'name\'>)`', 'Only id and name are read'],
      ['`create(input: Omit<User, \'id\' | \'createdAt\'>)`', 'Server assigns id and createdAt'],
      ['`counts: Record<Status, number>`', 'One number for every status'],
      ['`getConfig(): Readonly<Config>`', 'Callers should not modify it'],
      ['`type Row = ReturnType<typeof parseRow>`', 'Whatever parseRow returns'],
    ],
    explanation: 'Utility types make a signature tell a story: `Omit<User, "id">` on a create function says "the server owns the id". Reading them is often faster than reading the function body.',
  }),
  retrieve('ts-apps/generics/generics-link-types', stepsEx({
    slug: 'walk-generic-groupby', title: 'Read a generic helper\'s signature', skills: ['code-reading', 'generics'],
    prompt: 'Read this signature before the body.\n\n' + fence(code`
      function groupBy<T, K extends PropertyKey>(items: readonly T[], keyOf: (item: T) => K): Record<K, T[]> {
        const out = {} as Record<K, T[]>;
        for (const item of items) {
          const k = keyOf(item);
          (out[k] ??= []).push(item);
        }
        return out;
      }

      const byStatus = groupBy(tickets, (t) => t.status);
    `, 'ts'),
    steps: [
      { text: '`T` appears in the input (`items: readonly T[]`) and in the output (`T[]` values), so the function **preserves** the element type: you get your own objects back, grouped.',
        question: 'What does `K extends PropertyKey` allow `keyOf` to return?', options: ['Any valid object key: string, number or symbol', 'Only strings, the way JSON object keys work', 'Any value at all, objects included', 'Only the property names of `T` itself, via keyof T'], answer: 0 },
      { text: '`PropertyKey` is `string | number | symbol`, the types that can be object keys. If `tickets` have `status: "open" | "closed"`, then `K` is inferred as `"open" | "closed"`.',
        question: 'Given that, what is the type of `byStatus`?', options: ['`Record<"open" | "closed", Ticket[]>`', '`Partial<Record<"open" | "closed", Ticket[]>>`', '`Ticket[][]`', '`Map<string, Ticket[]>`'], answer: 0 },
      { text: 'The return type says **every** status key maps to an array. But look at the body: a key is only created when an item has it.',
        question: 'If no ticket is closed, what is `byStatus.closed` at runtime?', options: ['`undefined`, though the type says `Ticket[]`', '`[]`, since every status starts as an empty array', 'It throws a TypeError on the missing key', '`null`'], answer: 0 },
      { text: 'The `as Record<K, T[]>` on line 2 is a small lie: the object starts empty, so missing groups are `undefined`. Callers should write `byStatus.closed ?? []`. When you see `as` in a function you are reading, ask what promise it makes that the code doesn\'t keep.' },
    ],
    explanation: 'A signature tells you the contract; an `as` inside the body tells you where the contract may be stretched. Reading both is how you avoid `undefined.length` crashes in code whose types look perfect.',
  })),
  EXPLAIN_BACKS['types-as-docs/signatures'],
]);

// ---------------------------------------------------------------- lesson 2: type lies
const LIES = code`
  type Order = { id: string; total: number; placedAt: Date; coupon?: string };

  const body = '{"id":"o9","total":"42.50","placedAt":"2026-03-01T10:00:00Z"}';
  const order = JSON.parse(body) as Order;

  const withTax = order.total * 1.2;
  const label = order.total + 5;
  const isDate = order.placedAt instanceof Date;
  const code = order.coupon!.toUpperCase?.() ?? 'none';
  console.log(withTax, label, isDate, code);
`;

const liesMd = `
## Types are erased: they describe intent, not data

> **Recap** from [Runtime validation](/lesson/ts-apps/modeling/runtime-validation): data you did not create is unknown until a runtime check proves its shape. This lesson reads code that skipped that step and traces what the runtime really holds.

TypeScript types disappear when the code runs. Everything after the colon, every \`as\`, and every \`!\` is deleted, and what is left is plain JavaScript. So a type is only as true as the code that produced the value. Four places to distrust when you read:

| you see | what it really means |
|---|---|
| \`JSON.parse(x) as Order\` | "trust me". No check happens; the data is whatever arrived. |
| \`value!\` | "this isn't null". It removes the compiler's warning, not the null. |
| \`any\` (often hidden in a library's return type) | the checker stops looking. \`+\` may concatenate strings. |
| \`obj[key]\` with \`Record<string, T>\` | typed \`T\`, but \`undefined\` at runtime for missing keys (unless \`noUncheckedIndexedAccess\` is on) |

### Worked example: a cast hides a wrong shape

${await traceViz({
  title: 'A JSON body that does not match its type',
  lang: 'ts',
  code: LIES,
  probes: { 6: ['order', 'typeof order.total', 'typeof order.placedAt'], 9: ['withTax', 'label', 'isDate'] },
  notes: {
    6: 'The type says `total: number` and `placedAt: Date`. The data has two **strings**.',
    9: '`*` converted the string to a number (51), but `+` concatenated: `"42.505"`. `placedAt` is not a Date. Next, `!` promises `coupon` exists, and it does not.',
  },
})}

The \`!\` on line 9 told the compiler "coupon is defined". At runtime it is \`undefined\`, so \`.toUpperCase\` throws. The optional call \`?.()\` comes too late to help, because the property read before it already failed.

### Common mistakes

- Treating \`as SomeType\` on external data (JSON, \`localStorage\`, query strings, \`req.body\`) as validation. Validate it, or parse it with a schema.
- Using \`!\` to silence "possibly undefined" on \`Map.get\`, \`find\` or \`querySelector\`. Handle the missing case instead.
- Assuming a \`Date\` survived JSON. It always comes back as a string.
- Spreading a request body into a stored object: structural typing lets extra fields through.
`;

const PROFILE = code`
  type User = { id: string; name: string; email: string; role: 'member' | 'admin' };
  type ProfileUpdate = { name?: string; email?: string };

  const users = new Map<string, User>([
    ['u1', { id: 'u1', name: 'Kim', email: 'kim@x.io', role: 'member' }],
  ]);

  function updateProfile(id: string, body: unknown): User {
    const current = users.get(id);
    if (!current) throw new Error('not found');
    const patch = body as ProfileUpdate;
    const next: User = { ...current, ...patch };
    users.set(id, next);
    return next;
  }
`;

const lies = lesson('type-lies', 'When Types Lie: `as`, `!`, `any` & JSON', liesMd, [
  retrieve('ts-basics/unions-narrowing/unknown-not-any', quiz({
    slug: 'quiz-response-unknown', title: 'Typing what the server sent', difficulty: 1, tier: 'core', skills: ['type-narrowing', 'code-reading'],
    prompt: 'A client reads `const body = await res.json()`. Before anything checks it, which type should `body` have?',
    options: ['`unknown`, so every use must narrow it first', '`any`, because JSON can hold any shape at all', '`TicketDto[]`, the type the API documentation promises', '`object`, since a JSON body is always an object'],
    answer: 0,
    hints: ['Which type makes the compiler force a check before you read a field?'],
    explanation: 'Data you did not create is `unknown` until a real check narrows it. `any` switches checking off, and annotating the documented type is a promise nothing verified. This client casts `res.body as T`, which is exactly the trust gap the hunts below exploit.',
  })),
  retrieve('ts-apps/modeling/parse-untrusted-data', await tracedOut({
    slug: 'trace-json-as', title: 'What really arrived', difficulty: 2, language: 'ts', skills: ['code-reading', 'type-narrowing'],
    prompt: 'The types claim that `count` is a number and `tags` is an array. Predict the output.',
    code: code`
      type Stats = { count: number; tags: string[]; meta: Record<string, number> };

      const raw = '{"count":"7","tags":"urgent","meta":{"views":3}}';
      const stats = JSON.parse(raw) as Stats;

      console.log(stats.count + 1);
      console.log(stats.count * 2);
      console.log(stats.tags.length, stats.tags.includes('urgent'));
      console.log(stats.meta.views + stats.meta.likes);
      console.log(Array.isArray(stats.tags) ? 'array' : typeof stats.tags);
    `,
    trace: { title: 'casted JSON at runtime', probes: { 6: ['stats', 'typeof stats.count', 'typeof stats.tags'] } },
    hints: ['`as Stats` performs no conversion. `"7"` is still a string.', '`.length` and `.includes` also exist on strings.', 'A missing key in a `Record<string, number>` is `undefined`, and number + undefined is NaN.'],
    explanation: '`"7" + 1` concatenates to `71`, while `"7" * 2` coerces to `14`. `tags` is the **string** `"urgent"`, so `.length` is 6, and `.includes` checks substrings (`true`). The code "works" on the wrong type, which is the dangerous part. `meta.likes` is missing, so the sum is `NaN`. The last line confirms `tags` is a string.',
  })),
  await spotFix({
    slug: 'spot-mass-assignment', title: 'Users can make themselves admin', lang: 'ts', skills: ['code-reading', 'debugging', 'authorization', 'crud-validation'],
    prompt: 'A security report: sending `{ "name": "Kim", "role": "admin" }` to the profile endpoint makes the user an admin. The type `ProfileUpdate` has no `role` field, so the author believed this was impossible. Click the line that lets `role` through.',
    code: PROFILE,
    fixed: PROFILE.replace('const next: User = { ...current, ...patch };', 'const next: User = { ...current, ...pick(patch) };') + '\n\nfunction pick(p: ProfileUpdate): ProfileUpdate {\n  const out: ProfileUpdate = {};\n  if (typeof p?.name === \'string\') out.name = p.name;\n  if (typeof p?.email === \'string\') out.email = p.email;\n  return out;\n}',
    check: { driver: `console.log(updateProfile('u1', { name: 'Kim L', role: 'admin' }).role);`, buggy: 'admin', fixed: 'member' },
    hints: ['The cast on line 11 does not remove any properties. It only changes what the compiler believes.', 'Find where the (unfiltered) body is copied into the stored user.'],
    explanation: 'Line 12 spreads the whole request body into the stored user. `as ProfileUpdate` removed nothing at runtime, so `role: "admin"` is copied too. This is the "mass assignment" vulnerability. Copy only the fields you allow, and validate their types (the fix adds a `pick` helper below the function). Types describe the fields you *expect*, never the fields that *arrive*.',
  }),
  await spotFix({
    slug: 'spot-non-null-find', title: 'Checkout crashes on a discontinued product', lang: 'ts', skills: ['code-reading', 'debugging', 'error-handling'],
    prompt: 'When a cart contains a product that was removed from the catalog, checkout crashes with `TypeError: Cannot read properties of undefined (reading \'active\')` instead of returning the "unavailable" list. Click the line that causes it.',
    code: code`
      type Product = { sku: string; price: number; active: boolean };
      type Line = { sku: string; qty: number };

      const catalog: Product[] = [
        { sku: 'pen', price: 150, active: true },
        { sku: 'ink', price: 450, active: false },
      ];

      function checkout(lines: Line[]): { total: number; unavailable: string[] } {
        let total = 0;
        const unavailable: string[] = [];
        for (const line of lines) {
          const product = catalog.find((p) => p.sku === line.sku)!;
          if (!product.active) {
            unavailable.push(line.sku);
            continue;
          }
          total += product.price * line.qty;
        }
        return { total, unavailable };
      }
    `,
    fixed: code`
      type Product = { sku: string; price: number; active: boolean };
      type Line = { sku: string; qty: number };

      const catalog: Product[] = [
        { sku: 'pen', price: 150, active: true },
        { sku: 'ink', price: 450, active: false },
      ];

      function checkout(lines: Line[]): { total: number; unavailable: string[] } {
        let total = 0;
        const unavailable: string[] = [];
        for (const line of lines) {
          const product = catalog.find((p) => p.sku === line.sku);
          if (!product?.active) {
            unavailable.push(line.sku);
            continue;
          }
          total += product.price * line.qty;
        }
        return { total, unavailable };
      }
    `,
    check: { driver: `try { console.log(JSON.stringify(checkout([{ sku: 'pen', qty: 2 }, { sku: 'gone', qty: 1 }]))); } catch (e) { console.log(e.message); }`, buggy: "Cannot read properties of undefined (reading 'active')", fixed: '{"total":300,"unavailable":["gone"]}' },
    hints: ['What does `find` return when nothing matches? What did the `!` tell the compiler?', 'Inactive products are handled, but missing products are not.'],
    explanation: '`find` returns `undefined` for an unknown SKU, and the `!` on line 13 told the compiler to pretend otherwise, so line 14 reads `.active` of `undefined`. Notice that the crash surfaces on line 14, but it is *caused* on line 13, where the `!` threw away the compiler\'s warning. Removing the `!` makes the compiler point at the gap, and `!product?.active` treats a missing product like an inactive one.',
  }),
  fixEx({
    slug: 'fix-parse-order', title: 'Fix: parse instead of cast', difficulty: 3, tier: 'core', language: 'ts', skills: ['code-reading', 'type-narrowing', 'crud-validation'],
    prompt: 'The orders webhook uses `JSON.parse(body) as Order`, and bad payloads have corrupted reports (string totals, string dates). Replace the cast with real parsing. `parseOrder(body: string)` must return:\n\n- `{ ok: true, order }`, where `order` is `{ id: string, total: number, placedAt: Date, coupon?: string }`. Accept `total` only as a finite number ≥ 0, and `placedAt` only as a string that parses to a valid date. `coupon` is optional, but must be a string if present. Extra fields are **dropped**.\n- `{ ok: false, error }` with `error` exactly one of `"invalid json"`, `"id"`, `"total"`, `"placedAt"`, `"coupon"`: the **first** problem, checked in that order.',
    buggy: code`
      type Order = { id: string; total: number; placedAt: Date; coupon?: string };
      type Parsed = { ok: true; order: Order } | { ok: false; error: string };

      export function parseOrder(body: string): Parsed {
        const order = JSON.parse(body) as Order;
        return { ok: true, order };
      }
    `,
    fixed: code`
      type Order = { id: string; total: number; placedAt: Date; coupon?: string };
      type Parsed = { ok: true; order: Order } | { ok: false; error: string };

      export function parseOrder(body: string): Parsed {
        let raw: unknown;
        try {
          raw = JSON.parse(body);
        } catch {
          return { ok: false, error: 'invalid json' };
        }
        if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false, error: 'invalid json' };
        const r = raw as Record<string, unknown>;
        if (typeof r.id !== 'string' || r.id === '') return { ok: false, error: 'id' };
        if (typeof r.total !== 'number' || !Number.isFinite(r.total) || r.total < 0) return { ok: false, error: 'total' };
        if (typeof r.placedAt !== 'string' || Number.isNaN(Date.parse(r.placedAt))) return { ok: false, error: 'placedAt' };
        if (r.coupon !== undefined && typeof r.coupon !== 'string') return { ok: false, error: 'coupon' };
        const order: Order = { id: r.id, total: r.total, placedAt: new Date(r.placedAt) };
        if (r.coupon !== undefined) order.coupon = r.coupon;
        return { ok: true, order };
      }
    `,
    tests: [
      t('valid order parses with a real Date', has('parseOrder') + `const r = mod.parseOrder('{"id":"o1","total":12.5,"placedAt":"2026-03-01T10:00:00Z","coupon":"SPRING"}'); assert.equal(r.ok, true); assert.ok(r.order.placedAt instanceof Date); assert.equal(r.order.placedAt.toISOString(), '2026-03-01T10:00:00.000Z'); assert.deepStrictEqual({ ...r.order, placedAt: 0 }, { id: 'o1', total: 12.5, placedAt: 0, coupon: 'SPRING' });`),
      t('string total is rejected', `assert.deepStrictEqual(mod.parseOrder('{"id":"o1","total":"12.5","placedAt":"2026-03-01"}'), { ok: false, error: 'total' });`),
      t('bad JSON and non-objects', `assert.deepStrictEqual(mod.parseOrder('{nope'), { ok: false, error: 'invalid json' }); assert.deepStrictEqual(mod.parseOrder('[1]'), { ok: false, error: 'invalid json' }); assert.deepStrictEqual(mod.parseOrder('null'), { ok: false, error: 'invalid json' });`),
      t('first problem wins, in order', `assert.deepStrictEqual(mod.parseOrder('{"total":-1,"placedAt":"x"}'), { ok: false, error: 'id' }); assert.deepStrictEqual(mod.parseOrder('{"id":"a","total":-1,"placedAt":"x"}'), { ok: false, error: 'total' }); assert.deepStrictEqual(mod.parseOrder('{"id":"a","total":1,"placedAt":"not a date"}'), { ok: false, error: 'placedAt' }); assert.deepStrictEqual(mod.parseOrder('{"id":"a","total":1,"placedAt":"2026-01-01","coupon":5}'), { ok: false, error: 'coupon' });`),
      t('a bad date is reported before a bad coupon', `assert.deepStrictEqual(mod.parseOrder('{"id":"a","total":1,"placedAt":"x","coupon":5}'), { ok: false, error: 'placedAt' });`),
      t('extra fields are dropped and coupon stays optional', `const r = mod.parseOrder('{"id":"a","total":0,"placedAt":"2026-01-01","role":"admin"}'); assert.equal(r.ok, true); assert.deepStrictEqual(Object.keys(r.order).sort(), ['id', 'placedAt', 'total']);`),
    ],
    hints: ['Parse into `unknown`, then narrow one field at a time with `typeof` checks.', 'Build a **new** object containing only the allowed fields. Never return the parsed object itself.', 'Convert `placedAt` with `new Date(...)` only after checking `Date.parse` is not `NaN`.'],
    explanation: 'Parsing means: start from `unknown`, prove each field\'s type with runtime checks (which also narrows for the compiler), convert what needs converting (string → Date), and build a fresh object with only the allowed fields. After that, the `Order` type is *true*. Libraries such as zod or valibot generate exactly this code from a schema.',
  }),
  await checkedQuiz({
    slug: 'quiz-record-missing-key', title: 'A Record with a missing key', difficulty: 2, language: 'ts', skills: ['code-reading', 'type-narrowing'],
    reviewOf: ref('type-lies', 'fix-parse-order'),
    prompt: 'This compiles with no errors under default `tsc` settings. What does it print?\n\n' + fence(code`
      const prices: Record<string, number> = { pen: 150, ink: 450 };
      const cart = ['pen', 'pad', 'ink'];
      const total = cart.reduce((sum, sku) => sum + prices[sku], 0);
      const known = cart.filter((sku) => prices[sku] > 0).length;
      console.log(total, known);
    `, 'ts'),
    run: { title: 'Record lookups', lang: 'ts', code: code`
      const prices: Record<string, number> = { pen: 150, ink: 450 };
      const cart = ['pen', 'pad', 'ink'];
      const total = cart.reduce((sum, sku) => sum + prices[sku], 0);
      const known = cart.filter((sku) => prices[sku] > 0).length;
      console.log(total, known);
    `, probes: { 4: ['total'] } },
    options: ['NaN 2', '600 2', '600 3', 'NaN 3'],
    answer: 'NaN 2',
    hints: ['What is `prices["pad"]` at runtime? What is a number plus that value?'],
    explanation: '`Record<string, number>` claims every string key has a number, but `prices.pad` is `undefined`. `150 + undefined` is `NaN`, and NaN stays NaN for the rest of the sum. `undefined > 0` is `false`, so `known` is 2. Turning on `noUncheckedIndexedAccess` makes the compiler type `prices[sku]` as `number | undefined` and flag this.',
  }),
  matchEx({
    slug: 'match-type-lies', title: 'Type lie → runtime symptom', skills: ['code-reading', 'type-narrowing'],
    prompt: 'Match each line of code to the runtime symptom it typically causes.',
    pairs: [
      ['`const o = JSON.parse(s) as Order; o.total + tax`', 'Prices like "42.505" from string concatenation'],
      ['`const user = cache.get(id)!; user.name`', 'Cannot read properties of undefined'],
      ['`order.placedAt.getFullYear()` after `as Order`', 'getFullYear is not a function'],
      ['`const next = { ...current, ...(body as Patch) }`', 'Unexpected fields saved to the database'],
      ['`counts[status] + 1` with `Record<string, number>`', 'NaN in a total'],
    ],
    explanation: 'Each lie is invisible to the compiler and obvious at runtime. Recognizing them by their symptom lets you go straight to the cast, the `!` or the index access that caused it.',
  }),
  flashcard({
    slug: 'card-types-erased', skills: ['code-reading', 'type-narrowing'],
    front: 'What happens to `as`, `!` and type annotations when TypeScript code runs?',
    back: 'They are erased. None of them checks or converts anything at runtime. Only real code (`typeof`, `instanceof`, `in`, `Array.isArray`, schema validators) can prove a value\'s shape.',
    explanation: 'This one fact explains most TypeScript bugs that "can\'t happen".',
  }),
  EXPLAIN_BACKS['types-as-docs/type-lies'],
]);

export default module_(M, 'Types as Documentation (and Where They Lie)', [signatures, lies]);
