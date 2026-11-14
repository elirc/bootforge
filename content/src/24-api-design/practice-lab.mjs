import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for API Design & Data Contracts: the whole course reviewed through
// the teaching-method formats (see content/CONTENT_GUIDE.md, "Practice Lab module").

const HTTP = 'http-semantics';
const VAL = 'crud-validation';
const ERR = 'error-contracts';
const PAGE = 'pagination';

// Checkpoint options are shown in the order they are written, so rotate them per
// checkpoint to vary where the correct answer sits. Answers are kept by value.
function varied(ex) {
  let n = 0;
  return stepsEx({
    ...ex,
    steps: ex.steps.map((s) => {
      if (!s.options) return s;
      const correct = typeof s.answer === 'number' ? s.options[s.answer] : s.answer;
      const shift = (n++ + ex.slug.length) % s.options.length;
      return { ...s, options: s.options.map((_, i) => s.options[(i + shift) % s.options.length]), answer: correct };
    }),
  });
}

// ---------------------------------------------------------------- recall deck
const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: path grammar and route matching, query contracts, offset and cursor pagination, sorting and filtering, schema validation and coercion, DTO mapping, status codes and error envelopes, versioning, idempotency keys, ETags, rate limiting, and the API gateway that ties them together. **Answer in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Why do offset pages drift, and what fixes it?*

1. Commit to an answer first, for example "offsets are slow on big tables".
2. Flip: when an item is inserted or deleted between two page requests, every later item shifts position, so the next page repeats or skips an item. Cursor (keyset) pagination pages relative to the last item seen, so it does not drift.
3. You named a real but different problem, so press **Again**. Seeing the correction right after a wrong guess is one of the strongest ways to learn.

A good habit for this course: after flipping, picture a tiny request and response that shows the idea, such as \`GET /posts?cursor=eyJsYXN0SWQiOjQyfQ\` returning \`{ data, nextCursor }\`.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing the wording of the back. Say the idea in your own words.
`, [
  flashcard({ slug: 'card-path-grammar', front: 'What is the grammar of a REST path in this course?', back: 'Alternating **collection** and **id** segments: `/users` (collection), `/users/42` (item), `/users/42/posts` (sub-collection), `/users/42/posts/7` (nested item). An even, non-zero segment count means an item path.', explanation: 'Seeing paths as data with a grammar lets you build, parse, and classify them with small functions instead of string hacks.', skills: [HTTP] }),
  flashcard({ slug: 'card-encode-ids', front: 'Why must every id spliced into a path go through `encodeURIComponent`?', back: 'An id containing `/`, `?`, `#`, or spaces would change the URL structure. `itemPath("files", "a/b")` must give `/files/a%2Fb` (one id segment), not `/files/a/b` (three segments).', explanation: 'Encoding keeps one id as one segment, and the server decodes each segment after splitting.', skills: ['injection-defense'] }),
  flashcard({ slug: 'card-match-length', front: 'Why does `/users/:id` **not** match `/users/42/posts`?', back: 'The matcher compares segment counts first, and 2 is not 3. There is no prefix matching, and a `:param` captures exactly one segment.', explanation: 'Without the length check, a pattern would silently match longer paths and route requests to the wrong handler.', skills: [HTTP] }),
  flashcard({ slug: 'card-static-match', front: 'What should a matcher return for an all-static route like `/health` that matches?', back: 'An empty object `{}`, not `null`. "Matched with no params" and "did not match" are different answers.', explanation: 'Callers test `params !== null`. Returning `null` for a static match would make the route unreachable.' }),
  flashcard({ slug: 'card-route-order', front: 'Why must `/users/me` be registered before `/users/:id` in a first-match router?', back: 'Otherwise `/users/:id` matches first and captures `id: "me"`. Order static routes first, or sort by **specificity** (count of static segments).', explanation: 'First-match-wins makes order part of the routing logic, so specific routes must come before general ones.' }),
  flashcard({ slug: 'card-list-conventions', front: 'Name the two conventions for list-valued query parameters.', back: '**Repeated keys**: `?tag=a&tag=b`, read with `getAll`. **Comma lists**: `?fields=id,name`, split on commas, trim, and drop empties.', explanation: 'Pick one per parameter and document it. `get` on a repeated key silently returns only the first value.', skills: [VAL] }),
  flashcard({ slug: 'card-canonical-query', front: 'Why emit a canonical query string with sorted keys?', back: '`?a=1&b=2` and `?b=2&a=1` mean the same thing but are different strings, so caches store them separately. Sorting keys gives one URL per meaning.', explanation: 'Canonical URLs raise cache hit rates and make logs easier to compare.', skills: ['caching'] }),
  flashcard({ slug: 'card-offset-drift', front: 'Why do offset pages repeat or skip items in production?', back: 'If an item is inserted or deleted between two requests, every later item shifts position. The next page then repeats an item (after an insert) or skips one (after a delete).', explanation: 'Offsets page by position, and positions move when the data moves.', skills: [PAGE, 'consistency'] }),
  flashcard({ slug: 'card-opaque-cursor', front: 'What makes a cursor **opaque**, and why encode it with base64url?', back: 'The client never parses or builds it; it just sends it back. base64url uses `-` and `_` and no `=` padding, so the token rides in a query string without escaping.', explanation: 'Opacity leaves the server free to change what the cursor contains, and a decode failure maps to a clean 400.', skills: [PAGE] }),
  flashcard({ slug: 'card-total-order', front: 'Why does keyset pagination on `createdAt` need a tie-breaker such as `id`?', back: 'Several items can share a timestamp. "After X" is only well-defined on a **total order**, so the cursor stores `(createdAt, id)` and compares both.', explanation: 'Without the tie-breaker, items that share the boundary timestamp get skipped or duplicated.', skills: [PAGE] }),
  flashcard({ slug: 'card-sort-grammar', front: 'What does `sort=-created,name` mean, and why not compare with subtraction?', back: 'Newest first, ties broken by name ascending. Subtraction only works for numbers: `"b" - "a"` is `NaN`, so use `<` and `>` and return -1, 1, or 0.', explanation: 'A comparator walks the fields in priority order and the first difference decides. Copy the array before sorting, because `sort` mutates.', skills: [HTTP] }),
  flashcard({ slug: 'card-collect-errors', front: 'Name two rules that make a schema validator client-friendly.', back: '**Collect every error** before responding, instead of stopping at the first. Make errors **data**: `{ field, code }`, so a form can highlight each field.', explanation: 'Fix-one-resubmit loops waste round trips, and machine-readable codes outlive reworded messages.', skills: [VAL] }),
  flashcard({ slug: 'card-coerce-traps', front: 'What do `Number("")` and `Boolean("false")` return, and what should an API do instead?', back: '`0` and `true`. Both are wrong for query values. Coerce explicitly and return `null` on failure: blank strings are not numbers, and only `"true"`/`"1"` and `"false"`/`"0"` are booleans.', explanation: 'A sentinel like `null` lets the caller report a 400 instead of acting on a wrong value.', skills: [VAL] }),
  flashcard({ slug: 'card-mass-assignment', front: 'What is **mass assignment**, and how does a DTO allowlist prevent it?', back: 'A client sends extra fields like `"isAdmin": true` and code such as `{ ...model, ...req.body }` copies them onto the model. Mapping inbound DTOs through an explicit allowlist rejects unknown fields.', explanation: 'Allowlists work in both directions: outbound they stop leaks, inbound they stop privilege escalation.', skills: [VAL, 'authorization'] }),
  flashcard({ slug: 'card-400-vs-422', front: 'In this course, when do you answer 400 and when 422?', back: '**400** when the request is malformed at the protocol level: unparseable JSON, an invalid cursor. **422** when the JSON is well-formed but fails business validation, such as an email that is too short.', explanation: 'Some APIs use 400 for both. What matters is one rule applied everywhere.', skills: [HTTP, ERR] }),
  flashcard({ slug: 'card-envelope-rules', front: 'What are the three rules of the error envelope?', back: '`code` is a stable SCREAMING_SNAKE string clients branch on. `details` is optional structured data, such as validation fields. Unknown failures say nothing true: `{ code: "INTERNAL", message: "internal error" }`.', explanation: 'One shape means one client error handler, and a generic 500 keeps stack traces and SQL out of responses.', skills: [ERR] }),
  flashcard({ slug: 'card-additive-breaking', front: 'Which API changes are additive, and which are breaking?', back: '**Additive** (safe): a new optional request field, a new response field, a new endpoint. **Breaking**: renaming or removing a field, changing a type, making an optional field required, changing what an error code means.', explanation: 'Breaking changes need a new version or a migration window where both shapes work.', skills: [HTTP] }),
  flashcard({ slug: 'card-etag-statuses', front: 'What do 412, 428, and 304 mean for conditional requests?', back: '**412** Precondition Failed: the `If-Match` version is stale. **428** Precondition Required: the write had no `If-Match`. **304** Not Modified: the `If-None-Match` ETag is still current.', explanation: 'ETags plus `If-Match` turn lost updates into explicit conflicts, and `If-None-Match` saves bandwidth on reads.', skills: [HTTP, 'consistency'] }),
  flashcard({ slug: 'card-token-bucket', front: 'In a token bucket, what bounds the burst and what bounds the long-run rate?', back: 'The **capacity** bounds the burst: an idle client can bank at most that many tokens. The **refill rate** bounds the long-run rate. Tokens refill continuously as a fraction, never truncated.', explanation: 'Capping refill at capacity is what stops an hour of idleness from becoming an hour-sized burst.', skills: ['rate-limiting'] }),
  flashcard({ slug: 'card-gateway', front: 'Which jobs move to the API gateway in the systems view?', back: 'Routing by longest path prefix, authentication, per-tenant rate limiting, request ids, and translating old versions, so every service gets them consistently.', explanation: 'The gateway is the course\'s techniques applied once at the edge instead of separately in every service.', skills: ['system-design'] }),
]);

