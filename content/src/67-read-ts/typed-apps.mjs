import { lesson, module_, quiz, matchEx, stepsEx, code } from '../_lib.mjs';
import { spotFix, fixEx, tracedOut, checkedQuiz, traceViz, annotateViz, fence, has, t } from '../_reading.mjs';

const C = 'read-ts';
const M = 'typed-apps';
const ref = (lessonId, slug) => `${C}/${M}/${lessonId}/${slug}`;

// ---------------------------------------------------------------- lesson: typed state
const MACHINE = code`
  type State<T> =
    | { status: 'idle' }
    | { status: 'loading'; startedAt: number }
    | { status: 'success'; data: T; loadedAt: number }
    | { status: 'error'; error: string };

  type Event<T> =
    | { type: 'fetch'; at: number }
    | { type: 'resolve'; data: T; at: number }
    | { type: 'reject'; error: string }
    | { type: 'reset' };

  function transition<T>(s: State<T>, e: Event<T>): State<T> {
    switch (e.type) {
      case 'fetch':
        return s.status === 'loading' ? s : { status: 'loading', startedAt: e.at };
      case 'resolve':
        return s.status === 'loading' ? { status: 'success', data: e.data, loadedAt: e.at } : s;
      case 'reject':
        return s.status === 'loading' ? { status: 'error', error: e.error } : s;
      case 'reset':
        return { status: 'idle' };
    }
  }

  const events: Event<string[]>[] = [
    { type: 'fetch', at: 0 },
    { type: 'fetch', at: 5 },
    { type: 'resolve', data: ['a', 'b'], at: 40 },
    { type: 'reset' },
    { type: 'resolve', data: ['stale'], at: 90 },
  ];
  let state: State<string[]> = { status: 'idle' };
  for (const e of events) {
    state = transition(state, e);
    console.log(e.type.padEnd(7), '→', state.status);
  }
`;

const typedStateMd = `
## Union-typed state: read the shapes, then the transitions

A common pattern in typed apps is to model state as a **union of shapes**, one per status, instead of a bag of booleans (\`isLoading\`, \`isError\`, \`data\`). When you read it, the union tells you which combinations can exist at all. A \`success\` state *has* \`data\`; an \`idle\` state has nothing else.

The second half is the **transition function**: \`(state, event) → state\`. Read it as a table. For each event, which states does it act on, and which does it ignore?

### Worked example: a fetch state machine

${annotateViz({
  title: 'fetch-state.ts',
  lang: 'ts',
  code: MACHINE,
  regions: [
    { lines: [1, 5], kind: 'state', label: 'Possible states', note: 'Four shapes. `data` only exists in `success`, so no screen can show stale data next to a spinner by accident.' },
    { lines: [7, 11], kind: 'io', label: 'Events', note: 'What can happen: user actions and network results.' },
    { lines: [15, 16], kind: 'flow', label: 'fetch', note: 'Ignored while already loading, which dedupes double clicks.' },
    { lines: [17, 20], kind: 'flow', label: 'resolve / reject', note: 'Only accepted **while loading**. A late response after `reset` is ignored.' },
    { lines: [21, 22], kind: 'flow', label: 'reset', note: 'From any state back to idle.' },
  ],
})}

${await traceViz({
  title: 'Five events, one state',
  lang: 'ts',
  code: MACHINE,
  probes: { 35: ['e', 'state'] },
  notes: { 35: ['Idle → loading.', 'A second fetch while loading is ignored: same state object.', 'The response arrives while loading → success.', 'Reset from success → idle.', 'A stale response after reset. The guard `s.status === "loading"` drops it.'] },
})}

### Common mistakes

- Reading only the "happy path" cases. The interesting lines are the ones that **return \`s\` unchanged**: they decide which events are ignored.
- Booleans instead of a union (\`{ loading: true, error: "x", data: [...] }\`): impossible combinations become possible, and every reader has to guess which flag wins.
- Forgetting that a guard like \`s.status === 'loading'\` is what protects against late network responses.
`;

