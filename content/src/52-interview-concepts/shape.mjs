import { quiz, outputEx, writtenEx, traceStateEx, reviewEx, estimateEx, retrieve, code } from '../_lib.mjs';
import { compileQuiz } from '../_ts.mjs';

// Wave 15 core shape for the Web Concepts Interview Drill (c18):
// - the twelve "explain it" items become timed speaking drills: say it aloud in 60 seconds, then note your points
//   and self-check against a three-point rubric; each is the lesson's core explain-back (the fuller two-minute answer
//   moves into the explanation);
// - retrieval items open the lessons whose mechanism an earlier course owns (event loop, narrowing, status codes,
//   indexes, transactions, effects, sessions), each with a two-sentence recap linking the owner lesson, so this
//   course is retrieval under interview pressure rather than a re-teach;
// - one core new-format item per module (trace, compile check, two reviews, estimate);
// - trims: text-mode vocabulary fills and three drills that re-teach another course's owner lesson;
// - stronger tests for the mutation survivors and frozen inputs where a prompt promises no mutation.

const C = 'interview-concepts';

// ---------------------------------------------------------------- timed speaking drills

const SPEAK_INTRO = '**Timed speaking drill.** Start a 60-second timer and answer the question below **out loud**, as you would to an interviewer. When the time is up, write down the points you actually made (one line each), then tick the rubric honestly. Say it again tomorrow without notes.';

