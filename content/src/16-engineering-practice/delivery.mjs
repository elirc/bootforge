// Wave 15 round 2 (c07r, rv-reinforce-a 3.12): the authoring side of engineering practice. The course taught how to
// review and debug other people's work; this module teaches turning a ticket into vertical slices and authoring the
// pull request for one of them.
import { lesson, module_, codeEx, fnEx, quiz, writtenEx, reviewEx, code } from '../_lib.mjs';
import { testEx } from '../_testing.mjs';

const FREEZE = 'const freeze = (v) => { if (v && typeof v === "object" && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(freeze); } return v; };\n';
const EXPLAIN_NOTE = 'Explaining a mechanism in your own words is the check that you can use it, not just recognise it. Compare your answer with the model and tick only the points you actually made.';

// ---------------------------------------------------------------- Ticket → vertical slices

const ORDER_SOLUTION = code`
  export function orderSlices(slices) {
    const ids = new Set(slices.map((s) => s.id));
    for (const s of slices) for (const need of s.needs) if (!ids.has(need)) throw new Error('unknown slice ' + need);
    const done = new Set();
    const order = [];
    while (order.length < slices.length) {
      const ready = slices.filter((s) => !done.has(s.id) && s.needs.every((need) => done.has(need)));
      if (ready.length === 0) throw new Error('the slice needs form a cycle');
      const next = ready.find((s) => s.risk === 'high') ?? ready[0];
      done.add(next.id);
      order.push(next.id);
    }
    return order;
  }
`;

const orderSlices = codeEx({
  slug: 'order-slices',
  title: 'Order the slices: needs first, then risk',
  tier: 'core',
  difficulty: 2,
  skills: ['planning'],
  prompt: code`
    A ticket has been split into slices. Each slice is \`{ id, needs, risk }\`: \`needs\` lists the ids of slices that must ship first, and \`risk\` is \`'high'\` or \`'low'\`. Export \`orderSlices(slices)\` returning the ids in shipping order:

    - a slice always comes after every slice it needs;
    - whenever several slices are ready, ship the first \`'high'\` one; with no high-risk slice ready, ship the first ready one (input order);
    - throw an \`Error\` when a slice needs an id that is not in the list, or when the needs form a cycle.

    Do not change the input.
  `,
  starter: code`
    export function orderSlices(slices) {
      // your code here
    }
  `,
  solution: ORDER_SOLUTION,
  tests: [
    {
      name: 'the archive ticket: skeleton first, then the risky report, then the rest in order',
      code: FREEZE +
        "assert.equal(typeof mod.orderSlices, 'function', 'export orderSlices');\n" +
        "const slices = freeze([{ id: 'archive', needs: [], risk: 'low' }, { id: 'restore', needs: ['archive'], risk: 'low' }, { id: 'reports', needs: ['archive'], risk: 'high' }, { id: 'permissions', needs: ['archive'], risk: 'low' }]);\n" +
        "assert.deepStrictEqual(mod.orderSlices(slices), ['archive', 'reports', 'restore', 'permissions']);",
    },
    {
      name: 'among ready slices, high risk goes first, otherwise input order',
      code: FREEZE +
        "assert.deepStrictEqual(mod.orderSlices(freeze([{ id: 'a', needs: [], risk: 'low' }, { id: 'b', needs: [], risk: 'high' }, { id: 'c', needs: [], risk: 'low' }, { id: 'd', needs: [], risk: 'high' }])), ['b', 'd', 'a', 'c']);\n" +
        "assert.deepStrictEqual(mod.orderSlices(freeze([{ id: 'x', needs: [], risk: 'low' }, { id: 'y', needs: [], risk: 'low' }])), ['x', 'y']);\n" +
        "assert.deepStrictEqual(mod.orderSlices([]), []);",
    },
    {
      name: 'needs win over risk, even through a chain',
      code: FREEZE +
        "assert.deepStrictEqual(mod.orderSlices(freeze([{ id: 'ui', needs: ['api'], risk: 'high' }, { id: 'api', needs: ['schema'], risk: 'low' }, { id: 'schema', needs: [], risk: 'low' }, { id: 'docs', needs: [], risk: 'low' }])), ['schema', 'api', 'ui', 'docs']);",
    },
    {
      name: 'an unknown need or a cycle throws',
      code: code`
        assert.throws(() => mod.orderSlices([{ id: 'a', needs: ['zzz'], risk: 'low' }]), /zzz/);
        assert.throws(() => mod.orderSlices([{ id: 'a', needs: ['b'], risk: 'low' }, { id: 'b', needs: ['a'], risk: 'high' }, { id: 'c', needs: [], risk: 'low' }]), Error);
        assert.throws(() => mod.orderSlices([{ id: 'self', needs: ['self'], risk: 'low' }]), Error);
      `,
    },
  ],
  hints: [
    'Keep a Set of shipped ids. A slice is ready when it is not shipped yet and every id in its needs is.',
    'Each round, pick from the ready slices: `ready.find((s) => s.risk === \'high\') ?? ready[0]`.',
    'If no slice is ready but some are left, the needs form a cycle.',
  ],
  explanation:
    'This is a topological sort with a tie-break, which is exactly how a team orders slices: nothing ships before what it builds on, and among the slices that could ship next, the one most likely to change the plan goes first. In the archive ticket, the report slice is high risk because nobody knows whether the monthly query still works with archived projects excluded; finding out in week one is cheap, finding out in week four is a rewrite.',
});

