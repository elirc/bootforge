# Wave 2 plan (NOT launched — 5 agents, model=fable, general-purpose)

Prerequisite: the wave-1 UI audit report (check `report/` dir; if missing, relaunch agent 9 from wave1-briefs.md). Agents 11–14 all touch shared files (`client/src/App.tsx`, `client/src/styles.css`, `server/index.ts`, `server/db.ts`, `shared/types.ts`, `client/src/api.ts`) — run them **sequentially** in this order. They may run concurrently with any still-unfinished content agents (disjoint files). Agent 15 runs last, after everything.

Shared context to paste into each brief:
- Repo root C:\Users\Owner\Desktop\opusboot2, Windows. Vite+React18+TS client (`client/src`), Express + node:sqlite server (`server/`), shared types in `shared/types.ts`, client API wrapper `client/src/api.ts`. Dev: `npm run dev` (server :8020, client :5192). DB `data/progress.db`; schema upgrades are ADDITIVE and run on startup in server/db.ts — never break existing rows; back-compat with old built JSON (exercises may lack skills metadata).
- Match existing code style; dark theme CSS variables in client/src/styles.css; routes defined in client/src/main.tsx + layout in App.tsx.
- Verify with `npm run typecheck` and relevant vitest suites; do NOT reformat unrelated code.

## 11 — UI fixes from the audit
Implement the audit's P1s and as many P2s as sensible, client-only. Include: consistent focus states, overflow handling for long titles/code, narrow-viewport (~700-900px) behavior, loading/empty/error states, and a light/dark theme toggle persisted in localStorage (default dark; put the toggle in the topbar; derive light palette from existing CSS variables). Scope: client/src/** only. Verify: typecheck + `npm run build`.

## 12 — Stats page + activity heatmap
New "Stats" page: GitHub-style activity heatmap (solves per day, last ~26 weeks), per-course progress bars (solved/total, XP), totals (XP, level, streak, best streak), solves-by-difficulty breakdown. Server: add GET endpoint(s) aggregating from progress.db (submissions have timestamps); keep SQL in server/db.ts or server/learning.ts style. Client: new page client/src/pages/StatsPage.tsx + route + nav link; CSS in a new stats.css. Respect assisted-vs-independent distinction the app already tracks (see README + server/learning.ts). Verify: typecheck; extend tests/learning.test.mjs-style API coverage only if a test harness for it exists and passes.

## 13 — Achievements/badges
Derived server-side (new endpoint, computed from existing data — avoid new tables unless truly needed; if a table is added, additive migration in server/db.ts). Badge ideas: first solve; 10/50/100/500 solves; course completed (each course); 7/30-day streak; night-owl-free (no, skip time-of-day — timestamps fine but keep it simple); all exercises in a module; first independent review cleared; 1000/5000 XP. Client: badges section on Dashboard or the Stats page (coordinate with #12's layout), earned vs locked states with progress toward next. Honest rules: assisted completions count toward solve-count badges but mark independent-only badges per existing semantics. Verify: typecheck.

## 14 — Practice mode
"Practice" page or dashboard entry: pick N random unsolved (or review-due) exercises, optionally filtered by course/skill/difficulty, and step through them using the existing exercise-solving UI (reuse ExercisePanel; deep-link to lesson+exercise like search results already do — check how search navigates to an exact task). Server: endpoint returning candidate exercise ids given filters (random selection should accept a seed or just use server-side randomness — this is app code, not course content, so randomness is allowed). Keep XP/assistance semantics unchanged. Verify: typecheck.

## 15 — Final integration & verification (the gate)
1. `node tools/generate.mjs` (ALL courses) then `node tools/validate.mjs` (ALL) — fix any cross-course breakage (e.g. duplicate order numbers, duplicate skill-id casing issues).
2. `npm run typecheck`, `npm test` (full), `npm run smoke` — all green, learning.test included.
3. Boot `npm run dev` briefly and spot-check: new courses appear on dashboard in order 17-24, lessons render, one exercise of each new course grades correctly end-to-end, new pages (stats/achievements/practice, theme toggle) work.
4. Update README.md: new courses table/mentions, new features, any new commands.
5. Report a full summary: counts per new course, features added, test results.
