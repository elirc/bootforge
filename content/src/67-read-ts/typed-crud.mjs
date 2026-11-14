import { lesson, module_, quiz, matchEx, stepsEx, retrieve, code } from '../_lib.mjs';
import { hunt, huntTest, fixEx, tracedOut, checkedQuiz, traceViz, annotateViz, fence, has, t } from '../_reading.mjs';
import { EXPLAIN_BACKS } from './explain-backs.mjs';

const C = 'read-ts';
const M = 'typed-crud';
const ref = (lessonId, slug) => `${C}/${M}/${lessonId}/${slug}`;

// ---------------------------------------------------------------- lesson: mappers
const MAPPER = code`
  // tasks/mapper.ts: database rows ⇄ domain objects
  type TaskRow = { id: number; title: string; notes: string | null; done: 0 | 1; due_at: string | null; owner_id: number; version: number };
  type Task = { id: number; title: string; notes: string; done: boolean; dueAt: Date | null; ownerId: number; version: number };
  type TaskPatch = Partial<Pick<Task, 'title' | 'notes' | 'done' | 'dueAt'>>;

  function toTask(row: TaskRow): Task {
    return {
      id: row.id,
      title: row.title,
      notes: row.notes ?? '',
      done: row.done === 1,
      dueAt: row.due_at ? new Date(row.due_at) : null,
      ownerId: row.owner_id,
      version: row.version,
    };
  }

  function toRow(task: Task): TaskRow {
    return {
      id: task.id,
      title: task.title,
      notes: task.notes === '' ? null : task.notes,
      done: task.done ? 1 : 0,
      due_at: task.dueAt ? task.dueAt.toISOString() : null,
      owner_id: task.ownerId,
      version: task.version,
    };
  }

  function applyPatch(task: Task, patch: TaskPatch): Task {
    const next = { ...task };
    for (const [key, value] of Object.entries(patch)) {
      if (value !== undefined) (next as Record<string, unknown>)[key] = value;
    }
    return { ...next, version: task.version + 1 };
  }

  function sameContent(a: Task, b: Task): boolean {
    return a.title === b.title && a.notes === b.notes && a.done === b.done && a.dueAt?.getTime() === b.dueAt?.getTime();
  }
`;
const ROW = `const row: TaskRow = { id: 7, title: 'Ship', notes: null, done: 0, due_at: null, owner_id: 3, version: 1 };
const dated: TaskRow = { ...row, due_at: '2026-03-01T17:00:00.000Z' };`;

const mapperMd = `
## Mappers: where the database shape becomes the app's shape

> **Recap** from [API types](/lesson/ts-apps/modeling/api-types): rows, domain objects and DTOs get separate types, and a mapper copies them field by field. This lesson reads such a mapper pair and hunts for the empty values that cross the boundary in the wrong form.

Most typed CRUD backends keep **two** types for every table: the **row** (exactly what the database stores: snake_case, \`0/1\` for booleans, \`null\` for "no value", dates as strings) and the **domain object** (camelCase, real booleans, \`Date\`, empty string instead of null). Small mapper functions convert between them, and patch helpers apply partial updates. These functions are short, run on every request, and carry a surprising number of bugs. Read them with three questions:

1. **Does every conversion have an inverse?** \`toRow(toTask(row))\` should give back the same row.
2. **What happens to the "empty" values?** \`null\`, \`''\`, \`0\`, \`undefined\`, and the ones that look empty but are not.
3. **What does a patch do with \`undefined\`?** In TypeScript, \`Partial<T>\` allows \`{ title: undefined }\`, which is not the same as leaving the title out.

### Worked example

${annotateViz({
  title: 'tasks/mapper.ts',
  lang: 'ts',
  code: MAPPER,
  regions: [
    { lines: [2, 4], kind: 'note', label: 'Two shapes and a patch type', note: 'The row mirrors the table; `Task` is what the app uses; `TaskPatch` is any subset of the editable fields.' },
    { lines: [6, 16], kind: 'io', label: 'Row → domain', note: '`null` notes become `""`, `0/1` become booleans, and a date string becomes a `Date` **only if present**.' },
    { lines: [18, 28], kind: 'io', label: 'Domain → row', note: 'The exact inverse: `""` back to `null`, booleans back to `0/1`, `Date` back to an ISO string.' },
    { lines: [30, 36], kind: 'state', label: 'applyPatch', note: 'Skips `undefined` values, never mutates `task`, bumps the version.' },
    { lines: [38, 40], kind: 'flow', label: 'sameContent', note: 'Dates are compared by **time**, because two equal dates are still two different objects.' },
  ],
})}

${await traceViz({
  title: 'Round trip and a patch',
  lang: 'ts',
  code: MAPPER + '\n\n' + ROW + "\nconst task = toTask(dated);\nconst edited = applyPatch(task, { done: true, title: undefined });\nconsole.log(JSON.stringify(toRow(edited)), sameContent(task, toTask(dated)));",
  probes: { 7: ['row'], 19: ['task'], 33: ['key', 'value'] },
  notes: {
    7: 'A row as the database returns it.',
    33: ['`done: true` is applied.', '`title: undefined` is skipped, so the title is kept.'],
    19: 'Back to a row: `done` is `1` again and the date is an ISO string.',
  },
})}

### Common mistakes

- \`new Date(null)\` is 1 January 1970, not "no date".
- \`!!row.done\` on a value that is sometimes the **string** \`'0'\`.
- \`{ ...task, ...patch }\`, which copies \`undefined\` values over real ones.
- Comparing \`Date\` objects with \`===\`.
- Writing \`''\` where the database expects \`NULL\`, which breaks \`WHERE due_at IS NULL\`.
`;

// Decoys (D-02): harmless edits, a different set per hunt variant, so a hunt can't be solved by diffing.
const MAPPER_DECOYS = [
  { from: 'id: row.id,\n    title: row.title,', to: 'title: row.title,\n    id: row.id,' },
  { from: "notes: task.notes === '' ? null : task.notes,", to: "notes: task.notes !== '' ? task.notes : null," },
  { rename: ['next', 'copy'] },
  { from: 'owner_id: task.ownerId,\n    version: task.version,', to: 'version: task.version,\n    owner_id: task.ownerId,' },
  { from: 'a.title === b.title && a.notes === b.notes', to: 'a.notes === b.notes && a.title === b.title' },
];

