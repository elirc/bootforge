import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// Scratch data and content OUTSIDE the project, so the real data/ directory is never touched.
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-safety-test-'));
const dataDir = path.join(scratch, 'data');
const build = path.join(scratch, 'content');
fs.mkdirSync(build);
const prediction = {
  id: 'safe/core/first/prediction', type: 'output', title: 'prediction', prompt: 'Predict the output of this small program.',
  difficulty: 1, xp: 10, hints: ['Add the numbers.'], explanation: 'Two plus two is four.', code: 'console.log(2 + 2);', expected: '4',
};
const second = { ...prediction, id: 'safe/core/first/second', title: 'second', code: 'console.log(3 + 3);', expected: '6' };
fs.writeFileSync(path.join(build, 'safe.json'), JSON.stringify({
  id: 'safe', order: 1, title: 'Safety Course', description: 'A test fixture', modules: [{ id: 'core', title: 'Core', lessons: [
    { id: 'first', title: 'First lesson', explanation: 'Learn about backups.', exercises: [prediction, second] },
  ] }],
}));

let port;
let base;
let server;
let logs = '';

async function freePort() {
  for (let candidate = 8111; candidate <= 8119; candidate++) {
    const free = await new Promise((resolve) => {
      const probe = net.createServer();
      probe.once('error', () => resolve(false));
      probe.listen(candidate, '127.0.0.1', () => probe.close(() => resolve(true)));
    });
    if (free) return candidate;
  }
  throw new Error('No free port in 8111-8119');
}