const PROJECTS = code`
  export function createProjects(now) {
    const rows = [];
    return {
      add(name) {
        const project = { id: rows.length + 1, name, archivedAt: null };
        rows.push(project);
        return { ...project };
      },
      archive(id) {
        const project = rows.find((r) => r.id === id);
        if (!project) return false;
        if (project.archivedAt === null) project.archivedAt = now();
        return true;
      },
      get(id) {
        const project = rows.find((r) => r.id === id);
        return project ? { ...project } : null;
      },
      list() {
        return rows.filter((r) => r.archivedAt === null).map((r) => ({ ...r }));
      },
    };
  }
`;

const testArchiveSlice = testEx({
  slug: 'test-archive-slice',
  title: 'Write the tests that close slice 1',
  subject: 'projects.js',
  tier: 'core',
  difficulty: 2,
  skills: ['testing', 'planning'],
  prompt: 'Slice 1 of the archive ticket is "owners can archive a project, and archived projects leave the list". The slice is not done until a test proves its acceptance criteria. Write tests against this module (it stands in for the slice\'s service; `now` is an injected clock). Three bugs were caught in review of earlier attempts: the list still showed archived projects, archiving twice moved the timestamp, and archiving an unknown id reported success.',
  implementation: PROJECTS,
  bugs: [
    { name: 'the list still shows archived projects', replace: ['.filter((r) => r.archivedAt === null)', ''] },
    { name: 'archiving twice moves the timestamp', replace: ['if (project.archivedAt === null) project.archivedAt = now();', 'project.archivedAt = now();'] },
    { name: 'archiving an unknown id reports success', replace: ['if (!project) return false;', 'if (!project) return true;'] },
  ],
  solution: code`
    import { test } from 'node:test';
    import assert from 'node:assert/strict';
    import { createProjects } from './projects.js';

    test('an archived project leaves the list but keeps its row', () => {
      const projects = createProjects(() => 500);
      projects.add('Alpha');
      projects.add('Beta');
      assert.equal(projects.archive(1), true);
      assert.deepEqual(projects.list().map((p) => p.name), ['Beta']);
      assert.equal(projects.get(1).archivedAt, 500);
    });

    test('archiving twice keeps the first timestamp', () => {
      let t = 100;
      const projects = createProjects(() => t);
      projects.add('Alpha');
      projects.archive(1);
      t = 900;
      projects.archive(1);
      assert.equal(projects.get(1).archivedAt, 100);
    });

    test('archiving an unknown id fails', () => {
      assert.equal(createProjects(() => 0).archive(42), false);
    });
  `,
  hints: [
    'Write one test per acceptance criterion, in the ticket\'s words: "an archived project leaves the list".',
    'Use a clock you can move (`let t = 100; const now = () => t;`) to see whether a second archive changes the timestamp.',
  ],
  explanation:
    'The tests are the slice\'s definition of done: each one states an acceptance criterion and fails for the bug that would break it. Moving the injected clock between two archive calls is the only way to see the overwritten timestamp, and asserting the boolean for an unknown id pins the contract the endpoint will turn into a 404.',
});