/** Turns an existing "explain it" written into a timed speaking drill (keeps its id and the longer model answer). */
const SPEAK = {
  'js-async/core-js/explain-closures': {
    question: '"What is a closure, and where have you actually used one?"',
    solution: 'A closure is a function that keeps access to the variables of the scope it was created in, even after that scope has returned. I use it for private state: memoize keeps its cache in one and debounce its timer id. The pitfall is a stale closure, such as an interval in an effect that keeps seeing the first render\'s state.',
    rubric: [
      { id: 'definition', label: 'Defines a closure as a function that keeps its creating scope\'s variables alive.' },
      { id: 'real-use', label: 'Names a real use (memoize cache, debounce timer, a counter, hooks).' },
      { id: 'why-pitfall', label: 'Says why it matters: a stale closure keeps old values (an effect or a var loop).' },
    ],
  },
  'js-async/async/explain-event-loop': {
    question: 'The interviewer shows `setTimeout(() => log("timeout"), 0); Promise.resolve().then(() => log("promise")); log("sync");` and asks for the output and why.',
    solution: 'It logs sync, promise, timeout. Synchronous code runs to completion first. Then the engine drains the whole microtask queue (promise callbacks), and only then takes the next macrotask, such as a timer, even one with a 0 ms delay. That is why a long chain of microtasks can starve timers and rendering.',
    rubric: [
      { id: 'output', label: 'Gives the order: sync, promise, timeout.' },
      { id: 'queues', label: 'Explains sync first, then every microtask, then one macrotask (timer).' },
      { id: 'why-consequence', label: 'Says why it matters: microtasks can starve timers or rendering; 0 ms is not "now".' },
    ],
  },
  'typescript/ts-types/explain-any-unknown-never': {
    question: '"Explain `any`, `unknown` and `never`, and where you would use or avoid each."',
    solution: '`any` switches type checking off, so I avoid it. `unknown` means "could be anything, check before use", so I give it to JSON and network data and narrow it with a guard. `never` is the type with no values: the result of a function that always throws, or the leftover in an exhaustive switch, where it turns a missed case into a compile error.',
    rubric: [
      { id: 'any-unknown', label: 'Contrasts `any` (checks off) with `unknown` (must narrow before use).' },
      { id: 'never', label: 'Explains `never` (no values: throws, exhaustive checks).' },
      { id: 'why-unknown', label: 'Says why: `unknown` for untrusted data keeps the compiler checking, `any` spreads silently.' },
    ],
  },
  'typescript/ts-narrowing/explain-unions': {
    question: '"How would you type the state of a data request (loading, success with data, error with a message), and why?"',
    solution: 'A discriminated union: { status: "loading" } | { status: "success"; data: T } | { status: "error"; message: string }. Checking status narrows the type, so data only exists in the success branch. Unlike separate isLoading, data and error fields, impossible combinations cannot be written, and a switch with a never check flags a new state I forgot.',
    rubric: [
      { id: 'union', label: 'Writes a union with a shared `status` discriminant and the data on the right member.' },
      { id: 'narrowing', label: 'Says that checking the discriminant narrows the type in each branch.' },
      { id: 'why-impossible', label: 'Says why: impossible states (data and error together) cannot be represented.' },
    ],
  },
  'http-apis/http-semantics/explain-url-enter': {
    core: false, // the lesson's core drill is explain-caching-60 (below); this one stays as extra practice
    question: '"What happens between typing `https://shop.example.com/cart` and seeing the page?" Give the 60-second version.',
    solution: 'The browser resolves the host with DNS, opens a TCP connection and a TLS handshake, and sends GET /cart with its cookies. The server routes it, maybe hits a cache or database, and returns HTML. The browser parses it, fetches CSS, scripts and images, builds the render tree and paints. Each step is a place to look when the page is slow.',
    rubric: [
      { id: 'network', label: 'Covers DNS, TCP and TLS, then the HTTP request with cookies.' },
      { id: 'server-render', label: 'Covers the server response and the browser parsing, fetching subresources and painting.' },
      { id: 'why-debug', label: 'Says why the order matters: each step is where latency or failure can hide.' },
    ],
  },
  'http-apis/api-design/explain-rest-graphql': {
    question: '"When would you choose GraphQL over REST for a new product API, and what would worry you?"',
    solution: 'GraphQL fits many clients that need different slices of nested data, since each asks for exactly its fields in one request. REST is simpler to cache over HTTP, to rate limit and to monitor per endpoint. What worries me with GraphQL is N+1 resolvers, expensive queries that need depth or cost limits, and losing simple HTTP caching.',
    rubric: [
      { id: 'graphql-fit', label: 'Gives a fit for GraphQL (many clients, nested data, fewer round trips).' },
      { id: 'rest-fit', label: 'Gives a strength of REST (HTTP caching, simplicity, per-endpoint limits).' },
      { id: 'why-risks', label: 'Names the risks and why: N+1 resolvers, query cost, lost caching.' },
    ],
  },
  'databases/sql-queries/explain-select-order': {
    question: '"Why can I use a column alias in ORDER BY but not in WHERE?"',
    solution: 'SQL evaluates a query logically as FROM and JOIN, then WHERE, GROUP BY, HAVING, SELECT, and finally ORDER BY and LIMIT. An alias is created in SELECT, so WHERE runs before it exists, while ORDER BY runs after. The same order explains why aggregates filter in HAVING, not WHERE. The planner may reorder the work, not the logic.',
    rubric: [
      { id: 'order', label: 'States the logical order (FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY).' },
      { id: 'alias', label: 'Explains that aliases exist only after SELECT, so ORDER BY can see them and WHERE cannot.' },
      { id: 'why-having', label: 'Uses the same order to explain HAVING for aggregates.' },
    ],
  },
  'databases/db-concepts/explain-slow-query': {
    question: '"Our orders page went from 200 ms to 4 s at 20 million rows. The query is `SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 20`. What do you do?"',
    solution: 'First measure: run EXPLAIN on the real query and confirm it scans and sorts. The fix is a composite index on (customer_id, created_at), so the database reads the 20 newest rows of one customer in order and stops. It costs some write time and storage. Then I re-run EXPLAIN and check the page timing against the 200 ms baseline.',
    rubric: [
      { id: 'measure', label: 'Measures first (EXPLAIN, timings) before changing anything.' },
      { id: 'index', label: 'Proposes the composite index (customer_id, created_at) matching WHERE then ORDER BY.' },
      { id: 'why-verify', label: 'Names the trade-off (write cost) and verifies the fix with the same measurement.' },
    ],
  },
  'react-browser/react-core/explain-reconciliation': {
    question: '"What does React do when state changes, and where do keys fit in?"',
    solution: 'A state change re-runs the component, which returns a new element tree. React compares it with the previous one: a different element type replaces the subtree, the same type updates its props. In lists, keys tell React which item is which, so a stable id keeps each row\'s state and DOM node, while an index key can attach state to the wrong row.',
    rubric: [
      { id: 'render-diff', label: 'Describes re-render, then diffing the new tree against the old one.' },
      { id: 'keys', label: 'Explains keys as item identity in lists.' },
      { id: 'why-stable', label: 'Says why stable keys matter: index keys move state and DOM to the wrong item.' },
    ],
  },
  'react-browser/browser/explain-long-list': {
    question: '"A table of 20,000 rows makes scrolling and typing in its filter sluggish. How do you diagnose and fix it?"',
    solution: 'First profile with the browser and React profilers to see whether rendering, layout or the filter itself is slow. The usual fix is virtualization: render only the visible rows. Then keep the input responsive by deferring the filtering (useDeferredValue or a debounce) and memoizing rows. I would confirm with the same profile.',
    rubric: [
      { id: 'profile', label: 'Profiles first to find where the time goes.' },
      { id: 'virtualize', label: 'Proposes rendering only the visible rows (virtualization).' },
      { id: 'why-input', label: 'Keeps typing responsive (defer or debounce the filter) and says why: input should not wait for 20,000 rows.' },
    ],
  },
  'security-perf/security/explain-xss-csrf': {
    question: '"What is the difference between XSS and CSRF, and how do you defend against each?"',
    solution: 'XSS runs an attacker\'s script inside my page, so it can do anything the user can; I escape output by context and add a CSP. CSRF makes the user\'s browser send a request with their cookies from another site, without reading the answer; I use SameSite cookies and a CSRF token on state-changing requests. XSS defeats CSRF tokens, so fix XSS first.',
    rubric: [
      { id: 'xss', label: 'Explains XSS (attacker script in my origin) and its defence (escaping, CSP).' },
      { id: 'csrf', label: 'Explains CSRF (forged request with the user\'s cookies) and its defence (SameSite, token).' },
      { id: 'why-contrast', label: 'States the key contrast and why it matters: XSS can read and defeat CSRF defences.' },
    ],
  },
  'security-perf/performance/explain-slow-page': {
    question: '"Users say the dashboard is slow. Walk me through how you find and fix it."',
    solution: 'I ask which action is slow and for whom, then measure: Core Web Vitals, the network waterfall and server timings. Then I look layer by layer: large bundles or images, sequential API calls, slow queries (EXPLAIN), missing caching. I fix the biggest measured cost first and confirm the improvement with the same measurement.',
    rubric: [
      { id: 'clarify-measure', label: 'Clarifies the symptom and measures before guessing.' },
      { id: 'layers', label: 'Checks the layers: front end, network round trips, server and database.' },
      { id: 'why-biggest', label: 'Fixes the largest measured cost first and says why: optimizing a guess wastes the effort.' },
    ],
  },
};

