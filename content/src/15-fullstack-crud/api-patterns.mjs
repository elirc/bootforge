import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';
import { createHash, scryptSync } from 'node:crypto';

// Build-time helpers so expected values in fnEx cases are never hand-computed.
const b64url = (s) => Buffer.from(s).toString('base64url');
const tokenOf = (payload) => b64url(JSON.stringify(payload));
const sha256 = (s) => createHash('sha256').update(s).digest('hex');
// Password hashing uses scrypt with a low cost (N = 1024) so tests stay fast; production keeps the default or higher.
const scryptHex = (password, salt) => scryptSync(password, salt, 32, { N: 1024 }).toString('hex');

/** Extra tests for a fnEx whose prompt asks for a second export. */
const plusTests = (ex, more) => ({ ...ex, tests: [...ex.tests, ...more] });
const DECODE_TESTS = [
  { name: 'decodePayload reverses encodePayload', code: `assert.equal(typeof mod.decodePayload, 'function', 'export decodePayload');\nassert.deepStrictEqual(mod.decodePayload(${JSON.stringify(tokenOf({ sub: 'u1', exp: 1000 }))}), { sub: 'u1', exp: 1000 });\nassert.deepStrictEqual(mod.decodePayload(${JSON.stringify(tokenOf([1, 2]))}), [1, 2]);` },
  { name: 'decodePayload returns null for text that is not base64url JSON', code: `assert.equal(mod.decodePayload('!!!'), null);\nassert.equal(mod.decodePayload(${JSON.stringify(b64url('{"a":'))}), null);` },
];

// ---------- Lesson: pagination ----------

const SAMPLE_ROWS = [
  { id: 1, title: 'a' },
  { id: 2, title: 'b' },
  { id: 3, title: 'c' },
  { id: 4, title: 'd' },
  { id: 5, title: 'e' },
  { id: 6, title: 'f' },
  { id: 7, title: 'g' },
];

