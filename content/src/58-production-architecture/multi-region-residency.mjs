import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, rubric } from './_pa.mjs';

const M = 'multi-region-residency';

// ---------- build-time references ----------
function routeReadRef(req, user, regions) {
  const isUp = (r) => r !== null && r !== undefined && Boolean(regions[r]?.up);
  if (req.region === user.home && isUp(user.home)) return { region: user.home, reason: 'home' };
  if (isUp(req.region) && regions[req.region].lagMs <= req.maxStalenessMs) return { region: req.region, reason: 'local-fresh' };
  if (isUp(user.home)) return { region: user.home, reason: 'home' };
  if (isUp(user.secondary)) return { region: user.secondary, reason: 'secondary' };
  return { region: null, reason: 'unavailable' };
}
function writeLatencyRef(client, home, rtt, mode) {
  const d = (a, b) => (a === b ? 0 : rtt[a][b]);
  const base = d(client, home);
  if (mode === 'single-home') return base;
  const delays = Object.keys(rtt).filter((r) => r !== home).map((r) => d(home, r)).sort((a, b) => a - b);
  const needed = Math.floor((delays.length + 1) / 2);
  return base + (needed === 0 ? 0 : delays[needed - 1]);
}
function routeTenantRef(directory, req) {
  const tenant = directory.tenants[req.tenantId];
  if (!tenant) return { action: 'reject', region: null, reason: 'unknown-tenant' };
  if (!directory.regions[tenant.home]?.up) return { action: 'reject', region: null, reason: 'home-down' };
  if (tenant.status === 'moving' && req.kind === 'write') return { action: 'reject', region: null, reason: 'tenant-moving' };
  if (req.region === tenant.home) return { action: 'serve', region: tenant.home, reason: 'local' };
  return { action: 'forward', region: tenant.home, reason: 'remote-home' };
}
function uniqueRef(claims, mode) {
  const sorted = [...claims].sort((a, b) => a.seq - b.seq);
  const granted = [];
  const seen = new Set();
  for (const c of sorted) {
    const k = mode === 'central' ? c.key : c.region + '|' + c.key;
    if (seen.has(k)) continue;
    seen.add(k);
    granted.push({ key: c.key, region: c.region, seq: c.seq });
  }
  const regionsByKey = {};
  for (const g of granted) (regionsByKey[g.key] ??= new Set()).add(g.region);
  const conflicts = Object.keys(regionsByKey).filter((k) => regionsByKey[k].size > 1).sort();
  return { granted, conflicts };
}
function failoverRef(state, event) {
  const { rejected, ...s } = state;
  switch (event.type) {
    case 'lag': return { ...s, lagMs: event.lagMs };
    case 'standby-up': return { ...s, standbyUp: true, lagMs: event.lagMs };
    case 'standby-down': return { ...s, standbyUp: false };
    case 'primary-down':
      if (!s.standbyUp) return { ...s, rejected: 'no-standby' };
      return { ...s, primary: s.standby, standby: s.primary, standbyUp: false, lagMs: null, lostWritesMs: s.lostWritesMs + (s.lagMs ?? 0) };
    case 'failback':
      if (s.primary === s.home) return { ...s, rejected: 'at-home' };
      if (!s.standbyUp) return { ...s, rejected: 'standby-down' };
      if (s.lagMs !== 0) return { ...s, rejected: 'not-caught-up' };
      return { ...s, primary: s.standby, standby: s.primary, lagMs: 0 };
    default: return { ...s, rejected: 'unknown-event' };
  }
}
function auditRef(flows, policy) {
  const out = [];
  for (const f of flows) {
    const rule = policy[f.dataClass];
    if (!rule) out.push({ id: f.id, reason: 'unclassified' });
    else if (!rule.allowed.includes(f.toRegion) && !rule.exempt.includes(f.transform)) out.push({ id: f.id, reason: 'region' });
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : 1));
}
function copiesRef(stores, entity) {
  const holds = new Set(stores.filter((s) => s.primaryFor.includes(entity)).map((s) => s.name));
  let grew = true;
  while (grew) {
    grew = false;
    for (const s of stores) {
      if (!holds.has(s.name) && s.feedsFrom.some((f) => holds.has(f))) {
        holds.add(s.name);
        grew = true;
      }
    }
  }
  return stores.filter((s) => holds.has(s.name)).map((s) => ({ store: s.name, region: s.region })).sort((a, b) => (a.store < b.store ? -1 : 1));
}
function homeRef(usersByRegion, allowed) {
  let best = null;
  for (const region of [...allowed].sort()) {
    const users = usersByRegion[region] ?? 0;
    if (best === null || users > best.users) best = { region, users };
  }
  return best ? best.region : null;
}
function splitRef(record, schema) {
  const global = { id: record.id };
  const regional = { id: record.id };
  for (const [k, v] of Object.entries(record)) {
    if (k === 'id') continue;
    const where = schema[k] ?? 'regional';
    if (where === 'global') global[k] = v;
    else if (where === 'regional') regional[k] = v;
  }
  return { global, regional };
}
function remediateRef(violations, flows, policy) {
  const actions = [];
  for (const v of violations) {
    const f = flows.find((x) => x.id === v.id);
    if (v.reason === 'unclassified') { actions.push({ id: v.id, action: 'classify' }); continue; }
    const rule = policy[f.dataClass];
    if (f.needs === 'aggregate' && rule.exempt.includes('aggregated')) actions.push({ id: v.id, action: 'aggregate' });
    else if (rule.exempt.includes('pseudonymized')) actions.push({ id: v.id, action: 'pseudonymize' });
    else if (f.consumerMovable) actions.push({ id: v.id, action: 'relocate', region: [...rule.allowed].sort()[0] });
    else actions.push({ id: v.id, action: 'stop-flow' });
  }
  const counts = {};
  for (const a of actions) counts[a.action] = (counts[a.action] ?? 0) + 1;
  return { actions, counts };
}

