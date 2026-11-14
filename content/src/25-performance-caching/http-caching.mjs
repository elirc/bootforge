import { lesson, module_, codeEx, quiz, outputEx, code } from '../_lib.mjs';
import { drills, starter } from './_perf.mjs';
import systemsView from './systems-view.mjs';
import { finish } from './reinforce.mjs';

const C = 'performance-caching/http-caching';

const FNV = `function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}`;

// ---------- Lesson: etags-304 ----------

const etags304 = lesson(
  'etags-304',
  'ETags, Validators and 304 Not Modified',
  `
**Retrieve from course 15:** an ETag names one version of a resource, and a write that sends it back in \`If-Match\` gets 412 when someone changed the resource first ([ETags and idempotency keys](/lesson/fullstack-crud/api-patterns/caching-idempotency)). The first item checks that; this lesson covers the read side: revalidation with \`If-None-Match\`, weak comparison, and what a 304 does and does not save.

## Do not resend what the client already has

An HTTP cache (the browser, a CDN, a proxy) can keep a response and reuse it. When its copy may be stale, it **revalidates** instead of downloading it again. It asks the server "has this changed since the version I have?" and, if not, the server answers **304 Not Modified** with **no body**.

The question is asked through **validators**:

- **ETag**: an opaque version tag the server sends, usually a hash of the body, for example \`ETag: "4f9f2cab"\`. The client echoes it back in \`If-None-Match\`.
- **Last-Modified**: a timestamp, echoed back in \`If-Modified-Since\`. It only has one-second precision.

\`If-None-Match\` can hold a **list** of tags (\`"a", "b"\`) or \`*\`. It uses **weak comparison**: a \`W/\` prefix (meaning "semantically equivalent, not byte-identical") is ignored, so \`W/"v1"\` matches \`"v1"\`. When \`If-None-Match\` is present, a server must ignore \`If-Modified-Since\`.

Every exercise here uses **simulated** request and response objects (no real server): \`req = { method, url, headers }\` with lower-case header names, and \`res = { status, headers, body }\`.

\`\`\`js
function conditionalGet(req, body, etag) {
  const inm = req.headers['if-none-match'];
  const tags = inm ? inm.split(',').map((t) => t.trim().replace(/^W\\//, '')) : [];
  const current = etag.replace(/^W\\//, '');
  if (tags.includes('*') || tags.includes(current)) {
    return { status: 304, headers: { etag }, body: '' };   // the client's copy is current
  }
  return { status: 200, headers: { etag }, body };          // send the full representation
}

conditionalGet({ method: 'GET', url: '/a', headers: { 'if-none-match': 'W/"x1"' } }, 'hello', '"x1"');
// { status: 304, headers: { etag: '"x1"' }, body: '' }
\`\`\`

Line by line: we split the header into tags and strip any \`W/\` prefix from both sides (weak comparison). If a tag matches, or the client sent \`*\`, we answer 304 with the ETag but no body, and the client reuses its stored copy. Otherwise we send 200 with the body **and** the ETag, so that next time the client can ask conditionally. A 304 saves the bandwidth of the body, **not the round trip**: the client still waits for the server's answer. Only freshness (\`max-age\`, next lesson) lets a client skip the request entirely. The server may also still do the work to compute the ETag, unless the ETag is stored alongside the data.

### Common mistakes

- Sending a body with a 304. It must be empty.
- Comparing the raw header string to the ETag, which breaks on lists, whitespace and \`W/\`.
- Generating ETags from something non-deterministic (a timestamp, \`Math.random\`), so they never match.
- Using weak comparison for \`If-Match\` on writes. Writes need **strong** comparison.
`,
  finish('http-caching/etags-304', [
    quiz({
      slug: 'quiz-304-body',
      prompt: 'A server determines that the client\'s cached copy is current. What does a correct 304 response contain?',
      options: [
        'Status 304, the ETag and other validators, and an empty body',
        'Status 304 and the full body again, so the client can compare the bytes',
        'Status 200 with an empty body, which tells the client to keep its copy',
        'Status 304 with the new ETag in the body so the client can store it',
      ],
      answer: 0,
      hints: ['The point of a 304 is to avoid sending something.'],
      explanation:
        '304 Not Modified tells the client to reuse its stored representation, so it carries no body. Including the ETag (and headers like Cache-Control) lets the client refresh its metadata. Resending the body defeats the purpose, and a 200 with an empty body would overwrite the cache with nothing.',
    }),
    quiz({
      slug: 'quiz-weak-etag',
      prompt: 'The server\'s current ETag is `"v7"`. A request arrives with `If-None-Match: W/"v7"`. Should the server answer 304?',
      options: [
        'Yes: If-None-Match uses weak comparison, which ignores W/',
        'No: W/"v7" and "v7" are different strings, so the tags do not match',
        'Only if the request also carries an If-Modified-Since date that is satisfied',
        'No: weak ETags are only valid in responses, never in request headers',
      ],
      answer: 0,
      hints: ["Which comparison function does HTTP use for If-None-Match?"],
      explanation:
        'For GET revalidation, HTTP uses weak comparison: two tags match if their opaque values are equal, whatever the W/ flags. So W/"v7" matches "v7" and the server returns 304. Strong comparison, where a W/ tag never matches, is reserved for If-Match on state-changing requests.',
    }),
    outputEx({
      slug: 'output-etag-hash',
      code:
        FNV +
        '\n' +
        code`
          const etag = (body) => '"' + fnv1a(body) + '"';
          console.log(etag('hello'));
          console.log(etag('hello') === etag('hello'));
          console.log(etag('hello!'));
        `,
      hints: ['The same input always hashes to the same value. One extra character changes everything.'],
      explanation:
        'FNV-1a is deterministic, so "hello" always gives "4f9f2cab", and comparing two computations prints true. Adding "!" produces a completely different tag. A content hash makes a good ETag: it changes exactly when the body changes, and every server instance computes the same value.',
    }),
    outputEx({
      slug: 'output-inm-parse',
      code: code`
        const header = '"a1", W/"b2" ,   "c3"';
        const tags = header.split(',').map((t) => t.trim());
        console.log(tags.length, tags.join('|'));
        console.log(tags.map((t) => t.replace(/^W\\//, '')).includes('"b2"'));
        console.log(header.includes('"b2"'), header === '"b2"');
      `,
      difficulty: 2,
      hints: ['trim removes the irregular spaces around each tag.', 'The W/ prefix is stripped before comparing.'],
      explanation:
        'Splitting on commas and trimming gives three clean tags: "a1", W/"b2" and "c3". After stripping W/, the list includes "b2", which is the weak-comparison match. The last line shows why raw string checks fail. A substring check happens to work here but would also match a tag like "b22". Comparing the whole header against one tag is false.',
    }),
    ...drills(
      [
        {
          slug: 'make-etag',
          title: 'A content-hash ETag',
          prompt: code`
            Export \`makeEtag(body)\` returning a strong ETag: a double-quoted, 8-character, zero-padded lower-case hex FNV-1a 32-bit hash of the string.
            FNV-1a: start with \`h = 0x811c9dc5\`. For each char code c: \`h ^= c; h = Math.imul(h, 0x01000193) >>> 0\`. Example: \`makeEtag('hello')\` returns \`'"4f9f2cab"'\`.
          `,
          starter: starter('makeEtag(body)'),
          sol: "export function makeEtag(body) {\n  let h = 0x811c9dc5;\n  for (let i = 0; i < body.length; i++) {\n    h ^= body.charCodeAt(i);\n    h = Math.imul(h, 0x01000193) >>> 0;\n  }\n  return '\"' + h.toString(16).padStart(8, '0') + '\"';\n}",
          tests: [
            { name: 'known values', code: "assert.equal(typeof mod.makeEtag, 'function', 'export makeEtag'); assert.equal(mod.makeEtag('hello'), '\"4f9f2cab\"'); assert.equal(mod.makeEtag('abc'), '\"1a47e90b\"');" },
            { name: 'empty body is padded offset basis', code: "assert.equal(mod.makeEtag(''), '\"811c9dc5\"');" },
            { name: 'deterministic and sensitive', code: "assert.equal(mod.makeEtag('{\"id\":1}'), mod.makeEtag('{\"id\":1}')); assert.notEqual(mod.makeEtag('hello'), mod.makeEtag('hello!')); assert.match(mod.makeEtag('x'), /^\"[0-9a-f]{8}\"$/);" },
          ],
          hints: ['`>>> 0` keeps h an unsigned 32-bit number after each multiply.', 'Use padStart(8, "0") so short hashes keep their leading zeros.'],
          why: 'A content hash makes an ETag that every server replica agrees on without coordination, and it changes exactly when the bytes change. FNV-1a is not cryptographic, which is fine because ETags only need to detect change, not resist attackers. The quotes are part of the ETag syntax, so leaving them out breaks comparison with what clients send back.',
          skills: ['http-semantics'],
        },
        {
          slug: 'parse-if-none-match',
          title: 'Parse If-None-Match',
          prompt: 'Export `parseIfNoneMatch(header)` returning an array of the trimmed entity tags in the header, in order, keeping any `W/` prefix. A missing or blank header returns `[]`, and `\'*\'` returns `[\'*\']`. Empty entries from stray commas are skipped. Assume tags contain no commas.',
          starter: starter('parseIfNoneMatch(header)'),
          sol: "export function parseIfNoneMatch(header) {\n  if (!header) return [];\n  return header\n    .split(',')\n    .map((t) => t.trim())\n    .filter((t) => t !== '');\n}",
          tests: [
            { name: 'list with spaces and weak tags', code: "assert.equal(typeof mod.parseIfNoneMatch, 'function', 'export parseIfNoneMatch'); assert.deepStrictEqual(mod.parseIfNoneMatch(' \"a\",W/\"b\" ,  \"c\"'), ['\"a\"', 'W/\"b\"', '\"c\"']);" },
            { name: 'missing, blank and star', code: "assert.deepStrictEqual(mod.parseIfNoneMatch(undefined), []); assert.deepStrictEqual(mod.parseIfNoneMatch('   '), []); assert.deepStrictEqual(mod.parseIfNoneMatch('*'), ['*']);" },
            { name: 'stray commas', code: "assert.deepStrictEqual(mod.parseIfNoneMatch('\"a\",,\"b\",'), ['\"a\"', '\"b\"']);" },
          ],
          hints: ['split, trim, then filter out empty strings.'],
          why: 'Header values are written by many different clients and proxies, so whitespace and stray commas are normal. Normalizing to a clean array keeps the comparison logic simple and correct. Keeping the W/ prefix here and deciding how to compare later separates parsing from policy.',
          skills: ['http-semantics'],
        },
        {
          slug: 'etag-matches',
          title: 'Weak comparison for If-None-Match',
          prompt: 'Export `etagMatches(ifNoneMatch, etag)` returning `true` if the header (possibly a list, possibly `*`) matches the current `etag` under **weak comparison** (ignore a leading `W/` on both sides). `*` matches any current etag. A missing header or a missing etag returns `false`.',
          starter: starter('etagMatches(ifNoneMatch, etag)'),
          sol: "export function etagMatches(ifNoneMatch, etag) {\n  if (!ifNoneMatch || !etag) return false;\n  const strip = (t) => t.replace(/^W\\//, '');\n  const current = strip(etag);\n  return ifNoneMatch\n    .split(',')\n    .map((t) => t.trim())\n    .some((t) => t === '*' || (t !== '' && strip(t) === current));\n}",
          tests: [
            { name: 'weak comparison both ways', code: "assert.equal(typeof mod.etagMatches, 'function', 'export etagMatches'); assert.equal(mod.etagMatches('W/\"v1\"', '\"v1\"'), true); assert.equal(mod.etagMatches('\"v1\"', 'W/\"v1\"'), true); assert.equal(mod.etagMatches('\"v1\"', '\"v2\"'), false);" },
            { name: 'lists and star', code: "assert.equal(mod.etagMatches('\"a\", \"b\", \"c\"', '\"b\"'), true); assert.equal(mod.etagMatches('*', '\"anything\"'), true); assert.equal(mod.etagMatches('\"b22\"', '\"b2\"'), false);" },
            { name: 'missing pieces', code: "assert.equal(mod.etagMatches(undefined, '\"a\"'), false); assert.equal(mod.etagMatches('*', null), false);" },
          ],
          hints: ['Strip `W/` with a regex anchored at the start.', 'Compare whole tags, never substrings.'],
          why: 'Weak comparison is the rule for GET revalidation. A gzip-encoded and a plain response may carry W/ tags for the same content, and either should validate. Comparing whole parsed tags rather than substrings avoids "b2" falsely matching "b22". `*` only matches when a current representation exists.',
          skills: ['http-semantics'],
        },
        {
          slug: 'conditional-get',
          title: 'Answer a conditional GET',
          prompt: code`
            Export \`conditionalGet(req, body, etag)\`. For GET and HEAD requests whose \`if-none-match\` header matches \`etag\` (weak comparison, lists, \`*\`), return
            \`{ status: 304, headers: { etag }, body: '' }\`. Otherwise return \`{ status: 200, headers: { etag }, body }\`, except that a HEAD request gets \`body: ''\`.
            Other methods always get the 200 shape with the body.
          `,
          starter: starter('conditionalGet(req, body, etag)'),
          sol: "export function conditionalGet(req, body, etag) {\n  const strip = (t) => t.replace(/^W\\//, '');\n  const inm = req.headers['if-none-match'];\n  const tags = inm ? inm.split(',').map((t) => t.trim()) : [];\n  const safe = req.method === 'GET' || req.method === 'HEAD';\n  if (safe && tags.some((t) => t === '*' || strip(t) === strip(etag))) {\n    return { status: 304, headers: { etag }, body: '' };\n  }\n  return { status: 200, headers: { etag }, body: req.method === 'HEAD' ? '' : body };\n}",
          tests: [
            { name: '200 then 304', code: "assert.equal(typeof mod.conditionalGet, 'function', 'export conditionalGet'); const first = mod.conditionalGet({ method: 'GET', url: '/a', headers: {} }, 'hello', '\"x1\"'); assert.deepStrictEqual(first, { status: 200, headers: { etag: '\"x1\"' }, body: 'hello' }); const again = mod.conditionalGet({ method: 'GET', url: '/a', headers: { 'if-none-match': first.headers.etag } }, 'hello', '\"x1\"'); assert.deepStrictEqual(again, { status: 304, headers: { etag: '\"x1\"' }, body: '' });" },
            { name: 'stale tag gets the full body', code: "const r = mod.conditionalGet({ method: 'GET', url: '/a', headers: { 'if-none-match': '\"old\", W/\"older\"' } }, 'new body', '\"x2\"'); assert.equal(r.status, 200); assert.equal(r.body, 'new body');" },
            { name: 'HEAD never has a body', code: "const r = mod.conditionalGet({ method: 'HEAD', url: '/a', headers: {} }, 'hello', '\"x1\"'); assert.deepStrictEqual(r, { status: 200, headers: { etag: '\"x1\"' }, body: '' }); assert.equal(mod.conditionalGet({ method: 'HEAD', url: '/a', headers: { 'if-none-match': '*' } }, 'hello', '\"x1\"').status, 304);" },
            { name: 'unsafe methods are not turned into 304', code: "const r = mod.conditionalGet({ method: 'POST', url: '/a', headers: { 'if-none-match': '\"x1\"' } }, 'created', '\"x1\"'); assert.equal(r.status, 200); assert.equal(r.body, 'created');" },
          ],
          hints: ['Decide "is this a safe method AND does the tag match?" first.', 'Always include the ETag, both on 200 and on 304.'],
          why: 'Echoing the ETag on every 200 is what makes the next request conditional. The 304 branch is where the bandwidth saving happens. Limiting 304s to GET and HEAD follows the spec: for unsafe methods, a matching If-None-Match means "precondition failed" (412), never "use your cached copy".',
          skills: ['http-semantics', 'caching'],
        },
        {
          slug: 'not-modified-since',
          title: 'If-Modified-Since at second precision',
          prompt: code`
            Export \`notModifiedSince(req, lastModifiedMs)\` returning \`true\` when a GET or HEAD request carries an \`if-modified-since\` HTTP date and the resource has **not** changed after it.
            HTTP dates have one-second precision, so floor \`lastModifiedMs\` to a whole second before comparing: not modified means \`floored <= Date.parse(header)\`.
            A missing or unparsable header, or any other method, returns \`false\`.
          `,
          starter: starter('notModifiedSince(req, lastModifiedMs)'),
          sol: "export function notModifiedSince(req, lastModifiedMs) {\n  if (req.method !== 'GET' && req.method !== 'HEAD') return false;\n  const header = req.headers['if-modified-since'];\n  if (!header) return false;\n  const since = Date.parse(header);\n  if (Number.isNaN(since)) return false;\n  return Math.floor(lastModifiedMs / 1000) * 1000 <= since;\n}",
          tests: [
            { name: 'unchanged within the same second', code: "assert.equal(typeof mod.notModifiedSince, 'function', 'export notModifiedSince'); const lm = Date.UTC(2026, 0, 15, 10, 0, 0, 750); const req = { method: 'GET', url: '/r', headers: { 'if-modified-since': 'Thu, 15 Jan 2026 10:00:00 GMT' } }; assert.equal(mod.notModifiedSince(req, lm), true, '10:00:00.750 is the same HTTP second');" },
            { name: 'modified later', code: "const lm = Date.UTC(2026, 0, 15, 10, 0, 1); const req = { method: 'GET', url: '/r', headers: { 'if-modified-since': 'Thu, 15 Jan 2026 10:00:00 GMT' } }; assert.equal(mod.notModifiedSince(req, lm), false);" },
            { name: 'bad or missing header, wrong method', code: "const lm = 0; assert.equal(mod.notModifiedSince({ method: 'GET', url: '/', headers: { 'if-modified-since': 'yesterday-ish' } }, lm), false); assert.equal(mod.notModifiedSince({ method: 'GET', url: '/', headers: {} }, lm), false); assert.equal(mod.notModifiedSince({ method: 'PUT', url: '/', headers: { 'if-modified-since': 'Thu, 15 Jan 2026 10:00:00 GMT' } }, lm), false);" },
          ],
          hints: ['Math.floor(ms / 1000) * 1000 drops the milliseconds.', 'Date.parse returns NaN for garbage, so check it.'],
          why: 'Last-Modified is the older, coarser validator. Because HTTP dates drop milliseconds, a resource modified at 10:00:00.750 is advertised as 10:00:00. Without flooring, the server would think the client\'s copy is 750 ms old and resend the body on every request. Rejecting unparsable dates rather than guessing keeps a malformed header from producing a false 304.',
          skills: ['http-semantics', 'timestamps'],
        },
        {
          slug: 'validator-precedence',
          title: 'If-None-Match beats If-Modified-Since',
          prompt: code`
            Export \`isNotModified(req, { etag, lastModifiedMs })\` for GET and HEAD requests (other methods return \`false\`).
            If the request has \`if-none-match\`, the answer is **only** whether it matches \`etag\` (weak comparison, lists, \`*\`), and \`if-modified-since\` is ignored.
            Otherwise, use \`if-modified-since\` with the second-precision rule (floored lastModified <= parsed date, unparsable means false). With neither header, return \`false\`.
          `,
          starter: starter('isNotModified(req, { etag, lastModifiedMs })'),
          sol: "export function isNotModified(req, { etag, lastModifiedMs }) {\n  if (req.method !== 'GET' && req.method !== 'HEAD') return false;\n  const inm = req.headers['if-none-match'];\n  if (inm !== undefined) {\n    const strip = (t) => t.replace(/^W\\//, '');\n    return inm\n      .split(',')\n      .map((t) => t.trim())\n      .some((t) => t === '*' || (t !== '' && strip(t) === strip(etag)));\n  }\n  const ims = req.headers['if-modified-since'];\n  if (!ims) return false;\n  const since = Date.parse(ims);\n  if (Number.isNaN(since)) return false;\n  return Math.floor(lastModifiedMs / 1000) * 1000 <= since;\n}",
          tests: [
            { name: 'etag mismatch wins over a satisfied date', code: "assert.equal(typeof mod.isNotModified, 'function', 'export isNotModified'); const res = { etag: '\"v2\"', lastModifiedMs: Date.UTC(2026, 0, 1) }; const req = { method: 'GET', url: '/', headers: { 'if-none-match': '\"v1\"', 'if-modified-since': 'Fri, 02 Jan 2026 00:00:00 GMT' } }; assert.equal(mod.isNotModified(req, res), false);" },
            { name: 'etag match', code: "assert.equal(mod.isNotModified({ method: 'HEAD', url: '/', headers: { 'if-none-match': 'W/\"v2\"' } }, { etag: '\"v2\"', lastModifiedMs: 0 }), true);" },
            { name: 'a date equal to Last-Modified is not modified', code: "const res = { etag: '\"v2\"', lastModifiedMs: Date.UTC(2026, 0, 2, 0, 0, 0, 400) }; assert.equal(mod.isNotModified({ method: 'GET', url: '/', headers: { 'if-modified-since': 'Fri, 02 Jan 2026 00:00:00 GMT' } }, res), true);" },
            { name: 'falls back to the date', code: "const res = { etag: '\"v2\"', lastModifiedMs: Date.UTC(2026, 0, 1) }; assert.equal(mod.isNotModified({ method: 'GET', url: '/', headers: { 'if-modified-since': 'Fri, 02 Jan 2026 00:00:00 GMT' } }, res), true); assert.equal(mod.isNotModified({ method: 'GET', url: '/', headers: {} }, res), false);" },
          ],
          hints: ['Check for the presence of if-none-match first and return its verdict directly.'],
          why: 'RFC 9110 gives If-None-Match precedence because ETags are exact while dates are coarse. Two edits within one second share a Last-Modified value but not an ETag. Letting a satisfied date override a mismatched ETag would serve stale content in exactly the case the ETag was meant to catch.',
          skills: ['http-semantics'],
        },
        {
          slug: 'check-if-match',
          title: 'If-Match for optimistic concurrency',
          prompt: code`
            Export \`checkIfMatch(req, currentEtag)\`. It returns \`null\` (proceed) or \`{ status: 412 }\` (precondition failed).
            With no \`if-match\` header, proceed. \`*\` proceeds only if \`currentEtag\` is not null (the resource exists). Otherwise the header is a list, and it proceeds only if some tag matches \`currentEtag\` under **strong** comparison: tags must be identical and neither may be weak (\`W/\`).
          `,
          starter: starter('checkIfMatch(req, currentEtag)'),
          sol: "export function checkIfMatch(req, currentEtag) {\n  const header = req.headers['if-match'];\n  if (header === undefined) return null;\n  const tags = header.split(',').map((t) => t.trim()).filter(Boolean);\n  if (tags.includes('*')) return currentEtag != null ? null : { status: 412 };\n  if (currentEtag == null || currentEtag.startsWith('W/')) return { status: 412 };\n  return tags.some((t) => !t.startsWith('W/') && t === currentEtag) ? null : { status: 412 };\n}",
          tests: [
            { name: 'match proceeds, mismatch fails', code: "assert.equal(typeof mod.checkIfMatch, 'function', 'export checkIfMatch'); assert.equal(mod.checkIfMatch({ method: 'PUT', url: '/d/1', headers: { 'if-match': '\"v3\"' } }, '\"v3\"'), null); assert.deepStrictEqual(mod.checkIfMatch({ method: 'PUT', url: '/d/1', headers: { 'if-match': '\"v2\"' } }, '\"v3\"'), { status: 412 });" },
            { name: 'weak tags never match strongly', code: "assert.deepStrictEqual(mod.checkIfMatch({ method: 'PUT', url: '/', headers: { 'if-match': 'W/\"v3\"' } }, '\"v3\"'), { status: 412 }); assert.deepStrictEqual(mod.checkIfMatch({ method: 'PUT', url: '/', headers: { 'if-match': '\"v3\"' } }, 'W/\"v3\"'), { status: 412 });" },
            { name: 'star proceeds for any existing representation, even a weak-tagged one', code: "assert.equal(mod.checkIfMatch({ method: 'PUT', url: '/', headers: { 'if-match': '*' } }, 'W/\"v3\"'), null);" },
            { name: 'star, lists and no header', code: "assert.equal(mod.checkIfMatch({ method: 'PUT', url: '/', headers: { 'if-match': '*' } }, '\"a\"'), null); assert.deepStrictEqual(mod.checkIfMatch({ method: 'PUT', url: '/', headers: { 'if-match': '*' } }, null), { status: 412 }); assert.equal(mod.checkIfMatch({ method: 'PUT', url: '/', headers: { 'if-match': '\"x\", \"a\"' } }, '\"a\"'), null); assert.equal(mod.checkIfMatch({ method: 'PUT', url: '/', headers: {} }, '\"a\"'), null);" },
          ],
          hints: ['Handle the missing header, then `*`, then the list.', 'Strong comparison: reject anything starting with W/ on either side.'],
          why: 'If-Match turns ETags into a lost-update guard: "apply my edit only if the document is still the version I read". Two editors who both read v3 cannot both succeed, because the second gets 412 and must reload. Strong comparison is required, because a weak tag only promises "equivalent", which is not good enough to merge a write against.',
          skills: ['http-semantics'],
        },
        {
          slug: 'conditional-put',
          title: 'A conditional PUT handler',
          prompt: code`
            Export \`handlePut(store, req, etagOf)\`. \`store\` is a Map from id to \`{ body, etag }\`, and \`req\` is \`{ method: 'PUT', url: '/docs/<id>', headers, body }\`. \`etagOf(body)\` returns a strong ETag.
            Take the id from the last URL segment and respond:
            no \`if-match\` header → \`{ status: 428, headers: {}, body: 'precondition required' }\`; unknown id → \`{ status: 404, headers: {}, body: '' }\`;
            any listed tag strongly equal to the stored ETag → store \`{ body: req.body, etag: etagOf(req.body) }\` and return \`{ status: 200, headers: { etag: <new> }, body: req.body }\`;
            otherwise → \`{ status: 412, headers: { etag: <current> }, body: '' }\`.
          `,
          starter: starter('handlePut(store, req, etagOf)'),
          sol: "export function handlePut(store, req, etagOf) {\n  const id = req.url.split('/').pop();\n  const header = req.headers['if-match'];\n  if (header === undefined) return { status: 428, headers: {}, body: 'precondition required' };\n  const doc = store.get(id);\n  if (!doc) return { status: 404, headers: {}, body: '' };\n  const tags = header.split(',').map((t) => t.trim());\n  const ok = tags.some((t) => !t.startsWith('W/') && t === doc.etag);\n  if (!ok) return { status: 412, headers: { etag: doc.etag }, body: '' };\n  const etag = etagOf(req.body);\n  store.set(id, { body: req.body, etag });\n  return { status: 200, headers: { etag }, body: req.body };\n}",
          tests: [
            { name: 'matching edit succeeds and re-tags', code: "assert.equal(typeof mod.handlePut, 'function', 'export handlePut'); const etagOf = (b) => '\"' + b.length + '\"'; const store = new Map([['7', { body: 'draft', etag: '\"5\"' }]]); const res = mod.handlePut(store, { method: 'PUT', url: '/docs/7', headers: { 'if-match': '\"5\"' }, body: 'final text' }, etagOf); assert.deepStrictEqual(res, { status: 200, headers: { etag: '\"10\"' }, body: 'final text' }); assert.deepStrictEqual(store.get('7'), { body: 'final text', etag: '\"10\"' });" },
            { name: 'lost update is blocked', code: "const etagOf = (b) => '\"' + b.length + '\"'; const store = new Map([['7', { body: 'v2 text', etag: '\"7\"' }]]); const res = mod.handlePut(store, { method: 'PUT', url: '/docs/7', headers: { 'if-match': '\"5\"' }, body: 'stale edit' }, etagOf); assert.deepStrictEqual(res, { status: 412, headers: { etag: '\"7\"' }, body: '' }); assert.equal(store.get('7').body, 'v2 text');" },
            { name: '428 and 404', code: "const etagOf = () => '\"x\"'; const store = new Map([['1', { body: 'a', etag: '\"a\"' }]]); assert.equal(mod.handlePut(store, { method: 'PUT', url: '/docs/1', headers: {}, body: 'b' }, etagOf).status, 428); assert.equal(store.get('1').body, 'a'); assert.equal(mod.handlePut(store, { method: 'PUT', url: '/docs/99', headers: { 'if-match': '\"a\"' }, body: 'b' }, etagOf).status, 404);" },
            { name: 'weak tag rejected', code: "const store = new Map([['1', { body: 'a', etag: '\"a\"' }]]); assert.equal(mod.handlePut(store, { method: 'PUT', url: '/docs/1', headers: { 'if-match': 'W/\"a\"' }, body: 'b' }, () => '\"b\"').status, 412);" },
          ],
          hints: ['Check for the header before looking up the document.', 'Return the current ETag on 412, so the client knows which version to reload.'],
          why: 'Validators guard writes as well as reads. Requiring If-Match (428 when it is missing) forces clients into the read, edit, conditional-write cycle, and a 412 that carries the current ETag tells them exactly what changed under them. This is the write-side twin of the ETag middleware challenge, with the same tag parsing but strong rather than weak comparison.',
          skills: ['http-semantics', 'crud-validation'],
          reviewOf: `${C}/etags-304/etag-middleware`,
        },
      ],
      ['http-semantics']
    ),
    codeEx({
      slug: 'etag-middleware',
      title: 'Challenge: ETag middleware with 304s',
      prompt: code`
        Export \`withEtag(handler, etagOf)\` returning a new handler \`(req) => res\` that wraps \`handler\` (simulated objects, lower-case header names):

        - Call \`handler(req)\`. Only process responses to **GET or HEAD** with **status 200** and a **string body**. Return anything else unchanged.
        - The ETag is \`res.headers.etag\` if the handler set one, otherwise \`etagOf(res.body)\`.
        - If \`if-none-match\` matches (weak comparison, lists, \`*\`), return \`{ status: 304, headers, body: '' }\`, where \`headers\` keeps only \`etag\`, \`cache-control\`, \`vary\` and \`expires\` from the response (plus the ETag). Drop things like \`content-type\`.
        - Otherwise return the response with the ETag added to its headers, and \`body: ''\` for HEAD.
        - Never mutate the handler's response object.
      `,
      difficulty: 3,
      starter: starter('withEtag(handler, etagOf)'),
      solution: code`
        const KEEP_ON_304 = ['etag', 'cache-control', 'vary', 'expires'];
        const strip = (t) => t.replace(/^W\\//, '');

        function matches(header, etag) {
          if (!header) return false;
          return header
            .split(',')
            .map((t) => t.trim())
            .some((t) => t === '*' || (t !== '' && strip(t) === strip(etag)));
        }

        export function withEtag(handler, etagOf) {
          return (req) => {
            const res = handler(req);
            const safe = req.method === 'GET' || req.method === 'HEAD';
            if (!safe || res.status !== 200 || typeof res.body !== 'string') return res;
            const etag = res.headers.etag ?? etagOf(res.body);
            const headers = { ...res.headers, etag };
            if (matches(req.headers['if-none-match'], etag)) {
              const kept = {};
              for (const name of KEEP_ON_304) if (headers[name] !== undefined) kept[name] = headers[name];
              return { status: 304, headers: kept, body: '' };
            }
            return { ...res, headers, body: req.method === 'HEAD' ? '' : res.body };
          };
        }
      `,
      tests: [
        { name: 'adds an etag, then answers 304', code: "assert.equal(typeof mod.withEtag, 'function', 'export withEtag'); const etagOf = (b) => '\"h' + b.length + '\"'; const app = mod.withEtag(() => ({ status: 200, headers: { 'content-type': 'application/json', 'cache-control': 'max-age=60', vary: 'accept' }, body: '{\"ok\":true}' }), etagOf); const first = app({ method: 'GET', url: '/x', headers: {} }); assert.equal(first.headers.etag, '\"h11\"'); assert.equal(first.body, '{\"ok\":true}'); assert.equal(first.headers['content-type'], 'application/json'); const second = app({ method: 'GET', url: '/x', headers: { 'if-none-match': 'W/\"h11\"' } }); assert.deepStrictEqual(second, { status: 304, headers: { 'cache-control': 'max-age=60', vary: 'accept', etag: '\"h11\"' }, body: '' });" },
        { name: 'a stale tag gets the full response', code: "const app = mod.withEtag(() => ({ status: 200, headers: {}, body: 'fresh' }), () => '\"new\"'); const r = app({ method: 'GET', url: '/', headers: { 'if-none-match': '\"old\", W/\"older\"' } }); assert.equal(r.status, 200); assert.equal(r.body, 'fresh'); assert.equal(r.headers.etag, '\"new\"');" },
        { name: 'keeps a handler-provided etag', code: "const app = mod.withEtag(() => ({ status: 200, headers: { etag: '\"db-v9\"' }, body: 'row' }), () => '\"computed\"'); assert.equal(app({ method: 'GET', url: '/', headers: {} }).headers.etag, '\"db-v9\"'); assert.equal(app({ method: 'GET', url: '/', headers: { 'if-none-match': '\"a\", \"db-v9\"' } }).status, 304);" },
        { name: 'skips non-200, non-GET and non-string bodies', code: "const etagOf = () => '\"e\"'; const notFound = { status: 404, headers: {}, body: 'missing' }; assert.equal(mod.withEtag(() => notFound, etagOf)({ method: 'GET', url: '/', headers: { 'if-none-match': '*' } }), notFound); const created = { status: 200, headers: {}, body: 'ok' }; assert.equal(mod.withEtag(() => created, etagOf)({ method: 'POST', url: '/', headers: { 'if-none-match': '*' } }), created); const stream = { status: 200, headers: {}, body: null }; assert.equal(mod.withEtag(() => stream, etagOf)({ method: 'GET', url: '/', headers: {} }), stream);" },
        { name: 'HEAD gets headers without a body', code: "const app = mod.withEtag(() => ({ status: 200, headers: {}, body: 'hello' }), () => '\"t\"'); assert.deepStrictEqual(app({ method: 'HEAD', url: '/', headers: {} }), { status: 200, headers: { etag: '\"t\"' }, body: '' });" },
        { name: 'does not mutate the handler response', code: "const original = { status: 200, headers: { 'content-type': 'text/plain' }, body: 'hi' }; const app = mod.withEtag(() => original, () => '\"t\"'); app({ method: 'GET', url: '/', headers: {} }); app({ method: 'HEAD', url: '/', headers: { 'if-none-match': '\"t\"' } }); assert.deepStrictEqual(original, { status: 200, headers: { 'content-type': 'text/plain' }, body: 'hi' });" },
      ],
      hints: [
        'Bail out early, returning the response untouched, unless the method is GET or HEAD, the status is 200 and the body is a string.',
        'Build a new headers object with the ETag. Never assign into res.headers.',
        'For the 304, copy over only the whitelisted header names that are present.',
      ],
      explanation:
        'Wrapping handlers means every GET endpoint gets conditional requests for free, the way Express\'s built-in etag support works. The gatekeeping matters. Error responses and POST results must not be turned into 304s, and a streamed or non-string body cannot be hashed. Preferring a handler-provided ETag lets endpoints use a cheap database version column instead of hashing large bodies. Trimming headers on the 304 follows the spec, which keeps validator and caching metadata but omits representation headers like content-type that describe a body that is not there.',
      skills: ['http-semantics', 'higher-order-functions'],
    }),
  ])
);