const paginationLesson = lesson(
  'pagination',
  'Pagination: Offset & Cursor',
  `
## Never return the whole table

Every production list endpoint pages its results. Two families:

- **Offset pagination** — \`?page=3&limit=20\` → skip \`(page-1)*limit\` rows, take \`limit\`. Simple, supports "jump to page 7", but drifts when rows are inserted while the user browses.
- **Cursor (keyset) pagination** — the client sends back an opaque cursor that encodes "where I stopped" (usually the last id). Stable under concurrent inserts; no random access.

### Worked example: parsing the query safely

Query values arrive as **strings** (or are absent) and clients lie, so parsing is defensive:

\`\`\`js
function parsePagination(query) {
  let page = Number.parseInt(query.page, 10);
  if (Number.isNaN(page) || page < 1) page = 1;        // default + floor
  let limit = Number.parseInt(query.limit, 10);
  if (Number.isNaN(limit)) limit = 20;                  // default
  limit = Math.min(100, Math.max(1, limit));            // clamp 1..100
  return { page, limit };
}
\`\`\`

Line by line: \`parseInt\` with an explicit radix turns \`'3'\` into 3 and \`'abc'\` (or \`undefined\`) into \`NaN\`; the NaN check applies the default; and the clamp caps \`limit\` so \`?limit=100000\` can never make your server serialize a hundred thousand rows. The clamp is a **server-side defense** — the client is untrusted input.

An opaque cursor is just the id, encoded so clients treat it as a black box: \`Buffer.from('id:42').toString('base64url')\`. A cursor page answers \`{ items, nextCursor }\`, with \`nextCursor: null\` on the last page. A cursor that does not decode is client input gone wrong: answer **400** naming \`cursor\`, and never quietly restart from the first page, because an infinite-scroll client would then loop over the same rows forever.

### Common mistakes

- Trusting \`query.limit\` without clamping — one request can take the server down.
- Computing \`totalPages\` as \`total / limit\` without \`Math.ceil\` — 21 rows at limit 10 is **3** pages, not 2.1.
- Building cursors from page numbers; a cursor must identify a *row*, not a position.
- Treating a garbage cursor as "no cursor". The client gets page one again and cannot tell that its token was rejected.
`,
  [
    quiz({
      slug: 'quiz-clamp-why',
      prompt:
        'Why must the server clamp `?limit=` to a maximum instead of trusting the client?',
      options: [
        'One huge request would fetch and serialize an enormous result set',
        'HTTP caps query parameter values at 1000',
        'Databases reject LIMIT values above 500, so the query would fail outright',
        'An unclamped limit lets the client read rows that belong to other users',
      ],
      answer: 0,
      explanation:
        'Query parameters are untrusted input. `?limit=10000000` would make the server read, serialize, and ship millions of rows in one request. Clamping to a server-chosen maximum (and flooring at 1) bounds the work any single request can cause.',
    }),
    quiz({
      slug: 'quiz-cursor-vs-offset',
      prompt:
        'A feed gets new rows inserted constantly. Why does cursor pagination beat page/offset pagination here?',
      options: [
        'The cursor names the last row seen, so inserts cannot shift items across pages',
        'A cursor holds a lock on the feed, so no rows can be inserted between requests',
        'OFFSET is not supported by most databases',
        'Cursor pagination lets the client jump straight to page 50',
      ],
      answer: 0,
      explanation:
        'With offset pagination, inserting 5 rows between two requests shifts every offset by 5 — the user sees duplicates or misses rows. A cursor says "rows after id 42", which is immune to inserts above it. The trade-off is real: cursors cannot jump to an arbitrary page number.',
    }),
    quiz({
      slug: 'quiz-meta-why',
      prompt: 'Why do list responses carry `meta: { page, totalPages, total }` alongside `data` instead of just the rows?',
      options: [
        'The pager needs whole-collection facts ("page 2 of 9") that the slice cannot reveal',
        'JSON cannot serialize a bare top-level array, so rows must be wrapped in an object',
        'It makes the JSON smaller',
        'meta is where authentication tokens are returned',
      ],
      answer: 0,
      explanation:
        'From 20 rows alone a client cannot tell whether it has page 2 of 2 or 2 of 900 — the envelope carries the collection-level truth the slice destroyed. The `{ data, meta }` shape is the de facto standard for exactly this reason, and you will build it by hand in this lesson.',
    }),
    outputEx({
      slug: 'output-offset-slice',
      code: code`
        const rows = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
        const page = 2;
        const limit = 3;
        const start = (page - 1) * limit;
        console.log(start);
        console.log(rows.slice(start, start + limit));
        console.log(Math.ceil(rows.length / limit));
      `,
      explanation:
        'Page 2 at limit 3 starts at index (2-1)×3 = 3, so the slice is `["d","e","f"]`. Total pages is `ceil(7/3)` = 3 — the last, partial page still counts as a page.',
    }),
    ...variants(
      [
        {
          slug: 'to-positive-int',
          title: 'Defensive integer parse',
          fn: 'toPositiveInt',
          desc: "parses `raw` with `Number.parseInt(raw, 10)` and returns the result, or `fallback` when the parse is `NaN` or the value is less than 1 (args: raw, fallback)",
          cases: [
            { args: ['3', 1], expect: 3 },
            { args: ['abc', 1], expect: 1 },
            { args: ['0', 5], expect: 5 },
            { args: ['-2', 7], expect: 7 },
            { args: ['1', 9], expect: 1 },
          ],
          sol: code`
            export function toPositiveInt(raw, fallback) {
              const n = Number.parseInt(raw, 10);
              if (Number.isNaN(n) || n < 1) return fallback;
              return n;
            }
          `,
          hint: 'parseInt with radix 10, then check Number.isNaN and the < 1 floor.',
          why: 'Query values are strings or absent, so every numeric query param goes through this exact gauntlet: parse with an explicit radix, reject NaN, reject out-of-range. Returning the fallback (instead of throwing) keeps list endpoints forgiving of junk input.',
        },
        {
          slug: 'clamp-limit',
          title: 'Clamp the page size',
          fn: 'clampLimit',
          desc: 'clamps the number `limit` into the inclusive range `[1, max]` (args: limit, max)',
          cases: [
            { args: [20, 100], expect: 20 },
            { args: [100000, 100], expect: 100 },
            { args: [0, 100], expect: 1 },
            { args: [-5, 50], expect: 1 },
          ],
          sol: code`
            export function clampLimit(limit, max) {
              return Math.min(max, Math.max(1, limit));
            }
          `,
          hint: 'Math.max enforces the floor of 1, Math.min the ceiling of max.',
          why: 'The inner `Math.max(1, limit)` raises anything below 1 up to 1 (a limit of 0 would make every page empty forever); the outer `Math.min(max, …)` caps runaway values. This two-call clamp is the standard idiom.',
        },
        {
          slug: 'total-pages',
          title: 'Count the pages',
          fn: 'totalPages',
          desc: 'returns how many pages `total` rows make at `limit` rows per page — the last partial page counts, and 0 rows is 0 pages (args: total, limit)',
          cases: [
            { args: [21, 10], expect: 3 },
            { args: [20, 10], expect: 2 },
            { args: [1, 10], expect: 1 },
            { args: [0, 10], expect: 0 },
          ],
          sol: code`
            export function totalPages(total, limit) {
              return Math.ceil(total / limit);
            }
          `,
          hint: 'One Math.ceil of the division handles every case, including 0.',
          why: '`Math.ceil` rounds the fractional page up: 21/10 = 2.1 → 3 pages, because the last row still needs somewhere to live. `ceil(0/10)` is 0, so the empty case needs no special guard.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'parse-pagination',
      title: 'parsePagination',
      prompt: code`
        Export \`parsePagination(query)\` where \`query\` is an object whose values are strings (keys may be absent). Return \`{ page, limit }\`:
        - \`page\`: \`Number.parseInt(query.page, 10)\`; if NaN or < 1 use \`1\`.
        - \`limit\`: \`Number.parseInt(query.limit, 10)\`; if NaN use \`20\`; then clamp into \`[1, 100]\`.
      `,
      fn: 'parsePagination',
      cases: [
        { args: [{}], expect: { page: 1, limit: 20 } },
        { args: [{ page: '3', limit: '50' }], expect: { page: 3, limit: 50 } },
        { args: [{ page: '0', limit: '100000' }], expect: { page: 1, limit: 100 } },
        { args: [{ page: 'abc', limit: '-2' }], expect: { page: 1, limit: 1 } },
      ],
      difficulty: 2,
      starter: 'export function parsePagination(query) {\n  // your code here\n}\n',
      solution: code`
        export function parsePagination(query) {
          let page = Number.parseInt(query.page, 10);
          if (Number.isNaN(page) || page < 1) page = 1;
          let limit = Number.parseInt(query.limit, 10);
          if (Number.isNaN(limit)) limit = 20;
          limit = Math.min(100, Math.max(1, limit));
          return { page, limit };
        }
      `,
      hints: [
        'Parse each value separately; missing keys give parseInt(undefined) → NaN.',
        'Note the asymmetry: a limit of 0 or -2 is clamped to 1, not defaulted to 20.',
      ],
      explanation:
        'This is the front door of every list endpoint: defaults for absent values, NaN rejection for junk, and a clamp so clients cannot dictate server load. The asymmetry is deliberate — an out-of-range limit is *clamped* (the client asked for "a lot" or "few", give the nearest legal amount), while a nonsensical page falls back to the first page.',
    }),
    fnEx({
      slug: 'paginate-rows',
      title: 'paginate',
      prompt: code`
        Export \`paginate(rows, { page, limit })\` returning \`{ data, meta }\` where:
        - \`data\` is the slice for that page: rows \`(page-1)*limit\` up to (exclusive) \`page*limit\`,
        - \`meta\` is \`{ page, totalPages, total }\` with \`total = rows.length\` and \`totalPages = Math.ceil(total / limit)\`.
        A page past the end returns an empty \`data\` array (meta still reports the real totals).
      `,
      fn: 'paginate',
      cases: [
        {
          args: [SAMPLE_ROWS, { page: 1, limit: 3 }],
          expect: { data: SAMPLE_ROWS.slice(0, 3), meta: { page: 1, totalPages: 3, total: 7 } },
        },
        {
          args: [SAMPLE_ROWS, { page: 3, limit: 3 }],
          expect: { data: SAMPLE_ROWS.slice(6, 9), meta: { page: 3, totalPages: 3, total: 7 } },
        },
        {
          args: [SAMPLE_ROWS, { page: 9, limit: 3 }],
          expect: { data: [], meta: { page: 9, totalPages: 3, total: 7 } },
        },
        {
          args: [[], { page: 1, limit: 10 }],
          expect: { data: [], meta: { page: 1, totalPages: 0, total: 0 } },
        },
      ],
      difficulty: 2,
      starter: 'export function paginate(rows, { page, limit }) {\n  // your code here\n}\n',
      solution: code`
        export function paginate(rows, { page, limit }) {
          const total = rows.length;
          const start = (page - 1) * limit;
          return {
            data: rows.slice(start, start + limit),
            meta: { page, totalPages: Math.ceil(total / limit), total },
          };
        }
      `,
      hints: [
        'slice past the end of an array just returns [] — no guard needed.',
        'meta reports facts about the whole collection, not about the slice.',
      ],
      explanation:
        'The `{ data, meta }` envelope is the canonical list-response shape: clients render `data` and build their pager UI from `meta`. `slice` is forgiving — out-of-range indexes yield an empty array — so the "page past the end" case falls out for free while `meta` still tells the client the truth about how many pages exist.',
    }),
    fnEx({
      slug: 'encode-cursor',
      title: 'Opaque cursor: encode',
      prompt:
        "Export `encodeCursor(id)` that returns the base64url encoding of the string `'id:' + id`. Use `Buffer.from(...).toString('base64url')`.",
      fn: 'encodeCursor',
      cases: [
        { args: [42], expect: b64url('id:42') },
        { args: [7], expect: b64url('id:7') },
        { args: [123], expect: b64url('id:123') },
      ],
      difficulty: 2,
      starter: 'export function encodeCursor(id) {\n  // your code here\n}\n',
      solution: code`
        export function encodeCursor(id) {
          return Buffer.from('id:' + id).toString('base64url');
        }
      `,
      hints: ["Build the string 'id:' + id first, then Buffer.from(...).toString('base64url')."],
      explanation:
        "Base64url is base64 made URL-safe (no `+`, `/`, or padding `=`), so the cursor can ride in a query string untouched. Encoding is not encryption — it just makes the cursor *opaque*, signalling to clients 'hand this back verbatim, do not construct your own'.",
    }),
    fnEx({
      slug: 'decode-cursor',
      title: 'Opaque cursor: decode defensively',
      prompt: code`
        Export \`decodeCursor(cursor)\` that reverses \`encodeCursor\`: base64url-decode the string, require the \`id:\` prefix, parse the rest with \`Number.parseInt(..., 10)\`. Return the id number, or \`null\` when anything is off (missing prefix, non-numeric id, or the parsed id is less than 1). Decode with \`Buffer.from(cursor, 'base64url').toString()\`.
      `,
      fn: 'decodeCursor',
      cases: [
        { args: [b64url('id:42')], expect: 42 },
        { args: [b64url('id:7')], expect: 7 },
        { args: [b64url('user:9')], expect: null },
        { args: [b64url('id:abc')], expect: null },
        { args: [b64url('id:0')], expect: null },
        { args: [b64url('id:1')], expect: 1 },
      ],
      difficulty: 2,
      starter: 'export function decodeCursor(cursor) {\n  // your code here\n}\n',
      solution: code`
        export function decodeCursor(cursor) {
          const text = Buffer.from(cursor, 'base64url').toString();
          if (!text.startsWith('id:')) return null;
          const id = Number.parseInt(text.slice(3), 10);
          if (Number.isNaN(id) || id < 1) return null;
          return id;
        }
      `,
      hints: [
        'Decode first, then validate the prefix with startsWith.',
        "slice(3) drops 'id:'; parse what remains and reject NaN and ids below 1.",
      ],
      explanation:
        'Cursors come from the client, which means they come from anyone. Decoding must assume hostility: wrong prefix, garbage after it, zero or negative ids — all collapse to `null`, which the endpoint answers with a 400 naming `cursor` (never a silent restart from page one). Validate-after-decode is the mirror image of encode and twice the code, as defensive paths usually are.',
    }),
    fnEx({
      slug: 'cursor-page',
      title: 'Keyset page',
      prompt: code`
        Export \`cursorPage(rows, cursor, limit)\` for rows sorted ascending by \`id\`:
        - A \`null\` cursor means "start from the beginning".
        - Otherwise decode it like \`decodeCursor\` (base64url of \`'id:' + id\`). A cursor that does not decode (wrong prefix, non-numeric or non-positive id) returns \`{ error: 'invalid_cursor' }\`, which the handler answers with a 400. Never treat it as no cursor.
        - \`items\` = the first \`limit\` rows whose \`id\` is **greater than** the cursor id.
        - \`nextCursor\` = \`encodeCursor(lastItem.id)\` if more matching rows remain after this page, else \`null\`.
        Return \`{ items, nextCursor }\`.
      `,
      fn: 'cursorPage',
      cases: [
        {
          args: [SAMPLE_ROWS, null, 3],
          expect: { items: SAMPLE_ROWS.slice(0, 3), nextCursor: b64url('id:3') },
        },
        {
          args: [SAMPLE_ROWS, b64url('id:3'), 3],
          expect: { items: SAMPLE_ROWS.slice(3, 6), nextCursor: b64url('id:6') },
        },
        {
          args: [SAMPLE_ROWS, b64url('id:6'), 3],
          expect: { items: SAMPLE_ROWS.slice(6), nextCursor: null },
        },
        {
          args: [SAMPLE_ROWS, b64url('id:7'), 3],
          expect: { items: [], nextCursor: null },
        },
        {
          args: [SAMPLE_ROWS, b64url('id:1'), 2],
          expect: { items: SAMPLE_ROWS.slice(1, 3), nextCursor: b64url('id:3') },
        },
        {
          args: [SAMPLE_ROWS, b64url('user:3'), 3],
          expect: { error: 'invalid_cursor' },
        },
        {
          args: [SAMPLE_ROWS, b64url('id:abc'), 3],
          expect: { error: 'invalid_cursor' },
        },
        {
          args: [SAMPLE_ROWS, b64url('id:0'), 3],
          expect: { error: 'invalid_cursor' },
        },
        {
          args: [SAMPLE_ROWS, 'not a cursor!', 3],
          expect: { error: 'invalid_cursor' },
        },
      ],
      difficulty: 3,
      starter: 'export function cursorPage(rows, cursor, limit) {\n  // your code here\n}\n',
      solution: code`
        function decode(cursor) {
          const text = Buffer.from(cursor, 'base64url').toString();
          if (!text.startsWith('id:')) return null;
          const id = Number.parseInt(text.slice(3), 10);
          return Number.isNaN(id) || id < 1 ? null : id;
        }

        export function cursorPage(rows, cursor, limit) {
          const after = cursor === null ? 0 : decode(cursor);
          if (after === null) return { error: 'invalid_cursor' };
          const matching = rows.filter((r) => r.id > after);
          const items = matching.slice(0, limit);
          const nextCursor =
            matching.length > limit
              ? Buffer.from('id:' + items[items.length - 1].id).toString('base64url')
              : null;
          return { items, nextCursor };
        }
      `,
      hints: [
        'Filter rows with id > the decoded cursor id first, then slice off the page.',
        'There is a next page exactly when the filtered rows outnumber the slice you took.',
        'Only `null` means "start from the beginning". A cursor that was sent but does not decode is an error result, so the client learns its token was rejected.',
      ],
      explanation:
        'Keyset pagination in one function: "rows after id N, take limit". A cursor the server did not issue is refused instead of silently restarting at page one, which would make an infinite-scroll client loop over the same rows. The `matching.length > limit` check is the clean way to decide whether a next page exists — you already have the filtered set, so comparing lengths costs nothing. The SQL twin of this function is `WHERE id > ? ORDER BY id LIMIT ?`, which you will write in the data-layer module.',
    }),
    fnEx({
      slug: 'build-page-links',
      title: 'Page links',
      prompt: code`
        Export \`buildPageLinks(basePath, page, totalPages)\` returning \`{ self, prev, next }\`:
        - \`self\` = \`basePath + '?page=' + page\`
        - \`prev\` = the same for \`page - 1\`, or \`null\` when \`page <= 1\`
        - \`next\` = the same for \`page + 1\`, or \`null\` when \`page >= totalPages\`
      `,
      fn: 'buildPageLinks',
      cases: [
        {
          args: ['/todos', 2, 5],
          expect: { self: '/todos?page=2', prev: '/todos?page=1', next: '/todos?page=3' },
        },
        { args: ['/todos', 1, 5], expect: { self: '/todos?page=1', prev: null, next: '/todos?page=2' } },
        { args: ['/todos', 5, 5], expect: { self: '/todos?page=5', prev: '/todos?page=4', next: null } },
        { args: ['/todos', 1, 1], expect: { self: '/todos?page=1', prev: null, next: null } },
      ],
      difficulty: 2,
      starter: 'export function buildPageLinks(basePath, page, totalPages) {\n  // your code here\n}\n',
      solution: code`
        export function buildPageLinks(basePath, page, totalPages) {
          const link = (p) => basePath + '?page=' + p;
          return {
            self: link(page),
            prev: page > 1 ? link(page - 1) : null,
            next: page < totalPages ? link(page + 1) : null,
          };
        }
      `,
      hints: [
        'A tiny local helper that formats one link keeps the three fields readable.',
        'Edges: no prev on page 1, no next on the last page — null, not a missing key.',
      ],
      explanation:
        'Returning navigation links from the API (a HATEOAS-lite touch) means clients never compute URLs themselves — the server stays free to change its URL scheme. Explicit `null` (rather than omitting the key) makes the "no previous page" state visible and keeps the response shape constant, which typed clients appreciate.',
    }),
    ...variants(
      [
        {
          slug: 'offset-for',
          title: 'Offset arithmetic',
          fn: 'offsetFor',
          desc: 'returns the number of rows to skip for a page: `(page - 1) * limit` (args: page, limit)',
          cases: [
            { args: [1, 20], expect: 0 },
            { args: [4, 25], expect: 75 },
            { args: [2, 10], expect: 10 },
          ],
          sol: 'export function offsetFor(page, limit) {\n  return (page - 1) * limit;\n}',
          hint: 'Pages before this one, times rows per page.',
          why: 'This one-liner is the bridge between the API vocabulary (page numbers, 1-based) and the storage vocabulary (offsets, 0-based). Keeping it a named function means the off-by-one lives in exactly one place.',
        },
        {
          slug: 'has-next-page',
          title: 'Is there a next page?',
          fn: 'hasNextPage',
          desc: 'returns `true` when more rows exist beyond this page: `page * limit < total` (args: total, page, limit)',
          cases: [
            { args: [21, 2, 10], expect: true },
            { args: [20, 2, 10], expect: false },
            { args: [0, 1, 10], expect: false },
          ],
          sol: 'export function hasNextPage(total, page, limit) {\n  return page * limit < total;\n}',
          hint: 'Rows consumed through this page vs rows that exist in total.',
          why: '`page * limit` is how many rows pages 1..page can hold; if the total exceeds it, something is left over. This single comparison fuels the next link and the "load more" button without speculatively fetching the next page.',
        },
        {
          slug: 'items-on-page',
          title: 'Rows on a given page',
          fn: 'itemsOnPage',
          desc: 'returns how many rows page `page` actually holds: the full `limit` mid-collection, fewer on the last page, 0 past the end (args: total, page, limit)',
          cases: [
            { args: [21, 1, 10], expect: 10 },
            { args: [21, 3, 10], expect: 1 },
            { args: [21, 4, 10], expect: 0 },
          ],
          sol: code`
            export function itemsOnPage(total, page, limit) {
              const remaining = total - (page - 1) * limit;
              return Math.min(limit, Math.max(0, remaining));
            }
          `,
          hint: 'Rows remaining after skipping earlier pages, clamped into [0, limit].',
          why: 'Remaining-then-clamp covers all three regimes in two lines: full pages (clamped by limit), the short last page (clamped by what remains), and pages past the end (clamped at 0). UIs use this to render the right number of skeleton rows before data arrives.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'page-window',
      title: 'Pager window',
      prompt: code`
        Export \`pageWindow(page, totalPages, width)\` returning the array of page numbers a pager widget shows: \`width\` consecutive pages containing \`page\`, centered when possible (\`page - Math.floor(width / 2)\` as the ideal start) and clamped so the window never leaves \`[1, totalPages]\`. When \`totalPages <= width\`, return all pages \`1..totalPages\`.
      `,
      fn: 'pageWindow',
      cases: [
        { args: [5, 10, 3], expect: [4, 5, 6] },
        { args: [1, 10, 3], expect: [1, 2, 3] },
        { args: [10, 10, 3], expect: [8, 9, 10] },
        { args: [2, 2, 5], expect: [1, 2] },
      ],
      difficulty: 2,
      starter: 'export function pageWindow(page, totalPages, width) {\n  // your code here\n}\n',
      solution: code`
        export function pageWindow(page, totalPages, width) {
          if (totalPages <= width) {
            return Array.from({ length: totalPages }, (_, i) => i + 1);
          }
          let start = page - Math.floor(width / 2);
          start = Math.max(1, Math.min(start, totalPages - width + 1));
          return Array.from({ length: width }, (_, i) => start + i);
        }
      `,
      hints: [
        'Compute the ideal centered start, then clamp it into [1, totalPages - width + 1].',
        'Array.from({ length: n }, (_, i) => start + i) builds the run.',
      ],
      explanation:
        'The pager strip under every table («4 5 6») is a clamp problem: center on the current page, but slide the window instead of truncating it at the edges — page 1 shows [1,2,3], not [0,1,2] trimmed. Clamping the START (not the individual numbers) is what keeps the window always exactly `width` wide when enough pages exist.',
    }),
    fnEx({
      slug: 'paginate-query-challenge',
      title: 'Challenge: the full list envelope',
      prompt: code`
        Compose the lesson. Export \`listResponse(rows, query, basePath)\` that:
        1. Parses \`query\` exactly like \`parsePagination\` (page default 1, limit default 20 clamped to [1, 100]).
        2. Paginates \`rows\` like \`paginate\`.
        3. Adds links like \`buildPageLinks\`.
        Return \`{ data, meta, links }\` where \`meta = { page, totalPages, total }\`.
      `,
      fn: 'listResponse',
      cases: [
        {
          args: [SAMPLE_ROWS, { page: '2', limit: '3' }, '/todos'],
          expect: {
            data: SAMPLE_ROWS.slice(3, 6),
            meta: { page: 2, totalPages: 3, total: 7 },
            links: { self: '/todos?page=2', prev: '/todos?page=1', next: '/todos?page=3' },
          },
        },
        {
          args: [SAMPLE_ROWS, {}, '/todos'],
          expect: {
            data: SAMPLE_ROWS,
            meta: { page: 1, totalPages: 1, total: 7 },
            links: { self: '/todos?page=1', prev: null, next: null },
          },
        },
        {
          args: [SAMPLE_ROWS, { page: 'abc', limit: '2' }, '/items'],
          expect: {
            data: SAMPLE_ROWS.slice(0, 2),
            meta: { page: 1, totalPages: 4, total: 7 },
            links: { self: '/items?page=1', prev: null, next: '/items?page=2' },
          },
        },
        {
          args: [SAMPLE_ROWS, { page: '0', limit: '3' }, '/todos'],
          expect: {
            data: SAMPLE_ROWS.slice(0, 3),
            meta: { page: 1, totalPages: 3, total: 7 },
            links: { self: '/todos?page=1', prev: null, next: '/todos?page=2' },
          },
        },
      ],
      difficulty: 3,
      starter: 'export function listResponse(rows, query, basePath) {\n  // your code here\n}\n',
      solution: code`
        export function listResponse(rows, query, basePath) {
          let page = Number.parseInt(query.page, 10);
          if (Number.isNaN(page) || page < 1) page = 1;
          let limit = Number.parseInt(query.limit, 10);
          if (Number.isNaN(limit)) limit = 20;
          limit = Math.min(100, Math.max(1, limit));

          const total = rows.length;
          const totalPages = Math.ceil(total / limit);
          const start = (page - 1) * limit;
          const link = (p) => basePath + '?page=' + p;

          return {
            data: rows.slice(start, start + limit),
            meta: { page, totalPages, total },
            links: {
              self: link(page),
              prev: page > 1 ? link(page - 1) : null,
              next: page < totalPages ? link(page + 1) : null,
            },
          };
        }
      `,
      hints: [
        'You wrote all three pieces already — this exercise is about wiring them in order.',
        'Parse first; everything downstream uses the *cleaned* page and limit, never the raw query.',
      ],
      explanation:
        'The pipeline shape — parse untrusted input into clean values, compute over clean values, decorate the result — is the skeleton of every real list endpoint. Note that the links are built from the clamped page, so even a request for `?page=abc` produces a coherent, navigable response instead of echoing garbage back.',
    }),
  ]
);

// ---------- Lesson: filtering-sorting ----------

const TASK_ROWS = [
  { id: 1, title: 'Write spec', status: 'done', priority: 2, createdAt: '2024-01-01' },
  { id: 2, title: 'Build API', status: 'doing', priority: 3, createdAt: '2024-01-02' },
  { id: 3, title: 'Add tests', status: 'todo', priority: 1, createdAt: '2024-01-03' },
  { id: 4, title: 'Deploy app', status: 'todo', priority: 2, createdAt: '2024-01-04' },
  { id: 5, title: 'Write docs', status: 'todo', priority: 0, createdAt: '2024-01-05' },
];

const filteringLesson = lesson(
  'filtering-sorting',
  'Filtering, Sorting & Whitelists',
  `
## ?status=todo&sort=createdAt:desc

List endpoints grow filters and sorts immediately. The parts: a **sort parser** that turns \`'createdAt:desc,name'\` into structured orderings, a **filter engine** that applies typed operators, and — crucially — a **whitelist** so clients can only touch fields you chose to expose.

### Worked example: parsing a sort string

\`\`\`js
function parseSort(raw) {
  return raw.split(',').map((part) => {
    const [field, dir] = part.split(':');
    return { field, dir: dir === 'desc' ? 'desc' : 'asc' };
  });
}
parseSort('createdAt:desc,name');
// [{ field: 'createdAt', dir: 'desc' }, { field: 'name', dir: 'asc' }]
\`\`\`

Split on commas for multiple orderings, split each on \`:\` for the direction, and default anything that isn't exactly \`'desc'\` to \`'asc'\` — never trust the raw string further than that.

### Why whitelist?

If you pass \`query.sort\` straight into an ORM or SQL string, the client can sort by (and therefore probe) any column — \`passwordHash\`, \`internalCost\` — or inject SQL outright. The rule: **parse, then validate against an allowlist, and reject with a helpful error listing every unknown field**, not just the first.

### Common mistakes

- Comparing numbers with string comparison (\`'10' < '9'\` is true!). Keep numbers as numbers.
- Sorting the caller's array in place — \`Array.prototype.sort\` mutates. Copy first (\`[...rows].sort(...)\`).
- Failing on the first bad field. Collect **all** errors so the client can fix its request in one round trip.
`,
  [
    quiz({
      slug: 'quiz-whitelist-why',
      prompt:
        'Your endpoint passes `query.sort` directly into the SQL ORDER BY clause. What is the risk?',
      options: [
        'It allows SQL injection, and sorting by private columns leaks their values',
        'Sorting is slow without an index, so the endpoint might take 50ms longer',
        'None: ORDER BY only reorders the rows, so it can never read or change data',
        'An unknown column makes the database throw a syntax error, which fails safely',
      ],
      answer: 0,
      explanation:
        'ORDER BY with attacker-controlled text is an injection point like any other — and even "harmless" sorting by a hidden column leaks data (sort users by `password_hash` and watch the order change as you guess prefixes). A whitelist of allowed field names, checked before any SQL is built, closes both doors.',
    }),
    quiz({
      slug: 'quiz-sort-mutates',
      prompt: 'What is wrong with `rows.sort(byPriority)` inside a handler that received `rows` from a shared cache?',
      options: [
        '`sort` reorders the shared cached array in place for every reader',
        'Nothing: `sort` returns a sorted copy and leaves the original array untouched',
        '`sort` only works on arrays of strings',
        'It throws a TypeError, because every array returned by a cache is frozen',
      ],
      answer: 0,
      explanation:
        '`Array.prototype.sort` sorts **in place** and returns the same array. If the array is shared (a cache, a module-level seed, a repository\'s internal store), every other consumer now sees your ordering. The fix is one spread: `[...rows].sort(byPriority)` sorts a private copy.',
    }),
    outputEx({
      slug: 'output-string-number-sort',
      code: code`
        const byString = ['10', '9', '2'].sort();
        console.log(byString);
        const byNumber = [10, 9, 2].sort((a, b) => a - b);
        console.log(byNumber);
      `,
      difficulty: 2,
      hints: ['Default sort compares as strings — character by character.'],
      explanation:
        "Default `sort()` coerces to strings and compares code units: '10' < '2' < '9' because '1' sorts before '2'. Numbers need the comparator `(a, b) => a - b`. Every filtering/sorting bug report that says \"page 10 sorts before page 9\" is this.",
    }),
    fnEx({
      slug: 'parse-sort-one',
      title: 'Parse one ordering',
      prompt:
        "Export `parseSortOne(part)` that turns `'field:dir'` (or just `'field'`) into `{ field, dir }`, where `dir` is `'desc'` only when the text after `:` is exactly `'desc'`, otherwise `'asc'`.",
      fn: 'parseSortOne',
      cases: [
        { args: ['createdAt:desc'], expect: { field: 'createdAt', dir: 'desc' } },
        { args: ['name'], expect: { field: 'name', dir: 'asc' } },
        { args: ['priority:asc'], expect: { field: 'priority', dir: 'asc' } },
        { args: ['title:DESC'], expect: { field: 'title', dir: 'asc' } },
      ],
      difficulty: 2,
      starter: 'export function parseSortOne(part) {\n  // your code here\n}\n',
      solution: code`
        export function parseSortOne(part) {
          const [field, dir] = part.split(':');
          return { field, dir: dir === 'desc' ? 'desc' : 'asc' };
        }
      `,
      hints: ["split(':') then destructure.", "Anything that is not exactly 'desc' — including 'DESC' and undefined — defaults to 'asc'."],
      explanation:
        "Destructuring the split handles both shapes: `'name'` splits into `['name']`, so `dir` is `undefined` and falls into the `'asc'` default. Being strict about `'desc'` (case-sensitive, exact) keeps the parser predictable — normalizing creative client input is a job you decline.",
    }),
    fnEx({
      slug: 'parse-sort',
      title: 'Parse a full sort string',
      prompt:
        "Export `parseSort(raw)` that splits `raw` on `,` and parses each part like `parseSortOne`, returning the array of `{ field, dir }` orderings in order. An empty string returns `[]`.",
      fn: 'parseSort',
      cases: [
        {
          args: ['createdAt:desc,name'],
          expect: [
            { field: 'createdAt', dir: 'desc' },
            { field: 'name', dir: 'asc' },
          ],
        },
        { args: ['priority'], expect: [{ field: 'priority', dir: 'asc' }] },
        { args: [''], expect: [] },
      ],
      difficulty: 2,
      starter: 'export function parseSort(raw) {\n  // your code here\n}\n',
      solution: code`
        export function parseSort(raw) {
          if (raw === '') return [];
          return raw.split(',').map((part) => {
            const [field, dir] = part.split(':');
            return { field, dir: dir === 'desc' ? 'desc' : 'asc' };
          });
        }
      `,
      hints: [
        "Guard the empty string first — ''.split(',') is [''], not [].",
        'Then it is split + map over the single-part parser.',
      ],
      explanation:
        "The one trap is the empty string: `''.split(',')` yields `['']`, which would parse into a bogus `{ field: '', dir: 'asc' }`. An explicit empty-check keeps the result honest. The order of the array matters — it becomes the precedence of a multi-key sort.",
    }),
    fnEx({
      slug: 'compare-rows',
      title: 'Multi-key comparator',
      prompt: code`
        Export \`compareRows(a, b, orderings)\` where \`orderings\` is an array of \`{ field, dir }\`. Walk the orderings in order: for the first field where the rows differ, return \`-1\` if \`a[field] < b[field]\` else \`1\` — flipped when \`dir\` is \`'desc'\`. If no field differs, return \`0\`.
      `,
      fn: 'compareRows',
      cases: [
        { args: [{ p: 1 }, { p: 2 }, [{ field: 'p', dir: 'asc' }]], expect: -1 },
        { args: [{ p: 1 }, { p: 2 }, [{ field: 'p', dir: 'desc' }]], expect: 1 },
        {
          args: [
            { p: 2, n: 'a' },
            { p: 2, n: 'b' },
            [
              { field: 'p', dir: 'desc' },
              { field: 'n', dir: 'asc' },
            ],
          ],
          expect: -1,
        },
        { args: [{ p: 3 }, { p: 3 }, [{ field: 'p', dir: 'asc' }]], expect: 0 },
      ],
      difficulty: 2,
      starter: 'export function compareRows(a, b, orderings) {\n  // your code here\n}\n',
      solution: code`
        export function compareRows(a, b, orderings) {
          for (const { field, dir } of orderings) {
            if (a[field] === b[field]) continue;
            const base = a[field] < b[field] ? -1 : 1;
            return dir === 'desc' ? -base : base;
          }
          return 0;
        }
      `,
      hints: [
        'Loop over the orderings; skip to the next one when the fields are equal.',
        'Compute the ascending answer first, then negate it for desc.',
      ],
      explanation:
        'A multi-key sort is just "first key that disagrees wins". Computing the ascending comparison and negating for `desc` keeps one comparison expression instead of four branches. Returning 0 when all keys tie makes the comparator well-behaved (and leaves tied rows in their original relative order — JS sorts are stable).',
    }),
    codeEx({
      slug: 'sort-rows',
      title: 'sortRows (without mutating)',
      prompt: code`
        Export \`sortRows(rows, orderings)\` that returns a **new** array sorted by the multi-key comparator from the previous exercise (first differing field wins; \`-1\`/\`1\` by \`<\`, flipped for \`'desc'\`). The input array must not be mutated.
      `,
      difficulty: 2,
      starter: 'export function sortRows(rows, orderings) {\n  // your code here\n}\n',
      solution: code`
        export function sortRows(rows, orderings) {
          return [...rows].sort((a, b) => {
            for (const { field, dir } of orderings) {
              if (a[field] === b[field]) continue;
              const base = a[field] < b[field] ? -1 : 1;
              return dir === 'desc' ? -base : base;
            }
            return 0;
          });
        }
      `,
      tests: [
        {
          name: 'sorts by priority desc, then title asc',
          code:
            "assert.equal(typeof mod.sortRows, 'function', 'export sortRows');\n" +
            'const rows = [\n' +
            "  { title: 'b', priority: 1 },\n" +
            "  { title: 'a', priority: 2 },\n" +
            "  { title: 'a', priority: 1 },\n" +
            '];\n' +
            "const sorted = mod.sortRows(rows, [{ field: 'priority', dir: 'desc' }, { field: 'title', dir: 'asc' }]);\n" +
            "assert.deepStrictEqual(sorted, [\n" +
            "  { title: 'a', priority: 2 },\n" +
            "  { title: 'a', priority: 1 },\n" +
            "  { title: 'b', priority: 1 },\n" +
            ']);',
        },
        {
          name: 'does not mutate the input array',
          code:
            'const rows = [{ n: 2 }, { n: 1 }];\n' +
            "const out = mod.sortRows(rows, [{ field: 'n', dir: 'asc' }]);\n" +
            "assert.notStrictEqual(out, rows, 'returned array must be a new array');\n" +
            'assert.deepStrictEqual(rows, [{ n: 2 }, { n: 1 }]);',
        },
        {
          name: 'numeric fields sort numerically',
          code:
            'const rows = [{ n: 10 }, { n: 9 }, { n: 2 }];\n' +
            "assert.deepStrictEqual(mod.sortRows(rows, [{ field: 'n', dir: 'asc' }]).map((r) => r.n), [2, 9, 10]);",
        },
      ],
      hints: [
        'Spread into a new array before calling .sort.',
        'The comparator body is exactly your compareRows loop.',
      ],
      explanation:
        'The copy-then-sort idiom (`[...rows].sort(cmp)`) is non-negotiable in handlers: the rows you receive often belong to a repository or cache, and in-place sorting would corrupt shared state. Because the comparator compares values with `<` (not string coercion), numbers order numerically — 2, 9, 10.',
    }),
    ...variants(
      [
        {
          slug: 'filter-eq',
          title: 'Filter: eq',
          fn: 'filterEq',
          desc: 'returns the rows where `row[field] === value` (args: rows, field, value)',
          cases: [
            { args: [TASK_ROWS, 'status', 'todo'], expect: TASK_ROWS.filter((r) => r.status === 'todo') },
            { args: [TASK_ROWS, 'priority', 2], expect: TASK_ROWS.filter((r) => r.priority === 2) },
            { args: [TASK_ROWS, 'status', 'archived'], expect: [] },
          ],
          sol: "export function filterEq(rows, field, value) {\n  return rows.filter((r) => r[field] === value);\n}",
          hint: 'One filter with strict equality.',
          why: "Strict equality means `priority: 2` never matches the string '2' — type-aware filtering starts with refusing coercion. Equality is the default operator every filter syntax falls back to.",
        },
        {
          slug: 'filter-contains',
          title: 'Filter: contains',
          fn: 'filterContains',
          desc: 'returns the rows whose string `row[field]` contains `value` case-insensitively (args: rows, field, value)',
          cases: [
            { args: [TASK_ROWS, 'title', 'write'], expect: TASK_ROWS.filter((r) => r.title.toLowerCase().includes('write')) },
            { args: [TASK_ROWS, 'title', 'API'], expect: TASK_ROWS.filter((r) => r.title.toLowerCase().includes('api')) },
            { args: [TASK_ROWS, 'title', 'zzz'], expect: [] },
          ],
          sol: code`
            export function filterContains(rows, field, value) {
              const needle = value.toLowerCase();
              return rows.filter((r) => r[field].toLowerCase().includes(needle));
            }
          `,
          hint: 'Lowercase both sides, then .includes.',
          why: "Case-insensitive substring match is what users mean by 'search'. Lowercasing the needle once outside the loop (instead of per row) is a small but real courtesy to the CPU. This is the in-memory twin of SQL's LIKE '%...%'.",
        },
        {
          slug: 'filter-gte',
          title: 'Filter: gte',
          fn: 'filterGte',
          desc: 'returns the rows where `row[field] >= value` (args: rows, field, value)',
          cases: [
            { args: [TASK_ROWS, 'priority', 2], expect: TASK_ROWS.filter((r) => r.priority >= 2) },
            { args: [TASK_ROWS, 'priority', 0], expect: TASK_ROWS },
            { args: [TASK_ROWS, 'priority', 99], expect: [] },
          ],
          sol: "export function filterGte(rows, field, value) {\n  return rows.filter((r) => r[field] >= value);\n}",
          hint: 'filter with >=.',
          why: 'gte/lte turn a single field into a range query (`priority >= 2`, `createdAt >= date`). Numbers compare numerically because both sides stay numbers — the type-preservation discipline from parsing pays off here.',
        },
        {
          slug: 'filter-lte',
          title: 'Filter: lte',
          fn: 'filterLte',
          desc: "returns the rows where `row[field] <= value` — with string fields this gives 'on or before' for ISO dates (args: rows, field, value)",
          cases: [
            { args: [TASK_ROWS, 'createdAt', '2024-01-03'], expect: TASK_ROWS.filter((r) => r.createdAt <= '2024-01-03') },
            { args: [TASK_ROWS, 'priority', 1], expect: TASK_ROWS.filter((r) => r.priority <= 1) },
          ],
          sol: "export function filterLte(rows, field, value) {\n  return rows.filter((r) => r[field] <= value);\n}",
          hint: 'filter with <= — ISO date strings compare correctly as strings.',
          why: "ISO-8601 dates ('2024-01-03') sort and compare correctly as plain strings because the fields run from most to least significant — the whole reason APIs standardize on that format. One `<=` serves numbers and dates alike.",
        },
      ],
      (p) =>
        pureFnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}. Return a new array; do not mutate.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(rows, field, value) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    pureFnEx({
      slug: 'apply-filters',
      title: 'applyFilters',
      prompt: code`
        Export \`applyFilters(rows, filters)\` where \`filters\` is an array of \`{ field, op, value }\` with ops:
        - \`'eq'\` — \`row[field] === value\`
        - \`'contains'\` — case-insensitive substring match on the string field
        - \`'gte'\` — \`row[field] >= value\`
        - \`'lte'\` — \`row[field] <= value\`
        All filters must match (AND). Return a new array; do not mutate the input.
      `,
      fn: 'applyFilters',
      cases: [
        {
          args: [TASK_ROWS, [{ field: 'status', op: 'eq', value: 'todo' }]],
          expect: TASK_ROWS.filter((r) => r.status === 'todo'),
        },
        {
          args: [
            TASK_ROWS,
            [
              { field: 'status', op: 'eq', value: 'todo' },
              { field: 'priority', op: 'gte', value: 2 },
            ],
          ],
          expect: TASK_ROWS.filter((r) => r.status === 'todo' && r.priority >= 2),
        },
        {
          args: [TASK_ROWS, [{ field: 'title', op: 'contains', value: 'write' }]],
          expect: TASK_ROWS.filter((r) => r.title.toLowerCase().includes('write')),
        },
        { args: [TASK_ROWS, []], expect: TASK_ROWS },
        {
          args: [TASK_ROWS, [{ field: 'priority', op: 'lte', value: 1 }]],
          expect: TASK_ROWS.filter((r) => r.priority <= 1),
        },
      ],
      difficulty: 2,
      starter: 'export function applyFilters(rows, filters) {\n  // your code here\n}\n',
      solution: code`
        function matches(row, { field, op, value }) {
          if (op === 'eq') return row[field] === value;
          if (op === 'contains')
            return String(row[field]).toLowerCase().includes(String(value).toLowerCase());
          if (op === 'gte') return row[field] >= value;
          if (op === 'lte') return row[field] <= value;
          return false;
        }

        export function applyFilters(rows, filters) {
          return rows.filter((row) => filters.every((f) => matches(row, f)));
        }
      `,
      hints: [
        'One helper that answers "does this row match this one filter?"',
        'Then rows.filter(row => filters.every(f => ...)) gives you the AND semantics.',
      ],
      explanation:
        '`filter` + `every` is the AND of filter engines everywhere: a row survives only if every predicate approves. Dispatching on `op` in one small helper keeps each operator testable and makes "add an op" a one-line change. An empty filter list means `every` is vacuously true — all rows pass, which is the correct default.',
    }),
    fnEx({
      slug: 'validate-fields',
      title: 'Whitelist validation',
      prompt: code`
        Export \`validateFields(requested, allowed)\` — both arrays of field-name strings. Return \`{ ok: true }\` when every requested field is in \`allowed\`; otherwise \`{ ok: false, errors }\` where \`errors\` has one string \`'unknown field: NAME'\` for **each** unknown field, in request order.
      `,
      fn: 'validateFields',
      cases: [
        { args: [['status', 'priority'], ['status', 'priority', 'title']], expect: { ok: true } },
        {
          args: [['status', 'passwordHash'], ['status', 'priority']],
          expect: { ok: false, errors: ['unknown field: passwordHash'] },
        },
        {
          args: [['a', 'b'], ['c']],
          expect: { ok: false, errors: ['unknown field: a', 'unknown field: b'] },
        },
        { args: [[], ['status']], expect: { ok: true } },
      ],
      difficulty: 2,
      starter: 'export function validateFields(requested, allowed) {\n  // your code here\n}\n',
      solution: code`
        export function validateFields(requested, allowed) {
          const errors = requested
            .filter((f) => !allowed.includes(f))
            .map((f) => 'unknown field: ' + f);
          if (errors.length === 0) return { ok: true };
          return { ok: false, errors };
        }
      `,
      hints: [
        'Collect ALL unknown fields, not just the first.',
        'filter the unknowns, map them to messages, then decide ok by errors.length.',
      ],
      explanation:
        'Collect-all-errors beats fail-fast for API ergonomics: a client with three typos fixes them in one round trip instead of three. The whitelist itself is the security boundary — the validator runs on parsed field names *before* any of them reach a sort, a filter, or a SQL string.',
    }),
    quiz({
      slug: 'quiz-and-default',
      prompt: 'A client sends `?status=todo&priority=2`. What do multiple filters conventionally mean in a list API?',
      options: [
        'AND: a row must satisfy every filter',
        'OR — a row matching any filter is returned',
        'XOR — exactly one filter must match',
        'The server picks whichever gives more results',
      ],
      answer: 0,
      explanation:
        'Stacked filters narrow: "todo items AND priority 2" mirrors how people refine searches. OR semantics exist but are opt-in (an explicit `?any=` or query-language syntax), because a default of OR would make adding a filter *grow* the result set — the opposite of what every user expects.',
    }),
    ...variants(
      [
        {
          slug: 'parse-filter-triple',
          title: 'Parse a filter expression',
          fn: 'parseFilterTriple',
          desc: "parses `'field:op:value'` into `{ field, op, value }` (value stays a string); the value may itself contain `:` — split on the FIRST two colons only",
          cases: [
            { args: ['priority:gte:2'], expect: { field: 'priority', op: 'gte', value: '2' } },
            { args: ['status:eq:todo'], expect: { field: 'status', op: 'eq', value: 'todo' } },
            { args: ['at:gte:10:30'], expect: { field: 'at', op: 'gte', value: '10:30' } },
          ],
          sol: code`
            export function parseFilterTriple(raw) {
              const [field, op, ...rest] = raw.split(':');
              return { field, op, value: rest.join(':') };
            }
          `,
          hint: 'split, destructure two parts, re-join the rest.',
          why: "Rest-destructuring plus re-join is the standard 'split on the first N separators' idiom — values like times ('10:30') survive intact. The value staying a string is deliberate: type conversion belongs to the field's declared type, not the parser.",
        },
        {
          slug: 'count-by',
          title: 'Facet counts',
          fn: 'countBy',
          desc: 'tallies rows by the value of `field`, returning an object of value → count (args: rows, field)',
          cases: [
            { args: [TASK_ROWS, 'status'], expect: { done: 1, doing: 1, todo: 3 } },
            { args: [[], 'status'], expect: {} },
          ],
          sol: code`
            export function countBy(rows, field) {
              const counts = {};
              for (const row of rows) {
                counts[row[field]] = (counts[row[field]] ?? 0) + 1;
              }
              return counts;
            }
          `,
          hint: 'The counting-into-an-object pattern: (counts[k] ?? 0) + 1.',
          why: 'These tallies are the numbers in faceted filters — "todo (3), doing (1), done (1)" — computed in one pass. The `?? 0` bootstrap handles each first occurrence; SQL spells the same thing GROUP BY + COUNT.',
        },
        {
          slug: 'distinct-values',
          title: 'Distinct filter options',
          fn: 'distinctValues',
          desc: 'returns the distinct values of `field` across rows, in first-appearance order (args: rows, field)',
          cases: [
            { args: [TASK_ROWS, 'status'], expect: ['done', 'doing', 'todo'] },
            { args: [TASK_ROWS, 'priority'], expect: [2, 3, 1, 0] },
            { args: [[], 'status'], expect: [] },
          ],
          sol: code`
            export function distinctValues(rows, field) {
              return [...new Set(rows.map((r) => r[field]))];
            }
          `,
          hint: 'map the field out, dedupe with a Set, spread back to an array.',
          why: 'Sets preserve insertion order in JavaScript, so map → Set → spread dedupes while keeping first-appearance order — exactly what a filter dropdown needs. One expression replaces a loop with a seen-check.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'query-pipeline-challenge',
      title: 'Challenge: filter → sort → paginate',
      prompt: code`
        Export \`queryRows(rows, options, allowedFields)\` where \`options\` is \`{ filters, sort, page, limit }\` (\`filters\`: array of \`{ field, op, value }\` with ops eq/contains/gte/lte; \`sort\`: array of \`{ field, dir }\`; \`page\`/\`limit\`: already-clean numbers).
        1. Validate every filter field and sort field against \`allowedFields\`; on any unknown return \`{ ok: false, errors: ['unknown field: NAME', ...] }\` (filter fields first, then sort fields, in order; no deduplication).
        2. Otherwise apply filters (AND), then multi-key sort (first differing field; \`<\` → -1, flipped for desc), then paginate.
        Return \`{ ok: true, data, meta: { page, totalPages, total } }\` where \`total\` counts the **filtered** rows.
      `,
      fn: 'queryRows',
      cases: [
        {
          args: [
            TASK_ROWS,
            {
              filters: [{ field: 'status', op: 'eq', value: 'todo' }],
              sort: [{ field: 'priority', dir: 'desc' }],
              page: 1,
              limit: 2,
            },
            ['status', 'priority', 'title'],
          ],
          expect: {
            ok: true,
            data: [
              { id: 4, title: 'Deploy app', status: 'todo', priority: 2, createdAt: '2024-01-04' },
              { id: 3, title: 'Add tests', status: 'todo', priority: 1, createdAt: '2024-01-03' },
            ],
            meta: { page: 1, totalPages: 2, total: 3 },
          },
        },
        {
          args: [
            TASK_ROWS,
            {
              filters: [{ field: 'secret', op: 'eq', value: 1 }],
              sort: [{ field: 'nope', dir: 'asc' }],
              page: 1,
              limit: 10,
            },
            ['status', 'priority'],
          ],
          expect: { ok: false, errors: ['unknown field: secret', 'unknown field: nope'] },
        },
        {
          args: [TASK_ROWS, { filters: [{ field: 'secret', op: 'eq', value: 1 }], sort: [], page: 1, limit: 10 }, ['status']],
          expect: { ok: false, errors: ['unknown field: secret'] },
        },
        {
          args: [TASK_ROWS, { filters: [{ field: 'priority', op: 'gte', value: 2 }], sort: [{ field: 'id', dir: 'asc' }], page: 1, limit: 10 }, ['priority', 'id']],
          expect: { ok: true, data: TASK_ROWS.filter((r) => r.priority >= 2), meta: { page: 1, totalPages: 1, total: 3 } },
        },
        {
          args: [
            TASK_ROWS,
            { filters: [], sort: [{ field: 'title', dir: 'asc' }], page: 2, limit: 3 },
            ['title'],
          ],
          expect: {
            ok: true,
            data: [
              { id: 5, title: 'Write docs', status: 'todo', priority: 0, createdAt: '2024-01-05' },
              { id: 1, title: 'Write spec', status: 'done', priority: 2, createdAt: '2024-01-01' },
            ],
            meta: { page: 2, totalPages: 2, total: 5 },
          },
        },
      ],
      difficulty: 3,
      starter: 'export function queryRows(rows, options, allowedFields) {\n  // your code here\n}\n',
      solution: code`
        export function queryRows(rows, { filters, sort, page, limit }, allowedFields) {
          const requested = [...filters.map((f) => f.field), ...sort.map((s) => s.field)];
          const errors = requested
            .filter((f) => !allowedFields.includes(f))
            .map((f) => 'unknown field: ' + f);
          if (errors.length > 0) return { ok: false, errors };

          const matches = (row, { field, op, value }) => {
            if (op === 'eq') return row[field] === value;
            if (op === 'contains')
              return String(row[field]).toLowerCase().includes(String(value).toLowerCase());
            if (op === 'gte') return row[field] >= value;
            if (op === 'lte') return row[field] <= value;
            return false;
          };
          const filtered = rows.filter((row) => filters.every((f) => matches(row, f)));

          const sorted = [...filtered].sort((a, b) => {
            for (const { field, dir } of sort) {
              if (a[field] === b[field]) continue;
              const base = a[field] < b[field] ? -1 : 1;
              return dir === 'desc' ? -base : base;
            }
            return 0;
          });

          const total = sorted.length;
          const start = (page - 1) * limit;
          return {
            ok: true,
            data: sorted.slice(start, start + limit),
            meta: { page, totalPages: Math.ceil(total / limit), total },
          };
        }
      `,
      hints: [
        'Order is load-bearing: validate → filter → sort → paginate. Pagination always comes last.',
        'total is the filtered count, captured BEFORE slicing the page.',
        'Build the requested-fields list as filter fields followed by sort fields to get the error order right.',
      ],
      explanation:
        'This is the whole list endpoint as one pure function. The stage order is not stylistic: validating first means no attacker-chosen field ever reaches the engine; filtering before sorting means you sort fewer rows; paginating last means `meta.total` reflects what matched, not what shipped. Every CRUD framework you will ever use is doing exactly this under the hood.',
    }),
  ]
);

// ---------- Lesson: auth-tokens ----------

const authLesson = lesson(
  'auth-tokens',
  'Bearer Tokens & Password Hashes',
  `
## Who is asking?

Authenticated APIs read identity from the \`Authorization\` header: \`Authorization: Bearer <token>\`. In this lesson you hand-roll the moving parts: header parsing, a JWT-*shaped* token (first unsigned, then signed with an HMAC), expiry checks, and slow salted password hashes. Nothing a library does later will be magic.

### Worked example: an unsigned token

\`\`\`js
function makeToken(sub, exp) {
  return Buffer.from(JSON.stringify({ sub, exp })).toString('base64url');
}
function readToken(token) {
  try {
    const payload = JSON.parse(Buffer.from(token, 'base64url').toString());
    if (typeof payload.sub !== 'string' || typeof payload.exp !== 'number') return null;
    return payload;
  } catch {
    return null;
  }
}
\`\`\`

\`sub\` (subject) is who the token identifies; \`exp\` is when it stops being valid, as a millisecond timestamp. Encoding is JSON → base64url. Decoding wraps *everything* in try/catch: invalid base64, invalid JSON, wrong shape — any of them means \`null\`, never a crash. **This token is readable and forgeable by anyone** — real JWTs append a cryptographic signature; the parsing and expiry logic, however, is identical.

### Signing it: an HMAC over the body

\`\`\`js
import { createHmac, timingSafeEqual } from 'node:crypto';
const mac = (body, secret) => createHmac('sha256', secret).update(body).digest('base64url');
const token = body + '.' + mac(body, secret);          // body = base64url(JSON payload)
// verify: split on '.', recompute mac(body, secret), compare with timingSafeEqual, THEN parse the body
\`\`\`

The HMAC is a fingerprint only the holder of \`secret\` can compute, so a client that edits \`sub\` cannot produce a matching signature. Check the signature **before** you trust anything in the payload, and compare with \`timingSafeEqual\` (equal lengths first) so the response time does not reveal how many characters matched. This is what a JWT with HS256 does; in production you use a maintained library, but you now know what it checks.

### Two rules you keep forever

1. **Inject the clock.** \`isExpired(token, nowMs)\` takes \`now\` as an argument. Code that calls \`Date.now()\` internally cannot be tested without time travel.
2. **Never store passwords; store slow, salted hashes.** \`scryptSync(password, salt, 32)\` with a random per-user salt, compared with \`timingSafeEqual\`. The salt makes identical passwords hash differently, which kills precomputed tables; the deliberate slowness makes every guess expensive. A fast hash such as \`sha256(salt + password)\` is the classic mistake: a GPU tries billions of those per second.

### Common mistakes

- \`header.split(' ')[1]\` accepts \`'Basic xyz'\` too. Check the scheme is exactly \`Bearer\`.
- Treating an *unparseable* token differently from an *expired* one — both are 401s, but log-worthy for different reasons.
`,
  [
    quiz({
      slug: 'quiz-unsigned-token',
      prompt:
        'Our hand-rolled token is base64url of the JSON payload, with no signature. Why can the server not trust `sub` from such a token?',
      options: [
        'Anyone can mint a token with any `sub`',
        'base64url is lossy, so the sub might be corrupted',
        'It can trust it as long as the token is sent over HTTPS',
        'It can trust it if the exp has not passed',
      ],
      answer: 0,
      explanation:
        "base64url is an encoding, not authentication: only a signature the server verifies makes the payload trustworthy. Encoding is reversible by everyone and provable by no one. A client can run `Buffer.from(JSON.stringify({sub:'admin',exp:9e15})).toString('base64url')` just like the server. Real JWTs fix this with an HMAC or asymmetric signature over the payload; HTTPS only protects the token in transit, not its honesty.",
    }),
    quiz({
      slug: 'quiz-inject-now',
      prompt: 'Why does `isExpired(token, nowMs)` take the current time as an argument instead of calling `Date.now()` inside?',
      options: [
        'So tests can pin the time and check both sides of expiry',
        'Date.now() makes a system call that is too slow to run in a hot path',
        'Date.now() is not available inside modules',
        'Because tokens store seconds and Date.now returns milliseconds',
      ],
      answer: 0,
      explanation:
        'A function that reads the real clock gives a different answer every millisecond — the boundary cases (expires in 1ms, expired 1ms ago) become untestable races. Injecting `now` makes the function pure: same inputs, same answer, forever. The same discipline applies to id generators and randomness.',
    }),
    quiz({
      slug: 'quiz-salt',
      prompt: 'Two users both choose the password `hunter2`. Why does salting make their stored hashes different, and why does that matter?',
      options: [
        'A per-user salt changes each hash, which defeats precomputed tables',
        'Salts encrypt the password so it can be decrypted later',
        'Salting slows each hash down, so brute-forcing any one password takes far longer',
        'It does not matter; sha256 alone is unbreakable',
      ],
      answer: 0,
      explanation:
        'Unsalted, identical passwords hash identically — one lookup table cracks every user at once. A per-user salt makes every hash unique, so each must be attacked individually and precomputed tables are useless. Salting does not slow anything down; that is the job of a deliberately slow hash (scrypt, bcrypt, argon2), which is why this course hashes passwords with scrypt.',
    }),
    fnEx({
      slug: 'parse-bearer',
      title: 'Parse the Authorization header',
      prompt: code`
        Export \`parseBearer(header)\` that returns the token from a header of the exact form \`'Bearer <token>'\` (capital B, single space, non-empty token). Return \`null\` for anything else, including \`null\`/missing input, a different scheme, or a bare \`'Bearer'\`.
      `,
      fn: 'parseBearer',
      cases: [
        { args: ['Bearer abc123'], expect: 'abc123' },
        { args: ['bearer abc123'], expect: null },
        { args: ['Basic abc123'], expect: null },
        { args: ['Bearer'], expect: null },
        { args: ['Bearer '], expect: null },
        { args: ['Bearer x'], expect: 'x' },
        { args: [null], expect: null },
      ],
      difficulty: 2,
      starter: 'export function parseBearer(header) {\n  // your code here\n}\n',
      solution: code`
        export function parseBearer(header) {
          if (typeof header !== 'string' || !header.startsWith('Bearer ')) return null;
          const token = header.slice(7);
          return token.length > 0 ? token : null;
        }
      `,
      hints: [
        "Check the type AND the exact 'Bearer ' prefix before slicing.",
        "slice(7) removes 'Bearer ' — then make sure something is left.",
      ],
      explanation:
        "The naive `header.split(' ')[1]` happily returns a token from `'Basic xyz'` — a scheme confusion bug. Checking the literal prefix `'Bearer '` pins the scheme, the space count, and the casing in one test, and the final length check rejects the degenerate `'Bearer '` with nothing after it.",
    }),
    plusTests(fnEx({
      slug: 'b64url-roundtrip',
      title: 'Payload encoding',
      prompt:
        "Export `encodePayload(payload)` returning `Buffer.from(JSON.stringify(payload)).toString('base64url')`, and `decodePayload(text)` reversing it — returning the parsed object, or `null` if parsing throws. (Two exports.)",
      fn: 'encodePayload',
      cases: [
        { args: [{ sub: 'u1', exp: 1000 }], expect: tokenOf({ sub: 'u1', exp: 1000 }) },
        { args: [{ a: 1 }], expect: tokenOf({ a: 1 }) },
      ],
      difficulty: 2,
      starter:
        'export function encodePayload(payload) {\n  // your code here\n}\n\nexport function decodePayload(text) {\n  // your code here\n}\n',
      solution: code`
        export function encodePayload(payload) {
          return Buffer.from(JSON.stringify(payload)).toString('base64url');
        }

        export function decodePayload(text) {
          try {
            return JSON.parse(Buffer.from(text, 'base64url').toString());
          } catch {
            return null;
          }
        }
      `,
      hints: [
        'encode: JSON.stringify then Buffer → base64url. decode: the mirror image inside try/catch.',
      ],
      explanation:
        'JSON → bytes → base64url is the exact body-encoding a JWT uses for its payload segment. The decode direction earns its try/catch: malformed base64 or truncated JSON must come back as a clean `null`, because this function sits directly on attacker-controlled input.',
    }), DECODE_TESTS),
    fnEx({
      slug: 'read-token',
      title: 'readToken with shape check',
      prompt: code`
        Export \`readToken(token)\`: base64url-decode and JSON-parse the token, then require the payload to be an object with a string \`sub\` and a number \`exp\`. Return the payload, or \`null\` on any decode/parse/shape failure.
      `,
      fn: 'readToken',
      cases: [
        { args: [tokenOf({ sub: 'u1', exp: 99 })], expect: { sub: 'u1', exp: 99 } },
        { args: [tokenOf({ sub: 'u1' })], expect: null },
        { args: [tokenOf({ sub: 7, exp: 99 })], expect: null },
        { args: ['!!!not-a-token!!!'], expect: null },
      ],
      difficulty: 2,
      starter: 'export function readToken(token) {\n  // your code here\n}\n',
      solution: code`
        export function readToken(token) {
          try {
            const payload = JSON.parse(Buffer.from(token, 'base64url').toString());
            if (payload === null || typeof payload !== 'object') return null;
            if (typeof payload.sub !== 'string' || typeof payload.exp !== 'number') return null;
            return payload;
          } catch {
            return null;
          }
        }
      `,
      hints: [
        'Decoding can throw; shape problems do not — handle both paths.',
        'Check typeof sub and typeof exp explicitly.',
      ],
      explanation:
        'Parsing and validating are different failures: try/catch handles "not even JSON", while the typeof checks handle "JSON, but not a token". Both collapse to `null` so callers have exactly one failure mode to branch on. Shape-checking parsed JSON before using it is non-optional on any network boundary.',
    }),
    fnEx({
      slug: 'is-expired',
      title: 'isExpired with injected clock',
      prompt: code`
        Export \`isExpired(token, nowMs)\`. Read the token like \`readToken\` (base64url JSON with string \`sub\`, number \`exp\`). Return \`true\` when the token is unreadable **or** \`payload.exp <= nowMs\`; return \`false\` only for a readable, still-valid token. Do not call \`Date.now()\`.
      `,
      fn: 'isExpired',
      cases: [
        { args: [tokenOf({ sub: 'u1', exp: 2000 }), 1000], expect: false },
        { args: [tokenOf({ sub: 'u1', exp: 2000 }), 2000], expect: true },
        { args: [tokenOf({ sub: 'u1', exp: 2000 }), 3000], expect: true },
        { args: ['garbage', 0], expect: true },
      ],
      difficulty: 2,
      starter: 'export function isExpired(token, nowMs) {\n  // your code here\n}\n',
      solution: code`
        export function isExpired(token, nowMs) {
          try {
            const payload = JSON.parse(Buffer.from(token, 'base64url').toString());
            if (typeof payload.sub !== 'string' || typeof payload.exp !== 'number') return true;
            return payload.exp <= nowMs;
          } catch {
            return true;
          }
        }
      `,
      hints: [
        'Unreadable counts as expired — fail closed.',
        'The boundary: exp exactly equal to now is expired (<=).',
      ],
      explanation:
        '"Fail closed" is the security default: anything you cannot positively verify is treated as invalid. The `<=` boundary is pinned deliberately — at the exact expiry instant the token is dead, and the test for `exp === now` documents that choice. Injecting `nowMs` is what lets that boundary be tested at all.',
    }),
    fnEx({
      slug: 'hash-password',
      title: 'Salted, slow password hash',
      prompt:
        "Export `hashPassword(password, salt)` returning a 32-byte scrypt hash as hex: `scryptSync(password, salt, 32, { N: 1024 })` from `node:crypto`, then `.toString('hex')`. (N is the cost factor. The exercise keeps it low so the tests run fast; production uses the default 16384 or more.)",
      fn: 'hashPassword',
      cases: [
        { args: ['hunter2', 's1'], expect: scryptHex('hunter2', 's1') },
        { args: ['hunter2', 's2'], expect: scryptHex('hunter2', 's2') },
        { args: ['', 'x'], expect: scryptHex('', 'x') },
      ],
      difficulty: 2,
      starter:
        "import { scryptSync } from 'node:crypto';\n\nexport function hashPassword(password, salt) {\n  // your code here\n}\n",
      solution: code`
        import { scryptSync } from 'node:crypto';

        export function hashPassword(password, salt) {
          return scryptSync(password, salt, 32, { N: 1024 }).toString('hex');
        }
      `,
      hints: ['scryptSync returns a Buffer of the requested length; convert it with toString.'],
      explanation:
        "The first two cases are the lesson: the same password with different salts produces unrelated hashes, which defeats precomputed tables. scrypt is also deliberately slow and memory-hungry, so each guess costs an attacker real time. A fast hash such as sha256 (even salted) is the wrong tool: it is built to be fast, and fast is exactly what a password cracker wants.",
    }),
    fnEx({
      slug: 'verify-password',
      title: 'Verify against the stored hash',
      prompt:
        'Export `verifyPassword(password, salt, expectedHex)` that returns `true` exactly when the scrypt hash of the attempt (`scryptSync(password, salt, 32, { N: 1024 })`) equals the stored hex hash. Compare with `timingSafeEqual` from `node:crypto`, not `===`. A malformed stored hash (wrong length) must return `false`, not throw.',
      fn: 'verifyPassword',
      cases: [
        { args: ['hunter2', 's1', scryptHex('hunter2', 's1')], expect: true },
        { args: ['hunter3', 's1', scryptHex('hunter2', 's1')], expect: false },
        { args: ['hunter2', 's2', scryptHex('hunter2', 's1')], expect: false },
        { args: ['hunter2', 's1', 'abcd'], expect: false },
      ],
      difficulty: 2,
      starter:
        "import { scryptSync, timingSafeEqual } from 'node:crypto';\n\nexport function verifyPassword(password, salt, expectedHex) {\n  // your code here\n}\n",
      solution: code`
        import { scryptSync, timingSafeEqual } from 'node:crypto';

        export function verifyPassword(password, salt, expectedHex) {
          const expected = Buffer.from(expectedHex, 'hex');
          const actual = scryptSync(password, salt, 32, { N: 1024 });
          return expected.length === actual.length && timingSafeEqual(actual, expected);
        }
      `,
      hints: ['Recompute the hash from the attempt with the stored salt, as a Buffer.', 'timingSafeEqual throws when the two Buffers differ in length, so check the length first.'],
      explanation:
        'Verification never decrypts anything: hashes are one-way. You re-run the same salted hash on the login attempt and compare. The third case shows why the salt is stored alongside the hash. `timingSafeEqual` takes the same time however many leading bytes match, so response timing leaks nothing about the stored hash; `===` stops at the first difference. It throws on a length mismatch, which is why the length is checked first.',
    }),
    ...variants(
      [
        {
          slug: 'read-sub',
          title: 'Read the subject',
          fn: 'readSub',
          desc: "returns the `sub` string from a valid token (base64url JSON with string `sub`, number `exp`), or `null` when the token is unreadable or mis-shaped",
          cases: [
            { args: [tokenOf({ sub: 'user-42', exp: 99 })], expect: 'user-42' },
            { args: [tokenOf({ exp: 99 })], expect: null },
            { args: ['???'], expect: null },
          ],
          sol: code`
            export function readSub(token) {
              try {
                const p = JSON.parse(Buffer.from(token, 'base64url').toString());
                if (typeof p.sub !== 'string' || typeof p.exp !== 'number') return null;
                return p.sub;
              } catch {
                return null;
              }
            }
          `,
          hint: 'Same decode-and-shape-check dance, then return just the sub.',
          why: 'Handlers rarely want the whole payload — they want "who is this?". Wrapping the decode in a purpose-named accessor keeps the null-handling in one place instead of sprinkled through route code.',
        },
        {
          slug: 'token-remaining',
          title: 'Time to live',
          fn: 'tokenRemainingMs',
          desc: 'returns how many milliseconds a valid token has left (`exp - nowMs`, floored at 0), or `0` when the token is unreadable (args: token, nowMs)',
          cases: [
            { args: [tokenOf({ sub: 'u', exp: 5000 }), 3000], expect: 2000 },
            { args: [tokenOf({ sub: 'u', exp: 5000 }), 9000], expect: 0 },
            { args: ['nope', 0], expect: 0 },
          ],
          sol: code`
            export function tokenRemainingMs(token, nowMs) {
              try {
                const p = JSON.parse(Buffer.from(token, 'base64url').toString());
                if (typeof p.sub !== 'string' || typeof p.exp !== 'number') return 0;
                return Math.max(0, p.exp - nowMs);
              } catch {
                return 0;
              }
            }
          `,
          hint: 'Math.max(0, exp - now); unreadable tokens have zero life.',
          why: 'Clients use remaining-TTL to schedule refreshes ("renew when under 60s left"). Flooring at 0 means the caller never sees a negative duration, and unreadable → 0 keeps the fail-closed convention: no life in a token you cannot read.',
        },
        {
          slug: 'should-refresh',
          title: 'Refresh window',
          fn: 'shouldRefresh',
          desc: 'returns `true` when a valid token expires within `windowMs` of `nowMs` but is not yet expired (`0 < exp - nowMs <= windowMs`); unreadable or already-expired tokens return `false` (args: token, nowMs, windowMs)',
          cases: [
            { args: [tokenOf({ sub: 'u', exp: 5000 }), 4500, 1000], expect: true },
            { args: [tokenOf({ sub: 'u', exp: 5000 }), 1000, 1000], expect: false },
            { args: [tokenOf({ sub: 'u', exp: 5000 }), 6000, 1000], expect: false },
            { args: ['bad', 0, 1000], expect: false },
            { args: [tokenOf({ sub: 'u', exp: 5000 }), 4000, 1000], expect: true },
            { args: [tokenOf({ sub: 'u', exp: 5000 }), 4999, 1000], expect: true },
            { args: [tokenOf({ sub: 'u', exp: 5000 }), 5000, 1000], expect: false },
          ],
          sol: code`
            export function shouldRefresh(token, nowMs, windowMs) {
              try {
                const p = JSON.parse(Buffer.from(token, 'base64url').toString());
                if (typeof p.sub !== 'string' || typeof p.exp !== 'number') return false;
                const left = p.exp - nowMs;
                return left > 0 && left <= windowMs;
              } catch {
                return false;
              }
            }
          `,
          hint: 'Compute the remaining time and check it sits inside (0, windowMs].',
          why: 'Refresh-before-expiry is how real apps avoid mid-request 401s: inside the window, renew; already dead, re-login (refreshing a dead token is pointless, hence `false`). The half-open interval (0, windowMs] is the entire logic.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}. Do not call \`Date.now()\`.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'make-token',
          title: 'Mint a token',
          fn: 'makeToken',
          desc: 'returns the base64url encoding of `JSON.stringify({ sub, exp })` (args: sub, exp)',
          cases: [
            { args: ['u1', 1000], expect: tokenOf({ sub: 'u1', exp: 1000 }) },
            { args: ['admin', 99], expect: tokenOf({ sub: 'admin', exp: 99 }) },
          ],
          sol: code`
            export function makeToken(sub, exp) {
              return Buffer.from(JSON.stringify({ sub, exp })).toString('base64url');
            }
          `,
          hint: 'Build the payload object, stringify, Buffer → base64url.',
          why: 'Minting is the login endpoint’s job: authenticate the password, then issue `{ sub, exp }`. Property order matters for byte-identical output ({ sub, exp }, as written), which is why tests can compare tokens as strings.',
        },
        {
          slug: 'make-token-ttl',
          title: 'Mint with a lifetime',
          fn: 'makeTokenTtl',
          desc: 'returns a token (same encoding) whose `exp` is `nowMs + ttlMs` (args: sub, ttlMs, nowMs — the clock is an argument, never `Date.now()`)',
          cases: [
            { args: ['u1', 60000, 1000], expect: tokenOf({ sub: 'u1', exp: 61000 }) },
            { args: ['u2', 0, 500], expect: tokenOf({ sub: 'u2', exp: 500 }) },
          ],
          sol: code`
            export function makeTokenTtl(sub, ttlMs, nowMs) {
              return Buffer.from(JSON.stringify({ sub, exp: nowMs + ttlMs })).toString('base64url');
            }
          `,
          hint: 'exp is an absolute instant: now plus the lifetime.',
          why: 'Callers think in lifetimes ("one hour"), tokens store absolute instants — this function is where the conversion happens, once. The injected `nowMs` keeps minting as deterministic as checking; a ttl of 0 mints a token that is already at its expiry instant.',
        },
        {
          slug: 'parse-auth-scheme',
          title: 'Generic scheme parser',
          fn: 'parseAuthScheme',
          desc: "splits any Authorization header on its FIRST space into `{ scheme, credentials }`; returns `null` for non-strings, headers without a space, or an empty scheme/credentials part",
          cases: [
            { args: ['Bearer abc123'], expect: { scheme: 'Bearer', credentials: 'abc123' } },
            { args: ['Basic dXNlcjpwdw=='], expect: { scheme: 'Basic', credentials: 'dXNlcjpwdw==' } },
            { args: ['Bearer'], expect: null },
            { args: [null], expect: null },
          ],
          sol: code`
            export function parseAuthScheme(header) {
              if (typeof header !== 'string') return null;
              const spaceAt = header.indexOf(' ');
              if (spaceAt === -1) return null;
              const scheme = header.slice(0, spaceAt);
              const credentials = header.slice(spaceAt + 1);
              if (scheme === '' || credentials === '') return null;
              return { scheme, credentials };
            }
          `,
          hint: 'indexOf the first space, slice both sides, reject empties.',
          why: 'The HTTP grammar is `scheme SP credentials` — splitting on the first space keeps credentials containing spaces (rare but legal) intact where a naive split(" ") would truncate them. parseBearer is this function specialized to one scheme.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'mask-secret',
      title: 'Log-safe secrets',
      prompt:
        "Export `maskSecret(secret)` for log output: keep the first 4 characters and replace the rest with `'***'` (always exactly three asterisks). Secrets of 4 characters or fewer return `'***'` alone (nothing of them is shown).",
      fn: 'maskSecret',
      cases: [
        { args: ['sk_live_abc123'], expect: 'sk_l***' },
        { args: ['abcd'], expect: '***' },
        { args: [''], expect: '***' },
        { args: ['token99'], expect: 'toke***' },
      ],
      difficulty: 2,
      starter: 'export function maskSecret(secret) {\n  // your code here\n}\n',
      solution: code`
        export function maskSecret(secret) {
          if (secret.length <= 4) return '***';
          return secret.slice(0, 4) + '***';
        }
      `,
      hints: ['Guard the short case first; otherwise slice(0, 4) plus the fixed mask.'],
      explanation:
        "Tokens and keys end up in logs eventually; a masking helper used at every log site is the practical defense. Two details are deliberate: the mask has FIXED length (so logs don't leak the secret's length) and short secrets show nothing at all (4 visible chars of a 5-char secret would be most of it).",
    }),
    fnEx({
      slug: 'require-auth',
      title: 'requireAuth',
      prompt: code`
        Export \`requireAuth(req, nowMs)\` where \`req.headers\` may contain \`authorization\`. Steps, in order:
        1. Parse the header like \`parseBearer\` (\`'Bearer <token>'\` exactly). No token → \`{ ok: false, status: 401, error: 'missing token' }\`.
        2. Read the token like \`readToken\` (base64url JSON, string \`sub\`, number \`exp\`). Unreadable → \`{ ok: false, status: 401, error: 'invalid token' }\`.
        3. \`exp <= nowMs\` → \`{ ok: false, status: 401, error: 'token expired' }\`.
        4. Otherwise → \`{ ok: true, userId: payload.sub }\`.
      `,
      fn: 'requireAuth',
      cases: [
        {
          args: [{ headers: { authorization: 'Bearer ' + tokenOf({ sub: 'u7', exp: 9000 }) } }, 1000],
          expect: { ok: true, userId: 'u7' },
        },
        { args: [{ headers: {} }, 1000], expect: { ok: false, status: 401, error: 'missing token' } },
        {
          args: [{ headers: { authorization: 'Basic xyz' } }, 1000],
          expect: { ok: false, status: 401, error: 'missing token' },
        },
        {
          args: [{ headers: { authorization: 'Bearer not-base64-json' } }, 1000],
          expect: { ok: false, status: 401, error: 'invalid token' },
        },
        {
          args: [{ headers: { authorization: 'Bearer ' + tokenOf({ sub: 'u7', exp: 500 }) } }, 1000],
          expect: { ok: false, status: 401, error: 'token expired' },
        },
        {
          args: [{ headers: { authorization: 'Bearer ' + tokenOf({ sub: 'u7', exp: 1000 }) } }, 1000],
          expect: { ok: false, status: 401, error: 'token expired' },
        },
        { args: [{ headers: { authorization: 'Bearer ' } }, 1000], expect: { ok: false, status: 401, error: 'missing token' } },
      ],
      difficulty: 3,
      starter: 'export function requireAuth(req, nowMs) {\n  // your code here\n}\n',
      solution: code`
        export function requireAuth(req, nowMs) {
          const header = req.headers.authorization;
          if (typeof header !== 'string' || !header.startsWith('Bearer ') || header.length <= 7) {
            return { ok: false, status: 401, error: 'missing token' };
          }
          const token = header.slice(7);
          let payload;
          try {
            payload = JSON.parse(Buffer.from(token, 'base64url').toString());
          } catch {
            payload = null;
          }
          if (
            payload === null ||
            typeof payload !== 'object' ||
            typeof payload.sub !== 'string' ||
            typeof payload.exp !== 'number'
          ) {
            return { ok: false, status: 401, error: 'invalid token' };
          }
          if (payload.exp <= nowMs) {
            return { ok: false, status: 401, error: 'token expired' };
          }
          return { ok: true, userId: payload.sub };
        }
      `,
      hints: [
        'Three guard clauses in the stated order, each returning its specific error.',
        'A wrong scheme (Basic ...) fails at step 1 — it never counts as an invalid token.',
        'Reuse your parseBearer/readToken logic; the composition is the exercise.',
      ],
      explanation:
        'The three failure modes are deliberately distinct — all 401, but "missing", "invalid" and "expired" tell the client (and your logs) three different stories: no credentials sent, corrupted/forged credentials, and stale credentials needing refresh. Guard clauses in dependency order keep the happy path as the last line, which is the readable shape for every auth check you will write.',
    }),
    codeEx({
      slug: 'with-auth-middleware',
      title: 'Challenge: auth as middleware',
      prompt: code`
        Express-style convention: a handler is \`(req, res)\` and tests build a fake \`res\` recorder: \`{ statusCode: 200, body: undefined, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; } }\`.

        Export \`withAuth(handler, nowMs)\` that returns a new handler \`(req, res)\`:
        - Run the \`requireAuth\` logic from the previous exercise (same header parsing, same three error strings).
        - On failure: \`res.status(401).json({ error })\` using that specific error string, and do **not** call the wrapped handler.
        - On success: set \`req.userId\` to the token's \`sub\`, then call \`handler(req, res)\`.
      `,
      difficulty: 3,
      starter: code`
        export function withAuth(handler, nowMs) {
          return (req, res) => {
            // your code here
          };
        }
      `,
      solution: code`
        function authenticate(req, nowMs) {
          const header = req.headers.authorization;
          if (typeof header !== 'string' || !header.startsWith('Bearer ') || header.length <= 7) {
            return { ok: false, error: 'missing token' };
          }
          let payload;
          try {
            payload = JSON.parse(Buffer.from(header.slice(7), 'base64url').toString());
          } catch {
            payload = null;
          }
          if (
            payload === null ||
            typeof payload !== 'object' ||
            typeof payload.sub !== 'string' ||
            typeof payload.exp !== 'number'
          ) {
            return { ok: false, error: 'invalid token' };
          }
          if (payload.exp <= nowMs) return { ok: false, error: 'token expired' };
          return { ok: true, userId: payload.sub };
        }

        export function withAuth(handler, nowMs) {
          return (req, res) => {
            const auth = authenticate(req, nowMs);
            if (!auth.ok) {
              res.status(401).json({ error: auth.error });
              return;
            }
            req.userId = auth.userId;
            handler(req, res);
          };
        }
      `,
      tests: [
        {
          name: 'valid token: handler runs with req.userId set',
          code:
            "assert.equal(typeof mod.withAuth, 'function', 'export withAuth');\n" +
            "const token = Buffer.from(JSON.stringify({ sub: 'u9', exp: 5000 })).toString('base64url');\n" +
            'let seenUserId = null;\n' +
            'const handler = (req, res) => { seenUserId = req.userId; res.status(200).json({ hello: req.userId }); };\n' +
            'const wrapped = mod.withAuth(handler, 1000);\n' +
            "const res = { statusCode: 200, body: undefined, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; } };\n" +
            "wrapped({ headers: { authorization: 'Bearer ' + token } }, res);\n" +
            "assert.equal(seenUserId, 'u9');\n" +
            'assert.equal(res.statusCode, 200);\n' +
            "assert.deepStrictEqual(res.body, { hello: 'u9' });",
        },
        {
          name: 'missing header: 401 missing token, handler not called',
          code:
            'let called = false;\n' +
            'const wrapped = mod.withAuth(() => { called = true; }, 1000);\n' +
            "const res = { statusCode: 200, body: undefined, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; } };\n" +
            'wrapped({ headers: {} }, res);\n' +
            "assert.equal(called, false, 'handler must not run without auth');\n" +
            'assert.equal(res.statusCode, 401);\n' +
            "assert.deepStrictEqual(res.body, { error: 'missing token' });",
        },
        {
          name: 'expired token: 401 token expired',
          code:
            "const token = Buffer.from(JSON.stringify({ sub: 'u9', exp: 500 })).toString('base64url');\n" +
            'let called = false;\n' +
            'const wrapped = mod.withAuth(() => { called = true; }, 1000);\n' +
            "const res = { statusCode: 200, body: undefined, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; } };\n" +
            "wrapped({ headers: { authorization: 'Bearer ' + token } }, res);\n" +
            'assert.equal(called, false);\n' +
            'assert.equal(res.statusCode, 401);\n' +
            "assert.deepStrictEqual(res.body, { error: 'token expired' });",
        },
        {
          name: 'garbage token: 401 invalid token',
          code:
            'const wrapped = mod.withAuth(() => {}, 1000);\n' +
            "const res = { statusCode: 200, body: undefined, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; } };\n" +
            "wrapped({ headers: { authorization: 'Bearer ???' } }, res);\n" +
            'assert.equal(res.statusCode, 401);\n' +
            "assert.deepStrictEqual(res.body, { error: 'invalid token' });",
        },
        {
          name: 'boundaries: a bare "Bearer " is a missing token, and exp equal to now is expired',
          code:
            'let called = false;\n' +
            'const wrapped = mod.withAuth(() => { called = true; }, 1000);\n' +
            "const mk = () => ({ statusCode: 200, body: undefined, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; } });\n" +
            "let res = mk();\n" +
            "wrapped({ headers: { authorization: 'Bearer ' } }, res);\n" +
            "assert.deepStrictEqual([res.statusCode, res.body], [401, { error: 'missing token' }]);\n" +
            "const atNow = Buffer.from(JSON.stringify({ sub: 'u9', exp: 1000 })).toString('base64url');\n" +
            "res = mk();\n" +
            "wrapped({ headers: { authorization: 'Bearer ' + atNow } }, res);\n" +
            "assert.deepStrictEqual([res.statusCode, res.body], [401, { error: 'token expired' }]);\n" +
            'assert.equal(called, false);',
        },
      ],
      hints: [
        'withAuth returns a FUNCTION — the wrapped handler. The closure captures handler and nowMs.',
        'On failure, respond and return early; the wrapped handler must never observe an unauthenticated request.',
        'Attach the identity to req (req.userId) so downstream code reads it from the request, Express-style.',
      ],
      explanation:
        'This is the middleware pattern in its purest form: a function that takes a handler and returns a stricter handler. The guarantee it creates — "if my code runs, req.userId is a verified identity" — is what lets every downstream handler skip auth checks entirely. Early-return on failure is what enforces the guarantee.',
    }),
  ]
);

// ---------- Lesson: caching-idempotency ----------

const ENTRY_A = { storedAt: 1000, ttlMs: 5000 };

const cachingLesson = lesson(
  'caching-idempotency',
  'ETags, TTL Caches & Idempotency Keys',
  `
## Doing less work (safely)

Three patterns keep CRUD APIs fast and safe to retry:

- **ETags + 304** — the server fingerprints a response body (\`etagFor\`); the client echoes it back in \`If-None-Match\`; when it still matches, the server answers \`304 Not Modified\` with **no body**, saving the transfer.
- **TTL caches** — remember a computed value for \`ttlMs\` milliseconds; after that it is stale and recomputed.
- **Idempotency keys** — a client that retries a POST (timeout? flaky wifi?) sends the same \`Idempotency-Key\`; the server stores the first response under that key and replays it, so the order is never created twice.

### Worked example: an ETag

\`\`\`js
import { createHash } from 'node:crypto';
function etagFor(body) {
  const hash = createHash('sha256').update(JSON.stringify(body)).digest('hex');
  return '"' + hash + '"';
}
\`\`\`

Hash the serialized body; wrap the hex in double quotes because HTTP ETags are quoted strings on the wire. Same body → same ETag, any change → completely different ETag.

### The injected clock, again

A TTL cache must compare "when was this stored" with "what time is it now". Production code that calls \`Date.now()\` inside is untestable, so the factory takes the clock: \`makeCache({ ttlMs, now })\` where \`now\` is a function. Tests pass a fake clock they can advance by hand.

### Common mistakes

- Returning a body with a 304 — the entire point is the empty body.
- Deleting nothing on expiry: an expired entry must act exactly like a missing one.
- Keying the idempotency store on the request *body* instead of the client's key — two legitimate identical orders would collapse into one.
`,
  [
    quiz({
      slug: 'quiz-304',
      prompt: 'A client sends `If-None-Match: "abc"` and the current ETag for that resource is still `"abc"`. What should the server send?',
      options: [
        '`304 Not Modified` with an empty body',
        '`200 OK` with the full body, to be safe',
        '`204 No Content` and delete the cached copy',
        '`412 Precondition Failed`',
      ],
      answer: 0,
      explanation:
        'A matching ETag means the client\'s cached copy is still current, so the server sends 304 and *no body* — that saved transfer is the entire feature. (412 belongs to the write-side cousin `If-Match`, which guards lost updates; 204 is "success with nothing to say", a different animal.)',
    }),
    quiz({
      slug: 'quiz-idempotency-key',
      prompt:
        'Why does an idempotency key come from the CLIENT (a header it generates) rather than the server hashing the request body?',
      options: [
        'Identical bodies can be two real orders; only the client knows which is a retry',
        'Hashing bodies is too slow for production',
        'Servers cannot read request bodies before responding',
        'Body hashes collide often, so two different orders would end up sharing one key',
      ],
      answer: 0,
      explanation:
        'The same user buying the same coffee twice on purpose produces byte-identical bodies. Deduplicating on the body would silently swallow the second order. Intent — "retry" vs "again" — exists only at the client, so the client mints a fresh key per logical operation and reuses it per retry.',
    }),
    fnEx({
      slug: 'etag-for',
      title: 'etagFor',
      prompt:
        'Export `etagFor(body)` returning the sha256 hex digest of `JSON.stringify(body)`, wrapped in double quotes (HTTP ETags are quoted): `\'"\' + hex + \'"\'`. Use `createHash` from `node:crypto`.',
      fn: 'etagFor',
      cases: [
        { args: [{ id: 1, title: 'a' }], expect: '"' + sha256(JSON.stringify({ id: 1, title: 'a' })) + '"' },
        { args: [[1, 2, 3]], expect: '"' + sha256(JSON.stringify([1, 2, 3])) + '"' },
        { args: [{ id: 1, title: 'b' }], expect: '"' + sha256(JSON.stringify({ id: 1, title: 'b' })) + '"' },
      ],
      difficulty: 2,
      starter:
        "import { createHash } from 'node:crypto';\n\nexport function etagFor(body) {\n  // your code here\n}\n",
      solution: code`
        import { createHash } from 'node:crypto';

        export function etagFor(body) {
          const hex = createHash('sha256').update(JSON.stringify(body)).digest('hex');
          return '"' + hex + '"';
        }
      `,
      hints: ['Stringify, hash, hex, wrap in literal double-quote characters.'],
      explanation:
        'An ETag is a cheap fingerprint: deterministic serialization in, collision-resistant hash out. The surrounding double quotes are not decoration — the HTTP spec defines entity-tags as quoted strings, and clients echo them back verbatim, quotes included, in `If-None-Match`.',
    }),
    fnEx({
      slug: 'handle-conditional',
      title: 'Conditional GET',
      prompt: code`
        Export \`handleConditional(req, body)\`. Compute the ETag exactly like \`etagFor\` (quoted sha256 hex of \`JSON.stringify(body)\`). If \`req.headers['if-none-match']\` equals that ETag, return \`{ status: 304, body: null, etag }\`; otherwise \`{ status: 200, body, etag }\`.
      `,
      fn: 'handleConditional',
      cases: [
        {
          args: [{ headers: {} }, { id: 1 }],
          expect: { status: 200, body: { id: 1 }, etag: '"' + sha256(JSON.stringify({ id: 1 })) + '"' },
        },
        {
          args: [
            { headers: { 'if-none-match': '"' + sha256(JSON.stringify({ id: 1 })) + '"' } },
            { id: 1 },
          ],
          expect: { status: 304, body: null, etag: '"' + sha256(JSON.stringify({ id: 1 })) + '"' },
        },
        {
          args: [
            { headers: { 'if-none-match': '"' + sha256(JSON.stringify({ id: 1 })) + '"' } },
            { id: 2 },
          ],
          expect: { status: 200, body: { id: 2 }, etag: '"' + sha256(JSON.stringify({ id: 2 })) + '"' },
        },
      ],
      difficulty: 2,
      starter:
        "import { createHash } from 'node:crypto';\n\nexport function handleConditional(req, body) {\n  // your code here\n}\n",
      solution: code`
        import { createHash } from 'node:crypto';

        export function handleConditional(req, body) {
          const etag = '"' + createHash('sha256').update(JSON.stringify(body)).digest('hex') + '"';
          if (req.headers['if-none-match'] === etag) {
            return { status: 304, body: null, etag };
          }
          return { status: 200, body, etag };
        }
      `,
      hints: [
        'Compute the current ETag first — the comparison is against the CURRENT body.',
        'The 304 branch carries body: null; the etag rides along in both branches.',
      ],
      explanation:
        "The server always computes the ETag of what it *would* send, then checks whether the client already has exactly that. Case 3 is the payoff: the client's cached ETag is stale because the body changed, so it gets a full 200 with the fresh body and the fresh ETag for next time. The protocol is self-renewing.",
    }),
    ...variants(
      [
        {
          slug: 'expires-at',
          title: 'TTL math: expiry instant',
          fn: 'expiresAt',
          desc: 'takes a cache entry `{ storedAt, ttlMs }` and returns the timestamp at which it expires (`storedAt + ttlMs`)',
          cases: [
            { args: [ENTRY_A], expect: 6000 },
            { args: [{ storedAt: 0, ttlMs: 100 }], expect: 100 },
          ],
          sol: 'export function expiresAt(entry) {\n  return entry.storedAt + entry.ttlMs;\n}',
          hint: 'Pure addition.',
          why: 'Naming the expiry instant turns every later freshness question into a single comparison against it. Trivial functions with the right name are how time logic stays readable.',
        },
        {
          slug: 'is-fresh',
          title: 'TTL math: freshness',
          fn: 'isFresh',
          desc: 'takes an entry `{ storedAt, ttlMs }` and `nowMs`, and returns `true` while `nowMs < storedAt + ttlMs` (exactly at expiry is stale)',
          cases: [
            { args: [ENTRY_A, 5999], expect: true },
            { args: [ENTRY_A, 6000], expect: false },
            { args: [ENTRY_A, 9999], expect: false },
          ],
          sol: 'export function isFresh(entry, nowMs) {\n  return nowMs < entry.storedAt + entry.ttlMs;\n}',
          hint: 'Strict less-than against the expiry instant.',
          why: 'The boundary is pinned: at the exact expiry millisecond the entry is already stale (strict `<`). Pinning boundaries in tests is what prevents the off-by-one cache bug where entries live one tick too long.',
        },
        {
          slug: 'remaining-ttl',
          title: 'TTL math: time left',
          fn: 'remainingTtl',
          desc: 'takes an entry `{ storedAt, ttlMs }` and `nowMs`, and returns the milliseconds of freshness left, floored at 0',
          cases: [
            { args: [ENTRY_A, 2000], expect: 4000 },
            { args: [ENTRY_A, 6000], expect: 0 },
            { args: [ENTRY_A, 9000], expect: 0 },
          ],
          sol: 'export function remainingTtl(entry, nowMs) {\n  return Math.max(0, entry.storedAt + entry.ttlMs - nowMs);\n}',
          hint: 'Expiry instant minus now, clamped at zero.',
          why: 'Remaining TTL feeds response headers (`Cache-Control: max-age=...`) and refresh scheduling. Clamping at 0 means callers never do arithmetic with negative durations.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'parse-cache-control',
      title: 'Parse Cache-Control',
      prompt: code`
        Export \`parseCacheControl(raw)\` that parses a Cache-Control header into \`{ maxAge, noStore, noCache }\`:
        - split on \`,\`, trim each directive;
        - \`'no-store'\` → \`noStore: true\`; \`'no-cache'\` → \`noCache: true\`; \`'max-age=N'\` → \`maxAge\` as a number;
        - defaults: \`{ maxAge: null, noStore: false, noCache: false }\`. Unknown directives are ignored.
      `,
      fn: 'parseCacheControl',
      cases: [
        { args: ['max-age=60'], expect: { maxAge: 60, noStore: false, noCache: false } },
        { args: ['no-store'], expect: { maxAge: null, noStore: true, noCache: false } },
        { args: ['max-age=0, no-cache'], expect: { maxAge: 0, noStore: false, noCache: true } },
        { args: ['public, max-age=3600'], expect: { maxAge: 3600, noStore: false, noCache: false } },
      ],
      difficulty: 2,
      starter: 'export function parseCacheControl(raw) {\n  // your code here\n}\n',
      solution: code`
        export function parseCacheControl(raw) {
          const result = { maxAge: null, noStore: false, noCache: false };
          for (const part of raw.split(',')) {
            const directive = part.trim();
            if (directive === 'no-store') result.noStore = true;
            else if (directive === 'no-cache') result.noCache = true;
            else if (directive.startsWith('max-age=')) {
              result.maxAge = Number.parseInt(directive.slice(8), 10);
            }
          }
          return result;
        }
      `,
      hints: [
        'Start from the defaults object and overwrite as directives appear.',
        "startsWith('max-age=') then parseInt the rest.",
      ],
      explanation:
        'Header grammars are all commas-and-trims; tolerating unknown directives (ignore, don\'t throw) is what keeps the parser forward-compatible — `public` is real but irrelevant to us. Note `max-age=0` parses to the number 0, which is falsy but valid — checking `maxAge === null` rather than `!maxAge` is how consumers must distinguish "absent" from "zero".',
    }),
    codeEx({
      slug: 'make-cache',
      title: 'TTL cache factory',
      prompt: code`
        Export \`makeCache({ ttlMs, now })\` where \`now\` is an injected clock **function**. Return an object with:
        - \`set(key, value)\` — stores the value with the current timestamp \`now()\`.
        - \`get(key)\` — returns the stored value while fresh (\`now() - storedAt < ttlMs\`); returns \`null\` for a missing key; an expired entry is deleted and \`null\` is returned.
        - \`size()\` — number of keys currently stored (expired-but-not-yet-touched keys still count until a get deletes them).
        Do not call \`Date.now()\` anywhere.
      `,
      difficulty: 2,
      starter: code`
        export function makeCache({ ttlMs, now }) {
          // your code here
        }
      `,
      solution: code`
        export function makeCache({ ttlMs, now }) {
          const store = new Map();
          return {
            set(key, value) {
              store.set(key, { value, storedAt: now() });
            },
            get(key) {
              const entry = store.get(key);
              if (!entry) return null;
              if (now() - entry.storedAt >= ttlMs) {
                store.delete(key);
                return null;
              }
              return entry.value;
            },
            size() {
              return store.size;
            },
          };
        }
      `,
      tests: [
        {
          name: 'stores and retrieves while fresh',
          code:
            "assert.equal(typeof mod.makeCache, 'function', 'export makeCache');\n" +
            'let t = 0;\n' +
            'const cache = mod.makeCache({ ttlMs: 100, now: () => t });\n' +
            "cache.set('a', { v: 1 });\n" +
            't = 99;\n' +
            "assert.deepStrictEqual(cache.get('a'), { v: 1 });",
        },
        {
          name: 'expires at exactly ttlMs and deletes the entry',
          code:
            'let t = 0;\n' +
            'const cache = mod.makeCache({ ttlMs: 100, now: () => t });\n' +
            "cache.set('a', 1);\n" +
            't = 100;\n' +
            "assert.equal(cache.get('a'), null, 'entry at exactly ttlMs old is stale');\n" +
            "assert.equal(cache.size(), 0, 'expired entry should be deleted on get');",
        },
        {
          name: 'missing keys are null; size tracks set entries',
          code:
            'let t = 0;\n' +
            'const cache = mod.makeCache({ ttlMs: 50, now: () => t });\n' +
            "assert.equal(cache.get('nope'), null);\n" +
            "cache.set('x', 1); cache.set('y', 2);\n" +
            'assert.equal(cache.size(), 2);',
        },
        {
          name: 're-setting a key refreshes its clock',
          code:
            'let t = 0;\n' +
            'const cache = mod.makeCache({ ttlMs: 100, now: () => t });\n' +
            "cache.set('a', 'old');\n" +
            "t = 90; cache.set('a', 'new');\n" +
            "t = 150;\n" +
            "assert.equal(cache.get('a'), 'new', 're-set at t=90 is fresh until t=190');",
        },
      ],
      hints: [
        'A Map of key → { value, storedAt } inside the closure is the whole data structure.',
        'get must handle three cases: missing, expired (delete + null), fresh.',
        'The clock is now() — a function call — never Date.now().',
      ],
      explanation:
        'The factory closes over a private Map, so the only way in is through the API — nobody can corrupt entries from outside. Deleting on expired `get` (lazy expiry) keeps the implementation tiny; real caches add periodic sweeps, but lazily treating expired-as-missing is the correctness core. The injected `now` is what makes the exact-boundary test (`t = 100` → stale) possible at all.',
    }),
    codeEx({
      slug: 'get-or-compute',
      title: 'Memoize with TTL',
      prompt: code`
        Export \`makeMemo({ ttlMs, now })\` (injected clock function, no \`Date.now()\`) returning \`{ getOrCompute(key, fn) }\`:
        - On a fresh cached entry (\`now() - storedAt < ttlMs\`): return the cached value **without calling** \`fn\`.
        - Otherwise: call \`fn()\`, store its result with timestamp \`now()\`, and return it.
      `,
      difficulty: 2,
      starter: code`
        export function makeMemo({ ttlMs, now }) {
          // your code here
        }
      `,
      solution: code`
        export function makeMemo({ ttlMs, now }) {
          const store = new Map();
          return {
            getOrCompute(key, fn) {
              const entry = store.get(key);
              if (entry && now() - entry.storedAt < ttlMs) {
                return entry.value;
              }
              const value = fn();
              store.set(key, { value, storedAt: now() });
              return value;
            },
          };
        }
      `,
      tests: [
        {
          name: 'second call within TTL does not recompute',
          code:
            "assert.equal(typeof mod.makeMemo, 'function', 'export makeMemo');\n" +
            'let t = 0; let calls = 0;\n' +
            'const memo = mod.makeMemo({ ttlMs: 100, now: () => t });\n' +
            "const fn = () => { calls++; return 'result-' + calls; };\n" +
            "assert.equal(memo.getOrCompute('k', fn), 'result-1');\n" +
            't = 50;\n' +
            "assert.equal(memo.getOrCompute('k', fn), 'result-1');\n" +
            "assert.equal(calls, 1, 'fn must not be called while the entry is fresh');",
        },
        {
          name: 'recomputes after expiry',
          code:
            'let t = 0; let calls = 0;\n' +
            'const memo = mod.makeMemo({ ttlMs: 100, now: () => t });\n' +
            'const fn = () => { calls++; return calls; };\n' +
            "memo.getOrCompute('k', fn);\n" +
            't = 100;\n' +
            "assert.equal(memo.getOrCompute('k', fn), 2, 'stale entry must recompute');\n" +
            'assert.equal(calls, 2);',
        },
        {
          name: 'different keys compute independently',
          code:
            'let t = 0; let calls = 0;\n' +
            'const memo = mod.makeMemo({ ttlMs: 100, now: () => t });\n' +
            'const fn = () => { calls++; return calls; };\n' +
            "assert.equal(memo.getOrCompute('a', fn), 1);\n" +
            "assert.equal(memo.getOrCompute('b', fn), 2);\n" +
            'assert.equal(calls, 2);',
        },
      ],
      hints: [
        'Check-then-compute: the only new logic over makeCache is calling fn on a miss.',
        'Store AFTER computing, stamped with now().',
      ],
      explanation:
        'getOrCompute is the shape caching takes in application code — "give me the value, compute it if you must" — and the call-count assertions are how you *prove* the cache works, rather than observing timings. Counting invocations with a test-local counter is the standard technique for verifying "did not recompute", and you will reuse it for the idempotency store next.',
    }),
    codeEx({
      slug: 'idempotency-store',
      title: 'Idempotency keys',
      prompt: code`
        Export \`makeIdempotencyStore()\` returning \`{ execute(key, fn) }\`:
        - First time a key is seen: call \`fn()\`, store its result under the key, return the result.
        - Every later call with the same key: return the stored result **without calling** \`fn\` — even if a different \`fn\` is passed.
        Different keys execute independently.
      `,
      difficulty: 2,
      starter: code`
        export function makeIdempotencyStore() {
          // your code here
        }
      `,
      solution: code`
        export function makeIdempotencyStore() {
          const results = new Map();
          return {
            execute(key, fn) {
              if (results.has(key)) {
                return results.get(key);
              }
              const result = fn();
              results.set(key, result);
              return result;
            },
          };
        }
      `,
      tests: [
        {
          name: 'same key: fn runs once, same result replayed',
          code:
            "assert.equal(typeof mod.makeIdempotencyStore, 'function', 'export makeIdempotencyStore');\n" +
            'const store = mod.makeIdempotencyStore();\n' +
            'let calls = 0;\n' +
            "const createOrder = () => { calls++; return { orderId: 'ord-' + calls, status: 201 }; };\n" +
            "const first = store.execute('key-1', createOrder);\n" +
            "const second = store.execute('key-1', createOrder);\n" +
            "assert.deepStrictEqual(first, { orderId: 'ord-1', status: 201 });\n" +
            "assert.strictEqual(second, first, 'replay returns the stored result');\n" +
            "assert.equal(calls, 1, 'the operation must run exactly once per key');",
        },
        {
          name: 'a different fn under the same key is ignored',
          code:
            'const store = mod.makeIdempotencyStore();\n' +
            "store.execute('k', () => 'original');\n" +
            "const replay = store.execute('k', () => 'impostor');\n" +
            "assert.equal(replay, 'original');",
        },
        {
          name: 'different keys run independently',
          code:
            'const store = mod.makeIdempotencyStore();\n' +
            'let calls = 0;\n' +
            'const fn = () => ++calls;\n' +
            "assert.equal(store.execute('a', fn), 1);\n" +
            "assert.equal(store.execute('b', fn), 2);\n" +
            'assert.equal(calls, 2);',
        },
        {
          name: 'has-check matters: a stored falsy result still replays',
          code:
            'const store = mod.makeIdempotencyStore();\n' +
            'let calls = 0;\n' +
            "store.execute('z', () => { calls++; return 0; });\n" +
            "assert.equal(store.execute('z', () => 999), 0);\n" +
            "assert.equal(calls, 1, 'falsy results must also be replayed, not recomputed');",
        },
      ],
      hints: [
        'Map.has, not truthiness — a stored result of 0 or null must still count as "seen".',
        'Store the result, not the fn.',
      ],
      explanation:
        'This is at-most-once execution per key: the first request wins and its response becomes the permanent answer for that key. The "impostor fn" test encodes the real-world rule — a retry carries the same key, so even if the request body somehow differs, the stored response is returned rather than re-executing. And `Map.has` (not `get` truthiness) is what keeps falsy-but-legitimate results from re-running the side effect.',
    }),
    quiz({
      slug: 'quiz-no-store-vs-no-cache',
      prompt: 'Cache-Control: what is the difference between `no-store` and `no-cache`?',
      options: [
        '`no-store` forbids keeping a copy; `no-cache` stores but revalidates before each reuse',
        'They are synonyms kept for backwards compatibility',
        '`no-cache` forbids keeping a copy; `no-store` stores and may reuse it without revalidating',
        'Both disable ETags',
      ],
      answer: 0,
      explanation:
        'The names are famously backwards-feeling: `no-cache` CACHES — it just may not reuse the copy without checking freshness with the server first (where a 304 makes that check cheap). `no-store` is the strict one for sensitive payloads: nothing written to disk or memory caches, ever.',
    }),
    ...variants(
      [
        {
          slug: 'cache-key',
          title: 'Canonical cache key',
          fn: 'cacheKey',
          desc: "builds the cache key for a request: `method + ' ' + path`, and if the query object has any keys, append `'?'` plus `key=value` pairs joined by `&` in **sorted key order** (args: method, path, query)",
          cases: [
            { args: ['GET', '/todos', { b: '2', a: '1' }], expect: 'GET /todos?a=1&b=2' },
            { args: ['GET', '/todos', {}], expect: 'GET /todos' },
            { args: ['GET', '/users', { page: '2' }], expect: 'GET /users?page=2' },
          ],
          sol: code`
            export function cacheKey(method, path, query) {
              const keys = Object.keys(query).sort();
              if (keys.length === 0) return method + ' ' + path;
              const pairs = keys.map((k) => k + '=' + query[k]);
              return method + ' ' + path + '?' + pairs.join('&');
            }
          `,
          hint: 'Sort the keys before joining — ?a=1&b=2 and ?b=2&a=1 must produce ONE key.',
          why: 'Query strings are order-insensitive to the server but order-sensitive as text — without sorting, the same logical request would occupy two cache slots and halve your hit rate. Canonicalization (sorted, deterministic) is step one of every cache key design.',
        },
        {
          slug: 'should-cache-status',
          title: 'What is cacheable?',
          fn: 'shouldCacheStatus',
          desc: 'returns `true` only for status 200 — errors, redirects, 201s and 204s are not stored by our cache (args: status)',
          cases: [
            { args: [200], expect: true },
            { args: [201], expect: false },
            { args: [404], expect: false },
            { args: [500], expect: false },
          ],
          sol: 'export function shouldCacheStatus(status) {\n  return status === 200;\n}',
          hint: 'One strict comparison.',
          why: 'Caching a 500 would keep serving the outage after the server recovers; caching a 201 makes no sense (creations are not repeatable reads). Starting with "only 200" and loosening deliberately beats starting loose and caching an error page for an hour.',
        },
        {
          slug: 'not-modified-check',
          title: 'The 304 predicate',
          fn: 'notModified',
          desc: "returns `true` when the request's `if-none-match` header (in `headers`, already lowercase) strictly equals the current `etag` (args: headers, etag)",
          cases: [
            { args: [{ 'if-none-match': '"abc"' }, '"abc"'], expect: true },
            { args: [{ 'if-none-match': '"old"' }, '"new"'], expect: false },
            { args: [{}, '"abc"'], expect: false },
          ],
          sol: code`
            export function notModified(headers, etag) {
              return headers['if-none-match'] === etag;
            }
          `,
          hint: 'Strict equality; a missing header is undefined and never equals an etag.',
          why: 'Isolating the predicate makes the conditional-GET handler read like the spec: `if (notModified(req.headers, etag)) return 304`. Missing header → undefined → false, so first-time requests fall through to the full 200 with zero special-casing.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'cached-handler-challenge',
      title: 'Challenge: conditional + TTL handler',
      prompt: code`
        Express-style convention: tests build a fake \`res\`: \`{ statusCode: 200, body: undefined, headers: {}, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; }, set(k, v) { this.headers[k] = v; } }\`.

        Export \`makeCachedHandler({ loader, ttlMs, now })\` — \`loader(path)\` produces the body for a path, \`now\` is an injected clock function. Return a handler \`(req, res)\` that:
        1. Keeps a TTL cache keyed by \`req.path\`: on a fresh entry (\`now() - storedAt < ttlMs\`) use the cached body **without calling** \`loader\`; otherwise call \`loader(req.path)\` and cache the result with timestamp \`now()\`.
        2. Computes \`etag\` = \`'"' + sha256 hex of JSON.stringify(body) + '"'\`.
        3. Always sets the header: \`res.set('etag', etag)\`.
        4. If \`req.headers['if-none-match']\` equals the etag → \`res.status(304).json(null)\`; otherwise \`res.status(200).json(body)\`.
      `,
      difficulty: 3,
      starter: code`
        import { createHash } from 'node:crypto';

        export function makeCachedHandler({ loader, ttlMs, now }) {
          return (req, res) => {
            // your code here
          };
        }
      `,
      solution: code`
        import { createHash } from 'node:crypto';

        export function makeCachedHandler({ loader, ttlMs, now }) {
          const cache = new Map();
          return (req, res) => {
            const entry = cache.get(req.path);
            let body;
            if (entry && now() - entry.storedAt < ttlMs) {
              body = entry.body;
            } else {
              body = loader(req.path);
              cache.set(req.path, { body, storedAt: now() });
            }
            const etag =
              '"' + createHash('sha256').update(JSON.stringify(body)).digest('hex') + '"';
            res.set('etag', etag);
            if (req.headers['if-none-match'] === etag) {
              res.status(304).json(null);
              return;
            }
            res.status(200).json(body);
          };
        }
      `,
      tests: [
        {
          name: 'first hit loads and returns 200 with etag header',
          code:
            "assert.equal(typeof mod.makeCachedHandler, 'function', 'export makeCachedHandler');\n" +
            'let t = 0; let loads = 0;\n' +
            "const handler = mod.makeCachedHandler({ loader: (p) => { loads++; return { path: p, n: loads }; }, ttlMs: 100, now: () => t });\n" +
            "const res = { statusCode: 200, body: undefined, headers: {}, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; }, set(k, v) { this.headers[k] = v; } };\n" +
            "handler({ path: '/todos', headers: {} }, res);\n" +
            'assert.equal(res.statusCode, 200);\n' +
            "assert.deepStrictEqual(res.body, { path: '/todos', n: 1 });\n" +
            "assert.equal(typeof res.headers.etag, 'string');\n" +
            "assert.ok(res.headers.etag.startsWith('\"'), 'etag must be quoted');",
        },
        {
          name: 'second hit within TTL serves from cache (loader not called again)',
          code:
            'let t = 0; let loads = 0;\n' +
            "const handler = mod.makeCachedHandler({ loader: () => { loads++; return { n: loads }; }, ttlMs: 100, now: () => t });\n" +
            'const mkRes = () => ({ statusCode: 200, body: undefined, headers: {}, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; }, set(k, v) { this.headers[k] = v; } });\n' +
            "handler({ path: '/a', headers: {} }, mkRes());\n" +
            't = 50;\n' +
            'const res2 = mkRes();\n' +
            "handler({ path: '/a', headers: {} }, res2);\n" +
            'assert.deepStrictEqual(res2.body, { n: 1 });\n' +
            "assert.equal(loads, 1, 'loader must not re-run within the TTL');",
        },
        {
          name: 'matching if-none-match gets 304 with null body',
          code:
            'let t = 0;\n' +
            "const handler = mod.makeCachedHandler({ loader: () => ({ v: 42 }), ttlMs: 100, now: () => t });\n" +
            'const mkRes = () => ({ statusCode: 200, body: undefined, headers: {}, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; }, set(k, v) { this.headers[k] = v; } });\n' +
            'const res1 = mkRes();\n' +
            "handler({ path: '/a', headers: {} }, res1);\n" +
            'const etag = res1.headers.etag;\n' +
            'const res2 = mkRes();\n' +
            "handler({ path: '/a', headers: { 'if-none-match': etag } }, res2);\n" +
            'assert.equal(res2.statusCode, 304);\n' +
            'assert.equal(res2.body, null);\n' +
            "assert.equal(res2.headers.etag, etag, 'etag header is sent on 304 too');",
        },
        {
          name: 'after TTL expiry the loader runs again',
          code:
            'let t = 0; let loads = 0;\n' +
            "const handler = mod.makeCachedHandler({ loader: () => { loads++; return { n: loads }; }, ttlMs: 100, now: () => t });\n" +
            'const mkRes = () => ({ statusCode: 200, body: undefined, headers: {}, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; }, set(k, v) { this.headers[k] = v; } });\n' +
            "handler({ path: '/a', headers: {} }, mkRes());\n" +
            't = 100;\n' +
            'const res2 = mkRes();\n' +
            "handler({ path: '/a', headers: {} }, res2);\n" +
            'assert.deepStrictEqual(res2.body, { n: 2 });\n' +
            'assert.equal(loads, 2);',
        },
      ],
      hints: [
        'Two independent layers: the TTL cache decides WHAT the body is; the ETag decides WHETHER to send it.',
        'The cache Map lives in the factory closure, shared across requests; look it up by req.path.',
        'Set the etag header before branching — 304 responses carry the etag too.',
      ],
      explanation:
        'Server-side TTL caching and client-side conditional requests are orthogonal, and this handler shows the layering: the cache saves the *loader* work on the server, the 304 saves the *transfer* to the client, and both can fire on the same request. Note the order — the ETag is computed from whatever body won (cached or fresh), so the conditional check is always against the truth the server would actually send.',
    }),
  ]
);

export default module_('api-patterns', 'API Patterns', [
  paginationLesson,
  filteringLesson,
  authLesson,
  cachingLesson,
]);
