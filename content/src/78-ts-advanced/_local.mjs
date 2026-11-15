// Local authoring helpers for course 78 "Advanced TypeScript: Types That Catch Bugs".
//
// Every code exercise is `language: 'ts'`, so the grader type-checks the learner's module in strict mode.
// Exercises about types add `typeTests`: TypeScript that imports the learner's module from './solution' and
// must compile. `EQ` is pasted at the top of those; `Expect<Equal<A, B>>` fails to compile unless A and B are
// exactly the same type, and `// @ts-expect-error` marks a line that must NOT compile (an unused directive
// is a type error, so a type that is too loose fails).

export const COURSE = 'ts-advanced';
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;
export const t = (name, body) => ({ name, code: body });
export const has = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a function named ${name}');\n`;

/** Exact type equality (the standard trick: compares how each type behaves in a generic conditional). */
export const EQ = [
  'type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;',
  'type Expect<T extends true> = T;',
].join('\n');

/** typeTests source: the import line, the equality helpers, then the given lines. */
export const types = (importLine, ...lines) => [importLine, EQ, ...lines].join('\n');

/**
 * Concept tags stay on exercises that practise a concept by doing it. Recall and arrangement formats keep only
 * their module skill, which keeps the course inside the 40-70% concept-tag band (the rule course 70 and 75 use).
 */
const MODULE_SKILL_ONLY = new Set(['flashcard', 'match', 'parsons']);
export const tagByDoing = (module) => ({
  ...module,
  lessons: module.lessons.map((l) => ({
    ...l,
    exercises: l.exercises.map((exercise) => {
      if (!MODULE_SKILL_ONLY.has(exercise.type)) return exercise;
      const { skills, ...rest } = exercise;
      return rest;
    }),
  })),
});
