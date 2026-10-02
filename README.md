# BootForge ⚒

A personal boot.dev-style learning platform optimized for **CRUD webapp development** with JavaScript, TypeScript, Node, and React. Thousands of machine-verified exercises with explanations, worked examples, hints, XP, levels, and streaks — all local, no accounts, no network.

## Quick start

```powershell
npm install
npm run build:content   # compile course specs → content/build/*.json
npm run dev             # server :8020 + client :5192
```

Open http://localhost:5192.

## How it works

- **Client**: Vite + React + TS, CodeMirror editor, dark theme.
- **Server**: Express + `node:sqlite` (no native builds). Progress/XP/streaks in `data/progress.db`.
- **Grader**: your code runs in a separate `node` process with an 8s timeout; TS is transpiled with esbuild. Tests use `node:assert/strict`.
- **Content**: courses are authored as parameterized specs in `content/src/*.course.mjs` and compiled to JSON. Three exercise types:
  - `code` — write/fix code, graded by tests against your module's exports
  - `quiz` — multiple choice
  - `output` — predict exactly what a snippet prints

### Content is machine-verified

`npm run validate:content` executes **every reference solution against its own tests** and checks every schema rule. Output-prediction answers are captured by actually running the snippet at build time (`expected: AUTO`). Nothing ships on vibes.

## Commands

| command | what |
|---|---|
| `npm run dev` | dev server + client |
| `npm run build:content` | compile specs → JSON (fills AUTO outputs) |
| `npm run validate:content` | schema + run all reference solutions |
| `npm run stats:content` | exercise census per course |
| `npm test` | unit tests (grader, lib, API) |
| `npm run smoke` | boots real server, walks the API end to end |

## Authoring content

See `content/CONTENT_GUIDE.md`. Short version: one `NN-<id>.course.mjs` per course, use `fnEx`/`codeEx`/`quiz`/`outputEx` from `content/src/_lib.mjs`, scale drills with `variants()`, then generate + validate until clean.

## XP system

Solve = XP (10/20/35 by difficulty; quizzes slightly less). Level = `floor(sqrt(xp/50)) + 1`. Streak = consecutive days with ≥1 solve. Revealing a solution marks the exercise `revealed` — you can still solve it later but earn no XP (anti-cheese).