const speak = (ex, s) => ({
  ...ex,
  title: `Say it in 60 seconds: ${ex.title.replace(/^Explain /, '').replace(/ to an interviewer$/, '')}`,
  prompt: `${SPEAK_INTRO}\n\n> ${s.question}`,
  starter: 'Points I made:\n- \n- \n- \n',
  solution: s.solution,
  rubric: s.rubric,
  difficulty: 2,
  xp: 20,
  tier: s.core === false ? 'extra' : 'core',
  explanation: `${ex.explanation}\n\n**A fuller two-minute answer**\n\n${ex.solution}`,
});

/** A new speaking drill for http-semantics, stating the lesson's caching idea. */
const cachingDrill = writtenEx({
  slug: 'explain-caching-60', title: 'Say it in 60 seconds: HTTP caching', difficulty: 2, tier: 'core', skills: ['http-caching'],
  prompt: `${SPEAK_INTRO}\n\n> "How does HTTP caching work for an API response, and what would you never cache publicly?"`,
  starter: 'Points I made:\n- \n- \n- \n',
  solution: 'Cache-Control sets the rules: max-age says how long a copy is fresh, no-cache means store it but revalidate first. With an ETag the client revalidates with If-None-Match and gets a 304 with no body when nothing changed, saving bandwidth but not the round trip. User data is private or no-store, or a shared cache serves it to someone else.',
  rubric: [
    { id: 'cache-control', label: 'Explains Cache-Control freshness (max-age) and no-cache as "revalidate first".' },
    { id: 'etag-304', label: 'Explains ETag with If-None-Match and the 304 response.' },
    { id: 'why-private', label: 'Says why user data is private or no-store: a shared cache would serve it to other users.' },
  ],
  hints: ['What does the browser send the second time it asks for the same URL?'],
  explanation: 'Caching questions test whether you know which machine stores the copy and who else can read it. The 304 saves the body, not the request, and the private/public decision is a security decision as much as a performance one.',
});

// ---------------------------------------------------------------- retrievals (owner ideas, with a short recap)

