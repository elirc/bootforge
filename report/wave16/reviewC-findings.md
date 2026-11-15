# Reviewer C (curriculum / key ideas): condensed findings (lead's copy of the agent's final message)

Data: ../reviewC/key-ideas.proposal.json (11 tracks, 87 entries, statements 40-80 words), summary-table.md, measure.json, globals.out.txt, gaps.out.txt. 13,654 active of 15,806. Keyword counts are estimates; retag counts are candidate pools, read before tagging. No server was driven: S1/S3/S4 are from reading code.

## Structural (engine)
- S1 Concept lifetime cap: `reviews.skill_id` is the primary key, so one pending review per concept; ladder 2/7/21/60/150 then the unit retires after two 60+ clears. A concept gets about 5 cross-course reviews ever, whatever its size (immutability 514 carriers = structured-logging 1). Tagging more adds zero retrievals. Fixes: (a) split giant ids into narrower key-idea ids; (b) un-retire / reset long_clears when the learner starts a new course carrying the concept; (c) per-track concept units.
- S2 `debugging` is a format tag: 1,111 of 1,177 spots carry it (1,244 carriers, 74 courses, one unit); 151 spots carry it alone. Drop as default spot tag; add `debugging-loop`, `reading-errors`.
- S3 Interleaving stops after course 15: warmup bridges only in 14 core courses; Quick recall only courses 1-32 and only from the same course's lab (never cross-course). 10 of 30 required job-ready courses have neither (git-workflow, css-layout, forms-ux, auth-flows, data-access, testing-apps, both projects, crud-updates, delivery-workflow). Skill check is per course.
- S4 reviewCandidate compares course.order, not path position: blocks 46 (source, earlier-path-course) pairs (e.g. engineering-practice order 16 at path step 29).
- S5 Near-duplicate ids to merge: validation, request-validation -> crud-validation; structured-logging/alerting/percentiles/tracing -> observability; circuit-breaker -> reliability; outbox -> delivery-semantics; complexity -> big-o; consistent-hashing -> partitioning; job-queues -> background-jobs; regex-match/split/flags/replace -> one id.
- Tag coverage is too high, not low: 74% catalog, 37 of 75 courses over 70%, 17 at 96-100%. 167 ids: 80 single-course, 11 with <6 carriers, 7 with >400. 21 of 77 key ideas have no id.
- The "cap concept size" rule is not in CONTENT_GUIDE; add it.

## Verdicts: 77 unique ideas: 17 ok, 34 weak, 21 missing (untagged), 5 missing.

## Top gaps (fix)
1 effect-cleanup: new id, retag ~74, items in forms-ux + project-expenses, recap.
2 n-plus-one: 9 carriers (data-access only) vs 134 untagged; retag; query-count item in project-task-api, crud-relations.
3 indexing: no id; only real lesson is sql-advanced (not on job-ready). New id, retag 54, index + EXPLAIN QUERY PLAN exercise in sql-data and data-access.
4 async-error-handling: new id, retag 65; missing-await spot+fix in express-api; Promise.all failure output item in fullstack-crud.
5 password-storage: security-auth still has learners WRITE salted SHA-256 (hash-password, verify-password, d3 login-lookup); 28 active exercises mention SHA-256 with passwords, 11 without a slow KDF. Scrypt rewrite, then new id retag 83.
6 lost-updates: new id, retag 118 (watch ETag false positives); version-check spot+fix in crud-updates.
7 reading-errors: only lesson in optional debugging-craft; add 6 "which line, which value" output items in node-core, express-api, react-state.
8 regression-tests: new id; 5 test-writing items (course 16 harness) in express-api, sql-data, react-state, fullstack-crud, crud-updates.
9 edge-cases: narrow retag ~120.
10 a11y after web-a11y-html: semantic-html 0/15 later path courses; retag forms-ux/error-ux; add role/label assertions to render() exercises.
11 css-layout: zero carriers outside own course.
12 server-state-cache new id (160). 13 patch-semantics new id (48). 14 time-zones new id + module. 15 money-rounding new id (precise query). 16 observability merge + request-id middleware item. 17 version-control 21-course gap. 18-20 deployment / background-jobs / backoff-retry: home courses off the path. 21 cookie-security. 22 test-doubles. 23 soft-delete. 24 authorization in auth-flows (2 tags / 196). 25 trade-offs, requirements-first.
Also: interview-coding tags none of 186 exercises with big-o/hash-maps/two-pointers; crud-updates PATCH module carries only http-semantics.

## Path (D1)
- data-access is best-after sql-advanced which is not on the path. Never required on job-ready: deployment-ops, background-jobs, api-integrations, performance-caching, node-tooling, sql-advanced, dates-formatting; debugging-craft and client-state optional only; ai-assisted-dev absent. Cheapest fix: add as optional steps (or "module steps").
## Missing content not in report 04 (D2)
ORM/query builder use; runtime schema validation and shared contracts (zod-style); Node server lifecycle (config validation at startup, SIGTERM graceful shutdown, pool sizing); automated a11y checks/role queries; data export/delete; feature flags, CSV import with per-row errors.
## Worst value (D3)
debugging spot pile; core Practice Labs 35% of core; systems-view lessons in beginner courses (224); architecture track 57% click; 80 single-course micro-ids.
