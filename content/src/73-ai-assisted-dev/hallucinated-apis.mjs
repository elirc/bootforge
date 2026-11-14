import { lesson, module_, quiz, matchEx, outputEx, reviewEx, retrieve, code } from '../_lib.mjs';
import { compileQuiz, withRules } from '../_ts.mjs';
import { fixEx } from '../_reading.mjs';
import { EXPLAIN_BACKS } from './explain-backs.mjs';

// AI-assisted development (73), module 4: catching hallucinated library APIs (c20, wave 15). Every claim about an
// API is checked at build time: compileQuiz runs the real TypeScript compiler against the installed @types
// (node 22, react 18, express 4), and output items run in real Node 22.

const lessonMd = `
## Catching hallucinated library APIs

Assistants write calls to APIs that sound right: \`fs.promises.exists\`, \`rows.sortBy\`, \`structuredClone(obj, { omit })\`, \`express.json({ maxSize })\`, React 19's \`useActionState\` in a React 18 app. They are plausible because similar APIs exist somewhere, in another library, another version or another language. There are three ways such a call fails, and they need different checks:

| Hallucination | What happens at run time | What catches it |
|---|---|---|
| A method that does not exist | \`TypeError: x is not a function\` when that line runs | The type checker (TS2339, TS2305), or running the code |
| An option that does not exist | **Nothing**: the option is ignored or misread | The type checker's excess-property check (TS2353); a test of the behaviour |
| An API from another version | Works in the docs, fails or behaves differently here | The installed version (lockfile), the docs **for that version** |

> **Recap.** Types describe what the code claims, and \`any\`, \`as\` and unchecked JSON are where those claims stop being checked ([Where types lie](/lesson/read-ts/types-as-docs/type-lies)). Here the type checker becomes a verifier: real \`@types\` packages know which methods and options exist in the version you installed.

### Worked example

The assistant wrote this "small helper module":

\`\`\`js
export function toPublic(row) {
  const copy = structuredClone(row, { omit: ['owner_id'] });
  return { ...copy, tags: copy.tags.split(',', { trim: true }) };
}
export const newestFirst = (rows) => rows.sortBy((r) => r.updated_at, 'desc');
\`\`\`

Read it as a list of API claims and check each one. \`structuredClone\` exists, but its options are \`{ transfer }\` only: \`omit\` is silently ignored, so \`owner_id\` leaks into the public object. \`split\` exists, but its second argument is a numeric limit: the object becomes 0, so every task has no tags. \`sortBy\` does not exist on arrays: the first call throws. Only the last one fails loudly. In TypeScript all three are compile errors (TS2353, TS2769, TS2551), which is the cheapest check there is; in JavaScript only a test of the actual output catches the first two.

### Check the version you actually run

Advice is often right for a different major version. Express 5 forwards a rejected promise from an \`async\` handler to the error middleware; **Express 4**, which this app uses, does not. React 19 has \`useActionState\`; React 18 does not. Before applying a suggestion, read the installed version from the lockfile (\`package-lock.json\`, or \`npm ls express\`) and read the docs for that version.

### Check the package exists

A suggested package may not exist, or may be a look-alike of a real one (\`express-helmet-lite\` instead of \`helmet\`). Attackers register commonly hallucinated names. Before installing, confirm the exact name on the registry, its repository, its maintainers and its download history, and prefer a dependency the project already has.

### Common mistakes

- Treating "it ran once" as "every option worked": ignored options do not throw.
- Silencing the type checker with \`as any\` where it reports a missing method or option.
- Copying a fix from docs or an answer for a different major version.
- Running \`npm install\` on a name you have never seen before checking that it is real.
`;

const quizExpress4 = retrieve('read-node/handlers-workers/express4-async-errors', quiz({
  slug: 'quiz-advice-for-express-5', title: 'Advice written for Express 5', difficulty: 2, tier: 'core', skills: ['ai-assisted-dev', 'error-handling'],
  prompt: 'The assistant says: "Express forwards errors thrown in `async` handlers to your error middleware, so no wrapper is needed." Your `package-lock.json` pins Express 4.22. What happens when such a handler rejects?',
  options: [
    'The error middleware runs and answers 500, exactly as the advice says',
    'Express retries the handler once, then answers 503 Service Unavailable',
    'The rejection is not forwarded: the request hangs or the process logs it',
    'TypeScript rejects the async handler at compile time with an error',
  ],
  answer: 2,
  hints: ['Which major version forwards rejected promises from handlers?'],
  explanation: 'Forwarding rejected promises is an Express 5 feature. In Express 4 an async handler\'s rejection must be passed with `next(err)` or a wrapper, or the request never gets a response. The types accept async handlers in both versions, so only the installed version, read from the lockfile, tells you which advice applies.',
}));

