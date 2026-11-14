import { writtenEx, outputEx, reviewEx, traceStateEx, retrieve, code } from '../_lib.mjs';

// Explain-back items (wave 15 core shape): one short written answer per core lesson of the runtime and patterns
// modules, appended to the lesson by the course spec. The new lessons (workbench, files, streams, http-server,
// graceful-shutdown) carry their own explain-back inline.

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation, skills }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });

export const EXPLAIN_BACKS = {
  'runtime/process-and-env': explain({
    slug: 'explain-env-config',
    title: 'Explain: reading config from env',
    prompt: 'In 2–3 sentences, explain why `if (process.env.DEBUG) { ... }` is a bug, and where and how a server should read its environment settings instead.',
    solution:
      'Every env value is a string, so DEBUG=false gives the truthy string "false" and the branch runs. A server should read process.env once at startup in a loadConfig(env) function that parses each value explicitly (numbers, booleans, required keys) and fails fast with a clear message, then pass the typed config to the rest of the code.',
    rubric: [
      { id: 'strings', label: 'Says env values are always strings, so "false" is truthy.' },
      { id: 'parse-explicitly', label: 'Says booleans and numbers must be parsed explicitly, with required keys checked.' },
      { id: 'once-at-startup', label: 'Says config is loaded once at startup (env passed in) and handed to the code that needs it.' },
    ],
    hints: ['What type is `process.env.DEBUG` when it is set to false?'],
    explanation: 'Parsing config once, at the edge, turns a string bag into a typed object and moves every config error to startup, where it is cheap to notice.',
    skills: ['crud-validation'],
  }),
  'runtime/paths-and-urls': explain({
    slug: 'explain-url-parsing',
    title: 'Explain: parse URLs, do not split them',
    prompt: 'In 2–3 sentences, explain why server code should read a request path and query with `new URL(...)` and `searchParams` instead of `split("?")` and `split("&")`.',
    solution:
      'URL parsing handles the cases hand-written splits miss: percent-encoding (%20, +), repeated keys, missing values, fragments and a ? inside a value. searchParams.get returns decoded strings or null, so the code only has to validate the value; string splitting silently gives wrong or encoded values.',
    rubric: [
      { id: 'edge-cases', label: 'Names at least two cases splitting gets wrong (encoding, repeated keys, missing values, fragments).' },
      { id: 'decoded-null', label: 'Says searchParams returns decoded strings, or null when the key is missing.' },
      { id: 'still-validate', label: 'Notes the values are still strings that must be validated or converted.' },
    ],
    hints: ['What does `"a%20b"` become after split, and after searchParams.get?'],
    explanation: 'The URL class implements the WHATWG URL standard, the same parser browsers use, so server and client agree on what a URL means.',
    skills: ['http-semantics'],
  }),
  'runtime/buffers-and-encoding': explain({
    slug: 'explain-bytes-vs-chars',
    title: 'Explain: bytes, characters and base64',
    prompt: 'In 2–3 sentences, explain the difference between `s.length` and `Buffer.byteLength(s)`, where that difference matters in a web server, and why base64 is not a security measure.',
    solution:
      's.length counts UTF-16 code units while byteLength counts UTF-8 bytes, so "é" is 1 character but 2 bytes. It matters wherever limits are in bytes: Content-Length, body size limits, database column sizes. Base64 only re-encodes bytes as text; anyone can decode it, so it hides nothing.',
    rubric: [
      { id: 'units', label: 'Says length counts characters (code units) and byteLength counts encoded bytes, with an example.' },
      { id: 'where', label: 'Names a byte-based place it matters (Content-Length, size limits, storage).' },
      { id: 'base64', label: 'Says base64 is a reversible encoding, not encryption.' },
    ],
    hints: ['How many bytes is "café" in UTF-8?'],
    explanation: 'Protocols and disks count bytes; JavaScript strings count UTF-16 units. Converting at the boundary, deliberately, is what keeps limits and headers correct.',
    skills: ['tokens'],
  }),
  'runtime/events': explain({
    slug: 'explain-emit-sync',
    title: 'Explain: emit is synchronous',
    prompt: 'In 2–3 sentences, explain when the listeners run during `emitter.emit("order", data)`, and what that means for a slow or throwing listener.',
    solution:
      'emit calls every listener synchronously, in registration order, before it returns. So a slow listener blocks the code that called emit, and a listener that throws makes emit itself throw, skipping the remaining listeners. Slow work belongs in an async job, and listeners should catch their own errors.',
    rubric: [
      { id: 'sync-order', label: 'Says listeners run synchronously, in registration order, before emit returns.' },
      { id: 'slow-blocks', label: 'Says a slow listener blocks the caller (and the event loop).' },
      { id: 'throw-propagates', label: 'Says a throwing listener makes emit throw and later listeners do not run.' },
    ],
    hints: ['Trace what `log` holds right after `emit` returns.'],
    explanation: 'EventEmitter is a synchronous call list with a nice API. Treat a listener like a function call inside emit, because that is what it is.',
    skills: ['event-driven'],
  }),
  'node-patterns/crypto-and-ids': explain({
    slug: 'explain-which-crypto',
    title: 'Explain: which crypto tool for which job',
    prompt: 'In 2–3 sentences, explain when you use SHA-256, when you use scrypt, and when you use `randomUUID` or `randomBytes` in a CRUD app.',
    solution:
      'SHA-256 is a fast, deterministic fingerprint: cache keys, ETags, file integrity, shard choice. Passwords need scrypt (or bcrypt/argon2) with a salt, because a fast hash lets attackers try billions of guesses. Ids and tokens that must be unguessable come from randomUUID or randomBytes, never from a hash of predictable data.',
    rubric: [
      { id: 'sha-fingerprint', label: 'Uses SHA-256 for deterministic fingerprints (cache keys, integrity, ETags).' },
      { id: 'scrypt-passwords', label: 'Uses a slow salted hash (scrypt/bcrypt/argon2) for passwords, and says why.' },
      { id: 'random-tokens', label: 'Uses randomUUID/randomBytes for unguessable ids or tokens.' },
    ],
    hints: ['Which of the three must give the same answer every time, and which must not?'],
    explanation: 'Determinism is a feature for fingerprints and a vulnerability for secrets. Picking the tool by that property avoids the classic mistakes.',
    skills: ['tokens'],
  }),
  'node-patterns/json-config': explain({
    slug: 'explain-config-layers',
    title: 'Explain: layering config safely',
    prompt: 'In 2–3 sentences, explain what goes wrong with `{ ...defaults, ...fileConfig }` when the config has nested objects, and how a config loader should treat a file that is not valid JSON.',
    solution:
      'Spread is shallow: a nested server object in fileConfig replaces the whole defaults.server, so keys like timeout disappear. Nested config needs a deep merge (copying, not mutating). A file with invalid JSON should stop startup with a clear error naming the file, not fall back to defaults silently.',
    rubric: [
      { id: 'shallow', label: 'Says spread is shallow, so a nested object replaces the default one and loses keys.' },
      { id: 'deep-merge', label: 'Says nested config needs a deep merge that copies instead of mutating.' },
      { id: 'fail-fast', label: 'Says invalid JSON should fail startup loudly rather than silently use defaults.' },
    ],
    hints: ['What happens to defaults.server.timeout?'],
    explanation: 'Config bugs are cheapest at startup. A loader that merges deeply and refuses broken input turns a confusing production incident into a one-line error on boot.',
    skills: ['error-handling'],
  }),
};

