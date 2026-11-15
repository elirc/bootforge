import { createHmac } from 'node:crypto';
import { lesson, module_, codeEx, fnEx, quiz, writtenEx, flashcard, parsonsEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_sdi.mjs';

const M = 'fresh-prompts';

// ---------- build-time references: ride matching ----------
const cellOfRef = (lat, lng, d) => Math.floor(lat / d) + ':' + Math.floor(lng / d);
function neighborsRef(cell) {
  const [r, c] = cell.split(':').map(Number);
  const out = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) out.push(r + dr + ':' + (c + dc));
  return out;
}
const locLoadRef = (drivers, interval, bytes) => ({ updatesPerSec: Math.ceil(drivers / interval), gbPerDay: Math.round(((drivers / interval) * 86400 * bytes) / 1e9 * 10) / 10 });
function rankRef(rider, drivers, k) {
  const d2 = (x) => (x.lat - rider.lat) ** 2 + (x.lng - rider.lng) ** 2;
  return [...drivers].sort((a, b) => d2(a) - d2(b) || b.rating - a.rating || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).slice(0, k).map((x) => x.id);
}
function surgeRef(requests, available) {
  if (available === 0) return requests > 0 ? 3 : 1;
  const ratio = requests / available;
  if (ratio <= 1) return 1;
  return Math.min(3, Math.round((1 + (ratio - 1) * 0.5) * 10) / 10);
}
function claimsRef(claims) {
  const drivers = new Set(), rides = new Set();
  return claims.map((c) => {
    const ok = !drivers.has(c.driverId) && !rides.has(c.rideId);
    if (ok) { drivers.add(c.driverId); rides.add(c.rideId); }
    return { rideId: c.rideId, driverId: c.driverId, ok };
  });
}

