import { lesson, module_, codeEx, quiz, outputEx, flashcard, spotEx, matchEx, stepsEx, parsonsEx, fillEx, writtenEx, code } from '../_lib.mjs';
import { crudHelpers, DB, USABLE } from '../_crud.mjs';
import { COUNT_EXECS, TX_LOG, txWrapped, raceBefore, COUNT_SQL, VISIBLE_SQL, TOTAL_SQL } from './_local.mjs';

const { t, ref, S, has } = crudHelpers('crud-relations');
const M = 'rollups';

const COUNTS = "plain(db.prepare('SELECT id, comment_count FROM posts ORDER BY id').all())";
const COMMENT_POSTS = "plain(db.prepare('SELECT id, post_id FROM comments ORDER BY id').all())";
const HIDDEN = "plain(db.prepare('SELECT id, hidden FROM comments ORDER BY id').all())";
const ULOG = "db.prepare('SELECT post_id FROM ulog ORDER BY rowid').all().map((r) => r.post_id)";
const OLOG = "db.prepare('SELECT order_id FROM olog ORDER BY rowid').all().map((r) => r.order_id)";
// Five posts (ids 1, 2, 3, 7, 9); posts 2, 7 and 9 have a wrong stored count. ulog records every UPDATE of posts.
const DRIFT_SQL = "db.exec(\"CREATE TABLE posts(id INTEGER PRIMARY KEY, title TEXT NOT NULL, comment_count INTEGER NOT NULL DEFAULT 0); CREATE TABLE comments(id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, body TEXT NOT NULL); INSERT INTO posts VALUES (1,'a',2),(2,'b',5),(3,'c',0),(7,'d',4),(9,'e',0); INSERT INTO comments VALUES (1,1,'x'),(2,1,'x'),(3,2,'x'),(4,9,'x'),(5,9,'x'),(6,9,'x'); CREATE TABLE ulog(post_id INTEGER NOT NULL); CREATE TRIGGER ulog_u AFTER UPDATE ON posts BEGIN INSERT INTO ulog VALUES (new.id); END;\");";
const BUMP_ALL = 'UPDATE posts SET comment_count = comment_count + 10';

// ---------- Lesson 1: counters in the same transaction ----------

