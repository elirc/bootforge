import { lesson, codeEx, quiz, outputEx, code } from '../_lib.mjs';
import { NO_ESCAPE } from './_core.mjs';

// ---------- Lesson: schema-first-types (wave 15, rv-reinforce-a gap 4) ----------
// One hand-built runtime schema gives both the parser and the type (`Infer<typeof schema>`), which ends the drift
// between an interface and a separately written guard. No library: the learner builds the small core of what Zod does.

// The primitives every exercise below starts from (cast-free, so they pass `forbid`).
const PRIMITIVES = code`
  export type Schema<T> = { parse(value: unknown): T };
  export type Infer<S> = S extends Schema<infer T> ? T : never;

  export const str: Schema<string> = {
    parse(value) {
      if (typeof value !== 'string') throw new Error('expected a string');
      return value;
    },
  };
  export const num: Schema<number> = {
    parse(value) {
      if (typeof value !== 'number' || Number.isNaN(value)) throw new Error('expected a number');
      return value;
    },
  };
`;

export default lesson(
  'schema-first-types',
  'Schema-first Types',
  `
## The bug two definitions make

The last lesson wrote a type and its guard side by side:

\`\`\`ts
type User = { id: number; name: string; email: string };   // added email last week
function isUser(obj: unknown): obj is User { /* checks id and name only */ }
\`\`\`

Someone added \`email\` to the type and forgot the guard. Everything still compiles: \`isUser\` now lets objects without an email through, and the predicate tells the compiler they have one. The type and the check are two definitions of the same thing, and nothing keeps them in step.

## One schema, two jobs

The fix is to write the definition **once, as runtime code**, and compute the type from it. A schema is an object with a \`parse\` method that checks a value and returns it typed, or throws:

\`\`\`ts
type Schema<T> = { parse(value: unknown): T };
type Infer<S> = S extends Schema<infer T> ? T : never;   // "the T inside a Schema<T>"

const str: Schema<string> = {
  parse(value) {
    if (typeof value !== 'string') throw new Error('expected a string');
    return value;
  },
};
\`\`\`

Line by line: \`Schema<T>\` describes anything that can turn an \`unknown\` into a \`T\`. \`Infer\` is a **conditional type**: \`infer T\` asks the compiler to find the \`T\` that makes \`S\` match \`Schema<T>\`, and gives it back. So \`Infer<typeof str>\` is \`string\`.

An object schema is built from field schemas, and its type comes out of its parser:

\`\`\`ts
const userSchema = {
  parse(value: unknown) {
    if (typeof value !== 'object' || value === null) throw new Error('expected an object');
    return {
      id: num.parse('id' in value ? value.id : undefined),
      name: str.parse('name' in value ? value.name : undefined),
    };
  },
};
type User = Infer<typeof userSchema>;   // { id: number; name: string }, written by nobody
\`\`\`

Add \`email: str.parse(...)\` to the parser and \`User\` gains \`email\` in the same edit. There is no second definition to forget. Returning a **new** object also drops unknown fields, which is "parse, don't validate".

### Where libraries come in

A generic \`object({ id: num, name: str })\` helper removes even that boilerplate. Writing it needs one cast inside the helper, because the compiler cannot follow a loop that builds an object key by key. Libraries such as Zod are exactly this idea, with that cast written once, tested hard, and hidden from application code. This course builds the small core by hand so the library will hold no surprises; in your own projects you would usually reach for one.

### Common mistakes

- Writing \`interface User\` next to the schema "for readability". That is the second definition again; export \`type User = Infer<typeof userSchema>\` instead.
- Returning the input after checking it. Build a fresh object, so unexpected fields do not leak through.
- Throwing a bare \`'invalid'\`. Say which field failed (\`'id: expected a number'\`), because the message is what a caller shows or logs.
`,
  [
    quiz({
      slug: 'quiz-drift',
      prompt: 'A codebase has `interface User { id: number; name: string }` and a separate `isUser` guard. Someone adds `email: string` to the interface only. What happens?',
      options: [
        "The build fails until `isUser` checks the new field as well",
        "It compiles, and objects lacking `email` pass `isUser` anyway",
        "`isUser` starts returning false for every object without an email",
        "TypeScript adds an `email` check to the guard when it compiles",
      ],
      answer: 1,
      explanation:
        'The guard is ordinary code and the interface is a separate claim; nothing links them. Every object that passes the old checks is now typed as having an `email` it may not have. A schema removes the second definition: the type is computed from the parser, so it can only claim what the parser checked.',
    }),
    quiz({
      slug: 'quiz-infer-keyword',
      prompt: 'In `type Infer<S> = S extends Schema<infer T> ? T : never`, what does `infer T` do?',
      difficulty: 2,
      options: [
        "It runs `parse` at compile time on a sample value to see what it returns",
        "It declares a placeholder the compiler solves by matching `S` to `Schema<T>`",
        "It makes `T` default to `unknown` whenever the schema was declared without a type",
        "It checks at runtime that the parsed value really is a `T`",
      ],
      answer: 1,
      explanation:
        '`infer` only works inside the `extends` clause of a conditional type: it introduces a type variable and asks the compiler to solve for it. If `S` is `Schema<number>`, the match succeeds with `T = number`; anything that is not a schema takes the `never` branch. Nothing runs: conditional types are pure compile-time arithmetic.',
    }),
    quiz({
      slug: 'quiz-cast-in-library',
      prompt: 'A generic `object(shape)` schema helper needs one `as` inside it. Why is that acceptable when application code forbids casts?',
      difficulty: 2,
      options: [
        "Casts are only dangerous in application files, never inside the library folder itself",
        "It sits in one small, tested helper whose output was just checked key by key",
        "An `as` inside a generic function is erased, so it can never be wrong",
        "It is not acceptable: no helper that contains a cast is ever safe to call",
      ],
      answer: 1,
      explanation:
        'The compiler cannot follow a loop that fills an object key by key, so the helper asserts the result type once, right after parsing every key with its field schema. That claim is backed by the checks beside it and covered by tests. Application code then gets real types from `Infer` and never casts, which is the trade schema libraries make.',
    }),
    outputEx({
      slug: 'output-schema-parse',
      language: 'ts',
      difficulty: 2,
      code: code`
        type Schema<T> = { parse(value: unknown): T };
        const num: Schema<number> = {
          parse(value) {
            if (typeof value !== 'number') throw new Error('expected a number');
            return value;
          },
        };
        const pointSchema = {
          parse(value: unknown) {
            if (typeof value !== 'object' || value === null) throw new Error('expected an object');
            return { x: num.parse('x' in value ? value.x : undefined), y: num.parse('y' in value ? value.y : undefined) };
          },
        };
        for (const input of [{ x: 1, y: 2, z: 3 }, { x: 1, y: '2' }, null]) {
          try {
            console.log(JSON.stringify(pointSchema.parse(input)));
          } catch (err) {
            console.log(err instanceof Error ? err.message : 'unknown error');
          }
        }
      `,
      hints: ['The parser builds a NEW object from the fields it checks.', 'A string `"2"` is not a number, and `null` fails the first check.'],
      explanation:
        'The first input parses, and the result has only `x` and `y`: the parser builds a fresh object, so `z` is dropped. The second fails on `y` because `"2"` is a string, and the third fails the object check. The type of `pointSchema.parse(...)` is `{ x: number; y: number }`, taken from the same code that did these checks.',
    }),
    codeEx({
      slug: 'schema-primitives',
      title: 'Schema<T>, Infer and three primitives',
      language: 'ts',
      tier: 'core',
      forbid: NO_ESCAPE,
      prompt:
        "Build the core of a schema library. Export the type `Schema<T>` (an object with `parse(value: unknown): T`), the type `Infer<S>` (the `T` inside a `Schema<T>`, using a conditional type with `infer`), and three schemas: `str` (returns a string, else throws `'expected a string'`), `num` (returns a number, rejecting `NaN`, else throws `'expected a number'`) and `bool` (returns a boolean, else throws `'expected a boolean'`). The starter has no types: `Infer<typeof num>` must come out as `number`. No `any`, no `as`.",
      starter: code`
        export type Schema<T> = unknown; // an object with a parse method
        export type Infer<S> = unknown; // the T inside a Schema<T>

        export const str = {
          parse(value) {
            // your code here
          },
        };
        export const num = {
          parse(value) {
            // your code here
          },
        };
        export const bool = {
          parse(value) {
            // your code here
          },
        };
      `,
      solution: code`
        export type Schema<T> = { parse(value: unknown): T };
        export type Infer<S> = S extends Schema<infer T> ? T : never;

        export const str: Schema<string> = {
          parse(value) {
            if (typeof value !== 'string') throw new Error('expected a string');
            return value;
          },
        };
        export const num: Schema<number> = {
          parse(value) {
            if (typeof value !== 'number' || Number.isNaN(value)) throw new Error('expected a number');
            return value;
          },
        };
        export const bool: Schema<boolean> = {
          parse(value) {
            if (typeof value !== 'boolean') throw new Error('expected a boolean');
            return value;
          },
        };
      `,
      typeTests: code`
        // test: Infer reads the type out of a schema
        const custom: Expect<Equal<mod.Infer<mod.Schema<Date>>, Date>> = true;
        // test: each primitive schema has the right type
        const s: Expect<Equal<mod.Infer<typeof mod.str>, string>> = true;
        const n: Expect<Equal<mod.Infer<typeof mod.num>, number>> = true;
        const b: Expect<Equal<mod.Infer<typeof mod.bool>, boolean>> = true;
        // test: parse accepts unknown input
        const input: Expect<Equal<Parameters<typeof mod.num.parse>, [value: unknown]>> = true;
      `,
      tests: [
        { name: 'str returns strings and rejects the rest', code: "assert.equal(mod.str.parse('Ada'), 'Ada'); assert.equal(mod.str.parse(''), ''); assert.throws(() => mod.str.parse(7), /expected a string/);" },
        { name: 'num returns numbers and rejects strings and NaN', code: "assert.equal(mod.num.parse(0), 0); assert.equal(mod.num.parse(-2.5), -2.5); assert.throws(() => mod.num.parse('3'), /expected a number/); assert.throws(() => mod.num.parse(NaN), /expected a number/);" },
        { name: 'bool returns booleans and rejects look-alikes', code: "assert.equal(mod.bool.parse(false), false); assert.throws(() => mod.bool.parse('false'), /expected a boolean/); assert.throws(() => mod.bool.parse(0), /expected a boolean/);" },
      ],
      hints: [
        '`Schema<T>` is an object type with one method; annotate each constant with it (`const str: Schema<string> = ...`).',
        '`Infer<S>`: `S extends Schema<infer T> ? T : never`.',
      ],
      explanation:
        'Annotating each constant with `Schema<...>` types its `parse` parameter as `unknown`, so the body has to narrow before returning, and `Infer` reads the result type back out. These three objects are the leaves every larger schema is built from: an object schema calls them field by field, and its type is computed the same way.',
    }),
    codeEx({
      slug: 'user-schema',
      title: 'A user schema and its derived type',
      language: 'ts',
      tier: 'core',
      forbid: NO_ESCAPE,
      prompt:
        "The starter gives you `Schema`, `Infer`, `str` and `num`. Export `userSchema`, whose `parse(value)` throws `'expected an object'` for anything that is not a non-null object, then reads `id` with `num` and `name` with `str` and returns a NEW `{ id, name }` (extra fields dropped). A field error names the field: `'id: expected a number'`, `'name: expected a string'`. Then export `type User = Infer<typeof userSchema>` (derive it, do not write the shape) and `safeParseUser(value)`, returning `{ ok: true, value }` or `{ ok: false, error }` with the message. No `any`, no `as`.",
      starter: `${PRIMITIVES}
export const userSchema = {
  parse(value) {
    // object check, then each field through its schema
  },
};

export type User = unknown; // derive it from userSchema

export function safeParseUser(value) {
  // your code here
}
`,
      solution: `${PRIMITIVES}
function field<T>(schema: Schema<T>, key: string, raw: unknown): T {
  try {
    return schema.parse(raw);
  } catch (err) {
    throw new Error(key + ': ' + (err instanceof Error ? err.message : 'invalid'));
  }
}

export const userSchema = {
  parse(value: unknown) {
    if (typeof value !== 'object' || value === null) throw new Error('expected an object');
    return {
      id: field(num, 'id', 'id' in value ? value.id : undefined),
      name: field(str, 'name', 'name' in value ? value.name : undefined),
    };
  },
};

export type User = Infer<typeof userSchema>;

export function safeParseUser(value: unknown): { ok: true; value: User } | { ok: false; error: string } {
  try {
    return { ok: true, value: userSchema.parse(value) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'invalid user' };
  }
}
`,
      typeTests: code`
        // test: User is derived from the schema
        const shape: Expect<Equal<mod.User, { id: number; name: string }>> = true;
        const derived: Expect<Equal<mod.User, mod.Infer<typeof mod.userSchema>>> = true;
        // test: safeParseUser takes unknown and returns a result union
        const params: Expect<Equal<Parameters<typeof mod.safeParseUser>, [value: unknown]>> = true;
        const result: Expect<Equal<ReturnType<typeof mod.safeParseUser>, { ok: true; value: mod.User } | { ok: false; error: string }>> = true;
        // test: the value is only readable after checking ok
        // @ts-expect-error
        mod.safeParseUser({}).value;
      `,
      tests: [
        { name: 'parses a user and drops extra fields', code: "assert.equal(typeof mod.userSchema?.parse, 'function', 'export userSchema with a parse method'); assert.deepStrictEqual(mod.userSchema.parse({ id: 1, name: 'Ada', role: 'admin' }), { id: 1, name: 'Ada' });" },
        { name: 'rejects values that are not objects', code: "assert.throws(() => mod.userSchema.parse(null), /expected an object/); assert.throws(() => mod.userSchema.parse('Ada'), /expected an object/);" },
        { name: 'names the field that failed', code: "assert.throws(() => mod.userSchema.parse({ id: '1', name: 'Ada' }), /^Error: id: expected a number$/); assert.throws(() => mod.userSchema.parse({ id: 1 }), /^Error: name: expected a string$/);" },
        { name: 'safeParseUser reports instead of throwing', code: "assert.deepStrictEqual(mod.safeParseUser(JSON.parse('{\"id\":2,\"name\":\"Bo\"}')), { ok: true, value: { id: 2, name: 'Bo' } }); assert.deepStrictEqual(mod.safeParseUser({ id: 2 }), { ok: false, error: 'name: expected a string' }); assert.deepStrictEqual(mod.safeParseUser([]), { ok: false, error: 'id: expected a number' });" },
      ],
      hints: [
        "After the object check, `'id' in value ? value.id : undefined` reads a field as `unknown`; pass it to `num.parse`.",
        'Wrap each field parse in try/catch and rethrow with the field name in front, so the message says which field failed.',
        '`export type User = Infer<typeof userSchema>;` and let `safeParseUser` catch what `parse` throws.',
      ],
      explanation:
        'Nobody wrote `{ id: number; name: string }`: it is computed from `userSchema.parse`, so adding `email: field(str, value, "email")` changes the parser and the type in one edit. That is the end of the drift between a type and its guard. `safeParseUser` is the shape callers usually want, an ordinary result union with the field-level message ready to show.',
    }),
    codeEx({
      slug: 'object-schema-challenge',
      title: 'Challenge: a generic object() schema',
      language: 'ts',
      difficulty: 3,
      forbid: ['any'],
      prompt:
        "Write the helper that removes the per-schema boilerplate. Starting from `Schema`, `Infer`, `str` and `num`, export `object(shape)`, where `shape` maps keys to schemas, returning a `Schema` whose parse type is `{ [K in keyof S]: Infer<S[K]> }`. Its `parse` throws `'expected an object'` for non-objects, parses every key of `shape` with its schema (rethrowing as `'<key>: <message>'`), and returns a new object holding only those keys. One `as` is allowed, on the finished object; no `any`.",
      starter: `${PRIMITIVES}
export function object(shape) {
  // your code here
}
`,
      solution: `${PRIMITIVES}
export function object<S extends Record<string, Schema<unknown>>>(shape: S): Schema<{ [K in keyof S]: Infer<S[K]> }> {
  return {
    parse(value) {
      if (typeof value !== 'object' || value === null) throw new Error('expected an object');
      const input: Record<string, unknown> = { ...value };
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(shape)) {
        try {
          out[key] = shape[key].parse(input[key]);
        } catch (err) {
          throw new Error(key + ': ' + (err instanceof Error ? err.message : 'invalid'));
        }
      }
      return out as { [K in keyof S]: Infer<S[K]> };
    },
  };
}
`,
      typeTests: code`
        // test: the object schema's type is computed from its fields
        const point = mod.object({ x: mod.num, label: mod.str });
        const pointType: Expect<Equal<mod.Infer<typeof point>, { x: number; label: string }>> = true;
        // test: only schemas are accepted as fields
        // @ts-expect-error
        mod.object({ x: 5 });
      `,
      tests: [
        { name: 'parses each key into a new object and drops the rest', code: "const s = mod.object({ id: mod.num, name: mod.str }); const input = Object.freeze({ id: 1, name: 'Ada', extra: true }); const got = s.parse(input); assert.deepStrictEqual(got, { id: 1, name: 'Ada' }); assert.notStrictEqual(got, input);" },
        { name: 'names the failing key', code: "const s = mod.object({ id: mod.num, name: mod.str }); assert.throws(() => s.parse({ id: 1, name: 2 }), /^Error: name: expected a string$/); assert.throws(() => s.parse(null), /expected an object/);" },
        { name: 'schemas nest', code: "const s = mod.object({ owner: mod.object({ id: mod.num }) }); assert.deepStrictEqual(s.parse({ owner: { id: 3 } }), { owner: { id: 3 } }); assert.throws(() => s.parse({ owner: {} }), /^Error: owner: id: expected a number$/);" },
      ],
      hints: [
        'Constrain the shape: `<S extends Record<string, Schema<unknown>>>`; the result type is a mapped type over `keyof S`.',
        'After the object check, `const input: Record<string, unknown> = { ...value }` gives readable fields; build the result in another `Record<string, unknown>`, then assert the finished object once with `as`.',
      ],
      explanation:
        'The mapped type `{ [K in keyof S]: Infer<S[K]> }` is where the magic lives: each key keeps the type its field schema parses to, and nesting works because an `object(...)` is itself a `Schema`. The single cast is honest here, because every key was just parsed, and it is the only one in the library.',
    }),
  ]
);
