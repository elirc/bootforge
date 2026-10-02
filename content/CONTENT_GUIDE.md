# BootForge content authoring guide

One file per course: `content/src/NN-<course-id>.course.mjs` (NN = order, zero-padded).
Import helpers from `./_lib.mjs`. Default-export the course object.

## Shape

```js
import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code, AUTO } from './_lib.mjs';

export default {
  id: 'js-fundamentals',      // kebab-case, stable
  order: 1,
  title: 'JavaScript Fundamentals',
  description: 'One sentence.',
  modules: [
    module_('values', 'Values & Variables', [
      lesson('variables', 'Declaring Variables', EXPLANATION_MD, [ ...exercises ]),
    ]),
  ],
};
```

## Hard rules (the validator enforces most of these)

1. **Every `codeEx`/`fnEx` solution MUST pass its own tests** — `node tools/validate.mjs --course <id>` runs them for real. Build → validate → fix until clean.
2. **`outputEx` should use `expected: AUTO`** (the default) — the build runs the code and captures real stdout. The snippet must print something and must not error. Keep snippets dependency-free, deterministic (no Date.now/Math.random), and fast.
3. Lesson `explanation` is real teaching material: ≥ 150 words of markdown with **at least one worked example** (code block walked through line by line) and a "common mistakes" note where it fits.
4. Every exercise has `explanation` (shown after solving: WHY the solution works, 2-6 sentences) and 1-3 `hints` (progressive: nudge → approach → near-spoiler).
5. Exercise `slug` unique within its lesson. Lesson/module ids kebab-case, stable.
6. Tests run as `new Function('mod', 'assert', code)` where `mod` is the learner's module (their file's exports) and `assert` is `node:assert/strict`. Async test code may use `await`. Prefer `fnEx` (cases must be JSON-serializable; add `await: true` on a case to await the call).
7. In codeEx `tests[].code`, FIRST assert the expected export exists with a helpful message.
8. TypeScript exercises: `language: 'ts'`. They are transpiled (not type-checked), so tests must verify **runtime behavior**; use prompts that make the typing itself necessary to writing the code (e.g. generics the solution must use to compile mentally) and verify shapes/behavior.
9. **Backtick warning**: specs are template-literal-heavy. Inside `code\`...\`` blocks and markdown strings, escape literal backticks as \\\` or use indented code blocks. Markdown inline code in plain-quoted strings is fine: `'Use `const` here'` is NOT valid JS — use template literals with escaped backticks, or concatenation.
10. Difficulty: 1 = warmup/recall, 2 = standard application, 3 = challenge/combination. Default XP: 10/20/35 (quiz 5/15/30). Mix per lesson: start with 1-2 warmups (quiz/output), core codeEx drills at difficulty 2 via `variants()`, end with one difficulty-3 challenge.
11. Use `variants(paramList, (p) => fnEx({...}))` to scale drills — each variant must differ meaningfully (different data/operation/edge case), not just renamed. 8-20 exercises per lesson.
12. Starters: give a commented function signature or scaffold with a `// your code here` hole — never the answer.
13. Everything (fs, network, DOM) is unavailable in the grader except Node builtins; code exercises must be pure logic / Node-core only. No npm imports. DOM/React/Express/SQL courses teach via **simulations**: pure functions over request/response-shaped objects, reducer-style state transitions, query-builder functions, mock `res`/`req` objects, etc. (e.g. "write an Express-style handler `(req, res) => ...`" where tests pass a fake `res` that records calls — put the fake inside the test code).
14. Keep every snippet Windows-safe: no shell, no paths.

## Workflow for each course

1. Write the spec file.
2. `node tools/generate.mjs --course <id>` — must exit 0.
3. `node tools/validate.mjs --course <id>` — must exit 0 (runs every solution).
4. Iterate until clean. Do not weaken tests to pass; fix the solution or the test.
