import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_CONCURRENCY, exerciseCacheKey, graderFingerprint, isCacheHit, longestOptionStats, mergeCacheEntries,
  overTellCap, readCacheEntries, tellErrors, tellItems, writeCacheEntries,
} from '../tools/validate.mjs';

const ex = (over = {}) => ({
  id: 'c/m/l/add', type: 'code', language: 'js',
  solution: 'export const add = (a, b) => a + b;', starter: 'export const add = () => {};',
  tests: [{ name: 'adds', code: 'assert.equal(mod.add(1, 2), 3)' }],
  ...over,
});

describe('validate cache key', () => {
  it('is stable for identical input and ignores ungraded fields', () => {
    expect(exerciseCacheKey(ex(), 'fp')).toBe(exerciseCacheKey(ex({ prompt: 'reworded', xp: 99, id: 'other' }), 'fp'));
  });

  it.each([
    ['solution', { solution: 'export const add = (a, b) => b + a;' }],
    ['starter', { starter: '' }],
    ['tests', { tests: [{ name: 'adds', code: 'assert.equal(mod.add(2, 2), 4)' }] }],
    ['language', { language: 'ts' }],
    ['type', { type: 'other' }],
  ])('changes when %s changes', (_field, over) => {
    expect(exerciseCacheKey(ex(over), 'fp')).not.toBe(exerciseCacheKey(ex(), 'fp'));
  });

  it('changes when the grader fingerprint changes', () => {
    expect(exerciseCacheKey(ex(), 'fp1')).not.toBe(exerciseCacheKey(ex(), 'fp2'));
  });

  it('fingerprint follows the grading module sources', () => {
    const a = graderFingerprint(() => 'source A');
    expect(graderFingerprint(() => 'source A')).toBe(a);
    expect(graderFingerprint((file) => (file.endsWith('grade-core.mjs') ? 'edited' : 'source A'))).not.toBe(a);
    expect(graderFingerprint((file) => (file.endsWith('interactive-core.mjs') ? 'edited' : 'source A'))).not.toBe(a);
    expect(graderFingerprint((file) => (file.endsWith('validate.mjs') ? 'edited' : 'source A'))).not.toBe(a);
    expect(graderFingerprint()).toMatch(/^[0-9a-f]{64}$/);
  });

  it('hits only on an exact key match for that exercise id', () => {
    const entries = { 'c/m/l/add': exerciseCacheKey(ex(), 'fp') };
    expect(isCacheHit(entries, ex(), 'fp')).toBe(true);
    expect(isCacheHit(entries, ex({ solution: 'changed' }), 'fp')).toBe(false);
    expect(isCacheHit(entries, ex(), 'fp2')).toBe(false);
    expect(isCacheHit(entries, ex({ id: 'c/m/l/unknown' }), 'fp')).toBe(false);
    expect(isCacheHit({}, ex(), 'fp')).toBe(false);
  });

  it('defaults to concurrency 4', () => expect(DEFAULT_CONCURRENCY).toBe(4));
});

describe('validate cache file', () => {
  const dirs = [];
  const tmpFile = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-cache-'));
    dirs.push(dir);
    return path.join(dir, 'nested', 'validate-cache.json');
  };
  afterEach(() => { for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });

  it('merges passes and forgets failures without touching other entries', () => {
    expect(mergeCacheEntries({ a: '1', b: '2', c: '3' }, new Map([['b', '9'], ['c', null], ['d', '4']])))
      .toEqual({ a: '1', b: '9', d: '4' });
    expect(mergeCacheEntries(undefined, { x: 'k' })).toEqual({ x: 'k' });
  });

  it('treats a missing or corrupt file as empty', () => {
    const file = tmpFile();
    expect(readCacheEntries(file)).toEqual({});
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '{"version":1,"entries":{"a":');
    expect(readCacheEntries(file)).toEqual({});
    fs.writeFileSync(file, JSON.stringify({ version: 0, entries: { a: 'old' } }));
    expect(readCacheEntries(file)).toEqual({});
  });

  it('merges with what another run wrote instead of clobbering it', () => {
    const file = tmpFile();
    writeCacheEntries(file, new Map([['course-a/x', 'ka']]));
    // A second validator (different course) writes after reading nothing of ours.
    writeCacheEntries(file, new Map([['course-b/y', 'kb']]));
    writeCacheEntries(file, new Map([['course-a/x', null], ['course-a/z', 'kz']]));
    expect(readCacheEntries(file)).toEqual({ 'course-b/y': 'kb', 'course-a/z': 'kz' });
    expect(fs.readdirSync(path.dirname(file))).toEqual(['validate-cache.json']); // no temp or lock left behind
  });
});

