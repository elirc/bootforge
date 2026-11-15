import { lesson, module_, codeEx, fnEx, quiz, outputEx, fillEx, spotEx, stepsEx, parsonsEx, code } from '../_lib.mjs';
import { typedFlashcard } from '../_formats.mjs';
import { ref, t, has, types } from './_local.mjs';

const M = 'typed-boundaries';
const L = (...lines) => lines.join('\n');

// ---------------------------------------------------------------- Lesson 1: schema parsers
const schemas = lesson('schema-parsers', 'Parse, Do Not Validate: Schemas That Infer Types', `
## One definition, two jobs

Data from outside the program (a request body, \`JSON.parse\`, a queue message, \`localStorage\`) is \`unknown\` no matter what the code hopes. Libraries such as Zod, Valibot and ArkType solve this with a **schema**: a runtime object that checks a value and, at the same time, tells the compiler the type it produces. This lesson builds a tiny one so the mechanism is not magic.

~~~ts
type Schema<T> = { parse(input: unknown): T };
type Infer<S> = S extends Schema<infer T> ? T : never;

const str = (): Schema<string> => ({
  parse(input) {
    if (typeof input !== 'string') throw new Error('expected string');
    return input;
  },
});

const User = obj({ name: str(), age: num() });
type User = Infer<typeof User>;   // { name: string; age: number }
const user = User.parse(JSON.parse(body));   // checked at runtime, typed at compile time
~~~

Walk through \`Infer<typeof User>\`: \`obj\` returns \`Schema<{ [K in keyof S]: Infer<S[K]> }>\`, so each property's schema is turned back into the type it parses. The type is derived from the runtime check, so the two can never drift apart, unlike a hand-written \`interface\` next to a hand-written validator.

**Parse, don't validate** means the check returns the typed value (stripping unknown keys) instead of returning \`true\` and leaving you with the original \`unknown\` object.

### Error paths

Good parsers say *where* the problem is: \`address.city: expected string\`. Prefix the key as an error travels out of a nested \`obj\`, and the index for arrays (\`[2]: expected number\`).

### Common mistakes

- Returning the input object as-is, so unknown keys (\`isAdmin: true\`) ride along into the database.
- Treating \`NaN\` as a valid number, and arrays as objects (\`typeof [] === 'object'\`).
- Writing the type and the validator separately and letting them drift.
`, [
  quiz({
    slug: 'quiz-parse-not-validate',
    prompt: 'What does "parse, don\'t validate" recommend for an incoming request body?',
    options: [
      'A function that returns a typed, cleaned value or fails',
      'A function that returns `true` when the body looks valid',
      'Casting the body with `as Body` after a quick check',
      'Validating only in the database layer, with constraints',
    ],
    answer: 0,
    hints: ['After a boolean check, what type does the body still have?'],
    explanation: 'A boolean validator leaves the caller holding the original `unknown` (or a casted) object, including keys you never checked. A parser hands back a new value of the right type, which the rest of the code can trust.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-infer-schema',
    prompt: 'Complete `Infer` so `Infer<Schema<number>>` is `number`.',
    template: 'type Infer<S> = S extends Schema<___ T> ? ___ : never;',
    blanks: [['infer'], ['T']],
    hints: ['Capture the type argument of `Schema` and return it.'],
    explanation: '`infer T` captures the type argument when `S` matches `Schema<...>`, and the true branch returns it.',
  }),
  outputEx({
    slug: 'out-json-lies',
    language: 'ts',
    prompt: 'This compiles without errors. What does it print?',
    code: code`
      type Profile = { name: string; age: number };
      const profile = JSON.parse('{"name":"Ada","age":"36"}') as Profile;
      console.log(typeof profile.age);
      console.log(profile.age + 1);
    `,
    hints: ['`JSON.parse` returns whatever the text contains; `as` checks nothing.'],
    explanation: 'The JSON has `"36"` as a string, and `as Profile` only changes what the compiler believes. So `typeof` is `string` and `+ 1` concatenates to `361`. A schema parser would have rejected the body with `age: expected number`.',
    skills: ['crud-validation'],
  }),
  codeEx({
    slug: 'mini-schema',
    title: 'A mini schema library',
    difficulty: 3,
    language: 'ts',
    prompt: [
      'Export `type Schema<T> = { parse(input: unknown): T }`, `type Infer<S>`, and three schema builders:',
      '',
      "- `str()`: accepts strings; otherwise throws `Error('expected string')`.",
      "- `num()`: accepts finite numbers (not `NaN` or infinities); otherwise throws `Error('expected number')`.",
      "- `obj(shape)`: accepts plain objects (not `null`, not arrays; otherwise `Error('expected object')`). It parses each key of `shape` from the input and returns a **new** object with only those keys. When a key fails, it throws `Error(key + ': ' + innerMessage)`, so nested failures read `address: city: expected string`.",
      '',
      '`Infer<typeof obj({ name: str(), age: num() })>` must be exactly `{ name: string; age: number }`.',
    ].join('\n'),
    starter: L(
      'export type Schema<T> = { parse(input: unknown): T };',
      'export type Infer<S> = unknown; // fix me',
      'export const str = (): Schema<string> => ({ parse: (input) => input as string });',
      'export const num = (): Schema<number> => ({ parse: (input) => input as number });',
      'export function obj<S extends Record<string, Schema<unknown>>>(shape: S): Schema<{ [K in keyof S]: Infer<S[K]> }> {',
      '  return { parse: (input) => input as { [K in keyof S]: Infer<S[K]> } };',
      '}',
    ),
    solution: L(
      'export type Schema<T> = { parse(input: unknown): T };',
      'export type Infer<S> = S extends Schema<infer T> ? T : never;',
      '',
      'export const str = (): Schema<string> => ({',
      '  parse(input) {',
      "    if (typeof input !== 'string') throw new Error('expected string');",
      '    return input;',
      '  },',
      '});',
      '',
      'export const num = (): Schema<number> => ({',
      '  parse(input) {',
      "    if (typeof input !== 'number' || !Number.isFinite(input)) throw new Error('expected number');",
      '    return input;',
      '  },',
      '});',
      '',
      'export function obj<S extends Record<string, Schema<unknown>>>(shape: S): Schema<{ [K in keyof S]: Infer<S[K]> }> {',
      '  return {',
      '    parse(input) {',
      "      if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new Error('expected object');",
      '      const source = input as Record<string, unknown>;',
      '      const out: Record<string, unknown> = {};',
      '      for (const key of Object.keys(shape)) {',
      '        try {',
      '          out[key] = shape[key].parse(source[key]);',
      '        } catch (error) {',
      "          throw new Error(key + ': ' + (error as Error).message);",
      '        }',
      '      }',
      '      return out as unknown as { [K in keyof S]: Infer<S[K]> };',
      '    },',
      '  };',
      '}',
    ),
    tests: [
      t('parses a valid object', has('obj') + "const User = mod.obj({ name: mod.str(), age: mod.num() });\nassert.deepStrictEqual(User.parse({ name: 'Ada', age: 36 }), { name: 'Ada', age: 36 });"),
      t('unknown keys are stripped, input untouched', "const User = mod.obj({ name: mod.str() });\nconst input = { name: 'Ada', isAdmin: true };\nconst out = User.parse(input);\nassert.deepStrictEqual(out, { name: 'Ada' });\nassert.notEqual(out, input, 'return a new object');"),
      t('errors name the failing key', "const User = mod.obj({ name: mod.str(), age: mod.num() });\nassert.throws(() => User.parse({ name: 'Ada', age: '36' }), { message: 'age: expected number' });\nassert.throws(() => User.parse({ age: 1 }), { message: 'name: expected string' });"),
      t('nested paths are prefixed', "const S = mod.obj({ address: mod.obj({ city: mod.str() }) });\nassert.throws(() => S.parse({ address: { city: 5 } }), { message: 'address: city: expected string' });\nassert.throws(() => S.parse({ address: null }), { message: 'address: expected object' });"),
      t('arrays, null and non-finite numbers are rejected', "const S = mod.obj({ n: mod.num() });\nassert.throws(() => S.parse([]), { message: 'expected object' });\nassert.throws(() => S.parse(null), { message: 'expected object' });\nassert.throws(() => S.parse({ n: NaN }), { message: 'n: expected number' });\nassert.throws(() => mod.num().parse(Infinity), { message: 'expected number' });"),
    ],
    typeTests: types(
      "import { obj, str, num, type Infer } from './solution';",
      'const User = obj({ name: str(), age: num() });',
      'type T1 = Expect<Equal<Infer<typeof User>, { name: string; age: number }>>;',
      "const u = User.parse({ name: 'Ada', age: 36 });",
      'const n: number = u.age;',
      '// @ts-expect-error: not part of the schema',
      'u.email;',
    ),
    hints: ['`Infer<S>` is `S extends Schema<infer T> ? T : never`.', 'In `obj`, copy only the keys of `shape` into a new object, and wrap each child parse in try/catch to prefix `key + \': \'`.'],
    explanation: 'The returned object is built key by key from the shape, so fields the schema does not know (an `isAdmin` a client sneaked in) never reach the caller. Prefixing the key on the way out of each `obj` yields full paths for nested failures with no extra bookkeeping. Because `Infer` derives the type from the schema, the runtime check and the compile-time type stay one definition.',
    skills: ['crud-validation', 'generics'],
  }),
  codeEx({
    slug: 'array-schema',
    title: 'Array schemas with indexed errors',
    language: 'ts',
    prompt: [
      'Export `type Schema<T> = { parse(input: unknown): T }`, `num()` (finite numbers only; otherwise `Error(\'expected number\')`) and `arr(item)`:',
      '',
      "- `arr<T>(item: Schema<T>): Schema<T[]>` accepts arrays only (otherwise `Error('expected array')`) and returns a **new** array of the parsed items.",
      "- When item `i` fails, it throws `Error('[' + i + ']: ' + innerMessage)`.",
    ].join('\n'),
    starter: L(
      'export type Schema<T> = { parse(input: unknown): T };',
      'export const num = (): Schema<number> => ({ parse: (input) => input as number });',
      'export function arr<T>(item: Schema<T>): Schema<T[]> {',
      '  return { parse: (input) => input as T[] };',
      '}',
    ),
    solution: L(
      'export type Schema<T> = { parse(input: unknown): T };',
      'export const num = (): Schema<number> => ({',
      '  parse(input) {',
      "    if (typeof input !== 'number' || !Number.isFinite(input)) throw new Error('expected number');",
      '    return input;',
      '  },',
      '});',
      'export function arr<T>(item: Schema<T>): Schema<T[]> {',
      '  return {',
      '    parse(input) {',
      "      if (!Array.isArray(input)) throw new Error('expected array');",
      '      return input.map((value, i) => {',
      '        try {',
      '          return item.parse(value);',
      '        } catch (error) {',
      "          throw new Error('[' + i + ']: ' + (error as Error).message);",
      '        }',
      '      });',
      '    },',
      '  };',
      '}',
    ),
    tests: [
      t('parses every item into a new array', has('arr') + 'const input = [1, 2, 3];\nconst out = mod.arr(mod.num()).parse(input);\nassert.deepStrictEqual(out, [1, 2, 3]);\nassert.notEqual(out, input);'),
      t('non-arrays are rejected', "for (const bad of [{ length: 1, 0: 1 }, '12', null]) assert.throws(() => mod.arr(mod.num()).parse(bad), { message: 'expected array' });"),
      t('the failing index is named', "assert.throws(() => mod.arr(mod.num()).parse([1, 'x', 3]), { message: '[1]: expected number' });"),
      t('nested arrays prefix every index', "assert.throws(() => mod.arr(mod.arr(mod.num())).parse([[1], [2, NaN]]), { message: '[1]: [1]: expected number' });"),
      t('an empty array is fine', 'assert.deepStrictEqual(mod.arr(mod.num()).parse([]), []);'),
    ],
    typeTests: types(
      "import { arr, num } from './solution';",
      'const nums = arr(num()).parse([1]);',
      'type T1 = Expect<Equal<typeof nums, number[]>>;',
    ),
    hints: ['`Array.isArray` is the only reliable array check; an object with a `length` is not an array.', 'Map with the index and wrap each `item.parse` in try/catch.'],
    explanation: 'Composing schemas is what makes the approach scale: `arr(arr(num()))` works with no new code, and each layer adds its index to the error path. Accepting array-like objects or returning the input array itself would let unchecked data through.',
    skills: ['crud-validation', 'generics'],
    reviewOf: ref(M, 'schema-parsers', 'mini-schema'),
  }),
  typedFlashcard({
    slug: 'card-strip-keys',
    front: 'A schema parser returns a new object containing only the keys its shape lists. What attack does that stop?',
    back: '**Mass assignment**: extra fields such as `isAdmin: true` or `ownerId` in a request body reaching the database.',
    accept: ['mass assignment', 'mass-assignment', 'over-posting', 'overposting'],
    explanation: 'Copying `req.body` straight into an update lets a client set fields it should never control. Stripping unknown keys at the boundary closes that hole for every route that uses the schema.',
  }),
]);

