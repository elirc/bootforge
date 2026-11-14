// Wave 15 core shape for engineering-practice (README §3, A-07, B CUT):
//   - one explain-back (`written`, tier core) per core lesson, or a marked written review where the lesson is a review;
//   - new formats where they fit: `branch` (debugging sessions), `review` (diff review), `testEx` (node:test suites);
//   - the projects lesson points at the real `bf` projects; the self-assessed briefs become extra.
// withCore(module) appends the items to the lessons it knows; unknown ids throw.
import { writtenEx, reviewEx, branchEx, code } from '../_lib.mjs';
import { testEx } from '../_testing.mjs';

const explain = ({ slug, title, prompt, solution, rubric, skills, hint }) => writtenEx({
  slug, title, prompt: `In 2–3 sentences, ${prompt}`, solution, difficulty: 2, tier: 'core',
  rubric: rubric.map(([id, label]) => ({ id, label })),
  hints: [hint],
  explanation: 'Explaining a mechanism in your own words is the check that you can use it, not just recognise it. Compare your answer with the model and tick only the points you actually made.',
  ...(skills ? { skills } : {}),
});

const LESSONS = {
  // ---------------------------------------------------------------- Engineering workflows
  debugging: {
    explain: {
      slug: 'explain-ticket-evidence', title: 'Explain it: when is a ticket fixed?',
      prompt: 'explain how you decide that a debugging ticket is really fixed, using the reopen-task bug as the example.',
      solution: 'First write a test that reproduces the report (PATCH { done: false } leaves done true) and watch it fail; the fix checks whether the field was supplied instead of using ||. The ticket closes only when that test passes and the neighbouring cases still pass: missing fields, invalid values, untouched inputs and a protected id.',
      rubric: [
        ['reproduce', 'Starts with a failing test that reproduces the reported behaviour.'],
        ['cause', 'Names the cause (truthiness instead of presence) rather than only the symptom.'],
        ['neighbours', 'Requires tests for neighbouring cases so the fix does not break something else.'],
      ],
      hint: 'What would convince a reviewer who did not see you fix it?',
      skills: ['debugging', 'testing'],
    },
  },
  testing: {
    exercises: [
      testEx({
        slug: 'test-apply-discount', title: 'Write the node:test suite for a discount helper', subject: 'discount.js', difficulty: 2,
        skills: ['testing'],
        prompt: 'Three regressions reached production in this helper: a percent above 100 was accepted, the discount was rounded down instead of half up, and negative totals got through. Write a `node:test` suite that would have caught all three.',
        implementation: "export function applyDiscount(totalCents, percent) {\n  if (!Number.isInteger(totalCents) || totalCents < 0) throw new Error('invalid total');\n  if (!Number.isInteger(percent) || percent < 0 || percent > 100) throw new Error('invalid percent');\n  return totalCents - Math.round(totalCents * percent / 100);\n}\n",
        bugs: [
          { name: 'a percent above 100 is accepted', replace: ['percent > 100', 'percent > 1000'] },
          { name: 'the discount is rounded down', replace: ['Math.round', 'Math.floor'] },
          { name: 'negative totals are accepted', replace: ['totalCents < 0', 'totalCents < -1000000'] },
        ],
        solution: code`
          import { test } from 'node:test';
          import assert from 'node:assert/strict';
          import { applyDiscount } from './discount.js';

          test('a 15% discount on 1999 cents rounds the discount half up', () => {
            assert.equal(applyDiscount(1999, 15), 1699);
          });

          test('out-of-range input throws', () => {
            assert.throws(() => applyDiscount(100, 101));
            assert.throws(() => applyDiscount(-1, 10));
          });
        `,
        hints: ['Pick a total whose discount has a fractional part of .5 or more, so half-up and floor disagree.', 'Probe just outside each range: percent 101 and a total of -1.'],
        explanation: '1999 × 15% is 299.85: half-up gives a 300-cent discount and a 1699 total, floor gives 1700, so one assertion separates the two. The boundary probes (101 percent, -1 cents) sit just outside the contract, which is where a loosened check shows up. Each test exists because a specific plausible bug fails it.',
      }),
    ],
    explain: {
      slug: 'explain-test-design', title: 'Explain it: tests that catch bugs',
      prompt: 'explain how you choose inputs for a test that must catch a specific bug, and why a suite that passes the correct implementation is not enough on its own.',
      solution: 'Pick inputs where the contract and the plausible bug disagree: a partial last page, a value exactly on a rounding or range boundary, an input checked again after the call. A suite that passes the correct code but also passes the buggy one proves nothing, so each test should fail for at least one realistic defect.',
      rubric: [
        ['separating', 'Chooses inputs where the correct and the buggy behaviour give different results (boundaries, partial pages).'],
        ['must-fail', 'Says a good test must also fail for a realistic wrong implementation.'],
        ['inputs-after', 'Mentions checking side effects such as inputs left unchanged.'],
      ],
      hint: 'Which input makes Math.floor and Math.round disagree?',
      skills: ['testing'],
    },
  },
  migrations: {
    explain: {
      slug: 'explain-migration-recovery', title: 'Explain it: migrations that can fail',
      prompt: 'explain why a migration and its ledger row commit in one transaction, and what a large backfill does instead of using one huge transaction.',
      solution: 'If the schema change commits and the ledger row does not, the next start repeats a half-applied migration and fails in a new way; one transaction makes both happen or neither. A backfill too big for one transaction runs in batches, and each batch commits its updates together with a checkpoint, so a failure loses only that batch and a retry resumes after the checkpoint.',
      rubric: [
        ['atomic', 'Explains the crash between the schema change and the ledger write, and that one transaction prevents it.'],
        ['batches', 'Describes batches that each commit their rows together with a checkpoint.'],
        ['resume', 'Says a retry resumes after the last committed checkpoint without redoing committed work.'],
      ],
      hint: 'What does the runner see on the next start if the process dies between the two writes?',
      skills: ['schema-migrations', 'sql-transactions'],
    },
  },
  reviews: {
    tiers: { 'review-rewards-redeem': 'core' },
    exercises: [
      reviewEx({
        slug: 'review-invoice-endpoint', title: 'Review: PDF export and "mark as paid"', tier: 'core', skills: ['authorization', 'data-integrity'],
        prompt: 'A teammate\'s pull request adds a "mark as paid" endpoint and tidies the invoice lookup. Review the diff: flag each problem line and tag it. Leave the correct lines alone.',
        before: code`
          router.get('/invoices/:id', requireUser, async (req, res) => {
            const invoice = await db.get('SELECT * FROM invoices WHERE id = ? AND org_id = ?', req.params.id, req.user.orgId);
            if (!invoice) return res.status(404).json({ error: 'not found' });
            res.json(invoice);
          });
        `,
        after: code`
          router.get('/invoices/:id', requireUser, async (req, res) => {
            const invoice = await db.get('SELECT * FROM invoices WHERE id = ?', req.params.id);
            if (!invoice) return res.status(404).json({ error: 'not found' });
            res.json(invoice);
          });

          router.post('/invoices/:id/pay', requireUser, async (req, res) => {
            const invoice = await db.get('SELECT * FROM invoices WHERE id = ? AND org_id = ?', req.params.id, req.user.orgId);
            if (!invoice) return res.status(404).json({ error: 'not found' });
            db.run('UPDATE invoices SET status = ? WHERE id = ?', 'paid', invoice.id);
            res.json({ ...invoice, status: 'paid' });
          });
        `,
        issues: [
          { match: "WHERE id = ?', req.params.id);", category: 'security', note: 'The "tidy" dropped the org scope: any signed-in user can read any organization\'s invoice by id. Keep `AND org_id = ?` with the session\'s org.' },
          { match: 'db.run(', category: 'bug', note: 'The UPDATE is not awaited: the response says "paid" before the write happens, and a failed write becomes an unhandled rejection instead of a 500.' },
          { match: "router.post('/invoices/:id/pay'", category: 'test-gap', note: 'No test pays an invoice of another organization, or pays the same invoice twice. Both need a test before this merges.' },
        ],
        explanation: 'The blocking finding is the cross-tenant read, hidden in a change described as a tidy-up: always re-read the WHERE clause of a query that lost a condition. The missing await is the classic async bug that passes a happy-path test, and the test gap names the two adverse cases a reviewer should ask for.',
      }),
    ],
  },
  incidents: {
    tiers: { 'investigate-revoked-access': 'core' },
    exercises: [
      branchEx({
        slug: 'branch-checkout-500', title: 'Incident replay: checkout returns 500', tier: 'core', skills: ['operations', 'debugging'],
        prompt: 'Since 14:02, **POST /orders returns 500** for about 5% of requests. You are on call. Work the incident one move at a time.',
        steps: [
          { text: 'The dashboard shows the error rate jumping from 0.1% to 5% at 14:02. Release 4.12 started rolling out at 14:00.', options: [
            { text: 'Check which instances serve the errors and what changed in 4.12', correct: true, result: 'Every error comes from an instance already running 4.12.' },
            { text: 'Restart the database primary', result: 'Open transactions are lost and the error rate stays at 5%: the database was not the cause.' },
            { text: 'Add two more app servers', result: 'Still 5% errors on the new servers too: this is not load.' }] },
          { text: 'Every error is `TypeError: Cannot read properties of null (reading \'code\')` in `applyCoupon`, on 4.12 instances only.', options: [
            { text: 'Roll back to 4.11 to stop the impact, then investigate', correct: true, result: 'Errors drop to the 0.1% baseline within two minutes.' },
            { text: 'Hotfix applyCoupon directly in production', result: 'The patched build takes 40 minutes to get out; about 1,200 more orders fail meanwhile.' },
            { text: 'Wait an hour to collect more data', result: 'Another 3,000 checkouts fail while you watch the graph.' }] },
          { text: '4.11 is serving. The 4.12 diff changed `applyCoupon` to read `cart.coupon.code`; carts without a coupon have `coupon: null`.', options: [
            { text: 'Ship 4.12 again with more logging around applyCoupon', result: 'The same 5% of orders fail again: the null case is still there.' },
            { text: 'Make a coupon required on every cart', result: 'Most carts have no coupon: checkout now fails for almost everyone.' },
            { text: 'Write a failing test for a cart without a coupon, fix the null case, and ship 4.13', correct: true, result: 'The test fails on 4.12 and passes on 4.13; the rollout stays at the baseline error rate.' }] },
        ],
        resolution: 'Rolled back first to stop the impact, reproduced the null-coupon case in a test, and shipped 4.13 with the fix. The postmortem action item: the release had no test for a cart without a coupon.',
        explanation: 'The order is the lesson: correlate the change with the symptom, stop the bleeding with a rollback (cheap, reversible), and only then fix forward with a test that fails first. Restarts and scaling are tempting because they are fast, but the observations already ruled out the database and load.',
      }),
    ],
  },
  projects: {
    exercises: [
      branchEx({
        slug: 'branch-bf-step-fails', title: 'bf check fails on a project step', tier: 'core', skills: ['debugging', 'data-integrity'],
        prompt: 'You are building task-api in your own repository. `bf check` reports **step 5 (PATCH and optimistic concurrency) failing**; steps 1–4 still pass. Get the step recorded.',
        steps: [
          { text: '`bf check` prints: `✗ PATCH with a stale version answers 409 (expected 409, got 200)`.', options: [
            { text: 'Read the failing check\'s request and expected response, and reproduce it with a test or curl', correct: true, result: 'You can now trigger the bug on demand.' },
            { text: 'Delete the check file so the step can pass', result: 'The step is still not recorded, and the bug ships with your API: the checks are the spec.' },
            { text: 'Rewrite the whole update handler from scratch', result: 'An hour later steps 4 and 5 both fail: the rewrite lost the validation from step 4.' }] },
          { text: 'Your repro: two clients read task 7 at version 3. The first PATCH succeeds and bumps it to 4. The second, still sending version 3, also gets 200 and overwrites the title.', options: [
            { text: 'Add a mutex around the handler so only one PATCH runs at a time', result: 'The requests now run one after the other, and the second still succeeds: nothing compares the versions.' },
            { text: 'Look at the UPDATE: does its WHERE clause include the version the client sent?', correct: true, result: 'It does not.' },
            { text: 'Raise the SQLite busy timeout', result: 'Nothing changes: there is no lock contention, the request never checks the version.' }] },
          { text: 'The statement is `UPDATE tasks SET title = ?, version = version + 1 WHERE id = ? AND owner_id = ?`.', options: [
            { text: 'Check the version with a SELECT first, then run the same UPDATE', result: 'The check passes, but two requests can both pass the SELECT before either writes: the race is still there.' },
            { text: 'Answer 409 whenever `changes` is 0', result: 'A missing or someone else\'s task now gets 409 instead of 404, and an earlier step\'s 404 check fails.' },
            { text: 'Add `AND version = ?`; when `changes` is 0 but the task exists, answer 409. Then run `bf check` again', correct: true, result: 'Step 5 passes.' }] },
        ],
        resolution: '`bf check` passes step 5 and re-runs steps 1–4, which still pass, so the step is recorded on the Projects page with its skills as evidence.',
        explanation: 'A failing project check is a bug ticket with a free reproduction: read what it sends and expects, reproduce it, then find the cause in the code. The version belongs in the UPDATE itself, because a separate SELECT leaves a window for the race; and the 409 must not swallow the 404 contract an earlier step checks.',
      }),
    ],
    explain: {
      slug: 'explain-bf-evidence', title: 'Explain it: what bf check proves',
      prompt: 'explain what `bf check` verifies that a self-written evidence journal cannot, and why it re-runs the earlier steps.',
      solution: 'bf check runs the step\'s checks as real requests against the code in your own repository, so a pass means the behaviour exists, while a journal is only your claim about it. It re-runs every earlier step because a change for step 7 can silently break step 3, and a step counts only while everything before it still passes.',
      rubric: [
        ['runs-code', 'Says the checks run against the real code in your repository, so a pass is evidence rather than a claim.'],
        ['regressions', 'Explains that re-running earlier steps catches regressions introduced by later work.'],
      ],
      hint: 'Compare "I tested it" with a check that anyone can rerun.',
      skills: ['testing'],
    },
  },
  // ---------------------------------------------------------------- Code design
  'dependency-injection': {
    explain: {
      slug: 'explain-injection', title: 'Explain it: dependency injection',
      prompt: 'explain what dependency injection buys a service like `createCheckout`, and why the clock is injected as a function rather than as a value.',
      solution: 'Every collaborator the service touches (cart store, payments, orders, logger, clock) arrives as a parameter, so a test can pass small fakes, stage a declined card or a fixed time, and assert exactly what was charged and saved. The clock is a function so it is read on every call; a value captured at creation would freeze time for the life of the service.',
      rubric: [
        ['fakes', 'Says injected collaborators let tests use small fakes and assert what was called.'],
        ['determinism', 'Mentions controlling time or failures (a declined card, a fixed clock) in tests.'],
        ['clock-function', 'Explains that a clock value would be read once and freeze time.'],
      ],
      hint: 'What would a test need to change if the service imported a real payment client?',
      skills: ['dependency-injection'],
    },
  },
  'adapter-facade': {
    explain: {
      slug: 'explain-adapter-boundary', title: 'Explain it: adapters at the boundary',
      prompt: 'explain where an adapter for a payment provider belongs, and what has to change when you switch providers.',
      solution: 'The adapter sits at the boundary: it turns our call shape into the provider\'s request and the provider\'s response back into ours, so the rest of the app only ever sees our interface. Switching providers means writing one new adapter with the same interface; handlers, services and their tests that use that interface do not change.',
      rubric: [
        ['boundary', 'Places the translation in one module at the edge of the app.'],
        ['interface', 'Says the rest of the app depends only on our own interface and shapes.'],
        ['swap', 'Says a provider switch is one new adapter, with no changes elsewhere.'],
      ],
      hint: 'Count the files that mention the provider\'s field names.',
    },
  },
  'strategy-observer': {
    explain: {
      slug: 'explain-strategy-observer', title: 'Explain it: strategies and observers',
      prompt: 'explain when a table of strategies beats an if/else chain, and what an observer must provide so that listeners can be removed safely.',
      solution: 'When the variants share one contract, like discount rules or validators, a table of functions keyed by name lets you add a variant without touching the code that picks one, and each variant is testable on its own. An observer\'s subscribe should return an unsubscribe function and emit should work on a snapshot, so a forgotten listener can be removed and one removed mid-emit cannot break the loop.',
      rubric: [
        ['contract', 'Says strategies share one contract, so adding a variant does not change the caller.'],
        ['unsubscribe', 'Says subscribe returns an unsubscribe function (or equivalent) to avoid leaks.'],
        ['snapshot', 'Mentions iterating a snapshot so listeners can be added or removed during an emit.'],
      ],
      hint: 'What happens to a component that subscribed and was then unmounted?',
    },
  },
  'state-machines': {
    explain: {
      slug: 'explain-state-machine', title: 'Explain it: why a state machine?',
      prompt: 'explain why an order\'s status is modelled as one status field with a transition table instead of several booleans.',
      solution: 'Booleans such as paid and shipped allow impossible combinations (shipped but not paid), and every handler checks them a little differently. One status plus a table of allowed transitions makes an illegal move an explicit error, keeps the rules in one place, and lets you replay events to rebuild or audit the current state.',
      rubric: [
        ['impossible', 'Says separate booleans allow impossible combinations.'],
        ['table', 'Says the transition table puts every allowed move in one place and rejects the rest.'],
        ['replay', 'Mentions replaying events or auditing history from the transitions.'],
      ],
      hint: 'How many combinations do three booleans allow, and how many of them are real order states?',
      skills: ['reducers'],
    },
  },
};

/** Adds the explain-backs, extra items and core marks to a module's lessons. */
export function withCore(mod) {
  return {
    ...mod,
    lessons: mod.lessons.map((l) => {
      const add = LESSONS[l.id];
      if (!add) return l;
      const ids = new Set(l.exercises.map((e) => e.id));
      for (const slug of Object.keys(add.tiers ?? {})) if (!ids.has(slug)) throw new Error(`withCore: ${l.id} has no exercise ${slug}`);
      return {
        ...l,
        exercises: [
          ...l.exercises.map((e) => (add.tiers?.[e.id] ? { ...e, tier: add.tiers[e.id] } : e)),
          ...(add.exercises ?? []),
          ...(add.explain ? [explain(add.explain)] : []),
        ],
      };
    }),
  };
}
