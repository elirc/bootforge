import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, stepsEx, code } from '../_lib.mjs';
import { t, ref, S, has, P, BLOG, USABLE } from './_blog.mjs';

const M = 'tags-search';

const NORMALIZE_TAG = `export function normalizeTag(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().replace(/^#+/, '').toLowerCase().replace(/\\s+/g, '-');
  return s.length <= 30 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) ? s : null;
}`;

const TOKENIZE = `const STOP = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'is', 'for']);

export function tokenize(text) {
  const out = [];
  const words = text.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/);
  for (const w of words) if (w && !STOP.has(w) && !out.includes(w)) out.push(w);
  return out;
}`;

const SCORE_POST = `export function scorePost(post, terms) {
  const title = post.title.toLowerCase().split(/[^a-z0-9]+/);
  const body = post.body.toLowerCase().split(/[^a-z0-9]+/);
  let score = 0;
  for (const term of terms) {
    if (title.includes(term)) score += 3;
    if (post.tags.includes(term)) score += 2;
    score += Math.min(5, body.filter((w) => w === term).length);
  }
  return score;
}`;

// Seeds published posts with tags for the tag queries.
const TAGGED = `${BLOG} const p1 = addPost({ title: 'Intro to SQL', slug: 'intro-sql', status: 'published', publishedAt: 100 }); const p2 = addPost({ title: 'SQL joins', slug: 'sql-joins', status: 'published', publishedAt: 300 }); const p3 = addPost({ title: 'Node streams', slug: 'node-streams', status: 'published', publishedAt: 200 }); const p4 = addPost({ title: 'Draft on SQL', slug: 'draft-sql', status: 'draft' }); const p5 = addPost({ title: 'Node and SQL', slug: 'node-sql', status: 'published', publishedAt: 400 }); tagPost(p1, 'sql', 'beginner'); tagPost(p2, 'sql', 'joins'); tagPost(p3, 'node'); tagPost(p4, 'sql', 'joins', 'node'); tagPost(p5, 'sql', 'node', 'joins');`;

// ---------- Lesson 1: tags ----------

