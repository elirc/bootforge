// Round 2 pass for react-ts (agent c06): one explain-back per core lesson, `forbid` on the items whose prompts rule
// out `any` and `as`, retrieval openers and tags for the TypeScript and React ideas these lessons build on (owner
// rule), warm-up items mapped to their prerequisite ideas, and extra tests for weak-test findings.
// Applied to the built course spec by the course file.
import { quiz, writtenEx, retrieve, code } from '../_lib.mjs';
import { compileQuiz, withRules } from '../_ts.mjs';

const explain = ({ slug, title, prompt, rubric, solution, hint, explanation, skills }) =>
  writtenEx({ slug, title, prompt, rubric, solution, difficulty: 2, tier: 'core', skills, hints: [hint], explanation });

const EXPLAIN = {
  'typing-props': explain({
    slug: 'explain-literal-union-props',
    title: 'Explain it: a union prop and its lookup',
    skills: ['react-rendering', 'discriminated-unions'],
    prompt: 'In 2–3 sentences, explain why `tone: Tone` (a literal union) with a `Record<Tone, string>` class map is safer than `tone: string` with a plain object.',
    rubric: [
      { id: 'typo', label: 'Says a misspelt tone compiles with `string` but is a compile error with the literal union (and the editor suggests the valid values).' },
      { id: 'record', label: 'Says `Record<Tone, string>` must have an entry for every tone, so adding a tone breaks the build until each map handles it.' },
      { id: 'erased', label: 'Notes the check happens at compile time only; nothing extra runs in the browser.' },
    ],
    solution:
      "With `tone: string`, a typo such as 'warnn' compiles and quietly renders no class. A literal union rejects it at compile time and offers the valid values. `Record<Tone, string>` must list every tone, so adding a tone breaks the build until every map handles it. None of this costs anything at runtime.",
    hint: 'What happens today when someone adds a fifth tone?',
    explanation:
      'Literal unions turn a set of allowed strings into something the compiler enforces at every call site and every lookup table.',
  }),
  'children-and-composition': explain({
    slug: 'explain-reactnode-children',
    title: 'Explain it: typing children and render props',
    skills: ['react-rendering', 'generics'],
    prompt: 'In 2–3 sentences, explain how you type `children` and a `renderItem` prop on a real React component, and why `ReactNode` rather than `JSX.Element` for children.',
    rubric: [
      { id: 'reactnode', label: 'Says `children: ReactNode` accepts everything React can render: text, numbers, elements, arrays, null.' },
      { id: 'jsx-element', label: 'Says `JSX.Element` means exactly one element, so plain text or a list of children would not compile.' },
      { id: 'render-prop', label: 'Says a render prop is a typed function, for example `(item: T) => ReactNode`, so the callback gets a typed argument.' },
    ],
    solution:
      '`children: ReactNode` accepts anything React can render: text, numbers, elements, arrays and null. `JSX.Element` means exactly one element, so `<Card>Hello</Card>` would not compile. A render prop is a typed function, such as `renderItem: (item: T) => ReactNode`, so the caller gets a typed item.',
    hint: 'Is the string "Hello" a JSX.Element?',
    explanation:
      'Type slots by what the caller may pass in (ReactNode) and render props by the function they are, and the compiler checks both the layout and the data flowing into it.',
  }),
  'events-and-handlers': explain({
    slug: 'explain-unwrap-at-leaf',
    title: 'Explain it: pass values, not events',
    skills: ['higher-order-functions'],
    prompt: 'In 2–3 sentences, explain why a reusable input component should expose `onChange: (value: string) => void` instead of passing the DOM event up, and where the event type is still needed.',
    rubric: [
      { id: 'decouple', label: 'Says the parent then depends on a value, not on the DOM, so it is simpler to use, test and swap the input.' },
      { id: 'leaf', label: 'Says the leaf component types the DOM event (`ChangeEvent<HTMLInputElement>`) and reads `e.target.value` once.' },
      { id: 'contract', label: 'Says the prop type is the contract the parent codes against.' },
    ],
    solution:
      'The parent only wants the new text, so `onChange: (value: string) => void` keeps it free of DOM details: it is easy to call in a test and the input can change inside. The event type is still needed once, at the leaf: `(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value)`.',
    hint: 'What does the parent actually do with the event?',
    explanation:
      'Unwrapping at the leaf keeps DOM types in one place and gives every other component a plain, typed contract.',
  }),
  'generic-components': explain({
    slug: 'explain-generic-list',
    title: 'Explain it: what the T in List<T> buys',
    skills: ['generics'],
    prompt: 'In 2–3 sentences, explain how `List<T>` with `items: T[]` and `renderItem: (item: T) => ReactNode` keeps the row type, and what typing `items` as `any[]` would lose.',
    rubric: [
      { id: 'inferred', label: 'Says `T` is inferred from `items` at the call site, so `renderItem` receives that exact row type.' },
      { id: 'typos', label: 'Says a typo such as `u.emial` is then a compile error, while `any` lets it through and renders undefined.' },
      { id: 'erased', label: 'Says the generic costs nothing at runtime: types are erased.' },
    ],
    solution:
      "TypeScript infers `T` from `items` at each call site, so `renderItem` receives that row type: pass users and `u.emial` is a compile error. With `any[]` the typo compiles and renders undefined. The generic is erased when the code runs, so the safety costs nothing.",
    hint: 'Where does the compiler find out what T is?',
    explanation:
      'A type parameter used in two places links them: the rows going in and the rows handed to your callback are the same type.',
  }),
  'typed-hooks-logic': explain({
    slug: 'explain-logic-outside-hook',
    title: 'Explain it: a thin hook over typed logic',
    skills: ['functional-programming'],
    prompt: 'In 2–3 sentences, explain why this lesson puts pagination or toggle logic in a typed function and keeps the custom hook as a thin wrapper around it.',
    rubric: [
      { id: 'testable', label: 'Says the logic function can be tested with plain calls, without rendering a component.' },
      { id: 'types', label: 'Says its parameter and return types document the transitions (what goes in, what comes out).' },
      { id: 'thin-hook', label: 'Says the hook only holds the state and calls the logic, so React concerns stay in one small place.' },
    ],
    solution:
      'A function like `pageInfo(total, page, size)` is pure: same input, same output, so a test just calls it, with no rendering. Its types document every transition. The hook only keeps the state in `useState` and calls the logic, so React details stay in a few lines that rarely change.',
    hint: 'What would you need to test the logic if it lived inside the hook?',
    explanation:
      'Hooks are the glue between React and your logic. Keeping the logic outside them makes it reusable, typed at its boundary, and testable in isolation.',
  }),
  'typed-reducers': explain({
    slug: 'explain-exhaustive-never',
    title: 'Explain it: the never check',
    skills: ['discriminated-unions', 'reducers'],
    prompt: 'In 2–3 sentences, explain how a discriminated-union action type plus `const _exhaustive: never = action` in the `default` branch catches a case you forgot to handle.',
    rubric: [
      { id: 'narrow', label: 'Says each `case` narrows `action` to one member, so its payload is typed.' },
      { id: 'never', label: 'Says that once every member is handled, `action` is `never` in `default`; a new unhandled member is not assignable to `never`, so it is a compile error.' },
      { id: 'runtime', label: 'Notes the reducer still returns the state for unknown actions at runtime.' },
    ],
    solution:
      'Switching on `action.type` narrows `action` to one member per case, so each payload is typed. After every case, nothing is left, so in `default` the type is `never`. Add a member and forget its case: it reaches `default` and is not assignable to `never`, so the build fails. At runtime default still returns state.',
    hint: 'What is the type of `action` in `default` once every case is handled?',
    explanation:
      'The never assignment turns "did we handle every action?" from a code review question into a compiler error.',
  }),
  'api-data-types': explain({
    slug: 'explain-map-at-boundary',
    title: 'Explain it: map DTOs once',
    skills: ['data-transformation'],
    prompt: 'In 2–3 sentences, explain why the app maps the API DTO to a view model in one function at the fetch boundary instead of using the DTO in components.',
    rubric: [
      { id: 'server-shape', label: 'Says the DTO is shaped for the server (snake_case, nulls, envelopes), not for the UI.' },
      { id: 'once', label: 'Says decisions such as defaults for null are made once in the mapper instead of in every component.' },
      { id: 'change', label: 'Says a server change then touches one mapper, and components depend only on the view model type.' },
    ],
    solution:
      'The DTO is shaped for the server: snake_case, nullable fields, envelopes. One `toUserVM` decides once how to build the name and which avatar to use for null, so components never repeat `?? default`. When the API changes, only the mapper changes; components depend on the view model type alone.',
    hint: 'How many components would change if `avatar_url` were renamed?',
    explanation:
      'A mapper is a seam: one typed function where the outside world becomes your model.',
  }),
  'forms-typed': explain({
    slug: 'explain-keyof-errors',
    title: 'Explain it: errors keyed by the fields',
    skills: ['crud-validation', 'generics'],
    prompt: 'In 2–3 sentences, explain what typing a form\'s errors as `Partial<Record<keyof T, string>>` gives you over `Record<string, string>`.',
    rubric: [
      { id: 'keyof', label: 'Says `keyof T` limits the keys to real field names, so an error under a misspelt field is a compile error.' },
      { id: 'partial', label: 'Says `Partial` means only failing fields have an entry.' },
      { id: 'generic', label: 'Says the same generic type works for every form `T`.' },
    ],
    solution:
      "`Record<string, string>` accepts an error under 'emial', which no field ever shows. `keyof T` limits the keys to the form's real fields, so that typo fails to compile. `Partial` says only failing fields have an entry, and because it is generic, the same type fits every form you build next.",
    hint: 'Which field shows an error stored under the key "emial"?',
    explanation:
      'Deriving the error type from the values type means a renamed field updates every validator and error lookup at once.',
  }),
};

