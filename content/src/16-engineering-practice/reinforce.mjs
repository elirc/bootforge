// Wave 15 round 2 (c07r): reinforcement pass for engineering-practice (rv-reinforce-a 4.8, 5 row 16).
//   - retrieval openers plus a short recap where a lesson builds on an earlier course's idea (functions-deep tests,
//     fullstack-crud migrations, ts-apps transition tables);
//   - a trace item (new format, core) in the state-machine lesson; the composition-root idea from the archived
//     design-patterns course folded into the dependency-injection lesson;
//   - links to the real project steps added in wave 15.
// withReinforce(module) runs after withCore. Unknown slugs throw.
import { quiz, retrieve, traceStateEx, code } from '../_lib.mjs';

const SHIP = (step, title) => `[ship-it, step: ${title}](/projects/ship-it?step=${step})`;
const INV = (step, title) => `[inventory-api, step: ${title}](/projects/inventory-api?step=${step})`;

const traceOrderEvents = await traceStateEx({
  slug: 'trace-order-events',
  title: 'Trace an order through its transition table',
  tier: 'core',
  skills: ['reducers'],
  prompt: 'Five events arrive for one order. The table decides which ones are legal. Work out the values at each checkpoint, then the final state. Type values as JavaScript literals.',
  code: code`
    const NEXT = { pending: ['paid', 'cancelled'], paid: ['shipped', 'refunded'], shipped: ['delivered'], delivered: [], cancelled: [], refunded: [] };
    const events = ['paid', 'delivered', 'shipped', 'cancelled', 'delivered'];
    let status = 'pending';
    const rejected = [];
    for (const next of events) {
      if (NEXT[status].includes(next)) status = next;
      else rejected.push(next);
    }
    console.log(status, rejected.join(','));
  `,
  probes: { 6: ['status', 'next'], 9: ['status', 'rejected'] },
  ask: [{ line: 6, visit: 2 }, { line: 6, visit: 4 }, { line: 9 }],
  explanation: 'Each event is checked against the row of the current status only. `delivered` is rejected while the order is `paid` (it has not shipped), and `cancelled` is rejected once it has shipped, so the order ends `delivered` with two rejected events. The illegal events change nothing: the table, not the order of arrival, decides what can happen.',
});

