import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, stepsEx, code } from '../_lib.mjs';
import { t, ref, S, has, BLOG, USABLE } from './_blog.mjs';

const M = 'comments';

const BUILD_THREAD = `export function buildThread(comments) {
  const sorted = [...comments].sort((a, b) => a.createdAt - b.createdAt || a.id - b.id);
  const nodes = new Map(sorted.map((c) => [c.id, { id: c.id, body: c.body, replies: [] }]));
  const roots = [];
  for (const c of sorted) {
    const parent = c.parentId == null ? undefined : nodes.get(c.parentId);
    (parent ? parent.replies : roots).push(nodes.get(c.id));
  }
  return roots;
}`;

const SPAM_SCORE = `export function spamScore(comment, bannedWords) {
  const body = comment.body;
  let score = 2 * (body.match(/https?:\\/\\//gi) || []).length;
  for (const word of bannedWords) {
    const escaped = word.replace(/[^a-zA-Z0-9]/g, (c) => '\\\\' + c);
    if (new RegExp('\\\\b' + escaped + '\\\\b', 'i').test(body)) score += 5;
  }
  const letters = body.replace(/[^a-zA-Z]/g, '');
  if (letters.length >= 10 && !/[a-z]/.test(letters)) score += 2;
  if (/(.)\\1{5,}/.test(body)) score += 1;
  return score;
}`;

// A published post (id 1) and a draft (id 2) for comment tests.
const POSTS = `${BLOG} const pub = addPost({ status: 'published', publishedAt: 1 }); const draft = addPost({ status: 'draft' });`;

// ---------- Lesson 1: threaded comments ----------

