# f-formats (wave 15): notes

## What changed

| File | Change |
|---|---|
| `server/interactive-core.mjs` | Four new interactive types: `trace`, `estimate`, `review` and `branch`. Each has schema checks in `interactiveErrors`, a reference answer, grading, `solutionText`, and public stripping in `publicInteractive`. Parsons now accepts `groups`. Fill blanks accept any quote style in code mode, and drop only whitespace that cannot change meaning (`codeKey`). New exports: `lexStrings`, `codeKey`, `traceValueKey`/`traceValueMatches`, `parseEstimate`, `formatNumber`, `estimateRange`, `estimateToleranceLabel`, `checkpointWhere`, `REVIEW_CATEGORIES`/`REVIEW_LABELS`, `DEFAULT_ESTIMATE_FACTOR`, `branchKey`, `publicInteractive`. m-mock's `diagram` lines (import plus four cases) are kept as they were. |
| `server/content.ts` | `toPublic` strips Parsons `groups` and sends the four new types through `publicInteractive`. `KIND_LABEL` has entries for the new types and for `diagram`. |
| `content/src/_lib.mjs` (v-grader request) | `codeEx` keeps the fields `forbid`, `structure`, `env`, `html`, `suite` and `refactor` unchanged (`CODE_PASSTHROUGH`). `fnEx` now hands its raw options to `codeEx`, so `fnEx`, `typeEx`, `componentEx` and `httpEx` keep them too. `withRules`, `domEx` and `testEx` are unaffected. Tested. |
| `content/src/_lib.mjs` | `parsonsEx({ groups })`; new helpers `traceStateEx` (async), `estimateEx`, `reviewEx`, `branchEx` and `REVIEW_CATEGORY_IDS`. The fillEx doc comment describes the new tolerance. |
| `content/src/_viz.mjs` | The React simulator throws an authoring error (`traceViz "<title>": …`) on `useLayoutEffect` and on setState during render (D-04). Course 68 still loads cleanly with these errors in place. |
| `client/src/components/Interactive.tsx` + `interactive.css` | UIs: `TraceState` (code with numbered checkpoint badges, labelled inputs, Enter moves to the next input), `Estimate` (number box that echoes "Reads as 1,200 writes/s", optional assumptions), `Review` (line buttons open an inline category picker; Esc closes it and focus returns to the line), `Branch` (one step at a time; a wrong move shows its consequence, gets focus, and the learner picks again). Payload, completeness and history formatting for each. All targets are 44px on coarse pointers, layouts work on phones, and colours come from theme tokens. |
| `client/src/components/Viz.tsx` + `viz.css` | D-13: the first line of each code-map region is a keyboard stop (`role=button`, `tabIndex=0`, Enter/Space, `aria-pressed`, labelled) with a focus ring. |
| `shared/types.ts` (additive) | Union members added to `InteractiveType`, `InteractiveExercise` and `PublicExercise`. `ParsonsExercise.groups`. New block at the end: `TraceExercise`, `EstimateExercise`, `ReviewExercise`, `BranchExercise` and their `Public*` forms. |
| `client/src/api.ts` (additive) | Type union line, plus an appended merged `PublicExercise` interface with the new public fields (the public branch steps are named `branchSteps`). |
| `client/src/pages/LessonPage.tsx` | `STEP` entries for trace, estimate, review, branch and diagram, with the lead's approval. |
| `client/src/icons.tsx`, `tools/stats.mjs` | Entries for the new types, with the lead's approval. |
| `tests/interactive.test.mjs`, `tests/viz.test.mjs` | Tests for groups, fill quotes and whitespace, all four types (grading, stripping, helper errors, malformed answers) and the two simulator guards. |
| `opus55review/impl/parsons-swappable.txt` | 50 of 968 Parsons puzzles flagged, 23 of them marked CHECK. The script is `scratchpad/f-formats/parsons-swappable.mjs`. |

## Contracts

