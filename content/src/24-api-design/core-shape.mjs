import { writtenEx, reviewEx, retrieve, quiz, fnEx, codeEx, matchEx, code } from '../_lib.mjs';

// Wave 15 core shape for API Design & Data Contracts (c12): the contract angle only. Every core lesson opens with a
// retrieval of the owner course's idea (http-rest, express-api, fullstack-crud, arrays-objects), then judgement items
// ("decide the ambiguous cases" against the house conventions), 1-2 code items and one explain-back. One `review` (or
// `compileQuiz`) per module is core. EXTRA_TESTS pin behaviour the mutation run showed untested.

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation, skills }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });

const core = (ex) => ({ ...ex, tier: 'core' });

// ---------------------------------------------------------------- explain-backs (one per core lesson)

export const EXPLAIN_BACKS = {
  'resource-modeling/resource-paths': explain({
    slug: 'explain-resource-paths',
    title: 'Explain: encode ids, nest once',
    prompt: 'In 2–3 sentences, state the two contract rules this lesson adds to resource naming (how ids enter a path, and how deep paths nest) and why each one protects clients.',
    solution:
      'Every id is encoded per segment with encodeURIComponent, so an id like "a/b" stays one segment instead of changing the shape of the path. Paths nest at most one level: /posts/10/comments lists, but a comment with a unique id lives at /comments/5. Clients hard-code published paths, so a deep chain makes them carry parent ids forever.',
    rubric: [
      { id: 'encode', label: 'Says each id segment is encoded (encodeURIComponent) so it cannot change the path\'s structure.' },
      { id: 'nest-once', label: 'Says paths nest at most one level and items with unique ids get a top-level path.' },
      { id: 'why-clients', label: 'Says why: published paths are hard-coded by clients, so deep or unencoded paths break them.' },
    ],
    hints: ['What happens to /files/ + "a/b" without encoding?'],
    explanation: 'Both rules exist because a URL, once published, is copied into clients you cannot update. Encoding keeps the grammar intact for any id, and shallow paths keep each resource addressable on its own.',
    skills: ['api-modeling'],
  }),
  'resource-modeling/route-patterns': explain({
    slug: 'explain-route-contract',
    title: 'Explain: what a route pattern promises',
    prompt: 'In 2–3 sentences, explain what `/users/:id` matches, how a router answers a known path with an unsupported method, and why that answer matters to clients.',
    solution:
      'A :param captures exactly one decoded segment as a string, and segment counts must agree, so /users/:id never matches /users/42/posts; static routes such as /users/me are ranked first. A path that exists but lacks the method gets 405 with an Allow header, not 404. Clients and tools read that difference: 404 means the URL is wrong, 405 that the verb is.',
    rubric: [
      { id: 'one-segment', label: 'Says a parameter matches exactly one segment (as a string) and counts must agree.' },
      { id: '405', label: 'Says a known path with an unsupported method answers 405 with Allow, not 404.' },
      { id: 'why-distinguish', label: 'Says why: clients tell a wrong URL (404) from a wrong method (405) by the status.' },
    ],
    hints: ['What should PATCH /users/42 return when only GET and DELETE exist?'],
    explanation: 'Matching rules are part of the published contract: they decide which URLs exist at all. Answering 405 with Allow tells a client exactly what it can do instead, which a 404 hides.',
    skills: ['api-modeling'],
  }),
  'resource-modeling/query-contracts': explain({
    slug: 'explain-query-contract',
    title: 'Explain: the query string is a contract',
    prompt: 'In 2–3 sentences, describe what a list endpoint\'s query contract documents and how the server answers a parameter it does not know, and why it should not ignore it.',
    solution:
      'The contract lists each parameter with its type, default and maximum (limit ≤ 100), whether it may repeat, and the allowed values of lists like fields. An unknown or invalid parameter gets a 400 that names it. Ignoring it hides client bugs: ?perPgae=50 would silently return the default page size.',
    rubric: [
      { id: 'documents', label: 'Names what is documented: parameters, types, defaults, maximums, repeatable lists or allowed values.' },
      { id: 'unknown-400', label: 'Says unknown or invalid parameters get a 400 naming them.' },
      { id: 'why-not-ignore', label: 'Says why: silently ignoring a typo hides the client bug (or an unbounded limit invites abuse).' },
    ],
    hints: ['What does a client see when it misspells perPage and the server ignores it?'],
    explanation: 'A query parameter is an input like any body field. Writing its rules down, and enforcing them, turns typos into visible errors and keeps limits bounded.',
    skills: ['api-modeling', 'request-validation'],
  }),
  'pagination-filtering/offset-pagination': explain({
    slug: 'explain-list-contract',
    title: 'Explain: what a list response promises',
    prompt: 'In 2–3 sentences, describe what an offset-paged list response contains, how it answers a page past the end, and why the meta block belongs on the server.',
    solution:
      'The response carries data plus meta: page, perPage actually used (clamped to the maximum), total and totalPages, hasPrev and hasNext. A page past the end is a 200 with data: [] and honest meta, not a 404. The server computes meta once so every client agrees on whether a next page exists instead of re-deriving it.',
    rubric: [
      { id: 'meta', label: 'Lists data plus meta (page, perPage used, total or totalPages, hasNext).' },
      { id: 'empty-page', label: 'Says a page past the end is 200 with an empty data array, not 404.' },
      { id: 'why-server', label: 'Says why: clients drive their pager from meta, so the server derives it once and they agree.' },
    ],
    hints: ['What should the next button do on page 5 of 5?'],
    explanation: 'Pagination bugs are usually disagreements about the end of the list. Putting the facts in meta, and treating an empty page as a fact, removes the guessing.',
    skills: ['pagination'],
  }),
  'pagination-filtering/cursor-pagination': explain({
    slug: 'explain-opaque-cursor',
    title: 'Explain: an opaque cursor',
    prompt: 'In 2–3 sentences, explain what "opaque" obliges a client to do with a cursor, what the server answers for a cursor it cannot use, and why opacity is worth it.',
    solution:
      'The client sends the cursor back exactly as received and never parses or builds one. A cursor that does not decode, has an old version, or was made for a different sort or filter gets a 400 INVALID_CURSOR, never a silent restart. Because clients never depended on the format, the server can change what the cursor encodes without a breaking change.',
    rubric: [
      { id: 'opaque', label: 'Says clients pass the cursor back unchanged and never parse or construct it.' },
      { id: 'invalid-400', label: 'Says an unusable cursor (garbage, wrong version, other query) is a 400 INVALID_CURSOR.' },
      { id: 'why-free', label: 'Says why: the server can change the cursor format without breaking clients.' },
    ],
    hints: ['What happens to clients that decoded the cursor when you add a field to it?'],
    explanation: 'Opacity is what keeps the pagination contract small: one token in, one token out. A loud 400 for a bad token keeps infinite-scroll clients from looping over page one.',
    skills: ['pagination'],
  }),
  'pagination-filtering/sorting-filtering': explain({
    slug: 'explain-sort-tiebreaker',
    title: 'Explain: the tie-breaker rule',
    prompt: 'In 2–3 sentences, explain what the server adds to every sort a client asks for, how it answers an unknown sort field, and why the addition is needed for paging.',
    solution:
      'Every sort ends with the unique id (appended ascending, or moved to the end if the client named it), so the order is total. An unknown field such as ?sort=password gets a 400 INVALID_SORT naming it. Without the tie-breaker, rows that share a created value can swap between requests, so pages repeat or skip them.',
    rubric: [
      { id: 'id-last', label: 'Says the unique id is appended (or moved last) so the order is total.' },
      { id: 'unknown-400', label: 'Says an unknown sort field is a 400 naming the field, not a silent default.' },
      { id: 'why-pages', label: 'Says why: ties without a unique key make pages repeat or skip rows.' },
    ],
    hints: ['Two tasks were created in the same second. Which one is on page 1?'],
    explanation: 'Clients never write the tie-breaker; the contract adds it for them. That one rule is what makes cursors and offsets stable on real data, where duplicates in the sort column are normal.',
    skills: ['pagination'],
  }),
  'validation-contracts/schema-validation': explain({
    slug: 'explain-one-schema',
    title: 'Explain: one schema per payload',
    prompt: 'In 2–3 sentences, explain how a create schema and a PATCH schema relate, how a validation failure is reported (status and error shape), and why the PATCH schema must not apply defaults.',
    solution:
      'Each payload has one declarative schema; the PATCH schema is derived from the create schema with the same properties, nothing required and no defaults. A body that parses but breaks a rule gets 422 with every field error as { field: "items[2].qty", code }. A default on PATCH would overwrite a stored value the client never mentioned.',
    rubric: [
      { id: 'derived', label: 'Says the PATCH schema is derived from the create schema (same properties, nothing required).' },
      { id: '422-paths', label: 'Says failures are a 422 listing every field error with a path and a code.' },
      { id: 'why-defaults', label: 'Says why: a default on PATCH overwrites data the client did not send.' },
    ],
    hints: ['A client PATCHes only the title. What happens to priority if the schema has default: "normal"?'],
    explanation: 'Deriving one schema from the other keeps them from drifting, and the paths in the error list are what let a form put each message next to the right input.',
    skills: ['request-validation'],
  }),
  'validation-contracts/openapi-types': explain({
    slug: 'explain-contract-types',
    title: 'Explain: types from the contract',
    prompt: 'In 2–3 sentences, explain how an OpenAPI schema turns into TypeScript types (required, optional, nullable, enum, readOnly) and why a client should derive them from the document instead of writing them by hand.',
    solution:
      'A required property becomes a plain field and the rest are optional (?), a nullable one is T | null, an enum is a union of string literals, and readOnly fields such as id appear in Task but not in NewTask. Types written from the document, or generated from it, change when the contract changes, so the compiler flags every call that no longer fits instead of a 422 in production.',
    rubric: [
      { id: 'mapping', label: 'Maps required/optional, nullable (T | null) and enum (literal union).' },
      { id: 'readonly', label: 'Says server-set readOnly fields belong to the response type, not the request type.' },
      { id: 'why-derive', label: 'Says why: derived types follow the contract, so the compiler catches drift before the server does.' },
    ],
    hints: ['Which fields can a client send when creating a task, and which does the server add?'],
    explanation: 'Contract-first types move the 422 from runtime to compile time: a missing title or an unknown priority is a red squiggle in the editor, because the type came from the same document the server validates against.',
    skills: ['api-modeling', 'type-narrowing'],
  }),
  'validation-contracts/coercion-dto': explain({
    slug: 'explain-coerce-dto',
    title: 'Explain: coercion and the DTO boundary',
    prompt: 'In 2–3 sentences, explain how the API turns query strings into typed values, what it does with an inbound field the DTO does not list, and why it does not just spread the body onto the model.',
    solution:
      'Each parameter has a declared type and is coerced explicitly: "10" to 10 and only true/1/false/0 to booleans, with anything else reported as invalid instead of becoming 0 or true. Inbound bodies are mapped through an allowlist, and an unknown field such as isAdmin is rejected. Spreading the body copies whatever the client sends onto the model: mass assignment.',
    rubric: [
      { id: 'coerce', label: 'Says values are coerced explicitly by declared type, with failures reported (not Number("") or Boolean("false")).' },
      { id: 'allowlist', label: 'Says inbound fields go through an allowlist and unknown fields are rejected.' },
      { id: 'why-mass', label: 'Says why: spreading the body lets a client set fields like isAdmin (mass assignment).' },
    ],
    hints: ['What does { ...user, ...req.body } do with "isAdmin": true?'],
    explanation: 'Both conversions sit at the same boundary: strings and untrusted objects come in, typed values and known fields go out. Doing them deliberately, in one place, is what keeps the model honest.',
    skills: ['request-validation'],
  }),
  'error-contracts/choosing-status-codes': explain({
    slug: 'explain-house-statuses',
    title: 'Explain: the house status conventions',
    prompt: 'In 2–3 sentences, state the house answers for 400 vs 422, 409 vs 412, and a resource that exists but is not yours, and why one written convention matters more than which side you pick.',
    solution:
      'A body that cannot be read is 400 and one that parses but breaks a rule is 422. A stale If-Match is 412, while a collision with state such as a taken username is 409. A resource in someone else\'s project is 404, the same as missing, so ids cannot be probed. One written rule means clients branch on the status the same way for every endpoint.',
    rubric: [
      { id: '400-422', label: 'Gives 400 for unreadable requests and 422 for rule violations.' },
      { id: '409-412-404', label: 'Gives 412 for a stale If-Match, 409 for a state conflict, and 404 for not-yours.' },
      { id: 'why-one-rule', label: 'Says why: one convention everywhere lets clients handle statuses consistently.' },
    ],
    hints: ['Which of these could a client fix by re-fetching first?'],
    explanation: 'Each of these pairs is defensible either way; the damage comes from mixing them. Writing the table down, and mapping outcomes to statuses in one function, is what makes the API predictable.',
    skills: ['error-contracts', 'http-semantics'],
  }),
  'error-contracts/error-envelopes': explain({
    slug: 'explain-error-codes',
    title: 'Explain: error codes are a contract',
    prompt: 'In 2–3 sentences, explain what clients branch on in an error envelope, how a new kind of failure is added, and what an unexpected error\'s body may contain.',
    solution:
      'Clients branch on error.code, a stable machine string, never on the message, which may be reworded. A new failure gets a new code, documented, while old codes never change meaning; clients treat unknown codes by their status. An unexpected error answers 500 INTERNAL with a generic message and the request id, and the detail goes to the logs.',
    rubric: [
      { id: 'branch-code', label: 'Says clients branch on the stable code, not the message.' },
      { id: 'additive', label: 'Says new failures get new codes and old codes never change meaning.' },
      { id: 'why-500', label: 'Says an unexpected error returns a generic 500 (with request id) because its message can leak internals.' },
    ],
    hints: ['What breaks if you rename CONFLICT in a minor release?'],
    explanation: 'The code catalog evolves like the rest of the API: additively. Keeping 500s generic is the security half of the same contract.',
    skills: ['error-contracts'],
  }),
  'evolution-robustness/versioning-migration': explain({
    slug: 'explain-evolve-additively',
    title: 'Explain: evolve additively',
    prompt: 'In 2–3 sentences, explain which API changes are safe without a new version, how a field is removed or renamed safely, and why the process is so slow.',
    solution:
      'Adding an optional request field, a response field or an endpoint is safe because existing clients ignore what they do not know. Renaming, removing, changing a type or making a field required is breaking, so the new field is served next to the old one through a deprecation window (Deprecation and Sunset headers) or a new version. Shipped mobile apps cannot be updated on your schedule.',
    rubric: [
      { id: 'additive', label: 'Says additive changes (new optional fields, new endpoints) are safe.' },
      { id: 'window', label: 'Says renames/removals serve both fields for a deprecation window or go into a new version.' },
      { id: 'why-clients', label: 'Says why: deployed clients (mobile apps) cannot all be updated at once.' },
    ],
    hints: ['Who still runs last year\'s version of your app?'],
    explanation: 'Every breaking change has a client somewhere that pays for it. Additive evolution and a deprecation window move that cost onto the server, where it can be planned.',
    skills: ['api-versioning'],
  }),
  'evolution-robustness/idempotency-etags': explain({
    slug: 'explain-precondition-contract',
    title: 'Explain: the idempotency and precondition contract',
    prompt: 'In 2–3 sentences, explain what an Idempotency-Key promises, what the server answers when a key is reused with a different body, and how a stale or missing If-Match is answered.',
    solution:
      'However often the same keyed request arrives, the work runs once and every retry gets the stored first response, even an error such as a 402. A key reused with a different body is a 422 IDEMPOTENCY_KEY_REUSED, never a replay. A stale If-Match is a 412 and a missing one, where required, a 428, so no write silently overwrites a newer version.',
    rubric: [
      { id: 'replay', label: 'Says a repeated keyed request runs once and replays the stored response.' },
      { id: 'reuse-422', label: 'Says a key reused with a different body is rejected (422), not replayed.' },
      { id: 'preconditions', label: 'Says a stale If-Match is 412 and a missing required one is 428, preventing lost updates.' },
    ],
    hints: ['What would the client believe if the server replayed the old charge for a new amount?'],
    explanation: 'The happy path of both mechanisms is easy; the contract is defined by the edge cases. Writing them down is what lets a client retry with confidence.',
    skills: ['idempotency'],
  }),
  'evolution-robustness/rate-limiting': explain({
    slug: 'explain-rate-contract',
    title: 'Explain: what a 429 must say',
    prompt: 'In 2–3 sentences, explain what a rate-limited response contains, what the limit is counted per, and why Retry-After is rounded up.',
    solution:
      'A limited request gets 429 RATE_LIMITED with Retry-After in whole seconds, and every response carries the limit and remaining headers so clients can slow down early. The limit is counted per API key or user, not per IP. Retry-After is rounded up because a retry that arrives a few milliseconds before the next token exists is refused again.',
    rubric: [
      { id: '429-headers', label: 'Says the response is 429 with Retry-After (and limit/remaining headers).' },
      { id: 'per-key', label: 'Says limits are per API key or user rather than per IP.' },
      { id: 'why-round-up', label: 'Says why Retry-After rounds up: an early retry would be refused again.' },
    ],
    hints: ['When exactly does the next token exist?'],
    explanation: 'A rate limit only helps if clients can follow it. The headers turn a refusal into a schedule.',
    skills: ['rate-limiting'],
  }),
};