const counters = lesson('counter-caches', 'Counter Caches Beyond Plus One', `
## Storing an answer you could compute

A post list shows "12 comments" next to every title. A **counter cache** stores that number on the parent (\`posts.comment_count\`) so the list reads a plain column instead of counting comment rows on every page view. A **rollup** is the same idea for a sum or other aggregate (\`orders.total_cents\`). Both are **denormalisation**: one fact now lives in two places, and they can disagree.

*System Design for CRUD Apps* introduces the counter and its two basic write paths: adding a comment bumps the count and deleting one decrements it, each in the same transaction, with a **relative** update (\`comment_count = comment_count + 1\`) so that two overlapping requests both count. This lesson assumes that and covers what goes wrong next: the write paths that are not a simple insert or delete.

### The rule behind every case

The counter states how many children currently **belong to and count for** the parent. It must change exactly when a row enters or leaves that set, in the same transaction as the row change, by a relative update. That gives the cases the basic version misses:

- **Move** a comment to another post → two parents change: −1 on the old, +1 on the new.
- **Conditional counters.** If the list shows *visible* comments, hiding one is a −1 and unhiding a +1, although no row was inserted or deleted.
- **Idempotent operations.** Hiding a comment that is already hidden, or moving it to the post it is already on, changes nothing, so the counter must not move either.
- **Bulk writes, imports, admin scripts** → the same rules, or a recount of the touched parents afterwards.

### Worked example: a move touches two counters

\`\`\`js
db.exec('BEGIN IMMEDIATE');
try {
  const c = db.prepare('SELECT post_id FROM comments WHERE id = ?').get(commentId);
  if (c.post_id === toPostId) { db.exec('ROLLBACK'); return; }            // nothing moves
  db.prepare('UPDATE comments SET post_id = ? WHERE id = ?').run(toPostId, commentId);
  db.prepare('UPDATE posts SET comment_count = comment_count - 1 WHERE id = ?').run(c.post_id);
  db.prepare('UPDATE posts SET comment_count = comment_count + 1 WHERE id = ?').run(toPostId);
  db.exec('COMMIT');
} catch (error) { db.exec('ROLLBACK'); throw error; }
\`\`\`

Line by line: the old parent is read **inside** the transaction, because it decides which counter goes down. A move to the same post returns before any write. The three updates are one unit: if the last one fails, the comment is back on its old post and both counts are as before. Both counter updates are relative, so increments made by other requests are never overwritten with a stale number.

### Counts versus sums

For a count, ±1 is easy to get right. For a sum such as an order total, a delta means knowing the old quantity and price of the edited line. It is usually simpler and safer to **recompute the rollup from its source rows** inside the transaction, for that one parent:

\`\`\`sql
UPDATE orders SET total_cents =
  (SELECT COALESCE(SUM(qty * unit_cents), 0) FROM order_lines WHERE order_id = ?)
WHERE id = ?;
\`\`\`

An order has few lines, so the recompute is cheap, and it repairs any earlier error as a side effect. \`SUM\` over no rows is NULL, hence the \`COALESCE\`. The \`WHERE id = ?\` matters: without it the statement rewrites every order in the table on each edit.

### Common mistakes

- Treating a move as "just an UPDATE of post_id" and forgetting both counters.
- Adjusting the counter for an operation that changed nothing (double hide, double delete, move to the same parent).
- Read-modify-write in application code instead of a relative update.
- Updating the counter after the transaction commits, or in a separate request.
- A rollup recompute with no \`WHERE\` on the parent.
- Showing a cached count next to a list filtered by permissions, where the true visible number differs per user.
`, [
  quiz({
    slug: 'quiz-counter-where',
    prompt: 'A handler moves a comment to another post and must correct both posts\' `comment_count`. Where do the two counter updates belong?',
    options: [
      'In a background job that runs after the response',
      'In the same transaction as the move',
      'In the client, which re-sends both new counts',
      'Right after the commit',
    ],
    answer: 1,
    hints: ['What if the process stops between the writes?'],
    explanation: 'Only a shared transaction guarantees that the comment and both counts change together. Any gap between them, however small, is a place where a crash or an error leaves a counter wrong for good.',
    skills: ['sql-transactions'],
  }),
  fillEx({
    slug: 'fill-relative-update',
    title: 'Two relative updates',
    prompt: 'A comment moves from post `?` (old) to post `?` (new). Complete the two counter statements so neither reads the count into application code.',
    template: 'UPDATE posts SET comment_count = comment_count ___ 1 WHERE id = ?;  -- old post\nUPDATE posts SET comment_count = ___ + 1 WHERE id = ?;  -- new post',
    blanks: [['-'], ['comment_count', 'posts.comment_count']],
    hints: ['One parent loses a comment, the other gains one.'],
    explanation: 'The database evaluates each expression against the current row while holding its lock, so concurrent changes to either counter are kept. A value computed earlier in JavaScript may already be stale when it is written.',
  }),
  stepsEx({
    slug: 'worked-move-comment',
    title: 'Moving a comment between posts',
    prompt: 'Post 1 has `comment_count = 2`, post 2 has `comment_count = 1`. A moderator moves comment 2 from post 1 to post 2.',
    steps: [
      { text: 'The transaction begins and loads comment 2 with its current `post_id` (1).',
        question: 'How many counter updates does a correct move need?',
        options: ['One', 'Two', 'None'], answer: 1 },
      { text: 'The comment leaves one parent and joins another, so both counters change: post 1 becomes 1, post 2 becomes 2.',
        question: 'The second counter update throws. What must post 1\'s count be afterwards?',
        options: ['1', '2', '0'], answer: 1 },
      { text: 'Everything rolls back: the comment is still on post 1 and its count is still 2. A move is the write path most often forgotten, because it looks like "just an UPDATE of post_id".',
        question: 'The moderator "moves" comment 2 to the post it is already on. What should change?',
        options: ['Both counters, cancelling out', 'Only the target counter', 'Nothing'], answer: 2 },
      { text: 'A move to the same parent is a no-op: return early without writing. Subtracting and adding on the same row would be harmless here, but skipping it avoids a pointless write and an audit entry for a change that did not happen.' },
    ],
    hints: ['A row left one parent and joined another.'],
    explanation: 'Each parent whose membership changed gets its counter adjusted in the same transaction as the move itself.',
  }),
  codeEx({
    slug: 'move-counted-comment',
    title: 'Move a comment and both counters (real SQLite)',
    prompt: `*System Design for CRUD Apps* keeps \`posts.comment_count\` right when a comment is added or deleted. Add the path it leaves out. Export \`moveCountedComment(db, commentId, toPostId)\` for \`posts(id, title, comment_count)\` and \`comments(id, post_id, body)\`. ONE transaction contains every read and write of the call:

- No such comment → \`{ ok: false, error: 'not_found' }\`.
- The comment is already on \`toPostId\` → \`{ ok: true, moved: false }\`, with **no write at all**.
- No such destination post → \`{ ok: false, error: 'destination_not_found' }\`.
- Otherwise set the comment's \`post_id\`, subtract 1 from the old post's count, add 1 to the new post's, and return \`{ ok: true, moved: true }\`.

Both counter changes must be relative (\`comment_count - 1\` / \`+ 1\`), not numbers computed in JavaScript. If any statement throws, nothing may change (roll back, rethrow). Use placeholders.`,
    starter: S('moveCountedComment(db, commentId, toPostId)'),
    solution: `export function moveCountedComment(db, commentId, toPostId) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const comment = db.prepare('SELECT post_id FROM comments WHERE id = ?').get(commentId);
    if (!comment) { db.exec('ROLLBACK'); return { ok: false, error: 'not_found' }; }
    if (comment.post_id === toPostId) { db.exec('ROLLBACK'); return { ok: true, moved: false }; }
    if (!db.prepare('SELECT id FROM posts WHERE id = ?').get(toPostId)) { db.exec('ROLLBACK'); return { ok: false, error: 'destination_not_found' }; }
    db.prepare('UPDATE comments SET post_id = ? WHERE id = ?').run(toPostId, commentId);
    db.prepare('UPDATE posts SET comment_count = comment_count - 1 WHERE id = ?').run(comment.post_id);
    db.prepare('UPDATE posts SET comment_count = comment_count + 1 WHERE id = ?').run(toPostId);
    db.exec('COMMIT');
    return { ok: true, moved: true };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}`,
    tests: [
      t('moves the comment and both counts', `${has('moveCountedComment')} ${DB} ${COUNT_SQL} assert.deepStrictEqual(mod.moveCountedComment(db, 2, 3), { ok: true, moved: true }); assert.deepStrictEqual(${COMMENT_POSTS}, [{ id: 1, post_id: 1 }, { id: 2, post_id: 3 }, { id: 3, post_id: 2 }]); assert.deepStrictEqual(${COUNTS}, [{ id: 1, comment_count: 1 }, { id: 2, comment_count: 1 }, { id: 3, comment_count: 1 }], 'post 1 loses one, post 3 gains one, post 2 is not involved'); assert.deepStrictEqual(${ULOG}.sort(), [1, 3], 'exactly the two affected posts are written'); ${USABLE}`),
      t('a move to the same post writes nothing', `${has('moveCountedComment')} ${DB} ${COUNT_SQL} assert.deepStrictEqual(mod.moveCountedComment(db, 2, 1), { ok: true, moved: false }); assert.deepStrictEqual(${ULOG}, [], 'no counter may be written when nothing moved'); assert.deepStrictEqual(${COUNTS}.map((r) => r.comment_count), [2, 1, 0]); mod.moveCountedComment(db, 2, 3); assert.deepStrictEqual(mod.moveCountedComment(db, 2, 3), { ok: true, moved: false }, 'a repeated move is a no-op'); assert.deepStrictEqual(${COUNTS}.map((r) => r.comment_count), [1, 1, 1]); ${USABLE}`),
      t('missing comment and missing destination change nothing', `${has('moveCountedComment')} ${DB} ${COUNT_SQL} assert.deepStrictEqual(mod.moveCountedComment(db, 99, 2), { ok: false, error: 'not_found' }); assert.deepStrictEqual(mod.moveCountedComment(db, 1, 99), { ok: false, error: 'destination_not_found' }); assert.deepStrictEqual(${COMMENT_POSTS}, [{ id: 1, post_id: 1 }, { id: 2, post_id: 1 }, { id: 3, post_id: 2 }]); assert.deepStrictEqual(${COUNTS}.map((r) => r.comment_count), [2, 1, 0]); assert.deepStrictEqual(${ULOG}, []); ${USABLE}`),
      t('a failing counter update undoes the move', `${has('moveCountedComment')} ${DB} ${COUNT_SQL} db.exec("CREATE TRIGGER boom BEFORE UPDATE ON posts WHEN new.id = 3 BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.moveCountedComment(db, 2, 3), /disk/); assert.equal(db.prepare('SELECT post_id FROM comments WHERE id = 2').get().post_id, 1, 'the comment must be back on its old post'); assert.deepStrictEqual(${COUNTS}.map((r) => r.comment_count), [2, 1, 0], 'neither counter may keep a half-applied change'); ${USABLE} db.exec('DROP TRIGGER boom'); db.exec("CREATE TRIGGER boom BEFORE UPDATE ON posts WHEN new.id = 1 BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.moveCountedComment(db, 2, 3), /disk/); assert.deepStrictEqual(${COUNTS}.map((r) => r.comment_count), [2, 1, 0]); assert.equal(db.prepare('SELECT post_id FROM comments WHERE id = 2').get().post_id, 1); ${USABLE}`),
      t('a failing move leaves the counters alone', `${has('moveCountedComment')} ${DB} ${COUNT_SQL} db.exec("CREATE TRIGGER boom BEFORE UPDATE ON comments BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.moveCountedComment(db, 2, 3), /disk/); assert.deepStrictEqual(${COUNTS}.map((r) => r.comment_count), [2, 1, 0]); ${USABLE}`),
      t('the counter changes are relative', `${has('moveCountedComment')} ${DB} ${COUNT_SQL} ${raceBefore('/UPDATE\\s+posts/i', BUMP_ALL)} mod.moveCountedComment(db, 2, 3); assert.ok(raced(), 'change the counters with UPDATE posts ...'); assert.deepStrictEqual(plain(raceRaw('SELECT id, comment_count FROM posts ORDER BY id').all()), [{ id: 1, comment_count: 11 }, { id: 2, comment_count: 11 }, { id: 3, comment_count: 11 }], 'ten other increments landed on every post just before your first counter update ran: expected 2+10-1, 1+10 and 0+10+1. Writing a count that was read earlier loses them');`),
      t('every read and write is inside one transaction', `${has('moveCountedComment')} ${DB} ${COUNT_SQL} ${TX_LOG} mod.moveCountedComment(db, 2, 3); ${txWrapped('COMMIT')} mod.moveCountedComment(db, 2, 3); ${txWrapped('ROLLBACK')} mod.moveCountedComment(db, 99, 3); ${txWrapped('ROLLBACK')}`),
      t('ids are bound, not concatenated', `${has('moveCountedComment')} ${DB} ${COUNT_SQL} ${COUNT_EXECS} mod.moveCountedComment(db, 2, 3); assert.ok(sqlLog.length > 0 && sqlLog.every((s) => !/\\b[23]\\b/.test(s)), 'use placeholders: ' + sqlLog.join(' | '));`),
    ],
    hints: ['BEGIN, then load the comment\'s current `post_id`: it is both the "same post?" test and the counter to decrement.', 'Check the destination exists before writing anything.', 'Three updates (the comment, old post −1, new post +1), then COMMIT; ROLLBACK on every early return and in the `catch`.'],
    explanation: 'The comment left one parent and joined another, so both counters change, in the same transaction as the move: a failure in any of the three updates restores all of them. Returning early for a same-post move keeps an idempotent retry from writing anything, and relative updates let the database apply each ±1 to whatever the count is at that moment.',
    skills: ['sql-transactions', 'consistency'],
  }),
  codeEx({
    slug: 'hide-counted-comment',
    title: 'A conditional counter (real SQLite)',
    prompt: `Here \`posts.comment_count\` counts only **visible** comments: \`comments(id, post_id, body, hidden)\` with \`hidden\` 0 or 1. Export \`setCommentHidden(db, commentId, hidden)\` (\`hidden\` is a boolean). ONE transaction contains every read and write of the call:

- No such comment → \`{ ok: false, error: 'not_found' }\`.
- The comment is already in the requested state → \`{ ok: true, changed: false }\`, with **no write at all** (hiding twice must not subtract twice).
- Otherwise store the new state and adjust **its post's** count: −1 when hiding, +1 when unhiding. Return \`{ ok: true, changed: true }\`.

Use a relative counter update and placeholders. If either statement throws, neither may take effect (roll back, rethrow).`,
    starter: S('setCommentHidden(db, commentId, hidden)'),
    solution: `export function setCommentHidden(db, commentId, hidden) {
  const next = hidden ? 1 : 0;
  db.exec('BEGIN IMMEDIATE');
  try {
    const comment = db.prepare('SELECT post_id, hidden FROM comments WHERE id = ?').get(commentId);
    if (!comment) { db.exec('ROLLBACK'); return { ok: false, error: 'not_found' }; }
    if (comment.hidden === next) { db.exec('ROLLBACK'); return { ok: true, changed: false }; }
    db.prepare('UPDATE comments SET hidden = ? WHERE id = ?').run(next, commentId);
    db.prepare('UPDATE posts SET comment_count = comment_count + ? WHERE id = ?').run(next ? -1 : 1, comment.post_id);
    db.exec('COMMIT');
    return { ok: true, changed: true };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}`,
    tests: [
      t('hiding subtracts, unhiding adds, on the right post', `${has('setCommentHidden')} ${DB} ${VISIBLE_SQL} assert.deepStrictEqual(mod.setCommentHidden(db, 1, true), { ok: true, changed: true }); assert.deepStrictEqual(${COUNTS}, [{ id: 1, comment_count: 1 }, { id: 2, comment_count: 1 }]); assert.deepStrictEqual(mod.setCommentHidden(db, 3, false), { ok: true, changed: true }); assert.deepStrictEqual(${COUNTS}, [{ id: 1, comment_count: 2 }, { id: 2, comment_count: 1 }]); assert.deepStrictEqual(mod.setCommentHidden(db, 4, true), { ok: true, changed: true }); assert.deepStrictEqual(${COUNTS}, [{ id: 1, comment_count: 2 }, { id: 2, comment_count: 0 }]); assert.deepStrictEqual(${HIDDEN}, [{ id: 1, hidden: 1 }, { id: 2, hidden: 0 }, { id: 3, hidden: 0 }, { id: 4, hidden: 1 }]); ${USABLE}`),
      t('repeating a request changes nothing', `${has('setCommentHidden')} ${DB} ${VISIBLE_SQL} mod.setCommentHidden(db, 1, true); db.exec('DELETE FROM ulog'); assert.deepStrictEqual(mod.setCommentHidden(db, 1, true), { ok: true, changed: false }); assert.deepStrictEqual(mod.setCommentHidden(db, 3, true), { ok: true, changed: false }, 'comment 3 was hidden from the start'); assert.deepStrictEqual(mod.setCommentHidden(db, 2, false), { ok: true, changed: false }); assert.deepStrictEqual(${COUNTS}, [{ id: 1, comment_count: 1 }, { id: 2, comment_count: 1 }], 'a second hide must not subtract again'); assert.deepStrictEqual(${ULOG}, [], 'no counter may be written when the state did not change'); ${USABLE}`),
      t('missing comment', `${has('setCommentHidden')} ${DB} ${VISIBLE_SQL} assert.deepStrictEqual(mod.setCommentHidden(db, 99, true), { ok: false, error: 'not_found' }); assert.deepStrictEqual(${ULOG}, []); ${USABLE}`),
      t('counter update fails → the comment keeps its state', `${has('setCommentHidden')} ${DB} ${VISIBLE_SQL} db.exec("CREATE TRIGGER boom BEFORE UPDATE ON posts BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.setCommentHidden(db, 1, true), /disk/); assert.equal(db.prepare('SELECT hidden FROM comments WHERE id = 1').get().hidden, 0, 'the hide must roll back with the failed counter update'); ${USABLE}`),
      t('state update fails → the counter does not move', `${has('setCommentHidden')} ${DB} ${VISIBLE_SQL} db.exec("CREATE TRIGGER boom BEFORE UPDATE ON comments BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.setCommentHidden(db, 1, true), /disk/); assert.deepStrictEqual(${COUNTS}, [{ id: 1, comment_count: 2 }, { id: 2, comment_count: 1 }]); ${USABLE}`),
      t('the counter change is relative', `${has('setCommentHidden')} ${DB} ${VISIBLE_SQL} ${raceBefore('/UPDATE\\s+posts/i', BUMP_ALL)} mod.setCommentHidden(db, 2, true); assert.ok(raced(), 'change the counter with UPDATE posts ...'); assert.deepStrictEqual(plain(raceRaw('SELECT id, comment_count FROM posts ORDER BY id').all()), [{ id: 1, comment_count: 11 }, { id: 2, comment_count: 11 }], 'ten other increments landed just before your counter update ran: expected 2 + 10 - 1 = 11');`),
      t('every read and write is inside one transaction', `${has('setCommentHidden')} ${DB} ${VISIBLE_SQL} ${TX_LOG} mod.setCommentHidden(db, 1, true); ${txWrapped('COMMIT')} mod.setCommentHidden(db, 1, true); ${txWrapped('ROLLBACK')}`),
    ],
    hints: ['Load the comment\'s `post_id` and current `hidden` inside the transaction.', 'Compare the stored state with the requested one first: equal means return without writing.', 'Then one UPDATE of the comment and one relative UPDATE of its post (−1 for hide, +1 for unhide).'],
    explanation: 'No row is inserted or deleted, yet the set the counter describes (visible comments) changes, so the counter must follow. Tying the adjustment to an actual state change is what makes the operation idempotent: a repeated "hide" finds the comment already hidden and leaves the count alone.',
    skills: ['sql-transactions', 'idempotency'],
    reviewOf: ref(M, 'counter-caches', 'set-line-qty'),
  }),
  codeEx({
    slug: 'set-line-qty',
    title: 'Challenge: keep an order total right (real SQLite)',
    difficulty: 3,
    prompt: `Export \`setLineQty(db, lineId, qty)\` for \`orders(id, total_cents)\` and \`order_lines(id, order_id, qty, unit_cents)\`. \`orders.total_cents\` is a stored rollup of \`SUM(qty * unit_cents)\` over the order's lines.

- \`qty\` is not an integer ≥ 0 → \`{ ok: false, error: 'invalid_qty' }\`, without touching the database.
- No such line → \`{ ok: false, error: 'not_found' }\`.
- \`qty\` is 0 → delete the line. Otherwise set its quantity.
- Then **recompute** that order's total from its lines in SQL (do not apply a delta; an order with no lines totals 0) and return \`{ ok: true, totalCents }\`.

All of it in ONE transaction; if any statement throws, nothing may change. **Only the affected order's row may be written**: other orders are not recomputed. Use placeholders.`,
    starter: S('setLineQty(db, lineId, qty)'),
    solution: `export function setLineQty(db, lineId, qty) {
  if (!Number.isInteger(qty) || qty < 0) return { ok: false, error: 'invalid_qty' };
  db.exec('BEGIN IMMEDIATE');
  try {
    const line = db.prepare('SELECT order_id FROM order_lines WHERE id = ?').get(lineId);
    if (!line) { db.exec('ROLLBACK'); return { ok: false, error: 'not_found' }; }
    if (qty === 0) db.prepare('DELETE FROM order_lines WHERE id = ?').run(lineId);
    else db.prepare('UPDATE order_lines SET qty = ? WHERE id = ?').run(qty, lineId);
    db.prepare('UPDATE orders SET total_cents = (SELECT COALESCE(SUM(qty * unit_cents), 0) FROM order_lines WHERE order_id = ?) WHERE id = ?').run(line.order_id, line.order_id);
    const { total_cents } = db.prepare('SELECT total_cents FROM orders WHERE id = ?').get(line.order_id);
    db.exec('COMMIT');
    return { ok: true, totalCents: total_cents };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}`,
    tests: (() => {
      const TOTALS = "plain(db.prepare('SELECT id, total_cents FROM orders ORDER BY id').all())";
      return [
        t('updates the line and the total', `${has('setLineQty')} ${DB} ${TOTAL_SQL} assert.deepStrictEqual(mod.setLineQty(db, 11, 4), { ok: true, totalCents: 2700 }); assert.equal(db.prepare('SELECT qty FROM order_lines WHERE id = 11').get().qty, 4); assert.deepStrictEqual(${TOTALS}, [{ id: 1, total_cents: 2700 }, { id: 2, total_cents: 900 }, { id: 3, total_cents: 0 }]); ${USABLE}`),
        t('only the affected order is written', `${has('setLineQty')} ${DB} ${TOTAL_SQL} mod.setLineQty(db, 11, 4); assert.deepStrictEqual(${OLOG}, [1], 'orders updated by this call: only order 1 may be written'); db.exec('UPDATE orders SET total_cents = 12345 WHERE id = 2'); db.exec('DELETE FROM olog'); mod.setLineQty(db, 12, 3); assert.deepStrictEqual(${OLOG}, [1]); assert.equal(db.prepare('SELECT total_cents FROM orders WHERE id = 2').get().total_cents, 12345, 'another order\\'s stored total is none of this call\\'s business');`),
        t('zero removes the line; no lines totals 0', `${has('setLineQty')} ${DB} ${TOTAL_SQL} assert.deepStrictEqual(mod.setLineQty(db, 11, 0), { ok: true, totalCents: 700 }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM order_lines WHERE id = 11').get().n, 0); assert.deepStrictEqual(mod.setLineQty(db, 21, 0), { ok: true, totalCents: 0 }); assert.deepStrictEqual(${TOTALS}, [{ id: 1, total_cents: 700 }, { id: 2, total_cents: 0 }, { id: 3, total_cents: 0 }]); ${USABLE}`),
        t('recomputes from the lines instead of applying a delta', `${has('setLineQty')} ${DB} ${TOTAL_SQL} db.exec('UPDATE orders SET total_cents = 1 WHERE id = 1'); assert.deepStrictEqual(mod.setLineQty(db, 12, 2), { ok: true, totalCents: 2400 }, 'the stored total was already wrong (1); a recompute from the lines gives 2*500 + 2*700');`),
        t('invalid input and missing line change nothing', `${has('setLineQty')} ${DB} ${TOTAL_SQL} for (const bad of [-1, 1.5, '3', null]) assert.deepStrictEqual(mod.setLineQty(db, 11, bad), { ok: false, error: 'invalid_qty' }, 'qty ' + JSON.stringify(bad)); assert.deepStrictEqual(mod.setLineQty(db, 99, 2), { ok: false, error: 'not_found' }); assert.equal(db.prepare('SELECT qty FROM order_lines WHERE id = 11').get().qty, 2); assert.deepStrictEqual(${OLOG}, []); ${USABLE}`),
        t('total update fails → the line keeps its quantity', `${has('setLineQty')} ${DB} ${TOTAL_SQL} db.exec("CREATE TRIGGER boom BEFORE UPDATE ON orders BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.setLineQty(db, 11, 9), /disk/); assert.equal(db.prepare('SELECT qty FROM order_lines WHERE id = 11').get().qty, 2, 'the line change must roll back with the failed total'); assert.throws(() => mod.setLineQty(db, 12, 0), /disk/); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM order_lines').get().n, 3, 'the delete must roll back too'); ${USABLE}`),
        t('line update fails → the total is untouched', `${has('setLineQty')} ${DB} ${TOTAL_SQL} db.exec("CREATE TRIGGER boom BEFORE UPDATE ON order_lines BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.setLineQty(db, 11, 9), /disk/); assert.deepStrictEqual(${OLOG}, []); ${USABLE}`),
        t('one transaction; the total is computed by the database', `${has('setLineQty')} ${DB} ${TOTAL_SQL} ${TX_LOG} mod.setLineQty(db, 11, 3); ${txWrapped('COMMIT')} mod.setLineQty(db, 99, 3); ${txWrapped('ROLLBACK')} const sqls = []; const prepT = db.prepare.bind(db); db.prepare = (sql) => { sqls.push(sql); return prepT(sql); }; mod.setLineQty(db, 11, 5); assert.ok(sqls.some((s) => /UPDATE\\s+orders[\\s\\S]*SUM\\s*\\(/i.test(s)), 'recompute with a SUM(...) subquery inside the UPDATE of orders: ' + sqls.join(' | ')); assert.ok(sqls.every((s) => !/\\b(11|3200)\\b/.test(s)), 'use placeholders');`),
      ];
    })(),
    hints: ['Validate `qty` before BEGIN; load the line\'s `order_id` inside the transaction.', 'After the delete or update, one statement sets the total: `UPDATE orders SET total_cents = (SELECT COALESCE(SUM(qty * unit_cents), 0) FROM order_lines WHERE order_id = ?) WHERE id = ?`.', 'Do not drop the outer `WHERE id = ?`, and read the new total back before COMMIT.'],
    explanation: 'Recomputing the sum from the lines inside the transaction means the total is derived from exactly the rows this transaction leaves behind, so it cannot drift through a miscalculated delta and it heals a total that was already wrong. `COALESCE` covers the order whose last line was just removed, where `SUM` over no rows is NULL, and the outer `WHERE id = ?` keeps one edit from rewriting (and locking) every order in the table.',
    skills: ['sql-transactions', 'sql-aggregation'],
  }),
  spotEx({
    slug: 'spot-double-decrement',
    title: 'The count went negative',
    prompt: 'A user double-clicked "Delete" on the only comment of a post. Both requests returned 200 and the post now shows "-1 comments". Click the faulty line.',
    code: code`
      function removeComment(db, commentId, postId) {
        db.exec('BEGIN IMMEDIATE');
        try {
          const gone = db.prepare('DELETE FROM comments WHERE id = ? AND post_id = ?').run(commentId, postId);
          db.prepare('UPDATE posts SET comment_count = comment_count - 1 WHERE id = ?').run(postId);
          db.exec('COMMIT');
          return gone.changes === 1;
        } catch (error) { db.exec('ROLLBACK'); throw error; }
      }
    `,
    bugLines: [5],
    hints: ['What did the second request\'s DELETE remove?'],
    explanation: 'The second request deleted nothing, but line 5 subtracts regardless. Run it only `if (gone.changes === 1)`. The transaction and the relative update are both fine; the counter change is simply not tied to an actual deletion.',
    skills: ['idempotency', 'debugging'],
  }),
  matchEx({
    slug: 'match-counter-paths',
    title: 'Write path → counter change',
    prompt: 'A post\'s `comment_count` counts its visible comments. Match each write to what it must do to the counters.',
    pairs: [
      ['Hide a visible comment', 'subtract 1 from its post'],
      ['Hide a comment that is already hidden', 'leave every counter alone'],
      ['Move a visible comment to another post', 'subtract from one, add to another'],
      ['Bulk import of 5,000 comments', 'recount the affected posts'],
      ['Move a hidden comment to another post', 'move the row, counters unchanged'],
    ],
    hints: ['Ask which rows entered or left each post\'s visible set.'],
    explanation: 'The counter follows membership of the counted set: it changes exactly when a row joins or leaves it. A hidden comment is in no post\'s set, so moving it changes no count. Large batch writes are usually simpler to follow with a recount of the touched parents than with thousands of single increments.',
  }),
  flashcard({
    slug: 'card-relative-update',
    front: 'An order total is a stored rollup. After one line changes, why recompute it with `SUM` for that order instead of adding a delta?',
    back: 'A delta needs the line\'s old quantity and price and silently keeps any earlier error. Recomputing from the lines (with `WHERE id = ?` on the order) is derived from what is actually stored, and repairs a wrong total as a side effect.',
    explanation: 'Deltas suit counts, where the change is always ±1. For sums over a handful of child rows, recomputing inside the transaction is cheap and self-correcting.',
  }),
]);