const typedState = lesson('typed-state', 'Typed State Machines & Results', typedStateMd, [
  await tracedOut({
    slug: 'trace-retry-machine', title: 'A machine with retries', difficulty: 2, language: 'ts', skills: ['code-reading', 'discriminated-unions', 'reducers'],
    prompt: 'This upload state machine allows two retries. Predict the five lines.',
    code: code`
      type Upload =
        | { status: 'queued' }
        | { status: 'sending'; attempt: number }
        | { status: 'failed'; attempt: number; reason: string }
        | { status: 'done'; url: string };

      type Msg = { kind: 'start' } | { kind: 'error'; reason: string } | { kind: 'ok'; url: string } | { kind: 'retry' };

      const MAX_ATTEMPTS = 3;

      function step(u: Upload, m: Msg): Upload {
        switch (m.kind) {
          case 'start':
            return u.status === 'queued' ? { status: 'sending', attempt: 1 } : u;
          case 'error':
            return u.status === 'sending' ? { status: 'failed', attempt: u.attempt, reason: m.reason } : u;
          case 'retry':
            return u.status === 'failed' && u.attempt < MAX_ATTEMPTS ? { status: 'sending', attempt: u.attempt + 1 } : u;
          case 'ok':
            return u.status === 'sending' ? { status: 'done', url: m.url } : u;
        }
      }

      const msgs: Msg[] = [{ kind: 'start' }, { kind: 'error', reason: 'timeout' }, { kind: 'retry' }, { kind: 'error', reason: '503' }, { kind: 'retry' }, { kind: 'error', reason: '503' }, { kind: 'retry' }, { kind: 'ok', url: '/f/1' }];
      let u: Upload = { status: 'queued' };
      const seen: string[] = [];
      for (const m of msgs) {
        u = step(u, m);
        seen.push(u.status === 'sending' || u.status === 'failed' ? u.status + '#' + u.attempt : u.status);
      }
      console.log(seen.slice(0, 4).join(' '));
      console.log(seen.slice(4).join(' '));
      console.log(u.status, 'attempt' in u ? u.attempt : '-');
      console.log('reason' in u ? u.reason : 'no reason');
      console.log(msgs.length - new Set(seen).size);
    `,
    trace: { title: 'eight messages', probes: { 28: ['m', 'u'] } },
    hints: ['`retry` only works from `failed`, and only while `attempt < 3`.', 'After the third failure (attempt 3), `retry` returns the same state, and `ok` is ignored unless the upload is sending.'],
    explanation: 'The attempts go sending#1 → failed#1 → sending#2 → failed#2 → sending#3 → failed#3. The third `retry` is refused because `attempt < 3` is false, so the state stays `failed#3`, and `ok` is ignored because the upload is not `sending`. The final state is `failed`, attempt 3, reason `503`. `seen` has 8 entries and 6 distinct ones, so the last line prints 2.',
  }),
  await spotFix({
    slug: 'spot-late-response', title: 'Old data reappears after "Clear"', lang: 'ts', skills: ['code-reading', 'debugging', 'async-control-flow'],
    prompt: 'Users click **Clear** while a slow search is loading. The screen goes blank, and then the old results pop back in a moment later. In the event log `fetch, reset, resolve`, the final state should be `idle`, but it is `success`. Click the line that causes it.',
    code: code`
      type State<T> =
        | { status: 'idle' }
        | { status: 'loading'; startedAt: number }
        | { status: 'success'; data: T; loadedAt: number }
        | { status: 'error'; error: string };

      type Event<T> =
        | { type: 'fetch'; at: number }
        | { type: 'resolve'; data: T; at: number }
        | { type: 'reject'; error: string }
        | { type: 'reset' };

      function transition<T>(s: State<T>, e: Event<T>): State<T> {
        switch (e.type) {
          case 'fetch':
            return s.status === 'loading' ? s : { status: 'loading', startedAt: e.at };
          case 'resolve':
            return { status: 'success', data: e.data, loadedAt: e.at };
          case 'reject':
            return s.status === 'loading' ? { status: 'error', error: e.error } : s;
          case 'reset':
            return { status: 'idle' };
        }
      }
    `,
    fixed: code`
      type State<T> =
        | { status: 'idle' }
        | { status: 'loading'; startedAt: number }
        | { status: 'success'; data: T; loadedAt: number }
        | { status: 'error'; error: string };

      type Event<T> =
        | { type: 'fetch'; at: number }
        | { type: 'resolve'; data: T; at: number }
        | { type: 'reject'; error: string }
        | { type: 'reset' };

      function transition<T>(s: State<T>, e: Event<T>): State<T> {
        switch (e.type) {
          case 'fetch':
            return s.status === 'loading' ? s : { status: 'loading', startedAt: e.at };
          case 'resolve':
            return s.status === 'loading' ? { status: 'success', data: e.data, loadedAt: e.at } : s;
          case 'reject':
            return s.status === 'loading' ? { status: 'error', error: e.error } : s;
          case 'reset':
            return { status: 'idle' };
        }
      }
    `,
    check: { driver: `let s: State<string[]> = { status: 'idle' };\nfor (const e of [{ type: 'fetch', at: 0 }, { type: 'reset' }, { type: 'resolve', data: ['old'], at: 50 }] as Event<string[]>[]) s = transition(s, e);\nconsole.log(s.status);`, buggy: 'success', fixed: 'idle' },
    hints: ['Compare `resolve` with `reject`. Which one checks the current state?'],
    explanation: '`reject` only applies while loading, but `resolve` (line 18) accepts a response in **any** state, so a response that arrives after `reset` resurrects the old results. In a transition table, every network-result event should be guarded by "am I still waiting for this?". The types could not catch this: both versions return a valid `State<T>`.',
  }),
  await checkedQuiz({
    slug: 'quiz-result-chain', title: 'Where does the Result chain stop?', difficulty: 2, skills: ['code-reading', 'error-handling'],
    prompt: 'A signup flow chains steps that each return a `Result`. What does this print?\n\n' + fence(code`
      type Result<T> = { ok: true; value: T } | { ok: false; error: string };
      const ok = <T,>(value: T): Result<T> => ({ ok: true, value });
      const err = (error: string): Result<never> => ({ ok: false, error });
      const andThen = <A, B>(r: Result<A>, f: (a: A) => Result<B>): Result<B> => (r.ok ? f(r.value) : r);

      const calls: string[] = [];
      const parseEmail = (s: string) => { calls.push('parse'); return s.includes('@') ? ok(s.trim()) : err('email'); };
      const checkDomain = (e: string) => { calls.push('domain'); return e.endsWith('.test') ? err('domain') : ok(e); };
      const createUser = (e: string) => { calls.push('create'); return ok({ id: 1, email: e }); };

      const r = andThen(andThen(parseEmail(' kim@corp.test '), checkDomain), createUser);
      console.log(r.ok ? 'created' : 'failed: ' + r.error, calls.join('>'));
    `, 'ts'),
    run: { title: 'a Result pipeline', lang: 'ts', code: code`
      type Result<T> = { ok: true; value: T } | { ok: false; error: string };
      const ok = <T,>(value: T): Result<T> => ({ ok: true, value });
      const err = (error: string): Result<never> => ({ ok: false, error });
      const andThen = <A, B>(r: Result<A>, f: (a: A) => Result<B>): Result<B> => (r.ok ? f(r.value) : r);

      const calls: string[] = [];
      const parseEmail = (s: string) => { calls.push('parse'); return s.includes('@') ? ok(s.trim()) : err('email'); };
      const checkDomain = (e: string) => { calls.push('domain'); return e.endsWith('.test') ? err('domain') : ok(e); };
      const createUser = (e: string) => { calls.push('create'); return ok({ id: 1, email: e }); };

      const r = andThen(andThen(parseEmail(' kim@corp.test '), checkDomain), createUser);
      console.log(r.ok ? 'created' : 'failed: ' + r.error, calls.join('>'));
    `, probes: { 12: ['r'] } },
    options: ['failed: domain parse>domain', 'created parse>domain>create', 'failed: domain parse>domain>create', 'failed: email parse'],
    answer: 'failed: domain parse>domain',
    hints: ['`parseEmail` trims before returning, so does `.endsWith(".test")` see the trailing space?', 'When `r` is not ok, `andThen` returns it without calling `f`.'],
    explanation: '`parseEmail` succeeds and trims, so `checkDomain` sees `kim@corp.test`, which ends with `.test` and fails with `domain`. `andThen` then returns the failure without calling `createUser`, so the calls are `parse>domain`. Reading a Result chain is like reading `try`: the first failure skips everything after it.',
  }),
  fixEx({
    slug: 'fix-typed-bus-off', title: 'Fix: unsubscribing removes everyone', difficulty: 2, language: 'ts', skills: ['code-reading', 'debugging', 'generics', 'event-driven'],
    prompt: 'A typed event bus is used by many widgets. When one widget unsubscribes, **every** other listener for that event stops firing too. Read `createBus` and fix it so that:\n\n- `on(type, fn)` returns an unsubscribe function that removes **only that** subscription (subscribing the same function twice gives two independent subscriptions);\n- `emit(type, payload)` calls the current listeners for that type in subscription order, and returns how many were called;\n- a listener that unsubscribes while being emitted does not stop the other listeners in the same emit.',
    buggy: code`
      type Events = { saved: { id: string }; deleted: { id: string; by: string } };
      type Listener<K extends keyof Events> = (payload: Events[K]) => void;

      export function createBus() {
        const listeners: { [K in keyof Events]?: Listener<K>[] } = {};
        return {
          on<K extends keyof Events>(type: K, fn: Listener<K>) {
            const list = (listeners[type] ??= []) as Listener<K>[];
            list.push(fn);
            return () => {
              listeners[type] = list.filter((l) => l === fn) as never;
            };
          },
          emit<K extends keyof Events>(type: K, payload: Events[K]): number {
            const list = (listeners[type] ?? []) as Listener<K>[];
            for (const fn of list) fn(payload);
            return list.length;
          },
        };
      }
    `,
    fixed: code`
      type Events = { saved: { id: string }; deleted: { id: string; by: string } };
      type Listener<K extends keyof Events> = (payload: Events[K]) => void;

      export function createBus() {
        const listeners: { [K in keyof Events]?: { fn: Listener<K> }[] } = {};
        return {
          on<K extends keyof Events>(type: K, fn: Listener<K>) {
            const entry = { fn };
            const list = (listeners[type] ??= []) as { fn: Listener<K> }[];
            list.push(entry);
            return () => {
              const current = (listeners[type] ?? []) as { fn: Listener<K> }[];
              listeners[type] = current.filter((e) => e !== entry) as never;
            };
          },
          emit<K extends keyof Events>(type: K, payload: Events[K]): number {
            const list = [...((listeners[type] ?? []) as { fn: Listener<K> }[])];
            for (const e of list) e.fn(payload);
            return list.length;
          },
        };
      }
    `,
    tests: [
      t('unsubscribing one keeps the others', has('createBus') + `const bus = mod.createBus(); const got = []; const offA = bus.on('saved', (p) => got.push('a' + p.id)); bus.on('saved', (p) => got.push('b' + p.id)); offA(); assert.equal(bus.emit('saved', { id: '1' }), 1); assert.deepStrictEqual(got, ['b1']);`),
      t('same function twice = two subscriptions', `const bus = mod.createBus(); let n = 0; const f = () => n++; const off1 = bus.on('saved', f); bus.on('saved', f); bus.emit('saved', { id: 'x' }); assert.equal(n, 2); off1(); bus.emit('saved', { id: 'x' }); assert.equal(n, 3);`),
      t('types are independent and order is kept', `const bus = mod.createBus(); const got = []; bus.on('deleted', (p) => got.push('1' + p.by)); bus.on('deleted', (p) => got.push('2' + p.by)); bus.on('saved', () => got.push('s')); assert.equal(bus.emit('deleted', { id: 'a', by: 'kim' }), 2); assert.deepStrictEqual(got, ['1kim', '2kim']); assert.equal(bus.emit('saved', { id: 'a' }), 1);`),
      t('unsubscribe during emit does not skip others', `const bus = mod.createBus(); const got = []; let offA; offA = bus.on('saved', () => { got.push('a'); offA(); }); bus.on('saved', () => got.push('b')); bus.emit('saved', { id: '1' }); bus.emit('saved', { id: '2' }); assert.deepStrictEqual(got, ['a', 'b', 'b']);`),
      t('calling unsubscribe twice is harmless', `const bus = mod.createBus(); let n = 0; const off = bus.on('saved', () => n++); bus.on('saved', () => n++); off(); off(); bus.emit('saved', { id: '1' }); assert.equal(n, 1);`),
    ],
    hints: ['Read the unsubscribe filter out loud: it keeps the listeners that **are** `fn`.', 'Filtering by function identity can\'t tell two subscriptions of the same function apart. Give each subscription its own token object.', 'Unsubscribe should filter the **current** list (not the one captured at subscribe time), and emit should iterate over a copy.'],
    explanation: 'The filter was inverted (`l === fn` keeps only the leaving listener and drops everyone else). It also filtered the list captured at subscribe time, so later subscribers could vanish. Fixing it properly needs a per-subscription token, because the same function may be subscribed twice. Emitting over a copy keeps the loop stable when a listener unsubscribes mid-emit. The generic types were fine throughout: types can\'t tell you a filter is backwards.',
  }),
  stepsEx({
    slug: 'walk-generic-store', title: 'Read a generic store\'s types', skills: ['code-reading', 'generics', 'state-management'],
    prompt: 'You are reading a small store library. Start from the types.\n\n' + fence(code`
      type Reducer<S, A> = (state: S, action: A) => S;

      function createStore<S, A extends { type: string }>(reducer: Reducer<S, A>, initial: S) {
        let state = initial;
        const subs = new Set<(s: S) => void>();
        return {
          getState: (): S => state,
          dispatch(action: A) {
            const next = reducer(state, action);
            if (Object.is(next, state)) return;
            state = next;
            subs.forEach((fn) => fn(state));
          },
          subscribe(fn: (s: S) => void) {
            subs.add(fn);
            return () => subs.delete(fn);
          },
        };
      }
    `, 'ts'),
    steps: [
      { text: '`S` is the state type and `A` the action type. `A extends { type: string }` means every action must have a string `type`, so actions are probably a tagged union.',
        question: 'Where is `S` inferred from when you call `createStore(reducer, { count: 0 })`?', options: ['The reducer and the initial state', 'Only the first `dispatch` call', 'It must always be written explicitly', 'From `subscribe`'], answer: 0 },
      { text: 'Both `reducer: Reducer<S, A>` and `initial: S` mention `S`, so TypeScript infers it from the arguments. Now read `dispatch`, line by line.',
        question: 'A reducer handles an action by **mutating** `state.count++` and returning the same object. What happens?', options: ['Subscribers are not notified', 'Subscribers are notified twice', 'It throws', 'The state is reset'], answer: 0 },
      { text: 'Line 10 uses `Object.is(next, state)`: returning the **same** object means "nothing changed", so subscribers never hear about the mutation. This is the same contract React and Redux rely on, and the types cannot enforce it.',
        question: 'What does `subscribe` return?', options: ['A function that removes this subscriber', 'The current state', 'A subscription id number', 'Nothing'], answer: 0 },
      { text: '`subscribe` returns `() => subs.delete(fn)`. Because subscribers live in a `Set`, subscribing the same function twice registers it **once**. That is a behavior worth knowing before you reuse a handler.' },
    ],
    explanation: 'The types tell you the shape (state in, actions with `type`, subscribers get `S`). The body tells you the contract: immutable updates, identity-based change detection and set-based subscriptions. Read both before you use a library.',
  }),
  matchEx({
    slug: 'match-state-smells', title: 'State shape smells', skills: ['code-reading', 'discriminated-unions'],
    prompt: 'Match each state shape to the problem a reader should suspect.',
    pairs: [
      ['`{ loading: boolean; error?: string; data?: T }`', 'Allows impossible combinations'],
      ['`resolve` handled without checking the current status', 'Late responses overwrite newer state'],
      ['`default: return state` in a reducer switch', 'New actions silently ignored'],
      ['`status: string` instead of a union of literals', 'Typos compile, e.g. "sucess"'],
      ['Reducer returns the same object after mutating it', 'Subscribers never notified'],
    ],
    explanation: 'Each one is visible from the types or the transition table alone. These are the five things to scan for when reviewing any state-management code.',
  }),
]);