// ---------- flash sale ----------
function etaRef(position, perSec) {
  const s = Math.ceil(position / perSec);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
function raceRef(stock, log) {
  const seen = {};
  let sold = 0;
  for (const e of log) {
    if (e.op === 'read') seen[e.buyer] = stock;
    else if (seen[e.buyer] > 0) { stock = seen[e.buyer] - 1; sold++; }
  }
  return { sold, finalStock: stock };
}
function atomicRef(stock, requests) {
  const sold = [], rejected = [];
  for (const r of requests) {
    if (r.qty <= stock) { stock -= r.qty; sold.push(r.buyer); } else rejected.push(r.buyer);
  }
  return { sold, rejected, remaining: stock };
}
const onSaleRef = (fans, poll, buyFraction, windowSec) => ({ pollQps: Math.ceil(fans / poll), purchaseQps: Math.ceil((fans * buyFraction) / windowSec) });
const SECRET = 'queue-secret';
const sign = (payload, secret = SECRET) => createHmac('sha256', secret).update(payload).digest('hex');

// ---------- crawler & metrics ----------
function normalizeRef(u) {
  const url = new URL(u);
  url.hash = '';
  url.searchParams.sort();
  if (url.pathname.length > 1 && url.pathname.endsWith('/')) url.pathname = url.pathname.slice(0, -1);
  return url.href;
}
const crawlEstRef = (pages, days, bytes) => ({ pagesPerSec: Math.ceil(pages / (days * 86400)), tb: Math.round((pages * bytes) / 1e12 * 10) / 10 });
function rollupRef(points, size) {
  const m = new Map();
  for (const p of points) {
    const k = Math.floor(p.t / size) * size;
    const b = m.get(k) ?? { t: k, count: 0, sum: 0, min: Infinity, max: -Infinity };
    b.count++; b.sum += p.v; b.min = Math.min(b.min, p.v); b.max = Math.max(b.max, p.v);
    m.set(k, b);
  }
  return [...m.values()].sort((a, b) => a.t - b.t);
}
function pctHistRef(buckets, p) {
  const total = buckets.reduce((s, b) => s + b.count, 0);
  if (!total) return null;
  const rank = Math.ceil((p / 100) * total);
  let cum = 0;
  for (const b of buckets) { cum += b.count; if (cum >= rank) return b.le; }
  return null;
}
function cardRef(labels, interval, bytes) {
  const series = Object.values(labels).reduce((p, n) => p * n, 1);
  const pointsPerDay = (series * 86400) / interval;
  return { series, pointsPerDay, gbPerDay: Math.round((pointsPerDay * bytes) / 1e9 * 10) / 10 };
}
function dedupeRef(pages) {
  const firstBy = new Map();
  const unique = [], duplicates = {};
  for (const p of pages) {
    const f = p.body.toLowerCase().replace(/\s+/g, ' ').trim();
    if (firstBy.has(f)) duplicates[p.url] = firstBy.get(f);
    else { firstBy.set(f, p.url); unique.push(p.url); }
  }
  return { unique, duplicates };
}

// ---------- notifications & presence ----------
function quietRef(hour, start, end) {
  if (start === end) return false;
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}
function fanoutPlanRef(event, users) {
  const push = [], email = [], skipped = [];
  for (const u of users) {
    if (u.muted.includes(event.type)) { skipped.push(u.id); continue; }
    const p = u.channels.includes('push') && (event.urgent || !quietRef(u.localHour, u.quietStart, u.quietEnd));
    const e = u.channels.includes('email');
    if (p) push.push(u.id);
    if (e) email.push(u.id);
    if (!p && !e) skipped.push(u.id);
  }
  return { push, email, skipped };
}
const presenceLoadRef = (docs, editors, hz) => ({ inbound: Math.round(docs * editors * hz), outbound: Math.round(docs * editors * hz * (editors - 1)) });
function throttleRef(events, interval) {
  const last = {};
  return events.filter((e) => {
    if (last[e.user] !== undefined && e.t - last[e.user] < interval) return false;
    last[e.user] = e.t;
    return true;
  });
}
function collapseRef(list) {
  const groups = new Map();
  for (const n of list) {
    const k = n.verb + ' ' + n.target;
    if (!groups.has(k)) groups.set(k, { verb: n.verb, target: n.target, actors: [] });
    const g = groups.get(k);
    if (!g.actors.includes(n.actor)) g.actors.push(n.actor);
  }
  return [...groups.values()].map(({ verb, target, actors }) => {
    const who = actors.length === 1 ? actors[0] : actors.length === 2 ? actors[0] + ' and ' + actors[1] : actors[0] + ' and ' + (actors.length - 1) + ' others';
    return who + ' ' + verb + ' ' + target;
  });
}

// ---------- Lesson 1: ride matching ----------

const rideMatching = lesson('ride-matching', 'Prompt: match riders with nearby drivers', `
## The prompt

"Design the matching part of a ride-hailing app: a rider requests a ride and we assign a nearby available driver." This is a favorite because it mixes a heavy write stream (driver locations), geospatial search, and a correctness rule (one driver, one ride).

### The answer in outline

- **Requirements.** Riders request; drivers stream location every ~4 s; match within a few seconds; never assign one driver to two rides. Out of scope: pricing, payments, routing.
- **Estimates.** 500k active drivers / 4 s = **125k location writes per second**. Each update is ~100 bytes, so about 12.5 MB/s, roughly 1 TB a day if you kept it all. Ride requests are tiny by comparison: maybe a few hundred per second.
- **API.** \`PUT /drivers/me/location { lat, lng }\` (idempotent, last write wins), \`POST /rides { pickup }\` returning a ride id, then the assignment is pushed to both sides.
- **Data.** The **current** location of each driver lives in memory, indexed by grid cell. History goes to a log for analytics, not to the matching path.
- **Deep dive: geo index.** Divide the map into cells. A driver is stored in the cell containing them. To find candidates for a rider, look in the rider's cell **and its 8 neighbors** (a nearby driver may be just across a border), then rank by distance.
- **Deep dive: no double assignment.** Two dispatchers may pick the same driver at the same moment. Claim the driver with an atomic compare-and-set (\`status: available -> reserved\`); the loser tries the next candidate.

### Worked example: which cell?

\`\`\`js
const cellOf = (lat, lng, cellDeg) => Math.floor(lat / cellDeg) + ':' + Math.floor(lng / cellDeg);
cellOf(37.7749, -122.4194, 0.01);  // '3777:-12242'
\`\`\`

\`Math.floor\` (not truncation) matters for negative longitudes: -122.4194 / 0.01 is -12241.94, and the floor is -12242, so cells tile the map without a double-width cell at zero. Real systems use geohashes, S2, or H3, but the idea is the same: a cell id is a cheap key, and neighbors are computable.

### Common mistakes

- Querying a database with \`ORDER BY distance\` on every request at 125k writes per second.
- Searching only the rider's own cell and missing a driver 50 meters away across a border.
- "Lock the driver table" as the double-assignment fix. A per-driver compare-and-set is enough.
- Storing every location update in the primary database.
`, [
  flashcard({
    slug: 'card-neighbor-cells',
    front: 'When searching a grid index for drivers near a rider, why look at 9 cells instead of 1?',
    back: 'A rider near the edge of a cell can be closer to a driver in the next cell than to anyone in their own. Searching the cell plus its 8 neighbors covers every point within one cell width.',
    explanation: 'Cell borders are arbitrary lines; distance is not. The neighbor ring is the standard fix.',
  }),
  stepsEx({
    slug: 'worked-ride-answer',
    title: 'A complete ride-matching answer',
    prompt: 'Walk through a full interview answer for ride matching. Predict each move before revealing it.',
    steps: [
      { text: '**Requirements (5 min).** Match a rider with an available driver within 5 s; drivers send location every 4 s; one driver per ride. Scale: 500k drivers online at peak, about 300 ride requests per second.',
        question: 'Which number dominates the estimates?', options: ['125k location updates per second', '300 ride requests per second', 'The number of riders'], answer: 0 },
      { text: '**Estimates.** 500,000 / 4 = 125,000 writes per second, about 12.5 MB/s at 100 bytes each. Requests are 400x smaller. So the write path for locations is the scaling problem, and matching is the correctness problem.',
        question: 'Where should current driver locations live?', options: ['In memory, in a grid-cell index sharded by region', 'In a relational table with an index on (lat, lng)', 'In object storage'], answer: 0 },
      { text: '**Data and high-level design.** Location service: drivers send updates to a regional in-memory index keyed by cell (a city fits on one shard, big cities split by cell ranges). A log stream copies updates to analytics. Matching service: reads candidates from the index, ranks them, and claims one.',
        question: 'Two dispatchers pick driver d42 for two riders at the same instant. What prevents a double assignment?', options: ['An atomic compare-and-set on the driver\'s status; the loser moves to its next candidate', 'Hoping it is rare', 'A nightly reconciliation job that finds double-assigned drivers and cancels one of the rides'], answer: 0 },
      { text: '**Deep dive.** The claim is `if status == available then status = reserved(rideId)`, done atomically in the index or a small store. The driver then has 15 s to accept; on decline or timeout, the reservation is released and matching continues. **Wrap-up**: hot spots (stadium exits) mean a cell with thousands of requests, handled by finer cells and batching; if the index shard dies, drivers re-send within 4 s, so it rebuilds itself quickly.' },
    ],
    hints: ['Find the dominant load, then the correctness rule.'],
    explanation: 'The answer separates the two hard parts: a high-rate, loss-tolerant write stream (locations, rebuilt every 4 s anyway) and a low-rate, correctness-critical decision (assignment). Each gets the mechanism it needs instead of one database doing both badly.',
    skills: ['system-design', 'capacity-estimation'],
  }),
  fnEx({
    slug: 'cell-of',
    title: 'Grid cell of a location',
    prompt: "Export `cellOf(lat, lng, cellDeg)` returning `Math.floor(lat / cellDeg) + ':' + Math.floor(lng / cellDeg)`.",
    fn: 'cellOf',
    cases: [[37.7749, -122.4194, 0.01], [40.7128, -74.006, 0.05], [-33.8688, 151.2093, 0.1], [0.004, -0.004, 0.01]].map((args) => ({ args, expect: cellOfRef(...args) })),
    starter: S('cellOf(lat, lng, cellDeg)'),
    solution: code`
      export function cellOf(lat, lng, cellDeg) {
        return Math.floor(lat / cellDeg) + ':' + Math.floor(lng / cellDeg);
      }
    `,
    hints: ['`Math.trunc` would put -0.004 and +0.004 in the same cell; `Math.floor` does not.'],
    explanation: 'Flooring gives every point exactly one cell, including near zero and at negative coordinates. The string key works as a map key in an in-memory index.',
  }),
  fnEx({
    slug: 'neighbor-cells',
    title: 'A cell and its neighbors',
    prompt: "Export `neighborCells(cell)` for a key like `'3777:-12242'`. Return the 9 keys around it (including itself), row by row: row offsets -1, 0, +1, and within each row column offsets -1, 0, +1.",
    fn: 'neighborCells',
    cases: ['3777:-12242', '0:0', '-1:5'].map((c) => ({ args: [c], expect: neighborsRef(c) })),
    starter: S('neighborCells(cell)'),
    solution: code`
      export function neighborCells(cell) {
        const [r, c] = cell.split(':').map(Number);
        const out = [];
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) out.push(r + dr + ':' + (c + dc));
        }
        return out;
      }
    `,
    hints: ['Split on `:` and convert both parts to numbers before adding.', "Loop the row offset from -1 to 1 in the outer loop and the column offset in the inner loop, pushing `(row + dr) + ':' + (col + dc)`."],
    explanation: 'The neighbor ring is computed, not stored, which is what makes grid indexes cheap. Note the parentheses around `c + dc`: without them, string concatenation would glue the digits together.',
  }),
  fnEx({
    slug: 'location-load',
    title: 'Location write load',
    prompt: 'Export `locationLoad(drivers, intervalSec, bytesPerUpdate)` returning `{ updatesPerSec, gbPerDay }`: `updatesPerSec = Math.ceil(drivers / intervalSec)`, and `gbPerDay` is the exact `drivers / intervalSec * 86400 * bytesPerUpdate` in GB (1e9), rounded to one decimal.',
    fn: 'locationLoad',
    cases: [[500_000, 4, 100], [1_200_000, 5, 120], [3_000, 3, 100]].map((args) => ({ args, expect: locLoadRef(...args) })),
    starter: S('locationLoad(drivers, intervalSec, bytesPerUpdate)'),
    solution: code`
      export function locationLoad(drivers, intervalSec, bytesPerUpdate) {
        const perSec = drivers / intervalSec;
        return { updatesPerSec: Math.ceil(perSec), gbPerDay: Math.round(((perSec * 86400 * bytesPerUpdate) / 1e9) * 10) / 10 };
      }
    `,
    hints: ['Use the unrounded rate for the daily volume.'],
    explanation: '500k drivers every 4 s is 125k writes per second and about 1,080 GB a day. That is why current locations live in memory and history goes to a cheap append-only log.',
    skills: ['capacity-estimation'],
  }),
  codeEx({
    slug: 'driver-index',
    title: 'An in-memory driver index',
    prompt:
      'Export `createDriverIndex(cellDeg)` returning `{ update(id, lat, lng), remove(id), nearby(lat, lng), size() }`.\n\n' +
      '- `update` stores the driver\'s latest position and moves them to the right cell (a driver is in exactly one cell).\n' +
      '- `remove` deletes the driver.\n' +
      '- `nearby` returns the ids of drivers in the 9 cells around the given point, sorted by squared distance `(lat - dLat)^2 + (lng - dLng)^2` ascending, ties by id ascending.\n' +
      '- `size` is the number of drivers stored.\n\n' +
      "Cells use `Math.floor(lat / cellDeg) + ':' + Math.floor(lng / cellDeg)`.",
    starter: S('createDriverIndex(cellDeg)'),
    solution: code`
      export function createDriverIndex(cellDeg) {
        const cellKey = (lat, lng) => Math.floor(lat / cellDeg) + ':' + Math.floor(lng / cellDeg);
        const cells = new Map(); // cell -> Set of ids
        const pos = new Map();   // id -> { lat, lng, cell }
        const remove = (id) => {
          const p = pos.get(id);
          if (!p) return;
          cells.get(p.cell).delete(id);
          pos.delete(id);
        };
        return {
          update(id, lat, lng) {
            remove(id);
            const cell = cellKey(lat, lng);
            if (!cells.has(cell)) cells.set(cell, new Set());
            cells.get(cell).add(id);
            pos.set(id, { lat, lng, cell });
          },
          remove,
          nearby(lat, lng) {
            const [r, c] = cellKey(lat, lng).split(':').map(Number);
            const found = [];
            for (let dr = -1; dr <= 1; dr++) {
              for (let dc = -1; dc <= 1; dc++) {
                for (const id of cells.get(r + dr + ':' + (c + dc)) ?? []) found.push(id);
              }
            }
            const d2 = (id) => (pos.get(id).lat - lat) ** 2 + (pos.get(id).lng - lng) ** 2;
            return found.sort((a, b) => d2(a) - d2(b) || (a < b ? -1 : a > b ? 1 : 0));
          },
          size: () => pos.size,
        };
      }
    `,
    tests: [
      t('finds drivers across cell borders, nearest first', `${has('createDriverIndex')}
        const ix = mod.createDriverIndex(0.01);
        ix.update('d1', 37.7751, -122.4190);
        ix.update('d2', 37.7799, -122.4101);
        ix.update('d3', 37.7699, -122.4201);
        ix.update('far', 37.90, -122.30);
        assert.deepStrictEqual(ix.nearby(37.7749, -122.4194), ['d1', 'd3', 'd2']);
        assert.equal(ix.size(), 4);`),
      t('updates move drivers; remove deletes them', `${has('createDriverIndex')}
        const ix = mod.createDriverIndex(0.01);
        ix.update('d1', 37.7751, -122.4190);
        ix.update('d1', 37.90, -122.30);
        assert.deepStrictEqual(ix.nearby(37.7749, -122.4194), [], 'd1 moved away');
        assert.deepStrictEqual(ix.nearby(37.9001, -122.3001), ['d1']);
        assert.equal(ix.size(), 1, 'a driver is stored once');
        ix.remove('d1');
        assert.equal(ix.size(), 0);
        assert.deepStrictEqual(ix.nearby(37.9001, -122.3001), []);`),
      t('ties break by id', `${has('createDriverIndex')}
        const ix = mod.createDriverIndex(1);
        ix.update('b', 0.5, 0.5); ix.update('a', 0.5, 0.5); ix.update('c', 0.2, 0.2);
        assert.deepStrictEqual(ix.nearby(0.5, 0.5), ['a', 'b', 'c']);`),
    ],
    hints: ['Keep two maps: cell to set of ids, and id to its position and cell.', 'On update, remove the driver from the old cell first.', 'Gather ids from the 9 cells, then sort by squared distance.'],
    explanation: 'This is the heart of the matching deep dive. Updates are O(1) map operations, so 125k per second is realistic for a sharded in-memory service. Forgetting to remove a driver from the old cell is the classic bug: the driver shows up in two places and gets offered rides they are miles from.',
    skills: ['data-transformation'],
    reviewOf: ref(M, 'ride-matching', 'match-rides'),
  }),
  fnEx({
    slug: 'rank-candidates',
    title: 'Rank candidate drivers',
    prompt: 'Export `rankCandidates(rider, drivers, k)`. `rider` is `{ lat, lng }`, each driver `{ id, lat, lng, rating }`. Sort by squared distance ascending, then rating descending, then id ascending, and return the first `k` ids. Do not mutate `drivers`.',
    fn: 'rankCandidates',
    cases: [
      [{ lat: 0, lng: 0 }, [{ id: 'a', lat: 0.002, lng: 0, rating: 4.9 }, { id: 'b', lat: 0.001, lng: 0.001, rating: 4.5 }, { id: 'c', lat: 0, lng: 0.002, rating: 4.95 }, { id: 'd', lat: 0.01, lng: 0, rating: 5 }], 3],
      [{ lat: 1, lng: 1 }, [{ id: 'z', lat: 1, lng: 1, rating: 4 }, { id: 'y', lat: 1, lng: 1, rating: 4 }], 5],
      [{"lat":1,"lng":1},[{"id":"b","lat":2,"lng":1,"rating":4.5},{"id":"a","lat":0,"lng":1,"rating":4.5},{"id":"c","lat":1,"lng":2,"rating":4.9},{"id":"d","lat":1,"lng":1,"rating":3}],10],
    ].map((args) => ({ args, expect: rankRef(...args) })),
    starter: S('rankCandidates(rider, drivers, k)'),
    solution: code`
      export function rankCandidates(rider, drivers, k) {
        const d2 = (x) => (x.lat - rider.lat) ** 2 + (x.lng - rider.lng) ** 2;
        return [...drivers]
          .sort((a, b) => d2(a) - d2(b) || b.rating - a.rating || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
          .slice(0, k)
          .map((x) => x.id);
      }
    `,
    hints: ['Copy the array before sorting; `sort` mutates.', "Sort the copy by squared distance `(d.lat - rider.lat) ** 2 + (d.lng - rider.lng) ** 2`, then `b.rating - a.rating`, then id; then take `slice(0, k)` and map to ids."],
    explanation: 'Squared distance ranks the same as distance without a square root, and over a few hundred meters the flat approximation is fine. A ranked list (not a single pick) is what lets the dispatcher fall back to the next driver when a claim fails.',
  }),
  fnEx({
    slug: 'surge-multiplier',
    title: 'A simple surge rule',
    prompt: 'Export `surgeMultiplier(requests, available)` for one cell. If `available` is 0, return 3 when there are requests, else 1. Otherwise with `ratio = requests / available`: return 1 when `ratio <= 1`, else `Math.min(3, Math.round((1 + (ratio - 1) * 0.5) * 10) / 10)`.',
    fn: 'surgeMultiplier',
    cases: [[10, 20], [30, 20], [90, 20], [7, 0], [0, 0], [25, 10]].map((args) => ({ args, expect: surgeRef(...args) })),
    starter: S('surgeMultiplier(requests, available)'),
    solution: code`
      export function surgeMultiplier(requests, available) {
        if (available === 0) return requests > 0 ? 3 : 1;
        const ratio = requests / available;
        if (ratio <= 1) return 1;
        return Math.min(3, Math.round((1 + (ratio - 1) * 0.5) * 10) / 10);
      }
    `,
    hints: ['Handle the zero-drivers case before dividing.'],
    explanation: 'Per-cell supply and demand counts fall out of the same grid index used for matching. A capped, rounded multiplier is easy to explain and to recompute every few seconds; in an interview, pricing is usually out of scope, but showing that the index supports it is a nice touch.',
  }),
  fnEx({
    slug: 'resolve-claims',
    title: 'Compare-and-set claims',
    prompt: 'Several dispatchers race to claim drivers. Export `resolveClaims(claims)`, where claims `{ rideId, driverId }` arrive in order. A claim succeeds only if neither its driver nor its ride has already been claimed successfully. Return `[{ rideId, driverId, ok }]` in input order.',
    fn: 'resolveClaims',
    cases: [
      [[{ rideId: 'r1', driverId: 'd42' }, { rideId: 'r2', driverId: 'd42' }, { rideId: 'r2', driverId: 'd7' }, { rideId: 'r1', driverId: 'd9' }]],
      [[{ rideId: 'r1', driverId: 'd1' }, { rideId: 'r2', driverId: 'd2' }]],
      [[{"rideId":"r1","driverId":"d1"},{"rideId":"r1","driverId":"d2"},{"rideId":"r2","driverId":"d1"},{"rideId":"r2","driverId":"d2"},{"rideId":"r3","driverId":"d3"}]],
    ].map((args) => ({ args, expect: claimsRef(...args) })),
    starter: S('resolveClaims(claims)'),
    solution: code`
      export function resolveClaims(claims) {
        const drivers = new Set();
        const rides = new Set();
        return claims.map(({ rideId, driverId }) => {
          const ok = !drivers.has(driverId) && !rides.has(rideId);
          if (ok) { drivers.add(driverId); rides.add(rideId); }
          return { rideId, driverId, ok };
        });
      }
    `,
    hints: ['Track claimed drivers and claimed rides separately.', "A claim is ok only when neither Set already has its id. Add the ride and the driver to their Sets only when the claim succeeds."],
    explanation: 'Each successful claim flips two flags atomically: the driver is reserved and the ride is assigned. The second dispatcher\'s claim on `d42` fails, so it retries with its next candidate `d7`. In production the same check runs as a single conditional write per driver.',
    skills: ['consistency'],
  }),
  spotEx({
    slug: 'spot-neighbor-loop',
    title: 'Drivers to the east are invisible',
    prompt: 'Riders keep getting matched with drivers far away even though a driver is waiting just east of them, in the next cell over. Click the buggy line.',
    code: code`
      function neighborCells(cell) {
        const [r, c] = cell.split(':').map(Number);
        const out = [];
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc < 1; dc++) {
            out.push(r + dr + ':' + (c + dc));
          }
        }
        return out;
      }`,
    bugLines: [5],
    hints: ['How many columns does the inner loop visit?'],
    explanation: 'Line 5 stops at `dc < 1`, so the column at offset +1 is never searched: only 6 of the 9 cells are returned. Drivers in the eastern neighbors are invisible to matching. It must be `dc <= 1`, like the outer loop.',
    skills: ['debugging'],
  }),
  writtenEx({
    slug: 'written-ride-deep-dive',
    title: 'Mock answer: the matching deep dive',
    difficulty: 2,
    prompt: 'The interviewer says: **"Walk me through what happens between a rider tapping Request and a driver seeing the offer. Assume 125k location updates per second and a busy downtown."** Write the deep-dive answer you would give (8 to 12 sentences): data structures, the sequence of steps, how you prevent double assignment, and one failure case.',
    starter: 'Data structures:\n\nSteps:\n1.\n\nDouble assignment:\n\nFailure case:\n',
    solution:
      'Data structures: a regional, in-memory location index mapping grid cell to the set of available drivers, plus a per-driver record with position, status (available, reserved, on-trip) and last-seen time. Updates arrive every 4 s and replace the old position, moving the driver between cells.\n' +
      'Steps: 1) The ride service creates the ride and calls the matcher with the pickup point. 2) The matcher computes the pickup cell and its 8 neighbors, reads available drivers from those cells, drops any not seen in the last 10 s, and ranks them by distance (later by ETA). 3) It tries to claim the best candidate with a compare-and-set from available to reserved(rideId). 4) On success it pushes the offer to the driver over their open connection with a 15 s timeout. 5) On decline or timeout it releases the reservation and tries the next candidate; if the ring is empty it widens to the next ring of cells.\n' +
      'Double assignment: the compare-and-set on the driver record is the single point of truth, so two matchers cannot both reserve the same driver; the loser just moves down its list.\n' +
      'Failure case: if the index node for downtown restarts, it is empty for a moment; drivers re-send within 4 s, so we fail matching fast for that region (riders see "finding a driver") rather than serving stale positions, and the index refills on its own. Downtown hot spots are handled by smaller cells so one cell never holds thousands of drivers.',
    rubric: [
      { id: 'index-structure', label: 'Describes a cell-based in-memory index and how location updates move drivers between cells.' },
      { id: 'neighbor-search', label: 'Searches the pickup cell and its neighbors, and widens when no candidate is found.' },
      { id: 'staleness', label: 'Filters out drivers whose last update is too old.' },
      { id: 'atomic-claim', label: 'Prevents double assignment with an atomic per-driver compare-and-set, with the loser retrying.' },
      { id: 'offer-timeout', label: 'Handles driver decline or timeout by releasing the reservation and trying the next candidate.' },
      { id: 'failure-case', label: 'Explains one concrete failure (index restart, hot cell) and the mitigation.' },
    ],
    hints: ['Data structure, steps, the claim, then one failure.'],
    explanation: 'A strong deep dive is a precise sequence with the correctness mechanism called out and at least one failure handled. The 4-second refresh is a gift: it means the location index can be rebuilt from the stream instead of being made durable.',
    skills: ['system-design', 'consistency'],
  }),
  codeEx({
    slug: 'match-rides',
    title: 'Challenge: simulate the matcher',
    difficulty: 3,
    prompt:
      'Export `matchRides(drivers, requests, cellDeg)`. All `drivers` (`{ id, lat, lng }`) start available. Process `requests` (`{ rideId, lat, lng }`) in order. For each request, the candidates are the **available** drivers located in the request\'s cell or its 8 neighbors (cells as in `cellOf`). Pick the one with the smallest squared distance, ties by id ascending, and mark that driver busy.\n\n' +
      'Return `{ assignments, unmatched }`: `assignments` is `[{ rideId, driverId }]` for matched requests in order, `unmatched` the ride ids with no candidate.',
    starter: S('matchRides(drivers, requests, cellDeg)'),
    solution: code`
      export function matchRides(drivers, requests, cellDeg) {
        const cellKey = (lat, lng) => [Math.floor(lat / cellDeg), Math.floor(lng / cellDeg)];
        const cells = new Map();
        for (const d of drivers) {
          const k = cellKey(d.lat, d.lng).join(':');
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push(d);
        }
        const busy = new Set();
        const assignments = [];
        const unmatched = [];
        for (const r of requests) {
          const [row, col] = cellKey(r.lat, r.lng);
          let best = null;
          let bestD = Infinity;
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              for (const d of cells.get(row + dr + ':' + (col + dc)) ?? []) {
                if (busy.has(d.id)) continue;
                const dist = (d.lat - r.lat) ** 2 + (d.lng - r.lng) ** 2;
                if (dist < bestD || (dist === bestD && d.id < best.id)) { best = d; bestD = dist; }
              }
            }
          }
          if (best) { busy.add(best.id); assignments.push({ rideId: r.rideId, driverId: best.id }); }
          else unmatched.push(r.rideId);
        }
        return { assignments, unmatched };
      }
    `,
    tests: [
      t('greedy nearest matching with busy drivers', `${has('matchRides')}
        const drivers = [{ id: 'd1', lat: 0.0051, lng: 0.0051 }, { id: 'd2', lat: 0.0149, lng: 0.0051 }, { id: 'd3', lat: 0.0055, lng: 0.0149 }, { id: 'far', lat: 0.5, lng: 0.5 }];
        const requests = [{ rideId: 'r1', lat: 0.005, lng: 0.005 }, { rideId: 'r2', lat: 0.006, lng: 0.006 }, { rideId: 'r3', lat: 0.007, lng: 0.007 }, { rideId: 'r4', lat: 0.004, lng: 0.004 }];
        assert.deepStrictEqual(mod.matchRides(drivers, requests, 0.01), {
          assignments: [{ rideId: 'r1', driverId: 'd1' }, { rideId: 'r2', driverId: 'd3' }, { rideId: 'r3', driverId: 'd2' }],
          unmatched: ['r4'] });`),
      t('only the neighbor ring is searched', `${has('matchRides')}
        const r = mod.matchRides([{ id: 'x', lat: 0.035, lng: 0.005 }], [{ rideId: 'r1', lat: 0.005, lng: 0.005 }], 0.01);
        assert.deepStrictEqual(r, { assignments: [], unmatched: ['r1'] }, 'a driver three cells away is not a candidate');`),
      t('ties break by id', `${has('matchRides')}
        const r = mod.matchRides([{ id: 'b', lat: 0.5, lng: 0.5 }, { id: 'a', lat: 0.5, lng: 0.5 }], [{ rideId: 'r1', lat: 0.5, lng: 0.5 }, { rideId: 'r2', lat: 0.5, lng: 0.5 }], 1);
        assert.deepStrictEqual(r.assignments, [{ rideId: 'r1', driverId: 'a' }, { rideId: 'r2', driverId: 'b' }]);`),
    ],
    hints: ['Bucket drivers by cell once, up front.', 'For each request, scan the 9 cells and skip busy drivers.', 'Mark the chosen driver busy before the next request.'],
    explanation: 'Greedy nearest-available matching, request by request, is the baseline every real dispatcher starts from. Notice r2 gets d3 rather than its absolute nearest (d1 is already busy), which is exactly where batching requests over a short window and solving a small assignment problem can beat greedy. That is a strong "what would you improve?" point.',
    skills: ['system-design'],
  }),
]);

// ---------- Lesson 2: flash sale ----------

const flashSale = lesson('flash-sale', 'Prompt: a flash-sale ticket drop', `
## The prompt

"Design ticket sales for a concert where 2 million fans try to buy 50,000 seats the moment sales open." Course 32 covered reservations and holds for ordinary bookings. The flash sale is a different beast: the challenge is **surviving the spike** and staying correct under extreme contention.

### The answer in outline

- **Requirements.** Never oversell; be fair (roughly first come, first served); stay up; give honest feedback ("you are number 41,203 in line"). Out of scope: seat maps, resale.
- **Estimates.** 2M fans refreshing every 5 s is **400k requests per second** at the opening, against 50k seats. Most requests must be absorbed cheaply.
- **Waiting room.** Everyone joins a queue served from cheap infrastructure (CDN plus a small queue service). The queue admits users at a fixed rate the booking system can handle, say 2,000 per second, and gives each admitted user a **signed, expiring token**. Only token holders can reach the booking API.
- **Inventory.** A seat (or a count) is taken with an **atomic conditional update**, never read-then-write. A held seat expires after a few minutes if not paid for and returns to the pool.
- **Wrap-up.** Bots (tokens bound to user and short expiry, rate limits per account), what happens if the payment provider slows down (holds expire, seats return), and sold-out messaging pushed to the waiting room.

### Worked example: why read-then-write oversells

\`\`\`js
// Two buyers, one seat left. Each request does: read stock, then write stock - 1.
let stock = 1;
const seenA = stock;               // A reads 1
const seenB = stock;               // B reads 1
if (seenA > 0) stock = seenA - 1;  // A buys, stock 0
if (seenB > 0) stock = seenB - 1;  // B also buys, stock 0: two sales, one seat
\`\`\`

Both buyers saw 1, so both succeed. The fix is one atomic step: \`UPDATE inventory SET stock = stock - 1 WHERE id = ? AND stock > 0\` and check that one row changed. The database (or a single-threaded counter) serializes the decrement, so only one buyer wins.

### Common mistakes

- Letting 400k requests per second hit the booking database directly.
- Check-then-act on stock in application code.
- Unsigned queue tokens that a script can forge to skip the line.
- Holds that never expire, so abandoned carts lock seats forever.
`, [
  flashcard({
    slug: 'card-waiting-room',
    front: 'What does a waiting room do in a flash sale, and what does the admitted user receive?',
    back: 'It absorbs the spike in a cheap queue and admits users at a rate the booking system can handle. Each admitted user gets a **signed, short-lived token** that the booking API checks.',
    explanation: 'The queue turns an uncontrolled spike into a steady, chosen rate. The signature stops scripts from skipping the line.',
  }),
  stepsEx({
    slug: 'worked-flash-sale-answer',
    title: 'A complete flash-sale answer',
    prompt: '2M fans, 50k seats, sales open at 10:00. Walk through the answer and predict each move.',
    steps: [
      { text: '**Estimates.** At 10:00, 2M fans refresh every 5 s: 400k requests per second. The booking database can handle maybe 5k transactions per second.',
        question: 'What is the first design move?', options: ['Put a waiting room in front that admits users at a fixed rate', 'Shard the booking database 80 ways so each shard sees a small share', 'Ask users to come back later'], answer: 0 },
      { text: 'The waiting room is static pages from the CDN plus a lightweight queue service. Joining returns a position; the page polls cheaply. The queue admits **2,000 users per second**, comfortably under booking capacity.',
        question: 'How long until the last of 2M fans is admitted at 2,000 per second?', options: ['About 17 minutes', 'About 17 seconds', 'About 3 hours'], answer: 0 },
      { text: '2,000,000 / 2,000 = 1,000 seconds, about **16 min 40 s**. But 50k seats at, say, a 60% purchase rate are gone after roughly 83k admissions, about 42 seconds. So the waiting room must also broadcast "sold out" quickly to everyone still queued.',
        question: 'Admitted users hold seats for 5 minutes. A buyer\'s card is declined. What happens to their seat?', options: ['The hold expires and the seat returns to the pool for the next admitted users', 'The seat stays held until a support agent reviews the order and releases it by hand', 'The seat is sold anyway'], answer: 0 },
      { text: 'Holds are rows with an expiry. A sweeper (or a lazy check on read) returns expired seats to the pool, and the waiting room can briefly reopen. **Correctness**: every hold is an atomic conditional update, so 50k seats produce at most 50k holds. **Fairness and bots**: admission tokens are HMAC-signed with user id and expiry, and each account can hold at most 4 seats.' },
    ],
    hints: ['Absorb, admit at a fixed rate, take seats atomically, expire holds.'],
    explanation: 'The flash-sale answer has three layers: a cheap queue to absorb load, signed admission to control the rate and stop line-skipping, and atomic holds with expiry for correctness. The arithmetic (17 minutes to admit everyone, 42 seconds to sell out) shows why sold-out signaling matters as much as throughput.',
    skills: ['system-design', 'capacity-estimation'],
  }),
  fnEx({
    slug: 'waiting-room-eta',
    title: 'Your place in line',
    prompt: "Export `waitingRoomEta(position, admitPerSec)`. With 1-based `position`, the wait is `Math.ceil(position / admitPerSec)` seconds. Return it as `'m:ss'` (minutes without padding, seconds padded to two digits).",
    fn: 'waitingRoomEta',
    cases: [[41203, 2000], [1, 2000], [2_000_000, 2000], [125, 1], [120, 2]].map((args) => ({ args, expect: etaRef(...args) })),
    starter: S('waitingRoomEta(position, admitPerSec)'),
    solution: code`
      export function waitingRoomEta(position, admitPerSec) {
        const s = Math.ceil(position / admitPerSec);
        return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      }
    `,
    hints: ['`padStart(2, "0")` turns `"7"` into `"07"`.'],
    explanation: 'An honest ETA is a requirement, not decoration: it keeps people from refreshing (which adds load) and sets expectations. Position 41,203 at 2,000 per second is 21 seconds, so `0:21`.',
  }),
  codeEx({
    slug: 'waiting-room',
    title: 'A fair waiting room',
    prompt:
      'Export `createWaitingRoom(admitPerTick)` returning `{ join(userId), tick(), status(userId) }`.\n\n' +
      '- `join` adds the user to the end of the line and returns their 1-based position. Joining again while waiting returns the **current** position without moving them; joining after admission returns 0.\n' +
      '- `tick` admits up to `admitPerTick` users from the front, in order, and returns their ids.\n' +
      "- `status` returns `'waiting'`, `'admitted'`, or `'unknown'`.",
    starter: S('createWaitingRoom(admitPerTick)'),
    solution: code`
      export function createWaitingRoom(admitPerTick) {
        const line = [];
        const admitted = new Set();
        return {
          join(userId) {
            if (admitted.has(userId)) return 0;
            const i = line.indexOf(userId);
            if (i >= 0) return i + 1;
            line.push(userId);
            return line.length;
          },
          tick() {
            const batch = line.splice(0, admitPerTick);
            for (const id of batch) admitted.add(id);
            return batch;
          },
          status(userId) {
            if (admitted.has(userId)) return 'admitted';
            return line.includes(userId) ? 'waiting' : 'unknown';
          },
        };
      }
    `,
    tests: [
      t('admits in order at a fixed rate', `${has('createWaitingRoom')}
        const room = mod.createWaitingRoom(2);
        assert.deepStrictEqual(['a', 'b', 'c', 'd', 'e'].map((u) => room.join(u)), [1, 2, 3, 4, 5]);
        assert.deepStrictEqual(room.tick(), ['a', 'b']);
        assert.deepStrictEqual(room.tick(), ['c', 'd']);
        assert.equal(room.status('c'), 'admitted');
        assert.equal(room.status('e'), 'waiting');
        assert.equal(room.status('zz'), 'unknown');`),
      t('re-joining does not lose or skip your place', `${has('createWaitingRoom')}
        const room = mod.createWaitingRoom(1);
        room.join('a'); room.join('b'); room.join('c');
        assert.equal(room.join('c'), 3, 'refreshing keeps your position');
        room.tick();
        assert.equal(room.join('c'), 2, 'position moves up as others are admitted');
        assert.equal(room.join('a'), 0, 'already admitted');
        assert.deepStrictEqual(room.tick(), ['b']);
        assert.deepStrictEqual(room.tick(), ['c']);
        assert.deepStrictEqual(room.tick(), []);`),
      { name: "statuses, batches of two, and joining after admission", code: "assert.equal(typeof mod.createWaitingRoom, 'function', 'export a function named createWaitingRoom');\nconst room = mod.createWaitingRoom(2);\nassert.equal(room.status('x'), 'unknown');\nassert.equal(room.join('a'), 1);\nassert.equal(room.join('b'), 2);\nassert.equal(room.join('c'), 3);\nassert.equal(room.status('c'), 'waiting');\nassert.deepStrictEqual(room.tick(), ['a', 'b']);\nassert.equal(room.status('a'), 'admitted');\nassert.equal(room.join('b'), 0, 'joining after admission returns 0');\nassert.equal(room.join('c'), 1);\nassert.equal(room.join('d'), 2);\nassert.deepStrictEqual(room.tick(), ['c', 'd']);\nassert.deepStrictEqual(room.tick(), []);\nassert.equal(room.status('d'), 'admitted');" },
    ],
    hints: ['An array is the line; a Set remembers who was admitted.', '`splice(0, n)` removes and returns the first n entries.'],
    explanation: 'Idempotent join is the important detail: fans will refresh, and a refresh must not push them to the back or give them a second spot. The admit rate is the one knob that protects the booking system, so it is set from the booking capacity you estimated.',
    skills: ['idempotency', 'rate-limiting'],
  }),
  fnEx({
    slug: 'naive-race',
    title: 'Replay a check-then-act race',
    prompt: "Export `naiveRace(stock, log)` that replays naive buyers. Each log entry is `{ buyer, op }`. On `'read'`, the buyer remembers the current stock. On `'write'`, if the buyer's remembered stock is greater than 0, set `stock = remembered - 1` and count a sale. Return `{ sold, finalStock }`.",
    fn: 'naiveRace',
    cases: [
      [1, [{ buyer: 'a', op: 'read' }, { buyer: 'b', op: 'read' }, { buyer: 'a', op: 'write' }, { buyer: 'b', op: 'write' }]],
      [1, [{ buyer: 'a', op: 'read' }, { buyer: 'a', op: 'write' }, { buyer: 'b', op: 'read' }, { buyer: 'b', op: 'write' }]],
      [3, [{ buyer: 'a', op: 'read' }, { buyer: 'b', op: 'read' }, { buyer: 'c', op: 'read' }, { buyer: 'a', op: 'write' }, { buyer: 'b', op: 'write' }, { buyer: 'd', op: 'read' }, { buyer: 'c', op: 'write' }, { buyer: 'd', op: 'write' }]],
    ].map((args) => ({ args, expect: raceRef(...args) })),
    starter: S('naiveRace(stock, log)'),
    solution: code`
      export function naiveRace(stock, log) {
        const seen = {};
        let sold = 0;
        for (const { buyer, op } of log) {
          if (op === 'read') seen[buyer] = stock;
          else if (seen[buyer] > 0) {
            stock = seen[buyer] - 1;
            sold++;
          }
        }
        return { sold, finalStock: stock };
      }
    `,
    hints: ['Each buyer acts on the value it read, not on the current stock.', "Keep a map from buyer to the stock they read. On a write, if `read[buyer] > 0`, set `stock = read[buyer] - 1` and count a sale, even if another buyer already sold."],
    explanation: 'With interleaved reads, 3 seats produce 4 sales and the stock still reads 1 at the end: the counter lies and the venue is oversold. Serial order (second case) is fine, which is why this bug hides in testing and appears at 10:00 on sale day.',
    skills: ['consistency', 'sql-transactions'],
  }),
  fnEx({
    slug: 'sell-atomic',
    title: 'Atomic conditional decrement',
    prompt: 'Export `sellAtomic(stock, requests)`. Requests `{ buyer, qty }` are applied one at a time, each as a single conditional step: if `qty <= stock`, subtract it and record the buyer as sold; otherwise record them as rejected. Return `{ sold, rejected, remaining }`.',
    fn: 'sellAtomic',
    cases: [
      [3, [{ buyer: 'a', qty: 1 }, { buyer: 'b', qty: 1 }, { buyer: 'c', qty: 1 }, { buyer: 'd', qty: 1 }]],
      [5, [{ buyer: 'a', qty: 4 }, { buyer: 'b', qty: 2 }, { buyer: 'c', qty: 1 }]],
      [0, [{ buyer: 'a', qty: 1 }]],
    ].map((args) => ({ args, expect: atomicRef(...args) })),
    starter: S('sellAtomic(stock, requests)'),
    solution: code`
      export function sellAtomic(stock, requests) {
        const sold = [];
        const rejected = [];
        for (const { buyer, qty } of requests) {
          if (qty <= stock) {
            stock -= qty;
            sold.push(buyer);
          } else rejected.push(buyer);
        }
        return { sold, rejected, remaining: stock };
      }
    `,
    hints: ['The check and the subtraction belong to the same step.', "For each request in order: if `qty <= stock`, subtract and push the buyer to `sold`; otherwise push them to `rejected`."],
    explanation: 'When the check and the update are one indivisible operation (one SQL statement with `WHERE stock >= ?`, or a single-threaded counter), there is no window for another buyer to sneak in. Note that b is rejected for 2 seats while c still gets 1: partial availability is a product decision worth mentioning.',
    skills: ['consistency', 'sql-transactions'],
  }),
  fnEx({
    slug: 'on-sale-load',
    title: 'Opening-second load',
    prompt: 'Export `onSaleLoad(fans, pollIntervalSec, buyFraction, windowSec)` returning `{ pollQps, purchaseQps }`: `pollQps = Math.ceil(fans / pollIntervalSec)` and `purchaseQps = Math.ceil(fans * buyFraction / windowSec)` (the purchase attempts spread over `windowSec` seconds).',
    fn: 'onSaleLoad',
    cases: [[2_000_000, 5, 0.6, 60], [300_000, 2, 0.3, 30], [10_000, 10, 1, 600]].map((args) => ({ args, expect: onSaleRef(...args) })),
    starter: S('onSaleLoad(fans, pollIntervalSec, buyFraction, windowSec)'),
    solution: code`
      export function onSaleLoad(fans, pollIntervalSec, buyFraction, windowSec) {
        return {
          pollQps: Math.ceil(fans / pollIntervalSec),
          purchaseQps: Math.ceil((fans * buyFraction) / windowSec),
        };
      }
    `,
    hints: ['Two different loads: refreshing and buying.'],
    explanation: '400k polls per second and 20k purchase attempts per second, for a system whose database does 5k: the numbers make the waiting room unavoidable. They also show the polling load is 20x the buying load, so the poll endpoint must be the cheapest thing you serve.',
    skills: ['capacity-estimation'],
  }),
  codeEx({
    slug: 'admission-token',
    title: 'Signed admission tokens',
    prompt:
      'Export `makeToken(userId, expiresAt, secret)` and `verifyToken(token, now, secret)` using `createHmac` from `node:crypto`.\n\n' +
      "- A token is `userId + '.' + expiresAt + '.' + sig`, where `sig` is the hex HMAC-SHA256 of `userId + '.' + expiresAt` with `secret`. User ids contain no dots.\n" +
      "- `verifyToken` returns `{ ok: true, userId }`, or `{ ok: false, reason }` with reason `'malformed'` (not exactly 3 parts, or `expiresAt` not all digits), `'bad signature'`, or `'expired'` (`now >= expiresAt`). Check in that order.",
    starter: "import { createHmac } from 'node:crypto';\n\n" + S('makeToken(userId, expiresAt, secret)') + '\n' + S('verifyToken(token, now, secret)'),
    solution: code`
      import { createHmac, timingSafeEqual } from 'node:crypto';

      const sign = (payload, secret) => createHmac('sha256', secret).update(payload).digest('hex');

      export function makeToken(userId, expiresAt, secret) {
        const payload = userId + '.' + expiresAt;
        return payload + '.' + sign(payload, secret);
      }

      export function verifyToken(token, now, secret) {
        const parts = token.split('.');
        if (parts.length !== 3 || !/^\\d+$/.test(parts[1])) return { ok: false, reason: 'malformed' };
        const [userId, exp, sig] = parts;
        const expected = Buffer.from(sign(userId + '.' + exp, secret));
        const given = Buffer.from(sig);
        if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, reason: 'bad signature' };
        if (now >= Number(exp)) return { ok: false, reason: 'expired' };
        return { ok: true, userId };
      }
    `,
    tests: [
      t('makes the documented token', `${has('makeToken')}
        assert.equal(mod.makeToken('u41203', 1760000300, '${SECRET}'), 'u41203.1760000300.${sign('u41203.1760000300')}');`),
      t('verifies a good token and rejects an expired one', `${has('verifyToken')}
        const tok = 'u7.1000.${sign('u7.1000')}';
        assert.deepStrictEqual(mod.verifyToken(tok, 999, '${SECRET}'), { ok: true, userId: 'u7' });
        assert.deepStrictEqual(mod.verifyToken(tok, 1000, '${SECRET}'), { ok: false, reason: 'expired' });`),
      t('rejects tampering and junk', `${has('verifyToken')}
        const sig = '${sign('u7.1000')}';
        assert.deepStrictEqual(mod.verifyToken('u8.1000.' + sig, 1, '${SECRET}'), { ok: false, reason: 'bad signature' }, 'changed user');
        assert.deepStrictEqual(mod.verifyToken('u7.9999.' + sig, 1, '${SECRET}'), { ok: false, reason: 'bad signature' }, 'extended expiry');
        assert.deepStrictEqual(mod.verifyToken('u7.1000.' + sig, 1, 'other-secret'), { ok: false, reason: 'bad signature' });
        assert.deepStrictEqual(mod.verifyToken('u7.1000', 1, '${SECRET}'), { ok: false, reason: 'malformed' });
        assert.deepStrictEqual(mod.verifyToken('u7.soon.' + sig, 1, '${SECRET}'), { ok: false, reason: 'malformed' });`),
    ],
    hints: ['Sign exactly the string `userId.expiresAt`.', 'Check the signature before trusting the expiry: an attacker can edit the number.', '`timingSafeEqual` needs equal-length buffers, so compare lengths first.'],
    explanation: 'The token binds the user and the expiry together, so editing either breaks the signature. That stops line-skipping scripts and token sharing beyond a short window, without the booking API calling the queue service on every request. Checking the signature before the expiry matters: an unsigned expiry is attacker-controlled data.',
    skills: ['tokens'],
  }),
  codeEx({
    slug: 'hold-store',
    title: 'Seat holds that expire',
    prompt:
      'Export `createHoldStore(seatIds, holdTicks)` returning `{ hold(userId, now), confirm(userId, now), expire(now), available() }`.\n\n' +
      '- `hold`: if the user already has an active hold, return that seat. Otherwise take the free seat that comes **first in `seatIds` order**, record the hold at `now`, and return its id, or `null` when none is free.\n' +
      '- A hold is valid while `now < heldAt + holdTicks`.\n' +
      '- `confirm`: if the user has a valid hold, mark the seat sold and return `true`. If the hold has expired, free the seat and return `false`. With no hold, return `false`.\n' +
      '- `expire(now)`: free every expired hold and return the freed seat ids in `seatIds` order.\n' +
      '- `available()`: the number of free seats.',
    starter: S('createHoldStore(seatIds, holdTicks)'),
    solution: code`
      export function createHoldStore(seatIds, holdTicks) {
        const state = new Map(seatIds.map((id) => [id, 'free']));
        const holds = new Map(); // userId -> { seat, heldAt }
        const valid = (h, now) => now < h.heldAt + holdTicks;
        return {
          hold(userId, now) {
            const h = holds.get(userId);
            if (h && valid(h, now)) return h.seat;
            if (h) { state.set(h.seat, 'free'); holds.delete(userId); }
            const seat = seatIds.find((id) => state.get(id) === 'free');
            if (seat === undefined) return null;
            state.set(seat, 'held');
            holds.set(userId, { seat, heldAt: now });
            return seat;
          },
          confirm(userId, now) {
            const h = holds.get(userId);
            if (!h) return false;
            holds.delete(userId);
            if (!valid(h, now)) { state.set(h.seat, 'free'); return false; }
            state.set(h.seat, 'sold');
            return true;
          },
          expire(now) {
            const freed = [];
            for (const [userId, h] of holds) {
              if (!valid(h, now)) { state.set(h.seat, 'free'); holds.delete(userId); freed.push(h.seat); }
            }
            return seatIds.filter((id) => freed.includes(id));
          },
          available: () => [...state.values()].filter((s) => s === 'free').length,
        };
      }
    `,
    tests: [
      t('holds take the first free seats; repeat holds are idempotent', `${has('createHoldStore')}
        const store = mod.createHoldStore(['A1', 'A2', 'A3'], 5);
        assert.equal(store.hold('u1', 0), 'A1');
        assert.equal(store.hold('u2', 0), 'A2');
        assert.equal(store.hold('u1', 1), 'A1', 'same user, same seat');
        assert.equal(store.hold('u3', 1), 'A3');
        assert.equal(store.hold('u4', 1), null);
        assert.equal(store.available(), 0);`),
      t('confirm within the window sells; expiry returns seats', `${has('createHoldStore')}
        const store = mod.createHoldStore(['A1', 'A2', 'A3'], 5);
        store.hold('u1', 0); store.hold('u2', 1); store.hold('u3', 2);
        assert.equal(store.confirm('u1', 4), true);
        assert.deepStrictEqual(store.expire(6), ['A2']);
        assert.equal(store.available(), 1);
        assert.equal(store.confirm('u3', 7), false, 'expired at 7');
        assert.equal(store.available(), 2);
        assert.equal(store.hold('u4', 8), 'A2', 'first free seat in seat order');
        assert.equal(store.confirm('nobody', 8), false);`),
      t('sold seats never return', `${has('createHoldStore')}
        const store = mod.createHoldStore(['A1'], 2);
        store.hold('u1', 0);
        assert.equal(store.confirm('u1', 1), true);
        assert.deepStrictEqual(store.expire(100), []);
        assert.equal(store.hold('u2', 100), null);`),
    ],
    hints: ['Track each seat\'s state (free, held, sold) and each user\'s hold.', 'Validity is `now < heldAt + holdTicks`.', 'Expired holds must be released in every path that discovers them.'],
    explanation: 'Holds are how a flash sale stays correct and fair at the same time: a seat is reserved the instant a user is admitted, but payment problems or abandoned tabs cannot lock it forever. In a real system the hold is a row with `held_until` and the same conditional update, and a sweeper plus lazy checks release expired holds.',
    skills: ['consistency'],
    reviewOf: ref(M, 'flash-sale', 'simulate-drop'),
  }),
  parsonsEx({
    slug: 'parsons-conditional-hold',
    title: 'Take a seat atomically',
    prompt: 'Arrange the lines into `holdSeat(db, seatId, userId, until)`, which uses one conditional UPDATE and reports whether this user won the seat.',
    lines: [
      'function holdSeat(db, seatId, userId, until) {',
      '  const result = db.prepare(',
      "    \"UPDATE seats SET status = 'held', holder = ?, held_until = ? WHERE id = ? AND status = 'free'\"",
      '  ).run(userId, until, seatId);',
      '  return result.changes === 1;',
      '}',
    ],
    distractors: ["  const seat = db.prepare('SELECT status FROM seats WHERE id = ?').get(seatId);"],
    hints: ['The WHERE clause does the checking; the row count tells you who won.'],
    explanation: 'The condition `status = \'free\'` and the update happen in one statement, so two concurrent buyers cannot both change the row: one sees `changes === 1`, the other `0`. The distractor starts a read-then-write sequence, which reintroduces the race.',
    skills: ['consistency', 'sql-transactions'],
  }),
  writtenEx({
    slug: 'written-flash-sale-bots',
    title: 'Mock answer: fairness and bots',
    difficulty: 2,
    prompt: 'The interviewer asks: **"Scalpers run thousands of scripted accounts. How does your design keep the sale fair without hurting real fans?"** Write your spoken answer (6 to 10 sentences). Cover at least three mechanisms, where each one sits in the design, and one trade-off.',
    starter: 'Mechanisms:\n1.\n2.\n3.\n\nTrade-off:\n',
    solution:
      'First, nothing reaches the booking API without a waiting-room token, and the token is HMAC-signed with the user id and a short expiry, so a script cannot mint tokens or reuse one across accounts. Second, joining the queue requires a logged-in, verified account (phone verification for high-demand events), and we cap each account at 4 seats with the limit enforced in the same conditional update that takes the hold. Third, the queue service rate-limits joins per account, device fingerprint, and IP range, and queue positions are randomized for everyone who arrives before the opening time, so having a thousand scripts waiting at 9:59:59 buys no advantage. Fourth, the hold expires in 5 minutes and payment must use a card not seen on too many other accounts, which makes mass purchasing expensive. The trade-off is friction and false positives: phone verification and IP limits can block real fans on shared networks like a university, so I would apply the stricter checks only to events flagged as high demand and give blocked users a manual review path.',
    rubric: [
      { id: 'signed-token', label: 'Requires a signed, user-bound, short-lived admission token in front of the booking API.' },
      { id: 'account-limits', label: 'Enforces a per-account seat limit inside the atomic hold, not only in the UI.' },
      { id: 'queue-controls', label: 'Adds controls at the queue (rate limits, verified accounts, or randomized early positions).' },
      { id: 'placement', label: 'Says where each mechanism sits (queue, token check, booking write, payment).' },
      { id: 'tradeoff', label: 'Names a real trade-off (friction, false positives) and a mitigation.' },
    ],
    hints: ['Think about each layer: joining, admission, holding, paying.'],
    explanation: 'Good anti-abuse answers are layered and placed: each mechanism sits where it is cheapest to enforce, and the per-account limit lives in the same atomic write as the hold so it cannot be bypassed. Naming the false-positive cost shows judgment.',
    skills: ['system-design', 'rate-limiting'],
  }),
  codeEx({
    slug: 'simulate-drop',
    title: 'Challenge: simulate the drop',
    difficulty: 3,
    prompt:
      'Export `simulateDrop({ seats, admitPerTick, holdTicks, buyers })`. `buyers` is `[{ id, joinTick, confirmAfter }]` where `confirmAfter` is a number of ticks (at least 1) or `null` (never pays). Run ticks `t = 0, 1, 2, ...`; in each tick, in this order:\n\n' +
      '1. **Expire**: holds with `t >= heldAt + holdTicks` end; the seat returns to the pool and the buyer is added to `expired`.\n' +
      '2. **Confirm**: holders with `confirmAfter !== null` and `t === heldAt + confirmAfter` buy the seat (added to `sold`), in the order holds were made.\n' +
      '3. **Join**: buyers whose `joinTick === t` join the end of the queue, in input order.\n' +
      '4. **Admit**: up to `admitPerTick` buyers leave the front of the queue. Each takes a hold (`heldAt = t`) if a seat is free, otherwise is added to `soldOut`.\n\n' +
      'Stop after the first tick where every buyer has joined, the queue is empty, and no holds remain. Return `{ sold, soldOut, expired, lastTick }`.',
    starter: S('simulateDrop({ seats, admitPerTick, holdTicks, buyers })'),
    solution: code`
      export function simulateDrop({ seats, admitPerTick, holdTicks, buyers }) {
        let free = seats;
        let holds = []; // { buyer, heldAt }
        const queue = [];
        const sold = [], soldOut = [], expired = [];
        const lastJoin = Math.max(-1, ...buyers.map((b) => b.joinTick));
        for (let t = 0; ; t++) {
          holds = holds.filter((h) => {
            if (t >= h.heldAt + holdTicks) { free++; expired.push(h.buyer.id); return false; }
            return true;
          });
          holds = holds.filter((h) => {
            if (h.buyer.confirmAfter !== null && t === h.heldAt + h.buyer.confirmAfter) { sold.push(h.buyer.id); return false; }
            return true;
          });
          for (const b of buyers) if (b.joinTick === t) queue.push(b);
          for (const b of queue.splice(0, admitPerTick)) {
            if (free > 0) { free--; holds.push({ buyer: b, heldAt: t }); }
            else soldOut.push(b.id);
          }
          if (t >= lastJoin && !queue.length && !holds.length) return { sold, soldOut, expired, lastTick: t };
        }
      }
    `,
    tests: [
      t('expired holds give late buyers a chance', `${has('simulateDrop')}
        const buyers = [
          { id: 'a', joinTick: 0, confirmAfter: 1 },
          { id: 'b', joinTick: 0, confirmAfter: null },
          { id: 'c', joinTick: 0, confirmAfter: 2 },
          { id: 'd', joinTick: 1, confirmAfter: 1 },
          { id: 'e', joinTick: 1, confirmAfter: 1 },
          { id: 'f', joinTick: 3, confirmAfter: 1 },
        ];
        assert.deepStrictEqual(mod.simulateDrop({ seats: 2, admitPerTick: 2, holdTicks: 3, buyers }), {
          sold: ['a', 'f'], soldOut: ['c', 'd', 'e'], expired: ['b'], lastTick: 4 });`),
      t('slow payers lose their seats', `${has('simulateDrop')}
        const buyers = [{ id: 'a', joinTick: 0, confirmAfter: 5 }, { id: 'b', joinTick: 2, confirmAfter: 1 }];
        assert.deepStrictEqual(mod.simulateDrop({ seats: 1, admitPerTick: 1, holdTicks: 3, buyers }), {
          sold: [], soldOut: ['b'], expired: ['a'], lastTick: 3 });`),
      t('a queue drains at the admit rate', `${has('simulateDrop')}
        const buyers = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, joinTick: 0, confirmAfter: 1 }));
        assert.deepStrictEqual(mod.simulateDrop({ seats: 10, admitPerTick: 2, holdTicks: 5, buyers }), {
          sold: ['a', 'b', 'c', 'd', 'e'], soldOut: [], expired: [], lastTick: 3 });`),
    ],
    hints: ['Keep holds as `{ buyer, heldAt }` and process expiry before confirmation.', 'Admission happens last in a tick, so the earliest a buyer can confirm is the next tick.', 'Stop only when every buyer has joined, the queue is empty, and no holds remain.'],
    explanation: 'Running the mechanism makes the trade-offs visible. In the first test, b never pays, so its seat comes back at tick 3. By then c, d, and e were already turned away as sold out, and f, who arrived later, gets the seat. Whether to re-admit sold-out users when holds expire is a real product decision, and short hold windows (or a "seats may free up" waitlist) are how real systems soften it.',
    skills: ['consistency', 'system-design'],
  }),
]);

// ---------- Lesson 3: crawler and metrics ----------

const crawlerMetrics = lesson('crawler-metrics', 'Prompts: a web crawler and a metrics system', `
## Two prompts with a common shape

Both prompts are **high-volume pipelines**: a crawler turns a frontier of URLs into stored pages; a metrics system turns a firehose of data points into queryable time series. In both, the interview is about volume, deduplication, and keeping one hot key from ruining everything.

### Web crawler in outline

- **Requirements.** Crawl 1B pages a month, be polite (at most one request per host every few seconds), avoid re-fetching duplicates, respect robots.txt. Out of scope: ranking, rendering JavaScript.
- **Estimates.** 1B / (30 x 86,400 s) is about **386 pages per second**. At 100 KB per page that is about 100 TB a month of raw HTML.
- **Design.** A **URL frontier** (queues per host, so politeness is a scheduling problem), fetchers, a parser that extracts links, a **seen-URL set** (normalized URLs; a Bloom filter at scale), a content fingerprint to skip mirror pages, and blob storage for pages.

### Metrics system in outline

- **Requirements.** Ingest metrics from 50k hosts every 10 s, dashboards over the last hour (fine-grained) and last year (coarse), alerts within a minute.
- **Estimates.** The number that matters is **cardinality**: the number of distinct time series is the product of label values. 50k hosts x 200 metrics = 10M series; at one point per 10 s that is 1M points per second.
- **Design.** Ingest into a log, aggregate into fixed **time buckets** (10 s raw, then 1 min and 1 h rollups), keep raw data a few days and rollups much longer, and compute percentiles from **histograms**, because you cannot average percentiles.

### Worked example: URL normalization

\`\`\`js
function normalizeUrl(u) {
  const url = new URL(u);         // lowercases scheme and host, drops :80 and :443
  url.hash = '';                  // fragments never reach the server
  url.searchParams.sort();        // ?b=2&a=1 and ?a=1&b=2 are the same page
  if (url.pathname.length > 1 && url.pathname.endsWith('/')) url.pathname = url.pathname.slice(0, -1);
  return url.href;
}
normalizeUrl('HTTP://Example.com:80/news/?b=2&a=1#top');  // 'http://example.com/news?a=1&b=2'
\`\`\`

Without normalization, one page looks like many, and the crawler wastes its budget fetching the same content under different spellings.

### Common mistakes

- A single global FIFO frontier, which hammers one host with hundreds of requests in a row.
- Ignoring label cardinality: adding a \`user_id\` label turns 10M series into billions.
- Averaging p99 values across hosts. Merge histograms, then compute the percentile.
- Keeping raw 10-second data forever instead of downsampling.
`, [
  quiz({
    slug: 'quiz-crawler-politeness',
    prompt: 'Why does a crawler\'s frontier usually keep one queue per host instead of one global queue?',
    options: [
      'So it can enforce a minimum delay per host while still fetching from many hosts in parallel',
      'Because URLs cannot be stored in a single queue',
      'To sort pages alphabetically',
      'Because robots.txt requires it',
    ],
    answer: 0,
    hints: ['A page links mostly to its own site.'],
    explanation: 'Links are clustered by site, so a global FIFO would fire long runs of requests at one host. Per-host queues turn politeness into scheduling: pick the next host whose delay has passed.',
  }),
  stepsEx({
    slug: 'worked-metrics-answer',
    title: 'A complete metrics-system answer',
    prompt: '50k hosts each report 200 metrics every 10 s. Dashboards show the last hour at 10 s resolution and the last year at 1 hour resolution. Predict each step.',
    steps: [
      { text: '**Cardinality first.** Series = 50,000 hosts x 200 metrics = 10M. Points per second = 10M / 10 = **1M points per second**.',
        question: 'At 16 bytes per point, how much raw data per day?', options: ['About 1.4 TB', 'About 14 GB', 'About 140 TB'], answer: 0 },
      { text: '1M points/s x 86,400 s x 16 bytes = **1.38 TB per day** of raw points. A year of raw data would be about 500 TB.',
        question: 'How do you avoid storing a year of raw 10-second data?', options: ['Roll up into 1-minute and 1-hour buckets and expire raw data after a few days', 'Compress it with gzip', 'Sample one host in ten and multiply its numbers by ten to estimate the whole fleet'], answer: 0 },
      { text: 'Rollups keep count, sum, min, max (and a histogram) per bucket. 1-hour rollups are 360x fewer points than raw, so a year of them is about 1.4 TB. Raw data lives 3 days for debugging.',
        question: 'A dashboard needs p99 latency across all hosts. How is it computed?', options: ['Merge the per-host histograms for the window, then read the 99th percentile', 'Average each host\'s p99', 'Take the maximum host p99, since the slowest host is what the worst users actually see'], answer: 0 },
      { text: 'Histograms (counts per latency bucket) can be added, so merging is exact up to bucket width, while averaging percentiles is mathematically wrong. **Wrap-up**: ingest via a partitioned log keyed by series id (hash) to spread load; alerting reads the 1-minute rollup stream; the biggest risk is a cardinality explosion from a bad label, so ingestion enforces a per-metric series limit.' },
    ],
    hints: ['Cardinality, volume, retention tiers, then percentiles.'],
    explanation: 'The metrics answer is driven by one multiplication (series count) and one insight (percentiles need histograms). Rollups and retention tiers turn hundreds of terabytes into a few, and the series limit protects the system from its own users.',
    skills: ['observability', 'capacity-estimation'],
  }),
  fnEx({
    slug: 'normalize-url',
    title: 'Normalize a URL',
    prompt: 'Export `normalizeUrl(u)`. Parse with `new URL(u)` (which lowercases the scheme and host and drops default ports), remove the fragment, sort the query parameters with `searchParams.sort()`, and remove one trailing `/` from the path unless the path is just `/`. Return `href`.',
    fn: 'normalizeUrl',
    cases: ['HTTP://Example.com:80/news/?b=2&a=1#top', 'https://example.com', 'https://Example.com:8443/a/b/', 'https://example.com/?z=1&z=0&a=', 'https://example.com/path#section'].map((u) => ({ args: [u], expect: normalizeRef(u) })),
    starter: S('normalizeUrl(u)'),
    solution: code`
      export function normalizeUrl(u) {
        const url = new URL(u);
        url.hash = '';
        url.searchParams.sort();
        if (url.pathname.length > 1 && url.pathname.endsWith('/')) url.pathname = url.pathname.slice(0, -1);
        return url.href;
      }
    `,
    hints: ['Let the URL class do the case and port handling.', '`searchParams.sort()` is stable, so repeated keys keep their relative order.'],
    explanation: 'Normalization is the cheapest dedupe in the crawler. Non-default ports like 8443 are kept because they can serve different content; default ports and fragments are dropped because they never change what the server returns.',
  }),
  codeEx({
    slug: 'polite-frontier',
    title: 'A polite URL frontier',
    prompt:
      'Export `createFrontier(delayMs)` returning `{ add(url), next(now), size() }`.\n\n' +
      '- `add` normalizes the URL (as in `normalizeUrl`) and queues it unless it was **ever** added before; return `true` if queued, `false` if it was a duplicate.\n' +
      '- `next(now)` returns the earliest-queued URL whose host was never fetched or was last fetched at least `delayMs` ago (`now - last >= delayMs`), records `now` as that host\'s fetch time, and removes it from the queue. Return `null` if no URL is ready.\n' +
      '- `size` is the number of queued URLs.',
    starter: S('createFrontier(delayMs)'),
    solution: code`
      function normalizeUrl(u) {
        const url = new URL(u);
        url.hash = '';
        url.searchParams.sort();
        if (url.pathname.length > 1 && url.pathname.endsWith('/')) url.pathname = url.pathname.slice(0, -1);
        return url.href;
      }

      export function createFrontier(delayMs) {
        const seen = new Set();
        const queue = [];
        const lastFetch = new Map();
        return {
          add(url) {
            const n = normalizeUrl(url);
            if (seen.has(n)) return false;
            seen.add(n);
            queue.push(n);
            return true;
          },
          next(now) {
            const i = queue.findIndex((u) => {
              const last = lastFetch.get(new URL(u).host);
              return last === undefined || now - last >= delayMs;
            });
            if (i < 0) return null;
            const [u] = queue.splice(i, 1);
            lastFetch.set(new URL(u).host, now);
            return u;
          },
          size: () => queue.length,
        };
      }
    `,
    tests: [
      t('dedupes normalized URLs', `${has('createFrontier')}
        const f = mod.createFrontier(1000);
        assert.equal(f.add('https://a.com/x/'), true);
        assert.equal(f.add('HTTPS://A.com/x#frag'), false);
        assert.equal(f.add('https://a.com/y'), true);
        assert.equal(f.size(), 2);`),
      t('enforces per-host delay but keeps other hosts moving', `${has('createFrontier')}
        const f = mod.createFrontier(1000);
        f.add('https://a.com/1'); f.add('https://a.com/2'); f.add('https://b.com/1'); f.add('https://a.com/3');
        assert.equal(f.next(0), 'https://a.com/1');
        assert.equal(f.next(10), 'https://b.com/1', 'a.com is cooling down');
        assert.equal(f.next(20), null);
        assert.equal(f.next(1000), 'https://a.com/2');
        assert.equal(f.next(1500), null);
        assert.equal(f.next(2000), 'https://a.com/3');
        assert.equal(f.size(), 0);`),
      t('fetched URLs stay seen', `${has('createFrontier')}
        const f = mod.createFrontier(0);
        f.add('https://a.com/');
        f.next(0);
        assert.equal(f.add('https://a.com'), false, 'already crawled');`),
    ],
    hints: ['Keep a Set of every URL ever added, separate from the queue.', 'Find the first queued URL whose host is ready, not just the head.'],
    explanation: 'This frontier does politeness by skipping hosts that are cooling down, so a slow host never blocks the rest. Real crawlers keep one queue per host and a heap of "host ready at" times for speed, but the contract is the same: never fetch one host faster than the delay, never fetch a URL twice.',
    skills: ['rate-limiting'],
    reviewOf: ref(M, 'crawler-metrics', 'crawl-order'),
  }),
  fnEx({
    slug: 'crawl-estimate',
    title: 'Crawler throughput and storage',
    prompt: 'Export `crawlEstimate(pages, days, avgBytes)` returning `{ pagesPerSec, tb }`: `pagesPerSec = Math.ceil(pages / (days * 86400))` and `tb` is `pages * avgBytes / 1e12` rounded to one decimal.',
    fn: 'crawlEstimate',
    cases: [[1_000_000_000, 30, 100_000], [15_000_000_000, 7, 60_000], [1_000_000, 1, 2_000_000]].map((args) => ({ args, expect: crawlEstRef(...args) })),
    starter: S('crawlEstimate(pages, days, avgBytes)'),
    solution: code`
      export function crawlEstimate(pages, days, avgBytes) {
        return { pagesPerSec: Math.ceil(pages / (days * 86400)), tb: Math.round(((pages * avgBytes) / 1e12) * 10) / 10 };
      }
    `,
    hints: ['Seconds in the window = days x 86,400.'],
    explanation: '386 pages per second sounds small, but with a 2-second politeness delay per host it means fetching from at least 772 hosts at any moment, which is why the frontier is the interesting component. 100 TB a month says "compressed blob storage".',
    skills: ['capacity-estimation'],
  }),
  fnEx({
    slug: 'dedupe-pages',
    title: 'Skip duplicate content',
    prompt: 'Export `dedupePages(pages)`. Each page is `{ url, body }`. A fingerprint is the body lowercased with runs of whitespace collapsed to one space and trimmed. Keep the first URL for each fingerprint. Return `{ unique, duplicates }`: `unique` lists kept URLs in order, and `duplicates` maps each skipped URL to the URL it duplicates.',
    fn: 'dedupePages',
    cases: [
      [[{ url: 'https://a.com/p', body: '<h1>Hello</h1>  World' }, { url: 'https://mirror.com/p', body: '<H1>hello</h1>\n world ' }, { url: 'https://a.com/q', body: 'Other' }, { url: 'https://b.com/p', body: '<h1>Hello</h1> World' }]],
      [[{ url: 'x', body: 'a' }]],
      [[{"url":"u1","body":"Hello   World"},{"url":"u2","body":"  hello\n\tworld "},{"url":"u3","body":"Hello World!"},{"url":"u4","body":"HELLO WORLD"}]],
    ].map((args) => ({ args, expect: dedupeRef(...args) })),
    starter: S('dedupePages(pages)'),
    solution: code`
      export function dedupePages(pages) {
        const firstBy = new Map();
        const unique = [];
        const duplicates = {};
        for (const { url, body } of pages) {
          const f = body.toLowerCase().replace(/\\s+/g, ' ').trim();
          if (firstBy.has(f)) duplicates[url] = firstBy.get(f);
          else { firstBy.set(f, url); unique.push(url); }
        }
        return { unique, duplicates };
      }
    `,
    hints: ['`/\\s+/g` matches runs of whitespace, including newlines.', "Fingerprint with `body.toLowerCase().replace(/\\s+/g, ' ').trim()` and keep a Map from fingerprint to the first URL that had it."],
    explanation: 'Mirrors and session-id variants produce the same content under different URLs. Real crawlers store a hash of the fingerprint (and use similarity hashes for near-duplicates), but the idea is the same: decide "seen" by content as well as by URL.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'rollup',
    title: 'Roll up points into buckets',
    prompt: 'Export `rollup(points, bucketSec)`. Each point is `{ t, v }` with `t` in seconds. A point belongs to bucket `Math.floor(t / bucketSec) * bucketSec`. Return one `{ t, count, sum, min, max }` per non-empty bucket, sorted by `t`.',
    fn: 'rollup',
    cases: [
      [[{ t: 0, v: 5 }, { t: 9, v: 7 }, { t: 61, v: 1 }, { t: 59, v: 3 }, { t: 125, v: 10 }], 60],
      [[{ t: 30, v: 2 }, { t: 10, v: 4 }, { t: 20, v: 6 }], 10],
      [[], 60],
    ].map((args) => ({ args, expect: rollupRef(...args) })),
    starter: S('rollup(points, bucketSec)'),
    solution: code`
      export function rollup(points, bucketSec) {
        const buckets = new Map();
        for (const { t, v } of points) {
          const start = Math.floor(t / bucketSec) * bucketSec;
          const b = buckets.get(start) ?? { t: start, count: 0, sum: 0, min: Infinity, max: -Infinity };
          b.count++;
          b.sum += v;
          b.min = Math.min(b.min, v);
          b.max = Math.max(b.max, v);
          buckets.set(start, b);
        }
        return [...buckets.values()].sort((a, b) => a.t - b.t);
      }
    `,
    hints: ['Group by bucket start in a Map, then sort the values.', "For each point update the bucket's `count`, `sum`, `min` and `max` (create it on first sight), then sort the Map's values by `t`."],
    explanation: 'Count, sum, min, and max are all **mergeable**: two 1-minute buckets combine into a 2-minute bucket exactly, and the average is just sum over count. That property is what makes multi-level rollups cheap.',
    skills: ['observability', 'data-transformation'],
  }),
  fnEx({
    slug: 'histogram-percentile',
    title: 'Percentile from a histogram',
    prompt: 'Export `histogramPercentile(buckets, p)`. `buckets` is `[{ le, count }]` sorted by `le` (upper bound in ms; counts are per bucket, not cumulative). Let `rank = Math.ceil(p / 100 * total)`. Walk the buckets accumulating counts and return the `le` of the first bucket where the running total reaches `rank`. Return `null` if the total is 0.',
    fn: 'histogramPercentile',
    cases: [
      [[{ le: 50, count: 900 }, { le: 100, count: 80 }, { le: 250, count: 15 }, { le: 1000, count: 5 }], 99],
      [[{ le: 50, count: 900 }, { le: 100, count: 80 }, { le: 250, count: 15 }, { le: 1000, count: 5 }], 50],
      [[{ le: 50, count: 900 }, { le: 100, count: 80 }, { le: 250, count: 15 }, { le: 1000, count: 5 }], 99.9],
      [[{ le: 10, count: 0 }], 99],
    ].map((args) => ({ args, expect: pctHistRef(...args) })),
    starter: S('histogramPercentile(buckets, p)'),
    solution: code`
      export function histogramPercentile(buckets, p) {
        const total = buckets.reduce((s, b) => s + b.count, 0);
        if (!total) return null;
        const rank = Math.ceil((p / 100) * total);
        let running = 0;
        for (const b of buckets) {
          running += b.count;
          if (running >= rank) return b.le;
        }
        return null;
      }
    `,
    hints: ['p99 of 1,000 samples is the 990th smallest.'],
    explanation: 'The answer is an upper bound (p99 is at most 250 ms), with precision set by the bucket edges. Because bucket counts add up across hosts and time, a fleet-wide p99 is exact to the bucket, unlike averaging per-host percentiles.',
    skills: ['observability'],
  }),
  fnEx({
    slug: 'series-cardinality',
    title: 'Cardinality and volume',
    prompt: 'Export `seriesCardinality(labels, intervalSec, bytesPerPoint)`. `labels` maps each label name to its number of distinct values; the series count is their product. Return `{ series, pointsPerDay, gbPerDay }` where `pointsPerDay = series * 86400 / intervalSec` and `gbPerDay` is `pointsPerDay * bytesPerPoint / 1e9` rounded to one decimal.',
    fn: 'seriesCardinality',
    cases: [
      [{ host: 50_000, metric: 200 }, 10, 16],
      [{ host: 50_000, metric: 200, status: 5 }, 10, 16],
      [{ endpoint: 40, status: 6, region: 4 }, 60, 16],
    ].map((args) => ({ args, expect: cardRef(...args) })),
    starter: S('seriesCardinality(labels, intervalSec, bytesPerPoint)'),
    solution: code`
      export function seriesCardinality(labels, intervalSec, bytesPerPoint) {
        const series = Object.values(labels).reduce((p, n) => p * n, 1);
        const pointsPerDay = (series * 86400) / intervalSec;
        return { series, pointsPerDay, gbPerDay: Math.round(((pointsPerDay * bytesPerPoint) / 1e9) * 10) / 10 };
      }
    `,
    hints: ['Every combination of label values is its own series.'],
    explanation: 'Adding a 5-value `status` label multiplies everything by 5, from 1.4 TB to 6.9 TB a day. That is why metrics systems cap labels per metric, and why "add a user_id label" is the classic way to take one down.',
    skills: ['observability', 'capacity-estimation'],
  }),
  spotEx({
    slug: 'spot-rollup-round',
    title: 'Points in the wrong minute',
    prompt: 'A point at `t = 59` shows up in the 1-minute bucket starting at 60 instead of 0, so dashboards show spikes a minute late. Click the buggy line.',
    code: code`
      function bucketStart(t, bucketSec) {
        return Math.round(t / bucketSec) * bucketSec;
      }
      function rollup(points, bucketSec) {
        const out = new Map();
        for (const p of points) {
          const k = bucketStart(p.t, bucketSec);
          out.set(k, (out.get(k) ?? 0) + p.v);
        }
        return out;
      }`,
    bugLines: [2],
    hints: ['59 / 60 = 0.98. What does each rounding function do with it?'],
    explanation: 'Line 2 rounds to the nearest bucket, so any point in the second half of a minute lands in the next one. Bucket starts need `Math.floor`. The symptom appears in the rollup, but the cause is the helper on line 2.',
    skills: ['debugging', 'observability'],
  }),
  matchEx({
    slug: 'match-pipeline-parts',
    title: 'Pipeline parts',
    prompt: 'Match each component with the problem it solves.',
    pairs: [
      ['Per-host frontier queues', 'Politeness without stalling other sites'],
      ['Seen-URL set or Bloom filter', 'Never fetching the same URL twice'],
      ['Content fingerprint', 'Skipping mirrors that serve identical pages'],
      ['Rollup buckets', 'Year-long dashboards without raw-data volume'],
      ['Mergeable histograms', 'Fleet-wide percentiles that are not averages'],
      ['Per-metric series limit', 'Surviving a label cardinality explosion'],
    ],
    hints: ['Crawler parts first, then metrics parts.'],
    explanation: 'Each component is a targeted answer to a specific failure of the naive design. Naming the failure alongside the component is how you show you know why it exists.',
  }),
  codeEx({
    slug: 'crawl-order',
    title: 'Challenge: simulate a crawl',
    difficulty: 3,
    prompt:
      'Export `crawlOrder(web, seeds, { maxDepth, maxPages, disallow })`. `web` maps URLs to arrays of linked URLs (links may be unnormalized; a page missing from `web` has no links). Crawl breadth-first:\n\n' +
      '- Normalize every URL (as in `normalizeUrl`). A URL is queued at most once, ever (seeds at depth 0, in order).\n' +
      '- When a URL is dequeued: if its normalized `href` starts with any prefix in `disallow`, add it to `blocked` and do not fetch it. Otherwise add it to `fetched`; stop the whole crawl as soon as `fetched` has `maxPages` entries.\n' +
      '- After fetching a page at depth `d < maxDepth`, queue its links (looked up by trying the normalized URL first, then the original spelling in `web`) at depth `d + 1`.\n\n' +
      'Return `{ fetched, blocked }`.',
    starter: S('crawlOrder(web, seeds, { maxDepth, maxPages, disallow })'),
    solution: code`
      function normalizeUrl(u) {
        const url = new URL(u);
        url.hash = '';
        url.searchParams.sort();
        if (url.pathname.length > 1 && url.pathname.endsWith('/')) url.pathname = url.pathname.slice(0, -1);
        return url.href;
      }

      export function crawlOrder(web, seeds, { maxDepth, maxPages, disallow }) {
        const lookup = new Map();
        for (const [raw, links] of Object.entries(web)) {
          lookup.set(raw, links);
          if (!lookup.has(normalizeUrl(raw))) lookup.set(normalizeUrl(raw), links);
        }
        const seen = new Set();
        const queue = [];
        const enqueue = (u, depth) => {
          const n = normalizeUrl(u);
          if (seen.has(n)) return;
          seen.add(n);
          queue.push({ url: n, depth });
        };
        for (const s of seeds) enqueue(s, 0);
        const fetched = [], blocked = [];
        while (queue.length) {
          const { url, depth } = queue.shift();
          if (disallow.some((p) => url.startsWith(p))) { blocked.push(url); continue; }
          fetched.push(url);
          if (fetched.length >= maxPages) break;
          if (depth < maxDepth) for (const link of lookup.get(url) ?? []) enqueue(link, depth + 1);
        }
        return { fetched, blocked };
      }
    `,
    tests: [
      t('breadth-first with dedupe, depth, and robots rules', `${has('crawlOrder')}
        const web = {
          'https://a.com/': ['https://a.com/news/', 'https://a.com/private/x', 'https://b.com/'],
          'https://a.com/news': ['https://a.com/', 'https://a.com/news/1#c', 'https://c.com/deep'],
          'https://b.com/': ['https://B.com/about'],
          'https://a.com/news/1': ['https://a.com/never'],
        };
        assert.deepStrictEqual(mod.crawlOrder(web, ['https://a.com'], { maxDepth: 2, maxPages: 100, disallow: ['https://a.com/private'] }), {
          fetched: ['https://a.com/', 'https://a.com/news', 'https://b.com/', 'https://a.com/news/1', 'https://c.com/deep', 'https://b.com/about'],
          blocked: ['https://a.com/private/x'] });`),
      t('stops at maxPages', `${has('crawlOrder')}
        const web = { 'https://a.com/': ['https://a.com/1', 'https://a.com/2', 'https://a.com/3'] };
        assert.deepStrictEqual(mod.crawlOrder(web, ['https://a.com/'], { maxDepth: 5, maxPages: 2, disallow: [] }), {
          fetched: ['https://a.com/', 'https://a.com/1'], blocked: [] });`),
      t('depth 0 fetches only the seeds', `${has('crawlOrder')}
        const web = { 'https://a.com/': ['https://a.com/1'], 'https://b.com/': ['https://b.com/1'] };
        assert.deepStrictEqual(mod.crawlOrder(web, ['https://a.com/', 'https://b.com', 'https://a.com/#top'], { maxDepth: 0, maxPages: 10, disallow: [] }), {
          fetched: ['https://a.com/', 'https://b.com/'], blocked: [] });`),
    ],
    hints: ['Normalize at enqueue time and mark URLs seen right away, so a URL is never queued twice.', 'Check `disallow` when dequeuing, before counting the page as fetched.', 'Links of a page at the depth limit are not followed.'],
    explanation: 'This is the crawler\'s core loop: a frontier, a seen set, a robots check, and limits. Marking URLs as seen when they are queued (not when fetched) is what keeps the frontier from filling with duplicates on a densely linked site. Swap the FIFO for per-host queues and you have the polite frontier from earlier.',
    skills: ['problem-solving'],
  }),
]);

// ---------- Lesson 4: notifications and presence ----------

const fanoutPresence = lesson('fanout-presence', 'Prompts: notification fan-out and live presence', `
## Two fan-out prompts

**"Design a notification system"** (push, email, in-app) and **"Design presence and live cursors for a collaborative document"** are both fan-out problems: one event, many recipients, under latency and cost limits. Course 30 covered chat delivery and offline queues; here the focus is on the decisions that make these two prompts distinct.

### Notification system in outline

- **Requirements.** Services emit events ("someone commented"); users get them on their preferred channels; respect mute settings and quiet hours; never spam (dedupe, per-user caps); high-priority alerts go first. Out of scope: building the push providers.
- **Estimates.** Fan-out dominates: 3 events per second from accounts with a million followers, 10% opted in, is 300k deliveries per second.
- **Design.** Event -> **fan-out workers** (expand recipients in chunks) -> **preference filter** (channels, mutes, quiet hours) -> **dedupe and rate limit** per user -> per-channel **queues** -> batched sends to providers. Collapse bursts into digests ("Ana and 12 others liked your photo").

### Presence and live cursors in outline

- **Requirements.** Show who is in a document within a couple of seconds; show collaborators' cursors smoothly; tolerate dropped connections.
- **Design.** Clients hold a WebSocket to a presence server that owns the document (route by document id). Presence is a **heartbeat with a TTL**: a user is online while their last heartbeat is recent, so crashed clients disappear on their own. Cursor updates are **throttled** (for example 10 per second per user) and broadcast only to the document's other editors; they are ephemeral and never stored.
- **Estimates.** Broadcast cost is quadratic in editors per document: each of n editors sends to n - 1 others.

### Worked example: quiet hours that wrap midnight

\`\`\`js
function inQuietHours(hour, start, end) {
  if (start === end) return false;                         // no quiet window
  if (start < end) return hour >= start && hour < end;     // e.g. 13 to 15
  return hour >= start || hour < end;                      // e.g. 22 to 7 wraps midnight
}
inQuietHours(23, 22, 7);  // true
inQuietHours(6, 22, 7);   // true
inQuietHours(12, 22, 7);  // false
\`\`\`

The wrapping case needs \`||\`: 23:00 is after the start, 06:00 is before the end, and no single hour satisfies both. This one line is a classic bug in notification systems.

### Common mistakes

- Expanding a million recipients inside one request instead of chunked background workers.
- No dedupe, so a retried event sends the same push twice.
- Storing every cursor movement in a database.
- Presence based on explicit "leave" messages only, so crashed tabs stay online forever.
`, [
  flashcard({
    slug: 'card-presence-ttl',
    front: 'Why is presence usually modeled as heartbeats with a TTL instead of join and leave events?',
    back: 'Clients crash, lose network, or close laptops without sending "leave". With a TTL, a user stays online only while heartbeats keep arriving, so stale users disappear on their own.',
    explanation: 'Explicit leave messages are a nice optimization on top, never the source of truth.',
  }),
  stepsEx({
    slug: 'worked-notification-answer',
    title: 'A complete notification-system answer',
    prompt: 'A creator with 2M followers posts. 25% of followers enabled push, some are in quiet hours, and the post event may be delivered to your system twice. Walk through the answer.',
    steps: [
      { text: '**Fan-out.** The post event lands on a queue. A fan-out worker pages through the follower list in chunks of 10,000 and emits one job per chunk, so no single task holds 2M ids.',
        question: 'Roughly how many push deliveries does this post create before filtering for quiet hours?', options: ['About 500,000', 'About 2,000,000', 'About 25,000'], answer: 0 },
      { text: '2M x 25% = **500k** push candidates. Each chunk job applies preferences: muted the creator? quiet hours in the user\'s local time? Users in quiet hours get the item in their in-app inbox only.',
        question: 'The post event arrives twice because of an upstream retry. How do you avoid double pushes?', options: ['Dedupe on (userId, eventId) before sending', 'Ask the upstream service not to retry', 'Send twice; users will not mind'], answer: 0 },
      { text: 'A dedupe key `(userId, "post:" + postId)` is recorded with a TTL; the second delivery finds it and is dropped. A per-user cap (say 20 pushes an hour) stops runaway loops from any producer.',
        question: 'How are 500k pushes sent to the push provider efficiently?', options: ['Grouped into batches per provider and sent from per-channel queues at a controlled rate', 'One HTTP request per push from the fan-out worker, opened fresh for every follower in the list', 'All at once in a single request'], answer: 0 },
      { text: 'Per-channel queues feed sender workers that batch (for example 500 tokens per request) and respect provider rate limits, retrying with backoff. **Priority**: a security alert goes to a high-priority queue that skips the line. **Wrap-up**: invalid device tokens returned by the provider are deleted; metrics track delivery latency per channel and the share of notifications dropped by caps.' },
    ],
    hints: ['Fan out in chunks, filter, dedupe, cap, batch.'],
    explanation: 'The pipeline turns one event into hundreds of thousands of deliveries without any step holding the whole list, and each stage removes work (preferences, dedupe, caps) before the expensive provider calls. That ordering is the core of the answer.',
    skills: ['system-design', 'idempotency'],
  }),
  fnEx({
    slug: 'in-quiet-hours',
    title: 'Quiet hours that wrap midnight',
    prompt: 'Export `inQuietHours(hour, start, end)` for whole hours 0-23. The window starts at `start` (inclusive) and ends at `end` (exclusive). When `start > end` the window wraps past midnight. When `start === end` there is no quiet window.',
    fn: 'inQuietHours',
    cases: [[23, 22, 7], [6, 22, 7], [7, 22, 7], [12, 22, 7], [14, 13, 15], [15, 13, 15], [3, 0, 0]].map((args) => ({ args, expect: quietRef(...args) })),
    starter: S('inQuietHours(hour, start, end)'),
    solution: code`
      export function inQuietHours(hour, start, end) {
        if (start === end) return false;
        if (start < end) return hour >= start && hour < end;
        return hour >= start || hour < end;
      }
    `,
    hints: ['Handle the wrapping case separately: it needs `||`.', "Without wrapping the test is `start <= hour && hour < end`; when `start > end` it is `hour >= start || hour < end`; when they are equal, return `false`."],
    explanation: 'A wrapping window is the union of two ranges (from start to midnight, and from midnight to end), which is why it needs `||`. The exclusive end means a 22-to-7 window lets notifications through again at 07:00.',
  }),
  fnEx({
    slug: 'fanout-plan',
    title: 'Plan channels for one event',
    prompt:
      'Export `fanoutPlan(event, users)`. `event` is `{ type, urgent }`; each user is `{ id, channels, muted, quietStart, quietEnd, localHour }`.\n\n' +
      '- If `muted` includes `event.type`, the user is skipped.\n' +
      "- Otherwise they get **push** if `channels` includes `'push'` and (the event is urgent or they are not in quiet hours, using the same rule as `inQuietHours`), and **email** if `channels` includes `'email'`.\n" +
      '- A user who gets neither is skipped.\n\n' +
      'Return `{ push, email, skipped }`, each a list of ids in input order.',
    fn: 'fanoutPlan',
    cases: [
      [{ type: 'comment', urgent: false }, [
        { id: 'u1', channels: ['push', 'email'], muted: [], quietStart: 22, quietEnd: 7, localHour: 23 },
        { id: 'u2', channels: ['push'], muted: [], quietStart: 22, quietEnd: 7, localHour: 12 },
        { id: 'u3', channels: ['push'], muted: ['comment'], quietStart: 0, quietEnd: 0, localHour: 12 },
        { id: 'u4', channels: ['push'], muted: [], quietStart: 22, quietEnd: 7, localHour: 2 },
        { id: 'u5', channels: [], muted: [], quietStart: 0, quietEnd: 0, localHour: 9 },
      ]],
      [{ type: 'security', urgent: true }, [
        { id: 'u1', channels: ['push', 'email'], muted: [], quietStart: 22, quietEnd: 7, localHour: 23 },
        { id: 'u4', channels: ['push'], muted: ['comment'], quietStart: 22, quietEnd: 7, localHour: 2 },
      ]],
      [{"type":"mention","urgent":true},[{"id":"a","channels":["push"],"muted":["mention"],"quietStart":0,"quietEnd":0,"localHour":3},{"id":"b","channels":["push","email"],"muted":[],"quietStart":22,"quietEnd":7,"localHour":23},{"id":"c","channels":["email"],"muted":["comment"],"quietStart":9,"quietEnd":17,"localHour":10},{"id":"d","channels":["push"],"muted":[],"quietStart":9,"quietEnd":9,"localHour":9}]],
    ].map((args) => ({ args, expect: fanoutPlanRef(...args) })),
    starter: S('fanoutPlan(event, users)'),
    solution: code`
      function inQuietHours(hour, start, end) {
        if (start === end) return false;
        return start < end ? hour >= start && hour < end : hour >= start || hour < end;
      }

      export function fanoutPlan(event, users) {
        const push = [], email = [], skipped = [];
        for (const u of users) {
          if (u.muted.includes(event.type)) { skipped.push(u.id); continue; }
          const p = u.channels.includes('push') && (event.urgent || !inQuietHours(u.localHour, u.quietStart, u.quietEnd));
          const e = u.channels.includes('email');
          if (p) push.push(u.id);
          if (e) email.push(u.id);
          if (!p && !e) skipped.push(u.id);
        }
        return { push, email, skipped };
      }
    `,
    hints: ['Check mutes first; they override everything.', 'Urgent events bypass quiet hours, not mutes.'],
    explanation: 'The preference filter runs inside each fan-out chunk, before anything expensive happens. Ordering matters: mutes are absolute, quiet hours only delay or reroute, and urgency (security alerts) can break through quiet hours but should still respect an explicit mute of that type.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'notifier',
    title: 'Dedupe and per-user caps',
    prompt:
      "Export `createNotifier({ perUserPerHour })` returning `{ send(userId, dedupeKey, now) }` (`now` in ms). Look only at this user's sends in the last hour (`now - sentAt < 3_600_000`):\n\n" +
      "- If one of them has the same `dedupeKey`, return `'duplicate'`.\n" +
      "- Else if there are already `perUserPerHour` of them, return `'rate-limited'`.\n" +
      "- Else record the send and return `'sent'`.\n\n" +
      'Duplicates and rate-limited attempts are not recorded.',
    starter: S('createNotifier({ perUserPerHour })'),
    solution: code`
      export function createNotifier({ perUserPerHour }) {
        const HOUR = 3600000;
        const log = new Map(); // userId -> [{ key, at }]
        return {
          send(userId, dedupeKey, now) {
            const recent = (log.get(userId) ?? []).filter((s) => now - s.at < HOUR);
            log.set(userId, recent);
            if (recent.some((s) => s.key === dedupeKey)) return 'duplicate';
            if (recent.length >= perUserPerHour) return 'rate-limited';
            recent.push({ key: dedupeKey, at: now });
            return 'sent';
          },
        };
      }
    `,
    tests: [
      t('dedupes within the hour', `${has('createNotifier')}
        const n = mod.createNotifier({ perUserPerHour: 10 });
        assert.equal(n.send('u1', 'post:9', 0), 'sent');
        assert.equal(n.send('u1', 'post:9', 1000), 'duplicate');
        assert.equal(n.send('u2', 'post:9', 1000), 'sent', 'other users are independent');
        assert.equal(n.send('u1', 'post:9', 3600000), 'sent', 'an hour later the key has aged out');`),
      t('caps sends per user per hour', `${has('createNotifier')}
        const n = mod.createNotifier({ perUserPerHour: 2 });
        assert.equal(n.send('u1', 'a', 0), 'sent');
        assert.equal(n.send('u1', 'b', 10), 'sent');
        assert.equal(n.send('u1', 'c', 20), 'rate-limited');
        assert.equal(n.send('u1', 'a', 30), 'duplicate', 'dedupe is checked first');
        assert.equal(n.send('u1', 'c', 3600000), 'sent', 'the first send left the window');
        assert.equal(n.send('u1', 'd', 3600005), 'rate-limited', 'b and c are still inside the window');`),
      { name: "per-user limits, the exact window edge, and unrecorded attempts", code: "assert.equal(typeof mod.createNotifier, 'function', 'export a function named createNotifier');\nconst n = mod.createNotifier({ perUserPerHour: 1 });\nassert.equal(n.send('a', 'k', 0), 'sent');\nassert.equal(n.send('b', 'k', 1), 'sent', 'limits and dedupe are per user');\nassert.equal(n.send('a', 'k', 3599999), 'duplicate');\nassert.equal(n.send('a', 'k', 3600000), 'sent', 'a send exactly one hour old is outside the window');\nassert.equal(n.send('a', 'z', 3600001), 'rate-limited');\nassert.equal(n.send('a', 'z', 7200000), 'sent', 'rate-limited attempts are not recorded');" },
    ],
    hints: ['Drop entries older than an hour before checking anything.', 'Check the dedupe key before the cap.'],
    explanation: 'Dedupe makes delivery idempotent against upstream retries, and the cap is a circuit breaker against buggy producers that would otherwise spam a user. A sliding one-hour window is easy to reason about; at scale, the same logic lives in a fast key-value store with TTLs.',
    skills: ['idempotency', 'rate-limiting'],
    reviewOf: ref(M, 'fanout-presence', 'deliver-batches'),
  }),
  fnEx({
    slug: 'collapse-notifications',
    title: 'Collapse a burst into digests',
    prompt: "Export `collapseNotifications(list)`. Each item is `{ actor, verb, target }`, in time order. Group by `verb` and `target`, keeping groups in order of first appearance and actors distinct in order of first appearance. Render each group as `'<who> <verb> <target>'` where `who` is the actor for one actor, `'a and b'` for two, and `'a and N others'` for more (N = actors - 1).",
    fn: 'collapseNotifications',
    cases: [
      [[{ actor: 'ana', verb: 'liked', target: 'photo-1' }, { actor: 'bo', verb: 'liked', target: 'photo-1' }, { actor: 'cy', verb: 'commented on', target: 'photo-1' }, { actor: 'ana', verb: 'liked', target: 'photo-1' }, { actor: 'di', verb: 'liked', target: 'photo-1' }, { actor: 'ed', verb: 'liked', target: 'photo-2' }]],
      [[{ actor: 'ana', verb: 'followed', target: 'you' }, { actor: 'bo', verb: 'followed', target: 'you' }]],
      [[]],
    ].map((args) => ({ args, expect: collapseRef(...args) })),
    starter: S('collapseNotifications(list)'),
    solution: code`
      export function collapseNotifications(list) {
        const groups = new Map();
        for (const { actor, verb, target } of list) {
          const key = verb + ' ' + target;
          if (!groups.has(key)) groups.set(key, { verb, target, actors: [] });
          const g = groups.get(key);
          if (!g.actors.includes(actor)) g.actors.push(actor);
        }
        return [...groups.values()].map(({ verb, target, actors }) => {
          const who = actors.length === 1 ? actors[0]
            : actors.length === 2 ? actors[0] + ' and ' + actors[1]
            : actors[0] + ' and ' + (actors.length - 1) + ' others';
          return who + ' ' + verb + ' ' + target;
        });
      }
    `,
    hints: ['A Map keeps insertion order, so groups come out in first-appearance order.', "Key each group by verb and target, keep its distinct actors in an array, and pick the wording from the actor count: 1, 2, or more."],
    explanation: 'Collapsing turns a burst of 50 likes into one notification, which is better for users and 50x cheaper to deliver. In the pipeline it sits just before sending, over a short buffering window per user.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'presence-load',
    title: 'Presence broadcast load',
    prompt: 'Export `presenceLoad(docs, editorsPerDoc, cursorHz)` returning `{ inbound, outbound }` messages per second: every editor sends `cursorHz` updates per second (`inbound = docs * editorsPerDoc * cursorHz`), and each update is broadcast to the other `editorsPerDoc - 1` editors. Round both with `Math.round`.',
    fn: 'presenceLoad',
    cases: [[100_000, 3, 10], [100_000, 30, 10], [5, 1, 10], [20_000, 50, 2.5]].map((args) => ({ args, expect: presenceLoadRef(...args) })),
    starter: S('presenceLoad(docs, editorsPerDoc, cursorHz)'),
    solution: code`
      export function presenceLoad(docs, editorsPerDoc, cursorHz) {
        const inbound = docs * editorsPerDoc * cursorHz;
        return { inbound: Math.round(inbound), outbound: Math.round(inbound * (editorsPerDoc - 1)) };
      }
    `,
    hints: ['Outbound is inbound times the number of other editors.'],
    explanation: 'With 3 editors per document, outbound is twice inbound; with 30 editors it is 29 times, so 30M inbound messages become 870M outbound. Quadratic broadcast is why large documents lower the cursor rate, batch updates per tick, or show only a few cursors.',
    skills: ['capacity-estimation'],
  }),
  codeEx({
    slug: 'presence',
    title: 'Presence with heartbeats',
    prompt:
      'Export `createPresence(ttlMs)` returning `{ heartbeat(doc, user, now), leave(doc, user), online(doc, now) }`.\n\n' +
      '- `heartbeat` records that `user` is in `doc` at time `now`.\n' +
      '- `leave` removes the user from the doc immediately.\n' +
      '- `online(doc, now)` returns the users of that doc whose last heartbeat is within the TTL (`now - last < ttlMs`), sorted alphabetically. It also forgets users who have timed out.',
    starter: S('createPresence(ttlMs)'),
    solution: code`
      export function createPresence(ttlMs) {
        const docs = new Map(); // doc -> Map(user -> lastSeen)
        return {
          heartbeat(doc, user, now) {
            if (!docs.has(doc)) docs.set(doc, new Map());
            docs.get(doc).set(user, now);
          },
          leave(doc, user) {
            docs.get(doc)?.delete(user);
          },
          online(doc, now) {
            const users = docs.get(doc);
            if (!users) return [];
            for (const [user, last] of users) if (now - last >= ttlMs) users.delete(user);
            return [...users.keys()].sort();
          },
        };
      }
    `,
    tests: [
      t('online while heartbeats are fresh', `${has('createPresence')}
        const p = mod.createPresence(10000);
        p.heartbeat('doc1', 'ana', 0);
        p.heartbeat('doc1', 'bo', 2000);
        p.heartbeat('doc2', 'cy', 2000);
        assert.deepStrictEqual(p.online('doc1', 5000), ['ana', 'bo']);
        assert.deepStrictEqual(p.online('doc1', 10000), ['bo'], 'ana timed out at exactly the TTL');
        p.heartbeat('doc1', 'ana', 11000);
        assert.deepStrictEqual(p.online('doc1', 11000), ['ana', 'bo']);
        assert.deepStrictEqual(p.online('doc2', 11000), ['cy']);`),
      t('leave is immediate; unknown docs are empty', `${has('createPresence')}
        const p = mod.createPresence(10000);
        p.heartbeat('d', 'zed', 0);
        p.heartbeat('d', 'amy', 0);
        p.leave('d', 'zed');
        assert.deepStrictEqual(p.online('d', 1), ['amy']);
        assert.deepStrictEqual(p.online('nope', 1), []);
        p.leave('nope', 'x');`),
      { name: "TTL edge, refreshed heartbeats, separate documents", code: "assert.equal(typeof mod.createPresence, 'function', 'export a function named createPresence');\nconst p = mod.createPresence(100);\np.heartbeat('d1', 'bob', 0);\np.heartbeat('d1', 'al', 50);\np.heartbeat('d2', 'bob', 60);\nassert.deepStrictEqual(p.online('d1', 99), ['al', 'bob']);\nassert.deepStrictEqual(p.online('d1', 100), ['al'], 'now - last must be below ttlMs');\np.heartbeat('d1', 'bob', 120);\nassert.deepStrictEqual(p.online('d1', 149), ['al', 'bob']);\nassert.deepStrictEqual(p.online('d2', 159), ['bob'], 'documents are separate');\np.leave('d1', 'al');\nassert.deepStrictEqual(p.online('d1', 150), ['bob']);" },
    ],
    hints: ['One map per document from user to last-seen time.', 'Expire lazily inside `online`.'],
    explanation: 'The TTL is the source of truth, so a crashed tab disappears within one TTL without any cleanup message. Heartbeats every few seconds with a TTL of two or three intervals tolerate one lost heartbeat without flicker, a trade-off between freshness and stability worth stating.',
    skills: ['reliability'],
  }),
  fnEx({
    slug: 'throttle-cursor',
    title: 'Throttle cursor updates',
    prompt: 'Export `throttleCursor(events, intervalMs)`. Events `{ user, t, x, y }` are sorted by `t`. Keep an event if it is the user\'s first, or if at least `intervalMs` has passed since that user\'s last **kept** event. Return the kept events in order.',
    fn: 'throttleCursor',
    cases: [
      [[{ user: 'a', t: 0, x: 1, y: 1 }, { user: 'a', t: 30, x: 2, y: 1 }, { user: 'b', t: 40, x: 9, y: 9 }, { user: 'a', t: 100, x: 3, y: 1 }, { user: 'a', t: 150, x: 4, y: 1 }, { user: 'b', t: 160, x: 8, y: 9 }, { user: 'a', t: 210, x: 5, y: 1 }], 100],
      [[{ user: 'a', t: 0, x: 0, y: 0 }, { user: 'a', t: 10, x: 1, y: 0 }], 0],
      [[{"user":"a","t":0,"x":0,"y":0},{"user":"a","t":40,"x":1,"y":1},{"user":"a","t":80,"x":2,"y":2},{"user":"b","t":85,"x":5,"y":5},{"user":"a","t":100,"x":3,"y":3},{"user":"a","t":130,"x":4,"y":4}],50],
    ].map((args) => ({ args, expect: throttleRef(...args) })),
    starter: S('throttleCursor(events, intervalMs)'),
    solution: code`
      export function throttleCursor(events, intervalMs) {
        const last = {};
        return events.filter((e) => {
          if (last[e.user] !== undefined && e.t - last[e.user] < intervalMs) return false;
          last[e.user] = e.t;
          return true;
        });
      }
    `,
    hints: ['Track the last kept time per user, not the last seen time.', "Keep a Map from user to the `t` of their last kept event. Keep an event when the user is missing or `t - last >= intervalMs`, and only then update the Map."],
    explanation: 'Throttling to 10 updates per second (100 ms) cuts broadcast load several times while still looking smooth, especially when clients interpolate between positions. Real implementations also send a trailing update so the final cursor position is never lost; that refinement is a good follow-up point.',
    skills: ['rate-limiting'],
  }),
  spotEx({
    slug: 'spot-quiet-wrap',
    title: 'Pushes at 2 a.m.',
    prompt: 'Users with quiet hours from 22 to 7 still get pushes at 23:00 and 02:00. Daytime windows like 13 to 15 work correctly. Click the buggy line.',
    code: code`
      function inQuietHours(hour, start, end) {
        if (start === end) return false;
        if (start < end) return hour >= start && hour < end;
        return hour >= start && hour < end;
      }
      function shouldPush(user, hour) {
        return !inQuietHours(hour, user.quietStart, user.quietEnd);
      }`,
    bugLines: [4],
    hints: ['Can any hour be both at least 22 and less than 7?'],
    explanation: 'Line 4 handles the wrapping window with `&&`, which no hour can satisfy, so overnight windows are never quiet. A wrapping window is the union of two ranges and needs `||`. Daytime windows take line 3, which is why they work.',
    skills: ['debugging'],
  }),
  writtenEx({
    slug: 'written-doc-presence',
    title: 'Mock answer: presence for a collaborative doc',
    difficulty: 2,
    prompt: 'Prompt: **"Design the presence indicators and live cursors for a collaborative document editor. 1M documents are open at peak, usually 2 to 5 editors each, sometimes 200 in an all-hands doc."** Write a 10 to 14 sentence answer covering requirements, an estimate, the connection and routing design, how presence and cursors work, and what changes for the 200-editor document.',
    starter: 'Requirements:\n\nEstimate:\n\nDesign:\n\nPresence and cursors:\n\nThe 200-editor doc:\n',
    solution:
      'Requirements: show who is in a document within about 2 s of joining or leaving; show other editors\' cursors smoothly; presence is ephemeral and may be slightly stale; nothing here needs durable storage. Out of scope: the document sync itself.\n' +
      'Estimate: 1M docs x 3 editors = 3M connections. At 10 cursor updates per second, inbound is 30M messages per second and outbound about 60M, because each update goes to the other 2 editors. Heartbeats every 5 s add 600k per second.\n' +
      'Design: clients open a WebSocket to a gateway; a consistent-hash ring on document id routes all editors of a document to the same presence server, so broadcasting is a local fan-out in memory. If a presence server dies, clients reconnect and are rehashed; presence rebuilds itself from fresh heartbeats within one TTL.\n' +
      'Presence and cursors: presence is a map from user to last heartbeat with a 15 s TTL (three missed heartbeats), with explicit leave messages as an optimization. Cursor updates are throttled to 10 per second per user on the client, sent to the server, and broadcast to the other editors; they are never persisted.\n' +
      'The 200-editor doc: broadcast becomes 200 x 199 x 10, about 400k messages per second for one document, which can overwhelm one server and every client. So above roughly 20 editors I would drop the cursor rate to 2 per second, batch all cursor changes into one message per 100 ms tick per client, show only cursors of people near your viewport, and show the presence list as "Ana, Bo and 198 others". The hot document can also get a dedicated server.',
    rubric: [
      { id: 'ephemeral', label: 'States that presence and cursors are ephemeral and need no durable storage.' },
      { id: 'quadratic-estimate', label: 'Estimates broadcast load and shows it grows with editors squared.' },
      { id: 'routing', label: 'Routes all editors of a document to the same server (for example by consistent hashing on document id).' },
      { id: 'heartbeat-ttl', label: 'Uses heartbeats with a TTL so crashed clients disappear.' },
      { id: 'throttle', label: 'Throttles cursor updates per user.' },
      { id: 'large-doc', label: 'Gives concrete changes for the 200-editor document (lower rate, batching, viewport filtering, summarized list).' },
    ],
    hints: ['Start from the quadratic broadcast cost; it shapes everything else.'],
    explanation: 'The quadratic estimate is the key insight: it explains why small documents are easy and big ones need different rules. Routing by document id keeps fan-out in memory on one machine, and TTL-based presence makes failures self-healing.',
    skills: ['system-design', 'capacity-estimation'],
  }),
  codeEx({
    slug: 'deliver-batches',
    title: 'Challenge: the delivery stage',
    difficulty: 3,
    prompt:
      "Export `deliverBatches(notifications, { batchSize, maxPerUser })`. Each notification is `{ id, userId, channel, priority, dedupeKey }` with `priority` `'high'` or `'low'`.\n\n" +
      '1. **Dedupe**: keep only the first notification for each `(userId, dedupeKey)`; the ids of the others go to `duplicates`.\n' +
      '2. **Prioritize**: stable-sort the rest so all `high` come before all `low` (original order within each group).\n' +
      '3. **Cap**: walking that order, keep at most `maxPerUser` per user; the ids of the rest go to `capped`.\n' +
      '4. **Batch**: group kept notifications by `channel`, channels in order of first appearance (after sorting), and split each channel\'s ids into chunks of `batchSize`.\n\n' +
      'Return `{ batches, duplicates, capped }` where `batches` is `[{ channel, ids }]` (all chunks of one channel before the next channel).',
    starter: S('deliverBatches(notifications, { batchSize, maxPerUser })'),
    solution: code`
      export function deliverBatches(notifications, { batchSize, maxPerUser }) {
        const seen = new Set();
        const duplicates = [];
        const fresh = [];
        for (const n of notifications) {
          const key = n.userId + '|' + n.dedupeKey;
          if (seen.has(key)) duplicates.push(n.id);
          else { seen.add(key); fresh.push(n); }
        }
        const ordered = [...fresh.filter((n) => n.priority === 'high'), ...fresh.filter((n) => n.priority !== 'high')];
        const perUser = new Map();
        const capped = [];
        const byChannel = new Map();
        for (const n of ordered) {
          const count = perUser.get(n.userId) ?? 0;
          if (count >= maxPerUser) { capped.push(n.id); continue; }
          perUser.set(n.userId, count + 1);
          if (!byChannel.has(n.channel)) byChannel.set(n.channel, []);
          byChannel.get(n.channel).push(n.id);
        }
        const batches = [];
        for (const [channel, ids] of byChannel) {
          for (let i = 0; i < ids.length; i += batchSize) batches.push({ channel, ids: ids.slice(i, i + batchSize) });
        }
        return { batches, duplicates, capped };
      }
    `,
    tests: [
      t('dedupe, prioritize, cap, and batch', `${has('deliverBatches')}
        const list = [
          { id: 'n1', userId: 'u1', channel: 'push', priority: 'low', dedupeKey: 'post:1' },
          { id: 'n2', userId: 'u1', channel: 'push', priority: 'low', dedupeKey: 'post:1' },
          { id: 'n3', userId: 'u2', channel: 'email', priority: 'low', dedupeKey: 'digest' },
          { id: 'n4', userId: 'u1', channel: 'push', priority: 'high', dedupeKey: 'login' },
          { id: 'n5', userId: 'u1', channel: 'push', priority: 'low', dedupeKey: 'post:2' },
          { id: 'n6', userId: 'u3', channel: 'push', priority: 'low', dedupeKey: 'post:1' },
          { id: 'n7', userId: 'u2', channel: 'push', priority: 'high', dedupeKey: 'login' },
        ];
        assert.deepStrictEqual(mod.deliverBatches(list, { batchSize: 2, maxPerUser: 2 }), {
          batches: [{ channel: 'push', ids: ['n4', 'n7'] }, { channel: 'push', ids: ['n1', 'n6'] }, { channel: 'email', ids: ['n3'] }],
          duplicates: ['n2'],
          capped: ['n5'] });`),
      t('empty input', `${has('deliverBatches')}
        assert.deepStrictEqual(mod.deliverBatches([], { batchSize: 10, maxPerUser: 5 }), { batches: [], duplicates: [], capped: [] });`),
      t('a high-priority alert survives the cap', `${has('deliverBatches')}
        const list = [
          { id: 'a', userId: 'u', channel: 'push', priority: 'low', dedupeKey: '1' },
          { id: 'b', userId: 'u', channel: 'push', priority: 'high', dedupeKey: 'sec' },
        ];
        assert.deepStrictEqual(mod.deliverBatches(list, { batchSize: 10, maxPerUser: 1 }), { batches: [{ channel: 'push', ids: ['b'] }], duplicates: [], capped: ['a'] });`),
    ],
    hints: ['Do the stages strictly in order: dedupe, sort, cap, batch.', 'Two filters concatenated give a stable priority sort.', 'A Map keyed by channel keeps first-appearance order.'],
    explanation: 'Order of stages is the design: deduping first avoids wasting cap budget on copies, prioritizing before capping means a security alert is never dropped because of earlier marketing pushes, and batching last minimizes provider calls. Each stage is also a metric worth graphing (duplicates and capped rates catch buggy producers early).',
    skills: ['idempotency', 'data-transformation'],
  }),
]);

export default module_(M, 'Fresh Prompts', [rideMatching, flashSale, crawlerMetrics, fanoutPresence]);