// ---------------------------------------------------------------- parsons
const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. It isolates **program structure**: which check must run first, what a loop accumulates, and what is returned when. You don't have to recall syntax from scratch.

Some problems include **distractors**: plausible lines that do not belong. In this course they usually encode a classic API mistake, such as a raw id spliced into a path, \`page * perPage\` as the start index, \`>=\` instead of \`>\` in a keyset filter, or an error message leaked into a 500.

### Worked example

Goal: \`pageSlice(items, page, perPage)\` returns one page of items, with page 1 as the first page. Scrambled:

\`\`\`js
  return items.slice(start, start + perPage);
function pageSlice(items, page, perPage) {
}
  const start = (page - 1) * perPage;
\`\`\`

Reasoning: the signature comes first and the closing brace last. The \`return\` uses \`start\`, so \`start\` must be computed first. A distractor such as \`const start = page * perPage;\` would make page 1 start at index 20 and skip the first page entirely.

### Common mistakes

- Ignoring data flow. A line that uses a variable must come after the line that creates it.
- Ignoring the order of guards. When two checks can both fail, the prompt tells you which error must win, and that check goes first.
- Keeping a distractor because it "also works" on the happy path. Test it against the edge case in the prompt.
`, [
  parsonsEx({
    slug: 'parsons-is-match', title: 'Does the pattern match?',
    prompt: 'Arrange the lines into `isMatch(pattern, path)`. `:name` segments match any one segment, static segments must be equal, and segment counts must agree: `isMatch("/users/:id", "/users/42/posts")` is false.',
    lines: ['function isMatch(pattern, path) {', '  const [ps, ss] = [pattern, path].map((p) => p.split("/").filter(Boolean));', '  if (ps.length !== ss.length) return false;', '  for (let i = 0; i < ps.length; i++) {', '    if (!ps[i].startsWith(":") && ps[i] !== ss[i]) return false;', '  }', '  return true;', '}'],
    distractors: ['    if (ps[i] !== ss[i]) return false;'],
    hints: ['A `:id` segment should match `42`. Which comparison allows that?'],
    explanation: 'Both strings become segment arrays, a length mismatch fails at once (no prefix matching), and each static segment must equal its counterpart. The distractor compares every segment literally, so `:id` would never match `42`.',
    skills: [HTTP],
  }),
  parsonsEx({
    slug: 'parsons-sort-routes', title: 'Sort routes by specificity',
    prompt: 'Arrange the lines into `sortRoutes(patterns)`, which returns a **new** array with the most static segments first, so `/users/me` comes before `/users/:id`.',
    lines: ['function sortRoutes(patterns) {', '  const score = (p) => p.split("/").filter((s) => s && !s.startsWith(":")).length;', '  return [...patterns].sort((a, b) => score(b) - score(a));', '}'],
    distractors: ['  return patterns.sort((a, b) => score(b) - score(a));'],
    hints: ['`sort` mutates the array it is called on.'],
    explanation: 'The score counts static segments, and sorting by `score(b) - score(a)` puts higher scores first. Copying with spread leaves the caller\'s route table untouched; the distractor reorders it in place.',
    skills: [HTTP],
  }),
  parsonsEx({
    slug: 'parsons-coerce-number', title: 'Coerce a query number honestly',
    prompt: 'Arrange the lines into `coerceNumber(value)`: `"42"` gives `42`, while `""`, `"  "`, `"abc"`, and `"Infinity"` give `null`.',
    lines: ['function coerceNumber(value) {', '  if (typeof value !== "string" || value.trim() === "") return null;', '  const n = Number(value);', '  return Number.isFinite(n) ? n : null;', '}'],
    distractors: ['  return Number.isNaN(n) ? null : n;'],
    hints: ['`Number("")` is 0, so blanks must be rejected before converting.', 'Which check rejects both `NaN` and `Infinity`?'],
    explanation: 'The guard stops blank input before `Number` can turn it into 0. `Number.isFinite` rejects `NaN` and both infinities in one test. The `isNaN` distractor lets `"Infinity"` through as a number.',
    skills: [VAL],
  }),
  parsonsEx({
    slug: 'parsons-map-to-dto', title: 'Model to DTO with an allowlist',
    prompt: 'Arrange the lines into `mapToDTO(model, fieldMap)`, where `fieldMap` maps model keys to DTO keys, such as `{ display_name: "displayName" }`. Only mapped fields that exist may appear in the output.',
    lines: ['function mapToDTO(model, fieldMap) {', '  const dto = {};', '  for (const [modelKey, dtoKey] of Object.entries(fieldMap)) {', '    if (model[modelKey] !== undefined) dto[dtoKey] = model[modelKey];', '  }', '  return dto;', '}'],
    distractors: ['  const dto = { ...model };'],
    hints: ['Start from an empty object, not a copy of the model.'],
    explanation: 'Starting empty and copying only mapped fields means a new `password_hash` column can never leak by default. The spread distractor starts with every model field already inside the response.',
    skills: [VAL, 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-map-domain-error', title: 'Domain error to status and body',
    prompt: 'Arrange the lines into `mapDomainError(err)`. Known kinds use `TABLE[err.kind]` (`{ status, code }`); unknown kinds become a 500 that reveals nothing from `err.message`.',
    lines: ['function mapDomainError(err) {', '  const entry = TABLE[err.kind];', '  if (entry === undefined) {', '    return { status: 500, body: { error: { code: "INTERNAL", message: "internal error" } } };', '  }', '  return { status: entry.status, body: { error: { code: entry.code, message: err.message } } };', '}'],
    distractors: ['    return { status: 500, body: { error: { code: "INTERNAL", message: err.message } } };'],
    hints: ['An unexpected error\'s message may contain SQL or file paths.'],
    explanation: 'Known domain errors map to their status and stable code with their human message. Unknown errors get the generic INTERNAL envelope, and the real message goes to logs. The distractor leaks the raw message to strangers.',
    skills: [ERR],
  }),
  parsonsEx({
    slug: 'parsons-migrate-v1-v2', title: 'Migrate a v1 user to v2',
    prompt: 'Arrange the lines into `migrateUserV1toV2(user)`: split `name` at the **first** space into `firstName` and `lastName` (`""` for a single word) and keep every other field.',
    lines: ['function migrateUserV1toV2(user) {', '  const { name, ...rest } = user;', '  const idx = name.indexOf(" ");', '  const [firstName, lastName] = idx === -1 ? [name, ""] : [name.slice(0, idx), name.slice(idx + 1)];', '  return { ...rest, firstName, lastName };', '}'],
    distractors: ['  const [firstName, lastName] = name.split(" ");'],
    hints: ['What should "Mary Jane Watson" get as a last name?'],
    explanation: 'Destructuring peels off `name` and keeps all unknown fields in `rest`, so nothing is dropped. Splitting at the first space keeps "Jane Watson" together, and the single-word case gets an explicit `""`. The `split` distractor loses "Watson" and leaves `lastName` undefined for one word.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-conditional-update', title: 'Update with If-Match',
    prompt: 'Arrange the lines into `conditionalUpdate(resource, ifMatch, changes)`. No `If-Match` gives 428, a stale one gives 412, and a current one applies the changes and bumps `version`. The ETag is `"v" + version` in quotes.',
    lines: ['function conditionalUpdate(resource, ifMatch, changes) {', '  if (ifMatch === undefined) return { status: 428, resource };', '  if (ifMatch !== \'"v\' + resource.version + \'"\') return { status: 412, resource };', '  return { status: 200, resource: { ...resource, ...changes, version: resource.version + 1 } };', '}'],
    distractors: ['  return { status: 200, resource: { ...resource, ...changes } };'],
    hints: ['A missing header would also fail the version comparison. Which status should it get?', 'The next writer needs a new ETag.'],
    explanation: 'The missing-header check must come first, or a request without `If-Match` would get 412 instead of 428. A stale version is rejected, and a successful write bumps the version so other editors\' ETags become stale. The distractor never bumps it, so lost updates go undetected.',
    skills: [HTTP, 'consistency'],
  }),
  parsonsEx({
    slug: 'parsons-bucket-step', title: 'One token bucket step',
    prompt: 'Arrange the lines into `bucketStep(state, now, config)`, where state is `{ tokens, lastRefill }` and config is `{ capacity, refillPerSec }`. Refill continuously, cap at capacity, then spend one token if available.',
    lines: ['function bucketStep(state, now, config) {', '  const elapsed = Math.max(0, now - state.lastRefill);', '  const tokens = Math.min(config.capacity, state.tokens + (elapsed / 1000) * config.refillPerSec);', '  if (tokens < 1) return { state: { tokens, lastRefill: now }, allowed: false };', '  return { state: { tokens: tokens - 1, lastRefill: now }, allowed: true };', '}'],
    distractors: ['  const tokens = state.tokens + (elapsed / 1000) * config.refillPerSec;'],
    hints: ['What stops an idle client from banking unlimited tokens?'],
    explanation: 'Elapsed time is clamped at zero, refill accrues as a fraction, and `Math.min` caps it at capacity. A denial still advances `lastRefill` and keeps the fractional tokens. The distractor has no cap, so an idle hour becomes an unlimited burst.',
    skills: ['rate-limiting'],
  }),
]);

