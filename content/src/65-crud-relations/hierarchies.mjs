import { lesson, module_, codeEx, quiz, outputEx, flashcard, spotEx, matchEx, stepsEx, parsonsEx, writtenEx, reviewEx, retrieve, code } from '../_lib.mjs';
import { crudHelpers, pureFnEx, DB, USABLE, HOUSE_LINK } from '../_crud.mjs';
import { ticketPathHelpers } from './_tickets.mjs';

const { t, ref, S, has } = crudHelpers('crud-relations');
const M = 'hierarchies';

const CAT_SQL = "db.exec(\"CREATE TABLE categories(id INTEGER PRIMARY KEY, parent_id INTEGER REFERENCES categories(id), name TEXT NOT NULL, path TEXT NOT NULL UNIQUE); INSERT INTO categories VALUES (1,NULL,'Home','/1/'),(4,1,'Kitchen','/1/4/'),(9,4,'Knives','/1/4/9/'),(12,9,'Chef knives','/1/4/9/12/'),(40,1,'Garden','/1/40/'),(41,40,'Tools','/1/40/41/');\");";

const treePaths = lesson('tree-paths', 'Hierarchies with Materialized Paths', `
## Folders, categories, org charts

Hierarchies show up in every CRUD app: product categories, folders, an org chart, nested project groups. The simplest storage is an **adjacency list**: each row has a \`parent_id\`. Writes are trivial, but "everything under Kitchen" or "the breadcrumbs for Chef knives" needs a recursive query (\`WITH RECURSIVE\`, practised in *Advanced SQL & Data Modeling*).

A **materialized path** stores each node's full ancestry in a column as well:

| id | name | parent_id | path |
|---|---|---|---|
| 1 | Home | NULL | \`/1/\` |
| 4 | Kitchen | 1 | \`/1/4/\` |
| 9 | Knives | 4 | \`/1/4/9/\` |
| 40 | Garden | 1 | \`/1/40/\` |

Now the whole subtree is \`WHERE path LIKE '/1/4/%'\` (a prefix query; see the index note below), breadcrumbs are the ids in the path, and depth is the number of segments. The cost is on **moves**: moving a node rewrites the path of every descendant.

### Worked example: moving a subtree

Move *Knives* (\`/1/4/9/\`) under *Garden* (\`/1/40/\`). The new path is the destination path plus the node id: \`/1/40/9/\`. Every descendant keeps its own suffix: \`/1/4/9/12/\` becomes \`/1/40/9/12/\`.

\`\`\`sql
UPDATE categories SET path = '/1/40/9/' || substr(path, length('/1/4/9/') + 1)
WHERE path LIKE '/1/4/9/%';
\`\`\`

Line by line: \`substr\` keeps everything after the old prefix, and \`||\` glues the new prefix on. The \`LIKE\` matches the node itself and all descendants.

**Index note.** In SQLite, \`LIKE\` is case-insensitive by default, so it cannot use an ordinary (binary) index on \`path\` and scans the table instead. For an indexed prefix lookup on a large table, write \`path GLOB '/1/4/*'\` or the range \`path >= '/1/4/' AND path < '/1/40'\` (the upper bound is the prefix with its last character incremented: \`/\` becomes \`0\`). The exercises use \`LIKE\` because it reads clearly and the tables are small. PostgreSQL has the same issue unless the index uses \`text_pattern_ops\` or a C collation.

### Two traps

- **The trailing slash.** \`LIKE '/1/4%'\` also matches \`/1/40/...\`, so Garden would be dragged along. The paths end with \`/\` precisely so that a prefix match stops at a boundary.
- **Cycles.** Moving Kitchen *under Knives* (its own descendant) would create a loop. Reject a move when the destination's path starts with the node's path; the API answers **409** \`cycle\`, a conflict with the current tree (${HOUSE_LINK}).

### Threaded comments are trees too

A comment thread has the same shape. Each comment stores \`path = parent.path + id + '/'\` (a top-level comment is \`/<id>/\`), so one query loads a whole thread, the indentation depth is the number of segments minus one, and deleting a comment with its replies is a prefix delete. One catch: plain string order is not thread order, because \`'/1/10/'\` sorts before \`'/1/4/'\`. Compare the segments as numbers, or zero-pad ids when you build the path (\`/000001/000004/\`).

### Deleting a node with children

Deleting a category is a delete across a whole subtree, so the delete rules from *Parents, Children & Deletes* apply to every level: products that reference any category in the subtree should block the delete (or be moved first), and the confirmation shows how many subcategories and products are affected.

### Common mistakes

- Prefix matching without the trailing separator.
- Updating \`parent_id\` but not the paths (or the reverse) outside one transaction.
- Allowing a node to move under itself or a descendant.
- Using \`LIKE\` with a value that contains \`%\` or \`_\` from user input. Paths here are built from integer ids only.
`, [
  retrieve('crud-relations/parent-child/delete-policy-per-relation', quiz({
    slug: 'retrieve-delete-subtree',
    title: 'Deleting a category with a subtree',
    prompt: 'An admin deletes the category *Kitchen*. It has 6 subcategories, and 120 products reference categories in that subtree. What should happen?',
    options: [
      'Refuse while products reference the subtree, and show the counts first',
      'CASCADE through the path: delete the subtree and its 120 products together',
      'SET NULL on the products and delete only the Kitchen row itself',
      'Delete the Kitchen row and let a nightly job repair the orphaned children',
    ],
    answer: 0,
    hints: ['Can a product exist without a category, and would anyone miss it?'],
    explanation: 'Products have business meaning, so the relation is RESTRICT: the delete is blocked (409 `has_dependents`) and the preview says why. Cascading destroys catalogue data with one click, SET NULL leaves 120 uncategorised products, and deleting one node of a path tree leaves descendants whose paths point at nothing.',
    skills: ['schema-design'],
  })),
  quiz({
    slug: 'quiz-trailing-slash',
    prompt: 'Paths look like `/1/4/` and `/1/40/`. Why does each path end with a `/`?',
    options: [
      'So a prefix match like `/1/4/%` cannot also match `/1/40/...`',
      'Because SQLite requires a trailing slash for the LIKE operator to use an index',
      'To leave room for appending child ids later without rewriting the stored value',
      'Purely for readability; matching works exactly the same without the trailing slash',
    ],
    answer: 0,
    hints: ['Compare the strings `/1/4` and `/1/40` as prefixes.'],
    explanation: '`/1/40/` starts with `/1/4`, but not with `/1/4/`. The trailing separator turns "starts with" into "is inside this subtree".',
    skills: ['schema-design'],
  }),
  outputEx({
    slug: 'output-prefix',
    title: 'Which paths match?',
    prompt: 'What does this print?',
    code: code`
      const paths = ['/1/4/', '/1/4/9/', '/1/40/', '/1/40/41/'];
      console.log(paths.filter((p) => p.startsWith('/1/4')).join(' '));
      console.log(paths.filter((p) => p.startsWith('/1/4/')).join(' '));
    `,
    hints: ['Does `/1/40/` start with `/1/4`?'],
    explanation: 'Without the separator, Garden and its children match too. With it, only Kitchen\'s subtree does. SQL `LIKE \'/1/4/%\'` behaves like the second filter.',
  }),
  pureFnEx({
    slug: 'ancestors-from-path',
    title: 'Breadcrumbs from a path',
    prompt: 'Export `ancestorIds(path)`. For a path like `"/1/4/9/"` return the ids of the ancestors from the root down, excluding the node itself: `[1, 4]`. The root path `"/1/"` has no ancestors.',
    fn: 'ancestorIds',
    starter: S('ancestorIds(path)'),
    solution: `export function ancestorIds(path) {
  return path.split('/').filter(Boolean).map(Number).slice(0, -1);
}`,
    cases: [
      { args: ['/1/4/9/'], expect: [1, 4] },
      { args: ['/1/'], expect: [] },
      { args: ['/1/40/41/77/'], expect: [1, 40, 41] },
    ],
    hints: ['Split on `/`, drop empty strings, drop the last id.', 'Chain array methods: `split`, a `filter` that drops the empty strings at both ends, `map(Number)`, then `slice`.', 'Shape: `<the ids of the whole path>.slice(0, -1)`. The ids come from `path.split(\'/\')` after the empty strings are filtered out.'],
    explanation: 'The path already is the breadcrumb trail, so no query is needed. Load the names of these ids in one `IN (...)` query to render it.',
    skills: ['data-transformation'],
  }),
  pureFnEx({
    slug: 'can-move',
    title: 'Reject cycles',
    prompt: 'Export `canMove(nodePath, destPath)`: `false` when the destination is the node itself or one of its descendants (its path starts with `nodePath`), otherwise `true`.',
    fn: 'canMove',
    starter: S('canMove(nodePath, destPath)'),
    solution: `export function canMove(nodePath, destPath) {
  return !destPath.startsWith(nodePath);
}`,
    cases: [
      { args: ['/1/4/', '/1/40/'], expect: true },
      { args: ['/1/4/', '/1/4/9/'], expect: false },
      { args: ['/1/4/', '/1/4/'], expect: false },
      { args: ['/1/4/9/', '/1/'], expect: true },
      { args: ['/1/4/', '/1/4/9/12/'], expect: false },
    ],
    hints: ['With trailing slashes, "is inside the subtree" is a plain `startsWith`.', 'The node\'s own path also starts with `nodePath`, so one test covers both "itself" and "a descendant".', 'Shape: `return !destPath.startsWith(<the path of the node being moved>);`.'],
    explanation: 'A node cannot become its own ancestor. With slash-terminated paths, the check is one prefix comparison, which is also why the separator matters.',
    skills: ['data-integrity'],
  }),
  pureFnEx({
    slug: 'move-paths',
    title: 'Rewrite paths for a move',
    prompt: 'Export `movePaths(nodes, nodeId, newParentId)`. `nodes` is a list of `{ id, path }`. Return `null` when either id is missing or the move would create a cycle. Otherwise return a NEW list (same order) where the moved node and every descendant have the old node path prefix replaced by `<new parent path><nodeId>/`. Other nodes are copied unchanged.',
    fn: 'movePaths',
    starter: S('movePaths(nodes, nodeId, newParentId)'),
    solution: `export function movePaths(nodes, nodeId, newParentId) {
  const node = nodes.find((n) => n.id === nodeId);
  const dest = nodes.find((n) => n.id === newParentId);
  if (!node || !dest || dest.path.startsWith(node.path)) return null;
  const nextPath = dest.path + nodeId + '/';
  return nodes.map((n) => n.path.startsWith(node.path) ? { ...n, path: nextPath + n.path.slice(node.path.length) } : { ...n });
}`,
    cases: [
      { args: [[{ id: 1, path: '/1/' }, { id: 4, path: '/1/4/' }, { id: 9, path: '/1/4/9/' }, { id: 12, path: '/1/4/9/12/' }, { id: 40, path: '/1/40/' }], 9, 40],
        expect: [{ id: 1, path: '/1/' }, { id: 4, path: '/1/4/' }, { id: 9, path: '/1/40/9/' }, { id: 12, path: '/1/40/9/12/' }, { id: 40, path: '/1/40/' }] },
      { args: [[{ id: 1, path: '/1/' }, { id: 4, path: '/1/4/' }, { id: 9, path: '/1/4/9/' }], 4, 9], expect: null },
      { args: [[{ id: 1, path: '/1/' }, { id: 4, path: '/1/4/' }, { id: 40, path: '/1/40/' }, { id: 41, path: '/1/40/41/' }], 4, 41],
        expect: [{ id: 1, path: '/1/' }, { id: 4, path: '/1/40/41/4/' }, { id: 40, path: '/1/40/' }, { id: 41, path: '/1/40/41/' }] },
      { args: [[{ id: 1, path: '/1/' }], 1, 99], expect: null },
    ],
    hints: ['Check for a cycle first.', 'Every node whose path starts with the old node path gets the new prefix plus its own suffix.'],
    explanation: 'The suffix after the old prefix is the descendant\'s position inside the moved subtree, which does not change. Only the prefix does. The third case shows why the trailing slash matters: `/1/40/...` is not inside `/1/4/`.',
    skills: ['data-transformation'],
    reviewOf: ref(M, 'tree-paths', 'move-category'),
  }),
  codeEx({
    slug: 'move-category',
    title: 'Challenge: move a subtree (real SQLite)',
    difficulty: 3,
    prompt: `Export \`moveCategory(db, id, newParentId)\` for \`categories(id, parent_id, name, path)\` (paths like \`/1/4/9/\`, \`path\` is UNIQUE). In ONE transaction:

- Either category missing → \`{ ok: false, error: 'not_found' }\`.
- The destination is the node or one of its descendants → \`{ ok: false, error: 'cycle' }\`.
- Otherwise set the node's \`parent_id = newParentId\` and rewrite the \`path\` of the node and every descendant in a single \`UPDATE\` (use \`substr\`/\`||\` and a \`LIKE\` on the old prefix), then return \`{ ok: true, path: <new node path> }\`.

Use placeholders for every value. On any exception, roll back and rethrow.`,
    starter: S('moveCategory(db, id, newParentId)'),
    solution: `export function moveCategory(db, id, newParentId) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const node = db.prepare('SELECT path FROM categories WHERE id = ?').get(id);
    const dest = db.prepare('SELECT path FROM categories WHERE id = ?').get(newParentId);
    if (!node || !dest) { db.exec('ROLLBACK'); return { ok: false, error: 'not_found' }; }
    if (dest.path.startsWith(node.path)) { db.exec('ROLLBACK'); return { ok: false, error: 'cycle' }; }
    const nextPath = dest.path + id + '/';
    db.prepare('UPDATE categories SET parent_id = ? WHERE id = ?').run(newParentId, id);
    db.prepare('UPDATE categories SET path = ? || substr(path, ?) WHERE path LIKE ?').run(nextPath, node.path.length + 1, node.path + '%');
    db.exec('COMMIT');
    return { ok: true, path: nextPath };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}`,
    tests: [
      t('moves the whole subtree', `${has('moveCategory')} ${DB} ${CAT_SQL} assert.deepStrictEqual(mod.moveCategory(db, 9, 40), { ok: true, path: '/1/40/9/' }); assert.deepStrictEqual(plain(db.prepare('SELECT id, parent_id, path FROM categories ORDER BY id').all()), [{ id: 1, parent_id: null, path: '/1/' }, { id: 4, parent_id: 1, path: '/1/4/' }, { id: 9, parent_id: 40, path: '/1/40/9/' }, { id: 12, parent_id: 9, path: '/1/40/9/12/' }, { id: 40, parent_id: 1, path: '/1/40/' }, { id: 41, parent_id: 40, path: '/1/40/41/' }]); ${USABLE}`),
      t('prefix stops at the boundary', `${has('moveCategory')} ${DB} ${CAT_SQL} mod.moveCategory(db, 4, 41); assert.equal(db.prepare('SELECT path FROM categories WHERE id = 40').get().path, '/1/40/'); assert.equal(db.prepare('SELECT path FROM categories WHERE id = 12').get().path, '/1/40/41/4/9/12/');`),
      t('rejects cycles and missing nodes', `${has('moveCategory')} ${DB} ${CAT_SQL} assert.deepStrictEqual(mod.moveCategory(db, 4, 12), { ok: false, error: 'cycle' }); assert.deepStrictEqual(mod.moveCategory(db, 4, 4), { ok: false, error: 'cycle' }); assert.deepStrictEqual(mod.moveCategory(db, 4, 999), { ok: false, error: 'not_found' }); assert.equal(db.prepare('SELECT path FROM categories WHERE id = 4').get().path, '/1/4/'); ${USABLE}`),
      t('parent and paths change together (path write fails)', `${has('moveCategory')} ${DB} ${CAT_SQL} db.exec("CREATE TRIGGER boom BEFORE UPDATE OF path ON categories BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.moveCategory(db, 9, 40)); assert.equal(db.prepare('SELECT parent_id FROM categories WHERE id = 9').get().parent_id, 4, 'parent_id must roll back with the failed path rewrite'); ${USABLE}`),
      t('parent and paths change together (parent write fails)', `${has('moveCategory')} ${DB} ${CAT_SQL} db.exec("CREATE TRIGGER boom BEFORE UPDATE OF parent_id ON categories BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.moveCategory(db, 9, 40)); assert.equal(db.prepare('SELECT path FROM categories WHERE id = 12').get().path, '/1/4/9/12/', 'paths must roll back with the failed parent update'); ${USABLE}`),
      t('values are bound, not concatenated', `${has('moveCategory')} ${DB} ${CAT_SQL} const sqls = []; const orig0 = db.prepare.bind(db); db.prepare = (sql) => { sqls.push(sql); return orig0(sql); }; mod.moveCategory(db, 9, 40); assert.ok(sqls.every((s) => !/\\/1\\/|\\b(9|40)\\b/.test(s)), 'use placeholders for ids and paths: ' + sqls.join(' | '));`),
      t('one statement for the paths', `${has('moveCategory')} ${DB} ${CAT_SQL} const orig = db.prepare.bind(db); let pathUpdates = 0; db.prepare = (sql) => { if (/UPDATE[\\s\\S]*SET[\\s\\S]*path/i.test(sql)) pathUpdates++; return orig(sql); }; mod.moveCategory(db, 9, 40); assert.equal(pathUpdates, 1, 'rewrite all paths in one UPDATE');`),
    ],
    hints: ['Read both paths inside the transaction.', 'The cycle check is `destPath.startsWith(nodePath)`.', '`substr(path, oldLength + 1)` is the part after the old prefix.'],
    explanation: 'One set-based UPDATE rewrites every descendant at once, and the trailing-slash prefix guarantees it touches exactly the moved subtree. The transaction keeps `parent_id` and `path` consistent, so readers never see a half-moved tree.',
    skills: ['sql-transactions', 'data-integrity'],
  }),
  spotEx({
    slug: 'spot-loose-prefix',
    title: 'Moving Kitchen dragged Garden along',
    prompt: 'Moving *Kitchen* (`/1/4/`) under another category also rewrote the paths of *Garden* (`/1/40/`) and its children. Click the faulty line.',
    code: code`
      function moveCategory(db, id, newParentId) {
        const node = db.prepare('SELECT path FROM categories WHERE id = ?').get(id);
        const dest = db.prepare('SELECT path FROM categories WHERE id = ?').get(newParentId);
        const pattern = node.path.slice(0, -1) + '%';
        const nextPath = dest.path + id + '/';
        db.prepare('UPDATE categories SET path = ? || substr(path, ?) WHERE path LIKE ?')
          .run(nextPath, node.path.length + 1, pattern);
      }
    `,
    bugLines: [4],
    hints: ['What does `pattern` look like for Kitchen?'],
    explanation: 'Line 4 strips the trailing slash, so the LIKE pattern is `/1/4%`, which also matches `/1/40/`. Keep the slash: `const pattern = node.path + "%"`. (A real version also needs a transaction and a cycle check.)',
    skills: ['debugging'],
  }),
  parsonsEx({
    slug: 'parsons-move-paths',
    title: 'Rewrite subtree paths',
    prompt: 'Arrange the body of `movePaths`.',
    lines: [
      'const node = nodes.find((n) => n.id === nodeId), dest = nodes.find((n) => n.id === newParentId);',
      'if (!node || !dest || dest.path.startsWith(node.path)) return null;',
      "const nextPath = dest.path + nodeId + '/';",
      'return nodes.map((n) => n.path.startsWith(node.path) ? { ...n, path: nextPath + n.path.slice(node.path.length) } : { ...n });',
    ],
    distractors: ['if (!node || !dest || node.path.startsWith(dest.path)) return null;'],
    hints: ['The cycle check asks whether the destination is inside the node\'s subtree.'],
    explanation: 'Find both nodes, reject missing or cyclic moves, compute the new prefix, rewrite the subtree. The distractor reverses the cycle check and would reject every move to an ancestor.',
    skills: ['data-transformation'],
  }),
  matchEx({
    slug: 'match-tree-models',
    title: 'Tree storage → strength',
    prompt: 'Match each hierarchy storage model to what it does best.',
    pairs: [
      ['Adjacency list (parent_id)', 'cheapest moves: change one column'],
      ['Materialized path', 'subtree and breadcrumbs by prefix'],
      ['Closure table (ancestor, descendant pairs)', 'any ancestor query by join, at a storage cost'],
      ['Nested JSON document', 'read the whole tree in one fetch'],
    ],
    hints: ['Each model makes a different operation cheap.'],
    explanation: 'There is no best tree model, only the one whose cheap operations match your traffic. Many apps keep `parent_id` as the source of truth and add a path for fast reads.',
    skills: ['schema-design'],
  }),
  flashcard({
    slug: 'card-path-tradeoff',
    front: 'What does adding a materialized path column cost you?',
    back: 'Moves become expensive: every descendant\'s path must be rewritten (in one transaction), and the path must be kept consistent with `parent_id`.',
    explanation: 'Reads get cheap because writes do more work. That trade fits category trees, which are read constantly and moved rarely.',
  }),
  stepsEx({
    slug: 'worked-breadcrumbs',
    title: 'Rendering breadcrumbs',
    prompt: 'A product page for category 12 (path `/1/4/9/12/`) needs breadcrumbs: Home › Kitchen › Knives › Chef knives.',
    steps: [
      { text: 'Split the path: ids `[1, 4, 9, 12]`. The ancestors are `[1, 4, 9]`.',
        question: 'How many queries are needed to load their names?',
        options: ['One: `WHERE id IN (?, ?, ?)`', 'Three queries, one per ancestor id taken from the path', 'A recursive query'], answer: 0 },
      { text: 'One `IN` query returns the rows in arbitrary order.',
        question: 'How do you put them in breadcrumb order?',
        options: ['Order them by their position in the path ids', 'ORDER BY name, so the breadcrumbs read alphabetically', 'ORDER BY id'], answer: 0 },
      { text: 'Map the path ids to the loaded rows. Ids are not guaranteed to increase with depth (a node moved later can have a smaller id than its new parent), so ordering by id would be wrong.' },
    ],
    hints: ['The path is the order.'],
    explanation: 'The path gives both the set and the order of ancestors; the database only supplies the names.',
    skills: ['data-transformation'],
  }),
  ticketPathHelpers,
  pureFnEx({
    slug: 'thread-view',
    title: 'Render a comment thread from paths',
    prompt: `Export \`threadView(comments)\`. Each comment is \`{ id, path, text }\` with a path such as \`'/1/4/'\` (comment 4 replies to comment 1), in any order. Return \`[{ id, depth, text }]\` in **thread order**: every comment directly after its parent's earlier replies, siblings by id. Compare paths segment by segment **as numbers** (\`/1/10/\` comes after \`/1/4/\`); a path that is a prefix of another comes first. \`depth\` is the number of segments minus one. Do not modify the input (the tests freeze it).`,
    fn: 'threadView',
    starter: S('threadView(comments)'),
    solution: `const ids = (path) => path.split('/').filter(Boolean).map(Number);

function compare(a, b) {
  const x = ids(a.path);
  const y = ids(b.path);
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i];
  return x.length - y.length;
}

export function threadView(comments) {
  return [...comments].sort(compare).map((c) => ({ id: c.id, depth: ids(c.path).length - 1, text: c.text }));
}`,
    cases: [
      { args: [[{ id: 4, path: '/1/4/', text: 'reply' }, { id: 1, path: '/1/', text: 'root' }, { id: 2, path: '/2/', text: 'second' }]],
        expect: [{ id: 1, depth: 0, text: 'root' }, { id: 4, depth: 1, text: 'reply' }, { id: 2, depth: 0, text: 'second' }] },
      { args: [[{ id: 10, path: '/1/10/', text: 'later' }, { id: 4, path: '/1/4/', text: 'earlier' }, { id: 1, path: '/1/', text: 'root' }]],
        expect: [{ id: 1, depth: 0, text: 'root' }, { id: 4, depth: 1, text: 'earlier' }, { id: 10, depth: 1, text: 'later' }] },
      { args: [[{ id: 7, path: '/1/4/7/', text: 'deep' }, { id: 9, path: '/1/9/', text: 'b' }, { id: 4, path: '/1/4/', text: 'a' }, { id: 1, path: '/1/', text: 'root' }, { id: 12, path: '/12/', text: 'z' }, { id: 3, path: '/3/', text: 'y' }]],
        expect: [{ id: 1, depth: 0, text: 'root' }, { id: 4, depth: 1, text: 'a' }, { id: 7, depth: 2, text: 'deep' }, { id: 9, depth: 1, text: 'b' }, { id: 3, depth: 0, text: 'y' }, { id: 12, depth: 0, text: 'z' }] },
      { args: [[]], expect: [] },
    ],
    hints: [
      'Turn each path into an array of numbers once, then compare the arrays element by element.',
      'Copy before sorting (`[...comments].sort(...)`), because `sort` works in place.',
      'When one path is a prefix of the other, the shorter one (the parent) comes first: compare the lengths last.',
    ],
    explanation: 'Sorting by path segments gives depth-first thread order, which is exactly how threads are read: each comment, then its replies, then the next sibling. Comparing segments as numbers fixes the string-order trap (`/1/10/` before `/1/4/`), and the depth comes for free from the path.',
    skills: ['data-transformation'],
  }),
  reviewEx({
    slug: 'review-move-category',
    tier: 'core',
    title: 'Review: moving a category',
    prompt: 'This PR adds `PATCH /categories/:id { parentId }` on top of materialized paths (`/1/4/9/`, slash-terminated, `path` UNIQUE). Flag each problem and tag it.',
    code: code`
      export function moveCategory(db, id, newParentId) {
        const node = db.prepare('SELECT path FROM categories WHERE id = ?').get(id);
        const dest = db.prepare('SELECT path FROM categories WHERE id = ?').get(newParentId);
        const nextPath = dest.path + id + '/';
        db.prepare('UPDATE categories SET parent_id = ? WHERE id = ?').run(newParentId, id);
        db.prepare('UPDATE categories SET path = ? || substr(path, ?) WHERE path LIKE ?')
          .run(nextPath, node.path.length + 1, node.path.slice(0, -1) + '%');
        return nextPath;
      }
    `,
    issues: [
      { match: "const nextPath = dest.path + id + '/';", category: 'bug', note: 'Nothing checks that both categories exist or that the destination is outside the node\'s subtree: moving Kitchen under Knives creates a cycle. Return not_found / cycle (409) before writing.' },
      { match: "db.prepare('UPDATE categories SET parent_id = ? WHERE id = ?')", category: 'bug', note: '`parent_id` and the paths are written by two statements with no transaction, so a failure (or a reader) in between sees a half-moved tree. Do the reads and both writes inside `BEGIN IMMEDIATE` ... `COMMIT`.' },
      { match: "node.path.slice(0, -1) + '%'", category: 'bug', note: 'Dropping the trailing slash makes the pattern `/1/4%`, which also matches `/1/40/...`, so Garden is dragged along. Keep the separator: `node.path + \'%\'`.' },
    ],
    explanation: 'The fixed version is the challenge `move-category`: read both paths inside the transaction, refuse missing nodes and cycles, then update `parent_id` and every path under the slash-terminated prefix, and commit.',
    skills: ['data-integrity', 'code-reading'],
  }),
  writtenEx({
    slug: 'explain-tree-paths',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: materialized paths',
    prompt: 'In 2–3 sentences, explain what a materialized path makes cheap, what a move must do, and which move it must refuse.',
    solution: 'Each node stores its full ancestry as a slash-terminated path, so a subtree is one prefix match and breadcrumbs come straight from the path. A move rewrites the path of the node and every descendant in one transaction, and it is refused when the destination lies inside the node\'s own subtree, because that would create a cycle.',
    rubric: [
      { id: 'prefix', label: 'Subtrees by prefix (with the trailing separator) and breadcrumbs from the path.' },
      { id: 'move-why', label: 'A move rewrites every descendant\'s path in one transaction and refuses a destination inside its own subtree (a cycle).' },
    ],
    hints: ['What do reads gain, and what do moves pay?'],
    explanation: 'Materialized paths trade cheap reads for more work on moves, which fits trees that are read constantly and moved rarely: categories, folders, comment threads.',
    skills: ['data-integrity'],
  }),
]);

export default module_(M, 'Hierarchies', [treePaths]);
