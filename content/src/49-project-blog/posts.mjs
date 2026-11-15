import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, stepsEx, code } from '../_lib.mjs';
import { t, ref, S, has, DB, P, BLOG, USABLE, SLUGIFY, UNIQUE_SLUG, TRANSITIONS, POSTS_DOC } from './_blog.mjs';

const M = 'posts';

// ---------- Lesson 1: the post model & slugs ----------

const postModel = lesson('post-model', 'The Post Model & Slugs', `
## What you are building

Over this course you build the core of a **blog and content management system (CMS)**: posts that move through a draft and review workflow, readable URLs, a small and safe markdown renderer, tags and search, threaded comments with a moderation queue, roles for authors, editors and admins, and RSS and sitemap generation. Each lesson adds a layer to the one before. Database exercises run **real SQLite** (\`node:sqlite\`, in memory). Everything else is plain JavaScript with no server or network.

It starts with the post:

\`\`\`js
{ id: 7, authorId: 1, title: 'Hello, World!', slug: 'hello-world',
  bodyMd: 'My **first** post.', status: 'draft' }
\`\`\`

### Slugs

A **slug** is the readable part of a URL: \`/posts/hello-world\`. It is derived from the title once, then **stored**. If you recomputed it from the title on every request, fixing a typo in a published title would silently break every link to that post.

### Worked example: slugify

\`\`\`js
function slugify(title) {
  const s = String(title)
    .normalize('NFD').replace(/[\\u0300-\\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s.slice(0, 60).replace(/-+$/, '') || 'untitled';
}
\`\`\`

Walk \`'Café & Crêpes!'\` through it. \`normalize('NFD')\` splits \`é\` into \`e\` plus a combining accent, and the next \`replace\` deletes the accents: \`'Cafe & Crepes!'\`. Lowercasing gives \`'cafe & crepes!'\`. The \`&\` becomes the word "and". Every run of characters that is not a letter or digit becomes one dash: \`'cafe-and-crepes-'\`. Trimming dashes from both ends gives \`'cafe-and-crepes'\`. The last line caps the length at 60 without leaving a dangling dash, and falls back to \`'untitled'\` for titles like \`'!!!'\`.

### Unique slugs

Two posts called "Weekly Notes" cannot share \`/posts/weekly-notes\`. The second one becomes \`weekly-notes-2\`, the third \`weekly-notes-3\`. The database backs this with a \`UNIQUE\` constraint.

### Common mistakes

- Regenerating the slug whenever the title changes, even after the post is public. Old links break.
- Forgetting to strip accents, so \`Café\` becomes \`caf\`.
- Trimming dashes **before** replacing punctuation, which leaves \`hello-world-\`.
- Using \`||\` instead of \`??\` for an optional body, which is harmless here but wrong for numbers like 0.
`, [
  quiz({
    slug: 'quiz-stored-slug',
    prompt: 'Why does the CMS store the slug in the database instead of recomputing it from the title on every request?',
    options: [
      'So that editing a published title does not change the URL and break existing links',
      'Because SQLite cannot run string functions',
      'Because slugs must be shorter than titles, and SQLite enforces that limit on every insert',
      'So the slug can contain uppercase letters',
    ],
    answer: 0,
    hints: ['Think about a reader who bookmarked the post last week.'],
    explanation: 'A URL is a promise to everyone who linked to it. Storing the slug decouples it from later title edits, so a typo fix does not create a 404.',
  }),
  outputEx({
    slug: 'output-strip-accents',
    prompt: 'Predict exactly what this prints.',
    code: code`
      const title = 'Café Déjà Vu';
      console.log(title.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
      const plain = title.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '');
      console.log(plain);
      console.log(plain.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
    `,
    hints: ['Without normalization, accented letters are not in `a-z`.'],
    explanation: 'Without NFD normalization each accented letter counts as "not a-z" and turns into a dash, mangling the words. NFD splits each accented letter into a base letter plus a combining mark, and deleting the marks leaves plain ASCII.',
  }),
  stepsEx({
    slug: 'worked-slugify',
    title: 'Slugify a title',
    prompt: 'Goal: turn a post title into a URL slug. Follow `slugify` one transformation at a time.',
    steps: [
      { text: 'Input: `"  Tips & Tricks: Node.js!  "`. First strip accents (none here) and lowercase.',
        question: 'What does the `&` step produce from `"  tips & tricks: node.js!  "`?', options: ['`"  tips  and  tricks: node.js!  "`', '`"  tips-tricks: node.js!  "`', '`"  tips tricks: node.js!  "`'], answer: 0 },
      { text: 'The `&` became `" and "` (with its own spaces). Next, `replace(/[^a-z0-9]+/g, "-")` turns every run of non-alphanumerics into one dash.',
        question: 'What is the string now?', options: ['`"-tips-and-tricks-node-js-"`', '`"tips-and-tricks-node.js"`', '`"--tips--and--tricks--node-js--"`'], answer: 0 },
      { text: 'Runs collapse to one dash, including the leading and trailing spaces and the `: ` and `!`. Last, trim dashes from both ends and cap the length at 60.',
        question: 'What is the final slug?', options: ['`"tips-and-tricks-node-js"`', '`"-tips-and-tricks-node-js-"`', '`"tips-and-tricks-nodejs"`'], answer: 0 },
      { text: 'Result: `"tips-and-tricks-node-js"`. The dot in `Node.js` became a dash because it is not a letter or digit. The order matters: replacing first and trimming last is what removes the dangling dashes.' },
    ],
    hints: ['Apply one replace per step.'],
    explanation: 'Each step does one job: canonicalize letters, translate `&`, collapse separators, then tidy the ends. Doing the trim last guarantees no leading or trailing dash survives.',
  }),
  fnEx({
    slug: 'slugify',
    title: 'Slugify a title',
    prompt: 'Export `slugify(title)`. Strip accents (`normalize("NFD")` then remove `\\u0300-\\u036f`), lowercase, turn `&` into ` and `, replace each run of characters other than `a-z0-9` with one `-`, and trim dashes from both ends. Cap the result at 60 characters without a trailing dash. If nothing is left, return `"untitled"`.',
    fn: 'slugify',
    starter: S('slugify(title)'),
    solution: SLUGIFY,
    cases: [
      { args: ['Hello, World!'], expect: 'hello-world' },
      { args: ['Café Déjà Vu'], expect: 'cafe-deja-vu' },
      { args: ['Tips & Tricks'], expect: 'tips-and-tricks' },
      { args: ['  --Already--Slugged--  '], expect: 'already-slugged' },
      { args: ['Node.js 22 Released'], expect: 'node-js-22-released' },
      { args: ['!!!'], expect: 'untitled' },
      { args: ['a'.repeat(59) + ' bc'], expect: 'a'.repeat(59) },
    ],
    hints: ['Trim the dashes after collapsing separators.', 'Slice to 60, then remove any trailing dash the cut left behind.'],
    explanation: 'Every rule is one chained call, in an order that matters. Cutting at 60 can land right after a dash, so the final replace removes it, and `|| "untitled"` gives punctuation-only titles a usable slug.',
    skills: ['regex-basics'],
  }),
  spotEx({
    slug: 'spot-slug-trim',
    title: 'The punctuation stays',
    prompt: '`slugify("Hello, World!")` should return `"hello-world"` but returns `"hello, world!"`. Click the faulty line.',
    code: code`
      function slugify(title) {
        const s = title.toLowerCase();
        const dashed = s.replace(/[^a-z0-9]+/g, '-');
        const trimmed = s.replace(/^-+|-+$/g, '');
        return trimmed || 'untitled';
      }`,
    bugLines: [4],
    hints: ['Which variable holds the dashed string?'],
    explanation: 'Line 4 trims `s`, the lowercased original, so the dashed version computed on line 3 is thrown away. It should trim `dashed`.',
    skills: ['debugging'],
  }),
  fnEx({
    slug: 'unique-slug',
    title: 'Make a slug unique',
    prompt: 'Export `uniqueSlug(base, taken)`. `taken` is an array of slugs already in use. Return `base` if it is free, otherwise the first free one of `base-2`, `base-3`, and so on.',
    fn: 'uniqueSlug',
    starter: S('uniqueSlug(base, taken)'),
    solution: UNIQUE_SLUG,
    cases: [
      { args: ['hello', []], expect: 'hello' },
      { args: ['hello', ['hello']], expect: 'hello-2' },
      { args: ['hello', ['hello', 'hello-2', 'hello-3']], expect: 'hello-4' },
      { args: ['hello', ['hello', 'hello-3']], expect: 'hello-2' },
      { args: ['notes', ['hello', 'notes-2']], expect: 'notes' },
    ],
    hints: ['A `Set` makes each lookup cheap.', 'Start counting at 2.'],
    explanation: 'The first copy keeps the plain slug and later copies get the smallest free suffix. A gap like a deleted `hello-2` gets reused, which is fine because that URL no longer points anywhere.',
  }),
  parsonsEx({
    slug: 'parsons-unique-slug',
    title: 'Unique slug loop',
    prompt: 'Arrange the lines into `uniqueSlug(base, taken)`.',
    lines: [
      'function uniqueSlug(base, taken) {',
      '  const used = new Set(taken);',
      '  if (!used.has(base)) return base;',
      '  let n = 2;',
      "  while (used.has(base + '-' + n)) n++;",
      "  return base + '-' + n;",
      '}',
    ],
    distractors: ['  let n = 1;'],
    hints: ['The plain slug is checked before any suffix.'],
    explanation: 'Build the set, return early when the base is free, then count up from 2 until a suffix is free. Starting at 1 would produce `hello-1`, which reads as if the original were number 0.',
  }),
  fnEx({
    slug: 'validate-post',
    title: 'Validate a new post',
    prompt: `Export \`validatePost(input)\` (include your \`slugify\` in the file). Return \`{ ok: true, value: { title, slug, bodyMd } }\` or \`{ ok: false, errors }\`:

- \`title\`: a string, trimmed, 1 to 200 characters, else \`'title must be 1-200 characters'\`.
- \`bodyMd\`: optional, defaults to \`''\`; if given it must be a string, else \`'body must be text'\`.
- \`slug\`: optional. If given it must match \`/^[a-z0-9]+(?:-[a-z0-9]+)*$/\` and be at most 60 characters, else \`'invalid slug'\`. If missing, derive it with \`slugify(title)\`.

Ignore any other fields.`,
    fn: 'validatePost',
    starter: S('validatePost(input)'),
    solution: `${SLUGIFY}

export function validatePost(input) {
  const errors = {};
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (title.length < 1 || title.length > 200) errors.title = 'title must be 1-200 characters';
  const bodyMd = input.bodyMd ?? '';
  if (typeof bodyMd !== 'string') errors.bodyMd = 'body must be text';
  let slug;
  if (input.slug !== undefined) {
    if (typeof input.slug !== 'string' || input.slug.length > 60 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.slug)) errors.slug = 'invalid slug';
    else slug = input.slug;
  } else if (!errors.title) slug = slugify(title);
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { title, slug, bodyMd } };
}`,
    cases: [
      { args: [{ title: '  Hello, World! ' }], expect: { ok: true, value: { title: 'Hello, World!', slug: 'hello-world', bodyMd: '' } } },
      { args: [{ title: 'Launch', slug: 'v2-launch', bodyMd: '# Hi', status: 'published' }], expect: { ok: true, value: { title: 'Launch', slug: 'v2-launch', bodyMd: '# Hi' } } },
      { args: [{ title: '   ', bodyMd: 42 }], expect: { ok: false, errors: { title: 'title must be 1-200 characters', bodyMd: 'body must be text' } } },
      { args: [{ title: 'Ok', slug: 'Bad Slug' }], expect: { ok: false, errors: { slug: 'invalid slug' } } },
      { args: [{ title: 'Ok', slug: 'trailing-' }], expect: { ok: false, errors: { slug: 'invalid slug' } } },
    ],
    hints: ['Collect every error before returning.', 'Only derive the slug when the title is valid.'],
    explanation: 'Building `value` field by field keeps unexpected input like `status` out of the database. A custom slug is checked against the same shape `slugify` produces, so hand-written and generated slugs look alike.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-reading-time',
    title: 'Reading time',
    prompt: 'Complete `readingTime`: count the words, then round minutes **up**, with a minimum of 1.',
    template: "const words = md.split(/\\s+/).___(Boolean).length;\nreturn Math.max(1, Math.___(words / wpm));",
    blanks: [['filter'], ['ceil']],
    hints: ['Splitting a string with leading spaces produces an empty first item.'],
    explanation: '`filter(Boolean)` drops the empty strings that `split` produces at the edges. `Math.ceil` rounds up, so 201 words at 200 per minute reads as 2 minutes rather than 1.',
  }),
  fnEx({
    slug: 'reading-time',
    title: 'Estimate reading time',
    prompt: 'Export `readingTime(md, wpm = 200)`: the number of whitespace-separated words divided by `wpm`, rounded **up**, and never less than 1.',
    fn: 'readingTime',
    starter: S('readingTime(md, wpm = 200)'),
    solution: `export function readingTime(md, wpm = 200) {
  const words = md.split(/\\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / wpm));
}`,
    cases: [
      { args: ['', 200], expect: 1 },
      { args: ['a b c', 3], expect: 1 },
      { args: ['a b c d', 3], expect: 2 },
      { args: ['  spaced   out\n\nwords  ', 1], expect: 3 },
      { args: ['word '.repeat(450)], expect: 3 },
    ],
    hints: ['Remember the default parameter.', 'Filter out empty strings before counting.'],
    explanation: 'Splitting on `\\s+` treats newlines and repeated spaces as one separator, and filtering removes the empty edges. Rounding up with a floor of 1 means even a tiny post shows "1 min read".',
  }),
  fnEx({
    slug: 'excerpt',
    title: 'Cut an excerpt',
    prompt: 'Export `excerpt(text, max)` for post previews. Collapse whitespace runs to single spaces and trim. If the result fits in `max` characters, return it. Otherwise cut at the last space within the first `max + 1` characters (so a word ending exactly at `max` is kept), strip trailing spaces and `.,;:!?-` from the cut, and append `…`. If there is no space to cut at, take the first `max` characters plus `…`.',
    fn: 'excerpt',
    starter: S('excerpt(text, max)'),
    solution: `export function excerpt(text, max) {
  const s = text.replace(/\\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max + 1);
  const at = cut.lastIndexOf(' ');
  const head = at > 0 ? cut.slice(0, at) : s.slice(0, max);
  return head.replace(/[\\s.,;:!?-]+$/, '') + '…';
}`,
    cases: [
      { args: ['Short one', 20], expect: 'Short one' },
      { args: ['The quick brown fox jumps', 15], expect: 'The quick brown…' },
      { args: ['The quick brown fox', 12], expect: 'The quick…' },
      { args: ['Supercalifragilistic word', 10], expect: 'Supercalif…' },
      { args: ['Hello,   world. And more', 13], expect: 'Hello, world…' },
      { args: ['  line one\n\nline two  ', 30], expect: 'line one line two' },
    ],
    hints: ['Normalize whitespace first so the length is honest.', 'Look for the last space in `s.slice(0, max + 1)`.'],
    explanation: 'Cutting at a word boundary avoids previews ending in half a word. Looking one character past `max` keeps a word that ends exactly at the limit, and stripping trailing punctuation avoids endings like `world.…`.',
  }),
  codeEx({
    slug: 'edit-post-meta',
    title: 'Challenge: title and slug edits',
    difficulty: 3,
    prompt: `Export \`editPostMeta(post, patch, takenSlugs)\` (include \`slugify\` and \`uniqueSlug\`). \`post\` is \`{ title, slug, status, redirects }\`; \`patch\` may hold \`title\` and/or \`slug\`; \`takenSlugs\` lists slugs in use (it may include the post's own slug).

- \`patch.title\`: trimmed, 1-200 characters, else error \`title: 'title must be 1-200 characters'\`.
- \`patch.slug\`: must match \`/^[a-z0-9]+(?:-[a-z0-9]+)*$/\` and be at most 60 characters (\`slug: 'invalid slug'\`), and must not be taken by another post (\`slug: 'slug taken'\`).
- With no explicit slug, a title change on a post whose status is \`'draft'\` regenerates the slug: \`uniqueSlug(slugify(title), takenSlugs without the post's own slug)\`. Other statuses keep their slug.
- When the slug changes on a \`'published'\` or \`'archived'\` post, append the old slug to \`redirects\` (no duplicates). Always remove the new slug from \`redirects\`.
- Return \`{ ok: true, value }\` with a new object and a new \`redirects\` array, or \`{ ok: false, errors }\`. Never mutate the input.`,
    starter: S('editPostMeta(post, patch, takenSlugs)'),
    solution: `${SLUGIFY}

${UNIQUE_SLUG}

export function editPostMeta(post, patch, takenSlugs) {
  const errors = {};
  const others = takenSlugs.filter((s) => s !== post.slug);
  let title = post.title;
  if (patch.title !== undefined) {
    title = typeof patch.title === 'string' ? patch.title.trim() : '';
    if (title.length < 1 || title.length > 200) errors.title = 'title must be 1-200 characters';
  }
  let slug = post.slug;
  if (patch.slug !== undefined) {
    if (typeof patch.slug !== 'string' || patch.slug.length > 60 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(patch.slug)) errors.slug = 'invalid slug';
    else if (others.includes(patch.slug)) errors.slug = 'slug taken';
    else slug = patch.slug;
  } else if (patch.title !== undefined && !errors.title && post.status === 'draft' && title !== post.title) {
    slug = uniqueSlug(slugify(title), others);
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  let redirects = post.redirects.filter((r) => r !== slug);
  if (slug !== post.slug && (post.status === 'published' || post.status === 'archived') && !redirects.includes(post.slug)) {
    redirects = [...redirects, post.slug];
  }
  return { ok: true, value: { ...post, title, slug, redirects } };
}`,
    tests: [
      t('draft title change regenerates a unique slug', `${has('editPostMeta')} const r = mod.editPostMeta({ title: 'Old', slug: 'old', status: 'draft', redirects: [] }, { title: 'New Title' }, ['old', 'new-title']); assert.deepStrictEqual(r, { ok: true, value: { title: 'New Title', slug: 'new-title-2', status: 'draft', redirects: [] } });`),
      t('own slug does not count as taken', `${has('editPostMeta')} const r = mod.editPostMeta({ title: 'Old', slug: 'old', status: 'draft', redirects: [] }, { title: 'Old!' }, ['old']); assert.equal(r.value.slug, 'old');`),
      t('published title change keeps the slug', `${has('editPostMeta')} const r = mod.editPostMeta({ title: 'Launch', slug: 'launch', status: 'published', redirects: [] }, { title: 'Launch Day' }, ['launch']); assert.deepStrictEqual(r.value, { title: 'Launch Day', slug: 'launch', status: 'published', redirects: [] });`),
      t('published slug change records a redirect', `${has('editPostMeta')} const r = mod.editPostMeta({ title: 'T', slug: 'second', status: 'published', redirects: ['first'] }, { slug: 'third' }, ['second']); assert.deepStrictEqual(r.value.redirects, ['first', 'second']); assert.equal(r.value.slug, 'third');`),
      t('moving back to an old slug removes its redirect', `${has('editPostMeta')} const r = mod.editPostMeta({ title: 'T', slug: 'b', status: 'archived', redirects: ['a'] }, { slug: 'a' }, ['b']); assert.deepStrictEqual(r.value.redirects, ['b']); assert.equal(r.value.slug, 'a');`),
      t('draft slug changes add no redirect', `${has('editPostMeta')} const r = mod.editPostMeta({ title: 'T', slug: 'a', status: 'draft', redirects: [] }, { slug: 'b' }, ['a']); assert.deepStrictEqual(r.value.redirects, []);`),
      t('errors are collected', `${has('editPostMeta')} assert.deepStrictEqual(mod.editPostMeta({ title: 'T', slug: 'a', status: 'draft', redirects: [] }, { title: ' ', slug: 'Nope!' }, []), { ok: false, errors: { title: 'title must be 1-200 characters', slug: 'invalid slug' } }); assert.deepStrictEqual(mod.editPostMeta({ title: 'T', slug: 'a', status: 'draft', redirects: [] }, { slug: 'b' }, ['a', 'b']), { ok: false, errors: { slug: 'slug taken' } });`),
      t('does not mutate the input', `${has('editPostMeta')} const post = { title: 'T', slug: 'a', status: 'published', redirects: ['z'] }; const r = mod.editPostMeta(post, { slug: 'b' }, ['a']); assert.deepStrictEqual(post, { title: 'T', slug: 'a', status: 'published', redirects: ['z'] }); assert.notStrictEqual(r.value.redirects, post.redirects);`),
    ],
    hints: ['Compute the new title and slug first, then decide about redirects.', 'Remove the post\'s own slug from `takenSlugs` before any uniqueness check.', 'Build `redirects` with `filter` and a spread so the original array is untouched.'],
    explanation: 'Drafts have no public URL yet, so their slug can follow the title freely. Once a post has been public, the slug only changes on purpose, and the old slug becomes a redirect so existing links keep working. Removing the new slug from the redirect list prevents a URL that redirects to itself.',
    skills: ['immutability', 'crud-validation'],
  }),
  fnEx({
    slug: 'resolve-slug',
    title: 'Resolve a URL slug',
    prompt: 'Export `resolveSlug(slug, posts)`. Each post is `{ id, slug, redirects }`. Return `{ id }` for the post whose current slug matches, `{ redirectTo: <current slug> }` for a post that lists the slug in its `redirects`, or `null`. A current slug always wins over a redirect.',
    fn: 'resolveSlug',
    starter: S('resolveSlug(slug, posts)'),
    solution: `export function resolveSlug(slug, posts) {
  const hit = posts.find((p) => p.slug === slug);
  if (hit) return { id: hit.id };
  const moved = posts.find((p) => p.redirects.includes(slug));
  return moved ? { redirectTo: moved.slug } : null;
}`,
    cases: [
      { args: ['hello', [{ id: 1, slug: 'hello', redirects: [] }]], expect: { id: 1 } },
      { args: ['old-name', [{ id: 1, slug: 'hello', redirects: [] }, { id: 2, slug: 'new-name', redirects: ['old-name'] }]], expect: { redirectTo: 'new-name' } },
      { args: ['reused', [{ id: 1, slug: 'x', redirects: ['reused'] }, { id: 2, slug: 'reused', redirects: [] }]], expect: { id: 2 } },
      { args: ['missing', [{ id: 1, slug: 'hello', redirects: ['hi'] }]], expect: null },
    ],
    hints: ['Search current slugs in a first pass, redirects in a second.', "`posts.find((p) => p.slug === slug)` gives `{ id }`; only if that fails, look for a post whose `redirects` includes the slug and return its current slug."],
    explanation: 'The router checks live slugs first so a reused slug reaches its new owner. A redirect hit answers with the current slug, which a handler turns into a 301 so search engines update their links.',
    reviewOf: ref(M, 'post-model', 'edit-post-meta'),
  }),
]);

