import { lesson, module_, codeEx, quiz, outputEx, code } from '../_lib.mjs';

const C = 'realtime-events/realtime-client';
const t = (name, body) => ({ name, code: body });

// Shared test helpers (strings spliced into test code).
const SEQ_RANDOM = 'const seqRandom = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };';
const FAKE_SCHED =
  'const makeScheduler = () => { let now = 0; const tasks = []; return { tasks, schedule(delay, fn) { const task = { at: now + delay, delay, fn, cancelled: false }; tasks.push(task); return () => { task.cancelled = true; }; }, runNext() { const live = tasks.filter((x) => !x.cancelled && !x.done).sort((a, b) => a.at - b.at); const task = live[0]; if (!task) return false; now = task.at; task.done = true; task.fn(); return true; }, pending() { return tasks.filter((x) => !x.cancelled && !x.done).map((x) => x.delay); } }; };';

// ---------- Lesson: connection-resilience ----------

const resilience = lesson(
  'connection-resilience',
  'Reconnect backoff and heartbeats',
  `
## Connections drop, so clients must recover

A real-time client (a chat app, a live dashboard, a multiplayer game) holds a long-lived connection. Networks drop, servers restart, laptops sleep. Good client logic **detects** the failure quickly and **reconnects** without hammering the server.

> Everything in this lesson is a deterministic simulation: time comes from an injected clock or a fake scheduler, and randomness comes from an injected \`random()\` function. That is how you unit-test timing logic. Production code passes in \`Date.now\`, \`setTimeout\` and \`Math.random\` at the edges.

### Exponential backoff with jitter

Retrying immediately in a loop turns an outage into a self-inflicted DDoS. **Exponential backoff** doubles the wait each attempt up to a cap. **Jitter** randomizes it so that thousands of clients that disconnected at the same moment don't all reconnect at the same moment (the "thundering herd").

\`\`\`js
function fullJitter(attempt, { base, max }, random) {
  const cap = Math.min(max, base * 2 ** attempt); // 100, 200, 400, ... up to max
  return Math.floor(random() * cap);              // anywhere in [0, cap)
}

const random = () => 0.5;                        // injected for the example
fullJitter(0, { base: 100, max: 2000 }, random); // 50
fullJitter(3, { base: 100, max: 2000 }, random); // 400 (cap 800)
fullJitter(9, { base: 100, max: 2000 }, random); // 1000 (cap clipped to 2000)
\`\`\`

Line by line: \`attempt\` starts at 0, so the first cap is \`base\`. \`2 ** attempt\` grows exponentially and \`Math.min\` clips it to \`max\`, so waits never grow without bound. Multiplying by \`random()\` (a value in [0, 1)) spreads clients uniformly across the window. Because \`random\` is a parameter, the test can pin it to \`0.5\` and assert exact numbers.

### Heartbeats

A connection can die **silently**. The TCP socket looks open, but nothing arrives (a "half-open" connection). The fix is a **heartbeat**: the server sends a ping every N seconds, and the client treats "no message for longer than the timeout" as a dead connection. The check is plain arithmetic against an injected clock: \`now() - lastSeen > timeoutMs\`.

### Common mistakes

- Backoff without a cap, so the wait grows to hours after a long outage.
- Backoff without jitter, so every client retries in lockstep.
- Forgetting to **reset** the attempt counter after a successful connection, so the next blip starts at a huge delay.
- Detecting death only from socket \`close\` events, which never fire for half-open connections.
`,
  [
    quiz({
      slug: 'quiz-why-jitter',
      prompt: 'A server restart disconnects 50,000 clients at the same instant. All use exponential backoff of 1s, 2s, 4s… with **no jitter**. What happens?',
      options: [
        'All 50,000 reconnect in synchronized waves at 1s, 2s, 4s…, overloading the server each time',
        'The clients naturally spread out because their networks and machines differ, so jitter adds nothing',
        'Exponential backoff alone prevents any spike',
        'Only the first client reconnects',
      ],
      answer: 0,
      hints: ['Same start time plus same formula gives the same retry times.'],
      explanation:
        'Deterministic backoff keeps clients that failed together synchronized forever, so each retry wave is a fresh spike. Jitter breaks the synchronization by spreading each wave across a window. This is why AWS recommends "full jitter" as a default.',
    }),
    quiz({
      slug: 'quiz-half-open',
      prompt: "A phone switches from Wi-Fi to cellular. The client's WebSocket object still reports `OPEN`, but no data arrives. Which mechanism detects this?",
      options: [
        'A heartbeat timeout: no message (or pong) within the expected interval means the connection is treated as dead',
        'The close event, which always fires as soon as the network changes or the peer disappears completely',
        'Exponential backoff',
        'Sequence numbers on chat messages',
      ],
      answer: 0,
      hints: ['What fires when nothing at all happens?'],
      explanation:
        "Half-open connections produce no events at all: no error, no close. Only the absence of expected traffic reveals them, so clients compare the time since the last message against a timeout and reconnect when it is exceeded.",
    }),
    outputEx({
      slug: 'output-backoff-schedule',
      code: code`
        const capped = (attempt, base, max) => Math.min(max, base * 2 ** attempt);
        const random = (() => { const vals = [0.9, 0.1, 0.5, 0.75]; let i = 0; return () => vals[i++]; })();
        for (let attempt = 0; attempt < 4; attempt++) {
          const cap = capped(attempt, 100, 500);
          console.log('attempt', attempt, 'cap', cap, 'wait', Math.floor(random() * cap));
        }
      `,
      difficulty: 2,
      hints: ['Caps go 100, 200, 400, then clip at 500.', 'Each wait is floor(random * cap) with the scripted random values in order.'],
      explanation:
        'The cap doubles from 100 to 200 to 400, and then 800 is clipped to max 500. The waits are floor(0.9*100)=90, floor(0.1*200)=20, floor(0.5*400)=200 and floor(0.75*500)=375. A low random value can make a later attempt wait less than an earlier one. That is expected with full jitter: only the window grows.',
    }),
    codeEx({
      slug: 'capped-backoff',
      title: 'Capped exponential backoff',
      prompt: code`
        Export \`backoffDelay(attempt, { base, max })\` returning \`min(max, base * 2^attempt)\` (attempt starts at 0).
        Negative or non-integer attempts throw \`RangeError('attempt must be a non-negative integer')\`.
      `,
      starter: 'export function backoffDelay(attempt, { base, max }) {\n  // your code here\n}\n',
      solution: code`
        export function backoffDelay(attempt, { base, max }) {
          if (!Number.isInteger(attempt) || attempt < 0) throw new RangeError('attempt must be a non-negative integer');
          return Math.min(max, base * 2 ** attempt);
        }
      `,
      tests: [
        t('grows exponentially', "assert.equal(typeof mod.backoffDelay, 'function', 'export backoffDelay'); assert.deepStrictEqual([0, 1, 2, 3].map((a) => mod.backoffDelay(a, { base: 250, max: 10000 })), [250, 500, 1000, 2000]);"),
        t('clips at max, even for huge attempts', "assert.equal(mod.backoffDelay(5, { base: 100, max: 1000 }), 1000); assert.equal(mod.backoffDelay(2000, { base: 100, max: 30000 }), 30000);"),
        t('rejects bad attempts', "assert.throws(() => mod.backoffDelay(-1, { base: 1, max: 2 }), RangeError); assert.throws(() => mod.backoffDelay(1.5, { base: 1, max: 2 }), { message: 'attempt must be a non-negative integer' });"),
      ],
      hints: ['2 ** attempt is exponentiation.', 'Math.min clips to max. Infinity is clipped too.'],
      skills: ['backoff-retry'],
      explanation:
        "The cap makes the formula safe for any attempt count. Even 2 ** 2000, which is Infinity in JavaScript, clips to max. Validating attempt catches off-by-one bugs early, such as a counter that was never initialised and is undefined.",
    }),
    codeEx({
      slug: 'full-jitter',
      title: 'Full jitter',
      prompt: code`
        Export \`fullJitter(attempt, { base, max }, random)\`. Compute the capped delay \`min(max, base * 2^attempt)\` and return \`Math.floor(random() * cap)\`.
        \`random\` is injected and returns numbers in [0, 1). Call it exactly once per call.
      `,
      starter: 'export function fullJitter(attempt, { base, max }, random) {\n  // your code here\n}\n',
      solution: code`
        export function fullJitter(attempt, { base, max }, random) {
          const cap = Math.min(max, base * 2 ** attempt);
          return Math.floor(random() * cap);
        }
      `,
      tests: [
        t('scales random over the cap', "assert.equal(typeof mod.fullJitter, 'function', 'export fullJitter'); const opts = { base: 100, max: 2000 }; assert.equal(mod.fullJitter(0, opts, () => 0.5), 50); assert.equal(mod.fullJitter(3, opts, () => 0.5), 400); assert.equal(mod.fullJitter(9, opts, () => 0.5), 1000);"),
        t('bounds', "const opts = { base: 100, max: 2000 }; assert.equal(mod.fullJitter(4, opts, () => 0), 0); assert.equal(mod.fullJitter(4, opts, () => 0.999999), 1599);"),
        t('calls random exactly once', "let n = 0; mod.fullJitter(2, { base: 10, max: 100 }, () => { n++; return 0.3; }); assert.equal(n, 1);"),
      ],
      hints: ['Compute the cap first, then multiply by one random() value.', "`const cap = Math.min(max, base * 2 ** attempt); return Math.floor(random() * cap);` calls `random` exactly once, so a test can inject a fixed value."],
      skills: ['backoff-retry'],
      explanation:
        'Full jitter picks uniformly between 0 and the exponential cap. Experiments show it spreads load best of the common strategies, at the cost of sometimes retrying very quickly. Calling random exactly once keeps the function easy to reason about with a scripted random source.',
    }),
    codeEx({
      slug: 'equal-jitter',
      title: 'Equal jitter',
      prompt: code`
        Export \`equalJitter(attempt, { base, max }, random)\`. With \`cap = min(max, base * 2^attempt)\` and \`half = cap / 2\`, return \`Math.floor(half + random() * half)\`.
        This keeps at least half of the backoff, so a client never retries instantly.
      `,
      starter: 'export function equalJitter(attempt, { base, max }, random) {\n  // your code here\n}\n',
      solution: code`
        export function equalJitter(attempt, { base, max }, random) {
          const cap = Math.min(max, base * 2 ** attempt);
          const half = cap / 2;
          return Math.floor(half + random() * half);
        }
      `,
      tests: [
        t('stays in the upper half', "assert.equal(typeof mod.equalJitter, 'function', 'export equalJitter'); const o = { base: 100, max: 1000 }; assert.equal(mod.equalJitter(1, o, () => 0), 100); assert.equal(mod.equalJitter(1, o, () => 0.5), 150); assert.equal(mod.equalJitter(1, o, () => 0.99), 199);"),
        t('respects the cap', "assert.equal(mod.equalJitter(10, { base: 100, max: 1000 }, () => 0), 500);"),
        t('odd caps floor correctly', "assert.equal(mod.equalJitter(0, { base: 5, max: 100 }, () => 0), 2);"),
      ],
      hints: ['half = cap / 2, then half + random() * half, then floor.', "With `random()` returning 0 the result is `Math.floor(cap / 2)`; with values close to 1 it approaches `cap` but never reaches it."],
      skills: ['backoff-retry'],
      explanation:
        'Equal jitter trades a little spreading for a guaranteed minimum wait. That is useful when instant retries are costly, for example when a reconnect triggers an expensive full state sync. Computing in floats and flooring once at the end avoids accumulating rounding errors.',
    }),
    codeEx({
      slug: 'decorrelated-jitter',
      title: 'Decorrelated jitter',
      prompt: code`
        Export \`decorrelatedJitter(prev, { base, max }, random)\`, a backoff that depends on the **previous** delay instead of the attempt number:
        \`next = min(max, base + Math.floor(random() * (prev * 3 - base)))\`.
        If \`prev\` is less than \`base\` (for example 0 on the first attempt), treat it as \`base\`.
      `,
      starter: 'export function decorrelatedJitter(prev, { base, max }, random) {\n  // your code here\n}\n',
      solution: code`
        export function decorrelatedJitter(prev, { base, max }, random) {
          const p = Math.max(prev, base);
          return Math.min(max, base + Math.floor(random() * (p * 3 - base)));
        }
      `,
      tests: [
        t('first attempt from base', "assert.equal(typeof mod.decorrelatedJitter, 'function', 'export decorrelatedJitter'); const o = { base: 100, max: 5000 }; assert.equal(mod.decorrelatedJitter(0, o, () => 0), 100); assert.equal(mod.decorrelatedJitter(0, o, () => 0.5), 200);"),
        t('grows from the previous delay', "const o = { base: 100, max: 5000 }; assert.equal(mod.decorrelatedJitter(400, o, () => 0.5), 650); assert.equal(mod.decorrelatedJitter(400, o, () => 0), 100);"),
        t('capped at max', "assert.equal(mod.decorrelatedJitter(4000, { base: 100, max: 5000 }, () => 0.9), 5000);"),
        t('chained schedule', "const o = { base: 10, max: 1000 }; let prev = 0; const out = []; for (const r of [0.5, 0.5, 0.5]) { prev = mod.decorrelatedJitter(prev, o, () => r); out.push(prev); } assert.deepStrictEqual(out, [20, 35, 57]);"),
      ],
      hints: ['Clamp prev up to base first.', 'Then base + floor(random() * (prev*3 - base)), clipped by max.'],
      skills: ['backoff-retry'],
      explanation:
        'Decorrelated jitter feeds each delay into the next, so the schedule grows roughly threefold on average but with wide random spread, and it needs no attempt counter. The chained test shows how a client carries prev from one failure to the next.',
    }),
    codeEx({
      slug: 'reconnect-plan',
      title: 'Plan a whole reconnect schedule',
      prompt: code`
        Export \`reconnectPlan({ base, max, maxAttempts }, random)\` returning \`{ delays, totalMs }\`: \`delays\` holds the full-jitter delay for each attempt \`0 .. maxAttempts - 1\`, and \`totalMs\` is their sum.
        Use full jitter: \`Math.floor(random() * min(max, base * 2^attempt))\`. Call \`random\` once per attempt, in order.
      `,
      starter: 'export function reconnectPlan({ base, max, maxAttempts }, random) {\n  // your code here\n}\n',
      solution: code`
        export function reconnectPlan({ base, max, maxAttempts }, random) {
          const delays = [];
          for (let a = 0; a < maxAttempts; a++) delays.push(Math.floor(random() * Math.min(max, base * 2 ** a)));
          return { delays, totalMs: delays.reduce((s, d) => s + d, 0) };
        }
      `,
      tests: [
        t('builds the plan', "assert.equal(typeof mod.reconnectPlan, 'function', 'export reconnectPlan'); " + SEQ_RANDOM + " assert.deepStrictEqual(mod.reconnectPlan({ base: 100, max: 1000, maxAttempts: 5 }, seqRandom([0.5])), { delays: [50, 100, 200, 400, 500], totalMs: 1250 });"),
        t('uses random values in order', SEQ_RANDOM + " assert.deepStrictEqual(mod.reconnectPlan({ base: 10, max: 100, maxAttempts: 3 }, seqRandom([0.9, 0.1, 0.5])).delays, [9, 2, 20]);"),
        t('zero attempts', "assert.deepStrictEqual(mod.reconnectPlan({ base: 10, max: 100, maxAttempts: 0 }, () => 0.5), { delays: [], totalMs: 0 });"),
      ],
      hints: ['Loop attempts from 0 and push one jittered delay each.', 'reduce the delays for totalMs.'],
      skills: ['backoff-retry'],
      explanation:
        'Seeing the whole plan answers product questions such as "how long until we show Offline to the user?". With a scripted random source, the plan is a pure value you can assert on, document, or chart. totalMs is the worst case before the client gives up.',
    }),
    codeEx({
      slug: 'heartbeat-monitor',
      title: 'Heartbeat monitor on an injected clock',
      prompt: code`
        Export \`createHeartbeatMonitor({ timeoutMs, now })\`. \`now\` is an injected clock returning ms. Return:
        - \`beat()\`: record that a message arrived at \`now()\`
        - \`isAlive()\`: \`true\` if \`now() - lastBeat <= timeoutMs\`
        - \`msSinceLastBeat()\`
        The monitor starts with a beat at creation time.
      `,
      starter: 'export function createHeartbeatMonitor({ timeoutMs, now }) {\n  // your code here\n}\n',
      solution: code`
        export function createHeartbeatMonitor({ timeoutMs, now }) {
          let last = now();
          return {
            beat() {
              last = now();
            },
            msSinceLastBeat() {
              return now() - last;
            },
            isAlive() {
              return now() - last <= timeoutMs;
            },
          };
        }
      `,
      tests: [
        t('alive until the timeout passes', "assert.equal(typeof mod.createHeartbeatMonitor, 'function', 'export createHeartbeatMonitor'); let clock = 1000; const m = mod.createHeartbeatMonitor({ timeoutMs: 300, now: () => clock }); clock = 1300; assert.equal(m.isAlive(), true, 'exactly at the timeout is still alive'); clock = 1301; assert.equal(m.isAlive(), false); assert.equal(m.msSinceLastBeat(), 301);"),
        t('beats extend life', "let clock = 0; const m = mod.createHeartbeatMonitor({ timeoutMs: 100, now: () => clock }); clock = 90; m.beat(); clock = 180; assert.equal(m.isAlive(), true); assert.equal(m.msSinceLastBeat(), 90); clock = 191; assert.equal(m.isAlive(), false);"),
        t("exactly at the timeout is alive; one ms later is not", "let t = 1000; const m = mod.createHeartbeatMonitor({ timeoutMs: 50, now: () => t }); t = 1050; assert.equal(m.isAlive(), true); assert.equal(m.msSinceLastBeat(), 50); t = 1051; assert.equal(m.isAlive(), false); m.beat(); assert.equal(m.msSinceLastBeat(), 0); assert.equal(m.isAlive(), true);"),
      ],
      hints: ['Store the time of the last beat in a closure variable, starting at now().', 'Compare now() - last with the timeout.'],
      skills: ['closures'],
      explanation:
        'Liveness is just arithmetic on timestamps, which makes it trivially testable with an injected clock: the test moves time by assigning a variable instead of sleeping. In production a periodic check calls isAlive and triggers reconnect when it turns false.',
    }),
    codeEx({
      slug: 'connection-state',
      title: 'Connection state machine',
      prompt: code`
        Export \`connectionReducer(state, event)\`. State is \`{ status, attempt }\` with status \`'idle' | 'connecting' | 'open' | 'waiting' | 'failed'\`. Events:
        - \`{ type: 'connect' }\`: from idle or waiting, go to \`connecting\`.
        - \`{ type: 'opened' }\`: from connecting, go to \`open\` and reset attempt to 0.
        - \`{ type: 'dropped', maxAttempts }\`: from connecting or open, increment attempt. If the new attempt is \`>= maxAttempts\`, go to \`failed\`, otherwise go to \`waiting\`.
        - \`{ type: 'reset' }\`: from any status, go to \`{ status: 'idle', attempt: 0 }\`.
        Any other event, or an event that is not valid in the current status, returns the **same** state object.
      `,
      starter: 'export function connectionReducer(state, event) {\n  // your code here\n}\n',
      solution: code`
        export function connectionReducer(state, event) {
          switch (event.type) {
            case 'connect':
              return state.status === 'idle' || state.status === 'waiting' ? { ...state, status: 'connecting' } : state;
            case 'opened':
              return state.status === 'connecting' ? { status: 'open', attempt: 0 } : state;
            case 'dropped': {
              if (state.status !== 'connecting' && state.status !== 'open') return state;
              const attempt = state.attempt + 1;
              return { status: attempt >= event.maxAttempts ? 'failed' : 'waiting', attempt };
            }
            case 'reset':
              return { status: 'idle', attempt: 0 };
            default:
              return state;
          }
        }
      `,
      tests: [
        t('happy path', "assert.equal(typeof mod.connectionReducer, 'function', 'export connectionReducer'); let s = { status: 'idle', attempt: 0 }; s = mod.connectionReducer(s, { type: 'connect' }); assert.deepStrictEqual(s, { status: 'connecting', attempt: 0 }); s = mod.connectionReducer(s, { type: 'opened' }); assert.deepStrictEqual(s, { status: 'open', attempt: 0 });"),
        t('drops count up then fail', "let s = { status: 'open', attempt: 0 }; const drop = { type: 'dropped', maxAttempts: 2 }; s = mod.connectionReducer(s, drop); assert.deepStrictEqual(s, { status: 'waiting', attempt: 1 }); s = mod.connectionReducer(s, { type: 'connect' }); s = mod.connectionReducer(s, drop); assert.deepStrictEqual(s, { status: 'failed', attempt: 2 });"),
        t('success resets attempts', "let s = { status: 'connecting', attempt: 3 }; assert.deepStrictEqual(mod.connectionReducer(s, { type: 'opened' }), { status: 'open', attempt: 0 });"),
        t('invalid transitions return same object', "const open = { status: 'open', attempt: 0 }; assert.equal(mod.connectionReducer(open, { type: 'connect' }), open); const failed = { status: 'failed', attempt: 5 }; assert.equal(mod.connectionReducer(failed, { type: 'dropped', maxAttempts: 9 }), failed); assert.equal(mod.connectionReducer(open, { type: 'bogus' }), open); assert.deepStrictEqual(mod.connectionReducer(failed, { type: 'reset' }), { status: 'idle', attempt: 0 });"),
      ],
      hints: ['switch on event.type, then check state.status inside each case.', 'Return state unchanged for every disallowed transition.'],
      skills: ['reducers', 'discriminated-unions'],
      explanation:
        'Modelling the connection as an explicit state machine prevents the classic bugs of ad-hoc flags: two concurrent connect attempts, reconnecting after the user logged out, or a stale attempt counter. Ignoring invalid transitions (by returning the same object) makes late or duplicate events harmless.',
    }),
    codeEx({
      slug: 'reconnector-challenge',
      title: 'Challenge: a reconnector on a fake scheduler',
      difficulty: 3,
      prompt: code`
        Export \`createReconnector({ connect, scheduler, random, base, max, maxAttempts })\`. All side effects are injected:
        - \`connect()\` starts a connection attempt. The connection reports back by calling the reconnector's \`onOpen()\` or \`onClose()\`.
        - \`scheduler.schedule(delayMs, fn)\` is a fake scheduler that returns a cancel function. No real timers.
        - \`random()\` returns [0, 1) for full jitter: \`Math.floor(random() * min(max, base * 2^attempt))\`.
        Return \`{ start(), onOpen(), onClose(), stop(), get state() }\`:
        - \`start()\` calls \`connect()\` immediately. state: \`'connecting'\`.
        - \`onOpen()\` sets state \`'open'\` and resets the attempt counter to 0.
        - \`onClose()\` (after an open or a failed connect): if \`attempt < maxAttempts\`, schedule \`connect\` after the jittered delay for the current attempt, increment attempt, state \`'waiting'\`. When the scheduled task runs, it calls \`connect()\` and the state becomes \`'connecting'\`. Otherwise state \`'gave-up'\` and nothing is scheduled.
        - \`stop()\` cancels any pending scheduled reconnect and sets state \`'stopped'\`. After that, \`onClose\` does nothing.
      `,
      starter: 'export function createReconnector({ connect, scheduler, random, base, max, maxAttempts }) {\n  // your code here\n}\n',
      solution: code`
        export function createReconnector({ connect, scheduler, random, base, max, maxAttempts }) {
          let state = 'idle';
          let attempt = 0;
          let cancel = null;
          const doConnect = () => {
            cancel = null;
            state = 'connecting';
            connect();
          };
          return {
            start() {
              doConnect();
            },
            onOpen() {
              if (state === 'stopped') return;
              state = 'open';
              attempt = 0;
            },
            onClose() {
              if (state === 'stopped') return;
              if (attempt >= maxAttempts) {
                state = 'gave-up';
                return;
              }
              const delay = Math.floor(random() * Math.min(max, base * 2 ** attempt));
              attempt++;
              state = 'waiting';
              cancel = scheduler.schedule(delay, doConnect);
            },
            stop() {
              if (cancel) cancel();
              cancel = null;
              state = 'stopped';
            },
            get state() {
              return state;
            },
          };
        }
      `,
      tests: [
        t('backs off with jitter and reconnects', "assert.equal(typeof mod.createReconnector, 'function', 'export createReconnector'); " + FAKE_SCHED + " const s = makeScheduler(); let connects = 0; const r = mod.createReconnector({ connect: () => connects++, scheduler: s, random: () => 0.5, base: 100, max: 1000, maxAttempts: 5 }); r.start(); assert.equal(connects, 1); assert.equal(r.state, 'connecting'); r.onClose(); assert.equal(r.state, 'waiting'); assert.deepStrictEqual(s.pending(), [50]); s.runNext(); assert.equal(connects, 2); assert.equal(r.state, 'connecting'); r.onClose(); assert.deepStrictEqual(s.pending(), [100]);"),
        t('success resets the attempt counter', FAKE_SCHED + " const s = makeScheduler(); const r = mod.createReconnector({ connect: () => {}, scheduler: s, random: () => 0.5, base: 100, max: 1000, maxAttempts: 5 }); r.start(); r.onClose(); s.runNext(); r.onClose(); s.runNext(); r.onOpen(); assert.equal(r.state, 'open'); r.onClose(); assert.deepStrictEqual(s.pending(), [50], 'after a successful open, backoff starts over');"),
        t('gives up after maxAttempts', FAKE_SCHED + " const s = makeScheduler(); let connects = 0; const r = mod.createReconnector({ connect: () => connects++, scheduler: s, random: () => 0.5, base: 100, max: 1000, maxAttempts: 2 }); r.start(); r.onClose(); s.runNext(); r.onClose(); s.runNext(); r.onClose(); assert.equal(r.state, 'gave-up'); assert.deepStrictEqual(s.pending(), []); assert.equal(connects, 3);"),
        t('stop cancels the pending reconnect', FAKE_SCHED + " const s = makeScheduler(); let connects = 0; const r = mod.createReconnector({ connect: () => connects++, scheduler: s, random: () => 0.5, base: 100, max: 1000, maxAttempts: 5 }); r.start(); r.onClose(); r.stop(); assert.equal(s.runNext(), false, 'the scheduled connect must be cancelled'); assert.equal(connects, 1); r.onClose(); assert.deepStrictEqual(s.pending(), []); assert.equal(r.state, 'stopped');"),
        t('jitter uses the cap per attempt', FAKE_SCHED + " const s = makeScheduler(); const vals = [0.25, 0.75, 0.99]; let i = 0; const r = mod.createReconnector({ connect: () => {}, scheduler: s, random: () => vals[i++], base: 100, max: 300, maxAttempts: 9 }); r.start(); r.onClose(); s.runNext(); r.onClose(); s.runNext(); r.onClose(); assert.deepStrictEqual(s.tasks.map((x) => x.delay), [25, 150, 297]);"),
      ],
      hints: [
        'Keep state, attempt and the cancel function from the last schedule call in closure variables.',
        'onClose computes the delay from the current attempt, then increments attempt and schedules a function that sets connecting and calls connect().',
        'stop must call the stored cancel function and make later onClose calls do nothing.',
      ],
      skills: ['backoff-retry', 'async-control-flow'],
      explanation:
        "This is the core of every resilient real-time client (Socket.IO, Phoenix channels, MQTT clients), stripped of I/O. Injecting connect, the scheduler and random makes every branch testable in microseconds: the test drives time by running scheduled tasks one at a time. The two most common production bugs are both covered: forgetting to reset backoff after a successful open, and leaving a pending reconnect alive after the user logs out (stop).",
    }),
    codeEx({
      slug: 'heartbeat-pinger',
      title: 'Ping, wait for pong, declare dead',
      reviewOf: `${C}/connection-resilience/reconnector-challenge`,
      prompt: code`
        Some servers expect the **client** to send pings. Export \`createPinger({ now, intervalMs, timeoutMs, send })\` with an injected clock and an injected \`send(frame)\`.
        - \`tick()\` is called periodically by the app. If no ping is outstanding and at least \`intervalMs\` has passed since the last ping was sent (or since creation), call \`send({ type: 'ping', seq })\` with seq starting at 1 and increasing. If a ping **is** outstanding and more than \`timeoutMs\` has passed since it was sent, return \`'dead'\`. Otherwise return \`'ok'\`.
        - \`receive(frame)\`: a \`{ type: 'pong', seq }\` matching the outstanding seq clears it. Stale or unknown pongs are ignored.
        - \`rtt()\` returns the round-trip time in ms of the last matched pong, or \`null\`.
      `,
      starter: 'export function createPinger({ now, intervalMs, timeoutMs, send }) {\n  // your code here\n}\n',
      solution: code`
        export function createPinger({ now, intervalMs, timeoutMs, send }) {
          let lastSent = now();
          let outstanding = null;
          let seq = 0;
          let lastRtt = null;
          return {
            tick() {
              const t = now();
              if (outstanding) return t - outstanding.at > timeoutMs ? 'dead' : 'ok';
              if (t - lastSent >= intervalMs) {
                seq++;
                outstanding = { seq, at: t };
                lastSent = t;
                send({ type: 'ping', seq });
              }
              return 'ok';
            },
            receive(frame) {
              if (frame && frame.type === 'pong' && outstanding && frame.seq === outstanding.seq) {
                lastRtt = now() - outstanding.at;
                outstanding = null;
              }
            },
            rtt() {
              return lastRtt;
            },
          };
        }
      `,
      tests: [
        t('pings on interval and measures rtt', "assert.equal(typeof mod.createPinger, 'function', 'export createPinger'); let clock = 0; const sent = []; const p = mod.createPinger({ now: () => clock, intervalMs: 1000, timeoutMs: 500, send: (f) => sent.push(f) }); clock = 999; assert.equal(p.tick(), 'ok'); assert.deepStrictEqual(sent, []); clock = 1000; p.tick(); assert.deepStrictEqual(sent, [{ type: 'ping', seq: 1 }]); clock = 1040; p.receive({ type: 'pong', seq: 1 }); assert.equal(p.rtt(), 40); clock = 2000; p.tick(); assert.deepStrictEqual(sent.at(-1), { type: 'ping', seq: 2 });"),
        t('no pong in time means dead', "let clock = 0; const p = mod.createPinger({ now: () => clock, intervalMs: 100, timeoutMs: 50, send: () => {} }); clock = 100; p.tick(); clock = 150; assert.equal(p.tick(), 'ok'); clock = 151; assert.equal(p.tick(), 'dead');"),
        t('stale pongs ignored and no double ping', "let clock = 0; const sent = []; const p = mod.createPinger({ now: () => clock, intervalMs: 100, timeoutMs: 1000, send: (f) => sent.push(f) }); clock = 100; p.tick(); clock = 300; p.tick(); assert.equal(sent.length, 1, 'do not send a new ping while one is outstanding'); p.receive({ type: 'pong', seq: 99 }); assert.equal(p.rtt(), null); p.receive({ type: 'chat' }); clock = 320; p.receive({ type: 'pong', seq: 1 }); assert.equal(p.rtt(), 220);"),
      ],
      hints: ['Track the outstanding ping as { seq, at } or null.', 'tick checks the outstanding ping first, then the interval.'],
      skills: ['closures', 'backoff-retry'],
      explanation:
        "This review moves from reacting to failure (the reconnector) to detecting it. A pinger turns silence into a 'dead' signal that would feed onClose in the reconnector. Matching pongs by sequence number stops a late pong from an earlier ping from resetting the timer, and RTT comes for free, which is useful for showing connection quality.",
    }),
  ]
);

