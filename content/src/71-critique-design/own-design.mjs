import { lesson, quiz, stepsEx, writtenEx } from '../_lib.mjs';

// Critique this design, lesson 3 of module 1 (wave 15, c17b; rv-reinforce-b 3.8): the review lens applied to the
// learner's own inventory-api DESIGN.md (project step 12). Graded by the learner against the review checklist.

export default lesson('own-design', 'Review your own design', `
## The hardest design to review is yours

You know why every choice was made, so the gaps are invisible: the missing backup feels obvious, the unbounded import "never happens", the alert you did not write "would be easy to add". Reviewing your own design means reading it as a stranger would: only what is written counts.

Use the same checklist as for anyone else's design, and **start from the scale your Context section states**. Many "flaws" are fine at tens of writes per minute; say so, and say at what load they stop being fine.

1. **Single points of failure**: one process, one file, one worker. What happens when it dies, and what is the restore plan?
2. **Unbounded things**: request bodies, CSV imports, list sizes, queues and retry loops, tables that only grow (sent outbox rows, webhook inboxes).
3. **Failure handling**: a crash in the middle of each multi-step operation; a dependency that is slow, down or answers twice.
4. **Data ownership**: who writes each table, and what keeps derived numbers consistent.
5. **Operability**: what you would page on, and what you would look at first.

### Worked example: one finding, written well

A design says "the outbox worker retries transient failures and dead-letters a row after 8 attempts". A useful finding:

\`\`\`text
Risk: dead-lettered alerts are silent.
Evidence: "dead-letters a row after 8 attempts"; no alert is mentioned.
Impact: at a few alerts a day, a supplier outage of a weekend means the buyer never hears about low stock.
Fix: alert when any row is dead or the oldest pending row is older than 30 minutes; add a replay endpoint.
Label: non-blocking (cheap, but before launch).
\`\`\`

Line by line: the risk names the failure, the evidence quotes the document (not your memory of it), the impact uses the stated load, the fix is the cheapest change that removes the risk, and the label tells the author whether it blocks.

### Common mistakes

- Reviewing what you meant to write instead of what the document says.
- Listing every possible improvement with no ranking: two blocking findings get lost among ten nits.
- Judging against a scale the document never claims ("this will not survive a million users").
- Skipping the parts you are proud of; that is where your blind spots are.
`, [
  quiz({
    slug: 'quiz-scale-first', title: 'Before calling it a flaw',
    prompt: 'A design doc runs the product catalog on one Postgres instance with no cache. What do you ask before calling that a flaw?',
    options: ['The expected reads per second, data size and latency target', 'Which ORM the team uses for queries', 'Whether the team has run Postgres in production before at this company', 'How many engineers work on the catalog and how often they deploy it'],
    answer: 0,
    hints: ['Is one instance wrong at 20 reads a second?'],
    explanation: 'Scale decides whether a single instance without a cache is fine or a problem. Separate "wrong now" from "wrong at 10×", and say at what load the design must change.',
    skills: ['design-review'],
  }),
  quiz({
    slug: 'quiz-label-finding', title: 'Blocking or not?',
    prompt: 'Your own design keeps every sent outbox row forever. At tens of alerts a day, how do you label the finding?',
    options: ['Non-blocking: add a cleanup of sent rows older than a few weeks', 'Blocking: an unbounded table always stops the launch, whatever the load', 'Not a finding: storage is cheap', 'Blocking until the outbox moves to Kafka with a retention policy'],
    answer: 0,
    hints: ['How many rows a year is that?'],
    explanation: 'A few thousand rows a year is no risk at launch, so the finding is real but non-blocking, with the cheap fix attached. The same table at 500 inserts a second would be a blocking finding.',
    skills: ['design-review'],
  }),
  stepsEx({
    slug: 'worked-review-notes-doc', title: 'Reviewing a short design doc',
    prompt: 'A one-page doc for a team notes API says: "One Express process and one SQLite file. About 200 users, a few writes a minute. Attachments up to any size are stored in the database. Search runs `LIKE \'%term%\'` over all notes. Backups: none yet." Predict each step of the review.',
    steps: [
      { text: 'Start from the stated scale: 200 users and a few writes a minute. One process and one SQLite file are fine for that load.',
        question: 'Which finding is blocking at this scale?', options: ['There are no backups, so a lost disk loses every note', 'One process cannot serve 200 users, so a second instance is needed now', 'SQLite should be replaced with a cluster'], answer: 0 },
      { text: 'No backups is blocking whatever the scale: one disk failure loses everything. The fix is a scheduled backup copied off the machine, plus one timed restore.',
        question: 'What about attachments of any size in the database?', options: ['Non-blocking now, but cap the size: one 2 GB upload fills memory and the file', 'Blocking: every attachment must move to object storage before anything else ships', 'Fine, SQLite handles large blobs'], answer: 0 },
      { text: 'Unbounded uploads are a cheap fix (a size limit) and a real risk; moving to object storage can wait until attachments grow.',
        question: 'And search with LIKE over all notes?', options: ['Fine at 200 users; note the load at which it needs a full-text index', 'Blocking: LIKE is always too slow', 'Replace it with a search cluster now'], answer: 0 },
      { text: 'A full scan of a few thousand notes takes milliseconds. Name the threshold (for example 100,000 notes or a 200 ms p95) and the fix (SQLite FTS5) so the author knows when to act. The review ends with one blocking finding, two non-blocking ones, and the order to fix them.' },
    ],
    hints: ['Judge each finding at 200 users first.'],
    explanation: 'Scale turns a long list of possible concerns into a short, ranked one: one finding blocks at any scale, the others are cheap now or matter only later. That ranking is what makes a review useful to the author.',
    skills: ['design-review'],
  }),
  writtenEx({
    slug: 'review-own-design', title: 'Review your own DESIGN.md', tier: 'core', difficulty: 2, format: 'project',
    prompt: 'Open the `DESIGN.md` you wrote in the [inventory-api project](/projects/inventory-api) (step 12, "A one-page design doc"). If you have not written it yet, do that step first.\n\n' +
      'Review it as a senior colleague would, using this lesson\'s checklist: single points of failure, unbounded things, failure handling, data ownership and operability. Start from the load your Context section states. Write **3 to 6 findings**, each with the risk, the evidence (quote the line, or say what is missing), the impact at your stated load, the cheapest fix, and a label: blocking or non-blocking. End with what you would change first.\n\n' +
      'The app cannot read your repository or check your document: paste the lines you quote into your answer, grade yourself honestly against the checklist, and leave a criterion unchecked when your review does not show it.',
    starter: 'Load from my Context section:\n\nFindings (risk / evidence / impact / fix / blocking?):\n1.\n2.\n3.\n\nWhat I would change first:\n',
    solution: 'A model review of the reference DESIGN.md (yours will differ):\n\n' +
      'Load: "tens of writes per minute", one Node process and one SQLite file.\n\n' +
      '1. Risk: the SQLite file is the only copy. Evidence: no backup or restore is mentioned. Impact: a lost disk loses the ledger, which is the only record of stock. Fix: a nightly backup (`VACUUM INTO`) copied off the machine plus one timed restore. Blocking.\n' +
      '2. Risk: one process is a single point of failure. Evidence: "One Node process ... serve all of them". Impact: at this load a restart costs seconds and the outbox resumes from its leases, so the risk is low. Fix: run it under a supervisor that restarts it, and note that a second instance would need Postgres (SQLite has one writer). Non-blocking.\n' +
      '3. Risk: tables that only grow. Evidence: sent outbox rows, webhook inbox rows and idempotency keys are never removed. Impact: a few thousand rows a year, harmless now. Fix: a cleanup of sent and processed rows older than 30 days. Non-blocking.\n' +
      '4. Risk: the CSV import has no size limit. Evidence: the import section names per-row errors but no cap. Impact: one huge file can hold the single write lock for minutes and block checkout reservations. Fix: cap rows per request and import in batches. Non-blocking, before launch.\n' +
      '5. Risk: failures are visible only if someone looks. Evidence: `GET /jobs/stats` shows the oldest pending age, but nothing alerts on it. Fix: alert when the oldest pending alert is older than 30 minutes or any row is dead. Non-blocking.\n\n' +
      'First: the backup (finding 1), because it is the only finding that can lose data.',
    rubric: [
      { id: 'scale', label: 'States the load from the Context section and judges each finding against it ("fine at this load", "matters at 10×").' },
      { id: 'spof-recovery', label: 'Covers single points of failure and recovery: the one process and the one file, with a backup and restore plan.' },
      { id: 'unbounded', label: 'Names at least one unbounded thing (import size, growing tables, retries, list sizes) with a cap or cleanup.' },
      { id: 'failure-ownership', label: 'Covers failure handling or data ownership in a multi-step operation (outbox worker, webhooks, transfers, the ledger).' },
      { id: 'operability', label: 'Names what would be alerted on (oldest pending age, dead rows, errors), not only what is logged.' },
      { id: 'finding-shape', label: 'Each finding has evidence quoted from the document, a concrete fix and a blocking or non-blocking label, ranked by impact.' },
    ],
    hints: ['Read only what the document says; list what it does not say as well.', 'Which finding could lose data?'],
    explanation: 'Applying the checklist to your own work is the transfer step: it is the same review you give a colleague, and the one an interviewer asks for when they say "what would you change about this design?". Self-review is not proof that the document is good; it is practice in finding what a stranger would.',
    skills: ['design-review', 'technical-writing'],
  }),
]);
