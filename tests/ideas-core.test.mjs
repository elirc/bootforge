// Key ideas (k1): server/ideas-core.mjs, the retrieve() helper, the seeds builder and the LOW tell.
import { describe, it, expect } from 'vitest';
import {
  indexIdeas, ideaErrors, serveIdea, checkpointSet, courseReviewSet, warmupSet, ideaStateOf, emptyLearner, learnerUpTo,
  formatOf, missingFormats, verifies, isTransfer, RETENTION, WEIGHT, RETIRE, MASTERED_INTERVAL_DAYS,
} from '../server/ideas-core.mjs';
import { retrieve, quiz, spotEx, codeEx, outputEx, writtenEx, stepsEx, estimateEx } from '../content/src/_lib.mjs';
import { tellProblems, tellFlags } from '../tools/tells.mjs';
import { buildSeeds } from '../tools/key-ideas.mjs';

// ---- Fixture: two courses, `next` has `base` as prerequisite, plus an archived `old` ----

const ex = (id, type, tier, extra = {}) => ({
  id, type, tier, difficulty: 1, xp: 10, title: id.split('/').pop(), prompt: 'p', explanation: 'e',
  ...(type === 'quiz' ? { options: ['a', 'b', 'c'], answerIndex: 0 } : {}), ...extra,
});
const lessonOf = (cid, mid, lid, specs, title = lid) => ({
  id: lid, title, explanation: 'x'.repeat(120),
  exercises: specs.map(([slug, type, tier, extra]) => ex(`${cid}/${mid}/${lid}/${slug}`, type, tier, extra)),
});

function fixtureCourses() {
  const base = { id: 'base', title: 'Base', order: 1, prerequisites: [], modules: [
    { id: 'm1', title: 'Basics', lessons: [
      lessonOf('base', 'm1', 'b1', [['c1', 'code', 'core'], ['q1', 'quiz', 'core'], ['o1', 'output', 'core'], ['w1', 'written', 'core'], ['c2', 'code', 'extra'], ['s1', 'spot', 'extra'], ['f1', 'flashcard', 'extra']]),
      lessonOf('base', 'm1', 'b2', [['c1', 'code', 'core'], ['q1', 'quiz', 'core'], ['o1', 'output', 'core'], ['q2', 'quiz', 'extra']]),
    ] },
  ] };
  const next = { id: 'next', title: 'Next', order: 2, prerequisites: ['base'], modules: [
    { id: 'm1', title: 'Core', lessons: [
      lessonOf('next', 'm1', 'warmup-bridge', [['wq', 'quiz', 'core'], ['wq2', 'quiz', 'core', { retrieves: 'base/m1/beta' }]]),
      lessonOf('next', 'm1', 'n1', [['c1', 'code', 'core'], ['q1', 'quiz', 'core'], ['o1', 'output', 'core'], ['w1', 'written', 'core'], ['c2', 'code', 'extra'], ['s1', 'spot', 'extra'], ['f1', 'flashcard', 'extra'], ['q2', 'quiz', 'extra']]),
      lessonOf('next', 'm1', 'n2', [['c1', 'code', 'core'], ['q1', 'quiz', 'core'], ['s1', 'spot', 'core'], ['o2', 'output', 'extra'], ['c2', 'code', 'extra'], ['q2', 'quiz', 'extra', { retrieves: 'base/m1/alpha' }]], 'Alpha twist'),
      lessonOf('next', 'm1', 'n3', [['c1', 'code', 'core'], ['q1', 'quiz', 'core'], ['o1', 'output', 'core'], ['r1', 'review', 'extra'], ['b1', 'branch', 'extra']], 'Alpha again'),
    ] },
    { id: 'm2', title: 'More', lessons: [
      lessonOf('next', 'm2', 'n4', [['c1', 'code', 'core'], ['q1', 'quiz', 'core'], ['o1', 'output', 'core'], ['w1', 'written', 'core'], ['q2', 'quiz', 'extra'], ['c2', 'code', 'extra']]),
    ] },
    { id: 'practice-lab', title: 'Practice Lab', lessons: [
      lessonOf('next', 'practice-lab', 'deck', [['f1', 'flashcard', 'extra'], ['p1', 'parsons', 'extra']]),
    ] },
  ] };
  const old = { id: 'old', title: 'Old', order: 3, prerequisites: [], archived: { reason: 'gone', replacedBy: [] }, modules: [
    { id: 'm1', title: 'Old', lessons: [lessonOf('old', 'm1', 'o1', [['q1', 'quiz', 'core'], ['o1', 'output', 'core'], ['c1', 'code', 'core']])] },
  ] };
  return [base, next, old];
}