// ---------------------------------------------------------------- new items, per lesson

const decideNestDepth = quiz({
  slug: 'decide-nest-depth',
  title: 'Decide: how deep to nest',
  prompt: 'Comment ids are unique across the whole API. Under the house conventions, which URL does the API publish for comment 5 on post 10 (written by user 3)?',
  options: [
    '`/comments/5`, with `/posts/10/comments` kept as the list',
    '`/users/3/posts/10/comments/5`, recording the whole ownership chain',
    '`/posts/10/comments/5`, because a comment never exists without its post',
    '`/comments?post=10&id=5`, so every lookup goes through the collection',
  ],
  answer: 0,
  skills: ['api-modeling'],
  explanation:
    'Nest at most one level. The post\'s comment list is naturally `/posts/10/comments`, but once a comment has a unique id it gets its own top-level URL: clients do not need to carry the post (or the author) to address it, and moving it to another post does not change its URL. The query form addresses a filtered list, not one item.',
});

const decideActionEndpoint = quiz({
  slug: 'decide-action-endpoint',
  title: 'Decide: an action with side effects',
  prompt: 'Cancelling an order refunds the card and emails the customer. Which endpoint fits the house conventions?',
  options: [
    '`POST /orders/7/cancellation`, a resource for the transition',
    '`PATCH /orders/7` with `{ "status": "cancelled" }`, like any edit',
    '`POST /cancelOrder?id=7`, an RPC endpoint named after the action',
    '`DELETE /orders/7`, since the customer no longer sees the order',
  ],
  answer: 0,
  skills: ['api-modeling'],
  explanation:
    'A plain field change is a PATCH, but a transition that refunds and emails deserves its own noun: it can carry an idempotency key, be refused with its own errors (409 when the order already shipped) and be audited. A verb in the path breaks the nouns-and-methods rule, and DELETE would lose the order the refund belongs to.',
});

