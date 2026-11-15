import { lesson, quiz, outputEx, variants, code } from '../_lib.mjs';
import { tsFnEx, tsCodeEx, tsPureFnEx, TS_CONVENTION } from './_shared.mjs';

export default lesson(
  'typed-reducers',
  'Discriminated-Union Reducers & Exhaustiveness',
  `
${TS_CONVENTION}

## Actions as a discriminated union

Type the WHOLE action vocabulary as one union; \`type\` is the discriminant:

\`\`\`ts
type TodoAction =
  | { type: 'add'; text: string }
  | { type: 'toggle'; id: number }
  | { type: 'remove'; id: number }
  | { type: 'clearCompleted' };

function todoReducer(state: Todo[], action: TodoAction): Todo[] {
  switch (action.type) {
    case 'add':    return [...state, { id: nextId(state), text: action.text, done: false }];
    case 'toggle': return state.map(t => t.id === action.id ? { ...t, done: !t.done } : t);
    case 'remove': return state.filter(t => t.id !== action.id);
    case 'clearCompleted': return state.filter(t => !t.done);
  }
}
\`\`\`

Inside \`case 'add'\`, TypeScript has NARROWED the action: \`action.text\` exists, \`action.id\` does not — touching the wrong payload is a compile error. That is the whole payoff of the union: every case sees exactly its own payload.

### Exhaustiveness

With a typed union, a switch that handles every member needs no default — and you can make the compiler ENFORCE completeness:

\`\`\`ts
default: {
  const _exhaustive: never = action;   // if a new action type is added and unhandled,
  return state;                        // this line stops compiling
}
\`\`\`

\`never\` is the type with no values. If all cases are handled, \`action\` in the default is \`never\` and the assignment compiles; add a fifth action without a case, and \`action\` still has that type there — compile error at the reducer, not a bug report from production.

### Common mistakes

- \`action: { type: string; payload?: any }\` — the "flexible" shape that checks nothing.
- Payloads carrying the computed next state instead of event facts.
- Forgetting that at RUNTIME an unknown action can still arrive (from a typo in JS, a replay log): return state, don't throw.
`,
  [
    quiz({
      slug: 'quiz-narrowing',
      prompt: "Inside `case 'add':` of a reducer over the union above, what is the type of `action`?",
      options: [
        'The full TodoAction union',
        "Exactly `{ type: 'add'; text: string }`, narrowed by the switch",
        '`{ type: string }`',
        '`any` — switch disables checking',
      ],
      answer: 1,
      explanation:
        'Checking the discriminant (`action.type`) narrows the union to the matching member: within the case, `action.text` is a string and `action.id` does not exist. This is what makes typed reducers pleasant: each case is statically guaranteed its own payload.',
    }),
    quiz({
      slug: 'quiz-never-trick',
      prompt: 'What does `const _x: never = action;` in the default arm of a reducer switch accomplish?',
      options: [
        'It throws on unknown actions at runtime, so tests can catch every missing case',
        'A new action without a case makes this assignment a type error',
        'It removes the need for a return',
        'It improves switch performance',
      ],
      answer: 1,
      explanation:
        'If every union member has a case, control only reaches default when `action` is `never` — the assignment type-checks. Add `{ type: "archive" }` to the union without a case and `action` is that member in default: assignment fails to compile, pointing AT the reducer that needs updating. Runtime behavior is unchanged.',
    }),
    outputEx({
      slug: 'output-union-trace',
      title: 'Predict the output: a typed action log',
      language: 'ts',
      code: code`
        type Action =
          | { type: 'deposit'; amount: number }
          | { type: 'withdraw'; amount: number }
          | { type: 'freeze' };

        interface Account { balance: number; frozen: boolean }

        function reducer(state: Account, action: Action): Account {
          if (state.frozen && action.type !== 'freeze') return state;
          switch (action.type) {
            case 'deposit': return { ...state, balance: state.balance + action.amount };
            case 'withdraw': return { ...state, balance: state.balance - action.amount };
            case 'freeze': return { ...state, frozen: !state.frozen };
          }
        }

        let s: Account = { balance: 100, frozen: false };
        const log: Action[] = [
          { type: 'deposit', amount: 50 },
          { type: 'freeze' },
          { type: 'withdraw', amount: 30 },
          { type: 'freeze' },
          { type: 'withdraw', amount: 30 },
        ];
        for (const a of log) s = reducer(s, a);
        console.log(s.balance, s.frozen);
      `,
      difficulty: 2,
      hints: ['The guard clause swallows actions while frozen — except freeze itself.'],
      explanation:
        '120 false. Deposit → 150, freeze on, the first withdraw is SWALLOWED by the guard (frozen accounts ignore money actions), freeze off, the second withdraw lands → 120. A guard clause before the switch is a legitimate reducer shape for cross-cutting rules.',
    }),
    tsFnEx({
      slug: 'todo-reducer-core',
      title: 'The todo reducer, all actions',
      prompt: code`
        Export \`todoReducer(state, action)\` over \`Todo = { id: number; text: string; done: boolean }\` and
        \`\`\`ts
        type TodoAction =
          | { type: 'add'; id: number; text: string }      // append { id, text, done: false }
          | { type: 'toggle'; id: number }                 // flip done on the match
          | { type: 'remove'; id: number }                 // drop the match
          | { type: 'clearCompleted' };                    // drop all done todos
        \`\`\`
        Unknown action types (possible at runtime!) return state unchanged. No mutation.
      `,
      fn: 'todoReducer',
      cases: [
        {
          args: [[], { type: 'add', id: 1, text: 'ship' }],
          expect: [{ id: 1, text: 'ship', done: false }],
        },
        {
          args: [[{ id: 1, text: 'a', done: false }], { type: 'toggle', id: 1 }],
          expect: [{ id: 1, text: 'a', done: true }],
        },
        {
          args: [[{ id: 1, text: 'a', done: false }, { id: 2, text: 'b', done: true }], { type: 'remove', id: 1 }],
          expect: [{ id: 2, text: 'b', done: true }],
        },
        {
          args: [[{ id: 1, text: 'a', done: true }, { id: 2, text: 'b', done: false }], { type: 'clearCompleted' }],
          expect: [{ id: 2, text: 'b', done: false }],
        },
        {
          args: [[{ id: 1, text: 'a', done: false }], { type: 'rotate' }],
          expect: [{ id: 1, text: 'a', done: false }],
        },
      ],
      difficulty: 2,
      starter: code`
        interface Todo { id: number; text: string; done: boolean }

        type TodoAction =
          | { type: 'add'; id: number; text: string }
          | { type: 'toggle'; id: number }
          | { type: 'remove'; id: number }
          | { type: 'clearCompleted' };

        export function todoReducer(state: Todo[], action: TodoAction): Todo[] {
          switch (action.type) {
            // your cases here
            default:
              return state;
          }
        }
      `,
      solution: code`
        interface Todo { id: number; text: string; done: boolean }

        type TodoAction =
          | { type: 'add'; id: number; text: string }
          | { type: 'toggle'; id: number }
          | { type: 'remove'; id: number }
          | { type: 'clearCompleted' };

        export function todoReducer(state: Todo[], action: TodoAction): Todo[] {
          switch (action.type) {
            case 'add':
              return [...state, { id: action.id, text: action.text, done: false }];
            case 'toggle':
              return state.map((t) => (t.id === action.id ? { ...t, done: !t.done } : t));
            case 'remove':
              return state.filter((t) => t.id !== action.id);
            case 'clearCompleted':
              return state.filter((t) => !t.done);
            default:
              return state;
          }
        }
      `,
      hints: [
        'Each case is one immutable-catalog move: append, map+spread, filter, filter.',
        'The default handles runtime strays the type system cannot see.',
      ],
      explanation:
        'The four cases are the four immutable moves from the state course, now with payloads the compiler verified per-case. The default looks redundant under the union type — but at runtime JS callers, replay logs, or devtools can deliver anything, so the pass-through stays.',
    }),
    ...variants(
      [
        {
          slug: 'creator-add',
          fn: 'add',
          sig: "add(id: number, text: string): { type: 'add'; id: number; text: string }",
          cases: [
            { args: [1, 'ship it'], expect: { type: 'add', id: 1, text: 'ship it' } },
            { args: [2, ''], expect: { type: 'add', id: 2, text: '' } },
          ],
          sol: "export function add(id: number, text: string) {\n  return { type: 'add' as const, id, text };\n}",
          hint: "Return the literal; 'as const' keeps the type as the literal 'add', not string.",
          why: "Without `as const`, TypeScript infers `type: string` and the action no longer matches the union member. `'add' as const` pins the literal type — the single most common friction point when typing action creators.",
        },
        {
          slug: 'creator-toggle',
          fn: 'toggle',
          sig: "toggle(id: number): { type: 'toggle'; id: number }",
          cases: [
            { args: [7], expect: { type: 'toggle', id: 7 } },
            { args: [0], expect: { type: 'toggle', id: 0 } },
          ],
          sol: "export function toggle(id: number) {\n  return { type: 'toggle' as const, id };\n}",
          hint: 'One payload field plus the as-const type tag.',
          why: 'Creators give every dispatch site the compiler’s protection: `dispatch(toggle("7"))` fails because id must be a number. The creator is also the one place to change if the payload grows.',
        },
        {
          slug: 'creator-clear',
          fn: 'clearCompleted',
          sig: "clearCompleted(): { type: 'clearCompleted' }",
          cases: [{ args: [], expect: { type: 'clearCompleted' } }],
          sol: "export function clearCompleted() {\n  return { type: 'clearCompleted' as const };\n}",
          hint: 'No payload — just the tagged object.',
          why: 'Payload-free actions still earn creators for uniformity: every dispatch in the codebase reads `dispatch(someCreator(...))`, greppable and typo-proof.',
        },
      ],
      (p) =>
        tsFnEx({
          slug: p.slug,
          title: `Typed action creator: ${p.fn}`,
          prompt: `Export the action creator \`${p.sig}\`. It returns exactly that object.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 1,
          starter: `export function ${p.fn}(/* ... */) {\n  // return the action object\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    tsPureFnEx({
      slug: 'form-reducer-union',
      title: 'Settings reducer with mixed payloads',
      prompt: code`
        Export \`settingsReducer(state, action)\` over \`Settings = { theme: string; fontSize: number; labels: string[] }\` and the union:
        \`\`\`ts
        type SettingsAction =
          | { type: 'setTheme'; theme: string }
          | { type: 'bumpFont'; by: number }               // fontSize + by, clamped into [10, 32]
          | { type: 'addLabel'; label: string }            // append unless already present
          | { type: 'reset' };                             // { theme: 'light', fontSize: 16, labels: [] }
        \`\`\`
        Unknown → state unchanged. No mutation.
      `,
      fn: 'settingsReducer',
      cases: [
        {
          args: [{ theme: 'light', fontSize: 16, labels: [] }, { type: 'setTheme', theme: 'dark' }],
          expect: { theme: 'dark', fontSize: 16, labels: [] },
          freshRef: 0,
        },
        {
          args: [{ theme: 'light', fontSize: 30, labels: [] }, { type: 'bumpFont', by: 6 }],
          expect: { theme: 'light', fontSize: 32, labels: [] },
        },
        {
          args: [{ theme: 'light', fontSize: 12, labels: [] }, { type: 'bumpFont', by: -6 }],
          expect: { theme: 'light', fontSize: 10, labels: [] },
        },
        {
          args: [{ theme: 'light', fontSize: 16, labels: ['a'] }, { type: 'addLabel', label: 'b' }],
          expect: { theme: 'light', fontSize: 16, labels: ['a', 'b'] },
        },
        {
          args: [{ theme: 'light', fontSize: 16, labels: ['a'] }, { type: 'addLabel', label: 'a' }],
          expect: { theme: 'light', fontSize: 16, labels: ['a'] },
        },
        {
          args: [{ theme: 'dark', fontSize: 20, labels: ['x'] }, { type: 'reset' }],
          expect: { theme: 'light', fontSize: 16, labels: [] },
        },
        {
          args: [{ theme: 'dark', fontSize: 20, labels: [] }, { type: 'explode' }],
          expect: { theme: 'dark', fontSize: 20, labels: [] },
        },
      ],
      difficulty: 2,
      starter: code`
        interface Settings { theme: string; fontSize: number; labels: string[] }

        type SettingsAction =
          | { type: 'setTheme'; theme: string }
          | { type: 'bumpFont'; by: number }
          | { type: 'addLabel'; label: string }
          | { type: 'reset' };

        export function settingsReducer(state: Settings, action: SettingsAction): Settings {
          // your code here
        }
      `,
      solution: code`
        interface Settings { theme: string; fontSize: number; labels: string[] }

        type SettingsAction =
          | { type: 'setTheme'; theme: string }
          | { type: 'bumpFont'; by: number }
          | { type: 'addLabel'; label: string }
          | { type: 'reset' };

        export function settingsReducer(state: Settings, action: SettingsAction): Settings {
          switch (action.type) {
            case 'setTheme':
              return { ...state, theme: action.theme };
            case 'bumpFont':
              return { ...state, fontSize: Math.min(32, Math.max(10, state.fontSize + action.by)) };
            case 'addLabel':
              return state.labels.includes(action.label)
                ? state
                : { ...state, labels: [...state.labels, action.label] };
            case 'reset':
              return { theme: 'light', fontSize: 16, labels: [] };
            default:
              return state;
          }
        }
      `,
      hints: [
        'Four cases, each a spread with one changed field (reset returns the literal).',
        'bumpFont clamps with Math.min/Math.max; addLabel may return state AS-IS when duplicate.',
      ],
      explanation:
        'Each union member carries a differently-shaped payload (string, number, string, none) and narrowing hands each case exactly its own. The duplicate-label case returning `state` unchanged is the bail-out convention again — no change, same reference, no re-render.',
    }),
    tsFnEx({
      slug: 'fetch-reducer-ts',
      title: 'The fetch union, now typed',
      prompt: code`
        Type the fetch lifecycle from the state course properly. State union:
        \`FetchState<T> = { status: 'idle' } | { status: 'loading' } | { status: 'success'; data: T } | { status: 'error'; error: string }\`
        Action union: \`{ type: 'request' } | { type: 'success'; data: T } | { type: 'failure'; error: string } | { type: 'reset' }\`.
        Export \`fetchReducer(state, action)\` — each case returns a COMPLETE new state; unknown types return state.
      `,
      fn: 'fetchReducer',
      cases: [
        { args: [{ status: 'idle' }, { type: 'request' }], expect: { status: 'loading' } },
        { args: [{ status: 'loading' }, { type: 'success', data: [1] }], expect: { status: 'success', data: [1] } },
        { args: [{ status: 'loading' }, { type: 'failure', error: '500' }], expect: { status: 'error', error: '500' } },
        { args: [{ status: 'error', error: 'x' }, { type: 'request' }], expect: { status: 'loading' } },
        { args: [{ status: 'success', data: [1] }, { type: 'reset' }], expect: { status: 'idle' } },
        { args: [{ status: 'idle' }, { type: 'wat' }], expect: { status: 'idle' } },
      ],
      difficulty: 2,
      starter: code`
        type FetchState<T> =
          | { status: 'idle' }
          | { status: 'loading' }
          | { status: 'success'; data: T }
          | { status: 'error'; error: string };

        type FetchAction<T> =
          | { type: 'request' }
          | { type: 'success'; data: T }
          | { type: 'failure'; error: string }
          | { type: 'reset' };

        export function fetchReducer<T>(state: FetchState<T>, action: FetchAction<T>): FetchState<T> {
          // your code here
        }
      `,
      solution: code`
        type FetchState<T> =
          | { status: 'idle' }
          | { status: 'loading' }
          | { status: 'success'; data: T }
          | { status: 'error'; error: string };

        type FetchAction<T> =
          | { type: 'request' }
          | { type: 'success'; data: T }
          | { type: 'failure'; error: string }
          | { type: 'reset' };

        export function fetchReducer<T>(state: FetchState<T>, action: FetchAction<T>): FetchState<T> {
          switch (action.type) {
            case 'request': return { status: 'loading' };
            case 'success': return { status: 'success', data: action.data };
            case 'failure': return { status: 'error', error: action.error };
            case 'reset': return { status: 'idle' };
            default: return state;
          }
        }
      `,
      hints: ['Same four cases as the JS version — the types now FORBID a success state without data.'],
      explanation:
        'Two discriminated unions working together: the STATE union makes illegal UI states unrepresentable, the ACTION union makes illegal transitions unwritable, and the generic `T` threads the payload type end to end — `fetchReducer<User[]>` guarantees `state.data` is `User[]` inside the success branch.',
    }),
    tsPureFnEx({
      slug: 'filters-reducer',
      title: 'Search-filters reducer',
      prompt: code`
        Export \`filtersReducer(state, action)\` over \`Filters = { query: string; categories: string[]; maxPrice: number | null }\`:
        \`\`\`ts
        type FilterAction =
          | { type: 'setQuery'; query: string }
          | { type: 'toggleCategory'; category: string }   // in → out, out → in (append at end)
          | { type: 'setMaxPrice'; maxPrice: number | null }
          | { type: 'clearAll' };                          // { query: '', categories: [], maxPrice: null }
        \`\`\`
        Unknown → state unchanged. No mutation.
      `,
      fn: 'filtersReducer',
      cases: [
        {
          args: [{ query: '', categories: [], maxPrice: null }, { type: 'setQuery', query: 'shoes' }],
          expect: { query: 'shoes', categories: [], maxPrice: null },
          freshRef: 0,
        },
        {
          args: [{ query: '', categories: ['a'], maxPrice: null }, { type: 'toggleCategory', category: 'b' }],
          expect: { query: '', categories: ['a', 'b'], maxPrice: null },
        },
        {
          args: [{ query: '', categories: ['a', 'b'], maxPrice: null }, { type: 'toggleCategory', category: 'a' }],
          expect: { query: '', categories: ['b'], maxPrice: null },
        },
        {
          args: [{ query: '', categories: [], maxPrice: 50 }, { type: 'setMaxPrice', maxPrice: null }],
          expect: { query: '', categories: [], maxPrice: null },
        },
        {
          args: [{ query: 'x', categories: ['a'], maxPrice: 9 }, { type: 'clearAll' }],
          expect: { query: '', categories: [], maxPrice: null },
        },
        {
          args: [{ query: 'x', categories: [], maxPrice: null }, { type: 'zap' }],
          expect: { query: 'x', categories: [], maxPrice: null },
        },
      ],
      difficulty: 2,
      starter: code`
        interface Filters { query: string; categories: string[]; maxPrice: number | null }

        type FilterAction =
          | { type: 'setQuery'; query: string }
          | { type: 'toggleCategory'; category: string }
          | { type: 'setMaxPrice'; maxPrice: number | null }
          | { type: 'clearAll' };

        export function filtersReducer(state: Filters, action: FilterAction): Filters {
          // your code here
        }
      `,
      solution: code`
        interface Filters { query: string; categories: string[]; maxPrice: number | null }

        type FilterAction =
          | { type: 'setQuery'; query: string }
          | { type: 'toggleCategory'; category: string }
          | { type: 'setMaxPrice'; maxPrice: number | null }
          | { type: 'clearAll' };

        export function filtersReducer(state: Filters, action: FilterAction): Filters {
          switch (action.type) {
            case 'setQuery':
              return { ...state, query: action.query };
            case 'toggleCategory':
              return {
                ...state,
                categories: state.categories.includes(action.category)
                  ? state.categories.filter((c) => c !== action.category)
                  : [...state.categories, action.category],
              };
            case 'setMaxPrice':
              return { ...state, maxPrice: action.maxPrice };
            case 'clearAll':
              return { query: '', categories: [], maxPrice: null };
            default:
              return state;
          }
        }
      `,
      hints: [
        'toggleCategory is the toggleTag pattern inside a case.',
        '`maxPrice: number | null` — null IS the "no limit" value, carried in the action itself.',
      ],
      explanation:
        'Filter panels are reducers in the wild: four related transitions over one object. Note `setMaxPrice` carrying `number | null` — the action type admits "clear the limit" explicitly rather than using a magic -1. The nullable field in the STATE type forces every consumer to handle the no-limit case.',
    }),
    outputEx({
      slug: 'output-as-const',
      title: 'Predict the output: why `as const` matters',
      language: 'ts',
      code: code`
        function plain() {
          return { type: 'add' };          // inferred: { type: string }
        }
        function pinned() {
          return { type: 'add' as const }; // inferred: { type: 'add' }
        }
        // runtime: identical objects — the difference is compile-time only
        console.log(plain().type === pinned().type);
        console.log(JSON.stringify(plain()) === JSON.stringify(pinned()));
      `,
      difficulty: 1,
      hints: ['as const changes the TYPE, never the VALUE.'],
      explanation:
        'true, true — at runtime the objects are identical; `as const` is purely a compile-time instruction ("infer the literal type, not string"). The lesson: type-level tools shape what COMPILES, and leave zero trace in behavior — which is also why the grader must test behavior.',
    }),
    quiz({
      slug: 'quiz-action-constraint',
      prompt: 'withHistory is typed `<S, A extends { type: string }>`. What does the constraint on A buy?',
      options: [
        'It makes actions serializable',
        'The wrapper can read `action.type`, and A keeps each reducer\'s full union',
        'It forbids extra fields on actions',
        'It is required for switch statements over action types in any typed reducer at all',
      ],
      answer: 1,
      explanation:
        'The wrapper only needs ONE guarantee about foreign actions — they have a `type` string it can inspect. `extends` grants that read while A remains the inner reducer’s precise union (so delegation stays fully typed). Minimal constraints, maximal reuse: the generic design principle in one signature.',
    }),
    quiz({
      slug: 'quiz-payload-shape',
      prompt: 'Which payload for a "rename todo" action is best typed?',
      options: [
        "`{ type: 'rename'; todo: Todo }` — the whole updated todo",
        "`{ type: 'rename'; id: number; text: string }` — identity plus the new fact",
        "`{ type: 'rename'; nextState: Todo[] }`",
        "`{ type: 'rename'; payload: any }`",
      ],
      answer: 1,
      explanation:
        'Minimal facts: WHICH todo (id) and WHAT changed (text). Shipping the whole todo invites stale copies overwriting concurrent changes; shipping the next state moves reducer logic to the dispatcher; `any` turns off the type system you came here for.',
    }),
    tsPureFnEx({
      slug: 'notifications-reducer',
      title: 'Notifications reducer',
      prompt: code`
        Export \`notifReducer(state, action)\` over \`Notif = { id: number; text: string; read: boolean }\` arrays:
        \`\`\`ts
        type NotifAction =
          | { type: 'push'; id: number; text: string }   // prepend { id, text, read: false }, keep at most 5 (drop oldest from the END)
          | { type: 'markRead'; id: number }
          | { type: 'markAllRead' }
          | { type: 'dismiss'; id: number };
        \`\`\`
        Unknown → state unchanged. No mutation.
      `,
      fn: 'notifReducer',
      cases: [
        {
          args: [[{ id: 1, text: 'a', read: false }], { type: 'push', id: 2, text: 'b' }],
          expect: [{ id: 2, text: 'b', read: false }, { id: 1, text: 'a', read: false }],
          freshRef: 0,
        },
        {
          args: [
            [
              { id: 5, text: 'e', read: false }, { id: 4, text: 'd', read: false },
              { id: 3, text: 'c', read: false }, { id: 2, text: 'b', read: false },
              { id: 1, text: 'a', read: false },
            ],
            { type: 'push', id: 6, text: 'f' },
          ],
          expect: [
            { id: 6, text: 'f', read: false }, { id: 5, text: 'e', read: false },
            { id: 4, text: 'd', read: false }, { id: 3, text: 'c', read: false },
            { id: 2, text: 'b', read: false },
          ],
        },
        {
          args: [[{ id: 1, text: 'a', read: false }], { type: 'markRead', id: 1 }],
          expect: [{ id: 1, text: 'a', read: true }],
        },
        {
          args: [[{ id: 1, text: 'a', read: false }, { id: 2, text: 'b', read: false }], { type: 'markAllRead' }],
          expect: [{ id: 1, text: 'a', read: true }, { id: 2, text: 'b', read: true }],
        },
        {
          args: [[{ id: 1, text: 'a', read: true }], { type: 'dismiss', id: 1 }],
          expect: [],
        },
        {
          args: [[{ id: 1, text: 'a', read: false }], { type: 'shake' }],
          expect: [{ id: 1, text: 'a', read: false }],
        },
      ],
      difficulty: 2,
      starter: code`
        interface Notif { id: number; text: string; read: boolean }

        type NotifAction =
          | { type: 'push'; id: number; text: string }
          | { type: 'markRead'; id: number }
          | { type: 'markAllRead' }
          | { type: 'dismiss'; id: number };

        export function notifReducer(state: Notif[], action: NotifAction): Notif[] {
          // your code here
        }
      `,
      solution: code`
        interface Notif { id: number; text: string; read: boolean }

        type NotifAction =
          | { type: 'push'; id: number; text: string }
          | { type: 'markRead'; id: number }
          | { type: 'markAllRead' }
          | { type: 'dismiss'; id: number };

        export function notifReducer(state: Notif[], action: NotifAction): Notif[] {
          switch (action.type) {
            case 'push':
              return [{ id: action.id, text: action.text, read: false }, ...state].slice(0, 5);
            case 'markRead':
              return state.map((n) => (n.id === action.id ? { ...n, read: true } : n));
            case 'markAllRead':
              return state.map((n) => ({ ...n, read: true }));
            case 'dismiss':
              return state.filter((n) => n.id !== action.id);
            default:
              return state;
          }
        }
      `,
      hints: [
        'push = prepend + slice(0, 5) — the bounded-list updater from course 13.',
        'markAllRead maps unconditionally; markRead maps with a ternary.',
      ],
      explanation:
        'A notification tray is a bounded newest-first list with per-item and bulk transitions — all four moves already in your catalog, now selected by a typed union. The cap INSIDE the reducer means no component can grow the tray unboundedly.',
    }),
    tsFnEx({
      slug: 'creator-with-meta',
      title: 'Creator computing payload fields',
      prompt: code`
        Export \`pushNotif(id: number, text: string)\` returning \`{ type: 'push', id, text: trimmed, truncated: boolean }\`
        where trimmed is \`text.trim()\` cut to 80 characters max, and truncated says whether cutting happened
        (compare AFTER trimming).
      `,
      fn: 'pushNotif',
      cases: [
        { args: [1, '  hello  '], expect: { type: 'push', id: 1, text: 'hello', truncated: false } },
        {
          args: [2, 'x'.repeat(100)],
          expect: { type: 'push', id: 2, text: 'x'.repeat(80), truncated: true },
        },
        { args: [7, '  ' + 'a'.repeat(80) + '  '], expect: {"type":"push","id":7,"text":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","truncated":false}, label: "exactly 80 after trimming is not truncated" },
        { args: [8, 'b'.repeat(81)], expect: {"type":"push","id":8,"text":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","truncated":true}, label: "81 characters are cut to 80" },
      ],
      difficulty: 2,
      starter: 'export function pushNotif(id: number, text: string) {\n  // your code here\n}\n',
      solution: code`
        export function pushNotif(id: number, text: string) {
          const trimmed = text.trim();
          const cut = trimmed.slice(0, 80);
          return { type: 'push' as const, id, text: cut, truncated: cut.length < trimmed.length };
        }
      `,
      hints: ['trim, slice(0, 80), and compare lengths for the flag.', "const t = text.trim(); const cut = t.slice(0, 80); return { type: 'push', id, text: cut, truncated: cut.length < t.length };"],
      explanation:
        'Creators may NORMALIZE payloads (trim, cap) — that is still "describing the event", just hygienically. What they must not do is compute next state. The truncated flag travels with the action so the reducer/UI can show "(shortened)" without re-deriving it.',
    }),
    quiz({
      slug: 'quiz-union-vs-enum',
      prompt: "For action types, why do TS codebases prefer string-literal unions ('add' | 'remove') over `enum ActionType { Add, Remove }`?",
      options: [
        'Enums are deprecated',
        'Unions erase to plain strings and still narrow in switches',
        'Enums cannot be used in switch statements, so reducers have to use if/else chains',
        'Unions are faster at runtime',
      ],
      answer: 1,
      explanation:
        'A numeric/string enum generates a runtime object and demands `ActionType.Add` at every site; a literal union is pure type-space, so a replayed JSON log or a hand-written test action `{ type: "add" }` just works. Same narrowing, same exhaustiveness, less machinery.',
    }),
    ...variants(
      [
        {
          slug: 'can-undo-redo',
          fn: 'historyFlags',
          desc: "derives the toolbar state from a history wrapper `{ past: unknown[]; present: unknown; future: unknown[] }`: return `{ canUndo, canRedo }` — non-empty past / non-empty future.",
          cases: [
            { args: [{ past: [1], present: 2, future: [] }], expect: { canUndo: true, canRedo: false } },
            { args: [{ past: [], present: 0, future: [1, 2] }], expect: { canUndo: false, canRedo: true } },
            { args: [{ past: [], present: 0, future: [] }], expect: { canUndo: false, canRedo: false } },
          ],
          sol: code`
            export function historyFlags(h: { past: unknown[]; present: unknown; future: unknown[] }) {
              return { canUndo: h.past.length > 0, canRedo: h.future.length > 0 };
            }
          `,
          hint: 'Two length checks.',
          why: 'The Undo/Redo buttons’ disabled props are derivations of the history shape — never separate state. One selector keeps toolbar, keyboard shortcuts, and menu items agreeing.',
          d: 1,
        },
        {
          slug: 'history-label',
          fn: 'undoLabel',
          desc: "builds the menu caption: `undoLabel(pastLength: number)` returns 'Nothing to undo' for 0, 'Undo (1 step)' for 1, and 'Undo (<n> steps)' for more.",
          cases: [
            { args: [0], expect: 'Nothing to undo' },
            { args: [1], expect: 'Undo (1 step)' },
            { args: [7], expect: 'Undo (7 steps)' },
          ],
          sol: code`
            export function undoLabel(pastLength: number): string {
              if (pastLength === 0) return 'Nothing to undo';
              return pastLength === 1 ? 'Undo (1 step)' : 'Undo (' + pastLength + ' steps)';
            }
          `,
          hint: 'Three-way branch on the count.',
          why: 'Another pluralization branch — UI copy derived from state depth. Pairing it with historyFlags shows how a rich undo menu is nothing but selectors over `{ past, present, future }`.',
          d: 1,
        },
        {
          slug: 'squash-history',
          fn: 'squashHistory',
          desc: 'bounds memory: `squashHistory(h, maxPast)` returns a NEW history keeping only the LAST `maxPast` past entries (present and future untouched); if already within the limit, return `h` itself (same reference).',
          cases: [
            {
              args: [{ past: [1, 2, 3, 4], present: 5, future: [] }, 2],
              expect: { past: [3, 4], present: 5, future: [] },
            },
            { args: [{ past: [1], present: 2, future: [3] }, 5], expect: { past: [1], present: 2, future: [3] } },
            { args: [{ past: [1, 2, 3, 4, 5], present: 6, future: [7] }, 1], expect: {"past":[5],"present":6,"future":[7]}, label: "keeps only the newest past entry" },
          ],
          sol: code`
            export function squashHistory<S>(
              h: { past: S[]; present: S; future: S[] },
              maxPast: number
            ): { past: S[]; present: S; future: S[] } {
              if (h.past.length <= maxPast) return h;
              return { ...h, past: h.past.slice(-maxPast) };
            }
          `,
          hint: 'slice(-maxPast) keeps the tail; bail out with h itself when within budget.',
          hint2: "if (h.past.length <= maxPast) return h; return { ...h, past: h.past.slice(-maxPast) };",
          why: 'Unbounded undo history is a slow memory leak in long sessions. slice(-n) keeps the RECENT past (what users actually undo), and the within-budget bail-out returns the same reference so callers can run this after every action for free.',
          d: 2,
        },
      ],
      (p) =>
        tsFnEx({
          slug: p.slug,
          title: `History helper: ${p.fn}`,
          prompt: `Export \`${p.fn}\` that ${p.desc}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: p.d,
          starter: `export function ${p.fn}(/* typed params */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    tsCodeEx({
      slug: 'with-history-challenge',
      title: 'Challenge: withHistory — undo AND redo',
      prompt: code`
        Export \`withHistory<S, A extends { type: string }>(reducer: (s: S, a: A) => S)\` returning a reducer over:
        \`\`\`ts
        interface History<S> { past: S[]; present: S; future: S[] }
        \`\`\`
        Rules for the returned reducer \`(h: History<S>, action) => History<S>\`:
        - \`{ type: 'undo' }\`: move the last past entry to present; the old present goes to the FRONT of future. Empty past → return \`h\` unchanged (same reference).
        - \`{ type: 'redo' }\`: move the first future entry to present; the old present goes to the END of past. Empty future → \`h\` unchanged.
        - any other action: delegate to the inner reducer with \`h.present\`. If the result is the same (\`Object.is\`) → \`h\` unchanged. Otherwise: past gains the old present, present becomes the result, and **future is cleared** (a new edit invalidates the redo stack).
        No mutation of the arrays.
      `,
      difficulty: 3,
      starter: code`
        interface History<S> { past: S[]; present: S; future: S[] }

        export function withHistory<S, A extends { type: string }>(
          reducer: (s: S, a: A) => S
        ) {
          return function (h: History<S>, action: A | { type: 'undo' } | { type: 'redo' }): History<S> {
            // your code here
          };
        }
      `,
      solution: code`
        interface History<S> { past: S[]; present: S; future: S[] }

        export function withHistory<S, A extends { type: string }>(
          reducer: (s: S, a: A) => S
        ) {
          return function (h: History<S>, action: A | { type: 'undo' } | { type: 'redo' }): History<S> {
            if (action.type === 'undo') {
              if (h.past.length === 0) return h;
              return {
                past: h.past.slice(0, -1),
                present: h.past[h.past.length - 1],
                future: [h.present, ...h.future],
              };
            }
            if (action.type === 'redo') {
              if (h.future.length === 0) return h;
              return {
                past: [...h.past, h.present],
                present: h.future[0],
                future: h.future.slice(1),
              };
            }
            const next = reducer(h.present, action as A);
            if (Object.is(next, h.present)) return h;
            return { past: [...h.past, h.present], present: next, future: [] };
          };
        }
      `,
      tests: [
        {
          name: 'edits record history and clear future',
          code: `
            assert.equal(typeof mod.withHistory, 'function', 'export withHistory');
            const counter = (s, a) => (a.type === 'inc' ? s + 1 : s);
            const r = mod.withHistory(counter);
            let h = { past: [], present: 0, future: [] };
            h = r(h, { type: 'inc' });
            h = r(h, { type: 'inc' });
            assert.deepStrictEqual(h, { past: [0, 1], present: 2, future: [] });
          `,
        },
        {
          name: 'undo then redo round-trips',
          code: `
            const counter = (s, a) => (a.type === 'inc' ? s + 1 : s);
            const r = mod.withHistory(counter);
            let h = { past: [0, 1], present: 2, future: [] };
            h = r(h, { type: 'undo' });
            assert.deepStrictEqual(h, { past: [0], present: 1, future: [2] });
            h = r(h, { type: 'undo' });
            assert.deepStrictEqual(h, { past: [], present: 0, future: [1, 2] });
            h = r(h, { type: 'redo' });
            assert.deepStrictEqual(h, { past: [0], present: 1, future: [2] });
          `,
        },
        {
          name: 'a new edit after undo clears the future',
          code: `
            const counter = (s, a) => (a.type === 'inc' ? s + 1 : s);
            const r = mod.withHistory(counter);
            let h = { past: [0], present: 1, future: [9, 8] };
            h = r(h, { type: 'inc' });
            assert.deepStrictEqual(h, { past: [0, 1], present: 2, future: [] }, 'redo stack must be invalidated by a new edit');
          `,
        },
        {
          name: 'undo/redo at the ends are strict no-ops',
          code: `
            const r = mod.withHistory((s) => s);
            const h = { past: [], present: 5, future: [] };
            assert.strictEqual(r(h, { type: 'undo' }), h);
            assert.strictEqual(r(h, { type: 'redo' }), h);
          `,
        },
        {
          name: 'inner no-op leaves history untouched',
          code: `
            const counter = (s, a) => (a.type === 'inc' ? s + 1 : s);
            const r = mod.withHistory(counter);
            const h = { past: [0], present: 1, future: [2] };
            assert.strictEqual(r(h, { type: 'noop' }), h, 'a non-change must not pollute past or clear future');
          `,
        },
        {
          name: 'no mutation of the arrays',
          code: `
            const counter = (s, a) => (a.type === 'inc' ? s + 1 : s);
            const r = mod.withHistory(counter);
            const h = { past: [0], present: 1, future: [2] };
            r(h, { type: 'inc' });
            r(h, { type: 'undo' });
            r(h, { type: 'redo' });
            assert.deepStrictEqual(h, { past: [0], present: 1, future: [2] });
          `,
        },
      ],
      hints: [
        'Three branches: undo, redo, delegate. Handle the two empty-stack no-ops with early returns of h itself.',
        'undo: past.slice(0, -1) / last past / [present, ...future]. redo mirrors it.',
        'Delegate: compare with Object.is; real changes push old present to past AND set future: [].',
      ],
      explanation:
        'Full undo/redo is three list rotations around `present`, and every design decision is enforced by a test: no-ops stay out of history (otherwise undo "does nothing" once per no-op), boundary undo/redo return the same reference (no render), and a fresh edit clears the redo stack — the behavior every editor has, now explained by your own code. The generic signature means this wrapper upgrades ANY typed reducer in the codebase.',
    }),
  ]
);
