import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, casesFrom } from './_ae.mjs';

const M = 'live-data';

// ---------- solutions (also the build-time references) ----------

const DUAL = code`
  export function dualWriteDivergence(ops, failures) {
    const a = {};
    const b = {};
    const late = [];
    for (const op of ops) {
      const f = failures[op.id];
      if (f === 'a-fail') continue;
      a[op.key] = op.value;
      if (f === 'b-fail') continue;
      if (f === 'b-late') late.push(op);
      else b[op.key] = op.value;
    }
    for (const op of late) b[op.key] = op.value;
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
    return { a, b, diverged: keys.filter((k) => a[k] !== b[k]) };
  }
`;

const CATCH_UP = code`
  export function catchUpEta(lagEvents, applyPerSec, writesPerSec) {
    if (lagEvents === 0) return 0;
    if (applyPerSec <= writesPerSec) return null;
    return Math.ceil(lagEvents / (applyPerSec - writesPerSec));
  }
`;

// The course 57 helper, given to learners (57 M5 owns it; it is not re-drilled here).
const APPLY_HELPER = code`
  function applyToIndex(index, change) {
    const seen = index.lsn[change.key] ?? 0;
    if (change.lsn <= seen) return false;
    index.lsn[change.key] = change.lsn;
    if (change.op === 'delete') delete index.rows[change.key];
    else index.rows[change.key] = change.row;
    return true;
  }
`;

const OPS = [
  { id: 1, key: 'u1', value: 'a@x.io' },
  { id: 2, key: 'u2', value: 'b@x.io' },
  { id: 3, key: 'u1', value: 'a@new.io' },
  { id: 4, key: 'u3', value: 'c@x.io' },
  { id: 5, key: 'u1', value: 'a@final.io' },
];

// ---------- Lesson 1: moving live data between stores ----------

