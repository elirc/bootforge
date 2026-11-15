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
  flashcard({ slug: 'card-params-strings', front: 'What type is `req.params.id` after matching `/users/:id` against `/users/42`?', back: 'Always a **string**: `"42"`. Compare with `String(u.id) === req.params.id` or convert explicitly.', explanation: 'Paths are text. Comparing a number id with `===` to a string param never matches and turns every lookup into a 404.' }),
  flashcard({ slug: 'card-route-order', front: 'Why must `/users/me` be registered before `/users/:id` in a first-match router?', back: 'Otherwise `/users/:id` matches first and captures `id: "me"`. Order static routes first, or sort by **specificity** (count of static segments).', explanation: 'First-match-wins makes order part of the routing logic, so specific routes must come before general ones.' }),
  flashcard({ slug: 'card-list-conventions', front: 'Name the two conventions for list-valued query parameters.', back: '**Repeated keys**: `?tag=a&tag=b`, read with `getAll`. **Comma lists**: `?fields=id,name`, split on commas, trim, and drop empties.', explanation: 'Pick one per parameter and document it. `get` on a repeated key silently returns only the first value.', skills: [VAL] }),
  flashcard({ slug: 'card-canonical-query', front: 'Why emit a canonical query string with sorted keys?', back: '`?a=1&b=2` and `?b=2&a=1` mean the same thing but are different strings, so caches store them separately. Sorting keys gives one URL per meaning.', explanation: 'Canonical URLs raise cache hit rates and make logs easier to compare.', skills: ['caching'] }),
  flashcard({ slug: 'card-offset-math', front: 'Give the start index and the page count for offset pagination.', back: 'Start is `(page - 1) * perPage`, because pages are 1-based but `slice` is 0-based. Page count is `Math.ceil(total / perPage)`, so 45 items at 10 per page is 5 pages.', explanation: 'Forgetting `- 1` skips the first page; using `Math.floor` hides the last partial page.', skills: [PAGE] }),
  flashcard({ slug: 'card-offset-drift', front: 'Why do offset pages repeat or skip items in production?', back: 'If an item is inserted or deleted between two requests, every later item shifts position. The next page then repeats an item (after an insert) or skips one (after a delete).', explanation: 'Offsets page by position, and positions move when the data moves.', skills: [PAGE, 'consistency'] }),
  flashcard({ slug: 'card-opaque-cursor', front: 'What makes a cursor **opaque**, and why encode it with base64url?', back: 'The client never parses or builds it; it just sends it back. base64url uses `-` and `_` and no `=` padding, so the token rides in a query string without escaping.', explanation: 'Opacity leaves the server free to change what the cursor contains, and a decode failure maps to a clean 400.', skills: [PAGE] }),
  flashcard({ slug: 'card-total-order', front: 'Why does keyset pagination on `createdAt` need a tie-breaker such as `id`?', back: 'Several items can share a timestamp. "After X" is only well-defined on a **total order**, so the cursor stores `(createdAt, id)` and compares both.', explanation: 'Without the tie-breaker, items that share the boundary timestamp get skipped or duplicated.', skills: [PAGE] }),
  flashcard({ slug: 'card-sort-grammar', front: 'What does `sort=-created,name` mean, and why not compare with subtraction?', back: 'Newest first, ties broken by name ascending. Subtraction only works for numbers: `"b" - "a"` is `NaN`, so use `<` and `>` and return -1, 1, or 0.', explanation: 'A comparator walks the fields in priority order and the first difference decides. Copy the array before sorting, because `sort` mutates.', skills: [HTTP] }),
  flashcard({ slug: 'card-collect-errors', front: 'Name two rules that make a schema validator client-friendly.', back: '**Collect every error** before responding, instead of stopping at the first. Make errors **data**: `{ field, code }`, so a form can highlight each field.', explanation: 'Fix-one-resubmit loops waste round trips, and machine-readable codes outlive reworded messages.', skills: [VAL] }),
  flashcard({ slug: 'card-type-gates', front: 'Why must the type check run before `min` or `enum` checks on a field?', back: 'Comparing a wrong-typed value is meaningless: `"x" < 13` is `false`, so a `min` check would silently pass nonsense. If the type is wrong, report `type` and skip the rest of that field.', explanation: 'The type check gates every later rule for the same field.', skills: [VAL, 'type-narrowing'] }),
  flashcard({ slug: 'card-coerce-traps', front: 'What do `Number("")` and `Boolean("false")` return, and what should an API do instead?', back: '`0` and `true`. Both are wrong for query values. Coerce explicitly and return `null` on failure: blank strings are not numbers, and only `"true"`/`"1"` and `"false"`/`"0"` are booleans.', explanation: 'A sentinel like `null` lets the caller report a 400 instead of acting on a wrong value.', skills: [VAL] }),
  flashcard({ slug: 'card-mass-assignment', front: 'What is **mass assignment**, and how does a DTO allowlist prevent it?', back: 'A client sends extra fields like `"isAdmin": true` and code such as `{ ...model, ...req.body }` copies them onto the model. Mapping inbound DTOs through an explicit allowlist rejects unknown fields.', explanation: 'Allowlists work in both directions: outbound they stop leaks, inbound they stop privilege escalation.', skills: [VAL, 'authorization'] }),
  flashcard({ slug: 'card-400-vs-422', front: 'In this course, when do you answer 400 and when 422?', back: '**400** when the request is malformed at the protocol level: unparseable JSON, an invalid cursor. **422** when the JSON is well-formed but fails business validation, such as an email that is too short.', explanation: 'Some APIs use 400 for both. What matters is one rule applied everywhere.', skills: [HTTP, ERR] }),
  flashcard({ slug: 'card-retryable', front: 'Which status codes does the course treat as retryable, and why not 500?', back: '**408, 429, 502, 503, 504**: timing and infrastructure problems that are plausibly transient. A 500 usually means a bug, and blindly retrying a POST on 500 can double-charge.', explanation: 'Retrying an unchanged request only helps when the failure was about timing, not about the request.', skills: ['reliability'] }),
  flashcard({ slug: 'card-envelope-rules', front: 'What are the three rules of the error envelope?', back: '`code` is a stable SCREAMING_SNAKE string clients branch on. `details` is optional structured data, such as validation fields. Unknown failures say nothing true: `{ code: "INTERNAL", message: "internal error" }`.', explanation: 'One shape means one client error handler, and a generic 500 keeps stack traces and SQL out of responses.', skills: [ERR] }),
  flashcard({ slug: 'card-additive-breaking', front: 'Which API changes are additive, and which are breaking?', back: '**Additive** (safe): a new optional request field, a new response field, a new endpoint. **Breaking**: renaming or removing a field, changing a type, making an optional field required, changing what an error code means.', explanation: 'Breaking changes need a new version or a migration window where both shapes work.', skills: [HTTP] }),
  flashcard({ slug: 'card-idempotency-key', front: 'How does an idempotency key make retrying a POST safe?', back: 'The client sends a unique key per logical operation. The server stores `key → first response` and **replays** that response for a repeat, without redoing the work. Replay is a success, not an error.', explanation: 'If the same key arrives with a different payload, the server rejects it (422) instead of replaying the wrong answer.', skills: ['idempotency'] }),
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
    slug: 'parsons-normalize-path', title: 'Normalize a path', difficulty: 1,
    prompt: 'Arrange the lines into `normalizePath(path)`, so `"/users//42/"` becomes `"/users/42"` and `""` becomes `"/"`.',
    lines: ['function normalizePath(path) {', '  const segs = path.split("/").filter(Boolean);', '  if (segs.length === 0) return "/";', '  return "/" + segs.join("/");', '}'],
    distractors: ['  return "/" + segs.join("/") + "/";'],
    hints: ['`filter(Boolean)` removes the empty strings that doubled and trailing slashes produce.'],
    explanation: 'Splitting and filtering gives clean segments, the empty case returns the root, and joining with one leading slash gives a single canonical form. The distractor adds a trailing slash, so `/users` and `/users/` would still differ.',
    skills: [HTTP],
  }),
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
    slug: 'parsons-parse-query', title: 'Fold repeated keys into arrays',
    prompt: 'Arrange the lines into `parseQuery(qs)`, so `"tag=a&tag=b&q=x"` becomes `{ tag: ["a", "b"], q: "x" }`.',
    lines: ['function parseQuery(qs) {', '  const out = {};', '  for (const [key, value] of new URLSearchParams(qs)) {', '    if (!(key in out)) out[key] = value;', '    else if (Array.isArray(out[key])) out[key].push(value);', '    else out[key] = [out[key], value];', '  }', '  return out;', '}'],
    hints: ['First sighting: a string. Second sighting: promote to an array. Later sightings: push.'],
    explanation: '`URLSearchParams` yields decoded `[key, value]` pairs in order. A new key is stored as a string, an existing array gets the value pushed, and an existing string is promoted to a two-element array.',
    skills: [VAL],
  }),
  parsonsEx({
    slug: 'parsons-page-slice', title: 'One page of items', difficulty: 1,
    prompt: 'Arrange the lines into `pageSlice(items, page, perPage)`, where page 1 is the first page.',
    lines: ['function pageSlice(items, page, perPage) {', '  const start = (page - 1) * perPage;', '  return items.slice(start, start + perPage);', '}'],
    distractors: ['  const start = page * perPage;'],
    hints: ['Pages are 1-based; array indexes are 0-based.'],
    explanation: 'Page 1 must start at index 0, so the start is `(page - 1) * perPage`. `slice` never throws past the end, so a page beyond the data just returns `[]`. The distractor skips the entire first page.',
    skills: [PAGE],
  }),
  parsonsEx({
    slug: 'parsons-keyset-page', title: 'Keyset page after an id',
    prompt: 'Arrange the lines into `keysetPage(items, limit, afterId)`. Items are sorted by unique `id`. Return `{ data, nextAfterId }`, where `nextAfterId` is the last returned id when more items remain, else `null`.',
    lines: ['function keysetPage(items, limit, afterId) {', '  const rest = afterId === null ? items : items.filter((it) => it.id > afterId);', '  const data = rest.slice(0, limit);', '  const last = data[data.length - 1];', '  return { data, nextAfterId: rest.length > limit ? last.id : null };', '}'],
    distractors: ['  const rest = afterId === null ? items : items.filter((it) => it.id >= afterId);'],
    hints: ['Should the item with id `afterId` appear again on the next page?'],
    explanation: 'The filter keeps only items strictly after the cursor, the slice takes one page, and the next cursor is the last id returned when there is more. The `>=` distractor repeats the boundary item at the top of every page.',
    skills: [PAGE],
    reviewOf: 'api-design/practice-lab/spot-the-bug/spot-keyset-tie',
  }),
  parsonsEx({
    slug: 'parsons-decode-cursor', title: 'Decode an untrusted cursor',
    prompt: 'Arrange the lines into `decodeCursor(cursor)`, which returns the decoded payload, or `null` for anything that is not valid base64url JSON. It must never throw.',
    lines: ['function decodeCursor(cursor) {', '  try {', '    const json = Buffer.from(cursor, "base64url").toString("utf8");', '    return JSON.parse(json);', '  } catch {', '    return null;', '  }', '}'],
    distractors: ['    return JSON.parse(cursor);'],
    hints: ['A cursor is JSON inside base64url, so two steps undo it.'],
    explanation: 'Decoding reverses the two encoding steps: base64url to text, then JSON to an object. Wrapping both in `try` turns garbage cursors into `null`, which the endpoint maps to a 400. The distractor skips the base64url step and fails on every real cursor.',
    skills: [PAGE, 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-compare-by', title: 'A multi-field comparator',
    prompt: 'Arrange the lines into `compareBy(fields)`, where `fields` is `[{ field, dir }]` in priority order. It must work for strings as well as numbers.',
    lines: ['function compareBy(fields) {', '  return (a, b) => {', '    for (const { field, dir } of fields) {', '      const diff = a[field] < b[field] ? -1 : a[field] > b[field] ? 1 : 0;', '      if (diff !== 0) return dir === "desc" ? -diff : diff;', '    }', '    return 0;', '  };', '}'],
    distractors: ['      const diff = a[field] - b[field];'],
    hints: ['What is `"b" - "a"`?', 'Only a tie on this field should fall through to the next one.'],
    explanation: 'Comparing with `<` and `>` works for strings and numbers. The first field with a difference decides, flipped for `desc`, and only a full tie returns 0. The subtraction distractor gives `NaN` for strings and scrambles the sort.',
    skills: [HTTP],
  }),
  parsonsEx({
    slug: 'parsons-validate-age', title: 'Required, then type, then range',
    prompt: 'Arrange the lines into `validateAge(value)`. A missing value reports `required`, a non-integer reports `type`, an integer below 13 reports `min`, and a valid age returns `[]`. Report only the first problem.',
    lines: ['function validateAge(value) {', '  if (value === undefined) return [{ field: "age", code: "required" }];', '  if (!Number.isInteger(value)) return [{ field: "age", code: "type" }];', '  if (value < 13) return [{ field: "age", code: "min" }];', '  return [];', '}'],
    hints: ['`undefined` also fails `Number.isInteger`. Which error should it get?', 'A range check is meaningless on the wrong type.'],
    explanation: 'Required must come first, or a missing value would be reported as a type error. The type check gates the range check, because comparing a string with 13 proves nothing. Only a value that passes all three returns an empty list.',
    skills: [VAL],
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
    slug: 'fill-path-segments', title: 'Split, then decode',
    prompt: 'Complete `pathSegments` so `pathSegments("/files/a%2Fb/")` returns `["files", "a/b"]`.',
    template: 'function pathSegments(path) {\n  return path.split("/").___(Boolean).map(___);\n}',
    blanks: [['filter'], ['decodeURIComponent']],
    hints: ['Empty strings come from the leading and trailing slashes.', 'Decode each segment only after splitting.'],
    explanation: '`filter(Boolean)` drops the empty strings produced by leading, trailing, and doubled slashes. Decoding each segment after the split turns `a%2Fb` back into `a/b` without creating a new segment boundary.',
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
    slug: 'fill-get-all', title: 'Read a repeated parameter', difficulty: 1,
    prompt: 'Complete the line so `?tag=sale&tag=new` gives `["sale", "new"]`, not just `"sale"`.',
    template: 'const params = new URLSearchParams("tag=sale&tag=new");\nconst tags = params.___("tag");',
    blanks: [['getAll']],
    hints: ['`get` returns only the first value.'],
    explanation: '`getAll` returns every value for a repeated key, in order. `get` silently returns the first one, which is a common source of "the second filter is ignored" bugs.',
    skills: [VAL],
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
    slug: 'fill-page-math', title: 'Offset pagination math',
    prompt: 'Complete the two lines so page 1 starts at index 0 and 45 items at 10 per page gives 5 pages.',
    template: 'const start = (page ___ 1) * perPage;\nconst totalPages = total === 0 ? 0 : Math.___(total / perPage);',
    blanks: [['-'], ['ceil']],
    hints: ['Pages are 1-based but `slice` is 0-based.', 'A partial last page still counts as a page.'],
    explanation: 'Subtracting 1 converts the human page number to a 0-based offset. `Math.ceil` rounds up, so the 5 leftover items get their own page.',
    skills: [PAGE],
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
    slug: 'fill-tie-breaker', title: 'Keyset with a tie-breaker',
    prompt: 'Items are sorted by `createdAt`, then `id`. Complete the filter so it keeps exactly the items after the cursor `after = { createdAt, id }`, including items that share the cursor\'s timestamp but have a larger id.',
    template: 'items.filter((it) =>\n  it.createdAt > after.createdAt ||\n  (it.createdAt ___ after.createdAt && it.id ___ after.id));',
    blanks: [['===', '=='], ['>']],
    hints: ['The second clause handles a tie on the timestamp.', 'The cursor item itself must not appear again.'],
    explanation: 'The first clause takes every later timestamp. The second handles ties: same timestamp, larger id. Using `>` on the id excludes the cursor item, so nothing is repeated or skipped at the boundary.',
    skills: [PAGE],
  }),
  fillEx({
    slug: 'fill-sort-copy', title: 'Sort without mutating', difficulty: 1,
    prompt: 'Complete `sortItems` so the caller\'s array keeps its original order.',
    template: 'function sortItems(items, cmp) {\n  return [___items].sort(cmp);\n}',
    blanks: [['...']],
    hints: ['`sort` reorders the array it is called on.'],
    explanation: 'Spreading into a new array gives `sort` a copy to reorder. Sorting the input directly would change a list that other requests or a cache may still be using.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-type-of', title: 'An honest typeof',
    prompt: 'Complete `typeOf` so it returns `"null"` for null, `"array"` for arrays, and the `typeof` result otherwise.',
    template: 'function typeOf(value) {\n  if (value === ___) return "null";\n  if (Array.___(value)) return "array";\n  return typeof value;\n}',
    blanks: [['null'], ['isArray']],
    hints: ['`typeof` reports `"object"` for both of these cases.'],
    explanation: 'Raw `typeof` calls both `null` and arrays `"object"`, so a schema validator needs these two checks before falling back to `typeof`. Otherwise `{ address: null }` would pass an object type check.',
    skills: [VAL, 'type-narrowing'],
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
    slug: 'fill-send-error', title: 'Send an error envelope', difficulty: 1,
    prompt: 'Complete the handler line so it sends a 404 with the standard envelope through the `res` recorder.',
    template: 'res.___(404).___({ error: { code: "NOT_FOUND", message: "user not found" } });',
    blanks: [['status'], ['json']],
    hints: ['One method sets the code and returns `res`; the other sends the body.'],
    explanation: '`res.status(404)` sets the code and returns `res`, so `.json(...)` can be chained to send the body. The envelope shape `{ error: { code, message } }` is the same for every error the API emits.',
    skills: [ERR],
  }),
  fillEx({
    slug: 'fill-idempotent-step', title: 'Replay a known key',
    prompt: 'Complete `idempotentStep` so a repeated key returns the **stored** response and reports that it was replayed.',
    template: 'function idempotentStep(store, key, response) {\n  if (key ___ store) {\n    return { store: { ...store }, response: store[key], replayed: ___ };\n  }\n  return { store: { ...store, [key]: response }, response, replayed: false };\n}',
    blanks: [['in'], ['true']],
    hints: ['Check whether the key has been seen, not whether its value is truthy.'],
    explanation: 'The `in` check asks whether the key exists. A known key returns the first response, which is THE answer, and the new one is discarded. Both branches build a new store instead of mutating.',
    skills: ['idempotency'],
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
  fillEx({
    slug: 'fill-vocab-pagination', title: 'Pagination vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Paging by page number and position is ___ pagination. Paging relative to the last item the client saw is cursor or ___ pagination. A cursor the client must never parse or build is called ___.',
    blanks: [['offset'], ['keyset'], ['opaque']],
    hints: ['These terms come from the Pagination, Filtering & Sorting module.'],
    explanation: 'Offset pagination is simple but drifts when data moves. Keyset (cursor) pagination pages from a stable position in a total order. Keeping cursors opaque lets the server change their encoding freely.',
    skills: [PAGE],
  }),
  fillEx({
    slug: 'fill-vocab-contracts', title: 'Contract vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Copying client fields such as isAdmin straight onto a model is called mass ___. The object shaped for JSON, separate from the database model, is a data transfer ___. Adding a new optional field to a response is an ___ change, so existing clients keep working.',
    blanks: [['assignment'], ['object'], ['additive']],
    hints: ['DTO stands for the second phrase.'],
    explanation: 'Mass assignment is prevented by inbound allowlists. DTOs (data transfer objects) decouple the public contract from storage. Additive changes are safe because well-behaved clients ignore fields they do not recognize.',
    skills: [VAL],
  }),
  fillEx({
    slug: 'fill-vocab-robustness', title: 'Robustness vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A request that leaves the server in the same state whether it runs once or twice is ___. A write sends the version it edited in the If-___ header. The rate-limiting algorithm with a capacity and a refill rate is the token ___.',
    blanks: [['idempotent'], ['match'], ['bucket']],
    hints: ['These terms come from the Evolution & Robustness module.'],
    explanation: 'Idempotency is what makes retries safe; idempotency keys extend it to POST. `If-Match` carries the ETag for optimistic concurrency. The token bucket allows bursts up to capacity while bounding the long-run rate.',
    skills: ['idempotency'],
  }),
  fillEx({
    slug: 'fill-vocab-gateway', title: 'Gateway vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'The single front door in front of many internal services is an API ___. It picks the owning service by the longest matching path ___. An id attached to a call and passed to every service, so one request can be traced through all their logs, is a request ___.',
    blanks: [['gateway'], ['prefix'], ['id', 'identifier']],
    hints: ['These terms come from the systems view lesson.'],
    explanation: 'The gateway applies routing, authentication, rate limiting, and version translation once at the edge. Longest-prefix routing picks the most specific service. A request id ties together the log lines one call produces across services.',
    skills: ['system-design'],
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
    slug: 'spot-decode-whole', title: 'An encoded slash becomes a boundary',
    prompt: '`pathSegments("/files/a%2Fb")` returns `["files", "a", "b"]` instead of `["files", "a/b"]`. Click the buggy line.',
    code: code`
      function pathSegments(path) {
        return decodeURIComponent(path)
          .split("/")
          .filter(Boolean);
      }`,
    bugLines: [2],
    hints: ['When does `%2F` turn back into `/`: before or after the split?'],
    explanation: 'Line 2 decodes the whole path before splitting, so the encoded slash becomes a real one and creates a new segment. Split first, then decode each segment: `path.split("/").filter(Boolean).map(decodeURIComponent)`.',
    skills: ['debugging'],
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
    slug: 'spot-route-order', title: '/users/me loads user "me"',
    prompt: '`findRoute(routes, "/users/me")` returns `{ name: "showUser", params: { id: "me" } }`, and the handler looks up a user whose id is `"me"`. `findRoute` returns the first match. Click the two buggy lines.',
    code: code`
      const routes = [
        { pattern: "/users/:id", name: "showUser" },
        { pattern: "/users/me", name: "currentUser" },
      ];`,
    bugLines: [2, 3],
    hints: ['Both patterns match `/users/me`. Which one is checked first?'],
    explanation: 'With first-match-wins, the general `/users/:id` on line 2 captures `me` before the static route on line 3 is ever tried. Swapping the two entries, or sorting routes by specificity, fixes it.',
    skills: ['debugging', HTTP],
  }),
  spotEx({
    slug: 'spot-param-string', title: 'Every user is not found', difficulty: 1,
    prompt: 'User ids are numbers. `GET /users/1` returns 404 even though user 1 exists. Click the buggy line.',
    code: code`
      function getUser(req, users) {
        const user = users.find((u) => u.id === req.params.id);
        if (user === undefined) return { status: 404 };
        return { status: 200, body: { data: user } };
      }`,
    bugLines: [2],
    hints: ['What type is a captured route parameter?'],
    explanation: 'Captured params are always strings, so line 2 compares `1 === "1"`, which is false for every user. Compare like with like: `String(u.id) === req.params.id`.',
    skills: ['debugging', 'type-narrowing'],
  }),
  spotEx({
    slug: 'spot-get-vs-getall', title: 'The second tag is ignored', difficulty: 1,
    prompt: '`selectedTags("tag=sale&tag=new")` returns `["sale"]` instead of `["sale", "new"]`. Click the buggy line.',
    code: code`
      function selectedTags(qs) {
        const params = new URLSearchParams(qs);
        const tags = [params.get("tag")];
        return tags.filter(Boolean);
      }`,
    bugLines: [3],
    hints: ['Which `URLSearchParams` method returns every value for a key?'],
    explanation: '`get` returns only the first value of a repeated key. Line 3 should use `params.getAll("tag")`, which already returns an array (empty when the key is absent).',
    skills: ['debugging', VAL],
  }),
  spotEx({
    slug: 'spot-page-start', title: 'Page 1 shows the second page', difficulty: 1,
    prompt: '`pageSlice(items, 1, 20)` returns items at indexes 20 to 39, and the first 20 items are never shown. Click the buggy line.',
    code: code`
      function pageSlice(items, page, perPage) {
        const start = page * perPage;
        return items.slice(start, start + perPage);
      }`,
    bugLines: [2],
    hints: ['Pages are 1-based. Indexes are not.'],
    explanation: 'Line 2 treats the 1-based page number as 0-based, so page 1 starts at 20. The start must be `(page - 1) * perPage`.',
    skills: ['debugging', PAGE],
  }),
  spotEx({
    slug: 'spot-total-pages', title: 'The last items are unreachable',
    prompt: 'With 45 items and 10 per page, page 4 reports `hasNext: false`, so clients never request page 5. Click the buggy line.',
    code: code`
      function pageMeta(total, page, perPage) {
        const totalPages = Math.floor(total / perPage);
        return { page, perPage, total, totalPages, hasNext: page < totalPages };
      }`,
    bugLines: [2],
    hints: ['What is `45 / 10`, and how should a partial page count?'],
    explanation: '`Math.floor(4.5)` is 4, so the partial fifth page disappears from the meta. The wrong `hasNext` on line 3 is a consequence; the cause is line 2, which should use `Math.ceil`.',
    skills: ['debugging', PAGE],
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
    slug: 'spot-compare-desc', title: 'Every sort is backwards',
    prompt: '`sort=name` lists names from Z to A, and `sort=-name` lists them from A to Z. Click the two buggy lines.',
    code: code`
      function compareBy(fields) {
        return (a, b) => {
          for (const { field, dir } of fields) {
            if (a[field] < b[field]) return dir === "desc" ? -1 : 1;
            if (a[field] > b[field]) return dir === "desc" ? 1 : -1;
          }
          return 0;
        };
      }`,
    bugLines: [4, 5],
    hints: ['For ascending order, what should a comparator return when `a < b`?'],
    explanation: 'An ascending comparator returns -1 when `a < b`. Lines 4 and 5 have the signs swapped in both branches, so every direction is reversed. They should read `dir === "desc" ? 1 : -1` and `dir === "desc" ? -1 : 1`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-required-falsy', title: 'Zero is missing',
    prompt: 'An order body `{ quantity: 0, giftWrap: false }` is rejected with `required` errors for both fields, even though both were sent. Click the buggy line.',
    code: code`
      function checkRequired(body, fields) {
        const errors = [];
        for (const field of fields) {
          if (!body[field]) errors.push({ field, code: "required" });
        }
        return errors;
      }`,
    bugLines: [4],
    hints: ['Which values make `!value` true?'],
    explanation: 'Line 4 treats every falsy value as missing, so `0` and `false` fail. Required means present: check `body[field] === undefined || body[field] === null`, and leave range rules to separate checks.',
    skills: ['debugging', VAL],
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
    slug: 'match-offset-math', title: 'Offset pagination math', difficulty: 2,
    prompt: 'Match each scenario with its result.',
    pairs: [['Start index for page 1, 20 per page', '0'], ['Start index for page 3, 20 per page', '40'], ['Page count for 45 items, 10 per page', '5'], ['Page count for 0 items', '0 pages'], ['`slice` for page 999 of 3', 'An empty array, no error']],
    hints: ['Start is `(page - 1) * perPage`; page count rounds up.'],
    explanation: 'Subtracting 1 maps human page numbers to 0-based offsets. `Math.ceil` gives the partial last page its own page, an empty collection has 0 pages, and `slice` past the end returns `[]`.',
    skills: [PAGE],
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
    slug: 'match-validation-codes', title: 'Validation error codes',
    prompt: 'Match each problem with the error code the validator reports.',
    pairs: [['A required field is absent', 'required'], ['`"x"` sent for an integer field', 'type'], ['Age 10 when the rule says min 13', 'min'], ['Role `"owner"` when only admin or member are allowed', 'enum'], ['An inbound DTO field with no mapping', 'unknown']],
    hints: ['Type is checked before range or enum.'],
    explanation: 'Each failed rule becomes `{ field, code }`, so clients can highlight fields and branch on codes. Unknown inbound fields are rejected to block mass assignment.',
    skills: [VAL],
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

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively. Each example in this lesson rebuilds one of the course's larger pieces: method-aware dispatch, a list endpoint, cursor pagination, the filter-sort-paginate pipeline, a schema validator, a safe PATCH, the edge error handler, a retry planner, a migration chain, idempotent creation, a token bucket timeline, and a gateway step.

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
        question: 'What should `GET /users/me` return?', options: ['`{ status: 200, name: "me", params: {} }`', '`{ status: 200, name: "show", params: { id: "me" } }`'], answer: 0 },
      { text: 'The static `/users/me` route is listed first, and first match wins, so the request reaches `me` with empty params. Now try `PATCH /users/42`: both `/users/:id` routes match the path, but neither has the PATCH method.',
        question: 'What should `PATCH /users/42` return?', options: ['`{ status: 405, allow: ["DELETE", "GET"] }`', '`{ status: 404 }`'], answer: 0 },
      { text: 'The path exists, so 404 would be a lie. While looping, collect the methods of every route whose pattern matched into a `Set`. If nothing handled the request but the set is not empty, answer 405 with the sorted list.',
        question: 'What should `GET /teams` return?', options: ['`{ status: 404 }`', '`{ status: 405, allow: [] }`'], answer: 0 },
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
        question: 'Why cap `perPage` at all?', options: ['So `?perPage=1000000` cannot ask the database for a million rows', 'Because JSON cannot hold more than 100 items'], answer: 0 },
      { text: 'Query parameters are untrusted input. With clean numbers, compute `totalPages = total === 0 ? 0 : Math.ceil(total / perPage)` and `start = (page - 1) * perPage`.',
        question: 'With 45 items and `?page=5&perPage=10`, what is `meta.hasNext`?', options: ['`false`', '`true`'], answer: 0 },
      { text: 'Page 5 is the last of 5 pages, so `hasNext` is `5 < 5`, which is false. Final version:\n\n```js\nfunction listEndpoint(items, query) {\n  let page = Number.parseInt(query.page ?? "", 10);\n  if (Number.isNaN(page) || page < 1) page = 1;\n  let perPage = Number.parseInt(query.perPage ?? "", 10);\n  if (Number.isNaN(perPage) || perPage < 1) perPage = 20;\n  if (perPage > 100) perPage = 100;\n  const total = items.length;\n  const totalPages = total === 0 ? 0 : Math.ceil(total / perPage);\n  const start = (page - 1) * perPage;\n  return {\n    data: items.slice(start, start + perPage),\n    meta: { page, perPage, total, totalPages, hasPrev: page > 1, hasNext: page < totalPages },\n  };\n}\n```' },
    ],
    hints: ['Parse, apply defaults and caps, then do the math.'],
    explanation: 'Every paging value is parsed, defaulted, and clamped before use, so no query string can break the offset math or overload the database. The meta block gives clients everything they need to render page controls without guessing.',
    skills: [PAGE, VAL],
  }),
  varied({
    slug: 'worked-cursor-list', title: 'From offset drift to a cursor endpoint',
    prompt: 'Goal: understand why offsets drift, then build `cursorList(items, limit, cursor)` over items sorted by unique `id`. An invalid cursor returns the `INVALID_CURSOR` error; otherwise return `{ data, nextCursor }`.',
    steps: [
      { text: 'A client reads page 1 of a newest-first feed: items 1 to 20. Before it asks for page 2, a new item is inserted at the top.',
        question: 'What does page 2 (offset 20) start with now?', options: ['The item the client just saw at position 20', 'The item that was at position 21 before'], answer: 0 },
      { text: 'Everything shifted down one, so position 21 now holds the old item 20: a duplicate. A cursor fixes this by asking for "items after id X", which stays correct whatever is inserted. The cursor is base64url JSON such as `{ lastId: 42 }`.',
        question: 'What should happen when the cursor is junk, such as `"%%%"`?', options: ['Return the `INVALID_CURSOR` error (a 400)', 'Ignore it and return page 1', 'Let `JSON.parse` throw'], answer: 0 },
      { text: 'Decode with a `decodeCursor` that returns `null` on failure, and also reject a payload whose `lastId` is not a number. Ignoring a bad cursor would silently restart the client at page 1.',
        question: 'How do you know whether to send a `nextCursor`?', options: ['More items remain after this page: `rest.length > limit`', 'The page is full: `data.length === limit`'], answer: 0 },
      { text: 'A full page does not prove there is more; the last page can be exactly full. Final version:\n\n```js\nfunction cursorList(items, limit, cursor) {\n  let afterId = null;\n  if (cursor !== null && cursor !== undefined) {\n    const payload = decodeCursor(cursor);\n    if (payload === null || typeof payload.lastId !== "number") {\n      return { error: { code: "INVALID_CURSOR", message: "cursor is invalid" } };\n    }\n    afterId = payload.lastId;\n  }\n  const rest = afterId === null ? items : items.filter((item) => item.id > afterId);\n  const data = rest.slice(0, limit);\n  const more = rest.length > limit;\n  return { data, nextCursor: more ? encodeCursor({ lastId: data[data.length - 1].id }) : null };\n}\n```' },
    ],
    hints: ['Offsets page by position; cursors page by data.'],
    explanation: 'Offsets drift because inserts and deletes move positions. A cursor pages relative to a unique key, validates untrusted tokens, and offers a next cursor only when items really remain.',
    skills: [PAGE],
  }),
  varied({
    slug: 'worked-filter-sort-paginate', title: 'Filter, then sort, then paginate',
    prompt: 'Goal: `queryCollection(items, query)` applies `filter` expressions, a `sort` string, and page parameters. Decide the order of the three stages and what `meta.total` counts.',
    steps: [
      { text: 'Suppose you paginate first: take items 1 to 20, then filter them to `status:eq:open`.',
        question: 'What goes wrong?', options: ['The page has fewer than 20 items and misses open items on later pages', 'Nothing; the order does not matter'], answer: 0 },
      { text: 'Pagination must come last, after the result set is fully defined. Now compare sorting before or after filtering.',
        question: 'Sort then filter, or filter then sort?', options: ['Filter first, so the sort handles fewer items; the result is the same', 'Sort first, or the filter breaks'], answer: 0 },
      { text: 'Both orders give the same items, but filtering first means sorting fewer rows. The sort copies before sorting, because the input array must not be mutated.',
        question: 'What should `meta.total` count?', options: ['The filtered items', 'All items before filtering', 'The items on this page'], answer: 0 },
      { text: 'Final shape:\n\n```js\nfunction queryCollection(items, query) {\n  const filters = (query.filter ?? []).map(parseFilterExpr).filter(Boolean);\n  let result = items.filter((item) => filters.every((f) => matchesFilter(item, f)));\n  const fields = parseSortParam(query.sort);\n  if (fields.length > 0) result = [...result].sort(compareBy(fields));\n  // parse page/perPage with defaults and caps, then:\n  const total = result.length;\n  const totalPages = total === 0 ? 0 : Math.ceil(total / perPage);\n  const start = (page - 1) * perPage;\n  return { data: result.slice(start, start + perPage), meta: { page, perPage, total, totalPages } };\n}\n```\n\n`total` counts the filtered result, because that is the collection the client is paging through.' },
    ],
    hints: ['Pagination only makes sense on the final result set.'],
    explanation: 'Filtering defines the result set, sorting orders it, and pagination cuts a window from it. Paginating any earlier breaks page contents, and `total` must describe the filtered set so page counts are honest.',
    skills: [PAGE, 'data-transformation'],
  }),
  varied({
    slug: 'worked-validate-body', title: 'Running the schema validator',
    prompt: 'Goal: trace `validateBody({ age: "x", role: "owner" }, SIGNUP)` where `SIGNUP` is `{ email: { required: true, type: "string", min: 3 }, age: { type: "integer", min: 13 }, role: { type: "string", enum: ["admin", "member"] } }`.',
    steps: [
      { text: 'The engine visits schema fields in order and collects every error into one array. First, `email`: it is absent, and the rule says `required: true`.',
        question: 'What error does `email` produce?', options: ['`{ field: "email", code: "required" }`', '`{ field: "email", code: "type" }`', 'None, because it is absent'], answer: 0 },
      { text: 'An absent required field gets `required`, and no other check runs on it. Next, `age` is `"x"`, but the rule says `type: "integer"`.',
        question: 'Does `age` also get a `min` error?', options: ['No, a wrong type stops the checks for that field', 'Yes, because `"x"` is not at least 13'], answer: 0 },
      { text: 'Type gates the rest: comparing `"x"` with 13 means nothing. Now `role` is `"owner"`, a string, so the type passes and the enum check runs.',
        question: 'How many errors does the whole call return?', options: ['3', '1', '2'], answer: 0 },
      { text: 'Result:\n\n```js\n{ valid: false, errors: [\n  { field: "email", code: "required" },\n  { field: "age", code: "type" },\n  { field: "role", code: "enum" },\n] }\n```\n\nAll three problems come back in one response, so the client can fix every field before resubmitting.' },
    ],
    hints: ['Required first, then type, then the remaining rules, for each field.'],
    explanation: 'A declarative schema plus one engine gives consistent, machine-readable errors. Collecting every error avoids fix-one-resubmit loops, and letting the type check gate each field\'s other rules prevents meaningless comparisons.',
    skills: [VAL],
  }),
  varied({
    slug: 'worked-safe-patch', title: 'A safe PATCH',
    prompt: 'Goal: `patchResource(model, patch, allowed)` where `allowed` maps patchable DTO fields to `{ model, type }`, such as `{ displayName: { model: "display_name", type: "string" } }`. Any error means no update.',
    steps: [
      { text: 'A client sends `{ displayName: "Ada", isAdmin: true }`. Walk the patch keys in order and look each one up in `allowed`.',
        question: 'What happens to `isAdmin`?', options: ['It is reported as `{ field: "isAdmin", code: "unknown" }`', 'It is copied onto the model along with the allowed fields', 'It is silently ignored'], answer: 0 },
      { text: 'Unknown keys are errors, not silent drops, so the client learns its request was wrong and mass assignment is impossible. Next, a client sends `{ displayName: null }`.',
        question: 'Using honest `typeOf`, does `null` pass `type: "string"`?', options: ['No, `typeOf(null)` is `"null"`, a type error', 'Yes, null clears the field'], answer: 0 },
      { text: 'Valid fields go into an `updates` object under their **model** names. Only after the loop, if there are no errors, are the updates applied.',
        question: 'For a valid patch, how is the new model built?', options: ['`{ ...model, ...updates }`, a new object', '`Object.assign(model, updates)`'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction patchResource(model, patch, allowed) {\n  const errors = [];\n  const updates = {};\n  for (const [field, value] of Object.entries(patch)) {\n    const rule = allowed[field];\n    if (rule === undefined) { errors.push({ field, code: "unknown" }); continue; }\n    if (typeOf(value) !== rule.type) { errors.push({ field, code: "type" }); continue; }\n    updates[rule.model] = value;\n  }\n  if (errors.length > 0) return { ok: false, errors };\n  return { ok: true, model: { ...model, ...updates } };\n}\n```\n\n`Object.assign` would mutate the stored model; the spread builds a new one.' },
    ],
    hints: ['The allowlist decides which keys may change and what they are called on the model.'],
    explanation: 'The allowlist both renames DTO fields to model fields and rejects anything else, which blocks mass assignment. Errors are collected for every field, and the update is all-or-nothing and non-mutating.',
    skills: [VAL, 'authorization'],
  }),
  varied({
    slug: 'worked-edge-error-handler', title: 'The edge error handler',
    prompt: 'Goal: `handleError(res, err, requestId)` turns a domain error `{ kind, message, fields? }` into a response. Known kinds map through a table; unknown kinds become a generic 500. Every envelope includes `requestId`.',
    steps: [
      { text: 'Business logic throws domain errors like `{ kind: "not-found", message: "user not found" }` with no knowledge of HTTP. A table maps kinds to `{ status, code }`, such as `not-found` to 404 `NOT_FOUND`.',
        question: 'What should `{ kind: "validation", message: "validation failed", fields: [...] }` add to the envelope?', options: ['`details: { fields }`', 'Nothing beyond code and message', 'The fields as the top-level body'], answer: 0 },
      { text: 'Validation errors carry structured `details`, so a form can highlight each field. Now an unexpected error arrives: `{ kind: "TypeError", message: "Cannot read properties of undefined (reading \'id\') at repo.js:88" }`.',
        question: 'What message should the client see?', options: ['`"internal error"`', 'The original message, for easier debugging'], answer: 0 },
      { text: 'Unknown failures say nothing true to the client; the real message goes to the logs. The `requestId` is what connects the two.',
        question: 'Why include `requestId` in every error envelope?', options: ['Support can find the logged details of this exact failure', 'It makes the code more unique'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction handleError(res, err, requestId) {\n  const entry = TABLE[err.kind];\n  if (entry === undefined) {\n    res.status(500).json({ error: { code: "INTERNAL", message: "internal error", requestId } });\n    return;\n  }\n  const error = { code: entry.code, message: err.message, requestId };\n  if (err.kind === "validation" && err.fields !== undefined) error.details = { fields: err.fields };\n  res.status(entry.status).json({ error });\n}\n```' },
    ],
    hints: ['Domain code knows nothing about HTTP; one function at the edge translates.'],
    explanation: 'One mapping function keeps every error the same shape. Known kinds get their status and stable code, validation adds structured details, unknown errors reveal nothing, and the request id links the client\'s report to the server logs.',
    skills: [ERR],
  }),
  varied({
    slug: 'worked-retry-plan', title: 'A retry planner',
    prompt: 'Goal: `retryPlan(code, attempt, retryAfterSeconds)` returns `{ retry: false }` for codes that should not be retried, otherwise `{ retry: true, delayMs }`. Honor `Retry-After`; otherwise back off exponentially from 100 ms, capped at 5000 ms.',
    steps: [
      { text: 'The retryable set is `[408, 429, 502, 503, 504]`. Start with `retryPlan(422, 0)`.',
        question: 'What does it return?', options: ['`{ retry: false }`', '`{ retry: true, delayMs: 100 }`'], answer: 0 },
      { text: 'A 422 means the request itself is wrong, so resending it unchanged cannot succeed. Next, `retryPlan(503, 0, 3)`: the server sent `Retry-After: 3`.',
        question: 'What is `delayMs`?', options: ['3000', '100', '3'], answer: 0 },
      { text: 'The server knows when it will recover, so its hint wins, converted from seconds to milliseconds. Without a hint, the delay is `100 * 2 ** attempt`.',
        question: 'What is `delayMs` for `retryPlan(503, 10)`?', options: ['5000', '102400', '1000'], answer: 0 },
      { text: '`100 * 2 ** 10` is 102400, so the cap applies. Final version:\n\n```js\nconst RETRYABLE = [408, 429, 502, 503, 504];\nfunction retryPlan(code, attempt, retryAfterSeconds) {\n  if (!RETRYABLE.includes(code)) return { retry: false };\n  if (typeof retryAfterSeconds === "number") return { retry: true, delayMs: retryAfterSeconds * 1000 };\n  return { retry: true, delayMs: Math.min(100 * 2 ** attempt, 5000) };\n}\n```' },
    ],
    hints: ['Decide whether to retry before deciding how long to wait.'],
    explanation: 'Only timing and infrastructure failures are retried. The server\'s `Retry-After` takes priority, and exponential backoff with a cap spreads retries out without ever waiting absurdly long.',
    skills: ['reliability'],
  }),
  varied({
    slug: 'worked-migration-chain', title: 'A migration chain that refuses the future',
    prompt: 'Goal: `migrateSettings(doc)` upgrades stored settings to version 3. v1 → v2 replaces `darkMode` (boolean) with `theme` (`"dark"` or `"light"`). v2 → v3 adds `fontSize: 14` when missing. Unknown versions return `{ ok: false, code }`.',
    steps: [
      { text: 'Read `doc.schemaVersion` first. A missing or non-integer version is `unknown-version`.',
        question: 'What should a doc with `schemaVersion: 4` return?', options: ['`{ ok: false, code: "too-new" }`', 'The doc unchanged', 'It should be migrated down to 3'], answer: 0 },
      { text: 'This code does not know what version 4 means, so guessing could corrupt data. Refuse it. For known versions, copy the doc and apply each step **in sequence**.',
        question: 'A v1 doc arrives. Should the v2 → v3 step also run?', options: ['Yes, steps chain until the latest version', 'No, only one step runs per call'], answer: 0 },
      { text: 'Each step is pure and bumps `schemaVersion`, so `if (cur.schemaVersion === 1)` then `if (cur.schemaVersion === 2)` runs both for an old doc. The v1 step must remove `darkMode` and keep every other field.',
        question: 'Which line performs the v1 step correctly?', options: ['`const { darkMode, ...rest } = cur; cur = { ...rest, theme: darkMode ? "dark" : "light", schemaVersion: 2 };`', '`cur = { theme: cur.darkMode ? "dark" : "light", schemaVersion: 2 };`'], answer: 0 },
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
        question: 'What should happen?', options: ['`{ action: "execute" }`: do the work normally', 'Reject the request'], answer: 0 },
      { text: 'Nothing is known about it, so execute it (and the caller stores the response under the key, if there is one). Now the same key arrives again with an identical payload: the client\'s first response was lost on the network.',
        question: 'What should the server send?', options: ['The stored response, as a replay', 'A 409 Conflict', 'A fresh response from running it again'], answer: 0 },
      { text: 'Replay is success: the client finally receives the answer it missed, and the work is not repeated. Last case: the same key arrives with a **different** payload.',
        question: 'What should the server do?', options: ['Reject with 422 `IDEMPOTENCY_KEY_REUSED`', 'Replay the old response', 'Execute the new request again as a fresh one'], answer: 0 },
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
        question: 'Is the third request at t = 0 allowed?', options: ['No, 0 tokens left', 'Yes, the bucket refills instantly'], answer: 0 },
      { text: 'Denied, with tokens still 0. At t = 500, half a second has passed: the refill credit is `0.5 * 1 = 0.5` tokens.',
        question: 'Is the request at t = 500 allowed?', options: ['No, 0.5 is less than 1, but the 0.5 is kept', 'Yes, it rounds up to 1', 'No, and the leftover 0.5 token is thrown away for good'], answer: 0 },
      { text: 'Denied, and the state becomes `{ tokens: 0.5, lastRefill: 500 }`. The fractional token is the schedule for the next allow.',
        question: 'At t = 1500, how many tokens are available before spending?', options: ['1.5', '1', '2.5'], answer: 0 },
      { text: '0.5 + (1000 / 1000) * 1 = 1.5, so the last request is allowed and leaves 0.5. Result: `[true, true, false, false, true]`. Because `now` is a parameter, this whole timeline replays in a test with no clock and no waiting.' },
    ],
    hints: ['Refill is continuous and fractional, and it is capped at capacity.'],
    explanation: 'The bucket allows a burst of 2, then refills at 1 token per second. Keeping fractional tokens and advancing `lastRefill` on every step makes the schedule exact, and injecting time makes the behavior deterministic.',
    skills: ['rate-limiting'],
  }),
  varied({
    slug: 'worked-gateway-step', title: 'One request through the gateway',
    prompt: 'Goal: trace `GET /api/users/42` through a simulated gateway that authenticates, rate limits per tenant, routes by longest prefix, and forwards with a request id. Routes: `/api` → legacy, `/api/users` → users.',
    steps: [
      { text: 'The request carries `x-api-key`. The gateway looks it up to find the tenant. A missing or unknown key gets a 401 envelope right away.',
        question: 'Why authenticate before rate limiting?', options: ['The bucket is keyed by tenant, which is only known after authentication', 'Authentication is cheaper than routing'], answer: 0 },
      { text: 'Per-tenant buckets stop one customer from using up everyone\'s capacity, and anonymous traffic never reaches a service. Suppose the tenant\'s bucket allows the request. Next comes routing.',
        question: 'Both `/api` and `/api/users` match. Which service gets the request?', options: ['users (longest prefix wins)', 'legacy (first registered)'], answer: 0 },
      { text: 'The longest matching prefix is the most specific owner. A prefix only matches at a segment boundary, so `/api/users` would not match `/api/usersettings`.',
        question: 'What path does the users service receive?', options: ['`/42`', '`/api/users/42`', '`/users/42`'], answer: 0 },
      { text: 'The gateway strips the prefix, adds `x-request-id` (keeping a valid incoming one), and forwards. Summary of the pipeline:\n\n```js\nfunction handle(req, now) {\n  const auth = authenticate(req.headers, KEYS);           // 401 envelope or { tenant }\n  if (!auth.ok) return auth;\n  const limited = limitTenant(auth.tenant, now);          // 429 with Retry-After, or null\n  if (limited) return limited;\n  const hit = routeToService(req.path, ROUTES);           // longest prefix wins\n  if (!hit) return { status: 404, body: { error: { code: "NOT_FOUND", message: "no route" } } };\n  const headers = ensureRequestId(req.headers, nextId);\n  return upstreams[hit.service]({ ...req, headers, path: hit.upstreamPath, tenant: auth.tenant });\n}\n```' },
    ],
    hints: ['Each stage needs something the previous stage produced.'],
    explanation: 'The gateway is the course\'s techniques applied once at the edge. Authentication identifies the tenant for rate limiting, longest-prefix routing picks the owning service and strips its prefix, and a request id makes the call traceable everywhere.',
    skills: ['system-design', 'rate-limiting'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
