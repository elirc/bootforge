// Wave 17 (srv): write-generation cache keys, the key-idea evidence cache key, the 'recall' / 'recap' grade
// contexts (served lesson extras), and placement / pre-test dismissals stored on the server.
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-wave17-test-'));
const build = path.join(scratch, 'content');
fs.mkdirSync(build);
const ex = (slug) => ({ id: `w17/m/l/${slug}`, title: slug, prompt: `Task ${slug}.`, difficulty: 1, xp: 10, hints: [], explanation: 'Why.', type: 'output', code: `console.log('${slug}');`, expected: slug });
fs.writeFileSync(path.join(build, 'w17.json'), JSON.stringify({
  id: 'w17', order: 1, title: 'Wave 17 Course', description: 'fixture',
  modules: [{ id: 'm', title: 'Module', lessons: [{ id: 'l', title: 'Lesson', explanation: 'About it.', exercises: [ex('a'), ex('b')] }] }],
}));

let database, content, probes, keyIdeas, today;
const originalDataEnv = process.env.BOOTFORGE_DATA;
const originalContentEnv = process.env.BOOTFORGE_CONTENT;
beforeAll(async () => {
  process.env.BOOTFORGE_DATA = scratch;
  process.env.BOOTFORGE_CONTENT = build;
  database = await import('../server/db.ts');
  content = await import('../server/content.ts');
  probes = await import('../server/probes.ts');
  keyIdeas = await import('../server/key-ideas.ts');
  today = await import('../server/today.ts');
  content.loadContent();
}, 120000);

afterAll(() => {
  database?.db.close();
  if (originalDataEnv === undefined) delete process.env.BOOTFORGE_DATA; else process.env.BOOTFORGE_DATA = originalDataEnv;
  if (originalContentEnv === undefined) delete process.env.BOOTFORGE_CONTENT; else process.env.BOOTFORGE_CONTENT = originalContentEnv;
  fs.rmSync(scratch, { recursive: true, force: true });
});

describe('write generations', () => {
  it('changes the key on every write to a listed table and not on unrelated reads', () => {
    const before = database.writeGeneration(['submissions', 'progress']);
    expect(database.writeGeneration(['submissions', 'progress'])).toBe(before);
    database.saveSubmission('w17/m/l/a', 'a', { pass: true, tests: [] }, 10);
    const after = database.writeGeneration(['submissions', 'progress']);
    expect(after).not.toBe(before);
    // A table not in the list does not move this key.
    const reviewsOnly = database.writeGeneration(['reviews']);
    database.saveSubmission('w17/m/l/b', 'wrong', { pass: false, tests: [] }, 10);
    expect(database.writeGeneration(['reviews'])).toBe(reviewsOnly);
  });

  it('progressMap reflects a new solve immediately (no stale cache)', () => {
    const solvedBefore = database.progressMap().get('w17/m/l/b')?.status;
    expect(solvedBefore).not.toBe('solved');
    database.saveSubmission('w17/m/l/b', 'b', { pass: true, tests: [] }, 10);
    expect(database.progressMap().get('w17/m/l/b')?.status).toBe('solved');
  });

  it('the key-idea evidence key moves with a submission', () => {
    const key = keyIdeas.evidenceKey();
    expect(keyIdeas.evidenceKey()).toBe(key);
    database.saveSubmission('w17/m/l/a', 'x', { pass: false, tests: [] }, 10);
    expect(keyIdeas.evidenceKey()).not.toBe(key);
  });
});

describe("'recall' and 'recap' contexts", () => {
  it('only items the lesson page served, for that lesson, within the TTL', () => {
    const lessonKey = 'w17/m/l';
    const now = Date.now();
    probes.recordServed('recall', lessonKey, ['w17/m/l/a'], now);
    expect(probes.wasServed('recall', 'w17/m/l/a', lessonKey, now)).toBe(true);
    expect(probes.wasServed('recall', 'w17/m/l/a', 'w17/m/other', now)).toBe(false);
    expect(probes.wasServed('recall', 'w17/m/l/b', lessonKey, now)).toBe(false);
    expect(probes.wasServed('recap', 'w17/m/l/a', lessonKey, now)).toBe(false);
    expect(probes.wasServed('recall', 'w17/m/l/a', undefined, now)).toBe(false);
    expect(probes.wasServed('recall', 'w17/m/l/a', lessonKey, now + probes.SERVED_TTL_MS + 1)).toBe(false);
  });

  it('a claimed context resolves only through its registered resolver', () => {
    probes.registerGradeContext('recall', (exerciseId, _consume, claim) => probes.wasServed('recall', exerciseId, claim.lessonKey));
    probes.recordServed('recall', 'w17/m/l', ['w17/m/l/b']);
    expect(probes.resolveGradeContext('w17/m/l/b', 'recall', true, { lessonKey: 'w17/m/l' })).toBe('recall');
    expect(probes.resolveGradeContext('w17/m/l/b', 'recall', true, {})).toBeUndefined();
    expect(probes.resolveGradeContext('w17/m/l/b', 'made-up', true, { lessonKey: 'w17/m/l' })).toBeUndefined();
  });

  it('recall first solves are not "new" for the daily goal', () => {
    expect(today.NOT_NEW_CONTEXTS.has('recall')).toBe(true);
    expect(today.NOT_NEW_CONTEXTS.has('recap')).toBe(true);
  });
});

describe('dismissals on the server', () => {
  it('adds, de-duplicates and never removes', () => {
    expect(database.getDismissals()).toEqual({ placement: [], pretest: [] });
    database.addDismissals({ placement: ['w17'] });
    database.addDismissals({ placement: ['w17'], pretest: ['w17/m/l'] });
    expect(database.getDismissals()).toEqual({ placement: ['w17'], pretest: ['w17/m/l'] });
    database.addDismissals({});
    expect(database.getDismissals()).toEqual({ placement: ['w17'], pretest: ['w17/m/l'] });
  });
});