/** Lesson core picks: code items marked tier core (the explain-back and one quiz/prediction complete the set). */
export const CORE_CODE = {
  'runtime/process-and-env': ['require-env', 'load-config'],
  'runtime/paths-and-urls': ['query-to-record', 'parse-url-parts'],
  'runtime/buffers-and-encoding': ['basic-auth', 'char-vs-bytes'],
  'runtime/events': ['create-bus', 'bus-with-off'],
  'node-patterns/crypto-and-ids': ['cache-key', 'make-token'],
  'node-patterns/json-config': ['parse-json-safe', 'coerce-config-types'],
  'workbench/npm-and-scripts': ['match-npm-commands', 'fill-scripts'],
  'workbench/dev-loop': ['debug-order-total'],
  'workbench/git-basics': ['match-git-commands', 'branch-pushed-secret'],
};

// ---------- Wave 15 round 2 (c04): one core new-format item per module, and the errors-modules retrieval ----------

/** runtime: trace EventEmitter's synchronous, in-order dispatch (and `once`). Core in runtime/events. */
const traceEmitOrder = await traceStateEx({
  slug: 'trace-emit-order',
  title: 'Trace: when do the listeners run?',
  skills: ['event-driven'],
  code: code`
    import { EventEmitter } from 'node:events';
    const bus = new EventEmitter();
    const log = [];
    bus.on('saved', (id) => log.push('audit ' + id));
    bus.once('saved', (id) => log.push('email ' + id));
    log.push('before');
    bus.emit('saved', 7);
    log.push('after');
    bus.emit('saved', 8);
    console.log(log.length, bus.listenerCount('saved'));
  `,
  probes: { 8: ['log'], 10: ['log', "bus.listenerCount('saved')"] },
  ask: [{ line: 8, vars: ['log'] }, { line: 10, vars: ['log', "bus.listenerCount('saved')"] }],
  hints: ['Each probe records the state just before its line runs.', '`emit` calls every listener before it returns; a `once` listener is removed after its first call.'],
  tier: 'core',
  explanation:
    'Both listeners ran inside the first `emit`, in registration order, before `log.push("after")`: emit is a synchronous loop over the listener list. The `once` listener removed itself after its first call, so the second emit only reaches the audit listener and one listener is left.',
});

