import reviewDiffs from './73-ai-assisted-dev/review-diffs.mjs';
import taskBriefs from './73-ai-assisted-dev/task-briefs.mjs';
import verifyTests from './73-ai-assisted-dev/verify-tests.mjs';
import hallucinatedApis from './73-ai-assisted-dev/hallucinated-apis.mjs';
import securityDelegation from './73-ai-assisted-dev/security-delegation.mjs';

// AI-Assisted Development (wave 15, c20; review B-11). The course teaches working WITH an assistant, so it never
// calls one: every "generated" snippet is hand-written, every stated symptom is proven by a real run at build time,
// and every API claim is checked by the real TypeScript compiler or real Node. No network, no randomness.
export default {
  id: 'ai-assisted-dev',
  order: 73,
  track: 'code-reading',
  title: 'AI-Assisted Development',
  description:
    'Work with a coding assistant without shipping its mistakes: review plausible generated diffs for what is missing (ownership checks, bound parameters, awaits, page bounds), write briefs with goals, constraints and acceptance checks, write the tests before the code and check the tests it writes with planted bugs, refactor generated code under green tests, catch hallucinated methods, options and versions with the type checker and real runs, review generated auth code against the security rules, and keep the judgement calls (data model, auth boundaries, live migrations, secrets) yourself. No assistant is called anywhere: every generated snippet is fixed, and every symptom is a real run.',
  modules: [reviewDiffs, taskBriefs, verifyTests, hallucinatedApis, securityDelegation],
};
