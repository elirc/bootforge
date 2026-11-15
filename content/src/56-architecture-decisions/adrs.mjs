import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_ad.mjs';

const M = 'adrs';
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// ---------- build-time references ----------

const SECTIONS = ['context', 'decision', 'consequences', 'alternatives'];

function validateRef(adrs) {
  const sorted = [...adrs].sort((a, b) => a.id - b.id);
  const byId = new Map(sorted.map((a) => [a.id, a]));
  const errors = [];
  for (const a of sorted) {
    for (const s of SECTIONS) {
      const v = a[s];
      if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) errors.push('ADR ' + a.id + ': missing ' + s);
    }
    if (a.supersededBy !== undefined && !byId.has(a.supersededBy)) errors.push('ADR ' + a.id + ': supersededBy ' + a.supersededBy + ' does not exist');
  }
  const seen = new Set();
  const cycles = [];
  for (const a of sorted) {
    const path = [];
    let cur = a;
    while (cur && !path.includes(cur.id)) {
      path.push(cur.id);
      cur = cur.supersededBy === undefined ? undefined : byId.get(cur.supersededBy);
    }
    if (!cur) continue;
    const cyc = path.slice(path.indexOf(cur.id));
    const min = Math.min(...cyc);
    const rot = [...cyc.slice(cyc.indexOf(min)), ...cyc.slice(0, cyc.indexOf(min))];
    const key = rot.join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    cycles.push(rot);
  }
  cycles.sort((x, y) => x[0] - y[0]);
  for (const c of cycles) errors.push('supersede cycle: ' + [...c, c[0]].join(' -> '));
  const accepted = {};
  for (const a of sorted) if (a.status === 'accepted') (accepted[a.topic] ??= []).push(a.id);
  for (const topic of Object.keys(accepted).sort()) {
    if (accepted[topic].length > 1) errors.push('topic ' + topic + ': ' + accepted[topic].length + ' accepted (' + accepted[topic].join(', ') + ')');
  }
  return errors;
}

function currentRef(adrs, topic) {
  const byId = new Map(adrs.map((a) => [a.id, a]));
  const onTopic = adrs.filter((a) => a.topic === topic).sort((a, b) => a.id - b.id);
  if (!onTopic.length) return null;
  const chain = [];
  let cur = onTopic[0];
  while (cur && !chain.includes(cur.id)) {
    chain.push(cur.id);
    cur = cur.supersededBy === undefined ? undefined : byId.get(cur.supersededBy);
  }
  return { current: cur ? null : chain[chain.length - 1], chain };
}

function inForceRef(adrs, asOf) {
  const byId = new Map(adrs.map((a) => [a.id, a]));
  const live = {};
  for (const a of [...adrs].sort((x, y) => x.id - y.id)) {
    if (a.acceptedOn === null || a.acceptedOn === undefined || a.acceptedOn > asOf) continue;
    let end = a.retiredOn ?? null;
    if (end === null && a.supersededBy !== undefined) {
      const next = byId.get(a.supersededBy);
      if (next && next.acceptedOn !== null && next.acceptedOn !== undefined) end = next.acceptedOn;
    }
    if (end !== null && asOf >= end) continue;
    (live[a.topic] ??= []).push(a.id);
  }
  const inForce = {};
  const conflicts = [];
  for (const topic of Object.keys(live).sort()) {
    if (live[topic].length === 1) inForce[topic] = live[topic][0];
    else conflicts.push(topic);
  }
  return { inForce, conflicts };
}

function fitnessRef(metrics, fns) {
  const ops = { '<': (a, b) => a < b, '<=': (a, b) => a <= b, '==': (a, b) => a === b, '>=': (a, b) => a >= b, '>': (a, b) => a > b };
  const results = fns.map((f) => {
    const actual = metrics[f.metric];
    if (actual === undefined) return { name: f.name, actual: null, threshold: f.threshold, pass: false };
    return { name: f.name, actual, threshold: f.threshold, pass: ops[f.op](actual, f.threshold) };
  });
  return { results, failing: results.filter((r) => !r.pass).map((r) => r.name) };
}

const OPS = { '<': (a, b) => a < b, '<=': (a, b) => a <= b, '==': (a, b) => a === b, '>=': (a, b) => a >= b, '>': (a, b) => a > b };

function revisitRef(adrs, metrics) {
  return adrs
    .filter((a) => a.status === 'accepted' && a.revisitWhen)
    .filter((a) => metrics[a.revisitWhen.metric] !== undefined && OPS[a.revisitWhen.op](metrics[a.revisitWhen.metric], a.revisitWhen.value))
    .sort((a, b) => a.id - b.id)
    .map((a) => ({ id: a.id, metric: a.revisitWhen.metric, actual: metrics[a.revisitWhen.metric] }));
}

function reversibilityRef(d) {
  let score = 0;
  const factors = [];
  if (d.dataMigrated) { score += 3; factors.push('data migrated'); }
  if (d.externalContracts) { score += 3; factors.push('external contracts'); }
  if (d.vendorLockIn) { score += 2; factors.push('vendor lock-in'); }
  if (d.teamRetrained) { score += 1; factors.push('team retrained'); }
  if (d.weeksToUndo > 12) { score += 3; factors.push('over a quarter to undo'); }
  else if (d.weeksToUndo > 4) { score += 2; factors.push('over a month to undo'); }
  return { score, doorType: score >= 5 ? 'one-way' : 'two-way', factors };
}

// ---------- fixtures ----------

const full = (id, topic, status, extra = {}) => ({
  id, topic, status, title: 'Decision ' + id, date: 20260101 + id,
  context: 'context ' + id, decision: 'decision ' + id, consequences: ['c' + id], alternatives: ['a' + id], ...extra,
});

const LOG = [
  full(1, 'queue', 'superseded', { supersededBy: 4 }),
  full(2, 'search', 'accepted'),
  full(4, 'queue', 'accepted', { supersedes: 1 }),
  full(5, 'search', 'accepted', { alternatives: [] }),
  full(6, 'auth', 'proposed', { context: '', supersededBy: 9 }),
  full(7, 'cache', 'superseded', { supersededBy: 8 }),
  full(8, 'cache', 'superseded', { supersededBy: 7 }),
];

const HISTORY = [
  { id: 1, topic: 'queue', status: 'superseded', acceptedOn: 20240301, supersededBy: 3 },
  { id: 2, topic: 'search', status: 'accepted', acceptedOn: 20240415 },
  { id: 3, topic: 'queue', status: 'accepted', acceptedOn: 20250110 },
  { id: 4, topic: 'tenancy', status: 'deprecated', acceptedOn: 20240601, retiredOn: 20250601 },
  { id: 5, topic: 'search', status: 'proposed', acceptedOn: null },
  { id: 6, topic: 'auth', status: 'accepted', acceptedOn: 20250201 },
  { id: 7, topic: 'auth', status: 'accepted', acceptedOn: 20250301 },
];

const REVIEW_ADRS = [
  { id: 3, status: 'accepted', topic: 'queue', acceptedOn: 400, reviewEveryDays: 365, revisitWhen: { metric: 'jobsPerSec', op: '>', value: 500 },
    fitness: [{ name: 'queue p95 under 2s', metric: 'queueP95Ms', op: '<', threshold: 2000 }],
    reversibility: { dataMigrated: false, externalContracts: false, vendorLockIn: false, teamRetrained: false, weeksToUndo: 2 } },
  { id: 5, status: 'accepted', topic: 'tenancy', acceptedOn: 100, reviewEveryDays: 365, revisitWhen: { metric: 'largestTenantShare', op: '>=', value: 0.3 },
    fitness: [{ name: 'no cross-tenant queries', metric: 'crossTenantQueries', op: '==', threshold: 0 }],
    reversibility: { dataMigrated: true, externalContracts: false, vendorLockIn: false, teamRetrained: false, weeksToUndo: 20 } },
  { id: 8, status: 'accepted', topic: 'search', acceptedOn: 750, reviewEveryDays: 180, revisitWhen: null,
    fitness: [{ name: 'search p95 under 300ms', metric: 'searchP95Ms', op: '<=', threshold: 300 }],
    reversibility: { dataMigrated: false, externalContracts: true, vendorLockIn: true, teamRetrained: false, weeksToUndo: 6 } },
  { id: 9, status: 'superseded', topic: 'auth', acceptedOn: 50, reviewEveryDays: 30, revisitWhen: null, fitness: [], reversibility: {} },
  { id: 11, status: 'accepted', topic: 'billing', acceptedOn: 820, reviewEveryDays: 365, revisitWhen: null, fitness: [],
    reversibility: { dataMigrated: false, externalContracts: false, vendorLockIn: false, teamRetrained: true, weeksToUndo: 1 } },
];

