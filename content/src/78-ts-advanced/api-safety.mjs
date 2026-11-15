import { lesson, module_, codeEx, fnEx, quiz, outputEx, fillEx, spotEx, matchEx, stepsEx, parsonsEx, code } from '../_lib.mjs';
import { typedFlashcard } from '../_formats.mjs';
import { ref, t, has, types } from './_local.mjs';

const M = 'api-safety';
const L = (...lines) => lines.join('\n');

// ---------------------------------------------------------------- Lesson 1: branded types
const branded = lesson('branded-types', 'Branded Types: Ids and Money That Cannot Mix', `
## Two strings that must not be swapped

TypeScript is **structural**: two types with the same shape are interchangeable. A \`userId: string\` and an \`orderId: string\` are both just \`string\`, so this compiles and corrupts data:

~~~ts
function refund(userId: string, orderId: string) { /* ... */ }
refund(order.id, user.id);   // swapped, and the compiler is happy
~~~

A **brand** adds a phantom property that no real value has, so only values that went through a constructor function carry it:

~~~ts
declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };

type UserId = Brand<string, 'UserId'>;
type OrderId = Brand<string, 'OrderId'>;

function toUserId(raw: string): UserId {
  if (!/^u_[a-z0-9]{6}$/.test(raw)) throw new TypeError('not a user id: ' + raw);
  return raw as UserId;   // the only place the cast is allowed
}
~~~

Line by line: \`unique symbol\` makes a key nobody else can write, the intersection adds it to \`string\`, and the constructor is the single place that casts, right after the runtime check. A \`UserId\` is still usable as a \`string\` (for logging or SQL parameters), but a plain \`string\` or an \`OrderId\` is no longer accepted where a \`UserId\` is required.

### Money

The same trick stops "dollars or cents?" bugs: \`type Cents = Brand<number, 'Cents'>\`, created only by \`toCents(dollars)\`, which rounds with \`Math.round(dollars * 100)\` because \`0.29 * 100\` is \`28.999999999999996\`.

### Common mistakes

- Casting \`as UserId\` all over the code base, which turns the brand back into a comment. Keep the cast in one validating constructor.
- Truncating money with \`Math.floor\` or \`Math.trunc\` after multiplying by 100.
- Expecting a brand to exist at runtime. It is a compile-time marker only; the runtime check in the constructor is what makes it honest.
`, [
  quiz({
    slug: 'quiz-structural',
    prompt: '`type UserId = string; type OrderId = string;` Why does `refund(orderId, userId)` compile even though the parameters are `(userId: UserId, orderId: OrderId)`?',
    options: [
      'Aliases are names: both are `string`, so they mix',
      'The compiler only checks types of object arguments',
      'Function parameters are checked by position, not type',
      'Type aliases are only checked inside the same file',
    ],
    answer: 0,
    hints: ['Is a type alias a new type or a new name?'],
    explanation: 'A type alias names an existing type; it does not create a distinct one. TypeScript compares types by structure, so two aliases of `string` are the same type. A brand makes the structures differ.',
  }),
  fillEx({
    slug: 'fill-unique-symbol',
    prompt: 'Complete the brand so its key cannot be written by any other code.',
    template: 'declare const brand: ___ symbol;\ntype Brand<T, B extends string> = T ___ { readonly [brand]: B };',
    blanks: [['unique'], ['&']],
    hints: ['One keyword makes a symbol type that only this declaration has.', 'Which type operator combines `string` with the extra property?'],
    explanation: '`unique symbol` gives a key type that is distinct from every other symbol, and the intersection `&` adds the phantom property to the base type without changing what the value is at runtime.',
  }),
  codeEx({
    slug: 'to-user-id',
    title: 'A validating id constructor',
    language: 'ts',
    prompt: [
      'Export `type Brand<T, B extends string>`, the branded types `UserId` and `OrderId` (both strings), and `function toUserId(raw: string): UserId`.',
      '',
      '- A user id is `u_` followed by exactly 6 lower-case letters or digits (`u_a1b2c3`).',
      "- `toUserId` returns the same string for a valid id and throws a `TypeError` for anything else.",
      '- A plain `string`, or an `OrderId`, must not be assignable to `UserId`; a `UserId` must still be usable as a `string`.',
    ].join('\n'),
    starter: L(
      'export type Brand<T, B extends string> = T; // fix me',
      "export type UserId = Brand<string, 'UserId'>;",
      "export type OrderId = Brand<string, 'OrderId'>;",
      '',
      'export function toUserId(raw: string): UserId {',
      '  // your code here',
      '  return raw;',
      '}',
    ),
    solution: L(
      'declare const brand: unique symbol;',
      'export type Brand<T, B extends string> = T & { readonly [brand]: B };',
      "export type UserId = Brand<string, 'UserId'>;",
      "export type OrderId = Brand<string, 'OrderId'>;",
      '',
      'export function toUserId(raw: string): UserId {',
      "  if (!/^u_[a-z0-9]{6}$/.test(raw)) throw new TypeError('not a user id: ' + raw);",
      '  return raw as UserId;',
      '}',
    ),
    tests: [
      t('valid ids come back unchanged', has('toUserId') + "assert.equal(mod.toUserId('u_a1b2c3'), 'u_a1b2c3');\nassert.equal(mod.toUserId('u_000000'), 'u_000000');"),
      t('wrong prefix or length throws TypeError', "for (const bad of ['o_a1b2c3', 'u_a1b2c', 'u_a1b2c3d', '']) assert.throws(() => mod.toUserId(bad), TypeError, bad);"),
      t('upper case is rejected', "assert.throws(() => mod.toUserId('u_A1B2C3'), TypeError);"),
      t('nothing may surround the id', "assert.throws(() => mod.toUserId('xu_a1b2c3'), TypeError);\nassert.throws(() => mod.toUserId('u_a1b2c3 '), TypeError);"),
    ],
    typeTests: types(
      "import { toUserId, type UserId, type OrderId } from './solution';",
      "const u = toUserId('u_a1b2c3');",
      'const asText: string = u;',
      '// @ts-expect-error: a plain string is not a UserId',
      "const bad: UserId = 'u_a1b2c3';",
      'declare const order: OrderId;',
      '// @ts-expect-error: an OrderId is not a UserId',
      'const mixed: UserId = order;',
    ),
    hints: ['A brand is an intersection with a property keyed by a `declare const brand: unique symbol`.', 'Anchor the pattern: `/^u_[a-z0-9]{6}$/`, then cast once with `raw as UserId`.'],
    explanation: 'The brand makes `UserId` and `OrderId` structurally different, so swapped arguments no longer compile, while the intersection keeps a `UserId` usable as a string. The anchored regex is the runtime half: without `^` and `$`, `xu_a1b2c3` would pass and the brand would vouch for an invalid id.',
    skills: ['crud-validation', 'type-narrowing'],
  }),
  codeEx({
    slug: 'cents',
    title: 'Money in branded cents',
    language: 'ts',
    prompt: [
      'Export `type Cents` (a branded `number`), `function toCents(dollars: number): Cents` and `function addCents(a: Cents, b: Cents): Cents`.',
      '',
      '- `toCents` rounds to the **nearest** cent (`0.29` dollars is 29 cents) and throws a `RangeError` for `NaN` and infinities.',
      '- `addCents` adds two amounts that are already in cents.',
      '- A plain `number` must not be accepted where `Cents` is required.',
    ].join('\n'),
    starter: L(
      'export type Cents = number; // fix me',
      'export function toCents(dollars: number): Cents {',
      '  return dollars * 100;',
      '}',
      'export function addCents(a: Cents, b: Cents): Cents {',
      '  return a + b;',
      '}',
    ),
    solution: L(
      'declare const brand: unique symbol;',
      "export type Cents = number & { readonly [brand]: 'Cents' };",
      'export function toCents(dollars: number): Cents {',
      "  if (!Number.isFinite(dollars)) throw new RangeError('amount must be a finite number');",
      '  return Math.round(dollars * 100) as Cents;',
      '}',
      'export function addCents(a: Cents, b: Cents): Cents {',
      '  return (a + b) as Cents;',
      '}',
    ),
    tests: [
      t('converts dollars to whole cents', has('toCents') + 'assert.equal(mod.toCents(19.99), 1999);\nassert.equal(mod.toCents(1.1), 110);'),
      t('rounds to the nearest cent, not down', 'assert.equal(mod.toCents(0.29), 29);\nassert.equal(mod.toCents(0.57), 57);\nassert.equal(mod.toCents(1.005), 100);'),
      t('negative amounts work', 'assert.equal(mod.toCents(-2.5), -250);'),
      t('NaN and infinities are rejected', 'assert.throws(() => mod.toCents(NaN), RangeError);\nassert.throws(() => mod.toCents(Infinity), RangeError);'),
      t('addCents adds', 'assert.equal(mod.addCents(mod.toCents(0.1), mod.toCents(0.2)), 30);'),
    ],
    typeTests: types(
      "import { toCents, addCents, type Cents } from './solution';",
      'const total: number = addCents(toCents(1), toCents(2));',
      '// @ts-expect-error: a plain number is not Cents',
      'addCents(5, toCents(1));',
    ),
    hints: ['`0.29 * 100` is `28.999999999999996`. Which `Math` function gives 29?', 'Brand the number the same way as a string id: `number & { readonly [brand]: \'Cents\' }`.'],
    explanation: 'Floating-point multiplication lands just below many whole numbers, so `Math.floor` and `Math.trunc` lose a cent; `Math.round` gives the nearest cent. (`1.005 * 100` is `100.49999999999999`, so it rounds to 100: decide and document a rounding rule before money crosses a boundary.) The brand stops a raw dollar amount from being added to cents.',
    skills: ['money-rounding', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-swapped-ids',
    prompt: 'Refunds go to the wrong customer about once a week. The ids are plain strings. Which line sends the wrong values?',
    code: code`
      function refund(userId: string, orderId: string, cents: number) {
        return payments.refund({ userId, orderId, cents });
      }

      export async function handleRefund(req) {
        const order = await orders.find(req.params.orderId);
        await refund(order.id, order.customerId, order.totalCents);
      }
    `,
    bugLines: [7],
    hints: ['Compare the argument order with the parameter order.'],
    explanation: 'Line 7 passes `order.id` as the user id and `order.customerId` as the order id. With plain strings the compiler cannot tell them apart; with branded `UserId` and `OrderId` this line would not compile.',
  }),
  typedFlashcard({
    slug: 'card-cast-once',
    front: 'In a branded-type design, where should the `as UserId` cast appear?',
    back: 'Only inside the validating constructor (`toUserId`), right after the runtime check.',
    accept: ['constructor', 'in the constructor', 'the constructor', 'validating constructor', 'in the validating constructor', 'toUserId'],
    explanation: 'Every other cast skips the check, and the brand then vouches for values nobody validated.',
  }),
]);

// ---------------------------------------------------------------- Lesson 2: exhaustive unions
const exhaustive = lesson('exhaustive-unions', 'Exhaustive Unions and assertNever', `
## Make the compiler list the cases you forgot

A **discriminated union** has a literal tag on every member. A \`switch\` on the tag narrows each branch:

~~~ts
type Shape =
  | { kind: 'circle'; r: number }
  | { kind: 'rect'; w: number; h: number };

function assertNever(x: never): never {
  throw new Error('Unexpected value: ' + JSON.stringify(x));
}

function area(s: Shape): number {
  switch (s.kind) {
    case 'circle': return Math.PI * s.r ** 2;
    case 'rect': return s.w * s.h;
    default: return assertNever(s);
  }
}
~~~

After the two cases, the compiler has narrowed \`s\` to \`never\` in \`default\`. Now add \`{ kind: 'tri'; b: number; h: number }\` to \`Shape\`: \`s\` in \`default\` is the triangle, which is not assignable to \`never\`, and the build fails **at the switch you forgot to update**. Without \`assertNever\` the function would silently return \`undefined\` for triangles.

At runtime \`assertNever\` also throws, which matters when data comes from outside (an old client, a database row) and does not match the type.

### State machines

Model each state as a union member that carries only the data that state has (\`paidAt\` exists only once paid). A transition function takes \`(state, event)\` and returns the next state, or the same state for an event that is not allowed in it.

### Common mistakes

- \`default: return state;\` in a reducer, which swallows new event types instead of failing the build.
- Optional fields (\`paidAt?: number\`) instead of separate states, so "shipped but never paid" is representable.
- Mutating \`state.items\` instead of returning a new state.
`, [
  quiz({
    slug: 'quiz-never-default',
    prompt: 'A `switch` over a union handles every case and ends with `default: return assertNever(s)`. A new member is added to the union. What happens?',
    options: [
      'The build fails at that switch until a case is added',
      'The switch returns `undefined` for the new member',
      'The new member is handled by the first case',
      'Nothing changes until that member reaches it at runtime',
    ],
    answer: 0,
    hints: ['What type does `s` have in `default` once there is an unhandled member?'],
    explanation: 'In `default`, `s` is narrowed to the members no case handled. With a new member that is no longer `never`, so passing it to `assertNever(x: never)` is a type error at exactly the place that needs updating.',
    skills: ['discriminated-unions'],
  }),
  fnEx({
    slug: 'area',
    title: 'Exhaustive area',
    language: 'ts',
    prompt: [
      "Export `type Shape` with three members: `{ kind: 'circle'; r: number }`, `{ kind: 'rect'; w: number; h: number }` and `{ kind: 'tri'; b: number; h: number }`.",
      '',
      'Export `function assertNever(x: never): never` (it throws an `Error`) and `function area(s: Shape): number`: the area rounded to 2 decimal places (`Math.round(a * 100) / 100`). A shape with an unknown `kind` must throw, not return a number.',
    ].join('\n'),
    fn: 'area',
    starter: L(
      "export type Shape = { kind: 'circle'; r: number };",
      'export function assertNever(x: never): never {',
      "  throw new Error('fix me');",
      '}',
      'export function area(s: Shape): number {',
      '  // your code here',
      '  return 0;',
      '}',
    ),
    solution: L(
      'export type Shape =',
      "  | { kind: 'circle'; r: number }",
      "  | { kind: 'rect'; w: number; h: number }",
      "  | { kind: 'tri'; b: number; h: number };",
      '',
      'export function assertNever(x: never): never {',
      "  throw new Error('Unexpected value: ' + JSON.stringify(x));",
      '}',
      '',
      'export function area(s: Shape): number {',
      '  let a: number;',
      '  switch (s.kind) {',
      "    case 'circle': a = Math.PI * s.r ** 2; break;",
      "    case 'rect': a = s.w * s.h; break;",
      "    case 'tri': a = (s.b * s.h) / 2; break;",
      '    default: return assertNever(s);',
      '  }',
      '  return Math.round(a * 100) / 100;',
      '}',
    ),
    cases: [
      { args: [{ kind: 'circle', r: 1 }], expect: 3.14 },
      { args: [{ kind: 'rect', w: 3, h: 4 }], expect: 12 },
      { args: [{ kind: 'tri', b: 3, h: 5 }], expect: 7.5, label: 'a triangle is half of base times height' },
      { args: [{ kind: 'circle', r: 2.5 }], expect: 19.63, label: 'rounded to 2 places' },
      { args: [{ kind: 'rect', w: 0, h: 9 }], expect: 0, label: 'zero width' },
      { args: [{ kind: 'circle', r: 0.5 }], expect: 0.79, label: 'rounds to the nearest hundredth, not down' },
    ],
    check: (c, i) => (i === 0 ? "assert.throws(() => mod.area({ kind: 'hex', side: 1 }), Error, 'an unknown kind must throw');" : ''),
    typeTests: types(
      "import { area, assertNever, type Shape } from './solution';",
      "const ok: number = area({ kind: 'tri', b: 1, h: 2 });",
      '// @ts-expect-error: not a Shape',
      "area({ kind: 'square', side: 2 });",
      '// @ts-expect-error: assertNever only accepts never',
      "assertNever('circle');",
    ),
    hints: ['Put `default: return assertNever(s);` after the three cases.', 'Triangle area is `(b * h) / 2`; round once at the end.'],
    explanation: 'With every member handled, `s` is `never` in `default`, so the call type-checks; at runtime it throws for a shape that does not match the type (an old client sending `hex`). Returning `0` from `default` is the bug this lesson is about: wrong numbers, no error.',
    skills: ['discriminated-unions'],
    reviewOf: ref(M, 'exhaustive-unions', 'order-machine'),
  }),
  codeEx({
    slug: 'order-machine',
    title: 'An order state machine',
    difficulty: 3,
    language: 'ts',
    prompt: [
      'Export the types and a pure `transition(state, event)`:',
      '',
      "- `OrderState`: `{ status: 'cart'; items: string[] }`, `{ status: 'paid'; items: string[]; paidAt: number }`, or `{ status: 'shipped'; items: string[]; paidAt: number; tracking: string }`.",
      "- `OrderEvent`: `{ type: 'add'; item: string }`, `{ type: 'pay'; at: number }`, or `{ type: 'ship'; tracking: string }`.",
      '',
      'Rules: `add` only in `cart` (appends the item); `pay` only in `cart` with at least one item; `ship` only in `paid`. Any other event returns **the same state object**. Never modify the state you are given.',
    ].join('\n'),
    starter: L(
      "export type OrderState = { status: 'cart'; items: string[] };",
      "export type OrderEvent = { type: 'add'; item: string };",
      'export function transition(state: OrderState, event: OrderEvent): OrderState {',
      '  // your code here',
      '  return state;',
      '}',
    ),
    solution: L(
      'export type OrderState =',
      "  | { status: 'cart'; items: string[] }",
      "  | { status: 'paid'; items: string[]; paidAt: number }",
      "  | { status: 'shipped'; items: string[]; paidAt: number; tracking: string };",
      'export type OrderEvent =',
      "  | { type: 'add'; item: string }",
      "  | { type: 'pay'; at: number }",
      "  | { type: 'ship'; tracking: string };",
      '',
      'export function transition(state: OrderState, event: OrderEvent): OrderState {',
      '  switch (event.type) {',
      "    case 'add':",
      "      return state.status === 'cart' ? { ...state, items: [...state.items, event.item] } : state;",
      "    case 'pay':",
      "      return state.status === 'cart' && state.items.length > 0",
      "        ? { status: 'paid', items: state.items, paidAt: event.at }",
      '        : state;',
      "    case 'ship':",
      "      return state.status === 'paid' ? { ...state, status: 'shipped', tracking: event.tracking } : state;",
      '  }',
      '}',
    ),
    tests: [
      t('add appends in cart without mutating', has('transition') + "const s = Object.freeze({ status: 'cart', items: Object.freeze(['a']) });\nconst next = mod.transition(s, { type: 'add', item: 'b' });\nassert.deepStrictEqual(next, { status: 'cart', items: ['a', 'b'] });\nassert.deepStrictEqual(s.items, ['a']);"),
      t('pay needs items, then records paidAt', "const empty = { status: 'cart', items: [] };\nassert.equal(mod.transition(empty, { type: 'pay', at: 5 }), empty, 'an empty cart cannot be paid: return the same state');\nassert.deepStrictEqual(mod.transition({ status: 'cart', items: ['a'] }, { type: 'pay', at: 5 }), { status: 'paid', items: ['a'], paidAt: 5 });"),
      t('ship only from paid', "const paid = { status: 'paid', items: ['a'], paidAt: 5 };\nassert.deepStrictEqual(mod.transition(paid, { type: 'ship', tracking: 'T1' }), { status: 'shipped', items: ['a'], paidAt: 5, tracking: 'T1' });\nconst cart = { status: 'cart', items: ['a'] };\nassert.equal(mod.transition(cart, { type: 'ship', tracking: 'T1' }), cart);"),
      t('illegal events return the same object', "const paid = Object.freeze({ status: 'paid', items: ['a'], paidAt: 5 });\nassert.equal(mod.transition(paid, { type: 'add', item: 'b' }), paid, 'add after paying');\nassert.equal(mod.transition(paid, { type: 'pay', at: 9 }), paid, 'paying twice');\nconst shipped = { status: 'shipped', items: ['a'], paidAt: 5, tracking: 'T' };\nassert.equal(mod.transition(shipped, { type: 'ship', tracking: 'X' }), shipped);"),
    ],
    typeTests: types(
      "import { transition, type OrderState } from './solution';",
      'declare const s: OrderState;',
      "if (s.status === 'shipped') { const tracking: string = s.tracking; }",
      "if (s.status === 'cart') {",
      '  // @ts-expect-error: a cart has no paidAt',
      '  s.paidAt;',
      '}',
      '// @ts-expect-error: shipped requires a tracking number',
      "const bad: OrderState = { status: 'shipped', items: [], paidAt: 1 };",
    ),
    hints: ['Switch on `event.type`, then check `state.status` inside each case.', 'Build new objects with spread; return `state` itself for every disallowed combination.'],
    explanation: 'Each state carries exactly the fields it has, so "shipped without tracking" cannot be constructed and `s.paidAt` on a cart does not compile. Returning the same object for illegal events lets callers detect "nothing happened" with `===`, and spreading instead of `push` keeps earlier states intact for undo or audit.',
    skills: ['discriminated-unions', 'reducers'],
  }),
  outputEx({
    slug: 'out-switch-weights',
    language: 'ts',
    prompt: 'What does this print?',
    code: code`
      type Level = 'info' | 'warn' | 'error';
      function weight(level: Level): number {
        switch (level) {
          case 'info': return 1;
          case 'warn': return 2;
          case 'error': return 5;
        }
      }
      const levels: Level[] = ['warn', 'info', 'error', 'warn'];
      console.log(levels.map(weight).reduce((a, b) => a + b, 0));
      console.log(levels.filter((l) => weight(l) > 1).length);
    `,
    hints: ['Add the weights: warn 2, info 1, error 5, warn 2.'],
    explanation: 'The weights sum to 2 + 1 + 5 + 2 = 10, and three levels weigh more than 1. TypeScript accepts the function without a `return` after the switch because the switch is exhaustive over `Level`: the compiler proves no path falls through.',
    skills: ['discriminated-unions'],
  }),
  spotEx({
    slug: 'spot-default-swallow',
    prompt: "A `'refund'` event was added to `OrderEvent` last sprint. Refunds are silently ignored, and nothing failed to compile. Which line hides the missing case?",
    code: code`
      export function transition(state: OrderState, event: OrderEvent): OrderState {
        switch (event.type) {
          case 'add': return addItem(state, event.item);
          case 'pay': return pay(state, event.at);
          case 'ship': return ship(state, event.tracking);
          default: return state;
        }
      }
    `,
    bugLines: [6],
    hints: ['What should the type of `event` be in `default`, and what would make the compiler check it?'],
    explanation: '`default: return state;` accepts every unhandled event, so the new member compiles and does nothing. `default: return assertNever(event);` would have failed the build the day `refund` was added.',
    skills: ['discriminated-unions'],
  }),
  parsonsEx({
    slug: 'parsons-assert-never',
    prompt: 'Arrange the lines into a function that handles both members of `Result` and fails the build if a member is added.',
    lines: [
      'function describe(r: Result): string {',
      '  switch (r.kind) {',
      "    case 'ok': return 'value ' + r.value;",
      "    case 'err': return 'error ' + r.error;",
      '    default: return assertNever(r);',
      '  }',
      '}',
    ],
    hints: ['The `default` branch comes after every handled case.'],
    explanation: 'The exhaustive `default` must come last so that, by the time it is reached, every known member has been handled and `r` is `never`.',
  }),
]);

// ---------------------------------------------------------------- Lesson 3: guards, assertions, satisfies
const assertions = lesson('guards-and-satisfies', 'Type Guards, Assertion Functions and satisfies', `
## Three ways to tell the compiler what you checked

**Type predicates** return a boolean and narrow in the calling branch:

~~~ts
function isString(x: unknown): x is string { return typeof x === 'string'; }
if (isString(input)) input.toUpperCase();   // input: string here
~~~

**Assertion functions** throw instead of returning false, and narrow everything after the call:

~~~ts
function assertIsUser(value: unknown): asserts value is User {
  if (typeof value !== 'object' || value === null) throw new TypeError('user must be an object');
  // ... check each field, throw with the field name
}
assertIsUser(body);
body.name;   // body: User from here on
~~~

Both are trusted: the compiler does not check that the body really proves the claim. A predicate that returns \`true\` too eagerly is a lie the type system will repeat everywhere.

### satisfies and as const

\`satisfies\` checks a value against a type **without** changing the type the value gets:

~~~ts
type Plan = 'free' | 'pro' | 'team';
const LIMITS = { free: 100, pro: 1000, team: 5000 } as const satisfies Record<Plan, number>;
type ProLimit = typeof LIMITS.pro;   // 1000, not number
~~~

Walk through it: \`as const\` makes every value a literal and readonly; \`satisfies\` then checks every plan is present with a number (a missing \`team\` or a typo like \`prro\` fails). An annotation \`const LIMITS: Record<Plan, number>\` would also check, but it widens \`LIMITS.pro\` to \`number\`.

### Common mistakes

- Using \`as User\` on parsed JSON. An assertion (\`as\`) checks nothing; an assertion *function* at least runs code.
- A predicate that checks one field and claims the whole type.
- \`typeof x === 'number'\` for an integer field: \`1.5\` and \`NaN\` are numbers too.
`, [
  quiz({
    slug: 'quiz-predicate-vs-asserts',
    prompt: 'What is the difference between `(x: unknown): x is User` and `(x: unknown): asserts x is User`?',
    options: [
      'The first returns a boolean; the second throws when the check fails',
      'The first runs at compile time; the second runs at runtime',
      'The first is checked by the compiler; the second is trusted blindly',
      'The first narrows after the call; the second only narrows inside an `if`',
    ],
    answer: 0,
    hints: ['Look at what each one returns.'],
    explanation: 'A type predicate returns `true`/`false` and narrows inside the `if`; an assertion function returns nothing and throws on failure, so everything after the call is narrowed. Both are trusted: the compiler believes the claim either way.',
    skills: ['type-narrowing'],
  }),
  fillEx({
    slug: 'fill-predicate',
    prompt: 'Complete the predicate and the assertion function signatures.',
    template: "function isString(x: unknown): x ___ string { return typeof x === 'string'; }\nfunction assertString(x: unknown): ___ x is string { if (typeof x !== 'string') throw new TypeError('expected a string'); }",
    blanks: [['is'], ['asserts']],
    hints: ['A predicate reads "x is string"; an assertion function adds one keyword in front.'],
    explanation: '`x is string` makes the boolean result narrow the argument; `asserts x is string` makes returning normally (instead of throwing) narrow it.',
  }),
  codeEx({
    slug: 'assert-user',
    title: 'An assertion function for request bodies',
    language: 'ts',
    prompt: [
      'Export `type User = { name: string; age: number; email: string }` and `function assertIsUser(value: unknown): asserts value is User`.',
      '',
      'It returns nothing for a valid user and throws a `TypeError` whose message contains the name of the **first** bad field, checked in the order `name`, `age`, `email`:',
      '',
      '- `name`: a non-empty string;',
      '- `age`: an integer from 0 to 150;',
      '- `email`: a string containing `@`.',
      '',
      "A value that is not a plain object (null, an array, a string) throws a `TypeError` mentioning `object`.",
    ].join('\n'),
    starter: L(
      'export type User = { name: string; age: number; email: string };',
      'export function assertIsUser(value: unknown): boolean {',
      '  // your code here',
      '  return true;',
      '}',
    ),
    solution: L(
      'export type User = { name: string; age: number; email: string };',
      '',
      'export function assertIsUser(value: unknown): asserts value is User {',
      "  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new TypeError('user must be an object');",
      '  const v = value as Record<string, unknown>;',
      "  if (typeof v.name !== 'string' || v.name === '') throw new TypeError('name must be a non-empty string');",
      "  if (typeof v.age !== 'number' || !Number.isInteger(v.age) || v.age < 0 || v.age > 150) throw new TypeError('age must be an integer from 0 to 150');",
      "  if (typeof v.email !== 'string' || !v.email.includes('@')) throw new TypeError('email must contain @');",
      '}',
    ),
    tests: [
      t('a valid user passes', has('assertIsUser') + "assert.equal(mod.assertIsUser({ name: 'Ada', age: 36, email: 'a@x.io' }), undefined);"),
      t('non-objects are rejected', "for (const bad of [null, [], 'Ada', 5]) assert.throws(() => mod.assertIsUser(bad), (e) => e instanceof TypeError && /object/.test(e.message));"),
      t('the first bad field is named', "assert.throws(() => mod.assertIsUser({ name: '', age: -1, email: 'x' }), /name/);\nassert.throws(() => mod.assertIsUser({ name: 'A', age: 1.5, email: 'a@x' }), /age/);\nassert.throws(() => mod.assertIsUser({ name: 'A', age: 3, email: 'nope' }), /email/);"),
      t('age must be a whole number in range', "for (const age of [NaN, 151, -1, '36']) assert.throws(() => mod.assertIsUser({ name: 'A', age, email: 'a@x' }), /age/, String(age));"),
      t('0 and 150 are valid ages', "for (const age of [0, 150]) assert.equal(mod.assertIsUser({ name: 'A', age, email: 'a@x' }), undefined, 'age ' + age + ' is in range');"),
    ],
    typeTests: types(
      "import { assertIsUser } from './solution';",
      'declare const body: unknown;',
      'assertIsUser(body);',
      'const name: string = body.name;',
      'type T1 = Expect<Equal<ReturnType<typeof assertIsUser>, void>>;',
    ),
    hints: ['The return type is `asserts value is User`; the function returns nothing on success.', '`Number.isInteger` rejects `1.5`, `NaN` and strings in one call.'],
    explanation: 'Because the function is an assertion, the caller\'s `body` is a `User` after the call with no `if`. The checks must really prove that: `typeof age === \'number\'` alone lets `1.5` and `NaN` through. Naming the first bad field is what makes the error useful in a 400 response.',
    skills: ['crud-validation', 'type-narrowing'],
  }),
  fnEx({
    slug: 'plan-limits',
    title: 'Plan limits with as const satisfies',
    language: 'ts',
    prompt: [
      "Export `type Plan = 'free' | 'pro' | 'team'` and `LIMITS`, a constant object with limits free 100, pro 1000 and team 5000, declared with `as const satisfies Record<Plan, number>` so each limit keeps its literal type.",
      '',
      'Export `function limitFor(plan: Plan, used: number): { remaining: number; over: boolean }`: `remaining` is the limit minus `used`, never below 0; `over` is true only when `used` is **more than** the limit.',
    ].join('\n'),
    fn: 'limitFor',
    starter: L(
      "export type Plan = 'free' | 'pro' | 'team';",
      'export const LIMITS: Record<Plan, number> = { free: 100, pro: 1000, team: 5000 };',
      'export function limitFor(plan: Plan, used: number): { remaining: number; over: boolean } {',
      '  // your code here',
      '  return { remaining: 0, over: false };',
      '}',
    ),
    solution: L(
      "export type Plan = 'free' | 'pro' | 'team';",
      'export const LIMITS = { free: 100, pro: 1000, team: 5000 } as const satisfies Record<Plan, number>;',
      'export function limitFor(plan: Plan, used: number): { remaining: number; over: boolean } {',
      '  const limit = LIMITS[plan];',
      '  return { remaining: Math.max(0, limit - used), over: used > limit };',
      '}',
    ),
    cases: [
      { args: ['free', 40], expect: { remaining: 60, over: false } },
      { args: ['pro', 1500], expect: { remaining: 0, over: true } },
      { args: ['free', 100], expect: { remaining: 0, over: false }, label: 'exactly at the limit is not over' },
      { args: ['team', 0], expect: { remaining: 5000, over: false }, label: 'nothing used' },
      { args: ['pro', 999], expect: { remaining: 1, over: false }, label: 'one below the limit' },
    ],
    typeTests: types(
      "import { LIMITS, limitFor, type Plan } from './solution';",
      'type T1 = Expect<Equal<typeof LIMITS.pro, 1000>>;',
      'type T2 = Expect<Equal<keyof typeof LIMITS, Plan>>;',
      '// @ts-expect-error: not a plan',
      "limitFor('gold', 1);",
    ),
    hints: ['Replace the annotation with `as const satisfies Record<Plan, number>` after the object literal.', '`over` uses `>`, not `>=`.'],
    explanation: 'The annotation in the starter checks the shape but widens every limit to `number`; `as const satisfies` checks the same thing and keeps `1000` as a literal, so code (and tests) can depend on the exact value. The runtime rule is the usual boundary question: being at the limit is not over it.',
    skills: ['type-narrowing'],
  }),
  matchEx({
    slug: 'match-assertions',
    prompt: 'Match each construct with what it does.',
    pairs: [
      ['`value as User`', 'tells the compiler to trust you, no check'],
      ['`x is User` return type', 'a boolean check that narrows in an if'],
      ['`asserts x is User`', 'throws on failure, narrows after the call'],
      ['`satisfies Record<Plan, number>`', 'checks a value, keeps its own type'],
      ['`as const`', 'literal, readonly types for a value'],
      ['`value!`', 'removes null and undefined, no check'],
    ],
    hints: ['Two of them check nothing at all.'],
    explanation: '`as` and `!` silence the compiler without running any code; predicates and assertion functions run your check and narrow; `satisfies` checks without widening; `as const` keeps literals.',
  }),
  typedFlashcard({
    slug: 'card-satisfies',
    front: 'Which operator checks that a value matches a type without changing the type the value is inferred as?',
    back: '`satisfies`, as in `const LIMITS = { ... } satisfies Record<Plan, number>`.',
    accept: ['satisfies'],
    explanation: 'An annotation would check too, but it replaces the inferred type with the annotated one, losing literal types and exact keys.',
  }),
  stepsEx({
    slug: 'steps-guard-lie',
    prompt: 'Follow a bug caused by a type predicate that checks too little.',
    steps: [
      { text: "`function isUser(x: unknown): x is User { return typeof x === 'object' && x !== null && 'name' in x; }` is used to check request bodies.", question: 'Which body does `isUser` accept?', options: ["`{ name: 'Ada' }`", "`{ age: 36, email: 'a@x' }`", '`null`', '`[1, 2]`'], answer: 0 },
      { text: "It accepts `{ name: 'Ada' }`, because it only checks for a `name` key. Inside the `if`, the compiler now believes `body.age` is a number.", question: 'What does `body.age + 1` give for that body?', options: ['`NaN`', '`1`', 'A compile error', 'A TypeError'], answer: 0 },
      { text: '`undefined + 1` is `NaN`, and that `NaN` is saved to the database. The compiler could not help: it trusted the predicate.', question: 'What is the fix?', options: ['Check every field the predicate claims', 'Add `as User` after the check', 'Wrap every use of `age` in a try/catch block', 'Make `age` optional in the type'], answer: 0 },
      { text: 'A predicate must prove everything its type claims: check `age` with `Number.isInteger` and `email` as a string, or return a parse result instead of a boolean.' },
    ],
    hints: ['A predicate is only as honest as its body.'],
    explanation: 'Type predicates and assertion functions are trusted promises. When the body checks less than the type says, every caller gets wrong types with no warning, which is worse than having no types.',
    skills: ['type-narrowing', 'crud-validation'],
  }),
]);

export default module_(M, 'Making Illegal States Unrepresentable', [branded, exhaustive, assertions]);
