import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: offset-pagination ----------

const offsetPaginationLesson = lesson(
  'offset-pagination',
  'Offset Lists: the Response Contract',
  `
## Retrieve first: why offsets drift

Full-Stack CRUD built offset and cursor pagination, the slice arithmetic and the \`meta\` block, and showed why offsets drift when rows are inserted ([Pagination: Offset & Cursor](/lesson/fullstack-crud/api-patterns/pagination)). Here the question is what a list endpoint **promises**: which style it publishes, what the response says about the rest of the list, and how it answers the edge cases.

## Decide the ambiguous cases

| Case | House decision | Why |
|---|---|---|
| Which style for a new list | Cursor for feeds and anything large or fast-changing; offset only for small, stable lists where users jump to "page 7" | Clients live with the choice: switching later is a breaking change. |
| \`?page=999\` past the end | **200** with \`data: []\` and honest \`meta\` | The collection exists; an empty page is a fact, not an error. A 404 would make clients treat "no more data" as a failure. |
| \`?perPage=500\` above the maximum | Clamp to 100 and report \`perPage: 100\` in \`meta\` | The client learns the real page size from the response instead of guessing. |
| \`?page=abc\` or \`?page=0\` | Fall back to the default (page 1), as the CRUD course parses it | Same rule in every endpoint; a stricter API documents a 400 instead. |
| \`total\` on a 10-million-row table | Omit it or make it opt-in (\`?count=true\`) | \`COUNT(*)\` on every page request can cost more than the page itself. |

The meta block is the part clients code against. They render "page 2 of 5" and wire their buttons to \`hasPrev\` and \`hasNext\`, so the server computes those once:

\`\`\`js
function pageMeta(total, page, perPage) {
  const totalPages = total === 0 ? 0 : Math.ceil(total / perPage);
  return { page, perPage, total, totalPages, hasPrev: page > 1, hasNext: page < totalPages };
}
pageMeta(45, 5, 10)  // { page: 5, perPage: 10, total: 45, totalPages: 5, hasPrev: true, hasNext: false }
\`\`\`

Line by line: \`totalPages\` uses the ceil rule, so the 5 leftover items still get a page; \`hasPrev\` and \`hasNext\` derive from it, so every client agrees on whether a next page exists. A partner API that pages with \`?offset=40&limit=20\` publishes the same promise as \`nextOffset\`: the value to send next, or \`null\` when the list is done.

### Common mistakes

- Returning a bare array with no \`meta\`: the client cannot know whether a next page exists.
- Answering 404 for an empty page past the end.
- Clamping \`perPage\` silently and echoing the requested value in \`meta\`.
`,
  [
    fnEx({
      slug: 'page-meta',
      title: 'Build the meta block',
      prompt: code`
        Export \`pageMeta(total, page, perPage)\` returning the standard meta object:
        \`{ page, perPage, total, totalPages, hasPrev, hasNext }\`
        where \`totalPages\` uses the ceil rule (0 for an empty collection), \`hasPrev\` is \`page > 1\`, and \`hasNext\` is \`page < totalPages\`.
      `,
      fn: 'pageMeta',
      cases: [
        { args: [45, 2, 10], expect: { page: 2, perPage: 10, total: 45, totalPages: 5, hasPrev: true, hasNext: true } },
        { args: [45, 5, 10], expect: { page: 5, perPage: 10, total: 45, totalPages: 5, hasPrev: true, hasNext: false } },
        { args: [45, 1, 10], expect: { page: 1, perPage: 10, total: 45, totalPages: 5, hasPrev: false, hasNext: true } },
        { args: [0, 1, 10], expect: { page: 1, perPage: 10, total: 0, totalPages: 0, hasPrev: false, hasNext: false } },
      ],
      difficulty: 2,
      skills: ['pagination'],
      starter: 'export function pageMeta(total, page, perPage) {\n  // your code here\n}\n',
      solution: code`
        export function pageMeta(total, page, perPage) {
          const totalPages = total === 0 ? 0 : Math.ceil(total / perPage);
          return {
            page,
            perPage,
            total,
            totalPages,
            hasPrev: page > 1,
            hasNext: page < totalPages,
          };
        }
      `,
      hints: ['Compute totalPages first; both has-flags derive from it and page.'],
      explanation:
        'This object IS the pagination contract: the client renders "page 2 of 5" from `page`/`totalPages` and wires its buttons to `hasPrev`/`hasNext` without re-deriving anything. Putting the derivation server-side once means every client agrees — the alternative is each client reimplementing the ceil rule, some of them wrongly.',
    }),
    fnEx({
      slug: 'offset-endpoint',
      title: 'An offset/limit list endpoint',
      prompt: code`
        A partner API pages with \`?offset=40&limit=20\` instead of page numbers. Export \`offsetEndpoint(items, query)\` where \`query\` holds RAW STRING values:
        - \`offset\`: parse with \`Number.parseInt(v, 10)\`; missing/invalid/negative → \`0\`. (Zero is a VALID offset.)
        - \`limit\`: same parsing; missing/invalid/< 1 → \`25\`; clamped to at most \`50\`.
        - Return \`{ data, meta: { offset, limit, total, nextOffset } }\` where \`data\` is the \`limit\` items starting at \`offset\`, and \`nextOffset\` is \`offset + limit\` when items remain after this window, else \`null\`.
        - An offset past the end returns \`data: []\` and \`nextOffset: null\` — not an error.
      `,
      fn: 'offsetEndpoint',
      cases: [
        {
          args: [[1, 2, 3, 4, 5], { offset: '2', limit: '2' }],
          expect: { data: [3, 4], meta: { offset: 2, limit: 2, total: 5, nextOffset: 4 } },
        },
        {
          args: [[1, 2, 3, 4, 5], { offset: '4', limit: '2' }],
          expect: { data: [5], meta: { offset: 4, limit: 2, total: 5, nextOffset: null } },
        },
        {
          args: [[1, 2, 3], {}],
          expect: { data: [1, 2, 3], meta: { offset: 0, limit: 25, total: 3, nextOffset: null } },
        },
        {
          args: [[1, 2, 3], { offset: '-3', limit: '500' }],
          expect: { data: [1, 2, 3], meta: { offset: 0, limit: 50, total: 3, nextOffset: null } },
        },
        {
          args: [[1, 2, 3], { offset: '0', limit: '0' }],
          expect: { data: [1, 2, 3], meta: { offset: 0, limit: 25, total: 3, nextOffset: null } },
        },
        {
          args: [[1, 2, 3], { offset: '10', limit: 'x' }],
          expect: { data: [], meta: { offset: 10, limit: 25, total: 3, nextOffset: null } },
        },
      ],
      difficulty: 2,
      skills: ['pagination', 'request-validation'],
      reviewOf: 'api-design/pagination-filtering/offset-pagination/list-endpoint',
      starter: 'export function offsetEndpoint(items, query) {\n  // your code here\n}\n',
      solution: code`
        export function offsetEndpoint(items, query) {
          let offset = Number.parseInt(query.offset ?? '', 10);
          if (Number.isNaN(offset) || offset < 0) offset = 0;
          let limit = Number.parseInt(query.limit ?? '', 10);
          if (Number.isNaN(limit) || limit < 1) limit = 25;
          if (limit > 50) limit = 50;
          const total = items.length;
          const nextOffset = offset + limit < total ? offset + limit : null;
          return { data: items.slice(offset, offset + limit), meta: { offset, limit, total, nextOffset } };
        }
      `,
      hints: [
        'Sanitize both numbers before any arithmetic — NaN from parseInt must become the default.',
        'The lower bounds differ: offset may be 0, but limit must be at least 1.',
        'Items remain exactly when offset + limit < total.',
      ],
      explanation:
        'Same discipline as a page-based endpoint (untrusted strings, defaults, a ceiling on the window size), but a different contract. With offsets, 0 is the first valid value rather than an error, so the lower bound check is `< 0`, not `< 1`. Returning `nextOffset` instead of page counts tells the client exactly what to send next and makes "no more data" an explicit `null`.',
    }),
    fnEx({
      slug: 'list-endpoint',
      title: 'Challenge: the full list endpoint',
      prompt: code`
        Export \`listEndpoint(items, query)\` where \`query\` is an object of RAW STRING values (like a parsed query string), e.g. \`{ page: '2', perPage: '50' }\`. Behavior:
        - \`page\`: parse with \`Number.parseInt(v, 10)\`; missing/invalid/< 1 → 1.
        - \`perPage\`: same parsing; missing/invalid/< 1 → 20; clamped to at most 100.
        - Return \`{ data, meta }\` with the \`pageMeta\` block (meta includes \`page, perPage, total, totalPages, hasPrev, hasNext\`).
        - A page past the end returns \`data: []\` with honest meta — not an error.
      `,
      fn: 'listEndpoint',
      cases: [
        {
          args: [[1, 2, 3, 4, 5], { page: '2', perPage: '2' }],
          expect: { data: [3, 4], meta: { page: 2, perPage: 2, total: 5, totalPages: 3, hasPrev: true, hasNext: true } },
        },
        {
          args: [[1, 2, 3, 4, 5], {}],
          expect: { data: [1, 2, 3, 4, 5], meta: { page: 1, perPage: 20, total: 5, totalPages: 1, hasPrev: false, hasNext: false } },
        },
        {
          args: [[1, 2, 3, 4, 5], { page: '99', perPage: '2' }],
          expect: { data: [], meta: { page: 99, perPage: 2, total: 5, totalPages: 3, hasPrev: true, hasNext: false } },
        },
        {
          args: [[1, 2, 3], { perPage: '100000' }],
          expect: { data: [1, 2, 3], meta: { page: 1, perPage: 100, total: 3, totalPages: 1, hasPrev: false, hasNext: false } },
        },
        {
          args: [[1, 2, 3], { page: 'abc', perPage: '-5' }],
          expect: { data: [1, 2, 3], meta: { page: 1, perPage: 20, total: 3, totalPages: 1, hasPrev: false, hasNext: false } },
        },
      ],
      difficulty: 3,
      skills: ['pagination', 'request-validation'],
      starter: 'export function listEndpoint(items, query) {\n  // your code here\n}\n',
      solution: code`
        export function listEndpoint(items, query) {
          let page = Number.parseInt(query.page ?? '', 10);
          if (Number.isNaN(page) || page < 1) page = 1;
          let perPage = Number.parseInt(query.perPage ?? '', 10);
          if (Number.isNaN(perPage) || perPage < 1) perPage = 20;
          if (perPage > 100) perPage = 100;
          const total = items.length;
          const totalPages = total === 0 ? 0 : Math.ceil(total / perPage);
          const start = (page - 1) * perPage;
          return {
            data: items.slice(start, start + perPage),
            meta: { page, perPage, total, totalPages, hasPrev: page > 1, hasNext: page < totalPages },
          };
        }
      `,
      hints: [
        'Parse and sanitize FIRST (default → floor → clamp), then do the arithmetic on clean numbers.',
        'The perPage ceiling is a separate step after defaulting — clamp(100000) is 100, but clamp of a missing value is 20.',
        'Past-the-end pages need no special code: slice already returns [].',
      ],
      explanation:
        'This composes the whole lesson into the function every real list endpoint contains: untrusted strings in, honest envelope out. The sanitize-then-compute order matters — arithmetic on `NaN` poisons everything downstream, so the numbers are made safe before they are used. The perPage clamp is a genuine security control (one URL with `perPage=10000000` is a free denial-of-service otherwise), and the empty-but-honest past-the-end page lets clients discover the end gracefully.',
    }),
  ]
);

