// Local authoring helpers for course 76 "Observability: Logs, Metrics, Traces and SLOs".
// Everything is deterministic: clocks are injected (`now()` functions or explicit timestamps), ids are passed
// in or derived, and log output goes to an injected `write(line)` function the tests record.

export const COURSE = 'observability';
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;
export const t = (name, body) => ({ name, code: body });
export const has = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a function named ${name}');\n`;
export const S = (sig) => `export function ${sig} {\n  // your code here\n}\n`;
export const L = (...lines) => lines.join('\n');

/** Test prelude: a recording sink, `lines` parsed back from JSON. */
export const SINK = `
const out = [];
const write = (line) => { out.push(line); };
const lines = () => out.map((l) => JSON.parse(l));
`;

/**
 * Concept tags stay on exercises that practise a concept by doing it. Recall and arrangement formats keep only
 * their module skill, which keeps the course inside the 40-70% concept-tag band.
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