/** Items whose prompts say "Do not use `any` or `as`": the grader now enforces it. */
const FORBID = {
  'typing-props': ['button-or-link-props', 'badge-tone-record'],
  'children-and-composition': ['typed-children-props'],
  'events-and-handlers': ['typed-change-handlers'],
  'generic-components': ['generic-list-props', 'select-props-generic'],
  'typed-hooks-logic': ['typed-use-state-init'],
  'api-data-types': ['infer-from-validator', 'branded-ids'],
  'forms-typed': ['patch-dto-types', 'form-errors-type'],
};

/** Existing items that already retrieve an earlier course's idea: tagged, tiers unchanged. */
const TAG = {
  'warmup-bridge': {
    'quiz-narrow-by-tag': 'ts-basics/unions-narrowing/narrow-before-use',
    'shape-area': 'ts-apps/modeling/discriminated-unions',
    'find-by-id-generic': 'ts-apps/generics/generics-link-types',
    'output-reducer-fold': 'react-state/state-mechanics/reducers-describe-events',
    'cart-reducer-union': 'react-state/state-mechanics/immutable-state-updates',
    'quiz-why-generic-component': 'ts-apps/generics/generics-link-types',
    'describe-result': 'ts-basics/unions-narrowing/narrow-before-use',
  },
  'typing-props': { 'quiz-literal-union': 'ts-basics/unions-narrowing/unions-for-alternatives' },
  'events-and-handlers': { 'quiz-call-vs-pass': 'js-fundamentals/functions/pass-dont-call' },
  'generic-components': { 'quiz-two-type-params': 'ts-apps/generics/generics-link-types', 'quiz-generic-constraint': 'ts-apps/generics/constrain-with-keyof' },
  'typed-hooks-logic': { 'quiz-why-extract': 'functions-deep/applied-patterns/pure-core' },
  'typed-reducers': { 'quiz-narrowing': 'ts-apps/modeling/discriminated-unions', 'output-union-trace': 'react-state/state-mechanics/reducers-describe-events', 'quiz-union-vs-enum': 'ts-basics/unions-narrowing/unions-for-alternatives' },
  'api-data-types': { 'quiz-why-map': 'ts-apps/modeling/row-domain-dto', 'quiz-unknown-boundary': 'ts-apps/modeling/parse-untrusted-data' },
  'forms-typed': { 'quiz-generic-form-payoff': 'ts-apps/generics/generics-link-types' },
};

