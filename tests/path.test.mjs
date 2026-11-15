import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { spawn } from 'node:child_process';
import {
  PATHS, PREREQS, MAIN_PATH_ID, IN_FLIGHT_COURSE_IDS,
  findPrereqCycle, nextInCatalog, nextInPath, pathById, pathProgress, pathsIncluding, recommendNext,
  lessonComplete, courseComplete, pathLessonProgress, LESSON_COMPLETE_SHARE,
} from '../shared/paths.ts';

// Build files are named <course id>.json, so the catalog's ids come from the file names alone.
const builtIds = fs.readdirSync(path.resolve('content/build')).filter((file) => file.endsWith('.json')).map((file) => file.slice(0, -5));
const known = new Set([...builtIds, ...IN_FLIGHT_COURSE_IDS]);

describe('learning path data', () => {
  it('references only built or in-flight courses', () => {
    const referenced = [...PATHS.flatMap((p) => p.steps.map((step) => step.courseId)), ...Object.keys(PREREQS), ...Object.values(PREREQS).flat()];
    expect([...new Set(referenced)].filter((id) => !known.has(id))).toEqual([]);
  });

  it('has four well-formed paths with the main spine at 25-30 required courses', () => {
    expect(PATHS.map((p) => p.id)).toEqual(['job-ready', 'interview-sprint', 'working-engineer', 'senior-design']);
    expect(pathById(MAIN_PATH_ID)).toBe(PATHS[0]);
    for (const p of PATHS) {
      const ids = p.steps.map((step) => step.courseId);
      expect(new Set(ids).size, `${p.id} repeats a course`).toBe(ids.length);
      expect(p.title && p.blurb && p.audience).toBeTruthy();
      expect(p.estWeeks).toBeGreaterThan(0);
      expect(p.steps[0].optional, `${p.id} must start with a required step`).toBeFalsy();
    }
    const required = PATHS[0].steps.filter((step) => !step.optional).length;
    expect(required).toBeGreaterThanOrEqual(25);
    expect(required).toBeLessThanOrEqual(30);
    // Every in-flight course is on at least one path.
    for (const id of IN_FLIGHT_COURSE_IDS) expect(pathsIncluding(id).length, id).toBeGreaterThan(0);
    // The architecture-interviews courses (55-62) are all on the senior path.
    const senior = pathById('senior-design').steps.map((step) => step.courseId);
    for (const id of ['design-leveling', 'architecture-decisions', 'distributed-data', 'production-architecture', 'security-architecture', 'architecture-evolution', 'design-follow-ups', 'design-mock-loops'])
      expect(senior).toContain(id);
  });

  it('orders each path so a required step never precedes a required step it builds on', () => {
    for (const p of PATHS) {
      const position = new Map(p.steps.map((step, index) => [step.courseId, index]));
      const requiredIds = new Set(p.steps.filter((step) => !step.optional).map((step) => step.courseId));
      for (const step of p.steps) {
        if (step.optional) continue;
        for (const need of PREREQS[step.courseId] ?? []) {
          if (requiredIds.has(need)) expect(position.get(need), `${p.id}: ${need} should come before ${step.courseId}`).toBeLessThan(position.get(step.courseId));
        }
      }
    }
  });

  it('gives every course after the first a short, acyclic prerequisite list', () => {
    expect([...known].filter((id) => id !== 'js-fundamentals' && !PREREQS[id])).toEqual([]);
    expect(PREREQS['js-fundamentals']).toBeUndefined();
    for (const [id, needs] of Object.entries(PREREQS)) {
      expect(needs.length, id).toBeGreaterThanOrEqual(1);
      expect(needs.length, id).toBeLessThanOrEqual(3);
      expect(new Set(needs).size, id).toBe(needs.length);
      expect(needs, id).not.toContain(id);
    }
    expect(findPrereqCycle()).toBeNull();
    expect(findPrereqCycle({ a: ['b'], b: ['c'], c: ['a'] })).toEqual(['a', 'b', 'c', 'a']);
  });

  it('picks the next step: required before optional, skipping completed and unloaded courses', () => {
    const sample = { id: 's', title: 's', blurb: '', audience: '', estWeeks: 1, steps: [{ courseId: 'a' }, { courseId: 'opt', optional: true }, { courseId: 'ghost' }, { courseId: 'b' }] };
    const loaded = (id) => id !== 'ghost';
    expect(nextInPath(sample, [], loaded).courseId).toBe('a');
    expect(nextInPath(sample, ['a'], loaded).courseId).toBe('b');
    expect(nextInPath(sample, new Set(['a', 'b']), loaded).courseId).toBe('opt');
    expect(nextInPath(sample, ['a', 'b', 'opt'], loaded)).toBeNull();
    expect(nextInPath(sample, ['a'])?.courseId).toBe('ghost'); // Without a catalog every id counts as loaded.
    expect(pathProgress(sample, ['a', 'opt'], loaded)).toEqual({ total: 3, done: 2, requiredTotal: 2, requiredDone: 1 });
  });

  it('defines completion as learned: 80% of a lesson with its challenge, labs excluded, path progress in lessons', () => {
    expect(LESSON_COMPLETE_SHARE).toBe(0.8);
    expect(lessonComplete({ total: 12, solved: 10, challenges: 1, challengesSolved: 1 })).toBe(true); // 10/12 ≥ 9.6
    expect(lessonComplete({ total: 12, solved: 9, challenges: 0, challengesSolved: 0 })).toBe(false);
    expect(lessonComplete({ total: 12, solved: 12, challenges: 2, challengesSolved: 1 })).toBe(false);
    expect(lessonComplete({ total: 0, solved: 0, challenges: 0, challengesSolved: 0 })).toBe(false);
    expect(lessonComplete({ total: 3, solved: 0, challenges: 1, challengesSolved: 0, testedOut: true })).toBe(true);
    expect(courseComplete([{ lab: false, complete: true }, { lab: true, complete: false }])).toBe(true);
    expect(courseComplete([{ lab: true, complete: true }])).toBe(false);
    const sample = { id: 's', title: 's', blurb: '', audience: '', estWeeks: 1, steps: [{ courseId: 'a' }, { courseId: 'opt', optional: true }, { courseId: 'ghost' }, { courseId: 'b' }] };
    const counts = { a: { done: 3, total: 10 }, opt: { done: 5, total: 5 }, b: { done: 0, total: 4 } };
    expect(pathLessonProgress(sample, (id) => counts[id])).toEqual({ lessonsDone: 3, lessonsTotal: 14 });
  });

  it('falls back to track order plus prerequisites when no path step is left', () => {
    const catalog = [
      { id: 'interview-coding', order: 51, track: 'interview' },
      { id: 'algorithms', order: 18 },
      { id: 'js-fundamentals', order: 1 },
      { id: 'arrays-objects', order: 2 },
    ];
    expect(recommendNext(MAIN_PATH_ID, catalog, [])).toMatchObject({ courseId: 'js-fundamentals', reason: 'path', pathId: MAIN_PATH_ID });
    // Both main-path courses done: the catalog walk takes over, core/electives before the interview track.
    expect(recommendNext(MAIN_PATH_ID, catalog, ['js-fundamentals', 'arrays-objects'])).toMatchObject({ courseId: 'algorithms', reason: 'catalog', pathId: null });
    // A course whose loaded prerequisite is unfinished is passed over while a ready one exists.
    expect(nextInCatalog([{ id: 'arrays-objects', order: 2 }, { id: 'js-fundamentals', order: 3 }], [])).toBe('js-fundamentals');
    expect(recommendNext('no-such-path', catalog, catalog.map((course) => course.id))).toBeNull();
  });
});

