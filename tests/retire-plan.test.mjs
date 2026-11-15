// The retirement-plan guard (tools/retire-plan.mjs, wave 17): earlier decisions are pinned, new ids are never
// retired without --extend, kept ids stay kept, key-idea carriers and explicit keeps are protected, and a rerun is
// byte-identical. Small fixtures only; the full catalog is not loaded.
import { describe, it, expect } from 'vitest';
import { computePlan, renderRetired, parseRetired, parseBaseline, renderBaseline, parseKeep, conceptsOf } from '../tools/retire-plan.mjs';

const drill = (id, tests = 1, skills = ['basics/drills']) => ({
  id: `basics/drills/adders/${id}`, type: 'code', difficulty: 1, title: id, skills,
  prompt: `Write ${id}(x) that returns x plus one.`,
  starter: '', solution: `export function ${id.replace(/-/g, '')}(x) {\n  const y = x + 1;\n  return y;\n}`,
  tests: Array.from({ length: tests }, (_, i) => ({ name: `t${i}`, code: `expect(f(${i})).toBe(${i + 1});` })),
});
const closer = { id: 'basics/drills/adders/quiz-close', type: 'quiz', difficulty: 1, title: 'q', skills: ['basics/drills'], prompt: 'Which adds one?', options: ['x + 1', 'x - 1'], answer: 0 };

/** One course (order 5: no design or lab rules), one lesson of near-identical drills closed by a quiz. */
function catalog(extra = []) {
  const old = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6'].map((id) => drill(id));
  return [{ id: 'basics', order: 5, title: 'Basics', modules: [{ id: 'drills', title: 'Drills', lessons: [{ id: 'adders', title: 'Adders', exercises: [...old, ...extra, closer] }] }] }];
}
const idsOf = (courses) => courses.flatMap((c) => c.modules.flatMap((m) => m.lessons.flatMap((l) => l.exercises.map((e) => e.id))));
const short = (ids) => [...ids].map((id) => id.split('/').pop()).sort();
const quiet = { log: () => {} };

// The decided plan on the original tree (what content/retired.json holds), and the baseline taken with it.
const original = catalog();
const decided = computePlan(original, quiet);
const pinnedText = renderRetired(decided);
const pinned = () => parseRetired(JSON.parse(pinnedText));
const baseline = () => parseBaseline(JSON.parse(renderBaseline(idsOf(original))));
// The wave-16 shape: new siblings, one with more tests (an unguarded plan would keep it and retire an earlier pick).
const grown = () => catalog([drill('n1', 3), drill('n2'), drill('n3')]);