// ---------------------------------------------------------------- lab: typed API client
const CLIENT = code`
  type Query = Record<string, string | number | boolean | undefined>;
  type Transport = (url: string) => Promise<{ status: number; body: unknown }>;
  type Result<T> = { ok: true; value: T } | { ok: false; status: number; message: string };

  type TicketDto = { id: number; title: string; assignee_id: number | null; story_points: number | null };
  type Ticket = { id: number; title: string; assigneeId: number | null; points: number };

  export function createClient(base: string, transport: Transport, sleep: (ms: number) => Promise<void>) {
    function url(path: string, query: Query = {}): string {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(query)) {
        if (value === undefined) continue;
        params.set(key, String(value));
      }
      const qs = params.toString();
      return base + path + (qs ? '?' + qs : '');
    }

    async function getJson<T>(path: string, query?: Query, retries = 2): Promise<Result<T>> {
      for (let attempt = 0; ; attempt++) {
        const res = await transport(url(path, query));
        if (res.status >= 200 && res.status < 300) return { ok: true, value: res.body as T };
        const retryable = res.status >= 500;
        if (!retryable || attempt >= retries) {
          return { ok: false, status: res.status, message: \`GET \${path} failed with \${res.status}\` };
        }
        await sleep(100 * 2 ** attempt);
      }
    }

    function toTicket(dto: TicketDto): Ticket {
      return { id: dto.id, title: dto.title.trim(), assigneeId: dto.assignee_id ?? null, points: dto.story_points ?? 0 };
    }

    async function listTickets(filter: { status?: string; assignee?: number } = {}): Promise<Result<Ticket[]>> {
      const res = await getJson<TicketDto[]>('/tickets', { status: filter.status, assignee: filter.assignee });
      if (!res.ok) return res;
      return { ok: true, value: res.value.map(toTicket) };
    }

    return { url, getJson, listTickets };
  }
`;
const variant = (from, to) => {
  if (!CLIENT.includes(from)) throw new Error('client variant: missing ' + from);
  return CLIENT.replace(from, to);
};
const FAKE = `const requests: string[] = [];
const slept: number[] = [];
const fake = (status: number, body: unknown = []) => async (u: string) => { requests.push(u); return { status, body }; };
const sleep = async (ms: number) => { slept.push(ms); };`;