const RETRIEVE = {
  'js-async/async': {
    recap: 'The event loop itself is taught in [Async: the event loop](/lesson/async-js/foundations/the-event-loop): synchronous code runs to completion, then every queued microtask, then the next timer or I/O callback. Here you practise predicting and explaining it under interview pressure.',
    items: [retrieve('async-js/foundations/event-loop-order', outputEx({
      slug: 'output-retrieve-loop-order', title: 'Microtasks before timers', difficulty: 1,
      code: code`
        const log = [];
        setTimeout(() => { log.push('timer'); console.log(log.join(' ')); }, 0);
        Promise.resolve().then(() => log.push('then 1')).then(() => log.push('then 2'));
        queueMicrotask(() => log.push('micro'));
        log.push('sync');`,
      hints: ['Every microtask, including ones queued by other microtasks, runs before the timer.'],
      explanation: 'The synchronous push runs first. Then the microtask queue drains completely: `then 1`, `micro`, and `then 2` (queued when `then 1` finished). The 0 ms timer runs last and prints the whole log.',
      skills: ['async'],
    }))],
  },
  'typescript/ts-narrowing': {
    recap: 'Narrowing is taught in [TypeScript: narrowing](/lesson/ts-basics/unions-narrowing/narrowing): check `typeof`, `in`, equality or a discriminant before using member-specific properties, and the compiler tracks each branch. This lesson is about explaining it and using it in typed APIs.',
    items: [retrieve('ts-basics/unions-narrowing/narrow-before-use', quiz({
      slug: 'quiz-retrieve-narrow', title: 'Which branch is safe?', difficulty: 1,
      prompt: '`function label(v: string | number)` must return `v.toUpperCase()` for strings and `v.toFixed(2)` for numbers. Which body compiles under `strict`?',
      options: [
        '`return v.toUpperCase() ?? v.toFixed(2);`',
        '`return typeof v === "string" ? v.toUpperCase() : v.toFixed(2);`',
        '`return (v as string).toUpperCase() || v.toFixed(2);`',
        '`return v.length ? v.toUpperCase() : v.toFixed(2);`',
      ],
      answer: 1,
      hints: ['Which check does the compiler understand as narrowing?'],
      explanation: 'Only the `typeof` check narrows: in the true branch `v` is `string`, in the false branch `number`. Calling a string method on `string | number` is an error, `as` hides the problem instead of checking it, and `v.length` does not exist on `number`.',
      skills: ['typescript'],
    }))],
  },
  'http-apis/api-design': {
    recap: 'Status codes are taught in [HTTP: status codes](/lesson/http-rest/http/status-codes): pick them by scenario (201 with Location, 204, 400 or 422, 401 or 403, 404, 409, 429). Here you defend those choices in an API design answer.',
    items: [retrieve('http-rest/http/status-by-scenario', quiz({
      slug: 'quiz-retrieve-status', title: 'Name the status', difficulty: 1,
      prompt: 'In a design interview you describe `PATCH /tasks/:id` with optimistic locking. The client sends a stale `version`. Which status do you name, and why?',
      options: [
        '400 Bad Request, because the version in the body is wrong',
        '409 Conflict: the update clashes with the current state',
        '404 Not Found, so the client refetches the task',
        '500 Internal Server Error, since the write did not happen',
      ],
      answer: 1,
      hints: ['The request is well formed; it conflicts with what is stored now.'],
      explanation: 'The body is valid; it was built on an old version. 409 tells the client to refetch and retry or merge. 400 says "your request is malformed", 404 says the task does not exist, and a 500 would page someone for an expected race.',
      skills: ['http-semantics'],
    }))],
  },
  'databases/sql-queries': {
    recap: 'Indexes are taught in [SQL: indexes and plans](/lesson/sql-data/mutations-and-modeling/indexes-and-plans): equality columns first, then the sort or range column, confirmed with EXPLAIN QUERY PLAN. Interview SQL questions often end with "and how would you make it fast?".',
    items: [retrieve('sql-data/mutations-and-modeling/index-for-the-query', quiz({
      slug: 'quiz-retrieve-index', title: 'Index for the query', difficulty: 1,
      prompt: 'The query is `SELECT * FROM orders WHERE status = ? ORDER BY created_at DESC LIMIT 50`. Which index lets SQLite answer it without a full scan or a temporary sort?',
      options: [
        'Two separate indexes, one on status and one on created_at',
        '(status, created_at): equality first, then the sort column',
        '(created_at, status), so the newest rows are found first',
        'An index on id, since every lookup goes through the key',
      ],
      answer: 1,
      hints: ['Equality columns lead, then the column you order by.'],
      explanation: 'With `(status, created_at)` the rows for one status sit together, already ordered by time, so the database reads the newest 50 and stops; EXPLAIN QUERY PLAN shows a SEARCH with no temp B-tree. Separate indexes usually mean one is used and the sort still happens; `(created_at, status)` scans time first.',
      skills: ['indexing'],
    }))],
  },
  'databases/db-concepts': {
    recap: 'Transactions are taught in [SQL: transactions](/lesson/sql-advanced/transactions-upserts/transactions) and versioned updates in [Full-stack: transactions and consistency](/lesson/fullstack-crud/data-layer/transactions-and-consistency): keep transactions short, and catch lost updates with a version column. Here you explain them as an interviewer expects.',
    items: [
      retrieve('sql-advanced/transactions-upserts/short-atomic-transactions', quiz({
        slug: 'quiz-retrieve-short-tx', title: 'What belongs inside the transaction?', difficulty: 1,
        prompt: 'A checkout handler opens a transaction, inserts the order, **calls the payment provider over HTTP**, then marks the order paid and commits. What do you say in review?',
        options: [
          'Fine: the transaction makes the HTTP call atomic too',
          'Move the HTTP call out: never wait on the network while holding the transaction',
          'Add a retry around the commit in case the provider is slow',
          'Raise the isolation level so other requests wait for it',
        ],
        answer: 1,
        hints: ['Can a database rollback undo a charge at the payment provider?'],
        explanation: 'A rollback cannot undo the provider\'s charge, and holding locks while waiting on the network blocks other writers. Keep the transaction to the database writes, and model the payment as its own step (for example a pending order, then a confirmed one).',
        skills: ['transactions'],
      })),
      retrieve('fullstack-crud/data-layer/transactions-and-versions', quiz({
        slug: 'quiz-retrieve-version', title: 'Two tabs, one task', difficulty: 1,
        prompt: 'Two tabs load task 7 at version 3 and both save. The update is `UPDATE tasks SET title = ?, version = version + 1 WHERE id = ? AND version = ?`. What happens to the second save?',
        options: [
          'It overwrites the first save, because it ran last',
          'It changes 0 rows, so the API answers 409 and the tab reloads',
          'It waits until the first transaction commits, then succeeds',
          'It throws a SQL error, because the version column is unique',
        ],
        answer: 1,
        hints: ['After the first save, which version does the row have?'],
        explanation: 'The first save moves the row to version 4, so the second `WHERE version = 3` matches nothing. Zero changed rows is the signal for a lost update: answer 409 and let the client refetch, instead of silently overwriting.',
        skills: ['transactions'],
      })),
    ],
  },
  'react-browser/react-core': {
    recap: 'Effects are taught in [React: thinking in effects](/lesson/react-state/effects-and-data/effects-thinking): an effect synchronizes with something outside React; work caused by an event belongs in the handler, and derived values in render. Interviewers check this with "where would you put this code?".',
    items: [retrieve('react-state/effects-and-data/effects-sync-external', quiz({
      slug: 'quiz-retrieve-effect', title: 'Effect or not?', difficulty: 1,
      prompt: 'Which of these belongs in a `useEffect`?',
      options: [
        'Computing a filtered list from props and the search box',
        'Subscribing to a WebSocket while the component is shown',
        'Sending the form when the user clicks "Save"',
        'Resetting the form fields right after a successful save',
      ],
      answer: 1,
      hints: ['An effect connects the component to something outside React.'],
      explanation: 'A WebSocket subscription is an external system the component must stay in sync with, with a cleanup on unmount. Filtering is derived during render; sending and resetting are caused by a click, so they live in the event handler.',
      skills: ['react-hooks'],
    }))],
  },
  'security-perf/security': {
    recap: 'Sessions are taught in [Auth: the session store](/lesson/auth-flows/sessions-cookies/session-store): issue a new random session id at login and on privilege changes, and store only its hash. Here you name them as defences in an interview answer.',
    items: [retrieve('auth-flows/sessions-cookies/rotate-and-hash-session-ids', quiz({
      slug: 'quiz-retrieve-session', title: 'What changes at login?', difficulty: 1,
      prompt: 'An attacker plants a known session id in a victim\'s browser before they log in. Which server behaviour stops the attacker from using it afterwards?',
      options: [
        'Setting the session cookie HttpOnly so scripts cannot read it',
        'Issuing a new session id at login',
        'Encrypting the session id with AES before storing it',
        'Extending the session expiry each time the user is active',
      ],
      answer: 1,
      hints: ['The attacker already knows the id; it does not need to be read.'],
      explanation: 'This is session fixation: the attacker knows the id in advance. Rotating the id at login makes the planted one worthless. HttpOnly stops script reads, which this attack does not need; storing a hash protects a leaked database, and longer expiry makes things worse.',
      skills: ['sessions'],
    }))],
  },
};