describe('longest-option rule', () => {
  const quiz = (id, options, answerIndex) => ({ id, type: 'quiz', options, answerIndex });
  const course = (order, exercises) => ({ id: 'new-course', order, modules: [{ lessons: [{ exercises }] }] });
  const tell = (i) => quiz(`q${i}`, ['no', 'nope', 'the long and careful correct answer'], 2);
  const fair = (i) => quiz(`q${i}`, ['a long but wrong distractor', 'right', 'wrong'], 1);
  const mix = (tells, fairs) => [...Array.from({ length: tells }, (_, i) => tell(i)), ...Array.from({ length: fairs }, (_, i) => fair(tells + i))];

  it('counts only strictly-longest correct options, by trimmed length', () => {
    const stats = longestOptionStats([
      { id: 'strict', options: ['a', 'bb', 'cccc'], answerIndex: 2 },
      { id: 'tie', options: ['aaaa', 'bb', 'cccc'], answerIndex: 2 },
      { id: 'padded', options: ['aaa', 'bb', '  cc   '], answerIndex: 2 },
      { id: 'shorter', options: ['aaaa', 'b', 'cc'], answerIndex: 1 },
    ]);
    expect(stats).toMatchObject({ count: 4, longest: 1, rate: 0.25, offenders: ['strict'] });
  });

  it('collects quizzes and steps checkpoints with 3+ options separately', () => {
    const items = tellItems(course(70, [
      quiz('q-two', ['yes', 'no'], 0),
      quiz('q-three', ['a', 'b', 'c'], 0),
      { id: 's1', type: 'steps', steps: [
        { text: 'narration only' },
        { text: 't', question: 'q', options: ['x', 'y'], answerIndex: 0 },
        { text: 't', question: 'q', options: ['x', 'y', 'zzz'], answerIndex: 2 },
      ] },
      { id: 'code', type: 'code' },
    ]));
    expect(items.quiz.map((i) => i.id)).toEqual(['q-three']);
    expect(items.steps.map((i) => i.id)).toEqual(['s1#3']);
  });

  it('fails a new course above 35% and names offenders', () => {
    const errs = tellErrors(course(70, mix(4, 6)));
    expect(errs).toHaveLength(1);
    expect(errs[0]).toContain('40.0% of quizzes');
    expect(errs[0]).toContain('q0, q1, q2, q3');
  });

  it('allows up to 35%, small samples, and older courses', () => {
    expect(tellErrors(course(70, mix(7, 13)))).toEqual([]); // exactly 35%
    expect(tellErrors(course(70, mix(9, 0)))).toEqual([]); // fewer than 10 items
    expect(tellErrors(course(69, mix(10, 0)))).toEqual([]); // order < 70
    expect(tellErrors(course(undefined, mix(10, 0)))).toEqual([]);
    expect(overTellCap(longestOptionStats(tellItems(course(1, mix(10, 0))).quiz))).toBe(true);
  });

  it('applies the cap to steps checkpoints on their own', () => {
    const steps = Array.from({ length: 5 }, (_, i) => ({ id: `s${i}`, type: 'steps', steps: [
      { text: 't', question: 'q', options: ['a', 'b', 'the longest one'], answerIndex: 2 },
      { text: 't', question: 'q', options: ['a', 'b', 'the longest one'], answerIndex: i < 3 ? 2 : 0 },
    ] }));
    const errs = tellErrors(course(80, [...mix(0, 10), ...steps]));
    expect(errs).toHaveLength(1);
    expect(errs[0]).toContain('80.0% of steps checkpoints');
    expect(errs[0]).toContain('s0#1');
  });
});