const OPENERS = {
  'typing-props': [
    retrieve('ts-basics/type-annotations/optional-is-not-nullable', compileQuiz({
      slug: 'compile-optional-count',
      title: 'An optional prop, used as if it were there',
      prompt: 'From course 6: will this component helper compile under `strict`?',
      code: code`
        interface BadgeProps { label: string; count?: number }
        export function badgeText({ label, count }: BadgeProps): string {
          return label + ' (' + count.toFixed(0) + ')';
        }
      `,
      answer: 18048,
      line: 3,
      choices: [
        { code: 18048, text: "Error: 'count' is possibly 'undefined'." },
        { code: 2339, text: "Error: Property 'toFixed' does not exist on type 'number'." },
        { code: 2322, text: "Error: Type 'number | undefined' is not assignable to 'string'." },
      ],
      skills: ['type-narrowing'],
      explanation:
        'An optional prop is `number | undefined` inside the component. Give it a default in the destructuring (`count = 0`) or branch on it, and the error goes away. This is why the lesson pairs every optional prop with a default.',
    })),
  ],
  'children-and-composition': [
    retrieve('react-fundamentals/components/compose-with-children', quiz({
      slug: 'quiz-retrieve-children-over-flags',
      title: 'Flags or children?',
      prompt: 'From course 12: a `Card` has grown props `showHeader`, `showFooter`, `footerButtons` and `headerIcon`. What is the usual fix?',
      options: [
        'Let callers pass the content: `children`, plus `header` and `footer` slots',
        'Group the flags into one `options` object so the prop list is shorter',
        'Split it into `CardWithHeader`, `CardWithFooter` and `CardWithBoth` components',
        'Keep the flags but give each a default, so most callers can leave them out',
      ],
      answer: 0,
      skills: ['react-rendering'],
      hints: ['Who knows what the footer should contain?'],
      explanation:
        'Composition hands the content to the caller: the card draws the frame and renders `children` and slots wherever they go. Grouping or defaulting flags keeps the same growth problem, and one component per combination multiplies it. This lesson types those slots.',
    })),
  ],
  'forms-typed': [
    retrieve('react-fundamentals/lists-and-state-concepts/controlled-inputs', quiz({
      slug: 'quiz-retrieve-controlled',
      title: 'What makes an input controlled?',
      prompt: 'From course 12: which input is controlled?',
      options: [
        '`<input value={email} onChange={(e) => setEmail(e.target.value)} />`',
        '`<input defaultValue={values.email} />`, read back with a ref on submit',
        '`<input name="email" />`, read from the FormData on submit',
        '`<input value={email} />` with no `onChange`, so the value cannot drift',
      ],
      answer: 0,
      skills: ['react-rendering'],
      hints: ['Where does the value shown on screen come from, and where do changes go?'],
      explanation:
        'A controlled input shows the value from state and sends every keystroke through `onChange` to update it. `defaultValue` and FormData leave the value in the DOM (uncontrolled), and `value` without `onChange` is read-only. This lesson types the state those inputs read.',
    })),
  ],
};