// ---------- Lesson 1: writing ADRs ----------

const writingAdrs = lesson('writing-adrs', 'Architecture Decision Records', `
## Write down the decisions that are expensive to reverse

An **Architecture Decision Record (ADR)** is a short document for one significant decision. The common sections:

- **Context**: the forces at play, with numbers ("PDF generation takes 4-20 s and blocks request threads at month end").
- **Decision**: what we will do, stated plainly.
- **Status**: proposed, accepted, rejected, deprecated, or superseded.
- **Consequences**: what becomes easier **and** what becomes harder. An ADR with no negative consequences is advertising.
- **Alternatives considered**: the options you rejected and why, written fairly.

ADRs are immutable once accepted. When a decision changes, you write a **new** ADR that *supersedes* the old one, and the old one's status becomes superseded with a link forward. The log then answers "why is it like this?" years later. One decision per ADR keeps the supersede chain meaningful.

Write one when a decision is costly to undo, affects more than one team, or will be questioned later. Do not write one for choices a code review can reverse.

### Worked example: rendering an ADR exactly

\`\`\`js
function renderAdr(adr) {
  const d = String(adr.date);                          // 20260115
  const lines = ['# ADR ' + adr.id + ': ' + adr.title, ''];
  lines.push('Status: ' + adr.status);
  lines.push('Date: ' + d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8));
  lines.push('', '## Context', adr.context);
  lines.push('', '## Decision', adr.decision);
  lines.push('', '## Consequences', ...adr.consequences.map((c) => '- ' + c));
  return lines.join('\\n');
}
\`\`\`

Line by line: the title line comes first, followed by a blank line. The date is stored as a number like 20260115 and formatted by slicing its digits, with no timezone-dependent \`Date\` parsing. Each section is a blank line, a heading and its body; list sections become \`- \` bullets. Joining with newlines at the end keeps every line visible in one array, and building strings with \`+\` avoids accidental template interpolation. The drill adds the alternatives section and supersede links.

### Mid vs senior

| A mid answer says... | A senior answer adds... |
|---|---|
| "We documented the decision." | Context with numbers, alternatives written fairly, and negative consequences. |
| "We changed our mind and updated the doc." | A new ADR that supersedes the old one, so the history stays readable. |
| "Postgres for search." | The revisit trigger: the metric that would reopen the decision. |
| Writes ADRs for everything. | Writes them for decisions that are expensive to reverse or cross teams. |

### Common mistakes

- Editing an accepted ADR instead of superseding it, which erases the reasoning that was true at the time.
- Leaving out negative consequences, so readers cannot tell what was traded away.
- Two accepted ADRs on one topic with no supersede link: nobody knows which one is current.
- Context with adjectives ("slow", "expensive") instead of numbers.
`, [
  quiz({
    slug: 'quiz-when-adr',
    prompt: 'Which decision most deserves an ADR?',
    options: [
      'Moving tenant data from a shared schema to one database per enterprise tenant',
      'Renaming a private helper function',
      'Choosing between two equivalent date-formatting libraries in one module',
      'Fixing a typo in an error message',
    ],
    answer: 0,
    hints: ['Which choice is expensive to reverse and affects many people?'],
    explanation: 'Changing the tenancy model migrates data, changes operations and is costly to undo, so future engineers will ask why. The others are reversible in a code review and do not need a record.',
    skills: ['architecture-decisions'],
  }),
  flashcard({
    slug: 'card-adr-sections',
    front: 'What are the sections of an ADR, and how do you change an accepted one?',
    back: 'Context (with numbers), Decision, Status, Consequences (good **and** bad), Alternatives considered. You never edit an accepted ADR\'s decision: you write a new ADR that **supersedes** it and mark the old one superseded.',
    explanation: 'Immutability is what lets the log explain why the system looks the way it does.',
  }),
  stepsEx({
    slug: 'worked-adr-pdf-queue',
    title: 'Drafting an ADR: PDF generation moves to a queue',
    prompt: 'Invoices are rendered to PDF inside the request. At month end, 40,000 invoices are generated in two hours and API p99 latency triples. Draft the ADR section by section.',
    steps: [
      { text: '**Context** first, with numbers: "PDF rendering takes 4-20 s per invoice and runs on request threads. At month end we render about 40,000 in two hours; API p99 rises from 300 ms to 900 ms."',
        question: 'What is the right shape for the Decision section?', options: ['"Render PDFs in a background worker pool fed by a jobs table; the API returns 202 with a status link."', '"Make PDFs faster."', '"We will consider several options for PDF generation and pick the best one once the team has more data."'], answer: 0 },
      { text: '**Decision**: a concrete, testable statement. Then **Consequences**, both directions.',
        question: 'Which consequence must be in the list for the ADR to be honest?', options: ['Invoices are no longer available instantly; the UI shows "generating" and users may wait a minute at month end', 'Everything gets faster with no downsides, because the queue absorbs the load and the API servers no longer render PDFs', 'The database will be replaced'], answer: 0 },
      { text: 'Good consequences: API latency is isolated from PDF load, workers scale on queue depth, retries are safe with an idempotency key per invoice. Bad ones: eventual availability of PDFs, a new worker deployment to operate, and a status UI to build.',
        question: 'What belongs in Alternatives?', options: ['Bigger API servers; a third-party PDF service; pre-rendering at invoice creation, each with why not', 'Only the chosen option, described in enough detail that a new team member could implement it alone', 'A list of programming languages'], answer: 0 },
      { text: 'Alternatives, written fairly: bigger servers (cheap now, does not isolate latency), a PDF vendor (less code, adds data residency questions), pre-rendering (wasteful for invoices never downloaded). Close with a **revisit trigger**: "revisit if month-end queue wait exceeds 15 minutes." Status: accepted.' },
    ],
    hints: ['Numbers in the context, both directions in the consequences.'],
    explanation: 'Each section has a job: context justifies, the decision commits, consequences admit costs, alternatives show you looked, and the trigger says when to reopen it. The written exercise below asks you to produce this ADR yourself.',
    skills: ['architecture-decisions', 'background-jobs'],
  }),
  fnEx({
    slug: 'validate-adr-log',
    title: 'Lint an ADR log',
    prompt:
      'Export `validateAdrLog(adrs)`. Each ADR has `id` (number), `topic`, `status`, the sections `context`, `decision` (strings), `consequences`, `alternatives` (arrays), and optional `supersededBy` (an id). Return error strings in this order:\n\n' +
      '1. For each ADR by ascending id: `\'ADR <id>: missing <section>\'` for each section (in the order context, decision, consequences, alternatives) that is absent, an empty string, or an empty array; then `\'ADR <id>: supersededBy <x> does not exist\'` if it points to a missing id.\n' +
      '2. Each **supersede cycle** once, as `\'supersede cycle: \'` plus the ids joined with `\' -> \'`, starting at the smallest id and repeating it at the end (`\'7 -> 8 -> 7\'`), cycles ordered by smallest id. Follow `supersededBy` links with a visited list so the walk always ends.\n' +
      '3. For each topic (sorted) with two or more `\'accepted\'` ADRs: `\'topic <topic>: <n> accepted (<ids joined by \', \'>)\'`.',
    fn: 'validateAdrLog',
    cases: [
      [LOG],
      [[full(1, 'x', 'accepted'), full(2, 'y', 'accepted')]],
      [[full(3, 'q', 'superseded', { supersededBy: 2 }), full(2, 'q', 'superseded', { supersededBy: 1 }), full(1, 'q', 'superseded', { supersededBy: 3 }), full(9, 'q', 'accepted', { decision: '' })]],
    ].map((args) => ({ args, expect: validateRef(...args) })),
    starter: S('validateAdrLog(adrs)'),
    solution: code`
      const SECTIONS = ['context', 'decision', 'consequences', 'alternatives'];

      export function validateAdrLog(adrs) {
        const sorted = [...adrs].sort((a, b) => a.id - b.id);
        const byId = new Map(sorted.map((a) => [a.id, a]));
        const errors = [];
        for (const a of sorted) {
          for (const s of SECTIONS) {
            const v = a[s];
            if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) errors.push('ADR ' + a.id + ': missing ' + s);
          }
          if (a.supersededBy !== undefined && !byId.has(a.supersededBy)) {
            errors.push('ADR ' + a.id + ': supersededBy ' + a.supersededBy + ' does not exist');
          }
        }
        const seen = new Set();
        const cycles = [];
        for (const a of sorted) {
          const path = [];
          let cur = a;
          while (cur && !path.includes(cur.id)) {
            path.push(cur.id);
            cur = cur.supersededBy === undefined ? undefined : byId.get(cur.supersededBy);
          }
          if (!cur) continue;
          const cyc = path.slice(path.indexOf(cur.id));
          const min = Math.min(...cyc);
          const rot = [...cyc.slice(cyc.indexOf(min)), ...cyc.slice(0, cyc.indexOf(min))];
          if (seen.has(rot.join(','))) continue;
          seen.add(rot.join(','));
          cycles.push(rot);
        }
        cycles.sort((x, y) => x[0] - y[0]);
        for (const c of cycles) errors.push('supersede cycle: ' + [...c, c[0]].join(' -> '));
        const accepted = {};
        for (const a of sorted) if (a.status === 'accepted') (accepted[a.topic] ??= []).push(a.id);
        for (const topic of Object.keys(accepted).sort()) {
          const ids = accepted[topic];
          if (ids.length > 1) errors.push('topic ' + topic + ': ' + ids.length + ' accepted (' + ids.join(', ') + ')');
        }
        return errors;
      }
    `,
    hints: ['Walk each supersede chain with a path list; stop when you revisit an id or fall off the end.', 'Rotate each cycle so its smallest id comes first, and deduplicate by the rotated string.'],
    explanation: 'The sample log has every problem at once: ADR 5 has no alternatives, ADR 6 has no context and points at a missing ADR 9, ADRs 7 and 8 supersede each other, and search has two accepted ADRs, so nobody can say which decision is current. The visited path is what keeps the cycle walk finite.',
    skills: ['architecture-decisions'],
  }),
  fnEx({
    slug: 'current-decision',
    title: 'Follow the supersede chain',
    prompt:
      'Export `currentDecision(adrs, topic)`. Start at the **lowest-id** ADR on the topic and follow `supersededBy` links (a link to a missing id ends the chain). Return `{ current, chain }`: `chain` lists the ids visited in order and `current` is the last one. If the walk revisits an id (a cycle), stop before repeating it and return `current: null`. Return `null` if no ADR has that topic.',
    fn: 'currentDecision',
    cases: [
      [LOG, 'queue'],
      [LOG, 'search'],
      [LOG, 'cache'],
      [LOG, 'auth'],
      [LOG, 'billing'],
      [[{ id: 2, topic: 'db', supersededBy: 5 }, { id: 5, topic: 'db', supersededBy: 9 }, { id: 9, topic: 'db' }], 'db'],
    ].map((args) => ({ args, expect: currentRef(...args) })),
    starter: S('currentDecision(adrs, topic)'),
    solution: code`
      export function currentDecision(adrs, topic) {
        const byId = new Map(adrs.map((a) => [a.id, a]));
        const onTopic = adrs.filter((a) => a.topic === topic).sort((a, b) => a.id - b.id);
        if (!onTopic.length) return null;
        const chain = [];
        let cur = onTopic[0];
        while (cur && !chain.includes(cur.id)) {
          chain.push(cur.id);
          cur = cur.supersededBy === undefined ? undefined : byId.get(cur.supersededBy);
        }
        return { current: cur ? null : chain[chain.length - 1], chain };
      }
    `,
    hints: ['The loop ends either by falling off the chain (cur is undefined) or by revisiting an id.', "Sort the ADRs on the topic by id and start at the first. Push each id to `chain`; follow `supersededBy` through a map of ids; if the next id is already in `chain`, it is a cycle and `current` is `null`."],
    explanation: 'Queue resolves 1 → 4. Search returns ADR 2 alone, because nothing links 2 to 5: the chain cannot see the second accepted ADR, which is exactly why the linter flags two accepted ADRs on a topic. The cache cycle returns `current: null`, an honest "no current decision" instead of an infinite loop.',
    skills: ['architecture-decisions'],
    reviewOf: ref(M, 'writing-adrs', 'decisions-in-force'),
  }),
  codeEx({
    slug: 'render-adr',
    title: 'Render an ADR as markdown',
    prompt:
      'Export `renderAdr(adr)` returning this exact markdown (lines joined with `\\n`, no trailing newline):\n\n' +
      '```\n# ADR <id>: <title>\n\nStatus: <status>[ (supersedes ADR <n>)][ (superseded by ADR <m>)]\nDate: <YYYY-MM-DD>\n\n## Context\n<context>\n\n## Decision\n<decision>\n\n## Consequences\n- <each consequence>\n\n## Alternatives considered\n- <each alternative>\n```\n\n' +
      'The bracketed parts appear only when `supersedes` / `supersededBy` are set. `date` is a number like `20260115`: format it by slicing its digits (no `Date`). An empty list renders as a single `- none` line. Text is copied verbatim, including any backticks. Build the string with `+` or `join`.',
    starter: S('renderAdr(adr)'),
    solution: code`
      export function renderAdr(adr) {
        const d = String(adr.date);
        const list = (items) => (items.length ? items.map((x) => '- ' + x) : ['- none']);
        let status = 'Status: ' + adr.status;
        if (adr.supersedes !== undefined) status += ' (supersedes ADR ' + adr.supersedes + ')';
        if (adr.supersededBy !== undefined) status += ' (superseded by ADR ' + adr.supersededBy + ')';
        const lines = [
          '# ADR ' + adr.id + ': ' + adr.title,
          '',
          status,
          'Date: ' + d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8),
          '',
          '## Context',
          adr.context,
          '',
          '## Decision',
          adr.decision,
          '',
          '## Consequences',
          ...list(adr.consequences),
          '',
          '## Alternatives considered',
          ...list(adr.alternatives),
        ];
        return lines.join('\\n');
      }
    `,
    tests: [
      t('an accepted ADR that supersedes another', `${has('renderAdr')}
        const adr = {
          id: 7, title: 'Move PDF generation to a queue', status: 'accepted', supersedes: 3, date: 20260115,
          context: 'Month-end PDF rendering triples API p99.', decision: 'Render PDFs in background workers.',
          consequences: ['API latency is isolated', 'PDFs appear after a short delay'], alternatives: ['Bigger API servers'],
        };
        const expected = [
          '# ADR 7: Move PDF generation to a queue', '', 'Status: accepted (supersedes ADR 3)', 'Date: 2026-01-15', '',
          '## Context', 'Month-end PDF rendering triples API p99.', '', '## Decision', 'Render PDFs in background workers.', '',
          '## Consequences', '- API latency is isolated', '- PDFs appear after a short delay', '',
          '## Alternatives considered', '- Bigger API servers',
        ].join('\\n');
        assert.strictEqual(mod.renderAdr(adr), expected);`),
      t('backticks, empty lists, and a superseded status', `${has('renderAdr')}
        const adr = {
          id: 12, title: 'Use \`pg_trgm\` for fuzzy search', status: 'superseded', supersededBy: 15, date: 20251231,
          context: 'Typos return no results.', decision: 'Add a trigram index.', consequences: [], alternatives: [],
        };
        const out = mod.renderAdr(adr);
        assert.strictEqual(out.split('\\n')[0], '# ADR 12: Use \`pg_trgm\` for fuzzy search');
        assert.strictEqual(out.split('\\n')[2], 'Status: superseded (superseded by ADR 15)');
        assert.strictEqual(out.split('\\n')[3], 'Date: 2025-12-31');
        assert.ok(out.endsWith('## Consequences\\n- none\\n\\n## Alternatives considered\\n- none'), 'empty lists render as - none');
        assert.ok(!out.endsWith('\\n'), 'no trailing newline');`),
      { name: "both supersede links, a zero-padded date, no trailing newline", code: "assert.equal(typeof mod.renderAdr, 'function', 'export a function named renderAdr');\nconst out = mod.renderAdr({ id: 4, title: 'Split the read model', status: 'superseded', supersedes: 2, supersededBy: 9, date: 20260305, context: 'Reports slow down checkout.', decision: 'Serve reports from a replica.', consequences: ['Reports lag by seconds'], alternatives: ['Cache reports', 'Bigger primary'] });\nassert.strictEqual(out, ['# ADR 4: Split the read model', '', 'Status: superseded (supersedes ADR 2) (superseded by ADR 9)', 'Date: 2026-03-05', '', '## Context', 'Reports slow down checkout.', '', '## Decision', 'Serve reports from a replica.', '', '## Consequences', '- Reports lag by seconds', '', '## Alternatives considered', '- Cache reports', '- Bigger primary'].join('\\n'));" },
    ],
    hints: ['Build an array of lines and join once at the end.', 'Slice the date string at 4, 6 and 8.', 'Use concatenation, not template literals, so backticks in titles stay plain text.'],
    explanation: 'Treating the ADR as data and rendering it with a fixed template is what lets a team lint, index and search its decision log. Slicing the numeric date avoids timezone surprises, and an explicit `- none` makes "we considered no alternatives" visible instead of silently empty, which reviewers should question.',
    skills: ['architecture-decisions'],
  }),
  outputEx({
    slug: 'output-adr-chain',
    title: 'Which decision is current?',
    code: code`
      const adrs = [
        { id: 1, topic: 'queue', title: 'Use cron jobs', supersededBy: 4 },
        { id: 4, topic: 'queue', title: 'Jobs table with SKIP LOCKED', supersededBy: 9 },
        { id: 9, topic: 'queue', title: 'Managed queue service' },
      ];
      const byId = new Map(adrs.map((a) => [a.id, a]));
      let cur = byId.get(1);
      const chain = [];
      while (cur) {
        chain.push(cur.id + ' ' + cur.title);
        cur = byId.get(cur.supersededBy);
      }
      console.log(chain.join(' => '));
      console.log('current:', chain[chain.length - 1]);`,
    hints: ['Follow supersededBy until there is no next ADR.'],
    explanation: 'The chain reads 1 → 4 → 9, and the current decision is ADR 9. Reading the whole chain also tells the story: cron jobs were replaced by a database-backed queue, then by a managed service, each with its own recorded reasons.',
  }),
  spotEx({
    slug: 'spot-two-accepted',
    title: 'False conflicts in the ADR linter',
    prompt: 'The linter reports topic `queue` as a conflict when it has ADR 3 (accepted) and ADR 5 (proposed). Only two **accepted** ADRs on one topic should conflict. Click the buggy line.',
    code: code`
      function topicConflicts(adrs) {
        const byTopic = {};
        for (const a of adrs) {
          if (a.status === 'rejected') continue;
          (byTopic[a.topic] ??= []).push(a.id);
        }
        return Object.keys(byTopic).filter((t) => byTopic[t].length > 1).sort();
      }`,
    bugLines: [4],
    hints: ['Which statuses should be counted at all?'],
    explanation: 'Line 4 skips only rejected ADRs, so proposed, superseded and deprecated ones are counted as if they were in force. It must keep only accepted ones: `if (a.status !== \'accepted\') continue;`. A proposal next to an accepted ADR is normal; it is how decisions get revisited.',
    skills: ['debugging', 'architecture-decisions'],
  }),
  parsonsEx({
    slug: 'parsons-render-adr',
    title: 'Render the ADR sections in order',
    prompt: 'Arrange the lines into a minimal `renderAdr(adr)` that emits the title line, a blank line, the status, then the Context, Decision and Consequences sections in that order, each preceded by a blank line.',
    lines: [
      'function renderAdr(adr) {',
      "  const lines = ['# ADR ' + adr.id + ': ' + adr.title, ''];",
      "  lines.push('Status: ' + adr.status);",
      "  lines.push('', '## Context', adr.context);",
      "  lines.push('', '## Decision', adr.decision);",
      "  lines.push('', '## Consequences', ...adr.consequences.map((c) => '- ' + c));",
      "  return lines.join('\\n');",
      '}',
    ],
    distractors: ["  lines.push('', '## Consequences', adr.consequences);"],
    hints: ['The section order is fixed by the format: context, decision, consequences.'],
    explanation: 'The title starts the array, the status follows the blank line, and each section adds a blank separator, heading and body in the required order. The distractor pushes the consequences array itself, which would render as comma-joined text on one line instead of bullets.',
    skills: ['architecture-decisions'],
  }),
  quiz({
    slug: 'quiz-senior-adr',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "A year ago your team chose a jobs table in Postgres over a broker. Load has grown 5x. How do you handle that decision now?" Which answer shows senior judgment?',
    options: [
      'Check the ADR\'s revisit trigger against current metrics; if it fired, write a new ADR that supersedes it with fresh numbers and options.',
      'Replace the jobs table with an event-streaming platform, a schema registry and a workflow engine, then document the new stack.',
      'Edit the old ADR to say a broker is now the decision, so readers only ever see the current choice and the doc stays tidy.',
      'Keep the jobs table, since an accepted ADR is a commitment the team made, and revisiting it would undermine trust in the process.',
    ],
    answer: 0,
    hints: ['Look for evidence, a trigger, and a superseding record.'],
    explanation: 'The first answer uses the trigger the ADR recorded, decides from current evidence, and preserves history with a superseding ADR. The second jumps to an over-engineered stack, the third erases the reasoning that was valid at the time, and the fourth treats an ADR as a vow instead of a record.',
    skills: ['architecture-decisions', 'senior-signals'],
  }),
  writtenEx({
    slug: 'written-adr-pdf-queue',
    title: 'Write the ADR: PDF generation to a queue',
    difficulty: 2,
    prompt: 'Write the ADR for **"Move invoice PDF generation out of the request path"** using the scenario from the worked example (4-20 s per PDF, 40,000 at month end in two hours, API p99 from 300 ms to 900 ms). Use the sections Context, Decision, Status, Consequences, Alternatives considered, and end with a revisit trigger.',
    starter: '# ADR 14: Move invoice PDF generation out of the request path\n\nStatus:\n\n## Context\n\n## Decision\n\n## Consequences\n\n## Alternatives considered\n\nRevisit when:\n',
    solution:
      '# ADR 14: Move invoice PDF generation out of the request path\n\nStatus: accepted\n\n## Context\nRendering an invoice PDF takes 4-20 s and runs on API request threads. At month end we render about 40,000 invoices in two hours, and API p99 latency rises from 300 ms to 900 ms for every endpoint, not just invoices. Users download fewer than half of the PDFs within a week.\n\n## Decision\nPDFs are rendered by a separate worker pool that reads jobs from a jobs table (one job per invoice, keyed by invoice id). The download endpoint returns 202 with a status link while a PDF is pending and the file once it is ready. Workers scale on queue depth.\n\n## Consequences\n- API latency no longer depends on PDF volume.\n- Month-end load is absorbed by the queue; workers can be scaled independently or run on cheaper interruptible capacity.\n- Retries are safe because the job key is the invoice id.\n- Negative: a PDF is not available instantly; at month end users may wait several minutes, so the UI needs a "generating" state and a notification.\n- Negative: one more deployment to monitor (queue depth, job age, failure rate).\n\n## Alternatives considered\n- Bigger API servers: cheapest change, but PDF spikes still compete with every request.\n- A third-party PDF rendering service: less code to own, but invoice data leaves our infrastructure, which raises data-residency questions for EU customers.\n- Pre-render at invoice creation: simple, but wastes work on the majority of PDFs nobody downloads.\n\nRevisit when: month-end p95 job wait exceeds 15 minutes, or download volume makes on-demand rendering more expensive than pre-rendering.',
    rubric: [
      { id: 'mid-context-number', label: 'Mid bar: the context includes the numbers (render time, month-end volume, latency impact).' },
      { id: 'mid-decision-concrete', label: 'Mid bar: the decision is concrete and testable (worker pool, jobs table, 202 + status).' },
      { id: 'mid-alternatives', label: 'Mid bar: at least two alternatives, each with a fair reason for rejection.' },
      { id: 'mid-negative-consequence', label: 'Mid bar: lists at least one negative consequence and how users experience it.' },
      { id: 'senior-trigger', label: 'Senior bar: ends with a measurable revisit trigger.' },
      { id: 'senior-idempotency', label: 'Senior bar: addresses retries or duplicate work (job keyed by invoice id).' },
    ],
    hints: ['Numbers in the context, two sides in the consequences, a trigger at the end.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Being able to produce this in five minutes is also how you answer "tell me about a design decision you made": context, decision, trade-offs, alternatives and what would change your mind.',
    skills: ['architecture-decisions', 'background-jobs'],
  }),
  fnEx({
    slug: 'decisions-in-force',
    title: 'Challenge: which decisions were in force on a date?',
    difficulty: 3,
    prompt:
      'Export `decisionsInForce(adrs, asOf)`. Each ADR is `{ id, topic, status, acceptedOn, retiredOn?, supersededBy? }`; dates are numbers like `20250110`, so plain numeric comparison orders them (no `Date` parsing). An ADR is **in force** on `asOf` when:\n\n' +
      '1. `acceptedOn` is set (not `null`) and `acceptedOn <= asOf`; and\n' +
      '2. it has not ended: its end date is `retiredOn` if set; otherwise, if it has a `supersededBy` pointing to an ADR with an `acceptedOn`, that ADR\'s `acceptedOn`; otherwise it never ends. It is no longer in force on its end date (`asOf >= end`).\n\n' +
      'Return `{ inForce, conflicts }`: `inForce` maps each topic with exactly one ADR in force to that ADR\'s id; `conflicts` lists, sorted, the topics with two or more ADRs in force at once (those topics are left out of `inForce`).',
    fn: 'decisionsInForce',
    cases: [
      [HISTORY, 20240501],
      [HISTORY, 20250110],
      [HISTORY, 20250315],
      [HISTORY, 20250601],
      [HISTORY, 20240101],
    ].map((args) => ({ args, expect: inForceRef(...args) })),
    starter: S('decisionsInForce(adrs, asOf)'),
    solution: code`
      export function decisionsInForce(adrs, asOf) {
        const byId = new Map(adrs.map((a) => [a.id, a]));
        const live = {};
        for (const a of [...adrs].sort((x, y) => x.id - y.id)) {
          if (a.acceptedOn === null || a.acceptedOn === undefined || a.acceptedOn > asOf) continue;
          let end = a.retiredOn ?? null;
          if (end === null && a.supersededBy !== undefined) {
            const next = byId.get(a.supersededBy);
            if (next && next.acceptedOn !== null && next.acceptedOn !== undefined) end = next.acceptedOn;
          }
          if (end !== null && asOf >= end) continue;
          (live[a.topic] ??= []).push(a.id);
        }
        const inForce = {};
        const conflicts = [];
        for (const topic of Object.keys(live).sort()) {
          if (live[topic].length === 1) inForce[topic] = live[topic][0];
          else conflicts.push(topic);
        }
        return { inForce, conflicts };
      }
    `,
    hints: ['Compute each ADR\'s end date first: retiredOn, else the superseding ADR\'s acceptedOn, else none.', 'An ADR is out of force on its end date itself.', 'Group live ids by topic, then split single winners from conflicts.'],
    explanation: 'On 2025-01-10 the queue decision switches from ADR 1 to ADR 3 exactly, because ADR 1 ends on the day its successor is accepted. Proposed ADR 5 never counts. From March 2025 two auth ADRs are both accepted with no supersede link, so auth is a conflict rather than a guess. Answering "what had we decided on that date?" is what an ADR log is for during incident reviews and audits.',
    skills: ['architecture-decisions'],
  }),
]);

// ---------- Lesson 2: defending decisions ----------

const defending = lesson('defending-decisions', 'Defending, revisiting and reversing decisions', `
## Decisions under pushback, and decisions over time

Interviewers push back on purpose ("why not microservices from day one?", "why not a real broker?") to see whether you can hold a position with evidence and still change your mind for the right reason. A dependable shape, extending course 54's trade-off sentence:

1. **Restate the constraint** that drove the choice ("we have one team and must ship in a quarter").
2. **Compare** honestly: what the alternative does better, and what it costs here.
3. **Decide**, out loud.
4. **Give the switch condition**: the measurable trigger that would change the answer, which is exactly what an ADR's revisit trigger records.

Not all decisions deserve the same caution. A **two-way door** (a library choice behind an interface, a feature flag) is cheap to reverse, so decide fast. A **one-way door** (migrating data to a new store, publishing an external API contract, a vendor contract) is expensive to undo, so slow down, prototype, and write the ADR.

Decisions also drift. A **fitness function** is an automated check that keeps a decision true: "no module imports another module's internals", "p95 search latency under 300 ms", "zero cross-tenant queries". When a fitness function fails or a revisit trigger fires, the decision is due for review.

### Worked example: checking fitness functions

\`\`\`js
const OPS = { '<': (a, b) => a < b, '<=': (a, b) => a <= b, '==': (a, b) => a === b,
              '>=': (a, b) => a >= b, '>': (a, b) => a > b };
function fitnessReport(metrics, fns) {
  return fns.map((f) => {
    const actual = metrics[f.metric];                       // may be missing
    if (actual === undefined) return { name: f.name, actual: null, pass: false };
    return { name: f.name, actual, pass: OPS[f.op](actual, f.threshold) };
  });
}
\`\`\`

Line by line: a lookup table maps each operator symbol to a comparison, so the check is data, not code. A missing metric fails the check rather than silently passing, because "we stopped measuring it" is how decisions rot. Each result keeps the actual value so a report can say "p95 is 340 ms against a 300 ms budget", not just "failed".

### Mid vs senior

| A mid answer says... | A senior answer adds... |
|---|---|
| Defends the choice, or abandons it under pressure. | Restates the constraint, concedes what the alternative does better, and decides. |
| "We can change it later." | Whether it is a one-way or two-way door, and how much it costs to undo. |
| "We'll keep an eye on it." | A fitness function and a revisit trigger with numbers. |
| "That decision was wrong." | Whether it was wrong given what was known then, and what new evidence changed. |

### Common mistakes

- Treating pushback as a signal you are wrong and switching answers without new information.
- Applying one-way-door caution to every small choice, which slows everything.
- Fitness functions that pass when the metric is missing.
- Judging past decisions by outcomes alone instead of by the information available at the time.
`, [
  quiz({
    slug: 'quiz-two-way-door',
    prompt: 'Which decision is a two-way door that you should make quickly?',
    options: [
      'Choosing a date library used behind your own small wrapper module',
      'Migrating all customer data to a new database engine',
      'Publishing v1 of a public API that partners will integrate against',
      'Signing a three-year committed-spend contract with a vendor',
    ],
    answer: 0,
    hints: ['Which one can be undone cheaply next month?'],
    explanation: 'A library behind your own wrapper can be swapped in a day. Data migrations, published external contracts and long vendor commitments are one-way doors: expensive to reverse, so they deserve prototypes and an ADR.',
    skills: ['architecture-decisions'],
  }),
  flashcard({
    slug: 'card-fitness-function',
    front: 'What is an architectural fitness function? Give an example.',
    back: 'An automated, repeatable check that a decision still holds, run in CI or monitoring. Examples: "no module imports another module\'s internals", "search p95 under 300 ms", "zero queries without a tenant filter".',
    explanation: 'Fitness functions turn "we decided X" into something that fails loudly when X stops being true.',
  }),
  stepsEx({
    slug: 'worked-trigger-fired',
    title: 'A revisit trigger fires',
    prompt: 'ADR 12 (accepted last year): "Keep one modular monolith. Revisit when deploy queue time exceeds 30 minutes or three teams block each other weekly." This quarter: four teams, deploys queue for 45 minutes. The interviewer asks: "Was the original decision wrong?"',
    steps: [
      { text: 'Separate the decision from its outcome. Last year there were two teams and 10-minute deploys; the ADR recorded exactly when to revisit.',
        question: 'How should you judge the original decision?', options: ['Against what was known then: it was reasonable, and its trigger is doing its job now', 'By today\'s outcome: deploys are slow now, so the original decision was simply the wrong one', 'It cannot be judged'], answer: 0 },
      { text: 'The trigger fired, which is the decision working as designed. Next, gather evidence for the new decision rather than assuming the answer is "microservices".',
        question: 'What should you check first?', options: ['Whether the queue time comes from build/test slowness or from teams coupling through shared modules', 'Which service mesh to adopt', 'How many microservices competitors run'], answer: 0 },
      { text: 'If the build is just slow, caching and parallel tests may fix it in weeks. If teams genuinely collide in shared modules, the extraction-candidate analysis from the boundaries module picks the first seam.',
        question: 'How is the new decision recorded?', options: ['A new ADR that supersedes ADR 12, with current numbers and the chosen first extraction', 'Edit ADR 12 in place to say it was a mistake, so nobody follows the old reasoning again', 'No record; just start splitting'], answer: 0 },
      { text: 'Write ADR 19, superseding ADR 12: context with today\'s numbers, the options (faster pipeline, extract notifications first, extract billing), the decision, and a new trigger. Saying "the trigger fired, so we re-decided with new evidence" is the senior answer to "were you wrong?"' },
    ],
    hints: ['Judge decisions by the information available when they were made.'],
    explanation: 'A fired trigger is the planned outcome of a good decision, not proof it was bad. The strong answer separates outcome from process, investigates before re-deciding, and records the new decision as a superseding ADR.',
    skills: ['architecture-decisions', 'service-boundaries'],
    reviewOf: ref(M, 'defending-decisions', 'written-was-it-wrong'),
  }),
  fnEx({
    slug: 'fitness-report',
    title: 'Run fitness functions',
    prompt:
      'Export `fitnessReport(metrics, fns)`. `metrics` maps names to numbers; each fitness function is `{ name, metric, op, threshold }` with `op` one of `\'<\'`, `\'<=\'`, `\'==\'`, `\'>=\'`, `\'>\'`. For each function return `{ name, actual, threshold, pass }`, where `pass` is `actual op threshold`. A missing metric gives `actual: null` and `pass: false`. Return `{ results, failing }` with `failing` the names of failed checks in order.',
    fn: 'fitnessReport',
    cases: [
      [{ searchP95Ms: 340, crossTenantQueries: 0, deepImports: 3, errorRate: 0.004 },
        [{ name: 'search p95', metric: 'searchP95Ms', op: '<=', threshold: 300 }, { name: 'tenant isolation', metric: 'crossTenantQueries', op: '==', threshold: 0 },
          { name: 'no deep imports', metric: 'deepImports', op: '==', threshold: 0 }, { name: 'error budget', metric: 'errorRate', op: '<', threshold: 0.01 },
          { name: 'coverage', metric: 'coveragePct', op: '>=', threshold: 80 }]],
      [{ x: 5 }, [{ name: 'boundary', metric: 'x', op: '<=', threshold: 5 }, { name: 'strict', metric: 'x', op: '<', threshold: 5 }, { name: 'min', metric: 'x', op: '>', threshold: 4 }]],
      [{"errors":0,"p95":200},[{"name":"no errors","metric":"errors","op":"==","threshold":0},{"name":"p95 under 200","metric":"p95","op":"<","threshold":200},{"name":"p95 at most 200","metric":"p95","op":"<=","threshold":200},{"name":"uptime","metric":"uptime","op":">=","threshold":99.9}]],
    ].map((args) => ({ args, expect: fitnessRef(...args) })),
    starter: S('fitnessReport(metrics, fns)'),
    solution: code`
      const OPS = {
        '<': (a, b) => a < b, '<=': (a, b) => a <= b, '==': (a, b) => a === b,
        '>=': (a, b) => a >= b, '>': (a, b) => a > b,
      };

      export function fitnessReport(metrics, fns) {
        const results = fns.map((f) => {
          const actual = metrics[f.metric];
          if (actual === undefined) return { name: f.name, actual: null, threshold: f.threshold, pass: false };
          return { name: f.name, actual, threshold: f.threshold, pass: OPS[f.op](actual, f.threshold) };
        });
        return { results, failing: results.filter((r) => !r.pass).map((r) => r.name) };
      }
    `,
    hints: ['A lookup table from operator to comparison keeps it short.', "Check `metrics[f.metric] === undefined` before comparing, so a metric whose value is `0` still counts as present."],
    explanation: 'Search latency (340 against 300) and deep imports fail, and coverage fails because nobody reports it, which is deliberate: an unmeasured fitness function is a failing one. The boundary case shows why the operator matters: 5 passes `<= 5` and fails `< 5`.',
    skills: ['architecture-decisions'],
    reviewOf: ref(M, 'defending-decisions', 'decision-review'),
  }),
  fnEx({
    slug: 'revisit-due',
    title: 'Which decisions are due for a revisit?',
    prompt:
      'Export `revisitDue(adrs, metrics)`. Each ADR is `{ id, status, revisitWhen }` where `revisitWhen` is `{ metric, op, value }` or `null` (`op` as in fitness functions). Return `[{ id, metric, actual }]` for **accepted** ADRs whose trigger is met (`metrics[metric] op value`), sorted by id. Missing metrics never trigger.',
    fn: 'revisitDue',
    cases: [
      [[{ id: 9, status: 'accepted', revisitWhen: { metric: 'deployQueueMin', op: '>', value: 30 } }, { id: 4, status: 'accepted', revisitWhen: { metric: 'jobsPerSec', op: '>=', value: 500 } },
        { id: 6, status: 'superseded', revisitWhen: { metric: 'jobsPerSec', op: '>=', value: 10 } }, { id: 7, status: 'accepted', revisitWhen: null },
        { id: 8, status: 'accepted', revisitWhen: { metric: 'vendorBill', op: '>', value: 20000 } }],
        { deployQueueMin: 45, jobsPerSec: 500 }],
      [[{ id: 1, status: 'accepted', revisitWhen: { metric: 'm', op: '<', value: 1 } }], { m: 1 }],
      [[{"id":12,"status":"accepted","revisitWhen":{"metric":"qps","op":">=","value":500}},{"id":3,"status":"accepted","revisitWhen":{"metric":"qps","op":">","value":500}},{"id":7,"status":"superseded","revisitWhen":{"metric":"qps","op":">=","value":1}},{"id":5,"status":"accepted","revisitWhen":null},{"id":1,"status":"accepted","revisitWhen":{"metric":"missing","op":"<","value":10}},{"id":2,"status":"accepted","revisitWhen":{"metric":"errors","op":"==","value":0}}],{"qps":500,"errors":0}],
    ].map((args) => ({ args, expect: revisitRef(...args) })),
    starter: S('revisitDue(adrs, metrics)'),
    solution: code`
      const OPS = {
        '<': (a, b) => a < b, '<=': (a, b) => a <= b, '==': (a, b) => a === b,
        '>=': (a, b) => a >= b, '>': (a, b) => a > b,
      };

      export function revisitDue(adrs, metrics) {
        return adrs
          .filter((a) => a.status === 'accepted' && a.revisitWhen)
          .filter((a) => metrics[a.revisitWhen.metric] !== undefined && OPS[a.revisitWhen.op](metrics[a.revisitWhen.metric], a.revisitWhen.value))
          .sort((a, b) => a.id - b.id)
          .map((a) => ({ id: a.id, metric: a.revisitWhen.metric, actual: metrics[a.revisitWhen.metric] }));
      }
    `,
    hints: ['Filter by status first, then by the trigger.', "Skip ADRs whose `revisitWhen` is `null` and those whose metric is missing, then sort a copy by `id` before mapping to `{ id, metric, actual }`."],
    explanation: 'The jobs-per-second trigger fires exactly at 500 because it is `>=`, and the deploy queue trigger fires at 45 minutes. Superseded ADRs are history and never trigger. A missing vendor-bill metric does not trigger, which is the opposite of fitness functions: a trigger reopens a decision, so it should fire only on evidence.',
    skills: ['architecture-decisions'],
  }),
  fnEx({
    slug: 'reversibility',
    title: 'One-way or two-way door?',
    prompt:
      'Export `reversibility(decision)` where `decision` is `{ dataMigrated, externalContracts, vendorLockIn, teamRetrained, weeksToUndo }`. Score it, collecting factors in this order: `dataMigrated` +3 `\'data migrated\'`; `externalContracts` +3 `\'external contracts\'`; `vendorLockIn` +2 `\'vendor lock-in\'`; `teamRetrained` +1 `\'team retrained\'`; then `weeksToUndo > 12` +3 `\'over a quarter to undo\'`, or else `weeksToUndo > 4` +2 `\'over a month to undo\'`. Return `{ score, doorType, factors }` with `doorType` `\'one-way\'` when `score >= 5`, else `\'two-way\'`. (A toy weighting; the point is naming the factors.)',
    fn: 'reversibility',
    cases: [
      [{ dataMigrated: true, externalContracts: false, vendorLockIn: false, teamRetrained: false, weeksToUndo: 20 }],
      [{ dataMigrated: false, externalContracts: false, vendorLockIn: false, teamRetrained: true, weeksToUndo: 1 }],
      [{ dataMigrated: false, externalContracts: true, vendorLockIn: true, teamRetrained: false, weeksToUndo: 6 }],
      [{ dataMigrated: false, externalContracts: false, vendorLockIn: true, teamRetrained: true, weeksToUndo: 5 }],
    ].map((args) => ({ args, expect: reversibilityRef(...args) })),
    starter: S('reversibility(decision)'),
    solution: code`
      export function reversibility(d) {
        let score = 0;
        const factors = [];
        if (d.dataMigrated) { score += 3; factors.push('data migrated'); }
        if (d.externalContracts) { score += 3; factors.push('external contracts'); }
        if (d.vendorLockIn) { score += 2; factors.push('vendor lock-in'); }
        if (d.teamRetrained) { score += 1; factors.push('team retrained'); }
        if (d.weeksToUndo > 12) { score += 3; factors.push('over a quarter to undo'); }
        else if (d.weeksToUndo > 4) { score += 2; factors.push('over a month to undo'); }
        return { score, doorType: score >= 5 ? 'one-way' : 'two-way', factors };
      }
    `,
    hints: ['The two time factors are exclusive: use else-if.'],
    explanation: 'A data migration that takes five months to undo scores 6, a one-way door. Retraining a team on a library is a two-way door. Lock-in plus retraining plus five weeks scores exactly 5: the threshold is where you slow down and prototype. Naming the factors is what lets you say why a decision deserves an ADR.',
    skills: ['architecture-decisions'],
  }),
  outputEx({
    slug: 'output-fitness',
    title: 'A fitness report',
    code: code`
      const metrics = { searchP95Ms: 340, crossTenantQueries: 0, moduleCycles: 1 };
      const checks = [
        ['search p95 <= 300', metrics.searchP95Ms <= 300],
        ['cross-tenant queries == 0', metrics.crossTenantQueries === 0],
        ['module cycles == 0', metrics.moduleCycles === 0],
        ['coverage >= 80', metrics.coveragePct >= 80],
      ];
      for (const [name, pass] of checks) console.log((pass ? 'PASS ' : 'FAIL ') + name);
      console.log('failing:', checks.filter(([, p]) => !p).length + ' of ' + checks.length);`,
    hints: ['What is `undefined >= 80`?'],
    explanation: 'Search latency and the module cycle fail on their numbers. Coverage fails because `undefined >= 80` is false: a missing metric fails, which is the safe default. Three of four checks fail, and each one names the decision it protects.',
  }),
  spotEx({
    slug: 'spot-fitness-op',
    title: 'A boundary that never passes',
    prompt: 'The fitness function `{ metric: \'searchP95Ms\', op: \'<=\', threshold: 300 }` fails when p95 is exactly 300 ms. It should pass. Click the buggy line.',
    code: code`
      function check(actual, op, threshold) {
        if (actual === undefined) return false;
        if (op === '<') return actual < threshold;
        if (op === '<=') return actual < threshold;
        if (op === '>=') return actual >= threshold;
        if (op === '>') return actual > threshold;
        return actual === threshold;
      }`,
    bugLines: [4],
    hints: ['Compare lines 3 and 4.'],
    explanation: 'Line 4 implements `<=` as `<`, so a value exactly at the budget fails. Boundary values are where fitness functions are most often wrong, which is why the drill tests a value equal to the threshold.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-pushback-move',
    title: 'Pushback to the right move',
    prompt: 'Match each interviewer pushback with the strongest move.',
    pairs: [
      ['"Why not microservices from day one?"', 'Restate the team-size constraint and give the split trigger'],
      ['"Isn\'t Postgres a bad queue?"', 'Concede the limits, show our volume fits, name the switch point'],
      ['"What if you are wrong about the load?"', 'Point to the fitness function that would tell us'],
      ['"That migration sounds risky."', 'Call it a one-way door and describe the prototype and rollback'],
      ['"You chose differently last time."', 'Explain what new evidence changed the decision'],
    ],
    hints: ['Each pushback tests a different habit: constraint, concession, measurement, reversibility, evidence.'],
    explanation: 'Strong defenses are not stubbornness: they restate constraints, concede real weaknesses, rely on measurements, match caution to reversibility, and change positions only for new evidence.',
  }),
  quiz({
    slug: 'quiz-senior-pushback',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "I think using Postgres as your job queue is a mistake. Convince me." Which answer shows senior judgment?',
    options: [
      'At 50 jobs a second, SKIP LOCKED handles it with jobs in the same transaction as writes; a broker wins past a few thousand a second, our trigger.',
      'You are right; I would switch to a distributed log with partitioned consumers, a schema registry, a dead-letter topic and exactly-once processing to be safe.',
      'Postgres is reliable and everyone on the team already knows it well, so it is the safest choice and there is no reason to change it.',
      'It depends on many factors, so I would want to gather more requirements and benchmarks before committing to either a database or a broker.',
    ],
    answer: 0,
    hints: ['Look for a number, a concrete benefit, a concession, and a trigger.'],
    explanation: 'The first answer grounds the choice in current volume, names a real benefit (transactional enqueue), concedes where a broker wins, and states the switch point. The second caves into an over-engineered stack, the third defends without evidence, and the fourth avoids deciding.',
    skills: ['architecture-decisions', 'senior-signals'],
  }),
  writtenEx({
    slug: 'written-postgres-queue',
    title: 'Mock answer: defend Postgres as the job queue',
    difficulty: 2,
    prompt: 'Interviewer: **"I would push back on using a Postgres table as your job queue. Why not a real message broker?"** Your system enqueues about 50 jobs per second at peak (emails, PDF renders, webhooks). Answer in 6-10 sentences using restate, compare, decide, and switch condition.',
    starter: 'Constraint I am optimizing for:\n\nWhat a broker does better:\n\nWhy the table wins here:\n\nDecision:\n\nSwitch condition:\n',
    solution:
      'The constraint I am optimizing for is correctness with a small team: jobs must be created exactly when the business change commits, and we have no one to run new infrastructure. A broker does some things better: much higher throughput, fan-out to many consumers, and features like delayed delivery and dead-letter queues built in. But at about 50 jobs per second at peak, a jobs table with `FOR UPDATE SKIP LOCKED` workers is far below what Postgres handles, and inserting the job in the same transaction as the order means no lost or phantom jobs, without building an outbox relay. We also already back up, monitor and understand Postgres, so the operational cost is close to zero. So I would keep the table, with an index on (status, run_at), a retention job that deletes finished rows, and alerts on the oldest pending job\'s age. I would switch when we approach a few thousand jobs per second, when table bloat or lock contention shows up in metrics, or when several independent consumers need the same events, because those are the cases where a broker\'s strengths start to matter. I would write that trigger into the ADR so the decision gets revisited on evidence rather than on preference.',
    rubric: [
      { id: 'mid-restate', label: 'Mid bar: restates the constraint driving the choice (correctness, small team).' },
      { id: 'mid-concede', label: 'Mid bar: concedes concrete things a broker does better.' },
      { id: 'mid-number', label: 'Mid bar: uses the stated volume to show the table is sufficient.' },
      { id: 'senior-transactional', label: 'Senior bar: names the transactional-enqueue benefit (no lost or phantom jobs without an outbox relay).' },
      { id: 'senior-operations-trigger', label: 'Senior bar: names operational safeguards (index, retention, oldest-job alert) and a measurable switch trigger.' },
    ],
    hints: ['Restate, compare, decide, switch.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The concession is what makes the defense credible; the switch condition is what makes it safe to accept.',
    skills: ['architecture-decisions', 'background-jobs'],
  }),
  writtenEx({
    slug: 'written-was-it-wrong',
    title: 'Senior follow-up: was your decision wrong?',
    difficulty: 3,
    prompt: 'Interviewer: **"Eighteen months ago you chose a modular monolith. Now there are four teams, deploys queue for 45 minutes, and an engineer says your decision held the company back. Was it wrong? What do you do now?"** Answer in 10-14 sentences: how you judge the past decision, what evidence you gather, the options, the new decision, how you record it, and what you learned.',
    starter: 'Judging the original decision:\n\nEvidence I gather now:\n\nOptions:\n\nNew decision:\n\nHow it is recorded:\n\nWhat I learned:\n',
    solution:
      'I would judge the original decision against what we knew then, not against today\'s outcome: with two teams and ten-minute deploys, a modular monolith let us ship faster than a services split would have, and the ADR recorded a trigger of 30-minute deploy queues or weekly cross-team blocking. That trigger has now fired, which means the decision process worked; the question is what to decide next. I would gather evidence before agreeing with the engineer: break the 45 minutes into build, test and deploy time, count how often teams block each other and on which modules, and pull the module import graph and table ownership. If most of the time is a slow test suite, a pipeline fix (caching, test splitting, per-module test selection) could cut queues to fifteen minutes in a few weeks, and splitting would not have helped anyway. If teams genuinely collide because they share modules, the options are to keep the monolith but give each team its own deploy pipeline for its modules, or to extract the module with the cleanest seam: few dependents, no cycles, owns its tables. Assuming both causes are present, I would do the pipeline fix immediately and extract one service, likely notifications, as the first seam, with success measured by deploy queue time and coordinated deploys. I would record it as a new ADR that supersedes the old one, with today\'s numbers, the options, the decision and a new trigger for the next extraction, and I would link the engineer\'s concern in the context so they see it shaped the outcome. What I learned is that our trigger was right but our monitoring was late: deploy queue time crossed 30 minutes months before anyone looked, so I would add it to the team dashboard as a fitness function. I would also say plainly that if I had known we would grow to four teams in eighteen months, I would have invested in per-module pipelines earlier.',
    rubric: [
      { id: 'mid-judge-then', label: 'Mid bar: judges the past decision by the information available at the time, not only by outcome.' },
      { id: 'mid-evidence', label: 'Mid bar: gathers concrete evidence (time breakdown, blocking frequency, import graph) before re-deciding.' },
      { id: 'mid-options', label: 'Mid bar: lays out more than one option, including a non-split fix.' },
      { id: 'senior-supersede', label: 'Senior bar: records the new decision as a superseding ADR with a new trigger.' },
      { id: 'senior-owns-mistake', label: 'Senior bar: owns a real lesson (late monitoring, earlier investment) without being defensive.' },
      { id: 'senior-fitness', label: 'Senior bar: turns the lesson into a fitness function or dashboard metric.' },
    ],
    hints: ['Separate decision quality from outcome.', 'Admit one specific thing you would do differently.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior signals are separating decision quality from outcome, investigating before conceding, superseding rather than rewriting history, and owning a concrete lesson that changes how the team works.',
    skills: ['architecture-decisions', 'senior-signals'],
  }),
  codeEx({
    slug: 'decision-review',
    title: 'Challenge: a decision review report',
    difficulty: 3,
    prompt:
      'Export `decisionReview(adrs, metrics, now)`. Only ADRs with `status: \'accepted\'` are reviewed. Each has `{ id, acceptedOn, reviewEveryDays, revisitWhen, fitness, reversibility }`: `acceptedOn` and `now` are day numbers, `revisitWhen` is `{ metric, op, value }` or `null`, `fitness` is a list of fitness functions `{ name, metric, op, threshold }`, and `reversibility` holds the flags from the `reversibility` drill. Operators are `<`, `<=`, `==`, `>=`, `>`.\n\n' +
      'For each ADR collect reasons in this order:\n' +
      '1. `\'trigger met: <metric>\'` if its revisit trigger is met (a missing metric never triggers);\n' +
      '2. `\'fitness failing: <name>\'` for each failing fitness function, in order (a missing metric fails);\n' +
      '3. `\'stale: <days> days\'` if `now - acceptedOn > reviewEveryDays`.\n\n' +
      '`action` is `\'revisit\'` if there is any trigger or fitness reason, else `\'review-soon\'` if stale, else `\'ok\'`. `doorType` uses the reversibility scoring (data migrated +3, external contracts +3, vendor lock-in +2, team retrained +1, weeksToUndo > 12 +3 or > 4 +2; one-way when the score is at least 5).\n\n' +
      'Return `[{ id, action, doorType, reasons }]` sorted by action (revisit, review-soon, ok), then one-way before two-way, then id.',
    starter: S('decisionReview(adrs, metrics, now)'),
    solution: code`
      const OPS = {
        '<': (a, b) => a < b, '<=': (a, b) => a <= b, '==': (a, b) => a === b,
        '>=': (a, b) => a >= b, '>': (a, b) => a > b,
      };

      function doorType(d) {
        let score = 0;
        if (d.dataMigrated) score += 3;
        if (d.externalContracts) score += 3;
        if (d.vendorLockIn) score += 2;
        if (d.teamRetrained) score += 1;
        if (d.weeksToUndo > 12) score += 3;
        else if (d.weeksToUndo > 4) score += 2;
        return score >= 5 ? 'one-way' : 'two-way';
      }

      export function decisionReview(adrs, metrics, now) {
        const ACTION = { revisit: 0, 'review-soon': 1, ok: 2 };
        const rows = [];
        for (const a of adrs) {
          if (a.status !== 'accepted') continue;
          const reasons = [];
          const tr = a.revisitWhen;
          if (tr && metrics[tr.metric] !== undefined && OPS[tr.op](metrics[tr.metric], tr.value)) reasons.push('trigger met: ' + tr.metric);
          for (const f of a.fitness ?? []) {
            const actual = metrics[f.metric];
            if (actual === undefined || !OPS[f.op](actual, f.threshold)) reasons.push('fitness failing: ' + f.name);
          }
          const urgent = reasons.length > 0;
          const age = now - a.acceptedOn;
          if (age > a.reviewEveryDays) reasons.push('stale: ' + age + ' days');
          const action = urgent ? 'revisit' : reasons.length ? 'review-soon' : 'ok';
          rows.push({ id: a.id, action, doorType: doorType(a.reversibility ?? {}), reasons });
        }
        return rows.sort((x, y) =>
          ACTION[x.action] - ACTION[y.action] ||
          (x.doorType === y.doorType ? 0 : x.doorType === 'one-way' ? -1 : 1) ||
          x.id - y.id);
      }
    `,
    tests: [
      t('a review across five ADRs', `${has('decisionReview')}
        const adrs = ${JSON.stringify(REVIEW_ADRS)};
        const metrics = { jobsPerSec: 650, queueP95Ms: 900, largestTenantShare: 0.22, crossTenantQueries: 2, searchP95Ms: 280 };
        assert.deepStrictEqual(mod.decisionReview(adrs, metrics, 900), [
          { id: 5, action: 'revisit', doorType: 'one-way', reasons: ['fitness failing: no cross-tenant queries', 'stale: 800 days'] },
          { id: 3, action: 'revisit', doorType: 'two-way', reasons: ['trigger met: jobsPerSec', 'stale: 500 days'] },
          { id: 8, action: 'ok', doorType: 'one-way', reasons: [] },
          { id: 11, action: 'ok', doorType: 'two-way', reasons: [] },
        ]);`),
      t('staleness alone and missing metrics', `${has('decisionReview')}
        const adrs = ${JSON.stringify(REVIEW_ADRS)};
        const metrics = { queueP95Ms: 900, crossTenantQueries: 0, largestTenantShare: 0.31 };
        assert.deepStrictEqual(mod.decisionReview(adrs, metrics, 900), [
          { id: 5, action: 'revisit', doorType: 'one-way', reasons: ['trigger met: largestTenantShare', 'stale: 800 days'] },
          { id: 8, action: 'revisit', doorType: 'one-way', reasons: ['fitness failing: search p95 under 300ms'] },
          { id: 3, action: 'review-soon', doorType: 'two-way', reasons: ['stale: 500 days'] },
          { id: 11, action: 'ok', doorType: 'two-way', reasons: [] },
        ]);`),
      { name: "boundaries: age equal to the interval, door scores of 5, skipped statuses", code: "assert.equal(typeof mod.decisionReview, 'function', 'export a function named decisionReview');\nconst adrs = [\n  { id: 2, status: 'accepted', acceptedOn: 100, reviewEveryDays: 200, revisitWhen: null, fitness: [], reversibility: { dataMigrated: true, weeksToUndo: 12 } },\n  { id: 1, status: 'accepted', acceptedOn: 99, reviewEveryDays: 200, revisitWhen: null, fitness: [], reversibility: { vendorLockIn: true, teamRetrained: true, weeksToUndo: 4 } },\n  { id: 4, status: 'accepted', acceptedOn: 300, reviewEveryDays: 10, revisitWhen: { metric: 'qps', op: '>', value: 100 }, fitness: [], reversibility: { weeksToUndo: 13 } },\n  { id: 3, status: 'accepted', acceptedOn: 300, reviewEveryDays: 10, revisitWhen: null, fitness: [], reversibility: { externalContracts: true, vendorLockIn: true, weeksToUndo: 0 } },\n  { id: 9, status: 'proposed', acceptedOn: 0, reviewEveryDays: 1, revisitWhen: { metric: 'qps', op: '>', value: 0 }, fitness: [], reversibility: { weeksToUndo: 0 } },\n];\nassert.deepStrictEqual(mod.decisionReview(adrs, { qps: 100 }, 300), [\n  { id: 1, action: 'review-soon', doorType: 'two-way', reasons: ['stale: 201 days'] },\n  { id: 2, action: 'ok', doorType: 'one-way', reasons: [] },\n  { id: 3, action: 'ok', doorType: 'one-way', reasons: [] },\n  { id: 4, action: 'ok', doorType: 'two-way', reasons: [] },\n]);" },
    ],
    hints: ['Decide whether the ADR is urgent before adding the staleness reason.', 'Superseded ADRs are skipped entirely.', 'Sort with three keys: action rank, door type, id.'],
    explanation: 'The tenancy ADR comes first: a fitness function is failing on a one-way-door decision, the combination that most deserves attention. The queue ADR\'s trigger fired, so it is also due. A stale but healthy decision only needs a calendar review. Missing metrics behave differently by design: they cannot fire a trigger, but they fail a fitness function. This report is what a quarterly architecture review looks like when decisions are data.',
    skills: ['architecture-decisions'],
  }),
]);

export default module_(M, 'Decisions: ADRs, Defense & Revisiting', [writingAdrs, defending]);