const idea = (id, priority, kind, lessons, exercises, extra = {}) => ({
  id, idea: `Idea ${id}.`, why: `Why ${id}.`, priority, kind, lessons, exercises, laterCourses: [], ...extra,
});
const B = (s) => `base/m1/${s}`;
const N1 = (s) => `next/m1/${s}`;
const N2 = (s) => `next/m2/${s}`;
function fixtureFiles() {
  return [
    { course: 'base', modules: { m1: [
      idea(B('alpha'), 1, 'pattern', [B('b1')], [B('b1/c1'), B('b1/q1'), B('b1/o1'), B('b1/c2'), B('b1/s1'), B('b1/w1')], { sig: 'alpha', laterCourses: ['next'] }),
      idea(B('beta'), 1, 'judgement', [B('b2')], [B('b2/q1'), B('b2/o1'), B('b2/q2')]),
      idea(B('gamma'), 2, 'concept', [B('b1'), B('b2')], [B('b2/c1'), B('b1/f1'), B('b1/w1')]),
    ] } },
    { course: 'next', modules: {
      m1: [
        idea(N1('one'), 1, 'pattern', [N1('n1')], [N1('n1/c1'), N1('n1/q1'), N1('n1/o1'), N1('n1/c2'), N1('n1/s1'), N1('n1/w1')]),
        idea(N1('two'), 1, 'judgement', [N1('n2')], [N1('n2/q1'), N1('n2/s1'), N1('n2/o2'), N1('n2/c1')]),
        idea(N1('three'), 2, 'concept', [N1('n3')], [N1('n3/q1'), N1('n3/o1'), N1('n3/r1'), N1('n3/b1')]),
        idea(N1('four'), 3, 'concept', [N1('n1'), N1('n3')], [N1('n1/q2'), N1('n3/c1'), N1('n1/f1')]),
      ],
      m2: [
        idea(N2('five'), 1, 'pattern', [N2('n4')], [N2('n4/c1'), N2('n4/q1'), N2('n4/o1'), N2('n4/w1')]),
        idea(N2('six'), 2, 'concept', [N2('n4')], [N2('n4/q2'), N2('n4/o1')]),
        idea(N2('seven'), 2, 'judgement', [N2('n4')], [N2('n4/c2'), N2('n4/q1')]),
      ],
    } },
  ];
}
const build = (files = fixtureFiles(), courses = fixtureCourses(), sites = {}) => indexIdeas(files, courses, sites);
const clone = (x) => JSON.parse(JSON.stringify(x));
const ideaOf = (files, id) => files.flatMap((f) => Object.values(f.modules).flat()).find((i) => i.id === id);
const typeOf = (index, exId) => index.exercises.get(exId).ex.type;

// ---- Index ----

describe('indexIdeas', () => {
  it('indexes ideas by id, lesson, module and exercise, and derives retrieval sites', () => {
    const index = build(undefined, undefined, {
      projects: [{ id: 'proj', steps: [{ id: 's1', keyIdeas: [N1('one'), 'old/alias/id'] }, { id: 's2' }] }],
      mocks: [{ id: 'case', keyIdeas: [B('beta')], followUps: [{ id: 'f', idea: N2('five') }], contrast: { deltas: [{ idea: N2('five') }] } }],
    });
    expect(index.byId.size).toBe(10);
    expect(index.byModule.get('next/m1').map((i) => i.id)).toEqual([N1('one'), N1('two'), N1('three'), N1('four')]);
    expect(index.byLesson.get(N1('n3')).map((i) => i.id)).toEqual([N1('three'), N1('four')]);
    // n2/q2 retrieves alpha: it joins alpha's pool and is a site.
    expect(index.poolOf(B('alpha'))).toContain(N1('n2/q2'));
    expect(index.byExercise.get(N1('n2/q2')).map((i) => i.id)).toEqual([B('alpha')]);
    expect(index.sitesOf(B('alpha')).map((s) => s.kind)).toEqual(['exercise']);
    expect(index.sitesOf(N1('one'))).toEqual([expect.objectContaining({ kind: 'project', ref: 'project:proj/s1' })]);
    expect(index.sitesOf(N2('five'))).toHaveLength(1); // follow-up and delta of one case count once
    expect(index.sitesOf(B('beta')).map((s) => s.kind).sort()).toEqual(['exercise', 'mock']);
    expect(index.unknownSites).toEqual([expect.objectContaining({ id: 'old/alias/id', kind: 'project' })]);
    expect(index.prerequisitesOf('next')).toEqual(['base']);
  });
  it('resolves aliases everywhere an id is accepted', () => {
    const files = fixtureFiles();
    ideaOf(files, N1('one')).aliases = ['gone/m1/old-one'];
    const index = build(files);
    expect(index.resolve('gone/m1/old-one')).toBe(N1('one'));
    expect(index.get('gone/m1/old-one').id).toBe(N1('one'));
    expect(index.poolOf('gone/m1/old-one')).toEqual(index.poolOf(N1('one')));
  });
});

