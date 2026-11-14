# Brief: "Go deeper" explanations (content agents `deep-1` … `deep-9`)

BootForge is a local, boot.dev-style upskilling app for CRUD web development (JS/TS/Node/React/SQL). Under each
lesson's text there is now a **Go deeper** button. Clicking it reveals an in-depth explanation for learners who want
more than the lesson text. You write those explanations for the courses assigned to you.

## Where and what
- Write one file per course: `content/deep/<courseId>.json`:
  ```json
  { "course": "<courseId>", "lessons": { "<moduleId>/<lessonId>": { "markdown": "..." } } }
  ```
- Cover **every core lesson**: every lesson with at least one `tier: 'core'` exercise once tiers are applied. Run
  `node tools/deep.mjs --coverage` to list them. Skip practice labs and optional lessons.
- For each lesson, read the lesson first:
  - its `explanation` and core exercises in `content/build/<courseId>.json`;
  - its key ideas in `content/key-ideas/<courseId>.json`.
  
  The deep dive must **add** depth, not repeat the lesson.

## Each deep dive (250–700 words; the checker allows 200–1000)
Use `###` headings; the dive renders inside the lesson, so no `#`/`##`. Pick the 3–4 sections that fit the lesson:
- **How it works underneath:** the mechanism. For example: the event loop phases, how V8 compares, what the SQLite
  planner does, how React schedules renders, what the HTTP spec says.
- **Edge cases and gotchas:** concrete inputs that break naive code, each with a short code example.
- **In production:** how this shows up in a real CRUD app or code review, and what senior engineers watch for.
- **Common misconceptions:** a wrong belief, why it's wrong, and the correct model.
- **Connections:** how this lesson's idea links to earlier and later topics. Name course or lesson titles in plain
  text, no links.

Include at least one short code block where the topic is code. Be precise and current for Node 22, React 18,
Express 4, TypeScript 5 and SQLite. Mention Postgres, React 19 or Express 5 differences only as clearly labelled
notes.

## Hard rules
- **Accuracy over breadth.** Never invent APIs, flags or numbers. If unsure, leave it out.
- No external links, no `~~~viz` fences, no `#`/`##` headings. Close every code fence.
- Escape nothing special: this is JSON. Write the file with a small Node script that builds an object and calls
  `JSON.stringify(obj, null, 2)`, so quotes and newlines are escaped correctly. Put that script in your scratch
  folder, never in the repo.
- Edit ONLY `content/deep/<your courses>.json`. Do not touch course sources, builds, or any other file.
- Never run git commands. Never run `tools/validate.mjs` without `--course`. You do not need generate or validate at all.

## Gate
- `node tools/deep.mjs --check --course <id>` prints "Deep dives valid. ✓" for each of your courses.
- `node tools/deep.mjs --coverage` shows N/N for each of your courses.

Final message: at most 120 words, giving courses, lessons covered, and anything skipped.