async function start(extraEnv = {}, cwd = undefined) {
  logs = '';
  const env = { ...process.env, PORT: String(port), BOOTFORGE_DATA: dataDir, BOOTFORGE_CONTENT: build, ...extraEnv };
  for (const key of ['BOOTFORGE_HOST', 'BOOTFORGE_ALLOWED_HOSTS', 'BOOTFORGE_ALLOWED_ORIGINS']) if (!(key in extraEnv)) delete env[key];
  // `node --import tsx` (not the tsx CLI) so kill() reaches the real server on Windows; see tools/smoke.mjs.
  // Absolute loader and entry paths so the server can also be started from a different working directory.
  const loader = pathToFileURL(path.resolve('node_modules/tsx/dist/loader.mjs')).href;
  server = spawn(process.execPath, ['--import', loader, path.resolve('server/index.ts')], { env, cwd, stdio: 'pipe' });
  server.stdout.on('data', (chunk) => { logs += String(chunk); });
  server.stderr.on('data', (chunk) => { logs += String(chunk); });
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    try { if ((await fetch(`${base}/api/health`)).ok) return; } catch {}
    if (server.exitCode !== null) throw new Error(`Server exited with code ${server.exitCode}: ${logs}`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Server did not start within 90s: ${logs}`);
}

async function stop() {
  if (server && server.exitCode === null) await new Promise((resolve) => { server.once('exit', resolve); server.kill(); });
}

/** Raw request to the loopback listener with full control over Host and Origin (fetch manages those itself). */
function raw(route, { method = 'GET', host = `127.0.0.1:${port}`, origin, body, connectTo = '127.0.0.1' } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const headers = { Host: host };
    if (origin !== undefined) headers.Origin = origin;
    if (payload !== undefined) { headers['Content-Type'] = 'application/json'; headers['Content-Length'] = Buffer.byteLength(payload); }
    const req = http.request({ host: connectTo, port, path: route, method, headers, timeout: 30000 }, (res) => {
      let text = '';
      res.on('data', (chunk) => { text += chunk; });
      res.on('end', () => { let json = null; try { json = JSON.parse(text); } catch {} resolve({ status: res.statusCode, json, text }); });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.end(payload);
  });
}

const post = (route, body) => fetch(`${base}${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const getJson = async (route) => (await fetch(`${base}${route}`)).json();
const lanAddress = () => Object.values(os.networkInterfaces()).flat().find((entry) => entry && !entry.internal && entry.family === 'IPv4')?.address;

beforeAll(async () => {
  port = await freePort();
  base = `http://127.0.0.1:${port}`;
  await start();
}, 120000);

afterAll(async () => {
  await stop();
  // Windows needs a beat to release the database file.
  await new Promise((resolve) => setTimeout(resolve, 300));
  fs.rmSync(scratch, { recursive: true, force: true });
});

describe('network exposure', () => {
  it('binds to loopback by default and reports the address and database path at boot', async () => {
    expect(logs).toContain(`listening on http://127.0.0.1:${port}`);
    expect(logs).toContain(path.join(dataDir, 'progress.db'));
    expect(logs).toContain('BOOTFORGE_HOST=0.0.0.0');
    const settings = await getJson('/api/settings');
    expect(settings).toMatchObject({ host: '127.0.0.1', port, loopbackOnly: true, lanUrls: [], dataDir, dbPath: path.join(dataDir, 'progress.db') });
    const lan = lanAddress();
    if (lan) await expect(raw('/api/health', { connectTo: lan, host: `${lan}:${port}` })).rejects.toThrow();
  });

  it('answers localhost names on any port, including through http://localhost', async () => {
    for (const host of [`127.0.0.1:${port}`, `localhost:${port}`, 'localhost:5192', 'LOCALHOST', `[::1]:${port}`])
      expect((await raw('/api/health', { host })).status, host).toBe(200);
    // Windows resolves localhost to ::1 first; the dev tools and smoke test still have to connect.
    expect((await fetch(`http://localhost:${port}/api/health`)).status).toBe(200);
  });

  it('rejects a foreign Host header (DNS rebinding) before any code runs', async () => {
    const marker = path.join(scratch, 'rebind-marker.txt');
    const code = `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'ran'); console.log('ran');`;
    for (const host of ['evil.example', `evil.example:${port}`, 'localhost.evil.example', '192.168.77.77', '[fe80::1]:80']) {
      const read = await raw('/api/health', { host });
      expect(read.status, host).toBe(403);
      expect(typeof read.json?.error, host).toBe('string');
      expect((await raw('/api/run', { method: 'POST', host, body: { code, language: 'js' } })).status, host).toBe(403);
    }
    expect(fs.existsSync(marker)).toBe(false);
  });

  it('rejects state-changing requests from a foreign Origin but allows local ones', async () => {
    const body = { code: 'console.log(6 * 7)', language: 'js' };
    for (const origin of ['https://evil.example', 'http://localhost.evil.example:5192', 'null']) {
      const res = await raw('/api/run', { method: 'POST', origin, body });
      expect(res.status, origin).toBe(403);
      expect(typeof res.json?.error, origin).toBe('string');
      expect((await raw('/api/daily-goal', { method: 'POST', origin, body: { goal: 50 } })).status, origin).toBe(403);
    }
    // Same host name is not same origin: another port, another scheme, or another spelling of loopback is foreign.
    const host = `localhost:${port}`;
    for (const origin of ['http://localhost:9999', `https://localhost:${port}`, 'http://localhost', 'http://2130706433', `http://127.0.0.1:${port}`, `http://localhost:${port}.evil.example`]) {
      expect((await raw('/api/run', { method: 'POST', host, origin, body })).status, origin).toBe(403);
      expect((await raw('/api/daily-goal', { method: 'POST', host, origin, body: { goal: 50 } })).status, origin).toBe(403);
    }
    expect((await getJson('/api/stats')).dailyNew).toBe(3); // the default queue: due reviews + 3 new
    expect((await raw('/api/run', { method: 'POST', host, origin: `http://localhost:${port}`, body })).status).toBe(200);
    expect((await raw('/api/run', { method: 'POST', host: `LOCALHOST:${port}`, origin: `http://localhost:${port}`, body })).status).toBe(200);
    // The Vite dev client: Host and Origin are both localhost:5192 (the proxy keeps the Host header).
    const dev = await raw('/api/run', { method: 'POST', host: 'localhost:5192', origin: 'http://localhost:5192', body });
    expect(dev.status).toBe(200);
    expect(dev.json.stdout.trim()).toBe('42');
    expect((await raw('/api/run', { method: 'POST', body })).status).toBe(200); // no Origin: curl, tests, tools
    expect((await raw('/api/health', { origin: 'https://evil.example' })).status).toBe(200); // reads change nothing
  });
});

describe('progress export, import, and backups', () => {
  let exported;
  const rowsIn = (doc) => Object.values(doc.tables).reduce((sum, rows) => sum + rows.length, 0);
  const withTables = (tables) => ({ ...exported, tables: { ...exported.tables, ...tables } });
  const preImports = async () => (await getJson('/api/backups')).backups.filter((backup) => backup.kind === 'pre-import').map((backup) => backup.name).sort();

  it('exports every user-data table in one document', async () => {
    expect((await (await post('/api/grade-output', { exerciseId: prediction.id, answer: '4' })).json()).pass).toBe(true);
    expect((await (await post('/api/grade-output', { exerciseId: second.id, answer: 'wrong' })).json()).pass).toBe(false);
    expect((await post('/api/bookmarks', { courseId: 'safe', moduleId: 'core', lessonId: 'first', bookmarked: true })).status).toBe(200);
    expect((await post('/api/daily-goal', { goal: 50 })).status).toBe(200);
    expect((await fetch(`${base}/api/notes/safe/core/first`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: 'Remember the backups.' }) })).status).toBe(200);

    const res = await fetch(`${base}/api/export`);
    expect(res.headers.get('content-disposition')).toMatch(/attachment; filename="bootforge-progress-\d{4}-\d{2}-\d{2}\.json"/);
    exported = await res.json();
    expect(exported).toMatchObject({ app: 'bootforge', formatVersion: 1, schemaVersion: 1 });
    expect(Number.isNaN(Date.parse(exported.exportedAt))).toBe(false);
    // Enumerated from sqlite_master, so every table the schema creates is present.
    expect(Object.keys(exported.tables)).toEqual(expect.arrayContaining(['progress', 'xp_events', 'submissions', 'learning_state', 'bookmarks', 'project_evidence', 'reviews', 'review_log', 'notes']));
    expect(Object.keys(exported.tables).some((name) => name.startsWith('sqlite_'))).toBe(false);
    expect(exported.tables.progress).toHaveLength(2);
    expect(exported.tables.submissions).toHaveLength(2);
    expect(exported.tables.notes[0].body).toBe('Remember the backups.');
  });

  it('restores progress after a wipe, and a dry run writes nothing', async () => {
    const before = await getJson('/api/stats');
    expect(before).toMatchObject({ solved: 1, totalXp: 10, dailyNew: 5 }); // a legacy 50 XP goal maps to 5 new exercises

    // Wipe: a document listing every table with no rows empties them all (after a backup).
    const wiped = await (await post('/api/import', withTables(Object.fromEntries(Object.keys(exported.tables).map((table) => [table, []]))))).json();
    expect(wiped.dryRun).toBe(false);
    expect(wiped.backup).toMatch(/^pre-import-\d{8}-\d{6}\.db$/);
    expect(await getJson('/api/stats')).toMatchObject({ solved: 0, totalXp: 0, dailyNew: 3 });
    expect(rowsIn(await getJson('/api/export'))).toBe(0);

    const dry = await post('/api/import?dryRun=1', exported);
    expect(dry.status).toBe(200);
    const summary = await dry.json();
    expect(summary.dryRun).toBe(true);
    expect(summary.backup).toBeNull();
    expect(summary.tables.find((entry) => entry.table === 'progress')).toEqual({ table: 'progress', current: 0, incoming: 2, inFile: true });
    expect(summary.tables.find((entry) => entry.table === 'notes')).toEqual({ table: 'notes', current: 0, incoming: 1, inFile: true });
    expect(rowsIn(await getJson('/api/export'))).toBe(0);
    expect(await getJson('/api/stats')).toMatchObject({ solved: 0, totalXp: 0 });

    const real = await post('/api/import', exported);
    expect(real.status).toBe(200);
    const restored = await real.json();
    expect(restored.tables.find((entry) => entry.table === 'submissions')).toMatchObject({ current: 0, incoming: 2 });
    expect(restored.backup).toBeNull(); // the database was empty: nothing worth a snapshot
    expect(await getJson('/api/stats')).toEqual(before);
    expect((await getJson('/api/export')).tables).toEqual(exported.tables);
    const state = await getJson(`/api/exercise-state?exerciseId=${encodeURIComponent(second.id)}`);
    expect(state).toMatchObject({ attempts: 1, submissions: [{ answer: 'wrong', pass: false }] });
    expect((await getJson('/api/learning')).bookmarks).toHaveLength(1);

    const { dir, backups } = await getJson('/api/backups');
    expect(dir).toBe(path.join(dataDir, 'backups'));
    expect(backups.some((backup) => backup.name === wiped.backup && backup.kind === 'pre-import' && backup.bytes > 0)).toBe(true);
    expect(fs.existsSync(path.join(dir, wiped.backup))).toBe(true);
  });

  it('leaves tables that are missing from the file untouched, and says so', async () => {
    // An export from before the notes table existed: only progress is in the file.
    const onlyProgress = { app: 'bootforge', formatVersion: 1, exportedAt: exported.exportedAt, tables: { progress: [exported.tables.progress[0]] } };
    const dry = await (await post('/api/import?dryRun=1', onlyProgress)).json();
    expect(dry.schemaVersion).toBeNull(); // files without a schema version predate versioning and are accepted
    expect(dry.tables.find((entry) => entry.table === 'progress')).toEqual({ table: 'progress', current: 2, incoming: 1, inFile: true });
    expect(dry.tables.find((entry) => entry.table === 'notes')).toEqual({ table: 'notes', current: 1, incoming: 1, inFile: false });
    expect(dry.tables.find((entry) => entry.table === 'submissions')).toEqual({ table: 'submissions', current: 2, incoming: 2, inFile: false });

    expect((await post('/api/import', onlyProgress)).status).toBe(200);
    const after = (await getJson('/api/export')).tables;
    expect(after.progress).toEqual([exported.tables.progress[0]]);
    for (const table of Object.keys(exported.tables).filter((name) => name !== 'progress')) expect(after[table], table).toEqual(exported.tables[table]);
    expect((await getJson('/api/notes'))[0].body).toBe('Remember the backups.');

    expect((await post('/api/import', exported)).status).toBe(200);
    expect((await getJson('/api/export')).tables).toEqual(exported.tables);
  });

  it('rejects malformed imports in both modes, writes nothing, and takes no snapshot for them', async () => {
    const before = (await getJson('/api/export')).tables;
    const snapshots = await preImports();
    const progress = exported.tables.progress;
    const submission = exported.tables.submissions[0];
    const bad = [
      [{ ...exported, formatVersion: 99 }, /format version/i],
      [{ ...exported, schemaVersion: 99 }, /newer BootForge/i],
      [{ ...exported, schemaVersion: '1' }, /invalid schema version/i],
      [{ ...exported, app: 'something-else' }, /not a BootForge/i],
      [{ nothing: true }, /not a BootForge/i],
      [withTables({ 'progress; DROP TABLE notes': [] }), /unknown table/i],
      [withTables({ sqlite_sequence: [] }), /unknown table/i],
      [withTables({ notes: [{ ...exported.tables.notes[0], 'body" = 1 --': 'x' }] }), /unknown column/i],
      [withTables({ notes: 'not rows' }), /list of rows/i],
      // Values must fit the column: these used to import fine and then crash every page that read them.
      [withTables({ progress: [{ ...progress[0], attempts: 9007199254740992 }, progress[1]] }), /table "progress", row 1: column "attempts" must be a whole number/],
      [withTables({ progress: [progress[0], { ...progress[1], attempts: 1.5 }] }), /table "progress", row 2: column "attempts" must be a whole number/],
      [withTables({ progress: [{ ...progress[0], attempts: '3' }, progress[1]] }), /column "attempts" must be a whole number/],
      [withTables({ progress: [{ ...progress[0], status: 5 }, progress[1]] }), /column "status" must be text/],
      [withTables({ notes: [{ ...exported.tables.notes[0], body: { nested: true } }] }), /column "body" must be text/],
      [withTables({ submissions: [{ ...submission, result_json: '{not json' }] }), /table "submissions", row 1: column "result_json" must contain valid JSON/],
      [withTables({ learning_state: [{ key: 'resume', value_json: '{bad' }] }), /column "value_json" must contain valid JSON/],
      [withTables({ xp_events: [{ ts: '2026-01-01T00:00:00.000Z', exercise_id: 'x', xp: null }] }), /column "xp" must not be null/],
      // Rows must carry their key and every required column.
      [withTables({ progress: [{}] }), /required column "exercise_id" is missing/],
      [withTables({ progress: [{ exercise_id: null }] }), /column "exercise_id" must not be null/],
      [withTables({ notes: [{ lesson_key: 'a/b/c' }] }), /required column "course_id" is missing/],
      // Passes validation, then fails INSIDE the transaction (duplicate primary key), after other tables were already replaced.
      [withTables({ progress: [...progress, progress[0]] }), /nothing was changed: table "progress", row 3/i],
    ];
    for (const [doc, message] of bad) {
      for (const route of ['/api/import?dryRun=1', '/api/import']) { // a dry run must fail exactly where the real import would
        const res = await post(route, doc);
        expect(res.status, `${route} ${message}`).toBe(400);
        expect((await res.json()).error).toMatch(message);
      }
      expect((await getJson('/api/export')).tables, String(message)).toEqual(before);
    }
    const notJson = await fetch(`${base}/api/import`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"app": "bootforge", ' });
    expect(notJson.status).toBe(400);
    expect((await getJson('/api/export')).tables).toEqual(before);
    expect(before.progress).toHaveLength(2);
    // More failed attempts than the rotation keeps, and the good snapshots are all still there.
    expect(bad.length).toBeGreaterThan(5);
    expect(await preImports()).toEqual(snapshots);
    expect(snapshots.length).toBeGreaterThan(0);
    // Every page that reads the imported columns still works.
    for (const route of ['/api/courses', '/api/learning', '/api/stats', `/api/exercise-state?exerciseId=${encodeURIComponent(second.id)}`])
      expect((await fetch(`${base}${route}`)).status, route).toBe(200);
  });

  it('accepts an import larger than the default body limit, on that route only', async () => {
    const big = structuredClone(exported);
    big.tables.notes[0].body = 'n'.repeat(400 * 1024);
    expect((await post('/api/import?dryRun=1', big)).status).toBe(200);
    expect((await post('/api/run', { code: `// ${'x'.repeat(400 * 1024)}`, language: 'js' })).status).toBe(413);
  });

  it('backs up once per day on startup, warns about a stranded database, and keeps LAN mode an explicit opt-in', async () => {
    expect((await getJson('/api/backups')).backups.some((backup) => backup.kind === 'daily')).toBe(false); // first boot had nothing to back up
    await stop();
    const now = new Date();
    const today = `progress-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}.db`;
    const backupDir = path.join(dataDir, 'backups');
    fs.writeFileSync(path.join(backupDir, today), ''); // an interrupted run left a zero-byte "backup" for today
    fs.writeFileSync(path.join(backupDir, 'progress-99999999.db'), 'not a date');
    // Start from another folder that holds an old ./data/progress.db, as pre-fix versions would have created.
    const elsewhere = path.join(scratch, 'elsewhere');
    fs.mkdirSync(path.join(elsewhere, 'data'), { recursive: true });
    fs.writeFileSync(path.join(elsewhere, 'data', 'progress.db'), 'old progress');
    await start({ BOOTFORGE_HOST: '0.0.0.0', BOOTFORGE_ALLOWED_HOSTS: 'forge.lan, Other.Example ', BOOTFORGE_ALLOWED_ORIGINS: 'https://forge.example/' }, elsewhere);

    const { backups } = await getJson('/api/backups');
    expect(backups.filter((backup) => backup.kind === 'daily').map((backup) => backup.name)).toEqual([today]); // the stray name is not a backup
    expect(backups.find((backup) => backup.name === today).bytes).toBeGreaterThan(1000); // the empty file was replaced
    expect(fs.existsSync(path.join(backupDir, 'progress-99999999.db'))).toBe(true); // ignored, not deleted
    expect(logs).toContain('BootForge backup written');
    expect(await getJson('/api/stats')).toMatchObject({ solved: 1, totalXp: 10 }); // same database despite the different working directory

    const legacy = path.join(elsewhere, 'data', 'progress.db');
    expect(logs).toContain(`another progress database exists at ${legacy}`);
    expect(logs).toContain(`listening on http://0.0.0.0:${port}`);
    expect(logs).toContain('LAN access is ON');
    // This computer sees real paths; anything addressed by a non-loopback name gets redacted ones.
    const local = await getJson('/api/settings');
    expect(local).toMatchObject({ host: '0.0.0.0', loopbackOnly: false, allowedHosts: ['forge.lan', 'other.example'], pathsRedacted: false, dbPath: path.join(dataDir, 'progress.db'), legacyDbPath: legacy });
    const remote = (await raw('/api/settings', { host: `forge.lan:${port}` })).json;
    expect(remote).toMatchObject({ pathsRedacted: true, dataDir: '…/' + path.basename(scratch) + '/data', dbPath: '…/data/progress.db', backupDir: '…/data/backups', legacyDbPath: '…/data/progress.db' });
    const remoteBackups = await raw('/api/backups', { host: `forge.lan:${port}` });
    expect(remoteBackups.json.dir).toBe('…/data/backups');
    expect(remote.dbPath + remote.backupDir + remoteBackups.text).not.toContain(os.userInfo().username);

    expect((await raw('/api/health', { host: `forge.lan:${port}` })).status).toBe(200);
    expect((await raw('/api/health', { host: 'other.example' })).status).toBe(200);
    expect((await raw('/api/health', { host: 'evil.example' })).status).toBe(403);
    const run = { code: '1', language: 'js' };
    expect((await raw('/api/run', { method: 'POST', origin: 'https://evil.example', body: run })).status).toBe(403);
    expect((await raw('/api/run', { method: 'POST', host: `forge.lan:${port}`, origin: 'http://forge.lan:9999', body: run })).status).toBe(403);
    expect((await raw('/api/run', { method: 'POST', host: `forge.lan:${port}`, origin: `http://forge.lan:${port}`, body: run })).status).toBe(200);
    expect((await raw('/api/run', { method: 'POST', host: 'forge.lan', origin: 'https://forge.example', body: run })).status).toBe(200); // BOOTFORGE_ALLOWED_ORIGINS
    const lan = lanAddress();
    if (lan) {
      // A phone on the network: addressed by this machine's own IP, same-origin requests.
      const phone = await raw('/api/daily-goal', { method: 'POST', connectTo: lan, host: `${lan}:${port}`, origin: `http://${lan}:${port}`, body: { goal: 20 } });
      expect(phone.status).toBe(200);
      expect((await getJson('/api/settings')).lanUrls).toContain(`http://${lan}:${port}`);
      expect((await raw('/api/settings', { connectTo: lan, host: `${lan}:${port}` })).json.pathsRedacted).toBe(true);
    }
  }, 120000);

  it('restores a backup in place after snapshotting the current data first', async () => {
    const { backups } = await getJson('/api/backups');
    const daily = backups.find((backup) => backup.kind === 'daily');
    expect(daily).toBeTruthy();
    const before = (await getJson('/api/export')).tables;
    // Change something, then go back to the snapshot.
    expect((await fetch(`${base}/api/notes/safe/core/first`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: 'Written after the backup.' }) })).status).toBe(200);
    expect((await post('/api/backups/restore', { name: 'nope.db' })).status).toBe(400);
    expect((await post('/api/backups/restore', { name: '../progress.db' })).status).toBe(400);
    const restored = await (await post('/api/backups/restore', { name: daily.name })).json();
    expect(restored).toMatchObject({ restored: daily.name });
    expect(restored.backup).toMatch(/^pre-restore-\d{8}-\d{6}\.db$/);
    expect((await getJson('/api/export')).tables.notes).toEqual(before.notes);
    expect((await getJson('/api/backups')).backups.some((backup) => backup.name === restored.backup && backup.kind === 'pre-restore')).toBe(true);
    // The connection keeps working for reads and writes after the restore.
    expect((await getJson('/api/stats')).solved).toBe(1);
    expect((await post('/api/bookmarks', { courseId: 'safe', moduleId: 'core', lessonId: 'first', bookmarked: false })).status).toBe(200);
  });
});
