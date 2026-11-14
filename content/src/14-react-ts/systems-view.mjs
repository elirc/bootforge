// Systems view: typed React data layers over flaky networks and versioned services.
// Networks, servers, and clocks are SIMULATED with plain data; random sources are injected.
import { lesson, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { tsFnEx, tsPureFnEx } from './_shared.mjs';

const SD = 'system-design';

export default lesson(
  'systems-view',
  'Systems view: typed React data at scale',
  `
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
        { args: [{ status: 300, body: { id: 1, name: 'Ada' } }, 0, 3], expect: { action: 'fail', error: 'http-300' } },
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
        {
          args: [[{ status: 300, body: { id: 1, name: 'x' } }], { maxRetries: 1, base: 10, cap: 100, rands: [0.5] }],
          expect: { state: { status: 'failure', error: 'http-300' }, attempts: 1, waited: [] },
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