const threads = lesson('threads', 'Threaded Comments', `
## Comments that reply to comments

Readers reply to the post and to each other, so comments form a **tree**. The simplest way to store a tree in SQL is an **adjacency list**: every comment row points at its parent.

\`\`\`sql
CREATE TABLE comments(
  id          INTEGER PRIMARY KEY,
  post_id     INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  parent_id   INTEGER REFERENCES comments(id),   -- NULL for a top-level comment
  author_name TEXT NOT NULL,
  body        TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending'
              CHECK(status IN ('pending','approved','rejected','spam')),
  created_at  INTEGER NOT NULL
);
\`\`\`

Every new comment starts as \`pending\`; the next lesson builds the moderation that approves it. A reply must belong to the **same post** as its parent, and comments are only accepted on published posts.

### Worked example: flat rows to a tree

The database returns rows; the page needs nested replies. Two passes with a \`Map\` do it in linear time:

\`\`\`js
const nodes = new Map(rows.map((r) => [r.id, { id: r.id, body: r.body, replies: [] }]));
const roots = [];
for (const r of rows) {
  const parent = r.parentId == null ? undefined : nodes.get(r.parentId);
  (parent ? parent.replies : roots).push(nodes.get(r.id));
}
\`\`\`

The first pass creates every node, so the second pass can always find a parent no matter what order the rows arrived in. A reply whose parent is missing (deleted, or filtered out) falls back to the top level in this version. Later, for public pages, you will hide such orphans instead.

### Walking up with SQL

To find how deep a comment is, follow \`parent_id\` upward. SQL can do that with a **recursive common table expression**: a base row, then \`UNION ALL\` with a step that joins the table to the rows found so far.

### Common mistakes

- Looking parents up in the same pass that creates nodes, so replies listed before their parent get lost.
- Accepting a \`parentId\` from another post.
- Deleting a comment that has replies, which orphans the conversation. Redact it instead.
`, [
  quiz({
    slug: 'quiz-adjacency-list',
    prompt: 'Why does each comment row store a `parent_id` instead of the post storing one big nested JSON document of comments?',
    options: [
      'Each comment can be inserted, moderated and queried on its own, and SQL constraints apply to every row',
      'JSON cannot represent nested data',
      'SQLite forbids text columns longer than one comment, so a whole thread cannot be stored as one JSON value',
      'A parent_id makes comments load in a single row',
    ],
    answer: 0,
    hints: ['Think about two readers replying at the same moment.'],
    explanation: 'With one row per comment, adding a reply is a single insert and moderation is a single update. A nested document has to be read, modified and rewritten whole, so concurrent replies overwrite each other.',
  }),
  flashcard({
    slug: 'card-redact',
    front: 'A comment with replies is deleted. Why does the CMS replace it with `[deleted]` instead of removing the row?',
    back: 'The replies point at it through `parent_id`. Redacting keeps the conversation readable and the foreign keys valid; the placeholder is removed later once it has no replies left.',
    explanation: 'Removing the row would orphan the replies or break the foreign key, so the tree keeps a placeholder.',
  }),
  fnEx({
    slug: 'validate-comment',
    title: 'Validate a comment',
    prompt: 'Export `validateComment(input)`. Return `{ ok: true, value: { authorName, body, parentId } }` or `{ ok: false, errors }`. `authorName`: string, trimmed, 1-60 characters (`\'name must be 1-60 characters\'`). `body`: string, trimmed, 1-2000 characters (`\'comment must be 1-2000 characters\'`). `parentId`: missing or `null` becomes `null`; otherwise it must be a positive integer (`\'invalid parent\'`).',
    fn: 'validateComment',
    starter: S('validateComment(input)'),
    solution: `export function validateComment(input) {
  const errors = {};
  const authorName = typeof input.authorName === 'string' ? input.authorName.trim() : '';
  if (authorName.length < 1 || authorName.length > 60) errors.authorName = 'name must be 1-60 characters';
  const body = typeof input.body === 'string' ? input.body.trim() : '';
  if (body.length < 1 || body.length > 2000) errors.body = 'comment must be 1-2000 characters';
  const parentId = input.parentId ?? null;
  if (parentId !== null && !(Number.isInteger(parentId) && parentId > 0)) errors.parentId = 'invalid parent';
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { authorName, body, parentId } };
}`,
    cases: [
      { args: [{ authorName: ' Ada ', body: ' Great post! ' }], expect: { ok: true, value: { authorName: 'Ada', body: 'Great post!', parentId: null } } },
      { args: [{ authorName: 'Ben', body: 'Agreed', parentId: 4, status: 'approved' }], expect: { ok: true, value: { authorName: 'Ben', body: 'Agreed', parentId: 4 } } },
      { args: [{ authorName: '', body: '   ', parentId: '4' }], expect: { ok: false, errors: { authorName: 'name must be 1-60 characters', body: 'comment must be 1-2000 characters', parentId: 'invalid parent' } } },
      { args: [{ authorName: 'x'.repeat(61), body: 'ok', parentId: 0 }], expect: { ok: false, errors: { authorName: 'name must be 1-60 characters', parentId: 'invalid parent' } } },
    ],
    hints: ['`??` turns a missing parent into `null` without touching valid ids.', "Trim first, then check lengths; collect every error message before returning, and use `input.parentId ?? null` for the parent."],
    explanation: 'Comments are anonymous, public input, so every field is checked and anything unexpected (like a `status` in the request) is dropped. Whether the parent actually exists is a database question, answered when the comment is inserted.',
    skills: ['crud-validation'],
  }),
  stepsEx({
    slug: 'worked-build-thread',
    title: 'Building the tree',
    prompt: 'Rows arrive in this order: `[{ id: 3, parentId: 1 }, { id: 1, parentId: null }, { id: 2, parentId: 1 }]`. Their `createdAt` values put them in time order 1, 2, 3. Follow the two-pass build.',
    steps: [
      { text: 'Sort by `createdAt`, then id: the order becomes 1, 2, 3. Pass 1 creates a node `{ id, body, replies: [] }` for each and stores it in a `Map` by id.',
        question: 'In pass 2, where does comment 1 go?', options: ['Into `roots`, because its `parentId` is null', 'Into the replies of comment 3, the newest comment', 'It is skipped'], answer: 0 },
      { text: 'Comment 1 is top-level, so it goes into `roots`. Comment 2 has `parentId: 1`; `nodes.get(1)` finds the node created in pass 1.',
        question: 'What does `roots` look like after comment 3 is placed?', options: ['`[{ id: 1, replies: [{ id: 2 }, { id: 3 }] }]`', '`[{ id: 1 }, { id: 2 }, { id: 3 }]`', '`[{ id: 3, replies: [{ id: 1 }] }]`'], answer: 0 },
      { text: 'Both replies attach to comment 1, in time order. Because every node existed before pass 2 began, the original arrival order (3 before 1) did not matter.',
        question: 'A row `{ id: 9, parentId: 77 }` arrives, and 77 is not in the list. Where does it go?', options: ['Into `roots`', 'Nowhere; it throws', 'Into the replies of comment 1'], answer: 0 },
      { text: 'A missing parent falls back to the top level in `buildThread`, so the comment is not lost. The public thread in this lesson\'s later exercise makes a different choice and hides replies whose parent is not shown.' },
    ],
    hints: ['Pass 1 only creates nodes; pass 2 only links them.'],
    explanation: 'Separating creation from linking makes the result independent of row order, and the `Map` makes each parent lookup constant time.',
  }),
  fnEx({
    slug: 'build-thread',
    title: 'Build a comment tree',
    prompt: 'Export `buildThread(comments)`. Input rows are `{ id, parentId, body, createdAt }` in any order. Return top-level nodes `{ id, body, replies }`, with replies nested under their parents. Siblings are ordered by `createdAt`, then id. A comment whose parent is not in the list becomes top-level.',
    fn: 'buildThread',
    starter: S('buildThread(comments)'),
    solution: BUILD_THREAD,
    cases: [
      { args: [[{ id: 3, parentId: 1, body: 'c', createdAt: 30 }, { id: 1, parentId: null, body: 'a', createdAt: 10 }, { id: 2, parentId: 1, body: 'b', createdAt: 20 }]],
        expect: [{ id: 1, body: 'a', replies: [{ id: 2, body: 'b', replies: [] }, { id: 3, body: 'c', replies: [] }] }] },
      { args: [[{ id: 1, parentId: null, body: 'a', createdAt: 5 }, { id: 2, parentId: 1, body: 'b', createdAt: 6 }, { id: 3, parentId: 2, body: 'c', createdAt: 7 }, { id: 4, parentId: null, body: 'd', createdAt: 5 }]],
        expect: [{ id: 1, body: 'a', replies: [{ id: 2, body: 'b', replies: [{ id: 3, body: 'c', replies: [] }] }] }, { id: 4, body: 'd', replies: [] }] },
      { args: [[{ id: 9, parentId: 77, body: 'orphan', createdAt: 1 }]], expect: [{ id: 9, body: 'orphan', replies: [] }] },
      { args: [[]], expect: [] },
    ],
    hints: ['Sort a copy first.', 'Create all nodes before linking any of them.'],
    explanation: 'Sorting once fixes sibling order everywhere in the tree. Two passes with a `Map` handle replies that appear before their parents and keep the work linear in the number of comments.',
    skills: ['data-transformation', 'recursion'],
  }),
  spotEx({
    slug: 'spot-flatten-depth',
    title: 'Everything at the same indent',
    prompt: 'The comment list renders every reply at the same indent as its parent: `flattenThread` returns `depth: 0` for every comment. Click the faulty line.',
    code: code`
      function flattenThread(nodes, depth = 0, out = []) {
        for (const n of nodes) {
          out.push({ id: n.id, depth });
          flattenThread(n.replies, depth, out);
        }
        return out;
      }`,
    bugLines: [4],
    hints: ['How deep are the replies of a node at `depth`?'],
    explanation: 'Line 4 passes the same `depth` to the recursive call. Replies are one level deeper, so it should pass `depth + 1`.',
    skills: ['debugging', 'recursion'],
  }),
  fnEx({
    slug: 'flatten-thread',
    title: 'Flatten for rendering',
    prompt: 'Export `flattenThread(nodes)`. Walk the tree depth-first (a node, then its replies, then its next sibling) and return `[{ id, depth }]` with top-level comments at depth 0.',
    fn: 'flattenThread',
    starter: S('flattenThread(nodes)'),
    solution: `export function flattenThread(nodes, depth = 0, out = []) {
  for (const n of nodes) {
    out.push({ id: n.id, depth });
    flattenThread(n.replies, depth + 1, out);
  }
  return out;
}`,
    cases: [
      { args: [[{ id: 1, replies: [{ id: 2, replies: [{ id: 3, replies: [] }] }, { id: 4, replies: [] }] }, { id: 5, replies: [] }]],
        expect: [{ id: 1, depth: 0 }, { id: 2, depth: 1 }, { id: 3, depth: 2 }, { id: 4, depth: 1 }, { id: 5, depth: 0 }] },
      { args: [[]], expect: [] },
      { args: [[{"id":1,"replies":[{"id":2,"replies":[{"id":3,"replies":[]}]},{"id":4,"replies":[]}]},{"id":5,"replies":[]}]], expect: [{"id":1,"depth":0},{"id":2,"depth":1},{"id":3,"depth":2},{"id":4,"depth":1},{"id":5,"depth":0}], label: "edge: a deep branch, then its sibling, then the next thread" },
    ],
    hints: ['Recurse into `replies` right after pushing the node.', "Write `walk(list, depth)`: for each node push `{ id: node.id, depth }`, then `walk(node.replies ?? [], depth + 1)`."],
    explanation: 'Pre-order traversal produces exactly the order a reader sees on the page, and the depth tells the template how far to indent.',
    skills: ['recursion'],
  }),
  codeEx({
    slug: 'add-comment',
    title: 'Add a comment',
    prompt: 'Export `addComment(db, postId, input, now)`. `input` is validated `{ authorName, body, parentId }`. Unknown post → `{ ok: false, error: \'post_not_found\' }`; a post that is not published → `\'comments_closed\'`; a `parentId` that does not exist or belongs to another post → `\'bad_parent\'`. Otherwise insert a `pending` comment with `created_at = now` and return `{ ok: true, id }`.',
    starter: S('addComment(db, postId, input, now)'),
    solution: `export function addComment(db, postId, input, now) {
  const post = db.prepare('SELECT status FROM posts WHERE id = ?').get(postId);
  if (!post) return { ok: false, error: 'post_not_found' };
  if (post.status !== 'published') return { ok: false, error: 'comments_closed' };
  if (input.parentId !== null) {
    const parent = db.prepare('SELECT post_id FROM comments WHERE id = ?').get(input.parentId);
    if (!parent || parent.post_id !== postId) return { ok: false, error: 'bad_parent' };
  }
  const r = db.prepare("INSERT INTO comments(post_id, parent_id, author_name, body, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)")
    .run(postId, input.parentId, input.authorName, input.body, now);
  return { ok: true, id: Number(r.lastInsertRowid) };
}`,
    tests: [
      t('inserts a pending comment', `${has('addComment')} ${POSTS} const r = mod.addComment(db, pub, { authorName: 'Ada', body: 'Hi', parentId: null }, 77); assert.deepStrictEqual(r, { ok: true, id: 1 }); assert.deepStrictEqual(plain(db.prepare('SELECT post_id, parent_id, author_name, body, status, created_at FROM comments').get()), { post_id: pub, parent_id: null, author_name: 'Ada', body: 'Hi', status: 'pending', created_at: 77 });`),
      t('replies within the same post', `${has('addComment')} ${POSTS} const c = addComment(pub); const r = mod.addComment(db, pub, { authorName: 'Ben', body: 'Re', parentId: c }, 2); assert.equal(r.ok, true); assert.equal(db.prepare('SELECT parent_id FROM comments WHERE id = ?').get(r.id).parent_id, c);`),
      t('rejects bad targets', `${has('addComment')} ${POSTS} const other = addPost({ status: 'published', publishedAt: 2 }); const c = addComment(other); assert.deepStrictEqual(mod.addComment(db, pub, { authorName: 'A', body: 'x', parentId: c }, 1), { ok: false, error: 'bad_parent' }); assert.deepStrictEqual(mod.addComment(db, pub, { authorName: 'A', body: 'x', parentId: 999 }, 1), { ok: false, error: 'bad_parent' }); assert.deepStrictEqual(mod.addComment(db, draft, { authorName: 'A', body: 'x', parentId: null }, 1), { ok: false, error: 'comments_closed' }); assert.deepStrictEqual(mod.addComment(db, 404, { authorName: 'A', body: 'x', parentId: null }, 1), { ok: false, error: 'post_not_found' }); assert.equal(count('comments'), 1);`),
    ],
    hints: ['Check the post, then the parent, then insert.', 'Compare the parent\'s `post_id` with `postId`.'],
    explanation: 'The foreign key only proves the parent exists somewhere. Checking that it belongs to the same post stops a reply from showing up under the wrong article, and the status check closes comments on unpublished posts.',
    skills: ['crud-validation', 'authorization'],
  }),
  parsonsEx({
    slug: 'parsons-depth-cte',
    title: 'Walk up the thread',
    prompt: 'Arrange the recursive query that returns how deep comment `?` is (0 for a top-level comment).',
    lines: [
      'WITH RECURSIVE chain(id, parent_id, depth) AS (',
      '  SELECT id, parent_id, 0 FROM comments WHERE id = ?',
      '  UNION ALL',
      '  SELECT c.id, c.parent_id, chain.depth + 1',
      '  FROM comments c JOIN chain ON c.id = chain.parent_id',
      ')',
      'SELECT MAX(depth) AS depth FROM chain;',
    ],
    distractors: ['  FROM comments c JOIN chain ON c.parent_id = chain.id'],
    hints: ['The base row comes first, then UNION ALL, then the recursive step.'],
    explanation: 'The base case selects the comment itself at depth 0. Each step joins to the **parent** of the rows found so far, adding 1, until a top-level comment has no parent. The distractor walks down to replies instead of up.',
  }),
  codeEx({
    slug: 'comment-depth',
    title: 'Comment depth in SQL',
    prompt: 'Export `commentDepth(db, commentId)` using a recursive CTE that walks `parent_id` upward. Return 0 for a top-level comment, 1 for a reply, and so on, or `null` if the comment does not exist.',
    starter: S('commentDepth(db, commentId)'),
    solution: `export function commentDepth(db, commentId) {
  const row = db.prepare(
    'WITH RECURSIVE chain(id, parent_id, depth) AS (' +
    '  SELECT id, parent_id, 0 FROM comments WHERE id = ?' +
    '  UNION ALL' +
    '  SELECT c.id, c.parent_id, chain.depth + 1 FROM comments c JOIN chain ON c.id = chain.parent_id' +
    ') SELECT MAX(depth) AS depth FROM chain'
  ).get(commentId);
  return row.depth;
}`,
    tests: [
      t('depths', `${has('commentDepth')} ${POSTS} const a = addComment(pub); const b = addComment(pub, { parent: a }); const c = addComment(pub, { parent: b }); const d = addComment(pub, { parent: c }); assert.deepStrictEqual([a, b, c, d].map((id) => mod.commentDepth(db, id)), [0, 1, 2, 3]);`),
      t('missing comment', `${has('commentDepth')} ${POSTS} assert.equal(mod.commentDepth(db, 5), null);`),
      t('missing comments and separate threads', `${has('commentDepth')} ${BLOG} const p = addPost({ status: 'published', publishedAt: 1 }); const a = addComment(p); const b = addComment(p, { parent: a }); const other = addComment(p); assert.equal(mod.commentDepth(db, 999), null); assert.equal(mod.commentDepth(db, other), 0); assert.equal(mod.commentDepth(db, b), 1);`),
    ],
    hints: ['`MAX` over an empty set is NULL.', 'Join the next comment on `c.id = chain.parent_id`.'],
    explanation: 'The recursive CTE lets the database follow the parent chain in one query instead of one round trip per level. A depth check like this is how a CMS caps nesting before replies become unreadably narrow.',
    skills: ['recursion'],
  }),
  fillEx({
    slug: 'fill-reply-count',
    title: 'Count a subtree',
    prompt: 'Complete the query that counts every reply below comment `?`, at any depth.',
    template: 'WITH RECURSIVE sub(id) AS (\n  SELECT id FROM comments WHERE id = ?\n  ___ ALL\n  SELECT c.id FROM comments c JOIN sub ON c.___ = sub.id\n)\nSELECT COUNT(*) - 1 AS replies FROM sub',
    blanks: [['UNION', 'union'], ['parent_id']],
    hints: ['This time you walk **down** the tree.'],
    explanation: '`UNION ALL` joins the base row with each recursive step. Walking down means finding comments whose `parent_id` is a row already found. Subtracting 1 removes the starting comment itself.',
  }),
  codeEx({
    slug: 'approved-thread',
    title: 'The public thread',
    prompt: 'Export `approvedThread(db, postId)`. Load the post\'s **approved** comments ordered by `created_at`, then id, and nest them as `{ id, authorName, body, replies }`. A reply is shown only if its parent is shown: replies under a pending, rejected or spam comment are hidden, together with their own replies.',
    starter: S('approvedThread(db, postId)'),
    solution: `export function approvedThread(db, postId) {
  const rows = db.prepare("SELECT id, parent_id, author_name, body FROM comments WHERE post_id = ? AND status = 'approved' ORDER BY created_at, id").all(postId);
  const nodes = new Map(rows.map((r) => [r.id, { id: r.id, authorName: r.author_name, body: r.body, replies: [] }]));
  const roots = [];
  for (const r of rows) {
    if (r.parent_id === null) roots.push(nodes.get(r.id));
    else if (nodes.has(r.parent_id)) nodes.get(r.parent_id).replies.push(nodes.get(r.id));
  }
  return roots;
}`,
    tests: [
      t('nests approved comments', `${has('approvedThread')} ${POSTS} const a = addComment(pub, { author: 'Ada', body: 'Top', status: 'approved', at: 1 }); const b = addComment(pub, { parent: a, author: 'Ben', body: 'Re', status: 'approved', at: 2 }); const c = addComment(pub, { author: 'Cy', body: 'Second', status: 'approved', at: 3 }); assert.deepStrictEqual(plain(mod.approvedThread(db, pub)), [{ id: a, authorName: 'Ada', body: 'Top', replies: [{ id: b, authorName: 'Ben', body: 'Re', replies: [] }] }, { id: c, authorName: 'Cy', body: 'Second', replies: [] }]);`),
      t('hides subtrees under unapproved parents', `${has('approvedThread')} ${POSTS} const a = addComment(pub, { status: 'spam', at: 1 }); const b = addComment(pub, { parent: a, status: 'approved', at: 2 }); addComment(pub, { parent: b, status: 'approved', at: 3 }); const ok = addComment(pub, { status: 'approved', at: 4 }); addComment(pub, { parent: ok, status: 'pending', at: 5 }); assert.deepStrictEqual(mod.approvedThread(db, pub).map((n) => [n.id, n.replies.length]), [[ok, 0]]);`),
      t('only this post', `${has('approvedThread')} ${POSTS} const other = addPost({ status: 'published', publishedAt: 3 }); addComment(other, { status: 'approved' }); assert.deepStrictEqual(mod.approvedThread(db, pub), []);`),
    ],
    hints: ['Only attach a reply when its parent is in the approved map.', 'Hidden parents are never attached to `roots`, so their approved children vanish with them.'],
    explanation: 'Showing a reply whose parent was removed as spam would leak the context the moderator removed, or leave a confusing dangling answer. Attaching only to visible parents hides the whole subtree with one rule.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'delete-comment',
    title: 'Challenge: delete without breaking threads',
    difficulty: 3,
    prompt: `Export \`deleteComment(db, id)\`, all inside one transaction:

- Missing → \`'not_found'\`.
- If the comment has replies (any status), redact it: set \`body\` and \`author_name\` to \`'[deleted]'\`. Return \`'redacted'\`.
- Otherwise delete it. Then walk up: while the parent is a redacted placeholder (both fields \`'[deleted]'\`) that now has no replies, delete it too and continue with its parent. Return \`'removed'\`.
- On any error, roll back and rethrow.`,
    starter: S('deleteComment(db, id)'),
    solution: `export function deleteComment(db, id) {
  const row = db.prepare('SELECT id, parent_id FROM comments WHERE id = ?').get(id);
  if (!row) return 'not_found';
  const kids = (cid) => db.prepare('SELECT COUNT(*) AS n FROM comments WHERE parent_id = ?').get(cid).n;
  db.exec('BEGIN');
  try {
    if (kids(id) > 0) {
      db.prepare("UPDATE comments SET body = '[deleted]', author_name = '[deleted]' WHERE id = ?").run(id);
      db.exec('COMMIT');
      return 'redacted';
    }
    db.prepare('DELETE FROM comments WHERE id = ?').run(id);
    let parentId = row.parent_id;
    while (parentId !== null) {
      const p = db.prepare('SELECT id, parent_id, body, author_name FROM comments WHERE id = ?').get(parentId);
      if (!p || p.body !== '[deleted]' || p.author_name !== '[deleted]' || kids(p.id) > 0) break;
      db.prepare('DELETE FROM comments WHERE id = ?').run(p.id);
      parentId = p.parent_id;
    }
    db.exec('COMMIT');
    return 'removed';
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}`,
    tests: [
      t('a leaf is removed', `${has('deleteComment')} ${POSTS} const a = addComment(pub); assert.equal(mod.deleteComment(db, a), 'removed'); assert.equal(count('comments'), 0); assert.equal(mod.deleteComment(db, a), 'not_found');`),
      t('a parent is redacted', `${has('deleteComment')} ${POSTS} const a = addComment(pub, { author: 'Ada', body: 'Original' }); const b = addComment(pub, { parent: a }); assert.equal(mod.deleteComment(db, a), 'redacted'); assert.deepStrictEqual(plain(db.prepare('SELECT author_name, body FROM comments WHERE id = ?').get(a)), { author_name: '[deleted]', body: '[deleted]' }); assert.equal(count('comments', 'id = ' + b), 1);`),
      t('removing the last reply cleans up placeholders', `${has('deleteComment')} ${POSTS} const a = addComment(pub); const b = addComment(pub, { parent: a }); const c = addComment(pub, { parent: b }); mod.deleteComment(db, a); mod.deleteComment(db, b); assert.equal(mod.deleteComment(db, c), 'removed'); assert.equal(count('comments'), 0);`),
      t('a placeholder with other replies stays', `${has('deleteComment')} ${POSTS} const a = addComment(pub); const b = addComment(pub, { parent: a }); const c = addComment(pub, { parent: a }); mod.deleteComment(db, a); mod.deleteComment(db, b); assert.equal(count('comments'), 2); assert.equal(mod.deleteComment(db, c), 'removed'); assert.equal(count('comments'), 0);`),
      t('real parents are never removed', `${has('deleteComment')} ${POSTS} const a = addComment(pub, { body: 'Keep me' }); const b = addComment(pub, { parent: a }); mod.deleteComment(db, b); assert.equal(count('comments', 'id = ' + a), 1);`),
      t('rolls back on failure', `${has('deleteComment')} ${POSTS} const a = addComment(pub); const b = addComment(pub, { parent: a }); mod.deleteComment(db, a); db.exec("CREATE TRIGGER boom BEFORE DELETE ON comments WHEN OLD.id = " + a + " BEGIN SELECT RAISE(ABORT, 'boom'); END;"); assert.throws(() => mod.deleteComment(db, b), /boom/); assert.equal(count('comments'), 2); ${USABLE}`),
    ],
    hints: ['Count replies with `SELECT COUNT(*) ... WHERE parent_id = ?`.', 'After a hard delete, loop upward through `parent_id`.', 'Stop at the first parent that is real content or still has replies.'],
    explanation: 'Redacting keeps replies attached, and the upward cleanup removes placeholders once nobody needs them, so threads never fill with empty `[deleted]` shells. Doing it in one transaction means a failure halfway up the chain leaves the thread exactly as it was.',
    skills: ['sql-transactions', 'recursion'],
  }),
  fnEx({
    slug: 'prune-thread',
    title: 'Prune deleted leaves',
    prompt: 'Export `pruneThread(nodes)`. Nodes are `{ id, deleted, replies }`. Return a new tree where every node with `deleted: true` and no replies (after pruning its replies) is removed. Keep deleted nodes that still have replies. Never mutate the input.',
    fn: 'pruneThread',
    starter: S('pruneThread(nodes)'),
    solution: `export function pruneThread(nodes) {
  const out = [];
  for (const n of nodes) {
    const replies = pruneThread(n.replies);
    if (n.deleted && replies.length === 0) continue;
    out.push({ ...n, replies });
  }
  return out;
}`,
    cases: [
      { args: [[{ id: 1, deleted: true, replies: [{ id: 2, deleted: true, replies: [] }] }, { id: 3, deleted: false, replies: [] }]], expect: [{ id: 3, deleted: false, replies: [] }] },
      { args: [[{ id: 1, deleted: true, replies: [{ id: 2, deleted: false, replies: [] }, { id: 3, deleted: true, replies: [] }] }]], expect: [{ id: 1, deleted: true, replies: [{ id: 2, deleted: false, replies: [] }] }] },
      { args: [[{ id: 1, deleted: false, replies: [{ id: 2, deleted: true, replies: [{ id: 4, deleted: true, replies: [] }] }] }]], expect: [{ id: 1, deleted: false, replies: [] }] },
    ],
    hints: ['Prune the children first, then decide about the node.', "Map each node to `{ ...node, replies: pruneThread(node.replies ?? []) }`, then filter out the ones that are deleted and have no replies left."],
    explanation: 'Pruning bottom-up is the in-memory twin of the challenge\'s upward cleanup: a placeholder only survives while something below it is still worth showing. Building new objects keeps the original tree usable elsewhere.',
    reviewOf: ref(M, 'threads', 'delete-comment'),
    skills: ['recursion', 'immutability'],
  }),
]);

