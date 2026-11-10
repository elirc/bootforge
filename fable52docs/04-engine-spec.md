# 04 — Engine spec (grader and tooling changes that unlock better content)

The grader lives in `server/grade-core.mjs` and is shared by the server, `tools/generate.mjs`,
`tools/validate.mjs` and the tests. Any change here must keep that sharing: the validator has to grade
exactly the way the live server does. Add tests to `tests/grade-core.test.mjs` for every new capability.

Facts checked in this review: `typescript` 5.9.3, `react` and `react-dom` 18.3.1, `esbuild` and `express`
are installed. `jsdom` and `@testing-library/*` are not.

---

## E1. Type-check TypeScript submissions

**Today.** `gradeCode` calls `esbuild.transform(code, { loader: 'ts' })`. Types are stripped, never
checked. All 532 TS exercises accept untyped or wrongly typed answers.

**Change.**

1. Add `typecheck(code, options)` to `grade-core.mjs` using the `typescript` compiler API:
   - one in-memory file `solution.ts`, a `CompilerHost` that serves it from a string and reads lib files
     from `node_modules/typescript/lib` (cache the parsed lib `SourceFile`s in a module-level `Map` so the
     second call is fast; expect ~1–2 s cold, well under 500 ms warm; measure and record it);
   - options: `strict: true`, `noEmit: true`, `target: ES2022`, `module: ESNext`,
     `moduleResolution: Bundler`, `lib: ['ES2023']`, `types: []`, `skipLibCheck: true`;
   - `node:` imports need `@types/node` (installed as a dev dependency): set `types: ['node']` only when
     the code imports from `node:`;
   - return diagnostics as `{ line, column, code, message }` using
     `ts.flattenDiagnosticMessageText`.
2. In `gradeCode`, for `language === 'ts'` and an exercise that has type checking on, run the check
   first. Diagnostics become one failing result named `TypeScript type-checks`, with the first five
   diagnostics as `line:col TSxxxx message` lines, and the run-time tests are still executed so the
   learner sees both.
3. **Rollout without breaking 532 exercises.** `typescript` moves from `devDependencies` to
   `dependencies`. Add `typecheck?: boolean | 'expect-errors'` to `CodeExercise`.
   - First add the check to `tools/validate.mjs` in report-only mode and run it over ts-basics, ts-apps,
     react-ts, read-ts and the handful elsewhere. Record how many reference solutions fail strict
     checking, and why.
   - Fix the solutions that are simply sloppy. For exercises that depend on loose typing, set
     `typecheck: false` explicitly.
   - Then make the generator default `typecheck: true` for `language: 'ts'`, and make the validator
     require: reference solution has zero diagnostics; starter may have diagnostics.
4. **Type-level exercises** (new authoring helper `typeEx` in `content/src/_lib.mjs`). The learner edits
   types; grading is by the compiler, not by run-time tests:
   - the exercise carries `typeTests: string` appended to the learner's file before checking, containing
     assertions like `const ok: Expect<Equal<Result, { id: number }>> = true;` and lines marked
     `// @ts-expect-error` that must fail to compile (an unused `@ts-expect-error` is itself a
     diagnostic, which is what makes "this must not compile" testable);
   - ship the two helper types (`Expect`, `Equal`) in a prelude that is prepended;
   - diagnostics inside the `typeTests` region are reported by the author-given label of the nearest
     preceding `// test: <label>` comment, so feedback reads "✗ rejects a missing id" instead of a raw
     TS2322;
   - `tests` may be empty for these; the validator requires at least one `typeTests` assertion or one
     run-time test.
5. **Editor diagnostics (optional, later).** A `POST /api/typecheck` endpoint returning diagnostics, called
   on a 600 ms debounce from the CodeMirror editor and rendered with `@codemirror/lint` (a new client
   dependency; ask first). Not needed for grading.

**Done when.** A ts-basics exercise answered with `any`-typed parameters where the prompt asks for a typed
signature fails with a readable type error; all TS reference solutions validate; `tests/grade-core.test.mjs`
covers pass, type error, `@ts-expect-error` satisfied and unused; grading latency for a warm TS submit is
recorded in the handoff.

---

## E2. Real React exercises (JSX/TSX, Testing Library) and live preview

**Today.** `language` is `'js' | 'ts'`; only 8 solutions contain JSX; React behaviour is taught through
plain-JS exercises and a build-time simulator.

**Change.**

1. **Languages.** `CodeExercise.language` gains `'jsx' | 'tsx'`. `gradeCode` transforms with
   `esbuild.transform(code, { loader, format: 'esm', jsx: 'automatic' })`. CodeMirror:
   `javascript({ jsx: true, typescript: language === 'tsx' })` in `ExercisePanel.tsx`.
