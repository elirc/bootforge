// The git scenario repositories of the ship-it project. Not a check itself.
//
// Each scenario is a small repository built by real git commands with a fixed author and fixed
// dates (GIT_AUTHOR_DATE / GIT_COMMITTER_DATE), so every seed of a scenario has the same commit
// hashes on every machine. The checks seed a fresh reference copy to learn the expected hashes.
//
// Git runs with an empty global config and no system config (GIT_CONFIG_GLOBAL, GIT_CONFIG_NOSYSTEM),
// so the learner's own settings (autocrlf, signing, hooks, default branch) cannot change a seed, and
// nothing here ever writes to the learner's global git config. Each scenario repo gets a few
// repo-local settings (LOCAL_CONFIG) so that working in it by hand behaves the same way.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export const SCENARIOS = ['hygiene', 'conflict', 'fixup', 'rescue', 'bisect', 'release', 'migration'];

const AUTHOR = { name: 'Robin Reviewer', email: 'robin@example.com' };
const BASE_TIME = Date.UTC(2026, 2, 2, 9, 0, 0);

/** Settings written into every scenario repo's own .git/config. */
export const LOCAL_CONFIG = {
  'user.name': 'You',
  'user.email': 'you@example.com',
  'core.autocrlf': 'false',
  'core.eol': 'lf',
  'core.hooksPath': '.git/no-hooks',
  'commit.gpgsign': 'false',
  'tag.gpgsign': 'false',
  'merge.conflictStyle': 'merge',
  'advice.detachedHead': 'false',
};

let emptyConfig = null;
function emptyConfigFile() {
  if (!emptyConfig) {
    const root = path.resolve(process.env.BOOTFORGE_SCRATCH || os.tmpdir());
    fs.mkdirSync(root, { recursive: true });
    emptyConfig = path.join(root, 'bootforge-ship-it-empty.gitconfig');
    if (!fs.existsSync(emptyConfig)) fs.writeFileSync(emptyConfig, '');
  }
  return emptyConfig;
}

