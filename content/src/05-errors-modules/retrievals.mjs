import { codeEx, retrieve, code } from '../_lib.mjs';

// Retrieval openers (owner rule, A-12): closures belong to functions-deep; this course re-asks them with an error
// angle instead of teaching them again.

const OPENERS = {
  'throwing-and-catching': [
    retrieve('functions-deep/higher-order/closure-per-instance-state', codeEx({
      slug: 'attempt-guard',
      title: 'A guard that throws after too many attempts',
      prompt: code`
        From course 3, with a throw. Export \`makeAttemptGuard(max)\` returning a function \`attempt()\`:
        - each call counts one attempt and returns how many are left (\`max - used\`);
        - the call that would go past \`max\` throws \`new Error('too many attempts')\` and does not count;
        - every guard made by \`makeAttemptGuard\` has its own count.
      `,
      difficulty: 2,
      starter: 'export function makeAttemptGuard(max) {\n  // keep the count in the closure\n}\n',
      solution: code`
        export function makeAttemptGuard(max) {
          let used = 0;
          return function attempt() {
            if (used >= max) throw new Error('too many attempts');
            used += 1;
            return max - used;
          };
        }
      `,
      tests: [
        { name: 'counts down, then throws', code: "assert.equal(typeof mod.makeAttemptGuard, 'function', 'export makeAttemptGuard'); const login = mod.makeAttemptGuard(2); assert.equal(login(), 1); assert.equal(login(), 0); assert.throws(() => login(), { message: 'too many attempts' }); assert.throws(() => login(), { message: 'too many attempts' });" },
        { name: 'each guard has its own count', code: 'const a = mod.makeAttemptGuard(1); const b = mod.makeAttemptGuard(1); assert.equal(a(), 0); assert.equal(b(), 0); assert.throws(() => a());' },
        { name: 'a max of 0 refuses the first attempt', code: 'assert.throws(() => mod.makeAttemptGuard(0)(), /too many attempts/);' },
      ],
      hints: ['`let used = 0` inside the factory, not at module level.', 'Check the limit before counting, so the refused call does not change the count.'],
      explanation:
        'The counter lives in the closure of one `makeAttemptGuard` call, so two guards never share it (the per-instance state rule from Functions Deep Dive). The new part is the error: the guard throws at the boundary instead of returning a sentinel, and it checks before it counts, so a refused attempt changes nothing.',
    })),
  ],
};

export function withOpeners(lesson) {
  const items = OPENERS[lesson.id];
  if (!items) throw new Error(`no retrieval openers for ${lesson.id}`);
  return { ...lesson, exercises: [...items, ...lesson.exercises] };
}
