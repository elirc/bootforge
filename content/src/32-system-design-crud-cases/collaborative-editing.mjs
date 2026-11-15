import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { t, rubric, ref, DB, USABLE, schema, S } from './_cc.mjs';

const M = 'collaborative-editing';

const REC_SQL =
  'CREATE TABLE records(id TEXT PRIMARY KEY, data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated_by TEXT NOT NULL, updated_at INTEGER NOT NULL); ' +
  'CREATE TABLE record_history(record_id TEXT NOT NULL REFERENCES records(id), version INTEGER NOT NULL, data TEXT NOT NULL, updated_by TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(record_id, version));';

const REC_DOC = code`
  \`\`\`sql
  CREATE TABLE records(id TEXT PRIMARY KEY,
    data TEXT NOT NULL,                       -- the record as JSON
    version INTEGER NOT NULL DEFAULT 1,
    updated_by TEXT NOT NULL, updated_at INTEGER NOT NULL);
  CREATE TABLE record_history(record_id TEXT NOT NULL REFERENCES records(id),
    version INTEGER NOT NULL, data TEXT NOT NULL,   -- full snapshot of that version
    updated_by TEXT NOT NULL, at INTEGER NOT NULL,
    PRIMARY KEY(record_id, version));
  \`\`\`
`;

const V1 = { name: 'Ana', email: 'ana@old.io', stage: 'lead' };
const V2 = { name: 'Ana', email: 'ana@x.io', stage: 'lead' };
const J = (o) => JSON.stringify(JSON.stringify(o));
const SEED =
  `db.prepare('INSERT INTO records VALUES (?, ?, ?, ?, ?)').run('c1', ${J(V2)}, 2, 'cat', 20); ` +
  `const seedH = db.prepare('INSERT INTO record_history VALUES (?, ?, ?, ?, ?)'); seedH.run('c1', 1, ${J(V1)}, 'ben', 10); seedH.run('c1', 2, ${J(V2)}, 'cat', 20);`;
const RC = `${DB} ${schema(REC_SQL)} ${SEED}`;
const CUR = "const cur = (id = 'c1') => { const r = db.prepare('SELECT data, version, updated_by, updated_at FROM records WHERE id = ?').get(id); return { data: JSON.parse(r.data), version: r.version, by: r.updated_by, at: r.updated_at }; }; const hist = (id = 'c1') => db.prepare('SELECT version, data, updated_by, at FROM record_history WHERE record_id = ? ORDER BY version').all(id).map((h) => ({ version: h.version, data: JSON.parse(h.data), by: h.updated_by, at: h.at }));";
const SEED_DOC =
  'The tests create this schema and seed record `c1` at version 2: data `{"name":"Ana","email":"ana@x.io","stage":"lead"}`, updated by `cat` at 20. Its history has version 1 (`{"name":"Ana","email":"ana@old.io","stage":"lead"}`, by `ben` at 10) and version 2 (the current data, by `cat` at 20).';

const MERGE_RULE = code`
  For each key in the union of the three objects (compare values with \`JSON.stringify\`; a missing key is \`undefined\`):
  - mine equals theirs: take it;
  - mine equals base (only they changed it): take theirs;
  - theirs equals base (only I changed it): take mine;
  - otherwise it is a **conflict**: keep theirs (the server's value) and report the key.
  A resulting \`undefined\` means the key is deleted (omit it).
`;
const MERGE_FN = code`
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function threeWayMerge(base, mine, theirs) {
    const merged = {};
    const conflicts = [];
    for (const k of new Set([...Object.keys(base), ...Object.keys(mine), ...Object.keys(theirs)])) {
      const b = base[k];
      const m = mine[k];
      const t = theirs[k];
      let v;
      if (same(m, t)) v = m;
      else if (same(m, b)) v = t;
      else if (same(t, b)) v = m;
      else {
        v = t;
        conflicts.push(k);
      }
      if (v !== undefined) merged[k] = v;
    }
    return { merged, conflicts: conflicts.sort() };
  }
`;

// ---------- Lesson 1 ----------