const retrieveRouteOrder = retrieve('express-api/middleware-and-routing/specific-routes-first', core(quiz({
  slug: 'retrieve-route-order',
  title: 'Routes match in registration order',
  prompt: 'An Express app registers `app.get(\'/todos/:id\', show)` and then `app.get(\'/todos/stats\', stats)`. Which handler does `GET /todos/stats` reach?',
  options: [
    '`show`, with `req.params.id === \'stats\'`',
    '`stats`, because static paths always beat parameters',
    'Both, in registration order',
    'Neither: Express rejects the two routes as ambiguous',
  ],
  answer: 0,
  skills: ['api-modeling'],
  explanation:
    'Routes match in registration order, and `/todos/:id` matches any single segment, including `stats`. Register the specific route first. In this course the same rule becomes part of the contract: a static route such as `/users/me` must be ranked before `/users/:id`, or `me` is treated as an id.',
})));

const retrieveLimitIsText = retrieve('express-api/handlers/params-are-strings', quiz({
  slug: 'retrieve-limit-is-text',
  title: 'Query values are text',
  prompt: 'A handler reads `const limit = req.query.limit || 20` and receives `GET /tasks?limit=0`. What is `limit`?',
  options: [
    'The string `\'0\'`: it stays text, and non-empty strings are truthy',
    'The number `0`, because Express converts digit-only values to numbers',
    '`20`, because `0` is falsy and `||` falls back to the default',
    '`undefined`, because a zero limit is dropped from the query object',
  ],
  answer: 0,
  skills: ['request-validation'],
  explanation:
    'Query values are strings until you parse them, and `\'0\'` is a non-empty string, so `||` keeps it. Parse first (`Number.parseInt`), then default with `??` and clamp. The query contract in this lesson documents those defaults and limits so every endpoint parses them the same way.',
}));

const decideUnknownParam = quiz({
  slug: 'decide-unknown-param',
  title: 'Decide: an unknown query parameter',
  prompt: 'A client sends `GET /tasks?perPgae=50` (a typo for `perPage`). Under the house conventions, what does the list endpoint answer?',
  options: [
    '400 `INVALID_QUERY` naming `perPgae`',
    '200 with the default page size, ignoring the unknown key',
    '200 with 50 items, matching the key by closest spelling',
    '422, because the query failed the endpoint\'s schema',
  ],
  answer: 0,
  skills: ['api-modeling', 'request-validation'],
  explanation:
    'Unknown parameters are rejected with a 400 that names them. Ignoring the key makes the typo "work" with 20 items, and the client never learns why its page size is wrong. Guessing the intended spelling is worse: the contract becomes whatever the matcher accepts. The house uses 400 for a request that cannot be read as written, and 422 for a body that parses but breaks a rule.',
});

const reviewListQuery = reviewEx({
  slug: 'review-list-query',
  title: 'Review: parsing the list query',
  prompt: 'The documented contract for `GET /tasks`: `status` may repeat, `limit` defaults to 20 with a maximum of 100, `fields` must be a subset of `id,title,status`, and unknown parameters are rejected. Flag every line of this change that breaks the contract, and tag it.',
  before: code`
    export function parseListQuery(qs) {
      const params = new URLSearchParams(qs);
      return { status: params.getAll('status') };
    }
  `,
  after: code`
    const ALLOWED = ['status', 'limit', 'fields'];
    const FIELDS = ['id', 'title', 'status'];

    export function parseListQuery(qs) {
      const params = new URLSearchParams(qs);
      const status = params.get('status');
      const limit = Number.parseInt(params.get('limit') ?? '20', 10);
      const fields = (params.get('fields') ?? '').split(',').filter(Boolean);
      return { ok: true, value: { status, limit, fields } };
    }
  `,
  issues: [
    { match: 'const ALLOWED', category: 'bug', note: 'The allowlist is declared but never checked: `?perPgae=50` is silently ignored. Compare every key with it and answer 400 naming the unknown ones.' },
    { match: "params.get('status')", category: 'bug', note: '`status` may repeat, and `get` keeps only the first value. The old line used `getAll`.' },
    { match: "params.get('limit')", category: 'performance', note: 'No maximum: `?limit=1000000` loads and serializes the whole table. Clamp to 100 (and fall back to 20 when it does not parse).' },
    { match: "params.get('fields')", category: 'security', note: '`fields` is never checked against `FIELDS`, so `?fields=passwordHash` reaches the projection. Reject entries outside the allowlist.' },
  ],
  skills: ['api-modeling', 'request-validation'],
  hints: ['Read the contract line by line and find where each rule is enforced.', 'There are four problems, all in the new lines.'],
  explanation: 'Every rule in a query contract needs a line that enforces it. This change declares two allowlists and enforces neither, and it quietly drops the repeatable `status` that the old code got right.',
});

const retrieveOffsetDrift = retrieve('fullstack-crud/api-patterns/cursor-over-offset', core(quiz({
  slug: 'retrieve-offset-drift',
  title: 'Why offset pages drift',
  prompt: 'A client reads page 1 of a feed sorted newest first (offset pagination, 20 per page). Two posts are published before it asks for page 2. What does page 2 show?',
  options: [
    'Its first two posts repeat the last two of page 1',
    'Exactly the next 20 posts, since offsets count from the oldest',
    'An error, because the total count changed between requests',
    'The two new posts first, then 18 posts it has not seen yet',
  ],
  answer: 0,
  skills: ['pagination'],
  explanation:
    'Offsets address positions, and two inserts at the top push every row down two places, so page 2 starts with two rows the client already saw. Keyset (cursor) pagination names the last row seen instead, which inserts above cannot shift. Choosing between the two is a contract decision the client lives with.',
})));

const decideEmptyPage = quiz({
  slug: 'decide-empty-page',
  title: 'Decide: a page past the end',
  prompt: '`GET /tasks?page=9` arrives for a list that has only 3 pages. Under the house conventions, the response is:',
  options: [
    '200 with `data: []` and `meta.totalPages: 3`',
    '404, because page 9 of the collection does not exist',
    '400 `INVALID_QUERY`, since the page is out of range',
    '200 with the data of page 3, the last page that has rows',
  ],
  answer: 0,
  skills: ['pagination'],
  explanation:
    'The collection exists; an empty page is a fact about it, not an error. A 404 makes clients treat "no more data" as a failure, a 400 punishes a client whose list shrank while it paged, and silently serving page 3 under the label of page 9 lies. `meta` tells the client where the list really ends.',
});

const decideTotalCount = quiz({
  slug: 'decide-total-count',
  title: 'Decide: the cost of total',
  prompt: 'A list endpoint over 20 million audit rows returns `total` on every page, and most of each request is spent in `COUNT(*)`. What do the house conventions suggest?',
  options: [
    'Make the count opt-in (`?count=true`) and keep `hasNext`',
    'Cache the count forever, since audit rows are never deleted',
    'Keep the count, but answer with 206 Partial Content instead',
    'Drop pagination and stream all 20 million rows to the client',
  ],
  answer: 0,
  skills: ['pagination', 'performance'],
  explanation:
    'Most clients only need to know whether there is a next page, which `hasNext` (fetch `limit + 1` rows) answers cheaply. Clients that really need the total ask for it. A cached count goes stale the moment a row is written, and 206 is for byte ranges, not list pages.',
});

