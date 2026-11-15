import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, rubric } from './_pa.mjs';

const M = 'deploy-safety';

// ---------- build-time references ----------
function cacheFormatRef(entries, readers) {
  const crashes = [];
  const misses = {};
  for (const r of readers) {
    misses[r.id] = 0;
    for (const e of entries) {
      if (r.reads.includes(e.fmt)) continue;
      if (r.onUnknown === 'crash') crashes.push({ reader: r.id, key: e.key });
      else misses[r.id]++;
    }
  }
  return { crashes, misses };
}
const r1 = (x) => Math.round(x * 10) / 10;
function mobileRef(clients, minSupported) {
  let broken = 0;
  let blocked = 0;
  for (const c of clients) {
    if (c.version < minSupported) blocked += c.share;
    else if (c.readsField) broken += c.share;
  }
  return { brokenShare: r1(broken), blockedShare: r1(blocked), safe: r1(broken) === 0 };
}
function mustReadRef(releases, now, maxAgeDays) {
  const start = now - maxAgeDays;
  const out = [];
  for (let i = 0; i < releases.length; i++) {
    const next = i + 1 < releases.length ? releases[i + 1].at : null;
    if (releases[i].at <= now && (next === null || next > start)) out.push(releases[i].version);
  }
  return out;
}
function deriveEdgesRef(changes) {
  const of = (kind, field) => changes.filter((c) => c.kind === kind && c.field === field).map((c) => c.id);
  return changes.map((c) => {
    let after = [];
    if (c.kind === 'write' || c.kind === 'read') after = after.concat(of('expand', c.field));
    if (c.kind === 'read') after = after.concat(of('write', c.field));
    if (c.kind === 'stop-write') after = after.concat(of('stop-read', c.field));
    if (c.kind === 'contract') after = after.concat(of('stop-read', c.field), of('stop-write', c.field));
    return { id: c.id, after: [...new Set(after)].sort() };
  });
}
function checkStateRef(active, needs) {
  const violations = [];
  for (const cap of [...active].sort()) for (const dep of needs[cap] ?? []) if (!active.includes(dep)) violations.push({ cap, missing: dep });
  return violations;
}
function rollbackRef(applied, changes, target) {
  if (!applied.includes(target)) return [];
  const doomed = new Set([target]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const c of changes) {
      if (!doomed.has(c.id) && applied.includes(c.id) && c.after.some((d) => doomed.has(d))) {
        doomed.add(c.id);
        grew = true;
      }
    }
  }
  return [...applied].reverse().filter((id) => doomed.has(id));
}

// ---------- Lesson 1: mixed-version fleets ----------

