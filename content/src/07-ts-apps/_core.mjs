import { fnEx, retrieve } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';

// Core-item conventions for this course (wave 15, review A-04):
//   - every core code item has an untyped starter (the learner writes the types), `typeTests`
//     (Expect<Equal> plus @ts-expect-error for misuse) and `forbid: NO_ESCAPE`;
//   - `pure: true` deep-freezes every case's inputs (for "do not mutate" prompts).

/** Rules for every core TypeScript code item: the types are the exercise, so no escape hatches. */
export const NO_ESCAPE = ['any', 'as'];

/**
 * variants() mapper used across the course: one fnEx (or pureFnEx) per param object. Params: slug, fn, desc or
 * prompt, cases, starter, sol, hint or hints, why, and optionally title, difficulty, tier, typeTests, forbid, pure,
 * extraTests.
 */
export const tsVariant = ({ difficulty = 2, noun = 'a function' } = {}) => (p) => {
  const ex = (p.pure ? pureFnEx : fnEx)({
    slug: p.slug,
    title: p.title ?? p.fn,
    prompt: p.prompt ?? `Export ${noun} \`${p.fn}\` that ${p.desc}.`,
    fn: p.fn,
    cases: p.cases,
    difficulty: p.difficulty ?? difficulty,
    language: 'ts',
    starter: p.starter,
    solution: p.sol,
    hints: p.hints ?? [p.hint],
    explanation: p.why,
    tier: p.tier,
    typeTests: p.typeTests,
    forbid: p.forbid,
  });
  // extraTests: hand-written checks appended to the generated case tests (identity, call counts, ...).
  return p.extraTests ? { ...ex, tests: [...ex.tests, ...p.extraTests] } : ex;
};

/**
 * A lesson that needs an idea owned by an earlier course opens with retrieval items (the owner rule): the listed
 * exercises move to the front, wrapped in retrieve(ideaId, …) (tier extra unless already set).
 *   openWith(lesson, { 'map-rows': 'arrays-objects/data-shaping/rows-to-dto' })
 */
export function openWith(lesson, retrievals) {
  const moved = [];
  const rest = [];
  for (const ex of lesson.exercises) (retrievals[ex.id] ? moved : rest).push(ex);
  if (moved.length !== Object.keys(retrievals).length) throw new Error(`ts-apps ${lesson.id}: missing retrieval items`);
  return { ...lesson, exercises: [...moved.map((ex) => retrieve(retrievals[ex.id], ex)), ...rest] };
}