// ---------- Lesson: cache-control-vary ----------

const cacheControlVary = lesson(
  'cache-control-vary',
  'Cache-Control, Vary and Cache Keys',
  `
## Telling caches what they may do

ETags answer "has it changed?" **Cache-Control** answers "may you store this, and for how long without asking?" It is a comma-separated list of directives:

| directive | meaning |
|---|---|
| \`max-age=N\` | fresh for N seconds; serve without revalidating |
| \`s-maxage=N\` | like max-age but only for **shared** caches (CDNs, proxies); overrides max-age there |
| \`no-cache\` | you **may** store it, but must revalidate before **every** use |
| \`no-store\` | never store it anywhere (secrets, one-time pages) |
| \`private\` | only the user's own browser may store it; shared caches must not |
| \`public\` | shared caches may store it even if the request had \`Authorization\` |
| \`immutable\` | it will never change at this URL; do not revalidate even on reload |
| \`stale-while-revalidate=N\` | may serve stale for N more seconds while refreshing |

**Vary** says which request headers change the response. If a server returns gzip or plain text depending on \`Accept-Encoding\`, it sends \`Vary: Accept-Encoding\`, and a cache must add that header's value to its **cache key**. Otherwise it would serve gzip bytes to a client that cannot decode them. \`Vary: *\` means "unpredictable", which effectively prevents reuse.

\`\`\`js
function cacheKey(req, vary) {
  if (vary && vary.trim() === '*') return null;              // uncacheable
  const names = [...new Set((vary ?? '').split(',')
    .map((n) => n.trim().toLowerCase()).filter(Boolean))].sort();
  let key = req.method + ' ' + req.url;
  for (const n of names) key += '|' + n + '=' + (req.headers[n] ?? '');
  return key;
}

cacheKey({ method: 'GET', url: '/home', headers: { 'accept-language': 'fr' } }, 'Accept-Language');
// 'GET /home|accept-language=fr'
\`\`\`

Line by line: \`*\` short-circuits to "no key". Header names are case-insensitive, so we lower-case, de-duplicate and **sort** them, so that \`Vary: A, B\` and \`Vary: b, a\` produce the same key. Each varied header contributes its value (empty if absent), so an English request and a French request get separate entries.

### Common mistakes

- Reading \`no-cache\` as "do not cache". That is \`no-store\`. \`no-cache\` means "always revalidate".
- Personalized pages without \`private\`, so a CDN serves one user's dashboard to everyone.
- Varying on high-cardinality headers like \`User-Agent\`, which fragments the cache into thousands of near-identical copies. Normalize first (for example, map Accept-Encoding to br, gzip or identity).
- Long \`max-age\` on URLs whose content changes. Use fingerprinted filenames (\`app.3f9a.js\`) with \`immutable\` instead.
`,
  finish('http-caching/cache-control-vary', [
    quiz({
      slug: 'quiz-no-cache-meaning',
      prompt: 'What is the difference between `Cache-Control: no-cache` and `Cache-Control: no-store`?',
      options: [
        'no-cache may be stored but is revalidated before each use; no-store is never stored',
        'They are synonyms; both forbid every cache from keeping any copy of the response',
        'no-cache forbids storing; no-store allows storing, but only for one hour in browsers',
        'no-cache applies only to CDNs and proxies, while no-store applies only to browsers',
      ],
      answer: 0,
      hints: ['One of them is about storage, the other about reuse without checking.'],
      explanation:
        'no-cache keeps the copy but forces a conditional request (often a cheap 304) every time, which is good for HTML that must always be current. no-store means nothing is written to any cache, which is right for banking pages or responses containing secrets.',
    }),
    quiz({
      slug: 'quiz-vary-key',
      prompt: 'A server sends gzip or plain text depending on `Accept-Encoding`, but forgets `Vary: Accept-Encoding`. What can go wrong at a shared cache?',
      options: [
        'A shared cache may serve gzip bytes to a client that cannot decode them',
        'Nothing: caches inspect the body bytes to decide which encoding to serve to whom',
        'The cache refuses to store either version, so every request goes to the origin',
        'Responses become uncacheable in browsers, though CDNs keep caching them normally',
      ],
      answer: 0,
      hints: ["Without Vary, what does the cache use as the key?"],
      explanation:
        'Without Vary, the cache key is just the URL, so whichever variant was stored first is served to everyone. Vary tells the cache to include the Accept-Encoding value in the key, so each encoding gets its own entry.',
    }),
    quiz({
      slug: 'quiz-private-dashboard',
      prompt: 'Which Cache-Control is most appropriate for a logged-in user\'s account dashboard that is fine to reuse for 30 seconds?',
      options: ['`private, max-age=30`', '`public, max-age=30, must-revalidate`', '`no-cache, s-maxage=30`', '`max-age=30, immutable`'],
      answer: 0,
      hints: ["Which caches should be allowed to keep one user's page?"],
      explanation:
        'private lets the user\'s own browser reuse the page briefly but forbids CDNs and proxies from storing it. public or s-maxage would let a shared cache serve one user\'s dashboard to another user. immutable is for fingerprinted assets that never change.',
    }),
    outputEx({
      slug: 'output-parse-cc',
      code: code`
        function parseCC(header) {
          const out = {};
          for (const part of header.split(',')) {
            const p = part.trim();
            if (!p) continue;
            const [name, value] = p.split('=');
            out[name.toLowerCase()] = value === undefined ? true : Number(value);
          }
          return out;
        }
        const cc = parseCC('public, Max-Age=300, s-maxage=600,, stale-while-revalidate=30');
        console.log(JSON.stringify(cc));
        console.log(cc['s-maxage'] ?? cc['max-age']);
      `,
      hints: ['Directive names are lower-cased, and valueless directives become true.', 'The empty part from ",," is skipped.'],
      explanation:
        'The parser lower-cases names (Max-Age becomes max-age), converts numeric values and maps bare directives to true. The empty part is skipped. A shared cache prefers s-maxage, so the lifetime it uses is 600, not 300.',
    }),
    outputEx({
      slug: 'output-cache-key',
      code: code`
        function cacheKey(req, vary) {
          if (vary && vary.trim() === '*') return null;
          const names = [...new Set((vary ?? '').split(',').map((n) => n.trim().toLowerCase()).filter(Boolean))].sort();
          let key = req.method + ' ' + req.url;
          for (const n of names) key += '|' + n + '=' + (req.headers[n] ?? '');
          return key;
        }
        const req = { method: 'GET', url: '/home', headers: { 'accept-language': 'fr', 'accept-encoding': 'br' } };
        console.log(cacheKey(req, 'Accept-Language, Accept-Encoding'));
        console.log(cacheKey(req, 'accept-encoding,ACCEPT-LANGUAGE') === cacheKey(req, 'Accept-Language, Accept-Encoding'));
        console.log(cacheKey(req, undefined));
        console.log(cacheKey(req, '*'));
      `,
      difficulty: 2,
      hints: ['Names are lower-cased and sorted, so the order in Vary does not matter.'],
      explanation:
        'The two varied headers are sorted (accept-encoding before accept-language) and their values appended. A differently cased and ordered Vary yields the identical key, so it prints true. With no Vary the key is just method plus URL, and Vary: * gives null, meaning do not reuse.',
    }),
    ...drills(
      [
        {
          slug: 'parse-cache-control',
          title: 'Parse Cache-Control',
          prompt: code`
            Export \`parseCacheControl(header)\` returning an object of directives. Names are trimmed and lower-cased. A directive without \`=\` maps to \`true\`.
            A value is trimmed and unquoted if wrapped in double quotes. A value of only digits becomes a number, and anything else stays a string. Empty parts are skipped, and a missing header gives \`{}\`.
          `,
          starter: starter('parseCacheControl(header)'),
          sol: "export function parseCacheControl(header) {\n  const out = {};\n  if (!header) return out;\n  for (const part of header.split(',')) {\n    const p = part.trim();\n    if (!p) continue;\n    const eq = p.indexOf('=');\n    if (eq === -1) {\n      out[p.toLowerCase()] = true;\n      continue;\n    }\n    const name = p.slice(0, eq).trim().toLowerCase();\n    let value = p.slice(eq + 1).trim();\n    if (value.length >= 2 && value.startsWith('\"') && value.endsWith('\"')) value = value.slice(1, -1);\n    out[name] = /^[0-9]+$/.test(value) ? Number(value) : value;\n  }\n  return out;\n}",
          tests: [
            { name: 'mixed directives', code: "assert.equal(typeof mod.parseCacheControl, 'function', 'export parseCacheControl'); assert.deepStrictEqual(mod.parseCacheControl('Public, MAX-AGE=300 ,s-maxage = 600, no-transform'), { public: true, 'max-age': 300, 's-maxage': 600, 'no-transform': true });" },
            { name: 'quoted and non-numeric values', code: "assert.deepStrictEqual(mod.parseCacheControl('private=\"set-cookie\", max-age=abc'), { private: 'set-cookie', 'max-age': 'abc' });" },
            { name: 'an empty quoted value is an empty string', code: "assert.deepStrictEqual(mod.parseCacheControl('no-cache=\"\", max-age=5'), { 'no-cache': '', 'max-age': 5 });" },
            { name: 'missing and messy', code: "assert.deepStrictEqual(mod.parseCacheControl(undefined), {}); assert.deepStrictEqual(mod.parseCacheControl(' , no-store,, '), { 'no-store': true });" },
          ],
          hints: ['Split on commas, then on the FIRST "=" of each part.', 'Only all-digit values become numbers, so "abc" stays a string.'],
          why: 'Every caching decision starts here, and real headers are messy: mixed case, spaces around "=", stray commas, quoted field lists like private="set-cookie". Converting only all-digit values to numbers lets callers tell a valid max-age from a malformed one. A malformed one should be treated as missing, not as NaN seconds.',
          skills: ['http-semantics'],
        },
        {
          slug: 'choose-cache-control',
          title: 'Choose a Cache-Control policy',
          prompt: code`
            Export \`chooseCacheControl({ sensitive, perUser, fingerprinted, maxAgeSec })\`. Apply the first rule that matches:
            1. \`sensitive\` → \`'no-store'\`
            2. \`fingerprinted\` → \`'public, max-age=31536000, immutable'\`
            3. \`perUser\` → \`'private, max-age=N'\` when \`maxAgeSec > 0\`, else \`'private, no-cache'\`
            4. otherwise → \`'public, max-age=N'\` when \`maxAgeSec > 0\`, else \`'no-cache'\`
            Missing flags are false, and a missing maxAgeSec is 0.
          `,
          starter: starter('chooseCacheControl({ sensitive, perUser, fingerprinted, maxAgeSec })'),
          sol: "export function chooseCacheControl({ sensitive = false, perUser = false, fingerprinted = false, maxAgeSec = 0 } = {}) {\n  if (sensitive) return 'no-store';\n  if (fingerprinted) return 'public, max-age=31536000, immutable';\n  if (perUser) return maxAgeSec > 0 ? 'private, max-age=' + maxAgeSec : 'private, no-cache';\n  return maxAgeSec > 0 ? 'public, max-age=' + maxAgeSec : 'no-cache';\n}",
          tests: [
            { name: 'precedence', code: "assert.equal(typeof mod.chooseCacheControl, 'function', 'export chooseCacheControl'); assert.equal(mod.chooseCacheControl({ sensitive: true, fingerprinted: true, perUser: true, maxAgeSec: 60 }), 'no-store'); assert.equal(mod.chooseCacheControl({ fingerprinted: true, perUser: true }), 'public, max-age=31536000, immutable');" },
            { name: 'per-user', code: "assert.equal(mod.chooseCacheControl({ perUser: true, maxAgeSec: 30 }), 'private, max-age=30'); assert.equal(mod.chooseCacheControl({ perUser: true }), 'private, no-cache');" },
            { name: 'public', code: "assert.equal(mod.chooseCacheControl({ maxAgeSec: 120 }), 'public, max-age=120'); assert.equal(mod.chooseCacheControl({}), 'no-cache');" },
            { name: 'reads a frozen options object', code: "const opts = Object.freeze({ perUser: true, maxAgeSec: 5 }); assert.equal(mod.chooseCacheControl(opts), 'private, max-age=5'); assert.deepStrictEqual(opts, { perUser: true, maxAgeSec: 5 });" },
            { name: 'a one-second lifetime still caches', code: "assert.equal(mod.chooseCacheControl({ maxAgeSec: 1 }), 'public, max-age=1'); assert.equal(mod.chooseCacheControl({ perUser: true, maxAgeSec: 1 }), 'private, max-age=1');" },
          ],
          hints: ['Use default values in the destructuring.', 'Return early in priority order.'],
          why: 'The order encodes risk. Leaking a secret is worst, so no-store beats everything. Fingerprinted assets can be cached forever because their URL changes when their content does. Per-user data must never reach a shared cache. Only then does a public max-age apply. Defaulting to no-cache rather than a guessed max-age keeps unknown responses correct at the cost of a revalidation.',
          skills: ['http-semantics', 'caching'],
        },
        {
          slug: 'freshness-lifetime',
          title: 'Compute the freshness lifetime',
          prompt: code`
            Export \`freshnessLifetime(cacheControl, { shared })\` returning a number of seconds. Parse the header (directive names are case-insensitive, and missing means none).
            Return 0 if \`no-store\` or \`no-cache\` is present, or if \`shared\` is true and \`private\` is present. A shared cache uses \`s-maxage\` when it is a valid non-negative integer.
            Otherwise use \`max-age\` if it is a valid integer, else 0.
          `,
          starter: starter('freshnessLifetime(cacheControl, { shared })'),
          sol: "export function freshnessLifetime(cacheControl, { shared }) {\n  const cc = {};\n  for (const part of (cacheControl ?? '').split(',')) {\n    const p = part.trim();\n    if (!p) continue;\n    const eq = p.indexOf('=');\n    if (eq === -1) cc[p.toLowerCase()] = true;\n    else cc[p.slice(0, eq).trim().toLowerCase()] = p.slice(eq + 1).trim();\n  }\n  if (cc['no-store'] || cc['no-cache']) return 0;\n  if (shared && cc.private) return 0;\n  const int = (v) => (typeof v === 'string' && /^[0-9]+$/.test(v) ? Number(v) : null);\n  if (shared && int(cc['s-maxage']) !== null) return int(cc['s-maxage']);\n  return int(cc['max-age']) ?? 0;\n}",
          tests: [
            { name: 'shared prefers s-maxage', code: "assert.equal(typeof mod.freshnessLifetime, 'function', 'export freshnessLifetime'); assert.equal(mod.freshnessLifetime('max-age=60, s-maxage=600', { shared: true }), 600); assert.equal(mod.freshnessLifetime('max-age=60, s-maxage=600', { shared: false }), 60);" },
            { name: 'private and no-cache', code: "assert.equal(mod.freshnessLifetime('private, max-age=60', { shared: true }), 0); assert.equal(mod.freshnessLifetime('private, max-age=60', { shared: false }), 60); assert.equal(mod.freshnessLifetime('no-cache, max-age=60', { shared: false }), 0);" },
            { name: 'missing or malformed', code: "assert.equal(mod.freshnessLifetime(undefined, { shared: true }), 0); assert.equal(mod.freshnessLifetime('max-age=soon', { shared: false }), 0); assert.equal(mod.freshnessLifetime('S-MAXAGE=bad, Max-Age=30', { shared: true }), 30);" },
          ],
          hints: ['Rule out the zero cases first.', 'A malformed s-maxage falls through to max-age.'],
          why: 'The same response can have different lifetimes in different caches. A CDN honours s-maxage while the browser uses max-age, which lets you cache at the edge for 10 minutes but in browsers for 1. Treating malformed numbers as absent rather than as 0 or NaN keeps a typo in one directive from disabling caching entirely.',
          skills: ['http-semantics', 'caching'],
        },
        {
          slug: 'is-storable',
          title: 'May a shared cache store this?',
          prompt: code`
            Export \`isStorable(req, res)\` for a **shared** cache (RFC 9111 section 3). Header names are lower-case, and Cache-Control directive names are case-insensitive. Return \`true\` only if all of these hold:

            - the method is GET, and \`res.status\` is a final status other than 304 (200 to 599);
            - neither the request nor the response Cache-Control has \`no-store\`, and the response is not \`private\`;
            - if the request has an \`authorization\` header, the response Cache-Control includes \`public\`, \`s-maxage\` or \`must-revalidate\`;
            - the response says how long it is fresh (\`max-age\`, \`s-maxage\` or an \`expires\` header) or is \`public\`, **or** its status is heuristically cacheable: 200, 203, 204, 206, 300, 301, 308, 404, 405, 410, 414 or 501.
          `,
          starter: starter('isStorable(req, res)'),
          sol: "// RFC 9110 15.1: statuses a cache may store and give a heuristic lifetime without explicit freshness.\nconst HEURISTIC = new Set([200, 203, 204, 206, 300, 301, 308, 404, 405, 410, 414, 501]);\nconst names = (h) => new Set((h ?? '').split(',').map((p) => p.split('=')[0].trim().toLowerCase()).filter(Boolean));\n\nexport function isStorable(req, res) {\n  if (req.method !== 'GET' || res.status < 200 || res.status > 599 || res.status === 304) return false;\n  const reqCc = names(req.headers['cache-control']);\n  const resCc = names(res.headers['cache-control']);\n  if (reqCc.has('no-store') || resCc.has('no-store') || resCc.has('private')) return false;\n  const optedIn = resCc.has('public') || resCc.has('s-maxage') || resCc.has('must-revalidate');\n  if (req.headers.authorization !== undefined && !optedIn) return false;\n  const explicit = resCc.has('max-age') || resCc.has('s-maxage') || resCc.has('public') || res.headers.expires !== undefined;\n  return explicit || HEURISTIC.has(res.status);\n}",
          tests: [
            { name: 'ordinary cacheable response', code: "assert.equal(typeof mod.isStorable, 'function', 'export isStorable'); assert.equal(mod.isStorable({ method: 'GET', headers: {} }, { status: 200, headers: { 'cache-control': 'max-age=60' } }), true); assert.equal(mod.isStorable({ method: 'GET', headers: {} }, { status: 404, headers: {} }), true);" },
            { name: 'heuristically cacheable statuses need no freshness header', code: "for (const status of [206, 301, 308, 405, 414, 501]) assert.equal(mod.isStorable({ method: 'GET', headers: {} }, { status, headers: {} }), true, status + ' is heuristically cacheable'); for (const status of [302, 307, 500, 503]) assert.equal(mod.isStorable({ method: 'GET', headers: {} }, { status, headers: {} }), false, status + ' needs explicit freshness');" },
            { name: 'any final status with explicit freshness or public', code: "const get = { method: 'GET', headers: {} }; assert.equal(mod.isStorable(get, { status: 500, headers: { 'cache-control': 'max-age=10' } }), true); assert.equal(mod.isStorable(get, { status: 503, headers: { 'cache-control': 'Public' } }), true); assert.equal(mod.isStorable(get, { status: 302, headers: { expires: 'Thu, 01 Jan 2026 00:00:00 GMT' } }), true); assert.equal(mod.isStorable(get, { status: 502, headers: { 'cache-control': 's-maxage=5' } }), true); assert.equal(mod.isStorable(get, { status: 304, headers: { 'cache-control': 'max-age=60' } }), false); assert.equal(mod.isStorable(get, { status: 599, headers: { 'cache-control': 'max-age=1' } }), true, '599 is still a final status');" },
            { name: 'method, status and no-store', code: "assert.equal(mod.isStorable({ method: 'POST', headers: {} }, { status: 200, headers: {} }), false); assert.equal(mod.isStorable({ method: 'GET', headers: {} }, { status: 500, headers: {} }), false); assert.equal(mod.isStorable({ method: 'GET', headers: {} }, { status: 101, headers: { 'cache-control': 'max-age=60' } }), false); assert.equal(mod.isStorable({ method: 'GET', headers: { 'cache-control': 'No-Store' } }, { status: 200, headers: {} }), false); assert.equal(mod.isStorable({ method: 'GET', headers: {} }, { status: 200, headers: { 'cache-control': 'Private, max-age=60' } }), false);" },
            { name: 'authorized requests need explicit permission', code: "const req = { method: 'GET', headers: { authorization: 'Bearer t' } }; assert.equal(mod.isStorable(req, { status: 200, headers: { 'cache-control': 'max-age=60' } }), false); assert.equal(mod.isStorable(req, { status: 200, headers: { 'cache-control': 'public, max-age=60' } }), true); assert.equal(mod.isStorable(req, { status: 200, headers: { 'cache-control': 's-maxage=30' } }), true); assert.equal(mod.isStorable(req, { status: 200, headers: { 'cache-control': 'public, no-store' } }), false, 'no-store wins over public'); assert.equal(mod.isStorable(req, { status: 500, headers: { 'cache-control': 'must-revalidate' } }), false, 'must-revalidate gives a 500 no lifetime');" },
          ],
          hints: ['Collect the directive names of each Cache-Control header into a Set.', 'Rule out the hard refusals first (method, status, no-store, private, authorization), then ask: explicit freshness, or a heuristically cacheable status?'],
          why: 'Storability is a separate question from freshness. Any final status may be stored when the origin says so explicitly (max-age, s-maxage, Expires or public): a 503 with max-age=5 lets a CDN absorb a stampede during an outage. Without that, only the heuristically cacheable statuses of RFC 9110 may be stored, so an ordinary 500 or 302 stays out. The authorization rule is the safety net: a response to an authenticated request is presumed personal, so a shared cache needs the origin to opt in before reusing it for anyone else.',
          skills: ['http-semantics', 'authorization'],
        },
        {
          slug: 'cache-key-vary',
          title: 'Build a cache key from Vary',
          prompt: code`
            Export \`cacheKey(req, vary)\`. \`vary\` is the response's Vary header (may be undefined). If it is \`*\`, or a list containing \`*\`, return \`null\`.
            Otherwise lower-case, trim, de-duplicate and sort the header names, and return \`method + ' ' + url\` followed by \`'|' + name + '=' + value\` for each name, where value is \`req.headers[name]\` or \`''\` when absent.
          `,
          starter: starter('cacheKey(req, vary)'),
          sol: "export function cacheKey(req, vary) {\n  const names = [...new Set((vary ?? '').split(',').map((n) => n.trim().toLowerCase()).filter(Boolean))];\n  if (names.includes('*')) return null;\n  names.sort();\n  let key = req.method + ' ' + req.url;\n  for (const n of names) key += '|' + n + '=' + (req.headers[n] ?? '');\n  return key;\n}",
          tests: [
            { name: 'sorted, lower-cased, de-duplicated', code: "assert.equal(typeof mod.cacheKey, 'function', 'export cacheKey'); const req = { method: 'GET', url: '/p', headers: { 'accept-language': 'en', 'accept-encoding': 'gzip' } }; assert.equal(mod.cacheKey(req, 'Accept-Language, accept-encoding, ACCEPT-LANGUAGE'), 'GET /p|accept-encoding=gzip|accept-language=en');" },
            { name: 'absent header contributes an empty value', code: "assert.equal(mod.cacheKey({ method: 'GET', url: '/p', headers: {} }, 'Accept-Language'), 'GET /p|accept-language=');" },
            { name: 'no vary and star', code: "const req = { method: 'GET', url: '/p', headers: {} }; assert.equal(mod.cacheKey(req, undefined), 'GET /p'); assert.equal(mod.cacheKey(req, '*'), null); assert.equal(mod.cacheKey(req, 'accept, *'), null);" },
          ],
          hints: ['Normalize the names first, then check for "*".'],
          why: 'Two requests should share a cache entry exactly when they would get the same response, and Vary names the request headers that decide that. Normalizing case and order means equivalent Vary headers produce identical keys. Including empty values keeps "no Accept-Language" distinct from "en".',
          skills: ['caching', 'http-semantics'],
        },
        {
          slug: 'normalize-encoding',
          title: 'Normalize Accept-Encoding to cut key fragmentation',
          prompt: code`
            Raw Accept-Encoding values vary wildly between clients, so a cache keyed on them fragments. Export \`normalizeEncoding(header)\` returning \`'br'\`, \`'gzip'\` or \`'identity'\`.
            Parse comma-separated tokens like \`gzip;q=0.8\`. A token with \`q=0\` is **not** acceptable, and a missing q means 1. Return \`'br'\` if br is acceptable, else \`'gzip'\` if gzip is acceptable, else \`'identity'\`. Matching is case-insensitive, and a missing header gives \`'identity'\`.
          `,
          starter: starter('normalizeEncoding(header)'),
          sol: "export function normalizeEncoding(header) {\n  const ok = new Set();\n  for (const part of (header ?? '').split(',')) {\n    const [name, ...params] = part.trim().toLowerCase().split(';');\n    if (!name) continue;\n    let q = 1;\n    for (const p of params) {\n      const [k, v] = p.trim().split('=');\n      if (k === 'q') q = Number(v);\n    }\n    if (q > 0) ok.add(name.trim());\n  }\n  if (ok.has('br')) return 'br';\n  if (ok.has('gzip')) return 'gzip';\n  return 'identity';\n}",
          tests: [
            { name: 'prefers br, then gzip', code: "assert.equal(typeof mod.normalizeEncoding, 'function', 'export normalizeEncoding'); assert.equal(mod.normalizeEncoding('gzip, deflate, br'), 'br'); assert.equal(mod.normalizeEncoding('GZIP;q=0.5, deflate'), 'gzip');" },
            { name: 'q=0 means refused', code: "assert.equal(mod.normalizeEncoding('br;q=0, gzip;q=0.1'), 'gzip'); assert.equal(mod.normalizeEncoding('br;q=0, gzip;q=0'), 'identity');" },
            { name: 'missing or unknown', code: "assert.equal(mod.normalizeEncoding(undefined), 'identity'); assert.equal(mod.normalizeEncoding('compress, deflate'), 'identity');" },
          ],
          hints: ['Split each token on ";" and look for a q parameter.', 'Only q > 0 counts as acceptable.'],
          why: 'Browsers send dozens of distinct Accept-Encoding strings, but the server only produces three variants. Keying on the normalized value instead of the raw header collapses the cache from many copies per URL to at most three, which CDNs do for exactly this reason. Honouring q=0 matters, because "br;q=0" is an explicit refusal, not a preference.',
          skills: ['http-semantics', 'caching'],
        },
        {
          slug: 'response-age',
          title: 'Current age and freshness',
          prompt: code`
            Export \`responseFreshness(entry, nowMs)\`. \`entry\` is \`{ storedAt, headers }\` (storedAt in ms). headers may include \`age\` (seconds, as a string, already accumulated upstream) and \`cache-control\`.
            Current age is \`(Number(headers.age) || 0) + Math.floor((nowMs - storedAt) / 1000)\`. The response is fresh while age < max-age (the max-age directive, case-insensitive). With no valid max-age it is never fresh. Return \`{ age, fresh }\`.
          `,
          starter: starter('responseFreshness(entry, nowMs)'),
          sol: "export function responseFreshness(entry, nowMs) {\n  const { headers } = entry;\n  const age = (Number(headers.age) || 0) + Math.floor((nowMs - entry.storedAt) / 1000);\n  let maxAge = null;\n  for (const part of (headers['cache-control'] ?? '').split(',')) {\n    const [k, v] = part.trim().split('=');\n    if (k.toLowerCase() === 'max-age' && /^[0-9]+$/.test((v ?? '').trim())) maxAge = Number(v.trim());\n  }\n  return { age, fresh: maxAge !== null && age < maxAge };\n}",
          tests: [
            { name: 'adds upstream age', code: "assert.equal(typeof mod.responseFreshness, 'function', 'export responseFreshness'); const e = { storedAt: 10000, headers: { age: '50', 'cache-control': 'max-age=60' } }; assert.deepStrictEqual(mod.responseFreshness(e, 19999), { age: 59, fresh: true }); assert.deepStrictEqual(mod.responseFreshness(e, 20000), { age: 60, fresh: false });" },
            { name: 'no age header', code: "assert.deepStrictEqual(mod.responseFreshness({ storedAt: 0, headers: { 'cache-control': 'Max-Age=5' } }, 4500), { age: 4, fresh: true });" },
            { name: 'no max-age is never fresh', code: "assert.deepStrictEqual(mod.responseFreshness({ storedAt: 0, headers: {} }, 0), { age: 0, fresh: false }); assert.equal(mod.responseFreshness({ storedAt: 0, headers: { 'cache-control': 'max-age=x' } }, 0).fresh, false);" },
          ],
          hints: ['Add the Age header to the time spent in this cache.', 'Find max-age by splitting directives on "=".'],
          why: 'A response that already sat in a CDN for 50 seconds arrives with Age: 50. A browser that ignores it would treat a 60-second lifetime as starting fresh and over-serve stale data. Adding upstream age keeps the total staleness across a chain of caches within what the origin allowed.',
          skills: ['http-semantics', 'caching'],
        },
        {
          slug: 'select-variant',
          title: 'Pick the stored variant that matches Vary',
          prompt: code`
            Export \`selectVariant(entries, req)\`. Each entry is \`{ varyHeaders, requestHeaders, response }\`, where varyHeaders is an array of lower-case names from the stored response's Vary, and requestHeaders are the headers of the request that produced it.
            Return the \`response\` of the first entry where **every** vary header's normalized value (trimmed, lower-cased, \`''\` when absent) in \`req.headers\` equals the stored one. Return \`null\` if none match.
          `,
          starter: starter('selectVariant(entries, req)'),
          sol: "export function selectVariant(entries, req) {\n  const norm = (headers, name) => String(headers[name] ?? '').trim().toLowerCase();\n  for (const e of entries) {\n    if (e.varyHeaders.every((n) => norm(req.headers, n) === norm(e.requestHeaders, n))) return e.response;\n  }\n  return null;\n}",
          tests: [
            { name: 'matches by varied header', code: "assert.equal(typeof mod.selectVariant, 'function', 'export selectVariant'); const entries = [{ varyHeaders: ['accept-language'], requestHeaders: { 'accept-language': 'en' }, response: 'EN' }, { varyHeaders: ['accept-language'], requestHeaders: { 'accept-language': 'fr' }, response: 'FR' }]; assert.equal(mod.selectVariant(entries, { headers: { 'accept-language': ' FR ', cookie: 'x' } }), 'FR'); assert.equal(mod.selectVariant(entries, { headers: { 'accept-language': 'de' } }), null);" },
            { name: 'absent equals absent', code: "const entries = [{ varyHeaders: ['accept-language'], requestHeaders: {}, response: 'DEFAULT' }]; assert.equal(mod.selectVariant(entries, { headers: {} }), 'DEFAULT'); assert.equal(mod.selectVariant(entries, { headers: { 'accept-language': 'en' } }), null);" },
            { name: 'no vary matches anything', code: "assert.equal(mod.selectVariant([{ varyHeaders: [], requestHeaders: { a: 1 }, response: 'ANY' }], { headers: { b: 2 } }), 'ANY'); assert.equal(mod.selectVariant([], { headers: {} }), null);" },
          ],
          hints: ['Normalize both sides the same way before comparing.', '`every` over an empty list is true, so an entry without Vary matches anything.'],
          why: 'Caches store variants under one primary key (the URL) and pick between them with the secondary key that Vary describes, which is how browsers implement Vary. Normalizing values keeps " FR " and "fr" from creating duplicate variants. Treating absent as empty keeps "no preference" distinct from any specific language. The HTTP cache challenge uses this same lookup.',
          skills: ['caching', 'http-semantics'],
          reviewOf: `${C}/cache-control-vary/http-cache`,
        },
      ],
      ['http-semantics', 'caching']
    ),
    codeEx({
      slug: 'http-cache',
      title: 'Challenge: a tiny shared HTTP cache',
      prompt: code`
        Export \`createHttpCache({ now, origin })\` returning \`{ fetch(req) }\`. This is a simulated, synchronous shared cache: \`origin(req)\` returns \`{ status, headers, body }\`, \`now()\` is in ms, and header names are lower-case.

        - Non-GET requests go straight to the origin and are never cached.
        - Variants are keyed by \`req.url\` plus the request's values (trimmed, lower-cased, \`''\` if absent) for the header names in the stored response's \`vary\`.
        - **Storable**: status 200, Cache-Control has neither \`no-store\` nor \`private\`, and \`vary\` does not include \`*\`. Storing replaces any variant with the same key.
        - **Lifetime**: \`s-maxage\`, else \`max-age\`, else 0. Age is \`Math.floor((now() - storedAt) / 1000)\`. It is fresh if age < lifetime and \`no-cache\` is absent.
        - **Fresh hit**: return the stored response with extra headers \`age\` (string) and \`x-cache: 'HIT'\`.
        - **Stale hit with an etag**: call the origin with the request plus \`if-none-match: <stored etag>\`. On 304, set storedAt to now(), adopt the 304's \`cache-control\` if it sent one, and return the stored response with \`age: '0'\` and \`x-cache: 'REVALIDATED'\`. Otherwise store it if storable and return it with \`x-cache: 'MISS'\`.
        - **Miss, or stale without an etag**: call the origin, store if storable, and return with \`x-cache: 'MISS'\`.
        - Never mutate origin responses. Always add headers on copies.
      `,
      difficulty: 3,
      starter: starter('createHttpCache({ now, origin })'),
      solution: code`
        function parseCC(header) {
          const out = {};
          for (const part of (header ?? '').split(',')) {
            const p = part.trim();
            if (!p) continue;
            const eq = p.indexOf('=');
            if (eq === -1) out[p.toLowerCase()] = true;
            else {
              const v = p.slice(eq + 1).trim();
              out[p.slice(0, eq).trim().toLowerCase()] = /^[0-9]+$/.test(v) ? Number(v) : v;
            }
          }
          return out;
        }

        export function createHttpCache({ now, origin }) {
          const store = new Map(); // url -> [{ names, values, res, storedAt }]
          const varyNames = (res) =>
            (res.headers.vary ?? '').split(',').map((n) => n.trim().toLowerCase()).filter(Boolean);
          const valueOf = (req, name) => String(req.headers[name] ?? '').trim().toLowerCase();
          const sameKey = (v, names, values) =>
            v.names.length === names.length && names.every((n) => v.names.includes(n) && v.values[n] === values[n]);

          function find(req) {
            return (store.get(req.url) ?? []).find((v) => v.names.every((n) => v.values[n] === valueOf(req, n)));
          }
          function storable(res) {
            if (res.status !== 200) return false;
            const cc = parseCC(res.headers['cache-control']);
            if (cc['no-store'] || cc.private) return false;
            return !varyNames(res).includes('*');
          }
          function save(req, res) {
            const names = varyNames(res);
            const values = Object.fromEntries(names.map((n) => [n, valueOf(req, n)]));
            const list = (store.get(req.url) ?? []).filter((v) => !sameKey(v, names, values));
            list.push({ names, values, res, storedAt: now() });
            store.set(req.url, list);
          }
          const tag = (res, xcache, age) => ({
            ...res,
            headers: { ...res.headers, ...(age === undefined ? {} : { age: String(age) }), 'x-cache': xcache },
          });
          function fromOrigin(req, sent) {
            const res = origin(sent);
            if (storable(res)) save(req, res);
            return tag(res, 'MISS');
          }

          return {
            fetch(req) {
              if (req.method !== 'GET') return origin(req);
              const hit = find(req);
              if (!hit) return fromOrigin(req, req);
              const cc = parseCC(hit.res.headers['cache-control']);
              const lifetime = typeof cc['s-maxage'] === 'number' ? cc['s-maxage'] : typeof cc['max-age'] === 'number' ? cc['max-age'] : 0;
              const age = Math.floor((now() - hit.storedAt) / 1000);
              if (!cc['no-cache'] && age < lifetime) return tag(hit.res, 'HIT', age);
              const etag = hit.res.headers.etag;
              if (!etag) return fromOrigin(req, req);
              const res = origin({ ...req, headers: { ...req.headers, 'if-none-match': etag } });
              if (res.status === 304) {
                hit.storedAt = now();
                if (res.headers['cache-control'] !== undefined) {
                  hit.res = { ...hit.res, headers: { ...hit.res.headers, 'cache-control': res.headers['cache-control'] } };
                }
                return tag(hit.res, 'REVALIDATED', 0);
              }
              if (storable(res)) save(req, res);
              return tag(res, 'MISS');
            },
          };
        }
      `,
      tests: [
        { name: 'miss, then fresh hit with age', code: "assert.equal(typeof mod.createHttpCache, 'function', 'export createHttpCache'); let t = 0; const calls = []; const cache = mod.createHttpCache({ now: () => t, origin: (req) => { calls.push(req); return { status: 200, headers: { 'cache-control': 'max-age=60' }, body: 'v1' }; } }); const a = cache.fetch({ method: 'GET', url: '/a', headers: {} }); assert.equal(a.headers['x-cache'], 'MISS'); assert.equal(a.body, 'v1'); t = 30500; const b = cache.fetch({ method: 'GET', url: '/a', headers: {} }); assert.equal(b.headers['x-cache'], 'HIT'); assert.equal(b.headers.age, '30'); assert.equal(b.body, 'v1'); assert.equal(calls.length, 1); t = 60000; assert.equal(cache.fetch({ method: 'GET', url: '/a', headers: {} }).headers['x-cache'], 'MISS', 'stale without etag refetches'); assert.equal(calls.length, 2);" },
        { name: 'stale with etag revalidates via 304', code: "let t = 0; const calls = []; const cache = mod.createHttpCache({ now: () => t, origin: (req) => { calls.push(req.headers['if-none-match'] ?? null); if (req.headers['if-none-match'] === '\"e1\"') return { status: 304, headers: { 'cache-control': 'max-age=100' }, body: '' }; return { status: 200, headers: { 'cache-control': 'max-age=10', etag: '\"e1\"' }, body: 'big body' }; } }); cache.fetch({ method: 'GET', url: '/r', headers: {} }); t = 15000; const r = cache.fetch({ method: 'GET', url: '/r', headers: {} }); assert.equal(r.headers['x-cache'], 'REVALIDATED'); assert.equal(r.body, 'big body'); assert.equal(r.headers.age, '0'); assert.deepStrictEqual(calls, [null, '\"e1\"']); t = 100000; const h = cache.fetch({ method: 'GET', url: '/r', headers: {} }); assert.equal(h.headers['x-cache'], 'HIT', 'the 304 refreshed storedAt and adopted max-age=100'); assert.equal(h.headers.age, '85'); assert.equal(calls.length, 2);" },
        { name: 'no-store and private are not cached', code: "let n = 0; const mk = (cc) => mod.createHttpCache({ now: () => 0, origin: () => { n++; return { status: 200, headers: { 'cache-control': cc }, body: 'x' }; } }); const a = mk('no-store'); a.fetch({ method: 'GET', url: '/', headers: {} }); a.fetch({ method: 'GET', url: '/', headers: {} }); const b = mk('private, max-age=60'); b.fetch({ method: 'GET', url: '/', headers: {} }); b.fetch({ method: 'GET', url: '/', headers: {} }); assert.equal(n, 4);" },
        { name: 'Vary separates variants', code: "let n = 0; const cache = mod.createHttpCache({ now: () => 0, origin: (req) => { n++; return { status: 200, headers: { 'cache-control': 'max-age=60', vary: 'Accept-Language' }, body: 'lang:' + (req.headers['accept-language'] ?? '-') }; } }); const get = (lang) => cache.fetch({ method: 'GET', url: '/home', headers: lang ? { 'accept-language': lang } : {} }); assert.equal(get('en').body, 'lang:en'); assert.equal(get('fr').body, 'lang:fr'); const again = get(' EN '); assert.equal(again.headers['x-cache'], 'HIT'); assert.equal(again.body, 'lang:en'); assert.equal(get(null).body, 'lang:-'); assert.equal(n, 3);" },
        { name: 'non-GET bypasses, s-maxage wins, no-cache always revalidates', code: "let t = 0; let n = 0; const cache = mod.createHttpCache({ now: () => t, origin: (req) => { n++; if (req.url === '/nc') return req.headers['if-none-match'] ? { status: 304, headers: {}, body: '' } : { status: 200, headers: { 'cache-control': 'no-cache, max-age=60', etag: '\"n\"' }, body: 'nc' }; return { status: 200, headers: { 'cache-control': 'max-age=1, s-maxage=100' }, body: 'p' }; } }); cache.fetch({ method: 'POST', url: '/p', headers: {} }); cache.fetch({ method: 'GET', url: '/p', headers: {} }); t = 50000; assert.equal(cache.fetch({ method: 'GET', url: '/p', headers: {} }).headers['x-cache'], 'HIT', 's-maxage=100 applies to a shared cache'); assert.equal(n, 2); cache.fetch({ method: 'GET', url: '/nc', headers: {} }); const r = cache.fetch({ method: 'GET', url: '/nc', headers: {} }); assert.equal(r.headers['x-cache'], 'REVALIDATED'); assert.equal(r.body, 'nc'); assert.equal(n, 4);" },
        { name: 'revalidation does not touch the request', code: "let t = 0; const cache = mod.createHttpCache({ now: () => t, origin: (req) => (req.headers['if-none-match'] ? { status: 304, headers: {}, body: '' } : { status: 200, headers: { 'cache-control': 'max-age=1', etag: '\"e\"' }, body: 'b' }) }); cache.fetch({ method: 'GET', url: '/', headers: {} }); t = 5000; const req = { method: 'GET', url: '/', headers: { accept: 'text/html' } }; assert.equal(cache.fetch(req).headers['x-cache'], 'REVALIDATED'); assert.deepStrictEqual(req.headers, { accept: 'text/html' }, 'add if-none-match on a copy');" },
        { name: 'origin responses are not mutated', code: "const res = { status: 200, headers: { 'cache-control': 'max-age=60' }, body: 'x' }; const cache = mod.createHttpCache({ now: () => 0, origin: () => res }); cache.fetch({ method: 'GET', url: '/', headers: {} }); cache.fetch({ method: 'GET', url: '/', headers: {} }); assert.deepStrictEqual(res.headers, { 'cache-control': 'max-age=60' });" },
      ],
      hints: [
        'Store an array of variants per URL. Each variant remembers its Vary names, the request values for them, the response and storedAt.',
        'Write small helpers (parseCC, storable, find, save, tag) and the fetch flow becomes a short decision ladder.',
        'For revalidation, send a copy of the request with if-none-match added. On 304, refresh storedAt instead of replacing the body.',
      ],
      explanation:
        'This puts the whole module together the way a CDN or browser cache does: storability rules decide what enters, Vary decides which stored variant answers, s-maxage or max-age decides freshness, and ETags turn expiry into a cheap 304 instead of a full download. The revalidation path is the payoff. A big body is fetched once, after which the origin only confirms "still current" while the cache keeps serving its stored copy and resets the freshness clock. Copying responses before adding age and x-cache headers keeps the cache from corrupting the objects it stores. That kind of shared-mutable-state bug is very hard to trace in a real proxy.',
      skills: ['http-semantics', 'caching'],
    }),
  ])
);

export default module_('http-caching', 'HTTP Caching', [etags304, cacheControlVary, systemsView]);