const versions = lesson(
  'versions-conflicts',
  'Versions and conflict detection',
  `
## What you already know

- **Full-Stack CRUD Patterns**: "Optimistic concurrency" in *Transactions & Optimistic Concurrency*, and *Optimistic UI & Reconciliation*.
- **API Design & Data Contracts**: *Idempotency & Optimistic Concurrency* ("Version -> ETag", "Evaluate If-Match", "Update with If-Match"). The version column becomes the record's ETag.
- **React State & Effects**: "Challenge: reducer with undo" in *Thinking in Reducers*. The editor's undo stack is that reducer.
- **System Design Fundamentals**: consistency models; here two humans are the "replicas" that diverge.

## The system

A CRM where several salespeople edit the same contact records: name, email, stage, notes. Two people often have the same record open.

**Functional:** edit records, see who changed what, undo mistakes, restore old versions.
**Non-functional:** **no silent lost updates**. When edits truly collide, the user must find out; when they touch different fields, they should both survive.

### Lost updates

Ana and Ben both load version 2. Ana changes the email and saves; Ben changes the stage and saves his whole form. If the server simply writes what it receives (**last writer wins** on the whole record), Ben's save puts the old email back. Nobody gets an error; Ana's change just disappears.

### Optimistic concurrency

Every save says which version it was based on. The server applies it only if that is still the current version, in one conditional \`UPDATE\`, exactly like \`If-Match\` in API Design. Otherwise it reports a conflict (HTTP 409/412) with the current data.

> These exercises run **real SQLite** (\`node:sqlite\`, in memory). The schema stores the record as JSON plus full snapshots per version:

${REC_DOC}

### Worked example: compare-and-set on the version

\`\`\`js
const r = db
  .prepare('UPDATE records SET data = ?, version = version + 1, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?')
  .run(JSON.stringify(data), userId, at, id, expectedVersion);
if (r.changes === 0) {
  // either the record is gone, or someone saved first: return the current version to the client
}
\`\`\`

Line by line: the \`WHERE version = ?\` is the whole trick. If another save landed first, the version moved on, the update matches nothing, and the client learns about it instead of overwriting. Writing the new snapshot into \`record_history\` in the same transaction gives you history, blame and restore for free.

### Common mistakes

- Reading the version, comparing in JavaScript, then writing (check-then-act again).
- Sending the whole form on save, so untouched fields overwrite other people's edits.
- Treating "conflict" as an error page instead of showing what changed.
- Deleting history to save space, which makes undo and audits impossible.
`,
  [
    quiz({
      slug: 'quiz-lost-update',
      prompt: 'Ana and Ben both open version 2 of a contact. Ana saves a new email; then Ben saves his form (with the old email and a new stage). The server writes whatever it receives. What happens?',
      options: [
        "Ana's email change is silently lost: Ben's save writes the old email back",
        'Ben gets an error because the email changed after he had loaded the record',
        'Both changes are kept automatically',
        "Ana's save is rejected",
      ],
      answer: 0,
      hints: ['Ben\'s form still contains the email he loaded.'],
      skills: ['consistency'],
      explanation:
        'Whole-record last-writer-wins treats Ben\'s stale copy of the email as an intentional edit. Neither user is told. Version checks turn this into a visible conflict; field-level merging can even keep both changes, because they touched different fields.',
    }),
    quiz({
      slug: 'quiz-optimistic-fit',
      prompt: 'A CRM has 2 million records and about 10,000 edits per hour; two people editing the same record at the same moment is rare. Which approach fits best?',
      options: [
        'Optimistic concurrency: save with the base version, detect the rare conflict, and merge or ask the user',
        'Pessimistic locks: lock each record when someone opens it, and release the lock only when they close the tab',
        'Last writer wins on the whole record',
        'Serialize all edits through one global queue',
      ],
      answer: 0,
      hints: ['How often do conflicts happen, and what does a lock cost when someone walks away from their desk?'],
      skills: ['consistency', 'system-design'],
      explanation:
        'With rare conflicts, optimistic concurrency costs one extra WHERE clause and never blocks anyone. Pessimistic locks held by open browser tabs leave records locked for hours. Real-time co-editing of one document (Google Docs style) needs operational transforms or CRDTs, which is a different problem from form-based records.',
    }),
    quiz({
      slug: 'quiz-lww-fields',
      prompt: 'Two users edit the same record at the same time: one changes `phone`, the other changes `stage`. Which strategy keeps both edits without asking anyone?',
      options: [
        'A field-level three-way merge against the common base version',
        'Whole-record last writer wins',
        'Rejecting the second save with a conflict',
        'Keeping whichever of the two saves has the larger JSON payload',
      ],
      answer: 0,
      hints: ['Compare each field with the version both users started from.'],
      skills: ['consistency'],
      explanation:
        'A three-way merge sees that phone changed only on one side and stage only on the other, so both apply cleanly. Only fields changed on both sides to different values are real conflicts. Rejecting is safe but annoying; whole-record LWW loses data.',
    }),
    outputEx({
      slug: 'output-version-cas',
      prompt: 'This snippet runs real SQLite in memory. Predict exactly what it prints.',
      code: code`
        process.removeAllListeners('warning');
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE records(id TEXT PRIMARY KEY, data TEXT, version INTEGER)');
        db.exec("INSERT INTO records VALUES ('c1', '{}', 2)");
        const save = db.prepare('UPDATE records SET data = ?, version = version + 1 WHERE id = ? AND version = ?');
        console.log('ana', save.run('{"email":"new"}', 'c1', 2).changes);
        console.log('ben', save.run('{"stage":"won"}', 'c1', 2).changes);
        const row = db.prepare('SELECT data, version FROM records').get();
        console.log(row.version, row.data);
      `,
      difficulty: 2,
      hints: ['After Ana\'s save the version is 3.'],
      skills: ['consistency'],
      explanation:
        'Ana\'s save matches version 2 and bumps it to 3. Ben\'s save still claims version 2, so it matches no row (changes 0) and nothing is overwritten. The record keeps Ana\'s data at version 3; Ben\'s client must now reload, merge or show a conflict.',
    }),
    codeEx({
      slug: 'record-schema',
      title: 'Create the record schema',
      prompt: 'Export `createRecordSchema(db)` that creates both tables exactly as documented (foreign keys are already on):\n\n' + REC_DOC + '\n\nThe tests check defaults, the composite primary key on history and the foreign key.',
      starter: S('createRecordSchema(db)'),
      solution: code`
        export function createRecordSchema(db) {
          db.exec(
            'CREATE TABLE records(id TEXT PRIMARY KEY, data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated_by TEXT NOT NULL, updated_at INTEGER NOT NULL); ' +
              'CREATE TABLE record_history(record_id TEXT NOT NULL REFERENCES records(id), version INTEGER NOT NULL, data TEXT NOT NULL, ' +
              'updated_by TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(record_id, version));',
          );
        }
      `,
      tests: [
        t('defaults and constraints', `${DB} assert.equal(typeof mod.createRecordSchema, 'function', 'export createRecordSchema'); mod.createRecordSchema(db); db.exec("INSERT INTO records(id, data, updated_by, updated_at) VALUES ('r1', '{}', 'ana', 1)"); assert.equal(db.prepare("SELECT version FROM records WHERE id = 'r1'").get().version, 1); const h = db.prepare('INSERT INTO record_history VALUES (?, ?, ?, ?, ?)'); h.run('r1', 1, '{}', 'ana', 1); assert.throws(() => h.run('r1', 1, '{}', 'ben', 2), /UNIQUE|PRIMARY/); assert.throws(() => h.run('ghost', 1, '{}', 'ben', 2), /FOREIGN KEY/); assert.throws(() => db.exec("INSERT INTO records(id, data, updated_by) VALUES ('r2', '{}', 'x')"), /NOT NULL/);`),
        t("history versions are per record, and every column is required", `${DB} mod.createRecordSchema(db); db.exec("INSERT INTO records(id, data, updated_by, updated_at) VALUES ('r1', '{}', 'ana', 1), ('r2', '{}', 'ben', 2)"); const h = db.prepare('INSERT INTO record_history VALUES (?, ?, ?, ?, ?)'); h.run('r1', 1, '{}', 'ana', 1); h.run('r2', 1, '{}', 'ben', 2); h.run('r1', 2, '{"a":1}', 'ana', 3); assert.equal(count('record_history'), 3, 'version 1 may exist once per record'); assert.throws(() => h.run('r1', 3, null, 'ana', 4), /NOT NULL/); assert.throws(() => h.run('r1', 3, '{}', null, 4), /NOT NULL/); assert.throws(() => db.exec("INSERT INTO records(id, updated_by, updated_at) VALUES ('r3', 'x', 1)"), /NOT NULL/);`),
        t("record ids are unique and an explicit version is kept", `${DB} mod.createRecordSchema(db); db.exec("INSERT INTO records VALUES ('r1', '{}', 7, 'ana', 1)"); assert.equal(db.prepare("SELECT version FROM records WHERE id = 'r1'").get().version, 7); assert.throws(() => db.exec("INSERT INTO records VALUES ('r1', '{}', 1, 'ben', 2)"), /UNIQUE|PRIMARY/); assert.throws(() => db.exec("INSERT INTO record_history(record_id, data, updated_by, at) VALUES ('r1', '{}', 'ana', 1)"), /NOT NULL/);`),
      ],
      hints: ['PRIMARY KEY(record_id, version) is a table constraint.', 'version gets DEFAULT 1.'],
      skills: ['schema-design'],
      explanation:
        'The composite key guarantees one snapshot per version, so two concurrent saves can never both write "version 3" into history. Full snapshots cost storage but make restore, blame and diff trivial; very large records would store diffs plus periodic snapshots instead.',
    }),
    codeEx({
      slug: 'save-record',
      title: 'Save with a version check',
      prompt:
        SEED_DOC +
        '\n\nExport `saveRecord(db, { id, data, expectedVersion, userId, at })`, in one transaction:\n' +
        '- run the compare-and-set UPDATE (store `data` as JSON, `version + 1`, `updated_by`, `updated_at`);\n' +
        "- if it changed nothing: throw `Error('not found')` if the record does not exist, otherwise return `{ ok: false, current: { version, data } }` (data parsed);\n" +
        '- on success insert the new snapshot into `record_history` and return `{ ok: true, version }`.',
      starter: S('saveRecord(db, { id, data, expectedVersion, userId, at })'),
      solution: code`
        export function saveRecord(db, { id, data, expectedVersion, userId, at }) {
          db.exec('BEGIN');
          try {
            const json = JSON.stringify(data);
            const r = db
              .prepare('UPDATE records SET data = ?, version = version + 1, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?')
              .run(json, userId, at, id, expectedVersion);
            if (r.changes === 0) {
              const cur = db.prepare('SELECT data, version FROM records WHERE id = ?').get(id);
              if (!cur) throw new Error('not found');
              db.exec('COMMIT');
              return { ok: false, current: { version: cur.version, data: JSON.parse(cur.data) } };
            }
            const version = expectedVersion + 1;
            db.prepare('INSERT INTO record_history VALUES (?, ?, ?, ?, ?)').run(id, version, json, userId, at);
            db.exec('COMMIT');
            return { ok: true, version };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('first save wins, second sees a conflict', `${RC} ${CUR} assert.equal(typeof mod.saveRecord, 'function', 'export saveRecord'); const anas = { ...${JSON.stringify(V2)}, email: 'ana@new.io' }; assert.deepStrictEqual(mod.saveRecord(db, { id: 'c1', data: anas, expectedVersion: 2, userId: 'ana', at: 30 }), { ok: true, version: 3 }); assert.deepStrictEqual(cur(), { data: anas, version: 3, by: 'ana', at: 30 }); const bens = { ...${JSON.stringify(V2)}, stage: 'won' }; assert.deepStrictEqual(plain(mod.saveRecord(db, { id: 'c1', data: bens, expectedVersion: 2, userId: 'ben', at: 31 })), { ok: false, current: { version: 3, data: anas } }); assert.equal(cur().version, 3); assert.deepStrictEqual(hist().map((h) => [h.version, h.by]), [[1, 'ben'], [2, 'cat'], [3, 'ana']]); assert.deepStrictEqual(hist()[2].data, anas);`),
        t('unknown records', `${RC} assert.throws(() => mod.saveRecord(db, { id: 'zz', data: {}, expectedVersion: 1, userId: 'a', at: 1 }), /not found/); ${USABLE} assert.equal(count('record_history'), 2);`),
        t("a stale save returns the current data and writes no history; later saves chain", `${RC} ${CUR} assert.deepStrictEqual(plain(mod.saveRecord(db, { id: 'c1', data: { x: 1 }, expectedVersion: 1, userId: 'dan', at: 25 })), { ok: false, current: { version: 2, data: { name: 'Ana', email: 'ana@x.io', stage: 'lead' } } }); assert.equal(count('record_history'), 2); assert.deepStrictEqual(mod.saveRecord(db, { id: 'c1', data: { x: 1 }, expectedVersion: 2, userId: 'dan', at: 26 }), { ok: true, version: 3 }); assert.deepStrictEqual(mod.saveRecord(db, { id: 'c1', data: { x: 2 }, expectedVersion: 3, userId: 'eve', at: 27 }), { ok: true, version: 4 }); assert.deepStrictEqual(cur(), { data: { x: 2 }, version: 4, by: 'eve', at: 27 }); assert.deepStrictEqual(hist().slice(2), [{ version: 3, data: { x: 1 }, by: 'dan', at: 26 }, { version: 4, data: { x: 2 }, by: 'eve', at: 27 }]);`),
      ],
      hints: ['Follow the worked example.', 'Only when changes is 0, read the current row to tell "missing" from "conflict".', 'History gets version expectedVersion + 1.'],
      skills: ['consistency', 'sql-transactions'],
      explanation:
        'This is "Update with If-Match" from API Design, implemented in SQL. Returning the current version and data in the conflict response lets the client show a useful diff or attempt a merge, instead of a bare 409 that forces the user to start over.',
    }),
    fnEx({
      slug: 'changed-fields',
      title: 'Which fields changed?',
      prompt: code`
        Export \`changedFields(before, after)\`: the sorted list of top-level keys whose values differ between the two objects (compare with \`JSON.stringify\`; a key missing on one side differs from any present value).
      `,
      fn: 'changedFields',
      cases: [
        { args: [{ name: 'Ana', email: 'a@x', stage: 'lead' }, { name: 'Ana', email: 'b@x', stage: 'won' }], expect: ['email', 'stage'] },
        { args: [{ a: 1, b: 2 }, { a: 1 }], expect: ['b'] },
        { args: [{ a: 1 }, { a: 1, tags: ['x'] }], expect: ['tags'] },
        { args: [{ tags: ['x', 'y'] }, { tags: ['x', 'y'] }], expect: [] },
        { args: [{ addr: { city: 'Oslo' } }, { addr: { city: 'Rome' } }], expect: ['addr'] },
      ],
      starter: S('changedFields(before, after)'),
      solution: code`
        export function changedFields(before, after) {
          const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
          return [...keys].filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k])).sort();
        }
      `,
      hints: ['Walk the union of keys.', 'JSON.stringify compares arrays and nested objects by content.'],
      skills: ['data-transformation'],
      explanation:
        'Changed-field lists power the history view ("Ana changed email, stage") and are the input to merging. JSON.stringify comparison is simple and works for JSON data, but it is sensitive to key order inside nested objects, so real systems normalize or compare structurally.',
    }),
    fnEx({
      slug: 'lost-updates',
      title: 'Measure what whole-record LWW loses',
      prompt: code`
        Several users each loaded \`base\` and then saved a **full** copy of the record, in order: \`writes\` is \`[{ by, data }]\`. With whole-record last writer wins, the final record is the last write's \`data\`.
        Export \`lostUpdates(base, writes)\`: for every write, for every field it changed relative to \`base\`, report \`{ field, by }\` if the final record does not hold that write's value for the field. Sort by field, then by \`by\`.
      `,
      fn: 'lostUpdates',
      cases: [
        {
          args: [{ email: 'a@old', stage: 'lead', phone: '1' }, [{ by: 'ana', data: { email: 'a@new', stage: 'lead', phone: '1' } }, { by: 'ben', data: { email: 'a@old', stage: 'won', phone: '1' } }]],
          expect: [{ field: 'email', by: 'ana' }],
        },
        {
          args: [{ x: 1, y: 1 }, [{ by: 'a', data: { x: 2, y: 1 } }, { by: 'b', data: { x: 1, y: 3 } }, { by: 'c', data: { x: 1, y: 1 } }]],
          expect: [{ field: 'x', by: 'a' }, { field: 'y', by: 'b' }],
        },
        { args: [{ x: 1 }, [{ by: 'a', data: { x: 2 } }, { by: 'b', data: { x: 2 } }]], expect: [] },
        { args: [{ x: 1 }, []], expect: [] },
      ],
      starter: S('lostUpdates(base, writes)'),
      solution: code`
        export function lostUpdates(base, writes) {
          if (writes.length === 0) return [];
          const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
          const final = writes[writes.length - 1].data;
          const out = [];
          for (const w of writes) {
            for (const k of new Set([...Object.keys(base), ...Object.keys(w.data)])) {
              if (!same(base[k], w.data[k]) && !same(final[k], w.data[k])) out.push({ field: k, by: w.by });
            }
          }
          return out.sort((a, b) => (a.field < b.field ? -1 : a.field > b.field ? 1 : a.by < b.by ? -1 : a.by > b.by ? 1 : 0));
        }
      `,
      hints: ['The final record is the last write\'s data.', 'A write\'s edits are the fields where its data differs from base.'],
      skills: ['consistency', 'data-transformation'],
      explanation:
        'This makes the cost of whole-record LWW concrete: in the second case a user who changed nothing (c) wipes out both a and b. That is why forms should send only changed fields (a PATCH), and why the server should check versions even when it merges.',
    }),
    fnEx({
      slug: 'conflicting-fields',
      title: 'Find true conflicts',
      prompt: code`
        Export \`conflictingFields(base, mine, theirs)\`: the sorted keys that **both** sides changed relative to \`base\` **and** to different values (compare with \`JSON.stringify\`; missing keys are \`undefined\`). Fields changed identically on both sides are not conflicts.
      `,
      fn: 'conflictingFields',
      cases: [
        { args: [{ email: 'a', stage: 'lead' }, { email: 'b', stage: 'lead' }, { email: 'a', stage: 'won' }], expect: [] },
        { args: [{ email: 'a', stage: 'lead' }, { email: 'b', stage: 'won' }, { email: 'c', stage: 'won' }], expect: ['email'] },
        { args: [{ notes: 'x' }, {}, { notes: 'y' }], expect: ['notes'] },
        { args: [{}, { tag: 'a' }, { tag: 'b' }], expect: ['tag'] },
        { args: [{ n: 1 }, { n: 1 }, { n: 1 }], expect: [] },
      ],
      starter: S('conflictingFields(base, mine, theirs)'),
      solution: code`
        export function conflictingFields(base, mine, theirs) {
          const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
          const keys = new Set([...Object.keys(base), ...Object.keys(mine), ...Object.keys(theirs)]);
          return [...keys].filter((k) => !same(mine[k], base[k]) && !same(theirs[k], base[k]) && !same(mine[k], theirs[k])).sort();
        }
      `,
      hints: ["Walk every key that appears in any of the three objects and compare each side with base and with the other side.", 'Three conditions: mine changed, theirs changed, and they disagree.'],
      skills: ['consistency'],
      explanation:
        'The base version is what makes conflict detection precise. With only two versions you cannot tell "I changed it" from "they changed it". Deleting a field on one side while the other edits it (case 3) is a real conflict, and so are two different additions of the same new key.',
    }),
    fnEx({
      slug: 'lww-field-merge',
      title: 'Per-field last-writer-wins registers',
      prompt: code`
        Some fields are fine with last-writer-wins, as long as it is per field. Each replica stores \`{ field: { value, ts, by } }\`.
        Export \`lwwMerge(a, b)\`: for every field in either input, keep the register with the larger \`ts\`; on equal \`ts\`, keep the one whose \`by\` is larger (string comparison) so every replica picks the same winner. Return a new object.
      `,
      fn: 'lwwMerge',
      cases: [
        {
          args: [{ status: { value: 'busy', ts: 5, by: 'ana' }, city: { value: 'Oslo', ts: 1, by: 'ana' } }, { status: { value: 'away', ts: 7, by: 'ben' }, phone: { value: '9', ts: 2, by: 'ben' } }],
          expect: { status: { value: 'away', ts: 7, by: 'ben' }, city: { value: 'Oslo', ts: 1, by: 'ana' }, phone: { value: '9', ts: 2, by: 'ben' } },
        },
        { args: [{ s: { value: 'x', ts: 3, by: 'zed' } }, { s: { value: 'y', ts: 3, by: 'amy' } }], expect: { s: { value: 'x', ts: 3, by: 'zed' } } },
        { args: [{ s: { value: 'y', ts: 3, by: 'amy' } }, { s: { value: 'x', ts: 3, by: 'zed' } }], expect: { s: { value: 'x', ts: 3, by: 'zed' } } },
        { args: [{}, {}], expect: {} },
      ],
      starter: S('lwwMerge(a, b)'),
      solution: code`
        export function lwwMerge(a, b) {
          const out = {};
          for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
            const x = a[k];
            const y = b[k];
            if (!x) out[k] = { ...y };
            else if (!y) out[k] = { ...x };
            else out[k] = { ...(y.ts > x.ts || (y.ts === x.ts && y.by > x.by) ? y : x) };
          }
          return out;
        }
      `,
      hints: ['Take whichever side has the field when only one does.', 'Compare ts first, then by.'],
      skills: ['consistency'],
      explanation:
        'A per-field LWW register is the simplest CRDT: merging is commutative (the second and third cases agree), so replicas converge in any order. It suits fields where "latest wins" is the real intent, such as presence status. The deterministic tiebreak matters; without it two replicas could each keep their own value forever.',
    }),
    codeEx({
      slug: 'restore-version',
      title: 'Restore an old version as a new one',
      prompt:
        SEED_DOC +
        "\n\nExport `restoreVersion(db, { id, version, userId, at })`, in one transaction: load the history snapshot (`Error('not found')` if the record or that version is missing), then write its data as a **new** current version (`version + 1` with a compare-and-set on the current version you read), recording the new snapshot in history. History is never rewritten. Return `{ version }` (the new version number).",
      starter: S('restoreVersion(db, { id, version, userId, at })'),
      solution: code`
        export function restoreVersion(db, { id, version, userId, at }) {
          db.exec('BEGIN');
          try {
            const snap = db.prepare('SELECT data FROM record_history WHERE record_id = ? AND version = ?').get(id, version);
            const cur = db.prepare('SELECT version FROM records WHERE id = ?').get(id);
            if (!snap || !cur) throw new Error('not found');
            const next = cur.version + 1;
            const r = db
              .prepare('UPDATE records SET data = ?, version = ?, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?')
              .run(snap.data, next, userId, at, id, cur.version);
            if (r.changes !== 1) throw new Error('concurrent update');
            db.prepare('INSERT INTO record_history VALUES (?, ?, ?, ?, ?)').run(id, next, snap.data, userId, at);
            db.exec('COMMIT');
            return { version: next };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('restores forward', `${RC} ${CUR} assert.equal(typeof mod.restoreVersion, 'function', 'export restoreVersion'); assert.deepStrictEqual(mod.restoreVersion(db, { id: 'c1', version: 1, userId: 'dan', at: 50 }), { version: 3 }); assert.deepStrictEqual(cur(), { data: ${JSON.stringify(V1)}, version: 3, by: 'dan', at: 50 }); assert.deepStrictEqual(hist().map((h) => [h.version, h.data.email, h.by]), [[1, 'ana@old.io', 'ben'], [2, 'ana@x.io', 'cat'], [3, 'ana@old.io', 'dan']]); assert.deepStrictEqual(mod.restoreVersion(db, { id: 'c1', version: 2, userId: 'dan', at: 60 }), { version: 4 }); assert.equal(cur().data.email, 'ana@x.io');`),
        t('missing versions', `${RC} assert.throws(() => mod.restoreVersion(db, { id: 'c1', version: 9, userId: 'd', at: 1 }), /not found/); assert.throws(() => mod.restoreVersion(db, { id: 'zz', version: 1, userId: 'd', at: 1 }), /not found/); ${USABLE} assert.equal(count('record_history'), 2);`),
        t("restoring the current version still adds a version, and a failed snapshot rolls back", `${RC} ${CUR} assert.deepStrictEqual(mod.restoreVersion(db, { id: 'c1', version: 2, userId: 'eve', at: 70 }), { version: 3 }); assert.deepStrictEqual(cur(), { data: { name: 'Ana', email: 'ana@x.io', stage: 'lead' }, version: 3, by: 'eve', at: 70 }); db.exec("CREATE TRIGGER no_hist BEFORE INSERT ON record_history BEGIN SELECT RAISE(ABORT, 'history locked'); END"); assert.throws(() => mod.restoreVersion(db, { id: 'c1', version: 1, userId: 'eve', at: 80 }), /history locked/); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.equal(cur().version, 3, 'the record update is rolled back with the failed snapshot'); assert.equal(cur().data.email, 'ana@x.io');`),
      ],
      hints: ['Read the snapshot and the current version inside the transaction.', 'Write a new version; never update or delete history rows.'],
      skills: ['consistency', 'sql-transactions'],
      explanation:
        'Restoring by writing a new version is the same discipline as the payments ledger\'s reversing transactions: history is append-only, so "who restored what, when" is itself recorded, and a mistaken restore can be undone the same way.',
    }),
    fnEx({
      slug: 'edit-reducer',
      title: 'An editor reducer with undo and redo',
      prompt: code`
        Restating "Challenge: reducer with undo" from React State & Effects for a record editor. State is \`{ present, past, future }\` where \`present\` is the record object and \`past\`/\`future\` are arrays of earlier/later records. Export \`editReducer(state, action)\`:
        - \`{ type: 'set', field, value }\`: if the value is already equal (\`===\`) return \`state\` unchanged; otherwise push \`present\` onto \`past\`, set the field in a **new** present, and clear \`future\`;
        - \`{ type: 'undo' }\`: move back one step (no-op returning \`state\` if \`past\` is empty);
        - \`{ type: 'redo' }\`: move forward one step (no-op if \`future\` is empty);
        - anything else: return \`state\`. Never mutate the input.
      `,
      fn: 'editReducer',
      cases: [
        { args: [{ present: { a: 1 }, past: [], future: [] }, { type: 'set', field: 'a', value: 2 }], expect: { present: { a: 2 }, past: [{ a: 1 }], future: [] } },
        { args: [{ present: { a: 2 }, past: [{ a: 1 }], future: [] }, { type: 'undo' }], expect: { present: { a: 1 }, past: [], future: [{ a: 2 }] } },
        { args: [{ present: { a: 1 }, past: [], future: [{ a: 2 }] }, { type: 'redo' }], expect: { present: { a: 2 }, past: [{ a: 1 }], future: [] } },
        { args: [{ present: { a: 1 }, past: [], future: [{ a: 2 }] }, { type: 'set', field: 'b', value: 'x' }], expect: { present: { a: 1, b: 'x' }, past: [{ a: 1 }], future: [] } },
        { args: [{ present: { a: 1 }, past: [], future: [] }, { type: 'undo' }], expect: { present: { a: 1 }, past: [], future: [] } },
        { args: [{ present: { a: 1 }, past: [{ a: 0 }], future: [] }, { type: 'set', field: 'a', value: 1 }], expect: { present: { a: 1 }, past: [{ a: 0 }], future: [] } },
        { args: [{ present: { a: 3 }, past: [{ a: 1 }, { a: 2 }], future: [] }, { type: 'undo' }], expect: { present: { a: 2 }, past: [{ a: 1 }], future: [{ a: 3 }] } },
      ],
      starter: S('editReducer(state, action)'),
      solution: code`
        export function editReducer(state, action) {
          const { present, past, future } = state;
          switch (action.type) {
            case 'set':
              if (present[action.field] === action.value) return state;
              return { present: { ...present, [action.field]: action.value }, past: [...past, present], future: [] };
            case 'undo':
              if (past.length === 0) return state;
              return { present: past[past.length - 1], past: past.slice(0, -1), future: [present, ...future] };
            case 'redo':
              if (future.length === 0) return state;
              return { present: future[0], past: [...past, present], future: future.slice(1) };
            default:
              return state;
          }
        }
      `,
      hints: ['Undo: the last item of past becomes present; present goes to the front of future.', 'A new edit clears future.'],
      skills: ['reducers', 'immutability'],
      explanation:
        'Client-side undo works on the user\'s own unsaved edits; server-side history (restore and undo of saved versions) works across users. Keeping the editor as a pure reducer means the same state machine can be tested without a browser and replayed from an action log.',
    }),
    fnEx({
      slug: 'json-patch',
      title: 'Top-level JSON Patch',
      prompt: code`
        Clients should send only what changed. Export \`jsonPatch(before, after)\` producing RFC 6902-style operations for **top-level** keys, sorted by key:
        - key only in \`after\`: \`{ op: 'add', path, value }\`;
        - key only in \`before\`: \`{ op: 'remove', path }\`;
        - value differs (\`JSON.stringify\`): \`{ op: 'replace', path, value }\`.
        \`path\` is \`'/' + key\` with \`~\` escaped as \`~0\` and \`/\` as \`~1\` (RFC 6901).
      `,
      fn: 'jsonPatch',
      cases: [
        {
          args: [{ name: 'Ana', email: 'a@x', phone: '1' }, { name: 'Ana', email: 'b@x', stage: 'won' }],
          expect: [{ op: 'replace', path: '/email', value: 'b@x' }, { op: 'remove', path: '/phone' }, { op: 'add', path: '/stage', value: 'won' }],
        },
        { args: [{ 'a/b': 1, 'c~d': 1 }, { 'a/b': 2 }], expect: [{ op: 'replace', path: '/a~1b', value: 2 }, { op: 'remove', path: '/c~0d' }] },
        { args: [{ x: [1] }, { x: [1] }], expect: [] },
      ],
      starter: S('jsonPatch(before, after)'),
      solution: code`
        export function jsonPatch(before, after) {
          const esc = (k) => '/' + k.replace(/~/g, '~0').replace(/\\//g, '~1');
          const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
          const ops = [];
          for (const k of keys) {
            const inB = Object.hasOwn(before, k);
            const inA = Object.hasOwn(after, k);
            if (inA && !inB) ops.push({ op: 'add', path: esc(k), value: after[k] });
            else if (inB && !inA) ops.push({ op: 'remove', path: esc(k) });
            else if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) ops.push({ op: 'replace', path: esc(k), value: after[k] });
          }
          return ops;
        }
      `,
      hints: ['Object.hasOwn tells add/remove apart from replace.', 'Escape ~ before / so "~1" in a key is not double-escaped.'],
      skills: ['data-transformation', 'http-semantics'],
      explanation:
        'Sending a patch instead of the whole form is the simplest cure for lost updates: untouched fields are not in the request, so they cannot overwrite anyone. The escaping order matters: replacing / first would turn it into ~1 and then the ~ into ~01.',
    }),
  ],
);