// ---------- Lesson: state-sync ----------

const stateSync = lesson(
  'state-sync',
  'Presence, patches & ordering',
  `
## Keeping client state in sync

Once connected, a real-time client receives a stream of **changes**: user A joined, item 3's title changed, user B left. The client must apply them to its local copy correctly, even when messages arrive **duplicated, out of order, or with gaps** (for example after a reconnect).

### Immutable patches

Changes usually arrive as small **patches** such as \`{ op: 'set', path: ['items', 'i3', 'title'], value: 'Ship it' }\`. Apply them **immutably**: copy only the objects along the path and share everything else. UI frameworks compare references to decide what to re-render, so an unchanged branch must keep its old reference, and a changed one must get a new one.

\`\`\`js
function setIn(obj, [key, ...rest], value) {
  if (rest.length === 0) return { ...obj, [key]: value };
  return { ...obj, [key]: setIn(obj[key] ?? {}, rest, value) };
}

const doc = { items: { i3: { title: 'Draft', done: false } }, users: {} };
const next = setIn(doc, ['items', 'i3', 'title'], 'Ship it');
next.users === doc.users;            // true: untouched branch is shared
next.items.i3 === doc.items.i3;      // false: copied along the path
\`\`\`

Line by line: the function peels off the first key. At the last key it returns a shallow copy with the value replaced. Otherwise it copies the current level and recurses into the child (or a fresh \`{}\` if the child is missing). Only \`doc\`, \`doc.items\` and \`doc.items.i3\` are copied.

### Sequence numbers

The server stamps each change with an increasing \`seq\`. The client remembers the last applied seq and decides per message:

- \`seq <= last\`: a **duplicate**, so drop it.
- \`seq === last + 1\`: the **next** change, so apply it.
- \`seq > last + 1\`: a **gap**, so buffer it until the missing ones arrive, or request a resync if the gap persists.

### Presence

Presence ("who is online") is state that expires: each client heartbeats, and entries not refreshed within a TTL are removed, using the same injected-clock arithmetic as the previous lesson.

### Common mistakes

- Mutating state in place, so the UI doesn't re-render, or re-renders everything.
- Applying messages in arrival order instead of sequence order.
- Re-applying duplicates after a reconnect, so counters double-increment.
- Buffering gaps forever instead of falling back to a full resync.
`,
  [
    quiz({
      slug: 'quiz-seq-decision',
      prompt: 'A client has applied changes up to `seq` 41. Messages arrive with seq 43, then 41, then 42. What should it do?',
      options: [
        'Buffer 43, drop 41 as a duplicate, apply 42 and then the buffered 43',
        'Apply all three in arrival order',
        'Apply 43 and drop the rest as old, since 43 is the newest sequence number',
        'Throw an error on 43',
      ],
      answer: 0,
      difficulty: 2,
      hints: ['Compare each seq with last + 1.'],
      explanation:
        '43 is ahead of the expected 42, so it is a gap: hold it. 41 is not greater than the last applied seq, so it is a duplicate and gets dropped. 42 fills the gap, so apply it and then drain the buffer, which applies 43. The end result is exactly as if the messages had arrived in order.',
    }),
    quiz({
      slug: 'quiz-structural-sharing',
      prompt: 'After an immutable patch changes `doc.items.i3.title`, which references should be **different** from before?',
      options: ['doc, doc.items and doc.items.i3', 'Only doc.items.i3', 'Every object in the document', 'None, because immutable means nothing changes'],
      answer: 0,
      hints: ['Every object on the path from the root to the change must be copied.'],
      explanation:
        'To produce a new value at a nested path without mutation, you copy each object on that path: the root, items and i3. Siblings such as doc.users or doc.items.i4 keep their references. That structural sharing keeps patches cheap and lets memoized UI skip untouched branches.',
    }),
    outputEx({
      slug: 'output-seq-buffer',
      code: code`
        let last = 0;
        const buffer = new Map();
        const applied = [];
        function receive(msg) {
          if (msg.seq <= last || buffer.has(msg.seq)) return console.log('drop', msg.seq);
          buffer.set(msg.seq, msg);
          while (buffer.has(last + 1)) {
            last++;
            applied.push(buffer.get(last).text);
            buffer.delete(last);
          }
          console.log('after', msg.seq, 'last =', last);
        }
        for (const seq of [2, 1, 1, 4, 3]) receive({ seq, text: 'm' + seq });
        console.log(applied.join(','));
      `,
      difficulty: 2,
      hints: ['Nothing can be applied until seq 1 arrives.', 'A second 1 is a duplicate.'],
      explanation:
        'Seq 2 is buffered (last stays 0). Seq 1 arrives and drains both 1 and 2. The duplicate 1 is dropped. 4 waits for 3, and when 3 arrives both drain. The applied list is in perfect order, m1 to m4, whatever the arrival order was.',
    }),
    codeEx({
      slug: 'apply-presence',
      title: 'Presence reducer',
      prompt: code`
        Export \`applyPresence(state, event)\`. State maps user id to \`{ name, lastSeen }\`. Events:
        - \`{ type: 'join', id, name, at }\`: add or replace the entry with \`{ name, lastSeen: at }\`
        - \`{ type: 'heartbeat', id, at }\`: update \`lastSeen\` for a known user (unknown ids: no change)
        - \`{ type: 'leave', id }\`: remove the user
        Return a new object when something changed and the **same** object otherwise. Never mutate.
      `,
      starter: 'export function applyPresence(state, event) {\n  // your code here\n}\n',
      solution: code`
        export function applyPresence(state, event) {
          switch (event.type) {
            case 'join':
              return { ...state, [event.id]: { name: event.name, lastSeen: event.at } };
            case 'heartbeat':
              if (!Object.hasOwn(state, event.id)) return state;
              return { ...state, [event.id]: { ...state[event.id], lastSeen: event.at } };
            case 'leave': {
              if (!Object.hasOwn(state, event.id)) return state;
              const { [event.id]: _removed, ...rest } = state;
              return rest;
            }
            default:
              return state;
          }
        }
      `,
      tests: [
        t('join, heartbeat, leave', "assert.equal(typeof mod.applyPresence, 'function', 'export applyPresence'); let s = {}; s = mod.applyPresence(s, { type: 'join', id: 'u1', name: 'Ana', at: 10 }); s = mod.applyPresence(s, { type: 'join', id: 'u2', name: 'Ben', at: 12 }); s = mod.applyPresence(s, { type: 'heartbeat', id: 'u1', at: 20 }); assert.deepStrictEqual(s, { u1: { name: 'Ana', lastSeen: 20 }, u2: { name: 'Ben', lastSeen: 12 } }); s = mod.applyPresence(s, { type: 'leave', id: 'u2' }); assert.deepStrictEqual(s, { u1: { name: 'Ana', lastSeen: 20 } });"),
        t('no-ops return same object', "const s = { u1: { name: 'Ana', lastSeen: 1 } }; assert.equal(mod.applyPresence(s, { type: 'heartbeat', id: 'zz', at: 5 }), s); assert.equal(mod.applyPresence(s, { type: 'leave', id: 'zz' }), s); assert.equal(mod.applyPresence(s, { type: 'typing', id: 'u1' }), s);"),
        t('never mutates', "const inner = { name: 'Ana', lastSeen: 1 }; const s = { u1: inner }; mod.applyPresence(s, { type: 'heartbeat', id: 'u1', at: 9 }); mod.applyPresence(s, { type: 'leave', id: 'u1' }); assert.deepStrictEqual(s, { u1: { name: 'Ana', lastSeen: 1 } }); assert.equal(inner.lastSeen, 1);"),
      ],
      hints: ['Use spread to add or replace keys, and rest destructuring to remove one.', 'Check Object.hasOwn before updating or removing.'],
      skills: ['immutability', 'reducers'],
      explanation:
        'Presence is a classic real-time reducer. Copying the inner entry on heartbeat matters: mutating state[id].lastSeen would change an object the previous state still references, and a memoized avatar list would never notice the update. Removing with rest destructuring builds the new object without delete.',
    }),
    codeEx({
      slug: 'expire-presence',
      title: 'Expire stale presence',
      prompt: code`
        Export \`expirePresence(state, now, ttlMs)\`. Remove every user whose \`now - lastSeen > ttlMs\`. Return \`{ state, expired }\`, where \`expired\` is the sorted array of removed ids.
        If nobody expired, return the **same** state object.
      `,
      starter: 'export function expirePresence(state, now, ttlMs) {\n  // your code here\n}\n',
      solution: code`
        export function expirePresence(state, now, ttlMs) {
          const expired = Object.keys(state).filter((id) => now - state[id].lastSeen > ttlMs).sort();
          if (expired.length === 0) return { state, expired };
          const next = Object.fromEntries(Object.entries(state).filter(([id]) => !expired.includes(id)));
          return { state: next, expired };
        }
      `,
      tests: [
        t('removes stale users', "assert.equal(typeof mod.expirePresence, 'function', 'export expirePresence'); const s = { c: { name: 'C', lastSeen: 0 }, a: { name: 'A', lastSeen: 50 }, b: { name: 'B', lastSeen: 100 } }; const r = mod.expirePresence(s, 130, 30); assert.deepStrictEqual(r.expired, ['a', 'c']); assert.deepStrictEqual(r.state, { b: { name: 'B', lastSeen: 100 } }); assert.equal(Object.keys(s).length, 3);"),
        t('boundary is inclusive and nothing expired keeps reference', "const s = { a: { name: 'A', lastSeen: 100 } }; const r = mod.expirePresence(s, 130, 30); assert.equal(r.state, s); assert.deepStrictEqual(r.expired, []);"),
        t("several expire, sorted, and the input is untouched", "const state = { zed: { lastSeen: 0 }, amy: { lastSeen: 10 }, bo: { lastSeen: 100 } }; const before = JSON.stringify(state); const r = mod.expirePresence(state, 200, 150); assert.deepStrictEqual(r.expired, ['amy', 'zed']); assert.deepStrictEqual(r.state, { bo: { lastSeen: 100 } }); assert.equal(JSON.stringify(state), before);"),
      ],
      hints: ['Find expired ids first. If none, return the input state.', 'Object.fromEntries with a filtered Object.entries builds the survivor object.'],
      skills: ['immutability', 'data-transformation'],
      explanation:
        'Expiry is pure given now, so the app can run it on a periodic tick with an injected clock. Returning the expired ids lets the UI show "Ben went offline". Returning the same object when nothing changed avoids pointless re-renders on every tick.',
    }),
    codeEx({
      slug: 'set-in',
      title: 'Immutable set at a path',
      prompt: code`
        Export \`setIn(obj, path, value)\`. \`path\` is a non-empty array of keys. Return a new object with \`value\` at \`path\`, copying only the objects along the path. Missing intermediate objects are created as \`{}\`.
        Untouched branches must keep their original references, and the input must not be mutated.
      `,
      starter: 'export function setIn(obj, path, value) {\n  // your code here\n}\n',
      solution: code`
        export function setIn(obj, [key, ...rest], value) {
          const base = obj ?? {};
          if (rest.length === 0) return { ...base, [key]: value };
          return { ...base, [key]: setIn(base[key], rest, value) };
        }
      `,
      tests: [
        t('sets a nested value with sharing', "assert.equal(typeof mod.setIn, 'function', 'export setIn'); const doc = { items: { i3: { title: 'Draft', done: false }, i4: { title: 'x' } }, users: {} }; const next = mod.setIn(doc, ['items', 'i3', 'title'], 'Ship'); assert.equal(next.items.i3.title, 'Ship'); assert.equal(next.items.i3.done, false); assert.equal(next.users, doc.users); assert.equal(next.items.i4, doc.items.i4); assert.notEqual(next.items, doc.items); assert.equal(doc.items.i3.title, 'Draft');"),
        t('creates missing objects', "assert.deepStrictEqual(mod.setIn({}, ['a', 'b', 'c'], 1), { a: { b: { c: 1 } } });"),
        t('top-level key', "const o = { a: 1, b: { z: 1 } }; const n = mod.setIn(o, ['a'], 2); assert.deepStrictEqual(n, { a: 2, b: { z: 1 } }); assert.equal(n.b, o.b);"),
      ],
      hints: ['Recursion: handle the last key, otherwise copy this level and recurse into the child.', 'Use obj ?? {} for missing levels.'],
      skills: ['immutability', 'recursion'],
      explanation:
        'Path copying is the engine behind Redux reducers, Immer and CRDT views: the cost is proportional to the depth of the change, not the size of the document. Keeping sibling references intact is what lets memoized components bail out of re-rendering.',
    }),
    codeEx({
      slug: 'apply-patch',
      title: 'Apply set and delete patches',
      prompt: code`
        Export \`applyPatch(doc, patch)\` where patch is \`{ op: 'set', path, value }\` or \`{ op: 'delete', path }\`. Paths are non-empty key arrays.
        - set: like \`setIn\`, creating missing objects.
        - delete: remove the final key. If any part of the path is missing, return the **same** doc.
        - Unknown ops throw \`Error('unknown op: <op>')\`.
        Copy only along the path and never mutate.
      `,
      starter: 'export function applyPatch(doc, patch) {\n  // your code here\n}\n',
      solution: code`
        function setIn(obj, [key, ...rest], value) {
          const base = obj ?? {};
          if (rest.length === 0) return { ...base, [key]: value };
          return { ...base, [key]: setIn(base[key], rest, value) };
        }
        function deleteIn(obj, [key, ...rest]) {
          if (obj === null || typeof obj !== 'object' || !Object.hasOwn(obj, key)) return obj;
          if (rest.length === 0) {
            const { [key]: _gone, ...others } = obj;
            return others;
          }
          const child = deleteIn(obj[key], rest);
          return child === obj[key] ? obj : { ...obj, [key]: child };
        }
        export function applyPatch(doc, patch) {
          if (patch.op === 'set') return setIn(doc, patch.path, patch.value);
          if (patch.op === 'delete') return deleteIn(doc, patch.path);
          throw new Error('unknown op: ' + patch.op);
        }
      `,
      tests: [
        t('set', "assert.equal(typeof mod.applyPatch, 'function', 'export applyPatch'); const d = { a: { b: 1 }, c: {} }; const n = mod.applyPatch(d, { op: 'set', path: ['a', 'b'], value: 2 }); assert.deepStrictEqual(n, { a: { b: 2 }, c: {} }); assert.equal(n.c, d.c); assert.equal(d.a.b, 1);"),
        t('delete with sharing', "const d = { items: { i1: { t: 'x' }, i2: { t: 'y' } }, meta: {} }; const n = mod.applyPatch(d, { op: 'delete', path: ['items', 'i1'] }); assert.deepStrictEqual(n, { items: { i2: { t: 'y' } }, meta: {} }); assert.equal(n.meta, d.meta); assert.equal(n.items.i2, d.items.i2); assert.ok(d.items.i1, 'input untouched');"),
        t('delete of a missing path returns same doc', "const d = { a: { b: 1 } }; assert.equal(mod.applyPatch(d, { op: 'delete', path: ['a', 'zz'] }), d); assert.equal(mod.applyPatch(d, { op: 'delete', path: ['q', 'r'] }), d);"),
        t('unknown op', "assert.throws(() => mod.applyPatch({}, { op: 'move', path: ['a'] }), { message: 'unknown op: move' });"),
      ],
      hints: ['Write deleteIn recursively, like setIn.', 'If the recursive call returns the same child, return the same parent too.'],
      skills: ['immutability', 'recursion'],
      explanation:
        'Returning the same reference when a delete finds nothing makes patch application idempotent in the reference sense: replaying a delete is free and does not trigger re-renders. That matters for at-least-once delivery, where the same patch may arrive twice.',
    }),
    codeEx({
      slug: 'seq-decision',
      title: 'Classify a message by sequence number',
      prompt: code`
        Export \`classify(lastSeq, seq)\` returning \`'apply'\` when \`seq === lastSeq + 1\`, \`'duplicate'\` when \`seq <= lastSeq\`, and \`'gap'\` when \`seq > lastSeq + 1\`.
        Non-integer \`seq\` values return \`'invalid'\`.
      `,
      starter: 'export function classify(lastSeq, seq) {\n  // your code here\n}\n',
      solution: code`
        export function classify(lastSeq, seq) {
          if (!Number.isInteger(seq)) return 'invalid';
          if (seq <= lastSeq) return 'duplicate';
          if (seq === lastSeq + 1) return 'apply';
          return 'gap';
        }
      `,
      tests: [
        t('three outcomes', "assert.equal(typeof mod.classify, 'function', 'export classify'); assert.equal(mod.classify(4, 5), 'apply'); assert.equal(mod.classify(4, 4), 'duplicate'); assert.equal(mod.classify(4, 1), 'duplicate'); assert.equal(mod.classify(4, 7), 'gap'); assert.equal(mod.classify(0, 1), 'apply');"),
        t('invalid', "assert.equal(mod.classify(1, 2.5), 'invalid'); assert.equal(mod.classify(1, '2'), 'invalid'); assert.equal(mod.classify(1, undefined), 'invalid');"),
        t("from zero, far gaps, and non-numbers", "assert.equal(mod.classify(0, 1), 'apply'); assert.equal(mod.classify(0, 0), 'duplicate'); assert.equal(mod.classify(0, 100), 'gap'); assert.equal(mod.classify(5, -1), 'duplicate'); assert.equal(mod.classify(5, NaN), 'invalid'); assert.equal(mod.classify(5, '6'), 'invalid');"),
      ],
      hints: ['Check validity first, then duplicate, then next, otherwise gap.', "`if (!Number.isInteger(seq)) return 'invalid'; if (seq <= lastSeq) return 'duplicate'; if (seq === lastSeq + 1) return 'apply'; return 'gap';`"],
      explanation:
        'This tiny function is the decision at the heart of ordered delivery. Rejecting non-integers matters because "2" (a string from a sloppy serializer) compared with numbers would silently coerce and could be applied twice.',
    }),
    codeEx({
      slug: 'sequencer',
      title: 'Reorder messages by sequence',
      prompt: code`
        Export \`createSequencer(lastSeq = 0)\` returning \`{ push(msg), pending() }\`. \`push\` takes \`{ seq, ... }\` and returns the array of messages that are now ready, in order: the message itself if it is next, plus any buffered successors.
        Duplicates (already applied, or already buffered) return \`[]\`. \`pending()\` returns the sorted array of buffered seqs.
      `,
      starter: 'export function createSequencer(lastSeq = 0) {\n  // your code here\n}\n',
      solution: code`
        export function createSequencer(lastSeq = 0) {
          let last = lastSeq;
          const buffer = new Map();
          return {
            push(msg) {
              if (msg.seq <= last || buffer.has(msg.seq)) return [];
              buffer.set(msg.seq, msg);
              const ready = [];
              while (buffer.has(last + 1)) {
                last++;
                ready.push(buffer.get(last));
                buffer.delete(last);
              }
              return ready;
            },
            pending() {
              return [...buffer.keys()].sort((a, b) => a - b);
            },
          };
        }
      `,
      tests: [
        t('in-order passes through', "assert.equal(typeof mod.createSequencer, 'function', 'export createSequencer'); const s = mod.createSequencer(); assert.deepStrictEqual(s.push({ seq: 1, v: 'a' }), [{ seq: 1, v: 'a' }]); assert.deepStrictEqual(s.push({ seq: 2, v: 'b' }), [{ seq: 2, v: 'b' }]);"),
        t('buffers gaps and drains', "const s = mod.createSequencer(10); assert.deepStrictEqual(s.push({ seq: 13 }), []); assert.deepStrictEqual(s.push({ seq: 12 }), []); assert.deepStrictEqual(s.pending(), [12, 13]); assert.deepStrictEqual(s.push({ seq: 11 }).map((m) => m.seq), [11, 12, 13]); assert.deepStrictEqual(s.pending(), []);"),
        t('drops duplicates', "const s = mod.createSequencer(); s.push({ seq: 1 }); s.push({ seq: 3 }); assert.deepStrictEqual(s.push({ seq: 1 }), []); assert.deepStrictEqual(s.push({ seq: 3 }), []); assert.deepStrictEqual(s.pending(), [3]);"),
      ],
      hints: ['Keep last and a Map buffer in the closure.', 'After inserting, loop while the buffer has last + 1.'],
      skills: ['realtime-ordering'],
      explanation:
        'The same algorithm is used by TCP: hold out-of-order segments and release them as soon as the gap closes. The output is guaranteed to be gap-free and duplicate-free, so everything downstream (patch application, UI) can assume perfect ordering.',
    }),
    codeEx({
      slug: 'reconcile-optimistic',
      title: 'Reconcile optimistic updates',
      prompt: code`
        The client applies its own edits immediately (optimistically) and keeps them in a \`pending\` list until the server acknowledges them. Export \`visibleState(confirmed, pending, apply)\` returning the state the user should see: \`confirmed\` with every pending op applied in order via \`apply(state, op)\`.
        Also export \`acknowledge(pending, ackId)\`, which returns a new pending array without the op whose \`id === ackId\`, or the same array if no op has that id.
      `,
      starter: 'export function visibleState(confirmed, pending, apply) {\n  // your code here\n}\n\nexport function acknowledge(pending, ackId) {\n  // your code here\n}\n',
      solution: code`
        export function visibleState(confirmed, pending, apply) {
          return pending.reduce((state, op) => apply(state, op), confirmed);
        }
        export function acknowledge(pending, ackId) {
          return pending.some((op) => op.id === ackId) ? pending.filter((op) => op.id !== ackId) : pending;
        }
      `,
      tests: [
        t('applies pending ops on top', "assert.equal(typeof mod.visibleState, 'function', 'export visibleState'); const apply = (s, op) => ({ ...s, count: s.count + op.delta }); const confirmed = { count: 10 }; const pending = [{ id: 'a', delta: 1 }, { id: 'b', delta: 5 }]; assert.deepStrictEqual(mod.visibleState(confirmed, pending, apply), { count: 16 }); assert.deepStrictEqual(confirmed, { count: 10 });"),
        t('acknowledge removes by id', "assert.equal(typeof mod.acknowledge, 'function', 'export acknowledge'); const pending = [{ id: 'a' }, { id: 'b' }]; assert.deepStrictEqual(mod.acknowledge(pending, 'a'), [{ id: 'b' }]); assert.equal(mod.acknowledge(pending, 'zz'), pending); assert.equal(pending.length, 2);"),
        t('no pending ops shows confirmed', "const c = { n: 1 }; assert.equal(mod.visibleState(c, [], () => { throw new Error('not called'); }), c);"),
      ],
      hints: ['visibleState is a reduce over pending starting from confirmed.', 'acknowledge filters, but only when the id is actually present.'],
      skills: ['immutability', 'reducers'],
      explanation:
        'Separating confirmed state from pending ops is how collaborative apps feel instant yet stay correct: when the server confirms (or rejects) an op, you update the two inputs and recompute the view. Because nothing is mutated, rolling back a rejected op is just dropping it from pending.',
    }),
    codeEx({
      slug: 'sync-client-challenge',
      title: 'Challenge: an ordered, immutable sync client',
      difficulty: 3,
      prompt: code`
        Export \`createSyncClient(initialDoc, { lastSeq = 0, maxBuffered = 3 } = {})\` returning:
        - \`receive({ seq, patch })\`: patches are \`{ op: 'set' | 'delete', path, value? }\` as in \`applyPatch\`. Apply strictly in seq order: drop duplicates, buffer gaps, and drain the buffer when the gap fills. Patches are applied immutably with structural sharing.
          If buffering a message would make **more than** \`maxBuffered\` messages wait, clear the buffer and set \`needsResync\` to true. While \`needsResync\` is true, \`receive\` ignores everything.
          Return \`'applied' | 'duplicate' | 'buffered' | 'resync' | 'ignored'\`: 'applied' when the message (and possibly buffered ones) was applied, and 'resync' for the message that triggered the resync.
        - \`resync(doc, seq)\`: replace the document, set lastSeq to \`seq\`, clear the buffer and \`needsResync\`.
        - getters \`doc\`, \`lastSeq\`, \`needsResync\`.
      `,
      starter: 'export function createSyncClient(initialDoc, { lastSeq = 0, maxBuffered = 3 } = {}) {\n  // your code here\n}\n',
      solution: code`
        function setIn(obj, [key, ...rest], value) {
          const base = obj ?? {};
          if (rest.length === 0) return { ...base, [key]: value };
          return { ...base, [key]: setIn(base[key], rest, value) };
        }
        function deleteIn(obj, [key, ...rest]) {
          if (obj === null || typeof obj !== 'object' || !Object.hasOwn(obj, key)) return obj;
          if (rest.length === 0) {
            const { [key]: _gone, ...others } = obj;
            return others;
          }
          const child = deleteIn(obj[key], rest);
          return child === obj[key] ? obj : { ...obj, [key]: child };
        }
        function applyPatch(doc, patch) {
          if (patch.op === 'set') return setIn(doc, patch.path, patch.value);
          if (patch.op === 'delete') return deleteIn(doc, patch.path);
          throw new Error('unknown op: ' + patch.op);
        }
        export function createSyncClient(initialDoc, { lastSeq = 0, maxBuffered = 3 } = {}) {
          let doc = initialDoc;
          let last = lastSeq;
          let needsResync = false;
          const buffer = new Map();
          return {
            receive(msg) {
              if (needsResync) return 'ignored';
              if (msg.seq <= last || buffer.has(msg.seq)) return 'duplicate';
              if (msg.seq > last + 1) {
                if (buffer.size + 1 > maxBuffered) {
                  buffer.clear();
                  needsResync = true;
                  return 'resync';
                }
                buffer.set(msg.seq, msg);
                return 'buffered';
              }
              buffer.set(msg.seq, msg);
              while (buffer.has(last + 1)) {
                last++;
                doc = applyPatch(doc, buffer.get(last).patch);
                buffer.delete(last);
              }
              return 'applied';
            },
            resync(newDoc, seq) {
              doc = newDoc;
              last = seq;
              buffer.clear();
              needsResync = false;
            },
            get doc() {
              return doc;
            },
            get lastSeq() {
              return last;
            },
            get needsResync() {
              return needsResync;
            },
          };
        }
      `,
      tests: [
        t('applies in order with sharing', "assert.equal(typeof mod.createSyncClient, 'function', 'export createSyncClient'); const d0 = { items: {}, meta: { v: 1 } }; const c = mod.createSyncClient(d0); assert.equal(c.receive({ seq: 1, patch: { op: 'set', path: ['items', 'a'], value: { t: 'x' } } }), 'applied'); assert.deepStrictEqual(c.doc, { items: { a: { t: 'x' } }, meta: { v: 1 } }); assert.equal(c.doc.meta, d0.meta); assert.deepStrictEqual(d0.items, {}); assert.equal(c.lastSeq, 1);"),
        t('buffers, drops duplicates, drains', "const c = mod.createSyncClient({}); assert.equal(c.receive({ seq: 2, patch: { op: 'set', path: ['b'], value: 2 } }), 'buffered'); assert.equal(c.receive({ seq: 2, patch: { op: 'set', path: ['b'], value: 99 } }), 'duplicate'); assert.deepStrictEqual(c.doc, {}); assert.equal(c.receive({ seq: 1, patch: { op: 'set', path: ['a'], value: 1 } }), 'applied'); assert.deepStrictEqual(c.doc, { a: 1, b: 2 }); assert.equal(c.lastSeq, 2); assert.equal(c.receive({ seq: 1, patch: { op: 'delete', path: ['a'] } }), 'duplicate'); assert.deepStrictEqual(c.doc, { a: 1, b: 2 });"),
        t('order matters for set then delete', "const c = mod.createSyncClient({}); c.receive({ seq: 2, patch: { op: 'delete', path: ['k'] } }); c.receive({ seq: 1, patch: { op: 'set', path: ['k'], value: 'v' } }); assert.deepStrictEqual(c.doc, {});"),
        t('too many gaps trigger resync', "const c = mod.createSyncClient({ a: 1 }, { maxBuffered: 2 }); assert.equal(c.receive({ seq: 3, patch: { op: 'set', path: ['x'], value: 1 } }), 'buffered'); assert.equal(c.receive({ seq: 4, patch: { op: 'set', path: ['x'], value: 2 } }), 'buffered'); assert.equal(c.receive({ seq: 5, patch: { op: 'set', path: ['x'], value: 3 } }), 'resync'); assert.equal(c.needsResync, true); assert.equal(c.receive({ seq: 1, patch: { op: 'set', path: ['y'], value: 1 } }), 'ignored'); assert.deepStrictEqual(c.doc, { a: 1 });"),
        t('resync replaces state and resumes', "const c = mod.createSyncClient({}, { maxBuffered: 1 }); c.receive({ seq: 5, patch: { op: 'set', path: ['q'], value: 1 } }); c.receive({ seq: 6, patch: { op: 'set', path: ['q'], value: 2 } }); assert.equal(c.needsResync, true); c.resync({ server: true }, 10); assert.equal(c.needsResync, false); assert.equal(c.lastSeq, 10); assert.equal(c.receive({ seq: 11, patch: { op: 'set', path: ['n'], value: 1 } }), 'applied'); assert.deepStrictEqual(c.doc, { server: true, n: 1 });"),
      ],
      hints: [
        'Combine the sequencer (last + Map buffer) with applyPatch from earlier in this lesson.',
        'Check the resync limit only for gap messages: if buffer.size + 1 > maxBuffered, clear the buffer and flag.',
        'Apply buffered patches inside the drain loop, so doc is replaced with a new object each time.',
      ],
      skills: ['realtime-ordering', 'immutability'],
      explanation:
        "This is the receive side of a collaborative app or live dashboard: ordered, deduplicated, immutable, and with a bounded buffer. The bounded buffer is the part beginners skip. A client that lost messages during a reconnect may never see the gap fill, and buffering forever leaks memory and leaves a stale UI. Falling back to a full snapshot (resync) is the escape hatch real systems use, such as Firebase, Phoenix LiveView and many trading feeds.",
    }),
    codeEx({
      slug: 'ordered-presence',
      title: 'Presence with per-user versions',
      reviewOf: `${C}/state-sync/sync-client-challenge`,
      prompt: code`
        Presence updates come from many independent users, so there is no single global seq. Instead each update carries the user's own counter. Export \`applyPresenceUpdates(state, updates)\`. \`state\` maps user id to \`{ status, ver }\`. Each update is \`{ id, status, ver }\`.
        Process updates in array order:
        - Apply an update only if \`ver\` is greater than the stored ver for that user (or the user is unknown). Older or equal versions are stale and ignored, because a late message must not overwrite a newer status.
        - \`status: 'offline'\` with a newer ver removes the user, but remember the ver in a separate \`tombstones\` object so a delayed older \`'online'\` cannot resurrect them.
        Return \`{ state, tombstones, ignored }\`, where \`ignored\` counts the stale updates. Accept an optional third argument \`tombstones\` (default \`{}\`). Never mutate any input.
      `,
      starter: 'export function applyPresenceUpdates(state, updates, tombstones = {}) {\n  // your code here\n}\n',
      solution: code`
        export function applyPresenceUpdates(state, updates, tombstones = {}) {
          let s = state;
          let tomb = tombstones;
          let ignored = 0;
          for (const u of updates) {
            const known = Object.hasOwn(s, u.id) ? s[u.id].ver : Object.hasOwn(tomb, u.id) ? tomb[u.id] : -Infinity;
            if (!(u.ver > known)) {
              ignored++;
              continue;
            }
            if (u.status === 'offline') {
              const { [u.id]: _gone, ...rest } = s;
              s = rest;
              tomb = { ...tomb, [u.id]: u.ver };
            } else {
              s = { ...s, [u.id]: { status: u.status, ver: u.ver } };
              if (Object.hasOwn(tomb, u.id)) {
                const { [u.id]: _old, ...restTomb } = tomb;
                tomb = restTomb;
              }
            }
          }
          return { state: s, tombstones: tomb, ignored };
        }
      `,
      tests: [
        t('newer wins, stale ignored', "assert.equal(typeof mod.applyPresenceUpdates, 'function', 'export applyPresenceUpdates'); const r = mod.applyPresenceUpdates({}, [{ id: 'a', status: 'online', ver: 1 }, { id: 'a', status: 'away', ver: 3 }, { id: 'a', status: 'online', ver: 2 }]); assert.deepStrictEqual(r.state, { a: { status: 'away', ver: 3 } }); assert.equal(r.ignored, 1);"),
        t('offline leaves a tombstone that blocks resurrection', "const r = mod.applyPresenceUpdates({ b: { status: 'online', ver: 4 } }, [{ id: 'b', status: 'offline', ver: 5 }, { id: 'b', status: 'online', ver: 4 }]); assert.deepStrictEqual(r.state, {}); assert.deepStrictEqual(r.tombstones, { b: 5 }); assert.equal(r.ignored, 1); const r2 = mod.applyPresenceUpdates(r.state, [{ id: 'b', status: 'online', ver: 6 }], r.tombstones); assert.deepStrictEqual(r2.state, { b: { status: 'online', ver: 6 } }); assert.deepStrictEqual(r2.tombstones, {});"),
        t('inputs untouched', "const s = { a: { status: 'online', ver: 1 } }; const tomb = { z: 2 }; mod.applyPresenceUpdates(s, [{ id: 'a', status: 'offline', ver: 2 }, { id: 'z', status: 'online', ver: 3 }], tomb); assert.deepStrictEqual(s, { a: { status: 'online', ver: 1 } }); assert.deepStrictEqual(tomb, { z: 2 });"),
      ],
      hints: ['The known version comes from state, otherwise tombstones, otherwise -Infinity.', 'Removing a user means adding a tombstone. Re-adding a user removes its tombstone.'],
      skills: ['realtime-ordering', 'immutability'],
      explanation:
        'This review keeps the ordering idea (never let an older message override newer state) but switches from a global gap-buffering sequence to per-entity versions with last-writer-wins. Tombstones are the classic subtlety: without them, a delete followed by a delayed older update brings the entry back to life, which is a bug familiar from CRDTs and distributed caches.',
    }),
  ]
);

export default module_('realtime-client', 'Real-Time Client Logic', [resilience, stateSync]);