const cursorForQuery = codeEx({
  slug: 'cursor-for-query',
  title: 'A cursor bound to its query',
  prompt: code`
    A cursor names a position in ONE ordering. Export two functions:

    - \`makeCursor(after, query)\`: return the base64url encoding of \`JSON.stringify({ v: 1, sort, status, after })\`, where \`sort\` and \`status\` come from \`query\` (\`''\` when absent) and \`after\` is the last row's \`{ created, id }\`.
    - \`readCursor(cursor, query)\`: a missing cursor (\`null\` or \`undefined\`) is the first page: \`{ ok: true, after: null }\`. A cursor that decodes to an object with \`v === 1\` and the SAME \`sort\` and \`status\` as \`query\` gives \`{ ok: true, after }\`. Anything else (does not decode, another version, made for a different sort or status) gives \`{ ok: false, status: 400, code: 'INVALID_CURSOR' }\`. Never throw.
  `,
  difficulty: 2,
  skills: ['pagination'],
  starter: code`
    export function makeCursor(after, query) {
      // your code here
    }

    export function readCursor(cursor, query) {
      // your code here
    }
  `,
  solution: code`
    export function makeCursor(after, query) {
      const payload = { v: 1, sort: query.sort ?? '', status: query.status ?? '', after };
      return Buffer.from(JSON.stringify(payload)).toString('base64url');
    }

    const INVALID = { ok: false, status: 400, code: 'INVALID_CURSOR' };

    export function readCursor(cursor, query) {
      if (cursor === null || cursor === undefined) return { ok: true, after: null };
      let payload;
      try {
        payload = JSON.parse(Buffer.from(String(cursor), 'base64url').toString('utf8'));
      } catch {
        return { ...INVALID };
      }
      if (typeof payload !== 'object' || payload === null || payload.v !== 1) return { ...INVALID };
      if (payload.sort !== (query.sort ?? '') || payload.status !== (query.status ?? '')) return { ...INVALID };
      return { ok: true, after: payload.after };
    }
  `,
  tests: [
    {
      name: 'a cursor read back with the same query gives its position',
      code: "assert.equal(typeof mod.makeCursor, 'function', 'export makeCursor'); assert.equal(typeof mod.readCursor, 'function', 'export readCursor');\nconst q = { sort: '-created', status: 'open' };\nconst c = mod.makeCursor({ created: '2026-01-02', id: 9 }, q);\nassert.equal(typeof c, 'string');\nassert.ok(!/[+/=]/.test(c), 'use base64url');\nassert.deepStrictEqual(mod.readCursor(c, { ...q }), { ok: true, after: { created: '2026-01-02', id: 9 } });\nassert.deepStrictEqual(JSON.parse(Buffer.from(c, 'base64url').toString('utf8')), { v: 1, sort: '-created', status: 'open', after: { created: '2026-01-02', id: 9 } });",
    },
    {
      name: 'absent sort and status are stored as empty strings',
      code: "const c = mod.makeCursor({ created: 'x', id: 1 }, {});\nassert.deepStrictEqual(JSON.parse(Buffer.from(c, 'base64url').toString('utf8')), { v: 1, sort: '', status: '', after: { created: 'x', id: 1 } });\nassert.deepStrictEqual(mod.readCursor(c, {}), { ok: true, after: { created: 'x', id: 1 } });",
    },
    {
      name: 'no cursor means the first page',
      code: "assert.deepStrictEqual(mod.readCursor(null, { sort: 'title' }), { ok: true, after: null });\nassert.deepStrictEqual(mod.readCursor(undefined, {}), { ok: true, after: null });",
    },
    {
      name: 'a cursor made for another sort or status is rejected',
      code: "const bad = { ok: false, status: 400, code: 'INVALID_CURSOR' };\nconst c = mod.makeCursor({ created: 'x', id: 1 }, { sort: '-created', status: 'open' });\nassert.deepStrictEqual(mod.readCursor(c, { sort: 'title', status: 'open' }), bad);\nassert.deepStrictEqual(mod.readCursor(c, { sort: '-created', status: 'done' }), bad);\nassert.deepStrictEqual(mod.readCursor(c, { sort: '-created' }), bad);",
    },
    {
      name: 'garbage, non-objects and other versions are rejected without throwing',
      code: "const bad = { ok: false, status: 400, code: 'INVALID_CURSOR' };\nconst enc = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');\nassert.deepStrictEqual(mod.readCursor('%%%not-a-cursor', {}), bad);\nassert.deepStrictEqual(mod.readCursor('', {}), bad);\nassert.deepStrictEqual(mod.readCursor(enc(42), {}), bad);\nassert.deepStrictEqual(mod.readCursor(enc(null), {}), bad);\nassert.deepStrictEqual(mod.readCursor(enc({ v: 2, sort: '', status: '', after: { id: 1 } }), {}), bad);\nassert.deepStrictEqual(mod.readCursor(enc({ sort: '', status: '', after: { id: 1 } }), {}), bad);",
    },
  ],
  hints: [
    'Store the query fields inside the payload with the position, then compare them when the cursor comes back.',
    'Wrap the decode and JSON.parse in try/catch; then check the shape: an object, v === 1, same sort and status.',
    'null and undefined are the first page, not an error. An empty string is a broken cursor.',
  ],
  explanation:
    'A position only means something in the ordering that produced it: "after (2026-01-02, 9)" in `-created` order is a different place in `title` order. Recording the query inside the opaque token lets the server refuse a mismatched cursor with a clean 400 instead of serving a page that skips or repeats rows, and the version field keeps the format free to change.',
});

const retrieveSortAllowlist = retrieve('fullstack-crud/api-patterns/allowlist-sort-filter', core(quiz({
  slug: 'retrieve-sort-allowlist',
  title: 'Allowlist the sort field',
  prompt: '`GET /tasks?sort=password_hash` returns tasks ordered by their owners\' password hashes. What should the handler have done with `sort`?',
  options: [
    'Checked it against an allowlist of sortable fields',
    'Escaped its quotes so the column name is safe to paste into SQL',
    'Accepted it only from clients that send a valid session token',
    'Lower-cased it and removed underscores before building the query',
  ],
  answer: 0,
  skills: ['pagination', 'injection-defense'],
  explanation:
    'A sort field is a column name chosen by the client, so it is checked against an allowlist mapped to real columns, and anything else is refused. Escaping does not help with identifiers, and a session proves who is asking, not which columns they may sort by. This lesson adds what the refusal looks like in the contract: a 400 naming the field.',
})));

const normalizeSort = fnEx({
  slug: 'normalize-sort',
  title: 'Normalize the sort, with a tie-breaker',
  prompt: code`
    Export \`normalizeSort(value, allowed)\` for the JSON:API sort grammar (\`'-created,name'\`: comma-separated, \`-\` means descending; trim entries, drop empties; \`null\`/\`''\` is no sort).
    - Fields not in \`allowed\` (other than \`id\`, which is always allowed) → \`{ ok: false, unknown: [...] }\` in input order.
    - Otherwise \`{ ok: true, sort }\` where \`sort\` is \`[{ field, dir }]\` in input order, with \`id\` LAST: keep the client's \`id\` entry (and its direction) at the end, or append \`{ field: 'id', dir: 'asc' }\`.
  `,
  fn: 'normalizeSort',
  cases: [
    { args: ['-created', ['created', 'title']], expect: { ok: true, sort: [{ field: 'created', dir: 'desc' }, { field: 'id', dir: 'asc' }] } },
    { args: ['title,-id', ['created', 'title']], expect: { ok: true, sort: [{ field: 'title', dir: 'asc' }, { field: 'id', dir: 'desc' }] } },
    { args: ['-id,created', ['created', 'title']], expect: { ok: true, sort: [{ field: 'created', dir: 'asc' }, { field: 'id', dir: 'desc' }] } },
    { args: [' -created , title ', ['created', 'title']], expect: { ok: true, sort: [{ field: 'created', dir: 'desc' }, { field: 'title', dir: 'asc' }, { field: 'id', dir: 'asc' }] } },
    { args: ['', ['created']], expect: { ok: true, sort: [{ field: 'id', dir: 'asc' }] } },
    { args: [null, ['created']], expect: { ok: true, sort: [{ field: 'id', dir: 'asc' }] } },
    { args: ['password,-created,secret', ['created', 'title']], expect: { ok: false, unknown: ['password', 'secret'] } },
    { args: ['-owner', ['created']], expect: { ok: false, unknown: ['owner'] } },
  ],
  difficulty: 2,
  skills: ['pagination', 'request-validation'],
  starter: 'export function normalizeSort(value, allowed) {\n  // your code here\n}\n',
  solution: code`
    export function normalizeSort(value, allowed) {
      const parts = typeof value === 'string' ? value.split(',').map((s) => s.trim()).filter(Boolean) : [];
      const sort = parts.map((s) => (s.startsWith('-') ? { field: s.slice(1), dir: 'desc' } : { field: s, dir: 'asc' }));
      const unknown = sort.filter((s) => s.field !== 'id' && !allowed.includes(s.field)).map((s) => s.field);
      if (unknown.length > 0) return { ok: false, unknown };
      const body = sort.filter((s) => s.field !== 'id');
      const idRule = sort.find((s) => s.field === 'id') ?? { field: 'id', dir: 'asc' };
      return { ok: true, sort: [...body, idRule] };
    }
  `,
  hints: [
    'Parse first: split, trim, drop empties, then strip a leading minus into dir.',
    'Collect every unknown field before deciding; id never counts as unknown.',
    'Filter id out of the list, then put the client\'s id rule (or an ascending one) at the end.',
  ],
  explanation:
    'The client asks for an order; the contract makes it total. Moving `id` to the end keeps the client\'s direction for it while guaranteeing it is the last key, so ties on `created` or `title` always break the same way, and a cursor can name an exact boundary. Unknown fields are collected so the 400 names all of them at once.',
});