// ---------------------------------------------------------------- fill in
const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. They sit between reading code and writing it: you focus on the one decision each blank represents, such as which function encodes an id, which rounding gives the page count, or which status code a contract calls for.

Type exactly what belongs in each blank. Extra spaces don't matter, and a trailing semicolon is ignored. Status-code blanks take just the number. A few blanks are prose: those ask for one vocabulary word from the course and are not case-sensitive.

### Worked example

\`\`\`js
function pageCount(total, perPage) {
  return total === 0 ? 0 : Math.___(total / perPage);
}
\`\`\`

With 45 items and 10 per page, \`45 / 10\` is 4.5. The last 5 items still need a page, so the answer must round **up** to 5. That is \`ceil\`. \`floor\` would give 4 and hide the last page, and \`round\` would work for 4.5 but fail for 41 items (4.1 rounds to 4).

### Common mistakes

- Typing a whole line when the blank is one token or a short expression.
- Forgetting that code blanks are case-sensitive: \`encodeUriComponent\` is not \`encodeURIComponent\`.
- Choosing a near-neighbor status code. Ask what the client should do next: authenticate (401), stop (403), fix the request (422), or wait (429).
`, [
  fillEx({
    slug: 'fill-item-path', title: 'Encode the id', difficulty: 1,
    prompt: 'Complete `itemPath` so `itemPath("files", "a/b")` returns `"/files/a%2Fb"`, one id segment.',
    template: 'function itemPath(collection, id) {\n  return "/" + collection + "/" + ___(String(id));\n}',
    blanks: [['encodeURIComponent']],
    hints: ['Which built-in escapes `/` inside a value?'],
    explanation: '`encodeURIComponent` escapes every character with meaning in a URL, including `/`, so an id can never add segments. `encodeURI` would leave `/` alone, because it is meant for whole URLs.',
    skills: ['injection-defense'],
  }),
  fillEx({
    slug: 'fill-capture-param', title: 'Capture a route parameter',
    prompt: 'Complete the matcher loop so `:id` in the pattern captures the path segment under the name `id`.',
    template: 'for (let i = 0; i < ps.length; i++) {\n  if (ps[i].___(":")) params[ps[i].___(1)] = decodeURIComponent(ss[i]);\n  else if (ps[i] !== ss[i]) return null;\n}',
    blanks: [['startsWith'], ['slice', 'substring']],
    hints: ['A parameter segment begins with a colon.', 'The name is everything after the first character.'],
    explanation: '`startsWith(":")` identifies a parameter segment, and `slice(1)` drops the colon to get its name. Static segments must equal the path segment exactly, or the whole match fails.',
    skills: [HTTP],
  }),
  fillEx({
    slug: 'fill-canonical-query', title: 'A canonical query string',
    prompt: 'Complete `canonicalQuery` so `"b=2&a=1"` and `"a=1&b=2"` both produce `"a=1&b=2"`.',
    template: 'function canonicalQuery(qs) {\n  const params = new URLSearchParams(qs);\n  const keys = [...new Set(params.keys())].___();\n  const out = new URLSearchParams();\n  for (const key of keys) {\n    for (const value of params.getAll(key)) out.append(key, value);\n  }\n  return out.toString();\n}',
    blanks: [['sort']],
    hints: ['One array method puts strings in a stable, alphabetical order.'],
    explanation: 'Sorting the unique keys gives one spelling per meaning, so caches store one entry instead of one per parameter order. Values for a repeated key keep their original order, because that order can matter.',
    skills: ['caching'],
  }),
  fillEx({
    slug: 'fill-cursor-encode', title: 'Encode a cursor', difficulty: 1,
    prompt: 'Complete `encodeCursor` so the token can sit in a query string without escaping: no `+`, `/`, or `=` characters.',
    template: 'function encodeCursor(payload) {\n  return Buffer.from(JSON.stringify(payload)).toString("___");\n}',
    blanks: [['base64url']],
    hints: ['It is the URL-safe variant of base64.'],
    explanation: '`base64url` uses `-` and `_` instead of `+` and `/` and drops the `=` padding, so the cursor survives URLs and proxies unchanged. Plain `base64` would need escaping.',
    skills: [PAGE],
  }),
  fillEx({
    slug: 'fill-tie-breaker', title: 'Keyset with a tie-breaker', reviewOf: 'api-design/practice-lab/spot-the-bug/spot-keyset-tie',
    prompt: 'Items are sorted by `createdAt`, then `id`. Complete the filter so it keeps exactly the items after the cursor `after = { createdAt, id }`, including items that share the cursor\'s timestamp but have a larger id.',
    template: 'items.filter((it) =>\n  it.createdAt > after.createdAt ||\n  (it.createdAt ___ after.createdAt && it.id ___ after.id));',
    blanks: [['==='], ['>']],
    hints: ['The second clause handles a tie on the timestamp.', 'The cursor item itself must not appear again.'],
    explanation: 'The first clause takes every later timestamp. The second handles ties: same timestamp, larger id. Using `>` on the id excludes the cursor item, so nothing is repeated or skipped at the boundary.',
    skills: [PAGE],
  }),
  fillEx({
    slug: 'fill-is-finite', title: 'Reject NaN and Infinity', difficulty: 1,
    prompt: 'Complete the last line of `coerceNumber` so `"abc"` and `"Infinity"` both give `null`.',
    template: 'function coerceNumber(value) {\n  if (typeof value !== "string" || value.trim() === "") return null;\n  const n = Number(value);\n  return Number.___(n) ? n : null;\n}',
    blanks: [['isFinite']],
    hints: ['One `Number` method is false for `NaN`, `Infinity`, and `-Infinity`.'],
    explanation: '`Number.isFinite` rejects all three non-finite values in one test and does not coerce its argument. `Number.isNaN` alone would let `Infinity` through.',
    skills: [VAL],
  }),
  fillEx({
    slug: 'fill-status-table', title: 'Outcomes to status codes',
    prompt: 'Fill in the status code for each domain outcome, following this course\'s conventions.',
    template: 'const STATUS = {\n  ok: 200,\n  created: ___,\n  deleted: ___,\n  forbidden: 403,\n  conflict: 409,\n  "validation-failed": ___,\n  "rate-limited": 429,\n};',
    blanks: [['201'], ['204'], ['422']],
    hints: ['A delete returns status only, with no body.', 'This course uses 400 for malformed requests and another code for business validation.'],
    explanation: 'Creation returns 201 Created, a successful delete returns 204 No Content, and well-formed input that fails business rules returns 422. Writing the mapping as a table keeps every endpoint consistent.',
    skills: [HTTP],
  }),
  fillEx({
    slug: 'fill-conditional-statuses', title: 'Conditional request statuses',
    prompt: 'Fill in the status for each conditional-request outcome.',
    template: '// write with no If-Match header\nreturn { status: ___ };\n// write whose If-Match is an old version\nreturn { status: ___ };\n// GET whose If-None-Match equals the current ETag\nreturn { status: ___ };',
    blanks: [['428'], ['412'], ['304']],
    hints: ['"Precondition Required", "Precondition Failed", and "Not Modified".'],
    explanation: '428 tells a client it must send `If-Match`. 412 says its version is stale, so it must re-read before writing. 304 tells a reader its cached copy is still current, so no body is sent.',
    skills: [HTTP, 'consistency'],
  }),
  fillEx({
    slug: 'fill-refill', title: 'The refill formula',
    prompt: 'Complete `refillTokens`: tokens accrue at `refillPerSec` per second of elapsed milliseconds, and never exceed `capacity`.',
    template: 'function refillTokens(tokens, lastMs, nowMs, config) {\n  const elapsed = Math.max(0, nowMs - lastMs);\n  return Math.___(config.capacity, tokens + (elapsed / ___) * config.refillPerSec);\n}',
    blanks: [['min'], ['1000']],
    hints: ['The cap is an upper bound.', 'Elapsed time is in milliseconds; the rate is per second.'],
    explanation: '`Math.min` caps the bucket, which is what bounds a burst after idle time. Dividing by 1000 converts milliseconds to seconds, and the result stays fractional so partial tokens count toward the next request.',
    skills: ['rate-limiting'],
  }),
]);

