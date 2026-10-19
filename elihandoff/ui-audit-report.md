# BootForge UI/UX Audit — Full Report (2026-10-09, read-only audit agent)

Verification: `npm run typecheck` passes (both tsconfigs). `npm run build` passes (vite 5.4.21) with one warning: single JS chunk 800.98 kB (>500 kB) — see P3-14. All paths relative to repo root.

700–900px question: no hard layout breakage in that range (lesson layout collapses to 1 column at ≤1000px; grids collapse at ≤700px). Findings there are friction-level only (P3-7, P3-8).

---

## P1 — Breaks or hard-blocks core flows

**P1-1. No router errorElement and no catch-all route — any bad URL or render crash shows react-router's unstyled default error page.**
- File: client\src\main.tsx:12-24
- What: `createBrowserRouter` defines 5 routes with no `errorElement` and no `path: '*'` child. An unmatched URL (typo, stale bookmark/review link after content regeneration removes a lesson id), or any exception thrown during render (e.g. `marked.parse` on malformed content), renders react-router's default "Unexpected Application Error! 404 Not Found" white screen with no styling and no way back.
- Fix: add `errorElement: <RouteError />` on the root route object (component uses `useRouteError`/`isRouteErrorResponse` to show a styled "Page not found / Something went wrong" message with a `<Link to="/">Browse courses</Link>`), and optionally a `{ path: '*', element: <NotFound /> }` child for clean 404s.

