import { lesson, module_, codeEx, fnEx, quiz, outputEx, fillEx, spotEx, matchEx, stepsEx, parsonsEx, code } from '../_lib.mjs';
import { typedFlashcard } from '../_formats.mjs';
import { ref, t, has, types } from './_local.mjs';

const M = 'type-level';
// Solutions with template-literal types are written as joined single-quoted lines, so their backticks and
// dollar-braces stay literal.
const L = (...lines) => lines.join('\n');

// ---------------------------------------------------------------- Lesson 1: conditional types and infer
const conditional = lesson('conditional-types', 'Conditional Types and infer', `
## Types that branch

A **conditional type** picks one of two types, the same way a ternary picks one of two values:

~~~ts
type IsString<T> = T extends string ? true : false;
type A = IsString<'hi'>;   // true
type B = IsString<42>;     // false
~~~

\`T extends string\` asks "is T assignable to string?". It is a question about types, answered by the compiler. Nothing of it exists at runtime.

### infer: pull a type out of another type

Inside the \`extends\` clause, \`infer U\` declares a new type variable and lets the compiler fill it in from whatever matches:

~~~ts
type ElementOf<T> = T extends readonly (infer U)[] ? U : T;
type E1 = ElementOf<string[]>;          // string
type E2 = ElementOf<readonly number[]>; // number
type E3 = ElementOf<boolean>;           // boolean (not an array: the false branch)
~~~

Walk through \`ElementOf<readonly number[]>\`: the compiler tries to match \`readonly number[]\` against \`readonly (infer U)[]\`. It fits with \`U = number\`, so the true branch gives \`number\`. Writing \`(infer U)[]\` without \`readonly\` would fail to match a readonly array, because a readonly array is not assignable to a mutable one, and the result would be the array type itself.

### Distribution over unions

When the checked type is a bare type parameter, a conditional type is applied to **each member of a union separately**:

~~~ts
type ToArray<T> = T extends unknown ? T[] : never;
type X = ToArray<string | number>;   // string[] | number[]
~~~

To stop that, wrap both sides in a tuple: \`[T] extends [string]\`. \`never\` in a branch drops that member, which is how the built-in \`NonNullable\` and \`Exclude\` work.

### Common mistakes

- Forgetting \`readonly\` in an array pattern, so \`as const\` arrays fall through to the false branch.
- Expecting a union to be checked as a whole: \`IsString<string | number>\` is \`boolean\` (true | false), not \`false\`.
- Thinking a conditional type checks values at runtime. Pair it with real runtime code (a filter, a guard) when the data comes from outside.
`, [
  quiz({
    slug: 'quiz-distributive',
    prompt: 'Given `type ToArray<T> = T extends unknown ? T[] : never;`, what is `ToArray<string | number>`?',
    options: ['`string[] | number[]`', '`(string | number)[]`', '`never`', '`unknown[]`'],
    answer: 0,
    hints: ['A bare type parameter in the checked position distributes over a union.'],
    explanation: 'Because `T` is a bare type parameter, the conditional runs once per union member: `string[]` for `string` and `number[]` for `number`, joined into a union. To get `(string | number)[]` you would write `[T] extends [unknown] ? T[] : never`.',
    skills: ['generics'],
  }),
  quiz({
    slug: 'quiz-runtime',
    prompt: 'A teammate writes `type Safe<T> = T extends null ? never : T` and expects it to remove `null` values from an API response at runtime. What happens?',
    options: [
      'Nothing at runtime: the type is erased and the nulls stay',
      'The compiler inserts a filter that drops the null values',
      'The response throws a TypeError when a null value arrives',
      'The null values are converted to `undefined` automatically',
    ],
    answer: 0,
    hints: ['What is left of a `type` declaration in the emitted JavaScript?'],
    explanation: 'Every type, conditional ones included, is erased when TypeScript compiles to JavaScript. A type can describe the result of a filter, but you still have to write the filter. That pairing (a precise type plus real runtime code) is the pattern of this whole course.',
    skills: ['type-narrowing'],
  }),
  fillEx({
    slug: 'fill-infer',
    prompt: 'Complete `ElementOf` so it extracts the item type of any array, including readonly ones.',
    template: 'type ElementOf<T> = T extends ___ (___ U)[] ? U : T;',
    blanks: [['readonly'], ['infer']],
    hints: ['A readonly array is not assignable to a mutable array pattern.', 'Which keyword declares a type variable inside `extends`?'],
    explanation: '`readonly (infer U)[]` matches both mutable and readonly arrays (a mutable array is assignable to a readonly one, not the other way round), and `infer U` captures the item type.',
  }),
  typedFlashcard({
    slug: 'card-infer',
    front: 'Which keyword declares a new type variable inside the `extends` clause of a conditional type?',
    back: '`infer`, as in `T extends Promise<infer U> ? U : T`.',
    accept: ['infer'],
    explanation: '`infer` is only allowed inside the `extends` clause of a conditional type; the variable it declares is available in the true branch.',
  }),
  fnEx({
    slug: 'flatten-once',
    title: 'ElementOf and flattenOnce',
    language: 'ts',
    prompt: [
      'Export two things:',
      '',
      '- `type ElementOf<T>`: the item type when `T` is an array (mutable **or readonly**), otherwise `T` itself.',
      '- `function flattenOnce<T>(items: readonly T[]): ElementOf<T>[]`: a **new** array where each array item is replaced by its own items. Flatten exactly one level; non-array items are kept as they are.',
      '',
      'The type-level checks compare `ElementOf` with the expected types exactly.',
    ].join('\n'),
    fn: 'flattenOnce',
    starter: L(
      'export type ElementOf<T> = unknown; // fix me',
      '',
      'export function flattenOnce<T>(items: readonly T[]): ElementOf<T>[] {',
      '  // your code here',
      '  return [];',
      '}',
    ),
    solution: L(
      'export type ElementOf<T> = T extends readonly (infer U)[] ? U : T;',
      '',
      'export function flattenOnce<T>(items: readonly T[]): ElementOf<T>[] {',
      '  const out: ElementOf<T>[] = [];',
      '  for (const item of items) {',
      '    if (Array.isArray(item)) out.push(...(item as ElementOf<T>[]));',
      '    else out.push(item as unknown as ElementOf<T>);',
      '  }',
      '  return out;',
      '}',
    ),
    cases: [
      { args: [[1, [2, 3], [4]]], expect: [1, 2, 3, 4] },
      { args: [[['a'], ['b', 'c']]], expect: ['a', 'b', 'c'] },
      { args: [[]], expect: [], label: 'edge: empty input' },
      { args: [[1, [2, [3]]]], expect: [1, 2, [3]], label: 'only one level is flattened' },
      { args: [[[], 5, []]], expect: [5], label: 'empty inner arrays add nothing' },
    ],
    typeTests: types(
      "import { flattenOnce, type ElementOf } from './solution';",
      'type T1 = Expect<Equal<ElementOf<string[]>, string>>;',
      'type T2 = Expect<Equal<ElementOf<readonly boolean[]>, boolean>>;',
      'type T3 = Expect<Equal<ElementOf<number>, number>>;',
      'const r = flattenOnce([[1], [2]]);',
      'type T4 = Expect<Equal<typeof r, number[]>>;',
    ),
    hints: ['`Array.isArray(item)` decides at runtime; `ElementOf` describes the result at compile time.', 'For the type, match `T` against `readonly (infer U)[]`.'],
    explanation: 'The runtime half and the type half say the same thing in two languages: `Array.isArray` flattens one level, and `ElementOf` (distributed over a union like `number | number[]`) gives `number`. Matching `readonly (infer U)[]` is what makes readonly arrays work too; a mutable-only pattern leaves `readonly boolean[]` untouched.',
    skills: ['generics'],
  }),
  fnEx({
    slug: 'compact',
    title: 'Drop null and undefined, keep falsy values',
    language: 'ts',
    prompt: [
      'Export `type Defined<T>` (T without `null` and `undefined`) and `function compact<T>(items: readonly T[]): Defined<T>[]`.',
      '',
      '`compact` returns a new array without `null` and `undefined`. **Every other value stays**, including `0`, `\'\'`, `false` and `NaN`.',
    ].join('\n'),
    fn: 'compact',
    starter: L(
      'export type Defined<T> = T; // fix me',
      '',
      'export function compact<T>(items: readonly T[]): Defined<T>[] {',
      '  // your code here',
      '  return [];',
      '}',
    ),
    solution: L(
      'export type Defined<T> = T extends null | undefined ? never : T;',
      '',
      'export function compact<T>(items: readonly T[]): Defined<T>[] {',
      '  return items.filter((item): item is Defined<T> => item !== null && item !== undefined);',
      '}',
    ),
    cases: [
      { args: [[1, null, 2, null]], expect: [1, 2] },
      { args: [['a', null, 'b']], expect: ['a', 'b'] },
      { args: [[0, null, 3]], expect: [0, 3], label: 'zero is a value' },
      { args: [['', null, 'x']], expect: ['', 'x'], label: 'the empty string is a value' },
      { args: [[false, null, true]], expect: [false, true], label: 'false is a value' },
      { args: [[]], expect: [], label: 'edge: empty input' },
    ],
    // JSON case arguments cannot carry undefined, so it is checked separately.
    check: (c, i) => (i === 0 ? "assert.deepStrictEqual(mod.compact([undefined, 1, undefined]), [1], 'undefined must be dropped too');" : ''),
    typeTests: types(
      "import { compact, type Defined } from './solution';",
      'type T1 = Expect<Equal<Defined<string | null | undefined>, string>>;',
      'type T2 = Expect<Equal<Defined<null>, never>>;',
      'const r = compact([1, null, 2]);',
      'type T3 = Expect<Equal<typeof r, number[]>>;',
    ),
    hints: ['`filter(Boolean)` also drops `0`, `\'\'` and `false`. Compare with `null` and `undefined` explicitly.', 'A type predicate `(item): item is Defined<T> => ...` tells `filter` what the result type is.'],
    explanation: 'The classic bug is `filter(Boolean)`, which silently deletes every falsy value. Comparing against `null` and `undefined` keeps real data such as a zero quantity. The type predicate on the callback is what lets `filter` narrow the result from `T[]` to `Defined<T>[]`; without it the return type would still contain `null`.',
    skills: ['type-narrowing', 'generics'],
  }),
  spotEx({
    slug: 'spot-distribution',
    prompt: 'The team wanted `AllStrings<string | number>` to be `false` (not every member is a string). The editor shows `boolean` instead. Which line causes it?',
    code: code`
      type AllStrings<T> = T extends string ? true : false;

      type A = AllStrings<'a' | 'b'>;      // true, as wanted
      type B = AllStrings<string | number>; // boolean: wanted false
    `,
    bugLines: [1],
    hints: ['What happens to a union when the checked type is a bare type parameter?'],
    explanation: 'The conditional distributes over the union: `string` gives `true` and `number` gives `false`, so the result is `true | false`, which is `boolean`. Writing `[T] extends [string] ? true : false` checks the union as a whole. The bug is on the definition line, not on line 4 where it shows up.',
    skills: ['generics'],
  }),
  parsonsEx({
    slug: 'parsons-deep-awaited',
    prompt: 'Arrange the lines into `Unwrap<T>`: the value type of a promise, unwrapping nested promises too (`Unwrap<Promise<Promise<number>>>` is `number`).',
    lines: [
      'type Unwrap<T> =',
      '  T extends Promise<infer U>',
      '    ? Unwrap<U>',
      '    : T;',
    ],
    distractors: ['    ? U'],
    hints: ['The true branch must handle a promise of a promise.'],
    explanation: 'Recursing into `Unwrap<U>` in the true branch peels one promise per step until the false branch returns the plain type. Returning `U` directly would stop after one level. The built-in `Awaited<T>` does the same, and also handles any "thenable".',
  }),
  outputEx({
    slug: 'out-types-erased',
    language: 'ts',
    prompt: 'This TypeScript compiles. What does it print?',
    code: code`
      type Defined<T> = T extends null | undefined ? never : T;
      const raw: (number | null)[] = [3, null, 0, null];
      const typed = raw as Defined<number | null>[];
      console.log(typed.length);
      console.log(typed.filter((n) => n !== null).length);
    `,
    hints: ['A type assertion changes what the compiler believes, not the array.'],
    explanation: 'The `as` assertion only changes the compile-time type; the array still holds 4 items, two of them `null`. Only the real `filter` removes them, leaving 2. A type that promises "no nulls" without runtime code that removes them is a lie the compiler cannot catch.',
    skills: ['type-narrowing'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2: mapped types
const mapped = lesson('mapped-types', 'Mapped Types and Key Remapping', `
## Building object types from other object types

A **mapped type** loops over a union of keys and produces a property for each:

~~~ts
type Flags<T> = { [K in keyof T]: boolean };
type UserFlags = Flags<{ name: string; age: number }>;  // { name: boolean; age: boolean }
~~~

\`keyof T\` is the union of T's keys, \`K\` takes each one in turn, and \`T[K]\` (an *indexed access type*) is the type of that property. The built-ins \`Partial\`, \`Required\`, \`Readonly\`, \`Pick\` and \`Record\` are all mapped types.

### Modifiers

\`readonly\` and \`?\` can be added or removed with \`+\` and \`-\`:

~~~ts
type Mutable<T> = { -readonly [K in keyof T]: T[K] };
type Complete<T> = { [K in keyof T]-?: T[K] };
~~~

### Key remapping with as

An \`as\` clause renames keys, or drops them by mapping to \`never\`:

~~~ts
type Getters<T> = { [K in keyof T & string as \`get\${Capitalize<K>}\`]: () => T[K] };
type G = Getters<{ name: string }>;   // { getName: () => string }
~~~

Step by step: \`keyof T & string\` keeps only string keys (symbols cannot go into a template literal), \`Capitalize<'name'>\` is \`'Name'\`, and the template literal type builds \`'getName'\`.

### Worked example: keys of a given value type

~~~ts
type KeysOfType<T, V> = { [K in keyof T]-?: T[K] extends V ? K : never }[keyof T];
type N = KeysOfType<{ a: number; b: string; c: number }, number>;   // 'a' | 'c'
~~~

The mapped type turns each property into its own key or \`never\`; indexing the result with \`[keyof T]\` collects the property types into a union, and \`never\` disappears from unions.

### Common mistakes

- Forgetting the final \`[keyof T]\`, which leaves an object type instead of a union of keys.
- \`Readonly<T>\` is shallow: nested objects stay mutable. Deep versions need recursion.
- Remapping with \`as\` but forgetting \`& string\`, so \`Capitalize<K>\` complains about symbol keys.
`, [
  quiz({
    slug: 'quiz-readonly-shallow',
    prompt: '`const cfg: Readonly<{ db: { host: string } }> = load();` Which line compiles?',
    options: ["`cfg.db.host = 'x';`", "`cfg.db = { host: 'x' };`", "`delete cfg.db;`", 'None of these lines'],
    answer: 0,
    hints: ['`Readonly` only marks the top-level properties.'],
    explanation: '`Readonly<T>` is a one-level mapped type, so `cfg.db` cannot be reassigned or deleted but `cfg.db.host` is still writable. A recursive `DeepReadonly` (this lesson\'s challenge) closes that gap.',
    skills: ['immutability'],
  }),
  quiz({
    slug: 'quiz-index-keyof',
    prompt: 'What is `{ a: 1; b: 2 }[keyof { a: 1; b: 2 }]`?',
    options: ['`1 | 2`', "`'a' | 'b'`", '`{ a: 1 } | { b: 2 }`', '`never`'],
    answer: 0,
    hints: ['Indexing an object type with a union of keys gives a union of property types.'],
    explanation: 'Indexed access with a union key produces the union of those properties\' types, here `1 | 2`. That is the trick that turns a mapped type of keys-or-never into a union of keys in `KeysOfType`.',
    skills: ['generics'],
  }),
  fillEx({
    slug: 'fill-mutable',
    prompt: 'Complete `Mutable<T>` so it removes `readonly` from every property, and `Complete<T>` so it makes every property required.',
    template: 'type Mutable<T> = { ___readonly [K in keyof T]: T[K] };\ntype Complete<T> = { [K in keyof T]___: T[K] };',
    blanks: [['-'], ['-?']],
    hints: ['Modifiers are added with `+` (the default) and removed with `-`.'],
    explanation: '`-readonly` strips the readonly modifier and `-?` strips optionality; the built-in `Required<T>` is exactly `{ [K in keyof T]-?: T[K] }`.',
  }),
  codeEx({
    slug: 'make-getters',
    title: 'Typed getters with key remapping',
    language: 'ts',
    prompt: [
      'Export `type Getters<T>` and `function makeGetters<T extends object>(obj: T): Getters<T>`.',
      '',
      '- For each string key `k` of `obj`, the result has a method `get` + `k` with its first letter upper-cased (`name` → `getName`). Nothing else is on the result.',
      '- Each getter returns the **current** value of `obj[k]` when it is called (not a copy taken earlier).',
      '- `Getters<{ name: string }>` must be exactly `{ getName: () => string }`.',
    ].join('\n'),
    starter: L(
      'export type Getters<T> = Record<string, () => unknown>; // fix me',
      '',
      'export function makeGetters<T extends object>(obj: T): Getters<T> {',
      '  // your code here',
      '  return {} as Getters<T>;',
      '}',
    ),
    solution: L(
      'export type Getters<T> = { [K in keyof T & string as `get${Capitalize<K>}`]: () => T[K] };',
      '',
      'export function makeGetters<T extends object>(obj: T): Getters<T> {',
      '  const out: Record<string, () => unknown> = {};',
      '  for (const key of Object.keys(obj) as (keyof T & string)[]) {',
      "    out['get' + key.charAt(0).toUpperCase() + key.slice(1)] = () => obj[key];",
      '  }',
      '  return out as unknown as Getters<T>;',
      '}',
    ),
    tests: [
      t('getters return the values', has('makeGetters') + "const g = mod.makeGetters({ name: 'Ada', age: 36 });\nassert.equal(g.getName(), 'Ada');\nassert.equal(g.getAge(), 36);"),
      t('only the getters are on the result', "assert.deepStrictEqual(Object.keys(mod.makeGetters({ a: 1, bB: 2 })).sort(), ['getA', 'getBB']);"),
      t('getters read the current value', "const o = { n: 1 };\nconst g = mod.makeGetters(o);\no.n = 2;\nassert.equal(g.getN(), 2, 'getN() should return the value at call time');"),
      t('an empty object gives no getters', 'assert.deepStrictEqual(Object.keys(mod.makeGetters({})), []);'),
    ],
    typeTests: types(
      "import { makeGetters, type Getters } from './solution';",
      'type T1 = Expect<Equal<Getters<{ name: string }>, { getName: () => string }>>;',
      "const g = makeGetters({ name: 'Ada', age: 36 });",
      'const n: number = g.getAge();',
      '// @ts-expect-error: there is no email property',
      'g.getEmail();',
    ),
    hints: ['Remap keys with `as` and a template literal type: `` `get${Capitalize<K>}` ``.', 'At runtime, build the name with `key.charAt(0).toUpperCase() + key.slice(1)` and close over `obj` and `key`, not over the value.'],
    explanation: 'The type and the runtime both rename `k` to `getK`. Closing over `obj` and `key` (not `obj[key]` read up front) is what makes the getter return the current value; capturing the value is the common bug. `keyof T & string` keeps symbol keys out of the template literal.',
    skills: ['generics', 'closures'],
    reviewOf: ref(M, 'mapped-types', 'deep-freeze'),
  }),
  fnEx({
    slug: 'numeric-keys',
    title: 'Keys whose values are numbers',
    language: 'ts',
    prompt: [
      'Export `type KeysOfType<T, V>`: the union of the keys of `T` whose property type is assignable to `V` (`never` when there are none).',
      '',
      'Export `function numericKeys<T extends object>(obj: T): KeysOfType<T, number>[]`: the own keys of `obj` whose value is a number at runtime (`typeof value === \'number\'`, so `NaN` counts), in insertion order.',
    ].join('\n'),
    fn: 'numericKeys',
    starter: L(
      'export type KeysOfType<T, V> = keyof T; // fix me',
      '',
      'export function numericKeys<T extends object>(obj: T): KeysOfType<T, number>[] {',
      '  // your code here',
      '  return [];',
      '}',
    ),
    solution: L(
      'export type KeysOfType<T, V> = { [K in keyof T]-?: T[K] extends V ? K : never }[keyof T];',
      '',
      'export function numericKeys<T extends object>(obj: T): KeysOfType<T, number>[] {',
      '  return (Object.keys(obj) as (keyof T)[]).filter((key) => typeof obj[key] === \'number\') as unknown as KeysOfType<T, number>[];',
      '}',
    ),
    cases: [
      { args: [{ a: 1, b: 'x', c: 2 }], expect: ['a', 'c'] },
      { args: [{ price: 9.5, title: 'pen' }], expect: ['price'] },
      { args: [{}], expect: [], label: 'edge: empty object' },
      { args: [{ x: null, y: 0 }], expect: ['y'], label: 'null is not a number, zero is' },
      { args: [{ s: '1', n: 1 }], expect: ['n'], label: 'a numeric string is not a number' },
    ],
    typeTests: types(
      "import { type KeysOfType } from './solution';",
      "type T1 = Expect<Equal<KeysOfType<{ a: number; b: string; c: number }, number>, 'a' | 'c'>>;",
      'type T2 = Expect<Equal<KeysOfType<{ a: string }, number>, never>>;',
      "type T3 = Expect<Equal<KeysOfType<{ id: number; tags: string[] }, unknown[]>, 'tags'>>;",
    ),
    hints: ['Map each key to itself or `never`, then index the mapped type with `[keyof T]`.', 'At runtime, filter `Object.keys(obj)` with `typeof obj[key] === \'number\'`.'],
    explanation: 'The mapped type produces `{ a: \'a\'; b: never; c: \'c\' }`; indexing it with `keyof T` collects `\'a\' | never | \'c\'`, which is `\'a\' | \'c\'`. Without the final `[keyof T]` you get that object type back, not a union. The runtime filter must check the type, not truthiness, or `0` disappears.',
    skills: ['generics', 'type-narrowing'],
  }),
  codeEx({
    slug: 'deep-freeze',
    title: 'DeepReadonly and deepFreeze',
    difficulty: 3,
    language: 'ts',
    prompt: [
      'Export `type DeepReadonly<T>` and `function deepFreeze<T>(value: T): DeepReadonly<T>`.',
      '',
      '- `DeepReadonly` makes every nested property and array readonly. Functions and primitives are left as they are.',
      '- `deepFreeze` calls `Object.freeze` on the value and on every nested object and array (depth first), then returns **the same** value (not a copy). Primitives and `null` are returned unchanged.',
    ].join('\n'),
    starter: L(
      'export type DeepReadonly<T> = Readonly<T>; // shallow: fix me',
      '',
      'export function deepFreeze<T>(value: T): DeepReadonly<T> {',
      '  return Object.freeze(value) as DeepReadonly<T>;',
      '}',
    ),
    solution: L(
      'export type DeepReadonly<T> = T extends (...args: never[]) => unknown',
      '  ? T',
      '  : T extends object',
      '    ? { readonly [K in keyof T]: DeepReadonly<T[K]> }',
      '    : T;',
      '',
      'export function deepFreeze<T>(value: T): DeepReadonly<T> {',
      "  if (value !== null && typeof value === 'object') {",
      '    for (const child of Object.values(value)) deepFreeze(child);',
      '    Object.freeze(value);',
      '  }',
      '  return value as unknown as DeepReadonly<T>;',
      '}',
    ),
    tests: [
      t('returns the same object, frozen', has('deepFreeze') + 'const cfg = { a: 1 };\nassert.equal(mod.deepFreeze(cfg), cfg);\nassert.ok(Object.isFrozen(cfg));'),
      t('nested objects are frozen', "const cfg = { db: { host: 'x', opts: { tls: true } } };\nmod.deepFreeze(cfg);\nassert.ok(Object.isFrozen(cfg.db), 'cfg.db should be frozen');\nassert.ok(Object.isFrozen(cfg.db.opts), 'cfg.db.opts should be frozen');"),
      t('arrays and objects inside arrays are frozen', 'const cfg = { ports: [1, 2], users: [{ id: 1 }] };\nmod.deepFreeze(cfg);\nassert.ok(Object.isFrozen(cfg.ports));\nassert.ok(Object.isFrozen(cfg.users[0]));'),
      t('primitives and null come back unchanged', "assert.equal(mod.deepFreeze(5), 5);\nassert.equal(mod.deepFreeze('s'), 's');\nassert.equal(mod.deepFreeze(null), null);"),
    ],
    typeTests: types(
      "import { deepFreeze, type DeepReadonly } from './solution';",
      "const cfg = deepFreeze({ db: { host: 'x', ports: [1, 2] }, onError: (e: string) => e.length });",
      '// @ts-expect-error: nested properties are readonly',
      "cfg.db.host = 'y';",
      '// @ts-expect-error: nested arrays are readonly',
      'cfg.db.ports.push(3);',
      "const len: number = cfg.onError('boom');",
      'type T1 = Expect<Equal<DeepReadonly<string>, string>>;',
    ),
    hints: ['Recurse in the type: `{ readonly [K in keyof T]: DeepReadonly<T[K]> }` for objects; leave functions and primitives alone.', 'At runtime, freeze the children first (`Object.values`), then the value itself, and return the original reference.'],
    explanation: 'A homomorphic mapped type applied to an array type keeps it an array, so `DeepReadonly<number[]>` becomes `readonly number[]` and `push` stops compiling. Checking for functions first stops the mapped type from turning a callback into an object with no call signature. At runtime, `Object.freeze` is shallow, which is exactly why the shallow starter passes the first test and fails the nested ones.',
    skills: ['immutability', 'recursion'],
  }),
  matchEx({
    slug: 'match-utilities',
    prompt: 'Match each built-in utility type with what it produces from an object type `T`.',
    pairs: [
      ['`Partial<T>`', 'every property optional'],
      ['`Required<T>`', 'every property required'],
      ['`Readonly<T>`', 'top-level properties readonly'],
      ["`Pick<T, 'a' | 'b'>`", 'only the listed keys'],
      ["`Omit<T, 'a'>`", 'all keys except the listed one'],
      ['`Record<K, V>`', 'an object with keys K and values V'],
    ],
    hints: ['Each one is a mapped type over `keyof T` or over K.'],
    explanation: 'All six are mapped types in the standard library. Knowing them by shape lets you read them in error messages and write your own variations, such as a deep or key-remapped version.',
  }),
  stepsEx({
    slug: 'steps-getters',
    prompt: 'Evaluate `Getters<{ name: string; 0: boolean }>` the way the compiler does, using the `Getters` type from this lesson (keys `keyof T & string`, renamed to `get` + `Capitalize<K>`, values `() => T[K]`).',
    steps: [
      { text: '`keyof T` is `\'name\' | 0`.', question: 'What is `keyof T & string`?', options: ["`'name'`", "`'name' | '0'`", "`'name' | 0`", '`string`'], answer: 0 },
      { text: 'Intersecting with `string` drops the numeric key `0`, leaving only `\'name\'`.', question: 'What does `Capitalize<\'name\'>` give?', options: ["`'Name'`", "`'NAME'`", "`'name'`", "`'getName'`"], answer: 0 },
      { text: '`Capitalize` upper-cases the first character: `\'Name\'`. The template literal builds `\'getName\'`.', question: 'What is the property type for `getName`?', options: ['`() => string`', '`string`', '`() => boolean`', '`() => unknown`'], answer: 0 },
      { text: 'The value is `() => T[K]` with `K = \'name\'`, so the result is `{ getName: () => string }`. The numeric key never produced a getter.' },
    ],
    hints: ['Work through the key union first, then the renaming, then the value type.'],
    explanation: 'Reading a mapped type as "for each key, compute a new key and a new value" makes even remapped types predictable. Numeric keys vanish because `keyof T & string` keeps only string keys.',
    skills: ['generics'],
  }),
]);

// ---------------------------------------------------------------- Lesson 3: template literal types
const templates = lesson('template-literal-types', 'Template Literal Types', `
## Strings with structure

A **template literal type** builds string literal types the way a template string builds strings:

~~~ts
type Method = 'get' | 'post';
type Handler = \`on\${Capitalize<Method>}\`;   // 'onGet' | 'onPost'
type Px = \`\${number}px\`;                    // '12px', '-3.5px', ... but not '12em'
~~~

A union inside the template produces every combination. \`\${number}\` accepts any numeric text. The intrinsic helpers \`Uppercase\`, \`Lowercase\`, \`Capitalize\` and \`Uncapitalize\` transform literal types.

### Parsing strings at the type level

With \`infer\`, a template literal pattern can take a string type apart. This is how routers give you typed path parameters:

~~~ts
type ParamNames<P extends string> =
  P extends \`\${string}:\${infer Name}/\${infer Rest}\` ? Name | ParamNames<Rest>
  : P extends \`\${string}:\${infer Name}\` ? Name
  : never;
type R = ParamNames<'/users/:id/posts/:postId'>;   // 'id' | 'postId'
~~~

Walk through it: the first pattern matches with \`Name = 'id'\` (inference stops at the first \`/\` after the colon) and \`Rest = 'posts/:postId'\`. Recursing on the rest matches only the second pattern, giving \`'postId'\`. Mapping those names to \`string\` gives \`{ id: string; postId: string }\`.

### The runtime half

The type tells callers which keys exist. The parsing still happens in JavaScript: split the pattern and the path into segments, check they line up, and decode each captured segment with \`decodeURIComponent\`.

### Common mistakes

- Trusting the type and skipping the runtime length check, so \`/users/1/extra\` matches \`/users/:id\`.
- Forgetting to decode, so a parameter arrives as \`a%20b\`.
- Building huge unions (\`\${A}\${B}\${C}\` with large members): the compiler caps them, and editors slow down.
`, [
  quiz({
    slug: 'quiz-template-union',
    prompt: "What is `` `${'get' | 'set'}${Capitalize<'name' | 'age'>}` ``?",
    options: ["`'getName' | 'getAge' | 'setName' | 'setAge'`", "`'getname' | 'getage' | 'setname' | 'setage'`", "`'getName' | 'setAge'`", '`string`'],
    answer: 0,
    hints: ['Each union in the template multiplies the combinations.'],
    explanation: 'A template literal type with unions produces their cross product: two prefixes times two names is four members. This is why large unions in templates can explode in size.',
  }),
  fillEx({
    slug: 'fill-event-name',
    prompt: "Complete `EventName` so `EventName<'click' | 'focus'>` is `'onClick' | 'onFocus'`.",
    template: 'type EventName<K extends string> = `on${___<K>}`;',
    blanks: [['Capitalize']],
    hints: ['One of the four intrinsic string helpers upper-cases only the first letter.'],
    explanation: '`Capitalize` upper-cases the first character of each member; `Uppercase` would give `onCLICK`.',
  }),
  typedFlashcard({
    slug: 'card-number-template',
    front: 'Write the template literal type that accepts `"12px"` and `"-3.5px"` but not `"12em"`.',
    back: '`` `${number}px` ``',
    accept: ['`${number}px`', '${number}px'],
    explanation: '`${number}` matches any text that parses as a number, so the type allows every pixel length and rejects other units.',
  }),
  fnEx({
    slug: 'match-route',
    title: 'Typed route parameters',
    language: 'ts',
    prompt: [
      'Export `type ParamsOf<P extends string>`: an object type with one `string` property per `:name` segment of `P` (`{}` when there are none).',
      '',
      'Export `function matchRoute<P extends string>(pattern: P, path: string): ParamsOf<P> | null`:',
      '',
      '- Split both on `/`. They match when they have the same number of segments and every non-`:` segment is equal.',
      '- Each `:name` segment captures the path segment, decoded with `decodeURIComponent`.',
      '- Return `null` when they do not match.',
    ].join('\n'),
    fn: 'matchRoute',
    starter: L(
      'export type ParamsOf<P extends string> = Record<string, string>; // fix me',
      '',
      'export function matchRoute<P extends string>(pattern: P, path: string): ParamsOf<P> | null {',
      '  // your code here',
      '  return null;',
      '}',
    ),
    solution: L(
      'type ParamNames<P extends string> =',
      '  P extends `${string}:${infer Name}/${infer Rest}` ? Name | ParamNames<Rest>',
      '  : P extends `${string}:${infer Name}` ? Name',
      '  : never;',
      'export type ParamsOf<P extends string> = { [K in ParamNames<P>]: string };',
      '',
      'export function matchRoute<P extends string>(pattern: P, path: string): ParamsOf<P> | null {',
      "  const want = pattern.split('/');",
      "  const got = path.split('/');",
      '  if (want.length !== got.length) return null;',
      '  const params: Record<string, string> = {};',
      '  for (let i = 0; i < want.length; i++) {',
      "    if (want[i].startsWith(':')) params[want[i].slice(1)] = decodeURIComponent(got[i]);",
      '    else if (want[i] !== got[i]) return null;',
      '  }',
      '  return params as unknown as ParamsOf<P>;',
      '}',
    ),
    cases: [
      { args: ['/users/:id', '/users/42'], expect: { id: '42' } },
      { args: ['/users/:id/posts/:postId', '/users/7/posts/9'], expect: { id: '7', postId: '9' } },
      { args: ['/users/:id', '/users'], expect: null, label: 'too few segments' },
      { args: ['/users/:id', '/users/1/extra'], expect: null, label: 'too many segments' },
      { args: ['/users/:id', '/teams/1'], expect: null, label: 'a fixed segment differs' },
      { args: ['/files/:name', '/files/a%20b'], expect: { name: 'a b' }, label: 'captured segments are decoded' },
      { args: ['/health', '/health'], expect: {}, label: 'no parameters' },
      { args: ['users/:id', 'teams/5'], expect: null, label: 'the first segment is compared too' },
    ],
    typeTests: types(
      "import { matchRoute, type ParamsOf } from './solution';",
      "type T1 = Expect<Equal<ParamsOf<'/users/:id/posts/:postId'>, { id: string; postId: string }>>;",
      "type T2 = Expect<Equal<ParamsOf<'/health'>, {}>>;",
      "const m = matchRoute('/a/:x', '/a/1');",
      'if (m) {',
      '  const x: string = m.x;',
      '  // @ts-expect-error: the pattern has no :y',
      '  m.y;',
      '}',
    ),
    hints: ['For the type, recurse: a template pattern with `:${infer Name}/${infer Rest}` gives one name and the rest of the path.', 'At runtime, compare segment counts first, then walk both arrays together.'],
    explanation: 'The recursive template literal type extracts every parameter name, so callers get `m.id` with autocomplete and a compile error for `m.y`. The runtime must still enforce the same contract: equal segment counts (otherwise `/users/1/extra` matches), equal fixed segments, and decoded captures. Typed routers in real frameworks work the same way.',
    skills: ['generics', 'http-semantics'],
  }),
  fnEx({
    slug: 'parse-px',
    title: 'Pixel strings',
    language: 'ts',
    prompt: [
      'Export `type Px`, the template literal type for any number followed by `px`, and two functions:',
      '',
      '- `px(n: number): Px` returns `n` followed by `px` (`px(12)` is `"12px"`).',
      '- `parsePx(value: string): number | null` returns the number for a string made of an optional `-`, digits with an optional decimal part, and `px` (no spaces, nothing else). Anything else returns `null`.',
      '',
      'The tests call `parsePx`; the type-level checks use `Px` and `px`.',
    ].join('\n'),
    fn: 'parsePx',
    starter: L(
      'export type Px = string; // fix me',
      'export function px(n: number): Px {',
      '  return n + "px";',
      '}',
      'export function parsePx(value: string): number | null {',
      '  // your code here',
      '  return null;',
      '}',
    ),
    solution: L(
      'export type Px = `${number}px`;',
      'export function px(n: number): Px {',
      '  return `${n}px`;',
      '}',
      'export function parsePx(value: string): number | null {',
      '  const match = /^(-?\\d+(?:\\.\\d+)?)px$/.exec(value);',
      '  return match ? Number(match[1]) : null;',
      '}',
    ),
    cases: [
      { args: ['12px'], expect: 12 },
      { args: ['-3.5px'], expect: -3.5 },
      { args: ['12'], expect: null, label: 'a unit is required' },
      { args: ['12em'], expect: null, label: 'other units are rejected' },
      { args: ['12 px'], expect: null, label: 'no spaces' },
      { args: ['margin: 4px'], expect: null, label: 'nothing before the number' },
      { args: ['0px'], expect: 0, label: 'zero' },
    ],
    typeTests: types(
      "import { px, type Px } from './solution';",
      "const a: Px = '10px';",
      '// @ts-expect-error: not a pixel value',
      "const b: Px = '10em';",
      'type T1 = Expect<Equal<ReturnType<typeof px>, Px>>;',
    ),
    hints: ['Anchor the pattern at both ends: `^...$`.', '`parseFloat(\'12\')` and `parseFloat(\'12em\')` both return 12, so a parse alone is not a check.'],
    explanation: 'The `Px` type stops a typo like `\'10em\'` in code you write, but strings that arrive at runtime (CSS from a config, a form) still need parsing. An anchored regex is the runtime twin of the template literal type; `parseFloat` alone accepts trailing garbage.',
    skills: ['regex-basics', 'crud-validation'],
  }),
  outputEx({
    slug: 'out-handler-names',
    language: 'ts',
    prompt: 'What does this print?',
    code: code`
      const events = ['click', 'focus'] as const;
      type EventName = \`on\${Capitalize<(typeof events)[number]>}\`;
      const names: EventName[] = events.map((e) => \`on\${e[0].toUpperCase()}\${e.slice(1)}\` as EventName);
      console.log(names.join(','));
      console.log(typeof names[0]);
    `,
    hints: ['The type is erased; only the `map` runs.'],
    explanation: 'The runtime `map` builds `onClick` and `onFocus`. The `EventName` type disappears at compile time, so `typeof` sees a plain `string`. Template literal types describe strings; they never create a new runtime kind of value.',
  }),
  spotEx({
    slug: 'spot-route-decode',
    prompt: 'Requests to `/files/my%20report` load the file named `my%20report` and get a 404, though `my report` exists. Which line is wrong?',
    code: code`
      export function matchRoute(pattern, path) {
        const want = pattern.split('/');
        const got = path.split('/');
        if (want.length !== got.length) return null;
        const params = {};
        for (let i = 0; i < want.length; i++) {
          if (want[i].startsWith(':')) params[want[i].slice(1)] = got[i];
          else if (want[i] !== got[i]) return null;
        }
        return params;
      }
    `,
    bugLines: [7],
    hints: ['How is a space written in a URL path?'],
    explanation: 'URL paths are percent-encoded, so a space arrives as `%20`. The capture must be `decodeURIComponent(got[i])`. Decoding the whole path before splitting would be a different bug: an encoded `%2F` would then split into two segments.',
    skills: ['http-semantics'],
  }),
]);

export default module_(M, 'Types as Programs', [conditional, mapped, templates]);
