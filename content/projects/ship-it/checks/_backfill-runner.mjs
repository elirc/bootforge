// Runs a release's backfill in a child process for the step 11 check, so a backfill whose loop never
// ends cannot hang the check (node:sqlite is synchronous). Not a check itself.
//   node _backfill-runner.mjs <json>   with { mode: 'backfill' | 'rollout', old, a, b }: extracted release folders.
// Prints one JSON line with the measurements; the check decides what they mean.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const { mode, old, a, b } = JSON.parse(process.argv[2]);
const load = (dir, file) => import(pathToFileURL(path.join(dir, file)).href);

const [oldNotes, aDb, aNotes, aBackfill] = await Promise.all([load(old, 'src/notes.js'), load(a, 'src/db.js'), load(a, 'src/notes.js'), load(a, 'scripts/backfill-content.js')]);
if (typeof aBackfill.backfill !== 'function') {
  console.log(JSON.stringify({ error: 'scripts/backfill-content.js must export a function named backfill(db, { batchSize, maxBatches }).' }));
  process.exit(0);
}

/** Release A's schema with `count` notes written by the old release (content still empty). */
function oldRows(count) {
  const db = new DatabaseSync(':memory:');
  aDb.migrate(db);
  for (let n = 1; n <= count; n++) oldNotes.createNote(db, { title: `Note ${n}`, body: `Body ${n}` }, 1000 + n);
  return db;
}

if (mode === 'backfill') {
  const db = oldRows(25);
  // Counts every write to content, to tell "resumed" from "started over".
  db.exec('CREATE TABLE writes (n INTEGER); CREATE TRIGGER count_writes AFTER UPDATE OF content ON notes BEGIN INSERT INTO writes VALUES (1); END;');
  const filled = () => db.prepare('SELECT COUNT(*) AS n FROM notes WHERE content IS NOT NULL').get().n;
  const writes = () => db.prepare('SELECT COUNT(*) AS n FROM writes').get().n;
  const result = {};
  aBackfill.backfill(db, { batchSize: 10, maxBatches: 2 });
  result.afterInterrupt = filled();
  aBackfill.backfill(db, { batchSize: 10 });
  result.afterResume = filled();
  result.writesAfterResume = writes();
  aBackfill.backfill(db, { batchSize: 10 });
  result.writesAfterThird = writes();
  result.mismatched = db.prepare('SELECT COUNT(*) AS n FROM notes WHERE content IS NOT body').get().n;
  console.log(JSON.stringify(result));
} else {
  const [bDb, bNotes] = await Promise.all([load(b, 'src/db.js'), load(b, 'src/notes.js')]);
  const db = oldRows(3);
  aNotes.createNote(db, { title: 'Note 4', body: 'Body 4' }, 2000);
  aBackfill.backfill(db, { batchSize: 2 });
  bDb.migrate(db);
  console.log(JSON.stringify({ notes: bNotes.listNotes(db).map((note) => [note.title, note.body]) }));
}
