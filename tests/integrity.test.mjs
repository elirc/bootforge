// Wave 16 (F2): assessment integrity. Server-authoritative grade contexts (B-2), no promotion by resubmitting (B-3),
// hints only through /api/hint (B-5), typed flashcard backs after grading (B-6), TypeScript suppression comments
// (B-4), generative-only test-out probes (B-8), and the written-answer length rules (A15/B-12).
import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { spawn } from 'node:child_process';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-integrity-test-'));
const build = path.join(scratch, 'content');
fs.mkdirSync(build);
const id = (lesson, slug) => `integ/m/${lesson}/${slug}`;
const base = (lesson, slug, extra) => ({ id: id(lesson, slug), title: slug, prompt: `Task ${slug} in ${lesson}.`, difficulty: 1, xp: 10, hints: [], explanation: `Why ${slug} works.`, ...extra });
const output = (lesson, slug, extra = {}) => base(lesson, slug, { type: 'output', code: `console.log('${slug}');`, expected: slug, ...extra });
const fill = (lesson, slug, extra = {}) => base(lesson, slug, { type: 'fill', template: 'const ___ = 1;', blanks: [['x']], mode: 'code', ...extra });
const quiz = (lesson, slug, extra = {}) => base(lesson, slug, { type: 'quiz', options: ['right', 'wrong one', 'also wrong', 'nope'], answerIndex: 0, ...extra });
const code = (lesson, slug, extra = {}) => base(lesson, slug, { type: 'code', language: 'js', starter: '', solution: `export const ${slug.replace(/-/g, '')} = 1;`, tests: [{ name: 'works', code: 'assert.ok(mod);' }], difficulty: 2, ...extra });
const spot = (lesson, slug) => base(lesson, slug, { type: 'spot', code: 'const a = 1;\nconst b = a +;\nconsole.log(b);', bugLines: [2] });

const fresh = { out: output('fresh', 'out1'), fill: fill('fresh', 'fill1'), quiz: quiz('fresh', 'quiz-f'), code: code('fresh', 'code-f', { hints: ['First hint text.', 'Second hint text.'] }),
  ts: code('fresh', 'ts-f', { language: 'ts', solution: 'export const f = (x: number): number => x;' }) };
const checked = { out: output('checked', 'out2'), fill: fill('checked', 'fill2'), quiz: quiz('checked', 'quiz2') };
const clicky = { quiz: quiz('clicky', 'quiz3'), spot: spot('clicky', 'spot3') };
const mixed = { quiz: quiz('mixed', 'quiz4'), code: code('mixed', 'code4', { difficulty: 1 }) };
const cards = {
  typed: base('cards', 'typed-card', { type: 'flashcard', back: 'An **idempotent** request can be repeated safely.', accept: ['idempotent'] }),
  rated: base('cards', 'rated-card', { type: 'flashcard', back: 'The self-rated back.' }),
};
const guess = { out: output('guess', 'out6'), quiz5: quiz('guess', 'quiz5'), quiz6: quiz('guess', 'quiz6') };
const rules = { quiz: quiz('rules', 'quiz7'), quizB: quiz('rules', 'quiz8'), code: code('rules', 'code7') };
const lesson = (lessonId, exercises) => ({ id: lessonId, title: `Lesson ${lessonId}`, explanation: `About ${lessonId}.`, exercises: Object.values(exercises) });
fs.writeFileSync(path.join(build, 'integ.json'), JSON.stringify({
  id: 'integ', order: 1, title: 'Integrity Course', description: 'Integrity fixture', modules: [{ id: 'm', title: 'Module', lessons: [
    lesson('fresh', fresh), lesson('checked', checked), lesson('clicky', clicky), lesson('mixed', mixed), lesson('cards', cards), lesson('guess', guess), lesson('rules', rules),
  ] }],
}));

let database, content, learning, probes, written;
const originalDataEnv = process.env.BOOTFORGE_DATA;
const originalContentEnv = process.env.BOOTFORGE_CONTENT;
beforeAll(async () => {
  process.env.BOOTFORGE_DATA = scratch;
  process.env.BOOTFORGE_CONTENT = build;
  database = await import('../server/db.ts');
  content = await import('../server/content.ts');
  learning = await import('../server/learning.ts');
  probes = await import('../server/probes.ts');
  written = await import('../shared/written.ts');
  content.loadContent();
}, 120000);

afterAll(() => {
  database?.db.close();
  if (originalDataEnv === undefined) delete process.env.BOOTFORGE_DATA;
  else process.env.BOOTFORGE_DATA = originalDataEnv;
  if (originalContentEnv === undefined) delete process.env.BOOTFORGE_CONTENT;
  else process.env.BOOTFORGE_CONTENT = originalContentEnv;
  fs.rmSync(scratch, { recursive: true, force: true });
});

