import { lesson, module_, codeEx, quiz, outputEx, flashcard, spotEx, stepsEx, writtenEx, reviewEx, retrieve, code } from '../_lib.mjs';

// Live updates: the real-time part of the archived Events, Queues & Real-Time Apps course (27), merged in place
// here (wave 15, c11). Kept: SSE framing and resume, reconnects and heartbeats, presence and ordering, transport
// choice and fan-out. Dropped: 27's job-queue rebuild (this course owns queues), its emitter and broker rebuilds
// (node-core owns EventEmitter), and the backoff/jitter drills (async-js owns backoff; retrieved here).
// Everything is a deterministic simulation: injected clocks, schedulers and random sources, no sockets or timers.

const C = 'background-jobs/live-updates';
const t = (name, body) => ({ name, code: body });
const SEQ_RANDOM = 'const seqRandom = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };';
const FAKE_SCHED =
  "const makeScheduler = () => { let now = 0; const tasks = []; return { tasks, schedule(delay, fn) { const task = { at: now + delay, delay, fn, cancelled: false }; tasks.push(task); return () => { task.cancelled = true; }; }, runNext() { const live = tasks.filter((x) => !x.cancelled && !x.done).sort((a, b) => a.at - b.at); const task = live[0]; if (!task) return false; now = task.at; task.done = true; task.fn(); return true; }, pending() { return tasks.filter((x) => !x.cancelled && !x.done).map((x) => x.delay); } }; };";
const explain = (spec) => writtenEx({ starter: '', difficulty: 2, tier: 'core', ...spec });

// ---------- Lesson: sse-streams ----------