2. **Module resolution.** The runner executes in `os.tmpdir()`, where `import 'react'` cannot resolve.
   Create grading directories under `<repo>/.tmp/grade/<random>` (`.tmp/` is already git-ignored) so
   Node's upward `node_modules` lookup finds the repo's packages. Keep cleanup in `finally`. Do this for
   all languages so there is one code path; check that the validator's concurrency still works and that
   stale directories from a crash are swept at server start.
3. **DOM.** New dependencies (ask the user first): `jsdom`, `@testing-library/react`,
   `@testing-library/dom`, `@testing-library/user-event`. In the runner, when the exercise language is
   `jsx`/`tsx`, set up a jsdom window before importing the solution (assign `window`, `document`,
   `navigator`, `HTMLElement`, `MutationObserver`, `requestAnimationFrame`… to `globalThis`, and set
   `globalThis.IS_REACT_ACT_ENVIRONMENT = true`), and pass a third argument to each test function:
   `new AsyncFunction('mod', 'assert', 'rtl', code)` where `rtl = { render, screen, within, waitFor,
   cleanup, userEvent, act }`. Call `cleanup()` after each test.
4. **Authoring helper** `componentEx` in `_lib.mjs`:
   ```js
   componentEx({
     slug: 'counter', title: 'A counter button', language: 'jsx', difficulty: 2,
     prompt: 'Export `Counter`: a button labelled "Count: n" that increments on click.',
     starter: 'export function Counter() {\n  // your code here\n}\n',
     solution: `import { useState } from 'react';\nexport function Counter() { … }`,
     tests: [
       { name: 'starts at zero', code: `rtl.render(React.createElement(mod.Counter)); assert.ok(rtl.screen.getByRole('button', { name: 'Count: 0' }));` },
       { name: 'increments on click', code: `…; await rtl.userEvent.click(rtl.screen.getByRole('button')); assert.ok(rtl.screen.getByRole('button', { name: 'Count: 1' }));` },
     ],
   })
   ```
   Provide `React` as a global in the runner for test code. Tests query by role and label, which teaches
   accessible markup as a side effect.
5. **Timeouts and determinism.** Fake timers are not available without a test framework; tests that need
   time should take an injected `delay`/clock prop, matching the existing content rule. Data fetching
   exercises take a `fetcher` prop; no network.
6. **Live preview** (client): a "Preview" tab in the results dock for `jsx`/`tsx` exercises.
   - `POST /api/preview` bundles the learner's code with `esbuild.build({ stdin, bundle: true, format:
     'iife', jsx: 'automatic', absWorkingDir: <repo> })` plus a tiny entry that mounts the exercise's
     `previewEntry` (author-supplied snippet, default: render the first exported component) into `#root`.
   - The client shows it in `<iframe sandbox="allow-scripts" srcdoc=…>`; no same-origin access. Console
     output and errors inside the iframe are posted to the parent with `postMessage` and shown in the
     Console tab.
   - Debounce 500 ms on edit, or only on Run to keep it simple at first.
7. **Validator.** Same rules as code exercises: solution passes, starter fails. Add React courses to the
   memory note: jsdom start-up adds ~300–500 ms per grade; keep `--concurrency 2`.

**Done when.** A `jsx` exercise with a `useState` counter is graded by clicking the real button in jsdom;
an exercise using `useEffect` cleanup can be tested by unmounting; the preview renders the learner's
component and updates on Run; nothing can reach the parent page from the iframe.

---

## E3. Real HTTP for Express exercises

**Today.** Handlers run against a fake `req`/`res` recorder.

**Change.** Add `httpEx` to `_lib.mjs` for exercises whose module exports `createApp()` returning an
Express app. The runner (or a helper injected as a fourth test argument, `http`) does:

```js
const server = mod.createApp(deps).listen(0, '127.0.0.1');
const base = `http://127.0.0.1:${server.address().port}`;
// test code uses: const res = await http.request('POST', '/tasks', { json: { title: 'x' } });
// then assert on res.status, res.headers, res.json
server.close();
```

- Bind to `127.0.0.1` on port 0 only. This is the one exception to the "no network" content rule; write
  it into `content/CONTENT_GUIDE.md` as "loopback via `httpEx` only".
- Always close the server in `finally`; the 8 s timeout stays the backstop.
- Dependencies are injected (`deps.db` is an in-memory `node:sqlite` database, `deps.now` a fake clock).
- Requires the grade directory change from E2.2 so `import express from 'express'` resolves.

**Done when.** An exercise can assert a real `201` with a `Location` header, a `400` body from a
validation middleware, and middleware order effects, against real Express.

---

## E4. Local projects with a CLI checker (boot.dev-style)

This is the feature that gets the learner out of the sandbox: real files, real tools, their own editor.

**Shape on disk.**

```
content/projects/<projectId>/
  project.json            # { id, title, summary, track: 'projects', prerequisites: [courseIds], steps: [{ id, title, xp }] }
  starter/                # copied to the learner's workspace by `init`
  steps/01-<slug>.md      # instructions for the step (Markdown, same renderer as lessons)
  checks/01-<slug>.test.mjs   # node:test file; receives the workspace path in BOOTFORGE_WORKSPACE
  solution/               # reference implementation after the last step (used by the validator)