const RTT = {
  'us-east': { 'us-west': 70, 'eu-west': 80 },
  'us-west': { 'us-east': 70, 'eu-west': 140 },
  'eu-west': { 'us-east': 80, 'us-west': 140 },
};
const RTT5 = {
  'us-east': { 'us-west': 70, 'eu-west': 80, 'eu-central': 90, 'ap-south': 190 },
  'us-west': { 'us-east': 70, 'eu-west': 140, 'eu-central': 150, 'ap-south': 220 },
  'eu-west': { 'us-east': 80, 'us-west': 140, 'eu-central': 20, 'ap-south': 120 },
  'eu-central': { 'us-east': 90, 'us-west': 150, 'eu-west': 20, 'ap-south': 110 },
  'ap-south': { 'us-east': 190, 'us-west': 220, 'eu-west': 120, 'eu-central': 110 },
};
const POLICY = {
  'customer-pii': { allowed: ['eu-west', 'eu-central'], exempt: ['aggregated'] },
  'usage-events': { allowed: ['eu-west'], exempt: ['aggregated', 'pseudonymized'] },
  'public-content': { allowed: ['eu-west', 'us-east'], exempt: [] },
};
const FLOWS = [
  { id: 'f1', dataClass: 'customer-pii', toRegion: 'us-east', transform: 'raw', needs: 'aggregate', consumerMovable: false },
  { id: 'f2', dataClass: 'customer-pii', toRegion: 'us-east', transform: 'raw', needs: 'record', consumerMovable: true },
  { id: 'f3', dataClass: 'customer-pii', toRegion: 'us-east', transform: 'raw', needs: 'record', consumerMovable: false },
  { id: 'f4', dataClass: 'usage-events', toRegion: 'us-east', transform: 'raw', needs: 'record', consumerMovable: false },
  { id: 'f5', dataClass: 'support-notes', toRegion: 'us-east', transform: 'raw', needs: 'record', consumerMovable: true },
  { id: 'f6', dataClass: 'customer-pii', toRegion: 'eu-central', transform: 'raw', needs: 'record', consumerMovable: false },
  { id: 'f7', dataClass: 'customer-pii', toRegion: 'us-east', transform: 'aggregated', needs: 'aggregate', consumerMovable: false },
];
const STORES = [
  { name: 'orders-db', region: 'eu-west', primaryFor: ['orders', 'customers'], feedsFrom: [] },
  { name: 'orders-replica', region: 'eu-central', primaryFor: [], feedsFrom: ['orders-db'] },
  { name: 'search', region: 'eu-west', primaryFor: [], feedsFrom: ['orders-db'] },
  { name: 'warehouse', region: 'us-east', primaryFor: [], feedsFrom: ['orders-replica'] },
  { name: 'bi-extract', region: 'us-east', primaryFor: [], feedsFrom: ['warehouse'] },
  { name: 'crm', region: 'us-east', primaryFor: ['customers'], feedsFrom: [] },
  { name: 'cache-a', region: 'eu-west', primaryFor: [], feedsFrom: ['cache-b', 'search'] },
  { name: 'cache-b', region: 'eu-west', primaryFor: [], feedsFrom: ['cache-a'] },
  { name: 'status-page', region: 'us-west', primaryFor: ['incidents'], feedsFrom: [] },
];
const REGIONS_UP = { 'us-east': { up: true, lagMs: 0 }, 'eu-west': { up: true, lagMs: 400 }, 'us-west': { up: true, lagMs: 2500 } };

// ---------- Lesson 1: going multi-region ----------