const mixedVersions = lesson('mixed-versions', 'Mixed-version fleets and compatibility windows', `
## Two versions are always running

A rolling deploy replaces instances a few at a time, so for minutes (or hours, with a slow canary) **version N and version N+1 serve traffic together**. They read and write the same database rows, queue messages and cache entries. A rollback reverses the direction. And a mobile app installed months ago is a version that never leaves. Course 45 (Deployment & Operations) taught the rollout mechanics: surge, canaries, blue-green. This lesson is about the architecture that makes those mechanics safe.

Two directions matter:

- **Backward compatible**: new code can read what old code wrote.
- **Forward compatible**: old code can read what new code writes. You need this for the rollout window, for rollbacks, and for every old client.

Course 56 (Architecture Decisions, contracts lesson) owns the schema-compatibility checker itself. Here the checker is **given** as a function \`compatible(writerSchema, readerSchema)\`, and the work is applying it to a whole fleet over time.

### Worked example: a compatibility matrix

\`\`\`js
function compatMatrix(versions, compatible) {
  const broken = [];
  for (const w of versions) {              // every version that may write
    for (const r of versions) {            // every version that may read it
      if (w.id !== r.id && !compatible(w.schema, r.schema)) broken.push([w.id, r.id]);
    }
  }
  return broken;
}
\`\`\`

Line by line: during a rollout every live version is both a writer and a reader, so you check each ordered pair. A pair \`['v4', 'v5']\` means "v5 cannot read what v4 writes". If v5 *requires* a new \`currency\` field, v4's events break it, so the fix is a tolerant v5 reader first and a required field only later.

Stored data stretches the window. A queue that retains messages for 7 days, a cache with a long TTL, or an event store means data from **older** versions is still being read long after the deploy finished. Deploy is also not release: a feature flag (course 45) can ship code dark, but the data format change is live the moment any instance writes it.

### How this comes up in the interview

| Interviewer asks | What they listen for |
|---|---|
| "How do you deploy this schema/API change?" | Both directions of compatibility, and an order of releases |
| "What about the iOS app?" | Old clients as a permanent mixed version; a supported-version floor |
| "Can you roll back?" | Forward compatibility of anything the new version already wrote |

### Common mistakes

- Checking only backward compatibility, then discovering on rollback that old code cannot read new rows.
- Treating the deploy window as minutes when queues, caches, and backups keep old formats alive for days.
- Changing a serialized cache format in place, so old instances crash on entries written by new ones (version the key, or treat unknown formats as a miss).
- Forgetting mobile clients: you cannot roll them forward on your schedule.
`, [
  quiz({
    slug: 'quiz-both-directions',
    prompt: 'An orders service is rolling from v4 to v5 behind a load balancer. Both versions read and write the same tables and queue. Which compatibility does the change need?',
    options: [
      'Both: v5 must read what v4 wrote, and v4 must read what v5 writes',
      'Only backward: v5 must read what v4 wrote',
      'Only forward: v4 must read what v5 writes',
      'Neither: sticky sessions on the load balancer keep each user on one version',
    ],
    answer: 0,
    hints: ['During the rollout, who reads rows written by whom?'],
    explanation: 'Mixed fleets share data in both directions: a v4 instance can pick up a message a v5 instance wrote a second earlier, and vice versa. Sticky sessions do not help, because background workers, queues and the database are shared by every version.',
    skills: ['deployment'],
  }),
  flashcard({
    slug: 'card-backward-forward',
    front: 'Backward versus forward compatibility: which is which, and which situations need each?',
    back: '**Backward**: new code reads data written by old code. **Forward**: old code reads data written by new code. A rolling deploy needs both; a rollback and every old mobile client need forward compatibility.',
    explanation: 'Name both directions out loud when you propose a change. Most broken deploys only checked one.',
  }),
  stepsEx({
    slug: 'worked-required-field',
    title: 'Adding a required field to an event',
    prompt: 'Interviewer: "We want `OrderPlaced` events to carry a required `currency`. Three services consume them, the queue keeps events for 3 days, and we deploy with rolling updates. How do you ship it?" Predict each step.',
    steps: [
      { text: 'The naive plan: in one release, producers start sending `currency` and consumers reject events without it.',
        question: 'During the rollout, which pair breaks first?', options: ['A new consumer reading an event from an old producer', 'An old consumer reading an event from a new producer', 'Nothing, if the rollout takes under ten minutes'], answer: 0 },
      { text: 'Old producers keep emitting events without `currency` until their instances are replaced, and the queue still holds 3 days of old events. New consumers reject all of them.',
        question: 'What should the first release contain?', options: ['Consumers that accept a missing currency and default it from the account', 'Producers that stop sending the total', 'A schema registry in front of the queue that rejects every old-format message'], answer: 0 },
      { text: 'Release 1: tolerant consumers (missing currency means "use the account currency"). Release 2: producers write `currency`. Both releases are safe in either direction.',
        question: 'When can consumers start requiring the field?', options: ['After every producer writes it and the last old event has aged out of the 3-day retention', 'As soon as release 2 finishes deploying', 'Never; required fields cannot be added'], answer: 0 },
      { text: 'Release 3, at least 3 days after release 2 is complete: consumers require `currency`. Rolling back release 3 is safe; rolling back release 2 is safe because consumers still tolerate the old shape. Say the retention number out loud: it sets the minimum wait.' },
    ],
    hints: ['Readers that tolerate both shapes come first.'],
    explanation: 'Every intermediate state must have compatible writers and readers, including data that is still stored. Splitting the change into tolerate, write, then require makes each release independently deployable and reversible.',
    skills: ['deployment', 'system-design'],
  }),
  codeEx({
    slug: 'compat-matrix',
    title: 'Which version pairs break?',
    prompt:
      'During a rollout every live version both writes and reads shared data. Export `compatMatrix(versions, compatible)`.\n\n' +
      '- `versions`: `[{ id, schema }]`, the versions that coexist.\n' +
      '- `compatible(writerSchema, readerSchema)` is **given** (it is course 56\'s schema-compatibility checker; do not write your own). It returns true when a reader with `readerSchema` can read data written with `writerSchema`.\n\n' +
      'Return every ordered pair `[writerId, readerId]` (with `writerId !== readerId`) where `compatible` returns false. Order: writers in input order on the outside, readers in input order inside.',
    starter: S('compatMatrix(versions, compatible)'),
    solution: code`
      export function compatMatrix(versions, compatible) {
        const broken = [];
        for (const w of versions) {
          for (const r of versions) {
            if (w.id !== r.id && !compatible(w.schema, r.schema)) broken.push([w.id, r.id]);
          }
        }
        return broken;
      }
    `,
    tests: [
      t('a required field breaks old writers', `${has('compatMatrix')}
        const compatible = (w, r) => r.requires.every((f) => w.fields.includes(f));
        const v4 = { id: 'v4', schema: { fields: ['id', 'total'], requires: ['id', 'total'] } };
        const v5 = { id: 'v5', schema: { fields: ['id', 'total', 'currency'], requires: ['id', 'total', 'currency'] } };
        assert.deepStrictEqual(mod.compatMatrix([v4, v5], compatible), [['v4', 'v5']]);`),
      t('a tolerant reader fixes it', `${has('compatMatrix')}
        const compatible = (w, r) => r.requires.every((f) => w.fields.includes(f));
        const v4 = { id: 'v4', schema: { fields: ['id', 'total'], requires: ['id', 'total'] } };
        const v5 = { id: 'v5', schema: { fields: ['id', 'total', 'currency'], requires: ['id', 'total'] } };
        assert.deepStrictEqual(mod.compatMatrix([v4, v5], compatible), []);`),
      t('three versions, writer first in each pair', `${has('compatMatrix')}
        const calls = [];
        const compatible = (w, r) => { calls.push(w.n + '>' + r.n); return r.requires.every((f) => w.fields.includes(f)); };
        const vs = [
          { id: 'a', schema: { n: 'a', fields: ['x'], requires: ['x'] } },
          { id: 'b', schema: { n: 'b', fields: ['x', 'y'], requires: ['y'] } },
          { id: 'c', schema: { n: 'c', fields: ['y'], requires: ['y'] } },
        ];
        assert.deepStrictEqual(mod.compatMatrix(vs, compatible), [['a', 'b'], ['a', 'c'], ['c', 'a']]);
        assert.ok(calls.includes('a>b'), 'call compatible(writer.schema, reader.schema)');
        assert.ok(!calls.includes('a>a'), 'skip a version paired with itself');`),
    ],
    hints: ['Two nested loops over the same list.', 'Skip pairs where writer and reader are the same version.'],
    explanation: 'The matrix is the whole rollout window at once: every live version may read anything any other live version wrote. Taking the checker as a given function keeps one source of truth for "compatible" (course 56) and puts the fleet-level reasoning here.',
    skills: ['deployment'],
    reviewOf: ref(M, 'mixed-versions', 'deploy-window-check'),
  }),
  fnEx({
    slug: 'cache-format-safe',
    title: 'Cache poisoning across versions',
    prompt:
      'A shared cache holds serialized entries, each tagged with the format version that wrote it. Export `cacheFormatSafe(entries, readers)`.\n\n' +
      '- `entries`: `[{ key, fmt }]`\n' +
      "- `readers`: `[{ id, reads: [formats it can parse], onUnknown: 'miss' | 'crash' }]`\n\n" +
      'Return `{ crashes, misses }`. `crashes` lists `{ reader, key }` for every entry a `\'crash\'` reader cannot parse (readers in input order, then entries in input order). `misses` maps **every** reader id to the number of entries it cannot parse when its `onUnknown` is `\'miss\'` (0 for crash readers and for readers that can parse everything).',
    fn: 'cacheFormatSafe',
    cases: [
      [[{ key: 'cart:1', fmt: 1 }, { key: 'cart:2', fmt: 2 }], [{ id: 'v7', reads: [1], onUnknown: 'crash' }, { id: 'v8', reads: [1, 2], onUnknown: 'crash' }]],
      [[{ key: 'cart:1', fmt: 1 }, { key: 'cart:2', fmt: 2 }, { key: 'cart:3', fmt: 2 }], [{ id: 'v7', reads: [1], onUnknown: 'miss' }, { id: 'v8', reads: [2], onUnknown: 'miss' }]],
      [[{ key: 'p:1', fmt: 3 }], [{ id: 'a', reads: [1, 2], onUnknown: 'crash' }, { id: 'b', reads: [1, 2], onUnknown: 'miss' }, { id: 'c', reads: [3], onUnknown: 'crash' }]],
      [[], [{ id: 'v1', reads: [1], onUnknown: 'crash' }]],
    ].map((args) => ({ args, expect: cacheFormatRef(...args) })),
    starter: S('cacheFormatSafe(entries, readers)'),
    solution: code`
      export function cacheFormatSafe(entries, readers) {
        const crashes = [];
        const misses = {};
        for (const r of readers) {
          misses[r.id] = 0;
          for (const e of entries) {
            if (r.reads.includes(e.fmt)) continue;
            if (r.onUnknown === 'crash') crashes.push({ reader: r.id, key: e.key });
            else misses[r.id]++;
          }
        }
        return { crashes, misses };
      }
    `,
    hints: ['Initialize every reader\'s miss count to 0 first.', 'An entry is fine for a reader when `reads` includes its `fmt`.'],
    explanation: 'A crash reader turns one new-format entry into errors on every old instance that touches the key, which is how a deploy "poisons" a shared cache. Readers that treat unknown formats as a miss degrade to a database read instead, and putting the format in the cache key avoids the collision entirely.',
    skills: ['deployment', 'caching'],
  }),
  fnEx({
    slug: 'mobile-breakage',
    title: 'Months-old mobile clients',
    prompt:
      'You want to remove a response field. Export `mobileBreakage(clients, minSupported)`.\n\n' +
      '- `clients`: `[{ version, share, readsField }]`, where `share` is the percentage of API traffic from that app version and `readsField` says whether that version uses the field.\n' +
      '- `minSupported` is the output of the client-version policy from course 56 (gateway-versioning lesson), given here as a number. The gateway already answers older versions with an "please upgrade" response.\n\n' +
      'Return `{ brokenShare, blockedShare, safe }`: `blockedShare` sums shares of versions below `minSupported`; `brokenShare` sums shares of supported versions that read the field. Round both to one decimal (`Math.round(x * 10) / 10`). `safe` is true when `brokenShare` is 0.',
    fn: 'mobileBreakage',
    cases: [
      [[{ version: 40, share: 3.5, readsField: true }, { version: 41, share: 12.25, readsField: true }, { version: 42, share: 84.25, readsField: false }], 41],
      [[{ version: 40, share: 3.5, readsField: true }, { version: 41, share: 12.25, readsField: true }, { version: 42, share: 84.25, readsField: false }], 42],
      [[{ version: 7, share: 60, readsField: false }, { version: 8, share: 40, readsField: false }], 1],
      [[{ version: 3, share: 0.15, readsField: true }, { version: 4, share: 99.85, readsField: false }], 3],
    ].map((args) => ({ args, expect: mobileRef(...args) })),
    starter: S('mobileBreakage(clients, minSupported)'),
    solution: code`
      export function mobileBreakage(clients, minSupported) {
        let broken = 0;
        let blocked = 0;
        for (const c of clients) {
          if (c.version < minSupported) blocked += c.share;
          else if (c.readsField) broken += c.share;
        }
        const round = (x) => Math.round(x * 10) / 10;
        return { brokenShare: round(broken), blockedShare: round(blocked), safe: round(broken) === 0 };
      }
    `,
    hints: ['Unsupported versions are already blocked, so they cannot break further.', 'Round at the end, not per client.'],
    explanation: 'The version floor is a policy decision made elsewhere (course 56); this drill reads its consequence. With a floor of 41, 12.3% of traffic still reads the field, so removing it breaks real users. Raising the floor to 42 makes the removal safe but blocks 15.8% of traffic behind an upgrade screen, which is a product decision, not an engineering one.',
    skills: ['deployment', 'http-semantics'],
  }),
  fnEx({
    slug: 'must-read',
    title: 'Versions whose data is still around',
    prompt:
      'Queues, caches and outboxes keep old data after a deploy. Export `mustRead(releases, now, maxAgeDays)`.\n\n' +
      '- `releases`: `[{ version, at }]` sorted by `at` (days). A version is live from its `at` until the next release\'s `at` (the last one stays live).\n' +
      '- Data lives at most `maxAgeDays`.\n\n' +
      'Return the versions whose live interval overlaps the window `[now - maxAgeDays, now]`, in release order: a version qualifies when `at <= now` and its next release is after `now - maxAgeDays` (or it has no next release). Readers deployed now must still parse all of them.',
    fn: 'mustRead',
    cases: [
      [[{ version: 'v1', at: 0 }, { version: 'v2', at: 10 }, { version: 'v3', at: 20 }, { version: 'v4', at: 28 }], 30, 7],
      [[{ version: 'v1', at: 0 }, { version: 'v2', at: 10 }, { version: 'v3', at: 20 }, { version: 'v4', at: 28 }], 30, 14],
      [[{ version: 'v1', at: 0 }, { version: 'v2', at: 10 }, { version: 'v3', at: 23 }], 30, 7],
      [[{ version: 'v1', at: 0 }, { version: 'v2', at: 40 }], 30, 0],
      [[{ version: 'a', at: 5 }], 30, 90],
    ].map((args) => ({ args, expect: mustReadRef(...args) })),
    starter: S('mustRead(releases, now, maxAgeDays)'),
    solution: code`
      export function mustRead(releases, now, maxAgeDays) {
        const start = now - maxAgeDays;
        const out = [];
        for (let i = 0; i < releases.length; i++) {
          const next = i + 1 < releases.length ? releases[i + 1].at : null;
          if (releases[i].at <= now && (next === null || next > start)) out.push(releases[i].version);
        }
        return out;
      }
    `,
    hints: ['A version stops writing when the next one is released.', 'Releases scheduled after `now` have written nothing yet.'],
    explanation: 'With a 14-day retention, data from v2 (live until day 20) is still in the queue on day 30, so "N and N-1" is not enough: the reader must handle three formats. The retention of every store that holds serialized data sets the real compatibility window.',
    skills: ['deployment'],
  }),
  outputEx({
    slug: 'output-cache-readers',
    title: 'Who can read the cache?',
    code: code`
      const entries = [{ key: 'cart:1', fmt: 1 }, { key: 'cart:2', fmt: 2 }, { key: 'cart:3', fmt: 2 }];
      const readers = [{ id: 'v7', reads: [1] }, { id: 'v8', reads: [1, 2] }];
      for (const r of readers) {
        const bad = entries.filter((e) => !r.reads.includes(e.fmt)).map((e) => e.key);
        console.log(r.id, bad.length ? 'cannot read ' + bad.join(',') : 'ok');
      }`,
    hints: ['v7 only parses format 1.'],
    explanation: 'v7 cannot read the two format-2 entries that v8 instances wrote, while v8 reads both formats. If v7 crashes on unknown formats, every cart that a v8 instance touched breaks for the half of the fleet still on v7.',
  }),
  parsonsEx({
    slug: 'parsons-compat-matrix',
    title: 'Build the compatibility matrix',
    prompt: 'Arrange the lines into `compatMatrix(versions, compatible)`: writers on the outside, readers inside, skipping self-pairs.',
    lines: [
      'function compatMatrix(versions, compatible) {',
      '  const broken = [];',
      '  for (const w of versions) {',
      '    for (const r of versions) {',
      '      if (w.id !== r.id && !compatible(w.schema, r.schema)) broken.push([w.id, r.id]);',
      '    }',
      '  }',
      '  return broken;',
      '}',
    ],
    distractors: ['      if (w.id !== r.id && !compatible(r.schema, w.schema)) broken.push([w.id, r.id]);'],
    hints: ['`compatible` takes the writer schema first.'],
    explanation: 'The writer loop is outside so pairs come out grouped by writer, and the check skips a version paired with itself. The distractor swaps the arguments, which asks the opposite question: can the writer read the reader\'s data.',
    skills: ['deployment'],
  }),
  spotEx({
    slug: 'spot-newer-format',
    title: 'Newer formats slip through',
    prompt: 'Reader `v7` has `reads: [1]` and `onUnknown: \'crash\'`. The cache holds an entry with `fmt: 2`, yet `crashes` comes back empty and v7 crashes in production. Click the buggy line.',
    code: code`
      function crashes(entries, readers) {
        const out = [];
        for (const r of readers) {
          if (r.onUnknown !== 'crash') continue;
          for (const e of entries) {
            if (e.fmt >= Math.min(...r.reads)) continue;
            out.push({ reader: r.id, key: e.key });
          }
        }
        return out;
      }`,
    bugLines: [6],
    hints: ['Can a reader that knows format 1 parse format 2?'],
    explanation: 'Line 6 treats every format newer than the reader\'s oldest known format as readable, which is exactly backwards: old code cannot parse formats invented after it. The check must be `r.reads.includes(e.fmt)`.',
    skills: ['debugging', 'caching'],
  }),
  matchEx({
    slug: 'match-change-sequence',
    title: 'Change to safe sequence',
    prompt: 'Match each change with the sequence that keeps a mixed-version fleet working.',
    pairs: [
      ['Add an optional response field', 'Safe in any deploy order'],
      ['Make a reader require a new field', 'Ship every writer of the field first'],
      ['Stop writing a field', 'Remove every reader of it first'],
      ['Add a new enum value', 'Teach readers to tolerate unknown values first'],
      ['Change a serialized cache format', 'Version the cache key or miss on unknown'],
    ],
    hints: ['Who must be ready before the change becomes visible?'],
    explanation: 'Every rule has the same shape: the side that would break is changed first. Additive optional changes are the only ones safe in any order.',
  }),
  quiz({
    slug: 'quiz-senior-remove-field',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "How would you remove the `legacy_total` field from the order API?" Which answer is strongest?',
    options: [
      'Stop reading it in our own clients first, wait until old app versions fall under the support floor, then stop sending it.',
      'Remove it in one release. The rolling deploy takes ten minutes, so the mixed-version window is too short to matter.',
      'First put a GraphQL federation layer, a schema registry and field-usage tracing in front of every service, then remove fields there.',
      'Never remove it. Removing fields always risks breaking someone, and the payload cost is too small to care.',
    ],
    answer: 0,
    hints: ['Who reads the field, and for how long will they exist?'],
    explanation: 'The strong answer sequences the change around the readers that would break, including clients you cannot upgrade. The one-release answer ignores old mobile versions and rollbacks; the federation answer adds infrastructure nobody asked for; "never remove" gives up on evolution instead of managing it.',
    skills: ['deployment'],
  }),
  codeEx({
    slug: 'deploy-window-check',
    title: 'Challenge: check a whole rollout plan',
    difficulty: 3,
    prompt:
      'Export `deployWindowCheck(plan, schemas, compatible, maxAgeSteps)`.\n\n' +
      '- `plan`: an array of steps; each step is the array of version ids live during that step.\n' +
      '- `schemas`: `{ [versionId]: schema }`.\n' +
      '- `compatible(writerSchema, readerSchema)` is given (course 56\'s checker).\n' +
      '- Data written during step `s` can still be read up to step `s + maxAgeSteps`.\n\n' +
      'Rules:\n' +
      '1. Check steps in order. At step `s`, the readers are the versions live at `s`.\n' +
      '2. The writers that matter are the versions live in any step from `max(0, s - maxAgeSteps)` to `s`, listed in the order they first appear when scanning those steps oldest to newest (each step in its own order).\n' +
      '3. For each reader (in the step\'s order), for each writer (in that order) with a different id, call `compatible(schemas[w], schemas[r])`.\n' +
      '4. Return the first failure as `{ step, writer, reader }`, or `null` when the whole plan is safe.',
    starter: S('deployWindowCheck(plan, schemas, compatible, maxAgeSteps)'),
    solution: code`
      export function deployWindowCheck(plan, schemas, compatible, maxAgeSteps) {
        for (let s = 0; s < plan.length; s++) {
          const writers = [];
          for (let w = Math.max(0, s - maxAgeSteps); w <= s; w++) {
            for (const id of plan[w]) if (!writers.includes(id)) writers.push(id);
          }
          for (const r of plan[s]) {
            for (const w of writers) {
              if (w !== r && !compatible(schemas[w], schemas[r])) return { step: s, writer: w, reader: r };
            }
          }
        }
        return null;
      }
    `,
    tests: [
      t('dropping a field while its readers are live', `${has('deployWindowCheck')}
        const compatible = (w, r) => r.requires.every((f) => w.fields.includes(f));
        const schemas = { v1: { fields: ['a'], requires: ['a'] }, v2: { fields: ['a', 'b'], requires: ['a'] }, v3: { fields: ['b'], requires: ['b'] } };
        const plan = [['v1'], ['v1', 'v2'], ['v2'], ['v2', 'v3'], ['v3']];
        assert.deepStrictEqual(mod.deployWindowCheck(plan, schemas, compatible, 0), { step: 3, writer: 'v3', reader: 'v2' });`),
      t('retention widens the window', `${has('deployWindowCheck')}
        const compatible = (w, r) => r.requires.every((f) => w.fields.includes(f));
        const schemas = { v1: { fields: ['a'], requires: ['a'] }, v2: { fields: ['a', 'b'], requires: ['a'] }, v3: { fields: ['a', 'b'], requires: ['b'] } };
        const plan = [['v1'], ['v2'], ['v3']];
        assert.equal(mod.deployWindowCheck(plan, schemas, compatible, 0), null);
        assert.equal(mod.deployWindowCheck(plan, schemas, compatible, 1), null);
        assert.deepStrictEqual(mod.deployWindowCheck(plan, schemas, compatible, 2), { step: 2, writer: 'v1', reader: 'v3' });`),
      t('a safe expand-then-require plan', `${has('deployWindowCheck')}
        const compatible = (w, r) => r.requires.every((f) => w.fields.includes(f));
        const schemas = { v1: { fields: ['id'], requires: ['id'] }, v2: { fields: ['id', 'cur'], requires: ['id'] }, v3: { fields: ['id', 'cur'], requires: ['id', 'cur'] } };
        const plan = [['v1'], ['v1', 'v2'], ['v2'], ['v2'], ['v2', 'v3'], ['v3']];
        assert.equal(mod.deployWindowCheck(plan, schemas, compatible, 1), null);
        assert.deepStrictEqual(mod.deployWindowCheck(plan, schemas, compatible, 3), { step: 4, writer: 'v1', reader: 'v3' });`),
    ],
    hints: ['Build the writer list for each step first, deduplicated, oldest step first.', 'A reader at step s may read data from any writer in the retention window.', 'Return as soon as you find a failing pair.'],
    explanation: 'This joins the two ideas of the lesson: the live-version matrix and the retention window. The third test is the interview point: the plan that waits one step before requiring `cur` is safe with one step of retention but not with three, because v1 data is still being read when v3 starts requiring the field.',
    skills: ['deployment', 'system-design'],
  }),
]);

