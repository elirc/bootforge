import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, rubric, withSchema, USABLE } from './_pa.mjs';

const M = 'backups-dr';

// ---------- build-time references ----------
function recoverableRef(failureAt, schedule) {
  const snap = Math.floor(failureAt / schedule.snapshotEveryMs) * schedule.snapshotEveryMs;
  let point = snap;
  if (schedule.walShipEveryMs !== null) {
    const wal = Math.floor(failureAt / schedule.walShipEveryMs) * schedule.walShipEveryMs;
    point = Math.max(snap, wal);
  }
  return { point, lossMs: failureAt - point };
}
function restoreMinutesRef(chain, fetchRate, replayRate) {
  const totalMb = chain.reduce((s, b) => s + b.sizeMb, 0);
  const walMb = chain.filter((b) => b.type === 'wal').reduce((s, b) => s + b.sizeMb, 0);
  const fetch = totalMb / fetchRate;
  const replay = walMb / replayRate;
  return { fetchMin: Math.ceil(fetch), replayMin: Math.ceil(replay), totalMin: Math.ceil(fetch + replay) };
}
function objectivesRef(plan, rpoMin, rtoMin) {
  const worstRpoMin = plan.walShipEveryMin ?? plan.snapshotEveryMin;
  const rto = plan.detectMin + plan.restoreMin;
  const reasons = [];
  if (worstRpoMin > rpoMin) reasons.push('rpo');
  if (rto > rtoMin) reasons.push('rto');
  if (!plan.restoreTested) reasons.push('untested');
  return { ok: reasons.length === 0, worstRpoMin, rtoMin: rto, reasons };
}
const dominates = (a, b) => a.cost <= b.cost && a.rtoMin <= b.rtoMin && a.rpoMin <= b.rpoMin && (a.cost < b.cost || a.rtoMin < b.rtoMin || a.rpoMin < b.rpoMin);
function frontierRef(options) {
  return options
    .filter((o) => !options.some((p) => dominates(p, o)))
    .sort((a, b) => a.cost - b.cost || (a.name < b.name ? -1 : 1))
    .map((o) => o.name);
}
function pickRef(options, req) {
  let best = null;
  for (const o of options) {
    if (o.rtoMin > req.rtoMin || o.rpoMin > req.rpoMin) continue;
    if (!best || o.cost < best.cost || (o.cost === best.cost && o.name < best.name)) best = o;
  }
  return best ? best.name : null;
}
function failoverRef(runbook, ttl) {
  const page = runbook.steps.some((s) => s.manual) ? runbook.pageMin : 0;
  const steps = runbook.steps.reduce((s, x) => s + x.min, 0);
  return { detect: runbook.detectMin, page, steps, dns: ttl, total: runbook.detectMin + page + steps + ttl };
}
function drillRef(drill, obj) {
  const gaps = [];
  if (drill.rtoMin > obj.rtoMin) gaps.push('rto');
  if (drill.rpoMin > obj.rpoMin) gaps.push('rpo');
  for (const s of drill.failedSteps) gaps.push('step:' + s);
  if (drill.runbookAgeDays > obj.maxRunbookAgeDays) gaps.push('stale-runbook');
  return gaps;
}
function drPlanRef(options, req, budget) {
  const frontier = new Set(frontierRef(options));
  const ok = (o) => frontier.has(o.name) && o.rtoMin <= req.rtoMin && o.rpoMin <= req.rpoMin && o.cost <= budget;
  let choice = null;
  for (const o of options) if (ok(o) && (!choice || o.cost < choice.cost || (o.cost === choice.cost && o.name < choice.name))) choice = o;
  const rejected = options
    .filter((o) => !choice || o.name !== choice.name)
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .map((o) => {
      const reasons = [];
      if (!frontier.has(o.name)) reasons.push('dominated');
      if (o.rtoMin > req.rtoMin) reasons.push('misses-rto');
      if (o.rpoMin > req.rpoMin) reasons.push('misses-rpo');
      if (o.cost > budget) reasons.push('over-budget');
      return { name: o.name, reasons: reasons.length ? reasons : ['costlier'] };
    });
  return { choice: choice ? choice.name : null, rejected };
}

const DR_OPTIONS = [
  { name: 'backup-restore', cost: 300, rtoMin: 480, rpoMin: 1440 },
  { name: 'backup-pitr', cost: 400, rtoMin: 240, rpoMin: 5 },
  { name: 'pilot-light', cost: 1200, rtoMin: 60, rpoMin: 1 },
  { name: 'warm-standby', cost: 3000, rtoMin: 15, rpoMin: 1 },
  { name: 'active-active', cost: 9000, rtoMin: 1, rpoMin: 0 },
  { name: 'old-warm-standby', cost: 3500, rtoMin: 20, rpoMin: 1 },
];

// ---------- Lesson 1: RPO and RTO ----------

