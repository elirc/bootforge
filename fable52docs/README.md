# BootForge review (2026-11-09) — start here

A review of the whole app (UI and content) against the goal: **a personal upskilling app like boot.dev**.
These docs are written for a fresh LLM session that will implement the changes. Everything it needs is in
this folder plus the repo's existing guides.

## Read in this order

1. This file: the verdict, the priorities, the working rules, and the decisions the user still has to make.
2. `01-findings.md`: what was measured and observed, with evidence.
3. `05-implementation-plan.md`: phases, task order, gates. Each task points into the spec files.
4. Spec files, as the plan sends you to them:
   - `02-ui-spec.md` (UI and product changes)
   - `03-content-spec.md` (content changes)
   - `04-engine-spec.md` (grader and tooling changes that unlock better content)
5. Existing repo guides that still apply: `elihandoff/HANDOFF.md` (history and gotchas),
   `content/CONTENT_GUIDE.md` (authoring rules, enforced by `tools/validate.mjs`).

Supporting files here:

- `screenshots/`: the app as reviewed (desktop 1280×800 `d-*`, phone 390×844 `m-*`, pass/fail states `p-*`,
  trace visualization `v-trace`).
- `content-audit.cjs`: the script that produced the content numbers. Run `node fable52docs/content-audit.cjs`
  from the repo root; rerun it after content changes to see the numbers move.
- `screenshot-tool.mjs`: a small CDP screenshot driver (usage at the bottom of this file).

## The verdict in one paragraph

The engine is solid: sandboxed grading, ten exercise formats, spaced reviews, mastery tracking, a mobile
layout, and a validator that proves every reference solution. The content bank is huge (69 courses, 1,156
lessons, 14,948 exercises). What is missing is the thing that makes boot.dev work: **a guided path where one
obvious next step takes ten minutes and ends in a visible win, leading up to real things you build.** Today a
lesson is ~350 words followed by a median of 13 tabbed exercises, the first course takes 372 exercises to
finish, the home page is a catalog of 69 courses, every exercise is a single pure function (React, Express and
"projects" are simulated), and TypeScript answers are never type-checked. The real `data/progress.db` has
zero recorded activity, which fits: the app has been built far more than it has been used. **More exercises
will not fix that. Structure, flow, and realism will.**

## Top priorities

| # | Change | Why it matters most | Spec |
|---|--------|---------------------|------|
| 1 | Core set per lesson; the rest becomes "extra practice" | Cuts the core path from ~5,000 to ~900 required exercises with no content deleted; makes finishing a lesson a 10–15 minute job | `02` §U1, `03` §C1 |
| 2 | "Today" home with one Continue button and a guided session | Removes the "what do I do now" decision | `02` §U2 |
| 3 | Lesson workspace: docked results, sticky actions, compact feedback, visible wins | The moment-to-moment loop is where boot.dev feels good and this app feels like a form | `02` §U3, §U4 |
| 4 | Type-check TypeScript answers | A TS course that accepts `any` everywhere teaches the wrong thing | `04` §E1 |
| 5 | Fix the quiz "longest answer is correct" tell (70% of quizzes) and generic titles (3,232 exercises) | Cheap, mechanical, and it currently undermines 1,600 quizzes | `03` §C2, §C3 |
| 6 | Real React exercises (JSX, Testing Library, live preview) | React is taught without React | `04` §E2, `03` §C5 |
| 7 | Real local projects checked by a CLI | The most boot.dev-like missing piece and the best transfer to real work | `04` §E4, `03` §C7 |
| 8 | Test-out and onboarding for an experienced learner | The user is upskilling, not starting from zero | `02` §U6 |
| 9 | Progress backup and export | One SQLite file, git-ignored, no backup | `02` §U9 |

Lower-priority items are listed in the spec files and scheduled in the plan.

## Decisions the user has to make (ask before acting)

1. **Wave-11 WIP.** The working tree holds an uncommitted, half-finished "2x every track" expansion (11
   modified files, ~30 untracked files, +14,041/−2,294 lines). It breaks one test
   (`async-js/foundations/the-event-loop/output-combined-tiers` has an empty expected output). This review
   recommends **not finishing it**: volume is not the bottleneck. Options: (a) stash or branch it and restore
   a clean tree, (b) salvage only the lessons that validate, (c) finish it. Do not delete or revert these
   files without the user's say. Until decided, stage by path and leave them alone, as waves 12–13 did.
2. **New dependencies.** Real React grading needs `jsdom`, `@testing-library/react`,
   `@testing-library/user-event` and `@testing-library/dom`. Earlier waves avoided new deps. Confirm.
3. **Core-set progress semantics.** Under priority 1, "course complete" means all core exercises solved.
   Existing achievements and stats change meaning. Confirm, or keep both numbers visible.
4. **Server bind address.** The server listens on all interfaces and `/api/run` executes arbitrary code.
   Bind to `127.0.0.1` unless phone access over the LAN is wanted (`04-engine-spec.md`, safety note).
5. **Committing.** Nothing is committed unless the user says "land it" (standing rule from the handoff).

## Working rules for the implementing session

- Platform: Windows 11, PowerShell primary, Git Bash available. Node 22.16 (`node:sqlite` built in).
- Commands: `npm run dev` (server :8020, client :5192), `npm run typecheck`, `npm test`, `npm run smoke`,
  `npm run build`, `node tools/generate.mjs --course <id>`, `node tools/validate.mjs --course <id> --concurrency 2`.
- **Baseline measured in this review:** typecheck clean; `npm test` 80 passed, 1 failed (the wave-11 sentinel
  above; not caused by anything in these docs).
- **Never test against the real data.** Use a scratch server:
  `PORT=8098 BOOTFORGE_DATA=<temp dir> npx tsx server/index.ts` (it serves `client/dist`, so `npm run build` first).
- The server serves whatever is in `content/build/*.json`, which currently includes the wave-11 WIP builds
  (that is why the app shows 14,948 exercises while the handoff says 14,670).
- Most source files use CRLF. Scripted string replacement must normalize line endings or it silently misses.
- Page CSS must be scoped under the page root class (`.lesson-page`, `.dashboard-page`, …): `main.tsx`
  imports pages before `styles.css`, so unscoped page CSS loses specificity ties.
- Content rules that bite: escape backticks inside template literals; no `Date.now`/`Math.random` in
  content; starters must fail; every d3 needs a d2 alternate carrying `reviewOf`.
- Validate one course at a time (`--course`), and check for the literal line `All content valid. ✓`
  (a `| tail` pipe hides the exit code). Full validation of everything needs a lot of memory.
- After each phase: typecheck, `npm test`, `npm run build`, `npm run smoke`, and screenshots at 1280×800 and
  390×844 in both themes, checking for horizontal overflow.
- Update `elihandoff/HANDOFF.md` with a status block per phase, and `README.md` when features change.

## Screenshot tool usage

```bash
# 1. scratch server (after npm run build)
PORT=8098 BOOTFORGE_DATA="$TMP/bf-data" npx tsx server/index.ts &
# 2. headless Chrome with a throwaway profile
"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --remote-debugging-port=9333 \
  --user-data-dir="$TMP/bf-chrome" --no-first-run about:blank &
# 3. jobs file: [{ "name": "dash", "url": "http://localhost:8098/", "w": 1280, "h": 800,
#                  "full": true, "mobile": false, "light": false, "js": "optional page script" }]
node fable52docs/screenshot-tool.mjs jobs.json     # writes <name>.png next to jobs.json
```

A job without `url` reuses the current page, so a `js` step can click something and the next job can
capture the result. Stop both processes when done.