**P1-2. Submit/Hint/Reveal are hard-disabled whenever the history fetch is loading or has failed, though grading doesn't need history.**
- File: client\src\components\ExercisePanel.tsx:92 (`const blocked = !!busy || historyLoading || !!historyError;`), consumed at lines 173, 175, 176.
- What: one transient failure of `GET /api/exercise-state` (common in dev: `tsx watch` restart) disables Submit/Hint/Reveal until "Retry history" succeeds. Every exercise-tab switch disables Submit until the state round-trip completes.
- Fix: `const blocked = !!busy;` for Submit/Hint/Reveal. Keep `historyError` as the existing non-blocking warning + "Retry history" button (line 169). For first-paint safety (so a submit doesn't race the restore at line 84), gate only on `historyLoading && !edited.current`.

**P1-3. Output exercises: an empty (or accidental) Submit permanently caps mastery at "assisted" and reveals the answer — no client guard.**
- Files: client\src\components\ExercisePanel.tsx:173 (disabled guard covers quiz only); server\index.ts:205 (`if (!pass) recordReveal(ex.id)`), server\db.ts:75 + 134 (once `revealed=1`, future solves compute mastery `'assisted'`; never undone).
- What: for `output` type, Submit is enabled with an empty textarea. One misclick submits `''`, fails, triggers `recordReveal`, shows expected output, schedules assisted review, permanently prevents `independent` mastery.
- Fix: `disabled={blocked || ((exercise.type === 'quiz' || exercise.type === 'output') && answer.trim() === '')}` (consider written too). Optionally inline helper "Enter your predicted output first."

---

## P2 — Significant bugs, a11y, and UX gaps

**P2-1. Markdown re-parsed every keystroke; whole panel re-renders per CodeMirror change.**
- Files: client\src\md.tsx:6-13 (no memoization); ExercisePanel.tsx:137 (prompt), 150 (quiz options), 179 (hints).
- Fix: in `Markdown`, `const html = useMemo(() => marked.parse(source) as string, [source]);` and wrap in `React.memo`.

**P2-2. Draft auto-saved on mount before any edit — localStorage bloat, defeats submission-restore, pins stale starters.**
- File: ExercisePanel.tsx:73 interacting with lines 53-54 and 84.
- What: mounting writes a draft of the untouched starter → (a) one entry per visited exercise (quota pressure; save failure flips "Browser storage is unavailable" warning line 167); (b) `initialDraft` non-null makes restore-latest-submission branch (line 84) unreachable; (c) regenerated starters never show — users see stale copies.
- Fix: persist only after real edit (`if (edited.current)`), or skip when `answer === (exercise.starter ?? '') && criteria.length === 0`. Add `removeDraft(id)` to client\src\drafts.ts and delete draft on passing submit.

**P2-3. No "Reset to starter" affordance.**
- File: ExercisePanel.tsx:171-178. Fix: ghost button for code/output/written when `answer !== (exercise.starter ?? '')` → `editAnswer(exercise.starter ?? '')` + clear criteria; `window.confirm` acceptable.

**P2-4. "View solution" on an already-solved exercise schedules a bogus "needs more practice" review and sets revealed.**
- Files: ExercisePanel.tsx:176; server\index.ts:228-238 (`recordReveal` + `scheduleReview(ex, false, true)` unconditionally).
- Fix (server layer, minimal): in `/api/reveal`, skip `recordReveal`/`scheduleReview` when progress status is already `'solved'`.

**P2-5. CoursePage has no per-module or course-level progress rollup.**
- File: client\src\pages\CoursePage.tsx:30-52. Fix: module subtotal `· {solved}/{total}` + small `.xpbar.wide` in module `<h2>`; course-level bar under description. Data already in payload.

**P2-6. Keyboard focus lost after "Next exercise →" and after tab switches.**
- Files: client\src\pages\LessonPage.tsx:110 (panel remount via `key={active.id}`); ExercisePanel.tsx:177.
- Fix: ref the panel container (or `<h3>` at ExercisePanel.tsx:129 with `tabIndex={-1}`) and `.focus()` in an effect keyed on `active?.id` after user-initiated selection. Give `.exercise-position` `aria-live="polite"`.

**P2-7. Exercise tab strip is a toggle-button group, should be tabs with roving tabindex.**
- File: LessonPage.tsx:102-109 (`role="group"`, `aria-pressed`).
- Fix: `role="tablist"`/`role="tab"` + `aria-selected` + roving tabindex (ArrowLeft/Right), `role="tabpanel"` + `aria-labelledby` on panel wrapper.

**P2-8. CodeMirror focus indicator suppressed; no accessible name on the editor.**
- Files: styles.css:243 (`.cm-editor.cm-focused { outline: none; ... }`); ExercisePanel.tsx:139-143.
- Fix: 2px outline or `box-shadow: 0 0 0 2px var(--accent)` on `.cm-editor.cm-focused`; add extension `EditorView.contentAttributes.of({ 'aria-labelledby': 'editor-<id>' })`; `<label>` without htmlFor → `<span>`.

**P2-9. LearningPage `deferReview`: mislabeled error + unguarded refetch.**
- File: client\src\pages\LearningPage.tsx:76-84.
- Fix: on defer success call `setRetry((n) => n + 1)` to reuse guarded effect (lines 34-44); try/catch only around `api.deferReview`.

**P2-10. Review-target exercise shows no review context on arrival.**
- Files: LearningPage.tsx:120; LessonPage/ExercisePanel don't consume `reviewOf`/`skills` (api.ts:53-54 delivers them). Server preserves review until that specific candidate passes (server\learning.ts:40-42) — solving a sibling won't clear it.
- Fix: when `?exercise=` matches a due review (cross-check `api.learning()`), render banner above panel: "Review: {skillTitle} — solve this exercise without hints to clear it."

---

## P3 — Polish, dead code, minor bugs (abbreviated labels; full detail in audit)

Bugs/correctness:
- P3-1 App.tsx:16 — stats load failure never retried; statbar absent all session. Retry on window focus.
- P3-2 LessonPage.tsx:76 — `toggleBookmark` uses outer `data.bookmarked` not `previous.bookmarked` (stale closure). Fix: `!previous.bookmarked`.
- P3-3 ExercisePanel.tsx:82 — latest-result restore only when `reload === 0`; after Retry history it never restores. Track "restored" in a ref.
- P3-4 ExercisePanel.tsx:91 — `mastery !== 'new'` dead comparison; drop it (`|| !!mastery`).
- P3-5 drafts.ts — quiz drafts store option INDEX; reordered options silently select wrong answer. Store option text and match on restore. No `removeDraft` exists (ties to P2-2).
- P3-6 LessonPage.tsx:61 — tab clicks push history entries; Back steps through every selection. Consider `{ replace: true }`.

UI:
- P3-7 styles.css:111 — ≤1000px panel stacks below full lesson text; add "Jump to exercises ↓" anchor at narrow widths.
- P3-8 styles.css:323/325 — 90px scroll-margin-top applies at 700-1000px where topbar is static; scope it to min-width 1001px.
- P3-9 styles.css:117 vs 276 — duplicate .ex-tab sizing rules; consolidate.
- P3-10 styles.css:165-180 — only .btn.primary has hover; add hover for .btn.secondary/.ghost, .ex-tab, .quiz-opt.
- P3-11 styles.css:104 — .lesson-title needs min-width:0 + overflow-wrap:anywhere; same .upcoming-review-row > div:first-child (295).
- P3-12 client\index.html — no favicon, no theme-color meta, white flash before CSS; add inline `<style>html{background:#0d1117}</style>`, theme-color, SVG favicon.
- P3-13 styles.css 246-329 section overrides earlier rules; .quiz-options split across styles.css:140 and components\exercise.css:4. Consolidate.
- P3-14 single 801 kB chunk — React.lazy Playground + LessonPage routes (CodeMirror) or manualChunks.
- P3-15 .ex-tab.solved contrast borderline (~3.5:1); adjust tint/glyph.

A11y:
- P3-16 App.tsx:37-49 — stat meanings only in title tooltips; add aria-labels ("3 day streak", "42 of 2310 exercises solved").
- P3-17 ExercisePanel.tsx:179 — hints need aria-live="polite" + scrollIntoView newest hint.
- P3-18 Playground.tsx:60 — output pre lacks role="status"; editor lacks label. Mirror ExercisePanel.
- P3-19 ExercisePanel.tsx:156,160 — static ids output-answer/written-answer → per-exercise ids.

UX/polish:
- P3-20 No Ctrl+Enter submit/run — add keymap extension in ExercisePanel and Playground (highest-value tiny affordance).
- P3-21 80-char minimum for written answers unstated until failure (server\learning.ts:109); show "at least 80 characters" + live count near textarea (ExercisePanel.tsx:159).
- P3-22 Playground.tsx:8,15 — code loads post-mount → flash of default snippet; read draft in useState initializer like lang; clear stale `out` on error (line 30).
- P3-23 Dashboard.tsx:104 — course number is array index, not c.order; render `String(c.order).padStart(2,'0')`. (Matters: course orders may be non-contiguous.)
- P3-24 Dashboard.tsx:52 — role="search" div not a form; Enter does nothing → navigate to first result.
- P3-25 Dashboard.tsx:31 — setResults([]) each keystroke → flicker during 250ms debounce; keep previous results while searching.
- P3-26 CoursePage.tsx:20 — error state lacks "Browse courses" link; zero-module course renders nothing — add empty state.
- P3-27 LearningPage.tsx:166-168 — evidence skill <select> lists hundreds of skills unsorted; optgroup by course or filterable combobox.
- P3-28 /api/resume posted on every lesson open → "Pick up where you left off" means "last opened"; label it so if intentional.
- P3-29 ExercisePanel.tsx:184 — "0 attempts · 0 saved" flashes during load; render "…" while loading.
- P3-30 ExercisePanel.tsx:189 — "Restore this answer" clears rubric criteria (not stored); comment or store criteria.

Dead code/inconsistencies:
- P3-31 styles.css:179 — .btn.ghost.danger:hover dead (no danger class anywhere).
- P3-32 Playground.tsx:23-29 duplicates formatRun (ExercisePanel.tsx:19) with subtly different output; move to shared client/src/run.ts. Both hardcode "8s" (server TIMEOUT_MS=8000, server\grade-core.mjs:10) — centralize.
- P3-33 api.ts:19 — moduleCount fetched, never rendered ("6 modules" on dashboard cards would help).
- P3-34 api.ts — SkillSummary re-export unused; PublicExercise.skills/reviewOf unused in UI (see P2-10); GradeResult.operator never rendered.
- P3-35 api.ts — two fetch styles (get/post helpers vs verbose); unify. /api/hint typed `{hintsUsed}` but server returns full ExerciseState (server\index.ts:142) — retype and reuse.
- P3-36 Playground lang smuggled through Draft.criteria[0]; extend Draft with optional lang field or document.
- P3-37 md.tsx:5 — raw HTML unsanitized by design (local trusted content); verified no user input flows through Markdown. Keep invariant; add comment at Feedback/search render sites.

---

## APP MAP

Routing (client\src\main.tsx, createBrowserRouter, all nested under Layout; no errorElement, no catch-all — P1-1):
- `/` → Dashboard — debounced (250ms) search (GET /api/search); resume + bookmarks cards (GET /api/learning) with reviews-due count; course grid (GET /api/courses) with progress bars.
- `/course/:courseId` → CoursePage — breadcrumb, module sections, lesson rows with status dot + solved/total (GET /api/courses/:id).
- `/lesson/:courseId/:moduleId/:lessonId` → LessonPage — param guard wrapping keyed LessonContent; 2-col grid: left = breadcrumb, bookmark toggle (POST /api/bookmarks), lesson markdown, prev/next nav; right (sticky ≥1001px) = numbered exercise tabs synced to `?exercise=`, one ExercisePanel, completion banner. Debounce-posts /api/resume. Data: GET /api/lessons/:c/:m/:l.
- `/playground` → Playground — CodeMirror scratchpad, js/ts select, POST /api/run, localStorage draft.
- `/learning` → LearningPage — metrics cards; review queue with Practice link + defer (POST /api/reviews/defer) + upcoming; skill grid with independent/assisted/legacy bars + project-evidence lists; evidence form (POST /api/project-evidence); bookmark manager. Honors #bookmarks/#project-evidence hash scroll.

Components:
- App.tsx — Layout: sticky topbar (logo, NavLinks, statbar streak/solved/level + XP bar), StatsContext {stats, refresh} from GET /api/stats (refreshed on pass), scroll-to-top on pathname, Outlet.
- ExercisePanel.tsx — 4 exercise types: code (CodeMirror + Run POST /api/run + test list), quiz (radio fieldset), output (code display + prediction textarea), written (textarea + rubric checkboxes). Grading POST /api/grade|grade-quiz|grade-output|grade-written; hint POST /api/hint; reveal POST /api/reveal; per-exercise localStorage drafts; Feedback subcomponent (pass/fail + XP, per-test Input/Expected/Actual, console output, explanation + solution); submission history (GET /api/exercise-state) with restore. Exports formatRun.
- md.tsx — Markdown: marked (gfm) → dangerouslySetInnerHTML, trusted content, .md class.
- drafts.ts — readDraft/saveDraft, keys `bootforge:draft:v1:<exerciseId>`, {answer, criteria}, no delete.
- api.ts — typed fetch wrappers; shared j() error helper.

Server surface: Express :8020. GET /api/health, /api/courses, /api/courses/:id, /api/lessons/:c/:m/:l, /api/learning, /api/search?q, /api/exercise-state?exerciseId, /api/stats. POST /api/resume, /api/bookmarks, /api/hint, /api/project-evidence, /api/reviews/defer, /api/grade, /api/grade-quiz, /api/grade-output, /api/grade-written, /api/reveal, /api/run. JSON error envelope {error}; serves client/dist SPA in production. learning.ts: skill catalog from exercise skills (fallback `courseId/moduleId`), spaced reviews (cleared only by passing the specific candidate), overview, written grading (≥80 chars + all rubric boxes, always selfAssessed). Dev: Vite :5192 proxies /api → :8020.

CSS architecture:
- Tokens on :root in styles.css:1-13 — --bg #0d1117, --bg2 #161b22, --bg3 #1f2630, --border #30363d, --text #e6edf3, --muted #8b949e, --accent #58a6ff, --green #3fb950, --red #f85149, --gold #e3b341, --radius 8px. Dark theme only; no light mode, no prefers-color-scheme.
- One global sheet (styles.css ~345 lines) + one component sheet (components\exercise.css). Plain global CSS, shared tokens.
- Hardcoded non-token colors: .btn.primary blues (#1f6feb/#388bfd, styles.css:175-176) + ~8 rgba() tints (quiz picked, solved tab, grade pass/fail, hint, completion banner).
- Breakpoints: max-width 1000px (lesson 1-col, topbar static, sticky off) and 700px (mobile paddings, grids 1-col, metrics 2-col).
- Focus: global :focus-visible 2px accent outline (styles.css:246), CodeMirror suppresses it (P2-8). Fonts: system stack; code 'Cascadia Code', Consolas, monospace. CodeMirror `theme="dark"` + .cm-editor border overrides.