const mapperHunts = await hunt(MAPPER, { lang: 'ts', prelude: ROW, skills: ['data-transformation'], decoys: MAPPER_DECOYS }, [
  { slug: 'spot-new-date-null', title: 'Undated tasks are due in 1970',
    from: 'dueAt: row.due_at ? new Date(row.due_at) : null,', to: 'dueAt: new Date(row.due_at as string),',
    prompt: 'Tasks without a due date show "Due 1 Jan 1970" and sort to the top of "overdue". Click the line that causes it.',
    driver: "console.log(toTask(row).dueAt?.toISOString() ?? 'no due date', toTask(dated).dueAt?.toISOString());", buggy: '1970-01-01T00:00:00.000Z 2026-03-01T17:00:00.000Z', fixed: 'no due date 2026-03-01T17:00:00.000Z',
    hints: ['What is `new Date(null)`?', 'The `as string` cast hides that `due_at` can be `null`.'],
    explanation: '`new Date(null)` is the Unix epoch, a perfectly valid date, so "no due date" silently becomes 1 January 1970. The `as string` cast is what let it compile: the row type says `string | null`. Map nullable columns with an explicit null branch.' },
  { slug: 'spot-string-zero', title: 'Imported tasks are all done',
    from: 'done: row.done === 1,', to: 'done: !!row.done,',
    prompt: 'After importing tasks from the old system (whose rows store `done` as the strings `"0"` and `"1"`), **every** imported task shows as done. Native rows are fine. Click the line that causes it.',
    driver: "console.log(toTask(row).done, toTask({ ...row, done: '0' as unknown as 0 }).done, toTask({ ...row, done: 1 }).done);", buggy: 'false true true', fixed: 'false false true',
    hints: ['Is the string `"0"` truthy?'],
    explanation: '`!!"0"` is `true`: every non-empty string is truthy. The type says `0 | 1`, but imported data does not care about types. An explicit comparison (`=== 1`) fails safe: unknown values read as "not done" instead of "done".' },
  { slug: 'spot-patch-undefined', title: 'Saving the form erases the title',
    from: 'if (value !== undefined) (next as Record<string, unknown>)[key] = value;', to: '(next as Record<string, unknown>)[key] = value;',
    prompt: 'The edit form builds its patch as `{ title: form.title, done: form.done }`. When the user only ticks "done", `form.title` is `undefined`, and the saved task has **no title**. Click the line that causes it.',
    driver: "const t1 = applyPatch(toTask(row), { title: undefined, done: true });\nconsole.log(JSON.stringify([t1.title, t1.done, t1.version]));", buggy: '[null,true,2]', fixed: '["Ship",true,2]',
    hints: ['`Object.entries({ title: undefined })` still yields the `title` entry.'],
    explanation: '`Partial<T>` allows a key to be present with the value `undefined`, and `Object.entries` reports it, so the loop writes `undefined` over the real title. (JSON shows it as `null`.) "Present but undefined" must be treated like "absent". The same bug occurs with `{ ...task, ...patch }`.' },
  { slug: 'spot-date-identity', title: '"Unsaved changes" that aren\'t',
    from: 'a.dueAt?.getTime() === b.dueAt?.getTime()', to: 'a.dueAt === b.dueAt',
    prompt: 'The editor compares the loaded task with the current draft to show an "Unsaved changes" banner. For tasks **with** a due date, the banner appears as soon as the page loads, even though nothing changed. Click the line that causes it.',
    driver: 'console.log(sameContent(toTask(row), toTask(row)), sameContent(toTask(dated), toTask(dated)));', buggy: 'true false', fixed: 'true true',
    hints: ['Each call of `toTask` creates a new `Date` object.'],
    explanation: 'Two `Date` objects for the same instant are different objects, so `===` is `false`. Undated tasks work only because `null === null`. Compare dates by `getTime()` (or by ISO string). This also matters for React dependency arrays and memo props.' },
  { slug: 'spot-empty-not-null', title: '"No due date" filter misses tasks',
    from: 'due_at: task.dueAt ? task.dueAt.toISOString() : null,', to: "due_at: task.dueAt?.toISOString() ?? '',",
    prompt: 'After tasks are edited, the "No due date" view (`WHERE due_at IS NULL`) no longer shows them. Click the line that causes it.',
    driver: 'console.log(JSON.stringify(toRow(toTask(row)).due_at), JSON.stringify(toRow(toTask(dated)).due_at));', buggy: '"" "2026-03-01T17:00:00.000Z"', fixed: 'null "2026-03-01T17:00:00.000Z"',
    hints: ['What does the row type say `due_at` holds when there is no date?'],
    explanation: 'The mapper writes `""` instead of `null`, so the column holds an empty string, which `IS NULL` doesn\'t match. (The row type says `string | null`, and `""` is a string, so the compiler is happy.) A mapper must be the exact inverse of its partner: `toTask` reads "no date" as `null`, so `toRow` must write `null`.' },
]);