const reviewListEndpoint = reviewEx({
  slug: 'review-list-endpoint',
  title: 'Review: a cursor-paged list endpoint',
  prompt: 'This change turns `listTasks` into a sorted, cursor-paged endpoint. Check it against this course\'s house conventions for lists, flag every line that breaks one, and tag it.',
  before: code`
    export function listTasks(tasks, query) {
      const limit = Math.min(Number(query.limit) || 20, 100);
      return { status: 200, body: { data: tasks.slice(0, limit), nextCursor: null } };
    }
  `,
  after: code`
    const SORTABLE = ['created', 'title'];

    export function listTasks(tasks, query) {
      const limit = Math.min(Number(query.limit) || 20, 100);
      const field = SORTABLE.includes(query.sort) ? query.sort : 'created';
      const sorted = [...tasks].sort((a, b) => (a[field] < b[field] ? -1 : a[field] > b[field] ? 1 : 0));
      const start = query.cursor ? sorted.findIndex((t) => String(t.id) === query.cursor) + 1 : 0;
      const page = sorted.slice(start, start + limit);
      if (page.length === 0) return { status: 404, body: { error: { code: 'NOT_FOUND', message: 'no tasks' } } };
      const next = start + limit < sorted.length ? String(page[page.length - 1].id) : '';
      return { status: 200, body: { data: page, nextCursor: next } };
    }
  `,
  issues: [
    { match: "? query.sort : 'created'", category: 'bug', note: 'An unknown sort silently falls back to `created`: the client believes its list is sorted by the field it asked for. Answer 400 `INVALID_SORT` naming the field.' },
    { match: 'const sorted = [...tasks].sort(', category: 'bug', note: 'The comparator has no tie-breaker. Tasks with the same `created` can swap between requests, so pages repeat or skip them. End every sort with the unique `id`.' },
    { match: 'status: 404', category: 'bug', note: 'An empty page (an empty list, or the end of it) is a 200 with `data: []`, not a 404.' },
    { match: "String(page[page.length - 1].id) : ''", category: 'bug', note: 'The cursor is the raw id, so clients will build their own, and it ignores the sort it was made for. Encode an opaque, versioned token bound to the query; the last page has `nextCursor: null`, not `\'\'`.' },
  ],
  skills: ['pagination', 'api-modeling'],
  hints: ['Check the sort, the order of ties, the empty case and the cursor.', 'There are four problems.'],
  explanation: 'Each line works in a demo with five tasks and unique timestamps. On real data each one turns into a support ticket: "sorting by priority does nothing", "I saw this task twice", "the app says error at the end of the list", "the next page is the first page again".',
});

const retrieveValidateOnce = retrieve('fullstack-crud/integration/validate-at-the-edge', core(quiz({
  slug: 'retrieve-validate-once',
  title: 'Validate once, at the edge',
  prompt: 'In the Full-Stack CRUD request pipeline, where does input validation run, and what does it hand to the service layer?',
  options: [
    'Once at the edge, against one spec; services get clean data',
    'Inside each service method, so business rules and checks stay together',
    'In the repository, just before the row is written to the database',
    'In the client form only, since the server trusts its own frontend',
  ],
  answer: 0,
  skills: ['request-validation'],
  explanation:
    'One validation step at the edge sanitizes, coerces and validates against one spec, collects every field error, and passes clean data inward. This lesson builds no new validator: it decides what that spec promises to clients (statuses, error paths, the PATCH variant).',
})));

const decide400Or422 = quiz({
  slug: 'decide-400-or-422',
  title: 'Decide: 400 or 422',
  prompt: 'The house conventions answer 400 for a request that cannot be read and 422 for one that parses but breaks a rule. Which request to `POST /tasks` gets **422**?',
  options: [
    '`{"title": ""}` where the schema says `minLength: 1`',
    '`{"title": "Buy milk"` with its closing brace missing',
    '`["Buy milk"]`, an array where the schema expects an object',
    '`null`, sent with `Content-Type: application/json`',
  ],
  answer: 0,
  skills: ['request-validation', 'error-contracts'],
  explanation:
    'Only the empty title was understood and then refused by a rule, so it is a 422 with a field error at `title`. Broken JSON, an array and `null` all fail before any field can be checked: the body cannot be read as the object the contract describes, which is a 400. Some APIs use 400 for both; the house picks one rule and applies it everywhere.',
});

const derivePatchSchema = fnEx({
  slug: 'derive-patch-schema',
  title: 'Derive the PATCH schema',
  prompt: code`
    Export \`patchSchema(schema)\` that derives the PATCH schema from a create schema (JSON Schema style: \`{ type: 'object', required, additionalProperties, properties }\`). Return a NEW schema that:
    - keeps every other top-level key (such as \`type\` and \`additionalProperties\`);
    - has \`required: []\` and \`minProperties: 1\` (an empty PATCH is an error);
    - keeps each property's rule but WITHOUT its \`default\` key;
    - leaves out properties marked \`readOnly: true\` (the client may not write them).

    Do not modify the input.
  `,
  fn: 'patchSchema',
  cases: [
    {
      args: [{ type: 'object', required: ['title'], additionalProperties: false, properties: { title: { type: 'string', minLength: 1 }, priority: { type: 'string', enum: ['low', 'high'], default: 'low' } } }],
      expect: { type: 'object', required: [], additionalProperties: false, minProperties: 1, properties: { title: { type: 'string', minLength: 1 }, priority: { type: 'string', enum: ['low', 'high'] } } },
    },
    {
      args: [{ type: 'object', required: ['id', 'name'], properties: { id: { type: 'integer', readOnly: true }, name: { type: 'string' }, active: { type: 'boolean', default: true } } }],
      expect: { type: 'object', required: [], minProperties: 1, properties: { name: { type: 'string' }, active: { type: 'boolean' } } },
    },
    {
      args: [{ type: 'object', required: [], properties: { note: { type: 'string', readOnly: false, default: '' } } }],
      expect: { type: 'object', required: [], minProperties: 1, properties: { note: { type: 'string', readOnly: false } } },
    },
  ],
  difficulty: 2,
  skills: ['request-validation', 'api-modeling'],
  starter: 'export function patchSchema(schema) {\n  // your code here\n}\n',
  solution: code`
    export function patchSchema(schema) {
      const properties = {};
      for (const [name, rule] of Object.entries(schema.properties)) {
        if (rule.readOnly === true) continue;
        const { default: _unused, ...kept } = rule;
        properties[name] = kept;
      }
      return { ...schema, required: [], minProperties: 1, properties };
    }
  `,
  hints: [
    'Spread the schema for the top-level keys, then override required, minProperties and properties.',
    'Rebuild properties: skip readOnly ones, and copy each rule without default using rest destructuring.',
  ],
  explanation:
    'The PATCH schema is a function of the create schema, so the two cannot drift: add a property to `NewTask` and PATCH accepts it too. Dropping `default` matters most: a validator that fills defaults would turn `PATCH { title }` into "and reset priority to low". `minProperties: 1` makes an empty PATCH a 422 instead of a silent no-op.',
});

const formatErrorPath = fnEx({
  slug: 'format-error-path',
  title: 'Print an error path',
  prompt: code`
    A validator reports where a value failed as an array of keys and indexes. Export \`formatPath(path)\` that prints it the way the error envelope's \`field\` does: string keys joined with \`.\`, array indexes as \`[n]\`.
    - \`['items', 2, 'qty']\` → \`'items[2].qty'\`
    - \`['title']\` → \`'title'\`, \`['tags', 0]\` → \`'tags[0]'\`, \`[0, 'name']\` → \`'[0].name'\`
    - \`[]\` → \`''\` (the body itself)
  `,
  fn: 'formatPath',
  cases: [
    { args: [['items', 2, 'qty']], expect: 'items[2].qty' },
    { args: [['title']], expect: 'title' },
    { args: [['tags', 0]], expect: 'tags[0]' },
    { args: [[0, 'name']], expect: '[0].name' },
    { args: [['address', 'zip']], expect: 'address.zip' },
    { args: [['matrix', 1, 0]], expect: 'matrix[1][0]' },
    { args: [[]], expect: '' },
  ],
  difficulty: 2,
  skills: ['request-validation', 'error-contracts'],
  starter: 'export function formatPath(path) {\n  // your code here\n}\n',
  solution: code`
    export function formatPath(path) {
      let out = '';
      for (const key of path) {
        if (typeof key === 'number') out += '[' + key + ']';
        else out += (out === '' ? '' : '.') + key;
      }
      return out;
    }
  `,
  hints: ['Numbers become [n] with no dot; strings get a dot in front unless they come first.'],
  explanation:
    '`qty` alone does not tell a form which of five line items is wrong; `items[2].qty` does, and it is the same notation clients already use to read the value (`body.items[2].qty`). The validator collects the path as it walks into objects and arrays, and this printer turns it into the `field` of each error.',
});