// ---------- Lesson 2 ----------

const merging = lesson(
  'merge-and-history',
  'Three-way merge, LWW tradeoffs and undo',
  `
## What you already know

- **Lesson 1**: versions, conflicts, changed fields, append-only history.
- **Functions Deep Dive**: recursion. Nested records merge recursively.
- **System Design Fundamentals**: replication and conflict resolution. A three-way merge is how two diverged copies are reconciled.
- **React State & Effects** and **Full-Stack CRUD Patterns**: optimistic updates and reconciliation, the client-side half of this story.

## Three-way merge

When a save is based on an older version, the server has three versions: the **base** both sides started from (from \`record_history\`), **mine** (the incoming save) and **theirs** (the current record).

${MERGE_RULE}

### Worked example

\`\`\`js
const base = { email: 'a@old', stage: 'lead', phone: '1' };
const mine = { email: 'a@old', stage: 'won', phone: '1' };     // Ben changed stage
const theirs = { email: 'a@new', stage: 'lead', phone: '1' };  // Ana changed email (already saved)
threeWayMerge(base, mine, theirs);
// { merged: { email: 'a@new', stage: 'won', phone: '1' }, conflicts: [] }
\`\`\`

Walk it key by key: \`email\` - mine equals base, so take theirs (\`a@new\`); \`stage\` - theirs equals base, so take mine (\`won\`); \`phone\` - all equal. No field was changed by both, so both edits survive and no one sees a dialog. If both had changed \`email\` to different values, the merge would keep the saved value and report \`email\` for the user to resolve.

### Choosing a strategy per field

- **Last writer wins** is fine where only the latest value matters: presence status, "last viewed at", a draft autosave.
- **Merge** fits independent fields edited by different people.
- **Sets** (tags) merge by adds and removes, **counters** by adding deltas.
- **Ask a human** when both sides changed the same text field.

### Undo across users

Undoing "my last change" on a shared record is not "restore the previous version" (that would also revert other people's later edits). Instead revert only the fields that version changed, and only if nobody changed them since.

### Common mistakes

- Two-way merges (no base), which cannot tell who changed what.
- Treating a deletion as "no value" and silently resurrecting deleted fields.
- Merging without a version check on the final write (another save can land mid-merge).
- Undo implemented as a full restore.
`,
  [
    quiz({
      slug: 'quiz-when-lww',
      prompt: 'For which field is last-writer-wins a reasonable conflict strategy?',
      options: [
        'A user\'s presence status ("online", "away"), where only the latest value matters',
        'A contract\'s negotiated price, edited at the same moment by two different account managers',
        'A list of tags several people add to',
        'An inventory count decremented by many orders',
      ],
      answer: 0,
      hints: ['Would anyone mind losing an older value of this field?'],
      skills: ['consistency'],
      explanation:
        'Presence is overwritten constantly and older values are worthless, so LWW is exactly right. A price needs a human decision, tags need set merging (adds and removes), and counters need deltas or atomic increments; LWW would lose data in all three.',
    }),
    outputEx({
      slug: 'output-three-way',
      code: code`
        const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
        const base = { email: 'a@old', stage: 'lead', notes: 'call' };
        const mine = { email: 'a@old', stage: 'won', notes: 'call back' };
        const theirs = { email: 'a@new', stage: 'lead', notes: 'emailed' };
        for (const k of Object.keys(base)) {
          const m = mine[k], t = theirs[k], b = base[k];
          const result = same(m, t) ? m : same(m, b) ? t : same(t, b) ? m : 'CONFLICT';
          console.log(k + ': ' + result);
        }
      `,
      hints: ['Compare each side with the base.'],
      skills: ['consistency'],
      explanation:
        'email: only theirs changed, so a@new. stage: only mine changed, so won. notes: both changed it, to different values, so it is a real conflict that needs a person (or a rule) to resolve.',
    }),
    fnEx({
      slug: 'three-way-merge',
      title: 'Three-way merge of a record',
      prompt: 'Export `threeWayMerge(base, mine, theirs)` returning `{ merged, conflicts }` (conflicts sorted):\n\n' + MERGE_RULE,
      fn: 'threeWayMerge',
      cases: [
        {
          args: [{ email: 'a@old', stage: 'lead', phone: '1' }, { email: 'a@old', stage: 'won', phone: '1' }, { email: 'a@new', stage: 'lead', phone: '1' }],
          expect: { merged: { email: 'a@new', stage: 'won', phone: '1' }, conflicts: [] },
        },
        { args: [{ notes: 'x', n: 1 }, { notes: 'mine', n: 1 }, { notes: 'theirs', n: 2 }], expect: { merged: { notes: 'theirs', n: 2 }, conflicts: ['notes'] } },
        { args: [{ a: 1, b: 1 }, { a: 1 }, { a: 2, b: 1 }], expect: { merged: { a: 2 }, conflicts: [] } },
        { args: [{ a: 1 }, { a: 1, c: 'new' }, { a: 1 }], expect: { merged: { a: 1, c: 'new' }, conflicts: [] } },
        { args: [{ b: 1 }, {}, { b: 2 }], expect: { merged: { b: 2 }, conflicts: ['b'] } },
        { args: [{ t: ['x'] }, { t: ['x', 'y'] }, { t: ['x', 'y'] }], expect: { merged: { t: ['x', 'y'] }, conflicts: [] } },
      ],
      starter: S('threeWayMerge(base, mine, theirs)'),
      solution: MERGE_FN.replace('function threeWayMerge', 'export function threeWayMerge'),
      hints: ['Loop over the union of keys of all three objects.', 'Order of checks: mine == theirs, mine == base, theirs == base, else conflict.', 'Skip keys whose result is undefined.'],
      skills: ['consistency'],
      explanation:
        'The base turns "different" into "who changed it", which is what lets independent edits merge silently. Deletions are handled by the same rule: in case 3, mine deleted b while theirs left it alone, so the deletion wins. Case 5 (I deleted it, they edited it) is a genuine conflict.',
    }),
    fnEx({
      slug: 'deep-merge',
      title: 'Recursive merge for nested records',
      prompt: code`
        Records have nested objects (\`address: { city, zip }\`). Export \`deepMerge3(base, mine, theirs)\` returning \`{ merged, conflicts }\` where conflicts are dot paths (\`'address.city'\`), sorted.
        For each key: if \`mine[k]\` and \`theirs[k]\` are both plain objects (not arrays or null) and \`base[k]\` is a plain object or missing, recurse (using \`{}\` for a missing base). Otherwise apply the three-way rule from the previous exercise to the value (conflict keeps theirs). Omit keys whose result is \`undefined\`.
      `,
      fn: 'deepMerge3',
      cases: [
        {
          args: [{ name: 'Ana', address: { city: 'Oslo', zip: '1' } }, { name: 'Ana', address: { city: 'Oslo', zip: '2' } }, { name: 'Ana B', address: { city: 'Bergen', zip: '1' } }],
          expect: { merged: { name: 'Ana B', address: { city: 'Bergen', zip: '2' } }, conflicts: [] },
        },
        {
          args: [{ address: { city: 'Oslo' } }, { address: { city: 'Rome' } }, { address: { city: 'Paris' } }],
          expect: { merged: { address: { city: 'Paris' } }, conflicts: ['address.city'] },
        },
        { args: [{}, { prefs: { a: 1 } }, { prefs: { b: 2 } }], expect: { merged: { prefs: { a: 1, b: 2 } }, conflicts: [] } },
        { args: [{ tags: ['a'] }, { tags: ['a', 'b'] }, { tags: ['c'] }], expect: { merged: { tags: ['c'] }, conflicts: ['tags'] } },
        { args: [{ x: { y: { z: 1 } } }, { x: { y: { z: 2 } } }, { x: { y: { z: 3 }, w: 1 } }], expect: { merged: { x: { y: { z: 3 }, w: 1 } }, conflicts: ['x.y.z'] } },
      ],
      starter: S('deepMerge3(base, mine, theirs)'),
      solution: code`
        const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
        const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
        function merge(base, mine, theirs, prefix, conflicts) {
          const out = {};
          for (const k of new Set([...Object.keys(base), ...Object.keys(mine), ...Object.keys(theirs)])) {
            const b = base[k];
            const m = mine[k];
            const t = theirs[k];
            let v;
            if (isObj(m) && isObj(t) && (b === undefined || isObj(b))) v = merge(b ?? {}, m, t, prefix + k + '.', conflicts);
            else if (same(m, t)) v = m;
            else if (same(m, b)) v = t;
            else if (same(t, b)) v = m;
            else {
              v = t;
              conflicts.push(prefix + k);
            }
            if (v !== undefined) out[k] = v;
          }
          return out;
        }
        export function deepMerge3(base, mine, theirs) {
          const conflicts = [];
          const merged = merge(base, mine, theirs, '', conflicts);
          return { merged, conflicts: conflicts.sort() };
        }
      `,
      hints: ['Write a recursive helper that carries the path prefix and a shared conflicts array.', 'Arrays are values, not objects to recurse into.'],
      skills: ['recursion', 'consistency'],
      explanation:
        'Recursion lets edits to different nested fields merge, so changing the zip and the city on different sides is not a conflict. Arrays are merged as whole values here; list-aware merging needs ids per item (or a set merge, next exercise), otherwise reorderings and inserts collide.',
    }),
    fnEx({
      slug: 'merge-tags',
      title: 'Set merge for tags',
      prompt: code`
        Tags are a set. Export \`mergeTags(base, mine, theirs)\` (arrays of strings): start from \`base\`, add every tag either side added, remove every tag either side removed (relative to base), and return the result sorted and without duplicates.
      `,
      fn: 'mergeTags',
      cases: [
        { args: [['vip', 'lead'], ['vip', 'lead', 'eu'], ['vip']], expect: ['eu', 'vip'] },
        { args: [[], ['a'], ['b']], expect: ['a', 'b'] },
        { args: [['a', 'b'], ['b'], ['a']], expect: [] },
        { args: [['a'], ['a', 'x'], ['a', 'x']], expect: ['a', 'x'] },
        { args: [['a'], ['a'], ['a']], expect: ['a'] },
      ],
      starter: S('mergeTags(base, mine, theirs)'),
      solution: code`
        export function mergeTags(base, mine, theirs) {
          const b = new Set(base);
          const result = new Set(base);
          for (const side of [new Set(mine), new Set(theirs)]) {
            for (const tag of side) if (!b.has(tag)) result.add(tag);
            for (const tag of b) if (!side.has(tag)) result.delete(tag);
          }
          return [...result].sort();
        }
      `,
      hints: ['Added = in the side but not in base; removed = in base but not in the side.', 'Apply both sides\' adds and removes to a copy of base.'],
      skills: ['consistency', 'data-transformation'],
      explanation:
        'Treating tags as one value would make any two edits a conflict; treating them as a set lets "Ana added eu" and "Ben removed lead" both apply. This is the idea behind set CRDTs (an add-wins or remove-wins policy decides what happens when one side adds a tag the other removed concurrently).',
    }),
    fnEx({
      slug: 'merge-typed',
      title: 'Merge by field type',
      prompt: code`
        Export \`mergeTyped(base, mine, theirs, types)\` returning \`{ merged, conflicts }\`. \`types\` maps field names to \`'counter'\`, \`'set'\` or \`'value'\` (unlisted fields are \`'value'\`). For each key in the union of the three objects:
        - \`'counter'\` (numbers, missing = 0): \`base + (mine - base) + (theirs - base)\`;
        - \`'set'\` (string arrays, missing = []): the set merge from the previous exercise (sorted);
        - \`'value'\`: the three-way rule (conflict keeps theirs and is reported). Omit undefined results.
        Conflicts are sorted.
      `,
      fn: 'mergeTyped',
      cases: [
        {
          args: [{ views: 10, tags: ['a'], stage: 'lead' }, { views: 13, tags: ['a', 'b'], stage: 'won' }, { views: 11, tags: [], stage: 'lead' }, { views: 'counter', tags: 'set' }],
          expect: { merged: { views: 14, tags: ['b'], stage: 'won' }, conflicts: [] },
        },
        { args: [{ n: 1, s: 'x' }, { n: 2, s: 'y' }, { n: 5, s: 'z' }, { n: 'counter' }], expect: { merged: { n: 6, s: 'z' }, conflicts: ['s'] } },
        { args: [{}, { likes: 2 }, { likes: 3 }, { likes: 'counter' }], expect: { merged: { likes: 5 }, conflicts: [] } },
      ],
      starter: S('mergeTyped(base, mine, theirs, types)'),
      solution: code`
        const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
        function mergeSet(base, mine, theirs) {
          const b = new Set(base);
          const result = new Set(base);
          for (const side of [new Set(mine), new Set(theirs)]) {
            for (const x of side) if (!b.has(x)) result.add(x);
            for (const x of b) if (!side.has(x)) result.delete(x);
          }
          return [...result].sort();
        }
        export function mergeTyped(base, mine, theirs, types) {
          const merged = {};
          const conflicts = [];
          for (const k of new Set([...Object.keys(base), ...Object.keys(mine), ...Object.keys(theirs)])) {
            const type = Object.hasOwn(types, k) ? types[k] : 'value';
            const b = base[k];
            const m = mine[k];
            const t = theirs[k];
            let v;
            if (type === 'counter') {
              const bb = b ?? 0;
              v = bb + ((m ?? 0) - bb) + ((t ?? 0) - bb);
            } else if (type === 'set') v = mergeSet(b ?? [], m ?? [], t ?? []);
            else if (same(m, t)) v = m;
            else if (same(m, b)) v = t;
            else if (same(t, b)) v = m;
            else {
              v = t;
              conflicts.push(k);
            }
            if (v !== undefined) merged[k] = v;
          }
          return { merged, conflicts: conflicts.sort() };
        }
      `,
      hints: ['Dispatch on the field type.', 'Counter: add both deltas to the base.'],
      skills: ['consistency'],
      explanation:
        'Different data has different merge semantics. A view counter bumped by 3 on one side and by 1 on the other should end 4 higher, not pick one side; with plain three-way rules it would be a conflict. Declaring field types once lets the server merge most collisions without bothering anyone.',
    }),
    codeEx({
      slug: 'save-with-merge',
      title: 'Save, merging stale edits automatically',
      prompt:
        SEED_DOC +
        '\n\nExport `saveWithMerge(db, { id, baseVersion, data, userId, at })`, in one transaction:\n' +
        "- read the current record (`Error('not found')` if missing). If `baseVersion` equals its version, save `data` as the next version (with history) and return `{ ok: true, merged: false, version }`;\n" +
        "- otherwise load the base snapshot from history (`Error('unknown base')` if missing) and three-way merge `(base, mine = data, theirs = current data)` using the rule from this lesson (restated: equal -> take; only one side changed -> that side; both changed differently -> conflict);\n" +
        '- with conflicts, change nothing and return `{ ok: false, conflicts, current: { version, data } }`; without, save the merged data as the next version (compare-and-set on the current version, plus history) and return `{ ok: true, merged: true, version, data: merged }`.',
      starter: S('saveWithMerge(db, { id, baseVersion, data, userId, at })'),
      solution:
        MERGE_FN +
        '\n' +
        code`
          export function saveWithMerge(db, { id, baseVersion, data, userId, at }) {
            db.exec('BEGIN');
            try {
              const cur = db.prepare('SELECT data, version FROM records WHERE id = ?').get(id);
              if (!cur) throw new Error('not found');
              const write = (obj) => {
                const json = JSON.stringify(obj);
                const next = cur.version + 1;
                const r = db.prepare('UPDATE records SET data = ?, version = ?, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?').run(json, next, userId, at, id, cur.version);
                if (r.changes !== 1) throw new Error('concurrent update');
                db.prepare('INSERT INTO record_history VALUES (?, ?, ?, ?, ?)').run(id, next, json, userId, at);
                return next;
              };
              let result;
              if (baseVersion === cur.version) result = { ok: true, merged: false, version: write(data) };
              else {
                const snap = db.prepare('SELECT data FROM record_history WHERE record_id = ? AND version = ?').get(id, baseVersion);
                if (!snap) throw new Error('unknown base');
                const theirs = JSON.parse(cur.data);
                const { merged, conflicts } = threeWayMerge(JSON.parse(snap.data), data, theirs);
                if (conflicts.length) result = { ok: false, conflicts, current: { version: cur.version, data: theirs } };
                else result = { ok: true, merged: true, version: write(merged), data: merged };
              }
              db.exec('COMMIT');
              return result;
            } catch (err) {
              db.exec('ROLLBACK');
              throw err;
            }
          }
        `,
      tests: [
        t('fast path and clean merge', `${RC} ${CUR} assert.equal(typeof mod.saveWithMerge, 'function', 'export saveWithMerge'); assert.deepStrictEqual(mod.saveWithMerge(db, { id: 'c1', baseVersion: 2, data: { name: 'Ana', email: 'ana@x.io', stage: 'qualified' }, userId: 'ana', at: 30 }), { ok: true, merged: false, version: 3 }); const r = plain(mod.saveWithMerge(db, { id: 'c1', baseVersion: 2, data: { name: 'Ana Lee', email: 'ana@x.io', stage: 'lead' }, userId: 'ben', at: 31 })); assert.deepStrictEqual(r, { ok: true, merged: true, version: 4, data: { name: 'Ana Lee', email: 'ana@x.io', stage: 'qualified' } }); assert.deepStrictEqual(cur(), { data: { name: 'Ana Lee', email: 'ana@x.io', stage: 'qualified' }, version: 4, by: 'ben', at: 31 }); assert.equal(hist().length, 4); assert.deepStrictEqual(plain(mod.saveWithMerge(db, { id: 'c1', baseVersion: 1, data: { name: 'Ana', email: 'ana@old.io', stage: 'lead', phone: '555' }, userId: 'dan', at: 32 })).data, { name: 'Ana Lee', email: 'ana@x.io', stage: 'qualified', phone: '555' });`),
        t('conflicts change nothing', `${RC} ${CUR} mod.saveWithMerge(db, { id: 'c1', baseVersion: 2, data: { name: 'Ana', email: 'ana@x.io', stage: 'won' }, userId: 'ana', at: 30 }); const r = plain(mod.saveWithMerge(db, { id: 'c1', baseVersion: 2, data: { name: 'Ana', email: 'ana@x.io', stage: 'lost' }, userId: 'ben', at: 31 })); assert.deepStrictEqual(r, { ok: false, conflicts: ['stage'], current: { version: 3, data: { name: 'Ana', email: 'ana@x.io', stage: 'won' } } }); assert.equal(cur().version, 3); assert.equal(hist().length, 3); assert.throws(() => mod.saveWithMerge(db, { id: 'c1', baseVersion: 99, data: {}, userId: 'x', at: 1 }), /unknown base/); assert.throws(() => mod.saveWithMerge(db, { id: 'zz', baseVersion: 1, data: {}, userId: 'x', at: 1 }), /not found/); ${USABLE}`),
        t("a deletion on my side merges, the same edit on both sides is no conflict, and conflicts are sorted", `${RC} ${CUR} mod.saveWithMerge(db, { id: 'c1', baseVersion: 2, data: { name: 'Ana', email: 'ana@x.io', stage: 'won' }, userId: 'ana', at: 30 }); assert.deepStrictEqual(plain(mod.saveWithMerge(db, { id: 'c1', baseVersion: 2, data: { name: 'Ana', stage: 'won' }, userId: 'ben', at: 31 })), { ok: true, merged: true, version: 4, data: { name: 'Ana', stage: 'won' } }); assert.deepStrictEqual(cur(), { data: { name: 'Ana', stage: 'won' }, version: 4, by: 'ben', at: 31 }); assert.deepStrictEqual(hist()[3], { version: 4, data: { name: 'Ana', stage: 'won' }, by: 'ben', at: 31 }); const r = plain(mod.saveWithMerge(db, { id: 'c1', baseVersion: 1, data: { name: 'Ann', email: 'ana@new.io', stage: 'lost' }, userId: 'dan', at: 32 })); assert.deepStrictEqual(r, { ok: false, conflicts: ['email', 'stage'], current: { version: 4, data: { name: 'Ana', stage: 'won' } } });`),
      ],
      hints: ['Base comes from record_history at baseVersion; theirs is the current record.', 'Share one write(obj) helper between the fast path and the merged path.'],
      skills: ['consistency', 'sql-transactions'],
      explanation:
        'This is the server-side heart of collaborative record editing: stale saves are merged against their real base, independent edits both survive, and only genuine collisions reach a human. The final write is still a compare-and-set, so a third save landing mid-merge cannot be overwritten.',
    }),
    codeEx({
      slug: 'undo-change',
      title: 'Undo one user\'s change safely',
      prompt:
        SEED_DOC +
        "\n\nExport `undoChange(db, { id, version, userId, at })`: revert **only** the fields that `version` changed relative to `version - 1`, and only if none of them changed after `version` (compare the current data with that version's snapshot).\n" +
        "- throw `Error('not found')` if the record, `version` or `version - 1` is missing;\n" +
        "- if any changed field's current value differs from its value in `version`, change nothing and return `{ ok: false, blocked: [fields] }` (sorted);\n" +
        '- otherwise write a new version (compare-and-set, plus history) where those fields take their `version - 1` values (deleting fields that did not exist then), and return `{ ok: true, version, reverted: [fields] }` (sorted).',
      starter: S('undoChange(db, { id, version, userId, at })'),
      solution: code`
        export function undoChange(db, { id, version, userId, at }) {
          const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
          db.exec('BEGIN');
          try {
            const snap = (v) => {
              const r = db.prepare('SELECT data FROM record_history WHERE record_id = ? AND version = ?').get(id, v);
              return r ? JSON.parse(r.data) : null;
            };
            const cur = db.prepare('SELECT data, version FROM records WHERE id = ?').get(id);
            const after = snap(version);
            const before = snap(version - 1);
            if (!cur || !after || !before) throw new Error('not found');
            const now = JSON.parse(cur.data);
            const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => !same(before[k], after[k])).sort();
            const blocked = fields.filter((k) => !same(now[k], after[k]));
            let result;
            if (blocked.length) result = { ok: false, blocked };
            else {
              const next = { ...now };
              for (const k of fields) {
                if (before[k] === undefined) delete next[k];
                else next[k] = before[k];
              }
              const json = JSON.stringify(next);
              const v = cur.version + 1;
              const r = db.prepare('UPDATE records SET data = ?, version = ?, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?').run(json, v, userId, at, id, cur.version);
              if (r.changes !== 1) throw new Error('concurrent update');
              db.prepare('INSERT INTO record_history VALUES (?, ?, ?, ?, ?)').run(id, v, json, userId, at);
              result = { ok: true, version: v, reverted: fields };
            }
            db.exec('COMMIT');
            return result;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('reverts only that change', `${RC} ${CUR} assert.equal(typeof mod.undoChange, 'function', 'export undoChange'); const h = db.prepare('INSERT INTO record_history VALUES (?, ?, ?, ?, ?)'); const newer = { name: 'Ana', email: 'ana@x.io', stage: 'won', phone: '5' }; db.prepare("UPDATE records SET data = ?, version = 3, updated_by = 'dan', updated_at = 30 WHERE id = 'c1'").run(JSON.stringify(newer)); h.run('c1', 3, JSON.stringify(newer), 'dan', 30); assert.deepStrictEqual(mod.undoChange(db, { id: 'c1', version: 2, userId: 'cat', at: 40 }), { ok: true, version: 4, reverted: ['email'] }); assert.deepStrictEqual(cur().data, { name: 'Ana', email: 'ana@old.io', stage: 'won', phone: '5' }); assert.deepStrictEqual(mod.undoChange(db, { id: 'c1', version: 3, userId: 'dan', at: 41 }), { ok: true, version: 5, reverted: ['phone', 'stage'] }); assert.deepStrictEqual(cur().data, { name: 'Ana', email: 'ana@old.io', stage: 'lead' }); assert.equal(hist().length, 5);`),
        t('blocked when someone edited since', `${RC} ${CUR} const h = db.prepare('INSERT INTO record_history VALUES (?, ?, ?, ?, ?)'); const newer = { name: 'Ana', email: 'ana@third.io', stage: 'lead' }; db.prepare("UPDATE records SET data = ?, version = 3 WHERE id = 'c1'").run(JSON.stringify(newer)); h.run('c1', 3, JSON.stringify(newer), 'dan', 30); assert.deepStrictEqual(mod.undoChange(db, { id: 'c1', version: 2, userId: 'cat', at: 40 }), { ok: false, blocked: ['email'] }); assert.equal(cur().version, 3); assert.throws(() => mod.undoChange(db, { id: 'c1', version: 1, userId: 'x', at: 1 }), /not found/); assert.throws(() => mod.undoChange(db, { id: 'c1', version: 7, userId: 'x', at: 1 }), /not found/); ${USABLE} assert.equal(hist().length, 3);`),
        t("undoing an added field deletes it; unknown records are not found", `${RC} ${CUR} const h = db.prepare('INSERT INTO record_history VALUES (?, ?, ?, ?, ?)'); const newer = { name: 'Ana', email: 'ana@x.io', stage: 'lead', phone: '9' }; db.prepare("UPDATE records SET data = ?, version = 3 WHERE id = 'c1'").run(JSON.stringify(newer)); h.run('c1', 3, JSON.stringify(newer), 'dan', 30); assert.deepStrictEqual(mod.undoChange(db, { id: 'c1', version: 3, userId: 'eve', at: 50 }), { ok: true, version: 4, reverted: ['phone'] }); assert.deepStrictEqual(cur(), { data: { name: 'Ana', email: 'ana@x.io', stage: 'lead' }, version: 4, by: 'eve', at: 50 }); assert.deepStrictEqual(hist()[3], { version: 4, data: { name: 'Ana', email: 'ana@x.io', stage: 'lead' }, by: 'eve', at: 50 }); assert.throws(() => mod.undoChange(db, { id: 'zz', version: 2, userId: 'x', at: 1 }), /not found/); db.exec('BEGIN'); db.exec('ROLLBACK');`),
      ],
      hints: ['Changed fields = keys where snapshot(version - 1) and snapshot(version) differ.', 'Blocked if the current value of any of them no longer equals snapshot(version).', 'Delete fields whose old value was undefined.'],
      skills: ['consistency', 'sql-transactions'],
      explanation:
        'A full restore of version 1 would also wipe out dan\'s later stage and phone edits. Reverting only the undone version\'s fields, guarded by "nobody touched them since", is how shared editors implement a per-user undo without trampling collaborators. Version 1 cannot be undone here because there is nothing before it.',
    }),
    fnEx({
      slug: 'blame-fields',
      title: 'Who last changed each field?',
      prompt: code`
        Export \`blame(history)\` where \`history\` is \`[{ version, by, data }]\` in ascending version order. Return an object mapping every field present in the **latest** version's data to the \`by\` of the version that last changed it (version 1 counts as changing every field it has). Return \`{}\` for empty history.
      `,
      fn: 'blame',
      cases: [
        {
          args: [[
            { version: 1, by: 'ben', data: { name: 'Ana', email: 'a@old', stage: 'lead' } },
            { version: 2, by: 'cat', data: { name: 'Ana', email: 'a@x', stage: 'lead' } },
            { version: 3, by: 'dan', data: { name: 'Ana', email: 'a@x', stage: 'won', phone: '5' } },
          ]],
          expect: { name: 'ben', email: 'cat', stage: 'dan', phone: 'dan' },
        },
        { args: [[{ version: 1, by: 'a', data: { x: 1, y: 1 } }, { version: 2, by: 'b', data: { x: 1 } }, { version: 3, by: 'c', data: { x: 1, y: 1 } }]], expect: { x: 'a', y: 'c' } },
        { args: [[]], expect: {} },
      ],
      starter: S('blame(history)'),
      solution: code`
        export function blame(history) {
          const last = {};
          let prev = {};
          for (const h of history) {
            for (const k of new Set([...Object.keys(prev), ...Object.keys(h.data)])) {
              if (JSON.stringify(prev[k]) !== JSON.stringify(h.data[k])) last[k] = h.by;
            }
            prev = h.data;
          }
          const out = {};
          for (const k of Object.keys(prev)) out[k] = last[k];
          return out;
        }
      `,
      hints: ['Walk versions in order, comparing each with the previous one.', 'Only report fields that exist in the final version.'],
      skills: ['data-transformation'],
      explanation:
        'Blame answers the first question in every "who broke this record?" support ticket. Because history holds full snapshots, it is a simple pairwise diff; a field deleted and re-added (case 2) is credited to whoever re-added it.',
    }),
    codeEx({
      slug: 'records-challenge',
      title: 'Challenge: the collaborative record store',
      difficulty: 3,
      prompt:
        'Export `createRecordStore(db, { now })` for an empty `node:sqlite` database with foreign keys on (`now()` is a clock). Every mutation runs in one transaction and rolls back on error.\n\n' +
        '- `init()`: create the two tables from this module exactly as documented.\n' +
        '- `create(id, data, userId)`: version 1 plus its history snapshot.\n' +
        '- `get(id)`: `{ id, version, data }` or `null`.\n' +
        "- `save(id, baseVersion, data, userId)`: exactly the `saveWithMerge` contract (`{ ok: true, merged: false, version }`, `{ ok: true, merged: true, version, data }`, or `{ ok: false, conflicts, current }`; `'not found'`, `'unknown base'`).\n" +
        '- `history(id)`: `[{ version, by, at, changed }]` ascending, where `changed` lists the fields that version changed relative to the previous one (all fields for version 1), sorted.\n' +
        "- `restore(id, version, userId)`: write that version's data as a new version (`'not found'` if missing); returns the new version number.\n" +
        '- `blame(id)`: the `blame` exercise\'s result for this record.',
      starter: S('createRecordStore(db, { now })'),
      solution:
        MERGE_FN +
        '\n' +
        code`
          export function createRecordStore(db, { now }) {
            const tx = (fn) => {
              db.exec('BEGIN');
              try {
                const result = fn();
                db.exec('COMMIT');
                return result;
              } catch (err) {
                db.exec('ROLLBACK');
                throw err;
              }
            };
            const snapshots = (id) =>
              db.prepare('SELECT version, data, updated_by, at FROM record_history WHERE record_id = ? ORDER BY version').all(id).map((h) => ({ version: h.version, by: h.updated_by, at: h.at, data: JSON.parse(h.data) }));
            const diff = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !same(a[k], b[k])).sort();
            const write = (id, cur, obj, userId) => {
              const json = JSON.stringify(obj);
              const next = cur.version + 1;
              const at = now();
              const r = db.prepare('UPDATE records SET data = ?, version = ?, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?').run(json, next, userId, at, id, cur.version);
              if (r.changes !== 1) throw new Error('concurrent update');
              db.prepare('INSERT INTO record_history VALUES (?, ?, ?, ?, ?)').run(id, next, json, userId, at);
              return next;
            };
            const current = (id) => {
              const cur = db.prepare('SELECT data, version FROM records WHERE id = ?').get(id);
              if (!cur) throw new Error('not found');
              return cur;
            };
            return {
              init() {
                db.exec(
                  'CREATE TABLE records(id TEXT PRIMARY KEY, data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated_by TEXT NOT NULL, updated_at INTEGER NOT NULL); ' +
                    'CREATE TABLE record_history(record_id TEXT NOT NULL REFERENCES records(id), version INTEGER NOT NULL, data TEXT NOT NULL, updated_by TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(record_id, version));',
                );
              },
              create(id, data, userId) {
                tx(() => {
                  const json = JSON.stringify(data);
                  const at = now();
                  db.prepare('INSERT INTO records VALUES (?, ?, 1, ?, ?)').run(id, json, userId, at);
                  db.prepare('INSERT INTO record_history VALUES (?, 1, ?, ?, ?)').run(id, json, userId, at);
                });
              },
              get(id) {
                const r = db.prepare('SELECT version, data FROM records WHERE id = ?').get(id);
                return r ? { id, version: r.version, data: JSON.parse(r.data) } : null;
              },
              save(id, baseVersion, data, userId) {
                return tx(() => {
                  const cur = current(id);
                  if (baseVersion === cur.version) return { ok: true, merged: false, version: write(id, cur, data, userId) };
                  const snap = db.prepare('SELECT data FROM record_history WHERE record_id = ? AND version = ?').get(id, baseVersion);
                  if (!snap) throw new Error('unknown base');
                  const theirs = JSON.parse(cur.data);
                  const { merged, conflicts } = threeWayMerge(JSON.parse(snap.data), data, theirs);
                  if (conflicts.length) return { ok: false, conflicts, current: { version: cur.version, data: theirs } };
                  return { ok: true, merged: true, version: write(id, cur, merged, userId), data: merged };
                });
              },
              history(id) {
                let prev = {};
                return snapshots(id).map((h) => {
                  const changed = diff(prev, h.data);
                  prev = h.data;
                  return { version: h.version, by: h.by, at: h.at, changed };
                });
              },
              restore(id, version, userId) {
                return tx(() => {
                  const cur = current(id);
                  const snap = db.prepare('SELECT data FROM record_history WHERE record_id = ? AND version = ?').get(id, version);
                  if (!snap) throw new Error('not found');
                  return write(id, cur, JSON.parse(snap.data), userId);
                });
              },
              blame(id) {
                const last = {};
                let prev = {};
                for (const h of snapshots(id)) {
                  for (const k of diff(prev, h.data)) last[k] = h.by;
                  prev = h.data;
                }
                const out = {};
                for (const k of Object.keys(prev)) out[k] = last[k];
                return out;
              },
            };
          }
        `,
      tests: [
        t('create, merge, conflict', `${DB} assert.equal(typeof mod.createRecordStore, 'function', 'export createRecordStore'); let clock = 100; const s = mod.createRecordStore(db, { now: () => clock }); s.init(); s.create('c1', { name: 'Ana', email: 'a@old', stage: 'lead' }, 'ben'); assert.deepStrictEqual(plain(s.get('c1')), { id: 'c1', version: 1, data: { name: 'Ana', email: 'a@old', stage: 'lead' } }); assert.equal(s.get('zz'), null); clock = 110; assert.deepStrictEqual(s.save('c1', 1, { name: 'Ana', email: 'a@new', stage: 'lead' }, 'ana'), { ok: true, merged: false, version: 2 }); clock = 120; assert.deepStrictEqual(plain(s.save('c1', 1, { name: 'Ana', email: 'a@old', stage: 'won' }, 'cat')), { ok: true, merged: true, version: 3, data: { name: 'Ana', email: 'a@new', stage: 'won' } }); assert.deepStrictEqual(plain(s.save('c1', 2, { name: 'Ana', email: 'a@new', stage: 'lost' }, 'dan')), { ok: false, conflicts: ['stage'], current: { version: 3, data: { name: 'Ana', email: 'a@new', stage: 'won' } } }); assert.throws(() => s.save('c1', 42, {}, 'x'), /unknown base/); assert.throws(() => s.save('nope', 1, {}, 'x'), /not found/); ${USABLE} assert.equal(s.get('c1').version, 3);`),
        t('history, restore, blame', `${DB} let clock = 1; const s = mod.createRecordStore(db, { now: () => clock }); s.init(); s.create('c1', { name: 'Ana', email: 'a@old' }, 'ben'); clock = 2; s.save('c1', 1, { name: 'Ana', email: 'a@x', phone: '5' }, 'cat'); clock = 3; s.save('c1', 2, { name: 'Ana B', email: 'a@x', phone: '5' }, 'dan'); assert.deepStrictEqual(plain(s.history('c1')), [{ version: 1, by: 'ben', at: 1, changed: ['email', 'name'] }, { version: 2, by: 'cat', at: 2, changed: ['email', 'phone'] }, { version: 3, by: 'dan', at: 3, changed: ['name'] }]); assert.deepStrictEqual(plain(s.blame('c1')), { name: 'dan', email: 'cat', phone: 'cat' }); clock = 4; assert.equal(s.restore('c1', 1, 'eve'), 4); assert.deepStrictEqual(plain(s.get('c1').data), { name: 'Ana', email: 'a@old' }); assert.deepStrictEqual(plain(s.history('c1')).at(-1), { version: 4, by: 'eve', at: 4, changed: ['email', 'name', 'phone'] }); assert.deepStrictEqual(plain(s.blame('c1')), { name: 'eve', email: 'eve' }); assert.throws(() => s.restore('c1', 9, 'eve'), /not found/); assert.throws(() => s.create('c1', {}, 'x'), /UNIQUE|PRIMARY/); ${USABLE} assert.equal(count('record_history'), 4);`),
        t("history and blame after a merged save and a restore, per record", `${DB} let clock = 10; const s = mod.createRecordStore(db, { now: () => clock }); s.init(); s.create('p', { a: 1, b: 1 }, 'ann'); s.create('q', { z: 0 }, 'zed'); clock = 20; s.save('p', 1, { a: 2, b: 1 }, 'bob'); clock = 30; assert.deepStrictEqual(plain(s.save('p', 1, { a: 1, b: 3 }, 'cy')), { ok: true, merged: true, version: 3, data: { a: 2, b: 3 } }); assert.deepStrictEqual(plain(s.history('p')), [{ version: 1, by: 'ann', at: 10, changed: ['a', 'b'] }, { version: 2, by: 'bob', at: 20, changed: ['a'] }, { version: 3, by: 'cy', at: 30, changed: ['b'] }]); assert.deepStrictEqual(plain(s.blame('p')), { a: 'bob', b: 'cy' }); assert.deepStrictEqual(plain(s.history('q')), [{ version: 1, by: 'zed', at: 10, changed: ['z'] }]); clock = 40; assert.equal(s.restore('p', 2, 'dee'), 4); assert.deepStrictEqual(plain(s.get('p')), { id: 'p', version: 4, data: { a: 2, b: 1 } }); assert.deepStrictEqual(plain(s.blame('p')), { a: 'bob', b: 'dee' });`),
      ],
      hints: [
        'Helpers: tx(fn), current(id), write(id, cur, obj, userId) with the compare-and-set and the history insert, and diff(a, b).',
        'save() is saveWithMerge; history() and blame() are pairwise diffs over the snapshots.',
        'Read now() once per write so the record and its snapshot share a timestamp.',
      ],
      skills: ['system-design', 'consistency'],
      explanation:
        'Versioned rows, append-only snapshots and a three-way merge give a CRM most of what users expect from "collaboration" without real-time machinery: no silent lost updates, independent edits merge, true conflicts surface with context, and every change is attributable and reversible.',
    }),
    fnEx({
      slug: 'sync-offline',
      title: 'Sync an offline edit queue',
      reviewOf: ref(M, 'merge-and-history', 'records-challenge'),
      prompt: code`
        A mobile app queues edits while offline and syncs later. This runs as plain JS (no database). \`server\` is \`{ version, data, snapshots }\` where \`snapshots\` maps version numbers (as object keys) to data. \`queue\` is \`[{ baseVersion, data }]\` in the order the user made them.
        Export \`syncOffline(server, queue)\`. Process the queue in order:
        - if \`baseVersion\` equals the server's current version, apply \`data\` as is;
        - otherwise three-way merge \`(snapshots[baseVersion], data, current data)\` with the rule from this lesson; if there are conflicts, skip the edit and record \`{ index, fields }\`; an unknown base is recorded as \`{ index, fields: ['*'] }\`;
        - each applied edit creates the next version and stores its snapshot.
        Return \`{ server, applied, conflicts }\` with a **new** server object (do not mutate the input).
      `,
      fn: 'syncOffline',
      cases: [
        {
          args: [
            { version: 3, data: { email: 'a@new', stage: 'lead' }, snapshots: { 2: { email: 'a@old', stage: 'lead' }, 3: { email: 'a@new', stage: 'lead' } } },
            [{ baseVersion: 2, data: { email: 'a@old', stage: 'won' } }, { baseVersion: 2, data: { email: 'a@typo', stage: 'lead' } }],
          ],
          expect: {
            server: { version: 4, data: { email: 'a@new', stage: 'won' }, snapshots: { 2: { email: 'a@old', stage: 'lead' }, 3: { email: 'a@new', stage: 'lead' }, 4: { email: 'a@new', stage: 'won' } } },
            applied: 1,
            conflicts: [{ index: 1, fields: ['email'] }],
          },
        },
        {
          args: [{ version: 1, data: { n: 'x' }, snapshots: { 1: { n: 'x' } } }, [{ baseVersion: 1, data: { n: 'y' } }, { baseVersion: 2, data: { n: 'z' } }, { baseVersion: 7, data: { n: 'q' } }]],
          expect: { server: { version: 3, data: { n: 'z' }, snapshots: { 1: { n: 'x' }, 2: { n: 'y' }, 3: { n: 'z' } } }, applied: 2, conflicts: [{ index: 2, fields: ['*'] }] },
        },
        { args: [{ version: 1, data: { a: 1, b: 1 }, snapshots: { 1: { a: 1, b: 1 } } }, [{ baseVersion: 1, data: { a: 2, b: 1 } }, { baseVersion: 1, data: { a: 1 } }]], expect: { server: { version: 3, data: { a: 2 }, snapshots: { 1: { a: 1, b: 1 }, 2: { a: 2, b: 1 }, 3: { a: 2 } } }, applied: 2, conflicts: [] }, label: 'a stale edit that deletes a key merges cleanly' },
      ],
      starter: S('syncOffline(server, queue)'),
      solution:
        MERGE_FN +
        '\n' +
        code`
          export function syncOffline(server, queue) {
            let version = server.version;
            let data = server.data;
            const snapshots = { ...server.snapshots };
            let applied = 0;
            const conflicts = [];
            queue.forEach((edit, index) => {
              let next;
              if (edit.baseVersion === version) next = edit.data;
              else if (!Object.hasOwn(snapshots, edit.baseVersion)) {
                conflicts.push({ index, fields: ['*'] });
                return;
              } else {
                const r = threeWayMerge(snapshots[edit.baseVersion], edit.data, data);
                if (r.conflicts.length) {
                  conflicts.push({ index, fields: r.conflicts });
                  return;
                }
                next = r.merged;
              }
              version += 1;
              data = next;
              snapshots[version] = next;
              applied += 1;
            });
            return { server: { version, data, snapshots }, applied, conflicts };
          }
        `,
      hints: ['Keep local copies of version, data and snapshots; never touch the input.', 'An edit whose base is the current version applies directly.', 'Reuse threeWayMerge for stale bases.'],
      skills: ['consistency', 'immutability'],
      explanation:
        'Offline sync is the same problem as stale saves, stretched over hours: each queued edit carries its base, so the server can merge it precisely. In the second case the user\'s own edits chain naturally (the second edit was based on the version the first one created), while an edit based on a version the server never saw cannot be merged safely.',
    }),
    writtenEx({
      slug: 'design-collab-records',
      title: 'Design doc: collaborative editing for the CRM',
      format: 'project',
      difficulty: 2,
      skills: ['system-design', 'consistency'],
      prompt: code`
        The CRM's contact form currently sends the whole record on save and the server writes it (whole-record last writer wins). Sales managers report "my changes keep disappearing", especially on the 2% of accounts that whole teams work on. Product also wants a history panel with "undo my change" and offline editing in the mobile app.

        Write a one-page design: data model, the save protocol (client and server), how conflicts are detected and resolved per field type, history, blame and undo, offline sync, and how you will roll it out and measure success. This application cannot inspect or run your design; self-assess honestly against the rubric and leave unmet items unchecked.
      `,
      starter: 'Data model:\n\nSave protocol:\n\nConflict handling per field type:\n\nHistory, blame and undo:\n\nOffline sync:\n\nRollout and metrics:\n',
      solution: code`
        Data model: records(id, data JSON, version, updated_by, updated_at) and append-only record_history(record_id, version, data, updated_by, at) with PRIMARY KEY(record_id, version). Large text fields could later store diffs plus periodic snapshots.
        Save protocol: GET returns the version as an ETag. The client sends only changed fields (JSON Patch) or the full edited copy plus If-Match: <baseVersion>. The server, in one transaction: if baseVersion is current, apply; otherwise load the base snapshot and three-way merge base/mine/theirs; write with UPDATE ... WHERE version = current (compare-and-set) and insert the snapshot. Response: 200 with the new version and merged data, or 409 with conflicting fields and the current record.
        Conflict handling per field type: scalars use the three-way rule (only one side changed -> take it; both changed differently -> conflict shown side by side in the UI with "keep mine / keep theirs"); tags merge as sets; counters merge by deltas; presence-like fields (last_viewed_at) use per-field LWW with a deterministic tiebreak. Nested objects merge recursively; arrays of objects need item ids.
        History, blame and undo: the history panel diffs consecutive snapshots ("Ana changed email, stage"); blame per field from the same diffs; "undo my change" reverts only the fields that version changed, blocked if someone edited them since; restore writes a new version, never rewrites history.
        Offline sync: the app queues edits with their baseVersion; on reconnect it sends them in order; the server merges each against its base; conflicts come back for the user to resolve; edits based on unknown versions are rejected with the current record.
        Rollout and metrics: ship version checks first (409 instead of silent loss), then auto-merge, then the history panel and offline sync behind flags. Measure 409 rate, auto-merge rate, conflicts resolved per week, and support tickets about lost changes (target near zero). Keep a drift-free invariant: every records.version has a history row.
      `,
      rubric: rubric([
        ['versioned-model', 'Defines versioned records with append-only full or diff history keyed by (record, version).'],
        ['cas-protocol', 'Describes a save protocol with base versions (ETag/If-Match), a compare-and-set write and a clear conflict response.'],
        ['three-way', 'Uses a three-way merge against the base snapshot so independent field edits both survive.'],
        ['field-types', 'Chooses merge semantics per field type (scalars, sets, counters, LWW fields) with a UI for true conflicts.'],
        ['history-undo-offline', 'Covers history/blame, per-user undo that does not trample later edits, and offline queues carrying base versions.'],
        ['rollout', 'Plans an incremental rollout with concrete success metrics.'],
      ]),
      hints: ['Start from the bug: why do changes disappear today?', 'Which fields in a CRM contact would you never want to merge automatically?'],
      explanation:
        'Good collaborative-editing designs are layered: first make lost updates impossible (versions and compare-and-set), then make conflicts rare (send only changes, three-way merge, type-aware merging), then make the rest pleasant (history, blame, undo, offline). Each layer maps to an exercise in this module.',
    }),
  ],
);

export default module_(M, 'Case study: collaborative editing of records', [versions, merging]);
