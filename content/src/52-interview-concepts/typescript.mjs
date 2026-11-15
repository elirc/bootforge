import { lesson, module_, quiz, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, writtenEx, code } from '../_lib.mjs';
import { drill, tested, ref } from './_kit.mjs';

const M = 'typescript';

// ---------------------------------------------------------------- Lesson 1

const tsTypes = lesson('ts-types', 'Types Interviewers Ask About', `
## TypeScript questions test judgment, not syntax

Interviewers rarely ask you to recite TypeScript syntax. They ask questions that reveal whether you use the type system to **prevent bugs** or just to silence the compiler:

- "What is the difference between \`any\` and \`unknown\`?"
- "When do you use \`interface\` vs \`type\`?"
- "What does structural typing mean?"
- "Write a typed \`pick\`." (This checks generics and \`keyof\`.)
- "How do you validate data from an API?" (This checks that you know types vanish at runtime.)

### Worked example: a typed \`pick\`

\`\`\`ts
function pick<T extends object, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> {
  const out = {} as Pick<T, K>;
  for (const key of keys) {
    if (key in obj) out[key] = obj[key];
  }
  return out;
}
const user = { id: 1, name: 'Ada', password: 'x' };
const safe = pick(user, ['id', 'name']); // type: { id: number; name: string }
\`\`\`

- \`T\` is inferred from the object you pass.
- \`K extends keyof T\` limits \`keys\` to real property names: \`pick(user, ['nmae'])\` fails to compile.
- \`Pick<T, K>\` is the built-in utility type for "only these keys", so callers get an exact result type.
- The \`as\` cast on line 2 is a small, local lie: the object starts empty and the loop fills it.

### Types disappear at runtime

TypeScript is erased when compiled. A \`User\` type annotation on \`await res.json()\` checks **nothing**. For untrusted data, accept \`unknown\` and narrow it with a **type guard** or a schema validator (libraries like zod build a runtime schema and infer the static type from it). This lesson's code runs as transpiled JavaScript, so the tests check runtime behavior; the type signatures are part of the answer an interviewer reads.

### Common mistakes

- Using \`any\` for "I don't know yet". \`unknown\` forces you to check before use; \`any\` silently turns checking off.
- Casting API data with \`as User\` and calling it validated.
- Believing \`interface\` and \`type\` differ in power for everyday object shapes. They mostly don't; \`interface\` can be merged and extended, \`type\` can express unions and mapped types.
- Forgetting that structural typing means any object with the right shape fits, even one that was never declared as that type.
`, [
  flashcard({
    slug: 'card-any-unknown', title: 'any vs unknown',
    front: 'What is the difference between `any` and `unknown`?',
    back: 'Both accept any value. `any` also lets you do **anything** with it, with no checks. `unknown` lets you do **nothing** until you narrow it (with `typeof`, `instanceof`, a type guard, or validation).',
    explanation: '`unknown` is the safe type for data you have not checked yet, such as `JSON.parse` output or a caught error.',
  }),
  flashcard({
    slug: 'card-structural', title: 'Structural typing',
    front: 'What does it mean that TypeScript is *structurally* typed?',
    back: 'Compatibility is decided by **shape**, not by name. Any value with the required properties fits a type, even if it was never declared with that type.',
    explanation: 'This is why a plain object literal can be passed where an interface is expected, and why two differently named types with the same shape are interchangeable.',
  }),
  quiz({
    slug: 'quiz-runtime-check', title: 'What does the annotation check?',
    prompt: '```ts\ntype User = { id: number; email: string };\nconst user: User = await res.json();\n```\n\nThe server actually sends `{ "id": "7" }`. What happens?',
    options: ['Nothing at runtime; `user.id` is the string "7" and `user.email` is undefined', 'TypeScript throws a TypeError at runtime when the JSON does not match the `User` type', 'The compiler rejects the code', 'The id is converted to the number 7'],
    answer: 0,
    hints: ['Where do TypeScript types exist?'],
    explanation: 'Types are erased at compile time, and `res.json()` returns `any`, so the annotation is accepted and checks nothing. Validate untrusted data at runtime with a type guard or schema before trusting its type.',
    skills: ['type-narrowing'],
  }),
  matchEx({
    slug: 'match-utility-types', title: 'Utility types',
    pairs: [
      ['`Partial<T>`', 'Every property becomes optional'],
      ['`Pick<T, K>`', 'Keeps only the listed keys'],
      ['`Omit<T, K>`', 'Removes the listed keys'],
      ['`Record<K, V>`', 'An object type with keys K and values V'],
      ['`ReturnType<F>`', 'The type a function type returns'],
      ['`Readonly<T>`', 'Properties cannot be reassigned'],
    ],
    hints: ['`Pick` and `Omit` are opposites.'],
    explanation: 'Utility types derive new types from existing ones, so a change to `User` flows into `Partial<User>` for patch bodies or `Omit<User, "password">` for public responses automatically.',
  }),
  stepsEx({
    slug: 'worked-pick', title: 'Typing pick step by step',
    prompt: 'An interviewer asks you to write `pick(obj, keys)` so the result type contains exactly the chosen keys. Work through it.',
    steps: [
      { text: 'Start untyped: `function pick(obj, keys)`. The result type is unknown and typos in key names compile fine. We need the object\'s type, so add a type parameter: `pick<T>(obj: T, ...)`.',
        question: 'How should `keys` be typed so only real property names are allowed?',
        options: ['`keys: (keyof any)[]`, so any key is accepted', '`keys: K[]` with `K extends keyof T`', '`keys: T[]`'], answer: 1 },
      { text: '`keyof T` is the union of `T`\'s property names. A second type parameter `K extends keyof T` captures **which** keys this call uses, such as `"id" | "name"`.',
        question: 'What should the return type be?',
        options: ['`T`', '`Partial<T>`', '`Pick<T, K>`'], answer: 2 },
      { text: '`Pick<T, K>` is exactly "T with only the keys in K". `Partial<T>` would allow every key and make them optional, losing precision.',
        question: 'A key in `keys` is not actually present on the runtime object. What should the function do?',
        options: ['Skip it', 'Set it to `null`', 'Throw an error'], answer: 0 },
      { text: 'Final version:\n\n```ts\nfunction pick<T extends object, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> {\n  const out = {} as Pick<T, K>;\n  for (const key of keys) {\n    if (key in obj) out[key] = obj[key];\n  }\n  return out;\n}\n```\n\nSkipping absent keys matters for optional properties: the result should not gain an `undefined` value the input never had.' },
    ],
    hints: ['Each step tightens one part of the signature.'],
    explanation: 'Two type parameters, one constrained by the other, is the most common generic pattern in interviews. `K extends keyof T` turns typos into compile errors and lets the return type be exact.',
    skills: ['generics'],
  }),
  drill({
    slug: 'pick', title: 'A typed pick', language: 'ts',
    prompt: 'Export `pick<T extends object, K extends keyof T>(obj: T, keys: K[]): Pick<T, K>`. Return a new object with only the listed keys. Skip keys that are not present on `obj`. Do not modify `obj`.',
    fn: 'pick', starter: 'export function pick<T extends object, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> {\n  // your code here\n}\n',
    sol: code`
      export function pick<T extends object, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> {
        const out = {} as Pick<T, K>;
        for (const key of keys) {
          if (key in obj) out[key] = obj[key];
        }
        return out;
      }`,
    cases: [
      [[{ id: 1, name: 'Ada', password: 'x' }, ['id', 'name']], { id: 1, name: 'Ada' }],
      [[{ a: 1, b: 2 }, []], {}],
      [[{ a: 1 }, ['a', 'z']], { a: 1 }],
      [[{ a: null, b: false }, ['a', 'b']], { a: null, b: false }],
    ],
    hints: ["The return type `Pick<T, K>` already says which keys survive: start from an empty object typed `Pick<T, K>` and fill it, never touching `obj`.", 'Loop over `keys` and copy only keys that exist with `key in obj`.'],
    why: 'The `key in obj` check keeps absent optional keys out of the result, and copying into a fresh object leaves the input untouched. The generic signature is what makes the call site safe: a misspelled key is a compile error.',
    skills: ['generics'],
  }),
  tested({
    slug: 'bucket-by', title: 'Group items by a computed key', language: 'ts',
    prompt: 'Export `bucketBy<T, K extends PropertyKey>(items: T[], keyFn: (item: T) => K): Record<K, T[]>`. Return a plain object mapping each key to the items that produced it, in their original order.',
    fn: 'bucketBy', starter: 'export function bucketBy<T, K extends PropertyKey>(items: T[], keyFn: (item: T) => K): Record<K, T[]> {\n  // your code here\n}\n',
    sol: code`
      export function bucketBy<T, K extends PropertyKey>(items: T[], keyFn: (item: T) => K): Record<K, T[]> {
        const out = {} as Record<K, T[]>;
        for (const item of items) {
          const key = keyFn(item);
          if (!Object.prototype.hasOwnProperty.call(out, key)) out[key] = [];
          out[key].push(item);
        }
        return out;
      }`,
    tests: [
      ['groups by a string key in order', `const out = mod.bucketBy([{ n: 'a', t: 'x' }, { n: 'b', t: 'y' }, { n: 'c', t: 'x' }], (i) => i.t); assert.deepStrictEqual(out, { x: [{ n: 'a', t: 'x' }, { n: 'c', t: 'x' }], y: [{ n: 'b', t: 'y' }] });`],
      ['works with number keys', `assert.deepStrictEqual(mod.bucketBy(['hi', 'yo', 'hey'], (s) => s.length), { 2: ['hi', 'yo'], 3: ['hey'] });`],
      ['empty input gives an empty object', `assert.deepStrictEqual(mod.bucketBy([], (x) => x), {});`],
      ['keys named like Object methods are safe', `assert.deepStrictEqual(mod.bucketBy(['a', 'b'], (s) => (s === 'a' ? 'toString' : 'constructor')), { toString: ['a'], constructor: ['b'] });`],
    ],
    hints: ['Create the bucket the first time a key appears.', 'Use an own-property check, not `out[key]`, so keys like `toString` start empty.'],
    why: '`K extends PropertyKey` restricts keys to strings, numbers, or symbols, which are the only things an object key can be. The own-property check avoids a classic bug where `out["toString"]` already exists on the prototype and pushing onto it throws.',
    skills: ['generics', 'data-transformation'],
  }),
  tested({
    slug: 'deep-freeze', title: 'deepFreeze that survives cycles', language: 'ts',
    prompt: 'Export `deepFreeze<T>(value: T): Readonly<T>`. Freeze the value and every nested object or array with `Object.freeze`, then return the **same** reference. Skip values that are already frozen, which also makes circular structures safe.',
    fn: 'deepFreeze', starter: 'export function deepFreeze<T>(value: T): Readonly<T> {\n  // your code here\n}\n',
    sol: code`
      export function deepFreeze<T>(value: T): Readonly<T> {
        if (value === null || typeof value !== 'object' || Object.isFrozen(value)) return value;
        Object.freeze(value);
        for (const key of Object.keys(value)) {
          deepFreeze((value as Record<string, unknown>)[key]);
        }
        return value;
      }`,
    tests: [
      ['freezes nested objects and arrays', `const v = { a: { b: [1, { c: 2 }] } }; const out = mod.deepFreeze(v); assert.strictEqual(out, v); assert.ok(Object.isFrozen(v)); assert.ok(Object.isFrozen(v.a)); assert.ok(Object.isFrozen(v.a.b)); assert.ok(Object.isFrozen(v.a.b[1]));`],
      ['primitives pass through', `assert.equal(mod.deepFreeze(5), 5); assert.equal(mod.deepFreeze(null), null);`],
      ['circular structures terminate', `const v = { name: 'loop' }; v.self = v; v.list = [v]; mod.deepFreeze(v); assert.ok(Object.isFrozen(v.list));`],
      ['writes no longer change the value', `const v = mod.deepFreeze({ settings: { theme: 'dark' } }); try { v.settings.theme = 'light'; } catch {} assert.equal(v.settings.theme, 'dark');`],
    ],
    hints: ['`Object.freeze` is shallow, so recurse into each property.', 'Freeze before recursing, and return early for anything already frozen.'],
    why: 'Freezing the current object before visiting its children means a cycle leads back to an already-frozen object and stops. The `Readonly<T>` return type documents the intent at compile time, while `Object.freeze` enforces it at runtime, which is the difference interviewers want you to name.',
    skills: ['immutability', 'recursion'],
  }),
  fillEx({
    slug: 'fill-keyof', title: 'A safe property getter',
    prompt: 'Complete the signature so `getProp(user, "nmae")` is a compile error and the return type matches the property.',
    template: 'function getProp<T, K ___ keyof T>(obj: T, key: K): ___ {\n  return obj[key];\n}',
    blanks: [['extends'], ['T[K]']],
    hints: ['The constraint keyword for type parameters is the same one classes use.', 'An indexed access type looks up the type of one property.'],
    explanation: '`K extends keyof T` limits `key` to real property names, and the indexed access type `T[K]` gives the type of that property, so `getProp(user, "id")` returns `number`.',
    skills: ['generics'],
  }),
  tested({
    slug: 'schema', title: 'Challenge: a tiny runtime schema validator', difficulty: 3, language: 'ts', kind: 'object',
    prompt: [
      'Libraries such as zod pair a runtime check with an inferred static type. Build a tiny version. Export an object `s` with schema builders. Each schema has `parse(value, path = "value")`:',
      '- `s.string()`, `s.number()` (rejects `NaN`), and `s.boolean()` return the value if it has that type.',
      '- `s.array(item)` requires an array and parses each element; paths look like `value[2]`.',
      '- `s.object(shape)` requires a non-null, non-array object and returns a **new** object containing only the keys in `shape` (unknown keys are stripped); paths look like `value.user.name`. A key whose parsed result is `undefined` is left out.',
      '- `s.optional(inner)` accepts `undefined`, otherwise defers to `inner`.',
      '- On failure, throw an `Error` whose message is `"<path>: expected <kind>"`, where kind is `string`, `number`, `boolean`, `array`, or `object`.',
    ].join('\n'),
    fn: 's', starter: 'export const s = {\n  // string(), number(), boolean(), array(item), object(shape), optional(inner)\n};\n',
    sol: code`
      type Schema<T> = { parse(value: unknown, path?: string): T };

      function primitive<T>(kind: string, ok: (v: unknown) => boolean): Schema<T> {
        return {
          parse(value, path = 'value') {
            if (!ok(value)) throw new Error(path + ': expected ' + kind);
            return value as T;
          },
        };
      }

      export const s = {
        string: () => primitive<string>('string', (v) => typeof v === 'string'),
        number: () => primitive<number>('number', (v) => typeof v === 'number' && !Number.isNaN(v)),
        boolean: () => primitive<boolean>('boolean', (v) => typeof v === 'boolean'),
        array<T>(item: Schema<T>): Schema<T[]> {
          return {
            parse(value, path = 'value') {
              if (!Array.isArray(value)) throw new Error(path + ': expected array');
              return value.map((x, i) => item.parse(x, path + '[' + i + ']'));
            },
          };
        },
        object<S extends Record<string, Schema<unknown>>>(shape: S): Schema<{ [K in keyof S]: ReturnType<S[K]['parse']> }> {
          return {
            parse(value, path = 'value') {
              if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(path + ': expected object');
              const out: Record<string, unknown> = {};
              for (const key of Object.keys(shape)) {
                const parsed = shape[key].parse((value as Record<string, unknown>)[key], path + '.' + key);
                if (parsed !== undefined) out[key] = parsed;
              }
              return out as { [K in keyof S]: ReturnType<S[K]['parse']> };
            },
          };
        },
        optional<T>(inner: Schema<T>): Schema<T | undefined> {
          return { parse: (value, path = 'value') => (value === undefined ? undefined : inner.parse(value, path)) };
        },
      };`,
    pre: `const { s } = mod; const User = () => s.object({ id: s.number(), name: s.string(), tags: s.array(s.string()), admin: s.optional(s.boolean()) });`,
    tests: [
      ['parses valid data and strips unknown keys', `const out = User().parse({ id: 1, name: 'Ada', tags: ['x'], extra: true }); assert.deepStrictEqual(out, { id: 1, name: 'Ada', tags: ['x'] });`],
      ['optional fields are kept when present', `assert.deepStrictEqual(User().parse({ id: 2, name: 'Bo', tags: [], admin: false }), { id: 2, name: 'Bo', tags: [], admin: false });`],
      ['reports the path of a bad array element', `assert.throws(() => User().parse({ id: 1, name: 'Ada', tags: ['ok', 7] }), { message: 'value.tags[1]: expected string' });`],
      ['reports missing and wrong-type fields', `assert.throws(() => User().parse({ name: 'Ada', tags: [] }), { message: 'value.id: expected number' }); assert.throws(() => User().parse({ id: 1, name: 'A', tags: [], admin: 'yes' }), { message: 'value.admin: expected boolean' });`],
      ['rejects NaN, null and arrays where objects are expected', `assert.throws(() => s.number().parse(NaN), { message: 'value: expected number' }); assert.throws(() => User().parse(null), { message: 'value: expected object' }); assert.throws(() => User().parse([]), { message: 'value: expected object' });`],
      ['nested objects build dotted paths', `const Order = s.object({ customer: s.object({ email: s.string() }) }); assert.throws(() => Order.parse({ customer: { email: 5 } }), { message: 'value.customer.email: expected string' }); assert.deepStrictEqual(Order.parse({ customer: { email: 'a@b.c', x: 1 } }), { customer: { email: 'a@b.c' } });`],
    ],
    hints: ['Write one helper for the three primitive schemas.', 'Containers call their children\'s `parse` with an extended path.', 'For objects, loop over the keys of `shape`, not the keys of the value.'],
    why: 'Each schema is an object with a `parse` method, and containers compose child schemas by passing down an extended path, which is why the error points exactly at `value.tags[1]`. Looping over the shape\'s keys strips unknown fields, a real security property for request bodies. In TypeScript, the mapped return type of `object` is how such libraries infer a static type from the runtime schema.',
    skills: ['type-narrowing', 'crud-validation'],
  }),
  drill({
    slug: 'is-user', title: 'A user type guard', language: 'ts',
    prompt: 'Export `isUser(value: unknown): value is User`, where `type User = { id: number; email: string; roles?: string[] }`. Return `true` only when `value` is a non-null object whose `id` is an integer, whose `email` is a string containing `@`, and whose `roles`, if present, is an array of strings.',
    fn: 'isUser', starter: 'type User = { id: number; email: string; roles?: string[] };\n\nexport function isUser(value: unknown): value is User {\n  // your code here\n}\n',
    sol: code`
      type User = { id: number; email: string; roles?: string[] };

      export function isUser(value: unknown): value is User {
        if (typeof value !== 'object' || value === null) return false;
        const v = value as Record<string, unknown>;
        if (!Number.isInteger(v.id)) return false;
        if (typeof v.email !== 'string' || !v.email.includes('@')) return false;
        if (v.roles !== undefined && !(Array.isArray(v.roles) && v.roles.every((r) => typeof r === 'string'))) return false;
        return true;
      }`,
    cases: [
      [[{ id: 1, email: 'a@b.c' }], true],
      [[{ id: 1, email: 'a@b.c', roles: ['admin'] }], true],
      [[{ id: '1', email: 'a@b.c' }], false],
      [[{ id: 1.5, email: 'a@b.c' }], false],
      [[{ id: 1, email: 'nope' }], false],
      [[{ id: 1, email: 'a@b.c', roles: ['admin', 2] }], false],
      [[null], false],
      [['a@b.c'], false],
    ],
    hints: ['Rule out non-objects and `null` first.', 'After that, read properties through a `Record<string, unknown>` view and check each one.'],
    why: 'A type guard\'s return type `value is User` tells the compiler to narrow `value` wherever the function returns true, so the runtime checks inside must really prove the shape. This is the hand-written version of what the schema challenge generalizes: both turn `unknown` data into a trusted type.',
    skills: ['type-narrowing', 'crud-validation'],
    reviewOf: ref(M, 'ts-types', 'schema'),
  }),
  writtenEx({
    slug: 'explain-any-unknown-never', title: 'Explain any, unknown, and never', difficulty: 2,
    prompt: 'An interviewer asks: "Explain `any`, `unknown`, and `never`, and give a place you would use each one (or avoid it)." Write your spoken answer.',
    starter: 'any:\n\nunknown:\n\nnever:\n',
    solution: 'any turns type checking off for that value. You can call anything on it and assign it anywhere, so mistakes reach runtime. I avoid it, except briefly while migrating JavaScript, and I treat it as debt.\n\nunknown also accepts every value, but you cannot use it until you narrow it with typeof, instanceof, in, a type guard, or a schema. It is the right type for JSON.parse results, API responses, and caught errors (catch (err: unknown)).\n\nnever is the type with no values. A function that always throws returns never, and in a discriminated-union switch the default branch receives never once every case is handled. Assigning the value to a never variable there gives a compile error when someone adds a new case and forgets to handle it: an exhaustiveness check.',
    rubric: [
      { id: 'any', label: 'Explains that any disables checking and should be avoided or treated as temporary.' },
      { id: 'unknown', label: 'Explains that unknown accepts everything but requires narrowing before use, with an example such as API data or caught errors.' },
      { id: 'never', label: 'Explains never as the empty type, for functions that never return and for exhaustiveness checks.' },
      { id: 'contrast', label: 'Contrasts any and unknown directly (both accept anything; only unknown forces a check).' },
    ],
    hints: ['Think "top type that is unsafe", "top type that is safe", and "bottom type".'],
    explanation: 'This question checks whether you use TypeScript to catch bugs. The strongest answers tie each type to a concrete situation: unknown at trust boundaries and never for exhaustive switches.',
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const tsNarrowing = lesson('ts-narrowing', 'Narrowing, Unions & Typed APIs', `
## Making illegal states unrepresentable

The most valuable TypeScript pattern in real code, and a favorite interview topic, is the **discriminated union**: a union of object types that share one literal field (the *discriminant*), such as \`kind\` or \`status\`. Checking that field narrows the value to one member, and the compiler can prove every case is handled.

### Worked example

\`\`\`ts
type Shape =
  | { kind: 'circle'; radius: number }
  | { kind: 'rect'; width: number; height: number };

function assertNever(x: never): never {
  throw new Error('Unhandled shape: ' + JSON.stringify(x));
}

function area(s: Shape): number {
  switch (s.kind) {
    case 'circle': return Math.PI * s.radius ** 2; // s is the circle member here
    case 'rect': return s.width * s.height;        // s is the rect member here
    default: return assertNever(s);                // s is never: all cases handled
  }
}
\`\`\`

- Inside each \`case\`, TypeScript narrows \`s\`, so \`s.radius\` is only allowed in the circle branch.
- In \`default\`, nothing is left, so \`s\` has type \`never\`. If someone adds \`{ kind: 'triangle' }\` to \`Shape\`, the call to \`assertNever(s)\` stops compiling until the new case is handled.
- At runtime, \`assertNever\` throws if bad data slips through anyway.

### Other narrowing tools

- \`typeof x === 'string'\` for primitives; remember \`typeof null === 'object'\`.
- \`x instanceof Date\` for class instances.
- \`'email' in x\` to check for a property.
- **Result types** such as \`{ ok: true; value: T } | { ok: false; error: string }\` replace thrown errors for expected failures, and callers must check \`ok\` before reading \`value\`.
- **Typed event maps** such as \`{ login: { userId: string } }\` let an emitter type each event's payload: \`emit('login', { userId })\` is checked against the map.

### Common mistakes

- Using optional fields (\`radius?: number; width?: number\`) instead of a union, which allows impossible combinations.
- A \`default\` branch that quietly returns \`0\`, hiding unhandled cases forever.
- Narrowing with \`typeof x === 'object'\` and forgetting \`null\`.
- Reading \`result.value\` without checking \`result.ok\` first.
`, [
  flashcard({
    slug: 'card-discriminated-union', title: 'Discriminated unions',
    front: 'What is a discriminated union?',
    back: 'A union of object types that share a literal-typed field, such as `kind: "circle" | "rect"`. Checking that field narrows the value to exactly one member.',
    explanation: 'It models states that cannot coexist, such as `{ status: "error", message }` vs `{ status: "success", data }`, so impossible combinations cannot be written.',
  }),
  flashcard({
    slug: 'card-exhaustive', title: 'Exhaustiveness checks',
    front: 'How does `assertNever(x: never)` in a `default` branch catch bugs?',
    back: 'If every union member is handled, `x` is `never` in `default` and the call compiles. When a new member is added and not handled, `x` is that member, which is not assignable to `never`, so compilation fails.',
    explanation: 'It turns "someone forgot to update this switch" from a silent runtime bug into a compile error, and the function still throws at runtime for bad data.',
  }),
  quiz({
    slug: 'quiz-narrow-null', title: 'Narrowing with typeof',
    prompt: '```ts\nfunction size(x: string[] | null | string) {\n  if (typeof x === "object") return x.length;\n  return x.length;\n}\n```\n\nWhat is wrong with this function?',
    options: ['`typeof null` is "object", so `x` may be null in the first branch and `x.length` throws', 'Strings have no `length` property', '`typeof` cannot narrow union types', 'Nothing; it handles every case'],
    answer: 0,
    hints: ['List what `typeof` returns for each member of the union.'],
    explanation: 'Both arrays and `null` report `"object"`, so the first branch still includes `null` and strict TypeScript flags `x.length` as possibly null. Check `x === null` first, or use `Array.isArray(x)`.',
    skills: ['type-narrowing'],
  }),
  matchEx({
    slug: 'match-narrowing', title: 'Narrowing techniques',
    pairs: [
      ['`typeof x === "number"`', 'Separates primitive types'],
      ['`x instanceof Error`', 'Checks whether a class created the value'],
      ['`"retryAfter" in x`', 'Checks that an object has a property'],
      ['`switch (x.kind)`', 'Selects a member of a tagged union'],
      ['`function isUser(x: unknown): x is User`', 'A reusable custom type guard'],
    ],
    hints: ['Each technique answers a different question about the value.'],
    explanation: 'TypeScript understands all five checks and narrows the type inside the guarded branch. Choosing the right one depends on whether you have primitives, class instances, plain objects, or tagged unions.',
  }),
  tested({
    slug: 'area', title: 'Exhaustive area', language: 'ts',
    prompt: 'Export `area(shape: Shape): number` for `Shape = { kind: "circle"; radius } | { kind: "rect"; width; height } | { kind: "triangle"; base; height }`. Round the result to 2 decimal places. Use an `assertNever` default that throws `Error("Unhandled shape: <kind>")` for anything else.',
    fn: 'area', starter: 'type Shape =\n  | { kind: \'circle\'; radius: number }\n  | { kind: \'rect\'; width: number; height: number }\n  | { kind: \'triangle\'; base: number; height: number };\n\nexport function area(shape: Shape): number {\n  // your code here\n}\n',
    sol: code`
      type Shape =
        | { kind: 'circle'; radius: number }
        | { kind: 'rect'; width: number; height: number }
        | { kind: 'triangle'; base: number; height: number };

      function assertNever(x: never): never {
        throw new Error('Unhandled shape: ' + (x as { kind: string }).kind);
      }

      const round2 = (n: number) => Math.round(n * 100) / 100;

      export function area(shape: Shape): number {
        switch (shape.kind) {
          case 'circle': return round2(Math.PI * shape.radius ** 2);
          case 'rect': return round2(shape.width * shape.height);
          case 'triangle': return round2((shape.base * shape.height) / 2);
          default: return assertNever(shape);
        }
      }`,
    tests: [
      ['circle', `assert.equal(mod.area({ kind: 'circle', radius: 2 }), 12.57);`],
      ['rect and triangle', `assert.equal(mod.area({ kind: 'rect', width: 3, height: 4 }), 12); assert.equal(mod.area({ kind: 'triangle', base: 5, height: 3 }), 7.5);`],
      ['unknown kinds throw instead of returning a number', `assert.throws(() => mod.area({ kind: 'hexagon', side: 1 }), { message: 'Unhandled shape: hexagon' });`],
    ],
    hints: ['Switch on `shape.kind`.', 'The default branch should throw, never return a quiet default.'],
    why: 'Each `case` narrows `shape`, so only the fields of that member are reachable. The `assertNever` default does double duty: it is a compile-time exhaustiveness check and a runtime guard against data that does not match the type.',
    skills: ['discriminated-unions'],
  }),
  drill({
    slug: 'safe-parse-int', title: 'Return a Result instead of throwing', language: 'ts',
    prompt: 'Export `safeParseInt(text: string): Result<number>` where `Result<T> = { ok: true; value: T } | { ok: false; error: string }`. Trim the text. If it is an optional `-` followed by digits only, return `{ ok: true, value }`. Otherwise return `{ ok: false, error: \'not an integer: "<original text>"\' }`.',
    fn: 'safeParseInt', starter: 'type Result<T> = { ok: true; value: T } | { ok: false; error: string };\n\nexport function safeParseInt(text: string): Result<number> {\n  // your code here\n}\n',
    sol: code`
      type Result<T> = { ok: true; value: T } | { ok: false; error: string };

      export function safeParseInt(text: string): Result<number> {
        const t = text.trim();
        if (!/^-?\\d+$/.test(t)) return { ok: false, error: 'not an integer: "' + text + '"' };
        return { ok: true, value: Number(t) };
      }`,
    cases: [
      [['42'], { ok: true, value: 42 }],
      [['  -7 '], { ok: true, value: -7 }],
      [['12px'], { ok: false, error: 'not an integer: "12px"' }],
      [['3.5'], { ok: false, error: 'not an integer: "3.5"' }],
      [[''], { ok: false, error: 'not an integer: ""' }],
      [['-'], { ok: false, error: 'not an integer: "-"' }],
    ],
    hints: ['A regular expression like `^-?\\d+$` checks the whole string.', 'Return an object in both cases; do not throw.'],
    why: 'A Result type makes failure part of the return type, so a caller cannot read `value` without first checking `ok`. It suits expected failures like bad user input, while exceptions stay for truly unexpected problems. `Number` alone would accept `"3.5"` and `parseInt` would accept `"12px"`, so the regex enforces the contract.',
    skills: ['discriminated-unions', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-narrowing-null', title: 'A guard that lets null through',
    prompt: '`describe(null)` should return `"nothing"`, but it throws `TypeError: Cannot convert undefined or null to object`. Click the line that causes it.',
    code: code`
      function describe(value: unknown): string {
        if (typeof value === 'string') return 'text: ' + value;
        if (typeof value === 'object') {
          return 'keys: ' + Object.keys(value as object).join(',');
        }
        if (value === null || value === undefined) return 'nothing';
        return 'other';
      }`,
    bugLines: [3],
    hints: ['What does `typeof null` return?'],
    explanation: 'The error surfaces on line 4, but it is caused by line 3: `typeof null` is `"object"`, so `null` enters that branch. The guard should be `typeof value === "object" && value !== null`; the `as object` cast on line 4 only hid the problem from the compiler.',
    skills: ['debugging', 'type-narrowing'],
  }),
  tested({
    slug: 'parse-config', title: 'Narrow an unknown config', language: 'ts',
    prompt: [
      'Export `parseConfig(input: unknown): Config` where `Config = { port: number; host: string; debug: boolean }`.',
      '- If `input` is not a non-null, non-array object, throw `TypeError("config must be an object")`.',
      '- `port` is required and must be an integer from 1 to 65535, otherwise throw `TypeError("port must be an integer from 1 to 65535")`.',
      '- `host` defaults to `"localhost"`; if given it must be a string, otherwise `TypeError("host must be a string")`.',
      '- `debug` defaults to `false`; if given it must be a boolean, otherwise `TypeError("debug must be a boolean")`.',
      'Return a new object with exactly those three keys.',
    ].join('\n'),
    fn: 'parseConfig', starter: 'type Config = { port: number; host: string; debug: boolean };\n\nexport function parseConfig(input: unknown): Config {\n  // your code here\n}\n',
    sol: code`
      type Config = { port: number; host: string; debug: boolean };

      export function parseConfig(input: unknown): Config {
        if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new TypeError('config must be an object');
        const raw = input as Record<string, unknown>;
        const port = raw.port;
        if (typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65535) throw new TypeError('port must be an integer from 1 to 65535');
        const host = raw.host === undefined ? 'localhost' : raw.host;
        if (typeof host !== 'string') throw new TypeError('host must be a string');
        const debug = raw.debug === undefined ? false : raw.debug;
        if (typeof debug !== 'boolean') throw new TypeError('debug must be a boolean');
        return { port, host, debug };
      }`,
    tests: [
      ['applies defaults', `assert.deepStrictEqual(mod.parseConfig({ port: 8080 }), { port: 8080, host: 'localhost', debug: false });`],
      ['keeps valid values and drops extra keys', `assert.deepStrictEqual(mod.parseConfig({ port: 1, host: '0.0.0.0', debug: true, secret: 'x' }), { port: 1, host: '0.0.0.0', debug: true });`],
      ['rejects non-objects', `for (const bad of [null, 'port=1', [8080], 42]) assert.throws(() => mod.parseConfig(bad), { name: 'TypeError', message: 'config must be an object' });`],
      ['rejects bad ports', `for (const port of [undefined, '8080', 0, 65536, 80.5]) assert.throws(() => mod.parseConfig({ port }), { name: 'TypeError', message: 'port must be an integer from 1 to 65535' });`],
      ['rejects bad host and debug', `assert.throws(() => mod.parseConfig({ port: 80, host: 5 }), { message: 'host must be a string' }); assert.throws(() => mod.parseConfig({ port: 80, debug: 'true' }), { message: 'debug must be a boolean' });`],
    ],
    hints: ['Narrow `input` to an object first, then read fields from a `Record<string, unknown>` view.', 'Apply a default only when the field is `undefined`, then check its type.'],
    why: 'Each field moves from `unknown` to a concrete type through one explicit check, and the return value is built from the checked locals only, so stray keys never leak through. Rejecting the string `"8080"` is deliberate: silently coercing config values hides mistakes in deployment files.',
    skills: ['type-narrowing', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-result-caller', title: 'Use a Result safely',
    prompt: 'Arrange the lines into `quantityLabel(input)`, which uses `safeParseInt` and returns either `"Qty: 3"` or `"Error: <message>"`.',
    lines: [
      'function quantityLabel(input: string): string {',
      '  const result = safeParseInt(input);',
      '  if (!result.ok) {',
      '    return "Error: " + result.error;',
      '  }',
      '  return "Qty: " + result.value;',
      '}',
    ],
    distractors: ['  return "Qty: " + result.value ?? 0;'],
    hints: ['You may only read `result.value` after proving `ok` is true.'],
    explanation: 'Checking `!result.ok` narrows `result` to the error member inside the `if`, and to the success member after it, so `result.value` is only read when it exists. The distractor reads `value` without checking, which TypeScript rejects on the union.',
    skills: ['discriminated-unions'],
  }),
  tested({
    slug: 'typed-emitter', title: 'Challenge: a typed event emitter', difficulty: 3, language: 'ts',
    prompt: [
      'Export `createEmitter<Events extends Record<string, unknown>>()` returning `{ on, once, off, emit }`:',
      '- `on(event, listener)` registers a listener and returns an unsubscribe function.',
      '- `once(event, listener)` runs the listener at most once; it is removed **before** it is called, so an `emit` from inside it does not call it again.',
      '- `off(event, listener)` removes a listener (registered by `on` or `once`).',
      '- `emit(event, payload)` calls the listeners registered at the moment of the call, in order, and returns how many it called. Listeners added during an emit wait for the next one.',
      '- If listeners throw, the remaining listeners still run; then `emit` rethrows the **first** error.',
    ].join('\n'),
    fn: 'createEmitter', starter: 'export function createEmitter<Events extends Record<string, unknown>>() {\n  // your code here\n}\n',
    sol: code`
      type Listener<T> = (payload: T) => void;

      export function createEmitter<Events extends Record<string, unknown>>() {
        const map = new Map<keyof Events, Array<{ fn: Listener<any>; original: Listener<any> }>>();
        const list = (event: keyof Events) => {
          if (!map.has(event)) map.set(event, []);
          return map.get(event)!;
        };
        function off<K extends keyof Events>(event: K, listener: Listener<Events[K]>) {
          const entries = list(event);
          const i = entries.findIndex((e) => e.original === listener);
          if (i !== -1) entries.splice(i, 1);
        }
        function on<K extends keyof Events>(event: K, listener: Listener<Events[K]>) {
          list(event).push({ fn: listener, original: listener });
          return () => off(event, listener);
        }
        function once<K extends keyof Events>(event: K, listener: Listener<Events[K]>) {
          const wrapper: Listener<Events[K]> = (payload) => {
            off(event, listener);
            listener(payload);
          };
          list(event).push({ fn: wrapper, original: listener });
          return () => off(event, listener);
        }
        function emit<K extends keyof Events>(event: K, payload: Events[K]): number {
          const snapshot = [...list(event)];
          let firstError: unknown = null;
          let failed = false;
          for (const entry of snapshot) {
            try {
              entry.fn(payload);
            } catch (err) {
              if (!failed) { failed = true; firstError = err; }
            }
          }
          if (failed) throw firstError;
          return snapshot.length;
        }
        return { on, once, off, emit };
      }`,
    tests: [
      ['on, emit and unsubscribe', `const e = mod.createEmitter(); const seen = []; const offA = e.on('login', (p) => seen.push('a:' + p.user)); e.on('login', (p) => seen.push('b:' + p.user)); assert.equal(e.emit('login', { user: 'ada' }), 2); offA(); assert.equal(e.emit('login', { user: 'bo' }), 1); assert.deepStrictEqual(seen, ['a:ada', 'b:ada', 'b:bo']); assert.equal(e.emit('logout', {}), 0);`],
      ['once runs a single time, even with a nested emit', `const e = mod.createEmitter(); let n = 0; e.once('ping', () => { n++; e.emit('ping', null); }); e.emit('ping', null); e.emit('ping', null); assert.equal(n, 1);`],
      ['off removes once listeners too', `const e = mod.createEmitter(); let n = 0; const fn = () => n++; e.once('x', fn); e.off('x', fn); e.emit('x', 1); assert.equal(n, 0);`],
      ['listeners added during emit wait for the next emit', `const e = mod.createEmitter(); const log = []; e.on('t', () => { log.push('first'); e.on('t', () => log.push('late')); }); e.emit('t', 0); assert.deepStrictEqual(log, ['first']); e.emit('t', 0); assert.deepStrictEqual(log, ['first', 'first', 'late']);`],
      ['a throwing listener does not stop the others', `const e = mod.createEmitter(); const log = []; e.on('t', () => { throw new Error('one'); }); e.on('t', () => log.push('ran')); e.on('t', () => { throw new Error('two'); }); assert.throws(() => e.emit('t', 0), { message: 'one' }); assert.deepStrictEqual(log, ['ran']);`],
    ],
    hints: ['Store entries as `{ fn, original }` so `off` can find a `once` wrapper by the listener the caller knows.', 'Loop over a copy of the listener list.', 'Catch each listener\'s error, remember the first one, and rethrow after the loop.'],
    why: 'Snapshotting the list gives every emit a fixed set of listeners, which makes additions and removals during an emit predictable. Keeping the original listener next to the `once` wrapper lets `off` work with the function the caller holds. Isolating errors means one broken subscriber cannot silently stop the rest, which matters in real event systems such as analytics hooks.',
    skills: ['event-driven', 'generics'],
  }),
  tested({
    slug: 'observable', title: 'An observable value', language: 'ts',
    prompt: 'Export `createObservable<T>(initial: T)` returning `{ get, set, subscribe }`. `set(next)` updates the value and calls each subscriber with `(next, previous)`, but only when the value actually changed according to `Object.is`. `subscribe(fn)` returns an unsubscribe function.',
    fn: 'createObservable', starter: 'export function createObservable<T>(initial: T) {\n  // your code here\n}\n',
    sol: code`
      export function createObservable<T>(initial: T) {
        let value = initial;
        const subs = new Set<(next: T, prev: T) => void>();
        return {
          get: () => value,
          set(next: T) {
            if (Object.is(next, value)) return;
            const prev = value;
            value = next;
            for (const fn of [...subs]) fn(next, prev);
          },
          subscribe(fn: (next: T, prev: T) => void) {
            subs.add(fn);
            return () => { subs.delete(fn); };
          },
        };
      }`,
    tests: [
      ['notifies with next and previous', `const o = mod.createObservable(1); const seen = []; o.subscribe((n, p) => seen.push([n, p])); o.set(2); o.set(5); assert.deepStrictEqual(seen, [[2, 1], [5, 2]]); assert.equal(o.get(), 5);`],
      ['no notification when unchanged', `const o = mod.createObservable(NaN); let n = 0; o.subscribe(() => n++); o.set(NaN); assert.equal(n, 0); const obj = {}; const o2 = mod.createObservable(obj); o2.subscribe(() => n++); o2.set(obj); assert.equal(n, 0); o2.set({}); assert.equal(n, 1);`],
      ['unsubscribe stops notifications', `const o = mod.createObservable('a'); let n = 0; const off = o.subscribe(() => n++); o.set('b'); off(); o.set('c'); assert.equal(n, 1);`],
    ],
    hints: ['Compare with `Object.is` so `NaN` counts as unchanged.', 'Save the previous value before overwriting it.'],
    why: 'An observable is the smallest event-driven building block: one value, many listeners. Skipping identical values with `Object.is` is the same rule React uses to bail out of re-renders. It reviews the emitter challenge with a narrower contract: one implicit event, and change detection instead of explicit emits.',
    skills: ['event-driven'],
    reviewOf: ref(M, 'ts-narrowing', 'typed-emitter'),
  }),
  writtenEx({
    slug: 'explain-unions', title: 'Explain discriminated unions', difficulty: 2,
    prompt: 'An interviewer asks: "How would you type the state of a data request (loading, success with data, error with a message) in TypeScript, and why?" Write your spoken answer with a type and a short usage example.',
    starter: 'Type:\n\nUsage:\n\nWhy this is better:\n',
    solution: 'Type:\n\ntype RequestState<T> =\n  | { status: "idle" }\n  | { status: "loading" }\n  | { status: "success"; data: T }\n  | { status: "error"; message: string };\n\nUsage:\n\nswitch (state.status) {\n  case "success": return render(state.data);\n  case "error": return showError(state.message);\n  case "loading": return spinner();\n  case "idle": return null;\n  default: return assertNever(state);\n}\n\nWhy: with separate optional fields (isLoading, data?, error?) you can represent impossible states such as loading with an error and stale data at once. A discriminated union allows exactly one state at a time. TypeScript narrows on status, so data is only accessible in the success branch, and an assertNever default makes the compiler flag any switch that forgets a new status.',
    rubric: [
      { id: 'union-type', label: 'Writes a union of object types sharing a literal status (or kind) field, with data only on success and message only on error.' },
      { id: 'narrowing', label: 'Shows that checking the discriminant narrows the type so data and message are only reachable in the right branch.' },
      { id: 'impossible-states', label: 'Explains why this beats several optional flags or fields (impossible combinations become unrepresentable).' },
      { id: 'exhaustive', label: 'Mentions an exhaustiveness check such as assertNever or never in the default branch.' },
    ],
    hints: ['Compare it with `{ loading: boolean; data?: T; error?: string }`.'],
    explanation: 'This is the most practical TypeScript design question. Interviewers look for the contrast with boolean flags and for the compiler-enforced exhaustiveness that makes the pattern worth using.',
  }),
]);

export default module_(M, 'TypeScript', [tsTypes, tsNarrowing]);