const compileExists = compileQuiz({
  slug: 'compile-fs-exists', title: 'Does `exists` exist?', difficulty: 2, tier: 'core', skills: ['ai-assisted-dev', 'type-narrowing'],
  code: code`
    import { readFile, exists } from 'node:fs/promises';

    export async function loadSettings(path: string): Promise<string | null> {
      if (await exists(path)) return readFile(path, 'utf8');
      return null;
    }
  `,
  answer: 2305,
  line: 1,
  choices: [
    { code: 2305, text: "Error: module 'node:fs/promises' has no exported member 'exists'." },
    { code: 2322, text: "Error: type 'Buffer' is not assignable to the return type 'string | null'." },
    { code: 2554, text: 'Error: readFile expects only 1 argument, but this call passes it 2 arguments.' },
  ],
  explanation: 'Node\'s promise API has no `exists`: there is a deprecated callback `fs.exists` and a sync `existsSync`, which is why the name sounds right. The compiler reads the installed `@types/node` and rejects the import on line 1. The real check is `access(path)` in a try/catch, or simply reading the file and treating `ENOENT` as "missing". `readFile(path, \'utf8\')` is correct and returns a string.',
});

const compileSqlite = compileQuiz({
  slug: 'compile-sqlite-get-all', title: 'A method from another driver', difficulty: 2, skills: ['ai-assisted-dev'],
  code: code`
    import { DatabaseSync } from 'node:sqlite';

    const db = new DatabaseSync(':memory:');
    db.exec('CREATE TABLE tasks (id INTEGER PRIMARY KEY, title TEXT)');

    export function titles(): unknown[] {
      return db.prepare('SELECT title FROM tasks ORDER BY id').getAll();
    }
  `,
  answer: 2339,
  choices: [
    { code: 2339, text: "Error: property 'getAll' does not exist on type 'StatementSync'." },
    { code: 2345, text: "Error: argument ':memory:' is not assignable to parameter of type 'URL'." },
    { code: 2305, text: "Error: module 'node:sqlite' has no exported member 'DatabaseSync'." },
  ],
  explanation: '`node:sqlite` statements have `all()`, `get()`, `run()` and `iterate()`. `getAll` is a plausible blend of names from other drivers. The type checker knows the real `StatementSync` from `@types/node` and points at the call; in plain JavaScript the same line throws `TypeError` the first time it runs.',
});

const compileReact = compileQuiz({
  slug: 'compile-react-19-hook', title: 'A React 19 hook in a React 18 app', difficulty: 2, language: 'tsx', skills: ['ai-assisted-dev'],
  code: code`
    import { useActionState } from 'react';

    export function SaveButton({ save }: { save: () => Promise<string> }) {
      const [message, run] = useActionState(async () => save(), '');
      return <button onClick={() => run()}>{message || 'Save'}</button>;
    }
  `,
  answer: 2305,
  line: 1,
  choices: [
    { code: 2305, text: "Error: module 'react' has no exported member 'useActionState'." },
    { code: 2322, text: "Error: type 'Promise<string>' is not assignable to type 'string'." },
    { code: 7031, text: "Error: binding element 'save' implicitly has an 'any' type." },
  ],
  explanation: '`useActionState` is a React 19 hook. This app installs React 18 and `@types/react` 18, so the import fails on line 1. The code itself is reasonable React 19 code, which is the point: version-mismatched advice looks correct. Read the version from the lockfile before you apply a suggestion that uses a new API.',
});

