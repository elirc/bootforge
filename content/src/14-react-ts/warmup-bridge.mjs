import { lesson, quiz, outputEx, code } from '../_lib.mjs';
import { tsFnEx, tsCodeEx, TS_CONVENTION } from './_shared.mjs';

export default lesson(
  'warmup-bridge',
  'Warmup: what this course builds on',
  `
This course puts TypeScript and React together. Its new material is about *typing components and hooks*, but it assumes three skills from earlier courses. This warmup re-tests them so you can spot gaps before they slow you down.

1. **Discriminated unions** (TypeScript for Applications): a union of object types that share a literal tag such as \`kind\` or \`type\`. A \`switch\` on the tag narrows each branch to one member, and a \`never\` default proves every case is handled. Typed reducers, fetch states and form results in this course are all built this way.
2. **Generics** (TypeScript Basics and Applications): a type parameter like \`<T>\` lets one function or component work for any item type while keeping the link between input and output types. \`Table<T>\`, \`Select<T>\` and \`Page<T>\` depend on it.
3. **Reducers** (React State & Effects): pure \`(state, action) => state\` functions that never mutate and return the same state for unknown actions.

${TS_CONVENTION}

### Worked example

\`\`\`ts
type Shape = { kind: 'circle'; r: number } | { kind: 'rect'; w: number; h: number };

function area(s: Shape): number {
  switch (s.kind) {
    case 'circle': return Math.PI * s.r * s.r;   // s is the circle member here
    case 'rect':   return s.w * s.h;             // s is the rect member here
    default: {
      const unreachable: never = s;              // compile error if a member is missing
      return unreachable;
    }
  }
}
\`\`\`

Line by line: \`s.kind\` is the discriminant. Inside \`case 'circle'\` TypeScript knows \`s\` has \`r\`, so \`s.w\` would be a compile error there. The \`default\` branch assigns \`s\` to \`never\`: if someone later adds \`{ kind: 'triangle' }\` to \`Shape\`, this line stops compiling until a case is written. At runtime the types are erased, so the tag check is what actually picks the branch.

### Common mistakes

- Modelling states as several booleans (\`isLoading\`, \`isError\`) that can contradict each other, instead of one tagged union.
- Writing \`any\` instead of a type parameter, which throws away the link between what goes in and what comes out.
- Forgetting the unknown-action default in a reducer; at runtime, actions can arrive that the types did not predict.
`,
  [
    quiz({
      slug: 'quiz-narrow-by-tag',
      prompt:
        "Given `type Result = { ok: true; value: number } | { ok: false; error: string }` and `r: Result`, where can you read `r.error` without a compile error?",
      options: [
        'Anywhere: both members are objects',
        'Only where `r.ok === false` has been checked first',
        'Only after casting with `r as any`',
        'Nowhere: unions cannot have different fields',
      ],
      answer: 1,
      skills: ['discriminated-unions'],
      hints: ['Which member declares `error`?'],
      explanation:
        '`ok` is a literal-typed discriminant. Checking it narrows `r` to the member where `ok` is false, and only that member has `error`. An early return on the `true` branch works too, because the rest of the function only sees the `false` member.',
    }),
    tsFnEx({
      slug: 'shape-area',
      title: 'Switch on the discriminant',
      prompt: code`
        Export \`area(shape)\` for
        \`\`\`ts
        type Shape =
          | { kind: 'square'; side: number }
          | { kind: 'rect'; w: number; h: number }
          | { kind: 'triangle'; base: number; height: number };
        \`\`\`
        Return the area (triangle = base * height / 2). Use a \`switch\` on \`kind\`.
        Shapes with an unknown kind (possible at runtime) return \`0\`.
      `,
      fn: 'area',
      difficulty: 1,
      skills: ['discriminated-unions'],
      cases: [
        { args: [{ kind: 'square', side: 3 }], expect: 9 },
        { args: [{ kind: 'rect', w: 2, h: 5 }], expect: 10 },
        { args: [{ kind: 'triangle', base: 4, height: 3 }], expect: 6 },
        { args: [{ kind: 'hexagon', side: 1 }], expect: 0 },
      ],
      starter: code`
        type Shape =
          | { kind: 'square'; side: number }
          | { kind: 'rect'; w: number; h: number }
          | { kind: 'triangle'; base: number; height: number };

        export function area(shape: Shape): number {
          // your code here
        }
      `,
      solution: code`
        type Shape =
          | { kind: 'square'; side: number }
          | { kind: 'rect'; w: number; h: number }
          | { kind: 'triangle'; base: number; height: number };

        export function area(shape: Shape): number {
          switch (shape.kind) {
            case 'square': return shape.side * shape.side;
            case 'rect': return shape.w * shape.h;
            case 'triangle': return (shape.base * shape.height) / 2;
            default: return 0;
          }
        }
      `,
      hints: ['`switch (shape.kind)` with one case per member.', 'Each case can use only the fields of its own member.'],
      explanation:
        'The switch on `kind` is both the runtime dispatch and the compile-time narrowing: inside each case only that member\'s fields are visible. The `default` returns 0 because runtime data does not always respect the types; in a strict codebase you would also add the `never` check from the lesson.',
    }),
    tsFnEx({
      slug: 'find-by-id-generic',
      title: 'Generic lookup with a constraint',
      prompt: code`
        Export \`findById<T extends { id: string }>(items: T[], id: string): T | null\`.
        Return the first item whose \`id\` matches, or \`null\`. The return type is \`T\`, not
        \`{ id: string }\`: callers get back the full record type they passed in.
      `,
      fn: 'findById',
      difficulty: 2,
      skills: ['generics'],
      cases: [
        { args: [[{ id: 'a', name: 'Ada' }, { id: 'b', name: 'Bo' }], 'b'], expect: { id: 'b', name: 'Bo' } },
        { args: [[{ id: 'x', price: 3 }], 'nope'], expect: null },
        { args: [[], 'a'], expect: null },
        { args: [[{ id: 'a', v: 1 }, { id: 'a', v: 2 }], 'a'], expect: { id: 'a', v: 1 } },
      ],
      starter: code`
        export function findById<T extends { id: string }>(items: T[], id: string): T | null {
          // your code here
        }
      `,
      solution: code`
        export function findById<T extends { id: string }>(items: T[], id: string): T | null {
          return items.find((item) => item.id === id) ?? null;
        }
      `,
      hints: ['`Array.prototype.find` returns `undefined` when nothing matches.', 'Convert undefined to null with `?? null`.'],
      explanation:
        'The constraint `T extends { id: string }` is what lets the body read `item.id`, while the return type `T | null` keeps every other field of the caller\'s record. With `any` you would lose that; with a plain `{ id: string }` parameter you would get back a type without `name` or `price`.',
    }),
    outputEx({
      slug: 'output-reducer-fold',
      title: 'Predict the output: folding actions through a reducer',
      code: code`
        function counter(state, action) {
          switch (action.type) {
            case 'inc': return { ...state, count: state.count + action.by };
            case 'reset': return { ...state, count: 0 };
            default: return state;
          }
        }
        const start = { count: 1, label: 'clicks' };
        const actions = [{ type: 'inc', by: 2 }, { type: 'noop' }, { type: 'inc', by: 5 }, { type: 'reset' }, { type: 'inc', by: 1 }];
        const end = actions.reduce(counter, start);
        console.log(end.count, end.label);
        console.log(start.count, counter(start, { type: 'noop' }) === start);
      `,
      difficulty: 1,
      skills: ['reducers'],
      hints: ['Walk the actions: 1 → 3 → 3 → 8 → 0 → 1.'],
      explanation:
        '`actions.reduce(counter, start)` is exactly what React does with dispatched actions. The count goes 1 → 3 → 3 (unknown action) → 8 → 0 → 1, and `label` survives because every case spreads the old state. `start` is never mutated, and an unknown action returns the same reference.',
    }),
    tsFnEx({
      slug: 'cart-reducer-union',
      title: 'Typed reducer over an action union',
      prompt: code`
        Export \`cartReducer(state, action)\` where \`state\` is \`Record<string, number>\` (sku → quantity) and
        \`\`\`ts
        type CartAction =
          | { type: 'add'; sku: string }          // quantity + 1 (missing sku starts at 0)
          | { type: 'remove'; sku: string }       // delete the sku entirely
          | { type: 'setQty'; sku: string; qty: number };  // qty <= 0 deletes the sku
        \`\`\`
        Return a NEW object for every known action; unknown actions return \`state\` unchanged.
      `,
      fn: 'cartReducer',
      difficulty: 2,
      skills: ['reducers', 'discriminated-unions'],
      cases: [
        { args: [{}, { type: 'add', sku: 'pen' }], expect: { pen: 1 } },
        { args: [{ pen: 1 }, { type: 'add', sku: 'pen' }], expect: { pen: 2 } },
        { args: [{ pen: 2, ink: 1 }, { type: 'remove', sku: 'pen' }], expect: { ink: 1 } },
        { args: [{ pen: 2 }, { type: 'setQty', sku: 'pen', qty: 5 }], expect: { pen: 5 } },
        { args: [{ pen: 2, ink: 1 }, { type: 'setQty', sku: 'ink', qty: 0 }], expect: { pen: 2 } },
        { args: [{ pen: 2 }, { type: 'explode' }], expect: { pen: 2 } },
      ],
      starter: code`
        type Cart = Record<string, number>;
        type CartAction =
          | { type: 'add'; sku: string }
          | { type: 'remove'; sku: string }
          | { type: 'setQty'; sku: string; qty: number };

        export function cartReducer(state: Cart, action: CartAction): Cart {
          // your code here
        }
      `,
      solution: code`
        type Cart = Record<string, number>;
        type CartAction =
          | { type: 'add'; sku: string }
          | { type: 'remove'; sku: string }
          | { type: 'setQty'; sku: string; qty: number };

        function without(state: Cart, sku: string): Cart {
          const { [sku]: _gone, ...rest } = state;
          return rest;
        }

        export function cartReducer(state: Cart, action: CartAction): Cart {
          switch (action.type) {
            case 'add':
              return { ...state, [action.sku]: (state[action.sku] ?? 0) + 1 };
            case 'remove':
              return without(state, action.sku);
            case 'setQty':
              return action.qty <= 0 ? without(state, action.sku) : { ...state, [action.sku]: action.qty };
            default:
              return state;
          }
        }
      `,
      hints: [
        'Switch on `action.type`; each case returns a new object.',
        'Remove a key without mutating: `const { [sku]: _gone, ...rest } = state`.',
      ],
      explanation:
        'The action union makes each payload precise: only `setQty` carries `qty`, so the compiler stops you reading it in the `add` case. Computed keys plus rest-destructuring give non-mutating add, set and delete on a record, and the default branch keeps the reducer safe for actions the types did not predict.',
    }),
    quiz({
      slug: 'quiz-why-generic-component',
      prompt:
        'A `List` component takes `items` and `renderItem(item)`. Why type it as `List<T>` with `items: T[]` and `renderItem: (item: T) => Element`, instead of `items: any[]`?',
      options: [
        'Generics make the component render faster',
        'TypeScript requires every list component to be generic so that it can compile',
        'It ties the props together, so `renderItem` is checked against the item type',
        'Generics stop the list from being mutated',
      ],
      answer: 2,
      skills: ['generics'],
      hints: ['What does the compiler know about `item` inside renderItem in each version?'],
      explanation:
        'With `any[]`, `renderItem` receives `any` and typos like `item.nmae` compile. With `List<T>`, TypeScript infers `T` from `items` at the call site and checks `renderItem` against it. Types are erased at runtime, so the benefit is entirely compile-time correctness, not speed or immutability.',
    }),
    tsCodeEx({
      slug: 'describe-result',
      title: 'Generic tagged union: Result<T>',
      prompt: code`
        Export \`describe(result, format)\` for
        \`\`\`ts
        type Result<T> = { ok: true; value: T } | { ok: false; error: string };
        function describe<T>(result: Result<T>, format: (value: T) => string): string
        \`\`\`
        Success → \`'OK: ' + format(value)\`. Failure → \`'Error: ' + error\`. \`format\` must only be called on success.
      `,
      difficulty: 2,
      skills: ['generics', 'discriminated-unions'],
      starter: code`
        type Result<T> = { ok: true; value: T } | { ok: false; error: string };

        export function describe<T>(result: Result<T>, format: (value: T) => string): string {
          // your code here
        }
      `,
      solution: code`
        type Result<T> = { ok: true; value: T } | { ok: false; error: string };

        export function describe<T>(result: Result<T>, format: (value: T) => string): string {
          if (result.ok) return 'OK: ' + format(result.value);
          return 'Error: ' + result.error;
        }
      `,
      tests: [
        {
          name: 'success formats the value',
          code: code`
            assert.equal(typeof mod.describe, 'function', 'export a function named describe');
            assert.equal(mod.describe({ ok: true, value: 42 }, (n) => n.toFixed(1)), 'OK: 42.0');
            assert.equal(mod.describe({ ok: true, value: { name: 'Ada' } }, (u) => u.name), 'OK: Ada');
          `,
        },
        {
          name: 'failure reports the error and never calls format',
          code: code`
            let calls = 0;
            const out = mod.describe({ ok: false, error: 'timeout' }, () => { calls++; return 'x'; });
            assert.equal(out, 'Error: timeout');
            assert.equal(calls, 0, 'format must not run for a failed result');
          `,
        },
        { name: 'format receives the value and its result is used', code: "const seen = []; const out = mod.describe({ ok: true, value: 42 }, (v) => { seen.push(v); return '#' + v; }); assert.equal(out, 'OK: #42'); assert.deepStrictEqual(seen, [42]); assert.equal(mod.describe({ ok: false, error: '' }, () => 'x'), 'Error: ');" },
      ],
      hints: ['Branch on `result.ok`.', 'Only the success branch can see `value`; only the failure branch can see `error`.'],
      explanation:
        '`Result<T>` combines both ideas from this warmup: the `ok` tag narrows the union, and `T` carries the success type through to `format`, so `format` is checked against the real value type. The typed fetch states and form submissions later in the course use this same shape.',
    }),
  ]
);
