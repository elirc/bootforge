import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for HTTP & REST: the whole course reviewed through the
// teaching-method formats (see content/CONTENT_GUIDE.md, "Practice Lab module").

const HTTP = 'http-semantics';
const js = (src) => '```js\n' + src + '\n```';

// ---------------------------------------------------------------- recall deck
const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: requests and responses, method semantics, status codes, headers, URLs, REST resource design, JSON envelopes, validation, and the intermediaries that read your HTTP in production. **Answer in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *What is the difference between 401 and 403?*

1. Commit to an answer first, for example "401 means forbidden, 403 means not found".
2. Flip: 401 means the server does not know who you are (missing or bad credentials). 403 means it knows who you are, and you are not allowed.
3. You were wrong, so press **Again**. Seeing the correction right after a wrong guess is one of the strongest ways to learn.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing the wording of the back. Say the idea in your own words, and picture a tiny request or response that shows it.
`, [
  flashcard({ slug: 'card-request-parts', front: 'Name the four parts of an HTTP request.', back: '**Method** (the verb, such as `GET`), **path** (which resource, such as `/users/42`), **headers** (key/value metadata), and **body** (the payload, often absent).', explanation: 'In this course a request is a plain object `{ method, path, headers, body }`, which makes every exercise a pure function.', skills: [HTTP] }),
  flashcard({ slug: 'card-response-parts', front: 'Name the three parts of an HTTP response.', back: 'A **status code** (such as `200` or `404`), **headers**, and a **body**.', explanation: 'The status code is the server\'s one-number verdict. Clients, caches, and monitoring all read it before they look at the body.', skills: [HTTP] }),
  flashcard({ slug: 'card-header-case', front: 'Why do we store header names in lowercase?', back: 'HTTP header names are case-insensitive: `Content-Type` and `content-type` are the same header. Lowercasing once, at the edge, lets you look them up with plain property access.', explanation: 'Without normalizing, `req.headers["Content-Type"]` misses a header that arrived as `content-type`.', skills: [HTTP] }),
  flashcard({ slug: 'card-first-colon', front: 'Why split a header line on the **first** colon only?', back: 'The value can contain colons, as in `Host: api.example.com:8080`. Use `indexOf(":")` and `slice` so the value stays whole.', explanation: '`line.split(":")` would cut the value into pieces and silently drop the port.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-safe', front: 'What does it mean for an HTTP method to be **safe**, and which methods are?', back: 'A safe method changes nothing on the server. `GET`, `HEAD`, and `OPTIONS` are safe.', explanation: 'Crawlers, prefetchers, and caches assume safe methods can be fired at will, which is why a GET must never mutate data.', skills: [HTTP] }),
  flashcard({ slug: 'card-idempotent', front: 'What does **idempotent** promise, exactly?', back: 'Doing the request twice leaves the server in the **same state** as doing it once. It does not promise the same response: a second `DELETE` may return 404 and still be idempotent.', explanation: 'All safe methods are idempotent, and so are `PUT` and `DELETE`. `POST` and `PATCH` are not guaranteed to be.', skills: [HTTP, 'idempotency'] }),
  flashcard({ slug: 'card-post-retry', front: 'Why is automatically retrying a `POST` dangerous, and what fixes it?', back: 'If the first attempt actually succeeded, the retry creates a second resource, such as a second order or charge. An **Idempotency-Key** header lets the server recognize the repeat and replay the first response.', explanation: 'The server stores the response under the key the first time and returns it again for any request with the same key.', skills: ['idempotency'] }),
  flashcard({ slug: 'card-put-vs-patch', front: 'What is the difference between `PUT` and `PATCH`?', back: '`PUT` sends the **entire** new state of the resource and replaces it. `PATCH` sends only the fields to change.', explanation: 'Because PUT always writes the same full state, repeating it is harmless. That is why PUT is idempotent.', skills: [HTTP] }),
  flashcard({ slug: 'card-status-families', front: 'What does the first digit of a status code tell you?', back: 'The family: **2xx** success, **3xx** redirection, **4xx** the client made a mistake, **5xx** the server failed.', explanation: 'Knowing the families lets you read a code you have never seen, such as 418 or 507.', skills: [HTTP] }),
  flashcard({ slug: 'card-401-vs-403', front: 'What is the difference between 401 and 403?', back: '**401**: the server does not know who you are (missing or invalid credentials), so authenticate. **403**: it knows who you are and you may not do this, so retrying will not help.', explanation: 'The names are confusing: "401 Unauthorized" really means unauthenticated.', skills: [HTTP] }),
  flashcard({ slug: 'card-201-204', front: 'When do you send 201, and when 204?', back: '**201 Created** when a request created something new, usually a POST, with the new resource in the body. **204 No Content** for success with nothing to send, typical for DELETE.', explanation: 'A 204 response has no body at all, so do not attach JSON to it.', skills: [HTTP] }),
  flashcard({ slug: 'card-retryable', front: 'Which status codes are generally worth retrying?', back: '**429** (too many requests, after waiting), and **502, 503, 504** (a gateway or upstream is temporarily unhealthy). Other 4xx codes need a changed request, and 500 usually means a bug.', explanation: 'Retrying a 400 just sends the same bad request again. Retrying a 503 after a pause often succeeds.', skills: [HTTP, 'reliability'] }),
  flashcard({ slug: 'card-200-error', front: 'Why is "200 OK with `{ error: \'...\' }` in the body" a bad idea?', back: 'Clients, caches, and monitoring all key off the status code. A 200 says "success", so the error gets cached, counted as healthy, and missed by generic error handling.', explanation: 'Make the status code tell the truth, and put details in a consistent error body.', skills: [HTTP, 'error-contracts'] }),
  flashcard({ slug: 'card-ct-vs-accept', front: 'What is the difference between `Content-Type` and `Accept`?', back: '`Content-Type` describes the body **this message carries**. `Accept` is the client\'s wish list for the body of the **reply**.', explanation: 'A POST with JSON sends `Content-Type: application/json`, and usually also `Accept: application/json` to ask for JSON back.', skills: [HTTP] }),
  flashcard({ slug: 'card-bearer', front: 'What is the exact shape of a Bearer `Authorization` header?', back: 'The word `Bearer`, one space, then the token: `Authorization: Bearer abc123`. Check the scheme really is `Bearer` and that a token follows.', explanation: 'Skipping the scheme check lets a `Basic ...` header slip through as if it were a token.', skills: ['tokens'] }),
  flashcard({ slug: 'card-cache-directives', front: 'What do `no-store`, `no-cache`, and `private` mean in `Cache-Control`?', back: '`no-store`: nobody may store the response. `no-cache`: it may be stored but must be revalidated before each use. `private`: only the browser may cache it, never a shared cache such as a CDN.', explanation: '`no-cache` is the one that surprises people: it does not mean "do not cache".', skills: [HTTP, 'caching'] }),
  flashcard({ slug: 'card-query-strings', front: 'What type is every value you read from `searchParams.get(...)`?', back: 'A **string** (or `null` if the parameter is missing). `?page=2` gives `"2"`, so parse and validate before doing math.', explanation: '`"2" + 1` is `"21"`. Parsing with `Number.parseInt` and checking `Number.isNaN` avoids that.', skills: ['crud-validation'] }),
  flashcard({ slug: 'card-searchparams-encoding', front: 'Why build query strings with `URLSearchParams` instead of string concatenation?', back: 'It encodes values for you: `set("q", "salt & pepper")` serializes safely, and `get` decodes it back. Concatenation breaks on spaces, `&`, `=`, and `#`.', explanation: 'A raw `&` in a concatenated value starts a new parameter, which corrupts the query or lets input inject parameters.' }),
  flashcard({ slug: 'card-clamp', front: 'Why clamp a `perPage` or `limit` query parameter?', back: 'Without a ceiling, `?perPage=1000000` lets any client ask your database for a million rows. Apply a default, a floor of 1, and a maximum such as 100.', explanation: 'Query parameters are untrusted input like any request body.', skills: ['pagination'] }),
  flashcard({ slug: 'card-nouns', front: 'What is the core rule of REST URL design?', back: 'Model resources as **plural nouns** (`/users`, `/users/42`) and let the **method** carry the verb. No `/getUsers` or `/users/42/delete`.', explanation: 'A verb in the path is usually a sign that something is modeled wrong.', skills: [HTTP] }),
  flashcard({ slug: 'card-path-vs-query', front: 'What belongs in the path, and what belongs in the query string?', back: '**Identity** goes in the path: `/teams/7/projects`. **Options** (filters, sorting, paging) go in the query: `?status=active&page=2&sort=-createdAt`.', explanation: 'Putting filters in the path (`/users/active`) collides with item routes like `/users/:id`.' }),
  flashcard({ slug: 'card-envelopes', front: 'What are the success and error envelope shapes used in this course?', back: 'Success: `{ data: ... }`. Error: `{ error: { code, message } }`, where `code` is a stable token such as `NOT_FOUND` and `message` is human text.', explanation: 'One error shape means clients write one error handler. They branch on `code`, never on `message`.', skills: ['error-contracts'] }),
  flashcard({ slug: 'card-allow-list', front: 'Why serialize records with an allow-list instead of deleting sensitive fields?', back: 'An allow-list **fails safe**: a new column like `resetToken` stays private until someone adds it on purpose. A deny-list fails open: every new sensitive field leaks until someone remembers.', explanation: 'Build the public object by picking allowed fields: `{ id: u.id, name: u.name }`.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-all-errors', front: 'Why should a validator return **all** errors instead of stopping at the first?', back: 'A form wants every bad field highlighted at once. Stopping early forces the user into one round trip per mistake.', explanation: 'Accumulate errors in an array, push one per failed field, and treat an empty array as "proceed".', skills: ['crud-validation'] }),
  flashcard({ slug: 'card-proxy-retry', front: 'A proxy\'s connection to the upstream dies mid-request. Which requests may it retry on its own?', back: 'Idempotent ones (`GET`, `HEAD`, `OPTIONS`, `PUT`, `DELETE`) freely. A `POST` only if it carries an `Idempotency-Key`.', explanation: 'The proxy cannot know whether the server acted, so it may only repeat requests whose repetition is harmless.', skills: ['idempotency', 'reliability'] }),
]);

// ---------------------------------------------------------------- parsons
const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. It isolates **program structure**: what must be checked first, what belongs inside a loop, and where a value is returned. You don't have to recall syntax from scratch.

Some problems include **distractors**: plausible lines that do not belong. They usually encode a classic HTTP mistake, such as splitting on every colon or forgetting that query values are strings. Leave them out.

### Worked example