const RECAP = {
  'typing-props':
    '> **Retrieve from course 6.** An optional property `x?: T` may be absent, so it is `T | undefined` until you default or check it, and a literal union lists the only values allowed ([Interfaces and object types](/lesson/ts-basics/type-annotations/interfaces-and-object-types), [Union types](/lesson/ts-basics/unions-narrowing/union-types)). Here both become component props.',
  'children-and-composition':
    '> **Retrieve from course 12.** Compose with `children` and slots instead of growing flags ([Composition and children](/lesson/react-fundamentals/components/composition-and-children)). This lesson adds the types for those slots.',
  'generic-components':
    '> **Retrieve from course 7.** A type parameter used twice links an input to an output, and `extends` constrains what it accepts ([Generic functions](/lesson/ts-apps/generics/generic-functions)). Components use the same mechanism for rows and callbacks.',
  'typed-hooks-logic':
    '> **Retrieve from course 3.** Pure functions (same input, same output, no side effects) are the easy part to test ([Pure functions](/lesson/functions-deep/applied-patterns/pure-functions)). Here the hook stays thin and the logic stays pure and typed.',
  'typed-reducers':
    '> **Retrieve from courses 7 and 13.** A discriminant field lets the compiler narrow each variant ([Discriminated unions](/lesson/ts-apps/modeling/discriminated-unions)), and a reducer turns an event into the next state ([Thinking in reducers](/lesson/react-state/state-mechanics/reducers)). This lesson types the actions.',
  'api-data-types':
    '> **Retrieve from course 7.** Rows, DTOs and domain types are separate types mapped field by field, and data you did not create is `unknown` until a check proves its shape ([API types](/lesson/ts-apps/modeling/api-types), [Runtime validation](/lesson/ts-apps/modeling/runtime-validation)). Here the mapper feeds components.',
  'forms-typed':
    '> **Retrieve from course 12.** A controlled input shows state and reports every change through `onChange` ([Controlled forms](/lesson/react-fundamentals/lists-and-state-concepts/controlled-forms-logic)). This lesson types that state for any form.',
};

