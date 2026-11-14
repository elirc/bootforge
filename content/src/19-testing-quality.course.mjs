import assertions from './19-testing-quality/assertions.mjs';
import testDesign from './19-testing-quality/test-design.mjs';
import testWriting from './19-testing-quality/test-writing.mjs';
import testableDesign from './19-testing-quality/testable-design.mjs';
import qualityJudgment from './19-testing-quality/quality-judgment.mjs';
import practiceLab from './19-testing-quality/practice-lab.mjs';
import integration from './19-testing-quality/integration.mjs';
import { warmupLesson, nodeTestLesson, mocksLesson } from './19-testing-quality/node-test.mjs';
import { applyWave15 } from './19-testing-quality/wave15.mjs';

export default applyWave15({
  id: 'testing-quality',
  order: 19,
  track: 'tooling',
  title: 'Testing in Practice',
  description:
    'Write the tests teams actually run: node:test with describe, it and fresh fixtures, precise assertions and error checks, boundary and class-based test design, suites graded by the bugs they catch, mock.fn and mock.timers, API tests over HTTP with a real SQLite database, React component tests with Testing Library, Playwright end-to-end tests as concepts, and reviewing a suite for the bug it lets through.',
  modules: [
    { ...assertions, title: 'node:test and Assertions', lessons: [warmupLesson, nodeTestLesson, ...assertions.lessons] },
    testDesign,
    testWriting,
    { ...testableDesign, lessons: [...testableDesign.lessons, mocksLesson] },
    integration,
    qualityJudgment,
    practiceLab,
  ],
});