const slicesLesson = lesson(
  'vertical-slices',
  'Ticket → Vertical Slices',
  `
## Plan the work so every step ships

A ticket describes an outcome, not a work plan. Take this one:

> **#212 Archive projects.** Owners can archive a project. Archived projects disappear from the project list and can be restored from an Archived view. The monthly report still counts them for admins.

The tempting plan follows the layers: first every migration, then every endpoint, then all the UI, tests at the end. For two weeks nothing works end to end, the first real integration happens on the last day, and the pull request is 2,000 lines that nobody can review.

A **vertical slice** is one small behaviour that crosses every layer: schema, API, UI and its test, and that could ship on its own. Split the ticket into slices:

| # | Slice | Needs | Why this order |
|---|---|---|---|
| 1 | Archive: \`archived_at\` column, \`POST /projects/:id/archive\`, the list hides archived rows, an Archive button, tests | – | the walking skeleton every other slice builds on |
| 2 | Reports still count archived projects for admins | 1 | high risk: nobody knows whether the report query survives the change |
| 3 | Restore and the Archived view | 1 | most UI work, least unknown |
| 4 | Only the owner may archive or restore (404 for others) | 1 | small, well understood |

### Ordering slices

1. **Needs first.** A slice ships after the slices it builds on. Slice 1 is a *walking skeleton*: the thinnest end-to-end version, so every layer is wired up on day one.
2. **Then the riskiest unknown.** Among the slices that could ship next, take the one most likely to change the plan. If the report query breaks, you want to know in week one, while changing course is cheap.
3. **Keep main shippable.** A slice whose UI is not ready merges behind a **feature flag** rather than living on a long branch. The flag is off in production until the slice is done.

### When is a slice done?

When its acceptance criterion, in the ticket's words, is proven by a test, and it is merged and deployable: "an archived project leaves the list" is a test, not a feeling. That test is written with the slice, not at the end of the ticket. The bf projects are built the same way: each task-api step, such as [task-api, step: Projects and ordered tasks](/projects/task-api?step=projects-ordering), is one slice with its own checks.

### Common mistakes

- Slicing by layer ("the database part", "the API part"): no slice works on its own, so nothing can be shipped or properly tested.
- A first slice that is too big. The skeleton should be embarrassingly small: one column, one endpoint, one button.
- Leaving the risky slice for last because it is unpleasant.
- Writing the tests after all the slices are done, when nobody remembers the acceptance criteria.
`,
  [
    quiz({
      slug: 'quiz-vertical-split',
      title: 'Which piece is a vertical slice?',
      tier: 'core',
      prompt: 'For ticket #212 (archive projects), which first piece of work is a vertical slice?',
      options: [
        'One column, the archive endpoint, the list hiding archived rows, the button and a test',
        'Write the migration for every new column the whole ticket needs, and stop there for now',
        'Build all four endpoints (archive, restore, list archived, report) before any UI exists',
        'Design the Archived view and the archive button against a fake API, before the server',
      ],
      answer: 0,
      skills: ['planning'],
      explanation:
        'Only the first option is a behaviour a user could use on its own: it touches the schema, the API, the UI and a test, and it can ship. The others are layers. They look like progress, but none of them can be shipped, demoed or tested end to end until the other layers catch up.',
    }),
    quiz({
      slug: 'quiz-slice-done',
      title: 'When is slice 1 done?',
      tier: 'extra',
      prompt: 'Slice 1 of #212 (archive a project, archived projects leave the list) is in progress. Which statement shows that it is done?',
      options: [
        'A test proves archived projects leave the list, and the slice is merged',
        'The migration ran locally and the archive endpoint answers 200 when called with curl',
        'The archive button exists, hidden behind a flag until all four slices are finished',
        'Two reviewers approved the pull request and the ticket moved to the Done column',
      ],
      answer: 0,
      skills: ['planning', 'testing'],
      explanation:
        'Done means the acceptance criterion is proven and the slice could go out: a test that states the criterion, merged on a shippable main. A manual curl proves one moment on one machine, a flag that hides everything until the end defeats slicing, and approvals or a moved ticket say nothing about behaviour.',
    }),
    quiz({
      slug: 'quiz-riskiest-first',
      title: 'When to face the unknown',
      tier: 'extra',
      prompt: 'Nobody knows whether the monthly report query still works once archived projects are excluded from lists. When should the team find out?',
      options: [
        'In an early slice: put the riskiest unknown first, while changing course is cheap',
        'At the end, once the archive and restore slices are finished and merged',
        'Never: reports belong to another team, so their own tests will catch it',
        'During the review of the last slice, by asking the reviewer to check it',
      ],
      answer: 0,
      skills: ['planning'],
      explanation:
        'An unknown is a risk to the whole plan: if the report needs a new query or a schema change, the other slices may change too. Facing it early costs a day; discovering it at the end costs the schedule. Another team\'s tests are no plan, and a reviewer cannot test what nobody built.',
    }),
    quiz({
      slug: 'quiz-flag-vs-branch',
      title: 'Unfinished UI, shippable main',
      tier: 'extra',
      prompt: 'The API of slice 3 (restore and the Archived view) is done, but the view needs another week of UI work. How do you keep shipping?',
      options: [
        'Merge the API and the view behind a feature flag; turn it on once the view is ready',
        'Keep all of it on a long-lived branch until the whole ticket is finished, then merge once',
        'Skip the tests for this slice so it merges sooner, and add them in a later slice instead',
        'Ship the half-built view to everyone with a "beta" label so that users report problems',
      ],
      answer: 0,
      skills: ['planning'],
      explanation:
        'A flag keeps main shippable and the slice small: the code merges and is tested now, and turning the view on is a configuration change. A long branch drifts from main and comes back as one huge, conflicting merge; skipping tests moves the risk to production; and a half-built view is a bug report generator.',
    }),
    orderSlices,
    testArchiveSlice,
    writtenEx({
      slug: 'explain-vertical-slices',
      title: 'Explain it: vertical slices',
      tier: 'core',
      difficulty: 2,
      prompt: 'In 2–3 sentences, explain why a ticket is split into vertical slices instead of layers (all the schema, then all the API, then all the UI), and how you choose which slice goes first.',
      solution: 'A vertical slice crosses every layer for one small behaviour, so it can be tested, reviewed and shipped on its own, and problems in any layer show up on day one instead of at the end. The first slice is a thin walking skeleton the others need; after that, the riskiest unknown goes early, while changing course is cheap.',
      rubric: [
        { id: 'shippable', label: 'Says each slice crosses every layer and can be tested and shipped on its own.' },
        { id: 'why-early', label: 'Explains why: integration problems and wrong assumptions show up early instead of at the end.' },
        { id: 'order', label: 'Orders slices by their needs first (a walking skeleton), then puts the riskiest unknown early.' },
      ],
      hints: ['What can you show a user, or test end to end, after the first two days of each plan?'],
      skills: ['planning'],
      explanation: EXPLAIN_NOTE,
    }),
  ],
);