const retrieveBooleanTrap = 'express-api/handlers/params-are-strings';

const retrieveDtoType = retrieve('ts-apps/modeling/row-domain-dto', quiz({
  slug: 'retrieve-dto-type',
  title: 'Why a row passes as a DTO',
  prompt: 'In TypeScript, `function toUserDto(row: UserRow): UserDto { return row; }` compiles even though `UserRow` has `password_hash`. Why?',
  options: [
    'Structural typing: a value with extra properties still fits `UserDto`',
    'The compiler removes properties a declared return type does not list',
    'Return types are only checked when `strict` mode is turned off',
    '`password_hash` is snake_case, so the checker ignores that field',
  ],
  answer: 0,
  skills: ['type-narrowing', 'data-transformation'],
  explanation:
    'Types are erased and checked structurally: a variable with more properties than `UserDto` is still assignable, so the hash travels to the client. Only an explicit mapper that builds a new object field by field keeps it out. This lesson writes the same rule into the contract for the inbound direction.',
}));

const decideUnknownInbound = quiz({
  slug: 'decide-unknown-inbound',
  title: 'Decide: a field the DTO does not list',
  prompt: '`PATCH /me` arrives with `{ "displayName": "Ada", "isAdmin": true }`. The writable DTO lists only `displayName`. Under the house conventions, the server:',
  options: [
    'Rejects it: 422 with `{ field: \'isAdmin\', code: \'unknown\' }`',
    'Strips `isAdmin` silently and saves only `displayName`',
    'Applies both fields, since users may edit their own record',
    'Answers 403, because changing admin rights needs another role',
  ],
  answer: 0,
  skills: ['request-validation', 'authorization'],
  explanation:
    'The inbound allowlist rejects what it does not list, by name. Silently stripping it would be safe here but hides client bugs (a misspelled `dispayName` would also vanish), and applying it is mass assignment. A 403 suggests the field exists and could be set by someone else, which is not what the contract says.',
});

const matchHouseStatuses = matchEx({
  slug: 'match-house-statuses',
  title: 'The house status for six edge cases',
  difficulty: 2,
  prompt: 'Match each scenario with the status the house conventions give it.',
  pairs: [
    ['A body that is not valid JSON', '400 Bad Request'],
    ['A title one character over `maxLength`', '422 Unprocessable Content'],
    ['A username that is already taken', '409 Conflict'],
    ['`If-Match: "v3"` when the row is at `"v4"`', '412 Precondition Failed'],
    ['A PATCH without `If-Match` on a resource that requires it', '428 Precondition Required'],
    ['A task id from a project the caller cannot see', '404 Not Found'],
  ],
  skills: ['error-contracts', 'http-semantics'],
  hints: ['Ask what the client should do next: fix the JSON, fix a field, pick another name, re-fetch, add a header, or stop.'],
  explanation:
    'Each status tells the client its next move. 400: the request cannot be read. 422: fix the field. 409: the data collides with state. 412: your copy is stale, re-fetch. 428: send the precondition. 404: the same answer as "missing", so ids in other projects cannot be probed.',
});

const decide409Or412 = quiz({
  slug: 'decide-409-or-412',
  title: 'Decide: 409 or 412',
  prompt: 'A client PATCHes `/docs/7` with `If-Match: "v3"`, but another editor already saved `"v4"`. Under the house conventions, the server answers:',
  options: [
    '412, the client\'s own precondition failed',
    '409, because two edits collided on the same document',
    '428, because the precondition no longer matches',
    '200, applying the edit on top of version v4',
  ],
  answer: 0,
  skills: ['error-contracts', 'http-semantics'],
  explanation:
    'The client sent a condition and it is false: that is exactly 412 Precondition Failed, and it tells the client to re-fetch, re-apply and resend with the new ETag. The house keeps 409 for collisions the client did not express as a precondition (a taken username, an illegal state change), and 428 for a request that sent no `If-Match` at all.',
});

const decideNotYours = quiz({
  slug: 'decide-not-yours',
  title: 'Decide: a resource that is not yours',
  prompt: 'User A requests `GET /tasks/77`. The task exists, but it belongs to a private project A is not a member of. The house answer is:',
  options: [
    '404 `NOT_FOUND`, the same as for a task that does not exist',
    '403 `FORBIDDEN`, since the task exists but A may not read it',
    '401, because A is not authorized for that project',
    '200 with only the title, hiding the rest of the task',
  ],
  answer: 0,
  skills: ['error-contracts', 'authorization'],
  explanation:
    'A 403 confirms that task 77 exists, so a stranger can probe ids across projects. The house answers 404 for "missing or not yours" and keeps 403 for a resource the caller may see but not change. 401 means nobody is signed in, and a partial 200 still leaks.',
});

const reviewHouseStatuses = reviewEx({
  slug: 'review-house-statuses',
  title: 'Review: one status table for the API',
  prompt: 'This PR adds the outcome-to-status table every handler will use. Check each new line against the house conventions from this lesson, flag the ones that break them, and tag them.',
  before: code`
    export function statusFor(outcome) {
      switch (outcome.kind) {
        case 'created': return 201;
        case 'invalid': return 422;
        default: return 500;
      }
    }
  `,
  after: code`
    export function statusFor(outcome) {
      switch (outcome.kind) {
        case 'created': return 201;
        case 'bad-json': return 422;
        case 'invalid': return 422;
        case 'duplicate-email': return 422;
        case 'stale-etag': return 409;
        case 'missing-if-match': return 428;
        case 'not-in-your-project': return 403;
        default: return 500;
      }
    }
  `,
  issues: [
    { match: "case 'bad-json'", category: 'bug', note: 'A body that is not JSON cannot be read at all: 400. 422 is for a body that parses and then breaks a rule.' },
    { match: "case 'duplicate-email'", category: 'bug', note: 'The email is valid; it collides with existing data. That is 409, so the client knows to pick another rather than fix the format.' },
    { match: "case 'stale-etag'", category: 'bug', note: 'A failed `If-Match` is 412: the client\'s own precondition failed, so it re-fetches and retries the edit.' },
    { match: "case 'not-in-your-project'", category: 'security', note: '403 confirms the resource exists. The house answers 404 for "missing or not yours" so ids cannot be probed.' },
  ],
  skills: ['error-contracts', 'http-semantics'],
  hints: ['For each case, ask what the client should do next, and whether the answer leaks anything.', 'Four of the new lines are wrong; `missing-if-match` is right.'],
  explanation: 'Every handler inherits this table, so one wrong row is a wrong answer on every endpoint. That is also why the table is worth reviewing line by line.',
});

const retrieveErrorMiddleware = retrieve('express-api/handlers/central-error-handler', quiz({
  slug: 'retrieve-error-middleware',
  title: 'The central error handler',
  prompt: 'In the Express course, a route throws an error nobody anticipated (`ECONNREFUSED db.internal:5432`). What does the central error middleware send?',
  options: [
    'A logged, generic 500 envelope with no internal detail',
    'A 500 with the error\'s message, so the client sees what broke',
    'Nothing at all: Express closes the socket when a route throws',
    'A 400, because the request must have caused the failure',
  ],
  answer: 0,
  skills: ['error-contracts'],
  explanation:
    'One error middleware maps known errors to the envelope and answers anything else with a generic 500 after logging the detail. The message of an unexpected error was written for your logs and may name hosts, ports or SQL. This lesson builds on that: the codes in the envelope are a catalog clients depend on.',
}));

const decideNewErrorCode = quiz({
  slug: 'decide-new-error-code',
  title: 'Decide: a new kind of failure',
  prompt: 'Version 1.4 adds a rule: a task cannot move to `done` while it has open subtasks. Clients already handle `CONFLICT` (409) for duplicate titles. Which change keeps the error contract?',
  options: [
    'Add a new code `OPEN_SUBTASKS` with 409, and document it',
    'Reuse `CONFLICT`, changing its message to mention subtasks',
    'Rename `CONFLICT` to `OPEN_SUBTASKS` on this one route only',
    'Answer 500 until the clients are updated for the new case',
  ],
  answer: 0,
  skills: ['error-contracts', 'api-versioning'],
  explanation:
    'Codes evolve additively, like fields. A new code lets clients that know it show "close the subtasks first", while older clients still handle it by its 409 status. Reusing `CONFLICT` makes clients show "title already taken" for the wrong problem; renaming breaks every `switch`; and a 500 pages the on-call engineer for a rule working as designed.',
});

const retrieveLedger = retrieve('fullstack-crud/data-layer/versioned-migrations', quiz({
  slug: 'retrieve-ledger-vs-version',
  title: 'A migration ledger',
  prompt: 'A team renames the `name` column to `full_name`. In the Full-Stack CRUD setup, how does that change reach the database?',
  options: [
    'A new numbered migration file, recorded in the ledger when it runs',
    'Editing the migration that created the table, then running it again',
    'Changing the v1 API response, so the database follows the clients',
    'A manual ALTER on production, noted in the release notes afterwards',
  ],
  answer: 0,
  skills: ['api-versioning'],
  explanation:
    'Database changes are ordered migration files in a ledger, and an applied one is never edited. That solves the server\'s half. The API half is this lesson: the column can change freely, but the JSON field clients read is a separate contract that must keep serving `name` until they move.',
}));

