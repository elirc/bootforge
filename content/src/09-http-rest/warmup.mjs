import { lesson, codeEx, fnEx, quiz, outputEx, code } from '../_lib.mjs';

// Warmup bridge: re-tests the async/await, objects/JSON and string skills HTTP & REST builds on.

/** Each warm-up item retrieves an idea owned by an earlier course (key ideas, wave 15). Tiers stay derived. */
const RETRIEVES = {
  'quiz-stringify-undefined': 'arrays-objects/objects/json-at-boundaries',
  'quiz-missing-await': 'async-js/patterns/floating-promises',
  'output-parallel-await': 'async-js/patterns/parallel-when-independent',
  'split-once': 'js-fundamentals/values/strings-template-methods',
  'parse-json-or': 'arrays-objects/objects/json-at-boundaries',
  'merge-without-undefined': 'arrays-objects/objects/missing-vs-undefined',
  'fetch-both': 'async-js/patterns/parallel-when-independent',
};
/** Extra tests the case table cannot express (undefined values, frozen inputs). */
const EXTRA_TESTS = {
  'merge-without-undefined': {
    name: 'skips undefined values and leaves frozen inputs untouched',
    code: "const record = Object.freeze({ id: 1, name: 'Ada' });\nconst updates = Object.freeze({ name: undefined, bio: 'b' });\nconst got = mod.applyUpdates(record, updates);\nassert.deepStrictEqual(got, { id: 1, name: 'Ada', bio: 'b' });\nassert.notStrictEqual(got, record, 'return a new object');\nassert.deepStrictEqual(record, { id: 1, name: 'Ada' });",
  },
};
const finish = (l) => {
  for (const ex of l.exercises) {
    if (RETRIEVES[ex.id]) ex.retrieves = RETRIEVES[ex.id];
    if (EXTRA_TESTS[ex.id]) ex.tests = [...ex.tests, EXTRA_TESTS[ex.id]];
  }
  return l;
};