// ---- Generated sets ----

describe('checkpointSet', () => {
  it('builds 5 items: 4 own ideas + 1 interleaved, with code, prediction and judgement, no cards or written', () => {
    const index = build();
    const set = checkpointSet(index, 'next', 'm1', learnerUpTo(index, 'next', 'm1'));
    expect(set).toMatchObject({ kind: 'checkpoint', courseId: 'next', moduleId: 'm1', available: true });
    expect(set.items).toHaveLength(5);
    const fmts = set.items.map((item) => formatOf(index.exercises.get(item.exerciseId).ex));
    expect(fmts).toContain('code');
    expect(fmts).toContain('predict');
    expect(fmts).toContain('judge');
    expect(fmts).not.toContain('written');
    expect(fmts).not.toContain('card');
    expect(missingFormats(index, set)).toEqual([]);
    expect(new Set(set.items.map((i) => i.exerciseId)).size).toBe(5);
    expect(set.items.filter((i) => i.interleaved)).toEqual([expect.objectContaining({ ideaId: expect.stringMatching(/^base\//) })]);
    expect(new Set(set.items.filter((i) => !i.interleaved).map((i) => i.ideaId))).toEqual(new Set([N1('one'), N1('two'), N1('three'), N1('four')]));
    for (const item of set.items) expect(item.mode).toBe(typeOf(index, item.exerciseId) === 'code' ? 'recode' : 'check');
    expect(set.minutes).toBeGreaterThan(0);
  });
  it('never leaks an unsolved core item of a later lesson, and stays locked until the module is done', () => {
    const index = build();
    const learner = learnerUpTo(index, 'next'); // all of base
    for (const lp of [N1('warmup-bridge'), N1('n1')]) {
      learner.completeLessons.add(lp);
      for (const e of index.lessons.get(lp).lesson.exercises) if (e.tier === 'core') learner.solved.add(e.id);
    }
    const set = checkpointSet(index, 'next', 'm1', learner);
    expect(set.available).toBe(false);
    expect(set.reason).toMatch(/Finish/);
    for (const item of set.items) {
      const info = index.exercises.get(item.exerciseId);
      expect([N1('n2'), N1('n3')]).not.toContain(info.lesson);
      if (info.ex.tier === 'core') expect(learner.solved.has(item.exerciseId)).toBe(true);
    }
  });
  it('takes a 6th item when the module has 5 or more priority-1 ideas', () => {
    const files = fixtureFiles();
    for (const id of [N1('three'), N1('four')]) ideaOf(files, id).priority = 1;
    files[1].modules.m1.push(idea(N1('eight'), 1, 'concept', [N1('n3')], [N1('n3/r1'), N1('n3/b1'), N1('n1/s1')]));
    const index = build(files);
    const set = checkpointSet(index, 'next', 'm1', learnerUpTo(index, 'next', 'm1'));
    expect(set.items).toHaveLength(6);
  });
  it('is unavailable for a module without ideas', () => {
    const index = build();
    expect(checkpointSet(index, 'base', 'nope', emptyLearner())).toMatchObject({ available: false, items: [] });
  });
});

describe('courseReviewSet', () => {
  it('has 8-10 items: priority-1 ideas topped up, 2+ code, exactly one explain-back, 2 interleaved from prerequisites', () => {
    const index = build();
    const set = courseReviewSet(index, 'next', learnerUpTo(index, 'next', '*'));
    expect(set.available).toBe(true);
    expect(set.items.length).toBeGreaterThanOrEqual(8);
    expect(set.items.length).toBeLessThanOrEqual(10);
    const types = set.items.map((item) => typeOf(index, item.exerciseId));
    expect(types.filter((t) => t === 'written')).toHaveLength(1);
    expect(set.items.find((item) => typeOf(index, item.exerciseId) === 'written').mode).toBe('self-check');
    expect(types.filter((t) => t === 'code').length).toBeGreaterThanOrEqual(2);
    expect(types).not.toContain('flashcard');
    const inter = set.items.filter((item) => item.interleaved);
    expect(inter).toHaveLength(2);
    for (const item of inter) expect(item.ideaId.startsWith('base/')).toBe(true);
    for (const id of [N1('one'), N1('two'), N2('five')]) expect(set.items.some((item) => item.ideaId === id)).toBe(true);
    expect(new Set(set.items.map((i) => i.exerciseId)).size).toBe(set.items.length);
  });
  it('is locked until every teaching lesson of the course is complete', () => {
    const index = build();
    expect(courseReviewSet(index, 'next', learnerUpTo(index, 'next', 'm1')).available).toBe(false);
  });
});

describe('warmupSet', () => {
  it('retrieves up to 4 studied prerequisite ideas', () => {
    const index = build();
    const set = warmupSet(index, 'next', learnerUpTo(index, 'next'));
    expect(set).toMatchObject({ kind: 'warmup', courseId: 'next', available: true, title: 'Retrieve from course 1' });
    expect(set.items.length).toBeGreaterThan(0);
    expect(set.items.length).toBeLessThanOrEqual(4);
    for (const item of set.items) {
      expect(item.ideaId.startsWith('base/')).toBe(true);
      expect(['written', 'flashcard']).not.toContain(typeOf(index, item.exerciseId));
    }
  });
  it('is skipped when every source idea is mastered', () => {
    const index = build();
    const learner = learnerUpTo(index, 'next');
    for (const id of [B('alpha'), B('beta'), B('gamma')]) learner.mastered.add(id);
    expect(warmupSet(index, 'next', learner)).toMatchObject({ available: false, items: [], reason: "You're set: 3/3 ideas from course 1 are mastered." });
  });
  it('leaves learners with no history to the authored warm-up lesson', () => {
    const index = build();
    const set = warmupSet(index, 'next', emptyLearner());
    expect(set.available).toBe(false);
    expect(set.reason).toMatch(/warm-up lesson/);
  });
});

// ---- serveIdea ----

describe('serveIdea', () => {
  const baseLearner = (index, { solveCore = true } = {}) => {
    const learner = emptyLearner(7);
    for (const lp of [B('b1'), B('b2')]) {
      learner.completeLessons.add(lp);
      if (solveCore) for (const e of index.lessons.get(lp).lesson.exercises) if (e.tier === 'core') learner.solved.add(e.id);
    }
    return learner;
  };
  it('step 0 is a non-code check; step 1 is a blank-editor code item for pattern ideas', () => {
    const index = build();
    const learner = baseLearner(index);
    const first = serveIdea(B('alpha'), index, learner, 0);
    expect(first.mode).toBe('check');
    expect(['code', 'written', 'flashcard']).not.toContain(typeOf(index, first.exerciseId));
    const second = serveIdea(B('alpha'), index, learner, 1);
    expect(second.mode).toBe('recode');
    expect(typeOf(index, second.exerciseId)).toBe('code');
  });
  it('rotates away from the item served last time', () => {
    const index = build();
    const learner = baseLearner(index);
    learner.lastServed.set(B('alpha'), B('b1/c1'));
    expect(serveIdea(B('alpha'), index, learner, 1).exerciseId).toBe(B('b1/c2'));
    learner.lastServed.set(B('alpha'), B('b1/c2'));
    expect(serveIdea(B('alpha'), index, learner, 1).exerciseId).toBe(B('b1/c1'));
  });
  it('never serves an unsolved core item', () => {
    const index = build();
    const learner = baseLearner(index, { solveCore: false });
    for (let step = 0; step < 6; step++) {
      const served = serveIdea(B('alpha'), index, learner, step);
      expect(index.exercises.get(served.exerciseId).ex.tier).not.toBe('core');
    }
  });
  it('later steps prefer an item from another studied course (spiral credit)', () => {
    const index = build();
    const learner = baseLearner(index);
    learner.completeLessons.add(N1('n2'));
    expect(serveIdea(B('alpha'), index, learner, 2).exerciseId).toBe(N1('n2/q2'));
    expect(serveIdea(B('alpha'), index, learner, 3).exerciseId).toBe(N1('n2/q2'));
  });
  it('serves an all-written idea as a self-check card, and null when nothing is servable', () => {
    const files = fixtureFiles();
    ideaOf(files, B('gamma')).exercises = [B('b1/w1'), B('b1/f1')];
    const index = build(files);
    expect(serveIdea(B('gamma'), index, baseLearner(index), 0)).toEqual({ exerciseId: B('b1/w1'), mode: 'self-check' });
    expect(serveIdea(B('alpha'), index, emptyLearner(), 0)).toBeNull();
    expect(serveIdea('no/such/idea', index, emptyLearner(), 0)).toBeNull();
  });
});

// ---- States and tables ----

describe('ideaStateOf and the tables', () => {
  it('applies the spec 4.6 rules', () => {
    expect(ideaStateOf({})).toBe('new');
    expect(ideaStateOf({ hasItem: true })).toBe('learning');
    expect(ideaStateOf({ hasItem: true, verified: true, maxClearedIntervalDays: 29 })).toBe('verified');
    expect(ideaStateOf({ hasItem: true, verified: true, maxClearedIntervalDays: MASTERED_INTERVAL_DAYS })).toBe('mastered');
    expect(ideaStateOf({ hasItem: true, maxClearedIntervalDays: 90 })).toBe('learning'); // reviews alone never verify
    expect(ideaStateOf({ hasItem: true, verified: true, maxClearedIntervalDays: 40, lastAgain: true })).toBe('slipping');
    expect(ideaStateOf({ hasItem: true, verified: true, intervalDays: 10, overdueDays: 21 })).toBe('slipping');
    expect(ideaStateOf({ hasItem: true, verified: true, intervalDays: 10, overdueDays: 20 })).toBe('verified');
  });
  it('verifies pattern ideas only with code, never assisted', () => {
    expect(verifies({ kind: 'pattern' }, { type: 'quiz' })).toBe(false);
    expect(verifies({ kind: 'pattern' }, { type: 'code' })).toBe(true);
    expect(verifies({ kind: 'pattern' }, { type: 'code' }, { assisted: true })).toBe(false);
    expect(verifies({ kind: 'concept' }, { type: 'quiz' })).toBe(true);
    expect(verifies({ kind: 'concept' }, { type: 'written' })).toBe(false);
  });
  it('counts a later course, a project or a mock as transfer', () => {
    const index = build();
    expect(isTransfer(index, B('alpha'), N1('n2/q2'))).toBe(true);
    expect(isTransfer(index, B('alpha'), B('b1/c2'))).toBe(false);
    expect(isTransfer(index, B('alpha'), 'project:task-api/auth')).toBe(true);
    expect(isTransfer(index, B('alpha'), { kind: 'mock', ref: 'mock:billing' })).toBe(true);
  });
  it('publishes the priority tables', () => {
    expect(RETENTION).toEqual({ 1: 0.9, 2: 0.85, 3: 0.8 });
    expect(WEIGHT).toEqual({ 1: 1.5, 2: 1.0, 3: 0.6 });
    expect(RETIRE[1]).toEqual({ passes: 2, minIntervalDays: 60 });
    expect(RETIRE[3]).toEqual({ passes: 1, minIntervalDays: 21 });
  });
});

// ---- Validator ----

describe('ideaErrors', () => {
  const run = (mutate, { courseId = 'next', courses = fixtureCourses(), sites = {}, foreignIds } = {}) => {
    const files = fixtureFiles();
    mutate?.(files, courses);
    const index = indexIdeas(files, courses, sites);
    return ideaErrors(index, courses, { courseId, ...(foreignIds ? { foreignIds } : {}) });
  };
  const has = (list, text) => expect(list.some((line) => line.includes(text)), `${text}\n  in:\n${list.join('\n')}`).toBe(true);

  it('passes the fixture with only expected warnings', () => {
    const { errors, warnings } = run();
    expect(errors).toEqual([]);
    has(warnings, `${N1('one')}: priority-1 idea has no later retrieval site`);
    expect(run(undefined, { courseId: 'base' }).errors).toEqual([]);
  });
  it('schema and enums', () => {
    const { errors } = run((files) => {
      Object.assign(ideaOf(files, N1('one')), { priority: 4, audit: {} });
      ideaOf(files, N1('two')).kind = 'rule';
      ideaOf(files, N1('three')).why = '';
      ideaOf(files, N1('four')).sig = '(';
    });
    has(errors, 'priority must be 1, 2 or 3');
    has(errors, 'unknown field audit');
    has(errors, 'kind must be');
    has(errors, 'why must be');
    has(errors, 'sig is not a valid regex');
  });
  it('duplicate ids and aliases', () => {
    const { errors } = run((files) => {
      files[1].modules.m1.push(clone(ideaOf(files, N1('one'))));
      ideaOf(files, N1('two')).aliases = [N1('three')];
    });
    has(errors, `${N1('one')}: duplicate key idea id`);
    has(errors, `alias ${N1('three')} is already an id`);
  });
  it('id prefix that does not match its place', () => {
    has(run((files) => { ideaOf(files, N2('seven')).id = N1('seven'); }).errors, 'id prefix does not match');
  });
  it('unknown course, module, lesson and exercise', () => {
    const r = run((files) => {
      files[1].modules.zzz = files[1].modules.m2;
      delete files[1].modules.m2;
      ideaOf(files, N1('one')).lessons = [N1('nope')];
      ideaOf(files, N1('two')).exercises.push(N1('n2/ghost'));
      ideaOf(files, N1('three')).laterCourses = ['nowhere', 'base/zz'];
    });
    has(r.errors, 'unknown module zzz');
    has(r.errors, `unknown lesson ${N1('nope')}`);
    has(r.errors, `unknown exercise ${N1('n2/ghost')}`);
    has(r.errors, 'laterCourses nowhere: unknown course');
    has(r.errors, 'unknown module base/zz');
    has(run((files) => { files.push({ course: 'ghost', modules: {} }); }, { courseId: 'ghost' }).errors, 'unknown course ghost');
    has(run((files) => { ideaOf(files, N1('one')).laterCourses = ['project:nope/x']; }, { sites: { projects: [{ id: 'proj', steps: [] }], mocks: [] } }).errors, 'unknown project nope');
  });
  it('relation targets: missing, or not earlier in order', () => {
    has(run((files) => { ideaOf(files, N1('one')).retrieves = 'base/m1/missing'; }).errors, 'retrieves base/m1/missing, which is not a key idea');
    has(run((files) => { ideaOf(files, B('beta')).retrieves = N1('one'); }, { courseId: 'base' }).errors, 'not earlier in the path');
    expect(run((files) => { ideaOf(files, N1('one')).retrieves = 'seeded/m1/idea'; }, { foreignIds: new Set(['seeded/m1/idea']) }).errors).toEqual([]);
  });
  it("exercises' retrieves must resolve and point earlier", () => {
    has(run((files, courses) => { courses[1].modules[0].lessons[2].exercises[5].retrieves = 'base/m1/nope'; }).errors, `${N1('n2/q2')}: retrieves base/m1/nope, which is not a key idea`);
    has(run((files, courses) => { courses[0].modules[0].lessons[1].exercises[3].retrieves = N1('one'); }, { courseId: 'base' }).errors, 'taught later in the path');
    has(run((files, courses) => { courses[1].modules[0].lessons[1].exercises[7].retrieves = N1('one'); }).errors, 'inside its own owner lesson');
  });
  it('modules with fewer than 3 or more than 6 ideas, and teaching modules with none', () => {
    has(run((files) => { files[1].modules.m2.pop(); }).errors, '2 key ideas; a module has 3-6');
    has(run((files) => { for (let i = 0; i < 3; i++) files[1].modules.m1.push(idea(N1(`extra-${i}`), 3, 'concept', [N1('n1')], [N1('n1/q1'), N1('n1/o1')])); }).errors, '7 key ideas');
    has(run((files) => { delete files[1].modules.m2; }).errors, 'next/m2: teaching module has no key ideas');
    has(run((files) => { files[1].modules['practice-lab'] = []; }).errors, 'module has no teaching lessons');
  });
  it('priority-1 ideas need a core item, and pattern ideas core code', () => {
    has(run((files) => { ideaOf(files, N1('two')).exercises = [N1('n2/o2'), N1('n2/c2')]; }).errors, `${N1('two')}: priority-1 idea has no core item`);
    has(run((files) => { Object.assign(ideaOf(files, N1('two')), { kind: 'pattern', exercises: [N1('n2/q1'), N1('n2/s1'), N1('n2/o2')] }); }).errors, `${N1('two')}: priority-1 pattern idea has no core code item`);
  });
  it('a module needs 4 distinct servable non-written items', () => {
    has(run((files) => { for (const i of files[1].modules.m2) i.exercises = [N2('n4/w1'), N2('n4/q1')]; }).errors, 'next/m2: 1 distinct servable non-written items');
  });
  it('warnings: all written, archived target, over-mapped exercise, long idea, priority 2 without core', () => {
    const { warnings } = run((files) => {
      ideaOf(files, N2('six')).exercises = [N2('n4/w1')];
      ideaOf(files, N1('one')).laterCourses = ['old'];
      for (const id of [N1('two'), N1('three'), N1('four')]) ideaOf(files, id).exercises.push(N1('n1/q1'));
      ideaOf(files, N1('three')).idea = 'x'.repeat(201);
      ideaOf(files, N2('seven')).exercises = [N2('n4/c2')];
    });
    has(warnings, `${N2('six')}: every item is written`);
    has(warnings, 'laterCourses old: points at an archived course');
    has(warnings, `${N1('n1/q1')}: mapped to 4 key ideas`);
    has(warnings, 'idea is 201 characters');
    has(warnings, `${N2('seven')}: priority-2 idea has no core item`);
  });
  it('the re-teach detector and the warm-up bridge mapping', () => {
    const { warnings } = run();
    has(warnings, `${N1('n3')}: re-teaches ${B('alpha')}`);
    expect(warnings.some((w) => w.startsWith(`${N1('n2')}: re-teaches`))).toBe(false); // n2 has a retrieve item
    has(warnings, `${N1('warmup-bridge/wq')}: warm-up item is not mapped`);
    expect(warnings.some((w) => w.startsWith(`${N1('warmup-bridge/wq2')}:`))).toBe(false);
    // Reported from the owner's side too.
    has(run(undefined, { courseId: 'base' }).warnings, `${N1('n3')}: re-teaches ${B('alpha')}`);
  });
  it('a priority-1 idea with a retrieval site gets no site warning', () => {
    expect(run(undefined, { courseId: 'base' }).warnings.some((w) => w.startsWith(`${B('alpha')}: priority-1 idea has no later retrieval site`))).toBe(false);
  });
});

// ---- retrieve() and the passthrough ----

describe('retrieve() and retrieves passthrough', () => {
  const q = () => quiz({ slug: 'q', title: 'Pick one', prompt: 'p', options: ['a', 'b', 'c'], answer: 0, explanation: 'e' });
  it('marks a built exercise as a retrieval of an idea', () => {
    expect(retrieve('async-js/patterns/abort-signal', q())).toMatchObject({ retrieves: 'async-js/patterns/abort-signal', title: 'Retrieve: Pick one', tier: 'extra' });
    const core = quiz({ slug: 'q', title: 'Retrieve: Pick one', prompt: 'p', options: ['a', 'b'], answer: 0, explanation: 'e', tier: 'core' });
    expect(retrieve('a/b/c', core)).toMatchObject({ tier: 'core', title: 'Retrieve: Pick one' });
    expect(() => retrieve('not-an-id', q())).toThrow(/key idea id/);
    expect(() => retrieve('a/b/c', { slug: 'x' })).toThrow(/built exercise/);
  });
  it('every helper keeps an authored retrieves field', () => {
    const r = { retrieves: 'a/b/c' };
    const common = { slug: 's', title: 't', prompt: 'p', explanation: 'e', ...r };
    const built = [
      quiz({ ...common, options: ['a', 'b'], answer: 0 }),
      codeEx({ ...common, solution: 'export const a = 1;', tests: [{ name: 'n', code: 'assert.ok(true);' }] }),
      outputEx({ ...common, code: 'console.log(1)' }),
      writtenEx({ ...common, solution: 'x', rubric: [{ id: 'r', label: 'R' }] }),
      spotEx({ ...common, code: 'a\nb', bugLines: 2 }),
      stepsEx({ ...common, steps: [{ text: 'one' }, { text: 'two' }] }),
      estimateEx({ ...common, unit: 'ms', answer: 10, chain: 'c', decides: 'd' }),
    ];
    for (const ex of built) expect(ex.retrieves).toBe('a/b/c');
    expect(() => quiz({ ...common, retrieves: 'bad', options: ['a', 'b'], answer: 0 })).toThrow(/retrieves/);
    expect(quiz({ slug: 'q', prompt: 'p', options: ['a', 'b'], answer: 0, explanation: 'e' })).not.toHaveProperty('retrieves');
  });
});

// ---- Seeds ----

describe('buildSeeds', () => {
  const courses = [{ id: 'y', title: 'Y', order: 2, modules: [{ id: 'm', title: 'M', lessons: [{ id: 'l', title: 'L', exercises: [
    { id: 'y/m/l/c1', type: 'code', tier: 'core' }, { id: 'y/m/l/q1', type: 'quiz', tier: 'core' }] }] }] }];
  const a = { courses: { x: { modules: { m: [
    { id: 'x/m/a', idea: 'A.', why: 'w', priority: 1, kind: 'pattern', lessons: [], exercises: [], laterCourses: [], sig: 'a', audit: {}, mergeInto: 'y/m/b' },
    { id: 'x/m/c', idea: 'C.', why: 'w', priority: 2, kind: 'concept', lessons: [], exercises: [], laterCourses: [], audit: {}, mergeInto: 'y/n (new)' },
    { id: 'x/m/d', idea: 'D.', why: 'w', priority: 3, kind: 'concept', lessons: [], exercises: [], laterCourses: [], duplicateOf: 'x/m/e' },
    { id: 'x/m/e', idea: 'E.', why: 'w', priority: 2, kind: 'concept', lessons: [], exercises: [], laterCourses: [] },
    { id: 'x/m/f', idea: 'F.', why: 'w', priority: 3, kind: 'concept', lessons: [], exercises: [], laterCourses: [], retrieves: 'x/m/a' },
  ] } } } };
  const b = { courses: { y: { modules: { m: [
    { id: 'y/m/b', idea: 'B is a rule.', why: 'w', lessons: ['y/m/l'], exercises: ['y/m/l/c1'], laterCourses: [], retrieved: {}, from: 'z' },
    { id: 'y/m/g', idea: 'Prefer this instead of that.', why: 'w', lessons: ['y/m/l'], exercises: ['y/m/l/q1', 'y/m/l/c1'], laterCourses: [], status: 'planned' },
    { id: 'y/m/h', idea: 'H holds.', why: 'w', lessons: ['y/m/l'], exercises: ['y/m/l/q1'], laterCourses: [], exerciseMatch: 'x' },
  ] } } }, projects: {}, mocks: {} };
  it('strips reviewer fields, resolves merges into aliases and derives priority and kind for b', () => {
    const { files, notes, clashes, unresolved } = buildSeeds(a, b, courses);
    expect(clashes).toEqual([]);
    expect(unresolved).toEqual([]);
    const all = Object.fromEntries(files.flatMap((f) => Object.values(f.modules).flat()).map((i) => [i.id, i]));
    expect(all['x/m/a']).toBeUndefined();
    expect(all['x/m/d']).toBeUndefined();
    expect(all['y/m/b'].aliases).toEqual(['x/m/a']);
    expect(all['x/m/e'].aliases).toEqual(['x/m/d']);
    expect(all['x/m/c']).toBeDefined();
    expect(notes.moved).toEqual([{ id: 'x/m/c', to: 'y/n' }]);
    expect(all['x/m/f'].retrieves).toBe('y/m/b');
    expect(all['y/m/b']).toMatchObject({ priority: 1, kind: 'pattern' });
    expect(all['y/m/g']).toMatchObject({ priority: 2, kind: 'judgement' });
    expect(all['y/m/h']).toMatchObject({ priority: 2, kind: 'concept' });
    for (const i of Object.values(all)) for (const k of ['audit', 'retrieved', 'exerciseMatch', 'status', 'from', 'mergeInto', 'duplicateOf']) expect(i).not.toHaveProperty(k);
  });
});

// ---- LOW tell ----

describe('tells: LOW', () => {
  const course = (longestEvery) => ({ id: 'c', modules: [{ id: 'm', lessons: [{ id: 'l', exercises: Array.from({ length: 20 }, (_, i) => ({
    id: `c/m/l/q${i}`, type: 'quiz', options: ['aaaa', 'bbb', 'cc', i % longestEvery === 0 ? 'ddddd' : 'd'], answerIndex: 3,
  })) }] }] });
  it('flags a course whose correct option is almost never the longest', () => {
    expect(tellFlags(course(1000))).toEqual({ over: false, low: true });
    expect(tellProblems(course(1000)).join('\n')).toMatch(/LOW: only 1\/20 quizs? \(5%\)/);
    expect(tellFlags(course(4))).toEqual({ over: false, low: false }); // 5/20 = 25%
  });
});
