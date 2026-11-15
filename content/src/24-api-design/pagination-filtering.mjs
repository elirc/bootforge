import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: offset-pagination ----------

const offsetPaginationLesson = lesson(
  'offset-pagination',
  'Offset Pagination',
  `
## Page 3, twenty per page

Offset pagination is the arithmetic every list endpoint starts with: the client sends \`page\` and \`perPage\`, the server slices a window out of the full result:

\`\`\`js
function paginate(items, page, perPage) {
  const start = (page - 1) * perPage;            // page 3, perPage 20 → start 40
  const data = items.slice(start, start + perPage);
  const total = items.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / perPage);
  return { data, meta: { page, perPage, total, totalPages } };
}
\`\`\`

Line by line: pages are 1-based for humans but \`slice\` is 0-based, so page 1 starts at index 0 — that \`page - 1\` is the most common off-by-one in web development. \`slice\` is forgiving past the end (it returns a short or empty array, never throws), which gives sane behavior for \`page=999\` for free. \`totalPages\` needs \`Math.ceil\`: 45 items at 10 per page is 5 pages, because the 5 leftover items still need somewhere to live. The \`total === 0\` guard keeps an empty collection at 0 pages instead of \`Math.ceil(0/10) = 0\`... which happens to work, but being explicit documents the contract.

Just as important as the data is the **meta contract**: clients render "page 2 of 5" and enable/disable their next/prev buttons from \`meta\`, never by guessing. Sending \`total\` and \`totalPages\` on every response is what makes that possible.

### Common mistakes

- \`page * perPage\` as the start index (skips the first page, duplicates the second).
- \`Math.round\` or integer division for \`totalPages\` — 45/10 must give 5, not 4.
- Returning a bare array with no \`meta\` — the client cannot know whether a next page exists.
`,
  [
    quiz({
      slug: 'quiz-offset-formula',
      prompt: 'With 1-based `page` and `perPage` items per page, which slice is page `p`?',
      options: [
        '`items.slice(p * perPage, (p + 1) * perPage)`',
        '`items.slice((p - 1) * perPage, p * perPage)`',
        '`items.slice(p, p + perPage)`',
        '`items.slice(p - 1, perPage)`',
      ],
      answer: 1,
      skills: ['pagination'],
      explanation:
        'Page 1 must start at index 0, so the start is `(p - 1) * perPage`; the end is exclusive, one full page later. The first option is the classic off-by-one: it silently skips the first `perPage` items — page 1 would show items 21-40.',
    }),
    quiz({
      slug: 'quiz-total-pages',
      prompt: 'A collection has 45 items and `perPage` is 10. How many pages, and why?',
      options: [
        '4 — integer division truncates 4.5, and the 5 leftover items are dropped',
        '5 — `Math.ceil(45 / 10)`: the 5 leftover items still need a page',
        '4.5 — pages can be fractional',
        '10 — one page per item batch of 4.5',
      ],
      answer: 1,
      skills: ['pagination'],
      explanation:
        '`45 / 10` is `4.5`, and truncating would orphan items 41-45 — a client paging to the "last" page would never see them. `Math.ceil` rounds the partial page up into a real page. This is also why `totalPages` belongs in the response meta: clients should read it, not re-derive it.',
    }),
    outputEx({
      slug: 'output-slice-window',
      code: code`
        const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
        const page = 3;
        const perPage = 2;
        const start = (page - 1) * perPage;
        console.log(start);
        console.log(items.slice(start, start + perPage).join(','));
        console.log(Math.ceil(items.length / perPage));
      `,
      skills: ['pagination'],
      hints: ['Page 3 with 2 per page starts after 4 items.'],
      explanation:
        'Two full pages (4 items) precede page 3, so the window starts at index 4 and `slice` takes `e,f`. Seven items at 2 per page is `Math.ceil(3.5)` = 4 pages — the last page holds just `g`.',
    }),
    fnEx({
      slug: 'page-slice',
      title: 'Slice one page',
      prompt:
        'Export `pageSlice(items, page, perPage)` returning the items of that 1-based page. Past-the-end pages return `[]`.',
      fn: 'pageSlice',
      cases: [
        { args: [[1, 2, 3, 4, 5, 6, 7], 1, 3], expect: [1, 2, 3] },
        { args: [[1, 2, 3, 4, 5, 6, 7], 3, 3], expect: [7] },
        { args: [[1, 2, 3, 4, 5, 6, 7], 4, 3], expect: [] },
        { args: [[], 1, 10], expect: [] },
      ],
      difficulty: 2,
      skills: ['pagination'],
      starter: 'export function pageSlice(items, page, perPage) {\n  // your code here\n}\n',
      solution: code`
        export function pageSlice(items, page, perPage) {
          const start = (page - 1) * perPage;
          return items.slice(start, start + perPage);
        }
      `,
      hints: ["Pages are 1-based. Work out the index where page n starts.", 'start = (page - 1) * perPage; slice is end-exclusive and forgiving past the end.'],
      explanation:
        '`slice` never throws for out-of-range indexes — it just returns what exists, which is exactly the contract you want: the short final page and the empty past-the-end page both fall out of the same two lines with no special cases.',
    }),
    fnEx({
      slug: 'page-count',
      title: 'Count the pages',
      prompt: 'Export `pageCount(total, perPage)` → the number of pages: `Math.ceil(total / perPage)`, with `0` items → `0` pages.',
      fn: 'pageCount',
      cases: [
        { args: [45, 10], expect: 5 },
        { args: [30, 10], expect: 3 },
        { args: [1, 10], expect: 1 },
        { args: [0, 10], expect: 0 },
      ],
      difficulty: 2,
      skills: ['pagination'],
      starter: 'export function pageCount(total, perPage) {\n  // your code here\n}\n',
      solution: 'export function pageCount(total, perPage) {\n  return total === 0 ? 0 : Math.ceil(total / perPage);\n}',
      hints: ["45 items at 10 per page fill 4 pages and part of a fifth. Which rounding counts that last page?", 'Math.ceil — a partial page is still a page.'],
      explanation:
        'The ceil is the whole function: 45 items at 10 per page is 5 pages because the trailing 5 items still need a home. An empty collection having 0 pages (not 1 empty page) is a contract decision — this course picks 0, and `hasNext`/`hasPrev` logic downstream is built on it.',
    }),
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
      hints: ["Most of the fields come straight from the arguments; work out totalPages first and derive the two flags from it.", 'Compute totalPages first; both has-flags derive from it and page.'],
      explanation:
        'This object IS the pagination contract: the client renders "page 2 of 5" from `page`/`totalPages` and wires its buttons to `hasPrev`/`hasNext` without re-deriving anything. Putting the derivation server-side once means every client agrees — the alternative is each client reimplementing the ceil rule, some of them wrongly.',
    }),
    fnEx({
      slug: 'paginate',
      title: 'Data + meta envelope',
      prompt:
        'Export `paginate(items, page, perPage)` returning `{ data, meta }` — the page slice plus the meta block from the previous exercise.',
      fn: 'paginate',
      cases: [
        {
          args: [['a', 'b', 'c', 'd', 'e'], 2, 2],
          expect: { data: ['c', 'd'], meta: { page: 2, perPage: 2, total: 5, totalPages: 3, hasPrev: true, hasNext: true } },
        },
        {
          args: [['a', 'b', 'c', 'd', 'e'], 3, 2],
          expect: { data: ['e'], meta: { page: 3, perPage: 2, total: 5, totalPages: 3, hasPrev: true, hasNext: false } },
        },
        {
          args: [[], 1, 20],
          expect: { data: [], meta: { page: 1, perPage: 20, total: 0, totalPages: 0, hasPrev: false, hasNext: false } },
        },
      ],
      difficulty: 2,
      skills: ['pagination'],
      starter: 'export function paginate(items, page, perPage) {\n  // your code here\n}\n',
      solution: code`
        export function paginate(items, page, perPage) {
          const start = (page - 1) * perPage;
          const total = items.length;
          const totalPages = total === 0 ? 0 : Math.ceil(total / perPage);
          return {
            data: items.slice(start, start + perPage),
            meta: { page, perPage, total, totalPages, hasPrev: page > 1, hasNext: page < totalPages },
          };
        }
      `,
      hints: ['Combine pageSlice and pageMeta; total comes from items.length.'],
      explanation:
        'The `{ data, meta }` envelope is the shape most JSON APIs converge on: data is always an array, meta always describes the window. Keeping them side by side (rather than mixing counts into the array) lets the envelope grow fields later — `links`, `filters` — without breaking a single client.',
    }),
    fnEx({
      slug: 'page-links',
      title: 'Prev/next links',
      prompt:
        "Export `pageLinks(basePath, page, totalPages)` returning `{ self, prev, next }` as URL strings like `'/items?page=2'`. `prev` is `null` on the first page, `next` is `null` on the last (or when there are no pages).",
      fn: 'pageLinks',
      cases: [
        { args: ['/items', 2, 5], expect: { self: '/items?page=2', prev: '/items?page=1', next: '/items?page=3' } },
        { args: ['/items', 1, 5], expect: { self: '/items?page=1', prev: null, next: '/items?page=2' } },
        { args: ['/items', 5, 5], expect: { self: '/items?page=5', prev: '/items?page=4', next: null } },
        { args: ['/items', 1, 0], expect: { self: '/items?page=1', prev: null, next: null } },
      ],
      difficulty: 2,
      skills: ['pagination'],
      starter: 'export function pageLinks(basePath, page, totalPages) {\n  // your code here\n}\n',
      solution: code`
        export function pageLinks(basePath, page, totalPages) {
          const link = (p) => basePath + '?page=' + p;
          return {
            self: link(page),
            prev: page > 1 ? link(page - 1) : null,
            next: page < totalPages ? link(page + 1) : null,
          };
        }
      `,
      hints: ['A tiny local helper that builds one link keeps this readable.', 'null (not an empty string) signals "no such page".'],
      explanation:
        'Serving ready-made links instead of raw numbers is HATEOAS in its most practical form: the client follows `links.next` until it is `null`, and the server stays free to change its own URL scheme later. `null` as the explicit "no more" sentinel is kinder than omitting the key — clients can test it without `in` checks.',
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
        - Return \`{ data, meta }\` exactly as in \`paginate\` (meta includes \`page, perPage, total, totalPages, hasPrev, hasNext\`).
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
  'Cursor Pagination',
  `
## When offsets lie

Offset pagination has a failure mode that only appears in production: the data moves underneath the pages. Suppose a client reads page 1 (items 1-20 sorted newest-first) and, before it asks for page 2, someone inserts a new item. Everything shifts down one: the item that WAS number 20 is now number 21 — so page 2 starts with an item the client already saw (a duplicate), or, after a delete, skips one entirely.

**Cursor pagination** fixes this by paging relative to *data*, not *position*: "give me items after id 42" stays correct no matter what is inserted above. The server returns a **cursor** with each page — an opaque token encoding where the page ended:

\`\`\`js
const payload = { lastId: 42 };
const cursor = Buffer.from(JSON.stringify(payload)).toString('base64url');
// 'eyJsYXN0SWQiOjQyfQ'
const back = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
// { lastId: 42 }
\`\`\`

Line by line: the position info is serialized to JSON, then base64url-encoded — \`base64url\` is the URL-safe alphabet (\`-\` and \`_\` instead of \`+\` and \`/\`, no \`=\` padding), so the cursor can ride in a query string unescaped. Decoding reverses both steps. **Opaque** means the client treats the cursor as a magic string: it must never parse or construct one, which leaves the server free to change the encoding whenever it wants.

One requirement cursors inherit: the ordering must be a **total order** (e.g. a unique id), otherwise "after X" is ambiguous and items on a tie boundary get skipped or duplicated.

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
        'Nothing unusual — offsets are position-independent, so new inserts never move the items that later pages will return',
        'Duplicated items at page boundaries (and skipped items after deletes), because every insert shifts all positions',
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
        'Decode it to read the current position for display, but never modify or construct one yourself',
        'Treat it as a magic string: pass it back exactly as received, never parse or construct one',
        'Base64-decode it to verify integrity before use',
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
        'Unique keys compress better in the cursor',
        "Without a total order, 'items after X' is ambiguous at ties — rows equal to X's sort value get skipped or duplicated",
        'Databases refuse to sort by non-unique columns, so the cursor query fails with an error unless a unique key such as id is appended',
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
    fnEx({
      slug: 'keyset-page',
      title: 'Page after an id',
      prompt: code`
        Export \`keysetPage(items, limit, afterId)\` for items sorted ascending by unique numeric \`id\`:
        - \`afterId === null\` → start from the beginning; otherwise only items with \`id > afterId\`.
        - Return \`{ data, nextAfterId }\`: up to \`limit\` items, and the last returned item's id when MORE items remain after the page — otherwise \`null\`.
      `,
      fn: 'keysetPage',
      cases: [
        {
          args: [[{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }], 2, null],
          expect: { data: [{ id: 1 }, { id: 2 }], nextAfterId: 2 },
        },
        {
          args: [[{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }], 2, 2],
          expect: { data: [{ id: 3 }, { id: 4 }], nextAfterId: 4 },
        },
        {
          args: [[{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }], 2, 4],
          expect: { data: [{ id: 5 }], nextAfterId: null },
        },
        {
          args: [[{ id: 1 }, { id: 2 }, { id: 3 }], 2, 9],
          expect: { data: [], nextAfterId: null },
        },
      ],
      difficulty: 2,
      skills: ['pagination'],
      starter: 'export function keysetPage(items, limit, afterId) {\n  // your code here\n}\n',
      solution: code`
        export function keysetPage(items, limit, afterId) {
          const rest = afterId === null ? items : items.filter((item) => item.id > afterId);
          const data = rest.slice(0, limit);
          const more = rest.length > limit;
          return { data, nextAfterId: more ? data[data.length - 1].id : null };
        }
      `,
      hints: [
        'Filter to id > afterId first (or everything when afterId is null), then take limit.',
        'There is a next page only when the filtered remainder is LONGER than the page you returned.',
      ],
      explanation:
        'This is keyset pagination — the engine under every cursor API (in SQL it is `WHERE id > ? ORDER BY id LIMIT ?`). The `rest.length > limit` comparison is the honest way to detect a next page: returning a `nextAfterId` after serving the exact last item would send the client on one extra round trip for an empty page.',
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
      hints: ["A null cursor means there is no next page, so there is no link.", 'No cursor means no next page — propagate the null.'],
      explanation:
        'Because the cursor is base64url, it can be spliced into the query string with no extra escaping — that was the point of choosing the URL-safe alphabet. Serving the full link (instead of the bare cursor) keeps clients on the follow-the-link pattern: when `next` is `null`, they stop.',
    }),
    fnEx({
      slug: 'compound-keyset',
      title: 'Keyset on a timestamp with a tie-breaker',
      prompt: code`
        An activity feed is ordered by \`createdAt\` (ISO strings, which compare correctly as strings), and several events can share the same timestamp. Items are sorted ascending by \`(createdAt, id)\`; \`id\` is a unique number. Export \`feedPage(items, limit, after)\`:
        - \`after\` is \`null\` for the first page, or the position \`{ createdAt, id }\` of the last item the client saw.
        - A non-null \`after\` that is not an object, or whose \`createdAt\` is not a string or \`id\` is not a number → \`{ error: { code: 'INVALID_CURSOR', message: 'cursor is invalid' } }\`.
        - Otherwise return \`{ data, next }\`: up to \`limit\` items strictly AFTER the position (a later \`createdAt\`, or the same \`createdAt\` with a larger \`id\`), and \`next\` = \`{ createdAt, id }\` of the last returned item when more items remain, else \`null\`.
      `,
      fn: 'feedPage',
      cases: [
        {
          args: [[{ id: 4, createdAt: '2026-01-01' }, { id: 2, createdAt: '2026-01-02' }, { id: 7, createdAt: '2026-01-02' }, { id: 9, createdAt: '2026-01-02' }, { id: 1, createdAt: '2026-01-03' }], 2, null],
          expect: { data: [{ id: 4, createdAt: '2026-01-01' }, { id: 2, createdAt: '2026-01-02' }], next: { createdAt: '2026-01-02', id: 2 } },
        },
        {
          args: [[{ id: 4, createdAt: '2026-01-01' }, { id: 2, createdAt: '2026-01-02' }, { id: 7, createdAt: '2026-01-02' }, { id: 9, createdAt: '2026-01-02' }, { id: 1, createdAt: '2026-01-03' }], 2, { createdAt: '2026-01-02', id: 2 }],
          expect: { data: [{ id: 7, createdAt: '2026-01-02' }, { id: 9, createdAt: '2026-01-02' }], next: { createdAt: '2026-01-02', id: 9 } },
        },
        {
          args: [[{ id: 4, createdAt: '2026-01-01' }, { id: 2, createdAt: '2026-01-02' }, { id: 7, createdAt: '2026-01-02' }, { id: 9, createdAt: '2026-01-02' }, { id: 1, createdAt: '2026-01-03' }], 2, { createdAt: '2026-01-02', id: 9 }],
          expect: { data: [{ id: 1, createdAt: '2026-01-03' }], next: null },
        },
        {
          args: [[{ id: 1, createdAt: '2026-01-01' }], 5, { createdAt: '2026-01-01' }],
          expect: { error: { code: 'INVALID_CURSOR', message: 'cursor is invalid' } },
        },
        {
          args: [[{ id: 1, createdAt: '2026-01-01' }], 5, 'abc'],
          expect: { error: { code: 'INVALID_CURSOR', message: 'cursor is invalid' } },
        },
        {
          args: [[{ id: 1, createdAt: '2026-01-01' }, { id: 2, createdAt: '2026-01-01' }], 2, null],
          expect: { data: [{ id: 1, createdAt: '2026-01-01' }, { id: 2, createdAt: '2026-01-01' }], next: null },
        },
      ],
      difficulty: 2,
      skills: ['pagination'],
      reviewOf: 'api-design/pagination-filtering/cursor-pagination/cursor-list',
      starter: 'export function feedPage(items, limit, after) {\n  // your code here\n}\n',
      solution: code`
        export function feedPage(items, limit, after) {
          if (after !== null) {
            if (typeof after !== 'object' || typeof after.createdAt !== 'string' || typeof after.id !== 'number') {
              return { error: { code: 'INVALID_CURSOR', message: 'cursor is invalid' } };
            }
          }
          const rest = after === null
            ? items
            : items.filter((it) => it.createdAt > after.createdAt || (it.createdAt === after.createdAt && it.id > after.id));
          const data = rest.slice(0, limit);
          const last = data[data.length - 1];
          return { data, next: rest.length > limit ? { createdAt: last.createdAt, id: last.id } : null };
        }
      `,
      hints: [
        'Validate the position first: anything that is not an object with a string createdAt and a numeric id is INVALID_CURSOR.',
        'Comparing only createdAt would skip or repeat items that share a timestamp — compare (createdAt, id) as a pair.',
        'An item is after the position when createdAt is greater, OR createdAt is equal and id is greater.',
      ],
      explanation:
        'A keyset must be a TOTAL order. `createdAt` alone has ties, so a page that ends in the middle of a tie group would either skip its siblings (with `>`) or repeat them (with `>=`). Adding the unique `id` as a tie-breaker fixes it; in SQL this is `WHERE (created_at, id) > (?, ?) ORDER BY created_at, id`. The position comes from the client, so it is still validated before use, just as an encoded cursor would be.',
    }),
    codeEx({
      slug: 'cursor-list',
      title: 'Challenge: the cursor endpoint',
      prompt: code`
        Export \`cursorList(items, limit, cursor)\` — the full cursor-paged list over items sorted ascending by unique numeric \`id\`:
        - \`cursor\` is \`null\` for the first page, or a base64url token encoding \`{ lastId }\` (the codec from this lesson).
        - An invalid cursor (fails to decode, or has no numeric \`lastId\`) → \`{ error: { code: 'INVALID_CURSOR', message: 'cursor is invalid' } }\`.
        - Otherwise → \`{ data, nextCursor }\`: up to \`limit\` items after \`lastId\`, and \`nextCursor\` as a NEW encoded token when more items remain, else \`null\`.
      `,
      difficulty: 3,
      skills: ['pagination'],
      starter: 'export function cursorList(items, limit, cursor) {\n  // your code here\n}\n',
      solution: code`
        function encodeCursor(payload) {
          return Buffer.from(JSON.stringify(payload)).toString('base64url');
        }
        function decodeCursor(cursor) {
          if (typeof cursor !== 'string' || cursor === '') return null;
          try {
            const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
            return typeof parsed === 'object' && parsed !== null ? parsed : null;
          } catch {
            return null;
          }
        }
        export function cursorList(items, limit, cursor) {
          let afterId = null;
          if (cursor !== null && cursor !== undefined) {
            const payload = decodeCursor(cursor);
            if (payload === null || typeof payload.lastId !== 'number') {
              return { error: { code: 'INVALID_CURSOR', message: 'cursor is invalid' } };
            }
            afterId = payload.lastId;
          }
          const rest = afterId === null ? items : items.filter((item) => item.id > afterId);
          const data = rest.slice(0, limit);
          const more = rest.length > limit;
          return { data, nextCursor: more ? encodeCursor({ lastId: data[data.length - 1].id }) : null };
        }
      `,
      tests: [
        {
          name: 'first page and a usable nextCursor',
          code: "assert.equal(typeof mod.cursorList, 'function', 'export cursorList'); const ITEMS = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }]; const p1 = mod.cursorList(ITEMS, 2, null); assert.deepStrictEqual(p1.data, [{ id: 1 }, { id: 2 }]); assert.equal(typeof p1.nextCursor, 'string', 'nextCursor must be an encoded string'); assert.match(p1.nextCursor, /^[A-Za-z0-9_-]+$/);",
        },
        {
          name: 'feeding nextCursor back pages through to the end',
          code: "const ITEMS = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }]; const p1 = mod.cursorList(ITEMS, 2, null); const p2 = mod.cursorList(ITEMS, 2, p1.nextCursor); assert.deepStrictEqual(p2.data, [{ id: 3 }, { id: 4 }]); const p3 = mod.cursorList(ITEMS, 2, p2.nextCursor); assert.deepStrictEqual(p3.data, [{ id: 5 }]); assert.equal(p3.nextCursor, null, 'last page must end the chain with null');",
        },
        {
          name: 'cursor survives inserts above the boundary',
          code: "const ITEMS = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }]; const p1 = mod.cursorList(ITEMS, 2, null); const GREW = [{ id: 0 }, ...ITEMS, { id: 5 }]; const p2 = mod.cursorList(GREW, 2, p1.nextCursor); assert.deepStrictEqual(p2.data, [{ id: 3 }, { id: 4 }], 'no duplicates or skips despite the insert');",
        },
        {
          name: 'invalid cursor yields a clean error envelope',
          code: "const ITEMS = [{ id: 1 }, { id: 2 }]; const bad = mod.cursorList(ITEMS, 2, '@@@not-a-cursor@@@'); assert.deepStrictEqual(bad, { error: { code: 'INVALID_CURSOR', message: 'cursor is invalid' } });",
        },
      ],
      hints: [
        'Reuse the codec and keysetPage logic from earlier exercises inside this module file — solutions are standalone.',
        'Validate the decoded payload shape: null, or a payload without a numeric lastId, are both INVALID_CURSOR.',
        'Encode a fresh cursor from the last RETURNED item only when more items remain.',
      ],
      explanation:
        'Everything in the lesson composes here: decode-and-validate at the boundary (garbage in, clean error envelope out), keyset filtering by `id > lastId`, the honest more-remains check, and a freshly encoded opaque token out. The third test is the payoff shot — items inserted above the boundary do not disturb the page sequence, which is the property offset pagination cannot offer.',
    }),
  ]
);

