import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for Events, Queues & Real-Time Apps: the whole course reviewed through the
// teaching-method formats (recall, Parsons, fill-in, spot-the-bug, matching, worked examples).

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about events, queues and real-time systems. **Answer it in your head (or out loud) before you flip.**
Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got part of it wrong. The card comes back in your review queue soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Why does \`emit\` loop over a copy of the listener array?*

1. Commit to an answer first, for example "so listeners can't change it".
2. Flip: the answer is that a listener may unsubscribe itself during the emit (every \`once\` listener does). Removing an entry from the live array shifts the indexes, so the loop silently skips the next listener. The snapshot keeps the set fixed for that one emit.
3. Your answer was close but missed the skipped-listener failure, which is the part that matters when you debug. Press **Again**.

Cards in this course often ask *why* a rule exists. The why is what lets you recognize the bug when you meet it in real code.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing a rule like "add jitter" without the failure it prevents (the thundering herd). Say the failure out loud too.
`, [
  flashcard({ slug: 'card-emit-sync', front: 'The code runs `console.log("a"); bus.emit("saved"); console.log("b");` and the listener logs `"listener"`. In what order do the lines print, and why?', back: '`a`, `listener`, `b`. `emit` is **synchronous**: it calls every listener and only returns after they have all finished.', explanation: 'Events are not queued or deferred unless a listener chooses to do async work itself.', skills: ['event-driven'] }),
  flashcard({ slug: 'card-emit-snapshot', front: 'Why does a correct `emit` loop over a copy of the listener array instead of the live array?', back: 'A listener can unsubscribe itself mid-emit (every `once` listener does). Splicing the live array shifts the indexes, so the loop skips the next listener. A snapshot such as `[...list]` keeps the set fixed for that emit.', explanation: 'The symptom is a listener that silently never runs, which makes this a hard bug to trace without knowing the rule.', skills: ['event-driven'] }),
  flashcard({ slug: 'card-off-one', front: 'The same function was registered twice with `on`. What should one call to `off(name, fn)` do?', back: 'Remove **one** registration (Node removes the most recent one, hence `lastIndexOf`), so the function stays registered once. Using `filter` would remove every copy.', explanation: 'Each `on` is a separate registration, so each `off` undoes exactly one of them.', skills: ['event-driven'] }),
  flashcard({ slug: 'card-once-wrapper', front: 'How is `once(name, fn)` built on top of `on` and `off`?', back: 'Register a wrapper that first unsubscribes itself, then calls `fn` with the arguments. Store the original `fn` on the wrapper so `off(name, fn)` can still find and remove it.', explanation: 'Unsubscribing first means a listener that emits the same event again cannot run twice.', skills: ['event-driven', 'closures'] }),
  flashcard({ slug: 'card-error-event', front: 'In Node, what happens when you emit `"error"` and no `"error"` listener is registered?', back: '`emit` **throws** the error. In a server, that unhandled exception can crash the process, so always attach an error listener to emitters you own.', explanation: 'No other event name has this rule. Any other event with no listeners just returns `false`.', skills: ['event-driven', 'error-handling'] }),
  flashcard({ slug: 'card-throwing-listener', front: 'One listener throws during a synchronous `emit`. What happens to the listeners after it, and what is the fix?', back: 'They never run, and the exception surfaces at the `emit` call site. Wrap each call in `try/catch` and collect or report the errors so unrelated features stay isolated.', explanation: 'Listeners usually belong to different features. One broken feature should not silence the others.', skills: ['error-handling', 'event-driven'] }),
  flashcard({ slug: 'card-listener-leak', front: 'What is a listener leak, and what design makes it hard to cause?', back: 'A listener that outlives its purpose, such as a per-request subscription that is never removed. The fix is ownership: whoever subscribes keeps the unsubscribe handle, or a **scope** tracks its subscriptions and disposes them together.', explanation: 'Node\'s MaxListenersExceededWarning is a leak report. Treat it as a bug, not noise.', skills: ['event-driven'] }),
  flashcard({ slug: 'card-pubsub-broker', front: 'What does a pub/sub broker add compared to a plain emitter?', back: 'A middleman. Publishers send to a **topic** without knowing who receives it, and subscribers register interest in topics without knowing who publishes. Neither side holds a reference to the other.', explanation: 'That decoupling lets you add a new consumer (say, analytics) without touching the publisher\'s code.', skills: ['event-driven', 'design-patterns'] }),
  flashcard({ slug: 'card-wildcards', front: 'In AMQP-style topics, how do `*` and `#` differ?', back: '`*` matches **exactly one** segment. `#` (as the last segment) matches **zero or more** segments. So `orders.*` matches `orders.created` but not `orders.eu.created`, while `orders.#` matches both, and `orders` itself.', explanation: 'Mixing them up is the classic routing bug: one-segment subscribers suddenly receive deep topics.', skills: ['event-driven'] }),
  flashcard({ slug: 'card-envelope-fields', front: 'Name the four envelope fields this course uses besides `payload`, and what each is for.', back: '`type` picks the handler and payload shape, `v` is the schema version, `id` identifies the message for deduplication, and `ts` is the timestamp.', explanation: 'A uniform outer shape means parsing, validation and routing work the same way for every message type.', skills: ['discriminated-unions'] }),
  flashcard({ slug: 'card-untrusted-json', front: 'Why must `JSON.parse` on network input always sit inside `try/catch`?', back: 'Malformed input makes it throw. Without a catch, one client sending `{oops` can crash the handler or the whole server, which is a denial-of-service hole.', explanation: 'Return an `invalid-json` result instead, the same way you handle any other bad message.', skills: ['error-handling', 'crud-validation'] }),
  flashcard({ slug: 'card-version-upgrade', front: 'A payload shape changes. How should the receiver handle old and new versions?', back: 'Bump `v` and write an **upgrader** that converts old versions to the current one before dispatch, so handlers only see the newest shape. Reject unknown future versions clearly.', explanation: 'Branching on which optional fields happen to be present breaks as soon as two versions share a field.', skills: ['discriminated-unions'] }),
  flashcard({ slug: 'card-chunk-buffer', front: 'A newline-delimited JSON stream arrives in chunks. What must the decoder do with the text after the last newline in a chunk?', back: 'Keep it in a buffer. It is the start of a message that the next chunk will finish. Only complete lines are parsed.', explanation: 'Networks split data anywhere. Treating each chunk as whole messages breaks the first time a message straddles two chunks.', skills: ['streams'] }),
  flashcard({ slug: 'card-backoff-cap-jitter', front: 'Write the full-jitter backoff delay for `attempt` (starting at 0) with `base`, `max` and an injected `random`.', back: '`Math.floor(random() * Math.min(max, base * 2 ** attempt))`. The cap grows exponentially, `Math.min` stops it at `max`, and `random()` spreads clients across `[0, cap)`.', explanation: 'Injecting `random` lets a test pin it to 0.5 and assert exact delays.', skills: ['reliability'] }),
  flashcard({ slug: 'card-thundering-herd', front: 'What is the thundering herd, and which part of a backoff policy prevents it?', back: 'Thousands of clients disconnected at the same moment all retry at the same moments, flattening the server each time. **Jitter** (randomizing each delay) spreads them out.', explanation: 'Exponential backoff alone slows retries down, but it keeps every client in lockstep.', skills: ['reliability'] }),
  flashcard({ slug: 'card-half-open', front: 'The socket still reports OPEN but no data arrives. What is this called and what detects it?', back: 'A **half-open** connection. A **heartbeat** detects it: if nothing has arrived for longer than the timeout (`now() - lastSeen > timeoutMs`), treat the connection as dead and reconnect.', explanation: 'Close events never fire for a half-open connection, so waiting for them leaves the client stuck.', skills: ['reliability'] }),
  flashcard({ slug: 'card-reset-attempts', front: 'A client reconnects successfully after five failed attempts. What must happen to its attempt counter, and why?', back: 'Reset it to 0. Otherwise the next short blip starts at a huge backoff delay, as if the outage had never ended.', explanation: 'Backoff measures how long the current outage has lasted, not the client\'s whole history.', skills: ['reliability'] }),
  flashcard({ slug: 'card-seq-classify', front: 'A client has applied changes up to seq `last`. How does it classify an incoming `seq`?', back: '`seq <= last`: duplicate, drop it. `seq === last + 1`: apply it. `seq > last + 1`: a gap, so buffer it until the missing ones arrive (or resync if the gap persists).', explanation: 'Applying in arrival order instead of seq order corrupts state whenever messages are reordered or replayed.', skills: ['consistency'] }),
  flashcard({ slug: 'card-structural-sharing', front: 'An immutable patch changes `doc.items.i3.title`. Which objects get new references?', back: 'Only the objects along the path: `doc`, `doc.items` and `doc.items.i3`. Untouched branches such as `doc.users` keep their old references.', explanation: 'UIs compare references to decide what to re-render, so this keeps updates both correct and cheap.', skills: ['immutability'] }),
  flashcard({ slug: 'card-at-least-once', front: 'Why do real queues deliver "at least once", and what makes that safe?', back: 'A worker can finish the work and crash before acknowledging it, so the queue must redeliver. **Idempotent handlers** make it safe: a second run has the same effect as the first.', explanation: 'Exactly-once delivery is not achievable across a network in general. Exactly-once *effects* are.', skills: ['idempotency', 'background-jobs'] }),
  flashcard({ slug: 'card-record-after', front: 'An idempotent handler stores processed message ids. When must it record the id?', back: '**After** the work succeeds. Recording it first means a crash mid-work marks the job as done, and the retry is skipped forever.', explanation: 'Ideally the id is stored in the same transaction as the side effect, so the two cannot disagree.', skills: ['idempotency'] }),
  flashcard({ slug: 'card-dlq', front: 'When should a failed job go to the dead-letter queue instead of being retried?', back: 'When the error is permanent (bad input, 4xx, `retryable: false`) or the job has used all its attempts. The job is parked with its error recorded, so nothing is silently lost.', explanation: 'Retrying a poison message forever wastes capacity and can block the queue.', skills: ['background-jobs', 'reliability'] }),
  flashcard({ slug: 'card-sse-frame', front: 'What ends an SSE event, and how do you send data that contains newlines?', back: 'A **blank line** dispatches the event. Multi-line data is split so each line gets its own `data:` prefix. The client joins them back with `\\n`.', explanation: 'Without the blank line the browser buffers forever. A raw newline inside one data line would end the field early.', skills: ['http-semantics', 'streams'] }),
  flashcard({ slug: 'card-last-event-id', front: 'How does an EventSource resume after a dropped connection?', back: 'It reconnects automatically and sends the `Last-Event-ID` header with the last `id` it received. The server replays everything after that id, or tells the client to reset if the id is gone.', explanation: 'This is why SSE events should carry ids. Without them, every reconnect loses the events sent while the client was away.', skills: ['http-semantics', 'reliability'] }),
  flashcard({ slug: 'card-partition-key', front: 'In a partitioned log, where is ordering guaranteed, and how do you keep one order\'s events in sequence?', back: 'Only **within a partition**. Give every event for that order the same key (the order id), since `hash(key) % partitions` sends equal keys to the same partition.', explanation: 'Random or missing keys spread related events across partitions, and consumers then see them out of order.', skills: ['partitioning', 'system-design'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order.
It isolates **program structure**: what must happen first, what belongs inside a block, and what each step depends on. You don't have to recall syntax from scratch.

Some problems include **distractors**: plausible lines that do not belong. In this course, a distractor is usually one of the classic real-time bugs, such as looping over a live listener array or recording an idempotency key too early. Leave them out.

### Worked example

Goal: a capped exponential backoff delay. Scrambled:

\`\`\`js
  return Math.min(max, raw);
function backoffDelay(attempt, base, max) {
}
  const raw = base * 2 ** attempt;
\`\`\`

Reasoning: the signature comes first and the closing brace last. \`raw\` must exist before the line that uses it, so the \`const\` comes before the \`return\`. Ask of every line: "what does this line need to exist already?" That question orders most Parsons problems.

### Common mistakes

- Ignoring indentation. Deeper lines live inside a block or a returned function.
- Putting a \`return\` before code that still needs to run. Nothing after a \`return\` executes.
- Picking a distractor because it looks shorter. Check it against the prompt's exact rules.
`, [
  parsonsEx({
    slug: 'parsons-emit-snapshot', title: 'emit with a snapshot', difficulty: 1,
    prompt: 'Arrange the lines into the `emit` method of an emitter whose `listeners` Map holds an array per event name. Every listener must run, even if one unsubscribes itself mid-emit. Return whether any listener ran.',
    lines: ['emit(name, ...args) {', '  const list = [...(listeners.get(name) ?? [])];', '  for (const fn of list) fn(...args);', '  return list.length > 0;', '}'],
    distractors: ['  for (const fn of listeners.get(name) ?? []) fn(...args);'],
    hints: ['Which loop keeps working if a listener removes itself from the live array?'],
    explanation: 'Copying the array first means a self-removing listener (such as a `once` wrapper) cannot shift the indexes under the loop. The distractor loops over the live array, so the listener after a self-removing one would be skipped.',
    skills: ['event-driven'],
  }),
  parsonsEx({
    slug: 'parsons-once', title: 'once on top of on and off', difficulty: 1,
    prompt: 'Arrange the lines into `once(emitter, name, fn)`: `fn` runs at most once, receives the emitted arguments, and is unsubscribed before it runs.',
    lines: ['function once(emitter, name, fn) {', '  const wrapper = (...args) => {', '    emitter.off(name, wrapper);', '    fn(...args);', '  };', '  emitter.on(name, wrapper);', '}'],
    hints: ['The wrapper must exist before it can be registered.', 'The prompt says the listener is unsubscribed before `fn` runs.'],
    explanation: 'The wrapper is defined first, then registered. Inside it, `off` runs before `fn`, so if `fn` emits the same event again the wrapper is already gone and cannot run a second time.',
    skills: ['event-driven', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-emit-safely', title: 'Isolate throwing listeners',
    prompt: 'Arrange the lines into `emitSafely(listeners, ...args)`: call every listener in order even if some throw, and return the array of errors thrown.',
    lines: ['function emitSafely(listeners, ...args) {', '  const errors = [];', '  for (const fn of listeners) {', '    try {', '      fn(...args);', '    } catch (err) {', '      errors.push(err);', '    }', '  }', '  return errors;', '}'],
    distractors: ['      throw err;'],
    hints: ['If the catch block rethrows, do the later listeners still run?'],
    explanation: 'Each call gets its own `try/catch`, so one failure is recorded and the loop moves on to the next listener. Rethrowing (the distractor) would stop the loop at the first broken listener, which is exactly the behavior this function exists to prevent.',
    skills: ['error-handling', 'event-driven'],
  }),
  parsonsEx({
    slug: 'parsons-match-topic', title: 'Match a wildcard topic',
    prompt: 'Arrange the lines into `matchTopic(pattern, topic)` with AMQP rules: `*` matches exactly one segment, and `#` as the last segment matches zero or more. `matchTopic("orders.*", "orders.eu.created")` must be `false`.',
    lines: ['function matchTopic(pattern, topic) {', '  const [p, s] = [pattern.split("."), topic.split(".")];', '  for (let i = 0; i < p.length; i++) {', '    if (p[i] === "#") return i === p.length - 1;', '    if (i >= s.length || (p[i] !== "*" && p[i] !== s[i])) return false;', '  }', '  return p.length === s.length;', '}'],
    distractors: ['  return true;'],
    hints: ['After the loop, can the topic still have segments the pattern never looked at?', 'The `#` check must run before a segment comparison would reject it.'],
    explanation: 'The `#` check comes first so it is never compared literally. After the loop, the final length check rejects topics with leftover segments. Returning `true` there (the distractor) would turn every pattern into a prefix match, so `orders.*` would match `orders.eu.created`.',
    skills: ['event-driven'],
  }),
  parsonsEx({
    slug: 'parsons-parse-message', title: 'Parse untrusted message text',
    prompt: 'Arrange the lines into `parseMessage(raw)`: return `{ ok: false, error: "invalid-json" }` for malformed JSON, `{ ok: false, error: "not-object" }` for anything that is not a plain object (including `null` and arrays), and `{ ok: true, msg }` otherwise.',
    lines: ['function parseMessage(raw) {', '  let msg;', '  try {', '    msg = JSON.parse(raw);', '  } catch {', '    return { ok: false, error: "invalid-json" };', '  }', '  if (typeof msg !== "object" || msg === null || Array.isArray(msg)) return { ok: false, error: "not-object" };', '  return { ok: true, msg };', '}'],
    distractors: ['  const msg = JSON.parse(raw);'],
    hints: ['Which version of the parse line can throw without being caught?', '`msg` is assigned inside the `try` block but used after it.'],
    explanation: '`msg` is declared with `let` before the `try`, so it can be assigned inside the block and read after it. The distractor parses outside any `try`, so one malformed frame would throw out of the function. `typeof null` is `"object"` and arrays are objects too, so both need explicit checks.',
    skills: ['error-handling', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-upgrade-v1', title: 'Upgrade a v1 message',
    prompt: 'Version 1 of `chat.sent` had `payload: { text, user }`. Version 2 has `payload: { text, author: { id } }`. Arrange the lines into `upgrade(msg)`: return v2 messages unchanged, convert v1, and throw for any other version.',
    lines: ['function upgrade(msg) {', '  if (msg.v === 2) return msg;', '  if (msg.v !== 1) throw new Error("unsupported version " + msg.v);', '  const { text, user } = msg.payload;', '  return { ...msg, v: 2, payload: { text, author: { id: user } } };', '}'],
    hints: ['If the "not version 1" check ran first, what would happen to a v2 message?'],
    explanation: 'The v2 guard must come first, because a v2 message would otherwise fail the `v !== 1` check and throw. Only v1 messages reach the destructuring line, which builds the new payload shape and bumps `v`.',
    skills: ['discriminated-unions'],
  }),
  parsonsEx({
    slug: 'parsons-reconnect-plan', title: 'Plan a reconnect schedule',
    prompt: 'Arrange the lines into `reconnectPlan({ base, max, maxAttempts }, random)`. Return `{ delays, totalMs }`, where `delays` holds a full-jitter delay for each attempt from 0 to `maxAttempts - 1`.',
    lines: ['function reconnectPlan({ base, max, maxAttempts }, random) {', '  const delays = [];', '  for (let attempt = 0; attempt < maxAttempts; attempt++) {', '    const cap = Math.min(max, base * 2 ** attempt);', '    delays.push(Math.floor(random() * cap));', '  }', '  const totalMs = delays.reduce((a, b) => a + b, 0);', '  return { delays, totalMs };', '}'],
    distractors: ['    const cap = base * 2 ** attempt;'],
    hints: ['A backoff that never stops growing can reach hours. Which `cap` line prevents that?'],
    explanation: 'Each attempt computes a capped exponential window and picks a random delay inside it. The total is summed only after the loop finishes. The distractor drops `Math.min`, so after a long outage the wait would grow without bound.',
    skills: ['reliability'],
  }),
  parsonsEx({
    slug: 'parsons-set-in', title: 'Immutable set at a path',
    prompt: 'Arrange the lines into `setIn(obj, path, value)`: return a new object with `value` at `path`, copying only the objects along the path and sharing everything else.',
    lines: ['function setIn(obj, path, value) {', '  const [key, ...rest] = path;', '  if (rest.length === 0) return { ...obj, [key]: value };', '  return { ...obj, [key]: setIn(obj[key] ?? {}, rest, value) };', '}'],
    distractors: ['  obj[key] = value; return obj;'],
    hints: ['Which line is the base case: the last key in the path?'],
    explanation: 'The function peels off one key per call. At the last key it returns a shallow copy with the value replaced. Otherwise it copies this level and recurses into the child. The distractor mutates `obj`, so a UI comparing references would never see the change.',
    skills: ['immutability', 'recursion'],
  }),
  parsonsEx({
    slug: 'parsons-make-idempotent', title: 'Make a handler idempotent',
    prompt: 'Arrange the lines into `makeIdempotent(handler)`. A duplicate message id returns the saved result without calling `handler` again. If `handler` throws, nothing is recorded, so a retry can still run.',
    lines: ['function makeIdempotent(handler) {', '  const results = new Map();', '  return (msg) => {', '    if (results.has(msg.id)) return results.get(msg.id);', '    const result = handler(msg);', '    results.set(msg.id, result);', '    return result;', '  };', '}'],
    distractors: ['    results.set(msg.id, "processing");'],
    hints: ['When should the id be recorded: before or after the handler succeeds?'],
    explanation: 'The duplicate check comes first, then the handler runs, and only a successful result is stored. Recording the id before running (the distractor) means a crash mid-work leaves the id marked, and every retry would be skipped.',
    skills: ['idempotency', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-on-failure', title: 'Retry or dead-letter',
    prompt: 'Arrange the lines into `onFailure(job, err, { now, maxAttempts, base })`. Count the failed attempt. Permanent errors (`err.retryable === false`) and jobs out of attempts go to the DLQ with the error message. Others retry after `base * 2 ** (attempts - 1)` ms. Never mutate `job`.',
    lines: ['function onFailure(job, err, { now, maxAttempts, base }) {', '  const attempts = job.attempts + 1;', '  if (err.retryable === false || attempts >= maxAttempts) {', '    return { kind: "dead", job: { ...job, attempts, error: err.message } };', '  }', '  const delay = base * 2 ** (attempts - 1);', '  return { kind: "retry", job: { ...job, attempts, runAt: now + delay } };', '}'],
    distractors: ['  job.attempts += 1;'],
    hints: ['The prompt says never mutate `job`.', 'The delay is only needed on the retry path.'],
    explanation: 'The new attempt count is computed into a local first, because both branches need it. The dead-letter check returns early, and the backoff delay is computed only for retries. The distractor mutates the caller\'s job object, which the prompt forbids.',
    skills: ['background-jobs', 'reliability'],
  }),
  parsonsEx({
    slug: 'parsons-concurrency', title: 'A concurrency-limited runner', difficulty: 3,
    prompt: 'Arrange the lines into `runWithConcurrency(tasks, limit)`. `tasks` are functions returning promises. Run at most `limit` at once, start the next task as soon as any slot frees up, and return results in task order.',
    lines: ['async function runWithConcurrency(tasks, limit) {', '  const results = []; let next = 0;', '  async function worker() {', '    while (next < tasks.length) {', '      const i = next++;', '      results[i] = await tasks[i]();', '    }', '  }', '  const workers = Array.from({ length: Math.min(limit, tasks.length) }, worker);', '  await Promise.all(workers);', '  return results;', '}'],
    hints: ['Each worker keeps pulling the next index until none are left.', 'Why must `i` be captured before the `await`?'],
    explanation: 'Each worker claims an index with `next++` before awaiting, so two workers never run the same task, and the result goes into its own slot to keep task order. Starting `limit` workers that each loop means a slow task only holds one slot while the others keep going.',
    skills: ['async-control-flow', 'background-jobs'],
  }),
  parsonsEx({
    slug: 'parsons-format-sse', title: 'Format an SSE frame',
    prompt: 'Arrange the lines into `formatSSE({ id, event, data })` for string `data`. Write `id` then `event` (each only when given), one `data:` line per line of text, and the blank line that dispatches the event.',
    lines: ['function formatSSE({ id, event, data }) {', '  let out = "";', '  if (id !== undefined) out += "id: " + id + "\\n";', '  if (event) out += "event: " + event + "\\n";', '  for (const line of data.split("\\n")) out += "data: " + line + "\\n";', '  return out + "\\n";', '}'],
    distractors: ['  out += "data: " + data + "\\n";'],
    hints: ['What happens to a raw newline inside a single `data:` line?'],
    explanation: 'Each line of text gets its own `data:` prefix, and the extra `\\n` at the end produces the blank line that makes the browser dispatch the event. The distractor writes multi-line text into one `data:` line, so the first newline would end the field and corrupt the frame.',
    skills: ['http-semantics', 'streams'],
  }),
  parsonsEx({
    slug: 'parsons-events-since', title: 'Resume from Last-Event-ID',
    prompt: 'Arrange the lines into `eventsSince(log, lastEventId)`. With no id, send the whole log. If the id is not in the log (it was trimmed), send the whole log with `reset: true`. Otherwise send only the events after it.',
    lines: ['function eventsSince(log, lastEventId) {', '  if (lastEventId === undefined) return { events: log, reset: false };', '  const i = log.findIndex((e) => e.id === lastEventId);', '  if (i === -1) return { events: log, reset: true };', '  return { events: log.slice(i + 1), reset: false };', '}'],
    distractors: ['  return { events: log.slice(i), reset: false };'],
    hints: ['The client already has the event with `lastEventId`. Should it be sent again?'],
    explanation: 'The index is found first, then the "trimmed" case returns early with `reset: true` so the client reloads its state. `slice(i + 1)` starts after the last event the client saw. The distractor resends that event, so every reconnect would deliver one duplicate.',
    skills: ['http-semantics', 'reliability'],
  }),
  parsonsEx({
    slug: 'parsons-drop-oldest', title: 'A drop-oldest buffer', difficulty: 1,
    prompt: 'Arrange the lines into `enqueue(buffer, msg, maxBuffer)` for a slow subscriber. Append `msg` without mutating `buffer`, keep at most `maxBuffer` of the newest messages, and report how many were dropped.',
    lines: ['function enqueue(buffer, msg, maxBuffer) {', '  const next = [...buffer, msg];', '  const dropped = Math.max(0, next.length - maxBuffer);', '  return { buffer: next.slice(dropped), dropped };', '}'],
    distractors: ['  return { buffer: next.slice(0, maxBuffer), dropped };'],
    hints: ['Which end of the array holds the oldest messages?'],
    explanation: 'New messages are appended at the end, so the oldest are at the front. `slice(dropped)` removes exactly the overflow from the front. The distractor keeps the first `maxBuffer` items, which drops the newest message instead.',
    skills: ['immutability', 'system-design'],
  }),
  parsonsEx({
    slug: 'parsons-consumer-lag', title: 'Consumer lag per partition', difficulty: 1,
    prompt: 'Arrange the lines into `consumerLag(endOffsets, committed)`. `endOffsets[p]` is partition p\'s next offset, and `committed[p]` is the group\'s committed offset (missing means 0). Return the lag of every partition as an array.',
    lines: ['function consumerLag(endOffsets, committed) {', '  const lag = [];', '  for (let p = 0; p < endOffsets.length; p++) {', '    lag.push(endOffsets[p] - (committed[p] ?? 0));', '  }', '  return lag;', '}'],
    hints: ['Lag is how far the committed position is behind the end of the log.'],
    explanation: 'Lag is the end offset minus the committed offset, with `?? 0` for partitions the group has never committed. A growing lag means the consumer group is falling behind, which makes this the most important stream metric.',
    skills: ['observability', 'system-design'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. They sit between reading code and writing it: you focus on the one decision each blank represents.

Type exactly what belongs in each blank. Extra spaces don't matter, and code blanks are case-sensitive. The last few exercises are vocabulary blanks, where you type one plain word.

### Worked example

\`\`\`js
function isAlive(lastSeen, now, timeoutMs) {
  return now - lastSeen ___ timeoutMs;
}
\`\`\`

Reason it out from the meaning: \`now - lastSeen\` is how long the connection has been silent. The connection is alive while that silence is **at most** the timeout, so the blank is \`<=\`. If you typed \`>\`, you wrote \`isDead\` instead. Reading the expression out loud as a sentence ("silence is at most the timeout") is a quick way to check an operator.

### Common mistakes

- Typing a whole line when the blank is one token.
- Mixing up \`??\` and \`||\`, or \`<\` and \`<=\`. In timing and offset code, the boundary case is usually the one the tests check.
- Forgetting that method names are case-sensitive: \`JSON.Parse\` does not exist.
`, [
  fillEx({
    slug: 'fill-once-off', title: 'A once wrapper', difficulty: 1,
    prompt: 'Complete `once` so the wrapper removes itself and then calls `fn` with the same arguments.',
    template: 'function once(emitter, name, fn) {\n  const wrapper = (...args) => {\n    emitter.___(name, wrapper);\n    fn(___args);\n  };\n  emitter.on(name, wrapper);\n}',
    blanks: [['off', 'removeListener'], ['...']],
    hints: ['One emitter method unregisters a listener.', 'The arguments are an array, but `fn` expects them spread out.'],
    explanation: '`off` (or its Node alias `removeListener`) unregisters the wrapper before `fn` runs, so `fn` can never run twice. The spread `...args` passes the emitted values as separate arguments.',
    skills: ['event-driven'],
  }),
  fillEx({
    slug: 'fill-off-one', title: 'Remove one registration',
    prompt: 'Complete `off` so it removes only the most recently added copy of `fn`, leaving any earlier copy registered.',
    template: 'off(name, fn) {\n  const list = listeners.get(name) ?? [];\n  const i = list.___(fn);\n  if (i !== -1) list.splice(i, ___);\n}',
    blanks: [['lastIndexOf'], ['1']],
    hints: ['Which array method searches from the end?', 'How many items should `splice` remove?'],
    explanation: '`lastIndexOf` finds the most recent registration, matching Node\'s behavior, and `splice(i, 1)` removes exactly that one entry. A `filter` would remove every copy.',
    skills: ['event-driven'],
  }),
  fillEx({
    slug: 'fill-emit-snapshot', title: 'Snapshot the listeners',
    prompt: 'Complete `emit` so it loops over a copy of the listener array and returns `true` only when at least one listener ran.',
    template: 'emit(name, ...args) {\n  const list = [___(listeners.get(name) ?? [])];\n  for (const fn of list) fn(...args);\n  return list.length ___ 0;\n}',
    blanks: [['...'], ['>', '!==', '!=']],
    hints: ['Spreading an array into a new array literal makes a copy.'],
    explanation: '`[...array]` copies the listener list, so listeners that unsubscribe mid-emit cannot make the loop skip anyone. The return value tells the caller whether anyone was listening.',
    skills: ['event-driven'],
  }),
  fillEx({
    slug: 'fill-match-topic', title: 'Wildcard matching',
    prompt: 'Complete `matchTopic`: the multi-segment wildcard is only valid as the last segment, and the topic must have no segments left over at the end.',
    template: 'for (let i = 0; i < p.length; i++) {\n  if (p[i] === "___") return i === p.length - 1;\n  if (i >= s.length) return false;\n  if (p[i] !== "*" && p[i] !== s[i]) return false;\n}\nreturn p.length ___ s.length;',
    blanks: [['#'], ['===', '==']],
    hints: ['`*` is the single-segment wildcard. Which symbol matches zero or more?', 'Without the final check, every pattern becomes a prefix match.'],
    explanation: '`#` matches all remaining segments, but only when it is the last pattern segment. The final `===` length check rejects topics that still have unmatched segments, so `orders.*` does not match `orders.eu.created`.',
    skills: ['event-driven'],
  }),
  fillEx({
    slug: 'fill-parse-json', title: 'Parse and check a frame',
    prompt: 'Complete the parser so malformed JSON is caught and arrays are rejected as non-objects.',
    template: 'let msg;\ntry {\n  msg = JSON.___(raw);\n} catch {\n  return { ok: false, error: "invalid-json" };\n}\nif (typeof msg !== "object" || msg === null || Array.___(msg)) {\n  return { ok: false, error: "not-object" };\n}',
    blanks: [['parse'], ['isArray']],
    hints: ['`typeof []` is `"object"`, so arrays need their own check.'],
    explanation: '`JSON.parse` turns text into a value and throws on malformed input, which the `catch` turns into a result. `Array.isArray` is needed because arrays pass the `typeof` check.',
    skills: ['crud-validation', 'error-handling'],
  }),
  fillEx({
    slug: 'fill-ndjson-pop', title: 'Keep the partial line',
    prompt: 'Complete the NDJSON decoder so the text after the last newline stays in the buffer for the next chunk.',
    template: 'push(chunk) {\n  buffer += chunk;\n  const lines = buffer.split("\\n");\n  buffer = lines.___();\n  return lines.filter((l) => l.trim() !== "").map((l) => JSON.parse(l));\n}',
    blanks: [['pop']],
    hints: ['Which array method removes and returns the last element?'],
    explanation: 'After splitting, the last element is whatever followed the final newline: either `""` or the start of an unfinished message. `pop()` removes it from `lines` and keeps it for the next chunk, so only complete lines are parsed.',
    skills: ['streams'],
  }),
  fillEx({
    slug: 'fill-full-jitter', title: 'Full jitter', difficulty: 1,
    prompt: 'Complete `fullJitter` so the window grows exponentially but never beyond `max`, and the delay is spread randomly across it.',
    template: 'function fullJitter(attempt, { base, max }, random) {\n  const cap = Math.___(max, base * 2 ** attempt);\n  return Math.floor(___() * cap);\n}',
    blanks: [['min'], ['random']],
    hints: ['Capping means taking the smaller of two values.', 'The random source is injected as a parameter.'],
    explanation: '`Math.min` stops the exponential growth at `max`. Multiplying by the injected `random()` spreads clients across `[0, cap)`, and injecting it lets tests assert exact delays.',
    skills: ['reliability'],
  }),
  fillEx({
    slug: 'fill-heartbeat', title: 'Heartbeat monitor',
    prompt: 'Complete the monitor: `beat` records when a message arrived, and `isAlive` is true while the silence is at most `timeoutMs`.',
    template: 'function createHeartbeatMonitor({ timeoutMs, now }) {\n  let lastSeen = now();\n  return {\n    beat() { lastSeen = ___(); },\n    isAlive() { return now() - lastSeen ___ timeoutMs; },\n  };\n}',
    blanks: [['now'], ['<=']],
    hints: ['Time always comes from the injected clock.', '"At most" includes the boundary.'],
    explanation: 'Every reading of time goes through the injected `now`, which makes the monitor testable. `now() - lastSeen` is the silence so far, and the connection counts as alive while it is `<= timeoutMs`.',
    skills: ['reliability'],
  }),
  fillEx({
    slug: 'fill-classify-seq', title: 'Classify by sequence number',
    prompt: 'Complete `classify` so already-applied seqs are duplicates and only the very next seq is applied.',
    template: 'function classify(lastSeq, seq) {\n  if (seq ___ lastSeq) return "duplicate";\n  if (seq === lastSeq ___ 1) return "apply";\n  return "gap";\n}',
    blanks: [['<='], ['+']],
    hints: ['A seq equal to `lastSeq` has already been applied.'],
    explanation: 'Anything at or below the last applied seq was already applied, so `<=` marks it as a duplicate. Only `lastSeq + 1` is the next change, and anything larger means messages are missing.',
    skills: ['consistency'],
  }),
  fillEx({
    slug: 'fill-set-in', title: 'Copy along the path',
    prompt: 'Complete the recursive line of `setIn` so it copies this level and creates a fresh object when the child is missing.',
    template: 'return { ___obj, [key]: setIn(obj[key] ___ {}, rest, value) };',
    blanks: [['...'], ['??', '||']],
    hints: ['Object spread copies the current level.', 'A missing child is `undefined`.'],
    explanation: 'Spreading `obj` copies this level, so the original is untouched and sibling keys keep their references. `obj[key] ?? {}` starts a new object when the path does not exist yet.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-idempotent', title: 'Remember processed ids',
    prompt: 'Complete the idempotent wrapper: duplicates replay the saved result, and a result is saved only after the handler succeeds.',
    template: 'return (msg) => {\n  if (results.___(msg.id)) return results.get(msg.id);\n  const result = handler(msg);\n  results.___(msg.id, result);\n  return result;\n};',
    blanks: [['has'], ['set']],
    hints: ['`results` is a Map.'],
    explanation: '`Map.has` detects a duplicate id, and `Map.set` records the result. Because `set` runs after `handler`, a handler that throws leaves nothing recorded, so the retry still runs.',
    skills: ['idempotency'],
  }),
  fillEx({
    slug: 'fill-dead-letter', title: 'When to dead-letter',
    prompt: 'Complete the condition: permanent errors go straight to the DLQ, and `maxAttempts: 3` means one try plus two retries.',
    template: 'const attempts = job.attempts + 1;\nif (err.retryable === ___ || attempts ___ maxAttempts) {\n  return { kind: "dead", job: { ...job, attempts, error: err.message } };\n}',
    blanks: [['false'], ['>=']],
    hints: ['After the third failed attempt, `attempts` is 3.'],
    explanation: 'A permanent error never succeeds on retry, so it is dead-lettered immediately. With `>=`, the third failure (attempts 3) stops the job, which gives exactly three attempts in total.',
    skills: ['background-jobs', 'reliability'],
  }),
  fillEx({
    slug: 'fill-sse-blank-line', title: 'End an SSE event', difficulty: 1,
    prompt: 'Complete `formatSSE` so each text line gets its own `data:` prefix and the frame ends with the blank line that dispatches it.',
    template: 'for (const line of text.split("\\n")) out += "___ " + line + "\\n";\nreturn out + "___";',
    blanks: [['data:'], ['\\n']],
    hints: ['A field is written as `name: value`.', 'Each line already ends with a newline. What turns that into a blank line?'],
    explanation: 'Every line of the text is written as its own `data:` field. One more `\\n` after the last field produces the blank line, and only then does the browser dispatch the event.',
    skills: ['http-semantics', 'streams'],
  }),
  fillEx({
    slug: 'fill-sse-head', title: 'SSE response head',
    prompt: 'Complete the simulated SSE handler: read the resume header (header names are lowercase) and send the event-stream content type.',
    template: 'const lastId = req.headers["___"];\nconst headers = {\n  "content-type": "___",\n  "cache-control": "no-cache",\n};',
    blanks: [['last-event-id'], ['text/event-stream']],
    hints: ['The browser sends this header automatically when an EventSource reconnects.'],
    explanation: 'An EventSource sends `Last-Event-ID` when it reconnects, so the server can replay what was missed. The `text/event-stream` content type tells the browser to parse the body as SSE frames.',
    skills: ['http-semantics'],
  }),
  fillEx({
    slug: 'fill-etag-poll', title: 'A cheap unchanged poll',
    prompt: 'Complete `pollResponse` so an unchanged resource answers with no body and the "Not Modified" status.',
    template: 'const etag = \'"v\' + resource.version + \'"\';\nif (req.headers["___"] === etag) return { status: ___, headers: { etag } };\nreturn { status: 200, headers: { etag }, body: resource.body };',
    blanks: [['if-none-match'], ['304']],
    hints: ['The client echoes the ETag back in a conditional request header.'],
    explanation: 'The client sends its cached ETag in `If-None-Match`. When it still matches, `304 Not Modified` with no body makes the poll cheap, which is what keeps polling viable for rarely changing data.',
    skills: ['http-semantics', 'caching'],
  }),
  fillEx({
    slug: 'fill-partition', title: 'Key to partition',
    prompt: 'Complete `partitionFor` so equal keys always land on the same partition, and complete the lag formula.',
    template: 'function partitionFor(key, partitions) {\n  return fnv1a(key) ___ partitions;\n}\nconst lag = endOffset ___ committedOffset;',
    blanks: [['%'], ['-']],
    hints: ['Which operator maps any number into the range 0 to partitions - 1?'],
    explanation: 'The remainder of a stable hash maps every key to a partition in range, and equal keys always map to the same one, which is what preserves per-key order. Lag is how far the committed offset trails the end of the log.',
    skills: ['partitioning', 'system-design'],
  }),
  fillEx({
    slug: 'fill-vocab-emitters', title: 'Emitter vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'An emitter calls its listeners ___, so every listener has finished before emit returns. In Node, emitting the error event with no listener ___ the error. A listener that is never removed after its owner is gone is called a ___.',
    blanks: [['synchronously'], ['throws'], ['leak']],
    hints: ['These terms come from the Event Emitters module.'],
    explanation: '`emit` is synchronous, the `error` event is the one name that throws when nobody listens, and a listener that outlives its purpose is a leak that grows memory with every request.',
    skills: ['event-driven'],
  }),
  fillEx({
    slug: 'fill-vocab-protocols', title: 'Protocol vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'In a message envelope, the type field is the ___ that selects the handler. A function that converts old message versions to the current shape is an ___. A pub/sub server that routes messages from publishers to subscribers is called a ___.',
    blanks: [['discriminant', 'discriminator'], ['upgrader'], ['broker']],
    hints: ['These terms come from the Pub/Sub & Message Protocols module.'],
    explanation: 'The `type` field discriminates the union of message shapes, upgraders let handlers see only the newest version, and the broker is the middleman that decouples publishers from subscribers.',
    skills: ['discriminated-unions'],
  }),
  fillEx({
    slug: 'fill-vocab-reliability', title: 'Reliability vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Randomizing each retry delay is called ___. Without it, thousands of clients retry together in a thundering ___. A connection that looks open but delivers nothing is ___-open, and a periodic ___ message is how a client detects it.',
    blanks: [['jitter'], ['herd'], ['half'], ['heartbeat', 'ping']],
    hints: ['These terms come from the Real-Time Client Logic module.'],
    explanation: 'Jitter breaks up the thundering herd. A half-open connection never fires a close event, so only a heartbeat timeout reveals that it died.',
    skills: ['reliability'],
  }),
  fillEx({
    slug: 'fill-vocab-delivery', title: 'Delivery vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Real queues deliver at-least-___. A handler that has the same effect when it runs twice is ___. Jobs that fail permanently are parked in a dead-___ queue. A slow subscriber whose buffer fills up is a ___ problem.',
    blanks: [['once'], ['idempotent'], ['letter'], ['backpressure']],
    hints: ['These terms come from the Job Queues and SSE, Polling & Fan-Out modules.'],
    explanation: 'At-least-once delivery plus idempotent handlers gives exactly-once effects. The dead-letter queue keeps failures visible, and backpressure policies decide what happens when a subscriber cannot keep up.',
    skills: ['idempotency', 'background-jobs'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a description of how it misbehaves. Read the code, trace the example input in your head, and click the line that causes the bug. A few snippets have two faulty lines, and the prompt says so.

Event-driven and timing bugs are notorious for showing up far from their cause: a listener that never runs, a message applied twice, a job that silently disappears. Locating the cause from the symptom is the skill this lesson trains.

### Worked example

\`\`\`js
function classify(lastSeq, seq) {
  if (seq < lastSeq) return "duplicate";
  if (seq === lastSeq + 1) return "apply";
  return "gap";
}
\`\`\`

Symptom: after a reconnect, the server replays seq 41 to a client whose \`lastSeq\` is 41, and the client reports a gap. Trace it: \`41 < 41\` is false, \`41 === 42\` is false, so the function falls through to \`"gap"\`. The wrong answer appears on line 4, but line 4 is only the fallback. The cause is line 2, which should use \`<=\`, because the message equal to \`lastSeq\` has already been applied.

### Common mistakes

- Clicking the line where the wrong value *shows up*, such as a \`return\`, instead of the line where it is *created*.
- Ignoring the exact input in the prompt. Boundary values like \`seq === lastSeq\` or \`attempts === maxAttempts\` are usually the whole story.
- Assuming async code runs in the order it is written. Trace what is recorded before and after each \`await\`.
`, [
  spotEx({
    slug: 'spot-live-listener-array', title: 'A listener that never runs',
    prompt: 'Listener A removes itself with `off` the first time it runs. Listener B is registered after A on the same event. On the first `emit`, B never runs. Click the buggy line.',
    code: code`
      function createEmitter() {
        const listeners = new Map();
        return {
          on(name, fn) {
            if (!listeners.has(name)) listeners.set(name, []);
            listeners.get(name).push(fn);
          },
          off(name, fn) {
            const list = listeners.get(name) ?? [];
            const i = list.lastIndexOf(fn);
            if (i !== -1) list.splice(i, 1);
          },
          emit(name, ...args) {
            const list = listeners.get(name) ?? [];
            for (let i = 0; i < list.length; i++) list[i](...args);
          },
        };
      }`,
    bugLines: [14],
    hints: ['When A is spliced out at index 0, which listener moves into index 0?', 'Should `emit` loop over the live array or a copy?'],
    explanation: 'Line 14 takes the live array. When A splices itself out, B shifts down into index 0, but the loop has already moved on to index 1, so B is skipped. Copying the array (`[...(listeners.get(name) ?? [])]`) fixes it. `off` itself is correct.',
    skills: ['debugging', 'event-driven'],
  }),
  spotEx({
    slug: 'spot-once-order', title: 'once that recurses forever',
    prompt: 'With a Node `EventEmitter` `bus`, `once(bus, "tick", () => bus.emit("tick"))` followed by `bus.emit("tick")` throws `RangeError: Maximum call stack size exceeded`. A correct `once` would run the listener once. Click the two buggy lines.',
    code: code`
      function once(emitter, name, fn) {
        const wrapper = (...args) => {
          fn(...args);
          emitter.off(name, wrapper);
        };
        emitter.on(name, wrapper);
      }`,
    bugLines: [3, 4],
    hints: ['When `fn` emits `"tick"` again, is the wrapper still registered?', 'Two lines need to trade places.'],
    explanation: 'The wrapper calls `fn` before unsubscribing. When `fn` re-emits the same event, the wrapper is still registered, so it runs again, and again, until the stack overflows. Swapping lines 3 and 4 unsubscribes first, so the nested emit finds no listener.',
    skills: ['debugging', 'event-driven'],
  }),
  spotEx({
    slug: 'spot-waitfor-leak', title: 'Error listeners pile up',
    prompt: 'After 100 successful calls to `waitFor(socket, "ready")`, `socket.listenerCount("error")` is 100 instead of 0, and Node prints a MaxListenersExceededWarning. Click the buggy line.',
    code: code`
      function waitFor(emitter, name) {
        return new Promise((resolve, reject) => {
          const onError = (err) => reject(err);
          const onEvent = (value) => {
            emitter.off(name, onEvent);
            resolve(value);
          };
          emitter.on(name, onEvent);
          emitter.on("error", onError);
        });
      }`,
    bugLines: [5],
    hints: ['Which listeners are removed when the success event fires?'],
    explanation: 'On success, line 5 removes only the success listener, so the `"error"` listener registered on line 9 stays forever. The cleanup must remove both: `emitter.off(name, onEvent); emitter.off("error", onError);`. The error path should clean up both as well.',
    skills: ['debugging', 'event-driven'],
  }),
  spotEx({
    slug: 'spot-emit-safely-return', title: 'Isolation that stops early',
    prompt: '`emitSafely([a, b, c])`, where only `b` throws, returns one error as expected, but `c` never runs. Click the buggy line.',
    code: code`
      function emitSafely(listeners, ...args) {
        const errors = [];
        for (const fn of listeners) {
          try {
            fn(...args);
          } catch (err) {
            errors.push(err);
            return errors;
          }
        }
        return errors;
      }`,
    bugLines: [8],
    hints: ['What does `return` inside the loop do to the remaining listeners?'],
    explanation: 'The `return` on line 8 exits the whole function at the first error, so every listener after the failing one is skipped. Deleting it lets the loop continue, and the final `return` on line 11 reports all collected errors.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-topic-prefix', title: 'Deep topics leak into a one-level subscription', difficulty: 1,
    prompt: '`matchTopic("orders.*", "orders.eu.created")` returns `true`, so a subscriber to `orders.*` receives deep topics it never asked for. Click the buggy line.',
    code: code`
      function matchTopic(pattern, topic) {
        const p = pattern.split(".");
        const s = topic.split(".");
        for (let i = 0; i < p.length; i++) {
          if (p[i] === "#") return i === p.length - 1;
          if (i >= s.length) return false;
          if (p[i] !== "*" && p[i] !== s[i]) return false;
        }
        return true;
      }`,
    bugLines: [9],
    hints: ['After the loop, the topic still has a segment (`created`) the pattern never looked at.'],
    explanation: 'The loop only walks the pattern\'s two segments, and both match. Line 9 then returns `true` without checking that the topic has no extra segments. It should be `return p.length === s.length;`.',
    skills: ['debugging', 'event-driven'],
  }),
  spotEx({
    slug: 'spot-broker-isolation', title: 'One bad subscriber silences the rest',
    prompt: 'Three handlers subscribe to `chat.#`. The first one throws `TypeError`. `publish("chat.room1", msg)` throws, and the other two handlers never receive the message. Click the buggy line.',
    code: code`
      function publish(subs, topic, message) {
        let delivered = 0;
        for (const sub of [...subs]) {
          if (!matchTopic(sub.pattern, topic)) continue;
          sub.handler(message, topic);
          delivered++;
        }
        return delivered;
      }`,
    bugLines: [5],
    hints: ['Where would a `try/catch` need to go to protect the other subscribers?'],
    explanation: 'Line 5 calls each handler unprotected, so the first exception escapes `publish` and the loop never reaches the other subscribers. Wrapping that call in `try/catch` (and reporting the error) isolates subscribers from each other.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-null-frame', title: 'The frame "null" crashes the handler',
    prompt: 'A client sends the text `null`. `handleRaw("null", handlers)` throws `TypeError: Cannot read properties of null (reading \'type\')` instead of returning `{ ok: false, error: "not-object" }`. Click the buggy line.',
    code: code`
      function handleRaw(raw, handlers) {
        let msg;
        try { msg = JSON.parse(raw); }
        catch { return { ok: false, error: "invalid-json" }; }
        if (typeof msg !== "object" || Array.isArray(msg)) return { ok: false, error: "not-object" };
        const handler = handlers[msg.type];
        if (!handler) return { ok: false, error: "unknown-type" };
        return { ok: true, result: handler(msg.payload) };
      }`,
    bugLines: [5],
    hints: ['What is `typeof null`?'],
    explanation: 'The error is thrown on line 6, but the cause is line 5. `typeof null` is `"object"`, so `null` passes the check and line 6 reads `.type` from it. Adding `msg === null ||` to line 5 rejects it.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-version-by-field', title: 'A v1 message skips the upgrade',
    prompt: 'An old client sends `{ v: 1, payload: { text: "hi", user: "u1", author: "Ada" } }` (it adds a display name). `upgrade` returns it unchanged, and the handler reads `msg.payload.author.id` as `undefined`. Click the buggy line.',
    code: code`
      function upgrade(msg) {
        if (msg.payload.author) return msg;
        const { text, user } = msg.payload;
        return { ...msg, v: 2, payload: { text, author: { id: user } } };
      }`,
    bugLines: [2],
    hints: ['How should the function decide which version a message is?'],
    explanation: 'Line 2 guesses the version from whether an `author` field exists. This v1 message happens to have an `author` string, so it is treated as v2. Branching on the explicit version, `if (msg.v === 2) return msg;`, is the reason envelopes carry `v`.',
    skills: ['debugging', 'discriminated-unions'],
  }),
  spotEx({
    slug: 'spot-ndjson-partial', title: 'A message split across chunks',
    prompt: 'A decoder receives `push(\'{"a":1}\\n{"b"\')` and throws `SyntaxError` instead of returning `[{ a: 1 }]` and waiting for the rest of the second message. Click the buggy line.',
    code: code`
      function createNdjsonDecoder() {
        let buffer = "";
        return {
          push(chunk) {
            buffer += chunk;
            const lines = buffer.split("\\n");
            buffer = "";
            return lines.filter((l) => l.trim()).map((l) => JSON.parse(l));
          },
        };
      }`,
    bugLines: [7],
    hints: ['What should happen to the text after the last newline?'],
    explanation: 'The throw happens on line 8, but the cause is line 7. It empties the buffer, so the unfinished `{"b"` is parsed as if it were complete. `buffer = lines.pop();` keeps the partial line for the next chunk and removes it from the lines being parsed.',
    skills: ['debugging', 'streams'],
  }),
  spotEx({
    slug: 'spot-backoff-no-cap', title: 'A 14-hour reconnect delay',
    prompt: '`fullJitter(20, { base: 100, max: 30000 }, () => 0.5)` returns `52428800` (about 14.5 hours) instead of `15000`. Click the buggy line.',
    code: code`
      function fullJitter(attempt, { base, max }, random) {
        const cap = base * 2 ** attempt;
        return Math.floor(random() * cap);
      }`,
    bugLines: [2],
    hints: ['Where is `max` used?'],
    explanation: 'Line 2 never applies `max`, so after 20 attempts the window is 100 * 2^20 ms. It should be `Math.min(max, base * 2 ** attempt)`, which caps the window at 30000 and gives 15000 with `random` pinned at 0.5.',
    skills: ['debugging', 'reliability'],
  }),
  spotEx({
    slug: 'spot-attempt-not-reset', title: 'Slow to recover after a blip',
    prompt: 'A client fails 5 attempts, then connects (`opened`). An hour later the connection drops once (`closed`), and the client waits as if it were on attempt 6 instead of attempt 1. Click the buggy line.',
    code: code`
      function connectionReducer(state, event) {
        switch (event.type) {
          case "connect": return { status: "connecting", attempt: state.attempt };
          case "opened": return { status: "open", attempt: state.attempt };
          case "closed": return { status: "waiting", attempt: state.attempt + 1 };
          default: return state;
        }
      }`,
    bugLines: [4],
    hints: ['When should the attempt counter go back to zero?'],
    explanation: 'The big delay shows up after `closed` (line 5), but the cause is line 4: a successful connection should reset the counter with `attempt: 0`. Backoff should measure the current outage, not every failure since the app started.',
    skills: ['debugging', 'reliability'],
  }),
  spotEx({
    slug: 'spot-heartbeat-sign', title: 'A dead connection that looks alive',
    prompt: 'With `timeoutMs: 5000`, the server stops sending anything. 60 seconds later `isAlive()` still returns `true`. Click the buggy line.',
    code: code`
      function createHeartbeatMonitor({ timeoutMs, now }) {
        let lastSeen = now();
        return {
          beat() { lastSeen = now(); },
          isAlive() { return lastSeen - now() <= timeoutMs; },
        };
      }`,
    bugLines: [5],
    hints: ['Compute `lastSeen - now()` when the last message was 60 seconds ago. Is it positive or negative?'],
    explanation: 'Line 5 subtracts in the wrong order. `lastSeen - now()` is negative for any past message, and a negative number is always `<= 5000`. The silence is `now() - lastSeen`.',
    skills: ['debugging', 'reliability'],
  }),
  spotEx({
    slug: 'spot-seq-boundary', title: 'A replayed message counts as a gap', difficulty: 1,
    prompt: 'After a reconnect, the server replays seq 41 to a client whose `lastSeq` is 41. `classify(41, 41)` returns `"gap"` instead of `"duplicate"`. Click the buggy line.',
    code: code`
      function classify(lastSeq, seq) {
        if (seq < lastSeq) return "duplicate";
        if (seq === lastSeq + 1) return "apply";
        return "gap";
      }`,
    bugLines: [2],
    hints: ['Has the message with seq equal to `lastSeq` already been applied?'],
    explanation: 'The message equal to `lastSeq` was already applied, so it is a duplicate. Line 2 uses `<`, which lets 41 fall through to `"gap"` on line 4. It should be `seq <= lastSeq`.',
    skills: ['debugging', 'consistency'],
  }),
  spotEx({
    slug: 'spot-setin-mutates', title: 'The old document changed too',
    prompt: 'After `const next = setIn(doc, ["items", "i3", "title"], "Ship it")`, the old `doc.items.i3.title` also reads `"Ship it"`, and `next.items === doc.items` is `true`, so the UI never re-renders the list. Click the buggy line.',
    code: code`
      function setIn(obj, [key, ...rest], value) {
        if (rest.length === 0) return { ...obj, [key]: value };
        obj[key] = setIn(obj[key] ?? {}, rest, value);
        return { ...obj };
      }`,
    bugLines: [3],
    hints: ['Which line writes into an object the caller still holds?'],
    explanation: 'Line 3 assigns into the existing `obj`, so every level of the old document is mutated before being copied. The fix copies first: `return { ...obj, [key]: setIn(obj[key] ?? {}, rest, value) };`. Line 2 is already immutable.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-retry-permanent', title: 'Retrying a validation error',
    prompt: 'A job fails with `{ message: "email is invalid", retryable: false }`. Instead of going to the DLQ right away, it is retried until it runs out of attempts. Click the buggy line.',
    code: code`
      function onFailure(job, err, { now, maxAttempts, base }) {
        const attempts = job.attempts + 1;
        if (attempts >= maxAttempts) {
          return { kind: "dead", job: { ...job, attempts, error: err.message } };
        }
        const delay = base * 2 ** (attempts - 1);
        return { kind: "retry", job: { ...job, attempts, runAt: now + delay } };
      }`,
    bugLines: [3],
    hints: ['Where does the code ever look at `err.retryable`?'],
    explanation: 'Line 3 only checks the attempt count, so permanent errors are retried like temporary ones. It should be `if (err.retryable === false || attempts >= maxAttempts)`. Retrying bad input wastes capacity and delays the alert a human needs.',
    skills: ['debugging', 'background-jobs'],
  }),
  spotEx({
    slug: 'spot-idempotency-too-early', title: 'The email that is never sent',
    prompt: 'The first delivery of message `m-9` throws a timeout inside `handler`. The queue redelivers `m-9`, but the wrapper returns `"duplicate"` and the email is never sent. Click the two buggy lines.',
    code: code`
      function makeIdempotent(handler) {
        const seen = new Set();
        return (msg) => {
          if (seen.has(msg.id)) return "duplicate";
          seen.add(msg.id);
          return handler(msg);
        };
      }`,
    bugLines: [5, 6],
    hints: ['Is the id recorded before or after the handler succeeds?', 'The two lines need to be reordered so a throw leaves nothing recorded.'],
    explanation: 'Line 5 marks the id as processed before line 6 runs the handler. When the handler throws, the id is already recorded, so the retry is skipped forever. Run the handler first, then record the id: `const result = handler(msg); seen.add(msg.id); return result;`.',
    skills: ['debugging', 'idempotency'],
  }),
  spotEx({
    slug: 'spot-dedupe-by-content', title: 'A legitimate second payment disappears',
    prompt: 'Two different payments, `{ id: "p1", account: "a", amount: 5 }` and `{ id: "p2", account: "a", amount: 5 }`, are applied in turn. The balance goes up by 5 instead of 10. Click the buggy line.',
    code: code`
      function applyPayment(ledger, msg) {
        const key = msg.account + ":" + msg.amount;
        if (ledger.applied.includes(key)) return ledger;
        return { balance: ledger.balance + msg.amount, applied: [...ledger.applied, key] };
      }`,
    bugLines: [2],
    hints: ['What identifies one logical payment: its contents or its id?'],
    explanation: 'Line 2 builds the deduplication key from the payload, so two different payments with the same contents look identical. The key must be the stable message id: `const key = msg.id;`.',
    skills: ['debugging', 'idempotency'],
  }),
  spotEx({
    slug: 'spot-sse-no-blank-line', title: 'Events that never arrive', difficulty: 1,
    prompt: 'The server writes `formatSSE({ data: "hello" })` to an SSE response. The browser\'s `onmessage` handler never fires, even though the bytes arrive. Click the buggy line.',
    code: code`
      function formatSSE({ id, event, data }) {
        let out = "";
        if (id !== undefined) out += "id: " + id + "\\n";
        if (event) out += "event: " + event + "\\n";
        for (const line of data.split("\\n")) out += "data: " + line + "\\n";
        return out;
      }`,
    bugLines: [6],
    hints: ['What tells the browser that an event is complete?'],
    explanation: 'An SSE event is dispatched only when a blank line follows its fields. Line 6 returns the fields without it, so the browser keeps buffering. It should be `return out + "\\n";`.',
    skills: ['debugging', 'http-semantics'],
  }),
  spotEx({
    slug: 'spot-random-partition-key', title: 'Paid before created',
    prompt: 'Order `o-7` publishes `created` (event id `e-1`) and then `paid` (event id `e-2`). The two records land on different partitions, and a consumer processes `paid` before `created`. Click the buggy line.',
    code: code`
      function publishOrderEvent(log, event) {
        const key = event.eventId;
        return log.append(key, event);
      }`,
    bugLines: [2],
    hints: ['Ordering is guaranteed only within one partition. What decides the partition?'],
    explanation: 'The key decides the partition, and line 2 uses a value that is different for every event, so one order\'s events scatter. Keying by `event.orderId` sends all of an order\'s events to the same partition, where their order is preserved.',
    skills: ['debugging', 'partitioning'],
  }),
  spotEx({
    slug: 'spot-commit-before', title: 'A record lost in a crash', difficulty: 3,
    prompt: 'The process crashes while `handle(record)` is running for offset 12. After the restart, the consumer resumes at offset 13 and record 12 is never processed. Click the two buggy lines.',
    code: code`
      async function consume(batch, handle, commit) {
        for (const record of batch) {
          await commit(record.offset + 1);
          await handle(record);
        }
      }`,
    bugLines: [3, 4],
    hints: ['Which happens first: recording progress or doing the work?', 'Two lines need to trade places.'],
    explanation: 'The offset is committed before the record is handled, so a crash in between skips the record: at-most-once delivery. Swapping lines 3 and 4 commits only after success, which gives at-least-once delivery, and an idempotent `handle` makes the repeat harmless.',
    skills: ['debugging', 'idempotency'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a term and its meaning, a failure and its fix, a scenario and the tool that fits it. This course has many near-neighbours that are easy to blur together (drop-oldest versus coalesce, at-most-once versus at-least-once, polling versus SSE). Seeing them side by side forces you to name the difference.

### Worked example

Match each failure to the mechanism that prevents it:

- *A half-open connection* → a heartbeat timeout. Nothing else notices, because no close event ever fires.
- *Thousands of clients retrying in lockstep* → jitter.
- *A wait that grows to hours after a long outage* → a cap on the backoff.

Start with the pair you are surest of. Each one you place removes an option, so the last pairs often fall into place on their own. Then check those last pairs on their merits instead of accepting them by elimination.

### Common mistakes

- Guessing early. Place the pairs you are sure of first.
- Matching on a shared keyword instead of the meaning. "Retry" appears in several options; ask what each one actually does.
`, [
  matchEx({
    slug: 'match-emitter-methods', title: 'Emitter methods',
    prompt: 'Match each emitter method with what it does.',
    pairs: [['`on(name, fn)`', 'Register a listener and return an unsubscribe function'], ['`off(name, fn)`', 'Remove one registration of a listener'], ['`once(name, fn)`', 'Register a listener that removes itself after one call'], ['`emit(name, ...args)`', 'Call every listener synchronously, in registration order'], ['`listenerCount(name)`', 'Report how many registrations an event has']],
    explanation: 'These five methods make up the emitter contract built in the first module. `emit` is synchronous, `off` undoes exactly one `on`, and `once` is a self-removing wrapper built from the other two.',
    skills: ['event-driven'],
  }),
  matchEx({
    slug: 'match-emitter-failures', title: 'Emitter failures and fixes', difficulty: 2,
    prompt: 'Match each emitter failure with its fix.',
    pairs: [['Emitting `"error"` with no listener crashes the server', 'Attach an error listener to every emitter you own'], ['One throwing listener stops the rest', 'Wrap each listener call in its own try/catch'], ['Per-request listeners pile up forever', 'Keep the unsubscribe handle or dispose a scope'], ['A self-removing listener makes the next one skip', 'Loop over a snapshot of the listener array']],
    hints: ['Each failure was a "common mistake" in the Event Emitters module.'],
    explanation: 'Each fix targets one failure: error listeners stop the special-case crash, per-call try/catch isolates features, ownership of unsubscribe handles prevents leaks, and a snapshot keeps `emit` stable while listeners change.',
    skills: ['event-driven', 'error-handling'],
  }),
  matchEx({
    slug: 'match-topic-results', title: 'Wildcard results', difficulty: 2,
    prompt: 'Match each pattern and topic pair with the result under AMQP-style rules.',
    pairs: [['`orders.*` against `orders.eu.created`', 'No match: * covers exactly one segment'], ['`orders.#` against `orders`', 'Match: # can cover zero segments'], ['`*.created` against `users.created`', 'Match: one wildcard segment, one literal'], ['`orders.#.created` as a pattern', 'Invalid: # is only allowed as the last segment']],
    hints: ['`*` is exactly one segment. `#` is zero or more, and only at the end.'],
    explanation: '`*` must consume exactly one segment, so it cannot reach `created` in a three-segment topic. `#` may match nothing, so `orders.#` matches `orders` itself. In this course\'s rules a `#` in the middle is rejected at subscribe time.',
    skills: ['event-driven'],
  }),
  matchEx({
    slug: 'match-envelope-fields', title: 'Envelope fields',
    prompt: 'Match each envelope field with its job.',
    pairs: [['`type`', 'Selects the handler and the payload shape'], ['`v`', 'Schema version, used to pick an upgrader'], ['`id`', 'Unique identity, used to drop duplicates'], ['`ts`', 'When the message was created'], ['`payload`', 'The type-specific data, validated per type']],
    explanation: 'A shared outer shape lets one pipeline parse, validate, upgrade and route every message. `type` and `v` together say exactly what shape the payload has, and `id` is what later makes idempotent handling possible.',
    skills: ['discriminated-unions'],
  }),
  matchEx({
    slug: 'match-parse-errors', title: 'Parse results', difficulty: 2,
    prompt: 'Match each raw message with the result a careful `handleRaw` returns. Only a `chat.sent` handler is registered.',
    pairs: [['`{oops`', 'invalid-json'], ['`[1, 2]`', 'not-object'], ['`{"text":"hi"}`', 'missing-type'], ['`{"type":"typing"}`', 'unknown-type'], ['`{"type":"chat.sent","payload":{"text":"hi"}}`', 'ok, dispatched to the handler']],
    hints: ['The checks run in order: JSON, object shape, type field, handler lookup.'],
    explanation: 'Each check rejects one kind of bad input with a result instead of an exception. Arrays parse fine but are not envelope objects, and a type nobody handles is reported as `unknown-type` so newer peers cannot crash older servers.',
    skills: ['crud-validation', 'error-handling'],
  }),
  matchEx({
    slug: 'match-jitter-styles', title: 'Backoff styles', difficulty: 2,
    prompt: 'Match each backoff style with how it picks the delay. `cap` is `min(max, base * 2^attempt)`.',
    pairs: [['No jitter', 'Exactly cap every time, so clients stay in lockstep'], ['Full jitter', 'Random value anywhere from 0 up to cap'], ['Equal jitter', 'Half of cap plus a random share of the other half'], ['Decorrelated jitter', 'Grows from the previous delay instead of the attempt number']],
    hints: ['Only one style ignores the attempt number.'],
    explanation: 'All jittered styles spread clients out. Full jitter spreads them the most, equal jitter guarantees a minimum wait of half the cap, and decorrelated jitter bases each delay on the last one. No jitter is the thundering-herd setup.',
    skills: ['reliability'],
  }),
  matchEx({
    slug: 'match-client-failures', title: 'Client failures and defenses',
    prompt: 'Match each real-time client failure with the mechanism that handles it.',
    pairs: [['The socket says OPEN but nothing arrives', 'Heartbeat timeout'], ['Every client reconnects at the same instant', 'Jitter on the backoff delay'], ['The retry wait grows to hours', 'A cap on the backoff'], ['A replayed message would be applied twice', 'Sequence number duplicate check'], ['A message is missing and never arrives', 'Resync after the gap persists']],
    explanation: 'Each defense is small and testable with injected clocks and random sources. Heartbeats catch silent deaths, jitter and caps shape retries, and sequence numbers handle duplicates and gaps after reconnects.',
    skills: ['reliability', 'consistency'],
  }),
  matchEx({
    slug: 'match-queue-terms', title: 'Job queue vocabulary',
    prompt: 'Match each term with its meaning.',
    pairs: [['Dead-letter queue', 'Parking lot for jobs that failed permanently'], ['Visibility timeout', 'A received message is hidden, then reappears if not acknowledged'], ['Idempotency key', 'Stable id that lets a handler skip repeated work'], ['Concurrency limit', 'Maximum number of jobs running at once'], ['Priority queue', 'Urgent jobs first, FIFO within one level'], ['Retryable error', 'A failure worth trying again, such as a timeout']],
    explanation: 'These are the moving parts of every production queue. Visibility timeouts are how at-least-once delivery works, idempotency keys make it safe, and the DLQ keeps permanent failures visible instead of lost.',
    skills: ['background-jobs'],
  }),
  matchEx({
    slug: 'match-delivery-guarantees', title: 'Delivery guarantees', difficulty: 2,
    prompt: 'Match each consumer design with the guarantee it gives.',
    pairs: [['Commit the offset, then process the record', 'At-most-once: a crash loses the record'], ['Process the record, then commit the offset', 'At-least-once: a crash repeats the record'], ['At-least-once plus an idempotent handler', 'Effectively once: repeats have no extra effect'], ['Exactly-once delivery across a network', 'Not achievable in general']],
    hints: ['Ask what happens if the process crashes between the two steps.'],
    explanation: 'Committing and processing are two separate actions, so a crash between them either loses or repeats the record. The practical answer is to accept repeats and make them harmless with idempotency.',
    skills: ['idempotency', 'system-design'],
  }),
  matchEx({
    slug: 'match-transports', title: 'Choosing a transport',
    prompt: 'Match each scenario with the transport that fits best.',
    pairs: [['Data changes about once an hour', 'Polling with ETag conditional requests'], ['Streaming AI tokens to a reader', 'Server-Sent Events'], ['Collaborative editing with input from everyone', 'WebSockets'], ['A poll finds nothing new', '304 Not Modified with no body']],
    hints: ['Which direction does the data flow in each scenario?'],
    explanation: 'Rare changes suit polling, especially when unchanged polls cost a 304. Server-to-client streams suit SSE, which reconnects and resumes for free. Frequent messages in both directions need WebSockets.',
    skills: ['http-semantics', 'system-design'],
  }),
  matchEx({
    slug: 'match-backpressure', title: 'Backpressure policies',
    prompt: 'Match each slow-subscriber policy with the feed it suits.',
    pairs: [['drop-oldest', 'A latest-price ticker where stale prices are useless'], ['disconnect', 'An audit feed where every message must arrive'], ['coalesce', 'Per-key state where only the newest value matters'], ['unbounded buffer', 'Nothing: one slow client becomes a memory leak']],
    explanation: 'Each policy decides what to give up when a client falls behind: old messages, the connection (so the client resyncs), or intermediate values per key. Giving up nothing means memory grows without limit.',
    skills: ['system-design'],
  }),
  matchEx({
    slug: 'match-log-terms', title: 'Distributed log vocabulary',
    prompt: 'Match each term with its meaning.',
    pairs: [['Partition', 'An append-only log that holds part of a topic'], ['Offset', 'A record\'s position within its partition'], ['Consumer group', 'Consumers that share partitions, one owner each'], ['Rebalance', 'Reassigning partitions when a member joins or leaves'], ['Lag', 'End offset minus committed offset'], ['Compaction', 'Keeping only the latest record per key']],
    explanation: 'This is the systems-view vocabulary for brokers like Kafka. Ordering lives inside a partition, offsets track progress, groups divide the work, and lag tells you whether consumers are keeping up.',
    skills: ['partitioning', 'system-design'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, and it works best when you stay active.

At each checkpoint, **predict the next step before you reveal it**. In this course, many checkpoints ask you to trace time: what the injected clock reads, which attempt number you are on, or which offset is committed when a crash happens. Write the numbers down. Timing logic is much easier to follow on paper than in your head.

### Worked example

This lesson's exercises *are* the worked examples. Use the same routine on each one:

1. Read the step and note the state it describes (listeners, seqs, attempts, offsets).
2. Answer the checkpoint by updating that state yourself.
3. Lock in your answer, then compare it with the next step's explanation.

### Common mistakes

- Clicking through without predicting. Without the prediction, the example becomes passive reading.
- Skipping the boundary values. Most checkpoints hinge on an edge such as attempt 0, the last allowed attempt, or the event the client already has.
`, [
  stepsEx({
    slug: 'worked-emit-trace', title: 'Tracing on, once and emit', difficulty: 1,
    prompt: 'Goal: predict exactly what this prints, using the course\'s `createEmitter` (synchronous `emit`, `once` removes itself before running).\n\n```js\nconst bus = createEmitter();\nbus.on("x", () => console.log("A"));\nbus.once("x", () => console.log("B"));\nconsole.log("start");\nbus.emit("x");\nbus.emit("x");\nconsole.log("end");\n```',
    steps: [
      { text: 'Registering listeners prints nothing. The first output comes from `console.log("start")`. Then the first `emit("x")` runs both listeners in registration order.',
        question: 'What does the first `emit` print?', options: ['A then B', 'B then A', 'Only A'], answer: 0 },
      { text: 'The first emit prints `A`, then `B`. The `once` wrapper removed itself before calling its function, so only A is still registered.',
        question: 'What does the second `emit` print?', options: ['A then B', 'Only A', 'Nothing'], answer: 1 },
      { text: 'The second emit prints only `A`. Because `emit` is synchronous, both emits have fully finished before the last line runs.',
        question: 'Where does `end` appear?', options: ['After all the listener output', 'Before the listener output, because events run later'], answer: 0 },
      { text: 'The full output:\n\n```\nstart\nA\nB\nA\nend\n```\n\nRegistration order sets listener order, `once` runs a single time, and synchronous `emit` means nothing is deferred.' },
    ],
    hints: ['`emit` returns only after every listener has run.'],
    explanation: 'Listeners run in registration order on every emit, `once` unsubscribes itself after its first call, and `emit` never defers work, so the output follows the code line by line.',
    skills: ['event-driven'],
  }),
  stepsEx({
    slug: 'worked-wait-for', title: 'A waitFor that cleans up',
    prompt: 'Goal: `waitFor(emitter, name)` returns a promise that resolves on the next `name` event or rejects on `"error"`, and leaves no listeners behind either way.',
    steps: [
      { text: 'Start with the success path: `emitter.on(name, (v) => resolve(v));`. A promise can only settle once, so later events are ignored by the promise.',
        question: 'Ignored by the promise, yes. But what happens to the listener itself?', options: ['It is removed automatically when the promise settles', 'It stays registered and runs on every later event'], answer: 1 },
      { text: 'Promises do not unregister anything. Name the handlers so they can be removed, and add the failure path: `onEvent` resolves and `onError` rejects.',
        question: 'When `onEvent` fires, which listeners should be removed?', options: ['Only `onEvent`', 'Both `onEvent` and `onError`'], answer: 1 },
      { text: 'If only `onEvent` is removed, every successful call leaves an `"error"` listener behind, which is the classic leak. One `cleanup` function removes both, and both handlers call it first.',
        question: 'Can `onEvent` call `cleanup` even though `cleanup` is declared after it?', options: ['Yes, the closure looks the name up when it runs, which is after all three are defined', 'No, it throws a ReferenceError'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction waitFor(emitter, name) {\n  return new Promise((resolve, reject) => {\n    const onEvent = (value) => { cleanup(); resolve(value); };\n    const onError = (err) => { cleanup(); reject(err); };\n    const cleanup = () => {\n      emitter.off(name, onEvent);\n      emitter.off("error", onError);\n    };\n    emitter.on(name, onEvent);\n    emitter.on("error", onError);\n  });\n}\n```\n\nWhichever event fires first removes both listeners.' },
    ],
    hints: ['Settling a promise does not remove any listeners.'],
    explanation: 'Each outcome calls one shared cleanup that removes both listeners, so a call never leaves anything registered. The closures only read `cleanup` when an event fires, by which time it has been initialized.',
    skills: ['event-driven', 'async-control-flow'],
  }),
  stepsEx({
    slug: 'worked-match-trace', title: 'Tracing wildcard matches',
    prompt: 'Goal: trace `matchTopic` on two inputs and see why each line of the algorithm exists.\n\n```js\nfunction matchTopic(pattern, topic) {\n  const p = pattern.split(".");\n  const s = topic.split(".");\n  for (let i = 0; i < p.length; i++) {\n    if (p[i] === "#") return i === p.length - 1;\n    if (i >= s.length) return false;\n    if (p[i] !== "*" && p[i] !== s[i]) return false;\n  }\n  return p.length === s.length;\n}\n```',
    steps: [
      { text: 'First call: `matchTopic("orders.#", "orders")`. `p` is `["orders", "#"]` and `s` is `["orders"]`. At i = 0, `"orders"` matches literally.',
        question: 'At i = 1, `p[1]` is `"#"` and `s[1]` does not exist. What does the function return?', options: ['`true`', '`false`, because the topic is too short'], answer: 0 },
      { text: 'It returns `true`. The `#` check runs before the "topic too short" check, and `#` may match zero segments. That is why the `#` line comes first.',
        question: 'Second call: `matchTopic("orders.*.created", "orders.created")`. At i = 1, `*` matches `created`. What happens at i = 2?', options: ['`i >= s.length`, so it returns false', 'The loop ends and the length check decides'], answer: 0 },
      { text: 'At i = 2 the topic has run out of segments, so line 6 returns `false`. Without that line, `s[2]` would be `undefined`, and the literal comparison would reject it anyway, but the explicit check states the rule clearly.',
        question: 'Which line rejects `matchTopic("orders.*", "orders.eu.created")`?', options: ['The final length check', 'The `*` comparison inside the loop'], answer: 0 },
      { text: 'The loop matches `orders` and `eu`, then ends because the pattern has only two segments. The final `p.length === s.length` sees 2 versus 3 and returns `false`. Each line handles one case: `#` at the end, a topic that is too short, a mismatch, and a topic that is too long.' },
    ],
    hints: ['Check the order of the three `if` statements inside the loop.'],
    explanation: 'The `#` check must come first so it can match zero segments, the short-topic check stops reads past the end, and the final length check prevents prefix matches. Tracing small inputs shows why every line is needed.',
    skills: ['event-driven'],
  }),
  stepsEx({
    slug: 'worked-message-pipeline', title: 'Ordering a message pipeline',
    prompt: 'Goal: `handle(raw)` runs parse, validate, upgrade and dispatch for incoming chat messages. Decide the order of the stages and what each returns on failure.',
    steps: [
      { text: 'Raw input is text from the network. Nothing can be checked until it is a value, so `JSON.parse` runs first, inside `try/catch`, returning `{ ok: false, error: "invalid-json" }` on failure.',
        question: 'A v1 message is valid by v1 rules. Should validation run before or after upgrading?', options: ['Validate against its own version first, then upgrade', 'Upgrade first, then validate against v2 rules'], answer: 0 },
      { text: 'Validate first: the upgrader assumes a correct v1 shape (for example, that `payload.user` is a string). Upgrading malformed data can throw or produce nonsense. So each version needs its own validation rules.',
        question: 'After upgrading, which version do handlers receive?', options: ['Whatever version the sender used', 'Always the current version'], answer: 1 },
      { text: 'Handlers only ever see the current shape, so there is one place to change when a version is added. Finally, dispatch looks up `handlers[msg.type]`.',
        question: 'What should happen when no handler exists for the type?', options: ['Throw an error', 'Return `{ ok: false, error: "unknown-type" }`'], answer: 1 },
      { text: 'The full order is **parse → validate (per version) → upgrade → dispatch**, and every failure is a result, not an exception:\n\n```js\nfunction handle(raw) {\n  const parsed = parseMessage(raw);\n  if (!parsed.ok) return parsed;\n  const errors = validateMessage(parsed.msg);\n  if (errors.length) return { ok: false, error: "invalid", details: errors };\n  const msg = upgrade(parsed.msg);\n  const handler = handlers[msg.type];\n  if (!handler) return { ok: false, error: "unknown-type" };\n  return { ok: true, result: handler(msg.payload, msg) };\n}\n```' },
    ],
    hints: ['Each stage relies on the guarantees of the stage before it.'],
    explanation: 'Each stage depends on the one before: you cannot validate text, and you should not upgrade unvalidated data. Returning results instead of throwing means one bad client message never takes the server down.',
    skills: ['discriminated-unions', 'crud-validation'],
  }),
  stepsEx({
    slug: 'worked-jitter-schedule', title: 'Computing a reconnect schedule',
    prompt: 'Goal: compute the full-jitter schedule for attempts 0 to 4 with `base: 100`, `max: 1000`, and `random` pinned to `() => 0.5`. Each delay is `Math.floor(random() * Math.min(max, base * 2 ** attempt))`.',
    steps: [
      { text: 'Start with the caps. Attempt 0: `100 * 2^0 = 100`. Attempt 1: 200. Attempt 2: 400.',
        question: 'What are the caps for attempts 3 and 4?', options: ['800 and 1600', '800 and 1000', '1000 and 1000'], answer: 1 },
      { text: 'Attempt 3 is 800, still under the max. Attempt 4 would be 1600, but `Math.min` clips it to 1000. So the caps are 100, 200, 400, 800, 1000.',
        question: 'With `random()` returning 0.5, what are the delays?', options: ['50, 100, 200, 400, 500', '100, 200, 400, 800, 1000', '0, 100, 200, 400, 500'], answer: 0 },
      { text: 'Each delay is half its cap: 50, 100, 200, 400, 500.',
        question: 'What is the total wait across all five attempts?', options: ['1250 ms', '2500 ms', '1500 ms'], answer: 0 },
      { text: '50 + 100 + 200 + 400 + 500 = 1250 ms. In production `random` is `Math.random`, so real delays vary between 0 and the cap, which spreads clients apart. Pinning it to 0.5 is what makes this exact arithmetic testable.' },
    ],
    hints: ['Compute the caps first, then apply `random()`.'],
    explanation: 'The cap doubles each attempt until `max` clips it, and full jitter picks a point inside the cap. With an injected random source the schedule becomes plain arithmetic that a test can assert.',
    skills: ['reliability'],
  }),
  stepsEx({
    slug: 'worked-sequencer', title: 'Reordering by sequence number',
    prompt: 'Goal: a client has applied changes up to seq 41. Messages arrive in this order: seq 43, seq 41, seq 42. Trace what a sequencer does with each one.',
    steps: [
      { text: 'Seq 43 arrives first. The next expected seq is 42, so 43 is ahead of it.',
        question: 'What happens to seq 43?', options: ['Apply it now, out of order', 'Buffer it, because 42 is missing', 'Drop it'], answer: 1 },
      { text: 'There is a gap (42 is missing), so 43 is buffered and nothing is applied yet. Next, seq 41 arrives.',
        question: 'What happens to seq 41?', options: ['Apply it again', 'Drop it as a duplicate', 'Buffer it'], answer: 1 },
      { text: '41 is not greater than the last applied seq (41), so it is a duplicate, probably replayed after a reconnect. Dropping it keeps counters from double-incrementing. Next, seq 42 arrives.',
        question: 'What is applied when seq 42 arrives?', options: ['Only 42', '42, then the buffered 43', '43, then 42, in arrival order'], answer: 1 },
      { text: '42 is the next expected seq, so it is applied, and `lastSeq` becomes 42. The sequencer then checks its buffer: 43 is now next, so it is applied too.\n\n```js\nwhile (buffer.has(lastSeq + 1)) {\n  lastSeq += 1;\n  ready.push(buffer.get(lastSeq));\n  buffer.delete(lastSeq);\n}\n```\n\nFinal state: `lastSeq` is 43 and the buffer is empty. If 42 had never come, a real client would request a resync once the buffer grew too large.' },
    ],
    hints: ['Compare each seq to `lastSeq + 1`.'],
    explanation: 'Every message is classified against `lastSeq + 1`: ahead means buffer, behind means drop, equal means apply and then drain the buffer. That loop restores order regardless of arrival order.',
    skills: ['consistency'],
  }),
  stepsEx({
    slug: 'worked-patch-references', title: 'Which references change?',
    prompt: 'Goal: apply `{ op: "set", path: ["items", "i3", "done"], value: true }` immutably to the document below, and work out which references change.\n\n```js\nconst doc = {\n  items: { i3: { title: "Ship it", done: false }, i4: { title: "Test", done: false } },\n  users: { u1: { name: "Ada" } },\n};\n```',
    steps: [
      { text: '`setIn` copies each object along the path and shares everything else. The path visits `doc`, then `doc.items`, then `doc.items.i3`.',
        question: 'Is `next.users === doc.users`?', options: ['Yes, the users branch is not on the path', 'No, everything is copied'], answer: 0 },
      { text: '`users` is shared, so a users list component sees the same reference and can skip re-rendering. Now look at the sibling item.',
        question: 'Is `next.items.i4 === doc.items.i4`?', options: ['Yes', 'No'], answer: 0 },
      { text: 'Yes: the spread `{ ...doc.items, i3: ... }` copies the references of the other keys, so `i4` is shared. Only `i3` gets a new object.',
        question: 'How many new objects does the patch create?', options: ['1', '3', '5'], answer: 1 },
      { text: 'Three new objects: `next`, `next.items` and `next.items.i3`. Everything else is shared. That is **structural sharing**: the cost of an update is proportional to the depth of the path, not the size of the document, and reference checks tell a UI exactly what changed.' },
    ],
    hints: ['Only objects on the path from the root to the changed value are copied.'],
    explanation: 'An immutable set copies one object per level of the path and reuses every untouched branch. Changed parts get new references, and unchanged parts keep their old ones, which is exactly what reference-based re-rendering needs.',
    skills: ['immutability'],
  }),
  stepsEx({
    slug: 'worked-retry-timeline', title: 'A job\'s retry timeline',
    prompt: 'Goal: trace a job through `onFailure` with `maxAttempts: 3` and `base: 500`. The retry delay is `base * 2 ** (attempts - 1)`, and a job is dead-lettered when `attempts >= maxAttempts`. The job fails with a timeout every time.',
    steps: [
      { text: 'First run at `now = 1000` fails. `attempts` becomes 1. Since 1 < 3, it retries after `500 * 2^0 = 500` ms.',
        question: 'What is the job\'s `runAt` after the first failure?', options: ['1000', '1500', '2000'], answer: 1 },
      { text: '`runAt` is 1500. The worker skips the job until the clock reaches it. The second run at 1500 fails, so `attempts` becomes 2.',
        question: 'When does the third run happen?', options: ['2000', '2500', '3500'], answer: 1 },
      { text: 'The delay is `500 * 2^1 = 1000`, so the third run is at 2500. It fails too, and `attempts` becomes 3.',
        question: 'What happens now?', options: ['Retry at 4500', 'Move to the DLQ with the error recorded'], answer: 1 },
      { text: '`3 >= 3`, so the job goes to the dead-letter queue as `{ ...job, attempts: 3, error: "timeout" }`. In total: three attempts (one try plus two retries) at 1000, 1500 and 2500. If the error had been `retryable: false`, the very first failure would have dead-lettered it.' },
    ],
    hints: ['Count the failed attempt before deciding.'],
    explanation: 'Counting the attempt first and comparing with `>=` gives exactly `maxAttempts` runs. The delays double each time, and the final failure is parked with its error so a person can investigate.',
    skills: ['background-jobs', 'reliability'],
  }),
  stepsEx({
    slug: 'worked-idempotent-charge', title: 'Charging a card exactly once',
    prompt: 'Goal: a payment worker receives messages at least once. Make sure each payment is charged once, even when a message is redelivered or the first attempt fails.',
    steps: [
      { text: 'The worker charges, then acknowledges. If it crashes between the two, the queue redelivers the same message.',
        question: 'Without any protection, what happens on redelivery?', options: ['Nothing, the queue knows it was charged', 'The card is charged a second time'], answer: 1 },
      { text: 'The queue only knows the message was not acknowledged, so the card is charged twice. The fix: remember processed message ids and skip ones already seen.',
        question: 'Should the deduplication key be the message id or the payload (account plus amount)?', options: ['The message id', 'The payload'], answer: 0 },
      { text: 'Two genuine $5 payments from the same account have identical payloads, so payload-based keys would drop the second one. Use the id. Next: when to record it.',
        question: 'The charge call times out and throws. Should the id already be recorded?', options: ['Yes, record it before charging', 'No, record it only after the charge succeeds'], answer: 1 },
      { text: 'Recording first would make the retry look like a duplicate, so the payment would never happen. Final version:\n\n```js\nfunction makeIdempotent(handler) {\n  const results = new Map();\n  return (msg) => {\n    if (results.has(msg.id)) return results.get(msg.id);\n    const result = handler(msg);\n    results.set(msg.id, result);\n    return result;\n  };\n}\n```\n\nIn production the map is a database table, written in the same transaction as the effect.' },
    ],
    hints: ['Think about both failure orders: crash after the charge, and failure during the charge.'],
    explanation: 'At-least-once delivery means duplicates will arrive, so the handler must make them harmless. Keying by message id avoids merging real payments, and recording only after success keeps failed attempts retryable.',
    skills: ['idempotency', 'background-jobs'],
  }),
  stepsEx({
    slug: 'worked-pool-vs-batch', title: 'A pool beats batches',
    prompt: 'Goal: run six tasks with a concurrency limit of 3. Their durations are 10s, 1s, 1s, 1s, 1s, 1s, in that order. Compare "run in batches of 3" with a worker pool.',
    reviewOf: 'realtime-events/practice-lab/parsons/parsons-concurrency',
    steps: [
      { text: 'Batching: start tasks 1 to 3, wait for all of them, then start tasks 4 to 6. The first batch contains the 10s task.',
        question: 'How long does the batched version take in total?', options: ['10s', '11s', '13s'], answer: 1 },
      { text: 'The first batch takes 10s (the slowest task), and the second takes 1s, so 11s in total. During the first batch, two slots sit idle for 9 seconds.',
        question: 'In a pool, each of 3 workers takes the next task as soon as it finishes one. When does task 4 start?', options: ['At 1s', 'At 10s'], answer: 0 },
      { text: 'Tasks 2 and 3 finish at 1s, so two workers immediately take tasks 4 and 5. One of them finishes at 2s and takes task 6, which ends at 3s.',
        question: 'When does the whole pool finish?', options: ['3s', '10s', '11s'], answer: 1 },
      { text: 'The pool finishes at 10s, when the slow task ends, and all the short tasks are done by 3s. The pool code:\n\n```js\nasync function worker() {\n  while (next < tasks.length) {\n    const i = next++;\n    results[i] = await tasks[i]();\n  }\n}\nawait Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));\n```\n\nEach worker claims the next index before awaiting, so no task runs twice and no slot sits idle while work remains.' },
    ],
    hints: ['In the batched version, a batch is as slow as its slowest task.'],
    explanation: 'Batches wait for their slowest member, leaving slots idle. A pool refills each slot the moment it frees up, so total time is bounded by the slowest single task when the rest fit around it.',
    skills: ['async-control-flow', 'background-jobs'],
  }),
  stepsEx({
    slug: 'worked-sse-resume', title: 'Resuming an SSE stream',
    prompt: 'Goal: a server keeps the last 3 events of a feed, with ids `"4"`, `"5"` and `"6"` (older ones were trimmed). Work out what `eventsSince(log, lastEventId)` returns for several reconnecting clients.',
    steps: [
      { text: 'A brand-new client connects without a `Last-Event-ID` header, so `lastEventId` is `undefined`.',
        question: 'What should it receive?', options: ['Nothing, it has no position yet', 'The whole log: 4, 5 and 6'], answer: 1 },
      { text: 'It gets the whole retained log with `reset: false`. Next, a client reconnects with `Last-Event-ID: 5`.',
        question: 'What should it receive?', options: ['5 and 6', 'Only 6'], answer: 1 },
      { text: 'It already has event 5, so it gets only 6: `log.slice(index + 1)`. Now a client reconnects after a long sleep with `Last-Event-ID: 2`.',
        question: 'Event 2 was trimmed. What should the server do?', options: ['Send 4, 5 and 6 as if nothing happened', 'Send 4, 5 and 6 with `reset: true` so the client reloads its state'], answer: 1 },
      { text: 'Event 3 was lost to that client, so silently continuing would leave its state wrong. The server signals a reset:\n\n```js\nfunction eventsSince(log, lastEventId) {\n  if (lastEventId === undefined) return { events: log, reset: false };\n  const i = log.findIndex((e) => e.id === lastEventId);\n  if (i === -1) return { events: log, reset: true };\n  return { events: log.slice(i + 1), reset: false };\n}\n```' },
    ],
    hints: ['The client already has the event whose id it sends.'],
    explanation: 'Resuming means sending only what the client has not seen. When the server can no longer prove continuity because the id was trimmed, it must say so with a reset instead of silently skipping events.',
    skills: ['http-semantics', 'reliability'],
  }),
  stepsEx({
    slug: 'worked-commit-crash', title: 'Commit order decides the guarantee',
    prompt: 'Goal: a consumer reads records `a`, `b`, `c` from offset 0 and crashes while handling `b` (index 1). After a restart it resumes from the last committed offset. Compare committing before and after handling.',
    reviewOf: 'realtime-events/practice-lab/spot-the-bug/spot-commit-before',
    steps: [
      { text: '**Commit before.** For `a`: commit offset 1, handle `a`. For `b`: commit offset 2, then the crash hits during `handle(b)`.',
        question: 'Where does the restarted consumer resume?', options: ['Offset 1 (record b)', 'Offset 2 (record c)'], answer: 1 },
      { text: 'Offset 2 was already committed, so it resumes at `c`. Record `b` is never processed: **at-most-once**. Now try **commit after**. For `a`: handle `a`, commit 1. For `b`: the crash hits during `handle(b)`, before its commit.',
        question: 'Where does the restarted consumer resume this time?', options: ['Offset 1 (record b)', 'Offset 2 (record c)'], answer: 0 },
      { text: 'Only offset 1 was committed, so it resumes at `b`. If `handle(b)` had already done some of its work before the crash, that work happens again: **at-least-once**.',
        question: 'Which option makes the commit-after design safe for charging cards?', options: ['Make `handle` idempotent, keyed by record id or offset', 'Commit twice'], answer: 0 },
      { text: 'Processed records across both runs:\n\n- commit before: `a`, `c` (b lost)\n- commit after: `a`, `b`, `b` (if b\'s effect happened before the crash), `c`\n\nNo ordering of two separate actions avoids both problems. Choose at-least-once, and make the repeat harmless with an idempotent handler, or store the offset in the same transaction as the effect.' },
    ],
    hints: ['Ask what the committed offset is at the moment of the crash.'],
    explanation: 'Committing first risks losing the in-flight record, and committing last risks repeating it. Repeats can be neutralized with idempotency, but a lost record is gone, which is why consumers commit after processing.',
    skills: ['idempotency', 'system-design'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
