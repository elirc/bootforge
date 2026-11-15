import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for TypeScript for Applications: the whole course, practiced through
// recall, Parsons problems, completion, spot-the-bug, matching, and worked examples.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: generics, constraints, utility types, discriminated unions, reducers, runtime validation, DTOs, and typed messages. **Answer it in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading your notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *What does \`K extends keyof T\` mean in \`getProp<T, K extends keyof T>(obj: T, key: K)\`?*

1. Commit to an answer first, for example "K is one of T's keys".
2. Flip: \`K\` must be one of the property names of \`T\`, so the compiler rejects \`getProp(user, 'nmae')\`, and the return type \`T[K]\` is the type of exactly that property.
3. You had the first half but not the \`T[K]\` part, so be honest: that is **Got it** at best, and **Again** if you could not have said anything about the return type.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Reciting the syntax without the reason. For TypeScript, the "why" (what the compiler can now check) is the part you will need at work.
`, [
  flashcard({ slug: 'card-unknown-vs-any', front: 'What is the difference between `unknown` and `any`?', back: 'Both accept any value. `any` turns type checking off, so you can call anything on it. `unknown` lets you do nothing until you narrow it with a check such as `typeof` or a type guard.', explanation: 'Use `unknown` for data you have not checked yet (JSON, user input). The compiler then forces you to validate before use.', skills: ['type-narrowing'] }),
  flashcard({ slug: 'card-typeof-object', front: 'Why is `typeof x === "object"` not enough to know `x` is a plain object?', back: 'It is also `true` for `null` and for arrays. Add `x !== null` and `!Array.isArray(x)`.', explanation: 'Forgetting the null check is the classic crash: `Object.keys(null)` throws.', skills: ['type-narrowing'] }),
  flashcard({ slug: 'card-why-generics', front: 'What problem does a type parameter like `<T>` solve that `any` does not?', back: 'It keeps the connection between input and output types. `first<T>(items: T[]): T | undefined` returns a `number` for a `number[]`. With `any`, the result type is lost.', explanation: 'Generics let one function work for many types while the caller still gets precise types back.', skills: ['generics'] }),
  flashcard({ slug: 'card-inference', front: 'When do you need to write a type argument explicitly, as in `createStack<number>()`?', back: 'When the compiler has nothing to infer it from. `identity(5)` infers `T = number` from the argument, but `createStack()` takes no arguments, so `T` would default to `unknown`.', explanation: 'Let inference work when there is an argument of type `T`. Spell the type out when there is not.', skills: ['generics'] }),
  flashcard({ slug: 'card-constraint', front: 'What does `<T extends { length: number }>` allow inside the function?', back: 'Reading `.length` on a value of type `T`. Callers may pass any type that has a numeric `length`: strings, arrays, or objects like `{ length: 3 }`.', explanation: 'A constraint is a minimum shape. It tells the compiler what every possible `T` can do.', skills: ['generics'] }),
  flashcard({ slug: 'card-keyof', front: 'What type is `keyof User` for `type User = { id: number; name: string }`?', back: "The union of its property names: `'id' | 'name'`.", explanation: '`keyof` turns an object type into a union of string literal types, which is what makes typed property access possible.', skills: ['generics'] }),
  flashcard({ slug: 'card-indexed-access', front: 'In `getProp<T, K extends keyof T>(obj: T, key: K): T[K]`, what is `T[K]`?', back: "An indexed access type: the type of property `K` on `T`. `getProp(user, 'id')` returns `number`, and `getProp(user, 'name')` returns `string`.", explanation: 'Pairing `K extends keyof T` with `T[K]` makes both the key and the result type precise.', skills: ['generics'] }),
  flashcard({ slug: 'card-closure-privacy', front: 'In a `createStack<T>()` factory, why is the `items` array private?', back: 'It is a local variable captured by the returned methods (a closure). Only `push`, `pop`, and the other methods can reach it. No outside code can.', explanation: 'Closures give factories real privacy with no `class` and no `private` keyword.', skills: ['closures'] }),
  flashcard({ slug: 'card-leak-internal', front: 'Why should `toArray()` on a stack return `[...items]` instead of `items`?', back: 'Returning the internal array lets callers push into it or reorder it, which corrupts the stack. A copy keeps the stack in control of its own state.', explanation: 'Leaking a reference to internal state is the most common way factory privacy breaks.', skills: ['closures'] }),
  flashcard({ slug: 'card-partial', front: 'What does `Partial<User>` produce, and where is it useful?', back: 'The same type with every property optional. It is the natural type for a patch or for overrides, as in `update(user, patch: Partial<User>)`.', explanation: 'Partial lets callers send only the fields they want to change.', skills: ['generics'] }),
  flashcard({ slug: 'card-pick-omit', front: 'What is the difference between `Pick<T, K>` and `Omit<T, K>`?', back: "`Pick` keeps only the listed keys. `Omit` keeps every key except the listed ones. `Omit<User, 'passwordHash'>` is a safe public user type.", explanation: 'Choose whichever list is shorter and more stable. Omit is handy for removing one sensitive field.' }),
  flashcard({ slug: 'card-record', front: 'What does `Record<string, number>` describe?', back: 'An object whose keys are strings and whose values are all numbers, such as a count table `{ apple: 3, pear: 1 }`.', explanation: 'Record is the go-to type for lookup tables and grouping results.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-readonly-shallow', front: 'Does `Readonly<Config>` stop `config.db.host = "x"` at runtime?', back: 'No, for two reasons. `Readonly` is compile-time only, and it is shallow, so nested objects stay writable. Use `Object.freeze` (also shallow) for a runtime guard.', explanation: 'Types disappear when TypeScript compiles to JavaScript. Only runtime code such as `Object.freeze` changes behavior.', skills: ['immutability'] }),
  flashcard({ slug: 'card-discriminated-union', front: 'What makes a union a *discriminated* union?', back: "Every member has the same property (for example `kind`) with a different literal type: `{ kind: 'circle'; radius: number } | { kind: 'rect'; width: number; height: number }`.", explanation: 'Checking the discriminant narrows the whole object to one member, so each branch sees the right fields.', skills: ['discriminated-unions'] }),
  flashcard({ slug: 'card-never-exhaustive', front: 'How does `const unreachable: never = shape;` in a `default` branch help?', back: 'If every case is handled, `shape` is `never` there and the line compiles. Add a new member to the union and forget its case, and the assignment stops compiling.', explanation: 'An exhaustiveness check turns "I forgot a case" from a runtime bug into a compile error.', skills: ['discriminated-unions'] }),
  flashcard({ slug: 'card-reducer-rules', front: 'What are the rules for a reducer `(state, action) => state`?', back: 'It is pure: no mutation of `state`, no side effects, and the same inputs always give the same output. It returns a new object when something changes and the same `state` when nothing does.', explanation: 'Purity makes reducers trivial to test and lets callers detect change with `next !== prev`.', skills: ['reducers'] }),
  flashcard({ slug: 'card-impossible-states', front: 'Why model fetch state as a union instead of `isLoading`, `data`, and `error` fields?', back: "Separate flags allow impossible combinations, like loading and errored at once. A union such as `{ status: 'loading' } | { status: 'success'; data: T } | { status: 'error'; error: string }` only allows real states.", explanation: '"Make impossible states unrepresentable" removes a whole class of UI bugs.', skills: ['discriminated-unions'] }),
  flashcard({ slug: 'card-type-guard', front: 'What does the return type `value is User` do?', back: 'It makes the function a type guard. When it returns `true`, the compiler narrows the argument to `User` in the calling code.', explanation: 'A guard is an ordinary boolean function plus a promise to the compiler. Your runtime checks must keep that promise.', skills: ['type-narrowing'] }),
  flashcard({ slug: 'card-json-unknown', front: 'Why treat the result of `JSON.parse` as `unknown`?', back: 'The compiler cannot know what the text contains. `JSON.parse` returns `any`, so assigning it straight to `User` claims a shape nobody checked.', explanation: 'Types stop at the compiler. Data from outside must be validated at runtime before you trust it.', skills: ['crud-validation'] }),
  flashcard({ slug: 'card-parse-dont-validate', front: 'What does "parse, don\'t validate" mean for a function like `parseUser`?', back: 'Return either a typed value or an error (for example `{ ok: true, value }` or `{ ok: false, error }`), instead of a bare boolean. Callers then hold a value whose type proves it was checked.', explanation: 'A parse result carries the evidence of validation with the data, so nothing downstream has to check again.', skills: ['crud-validation'] }),
  flashcard({ slug: 'card-dto', front: 'What is a DTO, and why keep it separate from your internal model?', back: 'A data transfer object is the exact shape sent over the wire. Keeping it separate lets the database row and internal model change without breaking API clients, and keeps fields like `password_hash` from leaking.', explanation: 'An explicit mapping function (`toUserDto`) is the one place where the two shapes meet.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-case-boundary', front: 'Where should `user_id` become `userId`?', back: 'Once, at the boundary: when rows come out of the database or JSON arrives from an API. Inside the app, use one naming style.', explanation: 'Converting at the edge keeps the rest of the code consistent and stops two spellings of one field from spreading.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-envelope', front: 'Name the fields of a typical `Envelope<T>` for broker messages and what each is for.', back: '`id` to detect duplicates, `type` to route, `version` to pick the payload shape, `at` for when it happened, and `payload: T` for the data itself.', explanation: 'Only the payload varies between messages, which is why it is the generic part.', skills: ['generics'] }),
  flashcard({ slug: 'card-upcast', front: 'What is upcasting a message?', back: 'Converting an old version of a payload (v1) to the latest shape (v2) at the boundary, so the rest of the consumer only handles one shape.', explanation: 'Producers and consumers deploy at different times, so a consumer must read old versions for a while.', skills: ['discriminated-unions'] }),
  flashcard({ slug: 'card-at-least-once', front: 'Most brokers deliver *at least once*. What must a consumer do about it?', back: 'Expect duplicates. Remember processed message `id`s and skip repeats, or make the handler idempotent so a repeat has no extra effect.', explanation: 'Exactly-once delivery is rare. Deduplication by id is the standard defense.', skills: ['idempotency'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct TypeScript solution, scrambled. Your job is to put them in order. It isolates **program structure**: which declaration comes first, what belongs inside a loop or a \`switch\`, and where the value is returned. You don't have to recall syntax from scratch.

Some problems include **distractors**: plausible lines that do not belong. Often the distractor is the version with a weaker type (\`any\`, \`boolean\` instead of a type guard) or a line that mutates when the function should copy. Leave them out.

### Worked example

Goal: \`lastOrNull<T>(items: T[]): T | null\`. Scrambled:

\`\`\`ts
  return items[items.length - 1];
}
function lastOrNull<T>(items: T[]): T | null {
  if (items.length === 0) return null;
\`\`\`

Reasoning: the signature with its type parameter comes first and the closing brace last. The empty-array guard must run before the indexing line, because \`items[-1]\` would be \`undefined\`, not \`null\`. So the order is signature, guard, return, brace.

### Common mistakes

- Ignoring indentation. Deeper lines live inside a block.
- Picking the distractor with a looser type because "it would still run". These problems also test whether the types say what the code does.
- In a \`switch\`, forgetting that the prompt fixes the case order. Follow the order the union lists its members.
`, [
  parsonsEx({
    slug: 'parsons-last-or-null', title: 'lastOrNull', difficulty: 1,
    prompt: 'Arrange the lines into `lastOrNull<T>(items)`, which returns the last element, or `null` for an empty array.',
    lines: ['function lastOrNull<T>(items: T[]): T | null {', '  if (items.length === 0) return null;', '  return items[items.length - 1];', '}'],
    hints: ['Guard the empty case before you index.'],
    explanation: 'The guard returns `null` before the indexing line runs. Without it, `items[-1]` would be `undefined`, which does not match the declared `T | null`.',
    skills: ['generics'],
  }),
  parsonsEx({
    slug: 'parsons-map-array', title: 'mapArray with two type parameters',
    prompt: 'Arrange the lines into `mapArray<T, U>(items, fn)`, which returns a new array of `fn(item)` results.',
    lines: ['function mapArray<T, U>(items: T[], fn: (item: T) => U): U[] {', '  const out: U[] = [];', '  for (const item of items) {', '    out.push(fn(item));', '  }', '  return out;', '}'],
    distractors: ['  const out: T[] = [];'],
    hints: ['What type do the values pushed into `out` have?', '`fn` returns `U`, so the output array holds `U`s.'],
    explanation: 'The output holds what `fn` returns, which is `U`, so `out` is `U[]`. The `T[]` distractor would make the push of a `U` a compile error whenever `T` and `U` differ.',
    skills: ['generics', 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-min-by', title: 'minBy',
    prompt: 'Arrange the lines into `minBy<T>(items, score)`, which returns the item with the lowest score, or `undefined` for an empty array.',
    lines: ['function minBy<T>(items: T[], score: (item: T) => number): T | undefined {', '  if (items.length === 0) return undefined;', '  let best = items[0];', '  for (const item of items) {', '    if (score(item) < score(best)) best = item;', '  }', '  return best;', '}'],
    hints: ['Start `best` at the first item, after you know there is one.'],
    explanation: 'The empty guard comes first so `items[0]` is safe. `best` is reassigned inside the loop, so it is a `let`, and the result is returned only after every item has been compared.',
    skills: ['generics', 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-count-by', title: 'countBy',
    prompt: 'Arrange the lines into `countBy<T>(items, keyOf)`, which returns a `Record<string, number>` counting items per key.',
    lines: ['function countBy<T>(items: T[], keyOf: (item: T) => string): Record<string, number> {', '  const counts: Record<string, number> = {};', '  for (const item of items) {', '    const key = keyOf(item);', '    counts[key] = (counts[key] ?? 0) + 1;', '  }', '  return counts;', '}'],
    hints: ['Compute the key before you use it.', '`?? 0` handles the first time a key is seen.'],
    explanation: 'Each item produces a key, then its counter is incremented. `counts[key] ?? 0` starts a new key at zero, so the first occurrence becomes 1.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-is-balanced', title: 'Balanced parentheses with a stack',
    prompt: 'Arrange the lines into `isBalanced(text)`, which returns `true` when every `(` has a matching `)` in the right order.',
    lines: ['function isBalanced(text: string): boolean {', '  const stack: string[] = [];', '  for (const ch of text) {', "    if (ch === '(') stack.push(ch);", "    else if (ch === ')' && stack.pop() === undefined) return false;", '  }', '  return stack.length === 0;', '}'],
    hints: ['The `else if` must follow its `if`.', 'A leftover `(` means unbalanced, so check the stack size at the end.'],
    explanation: 'Each `(` is pushed, and each `)` pops one. A pop on an empty stack returns `undefined`, so a stray `)` fails immediately. After the loop, any unmatched `(` left on the stack also fails.',
  }),
  parsonsEx({
    slug: 'parsons-pick', title: 'Runtime pick',
    prompt: 'Arrange the lines into `pick(obj, keys)`, the runtime half of `Pick<T, K>`: copy only the listed keys.',
    lines: ['function pick<T, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> {', '  const out = {} as Pick<T, K>;', '  for (const key of keys) {', '    out[key] = obj[key];', '  }', '  return out;', '}'],
    distractors: ['  for (const key in obj) {'],
    hints: ['Which loop visits only the requested keys?'],
    explanation: 'Looping over `keys` copies exactly the listed properties. The `for...in` distractor walks every property of `obj`, which would produce a full copy instead of a pick.',
    skills: ['generics', 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-fill-defaults', title: 'fillDefaults', difficulty: 1,
    prompt: 'Arrange the lines into `fillDefaults<T>(partial, defaults)`: every property the caller provided wins over the default.',
    lines: ['function fillDefaults<T>(', '  partial: Partial<T>,', '  defaults: T,', '): T {', '  return { ...defaults, ...partial };', '}'],
    distractors: ['  return { ...partial, ...defaults };'],
    hints: ['With object spread, later properties overwrite earlier ones.'],
    explanation: 'Spreading `defaults` first and `partial` second lets the caller\'s values overwrite the defaults. The distractor reverses the order, so the defaults would always win and the caller\'s settings would be ignored.',
    skills: ['immutability'],
  }),
  parsonsEx({
    slug: 'parsons-area-switch', title: 'Exhaustive area',
    prompt: "Arrange the lines into `area(shape)` for `type Shape = { kind: 'circle'; radius: number } | { kind: 'square'; size: number }`. Handle the cases in the order the union lists them, then add the exhaustiveness check.",
    lines: ['function area(shape: Shape): number {', '  switch (shape.kind) {', "    case 'circle':", '      return Math.PI * shape.radius ** 2;', "    case 'square':", '      return shape.size ** 2;', '    default: {', '      const unreachable: never = shape;', '      throw new Error(`Unknown shape: ${JSON.stringify(unreachable)}`);', '    }', '  }', '}'],
    hints: ['Each `return` belongs directly under its `case`.', 'The `never` assignment lives in the `default` block.'],
    explanation: 'Each case narrows `shape` to one member, so `shape.radius` and `shape.size` are legal in their branches. In `default`, every member is handled, so `shape` is `never`. Adding a third shape without a case would break that line at compile time.',
    skills: ['discriminated-unions'],
  }),
  parsonsEx({
    slug: 'parsons-counter-reducer', title: 'counterReducer',
    prompt: "Arrange the lines into a pure `counterReducer` for `type Action = { type: 'increment' } | { type: 'reset' }`. Handle `increment`, then `reset`, then fall back to the unchanged state.",
    lines: ['function counterReducer(state: State, action: Action): State {', '  switch (action.type) {', "    case 'increment':", '      return { ...state, count: state.count + 1 };', "    case 'reset':", '      return { ...state, count: 0 };', '    default:', '      return state;', '  }', '}'],
    distractors: ['      state.count++;'],
    hints: ['A reducer never changes the object it was given.'],
    explanation: 'Each case returns a new object built with spread, and the default returns the same `state` when nothing changed. The `state.count++` distractor mutates the input, which breaks reducer purity and change detection.',
    skills: ['reducers'],
  }),
  parsonsEx({
    slug: 'parsons-run-machine', title: 'Run a machine over actions',
    prompt: 'Arrange the lines into `runMachine<S, A>(reducer, initial, actions)`, which applies every action in order and returns the final state.',
    lines: ['function runMachine<S, A>(reducer: (state: S, action: A) => S, initial: S, actions: A[]): S {', '  let state = initial;', '  for (const action of actions) {', '    state = reducer(state, action);', '  }', '  return state;', '}'],
    distractors: ['    reducer(state, action);'],
    hints: ['A pure reducer returns the next state. What must you do with it?'],
    explanation: 'Because the reducer is pure, it does not change `state`. It returns the next one, which must be assigned back. The distractor throws the result away, so the machine would never leave its initial state.',
    skills: ['reducers', 'generics'],
  }),
  parsonsEx({
    slug: 'parsons-is-user', title: 'A type guard for User',
    prompt: 'Arrange the lines into a type guard `isUser(value)` for `type User = { id: number; name: string }`.',
    lines: ['function isUser(value: unknown): value is User {', "  if (typeof value !== 'object' || value === null) return false;", '  const v = value as Record<string, unknown>;', "  return typeof v.id === 'number' && typeof v.name === 'string';", '}'],
    distractors: ['function isUser(value: any): boolean {'],
    hints: ['Rule out non-objects and `null` before reading properties.', 'Which signature tells the compiler about the narrowing?'],
    explanation: 'The `value is User` return type is what lets callers use the value as a `User` after the check. The guard first rules out primitives and `null`, then checks each field\'s runtime type. The `boolean` distractor would run but would narrow nothing.',
    skills: ['type-narrowing', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-parse-port', title: 'parsePort returning a Result',
    prompt: 'Arrange the lines into `parsePort(raw)`, which returns `{ ok: true, value }` for a whole number from 1 to 65535 and `{ ok: false, error }` otherwise.',
    lines: ['function parsePort(raw: string): Result<number> {', "  if (!/^\\d+$/.test(raw)) return { ok: false, error: 'not a number' };", '  const port = Number(raw);', "  if (port < 1 || port > 65535) return { ok: false, error: 'out of range' };", '  return { ok: true, value: port };', '}'],
    hints: ['You cannot range-check a number before you have converted it.'],
    explanation: 'The format check rejects text such as `"80x"` before conversion, then the range check runs on the real number. Only input that passes both reaches the success branch.',
    skills: ['crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-keys-to-camel', title: 'keysToCamel',
    prompt: 'Arrange the lines into `keysToCamel(row)`, which returns a copy of a database row with every key converted by `snakeToCamel`.',
    lines: ['function keysToCamel(row: Record<string, unknown>): Record<string, unknown> {', '  const out: Record<string, unknown> = {};', '  for (const [key, value] of Object.entries(row)) {', '    out[snakeToCamel(key)] = value;', '  }', '  return out;', '}'],
    distractors: ['    out[key] = value;'],
    hints: ['Only the key changes. The value is copied as is.'],
    explanation: '`Object.entries` gives each key with its value, and the converted key is used in the new object. The distractor copies the old key, so nothing would be renamed.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-upcast', title: 'Upcast a user message',
    prompt: "Arrange the lines into `upcast(u)`, which converts `UserV1 = { version: 1; name: string }` to `UserV2 = { version: 2; firstName: string; lastName: string }` and passes v2 through.",
    lines: ['function upcast(u: UserV1 | UserV2): UserV2 {', '  if (u.version === 2) return u;', "  const [firstName, ...rest] = u.name.split(' ');", "  return { version: 2, firstName, lastName: rest.join(' ') };", '}'],
    distractors: ['  if (u.version === 1) return u;'],
    hints: ['Which version can be returned unchanged?'],
    explanation: 'Checking `version === 2` first narrows `u` to `UserV2` for the early return, and to `UserV1` after it, so `u.name` is legal. The distractor would return a v1 value where v2 is promised.',
    skills: ['discriminated-unions'],
  }),
  parsonsEx({
    slug: 'parsons-dedupe', title: 'Drop redelivered messages',
    prompt: 'Arrange the lines into `dedupe(messages)`, which keeps only the first message for each envelope `id`.',
    lines: ['function dedupe<T>(messages: Envelope<T>[]): Envelope<T>[] {', '  const seen = new Set<string>();', '  return messages.filter((m) => {', '    if (seen.has(m.id)) return false;', '    seen.add(m.id);', '    return true;', '  });', '}'],
    hints: ['Check before you record.', 'If you add the id first, the check always finds it.'],
    explanation: 'The filter callback checks whether this id was already seen, records it, then keeps the message. Recording before checking would make every message look like a duplicate.',
    skills: ['idempotency', 'generics'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished TypeScript program with a few blanks. Each blank is one decision: a type parameter, a constraint, a utility type, an operator. You focus on that decision instead of writing everything from scratch.

Type exactly what belongs in each blank. Extra spaces don't matter, and code blanks are case-sensitive, so \`partial\` is not \`Partial\`.

### Worked example

\`\`\`ts
function getProp<T, K extends ___ T>(obj: T, key: K): T[K] {
  return obj[key];
}
\`\`\`

Ask what \`K\` must be for \`obj[key]\` to type-check: one of the property names of \`T\`. The operator that turns a type into the union of its keys is \`keyof\`, so the blank is \`keyof\`. \`typeof\` gets the type of a *value*, and \`in\` is a runtime check, so neither fits here.

### Common mistakes

- Typing a whole line when the blank is one token.
- Mixing up type-level and value-level tools: \`keyof\` and \`Partial\` live in types, \`typeof x === 'string'\` and \`Array.isArray\` run at runtime.
- In text blanks, overthinking the spelling. They are case-insensitive, and common variants are accepted.
`, [
  fillEx({
    slug: 'fill-identity', title: 'Declare a type parameter', difficulty: 1,
    prompt: 'Complete `identity` so it returns exactly the type it was given.',
    template: 'function identity<___>(value: T): ___ {\n  return value;\n}',
    blanks: [['T'], ['T']],
    hints: ['The type parameter is used for both the input and the output.'],
    explanation: 'Declaring `<T>` introduces the type parameter, and using `T` as the return type links the output to the input. `identity("hi")` then returns `string`.',
    skills: ['generics'],
  }),
  fillEx({
    slug: 'fill-length-constraint', title: 'A length constraint',
    prompt: 'Complete the constraint so `longer` accepts strings, arrays, and anything else with a numeric length.',
    template: 'function longer<T extends { ___: number }>(a: T, b: T): T {\n  return a.length >= b.length ? a : b;\n}',
    blanks: [['length']],
    hints: ['Which property does the body read?'],
    explanation: 'The constraint must promise exactly what the body uses: a numeric `length`. Strings and arrays both satisfy `{ length: number }`.',
    skills: ['generics'],
  }),
  fillEx({
    slug: 'fill-keyof', title: 'keyof and indexed access',
    prompt: 'Complete `getProp` so the key must exist on `obj` and the return type is that property\'s type.',
    template: 'function getProp<T, K extends ___ T>(obj: T, key: K): ___ {\n  return obj[key];\n}',
    blanks: [['keyof'], ['T[K]']],
    hints: ['One operator lists the keys of a type.', 'The return type is "the type of property K on T".'],
    explanation: '`K extends keyof T` limits `key` to real property names, and `T[K]` is the indexed access type for that property. `getProp(user, "id")` returns `number`.',
    skills: ['generics'],
  }),
  fillEx({
    slug: 'fill-explicit-type-arg', title: 'An explicit type argument',
    prompt: 'The factory takes no arguments, so nothing can be inferred. Complete the call so the stack holds numbers.',
    template: 'const stack = createStack___();\nstack.push(42);',
    blanks: [['<number>']],
    hints: ['Type arguments go in angle brackets between the name and the parentheses.'],
    explanation: 'With no argument to infer from, `T` would be `unknown`. Writing `createStack<number>()` fixes `T` to `number`, so `push("x")` becomes a compile error.',
    skills: ['generics'],
  }),
  fillEx({
    slug: 'fill-generic-stack-field', title: 'A typed private array',
    prompt: 'Complete the factory so its private array holds `T` values and `peek` can report an empty stack.',
    template: 'function createStack<T>() {\n  const items: ___ = [];\n  return {\n    push(item: T) { items.push(item); },\n    peek(): T | ___ { return items[items.length - 1]; },\n  };\n}',
    blanks: [['T[]', 'Array<T>'], ['undefined']],
    hints: ['Reading past the end of an array gives `undefined`.'],
    explanation: 'The private array is `T[]`. On an empty stack, `items[-1]` is `undefined`, so the honest return type is `T | undefined`.',
    skills: ['generics', 'closures'],
  }),
  fillEx({
    slug: 'fill-partial', title: 'Type a patch',
    prompt: 'Complete the signature so callers can pass any subset of the user\'s fields.',
    template: 'function updateUser(user: User, patch: ___<User>): User {\n  return { ...user, ...patch };\n}',
    blanks: [['Partial']],
    hints: ['One utility type makes every property optional.'],
    explanation: '`Partial<User>` makes every field optional, which is exactly the shape of a patch. The spread then overwrites only the fields that were sent.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-pick-omit', title: 'Pick and Omit',
    prompt: 'Complete the two types: a preview with only `id` and `name`, and a creation input with everything except `id`.',
    template: "type UserPreview = ___<User, 'id' | 'name'>;\ntype NewUser = ___<User, 'id'>;",
    blanks: [['Pick'], ['Omit']],
    hints: ['One keeps the listed keys; the other removes them.'],
    explanation: '`Pick` keeps only the listed keys, so the preview has `id` and `name`. `Omit` removes the listed keys, so a new user has every field except the server-assigned `id`.',
  }),
  fillEx({
    slug: 'fill-record', title: 'A lookup table',
    prompt: 'Complete the type of an object that maps user ids (strings) to users.',
    template: 'const byId: ___<string, User> = {};\nfor (const user of users) byId[user.id] = user;',
    blanks: [['Record']],
    hints: ['The utility type takes a key type and a value type.'],
    explanation: '`Record<string, User>` describes an object whose string keys all map to `User` values, which is the shape of an index by id.',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-readonly-freeze', title: 'Compile time and runtime',
    prompt: 'Complete the function: the parameter type should forbid assignments at compile time, and the body should also block them at runtime (shallowly).',
    template: 'function lock(config: Config): ___<Config> {\n  return Object.___({ ...config });\n}',
    blanks: [['Readonly'], ['freeze']],
    hints: ['One fix lives in the type, the other is a method on `Object`.'],
    explanation: '`Readonly<Config>` makes the compiler reject property assignments, but it disappears at runtime. `Object.freeze` adds the runtime guard. Both are shallow, so nested objects stay writable.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-discriminant', title: 'Switch on the discriminant',
    prompt: "Complete `perimeter` for `type Shape = { kind: 'circle'; radius: number } | { kind: 'rect'; width: number; height: number }`.",
    template: "function perimeter(shape: Shape): number {\n  switch (shape.___) {\n    case ___:\n      return 2 * Math.PI * shape.radius;\n    case 'rect':\n      return 2 * (shape.width + shape.height);\n  }\n}",
    blanks: [['kind'], ["'circle'", '"circle"']],
    hints: ['The shared field with a different literal per member.', 'Which member has a `radius`?'],
    explanation: 'Switching on `shape.kind` narrows the object in each case. Only the `circle` member has `radius`, so the first case must be `\'circle\'`.',
    skills: ['discriminated-unions'],
  }),
  fillEx({
    slug: 'fill-never', title: 'Exhaustiveness check',
    prompt: 'Complete the `default` branch so the compiler complains if a new shape is added without a case.',
    template: 'default: {\n  const unreachable: ___ = shape;\n  throw new Error(`Unhandled shape: ${JSON.stringify(unreachable)}`);\n}',
    blanks: [['never']],
    hints: ['Which type has no values at all?'],
    explanation: 'When every member is handled, `shape` has been narrowed to `never` in `default`, so the assignment compiles. An unhandled member would not be assignable to `never`, which is the compile error you want.',
    skills: ['discriminated-unions'],
  }),
  fillEx({
    slug: 'fill-reducer-copy', title: 'A pure update',
    prompt: 'Complete the reducer case so it returns a new state object and keeps every other field.',
    template: "case 'rename':\n  return { ___, name: action.name };",
    blanks: [['...state']],
    hints: ['Copy every existing field first, then override one.'],
    explanation: 'Spreading `...state` copies every field into a new object, and `name` after it overrides one field. The original `state` is untouched, so the reducer stays pure.',
    skills: ['reducers', 'immutability'],
  }),
  fillEx({
    slug: 'fill-fetch-state', title: 'A fetch state union',
    prompt: 'Complete the union so the data is only available in the success state.',
    template: "type FetchState<T> =\n  | { status: 'idle' }\n  | { status: 'loading' }\n  | { status: 'success'; data: ___ }\n  | { status: ___; error: string };",
    blanks: [['T'], ["'error'", '"error"']],
    hints: ['The data has the generic type.', 'The last member carries an error message.'],
    explanation: 'The success member holds `data: T`, and the error member is tagged `\'error\'` and holds a message. Because each status has its own fields, code cannot read `data` without first checking for success.',
    skills: ['discriminated-unions', 'generics'],
  }),
  fillEx({
    slug: 'fill-type-guard', title: 'Type guard syntax',
    prompt: 'Complete the guard so a `true` result narrows the argument to `Product`.',
    template: "function isProduct(value: unknown): value ___ Product {\n  return typeof value === 'object' && value ___ null && 'sku' in value;\n}",
    blanks: [['is'], ['!==', '!=']],
    hints: ['A type predicate reads "value is Product".', '`typeof null` is also `"object"`.'],
    explanation: 'The `value is Product` predicate tells the compiler what a `true` result means. The `value !== null` check is needed because `typeof null === "object"`, and `"sku" in null` would throw.',
    skills: ['type-narrowing'],
  }),
  fillEx({
    slug: 'fill-json-unknown', title: 'Untrusted JSON',
    prompt: 'Complete the code so the compiler forces a check before the data is used as a `User`.',
    template: 'const data: ___ = JSON.parse(text);\nif (isUser(data)) {\n  console.log(data.name);\n}',
    blanks: [['unknown']],
    hints: ['Which top type allows nothing until you narrow it?'],
    explanation: 'Annotating the parse result as `unknown` overrides `JSON.parse`\'s `any`, so reading `data.name` is a compile error until `isUser` narrows it.',
    skills: ['type-narrowing', 'crud-validation'],
  }),
  fillEx({
    slug: 'fill-dto-map', title: 'Map a row to a DTO',
    prompt: 'Complete the mapper: rename the snake_case column and send the `Date` as an ISO string.',
    template: 'function toUserDto(row: UserRow): UserDto {\n  return {\n    id: row.id,\n    displayName: row.___,\n    createdAt: row.created_at.___(),\n  };\n}',
    blanks: [['display_name'], ['toISOString']],
    hints: ['Rows from SQL use snake_case column names.', 'JSON has no Date type, so send a standard string.'],
    explanation: 'The mapper reads the database column `display_name` and writes the API field `displayName`. `toISOString()` turns the `Date` into a string that every client can parse. Fields like `password_hash` are simply not copied.',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-envelope', title: 'A generic envelope',
    prompt: 'Complete the envelope so every message shares the same outer fields while the payload type varies.',
    template: 'interface Envelope<___> {\n  id: string;\n  type: string;\n  version: number;\n  payload: ___;\n}',
    blanks: [['T'], ['T']],
    hints: ['Only one field changes from message to message.'],
    explanation: 'The type parameter `T` is used only for `payload`. `Envelope<OrderPlaced>` and `Envelope<UserDeleted>` then share `id`, `type`, and `version`, but carry different payloads.',
    skills: ['generics'],
  }),
  fillEx({
    slug: 'fill-vocab-generics', title: 'Vocabulary: generics', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'In `function first<T>(items: T[])`, `T` is a type ___. Writing `T extends { id: string }` adds a ___ that every `T` must satisfy. When you call `first([1, 2])` without writing `<number>`, the compiler works out `T` by type ___.',
    blanks: [['parameter', 'variable'], ['constraint', 'bound'], ['inference']],
    hints: ['These words come from the Generic Functions and Constraints lessons.'],
    explanation: 'A type parameter is a placeholder the caller fills in. A constraint (`extends`) sets the minimum shape it must have. Inference fills in the type parameter from the arguments, so you rarely write it explicitly.',
    skills: ['generics'],
  }),
  fillEx({
    slug: 'fill-vocab-unions', title: 'Vocabulary: unions and reducers', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A union whose members all share a literal field such as `kind` is called a ___ union. The shared field is the ___. A function `(state, action) => newState` that never mutates its input is called a ___.',
    blanks: [['discriminated', 'tagged'], ['discriminant', 'tag'], ['reducer']],
    hints: ['These words come from the Discriminated Unions and Type-safe State Machines lessons.'],
    explanation: 'A discriminated (tagged) union is identified by its discriminant field, which lets the compiler narrow. A reducer is the pure transition function that state machines are built from.',
    skills: ['discriminated-unions', 'reducers'],
  }),
  fillEx({
    slug: 'fill-vocab-boundaries', title: 'Vocabulary: boundaries', mode: 'text',
    prompt: 'Fill each blank with one word or abbreviation.',
    template: 'A function with the return type `value is User` is a type ___. The exact object shape sent over the network is called a ___. Converting a version 1 message into the version 2 shape before processing it is called ___.',
    blanks: [['guard', 'predicate'], ['DTO', 'data transfer object'], ['upcasting', 'upcast']],
    hints: ['These words come from Runtime Validation, API Types, and the systems view.'],
    explanation: 'Type guards connect runtime checks to compile-time narrowing. DTOs separate the wire format from internal models. Upcasting lets a consumer handle many old versions by converting them to one current shape.',
    skills: ['type-narrowing'],
  }),
]);


const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: an input and the wrong result, a runtime error, or a compile error the code should not have (or should have had). Read the code, trace the example in your head, and click the line that causes the bug.

TypeScript bugs come in two flavors. Some are **runtime** bugs that the types did not catch, such as a mutation, a wrong comparison, or a missing \`null\` check. Others are **type-level** bugs, where a signature is too loose (so a real mistake compiles) or too strict (so correct code does not). Both matter. A loose type is a bug waiting for its first caller.

### Worked example

\`\`\`ts
function setProp<T, K extends keyof T>(obj: T, key: K, value: T[K]): T {
  obj[key] = value;
  return obj;
}
\`\`\`

Symptom: after \`const next = setProp(user, 'name', 'Bo')\`, the original \`user\` also has the name \`'Bo'\`, and \`next === user\` is \`true\`. The types are fine. The bug is line 2: it writes into the caller's object. Line 3 returns that same object, so it must change too. The fix replaces both with \`return { ...obj, [key]: value };\`, so this bug spans **two lines**.

### Common mistakes

- Clicking the line where the wrong value *shows up*, such as a \`return\`, instead of where it is *created*.
- Assuming that code that compiles is correct. Types describe shapes. They do not check your logic.
- Missing a second buggy line when the fix needs to change both.
`, [
  spotEx({
    slug: 'spot-typeof-null', title: 'Crash on null',
    prompt: '`describeValue(null)` throws `TypeError: Cannot convert undefined or null to object`. It should return `"nothing"`. Click the buggy line.',
    code: code`
      function describeValue(x: unknown): string {
        if (x === undefined) return 'nothing';
        if (typeof x === 'object') return 'keys: ' + Object.keys(x).join(',');
        return String(x);
      }`,
    bugLines: [2],
    hints: ['What does `typeof null` return?', 'Which line is supposed to catch the "nothing" values?'],
    explanation: 'The crash surfaces on line 3, but the cause is line 2: it only treats `undefined` as nothing. `null` then passes `typeof x === "object"` and reaches `Object.keys(null)`. Checking `x === undefined || x === null` (or `x == null`) on line 2 fixes it.',
    skills: ['debugging', 'type-narrowing'],
  }),
  spotEx({
    slug: 'spot-truthy-zero', title: 'Zero items',
    prompt: '`formatCount(0)` returns `"none"`, but it should return `"0 items"`. Only `undefined` means none. Click the buggy line.',
    code: code`
      function formatCount(count?: number): string {
        if (!count) return 'none';
        return count + ' items';
      }`,
    bugLines: [2],
    hints: ['Which numbers make `!count` true?'],
    explanation: '`0` is falsy, so `!count` treats a real zero as missing. Narrow with `count === undefined` instead of truthiness.',
    skills: ['debugging', 'type-narrowing'],
  }),
  spotEx({
    slug: 'spot-last-index', title: 'Always undefined',
    prompt: '`lastOrNull([1, 2, 3])` returns `undefined` instead of `3`. Click the buggy line.',
    code: code`
      function lastOrNull<T>(items: T[]): T | null {
        if (items.length === 0) return null;
        return items[items.length];
      }`,
    bugLines: [3],
    hints: ['What is the index of the last element of a 3-element array?'],
    explanation: 'The last element is at `items.length - 1`. `items[items.length]` is one past the end, which is `undefined`. TypeScript does not catch this by default because array indexing is typed as `T`.',
    skills: ['debugging', 'generics'],
  }),
  spotEx({
    slug: 'spot-reverse-mutates', title: 'Reversed original',
    prompt: "After `const r = reverseCopy(list)`, the caller's `list` is reversed too. `reverseCopy` must not change its input. Click the buggy line.",
    code: code`
      function reverseCopy<T>(items: T[]): T[] {
        const out = items;
        out.reverse();
        return out;
      }`,
    bugLines: [2],
    hints: ['Does `const out = items` create a new array?'],
    explanation: "Assignment copies the reference, not the array, so `out.reverse()` reverses the caller's array in place. Line 2 should make a copy, for example `const out = [...items];`.",
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-chunk-step', title: 'Overlapping chunks',
    prompt: '`chunk([1, 2, 3, 4], 2)` returns `[[1,2],[2,3],[3,4],[4]]` instead of `[[1,2],[3,4]]`. Click the buggy line.',
    code: code`
      function chunk<T>(items: T[], size: number): T[][] {
        const out: T[][] = [];
        for (let i = 0; i < items.length; i += 1) {
          out.push(items.slice(i, i + size));
        }
        return out;
      }`,
    bugLines: [3],
    hints: ['How far should `i` move after each chunk?'],
    explanation: 'Each chunk covers `size` items, so the loop must advance by `size`. Stepping by 1 starts a new chunk at every index, producing overlapping slices.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-compact-zero', title: 'Lost zeros',
    prompt: '`compact([0, null, 2, undefined, ""])` should remove only `null` and `undefined` and return `[0, 2, ""]`, but it returns `[2]`. Click the buggy line.',
    code: code`
      function compact<T>(items: (T | null | undefined)[]): T[] {
        return items.filter((x): x is T => Boolean(x));
      }`,
    bugLines: [2],
    hints: ['Which values does `Boolean(x)` reject?'],
    explanation: '`Boolean(x)` drops every falsy value, including `0` and `""`. The guard should test exactly what the type removes: `x !== null && x !== undefined`. The `x is T` predicate compiled fine, because the compiler trusts your guard.',
    skills: ['debugging', 'type-narrowing'],
  }),
  spotEx({
    slug: 'spot-key-constraint', title: 'Cannot index',
    prompt: "This does not compile: `Type 'K' cannot be used to index type 'T'`. Click the line to change.",
    code: code`
      function getProp<T, K extends string>(obj: T, key: K): T[K] {
        return obj[key];
      }
      const id = getProp({ id: 7 }, 'id');`,
    bugLines: [1],
    hints: ['Any string is allowed for `K`. Does every string name a property of `T`?'],
    explanation: 'With `K extends string`, the compiler cannot promise `key` is a property of `obj`, so `T[K]` is invalid. Constraining `K extends keyof T` on line 1 fixes it, and it also makes `getProp(obj, "typo")` a compile error.',
    skills: ['debugging', 'generics'],
  }),
  spotEx({
    slug: 'spot-set-prop-mutates', title: 'Shared update',
    prompt: 'After `const next = setProp(user, "name", "Bo")`, `next === user` is `true` and the original `user` changed. `setProp` must return a new object. Click the buggy lines.',
    code: code`
      function setProp<T, K extends keyof T>(obj: T, key: K, value: T[K]): T {
        obj[key] = value;
        return obj;
      }`,
    bugLines: [2, 3],
    hints: ["Which line writes into the caller's object?", 'Which line hands that same object back?'],
    explanation: 'Line 2 mutates the input and line 3 returns the same reference, so callers cannot detect a change. Both lines become `return { ...obj, [key]: value };`, which copies and overrides in one step.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-stack-leak', title: 'Leaky stack',
    prompt: "After `s.toArray().push(99)`, `s.size()` reports one more item and `s.pop()` returns `99`. The stack's contents should only change through `push` and `pop`. Click the buggy line.",
    code: code`
      function createStack<T>() {
        const items: T[] = [];
        return {
          push: (item: T) => { items.push(item); },
          pop: (): T | undefined => items.pop(),
          size: () => items.length,
          toArray: () => items,
        };
      }`,
    bugLines: [7],
    hints: ['What does `toArray` hand to the caller?'],
    explanation: "Line 7 returns the private array itself, so outside code can change the stack's state. Return a copy, `[...items]`, to keep the closure's privacy.",
    skills: ['debugging', 'closures'],
  }),
  spotEx({
    slug: 'spot-queue-pop', title: 'Queue serves the newest',
    prompt: 'After enqueuing `"a"`, `"b"`, `"c"`, `dequeue()` returns `"c"`. A queue is first in, first out, so it should return `"a"`. Click the buggy line.',
    code: code`
      function createQueue<T>() {
        const items: T[] = [];
        return {
          enqueue: (item: T) => { items.push(item); },
          dequeue: (): T | undefined => items.pop(),
          size: () => items.length,
        };
      }`,
    bugLines: [5],
    hints: ['`push` adds to the end. Which end should `dequeue` take from?'],
    explanation: '`pop` removes from the end, which makes this a stack (LIFO). A queue removes from the front with `items.shift()`.',
    skills: ['debugging', 'closures'],
  }),
  spotEx({
    slug: 'spot-defaults-order', title: 'Ignored settings',
    prompt: "`fillDefaults({ theme: \"dark\" }, { theme: \"light\", lang: \"en\" })` returns `{ theme: \"light\", lang: \"en\" }`. The caller's theme should win. Click the buggy line.",
    code: code`
      function fillDefaults<T>(partial: Partial<T>, defaults: T): T {
        return { ...partial, ...defaults };
      }`,
    bugLines: [2],
    hints: ["With spread, which object's properties win when both have the same key?"],
    explanation: 'Later spreads overwrite earlier ones, so spreading `defaults` last lets the defaults win every time. Swap the order: `{ ...defaults, ...partial }`.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-invert-record', title: 'Nothing inverted',
    prompt: '`invertRecord({ a: "x", b: "y" })` should return `{ x: "a", y: "b" }` but returns `{ a: "x", b: "y" }`. Click the buggy line.',
    code: code`
      function invertRecord(rec: Record<string, string>): Record<string, string> {
        const out: Record<string, string> = {};
        for (const [key, value] of Object.entries(rec)) {
          out[key] = value;
        }
        return out;
      }`,
    bugLines: [4],
    hints: ['In the inverted record, what becomes the key?'],
    explanation: 'Inverting swaps keys and values, so line 4 should be `out[value] = key`. As written, it produces a plain copy.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-rect-area', title: 'Wrong rectangle area',
    prompt: "`area({ kind: 'rect', width: 2, height: 5 })` returns `4` instead of `10`. Click the buggy line.",
    code: code`
      function area(shape: Shape): number {
        switch (shape.kind) {
          case 'circle':
            return Math.PI * shape.radius ** 2;
          case 'rect':
            return shape.width * shape.width;
        }
      }`,
    bugLines: [6],
    hints: ['Which field is never read?'],
    explanation: 'Line 6 multiplies `width` by itself. It should be `shape.width * shape.height`. Narrowing guarantees both fields exist, but it cannot check that you used the right one.',
    skills: ['debugging', 'discriminated-unions'],
  }),
  spotEx({
    slug: 'spot-fallthrough', title: 'Fallthrough label',
    prompt: "`shapeLabel({ kind: 'circle', radius: 1 })` returns `\"boxy\"` instead of `\"round\"`. Click the buggy line.",
    code: code`
      function shapeLabel(shape: Shape): string {
        let label = '';
        switch (shape.kind) {
          case 'circle':
            label = 'round';
          case 'square':
            label = 'boxy';
            break;
        }
        return label;
      }`,
    bugLines: [5],
    hints: ['What happens after a `case` body that has no `break` or `return`?'],
    explanation: 'Line 5 sets the label but has no `break`, so execution falls through into the `square` case and overwrites it. Add `break` after line 5, or return directly from each case.',
    skills: ['debugging', 'discriminated-unions'],
  }),
  spotEx({
    slug: 'spot-silent-default', title: 'A shape the compiler missed', difficulty: 3,
    prompt: "A teammate added `{ kind: 'triangle'; base: number; height: number }` to `Shape`. Everything compiled, but `area` returns `0` for triangles. Click the line that let this slip past the compiler.",
    code: code`
      function area(shape: Shape): number {
        switch (shape.kind) {
          case 'circle':
            return Math.PI * shape.radius ** 2;
          case 'square':
            return shape.size ** 2;
          default:
            return 0;
        }
      }`,
    bugLines: [8],
    hints: ['What would an exhaustiveness check look like in the `default` branch?'],
    explanation: 'The `return 0` on line 8 silently handles every unknown member, so a new shape compiles and returns a wrong number. Replacing it with `const unreachable: never = shape; throw ...` turns the forgotten case into a compile error the moment `triangle` is added.',
    skills: ['debugging', 'discriminated-unions'],
  }),
  spotEx({
    slug: 'spot-wizard-clamp', title: 'Step past the end',
    prompt: "A three-step wizard has steps 1, 2, and 3. A `next` action on step 3 should stay on step 3, but `wizardReducer({ step: 3 }, { type: 'next' })` returns `{ step: 4 }`, a step that does not exist. Like `area`, this reducer has a case that does the wrong thing quietly. Click the buggy line.",
    code: code`
      const LAST_STEP = 3;
      function wizardReducer(state: Wizard, action: WizardAction): Wizard {
        switch (action.type) {
          case 'next':
            return { ...state, step: state.step + 1 };
          case 'back':
            return { ...state, step: Math.max(1, state.step - 1) };
        }
      }`,
    bugLines: [5],
    hints: ['Compare the `next` case with the `back` case.'],
    explanation: 'The `back` case clamps with `Math.max(1, ...)`, but `next` has no upper bound. Line 5 should be `step: Math.min(LAST_STEP, state.step + 1)`. Bounds belong in the reducer, so no caller can push the machine into an impossible state.',
    skills: ['debugging', 'reducers'],
    reviewOf: 'ts-apps/practice-lab/spot-the-bug/spot-silent-default',
  }),
  spotEx({
    slug: 'spot-reducer-mutation', title: 'The UI never updates',
    prompt: 'The UI re-renders only when `next !== prev`. After dispatching `increment`, the count is higher but the screen never updates. Click the buggy lines.',
    code: code`
      function counterReducer(state: State, action: Action): State {
        switch (action.type) {
          case 'increment':
            state.count += 1;
            return state;
          default:
            return state;
        }
      }`,
    bugLines: [4, 5],
    hints: ['Does the `increment` case return a new object?'],
    explanation: 'Lines 4 and 5 mutate the input and return the same reference, so `next === prev` and no change is detected. Both become `return { ...state, count: state.count + 1 };`.',
    skills: ['debugging', 'reducers'],
  }),
  spotEx({
    slug: 'spot-guard-or', title: 'A guard that lets too much in',
    prompt: '`isUser({ id: 1 })` returns `true`, and later `user.name.toUpperCase()` crashes. A `User` needs a numeric `id` **and** a string `name`. Click the buggy line.',
    code: code`
      function isUser(value: unknown): value is User {
        if (typeof value !== 'object' || value === null) return false;
        const v = value as Record<string, unknown>;
        return typeof v.id === 'number' || typeof v.name === 'string';
      }`,
    bugLines: [4],
    hints: ['Should one valid field be enough?'],
    explanation: 'Line 4 uses `||`, so one matching field passes the guard. Because the compiler trusts the `value is User` predicate, the crash appears far away. Use `&&` so every field is checked.',
    skills: ['debugging', 'type-narrowing'],
  }),
  spotEx({
    slug: 'spot-parse-int', title: 'Accepts junk',
    prompt: '`parseIntStrict("12abc")` returns `12`. It should return `null` for anything that is not entirely digits. Click the buggy line.',
    code: code`
      function parseIntStrict(raw: string): number | null {
        const n = parseInt(raw, 10);
        if (Number.isNaN(n)) return null;
        return n;
      }`,
    bugLines: [2],
    hints: ['`parseInt` reads digits until it hits something else.'],
    explanation: '`parseInt` stops at the first non-digit and returns what it read, so `"12abc"` becomes 12. A strict parser checks the whole string first, for example with the pattern `/^-?\\d+$/`, then converts with `Number(raw)`.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-has-more', title: 'hasMore on the last page',
    prompt: 'With 25 items in total, the page at `offset` 20 returns the last 5 items, but `toListResponse` reports `hasMore: true`. Click the buggy line.',
    code: code`
      function toListResponse<T>(items: T[], offset: number, total: number): ListResponse<T> {
        return {
          items,
          total,
          hasMore: offset + items.length <= total,
        };
      }`,
    bugLines: [5],
    hints: ['Compute `offset + items.length` for the last page and compare it with 25.'],
    explanation: 'On the last page, `20 + 5` equals `25`, and `<=` makes that true. There are more items only when the end of this page is strictly before the total, so use `<`.',
    skills: ['debugging', 'pagination'],
  }),
  spotEx({
    slug: 'spot-dedupe-order', title: 'Everything dropped',
    prompt: '`dedupe(messages)` returns an empty array, even when every message id is different. It should drop only repeated ids. Click the buggy lines.',
    code: code`
      function dedupe<T>(messages: Envelope<T>[]): Envelope<T>[] {
        const seen = new Set<string>();
        return messages.filter((m) => {
          seen.add(m.id);
          if (seen.has(m.id)) return false;
          return true;
        });
      }`,
    bugLines: [4, 5],
    hints: ['Trace the first message. What does `seen.has` say right after `seen.add`?'],
    explanation: 'Line 4 records the id before line 5 checks it, so the check is always true and every message is dropped. Swap them: check first, then record. Both lines move, so both are part of the fix.',
    skills: ['debugging', 'idempotency'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a utility type and what it produces, a narrowing check and what it detects, an error kind and its HTTP status. TypeScript has many tools with similar names and nearby jobs (\`Pick\` and \`Omit\`, \`keyof\` and \`typeof\`, a DTO and a row). Seeing them side by side is how you learn to tell them apart.

### Worked example

Match each utility type to its effect on \`type User = { id: number; name: string; email?: string }\`:

- \`Partial<User>\` → every field optional
- \`Required<User>\` → every field mandatory, including \`email\`
- \`Pick<User, 'id'>\` → only \`id\` remains

Start with the pairs you are sure of. \`Required\` is the only one that touches the optional \`email\`, so place it first. Each pair you place narrows the remaining choices.

### Common mistakes

- Guessing early. Do the pairs you are sure of first, then reason about the rest.
- Matching on a familiar word instead of the meaning. Read the whole right-hand option before you choose it.
`, [
  matchEx({
    slug: 'match-utility-types', title: 'Utility types',
    prompt: 'Match each utility type with what it produces.',
    pairs: [['`Partial<T>`', 'Every property becomes optional'], ['`Required<T>`', 'Every property becomes mandatory'], ['`Readonly<T>`', 'Properties cannot be reassigned (compile time)'], ['`Pick<T, K>`', 'Only the listed keys remain'], ['`Omit<T, K>`', 'All keys except the listed ones remain'], ['`Record<K, V>`', 'An object mapping keys of K to values of V']],
    hints: ['Pick and Omit are opposites.'],
    explanation: 'Partial and Required toggle optionality, Readonly blocks assignment at compile time, Pick and Omit keep or drop keys, and Record builds a lookup-table type from a key type and a value type.',
    skills: ['generics'],
  }),
  matchEx({
    slug: 'match-generic-signatures', title: 'Read a generic signature', difficulty: 2,
    prompt: 'Match each signature with the function it most likely belongs to.',
    pairs: [['`<T>(value: T) => T`', 'identity'], ['`<T>(items: T[]) => T | undefined`', 'first element of an array'], ['`<T, U>(items: T[], fn: (item: T) => U) => U[]`', 'map'], ['`<T>(items: T[], test: (item: T) => boolean) => T[]`', 'filter'], ['`<A, B>(as: A[], bs: B[]) => [A, B][]`', 'zip into pairs']],
    hints: ['Look at what comes back: one T, a T or nothing, a U array, a T array, or tuples.'],
    explanation: 'The return type gives each one away. Returning `U[]` means every item was transformed (map). Returning `T[]` with a boolean callback means items were kept or dropped (filter). An array of `[A, B]` tuples pairs two arrays (zip).',
    skills: ['generics'],
  }),
  matchEx({
    slug: 'match-type-operators', title: 'Type operators',
    prompt: 'Match each piece of type syntax with its meaning.',
    pairs: [['`keyof T`', 'Union of the property names of T'], ['`T[K]`', 'Type of property K on T'], ['`K extends keyof T`', 'K must be one of the keys of T'], ['`typeof config` (in a type)', 'The type of an existing value'], ['`value is User`', 'A type guard return type']],
    hints: ['`keyof` works on types; `typeof` in a type position works on values.'],
    explanation: '`keyof` and indexed access `T[K]` work together for typed property access, and `extends keyof` constrains a key parameter. In a type position, `typeof` captures the type of a value. A `value is User` return type turns a boolean function into a type guard.',
    skills: ['generics', 'type-narrowing'],
  }),
  matchEx({
    slug: 'match-narrowing-checks', title: 'Narrowing checks',
    prompt: 'Match each runtime check with what it tells you about an `unknown` value.',
    pairs: [["`typeof x === 'string'`", 'x is a string primitive'], ['`Array.isArray(x)`', 'x is an array'], ['`x === null`', 'x is exactly null'], ["`'kind' in x`", 'the object x has a kind property'], ['`x instanceof Date`', 'x was created by the Date constructor']],
    hints: ['`in` checks for a property; `instanceof` checks the constructor.'],
    explanation: 'Each check narrows the type in its branch. `typeof` handles primitives, `Array.isArray` handles arrays (for which `typeof` says "object"), `=== null` handles null, `in` checks for a property, and `instanceof` checks the prototype chain.',
    skills: ['type-narrowing'],
  }),
  matchEx({
    slug: 'match-data-structures', title: 'Generic containers',
    prompt: 'Match each container from Generic Data Structures with its behavior.',
    pairs: [['Stack', 'Last in, first out'], ['Queue', 'First in, first out'], ['Registry', 'Stores and looks up values by key'], ['History', 'Remembers past values so you can undo'], ['Toggle', 'Flips between two states']],
    hints: ['Think of a stack of plates and a line at a shop.'],
    explanation: 'A stack serves the newest item and a queue serves the oldest. A registry is a keyed map, a history keeps earlier values for undo, and a toggle alternates between two values. All of them are factories that keep their state private in a closure.',
    skills: ['closures'],
  }),
  matchEx({
    slug: 'match-fetch-transitions', title: 'Fetch state machine', difficulty: 2,
    prompt: 'Match each state and action with the next state of a fetch machine.',
    pairs: [['idle + fetch', 'loading'], ['loading + success', 'success, holding data'], ['loading + failure', 'error, holding a message'], ['error + retry', 'loading again'], ['success + fetch (refresh)', 'loading, starting a new request']],
    hints: ['Every request goes through loading first.'],
    explanation: 'A request always passes through `loading`, then ends in `success` or `error`. Retry and refresh start the cycle again. Modeling this as a discriminated union means data only exists in the success state.',
    skills: ['reducers', 'discriminated-unions'],
  }),
  matchEx({
    slug: 'match-validators', title: 'Validators',
    prompt: 'Match each validator from Runtime Validation with an input it accepts.',
    pairs: [['isPositiveInt', '42'], ['isEmailish', '"ada@example.com"'], ['isPercent', '0.75 within the range 0 to 1'], ['isIsoDateString', '"2024-05-01"'], ['parseBool', '"true" or "false" text']],
    hints: ['Look for the shape each name promises.'],
    explanation: 'Each guard checks one shape: a whole number above zero, something that looks like an email, a ratio between 0 and 1, a YYYY-MM-DD date string, and boolean text that `parseBool` converts to a real boolean.',
    skills: ['crud-validation'],
  }),
  matchEx({
    slug: 'match-case-conversions', title: 'Key naming conversions',
    prompt: 'Match each conversion with its result.',
    pairs: [["snakeToCamel('user_id')", 'userId'], ["camelToSnake('createdAt')", 'created_at'], ["camelToKebab('firstName')", 'first-name'], ["kebabToCamel('max-age')", 'maxAge']],
    hints: ['Snake uses underscores, kebab uses hyphens, camel uses capitals.'],
    explanation: 'Databases usually use snake_case, URLs and CSS use kebab-case, and JavaScript uses camelCase. Converting once at the boundary keeps each layer in its own convention.',
    skills: ['data-transformation'],
  }),
  matchEx({
    slug: 'match-result-http', title: 'Result to HTTP status',
    prompt: 'Match each result kind with the HTTP status `resultToHttp` should map it to.',
    pairs: [['ok', '200'], ['invalid input', '400'], ['unauthorized', '401'], ['not found', '404'], ['conflict', '409']],
    hints: ['4xx statuses describe what the client did wrong.'],
    explanation: 'Mapping each error kind of a discriminated result to one status keeps API errors consistent. 400 is bad input, 401 is missing authentication, 404 is a missing resource, and 409 is a conflict with current state.',
    skills: ['error-contracts', 'discriminated-unions'],
  }),
  matchEx({
    slug: 'match-data-shapes', title: 'Shapes of the same data',
    prompt: 'Match each shape from API Types & DTO Mapping with its description.',
    pairs: [['Database row', 'snake_case columns, may include password_hash'], ['Domain model', 'what the app works with internally'], ['Response DTO', 'exactly what the API sends to clients'], ['Patch body', 'only the fields a client wants to change'], ['List response', 'items plus total and hasMore']],
    hints: ['Which shape is the only one clients ever see?'],
    explanation: 'The same user exists as a row, an internal model, and a DTO. Mapping functions sit between them so each can change independently. Patch bodies are partial by nature, and list responses wrap items with paging metadata.',
    skills: ['data-transformation'],
  }),
  matchEx({
    slug: 'match-envelope-fields', title: 'Envelope fields',
    prompt: 'Match each field of `Envelope<T>` with its job.',
    pairs: [['`id`', 'Detect duplicate deliveries'], ['`type`', 'Route to the right handler'], ['`version`', 'Pick which payload shape to expect'], ['`at`', 'Record when the event happened'], ['`payload`', 'Carry the data itself']],
    explanation: 'Every message shares the same outer fields. Only `payload` varies, which is why it is typed with the generic `T`. `id` supports deduplication, `type` and `version` drive routing and upcasting.',
    skills: ['generics'],
  }),
  matchEx({
    slug: 'match-consumer-outcomes', title: 'What a consumer does', difficulty: 2,
    prompt: 'Match each situation from the systems view with what a typed consumer should do.',
    pairs: [['A message id it already processed', 'Drop it as a redelivery'], ['A version 1 payload', 'Upcast it to the latest shape'], ['A type it has never seen', 'Park it in a dead-letter queue'], ['A temporary failure in a handler', 'Retry it later'], ['Bytes that fail validation', 'Reject it without crashing the stream']],
    hints: ['None of these should stop the whole stream.'],
    explanation: 'A robust consumer keeps going. Duplicates are dropped by id, old versions are upcast, unknown types and invalid messages are set aside for a human, and transient failures are retried.',
    skills: ['idempotency', 'reliability'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, but only if you stay active.

At each checkpoint, **predict the next step before you reveal it**. For TypeScript, the prediction is often about the compiler: "will this line compile?", "what type does this variable have here?", or "what does the caller get back?". Predicting and then checking is far stronger than reading passively.

### Worked example

Here is how to work one checkpoint. Suppose a step shows:

\`\`\`ts
function first(items: any[]) { return items[0]; }
const n = first([1, 2, 3]);
\`\`\`

and asks *"What type does \`n\` have?"* Before revealing, reason it out: the parameter is \`any[]\`, so \`items[0]\` is \`any\`, and the function returns \`any\`. Commit to "\`any\`", then reveal. The next step confirms it and introduces \`<T>\` to fix it. If you had guessed \`number\`, that gap is exactly what the example is teaching.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Reading only the final code. The intermediate steps, including the broken versions, show *why* the final shape is right.
- Moving on without re-deriving the solution. After the last step, cover it and write the function yourself.
`, [
  stepsEx({
    slug: 'worked-first-generic', title: 'From any to a generic',
    prompt: 'Goal: type `firstOrNull(items)` so callers get back the element type of the array they pass in, or `null`.',
    steps: [
      { text: 'Start untyped:\n\n```ts\nfunction firstOrNull(items: any[]): any {\n  return items.length > 0 ? items[0] : null;\n}\nconst n = firstOrNull([1, 2, 3]);\n```',
        question: 'What type does `n` have?', options: ['`number`', '`any`', '`number | null`'], answer: 1 },
      { text: 'It is `any`. The function throws away what it knew about the array, so `n.toUpperCase()` compiles and crashes at runtime. Add a type parameter that links input to output:\n\n```ts\nfunction firstOrNull<T>(items: T[]): T | null { ... }\n```',
        question: 'Now what type does `firstOrNull([1, 2, 3])` return?', options: ['`number | null`', '`T | null`, left unresolved', '`unknown`'], answer: 0 },
      { text: 'The compiler infers `T = number` from the argument, so the result is `number | null`. The caller must handle `null` before doing arithmetic.',
        question: 'What does `firstOrNull([])` infer for `T`?', options: ['`never`, because the array literal has no elements to infer from', '`null`', 'A compile error, because the array literal is empty'], answer: 0 },
      { text: 'An empty array literal gives the compiler nothing to infer from, so `T` becomes `never` and the result type is `null`, which is accurate. Final version:\n\n```ts\nfunction firstOrNull<T>(items: T[]): T | null {\n  return items.length > 0 ? items[0] : null;\n}\n```' },
    ],
    hints: ['A type parameter connects the type of an argument to the type of the result.'],
    explanation: 'Replacing `any` with `<T>` keeps the element type flowing from the argument to the result. Inference fills in `T` at each call site, so the caller gets a precise `T | null` without writing any type arguments.',
    skills: ['generics'],
  }),
  stepsEx({
    slug: 'worked-group-by', title: 'Typing groupBy',
    prompt: 'Goal: `groupBy(items, keyOf)` returns an object mapping each key to the items with that key. Example: grouping `[{ n: 1 }, { n: 2 }, { n: 3 }]` by odd/even gives `{ odd: [{ n: 1 }, { n: 3 }], even: [{ n: 2 }] }`.',
    steps: [
      { text: 'The input is an array of some item type, and the key comes from a callback. Start with the signature:\n\n```ts\nfunction groupBy<T>(items: T[], keyOf: (item: T) => string)\n```',
        question: 'Which return type describes "string keys mapping to arrays of items"?', options: ['`T[]`', '`Record<string, T[]>`', '`Record<string, T>` with one T per key'], answer: 1 },
      { text: 'Each key holds a list of items, so the result is `Record<string, T[]>`. Now the body: loop, compute the key, and push into the right bucket.\n\n```ts\nconst groups: Record<string, T[]> = {};\nfor (const item of items) {\n  const key = keyOf(item);\n  groups[key].push(item);\n}\n```',
        question: 'What happens on the very first item?', options: ['It is pushed into a new array that is created on demand', 'It throws, because `groups[key]` is `undefined`', 'It is skipped'], answer: 1 },
      { text: 'The first time a key appears, `groups[key]` does not exist yet, so `.push` throws. Create the bucket on demand:\n\n```ts\n(groups[key] ??= []).push(item);\n```\n\n`??=` assigns a new array only when the bucket is missing.',
        question: 'Should `groupBy` change the input array?', options: ['No, it only reads `items` and builds a new object', 'Yes, it sorts the items into groups in place'], answer: 0 },
      { text: 'Final version:\n\n```ts\nfunction groupBy<T>(items: T[], keyOf: (item: T) => string): Record<string, T[]> {\n  const groups: Record<string, T[]> = {};\n  for (const item of items) {\n    (groups[keyOf(item)] ??= []).push(item);\n  }\n  return groups;\n}\n```\n\nThe input is untouched, and the items keep their original order inside each group.' },
    ],
    hints: ['Think about what exists in `groups` before the first push for a key.'],
    explanation: 'The return type `Record<string, T[]>` says exactly what callers get. The `??=` operator creates each bucket on first use, which fixes the crash on new keys, and the function only reads its input.',
    skills: ['generics', 'data-transformation'],
  }),
  stepsEx({
    slug: 'worked-get-prop', title: 'Constraining a key',
    prompt: 'Goal: `getProp(obj, key)` should reject keys that do not exist and return the precise type of the property.',
    steps: [
      { text: 'First attempt:\n\n```ts\nfunction getProp<T>(obj: T, key: string) {\n  return obj[key];\n}\n```',
        question: 'Does this compile (with strict settings)?', options: ['Yes', 'No, a plain `string` cannot index an arbitrary `T`'], answer: 1 },
      { text: 'It fails: `T` might have no property with that name. Introduce a second type parameter for the key, constrained to the keys of `T`:\n\n```ts\nfunction getProp<T, K extends keyof T>(obj: T, key: K) {\n  return obj[key];\n}\n```',
        question: 'For `user: { id: number; name: string }`, what does `getProp(user, "nmae")` do?', options: ['Returns `undefined`', 'Compile error: `"nmae"` is not assignable to `"id" | "name"`'], answer: 1 },
      { text: 'The typo is caught at compile time, because `K` must be `"id"` or `"name"`. Now state the return type explicitly as the indexed access `T[K]`.',
        question: 'What does `getProp(user, "id")` return?', options: ['`string | number`', '`number`', '`T[K]` with nothing resolved'], answer: 1 },
      { text: 'With `K = "id"`, `T[K]` resolves to `number`. Final version:\n\n```ts\nfunction getProp<T, K extends keyof T>(obj: T, key: K): T[K] {\n  return obj[key];\n}\n```' },
    ],
    hints: ['A second type parameter can stand for the key itself.'],
    explanation: '`K extends keyof T` limits keys to real property names and catches typos. Because `K` is the specific literal the caller passed, `T[K]` resolves to the exact type of that one property.',
    skills: ['generics'],
  }),
  stepsEx({
    slug: 'worked-typed-stack', title: 'A typed stack factory',
    prompt: 'Goal: `createStack<T>()` returns `push`, `pop`, `peek`, and `toArray`, with the items kept private.',
    steps: [
      { text: 'Put the state in a local variable and return methods that close over it:\n\n```ts\nfunction createStack<T>() {\n  const items: T[] = [];\n  return {\n    push: (item: T) => { items.push(item); },\n    pop: () => items.pop(),\n  };\n}\n```',
        question: 'Can code outside the factory read `items` directly?', options: ['Yes, as `stack.items`', 'No, it is only reachable through the returned methods'], answer: 1 },
      { text: '`items` is not a property of the returned object. It lives in the closure, so it is private. Next, `peek` should look at the top item without removing it.',
        question: 'What should `peek()` return on an empty stack, and what is its honest return type?', options: ['`undefined`, typed `T | undefined`', '`null`, typed `T`', 'It should throw, so it is typed `never` for callers'], answer: 0 },
      { text: '`items[items.length - 1]` on an empty array is `undefined`, so the return type is `T | undefined`, matching `pop`. Now add `toArray` for debugging and tests.',
        question: 'Which body keeps the stack private?', options: ['`toArray: () => items`', '`toArray: () => [...items]`'], answer: 1 },
      { text: 'Returning `items` would hand out the internal array, so callers could change the stack. A copy keeps control inside the factory. Final version:\n\n```ts\nfunction createStack<T>() {\n  const items: T[] = [];\n  return {\n    push: (item: T) => { items.push(item); },\n    pop: (): T | undefined => items.pop(),\n    peek: (): T | undefined => items[items.length - 1],\n    toArray: (): T[] => [...items],\n  };\n}\n```\n\nCallers write `createStack<number>()`, because there is no argument to infer `T` from.' },
    ],
    hints: ['Ask what each method hands back to the caller.'],
    explanation: 'The closure provides privacy, and `T` keeps every method consistent about the element type. Returning a copy from `toArray` closes the last leak. The explicit type argument is needed because the factory has no parameters.',
    skills: ['closures', 'generics'],
  }),
  stepsEx({
    slug: 'worked-omit-runtime', title: 'The runtime half of Omit',
    prompt: 'Goal: `omit(obj, keys)` returns a copy without the listed keys, typed as `Omit<T, K>`. Use it to remove `passwordHash` from a user.',
    steps: [
      { text: 'Types vanish at runtime, so `Omit<User, "passwordHash">` alone removes nothing from the object. You need code. Start with a copy:\n\n```ts\nfunction omit<T, K extends keyof T>(obj: T, keys: K[]): Omit<T, K> {\n  const out = { ...obj };\n```',
        question: 'Why copy with `{ ...obj }` before deleting?', options: ['To avoid deleting fields from the caller\'s object', 'Because `delete` only works on copies'], answer: 0 },
      { text: 'Deleting from `obj` would remove the field from the caller\'s user too. On the copy, delete each listed key:\n\n```ts\n  for (const key of keys) delete out[key];\n  return out;\n}\n```',
        question: 'Is the copy shallow or deep?', options: ['Shallow: nested objects are still shared with the original', 'Deep: everything is duplicated'], answer: 0 },
      { text: 'Spread is shallow. That is fine for removing top-level keys, but do not mutate nested objects on the result. Final usage:\n\n```ts\nconst publicUser = omit(user, ["passwordHash"]);\n// type: Omit<User, "passwordHash">\n```\n\nThe type says the field is gone, and the runtime code makes it true.' },
    ],
    hints: ['A type annotation never changes what is in an object at runtime.'],
    explanation: 'Utility types describe a shape, but only runtime code changes an object. `omit` copies first so the caller keeps its data, deletes the listed keys from the copy, and returns a value whose type matches what is really there.',
    skills: ['immutability', 'generics'],
  }),
  stepsEx({
    slug: 'worked-exhaustive-shapes', title: 'Adding a member to a union',
    prompt: 'Goal: add `triangle` to `Shape` safely, so the compiler finds every switch that needs a new case.',
    steps: [
      { text: 'The existing code:\n\n```ts\ntype Shape =\n  | { kind: "circle"; radius: number }\n  | { kind: "square"; size: number };\n\nfunction area(shape: Shape): number {\n  switch (shape.kind) {\n    case "circle": return Math.PI * shape.radius ** 2;\n    case "square": return shape.size ** 2;\n  }\n}\n```',
        question: 'Add `| { kind: "triangle"; base: number; height: number }` to `Shape`. What does the compiler say about `area`?', options: ['Nothing, it still compiles', 'The function can now end without returning a number, so it is an error'], answer: 1 },
      { text: 'With `strict` on, the compiler sees that `switch` no longer covers every member, so `area` might fall off the end and return `undefined`. That error depends on the return type annotation. A sturdier pattern is an explicit check in `default`:\n\n```ts\ndefault: {\n  const unreachable: never = shape;\n  throw new Error("Unhandled shape");\n}\n```',
        question: 'Inside `default`, before the triangle case is added, what type is `shape`?', options: ['`Shape`', '`{ kind: "triangle"; base: number; height: number }`', '`never`'], answer: 1 },
      { text: 'Only `triangle` is left after the two cases, so assigning it to `never` fails with a message naming the missing member. That works even in functions that return nothing. Add the case:\n\n```ts\ncase "triangle": return (shape.base * shape.height) / 2;\n```',
        question: 'After adding the triangle case, what type is `shape` in `default`?', options: ['`never`, so the check compiles again', '`Shape`'], answer: 0 },
      { text: 'Every member is handled, `shape` is `never` in `default`, and the code compiles. The next person who adds a member gets the same guided error in every switch that needs updating.' },
    ],
    hints: ['Think about what is left in the union after each `case` has removed its member.'],
    explanation: 'Each case removes one member from the union. The `never` assignment in `default` compiles only when nothing is left, so a forgotten case becomes a compile error that names the missing member.',
    skills: ['discriminated-unions'],
  }),
  stepsEx({
    slug: 'worked-fetch-machine', title: 'From flags to a state machine',
    prompt: 'Goal: replace `{ isLoading: boolean; data?: T; error?: string }` with a state union and a reducer.',
    steps: [
      { text: 'The flag version allows `{ isLoading: true, error: "timeout", data: [...] }`. Nothing stops it.',
        question: 'How many combinations of "loading or not", "has data or not", and "has error or not" does the flag version allow?', options: ['4', '8', '3'], answer: 1 },
      { text: 'Three yes/no facts give 2 x 2 x 2 = 8 combinations, but only four make sense. Model just those:\n\n```ts\ntype FetchState<T> =\n  | { status: "idle" }\n  | { status: "loading" }\n  | { status: "success"; data: T }\n  | { status: "error"; error: string };\n```',
        question: 'Can a value of this type be loading and have an error at the same time?', options: ['Yes', 'No, each status has its own fields'], answer: 1 },
      { text: 'Impossible states can no longer be written down. Now the reducer, with actions `fetch`, `resolve`, and `reject`:\n\n```ts\nfunction fetchReducer<T>(s: FetchState<T>, a: FetchAction<T>): FetchState<T> {\n  switch (a.type) {\n    case "fetch": return { status: "loading" };\n    case "resolve": return { status: "success", data: a.data };\n    case "reject": return { status: "error", error: a.message };\n  }\n}\n```',
        question: 'A late `resolve` arrives while the state is `idle` (the user cancelled). What does this reducer do?', options: ['Ignores it', 'Jumps to `success` anyway'], answer: 1 },
      { text: 'It jumps to `success`, because it never looks at the current state. Guard transitions that are only valid from `loading`:\n\n```ts\ncase "resolve":\n  return s.status === "loading" ? { status: "success", data: a.data } : s;\n```\n\nNow the machine only moves along real transitions, and anything else returns the state unchanged.' },
    ],
    hints: ['Count the combinations of independent flags.'],
    explanation: 'A union lists only the real states, so impossible combinations cannot be built. The reducer then controls which transitions are legal by checking the current status, ignoring stale events instead of jumping to a wrong state.',
    skills: ['reducers', 'discriminated-unions'],
  }),
  stepsEx({
    slug: 'worked-is-user-guard', title: 'Writing a type guard',
    prompt: 'Goal: `isUser(value: unknown): value is User` for `type User = { id: number; name: string; tags: string[] }`.',
    steps: [
      { text: 'With `unknown`, you cannot read any property yet. First rule out values that are not objects.',
        question: 'Which check correctly limits `value` to non-null objects?', options: ['`typeof value === "object"`', '`typeof value === "object" && value !== null`', '`value instanceof Object`'], answer: 1 },
      { text: '`typeof null` is `"object"`, so the null check is required. Now read fields through a loose view:\n\n```ts\nconst v = value as Record<string, unknown>;\n```\n\nEach field is `unknown`, so each needs its own check.',
        question: 'How do you check that `tags` is an array of strings?', options: ['`typeof v.tags === "object"`', '`Array.isArray(v.tags) && v.tags.every((t) => typeof t === "string")`', '`v.tags instanceof String`'], answer: 1 },
      { text: '`Array.isArray` confirms the array, and `every` checks each element. An empty array passes, which is correct. Combine all the checks with `&&`:\n\n```ts\nfunction isUser(value: unknown): value is User {\n  if (typeof value !== "object" || value === null) return false;\n  const v = value as Record<string, unknown>;\n  return typeof v.id === "number"\n    && typeof v.name === "string"\n    && Array.isArray(v.tags)\n    && v.tags.every((t) => typeof t === "string");\n}\n```',
        question: 'If you forget the `tags` check, does the code still compile?', options: ['No, the compiler checks guards against the type', 'Yes, the compiler trusts whatever a guard returns'], answer: 1 },
      { text: 'The compiler trusts the `value is User` promise without checking it. That is why guards need tests with bad input: a missing field, a wrong type, `null`, and an array where an object belongs.' },
    ],
    hints: ['`typeof null` is a famous trap.'],
    explanation: 'A guard narrows from `unknown` step by step: rule out primitives and null, then check every field\'s runtime type, including array elements. The compiler does not verify that your checks match the type, so the guard is only as good as its tests.',
    skills: ['type-narrowing', 'crud-validation'],
  }),
  stepsEx({
    slug: 'worked-parse-settings', title: 'Parsing settings into a Result',
    prompt: 'Goal: `parseSettings(raw: unknown)` returns `{ ok: true, value: Settings }` or `{ ok: false, errors: string[] }`, where `Settings = { port: number; debug: boolean }`.',
    steps: [
      { text: 'Define the result type as a discriminated union:\n\n```ts\ntype Result<T> = { ok: true; value: T } | { ok: false; errors: string[] };\n```',
        question: 'Why return all errors instead of stopping at the first one?', options: ['So the user can fix every problem in one pass', 'Because it is faster'], answer: 0 },
      { text: 'Collecting errors gives better feedback: "port must be 1 to 65535; debug must be a boolean" instead of one message at a time. Start with the object check, then check each field and push messages:\n\n```ts\nif (typeof raw !== "object" || raw === null) return { ok: false, errors: ["settings must be an object"] };\nconst r = raw as Record<string, unknown>;\nconst errors: string[] = [];\nif (typeof r.port !== "number" || !Number.isInteger(r.port) || r.port < 1 || r.port > 65535) errors.push("port must be 1 to 65535");\nif (typeof r.debug !== "boolean") errors.push("debug must be a boolean");\n```',
        question: 'When `errors` is empty, what should the success value contain?', options: ['`raw` itself', 'A new object with exactly `port` and `debug`'], answer: 1 },
      { text: 'Returning `raw` would pass along any extra keys, such as an injected `admin: true`. Build a fresh object with only the known fields:\n\n```ts\nif (errors.length > 0) return { ok: false, errors };\nreturn { ok: true, value: { port: r.port as number, debug: r.debug as boolean } };\n```',
        question: 'How does a caller get at `value`?', options: ['Read `result.value` directly', 'Check `if (result.ok)` first, which narrows to the success member'], answer: 1 },
      { text: 'Checking `result.ok` narrows the union, so `result.value` is only reachable on success, and `result.errors` only on failure. The type itself forces callers to handle both outcomes.' },
    ],
    hints: ['Think about what a user wants to see when several fields are wrong.'],
    explanation: 'A Result union carries either a checked value or every error, and callers must narrow on `ok` before using it. Building a fresh object instead of returning the raw input keeps unknown fields out of the rest of the app.',
    skills: ['crud-validation', 'discriminated-unions'],
  }),
  stepsEx({
    slug: 'worked-user-dto', title: 'Mapping a row to a DTO',
    prompt: 'Goal: turn a database row `{ id, display_name, email, password_hash, created_at: Date }` into the API shape `UserDto = { id: number; displayName: string; email: string; createdAt: string }`.',
    steps: [
      { text: 'One option is a generic `keysToCamel(row)`, which renames every key.',
        question: 'What is the problem with sending `keysToCamel(row)` as the response?', options: ['It is too slow', 'It would include `passwordHash`, and `createdAt` would still be a `Date`'], answer: 1 },
      { text: 'A generic rename copies every field, including the secret hash, and does not change value types. A DTO needs an explicit mapper that lists each field:\n\n```ts\nfunction toUserDto(row: UserRow): UserDto {\n  return {\n    id: row.id,\n    displayName: row.display_name,\n    email: row.email,\n    createdAt: row.created_at.toISOString(),\n  };\n}\n```',
        question: 'A teammate adds a `last_login_ip` column. What does the client see?', options: ['The new column, automatically', 'Nothing changes until someone adds it to the mapper and to `UserDto`'], answer: 1 },
      { text: 'Because the mapper lists fields explicitly, new columns stay private by default. Exposing one is a deliberate change to `UserDto`, which is the API contract.',
        question: 'Where should this mapper be called?', options: ['At the boundary, right before the response is sent', 'Inside every function that touches users'], answer: 0 },
      { text: 'Map once, at the edge. Inside the app, code works with rows or domain models. Clients only ever see `UserDto`, so the database schema can change without breaking them.' },
    ],
    hints: ['List what a client must never see.'],
    explanation: 'An explicit DTO mapper is an allowlist: only listed fields leave the server, and values are converted to wire-friendly forms like ISO date strings. Mapping at the boundary keeps the internal model and the API contract independent.',
    skills: ['data-transformation'],
  }),
  stepsEx({
    slug: 'worked-build-patch', title: 'Building a PATCH body',
    prompt: 'Goal: `buildPatch(before, after)` returns only the fields whose values changed, typed as `Partial<T>`.',
    steps: [
      { text: 'Start from the type: a patch holds some subset of the fields, so the return type is `Partial<T>`. Loop over the keys of `after`:\n\n```ts\nfunction buildPatch<T extends object>(before: T, after: T): Partial<T> {\n  const patch: Partial<T> = {};\n  for (const key of Object.keys(after) as (keyof T)[]) {\n```',
        question: 'Why the `as (keyof T)[]` cast?', options: ['`Object.keys` returns `string[]`, because objects may have extra keys at runtime', 'It changes the runtime keys'], answer: 0 },
      { text: '`Object.keys` is typed `string[]`, since an object can carry more keys than its type lists. The cast states that you only expect `T`\'s keys here. Inside the loop, compare and copy:\n\n```ts\n    if (before[key] !== after[key]) patch[key] = after[key];\n  }\n  return patch;\n}\n```',
        question: 'For `before = { name: "Ada", age: 36 }` and `after = { name: "Ada", age: 37 }`, what is the patch?', options: ['`{ age: 37 }`', '`{ name: "Ada", age: 37 }`', '`{}`'], answer: 0 },
      { text: 'Only `age` differs, so the patch is `{ age: 37 }`. One limit remains: `!==` compares objects by reference.',
        question: 'If `tags` is a new array with the same strings, is it in the patch?', options: ['No, the contents are equal', 'Yes, two different arrays are never `===`'], answer: 1 },
      { text: 'Reference comparison treats an equal but new array as changed. That is safe (an extra field in a patch is harmless), but if it matters, compare nested values with a deep-equality helper. The shallow version is correct for flat records.' },
    ],
    hints: ['`!==` on objects compares references, not contents.'],
    explanation: '`Partial<T>` is the natural type for a patch. Comparing each key and copying only changed values keeps request bodies small, and knowing that `!==` compares references tells you when a deep comparison is needed.',
    skills: ['crud-validation', 'generics'],
  }),
  stepsEx({
    slug: 'worked-consumer-pipeline', title: 'A typed consumer pipeline',
    prompt: 'Goal: process a batch of raw broker messages: validate envelopes, drop duplicates, upcast old versions, and dispatch by type, without letting one bad message stop the batch.',
    steps: [
      { text: 'Messages arrive as `unknown`, because a broker delivers whatever bytes it was given. Step one is a guard, `isEnvelope(raw): raw is Envelope<unknown>`, that checks `id`, `type`, `version`, and `payload`.',
        question: 'A message fails the guard. What should the pipeline do?', options: ['Throw, stopping the batch', 'Park it in a dead-letter list and continue'], answer: 1 },
      { text: 'Throwing would block every good message behind one bad one. Park it with a reason and move on. Next, deduplicate:\n\n```ts\nif (seen.has(env.id)) continue;\nseen.add(env.id);\n```',
        question: 'Why can the same id appear twice?', options: ['The producer has a bug', 'Brokers deliver at least once, so redeliveries are normal'], answer: 1 },
      { text: 'Redelivery is normal, so dedupe by `id` comes before any side effects. Then upcast: convert every `user.created` v1 payload to v2 so handlers see one shape.',
        question: 'The `type` is `"invoice.voided"`, which this consumer has never heard of. What now?', options: ['Park it as unknown and continue', 'Guess the closest handler'], answer: 0 },
      { text: 'Unknown types are parked, not guessed. A newer producer may have started publishing them before this consumer was updated. Finally, dispatch with a `switch` on `type`, with a `never` check in `default` for the types you do know:\n\n```ts\nfor (const raw of batch) {\n  if (!isEnvelope(raw)) { parked.push({ raw, reason: "invalid" }); continue; }\n  if (seen.has(raw.id)) continue;\n  seen.add(raw.id);\n  const msg = upcast(raw);\n  if (!msg) { parked.push({ raw, reason: "unknown type" }); continue; }\n  handle(msg);\n}\n```\n\nEach stage uses one idea from the course: guards, sets for idempotency, upcasting with unions, and exhaustive dispatch.' },
    ],
    hints: ['A consumer that crashes on one message blocks all the others.'],
    explanation: 'The pipeline validates at the edge, drops redeliveries by id, normalizes versions, and dispatches with an exhaustive switch. Invalid and unknown messages are parked rather than thrown, so one bad message never blocks the stream.',
    skills: ['idempotency', 'type-narrowing'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