const crossStoreMove = lesson('cross-store-move', 'Moving live data between stores', `
## Change the engine while the plane flies

**What you already know.** Course 29 showed why writing to a database and a queue separately (a dual write) loses events, and course 31 ran expand-contract inside one database. Course 57 (Distributed Data & Workflows, M5) owns the change-data-capture mechanics: row-image change events with LSNs, the LSN-guarded \`applyToIndex\`, \`snapshotThenCatchUp\`, and \`bucketChecksums\`/\`diffBuckets\` for verification. This lesson uses those as **given helpers** and focuses on the move around them: why dual writes diverge, when catch-up finishes, how cutover works, and how you keep a way back.

> **How this comes up in the interview**
> - "How would you migrate users from the old database to the new one with no downtime?"
> - "What if the new store has a bug a week after cutover?"
> - "Why not just write to both databases?"

The usual plan:

1. **Snapshot plus catch-up.** Copy a consistent snapshot, remember its log position, then replay the change log from that position (57's \`snapshotThenCatchUp\`). Applying by LSN makes replays and duplicates harmless.
2. **Wait for the lag to close.** Catch-up only finishes if the apply rate beats the write rate; the time to close is \`lag / (apply - writes)\`.
3. **Verify.** Compare bucket checksums between the stores (57's \`bucketChecksums\`), deep-compare the mismatched buckets, and shadow some reads.
4. **Cut over.** Switch reads and writes to the new store, often behind a brief write pause measured in seconds.
5. **Reverse replication.** Immediately start replicating new-store changes back to the old store, so rolling back means flipping a switch, not losing a week of writes. Changes that the forward stream copied into the new store must **not** be sent back, or they echo forever.

Why not dual writes from the application? Each write can succeed on one store and fail on the other, and two concurrent writers can land in different orders on each store. Nothing reconciles them.

In the drills, the stores are plain objects and the change streams are arrays of change records with LSNs. A real pipeline tails the database's write-ahead log; batching, network delays and failure detection are simplified away here.

### Worked example: reverse sync without echoes

\`\`\`js
for (const change of newChanges) {
  if (change.origin === 'forward') { skippedEcho++; continue; }   // came from legacy already
  if (applyToIndex(legacy, change)) applied++;                     // 57's LSN-guarded apply
  else skippedStale++;                                              // older than what legacy has
}
\`\`\`

Line by line: a change whose origin is the forward stream was copied **from** legacy, so sending it back would loop. Every other change is applied through the given helper, which ignores anything at or below the LSN it already stored for that key, so retries and duplicates count as stale instead of overwriting newer data.

### Common mistakes

- Cutting over while catch-up is still behind ("it will catch up") when writes outpace the apply rate.
- Verifying with row counts only; counts match while values differ.
- Turning off the old store at cutover, which turns every post-cutover bug into data loss.
- Replicating in both directions without origin tags, so every change bounces back and forth.
`, [
  quiz({
    slug: 'quiz-dual-write-diverge',
    prompt: 'The application writes each user update to the old store, then to the new store. Why does this dual write drift apart over time?',
    options: [
      'A write can succeed on one store and fail on the other, and concurrent writes can land in different orders',
      'The new store compresses and encodes data differently, so the same record serializes to different bytes on disk',
      'Dual writes are always slower than CDC',
      'The old store rejects writes while the new store exists',
    ],
    answer: 0,
    hints: ['Think about a crash between the two writes, and two writers racing.'],
    explanation: 'There is no transaction spanning both stores. A crash or error between the two writes leaves one store behind, and two concurrent updates can be applied in opposite orders. Log-based CDC avoids both because the new store replays the old store\'s committed order.',
    skills: ['legacy-migration', 'consistency'],
  }),
  flashcard({
    slug: 'card-reverse-replication',
    front: 'Why start reverse replication at cutover, and what must it skip?',
    back: 'So the old store keeps receiving new writes and a rollback loses nothing during the rollback window. It must skip changes that originally came from the old store through the forward stream, or they echo back and forth.',
    explanation: 'Reverse replication is what turns "we can roll back" from a hope into a property of the system.',
  }),
  stepsEx({
    slug: 'worked-move-users',
    title: 'Moving the users table to a new store',
    prompt: 'Interviewer: "Move the users table from the old Postgres to a new database with no downtime." You may use course 57\'s helpers: `snapshotThenCatchUp`, `applyToIndex`, `bucketChecksums`.',
    steps: [
      { text: 'Take a consistent snapshot of users and record the log position (LSN 9,000). Load the snapshot into the new store, then start applying changes from LSN 9,000 with `applyToIndex`, which ignores changes at or below what it has already applied.',
        question: 'The lag is 600,000 changes, the apply rate is 3,000/s and users write 1,000/s. When does catch-up finish?', options: ['About 300 seconds', 'About 200 seconds', 'Never'], answer: 0 },
      { text: 'The lag closes at 3,000 - 1,000 = 2,000 changes per second: 600,000 / 2,000 = 300 s. If writes had been 3,000/s or more, it would never finish, and you would need a faster applier before going further.',
        question: 'Catch-up is done. How do you check the copy before cutting over?', options: ['Compare bucket checksums, then deep-compare only the mismatched buckets', 'Compare row counts', 'Trust the replication stream'], answer: 0 },
      { text: 'Bucket checksums (`bucketChecksums`, 57) find the few buckets that differ; you deep-compare those rows and shadow a sample of reads. Then cut over: pause writes for a few seconds, wait for lag zero, flip reads and writes to the new store.',
        question: 'What must start the moment writes go to the new store?', options: ['Reverse replication from new to old, skipping echoed changes', 'Dropping the old table', 'A full backup of the new store, taken just before the read switch'], answer: 0 },
      { text: 'Reverse replication keeps the old store current, so rollback is a flip, not a data-loss event. It skips changes that originated from the forward stream. The rollback window stays open until reverse sync stops or something irreversible happens, and you decommission the old store only after that window, deliberately.' },
    ],
    hints: ['Snapshot, catch up, verify, cut over, keep a way back.'],
    explanation: 'The interesting parts of a live move are not the copy itself (the CDC helpers do that) but the arithmetic of catch-up, verification that catches value differences, and a rollback path that does not lose writes made after cutover.',
    skills: ['legacy-migration', 'change-data-capture'],
  }),
  fnEx({
    slug: 'dual-write-divergence',
    title: 'Watch a dual write diverge',
    prompt:
      'Export `dualWriteDivergence(ops, failures)`. The application applies each op `{ id, key, value }` in order, writing store A then store B. `failures` maps an op id to a failure:\n\n' +
      '- `\'a-fail\'`: the A write fails, so the op writes nothing\n' +
      '- `\'b-fail\'`: A is written, B never is\n' +
      '- `\'b-late\'`: A is written now; the B write is delayed until after every other op (late B writes apply in op order)\n\n' +
      'Return `{ a, b, diverged }`: the final key-to-value objects and the sorted keys whose values differ between them (a key missing on one side differs).',
    fn: 'dualWriteDivergence',
    cases: casesFrom(DUAL, 'dualWriteDivergence', [
      [OPS, {}],
      [OPS, { 2: 'b-fail' }],
      [OPS, { 3: 'b-late' }],
      [OPS, { 5: 'b-late', 4: 'a-fail' }],
      [OPS, { 1: 'b-late', 3: 'b-late' }],
    ]),
    starter: S('dualWriteDivergence(ops, failures)'),
    solution: DUAL,
    hints: ['Collect the late ops in a list and apply them to B after the loop.', 'Compare over the union of keys from both stores.'],
    explanation: 'A failed second write leaves u2 only in A. A delayed write is worse: u1 ends as `a@new.io` in B because the late write landed after the final update, so B silently holds an older value. Nothing in the dual-write path notices either problem, which is why live moves use log-based replication plus verification.',
    skills: ['legacy-migration', 'consistency'],
  }),
  fnEx({
    slug: 'catch-up-eta',
    title: 'When does catch-up finish?',
    prompt: 'Export `catchUpEta(lagEvents, applyPerSec, writesPerSec)`: the seconds until a change-log applier that is `lagEvents` behind catches up, while new writes keep arriving. Return 0 when there is no lag, `null` when the applier is not faster than the writes (it never catches up), otherwise `Math.ceil(lagEvents / (applyPerSec - writesPerSec))`.',
    fn: 'catchUpEta',
    cases: casesFrom(CATCH_UP, 'catchUpEta', [[600000, 3000, 1000], [600000, 3000, 2900], [50000, 1000, 1000], [0, 10, 50], [1, 2, 1], [1000, 1500, 200]]),
    starter: S('catchUpEta(lagEvents, applyPerSec, writesPerSec)'),
    solution: CATCH_UP,
    hints: ['The lag shrinks by the difference between the two rates each second.'],
    explanation: 'With 600,000 changes of lag, a 3,000/s applier closes the gap in 300 s against 1,000/s of writes, but in 6,000 s against 2,900/s: the margin, not the apply rate, decides. At equal rates it never finishes, so you speed up the applier or wait for a quieter hour before cutover.',
    skills: ['legacy-migration', 'capacity-estimation'],
  }),
  codeEx({
    slug: 'reverse-sync',
    title: 'Reverse replication without echoes',
    prompt:
      'Export `reverseSync(newChanges, legacy, applyToIndex)`. After cutover, changes made in the new store are replicated back to the legacy store so a rollback loses nothing. The tests pass course 57\'s helper as `applyToIndex(index, change)`: it applies an upsert or delete to `index = { rows, lsn }` only when `change.lsn` is greater than the LSN stored for that key, and returns whether it applied:\n\n' +
      '```js\n' + APPLY_HELPER + '\n```\n\n' +
      'Each change is `{ key, op, row, lsn, origin }`. Skip changes whose `origin` is `\'forward\'` (they were copied from legacy and would echo). Apply the rest in order with the helper, mutating `legacy` in place. Return `{ applied, skippedEcho, skippedStale }`.',
    starter: S('reverseSync(newChanges, legacy, applyToIndex)'),
    solution: code`
      export function reverseSync(newChanges, legacy, applyToIndex) {
        let applied = 0, skippedEcho = 0, skippedStale = 0;
        for (const change of newChanges) {
          if (change.origin === 'forward') { skippedEcho++; continue; }
          if (applyToIndex(legacy, change)) applied++;
          else skippedStale++;
        }
        return { applied, skippedEcho, skippedStale };
      }
    `,
    tests: [
      t('applies app writes, skips echoes and stale duplicates', `${has('reverseSync')}
        ${APPLY_HELPER}
        const legacy = { rows: { u1: { email: 'a@x.io' } }, lsn: { u1: 3 } };
        const changes = [
          { key: 'u1', op: 'upsert', row: { email: 'a@x.io' }, lsn: 3, origin: 'forward' },
          { key: 'u2', op: 'upsert', row: { email: 'b@new.io' }, lsn: 5, origin: 'app' },
          { key: 'u1', op: 'upsert', row: { email: 'a@new.io' }, lsn: 6, origin: 'app' },
          { key: 'u2', op: 'upsert', row: { email: 'b@new.io' }, lsn: 5, origin: 'app' },
          { key: 'u1', op: 'upsert', row: { email: 'old' }, lsn: 2, origin: 'app' },
        ];
        assert.deepStrictEqual(mod.reverseSync(changes, legacy, applyToIndex), { applied: 2, skippedEcho: 1, skippedStale: 2 });
        assert.deepStrictEqual(legacy.rows, { u1: { email: 'a@new.io' }, u2: { email: 'b@new.io' } });
        assert.deepStrictEqual(legacy.lsn, { u1: 6, u2: 5 });`),
      t('deletes flow back too', `${has('reverseSync')}
        ${APPLY_HELPER}
        const legacy = { rows: { u9: { email: 'z@x.io' } }, lsn: {} };
        const r = mod.reverseSync([{ key: 'u9', op: 'delete', lsn: 1, origin: 'app' }, { key: 'u8', op: 'upsert', row: { email: 'y' }, lsn: 1, origin: 'forward' }], legacy, applyToIndex);
        assert.deepStrictEqual(r, { applied: 1, skippedEcho: 1, skippedStale: 0 });
        assert.deepStrictEqual(legacy.rows, {});`),
      t('uses the helper it is given', `${has('reverseSync')}
        const seen = [];
        const fake = (index, change) => { seen.push(change.lsn); return change.lsn % 2 === 0; };
        assert.deepStrictEqual(mod.reverseSync([{ key: 'a', lsn: 1, origin: 'app' }, { key: 'a', lsn: 2, origin: 'app' }, { key: 'b', lsn: 3, origin: 'forward' }], {}, fake), { applied: 1, skippedEcho: 1, skippedStale: 1 });
        assert.deepStrictEqual(seen, [1, 2]);`),
    ],
    hints: ['Check `origin` before calling the helper.', 'The helper\'s boolean result tells you whether the change was applied or stale.'],
    explanation: 'Two separate safety properties combine here: origin tags stop the echo loop, and the LSN guard (57\'s part) makes the reverse stream idempotent, so a retried batch or an out-of-order old change cannot overwrite newer data. Together they keep the old store a faithful, current fallback during the rollback window.',
    skills: ['change-data-capture', 'legacy-migration'],
    reviewOf: ref(M, 'cross-store-move', 'rollback-window'),
  }),
  codeEx({
    slug: 'rollback-window',
    title: 'Challenge: when can we still roll back?',
    difficulty: 3,
    prompt:
      'Export `rollbackWindow(events, policy)`. `events` is `[{ at, type }]` (minutes) with types `\'reverse-sync-start\'`, `\'reverse-sync-stop\'`, `\'cutover\'`, `\'irreversible\'` (for example a new-only feature the old schema cannot hold) and `\'decommission\'`. Sort events by `at` (stable for ties). `policy` is `{ minWindowMin, checkAt }`.\n\n' +
      '1. The first `cutover` event opens the window (`opensAt`); with no cutover, throw `Error(\'no cutover\')`.\n' +
      '2. If any `irreversible` event is at or before the cutover time, the window is closed at once: `closesAt = opensAt`, reason `\'irreversible before cutover\'`.\n' +
      '3. Otherwise, reverse sync is running at cutover when the last start or stop event at or before the cutover time is a start. If it is not running: `closesAt = opensAt`, reason `\'no reverse sync at cutover\'`.\n' +
      '4. Otherwise the window closes at the first event strictly after the cutover that is a `reverse-sync-stop` (reason `\'reverse sync stopped\'`), `irreversible` (reason `\'irreversible change\'`) or `decommission` (reason `\'legacy decommissioned\'`). If none, `closesAt` is `null` and the reason is `\'open\'`.\n\n' +
      'Return `{ opensAt, closesAt, minutes, reason, meetsPolicy, rollbackOk }`: `minutes = closesAt - opensAt` (or `null` when open); `meetsPolicy` is true when minutes is null or at least `minWindowMin`; `rollbackOk` has one boolean per `checkAt` time, true when `opensAt <= time` and (`closesAt` is null or `time < closesAt`).',
    starter: S('rollbackWindow(events, policy)'),
    solution: code`
      export function rollbackWindow(events, policy) {
        const sorted = events.map((e, i) => ({ ...e, i })).sort((a, b) => a.at - b.at || a.i - b.i);
        const cut = sorted.find((e) => e.type === 'cutover');
        if (!cut) throw new Error('no cutover');
        const opensAt = cut.at;
        let closesAt;
        let reason;
        const syncEvents = sorted.filter((e) => e.at <= opensAt && (e.type === 'reverse-sync-start' || e.type === 'reverse-sync-stop'));
        const running = syncEvents.length > 0 && syncEvents[syncEvents.length - 1].type === 'reverse-sync-start';
        if (sorted.some((e) => e.type === 'irreversible' && e.at <= opensAt)) {
          closesAt = opensAt;
          reason = 'irreversible before cutover';
        } else if (!running) {
          closesAt = opensAt;
          reason = 'no reverse sync at cutover';
        } else {
          const reasons = { 'reverse-sync-stop': 'reverse sync stopped', irreversible: 'irreversible change', decommission: 'legacy decommissioned' };
          const close = sorted.find((e) => e.at > opensAt && reasons[e.type]);
          closesAt = close ? close.at : null;
          reason = close ? reasons[close.type] : 'open';
        }
        const minutes = closesAt === null ? null : closesAt - opensAt;
        return {
          opensAt,
          closesAt,
          minutes,
          reason,
          meetsPolicy: minutes === null || minutes >= policy.minWindowMin,
          rollbackOk: policy.checkAt.map((x) => opensAt <= x && (closesAt === null || x < closesAt)),
        };
      }
    `,
    tests: [
      t('decommission closes the window too early', `${has('rollbackWindow')}
        const events = [
          { at: 0, type: 'reverse-sync-start' },
          { at: 60, type: 'cutover' },
          { at: 4380, type: 'decommission' },
          { at: 9000, type: 'reverse-sync-stop' },
        ];
        assert.deepStrictEqual(mod.rollbackWindow(events, { minWindowMin: 10080, checkAt: [30, 60, 4379, 4380] }), {
          opensAt: 60, closesAt: 4380, minutes: 4320, reason: 'legacy decommissioned', meetsPolicy: false, rollbackOk: [false, true, true, false] });`),
      t('events out of order, a window that stays open', `${has('rollbackWindow')}
        const events = [
          { at: 500, type: 'cutover' },
          { at: 100, type: 'reverse-sync-stop' },
          { at: 50, type: 'reverse-sync-start' },
          { at: 400, type: 'reverse-sync-start' },
        ];
        assert.deepStrictEqual(mod.rollbackWindow(events, { minWindowMin: 1000, checkAt: [450, 500, 100000] }), {
          opensAt: 500, closesAt: null, minutes: null, reason: 'open', meetsPolicy: true, rollbackOk: [false, true, true] });`),
      t('no reverse sync, or an irreversible step first', `${has('rollbackWindow')}
        assert.deepStrictEqual(mod.rollbackWindow([{ at: 10, type: 'cutover' }, { at: 20, type: 'reverse-sync-start' }], { minWindowMin: 60, checkAt: [10] }), {
          opensAt: 10, closesAt: 10, minutes: 0, reason: 'no reverse sync at cutover', meetsPolicy: false, rollbackOk: [false] });
        assert.deepStrictEqual(mod.rollbackWindow([{ at: 0, type: 'reverse-sync-start' }, { at: 5, type: 'irreversible' }, { at: 10, type: 'cutover' }], { minWindowMin: 0, checkAt: [] }), {
          opensAt: 10, closesAt: 10, minutes: 0, reason: 'irreversible before cutover', meetsPolicy: true, rollbackOk: [] });
        assert.throws(() => mod.rollbackWindow([{ at: 1, type: 'reverse-sync-start' }], { minWindowMin: 0, checkAt: [] }), /no cutover/);`),
      t('the first closing event wins, ties keep input order', `${has('rollbackWindow')}
        const events = [
          { at: 0, type: 'reverse-sync-start' },
          { at: 100, type: 'cutover' },
          { at: 2000, type: 'irreversible' },
          { at: 2000, type: 'reverse-sync-stop' },
          { at: 3000, type: 'decommission' },
        ];
        const r = mod.rollbackWindow(events, { minWindowMin: 1440, checkAt: [1999, 2000] });
        assert.deepStrictEqual(r, { opensAt: 100, closesAt: 2000, minutes: 1900, reason: 'irreversible change', meetsPolicy: true, rollbackOk: [true, false] });`),
    ],
    hints: [
      'Sort a copy of the events by time, keeping the input index for ties.',
      'Check the two "closed at once" cases before looking for a closing event after cutover.',
      'Use a small map from event type to reason to find the first closing event.',
    ],
    explanation: 'A rollback window is a property you can compute from the migration timeline, not a feeling. Decommissioning the old store three days after cutover against a seven-day policy is a planning bug the function catches before it happens; so is cutting over before reverse sync starts, or shipping a feature the old schema cannot hold. In the interview: "our rollback window is seven days, and these are the three events that would close it early."',
    skills: ['legacy-migration'],
  }),
  outputEx({
    slug: 'output-dual-write',
    title: 'A late second write',
    code: code`
      const a = {}, b = {}, late = [];
      const ops = [['u1', 'v1'], ['u1', 'v2'], ['u1', 'v3']];
      ops.forEach(([key, value], i) => {
        a[key] = value;
        if (i === 1) late.push([key, value]);   // B write for op 2 is delayed
        else b[key] = value;
      });
      for (const [key, value] of late) b[key] = value;
      console.log('A', a.u1);
      console.log('B', b.u1);
      console.log(a.u1 === b.u1 ? 'in sync' : 'diverged');`,
    hints: ['The delayed write lands after the last update.'],
    explanation: 'A ends at v3. B applied v1, then v3, then the delayed v2 last, so B holds v2. No write failed, yet the stores disagree, because nothing orders the two stores\' writes the same way.',
  }),
  parsonsEx({
    slug: 'parsons-reverse-sync',
    title: 'The reverse sync loop',
    prompt: 'Arrange the lines into `reverseSync(changes, legacy, applyToIndex)`, which skips echoed changes and counts applied and stale ones.',
    lines: [
      'function reverseSync(changes, legacy, applyToIndex) {',
      '  const counts = { applied: 0, skippedEcho: 0, skippedStale: 0 };',
      '  for (const change of changes) {',
      "    if (change.origin === 'forward') { counts.skippedEcho++; continue; }",
      '    const ok = applyToIndex(legacy, change);',
      '    if (ok) counts.applied++;',
      '    else counts.skippedStale++;',
      '  }',
      '  return counts;',
      '}',
    ],
    distractors: ["    if (change.origin === 'app') { counts.skippedEcho++; continue; }"],
    hints: ['The echo check comes before the apply.'],
    explanation: 'Echoes are filtered first, then the LSN-guarded helper decides between applied and stale. The distractor skips the application\'s own writes, which is exactly backwards: legacy would receive only echoes and miss every real change.',
    skills: ['change-data-capture'],
  }),
  spotEx({
    slug: 'spot-echo-loop',
    title: 'Changes ping-pong between stores',
    prompt: 'After enabling both forward and reverse replication, every user update is replicated back and forth endlessly and replication traffic grows without bound. Click the buggy line in the reverse stream.',
    code: code`
      function reverseStep(change, legacy, applyToIndex, stats) {
        if (change.op !== 'upsert' && change.op !== 'delete') return;
        const ok = applyToIndex(legacy, change);
        if (ok) stats.applied++;
        else stats.skippedStale++;
      }`,
    bugLines: [2],
    hints: ['What should the reverse stream refuse to send back?'],
    explanation: 'Line 2 only filters by operation type, so changes that the forward stream copied from legacy are sent straight back, and the forward stream copies them again. The guard should skip `change.origin === \'forward\'` (and the forward stream should skip changes that originated in reverse).',
    skills: ['debugging', 'change-data-capture'],
  }),
  matchEx({
    slug: 'match-move-phase',
    title: 'Phase and what it protects against',
    prompt: 'Match each phase of a live move with the risk it addresses.',
    pairs: [
      ['Snapshot plus log replay', 'Missing writes made during the copy'],
      ['Apply by LSN', 'Duplicates and replays overwriting newer data'],
      ['Bucket checksums', 'Values that differ even when row counts match'],
      ['Brief write pause at cutover', 'Writes landing on both stores during the flip'],
      ['Reverse replication', 'Losing post-cutover writes on rollback'],
    ],
    hints: ['Each phase closes one gap.'],
    explanation: 'A live move is a chain of small guarantees. Naming which gap each phase closes is a strong interview answer, because it shows why the steps exist rather than reciting them.',
  }),
  fillEx({
    slug: 'fill-move-terms',
    title: 'Live-move vocabulary',
    mode: 'text',
    prompt: 'Fill in the live-move terms.',
    template: 'Catch-up finishes only if the apply rate is greater than the ___ rate. Changes copied from the old store must be skipped by reverse sync, or they ___. Rollback stays cheap until the old store is ___.',
    blanks: [['write', 'writes'], ['echo', 'loop', 'bounce'], ['decommissioned', 'turned off', 'retired', 'deleted']],
    hints: ['Rates, loops, and the end of the rollback window.'],
    explanation: 'The lag shrinks by apply minus write rate; origin filtering stops echo loops; and decommissioning the old store is the point after which rollback means restoring from backups.',
  }),
  quiz({
    slug: 'quiz-senior-move',
    difficulty: 2,
    title: 'Which answer is senior?',
    prompt: 'Interviewer: **"How would you migrate users from the old database to the new one with no downtime?"** Which answer is the strongest senior-level answer?',
    options: [
      'Snapshot, replay the log by LSN until lag is near zero, verify with checksums, cut over in a short pause, keep reverse sync a week.',
      'Write to both databases from the app for a while, then switch reads over once the new one looks complete and turn the old one off.',
      'Put Kafka between every service and both databases, build an event-sourced user service, and replay all history into the new store.',
      'Schedule a maintenance window at night, export everything, import it into the new database, and switch the connection string.',
    ],
    answer: 0,
    hints: ['Look for verification and a way back, without inventing a new architecture.'],
    explanation: 'The first answer has every safety property: no lost writes during the copy, idempotent apply, verification beyond counts, a bounded pause, and a rollback window. The dual write diverges silently and has no way back, the event-sourcing answer over-engineers a one-time move, and the maintenance window is downtime.',
    skills: ['legacy-migration'],
  }),
  writtenEx({
    slug: 'written-zero-downtime-move',
    title: 'Mock answer: the zero-downtime move',
    difficulty: 2,
    prompt:
      'Interviewer: **"Our orders table (400 GB, 2,000 writes per second at peak) has to move from a self-managed Postgres to a managed database. No downtime. Walk me through it, including what happens if we find a bug a week later."**\n\n' +
      'Give your spoken answer (8 to 12 sentences) with at least one number.',
    starter: 'Copy and catch-up:\n\nVerification:\n\nCutover:\n\nA week later:\n',
    solution:
      'I would not dual-write from the application, because a failure between the two writes or two racing writers leaves the stores silently different. Instead I would take a consistent snapshot, record its log position, load it into the managed database, and then replay the change log from that position with an applier that is idempotent by LSN. The copy itself at, say, 100 MB/s is about an hour and ten minutes for 400 GB; the more important number is catch-up: if the applier does 6,000 changes per second against 2,000 writes per second at peak, a backlog of ten million changes closes in about 2,500 seconds, so I would start in a quiet period. Verification is bucket checksums across both stores, deep comparison of any mismatched buckets, and shadow reads on a sample of order lookups for a few days. Cutover is a short write pause, a few seconds while lag drains to zero, then reads and writes flip to the new database through configuration. At the same moment reverse replication starts, sending new-database changes back to the old one and skipping anything that came from the forward stream so nothing echoes. A week later, if we find a bug, rollback is flipping configuration back: the old database has every write, so we lose nothing. The rollback window stays open until we stop reverse sync or ship something the old schema cannot hold, so I would agree on a window, for example two weeks, and only decommission the old database after it closes.',
    rubric: [
      { id: 'mid-no-dual-write', label: 'Mid bar: rejects application dual writes and says why they diverge.' },
      { id: 'mid-snapshot-replay', label: 'Mid bar: describes snapshot plus change-log replay from a recorded position.' },
      { id: 'mid-verify', label: 'Mid bar: verifies with checksums or deep compares, not just row counts.' },
      { id: 'mid-cutover', label: 'Mid bar: describes a concrete cutover (brief pause, lag to zero, config flip).' },
      { id: 'senior-catch-up-math', label: 'Senior bar: does the catch-up arithmetic (apply minus write rate) and plans around it.' },
      { id: 'senior-reverse-sync', label: 'Senior bar: keeps a rollback window with reverse replication and echo prevention, and names what closes it.' },
    ],
    hints: ['Copy, catch up (with a number), verify, cut over, keep a way back.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The week-later question is the senior probe: it is answered by reverse replication and an explicit rollback window, not by "we would restore from backup".',
    skills: ['legacy-migration', 'change-data-capture'],
  }),
]);

// ---------- Lesson 2: resharding by range ----------

const RANGE_FOR = code`
  export function rangeFor(ranges, key) {
    for (const r of ranges) {
      if (r.start <= key && (r.end === null || key < r.end)) return r.shard;
    }
    throw new Error('no range for ' + key);
  }
`;

const SPLIT = code`
  export function splitRange(ranges, rangeId, splitKey, newShard) {
    for (let i = 1; i < ranges.length; i++) {
      if (ranges[i].start !== ranges[i - 1].end) throw new Error('ranges not contiguous');
    }
    const i = ranges.findIndex((r) => r.id === rangeId);
    if (i === -1) throw new Error('unknown range ' + rangeId);
    const r = ranges[i];
    if (!(splitKey > r.start && (r.end === null || splitKey < r.end))) throw new Error('split key outside range');
    const left = { id: r.id + 'a', start: r.start, end: splitKey, shard: r.shard };
    const right = { id: r.id + 'b', start: splitKey, end: r.end, shard: newShard };
    return [...ranges.slice(0, i), left, right, ...ranges.slice(i + 1)];
  }
`;

const RESHARD_DAYS = code`
  export function reshardDays(dataGb, copyMbPerSec, verifyFactor) {
    const copySec = (dataGb * 1024) / copyMbPerSec;
    const totalSec = copySec * (1 + verifyFactor);
    return Math.ceil((totalSec / 86400) * 10) / 10;
  }
`;

const MOVES = code`
  export function rangeMoves(oldRanges, newRanges) {
    const shardAt = (ranges, key) => ranges.find((r) => r.start <= key && (r.end === null || key < r.end)).shard;
    const points = [...new Set([...oldRanges, ...newRanges].flatMap((r) => (r.end === null ? [r.start] : [r.start, r.end])))].sort((a, b) => a - b);
    const lastEnd = oldRanges[oldRanges.length - 1].end;
    const out = [];
    for (let i = 0; i < points.length; i++) {
      const start = points[i];
      const end = i + 1 < points.length ? points[i + 1] : null;
      if (end === null && lastEnd !== null) break;
      const from = shardAt(oldRanges, start);
      const to = shardAt(newRanges, start);
      if (from === to) continue;
      const prev = out[out.length - 1];
      if (prev && prev.end === start && prev.from === from && prev.to === to) prev.end = end;
      else out.push({ start, end, from, to });
    }
    return out;
  }
`;

const RANGES = [
  { id: 'r1', start: 0, end: 10000, shard: 's1' },
  { id: 'r2', start: 10000, end: 40000, shard: 's2' },
  { id: 'r3', start: 40000, end: null, shard: 's3' },
];

const resharding = lesson('resharding', 'Resharding by range', `
## Splitting the hot shard

**What you already know.** Course 29 compared range and hash partitioning and counted the keys that move under consistent hashing; that is not repeated here. Course 58 (Production Architecture, M3) owns runway and lead-time math: when to **start** resharding so it finishes before the disk fills. This lesson is the resharding itself for **range-partitioned** data (tenants or ids in contiguous ranges, a common CRUD layout): split a hot range, know which key ranges move, estimate the copy, and order the phases so you can stop at any point.

> **How this comes up in the interview**
> - "Your biggest shard is at 85% disk and one tenant range is hot. What do you do?"
> - "How long will the reshard take, and what can go wrong halfway through?"
> - "When is the point of no return?"

The phases, in order:

1. **Dual-write** new writes for the moving range to both the old and the new shard (or replicate them, as in the previous lesson).
2. **Backfill** existing rows from the old shard into the new one.
3. **Verify** the copy (checksums by sub-range).
4. **Read-switch**: route reads for the range to the new shard. Up to here, every phase has a rollback: stop dual-writing, drop the copy, route reads back.
5. **Stop-old**: stop writing the old copy and, after a bake period, delete it. This is the point of no return.

### Worked example: a valid split

\`\`\`js
for (let i = 1; i < ranges.length; i++) {
  if (ranges[i].start !== ranges[i - 1].end) throw new Error('ranges not contiguous');
}
const r = ranges[i];
if (!(splitKey > r.start && (r.end === null || splitKey < r.end))) throw new Error('split key outside range');
const left = { id: r.id + 'a', start: r.start, end: splitKey, shard: r.shard };
const right = { id: r.id + 'b', start: splitKey, end: r.end, shard: newShard };
\`\`\`

Line by line: the table must already be contiguous (each range starts where the previous one ends), or routing has gaps or overlaps. The split key must fall strictly inside the range, so neither half is empty. The left half keeps its shard (no data moves), and the right half is assigned to the new shard: only keys from \`splitKey\` to the old end move. Splitting \`r2\` (10,000 to 40,000) at 25,000 moves 15,000 tenant ids to the new shard.

### Common mistakes

- Using \`<=\` on the end of a range, so the boundary key belongs to two ranges.
- Switching reads before the backfill is verified.
- Deleting the old copy in the same step as the read switch, which removes the rollback.
- Estimating the copy time without the verify pass and catch-up, then missing the runway (58).
`, [
  quiz({
    slug: 'quiz-point-of-no-return',
    prompt: 'In a range reshard (dual-write, backfill, verify, read-switch, stop-old), where is the point of no return?',
    options: [
      'Stop-old: once the old copy stops receiving writes and is deleted, routing back is no longer possible',
      'Dual-write: as soon as the new shard receives any write',
      'Backfill: once rows are copied, the old shard is stale',
      'Verify: checksums cannot be undone',
    ],
    answer: 0,
    hints: ['Which step removes the old shard\'s ability to serve the range?'],
    explanation: 'Every earlier phase keeps the old shard complete and current, so you can always route back. Stopping writes to the old copy (and later deleting it) is the first step that cannot be undone by routing, which is why it comes last and after a bake period.',
    skills: ['partitioning', 'legacy-migration'],
  }),
  flashcard({
    slug: 'card-range-split',
    front: 'When you split a range [start, end) at a split key, which keys move?',
    back: 'Only the keys from the split key to the old end, and only if the right half goes to a new shard. The left half keeps its shard, so its data does not move.',
    explanation: 'Range splits move a contiguous slice, which keeps resharding cost proportional to the hot part, not the whole shard.',
  }),
  stepsEx({
    slug: 'worked-reshard-tenants',
    title: 'Splitting a hot tenant range',
    prompt: 'Shard s2 holds tenants 10,000 to 40,000: 1,200 GB at 85% disk, with tenants above 25,000 doing most of the writes. Walk through the reshard.',
    steps: [
      { text: 'Decide the split: [10,000, 25,000) stays on s2, [25,000, 40,000) moves to a new shard s4. The routing table stays contiguous.',
        question: 'Roughly how much data moves if the upper range is 60% of the shard?', options: ['About 720 GB', 'About 1,200 GB', 'About 120 GB'], answer: 0 },
      { text: 'About 720 GB moves. At an effective 50 MB/s copy rate that is 720 x 1024 / 50, about 14,700 s of copy; with a verify pass costing half again, about 0.3 days. Check with course 58 runway math that this finishes well before the disk fills.',
        question: 'What is the first phase, before any backfill?', options: ['Dual-write new writes for 25,000+ to both s2 and s4', 'Switch reads to s4', 'Delete the range from s2 as soon as the backfill finishes'], answer: 0 },
      { text: 'Dual-write first, so rows changed during the backfill are not missed. Then backfill, then verify with checksums per sub-range.',
        question: 'Verification passes. What comes next, and what is its rollback?', options: ['Read-switch to s4; rollback is routing reads back to s2', 'Stop-old; rollback is restoring the last nightly backup of s2', 'Read-switch; there is no rollback'], answer: 0 },
      { text: 'Read-switch: reads for 25,000+ go to s4, while s2 still receives writes, so routing back is instant. After a bake period (a few days of normal traffic), stop-old: s2 stops receiving writes for that range and the rows are deleted, freeing the disk. Only this last step is irreversible.' },
    ],
    hints: ['Split, size it, then the five phases in order.'],
    explanation: 'The walkthrough answers the three questions interviewers ask about resharding: what moves, how long it takes, and what the rollback is at each step. Keeping the irreversible step last, after a bake period, is the key safety property.',
    skills: ['partitioning', 'legacy-migration'],
  }),
  fnEx({
    slug: 'range-for',
    title: 'Route a key to its range',
    prompt: 'Export `rangeFor(ranges, key)`. Each range is `{ id, start, end, shard }` covering `start <= key < end`, where `end: null` means unbounded. Return the shard of the range that contains `key`, or throw `Error(\'no range for \' + key)` when no range does.',
    fn: 'rangeFor',
    cases: casesFrom(RANGE_FOR, 'rangeFor', [[RANGES, 0], [RANGES, 9999], [RANGES, 10000], [RANGES, 39999], [RANGES, 40000], [RANGES, 1e9]]),
    starter: S('rangeFor(ranges, key)'),
    solution: RANGE_FOR,
    hints: ['The end is exclusive; a null end has no upper limit.', "Return `r.shard` for the first range with `r.start <= key && (r.end === null || key < r.end)`. If the loop finishes, `throw new Error('no range for ' + key)`."],
    explanation: 'Boundary keys belong to exactly one range: 10,000 is the first key of r2, not the last of r1. Half-open ranges make splits and merges simple, because one range\'s end is the next range\'s start with nothing to adjust.',
    skills: ['partitioning'],
  }),
  codeEx({
    slug: 'split-range',
    title: 'Split a range safely',
    prompt:
      'Export `splitRange(ranges, rangeId, splitKey, newShard)`. First check the table is contiguous (each range\'s `start` equals the previous range\'s `end`), else throw `Error(\'ranges not contiguous\')`. Throw `Error(\'unknown range \' + rangeId)` for a missing id, and `Error(\'split key outside range\')` unless `start < splitKey` and (`end` is null or `splitKey < end`).\n\n' +
      'Return a new table with the range replaced by `{ id: id + \'a\', start, end: splitKey, shard }` and `{ id: id + \'b\', start: splitKey, end, shard: newShard }`. Do not mutate the input.',
    starter: S('splitRange(ranges, rangeId, splitKey, newShard)'),
    solution: SPLIT,
    tests: [
      t('splits the middle range', `${has('splitRange')}
        const ranges = [
          { id: 'r1', start: 0, end: 10000, shard: 's1' },
          { id: 'r2', start: 10000, end: 40000, shard: 's2' },
          { id: 'r3', start: 40000, end: null, shard: 's3' },
        ];
        const copy = JSON.parse(JSON.stringify(ranges));
        assert.deepStrictEqual(mod.splitRange(ranges, 'r2', 25000, 's4'), [
          { id: 'r1', start: 0, end: 10000, shard: 's1' },
          { id: 'r2a', start: 10000, end: 25000, shard: 's2' },
          { id: 'r2b', start: 25000, end: 40000, shard: 's4' },
          { id: 'r3', start: 40000, end: null, shard: 's3' },
        ]);
        assert.deepStrictEqual(ranges, copy);`),
      t('splits the unbounded last range', `${has('splitRange')}
        const ranges = [{ id: 'a', start: 0, end: 5, shard: 'x' }, { id: 'b', start: 5, end: null, shard: 'y' }];
        assert.deepStrictEqual(mod.splitRange(ranges, 'b', 1000000, 'z'), [
          { id: 'a', start: 0, end: 5, shard: 'x' },
          { id: 'ba', start: 5, end: 1000000, shard: 'y' },
          { id: 'bb', start: 1000000, end: null, shard: 'z' },
        ]);`),
      t('rejects bad input', `${has('splitRange')}
        const ranges = [{ id: 'a', start: 0, end: 5, shard: 'x' }, { id: 'b', start: 5, end: null, shard: 'y' }];
        assert.equal(mod.splitRange(ranges, 'a', 3, 'q').length, 3);
        assert.throws(() => mod.splitRange(ranges, 'a', 5, 'q'), /split key outside range/);
        assert.throws(() => mod.splitRange(ranges, 'a', 0, 'q'), /split key outside range/);
        assert.throws(() => mod.splitRange(ranges, 'zz', 3, 'q'), /unknown range zz/);
        assert.throws(() => mod.splitRange([{ id: 'a', start: 0, end: 5, shard: 'x' }, { id: 'b', start: 6, end: null, shard: 'y' }], 'a', 3, 'q'), /not contiguous/);`),
    ],
    hints: ['Validate contiguity before anything else.', 'Build the result with `slice` around the replaced index so the input is untouched.'],
    explanation: 'Refusing invalid splits is the point: a split key on a boundary makes an empty range, a gap in the table makes keys unroutable, and both are the kind of mistake that surfaces at 3 a.m. as "tenant not found". The left half keeps its shard, so only the right half\'s data has to move.',
    skills: ['partitioning', 'immutability'],
    reviewOf: ref(M, 'resharding', 'reshard-plan-valid'),
  }),
  fnEx({
    slug: 'reshard-days',
    title: 'How long will the copy take?',
    prompt: 'Export `reshardDays(dataGb, copyMbPerSec, verifyFactor)`. The copy takes `dataGb * 1024 / copyMbPerSec` seconds, and verification adds `verifyFactor` times the copy time. Return the total in days, rounded **up** to one decimal: `Math.ceil(totalSec / 86400 * 10) / 10`.',
    fn: 'reshardDays',
    cases: casesFrom(RESHARD_DAYS, 'reshardDays', [[720, 50, 0.5], [4000, 100, 0.5], [10000, 200, 1], [1, 1000, 0]]),
    starter: S('reshardDays(dataGb, copyMbPerSec, verifyFactor)'),
    solution: RESHARD_DAYS,
    hints: ['Convert GB to MB first, then seconds to days.'],
    explanation: '720 GB at 50 MB/s with a half-cost verify pass is about 0.3 days; 10 TB at 200 MB/s with a full verify is over a day. This number feeds the runway question that course 58 owns: start early enough that copy, verify and bake all finish before the disk does.',
    skills: ['partitioning', 'capacity-estimation'],
  }),
  fnEx({
    slug: 'range-moves',
    title: 'Which key ranges change shard?',
    prompt:
      'Export `rangeMoves(oldRanges, newRanges)`. Both tables are contiguous, sorted, and cover the same key space (same first start and same last end, which may be `null`). Return the key ranges whose shard changes as `[{ start, end, from, to }]`, sorted by start, merging adjacent pieces with the same `from` and `to`.\n\n' +
      'Approach: take every distinct start and non-null end from both tables as breakpoints, look at each piece between consecutive breakpoints (plus the unbounded tail when the key space ends with `null`), and compare the old and new shard at the piece\'s start.',
    fn: 'rangeMoves',
    cases: casesFrom(MOVES, 'rangeMoves', [
      [RANGES, [{ id: 'r1', start: 0, end: 10000, shard: 's1' }, { id: 'r2a', start: 10000, end: 25000, shard: 's2' }, { id: 'r2b', start: 25000, end: 40000, shard: 's4' }, { id: 'r3', start: 40000, end: null, shard: 's3' }]],
      [RANGES, [{ id: 'x', start: 0, end: 20000, shard: 's1' }, { id: 'y', start: 20000, end: null, shard: 's3' }]],
      [[{ id: 'a', start: 0, end: 100, shard: 'p' }], [{ id: 'a', start: 0, end: 50, shard: 'q' }, { id: 'b', start: 50, end: 100, shard: 'q' }]],
      [RANGES, RANGES],
    ]),
    starter: S('rangeMoves(oldRanges, newRanges)'),
    solution: MOVES,
    hints: ['Collect breakpoints with a Set, then sort them numerically.', 'Merge a piece into the previous move when it starts where that move ends with the same from and to.'],
    explanation: 'The split moves only [25,000, 40,000) from s2 to s4. A bigger rebalance (the second case) moves [10,000, 20,000) to s1 and [20,000, 40,000) to s3, and those are separate moves because their destinations differ. Knowing exactly which ranges move, and between which shards, is what you size the copy and the dual-write on.',
    skills: ['partitioning', 'problem-solving'],
  }),
  codeEx({
    slug: 'reshard-plan-valid',
    title: 'Challenge: validate a reshard plan',
    difficulty: 3,
    prompt:
      'Export `reshardPlanValid(phases)`. `phases` is an ordered list of `{ name, rollback?, bakeDays? }`. The canonical phases are `dual-write`, `backfill`, `verify`, `read-switch`, `stop-old`; other names (like `announce`) are allowed. Collect errors in this order:\n\n' +
      '1. `\'duplicate \' + name` for each canonical phase that appears more than once (canonical order).\n' +
      '2. `\'missing \' + name` for each canonical phase that does not appear (canonical order).\n' +
      '3. For each adjacent canonical pair (dual-write/backfill, backfill/verify, verify/read-switch, read-switch/stop-old) where both appear, if the later phase\'s first position is before the earlier one\'s: `later + \' before \' + earlier`.\n' +
      '4. Every phase at or before the first `read-switch` (every phase, if there is none) needs a nonempty `rollback` string: `\'no rollback for \' + name`, in plan order.\n' +
      '5. If `stop-old` appears without `bakeDays >= 1`: `\'stop-old without bake time\'`.\n\n' +
      'Return `{ valid, errors }` with `valid` true when there are no errors.',
    starter: S('reshardPlanValid(phases)'),
    solution: code`
      export function reshardPlanValid(phases) {
        const CANON = ['dual-write', 'backfill', 'verify', 'read-switch', 'stop-old'];
        const names = phases.map((p) => p.name);
        const errors = [];
        for (const c of CANON) if (names.filter((n) => n === c).length > 1) errors.push('duplicate ' + c);
        for (const c of CANON) if (!names.includes(c)) errors.push('missing ' + c);
        for (let i = 0; i + 1 < CANON.length; i++) {
          const a = names.indexOf(CANON[i]);
          const b = names.indexOf(CANON[i + 1]);
          if (a !== -1 && b !== -1 && b < a) errors.push(CANON[i + 1] + ' before ' + CANON[i]);
        }
        const rs = names.indexOf('read-switch');
        const last = rs === -1 ? phases.length - 1 : rs;
        for (let i = 0; i <= last; i++) {
          if (!phases[i].rollback) errors.push('no rollback for ' + phases[i].name);
        }
        const stop = phases.find((p) => p.name === 'stop-old');
        if (stop && !(stop.bakeDays >= 1)) errors.push('stop-old without bake time');
        return { valid: errors.length === 0, errors };
      }
    `,
    tests: [
      t('a good plan', `${has('reshardPlanValid')}
        const plan = [
          { name: 'announce', rollback: 'none needed' },
          { name: 'dual-write', rollback: 'stop writing s4' },
          { name: 'backfill', rollback: 'drop s4 copy' },
          { name: 'verify', rollback: 'drop s4 copy' },
          { name: 'read-switch', rollback: 'route reads to s2' },
          { name: 'stop-old', bakeDays: 3 },
        ];
        assert.deepStrictEqual(mod.reshardPlanValid(plan), { valid: true, errors: [] });`),
      t('order and rollback problems', `${has('reshardPlanValid')}
        const plan = [
          { name: 'backfill', rollback: 'drop copy' },
          { name: 'dual-write', rollback: 'stop' },
          { name: 'read-switch' },
          { name: 'verify', rollback: 'drop copy' },
          { name: 'stop-old', bakeDays: 0 },
        ];
        assert.deepStrictEqual(mod.reshardPlanValid(plan), { valid: false, errors: [
          'backfill before dual-write', 'read-switch before verify', 'no rollback for read-switch', 'stop-old without bake time'] });`),
      t('missing and duplicate phases', `${has('reshardPlanValid')}
        const plan = [
          { name: 'dual-write', rollback: 'stop' },
          { name: 'backfill', rollback: 'drop' },
          { name: 'backfill', rollback: 'drop' },
          { name: 'stop-old', bakeDays: 2 },
        ];
        assert.deepStrictEqual(mod.reshardPlanValid(plan), { valid: false, errors: [
          'duplicate backfill', 'missing verify', 'missing read-switch', 'no rollback for stop-old'] });`),
    ],
    hints: [
      'Work from the list of names; `indexOf` gives each phase\'s first position.',
      'Only compare adjacent canonical pairs where both phases are present.',
      'Without a read-switch, every phase still needs a rollback.',
    ],
    explanation: 'Each rule encodes one way resharding goes wrong: backfilling before dual-writing misses rows changed during the copy, switching reads before verifying serves unverified data, a step without a rollback before the read switch strands you, and stopping the old copy without a bake period removes the last safety net too soon. The validator turns a plan review into a checklist that cannot be skipped.',
    skills: ['partitioning', 'legacy-migration'],
  }),
  outputEx({
    slug: 'output-split',
    title: 'Before and after a split',
    code: code`
      const ranges = [{ id: 'r1', start: 0, end: 100, shard: 's1' }, { id: 'r2', start: 100, end: null, shard: 's2' }];
      const shardOf = (rs, key) => rs.find((r) => r.start <= key && (r.end === null || key < r.end)).shard;
      const i = ranges.findIndex((r) => r.id === 'r2');
      const r = ranges[i];
      const after = [...ranges.slice(0, i), { ...r, id: 'r2a', end: 500 }, { ...r, id: 'r2b', start: 500, shard: 's3' }];
      for (const key of [99, 100, 499, 500, 9000]) {
        console.log(key, shardOf(ranges, key), '->', shardOf(after, key));
      }`,
    hints: ['Only keys at or above the split key change shard.'],
    explanation: 'Keys 99, 100 and 499 keep their shards: 99 was never in r2, and 100 and 499 are in the left half that stays on s2. Keys 500 and 9000 are in the right half and move to s3. Only the slice from the split key upwards has to be copied.',
  }),
  parsonsEx({
    slug: 'parsons-range-for',
    title: 'Route a key',
    prompt: 'Arrange the lines into `rangeFor(ranges, key)`, which returns the shard for `key` or throws.',
    lines: [
      'function rangeFor(ranges, key) {',
      '  for (const r of ranges) {',
      '    const aboveStart = r.start <= key;',
      '    const belowEnd = r.end === null || key < r.end;',
      '    if (aboveStart && belowEnd) return r.shard;',
      '  }',
      "  throw new Error('no range for ' + key);",
      '}',
    ],
    distractors: ['    const belowEnd = r.end === null || key <= r.end;'],
    hints: ['The end of a range is exclusive.'],
    explanation: 'Both bound checks are computed inside the loop before the combined test, and the throw comes only after every range was checked. The distractor makes the end inclusive, so the boundary key 10,000 would route to the left range instead of the right one.',
    skills: ['partitioning'],
  }),
  spotEx({
    slug: 'spot-range-boundary',
    title: 'The boundary tenant lands on the old shard',
    prompt: 'After splitting at 25,000, tenant 25,000 is still served from the old shard s2 instead of the new shard s4, although the new range starts at 25,000. Click the buggy line.',
    code: code`
      function shardFor(ranges, key) {
        for (const r of ranges) {
          if (key >= r.start && (r.end === null || key <= r.end)) {
            return r.shard;
          }
        }
        return null;
      }`,
    bugLines: [3],
    hints: ['Which range should own a key equal to one range\'s end and the next one\'s start?'],
    explanation: 'Line 3 treats the end as inclusive, so key 25,000 matches the left range [10,000, 25,000] first and stays on s2. Ranges are half-open: the check must be `key < r.end`, making 25,000 the first key of the new range.',
    skills: ['debugging', 'partitioning'],
  }),
  fillEx({
    slug: 'fill-contiguous',
    title: 'A contiguity check',
    prompt: 'Complete the check that a routing table has no gaps or overlaps.',
    template: 'for (let i = ___; i < ranges.length; i++) {\n  if (ranges[i].start !== ranges[i - 1].___) throw new Error(\'ranges not contiguous\');\n}',
    blanks: [['1'], ['end']],
    hints: ['Compare each range with the one before it.'],
    explanation: 'Starting at index 1, every range must begin exactly where the previous one ends. Any other value is a gap (unroutable keys) or an overlap (keys served by two shards).',
  }),
  matchEx({
    slug: 'match-reshard-phase',
    title: 'Phase and its rollback',
    prompt: 'Match each reshard phase with its rollback.',
    pairs: [
      ['Dual-write', 'Stop writing to the new shard'],
      ['Backfill', 'Drop the partial copy'],
      ['Verify', 'Fix and re-copy the bad sub-ranges'],
      ['Read-switch', 'Route reads back to the old shard'],
      ['Stop-old', 'None: restore from backup only'],
    ],
    hints: ['Everything before stop-old leaves the old shard complete.'],
    explanation: 'The answer to "what if it goes wrong here?" should be instant for every phase. Only stop-old has no cheap rollback, which is why it waits for a bake period after the read switch.',
  }),
  writtenEx({
    slug: 'written-hot-shard',
    title: 'Mock answer: the 85% shard',
    difficulty: 2,
    prompt:
      'Interviewer: **"Tenants are range-partitioned across four Postgres shards. Shard 2 (tenants 10,000 to 40,000) is at 85% disk, growing about 4% a month, and the upper half of its range does most of the writes. Walk me through what you do."**\n\n' +
      'Give your spoken answer (8 to 12 sentences): urgency, the split, the phases with rollbacks, and how long it takes.',
    starter: 'How urgent:\n\nThe split:\n\nPhases and rollbacks:\n\nDuration:\n',
    solution:
      'First the urgency: at 85% and 4% a month, the shard reaches a dangerous 95% in about two and a half months, and I want the reshard finished with margin, so it starts this month (the runway and start-by math from course 58). As a stopgap I would check for bloat and old data that can be archived, which can buy weeks. The split follows the load: keep tenants 10,000 to 25,000 on shard 2 and move 25,000 to 40,000 to a new shard 5, so the hot half moves and the routing table stays contiguous. If the upper half is about 60% of the data, that is roughly 720 GB. The phases are dual-write for the moving range, backfill, verify, read-switch, then stop-old. Dual-write first so nothing changed during the copy is missed; its rollback is just to stop writing shard 5. Backfill and verify can be dropped and redone. The read switch routes reads for the range to shard 5 while shard 2 still receives writes, so rollback is a routing change. Only stop-old, after a few days of bake time, is irreversible. At an effective 50 MB/s the copy is about four hours, and verify adds about half again, so the data work is well under a day; the calendar time is dominated by the bake period and by doing it in quiet hours, so about a week end to end. I would also check whether one whale tenant is causing the heat, because if so, moving that single tenant may be the better fix.',
    rubric: [
      { id: 'mid-urgency', label: 'Mid bar: estimates how long until the disk is critical and when work must start.' },
      { id: 'mid-split', label: 'Mid bar: proposes a range split that moves the hot part and keeps the table contiguous.' },
      { id: 'mid-phases', label: 'Mid bar: orders dual-write, backfill, verify, read-switch, stop-old.' },
      { id: 'mid-duration', label: 'Mid bar: estimates the copy duration with a number.' },
      { id: 'senior-rollbacks', label: 'Senior bar: gives a rollback for each phase and names stop-old as the point of no return.' },
      { id: 'senior-alternatives', label: 'Senior bar: considers cheaper or more targeted fixes (archival, moving one whale tenant).' },
    ],
    hints: ['Runway, split, phases, rollback, duration.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. A senior answer treats the reshard as a reversible sequence with one irreversible step at the end, and asks whether the problem is really one tenant before moving thousands.',
    skills: ['partitioning', 'legacy-migration'],
  }),
]);

export default module_(M, 'Moving Live Data', [crossStoreMove, resharding]);