// ---------------------------------------------------------------- spot the bug
const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: a request or input and the wrong response it produces. Read the code, trace the example in your head, and click the line that causes the bug. A few snippets have **two** faulty lines; the prompt says so.

API bugs are expensive because clients build on them. A raw id changes a URL's structure. A matcher that forgets the length check routes requests to the wrong handler. A falsy check rejects a valid \`0\`. A spread copies a field a client should never control. A 500 leaks a stack trace. Each of these has a recognizable shape, and this lesson trains your eye for them.

### Worked example

\`\`\`js
function pageMeta(total, page, perPage) {
  const totalPages = Math.floor(total / perPage);
  return { page, totalPages, hasNext: page < totalPages };
}
\`\`\`

Symptom: with 45 items and 10 per page, page 4 says \`hasNext: false\`, so the client never shows the last 5 items. The wrong value surfaces in \`hasNext\` on line 3, but line 3 is correct given a correct \`totalPages\`. Trace back: \`Math.floor(4.5)\` is 4. The cause is line 2, which should use \`Math.ceil\`.

### Common mistakes

- Clicking the line where the wrong response *surfaces* instead of the line that *creates* the bad value.
- Assuming a status code is fine because it is "an error code". Ask what the client will do when it sees it.
`, [
  spotEx({
    slug: 'spot-raw-ids', title: 'Ids that change the URL',
    prompt: '`filePath("a/b", "x?y")` returns `"/users/a/b/files/x?y"`: five segments and a query string instead of four segments. Click the two buggy lines.',
    code: code`
      function filePath(userId, fileId) {
        const user = "/users/" + userId;
        const file = "/files/" + fileId;
        return user + file;
      }`,
    bugLines: [2, 3],
    hints: ['Which characters in an id have meaning inside a URL?', 'Both ids are spliced in raw.'],
    explanation: 'Lines 2 and 3 splice raw ids into the path, so the `/` in `a/b` adds a segment and the `?` in `x?y` starts a query. Each id needs `encodeURIComponent(String(id))`, giving `/users/a%2Fb/files/x%3Fy`.',
    skills: ['debugging', 'injection-defense'],
  }),
  spotEx({
    slug: 'spot-length-check', title: 'A pattern that matches too much',
    prompt: '`matchPattern("/users/:id", "/users/42/posts")` returns `{ id: "42" }` instead of `null`, so the posts request reaches the user handler. Click the buggy line.',
    code: code`
      function matchPattern(pattern, path) {
        const ps = pattern.split("/").filter(Boolean);
        const ss = path.split("/").filter(Boolean);
        if (ps.length > ss.length) return null;
        const params = {};
        for (let i = 0; i < ps.length; i++) {
          if (ps[i].startsWith(":")) params[ps[i].slice(1)] = decodeURIComponent(ss[i]);
          else if (ps[i] !== ss[i]) return null;
        }
        return params;
      }`,
    bugLines: [4],
    hints: ['2 pattern segments, 3 path segments. Does line 4 reject that?'],
    explanation: 'Line 4 only rejects paths that are shorter than the pattern, so longer paths match as a prefix. The counts must be equal: `if (ps.length !== ss.length) return null;`.',
    skills: ['debugging', HTTP],
  }),
  spotEx({
    slug: 'spot-static-null', title: 'The health check is unreachable',
    prompt: 'The route `GET /health` is registered, but every request to `/health` gets a 404. `findRoute` treats a `null` result as "no match". Click the buggy line.',
    code: code`
      function matchPattern(pattern, path) {
        const ps = pattern.split("/").filter(Boolean);
        const ss = path.split("/").filter(Boolean);
        if (ps.length !== ss.length) return null;
        const params = {};
        for (let i = 0; i < ps.length; i++) {
          if (ps[i].startsWith(":")) params[ps[i].slice(1)] = decodeURIComponent(ss[i]);
          else if (ps[i] !== ss[i]) return null;
        }
        return Object.keys(params).length > 0 ? params : null;
      }`,
    bugLines: [10],
    hints: ['What does an all-static match capture?'],
    explanation: 'An all-static route captures no params, so line 10 turns a successful match into `null`. "Matched, no params" must be `{}`: just `return params;`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-keyset-tie', title: 'Posts vanish at page boundaries', difficulty: 3,
    prompt: 'The feed is sorted by `createdAt`, then `id`, and the cursor stores both. When two posts share a `createdAt` and a page ends after the first of them, the second post never appears on any page. Click the buggy line.',
    code: code`
      function feedPage(items, limit, after) {
        const rest = after === null
          ? items
          : items.filter((it) => it.createdAt > after.createdAt);
        const data = rest.slice(0, limit);
        const last = data[data.length - 1];
        const next = rest.length > limit ? { createdAt: last.createdAt, id: last.id } : null;
        return { data, next };
      }`,
    bugLines: [4],
    hints: ['The cursor stores an id. Is it used anywhere?', 'What about an item with the same timestamp but a larger id?'],
    explanation: 'Line 4 compares timestamps only, so every item that shares the cursor\'s timestamp is dropped, including the ones not yet shown. The filter must use the full total order: `it.createdAt > after.createdAt || (it.createdAt === after.createdAt && it.id > after.id)`.',
    skills: ['debugging', PAGE],
  }),
  spotEx({
    slug: 'spot-cursor-crash', title: 'A bad cursor is a 500',
    prompt: '`?cursor=garbage` makes the server answer 500 with a `SyntaxError` in the logs, but the contract says an invalid cursor is a 400 `INVALID_CURSOR`. Click the buggy line.',
    code: code`
      function cursorList(items, limit, cursor) {
        let afterId = null;
        if (cursor !== null) {
          const payload = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
          afterId = payload.lastId;
        }
        const rest = afterId === null ? items : items.filter((it) => it.id > afterId);
        return { data: rest.slice(0, limit) };
      }`,
    bugLines: [4],
    hints: ['Cursors come from clients. What does `JSON.parse` do with junk?'],
    explanation: 'Line 4 parses an untrusted token with no guard, so junk throws and becomes a 500. Decode inside `try/catch` (a `decodeCursor` that returns `null`), check that `lastId` is a number, and return the 400 envelope otherwise.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-coerce-blank', title: 'An empty page becomes page 0',
    prompt: '`?page=` (an empty value) coerces to `0`, and page 0 produces a negative offset. `coerceNumber("")` should return `null`. Click the buggy line.',
    code: code`
      function coerceNumber(value) {
        if (typeof value !== "string") return null;
        const n = Number(value);
        return Number.isFinite(n) ? n : null;
      }`,
    bugLines: [2],
    hints: ['What is `Number("")`?'],
    explanation: '`Number("")` and `Number("  ")` are both 0, which is finite, so they slip through. The guard on line 2 must also reject blank strings: `if (typeof value !== "string" || value.trim() === "") return null;`.',
    skills: ['debugging', VAL],
  }),
  spotEx({
    slug: 'spot-mass-assignment', title: 'A member promotes themselves',
    prompt: 'A member sends `PATCH /me` with `{ "displayName": "Ada", "isAdmin": true }` and becomes an admin. Click the buggy line.',
    code: code`
      function updateProfile(user, body) {
        const updated = { ...user, ...body };
        return { status: 200, body: { data: toPublic(updated) } };
      }`,
    bugLines: [2],
    hints: ['Who controls the keys of `body`?'],
    explanation: 'Line 2 copies every client-supplied key onto the model, which is mass assignment. Map the body through an explicit allowlist of patchable fields and reject unknown keys, as `patchResource` does.',
    skills: ['debugging', 'authorization'],
  }),
  spotEx({
    slug: 'spot-500-leak', title: 'A 500 that tells too much',
    prompt: 'An unexpected database failure returns `{ "error": { "code": "INTERNAL", "message": "SQLITE_ERROR: no such column: pass_hash (db/users.js:42)" } }` to the client. Click the buggy line.',
    code: code`
      function handleError(res, err) {
        const entry = TABLE[err.kind];
        if (entry === undefined) {
          res.status(500).json({ error: { code: "INTERNAL", message: err.message } });
          return;
        }
        res.status(entry.status).json({ error: { code: entry.code, message: err.message } });
      }`,
    bugLines: [4],
    hints: ['Who was an unexpected error\'s message written for?'],
    explanation: 'Line 4 forwards the raw message of an unknown error, exposing column names and file paths. Unknown failures must send the generic `"internal error"` and log the real error. Line 7 is fine: known domain errors carry messages written for clients.',
    skills: ['debugging', ERR],
  }),
  spotEx({
    slug: 'spot-401-vs-403', title: 'A login loop',
    prompt: 'A logged-in user tries to delete someone else\'s note. The client sees 401, sends them to the login screen, they log in again, and the loop repeats. Click the buggy line.',
    code: code`
      function deleteNote(user, note) {
        if (user === null) return { status: 401, code: "UNAUTHORIZED" };
        if (note.ownerId !== user.id) return { status: 401, code: "UNAUTHORIZED" };
        return { status: 204 };
      }`,
    bugLines: [3],
    hints: ['Does the server know who this user is?'],
    explanation: '401 means "we don\'t know who you are", which is correct on line 2. On line 3 the user is known and simply not allowed, which is 403 Forbidden (or 404 to hide the note\'s existence). Retrying login can never fix a 403.',
    skills: ['debugging', HTTP],
  }),
  spotEx({
    slug: 'spot-migration-drops', title: 'Migrated users lose their email',
    prompt: 'After running `migrateUserV1toV2` on stored users, every user still has a first and last name but has lost `id` and `email`. Click the buggy line.',
    code: code`
      function migrateUserV1toV2(user) {
        const idx = user.name.indexOf(" ");
        const firstName = idx === -1 ? user.name : user.name.slice(0, idx);
        const lastName = idx === -1 ? "" : user.name.slice(idx + 1);
        return { firstName, lastName };
      }`,
    bugLines: [5],
    hints: ['A migration must keep fields it does not know about.'],
    explanation: 'Line 5 builds the result from only the new fields, so everything else is dropped. Peel off `name` and spread the rest: `const { name, ...rest } = user;` and `return { ...rest, firstName, lastName };`.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-if-match-missing', title: 'Blind writes overwrite edits',
    prompt: 'A client that sends **no** `If-Match` header silently overwrites a newer edit. The contract says a missing `If-Match` is a 428. Click the buggy line.',
    code: code`
      function conditionalUpdate(resource, ifMatch, changes) {
        const current = '"v' + resource.version + '"';
        if (ifMatch !== undefined && ifMatch !== current) return { status: 412, resource };
        return { status: 200, resource: { ...resource, ...changes, version: resource.version + 1 } };
      }`,
    bugLines: [3],
    hints: ['What happens on line 3 when `ifMatch` is `undefined`?'],
    explanation: 'Line 3 skips the check entirely when the header is missing, so blind writes fall through to the update. Missing must be its own case first: `if (ifMatch === undefined) return { status: 428, resource };`, then the stale check.',
    skills: ['debugging', 'consistency'],
  }),
  spotEx({
    slug: 'spot-bucket-cap', title: 'An hour of idle becomes a flood',
    prompt: 'With `capacity: 10` and `refillPerSec: 1`, a client that was idle for an hour sends 3600 requests in a burst and every one is allowed. Click the buggy line.',
    code: code`
      function bucketStep(state, now, config) {
        const elapsed = Math.max(0, now - state.lastRefill);
        const tokens = state.tokens + (elapsed / 1000) * config.refillPerSec;
        if (tokens < 1) return { state: { tokens, lastRefill: now }, allowed: false };
        return { state: { tokens: tokens - 1, lastRefill: now }, allowed: true };
      }`,
    bugLines: [3],
    hints: ['What is `capacity` for?'],
    explanation: 'Line 3 refills without a ceiling, so idle time banks unlimited tokens. Capping with `Math.min(config.capacity, ...)` limits any burst to 10 requests while the refill rate still bounds the long-run rate.',
    skills: ['debugging', 'rate-limiting'],
  }),
]);