const regionalDesign = lesson('regional-design', 'Going multi-region for a CRUD SaaS', `
## Read local, write home

Most CRUD SaaS products do not need active-active writes everywhere. The common shape is **home regions**: each tenant (or user) has a home region that owns its writes, and other regions keep read replicas.

- **Reads** go to the nearest region if its replica is fresh enough for the request (\`lagMs <= maxStalenessMs\`); otherwise they go home. A page that must show the user's own write asks for zero staleness and goes home.
- **Writes** go home. A write from Europe to a US-homed tenant pays a transatlantic round trip, about 80 ms, which is why you choose the home region close to most of the tenant's users.
- **Global data** stays small and rarely written: login identities, billing accounts, the tenant-to-region directory. **Global uniqueness** (emails, workspace slugs) needs one place that decides, because two regions accepting the same email at the same moment cannot both win.
- **Synchronous replication across regions** (a write waits for a majority of regions) buys a near-zero RPO at the price of a cross-region round trip on every write.

Course 57 (Distributed Data) owns the theory under this: replication lag, session guarantees, quorums and fencing. This lesson is the regional design built on it. The regions, replicas and routers here are simulations.

### Worked example: write latency

\`\`\`js
function writeLatency(client, home, rtt, mode) {
  const d = (a, b) => (a === b ? 0 : rtt[a][b]);
  const base = d(client, home);                         // client to home and back
  if (mode === 'single-home') return base;
  const delays = Object.keys(rtt).filter((r) => r !== home).map((r) => d(home, r)).sort((a, b) => a - b);
  const needed = Math.floor((delays.length + 1) / 2);   // other regions needed for a majority
  return base + (needed === 0 ? 0 : delays[needed - 1]);
}
\`\`\`

Line by line: a single-home write costs one round trip to home. A majority write also waits for the slowest region inside the fastest majority: with three regions, home plus one more, so the nearer of the other two. An EU client writing to a us-east home pays 80 ms single-home and 150 ms with a majority.

Region failover promotes the standby region. With asynchronous replication, whatever had not replicated is lost (the lag at that moment is your RPO), and you must not fail back until the old region has caught up.

### How this comes up in the interview

| Interviewer asks | What they listen for |
|---|---|
| "Now make it work for EU and US users." | Home regions, read-local/write-home, what is global |
| "Two users sign up with the same email in two regions at once." | One authority for uniqueness |
| "us-east goes down." | Promotion, lost writes equal to lag, no failback until caught up |

### Common mistakes

- Proposing multi-master writes everywhere for a CRUD app that does not need them.
- Sending every read home, paying cross-region latency for data that tolerates seconds of staleness.
- Enforcing uniqueness per region, so the same email exists twice.
- Failing back the moment the old region is reachable, before it has caught up.
`, [
  quiz({
    slug: 'quiz-read-local',
    prompt: 'A US-homed tenant has users in Europe. A European user opens a dashboard that can tolerate data a few seconds old. The EU replica is 400 ms behind. Where should the read go?',
    options: [
      'The EU replica, because its lag is within the dashboard\'s staleness budget',
      'The US home region, because all reads must go home',
      'Both regions, returning whichever answers first',
      'The EU replica only after the next full sync',
    ],
    answer: 0,
    hints: ['Compare the lag with what the request tolerates.'],
    explanation: 'Read-local is safe whenever the replica is fresh enough for that request. Routing by a per-request staleness budget keeps most reads local and fast, and sends only the ones that need fresh data (for example, right after the user\'s own write) across the ocean.',
    skills: ['multi-region', 'consistency'],
  }),
  flashcard({
    slug: 'card-home-region',
    front: 'What is a tenant\'s home region, and what does it own?',
    back: 'The one region that accepts the tenant\'s writes and holds the authoritative copy of its data. Other regions serve reads from replicas; writes from elsewhere are forwarded home.',
    explanation: 'Home regions avoid multi-writer conflicts entirely, at the cost of cross-region latency for writes from far-away users.',
  }),
  stepsEx({
    slug: 'worked-eu-us',
    title: 'Serve EU and US users',
    prompt: 'Interviewer: "Our project-management SaaS runs in us-east. We\'re signing EU customers who complain about latency, and some require data to stay in the EU. Make it work for both." Predict each step.',
    steps: [
      { text: 'Clarify: are EU customers whole tenants (companies) or individual users scattered everywhere? Here they are companies, and residency is per company.',
        question: 'What is the natural unit to place in a region?', options: ['The tenant: each company gets a home region', 'Each individual row, by the writer\'s location', 'Each microservice'], answer: 0 },
      { text: 'Each tenant gets a home region (eu-west or us-east). A small global directory maps tenant to region; the edge router reads it (cached) and forwards requests to the home region.',
        question: 'What data must stay global?', options: ['Login identity, the tenant directory and billing accounts', 'All project data', 'Nothing; everything can be regional, including the user directory'], answer: 0 },
      { text: 'Global: identities (so login works anywhere), the directory, billing. Everything else (projects, tasks, comments, attachments) lives in the home region only, which also answers the EU residency requirement.',
        question: 'A user signs up with an email already used in the other region at the same moment. How do you stop a duplicate?', options: ['A single global authority claims the email before the account is created', 'Each region checks its own users table, and a nightly job removes duplicates', 'Allow duplicates and merge later'], answer: 0 },
      { text: 'Uniqueness goes through one central claim (a global table in one region, or a strongly consistent store) because per-region checks race. Close with failure: the EU region has a standby in another EU region (residency again), with lag as the RPO. Moving a tenant between regions is a separate, planned operation with a write freeze.' },
    ],
    hints: ['Tenant as the unit; small global data; one authority for uniqueness.'],
    explanation: 'The answer avoids multi-master writes by homing each tenant, keeps a deliberately small global layer, and handles the two classic traps: global uniqueness and failover that respects residency.',
    skills: ['multi-region', 'system-design'],
  }),
  fnEx({
    slug: 'route-read',
    title: 'Staleness-aware read routing',
    prompt:
      'Export `routeRead(req, user, regions)`. `req` is `{ region, maxStalenessMs }` (the client\'s nearest region and how stale the read may be); `user` is `{ home, secondary }` (`secondary` may be `null`); `regions` maps a name to `{ up, lagMs }` (unknown names are down). Rules, in order:\n\n' +
      "1. If `req.region` is the home and home is up: `{ region: home, reason: 'home' }`.\n" +
      "2. If `req.region` is up and its `lagMs <= maxStalenessMs`: `{ region: req.region, reason: 'local-fresh' }`.\n" +
      "3. If home is up: `{ region: home, reason: 'home' }`.\n" +
      "4. If the secondary is up: `{ region: secondary, reason: 'secondary' }`.\n" +
      "5. Otherwise `{ region: null, reason: 'unavailable' }`.",
    fn: 'routeRead',
    cases: [
      [{ region: 'eu-west', maxStalenessMs: 5000 }, { home: 'us-east', secondary: 'us-west' }, REGIONS_UP],
      [{ region: 'eu-west', maxStalenessMs: 0 }, { home: 'us-east', secondary: 'us-west' }, REGIONS_UP],
      [{ region: 'us-west', maxStalenessMs: 1000 }, { home: 'us-east', secondary: 'us-west' }, REGIONS_UP],
      [{ region: 'us-east', maxStalenessMs: 0 }, { home: 'us-east', secondary: 'us-west' }, REGIONS_UP],
      [{ region: 'eu-west', maxStalenessMs: 100 }, { home: 'us-east', secondary: 'us-west' }, { 'us-east': { up: false, lagMs: 0 }, 'eu-west': { up: true, lagMs: 400 }, 'us-west': { up: true, lagMs: 900 } }],
      [{ region: 'ap-south', maxStalenessMs: 100 }, { home: 'us-east', secondary: null }, { 'us-east': { up: false, lagMs: 0 } }],
    ].map((args) => ({ args, expect: routeReadRef(...args) })),
    starter: S('routeRead(req, user, regions)'),
    solution: code`
      export function routeRead(req, user, regions) {
        const isUp = (r) => r !== null && r !== undefined && Boolean(regions[r]?.up);
        if (req.region === user.home && isUp(user.home)) return { region: user.home, reason: 'home' };
        if (isUp(req.region) && regions[req.region].lagMs <= req.maxStalenessMs) return { region: req.region, reason: 'local-fresh' };
        if (isUp(user.home)) return { region: user.home, reason: 'home' };
        if (isUp(user.secondary)) return { region: user.secondary, reason: 'secondary' };
        return { region: null, reason: 'unavailable' };
      }
    `,
    hints: ['A helper that treats unknown regions as down keeps the rules short.', 'Check freshness against this request\'s budget, not a global setting.'],
    explanation: 'Most reads stay local because most pages tolerate a little staleness; a zero budget (the user\'s own write) goes home. When home is down, a read falls to the secondary, which is degraded but available, and the caller should know that from the reason.',
    skills: ['multi-region', 'consistency'],
    reviewOf: ref(M, 'regional-design', 'region-failover'),
  }),
  fnEx({
    slug: 'write-latency',
    title: 'Cross-region write latency',
    prompt:
      "Export `writeLatency(client, home, rtt, mode)`. `rtt[a][b]` is the round trip between regions `a` and `b` in ms (the same region is 0); the regions are the keys of `rtt`. In `'single-home'` mode a write costs the client-to-home round trip. In `'majority'` mode the home also waits until a majority of all regions has the write: with `n` regions it needs `Math.floor(n / 2)` other regions, so add the round trip to the slowest region among the fastest that many (0 if none are needed).",
    fn: 'writeLatency',
    cases: [
      ['eu-west', 'us-east', RTT, 'single-home'],
      ['eu-west', 'us-east', RTT, 'majority'],
      ['us-east', 'us-east', RTT, 'majority'],
      ['eu-west', 'eu-west', RTT5, 'majority'],
      ['ap-south', 'eu-central', RTT5, 'majority'],
      ['us-west', 'us-west', { 'us-west': {} }, 'majority'],
    ].map((args) => ({ args, expect: writeLatencyRef(...args) })),
    starter: S('writeLatency(client, home, rtt, mode)'),
    solution: code`
      export function writeLatency(client, home, rtt, mode) {
        const d = (a, b) => (a === b ? 0 : rtt[a][b]);
        const base = d(client, home);
        if (mode === 'single-home') return base;
        const delays = Object.keys(rtt).filter((r) => r !== home).map((r) => d(home, r)).sort((a, b) => a - b);
        const needed = Math.floor((delays.length + 1) / 2);
        return base + (needed === 0 ? 0 : delays[needed - 1]);
      }
    `,
    hints: ['Sort the home\'s round trips to the other regions.', 'With 5 regions the home needs 2 others.'],
    explanation: 'With five regions, an EU-homed write needs eu-central (20 ms) and us-east (80 ms) to acknowledge, so a majority costs 80 ms even for a local client. Synchronous cross-region replication is a per-write tax; it is worth paying for a ledger, rarely for a comment thread.',
    skills: ['multi-region', 'replication'],
  }),
  fnEx({
    slug: 'route-tenant',
    title: 'Route a request to the tenant\'s home',
    prompt:
      "Export `routeTenant(directory, req)`. `directory` is `{ tenants: { [id]: { home, status: 'active' | 'moving' } }, regions: { [name]: { up } } }`; `req` is `{ tenantId, kind: 'read' | 'write', region }`. Return `{ action, region, reason }` by the first rule that applies:\n\n" +
      "1. Unknown tenant: `{ action: 'reject', region: null, reason: 'unknown-tenant' }`.\n" +
      "2. Home region down: `{ action: 'reject', region: null, reason: 'home-down' }` (region failover is a separate decision, not the router's).\n" +
      "3. A write while the tenant is moving: `{ action: 'reject', region: null, reason: 'tenant-moving' }` (reads still work).\n" +
      "4. Request arrived at the home: `{ action: 'serve', region: home, reason: 'local' }`.\n" +
      "5. Otherwise: `{ action: 'forward', region: home, reason: 'remote-home' }`.",
    fn: 'routeTenant',
    cases: [
      { tenantId: 'acme', kind: 'write', region: 'eu-west' },
      { tenantId: 'acme', kind: 'read', region: 'us-east' },
      { tenantId: 'globex', kind: 'write', region: 'eu-west' },
      { tenantId: 'globex', kind: 'read', region: 'us-east' },
      { tenantId: 'initech', kind: 'read', region: 'us-west' },
      { tenantId: 'nobody', kind: 'read', region: 'us-east' },
    ].map((req) => {
      const directory = {
        tenants: { acme: { home: 'eu-west', status: 'active' }, globex: { home: 'eu-west', status: 'moving' }, initech: { home: 'us-west', status: 'active' } },
        regions: { 'eu-west': { up: true }, 'us-east': { up: true }, 'us-west': { up: false } },
      };
      return { args: [directory, req], expect: routeTenantRef(directory, req) };
    }),
    starter: S('routeTenant(directory, req)'),
    solution: code`
      export function routeTenant(directory, req) {
        const tenant = directory.tenants[req.tenantId];
        if (!tenant) return { action: 'reject', region: null, reason: 'unknown-tenant' };
        if (!directory.regions[tenant.home]?.up) return { action: 'reject', region: null, reason: 'home-down' };
        if (tenant.status === 'moving' && req.kind === 'write') return { action: 'reject', region: null, reason: 'tenant-moving' };
        if (req.region === tenant.home) return { action: 'serve', region: tenant.home, reason: 'local' };
        return { action: 'forward', region: tenant.home, reason: 'remote-home' };
      }
    `,
    hints: ['Look the tenant up once and check the rules in order.'],
    explanation: 'The router is deliberately dumb: a directory lookup and a few rules. Rejecting writes during a move is what makes a tenant move safe (writes cannot land in the old region after the copy), and refusing to silently serve a home-down tenant elsewhere avoids split-brain writes; promotion is an explicit failover.',
    skills: ['multi-region', 'fault-isolation'],
  }),
  fnEx({
    slug: 'unique-claim',
    title: 'Global uniqueness across regions',
    prompt:
      "Export `uniqueClaim(claims, mode)`. Each claim is `{ seq, region, key }` (for example a signup email), and `seq` is a global order. Process claims by ascending `seq`. In `'central'` mode one authority decides: the first claim of each key wins. In `'region-local'` mode each region decides alone: the first claim of each key **within each region** wins.\n\n" +
      'Return `{ granted, conflicts }`: `granted` is `[{ key, region, seq }]` in seq order; `conflicts` is the sorted list of keys granted in more than one region.',
    fn: 'uniqueClaim',
    cases: [
      [[{ seq: 2, region: 'us-east', key: 'ana@x.io' }, { seq: 1, region: 'eu-west', key: 'ana@x.io' }, { seq: 3, region: 'eu-west', key: 'bo@x.io' }], 'central'],
      [[{ seq: 2, region: 'us-east', key: 'ana@x.io' }, { seq: 1, region: 'eu-west', key: 'ana@x.io' }, { seq: 3, region: 'eu-west', key: 'bo@x.io' }], 'region-local'],
      [[{ seq: 1, region: 'a', key: 'k' }, { seq: 2, region: 'a', key: 'k' }, { seq: 3, region: 'b', key: 'j' }, { seq: 4, region: 'b', key: 'k' }, { seq: 5, region: 'c', key: 'j' }], 'region-local'],
      [[], 'central'],
    ].map((args) => ({ args, expect: uniqueRef(...args) })),
    starter: S('uniqueClaim(claims, mode)'),
    solution: code`
      export function uniqueClaim(claims, mode) {
        const granted = [];
        const seen = new Set();
        for (const c of [...claims].sort((a, b) => a.seq - b.seq)) {
          const scope = mode === 'central' ? c.key : c.region + '|' + c.key;
          if (seen.has(scope)) continue;
          seen.add(scope);
          granted.push({ key: c.key, region: c.region, seq: c.seq });
        }
        const regionsByKey = {};
        for (const g of granted) {
          if (!regionsByKey[g.key]) regionsByKey[g.key] = new Set();
          regionsByKey[g.key].add(g.region);
        }
        const conflicts = Object.keys(regionsByKey).filter((k) => regionsByKey[k].size > 1).sort();
        return { granted, conflicts };
      }
    `,
    hints: ['The only difference between modes is the dedupe key.', 'A conflict is a key granted in two or more regions.'],
    explanation: 'Region-local checks are fast but grant the same email twice, which is a real account-merging incident later. A central claim adds a cross-region round trip to signup, a rare operation, which is a good trade. Region-prefixed ids avoid the problem for ids you generate, but not for keys users choose, such as emails and slugs.',
    skills: ['multi-region', 'consistency'],
  }),
  writtenEx({
    slug: 'written-eu-us',
    title: 'Mock answer: EU and US users',
    difficulty: 2,
    prompt: 'Interviewer: **"Our SaaS runs in us-east. EU customers complain about latency and some contracts require their data to stay in the EU. Make the app serve EU and US users."** Write your spoken answer (8 to 12 sentences).',
    starter: 'Unit of placement:\n\nWhat is global, what is regional:\n\nReads and writes:\n\nUniqueness:\n\nFailure and failover:\n',
    solution:
      'I would make the tenant the unit of placement: each company gets a home region, eu-west or us-east, chosen at signup from its billing country and where its users are. A small global layer holds what must work everywhere: login identities, billing accounts and a tenant-to-region directory that the edge router caches. All tenant data (projects, tasks, files, search indexes) lives only in the home region, which answers the residency requirement for EU tenants. Requests are routed to the home region; reads that tolerate a few seconds of staleness could be served from replicas, but for EU-only tenants there would be no replica outside the EU at all. Writes always go home, so a US user in an EU tenant pays about 80 ms extra per write, which is acceptable for this product. Uniqueness of emails and workspace slugs goes through one central claim service, because two regions checking locally at the same moment would both accept the same email. Each home region has a standby in another region of the same jurisdiction, with asynchronous replication, so a regional failover loses up to the replication lag and respects residency. Moving a tenant between regions is a planned operation with a short write freeze. I would not do multi-master writes: the product does not need them and conflict resolution is expensive.',
    rubric: rubric([
      ['mid-home', 'Mid bar: assigns each tenant a home region and routes its writes there.'],
      ['mid-global', 'Mid bar: names what stays global (identity, directory, billing) and keeps it small.'],
      ['mid-residency', 'Mid bar: keeps EU tenants\' data, including replicas and indexes, inside the EU.'],
      ['senior-uniqueness', 'Senior bar: handles global uniqueness with one authority and explains why per-region checks race.'],
      ['senior-failover', 'Senior bar: describes failover within the jurisdiction and the data lost (replication lag).'],
      ['senior-no-multimaster', 'Senior bar: explicitly declines multi-master writes, with a reason.'],
    ]),
    hints: ['Tenant, global layer, routing, uniqueness, failover.'],
    explanation: 'The mid answer places tenants and routes correctly. The senior answer also handles the two places multi-region designs break (uniqueness and failover) and explains what it chose not to build. Expect follow-ups on moving a tenant and on the global layer\'s own availability.',
    skills: ['multi-region', 'system-design'],
  }),
  outputEx({
    slug: 'output-write-latency',
    title: 'Single-home versus majority writes',
    code: code`
      const rtt = { 'us-east': { 'us-west': 70, 'eu-west': 80 }, 'us-west': { 'us-east': 70, 'eu-west': 140 }, 'eu-west': { 'us-east': 80, 'us-west': 140 } };
      const d = (a, b) => (a === b ? 0 : rtt[a][b]);
      const home = 'us-east';
      const quorumWait = Math.min(d(home, 'us-west'), d(home, 'eu-west'));
      for (const client of ['us-east', 'us-west', 'eu-west']) {
        console.log(client, d(client, home), d(client, home) + quorumWait);
      }`,
    hints: ['With three regions, the home needs one other region to acknowledge.'],
    explanation: 'The single-home cost is just the client\'s distance to home (0, 70, 80). A majority write adds the nearer of the other two regions (70 ms) for every client, including the one sitting in the home region.',
  }),
  parsonsEx({
    slug: 'parsons-majority-wait',
    title: 'The majority wait',
    prompt: 'Arrange the lines into `majorityWait(home, rtt)`: how long the home waits for a majority of all regions to acknowledge a write.',
    lines: [
      'function majorityWait(home, rtt) {',
      '  const others = Object.keys(rtt).filter((r) => r !== home);',
      '  const delays = others.map((r) => rtt[home][r]).sort((a, b) => a - b);',
      '  const needed = Math.floor((delays.length + 1) / 2);',
      '  return needed === 0 ? 0 : delays[needed - 1];',
      '}',
    ],
    distractors: ['  const delays = others.map((r) => rtt[home][r]).sort();'],
    hints: ['The home itself counts as one vote.'],
    explanation: 'List the other regions, sort their round trips numerically, work out how many acknowledgements a majority needs, and take that one. The distractor sorts as strings, so 140 would come before 70.',
    skills: ['multi-region'],
  }),
  spotEx({
    slug: 'spot-route-down-region',
    title: 'Reads routed into a dead region',
    prompt: '`eu-west` is down (`{ up: false, lagMs: 0 }`), but reads from EU clients with any staleness budget are still routed there and time out. Click the buggy line.',
    code: code`
      function routeRead(req, user, regions) {
        const local = regions[req.region];
        if (req.region === user.home && local && local.up) return { region: user.home, reason: 'home' };
        if (local && local.lagMs <= req.maxStalenessMs) return { region: req.region, reason: 'local-fresh' };
        if (regions[user.home]?.up) return { region: user.home, reason: 'home' };
        return { region: null, reason: 'unavailable' };
      }`,
    bugLines: [4],
    hints: ['What does line 4 check besides lag?'],
    explanation: 'Line 4 checks the replica\'s lag but not whether its region is up. A down region reports a stale `lagMs` (here 0, from before it failed), so it looks perfectly fresh. The local branch must require `local.up` too.',
    skills: ['debugging', 'multi-region'],
  }),
  matchEx({
    slug: 'match-global-regional',
    title: 'Where each kind of data lives',
    prompt: 'Match each kind of data with where it usually lives in a home-region design.',
    pairs: [
      ['Login identities and email uniqueness', 'Global, with one authority'],
      ['Tenant project data', 'Home region only'],
      ['The tenant-to-region directory', 'Global, cached at the edge'],
      ['Static assets and images', 'A CDN in front of every region'],
      ['Per-tenant analytics rollups', 'Home region, exported only as aggregates'],
    ],
    hints: ['What must work from every region, and what belongs to one tenant?'],
    explanation: 'The global layer is what a request needs before it knows where to go (who is this user, where is their tenant). Everything owned by a tenant stays home, and only aggregates leave it.',
  }),
  fnEx({
    slug: 'region-failover',
    title: 'Challenge: a region failover reducer',
    difficulty: 3,
    prompt:
      "Export `regionFailover(state, event)`, a **pure** reducer (never mutate `state`). `state` is `{ home, primary, standby, standbyUp, lagMs, lostWritesMs }` and may carry a `rejected` field from the previous event, which you always drop first. Events:\n\n" +
      "- `{ type: 'lag', lagMs }`: set `lagMs`.\n" +
      "- `{ type: 'standby-up', lagMs }`: `standbyUp: true` and set `lagMs` (the standby is catching up).\n" +
      "- `{ type: 'standby-down' }`: `standbyUp: false`.\n" +
      "- `{ type: 'primary-down' }`: if the standby is down, return the state with `rejected: 'no-standby'`. Otherwise promote: swap `primary` and `standby`, set `standbyUp: false` (the old primary is down), `lagMs: null`, and add the lag at failure (`lagMs ?? 0`) to `lostWritesMs` (unreplicated writes are lost).\n" +
      "- `{ type: 'failback' }` (a planned switch back home): reject with `'at-home'` if `primary === home`, else `'standby-down'` if the standby is down, else `'not-caught-up'` if `lagMs !== 0`. Otherwise swap `primary` and `standby` and set `lagMs: 0`.\n" +
      "- Any other type: the state with `rejected: 'unknown-event'`.",
    fn: 'regionFailover',
    cases: (() => {
      const s0 = { home: 'us-east', primary: 'us-east', standby: 'us-west', standbyUp: true, lagMs: 0, lostWritesMs: 0 };
      const events = [{ type: 'lag', lagMs: 1500 }, { type: 'primary-down' }, { type: 'failback' }, { type: 'standby-up', lagMs: 90000 }, { type: 'failback' }, { type: 'lag', lagMs: 0 }, { type: 'failback' }, { type: 'failback' }];
      const cases = [];
      let s = s0;
      for (const e of events) {
        cases.push({ args: [s, e], expect: failoverRef(s, e) });
        s = failoverRef(s, e);
      }
      const noStandby = { ...s0, standbyUp: false, lagMs: 300 };
      cases.push({ args: [noStandby, { type: 'primary-down' }], expect: failoverRef(noStandby, { type: 'primary-down' }) });
      const failedTwice = failoverRef({ ...s0, lagMs: 200 }, { type: 'primary-down' });
      const back = failoverRef(failoverRef(failedTwice, { type: 'standby-up', lagMs: 0 }), { type: 'lag', lagMs: 700 });
      cases.push({ args: [back, { type: 'primary-down' }], expect: failoverRef(back, { type: 'primary-down' }) });
      cases.push({ args: [{ ...s0, rejected: 'at-home' }, { type: 'reboot' }], expect: failoverRef({ ...s0, rejected: 'at-home' }, { type: 'reboot' }) });
      return cases;
    })(),
    starter: S('regionFailover(state, event)'),
    solution: code`
      export function regionFailover(state, event) {
        const { rejected, ...s } = state;
        switch (event.type) {
          case 'lag':
            return { ...s, lagMs: event.lagMs };
          case 'standby-up':
            return { ...s, standbyUp: true, lagMs: event.lagMs };
          case 'standby-down':
            return { ...s, standbyUp: false };
          case 'primary-down':
            if (!s.standbyUp) return { ...s, rejected: 'no-standby' };
            return { ...s, primary: s.standby, standby: s.primary, standbyUp: false, lagMs: null, lostWritesMs: s.lostWritesMs + (s.lagMs ?? 0) };
          case 'failback':
            if (s.primary === s.home) return { ...s, rejected: 'at-home' };
            if (!s.standbyUp) return { ...s, rejected: 'standby-down' };
            if (s.lagMs !== 0) return { ...s, rejected: 'not-caught-up' };
            return { ...s, primary: s.standby, standby: s.primary, lagMs: 0 };
          default:
            return { ...s, rejected: 'unknown-event' };
        }
      }
    `,
    hints: ['Destructure `rejected` away first so it never leaks into the next state.', 'Promotion records the lag at failure as lost writes.', 'Failback checks run in the stated order.'],
    explanation: 'The reducer encodes the two rules interviewers probe: an asynchronous failover loses exactly the replication lag (1.5 seconds of writes here), and failback must wait until the old region has fully caught up, or you lose data a second time. The second failure in the cases (a new primary failing with 700 ms of lag) adds to the total, which is how RPO accumulates across incidents.',
    skills: ['multi-region', 'failover'],
  }),
]);

