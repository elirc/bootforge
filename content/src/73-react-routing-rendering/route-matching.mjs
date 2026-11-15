import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';
import { t, ref, S, has, realThing, MATCH_PATTERN_SRC, EXPAND_SRC, SCORE_SRC } from './_local.mjs';

const M = 'route-matching';

// ---------- Lesson 1: patterns, params, splats ----------

const MATCH_PATTERN_SOLUTION = `export function matchPattern(pattern, path) {
  const pat = pattern.split('/').filter(Boolean);
  const segs = path.split('/').filter(Boolean);
  const params = {};
  for (let i = 0; i < pat.length; i++) {
    if (pat[i] === '*') {
      params['*'] = segs.slice(i).map(decodeURIComponent).join('/');
      return params;
    }
    if (i >= segs.length) return null;
    if (pat[i].startsWith(':')) params[pat[i].slice(1)] = decodeURIComponent(segs[i]);
    else if (pat[i] !== segs[i]) return null;
  }
  return segs.length === pat.length ? params : null;
}`;

const patterns = lesson('patterns-params', 'Path Patterns, Params and Splats', `
## From one pattern to a pattern language

**DOM & Browser APIs** (lesson "URLs, History and Client-Side Routing") already built the smallest router piece: split a pattern and a path on \`/\`, compare segment by segment, and capture \`:name\` segments. This lesson does not repeat that. It extends the pattern language to what real route tables need:

| piece | example | matches |
|---|---|---|
| static segment | \`/users/new\` | exactly that text |
| param | \`/users/:id\` | any **one** segment, captured as \`params.id\` |
| splat | \`/files/*\` | the **rest** of the path (zero or more segments), captured as \`params['*']\` |
| optional segment | \`/:lang?/docs\` | the path with or without that segment |

Everything here is a simplified model: patterns and paths are plain strings and matching is a pure function. No browser is involved.

### Worked example: a splat

~~~js
matchPattern('/files/*', '/files/reports/2026/q1.pdf');
// pat  = ['files', '*']
// segs = ['files', 'reports', '2026', 'q1.pdf']
// i=0: 'files' === 'files'            -> keep going
// i=1: '*' -> params['*'] = 'reports/2026/q1.pdf', return at once
~~~

Line by line: static segments must be equal; a \`*\` stops the loop and takes every remaining segment, joined back with \`/\`. Because it takes "zero or more", \`/files/*\` also matches \`/files\` with \`params['*'] === ''\`. Without a splat, the segment counts must be equal, which is why \`/users/:id\` does **not** match \`/users/7/edit\`.

### Optional segments are sugar

\`/:lang?/docs\` is not a new matching rule. It expands to two plain patterns, \`/:lang/docs\` and \`/docs\`, which are tried in that order (longest first). Two optional segments expand to four patterns.

### Decoding

A captured value is run through \`decodeURIComponent\`, so \`/tags/c%23\` gives \`{ tag: 'c#' }\`. A malformed escape such as \`%E0%A4%A\` makes \`decodeURIComponent\` **throw** a \`URIError\`. A router must treat that as "no match" (or a 400), not crash.

${realThing('React Router patterns use this vocabulary directly: `:id` params read with `useParams`, a trailing `*` splat, and `?` for optional segments. The Next.js App Router expresses the same three ideas as folder names: `[id]` (dynamic segment), `[...slug]` (catch-all) and `[[...slug]]` (optional catch-all).')}

### Common mistakes

- Forgetting the final length check, so a short pattern matches as a **prefix** of a longer path.
- Letting \`*\` capture only one segment. A splat takes the rest of the path.
- Comparing the *decoded* path against static segments but capturing the *raw* one (or the other way round). Decode captured values only.
- Letting a malformed percent-escape crash the whole router.
`, [
  quiz({
    slug: 'quiz-param-one-segment',
    prompt: 'Which path does the pattern `/users/:id` match?',
    options: ['`/users/42`', '`/users`', '`/users/42/edit`', '`/user/42`'],
    answer: 0,
    hints: ['A param stands for exactly one segment.'],
    explanation: 'A `:param` captures exactly one segment, and without a splat the segment counts must be equal. `/users` has too few segments, `/users/42/edit` too many, and `/user/42` fails on the static segment.',
  }),
  outputEx({
    slug: 'output-segments',
    title: 'Segments and decoding',
    prompt: 'What does this print?',
    code: code`
      const segs = '/tags/c%23//new%20posts/'.split('/').filter(Boolean);
      console.log(segs.length);
      console.log(segs.map(decodeURIComponent).join(' | '));
    `,
    hints: ['`filter(Boolean)` drops empty strings.', '`%23` is `#` and `%20` is a space.'],
    explanation: 'Splitting on `/` gives empty strings for the leading slash, the doubled slash and the trailing slash. `filter(Boolean)` removes them, leaving three segments, which decode to `tags`, `c#` and `new posts`.',
  }),
  flashcard({
    slug: 'card-splat',
    front: 'What does a trailing `*` (splat) in a route pattern capture, and can it be empty?',
    back: 'The **rest of the path** after the static prefix: zero or more segments, joined with `/` and stored as `params["*"]`. It can be empty, so `/files/*` also matches `/files`.',
    explanation: 'A param is one segment; a splat is everything that is left. That is why a splat route is used for file browsers, docs trees and catch-all "not found" routes.',
  }),
  fnEx({
    slug: 'to-segments',
    title: 'Split a path into segments',
    difficulty: 1,
    prompt: 'Export `toSegments(path)`. Return the non-empty segments of the path, **without** decoding them. Leading, trailing and doubled slashes produce no segments. `"/"` and `""` both give `[]`.',
    fn: 'toSegments',
    starter: S('toSegments(path)'),
    solution: "export function toSegments(path) {\n  return path.split('/').filter(Boolean);\n}",
    cases: [
      { args: ['/users/42'], expect: ['users', '42'] },
      { args: ['/users/42/'], expect: ['users', '42'] },
      { args: ['/'], expect: [] },
      { args: [''], expect: [] },
      { args: ['//a//b'], expect: ['a', 'b'] },
      { args: ['/tags/c%23'], expect: ['tags', 'c%23'] },
    ],
    hints: ['Split on `/`, then drop the empty strings.'],
    explanation: 'Normalising to a list of non-empty segments makes `/users/42` and `/users/42/` the same route, and makes the root path an empty list. Decoding is left for later so that an encoded slash (`%2F`) inside a value cannot be mistaken for a separator.',
  }),
  fnEx({
    slug: 'match-pattern',
    title: 'Params and a trailing splat',
    prompt: `Export \`matchPattern(pattern, path)\`. Return a params object on a match, otherwise \`null\`.

- Compare non-empty segments in order. A static segment must be equal (case-sensitive).
- \`:name\` captures one segment as \`params.name\`, decoded with \`decodeURIComponent\`.
- A \`*\` segment (always last) captures **all remaining** segments, each decoded, joined with \`/\`, as \`params['*']\`. It may capture nothing (\`''\`).
- Without a splat, pattern and path must have the same number of segments.`,
    fn: 'matchPattern',
    starter: S('matchPattern(pattern, path)'),
    solution: MATCH_PATTERN_SOLUTION,
    cases: [
      { args: ['/users/:id', '/users/42'], expect: { id: '42' } },
      { args: ['/users/:id', '/users/42/edit'], expect: null },
      { args: ['/users/:id', '/users'], expect: null },
      { args: ['/users/new', '/users/New'], expect: null },
      { args: ['/', '/'], expect: {} },
      { args: ['/', '/x'], expect: null },
      { args: ['/tags/:tag', '/tags/c%23'], expect: { tag: 'c#' } },
      { args: ['/files/*', '/files/reports/2026/q1.pdf'], expect: { '*': 'reports/2026/q1.pdf' } },
      { args: ['/files/*', '/files'], expect: { '*': '' } },
      { args: ['/files/*', '/file/a'], expect: null },
      { args: ['/:org/files/*', '/acme/files/a%20b/c'], expect: { org: 'acme', '*': 'a b/c' } },
      { args: ['/*', '/anything/at/all'], expect: { '*': 'anything/at/all' } },
    ],
    hints: ['Loop over the **pattern** segments. A `*` ends the loop early with a result.', 'Inside the loop, a path that has run out of segments is a non-match (unless the pattern segment is `*`).', 'After the loop, a match needs `segs.length === pat.length`; that is what rejects `/users/42/edit`.'],
    explanation: 'The loop walks the pattern. A splat returns immediately with whatever is left, which may be nothing. A param captures one decoded segment. The length check after the loop is the part that is easy to forget: without it `/users/:id` would match every longer path that starts the same way.',
    skills: ['data-transformation'],
    reviewOf: ref(M, 'patterns-params', 'match-path'),
  }),
  fillEx({
    slug: 'fill-match-loop',
    title: 'The three segment kinds',
    prompt: 'Complete the body of the matching loop.',
    template: "if (pat[i] === '___') { params['*'] = segs.slice(i).join('/'); return params; }\nif (pat[i].startsWith('___')) params[pat[i].slice(1)] = ___(segs[i]);\nelse if (pat[i] !== segs[i]) return ___;",
    blanks: [['*'], [':'], ['decodeURIComponent'], ['null']],
    hints: ['Splat, param, static, in that order.', 'A captured value arrives percent-encoded.'],
    explanation: 'A splat takes the rest and returns, a `:` segment captures one decoded value, and a static segment that differs ends the match with `null`.',
  }),
  spotEx({
    slug: 'spot-prefix-match',
    title: 'The detail page opens for edit URLs',
    prompt: '`matchPattern("/users/:id", "/users/7/edit")` returns `{ id: "7" }`, so the detail page renders at the edit URL. It should return `null`. Click the faulty line.',
    code: code`
      function matchPattern(pattern, path) {
        const pat = pattern.split('/').filter(Boolean);
        const segs = path.split('/').filter(Boolean);
        const params = {};
        for (let i = 0; i < pat.length; i++) {
          if (i >= segs.length) return null;
          if (pat[i].startsWith(':')) params[pat[i].slice(1)] = decodeURIComponent(segs[i]);
          else if (pat[i] !== segs[i]) return null;
        }
        return params;
      }
    `,
    bugLines: [10],
    hints: ['The loop only looks at as many segments as the pattern has.', 'What should the function check once the loop has finished?'],
    explanation: 'The loop compares the first two segments and never notices the third. Line 10 must return `params` only when `segs.length === pat.length`; otherwise every pattern matches as a prefix.',
  }),
  fnEx({
    slug: 'expand-optional',
    title: 'Expand optional segments',
    prompt: `Export \`expandOptional(pattern)\`. A segment ending in \`?\` is optional. Return every plain pattern the optional pattern stands for, as strings starting with \`/\`.

Order matters: for each optional segment, the variants **with** the segment come before the variants without it. So \`/:lang?/docs/:page?\` gives
\`['/:lang/docs/:page', '/:lang/docs', '/docs/:page', '/docs']\`.

A pattern with no optional segment returns a one-item array. An all-optional pattern such as \`/:lang?\` ends with the root pattern \`'/'\`.`,
    fn: 'expandOptional',
    starter: S('expandOptional(pattern)'),
    solution: `export function expandOptional(pattern) {
  let out = [[]];
  for (const seg of pattern.split('/').filter(Boolean)) {
    if (seg.endsWith('?')) out = out.flatMap((prefix) => [[...prefix, seg.slice(0, -1)], prefix]);
    else out = out.map((prefix) => [...prefix, seg]);
  }
  return out.map((segs) => '/' + segs.join('/'));
}`,
    cases: [
      { args: ['/docs'], expect: ['/docs'] },
      { args: ['/:lang?/docs'], expect: ['/:lang/docs', '/docs'] },
      { args: ['/docs/:page?'], expect: ['/docs/:page', '/docs'] },
      { args: ['/:lang?/docs/:page?'], expect: ['/:lang/docs/:page', '/:lang/docs', '/docs/:page', '/docs'] },
      { args: ['/:lang?'], expect: ['/:lang', '/'] },
      { args: ['/shop/sale?/items'], expect: ['/shop/sale/items', '/shop/items'] },
      { args: ['/'], expect: ['/'] },
    ],
    hints: ['Keep a list of prefixes (arrays of segments), starting with one empty prefix.', 'A required segment is appended to every prefix. An optional one turns each prefix into two: with it, then without it.', '`flatMap` keeps the with/without pair next to each other, which gives the required order.'],
    explanation: 'Each optional segment doubles the list of prefixes: one copy takes the segment (without its `?`), one skips it. Emitting "with" before "without" puts the longest pattern first, so a matcher that tries the expansions in order prefers binding the optional param.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-match-loop',
    title: 'Arrange the matcher',
    prompt: 'Arrange the lines of `matchPattern` (params and a trailing splat).',
    lines: [
      'for (let i = 0; i < pat.length; i++) {',
      "  if (pat[i] === '*') return { ...params, '*': segs.slice(i).join('/') };",
      "  if (pat[i].startsWith(':')) params[pat[i].slice(1)] = decodeURIComponent(segs[i]);",
      '  else if (pat[i] !== segs[i]) return null;',
      '}',
      'return segs.length === pat.length ? params : null;',
    ],
    distractors: ['return params;'],
    hints: ['The splat check comes first: it ends the loop with a result.', 'An `else if` has to follow its `if` directly.'],
    explanation: 'The splat is checked first, so `/files/*` can match `/files` and the loop ends there. Otherwise a param captures and a static segment must be equal. The final line carries the length check, which also rejects a path that ran out of segments; the distractor drops it and would allow prefix matches.',
  }),
  quiz({
    slug: 'quiz-malformed-escape',
    prompt: 'A request arrives for `/tags/%E0%A4%A` and the matcher calls `decodeURIComponent("%E0%A4%A")`. What happens?',
    options: ['It throws a `URIError`', 'It returns the text unchanged', 'It returns an empty string', 'It returns `undefined`'],
    answer: 0,
    hints: ['The escape sequence is cut off in the middle of a multi-byte character.'],
    explanation: '`decodeURIComponent` throws `URIError` on a malformed escape sequence. Any URL can be typed by anyone, so a router has to catch this and answer "no match" or a 400 instead of crashing.',
    skills: ['error-handling'],
  }),
  stepsEx({
    slug: 'steps-optional-match',
    title: 'Worked example: an optional language prefix',
    prompt: 'Match `/docs/intro` against `/:lang?/docs/:page`. Predict each step.',
    steps: [
      { text: 'The pattern `/:lang?/docs/:page` has one optional segment, so it expands to two plain patterns.', question: 'Which expansion is tried first?', options: ['`/:lang/docs/:page`', '`/docs/:page`', '`/:lang?/docs/:page`', '`/docs`'], answer: 0 },
      { text: 'The variant **with** the optional segment comes first: `/:lang/docs/:page`, then `/docs/:page`. The path `/docs/intro` has two segments.', question: 'Does `/:lang/docs/:page` match `/docs/intro`?', options: ['No, the segment counts differ', 'Yes, with `lang: "docs"` and no page', 'Yes, with `lang: ""`', 'No, because `docs` is static'], answer: 0 },
      { text: 'Three pattern segments against two path segments: the path runs out, so the first expansion fails. Now `/docs/:page` is tried.', question: 'What does the second expansion return?', options: ['`{ lang: undefined, page: "intro" }`', '`{ page: "intro" }`', '`null`', '`{ page: "docs" }`'], answer: 1 },
      { text: '`docs` equals `docs`, `:page` captures `intro`, and the lengths agree. The result is `{ page: "intro" }`. There is no `lang` key at all: an optional param that was not in the URL is simply absent, so code that reads it needs a default (`params.lang ?? "en"`).' },
    ],
    hints: ['Optional segments expand longest-first.'],
    explanation: 'Optional segments are handled by expansion, not by a special case in the matching loop. The matcher tries the longer pattern first and falls back to the shorter one, and an unbound optional param is missing from the result.',
  }),
  codeEx({
    slug: 'match-path',
    title: 'Challenge: optional segments, splats and bad escapes',
    difficulty: 3,
    prompt: `Export \`matchPath(pattern, path)\`: the full single-pattern matcher.

- Expand optional segments (\`:lang?\`, \`sale?\`) and try the expansions longest-first; return the params of the **first** expansion that matches. An optional param therefore binds whenever it can: \`/:a?/*\` against \`/x\` gives \`{ a: 'x', '*': '' }\`, not \`{ '*': 'x' }\`.
- Support \`:params\` and a trailing \`*\` splat exactly as before.
- If decoding a captured value throws (malformed percent-escape), the result is \`null\`. The function must never throw for a string path.

The starter gives you \`expandOptional\`. Write the rest.`,
    starter: `${EXPAND_SRC}
export function matchPath(pattern, path) {
  // your code here
}
`,
    solution: `${EXPAND_SRC}
function matchPlain(pattern, path) {
  const pat = pattern.split('/').filter(Boolean);
  const segs = path.split('/').filter(Boolean);
  const params = {};
  for (let i = 0; i < pat.length; i++) {
    if (pat[i] === '*') {
      params['*'] = segs.slice(i).map(decodeURIComponent).join('/');
      return params;
    }
    if (i >= segs.length) return null;
    if (pat[i].startsWith(':')) params[pat[i].slice(1)] = decodeURIComponent(segs[i]);
    else if (pat[i] !== segs[i]) return null;
  }
  return segs.length === pat.length ? params : null;
}

export function matchPath(pattern, path) {
  for (const plain of expandOptional(pattern)) {
    try {
      const params = matchPlain(plain, path);
      if (params) return params;
    } catch (error) {
      if (error instanceof URIError) return null;
      throw error;
    }
  }
  return null;
}
`,
    tests: [
      t('plain params still work', `${has('matchPath')} assert.deepStrictEqual(mod.matchPath('/users/:id', '/users/42'), { id: '42' }); assert.equal(mod.matchPath('/users/:id', '/users/42/edit'), null);`),
      t('optional param present and absent', `${has('matchPath')} assert.deepStrictEqual(mod.matchPath('/:lang?/docs/:page', '/fr/docs/intro'), { lang: 'fr', page: 'intro' }); assert.deepStrictEqual(mod.matchPath('/:lang?/docs/:page', '/docs/intro'), { page: 'intro' });`),
      t('longest expansion wins', `${has('matchPath')} assert.deepStrictEqual(mod.matchPath('/:a?/:b', '/x/y'), { a: 'x', b: 'y' }); assert.deepStrictEqual(mod.matchPath('/:a?/:b', '/y'), { b: 'y' });`),
      t('an optional param binds before a splat takes the segment', `${has('matchPath')} assert.deepStrictEqual(mod.matchPath('/:a?/*', '/x'), { a: 'x', '*': '' }); assert.deepStrictEqual(mod.matchPath('/:a?/*', '/x/y/z'), { a: 'x', '*': 'y/z' }); assert.deepStrictEqual(mod.matchPath('/:a?/*', '/'), { '*': '' });`),
      t('optional static segment', `${has('matchPath')} assert.deepStrictEqual(mod.matchPath('/shop/sale?/:item', '/shop/sale/hat'), { item: 'hat' }); assert.deepStrictEqual(mod.matchPath('/shop/sale?/:item', '/shop/hat'), { item: 'hat' });`),
      t('splat with optional prefix', `${has('matchPath')} assert.deepStrictEqual(mod.matchPath('/:lang?/files/*', '/files/a/b'), { '*': 'a/b' }); assert.deepStrictEqual(mod.matchPath('/:lang?/files/*', '/de/files'), { lang: 'de', '*': '' });`),
      t('malformed escape is a non-match, not a crash', `${has('matchPath')} assert.equal(mod.matchPath('/tags/:tag', '/tags/%E0%A4%A'), null); assert.equal(mod.matchPath('/files/*', '/files/ok/%'), null);`),
      t('decodes captured values', `${has('matchPath')} assert.deepStrictEqual(mod.matchPath('/tags/:tag', '/tags/c%23'), { tag: 'c#' });`),
      t('no match is null', `${has('matchPath')} assert.equal(mod.matchPath('/:lang?/docs', '/a/b/c'), null); assert.equal(mod.matchPath('/', '/x'), null);`),
    ],
    hints: ['Write a plain matcher (params + splat) as an inner helper, then loop over `expandOptional(pattern)`.', 'Return as soon as one expansion matches. Only after every expansion has failed is the answer `null`.', 'Wrap the plain match in `try/catch`. A `URIError` means the URL is malformed, which is a non-match.'],
    explanation: 'The optional syntax is handled entirely by expansion, so the inner matcher stays the simple loop from the previous exercise. Trying expansions longest-first makes an optional param bind when it can. Catching `URIError` turns an attacker-controlled malformed escape into an ordinary "no match" instead of an exception inside the router.',
    skills: ['error-handling'],
  }),
]);

