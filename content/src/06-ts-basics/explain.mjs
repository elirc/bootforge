import { writtenEx } from '../_lib.mjs';

// ---------- Explain-back items (wave 15 core template) ----------
// One short written item per core lesson: the learner explains the idea in 2–3 sentences and checks the answer
// against the rubric. Each is marked core, so the lesson's derived core shrinks to keep it at five items.

const explain = ({ slug, title, prompt, rubric, solution, hint, explanation, skills }) => {
  if (solution.length < 180 || solution.length > 380) throw new Error(`explain-back ${slug}: model answer is ${solution.length} chars (want about 200-350)`);
  return writtenEx({ slug, title, prompt, rubric, solution, difficulty: 2, tier: 'core', ...(skills ? { skills } : {}), hints: [hint], explanation });
};

export const EXPLAIN = {
  'primitives-and-annotations': explain({
    slug: 'explain-what-annotations-check',
    title: 'Explain it: what an annotation protects',
    prompt: 'In 2–3 sentences, explain what `priceCents: number` on a parameter protects you from, and what it cannot protect you from once the program is running.',
    rubric: [
      { id: 'compile-time', label: 'Says the compiler rejects calls that pass a non-number (for example a string from a form) before the code runs.' },
      { id: 'erased', label: 'Says the annotation is erased: the emitted JavaScript has no check, so a wrong value arriving at runtime is not stopped.' },
      { id: 'validate-edges', label: 'Concludes that data from outside (forms, JSON, files) still needs runtime validation at the boundary.' },
    ],
    solution:
      'The compiler checks every call it can see, so `applyDiscount("2000", 25)` fails to compile instead of coercing later. The annotation is erased from the JavaScript, though, so a string that arrives at runtime from a form or JSON body is not stopped. Data from outside still needs a runtime check at the edge.',
    hint: 'What is left of the annotation in the JavaScript that actually runs?',
    explanation:
      'Types are a compile-time contract between pieces of code you wrote. The boundary with the outside world is where that contract has to be enforced by real code, which is what the narrowing and validation lessons later in the course build.',
  }),
  'interfaces-and-object-types': explain({
    slug: 'explain-structural-typing',
    title: 'Explain it: structural typing',
    prompt: 'In 2–3 sentences, explain why an object with extra properties can be passed where a `User` is expected, and why the same extra property written straight into the call is an error.',
    rubric: [
      { id: 'structural', label: 'Says TypeScript is structural: a value fits `User` when it has every required member with the right type; no `implements` is needed.' },
      { id: 'excess-check', label: 'Says a fresh object literal gets an excess property check, because an unknown key there is usually a typo.' },
      { id: 'runtime', label: 'Notes that neither case changes the object at runtime: nothing is added, removed or checked when the code runs.' },
    ],
    solution:
      'A `User` is a shape, not a class: any value with a numeric `id` and a string `name` fits, so a variable holding extra fields is accepted. An object literal written directly into the call gets an extra excess property check, because an unknown key there is almost always a typo. Neither check touches the object at runtime.',
    hint: 'Compare `save(admin)` with `save({ id: 1, name: "Ada", role: "admin" })`.',
    explanation:
      'Structural typing is why plain JSON-shaped objects work with interfaces at all. The excess property check is a deliberate exception for literals, where the extra key cannot be used by anyone else.',
  }),
  'arrays-and-tuples': explain({
    slug: 'explain-tuple-vs-array',
    title: 'Explain it: tuple or array',
    prompt: 'In 2–3 sentences, explain when you would type a value as `[string, number]` instead of `(string | number)[]`, and what the tuple buys you when you read it.',
    rubric: [
      { id: 'position-meaning', label: 'Says a tuple fits data where each position has its own meaning and the length is fixed (a pair, a min/max result, an entry).' },
      { id: 'precise-reads', label: 'Says reading `t[0]` gives a `string` and `t[1]` a `number`, while the union array gives `string | number` for every element and needs narrowing.' },
      { id: 'erased', label: 'Notes that at runtime both are plain arrays, so a tuple from JSON still needs a length check.' },
    ],
    solution:
      'Use a tuple when each position means something and the length is fixed, like a `[key, value]` entry or a `[min, max]` result. Reading `t[0]` then gives a `string` and `t[1]` a `number`, while the union array types every element as `string | number`. At runtime both are plain arrays, so JSON still needs a check.',
    hint: 'What type does `pair[1]` have in each version?',
    explanation:
      'Tuples are how TypeScript describes the small fixed-shape arrays JavaScript code returns all the time (`Object.entries`, `useState`). When the positions start to need names, an object type is usually clearer.',
  }),
  'functions-and-signatures': explain({
    slug: 'explain-callback-types',
    title: 'Explain it: typing a callback',
    prompt: 'In 2–3 sentences, explain why `predicate: (n: number) => boolean` is better than `predicate: Function`, and what the caller gets from it without writing any annotation.',
    rubric: [
      { id: 'function-unchecked', label: 'Says `Function` checks neither the arguments nor the result, so wrong calls and wrong uses of the result compile.' },
      { id: 'signature-checked', label: 'Says the spelled-out type checks what the callback receives and returns, at the call site and inside the function.' },
      { id: 'contextual', label: 'Says the caller’s arrow gets its parameter type from context, so `(n) => n % 2 === 0` needs no annotation.' },
    ],
    solution:
      '`Function` only says "callable": the arguments and the result go unchecked, so it is the `any` of function types. `(n: number) => boolean` checks both sides of the contract. A caller writing `(n) => n % 2 === 0` gets `n: number` from context, so mistakes like `n.length` are caught with no annotation at all.',
    hint: 'What type does `n` have in `countMatching(nums, (n) => ...)`?',
    explanation:
      'Contextual typing is why well-typed higher-order functions make callers write fewer annotations, not more. The signature is written once, at the function, and every arrow passed to it is checked for free.',
  }),
  'union-types': explain({
    slug: 'explain-union-operations',
    title: 'Explain it: what a union allows',
    prompt: 'In 2–3 sentences, explain why `id.toUpperCase()` does not compile when `id: string | number`, and what you do instead.',
    rubric: [
      { id: 'common-members', label: 'Says a union only allows operations that are valid for every member, and numbers have no `toUpperCase`.' },
      { id: 'narrow', label: 'Says you narrow first (for example `typeof id === "string"`) and use string methods inside that branch.' },
      { id: 'or-convert', label: 'Mentions the alternative of converting once (for example `String(id)`) when every member should be handled the same way.' },
    ],
    solution:
      'With `string | number` the compiler only allows what is valid for both members, and a number has no `toUpperCase`. You narrow first, for example `if (typeof id === "string")`, and use string methods inside that branch. If every member should be treated alike, convert once with `String(id)` and work with the string.',
    hint: 'Which operations work on a value that might be either member?',
    explanation:
      'Unions are honest about uncertainty: a value from a form, a URL or JSON often really is "this or that", and the compiler makes you decide what to do with each case instead of hoping.',
  }),
  narrowing: explain({
    slug: 'explain-narrowing',
    title: 'Explain it: how narrowing works',
    prompt: 'In 2–3 sentences, explain how TypeScript knows that `v` is a string inside `if (typeof v === "string") { ... }`, and why `if (s)` is a risky way to narrow `s: string | null`.',
    rubric: [
      { id: 'control-flow', label: 'Says the compiler follows the control flow: a recognised check (`typeof`, `in`, `===`, `Array.isArray`) narrows the type inside the branch and after an early return.' },
      { id: 'runtime-check', label: 'Says the narrowing is backed by a real check that runs, unlike a cast.' },
      { id: 'truthiness-trap', label: 'Says `if (s)` also rejects the empty string `""`, so a valid value takes the null branch.' },
    ],
    solution:
      'The compiler follows control flow: inside a branch guarded by a check it recognises, like `typeof v === "string"`, the type is narrowed, and the check really runs, unlike a cast. `if (s)` narrows away `null` but also rejects `""`, so an empty but valid string takes the wrong branch; `s !== null` says what you mean.',
    hint: 'Which values are falsy besides `null`?',
    explanation:
      'Narrowing is TypeScript reading your ordinary JavaScript checks. Prefer the check that matches the question you are asking: `!== null` for missing, `typeof` for kind, `in` for shape.',
  }),
  'unknown-and-any': explain({
    slug: 'explain-unknown-vs-any',
    title: 'Explain it: unknown or any',
    prompt: 'In 2–3 sentences, explain why parsed JSON should be typed `unknown` rather than `any`, and what you have to do before using an `unknown` value.',
    rubric: [
      { id: 'any-spreads', label: 'Says `any` turns checking off: every property access and call compiles, and the `any` spreads to whatever it is assigned to.' },
      { id: 'unknown-blocks', label: 'Says `unknown` accepts any value but allows almost nothing until the value is narrowed.' },
      { id: 'narrow-first', label: 'Says you narrow with real checks (`typeof`, `Array.isArray`, `in`, a type guard) before reading properties.' },
    ],
    solution:
      '`JSON.parse` returns `any`, which turns checking off: `body.user.name.trim()` compiles and the `any` spreads into everything it touches. Typed as `unknown`, the same value can be held and passed along, but nothing can be read from it until real checks like `typeof`, `Array.isArray` or `in` prove its shape.',
    hint: 'What does the compiler allow you to do with each one before any check?',
    explanation:
      '`unknown` is the honest type for data from outside. It moves the "is this really a user?" question to one place, the check, instead of letting every later line assume the answer.',
  }),
  'literal-types-and-enums': explain({
    slug: 'explain-as-const-vs-enum',
    title: 'Explain it: as const or enum',
    prompt: 'In 2–3 sentences, explain how `const STATUS = { open: "open", closed: "closed" } as const` plus a derived union type compares with `enum Status`, and why many codebases now prefer the first.',
    rubric: [
      { id: 'as-const', label: 'Says `as const` makes the values literal and readonly, and `(typeof STATUS)[keyof typeof STATUS]` derives the union `"open" | "closed"`.' },
      { id: 'plain-js', label: 'Says the object is plain JavaScript that type stripping (Node, bundlers) can run as is, while `enum` generates code and needs a compiler.' },
      { id: 'literals-accepted', label: 'Mentions that the union accepts the plain string literals (for example from JSON), which a string enum does not.' },
    ],
    solution:
      '`as const` keeps each value as its literal and makes the object readonly, so `(typeof STATUS)[keyof typeof STATUS]` derives the union `"open" | "closed"`. The object is plain JavaScript that type stripping can run as is, while `enum` emits extra code. The union also accepts plain strings from JSON; a string enum does not.',
    hint: 'What does each one compile to, and can you pass the string "open" to it?',
    explanation:
      'Node runs `.ts` files by stripping types, and stripping cannot handle `enum` because it is not just a type. The const object gives you the same autocompletion and exhaustiveness with nothing to compile.',
  }),
  'type-aliases-vs-interfaces': explain({
    slug: 'explain-type-or-interface',
    title: 'Explain it: one shared model',
    prompt: 'In 2–3 sentences, explain where a `Post` type used by five modules should live and why, and when you must write it with `type` rather than `interface`.',
    rubric: [
      { id: 'shared-module', label: 'Says the type is declared once in a shared module (for example `types.ts`) and imported with `import type`, not redeclared per file.' },
      { id: 'drift', label: 'Says why: copies drift apart silently, while one definition makes every caller fail to compile when the shape changes.' },
      { id: 'type-required', label: 'Says unions, tuples and other non-object types need `type`; for plain object shapes either keyword works and the team picks one.' },
    ],
    solution:
      'A `Post` used by five modules is declared once in a `types.ts` and imported with `import type`. Copies drift apart without the compiler noticing, while one definition makes every caller fail to compile when it changes. A union like `"draft" | "published"` needs `type`; for plain object shapes either keyword works.',
    hint: 'What happens to five copies of `Post` when one of them gains a field?',
    explanation:
      'The choice matters less than consistency and a single source of truth. Redeclaring a shape per file is how two modules drift apart without the compiler noticing.',
  }),
};

/** The lesson with its explain-back appended. */
export function withExplain(lesson) {
  const item = EXPLAIN[lesson.id];
  if (!item) throw new Error(`no explain-back for ${lesson.id}`);
  return { ...lesson, exercises: [...lesson.exercises, item] };
}