// ---------------------------------------------------------------- matching
const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a path and its shape, a request and its status code, a header and its job. API design is full of near-neighbors that are easy to confuse: 401 and 403, 412 and 428, offset and cursor, \`get\` and \`getAll\`, additive and breaking. Seeing them side by side is the fastest way to tell them apart.

### Worked example

Match each situation with its status code:

- A POST created a resource → 201
- A DELETE succeeded → 204
- Valid JSON failed business rules → 422

Start with the pair you are surest of. "Created" almost names its code, so place 201 first. A DELETE has nothing to return, which points to 204 No Content. That leaves 422 for business validation. Each pair you place narrows the remaining choices.

To check yourself afterward, say what the client does next for each pair: show the new resource, remove the row from the list, highlight the bad fields.

### Common mistakes

- Guessing early. Do the pairs you are sure of first, then reason about the rest.
- Matching on a shared word instead of the meaning. Several right-hand items mention "version" or "page"; read the whole phrase.
`, [
  matchEx({
    slug: 'match-path-shapes', title: 'Path shapes', difficulty: 1,
    prompt: 'Match each path with its shape in the collection/id grammar.',
    pairs: [['`/users`', 'A collection'], ['`/users/42`', 'One item'], ['`/users/42/posts`', 'A sub-collection of one item'], ['`/users/42/posts/7`', 'One item of a sub-collection'], ['`/files/a%2Fb`', 'One item whose id contains a slash']],
    hints: ['Count the segments: odd means collection, even means item.'],
    explanation: 'Paths alternate collection and id segments, so an even, non-zero count is an item. `%2F` is an encoded slash inside one id segment, not a boundary.',
    skills: [HTTP],
  }),
  matchEx({
    slug: 'match-pattern-results', title: 'What does the matcher return?', difficulty: 2,
    prompt: 'Match each `matchPattern(pattern, path)` call with its result.',
    pairs: [['`("/users/:id", "/users/42")`', '{ id: "42" }'], ['`("/users/:id", "/users/42/posts")`', 'null (segment counts differ)'], ['`("/health", "/health")`', '{} (matched, no params)'], ['`("/files/:name", "/files/a%2Fb")`', '{ name: "a/b" }'], ['`("/users/:id", "/teams/42")`', 'null (static segment differs)']],
    hints: ['Params are always decoded strings.'],
    explanation: 'Counts must agree, static segments must be equal, and each param captures one decoded segment as a string. An all-static match returns `{}` so callers can tell it from `null`.',
    skills: [HTTP],
  }),
  matchEx({
    slug: 'match-query-conventions', title: 'Query string contracts',
    prompt: 'Match each query string with the point it illustrates.',
    pairs: [['`?tag=a&tag=b`', 'Repeated keys, read with getAll'], ['`?fields=id,name`', 'A comma list to split and trim'], ['`?b=2&a=1`', 'Needs canonical ordering for caches'], ['`?perPgae=10`', 'A typo the contract should reject'], ['`?archived=false`', 'A string that needs explicit coercion']],
    hints: ['Every query value arrives as a string.'],
    explanation: 'List parameters pick one convention. Canonical ordering gives one cache key per meaning, unknown parameters should produce errors, and boolean-looking strings need explicit coercion because `Boolean("false")` is true.',
    skills: [VAL],
  }),
  matchEx({
    slug: 'match-offset-vs-cursor', title: 'Offset or cursor?',
    prompt: 'Match each statement with the pagination style it describes.',
    pairs: [['Can jump straight to page 7', 'Offset: position based'], ['Never repeats an item after an insert above', 'Cursor: relative to the last item seen'], ['Needs a total order such as (createdAt, id)', 'Keyset ordering requirement'], ['An offset hidden inside the token', 'Offset drift in disguise'], ['Token encoded as base64url JSON', 'Opaque cursor format']],
    hints: ['Cursors page from data, not from positions.'],
    explanation: 'Offset pagination allows random access but drifts when data moves. Cursors page relative to a stable key, which requires a total order. Putting an offset inside a cursor brings the drift back, and base64url keeps tokens URL-safe and opaque.',
    skills: [PAGE],
  }),
  matchEx({
    slug: 'match-sort-filter', title: 'Sort and filter grammar',
    prompt: 'Match each parameter with its meaning.',
    pairs: [['`sort=name`', 'Name ascending'], ['`sort=-created`', 'Newest first'], ['`sort=-created,name`', 'Newest first, ties broken by name'], ['`filter=price:lte:50`', 'Price at most 50'], ['`filter=status:in:a`', 'Status is one of the listed values']],
    hints: ['A leading minus means descending.'],
    explanation: 'Sort fields are applied in priority order, and `-` flips one field to descending. Filters parse into `{ field, op, value }` and are combined with AND.',
  }),
  matchEx({
    slug: 'match-coercion-results', title: 'Coercion results', difficulty: 2,
    prompt: 'Match each expression with its result.',
    pairs: [['`coerceNumber("42")`', '42'], ['`coerceNumber("")`', 'null'], ['`Number("")`', '0'], ['`Boolean("false")`', 'true'], ['`coerceBoolean("false")`', 'false']],
    hints: ['The built-in conversions are the booby-trapped ones.'],
    explanation: 'JavaScript turns `""` into 0 and every non-empty string into `true`. The explicit coercers return the honest value or `null`, so the caller can answer 400 instead of acting on a lie.',
    skills: [VAL],
  }),
  matchEx({
    slug: 'match-status-situations', title: 'Choosing a status code',
    prompt: 'Match each situation with its status code.',
    pairs: [['A POST created a resource', '201 Created'], ['A DELETE succeeded', '204 No Content'], ['Unique email already taken', '409 Conflict'], ['Valid JSON failed business rules', '422 Unprocessable Entity'], ['Logged in, but not allowed', '403 Forbidden'], ['No credentials were sent', '401 Unauthorized'], ['Too many requests; wait first', '429 Too Many Requests']],
    hints: ['401 means "who are you?"; 403 means "no".'],
    explanation: 'Each code tells the client what to do next: show the new resource, remove the row, pick another value, fix fields, stop, authenticate, or wait. Consistent choices let clients handle errors generically.',
    skills: [HTTP, ERR],
  }),
  matchEx({
    slug: 'match-evolution', title: 'Evolving an API',
    prompt: 'Match each change or technique with its consequence.',
    pairs: [['Add a new optional response field', 'Additive: old clients ignore it'], ['Rename `name` to `fullName`', 'Breaking: needs a version or alias window'], ['Store `schemaVersion` in payloads', 'Lets old data migrate lazily on read'], ['Serve both old and new field names', 'A deprecation window'], ['Reject a payload with a future version', 'Avoids silently misreading newer data']],
    hints: ['Removing or renaming anything a client reads is breaking.'],
    explanation: 'Additive changes are safe, while renames break existing clients unless both names are served for a while. A stored schema version drives a chain of pure migrations, and refusing unknown future versions is safer than guessing.',
    skills: ['data-transformation'],
  }),
  matchEx({
    slug: 'match-robustness-headers', title: 'Robustness headers',
    prompt: 'Match each header with its job.',
    pairs: [['`Idempotency-Key`', 'Lets a retried POST replay the first response'], ['`ETag`', 'Names the current version of a resource'], ['`If-Match`', 'Write only if the version is unchanged'], ['`If-None-Match`', 'Send a body only if it changed'], ['`Retry-After`', 'How long to wait before trying again'], ['`X-RateLimit-Remaining`', 'Requests left in the current budget']],
    hints: ['Two headers carry ETags back to the server, for different methods.'],
    explanation: 'Idempotency keys make retries safe, ETags with `If-Match` prevent lost updates, and `If-None-Match` enables 304s. `Retry-After` and rate-limit headers tell well-behaved clients how to pace themselves.',
    skills: [HTTP, 'idempotency'],
  }),
  matchEx({
    slug: 'match-gateway-jobs', title: 'Jobs of an API gateway',
    prompt: 'Match each gateway technique with the problem it solves.',
    pairs: [['Longest-prefix routing', 'Pick the service that owns a path'], ['Authenticate at the edge', 'Keep anonymous traffic away from services'], ['Request id propagation', 'Trace one call through every service log'], ['Per-tenant token buckets', 'Stop one customer starving the rest'], ['Translate v1 at the edge', 'Keep an old contract while services move on'], ['Per-shard cursor positions', 'Page through data merged from many shards']],
    hints: ['Each technique is a course lesson applied once, at the front door.'],
    explanation: 'The gateway reuses the course\'s pieces: route matching, error envelopes for 401s, token buckets keyed by tenant, migration functions, and keyset cursors that remember one position per shard.',
    skills: ['system-design'],
  }),
]);

