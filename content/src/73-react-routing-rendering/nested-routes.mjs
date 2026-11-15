import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';
import { t, ref, S, has, realThing, MATCH_PATTERN_SRC, SCORE_SRC } from './_local.mjs';

const M = 'nested-routes';

const TREE_DOC = `~~~js
const routes = [
  { id: 'root', path: '/', children: [
    { id: 'home', index: true },
    { id: 'teams', path: 'teams', children: [
      { id: 'team-list', index: true },
      { id: 'team', path: ':teamId', children: [
        { id: 'overview', index: true },
        { id: 'members', path: 'members' },
        { id: 'team-404', path: '*' },
      ] },
    ] },
    { id: 'not-found', path: '*' },
  ] },
];
~~~`;

const TREE = `[{ id: 'root', path: '/', children: [{ id: 'home', index: true }, { id: 'teams', path: 'teams', children: [{ id: 'team-list', index: true }, { id: 'team', path: ':teamId', children: [{ id: 'overview', index: true }, { id: 'members', path: 'members' }, { id: 'team-404', path: '*' }] }] }, { id: 'not-found', path: '*' }] }]`;

const FLATTEN_SOLUTION = `export function flattenRoutes(routes, parentPath = '/', parentIds = []) {
  const out = [];
  for (const route of routes) {
    const path = '/' + (parentPath + '/' + (route.path ?? '')).split('/').filter(Boolean).join('/');
    const ids = [...parentIds, route.id];
    if (route.children && route.children.length) out.push(...flattenRoutes(route.children, path, ids));
    else out.push({ path, ids });
  }
  return out;
}`;

// ---------- Lesson 1: route trees, outlets, index routes ----------

