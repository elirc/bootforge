import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

const recall = lesson('recall-deck', 'Recall Deck', `
## Studying with flashcards

Flashcards train **retrieval**: pulling an idea out of memory strengthens it far more than reading it again. Say your answer out loud, or write it down, *before* you flip the card. Then rate yourself honestly. "I sort of knew it" is a miss, and rating it as a hit only tells the scheduler to stop showing you a card you still need.

### Worked example

Front: *"A chain's parent loader checks the user's role. Why is the child loader not protected?"* Before flipping, give the whole answer: "Loaders of a matched chain start in parallel, so the child's loader is already running while the parent's check is in progress. Each loader, or a step in front of all of them, has to enforce access." If you only said "because loaders are async", you missed the part that changes how you write the code, so rate it low.

This deck covers the whole course: ranking, index routes and boundaries, loaders and revalidation, redirect-back, hydration, the serialisation boundary and server actions.

### Common mistakes

- Flipping first and then deciding that you knew it.
- Memorising the card's wording. Explain the idea with a different route or a different example instead.
- Skipping the cards that feel easy. Easy cards are quick, and they confirm the foundation the harder ones build on.
- Rating by recognition ("that looks right") instead of by what you actually produced.
`, [
  flashcard({ slug: 'card-lab-ranking', front: 'Three patterns match `/users/new`: `/users/:id`, `/users/new` and `/*`. Which one handles it in a ranked router, and why?', back: '`/users/new`. Ranking prefers the most specific pattern: static segments outrank params, and params outrank splats. Declaration order only breaks exact ties.', explanation: 'Ranking by specificity is what stops a catch-all or a param route from swallowing a more precise route declared after it.' }),
  flashcard({ slug: 'card-lab-chain', front: 'What does matching a URL against a nested route tree return, and what is an outlet?', back: 'A **chain** of routes from the root to a leaf, not a single route. Each route in the chain renders its own layout and an outlet: the hole where the next route of the chain is rendered.', explanation: 'One URL selects several routes at once, which is how layouts are shared and stay mounted across navigations.' }),
  flashcard({ slug: 'card-lab-revalidate', front: 'An action has finished without a redirect. What does the router do, and through which navigation states does it pass?', back: 'It revalidates: the loaders of the current chain run again so the screen shows post-write data. The state goes `submitting` (action running) → `loading` (loaders running) → `idle`.', explanation: 'Automatic revalidation replaces hand-written refetch calls, and the three states drive all pending UI.', skills: ['state-management'] }),
  flashcard({ slug: 'card-lab-return-to', front: 'How do you safely follow a `returnTo` param after login?', back: 'Resolve it against your own origin with `new URL(value, origin)`, accept it only if the resolved origin is yours (and it is not the login page), and navigate to the path rebuilt from the parsed URL, never to the raw string.', explanation: 'The value comes from the address bar, so it is attacker-controlled. Parsing lets the URL parser decide where it really points.', skills: ['injection-defense'] }),
  flashcard({ slug: 'card-lab-client-guard', front: 'What is a client-side route guard good for, and what is it not?', back: 'It is UX: it avoids dead-end links and sends people to login at the right moment. It is not security: it runs on the user\'s machine and is bypassed by calling the server directly. The server check is the security.', explanation: 'Every endpoint, loader and action that touches protected data must check the session and the role itself.', skills: ['authorization'] }),
  flashcard({ slug: 'card-lab-mismatch', front: 'What is a hydration mismatch, and what do all its causes have in common?', back: 'The client\'s first render produces a different tree than the server\'s HTML. Every cause is a render that read something the two environments do not share: the clock, randomness, `window`/`localStorage`, the default locale or time zone, or different data.', explanation: 'The fix is always to make the first render depend only on shared inputs and to apply browser-only details after mount.' }),
  flashcard({ slug: 'card-lab-boundary', front: 'Name the two rules about the server/client boundary that hold in every framework.', back: 'The code of an ordinary function or closure (and a class instance\'s prototype) cannot be serialised; a server action crosses only as a **reference** the client can call. And everything that does cross is visible to the user, so pass small explicit objects, never whole rows or secrets.', explanation: 'Wire formats differ in which rich types they keep and in whether a bad prop is dropped (this course\'s JSON model) or reported as an error (real frameworks). Neither sends executable code, and serialised data is always public.' }),
  flashcard({ slug: 'card-lab-action-steps', front: 'A server action is called like a function. What four steps must it still perform, in order?', back: 'Authenticate the caller from the session, validate the input, authorize the caller for this record, then write. The call is an HTTP request that anyone can send with any arguments.', explanation: 'The RPC syntax hides the network, not the attacker.', skills: ['authorization'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Studying with Parsons problems

A Parsons problem gives you the right lines in the wrong order. You practise the **structure** of a solution without fighting syntax. Before dragging anything, say the steps out loud: what has to happen first, and which line needs a value another line creates? Then find the line for each step. A distractor is a near-copy of a real line with one decisive difference, so read candidates character by character.

### Worked example

For \`diffMatches(prev, next)\` the steps are: start an index at 0 → advance while both chains have a route there with the same id, sorting each into kept or changed by pathname → everything left in \`prev\` has left → everything left in \`next\` has entered → return. The loop must come before the two \`slice\` lines because they depend on where the index stopped. A distractor might compare only ids; remember \`/teams/7 → /teams/8\` from the layouts lesson, where the id is equal and the data is stale.

### Common mistakes

- Ordering lines by how they look instead of by which value each line needs.
- Missing a distractor that differs from a real line by one token (\`pop\` for \`shift\`, \`every\` for \`some\`).
- Forgetting that an early \`return\` is part of the structure: a guard has to come before the code it guards.
- Solving by trial and error. If you cannot say why a line goes where it goes, you have not practised anything.
`, [
  parsonsEx({ slug: 'parsons-lab-pick-route', title: 'Rank, then match', prompt: 'Arrange `pickRoute(routes, path)` so the most specific matching route wins.', lines: [
    'function pickRoute(routes, path) {',
    '  const ranked = [...routes].sort((a, b) => scorePattern(b.path) - scorePattern(a.path));',
    '  for (const route of ranked) {',
    '    const params = matchPattern(route.path, path);',
    '    if (params) return { id: route.id, params };',
    '  }',
    '  return null;',
    '}',
  ], distractors: ['  const ranked = routes.sort((a, b) => scorePattern(b.path) - scorePattern(a.path));'], hints: ['`sort` reorders the array it is called on.'], explanation: 'Rank a copy, walk it, return the first match. The distractor sorts the caller\'s route table in place.', skills: ['immutability'] }),
  parsonsEx({ slug: 'parsons-lab-compose', title: 'Inside-out rendering', prompt: 'Arrange the loop that renders a matched chain through its outlets.', lines: [
    "let outlet = '';",
    'for (let i = matches.length - 1; i >= 0; i--) {',
    '  const view = views[matches[i].id];',
    '  outlet = view(outlet, matches[i].params);',
    '}',
    'return outlet;',
  ], distractors: ['for (let i = 0; i < matches.length; i++) {'], hints: ['Which route must render first so its parent has something for the outlet?'], explanation: 'The leaf renders first with an empty outlet, and each parent wraps the result. The distractor walks root-first, so the root would render before its child exists.' }),
  parsonsEx({ slug: 'parsons-lab-navigate', title: 'A race-safe navigation', prompt: 'Arrange `navigate(to)` so a superseded navigation never commits.', lines: [
    'async function navigate(to) {',
    '  const mine = ++token;',
    '  const data = await load(to);',
    '  if (mine !== token) return false;',
    '  commit(to, data);',
    '  return true;',
    '}',
  ], distractors: ['  if (mine === token) return false;'], hints: ['The check goes between the wait and the commit.'], explanation: 'Take a token, wait, then commit only if no newer navigation has taken a later token. The distractor inverts the check and would drop every fresh result.', skills: ['async-control-flow'] }),
  parsonsEx({ slug: 'parsons-lab-return-to', title: 'A safe return', prompt: 'Arrange `resolveReturnTo(search, origin)` (the login-loop check is left out).', lines: [
    'function resolveReturnTo(search, origin) {',
    "  const raw = new URLSearchParams(search).get('returnTo');",
    "  const url = new URL(raw ?? '/', origin);",
    '  const sameOrigin = url.origin === origin;',
    "  return sameOrigin ? url.pathname + url.search + url.hash : '/';",
    '}',
  ], distractors: ["  return sameOrigin ? raw : '/';"], hints: ['Each line uses the value the line before it created.'], explanation: 'Read the param, resolve it against your origin (a missing param resolves to `/`), compare origins, and return the rebuilt path. The distractor returns the raw string, which may be spelled in a way that a later consumer reads differently.', skills: ['injection-defense'] }),
  parsonsEx({ slug: 'parsons-lab-render', title: 'One tag, start to finish', prompt: 'Arrange `renderTag(node)`, which writes a non-void element: opening tag with attributes, children, closing tag.', lines: [
    'function renderTag(node) {',
    "  let html = '<' + node.type;",
    "  html += serverAttrs(node.props) + '>';",
    '  html += renderToHtml(node.children);',
    "  return html + '</' + node.type + '>';",
    '}',
  ], distractors: ["  html += JSON.stringify(node.props) + '>';"], hints: ['The string is built left to right, in the order it is read.'], explanation: 'The markup is appended in reading order: tag name, attributes and `>`, children, closing tag. The distractor dumps the props as JSON: unescaped, with unsafe names, and not attribute syntax at all.' }),
  parsonsEx({ slug: 'parsons-lab-revive', title: 'Strings back into dates', prompt: 'Arrange `reviveDates(row, fields)`: listed fields that arrived as ISO strings become `Date` objects, and `row` is not modified.', lines: [
    'function reviveDates(row, fields) {',
    '  const out = { ...row };',
    '  for (const field of fields) {',
    "    if (typeof out[field] === 'string') out[field] = new Date(out[field]);",
    '  }',
    '  return out;',
    '}',
  ], distractors: ['  const out = row;'], hints: ['The wire data may be cached and read elsewhere.'], explanation: 'Copy the row, convert only the listed fields that are strings, and return the copy. The distractor aliases the input, so the "copy" would change the cached wire data for every other reader.', skills: ['immutability'] }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Studying with completion problems

Each blank is **one decision**: a token, a method name, a state, a status code. Read the whole template before typing anything, and let the surrounding code tell you what the blank has to be. When several answers seem possible, the lines after the blank usually rule out all but one.

### Worked example

Template: \`return nav.type === 'POP' ? { kind: 'position', y: saved[nav.key] ___ 0 } : top;\`. The blank supplies a default for a history entry with no saved position. Two operators come to mind, \`||\` and \`??\`. The surrounding meaning decides: a saved position of \`0\` (the top of the page) is a real value, and \`||\` would treat it as missing. It makes no visible difference here, since the default is also 0, but the habit matters, so the answer the course uses is \`??\`.

### Common mistakes

- Filling a blank with what usually goes in that position instead of what this code needs.
- Ignoring the code after the blank, which often contains the only clue.
- Typing a whole expression when the blank is a single token.
- Not checking your finished line by reading it back as a sentence: "if the origin is **not** mine, return the fallback".
`, [
  fillEx({ slug: 'fill-lab-score', title: 'Specificity', prompt: 'Complete the scoring of one pattern segment (static 10, param 3, splat −2).', template: "if (seg === '___') score -= 2;\nelse if (seg.startsWith('___')) score += 3;\nelse score += ___;", blanks: [['*'], [':'], ['10']], hints: ['Splat, param, static.'], explanation: 'A splat lowers the score, a param adds a little and a static segment adds the most, so static beats dynamic beats splat.' }),
  fillEx({ slug: 'fill-lab-diff', title: 'Kept or changed?', prompt: 'Complete the loop that classifies routes shared by two chains.', template: 'while (i < prev.length && i < next.length && prev[i].___ === next[i].id) {\n  const same = prev[i].___ === next[i].pathname;\n  (same ? kept : ___).push(next[i].id);\n  i++;\n}', blanks: [['id'], ['pathname'], ['changed']], hints: ['The id says "same route"; something else says "same URL".'], explanation: 'Equal ids keep the walk going; the matched pathname decides between kept (same params) and changed (same route, new params, stale data).' }),
  fillEx({ slug: 'fill-lab-parallel', title: 'No waterfall', prompt: 'Complete the parallel loader run.', template: 'const pending = active.___((m) => loaders[m.id](m.params));\nconst values = await Promise.___(pending);', blanks: [['map'], ['all']], hints: ['Start everything, then wait for everything.'], explanation: '`map` calls every loader immediately, so all requests are in flight; `Promise.all` waits for them and keeps the input order.', skills: ['async-control-flow'] }),
  fillEx({ slug: 'fill-lab-nav-states', title: 'Navigation states', mode: 'text', prompt: 'Fill in the navigation state for each moment.', template: 'An action is running: ___\nLoaders are re-running after the action: ___\nNothing is in flight: ___', blanks: [['submitting'], ['loading'], ['idle']], hints: ['There are exactly three states.'], explanation: 'A submission passes through `submitting` and `loading` before returning to `idle`. A plain link navigation uses only `loading`.', skills: ['state-management'] }),
  fillEx({ slug: 'fill-lab-guard-codes', title: 'Who gets which status?', mode: 'text', prompt: 'Fill in the HTTP status a server endpoint should answer with.', template: 'No session: ___\nSigned in, but lacks the role: ___\nSigned in, record belongs to another tenant (do not reveal it exists): ___', blanks: [['401'], ['403'], ['404']], hints: ['Unknown identity, known identity without permission, and hiding existence.'], explanation: '401 means "authenticate first", 403 means "you may not", and 404 is used when even confirming that the record exists would leak information.', skills: ['http-semantics', 'authorization'] }),
  fillEx({ slug: 'fill-lab-embed', title: 'Script-safe JSON', prompt: 'Complete the function that embeds loader data in a `<script>` element.', template: "function embedState(data) {\n  return JSON.___(data).replace(/___/g, '\\\\u003c');\n}", blanks: [['stringify'], ['<']], hints: ['Which character lets a string end the script element?'], explanation: 'After stringifying, every `<` is replaced by its JSON escape, so the text `</script>` can never appear inside the embedded data.', skills: ['injection-defense'] }),
  fillEx({ slug: 'fill-lab-env', title: 'Public by prefix', prompt: 'Complete the filter that decides which environment variables client code may read.', template: "const exposed = Object.fromEntries(\n  Object.entries(env).filter(([key]) => key.___('PUBLIC_')),\n);", blanks: [['startsWith']], hints: ['`NOT_PUBLIC_KEY` must stay private.'], explanation: 'Only keys that begin with the public prefix are exposed. `includes` would also expose keys that merely contain the text.' }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Studying with spot-the-bug

Each item gives a **symptom** and a short piece of code. Do not scan for lines that merely look suspicious. Take the input from the symptom and **trace it** through the code, line by line, until a value is wrong. Click the line where the fault is *caused*, which is not always the line where it becomes visible.

### Worked example

Symptom: "after logging in from \`/invoices?status=overdue\`, the user lands on \`/invoices\` without the filter". Input: \`location = { pathname: '/invoices', search: '?status=overdue' }\`. Trace the guard: \`target = location.pathname\` gives \`/invoices\`. The filter is already gone here, two lines before the redirect is built. The encoding line and the return line are correct. The faulty line is the one that builds \`target\` from the pathname alone.

### Common mistakes

- Clicking the line where the wrong value is returned or displayed, instead of the line that produced it.
- Finding a different, real-looking issue and stopping, without checking that it explains the symptom.
- Reasoning about what the code "probably does" instead of running the symptom's actual input through it.
- Ignoring which machine the code runs on. In this course many bugs are "this ran in the browser" or "this was sent to the browser".
`, [
  spotEx({ slug: 'spot-lab-splat-one', title: 'Deep files are "not found"', prompt: '`/files/reports/2026/q1.pdf` should match `/files/*` with `params["*"] === "reports/2026/q1.pdf"`, but the matcher returns `null`. `/files/readme` works. Click the faulty line.', code: code`
    function matchPattern(pattern, path) {
      const pat = pattern.split('/').filter(Boolean);
      const segs = path.split('/').filter(Boolean);
      const params = {};
      for (let i = 0; i < pat.length; i++) {
        if (pat[i] === '*') params['*'] = segs[i] ?? '';
        else if (pat[i].startsWith(':')) params[pat[i].slice(1)] = segs[i];
        else if (pat[i] !== segs[i]) return null;
      }
      return segs.length === pat.length ? params : null;
    }
  `, bugLines: [6], hints: ['How many segments does the splat take here?', 'What does the last line do when the path is longer than the pattern?'], explanation: 'Line 6 captures a single segment and lets the loop finish, so the final length check rejects any path with more segments. A splat must take **all** remaining segments (`segs.slice(i).join("/")`) and return at once.' }),
  spotEx({ slug: 'spot-lab-root-first', title: 'Every page is an empty shell', prompt: 'For the chain `root → teams → list`, the page comes out as just `<List/>`: the app shell and the teams layout are missing. Each view is `(outlet) => markup`, and the list view ignores its outlet. Click the faulty line.', code: code`
    function composeOutlets(matches, views) {
      let page = '';
      for (const match of matches) {
        page = views[match.id](page);
      }
      return page;
    }
  `, bugLines: [3], hints: ['Which view runs first, and what outlet does it get?', 'The chain is listed root-first.'], explanation: 'Line 3 walks the chain root-first. The root renders around an empty outlet, its markup is then handed to its own child as an outlet, and the leaf, which ignores its outlet, has the last word. The loop must run from the leaf to the root, as `reduceRight` does.', skills: ['debugging', 'react-rendering'] }),
  spotEx({ slug: 'spot-lab-stale-commit', title: 'URL says B, screen shows A', prompt: 'The user clicks Team A and then quickly Team B. A\'s data arrives last, and the page shows Team A under Team B\'s URL. Click the faulty line.', code: code`
    let token = 0;
    async function navigate(to) {
      const mine = ++token;
      const data = await load(to);
      if (mine > token) return;
      commit(to, data);
    }
  `, bugLines: [5], hints: ['For the first click, `mine` is 1 and `token` has become 2.', 'Can `mine` ever be greater than `token`?'], explanation: 'On line 5 the condition `mine > token` is never true, because the counter only grows. A stale navigation has `mine < token`, so the check must be `mine !== token`.', skills: ['debugging', 'async-control-flow'] }),
  spotEx({ slug: 'spot-lab-prefix-check', title: 'Login forwards to another site', prompt: 'A link with `returnTo=//evil.example/login` sends users to `evil.example` after they log in. Click the faulty line.', code: code`
    function afterLogin(search) {
      const raw = new URLSearchParams(search).get('returnTo');
      if (!raw) return '/';
      if (!raw.startsWith('/')) return '/';
      return raw;
    }
  `, bugLines: [4], hints: ['What does a URL starting with two slashes mean to a browser?'], explanation: 'Line 4 accepts anything that begins with a slash, including the protocol-relative form `//host`. Resolve the value against your own origin and compare origins (or, at the least, reject `//` and backslashes) before following it.', skills: ['debugging', 'injection-defense'] }),
  spotEx({ slug: 'spot-lab-relative-time', title: '"5 minutes ago" warns on every load', prompt: 'A comment timestamp renders "5 minutes ago" on the server and "6 minutes ago" in the browser for users on slow connections, with a hydration warning. `now` is a function that returns the current time in ms. Click the faulty line.', code: code`
    function CommentTime({ postedAtMs, now }) {
      const minutes = Math.floor((now() - postedAtMs) / 60000);
      const label = minutes + ' minutes ago';
      return h('time', { className: 'ago' }, label);
    }
  `, bugLines: [2], hints: ['Which value is different when the same component runs a little later?'], explanation: 'Line 2 reads the clock during render, so the server and the client compute different labels. Render from a "now" both sides share (a timestamp in the loader data), or render the absolute time first and switch to the relative label after mount.', skills: ['debugging', 'react-rendering'] }),
  spotEx({ slug: 'spot-lab-callback-prop', title: 'The Save button does nothing', prompt: 'A server component passes `onSave` to a client component. In this course\'s JSON wire model, clicking Save does nothing and logs "onSave is not a function" (a real framework would reject the prop with an error). Click the faulty line.', code: code`
    async function ProfilePage({ params }) {
      const profile = await loadProfile(params.id);
      const view = { id: profile.id, name: profile.name };
      return h(ProfileForm, { profile: view, onSave: (name) => saveProfile(profile.id, name) });
    }
  `, bugLines: [4], hints: ['What happens to a function when props are serialised?'], explanation: 'Line 4 puts an ordinary function into props that cross the boundary; it is dropped during serialisation. The handler must be defined in the client component and call a server action (which crosses as a reference), with the action doing its own session and ownership checks.' }),
  spotEx({ slug: 'spot-lab-action-authz', title: 'Members can change anyone\'s role', prompt: 'A member sends a hand-written request to this server action and makes themselves an admin. Click the line that lacks the necessary check.', code: code`
    async function setRole(input, ctx, db) {
      if (!ctx.user) return { ok: false, status: 401 };
      if (!['member', 'admin'].includes(input.role)) return { ok: false, status: 400 };
      await db.users.update({ id: input.userId }, { role: input.role });
      return { ok: true };
    }
  `, bugLines: [4], hints: ['The caller is authenticated and the input is valid. What is still unknown?'], explanation: 'The action authenticates and validates, then writes on line 4 without asking whether this caller may change roles. It needs an authorization check before the write: the caller\'s own role from the session (and that the target user is in the caller\'s organisation).', skills: ['debugging', 'authorization'] }),
]);

const matching = lesson('matching', 'Matching', `
## Studying with matching

Matching builds the **map** of a topic: which name belongs to which idea, which symptom to which cause, which tool to which job. Cover the right-hand column, say what you expect for each left-hand item, and only then look for it. Use elimination as a check on your answer, not as the way to find it.

### Worked example

Left: \`"use client"\`. Before looking at the options, say what it is: "the directive that marks the server-to-client boundary; the file and its imports go to the browser". Then find the option that says that. If two options seem to fit, such as "runs only on the server" and "marks the boundary into the browser bundle", the difference is the lesson: the first describes a server action (\`"use server"\`), the second the directive you were asked about.

This lesson maps the course's vocabulary to itself and to the real APIs named in the "real thing this maps to" callouts. Those callouts name concepts only; the exercises in this course are simplified models.

### Common mistakes

- Matching by a shared keyword instead of by meaning.
- Filling the easy pairs and guessing the remainder by elimination, then counting the guesses as knowledge.
- Treating API names as trivia. A job posting that says "loaders and actions" is describing the mechanisms of module 3.
- Not being able to explain, for a pair you got right, why the nearest wrong option is wrong.
`, [
  matchEx({ slug: 'match-lab-route-kinds', title: 'Kinds of route', prompt: 'Match each kind of route to its job.', pairs: [
    ['index route', "fills the parent's outlet at the parent's own URL"],
    ['pathless layout route', 'adds shared UI without a URL segment'],
    ['splat child route', 'a "not found" page scoped to its parent'],
    ['param route', 'one screen for many records'],
  ], hints: ['Which one has no path at all, and which has children but no path?'], explanation: 'Index and pathless routes add no segment; a splat catches whatever no sibling matched; a param route captures a value from the URL.' }),
  matchEx({ slug: 'match-lab-real-router', title: 'Mechanism to React Router name', prompt: 'Match each mechanism from this course to the React Router API that it models.', pairs: [
    ['the hole where the child route renders', '<Outlet />'],
    ['a function that returns a route\'s data', 'loader'],
    ['a function that handles a form submission', 'action'],
    ['idle / submitting / loading', 'useNavigation'],
    ['UI for a route that threw', 'errorElement'],
    ['values captured from the path', 'useParams'],
  ], hints: ['Reads are loaders; writes are actions.'], explanation: 'These six names cover most of what a "React Router experience" requirement means. The course builds a simplified model of each.' }),
  matchEx({ slug: 'match-lab-real-next', title: 'Mechanism to Next.js App Router name', prompt: 'Match each mechanism to its Next.js App Router counterpart.', pairs: [
    ['a `:id` param segment', 'a [id] folder'],
    ['a trailing splat', 'a [...slug] folder'],
    ['a persistent layout with an outlet', 'a layout file with children'],
    ['a per-segment error boundary', 'an error file'],
    ['the boundary into the browser bundle', '"use client"'],
    ['a function callable from the client that runs on the server', '"use server"'],
  ], hints: ['The file system is the route tree.'], explanation: 'The App Router expresses the route tree as folders and special files, and the server/client boundary as directives. The underlying mechanisms are the ones from this course.' }),
  matchEx({ slug: 'match-lab-data-cycle', title: 'The data cycle in three libraries', prompt: 'Match each API to its role in the read → write → refresh cycle.', pairs: [
    ['`queryKey`', 'identifies cached data in TanStack Query'],
    ['`invalidateQueries`', 'marks cached queries stale after a write'],
    ['`revalidatePath`', 'refreshes server-rendered data in Next.js'],
    ['`shouldRevalidate`', 'tunes which loaders re-run in React Router'],
    ['`useMutation`', 'performs a write in TanStack Query'],
  ], hints: ['Three of them are about refreshing after a write.'], explanation: 'Each library has a name for "this data is now stale, fetch it again". The cache behind TanStack Query is modelled in Client State & Data Fetching.' }),
  matchEx({ slug: 'match-lab-symptoms', title: 'Symptom to cause', prompt: 'Match each symptom to its most likely cause.', pairs: [
    ['the "New" form opens as a detail page', 'first-match routing instead of ranking'],
    ['the whole app blanks when one widget fails', 'a single error boundary at the root'],
    ['a list is stale after a form submit', 'no revalidation after the action'],
    ['a hydration warning on a timestamp', 'the clock read during render'],
    ['a secret key in a public JS file', 'a client module imports server code'],
    ['every click waits for chunk, then data', 'data fetched inside the lazy component'],
  ], hints: ['Each symptom belongs to a different module of the course.'], explanation: 'One symptom per module: ranking, boundaries, revalidation, hydration, the bundle boundary and delivery waterfalls.' }),
  matchEx({ slug: 'match-lab-escape-context', title: 'The right escape for the context', prompt: 'Match each place a value is written to the encoding it needs.', pairs: [
    ['text between HTML tags', 'HTML entities such as &lt;'],
    ['a value in a path segment', 'encodeURIComponent'],
    ['a key and value in a query string', 'URLSearchParams'],
    ['JSON inside a script element', 'replace < with \\u003c'],
  ], hints: ['The escape depends on what will parse the text next.'], explanation: 'Escaping is always for a specific parser: the HTML parser, the URL parser, or the HTML parser reading a script element that contains JSON.', skills: ['injection-defense'] }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Studying with worked examples

A worked example shows an expert solving a problem one step at a time. Reading one feels productive and teaches little. What teaches is **predicting**: at each checkpoint, commit to an answer before you reveal the next step. When the step differs from your prediction, stop and find the exact fact you were missing.

### Worked example

Problem: "the chain is \`root → team → members\`; \`members\` throws while rendering; \`root\` and \`team\` have error boundaries". Checkpoint: *which route handles the error?* Commit: "\`team\`, the nearest boundary at or above the failing route". Next checkpoint: *what does the user still see?* If you predicted "the app shell and the team header", the reveal corrects you: the boundary's error UI **replaces** the team route's element, so only the shell survives. The missing fact is that a boundary route shows its error UI instead of its normal element. That one fact is worth more than the ten steps you predicted correctly.

The examples below combine mechanisms from several modules, as real debugging does.

### Common mistakes

- Revealing the next step without committing to a prediction first.
- Treating a wrong prediction as a failure rather than as the most useful moment of the exercise.
- Following each step but never asking why the steps come in this order.
- Stopping at the final answer without restating the method in one sentence.
`, [
  stepsEx({ slug: 'steps-lab-full-navigation', title: 'One click, end to end', prompt: 'A signed-in user on `/teams/7/members` clicks a link to `/teams/8/members`. The chain for both URLs is `root → team → members`.', steps: [
    { text: 'The router matches the new URL and compares the two chains by id and matched pathname.', question: 'Which routes are "changed" (same route, new params)?', options: ['`team` and `members`', 'Only `members`', 'All three routes', 'None of them'], answer: 0 },
    { text: '`root` is kept: same id, same pathname `/`. `team` and `members` have new pathnames. On a plain navigation only new or changed routes load.', question: 'Which loaders run, and how?', options: ['`team`, then `members`', '`team` and `members` in parallel', 'All three in parallel', 'Only `members`'], answer: 1 },
    { text: 'Both loaders start at once. While they run, the navigation state is `loading` and the old page stays visible.', question: 'The user now clicks "Team 9" before the loaders finish. What happens to team 8\'s results?', options: ['They are committed first', 'They are discarded', 'They are merged into team 9', 'They become the error state'], answer: 1 },
    { text: 'The newer navigation supersedes the older one: its results are discarded (and its requests aborted). When team 9\'s loaders finish, the state returns to `idle`, the location becomes `/teams/9/members`, the root layout has stayed mounted the whole time, and focus moves to the new page\'s heading.' },
  ], hints: ['Diff the chains, then load only what changed.'], explanation: 'A navigation is: match, diff, load the changed routes in parallel, guard against races, commit. Each step was one exercise in modules 1–3.', skills: ['async-control-flow'] }),
  stepsEx({ slug: 'steps-lab-ranked-tree', title: 'Which chain wins?', prompt: 'A tree has, under `root`: `docs` with children `:page` and `*`; and a top-level `*`. Scores: static 10, param 3, splat −2. The URL is `/docs/api/auth`.', steps: [
    { text: 'Flattening gives the branches `/docs/:page`, `/docs/*` and `/*`.', question: 'Does `/docs/:page` match `/docs/api/auth`?', options: ['Yes, with `page: "api"`', 'No: too many segments', 'Yes, with `page: "api/auth"`', 'No: `docs` is static'], answer: 1 },
    { text: 'A param takes exactly one segment, so the three-segment path does not match the two-segment pattern. Two splat branches remain.', question: 'What do `/docs/*` and `/*` score?', options: ['8 and −2', '13 and 3', '10 and 0', '8 and 8'], answer: 0 },
    { text: '`/docs/*` scores 10 − 2 = 8 and `/*` scores −2.', question: 'What is the matched chain?', options: ['root → not-found', 'root → docs → docs-splat', 'root → docs', 'root → docs → page'], answer: 1 },
    { text: 'The higher score wins, so the chain is `root → docs → (the docs splat)` with `params["*"] === "api/auth"`. The docs layout stays on screen, and the splat child can show either a nested docs page or a docs-scoped "not found".' },
  ], hints: ['Rule out by segment count first, then score.'], explanation: 'Flatten, discard the patterns that cannot match, and rank the rest. A scoped splat keeps the surrounding layout for unknown child paths.' }),
  stepsEx({ slug: 'steps-lab-guarded-ssr', title: 'A protected page, server-rendered', prompt: 'An anonymous visitor requests `/admin/payroll?year=2026` from a server-rendered app. The `admin` route accepts the role `admin`.', steps: [
    { text: 'The server matches the chain `root → admin → payroll` and decides access for the whole chain before running any loader.', question: 'What is the decision?', options: ['`forbidden`', '`login`', '`allow`', '`not found`'], answer: 1 },
    { text: 'There is a role requirement and no user, so the visitor must log in. Nobody is forbidden before we know who they are.', question: 'How many loaders of the chain have run?', options: ['All three', 'Only `root`', 'None', '`root` and `admin`'], answer: 2 },
    { text: 'None: the decision came first, so the payroll loader never touched the database. The server answers with a redirect.', question: 'Where to?', options: ['`/login`', '`/login?returnTo=%2Fadmin%2Fpayroll%3Fyear%3D2026`', '`/`', '`/admin`'], answer: 1 },
    { text: 'The redirect carries the encoded path **and** search, so after login the visitor returns to the 2026 view. On that second request the server checks the role again; if the user is not an admin, it answers 403 and still runs no payroll loader. No HTML and no embedded data for the protected page were ever produced for someone not allowed to see it.' },
  ], hints: ['Decide access first, load second.'], explanation: 'On the server, the guard is real protection: nothing protected is loaded or serialised before the access decision. Redirect-back preserves the full URL.', skills: ['authorization'] }),
  stepsEx({ slug: 'steps-lab-ssr-to-hydration', title: 'From loader data to an interactive page', prompt: 'The server renders a product page from loader data `{ name: "Mug", note: "</script>", addedAt: "2026-02-01T09:00:00Z" }`.', steps: [
    { text: 'The server renders the element tree to HTML and embeds the loader data in a `<script>` element for the client.', question: 'How is the `note` value written inside the embedded JSON?', options: ['`</script>`', '`\\u003c/script>`', '`&lt;/script&gt;`', 'It is removed'], answer: 1 },
    { text: 'In embedded JSON every `<` becomes `\\u003c`, so the script element cannot be closed early. (In the visible HTML the same text is written with entities.) The browser shows the page and loads the JavaScript.', question: 'What does the client use for its first render?', options: ['A fresh fetch of the product', 'The embedded data', 'An empty placeholder', 'The DOM\'s text content'], answer: 1 },
    { text: 'It hydrates from the embedded data, so the first client render has the same inputs as the server render. The component shows `addedAt`.', question: 'Which rendering of `addedAt` is safe for the first render?', options: ['`new Date(addedAt).toLocaleString()`', 'The ISO string itself', '"3 days ago" from the current time', 'A random placeholder id'], answer: 1 },
    { text: 'The ISO string is identical on both sides. The default-locale format and a relative time both depend on the machine or the moment and would mismatch. After hydration, the page attaches its handlers and may re-render the date in the user\'s local format.' },
  ], hints: ['Same inputs on both sides give the same tree.'], explanation: 'SSR hands the client three things: markup, the data it was rendered from (safely embedded), and the expectation that the first client render reproduces the markup. Hydration then adds behaviour.', skills: ['react-rendering'] }),
  stepsEx({ slug: 'steps-lab-action-review', title: 'Hardening a server action', prompt: 'A client component calls the server action `addMember({ teamId, email, role })`. The form only offers the roles "member" and "viewer".', steps: [
    { text: 'The call is an HTTP request. Start with the first of the four steps.', question: 'Where does the action learn who is calling?', options: ['From `input.userId`', 'From the session', 'From the form\'s hidden field', 'From the `teamId`'], answer: 1 },
    { text: 'Identity comes from the session; without one the answer is 401. Next, the input is validated.', question: 'A hand-written request sends `role: "owner"`. What should validation do?', options: ['Accept it: the type is a string', 'Reject it with 400', 'Change it to "member" silently', 'Ask the client to confirm'], answer: 1 },
    { text: 'The role must be one of the allowed values. That the form never offers "owner" is irrelevant: the request did not come from the form. Third step: authorization.', question: 'What must be checked about `teamId`?', options: ['That it is a string', 'That the caller may manage that team', 'That the team has members', 'That it is in the URL'], answer: 1 },
    { text: 'The caller must have the right to add members to **that** team (a lookup using the session\'s user, not anything in the input). Only then is the member written, and the router revalidates the team\'s loaders so the list shows the new row. The result returned to the client contains only what the UI needs.' },
  ], hints: ['Authenticate, validate, authorize, write.'], explanation: 'Every assumption the UI enforces (allowed roles, visible teams) has to be enforced again in the action, because the action can be called without the UI.', skills: ['authorization', 'crud-validation'] }),
  stepsEx({ slug: 'steps-lab-first-load', title: 'Budgeting a first visit', prompt: 'Manifest: shared 90 KB; route chunks `root` 12, `team` 30, `members` 18, `settings` 45, `reports` 140. A user\'s first visit is `/teams/7/members`.', steps: [
    { text: 'The matched chain is `root → team → members`.', question: 'How much JavaScript does the first visit download?', options: ['150 KB', '335 KB', '60 KB', '90 KB'], answer: 0 },
    { text: 'Shared 90 + 12 + 30 + 18 = 150 KB. The `settings` and `reports` chunks are not loaded. The user then opens the Settings tab (`root → team → settings`).', question: 'How much more is downloaded?', options: ['177 KB', '45 KB', '87 KB', '0 KB'], answer: 1 },
    { text: 'Only the `settings` chunk: everything else in the chain is already loaded. Now the team proposes moving the 140 KB charting code from `reports` into the shared chunk "so it is cached early".', question: 'What happens to the first visit above?', options: ['It stays at 150 KB', 'It grows to 290 KB', 'It shrinks to 10 KB', 'It grows to 195 KB'], answer: 1 },
    { text: 'Shared code is paid for by **every** first visit: 230 + 60 = 290 KB, almost double, for users who may never open Reports. Code belongs in the shared chunk when most routes use it; otherwise it stays with its route and is preloaded when the user is likely to go there (for example on link hover).' },
  ], hints: ['Add the shared chunk and one chain.'], explanation: 'Route-based splitting makes cost follow usage. The question for every piece of code is which routes need it, because that decides which visits pay for it.' }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