const compileExpressAsync = compileQuiz({
  slug: 'compile-express4-async', title: 'What the compiler cannot see', difficulty: 2, skills: ['ai-assisted-dev', 'error-handling'],
  code: code`
    import express from 'express';

    const app = express();

    app.get('/tasks/:id', async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) throw new Error('bad id');
      res.json({ id });
    });

    export default app;
  `,
  answer: 'compiles',
  compilesText: 'It compiles without errors under Express 4 types.',
  choices: [
    { code: 2345, text: 'Error: an async function is not assignable to RequestHandler.' },
    { code: 7006, text: "Error: parameter 'req' implicitly has an 'any' type." },
    { code: 2339, text: "Error: property 'id' does not exist on type 'ParamsDictionary'." },
  ],
  explanation: 'It compiles: Express 4 types accept an async handler, and `req.params.id` is a string. But at run time Express 4 does not forward the rejected promise, so a thrown `bad id` never reaches the error middleware. The type checker verifies names and shapes, not version behaviour; that part is checked by reading the installed version and by a test that sends a bad id.',
});

const compileUuid = compileQuiz({
  slug: 'compile-uuid-prefix', title: 'An invented option', difficulty: 2, skills: ['ai-assisted-dev'],
  code: code`
    import { randomUUID } from 'node:crypto';

    export function newTaskId(): string {
      return randomUUID({ prefix: 'task_' });
    }
  `,
  answer: 2353,
  choices: [
    { code: 2353, text: "Error: object literal may only specify known properties, and 'prefix' does not exist." },
    { code: 2554, text: 'Error: randomUUID expects 0 arguments, but this call passes 1 argument.' },
    { code: 2322, text: "Error: type 'Buffer' is not assignable to the declared return type 'string'." },
  ],
  explanation: '`randomUUID` takes one option, `disableEntropyCache`. In JavaScript the invented `prefix` is silently ignored and the ids come back without it, so code that later checks for `task_` misbehaves far from the cause. TypeScript\'s excess-property check rejects unknown keys in an object literal, which turns a silent hallucination into a compile error. Build the prefix yourself: `\'task_\' + randomUUID()`.',
});

const outputSilent = outputEx({
  slug: 'output-ignored-options', title: 'Options that fail silently', difficulty: 2, skills: ['ai-assisted-dev'],
  prompt: 'These lines come from generated code. Every API named here exists, but two of the options do not. Predict exactly what real Node prints.',
  code: code`
    const tags = 'work, urgent'.split(',', { trim: true });
    const pub = structuredClone({ id: 1, ownerId: 7 }, { omit: ['ownerId'] });

    console.log(tags);
    console.log(pub);
    console.log(typeof [].sortBy, typeof [].toSorted);
  `,
  hints: ['`split`\'s second argument is a number: what number is an object?', '`structuredClone` knows one option, `transfer`.'],
  explanation: '`split` reads `{ trim: true }` as a limit, which becomes 0, so it returns `[]`. `structuredClone` ignores `omit`, so `ownerId` is still there. Neither throws. `sortBy` does not exist (`undefined`), while `toSorted` does in Node 22. Silent failures like the first two are why every option in generated code is checked against the docs, the types or a test of the output.',
});