// ---------- Lesson 2: cross-component change ----------

const crossComponent = lesson('cross-component', 'Shipping one change across DB, services, and clients', `
## One feature, five deployables

A real feature touches the database, two or three services, the web app and the mobile apps, and each deploys on its own schedule. The question is not "what is the end state" but **"what order of releases keeps every intermediate state working?"** Course 31 (schema evolution) planned a column rename inside one service, and course 56 plans expand-contract steps for one contract. This lesson sequences several deployables.

Model each release as turning a **capability** on or off: \`db.currency\` (the column exists), \`api.writes\` (the API writes it), \`web.reads\` (the web shows it). Some capabilities need others: \`web.reads\` needs \`api.writes\`, which needs \`db.currency\`. A state is valid when every active capability has what it needs.

### Worked example: checking one state

\`\`\`js
function checkState(active, needs) {
  const violations = [];
  for (const cap of [...active].sort()) {         // every capability that is on
    for (const dep of needs[cap] ?? []) {         // everything it relies on
      if (!active.includes(dep)) violations.push({ cap, missing: dep });
    }
  }
  return violations;
}
checkState(['web.reads', 'db.currency'], { 'web.reads': ['api.writes'] });
// [{ cap: 'web.reads', missing: 'api.writes' }]
\`\`\`

Line by line: sort for a stable report, look up each capability's needs, and record every need that is not on. The example ships the web change before the API, so the web reads a field nobody writes.

A release is not instant. **During** a rolling deploy some instances have the new capability and some do not, so a capability being added is not yet reliably available, and one being removed may still be in use. Checking "before" and "after" is not enough: the in-between state is where migrations-in-the-same-deploy bugs live.

Release order is a graph problem: "the API writes after the DB expands" is an edge, and a topological order is a valid sequence. Rollback is the same graph in reverse: you cannot roll back the DB expand while the API that writes the column is still deployed.

### How this comes up in the interview

| Interviewer asks | What they listen for |
|---|---|
| "Walk me through shipping this across the stack." | An explicit order, each step independently deployable |
| "What if step 3 goes wrong?" | Which earlier steps must roll back with it, and in what order |

### Common mistakes

- Running the migration and the code that needs it in the same deploy.
- Ordering by team ("backend first") instead of by data dependency.
- Assuming you can roll back one component alone when later steps depend on it.
- Forgetting that mobile clients are a deployable you cannot roll back at all.
`, [
  quiz({
    slug: 'quiz-safe-order',
    prompt: 'A new `currency` column is written by the API and displayed by the web app. Which release order is safe with rolling deploys?',
    options: [
      'DB migration, then API, then web app',
      'Web app, then API, then DB migration',
      'All three in one coordinated deploy',
      'API, then DB migration, then web app',
    ],
    answer: 0,
    hints: ['Each step should only depend on steps already finished.'],
    explanation: 'Each release can rely only on what is already fully deployed. The column must exist before anything writes it, and something must write it before the web app shows it. A coordinated "all at once" deploy still has a mixed window in which some instances are ahead of others.',
    skills: ['deployment'],
  }),
  flashcard({
    slug: 'card-intermediate-state',
    front: 'What is an intermediate state in a multi-component rollout, and what makes it valid?',
    back: 'The system as it exists between (and during) releases: some components updated, some not. It is valid when every capability that is running has every capability it depends on fully available.',
    explanation: 'An end state that works says nothing about the states on the way there. Interviewers probe the middle.',
  }),
  stepsEx({
    slug: 'worked-multi-currency',
    title: 'Multi-currency prices across the stack',
    prompt: 'Interviewer: "We\'re adding multi-currency prices. Postgres, the pricing service, checkout, the web app and an iOS app all change. Walk me through the rollout order." Predict each step.',
    steps: [
      { text: 'List the capabilities: `db.price_currency` (column, nullable), `pricing.writes` (pricing fills it), `checkout.reads` (checkout charges in it), `web.shows`, `ios.shows`. Dependencies: pricing writes need the column; checkout and both clients need pricing to write it.',
        question: 'What ships first?', options: ['The nullable column, with no code using it yet', 'The iOS app, because app review is slow and the release takes days', 'Checkout, because it handles money'], answer: 0 },
      { text: 'Release 1: add the nullable column (expand). Nothing reads it, so it is safe even if it rolls back. Release 2: pricing writes currency for new prices, and a backfill fills old rows with the account currency.',
        question: 'Checkout must start using the currency. What must its reader do during the backfill?', options: ['Treat a missing currency as the account default', 'Reject prices without a currency, starting today in every service', 'Wait for the iOS app'], answer: 0 },
      { text: 'Release 3: checkout reads currency, defaulting missing values. Releases 4 and 5: web and iOS display it. iOS goes behind a server-side flag so the display can be turned off without an app release.',
        question: 'Checkout release 3 has a bug. What can you roll back?', options: ['Checkout alone; the column and the pricing writes stay', 'Everything back to release 1', 'Nothing; database changes are permanent once the migration has run'], answer: 0 },
      { text: 'Checkout alone, because nothing later depends on it except the clients, which still treat currency as optional. **Contract** happens much later: only once the column is NOT NULL-safe and no old iOS version above the support floor reads the old price field. Say which steps are reversible and which are not.' },
    ],
    hints: ['Order by data dependency, not by team.'],
    explanation: 'Every release depends only on releases that are already complete, every reader tolerates the missing value during the backfill, and the client step is protected by a flag because it cannot be rolled back. Naming the rollback scope of each step is what makes the answer complete.',
    skills: ['deployment', 'system-design'],
  }),
  codeEx({
    slug: 'deploy-order',
    title: 'Release order with cycle detection',
    prompt:
      'Export `deployOrder(changes)`. `changes`: `[{ id, after: [ids that must be deployed first] }]`.\n\n' +
      '- If an `after` entry names an id not in `changes`, throw `Error(\'unknown dependency: \' + id)`.\n' +
      '- Repeatedly deploy the **alphabetically smallest** change whose `after` entries are all deployed.\n' +
      '- If nothing is ready but changes remain, throw `Error(\'cycle: \' + remainingIdsSortedJoinedWithCommas)`.\n\n' +
      'Return the ids in deploy order.',
    starter: S('deployOrder(changes)'),
    solution: code`
      export function deployOrder(changes) {
        const ids = new Set(changes.map((c) => c.id));
        for (const c of changes) {
          for (const d of c.after) if (!ids.has(d)) throw new Error('unknown dependency: ' + d);
        }
        const placed = new Set();
        const order = [];
        while (order.length < changes.length) {
          const ready = changes
            .filter((c) => !placed.has(c.id) && c.after.every((d) => placed.has(d)))
            .map((c) => c.id)
            .sort();
          if (!ready.length) {
            const left = changes.filter((c) => !placed.has(c.id)).map((c) => c.id).sort();
            throw new Error('cycle: ' + left.join(','));
          }
          order.push(ready[0]);
          placed.add(ready[0]);
        }
        return order;
      }
    `,
    tests: [
      t('a stack rollout', `${has('deployOrder')}
        const changes = [
          { id: 'web', after: ['api'] },
          { id: 'api', after: ['db'] },
          { id: 'db', after: [] },
          { id: 'ios', after: ['api'] },
        ];
        assert.deepStrictEqual(mod.deployOrder(changes), ['db', 'api', 'ios', 'web']);`),
      t('ties break alphabetically', `${has('deployOrder')}
        assert.deepStrictEqual(mod.deployOrder([{ id: 'c', after: ['a'] }, { id: 'b', after: [] }, { id: 'a', after: [] }]), ['a', 'b', 'c']);`),
      t('a cycle is reported and terminates', `${has('deployOrder')}
        assert.deepStrictEqual(mod.deployOrder([{ id: 'x', after: [] }]), ['x']);
        assert.throws(() => mod.deployOrder([{ id: 'a', after: ['b'] }, { id: 'b', after: ['a'] }, { id: 'z', after: [] }]), /cycle: a,b/);`),
      t('unknown dependencies are rejected', `${has('deployOrder')}
        assert.deepStrictEqual(mod.deployOrder([{ id: 'db', after: [] }]), ['db']);
        assert.throws(() => mod.deployOrder([{ id: 'api', after: ['db'] }]), /unknown dependency: db/);`),
    ],
    hints: ['Check unknown ids before ordering anything.', 'Each round, collect every ready id, sort, take the first.', 'No ready ids with work left means a cycle.'],
    explanation: 'This is Kahn\'s topological sort with a deterministic tie-break, so the same plan always comes out the same way and can be reviewed. A cycle ("the API needs the web change and the web change needs the API") means the change cannot ship as designed and must be split, which is a design finding, not a scheduling problem.',
    skills: ['deployment', 'problem-solving'],
    reviewOf: ref(M, 'cross-component', 'intermediate-states-valid'),
  }),
  fnEx({
    slug: 'derive-edges',
    title: 'Derive the ordering rules',
    prompt:
      'Export `deriveEdges(changes)`. Each change is `{ id, kind, field }` with `kind` one of `\'expand\'` (storage gains the field), `\'write\'`, `\'read\'` (a component starts requiring it), `\'stop-read\'`, `\'stop-write\'`, `\'contract\'` (storage drops it). For changes on the **same field**:\n\n' +
      '- `write` and `read` come after every `expand`.\n' +
      '- `read` comes after every `write`.\n' +
      '- `stop-write` comes after every `stop-read`.\n' +
      '- `contract` comes after every `stop-read` and every `stop-write`.\n\n' +
      'Return `[{ id, after }]` in input order, with each `after` deduplicated and sorted (ready to feed `deployOrder`).',
    fn: 'deriveEdges',
    cases: [
      [[{ id: 'web-read', kind: 'read', field: 'cur' }, { id: 'db-add', kind: 'expand', field: 'cur' }, { id: 'api-write', kind: 'write', field: 'cur' }]],
      [[{ id: 'drop', kind: 'contract', field: 'old' }, { id: 'api-stop', kind: 'stop-write', field: 'old' }, { id: 'web-stop', kind: 'stop-read', field: 'old' }, { id: 'ios-stop', kind: 'stop-read', field: 'old' }]],
      [[{ id: 'a', kind: 'expand', field: 'x' }, { id: 'b', kind: 'read', field: 'y' }, { id: 'c', kind: 'write', field: 'x' }]],
      [[{ id: 'w2', kind: 'write', field: 'f' }, { id: 'w1', kind: 'write', field: 'f' }, { id: 'r', kind: 'read', field: 'f' }]],
    ].map((args) => ({ args, expect: deriveEdgesRef(...args) })),
    starter: S('deriveEdges(changes)'),
    solution: code`
      export function deriveEdges(changes) {
        const of = (kind, field) => changes.filter((c) => c.kind === kind && c.field === field).map((c) => c.id);
        return changes.map((c) => {
          let after = [];
          if (c.kind === 'write' || c.kind === 'read') after = after.concat(of('expand', c.field));
          if (c.kind === 'read') after = after.concat(of('write', c.field));
          if (c.kind === 'stop-write') after = after.concat(of('stop-read', c.field));
          if (c.kind === 'contract') after = after.concat(of('stop-read', c.field), of('stop-write', c.field));
          return { id: c.id, after: [...new Set(after)].sort() };
        });
      }
    `,
    hints: ['Write a helper that lists ids of a given kind on a given field.', 'Rules only connect changes on the same field.'],
    explanation: 'Expansion runs forward (storage, then writers, then readers) and contraction runs backward (readers stop, then writers stop, then storage drops). Deriving the edges from rules instead of writing them by hand is how a team keeps a large change from missing one dependency.',
    skills: ['deployment', 'schema-design'],
  }),
  fnEx({
    slug: 'check-state',
    title: 'Is this state valid?',
    prompt: 'Export `checkState(active, needs)`. `active` is an array of capability names that are on; `needs` maps a capability to the capabilities it requires. Return `[{ cap, missing }]` for every need of an active capability that is not active, ordered by `cap` (sorted) and then by the order in `needs[cap]`.',
    fn: 'checkState',
    cases: [
      [['web.reads', 'db.currency'], { 'web.reads': ['api.writes'], 'api.writes': ['db.currency'] }],
      [['db.currency', 'api.writes', 'web.reads'], { 'web.reads': ['api.writes'], 'api.writes': ['db.currency'] }],
      [['b', 'a'], { a: ['x', 'y'], b: ['a', 'z'] }],
      [[], { a: ['b'] }],
    ].map((args) => ({ args, expect: checkStateRef(...args) })),
    starter: S('checkState(active, needs)'),
    solution: code`
      export function checkState(active, needs) {
        const violations = [];
        for (const cap of [...active].sort()) {
          for (const dep of needs[cap] ?? []) {
            if (!active.includes(dep)) violations.push({ cap, missing: dep });
          }
        }
        return violations;
      }
    `,
    hints: ['Sort a copy of `active` so the report is stable.', 'A capability with no entry in `needs` needs nothing.'],
    explanation: 'One valid state is the building block: a plan is safe when every state on the way is valid. Listing every missing dependency, not just the first, tells you how far a bad plan is from a good one.',
    skills: ['deployment'],
  }),
  fnEx({
    slug: 'rollback-set',
    title: 'What must roll back with it?',
    prompt:
      'Export `rollbackSet(applied, changes, target)`. `applied` lists deployed change ids in deploy order; `changes` is `[{ id, after }]`. To roll back `target` you must first roll back every **applied** change that depends on it, directly or through other applied changes.\n\n' +
      'Return the ids to roll back in rollback order (the reverse of `applied`), including `target`. Return `[]` if `target` is not applied. Grow the set until it stops changing, so cycles and long chains terminate.',
    fn: 'rollbackSet',
    cases: [
      [['db', 'api', 'web', 'ios'], [{ id: 'db', after: [] }, { id: 'api', after: ['db'] }, { id: 'web', after: ['api'] }, { id: 'ios', after: ['api'] }], 'api'],
      [['db', 'api', 'web'], [{ id: 'db', after: [] }, { id: 'api', after: ['db'] }, { id: 'web', after: ['api'] }], 'web'],
      [['db', 'api'], [{ id: 'db', after: [] }, { id: 'api', after: ['db'] }, { id: 'web', after: ['api'] }], 'db'],
      [['db'], [{ id: 'db', after: [] }], 'api'],
      [['a', 'b', 'c'], [{ id: 'a', after: ['c'] }, { id: 'b', after: ['a'] }, { id: 'c', after: ['b'] }], 'b'],
    ].map((args) => ({ args, expect: rollbackRef(...args) })),
    starter: S('rollbackSet(applied, changes, target)'),
    solution: code`
      export function rollbackSet(applied, changes, target) {
        if (!applied.includes(target)) return [];
        const doomed = new Set([target]);
        let grew = true;
        while (grew) {
          grew = false;
          for (const c of changes) {
            if (!doomed.has(c.id) && applied.includes(c.id) && c.after.some((d) => doomed.has(d))) {
              doomed.add(c.id);
              grew = true;
            }
          }
        }
        return [...applied].reverse().filter((id) => doomed.has(id));
      }
    `,
    hints: ['Start the set with the target and keep adding applied dependents.', 'Stop when a full pass adds nothing.'],
    explanation: 'Rolling back the API while the web and iOS releases that rely on it stay deployed would create an invalid state, so they roll back first, newest first. The fixed-point loop also terminates on a cyclic graph, because the set only grows and is bounded by the number of changes.',
    skills: ['deployment', 'reliability'],
  }),
  writtenEx({
    slug: 'written-cross-stack',
    title: 'Mock answer: a cross-stack rollout',
    difficulty: 2,
    prompt: 'Interviewer: **"We\'re adding multi-currency prices. Postgres, the pricing service, checkout, the web app and an iOS app all need to change. Walk me through the rollout."** Write your spoken answer (8 to 12 sentences). Give the release order, what each release must tolerate, and what you can roll back at each step.',
    starter: 'Capabilities and dependencies:\n\nRelease order:\n\nWhat each reader tolerates:\n\nRollback scope per step:\n\nWhat cannot be rolled back:\n',
    solution:
      'I would list the capabilities first: the nullable price_currency column, pricing writing it, checkout charging in it, and the web and iOS apps showing it. The order follows the data: expand the column, then pricing writes it (with a backfill that sets the account currency on old rows), then checkout reads it, then the web, then iOS. Each release must work with the previous state: checkout treats a missing currency as the account default during the backfill, and both clients treat it as optional. Pricing and checkout each roll back alone, because everything after them still tolerates the old shape; rolling back the column would require rolling back pricing first. iOS cannot be rolled back, so its display goes behind a server-side flag and ships last. The contract step (making the column NOT NULL, removing the old price field) waits until the backfill is verified and no supported iOS version reads the old field. I would also check queues and caches that hold serialized prices, because their retention extends the window in which old shapes are still read.',
    rubric: rubric([
      ['mid-order', 'Mid bar: gives a release order driven by data dependency (column, writer, readers, clients).'],
      ['mid-tolerant', 'Mid bar: says how readers handle a missing currency during the backfill.'],
      ['mid-each-step', 'Mid bar: every release works with the state before it (no migration and code in one deploy).'],
      ['senior-rollback', 'Senior bar: states the rollback scope of each step and which steps cannot roll back (iOS).'],
      ['senior-contract', 'Senior bar: defers the contract step until the backfill is verified and old clients are under the support floor.'],
      ['senior-stored', 'Senior bar: mentions stored data (queues, caches) that extends the compatibility window.'],
    ]),
    hints: ['Capabilities, edges, order, tolerance, rollback scope.'],
    explanation: 'A mid answer gets the order right. A senior answer also prices every step: what it tolerates, what rolls back with it, and what is irreversible, so the plan survives the "what if step 3 fails?" follow-up.',
    skills: ['deployment', 'system-design'],
  }),
  outputEx({
    slug: 'output-deploy-order',
    title: 'Trace the release order',
    code: code`
      const changes = [
        { id: 'web', after: ['api'] },
        { id: 'api', after: ['db'] },
        { id: 'admin', after: [] },
        { id: 'db', after: [] },
      ];
      const done = [];
      while (done.length < changes.length) {
        const ready = changes.filter((c) => !done.includes(c.id) && c.after.every((d) => done.includes(d))).map((c) => c.id).sort();
        console.log('ready:', ready.join(' '));
        done.push(ready[0]);
      }
      console.log('order:', done.join(' > '));`,
    hints: ['Each round prints every ready id, then deploys the smallest one.'],
    explanation: 'Round one has `admin` and `db` ready and deploys `admin` (alphabetically first). Then `db`, which unlocks `api`, which unlocks `web`. Printing the ready set each round shows how independent changes interleave with the dependency chain.',
  }),
  parsonsEx({
    slug: 'parsons-check-state',
    title: 'Check one state',
    prompt: 'Arrange the lines into `checkState(active, needs)`.',
    lines: [
      'function checkState(active, needs) {',
      '  const violations = [];',
      '  for (const cap of [...active].sort()) {',
      '    for (const dep of needs[cap] ?? []) {',
      '      if (!active.includes(dep)) violations.push({ cap, missing: dep });',
      '    }',
      '  }',
      '  return violations;',
      '}',
    ],
    distractors: ['      if (active.includes(dep)) violations.push({ cap, missing: dep });'],
    hints: ['A violation is a need that is not active.'],
    explanation: 'The outer loop walks active capabilities in sorted order, the inner loop walks their needs, and a need that is not active is a violation. The distractor reports the needs that are satisfied instead.',
    skills: ['deployment'],
  }),
  spotEx({
    slug: 'spot-unsorted-ready',
    title: 'The plan changes between runs',
    prompt: 'With changes `[{id:\'c\', after:[\'a\']}, {id:\'b\', after:[]}, {id:\'a\', after:[]}]`, `deployOrder` returns `[\'b\', \'a\', \'c\']`, but ties should break alphabetically: `[\'a\', \'b\', \'c\']`. Click the buggy line.',
    code: code`
      function deployOrder(changes) {
        const placed = new Set();
        const order = [];
        while (order.length < changes.length) {
          const ready = changes.filter((c) => !placed.has(c.id) && c.after.every((d) => placed.has(d))).map((c) => c.id);
          if (!ready.length) throw new Error('cycle');
          order.push(ready[0]);
          placed.add(ready[0]);
        }
        return order;
      }`,
    bugLines: [5],
    hints: ['In what order does `ready` list the ids?'],
    explanation: 'Line 5 keeps the ready ids in input order, so the plan depends on how the list was typed. Adding `.sort()` makes the tie-break alphabetical and the plan reproducible, which matters when the plan is reviewed and re-generated.',
    skills: ['debugging', 'deployment'],
  }),
  fillEx({
    slug: 'fill-expand-contract-order',
    title: 'Expansion forward, contraction backward',
    mode: 'text',
    prompt: 'Fill in the missing words.',
    template: 'Deploy the storage ___ before any code that writes the new field. Readers stop reading a field before writers stop ___ it. Storage drops the field in the ___ step, last.',
    blanks: [['expand', 'expansion'], ['writing'], ['contract', 'contraction']],
    hints: ['Add in the order data flows; remove in the reverse order.'],
    explanation: 'Adding goes storage, writers, readers. Removing goes readers, writers, storage. Each direction changes the side that would break first.',
  }),
  codeEx({
    slug: 'intermediate-states-valid',
    title: 'Challenge: validate every intermediate state',
    difficulty: 3,
    prompt:
      'Export `intermediateStatesValid(plan, initial, needs)`.\n\n' +
      '- `initial`: the array of capabilities that are on before the plan starts.\n' +
      '- `plan`: `[{ id, add: [...], remove: [...] }]`, releases in order.\n' +
      '- `needs`: `{ [cap]: [caps it requires] }`.\n\n' +
      'A release rolls out gradually, so **during** release `i`:\n' +
      '1. `before` is the state before the release and `after` is `before` minus `remove` plus `add`.\n' +
      '2. A capability is **running** if it is in `before` or `after` (some instance may have it).\n' +
      '3. A capability is **available** only if it is in both `before` and `after`.\n' +
      '4. Every need of every running capability must be available.\n\n' +
      'Check the initial state first (running = available = `initial`). Return `null` when everything is valid. Otherwise return `{ step, violations }` for the first invalid state, where `step` is the release id (or `null` for the initial state) and `violations` is `[{ cap, missing }]` ordered by sorted `cap`, then by order in `needs[cap]`.',
    starter: S('intermediateStatesValid(plan, initial, needs)'),
    solution: code`
      function violationsFor(running, available, needs) {
        const out = [];
        for (const cap of [...running].sort()) {
          for (const dep of needs[cap] ?? []) if (!available.has(dep)) out.push({ cap, missing: dep });
        }
        return out;
      }

      export function intermediateStatesValid(plan, initial, needs) {
        let state = new Set(initial);
        const first = violationsFor(state, state, needs);
        if (first.length) return { step: null, violations: first };
        for (const release of plan) {
          const after = new Set([...state].filter((c) => !release.remove.includes(c)));
          for (const c of release.add) after.add(c);
          const running = new Set([...state, ...after]);
          const available = new Set([...state].filter((c) => after.has(c)));
          const v = violationsFor(running, available, needs);
          if (v.length) return { step: release.id, violations: v };
          state = after;
        }
        return null;
      }
    `,
    tests: [
      t('a dependency-ordered plan is valid', `${has('intermediateStatesValid')}
        const needs = { 'api.write': ['db.col'], 'web.read': ['api.write'] };
        const plan = [{ id: 'r1', add: ['db.col'], remove: [] }, { id: 'r2', add: ['api.write'], remove: [] }, { id: 'r3', add: ['web.read'], remove: [] }];
        assert.equal(mod.intermediateStatesValid(plan, [], needs), null);`),
      t('migration and code in one release fails during the rollout', `${has('intermediateStatesValid')}
        const needs = { 'api.write': ['db.col'], 'web.read': ['api.write'] };
        const plan = [{ id: 'r1', add: ['db.col', 'api.write'], remove: [] }, { id: 'r2', add: ['web.read'], remove: [] }];
        assert.deepStrictEqual(mod.intermediateStatesValid(plan, [], needs), { step: 'r1', violations: [{ cap: 'api.write', missing: 'db.col' }] });`),
      t('removing a writer while a reader runs', `${has('intermediateStatesValid')}
        const needs = { 'api.write': ['db.col'], 'web.read': ['api.write'] };
        const all = ['db.col', 'api.write', 'web.read'];
        const bad = [{ id: 'stop-api', add: [], remove: ['api.write'] }, { id: 'stop-web', add: [], remove: ['web.read'] }];
        assert.deepStrictEqual(mod.intermediateStatesValid(bad, all, needs), { step: 'stop-api', violations: [{ cap: 'web.read', missing: 'api.write' }] });
        const good = [{ id: 'stop-web', add: [], remove: ['web.read'] }, { id: 'stop-api', add: [], remove: ['api.write'] }, { id: 'drop', add: [], remove: ['db.col'] }];
        assert.equal(mod.intermediateStatesValid(good, all, needs), null);`),
      t('an invalid starting state', `${has('intermediateStatesValid')}
        const needs = { b: ['a', 'c'] };
        assert.deepStrictEqual(mod.intermediateStatesValid([], ['b'], needs), { step: null, violations: [{ cap: 'b', missing: 'a' }, { cap: 'b', missing: 'c' }] });`),
    ],
    hints: ['Compute `after` from the current state, then derive running and available sets.', 'Running is the union; available is the intersection.', 'Only move to `after` once the release is valid.'],
    explanation: 'The union/intersection rule captures the rolling deploy: while a release is half out, new capabilities cannot be relied on yet and removed ones may still be used. That rule alone catches "migration and code in the same deploy" and "stop writing before readers stop reading", the two most common cross-component mistakes.',
    skills: ['deployment', 'system-design'],
  }),
]);

export default module_(M, 'Deploy-Safe Architecture', [mixedVersions, crossComponent]);