const mappers = lesson('mappers', 'DTOs, Mappers & Partial Updates', mapperMd, [
  retrieve('ts-apps/modeling/row-domain-dto', mapperHunts.find((e) => e.id === 'spot-new-date-null')),
  ...mapperHunts.filter((e) => e.id !== 'spot-new-date-null'),
  await huntTest(mapperHunts, {
    slug: 'test-mapper-empty-values', title: 'Write the tests: empty values across the boundary', difficulty: 2, tier: 'core', subject: 'mapper.js', exports: ['toTask', 'toRow'],
    retrieves: 'testing-quality/test-design/test-boundaries',
    bugs: [
      { variant: 'spot-new-date-null', name: 'turns a missing due date into 1970' },
      { variant: 'spot-empty-not-null', name: 'writes an empty string for no due date' },
      { variant: 'spot-string-zero', name: 'reads the string "0" as done' },
      { name: 'writes empty notes as an empty string', replace: ["notes: task.notes === '' ? null : task.notes,", 'notes: task.notes,'], hidden: true },
    ],
    prompt: 'The mapper\'s bugs live at the "empty" end of each column: `null` dates and notes, `0` and `"0"` flags. Write tests that feed `toTask` and `toRow` rows at those edges and check both directions. A row is `{ id, title, notes, done, due_at, owner_id, version }` with `notes` and `due_at` nullable and `done` stored as 0 or 1.',
    solution: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { toTask, toRow } from './mapper.js';

      const row = { id: 7, title: 'Ship', notes: null, done: 0, due_at: null, owner_id: 3, version: 1 };

      test('null columns read as empty and write back as null', () => {
        const task = toTask(row);
        assert.equal(task.dueAt, null);
        assert.equal(task.notes, '');
        assert.deepEqual(toRow(task), row);
      });

      test('done is true only for 1', () => {
        assert.equal(toTask({ ...row, done: 1 }).done, true);
        assert.equal(toTask({ ...row, done: '0' }).done, false);
      });

      test('a dated row round-trips exactly', () => {
        const dated = { ...row, due_at: '2026-03-01T17:00:00.000Z' };
        assert.deepEqual(toRow(toTask(dated)), dated);
      });
    `,
    hints: ['What should `toTask` make of `due_at: null`, and what should `toRow` write back?', 'A round trip `toRow(toTask(row))` must give the same row.', 'Old rows store `done` as the string "0". Try it.'],
    explanation: 'Every bug here is an "empty value" crossing the boundary in the wrong form: `null` becoming 1970, `""` instead of `null`, a truthy `"0"`. The round-trip test catches most of them at once, because a mapper pair must be an exact inverse; the edge rows make sure the round trip is tried where it breaks.',
  }),
  await huntTest(mapperHunts, {
    slug: 'test-apply-patch', title: 'Write the tests: patches and dates', difficulty: 2, subject: 'mapper.js', exports: ['toTask', 'applyPatch', 'sameContent'],
    retrieves: 'testing-quality/test-writing/suites-judged-by-bugs-caught',
    bugs: [
      { variant: 'spot-patch-undefined', name: 'writes undefined over a field' },
      { variant: 'spot-date-identity', name: 'compares dates by identity' },
      { name: 'does not bump the version', replace: ['return { ...next, version: task.version + 1 };', 'return next;'], hidden: true },
    ],
    prompt: 'Write tests for `applyPatch(task, patch)` and `sameContent(a, b)`: a patch whose fields may be present with the value `undefined` (the edit form sends every field), the version a patched task gets, and two tasks whose due dates are equal but are different `Date` objects. Build tasks with `toTask(row)`.',
    solution: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { toTask, applyPatch, sameContent } from './mapper.js';

      const task = toTask({ id: 7, title: 'Ship', notes: null, done: 0, due_at: '2026-03-01T17:00:00.000Z', owner_id: 3, version: 1 });

      test('an undefined field leaves the value alone, and the version moves', () => {
        const next = applyPatch(task, { title: undefined, done: true });
        assert.equal(next.title, 'Ship');
        assert.equal(next.done, true);
        assert.equal(next.version, 2);
      });

      test('equal dates in different objects are the same content', () => {
        assert.equal(sameContent(task, { ...task, dueAt: new Date(task.dueAt.getTime()) }), true);
      });
    `,
    hints: ['Send `{ title: undefined, done: true }`. What should the title be afterwards?', 'Compare a task with a copy whose `dueAt` is a new `Date` for the same instant.'],
    explanation: 'The tests use the inputs the real callers produce: a form that sends every key, and a draft rebuilt from the server with fresh `Date` objects. Each assertion is cheap and names one promise (absent means unchanged, a write bumps the version, content compares instants), so each plausible bug fails one of them.',
  }),
  fixEx({
    slug: 'fix-audit-diff', title: 'Fix: the audit log is noisy and wrong', difficulty: 3, language: 'ts', skills: ['code-reading', 'data-transformation'],
    prompt: 'Every task change is written to an audit log via `diffTask(before, after)`, which returns one entry per **changed content field**: `{ field, from, to }`. Users complain that the log lists `dueAt` as changed on every save, always shows a `version` entry, and once logged a field that had not changed at all. Fix `diffTask` so that:\n\n- only `title`, `notes`, `done` and `dueAt` are compared (never `id`, `ownerId` or `version`), in that order;\n- dates compare by instant, and `from`/`to` show dates as ISO strings (`null` stays `null`);\n- other values are shown as they are;\n- unchanged fields produce no entry.',
    buggy: code`
      type Task = { id: number; title: string; notes: string; done: boolean; dueAt: Date | null; ownerId: number; version: number };
      type Change = { field: string; from: unknown; to: unknown };

      export function diffTask(before: Task, after: Task): Change[] {
        const changes: Change[] = [];
        for (const field of Object.keys(after) as (keyof Task)[]) {
          if (before[field] !== after[field]) changes.push({ field, from: before[field], to: after[field] });
        }
        return changes;
      }
    `,
    fixed: code`
      type Task = { id: number; title: string; notes: string; done: boolean; dueAt: Date | null; ownerId: number; version: number };
      type Change = { field: string; from: unknown; to: unknown };
      const AUDITED = ['title', 'notes', 'done', 'dueAt'] as const;

      const show = (v: unknown) => (v instanceof Date ? v.toISOString() : v);

      export function diffTask(before: Task, after: Task): Change[] {
        const changes: Change[] = [];
        for (const field of AUDITED) {
          const a = show(before[field]);
          const b = show(after[field]);
          if (a !== b) changes.push({ field, from: a, to: b });
        }
        return changes;
      }
    `,
    tests: [
      t('no changes → no entries, even with equal dates and a version bump', has('diffTask') + `const base = { id: 1, title: 'A', notes: '', done: false, dueAt: new Date('2026-03-01T00:00:00Z'), ownerId: 2, version: 1 };
assert.deepStrictEqual(mod.diffTask(base, { ...base, dueAt: new Date('2026-03-01T00:00:00Z'), version: 2 }), []);`),
      t('content changes in order, dates as ISO', `const base = { id: 1, title: 'A', notes: '', done: false, dueAt: null, ownerId: 2, version: 1 };
assert.deepStrictEqual(mod.diffTask(base, { ...base, done: true, title: 'B', dueAt: new Date('2026-04-02T10:00:00Z'), version: 5 }), [
  { field: 'title', from: 'A', to: 'B' }, { field: 'done', from: false, to: true }, { field: 'dueAt', from: null, to: '2026-04-02T10:00:00.000Z' }]);`),
      t('clearing a date', `const base = { id: 1, title: 'A', notes: 'n', done: false, dueAt: new Date('2026-03-01T00:00:00Z'), ownerId: 2, version: 1 };
assert.deepStrictEqual(mod.diffTask(base, { ...base, dueAt: null, notes: '' }), [{ field: 'notes', from: 'n', to: '' }, { field: 'dueAt', from: '2026-03-01T00:00:00.000Z', to: null }]);`),
      t('owner changes are not content changes', `const base = { id: 1, title: 'A', notes: '', done: false, dueAt: null, ownerId: 2, version: 1 };
assert.deepStrictEqual(mod.diffTask(base, { ...base, ownerId: 9 }), []);`),
    ],
    hints: ['Which keys does the loop visit? Should it visit all of them?', 'Two `Date` objects are never `===`. Convert them to strings once, and use those for both the comparison and the log entry.'],
    explanation: 'Looping over `Object.keys(after)` audits bookkeeping fields (`version` changes on every save), and `!==` on `Date` objects reports every date as changed. An explicit list of audited fields fixes the first problem and fixes the order. Normalizing values once (dates → ISO) fixes the comparison *and* produces log entries that serialize cleanly.',
  }),
  quiz({
    slug: 'quiz-roundtrip', title: 'Is it a true inverse?', difficulty: 2, skills: ['code-reading', 'data-transformation'],
    reviewOf: ref('mappers', 'fix-audit-diff'),
    prompt: 'In the **original** mapper, which row does **not** survive `toRow(toTask(row))` unchanged?',
    options: ['`notes: ""`: it comes back as `null`', '`notes: null`: it comes back as the empty string', '`done: 1`: it comes back as the boolean `true`', '`due_at: null`: it comes back as 1970'],
    answer: 0,
    hints: ['`toTask` turns `null` notes into `""`. What does `toRow` turn `""` into?'],
    explanation: 'Both `null` and `""` notes map to the domain value `""`, and `toRow` writes `""` back as `null`. So a row that stored an empty string comes back as `NULL`. This is usually intended (one canonical "empty"), but it means the mapping is not a perfect round trip for that row. Reading mappers as a pair is how you find such cases.',
  }),
  matchEx({
    slug: 'match-empty-values', title: 'Empty values across the boundary', skills: ['code-reading', 'type-narrowing'],
    prompt: 'Match each expression to its result.',
    pairs: [
      ['`new Date(null)`', 'The 1970 epoch'],
      ['`!!"0"`', 'true'],
      ['`Number("")`', '0'],
      ['`JSON.stringify({ a: undefined })`', 'The key disappears'],
      ['`JSON.parse(\'{"d":"2026-03-01"}\').d instanceof Date`', 'false'],
    ],
    explanation: 'These five are behind most mapper bugs. None of them is caught by TypeScript, because each one is a valid operation on the declared types.',
  }),
  EXPLAIN_BACKS['typed-crud/mappers'],
]);

