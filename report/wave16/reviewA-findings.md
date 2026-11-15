# Reviewer A (product/UX): condensed findings (lead's copy)

No browser (Claude-in-Chrome "extension is not connected"). Evidence: [API] scripts vs scratch server on 8041, [CODE] reading. ux-api-flows.mjs 25/25. Scripts in ../reviewA/.

1. P0 [API+CODE] client/dist is stale (Nov 12 17:47; shared/tracks.ts and paths.ts are newer): bundle has no js-depth / interview track, so regex-text, dates-formatting, functional-patterns never render on /courses, Practice course picker, Settings Anki picker. Fix: rebuild; add the unplaced-courses fallback (ProgressPage.tsx:40 has it) to Dashboard.tsx:162-168, PracticePage, Settings.
2. P1 [API] minutesPerDay 10 -> newTarget 0 -> day one shows "Queue cleared" (server/today.ts:44-46; TodayPage.tsx:184). Fix: 10 min = 3 new; never "cleared" on an empty first day.
3. P1 [CODE] Submission history on solved work shows the stored passing answer + "Why this works" + reference (ExercisePanel.tsx:505-513) without setting visitAssisted; only "Restore" does. Fix: hide passing entries behind "Show my previous answer (counts as assisted)".
4. P1 [API] Concept reviews target courses never opened, including d3 (server/learning.ts:164-167 only blocks later courses). Fix: limit candidates to lessons with progress or tested out; difficulty <= source; sort Today's reviews path course first (dueReviewGroups).
5. P1 No key ideas / cumulative check anywhere (this wave's goal).
6. P2 newSolvedToday (today.ts:13-18) double counts a review solved for the first time, and counts pre-test / quick recall / skill-check passes as new.
7. P2 Pre-test gives a free guess on closed formats: 485/825 teaching lessons have a quiz in the pre-test; a pre-test miss is excluded from retry count (db.ts:190). Fix: prefer output/fill in probes.ts; a later pass of a missed closed probe = retried.
8. P2 First search 6.6 s (lazy index, search.ts:21,67). Warm after listen.
9. P2 First TS submit 11.2 s, button only says "Saving...". Warm TS worker; show "Type-checking...".
10. P2 Hidden cases without labels ("hidden case 4"): add labels / validator report.
11. P2 New formats only in courses 74-75 (14 calibrate, 8 review, 6 interview, 4 estimate, 3 diagram, 27 typed cards; 1,072 self-rated cards); Practice chips offered everywhere. Show per-scope count on chips; content work for design courses.
12. P2 Pre-test shows two full exercise panels above lesson text (LessonPage.tsx:316-326): compact card.
13. P2 Placement "Not now"/done and pre-test dismissals only in localStorage (TodayPage.tsx:10-12, LessonPage.tsx:419-429).
14. P2 Lesson and course pages fetch all of /api/learning (118 KB) for one field (LessonPage.tsx:106-111, CoursePage.tsx:32-36).
15. P3 Written answer passes with one sentence pasted 12 times (shared/written.ts ownWrittenChars): count distinct sentences.
16. P3 Self-rated flashcards show "5 XP" badge but earn 0.
17. P3 Today "+N more in the session" counts all due but session capped at 25 (TodayPage.tsx:129,81).
18. P3 Playground TS mode does not type-check: label or check.
19. P3 Breadcrumb "Courses / Progress" on Progress pages; "Skill check" vs "Placement check" naming; stale comment above /api/path.
20. P3 Typed flashcards include `back` in public payload; interview payload includes whole graph.

Confirmed working [API]: quiz miss explanation + retried half XP; written Mid/Senior; skill check 26 probes; test-out; mastery map; week; Anki; backup restore; redirects.

Not verified: any layout, themes, 390 px, console errors, keyboard shortcuts, Ctrl+K, timed mode, interview walk.

Design notes: idea states order not-taught / shaky / mastered / retrieved / taught; recap card at last teaching lesson of a module with 3 first-try probes (context 'recap', misses schedule reviews); checkpoints 12-15 items, <=20% quizzes, first try, per-idea results, offered on Today at milestones and 3 weeks later.