// ---- API behaviour against a real server with a scratch catalog and database ----

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-path-test-'));
const build = path.join(scratch, 'content');
fs.mkdirSync(build);
const exercise = (course, lesson, slug) => ({
  id: `${course}/m1/${lesson}/${slug}`, type: 'output', title: slug, prompt: `Predict the output of ${slug}.`,
  difficulty: 1, xp: 10, hints: [], explanation: 'Addition.', code: 'console.log(2 + 2);', expected: '4',
});
const course = (id, order, title, extra = {}) => ({
  id, order, title, description: `${title} fixture`, ...extra,
  modules: [{ id: 'm1', title: 'Module', lessons: [
    { id: 'l1', title: `${title} lesson 1`, explanation: 'First.', exercises: [exercise(id, 'l1', 'a'), exercise(id, 'l1', 'b')] },
    { id: 'l2', title: `${title} lesson 2`, explanation: 'Second.', exercises: [exercise(id, 'l2', 'a')] },
  ] }],
});
// Real ids so the shipped paths apply. Most path steps (functions-deep, ...) are deliberately absent.
const fixtures = [
  course('js-fundamentals', 1, 'JS Fundamentals'),
  course('arrays-objects', 2, 'Arrays and Objects'),
  course('git-workflow', 43, 'Git', { track: 'tooling' }),
  course('off-path-extra', 90, 'Off-path extra', { track: 'electives' }),
];
for (const fixture of fixtures) fs.writeFileSync(path.join(build, `${fixture.id}.json`), JSON.stringify(fixture));
const exerciseIds = (id) => fixtures.find((fixture) => fixture.id === id).modules.flatMap((mod) => mod.lessons.flatMap((lesson) => lesson.exercises.map((ex) => ex.id)));

