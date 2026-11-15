import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for TypeScript Basics: the whole course reviewed through flashcards,
// Parsons problems, fill-in, spot-the-bug, matching, and worked examples. Snippets use TS syntax.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course: annotations, interfaces, arrays and tuples, function types, unions, narrowing, literal types, \`type\` vs \`interface\`, and typed contracts between services. **Answer in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading feels productive but builds much weaker memories.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back tomorrow.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *What does \`readonly id: number\` enforce at runtime?*

1. Commit to an answer first, for example "the object is frozen, so assignments fail".
2. Flip: **nothing at runtime**. \`readonly\` is a compiler rule. \`user.id = 5\` will not compile, but the emitted JavaScript object is still mutable.
3. Your answer was wrong, so press **Again**. Notice the general lesson too: every type is erased when TypeScript compiles to JavaScript.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing syntax without the reason. Most cards here have a "why" in the back; say it too.
`, [
  flashcard({ slug: 'card-annotation-syntax', front: 'How do you annotate a function that takes a string and returns a number?', back: 'Put `: type` after each parameter and after the parameter list: `function len(s: string): number { return s.length; }`', explanation: 'Annotations always follow the name they describe.' }),
  flashcard({ slug: 'card-inference', front: 'Where should you write annotations, and where can you let TypeScript infer?', back: 'Annotate function boundaries (parameters and return types). Let inference handle locals: `const n = 5` is already a number.', explanation: 'Annotating every local adds noise without adding safety; the boundaries are where contracts live.' }),
  flashcard({ slug: 'card-any', front: 'What does the type `any` do?', back: 'It turns off checking for that value. Any property access or call compiles, so the bug moves to runtime. Every `any` is a hole in the safety net.', explanation: 'Reaching for `any` to silence an error hides the problem instead of fixing it.' }),
  flashcard({ slug: 'card-erasure', front: 'What happens to types when TypeScript compiles to JavaScript?', back: 'They are **erased**. Annotations check code before it runs; they never convert or validate values at runtime. A `string` passed where `number` was declared (through `any` or JSON) stays a string.', explanation: 'This is why data from outside the program still needs runtime checks.' }),
  flashcard({ slug: 'card-optional-prop', front: 'In `interface User { email?: string }`, what type does reading `user.email` have?', back: '`string | undefined`. The property may be absent, so the compiler makes you handle the `undefined` case before calling string methods.', explanation: 'Optional properties turn "undefined is not a function" crashes into compile errors.' }),
  flashcard({ slug: 'card-readonly', front: 'What does `readonly id: number` enforce?', back: 'Only a compile-time rule: assigning `user.id = 5` will not compile. At runtime the object is still mutable.', explanation: 'Like every type feature, `readonly` is erased. Use `Object.freeze` for runtime protection.', skills: ['immutability'] }),
  flashcard({ slug: 'card-structural', front: 'What does it mean that TypeScript is *structural*?', back: 'Any value with the required properties of the right types satisfies an interface. No `implements` declaration is needed.', explanation: 'Compatibility is decided by shape, not by the name of a declared type.' }),
  flashcard({ slug: 'card-array-vs-tuple-syntax', front: 'What is the difference between `number[]` and `[number]`?', back: '`number[]` (same as `Array<number>`) is any number of numbers. `[number]` is a **tuple** of exactly one number.', explanation: 'The brackets go after the element type for arrays, and around the element types for tuples.' }),
  flashcard({ slug: 'card-tuple-use', front: 'What is a tuple type such as `[string, number]` good for?', back: 'A fixed-length array where each position has its own type, for example returning two values at once: `function minMax(nums: number[]): [number, number]`. At runtime it is a plain array.', explanation: 'Destructuring a tuple (`const [lo, hi] = ...`) keeps each position\'s type.' }),
  flashcard({ slug: 'card-function-type', front: 'How do you write the type "a function that takes a number and returns a boolean"? Why not just `Function`?', back: '`(n: number) => boolean`. `Function` accepts any function with any arguments, so it checks nothing, like `any` for functions.', explanation: 'Spelling out the signature lets the compiler check both the callback and how it is called.', skills: ['higher-order-functions'] }),
  flashcard({ slug: 'card-contextual-typing', front: 'In `countMatching([1, 2], (n) => n > 1)`, why does `n` need no annotation?', back: 'Contextual typing: TypeScript infers `n: number` from the callback type the parameter expects, `(n: number) => boolean`.', explanation: 'Inline callbacks get their parameter types from where they are passed.', skills: ['higher-order-functions'] }),
  flashcard({ slug: 'card-optional-param', front: 'What are the rules for optional and default parameters?', back: '`port?: number` makes the type `number | undefined`. `greeting = "Hello"` infers the type and lets callers omit it. Optional and defaulted parameters must come after required ones.', explanation: 'A required parameter after an optional one is a compile error.' }),
  flashcard({ slug: 'card-void-never', front: 'What is the difference between the return types `void` and `never`?', back: '`void`: the function returns, but its result should not be used (loggers, handlers). `never`: the function never returns normally; it always throws or loops forever.', explanation: 'A `never` helper like `fail(msg)` lets the compiler know code after the call is unreachable.' }),
  flashcard({ slug: 'card-union-ops', front: 'Given `id: string | number`, which operations can you use before narrowing?', back: 'Only operations valid for **every** member, such as `"#" + id`. `id.toUpperCase()` is an error because numbers do not have it.', explanation: 'To use member-specific operations you must narrow first.', skills: ['type-narrowing'] }),
  flashcard({ slug: 'card-narrowing-tools', front: 'Name the main ways to narrow a union.', back: '`typeof x === "string"` for primitives, `Array.isArray(x)` for arrays, `x === null` / `x === undefined`, `"key" in x` for object shapes, and comparing a literal field such as `x.status === "up"`.', explanation: 'These are ordinary runtime checks that the compiler understands.', skills: ['type-narrowing'] }),
  flashcard({ slug: 'card-typeof-object', front: 'Why is `typeof x === "object"` a poor way to find the object member of a union?', back: 'It is also true for `null` and for arrays. Check `x !== null` (and `!Array.isArray(x)`) as well.', explanation: 'This JavaScript quirk carries straight into TypeScript narrowing.', skills: ['type-narrowing'] }),
  flashcard({ slug: 'card-truthiness-trap', front: 'For `s: string | null`, what is wrong with narrowing using `if (s)`?', back: 'It also rejects the empty string `""`, which is a legitimate string. Use `if (s !== null)` to remove only `null`.', explanation: 'Truthiness narrowing removes `""`, `0`, and `false` along with `null` and `undefined`.', skills: ['type-narrowing'] }),
  flashcard({ slug: 'card-in-operator', front: 'How do you narrow `{ radius: number } | { width: number; height: number }` to the circle?', back: 'Use `"radius" in shape`. Inside that branch the type is `{ radius: number }`; after it, the rectangle.', explanation: 'The `in` operator narrows by the presence of a property.', skills: ['type-narrowing'] }),
  flashcard({ slug: 'card-literal-union', front: 'Why type a status as `"open" | "closed"` instead of `string`?', back: 'Only those exact spellings compile, so typos such as `"closd"` and unknown states become compile errors.', explanation: 'A literal union turns a stringly-typed field into a checked menu.', skills: ['discriminated-unions'] }),
  flashcard({ slug: 'card-as-const', front: 'What does `as const` do to `{ mode: "dark" }`?', back: 'It keeps the exact literal type `"dark"` instead of widening to `string`, and marks the properties readonly. It does not freeze anything at runtime.', explanation: 'Without `as const`, lookup tables lose their literal value types.' }),
  flashcard({ slug: 'card-record-exhaustive', front: 'What does `Record<Status, string>` guarantee when `Status` is a literal union?', back: 'The object must have a value for **every** member of `Status`. Adding a member to the union makes every incomplete table a compile error.', explanation: 'Tables typed this way cannot silently miss a case, unlike an if-chain.' }),
  flashcard({ slug: 'card-type-vs-interface', front: 'When must you use `type` instead of `interface`?', back: 'For unions, tuples, and aliases of primitives, such as `type Status = "draft" | "published"`. `interface` only describes object and function shapes. For plain objects either works.', explanation: 'Interfaces compose with `extends`; type aliases compose with `&` (intersection).' }),
  flashcard({ slug: 'card-import-type', front: 'What does `import type { Post } from "./types.js"` do differently?', back: 'The import exists only for the type checker and is removed from the compiled JavaScript, so the module is not loaded at runtime. You cannot use the import as a value.', explanation: 'Shared contract types are usually imported this way.', skills: ['modules'] }),
  flashcard({ slug: 'card-cast-not-validation', front: 'Is `JSON.parse(body) as Order` a safe way to accept an order?', back: 'No. `as` is a promise to the compiler, not a check, and it is erased at runtime. Treat incoming data as `unknown` and verify each field with a runtime guard.', explanation: 'A cast lets a string `"3"` flow through code that believes it is a number.', skills: ['type-narrowing', 'crud-validation'] }),
  flashcard({ slug: 'card-status-union-state', front: 'Why model service health as `{ status: "up" | "degraded" | "down", ... }` instead of booleans like `healthy` and `degraded`?', back: 'Booleans allow impossible combinations (`healthy: true, degraded: true`) and cannot carry details. A union with one literal `status` field makes impossible states unwritable and attaches the right data to each state.', explanation: 'A switch on `status` also gets flagged when a new state is added.', skills: ['discriminated-unions'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. In this course the lines are TypeScript, so the order of checks often decides what type a value has on the next line. That is narrowing at work.

One convention: **declare a type before the code that uses it.** TypeScript itself allows types to be used before their declaration, but readable code declares them first, and these problems expect that order.

Some problems include **distractors**: plausible lines that do not belong. They are usually a weaker type (\`any\`, \`Function\`, \`string\` instead of a literal union) or a check that narrows the wrong way.

### Worked example

Goal: \`initials(name: string | null)\` returns \`"?"\` for \`null\` and the uppercased first letter otherwise. Scrambled:

\`\`\`ts
  return name.slice(0, 1).toUpperCase();
function initials(name: string | null): string {
}
  if (name === null) return "?";
\`\`\`

Reasoning: the signature comes first and the closing brace last. The \`null\` check must come before \`name.slice\`, because only after that check has the type narrowed from \`string | null\` to \`string\`.

### Common mistakes

- Using a member-specific method before the check that narrows to it.
- Picking a distractor with a looser type. It may run, but the compiler stops protecting you.
`, [
  parsonsEx({
    slug: 'parsons-annotated-discount', title: 'An annotated function', difficulty: 1,
    prompt: 'Arrange the lines into `applyDiscount`, which takes a price in cents and a percent (both numbers) and returns the rounded discounted price.',
    lines: ['function applyDiscount(priceCents: number, percent: number): number {', '  const factor = 1 - percent / 100;', '  return Math.round(priceCents * factor);', '}'],
    distractors: ['function applyDiscount(priceCents: any, percent: any): number {'],
    hints: ['Annotate the boundary precisely.', '`factor` must exist before it is used.'],
    explanation: 'The `number` annotations make the compiler reject a string price, the classic form-input bug. The `any` distractor would accept anything and push that bug to runtime.',
  }),
  parsonsEx({
    slug: 'parsons-optional-nickname', title: 'Handle an optional property',
    prompt: 'Arrange the lines so `nickname` is optional and `displayName` returns `"anonymous"` when it is missing, otherwise the nickname in uppercase.',
    lines: ['interface Profile {', '  nickname?: string;', '}', 'function displayName(p: Profile): string {', '  if (p.nickname === undefined) return "anonymous";', '  return p.nickname.toUpperCase();', '}'],
    distractors: ['  nickname: string;'],
    hints: ['Declare the interface first.', 'The `undefined` check must come before the string method.'],
    explanation: 'The `?` makes the property optional, so reading it gives `string | undefined`. The check removes `undefined`, and on the next line the compiler knows `p.nickname` is a string.',
  }),
  parsonsEx({
    slug: 'parsons-tuple-min-max', title: 'Return a tuple',
    prompt: 'Arrange the lines into `minMax`, which returns the smallest and largest number as a pair, then destructure and print the result.',
    lines: ['function minMax(nums: number[]): [number, number] {', '  return [Math.min(...nums), Math.max(...nums)];', '}', 'const [lo, hi] = minMax([3, 1, 4]);', 'console.log(lo, hi);'],
    distractors: ['function minMax(nums: number[]): number[] {'],
    hints: ['Which return type promises exactly two numbers in fixed positions?'],
    explanation: 'The tuple type `[number, number]` says "exactly two numbers, in this order", so the destructured `lo` and `hi` are both typed `number`. A `number[]` return would say nothing about length.',
  }),
  parsonsEx({
    slug: 'parsons-callback-type', title: 'A typed callback',
    prompt: 'Arrange the lines into `countMatching`, which counts the numbers for which `predicate` returns true.',
    lines: ['function countMatching(nums: number[], predicate: (n: number) => boolean): number {', '  let count = 0;', '  for (const n of nums) {', '    if (predicate(n)) count++;', '  }', '  return count;', '}'],
    distractors: ['function countMatching(nums: number[], predicate: Function): number {'],
    hints: ['Spell out the callback\'s parameter and return types.'],
    explanation: 'The function type `(n: number) => boolean` lets the compiler check both the callback passed in and how it is called. `Function` checks nothing, much like `any`.',
    skills: ['higher-order-functions'],
  }),
  parsonsEx({
    slug: 'parsons-optional-param', title: 'An optional parameter', difficulty: 1,
    prompt: 'Arrange the lines into `connect(host, port?)`, which returns `"host:port"` and uses port 80 when it is omitted.',
    lines: ['function connect(host: string, port?: number): string {', '  const p = port ?? 80;', '  return host + ":" + p;', '}'],
    distractors: ['function connect(port?: number, host: string): string {'],
    hints: ['Optional parameters have to come after required ones.'],
    explanation: '`port?` has type `number | undefined`, and `?? 80` supplies the default. The distractor puts the optional parameter first, which is a compile error.',
  }),
  parsonsEx({
    slug: 'parsons-never-helper', title: 'A never-returning helper',
    prompt: 'Arrange the lines: define `fail` first, then `firstOrFail`, which returns the first item or calls `fail("empty list")` for an empty array.',
    lines: ['function fail(message: string): never {', '  throw new Error(message);', '}', 'function firstOrFail(items: string[]): string {', '  if (items.length === 0) fail("empty list");', '  return items[0];', '}'],
    distractors: ['function fail(message: string): void {'],
    hints: ['Which return type says "this never comes back"?'],
    explanation: '`never` tells the compiler that `fail` always throws, so the empty-list path can never fall through to `return items[0]`. A `void` helper would mean "returns normally", which is not true here.',
  }),
  parsonsEx({
    slug: 'parsons-format-id', title: 'Narrow a string-or-number id',
    prompt: 'Arrange the lines into `formatId`: numbers become `"#"` plus the number, strings become `"#"` plus the uppercased string.',
    lines: ['function formatId(id: string | number): string {', '  if (typeof id === "number") {', '    return "#" + id;', '  }', '  return "#" + id.toUpperCase();', '}'],
    distractors: ['function formatId(id: string & number): string {'],
    hints: ['After the number branch returns, which type is left?'],
    explanation: 'The `typeof` check handles the number member and returns. After it, only `string` is left, so `toUpperCase()` compiles. `string & number` is an impossible intersection, not "either one".',
    skills: ['type-narrowing'],
  }),
  parsonsEx({
    slug: 'parsons-null-check', title: 'Remove only null',
    prompt: 'Arrange the lines into `initials(name: string | null)`: return `"?"` for `null`; for any string, including `""`, return its first letter in uppercase.',
    lines: ['function initials(name: string | null): string {', '  if (name === null) {', '    return "?";', '  }', '  return name.slice(0, 1).toUpperCase();', '}'],
    distractors: ['  if (!name) {'],
    hints: ['The empty string is a real string here.'],
    explanation: '`name === null` removes exactly the `null` member, so `""` correctly returns `""`. The truthiness distractor would also send the empty string to `"?"`.',
    skills: ['type-narrowing'],
  }),
  parsonsEx({
    slug: 'parsons-in-narrowing', title: 'Narrow with in',
    prompt: 'Arrange the lines so `area` returns the area of a circle (`{ radius }`) or a rectangle (`{ width, height }`).',
    lines: ['type Shape = { radius: number } | { width: number; height: number };', 'function area(s: Shape): number {', '  if ("radius" in s) {', '    return Math.PI * s.radius ** 2;', '  }', '  return s.width * s.height;', '}'],
    distractors: ['  if (typeof s === "object") {'],
    hints: ['Both members are objects, so `typeof` cannot tell them apart.'],
    explanation: '`"radius" in s` narrows to the circle member; after that branch returns, only the rectangle is left. `typeof s === "object"` is true for both shapes, so it narrows nothing.',
    skills: ['type-narrowing'],
  }),
  parsonsEx({
    slug: 'parsons-record-transitions', title: 'A state machine as a table',
    prompt: 'Arrange the lines so `nextStatus` moves draft to review, review to published, and keeps published as published, using a table the compiler checks for completeness.',
    lines: ['type Status = "draft" | "review" | "published";', 'function nextStatus(s: Status): Status {', '  const NEXT: Record<Status, Status> = { draft: "review", review: "published", published: "published" };', '  return NEXT[s];', '}'],
    distractors: ['type Status = string;'],
    hints: ['Declare the type first.', 'A literal union lets `Record<Status, Status>` demand every row.'],
    explanation: '`Record<Status, Status>` requires a value for every status, so a missing row is a compile error. With `type Status = string`, the table could miss keys and typos would compile.',
    skills: ['discriminated-unions'],
  }),
  parsonsEx({
    slug: 'parsons-interface-extends', title: 'Extend an interface',
    prompt: 'Arrange the lines: `User` has an `id`, `Admin` is a `User` with a `level`, and `isSuper` returns true for level 3 or above.',
    lines: ['interface User {', '  id: number;', '}', 'interface Admin extends User {', '  level: number;', '}', 'function isSuper(a: Admin): boolean {', '  return a.level >= 3;', '}'],
    distractors: ['interface Admin = User & {'],
    hints: ['A type must be declared before the code that builds on it.', 'Interfaces compose with a keyword; `=` belongs to type aliases.'],
    explanation: '`interface Admin extends User` copies every `User` property and adds `level`. Interfaces never use `=`; the intersection form would be `type Admin = User & { level: number }`.',
  }),
  parsonsEx({
    slug: 'parsons-health-label', title: 'Label a health union',
    prompt: 'Arrange the lines so `label` returns `"up (Nms)"` for an up instance and `"down since T"` for a down one.',
    lines: ['type Health = { status: "up"; latencyMs: number } | { status: "down"; since: number };', 'function label(h: Health): string {', '  if (h.status === "up") return "up (" + h.latencyMs + "ms)";', '  return "down since " + h.since;', '}'],
    distractors: ['  return "down since " + h.latencyMs;'],
    hints: ['After the `"up"` branch, which member is left, and which fields does it have?'],
    explanation: 'Comparing the literal `status` field narrows the union. Inside the `"up"` branch, `latencyMs` exists; after it, only the down member is left, which has `since` and no `latencyMs`.',
    skills: ['discriminated-unions'],
  }),
  parsonsEx({
    slug: 'parsons-unknown-guard', title: 'Guard unknown input',
    prompt: 'Arrange the lines into `readPort(x: unknown)`: return `x` if it is an integer number, otherwise throw `"port must be an integer"`.',
    lines: ['function readPort(x: unknown): number {', '  if (typeof x !== "number" || !Number.isInteger(x)) {', '    throw new Error("port must be an integer");', '  }', '  return x;', '}'],
    distractors: ['  return x as number;'],
    hints: ['`unknown` must be narrowed before you can return it as a number.'],
    explanation: 'The `typeof` check narrows `unknown` to `number`, and the guard throws for anything else, so `return x` is safe. The cast distractor compiles but checks nothing at runtime.',
    skills: ['type-narrowing', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-typed-pipeline', title: 'A typed array pipeline',
    prompt: 'Arrange the lines into `titlesBy`, which returns the titles of posts written by `authorId`.',
    lines: ['type Post = { id: number; authorId: number; title: string };', 'function titlesBy(posts: Post[], authorId: number): string[] {', '  return posts', '    .filter((p) => p.authorId === authorId)', '    .map((p) => p.title);', '}'],
    distractors: ['    .map((p) => p.authorId);'],
    hints: ['Filter first, then transform.', 'The return type is `string[]`.'],
    explanation: '`filter` keeps a `Post[]`, and `map((p) => p.title)` turns it into `string[]`, matching the return type. Mapping to `authorId` would produce `number[]`, which the compiler rejects.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-count-up', title: 'Count healthy instances',
    prompt: 'Arrange the lines into `countUp`, which counts the reports whose `status` is `"up"`.',
    lines: ['function countUp(fleet: Health[]): number {', '  let up = 0;', '  for (const h of fleet) {', '    if (h.status === "up") up++;', '  }', '  return up;', '}'],
    distractors: ['  const up = 0;'],
    hints: ['The counter is reassigned.'],
    explanation: 'The counter must be `let` because `up++` reassigns it. Comparing `h.status` with a literal is checked against the union, so a typo like `"upp"` would not compile.',
    skills: ['discriminated-unions'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished TypeScript program with a few blanks. Each blank is one decision: a type, a keyword, or an operator. Read what the surrounding code needs at that spot.

Type exactly what belongs in each blank. Extra spaces don't matter, and code blanks are case-sensitive (\`string\`, not \`String\`). A few blanks are vocabulary words in prose; those ignore case.

### Worked example

\`\`\`ts
function minMax(nums: number[]): ___ {
  return [Math.min(...nums), Math.max(...nums)];
}
\`\`\`

The function returns exactly two numbers in fixed positions: the smallest, then the largest. \`number[]\` would compile but promise nothing about length. The precise type is the tuple \`[number, number]\`.

### Common mistakes

- Writing the wrapper types \`String\` and \`Number\` instead of the primitives \`string\` and \`number\`.
- Mixing up \`|\` (union, either) and \`&\` (intersection, both).
- Typing a whole line when the blank is one token.
`, [
  fillEx({
    slug: 'fill-annotate-len', title: 'Annotate a function', difficulty: 1,
    prompt: 'Fill in the parameter and return types.',
    template: 'function len(s: ___): ___ {\n  return s.length;\n}',
    blanks: [['string'], ['number']],
    hints: ['`.length` of a string is a count.'],
    explanation: 'The parameter is a `string` and `.length` gives a `number`. Use the lowercase primitive types, not the `String`/`Number` wrapper objects.',
  }),
  fillEx({
    slug: 'fill-optional-prop', title: 'Optional property', difficulty: 1,
    prompt: 'Fill the blank so a `User` may be created without a nickname.',
    template: 'interface User {\n  id: number;\n  nickname___: string;\n}',
    blanks: [['?']],
    hints: ['One character after the property name makes it optional.'],
    explanation: '`nickname?: string` lets the property be omitted, and reading it gives `string | undefined`.',
  }),
  fillEx({
    slug: 'fill-array-type', title: 'Array of numbers', difficulty: 1,
    prompt: 'Fill the blank with the type "array of numbers" so `scores.push("98")` is a compile error.',
    template: 'const scores: ___ = [90, 85, 72];',
    blanks: [['number[]', 'Array<number>']],
    hints: ['Element type, then brackets.'],
    explanation: '`number[]` (or `Array<number>`) protects every later push and assignment, so a string can never sneak in.',
  }),
  fillEx({
    slug: 'fill-tuple-return', title: 'Tuple return type',
    prompt: 'Fill the return type so callers know they get exactly two numbers: smallest, then largest.',
    template: 'function minMax(nums: number[]): ___ {\n  return [Math.min(...nums), Math.max(...nums)];\n}',
    blanks: [['[number, number]']],
    hints: ['A tuple lists the type of each position inside brackets.'],
    explanation: 'The tuple `[number, number]` fixes both the length and the type of each position, so `const [lo, hi] = minMax(...)` gives two numbers.',
  }),
  fillEx({
    slug: 'fill-callback-arrow', title: 'Function type syntax',
    prompt: 'Fill the blank to complete the callback type "takes a number, returns a boolean".',
    template: 'function countMatching(nums: number[], predicate: (n: number) ___ boolean): number {\n  return nums.filter(predicate).length;\n}',
    blanks: [['=>']],
    hints: ['Function types look like arrow functions.'],
    explanation: 'Function types use arrow syntax: parameters in parentheses, `=>`, then the return type.',
    skills: ['higher-order-functions'],
  }),
  fillEx({
    slug: 'fill-void', title: 'Nothing useful returned',
    prompt: 'Fill the return type for a function called only for its side effect.',
    template: 'function logLine(msg: string): ___ {\n  console.log(msg);\n}',
    blanks: [['void']],
    hints: ['This type means "returns, but do not use the result".'],
    explanation: '`void` marks a function whose return value is not meant to be used, such as a logger or event handler.',
  }),
  fillEx({
    slug: 'fill-never', title: 'Never returns',
    prompt: 'Fill the return type for a function that always throws.',
    template: 'function fail(msg: string): ___ {\n  throw new Error(msg);\n}',
    blanks: [['never']],
    hints: ['Control never comes back from this function.'],
    explanation: '`never` means the function never returns normally. The compiler then treats code after a `fail(...)` call as unreachable.',
  }),
  fillEx({
    slug: 'fill-union', title: 'Either type',
    prompt: 'Fill the operator so `id` may be a string or a number.',
    template: 'function formatId(id: string ___ number): string {\n  return "#" + id;\n}',
    blanks: [['|']],
    hints: ['Unions use a single character, not the runtime `||`.'],
    explanation: '`string | number` is a union: the value is one or the other. Concatenation works for both members, so no narrowing is needed here.',
  }),
  fillEx({
    slug: 'fill-typeof-narrow', title: 'Narrow with typeof',
    prompt: 'Fill the blank so the string member is handled first.',
    template: 'function show(v: string | number): string {\n  if (___ v === "string") return v.toUpperCase();\n  return v.toFixed(2);\n}',
    blanks: [['typeof']],
    hints: ['A JavaScript operator that returns the name of a primitive type.'],
    explanation: '`typeof v === "string"` narrows `v` to `string` inside the branch. After the branch returns, only `number` is left, so `toFixed` compiles.',
    skills: ['type-narrowing'],
  }),
  fillEx({
    slug: 'fill-in-narrow', title: 'Narrow with in',
    prompt: 'Fill the operator that narrows by the presence of a property.',
    template: 'type Shape = { radius: number } | { side: number };\nfunction area(s: Shape): number {\n  if ("radius" ___ s) return Math.PI * s.radius ** 2;\n  return s.side ** 2;\n}',
    blanks: [['in']],
    hints: ['A two-letter operator that checks whether an object has a key.'],
    explanation: '`"radius" in s` narrows to the circle member. After that branch, the compiler knows `s` is the square.',
    skills: ['type-narrowing'],
  }),
  fillEx({
    slug: 'fill-null-check', title: 'Remove only null',
    prompt: 'Fill the operator so `""` is treated as a real string and only `null` returns `"(none)"`.',
    template: 'function shout(s: string | null): string {\n  if (s ___ null) return "(none)";\n  return s.toUpperCase();\n}',
    blanks: [['===', '==']],
    hints: ['Compare to `null` directly instead of relying on truthiness.'],
    explanation: '`s === null` removes exactly the `null` member, so the empty string reaches `toUpperCase()` and returns `""`. `if (!s)` would also catch `""`.',
    skills: ['type-narrowing'],
  }),
  fillEx({
    slug: 'fill-type-keyword', title: 'Name a literal union', difficulty: 1,
    prompt: 'Fill the keyword that can name a union.',
    template: '___ Status = "pending" | "active" | "done";',
    blanks: [['type']],
    hints: ['`interface` cannot describe a union.'],
    explanation: 'Only a `type` alias can name a union. Each value of `Status` must be one of the three exact strings.',
    skills: ['discriminated-unions'],
  }),
  fillEx({
    slug: 'fill-as-const', title: 'Keep the literal',
    prompt: 'Fill the blanks so `config.mode` is typed as the literal `"dark"` instead of `string`.',
    template: 'const config = { mode: "dark" } ___ ___;',
    blanks: [['as'], ['const']],
    hints: ['Two words after the object literal.'],
    explanation: '`as const` stops TypeScript from widening `"dark"` to `string` and makes the property readonly in the type system.',
  }),
  fillEx({
    slug: 'fill-record', title: 'A complete lookup table',
    prompt: 'Fill the utility type so the compiler demands an icon for every severity.',
    template: 'type Severity = "info" | "warn" | "error";\nconst ICONS: ___<Severity, string> = { info: "i", warn: "!", error: "X" };',
    blanks: [['Record']],
    hints: ['A built-in utility type that maps every key in a union to a value type.'],
    explanation: '`Record<Severity, string>` requires one string value per severity. Removing a row or adding a severity without a row is a compile error.',
  }),
  fillEx({
    slug: 'fill-import-type', title: 'Type-only import',
    prompt: 'Fill the blank so this import is removed from the compiled JavaScript.',
    template: 'import ___ { Post } from "./types.js";',
    blanks: [['type']],
    hints: ['One keyword between `import` and the braces.'],
    explanation: '`import type` exists only for the checker, so the compiled code does not load `./types.js` at all.',
    skills: ['modules'],
  }),
  fillEx({
    slug: 'fill-intersection', title: 'Combine two shapes',
    prompt: 'Fill the operator so a `PostWithAuthor` has every `Post` field **and** an `author`.',
    template: 'type PostWithAuthor = Post ___ { author: User };',
    blanks: [['&']],
    hints: ['`|` means either. You need both.'],
    explanation: 'The intersection `&` combines both shapes into one type with all their properties. A union `|` would mean one or the other.',
  }),
  fillEx({
    slug: 'fill-vocab-erasure', title: 'Erasure and any', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'When TypeScript compiles to JavaScript, every annotation is removed. This is called type ___. A value typed ___ is not checked at all. Annotations check code; they never ___ values at runtime.',
    blanks: [['erasure'], ['any'], ['convert', 'change', 'validate', 'check']],
    hints: ['The first lesson warned that types vanish before the code runs.'],
    explanation: 'Types are erased at compile time, `any` opts a value out of checking, and annotations neither convert nor validate data while the program runs.',
  }),
  fillEx({
    slug: 'fill-vocab-structural', title: 'How TypeScript decides', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'TypeScript is ___ typed: an object with the right properties satisfies an interface without declaring it. Inferring a callback parameter type from the place the callback is passed is called ___ typing. Letting TypeScript work out a local variable\'s type from its initializer is called type ___.',
    blanks: [['structurally', 'structural'], ['contextual'], ['inference']],
    hints: ['Shape matters, not names.'],
    explanation: 'Structural typing compares shapes, contextual typing flows types into inline callbacks, and inference fills in local types so you only annotate boundaries.',
  }),
  fillEx({
    slug: 'fill-vocab-narrowing', title: 'Narrowing vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Writing a runtime check so the compiler shrinks a union inside a branch is called ___. A union whose members share a literal field such as status is called a ___ union. A table typed Record<Status, string> is ___: it must cover every member of Status.',
    blanks: [['narrowing'], ['discriminated', 'tagged'], ['exhaustive', 'complete']],
    hints: ['These terms come from the Narrowing and Literal Types lessons.'],
    explanation: 'Narrowing turns runtime checks into type information. A shared literal field discriminates the members of a union, and Record over a union forces exhaustive coverage.',
    skills: ['type-narrowing', 'discriminated-unions'],
  }),
  fillEx({
    slug: 'fill-vocab-contracts', title: 'Typed contracts at scale', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Writing JSON.parse(body) as Order is a ___, not validation. Data that arrives over the network should be typed ___ and checked field by field. To evolve a shared contract without breaking callers, add new fields as ___ first.',
    blanks: [['cast', 'assertion'], ['unknown'], ['optional']],
    hints: ['These ideas come from the systems view lesson.'],
    explanation: 'A cast only changes what the compiler believes. Typing input as `unknown` forces a runtime guard, and optional fields let services deploy at different times without breaking each other.',
    skills: ['type-narrowing'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom. In this course a symptom is one of two kinds:

- a **compile error**, quoted from the TypeScript compiler, or
- a **runtime surprise** the compiler failed to catch, usually because a type was too loose (\`any\`, \`string\`, a cast) or because types are erased.

Read the code, trace the example, and click the line that causes the problem. A few snippets have **two** faulty lines; the prompt says so.

### Worked example

\`\`\`ts
function total(prices: any): number {
  let sum = 0;
  for (const p of prices) sum += p;
  return sum;
}
\`\`\`

Symptom: \`total("12")\` returns \`"012"\` and the compiler never complained. Trace it: iterating a string yields \`"1"\` and \`"2"\`, and \`0 + "1"\` is \`"01"\`. The arithmetic on line 3 is where the wrong value appears, but the **cause** is line 1: \`any\` switched off checking. With \`prices: number[]\`, the bad call would not compile.

### Common mistakes

- Blaming the line where the compiler reports an error when the real mistake is a type declared elsewhere.
- Forgetting erasure: a cast or annotation never changes the runtime value.
- Clicking a correct line because it "looks unusual". Find the line that must change.
`, [
  spotEx({
    slug: 'spot-any-hole', title: 'The compiler stayed quiet', difficulty: 1,
    prompt: '`total("12")` returns `"012"` instead of being rejected at compile time. Click the line that let the bug through.',
    code: code`
      function total(prices: any): number {
        let sum = 0;
        for (const p of prices) sum += p;
        return sum;
      }`,
    bugLines: [1],
    hints: ['Which annotation turns off checking?'],
    explanation: 'The wrong value appears on line 3, but the cause is line 1: `any` disables checking, so a string is accepted. Declaring `prices: number[]` makes `total("12")` a compile error.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-cast-not-convert', title: 'Annotation is not conversion',
    prompt: '`parseQty("4")` returns `"41"` instead of `5`. Click the buggy line.',
    code: code`
      function parseQty(raw: string): number {
        const qty: number = raw as unknown as number;
        return qty + 1;
      }`,
    bugLines: [2],
    hints: ['What does a cast do to the value at runtime?'],
    explanation: 'Casts are erased, so `qty` is still the string `"4"` and `"4" + 1` is `"41"`. Line 2 should convert the value: `const qty = Number(raw);`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-optional-unchecked', title: 'Possibly undefined',
    prompt: 'The compiler reports `\'u.nickname\' is possibly \'undefined\'.` Click the line that must change.',
    code: code`
      interface User {
        id: number;
        nickname?: string;
      }
      function label(u: User): string {
        return u.nickname.toUpperCase();
      }`,
    bugLines: [6],
    hints: ['The `?` on line 3 is intentional. The code that reads it must handle the missing case.'],
    explanation: 'The optional property is correct; the bug is line 6 calling a string method without handling `undefined`. For example: `return (u.nickname ?? "anonymous").toUpperCase();`.',
    skills: ['debugging', 'type-narrowing'],
  }),
  spotEx({
    slug: 'spot-tuple-order', title: 'Swapped pair',
    prompt: '`const [lo, hi] = minMax([3, 1, 4]);` gives `lo = 4` and `hi = 1`. Click the buggy line.',
    code: code`
      function minMax(nums: number[]): [number, number] {
        return [Math.max(...nums), Math.min(...nums)];
      }
      const [lo, hi] = minMax([3, 1, 4]);`,
    bugLines: [2],
    hints: ['Both positions are `number`, so the compiler cannot catch a swap.'],
    explanation: 'Line 2 returns the max first. The tuple type `[number, number]` cannot tell the two numbers apart, so the order is a convention the code must follow: min first, then max.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-optional-param-order', title: 'Parameter order', difficulty: 1,
    prompt: 'The compiler reports `A required parameter cannot follow an optional parameter.` Click the buggy line.',
    code: code`
      function connect(port?: number, host: string): string {
        return host + ":" + (port ?? 80);
      }`,
    bugLines: [1],
    hints: ['Optional parameters have to come last.'],
    explanation: 'Line 1 puts the optional `port` before the required `host`. Reorder to `connect(host: string, port?: number)` so callers can omit the port.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-never-returns', title: 'A never function that returns',
    prompt: 'The compiler reports `A function returning \'never\' cannot have a reachable end point.` Click the buggy line.',
    code: code`
      function fail(message: string): never {
        console.log(message);
      }
      function firstOrFail(items: string[]): string {
        if (items.length === 0) fail("empty list");
        return items[0];
      }`,
    bugLines: [2],
    hints: ['A `never` function must not finish normally.'],
    explanation: 'Line 2 logs and then falls off the end, so `fail` would return. It should `throw new Error(message);`, which is what makes the `never` return type true.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-function-type', title: 'Callback checks nothing',
    prompt: '`applyAll([1, 2], (s: string) => s.toUpperCase())` compiles, then throws `s.toUpperCase is not a function` at runtime. Click the line that let it compile.',
    code: code`
      function applyAll(nums: number[], fn: Function): number[] {
        return nums.map((n) => fn(n));
      }`,
    bugLines: [1],
    hints: ['Which type accepts any function with any parameters?'],
    explanation: '`Function` is the `any` of function types. With `fn: (n: number) => number` on line 1, passing a string callback would be a compile error.',
    skills: ['debugging', 'higher-order-functions'],
  }),
  spotEx({
    slug: 'spot-union-method', title: 'Method not on every member', difficulty: 1,
    prompt: 'The compiler reports `Property \'toUpperCase\' does not exist on type \'string | number\'.` Click the buggy line.',
    code: code`
      function formatId(id: string | number): string {
        return "#" + id.toUpperCase();
      }`,
    bugLines: [2],
    hints: ['Before narrowing, only operations valid for every member are allowed.'],
    explanation: 'Line 2 calls a string method on a value that might be a number. Narrow first: `typeof id === "string" ? id.toUpperCase() : String(id)`.',
    skills: ['debugging', 'type-narrowing'],
  }),
  spotEx({
    slug: 'spot-typeof-object-null', title: 'null is an object too',
    prompt: '`describe(null)` throws `TypeError: Cannot read properties of null (reading \'count\')` instead of returning `"none"`. Click the buggy line.',
    code: code`
      function describe(v: { count: number } | string | null): string {
        if (typeof v === "object") return v.count + " counted";
        if (v === null) return "none";
        return v;
      }`,
    bugLines: [2],
    hints: ['What is `typeof null`?'],
    explanation: '`typeof null` is `"object"`, so line 2 catches `null` before line 3 can. Line 2 should check `v !== null && typeof v === "object"`. (With strict null checks on, the compiler would flag this line too.)',
    skills: ['debugging', 'type-narrowing'],
  }),
  spotEx({
    slug: 'spot-truthiness-empty', title: 'Empty string lost',
    prompt: '`shout("")` returns `"(none)"`, but the empty string is a real value and should return `""`. Click the buggy line.',
    code: code`
      function shout(s: string | null): string {
        if (!s) return "(none)";
        return s.toUpperCase();
      }`,
    bugLines: [2],
    hints: ['Which values make `!s` true?'],
    explanation: 'Truthiness narrowing removes `""` along with `null`. Line 2 should be `if (s === null)` so only the null member is handled there.',
    skills: ['debugging', 'type-narrowing'],
  }),
  spotEx({
    slug: 'spot-in-wrong-key', title: 'Wrong property check',
    prompt: 'The compiler reports `Property \'radius\' does not exist on type \'{ width: number; height: number; }\'.` Click the buggy line.',
    code: code`
      type Shape = { radius: number } | { width: number; height: number };
      function area(s: Shape): number {
        if ("width" in s) return Math.PI * s.radius ** 2;
        return s.width * s.height;
      }`,
    bugLines: [3],
    hints: ['Inside the branch, which member did the check actually select?'],
    explanation: 'Line 3 checks for `"width"`, which selects the rectangle, then uses the circle formula. It should check `"radius" in s`.',
    skills: ['debugging', 'type-narrowing'],
  }),
  spotEx({
    slug: 'spot-status-string-typo', title: 'A typo the compiler missed (two bugs)',
    prompt: 'This snippet has **two** buggy lines. `isDone("closed")` returns `false`, and the compiler never flagged the typo even though a `Status` type exists.',
    code: code`
      type Status = "open" | "closed";
      function isDone(status: string): boolean {
        return status === "closd";
      }`,
    bugLines: [2, 3],
    hints: ['Why can the compiler not tell that `"closd"` is wrong?', 'One line has a loose type, the other a misspelling.'],
    explanation: 'Line 3 has the typo, and line 2 is why it compiled: with `status: string`, any string comparison is allowed. Typing the parameter as `Status` makes `=== "closd"` a compile error.',
    skills: ['debugging', 'discriminated-unions'],
  }),
  spotEx({
    slug: 'spot-record-string-key', title: 'Missing table row',
    prompt: '`icon("error")` returns `undefined`, and the compiler never noticed that the table has no row for it. Click the buggy line.',
    code: code`
      type Severity = "info" | "warn" | "error";
      const ICONS: Record<string, string> = { info: "i", warn: "!" };
      function icon(s: Severity): string {
        return ICONS[s];
      }`,
    bugLines: [2],
    hints: ['Which key type would force every severity to have a row?'],
    explanation: 'Line 2 types the table with `string` keys, so any subset is accepted and the `error` row is missing. `Record<Severity, string>` makes the missing row a compile error, and then adding `error: "X"` fixes it.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-transition-row', title: 'Wrong transition', difficulty: 1,
    prompt: '`NEXT["review"]` gives `"draft"`, but a reviewed post should move to `"published"`. Click the buggy line.',
    code: code`
      const NEXT: Record<Status, Status> = {
        draft: "review",
        review: "draft",
        published: "published",
      };`,
    bugLines: [3],
    hints: ['The compiler checks that every row exists and holds a valid status, not that it is the right one.'],
    explanation: 'Line 3 maps review back to draft. `Record` guarantees completeness and valid values, but the business rule (review leads to published) is still yours to get right.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-interface-union-two', title: 'Interface for a union (two bugs)',
    prompt: 'This snippet has **two** buggy lines. Line 1 is a compile error, and even after fixing it, `post.status = "archivd"` would still compile.',
    code: code`
      interface Status = "draft" | "published";
      interface Post {
        id: number;
        status: string;
      }`,
    bugLines: [1, 4],
    hints: ['Which keyword can name a union?', 'Is the `Status` type actually used?'],
    explanation: 'Line 1 must be `type Status = ...`, because interfaces cannot describe unions. Line 4 types `status` as `string`, so the union is never used; it should be `status: Status`.',
    skills: ['debugging', 'discriminated-unions'],
  }),
  spotEx({
    slug: 'spot-union-not-intersection', title: 'Either instead of both',
    prompt: 'The compiler reports `Property \'title\' does not exist on type \'PostWithAuthor\'.` A `PostWithAuthor` should have all `Post` fields and an `author`. Click the buggy line.',
    code: code`
      type Post = { id: number; title: string };
      type User = { name: string };
      type PostWithAuthor = Post | { author: User };
      function byline(p: PostWithAuthor): string {
        return p.title + " by " + p.author.name;
      }`,
    bugLines: [3],
    hints: ['`|` means one or the other.'],
    explanation: 'Line 3 builds a union, so a value might be only `{ author }` with no title. The intersection `Post & { author: User }` has both sets of fields.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-import-type-value', title: 'Type-only import used as a value',
    prompt: 'The compiler reports `\'makePost\' cannot be used as a value because it was imported using \'import type\'.` Click the buggy line.',
    code: code`
      import type { Post } from "./types.js";
      import type { makePost } from "./factory.js";
      const p: Post = makePost("Hello");`,
    bugLines: [2],
    hints: ['Which import is called at runtime?'],
    explanation: '`makePost` is a function called on line 3, so it must exist at runtime. Line 2 should be a normal `import { makePost }`. `Post` is only a type, so `import type` is right on line 1.',
    skills: ['debugging', 'modules'],
  }),
  spotEx({
    slug: 'spot-boundary-cast', title: 'The cast that lied',
    prompt: '`totalQty(\'{"quantity":"3"}\')` returns `"31"` instead of `4` or a clear error. Click the buggy line.',
    code: code`
      interface Order {
        quantity: number;
      }
      function totalQty(body: string): number {
        const order = JSON.parse(body) as Order;
        return order.quantity + 1;
      }`,
    bugLines: [5],
    hints: ['What does `as Order` check at runtime?'],
    explanation: 'Line 5 trusts the wire data with a cast, which is erased. The string `"3"` flows on and `"3" + 1` is `"31"`. Parse to `unknown` and check that `quantity` is a number before using it.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-health-field', title: 'Field from the wrong member',
    prompt: '`label({ status: "down", since: 1700 })` returns `"down since undefined"`, and the compiler reports an error on the same line. Click the buggy line.',
    code: code`
      type Health = { status: "up"; latencyMs: number } | { status: "down"; since: number };
      function label(h: Health): string {
        switch (h.status) {
          case "up": return "up (" + h.latencyMs + "ms)";
          case "down": return "down since " + h.latencyMs;
        }
      }`,
    bugLines: [5],
    hints: ['Which fields exist on the `"down"` member?'],
    explanation: 'Inside `case "down"`, `h` has `since`, not `latencyMs`. Line 5 should use `h.since`. The narrowing is exactly what lets the compiler catch this.',
    skills: ['debugging', 'discriminated-unions'],
  }),
  spotEx({
    slug: 'spot-fleet-worst-two', title: 'Fleet status (two bugs)',
    prompt: 'This snippet has **two** buggy lines. `Health` statuses are `"up"`, `"degraded"`, and `"down"`. `worst([])` returns `"up"` (with no reports, the status should be `"unknown"`), and `worst([up, degraded])` returns `"up"` (any degraded instance should make the fleet `"degraded"`).',
    code: code`
      function worst(reports: Health[]): "up" | "degraded" | "down" | "unknown" {
        if (reports.length === 0) return "up";
        if (reports.some((r) => r.status === "down")) return "down";
        if (reports.every((r) => r.status === "degraded")) return "degraded";
        return "up";
      }`,
    bugLines: [2, 4],
    hints: ['No data is not the same as healthy.', 'Should one degraded instance be enough, or must all of them be degraded?'],
    explanation: 'Line 2 treats "no reports" as healthy; it should return `"unknown"`. Line 4 uses `every`, so a single degraded instance is ignored; `some` makes the worst status win.',
    skills: ['debugging', 'discriminated-unions'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a type and what it describes, a narrowing check and what it proves, a compiler error and its cause. TypeScript has many look-alike pairs (\`|\` and \`&\`, \`void\` and \`never\`, \`number[]\` and \`[number]\`), and seeing them side by side is the best way to keep them apart.

### Worked example

Match each type with what it describes:

- \`number[]\` → any number of numbers
- \`[number]\` → exactly one number
- \`[string, number]\` → a string, then a number

Start with the one you are surest of. If you know brackets *around* the types make a tuple, both \`[number]\` and \`[string, number]\` are tuples, and their lengths decide which description fits.

### Common mistakes

- Guessing early. Place the pairs you are sure of first; each one narrows the remaining choices.
- Matching on one familiar keyword instead of the whole description.
`, [
  matchEx({
    slug: 'match-primitive-types', title: 'Values to types', difficulty: 1,
    prompt: 'Match each value with the type TypeScript gives it when used as a function argument.',
    pairs: [['`42`', 'number'], ['`"hi"`', 'string'], ['`true`', 'boolean'], ['`10n`', 'bigint'], ['`undefined`', 'undefined']],
    explanation: 'TypeScript\'s primitive types match JavaScript\'s values. `10n` is a BigInt literal, so its type is `bigint`.',
  }),
  matchEx({
    slug: 'match-property-modifiers', title: 'Interface members',
    prompt: 'Match each interface member with what it means.',
    pairs: [['`id: number`', 'Required and reassignable'], ['`email?: string`', 'May be absent; reads as string or undefined'], ['`readonly createdAt: string`', 'Cannot be reassigned (compile time only)'], ['`tags: string[]`', 'Holds any number of strings']],
    explanation: 'A plain member is required. `?` makes it optional, `readonly` forbids assignment in the type system only, and `string[]` describes an array.',
  }),
  matchEx({
    slug: 'match-array-tuple-types', title: 'Arrays and tuples',
    prompt: 'Match each type with what it describes.',
    pairs: [['`number[]`', 'Any number of numbers'], ['`[number]`', 'Exactly one number'], ['`[string, number]`', 'A string, then a number'], ['`(string | number)[]`', 'Any mix of strings and numbers'], ['`Array<string>`', 'Any number of strings']],
    hints: ['Brackets after a type make an array; brackets around types make a tuple.'],
    explanation: 'Arrays put brackets after the element type and allow any length. Tuples list each position inside brackets and fix the length.',
  }),
  matchEx({
    slug: 'match-function-types', title: 'Function types', difficulty: 2,
    prompt: 'Match each function type with its meaning.',
    pairs: [['`(n: number) => boolean`', 'A predicate on a number'], ['`() => void`', 'Called only for its side effects'], ['`(msg: string) => never`', 'Always throws'], ['`(a: number, b?: number) => number`', 'The second argument may be left out']],
    explanation: 'Function types mirror arrow syntax. `void` means the result is not used, `never` means the function never returns, and `?` marks an optional parameter.',
    skills: ['higher-order-functions'],
  }),
  matchEx({
    slug: 'match-narrowing-checks', title: 'What each check proves', difficulty: 2,
    prompt: 'Match each runtime check with what it narrows to inside the true branch.',
    pairs: [['`typeof x === "string"`', 'The string member'], ['`Array.isArray(x)`', 'The array member'], ['`x === null`', 'Only null'], ['`"radius" in x`', 'The object with a radius property'], ['`typeof x === "object"`', 'Objects, arrays, and null together']],
    hints: ['One of these checks is a trap.'],
    explanation: 'Each check is ordinary JavaScript that the compiler follows. The trap is `typeof x === "object"`, which also lets `null` and arrays through.',
    skills: ['type-narrowing'],
  }),
  matchEx({
    slug: 'match-type-operators', title: 'Type syntax',
    prompt: 'Match each type expression with its meaning.',
    pairs: [['`string | number`', 'One or the other'], ['`A & B`', 'All properties of both'], ['`"a" | "b"`', 'Exactly one of two strings'], ['`[string, number]`', 'A fixed pair']],
    explanation: '`|` builds a union, `&` builds an intersection, a union of string literals is a menu of exact values, and bracketed types form a tuple.',
  }),
  matchEx({
    slug: 'match-type-or-interface', title: 'type or interface?', difficulty: 2,
    prompt: 'Match each goal with the tool for it.',
    pairs: [['Naming a union of literals', 'A type alias'], ['Building on another interface', 'interface ... extends'], ['Combining two type aliases', 'Intersection with &'], ['Importing a shape only for checking', 'import type'], ['Describing a plain object shape', 'Either type or interface']],
    explanation: 'Unions need `type`. Interfaces compose with `extends`, aliases with `&`. `import type` keeps type-only imports out of the compiled code. For plain objects, pick one style and be consistent.',
  }),
  matchEx({
    slug: 'match-special-types', title: 'Special types',
    prompt: 'Match each type with its description.',
    pairs: [['`any`', 'Turns checking off'], ['`unknown`', 'Must be narrowed before use'], ['`void`', 'Returns, but nothing useful'], ['`never`', 'Never returns at all']],
    hints: ['`any` and `unknown` both accept every value. Only one lets you use it unchecked.'],
    explanation: '`any` and `unknown` both accept anything, but `unknown` forces a check before you use the value. `void` and `never` describe returns: nothing useful versus no return at all.',
    skills: ['type-narrowing'],
  }),
  matchEx({
    slug: 'match-literal-tools', title: 'Literal type tools', difficulty: 2,
    prompt: 'Match each tool with what it does.',
    pairs: [['`as const`', 'Keeps exact literal types and marks them readonly'], ['`Record<Status, string>`', 'Requires a value for every status'], ['`keyof typeof ROLES`', 'Derives a union of an object\'s keys'], ['`Partial<Record<Event, Status>>`', 'Lets some keys be left out']],
    explanation: 'These tools turn data into types: `as const` keeps literals, `Record` demands completeness, `keyof typeof` derives the union from a const object, and `Partial` relaxes completeness when only some keys apply.',
  }),
  matchEx({
    slug: 'match-compiler-errors', title: 'Read the compiler error', difficulty: 2,
    prompt: 'Match each compiler error with its most likely cause.',
    pairs: [['Property \'toUpperCase\' does not exist on type \'number\'', 'Using a union before narrowing'], ['Argument of type \'string\' is not assignable to parameter of type \'number\'', 'Passing the wrong argument type'], ['\'u.email\' is possibly \'undefined\'', 'Reading an optional property unchecked'], ['A required parameter cannot follow an optional parameter', 'Parameters in the wrong order'], ['Cannot assign to \'id\' because it is a read-only property', 'Writing to a readonly member']],
    explanation: 'Compiler errors name the rule that was broken. Learning to map the message to its cause is faster than guessing at fixes.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-health-states', title: 'Health states', difficulty: 2,
    prompt: 'Match each health value with what it tells an operator.',
    pairs: [['`{ status: "up", latencyMs: 40 }`', 'Serving normally with a measured latency'], ['`{ status: "degraded", reason: "disk 90%" }`', 'Working but impaired, with a reason'], ['`{ status: "down", since: 1700 }`', 'Not serving, starting at a known time'], ['No reports received', 'Unknown, so do not assume healthy']],
    explanation: 'Each union member carries the data that matters for that state. Missing data is its own case: you cannot conclude a service is up when nothing has reported.',
    skills: ['discriminated-unions'],
  }),
  matchEx({
    slug: 'match-contract-terms', title: 'Typed contracts',
    prompt: 'Match each term with its meaning in a multi-service system.',
    pairs: [['Contract', 'The agreed shape of a request and its reply'], ['Erasure', 'Types removed during compilation'], ['Cast with as', 'A claim to the compiler with no runtime check'], ['Runtime guard', 'Code that checks unknown input field by field'], ['Optional new field', 'A safe way to grow a shared contract']],
    explanation: 'Shared types describe the contract, but erasure means they vanish at runtime. A cast checks nothing, so boundaries need guards, and new fields start optional so old callers keep working.',
    skills: ['type-narrowing'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through a solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, as long as you stay active.

At each checkpoint, **predict the next step before you reveal it**. In TypeScript, the most useful prediction is often "what type does this value have on the next line?" Narrowing makes that type change as the code runs through its checks.

### Worked example

Suppose a step shows:

\`\`\`ts
function size(v: string | string[]): number {
  if (typeof v === "string") return 1;
  // what is the type of v here?
}
\`\`\`

and the checkpoint asks what \`v\` is after the \`if\`. Think it through: the branch returns for strings, so only \`string[]\` can reach the comment. The next step would add \`return v.length;\`, which compiles because \`v\` is now an array.

Use this loop on every example in the lesson:

1. Read the step.
2. Answer the checkpoint: what happens next, or what type does the value have now?
3. Lock it in, then compare with the next step.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Moving on after a wrong prediction without finding out *why* it was wrong.
`, [
  stepsEx({
    slug: 'worked-annotate-discount', title: 'What annotations catch, and what they do not', difficulty: 1,
    prompt: 'Goal: annotate `applyDiscount(priceCents, percent)` and see which mistakes the compiler catches.',
    steps: [
      { text: 'Start with plain JavaScript: `function applyDiscount(priceCents, percent) { return Math.round(priceCents * (1 - percent / 100)); }`. Form inputs are strings, so someone calls `applyDiscount("2000", 25)`.',
        question: 'In plain JavaScript, what happens?', options: ['It throws a TypeError', 'It returns 1500, because `*` coerces the string', 'It returns "2000"'], answer: 1 },
      { text: 'JavaScript coerces `"2000"` with `*`, so this call happens to work. The same string with `+` elsewhere would concatenate instead. Now annotate:\n\n```ts\nfunction applyDiscount(priceCents: number, percent: number): number {\n  return Math.round(priceCents * (1 - percent / 100));\n}\n```',
        question: 'Which call does the compiler now reject?', options: ['`applyDiscount(2000, 150.5)`', '`applyDiscount("2000", 25)`', '`applyDiscount(-5, 10)`'], answer: 1 },
      { text: 'The string argument is a compile error. But `150` percent and `-5` cents are valid *numbers*, so they compile.',
        question: 'How do you reject a percent above 100?', options: ['A stricter annotation such as `percent: 0..100`', 'A runtime check such as `if (percent > 100) throw new Error(...)`'], answer: 1 },
      { text: 'Types check **kinds** of values, not ranges. Rules about values still need runtime checks:\n\n```ts\nif (percent < 0 || percent > 100) throw new Error("percent must be 0 to 100");\n```\n\nAnnotations and runtime guards do different jobs.' },
    ],
    explanation: 'Annotations catch wrong kinds of values before the code runs, such as a string where a number belongs. Rules about which numbers are valid still need runtime checks.',
  }),
  stepsEx({
    slug: 'worked-optional-email', title: 'Using an optional property safely',
    prompt: 'Goal: `contactLine(u: User)` returns `"Ada <ada@x.io>"`, or `"Ada (no email)"` when the optional email is missing.',
    steps: [
      { text: 'The interface:\n\n```ts\ninterface User {\n  id: number;\n  name: string;\n  email?: string;\n}\n```',
        question: 'What type does `u.email` have when you read it?', options: ['`string`', '`string | undefined`', '`any`'], answer: 1 },
      { text: 'Optional means `string | undefined`. Writing `u.email.toLowerCase()` would be a compile error until `undefined` is handled.',
        question: 'Which check is safest for "email is missing"?', options: ['`if (u.email === undefined)`', '`if (u.email == "")`'], answer: 0 },
      { text: 'Compare against `undefined` directly. After that branch returns, `u.email` is narrowed to `string`.',
        question: 'Is `{ id: 1, name: "Ada" }` (no email) a valid `User`?', options: ['Yes, the email may be omitted', 'No, every property is required'], answer: 0 },
      { text: 'Final version:\n\n```ts\nfunction contactLine(u: User): string {\n  if (u.email === undefined) return u.name + " (no email)";\n  return u.name + " <" + u.email + ">";\n}\n```\n\nThe `?` made the missing case visible, and the check handled it.' },
    ],
    explanation: 'An optional property reads as `T | undefined`, so the compiler forces you to handle the missing case. A direct `=== undefined` check narrows it back to `T` for the rest of the function.',
    skills: ['type-narrowing'],
  }),
  stepsEx({
    slug: 'worked-min-max-tuple', title: 'Returning two values with a tuple',
    prompt: 'Goal: `minMax(nums)` returns the smallest and largest value as a pair, and returns `null` for an empty array.',
    steps: [
      { text: 'A function can only return one value, so return an array of two: `[Math.min(...nums), Math.max(...nums)]`.',
        question: 'Which return type says "exactly two numbers, min then max"?', options: ['`number[]`', '`[number, number]`', '`(number | number)[]`'], answer: 1 },
      { text: 'The tuple `[number, number]` fixes the length and each position\'s type. Now the edge case.',
        question: 'What is `Math.min()` with no arguments?', options: ['`0`', '`Infinity`', 'It throws'], answer: 1 },
      { text: '`Math.min()` is `Infinity` and `Math.max()` is `-Infinity`, which are nonsense for an empty list. Return `null` instead, and include it in the return type.',
        question: 'What should the return type become?', options: ['`[number, number] | null`', '`[number | null, number | null]`'], answer: 0 },
      { text: 'Final version:\n\n```ts\nfunction minMax(nums: number[]): [number, number] | null {\n  if (nums.length === 0) return null;\n  return [Math.min(...nums), Math.max(...nums)];\n}\n```\n\nCallers must check for `null` before destructuring, and the compiler enforces it.' },
    ],
    explanation: 'A tuple return gives two named values with fixed types. Adding `| null` to the return type makes the empty case explicit, so callers cannot forget it.',
  }),
  stepsEx({
    slug: 'worked-callback-types', title: 'Typing a callback parameter',
    prompt: 'Goal: write `countMatching(nums, predicate)` so the callback is fully checked.',
    steps: [
      { text: 'First attempt: `function countMatching(nums: number[], predicate: Function): number`.',
        question: 'Would `countMatching([1, 2], (s: string) => s.length > 0)` compile?', options: ['No, `Function` checks the parameter types', 'Yes, `Function` accepts any function'], answer: 1 },
      { text: '`Function` accepts anything callable, so the wrong callback compiles and fails at runtime. Spell out the signature instead: `predicate: (n: number) => boolean`.',
        question: 'At the call site `countMatching([1, 2, 3], (n) => n > 1)`, what type does `n` get?', options: ['`any`', '`number`, inferred from the callback type', '`unknown`'], answer: 1 },
      { text: 'Contextual typing infers `n: number` from the expected callback type, so the inline arrow needs no annotation.',
        question: 'Now what happens with `(s: string) => s.length > 0`?', options: ['It compiles', 'Compile error: a string callback does not fit `(n: number) => boolean`'], answer: 1 },
      { text: 'Final version:\n\n```ts\nfunction countMatching(nums: number[], predicate: (n: number) => boolean): number {\n  let count = 0;\n  for (const n of nums) {\n    if (predicate(n)) count++;\n  }\n  return count;\n}\n```' },
    ],
    explanation: 'A precise function type checks both sides: the callback passed in must accept a number and return a boolean, and inline callbacks get their parameter types for free.',
    skills: ['higher-order-functions'],
  }),
  stepsEx({
    slug: 'worked-never-helper', title: 'A helper that never returns',
    prompt: 'Goal: `firstOrFail(items: string[]): string` returns the first item and throws `"empty list"` for an empty array, using a reusable `fail` helper.',
    steps: [
      { text: 'Write the helper: `function fail(message: string) { throw new Error(message); }`.',
        question: 'Which return type describes `fail` precisely?', options: ['`void`', '`never`', '`undefined`'], answer: 1 },
      { text: '`fail` always throws, so control never comes back: its return type is `never`. Now use it:\n\n```ts\nfunction firstOrFail(items: string[]): string {\n  if (items.length === 0) fail("empty list");\n  return items[0];\n}\n```',
        question: 'If `fail` were typed `void`, what would the compiler think could happen after `fail(...)`?', options: ['Nothing, the code is unreachable', 'Execution continues to `return items[0]`'], answer: 1 },
      { text: 'With `void`, the compiler assumes `fail` returns and the code continues. With `never`, it knows the empty path ends there.',
        question: 'What happens at runtime when `firstOrFail([])` runs?', options: ['It returns undefined', 'It throws Error("empty list")'], answer: 1 },
      { text: 'Final version:\n\n```ts\nfunction fail(message: string): never {\n  throw new Error(message);\n}\n```\n\n`never` documents the behavior and lets the compiler reason about control flow.' },
    ],
    explanation: '`never` says a function cannot return normally. That lets the compiler treat code after a call to it as unreachable, which matters when it checks return paths.',
    skills: ['error-handling'],
  }),
  stepsEx({
    slug: 'worked-format-id', title: 'Narrowing a string-or-number id',
    prompt: 'Goal: `formatId(id: string | number)` returns `"#0042"` for the number 42 and `"#ABC"` for the string `"abc"`.',
    steps: [
      { text: 'Try `return "#" + id.toUpperCase();`.',
        question: 'Does this compile?', options: ['Yes', 'No, numbers do not have `toUpperCase`'], answer: 1 },
      { text: 'Before narrowing, only operations valid for every member are allowed. Narrow with `typeof`:\n\n```ts\nif (typeof id === "number") {\n  return "#" + String(id).padStart(4, "0");\n}\n```',
        question: 'After this `if` block (which returns), what is the type of `id`?', options: ['`string | number`', '`string`', '`number`'], answer: 1 },
      { text: 'The number member has been handled and returned, so only `string` remains.',
        question: 'What does `String(42).padStart(4, "0")` produce?', options: ['"42"', '"0042"', '"4200"'], answer: 1 },
      { text: 'Final version:\n\n```ts\nfunction formatId(id: string | number): string {\n  if (typeof id === "number") {\n    return "#" + String(id).padStart(4, "0");\n  }\n  return "#" + id.toUpperCase();\n}\n```' },
    ],
    explanation: 'The `typeof` check splits the union. Each branch can use its member\'s own methods, and the compiler tracks the remaining type after the returning branch.',
    skills: ['type-narrowing'],
  }),
  stepsEx({
    slug: 'worked-messy-column', title: 'Totaling a messy column',
    prompt: 'Goal: `totalColumn(cells: (number | string | null)[])` adds numbers, adds numeric strings like `"12"`, and skips `null` and non-numeric strings.',
    steps: [
      { text: 'Loop with `let total = 0; for (const c of cells) { ... }`. Handle the easiest member first.',
        question: 'Inside `if (c === null) continue;`, what type is `c` on the next line?', options: ['`number | string`', '`number | string | null`', '`null`'], answer: 0 },
      { text: 'The `null` check removes `null`. Next: `if (typeof c === "number") { total += c; continue; }`.',
        question: 'After that, what type is `c`?', options: ['`string`', '`number`', '`never`'], answer: 0 },
      { text: 'Only strings are left. Convert: `const n = Number(c);`.',
        question: 'What is `Number("abc")`, and how do you skip it?', options: ['`0`, no skip needed', '`NaN`, skip with `if (!Number.isNaN(n))`'], answer: 1 },
      { text: 'Final version:\n\n```ts\nfunction totalColumn(cells: (number | string | null)[]): number {\n  let total = 0;\n  for (const c of cells) {\n    if (c === null) continue;\n    if (typeof c === "number") { total += c; continue; }\n    const n = Number(c);\n    if (!Number.isNaN(n)) total += n;\n  }\n  return total;\n}\n```\n\nEach check removes one member, so by the end the compiler knows exactly what is left.' },
    ],
    explanation: 'Narrowing works by elimination: each check handles one member and the rest flows on with a smaller type. Runtime conversion still needs its own `NaN` check.',
    skills: ['type-narrowing'],
  }),
  stepsEx({
    slug: 'worked-order-states', title: 'A state machine with literal types',
    prompt: 'Goal: model ticket statuses `"open"`, `"in-progress"`, and `"closed"`, and write `advance(s)` so open moves to in-progress, in-progress moves to closed, and closed stays closed.',
    steps: [
      { text: 'Start with the menu: `type Ticket = "open" | "in-progress" | "closed";`.',
        question: 'What does `advance("closd")` do with this type?', options: ['Returns undefined at runtime', 'Compile error: not one of the three statuses'], answer: 1 },
      { text: 'The literal union rejects typos. Now the transitions, as data instead of an if-chain:\n\n```ts\nconst NEXT: Record<Ticket, Ticket> = {\n  open: "in-progress",\n  "in-progress": "closed",\n  closed: "closed",\n};\n```',
        question: 'If you delete the `closed` row, what happens?', options: ['Nothing until runtime', 'Compile error: the Record requires every Ticket key'], answer: 1 },
      { text: '`Record<Ticket, Ticket>` demands a row for every status and only allows valid statuses as values.',
        question: 'Later someone adds `"blocked"` to `Ticket`. What happens to `NEXT`?', options: ['It still compiles', 'It fails to compile until a `blocked` row is added'], answer: 1 },
      { text: 'Final version:\n\n```ts\nfunction advance(s: Ticket): Ticket {\n  return NEXT[s];\n}\n```\n\nThe whole policy lives in one table that the compiler keeps complete.' },
    ],
    explanation: 'A literal union makes the set of states explicit, and `Record<Union, Union>` turns the transitions into a table that must cover every state. Growing the union flags every table that needs updating.',
    skills: ['discriminated-unions', 'reducers'],
  }),
  stepsEx({
    slug: 'worked-blog-model', title: 'Modeling a small blog',
    prompt: 'Goal: model `User` and `Post` for a blog, with a status that is `"draft"` or `"published"`, and a `PostWithAuthor` for a page that shows the author name.',
    steps: [
      { text: 'Start with the status.',
        question: 'Which declaration can name `"draft" | "published"`?', options: ['`type PostStatus = "draft" | "published";`', '`interface PostStatus { "draft" | "published" }`'], answer: 0 },
      { text: 'Unions need `type`. The object shapes can use either keyword; this model uses `interface`:\n\n```ts\ninterface User { id: number; username: string; }\ninterface Post { id: number; authorId: number; title: string; status: PostStatus; }\n```',
        question: 'How do you describe "a Post plus an `author: User` field"?', options: ['`type PostWithAuthor = Post & { author: User };`', '`type PostWithAuthor = Post | { author: User };`'], answer: 0 },
      { text: 'The intersection `&` combines both shapes. A union would allow a value that has only the author.',
        question: 'Another file needs only the `Post` type for annotations. How should it import it?', options: ['`import type { Post } from "./types.js";`', 'Copy the interface into that file'], answer: 0 },
      { text: 'Export the types from one module and import them with `import type` everywhere. Copies drift apart; one shared definition breaks the build in every file when it changes.' },
    ],
    explanation: '`type` names unions, interfaces describe object shapes, `&` composes them, and `import type` shares them without runtime cost. One shared source of truth keeps every file in sync.',
    skills: ['modules'],
  }),
  stepsEx({
    slug: 'worked-health-union', title: 'Health checks as a discriminated union',
    prompt: 'Goal: replace `{ healthy: boolean; degraded: boolean }` with a type that can only describe real states, and label each one.',
    steps: [
      { text: 'The boolean version allows `{ healthy: true, degraded: true }`.',
        question: 'What is wrong with that value?', options: ['Nothing', 'It is an impossible state: healthy and degraded at once'], answer: 1 },
      { text: 'Use one literal `status` field, with data that fits each state:\n\n```ts\ntype Health =\n  | { status: "up"; latencyMs: number }\n  | { status: "degraded"; reason: string }\n  | { status: "down"; since: number };\n```',
        question: 'In `switch (h.status)`, inside `case "degraded":`, which field can you read?', options: ['`h.latencyMs`', '`h.reason`', '`h.since`'], answer: 1 },
      { text: 'Checking the literal field narrows to one member, so only its fields are available:\n\n```ts\nfunction label(h: Health): string {\n  switch (h.status) {\n    case "up": return "up (" + h.latencyMs + "ms)";\n    case "degraded": return "degraded: " + h.reason;\n    case "down": return "down since " + h.since;\n  }\n}\n```',
        question: 'Someone adds `{ status: "draining" }` to `Health`. What happens to `label`?', options: ['Nothing changes', 'The compiler flags it: not every path returns a string'], answer: 1 },
      { text: 'With the return type `string`, the missing case means the function can end without returning, and the compiler reports it. Every switch over `Health` is found for you.' },
    ],
    explanation: 'A discriminated union makes impossible states unwritable and gives each state its own data. Switching on the literal field narrows to one member, and adding a member flags every switch that needs updating.',
    skills: ['discriminated-unions'],
  }),
  stepsEx({
    slug: 'worked-guard-unknown', title: 'Guarding the service boundary',
    prompt: 'Goal: `isOrderRequest(x: unknown)` returns true only if `x` is an object with a string `orderId` and a positive integer `quantity`.',
    steps: [
      { text: 'Input from the network is typed `unknown`, not `Order`, because a cast would check nothing.',
        question: 'Which check comes first?', options: ['`typeof x.orderId === "string"`', '`typeof x === "object" && x !== null`'], answer: 1 },
      { text: 'You cannot read properties of `unknown` until you know it is a non-null object. Remember `typeof null === "object"`, so the `!== null` part matters.',
        question: 'Is `typeof o.quantity === "number"` enough for "positive integer"?', options: ['Yes', 'No, also check `Number.isInteger(o.quantity) && o.quantity > 0`'], answer: 1 },
      { text: 'Types only say "number"; the business rule needs more checks. To read fields, view the object with every field as `unknown`: `const o = x as { orderId?: unknown; quantity?: unknown };`. That cast is safe because every field still has to be checked.',
        question: 'What should `isOrderRequest({ orderId: "a1", quantity: "3" })` return?', options: ['true', 'false'], answer: 1 },
      { text: 'Final version:\n\n```ts\nfunction isOrderRequest(x: unknown): boolean {\n  if (typeof x !== "object" || x === null) return false;\n  const o = x as { orderId?: unknown; quantity?: unknown };\n  return typeof o.orderId === "string"\n    && typeof o.quantity === "number"\n    && Number.isInteger(o.quantity)\n    && o.quantity > 0;\n}\n```\n\nThe string `"3"` is rejected here instead of turning into `"31"` somewhere downstream.' },
    ],
    explanation: 'Boundary data starts as `unknown`. The guard proves it is an object, then checks each field\'s type and value rules. Typed contracts and runtime guards work together.',
    skills: ['type-narrowing', 'crud-validation'],
  }),
  stepsEx({
    slug: 'worked-evolve-contract', title: 'Evolving a shared contract',
    prompt: 'Goal: add a `currency` field to `interface ChargeRequest { orderId: string; amountCents: number }`, shared by the orders and billing services, without breaking either during deployment.',
    steps: [
      { text: 'The services deploy separately, so for a while one side runs the old code and the other runs the new code.',
        question: 'If you add `currency: string` as a required field and billing deploys first, what happens to requests from the old orders service?', options: ['Billing receives requests with no currency at all', 'The orders service adds it automatically'], answer: 0 },
      { text: 'Old senders do not know about the field, so billing receives requests without it. Types are erased, so nothing on the wire enforces the new interface. Make it optional first: `currency?: string`.',
        question: 'How should billing handle a missing currency during the transition?', options: ['Crash', 'Use a documented default: `const currency = req.currency ?? "USD";`'], answer: 1 },
      { text: 'A default keeps old requests working. Once every sender includes the field, it can become required.',
        question: 'Which change is breaking and should be avoided on a live contract?', options: ['Adding an optional field', 'Renaming `amountCents` to `amount`'], answer: 1 },
      { text: 'Renaming or removing a field breaks every caller that has not deployed yet. Add new fields as optional, migrate callers, then tighten the type. The shared `import type` module makes both services compile against the same contract at each step.' },
    ],
    explanation: 'Shared types catch mismatches at build time, but deployments are not atomic. Additive, optional changes with runtime defaults let old and new versions talk to each other safely.',
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
