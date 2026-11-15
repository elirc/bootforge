// Wave 17: the project workspace. Every definition in content/workspaces is proved here:
// - each milestone's reference tree passes that milestone's cumulative suite (visible + hidden, + final at the end);
// - the starter fails milestone 1, and the previous milestone's reference fails the next milestone (so every
//   milestone's tests demand that milestone's work);
// plus the server rules: order, acceptance snapshots, reset, XP once, hidden tests never exposed, path limits, zip.
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-workspace-test-'));
let database, ws, zip;
const originalDataEnv = process.env.BOOTFORGE_DATA;
beforeAll(async () => {
  process.env.BOOTFORGE_DATA = scratch;
  database = await import('../server/db.ts');
  ws = await import('../server/workspaces.ts');
  zip = await import('../server/workspace-zip.ts');
  await ws.loadWorkspaces(path.resolve('content/workspaces'));
}, 120000);

afterAll(() => {
  database?.db.close();
  if (originalDataEnv === undefined) delete process.env.BOOTFORGE_DATA; else process.env.BOOTFORGE_DATA = originalDataEnv;
  fs.rmSync(scratch, { recursive: true, force: true });
});

const failing = (graded) => graded.results.filter((r) => !r.pass).map((r) => `${r.name}: ${r.message ?? '(hidden)'}`);

