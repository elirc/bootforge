import { writtenEx } from '../_lib.mjs';

// Wave 15 core shape for Reading Node.js (c19b): one explain-back per core lesson. Each states one of the lesson's
// key ideas (content/key-ideas/read-node.json) and puts its "why" in the rubric. Model answers are 200-350 characters.

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation, skills }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills: ['code-reading', ...skills], starter: '', difficulty: 2, tier: 'core' });

export const EXPLAIN_BACKS = {
  'events-streams/emitters': explain({
    slug: 'explain-emitter-error', title: 'Explain: the error event and listener leaks',
    prompt: 'In 2–3 sentences, explain what happens when an EventEmitter emits `error` with no listener, why a listener added inside a request handler is a leak, and what you look for when you read emitter code.',
    solution: 'Emitting `error` with no error listener throws, and with nothing catching it the process crashes. A listener added per request is never removed, so every request keeps one more closure alive and the emitter warns past 10. When reading, I look for the error handler and for on() calls outside startup code.',
    rubric: [
      { id: 'error-throws', label: 'Says an unhandled `error` event throws (and can crash the process).' },
      { id: 'per-request-leak', label: 'Explains that per-request listeners accumulate and keep memory alive.' },
      { id: 'why-review', label: 'Says why it matters when reading: look for the error listener and where `on()` is called.' },
    ],
    hints: ['Which event name is special in EventEmitter?', 'How many times does a request handler run?'],
    explanation: 'Both bugs are invisible in a quick test (one request, no error) and fatal in production, which is why the review habit is to look for them by reading.',
    skills: ['event-driven', 'error-handling'],
  }),
  'events-streams/streams': explain({
    slug: 'explain-pipeline', title: 'Explain: pipeline() and chunk boundaries',
    prompt: 'In 2–3 sentences, explain why `pipeline()` is preferred over `.pipe()` chains, and why a line-based stream reader must keep the unfinished tail of each chunk.',
    solution: '.pipe() handles backpressure but does not forward errors or close the other streams, so a failure leaks handles and goes unhandled; pipeline() forwards the error and destroys every stage. Chunks split anywhere, even mid-line, so a reader keeps the tail and prepends it to the next chunk, or it cuts records in half.',
    rubric: [
      { id: 'pipeline-errors', label: 'Says pipeline() forwards errors and cleans up every stage, unlike .pipe().' },
      { id: 'chunk-tail', label: 'Says chunks can split a line, so the tail is carried into the next chunk.' },
      { id: 'why-leak', label: 'Names the cost of getting it wrong: leaked handles or unhandled errors, or broken records.' },
    ],
    hints: ['What does `.pipe()` do when the middle stream fails?', 'Where can a chunk end?'],
    explanation: 'Stream code usually works on small test files. Reading for error propagation and chunk boundaries is how you find the bugs that only large or failing inputs trigger.',
    skills: ['streams'],
  }),
  'crud-api/repositories': explain({
    slug: 'explain-repository-review', title: 'Explain: reviewing a repository',
    prompt: 'In 2–3 sentences, explain the checks you run on every statement in a repository, and why one missing check can expose other users\' data.',
    solution: 'Every value is a bound ? parameter, every SELECT, UPDATE and DELETE is scoped with owner_id = ?, and writes check changes so "nothing matched" is not reported as success. One unscoped or concatenated statement is enough: a guessed id or a quote in a filter then reads or writes another user\'s rows.',
    rubric: [
      { id: 'bound', label: 'Names bound parameters instead of building SQL from values.' },
      { id: 'scoped', label: 'Names owner (or tenant) scoping on reads and writes, and checking `changes`.' },
      { id: 'why-one-statement', label: 'Says one statement without the check is enough to leak or change other users\' data.' },
    ],
    hints: ['Which part of each query decides whose rows it touches?'],
    explanation: 'Repositories are short, and each line is a security decision. A checklist applied to every statement finds the one that the rest of the file makes look safe.',
    skills: ['injection-defense', 'authorization'],
  }),
  'crud-api/rest-handlers': explain({
    slug: 'explain-handler-contract', title: 'Explain: the handler contract',
    prompt: 'In 2–3 sentences, explain why a handler answers 404 both for a missing record and for someone else\'s, and why a repeated DELETE that answers 404 is still idempotent.',
    solution: 'If "not yours" answered 403 or 204 while "missing" answered 404, a caller could probe ids and learn which records exist, so both get the same 404. Idempotency is about the effect on the server: after the first DELETE the record stays gone, so a second call that answers 404 changes nothing and is still idempotent.',
    rubric: [
      { id: 'same-404', label: 'Says missing and not-yours share one 404 answer.' },
      { id: 'why-oracle', label: 'Explains that different answers would reveal which ids exist (an existence oracle).' },
      { id: 'idempotent-effect', label: 'Says idempotency is about the server state, not the repeated status code.' },
    ],
    hints: ['What could an attacker learn by requesting ids 1, 2, 3, … if the answers differed?'],
    explanation: 'Status codes are part of the API contract and part of its security. Reading handlers against the house conventions catches both broken clients and information leaks.',
    skills: ['http-semantics', 'authorization'],
  }),
  'crud-api/transactions': explain({
    slug: 'explain-transaction-n1', title: 'Explain: transactions and N+1',
    prompt: 'In 2–3 sentences, explain what you check in a multi-statement write and in code that loads children for a list of parents, and why tests that only compare results miss one of them.',
    solution: 'A multi-statement write needs one transaction with ROLLBACK on every failure path, or a failure leaves half an order behind. Loading children with a query inside a loop runs N+1 statements; one IN (...) query and grouping in memory runs two. An N+1 returns the same data, so only a query count shows it.',
    rubric: [
      { id: 'transaction', label: 'Says every multi-statement write needs a transaction that rolls back on any failure.' },
      { id: 'n-plus-one', label: 'Describes the N+1 (a query per parent) and the batched fix.' },
      { id: 'why-tests-miss', label: 'Says an N+1 returns correct data, so result-only tests cannot catch it.' },
    ],
    hints: ['If the second statement fails, what has the first one already done?', 'How many queries run for 300 orders?'],
    explanation: 'Both questions, "what is left behind if this fails halfway?" and "how many queries for N records?", are answered by reading, and both catch bugs that small, happy-path tests never show.',
    skills: ['sql-transactions'],
  }),
  'crud-ops/idempotency': explain({
    slug: 'explain-idempotency-code', title: 'Explain: reading idempotent write code',
    prompt: 'In 2–3 sentences, explain the three things idempotent write code must get right about the key, and why the stored response and the payment must be saved together.',
    solution: 'Responses are stored and looked up by the key, the fingerprint covers every field so a reused key with a different body gets a 422, and errors are stored and replayed too. If the payment commits but the key record does not, a retry looks new and charges again, so both go in one transaction.',
    rubric: [
      { id: 'key-lookup', label: 'Says lookup and storage use the key (not the body).' },
      { id: 'fingerprint', label: 'Says the fingerprint must cover every field, rejecting a reused key with a different body.' },
      { id: 'why-atomic', label: 'Explains that a crash between the work and the key record causes a double charge, so they share a transaction.' },
    ],
    hints: ['What happens if the server crashes between "did the work" and "remembered that I did"?'],
    explanation: 'Idempotency protects against partial failure. Each check guards a different retry scenario, and the transaction is what makes the protection hold exactly when it is needed.',
    skills: ['idempotency'],
  }),
  'handlers-workers/middleware': explain({
    slug: 'explain-middleware-flow', title: 'Explain: how errors flow through middleware',
    prompt: 'In 2–3 sentences, explain how an Express-style framework decides which layer runs after an error, and why an un-awaited async call in a handler breaks that flow.',
    solution: 'Layers run in registration order; a throw or next(err) skips ordinary middleware until an error handler, recognised by its four parameters. The framework catches errors only from layers it awaits, so an un-awaited promise rejects outside its try/catch: the request hangs or crashes instead of reaching the handler.',
    rubric: [
      { id: 'order-arity', label: 'Says layers run in order and error handlers are found by having four parameters.' },
      { id: 'skip', label: 'Says an error skips ordinary layers until an error handler.' },
      { id: 'why-await', label: 'Explains that a rejection that is not awaited escapes the framework\'s try/catch.' },
    ],
    hints: ['How does Express tell `(err, req, res, next)` from `(req, res, next)`?'],
    explanation: 'Middleware bugs are ordering and plumbing bugs. Knowing exactly how the core loop dispatches lets you predict any request by reading the stack top to bottom.',
    skills: ['error-handling', 'async-control-flow'],
  }),
  'handlers-workers/worker-hunt': explain({
    slug: 'explain-retry-policy', title: 'Explain: a worker\'s retry policy',
    prompt: 'In 2–3 sentences, explain how you check a worker\'s retry and concurrency limits when reading it, and why permanent errors are handled differently.',
    solution: 'I trace the exact boundary: the counter is incremented before the attempt, so retry only while attempts < max, and start jobs only while active < concurrency. Off-by-one there means an extra attempt or an extra call to a rate-limited API. Permanent errors such as invalid input fail at once, since retrying them only burns time and slots.',
    rubric: [
      { id: 'boundary', label: 'Says to trace the counter at the boundary (when it is incremented, < vs <=).' },
      { id: 'why-limits', label: 'Says what an off-by-one costs: an extra attempt or more concurrent calls than allowed.' },
      { id: 'permanent', label: 'Explains that permanent errors skip retries because retrying cannot help.' },
    ],
    hints: ['After the third failure, what is `job.attempts`?'],
    explanation: 'Retry loops are where small comparisons have large effects: duplicate emails, rate-limit bans, poison jobs that never stop. Reading them at the boundary is the fastest way to verify them.',
    skills: ['background-jobs', 'reliability'],
  }),
};
