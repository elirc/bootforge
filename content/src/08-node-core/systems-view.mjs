import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';

// ---------- Lesson: systems-view ----------
// Final lesson: the event loop and throughput, backpressure, and worker pools.
// The loop, streams, processes, and pools here are SIMULATED with counters,
// arrays, and injected promises; no real timers, sockets, or child processes.

const CHALLENGE = 'node-core/node-patterns/systems-view/bounded-pool-challenge';
const SD = 'system-design';

export default lesson(
  'systems-view',
  'Systems view: Node.js core at scale',
  `
## One thread, many requests

A Node.js process runs your JavaScript on **one thread**. In *Callbacks, Promises, and Scheduling* you saw the event loop take one task at a time, run it to completion, then pick the next. That design handles thousands of concurrent connections well when each request mostly *waits* (on a database, a disk, another service), because waiting costs no CPU. It also sets a hard limit you can calculate.

### Throughput is arithmetic

If each request needs **5 ms of CPU** on the main thread, one process can finish at most 1000 / 5 = **200 requests per second**, however fast the network is. Need 900 req/s? You need more processes: Node's \`cluster\` module or several containers behind a load balancer. That is *horizontal scaling*. Because each process has its own memory, anything kept in a module-level variable (a session map, a cache) is **per process**. Two requests from one user can land on different processes and see different data. That is why scaled services keep shared state in a database or cache server and keep the process itself *stateless*.

### Backpressure is memory safety

In *Streams: Chunks and Backpressure* you learned that \`write()\` returns \`false\` when the buffer passes its \`highWaterMark\`, and that a well-behaved producer waits for \`'drain'\`. At system scale this decides whether a fast producer (an upload, a database export) and a slow consumer (a disk, a remote API) can run for hours, or whether memory grows until the process is killed. Your \`bufferedWriter\` and \`chunkBuffer\` exercises were small versions of this.

### Worker pools cap concurrency

Your \`mapConcurrency\` challenge in *Callbacks, Promises, and Scheduling* was a worker pool: at most N tasks in flight. Production adds a **bounded queue**: when the pool and its queue are both full, new work is *rejected immediately* (load shedding) instead of piling up. A fast "try again later" beats a timeout after 30 seconds.

### Worked example: why one slow task hurts everyone

~~~js
// a SIMULATED single-threaded loop: each task runs to completion
const tasks = [{ name: 'req-1', ms: 5 }, { name: 'resize', ms: 400 }, { name: 'req-2', ms: 5 }];
let clock = 0;
for (const t of tasks) {
  const waited = clock;       // 1. a task starts only when the previous one finishes
  clock += t.ms;              // 2. CPU time advances the shared clock
  console.log(t.name, 'waited', waited, 'ms');
}
// req-1 waited 0 ms, resize waited 5 ms, req-2 waited 405 ms
~~~

Line 1 is the key: nothing can interrupt a running task. A 400 ms synchronous image resize makes \`req-2\`, a trivial request, wait 405 ms. Real servers fix this by moving CPU-heavy work off the main thread (\`worker_threads\` or a separate service) or by splitting it into slices that yield to the loop.

Everything in this lesson is simulated with plain counters and arrays so it runs deterministically. The arithmetic and the control logic are what real Node services do.

### Common mistakes

- **Synchronous CPU work in a request handler** (\`JSON.parse\` of a 50 MB body, crypto hashing in a loop, image processing). It blocks every other request on that process.
- **Ignoring \`write()\`'s return value.** It works in tests with small data and runs out of memory in production.
- **Unbounded \`Promise.all\` over user-sized input.** It fires 50,000 database queries at once. Use a pool.
- **Per-process state behind a load balancer.** In-memory sessions or rate-limit counters split across processes and disagree.
`,
  [
    quiz({
      slug: 'quiz-blocking-loop',
      title: 'One slow handler',
      prompt:
        'A Node server handles `/report` by running a synchronous loop that takes 2 seconds of CPU. While one `/report` request runs, what happens to a `/health` request on the same process?',
      options: [
        'It runs in parallel on another thread automatically, since Node has a worker pool',
        'It waits until the 2-second loop ends; the event loop cannot interrupt it',
        'Node pauses the loop to answer it, then resumes',
        'It fails immediately with 503',
      ],
      answer: 1,
      skills: [SD, 'async-control-flow'],
      hints: ['Your JavaScript runs on one thread, and each task runs to completion.'],
      explanation:
        'The event loop starts the next task only when the current one returns. A 2-second synchronous loop freezes every request on that process, health checks included, so the load balancer may even mark the instance dead. CPU-heavy work belongs in worker threads, another service, or small slices that yield.',
    }),
    quiz({
      slug: 'quiz-throughput-math',
      title: 'Requests per second per process',
      prompt:
        'Each request needs 4 ms of main-thread CPU. Ignoring everything else, what is the most requests per second one Node process can serve?',
      options: ['4', '250', '400', '4,000'],
      answer: 1,
      skills: [SD, 'capacity-estimation'],
      hints: ['How many 4 ms slices fit in 1000 ms?'],
      explanation:
        '1000 ms / 4 ms = 250 requests per second. Waiting on I/O does not count against this budget, but CPU time does. To serve more, add processes (horizontal scaling) or reduce the CPU per request, for example by caching an expensive computation.',
    }),
    quiz({
      slug: 'quiz-ignore-backpressure',
      title: 'Ignoring write() === false',
      difficulty: 2,
      prompt:
        'A service streams a database export to a slow remote API. The code calls `out.write(chunk)` in a loop and ignores the return value. The database produces 50 MB/s and the API accepts 5 MB/s. What happens over a 10-minute export?',
      options: [
        'Node slows the database down automatically',
        'Chunks that do not fit are silently dropped',
        'Unsent data piles up in memory, about 45 MB a second, until it runs out',
        'write() throws an error once the highWaterMark is reached, which ends the export',
      ],
      answer: 2,
      skills: [SD, 'reliability'],
      hints: ['`write()` returning false is advice, not enforcement.'],
      explanation:
        'Writable streams keep buffering when you ignore `false`. They never drop data or throw. At 45 MB/s of surplus the buffer grows by gigabytes within minutes and the process is killed. Respecting backpressure (pausing until `drain`, or using `pipeline`) makes the fast side wait for the slow side, so memory stays flat.',
    }),
    quiz({
      slug: 'quiz-per-process-state',
      title: 'State behind a load balancer',
      difficulty: 2,
      prompt:
        'A login service stores sessions in a module-level `Map`. It is scaled to 4 processes behind a round-robin load balancer. What do users experience?',
      options: [
        'Nothing changes: Node shares module variables across processes',
        'Requests that land on a process without their session look logged out, apparently at random',
        'Sessions are copied to all processes on each write',
        'The load balancer refuses to start',
      ],
      answer: 1,
      skills: [SD, 'scalability'],
      hints: ['Each process has its own memory, and so its own Map.'],
      explanation:
        'Each process has a separate heap, so a session created on process 1 does not exist on processes 2–4. With round robin, about 3 of every 4 requests miss it. The fix is to keep processes stateless by moving sessions to a shared store (a database or cache server) or to signed tokens. Sticky sessions only hide the problem until a process restarts.',
    }),
    outputEx({
      slug: 'output-bounded-buffer',
      title: 'When does write() say false?',
      code: code`
        function createSink(highWaterMark) {
          const buffer = [];
          return {
            write(chunk) {
              buffer.push(chunk); // always buffered, like a real Writable
              return buffer.length < highWaterMark;
            },
            consumeOne: () => buffer.shift(),
            size: () => buffer.length,
          };
        }

        const sink = createSink(3);
        for (const c of ['a', 'b', 'c', 'd']) console.log(c, sink.write(c));
        sink.consumeOne();
        sink.consumeOne();
        console.log('size', sink.size());
      `,
      skills: [SD, 'reliability'],
      hints: ['After pushing "c" the length is 3, which is not < 3.'],
      explanation:
        'The first two writes leave the buffer below the mark, so they return true. Writing "c" fills it to 3, so `write` returns false: a request to pause. A producer that ignores this writes "d" anyway and the buffer reaches 4, which shows that the data is still kept. After the consumer takes two chunks, 2 remain.',
    }),
    outputEx({
      slug: 'output-loop-blocked',
      title: 'Waiting behind a slow task',
      code: code`
        // SIMULATED single-threaded loop: each task runs to completion
        const tasks = [
          { name: 'req-1', ms: 5 },
          { name: 'resize-image', ms: 400 },
          { name: 'req-2', ms: 5 },
          { name: 'req-3', ms: 5 },
        ];
        let clock = 0;
        for (const t of tasks) {
          const waited = clock;
          clock += t.ms;
          console.log(t.name + ' waited ' + waited + 'ms');
        }
        console.log('total ' + clock + 'ms');
      `,
      skills: [SD, 'async-control-flow'],
      hints: ['Each task waits for the sum of every task before it.'],
      explanation:
        'Tasks run one after another, so each waits for all earlier CPU time: 0, 5, 405, and 410 ms. The two quick requests after the image resize each wait about 400 ms for 5 ms of work. This is head-of-line blocking, the reason CPU-heavy work is moved off the event loop.',
    }),
    fnEx({
      slug: 'max-throughput',
      title: 'Max throughput of a cluster',
      skills: [SD, 'capacity-estimation'],
      prompt: code`
        Export \`maxThroughput(cpuMsPerRequest, processes)\`: one process completes at most \`Math.floor(1000 / cpuMsPerRequest)\` requests per second, and the cluster has \`processes\` of them. Return the whole-cluster requests per second.
      `,
      fn: 'maxThroughput',
      cases: [
        { args: [5, 1], expect: 200 },
        { args: [5, 4], expect: 800 },
        { args: [3, 2], expect: 666 },
        { args: [0.5, 1], expect: 2000 },
      ],
      starter: 'export function maxThroughput(cpuMsPerRequest, processes) {\n  // your code here\n}\n',
      solution: code`
        export function maxThroughput(cpuMsPerRequest, processes) {
          return Math.floor(1000 / cpuMsPerRequest) * processes;
        }
      `,
      hints: ['Floor the per-process number first: a process cannot finish a third of a request.'],
      explanation:
        'Back-of-envelope capacity starts here: CPU time per request sets a ceiling per process, and processes multiply it. Flooring per process before multiplying is the honest direction, since each process completes only whole requests. Real capacity is lower still, because garbage collection and I/O callbacks also use CPU, which is why the next exercise plans for headroom.',
    }),
    fnEx({
      slug: 'processes-needed',
      title: 'How many processes?',
      skills: [SD, 'capacity-estimation'],
      prompt: code`
        Plan capacity with headroom. Export \`processesNeeded(targetRps, cpuMsPerRequest, maxUtilizationPct)\`. A process at 100% CPU serves \`1000 / cpuMsPerRequest\` req/s, but you plan to run each at most \`maxUtilizationPct\` percent busy. Return the smallest whole number of processes that handles \`targetRps\`, computed as \`Math.ceil(targetRps * cpuMsPerRequest * 100 / (1000 * maxUtilizationPct))\`.
      `,
      fn: 'processesNeeded',
      cases: [
        { args: [900, 5, 60], expect: 8 },
        { args: [1000, 2, 50], expect: 4 },
        { args: [10, 50, 100], expect: 1 },
        { args: [0, 5, 60], expect: 0 },
        { args: [3000, 1, 75], expect: 4 },
      ],
      starter: 'export function processesNeeded(targetRps, cpuMsPerRequest, maxUtilizationPct) {\n  // your code here\n}\n',
      solution: code`
        export function processesNeeded(targetRps, cpuMsPerRequest, maxUtilizationPct) {
          return Math.ceil((targetRps * cpuMsPerRequest * 100) / (1000 * maxUtilizationPct));
        }
      `,
      hints: ['Total CPU-ms needed per second is `targetRps * cpuMs`. Each process offers `1000 * pct / 100` of them.', 'Round up: 7.5 processes means 8.'],
      explanation:
        'Running every process at 100% leaves no room for traffic spikes, garbage collection, or a process restarting, so teams plan for 50–70%. At 900 req/s × 5 ms = 4,500 CPU-ms per second, and each process offers 600 at 60%, giving 7.5, so 8 processes. Rounding up is not optional, because half a process does not exist.',
    }),
    codeEx({
      slug: 'bounded-buffer',
      title: 'A writable buffer with drain',
      skills: [SD, 'event-driven'],
      prompt: code`
        Simulate the buffering half of a Writable stream. Export \`createBuffer(highWaterMark)\` returning \`{ write(chunk), read(), size(), onDrain(fn) }\`:

        - \`write(chunk)\` always appends and returns \`size() < highWaterMark\`.
        - \`read()\` removes and returns the oldest chunk (\`undefined\` if empty).
        - \`onDrain(fn)\` registers a listener (several are allowed).
        - Like Node's \`'drain'\` event: once a \`write\` has returned \`false\`, the **next time the buffer becomes empty** through \`read()\`, call every drain listener once. Then wait for another \`false\` before draining again.
      `,
      starter: 'export function createBuffer(highWaterMark) {\n  // your code here\n}\n',
      solution: code`
        export function createBuffer(highWaterMark) {
          const chunks = [];
          const listeners = [];
          let needDrain = false;
          return {
            size: () => chunks.length,
            onDrain(fn) { listeners.push(fn); },
            write(chunk) {
              chunks.push(chunk);
              const ok = chunks.length < highWaterMark;
              if (!ok) needDrain = true;
              return ok;
            },
            read() {
              const chunk = chunks.shift();
              if (needDrain && chunks.length === 0) {
                needDrain = false;
                for (const fn of listeners) fn();
              }
              return chunk;
            },
          };
        }
      `,
      tests: [
        { name: 'exports createBuffer', code: "assert.equal(typeof mod.createBuffer, 'function', 'export createBuffer');" },
        { name: 'write returns false at the mark but still buffers', code: "const b = mod.createBuffer(2); assert.equal(b.write('a'), true); assert.equal(b.write('b'), false); assert.equal(b.write('c'), false); assert.equal(b.size(), 3);" },
        { name: 'read is FIFO', code: "const b = mod.createBuffer(5); b.write(1); b.write(2); assert.equal(b.read(), 1); assert.equal(b.read(), 2); assert.equal(b.read(), undefined);" },
        {
          name: 'drain fires once when emptied after a false write',
          code: `
            const b = mod.createBuffer(2); let drains = 0; b.onDrain(() => drains++);
            b.write('a'); b.write('b');
            b.read(); assert.equal(drains, 0, 'not empty yet');
            b.read(); assert.equal(drains, 1);
            b.write('c'); b.read(); assert.equal(drains, 1, 'no false since last drain');
          `,
        },
        { name: 'no drain if write never returned false', code: "const b = mod.createBuffer(3); let d = 0; b.onDrain(() => d++); b.write('a'); b.read(); assert.equal(d, 0);" },
        { name: 'all listeners are called', code: "const b = mod.createBuffer(1); const seen = []; b.onDrain(() => seen.push('x')); b.onDrain(() => seen.push('y')); b.write(1); b.read(); assert.deepEqual(seen, ['x', 'y']);" },
      ],
      hints: [
        'Keep a `needDrain` flag: set it when write returns false, and clear it when you fire drain.',
        'Check for drain in `read()` after removing the chunk.',
      ],
      explanation:
        'This is the contract every Node producer relies on: `false` means "stop for now", and `drain` means "the backlog is gone, resume". The flag makes drain fire once per pause rather than on every empty read, which matches Node. It is an event emitter from *Events and EventEmitter* wired to a queue from *Streams*, and it is how a fast database export and a slow disk cooperate.',
    }),
    fnEx({
      slug: 'simulate-backpressure',
      title: 'Backpressure keeps memory flat',
      skills: [SD, 'reliability'],
      prompt: code`
        Simulate a producer and a consumer in discrete ticks. Export \`simulate(totalChunks, consumePerTick, highWaterMark)\` returning \`{ ticks, maxBuffered }\`. Each tick:
        1. **Producer:** while chunks remain to produce and \`buffered < highWaterMark\`, add one chunk to the buffer.
        2. Record \`maxBuffered\` (the largest buffer size seen after a producer step).
        3. **Consumer:** remove \`Math.min(consumePerTick, buffered)\` chunks.

        Stop when everything has been produced and the buffer is empty. \`ticks\` counts the ticks run (0 if \`totalChunks\` is 0).
      `,
      fn: 'simulate',
      cases: [
        { args: [10, 2, 4], expect: { ticks: 5, maxBuffered: 4 } },
        { args: [10, 2, 100], expect: { ticks: 5, maxBuffered: 10 } },
        { args: [5, 5, 2], expect: { ticks: 3, maxBuffered: 2 } },
        { args: [7, 3, 3], expect: { ticks: 3, maxBuffered: 3 } },
        { args: [0, 1, 3], expect: { ticks: 0, maxBuffered: 0 } },
      ],
      starter: 'export function simulate(totalChunks, consumePerTick, highWaterMark) {\n  // your code here\n}\n',
      solution: code`
        export function simulate(totalChunks, consumePerTick, highWaterMark) {
          let produced = 0;
          let buffered = 0;
          let ticks = 0;
          let maxBuffered = 0;
          while (produced < totalChunks || buffered > 0) {
            ticks++;
            while (produced < totalChunks && buffered < highWaterMark) {
              produced++;
              buffered++;
            }
            maxBuffered = Math.max(maxBuffered, buffered);
            buffered -= Math.min(consumePerTick, buffered);
          }
          return { ticks, maxBuffered };
        }
      `,
      hints: ['Track `produced`, `buffered`, and `ticks`. Loop while anything is left to produce or consume.'],
      explanation:
        'Compare the first two cases: same data, same consumer, same 5 ticks, but with backpressure the buffer peaks at 4 chunks instead of 10. The slow consumer sets the pace either way, so ignoring backpressure gains no speed, only memory. With real data sizes that is the difference between a flat memory graph and an out-of-memory crash.',
    }),
    fnEx({
      slug: 'round-robin',
      title: 'Round-robin dispatch',
      skills: [SD, 'scalability'],
      prompt: code`
        The Node \`cluster\` primary hands incoming connections to workers in turn. Export \`roundRobin(jobs, workers)\` returning an array of \`workers\` arrays, where job \`i\` goes to worker \`i % workers\`, keeping order.
      `,
      fn: 'roundRobin',
      cases: [
        { args: [['a', 'b', 'c', 'd', 'e'], 2], expect: [['a', 'c', 'e'], ['b', 'd']] },
        { args: [['x'], 3], expect: [['x'], [], []] },
        { args: [[1, 2, 3], 3], expect: [[1], [2], [3]] },
        { args: [[], 2], expect: [[], []] },
      ],
      starter: 'export function roundRobin(jobs, workers) {\n  // your code here\n}\n',
      solution: code`
        export function roundRobin(jobs, workers) {
          const out = Array.from({ length: workers }, () => []);
          jobs.forEach((job, i) => out[i % workers].push(job));
          return out;
        }
      `,
      hints: ["Item i goes to worker i % workers; each worker needs its own array.", 'Create the empty arrays with `Array.from({ length: workers }, () => [])`, not `fill([])`, which shares one array.'],
      explanation:
        'Round robin is the default because it is simple and fair when requests cost about the same. Its weakness shows when they do not: one worker can collect all the slow jobs. The `fill([])` trap is the same reference-sharing bug from Arrays & Objects, where every slot would point to one array.',
    }),
    fnEx({
      slug: 'schedule-jobs',
      title: 'Simulate a worker pool timeline',
      skills: [SD, 'async-control-flow'],
      prompt: code`
        Your \`mapConcurrency\` challenge ran at most N tasks at once. Now predict its timeline. Export \`scheduleJobs(durations, size)\`: a pool of \`size\` workers takes jobs in order. Each job starts on the worker that becomes free **earliest** (lowest index on ties) at the time it becomes free. Return \`{ starts, makespan }\`: each job's start time, and the time the last job finishes (0 for no jobs).
      `,
      fn: 'scheduleJobs',
      cases: [
        { args: [[4, 2, 3, 1], 2], expect: { starts: [0, 0, 2, 4], makespan: 5 } },
        { args: [[5, 5, 5], 1], expect: { starts: [0, 5, 10], makespan: 15 } },
        { args: [[3, 3], 4], expect: { starts: [0, 0], makespan: 3 } },
        { args: [[1, 1, 1, 10, 1], 2], expect: { starts: [0, 0, 1, 1, 2], makespan: 11 } },
        { args: [[], 2], expect: { starts: [], makespan: 0 } },
      ],
      starter: 'export function scheduleJobs(durations, size) {\n  // your code here\n}\n',
      solution: code`
        export function scheduleJobs(durations, size) {
          const freeAt = new Array(size).fill(0);
          const starts = [];
          for (const d of durations) {
            let w = 0;
            for (let i = 1; i < size; i++) if (freeAt[i] < freeAt[w]) w = i;
            starts.push(freeAt[w]);
            freeAt[w] += d;
          }
          return { starts, makespan: durations.length ? Math.max(...freeAt) : 0 };
        }
      `,
      hints: ['Keep `freeAt[i]`, the time worker i finishes its current job.', 'For each job pick the smallest `freeAt` (strictly-less keeps the lowest index), start there, and add the duration.'],
      explanation:
        'This is the pool from Callbacks, Promises, and Scheduling seen as a timeline: a worker that finishes early picks up the next job, so short jobs flow around a long one. The makespan tells you how long a batch takes for a given pool size, which is how you choose `size`: double it and see whether the batch actually gets faster or one long job dominates.',
    }),
    fnEx({
      slug: 'time-slices',
      title: 'Slice CPU work to keep the loop responsive',
      skills: [SD, 'async-control-flow'],
      prompt: code`
        A long job is a list of small task costs (ms). To keep the event loop responsive, run them in slices and yield between slices. Export \`timeSlices(costs, budgetMs)\`: group consecutive costs into slices whose total is \`<= budgetMs\`, starting a new slice whenever the next task would exceed the budget. A single task larger than the budget sits in a slice of its own. Return the array of slices.
      `,
      fn: 'timeSlices',
      cases: [
        { args: [[3, 4, 2, 6, 1], 8], expect: [[3, 4], [2, 6], [1]] },
        { args: [[10, 2], 5], expect: [[10], [2]] },
        { args: [[2, 2, 2, 2], 4], expect: [[2, 2], [2, 2]] },
        { args: [[1, 9, 1], 5], expect: [[1], [9], [1]] },
        { args: [[], 5], expect: [] },
      ],
      starter: 'export function timeSlices(costs, budgetMs) {\n  // your code here\n}\n',
      solution: code`
        export function timeSlices(costs, budgetMs) {
          const slices = [];
          let current = [];
          let total = 0;
          for (const c of costs) {
            if (current.length > 0 && total + c > budgetMs) {
              slices.push(current);
              current = [];
              total = 0;
            }
            current.push(c);
            total += c;
          }
          if (current.length > 0) slices.push(current);
          return slices;
        }
      `,
      hints: ['Close the current slice before adding a task that would push it over budget, unless the slice is empty.', 'Do not forget the last slice after the loop.'],
      explanation:
        'Between slices a real implementation yields with `await new Promise(setImmediate)`, letting waiting requests run. The budget bounds how long any request can be stuck behind this job. It is the same chunking idea as *Streams*, applied to CPU time instead of bytes. An oversized task still blocks for its full cost, which is the signal to move it to a worker thread.',
    }),
    fnEx({
      slug: 'lag-stats',
      title: 'Event-loop lag metrics',
      skills: [SD, 'observability'],
      prompt: code`
        Services measure *event-loop lag*: a timer scheduled for time T that runs at T + 30 shows 30 ms of lag, meaning the loop was busy. Export \`lagStats(samples, thresholdMs)\`, where each sample is \`[expectedAt, ranAt]\`. Return \`{ maxLag, avgLag, over }\`: the largest lag, the average lag rounded to the nearest integer, and how many samples had lag **strictly greater** than \`thresholdMs\`. No samples gives all zeros.
      `,
      fn: 'lagStats',
      cases: [
        { args: [[[0, 2], [100, 101], [200, 260], [300, 305]], 50], expect: { maxLag: 60, avgLag: 17, over: 1 } },
        { args: [[[0, 0], [10, 10]], 0], expect: { maxLag: 0, avgLag: 0, over: 0 } },
        { args: [[[0, 120], [50, 250]], 100], expect: { maxLag: 200, avgLag: 160, over: 2 } },
        { args: [[], 10], expect: { maxLag: 0, avgLag: 0, over: 0 } },
      ],
      starter: 'export function lagStats(samples, thresholdMs) {\n  // your code here\n}\n',
      solution: code`
        export function lagStats(samples, thresholdMs) {
          if (samples.length === 0) return { maxLag: 0, avgLag: 0, over: 0 };
          const lags = samples.map(([expected, ran]) => ran - expected);
          const sum = lags.reduce((a, b) => a + b, 0);
          return {
            maxLag: Math.max(...lags),
            avgLag: Math.round(sum / lags.length),
            over: lags.filter((l) => l > thresholdMs).length,
          };
        }
      `,
      hints: ['Map each pair to `ranAt - expectedAt` first.', 'Guard the empty case before dividing.'],
      explanation:
        'Lag is the most direct health signal for a Node process: requests cannot be faster than the loop is free. The average hides spikes, as in the first case, where one 60 ms stall lands among small lags, so dashboards show the maximum (or a high percentile) and alert on the count over a threshold. Node exposes this for real through `perf_hooks.monitorEventLoopDelay`.',
    }),
    codeEx({
      slug: 'graceful-shutdown',
      title: 'Graceful shutdown',
      skills: [SD, 'reliability'],
      prompt: code`
        When a deploy replaces a process, it should stop taking new requests, let in-flight ones finish, then exit. Export \`createShutdown()\` returning \`{ accept(), finish(), begin(), state() }\`:

        - \`accept()\`: if the process is \`'running'\`, count one more in-flight request and return \`true\`; otherwise return \`false\` (the load balancer sends the request elsewhere).
        - \`finish()\`: one in-flight request completed (never go below 0).
        - \`begin()\`: start shutting down (on SIGTERM).
        - \`state()\`: \`'running'\` before \`begin()\`; after it, \`'draining'\` while requests are in flight and \`'stopped'\` once none remain.
      `,
      starter: 'export function createShutdown() {\n  // your code here\n}\n',
      solution: code`
        export function createShutdown() {
          let inFlight = 0;
          let shuttingDown = false;
          return {
            accept() {
              if (shuttingDown) return false;
              inFlight++;
              return true;
            },
            finish() { if (inFlight > 0) inFlight--; },
            begin() { shuttingDown = true; },
            state() {
              if (!shuttingDown) return 'running';
              return inFlight > 0 ? 'draining' : 'stopped';
            },
          };
        }
      `,
      tests: [
        { name: 'exports createShutdown', code: "assert.equal(typeof mod.createShutdown, 'function', 'export createShutdown');" },
        { name: 'accepts while running', code: "const s = mod.createShutdown(); assert.equal(s.state(), 'running'); assert.equal(s.accept(), true); assert.equal(s.state(), 'running');" },
        {
          name: 'drains in-flight requests, then stops',
          code: `
            const s = mod.createShutdown();
            s.accept(); s.accept();
            s.begin();
            assert.equal(s.state(), 'draining');
            assert.equal(s.accept(), false, 'no new work while draining');
            s.finish(); assert.equal(s.state(), 'draining');
            s.finish(); assert.equal(s.state(), 'stopped');
          `,
        },
        { name: 'idle process stops immediately', code: "const s = mod.createShutdown(); s.begin(); assert.equal(s.state(), 'stopped'); assert.equal(s.accept(), false);" },
        { name: 'finish never goes negative', code: "const s = mod.createShutdown(); s.finish(); s.accept(); s.begin(); assert.equal(s.state(), 'draining'); s.finish(); assert.equal(s.state(), 'stopped');" },
        { name: 'rejected requests are not counted', code: "const s = mod.createShutdown(); s.accept(); s.begin(); s.accept(); s.accept(); s.finish(); assert.equal(s.state(), 'stopped');" },
      ],
      hints: ['Two closure variables: an in-flight counter and a shutting-down flag.', 'Derive `state()` from those two instead of storing it.'],
      explanation:
        'Without this, every deploy cuts off requests mid-flight, which users see as random errors several times a day. Refusing new work while finishing old work, triggered by SIGTERM from the process manager or container platform, makes rolling deploys invisible. Deriving the state from the counter and flag means it can never get out of sync with them.',
    }),
    fnEx({
      slug: 'cluster-summary',
      title: 'Aggregate worker metrics',
      skills: [SD, 'observability'],
      prompt: code`
        Each cluster worker reports \`{ pid, requests, errors, busyMs }\` for the last \`windowMs\` milliseconds. Export \`clusterSummary(reports, windowMs)\` returning
        \`{ totalRequests, totalErrors, busiest, utilization }\`:
        - \`busiest\`: the \`pid\` with the highest \`busyMs\` (first on ties; \`null\` if no reports);
        - \`utilization\`: an object mapping each pid to \`Math.round(busyMs * 100 / windowMs)\`.
      `,
      fn: 'clusterSummary',
      cases: [
        {
          args: [[{ pid: 101, requests: 500, errors: 2, busyMs: 450 }, { pid: 102, requests: 480, errors: 0, busyMs: 900 }], 1000],
          expect: { totalRequests: 980, totalErrors: 2, busiest: 102, utilization: { 101: 45, 102: 90 } },
        },
        {
          args: [[{ pid: 7, requests: 10, errors: 1, busyMs: 333 }, { pid: 8, requests: 10, errors: 1, busyMs: 333 }], 1000],
          expect: { totalRequests: 20, totalErrors: 2, busiest: 7, utilization: { 7: 33, 8: 33 } },
        },
        { args: [[], 1000], expect: { totalRequests: 0, totalErrors: 0, busiest: null, utilization: {} } },
      ],
      starter: 'export function clusterSummary(reports, windowMs) {\n  // your code here\n}\n',
      solution: code`
        export function clusterSummary(reports, windowMs) {
          let totalRequests = 0;
          let totalErrors = 0;
          let busiest = null;
          let maxBusy = -1;
          const utilization = {};
          for (const r of reports) {
            totalRequests += r.requests;
            totalErrors += r.errors;
            utilization[r.pid] = Math.round((r.busyMs * 100) / windowMs);
            if (r.busyMs > maxBusy) {
              maxBusy = r.busyMs;
              busiest = r.pid;
            }
          }
          return { totalRequests, totalErrors, busiest, utilization };
        }
      `,
      hints: ['One pass: add the totals, fill the utilization object, and track the max with strictly-greater.'],
      explanation:
        'A cluster total can look healthy while one worker is saturated. In the first case the average utilization is 67%, but process 102 is at 90% and will be first to add latency. Per-worker utilization is what reveals uneven load, often caused by round robin with uneven request costs. The cluster primary collects exactly these reports over IPC.',
    }),
    fnEx({
      slug: 'admit',
      title: 'Admission control trace',
      reviewOf: CHALLENGE,
      skills: [SD, 'rate-limiting'],
      prompt: code`
        Before building a live pool, trace its admission policy. Export \`admit(events, size, maxQueue)\`. \`events\` is a list of \`'arrive'\` and \`'done'\`. Start with 0 running and 0 queued:
        - \`'arrive'\`: if running < \`size\` → running++ and output \`'run'\`; else if queued < \`maxQueue\` → queued++ and output \`'queue'\`; else output \`'reject'\`.
        - \`'done'\`: if running > 0, running--; then if queued > 0, move one queued task to running. Output nothing.

        Return the outputs for arrivals only, in order.
      `,
      fn: 'admit',
      cases: [
        { args: [['arrive', 'arrive', 'arrive', 'arrive'], 2, 1], expect: ['run', 'run', 'queue', 'reject'] },
        { args: [['arrive', 'arrive', 'done', 'arrive', 'arrive'], 1, 1], expect: ['run', 'queue', 'queue', 'reject'] },
        { args: [['arrive', 'done', 'arrive', 'arrive'], 1, 0], expect: ['run', 'run', 'reject'] },
        { args: [['done', 'arrive'], 1, 0], expect: ['run'] },
        { args: [[], 3, 3], expect: [] },
      ],
      starter: 'export function admit(events, size, maxQueue) {\n  // your code here\n}\n',
      solution: code`
        export function admit(events, size, maxQueue) {
          let running = 0;
          let queued = 0;
          const out = [];
          for (const e of events) {
            if (e === 'arrive') {
              if (running < size) { running++; out.push('run'); }
              else if (queued < maxQueue) { queued++; out.push('queue'); }
              else out.push('reject');
            } else {
              if (running > 0) running--;
              if (queued > 0) { queued--; running++; }
            }
          }
          return out;
        }
      `,
      hints: ['Two counters are the whole state.', 'On "done", a queued task takes the freed slot immediately.'],
      explanation:
        'This is load shedding as a pure function: bounded concurrency plus a bounded queue, and an immediate "no" beyond that. In the second case the third arrival queues because the earlier queued task took the freed slot. Tracing the policy on paper is how you check that a pool sheds load instead of letting latency grow without limit. The challenge builds the live version with real promises.',
    }),
    writtenEx({
      slug: 'review-thumbnail-service',
      title: 'Design review: the thumbnail service',
      difficulty: 2,
      format: 'pr-review',
      skills: [SD, 'scalability'],
      prompt: code`
        A team built an image-thumbnail service in Node and wants to scale it to 600 uploads per minute at peak (10 per second). The handler, simplified:

        ~~~js
        const sessions = new Map();           // userId -> session
        app.post('/upload', async (req, res) => {
          if (!sessions.has(req.userId)) return res.status(401).end();
          const body = await readWholeBody(req);           // uploads up to 200 MB
          const sizes = [64, 128, 256, 512, 1024];
          const thumbs = sizes.map((s) => resizeSync(body, s)); // ~120 ms CPU each
          await Promise.all(thumbs.map((t) => storage.put(t)));
          res.json({ ok: true });
        });
        ~~~

        They plan to run it on 4 processes with \`cluster\`. Review the design: the throughput limit (show the arithmetic), the memory risk, the scaling bug, and what happens during a deploy. Propose concrete changes using ideas from this course.
      `,
      starter: 'Throughput math:\n\nRisks found:\n\nProposed design:\n',
      solution: code`
        Throughput math: 5 sizes x 120 ms = 600 ms of synchronous CPU per upload, so one process handles at most about 1.6 uploads/s and every other request on that process (including health checks) waits up to 600 ms behind each upload. 4 processes give about 6.6/s at 100% CPU, below the 10/s target and with no headroom. At a 60% target you need ceil(10 x 600 / 600) = 10 processes' worth of CPU.

        Risks found:
        1. resizeSync blocks the event loop (head-of-line blocking). Move resizing to a worker pool (worker_threads or a separate queue-fed service) with a bounded queue that rejects with 503 + Retry-After when full.
        2. readWholeBody buffers up to 200 MB per request. Ten concurrent uploads can mean 2 GB in one process. Stream the upload with backpressure (pipeline to temporary storage) and enforce a size limit.
        3. sessions is a per-process Map: with 4 cluster workers, about 3 in 4 requests 401 at random. Move sessions to a shared store or use signed tokens so processes are stateless.
        4. Deploys: there is no graceful shutdown, so SIGTERM kills in-flight uploads. Stop accepting, drain in-flight work, then exit, and have the load balancer stop routing on readiness failure.
        5. Promise.all over 5 puts is bounded here, but no timeout or retry policy exists. Add timeouts and classify storage errors.

        Proposed design: the upload handler streams the original to object storage, enqueues a job { uploadId } and returns 202. A worker pool of size equal to the CPU cores processes the queue with backpressure. Watch event-loop lag and per-worker utilization in metrics.
      `,
      rubric: [
        { id: 'cpu-math', label: 'Computes the CPU cost per upload (about 600 ms) and shows that 4 processes cannot reach 10 uploads/s, with or without headroom.' },
        { id: 'loop-blocking', label: 'Explains that synchronous resizing blocks every request on the process and proposes worker threads, slicing, or a job queue with a bounded pool.' },
        { id: 'memory-backpressure', label: 'Flags buffering 200 MB bodies in memory and proposes streaming with backpressure and size limits.' },
        { id: 'stateless', label: 'Identifies the per-process session Map as a bug under cluster and proposes a shared store or tokens.' },
        { id: 'graceful-deploy', label: 'Addresses deploys: graceful shutdown that drains in-flight uploads before exit.' },
      ],
      hints: ['Start with the CPU arithmetic: how many ms of CPU does one upload need?', 'Then ask what is stored in each process\'s memory, and for how long.'],
      explanation:
        'Every risk here maps to a Node core concept: the single-threaded event loop sets a CPU ceiling you can calculate, streams and backpressure bound memory, per-process heaps make in-memory state unsafe once you scale out, and signals and graceful shutdown make deploys safe. System design for a Node service is largely these fundamentals, multiplied.',
    }),
    codeEx({
      slug: 'bounded-pool-challenge',
      title: 'Challenge: a bounded worker pool with load shedding',
      difficulty: 3,
      skills: [SD, 'async-control-flow'],
      prompt: code`
        Extend your \`mapConcurrency\` pool into a long-lived service component. Export \`createPool({ size, maxQueue })\` returning \`{ run(task), stats() }\`:

        - \`run(task)\`: \`task\` is a function returning a promise. \`run\` returns a promise that settles **the same way** the task's promise does (same value or same error).
          - If fewer than \`size\` tasks are running, call \`task()\` **immediately** (synchronously inside \`run\`).
          - Otherwise, if fewer than \`maxQueue\` tasks are waiting, queue it.
          - Otherwise reject at once with an \`Error\` (message \`'pool full'\`, \`code = 'POOL_FULL'\`) and **never call** \`task\`.
        - When a running task settles (fulfils **or** rejects), its slot frees and the oldest queued task starts (FIFO).
        - A task that throws synchronously counts as a rejection, and its slot is freed.
        - \`stats()\` returns \`{ running, queued }\`.
      `,
      starter: 'export function createPool({ size, maxQueue }) {\n  // track running count and a FIFO queue of waiting jobs\n}\n',
      solution: code`
        export function createPool({ size, maxQueue }) {
          let running = 0;
          const queue = [];

          function start(job) {
            running++;
            let p;
            try {
              p = Promise.resolve(job.task());
            } catch (err) {
              p = Promise.reject(err);
            }
            p.then(job.resolve, job.reject).finally(() => {
              running--;
              const next = queue.shift();
              if (next) start(next);
            });
          }

          return {
            stats: () => ({ running, queued: queue.length }),
            run(task) {
              return new Promise((resolve, reject) => {
                const job = { task, resolve, reject };
                if (running < size) start(job);
                else if (queue.length < maxQueue) queue.push(job);
                else {
                  const err = new Error('pool full');
                  err.code = 'POOL_FULL';
                  reject(err);
                }
              });
            },
          };
        }
      `,
      tests: [
        { name: 'exports createPool', code: "assert.equal(typeof mod.createPool, 'function', 'export createPool');" },
        {
          name: 'runs up to size immediately, queues the rest, starts them FIFO',
          code: `
            const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
            const started = []; const gates = {};
            const task = (name) => () => { started.push(name); return new Promise((r) => { gates[name] = r; }); };
            const pool = mod.createPool({ size: 2, maxQueue: 5 });
            const pa = pool.run(task('a')); const pb = pool.run(task('b')); const pc = pool.run(task('c')); const pd = pool.run(task('d'));
            assert.deepEqual(started, ['a', 'b'], 'start up to size synchronously');
            assert.deepEqual(pool.stats(), { running: 2, queued: 2 });
            gates.b('B'); await flush();
            assert.deepEqual(started, ['a', 'b', 'c'], 'oldest queued task takes the freed slot');
            assert.equal(await pb, 'B');
            gates.a('A'); await flush();
            assert.deepEqual(started, ['a', 'b', 'c', 'd']);
            gates.c('C'); gates.d('D');
            assert.deepEqual(await Promise.all([pa, pc, pd]), ['A', 'C', 'D']);
            await flush();
            assert.deepEqual(pool.stats(), { running: 0, queued: 0 });
          `,
        },
        {
          name: 'sheds load with POOL_FULL without calling the task',
          code: `
            const pool = mod.createPool({ size: 1, maxQueue: 1 });
            pool.run(() => new Promise(() => {}));
            pool.run(() => new Promise(() => {}));
            let called = false;
            await assert.rejects(pool.run(() => { called = true; return Promise.resolve(); }), (e) => e.code === 'POOL_FULL' && e.message === 'pool full');
            assert.equal(called, false);
            assert.deepEqual(pool.stats(), { running: 1, queued: 1 });
          `,
        },
        {
          name: 'task rejection propagates and frees the slot',
          code: `
            const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
            const pool = mod.createPool({ size: 1, maxQueue: 1 });
            let fail; const failing = pool.run(() => new Promise((_, rej) => { fail = rej; }));
            let nextStarted = false; const next = pool.run(async () => { nextStarted = true; return 'next'; });
            const boom = new Error('storage down');
            fail(boom);
            await assert.rejects(failing, (e) => e === boom);
            await flush();
            assert.equal(nextStarted, true);
            assert.equal(await next, 'next');
          `,
        },
        {
          name: 'synchronous throw counts as rejection and frees the slot',
          code: `
            const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
            const pool = mod.createPool({ size: 1, maxQueue: 0 });
            await assert.rejects(pool.run(() => { throw new Error('sync'); }), { message: 'sync' });
            await flush();
            assert.deepEqual(pool.stats(), { running: 0, queued: 0 });
            assert.equal(await pool.run(async () => 7), 7);
          `,
        },
        {
          name: 'maxQueue 0 is pure load shedding',
          code: `
            const pool = mod.createPool({ size: 2, maxQueue: 0 });
            pool.run(() => new Promise(() => {})); pool.run(() => new Promise(() => {}));
            await assert.rejects(pool.run(async () => 1), { code: 'POOL_FULL' });
            assert.deepEqual(pool.stats(), { running: 2, queued: 0 });
          `,
        },
      ],
      hints: [
        'Store each queued job as `{ task, resolve, reject }`, captured from the `new Promise` that `run` returns.',
        'A `start(job)` helper increments `running`, calls the task inside `try`, and settles the job\'s promise with `.then(job.resolve, job.reject)`.',
        'In `.finally`, decrement `running` and start `queue.shift()` if there is one, so success and failure both free the slot.',
      ],
      explanation:
        'This is the component behind every production job runner, database connection pool, and outbound HTTP agent: bounded concurrency protects the dependency, a bounded queue absorbs short bursts, and an immediate POOL_FULL rejection protects the service itself, because a fast failure is better than unbounded latency and memory. Starting synchronously avoids an extra tick of delay, freeing slots in `finally` means failures cannot leak capacity, and wrapping the call in `try` handles tasks that throw before returning a promise.',
    }),
  ]
);