// ---------------------------------------------------------------- lesson: validators
const SCHEMA = code`
  // validate.ts: a tiny schema library used by the API
  type Result<T> = { ok: true; value: T } | { ok: false; errors: Record<string, string> };
  type Validator<T> = (input: unknown, path: string) => Result<T>;

  const ok = <T,>(value: T): Result<T> => ({ ok: true, value });
  const fail = (path: string, message: string): Result<never> => ({ ok: false, errors: { [path || '(root)']: message } });

  const str = (opts: { min?: number; max?: number } = {}): Validator<string> => (v, path) => {
    if (typeof v !== 'string') return fail(path, 'must be a string');
    const s = v.trim();
    if (s.length < (opts.min ?? 0)) return fail(path, \`at least \${opts.min} characters\`);
    if (opts.max !== undefined && s.length > opts.max) return fail(path, \`at most \${opts.max} characters\`);
    return ok(s);
  };

  const int = (opts: { min?: number; max?: number } = {}): Validator<number> => (v, path) => {
    if (typeof v !== 'number' || !Number.isInteger(v)) return fail(path, 'must be an integer');
    if (opts.min !== undefined && v < opts.min) return fail(path, \`must be >= \${opts.min}\`);
    if (opts.max !== undefined && v > opts.max) return fail(path, \`must be <= \${opts.max}\`);
    return ok(v);
  };

  const optional = <T,>(inner: Validator<T>): Validator<T | undefined> => (v, path) =>
    v === undefined ? ok(undefined) : inner(v, path);

  const object = (shape: Record<string, Validator<unknown>>): Validator<Record<string, unknown>> => (v, path) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return fail(path, 'must be an object');
    const errors: Record<string, string> = {};
    const value: Record<string, unknown> = {};
    const at = (key: string) => (path ? \`\${path}.\${key}\` : key);
    for (const key of Object.keys(v)) if (!(key in shape)) errors[at(key)] = 'unknown field';
    for (const [key, check] of Object.entries(shape)) {
      const r = check((v as Record<string, unknown>)[key], at(key));
      if (!r.ok) Object.assign(errors, r.errors);
      else if (r.value !== undefined) value[key] = r.value;
    }
    return Object.keys(errors).length ? { ok: false, errors } : ok(value);
  };

  const createTask = object({
    title: str({ min: 1, max: 80 }),
    priority: optional(int({ min: 1, max: 3 })),
    assignee: optional(object({ id: int({ min: 1 }), note: optional(str({ max: 20 })) })),
  });
`;
const RUN = `const run = (input: unknown) => console.log(JSON.stringify(createTask(input, '')));`;

const validatorsMd = `
## Reading a schema library from the inside

> **Recap** from [The validation pipeline](/lesson/fullstack-crud/integration/validation-pipeline): input is validated once, at the edge, against one spec that also yields the type. This lesson opens the validators themselves to see how each check, path and parsed value is produced.

Many teams use a schema library (zod, valibot, yup) or a small home-grown one like the one below. Either way, the ideas are the same: small **validators** of type \`(input: unknown, path) => Result<T>\`, and **combinators** (\`optional\`, \`object\`, \`array\`) that build bigger validators out of smaller ones. Reading the inside of one makes every schema you read afterwards clearer:

- Each validator **narrows** \`unknown\` to a real type and may **transform** it (\`str\` trims).
- \`object\` collects errors from every field (so a form can show them all at once), keyed by a **path** like \`assignee.id\` that the UI maps back to an input.
- The parsed value is **rebuilt** from the outputs of the field validators, so transformations apply and unknown fields cannot slip through.

### Worked example

${annotateViz({
  title: 'validate.ts',
  lang: 'ts',
  code: SCHEMA,
  regions: [
    { lines: [2, 6], kind: 'note', label: 'Types and helpers', note: 'A validator takes `unknown` and a path, and returns a Result.' },
    { lines: [8, 14], kind: 'flow', label: 'str()', note: 'Checks the type, trims, then checks length **on the trimmed value**.' },
    { lines: [16, 21], kind: 'flow', label: 'int()', note: 'Rejects decimals and anything that is not a number.' },
    { lines: [23, 24], kind: 'flow', label: 'optional()', note: 'Only `undefined` means "absent"; `null` is still checked (and rejected).' },
    { lines: [26, 38], kind: 'state', label: 'object()', note: 'Flags unknown keys, runs every field, collects all errors by path, and rebuilds the value.' },
    { lines: [40, 44], kind: 'io', label: 'A schema', note: 'The API\'s create-task body, composed from the pieces above.' },
  ],
})}

${await traceViz({
  title: 'Validating a body with two problems',
  lang: 'ts',
  code: SCHEMA + '\n' + RUN + "\nrun({ title: '  Ship v2 ', assignee: { id: 0 }, color: 'red' });",
  probes: { 31: ['Object.keys(v as object)'], 34: ['key', 'r'] },
  notes: {
    31: ['Top level: `color` is not in the shape, so it becomes an "unknown field" error.', 'The nested `assignee` object runs the same code with path `assignee`.'],
    34: ['`title` passed and was trimmed.', '`priority` is absent: `optional` returns `undefined`, and nothing is added to `value`.', 'Nested: `id` 0 fails, under the path `assignee.id`.', 'Nested: `note` is absent.', 'Back at the top: the nested errors are merged in with their full paths.'],
  },
})}

### Common mistakes

- Checking the length of the **untrimmed** string, so \`"   "\` passes as non-empty.
- \`typeof v === 'number'\` alone, which accepts 2.5 (and \`NaN\` from JS callers).
- Building error paths by plain concatenation (\`path + key\`), giving \`assigneeid\`.
- Returning the **input** instead of the rebuilt value, which leaks unknown fields and skips transformations.
`;

const SCHEMA_DECOYS = [
  { from: 'if (opts.min !== undefined && v < opts.min) return fail(path, `must be >= ${opts.min}`);\n  if (opts.max !== undefined && v > opts.max) return fail(path, `must be <= ${opts.max}`);',
    to: 'if (opts.max !== undefined && v > opts.max) return fail(path, `must be <= ${opts.max}`);\n  if (opts.min !== undefined && v < opts.min) return fail(path, `must be >= ${opts.min}`);' },
  { from: 'const errors: Record<string, string> = {};\n  const value: Record<string, unknown> = {};', to: 'const value: Record<string, unknown> = {};\n  const errors: Record<string, string> = {};' },
  { from: 'v === undefined ? ok(undefined) : inner(v, path);', to: 'v !== undefined ? inner(v, path) : ok(undefined);' },
  { from: "if (typeof v !== 'object' || v === null || Array.isArray(v))", to: "if (v === null || typeof v !== 'object' || Array.isArray(v))" },
];

