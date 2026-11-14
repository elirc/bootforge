# Wave 15 implementation brief (read fully before starting)

You are one of several Opus agents implementing the 2026-11-12 council review of **BootForge**, a local single-user
boot.dev-style upskilling app for CRUD web development. Repo: `C:\Users\Owner\Desktop\opusboot2` (Windows 11; Git Bash
and PowerShell; most source files are CRLF). Other agents are editing other files **at the same time**.

## Read first
- `opus55review/README.md`: the synthesis and plan (§1 P1s, §3 decisions, §4 removals, §5 fixes, §6 additions, §7 do-not-cut).
- The reviewer report(s) your task names (`opus55review/A-…` to `E-…`). They hold the evidence and item ids.
- `elihandoff/HANDOFF.md`: the top block (wave 15, phase 0) and the gotchas in older blocks.
- `content/CONTENT_GUIDE.md` if you touch content (hard rules enforced by `tools/validate.mjs`).

## User decisions (binding)
- **No Claude/LLM API features in the app** (no tutor, no LLM grading). Teaching *about* LLM APIs as course content is fine.
- Cut or merged courses are **archived, never deleted** (`content/archive.json`; the app has an `/archive` page).
- Do not change the server's network bind default (`HOST` handling in `server/index.ts`).
- No new npm dependencies. React stays 18 and Express stays 4 (teach React 19 / Express 5 differences as concepts only).
- Nothing is committed; never run `git commit`, `git stash`, `git checkout -- <file>`, `git reset` or anything that discards work.

## File ownership (hard rule)
- Edit ONLY the files your task lists as yours, plus new files you create under the paths it allows.
- Files several agents may touch **additively** (use the Edit tool with small, unique anchors; never rewrite the file
  with Write; re-read the region right before each edit because another agent may have changed it):
  `shared/types.ts` (append new types at the end, in a block commented with your agent id), `client/src/api.ts`
  (append), `client/src/main.tsx` (one route line each), `server/index.ts` (route registrations only).
- **Never edit** (send needed changes to the lead instead, see "Shared data" below): `content/course-meta.json`,
  `content/archive.json`, `shared/tracks.ts`, `content/CONTENT_GUIDE.md`, `README.md`, `elihandoff/HANDOFF.md`,
  `package.json`, any `content/build/*.json` of a course you do not own, `data/`.

## Shared data you report instead of editing
Write `opus55review/impl/<your-agent-id>.json` (valid JSON) with any of:
```json
{
  "meta": { "courses": { "<courseId>": { "summary": "...", "outcomes": ["..."], "prerequisites": ["..."] } },
            "lessons": { "<course/module/lesson>": "After this lesson you can ..." } },
  "archive": { "<courseId>": { "reason": "...", "replacedBy": ["<courseId>"] } },
  "paths": "free-text change requests for shared/tracks.ts PATHS or CORE_PHASES",
  "guide": "Markdown to add to CONTENT_GUIDE.md (new helpers, formats, conventions)",
  "readme": "Markdown to add to README.md"
}
```
The lead merges these at the end. Lesson goals: one line each, "After this lesson you can …", for every core lesson you
touch (none exist outside courses 1–16 today).

## Content workflow (content agents)
- Sources: `content/src/NN-<id>.course.mjs` + `content/src/NN-<id>/*.mjs`. Helpers: `_lib.mjs`, `_crud.mjs`,
  `_reading.mjs`, `_viz.mjs` (read-only unless your task owns them).
- After editing a course: `node tools/generate.mjs --course <id>` then
  `node tools/validate.mjs --course <id> --concurrency 2`. Success = the line **"All content valid. ✓"** (do not trust
  `$?` after a pipe). Never run either without `--course`.
- `node tools/tells.mjs --course <id> --list`: answer-length tells. Target: within limits (no "OVER"). Fix by making
  distractors plausible and similar in length (move rationale into the explanation, lengthen distractors with real
  content), never by padding with filler. Avoid the "second-longest" pattern too (the report measures both ranks).
  Worked-example checkpoints need 3+ options.
- Exercise ids derive from course/module/lesson/slug. Keep ids stable when you edit an item in place.
- Merging courses: prefer extending the stronger existing course in place (keeps its ids and learner progress) and
  archiving the other via your JSON `archive` entry; create a new course only when no base fits. A new course uses the
  order number your task reserves. Set `track` in the course spec (ids in `shared/tracks.ts`).
- Write scripts as files (Write tool) in your private scratch folder, never inline `node -e` with escapes.
  Your scratch folder: `C:\Users\Owner\AppData\Local\Temp\claude\4c799ddae4ff082d\f9c4642d-6066-4141-848c-5d10e37ed622\scratchpad\<your-agent-id>\`.
- Escape literal backticks in template literals; deterministic snippets only (no real time, randomness, network).

## Gates for your own work
- Content: every course you own prints "All content valid. ✓"; `tools/tells.mjs` shows no OVER for it.
- Code: `npm run typecheck` clean; run only the test files relevant to you (`npx vitest run tests/<file>`), and add tests
  for new engine behaviour. Do NOT run the full `npm test` or a validate without `--course` (memory; many agents).
- UI work: build with `npm run build` only if your task says so (the lead builds at the end); you may check pages on a
  scratch server: `PORT=<your port> HOST=127.0.0.1 BOOTFORGE_DATA=<your scratch dir> npx tsx server/index.ts`
  (needs a built client), and stop it afterwards by PID (netstat → taskkill //PID <pid> //T //F).
- Never touch `data/progress.db`.

## When you finish
1. Write `opus55review/impl/<your-agent-id>.md`: what you changed (files, courses, counts), what you did NOT do and why,
   contracts other agents or the lead must know, and how you verified it.
2. Your final message to the lead: at most 200 words: status, gates, anything blocking.
