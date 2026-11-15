import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for React with TypeScript: the whole course (typed props, children and render props,
// typed handlers, generic components, hook logic, discriminated-union reducers, DTO mappers,
// typed forms, and the systems view), practiced through recall, Parsons problems, completion,
// spot-the-bug, matching, and worked examples. Snippets are TypeScript and follow the course's
// simulation convention: a component is a pure function returning an Element,
// { type: string, props: object, children: (Element | string)[] }.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: prop types, children and render props, typed handlers, generic components, hook logic, typed reducers, DTO mappers, forms, and the network boundary. **Answer it in your head (or out loud) before you flip.** Pulling an answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Why type a prop as \`kind: 'primary' | 'danger'\` instead of \`kind: string\`?*

1. Commit to an answer first, for example "so typos are caught".
2. Flip: a literal union means \`<Button kind="primry">\` is a **compile error**, editors autocomplete the two legal values, and a \`Record<Kind, string>\` lookup must cover every member.
3. You had the main idea but not the \`Record\` part. That is **Got it**, not **Easy**. Be strict with yourself: the second half is what stops a missing style from shipping when someone adds a third kind.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Reciting syntax without the reason. In this course the "why" is always the same question: what can the compiler now catch, and what still has to be checked at runtime?
`, [
  flashcard({ slug: 'card-literal-union-prop', front: "Why type a prop as `kind: 'primary' | 'danger'` instead of `kind: string`?", back: 'Only the listed strings compile, so a typo like `"primry"` is caught before runtime, and editors autocomplete the legal values.', explanation: 'A literal union turns a whole class of typo bugs into compile errors at the call site.', skills: ['react-rendering'] }),
  flashcard({ slug: 'card-optional-default', front: 'What is the idiomatic pair for an optional prop with a default?', back: '`disabled?: boolean` in the props interface plus a destructuring default: `function Button({ disabled = false }: ButtonProps)`.', explanation: 'The `?` says callers may omit it; the default says what omission means. Without the default, the value is `boolean | undefined` everywhere it is used.', skills: ['react-rendering'] }),
  flashcard({ slug: 'card-nullish-default', front: 'A `max` prop of `0` is valid. Why is `props.max || 10` wrong?', back: '`||` falls back for every falsy value, so `0` becomes `10`. Use `props.max ?? 10` or a destructuring default, which only replace `undefined`.', explanation: '`??` falls back only for `null` and `undefined`; destructuring defaults only for `undefined`.' }),
  flashcard({ slug: 'card-record-union', front: 'What does `Record<Tone, string>` guarantee when `Tone = "ok" | "warn" | "danger"`?', back: 'The object must have an entry for **every** member of `Tone`. Add a fourth tone and every mapping that forgot it stops compiling.', explanation: 'A `Record<string, string>` would accept a missing key and return `undefined` at runtime.' }),
  flashcard({ slug: 'card-children-type', front: 'How should `children` be typed in this course?', back: '`children: (Element | string)[]`, often via `type Child = Element | string`. Not `any[]`.', explanation: '`any[]` gives up every guarantee about what a component may contain.', skills: ['react-rendering'] }),
  flashcard({ slug: 'card-slots', front: 'When do named slots beat a single `children` array?', back: 'When the content is distinct regions, such as `{ header: Element; body: Element; footer?: Element }`. The component decides where each slot goes.', explanation: 'Slots make the layout contract explicit instead of relying on the order of children.', skills: ['react-rendering'] }),
  flashcard({ slug: 'card-render-prop', front: 'In `interface ListProps<T> { items: T[]; renderItem: (item: T) => Element }`, what does the `<T>` do?', back: 'It ties the two props together: whatever type `items` holds, `renderItem` must accept exactly that type.', explanation: 'With `any`, a `renderItem` written for the wrong row type would be accepted silently.', skills: ['generics'] }),
  flashcard({ slug: 'card-pass-value-up', front: 'Why should `onChange` report `(value: string) => void` instead of forwarding the raw event?', back: 'Parents get what they care about, and only the leaf component depends on the event shape. The leaf unwraps it: `onInput: (e) => onChange(e.target.value)`.', explanation: 'Forwarding raw events makes every parent depend on event plumbing.', skills: ['higher-order-functions'] }),
  flashcard({ slug: 'card-call-vs-pass', front: 'What is wrong with `props: { onClick: handleClick() }`?', back: 'It **calls** the handler while building the element, and stores its return value (usually `undefined`). Pass the function: `onClick: handleClick` or `onClick: () => handleClick(id)`.', explanation: 'The parentheses run the code during render instead of on click.', skills: ['higher-order-functions'] }),
  flashcard({ slug: 'card-handler-factory', front: 'How do you give each row its own click handler that knows the row id?', back: 'Partial application: `const handleSelect = (id: number) => () => onSelect(id);` then `onClick: handleSelect(row.id)`.', explanation: 'Calling the factory during render returns a new function that closes over the id and runs later.', skills: ['closures', 'higher-order-functions'] }),
  flashcard({ slug: 'card-accessors', front: 'Why does `Select<T>` take `getValue` and `getLabel` functions instead of reading `opt.label`?', back: 'So the component never reaches into `T`. It owns the structure, and the caller owns the domain: how a User or a Currency is identified and displayed.', explanation: 'Reading `opt.label` would make the component work for one shape only.', skills: ['generics'] }),
  flashcard({ slug: 'card-columndef', front: 'What is a `ColumnDef<T>` and why is it powerful?', back: '`{ header: string; cell: (row: T) => string }`. A table loops rows × columns calling `col.cell(row)`, so adding a column is data, not new component code.', explanation: 'This is the core pattern behind table libraries like TanStack Table.', skills: ['generics', 'react-rendering'] }),
  flashcard({ slug: 'card-erasure', front: 'What is left of `<T>` when a generic component runs?', back: 'Nothing. Types are erased, so the runtime code is plain JavaScript. Generics pay off at the call sites, where the compiler checks how the component is used.', explanation: 'That is why runtime tests of generic code look exactly like tests of untyped code.', skills: ['generics'] }),
  flashcard({ slug: 'card-keyof-pluck', front: 'In `pluck<T, K extends keyof T>(rows: T[], key: K): T[K][]`, what does the signature buy you?', back: '`key` must be a real property of `T`, and the result is an array of exactly that property type, for example `number[]` for `pluck(users, "age")`.', explanation: '`K extends keyof T` checks the key, and `T[K]` keeps the precise value type.', skills: ['generics'] }),
  flashcard({ slug: 'card-hook-logic', front: 'In `makeCounterLogic`, what does `increment()` return?', back: 'A **new** logic object with the next value. Transitions never mutate the current one, the same replace-not-mutate contract as `setState`.', explanation: 'Extracting hook logic into pure functions makes it testable without rendering anything.', skills: ['closures', 'immutability'] }),
  flashcard({ slug: 'card-page-info', front: 'How do you compute `totalPages`, the clamped `page`, `start`, and `end` for pagination?', back: '`totalPages = Math.max(1, Math.ceil(total / size))`; `page = Math.min(Math.max(1, requested), totalPages)`; `start = (page - 1) * size`; `end = Math.min(start + size, total)`.', explanation: 'One pure function owns every off-by-one decision, and components just call `items.slice(start, end)`.', skills: ['pagination'] }),
  flashcard({ slug: 'card-union-narrowing', front: "Inside `case 'add':` of a switch on `action.type`, what does TypeScript know about `action`?", back: "It is **narrowed** to the `{ type: 'add'; text: string }` member, so `action.text` exists and reading another member's payload is a compile error.", explanation: 'Narrowing gives every case exactly its own payload fields.', skills: ['discriminated-unions'] }),
  flashcard({ slug: 'card-never-exhaustive', front: 'What does `const _exhaustive: never = action;` in a reducer default do?', back: 'It compiles only if every action member was handled above. Add a new action type without a case and this line becomes a compile error.', explanation: '`never` has no values, so any leftover member cannot be assigned to it.', skills: ['discriminated-unions'] }),
  flashcard({ slug: 'card-as-const', front: "Why write `return { type: 'add' as const, text }` in an action creator?", back: "Without it, TypeScript widens `type` to `string`, and the object no longer matches the `{ type: 'add' }` member of the action union.", explanation: '`as const` keeps the literal type, which the discriminated union depends on.', skills: ['discriminated-unions'] }),
  flashcard({ slug: 'card-runtime-unknown', front: 'The action union is fully typed. Why should the reducer still return `state` for unknown types?', back: 'At runtime, actions can arrive that the types never saw: a replayed log, a JS caller, or an old client. Types are erased, so return `state` instead of throwing.', explanation: 'Compile-time exhaustiveness and runtime safety are two separate guarantees.', skills: ['reducers'] }),
  flashcard({ slug: 'card-dto-vm', front: 'What is the difference between a DTO and a view model?', back: 'The DTO is the wire shape the API sends (snake_case, nullable fields, envelopes). The view model is what components need, with nulls resolved. A mapper converts at the boundary.', explanation: 'Each `??` decision is made once in the mapper, not again in every component.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-normalized', front: 'What is the normalized shape for a list of entities, and why keep `allIds`?', back: '`{ byId: Record<string, T>; allIds: string[] }`. `byId` gives fast lookup and updates; `allIds` preserves the order, which object keys do not reliably keep.', explanation: 'Integer-like object keys are sorted numerically, so key order is not insertion order.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-formstate', front: 'Why type form errors as `Partial<Record<keyof T, string>>`?', back: '`keyof T` means errors can only name real fields, so `errors.emial` fails to compile. `Partial` makes every key optional: no entry means no error.', explanation: 'Mapped types tie the errors record to the shape of the form values.', skills: ['forms'] }),
  flashcard({ slug: 'card-touched', front: 'What is `touched` for in a form state?', back: 'Showing errors only after the user has visited a field. You validate on every change, but **visible errors** are errors whose field is touched.', explanation: 'Without it, a fresh form shows every field in red before the user has typed anything.', skills: ['forms'] }),
  flashcard({ slug: 'card-validator', front: 'What is the `Validator` type in this course, and what is a validator factory?', back: '`(value: string) => string | null`, where `null` means valid. A factory like `minLength(8)` takes configuration and returns a validator.', explanation: 'Returning `null` instead of `""` lets the type say exactly what "valid" means.', skills: ['crud-validation', 'closures'] }),
  flashcard({ slug: 'card-as-cast', front: 'What does `(await res.json()) as User[]` check at runtime?', back: 'Nothing. `as` is erased. Parse instead: take `unknown`, check each field with `typeof`, and build a fresh object from only the checked fields.', explanation: 'Types stop at the network boundary, so runtime validation has to take over there.', skills: ['type-narrowing'] }),
  flashcard({ slug: 'card-refreshing', front: 'Why add a `refreshing` variant to the fetch union?', back: 'A refetch while data is already on screen should keep showing that data. Going back to `loading` would blank the screen on every background refresh.', explanation: '`{ status: "refreshing"; data: T }` keeps the old data alongside the in-flight request.', skills: ['discriminated-unions'] }),
  flashcard({ slug: 'card-retry-classes', front: 'Which failed responses are worth retrying?', back: 'Network failures, `408`, `429`, and `5xx`. A `401` needs re-authentication, and other `4xx` such as `422` will fail the same way forever.', explanation: 'Retrying the wrong class multiplies load during an outage without ever succeeding.', skills: ['reliability'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. It isolates **program structure**: what must happen first, what belongs inside a block, and what is returned. You do not have to recall syntax from scratch.

Some problems include **distractors**: plausible lines that do not belong. In this course the distractors are often lines that run fine but **type too loosely**, such as \`any\`, \`string\` instead of a literal union, or a \`Record<string, ...>\` that forgets a member. Leave them out.

### Worked example

Goal: \`pluck(rows, key)\` returns one property from every row, typed precisely. Scrambled:

\`\`\`ts
}
  return rows.map((row) => row[key]);
function pluck<T>(rows: T[], key: string): any[] {
function pluck<T, K extends keyof T>(rows: T[], key: K): T[K][] {
\`\`\`

Reasoning: there are two signatures. Both would run, because types are erased. Only the second one checks that \`key\` exists on \`T\` and returns \`T[K][]\` instead of \`any[]\`. Keep it, then the body, then the closing brace.

### Common mistakes

- Ignoring indentation. It is a strong hint about nesting.
- Picking the loosely typed line because it "also works". At runtime it does; the point of this course is what the compiler can catch.
- Forgetting that a guard must come before the line it protects.
`, [
  parsonsEx({
    slug: 'parsons-button-props', title: 'Button with a kind union', difficulty: 1,
    prompt: "Arrange the lines into a typed `Button`. `kind` may only be `'primary'` or `'danger'`, and `disabled` is optional with a default of `false`.",
    lines: [
      "interface ButtonProps { label: string; kind: 'primary' | 'danger'; disabled?: boolean }",
      'function Button({ label, kind, disabled = false }: ButtonProps): Element {',
      "  const className = 'btn btn-' + kind + (disabled ? ' btn-disabled' : '');",
      "  return { type: 'button', props: { className, disabled }, children: [label] };",
      '}',
    ],
    distractors: ['interface ButtonProps { label: string; kind: string; disabled?: boolean }'],
    hints: ['Which interface rejects a typo like "primry"?'],
    explanation: "The literal union `'primary' | 'danger'` makes any other string a compile error, while `kind: string` accepts typos. The destructuring default gives `disabled` a real boolean, and `className` is built before the element that uses it.",
    skills: ['react-rendering'],
  }),
  parsonsEx({
    slug: 'parsons-tone-record', title: 'Union to class with Record', difficulty: 1,
    prompt: "Arrange the lines into `badgeClass(tone)`. `Tone` is `'ok' | 'warn' | 'danger'`, a missing tone means `'ok'`, and every tone must have a class.",
    lines: [
      'function badgeClass(tone?: Tone): string {',
      "  const toneClass: Record<Tone, string> = { ok: 'green', warn: 'amber', danger: 'red' };",
      "  return 'badge badge-' + toneClass[tone ?? 'ok'];",
      '}',
    ],
    distractors: ["  const toneClass: Record<string, string> = { ok: 'green', warn: 'amber' };"],
    hints: ['One lookup type forces an entry for every member of the union.'],
    explanation: "`Record<Tone, string>` requires all three keys, so a forgotten tone is a compile error. The distractor's `Record<string, string>` happily compiles without `danger`, and `badgeClass('danger')` would return `'badge badge-undefined'`.",
    skills: ['react-rendering'],
  }),
  parsonsEx({
    slug: 'parsons-card-children', title: 'Card with children',
    prompt: 'Arrange the lines into `Card({ title, children })`. It returns a `div.card` containing, in order, an `h3` with the title and a `div.card-body` holding the children array exactly as given.',
    lines: [
      'function Card({ title, children }: { title: string; children: Child[] }): Element {',
      "  return { type: 'div', props: { className: 'card' }, children: [",
      "    { type: 'h3', props: {}, children: [title] },",
      "    { type: 'div', props: { className: 'card-body' }, children },",
      '  ] };',
      '}',
    ],
    distractors: ["    { type: 'div', props: { className: 'card-body' }, children: children.map(String) },"],
    hints: ['A wrapper positions its children. It does not convert or rebuild them.'],
    explanation: 'The body receives the same children array, so nested elements pass through untouched. The distractor turns every element child into the string `"[object Object]"`.',
    skills: ['react-rendering'],
  }),
  parsonsEx({
    slug: 'parsons-list-render-prop', title: 'List with a render prop',
    prompt: 'Arrange the lines into a generic `List<T>` that wraps each item in an `li`, using the caller’s `renderItem` for the content.',
    lines: [
      'function List<T>({ items, renderItem }: { items: T[]; renderItem: (item: T) => Element }): Element {',
      "  const rows = items.map((item) => ({ type: 'li', props: {}, children: [renderItem(item)] }));",
      "  return { type: 'ul', props: {}, children: rows };",
      '}',
    ],
    distractors: ['function List({ items, renderItem }: { items: any[]; renderItem: (item: any) => any }): Element {'],
    hints: ['Which signature links the item type to the renderer’s parameter type?'],
    explanation: '`<T>` connects `items: T[]` with `renderItem: (item: T) => Element`, so a renderer for the wrong row type is a compile error. The `any` version runs the same but checks nothing.',
    skills: ['generics', 'react-rendering'],
  }),
  parsonsEx({
    slug: 'parsons-search-adapter', title: 'The extraction boundary', difficulty: 1,
    prompt: 'Arrange the lines into a controlled `SearchBox`. The input emits a `ChangeEvent`; the parent’s `onChange` wants only the new text.',
    lines: [
      'function SearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }): Element {',
      '  const onInput = (e: ChangeEvent) => onChange(e.target.value);',
      "  return { type: 'input', props: { value, onInput }, children: [] };",
      '}',
    ],
    distractors: ['  const onInput = (e: ChangeEvent) => onChange(e);'],
    hints: ['The parent’s callback takes a string.'],
    explanation: 'The adapter arrow unwraps `e.target.value` at the leaf, so parents never depend on the event shape. Passing `e` itself would not compile against `(value: string) => void`.',
    skills: ['higher-order-functions'],
  }),
  parsonsEx({
    slug: 'parsons-on-enter', title: 'Key filter: only Enter', difficulty: 1,
    prompt: 'Arrange the lines into `onEnter(handler)`, which returns a key handler that calls `handler()` only when the key is `"Enter"`.',
    lines: ['function onEnter(handler: () => void): (e: KeyEvent) => void {', '  return (e) => {', "    if (e.key === 'Enter') handler();", '  };', '}'],
    distractors: ["    if (e.key === 'enter') handler();"],
    hints: ['Key names are case-sensitive.'],
    explanation: 'The factory returns a new handler that filters events before calling the real one. Key values are exact strings, so `"enter"` never matches the `"Enter"` the browser sends.',
    skills: ['higher-order-functions'],
  }),
  parsonsEx({
    slug: 'parsons-compose-handlers', title: 'Compose handlers',
    prompt: 'Arrange the lines into `composeHandlers(...handlers)`. The returned handler calls every handler in order and skips any that are `undefined` (optional props).',
    lines: [
      'function composeHandlers<E>(...handlers: Array<((e: E) => void) | undefined>): (e: E) => void {',
      '  return (e: E) => {',
      '    for (const h of handlers) {',
      '      if (h) h(e);',
      '    }',
      '  };',
      '}',
    ],
    distractors: ['      h(e);'],
    hints: ['Optional handler props may be missing.'],
    explanation: 'The composed handler loops over every function and calls the ones that exist. Calling `h(e)` without the check would throw as soon as an optional handler prop was not passed.',
    skills: ['higher-order-functions'],
  }),
  parsonsEx({
    slug: 'parsons-once-handler', title: 'Fire-once handler',
    prompt: 'Arrange the lines into `once(fn)`. The returned handler runs `fn` the first time only. Mark it as called **before** running `fn`, so a handler that triggers itself again cannot run twice.',
    lines: [
      'function once<A extends unknown[]>(fn: (...args: A) => void): (...args: A) => void {',
      '  let called = false;',
      '  return (...args: A) => {',
      '    if (called) return;',
      '    called = true;',
      '    fn(...args);',
      '  };',
      '}',
    ],
    distractors: ['    let called = false;'],
    hints: ['The flag must survive between calls. Where does it live?'],
    explanation: '`called` lives in the outer function, so every call of the returned handler sees the same flag. Declaring it inside the inner function (the distractor) would reset it on every call.',
    skills: ['closures'],
  }),
  parsonsEx({
    slug: 'parsons-key-by', title: 'Generic keyBy',
    prompt: 'Arrange the lines into `keyBy(items, getKey)`, which builds a lookup object keyed by whatever the caller’s accessor returns.',
    lines: [
      'function keyBy<T>(items: T[], getKey: (item: T) => string): Record<string, T> {',
      '  const out: Record<string, T> = {};',
      '  for (const item of items) {',
      '    out[getKey(item)] = item;',
      '  }',
      '  return out;',
      '}',
    ],
    distractors: ['    out[item.id] = item;'],
    hints: ['A generic helper never reaches into `T` itself.'],
    explanation: 'The accessor decides the key, so `keyBy` works for users keyed by `id`, currencies keyed by `code`, or anything else. The distractor assumes every `T` has an `id`, which the compiler rejects for an unconstrained `T`.',
    skills: ['generics', 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-table-body', title: 'Table body from ColumnDef<T>',
    prompt: 'Arrange the lines into `tableBody(rows, columns)`: one `tr` per row, one `td` per column, with each cell produced by `col.cell(row)`.',
    lines: [
      'function tableBody<T>(rows: T[], columns: ColumnDef<T>[]): Element {',
      '  const trs = rows.map((row) => ({',
      "    type: 'tr', props: {}, children: columns.map((col) => ({ type: 'td', props: {}, children: [col.cell(row)] })),",
      '  }));',
      "  return { type: 'tbody', props: {}, children: trs };",
      '}',
    ],
    distractors: ["    type: 'tr', props: {}, children: Object.values(row).map((v) => ({ type: 'td', props: {}, children: [String(v)] })),"],
    hints: ['The columns, not the row object, decide what each cell shows.'],
    explanation: 'Looping over `columns` lets each `ColumnDef` decide its cell, so the table needs no knowledge of `T`. The distractor dumps every field of the row in object order, ignoring the column definitions entirely.',
    skills: ['generics', 'react-rendering'],
  }),
  parsonsEx({
    slug: 'parsons-page-info', title: 'Derive PageInfo',
    prompt: 'Arrange the lines into `pageInfo(totalItems, pageSize, requested)`. Pages start at 1, there is always at least one page, the requested page is clamped, and `end` never passes `totalItems`.',
    lines: [
      'function pageInfo(totalItems: number, pageSize: number, requested: number): PageInfo {',
      '  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));',
      '  const page = Math.min(Math.max(1, requested), totalPages);',
      '  const start = (page - 1) * pageSize;',
      '  const end = Math.min(start + pageSize, totalItems);',
      '  return { page, totalPages, canPrev: page > 1, canNext: page < totalPages, start, end };',
      '}',
    ],
    distractors: ['  const totalPages = Math.floor(totalItems / pageSize);'],
    hints: ['Each line uses the one before it.', '21 items at 10 per page need 3 pages.'],
    explanation: 'Each value depends on the previous one, which fixes the order. `Math.ceil` counts a partial last page; the `Math.floor` distractor would make 21 items fit in 2 pages and hide the last item.',
    skills: ['pagination'],
  }),
  parsonsEx({
    slug: 'parsons-todo-reducer', title: 'Typed reducer with an exhaustive default',
    prompt: "Arrange the lines into `todoReducer` for `TodoAction = { type: 'toggle'; id: number } | { type: 'remove'; id: number }`. Handle `toggle` first, then `remove`, then an exhaustive `default` that still returns `state` at runtime.",
    lines: [
      'function todoReducer(state: Todo[], action: TodoAction): Todo[] {',
      '  switch (action.type) {',
      "    case 'toggle':",
      '      return state.map((t) => (t.id === action.id ? { ...t, done: !t.done } : t));',
      "    case 'remove':",
      '      return state.filter((t) => t.id !== action.id);',
      '    default: {',
      '      const _exhaustive: never = action;',
      '      return state;',
      '    }',
      '  }',
      '}',
    ],
    distractors: ['      const _exhaustive: string = action;'],
    hints: ['Which type can only accept a value when every member has been handled?'],
    explanation: 'In the default branch every member has been handled, so `action` is `never` and the assignment compiles. A new action without a case makes it a compile error. The `string` distractor would never compile, because an action object is not a string, and it proves nothing.',
    skills: ['discriminated-unions', 'reducers'],
  }),
  parsonsEx({
    slug: 'parsons-normalize', title: 'Normalize a list',
    prompt: 'Arrange the lines into `normalize(items)`, which returns `{ byId, allIds }` and keeps the original order in `allIds`.',
    lines: [
      'function normalize<T extends { id: string }>(items: T[]): { byId: Record<string, T>; allIds: string[] } {',
      '  const byId: Record<string, T> = {};',
      '  for (const item of items) byId[item.id] = item;',
      '  return { byId, allIds: items.map((item) => item.id) };',
      '}',
    ],
    distractors: ['function normalize<T>(items: T[]): { byId: Record<string, T>; allIds: string[] } {'],
    hints: ['The function reads `item.id`. What must the compiler know about `T`?'],
    explanation: 'The constraint `T extends { id: string }` is what allows `item.id` to compile, and it documents the requirement for callers. `allIds` comes from the original array, so order is preserved.',
    skills: ['generics', 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-run-rules', title: 'First failing validator',
    prompt: 'Arrange the lines into `runRules(value, rules)`, which returns the first error message from a list of validators, or `null` when every validator passes.',
    lines: [
      'function runRules(value: string, rules: Validator[]): string | null {',
      '  for (const rule of rules) {',
      '    const error = rule(value);',
      '    if (error !== null) return error;',
      '  }',
      '  return null;',
      '}',
    ],
    distractors: ["  return '';"],
    hints: ['In this course, "valid" is spelled `null`, not an empty string.'],
    explanation: 'Each validator returns a message or `null`, so the loop returns the first message it sees. The final `null` means valid, matching the `string | null` return type; `""` would blur that meaning.',
    skills: ['crud-validation', 'forms'],
  }),
  parsonsEx({
    slug: 'parsons-parse-user', title: 'Parse, don’t cast',
    prompt: 'Arrange the lines into `parseUser(input: unknown)`, which returns `{ ok: true, value }` only after checking the shape, and an error result otherwise.',
    lines: [
      'function parseUser(input: unknown): Result<User> {',
      "  if (typeof input !== 'object' || input === null) return { ok: false, error: 'not an object' };",
      '  const o = input as Record<string, unknown>;',
      "  if (typeof o.id !== 'number') return { ok: false, error: 'id must be a number' };",
      "  if (typeof o.name !== 'string') return { ok: false, error: 'name must be a string' };",
      '  return { ok: true, value: { id: o.id, name: o.name } };',
      '}',
    ],
    distractors: ['  return { ok: true, value: input as User };'],
    reviewOf: 'react-ts/practice-lab/spot-the-bug/spot-cast-response',
    hints: ['Check that it is an object before reading any field.', 'Build the result only from fields you checked.'],
    explanation: 'The object check must come before the cast to a record, and each field is narrowed before use. The final object contains only checked fields. The distractor is a cast, which checks nothing at runtime.',
    skills: ['type-narrowing'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. They sit between reading code and writing it: you focus on the one decision each blank represents. In this course many blanks are **type** decisions: the one token that turns a loose signature into a precise one.

Type exactly what belongs in each blank. Extra spaces do not matter, and quotes can be single or double.

### Worked example

\`\`\`ts
function pluck<T, K extends ___ T>(rows: T[], key: K): T[K][] {
  return rows.map((row) => row[key]);
}
\`\`\`

The blank sits between \`extends\` and \`T\`, and \`K\` is later used to index \`T\`. So \`K\` must be one of \`T\`'s property names: the answer is \`keyof\`. With it, \`pluck(users, 'nmae')\` is a compile error and the return type is exactly the property's type.

### Common mistakes

- Typing a whole line when the blank is one token.
- Forgetting that TypeScript is case-sensitive: \`record\` is not \`Record\`, and \`Never\` is not \`never\`.
- Choosing a loose type (\`any\`, \`string\`) that compiles but throws away what the compiler could have checked.
`, [
  fillEx({
    slug: 'fill-literal-union', title: 'Only two kinds',
    prompt: "Complete the prop type so only `'primary'` and `'danger'` compile.",
    template: 'interface ButtonProps {\n  label: string;\n  kind: ___;\n}',
    blanks: [["'primary' | 'danger'", '"primary" | "danger"', "'danger' | 'primary'", '"danger" | "primary"']],
    hints: ['A union of string literal types.'],
    explanation: "A literal union lists the exact strings allowed. `kind: string` would accept any typo; `'primary' | 'danger'` rejects everything else at compile time.",
    skills: ['react-rendering'],
  }),
  fillEx({
    slug: 'fill-optional-default', title: 'Optional with a default',
    prompt: 'Make `disabled` optional in the type, and give it a default of `false` when destructuring.',
    template: 'interface ToggleProps {\n  label: string;\n  disabled___: boolean;\n}\n\nfunction Toggle({ label, disabled ___ false }: ToggleProps): Element {\n  return { type: \'button\', props: { disabled }, children: [label] };\n}',
    blanks: [['?'], ['=']],
    hints: ['One symbol marks a property optional; another gives a parameter a default.'],
    explanation: 'The `?` lets callers omit the prop, and the destructuring default says what omission means. Together they keep `disabled` a plain `boolean` inside the component.',
    skills: ['react-rendering'],
  }),
  fillEx({
    slug: 'fill-nullish-max', title: 'Keep a zero',
    prompt: 'A `max` of `0` is valid and must be kept. Fall back to 99 only when `max` was not given.',
    template: 'const limit = props.max ___ 99;',
    blanks: [['??']],
    hints: ['`||` would replace 0.'],
    explanation: '`??` falls back only for `null` and `undefined`, so an explicit 0 survives. `||` treats 0 as missing.',
  }),
  fillEx({
    slug: 'fill-record-size', title: 'A complete mapping',
    prompt: "Complete the type so the compiler demands a pixel size for every member of `Size = 'sm' | 'md' | 'lg'`.",
    template: 'const sizePx: ___<Size, number> = { sm: 16, md: 24, lg: 32 };',
    blanks: [['Record']],
    hints: ['A utility type that maps every key in a union to a value type.'],
    explanation: '`Record<Size, number>` requires a key for each member of `Size`. Adding `xl` to the union makes this line fail until the mapping is updated.',
  }),
  fillEx({
    slug: 'fill-child-union', title: 'What a child can be',
    prompt: 'Complete the type: a child is either an element or a text string.',
    template: 'type Child = Element ___ string;',
    blanks: [['|']],
    hints: ['"Either this or that" in a type.'],
    explanation: 'The union `Element | string` covers both kinds of children in the element-tree convention, and it is far safer than `any`.',
    skills: ['react-rendering'],
  }),
  fillEx({
    slug: 'fill-render-prop-t', title: 'Tie the render prop to the items',
    prompt: 'Complete the render prop type so it must accept exactly the item type.',
    template: 'interface ListProps<T> {\n  items: T[];\n  renderItem: (item: ___) => Element;\n}',
    blanks: [['T']],
    hints: ['Use the type parameter.'],
    explanation: 'Using `T` in both props links them, so a renderer written for a different row type is rejected.',
    skills: ['generics'],
  }),
  fillEx({
    slug: 'fill-adapter-target', title: 'Unwrap the event',
    prompt: 'Complete the adapter so the parent receives only the new text.',
    template: 'const onInput = (e: ChangeEvent) => onChange(e.___.value);',
    blanks: [['target']],
    hints: ['In this course, `ChangeEvent` is `{ target: { value: string } }`.'],
    explanation: 'The leaf component reads `e.target.value` and passes a plain string up, so parents never depend on the event shape.',
    skills: ['higher-order-functions'],
  }),
  fillEx({
    slug: 'fill-pass-handler', title: 'Pass, do not call',
    prompt: 'Complete the button so `handleSave` runs on click, not during render.',
    template: "const button = { type: 'button', props: { onClick: ___ }, children: ['Save'] };",
    blanks: [['handleSave', '() => handleSave()']],
    hints: ['Parentheses would run it right now.'],
    explanation: 'The prop must hold a function. `handleSave` (or an arrow that calls it) runs later on click; `handleSave()` would run while building the element.',
    skills: ['higher-order-functions'],
  }),
  fillEx({
    slug: 'fill-partial-application', title: 'One handler per row',
    prompt: 'Complete the factory so `handleSelect(7)` returns a click handler that later calls `onSelect(7)`.',
    template: 'const handleSelect = (id: number) => ___ => onSelect(id);',
    blanks: [['()']],
    hints: ['The returned function takes no arguments.'],
    explanation: 'The outer function captures `id`; the inner zero-argument arrow is the click handler. Each row gets its own handler that closes over its own id.',
    skills: ['closures', 'higher-order-functions'],
  }),
  fillEx({
    slug: 'fill-generic-first', title: 'Declare the type parameter',
    prompt: 'Make `first` generic so `first([1, 2])` returns `number | undefined`.',
    template: 'function first___(items: T[]): T | undefined {\n  return items[0];\n}',
    blanks: [['<T>']],
    hints: ['Type parameters go in angle brackets after the function name.'],
    explanation: 'Declaring `<T>` lets the compiler infer `T` from the argument, so the return type follows the input type instead of collapsing to `any`.',
    skills: ['generics'],
  }),
  fillEx({
    slug: 'fill-keyof-indexed', title: 'Typed property access',
    prompt: 'Complete `pluck` so `key` must be a property of `T`, and the result is an array of that property’s type.',
    template: 'function pluck<T, K extends ___ T>(rows: T[], key: K): ___[] {\n  return rows.map((row) => row[key]);\n}',
    blanks: [['keyof'], ['T[K]']],
    hints: ['One operator turns an object type into a union of its keys.', 'An indexed access type reads the type of one property.'],
    explanation: '`K extends keyof T` restricts `key` to real property names, and `T[K]` is the type of that property, so `pluck(users, "age")` returns `number[]`.',
    skills: ['generics'],
  }),
  fillEx({
    slug: 'fill-column-cell', title: 'Columns render cells',
    prompt: 'Complete the cell element so each column decides what it shows for a row.',
    template: "const td = { type: 'td', props: {}, children: [col.___(row)] };",
    blanks: [['cell']],
    hints: ['`ColumnDef<T>` is `{ header: string; cell: (row: T) => string }`.'],
    explanation: 'Calling `col.cell(row)` lets the column definition own the formatting, so the table component never needs to know the row type.',
    skills: ['generics', 'react-rendering'],
  }),
  fillEx({
    slug: 'fill-total-pages', title: 'Count the pages',
    prompt: 'Complete the line so 21 items at 10 per page give 3 pages, and 0 items still give 1 page.',
    template: 'const totalPages = Math.max(1, Math.___(totalItems / pageSize));',
    blanks: [['ceil']],
    hints: ['A partial last page still counts as a page.'],
    explanation: '`Math.ceil(2.1)` is 3, so the partial page is counted. `Math.max(1, ...)` keeps an empty list on page 1 of 1.',
    skills: ['pagination'],
  }),
  fillEx({
    slug: 'fill-never', title: 'Exhaustiveness check',
    prompt: 'Complete the default branch so adding an unhandled action type becomes a compile error.',
    template: 'default: {\n  const _exhaustive: ___ = action;\n  return state;\n}',
    blanks: [['never']],
    hints: ['The type with no values.'],
    explanation: 'If every member was handled, `action` is `never` here and the assignment compiles. Any leftover member cannot be assigned to `never`, so the compiler points at the reducer.',
    skills: ['discriminated-unions'],
  }),
  fillEx({
    slug: 'fill-as-const', title: 'Keep the literal type',
    prompt: "Complete the action creator so `type` keeps the literal type `'add'` instead of widening to `string`.",
    template: "function add(id: number, text: string) {\n  return { type: 'add' ___, id, text };\n}",
    blanks: [['as const']],
    hints: ['Two words that tell TypeScript not to widen.'],
    explanation: "Without `as const`, the inferred type is `{ type: string }`, which does not match the `{ type: 'add' }` member of the action union.",
    skills: ['discriminated-unions'],
  }),
  fillEx({
    slug: 'fill-normalize-ids', title: 'Keep the order',
    prompt: 'Complete `allIds` so it lists the ids in the original order.',
    template: 'return { byId, allIds: items.___((item) => item.id) };',
    blanks: [['map']],
    hints: ['One output entry per input item.'],
    explanation: '`map` produces one id per item in array order. Object key order is not reliable for ordering, which is why `allIds` exists.',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-form-errors', title: 'Typed errors record',
    prompt: 'Complete the type so errors may only name fields of `T`, and every field is optional.',
    template: 'interface FormState<T> {\n  values: T;\n  errors: ___<Record<keyof T, string>>;\n  touched: Partial<Record<keyof T, boolean>>;\n}',
    blanks: [['Partial']],
    hints: ['Look at how `touched` is typed.'],
    explanation: '`Partial` makes every key optional, so a missing entry means "no error". `Record<keyof T, string>` restricts the keys to real field names.',
    skills: ['forms'],
  }),
  fillEx({
    slug: 'fill-validator-null', title: 'What valid looks like',
    prompt: 'Complete the `Validator` type: a validator returns an error message, or a value that means "valid".',
    template: 'type Validator = (value: string) => string | ___;\n\nconst required: Validator = (v) => (v.trim() === \'\' ? \'Required\' : null);',
    blanks: [['null']],
    hints: ['Look at what `required` returns for a valid value.'],
    explanation: '`null` means valid. Using `string | null` makes the type say exactly that, while `""` would be a string that only pretends to be absent.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-unknown-input', title: 'Untrusted input',
    prompt: 'Complete the parameter type so the compiler forces checks before any field is read.',
    template: 'function parseUser(input: ___): Result<User> {\n  if (typeof input !== \'object\' || input === null) return { ok: false, error: \'not an object\' };\n  // ...\n}',
    blanks: [['unknown']],
    hints: ['Not `any`: the other top type.'],
    explanation: '`unknown` accepts anything but allows nothing until you narrow it, which is exactly right for a response body you have not validated.',
    skills: ['type-narrowing'],
  }),
  fillEx({
    slug: 'fill-vocab-composition', title: 'Composition vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A prop that is a function returning elements for each item is called a render ___. Named regions such as header and footer are called ___. A generic Select receives ___ functions like getLabel so it never reads fields of T directly.',
    blanks: [['prop'], ['slots'], ['accessor']],
    hints: ['These terms come from the children and generic components lessons.'],
    explanation: 'Render props let the caller own each row’s look, slots name distinct regions, and accessors keep generic components independent of the item shape.',
    skills: ['react-rendering'],
  }),
  fillEx({
    slug: 'fill-vocab-reducers', title: 'Typed reducer vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A union of object types that share a literal type field is a ___ union. Inside a case, TypeScript has ___ the action to one member. Assigning the leftover action to the type ___ makes the compiler check that every case is handled.',
    blanks: [['discriminated', 'tagged'], ['narrowed'], ['never']],
    hints: ['These terms come from the typed reducers lesson.'],
    explanation: 'The shared `type` field discriminates the union, a switch on it narrows the action in each case, and `never` in the default enforces exhaustiveness.',
    skills: ['discriminated-unions'],
  }),
  fillEx({
    slug: 'fill-vocab-forms', title: 'Forms vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A field the user has already visited is marked ___, and only those fields show their errors. A value like canSubmit is ___ from the errors record instead of being stored. A function like minLength(8) that returns a validator is a validator ___.',
    blanks: [['touched'], ['derived', 'computed'], ['factory']],
    hints: ['These terms come from the typed forms lesson.'],
    explanation: 'The touched record controls which errors are visible. Validity is derived from errors so it can never disagree with them, and validator factories turn configuration into validators through a closure.',
    skills: ['forms'],
  }),
  fillEx({
    slug: 'fill-vocab-api', title: 'API boundary vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'The wire shape an API sends is called a ___ (three letters). The function that converts it into the shape components need is a ___. Storing entities as byId plus allIds is called ___ state.',
    blanks: [['DTO'], ['mapper'], ['normalized', 'normalised']],
    hints: ['These terms come from the API data lesson.'],
    explanation: 'DTOs are the server’s data transfer objects. Mappers turn them into view models at the boundary, and normalized state stores entities by id with a separate ordered id list.',
    skills: ['data-transformation'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a description of how it misbehaves. Read the code, trace it with the example in your head, and click the line that causes the bug. A few snippets need two lines changed; the prompt says so.

TypeScript adds a twist: sometimes the faulty line is a **type**. The code runs, but a loose type let a bad value through, and the symptom appears somewhere else at runtime. When that happens, the line to click is the type that should have caught it.

### Worked example

\`\`\`ts
interface BadgeProps { text: string; tone: string }
function Badge({ text, tone }: BadgeProps): Element {
  return { type: 'span', props: { className: 'badge-' + tone }, children: [text] };
}
\`\`\`

Symptom: a badge rendered with \`tone: 'warnign'\` shows no color, and nobody noticed until a user reported it. The class name on line 3 is built correctly from whatever it was given. The real cause is line 1: \`tone: string\` accepted the typo. With \`tone: 'ok' | 'warn' | 'danger'\`, the call would not have compiled.

### Common mistakes

- Clicking the line where the wrong value *shows up* instead of where it was *let in*.
- Assuming the types make the code safe at runtime. Types are erased; data from the network or a replayed log can still be anything.
`, [
  spotEx({
    slug: 'spot-kind-string', title: 'An unstyled button', difficulty: 1,
    prompt: "A teammate wrote `Button({ label: 'Delete', kind: 'dangr' })`. It compiled, shipped, and rendered a button with no color. Click the line that should have stopped it.",
    code: code`
      interface ButtonProps {
        label: string;
        kind: string;
      }
      function Button({ label, kind }: ButtonProps): Element {
        return { type: 'button', props: { className: 'btn btn-' + kind }, children: [label] };
      }`,
    bugLines: [3],
    hints: ['Which type would have rejected the typo at compile time?'],
    explanation: "Line 6 builds the class correctly from whatever it receives. The cause is line 3: `kind: string` accepts any string. `kind: 'primary' | 'danger'` would have made the typo a compile error.",
    skills: ['debugging', 'react-rendering'],
  }),
  spotEx({
    slug: 'spot-or-default', title: 'Zero becomes ten', difficulty: 1,
    prompt: '`ProgressList({ items, max: 0 })` is supposed to show no items, but it shows 10. Click the buggy line.',
    code: code`
      function ProgressList({ items, max }: { items: string[]; max?: number }): Element {
        const limit = max || 10;
        const shown = items.slice(0, limit);
        return { type: 'ul', props: {}, children: shown.map((t) => ({ type: 'li', props: {}, children: [t] })) };
      }`,
    bugLines: [2],
    hints: ['Which values make `||` fall back?'],
    explanation: '`0 || 10` is 10 because 0 is falsy. Line 2 should be `max ?? 10`, or use a destructuring default `{ max = 10 }`, which only applies when `max` is `undefined`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-missing-default', title: 'aria-disabled="undefined"',
    prompt: 'The rendered button has `"aria-disabled": "undefined"` whenever the caller omits `disabled`. Click the buggy line.',
    code: code`
      interface IconButtonProps { icon: string; label: string; disabled?: boolean }
      function IconButton({ icon, label, disabled }: IconButtonProps): Element {
        return {
          type: 'button',
          props: { 'aria-label': label, 'aria-disabled': String(disabled) },
          children: [icon],
        };
      }`,
    bugLines: [2],
    hints: ['The type says the prop may be omitted. Where should omission get a meaning?'],
    explanation: 'An omitted optional prop is `undefined`, so `String(disabled)` gives `"undefined"`. The fix belongs where the prop is received: destructure with a default, `disabled = false`, on line 2.',
    skills: ['debugging', 'react-rendering'],
  }),
  spotEx({
    slug: 'spot-record-string', title: 'badge-undefined',
    prompt: "`badgeClass('danger')` returns `'badge badge-undefined'`. `Tone` is `'ok' | 'warn' | 'danger'`. Click the buggy line.",
    code: code`
      function badgeClass(tone: Tone): string {
        const toneClass: Record<string, string> = { ok: 'green', warn: 'amber' };
        return 'badge badge-' + toneClass[tone];
      }`,
    bugLines: [2],
    hints: ['Which mapping type would have demanded a `danger` entry?'],
    explanation: 'Line 2 is missing `danger`, and `Record<string, string>` allows that. Typing it `Record<Tone, string>` makes the missing key a compile error, and adding `danger: \'red\'` fixes the output.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-children-stringified', title: '[object Object] in a card',
    prompt: "`Card({ title: 'Hi', children: ['text', { type: 'p', props: {}, children: ['para'] }] })` renders the paragraph as the text `[object Object]`. Click the buggy line.",
    code: code`
      function Card({ title, children }: { title: string; children: Child[] }): Element {
        return { type: 'div', props: { className: 'card' }, children: [
          { type: 'h3', props: {}, children: [title] },
          { type: 'div', props: { className: 'card-body' }, children: children.map((c) => String(c)) },
        ] };
      }`,
    bugLines: [4],
    hints: ['A wrapper should pass its children through untouched.'],
    explanation: 'Line 4 converts every child to a string, so element children become `"[object Object]"`. A wrapper should pass the array as-is: `children` (or `children: children`).',
    skills: ['debugging', 'react-rendering'],
  }),
  spotEx({
    slug: 'spot-render-index', title: 'Rows render undefined',
    prompt: '`List({ items: users, renderItem: (u) => UserRow(u) })` renders rows that crash with `Cannot read properties of undefined (reading \'name\')`. Click the buggy line.',
    code: code`
      function List<T>({ items, renderItem }: { items: T[]; renderItem: (item: T) => Element }): Element {
        const rows = items.map((item, i) => ({ type: 'li', props: { key: i }, children: [renderItem(items[i + 1])] }));
        return { type: 'ul', props: {}, children: rows };
      }`,
    bugLines: [2],
    hints: ['Which item does each row pass to `renderItem`?'],
    explanation: 'Line 2 passes `items[i + 1]`, which is the next item and `undefined` for the last row. It should pass `item`. Note that the types did not catch this: indexing an array is typed as `T` even when it is out of range.',
    skills: ['debugging', 'generics'],
  }),
  spotEx({
    slug: 'spot-raw-event-up', title: 'Search text is an object',
    prompt: 'After typing "ab", the parent’s search state is `{ target: { value: "ab" } }` instead of `"ab"`, and the results list shows nothing. Click the two lines that must change: the one that sends the wrong value, and the type that let it compile.',
    code: code`
      function SearchBox({ value, onChange }: { value: string; onChange: (value: any) => void }): Element {
        const onInput = (e: ChangeEvent) => onChange(e);
        return { type: 'input', props: { value, onInput }, children: [] };
      }`,
    bugLines: [1, 2],
    hints: ['What should cross the boundary to the parent: the event or the text?', 'Which part of the props type accepts anything at all?'],
    explanation: 'Line 2 forwards the raw event; it should unwrap it with `onChange(e.target.value)`. Line 1 types the callback as `(value: any) => void`, which is why the compiler did not complain. Typing it `(value: string) => void` makes this mistake a compile error next time.',
    skills: ['debugging', 'higher-order-functions'],
  }),
  spotEx({
    slug: 'spot-handler-invoked', title: 'Saves on every render',
    prompt: 'The save request fires every time the toolbar renders, and clicking the button does nothing. Click the buggy line.',
    code: code`
      function Toolbar({ onSave }: { onSave: () => void }): Element {
        return {
          type: 'div',
          props: {},
          children: [{ type: 'button', props: { onClick: onSave() }, children: ['Save'] }],
        };
      }`,
    bugLines: [5],
    hints: ['Is `onClick` given a function or the result of one?'],
    explanation: 'Line 5 calls `onSave()` while building the element, so it runs on every render and `onClick` receives `undefined`. Pass the function itself: `onClick: onSave`.',
    skills: ['debugging', 'higher-order-functions'],
  }),
  spotEx({
    slug: 'spot-enter-case', title: 'Enter never submits', difficulty: 1,
    prompt: 'Pressing Enter in the search field never submits. The browser sends `{ key: "Enter" }`. Click the buggy line.',
    code: code`
      function onEnter(handler: () => void): (e: KeyEvent) => void {
        return (e) => {
          if (e.key === 'enter') handler();
        };
      }`,
    bugLines: [3],
    hints: ['Compare the exact strings.'],
    explanation: 'Key names are case-sensitive, and the browser sends `"Enter"`. Line 3 compares with `"enter"`, which never matches.',
    skills: ['debugging', 'higher-order-functions'],
  }),
  spotEx({
    slug: 'spot-compose-stops', title: 'Analytics never fires',
    prompt: '`composeHandlers(props.onClick, trackClick)` is used on a button. When the parent passes no `onClick`, `trackClick` never runs either. Click the buggy line.',
    code: code`
      function composeHandlers<E>(...handlers: Array<((e: E) => void) | undefined>): (e: E) => void {
        return (e: E) => {
          for (const h of handlers) {
            if (!h) return;
            h(e);
          }
        };
      }`,
    bugLines: [4],
    hints: ['What should happen when one optional handler is missing?'],
    explanation: 'Line 4 returns from the whole composed handler at the first missing handler, so later handlers never run. It should skip just that one: `if (!h) continue;`, or call `if (h) h(e);`.',
    skills: ['debugging', 'higher-order-functions'],
  }),
  spotEx({
    slug: 'spot-field-handler-replace', title: 'Typing in one field clears the others',
    prompt: 'In a form with `email` and `password`, typing in the email field erases the password. Click the buggy line.',
    code: code`
      function makeFieldHandler<T>(values: T, setValues: (next: T) => void) {
        return (field: keyof T) => (e: ChangeEvent) => {
          setValues({ [field]: e.target.value } as T);
        };
      }`,
    bugLines: [3],
    hints: ['The setter replaces the whole values object.', 'The `as T` cast hid the problem from the compiler.'],
    explanation: 'Line 3 builds an object with only the edited field, and the cast to `T` silences the compiler. Keep the other fields: `setValues({ ...values, [field]: e.target.value });`.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-select-reaches-in', title: 'Nothing is ever selected',
    prompt: "A currency picker uses `Select({ options: currencies, getValue: (c) => c.code, getLabel: (c) => c.name, selected: 'EUR' })`. No option is marked selected. Click the buggy line.",
    code: code`
      function Select<T>({ options, getValue, getLabel, selected }: SelectProps<T>): Element {
        const opts = options.map((opt) => ({
          type: 'option',
          props: { value: getValue(opt), selected: (opt as any).id === selected },
          children: [getLabel(opt)],
        }));
        return { type: 'select', props: {}, children: opts };
      }`,
    bugLines: [4],
    hints: ['Currencies have a `code`, not an `id`.', 'Which accessor already knows how to identify an option?'],
    explanation: 'Line 4 reaches into `T` for an `id` field (and needs `as any` to do it), which currencies do not have. It should use the accessor: `selected: getValue(opt) === selected`.',
    skills: ['debugging', 'generics'],
  }),
  spotEx({
    slug: 'spot-chunk-off-by-one', title: 'Grid rows lose items',
    prompt: '`chunk([1, 2, 3, 4, 5, 6], 3)` returns `[[1, 2], [4, 5]]` instead of `[[1, 2, 3], [4, 5, 6]]`. Click the buggy line.',
    code: code`
      function chunk<T>(items: T[], size: number): T[][] {
        const out: T[][] = [];
        for (let i = 0; i < items.length; i += size) {
          out.push(items.slice(i, i + size - 1));
        }
        return out;
      }`,
    bugLines: [4],
    hints: ['`slice` already excludes its end index.'],
    explanation: '`slice(start, end)` stops before `end`, so `i + size - 1` drops the last item of every chunk. Line 4 should be `items.slice(i, i + size)`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-page-floor', title: 'The last item is unreachable',
    prompt: 'With 21 items and 10 per page, the pager shows "Page 1 of 2" and item 21 can never be reached. Click the buggy line.',
    code: code`
      function pageInfo(totalItems: number, pageSize: number, requested: number): PageInfo {
        const totalPages = Math.max(1, Math.floor(totalItems / pageSize));
        const page = Math.min(Math.max(1, requested), totalPages);
        const start = (page - 1) * pageSize;
        const end = Math.min(start + pageSize, totalItems);
        return { page, totalPages, canPrev: page > 1, canNext: page < totalPages, start, end };
      }`,
    bugLines: [2],
    hints: ['21 / 10 is 2.1. How many pages does that need?'],
    explanation: '`Math.floor(2.1)` is 2, so the partial last page is dropped and the clamp on line 3 never lets you reach page 3. Line 2 needs `Math.ceil`.',
    skills: ['debugging', 'pagination'],
  }),
  spotEx({
    slug: 'spot-page-end', title: 'Showing 21 to 30 of 25',
    prompt: 'On the last page of 25 items (10 per page), the label reads "Showing 21–30 of 25". Click the buggy line.',
    code: code`
      function pageInfo(totalItems: number, pageSize: number, requested: number): PageInfo {
        const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
        const page = Math.min(Math.max(1, requested), totalPages);
        const start = (page - 1) * pageSize;
        const end = start + pageSize;
        return { page, totalPages, canPrev: page > 1, canNext: page < totalPages, start, end };
      }`,
    bugLines: [5],
    hints: ['The last page can be shorter than `pageSize`.'],
    explanation: 'Line 5 always adds a full page, so `end` passes the item count on a short last page. It should be `Math.min(start + pageSize, totalItems)`.',
    skills: ['debugging', 'pagination'],
  }),
  spotEx({
    slug: 'spot-counter-reset', title: 'Reset does nothing',
    prompt: '`makeCounterLogic(5).increment().increment().reset().value` is `7` instead of `5`. Click the buggy line.',
    code: code`
      function makeCounterLogic(value: number, initial = value): CounterLogic {
        return {
          value,
          increment: () => makeCounterLogic(value + 1, initial),
          decrement: () => makeCounterLogic(value - 1, initial),
          reset: () => makeCounterLogic(value, initial),
        };
      }`,
    bugLines: [6],
    hints: ['Which value should `reset` go back to?'],
    explanation: 'Line 6 rebuilds the logic with the current `value`, so reset is a no-op. It should return `makeCounterLogic(initial, initial)`. The `initial` parameter is threaded through every transition exactly so reset can use it.',
    skills: ['debugging', 'closures'],
  }),
  spotEx({
    slug: 'spot-remove-inverted', title: 'Remove keeps only the removed one',
    prompt: "`todoReducer(todos, { type: 'remove', id: 2 })` returns only todo 2. Click the buggy line.",
    code: code`
      function todoReducer(state: Todo[], action: TodoAction): Todo[] {
        switch (action.type) {
          case 'toggle':
            return state.map((t) => (t.id === action.id ? { ...t, done: !t.done } : t));
          case 'remove':
            return state.filter((t) => t.id === action.id);
          default:
            return state;
        }
      }`,
    bugLines: [6],
    hints: ['`filter` keeps the items for which the callback is true.'],
    explanation: 'Line 6 keeps only the matching todo. To remove it, keep everything else: `state.filter((t) => t.id !== action.id)`. The types are all correct here, which is why behavior tests still matter.',
    skills: ['debugging', 'reducers'],
  }),
  spotEx({
    slug: 'spot-reducer-throws', title: 'Old logs crash the app',
    prompt: "Support replays a saved action log to reproduce a bug. The log contains `{ type: 'archive' }`, an action that was removed from the union last month, and the whole app crashes. Click the buggy line.",
    code: code`
      function todoReducer(state: Todo[], action: TodoAction): Todo[] {
        switch (action.type) {
          case 'add':
            return [...state, { id: state.length + 1, text: action.text, done: false }];
          case 'clearCompleted':
            return state.filter((t) => !t.done);
          default:
            throw new Error('unknown action ' + (action as any).type);
        }
      }`,
    bugLines: [8],
    hints: ['Types are erased. What can still arrive at runtime?'],
    explanation: 'The union is exhaustive at compile time, but the old log is runtime data the types never saw. Line 8 should return `state` (after an optional `never` check), so unknown actions are ignored instead of crashing the app.',
    skills: ['debugging', 'reducers'],
  }),
  spotEx({
    slug: 'spot-dto-or', title: 'Out of stock shows as unknown',
    prompt: 'A product with `stock_count: 0` shows "Stock: unknown" instead of "Stock: 0". Only `null` from the API should mean unknown. Click the buggy line.',
    code: code`
      function toProductVM(dto: ProductDto): ProductVM {
        return {
          id: dto.product_id,
          name: dto.name.trim(),
          stock: dto.stock_count || null,
        };
      }`,
    bugLines: [5],
    hints: ['Which operator treats 0 as missing?'],
    explanation: '`0 || null` is `null`, so a real zero becomes "unknown". Line 5 should be `dto.stock_count ?? null`, which only maps `null` and `undefined`.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-allids-keys', title: 'The list reorders itself',
    prompt: "The API returns items with ids `'10'`, `'2'`, `'33'` in that order, but the normalized list renders them as `'2'`, `'10'`, `'33'`. Click the buggy line.",
    code: code`
      function normalize<T extends { id: string }>(items: T[]): Normalized<T> {
        const byId: Record<string, T> = {};
        for (const item of items) byId[item.id] = item;
        return { byId, allIds: Object.keys(byId) };
      }`,
    bugLines: [4],
    hints: ['How does JavaScript order integer-like object keys?'],
    explanation: 'Object keys that look like integers are listed in ascending numeric order, not insertion order. Line 4 should build `allIds` from the original array: `items.map((item) => item.id)`.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-merge-pages', title: 'Infinite scroll shows only repeats',
    prompt: 'Loading page 2 of an infinite list should append the new posts at the bottom and skip any already shown. Instead, only posts that were already on screen are added, and they appear at the top. Click the two lines that must change.',
    code: code`
      function mergePages<T extends { id: string }>(current: T[], next: T[]): T[] {
        const seen = new Set(current.map((x) => x.id));
        const fresh = next.filter((x) => seen.has(x.id));
        return [...fresh, ...current];
      }`,
    bugLines: [3, 4],
    hints: ['Two symptoms: the wrong items are kept, and they land in the wrong place.', '`filter` keeps items for which the callback is true.'],
    explanation: 'Line 3 keeps only the posts already seen; it should keep the unseen ones with `!seen.has(x.id)`. Line 4 puts the new posts first; infinite scroll appends, so it should be `[...current, ...fresh]`. Both lines are needed for the correct result.',
    skills: ['debugging', 'pagination'],
  }),
  spotEx({
    slug: 'spot-visible-errors', title: 'A fresh form full of red',
    prompt: 'A brand-new registration form shows "Required" under every field before the user has typed anything. Click the buggy line.',
    code: code`
      function visibleErrors<T>(state: FormState<T>): Partial<Record<keyof T, string>> {
        const out: Partial<Record<keyof T, string>> = {};
        for (const key of Object.keys(state.errors) as (keyof T)[]) {
          out[key] = state.errors[key];
        }
        return out;
      }`,
    bugLines: [4],
    hints: ['Visible errors are errors **and** touched.'],
    explanation: 'Line 4 copies every error, touched or not. It should only copy errors for touched fields: `if (state.touched[key]) out[key] = state.errors[key];`.',
    skills: ['debugging', 'forms'],
  }),
  spotEx({
    slug: 'spot-minlength-boundary', title: 'Eight characters rejected',
    prompt: 'With `minLength(8)`, the 8-character password `"abcdefgh"` gets "Must be at least 8 characters". Click the buggy line.',
    code: code`
      function minLength(n: number): Validator {
        return (v) => {
          if (v.length <= n) return 'Must be at least ' + n + ' characters';
          return null;
        };
      }`,
    bugLines: [3],
    hints: ['"At least 8" includes 8.'],
    explanation: 'Line 3 fails values whose length equals `n`. "At least n" means only shorter values fail: `v.length < n`.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-cast-response', title: 'A crash far from the fetch', difficulty: 3,
    prompt: 'After a server deploy, the orders page crashes with `TypeError: order.total.toFixed is not a function`. The new server sends `total` as a string. Click the line that let the bad data in.',
    code: code`
      async function loadOrders(fetchJson: (url: string) => Promise<unknown>): Promise<Order[]> {
        const body = await fetchJson('/api/orders');
        const orders = body as Order[];
        return orders.filter((o) => o.status !== 'cancelled');
      }

      function OrderRow({ order }: { order: Order }): Element {
        return { type: 'li', props: {}, children: [order.id + ': $' + order.total.toFixed(2)] };
      }`,
    bugLines: [3],
    hints: ['The crash is in the row component, but where was the data supposed to be checked?', 'What does `as` do at runtime?'],
    explanation: 'The error surfaces on line 8, but the cause is line 3: `as Order[]` checks nothing, so a string `total` flows into components typed as numbers. Parse the body at the boundary instead, checking `typeof o.total === "number"` (or converting it) and rejecting or repairing bad records before they reach state.',
    skills: ['debugging', 'type-narrowing'],
  }),
  spotEx({
    slug: 'spot-retry-422', title: 'Retrying a validation error',
    prompt: 'A form submit that fails with `422 Unprocessable Entity` is retried five times with backoff before showing an error. Click the buggy line.',
    code: code`
      function classify(status: number | null): 'ok' | 'retryable' | 'auth' | 'fatal' {
        if (status === null) return 'retryable';
        if (status >= 200 && status < 300) return 'ok';
        if (status === 401) return 'auth';
        if (status >= 400) return 'retryable';
        return 'fatal';
      }`,
    bugLines: [5],
    hints: ['Which statuses can succeed if you simply try again?'],
    explanation: 'Line 5 treats every remaining 4xx and 5xx as retryable. Only `408`, `429`, and `5xx` should be: `if (status === 408 || status === 429 || status >= 500) return \'retryable\';`. A `422` will fail the same way every time.',
    skills: ['debugging', 'reliability'],
    reviewOf: 'react-ts/practice-lab/worked-examples/worked-retry-decision',
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas, such as a TypeScript feature and what it guarantees, or an API status and what a client should do about it. Seeing related concepts side by side helps you tell apart things that are easy to confuse, like \`Partial\` and \`Record\`, or \`unknown\` and \`any\`.

### Worked example

Match each prop declaration with what it allows:

- \`kind: 'primary' | 'danger'\` → only those two strings
- \`disabled?: boolean\` → may be omitted by callers
- \`tone: Record<Tone, string>\` → must cover every tone

Start with the pairs you are sure of. Each one you place narrows the remaining choices, so the last one or two often fall into place on their own.

### Common mistakes

- Guessing early. Place the pairs you are sure of first, then reason about the rest.
- Matching on a shared word instead of the meaning. Several options mention "type"; read what each one actually guarantees.
`, [
  matchEx({
    slug: 'match-prop-typing', title: 'Typing props',
    prompt: 'Match each piece of a props declaration with what it does.',
    pairs: [
      ["`kind: 'primary' | 'danger'`", 'Only the listed strings compile'],
      ['`disabled?: boolean`', 'Callers may omit the prop'],
      ['`{ disabled = false }: Props`', 'Gives an omitted prop its value'],
      ['`Record<Tone, string>`', 'Requires an entry for every tone'],
      ['`): Element`', 'Documents that the function is a component'],
    ],
    explanation: 'Literal unions restrict values, `?` makes a prop optional, destructuring defaults give omission a meaning, `Record` over a union forces complete mappings, and the `Element` return type marks a component.',
    skills: ['react-rendering'],
  }),
  matchEx({
    slug: 'match-default-operators', title: '?? versus ||', difficulty: 2,
    prompt: 'Match each expression with its result.',
    pairs: [
      ['`0 ?? 10`', '0'],
      ['`0 || 10`', '10'],
      ["`'' ?? 'none'`", 'the empty string'],
      ["`undefined ?? 'none'`", "'none'"],
      ["`false || 'off'`", "'off'"],
    ],
    hints: ['`??` only reacts to null and undefined.'],
    explanation: '`??` keeps every value except `null` and `undefined`, so 0 and `""` survive. `||` replaces any falsy value, which is why it breaks numeric props that may be 0.',
  }),
  matchEx({
    slug: 'match-composition', title: 'Composition styles',
    prompt: 'Match each composition style with when to use it.',
    pairs: [
      ['children', 'The component wraps one blob of content'],
      ['named slots', 'Content goes into distinct regions'],
      ['render prop', 'The caller decides how each item looks'],
      ['wrapping each child', 'Every child gets the same wrapper element'],
    ],
    explanation: 'Children suit a single region, slots name several regions, render props hand per-item rendering to the caller, and wrapping each child applies one decoration to every child without inspecting it.',
    skills: ['react-rendering'],
  }),
  matchEx({
    slug: 'match-event-shapes', title: 'Simulated events',
    prompt: 'Match each event type with the value a handler usually extracts from it.',
    pairs: [
      ['`ChangeEvent`', 'e.target.value'],
      ['`CheckEvent`', 'e.target.checked'],
      ['`KeyEvent`', 'e.key'],
    ],
    explanation: 'Text inputs report a string value, checkboxes report a boolean `checked`, and key events report the key name. The leaf component extracts these so parents receive plain values.',
    skills: ['higher-order-functions'],
  }),
  matchEx({
    slug: 'match-handler-patterns', title: 'Handler patterns', difficulty: 2,
    prompt: 'Match each handler helper with what it does.',
    pairs: [
      ['adapter arrow', 'Turns an event into the value a parent wants'],
      ['composeHandlers', 'Calls several handlers for one event'],
      ['handler factory', 'Builds a per-row handler that remembers an id'],
      ['once', 'Ignores every call after the first'],
      ['guard handler', 'Calls the handler only when a condition holds'],
    ],
    explanation: 'All five are higher-order functions: they take or return handlers. Adapters change the signature, composition fans out, factories capture data, `once` adds state, and guards filter.',
    skills: ['higher-order-functions'],
  }),
  matchEx({
    slug: 'match-generic-helpers', title: 'Generic helpers',
    prompt: 'Match each generic helper with its result.',
    pairs: [
      ['`keyBy(items, getKey)`', 'A lookup object from key to item'],
      ['`partition(items, pred)`', 'Two arrays: matches and the rest'],
      ['`groupBy(items, getKey)`', 'Arrays of items under each key'],
      ['`uniqueBy(items, getKey)`', 'The first item for each key, in order'],
      ['`chunk(items, size)`', 'Consecutive slices of a fixed size'],
      ['`pluck(rows, key)`', 'One property from every row'],
    ],
    explanation: 'Each helper works for any `T` because the caller supplies the accessor or key. The type parameter keeps the output typed as the same `T` that went in.',
    skills: ['generics', 'data-transformation'],
  }),
  matchEx({
    slug: 'match-generic-syntax', title: 'Generic syntax', difficulty: 2,
    prompt: 'Match each piece of generic syntax with its meaning.',
    pairs: [
      ['`<T>`', 'Declares a type parameter'],
      ['`<T extends { id: string }>`', 'T must have a string id'],
      ['`K extends keyof T`', 'K is one of the property names of T'],
      ['`T[K]`', 'The type of property K on T'],
      ['`ColumnDef<User>[]`', 'An array of column definitions for users'],
    ],
    explanation: 'Type parameters are declared in angle brackets, constraints set a minimum shape, `keyof` lists property names, indexed access reads one property type, and generic types are applied with a type argument.',
    skills: ['generics'],
  }),
  matchEx({
    slug: 'match-page-info', title: 'PageInfo fields',
    prompt: 'Match each `PageInfo` field with how it is computed.',
    pairs: [
      ['totalPages', 'Math.max(1, Math.ceil(total / size))'],
      ['start', '(page - 1) * size'],
      ['end', 'Math.min(start + size, total)'],
      ['canPrev', 'page > 1'],
      ['canNext', 'page < totalPages'],
    ],
    explanation: 'Every field derives from the total, the page size, and the clamped page. Computing them in one pure function keeps off-by-one decisions in a single place.',
    skills: ['pagination'],
  }),
  matchEx({
    slug: 'match-reducer-ts', title: 'Typed reducer features', difficulty: 2,
    prompt: 'Match each feature with what it guarantees.',
    pairs: [
      ['switch on `action.type`', 'Each case sees only its own payload'],
      ['`const _x: never = action`', 'Compile error if a case is missing'],
      ["`'add' as const`", 'The type stays a literal, not string'],
      ['action creator function', 'Dispatch sites cannot misspell the shape'],
      ['`default: return state`', 'Unknown runtime actions are ignored safely'],
    ],
    explanation: 'Narrowing, exhaustiveness, and `as const` are compile-time guarantees. Action creators centralize shapes. The runtime default is a separate safety net, because types are erased.',
    skills: ['discriminated-unions', 'reducers'],
  }),
  matchEx({
    slug: 'match-api-boundary', title: 'API boundary terms',
    prompt: 'Match each term with its meaning.',
    pairs: [
      ['DTO', 'The shape the server sends over the wire'],
      ['view model', 'The shape components render from'],
      ['mapper', 'Converts wire data to UI data once'],
      ['`Page<T>`', 'Items plus page and totalPages'],
      ['normalized state', 'Entities by id plus an ordered id list'],
      ['tolerant reader', 'Accepts every API version still in use'],
    ],
    explanation: 'Mappers turn DTOs into view models at the boundary, `Page<T>` is a generic envelope, normalized state makes lookups and updates cheap, and tolerant readers survive rolling deploys.',
    skills: ['data-transformation'],
  }),
  matchEx({
    slug: 'match-form-state', title: 'Form state pieces',
    prompt: 'Match each part of a typed form with its job.',
    pairs: [
      ['values', 'What the user typed'],
      ['errors', 'Messages for fields that failed validation'],
      ['touched', 'Fields the user has already visited'],
      ['visible errors', 'Errors for touched fields only'],
      ['canSubmit', 'Derived: true when there are no errors'],
    ],
    explanation: 'Three records hold the facts; visible errors and `canSubmit` are derived from them, never stored. `touched` exists so errors appear only after the user has been to a field.',
    skills: ['forms'],
  }),
  matchEx({
    slug: 'match-response-policy', title: 'What to do with a response', difficulty: 2,
    prompt: 'Match each response with the right client policy.',
    pairs: [
      ['200 OK', 'Parse the body and use it'],
      ['503 Service Unavailable', 'Retry with backoff and jitter'],
      ['401 Unauthorized', 'Refresh credentials, do not loop'],
      ['422 Unprocessable Entity', 'Fail and show the validation message'],
      ['null status (network dropped)', 'Retry; the request may not have arrived'],
    ],
    explanation: 'Success still needs parsing. Server overload and dropped connections are worth retrying with backoff. Auth failures need new credentials, and validation errors will fail identically forever, so retrying them only adds load.',
    skills: ['reliability'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, as long as you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively. In this course, many predictions are about types: what the compiler knows at a given line, what it would reject, and what still needs a runtime check.

### Worked example

This lesson's exercises *are* the worked examples. Try this routine on each one:

1. Read the step, and trace any code by hand with the given values.
2. Answer the checkpoint: what will the next step show?
3. Lock it in, then compare with the next step. If you were wrong, find the exact line where your mental model split from the real behavior.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you will not learn much from the example.
- Treating "it compiles" as "it works". Several examples end with a runtime check that no type could replace.
`, [
  stepsEx({
    slug: 'worked-alert-variants', title: 'An Alert with variants',
    prompt: "Goal: a typed `Alert` with `tone: 'info' | 'warning' | 'error'`, a message, and an optional `onDismiss`. A dismiss button appears only when `onDismiss` is given.",
    steps: [
      { text: "Start with the props: `interface AlertProps { tone: 'info' | 'warning' | 'error'; message: string; onDismiss?: () => void }`.",
        question: 'How should the tone map to an icon so that adding a fourth tone forces an update?', options: ['`const icons: Record<AlertProps["tone"], string> = { ... }`', '`const icons: Record<string, string> = { ... }` with every tone listed', 'A switch with a `default` that returns ""'], answer: 0 },
      { text: "`Record<AlertProps['tone'], string>` must have a key for every tone. A `Record<string, string>` or a catch-all default would let a new tone ship without an icon.",
        question: 'How do you render the dismiss button only when `onDismiss` exists?', options: ['Build the children array and add the button only `if (onDismiss)`', 'Always render it with `onClick: onDismiss`'], answer: 0 },
      { text: 'A button with `onClick: undefined` would render but do nothing, which is worse than no button. Add it conditionally.',
        question: 'What should the button’s `onClick` be?', options: ['`onDismiss`', '`onDismiss()`'], answer: 0 },
      { text: "Final version:\n\n```ts\nconst icons: Record<AlertProps['tone'], string> = { info: 'i', warning: '!', error: 'x' };\n\nfunction Alert({ tone, message, onDismiss }: AlertProps): Element {\n  const children: Child[] = [icons[tone] + ' ' + message];\n  if (onDismiss) {\n    children.push({ type: 'button', props: { 'aria-label': 'Dismiss', onClick: onDismiss }, children: ['×'] });\n  }\n  return { type: 'div', props: { className: 'alert alert-' + tone, role: 'alert' }, children };\n}\n```\n\nPassing `onDismiss` itself means the click runs it later, not the render." },
    ],
    hints: ['Let the types force completeness, and let optional props decide what renders.'],
    explanation: 'A literal union plus a `Record` over it makes every tone handled. The optional handler controls whether the button exists at all, and it is passed as a function so it runs on click.',
    skills: ['react-rendering'],
  }),
  stepsEx({
    slug: 'worked-tabs-slots', title: 'Tabs from slot objects',
    prompt: 'Goal: `Tabs({ tabs, active, onSelect })` where `tabs: { id: string; label: string; panel: Element }[]`. Render a tab list with one button per tab, and only the active panel.',
    steps: [
      { text: 'Each tab is a slot object: data plus an element to show. The tab list maps every tab to a button.',
        question: 'What should each button’s `onClick` be?', options: ['`() => onSelect(tab.id)`', '`onSelect(tab.id)`', '`onSelect`'], answer: 0 },
      { text: 'A zero-argument arrow that captures `tab.id` runs on click. `onSelect(tab.id)` would fire during render, and bare `onSelect` would not know which tab.',
        question: 'How do you find the panel to show?', options: ['`tabs.find((t) => t.id === active)`', '`tabs[active]`', 'Render every panel and hide the others with CSS'], answer: 0 },
      { text: '`active` is an id, not an index, so look it up with `find`. It may not match anything (say, the active tab was removed).',
        question: 'What should render when no tab matches `active`?', options: ['An empty panel area', 'Throw an error'], answer: 0 },
      { text: "Final version:\n\n```ts\nfunction Tabs({ tabs, active, onSelect }: TabsProps): Element {\n  const buttons = tabs.map((tab) => ({\n    type: 'button',\n    props: { 'aria-selected': tab.id === active, onClick: () => onSelect(tab.id) },\n    children: [tab.label],\n  }));\n  const current = tabs.find((t) => t.id === active);\n  return { type: 'div', props: {}, children: [\n    { type: 'div', props: { role: 'tablist' }, children: buttons },\n    { type: 'div', props: { role: 'tabpanel' }, children: current ? [current.panel] : [] },\n  ] };\n}\n```\n\nThe panel element is passed through untouched; `Tabs` owns only the structure." },
    ],
    hints: ['The component owns layout and selection; the caller owns what each panel contains.'],
    explanation: 'Slot objects let the caller supply labels and panels while `Tabs` owns structure and selection. Per-tab handlers capture the id, and a missing active tab degrades to an empty panel instead of a crash.',
    skills: ['react-rendering'],
  }),
  stepsEx({
    slug: 'worked-search-box', title: 'A fully wired SearchBox',
    prompt: 'Goal: a controlled `SearchBox({ value, onChange, onSubmit })`. Typing reports the new text, Enter submits the current text, and an empty search is not submitted.',
    steps: [
      { text: 'The input emits `ChangeEvent` and `KeyEvent`. The parent wants `(value: string) => void` for both callbacks. Start with the change adapter: `onInput: (e: ChangeEvent) => onChange(e.target.value)`.',
        question: 'Which value should Enter submit?', options: ['The `value` prop', 'Text read from the event target'], answer: 0 },
      { text: 'The component is controlled, so the `value` prop is the truth. Now the key handler: filter for Enter, then guard against empty text.',
        question: 'Should `"   "` (only spaces) be submitted?', options: ['No, trim first and skip empty text', 'Yes, the user pressed Enter'], answer: 0 },
      { text: 'Trim before checking, and submit the trimmed text.',
        question: 'In what order should the key handler check things?', options: ['Key is Enter, then trimmed text is non-empty, then call onSubmit', 'Call onSubmit, then check the key'], answer: 0 },
      { text: "Final version:\n\n```ts\nfunction SearchBox({ value, onChange, onSubmit }: SearchBoxProps): Element {\n  const onInput = (e: ChangeEvent) => onChange(e.target.value);\n  const onKeyDown = (e: KeyEvent) => {\n    if (e.key !== 'Enter') return;\n    const q = value.trim();\n    if (q === '') return;\n    onSubmit(q);\n  };\n  return { type: 'input', props: { value, onInput, onKeyDown }, children: [] };\n}\n```\n\nBoth adapters live at the leaf, so the parent only ever sees strings." },
    ],
    hints: ['Unwrap events at the leaf, and use guard clauses for the cases that should do nothing.'],
    explanation: 'The leaf adapts DOM-style events to clean string callbacks. Guard clauses filter out non-Enter keys and blank searches, and the controlled `value` prop is the single source of the text.',
    skills: ['higher-order-functions', 'react-rendering'],
  }),
  stepsEx({
    slug: 'worked-generic-table', title: 'Table<T> driven by columns',
    prompt: "Goal: `Table<T>({ rows, columns, getRowKey })` renders a header row from `columns` and one row per item, where `ColumnDef<T> = { header: string; cell: (row: T) => string }`.",
    steps: [
      { text: 'The header comes from the columns alone: `columns.map((c) => ({ type: "th", props: {}, children: [c.header] }))`.',
        question: 'For the body, what is the outer loop and what is the inner loop?', options: ['Rows outside, columns inside', 'Columns outside, rows inside'], answer: 0 },
      { text: 'Each `tr` is one row, and inside it each column produces one `td` with `col.cell(row)`. The table never reads a field of `T` itself.',
        question: 'Why take a `getRowKey` accessor instead of using `row.id`?', options: ['Not every T has an id; the caller knows the identity', 'Keys are optional'], answer: 0 },
      { text: 'Like `Select<T>`, the table asks the caller for anything domain-specific. The key goes on each `tr` as `props.key`.',
        question: 'A product manager wants a new "Email" column. What changes?', options: ['One new entry in the columns array', 'A new branch inside Table'], answer: 0 },
      { text: "Final version:\n\n```ts\nfunction Table<T>({ rows, columns, getRowKey }: TableProps<T>): Element {\n  const head = { type: 'tr', props: {}, children: columns.map((c) => ({ type: 'th', props: {}, children: [c.header] })) };\n  const body = rows.map((row) => ({\n    type: 'tr',\n    props: { key: getRowKey(row) },\n    children: columns.map((c) => ({ type: 'td', props: {}, children: [c.cell(row)] })),\n  }));\n  return { type: 'table', props: {}, children: [\n    { type: 'thead', props: {}, children: [head] },\n    { type: 'tbody', props: {}, children: body },\n  ] };\n}\n```" },
    ],
    hints: ['Everything the table needs to know about T arrives as a function.'],
    explanation: 'Column definitions turn table configuration into data. The component loops rows by columns and calls the caller’s functions for cells and keys, so it works for any `T` and new columns need no component changes.',
    skills: ['generics', 'react-rendering'],
  }),
  stepsEx({
    slug: 'worked-page-info', title: 'Deriving PageInfo',
    prompt: 'Goal: `pageInfo(totalItems, pageSize, requested)` for 25 items, 10 per page. Work out each field for `requested = 7`.',
    steps: [
      { text: 'Start with the page count: `Math.max(1, Math.ceil(25 / 10))`.',
        question: 'What is `totalPages`?', options: ['3', '2', '2.5'], answer: 0 },
      { text: '`Math.ceil(2.5)` is 3. The requested page 7 does not exist, so clamp it: `Math.min(Math.max(1, 7), 3)`.',
        question: 'What is the clamped `page`?', options: ['3', '7', '1'], answer: 0 },
      { text: 'Page 3 starts at `(3 - 1) * 10 = 20`. A full page would end at 30, but there are only 25 items.',
        question: 'What are `end`, `canPrev`, and `canNext`?', options: ['25, true, false', '30, true, true', '25, false, false'], answer: 0 },
      { text: 'Result:\n\n```ts\n{ page: 3, totalPages: 3, canPrev: true, canNext: false, start: 20, end: 25 }\n```\n\nThe component shows `items.slice(20, 25)` and the label "Showing 21–25 of 25". Note that 0 items gives 1 page and `start = end = 0`, which renders an empty page without special cases.' },
    ],
    hints: ['Compute each field from the ones before it.'],
    explanation: 'Every field derives from three inputs. `ceil` counts the partial page, clamping keeps the page in range, and `Math.min` stops `end` at the item count, so the slice and label are always correct.',
    skills: ['pagination'],
  }),
  stepsEx({
    slug: 'worked-exhaustive-reducer', title: 'Adding an action safely',
    prompt: "Goal: add `{ type: 'rename'; id: number; text: string }` to an existing `TodoAction` union whose reducer has a `never` check in its default branch.",
    steps: [
      { text: "You add the new member to the union type and save. You have not touched the reducer yet.",
        question: 'What does the compiler report?', options: ['An error at `const _exhaustive: never = action;`', 'Nothing until runtime', 'An error at every dispatch site that sends the new action'], answer: 0 },
      { text: "In the default branch, `action` can still be the `rename` member, which is not assignable to `never`. The compiler points straight at the reducer.",
        question: "Inside the new `case 'rename':`, which fields can you read from `action`?", options: ['`id` and `text`', 'Only `type`', 'Any field, because it is a union'], answer: 0 },
      { text: "The switch narrowed `action` to the rename member. Write the case with `map` and spread: replace the matching todo's text.",
        question: 'After adding the case, does the `never` line compile again?', options: ['Yes, every member is handled', 'No, `never` lines never compile'], answer: 0 },
      { text: "Final case:\n\n```ts\ncase 'rename':\n  return state.map((t) => (t.id === action.id ? { ...t, text: action.text } : t));\n```\n\nThe default still ends with `return state;` so runtime surprises, such as a replayed log with a retired action, are ignored rather than crashing." },
    ],
    hints: ['`never` is assignable from nothing, so any unhandled member breaks that line.'],
    explanation: 'The exhaustiveness check turns "forgot to handle a new action" into a compile error at the reducer. Narrowing gives the new case exactly its payload, and the runtime default stays as a separate safety net.',
    skills: ['discriminated-unions', 'reducers'],
  }),
  stepsEx({
    slug: 'worked-as-const', title: 'Why the action creator did not type-check',
    prompt: "Goal: understand why `dispatch(add(1, 'milk'))` fails to compile with `function add(id: number, text: string) { return { type: 'add', id, text }; }`.",
    steps: [
      { text: "TypeScript infers the return type of `add` from the object literal.",
        question: 'What type does it infer for the `type` property?', options: ['`string`', "`'add'`", '`any`'], answer: 0 },
      { text: "Object literal properties are **widened**: `'add'` becomes `string`, because the property could be reassigned later.",
        question: "Is `{ type: string; id: number; text: string }` assignable to `TodoAction`?", options: ["No, `string` is not the literal `'add'`", 'Yes, the fields match'], answer: 0 },
      { text: "The union needs the literal. Two common fixes: `type: 'add' as const`, or an explicit return type.",
        question: 'At runtime, what does `as const` change in the returned object?', options: ['Nothing; it only affects the inferred type', "It freezes the object"], answer: 0 },
      { text: "Final version:\n\n```ts\nfunction add(id: number, text: string) {\n  return { type: 'add' as const, id, text };\n}\n// or: function add(id: number, text: string): TodoAction { ... }\n```\n\nThe runtime object is identical either way. The fix is purely about what the compiler knows." },
    ],
    hints: ['Literal types widen unless something tells TypeScript not to.'],
    explanation: "Inference widens `'add'` to `string` in an object literal, which breaks assignability to the discriminated union. `as const` or an explicit return type keeps the literal, and neither changes the runtime value.",
    skills: ['discriminated-unions'],
  }),
  stepsEx({
    slug: 'worked-remote-data', title: 'A RemoteData reducer that survives refetches',
    prompt: "Goal: a reducer over `{ status: 'idle' } | { status: 'loading' } | { status: 'success'; data: T } | { status: 'refreshing'; data: T } | { status: 'failure'; error: string; data: T | null }` with actions `fetch`, `resolve`, and `reject`.",
    steps: [
      { text: "`fetch` from `idle` or `failure` with no data goes to `loading`.",
        question: "What should `fetch` do when the state is `{ status: 'success', data }`?", options: ["Go to `{ status: 'refreshing', data }`", "Go to `{ status: 'loading' }`"], answer: 0 },
      { text: "Keeping the data in `refreshing` means the list stays on screen during the background refetch. `resolve` always lands in `success` with the new data.",
        question: "The refetch fails while refreshing. What should `reject` produce?", options: ["`{ status: 'failure', error, data }` with the old data kept", "`{ status: 'failure', error, data: null }`"], answer: 0 },
      { text: "Stale data next to an error banner is more useful than an empty screen. When there was no data, `data` is `null`.",
        question: "How do you get the old data inside `reject` when the state might be `loading`?", options: ["`'data' in state ? state.data : null`", '`state.data`, it always exists'], answer: 0 },
      { text: "Final version:\n\n```ts\nfunction remoteReducer<T>(state: RemoteData<T>, action: Action<T>): RemoteData<T> {\n  const old = 'data' in state ? state.data : null;\n  switch (action.type) {\n    case 'fetch':\n      return old !== null ? { status: 'refreshing', data: old } : { status: 'loading' };\n    case 'resolve':\n      return { status: 'success', data: action.data };\n    case 'reject':\n      return { status: 'failure', error: action.error, data: old };\n    default:\n      return state;\n  }\n}\n```\n\nThe `in` check narrows the union to the members that carry `data`." },
    ],
    hints: ['Ask, for each transition, whether there is data worth keeping on screen.'],
    explanation: 'The richer union separates "first load" from "refreshing existing data" and keeps stale data through failures. The `in` operator narrows to the members with `data`, so the reducer reads it safely.',
    skills: ['discriminated-unions', 'reducers'],
  }),
  stepsEx({
    slug: 'worked-response-pipeline', title: 'From DTO to normalized view models',
    prompt: "Goal: turn `{ items: [{ post_id, title, like_count, author: { display_name } | null }] }` into `{ byId, allIds }` of `{ id, title, likes, authorName }`.",
    steps: [
      { text: 'Write the mapper for one post first. The DTO has nullable fields and snake_case names; the view model has neither.',
        question: 'What should `likes` be when `like_count` is `null`?', options: ['0, using `dto.like_count ?? 0`', 'null'], answer: 0 },
      { text: "Resolve nulls once at the boundary: `likes: dto.like_count ?? 0`. The author may be missing entirely.",
        question: 'Which expression reads the author name safely?', options: ["`dto.author?.display_name ?? 'unknown'`", "`dto.author.display_name || 'unknown'`"], answer: 0 },
      { text: "Optional chaining handles a `null` author, and `??` supplies the default. Now map every item and normalize.",
        question: 'The API sends the same `post_id` twice (a duplicate across pages). With `byId[vm.id] = vm` in a loop, which copy wins?', options: ['The last one', 'The first one'], answer: 0 },
      { text: "Final version:\n\n```ts\nfunction toPostVM(dto: PostDto): PostVM {\n  return {\n    id: dto.post_id,\n    title: dto.title ?? '(untitled)',\n    likes: dto.like_count ?? 0,\n    authorName: dto.author?.display_name ?? 'unknown',\n  };\n}\n\nfunction toPostsState(body: { items: PostDto[] }): Normalized<PostVM> {\n  const byId: Record<string, PostVM> = {};\n  const allIds: string[] = [];\n  for (const dto of body.items) {\n    const vm = toPostVM(dto);\n    if (!(vm.id in byId)) allIds.push(vm.id);\n    byId[vm.id] = vm;\n  }\n  return { byId, allIds };\n}\n```\n\nThe last copy wins in `byId`, and the `in` check keeps `allIds` free of duplicates." },
    ],
    hints: ['Map one record well, then build the collection from it.'],
    explanation: 'The mapper makes every null decision once, so components never see DTO quirks. Normalizing afterward gives id lookups, keeps the order in `allIds`, and handles duplicates explicitly.',
    skills: ['data-transformation'],
  }),
  stepsEx({
    slug: 'worked-form-flow', title: 'One submit attempt, step by step',
    prompt: "Goal: trace a registration form with rules `email: [required]` and `password: [required, minLength(8)]`. The user types `'abc'` into password only, then clicks Submit.",
    steps: [
      { text: "After typing, `values = { email: '', password: 'abc' }` and `touched = { password: true }` (the user blurred the field). Running the rules gives the errors record.",
        question: 'What is `errors`?', options: ["`{ email: 'Required', password: 'Must be at least 8 characters' }`", "`{ password: 'Must be at least 8 characters' }`"], answer: 0 },
      { text: "Validation runs for every field, touched or not. But only touched fields show their errors.",
        question: 'Before Submit, which errors are visible?', options: ['Only the password error', 'Both errors, email first', 'None'], answer: 0 },
      { text: "Clicking Submit is the gesture that says \"show me everything\": `markAllTouched` sets every field to touched.",
        question: 'After `markAllTouched`, is `canSubmit` true?', options: ['No, the errors record is not empty', 'Yes, every field is touched'], answer: 0 },
      { text: "Both errors are now visible and the submit is blocked.\n\n```ts\nconst errors = validateAll(values, rules);\nconst submitted = markAllTouched(state);\nconst visible = visibleErrors({ ...submitted, errors });\nconst canSubmit = Object.keys(errors).length === 0;   // derived, never stored\n```\n\n`touched` controls what is shown; `errors` alone controls whether submitting is allowed." },
    ],
    hints: ['Validation and visibility are separate decisions.'],
    explanation: 'Errors are computed for all fields on every change, but shown only for touched fields. Submit marks everything touched so all errors appear, and `canSubmit` derives from the errors record rather than being stored.',
    skills: ['forms', 'crud-validation'],
  }),
  stepsEx({
    slug: 'worked-tolerant-reader', title: 'A tolerant reader for two API versions',
    prompt: 'Goal: during a rolling deploy, v1 servers send `{ id, full_name }` and v2 servers send `{ id, first_name, last_name }`. Parse both into `User = { id: number; name: string }`.',
    steps: [
      { text: 'Old tabs and half the servers run v1 while the rest run v2, so the client sees both shapes at once. Start from `unknown` and check `id` first, since both versions have it.',
        question: 'How do you tell the versions apart?', options: ["Check which fields exist: `typeof o.full_name === 'string'`", 'Read a version header and trust it'], answer: 0 },
      { text: 'Check the shape of the data itself. If `full_name` is a string, use it. Otherwise try the v2 fields.',
        question: 'v2 sends `last_name: null` for some users. What should `name` be for `{ first_name: "Ada", last_name: null }`?', options: ['"Ada"', '"Ada null"', 'Reject the record'], answer: 0 },
      { text: "Join the parts that exist and trim: `[o.first_name, o.last_name].filter((p) => typeof p === 'string').join(' ')`.",
        question: 'A record has neither `full_name` nor `first_name`. What should the parser return?', options: ["An error result, so the caller can skip or report it", 'A user with an empty name'], answer: 0 },
      { text: "Final version:\n\n```ts\nfunction readUser(input: unknown): Result<User> {\n  if (typeof input !== 'object' || input === null) return { ok: false, error: 'not an object' };\n  const o = input as Record<string, unknown>;\n  if (typeof o.id !== 'number') return { ok: false, error: 'bad id' };\n  if (typeof o.full_name === 'string') return { ok: true, value: { id: o.id, name: o.full_name } };\n  if (typeof o.first_name === 'string') {\n    const parts = [o.first_name, o.last_name].filter((p): p is string => typeof p === 'string');\n    return { ok: true, value: { id: o.id, name: parts.join(' ').trim() } };\n  }\n  return { ok: false, error: 'no name field' };\n}\n```\n\nAdditive API changes plus a tolerant reader let old and new versions coexist." },
    ],
    hints: ['Detect the version from the data, not from a promise about the data.'],
    explanation: 'A tolerant reader accepts every shape still in the wild and maps each to one internal type. Checking fields directly is safer than trusting version labels, and unrecognized records become explicit errors instead of half-empty users.',
    skills: ['type-narrowing', 'system-design'],
  }),
  stepsEx({
    slug: 'worked-retry-decision', title: 'Deciding what to do with one response', difficulty: 3,
    prompt: 'Goal: `decide(status, attempt, maxRetries)` returns `ok`, `retry`, `refresh-auth`, or `fail`. Network failures arrive as `status: null`. Work through the rules, then trace a short sequence.',
    steps: [
      { text: 'Classify first. `null`, `408`, `429`, and `5xx` are retryable. `401` needs new credentials. `2xx` is success. Every other status is fatal.',
        question: 'Why must `null` be checked before any numeric comparison?', options: ['`null >= 500` is false, and other comparisons coerce null to 0, so the result would be wrong silently', 'TypeScript requires it'], answer: 0 },
      { text: 'Comparing `null` with numbers coerces it to 0, which silently drops it into the wrong branch. Handle it explicitly at the top. Next, retryable statuses respect the attempt budget.',
        question: 'With `maxRetries = 2`, what does a `503` on attempt 2 (the third try, counting from 0) return?', options: ['`fail` with `retries-exhausted`', '`retry`'], answer: 0 },
      { text: 'Attempts 0 and 1 may retry; attempt 2 has used the budget. Now `401`: refresh credentials once, but never loop.',
        question: 'A `422` arrives on attempt 0. What happens?', options: ['`fail` immediately', '`retry` with backoff'], answer: 0 },
      { text: "Validation errors fail the same way every time, so retrying only adds load.\n\n```ts\nfunction decide(status: number | null, attempt: number, maxRetries: number): Decision {\n  const retry = (): Decision => (attempt < maxRetries ? { action: 'retry' } : { action: 'fail', error: 'retries-exhausted' });\n  if (status === null) return retry();\n  if (status === 408 || status === 429 || status >= 500) return retry();\n  if (status >= 200 && status < 300) return { action: 'ok' };\n  if (status === 401) return { action: 'refresh-auth' };\n  return { action: 'fail', error: 'http-' + status };\n}\n```\n\nChecking `null` on its own line also narrows `status` to `number` for every comparison after it." },
    ],
    hints: ['Classify, then apply the budget only to the retryable class.'],
    explanation: 'Typed outcomes make the retry policy explicit: only transient failures are retried, within a budget, and auth and validation failures are handled differently. Checking `null` first avoids silent coercion bugs.',
    skills: ['reliability'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