Goal: \`isJson(headers)\` returns true when the Content-Type is JSON, even with a charset suffix. Scrambled:

\`\`\`js
  return mediaType === "application/json";
function isJson(headers) {
  const mediaType = ct.split(";")[0].trim().toLowerCase();
}
  const ct = headers["content-type"] ?? "";
\`\`\`

Reasoning: the signature comes first and the closing brace last. \`mediaType\` is computed from \`ct\`, so \`ct\` must be read first. The comparison uses \`mediaType\`, so it comes after. A distractor such as \`return ct === "application/json";\` would fail for \`"application/json; charset=utf-8"\`.

### Common mistakes

- Ignoring data flow. A line that uses a variable must come after the line that creates it.
- Ignoring indentation. Deeper lines live inside a block.
- Keeping a distractor because it "also works" on the happy path. Test it against the edge case in the prompt.
`, [
  parsonsEx({
    slug: 'parsons-parse-header', title: 'Parse a header line', difficulty: 1,
    prompt: 'Arrange the lines into `parseHeader(line)`. It returns `null` when there is no colon, and otherwise `{ name, value }` with a lowercased name. `"Host: api.io:8080"` must keep the port in the value.',
    lines: ['function parseHeader(line) {', '  const i = line.indexOf(":");', '  if (i === -1) return null;', '  const name = line.slice(0, i).trim().toLowerCase();', '  return { name, value: line.slice(i + 1).trim() };', '}'],
    distractors: ['  const [name, value] = line.split(":");'],
    hints: ['What happens to `api.io:8080` if you split on every colon?'],
    explanation: '`indexOf` finds only the first colon, so everything after it stays in the value. The `-1` check comes right after the search, before any slicing. The `split` distractor would cut the value at the port colon.',
    skills: [HTTP, 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-is-idempotent', title: 'Is this method idempotent?', difficulty: 1,
    prompt: 'Arrange the lines into `isIdempotent(method)`. It must accept lowercase input, so `isIdempotent("put")` is true and `isIdempotent("POST")` is false.',
    lines: ['const IDEMPOTENT = ["GET", "HEAD", "OPTIONS", "PUT", "DELETE"];', 'function isIdempotent(method) {', '  return IDEMPOTENT.includes(method.toUpperCase());', '}'],
    distractors: ['  return IDEMPOTENT.includes(method);'],
    hints: ['The list is uppercase. What must happen to the input first?'],
    explanation: 'The idempotent methods are the safe ones plus PUT and DELETE. Uppercasing the input before `includes` makes `"put"` match. The distractor compares the raw input and misses lowercase methods.',
    skills: [HTTP],
  }),
  parsonsEx({
    slug: 'parsons-status-family', title: 'Name the status family',
    prompt: 'Arrange the lines into `family(code)`, which returns `"server error"`, `"client error"`, `"redirect"`, `"success"`, or `"informational"`.',
    lines: ['function family(code) {', '  if (code >= 500) return "server error";', '  if (code >= 400) return "client error";', '  if (code >= 300) return "redirect";', '  if (code >= 200) return "success";', '  return "informational";', '}'],
    hints: ['503 passes the `>= 400` check too. Which check must it hit first?'],
    explanation: 'Each check returns early, so the highest threshold must run first. If `>= 400` came first, a 503 would be reported as a client error. Anything below 200 falls through to `"informational"`.',
    skills: [HTTP],
  }),
  parsonsEx({
    slug: 'parsons-retry-delay', title: 'How long to wait before retrying',
    prompt: 'Arrange the lines into `retryDelay(attempt, headers)`. Honor a `retry-after` header (in seconds) when present; otherwise use exponential backoff starting at 1000 ms, capped at 30000 ms.',
    lines: ['function retryDelay(attempt, headers) {', '  const retryAfter = headers["retry-after"];', '  if (retryAfter !== undefined) return Number(retryAfter) * 1000;', '  return Math.min(1000 * 2 ** attempt, 30000);', '}'],
    distractors: ['  return 1000 * 2 ** attempt;'],
    hints: ['The server\'s instruction wins over your own schedule.', 'What does attempt 10 give without a cap?'],
    explanation: 'The server knows best when it will recover, so `Retry-After` is checked first and converted from seconds to milliseconds. Otherwise the delay doubles per attempt, and `Math.min` caps it. The distractor has no cap, so attempt 10 would wait over 17 minutes.',
    skills: ['reliability'],
  }),
  parsonsEx({
    slug: 'parsons-extract-bearer', title: 'Extract a Bearer token',
    prompt: 'Arrange the lines into `extractBearer(headers)`. Headers are stored lowercase. Return the token, or `null` when the header is missing, uses another scheme, or has no token.',
    lines: ['function extractBearer(headers) {', '  const value = headers.authorization;', '  if (typeof value !== "string") return null;', '  const [scheme, token] = value.split(" ");', '  if (scheme !== "Bearer" || !token) return null;', '  return token;', '}'],
    distractors: ['  const value = headers.Authorization;'],
    hints: ['How are header names stored in this course?', 'You can only split a value once you know it is a string.'],
    explanation: 'The header is read under its lowercase name and checked for type before calling `split`. The scheme check rejects `Basic ...` headers, and `!token` rejects a bare `"Bearer"`. The distractor reads a capitalized key that never exists after normalization.',
    skills: ['tokens'],
  }),
  parsonsEx({
    slug: 'parsons-is-json', title: 'Is the body JSON?', difficulty: 1,
    prompt: 'Arrange the lines into `isJson(headers)`. `"application/json; charset=utf-8"` and `"Application/JSON"` must both count as JSON.',
    lines: ['function isJson(headers) {', '  const ct = headers["content-type"] ?? "";', '  const mediaType = ct.split(";")[0].trim().toLowerCase();', '  return mediaType === "application/json";', '}'],
    distractors: ['  return ct === "application/json";'],
    hints: ['Parameters such as `charset` come after a semicolon.'],
    explanation: 'Splitting on `;` drops parameters, `trim` removes stray spaces, and lowercasing handles odd capitalization, because media types are case-insensitive. The distractor compares the whole header and fails as soon as a charset is attached.',
    skills: [HTTP],
  }),
  parsonsEx({
    slug: 'parsons-cache-control', title: 'Parse Cache-Control',
    prompt: 'Arrange the lines into `parseCacheControl(value)`. `"max-age=60, no-cache"` becomes `{ "max-age": 60, "no-cache": true }`.',
    lines: ['function parseCacheControl(value) {', '  const out = {};', '  for (const part of value.split(",")) {', '    const [key, raw] = part.trim().split("=");', '    out[key.toLowerCase()] = raw === undefined ? true : Number(raw);', '  }', '  return out;', '}'],
    hints: ['Directives are separated by commas; a directive with a value contains `=`.', 'Flags have no `=`, so `raw` is `undefined` for them.'],
    explanation: 'The loop handles one directive per comma-separated part. Splitting on `=` gives a key and an optional raw value. Flags become `true`, and values become numbers so `max-age` can be used in arithmetic. `out` is returned only after the loop has filled it.',
    skills: [HTTP, 'caching'],
  }),
  parsonsEx({
    slug: 'parsons-parse-limit', title: 'A limit with guardrails',
    prompt: 'Arrange the lines into `parseLimit(search)`. Missing or invalid values become 20, values below 1 become 20, and values above 100 become 100.',
    lines: ['function parseLimit(search) {', '  const params = new URLSearchParams(search);', '  let limit = Number.parseInt(params.get("limit") ?? "", 10);', '  if (Number.isNaN(limit) || limit < 1) limit = 20;', '  if (limit > 100) limit = 100;', '  return limit;', '}'],
    distractors: ['  let limit = params.get("limit") ?? 20;'],
    hints: ['What type does `params.get` return?'],
    explanation: 'Query values are strings, so the value is parsed with `parseInt`, and `NaN` or a too-small number falls back to the default. The ceiling check runs last. The distractor keeps the string, so `"500" > 100` happens to work but `"abc"` slips through unchanged.',
    skills: ['pagination', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-build-url', title: 'Add query parameters safely',
    prompt: 'Arrange the lines into `withQuery(base, query)`, which sets every key of the `query` object on the URL and returns the string. `{ q: "salt & pepper" }` must stay one parameter.',
    lines: ['function withQuery(base, query) {', '  const url = new URL(base);', '  for (const [key, value] of Object.entries(query)) {', '    url.searchParams.set(key, String(value));', '  }', '  return url.toString();', '}'],
    distractors: ['    url.search += "&" + key + "=" + value;'],
    hints: ['Which API encodes `&` and spaces for you?'],
    explanation: '`searchParams.set` encodes each value, so the `&` inside `"salt & pepper"` cannot start a new parameter. The distractor concatenates raw text and breaks on exactly that input.',
  }),
  parsonsEx({
    slug: 'parsons-has-verb', title: 'Route linter: verbs in paths',
    prompt: 'Arrange the lines into `hasVerb(path)`, which returns true when any segment of the path starts with get, create, update, or delete (any case), such as `/users/42/delete`.',
    lines: ['function hasVerb(path) {', '  const segments = path.split("/").filter(Boolean);', '  for (const s of segments) {', '    if (/^(get|create|update|delete)/i.test(s)) return true;', '  }', '  return false;', '}'],
    hints: ['You can only answer `false` after checking every segment.'],
    explanation: 'The loop returns `true` as soon as one segment looks like a verb. Only after the loop finishes without a hit is the answer `false`. REST routes leave verbs to the method, so this flags `/getUsers` and `/users/42/delete`.',
    skills: [HTTP],
  }),
  parsonsEx({
    slug: 'parsons-to-public', title: 'Serialize with an allow-list',
    prompt: 'Arrange the lines into `toPublic(row, allowed)`, which copies only the keys listed in `allowed` that exist on `row`.',
    lines: ['function toPublic(row, allowed) {', '  const out = {};', '  for (const key of allowed) {', '    if (key in row) out[key] = row[key];', '  }', '  return out;', '}'],
    distractors: ['  const out = { ...row };'],
    hints: ['Start from an empty object, not a copy.'],
    explanation: 'Starting empty and copying only allowed keys means a new sensitive column never leaks by default. The distractor starts from a full copy, which is a deny-list in disguise: `passwordHash` would already be inside.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-safe-json', title: 'Parse untrusted JSON', difficulty: 1,
    prompt: 'Arrange the lines into `safeJsonParse(text)`, which returns `{ ok: true, value }` or `{ ok: false, error: "invalid JSON" }` and never throws.',
    lines: ['function safeJsonParse(text) {', '  try {', '    return { ok: true, value: JSON.parse(text) };', '  } catch {', '    return { ok: false, error: "invalid JSON" };', '  }', '}'],
    hints: ['`JSON.parse` throws a SyntaxError on bad input.'],
    explanation: 'The parse happens inside `try`, so a malformed body lands in `catch` and becomes a result object instead of a crash. A handler can then answer 400 instead of 500.',
    skills: ['error-handling', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-missing-fields', title: 'Find missing required fields',
    prompt: 'Arrange the lines into `missingFields(body, required)`. A field is missing only when it is `undefined`, so `{ count: 0 }` has `count`.',
    lines: ['function missingFields(body, required) {', '  const missing = [];', '  for (const field of required) {', '    if (body[field] === undefined) missing.push(field);', '  }', '  return missing;', '}'],
    distractors: ['    if (!body[field]) missing.push(field);'],
    hints: ['Is `0` missing? Is `""` missing? The prompt says only `undefined` is.'],
    explanation: 'The strict `undefined` check treats `0`, `false`, and `""` as present, which is what "required" means. Type and length rules are separate checks. The truthiness distractor would reject a legitimate `0`.',
    skills: ['crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-validate-todo', title: 'Validate a new todo',
    prompt: 'Arrange the lines into `validateTodo(body)`. Collect every error, title errors first: the title must be a string of at most 100 characters, and `done` is optional but must be a boolean when present.',
    lines: ['function validateTodo(body) {', '  const errors = [];', '  if (typeof body.title !== "string") errors.push("title must be a string");', '  else if (body.title.length > 100) errors.push("title is too long");', '  if (body.done !== undefined && typeof body.done !== "boolean") errors.push("done must be a boolean");', '  return errors;', '}'],
    distractors: ['  if (typeof body.title !== "string") return ["title must be a string"];'],
    hints: ['The length check only makes sense once you know the title is a string.', 'Returning early would hide the `done` error.'],
    explanation: 'The `else if` makes the length check run only for strings, so `.length` is safe. Errors are pushed, not returned, so one request reports every bad field. The distractor returns on the first error and hides the rest.',
    skills: ['crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-proxy-retry', title: 'May the proxy retry?',
    prompt: 'Arrange the lines into `canProxyRetry(req)`. Idempotent methods may be retried; a POST only when it has an `idempotency-key` header.',
    lines: ['const IDEMPOTENT = ["GET", "HEAD", "OPTIONS", "PUT", "DELETE"];', 'function canProxyRetry(req) {', '  if (IDEMPOTENT.includes(req.method)) return true;', '  return req.method === "POST" && Boolean(req.headers["idempotency-key"]);', '}'],
    distractors: ['  return req.method === "POST";'],
    hints: ['A POST without a key could create a duplicate.'],
    explanation: 'Idempotent requests are harmless to repeat, so they return `true` early. A POST is retried only when the server can deduplicate it by key. The distractor would retry every POST and risk double orders.',
    skills: ['idempotency', 'reliability'],
  }),
]);

// ---------------------------------------------------------------- fill in the blanks
const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished request, handler, or helper with a few blanks. They sit between reading code and writing it: you focus on the one decision each blank represents, such as which method, which status code, or which header.

Type exactly what belongs in each blank. Extra spaces don't matter. Code blanks are case-sensitive. Prose blanks (marked as text) are not.

### Worked example

\`\`\`js
// the client sent no credentials at all
return { status: ___, body: { error: { code: "UNAUTHORIZED", message: "login required" } } };
\`\`\`

The server does not know who is asking, so the answer is **401**. It is not 403: 403 is for a caller whose identity is known but who lacks permission. It is not 400 either: the request itself is well-formed.

### Common mistakes

- Typing a whole line when the blank is one token.
- Writing a method or header in the wrong case. Methods are uppercase (\`"POST"\`), and in this course header names are lowercase (\`"content-type"\`).
- Picking a status code from the right family but the wrong situation, such as 400 when the problem is a duplicate (409).
`, [
  fillEx({
    slug: 'fill-request-object', title: 'Build a create request', difficulty: 1,
    prompt: 'Complete the request object that creates a new user with a JSON body.',
    template: 'const req = {\n  method: ___,\n  path: "/users",\n  headers: { ___: "application/json" },\n  body: { name: "Ada" },\n};',
    blanks: [['"POST"', "'POST'"], ['"content-type"', "'content-type'"]],
    hints: ['Creating a new resource in a collection uses which method?', 'Header names are stored lowercase in this course.'],
    explanation: 'POST to the collection route creates a new resource. The `content-type` header, stored lowercase, tells the server how to read the body.',
    skills: [HTTP],
  }),
  fillEx({
    slug: 'fill-first-colon', title: 'Split on the first colon', difficulty: 1,
    prompt: 'Complete `parseHeader` so `"Host: api.io:8080"` keeps its port and the name is normalized.',
    template: 'function parseHeader(line) {\n  const i = line.___(":");\n  if (i === -1) return null;\n  return { name: line.slice(0, i).trim().___(), value: line.slice(i + 1).trim() };\n}',
    blanks: [['indexOf'], ['toLowerCase']],
    hints: ['Which string method returns the position of the first match?', 'Header names are case-insensitive, so normalize them.'],
    explanation: '`indexOf` returns the first colon only, so the rest of the line stays in the value. Lowercasing the name makes later lookups predictable.',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-safe-idempotent', title: 'Safe and idempotent', difficulty: 1, mode: 'text',
    prompt: 'Fill in the method properties.',
    template: 'GET changes nothing on the server, so it is ___. PUT changes data, but repeating it leaves the same state, so it is ___. POST is neither.',
    blanks: [['safe'], ['idempotent']],
    hints: ['One word means "no changes"; the other means "repeat-proof".'],
    explanation: 'Safe methods (GET, HEAD, OPTIONS) change nothing. Idempotent methods (the safe ones plus PUT and DELETE) leave the same server state whether they run once or many times.',
    skills: [HTTP],
  }),
  fillEx({
    slug: 'fill-intent-methods', title: 'Pick the method',
    prompt: 'Fill in the method for each intent on the same resource.',
    template: '// replace the whole profile with the body\n___ /users/42\n// change only the email field\n___ /users/42\n// remove the user\n___ /users/42',
    blanks: [['PUT'], ['PATCH'], ['DELETE']],
    hints: ['One method sends the complete new state; another sends only the changes.'],
    explanation: 'PUT replaces the whole resource, PATCH changes part of it, and DELETE removes it. All three target the item route, and the method carries the verb.',
    skills: [HTTP],
  }),
  fillEx({
    slug: 'fill-success-codes', title: 'Success codes', difficulty: 1,
    prompt: 'Fill in the status codes.',
    template: '// POST /orders inserted a new order\nreturn { status: ___, body: { data: order } };\n// DELETE /orders/7 succeeded, nothing to send\nreturn { status: ___ };',
    blanks: [['201'], ['204']],
    hints: ['One code means "something new exists"; the other means "done, no body".'],
    explanation: '201 Created tells the client a new resource exists and usually carries it in the body. 204 No Content is success with an intentionally empty body.',
    skills: [HTTP],
  }),
  fillEx({
    slug: 'fill-auth-codes', title: 'Who are you, and may you?',
    prompt: 'Fill in the status codes for the two auth failures.',
    template: 'if (!user) return { status: ___ };                 // no or invalid token\nif (user.role !== "admin") return { status: ___ }; // known user, wrong role\nreturn { status: 200, body: { data: report } };',
    blanks: [['401'], ['403']],
    hints: ['Which code means "authenticate first"?'],
    explanation: '401 means the server could not identify the caller, so logging in may fix it. 403 means the caller is known and not allowed, so retrying with the same identity will not help.',
    skills: [HTTP, 'authorization'],
  }),
  fillEx({
    slug: 'fill-family-math', title: 'Status family by arithmetic',
    prompt: 'Complete `isServerError(code)` using the first digit of the code.',
    template: 'function isServerError(code) {\n  const family = Math.___(code / 100);\n  return family === ___;\n}',
    blanks: [['floor', 'trunc'], ['5']],
    hints: ['503 / 100 is 5.03. How do you drop the fraction?'],
    explanation: 'Dividing by 100 and rounding down gives the first digit. Server errors are the 5xx family, so the family must equal 5.',
    skills: [HTTP],
  }),
  fillEx({
    slug: 'fill-retry-text', title: 'To retry or not', mode: 'text',
    prompt: 'Fill in the retry advice.',
    template: 'A 503 means the service is temporarily ___, so the client may retry after waiting. A 400 means the request itself is wrong, so it should ___ be retried unchanged.',
    blanks: [['unavailable', 'down', 'overloaded'], ['never', 'not']],
    hints: ['503 is "Service Unavailable".'],
    explanation: '503 Service Unavailable is a temporary condition, so backing off and retrying often succeeds. A 400 will fail the same way every time until the client changes the request.',
    skills: [HTTP, 'reliability'],
  }),
  fillEx({
    slug: 'fill-bearer', title: 'Read a Bearer token',
    prompt: 'Complete the token extraction for a header like `"Bearer abc123"`.',
    template: 'const [scheme, token] = value.split(___);\nif (scheme !== ___ || !token) return null;\nreturn token;',
    blanks: [['" "', "' '"], ['"Bearer"', "'Bearer'"]],
    hints: ['The scheme and the token are separated by one space.'],
    explanation: 'Splitting on the single space separates the scheme from the credentials. Checking the scheme rejects other schemes such as `Basic`, and `!token` rejects an empty token.',
    skills: ['tokens'],
  }),
  fillEx({
    slug: 'fill-media-type', title: 'Strip the charset',
    prompt: 'Complete the line so `"application/json; charset=utf-8"` becomes `"application/json"`.',
    template: 'const mediaType = contentType.split(___)[0].trim();',
    blanks: [['";"', "';'"]],
    hints: ['Which character separates the media type from its parameters?'],
    explanation: 'Parameters like `charset` follow a semicolon. Taking the part before it and trimming gives the bare media type to compare.',
    skills: [HTTP],
  }),
  fillEx({
    slug: 'fill-cache-text', title: 'Cache-Control directives', mode: 'text',
    prompt: 'Fill in the directive names.',
    template: 'For a bank statement, send Cache-Control: ___ so no cache anywhere keeps a copy. For a user\'s dashboard that the browser may cache but a CDN must not, send Cache-Control: ___.',
    blanks: [['no-store'], ['private']],
    hints: ['One directive forbids storing; the other limits storing to the browser.'],
    explanation: '`no-store` forbids every cache from keeping the response. `private` allows only the user\'s own browser to cache it, so a shared CDN never serves one user\'s data to another.',
    skills: [HTTP, 'caching'],
  }),
  fillEx({
    slug: 'fill-url-parts', title: 'Take a URL apart', difficulty: 1,
    prompt: 'Fill in the property and method names.',
    template: 'const u = new URL("https://api.shop.io/products/42?page=2");\nu.___                    // "/products/42"\nu.searchParams.___("page") // "2"',
    blanks: [['pathname'], ['get']],
    hints: ['The path part of a URL object has a specific property name.'],
    explanation: '`pathname` is the path without the query. `searchParams.get` reads one decoded query value, always as a string.',
  }),
  fillEx({
    slug: 'fill-parse-page', title: 'Parse a page number',
    prompt: 'Complete the parsing so `"abc"` and `"0"` fall back to page 1.',
    template: 'let page = Number.___(params.get("page") ?? "", 10);\nif (Number.___(page) || page < 1) page = 1;',
    blanks: [['parseInt'], ['isNaN']],
    hints: ['Query values are strings, and `"abc"` does not parse to a number.'],
    explanation: '`parseInt` turns the string into a number, and `Number.isNaN` detects input that did not parse. The `< 1` check adds the floor.',
    skills: ['pagination', 'crud-validation'],
  }),
  fillEx({
    slug: 'fill-clamp', title: 'Clamp the page size',
    prompt: 'Complete the expression so `limit` is always between 1 and 100.',
    template: 'const limit = Math.___(1, Math.___(requested, 100));',
    blanks: [['max'], ['min']],
    hints: ['The inner call enforces the ceiling; the outer call enforces the floor.'],
    explanation: '`Math.min(requested, 100)` caps large values, and `Math.max(1, ...)` lifts anything below 1. Together they clamp the value into the range.',
    skills: ['pagination'],
  }),
  fillEx({
    slug: 'fill-route-design', title: 'Design the routes',
    prompt: 'Fill in the path segments following REST conventions.',
    template: '// list the projects that belong to team 7\nGET /teams/7/___\n// read comment 5, which has its own id\nGET /___/5',
    blanks: [['projects'], ['comments']],
    hints: ['Collections are plural nouns.', 'Once a resource has its own id, you can address it at the top level.'],
    explanation: 'Nesting one level expresses ownership: projects of team 7. A comment with its own id does not need its parent in the path, so `/comments/5` is simpler than a deep nested route.',
    skills: [HTTP],
  }),
  fillEx({
    slug: 'fill-path-query-text', title: 'Path or query?', difficulty: 1, mode: 'text',
    prompt: 'Fill in where each kind of information goes in a URL.',
    template: 'Which resource you mean (its identity) goes in the ___. Filters, sorting, and paging go in the ___ string.',
    blanks: [['path'], ['query']],
    hints: ['`/teams/7/projects?status=active`: which part names the collection?'],
    explanation: 'The path pins down which collection or item, and the query string refines the view of it. That split keeps routes stable and filters flexible.',
  }),
  fillEx({
    slug: 'fill-envelopes', title: 'Envelope keys', difficulty: 1,
    prompt: 'Fill in the envelope keys used throughout this course.',
    template: '// found\nreturn { status: 200, body: { ___: user } };\n// not found\nreturn { status: 404, body: { ___: { code: "NOT_FOUND", message: "user 42 not found" } } };',
    blanks: [['data'], ['error']],
    hints: ['Success wraps its payload; errors always use one shape.'],
    explanation: 'Successful responses wrap the payload in `data`, and every error uses `{ error: { code, message } }`. Clients can then handle every endpoint the same way.',
    skills: ['error-contracts'],
  }),
  fillEx({
    slug: 'fill-error-code', title: 'Machine code vs human message',
    prompt: 'Complete the client code so it branches on the field that is guaranteed to stay stable.',
    template: 'const { error } = response.body;\nif (error.___ === "CONFLICT") showDuplicateWarning();\nelse showToast(error.___);',
    blanks: [['code'], ['message']],
    hints: ['One field is a stable token; the other is text that may be reworded.'],
    explanation: 'Clients branch on `code` because it is a stable machine-readable token. `message` is for people and may change wording at any time, so it is only displayed.',
    skills: ['error-contracts'],
  }),
  fillEx({
    slug: 'fill-validation-checks', title: 'Required vs type checks',
    prompt: 'Complete the checks: `age` is required, and it must be a number.',
    template: 'if (body.age === ___) errors.push("age is required");\nelse if (typeof body.age !== ___) errors.push("age must be a number");',
    blanks: [['undefined'], ['"number"', "'number'"]],
    hints: ['A truthiness check would reject an age of 0.', '`typeof` returns a string.'],
    explanation: 'Comparing to `undefined` means `0` counts as present. The type check runs only when the field exists, and `typeof` returns the string `"number"` for numbers.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-s-maxage', title: 'Different lifetimes for browser and CDN',
    prompt: 'Complete the header so browsers cache for 60 seconds and shared caches such as a CDN for 300.',
    template: 'Cache-Control: public, max-age=60, ___=300',
    blanks: [['s-maxage']],
    hints: ['There is a directive that applies only to shared caches.'],
    explanation: '`s-maxage` overrides `max-age` for shared caches only. The CDN keeps the response for five minutes while each browser rechecks after one.',
    skills: [HTTP, 'caching'],
  }),
]);

// ---------------------------------------------------------------- spot the bug
const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: an input and the wrong result it produces. Read the code, trace the example in your head, and click the line that causes the bug. A few snippets have two faulty lines; click both.

HTTP bugs are often quiet. Nothing throws. A header is read under the wrong name, a status code is from the right family but the wrong situation, or a query value stays a string. Learning to trace those quickly is a separate skill from writing code.

### Worked example

\`\`\`js
function nextPage(search) {
  const params = new URLSearchParams(search);
  const page = params.get("page") ?? "1";
  return page + 1;
}
\`\`\`

Symptom: \`nextPage("?page=2")\` returns \`"21"\`. Trace it: \`params.get("page")\` returns the string \`"2"\`, so \`page + 1\` concatenates. The wrong value shows up on line 4, but it is *created* on line 3, which never parses the string. The fix belongs on line 3: \`Number.parseInt(params.get("page") ?? "1", 10)\`.

### Common mistakes

- Clicking the line where the wrong value shows up instead of where it is created.
- Assuming a line is fine because it works for the happy path. Try the exact input from the symptom.
`, [
  spotEx({
    slug: 'spot-header-split', title: 'The vanishing port', difficulty: 1,
    prompt: '`parseHeader("Host: api.io:8080")` returns `{ name: "host", value: "api.io" }`. The port is lost. Click the buggy line.',
    code: code`
      function parseHeader(line) {
        const [name, value] = line.split(":");
        return { name: name.trim().toLowerCase(), value: value.trim() };
      }`,
    bugLines: [2],
    hints: ['How many pieces does `"Host: api.io:8080".split(":")` produce?'],
    explanation: '`split(":")` cuts at every colon, and destructuring keeps only the first two pieces, so `8080` is dropped. Find the first colon with `indexOf` and slice around it.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-has-body', title: 'Every request has a payload?', difficulty: 1,
    prompt: 'Requests without a payload have `body: null`. `hasBody({ method: "GET", path: "/users", headers: {}, body: null })` returns `true`. Click the buggy line.',
    code: code`
      function hasBody(req) {
        return req.body !== undefined;
      }`,
    bugLines: [2],
    hints: ['`null !== undefined` is true.'],
    explanation: 'The course convention stores a missing body as `null`, and `null !== undefined` is true. Check for both, for example `req.body !== null && req.body !== undefined`, or `req.body != null`.',
    skills: ['debugging', HTTP],
  }),
  spotEx({
    slug: 'spot-idempotent-list', title: 'Retrying the wrong method', difficulty: 1,
    prompt: '`isIdempotent("POST")` returns `true` and `isIdempotent("PUT")` returns `false`. Click the buggy line.',
    code: code`
      const IDEMPOTENT = ["GET", "HEAD", "OPTIONS", "POST", "DELETE"];
      function isIdempotent(method) {
        return IDEMPOTENT.includes(method.toUpperCase());
      }`,
    bugLines: [1],
    hints: ['Compare the list to the method table from the course.'],
    explanation: 'The list contains POST where PUT belongs. PUT replaces a resource with the same full state every time, so it is idempotent. POST can create duplicates. The function logic is fine; the data on line 1 is wrong.',
    skills: ['debugging', HTTP],
  }),
  spotEx({
    slug: 'spot-safe-method', title: 'DELETE called safe',
    prompt: '`isSafe("DELETE")` returns `true`, so a prefetcher happily fires DELETE requests. Click the buggy line.',
    code: code`
      function isSafe(method) {
        const m = method.toUpperCase();
        return m !== "POST";
      }`,
    bugLines: [3],
    hints: ['Which methods are safe? Is it easier to list them or to exclude the unsafe ones?'],
    explanation: 'Excluding only POST also marks PUT, PATCH, and DELETE as safe. List the safe methods explicitly: `["GET", "HEAD", "OPTIONS"].includes(m)`. An allow-list fails safe when someone sends an unexpected method.',
    skills: ['debugging', HTTP],
  }),
  spotEx({
    slug: 'spot-family-order', title: '503 blamed on the client',
    prompt: '`family(503)` returns `"client error"`. Two lines are wrong. Click both.',
    code: code`
      function family(code) {
        if (code >= 400) return "client error";
        if (code >= 500) return "server error";
        if (code >= 300) return "redirect";
        if (code >= 200) return "success";
        return "informational";
      }`,
    bugLines: [2, 3],
    hints: ['503 is greater than 400. Which return does it reach first?'],
    explanation: 'The checks return early, so the order matters. 503 satisfies `>= 400` and never reaches the 500 check. Lines 2 and 3 must swap so the highest threshold is tested first.',
    skills: ['debugging', HTTP],
  }),
  spotEx({
    slug: 'spot-403-for-missing', title: 'Logged-out users told they are forbidden',
    prompt: 'A request with no token gets 403, so the client never shows the login screen. It should get 401. Click the buggy line.',
    code: code`
      function authorize(user) {
        if (!user) return { status: 403 };
        if (user.role !== "admin") return { status: 403 };
        return null;
      }`,
    bugLines: [2],
    hints: ['Which of the two checks is about identity, and which about permission?'],
    explanation: 'Line 2 handles a missing identity, which is 401: "authenticate first". Line 3 is correct: a known user without the admin role gets 403.',
    skills: ['debugging', 'authorization'],
  }),
  spotEx({
    slug: 'spot-should-retry', title: 'Retry policy upside down',
    prompt: 'Retries should happen for 429, 502, 503, and 504 only. `shouldRetry(429)` returns `false` and `shouldRetry(500)` returns `true`. Two lines are wrong. Click both.',
    code: code`
      function shouldRetry(status) {
        if (status === 429) return false;
        return status >= 500;
      }`,
    bugLines: [2, 3],
    hints: ['429 means "slow down and try again". Is 500 a temporary condition?'],
    explanation: 'Line 2 refuses to retry 429, which is exactly the "try again later" code. Line 3 retries every 5xx, including 500, which usually means a bug that will fail again. It should be `status >= 502 && status <= 504`.',
    skills: ['debugging', 'reliability'],
  }),
  spotEx({
    slug: 'spot-backoff-cap', title: 'Backoff that starts at the ceiling',
    prompt: '`backoff(0)` returns `30000` instead of `1000`. Every retry waits the maximum. Click the buggy line.',
    code: code`
      const MAX_DELAY = 30000;
      function backoff(attempt) {
        const delay = 1000 * 2 ** attempt;
        return Math.max(delay, MAX_DELAY);
      }`,
    bugLines: [4],
    hints: ['Which function picks the smaller of two values?'],
    explanation: 'A cap keeps the delay from growing past a limit, which is `Math.min`. `Math.max` does the opposite and returns at least 30000 for every attempt.',
    skills: ['debugging', 'reliability'],
  }),
  spotEx({
    slug: 'spot-bearer-scheme', title: 'Basic credentials accepted as a token',
    prompt: '`extractBearer("Basic dXNlcjpwYXNz")` returns `"dXNlcjpwYXNz"`, which is then looked up as if it were a bearer token. Click the buggy line.',
    code: code`
      function extractBearer(value) {
        if (typeof value !== "string") return null;
        const [scheme, token] = value.split(" ");
        if (!token) return null;
        return token;
      }`,
    bugLines: [4],
    hints: ['`scheme` is computed but never checked.'],
    explanation: 'Line 4 only checks that a token exists. It must also check `scheme !== "Bearer"`, or any scheme, including Basic credentials, is treated as a bearer token.',
    skills: ['debugging', 'tokens'],
  }),
  spotEx({
    slug: 'spot-content-type-equal', title: 'JSON not recognized',
    prompt: 'A client sends `content-type: application/json; charset=utf-8`, and `isJson(req.headers)` returns `false`, so the server answers 415. Click the buggy line.',
    code: code`
      function isJson(headers) {
        const ct = (headers["content-type"] ?? "").toLowerCase();
        return ct === "application/json";
      }`,
    bugLines: [3],
    hints: ['What follows the media type in the header the client sent?'],
    explanation: 'Exact equality fails when parameters such as `charset` are attached. Compare only the media type: `ct.split(";")[0].trim() === "application/json"`.',
    skills: ['debugging', HTTP],
  }),
  spotEx({
    slug: 'spot-cache-string', title: 'max-age arithmetic gone wrong',
    prompt: '`parseCacheControl("max-age=60")["max-age"] + 10` gives `"6010"` instead of `70`. Click the buggy line.',
    code: code`
      function parseCacheControl(value) {
        const out = {};
        for (const part of value.split(",")) {
          const [key, raw] = part.trim().split("=");
          out[key.toLowerCase()] = raw === undefined ? true : raw;
        }
        return out;
      }`,
    bugLines: [5],
    hints: ['`split` produces strings.'],
    explanation: 'The raw value from `split` is the string `"60"`, and `"60" + 10` concatenates. Store `Number(raw)` so numeric directives can be used in arithmetic.',
    skills: ['debugging', 'caching'],
  }),
  spotEx({
    slug: 'spot-next-page', title: 'Page 2 is followed by page 21',
    prompt: '`nextPage("?page=2")` returns `"21"`. Click the line where the wrong value is created.',
    code: code`
      function nextPage(search) {
        const params = new URLSearchParams(search);
        const page = params.get("page") ?? "1";
        return page + 1;
      }`,
    bugLines: [3],
    hints: ['What type does `params.get` return?'],
    explanation: 'The symptom shows up on line 4, but the cause is line 3: the query value is a string and is never parsed. Use `Number.parseInt(params.get("page") ?? "1", 10)` so the addition is numeric.',
    skills: ['debugging', 'pagination'],
  }),
  spotEx({
    slug: 'spot-manual-query', title: 'Search term cut in half',
    prompt: '`searchUrl("https://shop.io/search", "salt & pepper")` produces a URL where the server reads `q` as `"salt "`. Click the buggy line.',
    code: code`
      function searchUrl(base, term) {
        const url = new URL(base);
        url.search = "?q=" + term;
        return url.toString();
      }`,
    bugLines: [3],
    hints: ['What does a raw `&` mean inside a query string?'],
    explanation: 'Concatenating the raw term leaves the `&` unencoded, so it starts a new parameter. Use `url.searchParams.set("q", term)`, which encodes the value.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-limit-ceiling', title: 'Half a thousand rows per page',
    prompt: '`parseLimit("?limit=500")` returns `500`. The API promises a maximum of 100. Click the buggy line.',
    code: code`
      function parseLimit(search) {
        const params = new URLSearchParams(search);
        let limit = Number.parseInt(params.get("limit") ?? "", 10);
        if (Number.isNaN(limit) || limit < 1) limit = 20;
        if (limit > 1000) limit = 100;
        return limit;
      }`,
    bugLines: [5],
    hints: ['Which values does the ceiling check actually catch?'],
    explanation: 'The ceiling check compares against 1000, so anything from 101 to 1000 slips through. It must be `limit > 100`.',
    skills: ['debugging', 'pagination'],
  }),
  spotEx({
    slug: 'spot-route-table', title: 'The route the linter flags',
    prompt: 'A route linter reports one route for both a verb in the path and a POST on an item route. Click it.',
    code: code`
      const routes = [
        { method: "GET", path: "/users" },
        { method: "POST", path: "/users" },
        { method: "GET", path: "/users/:id" },
        { method: "POST", path: "/users/:id/update" },
        { method: "DELETE", path: "/users/:id" },
      ];`,
    bugLines: [5],
    hints: ['Updating an existing user should use which methods, on which path?'],
    explanation: 'Line 5 puts the verb in the path and uses POST on an item. The REST version is `PATCH /users/:id` (or `PUT` for a full replacement), letting the method carry the verb.',
    skills: ['debugging', HTTP],
  }),
  spotEx({
    slug: 'spot-deny-list', title: 'The new column that leaked',
    prompt: 'After a `resetToken` column was added to users, `userToPublic(row)` started returning it to every client. Two lines are wrong. Click both.',
    code: code`
      const PUBLIC_FIELDS = ["id", "name", "email"];
      function userToPublic(row) {
        const out = {};
        for (const key of Object.keys(row)) {
          if (key !== "passwordHash") out[key] = row[key];
        }
        return out;
      }`,
    bugLines: [4, 5],
    hints: ['`PUBLIC_FIELDS` is defined but never used.'],
    explanation: 'Lines 4 and 5 implement a deny-list: every key except `passwordHash` is copied, so each new sensitive column leaks. Loop over `PUBLIC_FIELDS` instead and copy a key only if `key in row`, which fails safe.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-unguarded-parse', title: 'One bad body, one crashed request',
    prompt: 'A client sends the body `{bad`. Instead of a 400 response, the handler throws a SyntaxError and the client gets 500. Click the buggy line.',
    code: code`
      function parseBody(text) {
        if (text === "") return { ok: true, value: null };
        const value = JSON.parse(text);
        return { ok: true, value };
      }`,
    bugLines: [3],
    hints: ['Which call throws on malformed input?'],
    explanation: 'Line 3 calls `JSON.parse` on untrusted text without `try/catch`. Wrap it and return `{ ok: false, error: "invalid JSON" }` so the handler can answer 400.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-falsy-required', title: 'Priority zero rejected',
    prompt: 'Priority 0 is valid (lowest). `validateTask({ title: "Ship", priority: 0 })` returns `["priority is required"]`. Click the buggy line.',
    code: code`
      function validateTask(body) {
        const errors = [];
        if (typeof body.title !== "string") errors.push("title must be a string");
        if (!body.priority) errors.push("priority is required");
        return errors;
      }`,
    bugLines: [4],
    hints: ['Is `0` truthy or falsy?'],
    explanation: '`!0` is true, so a truthiness check treats a legitimate 0 as missing. Check `body.priority === undefined` instead.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-first-error', title: 'One red field at a time',
    prompt: '`validateUser({})` returns only `["name must be a string"]`, so the form highlights one field per submit. Click the buggy line.',
    code: code`
      function validateUser(body) {
        const errors = [];
        if (typeof body.name !== "string") return ["name must be a string"];
        if (typeof body.email !== "string") errors.push("email must be a string");
        return errors;
      }`,
    bugLines: [3],
    hints: ['Which line stops the validator before it checks `email`?'],
    explanation: 'Line 3 returns on the first failure, so later fields are never checked. Push the error like line 4 does, and return the whole array at the end.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-proxy-retry', title: 'Double orders after a network blip',
    prompt: 'After an upstream connection reset, the proxy retried a `POST /orders` that had no idempotency key, and the customer was charged twice. Click the buggy line.',
    code: code`
      const IDEMPOTENT = ["GET", "HEAD", "OPTIONS", "PUT", "DELETE"];
      function canRetry(req) {
        if (IDEMPOTENT.includes(req.method)) return true;
        return req.method === "POST" || Boolean(req.headers["idempotency-key"]);
      }`,
    bugLines: [4],
    hints: ['Should a POST be retried when it has no key?'],
    explanation: 'With `||`, every POST is retryable whether or not it carries a key. It must be `&&`: a POST may be retried only when the server can recognize the repeat by its key.',
    skills: ['debugging', 'idempotency'],
  }),
]);

// ---------------------------------------------------------------- matching
const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a status code and the situation it describes, a header and its job, an intent and its route. HTTP is full of near-neighbors that are easy to confuse (401 and 403, \`Content-Type\` and \`Accept\`, \`no-cache\` and \`no-store\`). Seeing them side by side forces you to name the difference.

### Worked example

Match each code to its situation: **409** → "the email is already registered", **404** → "no user with that id", **429** → "too many requests this minute".

Start with the pair you are surest of. 404 is the most familiar, so place it first. Of the two left, a duplicate email is a conflict with existing state, so 409 takes it, and 429 gets the rate limit. Each pair you place narrows the remaining choices.

### Common mistakes

- Guessing early. Place the pairs you are sure of first, then reason about the rest.
- Matching on a single keyword. "Not allowed" could describe 401, 403, or 405. Read the whole description.
`, [
  matchEx({
    slug: 'match-request-parts', title: 'Parts of a request', difficulty: 1,
    prompt: 'Match each part of an HTTP request with what it carries.',
    pairs: [['method', 'The verb, such as GET or POST'], ['path', 'Which resource, such as /users/42'], ['headers', 'Key/value metadata about the message'], ['body', 'The payload, often absent on GET']],
    explanation: 'A request is method + path + headers + body. In this course it is a plain object with exactly those fields, which keeps every helper a pure function.',
    skills: [HTTP],
  }),
  matchEx({
    slug: 'match-method-meaning', title: 'Methods and their promises', difficulty: 2,
    prompt: 'Match each method with the description that fits it best.',
    pairs: [['GET', 'Reads; safe and idempotent'], ['POST', 'Creates; repeating it can create duplicates'], ['PUT', 'Replaces the whole resource; idempotent'], ['PATCH', 'Changes some fields; not guaranteed idempotent'], ['DELETE', 'Removes; a repeat may 404 but state is unchanged']],
    hints: ['Two methods are idempotent but not safe. What does each one do to the resource?'],
    explanation: 'GET is the only safe one here. PUT and DELETE are idempotent: replacing with the same state, or removing something already gone, leaves the server unchanged. POST and PATCH carry no such guarantee.',
    skills: [HTTP, 'idempotency'],
  }),
  matchEx({
    slug: 'match-intent-method', title: 'Intent to method', difficulty: 1,
    prompt: 'Match each intent with the method to use.',
    pairs: [['Show the user\'s settings', 'GET'], ['Submit a new support ticket', 'POST'], ['Overwrite the settings document with a full new copy', 'PUT'], ['Turn on one notification flag', 'PATCH'], ['Close (remove) an API key', 'DELETE']],
    explanation: 'Reading is GET, creating in a collection is POST, a full replacement is PUT, a partial change is PATCH, and removal is DELETE.',
    skills: [HTTP],
  }),
  matchEx({
    slug: 'match-status-situation', title: 'Situation to status code', difficulty: 2,
    prompt: 'Match each situation with its status code.',
    pairs: [['A new order was created', '201'], ['The item was deleted; nothing to return', '204'], ['The JSON body is malformed', '400'], ['No token was sent', '401'], ['Logged in, but not an admin', '403'], ['No product with that id', '404'], ['That username is already taken', '409'], ['Too many requests this minute', '429']],
    hints: ['Start with 201, 204, and 404. Then separate the three auth and conflict cases.'],
    explanation: 'Each failure mode gets its own code so the client can react: fix the input (400), log in (401), give up (403), show "not found" (404), resolve the duplicate (409), or wait (429).',
    skills: [HTTP],
  }),
  matchEx({
    slug: 'match-status-families', title: 'Status families', difficulty: 1,
    prompt: 'Match each family with its meaning.',
    pairs: [['2xx', 'Success'], ['3xx', 'Redirection or use your cached copy'], ['4xx', 'The client sent something wrong'], ['5xx', 'The server failed']],
    explanation: 'The first digit is enough to know who should act: nobody (2xx), the client following a pointer (3xx), the client fixing its request (4xx), or the server operators (5xx).',
    skills: [HTTP],
  }),
  matchEx({
    slug: 'match-client-reaction', title: 'How the client should react', difficulty: 2,
    prompt: 'Match each response with the right client reaction.',
    pairs: [['400 Bad Request', 'Fix the request; do not retry it as is'], ['401 Unauthorized', 'Sign in again, then repeat'], ['409 Conflict', 'Reload the current state and resolve'], ['429 Too Many Requests', 'Wait for Retry-After, then retry'], ['503 Service Unavailable', 'Back off exponentially and retry']],
    hints: ['Which two codes are about time rather than about the request itself?'],
    explanation: 'Only 429 and 503 are fixed by waiting. 400 needs a different request, 401 needs credentials, and 409 needs the client to look at the current state before trying again.',
    skills: [HTTP, 'reliability'],
  }),
  matchEx({
    slug: 'match-headers', title: 'Headers and their jobs', difficulty: 1,
    prompt: 'Match each header with its job.',
    pairs: [['Content-Type', 'Describes the body this message carries'], ['Accept', 'Formats the client wants in the reply'], ['Authorization', 'Carries the caller\'s credentials'], ['Cache-Control', 'Says who may store the response and for how long'], ['Retry-After', 'How long to wait before trying again']],
    explanation: '`Content-Type` and `Accept` are the classic pair to confuse: one describes this body, the other asks for a kind of reply body. `Authorization`, `Cache-Control`, and `Retry-After` each carry one specific instruction.',
    skills: [HTTP],
  }),
  matchEx({
    slug: 'match-cache-directives', title: 'Cache-Control directives', difficulty: 2,
    prompt: 'Match each directive with its meaning.',
    pairs: [['max-age=60', 'Fresh for 60 seconds in any cache'], ['s-maxage=300', 'Fresh for 300 seconds in shared caches only'], ['no-store', 'No cache may keep a copy'], ['no-cache', 'May be stored, but revalidate before every use'], ['private', 'Only the user\'s browser may store it']],
    hints: ['`no-cache` does not mean "do not cache".'],
    explanation: '`max-age` applies everywhere and `s-maxage` overrides it for CDNs and proxies. `no-store` forbids storing, `no-cache` requires revalidation, and `private` keeps shared caches out.',
    skills: [HTTP, 'caching'],
  }),
  matchEx({
    slug: 'match-url-parts', title: 'URL properties', difficulty: 1,
    prompt: 'For `new URL("https://api.shop.io:8080/products/42?page=2#reviews")`, match each property with its value.',
    pairs: [['`u.protocol`', 'https:'], ['`u.hostname`', 'api.shop.io'], ['`u.port`', '8080'], ['`u.pathname`', '/products/42'], ['`u.search`', '?page=2'], ['`u.hash`', '#reviews']],
    hints: ['`protocol` keeps its trailing colon, and `search` keeps its leading `?`.'],
    explanation: 'The URL constructor splits the address once, and each component becomes a property. Note the punctuation: `protocol` ends with `:`, `search` starts with `?`, and `hash` starts with `#`.',
  }),
  matchEx({
    slug: 'match-routes', title: 'Intent to route', difficulty: 2,
    prompt: 'Match each intent with the conventional REST route.',
    pairs: [['List the projects of team 7', 'GET /teams/7/projects'], ['Only active users, page 2', 'GET /users?status=active&page=2'], ['Read comment 5 (it has its own id)', 'GET /comments/5'], ['Change one field of user 42', 'PATCH /users/42'], ['Register a new user', 'POST /users']],
    hints: ['Filters and paging belong in the query string.'],
    explanation: 'Nesting shows ownership one level deep, filters go in the query, resources with their own id are addressed at the top level, and the method carries the verb.',
    skills: [HTTP],
  }),
  matchEx({
    slug: 'match-response-bodies', title: 'Response body shapes', difficulty: 2,
    prompt: 'Match each response body with what it represents.',
    pairs: [['`{ data: { id: 7, name: "Ada" } }`', 'One resource, success'], ['`{ data: [...], meta: { page: 2, total: 41 } }`', 'One page of a list'], ['`{ error: { code: "NOT_FOUND", message: "..." } }`', 'A failure, in the shared error shape'], ['`error.code`', 'Stable token for client logic'], ['`error.message`', 'Human-readable text that may change']],
    explanation: 'Success wraps the payload in `data`, lists add pagination `meta`, and errors always use `{ error: { code, message } }`. Client code branches on `code` and only displays `message`.',
    skills: ['error-contracts'],
  }),
  matchEx({
    slug: 'match-intermediaries', title: 'Who reads which part of your HTTP', difficulty: 2,
    prompt: 'Match each intermediary with the HTTP detail it relies on.',
    pairs: [['CDN edge', 'Cache-Control and ETag headers'], ['Proxy retrying after a reset', 'Method idempotency and Idempotency-Key'], ['Client retry loop', 'Status code and Retry-After'], ['API gateway', 'Path prefix to pick a backend service']],
    explanation: 'None of these boxes knows your business logic. They read only methods, status codes, headers, and paths, which is why getting HTTP semantics right matters at scale.',
    skills: [HTTP, 'system-design'],
  }),
]);

// ---------------------------------------------------------------- worked examples
const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, as long as you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively.

### Worked example

Here is the habit on a tiny HTTP problem. Goal: decide the status for \`DELETE /todos/9\` when todo 9 does not exist.

1. Read the step: "The handler looks up todo 9 and finds nothing."
2. Checkpoint: *Which status comes next?* Commit to an answer, say **404**.
3. Reveal: the next step says 404 with \`{ error: { code: "NOT_FOUND", ... } }\`, and notes that the server state is unchanged, so DELETE stays idempotent even though the response differs from the first call's 204.

The exercises below work the same way, on parsing, status codes, retries, caching, URLs, envelopes, and validation.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Reading the final code first. The steps explain *why* each line exists, and that reasoning is what transfers to new problems.
`, [
  stepsEx({
    slug: 'worked-parse-raw', title: 'Parsing a raw request',
    prompt: 'Goal: turn raw request text into `{ method, path, headers, body }`. Lines are separated by `\\r\\n`:\n\n```\nPOST /users HTTP/1.1\nHost: api.io\nContent-Type: application/json\n\n{"name":"Ada"}\n```',
    steps: [
      { text: 'A request is a head (request line plus headers), one blank line, then the body. In the raw text the blank line appears as `"\\r\\n\\r\\n"`, so start with `const i = raw.indexOf("\\r\\n\\r\\n");`.',
        question: 'What does `i` point at?', options: ['The end of the request line', 'The boundary between the headers and the body', 'The end of the body'], answer: 1 },
      { text: 'Everything before `i` is the head, and everything after `i + 4` is the body. Split the head on `"\\r\\n"`. The first line is the request line.',
        question: 'What does `"POST /users HTTP/1.1".split(" ")` give?', options: ['`["POST", "/users", "HTTP/1.1"]`', '`["POST /users", "HTTP/1.1"]`', '`["POST", "/users HTTP/1.1"]`'], answer: 0 },
      { text: 'Destructure `[method, path]` from those pieces. Each remaining head line is a header, parsed on its **first** colon, with the name lowercased.',
        question: 'What does the line `Content-Type: application/json` become?', options: ['`{ name: "content-type", value: "application/json" }`', '`{ name: "Content-Type", value: " application/json" }`', '`{ name: "content", value: "type: application/json" }`'], answer: 0 },
      { text: 'Finally the body: parse it as JSON when there is one, and use `null` when it is empty.\n\n' + js(code`
        function parseRaw(raw) {
          const i = raw.indexOf("\\r\\n\\r\\n");
          const [requestLine, ...headerLines] = raw.slice(0, i).split("\\r\\n");
          const [method, path] = requestLine.split(" ");
          const headers = {};
          for (const line of headerLines) {
            const c = line.indexOf(":");
            headers[line.slice(0, c).trim().toLowerCase()] = line.slice(c + 1).trim();
          }
          const text = raw.slice(i + 4);
          return { method, path, headers, body: text === "" ? null : JSON.parse(text) };
        }`) + '\n\nThe result is `{ method: "POST", path: "/users", headers: { host: "api.io", "content-type": "application/json" }, body: { name: "Ada" } }`.' },
    ],
    hints: ['The blank line is the only place where two line breaks appear in a row.'],
    explanation: 'Splitting at the blank line separates metadata from payload. The request line is split on spaces, headers on their first colon with lowercased names, and the body is parsed only when present. In real code you would also wrap `JSON.parse` in `try/catch` and answer 400 on bad input.',
    skills: [HTTP, 'data-transformation'],
  }),
  stepsEx({
    slug: 'worked-idempotency-key', title: 'A retry that does not double-charge',
    prompt: 'Goal: make `POST /orders` safe to retry after a network timeout.',
    steps: [
      { text: 'The client sends `POST /orders { item: "coffee" }` and the connection times out before any response arrives.',
        question: 'Did the server create the order?', options: ['Yes', 'No', 'The client cannot know'], answer: 2 },
      { text: 'The request may have died on the way in, or the order may exist and only the response was lost. If the client simply retries, it might create a second order.',
        question: 'Which property does POST lack that makes a blind retry unsafe?', options: ['Safety', 'Idempotency', 'Cacheability'], answer: 1 },
      { text: 'Fix: the client generates one key per logical operation and sends it on every attempt as `Idempotency-Key: k1`. The server stores the response under that key the first time.',
        question: 'The first attempt actually succeeded with 201. The retry arrives with the same key. What does the server return?', options: ['The stored 201 response with the same order', 'A new 201 with a second order', 'A 409 Conflict'], answer: 0 },
      { text: 'The server replays the stored response, so the client sees the same order id and nothing is duplicated:\n\n' + js(code`
        function withIdempotency(store, handler) {
          return (req) => {
            const key = req.headers["idempotency-key"];
            if (!key) return handler(req);
            if (store.has(key)) return store.get(key);
            const res = handler(req);
            store.set(key, res);
            return res;
          };
        }`) + '\n\nRequests without a key behave as before. Requests with a key run at most once.' },
    ],
    hints: ['A retry is only safe if the server can recognize it as a repeat.'],
    explanation: 'Because POST is not idempotent, a retry after an unknown outcome can duplicate work. An idempotency key turns "run again" into "replay the first result", which makes the retry safe without changing the method.',
    skills: ['idempotency', 'reliability'],
  }),
  stepsEx({
    slug: 'worked-status-order', title: 'Choosing status codes in order', difficulty: 1,
    prompt: 'Goal: decide the response for `POST /users` in each situation, in the order a well-built handler checks them.',
    steps: [
      { text: 'The handler validates the body first. The body is `{ email: 42 }`, so email has the wrong type.',
        question: 'Which status?', options: ['400', '404', '500'], answer: 0 },
      { text: '**400**: the client sent bad input, with field errors in the body. Next, the body is valid, but there is no `Authorization` header.',
        question: 'Which status?', options: ['400', '401', '403'], answer: 1 },
      { text: '**401**: the server does not know who is asking. Next, the token is valid, but the user has the role `viewer` and creating users requires `admin`.',
        question: 'Which status?', options: ['401', '403', '404'], answer: 1 },
      { text: '**403**: identity is fine, permission is not. Next, an admin sends a valid body, but the email is already registered.',
        question: 'Which status?', options: ['400', '409', '500'], answer: 1 },
      { text: '**409 Conflict**: the request clashes with existing state. If everything passes and the insert succeeds, answer **201** with the new user in `data`. If the insert throws unexpectedly, answer **500** with a generic message.\n\nThe order is validate, authenticate, authorize, check conflicts, do the work. Each failure has its own code so the client knows whether to fix input, log in, give up, or resolve a duplicate.' },
    ],
    hints: ['Each status code tells the client what to do next.'],
    explanation: 'Distinct codes let clients react correctly: 400 means fix the input, 401 means authenticate, 403 means stop, and 409 means resolve the conflict. A success that creates something is 201, and an unexpected failure is 500.',
    skills: [HTTP],
  }),
  stepsEx({
    slug: 'worked-retry-delay', title: 'Building a retry schedule',
    prompt: 'Goal: write `nextDelay(attempt, response)` that returns milliseconds to wait, or `null` when the client should not retry.',
    steps: [
      { text: 'First decide whether to retry at all. Only 429, 502, 503, and 504 are worth retrying.',
        question: 'The response is 400. What should `nextDelay` return?', options: ['`null`', '`1000`', '`0`'], answer: 0 },
      { text: '`null`: a 400 will fail the same way every time. For a retryable code without other hints, use exponential backoff: `1000 * 2 ** attempt`.',
        question: 'What is the delay for attempt 3?', options: ['3000', '6000', '8000'], answer: 2 },
      { text: '`1000 * 2 ** 3` is 8000. The delay doubles each time, so it grows fast. Cap it with `Math.min(..., 30000)`.',
        question: 'What is the capped delay for attempt 6?', options: ['64000', '30000', '32000'], answer: 1 },
      { text: 'Uncapped it would be 64000, so the cap returns 30000. Last case: the server sent `429` with `retry-after: 5`.',
        question: 'What delay should the client use?', options: ['5000', '5', 'The backoff value for this attempt'], answer: 0 },
      { text: 'The server knows when it will accept requests again, so its `Retry-After` (in seconds) wins: 5000 ms.\n\n' + js(code`
        const RETRYABLE = [429, 502, 503, 504];
        function nextDelay(attempt, response) {
          if (!RETRYABLE.includes(response.status)) return null;
          const retryAfter = response.headers["retry-after"];
          if (retryAfter !== undefined) return Number(retryAfter) * 1000;
          return Math.min(1000 * 2 ** attempt, 30000);
        }`) },
    ],
    hints: ['Decide "whether" before "how long".'],
    explanation: 'The function first rejects non-retryable codes, then honors the server\'s `Retry-After`, and only then falls back to capped exponential backoff. Backoff spreads retries out so thousands of clients do not hammer a struggling server at once.',
    skills: ['reliability', HTTP],
  }),
  stepsEx({
    slug: 'worked-accepts-json', title: 'Does the client accept JSON?',
    prompt: 'Goal: write `acceptsJson(accept)` for header values like `"text/html, application/json;q=0.9"`.',
    steps: [
      { text: 'An `Accept` value is a comma-separated list of media ranges. Start by splitting on commas.',
        question: 'How many entries does `"text/html, application/json;q=0.9"` have?', options: ['2', '3', '1'], answer: 0 },
      { text: 'Two entries. Each may carry parameters after a semicolon, such as the quality value `q=0.9`. Strip them: `entry.split(";")[0].trim()`.',
        question: 'What does the second entry become?', options: ['`"application/json"`', '`"application/json;q=0.9"`', '`"q=0.9"`'], answer: 0 },
      { text: 'Now compare. Wildcards count too: `*/*` accepts anything and `application/*` accepts any application type.',
        question: 'If the request has no `Accept` header at all, what should the function assume?', options: ['The client accepts any format', 'The client accepts nothing, so answer 406'], answer: 0 },
      { text: 'A missing `Accept` header means the client has no preference. Final version:\n\n' + js(code`
        function acceptsJson(accept) {
          if (!accept) return true;
          return accept.split(",").some((entry) => {
            const type = entry.split(";")[0].trim().toLowerCase();
            return type === "application/json" || type === "application/*" || type === "*/*";
          });
        }`) + '\n\nThis version ignores `q` values. A full implementation would also treat `q=0` as "not acceptable".' },
    ],
    hints: ['Treat the header as a list, and each list item as "type plus optional parameters".'],
    explanation: 'Content negotiation means reading `Accept` as a list, stripping parameters, and matching exact types and wildcards. If nothing matches, the server can answer 406 Not Acceptable.',
    skills: [HTTP],
  }),
  stepsEx({
    slug: 'worked-cache-lifetimes', title: 'Browser vs CDN lifetimes',
    prompt: 'Goal: work out how long each cache may reuse a response, starting from `Cache-Control: public, max-age=60, s-maxage=300`.',
    steps: [
      { text: 'Parsing gives `{ public: true, "max-age": 60, "s-maxage": 300 }`. The browser is a private cache.',
        question: 'How long may the browser reuse the response?', options: ['60 seconds', '300 seconds', '360 seconds'], answer: 0 },
      { text: '60 seconds: `s-maxage` applies only to shared caches, so the browser uses `max-age`.',
        question: 'How long may the CDN reuse it?', options: ['60 seconds', '300 seconds', 'It may not store it'], answer: 1 },
      { text: '300 seconds: for shared caches, `s-maxage` overrides `max-age`. Now the header changes to `private, max-age=60`.',
        question: 'How long may the CDN reuse it now?', options: ['60 seconds', '0: it must not store it', '300 seconds'], answer: 1 },
      { text: '`private` keeps shared caches out completely, and `no-store` would keep everyone out. The shared-cache rule as code:\n\n' + js(code`
        function sharedTtl(cc) {
          if (cc["no-store"] || cc.private) return 0;
          if (cc["s-maxage"] !== undefined) return cc["s-maxage"];
          if (cc["max-age"] !== undefined) return cc["max-age"];
          return 0;
        }`) + '\n\nThe order matters: the "never store" rules win before any lifetime is considered.' },
    ],
    hints: ['Ask two questions: may this cache store it at all, and if so, which lifetime applies?'],
    explanation: 'Shared caches first check whether they may store a response at all (`no-store`, `private`), then use `s-maxage` if present, falling back to `max-age`. Browsers ignore `s-maxage`.',
    skills: ['caching', HTTP],
  }),
  stepsEx({
    slug: 'worked-pagination', title: 'Pagination from untrusted input',
    prompt: 'Goal: turn the query `?page=abc&perPage=500` into a safe `{ page, perPage, offset }` with defaults 1 and 20 and a maximum page size of 100.',
    steps: [
      { text: '`params.get("page")` returns `"abc"`, and `Number.parseInt("abc", 10)` is `NaN`.',
        question: 'What should `page` become?', options: ['1', '`NaN`', '0'], answer: 0 },
      { text: 'Invalid or below 1 falls back to the default, so `page` is 1. Next, `perPage` parses to 500.',
        question: 'What is `perPage` after clamping?', options: ['100', '500', '20'], answer: 0 },
      { text: 'The ceiling turns 500 into 100, which stops a client from asking for huge pages. The offset for a database query is `(page - 1) * perPage`.',
        question: 'For page 3 with perPage 20, what is the offset?', options: ['40', '60', '20'], answer: 0 },
      { text: 'Pages 1 and 2 cover 40 rows, so page 3 starts at offset 40.\n\n' + js(code`
        function parsePaging(search) {
          const params = new URLSearchParams(search);
          let page = Number.parseInt(params.get("page") ?? "", 10);
          if (Number.isNaN(page) || page < 1) page = 1;
          let perPage = Number.parseInt(params.get("perPage") ?? "", 10);
          if (Number.isNaN(perPage) || perPage < 1) perPage = 20;
          if (perPage > 100) perPage = 100;
          return { page, perPage, offset: (page - 1) * perPage };
        }`) + '\n\nFor `?page=abc&perPage=500` it returns `{ page: 1, perPage: 100, offset: 0 }`.' },
    ],
    hints: ['Every query value is a string that may not be a number at all.'],
    explanation: 'Query values are untrusted strings, so each is parsed, checked for `NaN`, given a floor, and the page size gets a ceiling. The offset formula skips the rows of all earlier pages.',
    skills: ['pagination', 'crud-validation'],
  }),
  stepsEx({
    slug: 'worked-canonical-url', title: 'One URL per list view',
    prompt: 'Goal: make `/products?sort=price&page=1&color=red` and `/products?color=red&sort=price` produce the same cache key. The default page is 1.',
    steps: [
      { text: 'Both requests return exactly the same results, because page 1 is the default. But the strings differ.',
        question: 'Will a cache keyed by the raw URL treat them as the same entry?', options: ['Yes', 'No'], answer: 1 },
      { text: 'No: different strings mean different keys, so the cache stores the same data twice. First fix: drop parameters equal to their default.',
        question: 'After dropping `page=1`, what is left of the first query?', options: ['`sort=price&color=red`', '`color=red&sort=price`', '`page=1`'], answer: 0 },
      { text: 'The remaining parameters are still in a different order from the second URL. Second fix: sort the keys alphabetically before building the string.',
        question: 'What canonical query do both URLs produce?', options: ['`color=red&sort=price`', '`sort=price&color=red`', '`color=red&page=1&sort=price`'], answer: 0 },
      { text: 'Both become `/products?color=red&sort=price`.\n\n' + js(code`
        function canonicalUrl(path, query, defaults) {
          const params = new URLSearchParams();
          for (const key of Object.keys(query).sort()) {
            const value = String(query[key]);
            if (defaults[key] !== undefined && String(defaults[key]) === value) continue;
            params.set(key, value);
          }
          const qs = params.toString();
          return qs ? path + "?" + qs : path;
        }`) + '\n\n`URLSearchParams` also handles encoding, and the empty-query case returns the bare path.' },
    ],
    hints: ['Two URLs are "the same" to a cache only if their strings match exactly.'],
    explanation: 'A canonical URL removes differences that do not change the result: default values and parameter order. Caches and CDNs then store one entry per distinct view, which raises the hit rate.',
    skills: ['caching', 'pagination'],
  }),
  stepsEx({
    slug: 'worked-route-design', title: 'Designing routes for comments', difficulty: 1,
    prompt: 'Goal: design REST routes for comments, which belong to posts but also have their own ids.',
    steps: [
      { text: 'Listing the comments of post 10 is a collection that belongs to a post, so nest one level: `GET /posts/10/comments`.',
        question: 'Which route creates a comment on post 10?', options: ['`POST /posts/10/comments`', '`POST /posts/10/comments/create`', '`PUT /posts/10`'], answer: 0 },
      { text: 'Creating goes to the collection route with POST. The method carries the verb, so `/create` in the path is redundant.',
        question: 'Which route reads comment 5, which has its own id?', options: ['`GET /comments/5`', '`GET /posts/10/comments/5/read`', '`GET /getComment?id=5`'], answer: 0 },
      { text: 'Once a resource has its own id, address it at the top level. Deep nesting gets brittle and forces clients to know the parent.',
        question: 'Which route lists only flagged comments of post 10, newest first?', options: ['`GET /posts/10/comments?status=flagged&sort=-createdAt`', '`GET /posts/10/comments/flagged/newest`', '`GET /flaggedComments/10`'], answer: 0 },
      { text: 'Filters and sorting go in the query string. The full table:\n\n| intent | route |\n|---|---|\n| list a post\'s comments | `GET /posts/10/comments` |\n| create one | `POST /posts/10/comments` |\n| read one | `GET /comments/5` |\n| edit one | `PATCH /comments/5` |\n| delete one | `DELETE /comments/5` |\n| filtered view | `GET /posts/10/comments?status=flagged` |' },
    ],
    hints: ['Identity in the path, options in the query, verbs in the method.'],
    explanation: 'Ownership is expressed by one level of nesting for the collection, while individual comments live at `/comments/:id`. Filters stay in the query string, and the method carries the verb, so no route contains one.',
    skills: [HTTP],
  }),
  stepsEx({
    slug: 'worked-serialize-list', title: 'Serializing a page of users',
    prompt: 'Goal: return page 2 of users (2 per page, 5 users total) without leaking internal fields. Rows look like `{ id, name, email, passwordHash, failedLogins }`.',
    steps: [
      { text: 'Rows contain `passwordHash` and `failedLogins`, which clients must never see.',
        question: 'Which approach fails safe when someone adds a new sensitive column later?', options: ['Pick the allowed fields', 'Delete `passwordHash` from a copy', 'Send the row as is'], answer: 0 },
      { text: 'An allow-list: `const toPublic = (u) => ({ id: u.id, name: u.name, email: u.email });`, applied to the page with `rows.map(toPublic)`. Next, the pagination meta.',
        question: 'With 5 users and 2 per page, what is `totalPages`?', options: ['3', '2', '2.5'], answer: 0 },
      { text: '`Math.ceil(5 / 2)` is 3: the last page holds one user. One user in the page has `email: undefined`.',
        question: 'What does `JSON.stringify` do with a key whose value is `undefined`?', options: ['Leaves the key out', 'Writes `null`', 'Writes the string `"undefined"`'], answer: 0 },
      { text: 'The key silently disappears from the JSON. If clients expect it, use `null` deliberately. The final response:\n\n' + js(code`
        function listResponse(rows, page, perPage, total) {
          const toPublic = (u) => ({ id: u.id, name: u.name, email: u.email ?? null });
          return {
            status: 200,
            body: {
              data: rows.map(toPublic),
              meta: { page, perPage, total, totalPages: Math.ceil(total / perPage) },
            },
          };
        }`) },
    ],
    hints: ['Build the public object from the fields you want, not from the row minus what you fear.'],
    explanation: 'An allow-list keeps future columns private by default. The list envelope adds `meta` so clients can render paging controls, and converting `undefined` to `null` keeps the field present on the wire.',
    skills: ['data-transformation', 'pagination'],
  }),
  stepsEx({
    slug: 'worked-validate-body', title: 'Spec-driven validation',
    prompt: 'Goal: validate `{ name: "", email: 42 }` against this spec, collecting every error:\n\n```js\nconst spec = {\n  name: { required: true, type: "string", maxLength: 50 },\n  email: { required: true, type: "string" },\n  age: { required: false, type: "number" },\n};\n```',
    steps: [
      { text: 'Loop over the spec\'s fields. A field is missing only when its value is `undefined`. Start with `name`, whose value is `""`.',
        question: 'Does `name` produce an error under these rules?', options: ['No: it is present and a string', 'Yes: an empty string counts as missing'], answer: 0 },
      { text: 'No error: `""` is present and is a string of length 0, within `maxLength`. (If empty names should be rejected, the spec needs a `minLength` rule.) Next, `email` is `42`.',
        question: 'Which error does `email` produce?', options: ['"email must be a string"', '"email is required"', 'None'], answer: 0 },
      { text: 'The value is present but has the wrong type. Last, `age` is absent and optional.',
        question: 'Does `age` produce an error?', options: ['No', 'Yes: "age is required"', 'Yes: "age must be a number"'], answer: 0 },
      { text: 'An absent optional field is fine. The validator:\n\n' + js(code`
        function validateBody(body, spec) {
          const errors = [];
          for (const [field, rule] of Object.entries(spec)) {
            const value = body[field];
            if (value === undefined) {
              if (rule.required) errors.push({ field, message: field + " is required" });
              continue;
            }
            if (typeof value !== rule.type) {
              errors.push({ field, message: field + " must be a " + rule.type });
              continue;
            }
            if (rule.maxLength !== undefined && value.length > rule.maxLength) {
              errors.push({ field, message: field + " is too long" });
            }
          }
          return errors;
        }`) + '\n\nIt returns `[{ field: "email", message: "email must be a string" }]`, and the handler answers 400 with that list.' },
    ],
    hints: ['Check presence first, then type, then length, and keep going to the next field.'],
    explanation: 'Each field is checked in a fixed order: presence, type, then constraints, with `continue` so later checks never run on a missing or mistyped value. Errors accumulate, so the client sees every problem at once.',
    skills: ['crud-validation'],
  }),
  stepsEx({
    slug: 'worked-edge-cache', title: 'A request through the CDN edge',
    prompt: 'Goal: follow `GET /products/42` through a CDN. The origin answers with `Cache-Control: max-age=60` and `ETag: "v7"`.',
    steps: [
      { text: 'The first request finds nothing at the edge (a MISS). The CDN fetches from the origin and stores the response for 60 seconds.',
        question: 'A second request arrives 30 seconds later. What happens?', options: ['HIT: served from the edge', 'MISS: fetched from the origin again'], answer: 0 },
      { text: 'Still fresh, so the edge answers by itself and the origin never sees the request. At 90 seconds the entry is stale. Instead of refetching the full body, the edge asks the origin with `If-None-Match: "v7"`.',
        question: 'The product has not changed. What does the origin answer?', options: ['304 Not Modified with no body', '200 with the full body', '204 No Content'], answer: 0 },
      { text: 'A 304 means "your copy is still good". The edge refreshes its entry and serves the stored body, saving the bandwidth. Now a `POST /orders` reaches the edge.',
        question: 'What should the edge do with it?', options: ['Pass it to the origin without caching (BYPASS)', 'Serve a cached response if one exists'], answer: 0 },
      { text: 'POST is not safe and is not cacheable by default, so the edge forwards it untouched. Summary:\n\n- fresh entry: **HIT**\n- no entry: **MISS**, fetch and store\n- stale entry: revalidate with `If-None-Match`, and a **304** refreshes it\n- unsafe method or `no-store`: **BYPASS**\n\nThe edge never needed your business logic. It only read methods, status codes, and headers.' },
    ],
    hints: ['A cache can reuse a fresh entry, and it can cheaply check whether a stale entry is still valid.'],
    explanation: '`max-age` decides freshness, and the `ETag` lets a stale entry be revalidated cheaply with a 304 instead of a full download. Unsafe methods pass straight through. This is how the HTTP you write controls what a CDN does.',
    skills: ['caching', 'system-design'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