const hit = { pass: true, xpAwarded: 0, results: [] };
const miss = { pass: false, xpAwarded: 0, results: [] };
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe('B-8: probe selection', () => {
  it('uses only generative formats for test-out, and a click-only lesson cannot be tested out', () => {
    expect(probes.probeCandidates(Object.values(mixed)).map((e) => e.id)).toEqual([mixed.code.id]);
    expect(probes.pickProbes(Object.values(mixed), 2, () => 0).map((e) => e.type)).toEqual(['code']);
    expect(probes.probeCandidates(Object.values(clicky))).toEqual([]);
    expect(probes.closedOnlyLesson(Object.values(clicky))).toBe(true);
    expect(probes.closedOnlyLesson(Object.values(mixed))).toBe(false);
    expect(probes.closedOnlyLesson(Object.values(cards))).toBe(false);
  });

  it('builds the pre-test from output and fill first, then warm-up code, then click formats', () => {
    expect(probes.pretestProbes(Object.values(fresh)).map((e) => e.type)).toEqual(['output', 'fill']);
    expect(probes.pretestProbes(Object.values(mixed)).map((e) => e.type)).toEqual(['code', 'quiz']);
    expect(probes.pretestProbes(Object.values(clicky)).map((e) => e.type)).toEqual(['spot', 'quiz']);
  });

  it('honours a grade context only when its registered resolver confirms it, and a check probe only once', () => {
    probes.clearIssuedProbes();
    expect(probes.resolveGradeContext(checked.out.id, 'check', true)).toBeUndefined(); // nothing registered in-process
    probes.registerGradeContext('check', (exerciseId, consume) => probes.isIssuedCheckProbe(exerciseId, consume));
    expect(probes.resolveGradeContext(checked.out.id, 'check', true)).toBeUndefined(); // not issued
    probes.issueCheckProbes([checked.out.id]);
    expect(probes.resolveGradeContext(checked.out.id, 'check', false)).toBe('check'); // a hint/reveal only asks
    expect(probes.resolveGradeContext(checked.out.id, 'check', true)).toBe('check'); // the graded try uses it up
    expect(probes.resolveGradeContext(checked.out.id, 'check', true)).toBeUndefined();
    expect(probes.resolveGradeContext(checked.out.id, 'bogus', true)).toBeUndefined();
    probes.issueCheckProbes([checked.fill.id], Date.now() - probes.ISSUED_PROBE_TTL_MS - 1);
    expect(probes.resolveGradeContext(checked.fill.id, 'check', true)).toBeUndefined(); // expired
  });
});