// ---------------------------------------------------------------- Lesson 2: Result types
const results = lesson('result-types', 'Result Types for Expected Failures', `
## Errors you expect are data

Some failures are part of normal operation: a port number that is not a number, an expired coupon, a duplicate email. Throwing for them makes every caller remember a \`try\`, and the compiler cannot remind them. A **Result** puts the failure in the return type:

~~~ts
type Result<T, E = string> = { ok: true; value: T } | { ok: false; error: E };

function parsePort(raw: string): Result<number> {
  if (!/^\\d+$/.test(raw)) return { ok: false, error: 'not a number' };
  const port = Number(raw);
  if (port < 1 || port > 65535) return { ok: false, error: 'out of range' };
  return { ok: true, value: port };
}

const r = parsePort(input);
if (!r.ok) return res.status(400).json({ error: r.error });
listen(r.value);   // r narrowed to the ok member: value is a number
~~~

The \`ok\` tag is a discriminant, so reading \`r.value\` without checking \`r.ok\` first is a compile error. That is the whole point: the compiler makes callers handle the failure.

Keep \`throw\` for bugs and broken infrastructure (a dropped database connection) that the caller cannot sensibly handle on the spot.

### Collecting results

Validating a list often wants **all** the errors, not just the first: run every item, then return either all the values or all the errors, in order.

### Common mistakes

- \`parseInt('80a')\` is \`80\`: check the whole string before converting.
- Checking \`if (r.error)\`: an empty-string error is falsy. Check the tag.
- Returning \`{ ok: false }\` without an error, so the 400 response cannot say what was wrong.
`, [
  quiz({
    slug: 'quiz-throw-or-result',
    prompt: 'Which failure is the best fit for a `Result` return value rather than a thrown error?',
    options: [
      'A coupon code entered at checkout has expired',
      'The database connection pool is exhausted',
      'A required environment variable is missing at startup',
      'A function receives an argument its types forbid',
    ],
    answer: 0,
    hints: ['Which one is an expected outcome the caller should turn into a message?'],
    explanation: 'An expired coupon is an ordinary business outcome the caller turns into a message, so it belongs in the return type. Pool exhaustion, missing configuration and contract violations are not something the immediate caller can fix; throwing (and failing loudly) is right for them.',
    skills: ['error-handling'],
  }),
  fnEx({
    slug: 'parse-port',
    title: 'parsePort returns a Result',
    language: 'ts',
    prompt: [
      'Export `type Result<T, E = string> = { ok: true; value: T } | { ok: false; error: E }` and `function parsePort(raw: string): Result<number>`.',
      '',
      "- `raw` must be digits only (no spaces, signs or decimals); otherwise `{ ok: false, error: 'not a number' }`.",
      "- The port must be 1 to 65535; otherwise `{ ok: false, error: 'out of range' }`.",
      '- Otherwise `{ ok: true, value: port }`.',
    ].join('\n'),
    fn: 'parsePort',
    starter: L(
      'export type Result<T, E = string> = { ok: true; value: T } | { ok: false; error: E };',
      'export function parsePort(raw: string): Result<number> {',
      '  // your code here',
      "  return { ok: false, error: 'not a number' };",
      '}',
    ),
    solution: L(
      'export type Result<T, E = string> = { ok: true; value: T } | { ok: false; error: E };',
      'export function parsePort(raw: string): Result<number> {',
      "  if (!/^\\d+$/.test(raw)) return { ok: false, error: 'not a number' };",
      '  const port = Number(raw);',
      "  if (port < 1 || port > 65535) return { ok: false, error: 'out of range' };",
      '  return { ok: true, value: port };',
      '}',
    ),
    cases: [
      { args: ['8080'], expect: { ok: true, value: 8080 } },
      { args: ['80a'], expect: { ok: false, error: 'not a number' } },
      { args: ['0'], expect: { ok: false, error: 'out of range' }, label: 'zero is not a port' },
      { args: ['65536'], expect: { ok: false, error: 'out of range' }, label: 'one above the maximum' },
      { args: ['65535'], expect: { ok: true, value: 65535 }, label: 'the maximum' },
      { args: ['1'], expect: { ok: true, value: 1 }, label: 'the minimum' },
      { args: [' 22 '], expect: { ok: false, error: 'not a number' }, label: 'spaces are not digits' },
      { args: [''], expect: { ok: false, error: 'not a number' }, label: 'edge: empty' },
      { args: ['1.5'], expect: { ok: false, error: 'not a number' }, label: 'no decimals' },
    ],
    typeTests: types(
      "import { parsePort } from './solution';",
      "const r = parsePort('1');",
      'if (r.ok) { const n: number = r.value; }',
      'else {',
      '  const e: string = r.error;',
      '  // @ts-expect-error: no value on the error member',
      '  r.value;',
      '}',
    ),
    hints: ['`parseInt(\'80a\')` is 80 and `Number(\' 22 \')` is 22. Test the whole string with `/^\\d+$/` first.', 'Then check the range 1 to 65535 inclusive.'],
    explanation: 'Checking the text with an anchored digits pattern before converting is what rejects `80a`, ` 22 ` and `1.5`, which `parseInt` and `Number` would each partly accept. The discriminated `ok` tag means the caller cannot reach `value` without handling the error branch first.',
    skills: ['error-handling', 'crud-validation'],
  }),
  fnEx({
    slug: 'all-results',
    title: 'Collect every error',
    language: 'ts',
    prompt: [
      'Export the `Result` type from the previous exercise and `function all<T, E>(results: readonly Result<T, E>[]): Result<T[], E[]>`:',
      '',
      '- When every result is ok, return `{ ok: true, value: [...values in order] }` (an empty input gives an empty array).',
      '- Otherwise return `{ ok: false, error: [...every error in order] }`.',
    ].join('\n'),
    fn: 'all',
    starter: L(
      'export type Result<T, E = string> = { ok: true; value: T } | { ok: false; error: E };',
      'export function all<T, E>(results: readonly Result<T, E>[]): Result<T[], E[]> {',
      '  // your code here',
      '  return { ok: true, value: [] };',
      '}',
    ),
    solution: L(
      'export type Result<T, E = string> = { ok: true; value: T } | { ok: false; error: E };',
      'export function all<T, E>(results: readonly Result<T, E>[]): Result<T[], E[]> {',
      '  const values: T[] = [];',
      '  const errors: E[] = [];',
      '  for (const r of results) {',
      '    if (r.ok) values.push(r.value);',
      '    else errors.push(r.error);',
      '  }',
      '  return errors.length ? { ok: false, error: errors } : { ok: true, value: values };',
      '}',
    ),
    cases: [
      { args: [[{ ok: true, value: 1 }, { ok: true, value: 2 }]], expect: { ok: true, value: [1, 2] } },
      { args: [[{ ok: true, value: 1 }, { ok: false, error: 'a' }, { ok: false, error: 'b' }]], expect: { ok: false, error: ['a', 'b'] } },
      { args: [[]], expect: { ok: true, value: [] }, label: 'edge: no results' },
      { args: [[{ ok: false, error: '' }]], expect: { ok: false, error: [''] }, label: 'an empty error message is still an error' },
      { args: [[{ ok: true, value: 0 }, { ok: true, value: false }]], expect: { ok: true, value: [0, false] }, label: 'falsy values are values' },
    ],
    typeTests: types(
      "import { all, type Result } from './solution';",
      'declare const rs: Result<number, string>[];',
      'const r = all(rs);',
      'type T1 = Expect<Equal<typeof r, Result<number[], string[]>>>;',
    ),
    hints: ['Split the results into values and errors by checking `r.ok`, not by checking `r.error`.', 'Collect both lists in one loop, then return the errors when there is at least one, otherwise the values.'],
    explanation: 'Branching on the `ok` tag handles `\'\'` errors and `0` or `false` values correctly; truthiness checks on `error` or `value` get both wrong. Returning every error lets a form show all problems at once instead of one per submit.',
    skills: ['error-handling'],
  }),
  spotEx({
    slug: 'spot-results-filter',
    prompt: '`all([{ ok: true, value: 1 }, { ok: false, error: "bad" }])` returns `{ ok: false, error: [undefined] }` instead of `{ ok: false, error: ["bad"] }`. Which line is wrong?',
    code: code`
      export function all(results) {
        if (results.every((r) => r.ok)) {
          return { ok: true, value: results.map((r) => r.value) };
        }
        const errors = results.filter((r) => r.ok).map((r) => r.error);
        return { ok: false, error: errors };
      }
    `,
    bugLines: [5],
    hints: ['Which results should the error list come from?'],
    explanation: 'Line 5 keeps the ok results and reads their (missing) `error` field. It must keep the failures: `results.filter((r) => !r.ok)`. In TypeScript the narrowing would have flagged `r.error` on an ok member.',
    skills: ['error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-handle-result',
    prompt: 'Arrange the route handler lines so a bad port becomes a 400 and a good one is used.',
    lines: [
      'app.post(\'/listen\', (req, res) => {',
      '  const r = parsePort(String(req.body.port));',
      '  if (!r.ok) return res.status(400).json({ error: r.error });',
      '  servers.start(r.value);',
      '  res.status(201).json({ port: r.value });',
      '});',
    ],
    hints: ['Handle the failure first, then use the narrowed value.'],
    explanation: 'Returning early on `!r.ok` narrows `r` to the ok member for the rest of the handler, so `r.value` is a number with no casts.',
  }),
]);

// ---------------------------------------------------------------- Lesson 3: typed events
const events = lesson('typed-events', 'A Typed Event Emitter', `
## Event names and payloads that match

An event bus usually starts as \`on(name: string, fn: (payload: any) => void)\`. Every subscriber then guesses the payload shape, and a typo in an event name subscribes to nothing. A **type map** fixes both:

~~~ts
type AppEvents = {
  'todo:saved': { id: number; title: string };
  'todo:deleted': { id: number };
};

function createEmitter<Events extends Record<string, unknown>>() {
  const listeners: { [K in keyof Events]?: ((payload: Events[K]) => void)[] } = {};
  return {
    on<K extends keyof Events>(name: K, fn: (payload: Events[K]) => void) { /* ... */ },
    emit<K extends keyof Events>(name: K, payload: Events[K]) { /* ... */ },
  };
}

const bus = createEmitter<AppEvents>();
bus.on('todo:saved', (p) => console.log(p.title));   // p: { id: number; title: string }
bus.emit('todo:deleted', { id: 'x' });               // compile error: id must be a number
~~~

\`K extends keyof Events\` ties the name to its payload: once the name is \`'todo:saved'\`, \`Events[K]\` is that event's payload type. The listener map is a mapped type over the same keys.

### Runtime details that bite

- \`on\` should return an **unsubscribe** function, so components can clean up (the effect-cleanup idea from React).
- \`emit\` should iterate over a **copy** of the listener list: a listener that unsubscribes itself during \`emit\` would otherwise shift the array and make the loop skip the next listener.

### Common mistakes

- \`Events extends Record<string, any>\` plus \`(payload: any)\` listeners, which compiles everything and checks nothing.
- Forgetting to unsubscribe, so listeners pile up on every mount.
- Mutating the listener array while iterating over it.
`, [
  quiz({
    slug: 'quiz-keyof-link',
    prompt: 'In `emit<K extends keyof Events>(name: K, payload: Events[K])`, what makes `emit(\'todo:saved\', { id: 1 })` a compile error when `todo:saved` needs `{ id; title }`?',
    options: [
      '`K` becomes `\'todo:saved\'`, so `Events[K]` needs a title',
      '`keyof Events` checks the payload against every event type',
      'The compiler compares the payload with the first listener',
      'Nothing: payloads are only checked when a listener runs',
    ],
    answer: 0,
    hints: ['What is `K` once the first argument is a literal?'],
    explanation: 'The literal first argument fixes `K`, and the indexed access type `Events[K]` then demands exactly that event\'s payload. That one link between two parameters is what makes the whole emitter type-safe.',
    skills: ['generics'],
  }),
  codeEx({
    slug: 'typed-emitter',
    title: 'createEmitter with typed names and payloads',
    language: 'ts',
    prompt: [
      'Export `function createEmitter<Events extends Record<string, unknown>>()` returning `{ on, emit }`:',
      '',
      '- `on(name, fn)` registers `fn` for `name` and returns an unsubscribe function that removes exactly that listener.',
      '- `emit(name, payload)` calls every listener registered for `name` at the time `emit` starts, in registration order, and returns how many it called.',
      '- A listener that unsubscribes itself (or another listener) during `emit` must not cause a listener registered for that emit to be skipped.',
      '- Names and payloads are typed from `Events`: a wrong payload or an unknown name must not compile.',
    ].join('\n'),
    starter: L(
      'export function createEmitter<Events extends Record<string, unknown>>() {',
      '  return {',
      '    on(name: string, fn: (payload: any) => void): () => void { return () => {}; },',
      '    emit(name: string, payload: any): number { return 0; },',
      '  };',
      '}',
    ),
    solution: L(
      'export function createEmitter<Events extends Record<string, unknown>>() {',
      '  const listeners: { [K in keyof Events]?: ((payload: Events[K]) => void)[] } = {};',
      '  return {',
      '    on<K extends keyof Events>(name: K, fn: (payload: Events[K]) => void): () => void {',
      '      (listeners[name] ??= []).push(fn);',
      '      return () => {',
      '        listeners[name] = (listeners[name] ?? []).filter((f) => f !== fn);',
      '      };',
      '    },',
      '    emit<K extends keyof Events>(name: K, payload: Events[K]): number {',
      '      const current = [...(listeners[name] ?? [])];',
      '      for (const fn of current) fn(payload);',
      '      return current.length;',
      '    },',
      '  };',
      '}',
    ),
    tests: [
      t('listeners run in order and emit counts them', has('createEmitter') + "const bus = mod.createEmitter();\nconst seen = [];\nbus.on('saved', (p) => seen.push('a' + p.id));\nbus.on('saved', (p) => seen.push('b' + p.id));\nassert.equal(bus.emit('saved', { id: 1 }), 2);\nassert.deepStrictEqual(seen, ['a1', 'b1']);"),
      t('unsubscribe removes only that listener', "const bus = mod.createEmitter();\nconst seen = [];\nconst off = bus.on('x', () => seen.push('a'));\nbus.on('x', () => seen.push('b'));\noff();\nbus.emit('x', null);\nassert.deepStrictEqual(seen, ['b']);"),
      t('unsubscribing during emit skips nobody', "const bus = mod.createEmitter();\nconst seen = [];\nconst off = bus.on('x', () => { seen.push('a'); off(); });\nbus.on('x', () => seen.push('b'));\nbus.on('x', () => seen.push('c'));\nbus.emit('x', null);\nassert.deepStrictEqual(seen, ['a', 'b', 'c']);\nbus.emit('x', null);\nassert.deepStrictEqual(seen, ['a', 'b', 'c', 'b', 'c']);"),
      t('no listeners means 0', "assert.equal(mod.createEmitter().emit('nobody', 1), 0);"),
    ],
    typeTests: types(
      "import { createEmitter } from './solution';",
      'const bus = createEmitter<{ saved: { id: number }; closed: undefined }>();',
      "bus.on('saved', (p) => { const n: number = p.id; });",
      '// @ts-expect-error: wrong payload type',
      "bus.emit('saved', { id: 'x' });",
      '// @ts-expect-error: unknown event name',
      "bus.on('nope', () => {});",
    ),
    hints: ['Type both methods with `<K extends keyof Events>` and use `Events[K]` for the payload.', 'In `emit`, iterate over a copy (`[...list]`) so unsubscribing mid-loop cannot shift the array under you.'],
    explanation: 'The generic `K` links the name argument to `Events[K]`, so the payload and the listener parameter are checked against the map. At runtime, the copy in `emit` is the detail that matters: iterating the live array while a listener removes itself shifts the indexes and silently skips the next listener.',
    skills: ['generics', 'event-driven'],
  }),
  fillEx({
    slug: 'fill-emitter-types',
    prompt: 'Complete the typed `on` signature.',
    template: 'on<K extends ___ Events>(name: K, fn: (payload: Events[___]) => void): () => void',
    blanks: [['keyof'], ['K']],
    hints: ['The name is one of the map\'s keys; the payload is the map indexed by that key.'],
    explanation: '`K extends keyof Events` restricts the name, and `Events[K]` gives the payload type for exactly that name.',
  }),
  outputEx({
    slug: 'out-live-array',
    prompt: 'This emitter iterates over its live listener array. What does it print?',
    code: code`
      const listeners = [];
      const off = (fn) => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
      const a = () => { console.log('a'); off(a); };
      const b = () => console.log('b');
      const c = () => console.log('c');
      listeners.push(a, b, c);
      for (let i = 0; i < listeners.length; i++) listeners[i]();
      console.log(listeners.length);
    `,
    hints: ['After `a` removes itself, which listener is at index 1?'],
    explanation: 'When `a` runs at index 0 it removes itself, so `b` moves to index 0 and `c` to index 1. The loop continues at index 1 and calls `c`: `b` is skipped. Iterating over a copy (`[...listeners]`) fixes it.',
    skills: ['event-driven'],
  }),
  stepsEx({
    slug: 'steps-emitter-types',
    prompt: 'Trace how the compiler checks `bus.emit(\'todo:saved\', { id: 1 })` with `AppEvents = { \'todo:saved\': { id: number; title: string }; \'todo:deleted\': { id: number } }`.',
    steps: [
      { text: '`emit<K extends keyof AppEvents>(name: K, payload: AppEvents[K])` is called with the literal `\'todo:saved\'`.', question: 'What is `K` inferred as?', options: ["`'todo:saved'`", '`keyof AppEvents`', '`string`', "`'todo:deleted'`"], answer: 0 },
      { text: '`K` is the literal `\'todo:saved\'`, so the payload parameter has type `AppEvents[\'todo:saved\']`.', question: 'Does `{ id: 1 }` satisfy it?', options: ['No: `title` is missing', 'Yes: `id` is a number', 'Yes: extra keys are allowed', 'No: `id` must be a string'], answer: 0 },
      { text: 'The payload type is `{ id: number; title: string }`, and `{ id: 1 }` has no `title`, so the call is a compile error naming the missing property.' },
    ],
    hints: ['Fix `K` first; everything else follows from it.'],
    explanation: 'Generic inference from the first argument, followed by an indexed access type for the second, is the pattern behind typed emitters, typed routers and typed query keys.',
    skills: ['generics'],
  }),
]);

// ---------------------------------------------------------------- Lesson 4: typed configuration
const config = lesson('typed-config', 'Typed Configuration from the Environment', `
## process.env is the least typed object in your app

Every value in \`process.env\` is \`string | undefined\`. Code that reads \`process.env.PORT\` deep inside a handler gets a string (so \`PORT + 1\` is \`'80801'\`), finds out about a missing variable only when that handler first runs, and spreads configuration reads across the code base.

The fix is a boundary like any other: **parse the environment once at startup** into a typed, frozen config object, and fail fast with every problem listed.

~~~ts
type Config = { port: number; databaseUrl: string; logLevel: 'debug' | 'info' | 'warn' | 'error' };

const config = parseConfig(process.env);   // throws at startup if anything is wrong
app.listen(config.port);                   // a number, guaranteed
~~~

Walk through what \`parseConfig\` does: read each variable, convert it (\`Number\` for the port, an allowlist for the level), apply defaults for optional ones, collect **all** errors rather than stopping at the first (fixing one variable per deploy is slow), and return a \`Readonly<Config>\`. The rest of the code imports \`config\` and never touches \`process.env\` again.

### Common mistakes

- \`Number(process.env.PORT || 3000)\` without a check: \`PORT=abc\` becomes \`NaN\` and the server listens on a random port.
- Treating an empty string as set: \`DATABASE_URL=\` is not a URL.
- Failing on the first error, so a deploy needs one restart per missing variable.
- Reading \`process.env\` at module load in libraries, which makes them impossible to test.
`, [
  quiz({
    slug: 'quiz-env-types',
    prompt: 'What is the TypeScript type of `process.env.PORT` with `@types/node`?',
    options: ['`string | undefined`', '`number | undefined`', '`string`', '`number`'],
    answer: 0,
    hints: ['Environment variables are text, and any of them may be missing.'],
    explanation: 'Every environment variable is a string, and the compiler cannot know which ones are set, so each read is `string | undefined`. Converting and checking them once at startup turns that into a precise `Config` type.',
    skills: ['type-narrowing'],
  }),
  fnEx({
    slug: 'parse-config',
    title: 'Parse the environment into a typed config',
    language: 'ts',
    prompt: [
      "Export `type Config = { port: number; databaseUrl: string; logLevel: 'debug' | 'info' | 'warn' | 'error' }` and `function parseConfig(env: Record<string, string | undefined>): Config`.",
      '',
      '- `PORT`: optional, default 3000; when set it must be digits only and 1 to 65535.',
      '- `DATABASE_URL`: required and non-empty after trimming; it must start with `postgres://` or `postgresql://`.',
      "- `LOG_LEVEL`: optional, default `'info'`; one of the four levels (case-insensitive).",
      '- Collect **every** problem; if there are any, throw an `Error` whose message is the problems joined with `; `, in the order PORT, DATABASE_URL, LOG_LEVEL, each as `NAME: reason`. Otherwise return the config, frozen with `Object.freeze`.',
    ].join('\n'),
    fn: 'parseConfig',
    starter: L(
      "export type Config = { port: number; databaseUrl: string; logLevel: 'debug' | 'info' | 'warn' | 'error' };",
      'export function parseConfig(env: Record<string, string | undefined>): Config {',
      "  return { port: Number(env.PORT || 3000), databaseUrl: env.DATABASE_URL ?? '', logLevel: 'info' };",
      '}',
    ),
    solution: L(
      "export type Config = { port: number; databaseUrl: string; logLevel: 'debug' | 'info' | 'warn' | 'error' };",
      "const LEVELS = ['debug', 'info', 'warn', 'error'] as const;",
      '',
      'export function parseConfig(env: Record<string, string | undefined>): Config {',
      '  const problems: string[] = [];',
      '  let port = 3000;',
      '  if (env.PORT !== undefined) {',
      "    if (!/^\\d+$/.test(env.PORT) || Number(env.PORT) < 1 || Number(env.PORT) > 65535) problems.push('PORT: must be a number from 1 to 65535');",
      '    else port = Number(env.PORT);',
      '  }',
      "  const databaseUrl = (env.DATABASE_URL ?? '').trim();",
      "  if (!databaseUrl) problems.push('DATABASE_URL: is required');",
      "  else if (!/^postgres(ql)?:\\/\\//.test(databaseUrl)) problems.push('DATABASE_URL: must start with postgres://');",
      "  const rawLevel = (env.LOG_LEVEL ?? 'info').toLowerCase();",
      "  const logLevel = LEVELS.find((level) => level === rawLevel);",
      "  if (!logLevel) problems.push('LOG_LEVEL: must be one of ' + LEVELS.join(', '));",
      "  if (problems.length || !logLevel) throw new Error(problems.join('; '));",
      '  return Object.freeze({ port, databaseUrl, logLevel });',
      '}',
    ),
    cases: [
      { args: [{ DATABASE_URL: 'postgres://db/app' }], expect: { port: 3000, databaseUrl: 'postgres://db/app', logLevel: 'info' } },
      { args: [{ PORT: '8080', DATABASE_URL: ' postgresql://db/app ', LOG_LEVEL: 'WARN' }], expect: { port: 8080, databaseUrl: 'postgresql://db/app', logLevel: 'warn' } },
      { args: [{ PORT: '65535', DATABASE_URL: 'postgres://x' }], expect: { port: 65535, databaseUrl: 'postgres://x', logLevel: 'info' }, label: 'the highest port' },
      { args: [{ PORT: '1', DATABASE_URL: 'postgres://x', LOG_LEVEL: 'debug' }], expect: { port: 1, databaseUrl: 'postgres://x', logLevel: 'debug' }, label: 'the lowest port' },
    ],
    check: (c, i) => (i === 0 ? [
      "assert.ok(Object.isFrozen(mod.parseConfig({ DATABASE_URL: 'postgres://db' })), 'freeze the config');",
      "assert.throws(() => mod.parseConfig({ PORT: 'abc', LOG_LEVEL: 'loud' }), { message: 'PORT: must be a number from 1 to 65535; DATABASE_URL: is required; LOG_LEVEL: must be one of debug, info, warn, error' });",
      "assert.throws(() => mod.parseConfig({ PORT: '0', DATABASE_URL: 'mysql://db' }), { message: 'PORT: must be a number from 1 to 65535; DATABASE_URL: must start with postgres://' });",
      "assert.throws(() => mod.parseConfig({ DATABASE_URL: '   ' }), { message: 'DATABASE_URL: is required' });",
      "assert.throws(() => mod.parseConfig({ PORT: '80.5', DATABASE_URL: 'postgres://db' }), /PORT/);",
      "assert.throws(() => mod.parseConfig({ PORT: '65536', DATABASE_URL: 'postgres://db' }), /PORT/, 'one above the highest port');",
    ].join('\n') : ''),
    typeTests: types(
      "import { parseConfig, type Config } from './solution';",
      "const c = parseConfig({ DATABASE_URL: 'postgres://db' });",
      'const p: number = c.port;',
      "type T1 = Expect<Equal<Config['logLevel'], 'debug' | 'info' | 'warn' | 'error'>>;",
    ),
    hints: ['Collect messages in an array as you check each variable, then throw once at the end with `join(\'; \')`.', 'Use an anchored digits pattern for PORT, `trim()` the URL before checking it, and find the level in a `const` list so its type is the union.'],
    explanation: 'Parsing configuration once at startup turns every later `process.env` read into a typed property, and failing with all problems at once saves a deploy per missing variable. `LEVELS.find(...)` on an `as const` tuple returns the literal union type, so no cast is needed for `logLevel`; freezing stops code from "fixing" config at runtime.',
    skills: ['crud-validation', 'type-narrowing'],
  }),
  outputEx({
    slug: 'out-env-strings',
    prompt: 'What does this print?',
    code: code`
      const env = { PORT: '8080', WORKERS: '' };
      console.log(env.PORT + 1);
      console.log(Number(env.WORKERS || 4), Number(env.WORKERS ?? 4));
      console.log(Number('abc') > 0, Number('abc') < 0);
    `,
    hints: ['Environment values are strings, and `??` only replaces null and undefined.'],
    explanation: '`\'8080\' + 1` concatenates to `80801`. An empty string is falsy, so `||` falls back to 4 while `??` keeps `\'\'`, which converts to 0. `NaN` compares false both ways, so `Number(\'abc\')` slips through range checks written as `if (port < 1)`.',
  }),
  fillEx({
    slug: 'fill-config-level',
    prompt: 'Complete the level parsing so `logLevel` has the union type without a cast.',
    template: "const LEVELS = ['debug', 'info', 'warn', 'error'] as ___;\nconst logLevel = LEVELS.___((level) => level === raw);",
    blanks: [['const'], ['find']],
    hints: ['Keep the literal types of the list; then search it.'],
    explanation: '`as const` makes the list a readonly tuple of literals, so `find` returns `\'debug\' | \'info\' | \'warn\' | \'error\' | undefined`; one undefined check then gives the exact union.',
  }),
  spotEx({
    slug: 'spot-nan-port',
    prompt: 'A deploy with `PORT=8O80` (a letter O) starts the server on a random port, and the health check fails. Which line lets it through?',
    code: code`
      export function parseConfig(env) {
        const port = Number(env.PORT ?? 3000);
        if (port < 1 || port > 65535) throw new Error('PORT out of range');
        if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required');
        return Object.freeze({ port, databaseUrl: env.DATABASE_URL });
      }
    `,
    bugLines: [3],
    hints: ['What is `Number(\'8O80\')`, and how does it compare with 1?'],
    explanation: '`Number(\'8O80\')` is `NaN`, and every comparison with `NaN` is false, so line 3 never throws and the server calls `listen(NaN)`, which picks a random port. Check the text first (`/^\\d+$/`) or test `Number.isInteger(port)`.',
    skills: ['crud-validation'],
  }),
]);

export default module_(M, 'Typed Boundaries', [schemas, results, events, config]);