// ---------------------------------------------------------------- core new-format items (one per module)

const NEW_CORE = {
  'js-async/core-js': await traceStateEx({
    slug: 'trace-memo-cache', title: 'Trace: what the closure remembers', tier: 'core', skills: ['closures'],
    code: code`
      function memoize(fn) {
        const cache = new Map();
        return (n) => {
          if (cache.has(n)) return cache.get(n);
          const value = fn(n);
          cache.set(n, value);
          return value;
        };
      }
      let calls = 0;
      const square = memoize((n) => { calls++; return n * n; });
      const a = square(3);
      const b = square(4);
      const c = square(3);
      console.log(a + b + c, calls);
    `,
    probes: { 13: ['a', 'calls'], 15: ['c', 'calls'] },
    ask: [{ line: 13 }, { line: 15 }],
    hints: ['Each probe records the state just before its line runs.', 'The cache lives in the closure returned by memoize, shared by every call to square.'],
    explanation: 'The first call computes 9 and stores it; the second computes 16. The third call finds 3 in the closure\'s cache, so `calls` stays at 2. That private, persistent cache is the "real use" of a closure interviewers ask for.',
  }),
  'typescript/ts-narrowing': compileQuiz({
    slug: 'compile-wrong-member', title: 'Will it compile? A missed narrowing', tier: 'core', skills: ['typescript'],
    code: code`
      type Shape = { kind: 'circle'; r: number } | { kind: 'square'; side: number };
      export function area(s: Shape): number {
        if (s.kind === 'circle') return Math.PI * s.r ** 2;
        return s.r * s.r;
      }
    `,
    answer: 2339, line: 4,
    choices: [
      { code: 2339, text: "Error on line 4: property 'r' does not exist on the square member." },
      { code: 2366, text: "Error on line 2: the function lacks an ending return statement." },
      { code: 2322, text: "Error on line 3: 'number | undefined' is not assignable to 'number'." },
    ],
    explanation: 'After `if (s.kind === "circle") return …`, the compiler knows the rest of the function only sees the square member, which has `side`, not `r`. The discriminant check narrows both branches; the fix is `s.side * s.side`.',
  }),
  'http-apis/api-design': reviewEx({
    slug: 'review-order-retry', title: 'Review: "make order creation retry-safe"', tier: 'core', skills: ['http-semantics'],
    prompt: 'A teammate says this PR makes `POST /orders` safe for clients to retry. Flag every problem and tag it.',
    before: code`
      app.post('/orders', async (req, res) => {
        const order = await orders.create(req.user.id, req.body);
        res.status(201).location('/orders/' + order.id).json(order);
      });
    `,
    after: code`
      app.post('/orders', async (req, res) => {
        const key = req.get('Idempotency-Key');
        const order = await orders.create(req.user.id, req.body);
        if (key) seen.set(key, order);
        res.set('Cache-Control', 'public, max-age=300');
        res.status(200).json(order);
      });
    `,
    issues: [
      { match: 'if (key) seen.set(key, order);', category: 'bug', note: 'The key is stored but never checked before `create`, so a retry still creates a second order. Look the key up first and replay the stored response.' },
      { match: "public, max-age=300", category: 'security', note: 'A user\'s order is now cacheable by shared caches for five minutes. Responses with user data are `private` or `no-store`.' },
      { match: 'res.status(200).json(order);', category: 'bug', note: 'A create is still a 201 with a Location header; the PR dropped both.' },
    ],
    hints: ['Read the new lines in order: what happens on the second request with the same key?'],
    explanation: 'Idempotency means "same key, same result, one side effect": check the key before the write, store the response with it, and replay it. Caching and status codes are part of the API contract too, and this PR quietly broke both.',
  }),
  'databases/db-concepts': reviewEx({
    slug: 'review-orders-query', title: 'Review: the orders list query', tier: 'core', skills: ['sql'],
    prompt: 'This repository function is slow in production and a security scanner flagged it. Flag every problem and tag it.',
    code: code`
      export function listOrdersWithCustomers(db, status) {
        const orders = db.prepare("SELECT * FROM orders WHERE status = '" + status + "' ORDER BY id").all();
        for (const o of orders) {
          o.customer = db.prepare('SELECT name FROM customers WHERE id = ?').get(o.customer_id);
        }
        return orders;
      }
    `,
    issues: [
      { match: "WHERE status = '\" + status", category: 'security', note: 'String-built SQL: `status` comes from the request, so this is SQL injection. Use a `?` placeholder.' },
      { match: "o.customer = db.prepare('SELECT name FROM customers WHERE id = ?')", category: 'performance', note: 'One query per order: N+1. Join customers in the first query, or load all customer ids with one `WHERE id IN (...)`.' },
    ],
    hints: ['How many queries run for 500 orders?'],
    explanation: 'Both are classic interview findings: injection from concatenated SQL, and N+1 queries hidden in a loop. The fixes are a placeholder and one JOIN (or one batched IN query), which turns 501 round trips into 1.',
  }),
  'react-browser/react-core': reviewEx({
    slug: 'review-search-results', title: 'Review: a search results component', tier: 'core', skills: ['react-hooks'], lang: 'jsx',
    prompt: 'Review this component before it ships. Flag every problem and tag it.',
    code: code`
      function SearchResults({ query }) {
        const [results, setResults] = useState([]);
        const [count, setCount] = useState(0);
        useEffect(() => {
          fetch('/api/search?q=' + encodeURIComponent(query)).then((r) => r.json()).then(setResults);
        }, []);
        useEffect(() => {
          setCount(results.length);
        }, [results]);
        results.sort((a, b) => a.rank - b.rank);
        return <ul>{results.map((r, i) => <li key={i}>{r.title} ({count})</li>)}</ul>;
      }
    `,
    issues: [
      { match: '}, []);', category: 'bug', note: 'The effect reads `query` but lists no dependencies, so new searches never fetch. Depend on `[query]` (and ignore stale responses).' },
      { match: 'setCount(results.length);', category: 'performance', note: 'Derived state in an effect: an extra render after every result change. Compute `results.length` during render.' },
      { match: 'results.sort(', category: 'bug', note: 'Sorting state in place mutates it during render. Sort a copy (`toSorted`) or sort when the data arrives.' },
      { match: 'key={i}', category: 'bug', note: 'Index keys attach row state to the wrong item when the order changes. Use the result id.' },
    ],
    hints: ['Check each hook\'s dependencies, then look for state that could be computed instead of stored.'],
    explanation: 'These are the four React questions interviewers probe most: effect dependencies, derived state, immutable state, and keys. Each one is quiet in a demo and wrong with real data.',
  }),
  'security-perf/performance': estimateEx({
    slug: 'est-sequential-widgets', title: 'Estimate: twelve widgets in a row', tier: 'core', skills: ['performance'],
    prompt: 'A dashboard has 12 widgets. Each loads with its own API call that takes about **150 ms**, and the page code `await`s them **one after another**. Estimate how long until every widget has its data, in milliseconds.',
    unit: 'ms', answer: 1800,
    chain: '- The calls are sequential, so their times add up\n- 12 × 150 ms = 1,800 ms',
    decides: 'The calls are independent, so `Promise.all` brings it to about 150–200 ms: fix the waterfall before adding a cache or a bigger server.',
  }),
};

