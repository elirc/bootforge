import assertions from './19-testing-quality/assertions.mjs';
import testDesign from './19-testing-quality/test-design.mjs';
import testWriting from './19-testing-quality/test-writing.mjs';
import testableDesign from './19-testing-quality/testable-design.mjs';
import qualityJudgment from './19-testing-quality/quality-judgment.mjs';
import practiceLab from './19-testing-quality/practice-lab.mjs';

export default {
  id: 'testing-quality',
  order: 19,
  strict: true,
  title: 'Testing & Code Quality',
  description:
    'Master strict assertions, design test cases that catch real defects, author suites graded against correct and faulty implementations, and build code that is easy to test.',
  modules: [assertions, testDesign, testWriting, testableDesign, qualityJudgment, practiceLab],
};