const fixHelpers = withRules(fixEx({
  slug: 'fix-hallucinated-helpers', title: 'Fix the generated helpers with the type checker', difficulty: 2, tier: 'core', language: 'ts', skills: ['ai-assisted-dev', 'code-reading'],
  prompt: 'The assistant generated these two helpers. They do not compile, because they use an option and a method that do not exist. Rewrite them with real APIs: `toPublic(row)` returns **only** `{ id, title, tags }`, with `tags` split on commas, trimmed and with empty entries removed; `newestFirst(rows)` returns a new array sorted by `updated_at` (ISO strings), newest first, with rows of equal `updated_at` kept in their input order, and leaves the input array untouched. No `any`, no `as` casts.',
  buggy: code`
    type Row = { id: number; owner_id: number; title: string; tags: string; updated_at: string };
    type PublicTask = { id: number; title: string; tags: string[] };

    export function toPublic(row: Row): PublicTask {
      const copy = structuredClone(row, { omit: ['owner_id', 'updated_at'] });
      return { ...copy, tags: copy.tags.split(',', { trim: true }) };
    }

    export function newestFirst(rows: readonly Row[]): Row[] {
      return rows.sortBy((r) => r.updated_at, 'desc');
    }
  `,
  fixed: code`
    type Row = { id: number; owner_id: number; title: string; tags: string; updated_at: string };
    type PublicTask = { id: number; title: string; tags: string[] };

    export function toPublic(row: Row): PublicTask {
      const tags = row.tags.split(',').map((t) => t.trim()).filter((t) => t !== '');
      return { id: row.id, title: row.title, tags };
    }

    export function newestFirst(rows: readonly Row[]): Row[] {
      return rows.toSorted((a, b) => (a.updated_at < b.updated_at ? 1 : a.updated_at > b.updated_at ? -1 : 0));
    }
  `,
  tests: [
    { name: 'toPublic returns exactly id, title and tags', code: "assert.equal(typeof mod.toPublic, 'function', 'export a function named toPublic');\nassert.deepStrictEqual(mod.toPublic({ id: 1, owner_id: 7, title: 'Ship', tags: 'work, urgent', updated_at: '2026-01-02T10:00:00Z' }), { id: 1, title: 'Ship', tags: ['work', 'urgent'] });" },
    { name: 'empty and blank tags are dropped', code: "assert.deepStrictEqual(mod.toPublic({ id: 2, owner_id: 7, title: 'x', tags: '', updated_at: 'z' }).tags, []);\nassert.deepStrictEqual(mod.toPublic({ id: 3, owner_id: 7, title: 'x', tags: ' a ,, b ,', updated_at: 'z' }).tags, ['a', 'b']);" },
    { name: 'newestFirst sorts by updated_at, newest first', code: "assert.equal(typeof mod.newestFirst, 'function', 'export a function named newestFirst');\nconst rows = [{ id: 1, updated_at: '2026-01-02T10:00:00Z' }, { id: 2, updated_at: '2026-03-01T09:00:00Z' }, { id: 3, updated_at: '2026-02-15T23:59:59Z' }];\nassert.deepStrictEqual(mod.newestFirst(rows).map((r) => r.id), [2, 3, 1]);" },
    { name: 'rows with the same updated_at keep their order', code: "const rows = [{ id: 1, updated_at: '2026-01-01' }, { id: 2, updated_at: '2026-01-01' }, { id: 3, updated_at: '2026-02-01' }, { id: 4, updated_at: '2026-01-01' }, { id: 5, updated_at: '2026-02-01' }];\nassert.deepStrictEqual(mod.newestFirst(rows).map((r) => r.id), [3, 5, 1, 2, 4]);" },
    { name: 'newestFirst leaves the input untouched', code: "const rows = Object.freeze([Object.freeze({ id: 1, updated_at: '2026-01-01' }), Object.freeze({ id: 2, updated_at: '2026-05-01' })]);\nconst out = mod.newestFirst(rows);\nassert.deepStrictEqual(out.map((r) => r.id), [2, 1]);\nassert.notEqual(out, rows);\nassert.deepStrictEqual(rows.map((r) => r.id), [1, 2]);" },
  ],
  hints: ['Read the compiler errors: they name the option and the method that do not exist.', 'Build the public object field by field instead of cloning and omitting.', '`toSorted` returns a new array; ISO strings compare correctly with `<` and `>`.'],
  explanation: 'The compiler found all three hallucinations before any test ran: the `omit` option, the object passed as `split`\'s limit, and `sortBy`. The fix uses APIs that exist: an explicit public object (which also cannot leak a new column later), `split`/`map`/`filter`, and `toSorted`, which copies. Forbidding `any` and `as` keeps the checker from being silenced instead of satisfied.',
}), { forbid: ['any', 'as'] });

const reviewSetup = reviewEx({
  slug: 'review-generated-app-setup', title: 'Review: a generated "harden the app" PR', tier: 'core', skills: ['ai-assisted-dev', 'error-handling'],
  prompt: 'The assistant opened this PR to "harden the Express 4 app: security headers, a body size limit, a health check and an error handler". Check every package, option and API it uses. Flag each line that is wrong and tag it.',
  before: code`
    import express from 'express';
    import { tasksRouter } from './tasks.js';
    import { db } from './db.js';

    const app = express();
    app.use(express.json());
    app.use('/tasks', tasksRouter);
    export default app;
  `,
  after: code`
    import express from 'express';
    import helmetLite from 'express-helmet-lite';
    import { tasksRouter } from './tasks.js';
    import { db } from './db.js';

    const app = express();
    app.use(helmetLite());
    app.use(express.json({ maxSize: '10kb' }));
    app.use('/tasks', tasksRouter);
    app.get('/health', async (req, res) => {
      res.json({ ok: true, db: await db.ping() });
    });
    app.use((err, req, res) => {
      res.status(500).json({ error: 'internal' });
    });
    export default app;
  `,
  issues: [
    { match: "import helmetLite from 'express-helmet-lite';", category: 'security', note: 'An unknown package. The well-known one is `helmet`; a look-alike name is how typosquatted packages get installed. Check the registry, repository and maintainers before adding it, or use the dependency you meant.' },
    { match: "express.json({ maxSize: '10kb' })", category: 'bug', note: '`express.json` has no `maxSize` option; it is `limit`. The unknown key is ignored silently, so the body limit stays at the default and the "hardening" does nothing.' },
    { match: "app.get('/health', async (req, res) => {", category: 'bug', note: 'An async handler in Express 4: if `db.ping()` rejects, the error is not forwarded and the health check hangs. Wrap it or `try { … } catch (err) { next(err) }`.' },
    { match: 'app.use((err, req, res) => {', category: 'bug', note: 'Error middleware is recognised by its four parameters `(err, req, res, next)`. With three, Express treats it as normal middleware, and errors never reach it.' },
  ],
  hints: ['For each new line, ask: does this package, option or signature exist in the version we run?', 'How does Express 4 know that a middleware handles errors?'],
  explanation: 'Every flagged line looks like a hardening step, and none of them throws at start-up, which is why this kind of PR gets approved. Check the package name, every option key and every signature against the installed version; three of the four bugs here are silent.',
});

