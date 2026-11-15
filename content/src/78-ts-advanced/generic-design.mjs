import { lesson, module_, codeEx, fnEx, quiz, outputEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { typedFlashcard } from '../_formats.mjs';
import { ref, t, has, types } from './_local.mjs';

const M = 'generic-design';
const L = (...lines) => lines.join('\n');

// ---------------------------------------------------------------- Lesson 1: inference control
const inference = lesson('inference-control', 'Steering Inference: const, NoInfer and Defaults', `
## Where does T come from?

A generic function's type parameters are **inferred** from its arguments. Most of the time that is what you want; sometimes the inferred type is too wide, or inferred from the wrong argument.

### const type parameters keep literals

~~~ts
function enumOf<const T extends readonly string[]>(values: T) {
  return { values, is: (x: unknown): x is T[number] => typeof x === 'string' && values.includes(x) };
}
const Color = enumOf(['red', 'green']);
type Color = (typeof Color.values)[number];   // 'red' | 'green'
~~~

Without \`const\`, the array literal would be inferred as \`string[]\` and \`Color\` would be just \`string\`. The \`const\` modifier asks the compiler to infer the arguments as if the caller had written \`as const\`.

### NoInfer blocks a parameter from being an inference site

~~~ts
function withDefault<T>(value: T | undefined, fallback: NoInfer<T>): T {
  return value === undefined ? fallback : value;
}
declare const size: 'sm' | 'md' | undefined;
withDefault(size, 'lg');   // error: 'lg' is not 'sm' | 'md'
~~~

Walk through it: \`T\` is inferred only from \`value\` (\`'sm' | 'md'\`). Without \`NoInfer\` (TypeScript 5.4+), the compiler would also infer from \`fallback\`, widen \`T\` to \`'sm' | 'md' | 'lg'\`, and accept the typo.

### Common mistakes

- \`value || fallback\` for defaults: \`0\`, \`''\` and \`false\` are replaced. Use \`??\` or an explicit \`undefined\` check.
- Writing explicit type arguments everywhere instead of shaping the signature so inference does the right thing.
- \`indexOf(x) > 0\` as a membership test: the first item is at index 0.
`, [
  quiz({
    slug: 'quiz-const-param',
    prompt: 'With `function tuple<const T extends readonly unknown[]>(xs: T): T`, what is the type of `tuple([1, \'a\'])`?',
    options: ["`readonly [1, 'a']`", '`(string | number)[]`', '`[number, string]`', '`unknown[]`'],
    answer: 0,
    hints: ['A `const` type parameter infers as if the argument had `as const`.'],
    explanation: 'The `const` modifier makes inference keep literal types and readonly tuples, giving `readonly [1, \'a\']`. Without it, the array literal widens to `(string | number)[]`.',
    skills: ['generics'],
  }),
  codeEx({
    slug: 'enum-of',
    title: 'A typed enum from a list of strings',
    language: 'ts',
    prompt: [
      'Export `function enumOf<const T extends readonly string[]>(values: T)` returning `{ values, is }`. It takes the members as **one array**, as in `enumOf([\'red\', \'green\'])`:',
      '',
      '- `values` is the argument list as given.',
      '- `is(x: unknown): x is T[number]` is true only for a string that is one of the values (including the first one).',
      '',
      "`(typeof enumOf(['red', 'green']).values)[number]` must be exactly `'red' | 'green'`.",
    ].join('\n'),
    starter: L(
      'export function enumOf<T extends readonly string[]>(values: T) {',
      '  return { values, is: (x: unknown): x is T[number] => false };',
      '}',
    ),
    solution: L(
      'export function enumOf<const T extends readonly string[]>(values: T) {',
      '  return {',
      '    values,',
      "    is: (x: unknown): x is T[number] => typeof x === 'string' && values.includes(x),",
      '  };',
      '}',
    ),
    tests: [
      t('keeps the values in order', has('enumOf') + "assert.deepStrictEqual([...mod.enumOf(['red', 'green']).values], ['red', 'green']);"),
      t('is() accepts every member, including the first', "const Color = mod.enumOf(['red', 'green', 'blue']);\nfor (const c of ['red', 'green', 'blue']) assert.equal(Color.is(c), true, c);"),
      t('is() rejects other values', "const Color = mod.enumOf(['red', 'green']);\nfor (const x of ['Red', 'yellow', '', 1, null, ['red']]) assert.equal(Color.is(x), false, String(x));"),
    ],
    typeTests: types(
      "import { enumOf } from './solution';",
      "const Color = enumOf(['red', 'green']);",
      'type C = (typeof Color.values)[number];',
      "type T1 = Expect<Equal<C, 'red' | 'green'>>;",
      'declare const x: unknown;',
      "if (Color.is(x)) { const c: 'red' | 'green' = x; }",
    ),
    hints: ['Add the `const` modifier before `T` in the type parameter list.', 'Use `values.includes(x)` after a `typeof x === \'string\'` check; `indexOf(x) > 0` misses the first value.'],
    explanation: 'The `const` type parameter keeps the literal tuple `readonly [\'red\', \'green\']`, so `T[number]` is the union of members rather than `string`, and the `is` predicate narrows `unknown` to it. The runtime check needs `typeof` first because `includes` on a `readonly string[]` only accepts strings.',
    skills: ['generics', 'type-narrowing'],
  }),
  codeEx({
    slug: 'with-default',
    title: 'Defaults with NoInfer',
    language: 'ts',
    prompt: [
      'Export `function withDefault<T>(value: T | undefined, fallback: NoInfer<T>): T`. It returns `fallback` only when `value` is `undefined`; every other value (including `0`, `\'\'`, `false` and `null`) is returned as is.',
      '',
      "The type-level checks require that `fallback` cannot widen `T`: `withDefault(size, 'lg')` must not compile when `size` is `'sm' | 'md' | undefined`.",
    ].join('\n'),
    starter: L(
      'export function withDefault<T>(value: T | undefined, fallback: T): T {',
      '  return value || fallback;',
      '}',
    ),
    solution: L(
      'export function withDefault<T>(value: T | undefined, fallback: NoInfer<T>): T {',
      '  return value === undefined ? fallback : value;',
      '}',
    ),
    tests: [
      t('undefined takes the fallback', has('withDefault') + "assert.equal(mod.withDefault(undefined, 5), 5);\nassert.equal(mod.withDefault('md', 'sm'), 'md');"),
      t('zero and the empty string are values', "assert.equal(mod.withDefault(0, 5), 0);\nassert.equal(mod.withDefault('', 'x'), '');"),
      t('false is a value', 'assert.equal(mod.withDefault(false, true), false);'),
      t('null is not undefined', 'assert.equal(mod.withDefault(null, 1), null);'),
    ],
    typeTests: types(
      "import { withDefault } from './solution';",
      "declare const size: 'sm' | 'md' | undefined;",
      "const s = withDefault(size, 'sm');",
      "type T1 = Expect<Equal<typeof s, 'sm' | 'md'>>;",
      '// @ts-expect-error: lg is not one of the sizes',
      "withDefault(size, 'lg');",
    ),
    hints: ['`||` replaces every falsy value. Compare with `undefined` explicitly.', 'Wrap the fallback parameter type in `NoInfer<T>` so it is not an inference site.'],
    explanation: '`NoInfer<T>` makes the compiler infer `T` from `value` alone, so a fallback outside the union is a type error instead of silently widening the type. At runtime, `value === undefined` keeps `0`, `\'\'`, `false` and `null`, which `||` would all replace.',
    skills: ['generics'],
  }),
  fillEx({
    slug: 'fill-const-noinfer',
    prompt: 'Complete both signatures: keep literal types for `values`, and stop `fallback` from widening `T`.',
    template: 'function enumOf<___ T extends readonly string[]>(values: T) { /* ... */ }\nfunction withDefault<T>(value: T | undefined, fallback: ___<T>): T { /* ... */ }',
    blanks: [['const'], ['NoInfer']],
    hints: ['One modifier goes before the type parameter; one built-in type wraps the parameter type.'],
    explanation: '`const` on a type parameter keeps literals; `NoInfer<T>` (TypeScript 5.4+) removes a parameter from inference.',
  }),
]);

// ---------------------------------------------------------------- Lesson 2: overloads and variance
const variance = lesson('overloads-and-variance', 'Overloads and Variance', `
## One function, several precise signatures

When the return type depends on the argument's type, **overloads** list each case for callers, followed by one implementation signature that covers them all:

~~~ts
function parse(input: string): number;
function parse(input: string[]): number[];
function parse(input: string | string[]): number | number[] {
  return Array.isArray(input) ? input.map(toNumber) : toNumber(input);
}
const a = parse('1');      // number
const b = parse(['1']);    // number[]
~~~

Callers only see the overloads, never the implementation signature. A single signature \`(input: string | string[]): number | number[]\` would force every caller to narrow the result. (A conditional return type is the alternative when the cases follow a pattern.)

### Variance: when is a Box<Dog> a Box<Animal>?

- **Read-only positions are covariant.** A \`readonly Dog[]\` can be used where a \`readonly Animal[]\` is expected: everything you read out is an Animal.
- **Parameters are contravariant.** A \`(a: Animal) => void\` handler can be used where a \`(d: Dog) => void\` is expected: it can handle any dog.
- **Mutable arrays are unsound.** TypeScript lets you pass a \`Dog[]\` where an \`Animal[]\` is expected, and then \`push(cat)\` puts a cat in the dog list. Accept \`readonly Animal[]\` when a function only reads.

### Worked example

~~~ts
function addCat(pets: Animal[]) { pets.push(new Cat()); }
const dogs: Dog[] = [new Dog()];
addCat(dogs);           // compiles
dogs[1].bark();         // crashes at runtime: a Cat has no bark
~~~

Changing the parameter to \`readonly Animal[]\` turns the \`push\` into a compile error, which is where the bug really is.

### Common mistakes

- Putting the implementation signature first and expecting callers to see it.
- Overloads that disagree with the implementation (the compiler checks they are compatible, not that the logic matches).
- \`parseInt\` for decimal strings: \`parseInt('1.5')\` is \`1\`.
`, [
  quiz({
    slug: 'quiz-covariance',
    prompt: 'A function needs to read a list of animals and never changes it. Which parameter type accepts a `Dog[]` safely?',
    options: ['`readonly Animal[]`', '`Animal[]`', '`Dog[] | Cat[]`', '`unknown[]`'],
    answer: 0,
    hints: ['Which type stops the function from pushing a Cat into the dog list?'],
    explanation: '`readonly Animal[]` accepts a `Dog[]` (reading is covariant) and stops the function from mutating it. `Animal[]` also accepts it, but then a `push` of a Cat compiles and corrupts the caller\'s array.',
    skills: ['generics'],
  }),
  quiz({
    slug: 'quiz-contravariance',
    prompt: 'An API expects `onDog: (d: Dog) => void`. Which handler can be passed safely under `strictFunctionTypes`?',
    options: ['`(a: Animal) => void`', '`(p: Puppy) => void`', '`(c: Cat) => void`', '`(d: Dog, extra: string) => void`'],
    answer: 0,
    hints: ['The API will call your handler with any Dog.'],
    explanation: 'A handler that accepts any Animal can certainly handle a Dog: parameters are contravariant. A Puppy-only handler might receive an old dog, a Cat handler is unrelated, and a required second parameter would never be supplied.',
    skills: ['generics'],
  }),
  fillEx({
    slug: 'fill-overloads',
    prompt: 'Complete the overloads so `parse(\'1\')` is a `number` and `parse([\'1\'])` is a `number[]`.',
    template: 'export function parse(input: string): ___;\nexport function parse(input: string[]): ___;\nexport function parse(input: string | string[]): number | number[] { /* ... */ }',
    blanks: [['number'], ['number[]', 'Array<number>']],
    hints: ['Each overload states the return type for its own argument type.'],
    explanation: 'Callers see only the overload signatures, so each call gets the precise return type; the implementation signature covers both.',
    skills: ['generics'],
  }),
  fillEx({
    slug: 'fill-readonly-param',
    prompt: 'Make the parameter accept a `Dog[]` safely while forbidding `push` inside the function.',
    template: 'function names(pets: ___ Animal[]): string[] {\n  return pets.map((p) => p.name);\n}',
    blanks: [['readonly']],
    hints: ['One modifier makes an array type read-only.'],
    explanation: '`readonly Animal[]` is safely covariant: a `Dog[]` can be passed, and the function cannot add a Cat to it.',
    skills: ['immutability'],
  }),
  codeEx({
    slug: 'parse-overloads',
    title: 'Overloaded parse',
    language: 'ts',
    prompt: [
      'Export an overloaded `parse`:',
      '',
      '- `parse(input: string): number` and `parse(input: string[]): number[]`.',
      '- Each string is converted with `Number`, after trimming; an empty string, or one that converts to `NaN`, throws a `RangeError` naming the bad text.',
      '- Decimals are kept (`\'1.5\'` is `1.5`).',
      '',
      'The type-level checks require `parse(\'1\')` to be `number` and `parse([\'1\'])` to be `number[]`.',
    ].join('\n'),
    starter: L(
      'export function parse(input: string | string[]): number | number[] {',
      '  // your code here',
      '  return 0;',
      '}',
    ),
    solution: L(
      'function toNumber(text: string): number {',
      '  const trimmed = text.trim();',
      '  const n = Number(trimmed);',
      "  if (trimmed === '' || Number.isNaN(n)) throw new RangeError('not a number: ' + JSON.stringify(text));",
      '  return n;',
      '}',
      '',
      'export function parse(input: string): number;',
      'export function parse(input: string[]): number[];',
      'export function parse(input: string | string[]): number | number[] {',
      '  return Array.isArray(input) ? input.map(toNumber) : toNumber(input);',
      '}',
    ),
    tests: [
      t('a string gives a number', has('parse') + "assert.equal(mod.parse('42'), 42);\nassert.equal(mod.parse(' 7 '), 7);"),
      t('decimals are kept', "assert.equal(mod.parse('1.5'), 1.5);"),
      t('an array gives an array', "assert.deepStrictEqual(mod.parse(['1', '2.5', '-3']), [1, 2.5, -3]);"),
      t('bad text throws RangeError', "for (const bad of ['', '   ', 'abc', '12px']) assert.throws(() => mod.parse(bad), RangeError, JSON.stringify(bad));\nassert.throws(() => mod.parse(['1', 'x']), RangeError);"),
    ],
    typeTests: types(
      "import { parse } from './solution';",
      "const a = parse('1');",
      "const b = parse(['1']);",
      'type T1 = Expect<Equal<typeof a, number>>;',
      'type T2 = Expect<Equal<typeof b, number[]>>;',
    ),
    hints: ['Write the two overload signatures first, then the implementation signature `(input: string | string[]): number | number[]`.', '`Number(\'\')` is `0`, so test for an empty string separately; `parseInt` drops decimals and accepts `12px`.'],
    explanation: 'With overloads, each call site gets the precise return type; the single union signature in the starter would make callers write `as number`. At runtime, `Number` rejects trailing junk that `parseInt` accepts, but turns `\'\'` into `0`, so the empty check is needed.',
    skills: ['generics', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-unsound-array',
    prompt: '`const dogs: Dog[] = loadDogs(); adopt(dogs); dogs.forEach((d) => d.bark());` crashes with "d.bark is not a function". Which line lets the bug compile?',
    code: code`
      class Animal { name = 'animal'; }
      class Dog extends Animal { bark() { return 'woof'; } }
      class Cat extends Animal { meow() { return 'meow'; } }

      function adopt(pets: Animal[]) {
        pets.push(new Cat());
      }
    `,
    bugLines: [5],
    hints: ['Which parameter type would make the `push` a compile error?'],
    explanation: 'Mutable arrays are covariant in TypeScript (for convenience), which is unsound: `adopt` receives the caller\'s `Dog[]` as `Animal[]` and pushes a Cat. Declaring `pets: readonly Animal[]` makes the `push` a compile error; if adopting must add, return a new array instead.',
  }),
  matchEx({
    slug: 'match-variance',
    prompt: 'Match each situation with the variance rule that applies.',
    pairs: [
      ['Passing `readonly Dog[]` as `readonly Animal[]`', 'covariant: safe'],
      ['Passing `(a: Animal) => void` as `(d: Dog) => void`', 'contravariant: safe'],
      ['Passing `Dog[]` as `Animal[]` and pushing a Cat', 'allowed but unsound'],
      ['Passing `(p: Puppy) => void` as `(d: Dog) => void`', 'rejected with strictFunctionTypes'],
    ],
    hints: ['Ask what the receiver can do with the value: read it, call it, or write to it.'],
    explanation: 'Reading is covariant, calling (parameters) is contravariant, and mutable arrays are the famous unsound exception TypeScript allows for convenience.',
  }),
]);

// ---------------------------------------------------------------- Lesson 3: typed builders
const builders = lesson('typed-builders', 'A Typed, Immutable Query Builder', `
## Builders whose types follow the calls

Query builders (Kysely, Drizzle, Prisma's client) make column names and result shapes type-checked. The core trick fits in a few lines: each call returns a builder whose type records what the call did.

~~~ts
type Builder<Row> = {
  where<K extends keyof Row>(key: K, value: Row[K]): Builder<Row>;
  orderBy(key: keyof Row, dir?: 'asc' | 'desc'): Builder<Row>;
  select<K extends keyof Row>(...keys: K[]): Pick<Row, K>[];
};

const rows = from(users).where('active', true).orderBy('name').select('id', 'name');
// rows: Pick<User, 'id' | 'name'>[]
~~~

\`where<K extends keyof Row>(key: K, value: Row[K])\` rejects an unknown column and a value of the wrong type; \`select\` returns \`Pick<Row, K>\`, so reading a column you did not select is a compile error.

### Immutability

Each call should return a **new** builder and leave the old one unchanged, so a base query can be shared:

~~~ts
const active = from(users).where('active', true);
const admins = active.where('role', 'admin');   // active is unchanged
~~~

Implement that by passing a new filters array (\`[...filters, f]\`) to the next builder, never \`filters.push(f)\`. Sorting must copy too (\`toSorted\` or \`[...rows].sort\`), because \`Array.prototype.sort\` sorts in place.

### Common mistakes

- Pushing into a shared filters array, so \`admins\` silently changes \`active\`.
- Sorting the caller's input array in place.
- Returning whole rows from \`select\`, so the type says \`Pick\` but the objects carry every column.
`, [
  quiz({
    slug: 'quiz-builder-shared',
    prompt: '`const active = from(users).where(\'active\', true); const admins = active.where(\'role\', \'admin\');` Then `active.select(\'id\')` returns only admins. What is the likely bug?',
    options: [
      '`where` pushes into a filters array the builders share',
      '`select` forgets to apply the filters of the builder',
      '`from` copies the users array before filtering it',
      '`where` compares values with `===` instead of `==`',
    ],
    answer: 0,
    hints: ['Which mutation would make one builder see another builder\'s filter?'],
    explanation: 'If `where` pushes into a shared array instead of creating `[...filters, f]`, every builder derived from the same base sees every filter. Copying is cheap and makes base queries safe to reuse.',
    skills: ['immutability'],
  }),
  codeEx({
    slug: 'query-builder',
    title: 'from(rows).where().orderBy().select()',
    difficulty: 3,
    language: 'ts',
    prompt: [
      'Export `function from<Row extends object>(rows: readonly Row[]): Builder<Row>` and the `Builder` type:',
      '',
      '- `where(key, value)` keeps rows whose `row[key] === value`; several `where` calls combine with AND.',
      "- `orderBy(key, dir = 'asc')` sorts by that column (numbers or strings with `<`); a stable sort, so equal rows keep their input order. The last `orderBy` wins.",
      '- `select(...keys)` returns new objects with only those keys, in the current order.',
      '- Every call returns a **new** builder; earlier builders and the input array are never changed (the tests freeze the input).',
      '- Unknown columns, and `where` values of the wrong type, must not compile.',
    ].join('\n'),
    starter: L(
      'export type Builder<Row> = {',
      '  where(key: string, value: unknown): Builder<Row>;',
      "  orderBy(key: string, dir?: 'asc' | 'desc'): Builder<Row>;",
      '  select(...keys: string[]): Partial<Row>[];',
      '};',
      'export function from<Row extends object>(rows: readonly Row[]): Builder<Row> {',
      '  throw new Error(\'not implemented\');',
      '}',
    ),
    solution: L(
      'export type Builder<Row> = {',
      '  where<K extends keyof Row>(key: K, value: Row[K]): Builder<Row>;',
      "  orderBy(key: keyof Row, dir?: 'asc' | 'desc'): Builder<Row>;",
      '  select<K extends keyof Row>(...keys: K[]): Pick<Row, K>[];',
      '};',
      '',
      "type Order<Row> = { key: keyof Row; dir: 'asc' | 'desc' } | null;",
      '',
      'function compare(x: unknown, y: unknown): number {',
      "  if (typeof x === 'number' && typeof y === 'number') return x - y;",
      '  const a = String(x), b = String(y);',
      '  return a < b ? -1 : a > b ? 1 : 0;',
      '}',
      '',
      'function make<Row extends object>(rows: readonly Row[], filters: ((row: Row) => boolean)[], order: Order<Row>): Builder<Row> {',
      '  return {',
      '    where(key, value) {',
      '      return make(rows, [...filters, (row) => row[key] === value], order);',
      '    },',
      "    orderBy(key, dir = 'asc') {",
      '      return make(rows, filters, { key, dir });',
      '    },',
      '    select(...keys) {',
      '      let out = rows.filter((row) => filters.every((f) => f(row)));',
      '      if (order) {',
      '        const { key, dir } = order;',
      "        const sign = dir === 'asc' ? 1 : -1;",
      '        out = [...out].sort((a, b) => sign * compare(a[key], b[key]));',
      '      }',
      '      return out.map((row) => {',
      '        const picked = {} as Pick<Row, (typeof keys)[number]>;',
      '        for (const k of keys) picked[k] = row[k];',
      '        return picked;',
      '      });',
      '    },',
      '  };',
      '}',
      '',
      'export function from<Row extends object>(rows: readonly Row[]): Builder<Row> {',
      '  return make(rows, [], null);',
      '}',
    ),
    tests: [
      t('where combines with AND and select picks keys', has('from') + "const users = Object.freeze([{ id: 1, name: 'b', role: 'admin', active: true }, { id: 2, name: 'a', role: 'user', active: true }, { id: 3, name: 'c', role: 'admin', active: false }].map(Object.freeze));\nassert.deepStrictEqual(mod.from(users).where('active', true).where('role', 'admin').select('id', 'name'), [{ id: 1, name: 'b' }]);"),
      t('builders are immutable', "const users = Object.freeze([{ id: 1, role: 'admin', active: true }, { id: 2, role: 'user', active: true }].map(Object.freeze));\nconst active = mod.from(users).where('active', true);\nconst admins = active.where('role', 'admin');\nassert.deepStrictEqual(admins.select('id'), [{ id: 1 }]);\nassert.deepStrictEqual(active.select('id'), [{ id: 1 }, { id: 2 }], 'the base builder changed');"),
      t('orderBy sorts a copy, stable, last call wins', "const rows = Object.freeze([{ id: 1, n: 2 }, { id: 2, n: 1 }, { id: 3, n: 2 }].map(Object.freeze));\nassert.deepStrictEqual(mod.from(rows).orderBy('n').select('id'), [{ id: 2 }, { id: 1 }, { id: 3 }]);\nassert.deepStrictEqual(mod.from(rows).orderBy('id').orderBy('n', 'desc').select('id'), [{ id: 1 }, { id: 3 }, { id: 2 }]);\nassert.deepStrictEqual(rows.map((r) => r.id), [1, 2, 3]);"),
      t('numbers sort numerically, strings alphabetically, ties stay stable', "const rows = Object.freeze([{ id: 1, n: 10, name: 'b' }, { id: 2, n: 9, name: 'a' }, { id: 3, n: 100, name: 'b' }, { id: 4, n: 9, name: 'c' }, { id: 5, n: 10, name: 'a' }].map(Object.freeze));\nassert.deepStrictEqual(mod.from(rows).orderBy('n').select('id'), [{ id: 2 }, { id: 4 }, { id: 1 }, { id: 5 }, { id: 3 }], 'numeric order: 9 before 10 before 100');\nassert.deepStrictEqual(mod.from(rows).orderBy('name').select('id'), [{ id: 2 }, { id: 5 }, { id: 1 }, { id: 3 }, { id: 4 }], 'string order, equal names keep input order');\nassert.deepStrictEqual(mod.from(rows).orderBy('name', 'desc').select('id'), [{ id: 4 }, { id: 1 }, { id: 3 }, { id: 2 }, { id: 5 }]);"),
      t('select returns new objects with only the keys', "const rows = Object.freeze([Object.freeze({ id: 1, secret: 'x' })]);\nconst [row] = mod.from(rows).select('id');\nassert.deepStrictEqual(row, { id: 1 });\nassert.notEqual(row, rows[0]);"),
    ],
    typeTests: types(
      "import { from } from './solution';",
      "const q = from([{ id: 1, name: 'a', active: true }]);",
      "const r = q.where('active', true).select('id');",
      "type T1 = Expect<Equal<typeof r, Pick<{ id: number; name: string; active: boolean }, 'id'>[]>>;",
      '// @ts-expect-error: wrong value type for the column',
      "q.where('active', 'yes');",
      '// @ts-expect-error: unknown column',
      "q.select('email');",
    ),
    hints: ['Keep the filters and the order in a closure; each method calls a `make(rows, filters, order)` helper with new values.', 'Sort a copy (`[...out].sort(...)`); `sort` is stable, and the comparator returns 0 for equal values.'],
    explanation: 'Passing `[...filters, f]` to a new builder is what makes base queries reusable; a shared `push` leaks filters between them. Sorting a copy protects the caller\'s (here frozen) array, and building fresh objects in `select` makes the `Pick` type true at runtime. The generics do the rest: `K extends keyof Row` with `Row[K]` checks columns and values, and `Pick<Row, K>` types the result.',
    skills: ['generics', 'immutability'],
  }),
  fnEx({
    slug: 'pick',
    title: 'A typed pick',
    language: 'ts',
    prompt: [
      'Export `function pick<T extends object, K extends keyof T>(obj: T, keys: readonly K[]): Pick<T, K>`: a new object with exactly the listed keys that `obj` has as own properties (`key in obj` is not enough: inherited keys are skipped). Values are copied as they are, including `0`, `\'\'`, `false` and `undefined`.',
    ].join('\n'),
    fn: 'pick',
    starter: L(
      'export function pick<T extends object, K extends keyof T>(obj: T, keys: readonly K[]): Pick<T, K> {',
      '  // your code here',
      '  return {} as Pick<T, K>;',
      '}',
    ),
    solution: L(
      'export function pick<T extends object, K extends keyof T>(obj: T, keys: readonly K[]): Pick<T, K> {',
      '  const out = {} as Pick<T, K>;',
      '  for (const key of keys) {',
      '    if (Object.prototype.hasOwnProperty.call(obj, key)) out[key] = obj[key];',
      '  }',
      '  return out;',
      '}',
    ),
    cases: [
      { args: [{ a: 1, b: 2, c: 3 }, ['a', 'c']], expect: { a: 1, c: 3 } },
      { args: [{ id: 7, name: 'x' }, ['name']], expect: { name: 'x' } },
      { args: [{ a: 1 }, []], expect: {}, label: 'no keys' },
      { args: [{ a: 0, b: 1 }, ['a']], expect: { a: 0 }, label: 'falsy values are copied' },
      { args: [{ a: false, b: '' }, ['a', 'b']], expect: { a: false, b: '' }, label: 'false and the empty string are copied' },
    ],
    check: (c, i) => (i === 0 ? "assert.deepStrictEqual(mod.pick(Object.create({ inherited: 1 }), ['inherited']), {}, 'inherited keys are skipped');" : ''),
    typeTests: types(
      "import { pick } from './solution';",
      "const p = pick({ a: 1, b: 'x' }, ['a']);",
      "type T1 = Expect<Equal<typeof p, Pick<{ a: number; b: string }, 'a'>>>;",
      '// @ts-expect-error: z is not a key',
      "pick({ a: 1 }, ['z']);",
    ),
    hints: ['Check own properties with `Object.prototype.hasOwnProperty.call(obj, key)`, not truthiness.', 'Start from `{} as Pick<T, K>` and assign `out[key] = obj[key]`.'],
    explanation: 'The type does the column checking (`K extends keyof T`) and describes the result (`Pick<T, K>`). The runtime must match it: copying only own keys keeps prototype properties out, and checking presence rather than truthiness keeps `0` and `false`. This is the `select` half of the query builder on its own.',
    skills: ['generics', 'immutability'],
    reviewOf: ref(M, 'typed-builders', 'query-builder'),
  }),
  outputEx({
    slug: 'out-sort-in-place',
    prompt: 'What does this print?',
    code: code`
      const rows = [{ id: 3 }, { id: 1 }, { id: 2 }];
      const sorted = rows.sort((a, b) => a.id - b.id);
      console.log(sorted.map((r) => r.id).join(','));
      console.log(rows.map((r) => r.id).join(','));
      console.log(sorted === rows);
    `,
    hints: ['Does `sort` return a new array?'],
    explanation: '`sort` sorts the array in place and returns the same array, so the caller\'s `rows` changes too and `sorted === rows` is `true`. A builder must sort a copy (`[...rows].sort(...)` or `rows.toSorted(...)`).',
    skills: ['immutability'],
  }),
  typedFlashcard({
    slug: 'card-pick',
    front: 'Which built-in utility type describes the result of `select(\'id\', \'name\')` over rows of type `User`?',
    back: "`Pick<User, 'id' | 'name'>`",
    accept: ["Pick<User, 'id' | 'name'>", 'Pick<User, "id" | "name">', 'Pick', "Pick<User,'id'|'name'>"],
    explanation: '`Pick<T, K>` keeps only the keys `K`, which is exactly the shape of a projection.',
  }),
]);

export default module_(M, 'Designing Generic APIs', [inference, variance, builders]);
