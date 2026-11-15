import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Architecture Decisions & Boundaries course, through different teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course, in course order: boundaries, communication, data stores, edges, judgment and decision records. **Say the answer out loud before you flip.** Architecture interviews reward fast, specific recall: the drivers for a split, which side deploys first, why a key is hot. Retrieval out loud is the closest practice to answering under pressure.

After you flip, rate yourself honestly:

- **Again**: you could not produce it, or you produced something vague.
- **Got it**: you produced the substance with some effort.
- **Easy**: instant and precise, the way you would say it to an interviewer.

### Worked example

Card: *Adding a required field to an event: who deploys first, and why?*

1. Commit first: "Producers, because consumers that require the field would break on old events that do not have it."
2. Flip and compare. The back says producers first, because the change is forward compatible only.
3. You had the order and the reason, so **Easy** is fair. If you said "consumers first", that is **Again**, and the mix-up (backward versus forward) is the thing to drill.

### Common mistakes

- Flipping before committing to an answer: recognizing the back is not the same as recalling it.
- Answering with a slogan ("it depends") instead of the rule and its reason.
- Rating "Easy" when you got the conclusion but not the reason; interviewers ask for the reason next.
`, [
  flashcard({ slug: 'card-lab-drivers', front: 'Name the four drivers for splitting into services and the two common brakes.', back: '**Drivers**: several teams needing independent deploys, deploy contention, divergent scaling or runtime needs, fault isolation. **Brakes**: a small team, and domain boundaries that are not stable yet.', explanation: 'Without drivers, a modular monolith is the default; with brakes, splitting draws boundaries in the wrong place.' }),
  flashcard({ slug: 'card-lab-extraction', front: 'What makes a module a good first extraction candidate?', back: 'It is not on an import cycle, writes only the tables it owns (and nobody else writes them), and has few modules depending on it (low Ca). Ideally one team owns it.', explanation: 'Coupling and data ownership together decide the cheapest seam; the extraction-candidates challenge encodes this ranking.' }),
  flashcard({ slug: 'card-lab-sync-rule', front: 'What is the rule of thumb for sync, async, and 202 Accepted?', back: 'The response depends on it and it is fast: **sync** with a timeout. It is a side effect: **async** via an event or job. The user needs a decision but it is slow: **202** plus a status resource.', explanation: 'Only sync calls are on the user path, so moving side effects off it raises availability.' }),
  flashcard({ slug: 'card-lab-deploy-order', front: 'Adding a required field to an event: who deploys first? Removing a required field?', back: 'Adding a required field: **producers first** (forward compatible only). Removing a required field: **consumers first** (backward compatible only). Never both in one release.', explanation: 'Each directed change needs its own deploy, which is why a rename takes four expand-contract steps.' }),
  flashcard({ slug: 'card-lab-new-store', front: 'What must a new data store justify before it joins the architecture?', back: 'An access pattern nothing already in the stack can serve (transactions, TTL, relevance, append throughput, blobs), worth the cost of operating it and keeping it in sync with the source of truth.', explanation: 'The minimal-store-set challenge makes every extra store prove itself against the patterns.' }),
  flashcard({ slug: 'card-lab-render', front: 'Pick a rendering strategy for: marketing home, 200k product pages, search results, logged-in dashboard.', back: 'Marketing: **SSG**. Product pages: **ISR**. Search: **SSR**. Dashboard: **CSR** with a client query cache and private cache headers.', explanation: 'Personalization, freshness, SEO and page count decide; personalized data never goes to a shared cache.' }),
  flashcard({ slug: 'card-lab-reserve', front: 'How many instances should you reserve, and what runs on spot?', back: 'Reserve the **steady baseline** (an instance busy in most hours), rent the peaks on demand, and put interruptible batch work on spot or preemptible capacity.', explanation: 'Reserving for peak pays for idle capacity in every off-peak hour.' }),
  flashcard({ slug: 'card-lab-supersede', front: 'Why supersede an ADR instead of editing it, and what is a one-way door?', back: 'Superseding keeps the original reasoning readable: the log shows what was decided, when, and why it changed. A **one-way door** is a decision that is expensive to undo (data migrations, external contracts), so it deserves a prototype and an ADR.', explanation: 'Two-way doors should be decided quickly; one-way doors slowly and on the record.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you the lines of a correct function, scrambled. You put them in order. In this course the lines are small analyzers: share of independent deploys, schema readers, prefix queries, version comparisons, cost per tenant and fitness checks. Their order is the logic itself: you cannot sort before you filter, or compare before you parse.

Some problems include a **distractor**: a plausible line that does not belong, usually encoding a classic mistake from the course. Leave it out.

### Worked example

Goal: \`instability(ca, ce)\` for one module. Scrambled:

\`\`\`js
  return total ? ce / total : 0;
function instability(ca, ce) {
  const total = ca + ce;
}
\`\`\`

Reasoning: the signature first and the brace last; \`total\` must exist before the return uses it; the guard avoids dividing by zero for an isolated module. A distractor like \`return total ? ca / total : 0;\` would compute the inverse and call the most depended-on module the most unstable.

### Common mistakes

- Ignoring indentation, which shows what is inside a loop.
- Using a value before the line that computes it.
- Picking the distractor that swaps two roles (reader and writer, ca and ce, total and bill).
`, [
  parsonsEx({
    slug: 'parsons-lab-independent-share',
    title: 'Share of independent changes',
    prompt: 'Arrange the lines into `independentShare(changes, groups)`: the share of changes whose modules all land in one deployable (modules missing from `groups` are their own deployable).',
    lines: [
      'function independentShare(changes, groups) {',
      '  let independent = 0;',
      '  for (const c of changes) {',
      '    const units = new Set(c.modules.map((m) => groups[m] ?? m));',
      '    if (units.size === 1) independent++;',
      '  }',
      '  return changes.length ? independent / changes.length : 0;',
      '}',
    ],
    distractors: ['    const units = c.modules.map((m) => groups[m] ?? m);'],
    hints: ['Two modules in the same deployable should count once.'],
    explanation: 'Each change maps its modules to deployables and counts as independent only when exactly one distinct deployable remains. The distractor keeps an array, so a change touching two modules of the same deployable looks like a cross-deployable change.',
  }),
  parsonsEx({
    slug: 'parsons-lab-can-read',
    title: 'Can this reader read that writer?',
    prompt: 'Arrange the lines into `canRead(reader, writer)` for schemas mapping field to `{ required }`: every field the reader requires must be present and required in the writer.',
    lines: [
      'function canRead(reader, writer) {',
      '  for (const [field, spec] of Object.entries(reader)) {',
      '    if (!spec.required) continue;',
      '    if (!(field in writer) || !writer[field].required) return false;',
      '  }',
      '  return true;',
      '}',
    ],
    distractors: ['  for (const [field, spec] of Object.entries(writer)) {'],
    hints: ['Whose requirements matter: the reader\'s or the writer\'s?'],
    explanation: 'Only the fields the reader requires can break it, so the loop walks the reader and skips its optional fields before checking the writer. The distractor walks the writer, which inverts the check and reports exactly the wrong deploy order.',
  }),
  parsonsEx({
    slug: 'parsons-lab-latest-items',
    title: 'The latest items in a partition',
    prompt: 'Arrange the lines into `latest(items, pk, prefix, limit)`, returning the newest `limit` items of one partition whose sort key starts with `prefix`.',
    lines: [
      'function latest(items, pk, prefix, limit) {',
      '  const rows = items.filter((i) => i.pk === pk && i.sk.startsWith(prefix));',
      '  rows.sort((a, b) => (a.sk < b.sk ? -1 : 1));',
      '  rows.reverse();',
      '  return rows.slice(0, limit);',
      '}',
    ],
    distractors: ['  const rows = items.filter((i) => i.pk === pk && i.sk.includes(prefix));'],
    hints: ['Sort ascending, then flip to newest first, then take the limit.'],
    explanation: 'Filter to one partition and prefix, sort by sort key, reverse for newest first, and only then slice. The distractor matches the prefix anywhere in the key, which is the bug from the key-design lesson.',
  }),
  parsonsEx({
    slug: 'parsons-lab-compare-versions',
    title: 'Compare app versions',
    prompt: 'Arrange the lines into `compareVersions(a, b)` for `\'major.minor.patch\'` strings, returning a negative, zero or positive number.',
    lines: [
      'function compareVersions(a, b) {',
      "  const [x, y] = [a, b].map((v) => v.split('.').map(Number));",
      '  for (let i = 0; i < 3; i++) {',
      '    if (x[i] !== y[i]) return x[i] - y[i];',
      '  }',
      '  return 0;',
      '}',
    ],
    distractors: ["  const [x, y] = [a, b].map((v) => v.split('.'));"],
    hints: ['The parts must be numbers before you subtract or compare them.'],
    explanation: 'Both versions are parsed into numeric parts, the first differing part decides, and equal versions return 0. The distractor keeps the parts as strings, so `\'10\' !== \'9\'` is compared as text and 4.10 sorts before 4.9.',
  }),
  parsonsEx({
    slug: 'parsons-lab-cost-per-tenant',
    title: 'Cost per tenant',
    prompt: 'Arrange the lines into `costPerTenant(billCents, usage)`, which spreads a bill over tenants by usage and lists the most expensive first.',
    lines: [
      'function costPerTenant(billCents, usage) {',
      '  const total = Object.values(usage).reduce((a, b) => a + b, 0);',
      '  const rate = billCents / total;',
      '  const rows = Object.entries(usage).map(([tenant, u]) => ({ tenant, cents: Math.round(u * rate) }));',
      '  rows.sort((a, b) => b.cents - a.cents);',
      '  return rows;',
      '}',
    ],
    distractors: ['  const rate = total / billCents;'],
    hints: ['Cents per unit of usage is bill divided by usage.'],
    explanation: 'Total usage gives a rate in cents per unit, each tenant\'s cost is its usage times the rate, and sorting surfaces the tenants an average hides. The distractor inverts the rate, producing usage per cent. Exact splits that sum to the bill need the largest-remainder method from the cost-models lesson.',
  }),
  parsonsEx({
    slug: 'parsons-lab-failing-checks',
    title: 'Failing fitness functions',
    prompt: 'Arrange the lines into `failing(metrics, fns)`, which returns the names of fitness functions that fail. A missing metric fails. `OPS` maps an operator to a comparison.',
    lines: [
      'function failing(metrics, fns) {',
      '  const out = [];',
      '  for (const f of fns) {',
      '    const actual = metrics[f.metric];',
      '    const pass = actual !== undefined && OPS[f.op](actual, f.threshold);',
      '    if (!pass) out.push(f.name);',
      '  }',
      '  return out;',
      '}',
    ],
    distractors: ['    const pass = actual === undefined || OPS[f.op](actual, f.threshold);'],
    hints: ['What should happen when nobody reports the metric?'],
    explanation: 'Each check reads its metric, passes only if the metric exists and satisfies the threshold, and failing names are collected in order. The distractor treats a missing metric as passing, which is how a decision quietly stops being enforced.',
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the missing piece

Each problem shows a nearly finished snippet or sentence with a few blanks. Each blank is **one decision**: an operator, a status code, a header value, or the key term in an architecture rule. These are exactly the details that make an answer sound precise: *forward* or *backward*, *426* or *400*, *private* or *public*.

Text blanks are case-insensitive and accept common spellings. Code blanks are case-sensitive; spacing and a trailing semicolon are ignored.

### Worked example

\`\`\`js
if (compareVersions(client.version, policy.min) < 0) {
  return { status: ___ };   // the client must upgrade
}
\`\`\`

Reasoning: the request is well formed, the client is simply too old, and HTTP has a status for exactly that: **426 Upgrade Required**. A 400 would tell the app its request was malformed, and the app would show the wrong message.

### Common mistakes

- Writing a whole expression when one token is asked for.
- Picking a value that works but means something else (\`public\` caches a personal page for everyone).
- Answering from memory instead of reading the comment next to the blank, which usually decides it.
`, [
  fillEx({
    slug: 'fill-lab-instability',
    title: 'Instability and stability',
    prompt: 'Complete the instability formula and the check that a heavily depended-on module is stable.',
    template: 'const i = ___ / (ca + ce);\nconst shouldBeStable = ca >= 3;\nconst ok = !shouldBeStable || i ___ 0.3;',
    blanks: [['ce'], ['<=', '<']],
    hints: ['Instability grows with what a module depends on.'],
    explanation: 'Instability is efferent coupling over total coupling, and a module many others depend on should stay at low instability, here at or under 0.3.',
  }),
  fillEx({
    slug: 'fill-lab-compat',
    title: 'Compatibility words',
    mode: 'text',
    prompt: 'Fill each blank with the compatibility term or the side that deploys first.',
    template: 'New code reading old data is ___ compatibility. Old code reading new data is ___ compatibility. Making a field required needs the ___ to deploy first.',
    blanks: [['backward', 'backwards'], ['forward', 'forwards'], ['producers', 'producer', 'writers']],
    hints: ['Backward protects the new reader.'],
    explanation: 'Backward compatibility means new readers cope with old data, forward means old readers cope with new data, and a newly required field must be sent by producers before any consumer requires it.',
  }),
  fillEx({
    slug: 'fill-lab-stores',
    title: 'Data store rules',
    mode: 'text',
    prompt: 'Fill each blank with the data-architecture term.',
    template: 'A search engine should be a ___ index fed from the source of truth. Embed a child document only when it is read with its parent and ___ in size. A partition key with only a few distinct values creates a ___ partition.',
    blanks: [['secondary', 'derived'], ['bounded', 'small', 'limited'], ['hot']],
    hints: ['Derived, bounded, hot.'],
    explanation: 'Search indexes are derived and rebuildable, embedding is for bounded children read together, and low-cardinality partition keys concentrate load on a few hot partitions.',
  }),
  fillEx({
    slug: 'fill-lab-edge',
    title: 'Edge responses',
    prompt: 'Complete the minimum-version response and the cache header for personalized pages.',
    template: "if (compareVersions(client.version, policy.min) < 0) return { status: ___ };\nconst cacheControl = page.personalized ? '___, max-age=0' : 'public, s-maxage=300';",
    blanks: [['426'], ['private']],
    hints: ['Upgrade Required; never in a shared cache.'],
    explanation: 'Clients below the minimum get 426 Upgrade Required, and personalized pages are marked `private` so a CDN never stores them for other users.',
  }),
  fillEx({
    slug: 'fill-lab-cost',
    title: 'Cost rules',
    mode: 'text',
    prompt: 'Fill each blank with the cost-modeling term.',
    template: 'Reserve capacity for the ___ load and rent the peaks on demand. Split shared cents with the largest ___ method so they add up exactly. Rightsize from ___ utilization, not the average.',
    blanks: [['baseline', 'steady', 'base'], ['remainder'], ['p95', 'peak', '95th percentile']],
    hints: ['Baseline, remainder, p95.'],
    explanation: 'Reserving the baseline avoids paying for idle peak capacity, largest-remainder allocation sums to the exact bill, and rightsizing on p95 keeps headroom for busy hours.',
  }),
  fillEx({
    slug: 'fill-lab-decisions',
    title: 'Decision vocabulary',
    mode: 'text',
    prompt: 'Fill each blank with the decision-record term.',
    template: 'A decision that is cheap to reverse is a ___ door. To change an accepted ADR, write a new ADR that ___ it. An automated check that keeps a decision true is a ___ function.',
    blanks: [['two-way', 'two way'], ['supersedes', 'replaces'], ['fitness']],
    hints: ['Door type, link type, check type.'],
    explanation: 'Two-way doors are decided quickly, accepted ADRs are superseded rather than edited, and fitness functions fail loudly when a decision stops holding.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the line that causes the symptom

Each problem gives a symptom (an input and the wrong result) and a short function from this course: rule tables, coupling metrics, cache layers, cost models and decision logs. Click the line that **causes** the problem, which is not always where the wrong value shows up.

Architecture bugs are usually inverted rules: a condition with \`||\` instead of \`&&\`, a comparison pointing the wrong way, a shared cache that stores private data, a loop with no visited check.

### Worked example

Symptom: \`pathAvailability\` reports 96.1% both before and after moving email behind a queue.

\`\`\`js
function pathAvailability(flow) {
  let p = flow.entry;
  for (const c of flow.calls) p *= c.availability;
  return Math.round(p * 1e6) / 1e4;
}
\`\`\`

Reasoning: an async call cannot fail the request, so it must not be in the product. Line 3 multiplies every call regardless of mode; it needs \`if (c.mode === 'sync')\`. The return line only formats the number, so it is not the cause.

### Common mistakes

- Clicking the line where the wrong number is printed instead of where it is computed.
- Fixing a symptom (rounding) instead of the rule that is wrong.
- Not checking that your fix explains the exact input and output in the prompt.
`, [
  spotEx({
    slug: 'spot-lab-structure',
    title: 'A small team gets services',
    prompt: '`structureAdvice` recommends `\'services\'` for an 8-engineer team with two drivers (three teams, weekly deploy conflicts) and the "small team" brake. It should recommend a modular monolith. Click the buggy line.',
    code: code`
      function choose(pro, brakes, engineers) {
        if (pro.length >= 2 || brakes.length === 0) return 'services';
        if (pro.length === 0 && engineers <= 4) return 'monolith';
        return 'modular-monolith';
      }`,
    bugLines: [2],
    hints: ['Services need drivers and no brakes at the same time.'],
    explanation: 'Line 2 uses `||`, so two drivers are enough even with a brake, and a team with no brakes gets services even with no drivers. It must be `&&`: services only when there are at least two drivers and no brakes.',
  }),
  spotEx({
    slug: 'spot-lab-classify',
    title: 'The receipt email is synchronous',
    prompt: '`classifyCall({ userWaits: true, needsDecision: false, durationMs: 200 }, 1000)` returns `\'sync\'` for sending a receipt. Side effects should be `\'async\'`. Click the buggy line.',
    code: code`
      function classifyCall(call, budgetMs) {
        if (!call.userWaits) return 'async';
        if (call.durationMs <= budgetMs) return 'sync';
        if (!call.needsDecision) return 'async';
        return 'async-with-status';
      }`,
    bugLines: [3],
    hints: ['Is speed enough to make a call synchronous?'],
    explanation: 'Line 3 makes every fast call synchronous before checking whether the response even depends on it, so line 4 never runs for fast side effects. The duration check must apply only to calls the user needs: `if (call.needsDecision && call.durationMs <= budgetMs)`, or move the side-effect check above it.',
  }),
  spotEx({
    slug: 'spot-lab-hot-key',
    title: 'The wrong index is flagged',
    prompt: 'With `minDistinct: 100`, the hot-key check flags `tenantId` (1,200 distinct values) as low-cardinality and does not flag `status` (4 values). Click the buggy line.',
    code: code`
      function risks(ix, stat, limits) {
        const reasons = [];
        if (stat.distinct > limits.minDistinct) reasons.push('low-cardinality');
        if (stat.topShare > limits.maxTopShare) reasons.push('skewed');
        return reasons;
      }`,
    bugLines: [3],
    hints: ['Low cardinality means few distinct values.'],
    explanation: 'Line 3 compares the wrong way: it flags keys with many values and passes keys with few. Low cardinality is `stat.distinct < limits.minDistinct`. The skew check on line 4 is correct.',
  }),
  spotEx({
    slug: 'spot-lab-private-cdn',
    title: 'A cart appears for the wrong user',
    prompt: 'In the cache-layer simulation, Bob\'s request for `cart` is answered by the CDN with Ann\'s cart, although the cart policy has `sMaxAgeMs: null` (private). Click the buggy line.',
    code: code`
      function storeAfterOrigin(caches, resource, t, policy) {
        caches.cdn.set(resource, t);
        caches.http.set(resource, t);
        caches.memory.set(resource, t);
      }`,
    bugLines: [2],
    hints: ['Which cache is shared between users?'],
    explanation: 'Line 2 stores every origin response in the shared CDN, including private ones. It must be guarded: `if (policy.sMaxAgeMs !== null) caches.cdn.set(resource, t);`. The per-user browser and memory caches on lines 3 and 4 are fine.',
  }),
  spotEx({
    slug: 'spot-lab-tco',
    title: 'Self-hosting looks cheap',
    prompt: '`tco(selfHosted, 1)` returns 57,600 for an option with upfront 30,000, monthly 1,500, on-call 800 a month and 3 engineer-months a year at 15,000. The true year-one cost is 102,600. Click the buggy line.',
    code: code`
      function tco(o, years) {
        const perYear = 12 * o.monthly + 12 * o.onCallMonthly;
        const out = [];
        for (let y = 1; y <= years; y++) out.push(o.upfront + y * perYear);
        return out;
      }`,
    bugLines: [2],
    hints: ['Which cost is missing from the yearly total?'],
    explanation: 'Line 2 leaves out maintenance engineering, `o.engineerMonthsPerYear * o.engineerMonthlyCost`, which is $45,000 a year here: the largest part of the cost. Leaving people out of the build column is the most common build-versus-buy mistake.',
  }),
  spotEx({
    slug: 'spot-lab-adr-loop',
    title: 'The ADR tool hangs',
    prompt: '`currentDecision(log, \'cache\')` never returns when ADR 7 is superseded by 8 and ADR 8 is superseded by 7. It should return `{ current: null, chain: [7, 8] }`. Click the buggy line.',
    code: code`
      function walk(byId, start) {
        const chain = [];
        let cur = start;
        while (cur) {
          chain.push(cur.id);
          cur = byId.get(cur.supersededBy);
        }
        return { current: chain[chain.length - 1], chain };
      }`,
    bugLines: [4],
    hints: ['What stops the loop when the chain comes back to an ADR it has already seen?'],
    explanation: 'Line 4 loops while there is a next ADR, so a cycle loops forever. It needs a visited check, `while (cur && !chain.includes(cur.id))`, and the return should report `current: null` when it stopped because of a repeat.',
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect related ideas

Matching problems pair items from two columns. They train the associations you lean on when an interviewer pushes: this change implies that deploy order, this query needs that index, this workload fits that pricing model.

### Worked example

Left: "add a required field", "remove a required field", "change a field's type".
Right: "consumers deploy first", "unsafe: add a new field instead", "producers deploy first".

Reasoning: a new required field must be sent before anyone requires it, so producers go first. A removed field must stop being required before producers stop sending it, so consumers go first. A type change breaks both directions, so it is never done in place. Start with the pair you are surest of (the type change), and the rest follow.

### Common mistakes

- Matching on a shared word instead of the actual relationship.
- Guessing the last pair by elimination without checking it makes sense as a sentence.
- Not rereading the finished set as "X calls for Y" to catch a swapped pair.
`, [
  matchEx({
    slug: 'match-lab-coupling',
    title: 'Coupling signal to meaning',
    prompt: 'Match each coupling observation with what it tells you.',
    pairs: [
      ['Ca is high and Ce is zero', 'A stable core: change its API carefully'],
      ['Instability is 1', 'A leaf nobody depends on: free to change'],
      ['Two modules import each other', 'Neither can be extracted alone'],
      ['A module writes another module\'s table', 'Its data must be untangled before extraction'],
      ['Most pull requests touch the same three modules', 'They belong inside one boundary'],
    ],
    hints: ['Afferent coupling counts dependents.'],
    explanation: 'Coupling metrics and data ownership together say which modules are stable cores, which are free leaves, and which are tangled. That is the input to any extraction or boundary decision.',
  }),
  matchEx({
    slug: 'match-lab-schema-change',
    title: 'Schema change to deploy plan',
    prompt: 'Match each event schema change with how it ships.',
    pairs: [
      ['Add an optional field', 'Either side can deploy first'],
      ['Add a required field', 'Producers deploy first'],
      ['Remove a required field', 'Consumers deploy first'],
      ['Change a field from number to string', 'Unsafe: add a new field instead'],
      ['Rename a required field', 'Four expand-contract steps'],
    ],
    hints: ['Who breaks if the other side is still on the old version?'],
    explanation: 'Optional additions are always safe, directed changes need the right side to go first, type changes are never done in place, and a rename combines both directions so it must be split into separate deploys.',
  }),
  matchEx({
    slug: 'match-lab-query-index',
    title: 'Query to index',
    prompt: 'For a multi-tenant orders table with PK `tenantId` and SK `orderId`, match each query with what serves it.',
    pairs: [
      ['An order by id within a tenant', 'The base table key'],
      ['A customer\'s latest orders', 'A GSI on customer sorted by date'],
      ['A tenant\'s open orders by date', 'A GSI keyed tenant#status'],
      ['Revenue by region across all tenants', 'A reporting store, not a key lookup'],
    ],
    hints: ['Each efficient query names one partition key value.'],
    explanation: 'The base key serves lookups within a tenant, GSIs re-key items for other single-partition queries, a composite partition key avoids a hot status partition, and cross-tenant aggregation belongs in a relational or analytics store.',
  }),
  matchEx({
    slug: 'match-lab-cache-header',
    title: 'Response to cache header',
    prompt: 'Match each response with the Cache-Control header it should carry.',
    pairs: [
      ['Public product page', 'public, s-maxage=300'],
      ['Account dashboard JSON', 'private, max-age=0'],
      ['Fingerprinted JavaScript bundle', 'public, max-age=31536000, immutable'],
      ['One-time login code response', 'no-store'],
    ],
    hints: ['Shared, personal, versioned forever, never stored.'],
    explanation: 'Shared pages can sit in the CDN briefly, personal data stays private, files whose name changes with their content can be cached for a year, and secrets must never be stored anywhere.',
  }),
  matchEx({
    slug: 'match-lab-cost-lever',
    title: 'Cost lever to when it applies',
    prompt: 'Match each cost lever with the situation it fits.',
    pairs: [
      ['Rightsizing', 'p95 utilization far below the target'],
      ['Reserved capacity', 'A steady around-the-clock baseline'],
      ['Spot or preemptible instances', 'Interruptible batch jobs'],
      ['CDN offload', 'Large volumes of cacheable downloads'],
      ['Committed vendor tier', 'Predictable, growing vendor spend'],
    ],
    hints: ['Each lever attacks a different line of the bill.'],
    explanation: 'Rightsizing removes idle instances, reservations discount steady load, spot discounts interruptible work, a CDN moves egress to the edge, and a committed tier discounts predictable vendor usage. Ranking them by savings is the cost-review challenge.',
  }),
  matchEx({
    slug: 'match-lab-adr-status',
    title: 'ADR status to meaning',
    prompt: 'Match each ADR status with what it means.',
    pairs: [
      ['proposed', 'Under discussion, not yet in force'],
      ['accepted', 'The decision currently in force'],
      ['superseded', 'Replaced by a later ADR that links back'],
      ['deprecated', 'No longer applies, with no replacement'],
      ['rejected', 'Considered and turned down'],
    ],
    hints: ['Only one of these is in force today.'],
    explanation: 'Statuses make the log queryable: exactly one accepted ADR per topic is in force, superseded ones link forward to their replacement, and rejected ones record options the team already weighed.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through a decision one step at a time. At each checkpoint, **predict the next step before you reveal it**, as if you were the candidate at the whiteboard. A wrong prediction shows which habit needs work: gathering evidence, ordering a migration, choosing a store, modeling a rollout, or recording a decision.

### Worked example

Prompt: "Should we split billing into its own service?"

1. Predict: do you answer yes or no first? Neither: you check the drivers (teams, deploy contention, scaling, isolation) and the data (does anyone else write billing's tables?).
2. Then you rank: billing has one dependent but orders writes its invoices table, so the data must be untangled first.
3. You close with the plan and the trigger. The prediction step is where you practice not jumping to the conclusion.

### Common mistakes

- Clicking through without predicting, which turns practice into reading.
- Checking only whether the answer matched, not whether your reason matched.
- Skimming the final step, which usually holds the trade-off and the revisit trigger interviewers listen for.
`, [
  stepsEx({
    slug: 'worked-lab-extract-first',
    title: 'Which module goes first?',
    prompt: 'Modules: `api` (imports orders, billing, notify), `orders` (imports catalog, users), `catalog` (imports orders), `billing` (imports users), `notify` (imports users), `users`. Orders also writes billing\'s `invoices` table. Pick the first extraction.',
    steps: [
      { text: 'Check cycles first: orders imports catalog and catalog imports orders.',
        question: 'Which modules are ruled out by the cycle?', options: ['orders and catalog, plus api, which depends on them', 'Only users', 'None; cycles do not matter once the modules are deployed separately'], answer: 0 },
      { text: 'Orders and catalog are tangled, and api depends on the tangle. Next, data ownership: orders writes `invoices`, which billing owns.',
        question: 'What does that mean for billing?', options: ['Its tables are written by another module, so extracting it would create a cross-service write', 'Billing is the ideal first extraction, because only one module imports it and it owns its tables', 'Billing must merge with users'], answer: 0 },
      { text: 'Billing is blocked until invoice writes go through billing\'s API. That leaves notify and users. Users is imported by three modules (Ca 3); notify by one.',
        question: 'Which is the better first extraction?', options: ['notify: one dependent, owns its own tables', 'users: it depends on nothing', 'api: it is the entry point that every request uses'], answer: 0 },
      { text: 'Notify goes first: one caller, its own outbox table, and it can become asynchronous. Senior close: "billing is next once orders stops writing invoices directly, and the orders/catalog cycle gets broken by extracting the shared pricing concept."' },
    ],
    hints: ['Cycles, then data ownership, then dependents.'],
    explanation: 'The order of checks matters: cycles and foreign writes are blockers, and dependents rank what remains. This is the extraction-candidates challenge done out loud.',
    skills: ['service-boundaries'],
  }),
  stepsEx({
    slug: 'worked-lab-event-currency',
    title: 'Adding a required currency field',
    prompt: 'PaymentCaptured has `{ amountCents }` and five consumers. Product wants every event to carry a required `currency`. Plan the change.',
    steps: [
      { text: 'Classify the change: adding a required field breaks backward compatibility (new consumers would reject old events) and keeps forward compatibility (old consumers ignore it).',
        question: 'Which side deploys first?', options: ['Producers: they start sending currency before anyone requires it', 'Consumers: they must be ready for it before any producer starts sending', 'Both at once'], answer: 0 },
      { text: 'Producers ship first and send `currency` on every new event. Consumers still treat it as optional.',
        question: 'What must be true before consumers start requiring it?', options: ['No old events without currency remain in queues, retention or dead-letter storage', 'One week has passed', 'At least one consumer has deployed the new version that reads the currency field correctly'], answer: 0 },
      { text: 'Old events at rest are old writers. Either wait out retention or backfill a default currency for them.',
        question: 'What if one consumer must also handle replays of year-old events?', options: ['It keeps a default for missing currency (tolerant reader) instead of requiring it', 'It must reject old events', 'Replays are impossible'], answer: 0 },
      { text: 'That consumer stays tolerant: missing currency means the account\'s default currency. Close with the check that makes it safe: count events without the field per topic, and flip consumers to "required" only when it reads zero.' },
    ],
    hints: ['Direction of compatibility, then data at rest.'],
    explanation: 'The change is producer-first, and its hidden risk is old data, not old code. Measuring events without the field before tightening consumers turns a hopeful deploy into a verified one.',
    skills: ['api-evolution'],
  }),
  stepsEx({
    slug: 'worked-lab-crm-stores',
    title: 'Stores for a small CRM',
    prompt: 'A CRM needs: contacts and deals with atomic stage changes, a pipeline report by owner and month, login sessions, email attachments, and keyword search over notes. Choose the store set.',
    steps: [
      { text: 'List what each pattern needs: transactions and joins (deals), aggregations and joins (reports), key lookup with TTL (sessions), blobs (attachments), full-text (notes).',
        question: 'Which single store covers deals, reports and simple note search?', options: ['Postgres, using full-text search for notes', 'A key-value store', 'Object storage'], answer: 0 },
      { text: 'Postgres covers transactions, reporting and keyword search with a GIN index. Sessions need TTL; attachments need blob storage.',
        question: 'What is the minimal set?', options: ['Postgres, a TTL key-value store, and object storage', 'Postgres, Mongo, Elasticsearch, Redis and S3, one for each access pattern', 'Only Postgres, storing attachments as rows'], answer: 0 },
      { text: 'Three stores, each with a pattern nothing else serves. Sessions could even live in Postgres with a cleanup job if the team wants two stores.',
        question: 'When would a search cluster join the set?', options: ['When note search needs typo tolerance, facets, or exceeds the latency budget at our data size', 'Immediately, since search is always a separate system and Postgres cannot index free text at all', 'Never'], answer: 0 },
      { text: 'State the trigger and the path: the cluster would be fed from Postgres, which stays the source of truth. Senior close: "every store we add is something to back up, monitor and keep in sync, so each one has to earn its place."' },
    ],
    hints: ['Needs per pattern first, then the smallest set.'],
    explanation: 'Writing needs per pattern makes the minimal set obvious and gives a principled reason to say no to extra stores until a requirement demands one.',
    skills: ['architecture-decisions'],
  }),
  stepsEx({
    slug: 'worked-lab-min-version',
    title: 'Can we raise the minimum version?',
    prompt: 'Weekly users: 4.10 (52%), 4.9 (21%), 4.8 (9%), 4.2 (8%), 3.12 (6%), 3.9 (4%). The team wants a minimum of 4.8 next month. Product accepts blocking at most 5% of users.',
    steps: [
      { text: 'Users below 4.8 today: 4.2 + 3.12 + 3.9 = **18%**.',
        question: 'Can you enforce 4.8 today?', options: ['No: it would block 18%, well over 5%', 'Yes: 18% is acceptable', 'Only on iOS'], answer: 0 },
      { text: 'Start a soft prompt for versions below 4.8 and model the decay. If 30% of the remaining users upgrade each week, 18% becomes about 6.2% after three weeks and about 4.3% after four.',
        question: 'Which minimum could you enforce right now within the 5% budget?', options: ['3.12: only the 4% on 3.9 would be blocked', '4.8', '4.10'], answer: 0 },
      { text: 'Raising the minimum to 3.12 now blocks only 4%, which lets the backend drop the oldest code path immediately. 4.8 waits about four weeks.',
        question: 'What protects the remaining old clients until the cutoff?', options: ['Version-aware routing to the legacy handler', 'Nothing; they will fail', 'Forcing an app store update'], answer: 0 },
      { text: 'Old clients keep routing to the legacy handler, then get 426 with an upgrade link at the cutoff. The plan has numbers, a date, and an accepted residual impact, which is what the sunset-impact challenge computes.' },
    ],
    hints: ['Share below the minimum, then the decay.'],
    explanation: 'Splitting the move in two (a safe minimum now, the target later) gets an immediate cleanup without breaking the budget, and the decay model sets the date for the second step.',
    skills: ['api-evolution'],
  }),
  stepsEx({
    slug: 'worked-lab-cost-adr',
    title: 'From a cost review to a superseding ADR',
    prompt: 'A cost review finds the API fleet at 25% p95 utilization on 12 instances, running around the clock. ADR 6 (accepted two years ago) says "run 12 on-demand API instances for headroom; revisit if p95 utilization stays under 40% for a quarter."',
    steps: [
      { text: 'First check the ADR\'s own trigger: utilization has been 25% for two quarters.',
        question: 'What does that mean for ADR 6?', options: ['Its revisit trigger has fired, so the decision is due for review', 'It was a mistake from the start', 'Nothing; accepted ADRs are permanent and must not change after the vote'], answer: 0 },
      { text: 'Rightsize with headroom: aim for 60% at p95, so ceil(12 x 25 / 60) = **5 instances**.',
        question: 'What should happen to the remaining 5 instances\' pricing?', options: ['Reserve them, because they run around the clock', 'Move them to spot', 'Keep them all on demand, exactly as they are today'], answer: 0 },
      { text: 'Five always-on instances are the steady baseline, so reserved capacity fits. Autoscaling adds on-demand instances above that.',
        question: 'How is the change recorded?', options: ['ADR 21 supersedes ADR 6, with today\'s numbers and a new trigger', 'Edit ADR 6\'s decision text', 'No record is needed for cost changes, since they do not alter the architecture'], answer: 0 },
      { text: 'ADR 21: context (25% p95 for two quarters, current spend), decision (5 reserved plus autoscaling), consequences (less idle headroom; scaling must be fast enough for spikes), and a new trigger: "revisit if p95 exceeds 70% or scale-out lag exceeds 3 minutes." ADR 6 becomes superseded.' },
    ],
    hints: ['Trigger, numbers, pricing, record.'],
    explanation: 'This ties the course together: a fitness signal fires an ADR trigger, cost modeling produces the new decision, and a superseding ADR keeps the history honest. That is the loop senior engineers run quarterly.',
    skills: ['cost-modeling', 'architecture-decisions'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