```

**CLI** `tools/bf.mjs`, exposed as `npm run bf -- <command>`:

- `bf list`: projects and step status (reads `GET /api/projects`).
- `bf init <projectId> [dir]`: copies `starter/` to `workspace/<projectId>` (add `workspace/` to
  `.gitignore`) or to `dir`; runs `git init` there; records the path with
  `POST /api/projects/:id/workspace`.
- `bf check [stepId]`: finds the project from the current directory (a `.bootforge.json` written by
  `init`), runs `node --test` on the step's check file with `BOOTFORGE_WORKSPACE` set, prints a readable
  result, and on pass posts `POST /api/projects/:id/steps/:stepId/complete` with the test summary.
  Defaults to the first incomplete step.
- `bf next`: prints the next step's instructions in the terminal.

**Server.** New table `project_steps (project_id, step_id, completed_at, PRIMARY KEY (project_id,
step_id))` and `project_workspaces (project_id PRIMARY KEY, path)`. Completion awards the step's XP once
through `xp_events` (use an `exercise_id` of `project:<id>/<step>` so existing XP queries keep working;
check `insights.ts` `xpByExercise` and `activityDays` tolerate ids that are not in the exercise index).
Completion is self-reported in the sense that the CLI runs on the learner's machine; that is fine for a
personal app, and say so in the UI the way project evidence does today.

**Client.** `/projects` list and `/projects/:id` page: steps down the left with state, the current step's
Markdown on the right, the exact commands to run (`npm run bf -- check`), and a "Check again" button that
refetches status. Link completed projects into the existing project-evidence feature (offer "Add as
evidence for skill …").

**Checks.** Each check file imports from the workspace by path
(`await import(pathToFileURL(join(process.env.BOOTFORGE_WORKSPACE, 'src/app.js')))`) or starts the
learner's server on port 0 and calls it. Checks must not depend on anything outside the workspace and the
repo's `node_modules`.

**Validator.** `tools/validate.mjs --project <id>`: copy `starter/`, assert step 1's check fails; copy
`solution/`, assert every check passes.

**First projects** are specified in `03` §C7.

**Done when.** From a clean clone: `npm run bf -- init task-api`, edit files in an editor, `npm run bf --
check` fails then passes, the web UI shows the step complete and XP awarded; `validate --project
task-api` passes.

---

## E5. Multi-file exercises in the browser editor (optional, after E4)

For "work in an existing codebase" tickets (`03` §C8) that should stay in the browser.

- `CodeExercise` gains `files?: { path: string; content: string; readonly?: boolean }[]` and
  `entry?: string`. When present, `starter` is ignored and the answer is a JSON map of path → content for
  the editable files.
- `gradeCode` writes all files into the grade directory; tests import `mod` from `entry`.
- `ExercisePanel` shows file tabs above the editor; read-only files are viewable. Drafts store the map.
- `toPublic` strips `solutionFiles`. The validator runs solution and starter as today.

Skip this if E4 projects turn out to cover the need.

---

## E6. Validator and generator additions (cheap, do early)

Add to `tools/validate.mjs` (fail the run) and mirror the cheap ones in `tests/content-schema.test.mjs`:

1. **Quiz length tell.** Per course, the share of quizzes whose correct option is strictly the longest
   must be ≤ 40%. Start as a warning listing offenders, switch to an error once `03` §C2 is done.
2. **Titles.** No two exercises in one lesson share a title; a title may not be one of the generic
   strings (`Recall`, `Quick check`, `Predict the output`, `Match them up`) once `03` §C3 is done.
3. **Tiers** (U1): 3–7 core exercises per non-lab lesson; no core exercise has `reviewOf`.
4. **Empty expected output**: an output exercise with empty `expected` is an error at generate time, with
   the exercise id (this is the wave-11 failure; today it surfaces only in the test suite).
5. **Course metadata** (after `03` §C4): `summary` ≤ 20 words; `prerequisites` reference existing course
   ids with lower `order`; 3–5 `outcomes`.

Add to `tools/stats.mjs`: core/extra/challenge counts per course, estimated core hours, share of lessons
with a visualization, quiz-tell percentage per course. `fable52docs/content-audit.cjs` has most of the
logic already.

---

## Safety note on the sandbox

The grader runs arbitrary learner code as the user's own OS account with a timeout and nothing else. That
is acceptable for a personal, localhost-only app where the only author of submissions is the owner. Keep
the server bound to localhost (today `app.listen(PORT)` binds all interfaces; change it to
`app.listen(PORT, '127.0.0.1')` unless the user wants phone access over the LAN, in which case say plainly
in the README that anyone on the network can run code on the machine through `/api/run`). The mobile work
in wave 8 suggests phone use matters, so ask before changing the bind address.
