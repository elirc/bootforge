import { writtenEx } from '../_lib.mjs';

// AI-assisted development (73): one core explain-back per lesson (c20, wave 15). Each states one of the lesson's key
// ideas (content/key-ideas/ai-assisted-dev.json) and puts its "why" in the rubric. Model answers are 200-350
// characters; the build checks the length.

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation, skills = [] }) => {
  if (solution.length < 200 || solution.length > 350) throw new Error(`explain-back ${slug}: model answer is ${solution.length} characters (200-350)`);
  return writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills: ['ai-assisted-dev', ...skills], starter: '', difficulty: 2, tier: 'core' });
};

export const EXPLAIN_BACKS = {
  'review-generated-diffs/plausible-diffs': explain({
    slug: 'explain-plausible-not-correct', title: 'Explain: why generated code is reviewed for what is missing',
    prompt: 'In 2–3 sentences, explain why generated code needs a review for what is missing as well as for what is there, and name three things you check on every generated CRUD diff.',
    solution: 'Generated code is plausible by construction: it compiles, reads well and passes its happy path, so its bugs are mostly omissions. I check that every query is scoped to the caller, every value is bound, every promise is awaited, and limits are clamped, because those gaps fail no test.',
    rubric: [
      { id: 'plausible', label: 'Says generated code looks right by construction, so its bugs are mostly omissions.' },
      { id: 'checklist', label: 'Names at least three checklist items (scope, bound values, awaits, bounds, real APIs, tests).' },
      { id: 'why-silent', label: 'Says why it matters: missing checks produce no error and pass the happy-path test.' },
    ],
    hints: ['What does a happy-path test do when the ownership check is missing?'],
    explanation: 'The checklist exists because "it reads well" is the one property generated code always has. Review time goes to the things that are invisible when absent.',
    skills: ['code-reading'],
  }),
  'task-briefs/precise-briefs': explain({
    slug: 'explain-brief-parts', title: 'Explain: what a precise brief contains',
    prompt: 'In 2–3 sentences, explain what a precise task brief contains and why its acceptance checks matter most.',
    solution: 'A brief states the goal, the context (files and one example of the house pattern), the constraints, the acceptance checks with their edge cases, and what not to touch. Everything it leaves out the assistant guesses, and the acceptance checks are how I decide whether the result is done.',
    rubric: [
      { id: 'parts', label: 'Names goal, context, constraints, acceptance checks and out of scope (at least four).' },
      { id: 'why-guesses', label: 'Says why: whatever the brief leaves out, the assistant fills with plausible guesses.' },
      { id: 'acceptance', label: 'Says the acceptance checks (ideally tests) decide whether the result is done.' },
    ],
    hints: ['What does the assistant do about a house rule the brief never mentions?'],
    explanation: 'Brief quality decides output quality, and the acceptance checks turn a review into a run of tests you wrote before any code existed.',
  }),
  'verify-with-tests/tests-first': explain({
    slug: 'explain-tests-first', title: 'Explain: tests first, and testing the generated tests',
    prompt: 'In 2–3 sentences, explain the tests-first loop for generated code and how you check tests the assistant wrote.',
    solution: 'I write the failing test from the brief, check it fails on its assertion, then let the assistant make it pass without editing the test. Tests the assistant wrote I check by planting plausible bugs: each must turn the suite red, because generated tests often assert nothing useful.',
    rubric: [
      { id: 'red-right-reason', label: 'Says the test is written first and must fail for the right reason (the assertion).' },
      { id: 'no-test-edits', label: 'Says the generated code must pass without changing the test.' },
      { id: 'why-plant', label: 'Says generated tests are checked with planted bugs, because they often assert nothing useful.' },
    ],
    hints: ['What is the classic way generated code "passes" a failing test?'],
    explanation: 'Tests first gives you a specification you wrote; planted bugs tell you whether the assistant\'s tests are a specification at all.',
    skills: ['testing'],
  }),
  'verify-with-tests/refactor-under-green': explain({
    slug: 'explain-run-before-trusting', title: 'Explain: checking a generated refactor',
    prompt: 'In 2–3 sentences, explain how you check a generated change described as "refactor only, all tests pass" before you accept it.',
    solution: 'I run the suite myself before and after, because an assistant can report success it never verified. Then I read the test diff first: in a pure refactor it is empty, so an edited expected value or a new skip means behaviour changed. I also run edge inputs such as 0 and null through both versions.',
    rubric: [
      { id: 'run-yourself', label: 'Says to run the tests yourself rather than trust the reported result.' },
      { id: 'why-claims', label: 'Gives the why: assistants report success they did not verify.' },
      { id: 'test-diff', label: 'Says a pure refactor changes no tests, so edited expectations or skips are red flags.' },
    ],
    hints: ['What would a pure refactor change in the test files?'],
    explanation: '"All tests pass" is a claim until you see it, and a refactor\'s test diff tells you in seconds whether it is really a refactor.',
    skills: ['refactoring', 'testing'],
  }),
  'hallucinated-apis/api-reality-check': explain({
    slug: 'explain-verify-apis', title: 'Explain: checking that generated APIs exist',
    prompt: 'In 2–3 sentences, explain how you check the library calls in generated code, and why an invented option is more dangerous than an invented method.',
    solution: 'I check every method, option and package against the installed version: the type checker, the lockfile and the docs for that version. An invented method throws a TypeError the first time it runs, but an invented option is usually ignored, so the code runs and quietly does the wrong thing.',
    rubric: [
      { id: 'how-to-check', label: 'Names the checks: type checker, installed version (lockfile), docs for that version, a quick run.' },
      { id: 'why-silent', label: 'Says an invented option is ignored or misread silently, while a missing method throws.' },
      { id: 'version', label: 'Mentions that APIs differ across major versions or that packages must be confirmed real.' },
    ],
    hints: ['What does `split(",", { trim: true })` do at run time?'],
    explanation: 'Loud failures get fixed on the first run. The silent ones (ignored options, version differences) need a check you choose to run.',
  }),
  'security-and-delegation/generated-auth-review': explain({
    slug: 'explain-generated-auth', title: 'Explain: reviewing generated auth code',
    prompt: 'In 2–3 sentences, explain why generated authentication code gets a full security review, and name three things you check in it.',
    solution: 'Assistants reproduce the old patterns they learned from, such as fast password hashes, Math.random tokens and reused sessions, and these pass every happy-path test. I check for a slow salted KDF, a new session id at login with HttpOnly cookies, and one error for every failed login.',
    rubric: [
      { id: 'why-outdated', label: 'Says generated auth code reproduces outdated patterns from older code, which pass happy-path tests.' },
      { id: 'checks', label: 'Names at least three concrete checks (KDF, token source, session rotation, cookie flags, one error, redirects, mass assignment).' },
    ],
    hints: ['Which of the five hunts in this lesson would a happy-path test have caught?'],
    explanation: 'None of the bugs in this lesson fails a normal test, so the review list from the auth course is the only check that sees them.',
    skills: ['authorization', 'tokens'],
  }),
  'security-and-delegation/what-not-to-delegate': explain({
    slug: 'explain-what-not-to-delegate', title: 'Explain: what you keep and what you delegate',
    prompt: 'In 2–3 sentences, explain how you decide what to keep and what to delegate to an assistant, with one example of each.',
    solution: 'I delegate by risk, not difficulty: mechanical work I can check completely and undo, such as tests from my acceptance checks. I keep judgement calls that are irreversible or reach every user, such as the data model, auth boundaries and migrations on live data, and I never paste secrets.',
    rubric: [
      { id: 'criteria', label: 'Gives the criteria: can it be checked completely, can it be undone, how far does a mistake reach.' },
      { id: 'examples', label: 'Gives one delegate example and one keep example that fit those criteria.' },
      { id: 'why-senior', label: 'Says why: an irreversible or wide mistake costs far more than the time delegation saves.' },
    ],
    hints: ['Which of your tasks this week could not be undone if it were wrong?'],
    explanation: 'Knowing the boundary is the senior skill: the assistant writes code, you own the decisions whose mistakes cannot be taken back.',
  }),
};
