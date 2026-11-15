import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { typedFlashcard } from '../_formats.mjs';

// Practice Lab for Advanced TypeScript: the whole course through recall, Parsons problems, completion,
// spot-the-bug, matching and worked examples.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use this deck

Each card asks for one idea from the course: conditional and mapped types, template literal types, brands, exhaustive unions, assertion functions, schemas, Result types, typed emitters, inference control and builders. **Type or say the answer before you flip.** Retrieval is the exercise; recognising the answer afterwards is not.

### Worked example

Card: *What does \`[T] extends [string]\` do that \`T extends string\` does not?*

1. Commit first: "it stops distribution".
2. Flip: wrapping both sides in a tuple makes the conditional check the union **as a whole**, so \`AllStrings<string | number>\` is \`false\` rather than \`boolean\`.
3. You named the effect but not the result for a union. Rate it honestly: Got it with effort, not Easy.

### Common mistakes

- Flipping without an answer. No retrieval happened.
- Memorising syntax without the bug it prevents. For each card, also say which runtime failure the idea stops (a swapped id, a skipped listener, a silently ignored event).
- Rating recognition as recall: if you would not have produced the answer cold, mark it Again.
`, [
  typedFlashcard({ slug: 'card-distribution-off', front: 'How do you stop a conditional type from distributing over a union?', back: 'Wrap both sides in a tuple: `[T] extends [U] ? X : Y`.', accept: ['[T] extends [U]', 'wrap in a tuple', 'tuple', 'wrap both sides in a tuple', 'use a tuple'], explanation: 'Distribution only happens when the checked type is a bare type parameter; a one-element tuple is not bare.' }),
  typedFlashcard({ slug: 'card-remove-readonly', front: 'Which mapped-type modifier removes `readonly` from every property?', back: '`-readonly`, as in `{ -readonly [K in keyof T]: T[K] }`.', accept: ['-readonly'], explanation: 'The `-` prefix removes a modifier; `-?` does the same for optionality.' }),
  typedFlashcard({ slug: 'card-never-param', front: 'What parameter type does `assertNever` take, so that an unhandled union member is a compile error?', back: '`never`', accept: ['never'], explanation: 'Only `never` is assignable to `never`, so any member that reaches `default` unhandled fails to type-check at the call.' }),
  typedFlashcard({ slug: 'card-asserts', front: 'Which keyword turns a function into an assertion function that narrows its argument for the rest of the scope?', back: '`asserts`, as in `function assertIsUser(v: unknown): asserts v is User`.', accept: ['asserts'], explanation: 'An assertion function returns normally only when the check passes and throws otherwise.' }),
  typedFlashcard({ slug: 'card-noinfer', front: 'Which built-in type (TypeScript 5.4+) stops a parameter from being used to infer a type argument?', back: '`NoInfer<T>`', accept: ['NoInfer', 'NoInfer<T>'], explanation: 'With `fallback: NoInfer<T>`, `T` is inferred from the other arguments only, so a wrong fallback is an error instead of widening `T`.' }),
  flashcard({ slug: 'card-brand-runtime', front: 'Does a branded type such as `UserId` exist at runtime?', back: 'No. It is a compile-time marker. The validating constructor (the one place that casts) is what makes it honest at runtime.', explanation: 'A brand without a check in its constructor is just a renamed `string` with extra steps.' }),
  flashcard({ slug: 'card-emitter-copy', front: 'Why should an event emitter iterate over a copy of its listener array?', back: 'A listener that unsubscribes during `emit` would shift the live array, so the loop skips the next listener.', explanation: 'Copying (`[...list]`) fixes the set of listeners for one emit, which is also the behaviour callers expect.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## How to solve Parsons problems

A Parsons problem gives you the right lines in the wrong order, sometimes with a distractor that does not belong. Do not drag lines at random: first find the **skeleton** (the signature and the closing brace), then the **guards** that must run first, then the main work, then the return.

### Worked example

Lines for a typed \`pick\`: \`return out;\`, \`const out = {} as Pick<T, K>;\`, \`export function pick<...>(obj: T, keys: readonly K[]): Pick<T, K> {\`, \`for (const key of keys) out[key] = obj[key];\`, \`}\`.

1. Skeleton: the \`export function\` line first and \`}\` last.
2. \`out\` must exist before the loop writes to it, so the declaration is second.
3. The loop fills \`out\`; the \`return\` comes after it.

For type-level problems the same idea applies: the type name and \`=\` first, the condition (\`extends ... ?\`), then the true branch, then the false branch.

### Common mistakes

- Placing a \`return\` before the loop that builds its value.
- Keeping a distractor because it looks familiar. Ask what would break if it were included.
- Ignoring indentation. It shows which lines belong inside a block.
`, [
  parsonsEx({
    slug: 'parsons-keys-of-type',
    prompt: 'Arrange the lines into `KeysOfType<T, V>`: the union of keys of `T` whose values are assignable to `V`.',
    lines: [
      'type KeysOfType<T, V> = {',
      '  [K in keyof T]-?: T[K] extends V ? K : never',
      '}[keyof T];',
    ],
    distractors: ['};'],
    hints: ['The mapped type is indexed with `[keyof T]` on its closing line.'],
    explanation: 'The mapped type maps each key to itself or `never`, and the closing `}[keyof T]` turns it into a union. Closing with `};` would leave an object type instead of a union.',
  }),
  parsonsEx({
    slug: 'parsons-to-user-id',
    prompt: 'Arrange the lines into a validating constructor for a branded `UserId`.',
    lines: [
      'export function toUserId(raw: string): UserId {',
      "  if (!/^u_[a-z0-9]{6}$/.test(raw)) {",
      "    throw new TypeError('not a user id: ' + raw);",
      '  }',
      '  return raw as UserId;',
      '}',
    ],
    distractors: ['  return raw;'],
    hints: ['The cast comes after the check, as the last statement.'],
    explanation: 'The check must run before the cast, and the cast must be there (a bare `return raw` returns a `string`, which is not a `UserId`). This constructor is the only place the cast is allowed.',
  }),
  parsonsEx({
    slug: 'parsons-emit-copy',
    prompt: 'Arrange the body of a typed `emit` so a listener that unsubscribes itself cannot cause another to be skipped.',
    lines: [
      'emit<K extends keyof Events>(name: K, payload: Events[K]): number {',
      '  const current = [...(listeners[name] ?? [])];',
      '  for (const fn of current) fn(payload);',
      '  return current.length;',
      '}',
    ],
    distractors: ['  for (const fn of listeners[name] ?? []) fn(payload);'],
    hints: ['Which loop iterates over a snapshot?'],
    explanation: 'Copying first fixes the set of listeners for this emit; looping over the live array is the bug the distractor reintroduces.',
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## How to use completion problems

Each blank is one decision: a keyword, an operator or a type. Read the whole snippet before filling anything, and say out loud what the finished code does. Then fill the blank that the rest of the code depends on.

### Worked example

\`type Defined<T> = T extends ___ | undefined ? never : T;\`

1. The result is "T without null and undefined", so the condition lists what to remove.
2. \`undefined\` is already there, so the blank is \`null\`.
3. Check by substitution: \`Defined<string | null>\` distributes to \`string | never\`, which is \`string\`.

Substituting a small concrete type is the quickest way to check any type-level blank.

### Common mistakes

- Filling blanks left to right without reading the end of the line, which often decides the answer.
- Confusing \`keyof T\` (the keys) with \`T[keyof T]\` (the values).
- Writing \`extends\` where \`satisfies\` is meant: one constrains a type parameter, the other checks a value.
`, [
  fillEx({ slug: 'fill-defined', prompt: 'Complete `Defined<T>`, which removes `null` and `undefined`.', template: 'type Defined<T> = T extends ___ | undefined ? ___ : T;', blanks: [['null'], ['never']], hints: ['Which type disappears from a union?'], explanation: 'Members that match the condition become `never`, which vanishes from the resulting union.', skills: ['generics'] }),
  fillEx({ slug: 'fill-params-pattern', prompt: 'Complete the first branch of `ParamNames`, which extracts `:name` segments from a route pattern.', template: 'type ParamNames<P extends string> =\n  P extends `${string}:${___ Name}/${infer Rest}` ? Name | ParamNames<___> : never;', blanks: [['infer'], ['Rest']], hints: ['The recursion continues on whatever follows the first parameter.'], explanation: '`infer Name` captures one parameter; recursing on `Rest` collects the others.', skills: ['generics'] }),
  fillEx({ slug: 'fill-plan-limits', prompt: 'Complete the declaration so every plan is checked and the limits keep their literal types.', template: "const LIMITS = { free: 100, pro: 1000, team: 5000 } as ___ ___ Record<Plan, number>;", blanks: [['const'], ['satisfies']], hints: ['One keeps literals; one checks the shape without widening.'], explanation: '`as const` keeps `1000` as a literal and makes the object readonly; `satisfies` checks that every plan has a number.', skills: ['type-narrowing'] }),
  fillEx({ slug: 'fill-result-narrow', prompt: 'Complete the check so the code can read `r.value` afterwards.', template: 'const r = parsePort(raw);\nif (___r.ok) return res.status(400).json({ error: r.___ });\nlisten(r.value);', blanks: [['!'], ['error']], hints: ['Handle the failure branch first and return.'], explanation: 'Returning early when `!r.ok` narrows `r` to the success member on the next line.', skills: ['error-handling'] }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## How to hunt type-level and runtime bugs

Bugs in typed code come in two kinds: a **type that promises too much** (a predicate that checks one field, a cast, a missing \`readonly\`) and **runtime code that disagrees with its type** (a parser that keeps extra keys, a sort that mutates). For each snippet, first restate what the type promises, then check whether every line keeps that promise.

### Worked example

~~~ts
function isUser(x: unknown): x is User {
  return typeof x === 'object' && x !== null && 'name' in x;
}
~~~

The type promises \`name\`, \`age\` and \`email\`. The body proves only \`name\`. The bug is on the \`return\` line, even though the crash shows up later where \`user.age\` is used.

### Common mistakes

- Clicking the line where the symptom appears rather than the line that causes it.
- Assuming that code that compiles is correct. Casts, predicates and \`!\` are where the compiler trusts you.
- Missing a mutation hidden in a method name (\`sort\`, \`push\`, \`splice\`).
`, [
  spotEx({
    slug: 'spot-predicate-lie',
    prompt: 'Requests with only a `name` field get through, and `user.age.toFixed()` later crashes with "Cannot read properties of undefined". Which line is the bug?',
    code: code`
      type User = { name: string; age: number };

      function isUser(x: unknown): x is User {
        return typeof x === 'object' && x !== null && 'name' in x;
      }

      export function handle(body: unknown) {
        if (!isUser(body)) throw new TypeError('bad body');
        return body.age.toFixed(0);
      }
    `,
    bugLines: [4],
    hints: ['What does the predicate promise, and what does its body check?'],
    explanation: 'Line 4 proves only that `name` exists, but the return type promises a whole `User`. The crash happens on line 9, where the compiler trusted the predicate. Check `age` with `Number.isInteger` as well, or parse the body with a schema.',
    skills: ['type-narrowing'],
  }),
  spotEx({
    slug: 'spot-schema-leak',
    prompt: 'A client sends `{ name: "Ada", isAdmin: true }` to the profile endpoint and becomes an admin. Which line of the parser lets it through?',
    code: code`
      export function obj(shape) {
        return {
          parse(input) {
            if (typeof input !== 'object' || input === null) throw new Error('expected object');
            for (const key of Object.keys(shape)) shape[key].parse(input[key]);
            return input;
          },
        };
      }
    `,
    bugLines: [6],
    hints: ['Which object does the parser hand back?'],
    explanation: 'Line 6 returns the original input, extra keys and all, after checking only the known ones. A parser must build and return a new object containing only the keys in its shape. (Line 4 also lets arrays through, a second, smaller bug.)',
    skills: ['crud-validation'],
  }),
  spotEx({
    slug: 'spot-builder-push',
    prompt: '`const active = from(users).where("active", true); const admins = active.where("role", "admin");` Afterwards `active.select("id")` returns only admins. Which line is wrong?',
    code: code`
      function make(rows, filters) {
        return {
          where(key, value) {
            filters.push((row) => row[key] === value);
            return make(rows, filters);
          },
          select(...keys) {
            return rows.filter((row) => filters.every((f) => f(row)))
              .map((row) => Object.fromEntries(keys.map((k) => [k, row[k]])));
          },
        };
      }
    `,
    bugLines: [4],
    hints: ['Do the two builders have their own filter lists?'],
    explanation: 'Line 4 pushes into the array both builders share, so adding a filter to `admins` adds it to `active` too. Pass a new array instead: `make(rows, [...filters, f])`.',
    skills: ['immutability'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## How to use matching drills

Matching trains discrimination: telling apart ideas that look alike. Before you match anything, read all the right-hand items and group them. Then match the pairs you are sure of, and use elimination only for the last one or two.

### Worked example

Left: \`as\`, \`satisfies\`, \`asserts x is T\`. Right: "checks nothing", "checks a value, keeps its type", "throws or narrows".

1. Sure first: \`asserts\` belongs to an assertion function, so "throws or narrows".
2. \`satisfies\` is the operator introduced to check without widening, so "checks a value, keeps its type".
3. That leaves "checks nothing" for \`as\`, which also matches what you know: a type assertion only changes what the compiler believes.

### Common mistakes

- Matching by surface words ("type" appears in many items) instead of by what each construct does.
- Not checking the last pair by its own merits after elimination.
- Skipping the explanation after a correct match. It often adds the edge case you will need later.
`, [
  matchEx({
    slug: 'match-type-tools',
    prompt: 'Match each type-level tool with the job it does.',
    pairs: [
      ['conditional type with `infer`', 'extract a type from inside another'],
      ['mapped type with `as`', 'rename or drop keys'],
      ['template literal type', 'describe strings with structure'],
      ['branded type', 'make same-shaped values incompatible'],
      ['`assertNever`', 'make a missed union case a build error'],
    ],
    hints: ['Start with the one whose name says what it does.'],
    explanation: 'Each tool answers a different question: extracting, reshaping, describing strings, separating look-alike values, and proving every case is handled.',
  }),
  matchEx({
    slug: 'match-runtime-twins',
    prompt: 'Each type has a runtime twin that makes it honest. Match them.',
    pairs: [
      ['`UserId` brand', 'an anchored regex in the constructor'],
      ['`DeepReadonly<T>`', 'a recursive `Object.freeze`'],
      ['`ParamsOf<P>`', 'segment-by-segment matching with decoding'],
      ['`Infer<typeof schema>`', 'the schema\'s `parse` method'],
      ['`Pick<Row, K>` from `select`', 'building new objects with only those keys'],
    ],
    hints: ['Types are erased; ask which runtime code enforces the same rule.'],
    explanation: 'Every type in this course is paired with code that checks or enforces the same rule at runtime, because data from outside never passes through the compiler.',
  }),
  matchEx({
    slug: 'match-bugs-prevented',
    prompt: 'Match each technique with the bug it prevents.',
    pairs: [
      ['branded ids', 'swapped user and order ids'],
      ['`assertNever` in `default`', 'new events silently ignored'],
      ['iterating over a copy in `emit`', 'a listener skipped mid-emit'],
      ['stripping unknown keys in `parse`', 'mass assignment of `isAdmin`'],
      ['`NoInfer` on a fallback', 'an invalid default widening the type'],
    ],
    hints: ['Each bug appeared in a lesson, usually in its spot-the-bug exercise.'],
    explanation: 'Knowing which bug a technique prevents is what tells you when it is worth the extra type-level code.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## How to study a worked example

A worked example shows an expert solution one step at a time. At each checkpoint, **predict the next step before revealing it**. The prediction is what makes you learn; reading straight through feels easy and teaches little.

### Worked example (of a worked example)

Step 1 shows \`type R = ParamNames<'/a/:x/b/:y'>\` and asks what the first pattern infers for \`Name\`.

1. Predict: the first pattern is \`\${string}:\${infer Name}/\${infer Rest}\`. The leading \`\${string}\` takes \`/a/\`, and \`Name\` stops at the next \`/\`, so \`Name = 'x'\` and \`Rest = 'b/:y'\`.
2. Reveal and compare. If you guessed \`'x/b'\`, notice why: inference for \`Name\` stops at the first match of the following \`/\`.
3. Carry the corrected model into the next step.

### Common mistakes

- Revealing before predicting.
- Moving on after a wrong prediction without working out why it was wrong.
- Studying only the final code; the steps show the reasoning you need for a new problem.
`, [
  stepsEx({
    slug: 'steps-param-names',
    prompt: "Evaluate `ParamNames<'/a/:x/b/:y'>` with the two-branch definition from the template literal lesson.",
    steps: [
      { text: "First branch: the pattern `${string}:${infer Name}/${infer Rest}`. The leading `${string}` matches `/a/`.", question: 'What does `Name` infer as?', options: ["`'x'`", "`'x/b'`", "`'a'`", "`'x/b/:y'`"], answer: 0 },
      { text: "`Name` stops at the first `/` after the colon: `'x'`, and `Rest` is `'b/:y'`. The result is `'x' | ParamNames<'b/:y'>`.", question: "Which branch matches `'b/:y'`?", options: ['The second: no `/` follows `:y`', 'The first, because there is a `/` in it', 'Neither: the result is never', 'Both, so it is a union'], answer: 0 },
      { text: "Only the second pattern `${string}:${infer Name}` matches `'b/:y'`, giving `'y'`. So the result is `'x' | 'y'`, and `ParamsOf` maps both to `string`." },
    ],
    hints: ['Inference for a placeholder stops at the first match of the literal that follows it.'],
    explanation: 'Type-level parsing is ordinary recursion: peel one piece, recurse on the rest, stop when no pattern matches. Knowing where `infer` stops lets you predict the result for any route.',
    skills: ['generics'],
  }),
  stepsEx({
    slug: 'steps-brand-flow',
    prompt: 'Follow a value through a branded-id design.',
    steps: [
      { text: "`const raw = req.params.id;` has type `string`. The handler calls `refund(raw, orderId)`, where `refund(userId: UserId, orderId: OrderId)`.", question: 'Does it compile?', options: ['No: a string is not a UserId', 'Yes: a UserId is still a string underneath', 'Yes, with a warning', 'No: orderId is a string'], answer: 0 },
      { text: 'It does not compile: `string` lacks the brand property. The fix is to call `toUserId(raw)` first.', question: "What does `toUserId('U_ABC123')` do?", options: ['Throws a TypeError', 'Returns the id lower-cased', "Returns `'U_ABC123'` branded", 'Returns `null`'], answer: 0 },
      { text: 'The anchored lower-case pattern rejects it, so it throws before any refund is attempted. Valid ids come back branded, and from there the compiler tracks them through every call.' },
    ],
    hints: ['A brand is a property a plain string does not have.'],
    explanation: 'The brand moves the "is this really a user id?" question to one place at the edge of the system; everywhere else the compiler answers it.',
    skills: ['crud-validation'],
  }),
  stepsEx({
    slug: 'steps-exhaustive-add',
    prompt: 'See what happens when a union grows.',
    steps: [
      { text: "`area(s: Shape)` handles `circle` and `rect` and ends with `default: return assertNever(s)`. A teammate adds `{ kind: 'tri'; b: number; h: number }` to `Shape`.", question: 'What type does `s` have in `default` now?', options: ["The `tri` member", '`never`, as before the change', '`Shape`', '`unknown`'], answer: 0 },
      { text: "`s` is the `tri` member, which is not assignable to `never`, so `assertNever(s)` is a compile error.", question: 'Where does the error appear?', options: ['At the `assertNever(s)` call', 'Where `tri` shapes are created', 'At the `Shape` type definition', 'Nowhere until runtime'], answer: 0 },
      { text: 'The error points at the switch that needs a new case. Add `case \'tri\': return (s.b * s.h) / 2;` and the build is green again.' },
    ],
    hints: ['Narrowing removes each handled member; what is left in `default`?'],
    explanation: 'Exhaustiveness checking turns "remember to update every switch" into a list of compile errors, one per switch that needs the new case.',
    skills: ['discriminated-unions'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