const labMd = `
## Bug hunt: a typed API client

Every exercise in this lab uses a variant of the same ~45-line client: a URL builder, a retrying \`getJson\`, and a mapper from the API's snake_case DTO to the app's \`Ticket\`. Read the map first. The types tell you a lot: \`Transport\` is injected (so the client is testable), and \`Result<T>\` means **failures are values, not exceptions**.

${annotateViz({
  title: 'api-client.ts',
  lang: 'ts',
  code: CLIENT,
  regions: [
    { lines: [1, 6], kind: 'note', label: 'Types', note: '`Result<T>` makes failures explicit. The DTO uses the API\'s snake_case and nullable fields; `Ticket` is the app\'s shape.' },
    { lines: [9, 17], kind: 'io', label: 'URL builder', note: 'Skips `undefined` values so optional filters don\'t appear in the query.' },
    { lines: [19, 29], kind: 'flow', label: 'getJson with retries', note: 'Retries **only** 5xx, at most `retries` times, with exponential backoff (100, 200 ms).' },
    { lines: [31, 33], kind: 'state', label: 'DTO → Ticket', note: '`??` (not `||`) keeps real zeros: user id 0 and 0 points are valid values.' },
    { lines: [35, 39], kind: 'io', label: 'listTickets', note: 'A failure Result is passed through unchanged; success is mapped.' },
  ],
})}

${await traceViz({
  title: 'One 503, then success',
  lang: 'ts',
  code: CLIENT + '\n\nlet calls = 0;\nconst transport = async (u: string) => (++calls === 1 ? { status: 503, body: null } : { status: 200, body: [{ id: 1, title: \' Fix login \', assignee_id: 0, story_points: null }] });\nconst client = createClient(\'https://api.test\', transport, (ms) => new Promise((r) => setTimeout(r, ms)));\nconst res = await client.listTickets({ status: \'open\' });\nconsole.log(JSON.stringify(res));',
  probes: { 21: ['attempt', 'url(path, query)'], 23: ['res.status'], 27: ['attempt', '100 * 2 ** attempt'], 32: ['dto'] },
  notes: {
    21: ['First attempt. The undefined `assignee` filter was skipped.', 'Second attempt, after the backoff.'],
    23: '503 is retryable, and attempt 0 < 2, so back off and try again.',
    27: 'Backoff: 100 × 2⁰ = 100 ms on the simulated clock.',
    32: '`assignee_id: 0` is a real user id, and `story_points: null` means "not estimated".',
  },
})}

### Common mistakes

- Retrying 4xx errors: a 404 or 422 will fail the same way every time.
- \`||\` on numeric fields that can legitimately be 0.
- Leaking \`undefined\` into a query string as the text \`"undefined"\`.
- A transport that **throws** (network down) where the code only expects status codes.
`;

