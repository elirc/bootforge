import { writtenEx } from '../_lib.mjs';
import { COMPILE } from './compile.mjs';

// ---------- Core extras per lesson (wave 15 core template) ----------
// Each core lesson opens with a "will it compile?" quiz (checked by the real compiler, see compile.mjs) and ends
// with a short explain-back: the learner explains the lesson's key idea in 2–3 sentences and checks it against
// the rubric, whose last bullet is the idea's "why". Both are core.

const explain = ({ slug, title, prompt, rubric, solution, hint, explanation }) => {
  if (solution.length < 180 || solution.length > 380) throw new Error(`explain-back ${slug}: model answer is ${solution.length} chars (want about 200-350)`);
  return writtenEx({ slug, title, prompt, rubric, solution, difficulty: 2, tier: 'core', hints: [hint], explanation });
};

export const EXPLAIN = {
  'generic-functions': explain({
    slug: 'explain-type-parameter',
    title: 'Explain it: a type parameter or any',
    prompt: 'In 2–3 sentences, explain what `firstOrNull<T>(items: T[]): T | null` gives a caller that `firstOrNull(items: any[]): any` does not, and when a type parameter is worth adding.',
    rubric: [
      { id: 'links-types', label: 'Says the type parameter links input and output: `firstOrNull([1, 2])` returns `number | null`, so the caller keeps the specific type.' },
      { id: 'any-loses', label: 'Says the `any` version returns an unchecked value, so a wrong use such as `.toUpperCase()` on a number compiles and fails at runtime.' },
      { id: 'two-positions', label: 'Says a type parameter earns its place when it appears in two positions (argument and return, or two arguments); that is why reusable helpers keep their callers type-safe.' },
    ],
    solution:
      'The `T` links the array to the result, so `firstOrNull([1, 2])` returns `number | null` and the caller keeps checking. The `any` version returns an unchecked value, so a number can be upper-cased and only fails at runtime. A type parameter is worth it when it appears twice, like argument and return.',
    hint: 'What type does `firstOrNull([1, 2])` have in each version?',
    explanation:
      'Generics are how reusable helpers, repositories and components keep their callers type-safe. A `<T>` used only once is a disguised `unknown`; used twice it states a relationship the compiler can check at every call.',
  }),
  'generic-constraints': explain({
    slug: 'explain-keyof-constraint',
    title: 'Explain it: K extends keyof T',
    prompt: 'In 2–3 sentences, explain what `getProp<T, K extends keyof T>(obj: T, key: K): T[K]` checks that `getProp(obj: object, key: string)` cannot, and what the caller gets back.',
    rubric: [
      { id: 'real-keys', label: 'Says `K extends keyof T` limits the key to the real property names of the object, so a misspelled key is a compile error.' },
      { id: 'indexed-type', label: 'Says the return type `T[K]` is the type stored at that key, so `getProp(user, "id")` is a `number` with no cast.' },
      { id: 'why-typos', label: 'Says why it matters: typed sort keys, column names and field pickers catch typos at compile time instead of returning undefined at runtime.' },
    ],
    solution:
      '`K extends keyof T` only accepts real property names of the object, so `getProp(user, "nmae")` does not compile. The return type `T[K]` is the type stored at that key, so `getProp(user, "id")` is a number with no cast. Sort keys and column names get the same protection instead of a silent undefined.',
    hint: 'What happens with `getProp(user, "nmae")` in each version?',
    explanation:
      'Constraints tell the compiler what `T` can do and tie two parameters together. The string-key version compiles the function but lets every caller pass garbage.',
  }),
  'generic-data-structures': explain({
    slug: 'explain-typed-container',
    title: 'Explain it: a typed container',
    prompt: 'In 2–3 sentences, explain what `createQueue<number>()` guarantees that a queue built on a plain `any[]` property does not, and why the array lives in a closure.',
    rubric: [
      { id: 'element-type', label: 'Says the type parameter fixes the element type for that instance: `enqueue("x")` on a number queue is a compile error and `dequeue()` returns `number | null`.' },
      { id: 'closure-private', label: 'Says the array is a closure variable, so callers can only change it through the methods and cannot break FIFO order or the size.' },
      { id: 'why-infrastructure', label: 'Says why it matters: caches, registries and job queues are shared infrastructure, and a typed, private API keeps every caller honest.' },
    ],
    solution:
      '`createQueue<number>()` fixes the element type for that queue, so `enqueue("x")` fails to compile and `dequeue()` returns `number | null`. The array is a closure variable, so callers can only change it through the methods and cannot break FIFO order. Shared caches and job queues stay trustworthy that way.',
    hint: 'Who can reach the backing array, and what type does `dequeue()` return?',
    explanation:
      'A factory with a type parameter is the lightweight way to build typed infrastructure without classes. The closure gives real privacy at runtime, and the type parameter gives each instance its own checked element type.',
  }),
  'built-in-utility-types': explain({
    slug: 'explain-derive-types',
    title: 'Explain it: derive, do not copy',
    prompt: 'In 2–3 sentences, explain why `type NewTask = Omit<Task, "id">` and `type TaskPatch = Partial<NewTask>` beat writing the two shapes out by hand, and what `Partial` does not do.',
    rubric: [
      { id: 'one-source', label: 'Says the derived types follow `Task`: adding or renaming a field there updates the create and patch shapes, while hand-written copies drift.' },
      { id: 'meaning', label: 'Says `Omit` removes the server-owned `id` from the create body and `Partial` makes every remaining field optional for a patch.' },
      { id: 'compile-only', label: 'Says utility types are compile-time only: `Partial` adds no runtime check and `Readonly` is shallow, so input still needs validating.' },
    ],
    solution:
      'Derived types follow `Task`: add a `dueDate` there and the create and patch shapes change with it, while copies drift apart. `Omit` drops the server-owned `id` and `Partial` makes the rest optional for a patch. They exist only at compile time, so a patch body still needs a runtime check.',
    hint: 'What happens to each version when `Task` gains a field?',
    explanation:
      'Create, update and response DTOs are the same entity seen from different sides. Deriving them from one source type keeps them in step, which is the point of the whole utility-type toolbox.',
  }),
  'discriminated-unions': explain({
    slug: 'explain-discriminant',
    title: 'Explain it: the discriminant field',
    prompt: 'In 2–3 sentences, explain how `switch (shape.kind)` lets you read `shape.radius` only in the circle branch, and what an exhaustive `never` check buys you when a new member is added.',
    rubric: [
      { id: 'narrows', label: 'Says each member has a different literal `kind`, so checking it narrows the union to one member and only that member’s fields are readable.' },
      { id: 'never-check', label: 'Says assigning the value to `never` in the default branch makes every switch that misses a new member fail to compile.' },
      { id: 'why-states', label: 'Says why it matters: loading, error and success states (and API results) cannot be mishandled because the payload is only reachable after the check.' },
    ],
    solution:
      'Each member carries a different literal `kind`, so `case "circle"` narrows the union to the circle and only its `radius` is readable there. A `never` check in the default branch makes every switch that misses a new member fail to compile. Results and fetch states cannot be read without the check.',
    hint: 'What is the type of `shape` inside `case "circle"`, and in `default` once every case is handled?',
    explanation:
      'A discriminated union turns "which shape is this?" into a check the compiler understands. The `never` trick is how a growing union finds every piece of code that has to change.',
  }),
  'type-safe-state': explain({
    slug: 'explain-legal-transitions',
    title: 'Explain it: only legal transitions',
    prompt: 'In 2–3 sentences, explain how a typed transition table (`Record<Status, readonly Status[]>`) plus a `canTransition` check keeps an order from jumping from `pending` to `delivered`, and why a status union beats three booleans.',
    rubric: [
      { id: 'table', label: 'Says the table lists the legal next states for every status and `canTransition` rejects any move not in it; terminal states have an empty list.' },
      { id: 'record-complete', label: 'Says `Record<Status, …>` forces an entry for every status, so adding a status fails to compile until its transitions are written down.' },
      { id: 'why-lifecycles', label: 'Says why it matters: orders, invoices and approvals break when any state can jump to any other, and booleans allow impossible combinations.' },
    ],
    solution:
      'The table lists the legal next states for each status, and `canTransition` rejects any move that is not in it, so pending cannot jump to delivered. `Record<Status, …>` forces a row for every status. One status union has exactly the legal states, while three booleans allow eight combinations.',
    hint: 'What does the table say for `pending`, and what happens when someone adds a `disputed` status?',
    explanation:
      'Order, invoice and approval lifecycles are state machines whether you write them down or not. A typed table makes the rules readable, complete and checkable in one place.',
  }),
  'runtime-validation': explain({
    slug: 'explain-type-guard',
    title: 'Explain it: a type guard',
    prompt: 'In 2–3 sentences, explain why `JSON.parse(text) as User` is not validation, and what `isUser(value: unknown): value is User` does instead.',
    rubric: [
      { id: 'cast-checks-nothing', label: 'Says `as User` only changes what the compiler believes; nothing runs, so a wrong shape travels on until it crashes somewhere else.' },
      { id: 'guard-runs', label: 'Says the guard runs real checks (object, not null, each field’s `typeof`) and the `value is User` return type narrows the value only when they pass.' },
      { id: 'why-erased', label: 'Says why: TypeScript types do not exist at runtime, so data from JSON, storage or another program is `unknown` until code checks it.' },
    ],
    solution:
      '`as User` only changes what the compiler believes: no code runs, so a string id travels on until something breaks far away. `isUser` checks the object, the null case and each field, and its `value is User` return narrows the value only when those checks pass. Types are erased, so outside data is unknown until checked.',
    hint: 'What code runs at runtime for `as User`, and what runs for `isUser(value)`?',
    explanation:
      'A type guard is the bridge between untyped input and typed code: the proof is ordinary JavaScript, and the predicate return type tells the compiler to trust it.',
  }),
  'schema-first-types': explain({
    slug: 'explain-schema-first',
    title: 'Explain it: one schema, two uses',
    prompt: 'In 2–3 sentences, explain how a schema whose type is `Infer<typeof userSchema>` prevents the bug where `interface User` gains a field and `isUser` is not updated.',
    rubric: [
      { id: 'one-source', label: 'Says the schema is the only definition: the parser checks it at runtime and the type is computed from it, so there is nothing to keep in sync.' },
      { id: 'drift-bug', label: 'Says that with a separate interface and guard, a new field changes the type but not the check, so unchecked data is typed as if it had been checked.' },
      { id: 'why-drift', label: 'Says why: two hand-written validators (or a type and a guard) drift apart silently, and the compiler cannot notice because both still compile.' },
    ],
    solution:
      'With `interface User` and a separate `isUser`, adding `email` changes the type but not the check, so unchecked data is typed as checked and nothing fails to compile. A schema is the single definition: it parses at runtime and `Infer` computes the type from it, so the two cannot drift apart.',
    hint: 'After someone adds `email`, which of the two definitions changes, and which one tells the compiler?',
    explanation:
      'This is the idea behind schema libraries such as Zod. Building a tiny one by hand shows that the type is a by-product of the parser, not a second thing to maintain.',
  }),
  'api-types': explain({
    slug: 'explain-row-to-dto',
    title: 'Explain it: rows, domain and DTOs',
    prompt: 'In 2–3 sentences, explain why `toUserDto(row: UserRow): UserDto` builds a new object field by field instead of returning `row` or `{ ...row }`, given that `return row` compiles.',
    rubric: [
      { id: 'structural-leak', label: 'Says `return row` compiles because types are structural: a row with extra fields fits `UserDto`, so `password_hash` would be sent to the client.' },
      { id: 'explicit-map', label: 'Says the mapper picks and renames each field explicitly (snake_case to camelCase, dates to strings), so only the listed fields leave the server.' },
      { id: 'why-boundary', label: 'Says why: separate row and DTO types let the database and the API change independently, and the mapper is the one place they meet.' },
    ],
    solution:
      '`return row` compiles because types are structural: a row with extra fields still fits `UserDto`, so `password_hash` would reach the client. The mapper lists each field and renames it, so only those leave the server. The row and DTO types can then change independently, and the mapper is where they meet.',
    hint: 'Does `return row` compile, and what does the client receive?',
    explanation:
      'The compiler checks that a DTO has what it needs, not that it lacks what it must not have. An explicit mapper is the only reliable way to keep internal fields inside the server.',
  }),
};

/** The lesson with its compile quiz first and its explain-back last (both core). */
export function withCore(lesson) {
  const item = EXPLAIN[lesson.id];
  const quizzes = COMPILE[lesson.id];
  if (!item) throw new Error(`no explain-back for ${lesson.id}`);
  if (!quizzes) throw new Error(`no compile quiz for ${lesson.id}`);
  return { ...lesson, exercises: [...quizzes, ...lesson.exercises, item] };
}
