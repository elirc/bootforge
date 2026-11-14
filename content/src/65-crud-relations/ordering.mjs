import { lesson, module_, codeEx, quiz, flashcard, spotEx, matchEx, stepsEx, fillEx, writtenEx, reviewEx, retrieve, code } from '../_lib.mjs';
import { crudHelpers, pureFnEx, DB, USABLE, HOUSE_LINK } from '../_crud.mjs';
import { ticketReviewMoveToList } from './_tickets.mjs';

const { t, ref, S, has } = crudHelpers('crud-relations');
const M = 'ordering';

// ---------- Lesson 4: positions ----------

const positions = lesson('positions', 'Manual Ordering with Positions', `
## "Let me drag it where I want"

Checklists, kanban columns, playlist items and form fields all have a **user-chosen order**. The data model needs a sortable column, and the API needs a way to move one item.

### Dense integer positions

Store \`position\` 1, 2, 3, ... Moving item C from position 3 to position 1 shifts everything in between down by one:

\`\`\`
before: A1 B2 C3 D4        move C to index 0
after:  C1 A2 B3 D4        changes: C→1, A→2, B→3   (D untouched)
\`\`\`

Only the items between the old and new index change. Still, every move writes several rows, and two concurrent moves in the same list can interleave badly.

### Gapped positions

Store positions with gaps (1000, 2000, 3000). Moving C between A and B is then one write: \`position = (1000 + 2000) / 2 = 1500\`. When two neighbours are adjacent (1500 and 1501, no integer between them), **renumber** the list once (1000, 2000, ...) and continue. Renumbering is rare, so most moves touch a single row.

### Move relative to neighbours, not to an index

\`PATCH /items/7 { "position": 3 }\` means "index 3 in the list *I* saw". If someone added an item meanwhile, index 3 is somewhere else. A sturdier API names a neighbour: \`POST /items/7/move { "beforeId": 12 }\` (or \`afterId\`). The server computes the position from the current neighbours, so the item lands where the user dropped it. A neighbour that is not in the same list (or not the caller's) is a 404, like any record that is missing or not yours (${HOUSE_LINK}).

### Worked example: the minimal updates for a dense move

\`\`\`js
moveUpdates([{ id: 'A', position: 1 }, { id: 'B', position: 2 }, { id: 'C', position: 3 }, { id: 'D', position: 4 }], 'C', 0);
// [{ id: 'C', position: 1 }, { id: 'A', position: 2 }, { id: 'B', position: 3 }]
\`\`\`

Line by line: remove C, insert it at index 0, then compare each item's new 1-based index with its old position, keeping only the ones that changed. D keeps position 4, so it is not written.

### Common mistakes

- Sending a target index from a stale list.
- Shifting the wrong range (off by one at either end), which produces duplicate positions.
- Renumbering on every move "to be safe": every move then writes the whole list.
- Sorting by position without a tie-breaker, so equal positions display in random order.
`, [
  quiz({
    slug: 'quiz-neighbour-move',
    prompt: 'Why is `POST /items/7/move { "beforeId": 12 }` more robust than `PATCH /items/7 { "position": 3 }`?',
    options: [
      'The neighbour id still marks the drop target after other clients insert or remove items',
      'Integer positions cannot be sent safely in JSON request bodies, so ids are used instead',
      'PATCH requests are not allowed to change ordering columns under the HTTP specification',
      'It avoids having a position column in the table at all, so no data needs to be stored',
    ],
    answer: 0,
    hints: ['What does "index 3" mean if someone inserted an item a second ago?'],
    explanation: 'An index is only meaningful for the exact list the client rendered. A neighbour id still means "where I dropped it" after other changes: the item is placed relative to a row the user saw, so concurrent inserts elsewhere do not shift the target, and the server derives the position from current data.',
    skills: ['http-semantics', 'consistency'],
  }),
  pureFnEx({
    slug: 'move-updates',
    tier: 'core',
    title: 'Minimal updates for a dense move',
    prompt: 'Export `moveUpdates(items, id, toIndex)`. `items` are `{ id, position }` sorted by position with dense positions 1..n. Move `id` so it ends up at 0-based index `toIndex`, renumber 1..n, and return only the items whose position changed, as `{ id, position }`, ordered by their new position. Return `[]` for an unknown id or a no-op move.',
    fn: 'moveUpdates',
    starter: S('moveUpdates(items, id, toIndex)'),
    solution: `export function moveUpdates(items, id, toIndex) {
  const from = items.findIndex((item) => item.id === id);
  if (from === -1) return [];
  const order = items.filter((item) => item.id !== id);
  order.splice(toIndex, 0, items[from]);
  return order
    .map((item, i) => ({ id: item.id, position: i + 1, old: item.position }))
    .filter((item) => item.position !== item.old)
    .map(({ id, position }) => ({ id, position }));
}`,
    cases: [
      { args: [[{ id: 'A', position: 1 }, { id: 'B', position: 2 }, { id: 'C', position: 3 }, { id: 'D', position: 4 }], 'C', 0], expect: [{ id: 'C', position: 1 }, { id: 'A', position: 2 }, { id: 'B', position: 3 }] },
      { args: [[{ id: 'A', position: 1 }, { id: 'B', position: 2 }, { id: 'C', position: 3 }, { id: 'D', position: 4 }], 'A', 2], expect: [{ id: 'B', position: 1 }, { id: 'C', position: 2 }, { id: 'A', position: 3 }] },
      { args: [[{ id: 'A', position: 1 }, { id: 'B', position: 2 }, { id: 'C', position: 3 }], 'A', 2], expect: [{ id: 'B', position: 1 }, { id: 'C', position: 2 }, { id: 'A', position: 3 }] },
      { args: [[{ id: 'A', position: 1 }, { id: 'B', position: 2 }], 'B', 1], expect: [] },
      { args: [[{ id: 'A', position: 1 }], 'Z', 0], expect: [] },
    ],
    hints: ['Remove the item, insert it at `toIndex`, renumber, then keep only the changed ones.', '`findIndex` the item and return `[]` when it is missing. Build the new order with `filter` and `splice`, then `map` each item to its new position while keeping the old one beside it for the comparison.', 'Shape: `.map((item, i) => ({ id: item.id, position: i + 1, old: item.position })).filter((item) => item.position !== item.old)`, then a last `map` that drops `old`.'],
    explanation: 'Rebuilding the order and diffing positions avoids hand-written range arithmetic, which is where off-by-one bugs live. Only the items between the old and new index change, so that is all you write.',
    skills: ['data-transformation'],
    reviewOf: ref(M, 'positions', 'move-before'),
  }),
  pureFnEx({
    slug: 'position-between',
    title: 'A position between two neighbours',
    prompt: 'Export `positionBetween(before, after, gap)`. `before`/`after` are neighbour positions, or `null` for "start of list" (treat as 0) and "end of list" (return `before + gap`; for an empty list return `gap`). Return the integer midpoint `Math.floor((before + after) / 2)` when it lies strictly between them, otherwise `null` (no room; renumber first).',
    fn: 'positionBetween',
    starter: S('positionBetween(before, after, gap)'),
    solution: `export function positionBetween(before, after, gap) {
  const lo = before ?? 0;
  if (after === null) return lo + gap;
  const mid = Math.floor((lo + after) / 2);
  return mid > lo && mid < after ? mid : null;
}`,
    cases: [
      { args: [1000, 2000, 1000], expect: 1500 },
      { args: [null, 1000, 1000], expect: 500 },
      { args: [3000, null, 1000], expect: 4000 },
      { args: [null, null, 1000], expect: 1000 },
      { args: [1500, 1501, 1000], expect: null },
      { args: [null, 1, 1000], expect: null },
      { args: [1500, 1502, 1000], expect: 1501 },
    ],
    hints: ['Handle the end-of-list case first.', 'No integer strictly between means no room.'],
    explanation: 'Gaps make the common case one write. The `null` result is the signal to renumber, which happens only after many inserts into the same spot.',
    skills: ['data-transformation'],
  }),
  pureFnEx({
    slug: 'renumber',
    title: 'Renumber with gaps',
    prompt: 'Export `renumber(items, gap)`. `items` are `{ id, position }` in their current display order. Assign positions `gap, 2*gap, 3*gap, ...` in that order and return only the items whose position changed, as `{ id, position }` in display order.',
    fn: 'renumber',
    starter: S('renumber(items, gap)'),
    solution: `export function renumber(items, gap) {
  return items.map((item, i) => ({ id: item.id, position: (i + 1) * gap, old: item.position }))
    .filter((item) => item.position !== item.old)
    .map(({ id, position }) => ({ id, position }));
}`,
    cases: [
      { args: [[{ id: 1, position: 1 }, { id: 2, position: 2 }, { id: 3, position: 3000 }], 1000], expect: [{ id: 1, position: 1000 }, { id: 2, position: 2000 }] },
      { args: [[{ id: 1, position: 1000 }, { id: 2, position: 2000 }], 1000], expect: [] },
      { args: [[{ id: 9, position: 1500 }, { id: 4, position: 1501 }], 10], expect: [{ id: 9, position: 10 }, { id: 4, position: 20 }] },
    ],
    hints: ['Index in display order times the gap.', '`map` with the index to compute the new position and keep the old one beside it, `filter` the items where the two differ, then `map` to `{ id, position }`.', 'Shape of the new position: `(i + 1) * gap`.'],
    explanation: 'Writing only the changed rows keeps renumbering cheap when most of the list is already well spaced.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'move-before',
    title: 'Challenge: move before a neighbour (real SQLite)',
    difficulty: 3,
    prompt: `Export \`moveBefore(db, listId, id, beforeId)\` for \`items(id, list_id, position)\` with gapped positions (gap 1000). In ONE transaction:

- \`id\` (or \`beforeId\`, when not \`null\`) is not an item of \`listId\` → \`{ ok: false, error: 'not_found' }\`.
- \`beforeId === id\` → \`{ ok: true, position: <current> }\`, no write.
- \`beforeId === null\` → move to the end: \`position = (max position of the OTHER items, or 0) + 1000\`.
- Otherwise: \`next\` = the position of \`beforeId\`; \`prev\` = the largest position among the OTHER items that is below \`next\` (or 0). Use the integer midpoint when one exists strictly between them. If not, first renumber every item of the list to 1000, 2000, ... in the current order (\`ORDER BY position, id\`), then recompute \`prev\`/\`next\` and use the midpoint.

Return \`{ ok: true, position }\`. Use placeholders; roll back on exceptions.`,
    starter: S('moveBefore(db, listId, id, beforeId)'),
    solution: `export function moveBefore(db, listId, id, beforeId) {
  const GAP = 1000;
  db.exec('BEGIN IMMEDIATE');
  try {
    const get = db.prepare('SELECT position FROM items WHERE id = ? AND list_id = ?');
    const item = get.get(id, listId);
    const before = beforeId === null ? null : get.get(beforeId, listId);
    if (!item || (beforeId !== null && !before)) { db.exec('ROLLBACK'); return { ok: false, error: 'not_found' }; }
    if (beforeId === id) { db.exec('ROLLBACK'); return { ok: true, position: item.position }; }
    const set = db.prepare('UPDATE items SET position = ? WHERE id = ?');
    let position;
    if (beforeId === null) {
      const { m } = db.prepare('SELECT COALESCE(MAX(position), 0) AS m FROM items WHERE list_id = ? AND id <> ?').get(listId, id);
      position = m + GAP;
    } else {
      const neighbours = () => {
        const next = get.get(beforeId, listId).position;
        const { p } = db.prepare('SELECT COALESCE(MAX(position), 0) AS p FROM items WHERE list_id = ? AND id <> ? AND position < ?').get(listId, id, next);
        return { prev: p, next };
      };
      let { prev, next } = neighbours();
      let mid = Math.floor((prev + next) / 2);
      if (!(mid > prev && mid < next)) {
        const rows = db.prepare('SELECT id FROM items WHERE list_id = ? ORDER BY position, id').all(listId);
        rows.forEach((row, i) => set.run((i + 1) * GAP, row.id));
        ({ prev, next } = neighbours());
        mid = Math.floor((prev + next) / 2);
      }
      position = mid;
    }
    set.run(position, id);
    db.exec('COMMIT');
    return { ok: true, position };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}`,
    tests: (() => {
      const SEED = "db.exec(\"CREATE TABLE items(id INTEGER PRIMARY KEY, list_id INTEGER NOT NULL, position INTEGER NOT NULL); INSERT INTO items VALUES (1,1,1000),(2,1,2000),(3,1,3000),(10,2,1),(11,2,2),(12,2,3),(20,3,5);\"); const order = (list) => db.prepare('SELECT id FROM items WHERE list_id = ? ORDER BY position, id').all(list).map((r) => r.id);";
      return [
        t('one write in the common case', `${has('moveBefore')} ${DB} ${SEED} assert.deepStrictEqual(mod.moveBefore(db, 1, 3, 1), { ok: true, position: 500 }); assert.deepStrictEqual(order(1), [3, 1, 2]); assert.deepStrictEqual(mod.moveBefore(db, 1, 1, 2), { ok: true, position: 1250 }); assert.deepStrictEqual(order(1), [3, 1, 2]); ${USABLE}`),
        t('move to the end', `${has('moveBefore')} ${DB} ${SEED} assert.deepStrictEqual(mod.moveBefore(db, 1, 1, null), { ok: true, position: 4000 }); assert.deepStrictEqual(order(1), [2, 3, 1]); assert.deepStrictEqual(mod.moveBefore(db, 1, 1, null), { ok: true, position: 4000 });`),
        t('renumbers when there is no room', `${has('moveBefore')} ${DB} ${SEED} db.exec('PRAGMA reverse_unordered_selects = ON'); assert.deepStrictEqual(mod.moveBefore(db, 2, 12, 11), { ok: true, position: 1500 }); assert.deepStrictEqual(order(2), [10, 12, 11]); assert.deepStrictEqual(plain(db.prepare('SELECT id, position FROM items WHERE list_id = 2 ORDER BY id').all()), [{ id: 10, position: 1000 }, { id: 11, position: 2000 }, { id: 12, position: 1500 }]); ${USABLE}`),
        t('a failed renumber rolls back', `${has('moveBefore')} ${DB} ${SEED} db.exec("CREATE TRIGGER boom BEFORE UPDATE OF position ON items WHEN NEW.id = 12 BEGIN SELECT RAISE(ABORT, 'disk'); END;"); assert.throws(() => mod.moveBefore(db, 2, 12, 11)); assert.deepStrictEqual(plain(db.prepare('SELECT id, position FROM items WHERE list_id = 2 ORDER BY id').all()), [{ id: 10, position: 1 }, { id: 11, position: 2 }, { id: 12, position: 3 }], 'renumbered rows must roll back'); ${USABLE}`),
        t('values are bound, not concatenated', `${has('moveBefore')} ${DB} ${SEED} const sqls = []; const orig0 = db.prepare.bind(db); db.prepare = (sql) => { sqls.push(sql); return orig0(sql); }; mod.moveBefore(db, 2, 12, 11); assert.ok(sqls.every((s) => !/\\b(12|11|1000|1500)\\b/.test(s)), 'use placeholders: ' + sqls.join(' | '));`),
        t('scoped to the list', `${has('moveBefore')} ${DB} ${SEED} assert.deepStrictEqual(mod.moveBefore(db, 1, 20, 1), { ok: false, error: 'not_found' }); assert.deepStrictEqual(mod.moveBefore(db, 1, 1, 20), { ok: false, error: 'not_found' }); assert.deepStrictEqual(mod.moveBefore(db, 1, 2, 2), { ok: true, position: 2000 }); assert.equal(db.prepare('SELECT position FROM items WHERE id = 20').get().position, 5); ${USABLE}`),
      ];
    })(),
    hints: ['Look both items up scoped to the list.', 'Exclude the moving item when you look for the previous neighbour or the max.', 'Renumber with one UPDATE per row in `ORDER BY position, id` order, then recompute.'],
    explanation: 'Neighbour-relative moves with gapped positions write one row almost always, and the rare renumber happens inside the same transaction, so readers never see duplicate or shuffled positions. Excluding the moving item from the neighbour search is what makes "move just before my current successor" a no-op instead of a jump.',
    skills: ['sql-transactions', 'data-integrity'],
  }),
  spotEx({
    slug: 'spot-shift-range',
    title: 'Two items share a position after a move',
    prompt: 'Moving an item down (from position 2 to position 4, dense positions) leaves two items at position 4. Click the faulty line.',
    code: code`
      function moveDown(db, listId, from, to) {
        db.prepare('UPDATE items SET position = -1 WHERE list_id = ? AND position = ?').run(listId, from);
        db.prepare('UPDATE items SET position = position - 1 WHERE list_id = ? AND position > ? AND position < ?').run(listId, from, to);
        db.prepare('UPDATE items SET position = ? WHERE list_id = ? AND position = -1').run(to, listId);
      }
    `,
    bugLines: [3],
    hints: ['Which positions must shift up to make room at `to`?'],
    explanation: 'Line 3 shifts the items in the range (from, to) but excludes `to` itself, so the item already at `to` stays there and collides with the moved one. The range must be `position > from AND position <= to`.',
    skills: ['debugging'],
  }),
  flashcard({
    slug: 'card-tiebreak',
    front: 'Why sort a manually ordered list by `position, id` instead of just `position`?',
    back: 'If two rows ever share a position (a race, a bug, an import), the order would otherwise be arbitrary and could change between queries. The id tie-breaker makes it stable until the positions are repaired.',
    explanation: 'Deterministic ordering prevents items from "jumping" on refresh.',
  }),
  fillEx({
    slug: 'fill-gap-mid',
    title: 'Gapped insert',
    prompt: 'Complete the midpoint check.',
    template: 'const mid = Math.___((prev + next) / 2);\nif (mid > prev && mid ___ next) return mid;\nreturn null; // no room: renumber',
    blanks: [['floor', 'trunc', 'ceil', 'round'], ['<']],
    hints: ['Positions are integers; the midpoint must be strictly between.'],
    explanation: 'Flooring keeps positions integral, and a strict check catches adjacent neighbours with no integer between them.',
    skills: ['data-transformation'],
  }),
  ticketReviewMoveToList,
  writtenEx({
    slug: 'explain-gapped-positions',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: gapped positions and neighbour moves',
    prompt: 'In 2–3 sentences, explain why positions are stored with gaps, when the list is renumbered, and why a move names a neighbour instead of an index.',
    solution: 'With gaps (1000, 2000, ...), moving an item between two neighbours is one write at their midpoint, and the list is renumbered only when no integer is left between them. The client names a neighbour (beforeId) instead of an index, because an index from a stale list points somewhere else after other users\' changes.',
    rubric: [
      { id: 'gaps', label: 'Gaps make a move one write at the midpoint; renumber only when the neighbours are adjacent.' },
      { id: 'neighbour-why', label: 'A neighbour id survives concurrent inserts and removals; an index from a stale list does not.' },
    ],
    hints: ['Count the writes per move, then think about a stale client list.'],
    explanation: 'Gapped positions keep the common move cheap; neighbour-relative moves keep it correct while other people edit the same list.',
    skills: ['data-transformation', 'consistency'],
  }),
]);