// ---------- Lesson 2: workflow ----------

const BOOM = "db.exec(\"CREATE TRIGGER boom BEFORE UPDATE ON posts WHEN NEW.body_md = 'BOOM' BEGIN SELECT RAISE(ABORT, 'boom'); END;\");";

const workflow = lesson('workflow', 'Drafts, Review & Publishing', `
## A post's life is a state machine

A post is not just "published or not". Authors write drafts, editors review them, some posts go live at a scheduled time, and old posts get archived. Booleans like \`isDraft\` and \`isPublished\` let impossible combinations exist (both true?). A single \`status\` column plus a **transition table** makes the rules explicit:

| action | allowed from | to |
|---|---|---|
| \`submit\` | draft | in_review |
| \`reject\` | in_review | draft |
| \`schedule\` | draft, in_review | scheduled |
| \`unschedule\` | scheduled | draft |
| \`publish\` | draft, in_review, scheduled | published |
| \`unpublish\` | published | draft |
| \`archive\` | published | archived |
| \`restore\` | archived | draft |

In code the table is data, so checking a move is a lookup:

\`\`\`js
const TRANSITIONS = { submit: { from: ['draft'], to: 'in_review' }, /* ... */ };
function nextStatus(status, action) {
  if (!Object.hasOwn(TRANSITIONS, action)) return null;
  const t = TRANSITIONS[action];
  return t.from.includes(status) ? t.to : null;
}
\`\`\`

\`Object.hasOwn\` matters: without it, \`TRANSITIONS['constructor']\` finds a function on the prototype.

### The posts table

${POSTS_DOC}

The last \`CHECK\` says a scheduled post must have a \`publish_at\`. \`published_at\` records the **first** time a post went live and is kept if it is unpublished and republished later, so the archive date never jumps.

### Worked example: a guarded transition

\`\`\`js
const t = TRANSITIONS[action];
const marks = t.from.map(() => '?').join(', ');
const r = db.prepare('UPDATE posts SET status = ? WHERE id = ? AND status IN (' + marks + ')')
  .run(t.to, postId, ...t.from);
if (r.changes === 0) { /* not found, or not allowed from its current status */ }
\`\`\`

The status check lives **inside** the \`UPDATE\`. Reading the status first and writing it later leaves a gap where an editor could archive the post in between. Only the placeholders (\`?, ?\`) are built from code; every value is still bound.

### Common mistakes

- Validating a transition against the status you read a moment ago instead of in the \`WHERE\` clause.
- Overwriting \`published_at\` on every republish.
- Saving a revision **after** the update, which stores the new text instead of the old.
`, [
  quiz({
    slug: 'quiz-status-column',
    prompt: 'Why does the CMS use one `status` column and a transition table instead of `is_draft` and `is_published` booleans?',
    options: [
      'Booleans allow impossible combinations, while one status plus a table of allowed moves makes every legal state and transition explicit',
      'SQLite has no boolean type, so booleans cannot be stored at all',
      'A status column makes queries faster than any boolean',
      'Booleans cannot be indexed',
    ],
    answer: 0,
    hints: ['What would `is_draft = 1 AND is_published = 1` mean?'],
    explanation: 'With two booleans there are four combinations and some make no sense. A single status has exactly the states you name, and the transition table says which moves are legal.',
  }),
  flashcard({
    slug: 'card-guarded-transition',
    front: 'How does the CMS make sure a post can only be published from an allowed status, even with two editors clicking at once?',
    back: 'It puts the check in the write: `UPDATE posts SET status = ? WHERE id = ? AND status IN (...)`. If `changes` is 0, the move was not allowed (or the post is gone).',
    explanation: 'A check inside the `UPDATE` is atomic, so no other writer can change the status between the check and the write.',
  }),
  stepsEx({
    slug: 'worked-transition',
    title: 'Checking a transition',
    prompt: 'Follow `nextStatus(status, action)` for a few inputs using the lesson\'s transition table.',
    steps: [
      { text: '`nextStatus("in_review", "publish")`: `TRANSITIONS.publish` is `{ from: ["draft", "in_review", "scheduled"], to: "published" }`.',
        question: 'What does it return?', options: ['`"published"`', '`null`', '`"in_review"`'], answer: 0 },
      { text: '`"in_review"` is in `from`, so the answer is `"published"`. Now `nextStatus("draft", "archive")`.',
        question: 'What does it return?', options: ['`null`', '`"archived"`', '`"draft"`'], answer: 0 },
      { text: 'Archive is only allowed from `published`, so it returns `null`. Now the tricky one: `nextStatus("draft", "toString")` with a plain `TRANSITIONS[action]` lookup and no `hasOwn` check.',
        question: 'What happens?', options: ['It throws, because `TRANSITIONS.toString` is a function with no `from` array', 'It returns `null` cleanly, and the caller treats that as a missing post with a 404', 'It returns `"draft"`'], answer: 0 },
      { text: '`TRANSITIONS.toString` is inherited from `Object.prototype`, so `t.from.includes` throws a `TypeError`. `Object.hasOwn(TRANSITIONS, action)` rejects inherited names first:\n\n```js\nfunction nextStatus(status, action) {\n  if (!Object.hasOwn(TRANSITIONS, action)) return null;\n  const t = TRANSITIONS[action];\n  return t.from.includes(status) ? t.to : null;\n}\n```' },
    ],
    hints: ['Look up the row for the action, then check its `from` list.'],
    explanation: 'Treating the table as data keeps the rules in one place. The own-property check matters whenever a key comes from outside, such as an action name in a request body.',
  }),
  fnEx({
    slug: 'next-status',
    title: 'Next status',
    prompt: 'Export `nextStatus(status, action)` using the lesson\'s transition table (submit, reject, schedule, unschedule, publish, unpublish, archive, restore). Return the new status, or `null` if the action is unknown or not allowed from `status`. Inherited names like `constructor` are unknown actions.',
    fn: 'nextStatus',
    starter: S('nextStatus(status, action)'),
    solution: `${TRANSITIONS}

export function nextStatus(status, action) {
  if (!Object.hasOwn(TRANSITIONS, action)) return null;
  const t = TRANSITIONS[action];
  return t.from.includes(status) ? t.to : null;
}`,
    cases: [
      { args: ['draft', 'submit'], expect: 'in_review' },
      { args: ['in_review', 'reject'], expect: 'draft' },
      { args: ['scheduled', 'publish'], expect: 'published' },
      { args: ['published', 'archive'], expect: 'archived' },
      { args: ['archived', 'restore'], expect: 'draft' },
      { args: ['draft', 'archive'], expect: null },
      { args: ['published', 'schedule'], expect: null },
      { args: ['draft', 'constructor'], expect: null },
      { args: ['draft', 'delete'], expect: null },
    ],
    hints: ['Copy the table into an object keyed by action.', 'Use `Object.hasOwn` before reading the row.'],
    explanation: 'The whole workflow is one object and a two-line lookup. Adding a new action later means adding one row, not hunting through `if` chains.',
    skills: ['reducers'],
  }),
  fnEx({
    slug: 'allowed-actions',
    title: 'Which buttons to show',
    prompt: 'Export `allowedActions(status)`: the actions allowed from `status`, in the table order (submit, reject, schedule, unschedule, publish, unpublish, archive, restore). The editor UI uses this to decide which buttons to show.',
    fn: 'allowedActions',
    starter: S('allowedActions(status)'),
    solution: `${TRANSITIONS}

export function allowedActions(status) {
  return Object.keys(TRANSITIONS).filter((a) => TRANSITIONS[a].from.includes(status));
}`,
    cases: [
      { args: ['draft'], expect: ['submit', 'schedule', 'publish'] },
      { args: ['in_review'], expect: ['reject', 'schedule', 'publish'] },
      { args: ['scheduled'], expect: ['unschedule', 'publish'] },
      { args: ['published'], expect: ['unpublish', 'archive'] },
      { args: ['archived'], expect: ['restore'] },
      { args: ['deleted'], expect: [] },
    ],
    hints: ['Filter the keys of the table.', "`Object.keys(TRANSITIONS).filter((a) => TRANSITIONS[a].from.includes(status))` keeps the table order (use the lesson's table shape)."],
    explanation: 'Deriving the buttons from the same table that enforces the rules means the UI can never offer a move the server would refuse. The server still checks, because a client can send any action it likes.',
  }),
  spotEx({
    slug: 'spot-transition-check',
    title: 'Nothing can move',
    prompt: '`nextStatus("draft", "submit")` should return `"in_review"`, but every call returns `null`. Click the faulty line.',
    code: code`
      const TRANSITIONS = {
        submit:  { from: ['draft'], to: 'in_review' },
        publish: { from: ['draft', 'in_review'], to: 'published' },
        archive: { from: ['published'], to: 'archived' },
      };
      function nextStatus(status, action) {
        const t = TRANSITIONS[action];
        if (!t || !t.from.includes(t.to)) return null;
        return t.to;
      }`,
    bugLines: [8],
    hints: ['What should be looked up in the `from` list?'],
    explanation: 'Line 8 checks whether the target status is in `from`, which is never true. It should check `t.from.includes(status)`.',
    skills: ['debugging', 'reducers'],
  }),
  codeEx({
    slug: 'create-posts-table',
    title: 'Create the posts table',
    prompt: 'Export `createPostsTable(db)`. The `users` table already exists. Create `posts` exactly as in the lesson: `id` primary key; `author_id` required, referencing `users(id)`; `title` required, length 1-200; `slug` required and unique; `body_md` required, default `\'\'`; `status` required, default `\'draft\'`, one of the five statuses; `publish_at` and `published_at` nullable integers; `updated_at` required integer; and a table check that a `scheduled` post has a `publish_at`.',
    starter: S('createPostsTable(db)'),
    solution: `export function createPostsTable(db) {
  db.exec(\`CREATE TABLE posts(
    id INTEGER PRIMARY KEY,
    author_id INTEGER NOT NULL REFERENCES users(id),
    title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200),
    slug TEXT NOT NULL UNIQUE,
    body_md TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','in_review','scheduled','published','archived')),
    publish_at INTEGER,
    published_at INTEGER,
    updated_at INTEGER NOT NULL,
    CHECK(status <> 'scheduled' OR publish_at IS NOT NULL)
  )\`);
}`,
    tests: [
      t('defaults apply', `${has('createPostsTable')} ${P(['posts', 'revisions', 'tags', 'post_tags', 'comments'])} mod.createPostsTable(db); db.prepare("INSERT INTO posts(author_id, title, slug, updated_at) VALUES (1, 'Hi', 'hi', 5)").run(); assert.deepStrictEqual(plain(db.prepare('SELECT body_md, status, publish_at, published_at FROM posts').get()), { body_md: '', status: 'draft', publish_at: null, published_at: null });`),
      t('slug unique, title sized', `${has('createPostsTable')} ${P(['posts', 'revisions', 'tags', 'post_tags', 'comments'])} mod.createPostsTable(db); const ins = (title, slug) => db.prepare('INSERT INTO posts(author_id, title, slug, updated_at) VALUES (1, ?, ?, 1)').run(title, slug); ins('A', 'a'); assert.throws(() => ins('B', 'a')); assert.throws(() => ins('', 'b')); assert.throws(() => ins('x'.repeat(201), 'c'));`),
      t('status values and scheduled rule', `${has('createPostsTable')} ${P(['posts', 'revisions', 'tags', 'post_tags', 'comments'])} mod.createPostsTable(db); const ins = (slug, status, at) => db.prepare('INSERT INTO posts(author_id, title, slug, status, publish_at, updated_at) VALUES (1, ?, ?, ?, ?, 1)').run('T', slug, status, at); assert.throws(() => ins('a', 'deleted', null)); assert.throws(() => ins('b', 'scheduled', null)); ins('c', 'scheduled', 100); ins('d', 'in_review', null); assert.equal(count('posts'), 2);`),
      t('author must exist', `${has('createPostsTable')} ${P(['posts', 'revisions', 'tags', 'post_tags', 'comments'])} mod.createPostsTable(db); assert.throws(() => db.prepare("INSERT INTO posts(author_id, title, slug, updated_at) VALUES (99, 'T', 't', 1)").run(), /FOREIGN KEY/); assert.throws(() => db.prepare("INSERT INTO posts(author_id, title, slug) VALUES (1, 'T', 'u')").run());`),
    ],
    hints: ['One `CREATE TABLE` inside `db.exec`.', 'A table-level `CHECK` goes after the last column, separated by a comma.'],
    explanation: 'The schema repeats the most important rules so that no code path, including a script or a future import, can store an unknown status or a scheduled post with no time.',
    skills: ['schema-design'],
  }),
  codeEx({
    slug: 'create-draft',
    title: 'Create a draft',
    prompt: 'Export `createDraft(db, authorId, input, now)` (include `slugify` and `uniqueSlug`). `input` is a validated `{ title, bodyMd }`. Compute the slug from the title, made unique against existing slugs (load only those equal to the base or starting with `base-`). Insert a `draft` with `updated_at = now` using placeholders. Return `{ id, slug }` with a plain number id.',
    starter: S('createDraft(db, authorId, input, now)'),
    solution: `${SLUGIFY}

${UNIQUE_SLUG}

export function createDraft(db, authorId, input, now) {
  const base = slugify(input.title);
  const taken = db.prepare('SELECT slug FROM posts WHERE slug = ? OR slug LIKE ?').all(base, base + '-%').map((r) => r.slug);
  const slug = uniqueSlug(base, taken);
  const r = db.prepare("INSERT INTO posts(author_id, title, slug, body_md, status, updated_at) VALUES (?, ?, ?, ?, 'draft', ?)")
    .run(authorId, input.title, slug, input.bodyMd, now);
  return { id: Number(r.lastInsertRowid), slug };
}`,
    tests: [
      t('inserts a draft', `${has('createDraft')} ${BLOG} const r = mod.createDraft(db, 2, { title: "Hello, World!", bodyMd: "It's here" }, 50); assert.deepStrictEqual(r, { id: 1, slug: 'hello-world' }); assert.deepStrictEqual(plain(db.prepare('SELECT author_id, title, body_md, status, updated_at FROM posts').get()), { author_id: 2, title: 'Hello, World!', body_md: "It's here", status: 'draft', updated_at: 50 });`),
      t('same title gets numbered slugs', `${has('createDraft')} ${BLOG} mod.createDraft(db, 1, { title: 'Notes', bodyMd: '' }, 1); assert.equal(mod.createDraft(db, 1, { title: 'Notes', bodyMd: '' }, 2).slug, 'notes-2'); assert.equal(mod.createDraft(db, 1, { title: 'Notes!', bodyMd: '' }, 3).slug, 'notes-3');`),
      t('similar slugs do not collide', `${has('createDraft')} ${BLOG} addPost({ slug: 'notes-on-node' }); assert.equal(mod.createDraft(db, 1, { title: 'Notes', bodyMd: '' }, 1).slug, 'notes');`),
      t('unknown author fails loudly', `${has('createDraft')} ${BLOG} assert.throws(() => mod.createDraft(db, 99, { title: 'X', bodyMd: '' }, 1), /FOREIGN KEY/);`),
    ],
    hints: ['`LIKE base || \'-%\'` finds the numbered copies.', 'Bind every value with `?`.'],
    explanation: 'Loading only the slugs that could collide keeps the query small however many posts exist. The `UNIQUE` index still guards the insert: if two drafts raced, one would fail instead of both sharing a URL.',
    skills: ['schema-design'],
  }),
  parsonsEx({
    slug: 'parsons-apply-action',
    title: 'Guarded transition',
    prompt: 'Arrange the core of `applyAction` so the status check happens inside the UPDATE.',
    lines: [
      "if (!Object.hasOwn(TRANSITIONS, action)) return { ok: false, error: 'unknown_action' };",
      'const t = TRANSITIONS[action];',
      "const marks = t.from.map(() => '?').join(', ');",
      "const r = db.prepare('UPDATE posts SET status = ? WHERE id = ? AND status IN (' + marks + ')').run(t.to, postId, ...t.from);",
      'if (r.changes === 1) return { ok: true, status: t.to };',
      "return { ok: false, error: 'invalid_transition' };",
    ],
    distractors: ["const r = db.prepare('UPDATE posts SET status = ? WHERE id = ?').run(t.to, postId);"],
    hints: ['You need the row before you can build placeholders from it.'],
    explanation: 'Reject unknown actions, read the row, build one placeholder per allowed source status, and let the `WHERE` clause decide. The distractor updates unconditionally, so an archived post could jump straight to in_review.',
  }),
  codeEx({
    slug: 'apply-action',
    title: 'Apply a workflow action',
    prompt: `Export \`applyAction(db, postId, action, now, publishAt = null)\` using the transition table.

- Unknown action → \`{ ok: false, error: 'unknown_action' }\`.
- \`schedule\` needs an integer \`publishAt > now\`, else \`{ ok: false, error: 'publish_at_required' }\`.
- One guarded \`UPDATE\`: set \`status\`, \`updated_at = now\`, \`publish_at\` (the given time for schedule, \`NULL\` for every other action), and, when the new status is \`published\`, \`published_at = COALESCE(published_at, now)\`.
- Success → \`{ ok: true, status }\`. Zero changes → \`'not_found'\` if the post does not exist, else \`'invalid_transition'\`.`,
    starter: S('applyAction(db, postId, action, now, publishAt = null)'),
    solution: `${TRANSITIONS}

export function applyAction(db, postId, action, now, publishAt = null) {
  if (!Object.hasOwn(TRANSITIONS, action)) return { ok: false, error: 'unknown_action' };
  const t = TRANSITIONS[action];
  if (action === 'schedule' && !(Number.isInteger(publishAt) && publishAt > now)) return { ok: false, error: 'publish_at_required' };
  const marks = t.from.map(() => '?').join(', ');
  const r = db.prepare(
    'UPDATE posts SET status = ?, updated_at = ?, publish_at = ?, ' +
    "published_at = CASE WHEN ? = 'published' THEN COALESCE(published_at, ?) ELSE published_at END " +
    'WHERE id = ? AND status IN (' + marks + ')'
  ).run(t.to, now, action === 'schedule' ? publishAt : null, t.to, now, postId, ...t.from);
  if (r.changes === 1) return { ok: true, status: t.to };
  const exists = db.prepare('SELECT 1 FROM posts WHERE id = ?').get(postId);
  return { ok: false, error: exists ? 'invalid_transition' : 'not_found' };
}`,
    tests: [
      t('submit then publish', `${has('applyAction')} ${BLOG} const id = addPost(); assert.deepStrictEqual(mod.applyAction(db, id, 'submit', 10), { ok: true, status: 'in_review' }); assert.deepStrictEqual(mod.applyAction(db, id, 'publish', 20), { ok: true, status: 'published' }); const p = getPost(id); assert.equal(p.published_at, 20); assert.equal(p.updated_at, 20);`),
      t('republishing keeps the first published_at', `${has('applyAction')} ${BLOG} const id = addPost({ status: 'published', publishedAt: 5 }); mod.applyAction(db, id, 'unpublish', 30); assert.equal(getPost(id).status, 'draft'); mod.applyAction(db, id, 'publish', 40); assert.equal(getPost(id).published_at, 5);`),
      t('schedule needs a future time', `${has('applyAction')} ${BLOG} const id = addPost(); assert.deepStrictEqual(mod.applyAction(db, id, 'schedule', 100), { ok: false, error: 'publish_at_required' }); assert.deepStrictEqual(mod.applyAction(db, id, 'schedule', 100, 100), { ok: false, error: 'publish_at_required' }); assert.deepStrictEqual(mod.applyAction(db, id, 'schedule', 100, 500), { ok: true, status: 'scheduled' }); assert.equal(getPost(id).publish_at, 500);`),
      t('leaving scheduled clears publish_at', `${has('applyAction')} ${BLOG} const id = addPost({ status: 'scheduled', publishAt: 900 }); mod.applyAction(db, id, 'unschedule', 10); assert.deepStrictEqual([getPost(id).status, getPost(id).publish_at], ['draft', null]);`),
      t('refuses illegal moves', `${has('applyAction')} ${BLOG} const id = addPost(); assert.deepStrictEqual(mod.applyAction(db, id, 'archive', 1), { ok: false, error: 'invalid_transition' }); assert.equal(getPost(id).status, 'draft'); assert.deepStrictEqual(mod.applyAction(db, 999, 'submit', 1), { ok: false, error: 'not_found' }); assert.deepStrictEqual(mod.applyAction(db, id, 'hasOwnProperty', 1), { ok: false, error: 'unknown_action' });`),
    ],
    hints: ['Build the placeholders from `t.from`.', 'A SQL `CASE` can decide whether to touch `published_at`.', 'Only look the post up after the update failed, to choose the error.'],
    explanation: 'One statement both validates and applies the move, so it cannot race. `COALESCE(published_at, now)` keeps the original publication date across unpublish and republish, and clearing `publish_at` on every non-schedule action keeps the table check satisfied.',
    skills: ['sql-transactions', 'reducers'],
  }),
  fillEx({
    slug: 'fill-publish-due',
    title: 'Publish due posts',
    prompt: 'Complete the statement a scheduler runs each minute: publish every scheduled post whose time has come and clear its `publish_at`.',
    template: "UPDATE posts SET status = 'published',\n  published_at = COALESCE(published_at, publish_at),\n  publish_at = ___\nWHERE status = 'scheduled' AND publish_at ___ ?",
    blanks: [['NULL', 'null'], ['<=']],
    hints: ['A post scheduled for exactly now is due.'],
    explanation: 'Clearing `publish_at` keeps the column meaning "pending schedule". `<=` includes posts due at exactly this moment and any the scheduler missed while it was down.',
  }),
  codeEx({
    slug: 'publish-due',
    title: 'Run the scheduler',
    prompt: 'Export `publishDue(db, now)`. Publish every `scheduled` post with `publish_at <= now`: set status `published`, `published_at = COALESCE(published_at, publish_at)` (the scheduled time, even if the job runs late), clear `publish_at`, set `updated_at = now`. Return the published ids ordered by `publish_at`, then id.',
    starter: S('publishDue(db, now)'),
    solution: `export function publishDue(db, now) {
  const ids = db.prepare("SELECT id FROM posts WHERE status = 'scheduled' AND publish_at <= ? ORDER BY publish_at, id").all(now).map((r) => r.id);
  db.prepare("UPDATE posts SET status = 'published', published_at = COALESCE(published_at, publish_at), publish_at = NULL, updated_at = ? WHERE status = 'scheduled' AND publish_at <= ?").run(now, now);
  return ids;
}`,
    tests: [
      t('publishes only due posts', `${has('publishDue')} ${BLOG} const a = addPost({ status: 'scheduled', publishAt: 300 }); const b = addPost({ status: 'scheduled', publishAt: 100 }); const c = addPost({ status: 'scheduled', publishAt: 900 }); addPost({ status: 'draft' }); assert.deepStrictEqual(mod.publishDue(db, 300), [b, a]); assert.deepStrictEqual([getPost(a).status, getPost(b).status, getPost(c).status], ['published', 'published', 'scheduled']);`),
      t('published_at is the scheduled time', `${has('publishDue')} ${BLOG} const a = addPost({ status: 'scheduled', publishAt: 100 }); mod.publishDue(db, 250); assert.deepStrictEqual([getPost(a).published_at, getPost(a).publish_at, getPost(a).updated_at], [100, null, 250]);`),
      t('nothing due', `${has('publishDue')} ${BLOG} addPost({ status: 'scheduled', publishAt: 100 }); assert.deepStrictEqual(mod.publishDue(db, 99), []); assert.equal(count('posts', "status = 'scheduled'"), 1);`),
    ],
    hints: ['Select the due ids first so you can return them in order.', "Run one guarded `UPDATE ... WHERE status = 'scheduled' AND publish_at <= ?` after selecting the due ids ordered the same way, so the returned ids match the rows you changed."],
    explanation: 'Using the scheduled time as `published_at` keeps archives honest when the scheduler is late. Running the same `WHERE` in the select and the update keeps the returned ids and the changed rows in agreement; on one connection nothing can run between them.',
  }),
  codeEx({
    slug: 'edit-with-revisions',
    title: 'Challenge: edits with revision history',
    difficulty: 3,
    prompt: `Export \`editPost(db, postId, patch, now)\`. \`patch\` may hold \`title\` and/or \`bodyMd\`. A \`revisions(id, post_id, title, body_md, saved_at)\` table exists.

- Missing post → \`{ ok: false, error: 'not_found' }\`.
- \`patch.title\`, if given, is trimmed and must be 1-200 characters, else \`{ ok: false, error: 'invalid_title' }\`.
- If nothing actually changes → \`{ ok: true, changed: false }\` and no revision.
- Otherwise, in **one transaction**: save the **current** title and body as a revision (\`saved_at = now\`), update the post (\`updated_at = now\`), and keep only the 3 newest revisions for that post. Return \`{ ok: true, changed: true }\`.
- If anything throws, roll back and rethrow, leaving the connection usable.`,
    starter: S('editPost(db, postId, patch, now)'),
    solution: `export function editPost(db, postId, patch, now) {
  const post = db.prepare('SELECT title, body_md FROM posts WHERE id = ?').get(postId);
  if (!post) return { ok: false, error: 'not_found' };
  let title = post.title;
  if (patch.title !== undefined) {
    title = typeof patch.title === 'string' ? patch.title.trim() : '';
    if (title.length < 1 || title.length > 200) return { ok: false, error: 'invalid_title' };
  }
  const body = patch.bodyMd ?? post.body_md;
  if (title === post.title && body === post.body_md) return { ok: true, changed: false };
  db.exec('BEGIN');
  try {
    db.prepare('INSERT INTO revisions(post_id, title, body_md, saved_at) VALUES (?, ?, ?, ?)').run(postId, post.title, post.body_md, now);
    db.prepare('UPDATE posts SET title = ?, body_md = ?, updated_at = ? WHERE id = ?').run(title, body, now, postId);
    db.prepare('DELETE FROM revisions WHERE post_id = ? AND id NOT IN (SELECT id FROM revisions WHERE post_id = ? ORDER BY id DESC LIMIT 3)').run(postId, postId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return { ok: true, changed: true };
}`,
    tests: [
      t('saves the old text as a revision', `${has('editPost')} ${BLOG} const id = addPost({ title: 'Draft one', body: 'v1' }); assert.deepStrictEqual(mod.editPost(db, id, { bodyMd: 'v2' }, 10), { ok: true, changed: true }); assert.deepStrictEqual(plain(db.prepare('SELECT post_id, title, body_md, saved_at FROM revisions').all()), [{ post_id: id, title: 'Draft one', body_md: 'v1', saved_at: 10 }]); assert.deepStrictEqual([getPost(id).body_md, getPost(id).updated_at], ['v2', 10]);`),
      t('keeps only three revisions', `${has('editPost')} ${BLOG} const id = addPost({ body: 'v0' }); for (let i = 1; i <= 5; i++) mod.editPost(db, id, { bodyMd: 'v' + i }, i); assert.deepStrictEqual(db.prepare('SELECT body_md FROM revisions ORDER BY id').all().map((r) => r.body_md), ['v2', 'v3', 'v4']);`),
      t('trim is per post', `${has('editPost')} ${BLOG} const a = addPost({ body: 'a0' }); const b = addPost({ body: 'b0' }); mod.editPost(db, b, { bodyMd: 'b1' }, 1); for (let i = 1; i <= 4; i++) mod.editPost(db, a, { bodyMd: 'a' + i }, i); assert.equal(count('revisions', 'post_id = ' + b), 1); assert.equal(count('revisions', 'post_id = ' + a), 3);`),
      t('no change, no revision', `${has('editPost')} ${BLOG} const id = addPost({ title: 'Same', body: 'x' }); assert.deepStrictEqual(mod.editPost(db, id, { title: ' Same ', bodyMd: 'x' }, 5), { ok: true, changed: false }); assert.equal(count('revisions'), 0);`),
      t('validation and missing post', `${has('editPost')} ${BLOG} const id = addPost(); assert.deepStrictEqual(mod.editPost(db, id, { title: '  ' }, 1), { ok: false, error: 'invalid_title' }); assert.deepStrictEqual(mod.editPost(db, 404, { bodyMd: 'x' }, 1), { ok: false, error: 'not_found' });`),
      t('failure rolls back everything', `${has('editPost')} ${BLOG} ${BOOM} const id = addPost({ body: 'safe' }); assert.throws(() => mod.editPost(db, id, { bodyMd: 'BOOM' }, 1), /boom/); assert.equal(count('revisions'), 0); assert.equal(getPost(id).body_md, 'safe'); ${USABLE}`),
    ],
    hints: ['Read the current row before you write anything.', 'A subquery `ORDER BY id DESC LIMIT 3` finds the revisions to keep.', 'Wrap the three writes in BEGIN / COMMIT with a ROLLBACK in `catch`.'],
    explanation: 'The revision must hold the text as it was before the edit, so it is written from the row you read first. Insert, update and trim succeed or fail together, so a crash can never leave an edit with no history or history with no edit.',
    skills: ['sql-transactions'],
  }),
  codeEx({
    slug: 'restore-revision',
    title: 'Restore a revision',
    prompt: 'Export `restoreRevision(db, postId, revisionId, now)`. The revision must belong to the post, else `{ ok: false, error: \'revision_not_found\' }`. In one transaction: save the post\'s current title and body as a new revision, copy the old revision\'s title and body onto the post (`updated_at = now`), and keep only the 3 newest revisions for the post. Return `{ ok: true }`. Roll back and rethrow on failure.',
    starter: S('restoreRevision(db, postId, revisionId, now)'),
    solution: `export function restoreRevision(db, postId, revisionId, now) {
  const rev = db.prepare('SELECT title, body_md FROM revisions WHERE id = ? AND post_id = ?').get(revisionId, postId);
  if (!rev) return { ok: false, error: 'revision_not_found' };
  db.exec('BEGIN');
  try {
    const cur = db.prepare('SELECT title, body_md FROM posts WHERE id = ?').get(postId);
    db.prepare('INSERT INTO revisions(post_id, title, body_md, saved_at) VALUES (?, ?, ?, ?)').run(postId, cur.title, cur.body_md, now);
    db.prepare('UPDATE posts SET title = ?, body_md = ?, updated_at = ? WHERE id = ?').run(rev.title, rev.body_md, now, postId);
    db.prepare('DELETE FROM revisions WHERE post_id = ? AND id NOT IN (SELECT id FROM revisions WHERE post_id = ? ORDER BY id DESC LIMIT 3)').run(postId, postId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return { ok: true };
}`,
    tests: [
      t('restores and keeps the current text', `${has('restoreRevision')} ${BLOG} const id = addPost({ title: 'Now', body: 'current' }); const rev = Number(db.prepare("INSERT INTO revisions(post_id, title, body_md, saved_at) VALUES (?, 'Then', 'older', 1)").run(id).lastInsertRowid); assert.deepStrictEqual(mod.restoreRevision(db, id, rev, 9), { ok: true }); assert.deepStrictEqual([getPost(id).title, getPost(id).body_md, getPost(id).updated_at], ['Then', 'older', 9]); assert.deepStrictEqual(plain(db.prepare('SELECT title, body_md FROM revisions ORDER BY id DESC LIMIT 1').get()), { title: 'Now', body_md: 'current' });`),
      t('revision must belong to the post', `${has('restoreRevision')} ${BLOG} const a = addPost(); const b = addPost({ body: 'mine' }); const rev = Number(db.prepare("INSERT INTO revisions(post_id, title, body_md, saved_at) VALUES (?, 'A', 'theirs', 1)").run(a).lastInsertRowid); assert.deepStrictEqual(mod.restoreRevision(db, b, rev, 2), { ok: false, error: 'revision_not_found' }); assert.equal(getPost(b).body_md, 'mine');`),
      t('trims to three', `${has('restoreRevision')} ${BLOG} const id = addPost(); for (let i = 1; i <= 3; i++) db.prepare("INSERT INTO revisions(post_id, title, body_md, saved_at) VALUES (?, 'T', ?, ?)").run(id, 'r' + i, i); const first = db.prepare('SELECT id FROM revisions ORDER BY id LIMIT 1').get().id; mod.restoreRevision(db, id, first, 10); assert.equal(count('revisions'), 3); assert.equal(getPost(id).body_md, 'r1');`),
      t('rolls back on failure', `${has('restoreRevision')} ${BLOG} ${BOOM} const id = addPost({ body: 'safe' }); const rev = Number(db.prepare("INSERT INTO revisions(post_id, title, body_md, saved_at) VALUES (?, 'T', 'BOOM', 1)").run(id).lastInsertRowid); assert.throws(() => mod.restoreRevision(db, id, rev, 2), /boom/); assert.equal(count('revisions'), 1); assert.equal(getPost(id).body_md, 'safe'); ${USABLE}`),
    ],
    hints: ['Scope the revision lookup with both ids.', 'Restoring is itself an edit, so it saves a revision first.'],
    explanation: 'Treating a restore as an ordinary edit means it can be undone too: the text you replaced becomes the newest revision. Scoping the lookup by post id stops a request from copying another post\'s text by guessing revision ids.',
    reviewOf: ref(M, 'workflow', 'edit-with-revisions'),
    skills: ['sql-transactions', 'authorization'],
  }),
]);

export default module_(M, 'Posts & Publishing Workflow', [postModel, workflow]);