// ---------- Lesson: cursor-pagination ----------

const cursorPaginationLesson = lesson(
  'cursor-pagination',
  'Cursors as a Contract',
  `
## Retrieve first: keyset pages do not drift

Full-Stack CRUD built keyset pagination: "rows after id 42" on a unique sort key stays correct while rows are inserted, where offsets repeat or skip ([Pagination: Offset & Cursor](/lesson/fullstack-crud/api-patterns/pagination)). This lesson is about the token you **publish**: what the client may do with it, and what the server answers when it comes back wrong.

## The cursor is opaque

The server returns a **cursor** with each page, a token encoding where the page ended:

\`\`\`js
const payload = { lastId: 42 };
const cursor = Buffer.from(JSON.stringify(payload)).toString('base64url');
// 'eyJsYXN0SWQiOjQyfQ'
const back = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
// { lastId: 42 }
\`\`\`

Line by line: the position info is serialized to JSON, then base64url-encoded — \`base64url\` is the URL-safe alphabet (\`-\` and \`_\` instead of \`+\` and \`/\`, no \`=\` padding), so the cursor can ride in a query string unescaped. Decoding reverses both steps. **Opaque** means the client treats the cursor as a magic string: it must never parse or construct one, which leaves the server free to change the encoding whenever it wants.

One requirement cursors inherit: the ordering must be a **total order** (e.g. a unique id), otherwise "after X" is ambiguous and items on a tie boundary get skipped or duplicated.

### Decide the ambiguous cases

| Case | House decision |
|---|---|
| \`?cursor=garbage\` (does not decode) | **400** \`INVALID_CURSOR\`. Silently restarting from page one makes an infinite-scroll client loop over the same rows. |
| A valid cursor sent with a different \`sort\` or filter | **400** \`INVALID_CURSOR\`: the cursor records the query it was made for, and a position in one order means nothing in another. |
| The last page | \`nextCursor: null\`, never an empty string or a cursor to an empty page. |
| The format changes in a new release | Free to do: clients never parsed it. Put a version field inside (\`{ v: 2, ... }\`) so old cursors can still be read or rejected cleanly. |

### Common mistakes

- Trusting a decoded cursor without validation — clients send garbage; decode failures must map to a clean 400, not a crash.
- Putting an offset inside the cursor — that is offset pagination in a trench coat, with the same drift bugs.
- Using plain \`base64\` in URLs: \`+\` and \`/\` need escaping and the \`=\` padding gets mangled by intermediaries.
`,
  [
    quiz({
      slug: 'quiz-why-cursor',
      prompt: 'A feed is paged by offset while new items are inserted at the top. What does the client experience?',
      options: [
        'Nothing unusual — offsets are position-independent',
        'Duplicated items at page boundaries, and skipped items after deletes',
        'An error — the server detects the shift',
        'Pages load slower but stay correct',
      ],
      answer: 1,
      skills: ['pagination'],
      explanation:
        'Offsets address positions, and inserts renumber every position below them. The item at position 20 becomes position 21, so "page 2 = positions 21-40" re-serves it. Cursor pagination addresses the data itself ("after id 42"), which inserts above cannot disturb — that is the entire argument for cursors on anything that changes while being read.',
    }),
    quiz({
      slug: 'quiz-opaque',
      prompt: 'Cursors are documented as "opaque". What does that obligate the CLIENT to do?',
      options: [
        'Decode it to read the position when needed, but never modify the value it sends back',
        'Pass it back exactly as received; never parse or construct one',
        'Base64-decode it and check its fields to verify integrity before sending it back',
        'Store it in a cookie',
      ],
      answer: 1,
      skills: ['pagination'],
      explanation:
        'Opacity is a one-way contract: the server knows the format, the client must not. The moment a client decodes a cursor and depends on its fields, the server can never change the encoding without breaking that client. Base64url is not encryption — clients CAN peek — but the contract says anything they learn that way is theirs to lose.',
    }),
    quiz({
      slug: 'quiz-total-order',
      prompt: 'Why does cursor pagination require sorting by something unique (like an id, or createdAt + id as a tiebreaker)?',
      options: [
        'Unique keys compress better, which keeps the encoded cursor under the URL length limit of most servers',
        "Without a total order, rows that tie with the cursor's sort value get skipped or duplicated",
        'Databases refuse to sort non-unique columns',
        'It is only a style convention',
      ],
      answer: 1,
      skills: ['pagination'],
      explanation:
        "If ten rows share `createdAt = '2024-01-01'` and the page boundary lands among them, 'after 2024-01-01' either re-serves all ten or skips the unseen ones — both wrong. Appending a unique tiebreaker (`ORDER BY createdAt, id`) makes every position unambiguous, so the cursor can name an exact boundary.",
    }),
    outputEx({
      slug: 'output-cursor-roundtrip',
      code: code`
        const payload = { lastId: 42 };
        const cursor = Buffer.from(JSON.stringify(payload)).toString('base64url');
        console.log(cursor);
        const back = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
        console.log(back.lastId);
        console.log(cursor.includes('='));
      `,
      skills: ['pagination'],
      hints: ['base64url uses - and _ and drops the = padding.'],
      explanation:
        'JSON → base64url → JSON is a lossless round trip, and the printed token contains no `=` padding and no `+`/`/` — the characters that make plain base64 unsafe in query strings. That is why the variant is called base64URL.',
    }),
    codeEx({
      slug: 'cursor-codec',
      title: 'Encode & decode cursors',
      prompt: code`
        Export the cursor codec:
        - \`encodeCursor(payload)\` → \`Buffer.from(JSON.stringify(payload)).toString('base64url')\`
        - \`decodeCursor(cursor)\` → the parsed payload object, or \`null\` for anything invalid: a non-string, an empty string, a token that does not decode to JSON, or JSON that is not an object.

        Clients send garbage — \`decodeCursor\` must never throw.
      `,
      difficulty: 2,
      skills: ['pagination'],
      starter: code`
        export function encodeCursor(payload) {
          // your code here
        }

        export function decodeCursor(cursor) {
          // your code here
        }
      `,
      solution: code`
        export function encodeCursor(payload) {
          return Buffer.from(JSON.stringify(payload)).toString('base64url');
        }

        export function decodeCursor(cursor) {
          if (typeof cursor !== 'string' || cursor === '') return null;
          try {
            const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
            return typeof parsed === 'object' && parsed !== null ? parsed : null;
          } catch {
            return null;
          }
        }
      `,
      tests: [
        {
          name: 'encodes a known payload',
          code: "assert.equal(typeof mod.encodeCursor, 'function', 'export encodeCursor'); assert.equal(typeof mod.decodeCursor, 'function', 'export decodeCursor'); assert.equal(mod.encodeCursor({ lastId: 42 }), 'eyJsYXN0SWQiOjQyfQ');",
        },
        {
          name: 'cursor is URL-safe (base64url alphabet)',
          code: "const c = mod.encodeCursor({ lastId: 99999, tag: 'a/b+c' }); assert.match(c, /^[A-Za-z0-9_-]+$/, 'must contain only base64url characters (no +, /, or =)');",
        },
        {
          name: 'round trip preserves the payload',
          code: "assert.deepStrictEqual(mod.decodeCursor(mod.encodeCursor({ lastId: 7, dir: 'next' })), { lastId: 7, dir: 'next' });",
        },
        {
          name: 'garbage decodes to null, never throws',
          code: "assert.equal(mod.decodeCursor('not-a-cursor'), null); assert.equal(mod.decodeCursor(''), null); assert.equal(mod.decodeCursor(null), null);",
        },
      ],
      hints: [
        "Encoding: JSON.stringify, then Buffer.from(...).toString('base64url').",
        "Decoding: Buffer.from(cursor, 'base64url').toString('utf8'), JSON.parse — inside try/catch.",
        'Validate the parsed result too: JSON.parse can legally return a number or string.',
      ],
      explanation:
        'The codec splits trust cleanly: `encodeCursor` runs on data you control, so it can be two calls with no checks; `decodeCursor` runs on whatever the network delivers, so every step is guarded — type check, try/catch around the parse, and a shape check after it (the string `"42"` is valid JSON but not a valid cursor payload). Returning `null` for all failure modes gives callers one condition to turn into a 400.',
    }),
    fnEx({
      slug: 'next-link',
      title: 'The next-page link',
      prompt:
        "Export `nextLink(basePath, cursor, limit)` → `basePath + '?limit=' + limit + '&cursor=' + cursor`, or `null` when `cursor` is `null`. `nextLink('/items', 'abc123', 50)` → `'/items?limit=50&cursor=abc123'`.",
      fn: 'nextLink',
      cases: [
        { args: ['/items', 'abc123', 50], expect: '/items?limit=50&cursor=abc123' },
        { args: ['/items', null, 50], expect: null },
        { args: ['/events', 'eyJsYXN0SWQiOjN9', 10], expect: '/events?limit=10&cursor=eyJsYXN0SWQiOjN9' },
      ],
      difficulty: 2,
      skills: ['pagination'],
      starter: 'export function nextLink(basePath, cursor, limit) {\n  // your code here\n}\n',
      solution: code`
        export function nextLink(basePath, cursor, limit) {
          if (cursor === null) return null;
          return basePath + '?limit=' + limit + '&cursor=' + cursor;
        }
      `,
      hints: ['No cursor means no next page — propagate the null.'],
      explanation:
        'Because the cursor is base64url, it can be spliced into the query string with no extra escaping — that was the point of choosing the URL-safe alphabet. Serving the full link (instead of the bare cursor) keeps clients on the follow-the-link pattern: when `next` is `null`, they stop.',
    }),
  ]
);