export default finish(lesson(
  'warmup-bridge',
  'Warmup: what this course builds on',
  `
## What you should already have

HTTP is text and JSON going back and forth, handled by asynchronous code. This course leans on three skills from the earlier courses:

1. **Strings** (JavaScript Fundamentals). Request lines, headers and query strings are all text. You will \`split\`, \`trim\`, \`indexOf\`, \`slice\` and \`toLowerCase\` constantly, and you need to split on the *first* separator only (a header value can contain \`:\`).
2. **Objects and JSON** (Arrays & Objects, Node.js Core). Requests and responses are plain objects. You copy them with spread, read properties safely, and move them across the wire with \`JSON.stringify\` / \`JSON.parse\`. Remember that stringify drops \`undefined\` and that parse throws on bad input.
3. **async/await** (Async JavaScript). Every real handler and client call is asynchronous. You must \`await\` results, catch rejections, and know when work runs in parallel.

### Worked example

\`\`\`js
function parseHeader(line) {
  const i = line.indexOf(':');
  if (i === -1) return null;
  return { name: line.slice(0, i).trim().toLowerCase(), value: line.slice(i + 1).trim() };
}
parseHeader('Host: api.example.com:8080');
// { name: 'host', value: 'api.example.com:8080' }
\`\`\`

Line by line: \`indexOf\` finds the *first* colon only. \`line.split(':')\` would break the value \`api.example.com:8080\` into pieces. Returning \`null\` for a line without a colon makes the bad case explicit instead of crashing. The name is lowercased because HTTP header names are case-insensitive, and the value keeps its case because values are not.

### Common mistakes

- **Splitting on every separator** when you only want the first one. Use \`indexOf\` + \`slice\`, or \`split\` with a rejoin of the rest.
- **Calling \`JSON.parse\` on untrusted text without \`try/catch\`.** One malformed body becomes an unhandled exception.
- **Forgetting \`await\`.** You end up with \`Promise { <pending> }\` where you expected data.

The exercises below re-test these three skills.
`,
  [
    quiz({
      slug: 'quiz-stringify-undefined',
      prompt: 'What does `JSON.stringify({ id: 1, nickname: undefined, tags: [] })` produce?',
      options: ['`{"id":1,"nickname":undefined,"tags":[]}`', '`{"id":1,"nickname":null,"tags":[]}`', '`{"id":1,"tags":[]}`', 'It throws a TypeError'],
      answer: 2,
      skills: ['data-transformation'],
      hints: ['JSON has no `undefined` value.'],
      explanation:
        'JSON has no `undefined`, so `JSON.stringify` drops object properties whose value is `undefined`. (Inside arrays they become `null`.) This matters for APIs: a field you set to `undefined` is missing from the response body, while `null` is sent explicitly.',
    }),
    quiz({
      slug: 'quiz-missing-await',
      prompt: '`const user = getUser(42); console.log(user.name);` prints `undefined`, where `getUser` is an `async` function. Why?',
      options: [
        '`getUser` returned `null`',
        '`user` is a Promise, and a Promise has no `name` property',
        'Async functions cannot return objects',
        '`console.log` runs before `getUser` is defined',
      ],
      answer: 1,
      skills: ['async-control-flow'],
      hints: ['What does every async function return?'],
      explanation:
        'Calling an async function always returns a Promise right away. Without `await` (or `.then`), `user` is that Promise, and reading `.name` on it gives `undefined`. Writing `const user = await getUser(42)` inside an async function fixes it.',
    }),
    outputEx({
      slug: 'output-parallel-await',
      difficulty: 2,
      code: code`
        const log = [];
        async function fetchFake(name, ticks) {
          log.push('start ' + name);
          for (let i = 0; i < ticks; i++) await null;
          log.push('end ' + name);
          return name.toUpperCase();
        }
        async function main() {
          const [a, b] = await Promise.all([fetchFake('users', 3), fetchFake('posts', 1)]);
          console.log(log.join(' | '));
          console.log(a, b);
        }
        main();
      `,
      skills: ['async-control-flow'],
      hints: ['Both calls start synchronously before anything is awaited.', '`Promise.all` returns results in input order, whatever order they finish in.'],
      explanation:
        'Both fake fetches start right away, so "start users" and "start posts" come first. "posts" waits one microtask tick and "users" waits three, so posts ends first. `Promise.all` still returns `[USERS, POSTS]` in the order the promises were passed in, not the order they finished. This is how a handler loads two independent resources in parallel.',
    }),
    fnEx({
      slug: 'split-once',
      title: 'splitOnce',
      prompt:
        'Export `splitOnce(text, sep)` that splits `text` at the FIRST occurrence of `sep` and returns `[before, after]`. If `sep` does not occur, return `[text, null]`. Example: `splitOnce("a=b=c", "=")` → `["a", "b=c"]`.',
      fn: 'splitOnce',
      difficulty: 1,
      cases: [
        { args: ['a=b=c', '='], expect: ['a', 'b=c'] },
        { args: ['Host: x.io:80', ': '], expect: ['Host', 'x.io:80'] },
        { args: ['plain', '='], expect: ['plain', null] },
        { args: ['=lead', '='], expect: ['', 'lead'] },
      ],
      starter: 'export function splitOnce(text, sep) {\n  // your code here\n}\n',
      solution:
        'export function splitOnce(text, sep) {\n  const i = text.indexOf(sep);\n  if (i === -1) return [text, null];\n  return [text.slice(0, i), text.slice(i + sep.length)];\n}',
      hints: ['`indexOf` finds the first match.', 'Skip `sep.length` characters when slicing the second part, because the separator may be longer than one character.'],
      explanation:
        '`indexOf` + `slice` splits at the first match only, so values that contain the separator (`b=c`, a port after a colon) stay whole. Slicing from `i + sep.length` handles multi-character separators like `": "`. The `null` second element tells the caller the separator was missing, which is different from an empty value.',
    }),
    fnEx({
      slug: 'parse-json-or',
      title: 'parseJsonOr',
      prompt:
        'Export `parseJsonOr(text, fallback)` that returns `JSON.parse(text)`, or `fallback` when the text is not valid JSON. Do not let the parse error escape.',
      fn: 'parseJsonOr',
      difficulty: 1,
      cases: [
        { args: ['{"a":1}', null], expect: { a: 1 } },
        { args: ['[1,2]', []], expect: [1, 2] },
        { args: ['{bad json}', { error: true }], expect: { error: true } },
        { args: ['', 0], expect: 0 },
        { args: ['false', true], expect: false },
      ],
      starter: 'export function parseJsonOr(text, fallback) {\n  // your code here\n}\n',
      solution: 'export function parseJsonOr(text, fallback) {\n  try {\n    return JSON.parse(text);\n  } catch {\n    return fallback;\n  }\n}',
      skills: ['error-handling'],
      hints: ['Wrap `JSON.parse` in `try/catch`.', 'Return inside the `try`, and return the fallback in the `catch`.'],
      explanation:
        '`JSON.parse` throws a SyntaxError on malformed input, and request bodies come from strangers. The `try/catch` turns that into a value. The `"false"` case checks that you return the parsed value even when it is falsy instead of treating falsy as a failure.',
    }),
    fnEx({
      slug: 'merge-without-undefined',
      title: 'applyUpdates',
      prompt:
        'Export `applyUpdates(record, updates)` that returns a NEW object: `record` with every key from `updates` applied, EXCEPT keys whose value is `undefined` (they leave the original value alone). `null` IS applied. The input objects must not be modified.',
      fn: 'applyUpdates',
      difficulty: 2,
      cases: [
        { args: [{ id: 1, name: 'Ada', bio: 'x' }, { name: 'Ada L.' }], expect: { id: 1, name: 'Ada L.', bio: 'x' } },
        { args: [{ id: 1, bio: 'x' }, { bio: null }], expect: { id: 1, bio: null } },
        { args: [{ id: 1 }, { tag: 'new' }], expect: { id: 1, tag: 'new' } },
        { args: [{ id: 1, name: 'Ada' }, {}], expect: { id: 1, name: 'Ada' } },
      ],
      starter: 'export function applyUpdates(record, updates) {\n  // your code here\n}\n',
      solution:
        'export function applyUpdates(record, updates) {\n  const out = { ...record };\n  for (const [k, v] of Object.entries(updates)) {\n    if (v !== undefined) out[k] = v;\n  }\n  return out;\n}',
      skills: ['immutability', 'data-transformation'],
      hints: ['Start from a spread copy of `record`.', 'Loop over `Object.entries(updates)` and skip only `undefined`. Do not skip every falsy value.'],
      explanation:
        'Spreading first gives you a new object, so neither input is modified. Skipping only `undefined` matches how JSON treats it: a missing field means "no change", while an explicit `null` means "clear this field". You will use this distinction again for PATCH semantics later in the course.',
    }),
    codeEx({
      slug: 'fetch-both',
      title: 'Load two resources in parallel',
      difficulty: 2,
      prompt:
        'Export `async function loadProfile(id, api)` where `api.getUser(id)` and `api.getPosts(id)` both return promises. Start BOTH requests before awaiting either one, then return `{ name: user.name, postCount: posts.length }`. If either request rejects, let the rejection propagate.',
      starter: 'export async function loadProfile(id, api) {\n  // your code here\n}\n',
      solution:
        'export async function loadProfile(id, api) {\n  const [user, posts] = await Promise.all([api.getUser(id), api.getPosts(id)]);\n  return { name: user.name, postCount: posts.length };\n}',
      tests: [
        {
          name: 'combines both results',
          code: `
            assert.equal(typeof mod.loadProfile, 'function', 'export an async function named loadProfile');
            const api = { getUser: async (id) => ({ id, name: 'Ada' }), getPosts: async () => [{}, {}, {}] };
            assert.deepStrictEqual(await mod.loadProfile(7, api), { name: 'Ada', postCount: 3 });
          `,
        },
        {
          name: 'starts both requests before either finishes',
          code: `
            assert.equal(typeof mod.loadProfile, 'function', 'export an async function named loadProfile');
            const started = [];
            let release;
            const gate = new Promise((r) => { release = r; });
            const api = {
              getUser: (id) => { started.push('user'); return gate.then(() => ({ name: 'Bo' })); },
              getPosts: (id) => { started.push('posts'); return gate.then(() => []); },
            };
            const p = mod.loadProfile(1, api);
            await null;
            assert.deepStrictEqual(started.sort(), ['posts', 'user'], 'call getUser and getPosts before awaiting either');
            release();
            assert.deepStrictEqual(await p, { name: 'Bo', postCount: 0 });
          `,
        },
        {
          name: 'a failing request rejects the whole call',
          code: `
            assert.equal(typeof mod.loadProfile, 'function', 'export an async function named loadProfile');
            const api = { getUser: async () => { throw new Error('user service down'); }, getPosts: async () => [] };
            await assert.rejects(mod.loadProfile(1, api), /user service down/);
          `,
        },
      ],
      skills: ['async-control-flow'],
      hints: ['Calling a function that returns a promise starts the work. Awaiting only waits for it.', '`await Promise.all([a(), b()])` with array destructuring.'],
      explanation:
        'Calling both API functions inside the `Promise.all` array starts both requests at once, and the second test checks this by holding both behind a gate. Two sequential `await`s would double the latency. `Promise.all` also rejects as soon as either promise rejects, which gives you the propagation the prompt asks for.',
    }),
  ]
));