const rpoRto = lesson('rpo-rto', 'Backups, PITR, RPO and RTO', `
## Two numbers the business owns

- **RPO** (recovery point objective): how much data you may lose, measured in time. "RPO 5 minutes" means after a disaster you may lose at most the last 5 minutes of writes.
- **RTO** (recovery time objective): how long you may be down. "RTO 1 hour" means service is back within an hour of the failure.

The business sets them, per system: a billing ledger and a recommendation cache do not deserve the same numbers. Your job is to say what each design delivers.

**Backups**: a full snapshot copies everything at one moment; an incremental copies blocks changed since the previous backup; a **WAL archive** (Postgres write-ahead log, MySQL binlog) ships every change, so you can restore a snapshot and replay the log to any second: **point-in-time recovery (PITR)**. Restore time is fetch time (bytes over bandwidth) plus replay time.

**Replication is not a backup.** A replica copies a \`DELETE FROM orders\` or a bad migration within milliseconds. Replicas protect against hardware loss; backups protect against mistakes. Keep the **3-2-1 rule**: 3 copies, 2 kinds of storage, 1 off-site (and ideally one the production credentials cannot delete). An untested backup does not count: restore drills are how you learn the real RTO.

### Worked example: what can we recover?

\`\`\`js
function recoverablePoint(failureAt, schedule) {
  const snap = Math.floor(failureAt / schedule.snapshotEveryMs) * schedule.snapshotEveryMs;
  let point = snap;                                   // the last completed snapshot
  if (schedule.walShipEveryMs !== null) {
    const wal = Math.floor(failureAt / schedule.walShipEveryMs) * schedule.walShipEveryMs;
    point = Math.max(snap, wal);                      // the last shipped log segment
  }
  return { point, lossMs: failureAt - point };
}
\`\`\`

Line by line: nightly snapshots alone lose up to a day. With WAL shipped every 5 minutes, the last archived segment bounds the loss at 5 minutes. That difference is the RPO you can promise. In this lesson the restore at the end runs on **real** in-memory SQLite.

### How this comes up in the interview

| Interviewer asks | What they listen for |
|---|---|
| "What's your RPO and RTO?" | Numbers, and the mechanism that delivers each one |
| "Someone drops the orders table. Now what?" | PITR to just before the mistake, restored to a side instance |

### Common mistakes

- Answering "we have replicas" to a question about data corruption.
- Quoting the snapshot interval as RPO when WAL archiving is on (or forgetting WAL entirely).
- Estimating RTO as copy time only, ignoring detection, WAL replay and DNS.
- Never restoring a backup until the day you need it.
`, [
  quiz({
    slug: 'quiz-replica-not-backup',
    prompt: 'Your Postgres primary has a synchronous replica in another availability zone. Why do you still need backups with point-in-time recovery?',
    options: [
      'A bad migration or an accidental DELETE is copied to the replica almost immediately',
      'Synchronous replicas lag by hours under load, so a promoted replica is always badly out of date',
      'Synchronous replicas cannot be promoted to primary',
      'Backups make writes faster than replication does',
    ],
    answer: 0,
    hints: ['What does a replica do with a DELETE statement?'],
    explanation: 'Replication faithfully copies every change, including mistakes. Only a backup taken before the mistake, plus the log replayed up to just before it, lets you go back in time.',
    skills: ['disaster-recovery'],
  }),
  flashcard({
    slug: 'card-rpo-rto',
    front: 'Define RPO and RTO, and give the mechanism that bounds each one.',
    back: '**RPO**: maximum data loss, in time (bounded by how often changes leave the box: WAL shipping, replication). **RTO**: maximum downtime (bounded by detection + restore/failover + traffic switch).',
    explanation: 'Always answer with a number and a mechanism for each: "RPO 5 minutes because WAL ships every 5 minutes".',
  }),
  stepsEx({
    slug: 'worked-delete-recovery',
    title: 'Recovering from a DELETE without WHERE',
    prompt: 'At 14:32 a script runs `DELETE FROM orders` without a WHERE clause. You have a nightly full backup at 02:00 and WAL archived every 5 minutes. Predict each step of the recovery.',
    steps: [
      { text: 'First, stop the bleeding: disable the script and note the exact time of the bad statement from the logs, 14:32:07.',
        question: 'What is the restore target?', options: ['Just before 14:32:07', 'The 02:00 full backup', '14:35, the next WAL ship'], answer: 0 },
      { text: 'Target: 14:32:06. Everything after it would replay the DELETE.',
        question: 'What does the restore chain contain?', options: ['The 02:00 full backup plus every WAL segment from 02:00 to 14:32:06', 'Only the 02:00 full backup', 'Only the WAL segments from today, replayed onto an empty database'], answer: 0 },
      { text: 'Chain: the 02:00 full, then WAL replay to 14:32:06. A missing segment anywhere in between means you cannot reach the target.',
        question: 'Where should you restore it?', options: ['Into a new side instance, then copy the orders back', 'Over the live primary', 'Onto the replica'], answer: 0 },
      { text: 'Restoring into a side instance keeps the orders written by other code since 14:32 on the primary. Copy the deleted rows back, reconcile, then write the postmortem: how long detection took, how long the restore took (your real RTO), and a guard (a safe-update setting or a review step) so it cannot recur.' },
    ],
    hints: ['Target time, chain, destination, then follow-up.'],
    explanation: 'PITR is a precise tool: pick the second before the mistake, restore the snapshot plus log to that point, and do it beside production so new writes survive. The time it all took is the RTO you can honestly quote next time.',
    skills: ['disaster-recovery'],
  }),
  fnEx({
    slug: 'recoverable-point',
    title: 'The recoverable point',
    prompt:
      'Export `recoverablePoint(failureAt, schedule)`. Snapshots complete at every multiple of `schedule.snapshotEveryMs` (including 0). If `schedule.walShipEveryMs` is not `null`, a WAL segment is archived at every multiple of it, covering every change up to that moment.\n\n' +
      'The recoverable point is the latest snapshot or WAL archive time `<= failureAt`. Return `{ point, lossMs }` where `lossMs = failureAt - point`.',
    fn: 'recoverablePoint',
    cases: [
      [90_061_000, { snapshotEveryMs: 86_400_000, walShipEveryMs: 300_000 }],
      [90_061_000, { snapshotEveryMs: 86_400_000, walShipEveryMs: null }],
      [86_400_000, { snapshotEveryMs: 86_400_000, walShipEveryMs: 300_000 }],
      [5_000_000, { snapshotEveryMs: 3_600_000, walShipEveryMs: 7_200_000 }],
      [299_999, { snapshotEveryMs: 86_400_000, walShipEveryMs: 300_000 }],
    ].map((args) => ({ args, expect: recoverableRef(...args) })),
    starter: S('recoverablePoint(failureAt, schedule)'),
    solution: code`
      export function recoverablePoint(failureAt, schedule) {
        const snap = Math.floor(failureAt / schedule.snapshotEveryMs) * schedule.snapshotEveryMs;
        let point = snap;
        if (schedule.walShipEveryMs !== null) {
          const wal = Math.floor(failureAt / schedule.walShipEveryMs) * schedule.walShipEveryMs;
          point = Math.max(snap, wal);
        }
        return { point, lossMs: failureAt - point };
      }
    `,
    hints: ['Round the failure time down to each interval.', 'Take the later of the two points.'],
    explanation: 'With only nightly snapshots, a failure an hour after midnight loses an hour; just before midnight it loses almost a day. Shipping WAL every 5 minutes caps the loss at under 5 minutes regardless of when the failure happens, which is why WAL archiving is what makes a small RPO possible.',
    skills: ['disaster-recovery'],
  }),
  codeEx({
    slug: 'restore-chain',
    title: 'The minimal restore chain',
    prompt:
      'Export `restoreChain(backups, target)`. Backups are `{ id, type: \'full\' | \'incr\', at }` or WAL segments `{ id, type: \'wal\', from, to }` covering changes in `(from, to]`.\n\n' +
      '1. The base is the `full` backup with the largest `at <= target`. If none, throw `Error(\'no full backup before target\')`.\n' +
      '2. Then every `incr` with `base.at < at <= target`, sorted by `at` (each is relative to the previous backup, so all are needed).\n' +
      '3. Let `covered` be the latest `at` so far. Walk WAL segments sorted by `from`: stop once `covered >= target`; skip a segment with `to <= covered`; if a segment starts after `covered` (`from > covered`), throw `Error(\'gap at \' + covered)`; otherwise take it and set `covered = to`.\n' +
      '4. If `covered < target` at the end, throw `Error(\'gap at \' + covered)`.\n\n' +
      'Return the ids: base, incrementals, then WAL segments.',
    starter: S('restoreChain(backups, target)'),
    solution: code`
      export function restoreChain(backups, target) {
        const fulls = backups.filter((b) => b.type === 'full' && b.at <= target);
        if (!fulls.length) throw new Error('no full backup before target');
        const base = fulls.reduce((a, b) => (b.at > a.at ? b : a));
        const incrs = backups
          .filter((b) => b.type === 'incr' && b.at > base.at && b.at <= target)
          .sort((a, b) => a.at - b.at);
        const ids = [base.id, ...incrs.map((b) => b.id)];
        let covered = incrs.length ? incrs[incrs.length - 1].at : base.at;
        const wal = backups.filter((b) => b.type === 'wal').sort((a, b) => a.from - b.from);
        for (const seg of wal) {
          if (covered >= target) break;
          if (seg.to <= covered) continue;
          if (seg.from > covered) throw new Error('gap at ' + covered);
          ids.push(seg.id);
          covered = seg.to;
        }
        if (covered < target) throw new Error('gap at ' + covered);
        return ids;
      }
    `,
    tests: [
      t('full plus incrementals plus WAL', `${has('restoreChain')}
        const backups = [
          { id: 'f0', type: 'full', at: 0 }, { id: 'i1', type: 'incr', at: 100 }, { id: 'f2', type: 'full', at: 1000 },
          { id: 'i3', type: 'incr', at: 1100 }, { id: 'i4', type: 'incr', at: 1200 },
          { id: 'w1', type: 'wal', from: 1000, to: 1150 }, { id: 'w2', type: 'wal', from: 1150, to: 1300 }, { id: 'w3', type: 'wal', from: 1300, to: 1450 },
        ];
        assert.deepStrictEqual(mod.restoreChain(backups, 1250), ['f2', 'i3', 'i4', 'w2']);
        assert.deepStrictEqual(mod.restoreChain(backups, 1400), ['f2', 'i3', 'i4', 'w2', 'w3']);
        assert.deepStrictEqual(mod.restoreChain(backups, 1200), ['f2', 'i3', 'i4']);`),
      t('WAL only from the base', `${has('restoreChain')}
        const backups = [{ id: 'f', type: 'full', at: 0 }, { id: 'a', type: 'wal', from: 0, to: 300 }, { id: 'b', type: 'wal', from: 300, to: 600 }];
        assert.deepStrictEqual(mod.restoreChain(backups, 450), ['f', 'a', 'b']);`),
      t('a missing segment is a gap', `${has('restoreChain')}
        const backups = [{ id: 'f', type: 'full', at: 0 }, { id: 'a', type: 'wal', from: 0, to: 300 }, { id: 'c', type: 'wal', from: 600, to: 900 }];
        assert.deepStrictEqual(mod.restoreChain(backups, 250), ['f', 'a']);
        assert.throws(() => mod.restoreChain(backups, 800), /gap at 300/);
        assert.throws(() => mod.restoreChain(backups, 1000), /gap at 300/);`),
      t('nothing to start from', `${has('restoreChain')}
        const backups = [{ id: 'f', type: 'full', at: 500 }];
        assert.deepStrictEqual(mod.restoreChain(backups, 500), ['f']);
        assert.throws(() => mod.restoreChain(backups, 100), /no full backup before target/);
        assert.throws(() => mod.restoreChain(backups, 600), /gap at 500/);`),
    ],
    hints: ['Pick the latest full backup at or before the target.', 'Incrementals chain from the base; WAL continues from the last of them.', 'A segment that starts after what you have covered is a hole in the log.'],
    explanation: 'A restore is only as good as its chain: one missing WAL segment makes every point after it unreachable. Detecting the gap when planning (or, better, continuously, by a monitor that checks archive continuity) is how you find out before the disaster.',
    skills: ['disaster-recovery'],
    reviewOf: ref(M, 'rpo-rto', 'pitr-restore'),
  }),
  fnEx({
    slug: 'restore-minutes',
    title: 'How long the restore takes',
    prompt: "Export `restoreMinutes(chain, fetchMbPerMin, replayMbPerMin)`. `chain` is `[{ id, type, sizeMb }]`. Every item must be fetched (`fetch = totalMb / fetchMbPerMin`), and WAL items (`type === 'wal'`) must also be replayed (`replay = walMb / replayMbPerMin`). Return `{ fetchMin, replayMin, totalMin }` where each is rounded up with `Math.ceil` and `totalMin = Math.ceil(fetch + replay)` (computed from the unrounded parts).",
    fn: 'restoreMinutes',
    cases: [
      [[{ id: 'f', type: 'full', sizeMb: 512000 }, { id: 'w1', type: 'wal', sizeMb: 16000 }, { id: 'w2', type: 'wal', sizeMb: 16000 }], 6000, 800],
      [[{ id: 'f', type: 'full', sizeMb: 20000 }], 3000, 500],
      [[{ id: 'f', type: 'full', sizeMb: 100000 }, { id: 'i', type: 'incr', sizeMb: 9000 }, { id: 'w', type: 'wal', sizeMb: 2500 }], 4000, 1000],
    ].map((args) => ({ args, expect: restoreMinutesRef(...args) })),
    starter: S('restoreMinutes(chain, fetchMbPerMin, replayMbPerMin)'),
    solution: code`
      export function restoreMinutes(chain, fetchMbPerMin, replayMbPerMin) {
        const totalMb = chain.reduce((s, b) => s + b.sizeMb, 0);
        const walMb = chain.filter((b) => b.type === 'wal').reduce((s, b) => s + b.sizeMb, 0);
        const fetch = totalMb / fetchMbPerMin;
        const replay = walMb / replayMbPerMin;
        return { fetchMin: Math.ceil(fetch), replayMin: Math.ceil(replay), totalMin: Math.ceil(fetch + replay) };
      }
    `,
    hints: ['WAL is fetched and then replayed, so it counts twice.'],
    explanation: 'A 512 GB database restores in about 91 minutes of copying, and 32 GB of WAL adds 40 minutes of replay because replay is much slower than copying. A full day of WAL on a busy database can dominate the restore, which is why frequent snapshots shorten RTO even when WAL already gives a small RPO.',
    skills: ['disaster-recovery', 'capacity-estimation'],
  }),
  fnEx({
    slug: 'meets-objectives',
    title: 'Does the plan meet RPO and RTO?',
    prompt:
      'Export `meetsObjectives(plan, rpoMin, rtoMin)`. `plan` is `{ snapshotEveryMin, walShipEveryMin, detectMin, restoreMin, restoreTested }` (`walShipEveryMin` may be `null`).\n\n' +
      '- Worst-case RPO is `walShipEveryMin` when WAL is shipped, otherwise `snapshotEveryMin`.\n' +
      '- RTO is `detectMin + restoreMin`.\n\n' +
      "Return `{ ok, worstRpoMin, rtoMin, reasons }`, where `reasons` lists in this order: `'rpo'` if the worst RPO exceeds the objective, `'rto'` if the RTO does, `'untested'` if `restoreTested` is false. `ok` is true when `reasons` is empty.",
    fn: 'meetsObjectives',
    cases: [
      [{ snapshotEveryMin: 1440, walShipEveryMin: 5, detectMin: 10, restoreMin: 40, restoreTested: true }, 5, 60],
      [{ snapshotEveryMin: 1440, walShipEveryMin: null, detectMin: 10, restoreMin: 40, restoreTested: true }, 5, 60],
      [{ snapshotEveryMin: 1440, walShipEveryMin: 1, detectMin: 15, restoreMin: 120, restoreTested: false }, 5, 60],
      [{ snapshotEveryMin: 60, walShipEveryMin: null, detectMin: 5, restoreMin: 20, restoreTested: false }, 60, 30],
    ].map((args) => ({ args, expect: objectivesRef(...args) })),
    starter: S('meetsObjectives(plan, rpoMin, rtoMin)'),
    solution: code`
      export function meetsObjectives(plan, rpoMin, rtoMin) {
        const worstRpoMin = plan.walShipEveryMin ?? plan.snapshotEveryMin;
        const rto = plan.detectMin + plan.restoreMin;
        const reasons = [];
        if (worstRpoMin > rpoMin) reasons.push('rpo');
        if (rto > rtoMin) reasons.push('rto');
        if (!plan.restoreTested) reasons.push('untested');
        return { ok: reasons.length === 0, worstRpoMin, rtoMin: rto, reasons };
      }
    `,
    hints: ['`??` falls back only on null or undefined.', 'Detection time is part of the RTO.'],
    explanation: 'A plan that meets both numbers on paper but has never been restored still fails, because the restore time is a guess until a drill measures it. Including detection in RTO is the other common correction: the clock starts at the failure, not when someone notices.',
    skills: ['disaster-recovery'],
  }),
  outputEx({
    slug: 'output-recoverable',
    title: 'Data loss with and without WAL',
    code: code`
      const DAY = 86400000, FIVE_MIN = 300000;
      const point = (t, every) => Math.floor(t / every) * every;
      for (const failAt of [3600000, 85920000]) {
        const snapOnly = failAt - point(failAt, DAY);
        const withWal = failAt - Math.max(point(failAt, DAY), point(failAt, FIVE_MIN));
        console.log(failAt / 60000, 'min:', snapOnly / 60000, 'vs', withWal / 60000);
      }`,
    hints: ['85,920,000 ms is 1,432 minutes, and 5 minutes is 300,000 ms.'],
    explanation: 'An hour after the nightly snapshot, snapshots alone lose 60 minutes and WAL loses 0 (a segment shipped exactly at minute 60). Late in the day (minute 1,432) snapshots lose almost 24 hours while WAL loses 2 minutes. The RPO of snapshot-only backups depends on luck; WAL makes it a guarantee.',
  }),
  parsonsEx({
    slug: 'parsons-recoverable-point',
    title: 'Compute the recoverable point',
    prompt: 'Arrange the lines into `recoverablePoint(failureAt, schedule)`.',
    lines: [
      'function recoverablePoint(failureAt, schedule) {',
      '  const snap = Math.floor(failureAt / schedule.snapshotEveryMs) * schedule.snapshotEveryMs;',
      '  let point = snap;',
      '  if (schedule.walShipEveryMs !== null) {',
      '    const wal = Math.floor(failureAt / schedule.walShipEveryMs) * schedule.walShipEveryMs;',
      '    point = Math.max(snap, wal);',
      '  }',
      '  return { point, lossMs: failureAt - point };',
      '}',
    ],
    distractors: ['  const snap = Math.ceil(failureAt / schedule.snapshotEveryMs) * schedule.snapshotEveryMs;'],
    hints: ['A backup that has not completed yet cannot be restored.'],
    explanation: 'Round down to the last completed snapshot, then, if WAL is shipped, to the last archived segment, and take the later one. The distractor rounds up, which "restores" from a snapshot that had not happened at the time of the failure.',
    skills: ['disaster-recovery'],
  }),
  spotEx({
    slug: 'spot-silent-gap',
    title: 'A restore that skips an hour',
    prompt: 'WAL segments cover `(0, 300]` and `(600, 900]`; segment `(300, 600]` was never archived. `restoreChain(backups, 800)` should throw `gap at 300`, but it returns a chain, and the restored database silently misses five minutes of orders. Click the buggy line.',
    code: code`
      function walFor(wal, covered, target) {
        const ids = [];
        for (const seg of [...wal].sort((a, b) => a.from - b.from)) {
          if (covered >= target) break;
          if (seg.to <= covered) continue;
          if (seg.from > covered) continue;
          ids.push(seg.id);
          covered = seg.to;
        }
        return ids;
      }`,
    bugLines: [6],
    hints: ['What should happen when the next segment starts after what you have?'],
    explanation: 'Line 6 skips a segment that starts after the covered point, but that is exactly a hole in the log. It must throw `gap at ` + covered. Skipping it here also leaves `covered` short of the target, which the function never checks, so the caller believes the chain reaches 800.',
    skills: ['debugging', 'disaster-recovery'],
  }),
  matchEx({
    slug: 'match-backup-kinds',
    title: 'Backup kinds',
    prompt: 'Match each kind of copy with what it gives you.',
    pairs: [
      ['Full snapshot', 'A complete copy at one moment'],
      ['Incremental backup', 'Only blocks changed since the last backup'],
      ['WAL or binlog archive', 'Every change, replayable to any second'],
      ['Logical dump', 'Portable SQL, slow to restore when large'],
      ['Streaming replica', 'Copies mistakes within seconds'],
    ],
    hints: ['Which one is not a backup at all?'],
    explanation: 'Snapshots and incrementals give restore points, the WAL archive fills the time between them, logical dumps are portable but slow, and a replica is availability, not recovery.',
  }),
  fillEx({
    slug: 'fill-3-2-1',
    title: 'The 3-2-1 rule',
    mode: 'text',
    prompt: 'Fill in the numbers (digits).',
    template: 'Keep ___ copies of the data, on ___ different kinds of storage, with ___ copy off-site.',
    blanks: [['3', 'three'], ['2', 'two'], ['1', 'one']],
    hints: ['The rule is named after the three numbers in order.'],
    explanation: 'Three copies survive one loss, two media types survive one storage system failing, and an off-site copy survives losing a site (or an attacker with production credentials, if it is immutable or in a separate account).',
  }),
  codeEx({
    slug: 'pitr-restore',
    title: 'Challenge: point-in-time restore on real SQLite',
    difficulty: 3,
    prompt:
      'Export `pitrRestore(db, baseRows, changeLog, targetTs)`. `db` is a real `node:sqlite` `DatabaseSync` whose tables already exist (their current contents are damaged). `baseRows` is the snapshot: `{ [table]: [rowObjects] }`. `changeLog` is `[{ ts, op, table, row }]` in log order, where `op` is `\'insert\'` (row has every column), `\'update\'` (row has `id` plus the columns to set) or `\'delete\'` (row has `id`).\n\n' +
      'Inside **one transaction** (`BEGIN` ... `COMMIT`):\n' +
      '1. Read the existing table names: `SELECT name FROM sqlite_master WHERE type = \'table\'`.\n' +
      '2. For each table in `baseRows` (key order): delete all its rows, then insert the snapshot rows.\n' +
      '3. Apply every change with `ts <= targetTs`, in log order.\n' +
      '4. Any table name not in step 1 must throw `Error(\'unknown table: \' + name)`. Only use table and column names you have validated (tables against step 1, columns against `/^[a-z_][a-z0-9_]*$/i`) and pass values as `?` parameters.\n\n' +
      'On any error, `ROLLBACK` (the database must be exactly as it was) and rethrow. Return the number of changes applied.',
    starter: S('pitrRestore(db, baseRows, changeLog, targetTs)'),
    solution: code`
      const IDENT = /^[a-z_][a-z0-9_]*$/i;

      function cols(row) {
        const names = Object.keys(row);
        for (const n of names) if (!IDENT.test(n)) throw new Error('bad column: ' + n);
        return names;
      }

      export function pitrRestore(db, baseRows, changeLog, targetTs) {
        const known = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name));
        const table = (name) => {
          if (!known.has(name)) throw new Error('unknown table: ' + name);
          return name;
        };
        const insert = (name, row) => {
          const names = cols(row);
          db.prepare('INSERT INTO ' + table(name) + ' (' + names.join(', ') + ') VALUES (' + names.map(() => '?').join(', ') + ')')
            .run(...names.map((n) => row[n]));
        };
        db.exec('BEGIN');
        try {
          for (const [name, rows] of Object.entries(baseRows)) {
            db.exec('DELETE FROM ' + table(name));
            for (const row of rows) insert(name, row);
          }
          let applied = 0;
          for (const c of changeLog) {
            if (c.ts > targetTs) continue;
            if (c.op === 'insert') insert(c.table, c.row);
            else if (c.op === 'update') {
              const names = cols(c.row).filter((n) => n !== 'id');
              db.prepare('UPDATE ' + table(c.table) + ' SET ' + names.map((n) => n + ' = ?').join(', ') + ' WHERE id = ?')
                .run(...names.map((n) => c.row[n]), c.row.id);
            } else if (c.op === 'delete') {
              db.prepare('DELETE FROM ' + table(c.table) + ' WHERE id = ?').run(c.row.id);
            } else throw new Error('unknown op: ' + c.op);
            applied++;
          }
          db.exec('COMMIT');
          return applied;
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      }
    `,
    tests: [
      t('restores to a point between changes', `${withSchema('CREATE TABLE orders(id INTEGER PRIMARY KEY, status TEXT, total INTEGER); CREATE TABLE customers(id INTEGER PRIMARY KEY, name TEXT);')}
        ${has('pitrRestore')}
        db.exec("INSERT INTO customers VALUES (1, 'Ana'), (9, 'junk')");
        const base = { orders: [{ id: 1, status: 'paid', total: 100 }, { id: 2, status: 'new', total: 50 }], customers: [{ id: 1, name: 'Ana' }] };
        const log = [
          { ts: 10, op: 'insert', table: 'orders', row: { id: 3, status: 'new', total: 75 } },
          { ts: 20, op: 'update', table: 'orders', row: { id: 2, status: 'paid' } },
          { ts: 30, op: 'delete', table: 'orders', row: { id: 1 } },
          { ts: 40, op: 'insert', table: 'customers', row: { id: 2, name: 'Bo' } },
        ];
        assert.equal(mod.pitrRestore(db, base, log, 25), 2);
        assert.deepStrictEqual(plain(db.prepare('SELECT * FROM orders ORDER BY id').all()), [
          { id: 1, status: 'paid', total: 100 }, { id: 2, status: 'paid', total: 50 }, { id: 3, status: 'new', total: 75 }]);
        assert.deepStrictEqual(plain(db.prepare('SELECT * FROM customers ORDER BY id').all()), [{ id: 1, name: 'Ana' }]);`),
      t('before and after every change', `${withSchema('CREATE TABLE orders(id INTEGER PRIMARY KEY, status TEXT, total INTEGER); CREATE TABLE customers(id INTEGER PRIMARY KEY, name TEXT);')}
        ${has('pitrRestore')}
        const base = { orders: [{ id: 1, status: 'paid', total: 100 }, { id: 2, status: 'new', total: 50 }], customers: [{ id: 1, name: 'Ana' }] };
        const log = [
          { ts: 10, op: 'insert', table: 'orders', row: { id: 3, status: 'new', total: 75 } },
          { ts: 20, op: 'update', table: 'orders', row: { id: 2, status: 'paid' } },
          { ts: 30, op: 'delete', table: 'orders', row: { id: 1 } },
          { ts: 40, op: 'insert', table: 'customers', row: { id: 2, name: 'Bo' } },
        ];
        assert.equal(mod.pitrRestore(db, base, log, 5), 0);
        assert.deepStrictEqual(plain(db.prepare('SELECT id, status FROM orders ORDER BY id').all()), [{ id: 1, status: 'paid' }, { id: 2, status: 'new' }]);
        assert.equal(mod.pitrRestore(db, base, log, 100), 4);
        assert.deepStrictEqual(plain(db.prepare('SELECT id, status FROM orders ORDER BY id').all()), [{ id: 2, status: 'paid' }, { id: 3, status: 'new' }]);
        assert.deepStrictEqual(plain(db.prepare('SELECT * FROM customers ORDER BY id').all()), [{ id: 1, name: 'Ana' }, { id: 2, name: 'Bo' }]);`),
      t('an unknown table rolls everything back', `${withSchema('CREATE TABLE orders(id INTEGER PRIMARY KEY, status TEXT, total INTEGER);')}
        ${has('pitrRestore')}
        db.exec("INSERT INTO orders VALUES (7, 'damaged', 0)");
        const base = { orders: [{ id: 1, status: 'paid', total: 100 }] };
        const log = [
          { ts: 10, op: 'insert', table: 'orders', row: { id: 2, status: 'new', total: 5 } },
          { ts: 15, op: 'insert', table: 'invoices', row: { id: 1, amount: 5 } },
        ];
        assert.throws(() => mod.pitrRestore(db, base, log, 20), /unknown table: invoices/);
        ${USABLE}
        assert.deepStrictEqual(plain(db.prepare('SELECT * FROM orders ORDER BY id').all()), [{ id: 7, status: 'damaged', total: 0 }]);
        assert.throws(() => mod.pitrRestore(db, { ghosts: [] }, [], 20), /unknown table: ghosts/);
        assert.equal(mod.pitrRestore(db, base, log, 12), 1, 'a target before the bad entry still works');
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 2);`),
    ],
    hints: ['Load the table names once, then validate every name before building SQL.', 'Build placeholders with `names.map(() => \'?\')`; never put values in the SQL string.', 'Wrap everything in try/catch with ROLLBACK, then rethrow.'],
    explanation: 'This is PITR in miniature: start from the snapshot, replay the log up to the target, and do it atomically so a bad log entry leaves no half-restored state. Identifiers cannot be bound as parameters, so they are checked against the real schema before they reach the SQL string; values always travel as parameters.',
    skills: ['disaster-recovery', 'sql-transactions'],
  }),
]);

