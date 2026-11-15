import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_sdi.mjs';

const M = 'api-data-model';

// ---------- build-time references ----------
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const VERBS = ['create', 'get', 'update', 'delete', 'fetch', 'add', 'remove', 'list'];

function validateEndpointRef(e) {
  const problems = [];
  if (!METHODS.includes(e.method)) problems.push('bad method');
  if (!e.path.startsWith('/')) problems.push('path must start with /');
  for (const seg of e.path.split('/').filter(Boolean)) if (!seg.startsWith(':') && VERBS.includes(seg.toLowerCase())) problems.push('verb in path: ' + seg);
  if ((e.method === 'GET' || e.method === 'DELETE') && e.body !== undefined) problems.push(e.method + ' should not have a body');
  if (e.returnsList && !e.paginated) problems.push('list endpoint without pagination');
  return problems;
}

function parsePathRef(template, path) {
  const a = template.split('/').filter(Boolean);
  const b = path.split('/').filter(Boolean);
  if (a.length !== b.length) return null;
  const params = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) params[a[i].slice(1)] = b[i];
    else if (a[i] !== b[i]) return null;
  }
  return params;
}

const shape = (e) => e.method + ' /' + e.path.split('/').filter(Boolean).map((s) => (s.startsWith(':') ? ':' : s)).join('/');
function conflictsRef(endpoints) {
  const seen = new Map();
  for (const e of endpoints) seen.set(shape(e), (seen.get(shape(e)) ?? 0) + 1);
  return [...seen].filter(([, n]) => n > 1).map(([k]) => k).sort();
}

function apiLoadRef(endpoints, dau) {
  const rows = endpoints.map((e) => ({ key: e.method + ' ' + e.path, qps: Math.ceil((dau * e.callsPerUser) / 86400) }));
  rows.sort((x, y) => y.qps - x.qps || (x.key < y.key ? -1 : x.key > y.key ? 1 : 0));
  return { rows, total: rows.reduce((s, r) => s + r.qps, 0) };
}

function servesRef(index, where, orderBy) {
  const k = where.length;
  if (k > index.length) return false;
  const prefix = index.slice(0, k);
  if (!where.every((c) => prefix.includes(c))) return false;
  if (orderBy === undefined) return true;
  return index[k] === orderBy;
}
function uncoveredRef(table, patterns) {
  const all = [table.pk, ...table.indexes];
  return patterns.filter((p) => !all.some((ix) => servesRef(ix, p.where, p.orderBy))).map((p) => p.name);
}

const SIZES = { int: 4, bigint: 8, timestamp: 8, bool: 1, uuid: 16, double: 8 };
const colSize = (type) => (type.startsWith('text:') ? Number(type.slice(5)) : SIZES[type]);
function tableBytesRef(rows, columns, indexes) {
  const byName = Object.fromEntries(columns.map((c) => [c.name, colSize(c.type)]));
  const row = columns.reduce((s, c) => s + colSize(c.type), 0);
  const index = indexes.reduce((s, ix) => s + rows * (ix.reduce((a, col) => a + byName[col], 0) + 8), 0);
  return { data: rows * row, index, total: rows * row + index };
}

const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0);
function skewRef(values, partitions) {
  const counts = Array(partitions).fill(0);
  for (const v of values) counts[hash(v) % partitions]++;
  return Math.round((Math.max(...counts) / (values.length / partitions)) * 100) / 100;
}

const COMMENTS_TABLE = { name: 'comments', pk: ['id'], indexes: [['article_id', 'created_at'], ['author_id']] };
const COMMENT_PATTERNS = [
  { name: 'by-id', where: ['id'] },
  { name: 'article-newest', where: ['article_id'], orderBy: 'created_at' },
  { name: 'author-all', where: ['author_id'] },
  { name: 'author-newest', where: ['author_id'], orderBy: 'created_at' },
  { name: 'recent-global', where: [], orderBy: 'created_at' },
];

// ---------- Lesson 1: API sketch ----------