const reviewBreakingChange = reviewEx({
  slug: 'review-breaking-change',
  title: 'Review: a "cleaner" v1 response',
  prompt: 'This PR "cleans up" the v1 user response, which shipped mobile apps read. Flag every line that breaks existing clients, and tag it. Leave additive changes alone.',
  before: code`
    export function toUserV1(user) {
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        plan: user.plan,
      };
    }
  `,
  after: code`
    export function toUserV1(user) {
      return {
        id: String(user.id),
        fullName: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl ?? null,
        plan: user.plan === 'pro' ? 'pro' : 'basic',
      };
    }
  `,
  issues: [
    { match: 'id: String(user.id)', category: 'bug', note: 'Changing `id` from a number to a string is a type change: clients comparing with `===` or storing it as a number break.' },
    { match: 'fullName: user.name', category: 'bug', note: 'A rename removes `name`. Serve both (`name` and `fullName`) through a deprecation window, or put the rename in v2.' },
    { match: "user.plan === 'pro' ? 'pro' : 'basic'", category: 'bug', note: 'Collapsing `team` into `basic` changes what an existing value means: team customers suddenly look like basic ones. Removing an enum value is breaking.' },
  ],
  maxFalse: 0,
  skills: ['api-versioning'],
  hints: ['For each field, ask what an app built against the old response would do with the new one.', '`avatarUrl` is new and optional: clients that do not know it ignore it.'],
  explanation: 'Three of the four changes look like tidying and each breaks a shipped client. Only the new optional field is additive. The safe versions: keep `id` a number, serve `name` next to `fullName`, and keep `team` (add new values only).',
});

const retrieveKeyReplay = retrieve('fullstack-crud/api-patterns/etags-and-idempotency-keys', quiz({
  slug: 'retrieve-key-replay',
  title: 'An idempotency key replays',
  prompt: 'In the Full-Stack CRUD idempotency store, a POST arrives with a key whose first request already completed. What happens?',
  options: [
    'The stored response is replayed; the handler does not run',
    'The handler runs again and its response replaces the stored one',
    'The server answers 409, because the key was already used once',
    'The request waits in a queue until the stored key has expired',
  ],
  answer: 0,
  skills: ['idempotency'],
  explanation:
    'That is the whole promise of a key: the work runs once and every retry gets the first answer. This lesson adds the edge cases the contract must state: the same key with a different body, a key still in flight, and how long keys live.',
}));

const matchPreconditionCases = matchEx({
  slug: 'match-precondition-cases',
  title: 'Idempotency and precondition edge cases',
  difficulty: 2,
  prompt: 'Match each request with the house answer.',
  pairs: [
    ['Same Idempotency-Key and body, first call finished', 'Replay the stored status and body'],
    ['Same Idempotency-Key, different body', '422 IDEMPOTENCY_KEY_REUSED'],
    ['Same Idempotency-Key while the first call still runs', '409 REQUEST_IN_PROGRESS'],
    ['`If-Match` with an ETag that is no longer current', '412 Precondition Failed'],
    ['No `If-Match` on an update that requires one', '428 Precondition Required'],
    ['`If-None-Match` equal to the current ETag on a GET', '304 Not Modified'],
  ],
  skills: ['idempotency', 'http-semantics'],
  hints: ['Two of these are not errors at all.'],
  explanation:
    'A finished replay and a 304 are successes: the client gets the answer it needs without redoing work. A reused key with a new body is a client bug (422), an in-flight key is a timing collision (409, retry later), and the two precondition codes split "your copy is stale" (412) from "you sent no condition" (428).',
});

const retrieveRetryAfter = retrieve('http-rest/client-and-browser/retry-transient-statuses', core(quiz({
  slug: 'retrieve-retry-after',
  title: 'Clients honour Retry-After',
  prompt: 'The HTTP & REST fetch client gets a 429 with `Retry-After: 3`, while its own backoff says 500 ms. What does it do?',
  options: [
    'Waits 3 seconds, because the server\'s Retry-After wins',
    'Waits 500 ms, since its own schedule is tuned for this client',
    'Gives up, since a 429 is a client error that never succeeds',
    'Retries at once on a new connection to reach another server',
  ],
  answer: 0,
  skills: ['rate-limiting'],
  explanation:
    'Retry-After overrides the client\'s own backoff: the server knows when capacity returns. That only works if the server sends it, which is this lesson\'s side of the contract.',
})));

const decide429Or503 = quiz({
  slug: 'decide-429-or-503',
  title: 'Decide: 429 or 503',
  prompt: 'One tenant\'s script sends 900 requests a minute against a documented limit of 600, while every other tenant is served normally. The house answer to the excess requests is:',
  options: [
    '429 `RATE_LIMITED` with `Retry-After`, for that key only',
    '503 Service Unavailable for everyone until the burst ends',
    '400, because the client broke the documented contract',
    '200 for all of them, queued and answered a little later',
  ],
  answer: 0,
  skills: ['rate-limiting'],
  explanation:
    '429 says "you, slow down" and Retry-After says when; the limit is per key, so other tenants are unaffected. 503 means the service is overloaded for everyone, which is not the case. A 400 tells the client to change the request, and queueing hides the limit until timeouts start.',
});

// ---------------------------------------------------------------- wiring

/** New items appended to a lesson (in this order, after the lesson's own items). */
const ADDED = {
  'resource-modeling/resource-paths': [core(decideNestDepth), decideActionEndpoint],
  'resource-modeling/route-patterns': [retrieveRouteOrder],
  'resource-modeling/query-contracts': [core(decideUnknownParam), retrieveLimitIsText, core(reviewListQuery)],
  'pagination-filtering/offset-pagination': [retrieveOffsetDrift, core(decideEmptyPage), decideTotalCount],
  'pagination-filtering/cursor-pagination': [core(cursorForQuery)],
  'pagination-filtering/sorting-filtering': [retrieveSortAllowlist, core(normalizeSort), core(reviewListEndpoint)],
  'validation-contracts/schema-validation': [retrieveValidateOnce, core(decide400Or422), core(derivePatchSchema), core(formatErrorPath)],
  'validation-contracts/coercion-dto': [retrieveDtoType, decideUnknownInbound],
  'error-contracts/choosing-status-codes': [core(matchHouseStatuses), core(reviewHouseStatuses), decide409Or412, decideNotYours],
  'error-contracts/error-envelopes': [core(decideNewErrorCode), retrieveErrorMiddleware],
  'evolution-robustness/versioning-migration': [retrieveLedger, core(reviewBreakingChange)],
  'evolution-robustness/idempotency-etags': [retrieveKeyReplay, core(matchPreconditionCases)],
  'evolution-robustness/rate-limiting': [retrieveRetryAfter, core(decide429Or503)],
};

/** Existing items marked core (the lesson's main practice). */
const CORE = {
  'resource-modeling/resource-paths': ['item-path', 'format-resource'],
  'resource-modeling/route-patterns': ['output-matcher-core', 'param-names', 'options-response'],
  'resource-modeling/query-contracts': ['parse-enum-list'],
  'pagination-filtering/offset-pagination': ['page-meta', 'offset-endpoint'],
  'pagination-filtering/cursor-pagination': ['quiz-opaque', 'cursor-codec'],
  'pagination-filtering/sorting-filtering': ['quiz-sort-grammar'],
  'validation-contracts/coercion-dto': ['output-coercion-traps', 'coerce-query', 'from-dto'],
  'error-contracts/choosing-status-codes': ['status-for-outcome'],
  'error-contracts/error-envelopes': ['quiz-stable-codes', 'map-domain-error'],
  'evolution-robustness/versioning-migration': ['quiz-nonbreaking', 'alias-field', 'migrate-settings'],
  'evolution-robustness/idempotency-etags': ['check-idempotency', 'conditional-update'],
  'evolution-robustness/rate-limiting': ['retry-after-ms', 'rate-headers'],
};

/** Existing items that retrieve an owner idea: slug -> [ideaId, core?]. */
const RETRIEVE = {
  'resource-modeling/resource-paths': { 'quiz-path-grammar': ['http-rest/rest-and-urls/resource-urls', true, 'One item in the path grammar'] },
  'resource-modeling/query-contracts': { 'output-repeats': ['http-rest/rest-and-urls/urlsearchparams', true, 'Predict: get vs getAll'] },
  'pagination-filtering/cursor-pagination': { 'quiz-why-cursor': ['fullstack-crud/api-patterns/cursor-over-offset', true, 'Offsets under inserts'] },
  'validation-contracts/schema-validation': { 'quiz-error-arrays': ['http-rest/rest-and-urls/validate-request-bodies', false, 'Every field error at once'] },
  'validation-contracts/coercion-dto': {
    'quiz-boolean-trap': [retrieveBooleanTrap, true, 'Boolean of a query string'],
    'map-to-dto': ['arrays-objects/data-shaping/rows-to-dto', false],
  },
  'error-contracts/choosing-status-codes': { 'quiz-created': ['http-rest/http/status-by-scenario', true, 'The status for a create'] },
  'error-contracts/error-envelopes': { 'error-body': ['http-rest/rest-and-urls/one-error-envelope', true] },
  'evolution-robustness/idempotency-etags': { 'quiz-idempotent-methods': ['http-rest/http/safe-and-idempotent', true, 'Which methods are idempotent'] },
};

