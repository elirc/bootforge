// Systems view: typed React data layers over flaky networks and versioned services.
// Networks, servers, and clocks are SIMULATED with plain data; random sources are injected.
import { lesson, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { tsFnEx, tsPureFnEx, TS_CONVENTION } from './_shared.mjs';

const SD = 'system-design';

export default lesson(
  'systems-view',
  'Systems view: typed React data at scale',
  `
${TS_CONVENTION}

## Types stop at the network boundary

Inside one TypeScript program the compiler checks every call. Between a browser and a fleet of servers, nothing does.
The server is deployed separately, on its own schedule; during a **rolling deploy** half the servers run the old version
and half run the new one, and old browser tabs stay open for days. So in a real system your client talks to *several
versions* of an API at once. A line like \`const users = (await res.json()) as User[]\` is a promise the compiler cannot
keep: \`as\` is erased at runtime.

This lesson takes the techniques of this course to that boundary:

- **DTO mappers** from **API Data: DTOs, Page<T>, and Normalization** become **tolerant readers** that accept every API version still in the wild.
- The **discriminated-union reducers** from **Typed Reducers** become a \`RemoteData\` state machine that survives timeouts and retries.
- The runtime validation from **TypeScript for Applications** (the runtime-validation lesson) becomes the gate every response passes through.
- The retry and timeout helpers from **Asynchronous JavaScript** get a type for *which* failures are worth retrying.

> **Honest label:** networks, servers, and clocks here are **simulated**: a "response" is a plain object
> \`{ status, body }\`, and random jitter comes from numbers you pass in. The logic is what a real typed API client runs.

## Worked example: parse, don't cast

\`\`\`ts
type Result<T> = { ok: true; value: T } | { ok: false; error: string };

function parseUser(input: unknown): Result<User> {
  if (typeof input !== 'object' || input === null) return { ok: false, error: 'not an object' };   // 1
  const o = input as Record<string, unknown>;                                                      // 2
  if (typeof o.id !== 'number') return { ok: false, error: 'id must be a number' };              // 3
  if (typeof o.name !== 'string') return { ok: false, error: 'name must be a string' };          // 4
  return { ok: true, value: { id: o.id, name: o.name } };                                         // 5
}
\`\`\`

Line 1 rejects \`null\`, strings, and arrays-of-nothing before any property access. Line 2 is the one safe cast: from
\`unknown\` to "some object whose fields we have not trusted yet". Lines 3 and 4 *narrow* each field, and line 5 builds a
fresh \`User\` with only the fields we checked, so a server that starts sending \`passwordHash\` does not leak it into
state. The caller must switch on \`ok\`, so the compiler forces it to handle a bad payload.

## Flaky networks need a richer union

At scale, some fraction of requests always fails: a phone enters a tunnel, a load balancer drains a server, a dependency
times out. The four-state union from the fetch lessons needs two refinements:

- **refreshing**: we have data and are fetching newer data. Going back to \`loading\` would blank the screen on every refetch.
- **failure with stale data**: the refetch failed, but the old data is still worth showing next to an error banner.

And errors need a type: a \`503\` or a dropped connection is *retryable*, a \`401\` needs re-authentication, a \`422\` will
fail identically forever. Retrying the wrong class multiplies load during an outage; that is how one sick service takes
down its neighbours.

## Common mistakes

- \`as User[]\` on a response: the type says "safe" while the value can be anything.
- Retrying every error, including 400/422, and retrying immediately without backoff or jitter (synchronized retry storms).
- Renaming a field in one deploy: old clients break. Make changes **additive**, then remove the old field later.
- Collapsing "refreshing" into "loading", so every background refetch flashes a spinner.
- Building cache keys from object property order: \`{a, b}\` and \`{b, a}\` become two cache entries for one query.
`,
  [
    quiz({
      slug: 'quiz-types-erased',
      title: 'What does `as` protect?',
      skills: [SD, 'type-narrowing'],
      prompt: 'A client does `const order = (await res.json()) as Order;` What protects the app if the server sends `{ total: "12.50" }` instead of a number?',
      options: [
        'The compiler emits a runtime check for `as`, which throws a TypeError on the string',
        'Nothing: `as` is erased, so the string flows into state',
        'React rejects props of the wrong type',
        '`res.json()` coerces each field to the type named in `as`, so total becomes 12.5',
      ],
      answer: 1,
      hints: ['What does the transpiled JavaScript look like?'],
      explanation:
        'Type assertions disappear when TypeScript compiles to JavaScript, so the wrong shape sits in state until something crashes later. Only a runtime check at the boundary (a parser returning a Result) actually protects state, and it fails close to the cause instead of three components away.',
    }),
    quiz({
      slug: 'quiz-version-skew',
      title: 'Rolling deploys and old tabs',
      skills: [SD, 'type-narrowing'],
      prompt:
        'The API team wants to rename `name` to `displayName` on `/users/:id`. Browser tabs stay open for days, and deploys roll out server by server. What is the safe plan?',
      options: [
        'Rename it in one deploy; clients will reload eventually',
        'Add `displayName` next to `name`, read `displayName ?? name`, remove `name` last',
        'Ship clients that read `displayName` first, then rename the field in one server deploy',
        'Make the field optional in the interface',
      ],
      answer: 1,
      hints: ['During the rollout, which server versions can an old tab talk to?'],
      explanation:
        'Expand, migrate, contract: the same pattern as database migrations, applied to an API contract. A tolerant reader handles both shapes, so neither old servers nor old clients break while versions are mixed. `name` is removed only after old clients are gone. Shipping `displayName`-only clients first breaks them against servers the rollout has not reached yet.',
    }),
    quiz({
      slug: 'quiz-refreshing-state',
      title: 'Why a refreshing variant?',
      skills: [SD, 'discriminated-unions'],
      prompt: 'Why does a production `RemoteData<T>` union often have `{ status: "refreshing"; data: T }` instead of reusing `{ status: "loading" }` for refetches?',
      options: [
        'So a refetch keeps showing the current data, and the type proves it is there',
        'Because a union can have only one payload-free variant, and `idle` already is one',
        'To make the reducer shorter',
        'Because refetches never fail',
      ],
      answer: 0,
      hints: ['What does the user see during a refetch if the state goes back to loading?'],
      explanation:
        'Refetches happen constantly (focus, polling, invalidation). Carrying `data` in a refreshing variant keeps the screen stable instead of flashing a spinner, and because the variant requires `data: T`, a component that switches on status can render it without a null check.',
    }),
    quiz({
      slug: 'quiz-retry-which',
      title: 'Which failures deserve a retry?',
      skills: [SD, 'reliability'],
      prompt: 'Which set of outcomes should a typed API client retry automatically (with backoff)?',
      options: [
        '400 Bad Request, 404 Not Found, and 422',
        'A dropped connection, 429, and 503',
        '401 and 403',
        'Every non-2xx status',
      ],
      answer: 1,
      hints: ['Will the same request succeed if sent again in a moment?'],
      explanation:
        'Network drops, rate limiting (429), and temporary unavailability (503) are transient. 4xx validation errors fail the same way forever, and 401/403 need new credentials, not repetition. Retrying permanent errors only adds load during an incident.',
    }),
    outputEx({
      slug: 'output-remote-labels',
      title: 'Predict the output: rendering every RemoteData variant',
      language: 'ts',
      skills: [SD, 'discriminated-unions'],
      code: code`
        type RemoteData<T> =
          | { status: 'idle' }
          | { status: 'loading' }
          | { status: 'refreshing'; data: T }
          | { status: 'success'; data: T }
          | { status: 'failure'; error: string; data: T | null };

        function label(s: RemoteData<string[]>): string {
          switch (s.status) {
            case 'idle': return 'idle';
            case 'loading': return 'spinner';
            case 'refreshing': return s.data.length + ' items (updating)';
            case 'success': return s.data.length + ' items';
            case 'failure': return s.data ? 'stale ' + s.data.length + ' + banner: ' + s.error : 'error: ' + s.error;
          }
        }
        const states: RemoteData<string[]>[] = [
          { status: 'loading' },
          { status: 'success', data: ['a', 'b'] },
          { status: 'refreshing', data: ['a', 'b'] },
          { status: 'failure', error: 'timeout', data: ['a', 'b'] },
          { status: 'failure', error: '503', data: null },
        ];
        for (const s of states) console.log(label(s));
      `,
      hints: ['Follow each status to its case; for failure check whether data is null.'],
      explanation:
        'A failed refresh still has the previous data, so the UI shows it with an error banner; only a failure with no data shows a bare error. Each variant carries exactly the fields its rendering needs, so the switch never touches a field that might be missing.',
    }),
    outputEx({
      slug: 'output-backoff-jitter',
      title: 'Predict the output: backoff with injected jitter',
      language: 'ts',
      skills: [SD, 'reliability'],
      code: code`
        function backoff(attempt: number, base: number, cap: number, rand: number): number {
          return Math.floor(rand * Math.min(cap, base * 2 ** attempt));
        }
        const rands = [0.5, 0.5, 0.25, 0.9, 0.1];
        console.log(rands.map((r, attempt) => backoff(attempt, 100, 1000, r)).join(' '));
      `,
      hints: ['Ceilings are 100, 200, 400, 800, then capped at 1000.'],
      explanation:
        'The ceilings double (100, 200, 400, 800) until the cap (1000); jitter picks a point below each ceiling: 50, 100, 100, 720, 100. Jitter spreads thousands of clients that failed at the same instant so their retries do not hit the recovering server in one synchronized wave.',
    }),
    tsFnEx({
      slug: 'parse-user',
      title: 'Parse a user at the boundary',
      skills: [SD, 'type-narrowing'],
      prompt: code`
        Export \`parseUser(input: unknown): Result<User>\` where
        \`type User = { id: number; name: string; email: string | null }\` and
        \`type Result<T> = { ok: true; value: T } | { ok: false; error: string }\`.
        - Not a non-null object (or an array): \`{ ok: false, error: 'not an object' }\`
        - \`id\` not a number: \`error: 'bad id'\`; \`name\` not a string: \`error: 'bad name'\` (check in that order)
        - \`email\` may be a string, \`null\`, or **missing** (an older API version omits it; treat missing as \`null\`); anything else: \`error: 'bad email'\`
        - Success returns a fresh object with ONLY id, name, email (extra fields like \`passwordHash\` are dropped).
      `,
      fn: 'parseUser',
      cases: [
        { args: [{ id: 1, name: 'Ada', email: 'a@x.io' }], expect: { ok: true, value: { id: 1, name: 'Ada', email: 'a@x.io' } } },
        { args: [{ id: 2, name: 'Bo' }], expect: { ok: true, value: { id: 2, name: 'Bo', email: null } } },
        { args: [{ id: 3, name: 'Cy', email: null, passwordHash: 'h' }], expect: { ok: true, value: { id: 3, name: 'Cy', email: null } } },
        { args: [{ id: '4', name: 'Di' }], expect: { ok: false, error: 'bad id' } },
        { args: [{ id: 5, name: 7 }], expect: { ok: false, error: 'bad name' } },
        { args: [{ id: 6, name: 'Ed', email: 42 }], expect: { ok: false, error: 'bad email' } },
        { args: [null], expect: { ok: false, error: 'not an object' } },
        { args: [[1, 2]], expect: { ok: false, error: 'not an object' } },
        { args: ['user'], expect: { ok: false, error: 'not an object' } },
      ],
      starter: code`
        type User = { id: number; name: string; email: string | null };
        type Result<T> = { ok: true; value: T } | { ok: false; error: string };

        export function parseUser(input: unknown): Result<User> {
          // your code here
          return { ok: false, error: 'todo' };
        }
      `,
      solution: code`
        type User = { id: number; name: string; email: string | null };
        type Result<T> = { ok: true; value: T } | { ok: false; error: string };

        export function parseUser(input: unknown): Result<User> {
          if (typeof input !== 'object' || input === null || Array.isArray(input)) return { ok: false, error: 'not an object' };
          const o = input as Record<string, unknown>;
          if (typeof o.id !== 'number') return { ok: false, error: 'bad id' };
          if (typeof o.name !== 'string') return { ok: false, error: 'bad name' };
          const email = o.email === undefined ? null : o.email;
          if (email !== null && typeof email !== 'string') return { ok: false, error: 'bad email' };
          return { ok: true, value: { id: o.id, name: o.name, email } };
        }
      `,
      hints: ['Reject non-objects, null, and arrays first.', 'Normalize a missing email to null before checking its type.'],
      explanation:
        'Parsing at the boundary turns an untrusted `unknown` into a value the rest of the app can trust. Treating a missing field as null is a tolerant reader: the client works against both the old API version (no email) and the new one, which is exactly what a rolling deploy requires.',
    }),
    tsFnEx({
      slug: 'classify-status',
      title: 'Classify a response for retry policy',
      skills: [SD, 'reliability'],
      prompt: code`
        Export \`classify(status: number | null): 'ok' | 'retry' | 'auth' | 'fatal'\`.
        - \`null\` means the connection dropped or timed out: \`'retry'\`
        - 200-299: \`'ok'\`
        - 408, 429, and every status >= 500: \`'retry'\`
        - 401: \`'auth'\` (refresh credentials, do not repeat blindly)
        - anything else (other 4xx, 3xx, 1xx): \`'fatal'\`
      `,
      fn: 'classify',
      cases: [
        { args: [200], expect: 'ok' },
        { args: [204], expect: 'ok' },
        { args: [null], expect: 'retry' },
        { args: [503], expect: 'retry' },
        { args: [429], expect: 'retry' },
        { args: [408], expect: 'retry' },
        { args: [401], expect: 'auth' },
        { args: [422], expect: 'fatal' },
        { args: [404], expect: 'fatal' },
        { args: [304], expect: 'fatal' },
      ],
      starter: code`
        type Outcome = 'ok' | 'retry' | 'auth' | 'fatal';
        export function classify(status: number | null): Outcome {
          // your code here
          return 'fatal';
        }
      `,
      solution: code`
        type Outcome = 'ok' | 'retry' | 'auth' | 'fatal';
        export function classify(status: number | null): Outcome {
          if (status === null) return 'retry';
          if (status >= 200 && status < 300) return 'ok';
          if (status === 408 || status === 429 || status >= 500) return 'retry';
          if (status === 401) return 'auth';
          return 'fatal';
        }
      `,
      hints: ['Handle null before any numeric comparison.', 'Order the checks: ok range, retryable set, 401, then everything else.'],
      explanation:
        'A closed union of outcomes lets every caller switch exhaustively. Classifying first and acting second keeps the retry policy in one place, so the whole app agrees on what is transient.',
    }),
    tsFnEx({
      slug: 'backoff-delay',
      title: 'Exponential backoff with full jitter',
      skills: [SD, 'reliability'],
      prompt: code`
        Export \`backoffDelay(attempt: number, base: number, cap: number, rand: number): number\`.
        The ceiling is \`min(cap, base * 2 ** attempt)\`; the delay is \`Math.floor(rand * ceiling)\`.
        \`rand\` is a number in [0, 1) passed in by the caller (an injected random source keeps this testable).
        This is the retry helper from **Asynchronous JavaScript** with the jitter made explicit.
      `,
      fn: 'backoffDelay',
      cases: [
        { args: [0, 100, 5000, 0.5], expect: 50 },
        { args: [3, 100, 5000, 0.5], expect: 400 },
        { args: [10, 100, 5000, 0.999], expect: 4995 },
        { args: [2, 250, 800, 0], expect: 0 },
        { args: [4, 1, 100, 0.75], expect: 12 },
      ],
      starter: code`
        export function backoffDelay(attempt: number, base: number, cap: number, rand: number): number {
          // your code here
          return base;
        }
      `,
      solution: code`
        export function backoffDelay(attempt: number, base: number, cap: number, rand: number): number {
          const ceiling = Math.min(cap, base * 2 ** attempt);
          return Math.floor(rand * ceiling);
        }
      `,
      hints: ['Compute the ceiling first, capped.', 'Multiply by rand and floor.'],
      explanation:
        'Exponential growth backs clients off quickly during an outage; the cap bounds the worst wait; full jitter de-synchronizes clients that failed together. Taking `rand` as a parameter means tests can pin exact delays.',
    }),
    tsPureFnEx({
      slug: 'remote-reducer',
      title: 'A RemoteData reducer that survives refetches',
      skills: [SD, 'discriminated-unions'],
      prompt: code`
        Export \`remoteReducer(state, action)\` over
        \`RemoteData<T> = { status: 'idle' } | { status: 'loading' } | { status: 'success'; data: T } | { status: 'refreshing'; data: T } | { status: 'failure'; error: string; data: T | null }\`
        and actions \`{ type: 'fetch' } | { type: 'resolve'; data: T } | { type: 'reject'; error: string }\`.
        - fetch: from success, or failure with non-null data: \`refreshing\` with that data; from idle or failure with null data: \`loading\`; from loading/refreshing: unchanged (single flight).
        - resolve: \`success\` with the new data (from any state).
        - reject: from refreshing: \`failure\` keeping its data; from loading: \`failure\` with data null; otherwise unchanged.
      `,
      fn: 'remoteReducer',
      cases: [
        { args: [{ status: 'idle' }, { type: 'fetch' }], expect: { status: 'loading' } },
        { args: [{ status: 'success', data: [1] }, { type: 'fetch' }], expect: { status: 'refreshing', data: [1] } },
        { args: [{ status: 'failure', error: 'x', data: [1] }, { type: 'fetch' }], expect: { status: 'refreshing', data: [1] } },
        { args: [{ status: 'failure', error: 'x', data: null }, { type: 'fetch' }], expect: { status: 'loading' } },
        { args: [{ status: 'refreshing', data: [1] }, { type: 'fetch' }], expect: { status: 'refreshing', data: [1] } },
        { args: [{ status: 'refreshing', data: [1] }, { type: 'reject', error: 'timeout' }], expect: { status: 'failure', error: 'timeout', data: [1] } },
        { args: [{ status: 'loading' }, { type: 'reject', error: '503' }], expect: { status: 'failure', error: '503', data: null } },
        { args: [{ status: 'refreshing', data: [1] }, { type: 'resolve', data: [1, 2] }], expect: { status: 'success', data: [1, 2] } },
        { args: [{ status: 'success', data: [1] }, { type: 'reject', error: 'late' }], expect: { status: 'success', data: [1] } },
      ],
      starter: code`
        type RemoteData<T> =
          | { status: 'idle' }
          | { status: 'loading' }
          | { status: 'success'; data: T }
          | { status: 'refreshing'; data: T }
          | { status: 'failure'; error: string; data: T | null };
        type Action<T> = { type: 'fetch' } | { type: 'resolve'; data: T } | { type: 'reject'; error: string };

        export function remoteReducer<T>(state: RemoteData<T>, action: Action<T>): RemoteData<T> {
          // your code here
          return state;
        }
      `,
      solution: code`
        type RemoteData<T> =
          | { status: 'idle' }
          | { status: 'loading' }
          | { status: 'success'; data: T }
          | { status: 'refreshing'; data: T }
          | { status: 'failure'; error: string; data: T | null };
        type Action<T> = { type: 'fetch' } | { type: 'resolve'; data: T } | { type: 'reject'; error: string };

        export function remoteReducer<T>(state: RemoteData<T>, action: Action<T>): RemoteData<T> {
          switch (action.type) {
            case 'fetch':
              if (state.status === 'success') return { status: 'refreshing', data: state.data };
              if (state.status === 'failure') return state.data !== null ? { status: 'refreshing', data: state.data } : { status: 'loading' };
              if (state.status === 'idle') return { status: 'loading' };
              return state;
            case 'resolve':
              return { status: 'success', data: action.data };
            case 'reject':
              if (state.status === 'refreshing') return { status: 'failure', error: action.error, data: state.data };
              if (state.status === 'loading') return { status: 'failure', error: action.error, data: null };
              return state;
          }
        }
      `,
      hints: ['Switch on action.type, then narrow on state.status inside each case.', 'Only refreshing and loading can be rejected; a late reject after success is ignored.'],
      explanation:
        'The union makes "refreshing without data" impossible to express, and narrowing on `status` gives typed access to `data` exactly where it exists. Ignoring a reject after success is a small defence against out-of-order responses on a flaky network.',
    }),
    tsFnEx({
      slug: 'render-remote',
      title: 'Render RemoteData as an element tree',
      skills: [SD, 'react-rendering'],
      prompt: code`
        Export \`renderRemote(state: RemoteData<string[]>): El\` (the union from the previous exercise) returning simulated elements
        \`{ type, props, children }\`. Let \`list(items)\` be \`{ type: 'ul', props: {}, children: items.map(i => ({ type: 'li', props: {}, children: [i] })) }\`.
        - idle: \`{ type: 'p', props: {}, children: ['Not loaded'] }\`
        - loading: \`{ type: 'p', props: { role: 'status' }, children: ['Loading'] }\`
        - success: \`list(data)\`
        - refreshing: \`{ type: 'div', props: { 'aria-busy': true }, children: [list(data)] }\` (keep showing data)
        - failure with data: \`{ type: 'div', props: {}, children: [{ type: 'p', props: { role: 'alert' }, children: [error] }, list(data)] }\`
        - failure with null data: \`{ type: 'p', props: { role: 'alert' }, children: [error] }\`
      `,
      fn: 'renderRemote',
      cases: [
        { args: [{ status: 'idle' }], expect: { type: 'p', props: {}, children: ['Not loaded'] } },
        { args: [{ status: 'loading' }], expect: { type: 'p', props: { role: 'status' }, children: ['Loading'] } },
        { args: [{ status: 'success', data: ['a'] }], expect: { type: 'ul', props: {}, children: [{ type: 'li', props: {}, children: ['a'] }] } },
        {
          args: [{ status: 'refreshing', data: ['a', 'b'] }],
          expect: { type: 'div', props: { 'aria-busy': true }, children: [{ type: 'ul', props: {}, children: [{ type: 'li', props: {}, children: ['a'] }, { type: 'li', props: {}, children: ['b'] }] }] },
        },
        {
          args: [{ status: 'failure', error: 'Offline', data: [] }],
          expect: { type: 'div', props: {}, children: [{ type: 'p', props: { role: 'alert' }, children: ['Offline'] }, { type: 'ul', props: {}, children: [] }] },
        },
        { args: [{ status: 'failure', error: '503', data: null }], expect: { type: 'p', props: { role: 'alert' }, children: ['503'] } },
      ],
      starter: code`
        type El = { type: string; props: Record<string, unknown>; children: (El | string)[] };
        type RemoteData<T> =
          | { status: 'idle' }
          | { status: 'loading' }
          | { status: 'success'; data: T }
          | { status: 'refreshing'; data: T }
          | { status: 'failure'; error: string; data: T | null };

        export function renderRemote(state: RemoteData<string[]>): El {
          // your code here
          return { type: 'p', props: {}, children: [] };
        }
      `,
      solution: code`
        type El = { type: string; props: Record<string, unknown>; children: (El | string)[] };
        type RemoteData<T> =
          | { status: 'idle' }
          | { status: 'loading' }
          | { status: 'success'; data: T }
          | { status: 'refreshing'; data: T }
          | { status: 'failure'; error: string; data: T | null };

        const list = (items: string[]): El => ({ type: 'ul', props: {}, children: items.map((i) => ({ type: 'li', props: {}, children: [i] })) });
        const alert = (msg: string): El => ({ type: 'p', props: { role: 'alert' }, children: [msg] });

        export function renderRemote(state: RemoteData<string[]>): El {
          switch (state.status) {
            case 'idle': return { type: 'p', props: {}, children: ['Not loaded'] };
            case 'loading': return { type: 'p', props: { role: 'status' }, children: ['Loading'] };
            case 'success': return list(state.data);
            case 'refreshing': return { type: 'div', props: { 'aria-busy': true }, children: [list(state.data)] };
            case 'failure':
              return state.data === null ? alert(state.error) : { type: 'div', props: {}, children: [alert(state.error), list(state.data)] };
          }
        }
      `,
      hints: ['Write small `list` and `alert` helpers first.', 'An empty array is still data: check `=== null`, not truthiness.'],
      explanation:
        'Graceful degradation is a rendering decision: when the network fails, show what you have plus an honest error. Note the last-but-one case: `data: []` is valid (an empty list), so the check must be against null, not falsiness.',
    }),
    tsFnEx({
      slug: 'upgrade-dto',
      title: 'A tolerant reader for two API versions',
      skills: [SD, 'discriminated-unions'],
      prompt: code`
        During a rolling deploy the client receives both versions of a user DTO:
        \`UserDtoV1 = { v: 1; name: string }\` and \`UserDtoV2 = { v: 2; first: string; last: string | null }\`.
        Export \`toUserVM(dto: UserDtoV1 | UserDtoV2 | { v: number }): { displayName: string; initials: string } | null\`:
        - v1: displayName is \`name\` trimmed; v2: \`first + ' ' + last\` trimmed (null last means just first).
        - initials: the first letter of each space-separated word of displayName, uppercased, at most 2 letters.
        - Any other \`v\` (a future version this client does not know): return \`null\` so the caller can show a fallback.
      `,
      fn: 'toUserVM',
      cases: [
        { args: [{ v: 1, name: '  ada lovelace ' }], expect: { displayName: 'ada lovelace', initials: 'AL' } },
        { args: [{ v: 2, first: 'Grace', last: 'Hopper' }], expect: { displayName: 'Grace Hopper', initials: 'GH' } },
        { args: [{ v: 2, first: 'Linus', last: null }], expect: { displayName: 'Linus', initials: 'L' } },
        { args: [{ v: 1, name: 'Mary Ann Smith' }], expect: { displayName: 'Mary Ann Smith', initials: 'MA' } },
        { args: [{ v: 3, fullName: 'Future' }], expect: null },
      ],
      starter: code`
        type UserDtoV1 = { v: 1; name: string };
        type UserDtoV2 = { v: 2; first: string; last: string | null };
        type UserVM = { displayName: string; initials: string };

        export function toUserVM(dto: UserDtoV1 | UserDtoV2 | { v: number }): UserVM | null {
          // your code here
          return null;
        }
      `,
      solution: code`
        type UserDtoV1 = { v: 1; name: string };
        type UserDtoV2 = { v: 2; first: string; last: string | null };
        type UserVM = { displayName: string; initials: string };

        export function toUserVM(dto: UserDtoV1 | UserDtoV2 | { v: number }): UserVM | null {
          let displayName: string;
          if (dto.v === 1) displayName = (dto as UserDtoV1).name.trim();
          else if (dto.v === 2) {
            const d = dto as UserDtoV2;
            displayName = (d.first + ' ' + (d.last ?? '')).trim();
          } else return null;
          const initials = displayName
            .split(/\\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0].toUpperCase())
            .join('');
          return { displayName, initials };
        }
      `,
      hints: ['Switch on `v`; return null for anything you do not recognize.', 'Split displayName on whitespace, take the first two words, map to uppercase first letters.'],
      explanation:
        'A versioned DTO with a discriminant lets one client serve every server version in a mixed fleet. Returning null for unknown versions (instead of throwing) means a newer server degrades the UI gracefully rather than crashing it.',
    }),
    tsFnEx({
      slug: 'query-key',
      title: 'Stable cache keys for typed queries',
      skills: [SD, 'caching'],
      prompt: code`
        Two components that ask for the same data must produce the same cache key, or the client cache (and any CDN in front
        of the API) stores duplicates. Export \`queryKey(path: string, params: Record<string, string | number | boolean | null>): string\`:
        - Drop params whose value is \`null\`.
        - Sort the remaining keys alphabetically; encode each key and value with \`encodeURIComponent\` (values via \`String(value)\`).
        - Return \`path\` alone when no params remain, else \`path + '?' + k1=v1&k2=v2...\`.
      `,
      fn: 'queryKey',
      cases: [
        { args: ['/todos', { page: 2, done: false }], expect: '/todos?done=false&page=2' },
        { args: ['/todos', { done: false, page: 2 }], expect: '/todos?done=false&page=2' },
        { args: ['/search', { q: 'a b&c', tag: null }], expect: '/search?q=a%20b%26c' },
        { args: ['/me', {}], expect: '/me' },
        { args: ['/x', { only: null }], expect: '/x' },
      ],
      starter: code`
        type Params = Record<string, string | number | boolean | null>;
        export function queryKey(path: string, params: Params): string {
          // your code here
          return path;
        }
      `,
      solution: code`
        type Params = Record<string, string | number | boolean | null>;
        export function queryKey(path: string, params: Params): string {
          const parts = Object.keys(params)
            .filter((k) => params[k] !== null)
            .sort()
            .map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(String(params[k])));
          return parts.length ? path + '?' + parts.join('&') : path;
        }
      `,
      hints: ['Filter out nulls, then sort the keys.', 'Encode both sides of each pair before joining with `&`.'],
      explanation:
        'Canonical keys turn "same question" into "same string", which is what makes deduplication and caching work at every layer: in-memory client cache, HTTP cache, and CDN. Property order is an accident of how an object was built, so it must not leak into the key.',
    }),
    tsFnEx({
      slug: 'batch-ids',
      title: 'Batch per-item requests',
      skills: [SD, 'scalability'],
      prompt: code`
        A list renders 100 rows and each row wants \`/users/:id\`. Instead of 100 requests, collect the ids from one render and
        call \`/users?ids=...\` in batches. Export \`batchIds(ids: number[], max: number): number[][]\`:
        remove duplicates (keep first-seen order), then split into chunks of at most \`max\` ids.
      `,
      fn: 'batchIds',
      cases: [
        { args: [[3, 1, 3, 2, 1], 2], expect: [[3, 1], [2]] },
        { args: [[1, 2, 3, 4], 4], expect: [[1, 2, 3, 4]] },
        { args: [[5, 5, 5], 10], expect: [[5]] },
        { args: [[], 3], expect: [] },
        { args: [[9, 8, 7, 6, 5], 2], expect: [[9, 8], [7, 6], [5]] },
      ],
      starter: code`
        export function batchIds(ids: number[], max: number): number[][] {
          // your code here
          return [ids];
        }
      `,
      solution: code`
        export function batchIds(ids: number[], max: number): number[][] {
          const unique = [...new Set(ids)];
          const out: number[][] = [];
          for (let i = 0; i < unique.length; i += max) out.push(unique.slice(i, i + max));
          return out;
        }
      `,
      hints: ['`[...new Set(ids)]` dedupes while keeping first-seen order.', 'Step through the unique array `max` at a time with slice.'],
      explanation:
        'Batching trades a little latency (waiting to collect ids) for far fewer round trips and far less per-request overhead on the server. This is the DataLoader pattern, and the N+1 query problem from SQL appearing one layer up, between browser and API.',
    }),
    tsPureFnEx({
      slug: 'circuit-breaker',
      title: 'A typed circuit breaker',
      skills: [SD, 'reliability'],
      prompt: code`
        Stop hammering a failing endpoint. Export \`nextCircuit(state, event, opts)\` with
        \`Circuit = { kind: 'closed'; failures: number } | { kind: 'open'; until: number } | { kind: 'half-open' }\`,
        events \`{ type: 'success' } | { type: 'failure'; now: number } | { type: 'tick'; now: number }\`, and \`opts = { threshold, cooldown }\`.
        - closed: success resets failures to 0; failure increments, and at \`threshold\` failures becomes \`{ kind: 'open', until: now + cooldown }\`; tick: unchanged.
        - open: tick with \`now >= until\` becomes half-open; everything else unchanged (no calls are made while open).
        - half-open (one trial call): success becomes closed with 0 failures; failure re-opens until now + cooldown; tick unchanged.
      `,
      fn: 'nextCircuit',
      cases: [
        { args: [{ kind: 'closed', failures: 0 }, { type: 'failure', now: 10 }, { threshold: 3, cooldown: 100 }], expect: { kind: 'closed', failures: 1 } },
        { args: [{ kind: 'closed', failures: 2 }, { type: 'failure', now: 10 }, { threshold: 3, cooldown: 100 }], expect: { kind: 'open', until: 110 } },
        { args: [{ kind: 'closed', failures: 2 }, { type: 'success' }, { threshold: 3, cooldown: 100 }], expect: { kind: 'closed', failures: 0 } },
        { args: [{ kind: 'open', until: 110 }, { type: 'tick', now: 109 }, { threshold: 3, cooldown: 100 }], expect: { kind: 'open', until: 110 } },
        { args: [{ kind: 'open', until: 110 }, { type: 'tick', now: 110 }, { threshold: 3, cooldown: 100 }], expect: { kind: 'half-open' } },
        { args: [{ kind: 'half-open' }, { type: 'failure', now: 200 }, { threshold: 3, cooldown: 50 }], expect: { kind: 'open', until: 250 } },
        { args: [{ kind: 'half-open' }, { type: 'success' }, { threshold: 3, cooldown: 50 }], expect: { kind: 'closed', failures: 0 } },
        { args: [{ kind: 'open', until: 5 }, { type: 'failure', now: 1 }, { threshold: 1, cooldown: 50 }], expect: { kind: 'open', until: 5 } },
      ],
      starter: code`
        type Circuit = { kind: 'closed'; failures: number } | { kind: 'open'; until: number } | { kind: 'half-open' };
        type CircuitEvent = { type: 'success' } | { type: 'failure'; now: number } | { type: 'tick'; now: number };

        export function nextCircuit(state: Circuit, event: CircuitEvent, opts: { threshold: number; cooldown: number }): Circuit {
          // your code here
          return state;
        }
      `,
      solution: code`
        type Circuit = { kind: 'closed'; failures: number } | { kind: 'open'; until: number } | { kind: 'half-open' };
        type CircuitEvent = { type: 'success' } | { type: 'failure'; now: number } | { type: 'tick'; now: number };

        export function nextCircuit(state: Circuit, event: CircuitEvent, opts: { threshold: number; cooldown: number }): Circuit {
          switch (state.kind) {
            case 'closed':
              if (event.type === 'success') return { kind: 'closed', failures: 0 };
              if (event.type === 'failure') {
                const failures = state.failures + 1;
                return failures >= opts.threshold ? { kind: 'open', until: event.now + opts.cooldown } : { kind: 'closed', failures };
              }
              return state;
            case 'open':
              return event.type === 'tick' && event.now >= state.until ? { kind: 'half-open' } : state;
            case 'half-open':
              if (event.type === 'success') return { kind: 'closed', failures: 0 };
              if (event.type === 'failure') return { kind: 'open', until: event.now + opts.cooldown };
              return state;
          }
        }
      `,
      hints: ['Switch on state.kind first, then on event.type.', 'Only the closed state counts failures; open only listens to tick.'],
      explanation:
        'A circuit breaker is a three-state discriminated union, the same modeling you used for reducers in this course. When a backend is down, an open circuit fails fast in the browser instead of adding thousands of doomed requests to the outage, and the half-open trial lets traffic resume once it recovers.',
    }),
    writtenEx({
      slug: 'review-typed-client',
      title: 'Design review: an order history client on mobile networks',
      format: 'pr-review',
      difficulty: 2,
      skills: [SD, 'reliability'],
      prompt: code`
        A PR adds the order-history screen to a mobile web app used on unreliable networks (about 5% of requests time out at peak).
        The API is mid-migration: some servers return \`total_cents\`, newer ones return \`total: { amount, currency }\`.

        ~~~ts
        const [isLoading, setLoading] = useState(false);
        const [isError, setError] = useState(false);
        const [orders, setOrders] = useState<Order[]>([]);

        async function load() {
          setLoading(true);
          for (let i = 0; i < 5; i++) {
            try {
              const res = await fetch('/api/orders');
              setOrders((await res.json()) as Order[]);
              setLoading(false);
              return;
            } catch { /* try again */ }
          }
          setError(true);
        }
        // "Reorder" button: retries POST /api/orders the same way, up to 5 times.
        ~~~

        Write the review: what fails under flaky networks and mixed API versions, and what you would change. Use the techniques from this lesson.
      `,
      starter: 'Boundary and versioning:\n\nState modeling:\n\nRetry policy:\n\nThe reorder button:\n\nTests:\n',
      solution: code`
        Boundary: "as Order[]" checks nothing. With two API versions live, half the responses have total_cents and half have total.amount,
        so totals render as undefined or NaN. Parse the payload into a Result at the boundary with a tolerant reader that accepts both shapes
        and normalizes to one view model, and fails visibly for unknown shapes.
        Also, fetch only throws on network errors: a 503 or 401 response goes straight to res.json() and is treated as success.
        Check res.status and classify it: retryable (network, 408, 429, 5xx), auth (401: refresh, do not loop), fatal (other 4xx).
        State: three independent booleans allow loading and error at once, and isLoading is never reset on failure. Use a RemoteData union
        with refreshing and failure-with-stale-data variants so a refetch keeps showing orders.
        Retry: five immediate retries from every client is a synchronized retry storm during an outage; use exponential backoff with jitter,
        a small cap, and a circuit breaker.
        Reorder: retrying a non-idempotent POST can create duplicate orders when the first request succeeded but the response was lost.
        Send an idempotency key per click (from HTTP and the Full-Stack course) so the server dedupes, and only retry retryable outcomes.
        Tests: a 503 then 200 with injected delays; a 422 is not retried; both DTO versions render the same total; a lost POST response retried with the same key creates one order.
      `,
      rubric: [
        { id: 'boundary', label: 'Replaces the `as Order[]` cast with runtime parsing and a tolerant reader for both total_cents and total.amount.' },
        { id: 'status-check', label: 'Notes that fetch does not throw on HTTP errors and classifies statuses into retryable, auth, and fatal.' },
        { id: 'remote-union', label: 'Replaces the booleans with a discriminated RemoteData union, including keeping stale data on refresh or failure.' },
        { id: 'backoff', label: 'Replaces immediate retries with exponential backoff and jitter (and optionally a circuit breaker), citing retry storms.' },
        { id: 'idempotent-post', label: 'Identifies duplicate orders from retrying POST and requires an idempotency key per user action.' },
        { id: 'tests', label: 'Proposes deterministic tests with injected responses and delays for the failure cases.' },
      ],
      hints: ['What does `fetch` do with a 503 response?', 'If the POST succeeded but the response was lost, what does the retry do?'],
      explanation:
        'The code works on a fast office network and fails in exactly the conditions production guarantees: lost responses, mixed versions, and transient errors at scale. Each fix comes from a technique in this course (parsing at the boundary, discriminated states, typed error classes) combined with idempotency from the HTTP courses.',
    }),
    tsFnEx({
      slug: 'decide-attempt',
      title: 'Decide what to do with one response',
      skills: [SD, 'reliability'],
      prompt: code`
        One step of a typed API client. Export \`decideAttempt(res, attempt, maxRetries)\` where
        \`res = { status: number | null; body?: unknown }\` and attempts count from 0. Return a union:
        - \`{ action: 'done', value: { id, name } }\` when status is 2xx and \`body\` has a numeric \`id\` and string \`name\` (return only those two fields)
        - \`{ action: 'fail', error: 'invalid-body' }\` when status is 2xx but the body does not match
        - for retryable outcomes (null, 408, 429, >= 500): \`{ action: 'retry' }\` if \`attempt < maxRetries\`, else \`{ action: 'fail', error: 'retries-exhausted' }\`
        - 401: \`{ action: 'fail', error: 'unauthorized' }\`
        - any other status: \`{ action: 'fail', error: 'http-' + status }\`
      `,
      fn: 'decideAttempt',
      cases: [
        { args: [{ status: 200, body: { id: 1, name: 'Ada', extra: true } }, 0, 2], expect: { action: 'done', value: { id: 1, name: 'Ada' } } },
        { args: [{ status: 200, body: { id: '1', name: 'Ada' } }, 0, 2], expect: { action: 'fail', error: 'invalid-body' } },
        { args: [{ status: 200, body: null }, 0, 2], expect: { action: 'fail', error: 'invalid-body' } },
        { args: [{ status: null }, 1, 2], expect: { action: 'retry' } },
        { args: [{ status: 503 }, 2, 2], expect: { action: 'fail', error: 'retries-exhausted' } },
        { args: [{ status: 429 }, 0, 0], expect: { action: 'fail', error: 'retries-exhausted' } },
        { args: [{ status: 401 }, 0, 3], expect: { action: 'fail', error: 'unauthorized' } },
        { args: [{ status: 404 }, 0, 3], expect: { action: 'fail', error: 'http-404' } },
      ],
      starter: code`
        type Decision = { action: 'done'; value: { id: number; name: string } } | { action: 'retry' } | { action: 'fail'; error: string };

        export function decideAttempt(res: { status: number | null; body?: unknown }, attempt: number, maxRetries: number): Decision {
          // your code here
          return { action: 'retry' };
        }
      `,
      solution: code`
        type Decision = { action: 'done'; value: { id: number; name: string } } | { action: 'retry' } | { action: 'fail'; error: string };

        export function decideAttempt(res: { status: number | null; body?: unknown }, attempt: number, maxRetries: number): Decision {
          const s = res.status;
          if (s !== null && s >= 200 && s < 300) {
            const b = res.body as Record<string, unknown> | null | undefined;
            if (typeof b === 'object' && b !== null && typeof b.id === 'number' && typeof b.name === 'string')
              return { action: 'done', value: { id: b.id, name: b.name } };
            return { action: 'fail', error: 'invalid-body' };
          }
          if (s === null || s === 408 || s === 429 || s >= 500)
            return attempt < maxRetries ? { action: 'retry' } : { action: 'fail', error: 'retries-exhausted' };
          if (s === 401) return { action: 'fail', error: 'unauthorized' };
          return { action: 'fail', error: 'http-' + s };
        }
      `,
      hints: ['Handle the 2xx branch first and validate the body there.', 'The retry decision depends on `attempt < maxRetries`.'],
      explanation:
        'This is a single step of the retry loop: classification, boundary parsing, and a retry budget, expressed as a typed decision. Keeping the decision pure means the loop that sleeps and refetches can stay tiny, and the policy can be tested exhaustively.',
    }),
    tsFnEx({
      slug: 'retry-client-challenge',
      title: 'Challenge: a typed request with retries over a flaky network',
      difficulty: 3,
      skills: [SD, 'reliability'],
      prompt: code`
        Simulate a whole typed request. Export \`runRequest(responses, opts)\`:
        - \`responses\` is the sequence the network will produce: attempt i receives \`responses[i]\` (\`{ status: number | null; body?: unknown }\`).
        - \`opts = { maxRetries, base, cap, rands }\`; \`rands[i]\` is the injected random number for the delay after failed attempt i.

        Loop over attempts starting at 0:
        1. Classify the status: 2xx ok; null, 408, 429, >= 500 retryable; 401 auth; else fatal.
        2. ok: parse the body as \`{ id: number; name: string }\` (only those fields). Valid: finish with \`{ status: 'success', data }\`; invalid: \`{ status: 'failure', error: 'invalid-body' }\`.
        3. retryable: if \`attempt < maxRetries\`, wait \`Math.floor(rands[attempt] * Math.min(cap, base * 2 ** attempt))\` (record it) and try the next attempt;
           otherwise finish with \`{ status: 'failure', error: 'retries-exhausted' }\`.
        4. auth: \`{ status: 'failure', error: 'unauthorized' }\`; fatal: \`{ status: 'failure', error: 'http-' + status }\`.

        Return \`{ state, attempts, waited }\`: the final RemoteData, how many responses were consumed, and the list of delays waited.
      `,
      fn: 'runRequest',
      cases: [
        {
          args: [[{ status: 200, body: { id: 7, name: 'Ada', role: 'x' } }], { maxRetries: 3, base: 100, cap: 1000, rands: [0.5, 0.5, 0.5] }],
          expect: { state: { status: 'success', data: { id: 7, name: 'Ada' } }, attempts: 1, waited: [] },
        },
        {
          args: [[{ status: null }, { status: 503 }, { status: 200, body: { id: 1, name: 'Bo' } }], { maxRetries: 3, base: 100, cap: 1000, rands: [0.5, 0.25, 0.9] }],
          expect: { state: { status: 'success', data: { id: 1, name: 'Bo' } }, attempts: 3, waited: [50, 50] },
        },
        {
          args: [[{ status: 503 }, { status: 503 }, { status: 503 }], { maxRetries: 2, base: 400, cap: 1000, rands: [1 - 1e-9, 0.5, 0.5] }],
          expect: { state: { status: 'failure', error: 'retries-exhausted' }, attempts: 3, waited: [399, 400] },
        },
        {
          args: [[{ status: 429 }, { status: 422 }, { status: 200, body: { id: 1, name: 'x' } }], { maxRetries: 5, base: 10, cap: 100, rands: [0.5, 0.5, 0.5] }],
          expect: { state: { status: 'failure', error: 'http-422' }, attempts: 2, waited: [5] },
        },
        {
          args: [[{ status: 500 }, { status: 401 }], { maxRetries: 5, base: 10, cap: 100, rands: [0, 0] }],
          expect: { state: { status: 'failure', error: 'unauthorized' }, attempts: 2, waited: [0] },
        },
        {
          args: [[{ status: 204 }], { maxRetries: 1, base: 10, cap: 100, rands: [0.5] }],
          expect: { state: { status: 'failure', error: 'invalid-body' }, attempts: 1, waited: [] },
        },
      ],
      starter: code`
        type Res = { status: number | null; body?: unknown };
        type User = { id: number; name: string };
        type Final = { status: 'success'; data: User } | { status: 'failure'; error: string };
        type Opts = { maxRetries: number; base: number; cap: number; rands: number[] };

        export function runRequest(responses: Res[], opts: Opts): { state: Final; attempts: number; waited: number[] } {
          const waited: number[] = [];
          // your code here
          return { state: { status: 'failure', error: 'todo' }, attempts: 0, waited };
        }
      `,
      solution: code`
        type Res = { status: number | null; body?: unknown };
        type User = { id: number; name: string };
        type Final = { status: 'success'; data: User } | { status: 'failure'; error: string };
        type Opts = { maxRetries: number; base: number; cap: number; rands: number[] };
        type Outcome = 'ok' | 'retry' | 'auth' | 'fatal';

        function classify(s: number | null): Outcome {
          if (s === null) return 'retry';
          if (s >= 200 && s < 300) return 'ok';
          if (s === 408 || s === 429 || s >= 500) return 'retry';
          if (s === 401) return 'auth';
          return 'fatal';
        }

        function parseUser(body: unknown): User | null {
          if (typeof body !== 'object' || body === null) return null;
          const o = body as Record<string, unknown>;
          return typeof o.id === 'number' && typeof o.name === 'string' ? { id: o.id, name: o.name } : null;
        }

        export function runRequest(responses: Res[], opts: Opts): { state: Final; attempts: number; waited: number[] } {
          const waited: number[] = [];
          for (let attempt = 0; ; attempt++) {
            const res = responses[attempt];
            const done = (state: Final) => ({ state, attempts: attempt + 1, waited });
            switch (classify(res.status)) {
              case 'ok': {
                const user = parseUser(res.body);
                return done(user ? { status: 'success', data: user } : { status: 'failure', error: 'invalid-body' });
              }
              case 'retry':
                if (attempt >= opts.maxRetries) return done({ status: 'failure', error: 'retries-exhausted' });
                waited.push(Math.floor(opts.rands[attempt] * Math.min(opts.cap, opts.base * 2 ** attempt)));
                break;
              case 'auth':
                return done({ status: 'failure', error: 'unauthorized' });
              case 'fatal':
                return done({ status: 'failure', error: 'http-' + res.status });
            }
          }
        }
      `,
      hints: [
        'Write `classify` and `parseUser` helpers first; the loop then just switches on the outcome.',
        'attempts is attempt + 1 at the moment you finish; waited only grows on a retry.',
        'Case 3: delays 399 (0.999... x 400) and 400 (0.5 x 800), then attempt 2 exhausts maxRetries = 2.',
      ],
      explanation:
        'Classification, boundary parsing, a retry budget, and jittered exponential backoff combine into a client that behaves well both for one user and for a million: permanent failures stop immediately, transient ones back off without synchronizing, and no unvalidated payload ever reaches state. Every input that real life makes random (network outcomes, jitter) is injected, so the policy is fully testable.',
    }),
  ]
);