// ---------- Lesson 5: fractional rank keys ----------

const KEY_PROPS = "const D = '0123456789abcdefghijklmnopqrstuvwxyz'; const valid = (k) => typeof k === 'string' && k.length > 0 && [...k].every((c) => D.includes(c)) && !k.endsWith('0'); const check = (a, b) => { const k = mod.keyBetween(a, b); assert.ok(valid(k), 'invalid key ' + JSON.stringify(k) + ' for ' + a + ', ' + b); if (a !== null) assert.ok(a < k, JSON.stringify(k) + ' must sort after ' + a); if (b !== null) assert.ok(k < b, JSON.stringify(k) + ' must sort before ' + b); assert.ok(k.length <= Math.max(a ? a.length : 0, b ? b.length : 0) + 1, 'key ' + k + ' is longer than needed'); return k; };";

const rankKeys = lesson('rank-keys', 'Fractional Rank Keys', `
## Retrieve first: gaps run out

The previous lesson stored positions with gaps and renumbered the list when two neighbours had no integer left between them ([Manual Ordering with Positions](/lesson/crud-relations/ordering/positions)). That renumber is rare, but it rewrites the whole list inside a move.

## Never renumber again (almost)

Gapped integers eventually run out of room. **Fractional rank keys** remove the limit: each item stores a string \`rank\`, the list is sorted by plain string comparison, and inserting between two items means finding a string strictly between their ranks. There is always one, so a move is always exactly one write.

Use the digits \`0-9a-z\` (base 36), compared as plain strings (\`'9' < 'a'\` in JavaScript and in SQL with a binary collation). Rule: a key never ends in \`0\`, so there is always room before it.

### Worked example

\`\`\`js
keyBetween(null, null);   // 'i'   (the middle digit)
keyBetween('i', null);    // 'r'   (between 'i' and the end)
keyBetween('i', 'r');     // 'm'
keyBetween('i', 'j');     // 'ii'  ('i' and 'j' are adjacent digits, so go one level deeper)
\`\`\`

Line by line: when the two keys have room between their first differing digits, take the middle digit. When the digits are adjacent (\`i\`, \`j\`), keep \`i\` and continue as if the upper bound were "infinity": any key starting with \`i\` and longer than \`i\` sorts between \`i\` and \`j\`.

### The catches

- **Ties.** Two clients inserting between the same pair at the same moment compute the **same key**. Sort by \`rank, id\` so the order is still deterministic, and have the server notice the duplicate and nudge one of them.
- **Growth.** Repeatedly inserting at the same spot makes keys longer (\`ii\`, \`iii\`, ...). A background job can **rebalance** a list (reassign short, evenly spread keys) when its longest key passes a limit.
- **Collation.** Compare with a binary (byte-wise) collation. A locale-aware comparison can sort digits and letters differently from the algorithm.

### Common mistakes

- Swapping the arguments (\`keyBetween(next, prev)\`).
- Computing ranks from a stale client list without letting the server validate them.
- Case-insensitive or locale-aware string sorting of ranks.
- Treating rank keys as a security boundary. They are display order, not permissions.
`, [
  retrieve('crud-relations/ordering/gapped-positions', quiz({
    slug: 'retrieve-no-room',
    title: 'No integer left',
    prompt: 'A list uses gapped integer positions. A card is dropped between neighbours at positions `1500` and `1501`. What does `moveBefore` do?',
    options: [
      'Renumbers the list first, then takes the midpoint',
      'Stores 1500.5, since positions may hold a fractional value',
      'Gives the card position 1500 as well and sorts ties by id',
      'Rejects the move with a 409, because the list has no room left',
    ],
    answer: 0,
    hints: ['Positions are integers, and the midpoint must be strictly between.'],
    explanation: 'With no integer strictly between the neighbours, the list is renumbered inside the same transaction and the midpoint recomputed. Fractions break the integer column, a shared position only hides the problem behind the tie-breaker, and rejecting a valid move is a bug. Rank keys, below, remove the renumber entirely.',
    skills: ['data-transformation'],
  })),
  quiz({
    slug: 'quiz-rank-ties',
    prompt: 'Two users drop different cards between the same two cards at the same moment, and both clients compute rank `"m"`. What keeps the board order stable?',
    options: [
      'Sorting by `rank, id`, with the server nudging one rank when it finds a duplicate',
      'Nothing is needed: two different clients can never compute the same rank for a slot',
      'Rejecting the second card permanently, because ranks must be unique in every list',
      'Sorting by `rank` only, because string sorting is always stable across queries',
    ],
    answer: 0,
    hints: ['The algorithm is deterministic: same inputs, same output.'],
    explanation: 'The same neighbours always yield the same midpoint, so duplicates happen. A tie-breaker keeps the order deterministic, and a server-side fix-up (for example a unique index plus a retry with `keyBetween(m, next)`) removes the duplicate.',
    skills: ['consistency'],
  }),
  codeEx({
    slug: 'key-between',
    title: 'Challenge: a key between two keys',
    difficulty: 3,
    prompt: `Export \`keyBetween(a, b)\`. Keys are non-empty strings over \`0123456789abcdefghijklmnopqrstuvwxyz\` that never end in \`0\`. \`a\` (or \`null\` for "before everything") and \`b\` (or \`null\` for "after everything") satisfy \`a < b\`. Return a valid key \`k\` with \`a < k < b\` (plain string comparison), no longer than \`max(a.length, b.length) + 1\`.

Suggested approach (digit by digit, with \`a\` padded by \`0\` and \`b\` by "one past z"): while the digits are equal, copy them; at the first difference, if a digit fits strictly between, append the middle one and stop; if the digits are adjacent, append \`a\`'s digit and continue with \`b\` treated as "after everything".`,
    starter: S('keyBetween(a, b)'),
    solution: `const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';

export function keyBetween(a, b) {
  const lo = a ?? '';
  let hi = b;
  let out = '';
  for (let i = 0; ; i++) {
    const da = i < lo.length ? DIGITS.indexOf(lo[i]) : 0;
    const db = hi !== null && i < hi.length ? DIGITS.indexOf(hi[i]) : DIGITS.length;
    if (da === db) { out += DIGITS[da]; continue; }
    const mid = Math.floor((da + db) / 2);
    if (mid > da) return out + DIGITS[mid];
    out += DIGITS[da];
    hi = null;
  }
}`,
    tests: [
      t('simple cases', `${has('keyBetween')} ${KEY_PROPS} check(null, null); check('i', null); check(null, 'i'); check('i', 'r'); check('i', 'j'); check('a', 'b'); check('az', 'b'); check('ab', 'ac');`),
      t('edges of the alphabet', `${has('keyBetween')} ${KEY_PROPS} check(null, '1'); check(null, '01'); check('z', null); check('zz', null); check('y', 'z'); check('a', 'a01');`),
      t('repeated inserts at the front stay short', `${has('keyBetween')} ${KEY_PROPS} let first = check(null, null); for (let i = 0; i < 40; i++) first = check(null, first); assert.ok(first.length <= 10, 'after 40 inserts at the front the key should still be short, got ' + first.length + ' characters');`),
      t('repeated inserts at the end stay short', `${has('keyBetween')} ${KEY_PROPS} let last = check(null, null); for (let i = 0; i < 40; i++) last = check(last, null); assert.ok(last.length <= 10, 'after 40 appends the key should still be short, got ' + last.length + ' characters');`),
      t('repeated inserts into the same gap', `${has('keyBetween')} ${KEY_PROPS} const lo = check(null, null); let hi = check(lo, null); for (let i = 0; i < 40; i++) hi = check(lo, hi); let lo2 = lo; const hi2 = check(lo, null); for (let i = 0; i < 40; i++) lo2 = check(lo2, hi2);`),
      t('a sorted list stays sorted', `${has('keyBetween')} ${KEY_PROPS} const keys = [check(null, null)]; for (let i = 0; i < 60; i++) { const at = (i * 7) % (keys.length + 1); const k = check(at === 0 ? null : keys[at - 1], at === keys.length ? null : keys[at]); keys.splice(at, 0, k); } assert.deepStrictEqual([...keys].sort(), keys); assert.equal(new Set(keys).size, keys.length);`),
    ],
    hints: ['Treat a missing digit of `a` as 0 and a missing digit of `b` as 36 ("one past z").', 'When the first differing digits are adjacent, the result must start with `a`\'s prefix plus `a`\'s digit; from then on there is no upper limit.', 'The midpoint is always above `da`, so the last digit is never `0`.'],
    explanation: 'The digit-by-digit midpoint mirrors decimal fractions: between 0.4 and 0.5 you go one place deeper (0.45). Because the appended digit is always strictly above `a`\'s digit, the key never ends in `0` and there is always room before it. The tests check properties (validity, ordering, length) rather than exact strings, so any correct algorithm passes.',
    skills: ['problem-solving', 'data-transformation'],
  }),
  pureFnEx({
    slug: 'is-valid-rank',
    tier: 'core',
    title: 'Validate a client-sent rank',
    prompt: 'Export `isValidRank(key, maxLength)`: `true` only for a non-empty string of at most `maxLength` characters, every character in `0123456789abcdefghijklmnopqrstuvwxyz`, not ending in `0`.',
    fn: 'isValidRank',
    starter: S('isValidRank(key, maxLength)'),
    solution: `export function isValidRank(key, maxLength) {
  return typeof key === 'string' && key.length > 0 && key.length <= maxLength && /^[0-9a-z]*[1-9a-z]$/.test(key);
}`,
    cases: [
      { args: ['i', 32], expect: true },
      { args: ['0i', 32], expect: true },
      { args: ['i0', 32], expect: false },
      { args: ['', 32], expect: false },
      { args: ['I', 32], expect: false },
      { args: ['a-b', 32], expect: false },
      { args: ['abcdef', 5], expect: false },
      { args: ['abcde', 5], expect: true },
      { args: [7, 32], expect: false },
    ],
    hints: ['One regex can check the alphabet and the last character.', 'Check the type and the two length bounds first, then test a pattern. The character class for the last character leaves out `0`.', 'Shape of the pattern: `/^[0-9a-z]*[<the alphabet without 0>]$/`.'],
    explanation: 'If clients may send ranks, the server must validate them: wrong characters break ordering, a trailing `0` removes the room before the key, and a length cap stops one client from bloating the column. Many APIs avoid the question by taking `beforeId`/`afterId` and computing the rank server-side.',
    skills: ['crud-validation'],
    reviewOf: ref(M, 'rank-keys', 'key-between'),
  }),
  pureFnEx({
    slug: 'sort-by-rank',
    title: 'Sort with a tie-breaker',
    prompt: 'Export `sortByRank(items)`: return a NEW array of `{ id, rank }` sorted by `rank` (plain string comparison, not `localeCompare`), then by `id` ascending. Do not modify the input.',
    fn: 'sortByRank',
    starter: S('sortByRank(items)'),
    solution: `export function sortByRank(items) {
  return [...items].sort((x, y) => (x.rank < y.rank ? -1 : x.rank > y.rank ? 1 : x.id - y.id));
}`,
    cases: [
      { args: [[{ id: 3, rank: 'm' }, { id: 1, rank: 'i' }, { id: 2, rank: 'r' }]], expect: [{ id: 1, rank: 'i' }, { id: 3, rank: 'm' }, { id: 2, rank: 'r' }] },
      { args: [[{ id: 9, rank: 'm' }, { id: 4, rank: 'm' }, { id: 1, rank: 'a' }]], expect: [{ id: 1, rank: 'a' }, { id: 4, rank: 'm' }, { id: 9, rank: 'm' }] },
      { args: [[{ id: 1, rank: 'a' }, { id: 2, rank: '9' }, { id: 3, rank: 'a0i' }]], expect: [{ id: 2, rank: '9' }, { id: 1, rank: 'a' }, { id: 3, rank: 'a0i' }] },
    ],
    hints: ['Copy first; compare ranks with `<` and `>`, then ids.', 'Spread into a new array, then `sort` with a comparator that returns -1 or 1 when the ranks differ and falls through to the id difference when they are equal.', 'Shape: `(x, y) => (x.rank < y.rank ? -1 : x.rank > y.rank ? 1 : <id difference>)`.'],
    explanation: 'Plain string comparison matches how the keys were generated (and SQL\'s binary collation). The id tie-breaker keeps duplicate ranks deterministic.',
    skills: ['data-transformation'],
  }),
  spotEx({
    slug: 'spot-swapped-rank',
    title: 'Dropped cards land in the wrong place',
    prompt: 'Dragging a card between cards A (rank `"i"`) and B (rank `"r"`) puts it after B, or throws. `keyBetween(a, b)` is correct and expects `a < b`. Click the faulty line.',
    code: code`
      function rankForDrop(cards, index) {
        const prev = index > 0 ? cards[index - 1].rank : null;
        const next = index < cards.length ? cards[index].rank : null;
        return keyBetween(next, prev);
      }
    `,
    bugLines: [4],
    hints: ['Which argument is the lower bound?'],
    explanation: 'Line 4 passes the neighbours in the wrong order. With `a > b` the precondition is broken and the result sorts outside the gap. Call `keyBetween(prev, next)`.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-ordering-models',
    title: 'Ordering model → trade-off',
    prompt: 'Match each ordering model with its main trade-off.',
    pairs: [
      ['Dense positions 1..n', 'every move rewrites a range of rows'],
      ['Gapped integers', 'one write per move until a renumber'],
      ['Fractional rank keys', 'always one write, but keys can grow long'],
      ['Order array stored on the parent', 'one write, but concurrent edits clobber the array'],
    ],
    hints: ['Count the writes per move and the failure mode.'],
    explanation: 'All four are used in real products. Rank keys and gapped integers are the usual choices for lists that are reordered often and concurrently.',
    skills: ['schema-design'],
  }),
  flashcard({
    slug: 'card-rebalance',
    front: 'When and how do you rebalance fractional rank keys?',
    back: 'When a list\'s longest key passes a limit (for example 32 characters), a background job reassigns short, evenly spread keys to the whole list in one transaction, preserving the current order.',
    explanation: 'Rebalancing is rare housekeeping, unlike renumbering dense positions on every move.',
  }),
  stepsEx({
    slug: 'worked-kanban-drop',
    title: 'Dropping a card on a kanban board',
    prompt: 'Column ranks: A `"i"`, B `"r"`. The user drops card X between A and B.',
    steps: [
      { text: 'The client sends `POST /cards/X/move { "afterId": "A", "beforeId": "B" }`. The server loads the current ranks of A and B.',
        question: 'What rank does the server compute?',
        options: ['`keyBetween("i", "r")` = "m"', '"ir"', '"z"'], answer: 0 },
      { text: '"m" sorts between "i" and "r". Meanwhile another user moved B to a different column.',
        question: 'B is no longer in this column. What should the server do?',
        options: ['Recompute from A and whatever now follows A in this column', 'Fail the move with 500', 'Use the stale rank "r" anyway, because the user dropped the card there'], answer: 0 },
      { text: 'The neighbour ids express intent ("just after A"), so the server re-resolves them against current data. If A disappeared too, it can fall back to the end of the column and say so in the response.' },
    ],
    hints: ['Neighbours express intent; the server resolves ranks.'],
    explanation: 'Server-side rank computation from neighbour ids combines one-write moves with robustness to concurrent changes.',
    skills: ['consistency'],
  }),
  reviewEx({
    slug: 'review-move-card',
    tier: 'core',
    title: 'Review: a kanban move endpoint',
    prompt: 'This PR adds `POST /cards/:id/move { afterId, beforeId }` on top of rank keys (`keyBetween(a, b)` is correct and expects `a < b`). Cards belong to columns, columns to boards, and `boardId` is the board the caller is working in (already checked). Flag each problem and tag it.',
    code: code`
      export function moveCard(db, boardId, cardId, { afterId, beforeId }) {
        const rankOf = (id) => db.prepare('SELECT rank FROM cards WHERE id = ?').get(id);
        const prev = afterId ? rankOf(afterId).rank : null;
        const next = beforeId ? rankOf(beforeId).rank : null;
        const rank = keyBetween(next, prev);
        db.prepare('UPDATE cards SET rank = ? WHERE id = ?').run(rank, cardId);
        return db.prepare('SELECT id, rank FROM cards WHERE column_id = (SELECT column_id FROM cards WHERE id = ?) ORDER BY rank').all(cardId);
      }
    `,
    issues: [
      { match: "const rankOf = (id) => db.prepare('SELECT rank FROM cards WHERE id = ?').get(id);", category: 'security', note: 'Neighbours (and the moved card, in the UPDATE) are looked up by id alone, so ids from another board are accepted and another board\'s card can be moved. Scope every lookup and the write to `boardId` and to the card\'s column.' },
      { match: 'const prev = afterId ? rankOf(afterId).rank : null;', category: 'bug', note: 'A neighbour that does not exist (or was moved away) makes `.rank` throw, so the request is a 500. Treat a missing neighbour as 404, or re-resolve it from the current column.' },
      { match: 'const rank = keyBetween(next, prev);', category: 'bug', note: 'The bounds are swapped: `keyBetween` expects the lower key first, so the card lands outside the gap. Call `keyBetween(prev, next)`.' },
      { match: "ORDER BY rank').all(cardId);", category: 'bug', note: 'Two clients can compute the same rank, so sort by `rank, id` to keep the order deterministic.' },
    ],
    explanation: 'Neighbour-relative moves are only as safe as their lookups: scope them, handle a missing neighbour, pass the bounds in order, and break ties by id.',
    skills: ['authorization', 'code-reading'],
  }),
  writtenEx({
    slug: 'explain-rank-keys',
    tier: 'core',
    difficulty: 2,
    title: 'Explain: fractional rank keys',
    prompt: 'In 2–3 sentences, explain why fractional rank keys never need a renumber, and what keeps the order stable when two clients compute the same key.',
    solution: 'Each item stores a string rank, and a key strictly between two neighbours always exists, so every move is one write and nothing is renumbered. Two clients can compute the same key from the same neighbours, so lists sort by rank and then id with a byte-wise comparison, and the server computes or validates ranks itself.',
    rubric: [
      { id: 'always-room', label: 'There is always a key between two keys, so a move is exactly one write (keys can grow; rebalance rarely).' },
      { id: 'ties-why', label: 'Sort by rank then id (binary collation), because the same neighbours yield the same key; the server owns the ranks.' },
    ],
    hints: ['Why is there always room, and when do two keys collide?'],
    explanation: 'Rank keys trade a rare rebalance for one-write moves forever; the tie-breaker and server-side computation keep concurrent drops deterministic.',
    skills: ['data-transformation', 'consistency'],
  }),
]);

export default module_(M, 'Manual Ordering', [positions, rankKeys]);