// ---------------------------------------------------------------- core picks, trims, stronger tests

export const CORE_CODE = {
  'js-async/core-js': ['curry', 'diff-paths'],
  'js-async/async': ['promise-all', 'promise-all-settled'],
  'typescript/ts-types': ['pick', 'is-user'],
  'typescript/ts-narrowing': ['area', 'observable'],
  'http-apis/http-semantics': ['method-traits', 'conditional-get'],
  'http-apis/api-design': ['merge-patch', 'fixed-window'],
  'databases/sql-queries': ['second-salary', 'top-paid-per-dept'],
  'databases/db-concepts': ['transfer', 'dedupe-in-flight'],
  'react-browser/react-core': ['shallow-equal', 'deps-changed'],
  'react-browser/browser': ['get-by-class', 'delegate'],
  'security-perf/security': ['html-tag', 'verify-signature'],
  'security-perf/performance': ['lru-cache', 'latency-summary'],
};

/** Text-mode vocabulary fills, and drills that re-teach another course's owner lesson (routing: express-api;
 *  list virtualization: performance-caching; a second memoize: functions-deep / performance-caching; flatten:
 *  arrays-objects; the transaction boilerplate Parsons: sql-advanced). */
export const CUT = {
  'js-async/core-js': ['flatten-depth'],
  'databases/db-concepts': ['parsons-with-transaction'],
  'http-apis/api-design': ['fill-status-text'],
  'http-apis/http-semantics': ['match-route'],
  'react-browser/browser': ['visible-range'],
  'security-perf/performance': ['memoize-ttl'],
  'practice-lab/fill-in': ['fill-http-terms', 'fill-cookie-attributes'],
};