// ---------- Lesson 2: data residency ----------

const dataResidency = lesson('data-residency', 'Data residency: where every copy lives', `
## Residency is about copies, not databases

"EU customer data stays in the EU" is easy for the primary database and hard for everything else. Data leaks out of a region through **copies**: read replicas, backups and their cross-region copies, search indexes, caches, the analytics warehouse, application logs and error trackers (which capture request bodies), support tools, email providers, and AI or BI vendors. An audit has to follow every flow.

Three tools fix most violations:

- **Aggregate** before export: a dashboard of signups per country does not need rows about people.
- **Pseudonymize**: replace identifiers with tokens (course 59 builds the tokenization and envelope-encryption mechanics; this course cites them).
- **Relocate** the consumer into an allowed region, or **stop** the flow.

Residency is also a **placement** constraint: a tenant's home region must be one its contract allows, chosen by where its users are. And a record can be split: identity and billing fields may be global while the regional fields stay home.

### Worked example: finding every copy

\`\`\`js
function derivedCopies(stores, entity) {
  const holds = new Set(stores.filter((s) => s.primaryFor.includes(entity)).map((s) => s.name));
  let grew = true;
  while (grew) {                                   // keep going until no new copies appear
    grew = false;
    for (const s of stores) {
      if (!holds.has(s.name) && s.feedsFrom.some((f) => holds.has(f))) {
        holds.add(s.name);                         // fed by a copy, so it is a copy
        grew = true;
      }
    }
  }
  return [...holds].sort();
}
\`\`\`

Line by line: start from the stores that are authoritative for the entity, then add any store fed by a store already known to hold it, until nothing changes. The loop ends even when two caches feed each other, because the set only grows. The warehouse fed from a replica fed from the primary is two hops away, and that is exactly the copy audits miss. The store graphs here are simulated data.

### How this comes up in the interview

| Interviewer asks | What they listen for |
|---|---|
| "Can you guarantee EU data stays in the EU?" | Every copy enumerated, including logs, backups and vendors |
| "But analytics runs in the US." | Aggregate or pseudonymize before export, or move the workload |

### Common mistakes

- Auditing the primary database and forgetting backups, logs, indexes and vendors.
- Calling hashed emails "anonymous" (a hash of a known value is still personal data).
- Placing a tenant by latency alone, ignoring where its contract allows data to live.
- Treating an unclassified data flow as fine instead of as a finding.
`, [
  quiz({
    slug: 'quiz-forgotten-copy',
    prompt: 'An EU tenant\'s primary database, replicas and backups are all in EU regions. Which copy most often breaks their residency requirement anyway?',
    options: [
      'Application logs and error reports that capture request bodies, shipped to a US service',
      'The primary database\'s indexes',
      'The CDN cache of the JavaScript bundle, served from edge locations in the US and in Asia',
      'The replica in a second EU region',
    ],
    answer: 0,
    hints: ['Which systems copy data as a side effect?'],
    explanation: 'Logs, traces and error trackers record payloads (names, emails, sometimes whole records) and are usually a single global SaaS. Static bundles contain no customer data, and EU replicas are compliant by design.',
    skills: ['privacy-engineering', 'multi-region'],
  }),
  flashcard({
    slug: 'card-residency-tools',
    front: 'Name three ways to fix a cross-border data flow that violates residency.',
    back: '**Aggregate** before export (counts, not rows), **pseudonymize** identifiers with tokens, or **relocate** the consumer into an allowed region. If none works, **stop** the flow.',
    explanation: 'Which one fits depends on what the consumer actually needs: dashboards need aggregates, support needs records.',
  }),
  stepsEx({
    slug: 'worked-support-ticket-copies',
    title: 'Where does a support ticket live?',
    prompt: 'An EU tenant files a support ticket containing a customer\'s name and invoice. Your support tool is a US SaaS, tickets sync into the warehouse, and the app logs request bodies. Follow every copy and fix it.',
    steps: [
      { text: 'List the flows: app (eu-west) → support SaaS (US), support SaaS → warehouse (us-east), app logs (request bodies) → logging SaaS (US).',
        question: 'Which flow carries the most sensitive data?', options: ['The ticket itself in the US support tool', 'The warehouse row count for that customer', 'The CDN'], answer: 0 },
      { text: 'The support tool holds the full ticket: name, invoice, free text. Support agents need the actual record, so aggregation does not help.',
        question: 'What is the fix for the support tool?', options: ['Use the vendor\'s EU instance (relocate the consumer)', 'Aggregate tickets into counts per customer and per day', 'Hash the ticket text'], answer: 0 },
      { text: 'Relocate: most support vendors offer an EU data region. The warehouse only needs ticket counts and categories for reporting.',
        question: 'And the warehouse and the logs?', options: ['Warehouse gets aggregates; logs are redacted at the edge and kept in an EU log region', 'Both are fine as they are', 'Delete the warehouse'], answer: 0 },
      { text: 'Warehouse: export aggregated rows (tickets per category per week). Logs: redact request bodies before shipping and use an EU logging region. Record each decision in the data map so the next audit starts from it; residency is a property of the whole data flow graph, re-checked whenever a new consumer is added.' },
    ],
    hints: ['Enumerate flows, then pick a fix per consumer need.'],
    explanation: 'Each flow gets the fix that matches what its consumer needs: records need relocation, reporting needs aggregates, logs need redaction. Keeping the data map current turns the next audit from archaeology into a diff.',
    skills: ['privacy-engineering', 'multi-region'],
    reviewOf: ref(M, 'data-residency', 'written-prove-residency'),
  }),
  fnEx({
    slug: 'residency-audit',
    title: 'Audit the data flows',
    prompt:
      "Export `residencyAudit(flows, policy)`. Each flow is `{ id, dataClass, toRegion, transform }` with `transform` one of `'raw'`, `'pseudonymized'`, `'aggregated'` (other fields may be present). `policy` maps a data class to `{ allowed: [regions], exempt: [transforms] }`.\n\n" +
      "A flow whose class is missing from the policy is a violation with reason `'unclassified'`. Otherwise it is a violation with reason `'region'` when `toRegion` is not allowed **and** its transform is not exempt. Return `[{ id, reason }]` sorted by id.",
    fn: 'residencyAudit',
    cases: [
      [FLOWS, POLICY],
      [[{ id: 'a', dataClass: 'public-content', toRegion: 'ap-south', transform: 'aggregated' }, { id: 'b', dataClass: 'public-content', toRegion: 'us-east', transform: 'raw' }], POLICY],
      [[], POLICY],
    ].map((args) => ({ args, expect: auditRef(...args) })),
    starter: S('residencyAudit(flows, policy)'),
    solution: code`
      export function residencyAudit(flows, policy) {
        const out = [];
        for (const f of flows) {
          const rule = policy[f.dataClass];
          if (!rule) out.push({ id: f.id, reason: 'unclassified' });
          else if (!rule.allowed.includes(f.toRegion) && !rule.exempt.includes(f.transform)) out.push({ id: f.id, reason: 'region' });
        }
        return out.sort((a, b) => (a.id < b.id ? -1 : 1));
      }
    `,
    hints: ['A flow is fine if the region is allowed or the transform is exempt.', 'Unclassified data is a finding, not a pass.'],
    explanation: 'Raw customer PII to us-east is a violation; the same data aggregated is exempt; usage events pseudonymized would be exempt but here they are raw. The unclassified support notes are flagged because nobody can say whether they are allowed to move, which is itself the problem.',
    skills: ['privacy-engineering', 'multi-region'],
    reviewOf: ref(M, 'data-residency', 'remediate'),
  }),
  fnEx({
    slug: 'derived-copies',
    title: 'Every copy of an entity',
    prompt:
      'Export `derivedCopies(stores, entity)`. Each store is `{ name, region, primaryFor: [entities], feedsFrom: [store names] }`. A store holds the entity if it is in its `primaryFor`, or if it feeds from a store that holds it (directly or through other stores; in this model a feed copies everything its source holds). Feeds can form cycles, so grow the set until it stops changing.\n\n' +
      'Return `[{ store, region }]` for every holding store, sorted by store name.',
    fn: 'derivedCopies',
    cases: [[STORES, 'orders'], [STORES, 'customers'], [STORES, 'incidents'], [STORES, 'invoices']].map((args) => ({ args, expect: copiesRef(...args) })),
    starter: S('derivedCopies(stores, entity)'),
    solution: code`
      export function derivedCopies(stores, entity) {
        const holds = new Set(stores.filter((s) => s.primaryFor.includes(entity)).map((s) => s.name));
        let grew = true;
        while (grew) {
          grew = false;
          for (const s of stores) {
            if (!holds.has(s.name) && s.feedsFrom.some((f) => holds.has(f))) {
              holds.add(s.name);
              grew = true;
            }
          }
        }
        return stores
          .filter((s) => holds.has(s.name))
          .map((s) => ({ store: s.name, region: s.region }))
          .sort((a, b) => (a.store < b.store ? -1 : 1));
      }
    `,
    hints: ['Start from the authoritative stores.', 'A pass that adds nothing means you are done.'],
    explanation: 'Orders end up in seven stores, two of them in us-east via a replica and a warehouse, which is the copy a residency review would miss by looking only at direct feeds. Customers also live in the US CRM as a second source of truth, a finding of its own.',
    skills: ['privacy-engineering', 'data-transformation'],
  }),
  fnEx({
    slug: 'home-region-for',
    title: 'Choose a home region under residency rules',
    prompt: 'Export `homeRegionFor(usersByRegion, allowed)`. `usersByRegion` maps region to the tenant\'s user count; `allowed` lists the regions its contract permits. Return the allowed region with the most users (missing counts are 0), breaking ties by region name; return `null` if `allowed` is empty.',
    fn: 'homeRegionFor',
    cases: [
      [{ 'eu-west': 120, 'us-east': 300, 'eu-central': 80 }, ['eu-central', 'eu-west']],
      [{ 'us-east': 10 }, ['eu-west', 'eu-central']],
      [{ a: 5, b: 5 }, ['b', 'a']],
      [{ 'us-east': 300 }, []],
      [{ 'us-east': 300, 'eu-west': 1 }, ['us-east', 'eu-west']],
    ].map((args) => ({ args, expect: homeRef(...args) })),
    starter: S('homeRegionFor(usersByRegion, allowed)'),
    solution: code`
      export function homeRegionFor(usersByRegion, allowed) {
        let best = null;
        for (const region of [...allowed].sort()) {
          const users = usersByRegion[region] ?? 0;
          if (best === null || users > best.users) best = { region, users };
        }
        return best ? best.region : null;
      }
    `,
    hints: ['Only allowed regions are candidates.', 'Iterating in sorted order with a strict comparison breaks ties by name.'],
    explanation: 'Most of the first tenant\'s users are in the US, but its contract restricts it to the EU, so the home is eu-west and US users pay the latency. Residency is a hard constraint and latency an optimization inside it; mixing those up is a common interview slip.',
    skills: ['multi-region', 'privacy-engineering'],
  }),
  fnEx({
    slug: 'split-record',
    title: 'Split a record into global and regional parts',
    prompt: "Export `splitRecord(record, schema)`. `schema` maps a field name to `'global'`, `'regional'` or `'drop'`; fields missing from the schema are `'regional'` (the safe default). `id` always goes to both parts. Return `{ global, regional }` without mutating `record`; dropped fields go nowhere.",
    fn: 'splitRecord',
    cases: [
      [{ id: 'u1', emailHash: 'h91', plan: 'pro', name: 'Ana', phone: '+33 1', tempToken: 'x' }, { emailHash: 'global', plan: 'global', name: 'regional', tempToken: 'drop' }],
      [{ id: 't9', region: 'eu-west', seats: 40 }, { region: 'global', seats: 'global' }],
      [{ id: 'z' }, {}],
    ].map((args) => ({ args, expect: splitRef(...args) })),
    starter: S('splitRecord(record, schema)'),
    solution: code`
      export function splitRecord(record, schema) {
        const global = { id: record.id };
        const regional = { id: record.id };
        for (const [key, value] of Object.entries(record)) {
          if (key === 'id') continue;
          const where = schema[key] ?? 'regional';
          if (where === 'global') global[key] = value;
          else if (where === 'regional') regional[key] = value;
        }
        return { global, regional };
      }
    `,
    hints: ['Default unknown fields to regional, not global.', "Start both parts with `{ id: record.id }`, then for each other field read `schema[field] ?? 'regional'` and copy it into `global` or `regional`, or skip it for `'drop'`."],
    explanation: 'The global part carries what every region needs to route and bill (an email hash for login lookup, the plan); personal details stay in the home region. Defaulting unknown fields to regional means a newly added column cannot leak globally by accident.',
    skills: ['privacy-engineering', 'data-transformation'],
  }),
  writtenEx({
    slug: 'written-prove-residency',
    title: 'Senior follow-up: prove the data never leaves the EU',
    difficulty: 3,
    prompt: 'Interviewer: **"A large EU customer asks you to prove their data never leaves the EU. Their database and backups are in eu-west, but your support tool, logging, error tracking and analytics warehouse all run in the US. What do you tell them, and what do you change?"** Write your spoken answer (10 to 14 sentences).',
    starter: 'What we can and cannot claim today:\n\nEvery copy and its fix:\n\nHow we prove it (evidence):\n\nHow we keep it true:\n\nWhat we would not promise:\n',
    solution:
      'I would start honestly: today we cannot make that claim, because four systems receive copies of their data in the US, and I would rather say so than over-promise. Then I would enumerate every copy from our data map: primary and replicas (EU, fine), backups and their cross-region copies (must stay in EU regions), search and caches (EU), the support tool, logs and error reports, and the warehouse. Each gets a fix matched to what the consumer needs. Support agents need real records, so we move their tickets to the vendor\'s EU instance. Logs and error reports are redacted at the edge so request bodies and identifiers never leave, and the remaining logs go to an EU log region. The warehouse receives only aggregates for this tenant, or a pseudonymized export if product analytics needs per-user funnels; I would be careful to call that pseudonymous, not anonymous, because tokens can be re-linked. Proof means evidence, not a promise: the data map with each flow and its region, configuration exports for each vendor region, an automated residency audit in CI that fails when a new flow to a non-EU region appears for this data class, and a subprocessor list in the contract. Keeping it true is the hard part: every new integration goes through the audit, and unclassified flows block deploys. I would also state what we cannot promise, such as metadata in global systems (their tenant id and billing account in the global directory), and agree that explicitly. Finally I would put the remaining work on a dated plan with the customer, rather than claim it is already done.',
    rubric: rubric([
      ['mid-copies', 'Mid bar: enumerates copies beyond the database: backups, logs, error tracking, support, warehouse.'],
      ['mid-fixes', 'Mid bar: picks a fix per flow (relocate, redact, aggregate) based on what each consumer needs.'],
      ['mid-honest', 'Mid bar: says plainly that the claim is not true today.'],
      ['senior-evidence', 'Senior bar: offers evidence (data map, vendor region configs, automated audit), not just assurances.'],
      ['senior-keep-true', 'Senior bar: makes residency a continuous check (new flows fail an audit), not a one-time project.'],
      ['senior-limits', 'Senior bar: names what stays global (directory, billing metadata) and the pseudonymous-is-not-anonymous caveat.'],
    ]),
    hints: ['Honesty first, then copies, fixes, evidence, and how it stays true.'],
    explanation: 'A mid answer finds the copies and fixes them. A senior answer also turns the promise into evidence and a guardrail that keeps it true as the system changes, and is explicit about the residue that cannot be localized. That is what a customer\'s security team actually asks for.',
    skills: ['privacy-engineering', 'senior-signals'],
  }),
  outputEx({
    slug: 'output-copies-outside-eu',
    title: 'Copies outside the EU',
    code: code`
      const stores = [
        { name: 'orders-db', region: 'eu-west', from: [] },
        { name: 'replica', region: 'eu-central', from: ['orders-db'] },
        { name: 'warehouse', region: 'us-east', from: ['replica'] },
        { name: 'bi', region: 'us-east', from: ['warehouse'] },
      ];
      const holds = new Set(['orders-db']);
      for (let pass = 1; pass <= 3; pass++) {
        for (const s of stores) if (s.from.some((f) => holds.has(f))) holds.add(s.name);
        console.log('pass', pass, [...holds].join(','));
      }
      console.log('outside EU:', stores.filter((s) => holds.has(s.name) && !s.region.startsWith('eu-')).map((s) => s.name).join(','));`,
    hints: ['Stores are visited in list order, so one pass can pick up a whole chain.'],
    explanation: 'Because the stores are listed in feed order, the first pass already follows the chain from the primary through the replica to the warehouse and BI; later passes add nothing. Two of the four copies are in us-east, and neither is fed directly by the primary database.',
  }),
  parsonsEx({
    slug: 'parsons-home-region',
    title: 'Pick the home region',
    prompt: 'Arrange the lines into `homeRegionFor(usersByRegion, allowed)`.',
    lines: [
      'function homeRegionFor(usersByRegion, allowed) {',
      '  let best = null;',
      '  for (const region of [...allowed].sort()) {',
      '    const users = usersByRegion[region] ?? 0;',
      '    if (best === null || users > best.users) best = { region, users };',
      '  }',
      '  return best ? best.region : null;',
      '}',
    ],
    distractors: ['  for (const region of Object.keys(usersByRegion).sort()) {'],
    hints: ['Candidates come from the contract, not from where users are.'],
    explanation: 'Loop over the allowed regions in name order, count users with a default of 0, and keep the strict maximum. The distractor loops over regions where users are, which picks a disallowed region whenever most users live outside the permitted area.',
    skills: ['multi-region', 'privacy-engineering'],
  }),
  spotEx({
    slug: 'spot-exempt-and',
    title: 'Raw PII passes the audit',
    prompt: 'A flow of **raw** customer PII to us-east (not an allowed region, `raw` not exempt) is not reported, while an **aggregated** flow to us-east is reported as a violation. Click the buggy line.',
    code: code`
      function audit(flows, policy) {
        const out = [];
        for (const f of flows) {
          const rule = policy[f.dataClass];
          if (!rule) { out.push({ id: f.id, reason: 'unclassified' }); continue; }
          const regionOk = rule.allowed.includes(f.toRegion);
          const exempt = rule.exempt.includes(f.transform);
          if (!regionOk && exempt) out.push({ id: f.id, reason: 'region' });
        }
        return out;
      }`,
    bugLines: [8],
    hints: ['When is a flow to a disallowed region acceptable?'],
    explanation: 'Line 8 reports a flow only when it **is** exempt, inverting the rule. A violation is a disallowed region and a non-exempt transform: `!regionOk && !exempt`.',
    skills: ['debugging', 'privacy-engineering'],
  }),
  fillEx({
    slug: 'fill-residency-words',
    title: 'Residency vocabulary',
    mode: 'text',
    prompt: 'Fill in the missing words.',
    template: 'Residency applies to every ___ of the data, not only the primary database. Cross-region dashboards can usually use ___ data instead of rows about people. A hash or token of a known identifier is pseudonymous, not ___.',
    blanks: [['copy'], ['aggregated', 'aggregate'], ['anonymous', 'anonymized']],
    hints: ['Copies, counts, and a word that overclaims.'],
    explanation: 'Every copy counts, aggregates are the cheapest fix for reporting flows, and tokens or hashes can be re-linked to people, so they are pseudonymous rather than anonymous.',
  }),
  fnEx({
    slug: 'remediate',
    title: 'Challenge: plan the remediation',
    difficulty: 3,
    prompt:
      "Export `remediate(violations, flows, policy)`. `violations` is the output of `residencyAudit` (`[{ id, reason }]`, sorted by id); `flows` carry `{ id, dataClass, needs: 'aggregate' | 'record', consumerMovable }`; `policy` is as in the audit. For each violation, in order, choose the first action that applies:\n\n" +
      "1. Reason `'unclassified'`: `{ id, action: 'classify' }`.\n" +
      "2. The consumer only needs aggregates and the class exempts `'aggregated'`: `{ id, action: 'aggregate' }`.\n" +
      "3. The class exempts `'pseudonymized'`: `{ id, action: 'pseudonymize' }`.\n" +
      "4. The consumer can move: `{ id, action: 'relocate', region }` with `region` the alphabetically first allowed region.\n" +
      "5. Otherwise `{ id, action: 'stop-flow' }`.\n\n" +
      'Return `{ actions, counts }` where `counts` maps each action used to how many times it was chosen.',
    fn: 'remediate',
    cases: [
      [auditRef(FLOWS, POLICY), FLOWS, POLICY],
      [[{ id: 'f3', reason: 'region' }], FLOWS, { ...POLICY, 'customer-pii': { allowed: ['eu-west'], exempt: ['aggregated', 'pseudonymized'] } }],
      [[], FLOWS, POLICY],
    ].map((args) => ({ args, expect: remediateRef(...args) })),
    starter: S('remediate(violations, flows, policy)'),
    solution: code`
      export function remediate(violations, flows, policy) {
        const actions = [];
        for (const v of violations) {
          const flow = flows.find((f) => f.id === v.id);
          if (v.reason === 'unclassified') {
            actions.push({ id: v.id, action: 'classify' });
            continue;
          }
          const rule = policy[flow.dataClass];
          if (flow.needs === 'aggregate' && rule.exempt.includes('aggregated')) actions.push({ id: v.id, action: 'aggregate' });
          else if (rule.exempt.includes('pseudonymized')) actions.push({ id: v.id, action: 'pseudonymize' });
          else if (flow.consumerMovable) actions.push({ id: v.id, action: 'relocate', region: [...rule.allowed].sort()[0] });
          else actions.push({ id: v.id, action: 'stop-flow' });
        }
        const counts = {};
        for (const a of actions) counts[a.action] = (counts[a.action] ?? 0) + 1;
        return { actions, counts };
      }
    `,
    hints: ['Look up each violation\'s flow by id.', 'Check the actions in priority order: cheapest fix first.', 'Copy the allowed list before sorting it.'],
    explanation: 'The priority order is the cheapest fix that still serves the consumer: classify unknown data first, aggregate when counts suffice, pseudonymize when policy allows it, move the consumer when possible, and stop the flow only as a last resort. The counts are the summary a review asks for: how many flows need engineering work versus a configuration change.',
    skills: ['privacy-engineering', 'multi-region'],
  }),
]);

export default module_(M, 'Multi-Region & Data Residency', [regionalDesign, dataResidency]);