// ---------- Lesson 2: drift, repair, and when not to ----------

const drift = lesson('drift-repair', 'Drift, Repair and When Not to Denormalise', `
## Assume the counter will be wrong one day

Even with careful code, stored counts **drift**: a script deletes rows directly, a deploy ships a write path without the increment, a restore brings back comments but not counters. *System Design for CRUD Apps* repairs drift with a single \`UPDATE\` that touches only the wrong rows. This lesson builds the operations around that statement: measuring drift, repairing a large table safely, and deciding who maintains the counter in the first place.

**Drift detection** compares the stored value with the truth and reports the difference:

\`\`\`sql
SELECT p.id, p.comment_count AS stored, COUNT(c.id) AS actual
FROM posts p LEFT JOIN comments c ON c.post_id = p.id
GROUP BY p.id
HAVING p.comment_count <> COUNT(c.id);
\`\`\`

Line by line: the LEFT JOIN keeps posts with no comments (a post that claims 3 and has 0 is exactly what we are hunting). \`HAVING\` filters after grouping, so only disagreeing rows come back. An empty result means no drift. Run it on a schedule and alert on the row count: a number that grows points at a broken write path, and whether stored is above or below actual tells you which kind.

**A repair (recount) job** for a big table needs three properties:

- **Batched.** One \`UPDATE\` over a million parents holds locks for a long time. Walk the table in id order, a few hundred rows per transaction, passing the last id as a cursor (keyset paging, introduced in *System Design for CRUD Apps*; *Background Jobs & Queues* covers running such jobs).
- **Idempotent.** It sets \`count = (recomputed)\`, never \`count + difference\`, so running it twice is harmless.
- **Writes only what is wrong.** Rows that are already right are skipped, which keeps the job cheap and its "fixed N" output meaningful.

### Triggers or application code?

| | triggers | application code |
|---|---|---|
| covers scripts, imports, other services | most writes to the table (see the caveat) | only paths that call your function |
| visible in code review | hidden in the schema | in plain sight |
| testable with the app's test suite | needs database tests | ordinary unit and integration tests |
| logic beyond ±1 (permissions, soft deletes) | awkward in SQL | natural |

Neither is simply better. Triggers suit simple counters on tables many things write to; application code suits rules with business conditions.

**The trigger caveat.** Triggers do not see every way a row can disappear. In SQLite, \`INSERT OR REPLACE\` (and \`REPLACE INTO\`) removes the conflicting row **without firing delete triggers** unless \`PRAGMA recursive_triggers\` is on, and then fires the insert trigger: replacing an existing comment makes the count go up by one while the number of rows stays the same. Deleting a parent row also takes its counter with it, which is fine, but a \`TRUNCATE\` in other databases, a disabled trigger during a bulk load, or a restore can all bypass trigger logic. So triggers reduce drift; they do not remove the need for the drift check.

### When not to denormalise

A counter cache is a trade: faster reads for more complex writes and a new kind of bug. Skip it when:

- the live query is already fast (an indexed \`COUNT\` over a few dozen rows);
- writes are far more frequent than reads of the number;
- the number depends on the viewer (permissions, filters), so one stored value is wrong for most people;
- an approximate or slightly stale number from a read-side cache would do. *Performance & Caching* covers that route.

Measure first. An index on \`comments(post_id)\` is the cheapest "counter cache" there is.

### Common mistakes

- No drift check, so wrong counts are found by customers.
- A repair that uses an inner join and never fixes parents whose true count is zero.
- Repairing with deltas instead of absolute values.
- One giant recount statement on a hot table.
- Believing triggers make drift impossible.
- Denormalising before measuring the query it replaces.
`, [
  quiz({
    slug: 'quiz-drift-meaning',
    prompt: 'The nightly drift check for `posts.comment_count` used to return 0 rows. This week it returns 40, then 85, then 130. What does that pattern most likely mean?',
    options: [
      'The check itself is too slow',
      'Some write path changes comments without updating the counter',
      'The repair job should run more often',
      'Counter caches cannot be trusted and should be removed entirely',
    ],
    answer: 1,
    hints: ['Drift that keeps growing has a source.'],
    explanation: 'A steadily growing count means something keeps producing wrong values: a new endpoint, a script or a bulk action that skips the counter. Repairing more often hides the symptom; the fix is to find and correct that path.',
    skills: ['observability'],
  }),
  outputEx({
    slug: 'output-drift',
    title: 'Which posts drifted?',
    prompt: 'What does this print?',
    code: code`
      const posts = [{ id: 1, comment_count: 2 }, { id: 2, comment_count: 3 }, { id: 3, comment_count: 1 }];
      const comments = [{ post_id: 1 }, { post_id: 1 }, { post_id: 2 }];
      const actual = new Map();
      for (const c of comments) actual.set(c.post_id, (actual.get(c.post_id) ?? 0) + 1);
      for (const p of posts) {
        const real = actual.get(p.id) ?? 0;
        if (real !== p.comment_count) console.log(p.id, 'stored', p.comment_count, 'actual', real);
      }
    `,
    hints: ['Post 3 has no comments at all. Is it in the map?'],
    explanation: 'Post 1 is right. Post 2 claims 3 and has 1. Post 3 claims 1 and has none: it is missing from the map, so the `?? 0` is what lets the check catch it. In SQL the same role is played by the LEFT JOIN.',
  }),
  codeEx({
    slug: 'find-drift',
    title: 'Report drift in one query (real SQLite)',
    prompt: '*System Design for CRUD Apps* fixes drifted counters in one statement. Before fixing, an operator wants to **see** the drift. Export `findDrift(db)` for `posts(id, title, comment_count)` and `comments(id, post_id, body)`. Return `{ postId, stored, actual }` for every post whose stored `comment_count` differs from its real number of comments, ordered by post id, and write nothing. Posts with **no comments** but a non-zero stored count must be reported. Run ONE statement however many posts exist.',
    starter: S('findDrift(db)'),
    solution: `export function findDrift(db) {
  return db.prepare('SELECT p.id AS postId, p.comment_count AS stored, COUNT(c.id) AS actual FROM posts p LEFT JOIN comments c ON c.post_id = p.id GROUP BY p.id HAVING p.comment_count <> COUNT(c.id) ORDER BY p.id').all().map((r) => ({ postId: r.postId, stored: r.stored, actual: r.actual }));
}`,
    tests: [
      t('a consistent database reports nothing', `${has('findDrift')} ${DB} ${DRIFT_SQL} db.exec('UPDATE posts SET comment_count = (SELECT COUNT(*) FROM comments c WHERE c.post_id = posts.id)'); assert.deepStrictEqual(plain(mod.findDrift(db)), []);`),
      t('reports too high, too low and phantom counts', `${has('findDrift')} ${DB} ${DRIFT_SQL} assert.deepStrictEqual(plain(mod.findDrift(db)), [{ postId: 2, stored: 5, actual: 1 }, { postId: 7, stored: 4, actual: 0 }, { postId: 9, stored: 0, actual: 3 }], 'post 7 has no comments but claims 4; post 9 has 3 and claims 0');`),
      t('reporting writes nothing', `${has('findDrift')} ${DB} ${DRIFT_SQL} mod.findDrift(db); assert.deepStrictEqual(${ULOG}, [], 'findDrift only reports'); assert.deepStrictEqual(${COUNTS}.map((r) => r.comment_count), [2, 5, 0, 4, 0]);`),
      t('one statement for many posts', `${has('findDrift')} ${DB} ${DRIFT_SQL} const ins = db.prepare('INSERT INTO posts VALUES (?, ?, ?)'); for (let i = 20; i < 70; i++) ins.run(i, 'p' + i, i % 10 === 0 ? 1 : 0); ${COUNT_EXECS} const got = mod.findDrift(db); assert.equal(execs(), 1, 'ran ' + execs() + ' statements: compare in SQL, not with a query per post'); assert.deepStrictEqual(got.map((r) => r.postId), [2, 7, 9, 20, 30, 40, 50, 60]);`),
    ],
    hints: ['`LEFT JOIN` comments to posts and `GROUP BY` the post, as in a list-with-counts query.', '`HAVING p.comment_count <> COUNT(c.id)` keeps only the rows that disagree.'],
    explanation: 'The query computes the true count for every post and lets `HAVING` discard the ones that agree, so the result is the drift report itself: how many rows, and in which direction. The LEFT JOIN matters most here: posts with zero real comments and a non-zero counter are a typical kind of drift, and an inner join would never show them.',
    skills: ['sql-aggregation', 'data-integrity'],
    reviewOf: ref(M, 'drift-repair', 'repair-counts'),
  }),
  codeEx({
    slug: 'repair-counts',
    title: 'Challenge: a batched, idempotent recount (real SQLite)',
    difficulty: 3,
    prompt: `The one-statement repair from *System Design for CRUD Apps* rewrites the whole table at once. For a large table, do it in batches. Export \`repairCounts(db, afterId, batchSize)\` for \`posts(id, title, comment_count)\` and \`comments(id, post_id, body)\`. One call examines the next \`batchSize\` posts with \`id > afterId\` in id order and sets \`comment_count\` to the real number of comments for the posts **in that batch whose stored count is wrong**. ONE transaction contains every read and write of the call.

Return \`{ fixed, nextAfterId }\`:

- \`fixed\`: how many posts were corrected;
- \`nextAfterId\`: the id of the last post examined, or \`null\` when fewer than \`batchSize\` posts were left (the job is finished).

Rows that are already correct must not be written. Posts outside the batch must not be touched. Calling it again over the same range fixes nothing (\`fixed: 0\`). Use placeholders.`,
    starter: S('repairCounts(db, afterId, batchSize)'),
    solution: `export function repairCounts(db, afterId, batchSize) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const ids = db.prepare('SELECT id FROM posts WHERE id > ? ORDER BY id LIMIT ?').all(afterId, batchSize).map((r) => r.id);
    let fixed = 0;
    if (ids.length) {
      const res = db.prepare('UPDATE posts SET comment_count = (SELECT COUNT(*) FROM comments c WHERE c.post_id = posts.id) WHERE id > ? AND id <= ? AND comment_count <> (SELECT COUNT(*) FROM comments c WHERE c.post_id = posts.id)').run(afterId, ids[ids.length - 1]);
      fixed = Number(res.changes);
    }
    db.exec('COMMIT');
    return { fixed, nextAfterId: ids.length < batchSize ? null : ids[ids.length - 1] };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}`,
    tests: [
      t('fixes only the drifted rows of the first batch', `${has('repairCounts')} ${DB} ${DRIFT_SQL} assert.deepStrictEqual(mod.repairCounts(db, 0, 2), { fixed: 1, nextAfterId: 2 }); assert.deepStrictEqual(${COUNTS}, [{ id: 1, comment_count: 2 }, { id: 2, comment_count: 1 }, { id: 3, comment_count: 0 }, { id: 7, comment_count: 4 }, { id: 9, comment_count: 0 }], 'posts 7 and 9 are outside the first batch'); assert.deepStrictEqual(${ULOG}, [2], 'post 1 was already right and must not be written'); ${USABLE}`),
      t('walks the table by cursor to the end', `${has('repairCounts')} ${DB} ${DRIFT_SQL} const steps = []; let after = 0; while (after !== null) { const r = mod.repairCounts(db, after, 2); steps.push(r); after = r.nextAfterId; if (steps.length > 10) break; } assert.deepStrictEqual(steps, [{ fixed: 1, nextAfterId: 2 }, { fixed: 1, nextAfterId: 7 }, { fixed: 1, nextAfterId: null }]); assert.deepStrictEqual(${COUNTS}, [{ id: 1, comment_count: 2 }, { id: 2, comment_count: 1 }, { id: 3, comment_count: 0 }, { id: 7, comment_count: 0 }, { id: 9, comment_count: 3 }]); assert.deepStrictEqual(${ULOG}, [2, 7, 9]);`),
      t('zero-comment posts are repaired', `${has('repairCounts')} ${DB} ${DRIFT_SQL} mod.repairCounts(db, 3, 1); assert.equal(db.prepare('SELECT comment_count FROM posts WHERE id = 7').get().comment_count, 0, 'post 7 has no comments; its stored 4 must become 0');`),
      t('a second run fixes nothing and writes nothing', `${has('repairCounts')} ${DB} ${DRIFT_SQL} assert.deepStrictEqual(mod.repairCounts(db, 0, 100), { fixed: 3, nextAfterId: null }); db.exec('DELETE FROM ulog'); assert.deepStrictEqual(mod.repairCounts(db, 0, 100), { fixed: 0, nextAfterId: null }); assert.deepStrictEqual(${ULOG}, []); ${USABLE}`),
      t('a full last batch returns a cursor, then finishes', `${has('repairCounts')} ${DB} ${DRIFT_SQL} assert.deepStrictEqual(mod.repairCounts(db, 0, 5), { fixed: 3, nextAfterId: 9 }); assert.deepStrictEqual(mod.repairCounts(db, 9, 5), { fixed: 0, nextAfterId: null }); ${USABLE}`),
      t('a failed batch rolls back as a whole', `${has('repairCounts')} ${DB} ${DRIFT_SQL} db.exec("CREATE TRIGGER boom BEFORE UPDATE ON posts WHEN new.id = 9 BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.repairCounts(db, 0, 100), /disk/); assert.deepStrictEqual(${COUNTS}.map((r) => r.comment_count), [2, 5, 0, 4, 0], 'no post of the failed batch may stay half repaired'); ${USABLE}`),
      t('the batch is read and repaired inside one transaction', `${has('repairCounts')} ${DB} ${DRIFT_SQL} ${TX_LOG} mod.repairCounts(db, 0, 2); ${txWrapped('COMMIT')} mod.repairCounts(db, 9, 2); assert.equal(txLog[0], 'BEGIN', 'even an empty batch reads inside the transaction: ' + txLog.join(', ')); assert.ok(txLog.at(-1) === 'COMMIT' || txLog.at(-1) === 'ROLLBACK', 'the transaction must be closed: ' + txLog.join(', '));`),
      t('ids and sizes are bound', `${has('repairCounts')} ${DB} ${DRIFT_SQL} ${COUNT_EXECS} mod.repairCounts(db, 2, 3); assert.ok(sqlLog.length > 0 && sqlLog.every((s) => !/\\b[2379]\\b/.test(s)), 'use placeholders: ' + sqlLog.join(' | '));`),
    ],
    hints: ['BEGIN, then the ids of the batch: `WHERE id > ? ORDER BY id LIMIT ?`.', 'One `UPDATE` over that id range that sets the count from a correlated `COUNT(*)` subquery, with `AND comment_count <> (same subquery)` so correct rows are skipped.', '`changes` is `fixed`; return the last id as the cursor unless the batch came back short. COMMIT, with ROLLBACK in the `catch`.'],
    explanation: 'The cursor makes each call a small transaction, so the job never holds locks on the whole table and can stop and resume anywhere; reading the batch and repairing it inside the same transaction means the range that was examined is the range that was fixed. Writing absolute values only where they differ makes the job idempotent and its `fixed` count a real measurement of drift. The correlated subquery (rather than a join) is what lets posts with zero comments be corrected.',
    skills: ['sql-transactions', 'background-jobs'],
  }),
  codeEx({
    slug: 'counter-triggers',
    title: 'Maintain the counter with triggers (real SQLite)',
    prompt: `Export \`createCounterTriggers(db)\` for \`posts(id, title, comment_count)\` and \`comments(id, post_id, body)\`. Create triggers on \`comments\` so that \`posts.comment_count\` stays correct for plain \`INSERT\`, \`DELETE\` and \`UPDATE\` statements, whichever program issues them:

- inserts (also several rows in one statement);
- deletes (also many at once);
- moves, done by updating a comment's \`post_id\`.

Updating other columns must not change any count. (Not covered, and not tested: \`INSERT OR REPLACE\`, which in SQLite removes the old row without firing delete triggers unless \`PRAGMA recursive_triggers\` is on. The explanation shows what happens.)`,
    starter: S('createCounterTriggers(db)'),
    solution: `export function createCounterTriggers(db) {
  db.exec('CREATE TRIGGER comments_count_ai AFTER INSERT ON comments BEGIN UPDATE posts SET comment_count = comment_count + 1 WHERE id = new.post_id; END; CREATE TRIGGER comments_count_ad AFTER DELETE ON comments BEGIN UPDATE posts SET comment_count = comment_count - 1 WHERE id = old.post_id; END; CREATE TRIGGER comments_count_au AFTER UPDATE OF post_id ON comments BEGIN UPDATE posts SET comment_count = comment_count - 1 WHERE id = old.post_id; UPDATE posts SET comment_count = comment_count + 1 WHERE id = new.post_id; END;');
}`,
    tests: [
      t('inserts are counted, one row or many', `${has('createCounterTriggers')} ${DB} ${COUNT_SQL} mod.createCounterTriggers(db); db.exec("INSERT INTO comments(post_id, body) VALUES (3,'x')"); db.exec("INSERT INTO comments(post_id, body) VALUES (1,'y'),(1,'z'),(2,'w')"); assert.deepStrictEqual(${COUNTS}, [{ id: 1, comment_count: 4 }, { id: 2, comment_count: 2 }, { id: 3, comment_count: 1 }]);`),
      t('deletes are counted, one row or many', `${has('createCounterTriggers')} ${DB} ${COUNT_SQL} mod.createCounterTriggers(db); db.exec('DELETE FROM comments WHERE id = 3'); assert.equal(db.prepare('SELECT comment_count FROM posts WHERE id = 2').get().comment_count, 0); db.exec('DELETE FROM comments WHERE post_id = 1'); assert.deepStrictEqual(${COUNTS}, [{ id: 1, comment_count: 0 }, { id: 2, comment_count: 0 }, { id: 3, comment_count: 0 }]); db.exec('DELETE FROM comments WHERE id = 999'); assert.deepStrictEqual(${COUNTS}.map((r) => r.comment_count), [0, 0, 0], 'deleting nothing changes nothing');`),
      t('a move adjusts both posts', `${has('createCounterTriggers')} ${DB} ${COUNT_SQL} mod.createCounterTriggers(db); db.exec('UPDATE comments SET post_id = 3 WHERE id = 1'); assert.deepStrictEqual(${COUNTS}, [{ id: 1, comment_count: 1 }, { id: 2, comment_count: 1 }, { id: 3, comment_count: 1 }]); db.exec('UPDATE comments SET post_id = 2'); assert.deepStrictEqual(${COUNTS}, [{ id: 1, comment_count: 0 }, { id: 2, comment_count: 3 }, { id: 3, comment_count: 0 }]);`),
      t('editing the text leaves counters alone', `${has('createCounterTriggers')} ${DB} ${COUNT_SQL} mod.createCounterTriggers(db); db.exec("UPDATE comments SET body = 'edited'"); assert.deepStrictEqual(${COUNTS}, [{ id: 1, comment_count: 2 }, { id: 2, comment_count: 1 }, { id: 3, comment_count: 0 }]); db.exec("UPDATE comments SET body = 'again', post_id = post_id"); assert.deepStrictEqual(${COUNTS}.map((r) => r.comment_count), [2, 1, 0], 'an update that keeps post_id must leave the counts as they were');`),
      t('a rolled-back statement rolls back the counter', `${has('createCounterTriggers')} ${DB} ${COUNT_SQL} mod.createCounterTriggers(db); db.exec('BEGIN'); db.exec("INSERT INTO comments(post_id, body) VALUES (1,'temp')"); assert.equal(db.prepare('SELECT comment_count FROM posts WHERE id = 1').get().comment_count, 3); db.exec('ROLLBACK'); assert.equal(db.prepare('SELECT comment_count FROM posts WHERE id = 1').get().comment_count, 2);`),
      t('an upsert that updates is not counted as an insert', `${has('createCounterTriggers')} ${DB} ${COUNT_SQL} mod.createCounterTriggers(db); db.exec("INSERT INTO comments(id, post_id, body) VALUES (1, 1, 'again') ON CONFLICT(id) DO UPDATE SET body = excluded.body"); assert.deepStrictEqual(${COUNTS}.map((r) => r.comment_count), [2, 1, 0]); db.exec("INSERT INTO comments(id, post_id, body) VALUES (1, 2, 'moved') ON CONFLICT(id) DO UPDATE SET post_id = excluded.post_id"); assert.deepStrictEqual(${COUNTS}.map((r) => r.comment_count), [1, 2, 0], 'an upsert that changes post_id is a move');`),
    ],
    hints: ['Three triggers: `AFTER INSERT`, `AFTER DELETE` and `AFTER UPDATE OF post_id`. Use AFTER, not BEFORE: SQLite fires BEFORE INSERT triggers even when an upsert ends up updating the existing row.', 'Inside a trigger body, `new.post_id` and `old.post_id` name the row being written; the update trigger needs both.'],
    explanation: 'Triggers run inside the statement that fires them, once per affected row, so the counter is adjusted in the same transaction as the change no matter which program issued the SQL. They are still not airtight. With these triggers, `INSERT OR REPLACE INTO comments(id, post_id, body) VALUES (1, 1, \'x\')` on an existing comment 1 leaves post 1 claiming 3 comments while it has 2: REPLACE deletes the old row without firing the delete trigger (unless `PRAGMA recursive_triggers = ON`) and then fires the insert trigger. `ON CONFLICT ... DO UPDATE` does not have that problem with AFTER triggers, because it updates in place (a BEFORE INSERT trigger would still fire for it, which is why the triggers here are AFTER triggers). Keep the drift check whichever way you maintain the counter.',
    skills: ['schema-design', 'data-integrity'],
  }),
  flashcard({
    slug: 'card-replace-triggers',
    front: 'A counter is maintained by insert and delete triggers in SQLite. Why can `INSERT OR REPLACE` on an existing row still make it drift?',
    back: 'REPLACE removes the conflicting row without firing delete triggers (unless `PRAGMA recursive_triggers` is on) and then fires the insert trigger, so the count rises by one while the number of rows stays the same.',
    explanation: 'Use `ON CONFLICT ... DO UPDATE`, which updates in place, and keep a drift check: triggers narrow the gap, they do not close it.',
  }),
  spotEx({
    slug: 'spot-repair-inner-join',
    title: 'The repair job leaves some posts wrong',
    prompt: 'After the recount job ran, post 7 still shows "4 comments" although every one of its comments was deleted by a script last week. Posts that still have comments were corrected. Click the faulty line.',
    code: code`
      function repairBatch(db, afterId, lastId) {
        const counts = db.prepare(
          'SELECT p.id, COUNT(c.id) AS n FROM posts p JOIN comments c ON c.post_id = p.id'
          + ' WHERE p.id > ? AND p.id <= ? GROUP BY p.id'
        ).all(afterId, lastId);
        const fix = db.prepare('UPDATE posts SET comment_count = ? WHERE id = ? AND comment_count <> ?');
        for (const row of counts) fix.run(row.n, row.id, row.n);
      }
    `,
    bugLines: [3],
    hints: ['Which posts does the SELECT return at all?'],
    explanation: 'Line 3 uses an inner join, which returns a row only for posts that still have at least one comment. A post whose comments are all gone is never in `counts`, so nothing resets its stale value. `LEFT JOIN` keeps it with `n = 0`, and `COUNT(c.id)` already counts correctly for that case.',
    skills: ['sql-aggregation', 'debugging'],
  }),
  parsonsEx({
    slug: 'parsons-repair-loop',
    title: 'Drive the repair job',
    prompt: 'Arrange the worker loop that runs `repairCounts` over the whole table and reports the total.',
    lines: [
      'let after = 0, total = 0;',
      'while (after !== null) {',
      '  const { fixed, nextAfterId } = repairCounts(db, after, 500);',
      '  total += fixed; after = nextAfterId;',
      '}',
      "log('recount finished', { fixed: total });",
    ],
    distractors: ['  total += fixed; after = after + 500;'],
    hints: ['The cursor is the last id examined, not an offset.'],
    explanation: 'Each call handles one batch in its own transaction and hands back the cursor for the next. The distractor advances by a fixed step, which would skip posts wherever ids have gaps and never end, because `after` would never become null.',
  }),
  matchEx({
    slug: 'match-denormalise-or-not',
    title: 'Situation → decision',
    prompt: 'Match each situation to the most fitting decision about a stored counter.',
    pairs: [
      ['Like counts on a busy public feed', 'store a counter and repair drift'],
      ['Tasks per project, about 30 each', 'count live with an index'],
      ['"Documents you can see" per folder', 'compute per viewer, not stored'],
      ['Monthly report totals read once a day', 'aggregate at report time'],
      ['A view count where rough is fine', 'approximate with a short-lived cache'],
    ],
    hints: ['How often is it read, how big is the scan, and is there one true value?'],
    explanation: 'A stored counter earns its upkeep when one shared value is read constantly over many rows. Small scans, viewer-dependent numbers, rare reads and tolerance for staleness all point to cheaper options.',
  }),
  flashcard({
    slug: 'card-repair-properties',
    front: 'Name three properties of a good recount (repair) job for a counter cache.',
    back: 'Batched (small transactions walked by an id cursor), idempotent (sets absolute values, never deltas) and selective (writes only rows whose stored value is wrong, and reports how many).',
    explanation: 'Those three make the job safe to run on a live table, safe to rerun after a crash, and useful as a drift measurement.',
  }),
  writtenEx({
    slug: 'decide-denormalise',
    title: 'Should this be a stored rollup?',
    difficulty: 2,
    prompt: 'A project-management app is slow on its dashboard, which lists 25 projects per page with "open tasks" and "total hours logged" for each. Projects have between 10 and 20,000 tasks; time entries number in the millions. Team members see only projects they belong to, but everyone in a project sees the same numbers. A teammate proposes adding `projects.open_task_count` and `projects.total_minutes`. Decide for each number whether to store it, and describe what must exist alongside any stored value.',
    starter: 'open_task_count:\n\ntotal_minutes:\n\nWhat ships with a stored value:\n',
    solution: `First measure: check that tasks(project_id, status) and time_entries(project_id) are indexed and look at the dashboard query plan. A missing index may be the whole problem.

open_task_count: probably do NOT store it yet. With an index on (project_id, status) the count is an index range scan; even 20,000 tasks is cheap for 25 projects in one GROUP BY query. Task status also changes constantly (create, close, reopen, move between projects, bulk actions), so the counter would be a conditional one with many write paths to keep right. Revisit if measurements still show it as the bottleneck.

total_minutes: a good candidate. It sums millions of rows that change rarely once logged, every viewer of a project sees the same value, and it is read on every dashboard view. Store projects.total_minutes.

What ships with a stored value:
- Every write path adjusts it in the same transaction as the time entry: create, edit minutes (delta or recompute for that project), delete, and moving an entry to another project (both projects).
- Relative updates or a recompute in SQL scoped to that project, never read-modify-write in application code.
- A drift query (stored vs SUM) on a schedule with an alert on the number of mismatches.
- A batched, idempotent repair job that sets absolute values only where they differ.
- A decision on triggers vs application code: imports and scripts write time entries too, so either route them through the same function or use triggers, and keep the drift check either way, because triggers can be bypassed.

The numbers do not depend on the viewer (only which projects are listed does), so one stored value per project is valid.`,
    rubric: [
      { id: 'measure-first', label: 'Checks indexes or the query plan before denormalising.' },
      { id: 'per-number', label: 'Decides each number separately with a reason tied to row counts and write frequency (not one blanket answer).' },
      { id: 'same-transaction', label: 'Lists the write paths (create, edit, delete, move) and puts the rollup change in the same transaction.' },
      { id: 'drift-repair', label: 'Includes a drift check and a batched, idempotent repair job for any stored value.' },
      { id: 'viewer', label: 'Considers whether the value is the same for every viewer.' },
    ],
    hints: ['Which number scans more rows, and which changes more often?', 'What do you need on day one if you store either?'],
    explanation: 'Denormalising is a per-value decision made after measuring. A stored rollup is only finished when its write paths, drift check and repair job exist, because that upkeep is the real price of the faster read.',
    skills: ['caching', 'schema-design'],
  }),
  stepsEx({
    slug: 'worked-drift-incident',
    title: 'Wrong counts in production',
    prompt: 'Support reports that some posts show more comments than they have. The app updates `comment_count` in application code inside the comment transactions.',
    steps: [
      { text: 'You run the drift query. It returns 212 posts, all with `stored > actual`.',
        question: 'Stored is always higher than actual. Which kind of write path is the likely culprit?',
        options: ['A delete path that skips the decrement', 'An insert path that skips the increment', 'A slow drift query'], answer: 0 },
      { text: 'Comments are disappearing without the counter going down. The audit trail shows a new "purge spam" admin action that runs `DELETE FROM comments WHERE author_id = ?` directly.',
        question: 'What do you do first?',
        options: ['Fix the purge action, then run the repair job', 'Run the repair job and close the ticket', 'Replace every counter with database triggers today'], answer: 0 },
      { text: 'Repairing first would only reset the clock: the next purge drifts the counts again. The purge is changed to recount the affected posts in its own transaction, then the batched repair job corrects the 212 posts.',
        question: 'How do you know the fix worked a week later?',
        options: ['No new support tickets arrived', 'The repair job finished without reporting any errors', 'The scheduled drift check still reports 0'], answer: 2 },
      { text: 'The drift check is the evidence: it stays at zero. Silence from support only means nobody noticed. The incident notes add the purge action to the list of comment write paths, and the team weighs triggers for this table now that three different code paths write to it.' },
    ],
    hints: ['The direction of the drift tells you which operation is leaking.'],
    explanation: 'Detect, find the leaking path, fix it, repair, then keep watching the drift number. Skipping the second step guarantees a repeat.',
    skills: ['debugging', 'observability'],
  }),
]);

export default module_(M, 'Counter Caches & Rollups', [counters, drift]);