// ---------------------------------------------------------------- Authoring a PR

const SECTIONS_SOLUTION = code`
  const SECTIONS = [['## What and why', 'no-why'], ['## How to verify', 'no-verify'], ['## Risk and rollback', 'no-rollback']];

  function sectionText(body, heading) {
    const lines = body.split('\\n');
    const start = lines.findIndex((line) => line.trim() === heading);
    if (start < 0) return '';
    const rest = lines.slice(start + 1);
    const end = rest.findIndex((line) => line.startsWith('## '));
    return (end < 0 ? rest : rest.slice(0, end)).join('\\n').trim();
  }

  export function lintPullRequest({ title, body, changedLines }) {
    const problems = [];
    if (!/#\\d+/.test(title)) problems.push('title-missing-ticket');
    for (const [heading, problem] of SECTIONS) if (sectionText(body, heading) === '') problems.push(problem);
    if (changedLines > 400) problems.push('too-large');
    return problems;
  }
`;

const GOOD_BODY = '## What and why\nArchive projects, slice 1 of #212.\n\n## How to verify\nnpm test -- projects: 14 passed\n\n## Risk and rollback\nAdds a nullable column. Revert to roll back.\n';

const lintPr = fnEx({
  slug: 'lint-pr',
  title: 'Lint a pull request before you ask for review',
  tier: 'core',
  difficulty: 2,
  skills: ['code-review'],
  prompt: code`
    Your team runs a bot on every pull request. Export \`lintPullRequest({ title, body, changedLines })\` returning the list of problems, in this order:

    1. \`'title-missing-ticket'\` when the title contains no ticket reference such as \`#212\` (a \`#\` followed by digits);
    2. \`'no-why'\`, \`'no-verify'\` and \`'no-rollback'\` when the body has no non-empty \`## What and why\`, \`## How to verify\` or \`## Risk and rollback\` section;
    3. \`'too-large'\` when \`changedLines\` is more than 400.

    A section starts at a line that is exactly its heading (surrounding spaces allowed) and runs until the next line starting with \`## \`, or the end of the body. It is empty when it holds only blank lines. A good pull request gives \`[]\`.
  `,
  fn: 'lintPullRequest',
  cases: [
    { args: [{ title: 'Archive projects (#212)', body: GOOD_BODY, changedLines: 180 }], expect: [] },
    { args: [{ title: 'Archive projects', body: GOOD_BODY, changedLines: 401 }], expect: ['title-missing-ticket', 'too-large'] },
    { args: [{ title: '#212 archive', body: GOOD_BODY, changedLines: 400 }], expect: [] },
    { args: [{ title: '#212', body: '## What and why\nSlice 1.\n## How to verify\n\n   \n## Risk and rollback\nNone.', changedLines: 10 }], expect: ['no-verify'] },
    { args: [{ title: '#212', body: '## How to verify\nnpm test: 3 passed', changedLines: 10 }], expect: ['no-why', 'no-rollback'] },
    { args: [{ title: 'fix #7', body: '## What and why\nTypo.\n### How to verify\nRead it.\n## Risk and rollback\nNone.', changedLines: 2 }], expect: ['no-verify'] },
    { args: [{ title: '#212', body: '## What and why\n## How to verify\nnpm test: 1 passed\n## Risk and rollback\nRevert.', changedLines: 5 }], expect: ['no-why'] },
    { args: [{ title: 'Archive #x', body: '', changedLines: 0 }], expect: ['title-missing-ticket', 'no-why', 'no-verify', 'no-rollback'] },
    { args: [{ title: '#9', body: '  ## What and why  \nBecause.\n## How to verify\nnpm test: 1 passed\n## Risk and rollback\nRevert.', changedLines: 1 }], expect: [] },
  ],
  starter: 'export function lintPullRequest({ title, body, changedLines }) {\n  // your code here\n}\n',
  solution: SECTIONS_SOLUTION,
  hints: [
    'Write a helper `sectionText(body, heading)` that returns the trimmed text between the heading line and the next `## ` line, or an empty string when the heading is missing.',
    'A `### How to verify` line is not the section heading, and it does not end a section either: only lines starting with `## ` do.',
    'Push the problems in the order the prompt lists them.',
  ],
  explanation:
    'A bot cannot judge a design, but it can make sure every pull request arrives with the three things a reviewer needs before reading code: why the change exists, how to check it, and what happens if it goes wrong. The 400-line limit is a nudge, not a law: past a few hundred lines review quality drops sharply, so the bot asks you to split or explain.',
});