const sseStreams = lesson(
  'sse-streams',
  'Pushing job progress with Server-Sent Events',
  `
## The job is running: how does the page find out?

A user clicks **Export** and the API answers \`202 Accepted\` with a job id (the foundations module). The export takes a minute. The page wants a progress bar and a "Download" button the moment the job completes. Polling \`GET /jobs/42\` every second works, but most polls return "still running". **Server-Sent Events (SSE)** let the server push each change down one long-lived HTTP response with \`Content-Type: text/event-stream\`. The browser's \`EventSource\` parses the stream, dispatches events, and **reconnects by itself**, sending the last event id it saw so the server can resume.

> No sockets are opened in this lesson: you format and parse the text protocol and simulate requests and responses as plain objects. That text is exactly what goes over the wire.

### The frame format

An event is a block of \`field: value\` lines ending with a **blank line**:

\`\`\`text
id: 42
event: progress
data: {"jobId":"exp-7","done":350,"total":1000}

\`\`\`

- \`data\` can repeat. The client joins multiple data lines with \`\\n\`.
- \`event\` sets the event type (the default is \`message\`).
- \`id\` sets the last event id. The client sends it back as the \`Last-Event-ID\` header when it reconnects.
- \`retry\` tells the client how many milliseconds to wait before reconnecting.
- Lines starting with \`:\` are comments, often sent as keep-alives so proxies do not close an idle stream.

\`\`\`js
function formatSSE({ id, event, data }) {
  let out = '';
  if (id !== undefined) out += 'id: ' + id + '\\n';
  if (event) out += 'event: ' + event + '\\n';
  const text = typeof data === 'string' ? data : JSON.stringify(data);
  for (const line of text.split('\\n')) out += 'data: ' + line + '\\n';
  return out + '\\n';                         // blank line ends the event
}
formatSSE({ id: 7, event: 'note', data: 'line one\\nline two' });
// "id: 7\\nevent: note\\ndata: line one\\ndata: line two\\n\\n"
\`\`\`

Line by line: optional fields are written only when present. Non-string data is JSON-encoded. Multi-line text is split so that **each line gets its own \`data:\` prefix**, because a raw newline inside one data line would end the field early. The final extra \`\\n\` produces the blank line that dispatches the event.

### Resuming without gaps

Because events carry ids, a reconnecting client sends \`Last-Event-ID: 41\` and the server replays everything after 41 from a short log (for job progress, the job's own event history). If the server no longer has 41 (the log was trimmed), it must say so with a **reset** event so the client reloads the job's current state instead of silently missing a step.

### Common mistakes

- Forgetting the blank line, so the client buffers forever and never dispatches anything.
- Writing data containing raw newlines in a single \`data:\` line.
- Parsing chunks as if each one were a whole event. TCP can split a frame anywhere.
- Ignoring \`Last-Event-ID\`, so every reconnect loses the events sent while the client was away.
- Letting a proxy cache or buffer the stream: send \`Cache-Control: no-cache\`.
`,
  [
    quiz({
      slug: 'quiz-blank-line',
      prompt: 'A server writes `data: hello\\n` to an SSE response and then nothing else for a minute. When does the browser fire the message event?',
      options: [
        "Not until a blank line arrives to end the event",
        "Immediately, as soon as the data line itself arrives",
        "After the retry interval",
        "Only when the server finally closes the connection",
      ],
      answer: 0,
      hints: ['What terminates an SSE event?'],
      explanation:
        'SSE events are dispatched when a blank line ends the block. Until then the client keeps accumulating fields, because more data lines may follow. Forgetting the final newline is the classic "my events arrive one late" bug.',
    }),
    quiz({
      slug: 'quiz-last-event-id',
      prompt: 'An EventSource reconnects after a network drop. The last event it received had `id: 1041`. What does the browser send?',
      options: [
        "A new GET request with the header `Last-Event-ID: 1041`",
        "A POST request listing the ids of the missed events in its body",
        "Nothing extra: the server must track each client's position itself",
        "A WebSocket upgrade request that carries the id as a subprotocol",
      ],
      answer: 0,
      hints: ['The id field exists for exactly this purpose.'],
      explanation:
        'EventSource remembers the last id it saw and sends it in the Last-Event-ID request header when reconnecting. The server can then replay what was missed. That resume contract is built into the protocol, which is a big advantage over hand-rolled streaming.',
    }),
    flashcard({ slug: 'card-sse-frame', front: 'What ends an SSE event, and how do you send data that contains newlines?', back: 'A **blank line** dispatches the event. Multi-line data is split so each line gets its own `data:` prefix. The client joins them back with `\\n`.', explanation: 'Without the blank line the browser buffers forever. A raw newline inside one data line would end the field early.', skills: ['http-semantics', 'streams'] }),
    flashcard({ slug: 'card-last-event-id', front: 'How does an EventSource resume after a dropped connection?', back: 'It reconnects automatically and sends the `Last-Event-ID` header with the last `id` it received. The server replays everything after that id, or tells the client to reset if the id is gone.', explanation: 'This is why SSE events should carry ids. Without them, every reconnect loses the events sent while the client was away.', skills: ['http-semantics', 'reliability'] }),
    outputEx({
      slug: 'output-format-frame',
      code: code`
        function formatSSE({ id, event, data }) {
          let out = '';
          if (id !== undefined) out += 'id: ' + id + '\\n';
          if (event) out += 'event: ' + event + '\\n';
          const text = typeof data === 'string' ? data : JSON.stringify(data);
          for (const line of text.split('\\n')) out += 'data: ' + line + '\\n';
          return out + '\\n';
        }
        console.log(JSON.stringify(formatSSE({ id: 3, data: { ok: true } })));
        console.log(JSON.stringify(formatSSE({ event: 'note', data: 'a\\nb' })));
      `,
      difficulty: 2,
      hints: ['JSON.stringify shows newlines as \\n escapes.', 'The second frame has no id and two data lines.'],
      explanation:
        'The first frame has an id line and one JSON data line. The second skips id, includes the event type, and splits the two-line text into two data lines. Both end with the extra newline that forms the blank line, so each printed string ends in two \\n escapes.',
    }),
    outputEx({
      slug: 'output-parse-block',
      code: code`
        const block = ': keep-alive\\nevent: chat\\ndata: hi\\ndata:  there\\nid: 9';
        const ev = { event: 'message', data: [], id: null };
        for (const line of block.split('\\n')) {
          if (line.startsWith(':')) continue;
          const i = line.indexOf(':');
          const field = line.slice(0, i);
          let value = line.slice(i + 1);
          if (value.startsWith(' ')) value = value.slice(1);
          if (field === 'data') ev.data.push(value);
          else if (field === 'event') ev.event = value;
          else if (field === 'id') ev.id = value;
        }
        console.log(ev.event, ev.id, JSON.stringify(ev.data.join('\\n')));
      `,
      difficulty: 2,
      hints: ['Only ONE leading space after the colon is removed.'],
      explanation:
        'The comment line is skipped. The parser strips exactly one space after each colon, so "data:  there" keeps one leading space. The two data lines are joined with a newline, and the id is kept as the string "9", because SSE ids are strings.',
    }),
    codeEx({
      slug: 'format-sse',
      title: 'Format an SSE frame',
      prompt: code`
        Export \`formatSSE({ id, event, retry, data })\`. Emit fields in this order, each only when provided: \`id\`, \`event\`, \`retry\`, then the data.
        Non-string \`data\` is JSON-encoded. Each line of the data text gets its own \`data: \` line. End with a blank line.
        Throw \`Error('id must not contain newlines')\` if a string id contains \`\\n\` or \`\\r\`, because a newline there would let the value inject extra fields.
      `,
      starter: 'export function formatSSE({ id, event, retry, data }) {\n  // your code here\n}\n',
      solution: code`
        export function formatSSE({ id, event, retry, data }) {
          let out = '';
          if (id !== undefined) {
            if (/[\\r\\n]/.test(String(id))) throw new Error('id must not contain newlines');
            out += 'id: ' + id + '\\n';
          }
          if (event) out += 'event: ' + event + '\\n';
          if (retry !== undefined) out += 'retry: ' + retry + '\\n';
          const text = typeof data === 'string' ? data : JSON.stringify(data);
          for (const line of text.split('\\n')) out += 'data: ' + line + '\\n';
          return out + '\\n';
        }
      `,
      tests: [
        t('full frame', "assert.equal(typeof mod.formatSSE, 'function', 'export formatSSE'); assert.equal(mod.formatSSE({ id: 5, event: 'price', retry: 2000, data: { p: 1 } }), 'id: 5\\nevent: price\\nretry: 2000\\ndata: {\"p\":1}\\n\\n');"),
        t('multi-line data', "assert.equal(mod.formatSSE({ data: 'one\\ntwo\\nthree' }), 'data: one\\ndata: two\\ndata: three\\n\\n');"),
        t('empty string data still produces a data line', "assert.equal(mod.formatSSE({ data: '' }), 'data: \\n\\n');"),
        t('id injection rejected', "assert.throws(() => mod.formatSSE({ id: '1\\nevent: admin', data: 'x' }), { message: 'id must not contain newlines' });"),
      ],
      hints: ['Build the string field by field, skipping missing ones.', 'split the data text on newline and prefix every line.'],
      skills: ['sse-protocol'],
      explanation:
        "The SSE format is line-based, so any newline in a value starts a new field. Splitting data across several data lines is the protocol's escape mechanism. An id has no such mechanism, so it must be rejected. Otherwise an id that comes from user input could inject an event: line, the SSE version of header injection.",
    }),
    codeEx({
      slug: 'parse-block',
      title: 'Parse one SSE event block',
      prompt: code`
        Export \`parseBlock(block)\`. \`block\` is the text of one event without its terminating blank line, with lines separated by \`\\n\`. Return \`{ event, data, id }\`:
        - Skip lines starting with \`:\` (comments).
        - Split each line at the **first** colon into field and value. Strip a single leading space from the value. A line with no colon is a field with value \`''\`.
        - \`data\` lines are joined with \`\\n\`. \`event\` defaults to \`'message'\`. \`id\` defaults to \`null\`.
        - Unknown fields are ignored.
        If the block has no data lines at all, return \`null\` (per spec, nothing is dispatched).
      `,
      starter: 'export function parseBlock(block) {\n  // your code here\n}\n',
      solution: code`
        export function parseBlock(block) {
          let event = 'message';
          let id = null;
          const data = [];
          for (const line of block.split('\\n')) {
            if (line === '' || line.startsWith(':')) continue;
            const i = line.indexOf(':');
            const field = i === -1 ? line : line.slice(0, i);
            let value = i === -1 ? '' : line.slice(i + 1);
            if (value.startsWith(' ')) value = value.slice(1);
            if (field === 'data') data.push(value);
            else if (field === 'event') event = value;
            else if (field === 'id') id = value;
          }
          return data.length ? { event, data: data.join('\\n'), id } : null;
        }
      `,
      tests: [
        t('basic block', "assert.equal(typeof mod.parseBlock, 'function', 'export parseBlock'); assert.deepStrictEqual(mod.parseBlock('id: 7\\nevent: price\\ndata: {\"p\":1}'), { event: 'price', data: '{\"p\":1}', id: '7' });"),
        t('defaults, comments, multi-line', "assert.deepStrictEqual(mod.parseBlock(': ping\\ndata: a\\ndata: b'), { event: 'message', data: 'a\\nb', id: null });"),
        t('colon handling', "assert.deepStrictEqual(mod.parseBlock('data:no-space\\ndata:  two spaces\\ndata: has: colon'), { event: 'message', data: 'no-space\\n two spaces\\nhas: colon', id: null }); assert.deepStrictEqual(mod.parseBlock('data'), { event: 'message', data: '', id: null });"),
        t('no data means no event', "assert.equal(mod.parseBlock('event: x\\nid: 3'), null); assert.equal(mod.parseBlock(': just a comment'), null);"),
      ],
      hints: ['indexOf(":") finds the first colon. Values may contain more colons.', 'Remove at most one leading space.'],
      skills: ['sse-protocol'],
      explanation:
        "These are the exact parsing rules from the HTML spec's event-stream section. The details matter: splitting on every colon would corrupt JSON or URLs in data, and stripping all leading spaces would change the content. Returning null for data-less blocks matches what EventSource does with them.",
    }),
    codeEx({
      slug: 'sse-parser',
      title: 'Parse a chunked SSE stream',
      prompt: code`
        Export \`createSSEParser()\` returning \`{ push(chunk) }\`. \`push\` appends text and returns the array of complete events dispatched so far, as \`{ event, data, id }\` objects using the \`parseBlock\` rules (blocks with no data dispatch nothing).
        Blocks are separated by a blank line (\`\\n\\n\`). A chunk can end anywhere, even in the middle of a line, so keep any incomplete block buffered.
      `,
      starter: 'export function createSSEParser() {\n  // your code here\n}\n',
      solution: code`
        function parseBlock(block) {
          let event = 'message';
          let id = null;
          const data = [];
          for (const line of block.split('\\n')) {
            if (line === '' || line.startsWith(':')) continue;
            const i = line.indexOf(':');
            const field = i === -1 ? line : line.slice(0, i);
            let value = i === -1 ? '' : line.slice(i + 1);
            if (value.startsWith(' ')) value = value.slice(1);
            if (field === 'data') data.push(value);
            else if (field === 'event') event = value;
            else if (field === 'id') id = value;
          }
          return data.length ? { event, data: data.join('\\n'), id } : null;
        }
        export function createSSEParser() {
          let buffer = '';
          return {
            push(chunk) {
              buffer += chunk;
              const blocks = buffer.split('\\n\\n');
              buffer = blocks.pop();
              return blocks.map(parseBlock).filter(Boolean);
            },
          };
        }
      `,
      tests: [
        t('two events in one chunk', "assert.equal(typeof mod.createSSEParser, 'function', 'export createSSEParser'); const p = mod.createSSEParser(); assert.deepStrictEqual(p.push('data: a\\n\\nevent: x\\ndata: b\\n\\n'), [{ event: 'message', data: 'a', id: null }, { event: 'x', data: 'b', id: null }]);"),
        t('split across chunks anywhere', "const p = mod.createSSEParser(); const text = 'id: 1\\ndata: hello\\n\\nid: 2\\ndata: world\\n\\n'; const out = []; for (const ch of text) out.push(...p.push(ch)); assert.deepStrictEqual(out, [{ event: 'message', data: 'hello', id: '1' }, { event: 'message', data: 'world', id: '2' }]);"),
        t('keep-alive comments dispatch nothing', "const p = mod.createSSEParser(); assert.deepStrictEqual(p.push(': ping\\n\\n: ping\\n\\n'), []); assert.deepStrictEqual(p.push('data: x\\n'), []); assert.deepStrictEqual(p.push('\\n'), [{ event: 'message', data: 'x', id: null }]);"),
      ],
      hints: ['Split the buffer on blank lines. The last piece is incomplete, so keep it.', 'Run each complete block through parseBlock and drop the nulls.'],
      skills: ['sse-protocol'],
      explanation:
        'This is the same buffering idea as the NDJSON decoder, with a two-newline delimiter. Feeding the stream one character at a time is the harshest possible chunking, and if the parser survives that, it survives anything the network does. Real parsers also accept \\r\\n line endings; we keep to \\n to stay focused.',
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
    codeEx({
      slug: 'events-since',
      title: 'Resume from Last-Event-ID',
      prompt: code`
        Export \`eventsSince(log, lastEventId)\`. \`log\` is an array of events \`{ id, ... }\` in ascending order, with string ids. Return \`{ events, reset }\`:
        - \`lastEventId\` null, undefined or \`''\`: all events, \`reset: false\` (a fresh client).
        - \`lastEventId\` found in the log: the events **after** it, \`reset: false\`.
        - \`lastEventId\` not found (the log was trimmed, or the id is bogus): all events, \`reset: true\`, so the client knows its state may be stale.
      `,
      starter: 'export function eventsSince(log, lastEventId) {\n  // your code here\n}\n',
      solution: code`
        export function eventsSince(log, lastEventId) {
          if (lastEventId === null || lastEventId === undefined || lastEventId === '') return { events: [...log], reset: false };
          const i = log.findIndex((e) => e.id === lastEventId);
          if (i === -1) return { events: [...log], reset: true };
          return { events: log.slice(i + 1), reset: false };
        }
      `,
      tests: [
        t('resume after a known id', "assert.equal(typeof mod.eventsSince, 'function', 'export eventsSince'); const log = [{ id: '5', d: 'a' }, { id: '6', d: 'b' }, { id: '7', d: 'c' }]; assert.deepStrictEqual(mod.eventsSince(log, '5'), { events: [{ id: '6', d: 'b' }, { id: '7', d: 'c' }], reset: false }); assert.deepStrictEqual(mod.eventsSince(log, '7'), { events: [], reset: false });"),
        t('fresh client', "const log = [{ id: '1' }]; assert.deepStrictEqual(mod.eventsSince(log, null), { events: [{ id: '1' }], reset: false }); assert.deepStrictEqual(mod.eventsSince(log, ''), { events: [{ id: '1' }], reset: false });"),
        t('unknown id resets', "const log = [{ id: '10' }, { id: '11' }]; assert.deepStrictEqual(mod.eventsSince(log, '3'), { events: [{ id: '10' }, { id: '11' }], reset: true });"),
      ],
      hints: ['findIndex for the id. -1 means trimmed or bogus.', 'slice(i + 1) gives everything after it.'],
      skills: ['sse-protocol', 'data-transformation'],
      explanation:
        "Distinguishing a fresh client from one whose position was trimmed is essential. A fresh client just wants the stream, while a client that resumes from a missing id may have a gap in its state and must reload or reconcile. Comparing ids as strings matches the protocol, because SSE ids aren't numbers.",
    }),
    stepsEx({
      slug: 'worked-sse-resume', title: 'Resuming an SSE stream',
      prompt: 'Goal: a server keeps the last 3 events of a feed, with ids `"4"`, `"5"` and `"6"` (older ones were trimmed). Work out what `eventsSince(log, lastEventId)` returns for several reconnecting clients.',
      steps: [
        { text: 'A brand-new client connects without a `Last-Event-ID` header, so `lastEventId` is `undefined`.',
          question: 'What should it receive?', options: [
            "Nothing, it has no position yet",
            "The whole log: 4, 5 and 6",
            "Only the newest event (6), to save bandwidth",
          ], answer: 1 },
        { text: 'It gets the whole retained log with `reset: false`. Next, a client reconnects with `Last-Event-ID: 5`.',
          question: 'What should it receive?', options: [
            "5 and 6",
            "Only 6",
            "4, 5 and 6 with a reset",
          ], answer: 1 },
        { text: 'It already has event 5, so it gets only 6: `log.slice(index + 1)`. Now a client reconnects after a long sleep with `Last-Event-ID: 2`.',
          question: 'Event 2 was trimmed. What should the server do?', options: [
            "Send 4, 5 and 6 as if nothing had happened",
            "Send 4, 5 and 6 with `reset: true` (reload state)",
            "Send nothing and close the stream with an error status",
          ], answer: 1 },
        { text: 'Event 3 was lost to that client, so silently continuing would leave its state wrong. The server signals a reset:\n\n```js\nfunction eventsSince(log, lastEventId) {\n  if (lastEventId === undefined) return { events: log, reset: false };\n  const i = log.findIndex((e) => e.id === lastEventId);\n  if (i === -1) return { events: log, reset: true };\n  return { events: log.slice(i + 1), reset: false };\n}\n```' },
      ],
      hints: ['The client already has the event whose id it sends.'],
      explanation: 'Resuming means sending only what the client has not seen. When the server can no longer prove continuity because the id was trimmed, it must say so with a reset instead of silently skipping events.',
      skills: ['http-semantics', 'reliability'],
    }),
    codeEx({
      slug: 'sse-response-head',
      title: 'Negotiate the SSE response head',
      prompt: code`
        Export \`sseHead(req)\` for a simulated request \`{ method, headers }\` whose header names are lowercase.
        - Method other than GET: \`{ status: 405, headers: { allow: 'GET' } }\`
        - \`accept\` header missing, or not containing \`text/event-stream\` or \`*/*\`: \`{ status: 406, headers: {} }\`
        - Otherwise: \`{ status: 200, headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' }, lastEventId }\`, where \`lastEventId\` is the \`last-event-id\` header or \`null\`.
      `,
      starter: 'export function sseHead(req) {\n  // your code here\n}\n',
      solution: code`
        export function sseHead(req) {
          if (req.method !== 'GET') return { status: 405, headers: { allow: 'GET' } };
          const accept = req.headers.accept ?? '';
          if (!accept.includes('text/event-stream') && !accept.includes('*/*')) return { status: 406, headers: {} };
          return {
            status: 200,
            headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' },
            lastEventId: req.headers['last-event-id'] ?? null,
          };
        }
      `,
      tests: [
        t('ok with resume id', "assert.equal(typeof mod.sseHead, 'function', 'export sseHead'); assert.deepStrictEqual(mod.sseHead({ method: 'GET', headers: { accept: 'text/event-stream', 'last-event-id': '41' } }), { status: 200, headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' }, lastEventId: '41' });"),
        t('wildcard accept, no resume', "assert.equal(mod.sseHead({ method: 'GET', headers: { accept: '*/*' } }).lastEventId, null);"),
        t('405 and 406', "assert.deepStrictEqual(mod.sseHead({ method: 'POST', headers: { accept: 'text/event-stream' } }), { status: 405, headers: { allow: 'GET' } }); assert.deepStrictEqual(mod.sseHead({ method: 'GET', headers: { accept: 'application/json' } }), { status: 406, headers: {} }); assert.deepStrictEqual(mod.sseHead({ method: 'GET', headers: {} }), { status: 406, headers: {} });"),
      ],
      hints: ['Check the method first, then Accept.', 'Use ?? null for the optional header.'],
      skills: ['http-semantics', 'sse-protocol'],
      explanation:
        'An SSE endpoint is an ordinary HTTP resource, so the usual status semantics apply: 405 with an Allow header for the wrong method, and 406 when the client cannot accept the representation. no-cache stops proxies from buffering or caching the stream, a common cause of "events arrive in bursts" in production.',
    }),
    codeEx({
      slug: 'sse-endpoint-challenge',
      title: 'Challenge: a resumable SSE endpoint',
      difficulty: 3,
      prompt: code`
        Export \`handleSSE(req, log, { retryMs })\`. \`req\` is \`{ method, headers, query }\` (lowercase header names) and \`log\` is an ascending array of \`{ id, type, data }\` with string ids. Return \`{ status, headers, body }\`:
        1. Non-GET: \`405\` with \`{ allow: 'GET' }\` and body \`''\`. An Accept header without \`text/event-stream\` or \`*/*\`: \`406\` with \`{}\` and body \`''\`.
        2. Resume position: the \`last-event-id\` header, or if that is absent, \`query.lastEventId\` (EventSource cannot set headers on the first connect, so apps pass it in the URL).
        3. The body starts with \`retry: <retryMs>\\n\\n\`.
        4. If the resume id is given but not found in the log, next write a frame \`event: reset\` with data \`{"reason":"unknown-id"}\` (no id line), then **all** events.
        5. Otherwise write the events after the resume id (or all of them for a fresh client).
        6. Each event frame is \`id: <id>\\nevent: <type>\\ndata: <JSON of data>\\n\\n\`.
        Success responses use status 200 and the SSE headers \`{ 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' }\`.
      `,
      starter: 'export function handleSSE(req, log, { retryMs }) {\n  // your code here\n}\n',
      solution: code`
        const frame = ({ id, event, data }) =>
          (id !== undefined ? 'id: ' + id + '\\n' : '') + 'event: ' + event + '\\n' + JSON.stringify(data).split('\\n').map((l) => 'data: ' + l + '\\n').join('') + '\\n';
        export function handleSSE(req, log, { retryMs }) {
          if (req.method !== 'GET') return { status: 405, headers: { allow: 'GET' }, body: '' };
          const accept = req.headers.accept ?? '';
          if (!accept.includes('text/event-stream') && !accept.includes('*/*')) return { status: 406, headers: {}, body: '' };
          const resume = req.headers['last-event-id'] ?? req.query?.lastEventId ?? null;
          let body = 'retry: ' + retryMs + '\\n\\n';
          let events = log;
          if (resume !== null && resume !== '') {
            const i = log.findIndex((e) => e.id === resume);
            if (i === -1) body += frame({ event: 'reset', data: { reason: 'unknown-id' } });
            else events = log.slice(i + 1);
          }
          for (const e of events) body += frame({ id: e.id, event: e.type, data: e.data });
          return {
            status: 200,
            headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' },
            body,
          };
        }
      `,
      tests: [
        t('fresh client gets everything', "assert.equal(typeof mod.handleSSE, 'function', 'export handleSSE'); const log = [{ id: '1', type: 'price', data: { p: 10 } }, { id: '2', type: 'price', data: { p: 11 } }]; const r = mod.handleSSE({ method: 'GET', headers: { accept: 'text/event-stream' }, query: {} }, log, { retryMs: 2000 }); assert.equal(r.status, 200); assert.deepStrictEqual(r.headers, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' }); assert.equal(r.body, 'retry: 2000\\n\\nid: 1\\nevent: price\\ndata: {\"p\":10}\\n\\nid: 2\\nevent: price\\ndata: {\"p\":11}\\n\\n');"),
        t('resume from header', "const log = [{ id: 'a', type: 't', data: 1 }, { id: 'b', type: 't', data: 2 }, { id: 'c', type: 't', data: 3 }]; const r = mod.handleSSE({ method: 'GET', headers: { accept: '*/*', 'last-event-id': 'b' }, query: { lastEventId: 'a' } }, log, { retryMs: 500 }); assert.equal(r.body, 'retry: 500\\n\\nid: c\\nevent: t\\ndata: 3\\n\\n', 'the header wins over the query');"),
        t('resume from query when no header', "const log = [{ id: 'a', type: 't', data: 1 }, { id: 'b', type: 't', data: 2 }]; const r = mod.handleSSE({ method: 'GET', headers: { accept: 'text/event-stream' }, query: { lastEventId: 'a' } }, log, { retryMs: 1 }); assert.equal(r.body, 'retry: 1\\n\\nid: b\\nevent: t\\ndata: 2\\n\\n');"),
        t('unknown id sends reset then all', "const log = [{ id: '9', type: 'x', data: null }]; const r = mod.handleSSE({ method: 'GET', headers: { accept: 'text/event-stream', 'last-event-id': '3' } }, log, { retryMs: 100 }); assert.equal(r.body, 'retry: 100\\n\\nevent: reset\\ndata: {\"reason\":\"unknown-id\"}\\n\\nid: 9\\nevent: x\\ndata: null\\n\\n');"),
        t('method and accept errors', "assert.deepStrictEqual(mod.handleSSE({ method: 'DELETE', headers: {} }, [], { retryMs: 1 }), { status: 405, headers: { allow: 'GET' }, body: '' }); assert.deepStrictEqual(mod.handleSSE({ method: 'GET', headers: { accept: 'text/html' } }, [], { retryMs: 1 }), { status: 406, headers: {}, body: '' });"),
      ],
      hints: [
        'Handle 405 and 406 first, then work out the resume id with ?? chaining (header, then query).',
        'Start the body with the retry block, then decide between reset-plus-all, events after the id, or all events.',
        'One small frame() helper keeps every event frame formatted the same way.',
      ],
      skills: ['sse-protocol', 'http-semantics'],
      explanation:
        "This is a complete, resumable SSE endpoint minus the socket. The order of the body matters. retry comes first so that it applies to the very next reconnect. A reset frame comes before the replay so the client can clear stale state before re-applying events. Falling back to a query parameter covers EventSource's one gap: it cannot set Last-Event-ID on the first connection. In Express, this body would be res.write calls on an open response, followed by new frames as events happen.",
    }),
    codeEx({
      slug: 'event-source-client',
      title: 'A simulated EventSource client',
      reviewOf: `${C}/sse-streams/sse-endpoint-challenge`,
      prompt: code`
        Now the other end of the stream. Export \`createEventSourceClient({ url })\` simulating what a browser's EventSource does with the bytes. It returns:
        - \`receive(chunk)\`: parse chunked stream text (blocks separated by \`\\n\\n\`, using the \`parseBlock\` rules plus \`id\`/\`retry\` handling: id persists, and only all-digit retry values count). Return the array of dispatched \`{ event, data, id }\` events.
        - \`reconnectRequest()\`: after a drop, the request the client would make: \`{ url, headers, delayMs }\`. \`headers\` is \`{ 'last-event-id': lastEventId }\` when an id has been seen, otherwise \`{}\`. \`delayMs\` is the current retry value (default 3000). Calling it also **discards any partial block** still buffered, because a dropped connection cannot finish it.
      `,
      starter: 'export function createEventSourceClient({ url }) {\n  // your code here\n}\n',
      solution: code`
        export function createEventSourceClient({ url }) {
          let buffer = '';
          let lastEventId = '';
          let retryMs = 3000;
          const parse = (block) => {
            let event = 'message';
            const data = [];
            for (const line of block.split('\\n')) {
              if (line === '' || line.startsWith(':')) continue;
              const i = line.indexOf(':');
              const field = i === -1 ? line : line.slice(0, i);
              let value = i === -1 ? '' : line.slice(i + 1);
              if (value.startsWith(' ')) value = value.slice(1);
              if (field === 'data') data.push(value);
              else if (field === 'event') event = value;
              else if (field === 'id') lastEventId = value;
              else if (field === 'retry' && /^[0-9]+$/.test(value)) retryMs = Number(value);
            }
            return data.length ? { event, data: data.join('\\n'), id: lastEventId } : null;
          };
          return {
            receive(chunk) {
              buffer += chunk;
              const blocks = buffer.split('\\n\\n');
              buffer = blocks.pop();
              return blocks.map(parse).filter(Boolean);
            },
            reconnectRequest() {
              buffer = '';
              return { url, headers: lastEventId ? { 'last-event-id': lastEventId } : {}, delayMs: retryMs };
            },
          };
        }
      `,
      tests: [
        t('parses and tracks resume state', "assert.equal(typeof mod.createEventSourceClient, 'function', 'export createEventSourceClient'); const c = mod.createEventSourceClient({ url: '/stream' }); assert.deepStrictEqual(c.reconnectRequest(), { url: '/stream', headers: {}, delayMs: 3000 }); const evs = c.receive('retry: 1000\\n\\nid: 4\\nevent: price\\ndata: 12\\n\\ndata: tick\\n\\n'); assert.deepStrictEqual(evs, [{ event: 'price', data: '12', id: '4' }, { event: 'message', data: 'tick', id: '4' }]); assert.deepStrictEqual(c.reconnectRequest(), { url: '/stream', headers: { 'last-event-id': '4' }, delayMs: 1000 });"),
        t('partial block discarded on reconnect', "const c = mod.createEventSourceClient({ url: '/s' }); c.receive('id: 1\\ndata: a\\n\\nid: 2\\ndata: half'); const req = c.reconnectRequest(); assert.deepStrictEqual(req.headers, { 'last-event-id': '1' }, 'id 2 was never dispatched, so do not resume from it'); assert.deepStrictEqual(c.receive('\\n\\n'), []); assert.deepStrictEqual(c.receive('id: 2\\ndata: again\\n\\n'), [{ event: 'message', data: 'again', id: '2' }]);"),
      ],
      hints: ['Reuse the block parser with closure state for lastEventId and retryMs.', 'Only complete blocks update lastEventId, because partial ones stay in the buffer.'],
      skills: ['sse-protocol', 'backoff-retry'],
      explanation:
        "This review approaches the resume contract from the client side. The subtle test is the partial block: its id line was received but the event never completed, so resuming from it would skip that event forever. Because ids are applied only when a whole block is parsed, the client resumes from the last event it actually dispatched. Together with the endpoint challenge, that gives a gap-free stream across reconnects.",
    }),
    reviewEx({
      slug: 'review-progress-stream',
      title: 'Review: a job-progress SSE endpoint',
      prompt: 'This PR "simplifies" the export-progress stream. Flag every line that breaks the SSE contract or opens a hole, and tag it.',
      before: code`
        export function progressStream(req, res, jobs) {
          res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
          const since = req.headers['last-event-id'] ?? null;
          for (const e of jobs.eventsSince(req.params.id, since)) {
            res.write('id: ' + e.seq + '\\n');
            res.write('event: progress\\n');
            res.write('data: ' + JSON.stringify(e.data) + '\\n\\n');
          }
        }
      `,
      after: code`
        export function progressStream(req, res, jobs) {
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          const since = req.query.from ?? null;
          for (const e of jobs.eventsSince(req.params.id, since)) {
            res.write('id: ' + e.seq + '\\n');
            res.write('event: ' + req.query.label + '\\n');
            res.write('data: ' + e.message + '\\n');
          }
        }
      `,
      issues: [
        { match: "{ 'content-type': 'text/event-stream' }", category: 'bug', note: 'Without `Cache-Control: no-cache`, proxies may cache or buffer the stream, so progress arrives in bursts or not at all.' },
        { match: 'req.query.from', category: 'bug', note: 'EventSource resumes with the `Last-Event-ID` header. Reading only a query parameter replays from the start (or nothing) after every reconnect.' },
        { match: "req.query.label", category: 'security', note: 'User input inside a field line: a label containing a newline injects extra `event:`/`data:` fields into everyone\'s stream.' },
        { match: "'data: ' + e.message", category: 'bug', note: 'One newline does not end the event, so the browser never dispatches it; and a raw message with newlines needs one `data:` line per line (JSON-encode it).' },
      ],
      tier: 'core',
      hints: ['Compare each changed line with the frame rules: fields, blank line, resume header.', 'There are four problems.'],
      explanation: 'Each edit looks like a harmless cleanup, and each breaks the stream: caching proxies, lost resume, field injection through a query parameter, and frames that are never dispatched. The SSE contract is small, so review it line by line.',
      skills: ['sse-protocol', 'http-semantics'],
    }),
    explain({
      slug: 'explain-sse-resume',
      title: 'Explain: resuming an SSE stream',
      prompt: 'In 2–3 sentences, explain how an SSE stream lets a client resume after a dropped connection without missing job-progress events, and what the server does when it cannot resume.',
      solution:
        'Each event carries an id; EventSource remembers the last one and sends it as Last-Event-ID when it reconnects. The server replays the events after that id from its log. If the id was trimmed, it sends a reset so the client reloads the current state, because silently continuing would hide a gap.',
      rubric: [
        { id: 'ids', label: 'Says events carry ids and the client sends the last one back as Last-Event-ID on reconnect.' },
        { id: 'replay', label: 'Says the server replays only the events after that id.' },
        { id: 'why-reset', label: 'Says a trimmed id gets a reset (reload state), because continuing silently would leave a gap.' },
      ],
      hints: ['What does the browser send when it reconnects?'],
      explanation: 'Resume is the reason to choose SSE over a hand-rolled stream: the protocol carries the client\'s position. The server\'s only job is to replay from it, or admit it cannot.',
      skills: ['sse-protocol'],
    }),
  ]
);

// ---------- Lesson: reconnect-heartbeats ----------

const reconnect = lesson(
  'reconnect-heartbeats',
  'Reconnects and heartbeats',
  `
## Connections drop, so clients must recover

An SSE stream, a WebSocket or a long poll is a long-lived connection. Networks drop, servers restart during deploys, laptops sleep. Good client logic **detects** the failure quickly and **reconnects** without hammering the server.

**Retrieve from course 4:** reconnecting is a retry, so it uses the capped exponential backoff with jitter you built in [Async utilities](/lesson/async-js/patterns/async-utilities); jitter is what stops a server restart from turning into a thundering herd of simultaneous reconnects. The first two items check that; this lesson adds only what is specific to long-lived connections.

> Everything here is a deterministic simulation: time comes from an injected clock or a fake scheduler, and randomness from an injected \`random()\`. Production code passes \`Date.now\`, \`setTimeout\` and \`Math.random\` in at the edges.

### Reset the attempt counter after a successful open

A retry loop for one request ends when the request succeeds. A connection is different: it succeeds, runs for an hour, then drops again. If the attempt counter is not **reset when the connection opens**, the next blip starts at the capped delay and the user stares at "Reconnecting…" for 30 seconds after a one-second hiccup. Model the connection as a small state machine (\`idle → connecting → open → waiting → connecting …\`, plus \`failed\` and \`stopped\`) so these rules have one home.

### Heartbeats catch half-open connections

A connection can die **silently**: the socket looks open, but nothing arrives (a *half-open* connection, typical after a NAT or Wi-Fi change). Close events never fire for it. The fix is a **heartbeat**: the server sends a ping (or an SSE comment) every N seconds, and the client treats "no message for longer than the timeout" as a dead connection. The check is plain arithmetic on an injected clock: \`now() - lastSeen > timeoutMs\`.

### Stop means stop

When the user logs out or closes the view, cancel the pending reconnect timer. A forgotten timer reconnects a logged-out user, or opens a second connection next to a new one.

### Common mistakes

- Not resetting the attempt counter after a successful open.
- Detecting death only from \`close\` events, which never fire for half-open connections.
- Leaving a scheduled reconnect alive after \`stop()\`.
- Subtracting timestamps in the wrong order, so a silent connection always looks alive.
`,
  [
    retrieve('async-js/patterns/timeout-retry-backoff', outputEx({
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
    })),
    retrieve('async-js/patterns/timeout-retry-backoff', quiz({
      slug: 'quiz-why-jitter',
      prompt: 'A server restart disconnects 50,000 clients at the same instant. All use exponential backoff of 1s, 2s, 4s… with **no jitter**. What happens?',
      options: [
        "They come back in lockstep waves at 1 s, 2 s, 4 s and swamp the server",
        "Nothing: clients spread out by themselves because their networks all differ",
        "Nothing: exponential backoff alone stops any spike after the first second",
        "Only the first client reconnects; the rest wait for a push from the server",
      ],
      answer: 0,
      hints: ['Same start time plus same formula gives the same retry times.'],
      explanation:
        'Deterministic backoff keeps clients that failed together synchronized forever, so each retry wave is a fresh spike. Jitter breaks the synchronization by spreading each wave across a window. This is why AWS recommends "full jitter" as a default.',
    })),
    quiz({
      slug: 'quiz-half-open',
      prompt: "A phone switches from Wi-Fi to cellular. The client's WebSocket object still reports `OPEN`, but no data arrives. Which mechanism detects this?",
      options: [
        "A heartbeat timeout: no message or pong within the interval means dead",
        "The close event, which the browser always fires when the network changes",
        "Exponential backoff",
        "Sequence numbers on chat messages, which reveal a gap once one goes missing",
      ],
      answer: 0,
      hints: ['What fires when nothing at all happens?'],
      explanation:
        "Half-open connections produce no events at all: no error, no close. Only the absence of expected traffic reveals them, so clients compare the time since the last message against a timeout and reconnect when it is exceeded.",
    }),
    flashcard({ slug: 'card-half-open', front: 'The socket still reports OPEN but no data arrives. What is this called and what detects it?', back: 'A **half-open** connection. A **heartbeat** detects it: if nothing has arrived for longer than the timeout (`now() - lastSeen > timeoutMs`), treat the connection as dead and reconnect.', explanation: 'Close events never fire for a half-open connection, so waiting for them leaves the client stuck.', skills: ['reliability'] }),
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
      ],
      hints: ['Store the time of the last beat in a closure variable, starting at now().', 'Compare now() - last with the timeout.'],
      skills: ['closures'],
      explanation:
        'Liveness is just arithmetic on timestamps, which makes it trivially testable with an injected clock: the test moves time by assigning a variable instead of sleeping. In production a periodic check calls isAlive and triggers reconnect when it turns false.',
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
      reviewOf: `${C}/reconnect-heartbeats/reconnector-challenge`,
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
    explain({
      slug: 'explain-reconnect',
      title: 'Explain: detect a dead connection and reconnect',
      prompt: 'In 2–3 sentences, explain how a real-time client detects a dead connection and reconnects safely, and why it resets its attempt counter after a successful open.',
      solution:
        'A heartbeat: if no message or pong arrives within the timeout (now - lastSeen > timeoutMs), the connection is dead even though no close event fired. The client reconnects with capped, jittered backoff and resets the attempt count once a connection opens, or the next short blip would start at the maximum delay.',
      rubric: [
        { id: 'heartbeat', label: 'Detects death with a heartbeat timeout, not only close events (half-open connections).' },
        { id: 'backoff', label: 'Reconnects with capped backoff and jitter.' },
        { id: 'why-reset', label: 'Says the counter resets on open because otherwise the next blip waits the maximum delay.' },
      ],
      hints: ['Which failure never fires a close event?'],
      explanation: 'Detection and recovery are separate jobs: the heartbeat turns silence into a signal, and the reconnector turns the signal into well-spaced attempts. Forgetting the reset is the bug users notice as "it takes ages to come back".',
      skills: ['backoff-retry', 'reliability'],
    }),
  ]
);

// ---------- Lesson: presence-ordering ----------

const presence = lesson(
  'presence-ordering',
  'Presence, ordering and resync',
  `
## Keeping client state in sync

Once connected, a client receives a stream of **changes**: "task 3 renamed", "Ana joined", "export 70% done". It must apply them to its local copy correctly even when messages arrive **duplicated, out of order, or with gaps**, which is exactly what happens after a reconnect replays recent events. It is the same at-least-once problem as idempotent job handlers (the retries module), seen from the browser.

### Sequence numbers

The server stamps each change with an increasing \`seq\`. The client remembers the last applied seq and decides per message:

- \`seq <= last\`: a **duplicate**, so drop it.
- \`seq === last + 1\`: the **next** change, so apply it, then apply any buffered successors.
- \`seq > last + 1\`: a **gap**, so buffer it until the missing ones arrive.

A gap may never fill (the message was lost while the client was away). So the buffer is **bounded**: when too many messages are waiting, clear it and **resync** from a full snapshot (\`GET /board\` plus the snapshot's seq), then continue from there.

Changes arrive as small patches such as \`{ op: 'set', path: ['items', 'i3', 'title'], value: 'Ship it' }\`, applied with the immutable path-copying you learned in [Immutability patterns](/lesson/arrays-objects/data-shaping/immutability-patterns), so untouched branches keep their references and the UI re-renders only what changed.

### Presence is a heartbeat with a TTL

"Who is online" is not a connect/disconnect flag: a closed laptop never sends "leave". Each client heartbeats, and an entry not refreshed within a **TTL** is removed on the next tick, using the same injected-clock arithmetic as the previous lesson. When many users update independently there is no global seq, so each update carries the user's own version; an older version never overwrites a newer one, and an "offline" leaves a **tombstone** so a delayed "online" cannot bring the user back.

### Common mistakes

- Applying messages in arrival order instead of sequence order.
- Re-applying duplicates after a reconnect, so counters double-increment.
- Buffering gaps forever instead of falling back to a resync.
- Treating presence as connect/leave events, so users who closed the lid stay "online" forever.
`,
  [
    quiz({
      slug: 'quiz-seq-decision',
      prompt: 'A client has applied changes up to `seq` 41. Messages arrive with seq 43, then 41, then 42. What should it do?',
      options: [
        'Buffer 43, drop 41 as a duplicate, apply 42 and then the buffered 43',
        'Apply all three in arrival order',
        'Apply 43 and drop the rest as old',
        'Throw an error on 43',
      ],
      answer: 0,
      difficulty: 2,
      hints: ['Compare each seq with last + 1.'],
      explanation:
        '43 is ahead of the expected 42, so it is a gap: hold it. 41 is not greater than the last applied seq, so it is a duplicate and gets dropped. 42 fills the gap, so apply it and then drain the buffer, which applies 43. The end result is exactly as if the messages had arrived in order.',
    }),
    flashcard({ slug: 'card-seq-classify', front: 'A client has applied changes up to seq `last`. How does it classify an incoming `seq`?', back: '`seq <= last`: duplicate, drop it. `seq === last + 1`: apply it. `seq > last + 1`: a gap, so buffer it until the missing ones arrive (or resync if the gap persists).', explanation: 'Applying in arrival order instead of seq order corrupts state whenever messages are reordered or replayed.', skills: ['consistency'] }),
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
      ],
      hints: ['Check validity first, then duplicate, then next, otherwise gap.'],
      explanation:
        'This tiny function is the decision at the heart of ordered delivery. Rejecting non-integers matters because "2" (a string from a sloppy serializer) compared with numbers would silently coerce and could be applied twice.',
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
    stepsEx({
      slug: 'worked-sequencer', title: 'Reordering by sequence number',
      prompt: 'Goal: a client has applied changes up to seq 41. Messages arrive in this order: seq 43, seq 41, seq 42. Trace what a sequencer does with each one.',
      steps: [
        { text: 'Seq 43 arrives first. The next expected seq is 42, so 43 is ahead of it.',
          question: 'What happens to seq 43?', options: ['Apply it now', 'Buffer it, because 42 is missing', 'Drop it'], answer: 1 },
        { text: 'There is a gap (42 is missing), so 43 is buffered and nothing is applied yet. Next, seq 41 arrives.',
          question: 'What happens to seq 41?', options: ['Apply it again', 'Drop it as a duplicate', 'Buffer it'], answer: 1 },
        { text: '41 is not greater than the last applied seq (41), so it is a duplicate, probably replayed after a reconnect. Dropping it keeps counters from double-incrementing. Next, seq 42 arrives.',
          question: 'What is applied when seq 42 arrives?', options: ['Only 42', '42, then the buffered 43', '43, then 42'], answer: 1 },
        { text: '42 is the next expected seq, so it is applied, and `lastSeq` becomes 42. The sequencer then checks its buffer: 43 is now next, so it is applied too.\n\n```js\nwhile (buffer.has(lastSeq + 1)) {\n  lastSeq += 1;\n  ready.push(buffer.get(lastSeq));\n  buffer.delete(lastSeq);\n}\n```\n\nFinal state: `lastSeq` is 43 and the buffer is empty. If 42 had never come, a real client would request a resync once the buffer grew too large.' },
      ],
      hints: ['Compare each seq to `lastSeq + 1`.'],
      explanation: 'Every message is classified against `lastSeq + 1`: ahead means buffer, behind means drop, equal means apply and then drain the buffer. That loop restores order regardless of arrival order.',
      skills: ['consistency'],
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
      ],
      hints: ['Find expired ids first. If none, return the input state.', 'Object.fromEntries with a filtered Object.entries builds the survivor object.'],
      skills: ['immutability', 'data-transformation'],
      explanation:
        'Expiry is pure given now, so the app can run it on a periodic tick with an injected clock. Returning the expired ids lets the UI show "Ben went offline". Returning the same object when nothing changed avoids pointless re-renders on every tick.',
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
      reviewOf: `${C}/presence-ordering/sync-client-challenge`,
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
    explain({
      slug: 'explain-ordering-resync',
      title: 'Explain: ordered updates and resync',
      prompt: 'In 2–3 sentences, explain how a client applies a stream of changes that can arrive duplicated, reordered or with gaps, and what it does when a gap never fills.',
      solution:
        'It tracks the last applied seq: it drops seq <= last, applies last + 1 and then any buffered successors, and buffers anything further ahead. The buffer is bounded; when it overflows the client resyncs from a snapshot, because a lost message would otherwise leave its state stale and the buffer growing forever.',
      rubric: [
        { id: 'classify', label: 'Classifies by seq: drop duplicates, apply the next one, buffer gaps.' },
        { id: 'drain', label: 'Applies buffered successors once the gap fills.' },
        { id: 'why-resync', label: 'Bounds the buffer and resyncs from a snapshot, because a lost message would leave the state stale forever.' },
      ],
      hints: ['What if seq 42 was lost while the client was offline?'],
      explanation: 'Ordering, dedupe and a bounded buffer make the client correct under at-least-once delivery; the snapshot resync makes it recover when the stream itself is incomplete.',
      skills: ['realtime-ordering'],
    }),
  ]
);

// ---------- Lesson: choosing-transports ----------

const transports = lesson(
  'choosing-transports',
  'Polling, SSE or WebSockets, and fan-out',
  `
## Picking a transport

Three common ways to get fresh data to a browser:

| | Polling | Server-Sent Events | WebSockets |
|---|---|---|---|
| Direction | client asks | server to client | both ways |
| Transport | normal requests | one long HTTP response | upgraded TCP connection |
| Reconnect and resume | trivial | built in (\`Last-Event-ID\`) | you build it |
| Best for | infrequent changes, simple infra | job progress, feeds, notifications, AI token streams | chat, games, collaborative editing |

Rules of thumb: if updates are rare (minutes apart), **poll**, with conditional requests so unchanged polls are cheap. That is the ETag and \`If-None-Match\` → \`304\` pattern you met in [Caching and idempotency](/lesson/fullstack-crud/api-patterns/caching-idempotency); one item below retrieves it. If the server pushes and the client mostly listens, use **SSE**. If the client also sends frequent low-latency messages, use **WebSockets**.

### Fan-out and slow subscribers

A broadcast server sends each event to many subscribers (**fan-out**). Some subscribers are slow (a phone on a bad network) and their outgoing buffer grows. Unbounded buffers turn one slow client into a memory leak, so every subscriber gets a **bounded** buffer and a **policy** for when it fills:

- **drop-oldest**: discard stale messages. Fine for "latest price" feeds.
- **disconnect**: close the slow client and let it reconnect and resync. Right when every message matters.
- **coalesce**: replace an older buffered update for the same key with the newer one. Ideal for state where only the latest value per key matters (job progress: 70% replaces 60%).

\`\`\`js
function enqueue(buffer, msg, maxBuffer) {
  const next = [...buffer, msg];
  const dropped = Math.max(0, next.length - maxBuffer);
  return { buffer: next.slice(dropped), dropped };   // drop-oldest
}

enqueue(['p1', 'p2', 'p3'], 'p4', 3); // { buffer: ['p2', 'p3', 'p4'], dropped: 1 }
\`\`\`

Line by line: the new message is appended to a copy of the buffer. Anything beyond \`maxBuffer\` is counted from the front (the oldest) and sliced off. The count is returned so the server can report how much each client is losing.

### Common mistakes

- Polling every second for data that changes hourly, without conditional requests.
- Reaching for WebSockets when the client never sends anything. SSE is simpler and works through ordinary HTTP infrastructure.
- Unbounded per-client buffers.
- Dropping messages silently, with no metric or signal to the client that it fell behind.
`,
  [
    quiz({
      slug: 'quiz-transport-ticker',
      prompt: 'A stock dashboard shows prices that change several times a second. Users only watch: they never send data back over the connection. Which transport fits best?',
      options: ['Server-Sent Events', 'WebSockets', 'Polling every 10 minutes', 'Email notifications'],
      answer: 0,
      hints: ['One direction, frequent updates.'],
      explanation:
        'One-way, high-frequency server push is exactly what SSE is for. It runs over plain HTTP, reconnects and resumes automatically, and needs no protocol upgrade. WebSockets would work, but you would be building reconnection and resume yourself for a channel that is only used in one direction.',
    }),
    quiz({
      slug: 'quiz-transport-game',
      prompt: 'A multiplayer drawing game sends every stroke from each player to the others within ~50 ms. Which transport fits best?',
      options: ['WebSockets', 'Server-Sent Events', 'Polling every 5 seconds', 'A nightly batch job'],
      answer: 0,
      hints: ['Who sends, and how often?'],
      explanation:
        'Clients send many small messages and also receive many, all with low latency. A bidirectional persistent connection avoids per-message HTTP overhead in both directions. SSE plus a POST per stroke can work, but the request overhead and ordering across two channels make WebSockets the better fit.',
    }),
    quiz({
      slug: 'quiz-transport-report',
      prompt: 'A user starts a report export that takes 2 to 10 minutes. The page should show "ready" when it finishes. What is the simplest reasonable approach?',
      options: [
        "Poll the job's status every few seconds until it reports done",
        "Open a WebSocket per user for the whole session, just for this report",
        "Keep an SSE stream open for every visitor of every page of the app",
        "Ask the user to refresh the page",
      ],
      answer: 0,
      difficulty: 2,
      hints: ['How many updates does the client actually need?'],
      explanation:
        'The client needs exactly one meaningful update, so a persistent connection is unnecessary infrastructure. Polling a cheap status endpoint, ideally with a growing interval and conditional requests, is simple, cache-friendly and easy to reason about. Choose the simplest transport that meets the latency need.',
    }),
    outputEx({
      slug: 'output-adaptive-poll',
      code: code`
        const min = 1000, max = 8000;
        const next = (prev, changed) => (changed ? min : Math.min(max, prev * 2));
        let delay = min;
        for (const changed of [false, false, false, false, true, false]) {
          delay = next(delay, changed);
          console.log(changed ? 'changed' : 'same', delay);
        }
      `,
      difficulty: 2,
      hints: ['Unchanged polls double the delay up to max. A change resets it to min.'],
      explanation:
        'Starting at 1000, three unchanged polls double the delay to 2000, 4000 and 8000. The fourth stays at the cap of 8000. A change snaps back to 1000 because activity suggests more changes soon, and the next quiet poll doubles to 2000. Adaptive polling spends requests when things are happening and saves them when they are not.',
    }),
    retrieve('fullstack-crud/api-patterns/etags-and-idempotency-keys', codeEx({
      slug: 'conditional-poll',
      title: 'Cheap polls with ETags',
      prompt: code`
        Export \`pollResponse(resource, req)\`. \`resource\` is \`{ version, body }\` and \`req.headers\` uses lowercase names. The ETag is \`'"v' + version + '"'\` (with the double quotes).
        - If \`if-none-match\` equals the ETag, or is a comma-separated list containing it, return \`{ status: 304, headers: { etag, 'cache-control': 'no-cache' }, body: null }\`.
        - Otherwise return \`{ status: 200, headers: { etag, 'cache-control': 'no-cache' }, body: resource.body }\`.
      `,
      starter: 'export function pollResponse(resource, req) {\n  // your code here\n}\n',
      solution: code`
        export function pollResponse(resource, req) {
          const etag = '"v' + resource.version + '"';
          const headers = { etag, 'cache-control': 'no-cache' };
          const inm = req.headers['if-none-match'];
          const matches = typeof inm === 'string' && inm.split(',').map((s) => s.trim()).includes(etag);
          return matches ? { status: 304, headers, body: null } : { status: 200, headers, body: resource.body };
        }
      `,
      tests: [
        t('first poll gets 200 with etag', "assert.equal(typeof mod.pollResponse, 'function', 'export pollResponse'); assert.deepStrictEqual(mod.pollResponse({ version: 3, body: { status: 'running' } }, { headers: {} }), { status: 200, headers: { etag: '\"v3\"', 'cache-control': 'no-cache' }, body: { status: 'running' } });"),
        t('unchanged poll gets 304', "assert.deepStrictEqual(mod.pollResponse({ version: 3, body: 'x' }, { headers: { 'if-none-match': '\"v3\"' } }), { status: 304, headers: { etag: '\"v3\"', 'cache-control': 'no-cache' }, body: null }); assert.equal(mod.pollResponse({ version: 3, body: 'x' }, { headers: { 'if-none-match': '\"v1\", \"v3\"' } }).status, 304);"),
        t('changed resource gets 200', "assert.equal(mod.pollResponse({ version: 4, body: 'y' }, { headers: { 'if-none-match': '\"v3\"' } }).status, 200);"),
      ],
      hints: ['Build the ETag string with the quotes included.', 'Split If-None-Match on commas and trim each entry.'],
      skills: ['http-semantics', 'realtime-transports'],
      explanation:
        "Conditional requests make polling cheap: an unchanged resource costs a header round trip with no body, and the server can often answer from a version number without loading the data. cache-control: no-cache still lets the browser store the response, but forces it to revalidate every time, which is exactly what a poll wants.",
    })),
    codeEx({
      slug: 'choose-transport',
      title: 'Choose a transport',
      prompt: code`
        Export \`chooseTransport({ clientMessagesPerMinute, serverUpdatesPerMinute, needsResume })\` returning \`'websocket' | 'sse' | 'polling'\`:
        1. \`clientMessagesPerMinute > 10\`: \`'websocket'\` (frequent client-to-server traffic)
        2. \`serverUpdatesPerMinute >= 1\` or \`needsResume\` is true: \`'sse'\`
        3. otherwise: \`'polling'\`
      `,
      starter: 'export function chooseTransport({ clientMessagesPerMinute, serverUpdatesPerMinute, needsResume }) {\n  // your code here\n}\n',
      solution: code`
        export function chooseTransport({ clientMessagesPerMinute, serverUpdatesPerMinute, needsResume }) {
          if (clientMessagesPerMinute > 10) return 'websocket';
          if (serverUpdatesPerMinute >= 1 || needsResume) return 'sse';
          return 'polling';
        }
      `,
      tests: [
        t('scenarios', "assert.equal(typeof mod.chooseTransport, 'function', 'export chooseTransport'); assert.equal(mod.chooseTransport({ clientMessagesPerMinute: 120, serverUpdatesPerMinute: 120, needsResume: false }), 'websocket'); assert.equal(mod.chooseTransport({ clientMessagesPerMinute: 0, serverUpdatesPerMinute: 300, needsResume: false }), 'sse'); assert.equal(mod.chooseTransport({ clientMessagesPerMinute: 1, serverUpdatesPerMinute: 0.1, needsResume: true }), 'sse'); assert.equal(mod.chooseTransport({ clientMessagesPerMinute: 0, serverUpdatesPerMinute: 0.05, needsResume: false }), 'polling');"),
        t('boundaries', "assert.equal(mod.chooseTransport({ clientMessagesPerMinute: 10, serverUpdatesPerMinute: 0, needsResume: false }), 'polling'); assert.equal(mod.chooseTransport({ clientMessagesPerMinute: 11, serverUpdatesPerMinute: 0, needsResume: false }), 'websocket'); assert.equal(mod.chooseTransport({ clientMessagesPerMinute: 0, serverUpdatesPerMinute: 1, needsResume: false }), 'sse');"),
      ],
      hints: ['Check the rules in the order given. The first match wins.'],
      skills: ['realtime-transports'],
      explanation:
        'Encoding the decision as an ordered rule list makes the trade-off explicit and reviewable. Real choices also weigh infrastructure (some proxies buffer SSE, and some corporate networks block WebSockets) and browser connection limits. The core question is still who talks, and how often.',
    }),
    codeEx({
      slug: 'fanout-drop-oldest',
      title: 'Fan-out with bounded buffers',
      prompt: code`
        Export \`createFanout({ maxBuffer })\` with:
        - \`subscribe(id)\`: give the subscriber an empty buffer
        - \`publish(msg)\`: append \`msg\` to **every** subscriber's buffer. When a buffer exceeds \`maxBuffer\`, drop its oldest messages. Return the total number of messages dropped by this publish.
        - \`drain(id)\`: return that subscriber's buffered messages and empty its buffer (unknown id: \`[]\`)
        - \`dropped(id)\`: total messages dropped for that subscriber so far
      `,
      starter: 'export function createFanout({ maxBuffer }) {\n  // your code here\n}\n',
      solution: code`
        export function createFanout({ maxBuffer }) {
          const subs = new Map();
          return {
            subscribe(id) {
              subs.set(id, { buffer: [], dropped: 0 });
            },
            publish(msg) {
              let total = 0;
              for (const sub of subs.values()) {
                sub.buffer.push(msg);
                const over = sub.buffer.length - maxBuffer;
                if (over > 0) {
                  sub.buffer.splice(0, over);
                  sub.dropped += over;
                  total += over;
                }
              }
              return total;
            },
            drain(id) {
              const sub = subs.get(id);
              if (!sub) return [];
              const out = sub.buffer;
              sub.buffer = [];
              return out;
            },
            dropped(id) {
              return subs.get(id)?.dropped ?? 0;
            },
          };
        }
      `,
      tests: [
        t('slow subscriber loses oldest only', "assert.equal(typeof mod.createFanout, 'function', 'export createFanout'); const f = mod.createFanout({ maxBuffer: 2 }); f.subscribe('fast'); f.subscribe('slow'); assert.equal(f.publish('p1'), 0); assert.deepStrictEqual(f.drain('fast'), ['p1']); assert.equal(f.publish('p2'), 0); assert.equal(f.publish('p3'), 1); assert.deepStrictEqual(f.drain('fast'), ['p2', 'p3']); assert.deepStrictEqual(f.drain('slow'), ['p2', 'p3']); assert.equal(f.dropped('slow'), 1); assert.equal(f.dropped('fast'), 0);"),
        t('drain empties and unknown ids', "const f = mod.createFanout({ maxBuffer: 5 }); f.subscribe('a'); f.publish(1); f.drain('a'); assert.deepStrictEqual(f.drain('a'), []); assert.deepStrictEqual(f.drain('ghost'), []); assert.equal(f.dropped('ghost'), 0);"),
      ],
      hints: ['One Map of id to { buffer, dropped }.', 'After pushing, splice off buffer.length - maxBuffer items from the front.'],
      skills: ['realtime-transports', 'event-driven'],
      explanation:
        "Per-subscriber buffers isolate clients from each other: the fast client's view is unaffected by the slow one. The dropped counter is the observability hook, and in production it feeds a metric or tells the client it missed updates and should resync.",
    }),
    codeEx({
      slug: 'fanout-disconnect',
      title: 'Disconnect slow subscribers',
      prompt: code`
        When every message matters (an audit feed, chat history), dropping is wrong. Export \`createStrictFanout({ maxBuffer })\` with \`subscribe(id)\`, \`drain(id)\` (as before), \`isConnected(id)\`, and \`publish(msg)\`.
        \`publish\` appends to each subscriber. A subscriber whose buffer would exceed \`maxBuffer\` is **disconnected** instead: removed, with its buffer discarded and it does not receive this message. \`publish\` returns the array of ids disconnected by this call, in subscription order.
      `,
      starter: 'export function createStrictFanout({ maxBuffer }) {\n  // your code here\n}\n',
      solution: code`
        export function createStrictFanout({ maxBuffer }) {
          const subs = new Map();
          return {
            subscribe(id) {
              subs.set(id, []);
            },
            publish(msg) {
              const disconnected = [];
              for (const [id, buffer] of subs) {
                if (buffer.length + 1 > maxBuffer) disconnected.push(id);
                else buffer.push(msg);
              }
              for (const id of disconnected) subs.delete(id);
              return disconnected;
            },
            drain(id) {
              const buffer = subs.get(id);
              if (!buffer) return [];
              subs.set(id, []);
              return buffer;
            },
            isConnected(id) {
              return subs.has(id);
            },
          };
        }
      `,
      tests: [
        t('slow subscriber disconnected', "assert.equal(typeof mod.createStrictFanout, 'function', 'export createStrictFanout'); const f = mod.createStrictFanout({ maxBuffer: 2 }); f.subscribe('a'); f.subscribe('b'); f.subscribe('c'); f.publish(1); f.drain('a'); f.publish(2); f.drain('a'); assert.deepStrictEqual(f.publish(3), ['b', 'c']); assert.equal(f.isConnected('b'), false); assert.deepStrictEqual(f.drain('b'), []); assert.deepStrictEqual(f.drain('a'), [3]);"),
        t('no loss for connected subscribers', "const f = mod.createStrictFanout({ maxBuffer: 3 }); f.subscribe('x'); assert.deepStrictEqual(f.publish('m1'), []); f.publish('m2'); f.publish('m3'); assert.deepStrictEqual(f.drain('x'), ['m1', 'm2', 'm3']); assert.equal(f.isConnected('x'), true);"),
      ],
      hints: ['Collect ids to disconnect while looping, then delete them after the loop.', 'Check buffer.length + 1 > maxBuffer before pushing.'],
      skills: ['realtime-transports', 'event-driven'],
      explanation:
        'Disconnecting turns silent loss into an explicit event: the client sees the connection close, reconnects, and resumes (for example with Last-Event-ID) or resyncs. Deleting after the loop avoids changing the Map while iterating it, and makes the returned ids easy to log.',
    }),
    codeEx({
      slug: 'coalesce-buffer',
      title: 'Coalesce updates by key',
      prompt: code`
        Export \`coalesce(buffer, msg)\`. \`buffer\` is an array of \`{ key, value }\` updates. If an update with the same \`key\` is already buffered, replace it **in place** (keeping its position) with \`msg\`. Otherwise append \`msg\`.
        Return a new array and never mutate the input.
      `,
      starter: 'export function coalesce(buffer, msg) {\n  // your code here\n}\n',
      solution: code`
        export function coalesce(buffer, msg) {
          const i = buffer.findIndex((m) => m.key === msg.key);
          if (i === -1) return [...buffer, msg];
          return buffer.map((m, j) => (j === i ? msg : m));
        }
      `,
      tests: [
        t('replaces in place', "assert.equal(typeof mod.coalesce, 'function', 'export coalesce'); const b = [{ key: 'ACME', value: 10 }, { key: 'INIT', value: 3 }]; const n = mod.coalesce(b, { key: 'ACME', value: 12 }); assert.deepStrictEqual(n, [{ key: 'ACME', value: 12 }, { key: 'INIT', value: 3 }]); assert.equal(b[0].value, 10);"),
        t('appends new keys', "assert.deepStrictEqual(mod.coalesce([{ key: 'a', value: 1 }], { key: 'b', value: 2 }), [{ key: 'a', value: 1 }, { key: 'b', value: 2 }]);"),
        t('a stream collapses to one entry per key', "let b = []; for (const [key, value] of [['a', 1], ['b', 1], ['a', 2], ['a', 3], ['c', 1], ['b', 2]]) b = mod.coalesce(b, { key, value }); assert.deepStrictEqual(b, [{ key: 'a', value: 3 }, { key: 'b', value: 2 }, { key: 'c', value: 1 }]);"),
      ],
      hints: ['findIndex for the key, then map to replace or spread to append.'],
      skills: ['immutability', 'realtime-transports'],
      explanation:
        "Coalescing is lossless for state-like data: a slow client doesn't need every intermediate price, only the latest one per symbol. The buffer size is then bounded by the number of distinct keys instead of the message rate, which is why market-data and presence systems use it.",
    }),
    codeEx({
      slug: 'broadcaster-challenge',
      title: 'Challenge: a broadcaster with backpressure policies',
      difficulty: 3,
      prompt: code`
        Export \`createBroadcaster({ maxBuffer })\` where each subscriber chooses a policy:
        - \`subscribe(id, policy)\`, with policy \`'drop-oldest' | 'disconnect' | 'coalesce'\`. Unknown policies throw \`Error('unknown policy')\`.
        - \`publish(msg)\`, where msg is \`{ key, data }\`. For each subscriber in subscription order:
          - **coalesce**: if a buffered message has the same \`key\`, replace it in place. That never grows the buffer. Otherwise treat it like drop-oldest.
          - **drop-oldest**: append, and if the buffer exceeds maxBuffer, drop from the front.
          - **disconnect**: if appending would exceed maxBuffer, remove the subscriber and discard its buffer. Otherwise append.
          Return \`{ delivered, dropped, disconnected }\`: delivered counts subscribers that buffered the message (replacement counts as delivered), dropped counts messages dropped, and disconnected lists ids.
        - \`drain(id, n = Infinity)\`: remove and return up to \`n\` messages from the front of that buffer (unknown id: \`[]\`).
        - \`stats()\`: \`{ subscribers, buffered, dropped }\`, where buffered is the total across buffers and dropped is the lifetime total.
      `,
      starter: 'export function createBroadcaster({ maxBuffer }) {\n  // your code here\n}\n',
      solution: code`
        export function createBroadcaster({ maxBuffer }) {
          const policies = ['drop-oldest', 'disconnect', 'coalesce'];
          const subs = new Map();
          let lifetimeDropped = 0;
          return {
            subscribe(id, policy) {
              if (!policies.includes(policy)) throw new Error('unknown policy');
              subs.set(id, { policy, buffer: [] });
            },
            publish(msg) {
              let delivered = 0;
              let dropped = 0;
              const disconnected = [];
              for (const [id, sub] of subs) {
                if (sub.policy === 'coalesce') {
                  const i = sub.buffer.findIndex((m) => m.key === msg.key);
                  if (i !== -1) {
                    sub.buffer[i] = msg;
                    delivered++;
                    continue;
                  }
                }
                if (sub.policy === 'disconnect') {
                  if (sub.buffer.length + 1 > maxBuffer) {
                    disconnected.push(id);
                    continue;
                  }
                  sub.buffer.push(msg);
                  delivered++;
                  continue;
                }
                sub.buffer.push(msg);
                delivered++;
                const over = sub.buffer.length - maxBuffer;
                if (over > 0) {
                  sub.buffer.splice(0, over);
                  dropped += over;
                }
              }
              for (const id of disconnected) subs.delete(id);
              lifetimeDropped += dropped;
              return { delivered, dropped, disconnected };
            },
            drain(id, n = Infinity) {
              const sub = subs.get(id);
              if (!sub) return [];
              return sub.buffer.splice(0, Math.min(n, sub.buffer.length));
            },
            stats() {
              let buffered = 0;
              for (const sub of subs.values()) buffered += sub.buffer.length;
              return { subscribers: subs.size, buffered, dropped: lifetimeDropped };
            },
          };
        }
      `,
      tests: [
        t('three policies under pressure', "assert.equal(typeof mod.createBroadcaster, 'function', 'export createBroadcaster'); const b = mod.createBroadcaster({ maxBuffer: 2 }); b.subscribe('drop', 'drop-oldest'); b.subscribe('strict', 'disconnect'); b.subscribe('merge', 'coalesce'); assert.deepStrictEqual(b.publish({ key: 'A', data: 1 }), { delivered: 3, dropped: 0, disconnected: [] }); assert.deepStrictEqual(b.publish({ key: 'B', data: 1 }), { delivered: 3, dropped: 0, disconnected: [] }); assert.deepStrictEqual(b.publish({ key: 'A', data: 2 }), { delivered: 2, dropped: 1, disconnected: ['strict'] }); assert.deepStrictEqual(b.drain('drop'), [{ key: 'B', data: 1 }, { key: 'A', data: 2 }]); assert.deepStrictEqual(b.drain('merge'), [{ key: 'A', data: 2 }, { key: 'B', data: 1 }]); assert.deepStrictEqual(b.drain('strict'), []);"),
        t('coalesce falls back to drop-oldest for new keys', "const b = mod.createBroadcaster({ maxBuffer: 2 }); b.subscribe('m', 'coalesce'); b.publish({ key: 'a', data: 1 }); b.publish({ key: 'b', data: 1 }); const r = b.publish({ key: 'c', data: 1 }); assert.deepStrictEqual(r, { delivered: 1, dropped: 1, disconnected: [] }); assert.deepStrictEqual(b.drain('m').map((x) => x.key), ['b', 'c']);"),
        t('partial drain and stats', "const b = mod.createBroadcaster({ maxBuffer: 3 }); b.subscribe('x', 'drop-oldest'); b.subscribe('y', 'disconnect'); for (let i = 1; i <= 4; i++) b.publish({ key: 'k' + i, data: i }); assert.deepStrictEqual(b.stats(), { subscribers: 1, buffered: 3, dropped: 1 }); assert.deepStrictEqual(b.drain('x', 2).map((m) => m.data), [2, 3]); assert.deepStrictEqual(b.stats(), { subscribers: 1, buffered: 1, dropped: 1 }); assert.deepStrictEqual(b.drain('ghost'), []);"),
        t('unknown policy', "const b = mod.createBroadcaster({ maxBuffer: 1 }); assert.throws(() => b.subscribe('z', 'buffer-forever'), { message: 'unknown policy' });"),
        t('draining keeps a strict subscriber connected', "const b = mod.createBroadcaster({ maxBuffer: 1 }); b.subscribe('s', 'disconnect'); for (let i = 0; i < 5; i++) { assert.deepStrictEqual(b.publish({ key: 'k', data: i }).disconnected, []); assert.deepStrictEqual(b.drain('s'), [{ key: 'k', data: i }]); }"),
      ],
      hints: [
        'Store { policy, buffer } per subscriber in a Map and switch on the policy inside publish.',
        'Coalesce first looks for the same key. Only if none is found does it behave like drop-oldest.',
        'Collect disconnected ids during the loop and delete them afterwards. Use splice(0, n) for partial drains.',
      ],
      skills: ['realtime-transports', 'event-driven'],
      explanation:
        "Real broadcast servers (chat servers, market-data gateways, GraphQL subscription servers) must pick an overload behaviour per stream, because there is no single right answer. Lossy feeds can drop, lossless feeds must disconnect and let resume handle recovery, and state feeds coalesce. Modelling the policy per subscriber makes the trade-off explicit. Keeping every buffer bounded means one slow phone can never exhaust server memory.",
    }),
    codeEx({
      slug: 'room-hub',
      title: 'Room-based fan-out',
      reviewOf: `${C}/choosing-transports/broadcaster-challenge`,
      prompt: code`
        A chat server fans messages out per room rather than to everyone. Export \`createRoomHub({ maxBuffer })\` with:
        - \`join(clientId, room)\` and \`leave(clientId, room)\`. A client can be in several rooms. Each client has **one** outgoing buffer shared by all its rooms.
        - \`send(room, msg, { except } = {})\`: append \`{ room, msg }\` to the buffer of every member of \`room\` except the client id \`except\` (the sender), in join order. Buffers use drop-oldest at \`maxBuffer\`. Return the number of clients that received the message.
        - \`poll(clientId)\`: return and clear that client's buffer.
        - \`members(room)\`: array of member ids in join order.
        A client who left a room must not receive later messages for it. Rooms with no members disappear.
      `,
      starter: 'export function createRoomHub({ maxBuffer }) {\n  // your code here\n}\n',
      solution: code`
        export function createRoomHub({ maxBuffer }) {
          const rooms = new Map();
          const buffers = new Map();
          return {
            join(clientId, room) {
              if (!rooms.has(room)) rooms.set(room, []);
              const list = rooms.get(room);
              if (!list.includes(clientId)) list.push(clientId);
              if (!buffers.has(clientId)) buffers.set(clientId, []);
            },
            leave(clientId, room) {
              const list = rooms.get(room);
              if (!list) return;
              const next = list.filter((id) => id !== clientId);
              if (next.length) rooms.set(room, next);
              else rooms.delete(room);
            },
            send(room, msg, { except } = {}) {
              let count = 0;
              for (const id of rooms.get(room) ?? []) {
                if (id === except) continue;
                const buf = buffers.get(id);
                buf.push({ room, msg });
                if (buf.length > maxBuffer) buf.splice(0, buf.length - maxBuffer);
                count++;
              }
              return count;
            },
            poll(clientId) {
              const buf = buffers.get(clientId) ?? [];
              buffers.set(clientId, []);
              return buf;
            },
            members(room) {
              return [...(rooms.get(room) ?? [])];
            },
          };
        }
      `,
      tests: [
        t('per-room delivery excluding sender', "assert.equal(typeof mod.createRoomHub, 'function', 'export createRoomHub'); const h = mod.createRoomHub({ maxBuffer: 10 }); h.join('ana', 'lobby'); h.join('ben', 'lobby'); h.join('ben', 'dev'); h.join('cy', 'dev'); assert.equal(h.send('lobby', 'hi', { except: 'ana' }), 1); assert.equal(h.send('dev', 'build green'), 2); assert.deepStrictEqual(h.poll('ben'), [{ room: 'lobby', msg: 'hi' }, { room: 'dev', msg: 'build green' }]); assert.deepStrictEqual(h.poll('ana'), []); assert.deepStrictEqual(h.poll('ben'), []);"),
        t('leave stops delivery and empty rooms vanish', "const h = mod.createRoomHub({ maxBuffer: 10 }); h.join('a', 'r'); h.join('b', 'r'); h.leave('a', 'r'); assert.equal(h.send('r', 'x'), 1); assert.deepStrictEqual(h.poll('a'), []); assert.deepStrictEqual(h.members('r'), ['b']); h.leave('b', 'r'); assert.deepStrictEqual(h.members('r'), []); assert.equal(h.send('r', 'y'), 0);"),
        t('shared buffer drops oldest across rooms', "const h = mod.createRoomHub({ maxBuffer: 2 }); h.join('z', 'r1'); h.join('z', 'r2'); h.send('r1', 1); h.send('r2', 2); h.send('r1', 3); assert.deepStrictEqual(h.poll('z'), [{ room: 'r2', msg: 2 }, { room: 'r1', msg: 3 }]);"),
      ],
      hints: ['Keep a Map of room to member ids and a separate Map of client to buffer.', 'Skip the except id, push, then trim from the front past maxBuffer.'],
      skills: ['event-driven', 'realtime-transports'],
      explanation:
        'This review reuses the broadcaster\'s bounded-buffer fan-out, but adds routing by room and sender exclusion, as Socket.IO rooms do. One buffer per client (not per room) reflects reality: a client has one connection, so its backpressure limit covers everything sent to it.',
    }),
    explain({
      slug: 'explain-choose-transport',
      title: 'Explain: choosing a transport and handling slow subscribers',
      prompt: 'In 2–3 sentences, explain how you choose between polling, SSE and WebSockets for a feature, and what a broadcast server must do about slow subscribers.',
      solution:
        'Poll with ETags for rare changes, use SSE when the server pushes and the client mostly listens, and WebSockets when the client also sends frequent messages. A broadcaster gives each subscriber a bounded buffer with a policy (drop oldest, coalesce, disconnect), because one slow client would otherwise grow memory without limit.',
      rubric: [
        { id: 'choice', label: 'Matches polling to rare changes, SSE to server push, WebSockets to two-way traffic.' },
        { id: 'bounded', label: 'Gives each subscriber a bounded buffer with a named overflow policy.' },
        { id: 'why-memory', label: 'Says an unbounded buffer lets one slow client exhaust server memory.' },
      ],
      hints: ['Which direction does the data mostly flow?'],
      explanation: 'The simplest transport that fits the traffic direction wins, because it works with ordinary HTTP infrastructure. Fan-out then needs explicit limits, or the slowest client sets the server\'s memory use.',
      skills: ['realtime-architecture'],
    }),
  ]
);

export default module_('live-updates', 'Live Updates: SSE, Reconnects & Presence', [sseStreams, reconnect, presence, transports]);
