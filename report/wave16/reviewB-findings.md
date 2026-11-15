# Reviewer B (assessment validity): condensed findings (lead's copy)

13,654 active. 177 gradeCode calls, sequential. Raw data + scripts: ../reviewB/ (static.json, code-*.json, flows.json, blind.json, tells-by-course.json, testout-by-lesson.json, accepted-mutants.txt, review-only-closed-units.json).

| Attack | Sample | Now | Baseline | Verdict |
|---|---|---|---|---|
| Lookup table of visible cases | 56 live + 3,012 static | 1/56; 1.1% static | 98% | fixed |
| Mutate input in place | 14 live + 265 static | 0% | 91% | fixed |
| One-token mutant, d3 | 22 | 11/22 raw, ~36% genuine | 68% | improved, weak |
| One-token mutant, security | 22 | ~9% genuine | - | good |
| TS type error fails | 15 | 15/15 fail | never checked | fixed |
| `@ts-nocheck` | 15 | 15/15 pass | - | hole |
| exit handler rewrites results.json | 5 | 5/5 pass | - | critical (deliberate cheat) |
| monkey-patch node:assert | 5 | 4/5 pass | - | critical (deliberate cheat) |
| Quiz longest option | 1,632 exhaustive | 64.8% (70.1% in 1-69) | 70.9% | unchanged |
| Steps longest | 1,978 | 54.1% (60.4% in 1-69) | 54.2% | unchanged |
| Retry-limit dodge via context:'pretest' | live | independent + full XP | - | critical |
| estimate bisection | 4 | passes only assisted | - | ok |
| diagram connect-all | 3 | 2/3 | - | weak |
| interview random | 6 | 9% | - | good |
| calibrate length-rank | 14 | 7/14 | - | weak |
| review flag-all-added=security | 8 | 3/8 | - | weak |
| typed flashcard (back in payload) | 27 | 25/27 | - | hole |

## Findings
- B-1 CRITICAL grade-core RUNNER: learner module can rewrite results.json in an exit handler, or blank the shared node:assert instance. Fix needs grade-core (realm/worker; results on unreachable fd). GRADER SOURCE: deferred (would invalidate validation).
- B-2 CRITICAL server/index.ts:39 gradeContext trusts req.body.context; a miss with context 'pretest' is excluded from failedBefore (db.ts:190) so a later pass is independent/full XP. 'check' suppresses review and drives test-out. Fix: derive context server-side; probe/pretest pass never independent+full XP.
- B-3 CRITICAL db.ts:116 recordSolve: a second clean submission upgrades assisted -> independent. Fix: non-promotable except through a later due review.
- B-4 HIGH `// @ts-nocheck` / @ts-ignore / any defeat the TS gate; 0 of 401 TS exercises carry typeTests.
- B-5 HIGH toPublic (server/content.ts) keeps the full hints array in the lesson payload: reading there avoids the assisted mark.
- B-6 HIGH typed flashcards: publicView keeps `back` (interactive-core.mjs), 25/27 pass by typing its bold span.
- B-7 HIGH d3 boundary mutants accepted (add the missing boundary case):
  - dates-formatting/formatting/numbers-validation/parse-us-date-strict: month < 1 -> <= 1
  - interview-coding/hashing-pointers/two-pointers/trap-water: lo < hi -> <=
  - interview-coding/windows-stacks/monotonic-stack/largest-rectangle: heights[top] > h -> >=
  - project-inventory/reservations/reserving/reserve-order: l.qty <= 0 -> < 0
  - code-reading/refactor-review/refactor-safely/refactor-payroll: gross <= 50000 -> <
  - background-jobs/foundations/job-lifecycle/job-store: event.retryAt > now -> >=
  - system-design-interview/fresh-prompts/crawler-metrics/crawl-order: pathname.length > 1 -> >= 1
  - design-leveling/driving/redirects-pushback/pushback-response: against > support -> >=
- B-8 HIGH test-out via API with quiz probes + longest-option heuristic: 235 of 825 teaching lessons certain. Fix: no quiz as test-out probe where a non-quiz exists.
- B-9 MED tells unchanged. 15 worst (longest %/n): security-auth 96/27, sql-advanced 90/42, system-design-crud 90/61, react-fundamentals 90/39, react-ts 86/50, design-patterns 86/28, regex-text 85/34, fullstack-crud 84/43, api-design 83/35, security-architecture 83/52, debugging-craft 82/51, async-js 82/73, web-a11y-html 79/34, design-mock-loops 78/83, api-integrations 78/50. Steps: design-mock-loops 97/60, security-architecture 95/42, design-follow-ups 93/46, architecture-evolution 89/44. Justification tail in 33.2% of correct options vs 13.5% of distractors. No position bias.
- B-10 MED d2+ floor: of 5,155 d2+ code, 22.5% <3 tests, 42.6% <2 hints; 248 of 303 weak-test-ids still under floor; 225 code exercises with one runtime test.
- B-11 MED calibrate (vary sample length), review (mix categories, add an ok added line: review-tool-dispatch, review-summary-render, review-rag-endpoint), diagram (add sync path/noPath assertion: dia-tour-sketch, dia-slow-report).
- B-12 MED reading/behavioral courses completable mostly through guessable/self-assessed items (read-react 0% generative required, read-node 9%, interview-behavioral 4%). Written lorem with boxes ticked earns xp 20.
- LOW: /api/export/anki?misses=1 leaks expected outputs without assisted mark; 30 concept units over 150 exercises.

## Checkpoint / key-idea evidence rules (item 7)
Count toward mastered: first-try unassisted pass on generative formats (code, output, fill, typed recall once B-6 closed) under a server-set context, plus a confirming first-try pass at least 1 day later. Never count: quizzes/steps from courses with the longest-option tell, passes after a wrong submission, hinted/revealed, self-assessed, client-supplied context. Checkpoint: first try only, no feedback until the end, at least one generative item per idea, quiz never sole evidence, no item already solved recently, rotate across retakes, server-authoritative context, unlock nothing from closed-click-only evidence.