const schemaHunts = await hunt(SCHEMA, { lang: 'ts', prelude: RUN, skills: ['crud-validation'], decoys: SCHEMA_DECOYS }, [
  { slug: 'spot-int-decimal', title: 'Priority 2.5',
    from: "if (typeof v !== 'number' || !Number.isInteger(v)) return fail(path, 'must be an integer');", to: "if (typeof v !== 'number') return fail(path, 'must be an integer');",
    prompt: 'The board crashes when it renders a task with `priority: 2.5`, which the API accepted. Click the line that causes it.',
    driver: "run({ title: 'x', priority: 2.5 });", buggy: '{"ok":true,"value":{"title":"x","priority":2.5}}', fixed: '{"ok":false,"errors":{"priority":"must be an integer"}}',
    hints: ['The error message promises "integer". Does the check guarantee it?'],
    explanation: '`typeof v === "number"` is true for 2.5 (and for `NaN` and `Infinity`). `Number.isInteger` is what makes the message true. When a check and its error message disagree, the check is usually the bug.' },
  { slug: 'spot-trim-before-length', title: 'Blank titles get through',
    from: 'if (s.length < (opts.min ?? 0)) return', to: 'if (v.length < (opts.min ?? 0)) return',
    prompt: 'Tasks with an empty title show up on the board. They were created with the title `"   "`. Click the line that causes it.',
    driver: "run({ title: '   ' });\nrun({ title: '' });", buggy: '{"ok":true,"value":{"title":""}}\n{"ok":false,"errors":{"title":"at least 1 characters"}}', fixed: '{"ok":false,"errors":{"title":"at least 1 characters"}}\n{"ok":false,"errors":{"title":"at least 1 characters"}}',
    hints: ['Which value is stored: `v` or `s`? Which one is length-checked?'],
    explanation: 'The length check reads the raw `v` (three characters), but the stored value is the trimmed `s` (zero characters). Validate the same value you return. (The message "at least 1 characters" is a separate, cosmetic bug: pluralization is worth a review comment too.)' },
  { slug: 'spot-error-path', title: 'Nested errors show under no field',
    from: 'const at = (key: string) => (path ? `${path}.${key}` : key);', to: 'const at = (key: string) => path + key;',
    prompt: 'The form maps API errors to inputs by path. For an invalid assignee id, the API returns an error under `assigneeid`, so no input lights up and the user sees a generic failure. Click the line that causes it.',
    driver: "run({ title: 'x', assignee: { id: 0 } });\nrun({ title: 'x', assignee: { id: 2, extra: true } });", buggy: '{"ok":false,"errors":{"assigneeid":"must be >= 1"}}\n{"ok":false,"errors":{"assigneeextra":"unknown field"}}', fixed: '{"ok":false,"errors":{"assignee.id":"must be >= 1"}}\n{"ok":false,"errors":{"assignee.extra":"unknown field"}}',
    hints: ['How are the parent path and the key joined?'],
    explanation: 'Plain concatenation drops the separator, so `assignee` + `id` becomes `assigneeid`. Error paths are an API contract with the client: the form relies on `assignee.id` to highlight the right input. Top-level keys (empty path) still work, which is why simple forms never showed the bug.' },
  { slug: 'spot-return-input', title: 'Unknown nested fields... and untrimmed notes',
    from: 'return Object.keys(errors).length ? { ok: false, errors } : ok(value);', to: 'return Object.keys(errors).length ? { ok: false, errors } : ok(v as Record<string, unknown>);',
    prompt: 'Titles are saved with their surrounding spaces (`"  Ship  "`), even though `str()` trims. Click the line that causes it.',
    driver: "run({ title: '  Ship  ', assignee: { id: 2, note: ' hi ' } });", buggy: '{"ok":true,"value":{"title":"  Ship  ","assignee":{"id":2,"note":" hi "}}}', fixed: '{"ok":true,"value":{"title":"Ship","assignee":{"id":2,"note":"hi"}}}',
    hints: ['`str()` returns the trimmed value in its Result. Where does that value end up?'],
    explanation: '`object` builds a clean `value` from each field validator\'s output, then returns the original input `v` instead. All transformations (trimming) are lost, and any field the checks didn\'t flag would pass straight through. "Parse, then return what you parsed" is the whole point of a schema library.' },
]);