const apiSketch = lesson('api-sketch', 'Sketching the API', `
## Five minutes, a handful of endpoints

After estimates, you write the interface. It makes the design concrete: every box you draw later exists to serve one of these calls. Keep it short. Three to six endpoints that cover the in-scope features are enough, each with:

- **method and path**, using nouns (\`POST /bookings\`, not \`POST /createBooking\`)
- the **key request fields** and the **response shape**
- **pagination** for anything that returns a list (a cursor, not page numbers, for large or changing data)
- an **Idempotency-Key** header for creates that must not happen twice (payments, bookings, orders)

Writing the API as data has a bonus in this course: you can validate it with code. An endpoint spec looks like this:

\`\`\`js
const spec = { method: 'GET', path: '/events/:eventId/seats', returnsList: true, paginated: true };
\`\`\`

### Worked example: matching a path template

\`\`\`js
function parsePath(template, path) {
  const a = template.split('/').filter(Boolean);   // ['events', ':eventId', 'seats']
  const b = path.split('/').filter(Boolean);       // ['events', '42', 'seats']
  if (a.length !== b.length) return null;          // different depth, no match
  const params = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) params[a[i].slice(1)] = b[i];  // capture a parameter
    else if (a[i] !== b[i]) return null;                      // static parts must match
  }
  return params;                                   // { eventId: '42' }
}
\`\`\`

Line by line: both paths are split into segments, the depth must match, parameter segments capture values, and static segments must be identical. This is the core of every router, and the same idea lets you detect two endpoints that would collide.

### Common mistakes

- Verbs in paths (\`/getUser\`, \`/bookings/create\`). The HTTP method is the verb.
- A list endpoint with no pagination. It works in the demo and falls over at a million rows.
- No idempotency on money or inventory writes, so a client retry books two seats.
- Designing twenty endpoints. Cover the core flows and move on.
`, [
  quiz({
    slug: 'quiz-hold-seat',
    prompt: 'Which endpoint is the best sketch for "a user places a temporary hold on a seat"?',
    options: [
      '`POST /events/:eventId/holds` with body `{ seatId }` and an `Idempotency-Key` header, returning `201 { holdId, expiresAt }`',
      '`GET /holdSeat?seat=12`',
      '`POST /createHold` with body `{ eventId, seatId }`',
      '`PUT /seats` with the whole seat map in the body',
    ],
    answer: 0,
    hints: ['Noun paths, the right method, and safe retries.'],
    explanation: 'Creating a hold is a non-idempotent create, so it is a POST on a collection, and the idempotency key lets a client retry after a timeout without creating two holds. A GET must never change state, and verbs in the path repeat what the method already says.',
    skills: ['http-semantics', 'idempotency'],
  }),
  flashcard({
    slug: 'card-endpoint-checklist',
    front: 'What should each endpoint on your whiteboard show?',
    back: 'Method and noun path, the key request fields, the response shape, and where it matters: pagination for lists, an idempotency key for creates, and the main error cases.',
    explanation: 'This is enough for the interviewer to see the contract without spending the whole phase on field lists.',
  }),
  stepsEx({
    slug: 'worked-library-api',
    title: 'An API for a library reservation service',
    prompt: 'In-scope features: search the catalog, reserve a copy of a book, see and cancel your reservations. Sketch the API and predict each decision.',
    steps: [
      { text: 'Search first: `GET /books?query=dune&cursor=...` returning `{ items: [{ bookId, title, available }], nextCursor }`.',
        question: 'Why a cursor instead of `?page=7`?', options: ['Results change while you page and deep offsets are slow; a cursor stays stable and cheap', 'Cursors are shorter to type', 'Page numbers are not allowed in REST, so the API style guide requires cursors for every list'], answer: 0 },
      { text: 'A cursor encodes "after this item", so inserts do not shift pages and the database seeks instead of skipping rows. Now reserving: `POST /reservations { bookId }`.',
        question: 'The phone app times out and retries the reservation. How do you avoid two reservations?', options: ['Require an `Idempotency-Key` header and return the first result for a repeated key', 'Ask users not to tap twice', 'Use PUT for every request, since PUT is always safe to repeat whatever the server does'], answer: 0 },
      { text: 'The server stores the key with the result, so a retry returns the same `201 { reservationId, pickupBy }`. Listing your own: `GET /me/reservations?cursor=...`.',
        question: 'How should cancelling be expressed?', options: ['`DELETE /reservations/:reservationId`', '`POST /cancelReservation`', '`GET /reservations/:id?action=cancel&confirm=true`'], answer: 0 },
      { text: 'Final sketch:\n\n- `GET /books?query&cursor` -> `{ items, nextCursor }`\n- `POST /reservations { bookId }` + `Idempotency-Key` -> `201 { reservationId, pickupBy }`, `409` if no copy is available\n- `GET /me/reservations?cursor` -> `{ items, nextCursor }`\n- `DELETE /reservations/:reservationId` -> `204`\n\nFour endpoints, every list paginated, the only create made retry-safe, and the main error case (409) named.' },
    ],
    hints: ['Lists get cursors; creates get idempotency; the method is the verb.'],
    explanation: 'A compact API sketch is a set of small, defensible decisions. Naming the 409 for "no copy available" also previews the deep dive: how do you prevent two people reserving the last copy?',
    skills: ['http-semantics', 'pagination'],
  }),
  fnEx({
    slug: 'parse-path',
    title: 'Match a path template',
    prompt: 'Export `parsePath(template, path)`. Split both on `/` ignoring empty segments. If the segment counts differ, return `null`. Segments starting with `:` capture the matching path segment into a params object under the name without the colon; other segments must be equal or the result is `null`. Return the params object (empty when there are no parameters).',
    fn: 'parsePath',
    cases: [
      ['/events/:eventId/seats', '/events/42/seats'],
      ['/events/:eventId/seats/:seatId', '/events/42/seats/A7'],
      ['/events/:eventId', '/events/42/seats'],
      ['/events/:eventId/seats', '/venues/42/seats'],
      ['/health', '/health/'],
      ['/me/reservations', '/me/reservations'],
    ].map((args) => ({ args, expect: parsePathRef(...args) })),
    starter: S('parsePath(template, path)'),
    solution: code`
      export function parsePath(template, path) {
        const a = template.split('/').filter(Boolean);
        const b = path.split('/').filter(Boolean);
        if (a.length !== b.length) return null;
        const params = {};
        for (let i = 0; i < a.length; i++) {
          if (a[i].startsWith(':')) params[a[i].slice(1)] = b[i];
          else if (a[i] !== b[i]) return null;
        }
        return params;
      }
    `,
    hints: ['`filter(Boolean)` drops the empty strings from leading and trailing slashes.', 'Check the lengths before the loop.'],
    explanation: 'Template matching is how a sketch becomes a router. The depth check is what stops `/events/:eventId` from matching `/events/42/seats`, and ignoring empty segments makes trailing slashes harmless.',
    skills: ['http-semantics'],
  }),
  fnEx({
    slug: 'validate-endpoint',
    title: 'Lint one endpoint',
    prompt:
      `Export \`validateEndpoint(spec)\` returning an array of problem strings, in this order:\n\n` +
      `1. \`'bad method'\` if \`spec.method\` is not one of ${METHODS.join(', ')}\n` +
      `2. \`'path must start with /'\`\n` +
      `3. \`'verb in path: <segment>'\` for each non-parameter path segment whose lowercase form is one of ${VERBS.map((v) => '`' + v + '`').join(', ')} (keep the original spelling in the message)\n` +
      `4. \`'<METHOD> should not have a body'\` when the method is GET or DELETE and \`spec.body\` is not \`undefined\`\n` +
      `5. \`'list endpoint without pagination'\` when \`returnsList\` is truthy and \`paginated\` is not`,
    fn: 'validateEndpoint',
    cases: [
      { method: 'POST', path: '/bookings', body: { seatId: 's1' } },
      { method: 'GET', path: '/events/:id/seats', returnsList: true },
      { method: 'POST', path: '/bookings/Create', body: {} },
      { method: 'FETCH', path: 'users/get', returnsList: true, paginated: true },
      { method: 'DELETE', path: '/holds/:holdId', body: { reason: 'x' } },
      { method: 'GET', path: '/list/:get' },
    ].map((s) => ({ args: [s], expect: validateEndpointRef(s) })),
    starter: S('validateEndpoint(spec)'),
    solution: code`
      const METHODS = ${JSON.stringify(METHODS)};
      const VERBS = ${JSON.stringify(VERBS)};
      export function validateEndpoint(spec) {
        const problems = [];
        if (!METHODS.includes(spec.method)) problems.push('bad method');
        if (!spec.path.startsWith('/')) problems.push('path must start with /');
        for (const seg of spec.path.split('/').filter(Boolean)) {
          if (!seg.startsWith(':') && VERBS.includes(seg.toLowerCase())) problems.push('verb in path: ' + seg);
        }
        if ((spec.method === 'GET' || spec.method === 'DELETE') && spec.body !== undefined) problems.push(spec.method + ' should not have a body');
        if (spec.returnsList && !spec.paginated) problems.push('list endpoint without pagination');
        return problems;
      }
    `,
    hints: ['Run the checks in the listed order and push each message.', 'Parameter segments like `:get` are names, not verbs.'],
    explanation: 'These are the review comments an interviewer would make out loud, encoded as rules. Treating the API as data makes them checkable, and an empty array is a sketch you can defend.',
    skills: ['http-semantics', 'crud-validation'],
    reviewOf: ref(M, 'api-sketch', 'lint-api'),
  }),
  fnEx({
    slug: 'route-conflicts',
    title: 'Endpoints that collide',
    prompt: "Export `routeConflicts(endpoints)`. Two endpoints collide when they have the same method and the same **shape**: the path with every `:param` segment replaced by `:` (so `/events/:id` and `/events/:eventId` both become `/events/:`). Build the key `METHOD /shape` (segments joined with `/`, empty segments ignored) and return the keys that occur more than once, each listed once, sorted.",
    fn: 'routeConflicts',
    cases: [
      [[{ method: 'GET', path: '/events/:id' }, { method: 'GET', path: '/events/:eventId' }, { method: 'DELETE', path: '/events/:id' }]],
      [[{ method: 'GET', path: '/users/me' }, { method: 'GET', path: '/users/:id' }, { method: 'POST', path: '/users' }, { method: 'POST', path: '/users/' }, { method: 'GET', path: '/a/:x/b' }, { method: 'GET', path: '/a/:y/b' }, { method: 'GET', path: '/a/:z/b' }]],
      [[{ method: 'GET', path: '/x' }]],
    ].map((args) => ({ args, expect: conflictsRef(...args) })),
    starter: S('routeConflicts(endpoints)'),
    solution: code`
      export function routeConflicts(endpoints) {
        const counts = new Map();
        for (const e of endpoints) {
          const key = e.method + ' /' + e.path.split('/').filter(Boolean).map((s) => (s.startsWith(':') ? ':' : s)).join('/');
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        return [...counts].filter(([, n]) => n > 1).map(([key]) => key).sort();
      }
    `,
    hints: ['Parameter names do not matter for routing, only their positions.', 'Count keys in a Map, then keep those with a count above 1.'],
    explanation: 'Parameter names are documentation; a router only sees positions. `/users/me` and `/users/:id` do not collide by shape, but notice that a router must try the static one first, a detail worth one sentence in an interview.',
  }),
  fnEx({
    slug: 'api-load',
    title: 'Which endpoint is hot?',
    prompt: "Export `apiLoad(endpoints, dau)`. Each endpoint is `{ method, path, callsPerUser }` (calls per user per day). Return `{ rows, total }` where `rows` is `[{ key, qps }]` with `key = method + ' ' + path` and `qps = Math.ceil(dau * callsPerUser / 86400)`, sorted by `qps` descending, ties by `key` ascending; `total` is the sum of the `qps` values.",
    fn: 'apiLoad',
    cases: [
      [[{ method: 'GET', path: '/books', callsPerUser: 12 }, { method: 'POST', path: '/reservations', callsPerUser: 0.2 }, { method: 'GET', path: '/me/reservations', callsPerUser: 3 }, { method: 'DELETE', path: '/reservations/:id', callsPerUser: 0.05 }], 1_000_000],
      [[{ method: 'POST', path: '/b', callsPerUser: 1 }, { method: 'GET', path: '/a', callsPerUser: 1 }], 86400],
    ].map((args) => ({ args, expect: apiLoadRef(...args) })),
    starter: S('apiLoad(endpoints, dau)'),
    solution: code`
      export function apiLoad(endpoints, dau) {
        const rows = endpoints.map((e) => ({ key: e.method + ' ' + e.path, qps: Math.ceil((dau * e.callsPerUser) / 86400) }));
        rows.sort((x, y) => y.qps - x.qps || (x.key < y.key ? -1 : x.key > y.key ? 1 : 0));
        return { rows, total: rows.reduce((s, r) => s + r.qps, 0) };
      }
    `,
    hints: ['Compute the rows first, then sort with a two-level comparator.'],
    explanation: 'Putting a rate next to each endpoint shows where the design effort goes. Search at 139 QPS dwarfs reservations at 3 QPS, so the read path gets the cache and the search index, while reservations get correctness work.',
    skills: ['capacity-estimation'],
  }),
  codeEx({
    slug: 'mini-router',
    title: 'A router from the sketch',
    prompt:
      'Export `createRouter(endpoints)` where each endpoint is `{ name, method, path }` with `:param` segments. Return `{ match(method, path) }`:\n\n' +
      '- If an endpoint matches the method and path, return `{ name, params }`. When several match, prefer the one with the **most static segments** (so `/users/me` beats `/users/:id`); otherwise the first one listed.\n' +
      '- If some endpoint matches the path but none matches the method, return `{ error: 405, allow: [...] }` listing those endpoints\' methods in the order they were listed.\n' +
      '- Otherwise return `{ error: 404 }`.',
    starter: S('createRouter(endpoints)'),
    solution: code`
      function parsePath(template, path) {
        const a = template.split('/').filter(Boolean);
        const b = path.split('/').filter(Boolean);
        if (a.length !== b.length) return null;
        const params = {};
        for (let i = 0; i < a.length; i++) {
          if (a[i].startsWith(':')) params[a[i].slice(1)] = b[i];
          else if (a[i] !== b[i]) return null;
        }
        return params;
      }
      const staticCount = (p) => p.split('/').filter((s) => s && !s.startsWith(':')).length;

      export function createRouter(endpoints) {
        return {
          match(method, path) {
            const byPath = endpoints.filter((e) => parsePath(e.path, path) !== null);
            if (!byPath.length) return { error: 404 };
            const hits = byPath.filter((e) => e.method === method);
            if (!hits.length) return { error: 405, allow: byPath.map((e) => e.method) };
            let best = hits[0];
            for (const e of hits) if (staticCount(e.path) > staticCount(best.path)) best = e;
            return { name: best.name, params: parsePath(best.path, path) };
          },
        };
      }
    `,
    tests: [
      t('matches and extracts params', `${has('createRouter')}
        const r = mod.createRouter([{ name: 'listSeats', method: 'GET', path: '/events/:eventId/seats' }, { name: 'hold', method: 'POST', path: '/events/:eventId/holds' }]);
        assert.deepStrictEqual(r.match('GET', '/events/9/seats'), { name: 'listSeats', params: { eventId: '9' } });
        assert.deepStrictEqual(r.match('POST', '/events/9/holds'), { name: 'hold', params: { eventId: '9' } });`),
      t('static beats param', `${has('createRouter')}
        const r = mod.createRouter([{ name: 'user', method: 'GET', path: '/users/:id' }, { name: 'me', method: 'GET', path: '/users/me' }]);
        assert.deepStrictEqual(r.match('GET', '/users/me'), { name: 'me', params: {} });
        assert.deepStrictEqual(r.match('GET', '/users/7'), { name: 'user', params: { id: '7' } });`),
      t('405 and 404', `${has('createRouter')}
        const r = mod.createRouter([{ name: 'get', method: 'GET', path: '/holds/:id' }, { name: 'del', method: 'DELETE', path: '/holds/:id' }]);
        assert.deepStrictEqual(r.match('PATCH', '/holds/1'), { error: 405, allow: ['GET', 'DELETE'] });
        assert.deepStrictEqual(r.match('GET', '/nope'), { error: 404 });`),
    ],
    hints: ['First find endpoints whose path matches, ignoring the method.', 'Among method matches, count static segments to break ties.'],
    explanation: 'Turning the whiteboard API into a working router proves the sketch is consistent. The 405 versus 404 split is real HTTP semantics: the resource exists, just not with that method, and the `Allow` list tells the client what would work.',
    skills: ['http-semantics'],
  }),
  parsonsEx({
    slug: 'parsons-parse-path',
    title: 'The template matcher',
    prompt: 'Arrange the lines into the loop that compares template segments `a` with path segments `b` and fills `params`.',
    lines: [
      'for (let i = 0; i < a.length; i++) {',
      "  if (a[i].startsWith(':')) {",
      '    params[a[i].slice(1)] = b[i];',
      '  } else if (a[i] !== b[i]) {',
      '    return null;',
      '  }',
      '}',
    ],
    distractors: ['    params[a[i]] = b[i];'],
    hints: ['A parameter name is the segment without its leading colon.'],
    explanation: 'Each template segment is either a parameter (captured) or a literal (compared). The distractor stores the value under `":eventId"` instead of `"eventId"`, so handlers looking up `params.eventId` would get `undefined`.',
  }),
  spotEx({
    slug: 'spot-path-depth',
    title: 'A route that matches too much',
    prompt: '`parsePath("/events/:id", "/events/42/seats")` returns `{ id: "42" }` instead of `null`, so a seat-listing request is routed to the event handler. Click the buggy line.',
    code: code`
      function parsePath(template, path) {
        const a = template.split('/').filter(Boolean);
        const b = path.split('/').filter(Boolean);
        if (a.length > b.length) return null;
        const params = {};
        for (let i = 0; i < a.length; i++) {
          if (a[i].startsWith(':')) params[a[i].slice(1)] = b[i];
          else if (a[i] !== b[i]) return null;
        }
        return params;
      }`,
    bugLines: [4],
    hints: ['What happens when the path has more segments than the template?'],
    explanation: 'Line 4 only rejects paths that are shorter than the template. A longer path passes, and the loop never looks at its extra segments. The check must be `!==` so both lengths match exactly.',
    skills: ['debugging', 'http-semantics'],
  }),
  matchEx({
    slug: 'match-operation-endpoint',
    title: 'Operation to endpoint',
    prompt: 'Match each operation with the endpoint that expresses it best.',
    pairs: [
      ['Charge a card exactly once', 'POST /payments with an Idempotency-Key'],
      ['Read one ride by id', 'GET /rides/:rideId'],
      ['Page through a feed', 'GET /feed?cursor=abc&limit=20'],
      ['Change a profile display name', 'PATCH /me { displayName }'],
      ['Replace a whole seat map', 'PUT /venues/:venueId/seat-map'],
      ['Cancel a hold', 'DELETE /holds/:holdId'],
    ],
    hints: ['PATCH changes part, PUT replaces the whole thing.'],
    explanation: 'Each method carries meaning: GET is safe, PUT and DELETE are idempotent, PATCH is a partial update, and POST creates. Idempotency keys make the one unsafe create retryable.',
  }),
  fillEx({
    slug: 'fill-booking-contract',
    title: 'A booking contract',
    prompt: 'Complete the endpoint sketch with the method, the retry-safety header, and the status codes.',
    template: '___ /bookings\nheaders: ___: 7f3c9a\nbody: { holdId }\n-> ___ Created { bookingId }\n-> ___ Conflict when the hold has expired',
    blanks: [['POST'], ['Idempotency-Key', 'idempotency-key'], ['201'], ['409']],
    hints: ['A create, a retry header, then success and conflict codes.'],
    explanation: 'Creating a booking is a POST answered with 201 Created. The Idempotency-Key makes retries safe, and 409 Conflict tells the client the hold is no longer valid, which is different from a malformed request (400).',
    skills: ['http-semantics', 'idempotency'],
  }),
  codeEx({
    slug: 'lint-api',
    title: 'Challenge: lint a whole API sketch',
    difficulty: 3,
    prompt:
      'Export `lintApi(endpoints, required)`. Each endpoint is a spec like in `validateEndpoint`; `required` is a list of keys like `\'GET /events/:\'` (method plus shape) that the API must cover.\n\n' +
      'Return `{ problems, conflicts, missing, ok }`:\n' +
      '- `problems`: for each endpoint in order, each `validateEndpoint` problem as `{ key, problem }` where `key = method + \' \' + path`\n' +
      '- `conflicts`: shape keys that occur more than once, sorted (as in `routeConflicts`)\n' +
      '- `missing`: the `required` keys whose shape no endpoint has, in `required` order\n' +
      '- `ok`: `true` when all three lists are empty\n\n' +
      `Rules for problems: method in ${METHODS.join('/')}; path starts with \`/\`; no static segment equal (case-insensitively) to ${VERBS.join(', ')}; no \`body\` on GET/DELETE; \`returnsList\` requires \`paginated\`.`,
    starter: S('lintApi(endpoints, required)'),
    solution: code`
      const METHODS = ${JSON.stringify(METHODS)};
      const VERBS = ${JSON.stringify(VERBS)};
      function validate(spec) {
        const out = [];
        if (!METHODS.includes(spec.method)) out.push('bad method');
        if (!spec.path.startsWith('/')) out.push('path must start with /');
        for (const seg of spec.path.split('/').filter(Boolean)) if (!seg.startsWith(':') && VERBS.includes(seg.toLowerCase())) out.push('verb in path: ' + seg);
        if ((spec.method === 'GET' || spec.method === 'DELETE') && spec.body !== undefined) out.push(spec.method + ' should not have a body');
        if (spec.returnsList && !spec.paginated) out.push('list endpoint without pagination');
        return out;
      }
      const shapeKey = (e) => e.method + ' /' + e.path.split('/').filter(Boolean).map((s) => (s.startsWith(':') ? ':' : s)).join('/');

      export function lintApi(endpoints, required) {
        const problems = endpoints.flatMap((e) => validate(e).map((problem) => ({ key: e.method + ' ' + e.path, problem })));
        const counts = new Map();
        for (const e of endpoints) counts.set(shapeKey(e), (counts.get(shapeKey(e)) ?? 0) + 1);
        const conflicts = [...counts].filter(([, n]) => n > 1).map(([k]) => k).sort();
        const missing = required.filter((k) => !counts.has(k));
        return { problems, conflicts, missing, ok: !problems.length && !conflicts.length && !missing.length };
      }
    `,
    tests: [
      t('a clean sketch passes', `${has('lintApi')}
        const api = [
          { method: 'GET', path: '/events/:eventId', },
          { method: 'GET', path: '/events/:eventId/seats', returnsList: true, paginated: true },
          { method: 'POST', path: '/events/:eventId/holds', body: { seatId: 'x' } },
          { method: 'POST', path: '/bookings', body: { holdId: 'h' } },
        ];
        assert.deepStrictEqual(mod.lintApi(api, ['GET /events/:', 'POST /bookings']), { problems: [], conflicts: [], missing: [], ok: true });`),
      t('reports problems, conflicts and gaps', `${has('lintApi')}
        const api = [
          { method: 'GET', path: '/events/:id' },
          { method: 'GET', path: '/events/:eventId', body: {} },
          { method: 'POST', path: '/bookings/create', body: {} },
          { method: 'GET', path: '/me/bookings', returnsList: true },
        ];
        assert.deepStrictEqual(mod.lintApi(api, ['GET /events/:', 'DELETE /holds/:', 'POST /bookings']), {
          problems: [
            { key: 'GET /events/:eventId', problem: 'GET should not have a body' },
            { key: 'POST /bookings/create', problem: 'verb in path: create' },
            { key: 'GET /me/bookings', problem: 'list endpoint without pagination' },
          ],
          conflicts: ['GET /events/:'],
          missing: ['DELETE /holds/:', 'POST /bookings'],
          ok: false });`),
      { name: "body on DELETE, case-insensitive verbs, bad methods and paths", code: "assert.equal(typeof mod.lintApi, 'function', 'export a function named lintApi');\nconst api = [{ method: 'DELETE', path: '/holds/:id', body: {} }, { method: 'PATCH', path: '/Users/:id/Update' }, { method: 'FETCH', path: 'items' }, { method: 'GET', path: '/events', returnsList: true, paginated: true }];\nassert.deepStrictEqual(mod.lintApi(api, ['DELETE /holds/:', 'GET /events']), {\n  problems: [\n    { key: 'DELETE /holds/:id', problem: 'DELETE should not have a body' },\n    { key: 'PATCH /Users/:id/Update', problem: 'verb in path: Update' },\n    { key: 'FETCH items', problem: 'bad method' },\n    { key: 'FETCH items', problem: 'path must start with /' },\n  ],\n  conflicts: [], missing: [], ok: false,\n});\nassert.deepStrictEqual(mod.lintApi([{ method: 'GET', path: '/events', returnsList: true, paginated: true }], []), { problems: [], conflicts: [], missing: [], ok: true });" },
    ],
    hints: ['Reuse your single-endpoint validator and flatten its results.', 'One Map of shape counts gives you both conflicts and coverage.', '`POST /bookings/create` has shape `POST /bookings/create`, so it does not cover `POST /bookings`.'],
    explanation: 'A whole-API lint mirrors what a reviewer does with your sketch: per-endpoint issues, ambiguous routes, and flows you promised in requirements but never exposed. The coverage check ties the API back to the functional requirements, which is the link interviewers look for.',
    skills: ['http-semantics', 'crud-validation'],
  }),
]);

