import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for Node.js Core: the whole course, practiced through recall, Parsons
// problems, completion, spot-the-bug, matching, and worked examples.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: argv and env, paths and URLs, buffers, events, hashing, config, streams, async scheduling, and how a Node process behaves at scale. **Answer it in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *With \`DEBUG=false\` in the environment, what does \`if (process.env.DEBUG)\` do?*

1. Commit to an answer first, for example "it skips the block, because DEBUG is false".
2. Flip: the block **runs**. Every env value is a string, and \`'false'\` is a non-empty string, which is truthy. Parse it explicitly, for example \`env.DEBUG === 'true'\`.
3. You were wrong, so press **Again**. Being wrong and then seeing the correction is one of the strongest ways to learn.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing an API name without its behavior. "\`emit\` is synchronous" matters more than the spelling of \`emit\`.
`, [
  flashcard({ slug: 'card-argv-slice', front: 'Why does almost every CLI start with `process.argv.slice(2)`?', back: 'Index 0 is the path to the node binary and index 1 is the script path. The arguments the user typed start at index 2.', explanation: 'Reading `argv[0]` or `argv[1]` as user input is a classic off-by-two bug.' }),
  flashcard({ slug: 'card-env-strings', front: 'What type is every value in `process.env`, and what trap follows?', back: 'Always a string (or `undefined` if unset). `PORT=3000` arrives as `"3000"`, and `DEBUG=false` arrives as the truthy string `"false"`.', explanation: 'Every env value needs explicit parsing: numbers with a digit check, booleans by comparing to known strings.', skills: ['crud-validation'] }),
  flashcard({ slug: 'card-env-param', front: 'Why should config functions take `env` as a parameter instead of reading `process.env` directly?', back: 'So they are pure and testable. In the app you pass `process.env`; in a test you pass a literal like `{ PORT: "8080" }`.', explanation: 'Passing the global in at the edge is a tiny seam that makes everything behind it easy to test.', skills: ['design-patterns'] }),
  flashcard({ slug: 'card-fail-fast', front: 'When should a server check that required env variables are set?', back: 'Once, at startup, before it accepts traffic. Collect every missing name and exit with one clear message.', explanation: 'Failing fast turns a confusing crash an hour later into an obvious startup error.', skills: ['error-handling'] }),
  flashcard({ slug: 'card-path-join', front: 'Why use `path.posix.join("logs/", "/app.log")` instead of `"logs/" + "/app.log"`?', back: '`join` handles separators for you and normalizes the result to `logs/app.log`. Concatenation gives `logs//app.log`.', explanation: 'Path helpers remove a whole class of doubled or missing slash bugs.' }),
  flashcard({ slug: 'card-search-params', front: 'What does `new URL("https://x.dev/?q=a%20b").searchParams.get("q")` return, and what about a missing key?', back: '`"a b"`, already decoded. A missing key returns `null`, not `undefined` or an empty string.', explanation: 'The URL class parses and decodes for you. Hand-splitting on `&` and `=` skips decoding and breaks on edge cases.' }),
  flashcard({ slug: 'card-byte-length', front: 'What are `"é".length` and `Buffer.byteLength("é")`?', back: '`1` character and `2` bytes. UTF-8 uses 1 byte for ASCII and 2 to 4 bytes for other characters.', explanation: 'Database column limits, Content-Length, and file sizes count bytes, not characters.' }),
  flashcard({ slug: 'card-base64-not-crypto', front: 'Is base64 a way to protect a secret?', back: 'No. Base64 is a reversible encoding for carrying bytes as text. Anyone can decode it, so it is as secure as plain text.', explanation: 'Basic auth headers are only base64, which is why they must always travel over HTTPS.', skills: ['tokens'] }),
  flashcard({ slug: 'card-base64url', front: 'How does base64url differ from base64?', back: 'It replaces `+` with `-` and `/` with `_`, and usually drops the `=` padding, so the result is safe in URLs and filenames.', explanation: 'Tokens that appear in links or JWTs use base64url for this reason.', skills: ['tokens'] }),
  flashcard({ slug: 'card-emit-sync', front: 'When `emitter.emit("order", data)` runs, when do the listeners run, and what does `emit` return?', back: 'Synchronously, in registration order, before `emit` returns. It returns `true` if there was at least one listener, `false` otherwise.', explanation: 'Assuming `emit` is asynchronous leads to code that reads state the listeners already changed.', skills: ['event-driven'] }),
  flashcard({ slug: 'card-off-reference', front: 'Why does `emitter.off("tick", () => log())` remove nothing?', back: '`off` needs the same function reference that was registered. A new arrow function is a different function. Keep the handler in a named variable.', explanation: 'Listener leaks often come from trying to remove inline functions.', skills: ['event-driven'] }),
  flashcard({ slug: 'card-hash-properties', front: 'What three properties make a cryptographic hash like SHA-256 useful?', back: 'Deterministic (same input, same output), one-way (no practical way back to the input), and collision-resistant (two inputs sharing a hash is astronomically unlikely).', explanation: 'Together these power cache keys, fingerprints, deduplication, and sharding.' }),
  flashcard({ slug: 'card-password-hash', front: 'Why is SHA-256 the wrong tool for storing passwords?', back: 'It is designed to be fast, so attackers can try billions of guesses. Passwords need a slow, salted algorithm such as scrypt, bcrypt, or argon2.', explanation: 'Speed is a feature for fingerprints and a weakness for passwords.', skills: ['tokens'] }),
  flashcard({ slug: 'card-test-random', front: 'How should a test check a function that returns `randomUUID()`?', back: 'Check the format (a regex) and that two calls differ. Never assert a specific random value.', explanation: 'Random output cannot be predicted, so tests check the properties it must have.', skills: ['testing'] }),
  flashcard({ slug: 'card-json-parse-throws', front: 'What does `JSON.parse("{bad json}")` do?', back: 'It throws a `SyntaxError`. Wrap untrusted input in `try`/`catch`, or use a helper like `parseJsonSafe(text, fallback)`.', explanation: 'An unhandled parse error from one bad config file or request body can crash the whole process.', skills: ['error-handling'] }),
  flashcard({ slug: 'card-shallow-merge', front: 'What goes wrong with `{ ...defaults, ...overrides }` when both have a nested `db` object?', back: 'The spread is shallow, so `overrides.db` replaces `defaults.db` entirely. Any default `db` fields that the override does not mention are lost.', explanation: 'Layered config needs a deep merge for nested sections.', skills: ['immutability'] }),
  flashcard({ slug: 'card-config-layers', front: 'In what order are config layers usually applied, from lowest to highest priority?', back: 'Built-in defaults, then the config file, then environment variables, then command-line flags. Later layers win.', explanation: 'The most specific, most recent source of a setting should override the general ones.' }),
  flashcard({ slug: 'card-chunk-boundaries', front: 'Why can\'t a stream consumer assume each chunk is a complete line?', back: 'Chunk boundaries are arbitrary. A line can be split across two chunks, so a line splitter must keep the partial line and join it with the next chunk.', explanation: 'Buffering the leftover piece is the core trick in every line-based stream parser.', skills: ['streams'] }),
  flashcard({ slug: 'card-backpressure', front: 'What does it mean when `writable.write(chunk)` returns `false`?', back: 'The internal buffer has passed its `highWaterMark`. The producer should stop writing and wait for the `"drain"` event.', explanation: 'Respecting this signal (backpressure) keeps memory flat when the producer is faster than the consumer.', skills: ['streams', 'async-control-flow'] }),
  flashcard({ slug: 'card-error-first', front: 'Describe the error-first callback convention.', back: 'The callback is the last argument and is called as `cb(error, result)`. On success the error slot is `null`.', explanation: 'Putting the error first makes it hard to ignore. Node\'s older core APIs all follow this shape.', skills: ['async-control-flow'] }),
  flashcard({ slug: 'card-micro-macro', front: 'In what order do these log: `console.log("A")`, `setTimeout(() => log("C"), 0)`, `Promise.resolve().then(() => log("B"))`?', back: 'A, B, C. Synchronous code runs first, then microtasks (promise callbacks), then macrotasks (timers).', explanation: 'A zero-delay timer still waits for the microtask queue to empty.', skills: ['async-control-flow'] }),
  flashcard({ slug: 'card-all-vs-settled', front: 'What is the difference between `Promise.all` and `Promise.allSettled`?', back: '`all` rejects as soon as one promise rejects. `allSettled` waits for every promise and reports each one as fulfilled or rejected.', explanation: 'Use `allSettled` when partial success is useful, such as sending notifications to many users.', skills: ['async-control-flow'] }),
  flashcard({ slug: 'card-throughput', front: 'Each request needs 5 ms of CPU on the main thread. What is the most one Node process can serve per second?', back: '1000 / 5 = 200 requests per second, however fast the network is. More throughput needs more processes.', explanation: 'One thread runs one task at a time, so CPU time per request sets a hard ceiling.', skills: ['capacity-estimation', 'scalability'] }),
  flashcard({ slug: 'card-per-process-state', front: 'Why is an in-memory session map a problem once you run several Node processes?', back: 'Each process has its own memory. Two requests from the same user can land on different processes and see different data. Keep shared state in a database or cache server.', explanation: 'Scaled services keep the process stateless so any instance can serve any request.', skills: ['scalability'] }),
  flashcard({ slug: 'card-load-shedding', front: 'What is load shedding in a worker pool?', back: 'When the pool and its bounded queue are both full, new work is rejected immediately instead of waiting. A fast "try again later" beats a timeout 30 seconds later.', explanation: 'Bounding the queue keeps latency and memory under control during overload.', skills: ['reliability'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. It isolates **program structure**: what must happen first, what belongs inside a loop, a \`try\` block, or a callback, and where the value is returned. You don't have to recall syntax from scratch.

Some problems include **distractors**: plausible lines that do not belong. In this course the distractor is often a line that looks right but ignores a Node detail: reading \`argv\` from index 0, decoding with the wrong encoding, forgetting \`await\`, or throwing away a partial line.

### Worked example

Goal: \`parseJsonSafe(text, fallback)\` returns the parsed value, or \`fallback\` when the text is not valid JSON. Scrambled:

\`\`\`js
  } catch {
function parseJsonSafe(text, fallback) {
    return fallback;
  try {
}
    return JSON.parse(text);
  }
\`\`\`

Reasoning: the signature comes first. \`try\` opens the block, and the risky \`JSON.parse\` goes inside it. \`} catch {\` closes the try and opens the handler, which returns the fallback. Then the catch block closes, and finally the function. Indentation tells you that both \`return\` lines sit one level deeper than \`try\`.

### Common mistakes

- Ignoring indentation. Deeper lines live inside a block or a callback.
- Putting a \`return\` before code that still needs to run.
- Choosing a distractor because it is shorter. Check it against the exact behavior in the prompt.
`, [
  parsonsEx({
    slug: 'parsons-positionals', title: 'Positional arguments',
    prompt: 'Arrange the lines into `positionals(argv)`, which returns the user\'s arguments that do not start with `--`. `argv` is the full `process.argv`.',
    lines: ['function positionals(argv) {', '  const out = [];', '  for (const arg of argv.slice(2)) {', "    if (arg.startsWith('--')) continue;", '    out.push(arg);', '  }', '  return out;', '}'],
    distractors: ['  for (const arg of argv) {'],
    hints: ['The first two entries of `process.argv` are not user arguments.'],
    explanation: 'Slicing from index 2 skips the node binary and script path. Inside the loop, flags are skipped with `continue`, and everything else is collected. The distractor would return the binary and script path as positionals.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-env-int', title: 'envInt with a fallback', difficulty: 1,
    prompt: 'Arrange the lines into `envInt(env, name, fallback)`: return the variable as a number when it is all digits, otherwise the fallback.',
    lines: ['function envInt(env, name, fallback) {', '  const raw = env[name];', '  if (raw === undefined || !/^\\d+$/.test(raw)) return fallback;', '  return Number(raw);', '}'],
    hints: ['Read the raw value before you check it.'],
    explanation: 'The raw string is read once, then rejected if missing or not purely digits. Only a valid digit string reaches `Number`, so the function never returns `NaN`.',
    skills: ['crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-env-bool', title: 'envBool that rejects junk',
    prompt: 'Arrange the lines into `envBool(env, name)`: `"true"` or `"1"` give `true`; `"false"`, `"0"`, or unset give `false`; anything else throws.',
    lines: ['function envBool(env, name) {', "  const raw = (env[name] ?? '').toLowerCase();", "  if (raw === 'true' || raw === '1') return true;", "  if (raw === 'false' || raw === '0' || raw === '') return false;", '  throw new Error(`${name} must be true or false`);', '}'],
    distractors: ['  return Boolean(env[name]);'],
    hints: ['What does `Boolean("false")` return?'],
    explanation: 'Comparing against known strings is the only safe way to read an env boolean. The `Boolean(...)` distractor returns `true` for the string `"false"`, which is the exact trap this function exists to avoid. Anything unexpected throws, so a typo like `DEBUG=ture` is caught at startup.',
    skills: ['crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-require-env', title: 'requireEnv',
    prompt: 'Arrange the lines into `requireEnv(env, names)`: throw one error listing every missing or empty name; otherwise return an object of those values.',
    lines: ['function requireEnv(env, names) {', "  const missing = names.filter((n) => env[n] === undefined || env[n] === '');", '  if (missing.length > 0) {', "    throw new Error('Missing env: ' + missing.join(', '));", '  }', '  return Object.fromEntries(names.map((n) => [n, env[n]]));', '}'],
    hints: ['Collect every problem before you throw.'],
    explanation: 'Collecting all missing names first means the operator sees every problem in one error, instead of fixing them one restart at a time. The success path builds the result only after the check passes.',
    skills: ['crud-validation', 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-change-ext', title: 'Change a file extension',
    prompt: 'Arrange the lines into `changeExt(file, ext)` using `node:path` (posix): `changeExt("docs/readme.txt", ".md")` returns `"docs/readme.md"`.',
    lines: ["import path from 'node:path';", 'function changeExt(file, ext) {', '  const { dir, name } = path.posix.parse(file);', '  return path.posix.join(dir, name + ext);', '}'],
    distractors: ["  return dir + '/' + name + ext;"],
    hints: ['`path.parse` splits a path into parts such as `dir`, `name`, and `ext`.', 'What should happen when `dir` is an empty string?'],
    explanation: '`path.posix.parse` gives the directory and the name without its extension. `join` rebuilds the path and handles the edge cases. The concatenation distractor turns `"readme.txt"` (no directory) into `"/readme.md"`, an absolute path.',
  }),
  parsonsEx({
    slug: 'parsons-query-to-record', title: 'Query string to an object',
    prompt: 'Arrange the lines into `queryToRecord(href)`, which returns an object of decoded query parameters.',
    lines: ['function queryToRecord(href) {', '  const out = {};', '  for (const [key, value] of new URL(href).searchParams) {', '    out[key] = value;', '  }', '  return out;', '}'],
    distractors: ["  for (const [key, value] of href.split('&')) {"],
    hints: ['Which option decodes `%20` for you?'],
    explanation: '`searchParams` is iterable as `[key, value]` pairs, already decoded. Splitting the raw string on `&` would include the path in the first piece and would not decode anything.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-basic-auth', title: 'A Basic auth header',
    prompt: 'Arrange the lines into `basicAuthHeader(user, password)`, which returns `"Basic "` followed by the base64 of `user:password`.',
    lines: ['function basicAuthHeader(user, password) {', '  const raw = `${user}:${password}`;', "  const encoded = Buffer.from(raw, 'utf8').toString('base64');", "  return 'Basic ' + encoded;", '}'],
    distractors: ["  const encoded = Buffer.from(raw, 'base64').toString('utf8');"],
    hints: ['You start with text and want base64. Which direction is that?'],
    explanation: 'Encoding means text to bytes (`utf8`) and then bytes to base64 text. The distractor runs the conversion backwards, decoding text that was never base64. Remember that the result is only encoded, not encrypted.',
    skills: ['tokens'],
  }),
  parsonsEx({
    slug: 'parsons-create-bus', title: 'A bus from a closure',
    prompt: 'Arrange the lines into `createBus()`, which returns `on(name, fn)` and `emit(name, payload)`. Define `on` first, then `emit`.',
    lines: ['function createBus() {', '  const listeners = new Map();', '  return {', '    on(name, fn) {', '      if (!listeners.has(name)) listeners.set(name, []);', '      listeners.get(name).push(fn);', '    },', '    emit(name, payload) {', '      for (const fn of listeners.get(name) ?? []) fn(payload);', '    },', '  };', '}'],
    hints: ['Create the listener array for a name before pushing into it.'],
    explanation: 'The `Map` lives in the closure, so only `on` and `emit` can reach it. `on` creates the array the first time a name is used, then appends. `emit` calls each listener in registration order, and `?? []` makes emitting an unknown name a no-op.',
    skills: ['event-driven', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-once-only', title: 'A listener that removes itself',
    prompt: 'Arrange the lines into `onceOnly(emitter, name, fn)` for a Node `EventEmitter`: `fn` runs on the first emit only. The wrapper removes itself before calling `fn`.',
    lines: ['function onceOnly(emitter, name, fn) {', '  const wrapper = (payload) => {', '    emitter.off(name, wrapper);', '    fn(payload);', '  };', '  emitter.on(name, wrapper);', '}'],
    distractors: ['  emitter.on(name, fn);'],
    hints: ['Which function must be registered so it can later remove itself?'],
    explanation: 'The wrapper is registered, and on its first call it removes itself by reference and then calls `fn`. Registering `fn` directly would call it on every emit. This is what `emitter.once` does for you.',
    skills: ['event-driven', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-verify-hash', title: 'Verify a SHA-256 hash',
    prompt: 'Arrange the lines into `verifyHash(content, expectedHex)`, which returns whether the SHA-256 of `content` matches, ignoring hex letter case.',
    lines: ["import { createHash } from 'node:crypto';", 'function verifyHash(content, expectedHex) {', "  const actual = createHash('sha256').update(content).digest('hex');", '  return actual === expectedHex.toLowerCase();', '}'],
    distractors: ["  const actual = createHash('sha256').digest('hex').update(content);"],
    hints: ['Feed the data in before you finish the hash.'],
    explanation: 'A hash is built in order: choose the algorithm, `update` with the data, then `digest` to finish. `digest` returns lowercase hex, so the expected value is lowercased before comparing. The distractor calls `digest` first, which returns a string with no `update` method.',
  }),
  parsonsEx({
    slug: 'parsons-parse-json-safe', title: 'parseJsonSafe', difficulty: 1,
    prompt: 'Arrange the lines into `parseJsonSafe(text, fallback)`, which returns the parsed value or `fallback` for invalid JSON.',
    lines: ['function parseJsonSafe(text, fallback) {', '  try {', '    return JSON.parse(text);', '  } catch {', '    return fallback;', '  }', '}'],
    hints: ['The risky call goes inside `try`.'],
    explanation: '`JSON.parse` throws on invalid input, so it sits inside `try`, and the `catch` turns the error into the fallback value. The optional catch binding (`catch {`) is fine because the error itself is not needed.',
    skills: ['error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-line-splitter', title: 'Split lines across chunks',
    prompt: 'Arrange the lines into `createLineSplitter()`. It returns a function that takes each chunk and returns the complete lines so far, keeping any unfinished line for the next chunk.',
    lines: ['function createLineSplitter() {', "  let partial = '';", '  return (chunk) => {', "    const parts = (partial + chunk).split('\\n');", '    partial = parts.pop();', '    return parts;', '  };', '}'],
    distractors: ["    const parts = chunk.split('\\n');"],
    hints: ['The leftover from the previous chunk must be joined with this one.', 'After splitting, the last piece is either empty or unfinished.'],
    explanation: 'The leftover text is joined with the new chunk before splitting. The last piece has no newline after it yet, so `pop` saves it for next time and only complete lines are returned. The distractor forgets the leftover, so a line split across chunks would come out as two broken lines.',
    skills: ['streams', 'closures'],
    reviewOf: 'node-core/practice-lab/spot-the-bug/spot-line-splitter',
  }),
  parsonsEx({
    slug: 'parsons-promisify', title: 'promisify',
    prompt: 'Arrange the lines into `promisify(fn)`, which turns an error-first callback function into one that returns a promise.',
    lines: ['function promisify(fn) {', '  return (...args) => new Promise((resolve, reject) => {', '    fn(...args, (err, result) => {', '      if (err) reject(err);', '      else resolve(result);', '    });', '  });', '}'],
    hints: ['The callback is passed as the last argument after the caller\'s arguments.'],
    explanation: 'The returned function creates a promise and calls `fn` with the original arguments plus a callback. The error-first callback rejects when `err` is set and resolves otherwise, which is what `util.promisify` generates.',
    skills: ['async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-retry', title: 'retry with await',
    prompt: 'Arrange the lines into `retry(fn, attempts)`: call the async `fn` up to `attempts` times and return the first success, or throw the last error.',
    lines: ['async function retry(fn, attempts) {', '  let lastError;', '  for (let i = 0; i < attempts; i++) {', '    try {', '      return await fn();', '    } catch (err) {', '      lastError = err;', '    }', '  }', '  throw lastError;', '}'],
    distractors: ['      return fn();'],
    hints: ['A rejected promise only reaches `catch` if you wait for it inside `try`.'],
    explanation: '`return await fn()` waits inside the `try`, so a rejection is caught and the loop tries again. `return fn()` hands back the promise before it settles, so the first rejection escapes the `catch` and no retry happens.',
    skills: ['async-control-flow', 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-map-series', title: 'mapSeries',
    prompt: 'Arrange the lines into `mapSeries(items, fn)`, which runs the async `fn` on one item at a time, in order, and returns the results.',
    lines: ['async function mapSeries(items, fn) {', '  const results = [];', '  for (const item of items) {', '    results.push(await fn(item));', '  }', '  return results;', '}'],
    distractors: ['  items.forEach(async (item) => results.push(await fn(item)));'],
    hints: ['Does `forEach` wait for the promises its callback returns?'],
    explanation: 'A `for...of` loop with `await` finishes each call before starting the next, so results stay in order and run one at a time. `forEach` ignores the promises, so the function would return an empty array before any work finished.',
    skills: ['async-control-flow'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. Each blank is one decision: an index, an encoding name, an event name, a method. You focus on that decision instead of writing everything from scratch.

Type exactly what belongs in each blank. Extra spaces don't matter. Code blanks are case-sensitive, and for string arguments either quote style is accepted.

### Worked example

\`\`\`js
const token = Buffer.from(raw, 'utf8').toString(___);
\`\`\`

The goal is a text form of the bytes that is safe to put in a JSON body or an HTTP header. The encodings you know are \`'utf8'\` (text), \`'hex'\` (two characters per byte, good for display), and \`'base64'\` (compact, used for transport). For transport, the blank is \`'base64'\`.

### Common mistakes

- Typing a whole line when the blank is one token.
- Forgetting the quotes on string arguments. \`toString(base64)\` refers to a variable named \`base64\`.
- Mixing up which side of a conversion an encoding belongs to: \`Buffer.from(text, 'utf8')\` reads text, while \`.toString('base64')\` writes base64.
`, [
  fillEx({
    slug: 'fill-argv-slice', title: 'User arguments', difficulty: 1,
    prompt: 'Complete the line so `args` holds only the arguments the user typed.',
    template: 'const args = process.argv.slice(___);',
    blanks: [['2']],
    hints: ['Index 0 is node, index 1 is the script.'],
    explanation: '`process.argv[0]` is the node binary and `process.argv[1]` is the script path, so user arguments start at index 2.',
  }),
  fillEx({
    slug: 'fill-env-number', title: 'A numeric env var',
    prompt: 'Complete the line so `port` is a number, defaulting to 3000 when `PORT` is unset.',
    template: "const port = ___(env.PORT ___ '3000');",
    blanks: [['Number'], ['??']],
    hints: ['Env values are strings, so convert explicitly.', 'Which operator falls back only for `undefined` or `null`?'],
    explanation: '`env.PORT ?? "3000"` supplies the default only when the variable is missing, and `Number` converts the string. Real code should also check the digits, as `envInt` does, so a bad value does not become `NaN`.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-env-bool', title: 'An explicit boolean',
    prompt: 'Complete the line so `debug` is `true` only when `DEBUG` is exactly the string `"true"`.',
    template: "const debug = env.DEBUG ___ 'true';",
    blanks: [['===', '==']],
    hints: ['Compare the string; do not rely on truthiness.'],
    explanation: 'Comparing with `===` against `"true"` makes `DEBUG=false` (and every other value) false. A truthiness check would treat the non-empty string `"false"` as true.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-path-helpers', title: 'Path helpers',
    prompt: 'Complete the two calls: build `"src/lib/index.js"`, then get `"index.js"` from a full path.',
    template: "const file = path.posix.___('src', 'lib', 'index.js');\nconst name = path.posix.___('/app/src/lib/index.js');",
    blanks: [['join'], ['basename']],
    hints: ['One builds a path from segments; the other returns the last segment.'],
    explanation: '`join` combines segments with exactly one separator between them. `basename` returns the last segment, the file name.',
  }),
  fillEx({
    slug: 'fill-search-params', title: 'Read a query parameter',
    prompt: 'Complete the code so `page` is the decoded `page` parameter, and fill in what the getter returns when the parameter is missing.',
    template: "const page = new URL(href).searchParams.___('page');\n// when there is no page parameter, page is ___",
    blanks: [['get'], ['null']],
    hints: ['`URLSearchParams` has a getter method.', 'It is not `undefined`.'],
    explanation: '`searchParams.get(name)` returns the decoded value, or `null` when the parameter is absent. Check for `null`, not `undefined`.',
  }),
  fillEx({
    slug: 'fill-base64', title: 'Text to base64 and back',
    prompt: 'Complete the round trip: encode `"hi"` as base64, then decode it back to text.',
    template: "const b64 = Buffer.from('hi', 'utf8').toString(___);\nconst text = Buffer.from(b64, ___).toString('utf8');",
    blanks: [["'base64'", '"base64"'], ["'base64'", '"base64"']],
    hints: ['Both blanks name the same encoding, once for output and once for input.'],
    explanation: '`toString("base64")` writes the bytes as base64 text. `Buffer.from(b64, "base64")` reads that text back into the same bytes, which `toString("utf8")` turns into `"hi"`.',
  }),
  fillEx({
    slug: 'fill-hex', title: 'Hex input',
    prompt: 'Complete the line so the hex string `"6869"` is read as bytes and decoded to `"hi"`.',
    template: "const text = Buffer.from('6869', ___).toString('utf8');",
    blanks: [["'hex'", '"hex"']],
    hints: ['Tell `Buffer.from` how the input string is written.'],
    explanation: 'Each pair of hex characters is one byte: `68` is "h" and `69` is "i". Without `"hex"`, `Buffer.from` would read the four characters as UTF-8 text.',
  }),
  fillEx({
    slug: 'fill-byte-length', title: 'Count bytes',
    prompt: 'Complete the check so it enforces a 50-**byte** column limit.',
    template: 'if (Buffer.___(name, \'utf8\') > 50) {\n  throw new Error(\'name too long\');\n}',
    blanks: [['byteLength']],
    hints: ['`name.length` counts UTF-16 code units, not bytes.'],
    explanation: '`Buffer.byteLength` counts the encoded bytes, which is what the database limit measures. Names with accents or emoji take more bytes than characters.',
  }),
  fillEx({
    slug: 'fill-emitter-methods', title: 'Subscribe and unsubscribe',
    prompt: 'Complete the code: `onReady` should run only for the first `ready` event, and `onData` should be removed later.',
    template: "emitter.___('ready', onReady);\nemitter.on('data', onData);\n// later\nemitter.___('data', onData);",
    blanks: [['once'], ['off', 'removeListener']],
    hints: ['One method unsubscribes itself after the first call.'],
    explanation: '`once` removes the listener after its first call. `off` (an alias of `removeListener`) removes a listener, and it works here because `onData` is the same named function that was registered.',
    skills: ['event-driven'],
  }),
  fillEx({
    slug: 'fill-hash-chain', title: 'Build a hash',
    prompt: 'Complete the SHA-256 helper.',
    template: "function sha256Hex(text) {\n  return createHash('sha256').___(text).___('hex');\n}",
    blanks: [['update'], ['digest']],
    hints: ['Feed data in, then finish.'],
    explanation: '`update` feeds data into the hash (it can be called many times for streamed input), and `digest("hex")` finishes it and returns 64 hex characters.',
  }),
  fillEx({
    slug: 'fill-random-token', title: 'A random token',
    prompt: 'Complete the code so `token` is 32 hex characters of secure random data.',
    template: "const token = randomBytes(___).toString('hex');",
    blanks: [['16']],
    hints: ['Each byte becomes two hex characters.'],
    explanation: 'Hex uses two characters per byte, so 16 random bytes give 32 hex characters. `randomBytes` uses a secure source, unlike `Math.random`.',
    skills: ['tokens'],
  }),
  fillEx({
    slug: 'fill-pretty-json', title: 'Pretty JSON',
    prompt: 'Complete the call so the config is written with two-space indentation.',
    template: 'const text = JSON.stringify(config, ___, ___);',
    blanks: [['null'], ['2']],
    hints: ['The second argument is a replacer, which you do not need here.'],
    explanation: 'The second parameter is an optional replacer, so pass `null` to skip it. The third sets the indentation, and `2` gives readable two-space output.',
  }),
  fillEx({
    slug: 'fill-config-layers', title: 'Layer the config',
    prompt: 'Complete the merge so environment values override the file, and the file overrides the defaults.',
    template: 'const config = { ...___, ...___, ...envConfig };',
    blanks: [['defaults'], ['fileConfig']],
    hints: ['With spread, later sources win.'],
    explanation: 'Spread applies left to right, and later keys overwrite earlier ones. Defaults come first, then the file, then the environment, so the most specific source wins. This is a shallow merge, so nested sections need a deep merge.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-backpressure', title: 'Respect backpressure',
    prompt: 'Complete the loop so the producer pauses whenever the stream\'s buffer is full.',
    template: "for (const chunk of chunks) {\n  if (!stream.___(chunk)) {\n    await once(stream, ___);\n  }\n}",
    blanks: [['write'], ["'drain'", '"drain"']],
    hints: ['Which call returns `false` when the buffer is full?', 'Which event says the buffer has emptied?'],
    explanation: '`write` returns `false` once the buffer passes its `highWaterMark`. Waiting for `"drain"` before the next write keeps memory bounded however fast the producer is.',
    skills: ['streams', 'async-control-flow'],
  }),
  fillEx({
    slug: 'fill-error-first', title: 'Error-first success',
    prompt: 'Complete the success call of an error-first callback.',
    template: "fs.readFile(file, 'utf8', (err, text) => {\n  if (err) return cb(err);\n  cb(___, text.trim());\n});",
    blanks: [['null']],
    hints: ['What goes in the error slot when there is no error?'],
    explanation: 'The first argument is always the error slot. On success it is `null`, and the result comes second. Calling `cb(text)` would make callers treat the text as an error.',
    skills: ['async-control-flow'],
  }),
  fillEx({
    slug: 'fill-promise-combinators', title: 'Parallel and settled',
    prompt: 'Complete the two lines: run both lookups in parallel (failing if either fails), then send all notifications and report each result without failing fast.',
    template: 'const [user, orders] = await Promise.___([getUser(id), getOrders(id)]);\nconst outcomes = await Promise.___(users.map(notify));',
    blanks: [['all'], ['allSettled']],
    hints: ['One rejects on the first failure; the other waits for everything.'],
    explanation: '`Promise.all` runs the lookups at the same time and rejects if either fails, which suits data you need together. `Promise.allSettled` waits for every notification and reports each as fulfilled or rejected.',
    skills: ['async-control-flow'],
  }),
  fillEx({
    slug: 'fill-vocab-streams', title: 'Vocabulary: streams', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A stream delivers data in pieces called ___. The buffer size at which `write()` starts returning false is the high water ___. Making a fast producer wait for a slow consumer is called ___.',
    blanks: [['chunks'], ['mark'], ['backpressure', 'back-pressure']],
    hints: ['These words come from Streams: Chunks and Backpressure.'],
    explanation: 'Streams move data in chunks so memory stays bounded. When the buffer passes the `highWaterMark`, `write` returns false, and backpressure is the handshake that pauses the producer until `drain`.',
    skills: ['streams'],
  }),
  fillEx({
    slug: 'fill-vocab-bytes', title: 'Vocabulary: bytes and hashes', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Base64 is an ___, not encryption, so anyone can reverse it. A function that turns any input into a fixed-size fingerprint is a ___ function. Because the same input always gives the same output, it is called ___.',
    blanks: [['encoding'], ['hash', 'hashing'], ['deterministic']],
    hints: ['These words come from Buffers and Encoding, and Hashing and IDs.'],
    explanation: 'Encodings such as base64 and hex are reversible ways to write bytes as text. Hash functions are one-way and deterministic, which is why they work as cache keys and fingerprints.',
  }),
  fillEx({
    slug: 'fill-vocab-scheduling', title: 'Vocabulary: scheduling', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Node runs your JavaScript on a single ___. Promise callbacks are queued as ___, which run before timer callbacks. A callback whose first parameter is reserved for an error follows the error-___ convention.',
    blanks: [['thread'], ['microtasks', 'microtask'], ['first']],
    hints: ['These words come from Callbacks, Promises, and Scheduling.'],
    explanation: 'One thread runs one task at a time. After each task, the microtask queue (promise callbacks) is emptied before the next macrotask such as a timer. Error-first callbacks put the error in the first slot so it is hard to ignore.',
    skills: ['async-control-flow'],
  }),
  fillEx({
    slug: 'fill-vocab-scale', title: 'Vocabulary: scale', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A service process that keeps no user data in its own memory is called ___, so any instance can handle any request. Rejecting new work immediately when the queue is full is called load ___. Running more processes behind a load balancer is ___ scaling.',
    blanks: [['stateless'], ['shedding'], ['horizontal']],
    hints: ['These words come from the systems view.'],
    explanation: 'Stateless processes can be added or removed freely because shared state lives elsewhere. Load shedding protects latency during overload, and horizontal scaling adds processes instead of a bigger machine.',
    skills: ['scalability'],
  }),
]);


const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: an input and the wrong result, an error, or a production problem. Read the code, trace the example in your head, and click the line that causes the bug.

Node bugs often hide in the gap between what code *looks* like it does and what the runtime really does. Env values look like booleans but are strings. A Buffer looks like a string but counts bytes. \`emit\` looks asynchronous but is not. A chunk looks like a line but may be half of one. When you trace, ask what the runtime actually hands you at each line.

### Worked example

\`\`\`js
function isDebug(env) {
  if (env.DEBUG) return true;
  return false;
}
\`\`\`

Symptom: with \`DEBUG=false\`, \`isDebug(process.env)\` returns \`true\`. Trace it: \`env.DEBUG\` is the string \`'false'\`. A non-empty string is truthy, so line 2 returns \`true\`. The bug is line 2, and the fix is an explicit comparison such as \`env.DEBUG === 'true'\`.

### Common mistakes

- Clicking the line where the wrong value *shows up*, such as a \`return\` or a log line, instead of where it is *created*.
- Assuming the test data is representative. Many of these bugs only appear with non-ASCII text, a missing variable, or a chunk boundary in the wrong place.
- Missing a second buggy line when the fix needs to change both.
`, [
  spotEx({
    slug: 'spot-argv-slice', title: 'The script is an argument',
    prompt: 'Running `node build.mjs src` makes `positionals(process.argv)` return `["/app/build.mjs", "src"]` instead of `["src"]`. Click the buggy line.',
    code: code`
      function positionals(argv) {
        const args = argv.slice(1);
        return args.filter((a) => !a.startsWith('--'));
      }`,
    bugLines: [2],
    hints: ['What is at index 1 of `process.argv`?'],
    explanation: 'Index 0 is the node binary and index 1 is the script path, so user arguments start at index 2. `slice(1)` keeps the script path.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-env-truthy', title: 'Debug that will not turn off',
    prompt: 'With `DEBUG=false` set, `loadFlags(process.env).debug` is `true`. Click the buggy line.',
    code: code`
      function loadFlags(env) {
        return {
          debug: Boolean(env.DEBUG),
          verbose: env.VERBOSE === 'true',
        };
      }`,
    bugLines: [3],
    hints: ['What is `Boolean("false")`?'],
    explanation: 'Env values are strings, and any non-empty string is truthy, so `Boolean("false")` is `true`. Line 3 should compare explicitly, as line 4 already does.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-redact-mutates', title: 'Secrets wiped from the real env',
    prompt: 'After logging `redactEnv(process.env)`, the app can no longer connect to the database: `process.env.DB_PASSWORD` is now `"***"`. Click the buggy line.',
    code: code`
      function redactEnv(env) {
        const out = env;
        for (const key of Object.keys(out)) {
          if (/SECRET|PASSWORD|TOKEN/.test(key)) out[key] = '***';
        }
        return out;
      }`,
    bugLines: [2],
    hints: ['Does line 2 make a copy?'],
    explanation: 'Line 2 copies the reference, not the object, so line 4 writes `***` into the real environment. Make a copy first: `const out = { ...env };`.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-option-split', title: 'Truncated URL option',
    prompt: '`getOption(["--url=https://x.dev/?a=b"], "url")` returns `"https://x.dev/?a"` instead of the full URL. Click the buggy line.',
    code: code`
      function getOption(args, name) {
        const prefix = '--' + name + '=';
        const arg = args.find((a) => a.startsWith(prefix));
        if (arg === undefined) return undefined;
        return arg.split('=')[1];
      }`,
    bugLines: [5],
    hints: ['How many `=` characters are in that argument?'],
    explanation: '`split("=")` cuts at every `=`, so a value that contains one is truncated. Take everything after the prefix instead: `arg.slice(prefix.length)`.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-path-concat', title: 'Double slashes',
    prompt: '`logPath("/var/log/", "app.log")` returns `"/var/log//app.log"`. Click the buggy line.',
    code: code`
      import path from 'node:path';
      function logPath(dir, file) {
        return dir + '/' + file;
      }`,
    bugLines: [3],
    hints: ['The module that handles separators is already imported.'],
    explanation: 'String concatenation adds a slash even when `dir` already ends with one. `path.posix.join(dir, file)` normalizes separators and returns `/var/log/app.log`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-ext-split', title: 'Wrong extension',
    prompt: '`extOf("backup.tar.gz")` returns `".tar"`. It should return `".gz"`, the same as `path.extname`. Click the buggy line.',
    code: code`
      function extOf(file) {
        const parts = file.split('.');
        if (parts.length < 2) return '';
        return '.' + parts[1];
      }`,
    bugLines: [4],
    hints: ['Which part is the extension when there are several dots?'],
    explanation: 'The extension is the text after the **last** dot, but line 4 takes the second part. Use `parts[parts.length - 1]`, or simply `path.posix.extname(file)`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-protocol-colon', title: 'Never HTTPS',
    prompt: '`isHttps("https://example.com")` returns `false`. Click the buggy line.',
    code: code`
      function isHttps(href) {
        const url = new URL(href);
        return url.protocol === 'https';
      }`,
    bugLines: [3],
    hints: ['Log `new URL("https://example.com").protocol`. What is the last character?'],
    explanation: '`url.protocol` includes the trailing colon: `"https:"`. Line 3 compares against `"https"`, which never matches.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-char-length', title: 'Column overflow',
    prompt: 'The `name` column holds at most 20 **bytes**. `fitsColumn("Jürgen Müßig-Lüdtke")` returns `true`, then the database insert fails. Click the buggy line.',
    code: code`
      function fitsColumn(name) {
        const size = name.length;
        return size <= 20;
      }`,
    bugLines: [2],
    hints: ['Characters like ë and ü take more than one byte in UTF-8.'],
    explanation: '`name.length` counts characters (UTF-16 code units), not bytes. The name is 19 characters but 23 bytes, because ü and ß each take 2 bytes in UTF-8. Use `Buffer.byteLength(name, "utf8")`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-base64-decode', title: 'Decoding does nothing',
    prompt: '`fromBase64("aGk=")` returns `"aGk="` instead of `"hi"`. Click the buggy line.',
    code: code`
      function fromBase64(b64) {
        const bytes = Buffer.from(b64);
        return bytes.toString('utf8');
      }`,
    bugLines: [2],
    hints: ['Without an encoding argument, how does `Buffer.from` read the string?'],
    explanation: '`Buffer.from(string)` assumes UTF-8, so it stores the base64 characters themselves. Line 2 needs `Buffer.from(b64, "base64")` to decode them into the original bytes.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-off-inline', title: 'A listener that never leaves',
    prompt: 'After `stop()` is called, the `tick` listener keeps logging. Click the buggy lines.',
    code: code`
      function startTicker(emitter, log) {
        emitter.on('tick', (n) => log('tick ' + n));
        return function stop() {
          emitter.off('tick', (n) => log('tick ' + n));
        };
      }`,
    bugLines: [2, 4],
    hints: ['Are the two arrow functions the same function?'],
    explanation: '`off` removes a listener only when given the same function reference. Lines 2 and 4 each create a new arrow function, so nothing is removed. Store the handler in a variable (`const onTick = ...`), register it on line 2, and pass that same variable on line 4.',
    skills: ['debugging', 'event-driven'],
  }),
  spotEx({
    slug: 'spot-once-bus', title: 'Once fires twice',
    prompt: 'With `bus.once("ready", fn)`, emitting `ready` twice calls `fn` twice. Click the buggy line.',
    code: code`
      function createOnceBus() {
        const onceListeners = new Map();
        return {
          once(name, fn) {
            onceListeners.set(name, [...(onceListeners.get(name) ?? []), fn]);
          },
          emit(name, payload) {
            const fns = onceListeners.get(name) ?? [];
            for (const fn of fns) fn(payload);
          },
        };
      }`,
    bugLines: [8],
    hints: ['After the first emit, what is still stored for `ready`?'],
    explanation: 'The listeners are read but never removed, so they run again on the next emit. Line 8 should take them out as it reads them, for example by calling `onceListeners.delete(name)` right after `get`, before the loop runs.',
    skills: ['debugging', 'event-driven'],
  }),
  spotEx({
    slug: 'spot-digest-twice', title: 'Digest already called',
    prompt: '`fingerprint("abc")` throws `Error: Digest already called`. It should return `{ hex, short }`, where `short` is the first 8 hex characters. Click the buggy line.',
    code: code`
      import { createHash } from 'node:crypto';
      function fingerprint(text) {
        const hash = createHash('sha256').update(text);
        const hex = hash.digest('hex');
        const short = hash.digest('hex').slice(0, 8);
        return { hex, short };
      }`,
    bugLines: [5],
    hints: ['A hash object can be finished only once.'],
    explanation: 'After `digest` is called, the hash object is finished and cannot produce output again. Line 5 calls `digest` a second time. Reuse the result instead: `const short = hex.slice(0, 8);`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-cache-key-order', title: 'Cache misses for the same query',
    prompt: '`cacheKey({ page: 2, sort: "name" })` and `cacheKey({ sort: "name", page: 2 })` return different keys, so identical queries miss the cache. Click the buggy line.',
    code: code`
      import { createHash } from 'node:crypto';
      function cacheKey(params) {
        const text = JSON.stringify(params);
        return createHash('sha256').update(text).digest('hex');
      }`,
    bugLines: [3],
    hints: ['Does `JSON.stringify` care about property order?'],
    explanation: '`JSON.stringify` writes keys in insertion order, so the same params in a different order produce different text and therefore different hashes. Serialize canonically first, for example by sorting the keys: `JSON.stringify(Object.fromEntries(Object.entries(params).sort()))`.',
    skills: ['debugging', 'caching'],
  }),
  spotEx({
    slug: 'spot-json-missing-return', title: 'Valid JSON returns undefined',
    prompt: '`parseJsonSafe(\'{"a":1}\', {})` returns `undefined` instead of `{ a: 1 }`. Invalid JSON correctly returns the fallback. Click the buggy line.',
    code: code`
      function parseJsonSafe(text, fallback) {
        try {
          JSON.parse(text);
        } catch {
          return fallback;
        }
      }`,
    bugLines: [3],
    hints: ['What does the function return when nothing throws?'],
    explanation: 'Line 3 parses the text but throws the result away, so the function falls off the end and returns `undefined`. It should be `return JSON.parse(text);`.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-layer-order', title: 'The env var is ignored',
    prompt: 'The file sets `port: 3000`, and the operator sets `PORT=8080` to override it. `buildConfig` still returns port 3000. Click the buggy lines.',
    code: code`
      function buildConfig(defaults, fileConfig, envConfig) {
        return {
          ...defaults,
          ...envConfig,
          ...fileConfig,
        };
      }`,
    bugLines: [4, 5],
    hints: ['With spread, which source wins when keys collide?'],
    explanation: 'Later spreads overwrite earlier ones, and the file is spread last, so it beats the environment. Environment values should come after the file, so the fix swaps lines 4 and 5. Both lines change.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-line-splitter', title: 'Broken lines at chunk edges', difficulty: 3,
    prompt: "Feeding the chunks `'INFO a\\nWARN d'` and `'isk\\n'` into the splitter returns `['INFO a', 'WARN d']` and then `['isk', '']`. It should return `['INFO a']` and then `['WARN disk']`. Click the buggy lines.",
    code: code`
      function createLineSplitter() {
        let partial = '';
        return (chunk) => {
          const parts = chunk.split('\\n');
          return parts;
        };
      }`,
    bugLines: [4, 5],
    hints: ['The `partial` variable is declared but never used.', 'Where should the unfinished last piece go?'],
    explanation: 'Line 4 ignores the leftover from the previous chunk, and line 5 returns the unfinished last piece as if it were a complete line. The fix joins first, `(partial + chunk).split("\\n")`, then saves the last piece with `partial = parts.pop()` before returning.',
    skills: ['debugging', 'streams'],
  }),
  spotEx({
    slug: 'spot-callback-no-null', title: 'Every success is an error',
    prompt: 'Callers of `readName` always take their error branch, even when the name loads fine. They follow the error-first convention. Click the buggy line.',
    code: code`
      function readName(store, id, cb) {
        store.get(id, (err, record) => {
          if (err) return cb(err);
          cb(record.name);
        });
      }`,
    bugLines: [4],
    hints: ['What goes in the first slot of an error-first callback?'],
    explanation: 'Line 4 passes the name in the error slot, so every caller sees a truthy `err`. It should be `cb(null, record.name)`.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-foreach-async', title: 'Total is always zero',
    prompt: '`totalSize(["a.txt", "b.txt"])` resolves to `0`, although each file\'s size is above zero. Click the buggy line.',
    code: code`
      async function totalSize(files) {
        let total = 0;
        files.forEach(async (file) => {
          total += await sizeOf(file);
        });
        return total;
      }`,
    bugLines: [3],
    hints: ['Does `forEach` wait for the promise its callback returns?'],
    explanation: '`forEach` ignores the promises returned by the async callback, so `return total` runs before any `sizeOf` call finishes. Use `for (const file of files) total += await sizeOf(file);`, or `Promise.all` to run them in parallel.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-return-without-await', title: 'catch never runs',
    prompt: 'When `fetchOne` rejects, `loadOrNull(id)` rejects too, instead of resolving to `null`. Click the buggy line.',
    code: code`
      async function loadOrNull(id) {
        try {
          return fetchOne(id);
        } catch {
          return null;
        }
      }`,
    bugLines: [3],
    hints: ['When does the promise from `fetchOne` reject, relative to the `try` block?'],
    explanation: 'Line 3 returns the promise without waiting, so the function leaves the `try` block before the rejection happens. `return await fetchOne(id);` keeps the wait inside the `try`, so `catch` sees the error.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-pool-limit', title: 'One task too many',
    prompt: 'The worker pool has `limit = 4`, but a trace shows 5 tasks running at once. Click the buggy line.',
    code: code`
      function tryAdmit(pool, task) {
        if (pool.active <= pool.limit) {
          pool.active += 1;
          return 'run';
        }
        if (pool.queue.length < pool.maxQueue) {
          pool.queue.push(task);
          return 'queued';
        }
        return 'rejected';
      }`,
    bugLines: [2],
    hints: ['Trace it with `active = 4` and `limit = 4`.'],
    explanation: 'With 4 tasks already active, `4 <= 4` is true, so a fifth task is admitted. Line 2 should use `<`, so the pool runs at most `limit` tasks. The rest of the function, queueing and then load shedding, is correct.',
    skills: ['debugging', 'reliability'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: an argv entry and what it means, a URL property and its value, an encoding and its typical use. Node's core modules are full of near neighbors (\`host\` and \`hostname\`, \`on\` and \`once\`, \`all\` and \`allSettled\`). Seeing them side by side is how you learn to tell them apart.

### Worked example

Match each \`node:path\` call with its result for \`/srv/app/logs/out.log\`:

- \`path.posix.basename(p)\` → \`out.log\`
- \`path.posix.dirname(p)\` → \`/srv/app/logs\`
- \`path.posix.extname(p)\` → \`.log\`

Start with the pair you are surest of. \`extname\` is the only one that returns a value beginning with a dot, so place it first. Then \`dirname\` is the only one that keeps the slashes. Each pair you place narrows the remaining choices.

### Common mistakes

- Guessing early. Do the pairs you are sure of first, then reason about the rest.
- Matching on a familiar word instead of the exact value. \`host\` includes the port, \`hostname\` does not, and that one detail decides the pair.
`, [
  matchEx({
    slug: 'match-argv', title: 'Reading process.argv',
    prompt: 'For `node /app/cli.mjs --port=8080 -- build`, match each entry of `process.argv` with what it is.',
    pairs: [['`argv[0]`', 'Path to the node binary'], ['`argv[1]`', 'Path to the script'], ['`"--port=8080"`', 'An option with an inline value'], ['`"--"`', 'Marks the end of options'], ['`"build"`', 'A positional argument']],
    hints: ['User arguments start at index 2.'],
    explanation: 'The first two entries are always the binary and the script. After them come options like `--port=8080`, and everything after a bare `--` is treated as positional, even if it starts with dashes.',
  }),
  matchEx({
    slug: 'match-env-parsing', title: 'Parsing env values', difficulty: 2,
    prompt: 'Match each call with its result for `env = { PORT: "3000", DEBUG: "false", HOSTS: "a,b" }`.',
    pairs: [['`envInt(env, "PORT", 80)`', 'the number 3000'], ['`envBool(env, "DEBUG")`', 'the boolean false'], ['`envList(env, "HOSTS")`', 'an array of "a" and "b"'], ['`requireEnv(env, ["DB_URL"])`', 'throws, naming DB_URL'], ['`Boolean(env.DEBUG)`', 'true, because the string is not empty']],
    hints: ['Only one of these makes the classic truthiness mistake.'],
    explanation: 'Each helper parses the string into the type you need. `requireEnv` throws because `DB_URL` is missing. `Boolean("false")` is the trap: any non-empty string is truthy.',
    skills: ['crud-validation'],
  }),
  matchEx({
    slug: 'match-path-helpers', title: 'node:path results',
    prompt: 'Match each call with its result for `p = "/srv/app/logs/out.log"`.',
    pairs: [['`path.posix.basename(p)`', 'out.log'], ['`path.posix.dirname(p)`', '/srv/app/logs'], ['`path.posix.extname(p)`', '.log'], ['`path.posix.basename(p, ".log")`', 'out'], ['`path.posix.join("/srv", "app", "../web")`', '/srv/web']],
    hints: ['`join` also resolves `..` segments.'],
    explanation: '`basename` returns the last segment, optionally without a given extension. `dirname` returns everything before it, and `extname` returns the extension including the dot. `join` normalizes, so `app/../web` becomes `web`.',
  }),
  matchEx({
    slug: 'match-url-parts', title: 'URL properties',
    prompt: 'Match each property of `new URL("https://api.example.com:8443/v1/users?page=2")` with its value.',
    pairs: [['`protocol`', 'https:'], ['`host`', 'api.example.com:8443'], ['`hostname`', 'api.example.com'], ['`pathname`', '/v1/users'], ['`search`', '?page=2'], ['`origin`', 'https://api.example.com:8443']],
    hints: ['`host` includes the port; `hostname` does not.', '`protocol` keeps its colon.'],
    explanation: 'The URL class splits a URL into named parts. `protocol` keeps the trailing colon, `host` includes the port while `hostname` does not, and `origin` combines protocol, host, and port, which is what browsers use for same-origin checks.',
  }),
  matchEx({
    slug: 'match-encodings', title: 'Encodings and their uses',
    prompt: 'Match each encoding with where you would typically use it.',
    pairs: [['utf8', 'Turning text into bytes and back'], ['base64', 'Carrying bytes inside JSON or HTTP headers'], ['hex', 'Displaying hashes and ids'], ['base64url', 'Tokens placed in URLs']],
    hints: ['Which encoding avoids `+`, `/`, and `=`?'],
    explanation: 'UTF-8 is the text encoding. Base64 is a compact way to carry bytes as text, hex is easy to read and compare (two characters per byte), and base64url is base64 made safe for URLs.',
  }),
  matchEx({
    slug: 'match-emitter-api', title: 'EventEmitter methods',
    prompt: 'Match each `EventEmitter` method with what it does.',
    pairs: [['`on(name, fn)`', 'Runs fn on every emit of name'], ['`once(name, fn)`', 'Runs fn on the next emit only'], ['`off(name, fn)`', 'Removes that exact function'], ['`emit(name, ...args)`', 'Calls listeners synchronously and returns a boolean'], ['`listenerCount(name)`', 'Reports how many listeners are registered']],
    hints: ['Only one of these calls the listeners.'],
    explanation: '`on` and `once` subscribe, `off` unsubscribes by reference, and `emit` runs every listener in registration order before returning whether there were any. `listenerCount` helps spot listener leaks.',
    skills: ['event-driven'],
  }),
  matchEx({
    slug: 'match-crypto-tools', title: 'node:crypto tools',
    prompt: 'Match each `node:crypto` function with its job.',
    pairs: [['`createHash("sha256")`', 'Fingerprint content deterministically'], ['`randomUUID()`', 'Generate a unique record id'], ['`randomBytes(32)`', 'Generate a secret token'], ['`scrypt(password, salt, 64, cb)`', 'Hash a password slowly'], ['`timingSafeEqual(a, b)`', 'Compare secrets in constant time']],
    hints: ['Only one of these is deliberately slow.'],
    explanation: 'Hashes give stable fingerprints, `randomUUID` gives ids, and `randomBytes` gives secret tokens. Passwords need a slow, salted function like `scrypt`. `timingSafeEqual` compares secrets without leaking how many leading bytes matched.',
    skills: ['tokens'],
  }),
  matchEx({
    slug: 'match-config-layers', title: 'Config layers',
    prompt: 'Match each config source with its usual role in layering.',
    pairs: [['Built-in defaults', 'Lowest priority, safe baseline in code'], ['Config file', 'Per-project settings, overrides defaults'], ['Environment variables', 'Per-deployment settings and secrets'], ['Command-line flags', 'Highest priority, one-off overrides']],
    hints: ['The most specific and most recent source wins.'],
    explanation: 'Each layer overrides the ones below it. Defaults keep the app runnable, the file holds project settings, env vars carry deployment-specific values and secrets, and flags let someone override a single run.',
  }),
  matchEx({
    slug: 'match-stream-terms', title: 'Stream vocabulary',
    prompt: 'Match each stream term with its meaning.',
    pairs: [['chunk', 'One piece of data delivered by a stream'], ['highWaterMark', 'Buffer size where write starts returning false'], ['backpressure', 'Slowing a producer to match its consumer'], ['drain', 'Event saying the buffer has room again'], ['pipeline', 'Connects streams and handles errors and backpressure']],
    hints: ['One of these is an event name.'],
    explanation: 'Streams deliver chunks. When the buffer passes the highWaterMark, `write` returns false, and backpressure means waiting for `drain`. `pipeline` wires streams together and manages both backpressure and error cleanup for you.',
    skills: ['streams'],
  }),
  matchEx({
    slug: 'match-scheduling', title: 'When code runs', difficulty: 2,
    prompt: 'Match each kind of code with when it runs relative to the current task.',
    pairs: [['Plain synchronous code', 'Runs to completion right now'], ['`Promise.then` callback', 'Runs once the current task finishes, before any timer'], ['`setTimeout(fn, 0)`', 'Runs on a later turn of the event loop'], ['Code after `await`', 'Resumes as a microtask, at least one tick later'], ['An `emit` listener', 'Runs synchronously inside the emit call']],
    hints: ['Microtasks run before macrotasks.'],
    explanation: 'Synchronous code, including event listeners, runs immediately. Promise callbacks and code after `await` are microtasks, which run as soon as the current task ends. Timers are macrotasks and wait for a later turn of the loop.',
    skills: ['async-control-flow'],
  }),
  matchEx({
    slug: 'match-promise-combinators', title: 'Promise combinators',
    prompt: 'Match each combinator with its behavior.',
    pairs: [['`Promise.all`', 'Fulfills with every result, rejects on the first failure'], ['`Promise.allSettled`', 'Waits for all and reports each outcome'], ['`Promise.race`', 'Settles like whichever promise settles first'], ['`Promise.resolve(value)`', 'Wraps a value in an already fulfilled promise']],
    hints: ['`race` cares about the first to settle, success or failure.'],
    explanation: '`all` is for results you need together. `allSettled` is for partial success. `race` powers timeouts, because a timer promise can settle first. `Promise.resolve` lifts a plain value into a promise, which is handy for fakes in tests.',
    skills: ['async-control-flow'],
  }),
  matchEx({
    slug: 'match-scale-fixes', title: 'Problems at scale', difficulty: 2,
    prompt: 'Match each production problem from the systems view with its fix.',
    pairs: [['A CPU-heavy image resize in a request handler', 'Move it to worker_threads or another service'], ['Memory grows while a fast producer writes', 'Wait for drain when write returns false'], ['`Promise.all` over 50,000 user ids', 'Use a worker pool with a concurrency limit'], ['In-memory sessions with several processes', 'Keep shared state in a database or cache'], ['Requests pile up during a traffic spike', 'Bound the queue and reject new work quickly']],
    hints: ['Each fix limits something: CPU on the main thread, memory, concurrency, or queue length.'],
    explanation: 'Blocking the single thread delays everyone, so CPU work moves off it. Backpressure bounds memory, pools bound concurrency, shared stores keep processes stateless, and a bounded queue with load shedding keeps latency predictable under overload.',
    skills: ['scalability', 'reliability'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, but only if you stay active.

At each checkpoint, **predict the next step before you reveal it**. In this course the prediction is often about the runtime: "what string does this env var hold?", "how many bytes is this?", "which callback runs first?", or "how much memory does this use?". Predicting and then checking is far stronger than reading passively.

### Worked example

Here is how to work one checkpoint. Suppose a step shows:

\`\`\`js
console.log('start');
setTimeout(() => console.log('timer'), 0);
Promise.resolve().then(() => console.log('promise'));
console.log('end');
\`\`\`

and asks *"What prints third?"* Before revealing, reason it out: synchronous code first (\`start\`, \`end\`), then microtasks (\`promise\`), then timers (\`timer\`). Commit to "\`promise\`", then reveal. If you had guessed \`timer\`, the next step's explanation of the microtask queue is exactly what you needed.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Reading only the final code. The broken intermediate versions show *why* the final shape is right.
- Moving on without re-deriving the solution. After the last step, cover it and write the function yourself.
`, [
  stepsEx({
    slug: 'worked-parse-args', title: 'Parsing command-line arguments',
    prompt: 'Goal: `parseArgs(argv)` turns `process.argv` into `{ flags, options, positionals }`. Example: `node cli.mjs build --watch --port=8080 -- --raw` gives flags `["watch"]`, options `{ port: "8080" }`, and positionals `["build", "--raw"]`.',
    steps: [
      { text: 'Start by dropping what is not user input:\n\n```js\nconst args = argv.slice(2);\n```',
        question: 'Why `slice(2)`?', options: ['To skip the node binary and the script path', 'To skip the first two flags'], answer: 0 },
      { text: 'The first two entries are always the binary and the script. Now classify each argument in a loop. `--name=value` is an option, `--name` alone is a flag, and anything else is positional:\n\n```js\nif (arg.startsWith("--") && arg.includes("=")) {\n  const eq = arg.indexOf("=");\n  options[arg.slice(2, eq)] = arg.slice(eq + 1);\n}\n```',
        question: 'Why split at `indexOf("=")` instead of `arg.split("=")`?', options: ['It is faster', 'A value may itself contain `=`, such as a URL with a query string'], answer: 1 },
      { text: 'Splitting at the first `=` only keeps values like `--url=https://x.dev/?a=b` intact. Next, the `--` marker:',
        question: 'After a bare `--`, how should `--raw` be treated?', options: ['As a flag named raw', 'As a positional argument, because `--` ends option parsing'], answer: 1 },
      { text: 'Everything after `--` is positional, which is how users pass values that start with dashes. Final shape:\n\n```js\nfunction parseArgs(argv) {\n  const out = { flags: [], options: {}, positionals: [] };\n  const args = argv.slice(2);\n  for (let i = 0; i < args.length; i++) {\n    const arg = args[i];\n    if (arg === "--") { out.positionals.push(...args.slice(i + 1)); break; }\n    if (arg.startsWith("--") && arg.includes("=")) {\n      const eq = arg.indexOf("=");\n      out.options[arg.slice(2, eq)] = arg.slice(eq + 1);\n    } else if (arg.startsWith("--")) out.flags.push(arg.slice(2));\n    else out.positionals.push(arg);\n  }\n  return out;\n}\n```\n\nThe function takes `argv` as a parameter, so tests pass a plain array.' },
    ],
    hints: ['Look at the shape of each argument: `--a=b`, `--a`, or something else.'],
    explanation: 'The parser skips the binary and script, then classifies each argument by shape. Splitting at the first `=` keeps values intact, and `--` switches everything after it to positional. Taking `argv` as a parameter keeps the function pure and testable.',
    skills: ['data-transformation'],
  }),
  stepsEx({
    slug: 'worked-load-config', title: 'Loading config from env',
    prompt: 'Goal: `loadConfig(env)` returns `{ port, debug, dbUrl }`, using defaults where sensible and failing fast, with every problem listed, when something is wrong.',
    steps: [
      { text: 'Every value in `env` is a string or `undefined`. A first attempt:\n\n```js\nconst port = Number(env.PORT);\nconst debug = Boolean(env.DEBUG);\n```',
        question: 'What are `port` and `debug` when `PORT` is unset and `DEBUG=false`?', options: ['`3000` and `false`', '`NaN` and `true`', '`0` and `false`'], answer: 1 },
      { text: '`Number(undefined)` is `NaN`, and `Boolean("false")` is `true`. Both need real parsing. Use helpers that check the format and fall back:\n\n```js\nconst port = envInt(env, "PORT", 3000);  // digits only, else 3000\nconst debug = env.DEBUG === "true";\n```',
        question: '`DB_URL` has no sensible default. What should happen when it is missing?', options: ['Use an empty string and let the first query fail', 'Throw at startup with a clear message'], answer: 1 },
      { text: 'A missing database URL should stop the app before it accepts traffic. Collect every problem instead of throwing on the first:\n\n```js\nconst errors = [];\nif (!env.DB_URL) errors.push("DB_URL is required");\nif (env.PORT !== undefined && !/^\\d+$/.test(env.PORT)) errors.push("PORT must be a number");\nif (errors.length) throw new Error(errors.join("; "));\n```',
        question: 'Where in the app should `loadConfig(process.env)` be called?', options: ['Once at startup, passing the result to the code that needs it', 'Inside each request handler, so changes are picked up'], answer: 0 },
      { text: 'Load once at startup and pass the config object down. Scattered `process.env` reads make behavior hard to test and hide missing variables until a rare code path runs. The function takes `env` as a parameter, so a test can call `loadConfig({ DB_URL: "x" })`.' },
    ],
    hints: ['Remember what type every env value has.'],
    explanation: 'Env values are strings, so numbers and booleans need explicit parsing. Required values without defaults are checked at startup, with all problems reported together. Loading once and passing `env` in keeps the config testable.',
    skills: ['crud-validation', 'error-handling'],
  }),
  stepsEx({
    slug: 'worked-route-match', title: 'Matching a route pattern',
    prompt: 'Goal: `routeMatch("/users/:id/posts/:postId", "/users/42/posts/7")` returns `{ id: "42", postId: "7" }`, or `null` if the path does not match.',
    steps: [
      { text: 'Split both into segments. Leading slashes produce an empty first piece, so filter empties out:\n\n```js\nconst pat = pattern.split("/").filter(Boolean);\nconst parts = path.split("/").filter(Boolean);\n```',
        question: 'What should happen if `pat` and `parts` have different lengths?', options: ['Match as many as possible', 'Return `null` right away'], answer: 1 },
      { text: 'Different segment counts can never match, so return `null` immediately. Then compare segment by segment:\n\n```js\nconst params = {};\nfor (let i = 0; i < pat.length; i++) {\n  if (pat[i].startsWith(":")) params[pat[i].slice(1)] = parts[i];\n  else if (pat[i] !== parts[i]) return null;\n}\nreturn params;\n```',
        question: 'For the path `/users/42/comments/7`, what is returned?', options: ['`{ id: "42", postId: "7" }`', '`null`, because `posts` does not equal `comments`'], answer: 1 },
      { text: 'Literal segments must match exactly, so `comments` fails. One more detail: the path might contain encoded characters, such as `/users/ada%20l`.',
        question: 'Should the captured value be `"ada%20l"` or `"ada l"`?', options: ['`"ada l"`, decoded with `decodeURIComponent`', '`"ada%20l"`, exactly as received'], answer: 0 },
      { text: 'Route params are usually decoded: `params[name] = decodeURIComponent(parts[i])`. Strip the query string before matching too, for example with `new URL(href).pathname`, so `?page=2` does not end up inside a segment.' },
    ],
    hints: ['A route and a path match only if they have the same number of segments.'],
    explanation: 'Splitting into segments makes matching a simple index-by-index comparison: `:name` segments capture, literal segments must be equal. Length checks, decoding, and stripping the query string handle the common edge cases.',
    skills: ['data-transformation'],
  }),
  stepsEx({
    slug: 'worked-truncate-bytes', title: 'Truncating text to a byte limit',
    prompt: 'Goal: `truncateToBytes(text, maxBytes)` returns the longest prefix of `text` whose UTF-8 encoding fits in `maxBytes`, without cutting a character in half.',
    steps: [
      { text: 'First idea: encode, slice the bytes, decode.\n\n```js\nBuffer.from(text, "utf8").subarray(0, maxBytes).toString("utf8")\n```',
        question: 'For `truncateToBytes("café", 4)`, what does this produce?', options: ['`"caf"`', '`"caf"` followed by a replacement character (�)', '`"café"`'], answer: 1 },
      { text: '`é` takes 2 bytes, so 4 bytes ends halfway through it. Decoding half a character produces �, the replacement character. Instead, walk character by character and add up sizes:\n\n```js\nlet used = 0;\nlet out = "";\nfor (const ch of text) {\n  const size = Buffer.byteLength(ch, "utf8");\n```',
        question: 'Why loop with `for...of` instead of `for (let i = 0; i < text.length; i++)`?', options: ['`for...of` visits whole characters, including emoji made of two UTF-16 units', 'It is shorter, with no other difference'], answer: 0 },
      { text: '`for...of` iterates by code point, so an emoji such as 🙂 (two UTF-16 units, 4 UTF-8 bytes) arrives as one `ch`. Finish the loop:\n\n```js\n  if (used + size > maxBytes) break;\n  used += size;\n  out += ch;\n}\nreturn out;\n```',
        question: 'What does `truncateToBytes("café", 4)` return now?', options: ['`"caf"`', '`"café"`', '`"caf"` followed by �'], answer: 0 },
      { text: '`c`, `a`, `f` use 3 bytes. Adding `é` would make 5, which is over 4, so the loop stops and returns `"caf"`. The result never contains half a character, and it always fits the column, the header, or whatever byte limit applies.' },
    ],
    hints: ['Some characters take more than one byte in UTF-8.'],
    explanation: 'Slicing bytes can cut a multi-byte character in half. Walking whole characters with `for...of` and summing `Buffer.byteLength` keeps every character intact while staying within the byte limit.',
  }),
  stepsEx({
    slug: 'worked-bus-unsubscribe', title: 'A bus whose on() returns unsubscribe',
    prompt: 'Goal: extend a closure bus so `on(name, fn)` returns a function that removes exactly that listener.',
    steps: [
      { text: 'The bus keeps a `Map` from name to an array of listeners. `on` pushes into the array. Now return a function from `on`:\n\n```js\non(name, fn) {\n  const list = listeners.get(name) ?? [];\n  listeners.set(name, [...list, fn]);\n  return () => { /* remove fn */ };\n}\n```',
        question: 'How should the returned function find the listener to remove?', options: ['By the function reference `fn`, captured in the closure', 'By position, since it was pushed last'], answer: 0 },
      { text: 'Position changes as other listeners come and go, but the closure still holds `fn`. Filter it out:\n\n```js\nreturn () => {\n  listeners.set(name, (listeners.get(name) ?? []).filter((f) => f !== fn));\n};\n```',
        question: 'The same function is registered twice, then one unsubscribe is called. How many copies remain with this filter?', options: ['One', 'Zero, because `filter` removes every matching reference'], answer: 1 },
      { text: '`filter` removes every copy of `fn`. If double registration should be allowed, remove only one copy with `indexOf` and `splice` on a copy of the array. A last subtlety: `emit` should iterate over a snapshot, `[...list]`, so a listener that unsubscribes during emit does not make the loop skip the next one.',
        question: 'Why is returning an unsubscribe function handy compared with a separate `off(name, fn)`?', options: ['The caller does not need to keep the handler around, only the returned function', 'It makes emit faster'], answer: 0 },
      { text: 'The returned function already remembers the name and the handler, so inline arrow functions become removable. This is the pattern many libraries use: `const stop = bus.on("tick", log); ... stop();`.' },
    ],
    hints: ['The closure created by `on` still knows `name` and `fn`.'],
    explanation: 'The unsubscribe function closes over the exact `name` and `fn`, so it can remove the right listener even if the caller used an inline arrow. Decide whether duplicate registrations are removed together, and emit over a snapshot so removals during emit are safe.',
    skills: ['event-driven', 'closures'],
  }),
  stepsEx({
    slug: 'worked-integrity-check', title: 'Checking a download\'s integrity',
    prompt: 'Goal: `integrityCheck(files, manifest)` returns the names of files whose SHA-256 does not match the manifest, plus any missing or unexpected files.',
    steps: [
      { text: 'A manifest maps names to expected hashes: `{ "app.js": "9f86d0...", "app.css": "a3f1..." }`. Start with a helper:\n\n```js\nconst sha = (s) => createHash("sha256").update(s).digest("hex");\n```',
        question: 'If one byte of `app.js` changes, how much of its hash changes?', options: ['About one character', 'It looks completely different'], answer: 1 },
      { text: 'Hashes change completely for any change, which is why they detect tampering and corruption. Compare each file:\n\n```js\nconst bad = [];\nfor (const [name, content] of Object.entries(files)) {\n  if (!(name in manifest)) bad.push(name + ": unexpected");\n  else if (sha(content) !== manifest[name].toLowerCase()) bad.push(name + ": mismatch");\n}\n```',
        question: 'A file listed in the manifest was never downloaded. Does this loop catch it?', options: ['Yes', 'No, the loop only visits files that exist'], answer: 1 },
      { text: 'The loop walks `files`, so a missing file is never visited. Add a second pass over the manifest:\n\n```js\nfor (const name of Object.keys(manifest)) {\n  if (!(name in files)) bad.push(name + ": missing");\n}\nreturn bad.sort();\n```\n\nSorting makes the output deterministic and easy to test.' },
    ],
    hints: ['Check both directions: files without manifest entries, and manifest entries without files.'],
    explanation: 'Integrity checking compares fresh hashes with trusted ones in both directions, so mismatches, extra files, and missing files are all reported. Lowercasing the expected hex avoids false alarms from formatting, and sorting keeps results stable.',
    skills: ['data-transformation'],
  }),
  stepsEx({
    slug: 'worked-shard-for', title: 'Stable sharding with a hash',
    prompt: 'Goal: `shardFor(userId, shardCount)` always sends the same user to the same shard, and spreads users roughly evenly.',
    steps: [
      { text: 'Option A is `Math.floor(Math.random() * shardCount)`.',
        question: 'What is wrong with random assignment?', options: ['Nothing', 'The same user lands on a different shard each time, so their data cannot be found again'], answer: 1 },
      { text: 'Sharding must be deterministic. A hash is deterministic and spreads inputs evenly, so hash the key and turn part of the digest into a number:\n\n```js\nconst hex = createHash("sha256").update(userId).digest("hex");\nconst n = parseInt(hex.slice(0, 8), 16);\nreturn n % shardCount;\n```',
        question: 'Why use only the first 8 hex characters?', options: ['8 hex characters are 32 bits, which `parseInt` turns into an exact integer', 'The rest of the hash is random noise'], answer: 0 },
      { text: 'A full 64-character hash is far larger than JavaScript numbers can represent exactly. 32 bits is plenty to spread keys across shards.',
        question: 'You grow from 4 shards to 5. Roughly what share of users now map to a different shard with `n % shardCount`?', options: ['About 20%', 'About 80%'], answer: 1 },
      { text: 'With plain modulo, a user keeps their shard only when `n % 4` equals `n % 5`, which holds for about 1 in 5 users, so roughly 80% move. That is fine for a fixed shard count, such as colors for avatars. Systems that add shards over time use **consistent hashing**, which moves only about 1/5 of keys.' },
    ],
    hints: ['A shard assignment that changes between calls loses data.'],
    explanation: 'A hash gives a deterministic, evenly spread number for each key, and modulo maps it to a shard. Using 32 bits keeps the integer exact. Plain modulo reshuffles most keys when the count changes, which is the motivation for consistent hashing.',
    skills: ['partitioning'],
  }),
  stepsEx({
    slug: 'worked-deep-merge', title: 'Deep-merging config layers',
    prompt: 'Goal: `deepMerge(base, override)` merges nested plain objects, lets `override` win on conflicts, replaces arrays instead of merging them, and never mutates either input.',
    steps: [
      { text: 'A shallow merge loses nested defaults:\n\n```js\n({ ...{ db: { host: "localhost", port: 5432 } }, ...{ db: { port: 6543 } } })\n```',
        question: 'What is `db` in the result?', options: ['`{ host: "localhost", port: 6543 }`', '`{ port: 6543 }`'], answer: 1 },
      { text: 'The override replaced the whole `db` object, so `host` is gone. Recurse when both sides hold plain objects:\n\n```js\nfunction deepMerge(base, override) {\n  const out = { ...base };\n  for (const [key, value] of Object.entries(override)) {\n    out[key] = isPlainObject(out[key]) && isPlainObject(value)\n      ? deepMerge(out[key], value)\n      : value;\n  }\n  return out;\n}\n```',
        question: 'Why does `isPlainObject` need to reject arrays?', options: ['Arrays would be merged by index, so `["a", "b"]` merged with `["c"]` would give `["c", "b"]`', 'Arrays cannot be spread'], answer: 0 },
      { text: 'Merging arrays by index is almost never what config wants, so arrays (and `null`) are treated as plain values and replaced. Check mutation: `out` starts as a copy, and each nested level is a fresh object from the recursive call.',
        question: 'Does `deepMerge` change `base.db`?', options: ['No, the recursive call copies `base.db` before writing', 'Yes, it writes into `base.db`'], answer: 0 },
      { text: 'Each level starts with `{ ...base }`, so writes go to new objects and both inputs stay untouched. Layering is now `[defaults, fileConfig, envConfig].reduce(deepMerge)`, and the last layer wins on every leaf.' },
    ],
    hints: ['Recurse only when both sides are plain objects.'],
    explanation: 'Recursing on plain objects keeps nested defaults that the override does not mention, while arrays and primitives are replaced. Copying at every level means neither input is mutated, which makes layering with `reduce` safe.',
    skills: ['recursion', 'immutability'],
  }),
  stepsEx({
    slug: 'worked-line-splitter', title: 'Lines across chunk boundaries',
    prompt: "Goal: process log chunks such as `'INFO start\\nWARN d'`, `'isk\\nERR'`, and `'OR full\\n'` into complete lines.",
    steps: [
      { text: 'Naive approach: split each chunk on `\\n` and treat every piece as a line.',
        question: 'What does the naive approach produce from the first chunk?', options: ['`["INFO start"]`', '`["INFO start", "WARN d"]`, where the second line is cut off'], answer: 1 },
      { text: '`WARN d` is half of `WARN disk`. The rest arrives in the next chunk. Keep the unfinished last piece in a variable that survives between chunks:\n\n```js\nlet partial = "";\nfunction push(chunk) {\n  const parts = (partial + chunk).split("\\n");\n  partial = parts.pop();\n  return parts;\n}\n```',
        question: 'What does `push("isk\\nERR")` return, and what is `partial` afterwards?', options: ['`["WARN disk"]`, with partial `"ERR"`', '`["isk"]`, with partial `"ERR"`'], answer: 0 },
      { text: 'The saved `"WARN d"` is joined with `"isk\\nERR"`, giving `"WARN disk\\nERR"`. Splitting yields one complete line, and `"ERR"` waits. The third chunk completes `ERROR full`.',
        question: 'The stream ends with `"last line"` and no final newline. What happens to it?', options: ['It is lost unless you flush `partial` at the end', 'It is returned automatically'], answer: 0 },
      { text: 'Add a `flush()` that returns `partial` if it is not empty, and call it when the stream ends. In a real Node stream, that is the `flush` callback of a `Transform`. The same closure works for any chunked input: sockets, file reads, or HTTP bodies.' },
    ],
    hints: ['After splitting, the last piece has no newline after it yet.'],
    explanation: 'Chunk boundaries are arbitrary, so a line splitter keeps the unfinished tail and joins it with the next chunk. A final flush emits the last line when the input does not end with a newline.',
    skills: ['streams', 'closures'],
  }),
  stepsEx({
    slug: 'worked-backpressure-writer', title: 'Writing with backpressure',
    prompt: 'Goal: copy 1 million rows to a slow destination without memory growing. The destination\'s `write(chunk)` returns `false` when its buffer passes `highWaterMark`.',
    steps: [
      { text: 'First version:\n\n```js\nfor (const row of rows) dest.write(row);\n```',
        question: 'The loop produces rows far faster than the destination accepts them. Where do the extra rows go?', options: ['They are dropped', 'They pile up in the destination\'s memory buffer'], answer: 1 },
      { text: 'Writes are never dropped. They queue in memory, and with 1 million rows the process can run out of memory. `write` returning `false` is the signal to stop:\n\n```js\nfor (const row of rows) {\n  if (!dest.write(row)) await once(dest, "drain");\n}\n```',
        question: 'With this loop, at most about how much data is buffered at once?', options: ['All 1 million rows', 'About one highWaterMark worth'], answer: 1 },
      { text: 'The producer pauses as soon as the buffer is full and resumes on `drain`, so memory stays flat no matter how many rows there are.',
        question: 'Which built-in does this handshake for you between two streams?', options: ['`readable.pipe(writable)` or `pipeline`', '`Promise.all`'], answer: 0 },
      { text: '`pipe` and `pipeline` pause the readable side when `write` returns false and resume it on `drain`. `pipeline` also destroys every stream if one fails, so prefer it in production code.' },
    ],
    hints: ['A `false` from `write` means "stop until drain".'],
    explanation: 'Ignoring `write`\'s return value lets data pile up in memory. Waiting for `drain` whenever `write` returns false caps the buffer at about one highWaterMark, and `pipeline` performs the same handshake and cleans up on errors.',
    skills: ['streams', 'async-control-flow'],
  }),
  stepsEx({
    slug: 'worked-map-concurrency', title: 'A worker pool with a concurrency limit',
    prompt: 'Goal: `mapWithConcurrency(items, limit, fn)` runs the async `fn` over all items with at most `limit` in flight, and returns results in input order.',
    steps: [
      { text: 'Two easy extremes: `Promise.all(items.map(fn))` and a `for...of` loop with `await`.',
        question: 'With 10,000 items, what goes wrong with `Promise.all(items.map(fn))`?', options: ['Results come back out of order', 'All 10,000 calls start at once and can overwhelm the database'], answer: 1 },
      { text: '`Promise.all` keeps order but starts everything at once. The serial loop is safe but slow. A pool sits between them: start `limit` workers, and let each one pull the next index until none are left:\n\n```js\nconst results = new Array(items.length);\nlet next = 0;\nasync function worker() {\n  while (next < items.length) {\n    const i = next++;\n    results[i] = await fn(items[i]);\n  }\n}\n```',
        question: 'Is `const i = next++` safe when several workers share `next`?', options: ['Yes, JavaScript runs one piece of code at a time, so nothing interrupts it', 'No, two workers can get the same index'], answer: 0 },
      { text: 'There is one thread, and nothing interrupts code between `await`s, so each worker claims a unique index. Writing into `results[i]` keeps input order even when calls finish out of order.',
        question: 'How do you wait for everything to finish?', options: ['`await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))`', '`await worker()` once'], answer: 0 },
      { text: 'Start `min(limit, items.length)` workers and wait for all of them:\n\n```js\nawait Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));\nreturn results;\n```\n\nIf any `fn` rejects, `Promise.all` rejects. Production pools add a bounded queue and reject new work when it is full, which is load shedding.' },
    ],
    hints: ['Each worker loops, claiming the next unclaimed index.'],
    explanation: 'A pool caps concurrency by running a fixed number of workers that pull indexes from a shared counter. The single-threaded event loop makes `next++` safe, and writing results by index preserves order.',
    skills: ['async-control-flow', 'reliability'],
  }),
  stepsEx({
    slug: 'worked-cluster-sizing', title: 'Sizing a Node service',
    prompt: 'Goal: decide how many Node processes a thumbnail API needs. Each request spends 4 ms of CPU on the main thread, and peak traffic is 900 requests per second.',
    steps: [
      { text: 'One process runs JavaScript on one thread, one task at a time.',
        question: 'What is the most one process can handle?', options: ['1000 / 4 = 250 requests per second', 'Unlimited, because Node is asynchronous'], answer: 0 },
      { text: 'Asynchronous I/O is free while waiting, but CPU time is not. At 4 ms each, one process tops out at 250 req/s.',
        question: 'How many processes are needed for 900 req/s at that ceiling?', options: ['3', '4'], answer: 1 },
      { text: '900 / 250 = 3.6, so at least 4 processes. Running at 100% leaves no headroom, so plan for about 70% utilization: 900 / (250 x 0.7), which is about 5.1, so 6 processes.',
        question: 'The service keeps an in-memory map of rate-limit counters per user. What breaks with 6 processes behind a load balancer?', options: ['Nothing', 'Each process counts separately, so a user can get up to 6 times the limit'], answer: 1 },
      { text: 'Per-process state splits across instances. Move the counters to a shared store such as Redis, so the processes stay stateless. And if one resize takes 400 ms of CPU, move it off the main thread (`worker_threads` or a separate service), or every request behind it waits.' },
    ],
    hints: ['CPU time per request sets the ceiling for one thread.'],
    explanation: 'Throughput per process is 1000 divided by CPU milliseconds per request. Divide peak load by that, then add headroom. Scaling out also means moving shared state such as sessions and counters out of process memory.',
    skills: ['capacity-estimation', 'scalability'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