/** The environment every git call made by a check or a seed runs with. */
export function gitEnv(extra = {}) {
  const env = {
    ...process.env,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: emptyConfigFile(),
    GIT_TERMINAL_PROMPT: '0',
    GIT_PAGER: 'cat',
    GIT_EDITOR: 'true',
    ...extra,
  };
  for (const name of ['NODE_TEST_CONTEXT', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_CEILING_DIRECTORIES']) {
    if (!(name in extra)) delete env[name];
  }
  return env;
}

/** Runs git in `cwd`. Throws with git's own message on failure unless allowFail is set. */
export function runGit(cwd, args, { env = {}, allowFail = false, input } = {}) {
  // Never let git walk up from `cwd` into a repository above it (a home folder can be a repository):
  // if `cwd` is not a repository itself, git fails instead of acting on that outer one.
  const ceiling = { GIT_CEILING_DIRECTORIES: path.dirname(path.resolve(cwd)), ...env };
  const result = spawnSync('git', args, { cwd, env: gitEnv(ceiling), encoding: 'utf8', input, windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  if (result.error) {
    throw new Error(result.error.code === 'ENOENT' ? 'git was not found on PATH. Install Git (git --version must work) and run the check again.' : `git could not run: ${result.error.message}`);
  }
  const out = { code: result.status, stdout: (result.stdout ?? '').replace(/\r\n/g, '\n'), stderr: (result.stderr ?? '').replace(/\r\n/g, '\n') };
  if (out.code !== 0 && !allowFail) throw new Error(`git ${args.join(' ')} failed (exit ${out.code}): ${(out.stderr || out.stdout).trim()}`);
  return out;
}

/**
 * Records commits, branches and tags as a `git fast-import` stream, so a whole scenario history is
 * written by one git process (spawning git is slow on Windows). Dates advance 41 minutes per commit.
 *   commit(message, files)  files maps a path to its new text, or to null to delete it
 *   branch(name)            creates a branch at the current commit and switches to it
 *   switchTo(name)          switches to an existing branch
 *   tag(name, message)      an annotated tag at the current commit
 *   lose(n)                 `git reset --hard HEAD~n` on the current branch, reflog included
 *   write(files)            uncommitted changes in the working tree, applied after checkout
 */
function builder() {
  let tick = 0;
  let mark = 0;
  let current = 'main';
  const stream = [];
  const tips = new Map(); // branch -> mark
  const parents = new Map(); // mark -> parent mark
  const subjects = new Map(); // mark -> subject
  const headLog = []; // { from, to, message } for the reflog of HEAD and of main
  const pending = {}; // working tree changes
  const named = {}; // label -> mark
  // `data <bytes>` then the bytes; the line break that join('\n') adds after them is optional in the format.
  const data = (text) => `data ${Buffer.byteLength(text)}\n${text}`;
  const ident = () => `${AUTHOR.name} <${AUTHOR.email}> ${Math.floor(BASE_TIME / 1000) + tick * 41 * 60} +0000`;

  const api = {
    commit(message, files = {}, label) {
      tick++;
      const parent = tips.get(current) ?? null;
      const id = ++mark;
      stream.push(`commit refs/heads/${current}`, `mark :${id}`, `author ${ident()}`, `committer ${ident()}`, data(`${message}\n`));
      if (parent) stream.push(`from :${parent}`);
      for (const [name, text] of Object.entries(files)) stream.push(text === null ? `D ${name}` : `M 100644 inline ${name}\n${data(text)}`);
      stream.push('');
      tips.set(current, id);
      parents.set(id, parent);
      subjects.set(id, message.split('\n')[0]);
      if (current === 'main') headLog.push({ from: parent, to: id, message: `commit${parent ? '' : ' (initial)'}: ${message.split('\n')[0]}` });
      if (label) named[label] = id;
      return id;
    },
    branch(name) { tips.set(name, tips.get(current)); current = name; },
    switchTo(name) { current = name; },
    tag(name, message) {
      tick++;
      stream.push(`tag ${name}`, `from :${tips.get(current)}`, `tagger ${ident()}`, data(`${message}\n`));
    },
    lose(count) {
      let target = tips.get(current);
      for (let i = 0; i < count; i++) target = parents.get(target);
      headLog.push({ from: tips.get(current), to: target, message: `reset: moving to HEAD~${count}` });
      tips.set(current, target);
      // fast-import sets each ref to the last commit made on it; this makes the reset stick.
      stream.push(`reset refs/heads/${current}`, `from :${target}`, '');
    },
    write(files) { Object.assign(pending, files); },
  };
  return { api, stream, tips, headLog, pending, named, current: () => current };
}

/** Plays a recorded builder into the repository at `dir`. Returns the commit hash of every label and branch. */
function materialize(dir, recorded) {
  const marksFile = path.join(dir, '.git', 'bootforge-marks');
  runGit(dir, ['fast-import', '--quiet', '--force', `--export-marks=${marksFile}`], { input: `${recorded.stream.join('\n')}\n` });
  const marks = new Map(fs.readFileSync(marksFile, 'utf8').trim().split('\n').map((line) => { const [m, sha] = line.split(' '); return [Number(m.slice(1)), sha]; }));
  fs.rmSync(marksFile, { force: true });
  const sha = (m) => (m ? marks.get(m) : '0'.repeat(40));
  // The reflog the commits would have left behind if they had been made by hand.
  if (recorded.headLog.length) {
    const lines = recorded.headLog.map((entry, index) => `${sha(entry.from)} ${sha(entry.to)} ${AUTHOR.name} <${AUTHOR.email}> ${Math.floor(BASE_TIME / 1000) + (index + 1) * 41 * 60} +0000\t${entry.message}\n`).join('');
    for (const log of ['HEAD', path.join('refs', 'heads', 'main')]) {
      fs.mkdirSync(path.dirname(path.join(dir, '.git', 'logs', log)), { recursive: true });
      fs.writeFileSync(path.join(dir, '.git', 'logs', log), lines);
    }
  }
  fs.writeFileSync(path.join(dir, '.git', 'HEAD'), `ref: refs/heads/${recorded.current()}\n`);
  runGit(dir, ['read-tree', '-u', '--reset', 'HEAD']);
  for (const [name, text] of Object.entries(recorded.pending)) {
    const target = path.join(dir, name);
    if (text === null) { fs.rmSync(target, { force: true }); continue; }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
  }
  const refs = {};
  for (const [branch, m] of recorded.tips) refs[branch] = sha(m);
  for (const [label, m] of Object.entries(recorded.named)) refs[label] = sha(m);
  return refs;
}

const PACKAGE = (name, extra = {}) => `${JSON.stringify({ name, private: true, type: 'module', ...extra, scripts: { test: 'node --test "test/**/*.test.js"' } }, null, 2)}\n`;
const TEST_HEAD = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n";

// ---- hygiene: a messy working tree to turn into focused commits ----

function hygiene({ commit, write }) {
  commit('Add cart line totals', {
    'package.json': PACKAGE('cart'),
    'README.md': '# Cart\n\nCalculates order totals. Prices are integer cents and discounts are whole percents.\n\nRun the tests with `npm test`. Customers never recieve a total with fractional cents.\n',
    'src/cart.js': 'export function lineTotal(line) {\n  return line.unitCents * line.qty;\n}\n',
    'test/cart.test.js': `${TEST_HEAD}import { lineTotal } from '../src/cart.js';\n\ntest('a line costs unit price times quantity', () => {\n  assert.equal(lineTotal({ unitCents: 250, qty: 3 }), 750);\n});\n`,
  });
  commit('Add order totals with a percent discount', {
    'src/cart.js': 'export function lineTotal(line) {\n  return line.unitCents * line.qty;\n}\n\nexport function orderTotal(lines, discountPercent = 0) {\n  const subtotal = lines.reduce((sum, line) => sum + lineTotal(line), 0);\n  return subtotal - (subtotal * discountPercent) / 100;\n}\n',
    'test/cart.test.js': `${TEST_HEAD}import { lineTotal, orderTotal } from '../src/cart.js';\n\ntest('a line costs unit price times quantity', () => {\n  assert.equal(lineTotal({ unitCents: 250, qty: 3 }), 750);\n});\n\ntest('an order adds up its lines and takes the discount off', () => {\n  assert.equal(orderTotal([{ unitCents: 500, qty: 2 }, { unitCents: 250, qty: 4 }], 10), 1800);\n});\n`,
  });
  // The uncommitted work the learner finds: a real fix with its test, a stray debug line, a README
  // typo fix, a secrets file and a log file.
  write({
    'src/cart.js': "export function lineTotal(line) {\n  return line.unitCents * line.qty;\n}\n\nexport function orderTotal(lines, discountPercent = 0) {\n  console.log('DEBUG orderTotal', lines);\n  const subtotal = lines.reduce((sum, line) => sum + lineTotal(line), 0);\n  // A discount is rounded to whole cents, so the total is always a whole number of cents.\n  return subtotal - Math.round((subtotal * discountPercent) / 100);\n}\n",
    'test/cart.test.js': `${TEST_HEAD}import { lineTotal, orderTotal } from '../src/cart.js';\n\ntest('a line costs unit price times quantity', () => {\n  assert.equal(lineTotal({ unitCents: 250, qty: 3 }), 750);\n});\n\ntest('an order adds up its lines and takes the discount off', () => {\n  assert.equal(orderTotal([{ unitCents: 500, qty: 2 }, { unitCents: 250, qty: 4 }], 10), 1800);\n});\n\ntest('a discount never leaves fractional cents', () => {\n  assert.equal(orderTotal([{ unitCents: 999, qty: 1 }], 15), 849);\n});\n`,
    'README.md': '# Cart\n\nCalculates order totals. Prices are integer cents and discounts are whole percents.\n\nRun the tests with `npm test`. Customers never receive a total with fractional cents.\n',
    '.env': 'PAYMENT_API_KEY=sk_test_4eC39HqLyjWDarjtT1zdp7dc\n',
    'debug.log': 'orderTotal called with 2 lines\norderTotal called with 1 line\n',
  });
}

// ---- conflict: two branches change the same line ----

function conflict({ commit, branch, switchTo }) {
  commit('Add line totals', {
    'package.json': PACKAGE('pricing'),
    'src/price.js': '// Prices are in cents. A unit price may have a fraction of a cent (bulk parts are priced per 1000).\nexport function lineTotal(item) {\n  return item.unitPrice * item.qty;\n}\n',
    'test/price.test.js': `${TEST_HEAD}import { lineTotal } from '../src/price.js';\n\ntest('a line is unit price times quantity', () => {\n  assert.equal(lineTotal({ unitPrice: 250, qty: 2 }), 500);\n});\n`,
  });
  branch('feature/bulk-discount');
  commit('Give 10% off lines of 10 or more units', {
    'src/price.js': '// Prices are in cents. A unit price may have a fraction of a cent (bulk parts are priced per 1000).\nexport function lineTotal(item) {\n  const rate = item.qty >= 10 ? 0.9 : 1;\n  return item.unitPrice * item.qty * rate;\n}\n',
    'test/bulk.test.js': `${TEST_HEAD}import { lineTotal } from '../src/price.js';\n\ntest('10 or more units get 10% off', () => {\n  assert.equal(lineTotal({ unitPrice: 200, qty: 10 }), 1800);\n});\n\ntest('9 units pay full price', () => {\n  assert.equal(lineTotal({ unitPrice: 100, qty: 9 }), 900);\n});\n`,
  });
  switchTo('main');
  commit('Round line totals to whole cents', {
    'src/price.js': '// Prices are in cents. A unit price may have a fraction of a cent (bulk parts are priced per 1000).\nexport function lineTotal(item) {\n  return Math.round(item.unitPrice * item.qty);\n}\n',
    'test/rounding.test.js': `${TEST_HEAD}import { lineTotal } from '../src/price.js';\n\ntest('a line total is rounded to whole cents', () => {\n  assert.equal(lineTotal({ unitPrice: 33.3, qty: 3 }), 100);\n});\n`,
  });
}

// ---- fixup: rebase a branch onto main and fold a typo fix into the commit it fixes ----

const NOTES_V1 = 'export function createNotes() {\n  const notes = [];\n  return {\n    add(title) {\n      const note = { id: notes.length + 1, title };\n      notes.push(note);\n      return note;\n    },\n    list: () => [...notes],\n  };\n}\n';

function fixup({ commit, branch, switchTo }) {
  commit('Create the notes module', {
    'package.json': PACKAGE('notes'),
    'src/notes.js': NOTES_V1,
    'test/notes.test.js': `${TEST_HEAD}import { createNotes } from '../src/notes.js';\n\ntest('notes are listed in the order they were added', () => {\n  const notes = createNotes();\n  notes.add('a');\n  notes.add('b');\n  assert.deepEqual(notes.list().map((note) => note.title), ['a', 'b']);\n});\n`,
  });
  branch('feature/search');
  commit('Add search to notes', {
    'src/search.js': "export function search(notes, query) {\n  const wanted = query.trim().toLowerCase();\n  if (!wanted) throw new Error('Type something to serach for.');\n  return notes.filter((note) => note.title.toLowerCase().includes(wanted));\n}\n",
  });
  commit('Add search tests', {
    'test/search.test.js': `${TEST_HEAD}import { search } from '../src/search.js';\n\nconst notes = [{ id: 1, title: 'Buy milk' }, { id: 2, title: 'Call Sam' }];\n\ntest('search matches part of a title, ignoring case', () => {\n  assert.deepEqual(search(notes, 'MILK').map((note) => note.id), [1]);\n});\n\ntest('an empty query is an error that says what to do', () => {\n  assert.throws(() => search(notes, '  '), /Type something to search for/);\n});\n`,
  });
  commit('fix typo', {
    'src/search.js': "export function search(notes, query) {\n  const wanted = query.trim().toLowerCase();\n  if (!wanted) throw new Error('Type something to search for.');\n  return notes.filter((note) => note.title.toLowerCase().includes(wanted));\n}\n",
  });
  switchTo('main');
  commit('Count notes', {
    'src/notes.js': NOTES_V1.replace('    list: () => [...notes],\n', '    list: () => [...notes],\n    count: () => notes.length,\n'),
  });
}

// ---- rescue: work lost by a hard reset, still in the reflog ----

function rescue({ commit, lose }) {
  commit('Create the notes service', {
    'package.json': PACKAGE('notes'),
    'README.md': '# Notes\n\nA tiny notes service.\n',
    'src/notes.js': NOTES_V1,
  });
  commit('Add CSV export', {
    'src/export.js': "const cell = (value) => (/[\",\\n]/.test(value) ? `\"${value.replaceAll('\"', '\"\"')}\"` : value);\n\nexport function toCsv(notes) {\n  return ['id,title', ...notes.map((note) => `${note.id},${cell(note.title)}`)].join('\\n');\n}\n",
  });
  commit('Test the CSV export', {
    'test/export.test.js': `${TEST_HEAD}import { toCsv } from '../src/export.js';\n\ntest('titles with commas or quotes are quoted', () => {\n  assert.equal(toCsv([{ id: 1, title: 'Milk, eggs' }, { id: 2, title: 'Say "hi"' }]), 'id,title\\n1,"Milk, eggs"\\n2,"Say ""hi"""');\n});\n`,
  }, 'lost');
  lose(2);
  commit('Explain how to run the service', {
    'README.md': '# Notes\n\nA tiny notes service.\n\nRun the tests with `npm test`.\n',
  });
}

// ---- bisect: twenty commits, one of them broke the money helpers ----

const MONEY_GOOD = "export function toCents(amount) {\n  return Math.round(amount * 100);\n}\n\nexport function formatCents(cents) {\n  const sign = cents < 0 ? '-' : '';\n  const abs = Math.abs(cents);\n  return `${sign}$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;\n}\n\n// Splits a total into `parts` whole-cent amounts that add up to the total exactly.\nexport function splitCents(total, parts) {\n  const base = Math.floor(total / parts);\n  const rest = total - base * parts;\n  return Array.from({ length: parts }, (_, i) => base + (i < rest ? 1 : 0));\n}\n";
const MONEY_BAD = "export function toCents(amount) {\n  return Math.round(amount * 100);\n}\n\nexport function formatCents(cents) {\n  const sign = cents < 0 ? '-' : '';\n  const abs = Math.abs(cents);\n  return `${sign}$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;\n}\n\n// Splits a total into `parts` whole-cent amounts that add up to the total exactly.\nexport function splitCents(total, parts) {\n  return Array(parts).fill(Math.round(total / parts));\n}\n";

export const BISECT_CULPRIT_SUBJECT = 'Simplify the split helper';

function bisect({ commit }) {
  commit('Create the money helpers', {
    'package.json': PACKAGE('ledger'),
    'README.md': '# Ledger helpers\n',
    'src/money.js': MONEY_GOOD,
    'src/labels.js': 'export const LABELS = {};\n',
    'test/money.test.js': `${TEST_HEAD}import { formatCents, splitCents, toCents } from '../src/money.js';\n\ntest('toCents turns an amount into whole cents', () => {\n  assert.equal(toCents(19.99), 1999);\n});\n\ntest('formatCents shows dollars and two digits of cents', () => {\n  assert.equal(formatCents(-5), '-$0.05');\n  assert.equal(formatCents(123456), '$1234.56');\n});\n\ntest('splitCents never loses or invents a cent', () => {\n  assert.deepEqual(splitCents(100, 3), [34, 33, 33]);\n  assert.equal(splitCents(1001, 7).reduce((a, b) => a + b, 0), 1001);\n});\n`,
  }, 'good');
  const labels = ['draft', 'sent', 'paid', 'overdue', 'void', 'refunded', 'disputed', 'partial', 'scheduled', 'failed', 'pending', 'archived', 'written-off', 'credited', 'merged', 'reissued', 'held', 'exported'];
  const seen = {};
  labels.forEach((label, index) => {
    seen[label] = label.replace(/(^|-)(\w)/g, (_, dash, letter) => `${dash ? ' ' : ''}${letter.toUpperCase()}`);
    const files = { 'src/labels.js': `export const LABELS = ${JSON.stringify(seen, null, 2)};\n` };
    if (index % 4 === 1) files['README.md'] = `# Ledger helpers\n\nInvoice states: ${Object.keys(seen).join(', ')}.\n`;
    commit(`Add the "${label}" invoice label`, files);
    if (index === 11) commit(BISECT_CULPRIT_SUBJECT, { 'src/money.js': MONEY_BAD }, 'culprit');
  });
}

// ---- release: the service's history since v1.1.0 ----

const CHANGELOG_110 = '# Changelog\n\nAll notable changes to this project are documented in this file.\nThe format follows Keep a Changelog, and the project uses Semantic Versioning.\n\n## [Unreleased]\n\n## [1.1.0] - 2026-02-10\n\n### Added\n\n- Archive a note with `POST /notes/:id/archive`; archived notes are hidden from the list.\n\n## [1.0.0] - 2026-01-12\n\n### Added\n\n- Create, list and read notes.\n';
const NOTES_SERVICE = (version) => `${JSON.stringify({ name: 'pinboard', version, private: true, type: 'module', scripts: { test: 'node --test "test/**/*.test.js"' } }, null, 2)}\n`;

function release({ commit, tag }) {
  commit('Create the pinboard service', {
    'package.json': NOTES_SERVICE('1.0.0'),
    'CHANGELOG.md': '# Changelog\n\nAll notable changes to this project are documented in this file.\nThe format follows Keep a Changelog, and the project uses Semantic Versioning.\n\n## [Unreleased]\n\n## [1.0.0] - 2026-01-12\n\n### Added\n\n- Create, list and read notes.\n',
    'src/notes.js': NOTES_V1,
  });
  tag('v1.0.0', 'Version 1.0.0');
  commit('Archive notes', { 'src/archive.js': 'export const archive = (note) => ({ ...note, archived: true });\n' });
  commit('Release v1.1.0', { 'package.json': NOTES_SERVICE('1.1.0'), 'CHANGELOG.md': CHANGELOG_110 });
  tag('v1.1.0', 'Version 1.1.0');
  commit('Add tags to notes and a tag filter to the list', { 'src/tags.js': "export const withTag = (notes, tag) => notes.filter((note) => (note.tags ?? []).includes(tag));\n" });
  commit('Trim whitespace around note titles', { 'src/notes.js': NOTES_V1.replace('{ id: notes.length + 1, title }', '{ id: notes.length + 1, title: title.trim() }') });
  commit('Answer 404 for a note that does not exist', { 'src/errors.js': "export const notFound = (id) => ({ status: 404, error: { code: 'not_found', message: `There is no note ${id}.` } });\n" });
  commit('Tidy the test helpers', { 'test/helpers.js': 'export const titles = (notes) => notes.map((note) => note.title);\n' });
}

// ---- migration: rename notes.body to notes.content without downtime (expand, backfill, contract) ----

/** The schema runner every release of the notes store shares; only the `migrations` list changes. */
const MIGRATE_RUNNER = [
  '',
  '/** Brings the database up to the newest schema. Safe to call on every start. */',
  'export function migrate(db) {',
  "  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY)');",
  "  const { applied } = db.prepare('SELECT COALESCE(MAX(version), 0) AS applied FROM schema_migrations').get();",
  '  for (let version = applied + 1; version <= migrations.length; version++) {',
  "    db.exec('BEGIN');",
  '    try {',
  '      db.exec(migrations[version - 1]);',
  "      db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(version);",
  "      db.exec('COMMIT');",
  '    } catch (error) {',
  "      db.exec('ROLLBACK');",
  '      throw error;',
  '    }',
  '  }',
  '}',
  '',
].join('\n');

export const MIGRATION_V1 = [
  '`CREATE TABLE notes (',
  '    id INTEGER PRIMARY KEY AUTOINCREMENT,',
  '    title TEXT NOT NULL,',
  "    body TEXT NOT NULL DEFAULT '',",
  '    created_at INTEGER NOT NULL',
  '  )`',
].join('\n');

const NOTES_DB = [
  '// Each migration runs once, in order, and is recorded in schema_migrations. Never edit or remove a',
  '// migration that has run anywhere: production has run every one of them. Add new ones at the end.',
  'export const migrations = [',
  `  ${MIGRATION_V1},`,
  '];',
  MIGRATE_RUNNER,
].join('\n');

const NOTES_REPO = [
  '// The notes repository: the only module that knows the table and its columns.',
  'const toNote = (row) => ({ id: row.id, title: row.title, body: row.body, createdAt: row.created_at });',
  '',
  "export function createNote(db, { title, body = '' }, now) {",
  "  const result = db.prepare('INSERT INTO notes (title, body, created_at) VALUES (?, ?, ?)').run(title, body, now);",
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
].join('\n');

const NOTES_TEST_HELPERS = [
  "import path from 'node:path';",
  "import { pathToFileURL } from 'node:url';",
  "import { DatabaseSync } from 'node:sqlite';",
  '',
  '// A fresh in-memory database with the schema. CI sets MIGRATE_WITH to the src/db.js of the NEXT',
  '// release, so these tests prove that this release keeps working once the next release has migrated',
  '// the database: during a rolling deploy both run against the same database for a while.',
  'export async function openDb() {',
  '  const schema = process.env.MIGRATE_WITH',
  '    ? await import(pathToFileURL(path.resolve(process.env.MIGRATE_WITH)).href)',
  "    : await import('../src/db.js');",
  "  const db = new DatabaseSync(':memory:');",
  '  schema.migrate(db);',
  '  return db;',
  '}',
  '',
].join('\n');

const NOTES_TESTS = `${TEST_HEAD}import { openDb } from './helpers.js';\nimport { createNote, getNote, listNotes } from '../src/notes.js';\n\ntest('a note is stored and read back with its body', async () => {\n  const db = await openDb();\n  const note = createNote(db, { title: 'Groceries', body: 'Milk, eggs' }, 1000);\n  assert.deepEqual(getNote(db, note.id), { id: note.id, title: 'Groceries', body: 'Milk, eggs', createdAt: 1000 });\n});\n\ntest('the body defaults to an empty string', async () => {\n  const db = await openDb();\n  assert.equal(createNote(db, { title: 'Empty' }, 1000).body, '');\n});\n\ntest('notes are listed oldest first', async () => {\n  const db = await openDb();\n  createNote(db, { title: 'First', body: 'a' }, 1000);\n  createNote(db, { title: 'Second', body: 'b' }, 2000);\n  assert.deepEqual(listNotes(db).map((note) => [note.title, note.body]), [['First', 'a'], ['Second', 'b']]);\n});\n`;

const CHANGELOG_230 = '# Changelog\n\nAll notable changes to this project are documented in this file.\nThe format follows Keep a Changelog, and the project uses Semantic Versioning.\n\n## [Unreleased]\n\n## [2.3.0] - 2026-03-02\n\n### Added\n\n- List notes oldest first.\n\n## [2.2.0] - 2026-02-16\n\n### Added\n\n- A note can have a body.\n';

const MIGRATION_README = '# Pinboard notes store\n\nThe storage layer of pinboard: a `node:sqlite` database, its migrations (`src/db.js`) and the notes\nrepository (`src/notes.js`). Run the tests with `npm test`.\n\n## Planned: rename `notes.body` to `notes.content`\n\nThe column is called `body`, which every new teammate confuses with the HTTP request body. It\nshould be `content`. The API keeps calling the field `body`; only the storage changes.\n\nProduction runs three instances and deploys roll one instance at a time, so for a few minutes the\nold release and the new one run side by side against the same database. A migration that renames\nthe column breaks the old instances the moment it runs.\n';

const MIGRATION_PACKAGE = (version) => `${JSON.stringify({ name: 'pinboard-store', version, private: true, type: 'module', scripts: { test: 'node --test "test/**/*.test.js"' } }, null, 2)}\n`;

function migration({ commit, tag }) {
  commit('Create the notes store', {
    'package.json': MIGRATION_PACKAGE('2.2.0'),
    'README.md': MIGRATION_README,
    'src/db.js': NOTES_DB,
    'src/notes.js': NOTES_REPO,
    'test/helpers.js': NOTES_TEST_HELPERS,
    'test/notes.test.js': NOTES_TESTS,
  });
  commit('Release v2.3.0', { 'package.json': MIGRATION_PACKAGE('2.3.0'), 'CHANGELOG.md': CHANGELOG_230 });
  tag('v2.3.0', 'Version 2.3.0');
}

const BUILDERS = { hygiene, conflict, fixup, rescue, bisect, release, migration };

/**
 * Creates scenario `name` as a new git repository in `dir` (which must not exist or be empty).
 * The result is the same, hash for hash, every time. Returns { <branch or label>: <commit hash> }.
 */
export function seedScenario(name, dir) {
  const build = BUILDERS[name];
  if (!build) throw new Error(`There is no scenario named "${name}". Scenarios: ${SCENARIOS.join(', ')}.`);
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) throw new Error(`${dir} already exists and is not empty.`);
  fs.mkdirSync(dir, { recursive: true });
  runGit(dir, ['init', '--quiet', '--initial-branch=main']);
  // The same as `git config --local` for each setting, without one git process per line.
  const sections = {};
  for (const [key, value] of Object.entries(LOCAL_CONFIG)) {
    const [section, name] = key.split('.');
    (sections[section] ??= []).push(`\t${name} = ${value}`);
  }
  fs.appendFileSync(path.join(dir, '.git', 'config'), Object.entries(sections).map(([section, lines]) => `[${section}]\n${lines.join('\n')}\n`).join(''));
  const recorded = builder();
  build(recorded.api);
  return materialize(dir, recorded);
}