const freezeDeep = 'const deepFreeze = (o) => { if (o && typeof o === \'object\') { Object.freeze(o); Object.values(o).forEach(deepFreeze); } return o; };\n';
const EXTRA_TESTS = {
  'generic-components/sort-by-accessor': [
    { name: 'frozen input: sorts a copy; ties keep input order in both directions', code: "const xs = Object.freeze([{ k: 2, tag: 'a' }, { k: 1, tag: 'b' }, { k: 2, tag: 'c' }]);\nassert.deepStrictEqual(mod.sortBy(xs, (x) => x.k, 'asc').map((x) => x.tag), ['b', 'a', 'c']);\nassert.deepStrictEqual(mod.sortBy(xs, (x) => x.k, 'desc').map((x) => x.tag), ['a', 'c', 'b']);\nassert.notStrictEqual(mod.sortBy(xs, (x) => x.k, 'asc'), xs);" },
  ],
  'typed-hooks-logic/make-toggle-logic': [
    { name: 'each transition returns a new logic object; the original is unchanged', code: "const t = Object.freeze(mod.makeToggleLogic(true));\nconst u = t.toggle();\nassert.notStrictEqual(u, t);\nassert.equal(t.on, true, 'the original stays on');\nassert.equal(u.on, false);\nassert.equal(t.setOff().on, false);\nassert.equal(t.on, true);" },
  ],
  'typed-hooks-logic/selection-logic': [
    { name: 'frozen selections: toggle and clear build new arrays', code: "const s0 = mod.makeSelection(Object.freeze(['a']));\nconst s1 = s0.toggle('b');\nassert.deepStrictEqual(s1.selected, ['a', 'b']);\nassert.deepStrictEqual(s1.toggle('a').selected, ['b']);\nassert.deepStrictEqual(s0.selected, ['a'], 'the original selection is unchanged');\nassert.notStrictEqual(s1.selected, s0.selected);" },
  ],
  'typed-reducers/todo-reducer-core': [
    { name: 'frozen state: every action copies instead of writing', code: freezeDeep + "const s = deepFreeze([{ id: 1, text: 'a', done: true }, { id: 2, text: 'b', done: false }]);\nassert.deepStrictEqual(mod.todoReducer(s, { type: 'add', id: 3, text: 'c' }).length, 3);\nassert.deepStrictEqual(mod.todoReducer(s, { type: 'toggle', id: 2 })[1], { id: 2, text: 'b', done: true });\nassert.deepStrictEqual(mod.todoReducer(s, { type: 'remove', id: 1 }), [{ id: 2, text: 'b', done: false }]);\nassert.deepStrictEqual(mod.todoReducer(s, { type: 'clearCompleted' }), [{ id: 2, text: 'b', done: false }]);\nassert.strictEqual(mod.todoReducer(s, { type: 'rotate' }), s, 'unknown actions return the same state');" },
  ],
  'typed-reducers/with-history-challenge': [
    { name: 'frozen history: undo, redo and edits copy the arrays', code: freezeDeep + "const counter = (s, a) => (a.type === 'inc' ? s + 1 : s);\nconst r = mod.withHistory(counter);\nconst h = deepFreeze({ past: [0], present: 1, future: [2] });\nassert.deepStrictEqual(r(h, { type: 'inc' }), { past: [0, 1], present: 2, future: [] });\nassert.deepStrictEqual(r(h, { type: 'undo' }), { past: [], present: 0, future: [1, 2] });\nassert.deepStrictEqual(r(h, { type: 'redo' }), { past: [0, 1], present: 2, future: [] });" },
  ],
  'api-data-types/infer-from-validator': [
    { name: 'checks run in order: a bad id is reported before a missing name', code: "assert.throws(() => mod.parseUser({ id: 'x' }), /id must be a number/);\nassert.throws(() => mod.parseUser({}), /id must be a number/);" },
  ],
  'forms-typed/form-errors-type': [
    { name: 'the limits are inclusive: 8 characters and age 13 pass', code: "assert.deepStrictEqual(mod.validateSignup({ email: 'a@b', password: '12345678', age: 13 }), {});\nassert.deepStrictEqual(mod.validateSignup({ email: 'a@b', password: '1234567', age: 12 }), { password: 'At least 8 characters', age: 'You must be 13 or older' });" },
  ],
  'forms-typed/form-reducer': [
    { name: 'frozen state: change, blur and setErrors copy instead of writing', code: freezeDeep + "const s = deepFreeze({ values: { a: '' }, errors: { a: 'Required', b: 'Bad' }, touched: {} });\nassert.deepStrictEqual(mod.formReducer(s, { type: 'change', field: 'a', value: 'x' }), { values: { a: 'x' }, errors: { b: 'Bad' }, touched: {} });\nassert.deepStrictEqual(mod.formReducer(s, { type: 'blur', field: 'a' }).touched, { a: true });\nconst initial = deepFreeze({ a: 'start' });\nconst reset = mod.formReducer(s, { type: 'reset', initial });\nassert.deepStrictEqual(reset, { values: { a: 'start' }, errors: {}, touched: {} });\nassert.notStrictEqual(reset.values, initial, 'reset copies the initial values');" },
  ],
  'forms-typed/signup-form-component': [
    { name: 'exactly 8 password characters is enough; 7 is not', code: "rtl.render(React.createElement(mod.SignupForm, { onSubmit: () => {} }));\nconst button = rtl.screen.getByRole('button', { name: 'Create account' });\nrtl.fireEvent.change(rtl.screen.getByLabelText('Email'), { target: { value: 'a@b.co' } });\nrtl.fireEvent.change(rtl.screen.getByLabelText('Password'), { target: { value: '1234567' } });\nassert.equal(button.disabled, true, '7 characters is too short');\nrtl.fireEvent.change(rtl.screen.getByLabelText('Password'), { target: { value: '12345678' } });\nassert.equal(button.disabled, false, 'exactly 8 characters is enough');" },
  ],
  'systems-view/parse-user': [
    { name: 'checks run in order: a bad id wins over a bad name', code: "assert.deepStrictEqual(mod.parseUser({ id: 'x', name: 7 }), { ok: false, error: 'bad id' });\nassert.deepStrictEqual(mod.parseUser({ name: 'Ada' }), { ok: false, error: 'bad id' });" },
  ],
};

