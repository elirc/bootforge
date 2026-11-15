import { lesson, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { fetchExtras } from './w16-key-ideas.mjs';

// Extra hidden cases shared by the fetchReducer drills (wave 17 d2+ floor): the same reducer must handle them all.
const FETCH_EXTRA = [
  { args: [{ status: 'idle' }, { type: 'request' }], expect: { status: 'loading' }, label: 'request starts loading' },
  { args: [{ status: 'loading' }, { type: 'failure', error: 'E' }], expect: { status: 'error', error: 'E' }, label: 'failure stores the error' },
  { args: [{ status: 'error', error: 'x' }, { type: 'success', data: [2] }], expect: { status: 'success', data: [2] }, label: 'success replaces an error' },
  { args: [{ status: 'success', data: [1] }, { type: 'reset' }], expect: { status: 'idle' }, label: 'reset drops data' },
];

export default lesson(
  'fetch-lifecycle',
  'Fetching: States, Reducers, and Races',
  `
## Model the lifecycle, not the booleans

A fetch has four honest states. Model them as a **discriminated union** — one \`status\` field that determines which other fields exist:

\`\`\`js
{ status: 'idle' }
{ status: 'loading' }
{ status: 'success', data }
{ status: 'error', error }
\`\`\`

Compare with the boolean soup \`{ isLoading, data, error }\`: it has 8 combinations, of which several are nonsense (\`isLoading && error\`? data AND error?). The union makes illegal states unrepresentable — the UI is a switch on \`status\` and nothing else.

Transitions belong in a reducer:

\`\`\`js
function fetchReducer(state, action) {
  switch (action.type) {
    case 'request': return { status: 'loading' };
    case 'success': return { status: 'success', data: action.data };
    case 'failure': return { status: 'error', error: action.error };
    case 'reset':   return { status: 'idle' };
    default:        return state;
  }
}
\`\`\`

Each case returns a **complete new state** — note how \`success\` does not need to "clear" a previous error: the union never carried both.

## The race

Fire a fetch for user 1, the user clicks user 2, fetch 2 resolves FIRST, then fetch 1 lands… and overwrites the screen with stale data. The guard: tag each request with an id and **ignore any response that is not the latest**:

\`\`\`js
let latest = 0;
async function load(q) {
  const id = ++latest;
  const data = await fetchData(q);
  if (id !== latest) return;   // a newer request started — drop this response
  show(data);
}
\`\`\`

### Common mistakes

- Booleans that can contradict each other instead of one status.
- Forgetting that \`error → loading\` on retry (the request case clears the error by replacing the whole state).
- Guarding the race with \`if (loading)\` — blocking new requests instead of ignoring stale responses.
`,
  [
    quiz({
      slug: 'quiz-union-vs-booleans',
      prompt:
        'Why is `{ status: "loading" } | { status: "success", data }` better than `{ isLoading: boolean, data: any, error: any }`?',
      options: [
        'It uses less memory',
        'Impossible combinations, like loading plus error, cannot be written',
        'It avoids re-renders',
        'Booleans are slower to compare than strings when React diffs the state',
      ],
      answer: 1,
      explanation:
        'With independent booleans the type allows 8 states but only ~4 are meaningful; sooner or later the UI hits `isLoading && error` and renders a spinner over an error banner. The discriminated union has exactly the 4 legal states, so every consumer is a total switch over `status`.',
    }),
    quiz({
      slug: 'quiz-race-fix',
      prompt:
        'Search results sometimes show matches for the PREVIOUS query when responses arrive out of order. What is the standard fix?',
      options: [
        'Debounce the input so requests never overlap',
        'Tag requests with an increasing id; ignore all but the latest',
        'Disable the input while a request is in flight',
        'Sort the responses by timestamp before rendering them, newest response first',
      ],
      answer: 1,
      explanation:
        'Out-of-order arrival is a race; the cure is to drop stale responses, which the request-id (or an AbortController / effect-cleanup "ignore" flag) does precisely. Debouncing reduces overlap but cannot eliminate it; disabling the input trades correctness for terrible UX.',
    }),
    outputEx({
      slug: 'output-fetch-trace',
      title: 'Predict the output: a lifecycle trace',
      code: code`
        function fetchReducer(state, action) {
          switch (action.type) {
            case 'request': return { status: 'loading' };
            case 'success': return { status: 'success', data: action.data };
            case 'failure': return { status: 'error', error: action.error };
            case 'reset': return { status: 'idle' };
            default: return state;
          }
        }
        let s = { status: 'idle' };
        for (const a of [
          { type: 'request' },
          { type: 'failure', error: 'timeout' },
          { type: 'request' },
          { type: 'success', data: 'users' },
        ]) {
          s = fetchReducer(s, a);
          console.log(s.status);
        }
      `,
      difficulty: 1,
      hints: ['Just follow each action to its case.'],
      explanation:
        'loading → error → loading → success. The second `request` is the retry: it REPLACES the error state entirely, no `error: null` cleanup field needed — the biggest practical win of whole-state transitions over field patching.',
    }),
    ...variants(
      [
        {
          slug: 'fetch-request',
          act: { type: 'request' },
          from: { status: 'idle' },
          to: { status: 'loading' },
          note: 'request from idle',
        },
        {
          slug: 'fetch-retry',
          act: { type: 'request' },
          from: { status: 'error', error: 'timeout' },
          to: { status: 'loading' },
          note: 'retry from error — the error vanishes because the whole state is replaced',
        },
        {
          slug: 'fetch-success',
          act: { type: 'success', data: ['a', 'b'] },
          from: { status: 'loading' },
          to: { status: 'success', data: ['a', 'b'] },
          note: 'success carries the payload into state',
        },
        {
          slug: 'fetch-failure',
          act: { type: 'failure', error: 'HTTP 500' },
          from: { status: 'loading' },
          to: { status: 'error', error: 'HTTP 500' },
          note: 'failure carries the error message',
        },
        {
          slug: 'fetch-reset',
          act: { type: 'reset' },
          from: { status: 'success', data: [1] },
          to: { status: 'idle' },
          note: 'reset drops everything back to idle',
        },
        {
          slug: 'fetch-unknown',
          act: { type: 'retry-eventually' },
          from: { status: 'loading' },
          to: { status: 'loading' },
          note: 'unknown actions pass the state through',
        },
      ],
      (p, i) =>
        fnEx({
          slug: p.slug,
          title: `fetchReducer: ${p.note.split(' — ')[0]}`,
          prompt: code`
            Export \`fetchReducer(state, action)\` over the union
            \`{status:'idle'} | {status:'loading'} | {status:'success', data} | {status:'error', error}\` with actions
            \`{type:'request'}\`, \`{type:'success', data}\`, \`{type:'failure', error}\`, \`{type:'reset'}\`; unknown types return the state unchanged. Each case returns a complete new state object (no extra fields from the old state).
            This drill checks: ${p.note}.
          `,
          fn: 'fetchReducer',
          cases: [{ args: [p.from, p.act], expect: p.to }, ...FETCH_EXTRA.filter((c) => c.args[1].type !== p.act.type).slice(0, 2)],
          difficulty: i < 2 ? 1 : 2,
          starter: code`
            export function fetchReducer(state, action) {
              // switch on action.type: return a complete new state for each known action,
              // and decide what an unknown action should return
            }
          `,
          solution: code`
            export function fetchReducer(state, action) {
              switch (action.type) {
                case 'request': return { status: 'loading' };
                case 'success': return { status: 'success', data: action.data };
                case 'failure': return { status: 'error', error: action.error };
                case 'reset': return { status: 'idle' };
                default: return state;
              }
            }
          `,
          hints: [
            'Four cases + default. Each returns a fresh object literal for the target state.',
            `For this drill: ${p.note}.`,
          ],
          explanation: `The transition under test: ${p.note}. Because every case builds the ENTIRE next state from scratch, no case ever needs to know what the previous state looked like — request from idle and request from error are the same line of code.`,
        })
    ),
    fnEx({
      slug: 'render-status',
      title: 'Render from the union',
      prompt: code`
        Export \`statusMessage(state)\` over the same union, returning what the UI shows:
        - idle → \`'Type to search'\`
        - loading → \`'Loading…'\`
        - success → \`'N results'\` where N is \`state.data.length\`
        - error → \`'Error: '\` + state.error
      `,
      fn: 'statusMessage',
      cases: [
        { args: [{ status: 'idle' }], expect: 'Type to search' },
        { args: [{ status: 'loading' }], expect: 'Loading…' },
        { args: [{ status: 'success', data: ['a', 'b'] }], expect: '2 results' },
        { args: [{ status: 'error', error: 'HTTP 500' }], expect: 'Error: HTTP 500' },
      ],
      difficulty: 2,
      starter: 'export function statusMessage(state) {\n  // your code here\n}\n',
      solution: code`
        export function statusMessage(state) {
          switch (state.status) {
            case 'idle': return 'Type to search';
            case 'loading': return 'Loading…';
            case 'success': return state.data.length + ' results';
            default: return 'Error: ' + state.error;
          }
        }
      `,
      hints: ['Switch on state.status; each branch may safely use the fields that exist in that branch.', "success: state.data.length + ' results'; error: 'Error: ' + state.error; idle and loading return fixed strings."],
      explanation:
        'The payoff of the union: inside the success branch, `data` is guaranteed to exist; inside error, `error` is. There is no defensive `data?.length ?? 0` anywhere because the type of the state already told you which fields are real.',
    }),
    codeEx({
      slug: 'async-load-success',
      title: 'Dispatch around an async call',
      prompt: code`
        Export \`async load(fetcher, dispatch)\`:
        - dispatch \`{ type: 'request' }\`,
        - then \`await fetcher()\`,
        - on resolve dispatch \`{ type: 'success', data }\` with the resolved value,
        - on reject dispatch \`{ type: 'failure', error }\` with the rejection's \`.message\`.
        Never let the rejection escape (the function itself always resolves).
      `,
      difficulty: 2,
      starter: 'export async function load(fetcher, dispatch) {\n  // your code here\n}\n',
      solution: code`
        export async function load(fetcher, dispatch) {
          dispatch({ type: 'request' });
          try {
            const data = await fetcher();
            dispatch({ type: 'success', data });
          } catch (err) {
            dispatch({ type: 'failure', error: err.message });
          }
        }
      `,
      tests: [
        {
          name: 'success path dispatches request then success',
          code: `
            assert.equal(typeof mod.load, 'function', 'export load');
            const seen = [];
            await mod.load(async () => { return [1, 2]; }, (a) => seen.push(a));
            assert.deepStrictEqual(seen, [{ type: 'request' }, { type: 'success', data: [1, 2] }]);
          `,
        },
        {
          name: 'failure path dispatches request then failure',
          code: `
            const seen = [];
            await mod.load(async () => { throw new Error('boom'); }, (a) => seen.push(a));
            assert.deepStrictEqual(seen, [{ type: 'request' }, { type: 'failure', error: 'boom' }]);
          `,
        },
        {
          name: 'the returned promise never rejects',
          code: `
            let rejected = false;
            await mod.load(async () => { throw new Error('x'); }, () => {}).catch(() => { rejected = true; });
            assert.equal(rejected, false, 'load must swallow the fetch error after dispatching failure');
          `,
        },
      ],
      hints: [
        'request BEFORE the await; try/catch around the await.',
        'err.message, not err, goes into the action.',
      ],
      explanation:
        'This is the glue between the async world and the reducer: side effects live in an async function, but every observable outcome flows through dispatched actions, so the state logic stays pure and testable. Swallowing the rejection is deliberate — the failure is now DATA in state, not an unhandled promise.',
    }),
    codeEx({
      slug: 'latest-guard',
      title: 'The stale-response guard',
      prompt: code`
        Export \`makeLatestGuard()\` returning \`{ begin, isCurrent }\`:
        - \`begin()\` starts a new request and returns its numeric id (1, 2, 3, …).
        - \`isCurrent(id)\` returns true only when \`id\` is the id of the MOST RECENT begin().
      `,
      difficulty: 2,
      starter: code`
        export function makeLatestGuard() {
          // your code here
        }
      `,
      solution: code`
        export function makeLatestGuard() {
          let latest = 0;
          return {
            begin() {
              latest += 1;
              return latest;
            },
            isCurrent(id) {
              return id === latest;
            },
          };
        }
      `,
      tests: [
        {
          name: 'ids increase and only the latest is current',
          code: `
            assert.equal(typeof mod.makeLatestGuard, 'function', 'export makeLatestGuard');
            const g = mod.makeLatestGuard();
            const a = g.begin();
            const b = g.begin();
            assert.equal(a, 1); assert.equal(b, 2);
            assert.equal(g.isCurrent(a), false, 'an older id must not be current');
            assert.equal(g.isCurrent(b), true);
          `,
        },
        {
          name: 'a new begin invalidates the previous',
          code: `
            const g = mod.makeLatestGuard();
            const a = g.begin();
            assert.equal(g.isCurrent(a), true);
            g.begin();
            assert.equal(g.isCurrent(a), false);
          `,
        },
        {
          name: 'independent guards do not interfere',
          code: `
            const g1 = mod.makeLatestGuard();
            const g2 = mod.makeLatestGuard();
            const a = g1.begin();
            g2.begin(); g2.begin();
            assert.equal(g1.isCurrent(a), true);
          `,
        },
      ],
      hints: ['One closure counter. begin bumps and returns it; isCurrent compares.', "let latest = 0; return { begin: () => ++latest, isCurrent: (id) => id === latest };"],
      explanation:
        'A monotonically increasing counter is the cheapest possible race guard: the check `id === latest` is true for exactly one in-flight request — the newest. In a component the same idea appears as an incrementing ref, or as the boolean `ignore` flag flipped by effect cleanup.',
    }),
    codeEx({
      slug: 'race-challenge',
      title: 'Challenge: search that ignores stale responses',
      prompt: code`
        Export \`createSearch(fetcher, onResult)\`:
        - \`fetcher(query)\` returns a Promise of results; \`onResult(query, results)\` displays them.
        - The returned object has one method: \`async search(query)\`.
        - Rule: when responses resolve OUT OF ORDER, \`onResult\` must be called ONLY for the response belonging to the most recent \`search()\` call. Stale responses are silently dropped. (Use the request-id guard.)
        - \`search\` resolves (returns) after its response was handled or dropped; it never rejects for dropped responses.
        Also handle rejections: a FAILED stale request is also silently ignored; a failed LATEST request calls \`onResult(query, null)\`.
      `,
      difficulty: 3,
      starter: code`
        export function createSearch(fetcher, onResult) {
          // your code here
        }
      `,
      solution: code`
        export function createSearch(fetcher, onResult) {
          let latest = 0;
          return {
            async search(query) {
              const id = ++latest;
              try {
                const results = await fetcher(query);
                if (id !== latest) return;
                onResult(query, results);
              } catch {
                if (id !== latest) return;
                onResult(query, null);
              }
            },
          };
        }
      `,
      tests: [
        {
          name: 'in-order responses both display',
          code: `
            assert.equal(typeof mod.createSearch, 'function', 'export createSearch');
            const shown = [];
            const s = mod.createSearch(async (q) => q + '-results', (q, r) => shown.push([q, r]));
            await s.search('a');
            await s.search('b');
            assert.deepStrictEqual(shown, [['a', 'a-results'], ['b', 'b-results']]);
          `,
        },
        {
          name: 'out-of-order: the stale response is dropped',
          code: `
            const delay = (ms) => new Promise((res) => setTimeout(res, ms));
            const shown = [];
            const s = mod.createSearch(
              async (q) => { await delay(q === 'slow' ? 40 : 5); return q + '!'; },
              (q, r) => shown.push([q, r])
            );
            const p1 = s.search('slow');
            const p2 = s.search('fast');
            await Promise.all([p1, p2]);
            assert.deepStrictEqual(shown, [['fast', 'fast!']], 'only the LATEST search may display');
          `,
        },
        {
          name: 'failed latest request reports null',
          code: `
            const shown = [];
            const s = mod.createSearch(async () => { throw new Error('500'); }, (q, r) => shown.push([q, r]));
            await s.search('x');
            assert.deepStrictEqual(shown, [['x', null]]);
          `,
        },
        {
          name: 'failed stale request is silent',
          code: `
            const delay = (ms) => new Promise((res) => setTimeout(res, ms));
            const shown = [];
            const s = mod.createSearch(
              async (q) => {
                if (q === 'old') { await delay(30); throw new Error('old failed'); }
                await delay(5); return 'ok';
              },
              (q, r) => shown.push([q, r])
            );
            const p1 = s.search('old');
            const p2 = s.search('new');
            await Promise.all([p1, p2]);
            assert.deepStrictEqual(shown, [['new', 'ok']]);
          `,
        },
      ],
      hints: [
        'Capture const id = ++latest BEFORE awaiting.',
        'After the await (and in catch), bail out silently when id !== latest.',
        'The latest-failure case calls onResult(query, null) — only when still current.',
      ],
      explanation:
        'The guard must be read at two moments: the id is taken synchronously when the search starts, and compared after the await — because `latest` may have moved while this request was in flight. Applying the same check in the catch block is the part real codebases forget: a stale request failing should never clobber fresh results with an error banner.',
    }),
    ...variants(
      [
        {
          slug: 'can-fetch',
          fn: 'canFetch',
          desc: "returns whether a NEW request may start from this state: true for 'idle' and 'error' (retry), false for 'loading' and 'success'.",
          cases: [
            { args: [{ status: 'idle' }], expect: true },
            { args: [{ status: 'error', error: 'x' }], expect: true },
            { args: [{ status: 'loading' }], expect: false },
            { args: [{ status: 'success', data: [] }], expect: false },
          ],
          sol: "export function canFetch(state) {\n  return state.status === 'idle' || state.status === 'error';\n}",
          hint: 'Two status checks joined with ||.',
          why: 'Policies like "no duplicate requests" become one-line predicates over the union. The Refresh button’s disabled prop is `!canFetch(state)` — derived, of course, never stored.',
          d: 1,
        },
        {
          slug: 'data-or-default',
          fn: 'dataOr',
          desc: "returns `state.data` when status is 'success', otherwise the provided fallback. `dataOr({status:'loading'}, [])` → `[]`.",
          cases: [
            { args: [{ status: 'success', data: [1, 2] }, []], expect: [1, 2] },
            { args: [{ status: 'loading' }, []], expect: [] },
            { args: [{ status: 'error', error: 'x' }, null], expect: null },
          ],
          sol: "export function dataOr(state, fallback) {\n  return state.status === 'success' ? state.data : fallback;\n}",
          hint: 'One ternary on status.',
          why: 'Components that render a list regardless of phase (table + spinner overlay) want "the data or an empty list" — the union keeps the UNSAFE access impossible while this accessor provides the convenient one.',
          d: 1,
        },
        {
          slug: 'retry-counter',
          fn: 'nextRetryDelay',
          desc: 'implements capped exponential backoff: given the retry attempt number (1, 2, 3, …), return `Math.min(250 * 2 ** (attempt - 1), 4000)` — 250, 500, 1000, …, capped at 4000.',
          cases: [
            { args: [1], expect: 250 },
            { args: [2], expect: 500 },
            { args: [4], expect: 2000 },
            { args: [6], expect: 4000 },
            { args: [50], expect: 4000 },
          ],
          sol: 'export function nextRetryDelay(attempt) {\n  return Math.min(250 * 2 ** (attempt - 1), 4000);\n}',
          hint: 'Exponent is attempt - 1; cap with Math.min.',
          hint2: "return Math.min(250 * 2 ** (attempt - 1), 4000);",
          why: 'Backoff doubles the wait per failure so a struggling server is not hammered, and the cap keeps the worst case tolerable. Pure arithmetic — which is why it belongs in a tested function rather than inline in an effect.',
          d: 2,
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: `Union helper: ${p.fn}`,
          prompt: `Export \`${p.fn}\` that ${p.desc} (Fetch-state union: \`{status:'idle'} | {status:'loading'} | {status:'success', data} | {status:'error', error}\`.)`,
          fn: p.fn,
          cases: p.cases,
          difficulty: p.d,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'keep-previous-data',
      title: 'Variant union: keep previous data while refetching',
      prompt: code`
        Search UIs often keep showing the OLD results while new ones load. Model it: state is
        \`{ status: 'idle' | 'loading' | 'success' | 'error', data: array | null, error: string | null }\`
        with the refined rule that 'loading' PRESERVES data. Export \`fetchReducer(state, action)\`:
        - \`{type:'request'}\` → \`{ status: 'loading', data: state.data, error: null }\`
        - \`{type:'success', data}\` → \`{ status: 'success', data: action.data, error: null }\`
        - \`{type:'failure', error}\` → \`{ status: 'error', data: null, error: action.error }\`
        - unknown → state unchanged.
      `,
      fn: 'fetchReducer',
      cases: [
        {
          args: [{ status: 'success', data: ['old'], error: null }, { type: 'request' }],
          expect: { status: 'loading', data: ['old'], error: null },
        },
        {
          args: [{ status: 'loading', data: ['old'], error: null }, { type: 'success', data: ['new'] }],
          expect: { status: 'success', data: ['new'], error: null },
        },
        {
          args: [{ status: 'loading', data: ['old'], error: null }, { type: 'failure', error: '500' }],
          expect: { status: 'error', data: null, error: '500' },
        },
        {
          args: [{ status: 'idle', data: null, error: null }, { type: 'poke' }],
          expect: { status: 'idle', data: null, error: null },
        },
      ],
      difficulty: 2,
      starter: 'export function fetchReducer(state, action) {\n  // your code here\n}\n',
      solution: code`
        export function fetchReducer(state, action) {
          switch (action.type) {
            case 'request':
              return { status: 'loading', data: state.data, error: null };
            case 'success':
              return { status: 'success', data: action.data, error: null };
            case 'failure':
              return { status: 'error', data: null, error: action.error };
            default:
              return state;
          }
        }
      `,
      hints: ["Only 'request' reads the previous state — it carries data forward.", 'The other cases build their state entirely from the action.'],
      explanation:
        'A deliberate variation of the strict union: `loading` now carries `data`, so the UI can gray out stale results instead of flashing a spinner (what react-query calls keepPreviousData / placeholderData). Changing the STATE MODEL changed the UX — that is state design doing UI work.',
    }),
    quiz({
      slug: 'quiz-spinner-flash',
      prompt:
        'With the strict union (loading has no data), typing in a live-search box makes results vanish and a spinner flash on every keystroke. Which state-model change fixes the UX?',
      options: [
        'Dispatch success twice',
        'Keep the previous data in the loading state and show it dimmed',
        'Block typing while loading',
        'Cache every response in localStorage, so a repeated query never needs a spinner',
      ],
      answer: 1,
      explanation:
        'The flash is the state model’s fault, not CSS’s: strict loading has nothing to show. Keeping previous data during loading (previous exercise) lets the UI show stale-but-useful results with a subtle indicator — the standard pattern in search, pagination, and dashboards.',
    }),
    codeEx({
      slug: 'with-timeout',
      title: 'Add a timeout to any fetcher',
      prompt: code`
        Export \`withTimeout(promise, ms)\` returning a promise that:
        - resolves/rejects with \`promise\`'s outcome if it settles within \`ms\` milliseconds,
        - otherwise rejects with \`new Error('timeout')\`.
        Use \`Promise.race\` with a timer promise. (Tests use delays ≤ 400ms.)
      `,
      difficulty: 2,
      starter: 'export function withTimeout(promise, ms) {\n  // your code here\n}\n',
      solution: code`
        export function withTimeout(promise, ms) {
          const timer = new Promise((_, reject) => {
            setTimeout(() => reject(new Error('timeout')), ms);
          });
          return Promise.race([promise, timer]);
        }
      `,
      tests: [
        {
          name: 'fast promise wins',
          code: `
            assert.equal(typeof mod.withTimeout, 'function', 'export withTimeout');
            const fast = new Promise((res) => setTimeout(() => res('ok'), 5));
            assert.equal(await mod.withTimeout(fast, 400), 'ok');
          `,
        },
        {
          name: 'slow promise times out',
          code: `
            const slow = new Promise((res) => setTimeout(() => res('late'), 400));
            await assert.rejects(() => mod.withTimeout(slow, 10), (err) => err.message === 'timeout');
          `,
        },
        {
          name: 'rejection inside the window propagates',
          code: `
            const failing = new Promise((_, rej) => setTimeout(() => rej(new Error('boom')), 5));
            await assert.rejects(() => mod.withTimeout(failing, 400), (err) => err.message === 'boom');
          `,
        },
      ],
      hints: [
        'Promise.race settles with whichever promise settles first.',
        'The timer promise only ever rejects: new Promise((_, reject) => setTimeout(...)).',
      ],
      explanation:
        'Race the real work against a rejecting timer: first settle wins. A timeout then flows through the EXISTING failure path — `load` dispatches `failure` with "timeout" like any other error, no special case. (The losing promise still runs; AbortController is the tool to actually cancel it.)',
    }),
    fnEx({
      slug: 'dedupe-key',
      title: 'Request deduplication key',
      prompt: code`
        Export \`requestKey(resource, params)\` producing a stable cache/dedupe key: the resource string, then '?', then \`k=v\` pairs for every entry of \`params\` sorted by key, joined with '&'. Empty params → just the resource.
        \`requestKey('/users', { page: 2, q: 'ada' })\` → \`'/users?page=2&q=ada'\` — and the SAME string regardless of key order in the object.
      `,
      fn: 'requestKey',
      cases: [
        { args: ['/users', { page: 2, q: 'ada' }], expect: '/users?page=2&q=ada' },
        { args: ['/users', { q: 'ada', page: 2 }], expect: '/users?page=2&q=ada' },
        { args: ['/health', {}], expect: '/health' },
      ],
      difficulty: 2,
      starter: 'export function requestKey(resource, params) {\n  // your code here\n}\n',
      solution: code`
        export function requestKey(resource, params) {
          const keys = Object.keys(params).sort();
          if (keys.length === 0) return resource;
          return resource + '?' + keys.map((k) => k + '=' + params[k]).join('&');
        }
      `,
      hints: ['Sort the keys BEFORE joining — key order in object literals must not matter.', "resource + '?' + Object.keys(params).sort().map((k) => k + '=' + params[k]).join('&')"],
      explanation:
        'Two components asking for the same data should share one request, and that requires an identity for "the same data". Sorting the keys makes the identity canonical: `{a,b}` and `{b,a}` produce one key. This string is exactly what SWR/react-query use as the cache key.',
    }),
    quiz({
      slug: 'quiz-effect-cleanup-ignore',
      prompt:
        'Inside `useEffect(() => { let ignore = false; fetchUser(id).then(u => { if (!ignore) setUser(u); }); return () => { ignore = true; }; }, [id])` — what does the `ignore` flag accomplish?',
      options: [
        'It cancels the network request, so the server never sends a reply at all',
        'It stops a response for an outdated id from writing state',
        'It debounces rapid id changes',
        'It retries failed requests',
      ],
      answer: 1,
      explanation:
        'When `id` changes, React runs the cleanup — setting the OLD closure’s `ignore` to true — before the new effect starts. The old fetch still completes over the network, but its `.then` sees `ignore === true` and drops the write. It is the request-id guard expressed through effect cleanup; add AbortController to also cancel the transfer.',
    }),
    ...fetchExtras,
  ]
);
