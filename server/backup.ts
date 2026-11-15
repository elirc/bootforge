// Progress safety: daily snapshots of progress.db plus a portable JSON export/import.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { db, DATA_DIR, DB_PATH, SCHEMA_VERSION } from './db.ts';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');

export const BACKUP_DIR = path.join(DATA_DIR, 'backups');
export const EXPORT_APP = 'bootforge';
/** Version of the export document layout (not of the database schema). */
export const EXPORT_FORMAT_VERSION = 1;
const DAILY_KEEP = 7;
const PRE_IMPORT_KEEP = 5;
const DAILY_NAME = /^progress-(\d{8})\.db$/;
const PRE_IMPORT_NAME = /^pre-import-(\d{8})-\d{6}\.db$/;
const PRE_RESTORE_NAME = /^pre-restore-(\d{8})-\d{6}\.db$/;
const PRE_RESTORE_KEEP = 5;
const BACKUP_CHECK_MS = 60 * 60 * 1000;

type Value = string | number | null;
type Row = Record<string, Value>;
interface Column { name: string; type: string; notnull: number; dflt_value: string | null; pk: number }

export interface BackupFile { name: string; kind: 'daily' | 'pre-import' | 'pre-restore'; bytes: number; createdAt: string }
/** `inFile: false` means the export has no such table: it is left exactly as it is (incoming === current). */
export interface ImportTableSummary { table: string; current: number; incoming: number; inFile: boolean }
export interface ImportSummary { dryRun: boolean; formatVersion: number; schemaVersion: number | null; exportedAt: string | null; tables: ImportTableSummary[]; backup: string | null }

/** A request-level problem with the uploaded document; reported to the client as a 400. */
export class ImportError extends Error {
  status = 400;
}