// ---------- Lesson 2: moderation ----------

const moderation = lesson('moderation', 'Moderation Queue', `
## Keeping comments useful

Open comment forms attract spam. This CMS uses three layers:

1. **Heuristic scoring** when a comment arrives. Links, banned words, all-caps shouting and long runs of the same character each add points.
2. **Triage** turns the score into a status: obvious spam goes straight to \`spam\`, trusted commenters (two or more approved comments before) skip the queue, and everyone else waits as \`pending\`.
3. A **moderation queue** where editors approve, reject, or mark spam, one at a time or in bulk.

Moderation decisions are a small state machine again:

| decision | allowed from | to |
|---|---|---|
| \`approve\` | pending | approved |
| \`reject\` | pending, approved | rejected |
| \`spam\` | pending, approved | spam |

### Worked example: scoring a comment

\`\`\`text
Comment: "BUY CHEAP PILLS NOW AT HTTP://A.EXAMPLE AND HTTP://B.EXAMPLE!!!!!!"
Banned words: ["pills"]
\`\`\`

Two links (the check ignores case): +4. The banned word \`pills\` appears as a whole word (case-insensitive): +5. The letters are all capitals and there are more than 10 of them: +2. Six \`!\` in a row: +1. Total **12**, which is at least 8, so triage marks it \`spam\` without bothering a human.

Whole-word matching matters. A plain \`includes('ass')\` flags "Great class!", which is a famous real-world failure (the "Scunthorpe problem"). A regex with \`\\b\` word boundaries avoids it.

### Common mistakes

- Matching banned words as substrings.
- Letting a trusted commenter's obvious spam through because trust is checked before score.
- Bulk actions that apply half the changes when one id fails. Use one transaction and roll back.
`, [
  quiz({
    slug: 'quiz-pending-default',
    prompt: 'Why do new comments from unknown commenters start as `pending` rather than `approved`?',
    options: [
      'So spam and abuse never appear publicly before a moderator or rule has looked at them',
      'Because SQLite cannot insert approved rows',
      'To make the comment form faster',
      'Because approved comments cannot be edited',
    ],
    answer: 0,
    hints: ['What is the cost of a spam link being public for an hour?'],
    explanation: 'Publishing first and cleaning up later means readers and search engines see the spam. Holding unknown commenters in a queue trades a short delay for a clean page, and trusted commenters skip the wait.',
  }),
  outputEx({
    slug: 'output-word-boundary',
    prompt: 'Predict exactly what this prints.',
    code: code`
      const body = 'Great class, thanks! Visit https://a.example or HTTP://b.example';
      console.log(body.toLowerCase().includes('ass'));
      console.log(/\\bass\\b/i.test(body));
      console.log((body.match(/https?:\\/\\//gi) || []).length);
      console.log(/(.)\\1{5,}/.test('nooooooo'));
    `,
    hints: ['`\\b` needs a change between a word character and a non-word character.'],
    explanation: '`includes` finds "ass" inside "class", a false positive. The `\\b` version needs word boundaries on both sides, so it does not match. The `i` flag lets the link counter catch the uppercase `HTTP://`. `(.)\\1{5,}` matches a character followed by five or more copies of itself.',
  }),
  fnEx({
    slug: 'count-links',
    title: 'Count links',
    prompt: 'Export `countLinks(body)`: how many times `http://` or `https://` appears, case-insensitively.',
    fn: 'countLinks',
    starter: S('countLinks(body)'),
    solution: `export function countLinks(body) {
  return (body.match(/https?:\\/\\//gi) || []).length;
}`,
    cases: [
      { args: ['no links here'], expect: 0 },
      { args: ['see https://a.example and http://b.example'], expect: 2 },
      { args: ['HTTPS://SHOUT.EXAMPLE'], expect: 1 },
      { args: ['https://x.example/?next=https://y.example'], expect: 2 },
    ],
    hints: ['`match` with the `g` flag returns all matches, or `null`.', "`(body.match(/https?:\\/\\//gi) ?? []).length` counts both schemes in any letter case."],
    explanation: 'Link count is the strongest single spam signal for blog comments. The `|| []` handles `match` returning `null` when nothing is found.',
  }),
  stepsEx({
    slug: 'worked-spam-score',
    title: 'Scoring step by step',
    prompt: 'Score `"Thanks! I wrote about this at https://my.example"` with banned words `["casino"]`. Rules: +2 per link, +5 per banned word present as a whole word, +2 if 10+ letters and none lowercase, +1 for a character repeated 6+ times in a row.',
    steps: [
      { text: 'Count links: one `https://`.',
        question: 'What is the score after links?', options: ['2', '1', '5'], answer: 0 },
      { text: 'One link gives +2. Banned words: `casino` does not appear.',
        question: 'Does the shouting rule apply?', options: ['No, the letters include lowercase', 'Yes, it starts with a capital', 'Yes, it has more than 10 letters in it'], answer: 0 },
      { text: 'There are lowercase letters, so no shouting points. No character repeats six times.',
        question: 'What status does triage give it for a first-time commenter?', options: ['pending (score 2 is below the spam threshold of 8)', 'spam', 'approved'], answer: 0 },
      { text: 'Score 2 is well below 8, and a first-time commenter is not trusted, so the comment waits in the queue as `pending`. If the same person already had two approved comments, triage would approve it immediately.' },
    ],
    hints: ['Apply each rule independently and add the points.'],
    explanation: 'Each rule is weak on its own, but together they separate obvious spam from normal comments. Borderline cases go to a human instead of being guessed.',
  }),
  fnEx({
    slug: 'spam-score',
    title: 'Spam score',
    prompt: 'Export `spamScore(comment, bannedWords)`. `comment` is `{ body }`. Add 2 per `http(s)://` (any case); 5 for each banned word that appears as a whole word (`\\b` boundaries, case-insensitive; escape non-alphanumeric characters in the word); 2 if the body has at least 10 ASCII letters and none of them is lowercase; 1 if any character repeats 6 or more times in a row.',
    fn: 'spamScore',
    starter: S('spamScore(comment, bannedWords)'),
    solution: SPAM_SCORE,
    cases: [
      { args: [{ body: 'BUY CHEAP PILLS NOW AT HTTP://A.EXAMPLE AND HTTP://B.EXAMPLE!!!!!!' }, ['pills']], expect: 12 },
      { args: [{ body: 'Great class, thanks!' }, ['ass']], expect: 0 },
      { args: [{ body: 'Thanks! I wrote about this at https://my.example' }, ['casino']], expect: 2 },
      { args: [{ body: 'OK' }, []], expect: 0 },
      { args: [{ body: 'Best Casino deals, casino casino' }, ['casino', 'deals']], expect: 10 },
      { args: [{ body: 'THIS IS GREAT' }, []], expect: 2 },
    ],
    hints: ['Build one `RegExp` per banned word.', 'Strip everything except letters before the shouting check.'],
    explanation: 'Word boundaries stop "class" from tripping on "ass", and counting each banned word once stops one repeated word from dominating. Requiring 10 letters before calling something shouting avoids flagging short replies like "OK".',
    skills: ['regex-basics'],
  }),
  spotEx({
    slug: 'spot-banned-substring',
    title: 'The Scunthorpe problem',
    prompt: 'With `ass` in the banned list, the comment "Great class, thanks!" is rejected. Click the faulty line.',
    code: code`
      function hasBannedWord(body, banned) {
        const text = body.toLowerCase();
        for (const word of banned) {
          if (text.includes(word)) return true;
        }
        return false;
      }`,
    bugLines: [4],
    hints: ['Is "class" the banned word, or does it only contain it?'],
    explanation: 'Line 4 matches the banned word anywhere inside other words. It should test a whole word, for example `new RegExp("\\\\b" + word + "\\\\b", "i").test(body)`.',
    skills: ['debugging', 'regex-basics'],
  }),
  parsonsEx({
    slug: 'parsons-triage',
    title: 'Triage a new comment',
    prompt: 'Arrange `triage` so obvious spam is caught even from trusted commenters, trusted commenters skip the queue, and everyone else waits.',
    lines: [
      'function triage(comment, ctx) {',
      '  const score = spamScore(comment, ctx.bannedWords);',
      "  if (score >= 8) return 'spam';",
      "  if (ctx.approvedBefore >= 2) return 'approved';",
      "  return 'pending';",
      '}',
    ],
    distractors: ["  if (ctx.approvedBefore >= 2 || score < 3) return 'approved';"],
    hints: ['Which check must win when both apply?'],
    explanation: 'The spam check must come first, or a hijacked trusted account could post spam straight onto the page. The distractor would also auto-approve every low-scoring stranger, which defeats the queue.',
  }),
  fnEx({
    slug: 'triage',
    title: 'Triage',
    prompt: 'Export `triage(comment, ctx)` (include `spamScore`). `ctx` is `{ bannedWords, approvedBefore }`. Return `"spam"` if the score is 8 or more, else `"approved"` if `approvedBefore >= 2`, else `"pending"`.',
    fn: 'triage',
    starter: S('triage(comment, ctx)'),
    solution: `${SPAM_SCORE}

export function triage(comment, ctx) {
  const score = spamScore(comment, ctx.bannedWords);
  if (score >= 8) return 'spam';
  if (ctx.approvedBefore >= 2) return 'approved';
  return 'pending';
}`,
    cases: [
      { args: [{ body: 'Nice write-up!' }, { bannedWords: [], approvedBefore: 0 }], expect: 'pending' },
      { args: [{ body: 'Nice write-up!' }, { bannedWords: [], approvedBefore: 2 }], expect: 'approved' },
      { args: [{ body: 'casino https://a.example https://b.example' }, { bannedWords: ['casino'], approvedBefore: 9 }], expect: 'spam' },
      { args: [{ body: 'see https://a.example' }, { bannedWords: [], approvedBefore: 1 }], expect: 'pending' },
    ],
    hints: ['Reuse `spamScore`, then check the threshold before trust.', "`const score = spamScore(comment, ctx.bannedWords)`; return `'spam'` when `score >= 8`, then check `ctx.approvedBefore >= 2`, else `'pending'`."],
    explanation: 'Trust speeds up regular commenters, but it never overrides an obviously spammy comment, because accounts get compromised.',
  }),
  fnEx({
    slug: 'rate-limit',
    title: 'Comment rate limit',
    prompt: 'Export `rateLimitOk(timestamps, now, max, windowMs)`. `timestamps` are this commenter\'s previous comment times (ms). Return `true` if fewer than `max` of them are inside the window, meaning strictly after `now - windowMs`.',
    fn: 'rateLimitOk',
    starter: S('rateLimitOk(timestamps, now, max, windowMs)'),
    solution: `export function rateLimitOk(timestamps, now, max, windowMs) {
  return timestamps.filter((t) => t > now - windowMs).length < max;
}`,
    cases: [
      { args: [[], 1000, 3, 60000], expect: true },
      { args: [[100, 200, 300], 1000, 3, 60000], expect: false },
      { args: [[100, 200, 300], 70000, 3, 60000], expect: true },
      { args: [[10000, 65000], 69999, 2, 60000], expect: false },
      { args: [[10000, 65000], 70000, 2, 60000], expect: true },
    ],
    hints: ['A timestamp exactly `windowMs` old is outside the window.', "`timestamps.filter((t) => t > now - windowMs).length < max`."],
    explanation: 'A sliding window counts only recent comments, so a burst is blocked while a steady commenter is never affected. The strict comparison defines the boundary precisely, which keeps tests deterministic.',
    skills: ['rate-limiting'],
  }),
  codeEx({
    slug: 'moderation-queue',
    title: 'The moderation queue',
    prompt: 'Export `moderationQueue(db, limit)`: pending comments, oldest first (then by id), at most `limit`. Return `[{ id, postTitle, authorName, body, createdAt }]`, joining the post for its title.',
    starter: S('moderationQueue(db, limit)'),
    solution: `export function moderationQueue(db, limit) {
  return db.prepare(
    'SELECT c.id, p.title AS post_title, c.author_name, c.body, c.created_at FROM comments c ' +
    "JOIN posts p ON p.id = c.post_id WHERE c.status = 'pending' ORDER BY c.created_at, c.id LIMIT ?"
  ).all(limit).map((r) => ({ id: r.id, postTitle: r.post_title, authorName: r.author_name, body: r.body, createdAt: r.created_at }));
}`,
    tests: [
      t('oldest pending first', `${has('moderationQueue')} ${BLOG} const p = addPost({ title: 'Hello', status: 'published', publishedAt: 1 }); const q = addPost({ title: 'World', status: 'published', publishedAt: 2 }); const late = addComment(p, { author: 'Late', body: 'b', at: 50 }); const early = addComment(q, { author: 'Early', body: 'a', at: 10 }); addComment(p, { status: 'approved', at: 1 }); assert.deepStrictEqual(plain(mod.moderationQueue(db, 10)), [{ id: early, postTitle: 'World', authorName: 'Early', body: 'a', createdAt: 10 }, { id: late, postTitle: 'Hello', authorName: 'Late', body: 'b', createdAt: 50 }]);`),
      t('respects the limit', `${has('moderationQueue')} ${BLOG} const p = addPost({ status: 'published', publishedAt: 1 }); for (let i = 0; i < 5; i++) addComment(p, { at: 5 }); assert.deepStrictEqual(mod.moderationQueue(db, 2).map((c) => c.id), [1, 2]);`),
      t('ties by id, the limit, and only pending rows', `${has('moderationQueue')} ${BLOG} const p = addPost({ title: 'P', status: 'published', publishedAt: 1 }); const x = addComment(p, { author: 'X', body: 'x', at: 7 }); const y = addComment(p, { author: 'Y', body: 'y', at: 7 }); addComment(p, { status: 'spam', at: 1 }); addComment(p, { author: 'Z', body: 'z', at: 9 }); assert.deepStrictEqual(plain(mod.moderationQueue(db, 2)), [{ id: x, postTitle: 'P', authorName: 'X', body: 'x', createdAt: 7 }, { id: y, postTitle: 'P', authorName: 'Y', body: 'y', createdAt: 7 }]);`),
    ],
    hints: ['Alias columns in SQL or map them in JavaScript.', "`JOIN posts ON posts.id = comments.post_id WHERE comments.status = 'pending' ORDER BY comments.created_at, comments.id LIMIT ?`, then map the snake_case columns."],
    explanation: 'Oldest first is fair: commenters wait roughly the same time. Showing the post title gives the moderator context, since "Great point!" means little on its own.',
    skills: ['sql-joins'],
  }),
  codeEx({
    slug: 'moderate',
    title: 'Moderate one comment',
    prompt: 'Export `moderate(db, commentId, decision)` using the lesson\'s table: `approve` (pending → approved), `reject` (pending or approved → rejected), `spam` (pending or approved → spam). Unknown decision → `{ ok: false, error: \'unknown_decision\' }`. Use one guarded `UPDATE`. Success → `{ ok: true, status }`; zero changes → `\'not_found\'` or `\'invalid_transition\'`.',
    starter: S('moderate(db, commentId, decision)'),
    solution: `const DECISIONS = {
  approve: { from: ['pending'], to: 'approved' },
  reject: { from: ['pending', 'approved'], to: 'rejected' },
  spam: { from: ['pending', 'approved'], to: 'spam' },
};

export function moderate(db, commentId, decision) {
  if (!Object.hasOwn(DECISIONS, decision)) return { ok: false, error: 'unknown_decision' };
  const d = DECISIONS[decision];
  const marks = d.from.map(() => '?').join(', ');
  const r = db.prepare('UPDATE comments SET status = ? WHERE id = ? AND status IN (' + marks + ')').run(d.to, commentId, ...d.from);
  if (r.changes === 1) return { ok: true, status: d.to };
  const exists = db.prepare('SELECT 1 FROM comments WHERE id = ?').get(commentId);
  return { ok: false, error: exists ? 'invalid_transition' : 'not_found' };
}`,
    tests: [
      t('approve and take down', `${has('moderate')} ${POSTS} const c = addComment(pub); assert.deepStrictEqual(mod.moderate(db, c, 'approve'), { ok: true, status: 'approved' }); assert.deepStrictEqual(mod.moderate(db, c, 'spam'), { ok: true, status: 'spam' }); assert.equal(db.prepare('SELECT status FROM comments WHERE id = ?').get(c).status, 'spam');`),
      t('illegal and unknown', `${has('moderate')} ${POSTS} const c = addComment(pub, { status: 'rejected' }); assert.deepStrictEqual(mod.moderate(db, c, 'approve'), { ok: false, error: 'invalid_transition' }); assert.deepStrictEqual(mod.moderate(db, 99, 'reject'), { ok: false, error: 'not_found' }); assert.deepStrictEqual(mod.moderate(db, c, 'delete'), { ok: false, error: 'unknown_decision' }); assert.deepStrictEqual(mod.moderate(db, c, 'toString'), { ok: false, error: 'unknown_decision' });`),
      t('approving twice is refused', `${has('moderate')} ${POSTS} const c = addComment(pub); mod.moderate(db, c, 'approve'); assert.deepStrictEqual(mod.moderate(db, c, 'approve'), { ok: false, error: 'invalid_transition' });`),
    ],
    hints: ['This is the same guarded-update pattern as post transitions.', "Map each decision to `{ to, from: [...] }`, then run `UPDATE comments SET status = ? WHERE id = ? AND status IN (...)` and check `changes`."],
    explanation: 'Two moderators working the same queue cannot double-apply a decision: the second `UPDATE` matches zero rows and gets a clear error. Keeping the rules in a table makes the allowed moves easy to audit.',
    skills: ['sql-transactions', 'reducers'],
  }),
  fillEx({
    slug: 'fill-status-counts',
    title: 'Counts per status',
    prompt: 'Complete the query behind the moderation dashboard badges.',
    template: 'SELECT status, ___(*) AS n\nFROM comments\nWHERE post_id = ?\n___ BY status',
    blanks: [['COUNT', 'count'], ['GROUP', 'group']],
    hints: ['One row per status.'],
    explanation: '`GROUP BY status` makes one row per status and `COUNT(*)` counts the comments in each. A status with no comments simply does not appear, so the UI should default missing badges to 0.',
    skills: ['sql-aggregation'],
  }),
  codeEx({
    slug: 'bulk-moderate',
    title: 'Challenge: bulk moderation',
    difficulty: 3,
    prompt: `Export \`bulkModerate(db, ids, decision)\` with the same decision table as \`moderate\`.

- Unknown decision → \`{ ok: false, error: 'unknown_decision' }\`.
- Ignore duplicate ids. In **one transaction**, apply the guarded update to each id.
- If any id fails (missing or not allowed from its status), roll back **everything** and return \`{ ok: false, failed: [...] }\` with every failing id, sorted ascending.
- Otherwise commit and return \`{ ok: true, count }\`. An empty list returns \`{ ok: true, count: 0 }\`.`,
    starter: S('bulkModerate(db, ids, decision)'),
    solution: `const DECISIONS = {
  approve: { from: ['pending'], to: 'approved' },
  reject: { from: ['pending', 'approved'], to: 'rejected' },
  spam: { from: ['pending', 'approved'], to: 'spam' },
};

export function bulkModerate(db, ids, decision) {
  if (!Object.hasOwn(DECISIONS, decision)) return { ok: false, error: 'unknown_decision' };
  const d = DECISIONS[decision];
  const unique = [...new Set(ids)];
  const marks = d.from.map(() => '?').join(', ');
  const stmt = db.prepare('UPDATE comments SET status = ? WHERE id = ? AND status IN (' + marks + ')');
  const failed = [];
  db.exec('BEGIN');
  try {
    for (const id of unique) if (stmt.run(d.to, id, ...d.from).changes === 0) failed.push(id);
    if (failed.length) {
      db.exec('ROLLBACK');
      return { ok: false, failed: failed.sort((a, b) => a - b) };
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return { ok: true, count: unique.length };
}`,
    tests: [
      t('approves a batch', `${has('bulkModerate')} ${POSTS} const a = addComment(pub); const b = addComment(pub); assert.deepStrictEqual(mod.bulkModerate(db, [a, b, a], 'approve'), { ok: true, count: 2 }); assert.equal(count('comments', "status = 'approved'"), 2);`),
      t('all or nothing', `${has('bulkModerate')} ${POSTS} const a = addComment(pub); const b = addComment(pub, { status: 'rejected' }); const c = addComment(pub); assert.deepStrictEqual(mod.bulkModerate(db, [c, 99, b, a], 'approve'), { ok: false, failed: [b, 99] }); assert.equal(count('comments', "status = 'pending'"), 2); ${USABLE}`),
      t('spam from approved is allowed', `${has('bulkModerate')} ${POSTS} const a = addComment(pub, { status: 'approved' }); const b = addComment(pub); assert.deepStrictEqual(mod.bulkModerate(db, [a, b], 'spam'), { ok: true, count: 2 }); assert.equal(count('comments', "status = 'spam'"), 2);`),
      t('empty and unknown', `${has('bulkModerate')} ${POSTS} assert.deepStrictEqual(mod.bulkModerate(db, [], 'reject'), { ok: true, count: 0 }); assert.deepStrictEqual(mod.bulkModerate(db, [1], 'publish'), { ok: false, error: 'unknown_decision' });`),
      t('errors roll back', `${has('bulkModerate')} ${POSTS} const a = addComment(pub); const b = addComment(pub); db.exec("CREATE TRIGGER boom BEFORE UPDATE ON comments WHEN OLD.id = " + b + " BEGIN SELECT RAISE(ABORT, 'boom'); END;"); assert.throws(() => mod.bulkModerate(db, [a, b], 'approve'), /boom/); assert.equal(count('comments', "status = 'pending'"), 2); ${USABLE}`),
    ],
    hints: ['Prepare the statement once and run it per id.', 'Collect failures instead of stopping at the first one, so the moderator sees them all.', 'Roll back both when ids fail and when something throws.'],
    explanation: 'A bulk action should behave like one decision: either every selected comment changes or none do, so the moderator never has to guess which half applied. Reporting every failing id at once lets them fix the selection in one go.',
    skills: ['sql-transactions'],
  }),
  codeEx({
    slug: 'auto-approve-trusted',
    title: 'Auto-approve trusted commenters',
    prompt: 'Export `autoApproveTrusted(db, minApproved)`. Find pending comments whose `author_name` already has at least `minApproved` approved comments, approve them all in one transaction, and return their ids sorted ascending. Counts are based on approvals that existed **before** this call.',
    starter: S('autoApproveTrusted(db, minApproved)'),
    solution: `export function autoApproveTrusted(db, minApproved) {
  const ids = db.prepare(
    "SELECT id FROM comments WHERE status = 'pending' AND author_name IN (" +
    "SELECT author_name FROM comments WHERE status = 'approved' GROUP BY author_name HAVING COUNT(*) >= ?) ORDER BY id"
  ).all(minApproved).map((r) => r.id);
  const stmt = db.prepare("UPDATE comments SET status = 'approved' WHERE id = ? AND status = 'pending'");
  db.exec('BEGIN');
  try {
    for (const id of ids) stmt.run(id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return ids;
}`,
    tests: [
      t('approves only trusted authors', `${has('autoApproveTrusted')} ${POSTS} addComment(pub, { author: 'Ada', status: 'approved' }); addComment(pub, { author: 'Ada', status: 'approved' }); addComment(pub, { author: 'Ben', status: 'approved' }); const a = addComment(pub, { author: 'Ada' }); const b = addComment(pub, { author: 'Ben' }); const a2 = addComment(pub, { author: 'Ada' }); assert.deepStrictEqual(mod.autoApproveTrusted(db, 2), [a, a2]); assert.equal(db.prepare('SELECT status FROM comments WHERE id = ?').get(b).status, 'pending');`),
      t('new approvals do not cascade within one call', `${has('autoApproveTrusted')} ${POSTS} addComment(pub, { author: 'Cy', status: 'approved' }); const c = addComment(pub, { author: 'Cy' }); assert.deepStrictEqual(mod.autoApproveTrusted(db, 2), []); assert.equal(db.prepare('SELECT status FROM comments WHERE id = ?').get(c).status, 'pending');`),
      t('spam and rejected are never touched', `${has('autoApproveTrusted')} ${POSTS} addComment(pub, { author: 'Ada', status: 'approved' }); const s = addComment(pub, { author: 'Ada', status: 'spam' }); assert.deepStrictEqual(mod.autoApproveTrusted(db, 1), []); assert.equal(db.prepare('SELECT status FROM comments WHERE id = ?').get(s).status, 'spam');`),
    ],
    hints: ['A `GROUP BY ... HAVING` subquery finds the trusted names.', 'Select the ids first, then update them in a transaction.'],
    explanation: 'Selecting first fixes the set of trusted authors at the moment the job starts, so approvals made by this run cannot promote someone mid-run. Updating in one transaction makes the batch all or nothing, like the bulk challenge.',
    reviewOf: ref(M, 'moderation', 'bulk-moderate'),
    skills: ['sql-transactions', 'sql-aggregation'],
  }),
]);

export default module_(M, 'Comments & Moderation', [threads, moderation]);
