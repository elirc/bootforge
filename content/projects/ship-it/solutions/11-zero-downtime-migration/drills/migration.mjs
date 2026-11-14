// The reference solution of step 11 as a drill (see steps/11-zero-downtime-migration.md):
// release A (v2.4.0) expands the schema and writes both columns, ships an idempotent, resumable
// backfill, and release B (v2.5.0) reads the new column and drops the old one.
export default function migration({ git, read, write }) {
  const bump = (version) => {
    const pkg = JSON.parse(read('package.json'));
    pkg.version = version;
    write('package.json', `${JSON.stringify(pkg, null, 2)}\n`);
  };
  const changelog = (entry) => write('CHANGELOG.md', read('CHANGELOG.md').replace('## [Unreleased]\n', `## [Unreleased]\n\n${entry}`));
  const commit = (message) => { git('add', '--', 'src', 'scripts', 'test', 'package.json', 'CHANGELOG.md'); git('commit', '-m', message); };

  // ---- Release A: expand. Only adds; the old release keeps working against this schema. ----
  const v1 = read('src/db.js');
  write('src/db.js', v1.replace('  )`,\n];', '  )`,\n  // Release A (expand): the new column, nullable so rows written by the old release are valid.\n  `ALTER TABLE notes ADD COLUMN content TEXT`,\n];'));
  write('src/notes.js', [
    '// The notes repository: the only module that knows the table and its columns.',
    '// Release A writes both columns and still reads `body`: instances of the old release are writing',
    '// `body` only until the rollout ends, so `body` is the column that is always right.',
    'const toNote = (row) => ({ id: row.id, title: row.title, body: row.body, createdAt: row.created_at });',
    '',
    "export function createNote(db, { title, body = '' }, now) {",
    "  const result = db.prepare('INSERT INTO notes (title, body, content, created_at) VALUES (?, ?, ?, ?)').run(title, body, body, now);",
    '  return getNote(db, Number(result.lastInsertRowid));',
    '}',
    '',
    'export function getNote(db, id) {',
    "  const row = db.prepare('SELECT id, title, body, created_at FROM notes WHERE id = ?').get(id);",
    '  return row ? toNote(row) : null;',
    '}',
    '',
    'export function listNotes(db) {',
    "  return db.prepare('SELECT id, title, body, created_at FROM notes ORDER BY id').all().map(toNote);",
    '}',
    '',
  ].join('\n'));
  write('scripts/backfill-content.js', [
    '// Copies notes.body into notes.content for the rows the old release wrote (content IS NULL).',
    '// Run it once every instance runs release A:  node scripts/backfill-content.js [--batch-size 500]',
    '//',
    '// Small batches, each in its own transaction, so it never holds a long write lock. Idempotent and',
    '// resumable: it only touches rows that still need it, so after an interruption you run it again.',
    "import path from 'node:path';",
    "import { pathToFileURL } from 'node:url';",
    "import { DatabaseSync } from 'node:sqlite';",
    '',
    'export function backfill(db, { batchSize = 500, maxBatches = Infinity } = {}) {',
    "  const step = db.prepare('UPDATE notes SET content = body WHERE id IN (SELECT id FROM notes WHERE content IS NULL ORDER BY id LIMIT ?)');",
    '  let updated = 0;',
    '  let batches = 0;',
    '  while (batches < maxBatches) {',
    "    db.exec('BEGIN IMMEDIATE');",
    '    let changes;',
    "    try { changes = Number(step.run(batchSize).changes); db.exec('COMMIT'); } catch (error) { db.exec('ROLLBACK'); throw error; }",
    '    if (changes === 0) break;',
    '    updated += changes;',
    '    batches += 1;',
    '  }',
    "  const { remaining } = db.prepare('SELECT COUNT(*) AS remaining FROM notes WHERE content IS NULL').get();",
    '  return { updated, batches, remaining };',
    '}',
    '',
    'if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {',
    "  const at = process.argv.indexOf('--batch-size');",
    "  const db = new DatabaseSync(process.env.DATABASE_FILE ?? 'notes.db');",
    '  const result = backfill(db, { batchSize: at > 0 ? Number(process.argv[at + 1]) : 500 });',
    '  console.log(JSON.stringify(result));',
    '}',
    '',
  ].join('\n'));
  bump('2.4.0');
  changelog([
    '## [2.4.0] - 2026-03-09',
    '',
    '### Changed',
    '',
    '- Expand step of renaming `notes.body` to `notes.content`: migration 2 adds the `content` column, and',
    '  new notes are written to both columns. Reads still use `body`.',
    '',
    '### Added',
    '',
    '- `scripts/backfill-content.js` copies `body` into `content` for older notes, in batches. Run it after',
    '  every instance runs 2.4.0; it can be interrupted and run again.',
    '',
    '',
  ].join('\n'));
  commit('Expand: add notes.content, write both columns, add the backfill');
  git('tag', '-a', 'v2.4.0', '-m', 'Version 2.4.0: expand step of the body -> content rename');

  // ---- Release B: contract. Deploy only after the backfill reports remaining: 0. ----
  write('src/db.js', read('src/db.js').replace('  `ALTER TABLE notes ADD COLUMN content TEXT`,\n];', '  `ALTER TABLE notes ADD COLUMN content TEXT`,\n  // Release B (contract): every row has content now, and no running instance reads body.\n  `ALTER TABLE notes DROP COLUMN body`,\n];'));
  write('src/notes.js', [
    '// The notes repository: the only module that knows the table and its columns.',
    '// The column is `content`; the API still calls the field `body`.',
    'const toNote = (row) => ({ id: row.id, title: row.title, body: row.content, createdAt: row.created_at });',
    '',
    "export function createNote(db, { title, body = '' }, now) {",
    "  const result = db.prepare('INSERT INTO notes (title, content, created_at) VALUES (?, ?, ?)').run(title, body, now);",
    '  return getNote(db, Number(result.lastInsertRowid));',
    '}',
    '',
    'export function getNote(db, id) {',
    "  const row = db.prepare('SELECT id, title, content, created_at FROM notes WHERE id = ?').get(id);",
    '  return row ? toNote(row) : null;',
    '}',
    '',
    'export function listNotes(db) {',
    "  return db.prepare('SELECT id, title, content, created_at FROM notes ORDER BY id').all().map(toNote);",
    '}',
    '',
  ].join('\n'));
  bump('2.5.0');
  changelog([
    '## [2.5.0] - 2026-03-16',
    '',
    '### Changed',
    '',
    '- Contract step of the rename: notes are read from and written to `notes.content` only, and',
    '  migration 3 drops the old `body` column. Requires the 2.4.0 backfill to have finished.',
    '',
    '',
  ].join('\n'));
  commit('Contract: read notes.content and drop notes.body');
  git('tag', '-a', 'v2.5.0', '-m', 'Version 2.5.0: contract step of the body -> content rename');
}