const tags = lesson('tags', 'Tags & Many-to-Many', `
## Posts and tags

A post has many tags, and a tag belongs to many posts. That is a **many-to-many** relationship, and relational databases model it with a **join table**:

\`\`\`sql
CREATE TABLE tags(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
CREATE TABLE post_tags(
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  tag_id  INTEGER NOT NULL REFERENCES tags(id),
  PRIMARY KEY(post_id, tag_id)
);
\`\`\`

The composite primary key means a post cannot carry the same tag twice. \`ON DELETE CASCADE\` removes a post's links when the post is deleted. Compare a \`tags TEXT\` column holding \`'sql,node'\`: you could not count posts per tag, find posts with two given tags, or rename a tag without string surgery on every row.

### Normalized names

Writers type \`#NodeJS\`, \`nodejs\` and \` NodeJS \`. They should all be one tag, so names are normalized (trim, drop leading \`#\`, lowercase, spaces to dashes) before they are stored or looked up, exactly like slugs.

### Worked example: replacing a post's tags

When an editor saves the tag field, compute the difference instead of deleting everything and re-inserting:

\`\`\`js
const current = ['js', 'node', 'web'];
const next = ['node', 'sqlite'];
const add = next.filter((t) => !current.includes(t));    // ['sqlite']
const remove = current.filter((t) => !next.includes(t)); // ['js', 'web']
\`\`\`

\`node\` is in both lists, so its link is left alone. Only \`sqlite\` is linked and only \`js\` and \`web\` are unlinked. In SQL, the same idea is \`DELETE ... WHERE post_id = ? AND tag_id NOT IN (...)\` followed by \`INSERT OR IGNORE\` for each wanted tag, all inside one transaction.

### Counting with joins

A tag cloud counts **published** posts per tag. Join tags to links to posts, filter on status, and group by tag. Be careful with \`LEFT JOIN\` and \`COUNT(*)\`: an unmatched row still counts as 1.

### Common mistakes

- Storing tags as a comma-separated string.
- Forgetting to filter drafts out of public tag counts.
- Building \`IN (...)\` lists by pasting names into SQL. Generate one \`?\` per value instead.
`, [
  quiz({
    slug: 'quiz-join-table',
    prompt: 'Why does the CMS store tags in a `post_tags` join table instead of a `tags TEXT` column like `"sql,node"` on each post?',
    options: [
      'A join table lets SQL count, filter and rename tags directly, and its primary key prevents duplicate links',
      'SQLite cannot store commas in text columns',
      'Join tables use less disk space in every case, because each tag name is stored once per post instead of once per tag',
      'A text column cannot be indexed',
    ],
    answer: 0,
    hints: ['Try writing "posts tagged both sql and node" against the text column.'],
    explanation: 'With one row per link, questions about tags become ordinary joins and `GROUP BY`. A comma string forces string parsing in every query and allows duplicates and inconsistent spellings.',
  }),
  flashcard({
    slug: 'card-composite-key',
    front: 'What does `PRIMARY KEY(post_id, tag_id)` on `post_tags` guarantee?',
    back: 'Each (post, tag) pair can appear only once, so a post can never carry the same tag twice. It also gives an index for lookups by `post_id`.',
    explanation: 'The database enforces the rule, so `INSERT OR IGNORE` can safely re-link an existing tag without creating a duplicate.',
  }),
  fnEx({
    slug: 'normalize-tag',
    title: 'Normalize a tag',
    prompt: 'Export `normalizeTag(raw)`. Trim, remove leading `#` characters, lowercase, and replace whitespace runs with `-`. Return the result if it is at most 30 characters of `a-z0-9` in dash-separated groups, otherwise `null`. Non-strings return `null`.',
    fn: 'normalizeTag',
    starter: S('normalizeTag(raw)'),
    solution: NORMALIZE_TAG,
    cases: [
      { args: [' JavaScript '], expect: 'javascript' },
      { args: ['#NodeJS'], expect: 'nodejs' },
      { args: ['  ##rust '], expect: 'rust' },
      { args: ['web dev'], expect: 'web-dev' },
      { args: ['big   data'], expect: 'big-data' },
      { args: ['c++'], expect: null },
      { args: [''], expect: null },
      { args: ['a'.repeat(31)], expect: null },
      { args: [7], expect: null },
    ],
    hints: ['Remove the hashes before lowercasing or after; just do it before validating.', "`raw.trim().replace(/^#+/, '').toLowerCase().replace(/\\s+/g, '-')`, then check the length and `/^[a-z0-9]+(-[a-z0-9]+)*$/`."],
    explanation: 'One canonical spelling per tag means the `UNIQUE` index on `tags.name` stops duplicates like `NodeJS` and `nodejs`. Rejecting odd characters keeps tag URLs like `/tags/web-dev` clean.',
    skills: ['crud-validation'],
  }),
  fnEx({
    slug: 'parse-tag-input',
    title: 'Parse the tag field',
    prompt: 'Export `parseTagInput(text)` (include `normalizeTag`). Split the comma-separated input, normalize each piece, drop invalid ones and duplicates (keep first-seen order), and keep at most 5 tags.',
    fn: 'parseTagInput',
    starter: S('parseTagInput(text)'),
    solution: `${NORMALIZE_TAG}

export function parseTagInput(text) {
  const out = [];
  for (const piece of text.split(',')) {
    const tag = normalizeTag(piece);
    if (tag && !out.includes(tag)) out.push(tag);
  }
  return out.slice(0, 5);
}`,
    cases: [
      { args: ['SQL, #node, sql'], expect: ['sql', 'node'] },
      { args: ['web dev, c++, , React'], expect: ['web-dev', 'react'] },
      { args: ['a,b,c,d,e,f,g'], expect: ['a', 'b', 'c', 'd', 'e'] },
      { args: [''], expect: [] },
    ],
    hints: ['Dedupe after normalizing, not before.', "Normalize each comma-separated piece, skip `null` and tags already in a Set, and stop once you have 5."],
    explanation: 'Normalizing before deduplicating is what catches `SQL` and `sql` as the same tag. Capping the count keeps tag clouds meaningful and stops keyword stuffing.',
  }),
  stepsEx({
    slug: 'worked-diff-tags',
    title: 'Diffing tag lists',
    prompt: 'An editor changes a post\'s tags from `["js", "node", "web"]` to `["node", "sqlite"]`. Work out the minimal change.',
    steps: [
      { text: 'Tags to **add** are in `next` but not in `current`: `next.filter((t) => !current.includes(t))`.',
        question: 'What is `add`?', options: ['`["sqlite"]`', '`["node", "sqlite"]`', '`["js", "web"]`'], answer: 0 },
      { text: '`add` is `["sqlite"]`, because `node` is already linked. Tags to **remove** are in `current` but not in `next`.',
        question: 'What is `remove`?', options: ['`["js", "web"]`', '`["js", "node", "web"]`', '`["web"]`'], answer: 0 },
      { text: '`remove` is `["js", "web"]`. In SQL, the removal becomes one statement with one placeholder per kept tag id.',
        question: 'Which statement removes the unwanted links when the kept ids are 4 and 9?', options: ['`DELETE FROM post_tags WHERE post_id = ? AND tag_id NOT IN (?, ?)`', '`DELETE FROM post_tags WHERE post_id = ?` and then re-insert everything', '`DELETE FROM tags WHERE id NOT IN (?, ?)`'], answer: 0 },
      { text: 'Deleting only the links that are no longer wanted leaves `node` untouched. Deleting from `tags` would destroy the tag for every other post. Then `INSERT OR IGNORE` each wanted link, inside one transaction.' },
    ],
    hints: ['Set difference in both directions.'],
    explanation: 'A diff touches only what changed, which keeps writes small and avoids briefly leaving the post with no tags. The final state is the same as delete-all-and-reinsert, but cheaper and safer.',
  }),
  fnEx({
    slug: 'diff-tags',
    title: 'Diff two tag lists',
    prompt: 'Export `diffTags(current, next)` returning `{ add, remove }`: tags in `next` but not `current`, and tags in `current` but not `next`. Sort both arrays alphabetically and ignore duplicates.',
    fn: 'diffTags',
    starter: S('diffTags(current, next)'),
    solution: `export function diffTags(current, next) {
  const cur = new Set(current);
  const nxt = new Set(next);
  return {
    add: [...nxt].filter((x) => !cur.has(x)).sort(),
    remove: [...cur].filter((x) => !nxt.has(x)).sort(),
  };
}`,
    cases: [
      { args: [['js', 'node', 'web'], ['sqlite', 'node']], expect: { add: ['sqlite'], remove: ['js', 'web'] } },
      { args: [[], ['b', 'a', 'b']], expect: { add: ['a', 'b'], remove: [] } },
      { args: [['x'], ['x']], expect: { add: [], remove: [] } },
      { args: [['z', 'y'], []], expect: { add: [], remove: ['y', 'z'] } },
    ],
    hints: ['Two sets, two filters.', "`const cur = new Set(current), nxt = new Set(next)`; `add` is `[...nxt].filter((t) => !cur.has(t)).sort()` and `remove` the reverse."],
    explanation: 'Sets make each membership test cheap and drop duplicates for free. Sorting gives a stable result, which keeps audit logs and tests readable.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'create-tag-tables',
    title: 'Create the tag tables',
    prompt: 'Export `createTagTables(db)`. `posts` exists. Create `tags(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE)` and `post_tags(post_id, tag_id)`: both required, `post_id` referencing `posts(id)` with `ON DELETE CASCADE`, `tag_id` referencing `tags(id)`, and a composite primary key on the pair.',
    starter: S('createTagTables(db)'),
    solution: `export function createTagTables(db) {
  db.exec(\`
    CREATE TABLE tags(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
    CREATE TABLE post_tags(
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      tag_id INTEGER NOT NULL REFERENCES tags(id),
      PRIMARY KEY(post_id, tag_id)
    );
  \`);
}`,
    tests: [
      t('names are unique', `${has('createTagTables')} ${P(['tags', 'post_tags', 'comments'])} mod.createTagTables(db); db.prepare("INSERT INTO tags(name) VALUES ('sql')").run(); assert.throws(() => db.prepare("INSERT INTO tags(name) VALUES ('sql')").run(), /UNIQUE/); assert.throws(() => db.prepare('INSERT INTO tags(name) VALUES (NULL)').run());`),
      t('a link exists once', `${has('createTagTables')} ${P(['tags', 'post_tags', 'comments'])} mod.createTagTables(db); const p = addPost(); db.prepare("INSERT INTO tags(name) VALUES ('sql')").run(); db.prepare('INSERT INTO post_tags(post_id, tag_id) VALUES (?, 1)').run(p); assert.throws(() => db.prepare('INSERT INTO post_tags(post_id, tag_id) VALUES (?, 1)').run(p)); assert.throws(() => db.prepare('INSERT INTO post_tags(post_id, tag_id) VALUES (?, 99)').run(p), /FOREIGN KEY/);`),
      t('deleting a post removes its links', `${has('createTagTables')} ${P(['tags', 'post_tags', 'comments'])} mod.createTagTables(db); const p = addPost(); db.prepare("INSERT INTO tags(name) VALUES ('sql')").run(); db.prepare('INSERT INTO post_tags(post_id, tag_id) VALUES (?, 1)').run(p); db.prepare('DELETE FROM posts WHERE id = ?').run(p); assert.equal(count('post_tags'), 0); assert.equal(count('tags'), 1);`),
    ],
    hints: ['`db.exec` can run two statements at once.', 'The composite key goes at the end: `PRIMARY KEY(post_id, tag_id)`.'],
    explanation: 'The unique name keeps one row per tag, the composite key keeps one row per link, and the cascade keeps links from outliving their post. Tags themselves survive, since other posts may use them.',
    skills: ['schema-design'],
  }),
  parsonsEx({
    slug: 'parsons-set-tags',
    title: 'Replace tags atomically',
    prompt: 'Arrange the transaction that replaces a post\'s tags so a failure leaves the old tags in place.',
    lines: [
      "db.exec('BEGIN');",
      'try {',
      '  const ids = names.map(tagIdFor); // INSERT OR IGNORE, then look up the id',
      '  removeLinksExcept(postId, ids);',
      '  for (const id of ids) link.run(postId, id);',
      "  db.exec('COMMIT');",
      '} catch (err) {',
      "  db.exec('ROLLBACK');",
      '  throw err;',
      '}',
    ],
    hints: ['You need the wanted ids before you can delete the others.'],
    explanation: 'Resolve the tag ids, delete links that are not wanted, insert the wanted ones, and commit. If any step throws, the rollback restores the previous links, so readers never see a half-updated tag list.',
  }),
  codeEx({
    slug: 'set-post-tags',
    title: 'Set a post\'s tags',
    prompt: 'Export `setPostTags(db, postId, names)`. `names` are already normalized (they may repeat). Return `null` if the post does not exist. Otherwise, in one transaction: create missing tags (`INSERT OR IGNORE`), delete this post\'s links to tags not in the list, and link every wanted tag. Return the unique names sorted. On error, roll back and rethrow.',
    starter: S('setPostTags(db, postId, names)'),
    solution: `export function setPostTags(db, postId, names) {
  if (!db.prepare('SELECT 1 FROM posts WHERE id = ?').get(postId)) return null;
  const wanted = [...new Set(names)];
  db.exec('BEGIN');
  try {
    const ids = wanted.map((n) => {
      db.prepare('INSERT OR IGNORE INTO tags(name) VALUES (?)').run(n);
      return db.prepare('SELECT id FROM tags WHERE name = ?').get(n).id;
    });
    const marks = ids.map(() => '?').join(', ');
    db.prepare('DELETE FROM post_tags WHERE post_id = ?' + (ids.length ? ' AND tag_id NOT IN (' + marks + ')' : '')).run(postId, ...ids);
    for (const id of ids) db.prepare('INSERT OR IGNORE INTO post_tags(post_id, tag_id) VALUES (?, ?)').run(postId, id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return wanted.sort();
}`,
    tests: [
      t('links tags', `${has('setPostTags')} ${BLOG} const p = addPost(); assert.deepStrictEqual(mod.setPostTags(db, p, ['sql', 'node', 'sql']), ['node', 'sql']); assert.equal(count('post_tags', 'post_id = ' + p), 2);`),
      t('replaces only what changed', `${has('setPostTags')} ${BLOG} const p = addPost(); const q = addPost(); tagPost(p, 'js', 'node'); tagPost(q, 'js'); mod.setPostTags(db, p, ['node', 'sqlite']); const names = db.prepare('SELECT t.name FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.post_id = ? ORDER BY t.name').all(p).map((r) => r.name); assert.deepStrictEqual(names, ['node', 'sqlite']); assert.equal(count('post_tags', 'post_id = ' + q), 1); assert.equal(count('tags', "name = 'js'"), 1);`),
      t('empty list clears links', `${has('setPostTags')} ${BLOG} const p = addPost(); tagPost(p, 'a', 'b'); assert.deepStrictEqual(mod.setPostTags(db, p, []), []); assert.equal(count('post_tags'), 0);`),
      t('missing post', `${has('setPostTags')} ${BLOG} assert.equal(mod.setPostTags(db, 42, ['x']), null); assert.equal(count('tags'), 0);`),
      t('rolls back on failure', `${has('setPostTags')} ${BLOG} db.exec("CREATE TRIGGER boom BEFORE INSERT ON post_tags WHEN (SELECT name FROM tags WHERE id = NEW.tag_id) = 'boom' BEGIN SELECT RAISE(ABORT, 'boom'); END;"); const p = addPost(); tagPost(p, 'a'); assert.throws(() => mod.setPostTags(db, p, ['x', 'boom']), /boom/); const names = db.prepare('SELECT t.name FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.post_id = ?').all(p).map((r) => r.name); assert.deepStrictEqual(names, ['a']); ${USABLE}`),
    ],
    hints: ['Dedupe with a `Set` first.', 'With no wanted tags, the DELETE has no `NOT IN` part.', 'Wrap every write in one BEGIN / COMMIT.'],
    explanation: 'Resolving names to ids, pruning stale links and adding new ones in a single transaction makes the tag list change all at once. Generating one placeholder per id keeps the `NOT IN` list parameterized however many tags there are.',
    skills: ['sql-transactions', 'injection-defense'],
  }),
  spotEx({
    slug: 'spot-tag-count',
    title: 'Ghost tag uses',
    prompt: 'The admin tag list shows `uses = 1` for a tag that no post uses. Every other count is right. Click the faulty line.',
    code: code`
      SELECT t.name, COUNT(*) AS uses
      FROM tags t
      LEFT JOIN post_tags pt ON pt.tag_id = t.id
      GROUP BY t.id
      ORDER BY t.name`,
    bugLines: [1],
    hints: ['What does a LEFT JOIN produce for a tag with no links?'],
    explanation: 'The `LEFT JOIN` keeps the unused tag as one row with `NULL` link columns, and `COUNT(*)` counts that row. `COUNT(pt.post_id)` counts only non-null values and gives 0.',
    skills: ['debugging', 'sql-aggregation'],
  }),
  codeEx({
    slug: 'tag-cloud',
    title: 'Tag cloud',
    prompt: 'Export `tagCloud(db)`: `[{ name, count }]` counting **published** posts per tag. Leave out tags with no published posts. Order by count descending, then name.',
    starter: S('tagCloud(db)'),
    solution: `export function tagCloud(db) {
  return db.prepare(
    'SELECT t.name, COUNT(*) AS count FROM tags t ' +
    'JOIN post_tags pt ON pt.tag_id = t.id ' +
    'JOIN posts p ON p.id = pt.post_id ' +
    "WHERE p.status = 'published' GROUP BY t.id ORDER BY count DESC, t.name"
  ).all().map((r) => ({ name: r.name, count: r.count }));
}`,
    tests: [
      t('counts published posts only', `${has('tagCloud')} ${TAGGED} assert.deepStrictEqual(plain(mod.tagCloud(db)), [{ name: 'sql', count: 3 }, { name: 'joins', count: 2 }, { name: 'node', count: 2 }, { name: 'beginner', count: 1 }]);`),
      t('tags used only by drafts are hidden', `${has('tagCloud')} ${BLOG} const d = addPost({ status: 'draft' }); tagPost(d, 'secret'); assert.deepStrictEqual(plain(mod.tagCloud(db)), []);`),
      t('ties sort by name; draft-only tags are left out', `${has('tagCloud')} ${BLOG} const a = addPost({ status: 'published', publishedAt: 1 }); const b = addPost({ status: 'published', publishedAt: 2 }); const d = addPost({ status: 'draft' }); tagPost(a, 'zeta', 'alpha'); tagPost(b, 'zeta', 'beta'); tagPost(d, 'alpha', 'hidden'); assert.deepStrictEqual(plain(mod.tagCloud(db)), [{ name: 'zeta', count: 2 }, { name: 'alpha', count: 1 }, { name: 'beta', count: 1 }]);`),
    ],
    hints: ['Inner joins drop tags with no matching published post.', "Join `tags` to `post_tags` to `posts` with `WHERE posts.status = 'published'`, `GROUP BY` the tag name, and `ORDER BY count DESC, name`."],
    explanation: 'Inner joins plus a status filter count exactly what readers can see. A draft tagged `secret` must not leak through the public tag cloud.',
    skills: ['sql-joins', 'sql-aggregation'],
  }),
  fillEx({
    slug: 'fill-posts-for-tag',
    title: 'Posts for a tag',
    prompt: 'Complete the query behind `/tags/:name`.',
    template: "SELECT p.id, p.title FROM posts p\n___ post_tags pt ON pt.post_id = p.id\nJOIN tags t ON t.id = pt.___\nWHERE t.name = ___ AND p.status = 'published'",
    blanks: [['JOIN', 'INNER JOIN', 'join', 'inner join'], ['tag_id'], ['?']],
    hints: ['The tag name comes from the URL, so it is bound.'],
    explanation: 'Two joins walk from posts through the link table to tags. The tag name comes from the URL, so it goes through a `?` placeholder.',
    skills: ['sql-joins'],
  }),
  codeEx({
    slug: 'posts-with-all-tags',
    title: 'Challenge: posts with every tag',
    difficulty: 3,
    prompt: 'Export `postsWithAllTags(db, names)`: published posts that carry **every** tag in `names` (duplicates in `names` count once). Return `[{ id, title, slug }]` ordered by `published_at` descending, then id descending. An empty list returns `[]`. Use one query with a placeholder per name; do not paste names into SQL.',
    starter: S('postsWithAllTags(db, names)'),
    solution: `export function postsWithAllTags(db, names) {
  const wanted = [...new Set(names)];
  if (!wanted.length) return [];
  const marks = wanted.map(() => '?').join(', ');
  return db.prepare(
    'SELECT p.id, p.title, p.slug FROM posts p ' +
    'JOIN post_tags pt ON pt.post_id = p.id JOIN tags t ON t.id = pt.tag_id ' +
    "WHERE p.status = 'published' AND t.name IN (" + marks + ') ' +
    'GROUP BY p.id HAVING COUNT(DISTINCT t.id) = ? ' +
    'ORDER BY p.published_at DESC, p.id DESC'
  ).all(...wanted, wanted.length).map((r) => ({ id: r.id, title: r.title, slug: r.slug }));
}`,
    tests: [
      t('one tag', `${has('postsWithAllTags')} ${TAGGED} assert.deepStrictEqual(mod.postsWithAllTags(db, ['node']).map((p) => p.slug), ['node-sql', 'node-streams']);`),
      t('every tag must match', `${has('postsWithAllTags')} ${TAGGED} assert.deepStrictEqual(plain(mod.postsWithAllTags(db, ['sql', 'joins'])), [{ id: p5, title: 'Node and SQL', slug: 'node-sql' }, { id: p2, title: 'SQL joins', slug: 'sql-joins' }]); assert.deepStrictEqual(mod.postsWithAllTags(db, ['sql', 'node', 'joins']).map((p) => p.slug), ['node-sql']);`),
      t('duplicates count once', `${has('postsWithAllTags')} ${TAGGED} assert.deepStrictEqual(mod.postsWithAllTags(db, ['beginner', 'beginner']).map((p) => p.slug), ['intro-sql']);`),
      t('empty and hostile input', `${has('postsWithAllTags')} ${TAGGED} assert.deepStrictEqual(mod.postsWithAllTags(db, []), []); assert.deepStrictEqual(mod.postsWithAllTags(db, ["sql' OR 1=1 --"]), []); assert.deepStrictEqual(mod.postsWithAllTags(db, ['sql', 'missing']), []);`),
    ],
    hints: ['Filter links to the wanted names, then group by post.', '`HAVING COUNT(DISTINCT t.id) = ?` keeps posts that matched them all.', 'Bind the count as the last parameter.'],
    explanation: 'Filtering to the wanted tags and then requiring the group to contain all of them is the standard "relational division" pattern. Every name and the count are bound, so a hostile tag name is just a string that matches nothing.',
    skills: ['sql-aggregation', 'injection-defense'],
  }),
  codeEx({
    slug: 'related-posts',
    title: 'Related posts',
    prompt: 'Export `relatedPosts(db, postId, limit)`: other **published** posts that share at least one tag with `postId`. Return `[{ id, slug, shared }]` where `shared` is the number of tags in common, ordered by `shared` descending, then `published_at` descending, then id descending, at most `limit` rows.',
    starter: S('relatedPosts(db, postId, limit)'),
    solution: `export function relatedPosts(db, postId, limit) {
  return db.prepare(
    'SELECT p.id, p.slug, COUNT(*) AS shared FROM post_tags mine ' +
    'JOIN post_tags other ON other.tag_id = mine.tag_id AND other.post_id <> mine.post_id ' +
    'JOIN posts p ON p.id = other.post_id ' +
    "WHERE mine.post_id = ? AND p.status = 'published' " +
    'GROUP BY p.id ORDER BY shared DESC, p.published_at DESC, p.id DESC LIMIT ?'
  ).all(postId, limit).map((r) => ({ id: r.id, slug: r.slug, shared: r.shared }));
}`,
    tests: [
      t('ranks by shared tags', `${has('relatedPosts')} ${TAGGED} assert.deepStrictEqual(plain(mod.relatedPosts(db, p2, 5)), [{ id: p5, slug: 'node-sql', shared: 2 }, { id: p1, slug: 'intro-sql', shared: 1 }]);`),
      t('respects the limit and skips drafts', `${has('relatedPosts')} ${TAGGED} assert.deepStrictEqual(mod.relatedPosts(db, p3, 1).map((r) => r.slug), ['node-sql']); assert.ok(!mod.relatedPosts(db, p5, 10).some((r) => r.slug === 'draft-sql'));`),
      t('no tags, no related posts', `${has('relatedPosts')} ${TAGGED} const lonely = addPost({ status: 'published', publishedAt: 9 }); assert.deepStrictEqual(mod.relatedPosts(db, lonely, 5), []);`),
    ],
    hints: ['Join `post_tags` to itself on `tag_id`.', 'Exclude the post itself in the join condition.'],
    explanation: 'A self-join on the link table pairs each of this post\'s tags with every other post that has the same tag; grouping counts the overlaps. It is the same group-and-count technique as the challenge, aimed at similarity instead of an exact match.',
    reviewOf: ref(M, 'tags', 'posts-with-all-tags'),
    skills: ['sql-joins', 'sql-aggregation'],
  }),
]);

