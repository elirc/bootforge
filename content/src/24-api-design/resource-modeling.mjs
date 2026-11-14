import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: resource-paths ----------

const resourcePathsLesson = lesson(
  'resource-paths',
  'Resources, Collections & Path Building',
  `
## Retrieve first: nouns and ids

HTTP & REST settled the naming: plural nouns and ids name resources (\`/projects/42/tasks\`), and the method is the verb ([Designing Resource URLs](/lesson/http-rest/rest-and-urls/rest-resource-design)). Answer the retrieval question first; this lesson only adds the contract rules that decide the cases that naming rule leaves open.

## Decide the ambiguous cases

A path is an alternating sequence of \`collection\` and \`id\` segments, and once it is published, clients hard-code it. These are the house conventions this course (and the CRUD track) uses when the naming rule alone does not decide:

| Case | House decision | Why |
|---|---|---|
| One comment of post 10 | \`/comments/5\` once comment ids are unique; \`/posts/10/comments\` stays the list | Nest **at most one level**. A deep path makes every client carry the parent id forever, and moving the comment breaks its URL. |
| Cancel an order (it refunds and emails) | \`POST /orders/7/cancellation\` | A plain field change is \`PATCH /orders/7\`; a transition with side effects gets its own noun, so it can be audited, retried with a key and refused with its own errors. |
| The signed-in user | \`/me\` as an alias of \`/users/{id}\` | Clients need no id lookup, and the server still checks the same rules. |
| An id that contains \`/\` or a space | Encode the segment | Otherwise the id changes the shape of the path. |

The encoding rule is the one that separates production code from demo code: **encode every id you splice into a path**.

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
- Publishing \`/orgs/1/projects/2/tasks/3/comments/4\`: four ids the client must carry for one comment.
- Decoding the whole path at once instead of per segment: \`decodeURIComponent('/files/a%2Fb')\` gives \`'/files/a/b'\` and the segment boundary is lost forever.
`,
  [
    quiz({
      slug: 'quiz-path-grammar',
      prompt: 'In the collection/id grammar, which URL addresses ONE comment that belongs to post 10?',
      options: ['`/posts/comments/10/5`', '`/posts/10/comments/5`', '`/comments?post=10`', '`/posts/10/comments`'],
      answer: 1,
      skills: ['api-modeling'],
      explanation:
        'Read it in pairs: `posts/10` pins the parent item, `comments/5` names one comment inside it. `/posts/10/comments` (no final id) is the whole sub-collection, and `/comments?post=10` is a filtered top-level collection — both useful, but neither addresses one specific comment by identity.',
    }),
    quiz({
      slug: 'quiz-encode-id',
      prompt: "Your file ids can contain slashes, like `'a/b'`. What does `'/files/' + id` produce, and what should you do instead?",
      options: [
        '`/files/a/b`, three segments; encode the id with `encodeURIComponent`',
        'It produces `/files/a%2Fb` automatically — JavaScript escapes strings in URLs',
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
          hint: 'String(id) first (ids may be numbers), then encodeURIComponent.',
          why: 'Numbers pass through encoding unchanged, but the string ids show why the encode call is not optional: a slash becomes `%2F` and a space becomes `%20`, keeping the id exactly one path segment. Every path builder in a real client library has this call in it.',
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
          hint: 'Even segment count → the collection is second-to-last; odd → it IS the last segment.',
          why: 'An item path ends on an id, so its collection is the segment before it; a collection path ends on the collection itself. This tiny classifier powers things like per-resource rate limits and metrics (`requests{resource="comments"}`) without a route table.',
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
          hints: [p.hint],
          explanation: p.why,
        })
    ),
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
## Retrieve first: specific routes before parameters

The Express course showed that routes match in registration order, so \`/todos/stats\` must come before \`/todos/:id\` ([Routing](/lesson/express-api/middleware-and-routing/routing)). Here the question is what that matching means for the **contract**: which paths exist, which answer 404 and which 405, and why \`/users/me\` can never be a user id.

## What \`/users/:id\` actually promises

The matcher behind every router is about ten lines, and writing it once makes the published contract predictable:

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
- Answering 404 for \`PATCH /users/42\` when only GET and DELETE exist: the path exists, so the contract answer is **405** with an \`Allow\` header listing the methods.
`,
  [
    quiz({
      slug: 'quiz-param-segment',
      prompt: 'In the pattern `/users/:id`, what exactly can `:id` match?',
      options: [
        'Exactly one path segment, with any value',
        'Any number of segments, including the slashes between them',
        'Only numeric segments, such as `/users/42`',
        'One segment, but only if the value is quoted',
      ],
      answer: 0,
      skills: ['api-modeling'],
      explanation:
        'Because matching is done segment-by-segment after splitting on `/`, a parameter can only ever bind one segment. `/users/42` matches with `id: "42"`; `/users/42/posts` does not match at all (three segments against two). Nothing restricts the VALUE — `/users/abc` matches too, which is why handlers still validate ids.',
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
      hints: ['Count segments that do NOT start with a colon.'],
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
## Retrieve first: values are strings

Two earlier lessons own the mechanics: \`URLSearchParams\` builds and reads query strings, with \`getAll\` for repeated keys ([URLs & Query Strings](/lesson/http-rest/rest-and-urls/urls-and-query-strings)), and every value arrives as a string you parse and default ([Route params and query](/lesson/express-api/handlers/route-params-and-query)). This lesson treats the query string as a **published contract**: which parameters exist, which may repeat, how lists are spelled, and what happens to everything else.

## Write the contract down

A list endpoint's query contract answers five questions, and the house conventions answer them the same way everywhere:

| Question | House decision |
|---|---|
| Unknown parameter (\`?perPgae=10\`) | **400** \`INVALID_QUERY\` naming it. Ignoring it makes the typo "work" with the default page size. |
| A list value | One spelling per parameter, documented: repeated keys (\`?tag=a&tag=b\`) or a comma list (\`?fields=id,name\`). |
| A value outside the documented set (\`?fields=password\`) | **400** listing every invalid entry at once. |
| \`limit\` above the maximum | Clamp to the documented maximum (100) and echo the limit used in \`meta\`, as the pagination lessons do. |
| Same meaning, different order (\`?b=2&a=1\`) | Links the server emits use one canonical order, so caches see one URL. |

Here is the allowlist check for a comma list, the piece that turns \`?fields=\` from a convenience into a contract:

\`\`\`js
function parseEnumList(value, allowed) {
  const values = typeof value === 'string' && value !== ''
    ? value.split(',').map((s) => s.trim()).filter(Boolean)
    : [];
  const invalid = values.filter((v) => !allowed.includes(v));
  return invalid.length > 0 ? { ok: false, invalid } : { ok: true, values };
}
parseEnumList('name,emial', ['id', 'name', 'email'])  // { ok: false, invalid: ['emial'] }
\`\`\`

Line by line: absent and empty values both become \`[]\`, so callers never branch on null; split, trim and drop empties, because clients send \`?fields=id, name\` and trailing commas; then partition against the allowlist and report **every** invalid entry, not the first. The caller turns \`{ ok: false }\` into a 400 with the error envelope.

### Common mistakes

- Using \`get\` on a repeatable parameter: it silently returns only the first value.
- Splitting comma lists without trimming or dropping empties: \`'a,,b '\` → \`['a', '', 'b ']\`.
- Accepting unknown parameters silently: typos like \`?perPgae=10\` then "work" by being ignored.
- Leaving the maximum undocumented: clients discover it only when a page silently comes back shorter.
`,
  [
    quiz({
      slug: 'quiz-list-conventions',
      prompt: 'An endpoint accepts multiple tags. Clients could send `?tag=a&tag=b` (repeated key) or `?tags=a,b` (comma list). Which statement about the two spellings is TRUE?',
      options: [
        'Both are legitimate conventions; the API must document which one it accepts',
        'Repeated keys are invalid HTTP',
        'Comma lists are parsed automatically by URLSearchParams, which returns them as an array',
        'Browsers convert one form to the other, so a server only ever sees repeated keys',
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
      hints: ['Guard the null/empty cases first, then split → trim → filter(Boolean).'],
      explanation:
        'The trim-and-filter steps are the difference between a parser and a footgun: clients WILL send `?fields=id, name` with a space, and UI code WILL produce trailing commas. Returning `[]` for absent input (rather than null) lets callers iterate unconditionally — absence and emptiness behave the same downstream.',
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