export function applyR2(course) {
  const used = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    if (RECAP[l.id]) { l.explanation = `${RECAP[l.id]}\n${l.explanation}`; used.add(`r:${l.id}`); }
    for (const [slug, idea] of Object.entries(TAG[l.id] ?? {})) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex) throw new Error(`react-ts r2: no exercise ${l.id}/${slug} to tag`);
      ex.retrieves = idea;
    }
    if (TAG[l.id]) used.add(`g:${l.id}`);
    for (const slug of FORBID[l.id] ?? []) {
      const i = l.exercises.findIndex((e) => e.id === slug);
      if (i < 0) throw new Error(`react-ts r2: no exercise ${l.id}/${slug} for forbid`);
      l.exercises[i] = withRules(l.exercises[i], { forbid: ['any', 'as'] });
    }
    if (FORBID[l.id]) used.add(`f:${l.id}`);
    for (const ex of l.exercises) {
      const extra = EXTRA_TESTS[`${l.id}/${ex.id}`];
      if (extra) { ex.tests = [...ex.tests, ...extra]; used.add(`t:${l.id}/${ex.id}`); }
    }
    if (OPENERS[l.id]) { l.exercises = [...OPENERS[l.id], ...l.exercises]; used.add(`o:${l.id}`); }
    if (EXPLAIN[l.id]) { l.exercises = [...l.exercises, EXPLAIN[l.id]]; used.add(`e:${l.id}`); }
  }
  const expected = [
    ...Object.keys(RECAP).map((k) => `r:${k}`), ...Object.keys(TAG).map((k) => `g:${k}`), ...Object.keys(FORBID).map((k) => `f:${k}`),
    ...Object.keys(EXTRA_TESTS).map((k) => `t:${k}`), ...Object.keys(OPENERS).map((k) => `o:${k}`), ...Object.keys(EXPLAIN).map((k) => `e:${k}`),
  ];
  const missing = expected.filter((k) => !used.has(k));
  if (missing.length) throw new Error(`react-ts r2: unknown targets ${missing.join(', ')}`);
  return course;
}