describe('workspace definitions', () => {
  it('loads at least two projects', () => {
    expect(ws.allWorkspaceDefinitions().length).toBeGreaterThanOrEqual(2);
  });

  it('every milestone reference passes its cumulative suite; starters and previous references fail', async () => {
    for (const def of ws.allWorkspaceDefinitions()) {
      const starter = await ws.gradeMilestone(def, def.milestones[0].id, def.starter);
      expect(starter.pass, `${def.id}: the starter must fail ${def.milestones[0].id}`).toBe(false);
      for (const [index, m] of def.milestones.entries()) {
        const graded = await ws.gradeMilestone(def, m.id, m.reference);
        expect(failing(graded), `${def.id}/${m.id} reference`).toEqual([]);
        expect(graded.pass).toBe(true);
        expect(graded.results.some((r) => r.hidden)).toBe(true);
        if (index === def.milestones.length - 1) expect(graded.results.some((r) => r.name.startsWith('final · '))).toBe(true);
        if (index > 0) {
          const previous = await ws.gradeMilestone(def, m.id, def.milestones[index - 1].reference);
          expect(previous.pass, `${def.id}: the ${def.milestones[index - 1].id} reference must fail ${m.id}`).toBe(false);
        }
      }
    }
  }, 600000);

  it('rejects malformed definitions', () => {
    const def = ws.allWorkspaceDefinitions()[0];
    expect(() => ws.checkDefinition({ ...def, milestones: def.milestones.slice(0, 1) })).toThrow(/two milestones/);
    expect(() => ws.checkDefinition({ ...def, final: { title: 'x', hidden: {} } })).toThrow(/final/);
    expect(() => ws.checkDefinition({ ...def, milestones: def.milestones.map((m, i) => (i === 0 ? { ...m, hidden: { 'src/x.js': '' } } : m)) })).toThrow(/test\//);
  });
});

describe('workspace server rules', () => {
  it('hides hidden tests and references from the public view', () => {
    const def = ws.workspaceDefinition('task-api');
    const view = JSON.stringify(ws.workspaceView(def));
    for (const m of def.milestones) {
      for (const source of Object.values(m.hidden)) expect(view.includes(source)).toBe(false);
      expect(view.includes('"reference"')).toBe(false);
    }
    for (const source of Object.values(def.final.hidden)) expect(view.includes(source)).toBe(false);
  });

  it('validates learner trees', () => {
    expect(ws.treeError({ 'src/a.js': 'x' })).toBeNull();
    expect(ws.treeError({ 'test/a.test.js': 'x' })).toMatch(/not an allowed path/);
    expect(ws.treeError({ '../a.js': 'x' })).toMatch(/not an allowed path/);
    expect(ws.treeError({ '/abs.js': 'x' })).toMatch(/not an allowed path/);
    expect(ws.treeError({ 'src/a.exe': 'x' })).toMatch(/not an allowed path/);
    expect(ws.treeError({ 'src/a.js': 'x'.repeat(ws.FILE_LIMITS.maxFileChars + 1) })).toMatch(/longer/);
    expect(ws.treeError({})).toMatch(/at least one/);
    expect(ws.treeError({ 'a.js': 5 })).toMatch(/object/);
  });

  it('takes milestones in order, snapshots acceptance, pays XP once, and resets to the last accepted tree', async () => {
    const def = ws.workspaceDefinition('task-api');
    const [m1, m2] = def.milestones;
    const blocked = await ws.runMilestone(def, m2.id, m2.reference);
    expect(blocked.error).toMatch(/first/);

    const miss = await ws.runMilestone(def, m1.id, def.starter);
    expect(miss.pass).toBe(false);
    expect(miss.xpAwarded).toBe(0);
    // A failed hidden test reports its name only.
    for (const r of miss.results.filter((r) => r.hidden)) expect(r.message).toBeUndefined();

    const first = await ws.runMilestone(def, m1.id, m1.reference);
    expect(first).toMatchObject({ pass: true, accepted: true, firstAcceptance: true, xpAwarded: m1.xp });
    const again = await ws.runMilestone(def, m1.id, m1.reference);
    expect(again).toMatchObject({ pass: true, firstAcceptance: false, xpAwarded: 0 });
    const xp = database.db.prepare("SELECT SUM(xp) AS xp FROM xp_events WHERE exercise_id LIKE 'workspace:task-api/%'").get().xp;
    expect(xp).toBe(m1.xp);

    const view = ws.workspaceView(def);
    expect(view.milestones[0].acceptedAt).toBeTruthy();
    expect(view.milestones[1].unlocked).toBe(true);
    expect(view.nextMilestoneId).toBe(m2.id);

    ws.saveFiles(def, { 'src/store.js': 'broken' });
    expect(ws.currentFiles(def)).toEqual({ 'src/store.js': 'broken' });
    const reset = ws.resetFiles(def);
    expect(reset.from).toBe(m1.id);
    expect(ws.currentFiles(def)).toEqual(m1.reference);
  }, 300000);
});

describe('zip export', () => {
  it('writes a valid stored zip with correct CRCs', () => {
    const files = { 'src/a.js': 'export const a = 1;\n', 'README.md': '# Hi ✓\n' };
    const buffer = zip.zipFiles(files, 'task-api', new Date(2026, 10, 14, 12, 30, 10));
    expect(buffer.readUInt32LE(0)).toBe(0x04034b50);
    const endAt = buffer.length - 22;
    expect(buffer.readUInt32LE(endAt)).toBe(0x06054b50);
    expect(buffer.readUInt16LE(endAt + 10)).toBe(2);
    // Walk the central directory and check every entry against its local header and data.
    let at = buffer.readUInt32LE(endAt + 16);
    const seen = {};
    for (let i = 0; i < 2; i++) {
      expect(buffer.readUInt32LE(at)).toBe(0x02014b50);
      const crc = buffer.readUInt32LE(at + 16);
      const size = buffer.readUInt32LE(at + 24);
      const nameLength = buffer.readUInt16LE(at + 28);
      const local = buffer.readUInt32LE(at + 42);
      const name = buffer.subarray(at + 46, at + 46 + nameLength).toString('utf8');
      const dataAt = local + 30 + buffer.readUInt16LE(local + 26);
      const data = buffer.subarray(dataAt, dataAt + size);
      expect(zlib.crc32 ? zlib.crc32(data) : zip.crc32(data)).toBe(crc);
      seen[name] = data.toString('utf8');
      at += 46 + nameLength;
    }
    expect(seen).toEqual({ 'task-api/src/a.js': files['src/a.js'], 'task-api/README.md': files['README.md'] });
    expect(zip.crc32(Buffer.from('123456789'))).toBe(0xcbf43926);
  });
});