describe('B-2 / B-3: mastery from probe passes and resubmissions', () => {
  beforeEach(() => {
    database.db.exec('DELETE FROM progress; DELETE FROM submissions; DELETE FROM reviews; DELETE FROM xp_events; DELETE FROM review_log; DELETE FROM tested_out;');
  });

  it('counts a missed pre-test toward the retry limit: the later lesson pass is retried', () => {
    learning.completeSubmission(rules.quiz, '1', miss, undefined, { context: 'pretest' });
    expect(database.allReviews()).toEqual([]); // still no review for a pre-test miss
    expect(learning.completeSubmission(rules.quiz, '0', hit)).toMatchObject({ pass: true, retried: true, mastery: 'assisted', xpAwarded: 5 });
  });

  it('never records a probe pass after an earlier miss as independent with full XP', () => {
    learning.completeSubmission(rules.code, 'wrong', miss);
    expect(learning.completeSubmission(rules.code, 'right', hit, undefined, { context: 'check' })).toMatchObject({ retried: true, mastery: 'assisted', xpAwarded: 5 });
    learning.completeSubmission(rules.quizB, '1', miss);
    expect(learning.completeSubmission(rules.quizB, '0', hit, undefined, { context: 'pretest' })).toMatchObject({ retried: true, mastery: 'assisted' });
  });

  it('keeps assisted work assisted when it is resubmitted, and pays nothing more for it', () => {
    learning.completeSubmission(rules.quiz, '1', miss);
    expect(learning.completeSubmission(rules.quiz, '0', hit)).toMatchObject({ mastery: 'assisted', retried: true, xpAwarded: 5 });
    const again = learning.completeSubmission(rules.quiz, '0', hit);
    expect(again).toMatchObject({ mastery: 'assisted', xpAwarded: 0 });
    expect(learning.completeSubmission(rules.quiz, '0', hit).mastery).toBe('assisted');
    // A reveal-assisted code solve is not promoted by a clean resubmission either.
    database.recordReveal(rules.code.id);
    learning.completeSubmission(rules.code, 'right', hit);
    expect(learning.completeSubmission(rules.code, 'right', hit).mastery).toBe('assisted');
  });

  it('promotes assisted work only through a due review cleared on the first try', async () => {
    learning.completeSubmission(rules.quiz, '1', miss);
    learning.completeSubmission(rules.quiz, '0', hit);
    expect(database.exerciseState(rules.quiz.id).mastery).toBe('assisted');
    // A review of this exercise falls due after those submissions; the next pass is its first try.
    database.db.exec('DELETE FROM reviews');
    await pause(5);
    database.saveReview({ skill_id: 'integ/m/rules', source_exercise_id: rules.quizB.id, exercise_id: rules.quiz.id, due_at: new Date().toISOString(), reason: 'test', interval_days: 2 });
    await pause(5);
    const cleared = learning.completeSubmission(rules.quiz, '0', hit);
    expect(cleared).toMatchObject({ reviewCleared: true, mastery: 'independent' });
  });

  it('does not promote on a pass that follows a miss made after the review fell due', async () => {
    learning.completeSubmission(rules.quiz, '1', miss);
    learning.completeSubmission(rules.quiz, '0', hit);
    database.db.exec('DELETE FROM reviews');
    await pause(5);
    database.saveReview({ skill_id: 'integ/m/rules', source_exercise_id: rules.quizB.id, exercise_id: rules.quiz.id, due_at: new Date().toISOString(), reason: 'test', interval_days: 2 });
    await pause(5);
    database.db.prepare('INSERT INTO submissions (exercise_id, submitted_at, answer, pass, assisted, result_json) VALUES (?, ?, ?, 0, 0, ?)').run(rules.quiz.id, new Date().toISOString(), '1', JSON.stringify(miss));
    await pause(5);
    expect(learning.completeSubmission(rules.quiz, '0', hit).mastery).toBe('assisted');
  });
});

describe('B-5 / B-6: public payloads', () => {
  it('carries a hint count but no hint text, and no back for a typed-recall card', () => {
    const pub = content.toPublic(fresh.code);
    expect(pub.hints).toEqual([]);
    expect(pub.hintCount).toBe(2);
    expect(JSON.stringify(pub)).not.toContain('First hint text');
    const typed = content.toPublic(cards.typed);
    expect(typed).toMatchObject({ typed: true });
    expect(typed).not.toHaveProperty('back');
    expect(typed).not.toHaveProperty('accept');
    expect(content.toPublic(cards.rated)).toMatchObject({ back: 'The self-rated back.' });
  });
});

describe('A15 / B-12: written answers count distinct text once', () => {
  const sentence = 'The deploy renamed a column before the readers were updated, so every read failed.';
  it('counts one sentence pasted twelve times once, and says so', () => {
    expect(sentence.length).toBeGreaterThanOrEqual(80);
    const once = written.ownWrittenChars(sentence, '');
    const pasted = Array(12).fill(sentence).join(' ');
    expect(written.ownWrittenChars(pasted, '')).toBe(once);
    expect(written.ownWrittenChars(Array(12).fill(sentence).join('\n'), '')).toBe(once);
    const count = written.countWritten(pasted, '');
    expect(count.repeatedChars).toBe(11 * sentence.length);
    expect(written.writtenDiscountNote(count)).toMatch(/repeated sentences count once/);
    // Twelve copies of a short sentence do not reach a 120-character minimum.
    const short = 'The cache was stale.';
    expect(written.ownWrittenChars(Array(12).fill(short).join(' '), '')).toBe(short.length);
  });

  it('caps filler with very few different words', () => {
    expect(written.ownWrittenChars('lorem ipsum '.repeat(200), '')).toBe(2 * written.WRITTEN_CHARS_PER_WORD);
    expect(written.ownWrittenChars('x'.repeat(2000), '')).toBe(written.WRITTEN_CHARS_PER_WORD);
    expect(written.ownWrittenChars('.'.repeat(500), '')).toBe(0);
    const count = written.countWritten('test test test test test test test test test test test test', '');
    expect(count.lowVariety).toBe(true);
    expect(written.writtenDiscountNote(count)).toMatch(/few different words/);
  });

  it('leaves ordinary reasoning alone', () => {
    const answer = 'Roll back the incompatible service, verify database integrity, restore the queue consumers, and confirm the user-facing workflow against production health metrics.';
    expect(written.ownWrittenChars(answer, '')).toBe(answer.length);
    expect(written.writtenDiscountNote(written.countWritten(answer, ''))).toBe('');
    const second = 'Restore the old column name, replay the failed jobs, then compare row counts and error logs.';
    // Sentences count in full; the blank line between them does not.
    expect(written.ownWrittenChars(`${sentence}\n\n${second}`, '')).toBe(sentence.length + second.length);
    expect(written.ownWrittenChars(`## Root cause\n${sentence}`, '## Root cause\n')).toBe(sentence.length);
  });
});

