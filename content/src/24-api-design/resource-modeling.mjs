import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: resource-paths ----------

const resourcePathsLesson = lesson(
  'resource-paths',
  'Resources, Collections & Path Building',
  `
## Paths are a contract, not a string

The HTTP & REST course taught the naming rules (plural nouns, identity in the path, options in the query). This course treats paths as **data with a grammar**: a path is an alternating sequence of \`collection\` and \`id\` segments — \`/users\` (a collection), \`/users/42\` (an item), \`/users/42/posts\` (a sub-collection of that item), \`/users/42/posts/7\` (an item of it). Once you see that grammar, you can *compute* with paths: build them, parse them, classify them.

The one rule that separates production code from demo code: **encode every id you splice into a path**.

\`\`\`js
function itemPath(collection, id) {
  return '/' + collection + '/' + encodeURIComponent(String(id));
}
itemPath('users', 42)    // '/users/42'
itemPath('files', 'a/b') // '/files/a%2Fb'
\`\`\`

Line by line: \`String(id)\` accepts numbers and strings alike; \`encodeURIComponent\` escapes every character that has meaning inside a URL — most importantly \`/\`. Without it, the id \`'a/b'\` would produce \`/files/a/b\`: a path with **three** segments, addressing a different resource entirely. With it you get \`/files/a%2Fb\` — still one id segment, decodable on the other side with \`decodeURIComponent\`.

Parsing is the mirror image: \`path.split('/').filter(Boolean)\` gives clean segments (the \`filter(Boolean)\` drops the empty strings produced by the leading slash and any accidental doubles), and each segment is then decoded.

### Common mistakes

- Splicing raw ids into paths — ids containing \`/\`, \`?\`, \`#\` or spaces silently change the URL's structure.
- Treating \`/users\` and \`/users/\` as different resources. Normalize before comparing.
- Decoding the whole path at once instead of per segment: \`decodeURIComponent('/files/a%2Fb')\` gives \`'/files/a/b'\` and the segment boundary is lost forever.
`,
  [
    quiz({
      slug: 'quiz-path-grammar',
      prompt: 'In the collection/id grammar, which URL addresses ONE comment that belongs to post 10?',
      options: ['`/posts/comments/10`', '`/posts/10/comments/5`', '`/comments?post=10`', '`/posts/10/comments`'],
      answer: 1,
      skills: ['api-modeling'],
      explanation:
        'Read it in pairs: `posts/10` pins the parent item, `comments/5` names one comment inside it. `/posts/10/comments` (no final id) is the whole sub-collection, and `/comments?post=10` is a filtered top-level collection — both useful, but neither addresses one specific comment by identity.',
    }),
    quiz({
      slug: 'quiz-encode-id',
      prompt: "Your file ids can contain slashes, like `'a/b'`. What does `'/files/' + id` produce, and what should you do instead?",
      options: [
        'It produces `/files/a/b` — three segments instead of two; encode the id with `encodeURIComponent` first',
        'It produces `/files/a%2Fb` automatically, because JavaScript escapes every string that is placed inside a URL',
        'Nothing wrong — servers treat `/files/a/b` and `/files/a%2Fb` identically',
        'Use `JSON.stringify(id)` to escape it',
      ],
      answer: 0,
      skills: ['api-modeling'],
      explanation:
        'String concatenation knows nothing about URLs: the `/` inside the id becomes a segment boundary, so the path now addresses a different (probably nonexistent) resource. `encodeURIComponent` turns it into `%2F`, keeping the id a single segment. Routers and servers treat the encoded and raw forms as structurally different — that is the whole point.',
    }),
    outputEx({
      slug: 'output-encoding',
      code: code`
        console.log(encodeURIComponent('coffee mug'));
        console.log(encodeURIComponent('a/b'));
        console.log(decodeURIComponent('a%2Fb'));
        console.log('/users/42/posts'.split('/').filter(Boolean).length);
      `,
      skills: ['api-modeling'],
      hints: ['encodeURIComponent escapes spaces and slashes; filter(Boolean) drops empty strings from split.'],
      explanation:
        "`encodeURIComponent` escapes a space as `%20` and a slash as `%2F`; `decodeURIComponent` reverses it exactly. Splitting `'/users/42/posts'` on `/` yields a leading empty string (before the first slash) — `filter(Boolean)` removes it, leaving the 3 real segments.",
    }),
    ...variants(
      [
        {
          slug: 'item-path',
          fn: 'itemPath',
          desc: "takes a collection name and an id and returns the item path, encoding the id: `itemPath('users', 42)` → `'/users/42'`, `itemPath('files', 'a/b')` → `'/files/a%2Fb'`",
          cases: [
            { args: ['users', 42], expect: '/users/42' },
            { args: ['files', 'a/b'], expect: '/files/a%2Fb' },
            { args: ['users', 'ada lovelace'], expect: '/users/ada%20lovelace' },
          ],
          sol: "export function itemPath(collection, id) {\n  return '/' + collection + '/' + encodeURIComponent(String(id));\n}",
          nudge: "Only the id can contain characters that break a path, such as '/'. The collection name is used as is.",
          hint: 'String(id) first (ids may be numbers), then encodeURIComponent.',
          why: 'Numbers pass through encoding unchanged, but the string ids show why the encode call is not optional: a slash becomes `%2F` and a space becomes `%20`, keeping the id exactly one path segment. Every path builder in a real client library has this call in it.',
        },
        {
          slug: 'sub-collection-path',
          fn: 'subCollectionPath',
          desc: "builds a sub-collection path: `subCollectionPath('users', 42, 'posts')` → `'/users/42/posts'` (encode the id)",
          cases: [
            { args: ['users', 42, 'posts'], expect: '/users/42/posts' },
            { args: ['files', 'a/b', 'versions'], expect: '/files/a%2Fb/versions' },
            { args: ['orgs', 'acme co', 'members'], expect: '/orgs/acme%20co/members', label: 'spaces in the id are encoded' },
          ],
          sol: "export function subCollectionPath(collection, id, sub) {\n  return '/' + collection + '/' + encodeURIComponent(String(id)) + '/' + sub;\n}",
          nudge: "Start from the item path for the parent, then add the sub-collection name.",
          hint: 'Same as itemPath plus one more static segment.',
          why: "The parent id is the only dynamic part, so it is the only part that needs encoding. The result reads as ownership: 'the posts OF user 42' — the sub-collection route shares its prefix with the item route, which is what makes REST APIs guessable.",
        },
        {
          slug: 'nested-item-path',
          fn: 'nestedItemPath',
          desc: "builds a nested item path: `nestedItemPath('posts', 10, 'comments', 5)` → `'/posts/10/comments/5'` (encode both ids)",
          cases: [
            { args: ['posts', 10, 'comments', 5], expect: '/posts/10/comments/5' },
            { args: ['files', 'a/b', 'notes', 7], expect: '/files/a%2Fb/notes/7' },
            { args: ['users', 3, 'files', 'x/y?z'], expect: '/users/3/files/x%2Fy%3Fz', label: 'the second id is encoded too' },
          ],
          sol: "export function nestedItemPath(collection, id, sub, subId) {\n  return '/' + collection + '/' + encodeURIComponent(String(id)) + '/' + sub + '/' + encodeURIComponent(String(subId));\n}",
          nudge: "Encode each id on its own. Encoding the whole joined path would also escape the slashes that separate segments.",
          hint: 'Two collection/id pairs; encode each id independently.',
          why: 'Two collection/id pairs joined together — the grammar scales by repetition. Each id is encoded on its own; encoding the joined string instead would escape the structural slashes too and destroy the path.',
        },
        {
          slug: 'path-segments',
          fn: 'pathSegments',
          desc: "parses a path into DECODED segments: `'/users/42'` → `['users', '42']`, `'/files/a%2Fb'` → `['files', 'a/b']`, `'/'` → `[]`",
          cases: [
            { args: ['/users/42'], expect: ['users', '42'] },
            { args: ['/files/a%2Fb'], expect: ['files', 'a/b'] },
            { args: ['/'], expect: [] },
            { args: ['/users//42/'], expect: ['users', '42'] },
          ],
          sol: "export function pathSegments(path) {\n  return path.split('/').filter(Boolean).map(decodeURIComponent);\n}",
          nudge: "This undoes itemPath: split into pieces, ignore the empty ones, and reverse the encoding.",
          hint: "split('/'), drop empty strings with filter(Boolean), then decode each segment.",
          why: 'Split first, decode second — per segment. The `filter(Boolean)` handles the leading slash, trailing slashes, and accidental doubles in one move. Decoding after splitting is what preserves `a%2Fb` as the single segment `a/b` instead of splitting it in two.',
        },
        {
          slug: 'is-item-path',
          fn: 'isItemPath',
          desc: 'returns `true` when the path addresses one item (an even, nonzero number of segments in the collection/id grammar): `/users/42` → `true`, `/users` → `false`, `/users/42/posts` → `false`',
          cases: [
            { args: ['/users/42'], expect: true },
            { args: ['/users'], expect: false },
            { args: ['/users/42/posts'], expect: false },
            { args: ['/users/42/posts/7'], expect: true },
            { args: ['/'], expect: false },
          ],
          sol: "export function isItemPath(path) {\n  const n = path.split('/').filter(Boolean).length;\n  return n > 0 && n % 2 === 0;\n}",
          nudge: "In the collection/id grammar, what does the segment count look like when the path ends on an id?",
          hint: 'Count the segments. Items end on an id, so the count is even (and not zero).',
          why: 'In the alternating grammar, collections sit at odd positions and ids at even ones — so a path ending on an id has an even segment count. The `n > 0` guard keeps the root path `/` from counting as an item. Classifying paths this way is how generic middleware (caching, auth) can treat item and collection routes differently.',
        },
        {
          slug: 'resource-of',
          fn: 'resourceOf',
          desc: "returns the collection name a path addresses: `'/users/42'` → `'users'`, `'/posts/10/comments/5'` → `'comments'`, `'/users'` → `'users'`, `'/'` → `null`",
          cases: [
            { args: ['/users/42'], expect: 'users' },
            { args: ['/posts/10/comments/5'], expect: 'comments' },
            { args: ['/users'], expect: 'users' },
            { args: ['/posts/10/comments'], expect: 'comments' },
            { args: ['/'], expect: null },
          ],
          sol: code`
            export function resourceOf(path) {
              const segs = path.split('/').filter(Boolean);
              if (segs.length === 0) return null;
              return segs.length % 2 === 0 ? segs[segs.length - 2] : segs[segs.length - 1];
            }
          `,
          nudge: "Where the collection name sits depends on whether the path ends with an id or with a collection.",
          hint: 'Even segment count → the collection is second-to-last; odd → it IS the last segment.',
          why: 'An item path ends on an id, so its collection is the segment before it; a collection path ends on the collection itself. This tiny classifier powers things like per-resource rate limits and metrics (`requests{resource="comments"}`) without a route table.',
        },
        {
          slug: 'normalize-path',
          fn: 'normalizePath',
          desc: "normalizes a path: collapse duplicate slashes, drop the trailing slash, guarantee a leading slash; the root stays `'/'`. `'/users//42/'` → `'/users/42'`",
          cases: [
            { args: ['/users//42/'], expect: '/users/42' },
            { args: ['users/'], expect: '/users' },
            { args: ['//a///b//'], expect: '/a/b' },
            { args: ['/'], expect: '/' },
          ],
          sol: "export function normalizePath(path) {\n  const segs = path.split('/').filter(Boolean);\n  return segs.length === 0 ? '/' : '/' + segs.join('/');\n}",
          nudge: "If you reduce the path to its non-empty segments, every slash rule follows from how you join them back.",
          hint: 'Split, filter out empties, rejoin with a single leading slash. Zero segments means root.',
          why: "Split-filter-join resolves every slash irregularity in one pass: duplicates and trailing slashes both produce empty segments that `filter(Boolean)` discards. Normalizing before comparing or routing is why `/users/` and `/users` hit the same handler instead of a mysterious 404.",
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          skills: ['api-modeling'],
          starter: `export function ${p.fn}() {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'build-path',
      title: 'Build a path from segments',
      prompt:
        "Export `buildPath(segments)` that joins an array of segments into a path, encoding each one: `buildPath(['users', 42, 'posts'])` → `'/users/42/posts'`, `buildPath(['files', 'a/b'])` → `'/files/a%2Fb'`, `buildPath([])` → `'/'`.",
      fn: 'buildPath',
      cases: [
        { args: [['users', 42, 'posts']], expect: '/users/42/posts' },
        { args: [['files', 'a/b']], expect: '/files/a%2Fb' },
        { args: [[]], expect: '/' },
        { args: [['search', 'coffee mug']], expect: '/search/coffee%20mug' },
      ],
      difficulty: 2,
      skills: ['api-modeling'],
      starter: 'export function buildPath(segments) {\n  // your code here\n}\n',
      solution: code`
        export function buildPath(segments) {
          if (segments.length === 0) return '/';
          return '/' + segments.map((s) => encodeURIComponent(String(s))).join('/');
        }
      `,
      hints: ['map each segment through encodeURIComponent(String(...)), then join with "/" and prefix one.', 'The empty array is the root path.'],
      explanation:
        'This is the inverse of `pathSegments`: encode each segment individually, THEN join — the structural slashes are added by `join`, never escaped. Together the pair gives you a lossless round trip for any segment content, which is the property hand-concatenated paths lack.',
    }),
    fnEx({
      slug: 'format-resource',
      title: 'Turn a resource chain back into a path',
      prompt: code`
        An authorization layer hands you a resource chain and needs the canonical path for an audit log. Export \`formatResource(node)\` — the inverse of a resource parser. Each level is \`{ collection, id, parent }\`: \`id\` is \`null\` for a collection, and \`parent\` is \`null\` at the top or the owning level.

        - Emit the OWNER first: the top-level parent's pair, then each child's pair, down to \`node\`.
        - Encode every collection name and id with \`encodeURIComponent\`; leave out \`id\` when it is \`null\`.
        - \`formatResource(null)\` → \`'/'\`.

        \`{ collection: 'posts', id: '7', parent: { collection: 'users', id: '42', parent: null } }\` → \`'/users/42/posts/7'\`
      `,
      fn: 'formatResource',
      cases: [
        { args: [{ collection: 'users', id: null, parent: null }], expect: '/users' },
        { args: [{ collection: 'posts', id: '7', parent: { collection: 'users', id: '42', parent: null } }], expect: '/users/42/posts/7' },
        { args: [{ collection: 'comments', id: null, parent: { collection: 'posts', id: '10', parent: { collection: 'users', id: '3', parent: null } } }], expect: '/users/3/posts/10/comments' },
        { args: [{ collection: 'files', id: 'a/b c', parent: null }], expect: '/files/a%2Fb%20c' },
        { args: [null], expect: '/' },
      ],
      difficulty: 2,
      skills: ['api-modeling'],
      reviewOf: 'api-design/resource-modeling/resource-paths/parse-resource',
      starter: 'export function formatResource(node) {\n  // your code here\n}\n',
      solution: code`
        export function formatResource(node) {
          const segs = [];
          for (let level = node; level !== null; level = level.parent) {
            const pair = [level.collection];
            if (level.id !== null) pair.push(level.id);
            segs.unshift(...pair);
          }
          if (segs.length === 0) return '/';
          return '/' + segs.map((s) => encodeURIComponent(String(s))).join('/');
        }
      `,
      hints: [
        'Walk from node up through .parent until you hit null — that visits the levels child-first.',
        'Because you visit child-first but must print owner-first, prepend each pair (unshift) or reverse at the end.',
        'Encode each segment individually, then join with "/" — never encode the joined string.',
      ],
      explanation:
        'The chain is stored child-first (the node you hold is the deepest level), but a path is written owner-first, so the walk must reverse the order — prepending each pair does that in one pass (a recursive `formatResource(node.parent) + ...` works too). Encoding per segment keeps an id like `a/b` from being read as two segments, so parse → format round-trips losslessly.',
    }),
    fnEx({
      slug: 'parse-resource',
      title: 'Challenge: parse a path into resources',
      prompt: code`
        Export \`parseResource(path)\` that parses a path in the collection/id grammar into a nested structure. Each level is \`{ collection, id, parent }\` where \`id\` is \`null\` for a collection path and \`parent\` is \`null\` at the top, or the structure for the owning pairs to the left. Decode ids.

        - \`'/users'\` → \`{ collection: 'users', id: null, parent: null }\`
        - \`'/users/42'\` → \`{ collection: 'users', id: '42', parent: null }\`
        - \`'/users/42/posts/7'\` → \`{ collection: 'posts', id: '7', parent: { collection: 'users', id: '42', parent: null } }\`
        - \`'/'\` or \`''\` → \`null\`
      `,
      fn: 'parseResource',
      cases: [
        { args: ['/users'], expect: { collection: 'users', id: null, parent: null } },
        { args: ['/users/42'], expect: { collection: 'users', id: '42', parent: null } },
        { args: ['/users/42/posts'], expect: { collection: 'posts', id: null, parent: { collection: 'users', id: '42', parent: null } } },
        { args: ['/users/42/posts/7'], expect: { collection: 'posts', id: '7', parent: { collection: 'users', id: '42', parent: null } } },
        { args: ['/files/a%2Fb'], expect: { collection: 'files', id: 'a/b', parent: null } },
        { args: ['/'], expect: null },
      ],
      difficulty: 3,
      skills: ['api-modeling'],
      starter: 'export function parseResource(path) {\n  // your code here\n}\n',
      solution: code`
        export function parseResource(path) {
          const segs = path.split('/').filter(Boolean).map(decodeURIComponent);
          if (segs.length === 0) return null;
          let result = null;
          for (let i = 0; i < segs.length; i += 2) {
            const collection = segs[i];
            const id = i + 1 < segs.length ? segs[i + 1] : null;
            result = { collection, id, parent: result };
          }
          return result;
        }
      `,
      hints: [
        'Split and decode segments first; zero segments means null.',
        'Walk the segments two at a time: each pair is { collection, id }.',
        'Build the chain as you go: the structure built so far becomes the parent of the next pair.',
      ],
      explanation:
        'The loop consumes one collection/id pair per step and threads the accumulated structure through as `parent` — the leftmost pair ends up deepest, which matches ownership: `comments` belongs to `posts/10`. A trailing pair with no id (odd segment count) naturally falls out as `id: null`. Routers, authorization layers ("may this user touch anything under users/42?"), and audit logs all consume exactly this shape.',
    }),
  ]
);

// ---------- Lesson: route-patterns ----------

const routePatternsLesson = lesson(
  'route-patterns',
  'Route Patterns & Matching',
  `
## What \`/users/:id\` actually does

Every server framework lets you register a route like \`'/users/:id'\` and hands your handler \`req.params.id\`. There is no magic in it — the matcher is about ten lines, and writing it once makes the behavior of every router you ever use predictable:

\`\`\`js
function matchPattern(pattern, path) {
  const ps = pattern.split('/').filter(Boolean);   // ['users', ':id']
  const ss = path.split('/').filter(Boolean);      // ['users', '42']
  if (ps.length !== ss.length) return null;        // segment counts must agree
  const params = {};
  for (let i = 0; i < ps.length; i++) {
    if (ps[i].startsWith(':')) params[ps[i].slice(1)] = decodeURIComponent(ss[i]);
    else if (ps[i] !== ss[i]) return null;         // static segments must be equal
  }
  return params;                                   // {} for an all-static match
}
\`\`\`

Line by line: both strings become segment arrays; a length mismatch is an instant \`null\` (this is why \`/users/:id\` does **not** match \`/users/42/posts\` — no prefix matching). Then each pattern segment either *captures* (starts with \`:\` — store the decoded path segment under the name after the colon) or must *equal* the path segment exactly. A successful all-static match returns \`{}\`, not \`null\` — "matched, no params" and "did not match" are different answers.

Two consequences worth internalizing: **captured params are always strings** (\`'42'\`, never \`42\`), and a param matches exactly one segment — \`:id\` can never swallow a slash, because the split happened first.

### Common mistakes

- Forgetting the length check, so \`/users/:id\` happily "matches" \`/users/42/posts\`.
- Returning \`null\` for a static route match instead of \`{}\` — callers can't tell matched from unmatched.
- Registering \`/users/:id\` before \`/users/me\`: first-match-wins routers will capture \`id: 'me'\`. Order static routes first (or sort by specificity).
`,
  [
    quiz({
      slug: 'quiz-param-segment',
      prompt: 'In the pattern `/users/:id`, what exactly can `:id` match?',
      options: [
        'Exactly one path segment — any value, but never across a `/`',
        'Any number of segments, including any slashes inside the value',
        'Only numeric segments',
        'One segment, but only if it is quoted',
      ],
      answer: 0,
      skills: ['api-modeling'],
      explanation:
        'Because matching is done segment-by-segment after splitting on `/`, a parameter can only ever bind one segment. `/users/42` matches with `id: "42"`; `/users/42/posts` does not match at all (three segments against two). Nothing restricts the VALUE — `/users/abc` matches too, which is why handlers still validate ids.',
    }),
    quiz({
      slug: 'quiz-route-order',
      prompt: 'A first-match-wins router has routes registered as 1) `/users/:id` 2) `/users/me`. What happens for a request to `/users/me`?',
      options: [
        'Route 2 wins, because the router always prefers an exact static match over a parameter route, whatever order they were registered in',
        'Route 1 wins and the handler receives `params.id === "me"` — static routes must be registered first (or sorted by specificity)',
        'The router throws an ambiguity error',
        'Both handlers run',
      ],
      answer: 1,
      skills: ['api-modeling'],
      explanation:
        "A parameter matches ANY segment, so `/users/:id` matches `/users/me` with `id: 'me'` and, being first, wins. Nothing automatically prefers exact matches in a first-match-wins router — you create that behavior by ordering static routes first or ranking patterns by how many static segments they have.",
    }),
    outputEx({
      slug: 'output-matcher-core',
      code: code`
        const pattern = ['users', ':id'];
        const path = ['users', '42'];
        const params = {};
        let matched = pattern.length === path.length;
        for (let i = 0; i < pattern.length; i++) {
          if (pattern[i].startsWith(':')) params[pattern[i].slice(1)] = path[i];
          else if (pattern[i] !== path[i]) matched = false;
        }
        console.log(matched);
        console.log(params.id);
        console.log(typeof params.id);
      `,
      skills: ['api-modeling'],
      hints: ['The path segment "42" is stored under the name after the colon.'],
      explanation:
        "The core of every router: equal lengths, static segments compared, `:`-segments captured. The captured value prints as `42` but its type is `string` — path params are always strings, and forgetting to parse them before doing math is a classic bug.",
    }),
    fnEx({
      slug: 'param-names',
      title: 'List a pattern’s parameters',
      prompt:
        "Export `paramNames(pattern)` returning the parameter names in order: `'/users/:id/posts/:postId'` → `['id', 'postId']`; a pattern with no params → `[]`.",
      fn: 'paramNames',
      cases: [
        { args: ['/users/:id/posts/:postId'], expect: ['id', 'postId'] },
        { args: ['/health'], expect: [] },
        { args: ['/:version/users/:id'], expect: ['version', 'id'] },
      ],
      difficulty: 2,
      skills: ['api-modeling'],
      starter: 'export function paramNames(pattern) {\n  // your code here\n}\n',
      solution: code`
        export function paramNames(pattern) {
          return pattern
            .split('/')
            .filter(Boolean)
            .filter((s) => s.startsWith(':'))
            .map((s) => s.slice(1));
        }
      `,
      hints: ["Split into segments, keep the ones starting with ':', strip the colon."],
      explanation:
        'Split → filter → map, each step doing one thing. Frameworks run exactly this when you register a route, so they can warn about duplicate parameter names and build the `params` object keys ahead of time. Order is preserved because arrays preserve it — no sorting needed or wanted.',
    }),
    fnEx({
      slug: 'match-pattern',
      title: 'The pattern matcher',
      prompt: code`
        Export \`matchPattern(pattern, path)\`:
        - Split both into segments (ignore empty segments).
        - Different segment counts → \`null\`.
        - A pattern segment starting with \`:\` captures the DECODED path segment under the name after the colon; any other segment must match exactly (otherwise \`null\`).
        - Return the params object — \`{}\` when the pattern is all-static and matches.

        \`matchPattern('/users/:id', '/users/42')\` → \`{ id: '42' }\`; \`matchPattern('/users/:id', '/users/42/posts')\` → \`null\`.
      `,
      fn: 'matchPattern',
      cases: [
        { args: ['/users/:id', '/users/42'], expect: { id: '42' } },
        { args: ['/users/:id', '/users/42/posts'], expect: null },
        { args: ['/users/:id/posts/:postId', '/users/7/posts/99'], expect: { id: '7', postId: '99' } },
        { args: ['/health', '/health'], expect: {} },
        { args: ['/users/:id', '/teams/42'], expect: null },
        { args: ['/files/:name', '/files/a%2Fb'], expect: { name: 'a/b' } },
      ],
      difficulty: 2,
      skills: ['api-modeling'],
      starter: 'export function matchPattern(pattern, path) {\n  // your code here\n}\n',
      solution: code`
        export function matchPattern(pattern, path) {
          const ps = pattern.split('/').filter(Boolean);
          const ss = path.split('/').filter(Boolean);
          if (ps.length !== ss.length) return null;
          const params = {};
          for (let i = 0; i < ps.length; i++) {
            if (ps[i].startsWith(':')) params[ps[i].slice(1)] = decodeURIComponent(ss[i]);
            else if (ps[i] !== ss[i]) return null;
          }
          return params;
        }
      `,
      hints: [
        'Split both strings into segment arrays and compare lengths first.',
        "Loop the segments: ':'-prefixed captures, anything else must be strictly equal.",
        'Remember to decodeURIComponent the captured value, and to return {} (not null) for a static match.',
      ],
      explanation:
        'This is the lesson’s worked example made real — the length gate kills prefix matches, static segments act as anchors, and `:`-segments bind decoded values. Returning `{}` for a static match matters: callers test `result !== null`, so "matched with no params" must be truthy. The decode step is what lets an encoded id like `a%2Fb` arrive in your handler as `a/b`.',
    }),
    fnEx({
      slug: 'specificity',
      title: 'Rank patterns by specificity',
      prompt:
        "Export `specificity(pattern)` returning the number of STATIC (non-parameter) segments: `'/users/me'` → `2`, `'/users/:id'` → `1`, `'/:a/:b'` → `0`. Routers sort by this so exact routes beat parameterized ones.",
      fn: 'specificity',
      cases: [
        { args: ['/users/me'], expect: 2 },
        { args: ['/users/:id'], expect: 1 },
        { args: ['/:a/:b'], expect: 0 },
        { args: ['/users/:id/posts'], expect: 2 },
      ],
      difficulty: 2,
      skills: ['api-modeling'],
      starter: 'export function specificity(pattern) {\n  // your code here\n}\n',
      solution: code`
        export function specificity(pattern) {
          return pattern
            .split('/')
            .filter(Boolean)
            .filter((s) => !s.startsWith(':')).length;
        }
      `,
      hints: ["Parameter segments are the ones that start with ':'. Count the others.", 'Count segments that do NOT start with a colon.'],
      explanation:
        'Static segments are commitments; parameters are wildcards — so counting static segments measures how choosy a pattern is. Sorting routes by this number (descending) before first-match-wins dispatch is how `/users/me` reliably beats `/users/:id` without the author having to remember registration order.',
    }),
    fnEx({
      slug: 'sort-routes',
      title: 'Order routes safely',
      prompt:
        "Export `sortRoutes(patterns)` returning a NEW array of the patterns ordered by specificity (static-segment count) descending; equal specificity keeps the original relative order. `['/users/:id', '/users/me', '/health']` → `['/users/me', '/users/:id', '/health']`.",
      fn: 'sortRoutes',
      cases: [
        { args: [['/users/:id', '/users/me', '/health']], expect: ['/users/me', '/users/:id', '/health'] },
        { args: [['/:a', '/x/y', '/x/:id']], expect: ['/x/y', '/x/:id', '/:a'] },
        { args: [[]], expect: [] },
      ],
      difficulty: 2,
      skills: ['api-modeling'],
      starter: 'export function sortRoutes(patterns) {\n  // your code here\n}\n',
      solution: code`
        function specificity(pattern) {
          return pattern.split('/').filter(Boolean).filter((s) => !s.startsWith(':')).length;
        }
        export function sortRoutes(patterns) {
          return [...patterns].sort((a, b) => specificity(b) - specificity(a));
        }
      `,
      hints: ['Copy the array before sorting — sort mutates.', 'Comparator: specificity(b) - specificity(a) for descending; JS sort is stable, so ties keep their order.'],
      explanation:
        "`[...patterns]` protects the caller's array from `sort`'s in-place mutation, and JavaScript's guaranteed-stable sort means equally specific routes stay in registration order — both properties users of a router silently rely on. With routes pre-sorted this way, a plain first-match-wins loop becomes correct.",
    }),
    codeEx({
      slug: 'compile-route',
      title: 'Compile a route to a matcher',
      prompt: code`
        Export \`compileRoute(pattern)\` that returns a **function** \`(path) => params | null\` implementing the matching rules from this lesson (split segments, length must agree, \`:\` captures decoded values, static segments compare exactly).

        \`\`\`
        const m = compileRoute('/users/:id');
        m('/users/42')   // { id: '42' }
        m('/users')      // null
        \`\`\`
      `,
      difficulty: 2,
      skills: ['api-modeling', 'closures'],
      starter: 'export function compileRoute(pattern) {\n  // return a (path) => params-or-null function\n}\n',
      solution: code`
        export function compileRoute(pattern) {
          const ps = pattern.split('/').filter(Boolean);
          return function (path) {
            const ss = path.split('/').filter(Boolean);
            if (ps.length !== ss.length) return null;
            const params = {};
            for (let i = 0; i < ps.length; i++) {
              if (ps[i].startsWith(':')) params[ps[i].slice(1)] = decodeURIComponent(ss[i]);
              else if (ps[i] !== ss[i]) return null;
            }
            return params;
          };
        }
      `,
      tests: [
        {
          name: 'returns a matcher function',
          code: "assert.equal(typeof mod.compileRoute, 'function', 'export compileRoute'); const m = mod.compileRoute('/users/:id'); assert.equal(typeof m, 'function', 'compileRoute must return a function');",
        },
        {
          name: 'matcher captures params',
          code: "const m = mod.compileRoute('/users/:id'); assert.deepStrictEqual(m('/users/42'), { id: '42' }); assert.equal(m('/users'), null); assert.equal(m('/users/42/posts'), null);",
        },
        {
          name: 'multiple params and decoding',
          code: "const m = mod.compileRoute('/users/:id/files/:name'); assert.deepStrictEqual(m('/users/7/files/a%2Fb'), { id: '7', name: 'a/b' }); assert.equal(m('/teams/7/files/x'), null);",
        },
        {
          name: 'static pattern matches with empty params',
          code: "const m = mod.compileRoute('/health'); assert.deepStrictEqual(m('/health'), {}); assert.equal(m('/healthz'), null);",
        },
      ],
      hints: [
        'Split the PATTERN once, outside the returned function — that is the "compile" step.',
        'The returned function closes over the pattern segments and matches the path against them.',
      ],
      explanation:
        'Splitting the pattern once and closing over the result is the real reason routers "compile" routes: registration happens once, matching happens on every request, so the per-request work should touch only the path. The closure keeps the precomputed segments alive between calls — the same compile-once/run-many shape as a compiled regex.',
    }),
    fnEx({
      slug: 'find-route',
      title: 'First matching route wins',
      prompt: code`
        Export \`findRoute(routes, path)\` where \`routes\` is an array of \`{ pattern, name }\`. Return \`{ name, params }\` for the FIRST route whose pattern matches the path (use this lesson's matching rules), or \`null\` when nothing matches.
      `,
      fn: 'findRoute',
      cases: [
        {
          args: [[{ pattern: '/users/me', name: 'me' }, { pattern: '/users/:id', name: 'user' }], '/users/me'],
          expect: { name: 'me', params: {} },
        },
        {
          args: [[{ pattern: '/users/me', name: 'me' }, { pattern: '/users/:id', name: 'user' }], '/users/42'],
          expect: { name: 'user', params: { id: '42' } },
        },
        {
          args: [[{ pattern: '/users/me', name: 'me' }, { pattern: '/users/:id', name: 'user' }], '/teams/1'],
          expect: null,
        },
      ],
      difficulty: 2,
      skills: ['api-modeling'],
      starter: 'export function findRoute(routes, path) {\n  // your code here\n}\n',
      solution: code`
        function matchPattern(pattern, path) {
          const ps = pattern.split('/').filter(Boolean);
          const ss = path.split('/').filter(Boolean);
          if (ps.length !== ss.length) return null;
          const params = {};
          for (let i = 0; i < ps.length; i++) {
            if (ps[i].startsWith(':')) params[ps[i].slice(1)] = decodeURIComponent(ss[i]);
            else if (ps[i] !== ss[i]) return null;
          }
          return params;
        }
        export function findRoute(routes, path) {
          for (const route of routes) {
            const params = matchPattern(route.pattern, path);
            if (params !== null) return { name: route.name, params };
          }
          return null;
        }
      `,
      hints: [
        'Loop the routes in order; the first non-null match returns immediately.',
        'Careful: a static match yields {} which is truthy-ish but you must test !== null, not truthiness of params keys.',
      ],
      explanation:
        'A router is just this loop over compiled patterns. The `!== null` test is load-bearing: `/users/me` matching with `{}` must count as a match. Note how registration order IS the precedence policy here — which is exactly why the previous exercise sorted routes by specificity first.',
    }),
    fnEx({
      slug: 'options-response',
      title: 'Answer an OPTIONS request',
      prompt: code`
        A client (or a browser preflight) sends \`OPTIONS /users/42\` to discover which verbs a path supports. Export \`optionsResponse(routes, path)\` where \`routes\` is an array of \`{ method, pattern, name }\` (this lesson's matching rules):
        - If at least one pattern matches the path → \`{ status: 204, allow: [...] }\`: the methods of every matching route plus \`'OPTIONS'\` itself, de-duplicated and SORTED.
        - If no pattern matches → \`{ status: 404 }\`.

        Ignore route order here — every matching route contributes its method.
      `,
      fn: 'optionsResponse',
      cases: [
        {
          args: [
            [
              { method: 'GET', pattern: '/users', name: 'listUsers' },
              { method: 'GET', pattern: '/users/:id', name: 'getUser' },
              { method: 'PUT', pattern: '/users/:id', name: 'replaceUser' },
              { method: 'DELETE', pattern: '/users/:id', name: 'deleteUser' },
            ],
            '/users/42',
          ],
          expect: { status: 204, allow: ['DELETE', 'GET', 'OPTIONS', 'PUT'] },
        },
        {
          args: [
            [
              { method: 'GET', pattern: '/users/me', name: 'me' },
              { method: 'GET', pattern: '/users/:id', name: 'getUser' },
              { method: 'PATCH', pattern: '/users/me', name: 'updateMe' },
            ],
            '/users/me',
          ],
          expect: { status: 204, allow: ['GET', 'OPTIONS', 'PATCH'] },
        },
        {
          args: [[{ method: 'GET', pattern: '/users', name: 'listUsers' }], '/users/42/posts'],
          expect: { status: 404 },
        },
        {
          args: [[{ method: 'POST', pattern: '/users', name: 'createUser' }], '/users'],
          expect: { status: 204, allow: ['OPTIONS', 'POST'] },
        },
      ],
      difficulty: 2,
      skills: ['api-modeling', 'http-semantics'],
      reviewOf: 'api-design/resource-modeling/route-patterns/dispatch',
      starter: 'export function optionsResponse(routes, path) {\n  // your code here\n}\n',
      solution: code`
        function matchPattern(pattern, path) {
          const ps = pattern.split('/').filter(Boolean);
          const ss = path.split('/').filter(Boolean);
          if (ps.length !== ss.length) return null;
          const params = {};
          for (let i = 0; i < ps.length; i++) {
            if (ps[i].startsWith(':')) params[ps[i].slice(1)] = decodeURIComponent(ss[i]);
            else if (ps[i] !== ss[i]) return null;
          }
          return params;
        }
        export function optionsResponse(routes, path) {
          const allow = new Set();
          for (const route of routes) {
            if (matchPattern(route.pattern, path) !== null) allow.add(route.method);
          }
          if (allow.size === 0) return { status: 404 };
          allow.add('OPTIONS');
          return { status: 204, allow: [...allow].sort() };
        }
      `,
      hints: [
        'You still need the segment-by-segment matcher: equal length, ":name" matches anything, literals must be equal.',
        'Do not stop at the first match — collect every matching route\'s method into a Set.',
        'Only add OPTIONS when the Set is non-empty; an unknown path is still a 404.',
      ],
      explanation:
        'OPTIONS asks "what can I do here?", so unlike normal dispatch it must look at EVERY route that matches the path, not just the first. `/users/me` matches both the literal route and `/users/:id`, so both contribute GET. Adding OPTIONS only after finding a match keeps 404 honest for paths that do not exist. The sorted Set is the same structure a 405 response puts in its `Allow` header.',
    }),
    fnEx({
      slug: 'dispatch',
      title: 'Challenge: method-aware dispatch',
      prompt: code`
        Export \`dispatch(routes, method, path)\` where \`routes\` is an array of \`{ method, pattern, name }\`. Rules:
        - A route handles the request when its pattern matches the path AND its method equals the request method → \`{ status: 200, name, params }\` (first such route wins).
        - If at least one pattern matches the path but NO method matches → \`{ status: 405, allow: [...] }\` where \`allow\` is the SORTED, de-duplicated list of methods whose patterns matched the path.
        - Nothing matches the path at all → \`{ status: 404 }\`.
      `,
      fn: 'dispatch',
      cases: [
        {
          args: [
            [
              { method: 'GET', pattern: '/users', name: 'listUsers' },
              { method: 'POST', pattern: '/users', name: 'createUser' },
              { method: 'GET', pattern: '/users/:id', name: 'getUser' },
              { method: 'PUT', pattern: '/users/:id', name: 'replaceUser' },
            ],
            'GET',
            '/users/42',
          ],
          expect: { status: 200, name: 'getUser', params: { id: '42' } },
        },
        {
          args: [
            [
              { method: 'GET', pattern: '/users', name: 'listUsers' },
              { method: 'POST', pattern: '/users', name: 'createUser' },
              { method: 'GET', pattern: '/users/:id', name: 'getUser' },
              { method: 'PUT', pattern: '/users/:id', name: 'replaceUser' },
            ],
            'DELETE',
            '/users/42',
          ],
          expect: { status: 405, allow: ['GET', 'PUT'] },
        },
        {
          args: [
            [
              { method: 'GET', pattern: '/users', name: 'listUsers' },
              { method: 'POST', pattern: '/users', name: 'createUser' },
            ],
            'GET',
            '/teams',
          ],
          expect: { status: 404 },
        },
        {
          args: [
            [
              { method: 'GET', pattern: '/users', name: 'listUsers' },
              { method: 'POST', pattern: '/users', name: 'createUser' },
            ],
            'POST',
            '/users',
          ],
          expect: { status: 200, name: 'createUser', params: {} },
        },
      ],
      difficulty: 3,
      skills: ['api-modeling', 'http-semantics'],
      starter: 'export function dispatch(routes, method, path) {\n  // your code here\n}\n',
      solution: code`
        function matchPattern(pattern, path) {
          const ps = pattern.split('/').filter(Boolean);
          const ss = path.split('/').filter(Boolean);
          if (ps.length !== ss.length) return null;
          const params = {};
          for (let i = 0; i < ps.length; i++) {
            if (ps[i].startsWith(':')) params[ps[i].slice(1)] = decodeURIComponent(ss[i]);
            else if (ps[i] !== ss[i]) return null;
          }
          return params;
        }
        export function dispatch(routes, method, path) {
          const allow = new Set();
          for (const route of routes) {
            const params = matchPattern(route.pattern, path);
            if (params === null) continue;
            if (route.method === method) return { status: 200, name: route.name, params };
            allow.add(route.method);
          }
          if (allow.size > 0) return { status: 405, allow: [...allow].sort() };
          return { status: 404 };
        }
      `,
      hints: [
        'One pass: on a path match with the right method, return immediately; on a path match with the wrong method, remember the method.',
        'Use a Set for the allow list, then sort it when building the 405.',
        '404 means "no pattern matched the path"; 405 means "the path exists, that verb does not".',
      ],
      explanation:
        'The 404-vs-405 distinction is pure API manners, and this loop shows it costs almost nothing: any pattern match proves the path exists, so a failed dispatch with a non-empty `allow` set is a 405, not a 404. Real servers also send the `Allow: GET, PUT` header from exactly this set. Sorting the list makes responses deterministic — a property both tests and HTTP caches appreciate.',
    }),
  ]
);

// ---------- Lesson: query-contracts ----------

const queryContractsLesson = lesson(
  'query-contracts',
  'Query Parameters as Contracts',
  `
## The query string is part of your API

The HTTP & REST course covered reading single values with \`URLSearchParams\`. Designing an API means going further: you must **document and enforce** which parameters exist, which may repeat, and how lists are spelled. Two list conventions dominate:

- **Repeated keys**: \`?tag=sale&tag=new\` — native to \`URLSearchParams\` (\`getAll\`), verbose but unambiguous.
- **Comma lists**: \`?fields=id,name,email\` — compact, standardized by JSON:API for sparse fieldsets, but the server must split and trim.

A robust API picks one per parameter and rejects what it does not understand. Here is a parser that folds repeats into arrays:

\`\`\`js
function parseQuery(qs) {
  const out = {};
  for (const [key, value] of new URLSearchParams(qs)) {
    if (key in out) {
      if (Array.isArray(out[key])) out[key].push(value);
      else out[key] = [out[key], value];   // second sighting: promote to array
    } else out[key] = value;               // first sighting: plain string
  }
  return out;
}
parseQuery('tag=a&tag=b&q=x')  // { tag: ['a', 'b'], q: 'x' }
\`\`\`

Line by line: \`URLSearchParams\` is iterable as \`[key, value]\` pairs in order; the first time a key appears it is stored as a string; the second time, the existing string is promoted into an array and later values are pushed. Decoding happened inside \`URLSearchParams\` — you never touch \`%\` escapes yourself.

There is also a caching angle: \`?a=1&b=2\` and \`?b=2&a=1\` mean the same thing but are different strings, so caches treat them as different URLs. Emitting a **canonical** form (keys sorted) fixes that.

### Common mistakes

- Using \`get\` on a repeatable parameter — it silently returns only the first value.
- Splitting comma lists without trimming or dropping empties: \`'a,,b '\` → \`['a', '', 'b ']\`.
- Accepting unknown parameters silently — typos like \`?perPgae=10\` then "work" by being ignored.
`,
  [
    quiz({
      slug: 'quiz-list-conventions',
      prompt: 'An endpoint accepts multiple tags. Which statement about the two common spellings is TRUE?',
      options: [
        '`?tag=a&tag=b` (repeated key) and `?tags=a,b` (comma list) are both legitimate conventions — the API must document which one it accepts',
        'Repeated keys are invalid HTTP',
        'Comma lists are parsed automatically by URLSearchParams',
        'Browsers convert one form into the other before sending, so a server only ever receives one of the two forms and never needs to document it',
      ],
      answer: 0,
      skills: ['api-modeling'],
      explanation:
        'Both are everywhere: repeated keys are what HTML multi-selects submit, comma lists are what JSON:API specifies for fields and includes. Nothing converts between them — `URLSearchParams` sees `tags=a,b` as the single string value `"a,b"` — so the contract must say which spelling the server parses, and the server must actually parse it.',
    }),
    outputEx({
      slug: 'output-repeats',
      code: code`
        const params = new URLSearchParams('tag=a&tag=b&q=mug');
        console.log(params.get('tag'));
        console.log(params.getAll('tag').join('|'));
        console.log('id,name,email'.split(',').length);
      `,
      skills: ['api-modeling'],
      hints: ['get returns only the FIRST value of a repeated key.'],
      explanation:
        '`get` quietly returns only the first `tag` — the classic repeated-parameter bug, because the code half-works. `getAll` returns every value. The last line shows the other convention: a comma list is one parameter whose VALUE you split yourself.',
    }),
    fnEx({
      slug: 'parse-query',
      title: 'Query string → object',
      prompt:
        "Export `parseQuery(qs)` that parses a raw query string (no `?`) into an object: a key seen once maps to its string value; a key seen multiple times maps to an array of all its values in order. `''` → `{}`.",
      fn: 'parseQuery',
      cases: [
        { args: ['a=1&b=2'], expect: { a: '1', b: '2' } },
        { args: ['tag=a&tag=b&q=x'], expect: { tag: ['a', 'b'], q: 'x' } },
        { args: ['tag=a&tag=b&tag=c'], expect: { tag: ['a', 'b', 'c'] } },
        { args: [''], expect: {} },
        { args: ['q=coffee+mug'], expect: { q: 'coffee mug' } },
      ],
      difficulty: 2,
      skills: ['api-modeling'],
      starter: 'export function parseQuery(qs) {\n  // your code here\n}\n',
      solution: code`
        export function parseQuery(qs) {
          const out = {};
          for (const [key, value] of new URLSearchParams(qs)) {
            if (key in out) {
              if (Array.isArray(out[key])) out[key].push(value);
              else out[key] = [out[key], value];
            } else {
              out[key] = value;
            }
          }
          return out;
        }
      `,
      hints: [
        'URLSearchParams is iterable as [key, value] pairs — let it do the decoding.',
        'First sighting: store the string. Second: promote to an array. Later: push.',
      ],
      explanation:
        'This is the string-or-array convention Express uses for `req.query`. `URLSearchParams` handles decoding (`coffee+mug` → `coffee mug`) and pair-splitting; your code only decides the shape. The promote-on-second-sighting dance preserves single values as plain strings, which is what most consuming code expects.',
    }),
    fnEx({
      slug: 'stringify-query',
      title: 'Object → query string',
      prompt:
        "Export `stringifyQuery(obj)` — the inverse of `parseQuery`: string values become one pair, array values become repeated keys in order. Use `URLSearchParams` for encoding. `{ tag: ['a', 'b'], q: 'x' }` → `'tag=a&tag=b&q=x'`; `{}` → `''`.",
      fn: 'stringifyQuery',
      cases: [
        { args: [{ tag: ['a', 'b'], q: 'x' }], expect: 'tag=a&tag=b&q=x' },
        { args: [{}], expect: '' },
        { args: [{ q: 'coffee mug' }], expect: 'q=coffee+mug' },
        { args: [{ 'a&b': 'x=y' }], expect: 'a%26b=x%3Dy' },
      ],
      difficulty: 2,
      skills: ['api-modeling'],
      starter: 'export function stringifyQuery(obj) {\n  // your code here\n}\n',
      solution: code`
        export function stringifyQuery(obj) {
          const params = new URLSearchParams();
          for (const [key, value] of Object.entries(obj)) {
            if (Array.isArray(value)) {
              for (const item of value) params.append(key, item);
            } else {
              params.append(key, value);
            }
          }
          return params.toString();
        }
      `,
      hints: ['append (not set) — arrays need multiple entries under one key.', 'toString() does all the encoding.'],
      explanation:
        'The `append` loop is what turns an array back into repeated keys; `set` would overwrite and keep only the last tag. The final case shows why you delegate encoding to `URLSearchParams`: an `&` or `=` inside a key or value gets percent-escaped instead of corrupting the structure. Round-tripping through `parseQuery` gives back the input object.',
    }),
    fnEx({
      slug: 'parse-list-param',
      title: 'Parse a comma-list parameter',
      prompt:
        "Export `parseListParam(value)` for comma-list values: split on `,`, trim each entry, drop empty entries. `'id,name,email'` → `['id', 'name', 'email']`; `' a , b '` → `['a', 'b']`; `null`, `undefined`, or `''` → `[]`.",
      fn: 'parseListParam',
      cases: [
        { args: ['id,name,email'], expect: ['id', 'name', 'email'] },
        { args: [' a , b '], expect: ['a', 'b'] },
        { args: ['a,,b'], expect: ['a', 'b'] },
        { args: [''], expect: [] },
        { args: [null], expect: [] },
      ],
      difficulty: 2,
      skills: ['api-modeling'],
      starter: 'export function parseListParam(value) {\n  // your code here\n}\n',
      solution: code`
        export function parseListParam(value) {
          if (typeof value !== 'string' || value === '') return [];
          return value
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
        }
      `,
      hints: ["A missing or empty parameter means no entries, so handle it before splitting.", 'Guard the null/empty cases first, then split → trim → filter(Boolean).'],
      explanation:
        'The trim-and-filter steps are the difference between a parser and a footgun: clients WILL send `?fields=id, name` with a space, and UI code WILL produce trailing commas. Returning `[]` for absent input (rather than null) lets callers iterate unconditionally — absence and emptiness behave the same downstream.',
    }),
    fnEx({
      slug: 'pick-fields',
      title: 'Sparse fieldsets',
      prompt:
        "Export `pickFields(obj, fields)` implementing `?fields=` sparse responses: return a new object containing only the listed keys that actually exist on `obj`. `pickFields({ id: 1, name: 'a', secret: 'x' }, ['id', 'name'])` → `{ id: 1, name: 'a' }`.",
      fn: 'pickFields',
      cases: [
        { args: [{ id: 1, name: 'a', secret: 'x' }, ['id', 'name']], expect: { id: 1, name: 'a' } },
        { args: [{ id: 1 }, ['id', 'missing']], expect: { id: 1 } },
        { args: [{ id: 1, name: 'a' }, []], expect: {} },
      ],
      difficulty: 2,
      skills: ['api-modeling'],
      starter: 'export function pickFields(obj, fields) {\n  // your code here\n}\n',
      solution: code`
        export function pickFields(obj, fields) {
          const out = {};
          for (const field of fields) {
            if (field in obj) out[field] = obj[field];
          }
          return out;
        }
      `,
      hints: ["Loop the requested fields, copying only those present ('field in obj')."],
      explanation:
        'Driving the loop from the REQUESTED list (not from the object) is an allowlist: a field the client asks for that does not exist is simply skipped, and a field they never asked for is never leaked. Combined with `parseListParam`, this is the entire server side of `?fields=id,name` — less bandwidth, and a smaller accidental-exposure surface.',
    }),
    fnEx({
      slug: 'parse-bool-param',
      title: 'Boolean parameters',
      prompt:
        "Export `parseBoolParam(value, fallback)`: case-insensitively, `'true'`/`'1'` → `true`, `'false'`/`'0'` → `false`; anything else (including `null`/`undefined`/`''`) → `fallback`.",
      fn: 'parseBoolParam',
      cases: [
        { args: ['true', false], expect: true },
        { args: ['0', true], expect: false },
        { args: ['TRUE', false], expect: true },
        { args: [null, false], expect: false },
        { args: ['yes', false], expect: false },
        { args: ['', true], expect: true },
      ],
      difficulty: 2,
      skills: ['api-modeling'],
      starter: 'export function parseBoolParam(value, fallback) {\n  // your code here\n}\n',
      solution: code`
        export function parseBoolParam(value, fallback) {
          if (typeof value !== 'string') return fallback;
          const v = value.toLowerCase();
          if (v === 'true' || v === '1') return true;
          if (v === 'false' || v === '0') return false;
          return fallback;
        }
      `,
      hints: ['Lowercase once, then compare against the four accepted spellings.', 'Everything unrecognized falls back — never guess.'],
      explanation:
        "Query values are strings, and `Boolean('false')` is `true` — so booleans need an explicit allowlist of spellings. Unrecognized input falls back to the documented default instead of being coerced, which keeps `?archived=yes` from silently meaning whatever JavaScript truthiness says today.",
    }),
    fnEx({
      slug: 'parse-enum-list',
      title: 'Validate a list against an allowlist',
      prompt: code`
        Export \`parseEnumList(value, allowed)\`: parse \`value\` as a comma list (trim, drop empties), then check every entry against the \`allowed\` array.
        - All entries allowed → \`{ ok: true, values: [...] }\` (in input order).
        - Any unknown entries → \`{ ok: false, invalid: [...] }\` listing them in input order.
        - Absent/empty value → \`{ ok: true, values: [] }\`.
      `,
      fn: 'parseEnumList',
      cases: [
        { args: ['name,email', ['id', 'name', 'email']], expect: { ok: true, values: ['name', 'email'] } },
        { args: ['name,password', ['id', 'name', 'email']], expect: { ok: false, invalid: ['password'] } },
        { args: ['', ['id', 'name']], expect: { ok: true, values: [] } },
        { args: ['a,b,c', ['b']], expect: { ok: false, invalid: ['a', 'c'] } },
      ],
      difficulty: 2,
      skills: ['api-modeling', 'request-validation', 'crud-validation'],
      reviewOf: 'api-design/resource-modeling/query-contracts/check-query-contract',
      starter: 'export function parseEnumList(value, allowed) {\n  // your code here\n}\n',
      solution: code`
        export function parseEnumList(value, allowed) {
          const values =
            typeof value === 'string' && value !== ''
              ? value.split(',').map((s) => s.trim()).filter(Boolean)
              : [];
          const invalid = values.filter((v) => !allowed.includes(v));
          if (invalid.length > 0) return { ok: false, invalid };
          return { ok: true, values };
        }
      `,
      hints: ['Parse the list first, then partition against the allowlist.', 'Report ALL invalid entries, not just the first.'],
      explanation:
        'Allowlisting list entries turns `?fields=` from a convenience into a contract: a typo like `emial` is rejected with its name instead of being silently ignored, and nothing outside the documented set ever reaches query-building code. Reporting every invalid entry at once saves the client a fix-resubmit-fix loop.',
    }),
    fnEx({
      slug: 'canonical-query',
      title: 'Canonicalize a query string',
      prompt:
        "Export `canonicalQuery(qs)` returning the query re-serialized in canonical form: keys sorted alphabetically; a repeated key keeps its values in original order; encoding normalized by `URLSearchParams`. `'b=2&a=1'` → `'a=1&b=2'`.",
      fn: 'canonicalQuery',
      cases: [
        { args: ['b=2&a=1'], expect: 'a=1&b=2' },
        { args: ['tag=b&tag=a&q=x'], expect: 'q=x&tag=b&tag=a' },
        { args: ['q=a b'], expect: 'q=a+b' },
        { args: [''], expect: '' },
      ],
      difficulty: 2,
      skills: ['api-modeling'],
      starter: 'export function canonicalQuery(qs) {\n  // your code here\n}\n',
      solution: code`
        export function canonicalQuery(qs) {
          const params = new URLSearchParams(qs);
          const keys = [...new Set([...params.keys()])].sort();
          const out = new URLSearchParams();
          for (const key of keys) {
            for (const value of params.getAll(key)) out.append(key, value);
          }
          return out.toString();
        }
      `,
      hints: [
        'Collect the unique keys, sort them, then re-append each key’s values via getAll.',
        'Values of one repeated key keep their original order — only KEYS get sorted.',
      ],
      explanation:
        'Caches, request signers, and dedupe layers all compare URLs as strings, so `?a=1&b=2` and `?b=2&a=1` being "the same request" is YOUR job to arrange. Sorting keys while preserving each key’s value order canonicalizes without changing meaning (repeated-value order can be significant; key order never is). Parsing and re-serializing also normalizes encoding as a bonus.',
    }),
    fnEx({
      slug: 'check-query-contract',
      title: 'Challenge: enforce the query contract',
      prompt: code`
        Export \`checkQueryContract(qs, spec)\` where \`spec\` is \`{ allowed, required, repeatable }\` (arrays of parameter names). Checks, producing an error object per violation:
        - a parameter not in \`allowed\` → \`{ param, code: 'unknown' }\`
        - an allowed parameter appearing more than once that is not in \`repeatable\` → \`{ param, code: 'duplicate' }\`
        - a \`required\` parameter absent → \`{ param, code: 'missing' }\`

        Return \`{ ok: true }\` when clean, else \`{ ok: false, errors }\` with errors **sorted by param name**.
      `,
      fn: 'checkQueryContract',
      cases: [
        {
          args: ['page=1&sort=name', { allowed: ['page', 'perPage', 'sort', 'tag'], required: ['page'], repeatable: ['tag'] }],
          expect: { ok: true },
        },
        {
          args: ['page=1&foo=x', { allowed: ['page', 'perPage', 'sort', 'tag'], required: ['page'], repeatable: ['tag'] }],
          expect: { ok: false, errors: [{ param: 'foo', code: 'unknown' }] },
        },
        {
          args: ['sort=a', { allowed: ['page', 'perPage', 'sort', 'tag'], required: ['page'], repeatable: ['tag'] }],
          expect: { ok: false, errors: [{ param: 'page', code: 'missing' }] },
        },
        {
          args: ['page=1&page=2&tag=a&tag=b', { allowed: ['page', 'perPage', 'sort', 'tag'], required: ['page'], repeatable: ['tag'] }],
          expect: { ok: false, errors: [{ param: 'page', code: 'duplicate' }] },
        },
        {
          args: ['foo=1&sort=a&sort=b', { allowed: ['page', 'perPage', 'sort', 'tag'], required: ['page'], repeatable: ['tag'] }],
          expect: {
            ok: false,
            errors: [
              { param: 'foo', code: 'unknown' },
              { param: 'page', code: 'missing' },
              { param: 'sort', code: 'duplicate' },
            ],
          },
        },
      ],
      difficulty: 3,
      skills: ['api-modeling', 'request-validation', 'crud-validation'],
      starter: 'export function checkQueryContract(qs, spec) {\n  // your code here\n}\n',
      solution: code`
        export function checkQueryContract(qs, spec) {
          const counts = {};
          for (const [key] of new URLSearchParams(qs)) counts[key] = (counts[key] ?? 0) + 1;
          const errors = [];
          for (const param of Object.keys(counts)) {
            if (!spec.allowed.includes(param)) errors.push({ param, code: 'unknown' });
            else if (counts[param] > 1 && !spec.repeatable.includes(param)) errors.push({ param, code: 'duplicate' });
          }
          for (const param of spec.required) {
            if (!(param in counts)) errors.push({ param, code: 'missing' });
          }
          errors.sort((a, b) => (a.param < b.param ? -1 : a.param > b.param ? 1 : 0));
          return errors.length > 0 ? { ok: false, errors } : { ok: true };
        }
      `,
      hints: [
        'First build a count per parameter name by iterating URLSearchParams.',
        'Three independent sweeps: unknown names, duplicate non-repeatables, missing requireds.',
        'Sort errors by param at the end so the output is deterministic.',
      ],
      explanation:
        'Strict query validation is the cheapest API-quality win there is: a client that sends `?perPgae=10` learns about the typo from a 400 instead of silently getting default page sizes forever. Counting occurrences first makes the duplicate check trivial, and the three sweeps keep each rule independent. Deterministic error ordering means the same bad request always produces byte-identical output — good for tests, logs, and client snapshot assertions.',
    }),
  ]
);

export default module_('resource-modeling', 'Modeling Resources', [
  resourcePathsLesson,
  routePatternsLesson,
  queryContractsLesson,
]);