const reviewSelf = reviewEx({
  slug: 'review-self-review',
  title: 'Self-review: your own diff before you ask',
  tier: 'core',
  skills: ['code-review', 'testing'],
  prompt: 'This is your own pull request for slice 1 of #212, just before you click "Request review". Read the diff the way your reviewer will, flag every line you should fix first, and tag it. Leave the correct lines alone.',
  before: code`
    export function listProjects(db, ownerId) {
      return db.prepare('SELECT id, name FROM projects WHERE owner_id = ? ORDER BY id').all(ownerId);
    }

    // projects.test.js
    test('lists the owner\\'s projects in id order', () => {
      assert.deepEqual(listProjects(db, 1).map((p) => p.id), [1, 2]);
    });
  `,
  after: code`
    export function listProjects(db, ownerId) {
      console.log('listProjects', ownerId);
      return db.prepare('SELECT id, name FROM projects WHERE owner_id = ? AND archived_at IS NULL ORDER BY id').all(ownerId);
    }

    export function archiveProject(db, ownerId, id, now) {
      // const before = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
      const info = db.prepare('UPDATE projects SET archived_at = ? WHERE id = ? AND owner_id = ? AND archived_at IS NULL').run(now(), id, ownerId);
      return info.changes > 0;
    }

    // projects.test.js
    test('lists the owner\\'s projects in id order', () => {
      assert.deepEqual(listProjects(db, 1).map((p) => p.id), [1, 2]);
    });

    test.only('an archived project leaves the list', () => {
      archiveProject(db, 1, 2, () => 500);
      assert.deepEqual(listProjects(db, 1).map((p) => p.id), [1]);
    });
  `,
  issues: [
    { match: "console.log('listProjects'", category: 'naming', note: 'A debug leftover: it floods the logs on every list request and writes user ids into them. Remove it before review (use the structured logger if you really need it).' },
    { match: '// const before', category: 'naming', note: 'Commented-out code is noise for the reviewer and a question nobody can answer later ("is this needed?"). Delete it; git keeps the history.' },
    { match: "test.only('an archived project", category: 'test-gap', note: '`test.only` makes the runner skip every other test in the file, so the suite goes green while the old test no longer runs. Remove `.only`.' },
  ],
  explanation: 'Every one of these is caught in thirty seconds by reading your own diff in the review tool before anyone else does, and each one costs a review round trip when you do not. The query and the UPDATE are fine: scoped by owner, the update only touches unarchived rows, and `changes > 0` tells the handler whether to answer 404.',
});

