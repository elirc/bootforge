import testDoubles from './70-testing-apps/test-doubles.mjs';
import httpTests from './70-testing-apps/http-tests.mjs';
import dbTests from './70-testing-apps/db-tests.mjs';
import componentTests from './70-testing-apps/component-tests.mjs';
import testStrategy from './70-testing-apps/test-strategy.mjs';
import practiceLab from './70-testing-apps/practice-lab.mjs';

// Concept tags (the cross-course review threads) stay on exercises that practise a concept by
// doing it: code, spot-the-bug, worked examples, quizzes, outputs and written reviews. Recall
// and arrangement formats (flashcards, matching, fill-in, Parsons) keep only their module skill,
// which the generator adds. This keeps the course inside the 40-70% concept-tag band.
const MODULE_SKILL_ONLY = new Set(['flashcard', 'match', 'fill', 'parsons']);
const tagByDoing = (module) => ({
  ...module,
  lessons: module.lessons.map((lesson) => ({
    ...lesson,
    exercises: lesson.exercises.map((exercise) => {
      if (!MODULE_SKILL_ONLY.has(exercise.type)) return exercise;
      const { skills, ...rest } = exercise;
      return rest;
    }),
  })),
});

export default {
  id: 'testing-apps',
  order: 70,
  track: 'tooling',
  title: 'Testing Real Apps: Doubles, HTTP, Databases & UI',
  description:
    'Tests for the parts of an app that pure-function testing does not reach: hand-rolled stubs, spies, fakes and mocks; HTTP handler tests through an in-process inject helper; database integration tests on real in-memory SQLite; component tests by role, text and label; and test strategy, flake triage and mutation thinking. The HTTP framework and the component renderer are small simulations (models of supertest / light-my-request and React Testing Library); the SQL is real.',
  modules: [testDoubles, httpTests, dbTests, componentTests, testStrategy, practiceLab].map(tagByDoing),
};