describe('retire-plan guard', () => {
  it('the fixture reproduces the hazard without the guard', () => {
    expect(short(decided.retired.keys())).toEqual(['e3', 'e4', 'e5']);
    const unguarded = computePlan(grown(), quiet);
    expect(short(unguarded.retired.keys())).toContain('e2'); // an earlier kept pick is swapped out
    expect(short(unguarded.retired.keys()).some((s) => s.startsWith('n'))).toBe(true); // and new ids are retired
  });

  it('is idempotent on the unchanged tree: the pinned run renders the same bytes', () => {
    const plan = computePlan(catalog(), { ...quiet, pinned: pinned(), baseline: baseline() });
    expect(renderRetired(plan)).toBe(pinnedText);
    expect(plan.fresh.size).toBe(0);
    const again = computePlan(catalog(), { ...quiet, pinned: parseRetired(JSON.parse(renderRetired(plan))), baseline: baseline() });
    expect(renderRetired(again)).toBe(pinnedText);
  });

  it('never retires a new id or swaps an earlier pick without --extend', () => {
    const plan = computePlan(grown(), { ...quiet, pinned: pinned(), baseline: baseline() });
    expect(renderRetired(plan)).toBe(pinnedText);
    expect(plan.guardCounts['new since the plan baseline']).toBe(3);
    expect(plan.guardCounts['kept by an earlier plan']).toBe(4); // e1 e2 e6 and the quiz
  });

  it('keeps pinned rules and reasons verbatim, even ones the rules would not produce today', () => {
    const custom = parseRetired([{ id: 'basics/drills/adders/e3', rule: 'near-duplicate', reason: 'hand-edited reason', note: 'x' }, { id: 'gone/m/l/old', rule: 'lab-trim', reason: 'r' }]);
    const plan = computePlan(catalog(), { ...quiet, pinned: custom, baseline: baseline() });
    expect(renderRetired(plan)).toBe('[\n  {"id":"basics/drills/adders/e3","rule":"near-duplicate","reason":"hand-edited reason","note":"x"},\n  {"id":"gone/m/l/old","rule":"lab-trim","reason":"r"}\n]\n');
    expect(plan.unknownPinned).toEqual(['gone/m/l/old']);
  });

  it('--extend considers only new ids: earlier kept ids stay, pinned entries stay', () => {
    const plan = computePlan(grown(), { ...quiet, pinned: pinned(), baseline: baseline(), extend: true });
    expect(short(plan.fresh)).toEqual(['n1', 'n2', 'n3']);
    for (const id of pinned().keys()) expect(plan.retired.get(id)).toEqual(pinned().get(id));
    expect(short(plan.retired.keys())).not.toContain('e2');
    // a rerun with the extended list pinned and the grown baseline changes nothing
    const next = computePlan(grown(), { ...quiet, pinned: parseRetired(JSON.parse(renderRetired(plan))), baseline: new Set(idsOf(grown())) });
    expect(renderRetired(next)).toBe(renderRetired(plan));
    expect(next.fresh.size).toBe(0);
  });

  it('key-idea carriers are never retired by a new decision (in specs or through the overlay)', () => {
    const tree = catalog([drill('n1', 3), drill('n2'), drill('n3', 1, ['basics/drills', 'indexing'])]);
    const overlay = { merge: {}, remove: {}, add: { 'basics/drills/adders/n2': ['indexing'] } };
    const plan = computePlan(tree, { ...quiet, pinned: pinned(), baseline: baseline(), extend: true, keyIdeaIds: new Set(['indexing']), overlay });
    expect(short(plan.fresh)).toEqual(['n1']);
    expect(plan.guardCounts['key-idea carrier']).toBe(2);
  });

  it('explicit keeps are never retired, and a kept pinned id comes back', () => {
    const keep = parseKeep({ keep: { 'basics/drills/adders/n1': 'reference item', 'basics/drills/adders/e3': 'restored' } });
    const plan = computePlan(grown(), { ...quiet, pinned: pinned(), baseline: baseline(), extend: true, keep });
    expect(plan.unretired).toEqual(['basics/drills/adders/e3']);
    expect(plan.retired.has('basics/drills/adders/e3')).toBe(false);
    expect(plan.retired.has('basics/drills/adders/n1')).toBe(false);
    expect(parseKeep({ keep: ['a', 'b'] })).toEqual(new Set(['a', 'b']));
  });

  it('a guarded plan needs both the pinned list and the baseline', () => {
    expect(() => computePlan(catalog(), { ...quiet, pinned: pinned() })).toThrow(/baseline/);
    expect(() => computePlan(catalog(), { ...quiet, baseline: baseline() })).toThrow(/baseline/);
  });

  it('baseline and overlay helpers round-trip', () => {
    const ids = ['a/b/c/x', 'a/b/c/y', 'a/b/d/z'];
    const text = renderBaseline(ids);
    expect(parseBaseline(JSON.parse(text))).toEqual(new Set(ids));
    expect(renderBaseline([...ids].reverse())).toBe(text); // order-independent, so reruns are byte-identical
    const ex = { id: 'e', skills: ['m/skill', 'old-name', 'dropped'] };
    expect(conceptsOf(ex, { merge: { 'old-name': 'new-name' }, remove: { e: ['dropped'] }, add: { e: ['added'] } })).toEqual(new Set(['m/skill', 'new-name', 'added']));
  });
});