const deepFreeze = 'const deepFreeze = (v) => { if (v && typeof v === "object") { Object.values(v).forEach(deepFreeze); Object.freeze(v); } return v; };';
const row = (fn, args, expect) => ({
  name: `${fn}(${args.map((a) => JSON.stringify(a)).join(', ')}) → ${JSON.stringify(expect)}`,
  input: args,
  code: `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\nassert.deepStrictEqual(mod.${fn}(...${JSON.stringify(args)}), ${JSON.stringify(expect)});`,
});
const frozen = (fn, args, expect) => ({
  name: `${fn} leaves its (frozen) input unchanged`,
  input: args,
  code: `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\n${deepFreeze}\nconst args = deepFreeze(${JSON.stringify(args)});\nlet got;\nassert.doesNotThrow(() => { got = mod.${fn}(...args); }, 'do not modify the input: work on a copy');\nassert.deepStrictEqual(got, ${JSON.stringify(expect)});`,
});
/** A test that re-uses an existing test's setup: everything before `marker` in test `from`, then `body`. */
const fromSetup = (name, from, marker, body) => (ex) => {
  const base = ex.tests[from].code;
  const at = base.indexOf(marker);
  if (at < 0) throw new Error(`interview-concepts: setup marker not found in ${ex.id}`);
  return { name, code: `${base.slice(0, at)}${body}` };
};
const sqlReseed = (name, oldInsert, newInsert, expect) => (ex) => {
  const base = ex.tests[1].code;
  const at = base.lastIndexOf('assert.deepStrictEqual(rows, ');
  if (!base.includes(oldInsert) || at < 0) throw new Error(`interview-concepts: cannot reseed ${ex.id}`);
  return { name, code: `${base.slice(0, at).replace(oldInsert, newInsert)}assert.deepStrictEqual(rows, ${JSON.stringify(expect)});` };
};

