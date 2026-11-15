import { lesson, module_, codeEx, quiz, outputEx, code } from '../_lib.mjs';
import systemsView from './systems-view.mjs';

const C = 'realtime-events/sse-polling';
const t = (name, body) => ({ name, code: body });

// ---------- Lesson: sse-frames ----------

const sseFrames = lesson(
  'sse-frames',
  'Server-Sent Events frames',
  `
## Streaming over plain HTTP

**Server-Sent Events (SSE)** stream messages from server to client over one long-lived HTTP response with \`Content-Type: text/event-stream\`. The browser's \`EventSource\` API parses the stream, dispatches events, and **reconnects automatically**, sending the last event id it saw so the server can resume.

> No sockets are opened in this lesson: you format and parse the text protocol, and simulate requests and responses as plain objects. That text format is exactly what goes over the wire.

### The frame format

An event is a block of \`field: value\` lines ending with a **blank line**:

\`\`\`text
id: 42
event: price
data: {"symbol":"ACME","price":12.5}

\`\`\`

- \`data\` can repeat. The client joins multiple data lines with \`\\n\`.
- \`event\` sets the event type (the default is \`message\`).
- \`id\` sets the last event id. The client remembers it and sends it back as the \`Last-Event-ID\` header when it reconnects.
- \`retry\` tells the client how many milliseconds to wait before reconnecting.
- Lines starting with \`:\` are comments, often sent as keep-alives.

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

Line by line: optional fields are written only when present. Non-string data is JSON-encoded. Multi-line text is split so that **each line gets its own \`data:\` prefix**. A raw newline inside a single data line would end the field early and corrupt the stream. The final extra \`\\n\` produces the blank line that dispatches the event.

### Resuming

Because events carry ids, a reconnecting client sends \`Last-Event-ID: 41\` and the server replays everything after 41. If the server no longer has 41 (the log was trimmed), it should tell the client to reset and reload state.

### Common mistakes

- Forgetting the blank line, so the client buffers forever and never dispatches anything.
- Writing data containing raw newlines in a single \`data:\` line.
- Parsing chunks as if each one were a whole event. TCP can split a frame anywhere.
- Ignoring \`Last-Event-ID\`, so every reconnect loses the events sent while the client was away.
`,
  [
    quiz({
      slug: 'quiz-blank-line',
      prompt: 'A server writes `data: hello\\n` to an SSE response and then nothing else for a minute. When does the browser fire the message event?',
      options: [
        'Not until a blank line arrives to end the event',
        'Immediately, when the data line arrives from the server',
        'After the retry interval',
        'Only when the connection closes',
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
        'A new GET request with the header `Last-Event-ID: 1041`',
        'A POST with the missed event ids in the body',
        'Nothing extra: the server must track each client itself',
        'A WebSocket upgrade request',
      ],
      answer: 0,
      hints: ['The id field exists for exactly this purpose.'],
      explanation:
        'EventSource remembers the last id it saw and sends it in the Last-Event-ID request header when reconnecting. The server can then replay what was missed. That resume contract is built into the protocol, which is a big advantage over hand-rolled streaming.',
    }),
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
    codeEx({
      slug: 'parser-state',
      title: 'Track lastEventId and retry',
      prompt: code`
        Export \`createSSEClientState()\` returning \`{ feed(block), lastEventId, retryMs }\` (the last two as getters). \`feed\` takes one complete block of text (no trailing blank line) and returns the dispatched event \`{ event, data, id }\` or \`null\`.
        Spec rules:
        - An \`id\` field updates \`lastEventId\` even if the block has no data. The id persists across later events that don't carry one, and each dispatched event's \`id\` is the current \`lastEventId\`.
        - A \`retry\` field whose value is all ASCII digits sets \`retryMs\` to that number. Other retry values are ignored. Initial values: \`lastEventId = ''\`, \`retryMs = 3000\`.
      `,
      starter: 'export function createSSEClientState() {\n  // your code here\n}\n',
      solution: code`
        export function createSSEClientState() {
          let lastEventId = '';
          let retryMs = 3000;
          return {
            feed(block) {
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
            },
            get lastEventId() {
              return lastEventId;
            },
            get retryMs() {
              return retryMs;
            },
          };
        }
      `,
      tests: [
        t('id persists across events', "assert.equal(typeof mod.createSSEClientState, 'function', 'export createSSEClientState'); const s = mod.createSSEClientState(); assert.equal(s.lastEventId, ''); assert.deepStrictEqual(s.feed('id: 10\\ndata: a'), { event: 'message', data: 'a', id: '10' }); assert.deepStrictEqual(s.feed('data: b'), { event: 'message', data: 'b', id: '10' }); assert.equal(s.lastEventId, '10');"),
        t('id without data still updates', "const s = mod.createSSEClientState(); assert.equal(s.feed('id: 77'), null); assert.equal(s.lastEventId, '77');"),
        t('retry handling', "const s = mod.createSSEClientState(); assert.equal(s.retryMs, 3000); s.feed('retry: 1500'); assert.equal(s.retryMs, 1500); s.feed('retry: soon'); s.feed('retry: -5'); s.feed('retry: 1.5'); assert.equal(s.retryMs, 1500);"),
      ],
      hints: ['Keep lastEventId and retryMs in closure variables and update them while scanning lines.', 'Validate retry with /^[0-9]+$/.'],
      skills: ['sse-protocol', 'closures'],
      explanation:
        "lastEventId is connection state, not per-event state. That is what lets the client resume correctly after a burst of id-less events. Ignoring malformed retry values (instead of producing NaN) keeps a buggy server from breaking the client's reconnect timing.",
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
      reviewOf: `${C}/sse-frames/sse-endpoint-challenge`,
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
        t("comments skipped, a non-numeric retry ignored, the id carries over", "const c = mod.createEventSourceClient({ url: '/s' }); assert.deepStrictEqual(c.receive(': hi\\nretry: 2x\\nid: 7\\ndata: a\\n\\ndata: b\\n\\n'), [{ event: 'message', data: 'a', id: '7' }, { event: 'message', data: 'b', id: '7' }]); assert.deepStrictEqual(c.reconnectRequest(), { url: '/s', headers: { 'last-event-id': '7' }, delayMs: 3000 }); assert.deepStrictEqual(mod.createEventSourceClient({ url: '/x' }).reconnectRequest(), { url: '/x', headers: {}, delayMs: 3000 });"),
      ],
      hints: ['Reuse the block parser with closure state for lastEventId and retryMs.', 'Only complete blocks update lastEventId, because partial ones stay in the buffer.'],
      skills: ['sse-protocol', 'backoff-retry'],
      explanation:
        "This review approaches the resume contract from the client side. The subtle test is the partial block: its id line was received but the event never completed, so resuming from it would skip that event forever. Because ids are applied only when a whole block is parsed, the client resumes from the last event it actually dispatched. Together with the endpoint challenge, that gives a gap-free stream across reconnects.",
    }),
  ]
);