const quote = (identifier: string) => `"${identifier.replace(/"/g, '""')}"`;
const pad = (n: number) => String(n).padStart(2, '0');
const dayStamp = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const timeStamp = (d: Date) => `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;

/** Every user-data table, read from the live schema so tables added later are covered automatically. */
export function userTables(): string[] {
  return (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as { name: string }[]).map((row) => row.name);
}

const tableColumns = (table: string) => db.prepare(`PRAGMA table_info(${quote(table)})`).all() as unknown as Column[];
const rowCount = (table: string) => (db.prepare(`SELECT COUNT(*) AS c FROM ${quote(table)}`).get() as { c: number }).c;

export function hasUserData(): boolean {
  return userTables().some((table) => rowCount(table) > 0);
}

// ---- Backups ----

/** A stamp counts only if it is a real calendar day that is not in the future; "99999999" must never hold a rotation slot. */
function validStamp(stamp: string, now = new Date()): boolean {
  const [y, m, d] = [Number(stamp.slice(0, 4)), Number(stamp.slice(4, 6)), Number(stamp.slice(6, 8))];
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d && stamp <= dayStamp(now);
}

/** True only for a complete, readable SQLite file: a zero-byte or truncated snapshot is no backup at all. */
function isUsableBackup(file: string): boolean {
  try {
    if (fs.statSync(file).size < 100) return false;
    const copy = new DatabaseSync(file, { readOnly: true });
    try { return (copy.prepare('PRAGMA quick_check').get() as { quick_check: string }).quick_check === 'ok'; } finally { copy.close(); }
  } catch {
    return false;
  }
}

function snapshot(name: string): string {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const target = path.join(BACKUP_DIR, name);
  if (fs.existsSync(target)) {
    if (isUsableBackup(target)) return target; // e.g. two imports within the same second share one snapshot
    fs.rmSync(target, { force: true });
  }
  try {
    // VACUUM INTO writes a consistent, self-contained copy (no -wal/-shm sidecars) and refuses to overwrite.
    db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
  } catch (error) {
    fs.rmSync(target, { force: true }); // never leave a partial file that looks like a backup
    throw error;
  }
  return target;
}

/** Backup files of one kind with a valid date, newest first. Anything else in the folder is ignored, never deleted. */
function datedBackups(pattern: RegExp): string[] {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR).filter((name) => { const match = pattern.exec(name); return match !== null && validStamp(match[1]); }).sort().reverse();
}

function prune(pattern: RegExp, keep: number): void {
  for (const name of datedBackups(pattern).slice(keep)) fs.rmSync(path.join(BACKUP_DIR, name), { force: true });
}

let verifiedDaily = '';
let backupTimer: ReturnType<typeof setInterval> | undefined;

function ensureDailyBackup(now: Date): string | null {
  const name = `progress-${dayStamp(now)}.db`;
  if (verifiedDaily === name && fs.existsSync(path.join(BACKUP_DIR, name))) return null;
  if (isUsableBackup(path.join(BACKUP_DIR, name))) { verifiedDaily = name; return null; }
  if (!hasUserData()) return null;
  const target = snapshot(name); // replaces a zero-byte or corrupt file left by an interrupted run
  verifiedDaily = name;
  prune(DAILY_NAME, DAILY_KEEP);
  return target;
}

/**
 * Once per day, when there is anything to lose: snapshot the database and keep the newest seven.
 * The first call (server startup) also starts an hourly re-check, so a server left running for
 * days keeps taking its daily backup. The timer is unref'd and never keeps the process alive.
 */
export function dailyBackup(now = new Date()): string | null {
  if (!backupTimer) {
    backupTimer = setInterval(() => {
      try {
        const written = ensureDailyBackup(new Date());
        if (written) console.log(`BootForge backup written: ${written}`);
      } catch (error) {
        console.error('[backup] Daily backup failed; will retry in an hour.', error);
      }
    }, BACKUP_CHECK_MS);
    backupTimer.unref();
  }
  return ensureDailyBackup(now);
}

export function listBackups(): BackupFile[] {
  return [...datedBackups(DAILY_NAME), ...datedBackups(PRE_IMPORT_NAME), ...datedBackups(PRE_RESTORE_NAME)]
    .map((name): BackupFile => {
      const stat = fs.statSync(path.join(BACKUP_DIR, name));
      return { name, kind: DAILY_NAME.test(name) ? 'daily' : PRE_IMPORT_NAME.test(name) ? 'pre-import' : 'pre-restore', bytes: stat.size, createdAt: stat.mtime.toISOString() };
    })
    .filter((backup) => backup.bytes > 0)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Older versions kept the database in ./data relative to wherever the server was started. If such a file
 * exists in the current working directory and is not the database in use, progress may be stranded there.
 */
export function legacyDbPath(): string | null {
  const legacy = path.resolve('data', 'progress.db');
  const same = process.platform === 'win32' ? legacy.toLowerCase() === DB_PATH.toLowerCase() : legacy === DB_PATH;
  return !same && fs.existsSync(legacy) ? legacy : null;
}

/** "C:\Users\name\app\data\progress.db" -> "…/data/progress.db": enough to recognise, without the OS user name. */
export const redactPath = (full: string) => `…/${full.split(/[\\/]/).filter(Boolean).slice(-2).join('/')}`;

{
  const legacy = legacyDbPath();
  if (legacy) console.warn(`[data] WARNING: another progress database exists at ${legacy} but BootForge is using ${DB_PATH}. If your progress looks missing, stop the server and copy that file over the one in use (or set BOOTFORGE_DATA to its folder).`);
}

// ---- Export / import ----

export function exportData() {
  const tables: Record<string, Row[]> = {};
  for (const table of userTables()) tables[table] = db.prepare(`SELECT * FROM ${quote(table)}`).all() as Row[];
  return {
    app: EXPORT_APP,
    formatVersion: EXPORT_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    schemaVersion: SCHEMA_VERSION,
    tables,
  };
}

const isPlainObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

type Affinity = 'integer' | 'text' | 'real' | 'any';
/** SQLite's own type-affinity rules, applied to the declared column type. */
function affinity(declared: string): Affinity {
  const type = declared.toUpperCase();
  if (type.includes('INT')) return 'integer';
  if (/CHAR|CLOB|TEXT/.test(type)) return 'text';
  if (/REAL|FLOA|DOUB/.test(type)) return 'real';
  return 'any';
}

/** Why a value cannot go in a column, or null when it can. The application reads these columns back without re-checking them. */
function valueProblem(column: Column, value: unknown, nullable: boolean): string | null {
  if (value === null) return nullable ? null : 'must not be null';
  const kind = affinity(column.type);
  if (kind === 'integer') return Number.isSafeInteger(value) ? null : 'must be a whole number';
  if (kind === 'real') return typeof value === 'number' && Number.isFinite(value) ? null : 'must be a number';
  if (kind === 'any') return typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value)) ? null : 'must be text or a number';
  if (typeof value !== 'string') return 'must be text';
  if (column.name.endsWith('_json')) { try { JSON.parse(value); } catch { return 'must contain valid JSON'; } }
  return null;
}

interface Plan { exportedAt: string | null; schemaVersion: number | null; tables: Map<string, Row[]> }

/** Checks the document against the LIVE schema; nothing from it is ever used as SQL or stored without passing here. */
function validate(doc: unknown): Plan {
  if (!isPlainObject(doc) || doc.app !== EXPORT_APP) throw new ImportError('This file is not a BootForge progress export.');
  if (doc.formatVersion !== EXPORT_FORMAT_VERSION)
    throw new ImportError(`Unsupported export format version ${JSON.stringify(doc.formatVersion) ?? 'none'}; this BootForge reads version ${EXPORT_FORMAT_VERSION}.`);
  // A NEWER schema may mean things this build cannot represent, so it is refused. An OLDER one (or a file from before
  // schema versions existed) is accepted: schema changes so far are additive, so columns the file lacks take their
  // defaults and tables it lacks are left alone.
  const schemaVersion = doc.schemaVersion ?? null;
  if (schemaVersion !== null && (!Number.isSafeInteger(schemaVersion) || (schemaVersion as number) < 0))
    throw new ImportError('The export has an invalid schema version.');
  if (schemaVersion !== null && (schemaVersion as number) > SCHEMA_VERSION)
    throw new ImportError(`This export comes from a newer BootForge (schema version ${schemaVersion}; this one is version ${SCHEMA_VERSION}). Update BootForge, then import it.`);
  if (!isPlainObject(doc.tables)) throw new ImportError('The export has no tables section.');
  const live = userTables();
  const tables = new Map<string, Row[]>();
  for (const [table, rows] of Object.entries(doc.tables)) {
    if (!live.includes(table)) throw new ImportError(`Unknown table "${table.slice(0, 80)}" in the export.`);
    if (!Array.isArray(rows)) throw new ImportError(`Table "${table}" must be a list of rows.`);
    const columns = new Map(tableColumns(table).map((column) => [column.name, column]));
    const keys = [...columns.values()].filter((column) => column.pk > 0);
    // A lone INTEGER PRIMARY KEY is the rowid: SQLite assigns it when it is left out.
    const rowidAlias = keys.length === 1 && affinity(keys[0].type) === 'integer' ? keys[0].name : null;
    const nullable = (column: Column) => column.name === rowidAlias || (column.pk === 0 && column.notnull === 0);
    const required = [...columns.values()].filter((column) => column.name !== rowidAlias && (column.pk > 0 || (column.notnull !== 0 && column.dflt_value === null)));
    rows.forEach((row, index) => {
      const where = `table "${table}", row ${index + 1}`;
      if (!isPlainObject(row)) throw new ImportError(`In ${where}: the row is not an object.`);
      for (const [name, value] of Object.entries(row)) {
        const column = columns.get(name);
        if (!column) throw new ImportError(`Unknown column "${name.slice(0, 80)}" in ${where}.`);
        const problem = valueProblem(column, value, nullable(column));
        if (problem) throw new ImportError(`In ${where}: column "${name}" ${problem}.`);
      }
      for (const column of required) if (!(column.name in row)) throw new ImportError(`In ${where}: required column "${column.name}" is missing.`);
    });
    tables.set(table, rows as Row[]);
  }
  return { exportedAt: typeof doc.exportedAt === 'string' ? doc.exportedAt : null, schemaVersion: schemaVersion as number | null, tables };
}

/** Replaces the rows of every table in the plan inside ONE transaction, then commits or (for a trial) rolls back. */
function writeTables(tables: Map<string, Row[]>, commit: boolean): void {
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const table of tables.keys()) db.exec(`DELETE FROM ${quote(table)}`);
    for (const [table, rows] of tables) {
      const statements = new Map<string, ReturnType<typeof db.prepare>>();
      rows.forEach((row, index) => {
        const columns = Object.keys(row);
        try {
          if (!columns.length) { db.exec(`INSERT INTO ${quote(table)} DEFAULT VALUES`); return; }
          const key = columns.join('\u0000');
          let insert = statements.get(key);
          if (!insert) statements.set(key, insert = db.prepare(`INSERT INTO ${quote(table)} (${columns.map(quote).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`));
          insert.run(...columns.map((column) => row[column]));
        } catch (error) {
          throw new Error(`table "${table}", row ${index + 1}: ${String((error as Error)?.message ?? error)}`);
        }
      });
    }
    db.exec(commit ? 'COMMIT' : 'ROLLBACK');
  } catch (error) {
    db.exec('ROLLBACK');
    throw new ImportError(`This file cannot be imported and nothing was changed: ${String((error as Error)?.message ?? error)}`);
  }
}

/**
 * Import semantics: every table PRESENT in the document has all its rows replaced by the document's rows
 * (an empty list empties it); a table the document does not mention is left untouched, so an export made
 * before a table existed can never silently wipe it.
 *
 * Both modes first run the complete import in a transaction and roll it back, so a dry run reports exactly
 * what the real import would do (duplicate keys and other constraint failures included). The real import
 * then snapshots the database — only once the file is known to be good, so failed attempts cannot rotate
 * good snapshots away — and repeats the write, committing it.
 */
export function importData(doc: unknown, dryRun: boolean): ImportSummary {
  const plan = validate(doc);
  const summary: ImportSummary = {
    dryRun, formatVersion: EXPORT_FORMAT_VERSION, schemaVersion: plan.schemaVersion, exportedAt: plan.exportedAt, backup: null,
    tables: userTables().map((table) => {
      const current = rowCount(table);
      const rows = plan.tables.get(table);
      return { table, current, incoming: rows ? rows.length : current, inFile: rows !== undefined };
    }),
  };
  writeTables(plan.tables, false);
  if (dryRun) return summary;

  if (hasUserData()) {
    const now = new Date();
    summary.backup = path.basename(snapshot(`pre-import-${dayStamp(now)}-${timeStamp(now)}.db`));
    prune(PRE_IMPORT_NAME, PRE_IMPORT_KEEP);
  }
  writeTables(plan.tables, true);
  return summary;
}

// ---- Restore a snapshot ----

export interface RestoreSummary { restored: string; backup: string | null; tables: { table: string; rows: number }[] }

/**
 * "Restore this backup" (F16). The live connection stays open: other modules hold it (db is a module-level
 * constant), so swapping the file under it would be unsafe on Windows and would leave stale handles. Instead
 * the snapshot is opened read-only, every table it has is checked against the LIVE schema exactly like an
 * import, and all rows are replaced in one transaction. Tables the snapshot predates are emptied, because a
 * restore means "go back to that moment". A pre-restore snapshot is taken first, so a restore can be undone.
 */
export function restoreBackup(name: string): RestoreSummary {
  if (typeof name !== 'string' || !listBackups().some((backup) => backup.name === name)) throw new ImportError('No backup with that name.');
  const file = path.join(BACKUP_DIR, name);
  if (!isUsableBackup(file)) throw new ImportError('That backup file is damaged or incomplete, so it was not restored.');
  const source = new DatabaseSync(file, { readOnly: true });
  const tables: Record<string, Row[]> = {};
  let schemaVersion: number | null = null;
  try {
    schemaVersion = (source.prepare('PRAGMA user_version').get() as { user_version: number }).user_version || null;
    const present = new Set((source.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[]).map((row) => row.name));
    for (const table of userTables()) {
      if (!present.has(table)) { tables[table] = []; continue; }
      const live = new Set(tableColumns(table).map((column) => column.name));
      tables[table] = (source.prepare(`SELECT * FROM ${quote(table)}`).all() as Row[])
        .map((row) => Object.fromEntries(Object.entries(row).filter(([column]) => live.has(column))) as Row);
    }
  } finally {
    source.close();
  }
  // Same validation as an import: nothing from the file reaches SQL unchecked.
  const plan = validate({ app: EXPORT_APP, formatVersion: EXPORT_FORMAT_VERSION, schemaVersion, exportedAt: null, tables });
  writeTables(plan.tables, false);
  let backup: string | null = null;
  if (hasUserData()) {
    const now = new Date();
    backup = path.basename(snapshot(`pre-restore-${dayStamp(now)}-${timeStamp(now)}.db`));
    prune(PRE_RESTORE_NAME, PRE_RESTORE_KEEP);
  }
  writeTables(plan.tables, true);
  return { restored: name, backup, tables: [...plan.tables].map(([table, rows]) => ({ table, rows: rows.length })) };
}