/** node-patterns: review a "make saves safer" PR that gets the atomic write and the error handling wrong. Core in node-patterns/files-and-json. */
const reviewTaskStore = reviewEx({
  slug: 'review-task-store',
  title: 'Review: a "safer saves" PR for the JSON store',
  prompt: 'A teammate says this PR makes the task store crash-safe. Flag every line that is still wrong and tag it.',
  before: code`
    import fs from 'node:fs/promises';

    export async function saveTasks(file, tasks) {
      await fs.writeFile(file, JSON.stringify(tasks, null, 2));
    }

    export async function loadTasks(file) {
      const text = await fs.readFile(file, 'utf8');
      return JSON.parse(text);
    }
  `,
  after: code`
    import fs from 'node:fs/promises';
    import os from 'node:os';
    import path from 'node:path';

    export async function saveTasks(file, tasks) {
      const tmp = path.join(os.tmpdir(), 'tasks.json.tmp');
      await fs.writeFile(tmp, JSON.stringify(tasks, null, 2));
      fs.rename(tmp, file);
    }

    export async function loadTasks(file) {
      try {
        const text = await fs.readFile(file, 'utf8');
        return JSON.parse(text);
      } catch {
        return [];
      }
    }
  `,
  issues: [
    { match: "os.tmpdir(), 'tasks.json.tmp'", category: 'bug', note: 'The temp file must sit next to the target: across volumes rename fails with EXDEV, and a fixed name is shared by concurrent saves. Use `file + ".tmp"` (plus a unique suffix).' },
    { match: 'fs.rename(tmp, file);', category: 'bug', note: 'Not awaited: saveTasks resolves before the rename, the next read sees old data, and a rename error becomes an unhandled rejection.' },
    { match: '} catch {', category: 'bug', note: 'Every error becomes an empty list. Only ENOENT means "no data yet"; a corrupt file must fail loudly, or the next save overwrites real data with [].' },
  ],
  tier: 'core',
  skills: ['error-handling'],
  hints: ['Check where the temp file lives, whether every promise is awaited, and which errors the catch swallows.'],
  explanation:
    'The PR has the right idea (temp file, then rename) but loses each guarantee in the details. Atomic replace needs the temp file on the same file system as the target and an awaited rename; a load that treats every error as "empty" turns corruption into silent data loss on the next save.',
});

/** errors-modules retrieval at the top of files-and-json: wrap the rethrow with a cause. */
const retrieveCause = retrieve('errors-modules/errors/wrap-with-cause', outputEx({
  slug: 'output-load-with-cause',
  title: 'Wrap the parse error',
  code: code`
    function loadConfig(text, file) {
      try {
        return JSON.parse(text);
      } catch (err) {
        throw new Error('cannot load ' + file, { cause: err });
      }
    }
    try {
      loadConfig('{"port": 80,', 'config.json');
    } catch (err) {
      console.log(err.message);
      console.log(err.cause instanceof SyntaxError);
      console.log(err.cause === undefined);
    }
  `,
  difficulty: 1,
  skills: ['error-handling'],
  hints: ['The new error carries the original one in `cause`.'],
  explanation:
    'The outer message says which file failed; `cause` keeps the original SyntaxError with its own message and stack. readJson below rethrows anything that is not ENOENT, and a caller that adds context should wrap it the same way instead of building a new message by concatenation.',
}));

/** Items added to a lesson: `prepend` opens it (retrievals), `append` goes before the explain-back. */
const ADDED = {
  'runtime/events': { append: [traceEmitOrder] },
  'node-patterns/files-and-json': { prepend: [retrieveCause], append: [reviewTaskStore] },
};

/** Appends the explain-backs and marks the core picks (mutates and returns the course). */
export function applyCoreShape(course) {
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    const added = ADDED[key];
    if (added) l.exercises = [...(added.prepend ?? []), ...l.exercises, ...(added.append ?? [])];
    if (EXPLAIN_BACKS[key]) l.exercises = [...l.exercises, EXPLAIN_BACKS[key]];
    for (const slug of CORE_CODE[key] ?? []) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex) throw new Error(`node-core: no exercise ${key}/${slug} to mark core`);
      ex.tier = 'core';
    }
  }
  return course;
}