// ---------- Lesson: sorting-filtering ----------

const sortingFilteringLesson = lesson(
  'sorting-filtering',
  'Sorting & Filtering',
  `
## \`sort=-created,name\` is a tiny language

List endpoints converge on a compact sort grammar (standardized by JSON:API): comma-separated fields, each optionally prefixed with \`-\` for descending. \`sort=-created,name\` means "newest first; break ties by name ascending". Parsing it is easy; the interesting part is turning it into a **comparator**:

\`\`\`js
function compareBy(fields) {           // fields: [{ field, dir }]
  return (a, b) => {
    for (const { field, dir } of fields) {
      const av = a[field], bv = b[field];
      if (av < bv) return dir === 'desc' ? 1 : -1;
      if (av > bv) return dir === 'desc' ? -1 : 1;
    }
    return 0;                          // equal on every field
  };
}
\`\`\`

Line by line: the returned arrow function is what \`Array.prototype.sort\` consumes. It walks the sort fields **in priority order**; the first field where the two items differ decides the answer (with the sign flipped for \`desc\`), and only a tie falls through to the next field. Items equal on every field return \`0\`, and JavaScript's stable sort keeps their original order.

Filtering has the same move: turn strings into structure first. A filter expression like \`price:lte:50\` parses into \`{ field: 'price', op: 'lte', value: 50 }\`, one small function evaluates it against an item, and multiple filters combine with AND via \`every\`.

### Common mistakes

- \`(a, b) => a[f] - b[f]\` — subtraction only works for numbers; \`'b' - 'a'\` is \`NaN\` and the sort silently scrambles.
- Calling \`.sort()\` on the caller's array — sort mutates; copy first (\`[...items].sort(cmp)\`).
- Forgetting that query values are strings: filter \`price:gte:10\` must compare the NUMBER 10, or \`'9' >= '10'\` string-compares to true.
`,
  [
    quiz({
      slug: 'quiz-sort-grammar',
      prompt: 'What does `?sort=-price,name` instruct the server to do?',
      options: [
        'Sort by price descending; break ties by name ascending',
        'Exclude the price field, then sort the rest by name ascending',
        'Sort by name first, then price',
        'Sort by price minus name',
      ],
      answer: 0,
      skills: ['pagination'],
      explanation:
        "Comma order is priority order: the first field is the primary key of the sort, later fields only ever decide ties. The `-` prefix flips just its own field's direction. Reading it as 'minus price' is the parser's job to prevent — it strips the prefix and records `dir: 'desc'`.",
    }),
    outputEx({
      slug: 'output-default-sort',
      code: code`
        const nums = [10, 9, 1];
        console.log(nums.slice().sort().join(','));
        console.log(nums.slice().sort((a, b) => a - b).join(','));
      `,
      skills: ['pagination'],
      hints: ['Default sort compares STRINGS.'],
      explanation:
        "Without a comparator, `sort` stringifies and compares lexicographically — `'10' < '9'` because `'1' < '9'`, so the first line is scrambled. The comparator restores numeric order. API sorting code must always pass an explicit comparator; the default is never what a list endpoint means.",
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
      hints: ["Clean up the comma list first, then decide each entry's direction from its first character.", 'Split on comma, trim, drop empties — then map each entry through the minus-prefix rule.'],
      explanation:
        'Parsing the string ONCE at the edge into `{ field, dir }` objects means every downstream consumer (the comparator, the SQL builder, the response meta) works with structure instead of re-splitting strings. The trim-and-filter steps absorb the whitespace and stray commas that real clients send.',
    }),
    fnEx({
      slug: 'compare-values',
      title: 'Compare two scalars',
      prompt:
        'Export `compareValues(a, b)` → `-1` when `a < b`, `1` when `a > b`, `0` otherwise. Must work for both numbers and strings (use `<` / `>`, not subtraction).',
      fn: 'compareValues',
      cases: [
        { args: [1, 2], expect: -1 },
        { args: ['b', 'a'], expect: 1 },
        { args: [3, 3], expect: 0 },
        { args: ['apple', 'banana'], expect: -1 },
      ],
      difficulty: 2,
      skills: ['pagination'],
      starter: 'export function compareValues(a, b) {\n  // your code here\n}\n',
      solution: code`
        export function compareValues(a, b) {
          if (a < b) return -1;
          if (a > b) return 1;
          return 0;
        }
      `,
      hints: ["The comparator must also work for strings, where subtraction does not.", 'Two ifs and a 0. Subtraction would give NaN for strings.'],
      explanation:
        "The relational operators compare numbers numerically and strings lexicographically, so one function covers both — which is exactly what a generic sort comparator needs. `a - b` is the tempting shortcut that returns `NaN` for strings, and `sort` treats `NaN` as 'equal', quietly producing garbage order.",
    }),
    codeEx({
      slug: 'compare-by',
      title: 'Build a multi-field comparator',
      prompt: code`
        Export \`compareBy(fields)\` where \`fields\` is \`[{ field, dir }]\` (dir \`'asc'\` or \`'desc'\`). It returns a **comparator function** \`(a, b) => number\` usable with \`Array.prototype.sort\`:
        - Walk the fields in order; the first field where the items differ decides (flip the sign for \`'desc'\`).
        - Equal on all fields → \`0\`.
      `,
      difficulty: 2,
      skills: ['pagination', 'higher-order-functions'],
      starter: 'export function compareBy(fields) {\n  // return a (a, b) => number comparator\n}\n',
      solution: code`
        export function compareBy(fields) {
          return (a, b) => {
            for (const { field, dir } of fields) {
              const av = a[field];
              const bv = b[field];
              if (av < bv) return dir === 'desc' ? 1 : -1;
              if (av > bv) return dir === 'desc' ? -1 : 1;
            }
            return 0;
          };
        }
      `,
      tests: [
        {
          name: 'returns a working single-field comparator',
          code: "assert.equal(typeof mod.compareBy, 'function', 'export compareBy'); const cmp = mod.compareBy([{ field: 'price', dir: 'asc' }]); assert.equal(typeof cmp, 'function', 'compareBy must return a function'); assert.ok(cmp({ price: 1 }, { price: 2 }) < 0); assert.ok(cmp({ price: 5 }, { price: 2 }) > 0); assert.equal(cmp({ price: 2 }, { price: 2 }), 0);",
        },
        {
          name: 'desc flips the sign',
          code: "const cmp = mod.compareBy([{ field: 'price', dir: 'desc' }]); assert.ok(cmp({ price: 1 }, { price: 2 }) > 0); assert.ok(cmp({ price: 5 }, { price: 2 }) < 0);",
        },
        {
          name: 'later fields only break ties',
          code: "const cmp = mod.compareBy([{ field: 'price', dir: 'desc' }, { field: 'name', dir: 'asc' }]); const items = [{ name: 'b', price: 5 }, { name: 'a', price: 9 }, { name: 'a', price: 5 }]; const sorted = [...items].sort(cmp); assert.deepStrictEqual(sorted.map((i) => i.name + ':' + i.price), ['a:9', 'a:5', 'b:5']);",
        },
      ],
      hints: [
        'Return an arrow function that closes over fields.',
        'First difference wins: return inside the loop. Only fall through on a tie.',
        "For 'desc', return the opposite sign you would for 'asc'.",
      ],
      explanation:
        'A comparator factory is function composition in miniature: the data (sort spec) is captured once in a closure, and the returned function is pure per-pair logic that `sort` can call thousands of times. Returning inside the loop implements priority order exactly — the second field literally cannot influence the result unless the first is a tie.',
    }),
    codeEx({
      slug: 'sort-items',
      title: 'Sort without mutating',
      prompt: code`
        Export \`sortItems(items, sortString)\`:
        - Parse \`sortString\` with the comma/minus grammar from this lesson.
        - Return a **new** sorted array — the input array must not be modified.
        - An empty/null \`sortString\` returns a copy in the original order.
      `,
      difficulty: 2,
      skills: ['pagination', 'immutability'],
      reviewOf: 'api-design/pagination-filtering/sorting-filtering/query-collection',
      starter: 'export function sortItems(items, sortString) {\n  // your code here\n}\n',
      solution: code`
        function parseSortParam(value) {
          if (typeof value !== 'string' || value === '') return [];
          return value
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .map((s) => (s.startsWith('-') ? { field: s.slice(1), dir: 'desc' } : { field: s, dir: 'asc' }));
        }
        export function sortItems(items, sortString) {
          const fields = parseSortParam(sortString);
          const copy = [...items];
          if (fields.length === 0) return copy;
          return copy.sort((a, b) => {
            for (const { field, dir } of fields) {
              const av = a[field];
              const bv = b[field];
              if (av < bv) return dir === 'desc' ? 1 : -1;
              if (av > bv) return dir === 'desc' ? -1 : 1;
            }
            return 0;
          });
        }
      `,
      tests: [
        {
          name: 'sorts descending by one field',
          code: "assert.equal(typeof mod.sortItems, 'function', 'export sortItems'); const items = [{ id: 1, price: 12 }, { id: 2, price: 30 }, { id: 3, price: 8 }]; const sorted = mod.sortItems(items, '-price'); assert.deepStrictEqual(sorted.map((i) => i.id), [2, 1, 3]);",
        },
        {
          name: 'ties broken by the second field',
          code: "const items = [{ id: 1, price: 30, name: 'z' }, { id: 2, price: 30, name: 'a' }, { id: 3, price: 50, name: 'm' }]; const sorted = mod.sortItems(items, '-price,name'); assert.deepStrictEqual(sorted.map((i) => i.id), [3, 2, 1]);",
        },
        {
          name: 'does not mutate the input array',
          code: "const items = [{ id: 2 }, { id: 1 }]; mod.sortItems(items, 'id'); assert.deepStrictEqual(items.map((i) => i.id), [2, 1], 'input order must be untouched');",
        },
        {
          name: 'empty sort returns a copy in original order',
          code: "const items = [{ id: 3 }, { id: 1 }, { id: 2 }]; const out = mod.sortItems(items, ''); assert.deepStrictEqual(out.map((i) => i.id), [3, 1, 2]); assert.notStrictEqual(out, items, 'must be a new array, not the same reference');",
        },
      ],
      hints: [
        'Copy with [...items] BEFORE calling sort — sort works in place.',
        'Reuse the parse logic and the comparator loop from the previous exercises.',
        'Zero parsed fields: return the copy untouched.',
      ],
      explanation:
        'Handlers receive shared data (a cache, a fixture, a module-level array); a sorting endpoint that mutates it corrupts every other request. `[...items]` costs one shallow copy and buys referential safety — the last test pins that down by checking both content AND identity. Parsing and comparing are the previous two exercises glued together.',
    }),
    fnEx({
      slug: 'matches-filter',
      title: 'Evaluate one filter',
      prompt: code`
        Export \`matchesFilter(item, filter)\` where \`filter\` is \`{ field, op, value }\` with ops:
        \`eq\` (strict equal), \`ne\`, \`gt\`, \`gte\`, \`lt\`, \`lte\`, \`in\` (value is an array containing the item's field), \`contains\` (item's field is a string containing value). Unknown op → \`false\`.
      `,
      fn: 'matchesFilter',
      cases: [
        { args: [{ status: 'open' }, { field: 'status', op: 'eq', value: 'open' }], expect: true },
        { args: [{ status: 'done' }, { field: 'status', op: 'ne', value: 'open' }], expect: true },
        { args: [{ price: 30 }, { field: 'price', op: 'gte', value: 30 }], expect: true },
        { args: [{ price: 30 }, { field: 'price', op: 'lt', value: 30 }], expect: false },
        { args: [{ role: 'admin' }, { field: 'role', op: 'in', value: ['admin', 'owner'] }], expect: true },
        { args: [{ name: 'coffee mug' }, { field: 'name', op: 'contains', value: 'mug' }], expect: true },
        { args: [{ price: 5 }, { field: 'price', op: 'between', value: 3 }], expect: false },
      ],
      difficulty: 2,
      skills: ['pagination'],
      starter: 'export function matchesFilter(item, filter) {\n  // your code here\n}\n',
      solution: code`
        export function matchesFilter(item, filter) {
          const v = item[filter.field];
          switch (filter.op) {
            case 'eq': return v === filter.value;
            case 'ne': return v !== filter.value;
            case 'gt': return v > filter.value;
            case 'gte': return v >= filter.value;
            case 'lt': return v < filter.value;
            case 'lte': return v <= filter.value;
            case 'in': return Array.isArray(filter.value) && filter.value.includes(v);
            case 'contains': return typeof v === 'string' && v.includes(filter.value);
            default: return false;
          }
        }
      `,
      hints: ['A switch over op; read the item field once first.', 'Unknown ops return false — never throw from an evaluator.'],
      explanation:
        'One tiny interpreter handles every comparison the API offers, which keeps the set of allowed operations EXPLICIT — an op not in the switch simply matches nothing. The type guards on `in` and `contains` make hostile input (wrong value shapes) fail closed instead of throwing mid-request.',
    }),
    fnEx({
      slug: 'apply-filters',
      title: 'AND the filters together',
      prompt:
        'Export `applyFilters(items, filters)` returning the items matching ALL filter expressions (an empty filter list returns every item). Reuse the op semantics from `matchesFilter`.',
      fn: 'applyFilters',
      cases: [
        {
          args: [
            [{ id: 1, status: 'open', price: 10 }, { id: 2, status: 'open', price: 99 }, { id: 3, status: 'done', price: 5 }],
            [{ field: 'status', op: 'eq', value: 'open' }, { field: 'price', op: 'lte', value: 50 }],
          ],
          expect: [{ id: 1, status: 'open', price: 10 }],
        },
        {
          args: [[{ id: 1 }, { id: 2 }], []],
          expect: [{ id: 1 }, { id: 2 }],
        },
        {
          args: [[{ id: 1, price: 10 }], [{ field: 'price', op: 'gt', value: 100 }]],
          expect: [],
        },
      ],
      difficulty: 2,
      skills: ['pagination'],
      starter: 'export function applyFilters(items, filters) {\n  // your code here\n}\n',
      solution: code`
        function matchesFilter(item, filter) {
          const v = item[filter.field];
          switch (filter.op) {
            case 'eq': return v === filter.value;
            case 'ne': return v !== filter.value;
            case 'gt': return v > filter.value;
            case 'gte': return v >= filter.value;
            case 'lt': return v < filter.value;
            case 'lte': return v <= filter.value;
            case 'in': return Array.isArray(filter.value) && filter.value.includes(v);
            case 'contains': return typeof v === 'string' && v.includes(filter.value);
            default: return false;
          }
        }
        export function applyFilters(items, filters) {
          return items.filter((item) => filters.every((f) => matchesFilter(item, f)));
        }
      `,
      hints: ['filter + every: an item survives only if every expression matches.', 'every on an empty array is true — the no-filters case needs zero extra code.'],
      explanation:
        '`filters.every(...)` is AND semantics in one call, and its vacuous-truth behavior (empty list → `true`) means "no filters" naturally selects everything — a pleasant case of the math matching the API contract exactly. OR semantics, when an API offers them, would be `some` — the symmetry is worth remembering.',
    }),
    fnEx({
      slug: 'parse-filter-expr',
      title: 'Parse a filter expression',
      prompt: code`
        Export \`parseFilterExpr(expr)\` for the \`field:op:value\` grammar: \`'price:gte:10'\` → \`{ field: 'price', op: 'gte', value: 10 }\`.
        - Allowed ops: eq, ne, gt, gte, lt, lte, contains. Anything else (or fewer than 3 parts, or an empty field) → \`null\`.
        - The value is everything after the second colon (it may itself contain colons). Purely numeric values become numbers; others stay strings.
      `,
      fn: 'parseFilterExpr',
      cases: [
        { args: ['price:gte:10'], expect: { field: 'price', op: 'gte', value: 10 } },
        { args: ['status:eq:open'], expect: { field: 'status', op: 'eq', value: 'open' } },
        { args: ['name:contains:mug'], expect: { field: 'name', op: 'contains', value: 'mug' } },
        { args: ['note:eq:a:b'], expect: { field: 'note', op: 'eq', value: 'a:b' } },
        { args: ['price:between:1'], expect: null },
        { args: ['price'], expect: null },
      ],
      difficulty: 2,
      skills: ['pagination', 'request-validation'],
      starter: 'export function parseFilterExpr(expr) {\n  // your code here\n}\n',
      solution: code`
        const OPS = ['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'contains'];
        export function parseFilterExpr(expr) {
          const parts = String(expr).split(':');
          if (parts.length < 3) return null;
          const [field, op, ...rest] = parts;
          if (field === '' || !OPS.includes(op)) return null;
          const raw = rest.join(':');
          const num = Number(raw);
          const value = raw !== '' && !Number.isNaN(num) ? num : raw;
          return { field, op, value };
        }
      `,
      hints: [
        'Destructure split(":") as [field, op, ...rest] and rejoin rest — values may contain colons.',
        'Allowlist the op; reject everything else with null.',
        "Number(raw) is NaN for non-numeric strings — but guard the empty string, since Number('') is 0.",
      ],
      explanation:
        'The `...rest`/rejoin move is how you split on a delimiter "at most twice" — values like timestamps contain colons and must survive intact. The op allowlist turns the parser into a security boundary: no operation outside the documented seven can even be expressed. Numeric coercion at parse time is what makes `price:gte:10` compare as numbers downstream instead of string-comparing `\'9\' >= \'10\'`.',
    }),
    codeEx({
      slug: 'query-collection',
      title: 'Challenge: filter → sort → paginate',
      prompt: code`
        Export \`queryCollection(items, query)\` — the full list pipeline. \`query\` may contain:
        - \`filter\`: an array of \`field:op:value\` expressions (this lesson's grammar; assume they parse). ALL must match.
        - \`sort\`: a comma/minus sort string.
        - \`page\`, \`perPage\`: raw strings; default 1 / 20, perPage clamped to 100, invalid → defaults.

        Order of operations: **filter, then sort, then paginate.** Return \`{ data, meta: { page, perPage, total, totalPages } }\` where \`total\` counts the FILTERED items. Do not mutate \`items\`.
      `,
      difficulty: 3,
      skills: ['pagination', 'request-validation'],
      starter: 'export function queryCollection(items, query) {\n  // filter, then sort, then paginate\n}\n',
      solution: code`
        const OPS = ['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'contains'];
        function parseFilterExpr(expr) {
          const parts = String(expr).split(':');
          if (parts.length < 3) return null;
          const [field, op, ...rest] = parts;
          if (field === '' || !OPS.includes(op)) return null;
          const raw = rest.join(':');
          const num = Number(raw);
          const value = raw !== '' && !Number.isNaN(num) ? num : raw;
          return { field, op, value };
        }
        function matchesFilter(item, filter) {
          const v = item[filter.field];
          switch (filter.op) {
            case 'eq': return v === filter.value;
            case 'ne': return v !== filter.value;
            case 'gt': return v > filter.value;
            case 'gte': return v >= filter.value;
            case 'lt': return v < filter.value;
            case 'lte': return v <= filter.value;
            case 'contains': return typeof v === 'string' && v.includes(filter.value);
            default: return false;
          }
        }
        function parseSortParam(value) {
          if (typeof value !== 'string' || value === '') return [];
          return value
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .map((s) => (s.startsWith('-') ? { field: s.slice(1), dir: 'desc' } : { field: s, dir: 'asc' }));
        }
        export function queryCollection(items, query) {
          const filters = (query.filter ?? []).map(parseFilterExpr).filter(Boolean);
          let result = items.filter((item) => filters.every((f) => matchesFilter(item, f)));
          const fields = parseSortParam(query.sort);
          if (fields.length > 0) {
            result = [...result].sort((a, b) => {
              for (const { field, dir } of fields) {
                const av = a[field];
                const bv = b[field];
                if (av < bv) return dir === 'desc' ? 1 : -1;
                if (av > bv) return dir === 'desc' ? -1 : 1;
              }
              return 0;
            });
          }
          let page = Number.parseInt(query.page ?? '', 10);
          if (Number.isNaN(page) || page < 1) page = 1;
          let perPage = Number.parseInt(query.perPage ?? '', 10);
          if (Number.isNaN(perPage) || perPage < 1) perPage = 20;
          if (perPage > 100) perPage = 100;
          const total = result.length;
          const totalPages = total === 0 ? 0 : Math.ceil(total / perPage);
          const start = (page - 1) * perPage;
          return {
            data: result.slice(start, start + perPage),
            meta: { page, perPage, total, totalPages },
          };
        }
      `,
      tests: [
        {
          name: 'filters, sorts, and pages in the right order',
          code: "assert.equal(typeof mod.queryCollection, 'function', 'export queryCollection'); const PRODUCTS = [{ id: 1, name: 'alpha mug', price: 12 }, { id: 2, name: 'beta mug', price: 30 }, { id: 3, name: 'gamma shirt', price: 30 }, { id: 4, name: 'delta mug', price: 55 }, { id: 5, name: 'epsilon cap', price: 8 }, { id: 6, name: 'zeta mug', price: 21 }]; const r = mod.queryCollection(PRODUCTS, { filter: ['name:contains:mug', 'price:lte:30'], sort: '-price,name', page: '1', perPage: '2' }); assert.deepStrictEqual(r.data.map((p) => p.id), [2, 6]); assert.deepStrictEqual(r.meta, { page: 1, perPage: 2, total: 3, totalPages: 2 });",
        },
        {
          name: 'no query options returns everything with default meta',
          code: "const PRODUCTS = [{ id: 1, price: 12 }, { id: 2, price: 30 }, { id: 3, price: 8 }]; const r = mod.queryCollection(PRODUCTS, {}); assert.deepStrictEqual(r.data.map((p) => p.id), [1, 2, 3]); assert.deepStrictEqual(r.meta, { page: 1, perPage: 20, total: 3, totalPages: 1 });",
        },
        {
          name: 'sorting is stable and pages correctly',
          code: "const PRODUCTS = [{ id: 1, price: 12 }, { id: 2, price: 30 }, { id: 3, price: 30 }, { id: 4, price: 55 }, { id: 5, price: 8 }, { id: 6, price: 21 }]; const r = mod.queryCollection(PRODUCTS, { sort: 'price', page: '2', perPage: '3' }); assert.deepStrictEqual(r.data.map((p) => p.id), [2, 3, 4]);",
        },
        {
          name: 'total counts filtered items; empty result is honest',
          code: "const PRODUCTS = [{ id: 1, price: 12 }]; const r = mod.queryCollection(PRODUCTS, { filter: ['price:gt:100'] }); assert.deepStrictEqual(r.data, []); assert.deepStrictEqual(r.meta, { page: 1, perPage: 20, total: 0, totalPages: 0 });",
        },
        {
          name: 'does not mutate the input array',
          code: "const PRODUCTS = [{ id: 2, price: 9 }, { id: 1, price: 3 }]; mod.queryCollection(PRODUCTS, { sort: 'price' }); assert.deepStrictEqual(PRODUCTS.map((p) => p.id), [2, 1]);",
        },
      ],
      hints: [
        'Assemble the pieces you already built: parseFilterExpr + matchesFilter, parseSortParam + the comparator loop, then the paginate math.',
        'Order matters: filtering before sorting avoids sorting items you will discard; paginating last means meta.total reflects the filtered count.',
        'Copy before sort — the input array belongs to the caller.',
      ],
      explanation:
        'Filter → sort → paginate is THE canonical list-endpoint pipeline, and the order is forced by meaning: `total` must count what matched (filter first), and a page is only well-defined over a fully ordered result (sort before slice). Every piece was built and tested separately in this module; the challenge is recognizing that composition — plus the two safety habits (sanitize the numbers, never mutate the input) that separate endpoint code from notebook code.',
    }),
  ]
);

export default module_('pagination-filtering', 'Pagination, Filtering & Sorting', [
  offsetPaginationLesson,
  cursorPaginationLesson,
  sortingFilteringLesson,
]);