const lab = lesson('client-hunt', 'Bug Hunt: A Typed API Client', labMd, [
  await spotFix({
    slug: 'spot-undefined-query', title: '`?assignee=undefined`', lang: 'ts', skills: ['code-reading', 'debugging', 'http-semantics'],
    prompt: 'The server logs show requests like `/tickets?status=open&assignee=undefined`, and the server then filters for a user literally named "undefined", so the list comes back empty. Click the line that causes it.',
    code: variant('if (value === undefined) continue;', 'if (value === null) continue;'),
    fixed: CLIENT,
    check: { driver: `${FAKE}\nconst c = createClient('https://api.test', fake(200), sleep);\nawait c.listTickets({ status: 'open' });\nconsole.log(requests[0]);`, buggy: 'https://api.test/tickets?status=open&assignee=undefined', fixed: 'https://api.test/tickets?status=open' },
    hints: ['`listTickets` always passes both keys. Which value does an unset filter have?', 'The skip check compares against the wrong "empty" value.'],
    explanation: 'An unset filter is `undefined`, but the check skips only `null`, so `String(undefined)` puts the literal text `"undefined"` into the query. The `Query` type even says values may be `undefined`, so the skip check should mirror the type. When a URL contains `undefined` or `[object Object]`, find where values are turned into strings.',
  }),
  await spotFix({
    slug: 'spot-retry-4xx', title: 'A 404 takes 300 ms and three requests', lang: 'ts', skills: ['code-reading', 'debugging', 'reliability'],
    prompt: 'Opening a deleted ticket list (the API answers 404) makes the client send **three** identical requests and back off for 300 ms before showing "not found". A 404 should fail immediately. Click the line that causes it.',
    code: variant('const retryable = res.status >= 500;', 'const retryable = res.status >= 400;'),
    fixed: CLIENT,
    check: { driver: `${FAKE}\nconst c = createClient('https://api.test', fake(404, null), sleep);\nconst r = await c.getJson('/gone');\nconsole.log(requests.length, slept.join('+'), JSON.stringify(r));`, buggy: '3 100+200 {"ok":false,"status":404,"message":"GET /gone failed with 404"}', fixed: '1  {"ok":false,"status":404,"message":"GET /gone failed with 404"}' },
    hints: ['Which status codes are worth retrying: client errors or server errors?'],
    explanation: '`>= 400` makes every client error retryable. A 404, 401 or 422 will fail identically on every retry, so retrying only adds load and latency. Retry 5xx (and network errors), not 4xx (429 is the usual exception, with a `Retry-After` header).',
  }),
  await spotFix({
    slug: 'spot-zero-assignee', title: 'Tickets assigned to user 0 look unassigned', lang: 'ts', skills: ['code-reading', 'debugging'],
    prompt: 'User id `0` is the built-in "triage bot". Tickets assigned to it show as **unassigned** in the app: the DTO has `assignee_id: 0`, but the `Ticket` has `assigneeId: null`. Click the line that causes it.',
    code: variant('assigneeId: dto.assignee_id ?? null', 'assigneeId: dto.assignee_id || null'),
    fixed: CLIENT,
    check: { driver: `${FAKE}\nconst c = createClient('https://api.test', fake(200, [{ id: 9, title: 'T', assignee_id: 0, story_points: 3 }]), sleep);\nconst r = await c.listTickets();\nif (r.ok) console.log(r.value[0].assigneeId, r.value[0].points);`, buggy: 'null 3', fixed: '0 3' },
    hints: ['Which operator treats `0` as "missing"?'],
    explanation: '`||` falls back for **every** falsy value, including the valid id `0`. `??` falls back only for `null` and `undefined`. The `number | null` type in the DTO was correct; the operator was not. Any time a numeric field can be 0 (ids, counts, prices, coordinates), read `||` as a bug candidate.',
  }),
  fixEx({
    slug: 'fix-network-throw', title: 'Fix: a network blip crashes the board', difficulty: 3, language: 'ts', skills: ['code-reading', 'debugging', 'error-handling', 'reliability'],
    prompt: 'When the Wi-Fi drops, `transport` **rejects** (it throws `TypeError: fetch failed`) instead of returning a status, and the whole ticket board crashes, because `getJson` promised a `Result` but let the exception escape. Change the client (it exports `createClient`) so that:\n\n- a rejected transport counts as a **retryable** failure with status `0`;\n- after the last attempt, it returns `{ ok: false, status: 0, message: "GET <path> failed: network error" }` and **never throws**;\n- retries, backoff (100, 200, ... ms via the injected `sleep`) and every other behavior stay exactly as they are: 5xx still retries, 4xx does not, and 5xx failure messages are unchanged.',
    buggy: CLIENT,
    fixed: CLIENT.replace(code`
          const res = await transport(url(path, query));
          if (res.status >= 200 && res.status < 300) return { ok: true, value: res.body as T };
          const retryable = res.status >= 500;
          if (!retryable || attempt >= retries) {
            return { ok: false, status: res.status, message: \`GET \${path} failed with \${res.status}\` };
          }
    `.split('\n').map((l) => '      ' + l).join('\n'), code`
          let res: { status: number; body: unknown } | null = null;
          try {
            res = await transport(url(path, query));
          } catch {
            res = null;
          }
          if (res && res.status >= 200 && res.status < 300) return { ok: true, value: res.body as T };
          const retryable = res === null || res.status >= 500;
          if (!retryable || attempt >= retries) {
            return res === null
              ? { ok: false, status: 0, message: \`GET \${path} failed: network error\` }
              : { ok: false, status: res.status, message: \`GET \${path} failed with \${res.status}\` };
          }
    `.split('\n').map((l) => '      ' + l).join('\n')),
    tests: [
      t('network errors are retried, then reported', has('createClient') + `
        let n = 0; const slept = [];
        const c = mod.createClient('https://x', async () => { n++; throw new TypeError('fetch failed'); }, async (ms) => { slept.push(ms); });
        const r = await c.getJson('/tickets');
        assert.deepStrictEqual(r, { ok: false, status: 0, message: 'GET /tickets failed: network error' });
        assert.equal(n, 3); assert.deepStrictEqual(slept, [100, 200]);`),
      t('a blip then success', `
        let n = 0;
        const c = mod.createClient('https://x', async () => { if (++n === 1) throw new Error('reset'); return { status: 200, body: [{ id: 1, title: ' a ', assignee_id: null, story_points: 2 }] }; }, async () => {});
        const r = await c.listTickets();
        assert.deepStrictEqual(r, { ok: true, value: [{ id: 1, title: 'a', assigneeId: null, points: 2 }] });`),
      t('5xx behavior unchanged', `
        let n = 0; const c = mod.createClient('https://x', async () => { n++; return { status: 502, body: null }; }, async () => {});
        assert.deepStrictEqual(await c.getJson('/a', undefined, 1), { ok: false, status: 502, message: 'GET /a failed with 502' }); assert.equal(n, 2);`),
      t('4xx still not retried', `
        let n = 0; const c = mod.createClient('https://x', async () => { n++; return { status: 422, body: null }; }, async () => {});
        assert.equal((await c.getJson('/a')).status, 422); assert.equal(n, 1);`),
      t('mixed: network error, 503, then 200', `
        let n = 0; const seq = [() => { throw new Error('x'); }, () => ({ status: 503, body: null }), () => ({ status: 200, body: 'ok' })];
        const c = mod.createClient('https://x', async () => seq[n++](), async () => {});
        assert.deepStrictEqual(await c.getJson('/a'), { ok: true, value: 'ok' });`),
    ],
    hints: ['Trace a rejected `transport` call: which line throws, and is there anything to catch it?', 'Wrap the `await transport(...)` in `try/catch`, and represent "no response" as `null`.', 'Make `null` retryable, and build the network-error message only when the final failure had no response.'],
    explanation: 'The function\'s **type** promised `Promise<Result<T>>`: failures as values. But one path, a rejected transport, escaped as an exception. Reading for "every way this can fail" (status codes, rejections, bad bodies) and checking that each one ends in the promised shape is how you find these gaps. The fix treats "no response" as a retryable state and keeps every existing branch unchanged.',
  }),
  quiz({
    slug: 'quiz-client-contract', title: 'What does the type promise?', difficulty: 2, skills: ['code-reading', 'error-handling'],
    reviewOf: ref('client-hunt', 'fix-network-throw'),
    prompt: 'In the **original** client, `listTickets` returns `Promise<Result<Ticket[]>>`. Which caller code is correct for every case the original client actually produces?',
    options: [
      'Check `r.ok` for HTTP failures, but also catch, because a rejected transport still escapes',
      'Only check `r.ok`, since the Result type means the client never throws',
      'Only wrap it in try/catch: failures are always thrown',
      'Neither: the client retries until it succeeds',
    ],
    answer: 0,
    hints: ['What happens when `transport` itself rejects?'],
    explanation: 'HTTP failures come back as `{ ok: false }` values. A rejected transport, though, propagates out of `getJson` as an exception, so callers of the original client need both. That gap between the type and the behavior is exactly what the challenge fixes.',
  }),
]);

export default module_(M, 'Reading Typed Application Code', [typedState, lab]);