// ---------- Lesson 2: DR tiers ----------

const drTiers = lesson('dr-tiers', 'DR tiers and failover drills', `
## Buying RTO and RPO

Disaster recovery (losing a whole region or account, not one machine) comes in tiers, each trading money for smaller numbers:

| Tier | What runs in the DR region | Typical RTO / RPO |
|---|---|---|
| Backup and restore | Nothing; backups are copied there | Hours / up to the backup interval |
| Pilot light | Replicated data, compute switched off | Tens of minutes / about a minute |
| Warm standby | A scaled-down full copy, running | Minutes / seconds |
| Active-active | Full capacity in both, serving | About zero / about zero (and the hardest consistency problems) |

Picking a tier is a **dominance** question first: an option that is more expensive *and* slower *and* loses more data than another is never right. The remaining options form a **Pareto frontier**, and the requirement plus the budget pick one point on it.

Failover time is more than promotion: detection, paging a human for manual steps, each runbook step, then the **DNS TTL** (clients and resolvers cache the old address). Replication lag at the moment of failover is lost data. Failing back later needs the old primary to catch up first. Split-brain protection (fencing tokens and leases) is owned by course 57 (Distributed Data, failover lesson): cite it rather than rebuild it.

### Worked example: is an option dominated?

\`\`\`js
const dominates = (a, b) =>
  a.cost <= b.cost && a.rtoMin <= b.rtoMin && a.rpoMin <= b.rpoMin &&      // no worse anywhere
  (a.cost < b.cost || a.rtoMin < b.rtoMin || a.rpoMin < b.rpoMin);          // better somewhere
\`\`\`

Line by line: an "old warm standby" at cost 3,500, RTO 20, RPO 1 is dominated by a warm standby at 3,000, 15 and 1: no worse on any axis and better on two. Drop it before discussing budgets. Course 54's \`decide\` filtered single options against requirements; dominance compares options against each other.

Drills (game days) turn guesses into measurements: run the runbook, time it, and record every step that failed.

### How this comes up in the interview

| Interviewer asks | What they listen for |
|---|---|
| "What if us-east goes away?" | A tier with numbers and a cost, not "we'd fail over" |
| "How do you know it works?" | Scheduled drills, measured RTO, runbook freshness |

### Common mistakes

- Proposing active-active for an RTO of one hour.
- Quoting failover time without detection, paging and DNS TTL.
- Never drilling, so the runbook references servers that no longer exist.
- Forgetting failback: the old region must catch up before traffic returns.
`, [
  quiz({
    slug: 'quiz-pilot-vs-warm',
    prompt: 'What is the main difference between a pilot-light and a warm-standby DR setup?',
    options: [
      'Warm standby already runs scaled-down compute; pilot light keeps data replicated but compute off',
      'Pilot light replicates data continuously; warm standby restores its database from nightly backups',
      'Warm standby serves half of production traffic at all times',
      'Pilot light is only for stateless services',
    ],
    answer: 0,
    hints: ['Which one has to boot servers during the failover?'],
    explanation: 'Both keep data replicated. Pilot light must start (and often scale) its compute during the incident, which is why its RTO is longer; warm standby is already running and only scales up.',
    skills: ['disaster-recovery'],
  }),
  flashcard({
    slug: 'card-dns-ttl',
    front: 'Why does the DNS TTL belong in your failover-time estimate?',
    back: 'Resolvers and clients cache the old address for up to the TTL (and some ignore it), so traffic keeps going to the dead region until caches expire. Lower the TTL before you need it, or use anycast or a global load balancer.',
    explanation: 'A 5-minute promotion behind a 1-hour TTL is a 1-hour outage for many clients.',
  }),
  stepsEx({
    slug: 'worked-dr-proposal',
    title: 'DR for a B2B SaaS on a budget',
    prompt: 'Interviewer: "We\'re a B2B SaaS. Contracts promise RPO 5 minutes and RTO 1 hour. We can spend about $1,500 a month on DR. What do you propose?" Options on the board: backup-restore ($300, RTO 480, RPO 1440), backup-pitr ($400, 240, 5), pilot-light ($1,200, 60, 1), warm-standby ($3,000, 15, 1), active-active ($9,000, 1, 0). Predict each step.',
    steps: [
      { text: 'Filter by the objectives first: RTO ≤ 60 and RPO ≤ 5.',
        question: 'Which options meet both?', options: ['Pilot light, warm standby and active-active', 'Only active-active', 'Backup-pitr and pilot light for every service'], answer: 0 },
      { text: 'Backup-pitr meets the RPO (WAL every 5 minutes) but restoring takes about 4 hours, so it misses the RTO. Three options remain.',
        question: 'With a $1,500 budget, which do you pick?', options: ['Pilot light', 'Warm standby', 'Active-active'], answer: 0 },
      { text: 'Pilot light: the database replicates continuously to the second region, the compute is defined as code but scaled to zero. RTO 60 is exactly the objective, so there is no slack.',
        question: 'What is the biggest risk in this choice?', options: ['RTO 60 has no margin: one slow step during boot blows the objective', 'RPO is too large', 'It costs too much'], answer: 0 },
      { text: 'Say the risk and the mitigation: pre-bake images, keep a minimal always-on instance for the most critical path, drill quarterly and measure the real RTO. If the drill shows 75 minutes, either raise the budget toward warm standby or renegotiate the RTO. Keep PITR backups too: replication does not protect against a bad migration.' },
    ],
    hints: ['Objectives filter, budget picks, then name the risk.'],
    explanation: 'The answer is a choice with numbers, a named weakness (no RTO margin), and a plan to measure it. Keeping backups alongside replication covers the mistakes that DR replication copies faithfully.',
    skills: ['disaster-recovery', 'cost-modeling'],
  }),
  fnEx({
    slug: 'dr-frontier',
    title: 'The DR Pareto frontier',
    prompt: 'Export `drFrontier(options)`. Each option is `{ name, cost, rtoMin, rpoMin }`. Option `a` dominates `b` when `a` is no worse on all three numbers and strictly better on at least one. Return the **names** of options that no other option dominates, sorted by `cost`, then `name`.',
    fn: 'drFrontier',
    cases: [
      [DR_OPTIONS],
      [[{ name: 'a', cost: 100, rtoMin: 60, rpoMin: 5 }, { name: 'b', cost: 100, rtoMin: 60, rpoMin: 5 }, { name: 'c', cost: 150, rtoMin: 60, rpoMin: 5 }]],
      [[{ name: 'x', cost: 10, rtoMin: 100, rpoMin: 1 }, { name: 'y', cost: 20, rtoMin: 50, rpoMin: 50 }, { name: 'z', cost: 30, rtoMin: 10, rpoMin: 100 }]],
    ].map((args) => ({ args, expect: frontierRef(...args) })),
    starter: S('drFrontier(options)'),
    solution: code`
      const dominates = (a, b) =>
        a.cost <= b.cost && a.rtoMin <= b.rtoMin && a.rpoMin <= b.rpoMin &&
        (a.cost < b.cost || a.rtoMin < b.rtoMin || a.rpoMin < b.rpoMin);

      export function drFrontier(options) {
        return options
          .filter((o) => !options.some((p) => dominates(p, o)))
          .sort((a, b) => a.cost - b.cost || (a.name < b.name ? -1 : 1))
          .map((o) => o.name);
      }
    `,
    hints: ['"No worse everywhere and better somewhere."', 'Two identical options do not dominate each other.'],
    explanation: 'The old warm standby is dominated and drops out; every other option is the best at something. Identical options both survive because neither is strictly better. The frontier is the honest list of real choices to discuss with the business.',
    skills: ['disaster-recovery', 'architecture-decisions'],
    reviewOf: ref(M, 'dr-tiers', 'dr-plan'),
  }),
  fnEx({
    slug: 'pick-dr-tier',
    title: 'The cheapest tier that meets the objectives',
    prompt: 'Export `pickDrTier(options, req)`. `req` is `{ rtoMin, rpoMin }`. Return the **name** of the cheapest option with `rtoMin <= req.rtoMin` and `rpoMin <= req.rpoMin` (ties by name), or `null` if none qualifies.',
    fn: 'pickDrTier',
    cases: [
      [DR_OPTIONS, { rtoMin: 60, rpoMin: 5 }],
      [DR_OPTIONS, { rtoMin: 600, rpoMin: 1440 }],
      [DR_OPTIONS, { rtoMin: 10, rpoMin: 1 }],
      [DR_OPTIONS, { rtoMin: 0, rpoMin: 0 }],
      [[{ name: 'b', cost: 5, rtoMin: 1, rpoMin: 1 }, { name: 'a', cost: 5, rtoMin: 1, rpoMin: 1 }], { rtoMin: 1, rpoMin: 1 }],
    ].map((args) => ({ args, expect: pickRef(...args) })),
    starter: S('pickDrTier(options, req)'),
    solution: code`
      export function pickDrTier(options, req) {
        let best = null;
        for (const o of options) {
          if (o.rtoMin > req.rtoMin || o.rpoMin > req.rpoMin) continue;
          if (!best || o.cost < best.cost || (o.cost === best.cost && o.name < best.name)) best = o;
        }
        return best ? best.name : null;
      }
    `,
    hints: ['Skip options that miss either objective.', "Keep options with `o.rtoMin <= req.rtoMin && o.rpoMin <= req.rpoMin`, sort the rest by cost and then name, and return the first name, or `null` when nothing is left."],
    explanation: 'An RTO of 10 minutes rules out pilot light and even warm standby (15 minutes), so the answer jumps to active-active at three times the cost. Requirements, not technology preferences, pick the tier; that is why you ask for the numbers before proposing.',
    skills: ['disaster-recovery'],
  }),
  fnEx({
    slug: 'failover-minutes',
    title: 'Failover time from a runbook',
    prompt: 'Export `failoverMinutes(runbook, dnsTtlMin)`. `runbook` is `{ detectMin, pageMin, steps: [{ name, min, manual }] }`. Steps run one after another. If **any** step is manual, a human must be paged once, adding `pageMin`. Return `{ detect, page, steps, dns, total }` with `steps` the sum of step minutes and `total` the sum of all four parts.',
    fn: 'failoverMinutes',
    cases: [
      [{ detectMin: 5, pageMin: 10, steps: [{ name: 'promote', min: 2, manual: true }, { name: 'scale-up', min: 8, manual: false }, { name: 'smoke-test', min: 5, manual: true }] }, 60],
      [{ detectMin: 2, pageMin: 15, steps: [{ name: 'promote', min: 1, manual: false }, { name: 'switch', min: 1, manual: false }] }, 1],
      [{ detectMin: 3, pageMin: 10, steps: [] }, 5],
    ].map((args) => ({ args, expect: failoverRef(...args) })),
    starter: S('failoverMinutes(runbook, dnsTtlMin)'),
    solution: code`
      export function failoverMinutes(runbook, dnsTtlMin) {
        const page = runbook.steps.some((s) => s.manual) ? runbook.pageMin : 0;
        const steps = runbook.steps.reduce((sum, s) => sum + s.min, 0);
        return { detect: runbook.detectMin, page, steps, dns: dnsTtlMin, total: runbook.detectMin + page + steps + dnsTtlMin };
      }
    `,
    hints: ['Paging happens at most once.', "`page` is `pageMin` when `steps.some((s) => s.manual)` and 0 otherwise; `steps` is the sum of every step's minutes; `dns` is the TTL; `total` adds detect, page, steps and dns."],
    explanation: 'The first runbook takes 15 minutes of actual work but 90 minutes in total, because of paging and a one-hour DNS TTL. Automating the manual steps removes the page, and lowering the TTL ahead of time removes most of the rest. The breakdown tells you which lever matters.',
    skills: ['disaster-recovery', 'reliability'],
  }),
  fnEx({
    slug: 'drill-gaps',
    title: 'What the game day found',
    prompt: "Export `drillGaps(drill, objectives)`. `drill` is `{ rtoMin, rpoMin, failedSteps, runbookAgeDays }` (measured during a DR drill); `objectives` is `{ rtoMin, rpoMin, maxRunbookAgeDays }`. Return an array, in this order: `'rto'` if the measured RTO exceeds the objective, `'rpo'` likewise, `'step:' + name` for each failed step (in order), and `'stale-runbook'` if the runbook is older than allowed.",
    fn: 'drillGaps',
    cases: [
      [{ rtoMin: 75, rpoMin: 2, failedSteps: ['restore-dns'], runbookAgeDays: 400 }, { rtoMin: 60, rpoMin: 5, maxRunbookAgeDays: 180 }],
      [{ rtoMin: 40, rpoMin: 1, failedSteps: [], runbookAgeDays: 30 }, { rtoMin: 60, rpoMin: 5, maxRunbookAgeDays: 180 }],
      [{ rtoMin: 60, rpoMin: 9, failedSteps: ['promote', 'warm-cache'], runbookAgeDays: 180 }, { rtoMin: 60, rpoMin: 5, maxRunbookAgeDays: 180 }],
    ].map((args) => ({ args, expect: drillRef(...args) })),
    starter: S('drillGaps(drill, objectives)'),
    solution: code`
      export function drillGaps(drill, objectives) {
        const gaps = [];
        if (drill.rtoMin > objectives.rtoMin) gaps.push('rto');
        if (drill.rpoMin > objectives.rpoMin) gaps.push('rpo');
        for (const s of drill.failedSteps) gaps.push('step:' + s);
        if (drill.runbookAgeDays > objectives.maxRunbookAgeDays) gaps.push('stale-runbook');
        return gaps;
      }
    `,
    hints: ['Exactly at the objective is not a gap.'],
    explanation: 'A drill is valuable precisely when it fails: a measured 75-minute RTO against a 60-minute promise is a finding you can fix before a real disaster. Tracking runbook age catches the slow rot of runbooks that reference systems which no longer exist.',
    skills: ['disaster-recovery', 'reliability'],
  }),
  writtenEx({
    slug: 'written-dr-proposal',
    title: 'Mock answer: propose DR on a budget',
    difficulty: 2,
    prompt: 'Interviewer: **"We\'re a B2B SaaS on one cloud region. Enterprise contracts now require RPO 5 minutes and RTO 1 hour, and finance says about $1,500 a month. Propose our disaster recovery."** Write your spoken answer (8 to 12 sentences).',
    starter: 'Objectives and what they rule out:\n\nChosen tier and why:\n\nFailover time breakdown:\n\nRisks and how we will measure:\n\nWhat backups still cover:\n',
    solution:
      'I would start from the two numbers: RPO 5 minutes rules out nightly backups alone, and RTO 1 hour rules out restoring a large database from backups, which takes hours. Of the tiers, pilot light fits: the database replicates continuously to a second region (about a minute of lag), and the application tier is defined as code but scaled to zero, for roughly $1,200 a month. Warm standby would give about 15 minutes of RTO but costs about twice the budget; active-active would add multi-region write problems nobody asked for. The failover budget is detection (5 minutes, alerting on regional health), paging (10), promoting the replica and booting compute (about 20), smoke tests (5), and DNS: I would lower the TTL to 60 seconds now, not during the incident. That adds up to about 45 minutes, so there is some margin, but booting compute is the risky part, so I would pre-bake images and keep one small always-on instance. Replication lag is our RPO in a regional failure; I would alert if lag exceeds a minute. I would still keep PITR backups with WAL shipping, in a separate account, because replication copies a bad migration instantly. Finally, a quarterly game day measures the real RTO; if it comes in over an hour, we either fund warm standby or renegotiate.',
    rubric: rubric([
      ['mid-numbers', 'Mid bar: uses both objectives to rule options in or out, with numbers.'],
      ['mid-tier', 'Mid bar: picks a tier and states its cost against the budget.'],
      ['mid-backups', 'Mid bar: keeps backups or PITR in addition to replication, and says why.'],
      ['senior-breakdown', 'Senior bar: breaks failover time into detection, paging, steps and DNS TTL, and acts on the largest part.'],
      ['senior-measure', 'Senior bar: proposes drills that measure the real RTO and a decision if the drill misses.'],
      ['senior-not-overbuilt', 'Senior bar: explains why the more expensive tiers are not justified here.'],
    ]),
    hints: ['Numbers rule options out; budget picks; drills verify.'],
    explanation: 'The mid answer picks a sensible tier. The senior answer shows the failover arithmetic, says what would change the decision, and refuses to over-build. Interviewers often push next on failback and on how you would know the plan works.',
    skills: ['disaster-recovery', 'cost-modeling'],
  }),
  outputEx({
    slug: 'output-dominated',
    title: 'Which options are dominated?',
    code: code`
      const opts = [
        { name: 'pilot', cost: 1200, rto: 60, rpo: 1 },
        { name: 'warm', cost: 3000, rto: 15, rpo: 1 },
        { name: 'old-warm', cost: 3500, rto: 20, rpo: 1 },
        { name: 'pitr', cost: 400, rto: 240, rpo: 5 },
      ];
      const dom = (a, b) => a.cost <= b.cost && a.rto <= b.rto && a.rpo <= b.rpo && (a.cost < b.cost || a.rto < b.rto || a.rpo < b.rpo);
      for (const o of opts) {
        const by = opts.filter((p) => dom(p, o)).map((p) => p.name);
        console.log(o.name, by.length ? 'dominated by ' + by.join(',') : 'on the frontier');
      }`,
    hints: ['Compare old-warm with warm on all three numbers.'],
    explanation: 'Only `old-warm` is dominated: `warm` is cheaper, faster and loses no more data. Every other option wins on at least one axis, so each is a legitimate choice for some requirement and budget.',
  }),
  parsonsEx({
    slug: 'parsons-pick-tier',
    title: 'Pick the cheapest qualifying tier',
    prompt: 'Arrange the lines into `pickDrTier(options, req)`.',
    lines: [
      'function pickDrTier(options, req) {',
      '  let best = null;',
      '  for (const o of options) {',
      '    if (o.rtoMin > req.rtoMin || o.rpoMin > req.rpoMin) continue;',
      '    if (!best || o.cost < best.cost || (o.cost === best.cost && o.name < best.name)) best = o;',
      '  }',
      '  return best ? best.name : null;',
      '}',
    ],
    distractors: ['    if (o.rtoMin < req.rtoMin || o.rpoMin < req.rpoMin) continue;'],
    hints: ['Filter first, then keep the cheapest.'],
    explanation: 'Options that miss either objective are skipped, and the rest compete on cost with a name tie-break. The distractor skips the options that are better than required, keeping only the ones that miss.',
    skills: ['disaster-recovery'],
  }),
  spotEx({
    slug: 'spot-page-per-step',
    title: 'Failover estimate too pessimistic',
    prompt: 'A runbook has detection 5, paging 10, and two manual steps of 2 and 5 minutes; DNS TTL is 1 minute. The estimate should be 23 minutes, but the function returns 33. Click the buggy line.',
    code: code`
      function failoverTotal(runbook, ttl) {
        let total = runbook.detectMin;
        for (const s of runbook.steps) {
          total += s.min;
          if (s.manual) total += runbook.pageMin;
        }
        return total + ttl;
      }`,
    bugLines: [5],
    hints: ['How many times do you page the on-call engineer?'],
    explanation: 'Line 5 adds the paging delay for every manual step, but once a human is paged they stay on the incident. Paging belongs outside the loop, added once when any step is manual: 5 + 10 + 7 + 1 = 23.',
    skills: ['debugging', 'disaster-recovery'],
  }),
  matchEx({
    slug: 'match-dr-tiers',
    title: 'DR tiers',
    prompt: 'Match each DR tier with its description.',
    pairs: [
      ['Backup and restore', 'Hours to recover, cheapest'],
      ['Pilot light', 'Data replicated, compute switched off'],
      ['Warm standby', 'Scaled-down copy already running'],
      ['Active-active', 'Both regions serve, near-zero RTO'],
    ],
    hints: ['How much is already running in the DR region?'],
    explanation: 'Each tier runs more in the second region than the previous one, which is what buys the smaller RTO, and what costs more money and complexity.',
  }),
  fnEx({
    slug: 'dr-plan',
    title: 'Challenge: a DR plan with reasons',
    difficulty: 3,
    prompt:
      'Export `drPlan(options, req, budget)`. Options are `{ name, cost, rtoMin, rpoMin }`; `req` is `{ rtoMin, rpoMin }`.\n\n' +
      '1. An option is **dominated** if another option is no worse on cost, RTO and RPO and strictly better on at least one.\n' +
      '2. An option is **acceptable** if it is not dominated, meets both objectives, and costs `<= budget`.\n' +
      '3. `choice` is the name of the cheapest acceptable option (ties by name), or `null`.\n' +
      "4. `rejected` lists every other option, sorted by name, as `{ name, reasons }` where `reasons` contains, in this order, whichever apply: `'dominated'`, `'misses-rto'`, `'misses-rpo'`, `'over-budget'`. If none apply, use `['costlier']`.\n\n" +
      'Return `{ choice, rejected }`.',
    fn: 'drPlan',
    cases: [
      [DR_OPTIONS, { rtoMin: 60, rpoMin: 5 }, 1500],
      [DR_OPTIONS, { rtoMin: 30, rpoMin: 5 }, 1500],
      [DR_OPTIONS, { rtoMin: 600, rpoMin: 1440 }, 10000],
      [[{ name: 'a', cost: 10, rtoMin: 5, rpoMin: 5 }, { name: 'b', cost: 10, rtoMin: 5, rpoMin: 5 }], { rtoMin: 5, rpoMin: 5 }, 10],
    ].map((args) => ({ args, expect: drPlanRef(...args) })),
    starter: S('drPlan(options, req, budget)'),
    solution: code`
      const dominates = (a, b) =>
        a.cost <= b.cost && a.rtoMin <= b.rtoMin && a.rpoMin <= b.rpoMin &&
        (a.cost < b.cost || a.rtoMin < b.rtoMin || a.rpoMin < b.rpoMin);

      export function drPlan(options, req, budget) {
        const dominated = (o) => options.some((p) => dominates(p, o));
        const ok = (o) => !dominated(o) && o.rtoMin <= req.rtoMin && o.rpoMin <= req.rpoMin && o.cost <= budget;
        let choice = null;
        for (const o of options) {
          if (ok(o) && (!choice || o.cost < choice.cost || (o.cost === choice.cost && o.name < choice.name))) choice = o;
        }
        const rejected = options
          .filter((o) => !choice || o.name !== choice.name)
          .sort((a, b) => (a.name < b.name ? -1 : 1))
          .map((o) => {
            const reasons = [];
            if (dominated(o)) reasons.push('dominated');
            if (o.rtoMin > req.rtoMin) reasons.push('misses-rto');
            if (o.rpoMin > req.rpoMin) reasons.push('misses-rpo');
            if (o.cost > budget) reasons.push('over-budget');
            return { name: o.name, reasons: reasons.length ? reasons : ['costlier'] };
          });
        return { choice: choice ? choice.name : null, rejected };
      }
    `,
    hints: ['Reuse the dominance test from the frontier drill.', 'Collect every reason that applies, not just the first.', 'An acceptable option that lost on price gets `costlier`.'],
    explanation: 'The output is the shape of a good DR recommendation: one choice and a reason for every option you did not pick. With RTO 30 and a $1,500 budget there is no choice at all, and the rejected list says exactly why (pilot light misses the RTO, warm standby is over budget), which is the conversation to have with the business.',
    skills: ['disaster-recovery', 'architecture-decisions'],
  }),
]);

export default module_(M, 'Backups & Disaster Recovery', [rpoRto, drTiers]);