// ---------- Lesson 2: ranking, search params, links ----------

const CREATE_MATCHER_SOLUTION = `${MATCH_PATTERN_SRC}
${EXPAND_SRC}
${SCORE_SRC}
export function createMatcher(routes) {
  const candidates = [];
  routes.forEach((route, order) => {
    for (const pattern of expandOptional(route.path)) candidates.push({ id: route.id, pattern, score: scorePattern(pattern), order });
  });
  candidates.sort((a, b) => b.score - a.score || a.order - b.order);
  return function match(path) {
    for (const c of candidates) {
      let params = null;
      try { params = matchPattern(c.pattern, path); } catch { return null; }
      if (params) return { id: c.id, params };
    }
    return null;
  };
}
`;

const ranking = lesson('ranking-search-links', 'Ranking, Search Params and Safe Links', `
## When two patterns match the same path

\`/users/new\` matches both \`/users/new\` and \`/users/:id\` (and \`/users/*\`, and \`/*\`). A router that takes "the first one in the file" makes route order a source of bugs: move one line and the "New user" form turns into a detail page for the user called \`new\`. Modern routers **rank** instead: the most specific pattern wins, wherever it was declared.

This course uses a small scoring model. Add up the segments of a pattern:

| segment | points |
|---|---|
| static (\`users\`) | 10 |
| param (\`:id\`) | 3 |
| splat (\`*\`) | −2 |

So \`/users/new\` scores 20, \`/users/:id\` 13, \`/users/*\` 8 and \`/*\` −2. Sort by score, highest first, and keep declaration order for ties (a **stable** sort). The idea "static beats dynamic beats splat" is what real routers implement; the exact numbers are this course's simplification.

### Worked example: ranking then matching

~~~js
const patterns = ['/*', '/users/:id', '/users/new'];
const ranked = [...patterns].sort((a, b) => scorePattern(b) - scorePattern(a));
// ['/users/new', '/users/:id', '/*']
ranked.find((p) => matchPattern(p, '/users/new'));  // '/users/new'
ranked.find((p) => matchPattern(p, '/users/42'));   // '/users/:id'
ranked.find((p) => matchPattern(p, '/pricing'));    // '/*'  (the catch-all)
~~~

Line by line: the copy (\`[...patterns]\`) keeps the caller's array intact, the comparator sorts descending, and \`find\` returns the first pattern that matches. The catch-all only wins when nothing better matches, which is exactly what a "not found" route needs.

### The other half of a URL: search params

The path picks the screen; the **search string** (\`?q=shoes&page=2\`) holds its options. Parsing and building query strings with \`URLSearchParams\` is owned by **HTTP & REST** and **API Design & Data Contracts**, and treating the URL as a kind of state (with typed defaults) by **Client State & Data Fetching**. A router adds one rule on top: read and write search params through the API (\`get\`, \`getAll\`, \`set\`, \`append\`), never by string surgery.

### Building links safely

A link is a pattern run backwards: \`/teams/:teamId/files/*\` plus \`{ teamId: 'r&d', '*': 'q1/a b.pdf' }\` must give \`/teams/r%26d/files/q1/a%20b.pdf\`. Every param value goes through \`encodeURIComponent\`. A splat value is encoded **segment by segment** so its slashes stay separators. A missing param is a bug to report loudly, not an \`undefined\` in the URL.

${realThing('In React Router, ranking is automatic, links are built with `generatePath` or by passing a `to` value to `<Link>`, and search params are read with `useSearchParams`. In the Next.js App Router the file system defines the routes and static segments take precedence over dynamic ones; `useSearchParams` and `usePathname` read the current URL.')}

### Common mistakes

- Relying on declaration order instead of specificity, so a catch-all placed first swallows everything.
- Sorting the caller's route array in place.
- Building links with string concatenation: a value containing \`/\`, \`?\`, \`#\` or \`&\` changes the meaning of the URL.
- Treating \`+\` and \`%20\` as different things in a query string. \`URLSearchParams\` decodes both as a space.
`, [
  quiz({
    slug: 'quiz-rank-new',
    prompt: 'A route table declares, in this order: `/users/:id`, `/users/new`, `/*`. With ranking by specificity, which pattern handles `/users/new`?',
    options: ['`/users/new`, the static one', '`/users/:id`, declared first', '`/*`, the catch-all', 'None: the path is ambiguous'],
    answer: 0,
    hints: ['Specificity decides, not position.'],
    explanation: 'All three patterns match the path. Ranking sorts them by specificity, and two static segments outrank a static plus a param. Declaration order only breaks exact ties.',
  }),
  fnEx({
    slug: 'score-pattern',
    title: 'Score a pattern',
    difficulty: 1,
    prompt: 'Export `scorePattern(pattern)`. Add 10 for each static segment, 3 for each `:param` and −2 for a `*` splat. The root pattern `/` scores 0.',
    fn: 'scorePattern',
    starter: S('scorePattern(pattern)'),
    solution: `export function scorePattern(pattern) {
  let score = 0;
  for (const seg of pattern.split('/').filter(Boolean)) {
    if (seg === '*') score -= 2;
    else if (seg.startsWith(':')) score += 3;
    else score += 10;
  }
  return score;
}`,
    cases: [
      { args: ['/users/new'], expect: 20 },
      { args: ['/users/:id'], expect: 13 },
      { args: ['/users/*'], expect: 8 },
      { args: ['/*'], expect: -2 },
      { args: ['/'], expect: 0 },
      { args: ['/:org/:repo/issues/:n'], expect: 19 },
    ],
    hints: ['Split into non-empty segments and classify each one.'],
    explanation: 'The score is a number that orders patterns from most to least specific. The splat scores below zero so that even the bare root pattern outranks a catch-all.',
  }),
  pureFnEx({
    slug: 'rank-patterns',
    title: 'Rank without mutating',
    prompt: `Export \`rankPatterns(patterns)\`. Return a **new** array sorted by \`scorePattern\`, highest first. Patterns with equal scores keep their original relative order. Do not modify the input.

The starter gives you \`scorePattern\`.`,
    fn: 'rankPatterns',
    starter: `${SCORE_SRC}
export function rankPatterns(patterns) {
  // your code here
}
`,
    solution: `${SCORE_SRC}
export function rankPatterns(patterns) {
  return [...patterns].sort((a, b) => scorePattern(b) - scorePattern(a));
}
`,
    cases: [
      { args: [['/*', '/users/:id', '/users/new']], expect: ['/users/new', '/users/:id', '/*'] },
      { args: [['/:a/:b', '/x/*', '/:c/:d']], expect: ['/x/*', '/:a/:b', '/:c/:d'] },
      { args: [['/', '/*']], expect: ['/', '/*'] },
      { args: [[]], expect: [] },
    ],
    hints: ['`Array.prototype.sort` sorts in place, so copy first.', '`sort` is stable: return 0 for equal scores and the original order is kept.'],
    explanation: 'Copying before sorting protects the caller\'s route table. The comparator `score(b) - score(a)` sorts descending, and because `sort` is stable, ties keep declaration order, which gives predictable behaviour when two patterns are equally specific.',
    skills: ['immutability', 'data-transformation'],
  }),
  codeEx({
    slug: 'pick-route',
    title: 'Pick the best route',
    prompt: `Export \`pickRoute(routes, path)\`. Each route is \`{ id, path }\` (plain patterns: statics, params, an optional trailing splat). Return \`{ id, params }\` for the **most specific** route that matches \`path\` (highest \`scorePattern\`, ties to the earlier route), or \`null\` when none matches. Do not modify \`routes\`.

The starter gives you \`matchPattern\` and \`scorePattern\`.`,
    starter: `${MATCH_PATTERN_SRC}
${SCORE_SRC}
export function pickRoute(routes, path) {
  // your code here
}
`,
    solution: `${MATCH_PATTERN_SRC}
${SCORE_SRC}
export function pickRoute(routes, path) {
  const ranked = [...routes].sort((a, b) => scorePattern(b.path) - scorePattern(a.path));
  for (const route of ranked) {
    const params = matchPattern(route.path, path);
    if (params) return { id: route.id, params };
  }
  return null;
}
`,
    tests: [
      t('static beats param regardless of order', `${has('pickRoute')} const routes = [{ id: 'detail', path: '/users/:id' }, { id: 'new', path: '/users/new' }, { id: 'nf', path: '/*' }]; assert.deepStrictEqual(mod.pickRoute(routes, '/users/new'), { id: 'new', params: {} }); assert.deepStrictEqual(mod.pickRoute(routes, '/users/9'), { id: 'detail', params: { id: '9' } });`),
      t('catch-all only when nothing else matches', `${has('pickRoute')} const routes = [{ id: 'nf', path: '/*' }, { id: 'home', path: '/' }, { id: 'files', path: '/files/*' }]; assert.deepStrictEqual(mod.pickRoute(routes, '/'), { id: 'home', params: {} }); assert.deepStrictEqual(mod.pickRoute(routes, '/files/a/b'), { id: 'files', params: { '*': 'a/b' } }); assert.deepStrictEqual(mod.pickRoute(routes, '/zzz'), { id: 'nf', params: { '*': 'zzz' } });`),
      t('ties go to the earlier route', `${has('pickRoute')} const routes = [{ id: 'first', path: '/:a/:b' }, { id: 'second', path: '/:c/:d' }]; assert.equal(mod.pickRoute(routes, '/x/y').id, 'first');`),
      t('no match and no mutation', `${has('pickRoute')} const routes = [{ id: 'nf', path: '/a/*' }, { id: 'a', path: '/a/b' }]; const copy = JSON.stringify(routes); assert.equal(mod.pickRoute(routes, '/zzz'), null); assert.equal(JSON.stringify(routes), copy, 'routes must keep their order');`),
    ],
    hints: ['Rank a **copy** of the routes by `scorePattern(route.path)`, highest first.', 'Walk the ranked list and return on the first route whose `matchPattern` result is not `null`.'],
    explanation: 'Ranking first and matching second means the first match is automatically the most specific one. An empty params object is still a match (it is truthy), which is why the loop tests the result with `if (params)` and not with a key count.',
    skills: ['data-transformation'],
    reviewOf: ref(M, 'ranking-search-links', 'create-matcher'),
  }),
  stepsEx({
    slug: 'steps-ranking',
    title: 'Worked example: who gets /docs/api?',
    prompt: 'The table has `/docs/*`, `/docs/:page` and `/:section/api`. Predict each step for the path `/docs/api`.',
    steps: [
      { text: 'All three patterns match `/docs/api`. Scores use static = 10, param = 3, splat = −2.', question: 'What does `/docs/:page` score?', options: ['13', '20', '8', '3'], answer: 0 },
      { text: '`/docs/:page` is one static and one param: 13. `/:section/api` is also one param and one static.', question: 'What does `/:section/api` score?', options: ['13', '20', '10', '6'], answer: 0 },
      { text: 'Both score 13. The model does not care **where** the static segment sits. `/docs/*` scores 10 − 2 = 8.', question: 'Which route wins?', options: ['The one declared first', '`/docs/*`', 'The one declared last', 'Neither: it is an error'], answer: 0 },
      { text: 'A stable sort keeps declaration order for ties, so `/docs/:page` (declared before `/:section/api`) handles `/docs/api`. Ties like this are a design smell: two different screens claim the same URL shape. The fix is to make one of them more specific, not to depend on the order.' },
    ],
    hints: ['Add the points per segment.'],
    explanation: 'Ranking removes most order-dependence, but equal scores still fall back to declaration order. When two routes tie on a real URL, the route table itself is ambiguous and should be changed.',
  }),
  outputEx({
    slug: 'output-search-params',
    title: 'Reading a search string',
    prompt: 'What does this print? (`URLSearchParams` is a real built-in in Node.)',
    code: code`
      const sp = new URLSearchParams('?tag=a&tag=b&q=red+shoes&page=');
      console.log(sp.get('tag'), sp.getAll('tag').length);
      console.log(JSON.stringify(sp.get('q')));
      console.log(JSON.stringify(sp.get('page')), sp.get('sort'));
    `,
    hints: ['`get` returns the first value; `getAll` returns every value.', 'A key with no value is an empty string; a missing key is `null`.'],
    explanation: '`get("tag")` returns the first of the repeated values and `getAll` returns both. A `+` in a query string decodes to a space. `page=` is present with an empty string, while `sort` is absent and gives `null`; a router reading typed search params has to give each of those cases a default.',
  }),
  codeEx({
    slug: 'build-path',
    title: 'Build a path from a pattern',
    prompt: `Export \`buildPath(pattern, params)\`: a pattern run backwards.

- Static segments are copied.
- \`:name\` becomes \`encodeURIComponent(String(params.name))\`. If \`params.name\` is \`undefined\` or \`null\`, throw \`new Error('missing param: name')\`.
- A trailing \`*\` becomes \`params['*']\` (default \`''\`), split on \`/\`, empty pieces dropped, each piece encoded, joined with \`/\`. An empty splat adds nothing.
- The result always starts with \`/\` and has no trailing slash (the root pattern gives \`'/'\`).`,
    starter: S('buildPath(pattern, params)'),
    solution: `export function buildPath(pattern, params) {
  const out = [];
  for (const seg of pattern.split('/').filter(Boolean)) {
    if (seg === '*') {
      out.push(...String(params['*'] ?? '').split('/').filter(Boolean).map(encodeURIComponent));
    } else if (seg.startsWith(':')) {
      const value = params[seg.slice(1)];
      if (value === undefined || value === null) throw new Error('missing param: ' + seg.slice(1));
      out.push(encodeURIComponent(String(value)));
    } else out.push(seg);
  }
  return '/' + out.join('/');
}`,
    tests: [
      t('static and params', `${has('buildPath')} assert.equal(mod.buildPath('/users/:id', { id: 42 }), '/users/42'); assert.equal(mod.buildPath('/', {}), '/'); assert.equal(mod.buildPath('/about', {}), '/about');`),
      t('encodes reserved characters in a param', `${has('buildPath')} assert.equal(mod.buildPath('/teams/:team', { team: 'r&d/core?x#y' }), '/teams/r%26d%2Fcore%3Fx%23y'); assert.equal(mod.buildPath('/tags/:tag', { tag: 'new posts' }), '/tags/new%20posts');`),
      t('splat keeps its slashes, encodes each piece', `${has('buildPath')} assert.equal(mod.buildPath('/files/*', { '*': 'q1/a b.pdf' }), '/files/q1/a%20b.pdf'); assert.equal(mod.buildPath('/files/*', { '*': '' }), '/files'); assert.equal(mod.buildPath('/files/*', {}), '/files');`),
      t('missing param throws a named error', `${has('buildPath')} assert.throws(() => mod.buildPath('/users/:id', {}), /missing param: id/); assert.throws(() => mod.buildPath('/users/:id', { id: null }), /missing param: id/);`),
      t('falsy values are real values', `${has('buildPath')} assert.equal(mod.buildPath('/page/:n', { n: 0 }), '/page/0');`),
    ],
    hints: ['Build an array of output segments, then join with `/` and prefix one `/`.', 'Check for a missing param with `=== undefined || === null`, not with truthiness, so `0` still works.', 'For the splat, split the value on `/` and encode each piece; encoding the whole value would turn its slashes into `%2F`.'],
    explanation: 'Encoding each param value keeps characters such as `/`, `?` and `#` inside the segment where they belong. The splat is the one value whose slashes are meaningful, so it is encoded piece by piece. Throwing on a missing param surfaces the bug at the call site instead of producing a link to `/users/undefined`.',
    skills: ['injection-defense'],
  }),
  spotEx({
    slug: 'spot-concat-link',
    title: 'A team called "r&d/core" breaks its own link',
    prompt: 'The link for the team named `r&d/core` goes to `/teams/r&d/core/members`, which the router reads as team `r&d` plus an extra `core` segment, so the page is "not found". Click the faulty line.',
    code: code`
      function memberLink(team, tab) {
        const search = new URLSearchParams({ tab }).toString();
        const path = '/teams/' + team.name + '/members';
        return path + '?' + search;
      }
    `,
    bugLines: [3],
    hints: ['Which value is placed in the URL without encoding?'],
    explanation: 'Line 3 concatenates the raw name into the path, so its `/` becomes a path separator. The value must go through `encodeURIComponent` (or a `buildPath` helper). Line 2 is fine: `URLSearchParams` encodes the query value.',
    skills: ['debugging', 'injection-defense'],
  }),
  fillEx({
    slug: 'fill-encode',
    title: 'Encode the right way',
    prompt: 'Complete the link builder for `/search/:term?page=N`.',
    template: "const path = '/search/' + ___(term);\nconst search = new ___({ page: String(page) });\nreturn path + '?' + search.___();",
    blanks: [['encodeURIComponent'], ['URLSearchParams'], ['toString']],
    hints: ['Path values are encoded by hand; query values by the built-in class.'],
    explanation: '`encodeURIComponent` makes a value safe inside one path segment. `URLSearchParams` encodes keys and values of the query, and `toString()` serialises it without the leading `?`.',
  }),
  matchEx({
    slug: 'match-pattern-syntax',
    title: 'Pattern pieces',
    prompt: 'Match each pattern to what it matches.',
    pairs: [
      ['`/posts/:slug`', 'exactly two segments, the second captured'],
      ['`/posts/*`', 'posts plus any number of further segments'],
      ['`/posts/new`', 'one fixed path only'],
      ['`/:lang?/posts`', 'posts with or without one leading segment'],
      ['`/*`', 'every path, with the lowest rank'],
    ],
    hints: ['A param is one segment; a splat is the rest.'],
    explanation: 'Static, param, splat and optional are the whole pattern language. Everything else a router does with a path (ranking, nesting, link building) is built from these four pieces.',
  }),
  quiz({
    slug: 'quiz-catch-all-first',
    prompt: 'A router matches in **declaration order** (no ranking) and the table starts with `/*` for the "not found" page. What do users see?',
    options: ['The "not found" page on every URL', 'The right page, because splats are skipped', 'An error when the app starts', 'The home page on every URL'],
    answer: 0,
    hints: ['What does `/*` match?'],
    explanation: 'A splat matches every path, so in a first-match router it wins before any real route is tried. Ranking by specificity makes the catch-all the last resort no matter where it is declared.',
  }),
  flashcard({
    slug: 'card-real-matching-apis',
    front: 'Name the real APIs for: reading path params, reading the search string, and declaring a catch-all route (React Router and the Next.js App Router).',
    back: 'React Router: `useParams`, `useSearchParams`, a `*` path. Next.js App Router: the route\'s `params` (also available through the `useParams` hook), `useSearchParams`, and a `[...slug]` folder (`[[...slug]]` when the segment is optional).',
    explanation: 'The hand-rolled matcher in this module is a simplified model of what those APIs do for you. Knowing the vocabulary lets you map a job posting or a code base to the mechanism.',
  }),
  codeEx({
    slug: 'create-matcher',
    title: 'Challenge: a ranked matcher with optional segments',
    difficulty: 3,
    prompt: `Export \`createMatcher(routes)\`. Each route is \`{ id, path }\`, where \`path\` may use params, optional segments and a trailing splat. Return a function \`match(path)\` that gives \`{ id, params }\` or \`null\`.

- Do the expensive work **once**, in \`createMatcher\`: expand every route's optional segments and rank **all expansions of all routes** by \`scorePattern\`, highest first. Ties go to the route declared earlier.
- \`match(path)\` returns the first ranked expansion that matches.
- A malformed percent-escape in \`path\` gives \`null\`.

The starter gives you \`matchPattern\`, \`expandOptional\` and \`scorePattern\`.`,
    starter: `${MATCH_PATTERN_SRC}
${EXPAND_SRC}
${SCORE_SRC}
export function createMatcher(routes) {
  // your code here
}
`,
    solution: CREATE_MATCHER_SOLUTION,
    tests: [
      t('returns a function', `${has('createMatcher')} assert.equal(typeof mod.createMatcher([]), 'function'); assert.equal(mod.createMatcher([])('/x'), null);`),
      t('ranks across routes', `${has('createMatcher')} const match = mod.createMatcher([{ id: 'nf', path: '/*' }, { id: 'user', path: '/users/:id' }, { id: 'new', path: '/users/new' }]); assert.deepStrictEqual(match('/users/new'), { id: 'new', params: {} }); assert.deepStrictEqual(match('/users/7'), { id: 'user', params: { id: '7' } }); assert.deepStrictEqual(match('/nope/x'), { id: 'nf', params: { '*': 'nope/x' } });`),
      t('optional segments expand per route', `${has('createMatcher')} const match = mod.createMatcher([{ id: 'docs', path: '/:lang?/docs/:page?' }]); assert.deepStrictEqual(match('/docs'), { id: 'docs', params: {} }); assert.deepStrictEqual(match('/fr/docs/intro'), { id: 'docs', params: { lang: 'fr', page: 'intro' } }); assert.deepStrictEqual(match('/docs/intro'), { id: 'docs', params: { page: 'intro' } });`),
      t('an expansion of one route can outrank another route', `${has('createMatcher')} const match = mod.createMatcher([{ id: 'any', path: '/:a/:b' }, { id: 'docs', path: '/:lang?/docs' }]); assert.equal(match('/fr/docs').id, 'docs'); assert.equal(match('/x/y').id, 'any'); assert.deepStrictEqual(match('/docs'), { id: 'docs', params: {} });`),
      t('each expansion competes with its own score', `${has('createMatcher')} const match = mod.createMatcher([{ id: 'A', path: '/:a/:b?/*' }, { id: 'B', path: '/:c' }]); assert.deepStrictEqual(match('/x'), { id: 'B', params: { c: 'x' } }, 'the expansion of A that matches /x is /:a/* (score 1), which ranks below /:c (score 3)'); assert.equal(match('/x/y').id, 'A');`),
      t('ties go to the earlier route', `${has('createMatcher')} const match = mod.createMatcher([{ id: 'one', path: '/:a' }, { id: 'two', path: '/:b' }]); assert.equal(match('/x').id, 'one');`),
      t('malformed escape gives null', `${has('createMatcher')} const match = mod.createMatcher([{ id: 'tag', path: '/tags/:tag' }, { id: 'nf', path: '/*' }]); assert.equal(match('/tags/%E0%A4%A'), null);`),
      t('does not reorder the input', `${has('createMatcher')} const routes = [{ id: 'nf', path: '/*' }, { id: 'home', path: '/' }]; mod.createMatcher(routes)('/'); assert.deepStrictEqual(routes.map((r) => r.id), ['nf', 'home']);`),
    ],
    hints: ['Build a flat list of candidates `{ id, pattern, score, order }`: one per expansion, where `order` is the route\'s index.', 'Sort candidates by `score` descending, then by `order` ascending. Do this once, outside `match`.', 'In `match`, loop over the candidates, call `matchPattern` inside `try/catch`, and return on the first non-null result.'],
    explanation: 'Compiling the table once is what real routers do: expansion and ranking happen at start-up, and each navigation is a short loop. Ranking expansions (not routes) matters, because `/:lang/docs` (13) and `/docs` (10) belong to the same route but compete with other routes at different strengths.',
    skills: ['closures', 'higher-order-functions'],
  }),
]);

export default module_(M, 'Route Matching', [patterns, ranking]);