// ---------------------------------------------------------------- worked examples
const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, and it works best when you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively. Each example in this lesson rebuilds one of the course's contract pieces: method-aware dispatch (404 or 405), a list endpoint with guardrails, a safe PATCH, a migration chain that refuses the future, the idempotency-key check, and a token bucket timeline.

### Worked example

Here is how to approach a checkpoint from the dispatch example. The routes are \`GET /users/:id\` and \`DELETE /users/:id\`, and the request is \`PATCH /users/42\`. The question: what status comes back?

1. Read the step: the path matches two patterns, but neither has the PATCH method.
2. Commit to a prediction: "404, because no route handles it" or "405, because the path exists".
3. Reveal the next step and compare. The difference between "this path does not exist" and "this path exists but not with that method" is exactly what the example teaches.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Reading the final code first. The steps explain why each check exists and why it sits where it does.
`, [
  varied({
    slug: 'worked-dispatch', title: 'Method-aware dispatch: 200, 405, or 404',
    prompt: 'Goal: `dispatch(routes, method, path)` returns `{ status: 200, name, params }` for the first route matching both path and method, `{ status: 405, allow }` when the path matches but no method does, and `{ status: 404 }` otherwise. Routes: `GET /users/me` (me), `GET /users/:id` (show), `DELETE /users/:id` (remove).',
    steps: [
      { text: 'Loop over the routes in order. For each, run `matchPattern(route.pattern, path)`; skip routes whose pattern does not match.',
        question: 'What should `GET /users/me` return?', options: ['`{ status: 200, name: "me", params: {} }`', '`{ status: 200, name: "show", params: { id: "me" } }`', '`{ status: 405, allow: ["GET"] }`'], answer: 0 },
      { text: 'The static `/users/me` route is listed first, and first match wins, so the request reaches `me` with empty params. Now try `PATCH /users/42`: both `/users/:id` routes match the path, but neither has the PATCH method.',
        question: 'What should `PATCH /users/42` return?', options: ['`{ status: 405, allow: ["DELETE", "GET"] }`', '`{ status: 404 }`', '`{ status: 200, name: "show", params: { id: "42" } }`'], answer: 0 },
      { text: 'The path exists, so 404 would be a lie. While looping, collect the methods of every route whose pattern matched into a `Set`. If nothing handled the request but the set is not empty, answer 405 with the sorted list.',
        question: 'What should `GET /teams` return?', options: ['`{ status: 404 }`', '`{ status: 405, allow: [] }`', '`{ status: 405, allow: ["DELETE", "GET"] }`'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction dispatch(routes, method, path) {\n  const allow = new Set();\n  for (const route of routes) {\n    const params = matchPattern(route.pattern, path);\n    if (params === null) continue;\n    if (route.method === method) return { status: 200, name: route.name, params };\n    allow.add(route.method);\n  }\n  if (allow.size > 0) return { status: 405, allow: [...allow].sort() };\n  return { status: 404 };\n}\n```\n\nNo pattern matched `/teams`, so the set is empty and the answer is 404.' },
    ],
    hints: ['"This path does not exist" and "this method is not supported here" are different answers.'],
    explanation: 'Dispatch separates three outcomes. A full match handles the request, a path match with the wrong method is 405 with an `Allow` list, and no path match is 404. Collecting methods in a Set makes the allow list de-duplicated and easy to sort.',
    skills: [HTTP],
  }),
  varied({
    slug: 'worked-list-endpoint', title: 'A list endpoint with guardrails',
    prompt: 'Goal: `listEndpoint(items, query)` reads raw `query.page` and `query.perPage` strings. Defaults are page 1 and 20 per page, `perPage` is capped at 100, and invalid values fall back to defaults. Return `{ data, meta }`.',
    steps: [
      { text: 'Query values are strings or missing. Parse with `Number.parseInt(query.page ?? "", 10)`, so a missing value becomes `NaN` instead of crashing.',
        question: 'What should `?page=0` or `?page=abc` become?', options: ['Page 1', 'An error response', 'Page 0'], answer: 0 },
      { text: 'This endpoint treats bad paging input as "use the default": `if (Number.isNaN(page) || page < 1) page = 1;`. The same pattern sets `perPage` to 20, and then `if (perPage > 100) perPage = 100;`.',
        question: 'Why cap `perPage` at all?', options: ['So one request cannot load a million rows', 'Because JSON arrays cannot hold more than 100 items', 'So the page links fit within the URL length limit'], answer: 0 },
      { text: 'Query parameters are untrusted input. With clean numbers, compute `totalPages = total === 0 ? 0 : Math.ceil(total / perPage)` and `start = (page - 1) * perPage`.',
        question: 'With 45 items and `?page=5&perPage=10`, what is `meta.hasNext`?', options: ['`false`', '`true`', '`undefined`, since page 5 is past the end'], answer: 0 },
      { text: 'Page 5 is the last of 5 pages, so `hasNext` is `5 < 5`, which is false. Final version:\n\n```js\nfunction listEndpoint(items, query) {\n  let page = Number.parseInt(query.page ?? "", 10);\n  if (Number.isNaN(page) || page < 1) page = 1;\n  let perPage = Number.parseInt(query.perPage ?? "", 10);\n  if (Number.isNaN(perPage) || perPage < 1) perPage = 20;\n  if (perPage > 100) perPage = 100;\n  const total = items.length;\n  const totalPages = total === 0 ? 0 : Math.ceil(total / perPage);\n  const start = (page - 1) * perPage;\n  return {\n    data: items.slice(start, start + perPage),\n    meta: { page, perPage, total, totalPages, hasPrev: page > 1, hasNext: page < totalPages },\n  };\n}\n```' },
    ],
    hints: ['Parse, apply defaults and caps, then do the math.'],
    explanation: 'Every paging value is parsed, defaulted, and clamped before use, so no query string can break the offset math or overload the database. The meta block gives clients everything they need to render page controls without guessing.',
    skills: [PAGE, VAL],
  }),
  varied({
    slug: 'worked-safe-patch', title: 'A safe PATCH',
    prompt: 'Goal: `patchResource(model, patch, allowed)` where `allowed` maps patchable DTO fields to `{ model, type }`, such as `{ displayName: { model: "display_name", type: "string" } }`. Any error means no update.',
    steps: [
      { text: 'A client sends `{ displayName: "Ada", isAdmin: true }`. Walk the patch keys in order and look each one up in `allowed`.',
        question: 'What happens to `isAdmin`?', options: ['An `unknown` field error', 'It is copied onto the model', 'It is silently dropped from the patch'], answer: 0 },
      { text: 'Unknown keys are errors, not silent drops, so the client learns its request was wrong and mass assignment is impossible. Next, a client sends `{ displayName: null }`.',
        question: 'Using honest `typeOf`, does `null` pass `type: "string"`?', options: ['No: `typeOf(null)` is `"null"`', 'Yes: `null` clears the stored field', 'Yes: `null` counts as an empty string'], answer: 0 },
      { text: 'Valid fields go into an `updates` object under their **model** names. Only after the loop, if there are no errors, are the updates applied.',
        question: 'For a valid patch, how is the new model built?', options: ['`{ ...model, ...updates }`', '`Object.assign(model, updates)`', '`model[rule.model] = value` inside the loop'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction patchResource(model, patch, allowed) {\n  const errors = [];\n  const updates = {};\n  for (const [field, value] of Object.entries(patch)) {\n    const rule = allowed[field];\n    if (rule === undefined) { errors.push({ field, code: "unknown" }); continue; }\n    if (typeOf(value) !== rule.type) { errors.push({ field, code: "type" }); continue; }\n    updates[rule.model] = value;\n  }\n  if (errors.length > 0) return { ok: false, errors };\n  return { ok: true, model: { ...model, ...updates } };\n}\n```\n\n`Object.assign` would mutate the stored model; the spread builds a new one.' },
    ],
    hints: ['The allowlist decides which keys may change and what they are called on the model.'],
    explanation: 'The allowlist both renames DTO fields to model fields and rejects anything else, which blocks mass assignment. Errors are collected for every field, and the update is all-or-nothing and non-mutating.',
    skills: [VAL, 'authorization'],
  }),
  varied({
    slug: 'worked-migration-chain', title: 'A migration chain that refuses the future',
    prompt: 'Goal: `migrateSettings(doc)` upgrades stored settings to version 3. v1 → v2 replaces `darkMode` (boolean) with `theme` (`"dark"` or `"light"`). v2 → v3 adds `fontSize: 14` when missing. Unknown versions return `{ ok: false, code }`.',
    steps: [
      { text: 'Read `doc.schemaVersion` first. A missing or non-integer version is `unknown-version`.',
        question: 'What should a doc with `schemaVersion: 4` return?', options: ['`{ ok: false, code: "too-new" }`', 'The doc unchanged', 'A copy migrated down to version 3'], answer: 0 },
      { text: 'This code does not know what version 4 means, so guessing could corrupt data. Refuse it. For known versions, copy the doc and apply each step **in sequence**.',
        question: 'A v1 doc arrives. Should the v2 → v3 step also run?', options: ['Yes, steps chain until the latest version', 'No, only one step runs per call', 'Only when the caller asks for v3 explicitly'], answer: 0 },
      { text: 'Each step is pure and bumps `schemaVersion`, so `if (cur.schemaVersion === 1)` then `if (cur.schemaVersion === 2)` runs both for an old doc. The v1 step must remove `darkMode` and keep every other field.',
        question: 'Which line performs the v1 step correctly?', options: ['`const { darkMode, ...rest } = cur; cur = { ...rest, theme: darkMode ? "dark" : "light", schemaVersion: 2 };`', '`cur = { theme: cur.darkMode ? "dark" : "light", schemaVersion: 2 };`', '`cur = { ...cur, darkMode: undefined, theme: cur.darkMode === true ? "dark" : "light", schemaVersion: 2 };`'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction migrateSettings(doc) {\n  const v = doc.schemaVersion;\n  if (!Number.isInteger(v) || v < 1) return { ok: false, code: "unknown-version" };\n  if (v > 3) return { ok: false, code: "too-new" };\n  let cur = { ...doc };\n  if (cur.schemaVersion === 1) {\n    const { darkMode, ...rest } = cur;\n    cur = { ...rest, theme: darkMode ? "dark" : "light", schemaVersion: 2 };\n  }\n  if (cur.schemaVersion === 2) {\n    cur = { ...cur, schemaVersion: 3 };\n    if (cur.fontSize === undefined) cur.fontSize = 14;\n  }\n  return { ok: true, value: cur };\n}\n```\n\nRebuilding the object from only the new fields would drop every unrelated setting.' },
    ],
    hints: ['A migration chain is function composition gated by the version number.'],
    explanation: 'Storing a schema version turns upgrades into a chain of small pure steps, each keeping unknown fields. Refusing future versions is safer than guessing, and chaining lets a v1 document reach v3 in one call.',
    skills: ['data-transformation'],
  }),
  varied({
    slug: 'worked-idempotency-check', title: 'Same key, different request',
    prompt: 'Goal: `checkIdempotency(records, key, payload)` decides whether to execute, replay, or reject. `records[key]` holds `{ payload, response }` from the first request with that key.',
    steps: [
      { text: 'A POST arrives with no `Idempotency-Key`, or with a key the server has never seen.',
        question: 'What should happen?', options: ['`{ action: "execute" }`', 'Reject it with 400 for the missing key', 'Replay the most recent stored response'], answer: 0 },
      { text: 'Nothing is known about it, so execute it (and the caller stores the response under the key, if there is one). Now the same key arrives again with an identical payload: the client\'s first response was lost on the network.',
        question: 'What should the server send?', options: ['The stored response, as a replay', 'A 409 Conflict', 'A fresh response from running it again'], answer: 0 },
      { text: 'Replay is success: the client finally receives the answer it missed, and the work is not repeated. Last case: the same key arrives with a **different** payload.',
        question: 'What should the server do?', options: ['Reject with 422 `IDEMPOTENCY_KEY_REUSED`', 'Replay the response stored for the first payload', 'Execute it and overwrite the stored record'], answer: 0 },
      { text: 'Replaying would answer a different question, and executing would break the key\'s promise. Final version:\n\n```js\nfunction checkIdempotency(records, key, payload) {\n  if (key === null || key === undefined || !(key in records)) return { action: "execute" };\n  const stored = records[key];\n  if (JSON.stringify(stored.payload) === JSON.stringify(payload)) {\n    return { action: "replay", response: stored.response };\n  }\n  return {\n    action: "reject",\n    status: 422,\n    body: { error: { code: "IDEMPOTENCY_KEY_REUSED", message: "idempotency key was used with a different request" } },\n  };\n}\n```' },
    ],
    hints: ['A key promises "this is the same operation", so the payload must match too.'],
    explanation: 'An idempotency key identifies one logical operation. Unknown keys execute, repeats with the same payload replay the stored response, and a reused key with a different payload is a client bug that deserves a clear error.',
    skills: ['idempotency'],
  }),
  varied({
    slug: 'worked-bucket-timeline', title: 'Tracing a token bucket',
    prompt: 'Goal: replay requests at `t = 0, 0, 0, 500, 1500` (ms) through `bucketStep` with `{ capacity: 2, refillPerSec: 1 }`, starting from `{ tokens: 2, lastRefill: 0 }`. Predict which requests are allowed.',
    steps: [
      { text: 'At t = 0 no time has passed, so no refill. The first request spends a token (2 → 1) and the second spends another (1 → 0).',
        question: 'Is the third request at t = 0 allowed?', options: ['No, 0 tokens left', 'Yes, the bucket refills instantly', 'Yes, a burst may exceed the capacity once'], answer: 0 },
      { text: 'Denied, with tokens still 0. At t = 500, half a second has passed: the refill credit is `0.5 * 1 = 0.5` tokens.',
        question: 'Is the request at t = 500 allowed?', options: ['No, but the 0.5 token is kept', 'Yes, the 0.5 rounds up to one token', 'No, and the 0.5 is thrown away'], answer: 0 },
      { text: 'Denied, and the state becomes `{ tokens: 0.5, lastRefill: 500 }`. The fractional token is the schedule for the next allow.',
        question: 'At t = 1500, how many tokens are available before spending?', options: ['1.5', '1', '2.5'], answer: 0 },
      { text: '0.5 + (1000 / 1000) * 1 = 1.5, so the last request is allowed and leaves 0.5. Result: `[true, true, false, false, true]`. Because `now` is a parameter, this whole timeline replays in a test with no clock and no waiting.' },
    ],
    hints: ['Refill is continuous and fractional, and it is capped at capacity.'],
    explanation: 'The bucket allows a burst of 2, then refills at 1 token per second. Keeping fractional tokens and advancing `lastRefill` on every step makes the schedule exact, and injecting time makes the behavior deterministic.',
    skills: ['rate-limiting'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