const trees = lesson('route-trees', 'Route Trees, Outlets and Index Routes', `
## A URL selects a chain, not a page

Real screens are nested: an app shell, inside it a team area with its own tabs, inside that the members list. A flat route table would repeat the shell and the team header in every route. A **route tree** states the nesting once:

${TREE_DOC}

Child paths are **relative** to their parent, so \`members\` under \`:teamId\` under \`teams\` is the full path \`/teams/:teamId/members\`. Matching \`/teams/7/members\` does not return one route. It returns a **chain** from the root to a leaf: \`root → teams → team → members\`. Each route in the chain renders its own piece of UI and leaves a hole, the **outlet**, where the next route in the chain goes.

Two special kinds of child:

- An **index route** (\`index: true\`, no path) is what fills the parent's outlet when the URL stops at the parent: \`/teams\` is \`root → teams → team-list\`.
- A **pathless layout route** (children but no \`path\`) adds a layout without adding a URL segment.

In this course's simplified model only **leaf** routes produce matches, so a parent is always reached through one of its children. Real routers also let a parent match alone, with an empty outlet.

### Worked example: flatten, rank, match

~~~js
flattenRoutes(routes);
// [ { path: '/',                       ids: ['root', 'home'] },
//   { path: '/teams',                  ids: ['root', 'teams', 'team-list'] },
//   { path: '/teams/:teamId',          ids: ['root', 'teams', 'team', 'overview'] },
//   { path: '/teams/:teamId/members',  ids: ['root', 'teams', 'team', 'members'] },
//   { path: '/teams/:teamId/*',        ids: ['root', 'teams', 'team', 'team-404'] },
//   { path: '/*',                      ids: ['root', 'not-found'] } ]
~~~

Line by line: every leaf becomes one **branch** with its full path and the ids from root to leaf. An index route contributes no segment, so the branch for \`home\` has the same path as its parent. After flattening, the tree is an ordinary list of patterns, and the ranking and matching from the previous module finish the job. The matched branch's \`ids\` are the chain.

### Outlets are function composition

If each route's view is a function \`(outlet) => markup\`, the page is the views of the chain composed from the inside out: \`root(teams(team(members(''))))\`. \`reduceRight\` over the chain does exactly that.

${realThing('React Router: `children` in the route config, `<Outlet />` in a parent\'s element, `index: true`, and pathless layout routes. Next.js App Router: nested folders, where `layout` files wrap a `children` prop (the outlet) and `page` files are the leaves; a route group folder such as `(marketing)` is the pathless layout.')}

### Common mistakes

- Writing child paths as absolute (\`/members\`) and joining them naively into \`/teams/:teamId//members\`.
- Giving the "list" child \`path: ''\` in one place and \`index: true\` in another, and expecting two different URLs.
- Rendering the chain outside-in, so a parent has nothing to put in its outlet yet.
- Assuming each URL maps to one component. It maps to a chain.
`, [
  quiz({
    slug: 'quiz-outlet',
    prompt: 'In a nested route tree, what is a parent route\'s **outlet**?',
    options: ['The place where the matched child renders', 'The list of every child route it declares', 'The URL segment that the parent route owns', 'The data returned by the parent loader'],
    answer: 0,
    hints: ['Think of a hole in the parent\'s layout.'],
    explanation: 'A parent renders its own UI (shell, header, tabs) plus one hole. Whichever child is next in the matched chain renders into that hole. That is how one layout serves many child pages.',
  }),
  flashcard({
    slug: 'card-index-route',
    front: 'What is an **index route**, and which URL does it answer?',
    back: 'A child with `index: true` and no path. It renders in the parent\'s outlet when the URL is exactly the parent\'s path, for example the team list at `/teams`.',
    explanation: 'Without an index route, the parent\'s own URL would show the layout with an empty outlet. The index route is the parent\'s default child.',
  }),
  fnEx({
    slug: 'join-paths',
    title: 'Join a parent and a child path',
    difficulty: 1,
    prompt: 'Export `joinPaths(parent, child)`. `parent` is a full path such as `"/teams/:teamId"`; `child` is a relative path, or `null`/`undefined` for index and pathless routes. Return the full path: one leading `/`, single `/` between segments, no trailing slash (except the root `"/"` itself).',
    fn: 'joinPaths',
    starter: S('joinPaths(parent, child)'),
    solution: "export function joinPaths(parent, child) {\n  const segs = (parent + '/' + (child ?? '')).split('/').filter(Boolean);\n  return '/' + segs.join('/');\n}",
    cases: [
      { args: ['/', 'teams'], expect: '/teams' },
      { args: ['/teams', ':teamId'], expect: '/teams/:teamId' },
      { args: ['/teams/:teamId', undefined], expect: '/teams/:teamId' },
      { args: ['/', undefined], expect: '/' },
      { args: ['/teams/', '/members/'], expect: '/teams/members' },
      { args: ['/', '*'], expect: '/*' },
    ].map((c) => ({ ...c, args: c.args.map((a) => (a === undefined ? null : a)) })),
    hints: ['Concatenate with a `/` in between, then normalise through "split, drop empties, join".', 'Use `child ?? ""` so `undefined` and `null` both mean "no segment".'],
    explanation: 'Normalising through a segment list removes doubled and trailing slashes in one step, whatever the inputs looked like. Index and pathless routes pass no child path (the tests pass `null`), so the result is just the parent path.',
  }),
  fnEx({
    slug: 'flatten-routes',
    title: 'Flatten a tree into branches',
    prompt: `Export \`flattenRoutes(routes, parentPath = '/', parentIds = [])\`. Each route is \`{ id, path?, index?, children? }\`. Return one branch \`{ path, ids }\` per **leaf** route (a route without children), in tree order:

- \`path\` is the full path: the parent path joined with the route's own relative \`path\` (index and pathless routes add nothing).
- \`ids\` lists the route ids from the root down to the leaf.

Tests use the tree from the lesson.`,
    fn: 'flattenRoutes',
    starter: S("flattenRoutes(routes, parentPath = '/', parentIds = [])"),
    solution: FLATTEN_SOLUTION,
    cases: [
      { args: [[{ id: 'home', path: '/' }, { id: 'about', path: 'about' }]], expect: [{ path: '/', ids: ['home'] }, { path: '/about', ids: ['about'] }] },
      { args: [[{ id: 'root', path: '/', children: [{ id: 'home', index: true }, { id: 'teams', path: 'teams', children: [{ id: 'team-list', index: true }, { id: 'team', path: ':teamId', children: [{ id: 'overview', index: true }, { id: 'members', path: 'members' }, { id: 'team-404', path: '*' }] }] }, { id: 'not-found', path: '*' }] }]], expect: [
        { path: '/', ids: ['root', 'home'] },
        { path: '/teams', ids: ['root', 'teams', 'team-list'] },
        { path: '/teams/:teamId', ids: ['root', 'teams', 'team', 'overview'] },
        { path: '/teams/:teamId/members', ids: ['root', 'teams', 'team', 'members'] },
        { path: '/teams/:teamId/*', ids: ['root', 'teams', 'team', 'team-404'] },
        { path: '/*', ids: ['root', 'not-found'] },
      ] },
      { args: [[{ id: 'shell', children: [{ id: 'login', path: 'login' }, { id: 'signup', path: '/signup/' }] }]], expect: [{ path: '/login', ids: ['shell', 'login'] }, { path: '/signup', ids: ['shell', 'signup'] }] },
      { args: [[]], expect: [] },
    ],
    hints: ['Recurse: for a route with children, pass its full path and its id chain down.', 'Compute the full path the same way for every route (join, split, drop empties), whether or not it has a `path`.', 'Only push `{ path, ids }` when the route has no children.'],
    explanation: 'Flattening turns nesting into data the matcher already understands: a list of full patterns. Each branch remembers its chain of ids, so one successful pattern match yields every layout that must render. A pathless layout (the `shell` case) adds an id to the chain but nothing to the path.',
    skills: ['recursion', 'data-transformation'],
    reviewOf: ref(M, 'route-trees', 'match-routes'),
  }),
  stepsEx({
    slug: 'steps-chain',
    title: 'Worked example: which chain renders?',
    prompt: 'Use the lesson\'s route tree. Predict the chain for each URL.',
    steps: [
      { text: 'The URL is `/teams`. The branches whose pattern could match are `/teams` (ids `root, teams, team-list`) and the catch-all `/*`.', question: 'Which chain renders?', options: ['root → teams → team-list', 'root → teams → team → overview', 'root → not-found', 'teams → team-list'], answer: 0 },
      { text: '`/teams` (score 10) outranks `/*` (score −2). The chain is `root → teams → team-list`: the index route fills the `teams` outlet. Now the URL is `/teams/7/billing`.', question: 'Which branches match `/teams/7/billing`?', options: ['Only the catch-all pattern `/*`', '`/teams/:teamId/*` and `/*`', '`/teams/:teamId` and `/*`', 'None of them'], answer: 1 },
      { text: 'There is no `billing` child, but two splat branches match: `/teams/:teamId/*` (score 11) and `/*` (score −2).', question: 'Where does the "not found" message appear?', options: ['Inside the team layout', 'Replacing the whole app shell', 'Inside the teams list', 'Nowhere: the page is blank'], answer: 0 },
      { text: 'The more specific splat wins, so the chain is `root → teams → team → team-404`. The user still sees the app shell **and** the team header with its tabs, with a "no such page in this team" message in the team outlet. A catch-all per level keeps as much working navigation on screen as possible.' },
    ],
    hints: ['Flatten first, then rank.'],
    explanation: 'A chain is chosen by ranking flattened branches. Splat children at several levels give "not found" pages that are scoped to the deepest layout that still makes sense.',
  }),
  codeEx({
    slug: 'match-routes',
    title: 'Challenge: matchRoutes over a tree',
    difficulty: 3,
    prompt: `Export \`matchRoutes(routes, pathname)\`. Return the matched chain as an array \`[{ id, params }, ...]\` from root to leaf, or \`null\` when no branch matches.

- Flatten the tree into leaf branches (\`{ path, ids }\`), as in the previous exercise. Write that helper again here; each exercise is its own module.
- Rank the branches by \`scorePattern(path)\`, highest first, ties in tree order.
- The first branch whose path matches gives the chain. **Every** match in the chain carries the same full \`params\` object.

The starter gives you \`matchPattern\` and \`scorePattern\`.`,
    starter: `${MATCH_PATTERN_SRC}
${SCORE_SRC}
export function matchRoutes(routes, pathname) {
  // your code here
}
`,
    solution: `${MATCH_PATTERN_SRC}
${SCORE_SRC}
function flattenRoutes(routes, parentPath = '/', parentIds = []) {
  const out = [];
  for (const route of routes) {
    const path = '/' + (parentPath + '/' + (route.path ?? '')).split('/').filter(Boolean).join('/');
    const ids = [...parentIds, route.id];
    if (route.children && route.children.length) out.push(...flattenRoutes(route.children, path, ids));
    else out.push({ path, ids });
  }
  return out;
}

export function matchRoutes(routes, pathname) {
  const branches = flattenRoutes(routes).sort((a, b) => scorePattern(b.path) - scorePattern(a.path));
  for (const branch of branches) {
    const params = matchPattern(branch.path, pathname);
    if (params) return branch.ids.map((id) => ({ id, params }));
  }
  return null;
}
`,
    tests: [
      t('index routes', `${has('matchRoutes')} const routes = ${TREE}; assert.deepStrictEqual(mod.matchRoutes(routes, '/').map((m) => m.id), ['root', 'home']); assert.deepStrictEqual(mod.matchRoutes(routes, '/teams').map((m) => m.id), ['root', 'teams', 'team-list']);`),
      t('nested params are shared by the chain', `${has('matchRoutes')} const routes = ${TREE}; assert.deepStrictEqual(mod.matchRoutes(routes, '/teams/7/members'), [{ id: 'root', params: { teamId: '7' } }, { id: 'teams', params: { teamId: '7' } }, { id: 'team', params: { teamId: '7' } }, { id: 'members', params: { teamId: '7' } }]);`),
      t('index under a param', `${has('matchRoutes')} const routes = ${TREE}; assert.deepStrictEqual(mod.matchRoutes(routes, '/teams/7').map((m) => m.id), ['root', 'teams', 'team', 'overview']);`),
      t('scoped not-found beats the global one', `${has('matchRoutes')} const routes = ${TREE}; assert.deepStrictEqual(mod.matchRoutes(routes, '/teams/7/billing').map((m) => m.id), ['root', 'teams', 'team', 'team-404']); assert.deepStrictEqual(mod.matchRoutes(routes, '/pricing').map((m) => m.id), ['root', 'not-found']); assert.equal(mod.matchRoutes(routes, '/pricing')[1].params['*'], 'pricing');`),
      t('ranking ignores declaration order', `${has('matchRoutes')} const routes = [{ id: 'nf', path: '*' }, { id: 'users', path: 'users', children: [{ id: 'user', path: ':id' }, { id: 'new', path: 'new' }] }]; assert.deepStrictEqual(mod.matchRoutes(routes, '/users/new').map((m) => m.id), ['users', 'new']); assert.deepStrictEqual(mod.matchRoutes(routes, '/users/3').map((m) => m.id), ['users', 'user']);`),
      t('a param outranks a splat', `${has('matchRoutes')} const routes = [{ id: 'nf', path: '*' }, { id: 'item', path: ':id' }]; assert.deepStrictEqual(mod.matchRoutes(routes, '/x'), [{ id: 'item', params: { id: 'x' } }]); assert.deepStrictEqual(mod.matchRoutes(routes, '/x/y').map((m) => m.id), ['nf']);`),
      t('no match is null', `${has('matchRoutes')} assert.equal(mod.matchRoutes([{ id: 'home', path: '/' }], '/x'), null); assert.equal(mod.matchRoutes([], '/'), null);`),
      t('pathless layout joins the chain', `${has('matchRoutes')} const routes = [{ id: 'auth-layout', children: [{ id: 'login', path: 'login' }] }]; assert.deepStrictEqual(mod.matchRoutes(routes, '/login').map((m) => m.id), ['auth-layout', 'login']);`),
    ],
    hints: ['Three steps: flatten to `{ path, ids }` branches, sort them by score, then find the first branch that matches.', '`flattenRoutes` returns a fresh array, so sorting it in place does not touch the caller\'s tree.', 'Map the winning branch\'s `ids` to `{ id, params }`, using the one params object `matchPattern` returned.'],
    explanation: 'Nested matching is flat matching in disguise. Flattening produces full patterns, ranking picks the most specific, and the winning branch\'s id chain says which layouts render. Sharing one params object along the chain means a parent layout can read `teamId` even though the segment appears below it in the tree.',
    skills: ['recursion'],
  }),
  outputEx({
    slug: 'output-compose',
    title: 'Composing outlets',
    prompt: 'Each view takes the markup for its outlet. What does this print?',
    code: code`
      const views = {
        root: (outlet) => '<App>' + outlet + '</App>',
        teams: (outlet) => '<Teams>' + outlet + '</Teams>',
        list: () => '<List/>',
      };
      const chain = ['root', 'teams', 'list'];
      const page = chain.reduceRight((outlet, id) => views[id](outlet), '');
      console.log(page);
    `,
    hints: ['`reduceRight` starts with the last id.', 'The innermost view is rendered first and handed to its parent.'],
    explanation: '`reduceRight` starts at the leaf with an empty outlet: `list` renders `<List/>`, which becomes the outlet of `teams`, whose result becomes the outlet of `root`. Rendering inside-out means every parent already has its child\'s markup when it runs.',
    skills: ['higher-order-functions'],
  }),
  codeEx({
    slug: 'compose-outlets',
    title: 'Render a chain through its outlets',
    prompt: `Export \`composeOutlets(matches, views)\`. \`matches\` is a chain \`[{ id, params }, ...]\` from root to leaf. \`views[id]\` is a function \`(outlet, params) => string\`. Render the chain from the inside out: the leaf gets \`''\` as its outlet, and every parent gets its child's markup. Return the root's markup. An empty chain returns \`''\`.`,
    starter: S('composeOutlets(matches, views)'),
    solution: "export function composeOutlets(matches, views) {\n  return matches.reduceRight((outlet, match) => views[match.id](outlet, match.params), '');\n}",
    tests: [
      t('composes inside-out', `${has('composeOutlets')} const views = { root: (o) => '<App>' + o + '</App>', team: (o, p) => '<Team id=' + p.teamId + '>' + o + '</Team>', members: () => '<Members/>' }; const p = { teamId: '7' }; assert.equal(mod.composeOutlets([{ id: 'root', params: p }, { id: 'team', params: p }, { id: 'members', params: p }], views), '<App><Team id=7><Members/></Team></App>');`),
      t('leaf receives an empty outlet', `${has('composeOutlets')} const seen = []; const views = { root: (o) => { seen.push(['root', o]); return 'R(' + o + ')'; }, leaf: (o) => { seen.push(['leaf', o]); return 'L'; } }; assert.equal(mod.composeOutlets([{ id: 'root', params: {} }, { id: 'leaf', params: {} }], views), 'R(L)'); assert.deepStrictEqual(seen, [['leaf', ''], ['root', 'L']]);`),
      t('single route and empty chain', `${has('composeOutlets')} assert.equal(mod.composeOutlets([{ id: 'a', params: {} }], { a: (o) => '[' + o + ']' }), '[]'); assert.equal(mod.composeOutlets([], {}), '');`),
    ],
    hints: ['The leaf must render first, so walk the chain from the end.', '`reduceRight` with an initial outlet of `\'\'` does it in one expression.'],
    explanation: 'The accumulator is "the markup for the outlet so far". Starting at the leaf with an empty string and moving up, each view wraps what its descendants produced. The same shape appears in real routers: a parent element renders, and its outlet renders the next match.',
    skills: ['higher-order-functions', 'react-rendering'],
  }),
  parsonsEx({
    slug: 'parsons-flatten',
    title: 'Arrange flattenRoutes',
    prompt: 'Arrange the body of `flattenRoutes(routes, parentPath, parentIds)`.',
    lines: [
      'const out = [];',
      'for (const route of routes) {',
      '  const [path, ids] = [joinPaths(parentPath, route.path), [...parentIds, route.id]];',
      '  if (route.children?.length) out.push(...flattenRoutes(route.children, path, ids));',
      '  else out.push({ path, ids });',
      '}',
      'return out;',
    ],
    distractors: ['  const [path, ids] = [joinPaths(parentPath, route.path), [route.id, ...parentIds]];'],
    hints: ['The chain is root-first.', 'Both branches of the `if` need `path` and `ids`.'],
    explanation: 'Each route extends the parent\'s path and id chain, then either recurses (it has children) or records a leaf branch. The distractor would build the chain leaf-first, which reverses the render order.',
    skills: ['recursion'],
  }),
  spotEx({
    slug: 'spot-absolute-child',
    title: 'No team page ever matches',
    prompt: 'With this helper, the branch for the `members` route (relative path `members` under `/teams/:teamId`) comes out as `/members`, so `/teams/7/members` is "not found". Click the faulty line.',
    code: code`
      function fullPath(parentPath, route) {
        if (route.index) return parentPath;
        const child = '/' + route.path;
        const segs = child.split('/').filter(Boolean);
        return '/' + segs.join('/');
      }
    `,
    bugLines: [3],
    hints: ['Which input is never used on the non-index path?'],
    explanation: 'Line 3 builds the child path from the route alone and drops `parentPath`, so every nested route is treated as top-level. It must start from the parent: `parentPath + "/" + route.path`.',
  }),
  fillEx({
    slug: 'fill-route-config',
    title: 'Complete the route tree',
    prompt: 'Fill in the route config so that `/projects` shows the list inside the projects layout and `/projects/42` shows one project, whose component reads `params.projectId`.',
    template: "{ id: 'projects', path: 'projects', ___: [\n  { id: 'project-list', ___: true },\n  { id: 'project', path: '___' },\n] }",
    blanks: [['children'], ['index'], [':projectId']],
    hints: ['Which key holds nested routes?', 'The list is the default child of the layout.'],
    explanation: 'Nested routes live under `children`. The list is an index route, so it answers the parent\'s own URL, and the detail route adds one relative param segment. The name after the colon is the key the component will read from `params`, so here it has to be `:projectId`.',
  }),
  quiz({
    slug: 'quiz-pathless',
    prompt: 'A route has `children` but no `path` and no `index`. What does it add?',
    options: ['A layout with no URL segment', 'A URL segment that renders no UI', 'A redirect to its first child route', 'A catch-all for unknown child paths'],
    answer: 0,
    hints: ['No path means it contributes nothing to the URL.'],
    explanation: 'A pathless layout route groups children under shared UI (for example a centred card around `/login` and `/signup`) without changing their URLs. It appears in the matched chain but not in the path.',
  }),
]);