const LESSONS = {
  testing: {
    recap: '> **Retrieve from course 3.** A test checks the contract (what a function returns or throws for inputs you chose) with `node:test` and `assert`, never how it is written ([Testing functions with node:test](/lesson/functions-deep/applied-patterns/testing-functions)). The first item checks that; this lesson\'s new angle is choosing the inputs that separate a correct implementation from a plausible broken one.',
    openers: [
      retrieve('functions-deep/applied-patterns/test-the-contract', quiz({
        slug: 'retrieve-test-contract',
        title: 'What a test should check',
        prompt: 'You are testing `applyDiscount(totalCents, percent)`. Which assertion checks its contract rather than its implementation?',
        options: [
          '`assert.equal(applyDiscount(1999, 15), 1699)` for an input you worked out by hand',
          'A spy on `Math.round` that asserts the function calls it exactly once per call',
          'A check that the source code contains `percent > 100` before the subtraction',
          'A timer assertion that each call takes less than one millisecond to finish',
        ],
        answer: 0,
        skills: ['testing'],
        explanation: 'The contract is the input-to-output (or input-to-error) relationship callers rely on. A spy on Math.round or a look at the source fails the day someone refactors correctly, and timing is not behaviour. Course 3 owns this rule; this lesson is about which inputs to choose.',
      })),
    ],
  },
  migrations: {
    recap: '> **Retrieve from course 15.** Schema changes are ordered, versioned files recorded in a ledger, and a migration that already ran is never edited: a new one fixes it ([Migrations & Repeatable Setup](/lesson/fullstack-crud/data-layer/migrations-thinking)). The first item checks that; this lesson\'s new angle is failure: what a migration must guarantee when it stops halfway.',
    openers: [
      retrieve('fullstack-crud/data-layer/versioned-migrations', quiz({
        slug: 'retrieve-applied-migration',
        title: 'A mistake in an applied migration',
        prompt: 'Migration `003_add_due_date` already ran in production, and you notice it created the column with the wrong type. What do you do?',
        options: [
          'Add `004_fix_due_date_type` to correct it; never edit a migration that ran',
          'Edit `003` in place and run the migrator again, since the ledger will see the new file',
          'Delete the `003` row from the ledger so that the runner applies the edited file again',
          'Fix the column by hand in production and leave every migration file as it is now',
        ],
        answer: 0,
        skills: ['schema-migrations'],
        explanation: 'The ledger records ids, not file contents: an edited 003 never runs again where it already ran, so environments drift apart. Deleting ledger rows re-runs a migration against a schema it no longer expects, and a hand fix exists nowhere else. A new migration is the only change every environment will apply the same way.',
      })),
    ],
    project: `### Build it for real\n\nThe resumable backfill from this lesson is half of ${SHIP('zero-downtime-migration', 'Rename a column with expand, backfill, contract')}: release A adds the new column and writes both, a backfill fills old rows in batches and can resume, and release B drops the old column only after every reader has moved. The checks run the old release's tests against the new schema, so a migration that breaks the running version fails.`,
  },
  incidents: {
    project: `### Build it for real\n\nThe notification-storm investigation has a buildable twin: ${INV('alerts-outbox', 'Low-stock alerts via an outbox and a worker')} retries failed deliveries with capped backoff, stops at a dead state instead of retrying forever, and reports the backlog on \`GET /jobs/stats\`, which is the evidence an on-call engineer reads first.`,
  },
  'dependency-injection': {
    add: [
      quiz({
        slug: 'quiz-composition-root',
        title: 'Where the real collaborators are built',
        tier: 'extra',
        prompt: 'In production, where should `createUserService({ repo, clock, logger })` get its real repository, clock and logger?',
        options: [
          'Once, in a composition root at start-up (`server.js`), which passes them in',
          'Inside `createUserService`, which imports the real database module as a default value',
          'From a global registry that any module can read, and overwrite, while the app runs',
          'From each route handler, which builds a new repository on every incoming request',
        ],
        answer: 0,
        skills: ['dependency-injection'],
        explanation: 'Wiring once at the entry point keeps every module free of hidden dependencies: you can read `server.js` and see what talks to what, and a test builds the same service with fakes. A default import brings back the hard-wired version, a mutable registry is a global singleton by another name, and a repository per request wastes connections.',
      }),
    ],
  },
  'state-machines': {
    recap: '> **Retrieve from course 7.** An allowed-transitions table (`Record<Status, readonly Status[]>`) makes an illegal move impossible to miss ([Type-safe State Machines](/lesson/ts-apps/modeling/type-safe-state)). The first item checks that. This lesson owns the table as the runtime engine of a lifecycle: one transition function, guards and side effects at the transition, and an event log you can replay.',
    openers: [
      retrieve('ts-apps/modeling/legal-transitions-only', quiz({
        slug: 'retrieve-transition-table',
        title: 'An illegal move',
        prompt: '`const NEXT = { pending: [\'paid\', \'cancelled\'], paid: [\'shipped\', \'refunded\'], shipped: [] }`. What should `transition(\'shipped\', \'cancelled\')` do?',
        options: [
          'Throw, or return an error: `cancelled` is not listed under `shipped`',
          'Return `cancelled`, because any order can be cancelled at any time',
          'Return `shipped` unchanged and log a warning that no caller will read',
          'Add `cancelled` to `NEXT.shipped` so that the next attempt succeeds',
        ],
        answer: 0,
        skills: ['reducers'],
        explanation: 'The table is the whole rulebook: a move that is not listed is illegal, and the caller must hear about it. Silently keeping the old status hides a bug, and editing the table at runtime abolishes the rules. Course 7 owns the typed table; here it drives the order lifecycle.',
      })),
    ],
    tiers: { 'order-transition': 'core', 'ticket-machine': 'core' },
    add: [traceOrderEvents],
  },
};

const insertAfterHeading = (text, recap) => {
  const m = /^## .*$/m.exec(text);
  if (!m) return `\n${recap}\n${text}`;
  const end = m.index + m[0].length;
  return `${text.slice(0, end)}\n\n${recap}${text.slice(end)}`;
};

/** Adds retrieval openers, recaps, tiers, items and project links to a module's lessons (after withCore). */
export function withReinforce(mod) {
  return {
    ...mod,
    lessons: mod.lessons.map((l) => {
      const add = LESSONS[l.id];
      if (!add) return l;
      const ids = new Set(l.exercises.map((e) => e.id));
      for (const slug of Object.keys(add.tiers ?? {})) if (!ids.has(slug)) throw new Error(`withReinforce: ${l.id} has no exercise ${slug}`);
      const patched = l.exercises.map((e) => (add.tiers?.[e.id] ? { ...e, tier: add.tiers[e.id] } : e));
      const last = patched.length - 1;
      const explainAt = last >= 0 && patched[last].type === 'written' && patched[last].tier === 'core' ? last : patched.length;
      const exercises = [...(add.openers ?? []), ...patched.slice(0, explainAt), ...(add.add ?? []), ...patched.slice(explainAt)];
      let explanation = l.explanation;
      if (add.recap) explanation = insertAfterHeading(explanation, add.recap);
      if (add.project) explanation = `${explanation.trimEnd()}\n\n${add.project}\n`;
      return { ...l, explanation, exercises };
    }),
  };
}