// ---------- Lesson: choosing-transports ----------

const transports = lesson(
  'choosing-transports',
  'Polling vs SSE vs WebSockets & fan-out',
  `
## Picking a transport

Three common ways to get fresh data to a browser:

| | Polling | Server-Sent Events | WebSockets |
|---|---|---|---|
| Direction | client asks | server to client | both ways |
| Transport | normal requests | one long HTTP response | upgraded TCP connection |
| Reconnect and resume | trivial | built in (\`Last-Event-ID\`) | you build it |
| Best for | infrequent changes, simple infra | feeds, notifications, dashboards, AI token streams | chat, games, collaborative editing |

Rules of thumb: if updates are rare (minutes apart), **poll**, ideally with conditional requests (\`ETag\` / \`If-None-Match\` returning \`304 Not Modified\`) so unchanged polls are cheap. If the server pushes and the client mostly listens, use **SSE**. If the client sends frequent low-latency messages too, use **WebSockets**.

### Fan-out and backpressure

A broadcast server sends each event to many subscribers, which is called **fan-out**. Some subscribers are slow (a phone on a bad network), and their outgoing buffer grows. Unbounded buffers turn one slow client into a memory leak, so every subscriber gets a **bounded** buffer and a **policy** for when it fills:

- **drop-oldest**: discard stale messages. Fine for "latest price" feeds.
- **disconnect**: close the slow client and let it reconnect and resync. Right when every message matters.
- **coalesce**: replace an older buffered update for the same key with the newer one. Ideal for state updates where only the latest value per key matters.

\`\`\`js
function enqueue(buffer, msg, maxBuffer) {
  const next = [...buffer, msg];
  const dropped = Math.max(0, next.length - maxBuffer);
  return { buffer: next.slice(dropped), dropped };   // drop-oldest
}

enqueue(['p1', 'p2', 'p3'], 'p4', 3); // { buffer: ['p2', 'p3', 'p4'], dropped: 1 }
\`\`\`

Line by line: the new message is appended to a copy of the buffer. Anything beyond \`maxBuffer\` is counted from the front (the oldest) and sliced off. The count is returned so the server can monitor how much each client is losing.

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
        'Poll a status endpoint every few seconds (with backoff), and stop when it reports done',
        'Open a WebSocket per user for the duration of the session, so the report can be pushed',
        'Keep an SSE stream open for every visitor of every page',
        'Ask the user to refresh the page manually',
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
        t("rule order and needsResume on its own", "assert.equal(mod.chooseTransport({ clientMessagesPerMinute: 11, serverUpdatesPerMinute: 100, needsResume: true }), 'websocket'); assert.equal(mod.chooseTransport({ clientMessagesPerMinute: 0, serverUpdatesPerMinute: 0, needsResume: true }), 'sse'); assert.equal(mod.chooseTransport({ clientMessagesPerMinute: 10, serverUpdatesPerMinute: 0.5, needsResume: false }), 'polling');"),
      ],
      hints: ['Check the rules in the order given. The first match wins.', "`if (clientMessagesPerMinute > 10) return 'websocket'; if (serverUpdatesPerMinute >= 1 || needsResume) return 'sse'; return 'polling';` Exactly 10 client messages is not enough for a WebSocket."],
      skills: ['realtime-transports'],
      explanation:
        'Encoding the decision as an ordered rule list makes the trade-off explicit and reviewable. Real choices also weigh infrastructure (some proxies buffer SSE, and some corporate networks block WebSockets) and browser connection limits. The core question is still who talks, and how often.',
    }),
    codeEx({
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
    }),
    codeEx({
      slug: 'adaptive-poll',
      title: 'Adaptive poll interval',
      prompt: code`
        Export \`nextPollDelay(prevDelay, outcome, { min, max })\`. \`outcome\` is \`'changed' | 'unchanged' | 'error'\`:
        - changed: \`min\`
        - unchanged: \`min(max, prevDelay * 2)\`
        - error: \`min(max, prevDelay * 4)\` (back off harder when the server is struggling)
        The result must never be below \`min\`. Unknown outcomes throw \`Error('unknown outcome')\`.
      `,
      starter: 'export function nextPollDelay(prevDelay, outcome, { min, max }) {\n  // your code here\n}\n',
      solution: code`
        export function nextPollDelay(prevDelay, outcome, { min, max }) {
          const base = Math.max(prevDelay, min);
          if (outcome === 'changed') return min;
          if (outcome === 'unchanged') return Math.min(max, base * 2);
          if (outcome === 'error') return Math.min(max, base * 4);
          throw new Error('unknown outcome');
        }
      `,
      tests: [
        t('outcomes', "assert.equal(typeof mod.nextPollDelay, 'function', 'export nextPollDelay'); const o = { min: 1000, max: 30000 }; assert.equal(mod.nextPollDelay(4000, 'changed', o), 1000); assert.equal(mod.nextPollDelay(4000, 'unchanged', o), 8000); assert.equal(mod.nextPollDelay(4000, 'error', o), 16000); assert.equal(mod.nextPollDelay(20000, 'error', o), 30000);"),
        t('never below min', "assert.equal(mod.nextPollDelay(0, 'unchanged', { min: 500, max: 5000 }), 1000);"),
        t('unknown outcome', "assert.throws(() => mod.nextPollDelay(1, 'meh', { min: 1, max: 2 }), { message: 'unknown outcome' });"),
      ],
      hints: ['Clamp prevDelay up to min before multiplying.', "`const p = Math.max(min, prevDelay)`; changed returns `min`, unchanged `Math.min(max, p * 2)`, error `Math.min(max, p * 4)`."],
      skills: ['realtime-transports', 'backoff-retry'],
      explanation:
        'Adaptive polling is backoff applied to "nothing new" as well as to errors. Reacting to errors more strongly means a struggling server sheds load quickly, while a change snaps clients back to responsive polling. Clamping to min guards against a zero or missing previous delay turning into a tight loop.',
    }),
    codeEx({
      slug: 'long-poll',
      title: 'Long-poll cursor responses',
      prompt: code`
        Long polling holds a request open until data exists. The data side is a cursor read. Export \`longPollRead(log, cursor, limit)\`. \`log\` is an ascending array of \`{ seq, data }\` and \`cursor\` is the last seq the client has seen (0 for none).
        Return \`{ status: 200, events, cursor }\` with up to \`limit\` events where \`seq > cursor\`, and \`cursor\` set to the last returned seq. If there are none, return \`{ status: 204, events: [], cursor }\` with the cursor unchanged (the server would keep the request open and retry this read when new data arrives).
      `,
      starter: 'export function longPollRead(log, cursor, limit) {\n  // your code here\n}\n',
      solution: code`
        export function longPollRead(log, cursor, limit) {
          const events = log.filter((e) => e.seq > cursor).slice(0, limit);
          if (events.length === 0) return { status: 204, events: [], cursor };
          return { status: 200, events, cursor: events[events.length - 1].seq };
        }
      `,
      tests: [
        t('pages through the log', "assert.equal(typeof mod.longPollRead, 'function', 'export longPollRead'); const log = [1, 2, 3, 4, 5].map((seq) => ({ seq, data: 'd' + seq })); const r1 = mod.longPollRead(log, 0, 2); assert.deepStrictEqual(r1, { status: 200, events: [{ seq: 1, data: 'd1' }, { seq: 2, data: 'd2' }], cursor: 2 }); const r2 = mod.longPollRead(log, r1.cursor, 10); assert.deepStrictEqual(r2.events.map((e) => e.seq), [3, 4, 5]); assert.equal(r2.cursor, 5);"),
        t('nothing new', "assert.deepStrictEqual(mod.longPollRead([{ seq: 1, data: 'x' }], 1, 5), { status: 204, events: [], cursor: 1 });"),
        t("gaps in seq, and a cursor past the end", "const log = [{ seq: 2, data: 'a' }, { seq: 5, data: 'b' }, { seq: 9, data: 'c' }]; assert.deepStrictEqual(mod.longPollRead(log, 3, 10), { status: 200, events: [{ seq: 5, data: 'b' }, { seq: 9, data: 'c' }], cursor: 9 }); assert.deepStrictEqual(mod.longPollRead(log, 50, 10), { status: 204, events: [], cursor: 50 });"),
      ],
      hints: ['filter by seq > cursor, then slice to limit.', 'The new cursor is the seq of the last returned event.'],
      skills: ['pagination', 'realtime-transports'],
      explanation:
        'A long-poll endpoint is cursor pagination with a wait: the client always sends the last seq it saw, so lost responses or reconnects never skip or duplicate events. 204 No Content cleanly signals "nothing yet, ask again" without inventing a custom body.',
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
        t("drops are counted per subscriber", "const f = mod.createFanout({ maxBuffer: 1 }); f.subscribe('a'); f.subscribe('b'); assert.equal(f.publish(1), 0); assert.equal(f.publish(2), 2); f.drain('a'); assert.equal(f.publish(3), 1); assert.deepStrictEqual(f.drain('a'), [3]); assert.deepStrictEqual(f.drain('b'), [3]); assert.equal(f.dropped('a'), 1); assert.equal(f.dropped('b'), 2);"),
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
        t("draining keeps a subscriber connected; a disconnected one gets nothing more", "const f = mod.createStrictFanout({ maxBuffer: 2 }); f.subscribe('fast'); f.subscribe('slow'); f.publish(1); f.publish(2); f.drain('fast'); assert.deepStrictEqual(f.publish(3), ['slow']); assert.equal(f.isConnected('slow'), false); assert.deepStrictEqual(f.drain('slow'), []); assert.deepStrictEqual(f.publish(4), []); assert.deepStrictEqual(f.drain('fast'), [3, 4]);"),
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
      hints: ['findIndex for the key, then map to replace or spread to append.', "`const i = buffer.findIndex((u) => u.key === msg.key); return i === -1 ? [...buffer, msg] : buffer.map((u, j) => (j === i ? msg : u));`"],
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
  ]
);

export default module_('sse-polling', 'SSE, Polling & Fan-Out', [sseFrames, transports, systemsView]);
