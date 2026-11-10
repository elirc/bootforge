# 07 — Content brief (shared by every content workstream)

Read this, then `content/CONTENT_GUIDE.md` (hard rules; the validator enforces most of them), then the
helper docs at the top of `content/src/_lib.mjs` (including the new `typeEx`, `componentEx`, `httpEx`).

## Rules

- Edit only the course source directories your brief names (`content/src/NN-<id>/` and
  `content/src/NN-<id>.course.mjs`). Never touch courses 01–08 (unfinished work from an earlier wave lives
  there), `_lib.mjs`, tools, server or client files.
- **Never change an existing exercise id (slug), and never delete or reorder existing exercises.** Progress
  is keyed by id. You may change titles, prompts, options, hints and explanations, and append exercises.
- Do not commit or use git to change anything.
- After editing a course: `node tools/generate.mjs --course <id>` then
  `node tools/validate.mjs --course <id> --concurrency 2`. The run is good only if it prints the literal
  line `All content valid. ✓` (a pipe hides the exit code). Fix every error; never weaken a test to pass.
  One course at a time; the machine is short on memory and CPU.
- Most source files use CRLF. Use the Edit tool for changes. If you script a replacement, write the script
  to a `.cjs` file in your own temp folder and normalise line endings; inline `node -e` mangles backticks
  and `\n`.
- Content snippets are deterministic: no `Date.now`, `Math.random`, real timers for waiting, file system
  or network (except loopback through `httpEx`). Inject clocks, timers and fetchers.
- Inside template-literal code, escape literal backticks and avoid `${}` (concatenate instead).
- Every difficulty-3 exercise needs a difficulty-2 alternate carrying `reviewOf` pointing at it.
- Starters must fail their tests; reference solutions must pass. TypeScript reference solutions must
  type-check under `strict` (the validator checks this now).
- Write plainly. No hype words, no em-dash chains, no "simply" or "just".

## Tiers

Each lesson has a small **core set** (what "lesson done" means); everything else is extra practice. The
default core set is derived automatically (first quiz, first output/spot, then code). If you add
exercises that should be the lesson's main practice, give them `tier: 'core'`: author-marked core
exercises replace the derived code picks, and one quiz plus one output/spot stay in front of them. Keep
author-marked core to 2–3 per lesson (the cap is 5 in total). Add `tier: 'challenge'` only to
difficulty 3.

## Fixing the quiz length tell

In most courses the correct quiz option is strictly the longest one in 70–100% of quizzes, so a learner
can answer by length. Target: at most 35% per course (the validator prints a warning with the current
share above 40%).

How, in order of preference:

1. **Move the rationale out of the correct option.** Correct options often carry a "because…" or
   "— since…" clause. Cut it from the option and make sure the `explanation` says it. The option should
   state the answer, not argue for it.
2. Only where the mechanism *is* the question, make one or two distractors as specific and as long as the
   answer: a real mechanism stated in full that is wrong here, or a true statement about a different API.
3. Never pad with filler words, and never make the correct answer vaguer or less precise.

Then re-read the quiz's `explanation`: it must still be true and must not refer to option length or
position. Do not change `answerIndex` (options are shuffled at serve time). Apply the same care to the
`options` inside `stepsEx` checkpoints you touch.

## New exercise kinds

- `componentEx` (`language: 'jsx'` or `'tsx'`): the learner writes a real React component; tests get
  `rtl` (`render`, `screen`, `within`, `waitFor`, `userEvent`, `fireEvent`, `act`, `cleanup`) and a global
  `React`. Query by role and accessible name (`rtl.screen.getByRole('button', { name: 'Count: 0' })`).
  No real timers or network: pass a `fetcher`, a `delay` function or a clock as props. Each jsx grade takes
  several seconds, so keep each course's new component exercises to about 12–16 in total.
- `typeEx` (`language: 'ts'`/`'tsx'`): graded by the compiler through `typeTests` (a separate file that
  imports the solution as `mod`, with `Expect`/`Equal` helpers and `// test: <label>` comments;
  `// @ts-expect-error` lines assert that something must not compile). Learner code may not contain
  `@ts-ignore`/`@ts-nocheck`/`@ts-expect-error`.
- `httpEx`: the module exports `createApp(deps)` returning an Express app; tests make real requests over
  loopback. Inject `db` (in-memory `node:sqlite`) and `now`.
- `format: 'ticket'`: the starter is a working 60–150 line module, the prompt is a ticket ("Add
  `archivedAt` filtering to `listTasks`; do not change the response shape"), and the tests cover the new
  behaviour AND the existing behaviour, so a regression fails.

Read the tests in `tests/grade-core.test.mjs` for working examples of each.

## Report

Under 250 words: per course, what you added or changed (counts), the validator's final line, the quiz
length-tell share before and after, anything you could not finish, and anything in the helpers or grader
that got in your way.