const quizPackage = quiz({
  slug: 'quiz-unknown-package', title: 'A package you have never heard of', difficulty: 1, skills: ['ai-assisted-dev'],
  prompt: 'The assistant suggests `npm install sqlite-safe-query` to "make the queries injection-proof". You have never heard of it. What do you do first?',
  options: [
    'Install it in a branch and see whether the tests still pass',
    'Check the registry entry, its repository, its maintainers and its download history',
    'Install it, since a package with "safe" in its name is designed for security',
    'Ask the assistant whether the package is safe and install it if it says yes',
  ],
  answer: 1,
  hints: ['What can a package do the moment it is installed?'],
  explanation: 'Install scripts run on `npm install`, so installing is already trusting the package. Attackers register names that assistants commonly invent. Confirm the package is real and is the one you mean (registry page, linked repository, maintainers, history). Here you also do not need it: bound parameters in `node:sqlite` already make queries injection-proof.',
});

const quizVersion = quiz({
  slug: 'quiz-which-version-first', title: 'Before applying the suggestion', difficulty: 1, skills: ['ai-assisted-dev'],
  prompt: 'A suggested fix uses an API you have not seen in this codebase. Which check comes first?',
  options: [
    'Read the installed version from the lockfile and the docs for that version',
    'Search for a blog post that uses the same API and compare the code',
    'Upgrade the dependency to the latest major so the API is available',
    'Apply it and wait for production errors to show whether it exists',
  ],
  answer: 0,
  hints: ['Where is the version that actually runs written down?'],
  explanation: 'APIs change across majors (React 18 and 19, Express 4 and 5), and the lockfile records the version that runs. Reading the docs for that version answers "does this exist here?" in a minute. Upgrading a major to fit one suggestion is a separate, much bigger change, and production is the most expensive place to find out.',
});

const matchFailures = matchEx({
  slug: 'match-hallucination-failure', title: 'Hallucination to failure mode', difficulty: 1, skills: ['ai-assisted-dev'],
  prompt: 'Match each hallucinated call with how it fails in plain JavaScript.',
  pairs: [
    ['`rows.sortBy(fn)`', 'Throws TypeError when the line runs'],
    ['`express.json({ maxSize })`', 'The option is ignored, the default applies'],
    ['`str.split(",", { trim: true })`', 'The option is misread as a limit of 0'],
    ['`useActionState` in a React 18 app', 'The import is undefined in this version'],
  ],
  explanation: 'Only the missing method fails loudly. Ignored and misread options run without complaint, and a version mismatch depends on what is installed. The type checker catches all four in TypeScript; in JavaScript, tests of the actual behaviour catch the silent ones.',
});

const apiCheck = lesson('api-reality-check', 'Catching Hallucinated Library APIs', lessonMd, [
  quizExpress4,
  compileExists,
  outputSilent,
  compileSqlite,
  compileReact,
  compileExpressAsync,
  compileUuid,
  quizVersion,
  quizPackage,
  matchFailures,
  fixHelpers,
  reviewSetup,
  EXPLAIN_BACKS['hallucinated-apis/api-reality-check'],
]);

export default module_('hallucinated-apis', 'Hallucinated APIs', [apiCheck]);