const prLesson = lesson(
  'authoring-prs',
  'Authoring a Pull Request',
  `
## Make your change easy to review

The reviews lesson taught you to read other people's diffs. Most of the review's quality is decided earlier, by the author: a small, single-purpose pull request with a clear description gets a careful review; a 1,500-line mix of rename, refactor and feature gets "LGTM".

### Before you open it

- **One concern.** A mechanical change (a rename across 60 files, a formatter run) goes in its own PR, merged first; the behaviour change follows on top. Reviewers can skim the first and read the second.
- **A size someone can review in one sitting.** A few hundred changed lines at most. If the slice is bigger, the slice is too big.
- **Self-review the diff** in the same tool your reviewer uses: debug \`console.log\`s, commented-out code, \`test.only\`, unrelated formatting, a secret in a config file.
- **Commits that tell the story** ("add archived_at column", "hide archived projects in the list"), not "wip" and "fix".

### Worked example: the description

~~~markdown
## What and why
Archive projects, slice 1 of #212: owners can archive a project; archived projects leave the list.

## How to verify
npm test -- projects            14 passed (2 new: archive hides the project, archive twice keeps the stamp)
curl -X POST /projects/3/archive   204, then GET /projects no longer lists 3

## Risk and rollback
Adds a nullable archived_at column (expand only, no data change). Roll back by reverting; the column stays unused.

## Not in this PR
Restore and the Archived view (slice 3).
~~~

Read it as the reviewer. *What and why* says which slice of which ticket this is, so they review it against the right criteria. *How to verify* gives commands **with their real results**: the reviewer can rerun them instead of trusting "tested locally". *Risk and rollback* tells them where to look hardest (the migration) and what happens if it goes wrong. *Not in this PR* stops the "where is restore?" comment.

### Answering the review

Reply to every comment: fix it, or explain why not, in one or two sentences. Push the fix as a new commit so the reviewer sees what changed, then resolve the thread. When a disagreement survives one exchange, talk it through (or let the reviewer decide on taste questions) instead of a ten-comment thread.

In the bf projects, every step is one PR-sized slice, and \`npm run bf -- log\` prints the evidence you would put under *How to verify*.

### Common mistakes

- "Small fixes" smuggled into a feature PR: the reviewer has to separate them in their head.
- A description that repeats the diff ("changed listProjects") instead of saying why.
- "Tested locally" with no command and no result.
- Requesting review before reading your own diff.
`,
  [
    quiz({
      slug: 'quiz-split-pr',
      title: 'One branch, two concerns',
      tier: 'core',
      prompt: 'Your branch has 1,400 changed lines: a rename of `userId` to `ownerId` across 60 files, plus the new archive endpoint and its tests. How do you open it for review?',
      options: [
        'Two PRs: the mechanical rename first, then the archive feature on top of it',
        'One PR, so the reviewer sees the full picture of everything that changed at once',
        'One PR per file, so that each review is tiny and can be approved in seconds',
        'One PR marked as a draft, so the reviewers know not to look at it too closely',
      ],
      answer: 0,
      skills: ['code-review'],
      explanation:
        'The rename is large but mechanical: a reviewer can check it quickly once it is alone. The feature is small but needs real thought. Mixed together, the feature\'s 80 lines hide among 1,300 renamed ones and get skimmed. One PR per file splits the work along the wrong line, and a draft is not a review.',
    }),
    quiz({
      slug: 'quiz-pr-description',
      title: 'How to verify',
      tier: 'extra',
      prompt: 'Which "How to verify" section lets a reviewer check your claim instead of trusting it?',
      options: [
        '`npm test -- projects`: 14 passed; `POST /projects/3/archive`: 204, then the list omits 3',
        '"I tested everything locally, including the edge cases, and it all works on my machine"',
        '"The code is straightforward and well commented, so reading it is the best check here"',
        '"QA verifies every change after the merge, so there is nothing to add to this section"',
      ],
      answer: 0,
      skills: ['code-review', 'testing'],
      explanation:
        'Commands with their actual results are evidence: anyone can rerun them and compare. "Works on my machine" is a claim, "read the code" pushes the verification onto the reviewer, and "QA will check" moves the discovery of a bug to after the merge, where it costs the most.',
    }),
    reviewSelf,
    lintPr,
    writtenEx({
      slug: 'explain-pr-authoring',
      title: 'Explain it: a pull request that is easy to review',
      tier: 'core',
      difficulty: 2,
      prompt: 'In 2–3 sentences, explain what you do before you request a review on a pull request, and why the reviewer needs a "How to verify" section.',
      solution: 'Keep the PR to one concern and a size a reviewer can read in one sitting, then review your own diff first to remove debug output, commented-out code and stray changes. "How to verify" lists the commands and their real results, so the reviewer can check the claim instead of trusting it, and spend their time on design and risk.',
      rubric: [
        { id: 'one-concern', label: 'Keeps the PR to one concern and a reviewable size, with mechanical changes such as renames split out.' },
        { id: 'self-review', label: 'Reviews the own diff first for leftovers such as logs, commented-out code or test.only.' },
        { id: 'why-verify', label: 'Explains why: commands with real results let the reviewer check rather than trust.' },
      ],
      hints: ['Picture the reviewer opening your PR cold: what do they need before reading the first line of code?'],
      skills: ['code-review'],
      explanation: EXPLAIN_NOTE,
    }),
  ],
);

export default module_('delivery', 'Planning & Shipping Changes', [slicesLesson, prLesson]);