// ---------- Lesson: sorting-filtering ----------

const sortingFilteringLesson = lesson(
  'sorting-filtering',
  'Sort and Filter Contracts',
  `
## Retrieve first: allowlist every field

Full-Stack CRUD built the mechanics: parse \`?sort=\` and filters, check every field against an allowlist mapped to real columns, and compare rows with a multi-key comparator ([Filtering, Sorting & Whitelists](/lesson/fullstack-crud/api-patterns/filtering-sorting)). This lesson decides what the **published** sort and filter parameters promise.

## A sort grammar, and the rule it hides

This course's list endpoints use the JSON:API sort grammar: comma-separated fields, each optionally prefixed with \`-\` for descending. \`sort=-created,name\` means "newest first; ties broken by name". The contract adds one rule the client never writes: **every sort ends with the unique id**, so pages never repeat or skip rows that tie.

\`\`\`js
function normalizeSort(value, allowed) {
  const sort = parseSortParam(value);                       // [{ field, dir }]
  const unknown = sort.filter((s) => !allowed.includes(s.field)).map((s) => s.field);
  if (unknown.length > 0) return { ok: false, unknown };   // → 400 INVALID_SORT
  const body = sort.filter((s) => s.field !== 'id');
  const idRule = sort.find((s) => s.field === 'id') ?? { field: 'id', dir: 'asc' };
  return { ok: true, sort: [...body, idRule] };
}
normalizeSort('-created', ['created', 'name'])  // { ok: true, sort: [{ field: 'created', dir: 'desc' }, { field: 'id', dir: 'asc' }] }
\`\`\`

Line by line: parse once at the edge; reject unknown fields with all their names; move \`id\` to the end (keeping the direction the client asked for) or append it ascending. The cursor from the previous lesson then encodes the last row's value for **every** field in this list.

### Decide the ambiguous cases

| Case | House decision |
|---|---|
| \`?sort=password\` or a typo | **400** \`INVALID_SORT\` naming the field. Ignoring it returns a differently ordered list the client thinks is sorted. |
| No \`sort\` at all | A documented default (\`-created\`), plus the id tie-breaker. |
| Several filters (\`?status=open&priority=2\`) | AND. An OR needs its own documented syntax. |
| A filter value of the wrong type (\`?priority=high\` on a number) | **400** naming the parameter, not an empty list. |

### Common mistakes

- Letting the sort end on a non-unique field: two rows with the same \`created\` swap between requests.
- Echoing nothing about the sort actually used: return it in \`meta\` so clients can show it.
- Forgetting that query values are strings: filter \`price:gte:10\` must compare the NUMBER 10.
`,
  [
    quiz({
      slug: 'quiz-sort-grammar',
      prompt: 'What does `?sort=-price,name` instruct the server to do?',
      options: [
        'Sort by price descending; break ties by name ascending',
        'Remove the price field from each item, then sort by name ascending',
        'Sort by name ascending first, then by price descending within each name',
        'Sort by the numeric value of price minus name, ascending',
      ],
      answer: 0,
      skills: ['pagination'],
      explanation:
        "Comma order is priority order: the first field is the primary key of the sort, later fields only ever decide ties. The `-` prefix flips just its own field's direction. Reading it as 'minus price' is the parser's job to prevent — it strips the prefix and records `dir: 'desc'`.",
    }),
    fnEx({
      slug: 'parse-sort-param',
      title: 'Parse the sort grammar',
      prompt:
        "Export `parseSortParam(value)` parsing the comma grammar into `[{ field, dir }]`: `'-created,name'` → `[{ field: 'created', dir: 'desc' }, { field: 'name', dir: 'asc' }]`. Trim entries, drop empties; `null`/`undefined`/`''` → `[]`.",
      fn: 'parseSortParam',
      cases: [
        { args: ['-created,name'], expect: [{ field: 'created', dir: 'desc' }, { field: 'name', dir: 'asc' }] },
        { args: ['price'], expect: [{ field: 'price', dir: 'asc' }] },
        { args: [' -price , name '], expect: [{ field: 'price', dir: 'desc' }, { field: 'name', dir: 'asc' }] },
        { args: [''], expect: [] },
        { args: [null], expect: [] },
      ],
      difficulty: 2,
      skills: ['pagination'],
      starter: 'export function parseSortParam(value) {\n  // your code here\n}\n',
      solution: code`
        export function parseSortParam(value) {
          if (typeof value !== 'string' || value === '') return [];
          return value
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .map((s) => (s.startsWith('-') ? { field: s.slice(1), dir: 'desc' } : { field: s, dir: 'asc' }));
        }
      `,
      hints: ['Split on comma, trim, drop empties — then map each entry through the minus-prefix rule.'],
      explanation:
        'Parsing the string ONCE at the edge into `{ field, dir }` objects means every downstream consumer (the comparator, the SQL builder, the response meta) works with structure instead of re-splitting strings. The trim-and-filter steps absorb the whitespace and stray commas that real clients send.',
    }),
  ]
);

export default module_('pagination-filtering', 'Pagination, Filtering & Sorting', [
  offsetPaginationLesson,
  cursorPaginationLesson,
  sortingFilteringLesson,
]);