const validators = lesson('validators', 'Reading a Validation Library', validatorsMd, [
  retrieve('fullstack-crud/integration/validate-at-the-edge', schemaHunts.find((e) => e.id === 'spot-return-input')),
  ...schemaHunts.filter((e) => e.id !== 'spot-return-input'),
  await huntTest(schemaHunts, {
    slug: 'test-schema-errors', title: 'Write the tests: exact errors from a schema', difficulty: 2, tier: 'core', subject: 'validate.js', exports: ['createTask'],
    retrieves: 'testing-quality/assertions/assert-the-error',
    bugs: [
      { variant: 'spot-int-decimal', name: 'accepts a decimal priority' },
      { variant: 'spot-trim-before-length', name: 'length-checks the untrimmed title' },
      { variant: 'spot-error-path', name: 'drops the dot from nested error paths' },
      { variant: 'spot-return-input', name: 'returns the input instead of the parsed value', hidden: true },
    ],
    prompt: '`createTask(input, path)` (call it with `\'\'` as the path) returns `{ ok: true, value }` or `{ ok: false, errors }`, where `errors` maps a field path such as `assignee.id` to a message. Write tests that assert the **exact** result: which path, which message, and what the parsed value looks like. "It failed" is not enough: the form needs the right path to light up the right input.',
    solution: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { createTask } from './validate.js';

      test('a decimal priority is a field error', () => {
        assert.deepEqual(createTask({ title: 'A', priority: 2.5 }, ''), { ok: false, errors: { priority: 'must be an integer' } });
      });

      test('a blank title fails the minimum length', () => {
        assert.deepEqual(createTask({ title: '   ' }, ''), { ok: false, errors: { title: 'at least 1 characters' } });
      });

      test('nested errors carry the full path', () => {
        assert.deepEqual(createTask({ title: 'A', assignee: { id: 0 } }, ''), { ok: false, errors: { 'assignee.id': 'must be >= 1' } });
      });

      test('valid input comes back parsed and trimmed', () => {
        assert.deepEqual(createTask({ title: '  Ship ', assignee: { id: 2, note: ' hi ' } }, ''), { ok: true, value: { title: 'Ship', assignee: { id: 2, note: 'hi' } } });
      });
    `,
    hints: ['Use `assert.deepEqual` on the whole result, errors included.', 'Which inputs are just past each rule: 2.5, three spaces, a nested id of 0?', 'Check the success value too: is it the parsed (trimmed) data?'],
    explanation: 'Asserting the whole result pins three things at once: that the input failed, under which path, and with which message. Checking only `ok === false` passes against the path bug, and checking only the status of a valid input passes against "return the input". Exact expected objects are short here, so there is no reason to assert less.',
  }),
  await tracedOut({
    slug: 'trace-schema-results', title: 'Four bodies, four results', difficulty: 2, language: 'ts', skills: ['code-reading', 'crud-validation'],
    prompt: 'Using a trimmed copy of the lesson\'s library, predict the four results.',
    code: code`
      type Result<T> = { ok: true; value: T } | { ok: false; errors: Record<string, string> };
      type V<T> = (input: unknown, path: string) => Result<T>;
      const fail = (p: string, m: string): Result<never> => ({ ok: false, errors: { [p || '(root)']: m } });
      const int: V<number> = (v, p) => (typeof v === 'number' && Number.isInteger(v) ? { ok: true, value: v } : fail(p, 'int'));
      const optional = <T,>(inner: V<T>): V<T | undefined> => (v, p) => (v === undefined ? { ok: true, value: undefined } : inner(v, p));
      const object = (shape: Record<string, V<unknown>>): V<Record<string, unknown>> => (v, p) => {
        if (typeof v !== 'object' || v === null || Array.isArray(v)) return fail(p, 'object');
        const errors: Record<string, string> = {};
        const value: Record<string, unknown> = {};
        for (const [k, check] of Object.entries(shape)) {
          const r = check((v as Record<string, unknown>)[k], p ? p + '.' + k : k);
          if (!r.ok) Object.assign(errors, r.errors);
          else if (r.value !== undefined) value[k] = r.value;
        }
        return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
      };
      const body = object({ qty: int, gift: optional(object({ wrap: int })) });
      for (const input of [{ qty: 2 }, { qty: 2, gift: null }, { qty: '2', gift: {} }, []]) {
        console.log(JSON.stringify(body(input, '')));
      }
    `,
    trace: { title: 'a small schema', probes: { 11: ['k', 'p'] } },
    hints: ['`optional` treats only `undefined` as absent. `null` goes to the inner validator.', 'Errors from all fields are collected, not just the first. An array is not an object here.'],
    explanation: '`{ qty: 2 }` passes with no `gift` key. `gift: null` is not `undefined`, so the inner `object` sees `null` and fails with `object` under `gift`. `{ qty: "2", gift: {} }` collects two errors: `qty` is not an int, and the empty gift is missing `wrap` (path `gift.wrap`). An array fails at the root (`(root)`). Reading which values each combinator treats as "absent" is the key to predicting a schema.',
  }),
  fixEx({
    slug: 'fix-array-validator', title: 'Write the missing array() combinator', difficulty: 2, language: 'ts', skills: ['code-reading', 'crud-validation', 'generics'],
    prompt: 'The API needs `tags: string[]` on tasks, but the library has no `array` combinator, and the stub below accepts anything. Implement `array(inner, { max })` in the library\'s style:\n\n- not an array → `{ ok: false, errors: { [path or "(root)"]: "must be an array" } }`;\n- more than `max` items → error `"at most N items"` at the array\'s path;\n- otherwise run `inner` on each item with path `path.index` (or just `index` at the root), collect **all** item errors, and return the array of inner **values** (so item transformations apply).\n\nThe module exports `array`, `str` and `ok`.',
    buggy: code`
      type Result<T> = { ok: true; value: T } | { ok: false; errors: Record<string, string> };
      type Validator<T> = (input: unknown, path: string) => Result<T>;
      export const ok = <T,>(value: T): Result<T> => ({ ok: true, value });
      const fail = (path: string, message: string): Result<never> => ({ ok: false, errors: { [path || '(root)']: message } });
      export const str = (): Validator<string> => (v, path) => (typeof v === 'string' && v.trim() ? ok(v.trim()) : fail(path, 'must be a non-empty string'));

      export const array = <T,>(inner: Validator<T>, opts: { max?: number } = {}): Validator<T[]> => (v, path) => {
        return ok(v as T[]);
      };
    `,
    fixed: code`
      type Result<T> = { ok: true; value: T } | { ok: false; errors: Record<string, string> };
      type Validator<T> = (input: unknown, path: string) => Result<T>;
      export const ok = <T,>(value: T): Result<T> => ({ ok: true, value });
      const fail = (path: string, message: string): Result<never> => ({ ok: false, errors: { [path || '(root)']: message } });
      export const str = (): Validator<string> => (v, path) => (typeof v === 'string' && v.trim() ? ok(v.trim()) : fail(path, 'must be a non-empty string'));

      export const array = <T,>(inner: Validator<T>, opts: { max?: number } = {}): Validator<T[]> => (v, path) => {
        if (!Array.isArray(v)) return fail(path, 'must be an array');
        if (opts.max !== undefined && v.length > opts.max) return fail(path, \`at most \${opts.max} items\`);
        const errors: Record<string, string> = {};
        const value: T[] = [];
        v.forEach((item, i) => {
          const r = inner(item, path ? \`\${path}.\${i}\` : String(i));
          if (r.ok) value.push(r.value);
          else Object.assign(errors, r.errors);
        });
        return Object.keys(errors).length ? { ok: false, errors } : ok(value);
      };
    `,
    tests: [
      t('valid items are transformed', has('array') + `assert.deepStrictEqual(mod.array(mod.str())([' a ', 'b'], 'tags'), { ok: true, value: ['a', 'b'] });`),
      t('not an array', `assert.deepStrictEqual(mod.array(mod.str())('a,b', 'tags'), { ok: false, errors: { tags: 'must be an array' } }); assert.deepStrictEqual(mod.array(mod.str())({}, ''), { ok: false, errors: { '(root)': 'must be an array' } });`),
      t('every item error, with index paths', `assert.deepStrictEqual(mod.array(mod.str())(['ok', '', 3], 'tags'), { ok: false, errors: { 'tags.1': 'must be a non-empty string', 'tags.2': 'must be a non-empty string' } }); assert.deepStrictEqual(mod.array(mod.str())([''], ''), { ok: false, errors: { '0': 'must be a non-empty string' } });`),
      t('max items', `assert.deepStrictEqual(mod.array(mod.str(), { max: 2 })(['a', 'b', 'c'], 'tags'), { ok: false, errors: { tags: 'at most 2 items' } }); assert.equal(mod.array(mod.str(), { max: 2 })([], 'tags').ok, true); assert.deepStrictEqual(mod.array(mod.str(), { max: 2 })(['a', 'b'], 'tags'), { ok: true, value: ['a', 'b'] });`),
    ],
    hints: ['Follow the style of `object`: check the container, then run the inner validator per element and collect errors.', 'Collect the inner **values** into a new array, so trimming applies.'],
    explanation: 'Combinators all have the same shape: check the container type, delegate to the inner validator with an extended path, collect every error, and rebuild the value from the inner results. Once you can write one, you can read any schema library\'s source.',
  }),
  quiz({
    slug: 'quiz-optional-null', title: 'optional() and null', difficulty: 2, skills: ['code-reading', 'crud-validation'],
    reviewOf: ref('validators', 'fix-array-validator'),
    prompt: 'A client sends `{ "title": "x", "priority": null }` to the lesson\'s `createTask` schema. What is the result?',
    options: ['An error: `priority` "must be an integer"', '`ok`, with no `priority` key, since `optional` treats `null` as absent', '`ok`, with `priority: null` kept in the value', 'An error: unknown field `priority`'],
    answer: 0,
    hints: ['Which values does `optional` treat as absent?'],
    explanation: '`optional` short-circuits only on `undefined`, so `null` is passed to `int()`, which rejects it. Whether `null` should mean "absent", "clear" or "invalid" is an API design decision. The code tells you which one this API made.',
  }),
  EXPLAIN_BACKS['typed-crud/validators'],
]);

// ---------------------------------------------------------------- lesson: service layer
const SERVICE = code`
  // tasks/service.ts: business rules between the HTTP layer and storage
  type User = { id: number; role: 'member' | 'admin'; teamId: number };
  type Task = { id: number; teamId: number; ownerId: number; title: string; archived: boolean };
  type ServiceError = { code: 'not_found' | 'forbidden' | 'conflict'; message: string };
  type Result<T> = { ok: true; value: T } | { ok: false; error: ServiceError };

  const tasks = new Map<number, Task>([
    [1, { id: 1, teamId: 10, ownerId: 100, title: 'Q3 plan', archived: false }],
    [2, { id: 2, teamId: 10, ownerId: 101, title: 'Hiring', archived: true }],
    [3, { id: 3, teamId: 20, ownerId: 200, title: 'Secret merger', archived: false }],
  ]);

  function canEdit(user: User, task: Task): boolean {
    if (user.role === 'admin') return user.teamId === task.teamId;
    return task.ownerId === user.id;
  }

  function getTask(user: User, id: number): Result<Task> {
    const task = tasks.get(id);
    if (!task || task.teamId !== user.teamId) return { ok: false, error: { code: 'not_found', message: \`task \${id} not found\` } };
    return { ok: true, value: task };
  }

  function renameTask(user: User, id: number, title: string): Result<Task> {
    const found = getTask(user, id);
    if (!found.ok) return found;
    if (!canEdit(user, found.value)) return { ok: false, error: { code: 'forbidden', message: 'you cannot edit this task' } };
    if (found.value.archived) return { ok: false, error: { code: 'conflict', message: 'archived tasks are read-only' } };
    const next = { ...found.value, title: title.trim() };
    tasks.set(id, next);
    return { ok: true, value: next };
  }

  const STATUS: Record<ServiceError['code'], number> = { not_found: 404, forbidden: 403, conflict: 409 };

  function toHttp<T>(r: Result<T>): { status: number; body: unknown } {
    return r.ok ? { status: 200, body: r.value } : { status: STATUS[r.error.code], body: { error: r.error } };
  }
`;
const USERS = `const kim: User = { id: 100, role: 'member', teamId: 10 };
const lee: User = { id: 101, role: 'member', teamId: 10 };
const boss: User = { id: 1, role: 'admin', teamId: 10 };
const outsider: User = { id: 200, role: 'member', teamId: 20 };`;

const serviceMd = `
## The service layer: where authorization actually lives

> **Recap** from [The service layer](/lesson/fullstack-crud/integration/service-layer): services hold the business rules and return domain codes for expected failures. Here you read a typed service and check the order and the mapping of those failures.

In a well-structured CRUD backend, HTTP handlers stay thin. They parse the request, call a **service function**, and turn its result into a status code. The service is where the rules live: *who can see this, who can change it, which states allow which changes.* With typed \`Result\`s, every way a call can fail is visible in its signature, and one function (\`toHttp\`) maps failures to HTTP statuses.

When you read a service, check the **order** of the guards:

1. **Find it, scoped to the caller** (tenant/team). A record from another tenant must look exactly like a record that does not exist: **404, not 403**, or you leak its existence.
2. **May this user do this?** → 403.
3. **Is the record in a state that allows it?** → 409.
4. Only then change anything, and never by mutating an object that someone else may hold.

### Worked example

${annotateViz({
  title: 'tasks/service.ts',
  lang: 'ts',
  code: SERVICE,
  regions: [
    { lines: [2, 5], kind: 'note', label: 'Types', note: 'Every failure a service can produce is in `ServiceError["code"]`.' },
    { lines: [13, 16], kind: 'risk', label: 'canEdit', note: 'Admins can edit anything **in their own team**; members only their own tasks.' },
    { lines: [18, 22], kind: 'flow', label: 'Tenant-scoped lookup', note: 'A task from another team is reported as not found, the same as a missing one.' },
    { lines: [24, 32], kind: 'flow', label: 'Guards in order', note: 'Found → allowed → editable state → write a **new** object.' },
    { lines: [34, 38], kind: 'io', label: 'Result → HTTP', note: 'The one place where codes become statuses.' },
  ],
})}

${await traceViz({
  title: 'Four rename attempts',
  lang: 'ts',
  code: SERVICE + '\n' + USERS + "\nfor (const [user, id] of [[kim, 1], [lee, 1], [boss, 2], [outsider, 1]] as [User, number][]) {\n  console.log(user.id, id, toHttp(renameTask(user, id, ' New name ')).status);\n}",
  probes: { 26: ['user.id', 'id', 'found.ok'], 29: ['found.value.title'] },
  notes: {
    26: ['Kim owns task 1.', 'Lee is on the team but does not own task 1.', 'The admin is allowed, but task 2 is archived.', 'The outsider\'s lookup is scoped to team 20, so task 1 "does not exist".'],
    29: 'All guards passed: write a new object.',
  },
})}

### Common mistakes

- Looking a record up by id only, then checking permissions. Outsiders get a 403 instead of a 404, which confirms the record exists.
- Mutating the found object in place, so "before" snapshots (for audit logs or events) silently change too.
- Mapping "forbidden" to **401**. 401 means "not logged in", and many clients log the user out when they see it.
- Checking the state (archived) before the permission, which tells unauthorized users about the record's state.
`;

const SERVICE_DECOYS = [
  { from: "if (user.role === 'admin') return user.teamId === task.teamId;", to: "if (user.role === 'admin') return task.teamId === user.teamId;" },
  { from: 'tasks.set(id, next);', to: 'tasks.set(next.id, next);' },
  { from: '{ not_found: 404, forbidden: 403, conflict: 409 }', to: '{ forbidden: 403, not_found: 404, conflict: 409 }' },
  { from: 'return r.ok ? { status: 200, body: r.value } : { status: STATUS[r.error.code], body: { error: r.error } };', to: 'return !r.ok ? { status: STATUS[r.error.code], body: { error: r.error } } : { status: 200, body: r.value };' },
];

const serviceHunts = await hunt(SERVICE, { lang: 'ts', prelude: USERS, skills: ['authorization'], decoys: SERVICE_DECOYS }, [
  { slug: 'spot-tenant-scope', title: 'Other teams can read our tasks',
    from: 'if (!task || task.teamId !== user.teamId) return', to: 'if (!task) return',
    prompt: 'A penetration test shows that a user from team 20 can **read** team 10\'s task 1 (`GET /tasks/1` → 200), and gets 403 rather than 404 when trying to rename it. Click the line that causes it.',
    driver: "console.log(toHttp(getTask(outsider, 1)).status, toHttp(renameTask(outsider, 1, 'x')).status);", buggy: '200 403', fixed: '404 404',
    hints: ['Which function decides whether a task "exists" for this user?'],
    explanation: 'The lookup must be scoped to the caller\'s tenant. Without the team check, `getTask` returns other teams\' tasks, so reads leak data and writes reveal existence via 403. Tenant scoping belongs in the lookup itself, so no caller can forget it.' },
  { slug: 'spot-member-edit', title: 'Any teammate can rename any task',
    from: 'return task.ownerId === user.id;', to: 'return task.teamId === user.teamId;',
    prompt: 'Lee (a member of team 10) renamed Kim\'s task. Members should only be able to edit their own tasks. Click the line that causes it.',
    driver: "console.log(toHttp(renameTask(lee, 1, 'Lee was here')).status, tasks.get(1)!.title);", buggy: '200 Lee was here', fixed: '403 Q3 plan',
    hints: ['Read `canEdit` once for admins and once for members.'],
    explanation: 'The member rule checks the team instead of the owner, which gives every member admin-level edit rights inside the team. (The tenant check in `getTask` already guarantees same-team, so this line was meant to add the *owner* rule on top.) When two checks look alike, ask what each one adds.' },
  { slug: 'spot-mutate-found', title: 'The audit log shows the new title as the old one',
    from: 'const next = { ...found.value, title: title.trim() };', to: 'const next = Object.assign(found.value, { title: title.trim() });',
    prompt: 'The audit middleware reads the task **before** a rename and logs `before.title → after.title`. Every entry reads `New → New`. Click the line that causes it.',
    driver: "const before = getTask(kim, 1);\nconst after = renameTask(kim, 1, 'New');\nif (before.ok && after.ok) console.log(before.value.title, '->', after.value.title);", buggy: 'New -> New', fixed: 'Q3 plan -> New',
    hints: ['Which object does `Object.assign` write into?'],
    explanation: '`Object.assign(found.value, ...)` mutates the task object that `getTask` returned, which is also the one the caller kept as "before" (and the one in the store, before `set` is even called). Building a new object with spread keeps every earlier reference unchanged.' },
  { slug: 'spot-forbidden-401', title: 'Users get logged out',
    from: 'forbidden: 403,', to: 'forbidden: 401,',
    prompt: 'When a member tries to rename someone else\'s task, the web app **logs them out**. The client logs out on any 401 ("session expired"). Click the line that causes it.',
    driver: "console.log(toHttp(renameTask(lee, 1, 'x')).status, toHttp(renameTask(kim, 99, 'x')).status);", buggy: '401 404', fixed: '403 404',
    hints: ['What is the difference between 401 and 403?'],
    explanation: '401 Unauthorized means "you are not authenticated" (log in again), while 403 Forbidden means "you are logged in, but not allowed". Mapping a permission failure to 401 makes well-behaved clients drop the session. Status codes are part of the API contract, so read the mapping table as carefully as the logic.' },
]);

const services = lesson('services', 'Service Layer: Authorization & Typed Errors', serviceMd, [
  retrieve('fullstack-crud/integration/service-layer', serviceHunts.find((e) => e.id === 'spot-forbidden-401')),
  ...serviceHunts.filter((e) => e.id !== 'spot-forbidden-401'),
  await huntTest(serviceHunts, {
    slug: 'test-service-errors', title: 'Write the tests: typed errors and their statuses', difficulty: 2, tier: 'core', subject: 'service.js', exports: ['getTask', 'renameTask', 'toHttp'],
    retrieves: 'testing-quality/assertions/assert-the-error',
    bugs: [
      { variant: 'spot-tenant-scope', name: 'lets other teams read a task' },
      { variant: 'spot-member-edit', name: 'lets any teammate rename' },
      { variant: 'spot-forbidden-401', name: 'maps forbidden to 401' },
      { name: 'renames archived tasks', replace: ["  if (found.value.archived) return { ok: false, error: { code: 'conflict', message: 'archived tasks are read-only' } };\n", ''], hidden: true },
    ],
    prompt: 'The service returns typed failures (`{ ok: false, error: { code, message } }`) and `toHttp` maps each code to a status. The module starts with task 1 (team 10, owner 100, "Q3 plan"), task 2 (team 10, owner 101, archived) and task 3 (team 20); every test in your file shares that state. Users are `{ id, role: "member" | "admin", teamId }`. Write tests that assert **which** error each case produces: its code and its HTTP status.',
    solution: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { getTask, renameTask, toHttp } from './service.js';

      const lee = { id: 101, role: 'member', teamId: 10 };
      const outsider = { id: 200, role: 'member', teamId: 20 };

      test('another team gets not_found, never the task', () => {
        assert.deepEqual(getTask(outsider, 1), { ok: false, error: { code: 'not_found', message: 'task 1 not found' } });
      });

      test('a teammate who does not own the task is forbidden: 403', () => {
        const res = toHttp(renameTask(lee, 1, 'x'));
        assert.equal(res.status, 403);
        assert.equal(res.body.error.code, 'forbidden');
      });

      test('an archived task is a conflict: 409', () => {
        assert.equal(toHttp(renameTask(lee, 2, 'x')).status, 409);
      });
    `,
    hints: ['Which user may see task 1 but not rename it?', 'Assert the error code and the status, not just `ok: false`.', 'Task 2 is archived and owned by user 101.'],
    explanation: 'Each failure has a precise identity (`not_found`, `forbidden`, `conflict`) and a status the client acts on, so the tests assert both. A test that only checks `ok === false` would pass if a teammate got `not_found` instead of `forbidden`, or if `forbidden` became a 401 that logs the user out.',
  }),
  await huntTest(serviceHunts, {
    slug: 'test-rename-result', title: 'Write the tests: what a rename returns', difficulty: 2, subject: 'service.js', exports: ['getTask', 'renameTask'],
    retrieves: 'testing-quality/test-writing/suites-judged-by-bugs-caught',
    bugs: [
      { variant: 'spot-mutate-found', name: 'writes into the task that getTask returned' },
      { name: 'stores the title untrimmed', replace: ['title: title.trim()', 'title'], hidden: true },
    ],
    prompt: 'The audit log compares the task before a rename with the task after it. Write tests that pin what `renameTask` returns and what it leaves alone: an earlier `getTask` result keeps the old title, the stored title is trimmed, and a later `getTask` sees the new one. User `{ id: 100, role: "member", teamId: 10 }` owns task 1 ("Q3 plan").',
    solution: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { getTask, renameTask } from './service.js';

      const kim = { id: 100, role: 'member', teamId: 10 };

      test('a rename leaves earlier reads untouched and stores the trimmed title', () => {
        const before = getTask(kim, 1);
        const after = renameTask(kim, 1, '  Q4 plan ');
        assert.equal(before.value.title, 'Q3 plan');
        assert.equal(after.value.title, 'Q4 plan');
        assert.equal(getTask(kim, 1).value.title, 'Q4 plan');
      });
    `,
    hints: ['Keep the result of `getTask` from before the rename and look at it afterwards.', 'Rename with surrounding spaces.'],
    explanation: 'The aliasing bug never shows in the rename\'s own result, only in a value read earlier, so the test must hold on to that earlier read. One scenario with a before/after comparison and a padded title catches both bugs; a suite that only checks "the rename returned ok" catches neither.',
  }),
  stepsEx({
    slug: 'walk-guard-order', title: 'Why the guard order matters', skills: ['code-reading', 'authorization'],
    prompt: 'A teammate proposes moving the archived check in `renameTask` **above** the permission check, "because it is cheaper". Evaluate the change by reading.',
    steps: [
      { text: 'With the proposed order, Lee (not the owner) renames archived task 2, which belongs to a teammate.',
        question: 'What does Lee get back with the new order?', options: ['409 "archived tasks are read-only"', '403 "you cannot edit this task", as before', '404 "task 2 not found"', '200, and the title is changed'], answer: 0 },
      { text: 'Lee now learns that task 2 is archived, a fact about a record they are not allowed to edit. With the original order they get 403, which reveals nothing about state.',
        question: 'Which principle does the original order follow?', options: ['Check existence (scoped), then permission, then state', 'Cheapest check first, so most requests stop early', 'State first, so the error message is as specific as possible', 'Order does not matter in pure functions'], answer: 0 },
      { text: 'Guards go from "may you know it exists?" to "may you act on it?" to "can it be acted on now?". Each step leaks only what the caller is entitled to learn. Here, "cheaper" is not a reason to reorder: both checks are field reads.' },
    ],
    explanation: 'Guard order is a security decision disguised as code style. Reading a service, check that each failure reveals only information the caller is already allowed to have.',
  }),
  await checkedQuiz({
    slug: 'quiz-service-matrix', title: 'Predict the status codes', difficulty: 2, language: 'ts', skills: ['code-reading', 'authorization', 'http-semantics'],
    prompt: 'Using the lesson\'s **original** service, what do these five calls return? (Listed in order, joined with spaces.)\n\n' + fence(`getTask(boss, 3)\nrenameTask(boss, 1, 'Boss edit')\nrenameTask(kim, 2, 'x')\nrenameTask(outsider, 3, 'Merger v2')\nrenameTask(kim, 99, 'x')`, 'ts'),
    run: { title: 'five calls', lang: 'ts', code: SERVICE + '\n' + USERS + "\nconsole.log([toHttp(getTask(boss, 3)), toHttp(renameTask(boss, 1, 'Boss edit')), toHttp(renameTask(kim, 2, 'x')), toHttp(renameTask(outsider, 3, 'Merger v2')), toHttp(renameTask(kim, 99, 'x'))].map((r) => r.status).join(' '));", probes: { 26: ['user.id', 'id'] } },
    options: ['404 200 403 200 404', '403 200 409 200 404', '404 200 409 200 404', '200 200 403 200 404'],
    answer: '404 200 403 200 404',
    hints: ['Admins are scoped to their own team too.', 'Kim does not own task 2, and the permission check comes before the archived check.'],
    explanation: 'The admin of team 10 can\'t see team 20\'s task 3 (404), but can rename team 10\'s task 1 (200). Kim fails the permission check on Lee\'s task 2 before the archived check is reached (403). The outsider owns task 3 (200), and task 99 does not exist (404).',
  }),
  EXPLAIN_BACKS['typed-crud/services'],
]);

export default module_(M, 'Typed CRUD: Mappers, Validators & Services', [mappers, validators, services]);