// ---------------------------------------------------------------- stronger tests (mutation survivors, frozen inputs)

const frozen = (fn, args, expect) => ({
  name: `${fn} leaves frozen inputs untouched`,
  code: [
    `const deepFreeze = (o) => { if (o && typeof o === 'object') { Object.values(o).forEach(deepFreeze); Object.freeze(o); } return o; };`,
    `const args = deepFreeze(${JSON.stringify(args)});`,
    `const before = JSON.stringify(args);`,
    `assert.deepStrictEqual(mod.${fn}(...args), ${JSON.stringify(expect)});`,
    `assert.equal(JSON.stringify(args), before, 'the inputs are unchanged');`,
  ].join('\n'),
});
const cases = (fn, name, rows) => ({
  name,
  code: rows.map(([args, expect]) => `assert.deepStrictEqual(mod.${fn}(...${JSON.stringify(args)}), ${JSON.stringify(expect)});`).join('\n'),
});

export const EXTRA_TESTS = {
  'pagination-filtering/offset-pagination/page-meta': [cases('pageMeta', 'a single item is one page', [
    [[1, 1, 10], { page: 1, perPage: 10, total: 1, totalPages: 1, hasPrev: false, hasNext: false }],
  ])],
  'pagination-filtering/offset-pagination/offset-endpoint': [cases('offsetEndpoint', 'boundaries: a window ending exactly at the end, and a limit of 1', [
    [[[1, 2, 3, 4, 5], { offset: '3', limit: '2' }], { data: [4, 5], meta: { offset: 3, limit: 2, total: 5, nextOffset: null } }],
    [[[1, 2, 3], { offset: '1', limit: '1' }], { data: [2], meta: { offset: 1, limit: 1, total: 3, nextOffset: 2 } }],
  ])],
  'pagination-filtering/offset-pagination/list-endpoint': [cases('listEndpoint', 'boundaries: page 0, perPage 1, a single item', [
    [[[1, 2, 3], { page: '0', perPage: '2' }], { data: [1, 2], meta: { page: 1, perPage: 2, total: 3, totalPages: 2, hasPrev: false, hasNext: true } }],
    [[[1, 2, 3], { page: '2', perPage: '1' }], { data: [2], meta: { page: 2, perPage: 1, total: 3, totalPages: 3, hasPrev: true, hasNext: true } }],
    [[[7], {}], { data: [7], meta: { page: 1, perPage: 20, total: 1, totalPages: 1, hasPrev: false, hasNext: false } }],
  ])],
  'resource-modeling/route-patterns/dispatch': [{
    name: 'one other method on the path is still a 405',
    code: "const routes = [{ method: 'GET', pattern: '/notes/:id', name: 'getNote' }];\nassert.deepStrictEqual(mod.dispatch(routes, 'DELETE', '/notes/3'), { status: 405, allow: ['GET'] });",
  }],
  'resource-modeling/route-patterns/sort-routes': [frozen('sortRoutes', [['/users/:id', '/users/me', '/health']], ['/users/me', '/users/:id', '/health'])],
  'validation-contracts/coercion-dto/coerce-value': [cases('coerceValue', 'a string that is not a boolean word is null; strings pass through as strings', [
    [['maybe', 'boolean'], null],
    [['FALSE', 'boolean'], false],
    [['hello', 'string'], 'hello'],
    [[5, 'string'], null],
  ])],
  'validation-contracts/coercion-dto/coerce-query': [cases('coerceQuery', 'string parameters are kept as written', [
    [[{ q: 'mug', page: '3' }, { q: 'string', page: 'number' }], { ok: true, values: { q: 'mug', page: 3 } }],
  ])],
  'evolution-robustness/versioning-migration/add-defaults': [frozen('addDefaults', [{ a: 1, b: null }, { b: 2, c: 3 }], { a: 1, b: null, c: 3 })],
  'evolution-robustness/versioning-migration/detect-version': [cases('detectVersion', 'a payload with both names is version 2', [
    [[{ name: 'Ada Lovelace', firstName: 'Ada' }], 2],
  ])],
  'evolution-robustness/versioning-migration/migrate-settings': [
    cases('migrateSettings', 'a fractional version above 3 is unknown, not too new', [[[{ schemaVersion: 4.5 }], { ok: false, code: 'unknown-version' }]]),
    frozen('migrateSettings', [{ schemaVersion: 2, theme: 'dark' }], { ok: true, value: { schemaVersion: 3, theme: 'dark', fontSize: 14 } }),
    {
      name: 'a current document comes back as a copy, not the stored object',
      code: "const doc = { schemaVersion: 3, theme: 'light', fontSize: 12 };\nconst out = mod.migrateSettings(doc);\nassert.deepStrictEqual(out, { ok: true, value: { schemaVersion: 3, theme: 'light', fontSize: 12 } });\nassert.notStrictEqual(out.value, doc, 'return a new object; callers may edit the result');",
    },
  ],
  'evolution-robustness/versioning-migration/migrate-to-latest': [
    cases('migrateToLatest', 'the split happens at the first space, even at position 0', [
      [[{ schemaVersion: 1, name: ' Ada', email: 'a@x.io' }], { schemaVersion: 3, firstName: '', lastName: 'Ada', contactEmail: 'a@x.io', role: 'member' }],
    ]),
    frozen('migrateToLatest', [{ schemaVersion: 2, firstName: 'Grace', lastName: 'Hopper', email: 'g@navy.mil', role: 'admin' }], { schemaVersion: 3, firstName: 'Grace', lastName: 'Hopper', contactEmail: 'g@navy.mil', role: 'admin' }),
    {
      name: 'a current payload comes back as a copy, not the stored object',
      code: "const p = { schemaVersion: 3, firstName: 'A', lastName: 'B', contactEmail: 'a@b.c', role: 'member' };\nconst out = mod.migrateToLatest(p);\nassert.deepStrictEqual(out, { ...p });\nassert.notStrictEqual(out, p, 'return a new object');",
    },
  ],
  'validation-contracts/schema-validation/derive-patch-schema': [frozen('patchSchema',
    [{ type: 'object', required: ['title'], properties: { title: { type: 'string' }, done: { type: 'boolean', default: false }, id: { type: 'integer', readOnly: true } } }],
    { type: 'object', required: [], minProperties: 1, properties: { title: { type: 'string' }, done: { type: 'boolean' } } })],
  'validation-contracts/coercion-dto/keys-to-camel': [frozen('keysToCamel', [{ created_at: 'x', owner_id: 3 }], { createdAt: 'x', ownerId: 3 })],
  'evolution-robustness/versioning-migration/migrate-v1-v2': [frozen('migrateUserV1toV2', [{ id: 4, name: 'Grace Hopper', role: 'admin' }], { id: 4, firstName: 'Grace', lastName: 'Hopper', role: 'admin' })],
  'evolution-robustness/rate-limiting/retry-after-ms': [cases('retryAfterMs', 'exactly one token means no wait', [[[1, 2], 0]])],
};

/** Adds the explain-backs and new items, marks core picks, wraps retrievals (first in the lesson), adds tests. */
export function applyCoreShape(course) {
  const used = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    if (ADDED[key]) l.exercises = [...l.exercises, ...ADDED[key]];
    if (EXPLAIN_BACKS[key]) l.exercises = [...l.exercises, EXPLAIN_BACKS[key]];
    for (const slug of CORE[key] ?? []) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex) throw new Error(`api-design: no exercise ${key}/${slug} to mark core`);
      ex.tier = 'core';
    }
    const wraps = RETRIEVE[key] ?? {};
    for (const slug of Object.keys(wraps)) if (!l.exercises.some((e) => e.id === slug)) throw new Error(`api-design: no exercise ${key}/${slug} to wrap`);
    l.exercises = l.exercises.map((e) => {
      const w = wraps[e.id];
      return w ? retrieve(w[0], { ...e, ...(w[1] ? { tier: 'core' } : {}), ...(w[2] ? { title: w[2] } : {}) }) : e;
    });
    l.exercises = [...l.exercises.filter((e) => e.retrieves), ...l.exercises.filter((e) => !e.retrieves)];
    for (const ex of l.exercises) {
      const extra = EXTRA_TESTS[`${key}/${ex.id}`];
      if (extra) { ex.tests = [...ex.tests, ...extra]; used.add(`${key}/${ex.id}`); }
    }
  }
  const unused = Object.keys(EXTRA_TESTS).filter((k) => !used.has(k));
  if (unused.length) throw new Error(`api-design: EXTRA_TESTS for unknown exercises: ${unused.join(', ')}`);
  return course;
}