// ---------- Lesson 2: data model sketch ----------

const dataModel = lesson('data-model-sketch', 'Sketching the data model', `
## Start from access patterns

A schema in an interview is not a list of every column. It is the **entities**, their **keys**, and the **indexes that serve the access patterns** your API needs. So write the patterns first, straight from the endpoints:

- "comments on an article, newest first" -> \`WHERE article_id = ? ORDER BY created_at DESC\`
- "all comments by a user" -> \`WHERE author_id = ?\`

Then pick keys and indexes so each pattern is a seek, not a scan.

**The leftmost-prefix rule.** A composite index on \`(article_id, created_at)\` is sorted by \`article_id\` first and \`created_at\` within it. It serves equality on \`article_id\`, and equality on \`article_id\` plus ordering by \`created_at\`. It does **not** serve "all comments ordered by \`created_at\`", because \`created_at\` is only sorted inside each article.

### Worked example: does an index serve a pattern?

\`\`\`js
function serves(index, where, orderBy) {
  const k = where.length;
  if (k > index.length) return false;
  const prefix = index.slice(0, k);                  // the first k index columns
  if (!where.every((c) => prefix.includes(c))) return false;
  if (orderBy === undefined) return true;
  return index[k] === orderBy;                       // next column gives the order
}
serves(['article_id', 'created_at'], ['article_id'], 'created_at');  // true
serves(['article_id', 'created_at'], [], 'created_at');              // false
\`\`\`

Line by line: the equality columns must be exactly the first \`k\` index columns (in any order, since equality does not care), and an ordering column must come right after them.

**Partition keys** follow the same thinking at cluster scale: choose a key with many distinct values that almost every query includes, so a query hits one partition and load spreads evenly. Partitioning tickets by \`country\` concentrates a big market on one node; partitioning by \`event_id\` spreads it, until one event goes viral.

### Common mistakes

- Designing tables before listing access patterns.
- An index per column instead of one composite index in the right order.
- Ignoring index cost: every index takes space and slows every write.
- A low-cardinality partition key (country, status) that creates hot partitions.
`, [
  quiz({
    slug: 'quiz-index-order',
    prompt: 'The hot query is `SELECT * FROM comments WHERE article_id = ? ORDER BY created_at DESC LIMIT 20`. Which index serves it best?',
    options: ['`(article_id, created_at)`', '`(created_at, article_id)`', 'Two separate indexes on `article_id` and `created_at`', '`(created_at)` alone'],
    answer: 0,
    hints: ['Equality columns come first, then the ordering column.'],
    explanation: 'With `(article_id, created_at)` the database seeks to the article and reads its comments already in time order, stopping after 20. Leading with `created_at` would scan comments of every article. Two single-column indexes cannot give both the filter and the order in one seek.',
    skills: ['schema-design'],
  }),
  flashcard({
    slug: 'card-leftmost-prefix',
    front: 'An index is on `(a, b, c)`. Which filters can it serve with a seek?',
    back: 'Equality on `a`; on `a` and `b`; on `a`, `b`, and `c`. It can also order by `b` after equality on `a`. It cannot serve a filter on `b` or `c` alone.',
    explanation: 'The index is sorted by `a` first. Without `a`, the rows for any `b` are scattered across the whole index.',
  }),
  stepsEx({
    slug: 'worked-comments-model',
    title: 'Modeling a comments service',
    prompt: 'Endpoints: `GET /articles/:id/comments?cursor` (newest first), `GET /users/:id/comments?cursor`, `POST /articles/:id/comments`. Model the data and predict each choice.',
    steps: [
      { text: 'Access patterns from the endpoints: (1) comments by article, newest first; (2) comments by author, newest first; (3) insert a comment. Entity: `comments(id, article_id, author_id, body, created_at)`.',
        question: 'What should the primary key be?', options: ['A unique `id` (for example a time-sortable id)', '`article_id`', '`created_at`'], answer: 0 },
      { text: 'A unique, time-sortable id identifies each comment and doubles as a tie-breaker for cursors. Two comments can share `article_id` or `created_at`, so neither can be the key.',
        question: 'Which index serves pattern (1)?', options: ['`(article_id, created_at, id)`', '`(created_at, article_id)`', '`(body)`'], answer: 0 },
      { text: 'Equality on `article_id`, then order by `created_at`, with `id` as a tie-breaker so the cursor `(created_at, id)` is unique. Pattern (2) gets `(author_id, created_at, id)` the same way.',
        question: 'At 100M comments a day, what is a sensible partition key?', options: ['`article_id`, so pattern (1) hits one partition', '`created_at`, so each day of comments is one partition', 'The comment `body`'], answer: 0 },
      { text: 'Partitioning by `article_id` keeps the hot read on one partition. Pattern (2) then spans partitions, so it is served by a separate per-author index table (or accepted as a scatter-gather because it is rarer). Partitioning by time would put all of today\'s writes on one hot partition. Say that trade-off out loud.' },
    ],
    hints: ['Patterns, key, indexes, partitioning: in that order.'],
    explanation: 'Every choice traces back to an access pattern. The partition key serves the hottest pattern, and the second pattern gets a deliberate workaround. Naming that trade-off is worth more than a perfect column list.',
    skills: ['schema-design', 'partitioning'],
  }),
  fnEx({
    slug: 'index-serves',
    title: 'Does this index serve the query?',
    prompt: 'Export `indexServes(index, where, orderBy)`. `index` is an array of column names, `where` is an array of equality columns, and `orderBy` is a column name or `undefined`. Return true when the `where` columns are exactly the first `where.length` index columns (in any order) and, if `orderBy` is given, it is the index column right after them.',
    fn: 'indexServes',
    cases: [
      [['article_id', 'created_at'], ['article_id'], 'created_at'],
      [['article_id', 'created_at'], [], 'created_at'],
      [['article_id', 'created_at'], ['created_at'], undefined],
      [['tenant_id', 'status', 'created_at'], ['status', 'tenant_id'], 'created_at'],
      [['tenant_id', 'status', 'created_at'], ['tenant_id'], 'created_at'],
      [['created_at'], [], 'created_at'],
      [['a'], ['a', 'b'], undefined],
    ].map((args) => ({ args: args[2] === undefined ? args.slice(0, 2) : args, expect: servesRef(...args) })),
    starter: S('indexServes(index, where, orderBy)'),
    solution: code`
      export function indexServes(index, where, orderBy) {
        const k = where.length;
        if (k > index.length) return false;
        const prefix = index.slice(0, k);
        if (!where.every((c) => prefix.includes(c))) return false;
        if (orderBy === undefined) return true;
        return index[k] === orderBy;
      }
    `,
    hints: ['Compare the `where` set with the index prefix of the same length.', 'The ordering column must be at position `where.length`.'],
    explanation: 'This is the leftmost-prefix rule as code. `(tenant_id, status, created_at)` serves "tenant and status, newest first", but not "tenant, newest first", because `status` sits between them and splits the order.',
    skills: ['schema-design'],
  }),
  fnEx({
    slug: 'uncovered-patterns',
    title: 'Which patterns scan?',
    prompt: 'Export `uncoveredPatterns(table, patterns)`. `table` is `{ name, pk, indexes }` where `pk` and each index are column arrays (the primary key counts as an index). Each pattern is `{ name, where, orderBy? }`. Return the names of patterns that no index serves (leftmost-prefix rule as in `indexServes`), in pattern order.',
    fn: 'uncoveredPatterns',
    cases: [
      [COMMENTS_TABLE, COMMENT_PATTERNS],
      [{ name: 'rides', pk: ['ride_id'], indexes: [['rider_id', 'requested_at'], ['driver_id', 'requested_at']] }, [{ name: 'rider-history', where: ['rider_id'], orderBy: 'requested_at' }, { name: 'driver-history', where: ['driver_id'], orderBy: 'requested_at' }, { name: 'by-city', where: ['city'] }]],
      [{"name":"orders","pk":["tenant_id","id"],"indexes":[["status","created_at"]]},[{"name":"by-tenant","where":["tenant_id"]},{"name":"by-id-only","where":["id"]},{"name":"status-newest","where":["status"],"orderBy":"created_at"},{"name":"by-created","where":["created_at"]}]],
    ].map((args) => ({ args, expect: uncoveredRef(...args) })),
    starter: S('uncoveredPatterns(table, patterns)'),
    solution: code`
      function serves(index, where, orderBy) {
        const k = where.length;
        if (k > index.length) return false;
        if (!where.every((c) => index.slice(0, k).includes(c))) return false;
        return orderBy === undefined || index[k] === orderBy;
      }
      export function uncoveredPatterns(table, patterns) {
        const all = [table.pk, ...table.indexes];
        return patterns.filter((p) => !all.some((ix) => serves(ix, p.where, p.orderBy))).map((p) => p.name);
      }
    `,
    hints: ['Treat the primary key as one more index.', 'A pattern is covered if **some** index serves it.'],
    explanation: 'Listing uncovered patterns is the check to run before you finish the data-model phase. Each one is either a missing index or a pattern you should explicitly accept as a rare scan or move to another store (like a search index).',
    skills: ['schema-design'],
    reviewOf: ref(M, 'data-model-sketch', 'review-schema'),
  }),
  fnEx({
    slug: 'table-bytes',
    title: 'Table and index size',
    prompt: "Export `tableBytes(rows, columns, indexes)`. Column sizes by `type`: `int` 4, `bigint` 8, `timestamp` 8, `bool` 1, `uuid` 16, `double` 8, and `text:N` is N bytes. `data = rows * rowSize`. Each index costs `rows * (sum of its column sizes + 8)` (8 bytes for the row pointer). Return `{ data, index, total }`.",
    fn: 'tableBytes',
    cases: [
      [1_000_000, [{ name: 'id', type: 'bigint' }, { name: 'article_id', type: 'bigint' }, { name: 'author_id', type: 'bigint' }, { name: 'body', type: 'text:300' }, { name: 'created_at', type: 'timestamp' }], [['article_id', 'created_at'], ['author_id']]],
      [36_500_000_000, [{ name: 'driver_id', type: 'uuid' }, { name: 'lat', type: 'double' }, { name: 'lng', type: 'double' }, { name: 'at', type: 'timestamp' }], [['driver_id', 'at']]],
      [10, [{ name: 'ok', type: 'bool' }], []],
    ].map((args) => ({ args, expect: tableBytesRef(...args) })),
    starter: S('tableBytes(rows, columns, indexes)'),
    solution: code`
      const SIZES = { int: 4, bigint: 8, timestamp: 8, bool: 1, uuid: 16, double: 8 };
      const size = (type) => (type.startsWith('text:') ? Number(type.slice(5)) : SIZES[type]);
      export function tableBytes(rows, columns, indexes) {
        const byName = Object.fromEntries(columns.map((c) => [c.name, size(c.type)]));
        const rowSize = columns.reduce((s, c) => s + size(c.type), 0);
        const index = indexes.reduce((s, ix) => s + rows * (ix.reduce((a, col) => a + byName[col], 0) + 8), 0);
        return { data: rows * rowSize, index, total: rows * rowSize + index };
      }
    `,
    hints: ['Build a name-to-size map once so index columns can be looked up.'],
    explanation: 'A year of driver locations (36.5B rows of 40 bytes) is about 1.5 TB of data plus about 1.2 TB of index. Indexes are not free: here they nearly double the footprint, which is an argument for keeping only recent locations hot and archiving the rest.',
    skills: ['capacity-estimation', 'schema-design'],
  }),
  fnEx({
    slug: 'partition-skew',
    title: 'Measure partition skew',
    prompt: 'Export `partitionSkew(values, partitions)`. Hash each value with `h = (h * 31 + charCode) >>> 0` over its characters, starting from 0, and count values per partition `h % partitions`. Return the busiest partition\'s count divided by the average count (`values.length / partitions`), rounded to two decimals.',
    fn: 'partitionSkew',
    cases: [
      [['us', 'us', 'us', 'us', 'us', 'us', 'de', 'fr', 'us', 'us', 'jp', 'us'], 4],
      [Array.from({ length: 40 }, (_, i) => 'user-' + i), 4],
      [['a', 'b', 'c', 'd'], 4],
    ].map((args) => ({ args, expect: skewRef(...args) })),
    starter: S('partitionSkew(values, partitions)'),
    solution: code`
      export function partitionSkew(values, partitions) {
        const counts = Array(partitions).fill(0);
        for (const v of values) {
          let h = 0;
          for (const ch of v) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
          counts[h % partitions]++;
        }
        const avg = values.length / partitions;
        return Math.round((Math.max(...counts) / avg) * 100) / 100;
      }
    `,
    hints: ['`>>> 0` keeps the hash an unsigned 32-bit integer.', 'A skew of 1.0 is perfectly even; 4.0 on 4 partitions means everything landed on one.'],
    explanation: 'Partitioning by country puts most rows on one partition (a skew of 3.33 here), while partitioning by user id comes out perfectly even (1.0). Measuring skew turns "hot partition" from a buzzword into a number.',
    skills: ['partitioning'],
  }),
  outputEx({
    slug: 'output-prefix',
    title: 'Which queries can seek?',
    code: code`
      const index = ['tenant_id', 'status', 'created_at'];
      const queries = [['tenant_id'], ['status'], ['tenant_id', 'status'], ['status', 'tenant_id'], ['created_at']];
      for (const q of queries) {
        const prefix = index.slice(0, q.length);
        console.log(q.join('+'), q.every((c) => prefix.includes(c)) ? 'seek' : 'scan');
      }`,
    hints: ['Equality columns must be the first columns of the index, in any order.'],
    explanation: '`tenant_id` alone, and `tenant_id` with `status` in either order, use the leading columns, so they seek. `status` alone and `created_at` alone skip the leading `tenant_id` column, so they scan.',
  }),
  parsonsEx({
    slug: 'parsons-serves',
    title: 'The leftmost-prefix check',
    prompt: 'Arrange the lines into `serves(index, where, orderBy)`.',
    lines: [
      'function serves(index, where, orderBy) {',
      '  const k = where.length;',
      '  if (k > index.length) return false;',
      '  const prefix = index.slice(0, k);',
      '  if (!where.every((c) => prefix.includes(c))) return false;',
      '  return orderBy === undefined || index[k] === orderBy;',
      '}',
    ],
    distractors: ['  if (!where.every((c) => index.includes(c))) return false;'],
    hints: ['The where columns must be at the front of the index, not just somewhere in it.'],
    explanation: 'The prefix of the same length as `where` is compared as a set, then the next column must provide the order. The distractor checks membership anywhere in the index, which would wrongly accept `WHERE status = ?` on `(tenant_id, status)`.',
  }),
  spotEx({
    slug: 'spot-orderby-position',
    title: 'Ordering from the wrong column',
    prompt: 'For index `(article_id, created_at)`, `serves(index, ["article_id"], "created_at")` returns `false`, so the review wrongly asks for a new index. Click the buggy line.',
    code: code`
      function serves(index, where, orderBy) {
        const k = where.length;
        if (k > index.length) return false;
        const prefix = index.slice(0, k);
        if (!where.every((c) => prefix.includes(c))) return false;
        if (orderBy === undefined) return true;
        return index[k + 1] === orderBy;
      }`,
    bugLines: [7],
    hints: ['With one equality column, which position holds the next column?'],
    explanation: 'Positions are zero-based: after `k` equality columns, the next column is `index[k]`. Line 7 looks one further, at `index[2]`, which does not exist here. The off-by-one makes every correct ordering index look useless.',
    skills: ['debugging', 'schema-design'],
  }),
  matchEx({
    slug: 'match-pattern-key',
    title: 'Pattern to key choice',
    prompt: 'Match each access pattern with the key or index that serves it.',
    pairs: [
      ['Messages in a chat, newest first', 'Index (chat_id, sent_at)'],
      ['Look up a short link by its code', 'Primary key on code'],
      ['A tenant\'s open tickets by age', 'Index (tenant_id, status, created_at)'],
      ['All rides for a rider this month', 'Index (rider_id, requested_at)'],
      ['Spread metric writes across nodes', 'Partition by hash of series id'],
    ],
    hints: ['Equality columns first, ordering column last.'],
    explanation: 'Each index leads with the columns compared by equality and ends with the column used for ordering or range. Partitioning by a hashed high-cardinality id is what spreads write load.',
    skills: ['schema-design', 'partitioning'],
  }),
  codeEx({
    slug: 'review-schema',
    title: 'Challenge: review a schema against its patterns',
    difficulty: 3,
    prompt:
      'Export `reviewSchema(tables, patterns)`. `tables` is `[{ name, columns, pk, indexes }]` (`columns` is an array of names; `pk` and each index are arrays of names). Each pattern is `{ name, table, where, orderBy? }`.\n\n' +
      'Return `{ missingColumns, unserved, suggestions, unusedIndexes }`:\n' +
      '- `missingColumns`: `\'<pattern>: <column>\'` for each `where`/`orderBy` column not in its table\'s `columns`, or `\'<pattern>: no table <table>\'` if the table does not exist (then skip that pattern for the other checks)\n' +
      '- `unserved`: names of remaining patterns no index or pk serves (leftmost-prefix rule)\n' +
      '- `suggestions`: for each unserved pattern, `\'<table>(<cols>)\'` where cols are its `where` columns in the given order followed by `orderBy` if present, joined with `,`. Skip duplicates.\n' +
      '- `unusedIndexes`: `\'<table>(<cols>)\'` for each secondary index (not the pk) that serves no pattern on its table, in table then index order.\n\n' +
      'Patterns with a missing column are still checked for being served.',
    starter: S('reviewSchema(tables, patterns)'),
    solution: code`
      function serves(index, where, orderBy) {
        const k = where.length;
        if (k > index.length) return false;
        if (!where.every((c) => index.slice(0, k).includes(c))) return false;
        return orderBy === undefined || index[k] === orderBy;
      }

      export function reviewSchema(tables, patterns) {
        const byName = new Map(tables.map((tb) => [tb.name, tb]));
        const missingColumns = [], unserved = [], suggestions = [];
        const used = new Set();
        for (const p of patterns) {
          const tb = byName.get(p.table);
          if (!tb) { missingColumns.push(p.name + ': no table ' + p.table); continue; }
          const cols = p.orderBy === undefined ? p.where : [...p.where, p.orderBy];
          for (const c of cols) if (!tb.columns.includes(c)) missingColumns.push(p.name + ': ' + c);
          let served = serves(tb.pk, p.where, p.orderBy);
          tb.indexes.forEach((ix, i) => {
            if (serves(ix, p.where, p.orderBy)) { served = true; used.add(tb.name + '#' + i); }
          });
          if (!served) {
            unserved.push(p.name);
            const s = tb.name + '(' + cols.join(',') + ')';
            if (!suggestions.includes(s)) suggestions.push(s);
          }
        }
        const unusedIndexes = [];
        for (const tb of tables) tb.indexes.forEach((ix, i) => { if (!used.has(tb.name + '#' + i)) unusedIndexes.push(tb.name + '(' + ix.join(',') + ')'); });
        return { missingColumns, unserved, suggestions, unusedIndexes };
      }
    `,
    tests: [
      t('finds gaps, suggestions and dead indexes', `${has('reviewSchema')}
        const tables = [
          { name: 'rides', columns: ['ride_id', 'rider_id', 'driver_id', 'city', 'status', 'requested_at'], pk: ['ride_id'], indexes: [['rider_id', 'requested_at'], ['status'], ['city', 'requested_at']] },
          { name: 'drivers', columns: ['driver_id', 'city', 'rating'], pk: ['driver_id'], indexes: [] },
        ];
        const patterns = [
          { name: 'ride', table: 'rides', where: ['ride_id'] },
          { name: 'rider-history', table: 'rides', where: ['rider_id'], orderBy: 'requested_at' },
          { name: 'driver-history', table: 'rides', where: ['driver_id'], orderBy: 'requested_at' },
          { name: 'driver-history-2', table: 'rides', where: ['driver_id'], orderBy: 'requested_at' },
          { name: 'drivers-in-city', table: 'drivers', where: ['city'], orderBy: 'rating' },
          { name: 'payouts', table: 'payouts', where: ['driver_id'] },
          { name: 'by-zone', table: 'rides', where: ['zone'] },
        ];
        assert.deepStrictEqual(mod.reviewSchema(tables, patterns), {
          missingColumns: ['payouts: no table payouts', 'by-zone: zone'],
          unserved: ['driver-history', 'driver-history-2', 'drivers-in-city', 'by-zone'],
          suggestions: ['rides(driver_id,requested_at)', 'drivers(city,rating)', 'rides(zone)'],
          unusedIndexes: ['rides(status)', 'rides(city,requested_at)'] });`),
      t('a well-indexed schema is clean', `${has('reviewSchema')}
        const tables = [{ name: 'comments', columns: ['id', 'article_id', 'created_at'], pk: ['id'], indexes: [['article_id', 'created_at']] }];
        const patterns = [{ name: 'a', table: 'comments', where: ['article_id'], orderBy: 'created_at' }, { name: 'b', table: 'comments', where: ['id'] }];
        assert.deepStrictEqual(mod.reviewSchema(tables, patterns), { missingColumns: [], unserved: [], suggestions: [], unusedIndexes: [] });`),
      { name: "missing tables and columns, prefix-only serving, duplicate suggestions", code: "assert.equal(typeof mod.reviewSchema, 'function', 'export a function named reviewSchema');\nconst tables = [{ name: 'posts', columns: ['id', 'author_id', 'created_at', 'status'], pk: ['id'], indexes: [['author_id', 'created_at'], ['status']] }];\nconst patterns = [\n  { name: 'feed', table: 'posts', where: ['author_id'], orderBy: 'created_at' },\n  { name: 'drafts', table: 'posts', where: ['status', 'author_id'] },\n  { name: 'ghost', table: 'nope', where: ['x'] },\n  { name: 'typo', table: 'posts', where: ['auther_id'] },\n  { name: 'drafts-again', table: 'posts', where: ['status', 'author_id'] },\n];\nassert.deepStrictEqual(mod.reviewSchema(tables, patterns), {\n  missingColumns: ['ghost: no table nope', 'typo: auther_id'],\n  unserved: ['drafts', 'typo', 'drafts-again'],\n  suggestions: ['posts(status,author_id)', 'posts(auther_id)'],\n  unusedIndexes: ['posts(status)'],\n});" },
    ],
    hints: ['Index the tables by name first.', 'Track which secondary indexes served at least one pattern, keyed by table and position.', 'Suggestions are just the pattern\'s columns in order: equality first, ordering last.'],
    explanation: 'This review closes the loop between API, patterns, and schema: every pattern served, every index earning its write cost, and no pattern referring to data you never stored. Suggesting `(where..., orderBy)` is exactly the leftmost-prefix rule applied in reverse.',
    skills: ['schema-design'],
  }),
]);

export default module_(M, 'APIs & Data Models on the Whiteboard', [apiSketch, dataModel]);