export const EXTRA_TESTS = {
  'js-async/async/map-limit': [() => ({ name: 'calls the worker exactly once per item', code: "assert.equal(typeof mod.mapLimit, 'function', 'export a function named mapLimit');\nlet calls = 0;\nconst out = await mod.mapLimit([1, 2, 3], 2, async (n, i) => { calls++; return n + i; });\nassert.equal(calls, 3, 'one worker call per item, no extra call past the end');\nassert.deepStrictEqual(out, [1, 3, 5]);" })],
  'typescript/ts-narrowing/parse-config': [() => ({ name: 'port 65535 is the largest valid port, and the input is not modified', code: "assert.equal(typeof mod.parseConfig, 'function', 'export a function named parseConfig');\nconst input = Object.freeze({ port: 65535, host: 'h', debug: true });\nassert.deepStrictEqual(mod.parseConfig(input), { port: 65535, host: 'h', debug: true });\nassert.throws(() => mod.parseConfig({ port: 65536 }), { name: 'TypeError' });" })],
  'typescript/ts-types/pick': [(ex) => ({ name: 'pick leaves a frozen input unchanged', code: "assert.equal(typeof mod.pick, 'function', 'export a function named pick');\nconst src = Object.freeze({ id: 1, name: 'Ada', role: 'admin' });\nconst got = mod.pick(src, ['id', 'name']);\nassert.deepStrictEqual(got, { id: 1, name: 'Ada' });\nassert.notStrictEqual(got, src);" })],
  'http-apis/http-semantics/cache-status': [() => ({ name: 'no-store wins over no-cache', code: "assert.equal(typeof mod.cacheStatus, 'function', 'export a function named cacheStatus');\nassert.equal(mod.cacheStatus({ 'cache-control': 'no-cache, no-store' }, 0), 'no-store');" })],
  'http-apis/http-semantics/parse-cookie-header': [() => row('parseCookieHeader', ['a=""'], { a: '' })],
  'http-apis/api-design/cursor-page': [() => row('paginate', [[{ id: 1 }, { id: 2 }], { limit: 2 }], { items: [{ id: 1 }, { id: 2 }], nextCursor: null })],
  'http-apis/api-design/merge-patch': [() => frozen('applyMergePatch', [{ a: 1, b: { c: 2 } }, { a: 3 }], { a: 3, b: { c: 2 } })],
  'security-perf/performance/latency-summary': [() => frozen('latencySummary', [[30, 10, 20]], { p50: 20, p95: 30, p99: 30, max: 30 })],
  'security-perf/performance/ttl-lru': [fromSetup('size drops an entry exactly at its expiry time', 0, 'const c = ', "const c = mod.createCache({ capacity: 5, ttlMs: 100, now, onEvict }); c.set('a', 1); t = 100; assert.equal(c.size(), 0); assert.deepStrictEqual(log, [['a', 1, 'expired']]);")],
  'databases/db-concepts/transfer': [
    fromSetup('a missing sender is "account not found", and the exact balance can be sent', 0, 'mod.transfer(db, 1, 2, 200);', "assert.throws(() => mod.transfer(db, 99, 1, 10), { message: 'account not found' }); mod.transfer(db, 2, 1, 100); assert.equal(bal(2), 0); assert.equal(bal(1), 600);"),
  ],
  'databases/sql-queries/more-than-manager': [sqlReseed('orders by name, not by insertion order',
    "INSERT INTO employees VALUES (21, 'Jo', 3, 7, 5000), (22, 'Abe', 3, 21, 4900);",
    "INSERT INTO employees VALUES (21, 'Jo', 3, 7, 5000), (23, 'Aaron', 1, 3, 9900);",
    [{ employee: 'Aaron', manager: 'Cai' }, { employee: 'Cai', manager: 'Ana' }, { employee: 'Eli', manager: 'Dee' }, { employee: 'Jo', manager: 'Gus' }])],
  'databases/sql-queries/top-two-per-dept': [sqlReseed('ties are ordered by name, not by insertion order',
    "INSERT INTO employees VALUES (24, 'Kim', 3, 7, 4000), (25, 'Lou', 3, 7, 3000), (26, 'Max', 1, 1, 9500);",
    "INSERT INTO employees VALUES (27, 'Abe', 2, 4, 6500), (28, 'Bea', 3, 7, 4000);",
    [{ department: 'Engineering', employee: 'Cai', salary: 9500, rnk: 1 }, { department: 'Engineering', employee: 'Ana', salary: 9000, rnk: 2 }, { department: 'Sales', employee: 'Abe', salary: 6500, rnk: 1 }, { department: 'Sales', employee: 'Eli', salary: 6500, rnk: 1 }, { department: 'Sales', employee: 'Dee', salary: 6000, rnk: 2 }, { department: 'Support', employee: 'Gus', salary: 4500, rnk: 1 }, { department: 'Support', employee: 'Hal', salary: 4500, rnk: 1 }, { department: 'Support', employee: 'Bea', salary: 4000, rnk: 2 }])],
};

/** Applies everything above (mutates and returns the course). */
export function applyCoreShape(course) {
  const used = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    const cut = CUT[key] ?? [];
    for (const slug of cut) if (!l.exercises.some((e) => e.id === slug)) throw new Error(`${C}: nothing to cut at ${key}/${slug}`);
    l.exercises = l.exercises.filter((e) => !cut.includes(e.id));
    l.exercises = l.exercises.map((e) => {
      const s = SPEAK[`${key}/${e.id}`];
      if (s) used.add(`${key}/${e.id}`);
      return s ? speak(e, s) : e;
    });
    if (key === 'http-apis/http-semantics') l.exercises = [...l.exercises, cachingDrill];
    if (NEW_CORE[key]) {
      const at = l.exercises.findIndex((e) => e.type === 'written');
      l.exercises.splice(at < 0 ? l.exercises.length : at, 0, NEW_CORE[key]);
    }
    for (const slug of CORE_CODE[key] ?? []) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex || ex.type !== 'code') throw new Error(`${C}: no code exercise ${key}/${slug} to mark core`);
      ex.tier = 'core';
    }
    const r = RETRIEVE[key];
    if (r) {
      l.exercises = [...r.items, ...l.exercises];
      l.explanation = l.explanation.replace(/^(\s*## [^\n]*\n)/, `$1\n${r.recap}\n`);
    }
    for (const ex of l.exercises) {
      const extra = EXTRA_TESTS[`${key}/${ex.id}`];
      if (extra) { ex.tests = [...ex.tests, ...extra.map((make) => make(ex))]; used.add(`${key}/${ex.id}`); }
    }
  }
  const missing = [...Object.keys(SPEAK), ...Object.keys(EXTRA_TESTS)].filter((k) => !used.has(k));
  if (missing.length) throw new Error(`${C}: shape entries for unknown exercises: ${missing.join(', ')}`);
  return course;
}