// ---------- Lesson 2: persistent layouts and boundaries ----------

const RENDER_BOUNDARIES_SOLUTION = `export function renderWithBoundaries(ids, views) {
  let outlet = '';
  let pending = null;
  for (let i = ids.length - 1; i >= 0; i--) {
    const view = views[ids[i]];
    if (!pending) {
      try {
        outlet = view.render(outlet);
        continue;
      } catch (error) {
        pending = { error };
      }
    }
    if (view.errorView) {
      outlet = view.errorView(pending.error);
      pending = null;
    }
  }
  if (pending) throw pending.error;
  return outlet;
}`;

const layouts = lesson('layouts-boundaries', 'Persistent Layouts, Not-Found and Error Boundaries', `
## What a navigation changes

Navigating from \`/teams/7/members\` to \`/teams/7/settings\` changes one link of the chain. The app shell and the team layout are in both chains, so they should **stay mounted**: the sidebar keeps its scroll position, the team header does not flash, and their data does not need to be thrown away. Only the leaf is swapped. This is the main practical payoff of nested routes.

To decide what happens to each route, compare the old and new chains from the root down. Each match carries the part of the URL it has matched so far (its \`pathname\`):

~~~js
const prev = [{ id: 'root', pathname: '/' }, { id: 'team', pathname: '/teams/7' }, { id: 'members', pathname: '/teams/7/members' }];
const next = [{ id: 'root', pathname: '/' }, { id: 'team', pathname: '/teams/8' }, { id: 'members', pathname: '/teams/8/members' }];
~~~

### Worked example: diffing two chains

Walk both arrays by index:

1. Index 0: same id, same pathname → \`root\` is **kept**. Nothing to do.
2. Index 1: same id, different pathname → \`team\` is **changed**. Same route, new params: its data must be loaded again.
3. Index 2: same id, different pathname → \`members\` is **changed** too.

If the ids differ at some index, the old routes from there down have **left** and the new ones have **entered**. Whether a *changed* route's component state is reset is where frameworks differ, so check the one you use; that its data must be reloaded is the same everywhere.

### Failure is scoped too

A route can declare an **error boundary**: UI to show when that route (or anything below it) throws while loading or rendering. The error goes to the **nearest boundary at or above** the failing route, and that boundary's error UI replaces that route's subtree. Everything above keeps rendering. A broken members list should not take down the team header and the app shell.

"Not found" works the same way. A splat child at each level gives a scoped 404 page, as the previous lesson showed. One more point: for a server-rendered page the HTTP status must also be \`404\`. A "not found" screen served with \`200\` is a **soft 404**: crawlers and monitoring treat it as a healthy page.

${realThing('React Router: a route\'s `errorElement` / `ErrorBoundary`, read with `useRouteError`, and a `*` route for not-found. Next.js App Router: `error` files (an error boundary per segment), `not-found` files with the `notFound()` function, and `loading` files for the pending state. In both, layouts above the changed segment persist across navigations.')}

### Common mistakes

- Comparing only route ids, so \`/teams/7 → /teams/8\` looks like "nothing changed" and stale data stays on screen.
- One global error boundary: any failing widget blanks the whole app.
- Putting the boundary's error UI *inside* the failing route's own layout. The boundary replaces the route's element, so its error UI is rendered by the parent's outlet.
- Returning status 200 for a server-rendered "not found" page.
`, [
  quiz({
    slug: 'quiz-stays-mounted',
    prompt: 'The chain for `/teams/7/members` is `root → team → members`. The user clicks a link to `/teams/7/settings` (`root → team → settings`). Which routes stay mounted?',
    options: ['`root` and `team`', 'Only `root`', 'None: the page is rebuilt', 'All three'],
    answer: 0,
    hints: ['Compare the two chains from the root down.'],
    explanation: 'The chains share `root` and `team` with the same params, so those layouts persist with their state. Only the leaf changes: `members` leaves and `settings` enters.',
  }),
  pureFnEx({
    slug: 'diff-matches',
    title: 'Diff two chains',
    prompt: `Export \`diffMatches(prev, next)\`. Both are chains \`[{ id, pathname }, ...]\` from root to leaf. Return \`{ kept, changed, entered, left }\`, each an array of route ids:

- Walk both chains by index while the ids are equal. Same \`pathname\` → \`kept\`; different \`pathname\` → \`changed\`.
- From the first index where the ids differ (or one chain ends): the remaining \`prev\` ids are \`left\`, the remaining \`next\` ids are \`entered\`.
- A deeper route's pathname includes its parent's, so routes below a \`changed\` route come out \`changed\` too.

Do not modify the inputs.`,
    fn: 'diffMatches',
    starter: S('diffMatches(prev, next)'),
    solution: `export function diffMatches(prev, next) {
  const result = { kept: [], changed: [], entered: [], left: [] };
  let i = 0;
  while (i < prev.length && i < next.length && prev[i].id === next[i].id) {
    (prev[i].pathname === next[i].pathname ? result.kept : result.changed).push(next[i].id);
    i++;
  }
  result.left = prev.slice(i).map((m) => m.id);
  result.entered = next.slice(i).map((m) => m.id);
  return result;
}`,
    cases: [
      { args: [[{ id: 'root', pathname: '/' }, { id: 'team', pathname: '/teams/7' }, { id: 'members', pathname: '/teams/7/members' }], [{ id: 'root', pathname: '/' }, { id: 'team', pathname: '/teams/7' }, { id: 'settings', pathname: '/teams/7/settings' }]], expect: { kept: ['root', 'team'], changed: [], entered: ['settings'], left: ['members'] } },
      { args: [[{ id: 'root', pathname: '/' }, { id: 'team', pathname: '/teams/7' }, { id: 'members', pathname: '/teams/7/members' }], [{ id: 'root', pathname: '/' }, { id: 'team', pathname: '/teams/8' }, { id: 'members', pathname: '/teams/8/members' }]], expect: { kept: ['root'], changed: ['team', 'members'], entered: [], left: [] } },
      { args: [[], [{ id: 'root', pathname: '/' }, { id: 'home', pathname: '/' }]], expect: { kept: [], changed: [], entered: ['root', 'home'], left: [] } },
      { args: [[{ id: 'root', pathname: '/' }, { id: 'home', pathname: '/' }], [{ id: 'root', pathname: '/' }, { id: 'team', pathname: '/teams/7' }, { id: 'overview', pathname: '/teams/7' }]], expect: { kept: ['root'], changed: [], entered: ['team', 'overview'], left: ['home'] } },
      { args: [[{ id: 'root', pathname: '/' }, { id: 'a', pathname: '/a' }, { id: 'x', pathname: '/a/x' }], [{ id: 'root', pathname: '/' }, { id: 'b', pathname: '/b' }, { id: 'x', pathname: '/b/x' }]], expect: { kept: ['root'], changed: [], entered: ['b', 'x'], left: ['a', 'x'] } },
      { args: [[{ id: 'root', pathname: '/' }, { id: 'home', pathname: '/' }], [{ id: 'root', pathname: '/' }, { id: 'home', pathname: '/' }]], expect: { kept: ['root', 'home'], changed: [], entered: [], left: [] } },
    ],
    hints: ['Use one index that advances while both chains have a route there and the ids are equal.', 'Inside that loop, the pathname comparison decides between `kept` and `changed`.', 'After the loop, `slice(i)` of each chain gives `left` and `entered`. A route with the same id **below** a differing id is a fresh mount, not a kept one.'],
    explanation: 'The chains are compared as prefixes: a route is only "the same" if everything above it is the same route too. That is why the `x` route under `/a` and the `x` route under `/b` count as leaving and entering. Pathname, not id, separates "kept" from "changed", which is what makes `/teams/7 → /teams/8` reload the team data.',
    skills: ['data-transformation', 'react-rendering'],
  }),
  outputEx({
    slug: 'output-common-prefix',
    title: 'How much of the chain survives?',
    prompt: 'What does this print?',
    code: code`
      const prev = ['root', 'teams', 'team', 'members'];
      const next = ['root', 'teams', 'team-list'];
      let i = 0;
      while (i < prev.length && i < next.length && prev[i] === next[i]) i++;
      console.log(i, prev.slice(i).join('+'), next.slice(i).join('+'));
    `,
    hints: ['Count how many leading ids are equal.'],
    explanation: 'The first two ids match, so `i` stops at 2. Everything in the old chain from index 2 (`team`, `members`) unmounts, and `team-list` mounts in the `teams` outlet. The shell and the teams layout are untouched.',
  }),
  spotEx({
    slug: 'spot-id-only-diff',
    title: 'Team 8 shows team 7\'s members',
    prompt: 'After navigating from `/teams/7/members` to `/teams/8/members`, the page still shows team 7. The router only reloads the routes this function returns, and for that navigation it returns `[]`. Click the faulty line.',
    code: code`
      function routesToReload(prev, next) {
        const reload = [];
        for (let i = 0; i < next.length; i++) {
          const same = prev[i] && prev[i].id === next[i].id;
          if (!same) reload.push(next[i].id);
        }
        return reload;
      }
    `,
    bugLines: [4],
    hints: ['The ids are equal at every index for this navigation.', 'What else identifies "the same route at the same URL"?'],
    explanation: 'Line 4 treats a route as unchanged when only the id matches. The same route with different params is a different resource: the comparison must include the matched `pathname` (or the params).',
  }),
  flashcard({
    slug: 'card-boundary-per-level',
    front: 'Why give several levels of a route tree their own error boundary instead of using one at the root?',
    back: 'An error is handled by the nearest boundary at or above the failing route, and only that subtree is replaced. With boundaries at several levels, a failing leaf leaves the parent layouts (navigation, headers) working.',
    explanation: 'A single root boundary turns every local failure into a full-page error. Scoped boundaries keep the user oriented and able to navigate away.',
    skills: ['error-handling'],
  }),
  fnEx({
    slug: 'nearest-boundary',
    title: 'Find the boundary that handles an error',
    prompt: `Export \`nearestBoundary(matches, failedId)\`. \`matches\` is the chain \`[{ id, hasBoundary }, ...]\` from root to leaf, and the route \`failedId\` threw. Return the id of the nearest route **at or above** the failing one whose \`hasBoundary\` is true. Return \`null\` when there is none, or when \`failedId\` is not in the chain.`,
    fn: 'nearestBoundary',
    starter: S('nearestBoundary(matches, failedId)'),
    solution: `export function nearestBoundary(matches, failedId) {
  const at = matches.findIndex((m) => m.id === failedId);
  for (let i = at; i >= 0; i--) {
    if (matches[i].hasBoundary) return matches[i].id;
  }
  return null;
}`,
    cases: [
      { args: [[{ id: 'root', hasBoundary: true }, { id: 'team', hasBoundary: true }, { id: 'members', hasBoundary: false }], 'members'], expect: 'team' },
      { args: [[{ id: 'root', hasBoundary: true }, { id: 'team', hasBoundary: true }, { id: 'members', hasBoundary: true }], 'members'], expect: 'members' },
      { args: [[{ id: 'root', hasBoundary: true }, { id: 'team', hasBoundary: false }, { id: 'members', hasBoundary: true }], 'team'], expect: 'root' },
      { args: [[{ id: 'root', hasBoundary: false }, { id: 'team', hasBoundary: false }], 'team'], expect: null },
      { args: [[{ id: 'root', hasBoundary: true }], 'ghost'], expect: null },
      { args: [[{ id: 'root', hasBoundary: true }, { id: 'team', hasBoundary: false }, { id: 'members', hasBoundary: true }], 'root'], expect: 'root' },
    ],
    hints: ['Find the index of the failing route first.', 'Walk from that index **towards the root**. Boundaries below the failing route never see the error.'],
    explanation: 'Errors travel up the chain, never down. The search starts at the failing route itself (its own boundary counts) and moves to the root. A boundary on a child of the failing route is irrelevant, which the third case checks. `findIndex` returning −1 makes the loop body never run, so an unknown id gives `null`.',
    skills: ['error-handling'],
    reviewOf: ref(M, 'layouts-boundaries', 'render-with-boundaries'),
  }),
  stepsEx({
    slug: 'steps-error-bubbles',
    title: 'Worked example: a failing leaf',
    prompt: 'Chain: `root → team → members`. `root` and `team` have error boundaries, `members` does not. Rendering is inside-out.',
    steps: [
      { text: 'Rendering starts at the leaf. `members.render("")` throws `Error("members API down")`.', question: 'Which route handles the error?', options: ['`team`', '`root`', '`members`', 'No route'], answer: 0 },
      { text: '`members` has no boundary, so the error moves up one level to `team`, which has one. `team` shows its error UI **instead of** its normal element.', question: 'Is `team.render` (the normal team layout) called?', options: ['Yes, wrapped around the error UI', 'No, the error UI replaces it', 'Yes, with an empty outlet', 'Only after a retry click'], answer: 1 },
      { text: 'The boundary replaces the whole `team` element, so the team header is gone and the error UI sits in the **root** outlet.', question: 'What does `root` do?', options: ['Shows its own error UI as well', 'Renders normally around it', 'Unmounts and remounts', 'Rethrows the error'], answer: 1 },
      { text: 'The error is handled, so `root.render` runs with the team\'s error UI as its outlet. The app shell and global navigation still work. If the team header should survive a members failure as well, give the `members` route its own boundary.' },
    ],
    hints: ['The nearest boundary at or above the failing route wins.'],
    explanation: 'A boundary\'s error UI takes the place of that route\'s element, so it is displayed in the parent\'s outlet. Choosing which routes have boundaries is choosing how much UI survives each kind of failure.',
    skills: ['error-handling'],
  }),
  codeEx({
    slug: 'render-with-boundaries',
    title: 'Challenge: render a chain with error boundaries',
    difficulty: 3,
    prompt: `Export \`renderWithBoundaries(ids, views)\`. \`ids\` is the matched chain, root to leaf. \`views[id]\` is \`{ render(outlet), errorView?(error) }\`.

- Render inside-out: the leaf gets \`''\`, each parent gets its child's markup.
- If a route's \`render\` throws, the error goes to the nearest route **at or above** it that has an \`errorView\`. That route contributes \`errorView(error)\` **instead of** its normal render. Routes skipped on the way up are not rendered at all.
- Routes above the handling boundary render normally around the error markup.
- If no route handles the error, rethrow the original error.`,
    starter: S('renderWithBoundaries(ids, views)'),
    solution: RENDER_BOUNDARIES_SOLUTION,
    tests: [
      t('no error: plain composition', `${has('renderWithBoundaries')} const views = { root: { render: (o) => 'R(' + o + ')' }, team: { render: (o) => 'T(' + o + ')' }, leaf: { render: () => 'L' } }; assert.equal(mod.renderWithBoundaries(['root', 'team', 'leaf'], views), 'R(T(L))'); assert.equal(mod.renderWithBoundaries([], {}), '');`),
      t('leaf error is caught by the parent boundary, grandparent renders', `${has('renderWithBoundaries')} let teamRendered = false; const views = { root: { render: (o) => 'R(' + o + ')', errorView: () => 'ROOT-ERR' }, team: { render: (o) => { teamRendered = true; return 'T(' + o + ')'; }, errorView: (e) => 'TEAM-ERR[' + e.message + ']' }, leaf: { render: () => { throw new Error('boom'); } } }; assert.equal(mod.renderWithBoundaries(['root', 'team', 'leaf'], views), 'R(TEAM-ERR[boom])'); assert.equal(teamRendered, false, 'the boundary route shows errorView instead of render');`),
      t('a route can catch its own error', `${has('renderWithBoundaries')} const views = { root: { render: (o) => 'R(' + o + ')' }, leaf: { render: () => { throw new Error('x'); }, errorView: (e) => 'LEAF-ERR[' + e.message + ']' } }; assert.equal(mod.renderWithBoundaries(['root', 'leaf'], views), 'R(LEAF-ERR[x])');`),
      t('error skips routes without a boundary', `${has('renderWithBoundaries')} const calls = []; const views = { root: { render: (o) => 'R(' + o + ')', errorView: (e) => 'ROOT-ERR[' + e.message + ']' }, mid: { render: (o) => { calls.push('mid'); return 'M(' + o + ')'; } }, leaf: { render: () => { throw new Error('deep'); } } }; assert.equal(mod.renderWithBoundaries(['root', 'mid', 'leaf'], views), 'ROOT-ERR[deep]'); assert.deepStrictEqual(calls, []);`),
      t('a parent that throws discards its child markup', `${has('renderWithBoundaries')} const views = { root: { render: (o) => 'R(' + o + ')', errorView: () => 'ROOT-ERR' }, team: { render: () => { throw new Error('team'); }, errorView: (e) => 'TEAM-ERR[' + e.message + ']' }, leaf: { render: () => 'L' } }; assert.equal(mod.renderWithBoundaries(['root', 'team', 'leaf'], views), 'R(TEAM-ERR[team])');`),
      t('boundaries below the failure do not catch it', `${has('renderWithBoundaries')} const views = { root: { render: (o) => 'R(' + o + ')', errorView: () => 'ROOT-ERR' }, team: { render: () => { throw new Error('team'); } }, leaf: { render: () => 'L', errorView: () => 'LEAF-ERR' } }; assert.equal(mod.renderWithBoundaries(['root', 'team', 'leaf'], views), 'ROOT-ERR');`),
      t('unhandled errors are rethrown unchanged', `${has('renderWithBoundaries')} const err = new Error('nobody'); const views = { root: { render: (o) => 'R(' + o + ')' }, leaf: { render: () => { throw err; } } }; assert.throws(() => mod.renderWithBoundaries(['root', 'leaf'], views), (e) => e === err);`),
      t('a second failure above a handled one is handled too', `${has('renderWithBoundaries')} const views = { root: { render: () => { throw new Error('shell'); }, errorView: (e) => 'ROOT-ERR[' + e.message + ']' }, leaf: { render: () => { throw new Error('leaf'); }, errorView: () => 'LEAF-ERR' } }; assert.equal(mod.renderWithBoundaries(['root', 'leaf'], views), 'ROOT-ERR[shell]');`),
    ],
    hints: ['Loop from the last id to the first, keeping two variables: the current `outlet` markup and a "pending error" (or nothing).', 'With no pending error, try `render(outlet)`. In the `catch`, record the error as pending and fall through to the boundary check for the **same** route.', 'With a pending error: if the route has `errorView`, its output becomes the outlet and the error is cleared; otherwise skip the route. After the loop, rethrow if an error is still pending.'],
    explanation: 'The loop has two modes. In normal mode it composes outlets. When a render throws it switches to "bubbling" mode, in which routes are skipped until one has an `errorView`; that view\'s output becomes the outlet and normal mode resumes for the routes above. Holding the error in a wrapper object (rather than testing the error value itself) keeps the logic right even if something throws a falsy value.',
    skills: ['error-handling'],
  }),
  quiz({
    slug: 'quiz-soft-404',
    prompt: 'A server-rendered app shows a "Page not found" screen for `/prodcuts/9` but responds with HTTP status 200. What is the main problem?',
    options: ['Crawlers and monitors see a valid page', 'The browser refuses to render the response body', 'The back button stops working on that page', 'The route params are lost'],
    answer: 0,
    hints: ['Who reads the status code rather than the pixels?'],
    explanation: 'This is a soft 404. Search engines may index the error screen, caches may store it as a good response, and uptime checks see a healthy page. When the server renders a not-found route, it should send status 404 with it.',
    skills: ['http-semantics'],
  }),
  matchEx({
    slug: 'match-chain-diff',
    title: 'What happens to the team layout?',
    prompt: 'The chain is `root → team → leaf`. Match each navigation to what happens to the **team** route.',
    pairs: [
      ['`/teams/7/members` → `/teams/7/settings`', 'kept: stays mounted, no reload'],
      ['`/teams/7/members` → `/teams/8/members`', 'changed: same route, data reloads'],
      ['`/teams/7/members` → `/account`', 'left: unmounted'],
      ['`/account` → `/teams/7`', 'entered: mounted fresh'],
    ],
    hints: ['Compare id and matched pathname for the team route in both chains.'],
    explanation: 'Same id and same pathname means kept. Same id with a new pathname means the params changed, so its data is stale. If the team route is missing from one of the chains it has left or entered.',
  }),
  fillEx({
    slug: 'fill-boundary-walk',
    title: 'Walk towards the root',
    prompt: 'Complete the search for the handling boundary.',
    template: 'const at = matches.findIndex((m) => m.id === failedId);\nfor (let i = at; i >= ___; i___) {\n  if (matches[i].___) return matches[i].id;\n}\nreturn null;',
    blanks: [['0'], ['--'], ['hasBoundary']],
    hints: ['Index 0 is the root.', 'The loop moves up the chain.'],
    explanation: 'The search starts at the failing route and decrements towards index 0, the root. The first route with a boundary handles the error; if the loop finishes, nothing does.',
  }),
]);

export default module_(M, 'Nested Routes and Layouts', [trees, layouts]);