describe('grade routes (scratch server)', () => {
  let server, baseUrl, apiDb;
  beforeAll(async () => {
    const port = await new Promise((resolve, reject) => {
      const listener = net.createServer();
      listener.on('error', reject);
      listener.listen(0, '127.0.0.1', () => { const selected = listener.address().port; listener.close(() => resolve(selected)); });
    });
    baseUrl = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
      env: { ...process.env, PORT: String(port), BOOTFORGE_DATA: path.join(scratch, 'api'), BOOTFORGE_CONTENT: build }, stdio: 'pipe',
    });
    let logs = '';
    server.stdout.on('data', (chunk) => { logs += String(chunk); });
    server.stderr.on('data', (chunk) => { logs += String(chunk); });
    const deadline = Date.now() + 90000;
    while (Date.now() < deadline) {
      try { if ((await fetch(`${baseUrl}/api/health`)).ok) { apiDb = new DatabaseSync(path.join(scratch, 'api', 'progress.db')); return; } } catch {}
      if (server.exitCode !== null) throw new Error(`Server exited with code ${server.exitCode}: ${logs}`);
      await pause(250);
    }
    throw new Error(`Server did not start within 90s: ${logs}`);
  }, 120000);
  afterAll(async () => {
    apiDb?.close();
    if (server && server.exitCode === null) await new Promise((resolve) => { server.once('exit', resolve); server.kill(); });
  });
  const post = async (route, body) => (await fetch(`${baseUrl}${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
  const get = async (route) => (await fetch(`${baseUrl}${route}`)).json();
  // Quiz positions are shuffled per exercise; find the public position of the right answer.
  const quizAt = async (ex, right, extra = {}) => {
    const payload = await get(`/api/lessons/integ/m/${ex.id.split('/')[2]}`);
    const pub = [...payload.lesson.exercises].find((e) => e.id === ex.id);
    const pos = pub.options.indexOf('right');
    return post('/api/grade-quiz', { exerciseId: ex.id, answerIndex: right ? pos : (pos + 1) % 4, ...extra });
  };
  const contexts = (exerciseId) => apiDb.prepare('SELECT context FROM submissions WHERE exercise_id = ? ORDER BY id').all(exerciseId).map((row) => row.context);
  const reviewCount = () => apiDb.prepare('SELECT COUNT(*) AS n FROM reviews').get().n;

  it('honours the pre-test only for the served probes of an unstarted lesson, first submission each', async () => {
    const payload = await get('/api/lessons/integ/m/guess');
    expect(payload.lesson.pretest.map((e) => e.id)).toEqual([guess.out.id, guess.quiz5.id]);
    const outMiss = await post('/api/grade-output', { exerciseId: guess.out.id, answer: 'nope', context: 'pretest' });
    expect(outMiss.results[0]).not.toHaveProperty('expected'); // honoured: a pre-test miss reveals nothing
    const quizMiss = await quizAt(guess.quiz5, false, { context: 'pretest' });
    expect(quizMiss.explanation).toBeUndefined(); // still honoured: only pre-test answers so far
    const second = await quizAt(guess.quiz5, false, { context: 'pretest' });
    expect(second.explanation).toBeTruthy(); // not the first submission: an ordinary miss
    expect(contexts(guess.quiz5.id)).toEqual(['pretest', null]);
    const pass = await quizAt(guess.quiz5, true);
    expect(pass).toMatchObject({ pass: true, retried: true, mastery: 'assisted' });
    // quiz6 was never a pre-test probe (and the lesson is started now): the claim is ignored.
    const forged = await quizAt(guess.quiz6, false, { context: 'pretest' });
    expect(forged.explanation).toBeTruthy();
    expect(contexts(guess.quiz6.id)).toEqual([null]);
    expect((await quizAt(guess.quiz6, true))).toMatchObject({ retried: true, mastery: 'assisted', xpAwarded: 5 });
  });

  it('honours context check only for probes of an issued skill check, one try each', async () => {
    apiDb.exec('DELETE FROM reviews');
    const forged = await quizAt(checked.quiz, false, { context: 'check' });
    expect(forged.pass).toBe(false);
    expect(contexts(checked.quiz.id)).toEqual([null]);
    expect(reviewCount()).toBeGreaterThan(0); // an ordinary miss schedules a review
    apiDb.exec('DELETE FROM reviews');
    const set = await get('/api/practice?mode=check&courseId=integ');
    expect(set.items.map((item) => item.exercise.type)).not.toContain('quiz');
    expect(set.closedOnlyLessons).toBe(1);
    expect(set.items.map((item) => item.exercise.id)).toContain(checked.out.id);
    await post('/api/grade-output', { exerciseId: checked.out.id, answer: 'nope', context: 'check' });
    expect(reviewCount()).toBe(0); // a missed issued probe is a placement signal
    await post('/api/grade-output', { exerciseId: checked.out.id, answer: 'nope again', context: 'check' });
    expect(contexts(checked.out.id)).toEqual(['check', null]);
  });

  it('treats a forged checkpoint context as an ordinary submission: graded, unmasked, hints allowed', async () => {
    const graded = await post('/api/grade-interactive', { exerciseId: checked.fill.id, answer: ['zzz'], context: 'checkpoint' });
    expect(graded.masked).toBeUndefined();
    expect(graded.pass).toBe(false);
    expect(graded.results.length).toBeGreaterThan(0);
    expect(contexts(checked.fill.id)).toEqual([null]);
    const hint = await fetch(`${baseUrl}/api/hint`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ exerciseId: checked.fill.id, context: 'checkpoint' }) });
    expect(hint.status).toBe(200);
    const state = await get(`/api/exercise-state?exerciseId=${encodeURIComponent(checked.fill.id)}`);
    expect(state.checkpointPending).toBeUndefined();
    expect(state.submissions).toHaveLength(1);
  });

  it('serves hints only through /api/hint and the exercise state', async () => {
    const payload = await get('/api/lessons/integ/m/fresh');
    const pub = payload.lesson.exercises.find((e) => e.id === fresh.code.id);
    expect(pub).toMatchObject({ hints: [], hintCount: 2 });
    expect(JSON.stringify(payload)).not.toContain('First hint text');
    expect(payload.lesson.pretest.map((e) => e.type)).toEqual(['output', 'fill']);
    const first = await post('/api/hint', { exerciseId: fresh.code.id });
    expect(first).toMatchObject({ hintsUsed: 1, hintTexts: ['First hint text.'] });
    const state = await get(`/api/exercise-state?exerciseId=${encodeURIComponent(fresh.code.id)}`);
    expect(state.hintTexts).toEqual(['First hint text.']);
  });

  it('returns a typed card back only with its grade', async () => {
    const payload = await get('/api/lessons/integ/m/cards');
    const typed = payload.lesson.exercises.find((e) => e.id === cards.typed.id);
    expect(typed.typed).toBe(true);
    expect(typed).not.toHaveProperty('back');
    expect(payload.lesson.exercises.find((e) => e.id === cards.rated.id).back).toBe('The self-rated back.');
    const empty = await post('/api/grade-interactive', { exerciseId: cards.typed.id, answer: { typed: '  ' } });
    expect(empty.back).toBeUndefined();
    const graded = await post('/api/grade-interactive', { exerciseId: cards.typed.id, answer: { typed: 'stateless' } });
    expect(graded).toMatchObject({ pass: false, back: cards.typed.back });
  });

  it('fails TypeScript code with suppression comments before grading it', async () => {
    for (const directive of ['// @ts-nocheck', '// @ts-ignore', '// @ts-expect-error']) {
      const result = await post('/api/grade', { exerciseId: fresh.ts.id, code: `${directive}\nexport const f = (x: number): string => x;` });
      expect(result.pass).toBe(false);
      expect(result.results).toHaveLength(1);
      expect(result.results[0].message).toMatch(/TypeScript suppression comments are not allowed in graded exercises/);
      expect(result.stdout).toBeUndefined(); // the grader never ran
    }
  });

  it('counts a pass soon after viewing the solution of solved work as assisted, whatever the client says', async () => {
    expect((await quizAt(mixed.quiz, true))).toMatchObject({ pass: true, mastery: 'independent' });
    await post('/api/reveal', { exerciseId: mixed.quiz.id });
    await quizAt(mixed.quiz, true, { assisted: false });
    const last = apiDb.prepare('SELECT assisted FROM submissions WHERE exercise_id = ? ORDER BY id DESC LIMIT 1').get(mixed.quiz.id);
    expect(last.assisted).toBe(1);
  });
});