describe('GET /api/path', () => {
  let server;
  let base;
  beforeAll(async () => {
    const free = (port) => new Promise((resolve) => {
      const probe = net.createServer();
      probe.once('error', () => resolve(false));
      probe.listen(port, '127.0.0.1', () => probe.close(() => resolve(true)));
    });
    let port = 0;
    for (let candidate = 8121; candidate <= 8129 && !port; candidate++) if (await free(candidate)) port = candidate;
    if (!port) throw new Error('No free port in 8121-8129');
    base = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
      env: { ...process.env, PORT: String(port), BOOTFORGE_HOST: '', BOOTFORGE_DATA: path.join(scratch, 'data'), BOOTFORGE_CONTENT: build }, stdio: 'pipe',
    });
    let logs = '';
    server.stdout.on('data', (chunk) => { logs += String(chunk); });
    server.stderr.on('data', (chunk) => { logs += String(chunk); });
    // Cold startup routinely takes over 10 seconds on Windows, so poll against a wall-clock deadline.
    const deadline = Date.now() + 150000;
    while (Date.now() < deadline) {
      try { if ((await fetch(`${base}/api/health`)).ok) return; } catch {}
      if (server.exitCode !== null) throw new Error(`Server exited with code ${server.exitCode}: ${logs}`);
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error(`Server did not start within 150s: ${logs}`);
  }, 180000);
  afterAll(async () => {
    if (server && server.exitCode === null) await new Promise((resolve) => { server.once('exit', resolve); server.kill(); });
    fs.rmSync(scratch, { recursive: true, force: true });
  });

  const overview = async (query = '') => {
    const response = await fetch(`${base}/api/path${query}`);
    expect(response.status).toBe(200);
    return response.json();
  };
  const solve = async (exerciseId) => {
    const response = await fetch(`${base}/api/grade-output`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ exerciseId, answer: '4' }) });
    expect((await response.json()).pass).toBe(true);
  };

  it('gives a fresh learner the first course of the main path', async () => {
    const data = await overview();
    expect(data).toMatchObject({ chosenPathId: null, effectivePathId: MAIN_PATH_ID, inProgress: [] });
    expect(data.recommendation).toMatchObject({
      reason: 'path', pathId: MAIN_PATH_ID, unmetPrereqs: [],
      course: { id: 'js-fundamentals', solved: 0, total: 3, complete: false, url: '/course/js-fundamentals' },
      lesson: { courseId: 'js-fundamentals', lessonId: 'l1', url: '/lesson/js-fundamentals/m1/l1' },
    });
    expect(data.recommendation.pathTitle).toBe(PATHS[0].title);
    expect(data.paths.map((p) => p.id)).toEqual(PATHS.map((p) => p.id));
  });

  it('tolerates path steps, path ids and course ids that are not loaded', async () => {
    const data = await overview('?path=not-a-path&course=not-a-course');
    expect(data.chosenPathId).toBeNull();
    expect(data.course).toBeUndefined();
    const main = data.paths.find((p) => p.id === MAIN_PATH_ID);
    // Every step is listed, but only the three loaded courses count.
    expect(main.steps.length).toBe(PATHS[0].steps.length);
    expect(main.steps.filter((step) => step.available).map((step) => step.courseId)).toEqual(['js-fundamentals', 'arrays-objects', 'git-workflow']);
    expect(main.steps.find((step) => step.courseId === 'functions-deep')).toMatchObject({ available: false, complete: false, total: 0 });
    expect(main).toMatchObject({ total: 3, done: 0, requiredTotal: 3, requiredDone: 0, nextCourseId: 'js-fundamentals' });
    // A chosen path with no loaded course falls back to the catalog walk instead of failing.
    const senior = await overview('?path=senior-design');
    expect(senior).toMatchObject({ chosenPathId: 'senior-design', effectivePathId: 'senior-design' });
    expect(senior.paths.find((p) => p.id === 'senior-design')).toMatchObject({ total: 0, nextCourseId: null });
    expect(senior.recommendation).toMatchObject({ reason: 'catalog', pathId: null, course: { id: 'js-fundamentals' } });
  });

  it('lists a started course as in progress with its next unsolved lesson', async () => {
    const [first, second, third] = exerciseIds('js-fundamentals');
    await solve(first);
    let data = await overview();
    expect(data.inProgress).toHaveLength(1);
    expect(data.inProgress[0]).toMatchObject({
      id: 'js-fundamentals', solved: 1, total: 3, complete: false, lessonsLeft: 2,
      nextLesson: { lessonId: 'l1', exerciseId: second, url: `/lesson/js-fundamentals/m1/l1?exercise=${encodeURIComponent(second)}` },
    });
    expect(data.inProgress[0].lastSolvedAt).toBeTruthy();
    expect(data.recommendation.course.id).toBe('js-fundamentals');
    expect(data.recommendation.lesson.exerciseId).toBe(second);

    await solve(second);
    data = await overview('?course=js-fundamentals');
    expect(data.inProgress[0]).toMatchObject({ id: 'js-fundamentals', solved: 2, lessonsLeft: 1, nextLesson: { lessonId: 'l2', exerciseId: third } });
    expect(data.course).toMatchObject({ id: 'js-fundamentals', complete: false, solved: 2, total: 3, lessonsLeft: 1, prereqs: [] });
    expect(data.course.remainingLessons).toMatchObject([{ lessonId: 'l2', left: 1 }]);

    // Several courses can be resumable at once, most recently worked on first.
    await solve(exerciseIds('git-workflow')[0]);
    data = await overview();
    expect(data.inProgress.map((item) => item.id).sort()).toEqual(['git-workflow', 'js-fundamentals']);
    expect(data.inProgress.find((item) => item.id === 'git-workflow').nextLesson.lessonId).toBe('l1');
  });

  it('recommends past completed courses and reports completion honestly', async () => {
    await solve(exerciseIds('js-fundamentals')[2]);
    let data = await overview('?course=js-fundamentals');
    expect(data.inProgress.map((item) => item.id)).toEqual(['git-workflow']);
    expect(data.course).toMatchObject({ complete: true, solved: 3, total: 3, lessonsLeft: 0, remainingLessons: [] });
    expect(data.course.xpEarned).toBeGreaterThan(0);
    expect(data.course.paths.find((p) => p.id === MAIN_PATH_ID)).toMatchObject({ position: 1, optional: false });
    expect(data.recommendation).toMatchObject({ reason: 'path', course: { id: 'arrays-objects' }, lesson: { lessonId: 'l1' } });
    expect(data.recommendation.lesson.exerciseId).toBeUndefined(); // Untouched course: open on the lesson text.
    expect(data.paths.find((p) => p.id === MAIN_PATH_ID)).toMatchObject({ done: 1, requiredDone: 1, nextCourseId: 'arrays-objects' });

    const detail = (await overview('?course=arrays-objects')).course;
    expect(detail.prereqs).toEqual([{ id: 'js-fundamentals', title: 'JS Fundamentals', complete: true }]);

    for (const id of exerciseIds('arrays-objects')) await solve(id);
    data = await overview();
    // functions-deep and the other unloaded steps are skipped; git-workflow is the next loaded step.
    expect(data.recommendation).toMatchObject({ reason: 'path', course: { id: 'git-workflow', solved: 1 } });

    for (const id of exerciseIds('git-workflow').slice(1)) await solve(id);
    data = await overview();
    expect(data.inProgress).toEqual([]);
    expect(data.paths.find((p) => p.id === MAIN_PATH_ID)).toMatchObject({ done: 3, total: 3, nextCourseId: null });
    expect(data.recommendation).toMatchObject({ reason: 'catalog', pathId: null, pathTitle: null, course: { id: 'off-path-extra' } });

    for (const id of exerciseIds('off-path-extra')) await solve(id);
    expect((await overview()).recommendation).toBeNull();
  });

  it('counts path progress in lessons and stores the chosen path on the server', async () => {
    const data = await overview();
    // Every fixture lesson is solved by now: 3 loaded required courses x 2 lessons.
    expect(data.paths.find((p) => p.id === MAIN_PATH_ID)).toMatchObject({ lessonsDone: 6, lessonsTotal: 6 });
    expect(data.recommendation).toBeNull();
    const choose = (body) => fetch(`${base}/api/path/choice`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    expect((await choose({ pathId: 'nope' })).status).toBe(400);
    expect(await (await choose({ pathId: 'senior-design' })).json()).toEqual({ pathId: 'senior-design' });
    expect((await overview()).chosenPathId).toBe('senior-design');
    // The one-time browser migration never overwrites a stored choice.
    expect(await (await choose({ pathId: 'interview-sprint', migrate: true })).json()).toEqual({ pathId: 'senior-design' });
    // An explicit ?path= still wins for one request, and the choice is part of the export.
    expect((await overview('?path=job-ready')).chosenPathId).toBe('job-ready');
    const exported = await (await fetch(`${base}/api/export`)).json();
    expect(exported.tables.learning_state.find((row) => row.key === 'path')).toMatchObject({ value_json: '"senior-design"' });
    expect(await (await choose({ pathId: null })).json()).toEqual({ pathId: null });
  });
});