// ---------- Lesson 2: search & archives ----------

const POSTS5 = `${BLOG} for (const [slug, at] of [['a', 500], ['b', 400], ['c', 400], ['d', 300], ['e', 100]]) addPost({ slug, status: 'published', publishedAt: at }); addPost({ slug: 'draft', status: 'draft' });`;

const search = lesson('search', 'Search & Archives', `
## Helping readers find posts

A blog needs three ways in: **search**, **archives** by month, and **paged lists**. This lesson builds each one.

### Search, two ways

For a small blog, a simple scored search in JavaScript is enough and easy to reason about:

1. **Tokenize** the query: lowercase, strip accents, split on anything that is not a letter or digit, drop stopwords like "the" and "and", and remove duplicates.
2. **Score** each published post: a title hit is worth 3, a tag hit 2, and each body occurrence 1 (capped at 5 per term so one long post cannot win by repetition).
3. Keep posts that contain **every** term, sort by score, newest first on ties.

In SQL, the quick version is \`LIKE '%term%'\`. The catch: \`%\` and \`_\` are wildcards, so a search for \`100%\` would match \`100 days\`. Escape them and declare the escape character:

\`\`\`js
const pattern = '%' + q.replace(/[!%_]/g, (c) => '!' + c) + '%';
db.prepare("SELECT id, title FROM posts WHERE title LIKE ? ESCAPE '!'").all(pattern);
\`\`\`

### Worked example: keyset pagination

Offset paging (\`LIMIT 10 OFFSET 40\`) is simple, but the database still walks past 40 rows, and a post published while someone is paging shifts every page by one. **Keyset** (cursor) paging remembers where the last page ended:

\`\`\`sql
SELECT id, slug, published_at FROM posts
WHERE status = 'published'
  AND (published_at < ? OR (published_at = ? AND id < ?))
ORDER BY published_at DESC, id DESC
LIMIT ?
\`\`\`

Bind the last row's \`published_at\` twice and its \`id\` once. The \`id\` tiebreak matters: two posts published at the same millisecond would otherwise be skipped or repeated. Ask for \`limit + 1\` rows. If you get the extra one, there is a next page, and its cursor is built from the last row you **return**, not the extra one.

### Common mistakes

- Forgetting \`ESCAPE\`, or escaping without declaring it.
- Ordering by \`published_at\` alone, so ties shuffle between pages.
- Building the next cursor from the extra row, which skips one post.
- Grouping archives by local time on a server whose timezone may change. Use UTC.
`, [
  quiz({
    slug: 'quiz-like-escape',
    prompt: 'A reader searches for `100%`. Without escaping, the query uses `LIKE \'%100%%\'`. What goes wrong?',
    options: [
      'The `%` in the query is a wildcard, so posts containing just "100" (like "100 days") match too',
      'SQLite throws a syntax error',
      'Nothing; `%%` is an escaped percent sign in SQL, so LIKE treats the user\'s text as a literal string',
      'Only posts ending with a percent sign match',
    ],
    answer: 0,
    hints: ['In LIKE, `%` means "any characters".'],
    explanation: 'User text inside a LIKE pattern is still pattern syntax. Escaping `%` and `_` (and the escape character itself) and adding `ESCAPE` makes them match literally.',
    skills: ['injection-defense'],
  }),
  outputEx({
    slug: 'output-tokenize',
    prompt: 'Predict exactly what this prints.',
    code: code`
      const STOP = new Set(['the', 'and', 'of']);
      function tokenize(text) {
        const out = [];
        for (const w of text.toLowerCase().split(/[^a-z0-9]+/)) {
          if (w && !STOP.has(w) && !out.includes(w)) out.push(w);
        }
        return out;
      }
      console.log(tokenize('The Art of SQL, and the art of Node.js'));
      console.log(tokenize('  --  '));
    `,
    hints: ['Splitting a string that starts with a separator produces an empty first item.'],
    explanation: 'Lowercasing makes `Art` and `art` the same token, so it appears once. `Node.js` splits into `node` and `js`. A string of only separators produces nothing but empty strings, which are skipped.',
  }),
  fnEx({
    slug: 'tokenize',
    title: 'Tokenize a query',
    prompt: 'Export `tokenize(text)`. Strip accents (NFD, then remove `\\u0300-\\u036f`), lowercase, split on runs of non `a-z0-9`, drop empty strings and the stopwords `a an the and or of to in is for`, and remove duplicates keeping first-seen order.',
    fn: 'tokenize',
    starter: S('tokenize(text)'),
    solution: TOKENIZE,
    cases: [
      { args: ['The Quick, quick fox!'], expect: ['quick', 'fox'] },
      { args: ['Node.js and SQLite'], expect: ['node', 'js', 'sqlite'] },
      { args: ['Café in Paris'], expect: ['cafe', 'paris'] },
      { args: ['a an the'], expect: [] },
      { args: [''], expect: [] },
    ],
    hints: ['Normalize before lowercasing and splitting.', "`text.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/)`, then filter out empty strings, stopwords and repeats."],
    explanation: 'Tokenizing the query and the documents the same way is what makes matching work: `Café` in a post and `cafe` in a search become the same token. Stopwords would match almost everything, so they are dropped.',
  }),
  stepsEx({
    slug: 'worked-score',
    title: 'Scoring a post',
    prompt: 'Score this post for the terms `["sql", "joins"]`: title `"SQL joins explained"`, tags `["sql"]`, body `"A join combines rows. SQL joins are everywhere in SQL."`. Rules: title hit +3, tag hit +2, each body occurrence +1 (max 5 per term).',
    steps: [
      { text: 'Term `sql`: the title words are `["sql", "joins", "explained"]`, so +3. The tags include `sql`, so +2.',
        question: 'How many times does `sql` appear among the body words?', options: ['2', '1', '3'], answer: 0 },
      { text: 'The body words include `sql` twice, so +2. Total for `sql`: 3 + 2 + 2 = 7. Now `joins`.',
        question: 'What does `joins` add?', options: ['3 (title) + 0 (tags) + 1 (body) = 4', '3 + 2 + 2 = 7', '0, because the tag is missing'], answer: 0 },
      { text: '`joins` is in the title (+3), not in the tags, and appears once in the body (`join` is a different token). So it adds 4.',
        question: 'What is the final score?', options: ['11', '7', '14'], answer: 0 },
      { text: 'The score is 7 + 4 = 11. Note that `join` did not count for `joins`: this tokenizer does no stemming, which is a reasonable limit for a small blog.' },
    ],
    hints: ['Score each term separately, then add.'],
    explanation: 'Weighting title and tag hits above body text matches what readers mean: a post titled after the query is probably the best answer. The cap keeps a long, repetitive post from dominating.',
  }),
  fnEx({
    slug: 'score-post',
    title: 'Score a post',
    prompt: 'Export `scorePost(post, terms)`. `post` is `{ title, tags, body }`; `terms` are already tokenized. For each term: +3 if the lowercased title, split on non `a-z0-9`, contains it; +2 if `tags` contains it; plus the number of times it appears among the lowercased body words, capped at 5.',
    fn: 'scorePost',
    starter: S('scorePost(post, terms)'),
    solution: SCORE_POST,
    cases: [
      { args: [{ title: 'SQL joins explained', tags: ['sql'], body: 'A join combines rows. SQL joins are everywhere in SQL.' }, ['sql', 'joins']], expect: 11 },
      { args: [{ title: 'Streams', tags: [], body: 'node node node node node node node' }, ['node']], expect: 5 },
      { args: [{ title: 'Hello', tags: ['intro'], body: '' }, ['intro']], expect: 2 },
      { args: [{ title: 'Hello', tags: [], body: 'nothing' }, ['sql']], expect: 0 },
    ],
    hints: ['Split title and body into word arrays once, outside the loop.', "Precompute `titleWords` and `bodyWords` arrays; per term add 3 for a title hit, 2 for a tag hit, and `bodyWords.filter((w) => w === term).length`."],
    explanation: 'Each signal has its own weight, and the body count is capped. Splitting once and reusing the arrays keeps the function linear in the size of the post.',
  }),
  fnEx({
    slug: 'search-posts',
    title: 'Search posts',
    prompt: 'Export `searchPosts(posts, query)` (include `tokenize` and `scorePost`). Posts are `{ id, title, tags, body, status, publishedAt }`. Tokenize the query; no tokens → `[]`. Keep published posts where **every** term appears in the title words, the tags, or the body words. Return their ids sorted by score descending, then `publishedAt` descending.',
    fn: 'searchPosts',
    starter: S('searchPosts(posts, query)'),
    solution: `${TOKENIZE}

${SCORE_POST}

export function searchPosts(posts, query) {
  const terms = tokenize(query);
  if (!terms.length) return [];
  const words = (s) => s.toLowerCase().split(/[^a-z0-9]+/);
  return posts
    .filter((p) => p.status === 'published')
    .filter((p) => {
      const all = new Set([...words(p.title), ...p.tags, ...words(p.body)]);
      return terms.every((term) => all.has(term));
    })
    .map((p) => ({ id: p.id, score: scorePost(p, terms), at: p.publishedAt }))
    .sort((a, b) => b.score - a.score || b.at - a.at)
    .map((x) => x.id);
}`,
    cases: [
      { args: [[
        { id: 1, title: 'Intro to SQL', tags: ['sql'], body: 'Tables and rows.', status: 'published', publishedAt: 100 },
        { id: 2, title: 'Node tips', tags: ['node'], body: 'Use SQL with node:sqlite.', status: 'published', publishedAt: 200 },
        { id: 3, title: 'SQL drafts', tags: ['sql'], body: 'Secret.', status: 'draft', publishedAt: null },
      ], 'sql'], expect: [1, 2] },
      { args: [[
        { id: 1, title: 'Intro to SQL', tags: ['sql'], body: 'Tables and rows.', status: 'published', publishedAt: 100 },
        { id: 2, title: 'Node tips', tags: ['node'], body: 'Use SQL with node:sqlite.', status: 'published', publishedAt: 200 },
      ], 'SQL and Node'], expect: [2] },
      { args: [[
        { id: 1, title: 'One', tags: [], body: 'cache', status: 'published', publishedAt: 100 },
        { id: 2, title: 'Two', tags: [], body: 'cache', status: 'published', publishedAt: 300 },
      ], 'cache'], expect: [2, 1] },
      { args: [[{ id: 1, title: 'The', tags: [], body: '', status: 'published', publishedAt: 1 }], 'the and'], expect: [] },
    ],
    hints: ['Filter by status, then by "every term appears somewhere", then score and sort.', "A term matches when it is in the title words, the tags or the body words. Sort the survivors by score descending, then `publishedAt` descending, and return their ids."],
    explanation: 'Requiring every term makes multi-word searches narrow the results the way readers expect. Ties on score fall back to recency so fresh posts surface first.',
    skills: ['data-transformation'],
  }),
  spotEx({
    slug: 'spot-like-escape',
    title: 'Percent matches everything',
    prompt: 'Searching titles for `100%` also returns "100 days of code", and searching for `_` returns every post. Click the faulty line.',
    code: code`
      function searchTitles(db, q) {
        const escaped = q.replace(/[!%_]/g, (c) => '!' + c);
        const pattern = '%' + q + '%';
        return db.prepare("SELECT id, title FROM posts WHERE title LIKE ? ESCAPE '!'").all(pattern);
      }`,
    bugLines: [3],
    hints: ['Which variable holds the escaped text?'],
    explanation: 'Line 3 builds the pattern from the raw query, so the escaping on line 2 is never used and `%` and `_` keep their wildcard meaning. It should wrap `escaped`.',
    skills: ['debugging', 'injection-defense'],
  }),
  codeEx({
    slug: 'search-db',
    title: 'Search in SQL',
    prompt: 'Export `searchDb(db, q)`. Trim `q`; empty → `[]`. Find **published** posts whose title or body contains `q` (case-insensitive `LIKE`), treating `%`, `_` and `!` in `q` literally (escape with `!` and `ESCAPE \'!\'`). Return `[{ id, title }]` by `published_at` descending, then id descending.',
    starter: S('searchDb(db, q)'),
    solution: `export function searchDb(db, q) {
  const term = q.trim();
  if (!term) return [];
  const pattern = '%' + term.replace(/[!%_]/g, (c) => '!' + c) + '%';
  return db.prepare(
    "SELECT id, title FROM posts WHERE status = 'published' AND (title LIKE ? ESCAPE '!' OR body_md LIKE ? ESCAPE '!') ORDER BY published_at DESC, id DESC"
  ).all(pattern, pattern).map((r) => ({ id: r.id, title: r.title }));
}`,
    tests: [
      t('matches title or body, published only', `${has('searchDb')} ${BLOG} const a = addPost({ title: 'Caching 101', status: 'published', publishedAt: 1 }); const b = addPost({ title: 'Other', body: 'all about CACHING', status: 'published', publishedAt: 2 }); addPost({ title: 'Caching draft', status: 'draft' }); assert.deepStrictEqual(plain(mod.searchDb(db, ' caching ')), [{ id: b, title: 'Other' }, { id: a, title: 'Caching 101' }]);`),
      t('wildcards are literal', `${has('searchDb')} ${BLOG} addPost({ title: '100 days of code', status: 'published', publishedAt: 1 }); const p = addPost({ title: 'Give 100%', status: 'published', publishedAt: 2 }); addPost({ title: 'snake_case tips', status: 'published', publishedAt: 3 }); assert.deepStrictEqual(mod.searchDb(db, '100%').map((r) => r.id), [p]); assert.deepStrictEqual(mod.searchDb(db, 'e_c').map((r) => r.title), ['snake_case tips']); assert.deepStrictEqual(mod.searchDb(db, 'wow!'), []);`),
      t('empty and hostile queries', `${has('searchDb')} ${BLOG} addPost({ title: 'Hi', status: 'published', publishedAt: 1 }); assert.deepStrictEqual(mod.searchDb(db, '   '), []); assert.deepStrictEqual(mod.searchDb(db, "' OR 1=1 --"), []);`),
    ],
    hints: ['Escape `!` too, since it is the escape character.', 'Bind the same pattern twice.'],
    explanation: 'Escaping turns every wildcard in the query into a literal character, and the placeholder keeps quotes harmless. `LIKE` is case-insensitive for ASCII in SQLite, which suits a simple search box.',
    skills: ['injection-defense'],
  }),
  fillEx({
    slug: 'fill-archive-month',
    title: 'Archive month key',
    prompt: 'Complete the line that turns a `publishedAt` timestamp (ms) into a `"YYYY-MM"` archive key in UTC.',
    template: 'const month = new Date(post.publishedAt).___().slice(0, ___);',
    blanks: [['toISOString'], ['7']],
    hints: ['The ISO format starts `2026-03-05T...`.'],
    explanation: '`toISOString()` is always UTC and always starts with `YYYY-MM-DD`, so the first 7 characters are the month. Local-time methods would move posts between months depending on the server\'s timezone.',
  }),
  fnEx({
    slug: 'archive-by-month',
    title: 'Monthly archive',
    prompt: 'Export `archiveByMonth(posts)`. Posts are `{ slug, status, publishedAt }`. Group **published** posts by UTC month (`"YYYY-MM"`). Return `[{ month, count, slugs }]` with the newest month first and each month\'s slugs newest first.',
    fn: 'archiveByMonth',
    starter: S('archiveByMonth(posts)'),
    solution: `export function archiveByMonth(posts) {
  const groups = new Map();
  const sorted = posts.filter((p) => p.status === 'published').sort((a, b) => b.publishedAt - a.publishedAt);
  for (const p of sorted) {
    const month = new Date(p.publishedAt).toISOString().slice(0, 7);
    if (!groups.has(month)) groups.set(month, []);
    groups.get(month).push(p.slug);
  }
  return [...groups].map(([month, slugs]) => ({ month, count: slugs.length, slugs }));
}`,
    cases: [
      { args: [[
        { slug: 'jan-a', status: 'published', publishedAt: Date.UTC(2026, 0, 5) },
        { slug: 'mar-a', status: 'published', publishedAt: Date.UTC(2026, 2, 1) },
        { slug: 'jan-b', status: 'published', publishedAt: Date.UTC(2026, 0, 20) },
        { slug: 'draft', status: 'draft', publishedAt: null },
      ]], expect: [{ month: '2026-03', count: 1, slugs: ['mar-a'] }, { month: '2026-01', count: 2, slugs: ['jan-b', 'jan-a'] }] },
      { args: [[
        { slug: 'nye', status: 'published', publishedAt: Date.UTC(2025, 11, 31, 23, 59) },
        { slug: 'ny', status: 'published', publishedAt: Date.UTC(2026, 0, 1, 0, 1) },
      ]], expect: [{ month: '2026-01', count: 1, slugs: ['ny'] }, { month: '2025-12', count: 1, slugs: ['nye'] }] },
      { args: [[]], expect: [] },
    ],
    hints: ['Sort newest first before grouping; a `Map` keeps insertion order.', "`new Date(p.publishedAt).toISOString().slice(0, 7)` is the UTC month. Sort the published posts newest first, then push each slug into its month's Map entry."],
    explanation: 'Sorting first means both the months and the slugs inside each month come out newest first, because a `Map` remembers insertion order. UTC keys keep a post published at 23:59 on New Year\'s Eve in December wherever the server runs.',
    skills: ['data-transformation', 'timestamps'],
  }),
  parsonsEx({
    slug: 'parsons-next-cursor',
    title: 'Build the next cursor',
    prompt: 'The query fetched `limit + 1` rows. Arrange the lines that build the page and its next cursor.',
    lines: [
      'const rows = stmt.all(...params, limit + 1);',
      'const items = rows.slice(0, limit);',
      'const last = items[items.length - 1];',
      "const nextCursor = rows.length > limit ? last.published_at + ':' + last.id : null;",
      'return { items, nextCursor };',
    ],
    distractors: ['const items = rows.slice(0, limit + 1);'],
    hints: ['The extra row only tells you a next page exists.'],
    explanation: 'Return only `limit` rows and build the cursor from the last one you return. The distractor returns the extra row too, and the next page would then repeat or skip a post.',
  }),
  codeEx({
    slug: 'list-published',
    title: 'Challenge: keyset pagination',
    difficulty: 3,
    prompt: `Export \`listPublished(db, { limit = 10, cursor = null } = {})\`.

- \`cursor\` is \`null\` or a string \`"<published_at>:<id>"\` (digits only); anything else → \`{ ok: false, error: 'bad_cursor' }\`.
- \`limit\`: a non-integer becomes 10; clamp to 1..50.
- Return \`{ ok: true, items, nextCursor }\` where \`items\` are \`[{ id, slug, publishedAt }]\` of published posts ordered by \`published_at\` descending, then id descending, strictly after the cursor. \`nextCursor\` is built from the last returned item when more rows exist, else \`null\`.`,
    starter: S('listPublished(db, { limit = 10, cursor = null } = {})'),
    solution: `export function listPublished(db, { limit = 10, cursor = null } = {}) {
  let after = null;
  if (cursor !== null) {
    const m = /^(\\d+):(\\d+)$/.exec(String(cursor));
    if (!m) return { ok: false, error: 'bad_cursor' };
    after = { at: Number(m[1]), id: Number(m[2]) };
  }
  const n = Math.min(50, Math.max(1, Number.isInteger(limit) ? limit : 10));
  const where = after ? ' AND (published_at < ? OR (published_at = ? AND id < ?))' : '';
  const params = after ? [after.at, after.at, after.id] : [];
  const rows = db.prepare(
    "SELECT id, slug, published_at FROM posts WHERE status = 'published'" + where + ' ORDER BY published_at DESC, id DESC LIMIT ?'
  ).all(...params, n + 1);
  const items = rows.slice(0, n).map((r) => ({ id: r.id, slug: r.slug, publishedAt: r.published_at }));
  const last = items[items.length - 1];
  return { ok: true, items, nextCursor: rows.length > n ? last.publishedAt + ':' + last.id : null };
}`,
    tests: [
      t('first page', `${has('listPublished')} ${POSTS5} const r = mod.listPublished(db, { limit: 2 }); assert.deepStrictEqual(plain(r), { ok: true, items: [{ id: 1, slug: 'a', publishedAt: 500 }, { id: 3, slug: 'c', publishedAt: 400 }], nextCursor: '400:3' });`),
      t('paging visits every post once, ties included', `${has('listPublished')} ${POSTS5} const seen = []; let cursor = null; for (let i = 0; i < 10; i++) { const r = mod.listPublished(db, { limit: 2, cursor }); seen.push(...r.items.map((x) => x.slug)); cursor = r.nextCursor; if (!cursor) break; } assert.deepStrictEqual(seen, ['a', 'c', 'b', 'd', 'e']);`),
      t('last page has no cursor', `${has('listPublished')} ${POSTS5} assert.deepStrictEqual(plain(mod.listPublished(db, { limit: 2, cursor: '300:4' })), { ok: true, items: [{ id: 5, slug: 'e', publishedAt: 100 }], nextCursor: null });`),
      t('bad cursors and limits', `${has('listPublished')} ${POSTS5} assert.deepStrictEqual(mod.listPublished(db, { cursor: '1; DROP TABLE posts' }), { ok: false, error: 'bad_cursor' }); assert.deepStrictEqual(mod.listPublished(db, { cursor: 'abc:1' }), { ok: false, error: 'bad_cursor' }); assert.equal(mod.listPublished(db, { limit: 0 }).items.length, 1); assert.equal(mod.listPublished(db, { limit: 'x' }).items.length, 5); assert.equal(mod.listPublished(db).items.length, 5);`),
    ],
    hints: ['Parse and validate the cursor with a regex before touching SQL.', 'Fetch `n + 1` rows to know whether another page exists.', 'Bind `published_at` twice and `id` once for the tiebreak.'],
    explanation: 'The cursor encodes the exact position of the last row, and the `(published_at, id)` comparison continues strictly after it, so ties are neither skipped nor repeated even when new posts arrive. Validating the cursor shape first means a tampered cursor is rejected instead of reaching the query.',
    skills: ['pagination', 'crud-validation'],
  }),
  codeEx({
    slug: 'list-by-tag',
    title: 'Offset pages for a tag',
    prompt: 'Tag pages use numbered pages. Export `listByTag(db, tag, page = 1, perPage = 10)`. Count the published posts with that tag (`total`), compute `totalPages = max(1, ceil(total / perPage))`, and return `{ items, page, totalPages, total }` where `items` are `[{ id, slug }]` for that page (by `published_at` descending, then id descending), using `LIMIT ? OFFSET ?`. A page past the end has no items.',
    starter: S('listByTag(db, tag, page = 1, perPage = 10)'),
    solution: `export function listByTag(db, tag, page = 1, perPage = 10) {
  const from = 'FROM posts p JOIN post_tags pt ON pt.post_id = p.id JOIN tags t ON t.id = pt.tag_id ' +
    "WHERE t.name = ? AND p.status = 'published'";
  const total = db.prepare('SELECT COUNT(*) AS n ' + from).get(tag).n;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const items = db.prepare('SELECT p.id, p.slug ' + from + ' ORDER BY p.published_at DESC, p.id DESC LIMIT ? OFFSET ?')
    .all(tag, perPage, (page - 1) * perPage)
    .map((r) => ({ id: r.id, slug: r.slug }));
  return { items, page, totalPages, total };
}`,
    tests: [
      t('pages through a tag', `${has('listByTag')} ${TAGGED} assert.deepStrictEqual(plain(mod.listByTag(db, 'sql', 1, 2)), { items: [{ id: p5, slug: 'node-sql' }, { id: p2, slug: 'sql-joins' }], page: 1, totalPages: 2, total: 3 }); assert.deepStrictEqual(mod.listByTag(db, 'sql', 2, 2).items.map((x) => x.slug), ['intro-sql']);`),
      t('past the end and unknown tags', `${has('listByTag')} ${TAGGED} assert.deepStrictEqual(mod.listByTag(db, 'sql', 5, 2).items, []); assert.deepStrictEqual(plain(mod.listByTag(db, 'nope')), { items: [], page: 1, totalPages: 1, total: 0 });`),
      t('defaults, unknown tags, ties by id, and pages past the end', `${has('listByTag')} ${BLOG} const a = addPost({ slug: 'a', status: 'published', publishedAt: 5 }); const b = addPost({ slug: 'b', status: 'published', publishedAt: 5 }); const c = addPost({ slug: 'c', status: 'draft' }); tagPost(a, 'x'); tagPost(b, 'x'); tagPost(c, 'x'); assert.deepStrictEqual(plain(mod.listByTag(db, 'x')), { items: [{ id: b, slug: 'b' }, { id: a, slug: 'a' }], page: 1, totalPages: 1, total: 2 }); assert.deepStrictEqual(plain(mod.listByTag(db, 'nothing')), { items: [], page: 1, totalPages: 1, total: 0 }); assert.deepStrictEqual(plain(mod.listByTag(db, 'x', 3, 1)), { items: [], page: 3, totalPages: 2, total: 2 });`),
    ],
    hints: ['Share the FROM/WHERE text between the count and the page query.', 'OFFSET is `(page - 1) * perPage`.'],
    explanation: 'Numbered pages need a total, which costs a `COUNT(*)`, and they can shift when posts are added. That trade-off is acceptable for tag pages people jump around in, while the main feed uses the keyset version from the challenge.',
    reviewOf: ref(M, 'search', 'list-published'),
    skills: ['pagination', 'sql-joins'],
  }),
  flashcard({
    slug: 'card-keyset-vs-offset',
    front: 'Name two problems with `LIMIT 10 OFFSET 1000` that keyset (cursor) pagination avoids.',
    back: 'The database still walks past the 1000 skipped rows, so deep pages get slow. And rows inserted or deleted while paging shift every page, causing repeats or gaps. A cursor continues strictly after the last row seen.',
    explanation: 'Offset paging is fine for small, numbered pages; feeds and infinite scroll use cursors.',
  }),
]);

export default module_(M, 'Tags & Search', [tags, search]);