- Helper signatures, examples and defaults are in the `guide` field of `f-formats.json`. All four types default to difficulty 2 and 20 XP (10 / 20 / 35 by difficulty).
- Answer shapes:
  - trace: `string[][]`
  - estimate: `{ value: string, assumptions?: string }`; a bare string or number also works
  - review: `{ line, category }[]`
  - branch: the option ids picked, in order, detours included
- Validate needs no change. `tools/validate.mjs` and `tools/generate.mjs` use `INTERACTIVE_TYPES` and `interactiveErrors` generically, so the new types are schema-checked and their reference answers are proven.
- The server grade and reveal routes need no change. `/api/grade-interactive` and `/api/reveal` go through `isInteractive`, `gradeInteractive` and `solutionText`. Branch options are shuffled, but ids are submitted, so no mapping back is needed.
- Trace shows its full step-through viz in the **explanation**, so it appears after a pass or a reveal, never after a failed check (that would hand over the answers).
- Branch: the client receives each option's consequence and an `advances` flag, so feedback is instant. A learner who reads the JSON could see the path. I judged that acceptable for a local single-user app; the server still replays and grades the path.

## Requests for other owners

- **e1-engine, `server/insights.ts`:** add `trace`, `estimate`, `review`, `branch` and `diagram` to the `byType` list (line ~59).
- **lead, `shared/tracks.ts` METHODS:** entries are suggested in `f-formats.json` `paths`.
- **e2-daily, skill check and practiceSet:**
  - **Quick probes:** `estimate` (one number, under a minute). A `trace` with exactly 2 checkpoints of one variable each also qualifies. `review` and `branch` are not quick: they are multi-step, 2–5 minutes.
  - **Review candidates:** all four, since each is graded objectively and not self-rated. `review` and `trace` are the strongest. `branch` is weaker as a re-test of the same item, because the path is remembered, so prefer a `reviewOf` alternate. Suggested timed-mode budgets: trace 120 s, estimate 120 s, review 240 s, branch 180 s.
- **Tiers (e2-daily, `tiers-core.mjs`):** the new types are not flashcards or writtens, so the default picker already treats them as eligible. Authors should mark them `tier: 'core'` where they replace transcription drills.
- `client/src/components/ExercisePanel.tsx` `TEXT_CHECKS` could include `estimate`, `review` and `branch`, so their result rows render as prose rather than `<pre>`. This is cosmetic.

## Not done, and why

- The D-04 timing caveats (reducers run at dispatch time, flushing after `await`, the extra same-value render) are not modelled. They are listed in D, but only the two throwing guards were asked for. Real-React differential runs of `spotFix` remain a c19 or later item.
- The `==`/`===` equivalence from R9 was not added. The grader cannot know when the two are equivalent, so authors keep listing alternatives.
- No content was converted; content agents use `parsons-swappable.txt`.
- No real-browser screenshot: the Chrome extension was not connected. The UI was checked in jsdom with Testing Library against a scratch server (port 8135), with a demo course built from the helpers, by driving every control by role. See below.

## Verification

- `npx vitest run tests/interactive.test.mjs tests/viz.test.mjs`: all pass (20 + 17 tests).
- `interactiveErrors` over all 6,385 built interactive exercises: 0 errors. The changed shuffle check and fill rules did not break existing content.
- `npm run typecheck`: clean (server and client).
- Scratch server: the public payloads carry no answer keys, and estimate, branch, review and trace grade as expected through `/api/grade-interactive`.
- jsdom with Testing Library (`scratchpad/f-formats/ui-check.tsx`), against the scratch server's lesson payload. Every control is driven by role or label:
  - trace: 4 labelled inputs and their legends; the payload grades as passing;
  - estimate: shows "Reads as 1,200 writes/s";
  - review: the picker takes focus, and focus returns to the line after a pick; three flags grade as passing;
  - branch: a wrong move shows its consequence and takes focus, the next step takes focus, and the resolution appears; a path with one detour passes.
  The server was stopped afterwards.
