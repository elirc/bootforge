import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, ref, S, has, TASK } from './_task.mjs';

const M = 'domain-model';

// ---------- Lesson 1: the task model ----------

const taskModel = lesson('task-model', 'The Task Model', `
## The project

Across this course you build one backend: a **task tracker API**. Users sign in, create tasks, move them through \`todo → doing → done\`, tag them, and list them with filters and pages. Each lesson adds one layer and reuses the code from the lessons before it:

1. **Domain model and validation** (this module): plain functions, no I/O.
2. **SQLite schema and repository**: real \`node:sqlite\` in memory.
3. **Route handlers**: pure functions over a fake \`req\`/\`res\` recorder (a simulation of Express, no server).
4. **Auth and ownership**: who may see and change which task.
5. **Lists and tests**: filtering, sorting, cursor pages, and tests for the whole thing.

You already met handlers in *Express APIs* and repositories in *Full-Stack CRUD Patterns*. Here you assemble them into one coherent project and make the design decisions yourself.

## Start with the domain, not the routes

The domain layer answers "what is a task and what are the rules?" It has no HTTP and no SQL, so it is fast to test and easy to change. A task in this project looks like this:

\`\`\`js
{
  id: 7, ownerId: 1,
  title: 'Write report', description: '',
  status: 'todo',            // 'todo' | 'doing' | 'done'
  priority: 'medium',        // 'low' | 'medium' | 'high'
  dueDate: '2026-11-01',     // 'YYYY-MM-DD' or null
  tags: ['work'],            // lowercase, unique
  version: 1,                // bumps on every change
  createdAt: 100, updatedAt: 100, completedAt: null,
}
\`\`\`

### Worked example: building a task from input

\`\`\`js
function makeTask(input, { id, ownerId, now }) {
  return {
    id, ownerId,
    title: input.title.trim(),
    description: input.description ?? '',
    status: 'todo',
    priority: input.priority ?? 'medium',
    dueDate: input.dueDate ?? null,
    tags: [...(input.tags ?? [])],
    version: 1, createdAt: now, updatedAt: now, completedAt: null,
  };
}
\`\`\`

Line by line: \`id\`, \`ownerId\` and \`now\` come from the **server**, never from the client's input. \`status\` is always \`'todo'\` for a new task. \`??\` fills a default only when the field is missing (\`null\` or \`undefined\`). The tags array is copied, so later changes to the caller's array cannot leak into the task. Time is passed in as \`now\`, so tests control it.

### Common mistakes

- Copying the whole input with \`{ ...input }\`. A client could then send \`ownerId\` or \`status: 'done'\` and you would store it.
- Using \`||\` for defaults when a falsy value is valid. \`input.description || ''\` is fine, but \`input.count || 10\` turns a real \`0\` into \`10\`.
- Calling \`Date.now()\` inside domain functions. Pass the time in.
- Comparing dates as \`Date\` objects with time zones. Plain \`'YYYY-MM-DD'\` strings compare correctly with \`<\` and \`>\`.
`, [
  quiz({
    slug: 'quiz-domain-first',
    prompt: 'Why does this project write the task rules as plain functions before any route or SQL code?',
    options: [
      'Plain functions with no I/O are fast to test and can be reused by handlers, scripts, and tests alike',
      'Express handlers cannot call functions that touch a database, so the rules must be kept apart',
      'SQLite cannot store objects, so the rules must live in JavaScript',
      'It makes the API respond faster in production, because pure functions are compiled ahead of time by Node',
    ],
    answer: 0,
    hints: ['Think about what you need to run a test for "a new task starts as todo".'],
    explanation: 'Rules like "a new task starts as todo" do not need a server or a database. Keeping them in pure functions lets every other layer reuse them and lets you test them in microseconds.',
  }),
  outputEx({
    slug: 'output-default-operators',
    prompt: 'The input has an empty description and a priority of `null`. Predict what this prints.',
    code: code`
      const input = { title: 'Pay rent', description: '', priority: null };
      const a = input.description ?? 'none';
      const b = input.priority ?? 'medium';
      const c = input.description || 'none';
      console.log(a === '' ? '(empty)' : a, b, c);
    `,
    hints: ['`??` only replaces `null` and `undefined`. `||` replaces every falsy value.'],
    explanation: '`??` keeps the empty string, so `a` is `""`, printed as `(empty)`. `null ?? "medium"` gives `"medium"`. `||` treats `""` as falsy, so `c` becomes `"none"`.',
  }),
  stepsEx({
    slug: 'worked-make-task',
    title: 'Designing makeTask',
    prompt: 'Goal: write `makeTask(input, { id, ownerId, now })`, which turns validated client input into a full task object.',
    steps: [
      { text: 'Start by listing where each field comes from. **Server-owned:** `id`, `ownerId`, `version`, `createdAt`, `updatedAt`, `completedAt`. **Client-owned:** `title`, `description`, `priority`, `dueDate`, `tags`. `status` is a rule: new tasks always start as `todo`.',
        question: 'A client sends `{ title: "x", status: "done" }`. What status should the new task have?',
        options: ['"done", because the client asked for it', '"todo", because new tasks always start there', 'It should throw an error, because status is set by the server'], answer: 1 },
      { text: 'The status is `"todo"` no matter what the client sends. Ignoring server-owned fields in input is the simplest defense against **mass assignment**: a client setting fields it should not control. Next, defaults: `priority` defaults to `"medium"` and `dueDate` to `null`.',
        question: 'Which expression gives the right default for `dueDate` without replacing a valid value?',
        options: ['`input.dueDate || null`', '`input.dueDate ?? null`', 'Both work the same here'], answer: 2 },
      { text: 'Here both work, because a valid due date is never falsy (it is a non-empty string). Prefer `??` anyway: it states the intent, "only when missing". Last, **copy arrays** from input so the task does not share them with the caller.',
        question: 'What could go wrong with `tags: input.tags`?',
        options: ['Nothing; arrays are copied on assignment', 'Pushing to the caller\'s array later would also change the task\'s tags'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction makeTask(input, { id, ownerId, now }) {\n  return {\n    id, ownerId,\n    title: input.title.trim(),\n    description: input.description ?? \'\',\n    status: \'todo\',\n    priority: input.priority ?? \'medium\',\n    dueDate: input.dueDate ?? null,\n    tags: [...(input.tags ?? [])],\n    version: 1, createdAt: now, updatedAt: now, completedAt: null,\n  };\n}\n```' },
    ],
    hints: ['Sort the fields into "the server decides" and "the client decides".'],
    explanation: 'Building the object field by field (instead of spreading input) means only the fields you list can be set. Server-owned values come from the second argument, defaults use `??`, and arrays are copied.',
    skills: ['immutability'],
  }),
  fnEx({
    slug: 'normalize-title',
    title: 'Normalize a title',
    prompt: 'Export `normalizeTitle(raw)`. Trim the ends and collapse every run of whitespace inside the title (spaces, tabs, newlines) into one space. Example: `"  Buy\\t milk  "` becomes `"Buy milk"`.',
    fn: 'normalizeTitle',
    starter: S('normalizeTitle(raw)'),
    solution: "export function normalizeTitle(raw) {\n  return raw.trim().replace(/\\s+/g, ' ');\n}",
    cases: [
      { args: ['  Buy\t milk  '], expect: 'Buy milk' },
      { args: ['Write   the\nreport'], expect: 'Write the report' },
      { args: ['Done'], expect: 'Done' },
      { args: ['   '], expect: '' },
    ],
    hints: ['`trim()` handles the ends.', 'A regex with `\\s+` and the `g` flag matches every whitespace run.'],
    explanation: '`trim()` removes outer whitespace and `replace(/\\s+/g, " ")` turns each inner run into one space. Normalizing on the way in means two tasks titled "Buy milk" and "Buy  milk" look the same in lists and searches.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'normalize-tags',
    title: 'Normalize tags',
    prompt: 'Export `normalizeTags(tags)`. Trim and lowercase each tag, drop empty ones, and remove duplicates, keeping the first occurrence order. If `tags` is not an array, return `[]`.',
    fn: 'normalizeTags',
    starter: S('normalizeTags(tags)'),
    solution: "export function normalizeTags(tags) {\n  if (!Array.isArray(tags)) return [];\n  const out = [];\n  for (const raw of tags) {\n    const tag = String(raw).trim().toLowerCase();\n    if (tag && !out.includes(tag)) out.push(tag);\n  }\n  return out;\n}",
    cases: [
      { args: [[' Work', 'home', 'WORK ']], expect: ['work', 'home'] },
      { args: [['urgent', '', '  ']], expect: ['urgent'] },
      { args: [[]], expect: [] },
      { args: [null], expect: [] },
      { args: [['b', 'a', 'B']], expect: ['b', 'a'] },
    ],
    hints: ['Normalize first, then check for duplicates against what you already kept.', 'Skip a tag when it is empty after trimming.'],
    explanation: 'Comparing tags only after trimming and lowercasing is what makes `"Work"` and `"work "` the same tag. Keeping first-seen order avoids surprising the user who typed them.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-is-overdue',
    title: 'Is the task overdue?',
    prompt: 'Arrange the lines into `isOverdue(task, today)`. A task is overdue when it has a due date before `today` (both `YYYY-MM-DD` strings) and is not done.',
    lines: [
      'function isOverdue(task, today) {',
      '  if (task.status === "done") return false;',
      '  if (task.dueDate === null) return false;',
      '  return task.dueDate < today;',
      '}',
    ],
    distractors: ['  return task.dueDate <= today;'],
    hints: ['A task due today is not overdue yet.'],
    explanation: 'The guards rule out finished tasks and tasks with no due date. `YYYY-MM-DD` strings compare correctly with `<`. The `<=` distractor would mark a task due today as overdue.',
  }),
  fnEx({
    slug: 'is-overdue',
    title: 'Overdue check',
    prompt: 'Export `isOverdue(task, today)`. Return `true` when `task.dueDate` is a `YYYY-MM-DD` string earlier than `today` and `task.status` is not `"done"`. Tasks with `dueDate: null` are never overdue.',
    fn: 'isOverdue',
    starter: S('isOverdue(task, today)'),
    solution: "export function isOverdue(task, today) {\n  if (task.status === 'done' || task.dueDate === null) return false;\n  return task.dueDate < today;\n}",
    cases: [
      { args: [{ status: 'todo', dueDate: '2026-10-01' }, '2026-10-17'], expect: true },
      { args: [{ status: 'doing', dueDate: '2026-10-17' }, '2026-10-17'], expect: false },
      { args: [{ status: 'done', dueDate: '2026-01-01' }, '2026-10-17'], expect: false },
      { args: [{ status: 'todo', dueDate: null }, '2026-10-17'], expect: false },
      { args: [{ status: 'todo', dueDate: '2025-12-31' }, '2026-01-01'], expect: true },
    ],
    hints: ['Zero-padded date strings sort the same way as the dates they represent.', "Rule out `status === 'done'` and a `null` due date first; then a plain `<` between the two strings decides it, and a task due today is not overdue."],
    explanation: 'Because the format is fixed-width and most-significant first, string comparison is date comparison. No `Date` objects means no time zone surprises.',
  }),
  spotEx({
    slug: 'spot-shared-defaults',
    title: 'Tags leak between tasks',
    prompt: 'After `const a = makeTask({ title: "A" }); a.tags.push("x"); const b = makeTask({ title: "B" });`, task `b` already has the tag `"x"`. Click the line that causes it.',
    code: code`
      const DEFAULT_TAGS = [];
      function makeTask(input) {
        return {
          title: input.title.trim(),
          status: 'todo',
          tags: input.tags ?? DEFAULT_TAGS,
        };
      }`,
    bugLines: [6],
    hints: ['How many arrays exist when two tasks are created without tags?'],
    explanation: 'Every task created without tags points at the same `DEFAULT_TAGS` array, so pushing to one task\'s tags changes all of them. Line 6 should create a fresh copy, for example `tags: [...(input.tags ?? [])]`.',
    skills: ['immutability'],
  }),
  fnEx({
    slug: 'sort-tasks',
    title: 'Sort for the "my tasks" screen',
    prompt: 'Export `sortTasks(tasks)`. Return a **new** array sorted by priority (`high`, then `medium`, then `low`), then by `dueDate` ascending with `null` due dates last, then by `id` ascending. Do not mutate the input.',
    fn: 'sortTasks',
    starter: S('sortTasks(tasks)'),
    solution: "const RANK = { high: 0, medium: 1, low: 2 };\nexport function sortTasks(tasks) {\n  return [...tasks].sort((a, b) => {\n    if (RANK[a.priority] !== RANK[b.priority]) return RANK[a.priority] - RANK[b.priority];\n    if (a.dueDate !== b.dueDate) {\n      if (a.dueDate === null) return 1;\n      if (b.dueDate === null) return -1;\n      return a.dueDate < b.dueDate ? -1 : 1;\n    }\n    return a.id - b.id;\n  });\n}",
    cases: [
      { args: [[{ id: 1, priority: 'low', dueDate: null }, { id: 2, priority: 'high', dueDate: null }, { id: 3, priority: 'medium', dueDate: null }]], expect: [{ id: 2, priority: 'high', dueDate: null }, { id: 3, priority: 'medium', dueDate: null }, { id: 1, priority: 'low', dueDate: null }] },
      { args: [[{ id: 1, priority: 'high', dueDate: null }, { id: 2, priority: 'high', dueDate: '2026-11-02' }, { id: 3, priority: 'high', dueDate: '2026-11-01' }]], expect: [{ id: 3, priority: 'high', dueDate: '2026-11-01' }, { id: 2, priority: 'high', dueDate: '2026-11-02' }, { id: 1, priority: 'high', dueDate: null }] },
      { args: [[{ id: 9, priority: 'medium', dueDate: '2026-01-01' }, { id: 4, priority: 'medium', dueDate: '2026-01-01' }]], expect: [{ id: 4, priority: 'medium', dueDate: '2026-01-01' }, { id: 9, priority: 'medium', dueDate: '2026-01-01' }] },
      { args: [[]], expect: [] },
    ],
    hints: ['Map priorities to numbers with a small lookup object.', 'Compare one key at a time and only fall through to the next key on a tie.', 'Handle `null` due dates before comparing strings.'],
    explanation: 'A multi-key comparator returns as soon as one key differs. A rank table turns priority names into sortable numbers, the null checks push undated tasks to the end, and `id` makes the order fully deterministic. Spreading into a new array keeps `sort` from mutating the caller\'s list.',
    skills: ['data-transformation', 'immutability'],
  }),
  fnEx({
    slug: 'task-summary',
    title: 'Dashboard counts',
    prompt: 'The dashboard header shows counts. Export `taskSummary(tasks, today)` returning `{ total, todo, doing, done, overdue }`. A task is overdue when its `dueDate` (a `YYYY-MM-DD` string or `null`) is before `today` and its status is not `done`.',
    fn: 'taskSummary',
    starter: S('taskSummary(tasks, today)'),
    solution: "export function taskSummary(tasks, today) {\n  const out = { total: tasks.length, todo: 0, doing: 0, done: 0, overdue: 0 };\n  for (const t of tasks) {\n    out[t.status]++;\n    if (t.status !== 'done' && t.dueDate !== null && t.dueDate < today) out.overdue++;\n  }\n  return out;\n}",
    cases: [
      { args: [[{ status: 'todo', dueDate: '2026-10-01' }, { status: 'doing', dueDate: null }, { status: 'done', dueDate: '2026-01-01' }, { status: 'todo', dueDate: '2026-10-17' }], '2026-10-17'], expect: { total: 4, todo: 2, doing: 1, done: 1, overdue: 1 } },
      { args: [[], '2026-10-17'], expect: { total: 0, todo: 0, doing: 0, done: 0, overdue: 0 } },
      { args: [[{ status: 'doing', dueDate: '2025-12-31' }, { status: 'doing', dueDate: '2026-01-02' }], '2026-01-01'], expect: { total: 2, todo: 0, doing: 2, done: 0, overdue: 1 } },
    ],
    hints: ['Start every counter at 0 so empty statuses still appear.', 'Reuse the overdue rule from the previous exercise.'],
    explanation: 'One pass over the tasks fills every counter. Initializing all keys up front means the dashboard always gets the same shape, even when a status has no tasks, and the overdue rule stays identical to `isOverdue`.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'make-task',
    title: 'Challenge: makeTask',
    difficulty: 3,
    prompt: `Export \`makeTask(input, { id, ownerId, now })\`. The input is already validated. Return a full task:

- \`id\`, \`ownerId\` from the second argument (ignore any \`id\`, \`ownerId\`, \`status\`, \`version\` or timestamps in \`input\`)
- \`title\`: trimmed, inner whitespace runs collapsed to one space
- \`description\`: trimmed, default \`''\`
- \`status\`: always \`'todo'\`
- \`priority\`: default \`'medium'\`
- \`dueDate\`: default \`null\`
- \`tags\`: trimmed, lowercased, empty ones dropped, de-duplicated (first occurrence wins), default \`[]\`
- \`version: 1\`, \`createdAt\` and \`updatedAt\` equal to \`now\`, \`completedAt: null\`

Do not mutate \`input\` or share its arrays.`,
    starter: S('makeTask(input, { id, ownerId, now })'),
    solution: `export function makeTask(input, { id, ownerId, now }) {
  const tags = [];
  for (const raw of input.tags ?? []) {
    const tag = String(raw).trim().toLowerCase();
    if (tag && !tags.includes(tag)) tags.push(tag);
  }
  return {
    id,
    ownerId,
    title: input.title.trim().replace(/\\s+/g, ' '),
    description: (input.description ?? '').trim(),
    status: 'todo',
    priority: input.priority ?? 'medium',
    dueDate: input.dueDate ?? null,
    tags,
    version: 1,
    createdAt: now,
    updatedAt: now,
    completedAt: null,
  };
}`,
    tests: [
      t('fills defaults', `${has('makeTask')} const got = mod.makeTask({ title: '  Plan   trip ' }, { id: 5, ownerId: 2, now: 900 }); assert.deepStrictEqual(got, { id: 5, ownerId: 2, title: 'Plan trip', description: '', status: 'todo', priority: 'medium', dueDate: null, tags: [], version: 1, createdAt: 900, updatedAt: 900, completedAt: null });`),
      t('keeps provided values', `${has('makeTask')} const got = mod.makeTask({ title: 'A', description: ' notes ', priority: 'high', dueDate: '2026-12-01', tags: ['Home', 'home ', 'x'] }, { id: 1, ownerId: 1, now: 5 }); assert.equal(got.description, 'notes'); assert.equal(got.priority, 'high'); assert.equal(got.dueDate, '2026-12-01'); assert.deepStrictEqual(got.tags, ['home', 'x']);`),
      t('ignores server-owned fields in input', `${has('makeTask')} const got = mod.makeTask({ title: 'A', id: 99, ownerId: 42, status: 'done', version: 7, createdAt: 1, completedAt: 1 }, { id: 3, ownerId: 1, now: 50 }); assert.equal(got.id, 3); assert.equal(got.ownerId, 1); assert.equal(got.status, 'todo'); assert.equal(got.version, 1); assert.equal(got.createdAt, 50); assert.equal(got.completedAt, null);`),
      t('does not share or mutate input arrays', `${has('makeTask')} const input = { title: 'A', tags: ['a'] }; const got = mod.makeTask(input, { id: 1, ownerId: 1, now: 1 }); got.tags.push('b'); assert.deepStrictEqual(input.tags, ['a']); assert.deepStrictEqual(input, { title: 'A', tags: ['a'] });`),
    ],
    hints: ['Build the object field by field rather than spreading `input`.', 'Normalize tags with a loop that skips empties and duplicates.', 'Use `??` for each default.'],
    explanation: 'Listing fields explicitly is what blocks mass assignment: there is no way for `status` or `ownerId` from the client to reach the result. Normalizing title and tags at creation time keeps every later layer (SQL, search, filters) simple, and the injected `now` makes the timestamps testable.',
    skills: ['immutability', 'crud-validation'],
  }),
  codeEx({
    slug: 'duplicate-task',
    title: 'Duplicate a task',
    prompt: `Users can duplicate a task as a template. Export \`duplicateTask(task, { id, now })\` that returns a **new** task:

- same \`ownerId\`, \`description\`, \`priority\`, \`dueDate\`
- \`title\` with \`" (copy)"\` appended
- \`tags\`: a new array with the same tags
- \`id\` and timestamps (\`createdAt\`, \`updatedAt\`) from the second argument
- reset \`status\` to \`'todo'\`, \`version\` to \`1\`, \`completedAt\` to \`null\`

The original task must not change.`,
    starter: S('duplicateTask(task, { id, now })'),
    solution: `export function duplicateTask(task, { id, now }) {
  return {
    ...task,
    id,
    title: task.title + ' (copy)',
    tags: [...task.tags],
    status: 'todo',
    version: 1,
    createdAt: now,
    updatedAt: now,
    completedAt: null,
  };
}`,
    tests: [
      t('copies and resets', `${has('duplicateTask')} ${TASK} const src = task({ id: 4, status: 'done', version: 6, completedAt: 300, priority: 'high', tags: ['a'], dueDate: '2026-11-11' }); const got = mod.duplicateTask(src, { id: 10, now: 500 }); assert.deepStrictEqual(got, { id: 10, ownerId: 1, title: 'Write report (copy)', description: '', status: 'todo', priority: 'high', dueDate: '2026-11-11', tags: ['a'], version: 1, createdAt: 500, updatedAt: 500, completedAt: null });`),
      t('original untouched and tags not shared', `${has('duplicateTask')} ${TASK} const src = task({ tags: ['a'] }); const before = structuredClone(src); const got = mod.duplicateTask(src, { id: 2, now: 1 }); got.tags.push('b'); assert.deepStrictEqual(src, before);`),
      t('copying a copy keeps owner and description', `${has('duplicateTask')} ${TASK} const src = task({ id: 6, ownerId: 2, title: 'Plan (copy)', description: 'notes', priority: 'low', status: 'doing', version: 3, createdAt: 5, updatedAt: 9 }); const got = mod.duplicateTask(src, { id: 8, now: 77 }); assert.deepStrictEqual(got, { id: 8, ownerId: 2, title: 'Plan (copy) (copy)', description: 'notes', status: 'todo', priority: 'low', dueDate: null, tags: [], version: 1, createdAt: 77, updatedAt: 77, completedAt: null }); assert.notStrictEqual(got.tags, src.tags);`),
    ],
    hints: ['Spreading the task copies the top-level fields; then override the ones that must change.', 'Arrays inside need their own copy.'],
    explanation: 'This is the same "which fields does the server reset?" question as `makeTask`, from the other direction. A spread is safe here because the source is a trusted task, not client input, but the nested `tags` array still needs a fresh copy.',
    skills: ['immutability'],
    reviewOf: ref(M, 'task-model', 'make-task'),
  }),
]);

// ---------- Lesson 2: validation ----------

const validation = lesson('validation', 'Validating Input', `
## Validate at the edge, once

Everything a client sends is untrusted: wrong types, missing fields, extra fields, impossible dates. The project validates request bodies in one place, before any domain or SQL code runs. Every validator returns the same **result shape**:

\`\`\`js
{ ok: true, value: { ...normalized input } }
{ ok: false, errors: { title: 'title is required', dueDate: 'dueDate must be a real date' } }
\`\`\`

Two design choices matter:

1. **Collect all errors, not just the first.** A form can then highlight every bad field at once, and the client does not need five round trips to fix five mistakes.
2. **Return normalized values.** The validator trims, lowercases tags, and fills nothing the domain layer already defaults. Later code trusts \`value\` and never re-checks it.

### Worked example: a real calendar date

\`\`\`js
function isValidDate(s) {
  if (typeof s !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}
\`\`\`

Line by line: the regex checks the *shape* (\`2026-02-30\` passes it). \`Date.UTC\` builds the date, and JavaScript quietly rolls invalid days over (Feb 30 becomes Mar 2). Reading the parts back and comparing them catches the roll-over. Using UTC avoids time zone shifts.

### Unknown fields

Reject fields you do not recognize. If a client sends \`{ "titel": "x" }\`, silently ignoring the typo produces a confusing "title is required" error. Saying \`titel: 'unknown field'\` is far kinder.

### Common mistakes

- \`typeof body === 'object'\` alone: \`null\` and arrays pass it.
- Truthiness checks like \`!body.count\`, which reject a valid \`0\`. Check types and \`undefined\` explicitly.
- Validating after writing to the database. Validate first, then write.
- Error messages that leak internals ("SQLITE_CONSTRAINT"). Keep them about the field.
`, [
  quiz({
    slug: 'quiz-collect-errors',
    prompt: 'A client sends a body with an empty title and an invalid priority. Why should the validator report both problems in one response?',
    options: [
      'The client can show every error at once instead of fixing one per request',
      'HTTP only allows one response per request, so errors must be batched',
      'It makes the validator run faster, since it never has to stop early',
      'Reporting only the first error is a security risk, because it leaks the order of the rules',
    ],
    answer: 0,
    hints: ['Think about the person filling in the form.'],
    explanation: 'Collecting all field errors into one object lets a form highlight every invalid field together. Stopping at the first error forces a slow fix-submit-fix loop.',
  }),
  flashcard({
    slug: 'card-result-shape',
    front: 'What two shapes does every validator in this project return?',
    back: '`{ ok: true, value }` with the normalized input, or `{ ok: false, errors }` where `errors` maps field names to messages.',
    explanation: 'One consistent shape means handlers can branch on `result.ok` without knowing which validator ran.',
  }),
  stepsEx({
    slug: 'worked-due-date',
    title: 'Validating a due date',
    prompt: 'Goal: `isValidDate(s)` returns true only for real calendar dates written as `YYYY-MM-DD`.',
    steps: [
      { text: 'First check the shape with a regex: `/^\\d{4}-\\d{2}-\\d{2}$/`. The anchors `^` and `$` stop extra text like `"2026-01-01T00:00"` from passing.',
        question: 'Does `"2026-02-30"` pass the regex?', options: ['Yes', 'No'], answer: 0 },
      { text: 'It passes: the regex only checks digits and dashes. We need a calendar check. Build a date with `new Date(Date.UTC(2026, 1, 30))` (months are 0-based).',
        question: 'What date does `Date.UTC(2026, 1, 30)` produce?', options: ['An Invalid Date', 'March 2, 2026', 'February 28, 2026'], answer: 1 },
      { text: 'JavaScript rolls the extra days into March: Feb 30 becomes Mar 2. So compare the parts you read back with the parts you put in. If the month or day changed, the input was not a real date.',
        question: 'Is `"2024-02-29"` valid?', options: ['Yes, 2024 is a leap year', 'No, February never has 29 days'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction isValidDate(s) {\n  if (typeof s !== \'string\' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(s)) return false;\n  const [y, m, d] = s.split(\'-\').map(Number);\n  const date = new Date(Date.UTC(y, m - 1, d));\n  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;\n}\n```' },
    ],
    hints: ['A regex can check format but not the calendar.'],
    explanation: 'Shape check first, then a round trip through `Date.UTC`. Any roll-over (day 30 in February, month 13) changes the parts you read back, so the comparison catches it. UTC keeps the result independent of the server time zone.',
    skills: ['crud-validation'],
  }),
  fnEx({
    slug: 'validate-title',
    title: 'Validate a title',
    prompt: `Export \`validateTitle(raw)\`. Return an error message string, or \`null\` when the title is valid:

- not a string → \`'title must be a string'\`
- empty after trimming → \`'title is required'\`
- longer than 200 characters after trimming → \`'title must be at most 200 characters'\``,
    fn: 'validateTitle',
    starter: S('validateTitle(raw)'),
    solution: "export function validateTitle(raw) {\n  if (typeof raw !== 'string') return 'title must be a string';\n  const title = raw.trim();\n  if (title === '') return 'title is required';\n  if (title.length > 200) return 'title must be at most 200 characters';\n  return null;\n}",
    cases: [
      { args: ['Write report'], expect: null },
      { args: ['   '], expect: 'title is required' },
      { args: [42], expect: 'title must be a string' },
      { args: [null], expect: 'title must be a string' },
      { args: ['x'.repeat(201)], expect: 'title must be at most 200 characters' },
      { args: ['  ' + 'x'.repeat(200) + '  '], expect: null },
    ],
    hints: ['Check the type before calling any string method.', 'Measure the length after trimming.'],
    explanation: 'The type check must come first, or `raw.trim()` throws on numbers and `null`. Measuring after trimming matches what you will actually store, so padding spaces never push a valid title over the limit.',
    skills: ['crud-validation'],
  }),
  fnEx({
    slug: 'is-valid-date',
    title: 'Real calendar dates',
    prompt: 'Export `isValidDate(s)`. Return `true` only when `s` is a string in exact `YYYY-MM-DD` form that names a real calendar date (leap years included).',
    fn: 'isValidDate',
    starter: S('isValidDate(s)'),
    solution: "export function isValidDate(s) {\n  if (typeof s !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(s)) return false;\n  const [y, m, d] = s.split('-').map(Number);\n  const date = new Date(Date.UTC(y, m - 1, d));\n  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;\n}",
    cases: [
      { args: ['2026-10-17'], expect: true },
      { args: ['2026-02-30'], expect: false },
      { args: ['2024-02-29'], expect: true },
      { args: ['2025-02-29'], expect: false },
      { args: ['2026-13-01'], expect: false },
      { args: ['2026-1-5'], expect: false },
      { args: ['2026-10-17T10:00'], expect: false },
      { args: [20261017], expect: false },
    ],
    hints: ['Use a regex anchored with `^` and `$` for the shape.', 'Build the date with `Date.UTC` and compare the parts you read back.'],
    explanation: 'The regex rejects wrong shapes and the UTC round trip rejects impossible dates, because JavaScript rolls them over into the next month. Together they accept exactly the real dates.',
    skills: ['crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-validate-priority',
    title: 'Validate a priority',
    prompt: 'Arrange the lines into `validatePriority(value)`. Missing (`undefined`) is fine and returns `null`. Otherwise the value must be one of the allowed priorities.',
    lines: [
      'const PRIORITIES = ["low", "medium", "high"];',
      'function validatePriority(value) {',
      '  if (value === undefined) return null;',
      '  if (!PRIORITIES.includes(value)) {',
      '    return "priority must be one of low, medium, high";',
      '  }',
      '  return null;',
      '}',
    ],
    distractors: ['  if (!value) return null;'],
    hints: ['Only a missing field is allowed to skip the check.'],
    explanation: 'Checking `value === undefined` lets an omitted field through while still rejecting `null`, `""`, and `0`. The `!value` distractor would accept those falsy values without complaint.',
    skills: ['crud-validation'],
  }),
  fnEx({
    slug: 'validate-tags',
    title: 'Validate tags',
    prompt: `Export \`validateTags(tags)\`. Return an error message or \`null\`:

- not an array → \`'tags must be an array'\`
- more than 5 items → \`'at most 5 tags'\`
- any item that is not a string matching \`/^[a-z0-9-]{1,20}$/\` after trimming and lowercasing → \`'invalid tag: <original item>'\` for the **first** bad item (use \`String(item)\`)`,
    fn: 'validateTags',
    starter: S('validateTags(tags)'),
    solution: "export function validateTags(tags) {\n  if (!Array.isArray(tags)) return 'tags must be an array';\n  if (tags.length > 5) return 'at most 5 tags';\n  for (const item of tags) {\n    if (typeof item !== 'string' || !/^[a-z0-9-]{1,20}$/.test(item.trim().toLowerCase())) {\n      return 'invalid tag: ' + String(item);\n    }\n  }\n  return null;\n}",
    cases: [
      { args: [['work', ' Home ']], expect: null },
      { args: ['work'], expect: 'tags must be an array' },
      { args: [['a', 'b', 'c', 'd', 'e', 'f']], expect: 'at most 5 tags' },
      { args: [['ok', 'not ok', 'x!']], expect: 'invalid tag: not ok' },
      { args: [['ok', 7]], expect: 'invalid tag: 7' },
      { args: [['']], expect: 'invalid tag: ' },
      { args: [[]], expect: null },
    ],
    hints: ['Check the array and its length before looping.', 'Return as soon as you find the first bad item.'],
    explanation: 'The allowed pattern runs on the normalized form, so `" Home "` is fine but `"not ok"` (inner space) is not. Returning the original item in the message tells the user exactly which tag to fix.',
    skills: ['crud-validation'],
  }),
  spotEx({
    slug: 'spot-or-instead-of-and',
    title: 'Any priority accepted',
    prompt: '`validatePriority("urgent")` returns `null` (valid) instead of an error. Click the buggy line.',
    code: code`
      const PRIORITIES = ['low', 'medium', 'high'];
      function validatePriority(value) {
        if (value === undefined) return null;
        if (typeof value === 'string' || PRIORITIES.includes(value)) {
          return null;
        }
        return 'priority must be one of low, medium, high';
      }`,
    bugLines: [4],
    hints: ['Read the condition aloud with "urgent" plugged in.'],
    explanation: 'With `||`, any string passes the first half and the list check never matters. The condition needs `&&` (or just the `includes` check, which already implies a string).',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-result-shape',
    title: 'Finish the result',
    prompt: 'Complete the end of a validator: return failure when any error was collected, otherwise success with the normalized value.',
    template: 'const errors = {};\nconst titleError = validateTitle(body.title);\nif (titleError) errors.title = titleError;\nif (Object.___(errors).length > 0) {\n  return { ok: ___, errors };\n}\nreturn { ok: true, ___: { title: body.title.trim() } };',
    blanks: [['keys'], ['false'], ['value']],
    hints: ['You need the number of properties in an object.'],
    explanation: '`Object.keys(errors).length` counts collected errors. Failure returns `ok: false` with the errors; success returns `ok: true` with `value`, matching the shape every validator in the project uses.',
    skills: ['crud-validation'],
  }),
  fnEx({
    slug: 'unknown-fields',
    title: 'Find unknown fields',
    prompt: 'Export `unknownFields(body, allowed)`. Return the keys of `body` that are not in the `allowed` array, sorted alphabetically.',
    fn: 'unknownFields',
    starter: S('unknownFields(body, allowed)'),
    solution: 'export function unknownFields(body, allowed) {\n  return Object.keys(body).filter((k) => !allowed.includes(k)).sort();\n}',
    cases: [
      { args: [{ title: 'x', titel: 'y' }, ['title', 'priority']], expect: ['titel'] },
      { args: [{ title: 'x' }, ['title']], expect: [] },
      { args: [{ z: 1, ownerId: 2, title: 'x' }, ['title']], expect: ['ownerId', 'z'] },
      { args: [{}, ['title']], expect: [] },
    ],
    hints: ['`Object.keys` gives the body\'s field names.', "Filter with `!allowed.includes(key)` and call `.sort()` on the result; an empty body gives `[]`."],
    explanation: 'Filtering keys against an allow-list catches typos (`titel`) and fields the client must not set (`ownerId`). Sorting makes the output stable for messages and tests.',
    skills: ['crud-validation'],
  }),
  fnEx({
    slug: 'validate-new-task',
    title: 'Challenge: validateNewTask',
    difficulty: 3,
    prompt: `Export \`validateNewTask(body)\` for \`POST /tasks\`. Allowed fields: \`title\` (required), \`description\`, \`priority\`, \`dueDate\`, \`tags\` (all optional).

- If \`body\` is not a plain object (null, array, string...), return \`{ ok: false, errors: { body: 'body must be a JSON object' } }\`.
- Collect **all** errors into \`errors\`:
  - each unknown field → \`'unknown field'\`
  - \`title\`: not a string → \`'title must be a string'\`; empty after trim → \`'title is required'\`; over 200 chars after trim → \`'title must be at most 200 characters'\`
  - \`description\` (if present): must be a string of at most 2000 chars → \`'description must be a string of at most 2000 characters'\`
  - \`priority\` (if present): one of low/medium/high → \`'priority must be one of low, medium, high'\`
  - \`dueDate\` (if present): \`null\` or a real \`YYYY-MM-DD\` date → \`'dueDate must be a real date (YYYY-MM-DD)'\`
  - \`tags\` (if present): array of at most 5 strings, each matching \`/^[a-z0-9-]{1,20}$/\` after trim+lowercase → \`'tags must be up to 5 short lowercase words'\`
- On success return \`{ ok: true, value }\` where \`value\` has only the fields that were present: \`title\` trimmed, \`description\` trimmed, \`tags\` trimmed+lowercased+deduplicated, others as given.`,
    fn: 'validateNewTask',
    starter: S('validateNewTask(body)'),
    solution: `const ALLOWED = ['title', 'description', 'priority', 'dueDate', 'tags'];
function isValidDate(s) {
  if (typeof s !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}
export function validateNewTask(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, errors: { body: 'body must be a JSON object' } };
  }
  const errors = {};
  const value = {};
  for (const key of Object.keys(body)) if (!ALLOWED.includes(key)) errors[key] = 'unknown field';
  if (typeof body.title !== 'string') errors.title = 'title must be a string';
  else if (body.title.trim() === '') errors.title = 'title is required';
  else if (body.title.trim().length > 200) errors.title = 'title must be at most 200 characters';
  else value.title = body.title.trim();
  if ('description' in body) {
    if (typeof body.description !== 'string' || body.description.length > 2000) errors.description = 'description must be a string of at most 2000 characters';
    else value.description = body.description.trim();
  }
  if ('priority' in body) {
    if (!['low', 'medium', 'high'].includes(body.priority)) errors.priority = 'priority must be one of low, medium, high';
    else value.priority = body.priority;
  }
  if ('dueDate' in body) {
    if (body.dueDate !== null && !isValidDate(body.dueDate)) errors.dueDate = 'dueDate must be a real date (YYYY-MM-DD)';
    else value.dueDate = body.dueDate;
  }
  if ('tags' in body) {
    const tags = body.tags;
    const okTags = Array.isArray(tags) && tags.length <= 5 && tags.every((x) => typeof x === 'string' && /^[a-z0-9-]{1,20}$/.test(x.trim().toLowerCase()));
    if (!okTags) errors.tags = 'tags must be up to 5 short lowercase words';
    else value.tags = [...new Set(tags.map((x) => x.trim().toLowerCase()))];
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value };
}`,
    cases: [
      { args: [{ title: '  Plan trip ' }], expect: { ok: true, value: { title: 'Plan trip' } } },
      { args: [{ title: 'A', description: ' d ', priority: 'high', dueDate: '2026-12-01', tags: ['Home', 'home'] }], expect: { ok: true, value: { title: 'A', description: 'd', priority: 'high', dueDate: '2026-12-01', tags: ['home'] } } },
      { args: [{ title: 'A', dueDate: null }], expect: { ok: true, value: { title: 'A', dueDate: null } } },
      { args: [null], expect: { ok: false, errors: { body: 'body must be a JSON object' } } },
      { args: [['title']], expect: { ok: false, errors: { body: 'body must be a JSON object' } } },
      { args: [{ title: '', priority: 'urgent', dueDate: '2026-02-30', ownerId: 9 }], expect: { ok: false, errors: { ownerId: 'unknown field', title: 'title is required', priority: 'priority must be one of low, medium, high', dueDate: 'dueDate must be a real date (YYYY-MM-DD)' } } },
      { args: [{ priority: 'low' }], expect: { ok: false, errors: { title: 'title must be a string' } } },
      { args: [{ title: 'A', tags: 'work', description: 5 }], expect: { ok: false, errors: { description: 'description must be a string of at most 2000 characters', tags: 'tags must be up to 5 short lowercase words' } } },
    ],
    hints: ['Handle the "not an object" case first and return immediately.', 'Use `"field" in body` to tell "missing" from "present but invalid".', 'Only copy a field into `value` once it passes its check.'],
    explanation: 'The validator is a sequence of independent field checks writing into one `errors` object, so every problem is reported together. The `in` operator distinguishes an omitted optional field (fine) from one sent with a bad value. Only valid, normalized fields reach `value`, which is all the rest of the API ever sees.',
    skills: ['crud-validation'],
  }),
  fnEx({
    slug: 'validate-signup',
    title: 'Validate a signup body',
    prompt: `The project also needs \`POST /users\`. Export \`validateSignup(body)\` using the same result shape. Allowed fields: \`email\`, \`name\` (both required).

- not a plain object → \`{ ok: false, errors: { body: 'body must be a JSON object' } }\`
- unknown field → \`'unknown field'\`
- \`email\`: a string that, trimmed and lowercased, matches \`/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/\` → else \`'email must be a valid address'\`
- \`name\`: a string of 1 to 50 chars after trimming → else \`'name must be 1-50 characters'\`
- success: \`{ ok: true, value: { email, name } }\` with email trimmed+lowercased and name trimmed.`,
    fn: 'validateSignup',
    starter: S('validateSignup(body)'),
    solution: `export function validateSignup(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, errors: { body: 'body must be a JSON object' } };
  }
  const errors = {};
  for (const key of Object.keys(body)) if (key !== 'email' && key !== 'name') errors[key] = 'unknown field';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : null;
  if (email === null || !/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(email)) errors.email = 'email must be a valid address';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (name.length < 1 || name.length > 50) errors.name = 'name must be 1-50 characters';
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { email, name } };
}`,
    cases: [
      { args: [{ email: ' Ana@X.com ', name: ' Ana ' }], expect: { ok: true, value: { email: 'ana@x.com', name: 'Ana' } } },
      { args: [{ email: 'nope', name: '' }], expect: { ok: false, errors: { email: 'email must be a valid address', name: 'name must be 1-50 characters' } } },
      { args: [{ email: 'a@b.co', name: 'Al', role: 'admin' }], expect: { ok: false, errors: { role: 'unknown field' } } },
      { args: ['hi'], expect: { ok: false, errors: { body: 'body must be a JSON object' } } },
      { args: [{ name: 'x'.repeat(51), email: 7 }], expect: { ok: false, errors: { email: 'email must be a valid address', name: 'name must be 1-50 characters' } } },
    ],
    hints: ['Same skeleton as the task validator: object check, unknown fields, one check per field.', "Collect every error in one `errors` object instead of returning at the first problem, and return the trimmed, lowercased email in `value`, not the raw input."],
    explanation: 'The pattern carries over unchanged to a new resource: guard the body type, flag unknown fields (here, a sneaky `role`), check each field independently, and return normalized values only on success.',
    skills: ['crud-validation'],
    reviewOf: ref(M, 'validation', 'validate-new-task'),
  }),
]);

// ---------- Lesson 3: status transitions and patches ----------

const statusRules = lesson('status-rules', 'Status Transitions & Patches', `
## Status is a small state machine

A task's \`status\` cannot jump anywhere. The project allows exactly these moves:

\`\`\`js
const TRANSITIONS = {
  todo:  ['doing', 'done'],   // start it, or finish it directly
  doing: ['todo', 'done'],    // put it back, or finish it
  done:  ['todo'],            // reopen
};
\`\`\`

Writing the rule as data has two benefits. One function, \`canTransition(from, to)\`, enforces it everywhere. And the table doubles as documentation: the API can return \`allowed: TRANSITIONS[task.status]\` so a UI knows which buttons to show.

Some fields are **derived** from status. \`completedAt\` is set to \`now\` when a task becomes \`done\` and cleared when it is reopened. Clients never send it.

## Patches are partial and immutable

\`PATCH /tasks/:id\` sends only the fields to change. Applying a patch must:

1. reject an illegal status move,
2. return a **new** task object (the old one is unchanged, which keeps undo, diffs, and tests simple),
3. bump \`version\` and \`updatedAt\` only if something really changed.

### Worked example: applying a status change

\`\`\`js
function applyStatus(task, to, now) {
  if (!canTransition(task.status, to)) {
    return { ok: false, error: \`invalid transition: \${task.status} -> \${to}\` };
  }
  return { ok: true, task: {
    ...task,
    status: to,
    completedAt: to === 'done' ? now : null,
    version: task.version + 1,
    updatedAt: now,
  } };
}
\`\`\`

Line by line: the guard returns a failure result instead of throwing, so the handler can map it to a \`409 Conflict\`. The spread copies every field, then the changed fields override it. \`completedAt\` follows from the new status. \`version\` goes up by one, which later lets the API detect two people editing the same task.

### Common mistakes

- Writing \`const next = task; next.status = to;\`. That is not a copy; it mutates the original.
- Forgetting to clear \`completedAt\` when a task is reopened.
- Bumping the version on a patch that changes nothing (\`{ title: 'same title' }\`), which causes false edit conflicts.
- Letting clients patch \`id\`, \`ownerId\`, \`version\`, or timestamps.
`, [
  quiz({
    slug: 'quiz-transition-table',
    prompt: 'Why store the allowed status moves in a `TRANSITIONS` object instead of scattering `if` checks through the handlers?',
    options: [
      'One table enforces the rule everywhere and can also tell a UI which moves are allowed',
      'Objects are looked up faster than a chain of if statements, which matters on busy servers',
      'SQLite requires transitions to be stored as JSON',
      'It lets clients add their own statuses at runtime without a new deploy of the server',
    ],
    answer: 0,
    hints: ['Think about the second place you would need the same rule.'],
    explanation: 'Rules written as data have one source of truth. The same table drives `canTransition`, error messages, and the list of buttons a client should show.',
  }),
  outputEx({
    slug: 'output-transitions',
    code: code`
      const TRANSITIONS = { todo: ['doing', 'done'], doing: ['todo', 'done'], done: ['todo'] };
      const can = (from, to) => (TRANSITIONS[from] ?? []).includes(to);
      console.log(can('todo', 'done'), can('done', 'doing'), can('done', 'todo'), can('archived', 'todo'));
    `,
    hints: ['Look up the list for the "from" status, then check membership.'],
    explanation: '`todo → done` is allowed, `done → doing` is not (a done task must be reopened to todo first), `done → todo` is allowed, and an unknown status falls back to `[]`, so it allows nothing.',
  }),
  stepsEx({
    slug: 'worked-apply-status',
    title: 'Applying a status change',
    prompt: 'Goal: `applyStatus(task, to, now)` returns `{ ok: true, task }` with a new task, or `{ ok: false, error }` for an illegal move.',
    steps: [
      { text: 'Recap from the last lesson: `makeTask` builds tasks with `status: "todo"`, `version: 1`, and `completedAt: null`. Now we change status. First, the guard: `if (!canTransition(task.status, to)) return { ok: false, error: ... }`.',
        question: 'Why return a failure object instead of throwing an Error?',
        options: ['Throwing is not allowed in JavaScript modules', 'An illegal move is an expected outcome the handler maps to 409, not a crash'], answer: 1 },
      { text: 'Illegal moves are normal client mistakes, so a result object fits. Next, build the new task with a spread: `{ ...task, status: to }`.',
        question: 'Moving a `done` task back to `todo`: what should `completedAt` become?',
        options: ['It keeps the old completion time', '`null`', '`now`'], answer: 1 },
      { text: 'Reopening clears `completedAt`. Becoming `done` sets it to `now`. So: `completedAt: to === "done" ? now : null`. Finally, record the change.',
        question: 'Which fields record that a change happened?',
        options: ['`version` and `updatedAt`', '`createdAt` and `updatedAt`', 'Only `status`'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction applyStatus(task, to, now) {\n  if (!canTransition(task.status, to)) {\n    return { ok: false, error: `invalid transition: ${task.status} -> ${to}` };\n  }\n  return { ok: true, task: { ...task, status: to,\n    completedAt: to === \'done\' ? now : null,\n    version: task.version + 1, updatedAt: now } };\n}\n```' },
    ],
    hints: ['Derived fields follow from the new status.'],
    explanation: 'Guard, copy, override, record. The derived `completedAt` is computed from the target status, and bumping `version` lets later layers detect conflicting edits.',
    skills: ['reducers', 'immutability'],
  }),
  fnEx({
    slug: 'can-transition',
    title: 'canTransition',
    prompt: 'Export `canTransition(from, to)`. Allowed moves: `todo → doing`, `todo → done`, `doing → todo`, `doing → done`, `done → todo`. Everything else (including staying in the same status and unknown statuses) returns `false`.',
    fn: 'canTransition',
    starter: S('canTransition(from, to)'),
    solution: "const TRANSITIONS = { todo: ['doing', 'done'], doing: ['todo', 'done'], done: ['todo'] };\nexport function canTransition(from, to) {\n  return Object.hasOwn(TRANSITIONS, from) && TRANSITIONS[from].includes(to);\n}",
    cases: [
      { args: ['todo', 'doing'], expect: true },
      { args: ['todo', 'done'], expect: true },
      { args: ['done', 'todo'], expect: true },
      { args: ['done', 'doing'], expect: false },
      { args: ['doing', 'doing'], expect: false },
      { args: ['archived', 'todo'], expect: false },
      { args: ['toString', 'todo'], expect: false },
    ],
    hints: ['Store the moves in an object keyed by the "from" status.', 'Watch out for keys like `toString` that every object inherits.'],
    explanation: 'A lookup table keeps the rule in one place. `Object.hasOwn` guards against inherited keys such as `toString`, which would otherwise make `TRANSITIONS[from]` a function instead of `undefined`.',
    skills: ['reducers'],
  }),
  fnEx({
    slug: 'allowed-actions',
    title: 'Buttons to show',
    prompt: 'A UI shows one button per allowed move. Export `allowedActions(status)` returning the labels for the moves out of `status`: `doing` → `"start"`, `done` → `"complete"`, `todo` → `"reopen"` when leaving `done`, or `"pause"` when leaving `doing`. Keep the order `todo: start, complete`; `doing: pause, complete`; `done: reopen`. Unknown status → `[]`.',
    fn: 'allowedActions',
    starter: S('allowedActions(status)'),
    solution: "const ACTIONS = { todo: ['start', 'complete'], doing: ['pause', 'complete'], done: ['reopen'] };\nexport function allowedActions(status) {\n  return Object.hasOwn(ACTIONS, status) ? [...ACTIONS[status]] : [];\n}",
    cases: [
      { args: ['todo'], expect: ['start', 'complete'] },
      { args: ['doing'], expect: ['pause', 'complete'] },
      { args: ['done'], expect: ['reopen'] },
      { args: ['blocked'], expect: [] },
    ],
    hints: ['A second lookup table, with the same keys as the transition table.', "Use `Object.hasOwn` for the lookup so `'toString'` or `'__proto__'` give `[]`, and return a copy so callers cannot change your table."],
    explanation: 'This is the transition table seen from the UI\'s side. Returning a copy keeps callers from accidentally editing the shared table.',
    skills: ['reducers'],
  }),
  parsonsEx({
    slug: 'parsons-apply-status',
    title: 'Assemble applyStatus',
    prompt: 'Arrange the lines into `applyStatus(task, to, now)`.',
    lines: [
      'function applyStatus(task, to, now) {',
      '  if (!canTransition(task.status, to)) {',
      '    return { ok: false, error: "invalid transition" };',
      '  }',
      '  const next = { ...task, status: to, version: task.version + 1, updatedAt: now };',
      '  next.completedAt = to === "done" ? now : null;',
      '  return { ok: true, task: next };',
      '}',
    ],
    distractors: ['  const next = task;'],
    hints: ['The guard comes first. The copy must be a real copy.'],
    explanation: 'The guard rejects illegal moves before any work. The spread creates a new object, so setting `next.completedAt` afterwards is safe. `const next = task` would make `next` the same object and mutate the caller\'s task.',
    skills: ['immutability'],
  }),
  codeEx({
    slug: 'apply-status',
    title: 'applyStatus',
    prompt: `Export \`applyStatus(task, to, now)\`.

- If the move is not allowed (\`todo → doing|done\`, \`doing → todo|done\`, \`done → todo\`), return \`{ ok: false, error: 'invalid transition: <from> -> <to>' }\`.
- Otherwise return \`{ ok: true, task }\` where \`task\` is a **new** object with the new \`status\`, \`completedAt\` = \`now\` when the new status is \`done\` and \`null\` otherwise, \`version\` + 1, and \`updatedAt\` = \`now\`.
- Never mutate the input task.`,
    starter: S('applyStatus(task, to, now)'),
    solution: `const TRANSITIONS = { todo: ['doing', 'done'], doing: ['todo', 'done'], done: ['todo'] };
export function applyStatus(task, to, now) {
  const allowed = Object.hasOwn(TRANSITIONS, task.status) && TRANSITIONS[task.status].includes(to);
  if (!allowed) return { ok: false, error: \`invalid transition: \${task.status} -> \${to}\` };
  return { ok: true, task: { ...task, status: to, completedAt: to === 'done' ? now : null, version: task.version + 1, updatedAt: now } };
}`,
    tests: [
      t('todo -> doing', `${has('applyStatus')} ${TASK} const r = mod.applyStatus(task(), 'doing', 200); assert.equal(r.ok, true); assert.equal(r.task.status, 'doing'); assert.equal(r.task.version, 2); assert.equal(r.task.updatedAt, 200); assert.equal(r.task.completedAt, null);`),
      t('doing -> done sets completedAt', `${has('applyStatus')} ${TASK} const r = mod.applyStatus(task({ status: 'doing', version: 3 }), 'done', 300); assert.deepStrictEqual(r, { ok: true, task: task({ status: 'done', version: 4, updatedAt: 300, completedAt: 300 }) });`),
      t('reopen clears completedAt', `${has('applyStatus')} ${TASK} const r = mod.applyStatus(task({ status: 'done', completedAt: 250 }), 'todo', 400); assert.equal(r.task.completedAt, null); assert.equal(r.task.status, 'todo');`),
      t('illegal move', `${has('applyStatus')} ${TASK} assert.deepStrictEqual(mod.applyStatus(task({ status: 'done' }), 'doing', 1), { ok: false, error: 'invalid transition: done -> doing' }); assert.deepStrictEqual(mod.applyStatus(task(), 'todo', 1), { ok: false, error: 'invalid transition: todo -> todo' });`),
      t('does not mutate', `${has('applyStatus')} ${TASK} const src = task(); const before = structuredClone(src); mod.applyStatus(src, 'done', 9); assert.deepStrictEqual(src, before);`),
    ],
    hints: ['Check the move first and return early on failure.', 'Spread the task, then override `status`, `completedAt`, `version`, and `updatedAt`.'],
    explanation: 'A result object turns an illegal move into data the handler can map to `409`. The spread-then-override pattern produces a new task, and `completedAt` is derived from the target status so it can never disagree with it.',
    skills: ['reducers', 'immutability'],
  }),
  spotEx({
    slug: 'spot-mutating-patch',
    title: 'The undo history changes',
    prompt: 'The app keeps `history.push(task)` before each patch for undo. After `applyPatch(task, { title: "New" }, 5)`, the saved history entry also shows `"New"`. Click the line that causes it.',
    code: code`
      function applyPatch(task, patch, now) {
        const next = task;
        for (const [key, value] of Object.entries(patch)) {
          next[key] = value;
        }
        next.version = task.version + 1;
        next.updatedAt = now;
        return next;
      }`,
    bugLines: [2],
    hints: ['How many task objects exist after line 2?'],
    explanation: 'Line 2 copies the reference, not the object, so every later assignment edits the original task (the one in the history). The symptom shows up in the history, but the cause is line 2. Use `const next = { ...task }`. Note that line 6 then also works as intended, reading the old version from the untouched original.',
    skills: ['immutability', 'debugging'],
  }),
  matchEx({
    slug: 'match-field-owners',
    title: 'Who sets each field?',
    prompt: 'Match each task field with who is allowed to set it.',
    pairs: [
      ['`title`', 'The client, on create or patch'],
      ['`ownerId`', 'The server, from the signed-in user'],
      ['`completedAt`', 'Derived from status changes'],
      ['`version`', 'Bumped by the server on each change'],
      ['`createdAt`', 'Set once from the injected clock'],
    ],
    hints: ['Only one of these comes from the request body.'],
    explanation: 'Only `title` (and the other content fields) come from the client. Identity comes from authentication, `completedAt` follows the status rules, and `version` and timestamps are bookkeeping the server owns.',
  }),
  codeEx({
    slug: 'apply-patch',
    title: 'Challenge: applyPatch',
    difficulty: 3,
    prompt: `Export \`applyPatch(task, patch, now)\`. \`patch\` is already validated and may contain any of \`title\`, \`description\`, \`priority\`, \`dueDate\`, \`tags\`, \`status\`.

- If \`patch.status\` is present and **differs** from the current status, it must be an allowed move (\`todo → doing|done\`, \`doing → todo|done\`, \`done → todo\`), else return \`{ ok: false, error: 'invalid transition: <from> -> <to>' }\`. A status equal to the current one is not a change.
- Compare each patched field with the current value (tags compare element by element). If nothing differs, return \`{ ok: true, changed: false, task }\` with the **original** task object.
- Otherwise return \`{ ok: true, changed: true, task: next }\`: a new object with the patched fields applied (copy \`tags\`), \`version\` + 1, \`updatedAt\` = \`now\`, and \`completedAt\` set to \`now\` when becoming done, \`null\` when leaving done, unchanged otherwise.
- Never mutate \`task\` or \`patch\`.`,
    starter: S('applyPatch(task, patch, now)'),
    solution: `const TRANSITIONS = { todo: ['doing', 'done'], doing: ['todo', 'done'], done: ['todo'] };
const same = (a, b) => Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => x === b[i]) : a === b;
export function applyPatch(task, patch, now) {
  if ('status' in patch && patch.status !== task.status && !TRANSITIONS[task.status].includes(patch.status)) {
    return { ok: false, error: \`invalid transition: \${task.status} -> \${patch.status}\` };
  }
  const changedKeys = Object.keys(patch).filter((k) => !same(task[k], patch[k]));
  if (changedKeys.length === 0) return { ok: true, changed: false, task };
  const next = { ...task };
  for (const k of changedKeys) next[k] = Array.isArray(patch[k]) ? [...patch[k]] : patch[k];
  if (changedKeys.includes('status')) next.completedAt = next.status === 'done' ? now : null;
  next.version = task.version + 1;
  next.updatedAt = now;
  return { ok: true, changed: true, task: next };
}`,
    tests: [
      t('applies fields and bumps version', `${has('applyPatch')} ${TASK} const r = mod.applyPatch(task(), { title: 'New', priority: 'high' }, 500); assert.deepStrictEqual(r, { ok: true, changed: true, task: task({ title: 'New', priority: 'high', version: 2, updatedAt: 500 }) });`),
      t('no-op patch keeps version and returns original', `${has('applyPatch')} ${TASK} const src = task({ tags: ['a', 'b'] }); const r = mod.applyPatch(src, { title: 'Write report', tags: ['a', 'b'], status: 'todo' }, 500); assert.equal(r.ok, true); assert.equal(r.changed, false); assert.equal(r.task, src);`),
      t('status to done sets completedAt', `${has('applyPatch')} ${TASK} const r = mod.applyPatch(task({ status: 'doing' }), { status: 'done' }, 700); assert.equal(r.task.status, 'done'); assert.equal(r.task.completedAt, 700); assert.equal(r.task.version, 2);`),
      t('reopen clears completedAt; other patches keep it', `${has('applyPatch')} ${TASK} const done = task({ status: 'done', completedAt: 300 }); assert.equal(mod.applyPatch(done, { status: 'todo' }, 800).task.completedAt, null); assert.equal(mod.applyPatch(done, { title: 'Renamed' }, 800).task.completedAt, 300);`),
      t('illegal transition', `${has('applyPatch')} ${TASK} assert.deepStrictEqual(mod.applyPatch(task({ status: 'done' }), { status: 'doing', title: 'x' }, 1), { ok: false, error: 'invalid transition: done -> doing' });`),
      t('tags change by element and are copied', `${has('applyPatch')} ${TASK} const patch = { tags: ['b', 'a'] }; const r = mod.applyPatch(task({ tags: ['a', 'b'] }), patch, 2); assert.equal(r.changed, true); r.task.tags.push('z'); assert.deepStrictEqual(patch.tags, ['b', 'a']);`),
      t('does not mutate input', `${has('applyPatch')} ${TASK} const src = task(); const before = structuredClone(src); mod.applyPatch(src, { title: 'x', status: 'done' }, 9); assert.deepStrictEqual(src, before);`),
    ],
    hints: ['Check the status transition first, but only when the status actually changes.', 'Compute the list of keys whose values really differ; arrays need an element-by-element comparison.', 'Only touch `completedAt` when `status` is one of the changed keys.'],
    explanation: 'Computing the set of really-changed keys drives everything: an empty set means no version bump (no false conflicts), and `completedAt` only moves when status changed. The guard runs first so a failed patch has no partial effect. Copying the object and its arrays keeps both inputs untouched.',
    skills: ['immutability', 'reducers'],
  }),
  fnEx({
    slug: 'diff-tasks',
    title: 'Diff two task versions',
    prompt: 'For an activity feed, export `diffTasks(before, after)`. Return an object mapping each field whose value differs to `{ from, to }`. Compare arrays element by element. Ignore `version` and `updatedAt`. Fields are compared over the keys of `before`.',
    fn: 'diffTasks',
    starter: S('diffTasks(before, after)'),
    solution: "const same = (a, b) => Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => x === b[i]) : a === b;\nexport function diffTasks(before, after) {\n  const out = {};\n  for (const key of Object.keys(before)) {\n    if (key === 'version' || key === 'updatedAt') continue;\n    if (!same(before[key], after[key])) out[key] = { from: before[key], to: after[key] };\n  }\n  return out;\n}",
    cases: [
      { args: [{ title: 'A', status: 'todo', version: 1, updatedAt: 1 }, { title: 'B', status: 'todo', version: 2, updatedAt: 9 }], expect: { title: { from: 'A', to: 'B' } } },
      { args: [{ tags: ['a'], status: 'doing', completedAt: null }, { tags: ['a', 'b'], status: 'done', completedAt: 50 }], expect: { tags: { from: ['a'], to: ['a', 'b'] }, status: { from: 'doing', to: 'done' }, completedAt: { from: null, to: 50 } } },
      { args: [{ tags: ['a'], title: 'A' }, { tags: ['a'], title: 'A' }], expect: {} },
    ],
    hints: ['Reuse the element-by-element comparison idea from `applyPatch`.', "Loop over `Object.keys(before)`, skip `version` and `updatedAt`, and record `{ from, to }` only when the values are not the same."],
    explanation: 'Change detection again, but now its output is the point: a field-level `{ from, to }` record is exactly what an activity feed or audit log stores. Skipping bookkeeping fields keeps the feed about what the user changed.',
    skills: ['data-transformation'],
    reviewOf: ref(M, 'status-rules', 'apply-patch'),
  }),
]);

export default module_(M, 'Domain Model & Validation', [taskModel, validation, statusRules]);
