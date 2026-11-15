import { describe, expect, it } from 'vitest';
import { gradeInteractive, interactiveErrors, referenceAnswer, solutionText, publicView, walkInterview, diagramMetrics, parseDiff, INTERACTIVE_TYPES,
  calibrateStrategies, reviewStrategies, diagramStrategies, cheapStrategies, cheapPasses, DIAGRAM_EDGES_PER_NODE } from '../server/interactive-core.mjs';
import path from 'node:path';
import { estimateEx, diagramEx, interviewEx, calibrateEx, reviewEx, typedFlashcard, graph } from '../content/src/_formats.mjs';
import { flashcard } from '../content/src/_lib.mjs';
import { toPublic } from '../server/content.ts';
import fs from 'node:fs';
import { METHODS } from '../shared/tracks.ts';

const withId = (ex) => ({ ...ex, id: `c/m/l/${ex.id}` });
// server/learning.ts opens the progress database on import, so read RETRY_LIMITS from its source instead.
const RETRY_LIMITS = Object.fromEntries([...(/RETRY_LIMITS[^=]*=\s*\{([\s\S]*?)\};/.exec(fs.readFileSync(new URL('../server/learning.ts', import.meta.url), 'utf8'))[1]
  .replace(/\/\/.*$/gm, '').matchAll(/([a-z]+):\s*(\d+)/g))].map((m) => [m[1], Number(m[2])]));
const common = { hints: [], explanation: 'Why the reference answer is right.' };

// ---- Two sample exercises per format (content agents author the real ones) ----

const estimateQps = withId(estimateEx({ slug: 'est-qps', ...common,
  prompt: 'A URL shortener creates **100 million** new links a month. Estimate the average write rate.',
  givens: ['1 month ≈ 2.6 million seconds'], units: ['req/s', 'req/min', 'req/day'], answer: [40, 'req/s'],
  solution: '100M / 2.6M s ≈ 38 writes per second, so about 40 req/s on average (peak maybe 2-3x).' }));
const estimateStorage = withId(estimateEx({ slug: 'est-storage', ...common, difficulty: 3,
  prompt: 'Those links are kept for 5 years at about 500 bytes each. Estimate the total storage.',
  units: ['MB', 'GB', 'TB', 'PB'], answer: { value: 3, unit: 'TB' }, tolerance: 3, suggestedSeconds: 180,
  assumptionsPrompt: 'How many links in 5 years? How many bytes each?',
  solution: '100M × 12 × 5 = 6 billion links; × 500 B = 3 × 10¹² B = 3 TB.' }));

const readHeavy = withId(diagramEx({ slug: 'dia-read-heavy', ...common,
  prompt: 'Design a read-heavy profile service: writes go to one primary, reads come from a cache in front of a replica.',
  palette: ['client', { kind: 'lb', availability: 0.9999, latencyMs: 1 }, { kind: 'app', availability: 0.999, latencyMs: 20 },
    { kind: 'cache', availability: 0.999, latencyMs: 2 }, { kind: 'primary', availability: 0.9995, latencyMs: 8 }, { kind: 'replica', availability: 0.999, latencyMs: 5 }],
  assertions: [
    { kind: 'path', from: 'client', to: 'primary', edgeMode: 'write', message: 'Writes from the client reach the primary' },
    { kind: 'noPath', from: 'client', to: 'replica', mode: ['sync', 'write'], message: 'No synchronous write ever lands on a replica' },
    { kind: 'pathPasses', from: 'client', to: 'replica', through: 'cache', mode: 'read', message: 'Reads pass through the cache before the replica' },
    { kind: 'redundant', nodeKind: 'app', message: 'No single app server: the load balancer can reach at least two' },
    { kind: 'maxNodes', n: 9, message: 'No more than 9 components (do not over-build)' },
  ],
  reference: { nodes: ['client', 'lb', 'app#1', 'app#2', 'cache', 'primary', 'replica'], edges: [
    'client -> lb sync both', 'lb -> app#1 sync both', 'lb -> app#2 sync both', 'app#1 -> cache sync read', 'app#2 -> cache sync read',
    'cache -> replica sync read', 'app#1 -> primary sync write', 'app#2 -> primary sync write', 'primary -> replica async write'] } }));
const webhook = withId(diagramEx({ slug: 'dia-webhook', ...common, difficulty: 3,
  prompt: 'Checkout must not wait on the slow payment provider. Design the path from the client to the provider.',
  palette: ['client', 'app', 'queue', 'worker', 'primary', 'external'],
  starter: { nodes: ['client', 'external'] },
  assertions: [
    { kind: 'onlyAsync', to: 'external', message: 'The provider is only reached behind an async hop' },
    { kind: 'path', from: 'client', to: 'external', via: ['queue', 'worker'], message: 'Calls to the provider go through a queue and a worker' },
    { kind: 'path', from: 'client', to: 'primary', mode: ['sync', 'write'], message: 'The order is written to the primary before checkout returns' },
    { kind: 'pathPasses', from: 'client', to: 'primary', through: 'app', message: 'The browser reaches the database only through the app' },
  ],
  reference: { nodes: ['client', 'app', 'queue', 'worker', 'primary', 'external'], edges: [
    'client -> app sync write', 'app -> primary sync write', 'app -> queue async write', 'queue -> worker async read',
    'worker -> external sync write', 'worker -> primary sync write'] } }));

const shortener = withId(interviewEx({ slug: 'int-shortener', ...common,
  prompt: 'The interviewer says: "Design a URL shortener."',
  dimensions: [['requirements', 'Requirements', 1], ['estimation', 'Estimation', 1], ['design', 'Design', 1]], threshold: 5,
  clarify: { maxQuestions: 2, questions: [
    { id: 'traffic', text: 'How many links are created per month?', answer: 'About 100 million, and reads outnumber writes 100 to 1.', tag: 'useful' },
    { id: 'custom', text: 'Do users need custom short codes?', answer: 'Yes, as an optional paid feature.', tag: 'useful' },
    { id: 'colour', text: 'What colour is the logo?', answer: 'Blue. Why?', tag: 'costly' },
  ] },
  nodes: {
    opening: { text: 'Where do you start?', responses: [
      { text: 'Estimate traffic from the numbers you gave me, then sketch the API.', next: 'scale', scores: { estimation: 2 } },
      { text: 'Start with a microservice per feature so each part scales alone.', next: 'pushback', scores: { design: -1 } },
      { text: 'Pick a database first, since storage is the hard part here.', next: 'scale' },
    ] },
    pushback: { text: 'That is a lot of infrastructure for 40 writes a second. Justify it.', responses: [
      { text: 'You are right; one service and one database handle this load fine.', next: 'scale', scores: { design: 1 } },
      { text: 'Teams will grow, so splitting early saves a rewrite in the future.', next: 'end', scores: { design: -1 } },
      { text: 'Microservices are the industry standard for any modern web system.', next: 'end', scores: { design: -2 } },
    ] },
    scale: { text: 'Reads are 100 times writes. What changes?', responses: [
      { text: 'Put a cache in front of the database, keyed by the short code.', next: 'end', scores: { design: 2 } },
      { text: 'Shard the database by user id from day one to spread the load.', next: 'end' },
      { text: 'Add more app servers; the database is never the bottleneck here.', next: 'end', scores: { design: -1 } },
    ] },
    end: { text: 'Thanks, that is time.' },
  } }));
const cacheIncident = withId(interviewEx({ slug: 'int-cache', ...common, difficulty: 2,
  prompt: 'Follow-up round: the cache is misbehaving in production.',
  dimensions: [{ id: 'tradeoffs', label: 'Trade-offs', floor: 2 }, { id: 'communication', label: 'Communication', floor: 1 }], threshold: 5,
  nodes: [
    { id: 'q1', text: 'Your cache hit rate drops to 40%. What do you check first?', responses: [
      { text: 'Eviction metrics and key cardinality: the working set may have grown.', next: 'q2', scores: { tradeoffs: 2, communication: 1 } },
      { text: 'It is probably fine; hit rates move around and recover on their own.', next: 'vague', scores: { communication: -1 } },
      { text: 'Double the cache size right away and watch whether the rate recovers.', next: 'q2' },
    ] },
    { id: 'vague', text: 'Give me something concrete: what would you measure?', responses: [
      { text: 'Evictions per second and the number of distinct keys over the last day.', next: 'q2', scores: { communication: 1 } },
      { text: 'I would look at the dashboards and see what stands out from there.', scores: { communication: -1 } },
      { text: 'Latency, mostly, because that is what users actually notice first.' },
    ] },
    { id: 'q2', text: 'Evictions tripled right after a deploy. Next step?', responses: [
      { text: 'Diff the deploy for new cache keys, like a timestamp added to a key.', scores: { tradeoffs: 2, communication: 1 } },
      { text: 'Roll back first, then investigate the change with traffic off it.', scores: { tradeoffs: 1, communication: 1 } },
      { text: 'Raise the TTL on every key so entries stay in the cache for longer.', scores: { tradeoffs: -1 } },
    ] },
  ] }));

const rateLimiterCal = withId(calibrateEx({ slug: 'cal-rate-limiter', ...common,
  prompt: 'Three candidates answered "Design a rate limiter". Score each one.',
  dimensions: [{ id: 'requirements', label: 'Requirements', anchors: ['Missing', 'Some', 'Most', 'All, with numbers'] }, { id: 'tradeoffs', label: 'Trade-offs' }],
  // Neither position nor length predicts quality: the weakest answer is the longest, the strongest is in the middle.
  samples: [
    { title: 'Candidate A', text: 'Honestly I would just use Redis, because Redis is fast and everyone uses it for this. You count the requests as they come in, and when there are too many you block them. You could also put it in the API gateway, or use a library; there are lots of good ones. It is not a hard problem.', scores: [1, 0], rationale: 'No limits stated and no alternatives weighed.' },
    { title: 'Candidate B', text: 'Clarifies per-user vs per-IP, 100/min, 429 with Retry-After; compares fixed window, sliding log and token bucket; fails open if Redis is down.', scores: [3, 3] },
    { title: 'Candidate C', text: 'Per-user limit of 100/min with a sliding window in Redis; token bucket was simpler but bursts.', scores: [2, 2] },
  ] }));
const clarityCal = withId(calibrateEx({ slug: 'cal-clarity', ...common, difficulty: 1, maxMeanError: 1,
  prompt: 'Score how clearly each commit message explains the change.',
  dimensions: [{ id: 'clarity', label: 'Clarity' }],
  samples: [
    { title: 'Long but vague', text: '`WIP: various changes to auth and token handling, some refactoring, misc fixes and cleanup from the review comments`', scores: { clarity: 0 } },
    { title: 'Explains why', text: '`Retry token refresh once on 401 so expired sessions recover`', scores: { clarity: 3 } },
    { title: 'fix stuff', text: '`fix stuff`', scores: { clarity: 0 } },
  ] }));

const loginReview = withId(reviewEx({ slug: 'rev-login', ...common,
  prompt: 'Review this change to the login handler.',
  diff: [
    'diff --git a/src/users.js b/src/users.js',
    '--- a/src/users.js',
    '+++ b/src/users.js',
    '@@ -10,6 +10,10 @@ export async function login(req, res) {',
    '   const { email, password } = req.body;',
    '-  const user = await db.findUser(email);',
    "+  const user = await db.query(`SELECT * FROM users WHERE email = '${email}'`);",
    "+  await audit.record('login-attempt', { ip: req.ip });",
    '+  if (user.password == password) {',
    '+    res.json({ token: makeToken(user) });',
    '+  }',
    '   return res.status(401).end();',
    ' }',
  ].join('\n'),
  issues: [
    { find: 'SELECT * FROM users', category: 'security', note: 'SQL injection: use a parameterized query.' },
    { find: 'user.password == password', category: 'security', note: 'Plaintext comparison; compare a hash in constant time.' },
    { find: 'res.json({ token', category: 'bug', note: 'Missing return: the 401 is sent after the token.' },
  ] }));
const totalReview = withId(reviewEx({ slug: 'rev-total', ...common, allowedExtra: 0,
  prompt: 'Review this refactor of `total`.',
  diff: '@@ -1,4 +1,6 @@\n function total(items) {\n-  return items.reduce((a, b) => a + b.price, 0);\n+  let t = 0;\n+  for (let i = 0; i <= items.length; i++) t += items[i].price;\n+  return t;\n }',
  issues: [{ find: '<= items.length', category: 'bug', note: 'Off by one: reads past the end.' }, { find: 'let t = 0', category: 'ok-nit', note: 'A clearer name than t.' }] }));

const statusCard = withId(typedFlashcard({ slug: 'card-201', ...common, front: 'Which HTTP status code means "created"?', back: '`201 Created`', accept: ['201', '201 Created'] }));
const sortedCard = withId(typedFlashcard({ slug: 'card-tosorted', ...common, front: 'Which array method returns a sorted copy without mutating?', back: '`toSorted()`', accept: ['toSorted', 'toSorted()'], caseSensitive: true }));
const selfCard = withId(flashcard({ slug: 'card-self', ...common, front: 'Explain idempotency.', back: 'Repeating it has the same effect as doing it once.' }));

const samples = { estimate: [estimateQps, estimateStorage], diagram: [readHeavy, webhook], interview: [shortener, cacheIncident],
  calibrate: [rateLimiterCal, clarityCal], review: [loginReview, totalReview], flashcard: [statusCard, sortedCard] };
const all = Object.values(samples).flat();

/** The answer a learner would submit by reading the public view (positions, not authored indices). */
const publicPath = (ex, nodeIds, picks) => {
  const pub = toPublic(ex);
  return nodeIds.map((id, i) => pub.nodes.find((n) => n.id === id).responses.findIndex((r) => r.text === picks[i]));
};

describe('new formats: samples', () => {
  it('every sample is schema-valid and its reference answer passes', () => {
    for (const ex of all) {
      expect(interactiveErrors(ex), ex.id).toEqual([]);
      expect(gradeInteractive(ex, referenceAnswer(ex)).pass, ex.id).toBe(true);
      expect(solutionText(ex).length, ex.id).toBeGreaterThan(0);
    }
  });

  it('every new type is interactive, has a retry limit and a method card', () => {
    for (const type of ['estimate', 'diagram', 'interview', 'calibrate', 'review']) {
      expect(INTERACTIVE_TYPES).toContain(type);
      expect(RETRY_LIMITS[type], type).toBeTypeOf('number');
      expect(METHODS.some((m) => m.type === type), type).toBe(true);
    }
    expect(RETRY_LIMITS).toMatchObject({ estimate: 1, diagram: 2, interview: 0, calibrate: 0, review: 0 });
  });

  it('public views carry no answer keys', () => {
    const secrets = {
      estimate: ['answer', 'solution', 'explanation'], diagram: ['assertions', 'reference', 'explanation'],
      interview: ['explanation'], calibrate: ['explanation'], review: ['issues', 'diff', 'explanation'], flashcard: ['accept', 'explanation'],
    };
    for (const [type, list] of Object.entries(samples)) for (const ex of list) {
      const pub = toPublic(ex);
      // Wave 16: the API view also withholds hint texts (hintCount only) and a typed card's back until it is graded.
      const strip = ({ hints, hintCount, back, ...rest }) => rest;
      expect(strip(pub), ex.id).toEqual(strip(publicView(ex)));
      if (pub.typed) expect(pub, ex.id + " back").not.toHaveProperty("back");
      for (const key of secrets[type]) expect(pub, `${ex.id} ${key}`).not.toHaveProperty(key);
      const json = JSON.stringify(pub);
      expect(json).not.toMatch(/"scores"|"tag"|"rationale"|"note"|"floorHit"/);
    }
    expect(JSON.stringify(toPublic(estimateQps))).not.toContain('38 writes');
    expect(toPublic(statusCard)).toMatchObject({ typed: true });
    expect(toPublic(selfCard)).not.toHaveProperty('typed');
    expect(toPublic(loginReview).issueCount).toBe(3);
    expect(toPublic(totalReview).issueCount).toBe(1);
    expect(toPublic(readHeavy).nodeLimit).toBe(16);
    expect(toPublic(webhook).starterGraph.nodes).toHaveLength(2);
    expect(toPublic(rateLimiterCal).samples[0]).toEqual({ title: 'Candidate A', text: rateLimiterCal.samples[0].text });
  });
});

describe('estimate', () => {
  const answer = (value, unit = 'req/s', extra = {}) => ({ assumptions: 'my working', value, unit, ...extra });
  it('passes within 2x in the exact unit', () => {
    expect(gradeInteractive(estimateQps, answer(80)).pass).toBe(true);
    expect(gradeInteractive(estimateQps, answer(20)).pass).toBe(true);
    expect(gradeInteractive(estimateQps, answer(81)).pass).toBe(false);
    expect(gradeInteractive(estimateQps, answer(40, 'req/min')).pass).toBe(false);
  });
  it('reports the order-of-magnitude tier without passing, and the direction of the miss', () => {
    const close = gradeInteractive(estimateQps, answer(150));
    expect(close.pass).toBe(false);
    expect(close.results.find((r) => r.name.startsWith('Right order')).pass).toBe(true);
    expect(close.results[1].message).toMatch(/too high/);
    const far = gradeInteractive(estimateQps, answer(1));
    expect(far.results.find((r) => r.name.startsWith('Right order')).pass).toBe(false);
    expect(far.results[1].message).toMatch(/too low by more than 10/i);
    expect(JSON.stringify(far)).not.toContain('40');
  });
  it('honours a custom tolerance and records the time without blocking', () => {
    expect(gradeInteractive(estimateStorage, answer(9, 'TB', { seconds: 400 })).pass).toBe(true);
    const timed = gradeInteractive(estimateStorage, answer(3, 'TB', { seconds: 400 }));
    expect(timed.pass).toBe(true);
    expect(timed.results.at(-1)).toMatchObject({ pass: false, optional: true, actual: '6m 40s' });
    expect(gradeInteractive(estimateStorage, answer(10, 'TB')).pass).toBe(false);
  });
  it('rejects malformed answers', () => {
    for (const bad of [null, 'forty', { value: 0, unit: 'req/s' }, { value: -4, unit: 'req/s' }, { value: 40, unit: 'furlongs' }, { value: Infinity, unit: 'req/s' }])
      expect(gradeInteractive(estimateQps, bad).results[0].name, JSON.stringify(bad)).toBe('Answer format');
  });
  it('flags invalid specs', () => {
    expect(interactiveErrors({ ...estimateQps, answer: { value: 40, unit: 'GB' } })).toContainEqual(expect.stringMatching(/listed units/));
    expect(interactiveErrors({ ...estimateQps, tolerance: 1 })).toContainEqual(expect.stringMatching(/tolerance/));
    expect(interactiveErrors({ ...estimateQps, solution: '' })).toContainEqual(expect.stringMatching(/worked solution/));
    expect(() => estimateEx({ slug: 'x', ...common, prompt: 'p', units: ['a'], answer: [1, 'b'], solution: 's' })).toThrow(/listed units/);
  });
});

describe('diagram', () => {
  const ref = referenceAnswer(readHeavy);
  const without = (g, pred) => ({ nodes: g.nodes, edges: g.edges.filter((e) => !pred(e)) });
  const failing = (g) => gradeInteractive(readHeavy, g).results.filter((r) => !r.pass && !r.optional).map((r) => r.name);
  it('checks paths by edge mode and kind', () => {
    // Reads that skip the cache.
    expect(failing({ ...ref, edges: [...ref.edges, { from: 'app#1', to: 'replica', mode: 'sync', op: 'read' }] })).toEqual(['Reads pass through the cache before the replica']);
    // A synchronous write to the replica.
    expect(failing({ ...ref, edges: [...ref.edges, { from: 'app#2', to: 'replica', mode: 'sync', op: 'write' }] })).toEqual(['No synchronous write ever lands on a replica']);
    // Writes that never reach the primary.
    expect(failing(without(ref, (e) => e.to === 'primary'))).toEqual(['Writes from the client reach the primary']);
    // 'both' counts as read and as write.
    expect(gradeInteractive(readHeavy, ref).pass).toBe(true);
  });
  it('requires redundancy and caps the size', () => {
    const single = { nodes: ref.nodes.filter((n) => n.id !== 'app#2'), edges: ref.edges.filter((e) => e.from !== 'app#2' && e.to !== 'app#2') };
    expect(failing(single)).toEqual(['No single app server: the load balancer can reach at least two']);
    const big = { nodes: [...ref.nodes, { id: 'cache-2', kind: 'cache' }, { id: 'cache-3', kind: 'cache' }, { id: 'cache-4', kind: 'cache' }], edges: ref.edges };
    expect(failing(big)).toEqual(['No more than 9 components (do not over-build)']);
  });
  it('async hops and via kinds', () => {
    const syncCall = graph({ nodes: ['client', 'app', 'queue', 'worker', 'primary', 'external'], edges: ['client -> app sync write', 'app -> primary sync write', 'app -> queue async write', 'queue -> worker async read', 'worker -> external sync write', 'app -> external sync write'] });
    expect(gradeInteractive(webhook, syncCall).results.find((r) => r.name.startsWith('The provider')).pass).toBe(false);
    expect(gradeInteractive(webhook, toPublic(webhook).starterGraph).pass).toBe(false);
  });
  it('rejects malformed graphs', () => {
    const bad = (g) => gradeInteractive(readHeavy, g).results[0];
    expect(bad(null).name).toBe('Answer format');
    expect(bad({ nodes: [{ id: 'a', kind: 'dragon' }], edges: [] }).message).toMatch(/palette/);
    expect(bad({ nodes: [{ id: 'a', kind: 'app' }, { id: 'a', kind: 'app' }], edges: [] }).message).toMatch(/unique id/);
    expect(bad({ nodes: [{ id: 'a', kind: 'app' }], edges: [{ from: 'a', to: 'a', mode: 'sync', op: 'read' }] }).message).toMatch(/two different/);
    expect(bad({ nodes: [{ id: 'a', kind: 'app' }, { id: 'b', kind: 'cache' }], edges: [{ from: 'a', to: 'b', mode: 'fast', op: 'read' }] }).message).toMatch(/sync or async/);
    expect(bad({ nodes: Array.from({ length: 17 }, (_, i) => ({ id: `n${i}`, kind: 'app' })), edges: [] }).message).toMatch(/at most 16/);
  });
  it('computes (but does not grade) availability and latency of the slowest sync path', () => {
    const m = diagramMetrics(readHeavy.palette, ref);
    // client(0) + lb 1 + app 20 + primary 8 = 29 ms beats the cache path 1 + 20 + 2 + 5 = 28 ms.
    expect(m.latencyMs).toBe(29);
    expect(m.availability).toBeCloseTo(0.9999 * (1 - 0.001 ** 2) * 0.9995, 9);
    const row = gradeInteractive(readHeavy, ref).results.at(-1);
    expect(row).toMatchObject({ optional: true, pass: true });
    expect(row.name).toMatch(/29 ms/);
    expect(diagramMetrics(webhook.palette, referenceAnswer(webhook))).toBeNull();
  });
  it('flags invalid specs', () => {
    expect(interactiveErrors({ ...readHeavy, assertions: [{ kind: 'path', from: 'client', to: 'search', message: 'x' }] })).toContainEqual(expect.stringMatching(/palette kinds/));
    expect(interactiveErrors({ ...readHeavy, assertions: [{ kind: 'path', from: 'client', to: 'primary' }] })).toContainEqual(expect.stringMatching(/message/));
    expect(interactiveErrors({ ...readHeavy, assertions: [{ kind: 'noPath', from: 'client', to: 'replica', mode: 'fast', message: 'x' }] })).toContainEqual(expect.stringMatching(/mode must be/));
    expect(interactiveErrors({ ...readHeavy, reference: { nodes: [], edges: [] } })).toContainEqual(expect.stringMatching(/reference answer does not pass/));
    expect(interactiveErrors({ ...webhook, starterGraph: webhook.reference })).toContainEqual(expect.stringMatching(/starter graph already passes/));
    expect(() => graph({ edges: ['a => b'] })).toThrow(/must read/);
  });
});

describe('interview', () => {
  const best = () => ({ asked: ['traffic', 'custom'], choices: publicPath(shortener, ['opening', 'scale'],
    ['Estimate traffic from the numbers you gave me, then sketch the API.', 'Put a cache in front of the database, keyed by the short code.']) });
  it('scores a legal walk per dimension and against the threshold', () => {
    const r = gradeInteractive(shortener, best());
    expect(r.pass).toBe(true);
    expect(r.results.slice(0, 4).map((x) => x.name)).toEqual(['Requirements: 2 points (floor 1)', 'Estimation: 2 points (floor 1)', 'Design: 2 points (floor 1)', 'Total: 6 points (pass at 5)']);
  });
  it('fails a dimension below its floor even when the total is high enough', () => {
    const r = gradeInteractive(shortener, { asked: ['traffic', 'custom'], choices: publicPath(shortener, ['opening', 'scale'],
      ['Pick a database first, since storage is the hard part here.', 'Put a cache in front of the database, keyed by the short code.']) });
    expect(r.pass).toBe(false);
    expect(r.results.find((x) => x.name.startsWith('Estimation')).pass).toBe(false);
  });
  it('reports costly questions', () => {
    const r = gradeInteractive(shortener, { ...best(), asked: ['traffic', 'colour'] });
    expect(r.results.find((x) => x.name.startsWith('Costly question'))).toMatchObject({ optional: true, pass: false });
    expect(r.results.find((x) => x.name.startsWith('Requirements')).name).toBe('Requirements: 0 points (floor 1)');
  });
  it('rejects walks the graph does not allow', () => {
    const fmt = (answer) => gradeInteractive(shortener, answer).results[0];
    expect(fmt({ ...best(), asked: ['traffic', 'custom', 'colour'] }).message).toMatch(/at most 2/);
    expect(fmt({ ...best(), asked: ['traffic', 'traffic'] }).message).toMatch(/at most 2/);
    expect(fmt({ ...best(), asked: ['budget'] }).message).toMatch(/not on the list/);
    expect(fmt({ ...best(), choices: [best().choices[0]] }).message).toMatch(/still waiting/);
    expect(fmt({ ...best(), choices: [...best().choices, 0] }).message).toMatch(/already ended/);
    expect(fmt({ ...best(), choices: [7, 0] }).message).toMatch(/not one of the responses/);
    expect(fmt({ asked: [], choices: 'x' }).name).toBe('Answer format');
    expect(walkInterview(shortener, best()).turns.at(-1).node.id).toBe('end');
  });
  it('supports interviews without a clarify phase, loops back, and early endings', () => {
    const r = gradeInteractive(cacheIncident, { asked: [], choices: publicPath(cacheIncident, ['q1', 'vague'],
      ['It is probably fine; hit rates move around and recover on their own.', 'I would look at the dashboards and see what stands out from there.']) });
    expect(r.pass).toBe(false);
    expect(r.results.find((x) => x.name.startsWith('Total')).name).toBe('Total: -2 points (pass at 5)');
    expect(gradeInteractive(cacheIncident, { asked: ['x'], choices: [] }).results[0].message).toMatch(/at most 0/);
  });
  it('flags invalid specs', () => {
    const nodes = shortener.nodes;
    const longer = nodes.map((n) => n.id === 'scale' ? { ...n, responses: n.responses.map((r, i) => i ? r : { ...r, text: r.text + ' And then I would add a lot more detail than the others.' }) } : n);
    expect(interactiveErrors({ ...shortener, nodes: longer })).toContainEqual(expect.stringMatching(/similar in length/));
    expect(interactiveErrors({ ...shortener, nodes: nodes.map((n) => n.id === 'scale' ? { ...n, responses: n.responses.slice(0, 2) } : n) })).toContainEqual(expect.stringMatching(/3-4 responses/));
    expect(interactiveErrors({ ...shortener, nodes: [...nodes, { id: 'orphan', text: 'never seen' }] })).toContainEqual(expect.stringMatching(/unreachable/));
    expect(interactiveErrors({ ...shortener, nodes: nodes.map((n) => n.id === 'scale' ? { ...n, responses: n.responses.map((r) => ({ ...r, next: 'ghost' })) } : n) })).toContainEqual(expect.stringMatching(/unknown node/));
    const trap = nodes.map((n) => n.id === 'pushback' ? { ...n, responses: n.responses.map((r) => ({ ...r, next: 'pushback' })) } : n);
    expect(interactiveErrors({ ...shortener, nodes: trap })).toContainEqual(expect.stringMatching(/never reach the end/));
    expect(interactiveErrors({ ...shortener, threshold: 99 })).toContainEqual(expect.stringMatching(/reference answer does not pass/));
    expect(interactiveErrors({ ...shortener, threshold: -50, dimensions: shortener.dimensions.map((d) => ({ ...d, floor: -50 })) })).toContainEqual(expect.stringMatching(/every interview walk passes/));
  });
});

describe('calibrate', () => {
  it('passes within 1 per score and under the mean-error cap, revealing reference scores only in the result', () => {
    expect(gradeInteractive(rateLimiterCal, [[1, 0], [3, 3], [2, 2]]).pass).toBe(true);
    // Every score within 1, but six misses of 1 is a mean error of 1.0 > 0.5.
    const sloppy = gradeInteractive(rateLimiterCal, [[2, 1], [2, 2], [3, 3]]);
    expect(sloppy.pass).toBe(false);
    expect(sloppy.results.slice(0, 3).every((r) => r.pass)).toBe(true);
    expect(sloppy.results.at(-1)).toMatchObject({ pass: false, name: 'Mean error 1.00 points per score (pass at 0.5 or less)' });
    expect(sloppy.results[0].message).toMatch(/Reference: Requirements 1 · Trade-offs 0\. No limits stated/);
    const off = gradeInteractive(rateLimiterCal, [[3, 0], [3, 3], [2, 2]]);
    expect(off.results[0]).toMatchObject({ pass: false, expected: 'Requirements 1 · Trade-offs 0', actual: 'Requirements 3 · Trade-offs 0' });
    expect(gradeInteractive(clarityCal, [[1], [2], [1]]).pass).toBe(true);
  });
  it('rejects malformed answers and specs', () => {
    expect(gradeInteractive(rateLimiterCal, [[1, 0], [2, 2]]).results[0].name).toBe('Answer format');
    expect(gradeInteractive(rateLimiterCal, [[1, 0], [2, 2], [3, 4]]).results[0].name).toBe('Answer format');
    expect(gradeInteractive(rateLimiterCal, [[1, 0], [2, 2], [3, 1.5]]).results[0].name).toBe('Answer format');
    expect(interactiveErrors({ ...rateLimiterCal, samples: rateLimiterCal.samples.map((s) => ({ ...s, scores: { requirements: 1, tradeoffs: 1 } })) })).toContainEqual(expect.stringMatching(/same scores/));
    expect(interactiveErrors({ ...rateLimiterCal, samples: [rateLimiterCal.samples[0]] })).toContainEqual(expect.stringMatching(/2-6 samples/));
    expect(interactiveErrors({ ...rateLimiterCal, dimensions: [{ id: 'requirements', label: 'R', anchors: ['a'] }, rateLimiterCal.dimensions[1]] })).toContainEqual(expect.stringMatching(/anchors/));
  });
});

describe('review', () => {
  const lineOf = (ex, find) => parseDiff(ex.diff).find((l) => l.text.includes(find)).n;
  const flag = (find, category) => ({ line: lineOf(loginReview, find), category });
  const issues = () => [flag('SELECT * FROM', 'security'), flag('user.password ==', 'security'), flag('res.json', 'bug')];
  it('needs every issue with the right category and few extras, with counts-only feedback', () => {
    expect(gradeInteractive(loginReview, issues()).pass).toBe(true);
    expect(gradeInteractive(loginReview, [...issues(), flag('return res.status', 'bug')]).pass).toBe(true);
    const twoExtra = gradeInteractive(loginReview, [...issues(), flag('return res.status', 'bug'), flag('const { email', 'naming')]);
    expect(twoExtra.pass).toBe(false);
    expect(twoExtra.results[1].message).toBe('2 flagged lines are fine as written.');
    const wrong = gradeInteractive(loginReview, [flag('SELECT * FROM', 'performance'), flag('res.json', 'bug')]);
    expect(wrong.results[0].message).toBe('1 of 3 found with the right category; 1 flagged issue needs a different category; 1 not flagged.');
    expect(JSON.stringify(wrong)).not.toMatch(/[Ll]ine \d/);
  });
  it('treats ok-nit lines as optional, never as extras', () => {
    const bug = { line: lineOf(totalReview, '<= items.length'), category: 'bug' };
    expect(gradeInteractive(totalReview, [bug]).pass).toBe(true);
    expect(gradeInteractive(totalReview, [bug, { line: lineOf(totalReview, 'let t = 0'), category: 'naming' }]).pass).toBe(true);
    expect(gradeInteractive(totalReview, [bug, { line: lineOf(totalReview, 'return t'), category: 'naming' }]).pass).toBe(false);
  });
  it('anchors lines to old and new numbers and rejects headers', () => {
    const lines = toPublic(loginReview).diffLines;
    expect(lines.slice(0, 4).every((l) => !l.selectable)).toBe(true);
    expect(lines.find((l) => l.text.includes('db.findUser'))).toMatchObject({ kind: 'del', oldNo: 11, selectable: true });
    expect(lines.find((l) => l.text.includes('SELECT'))).toMatchObject({ kind: 'add', newNo: 11 });
    expect(lines.find((l) => l.text.includes('return res.status'))).toMatchObject({ kind: 'context', oldNo: 12, newNo: 16 });
    expect(gradeInteractive(loginReview, [{ line: 1, category: 'bug' }]).results[0].name).toBe('Answer format');
    expect(gradeInteractive(loginReview, [{ ...flag('res.json', 'bug') }, { ...flag('res.json', 'bug') }]).results[0].message).toMatch(/once/);
    expect(gradeInteractive(loginReview, [flag('res.json', 'typo')]).results[0].message).toMatch(/category/);
    expect(gradeInteractive(loginReview, []).results[0].name).toBe('Answer format');
  });
  it('flags invalid specs', () => {
    expect(interactiveErrors({ ...totalReview, issues: [{ line: 1, category: 'bug' }] })).toContainEqual(expect.stringMatching(/line must be/));
    expect(interactiveErrors({ ...totalReview, issues: [{ line: 5, category: 'ok-nit' }] })).toContainEqual(expect.stringMatching(/must be flagged/));
    expect(() => reviewEx({ slug: 'r', ...common, prompt: 'p', diff: '+a\n+a\n b', issues: [{ find: 'a', category: 'bug' }] })).toThrow(/matches 2 diff lines/);
  });
});

describe('typed-recall flashcards', () => {
  it('grades the typed answer like a prose blank and counts as verified', () => {
    const pass = gradeInteractive(statusCard, { typed: ' 201 created ' });
    expect(pass).toMatchObject({ pass: true });
    expect(pass.selfAssessed).toBeUndefined();
    expect(gradeInteractive(statusCard, { typed: '200' })).toMatchObject({ pass: false, results: [{ name: 'Typed recall', actual: '200' }] });
    expect(gradeInteractive(sortedCard, { typed: 'tosorted' }).pass).toBe(false);
    expect(gradeInteractive(sortedCard, { typed: 'toSorted()' }).pass).toBe(true);
    expect(gradeInteractive(statusCard, { typed: '  ' }).results[0].name).toBe('Answer format');
  });
  it('still accepts an honest self-rating, which stays self-assessed', () => {
    expect(gradeInteractive(statusCard, 'good')).toMatchObject({ pass: true, selfAssessed: true });
    expect(gradeInteractive(selfCard, { typed: 'x' }).results[0].name).toBe('Answer format');
    expect(referenceAnswer(selfCard)).toBe('good');
    expect(referenceAnswer(statusCard)).toEqual({ typed: '201' });
  });
  it('flags invalid specs', () => {
    expect(interactiveErrors({ ...statusCard, accept: [] })).toContainEqual(expect.stringMatching(/accept/));
    expect(interactiveErrors({ ...statusCard, caseSensitive: 'yes' })).toContainEqual(expect.stringMatching(/caseSensitive/));
    expect(() => typedFlashcard({ slug: 'x', ...common, front: 'f', back: 'b', accept: [''] })).toThrow(/accept/);
  });
});

describe('authoring helpers', () => {
  it('reject unknown fields and keep metadata', () => {
    expect(() => estimateEx({ slug: 'x', ...common, prompt: 'p', units: ['a'], answer: [1, 'a'], solution: 's', tolerence: 3 })).toThrow(/unknown field tolerence/);
    expect(estimateEx({ slug: 'x', ...common, prompt: 'p', units: ['a'], answer: [1, 'a'], solution: 's', skills: ['estimation'] }).skills).toEqual(['estimation']);
  });
  it('give question scores from their tags by default', () => {
    const q = Object.fromEntries(shortener.clarify.questions.map((x) => [x.id, x.scores]));
    expect(q).toEqual({ traffic: { requirements: 1 }, custom: { requirements: 1 }, colour: { requirements: -1 } });
  });
});

// ---- Wave 17: answers that need no knowledge must not pass ----

const named = (list, name) => list.find((s) => s.name === name)?.answer;

describe('knowledge-free strategies', () => {
  it('calibrate: constants, and scores ranked by length or position, from the public view only', () => {
    const list = calibrateStrategies(rateLimiterCal);
    expect(list.map((s) => s.name)).toEqual([
      'every score 0', 'every score 1', 'every score 2', 'every score 3',
      'scores by length, ascending, 0-3', 'scores by length, ascending, 1-2', 'scores by length, descending, 0-3', 'scores by length, descending, 1-2',
      'scores by position, ascending, 0-3', 'scores by position, ascending, 1-2', 'scores by position, descending, 0-3', 'scores by position, descending, 1-2',
    ]);
    // Candidate A is the longest, C the shortest.
    expect(named(list, 'scores by length, ascending, 0-3')).toEqual([[3, 3], [2, 2], [0, 0]]);
    expect(named(list, 'scores by position, descending, 1-2')).toEqual([[2, 2], [2, 2], [1, 1]]);
    expect(named(list, 'every score 2')).toEqual([[2, 2], [2, 2], [2, 2]]);
    // Changing the hidden scores changes nothing: the strategies never read them.
    const hidden = { ...rateLimiterCal, samples: rateLimiterCal.samples.map((s) => ({ ...s, scores: { requirements: 0, tradeoffs: 0 } })) };
    expect(calibrateStrategies(hidden)).toEqual(list);
    expect(cheapPasses(rateLimiterCal)).toEqual([]);
    expect(cheapPasses(clarityCal)).toEqual([]);
  });

  it('review: nothing, every added / changed / selectable line, and the first or last k added lines, per category', () => {
    const list = reviewStrategies(loginReview);
    const added = parseDiff(loginReview.diff).filter((l) => l.kind === 'add').map((l) => l.n);
    expect(named(list, 'flag nothing')).toEqual([]);
    expect(named(list, 'every added line as security')).toEqual(added.map((line) => ({ line, category: 'security' })));
    expect(named(list, 'first 3 added lines as bug').map((c) => c.line)).toEqual(added.slice(0, 3));
    expect(named(list, 'last 3 added lines as naming').map((c) => c.line)).toEqual(added.slice(-3));
    expect(list).toHaveLength(1 + 5 * 6);
    const hidden = { ...loginReview, issues: loginReview.issues.map((i) => ({ ...i, category: 'naming' })) };
    expect(reviewStrategies(hidden)).toEqual(list);
    expect(cheapPasses(loginReview)).toEqual([]);
    expect(cheapPasses(totalReview)).toEqual([]);
  });

  it('diagram: empty, starter, complete graphs and chains in palette order', () => {
    const list = diagramStrategies(webhook);
    expect(named(list, 'empty graph')).toEqual({ nodes: [], edges: [] });
    expect(named(list, 'starter graph unchanged')).toEqual(webhook.starterGraph);
    expect(named(list, 'complete graph, sync both').edges).toHaveLength(6 * 5);
    expect(named(list, 'complete graph, sync and async, both').edges).toHaveLength(6 * 5 * 2);
    expect(named(list, 'chain in palette order, async write').edges.map((e) => `${e.from}>${e.to}`)).toEqual(['client-1>app-1', 'app-1>queue-1', 'queue-1>worker-1', 'worker-1>primary-1', 'primary-1>external-1']);
    expect(named(list, 'complete graph, two of each, sync both').nodes).toHaveLength(12);
    expect(diagramStrategies({ ...webhook, reference: readHeavy.reference, assertions: [] })).toEqual(list);
    expect(cheapPasses(readHeavy)).toEqual([]);
    expect(cheapPasses(webhook)).toEqual([]);
  });

  it('only calibrate, review and diagram have strategies', () => {
    for (const ex of [estimateQps, shortener, statusCard]) expect(cheapStrategies(ex), ex.id).toEqual([]);
  });
});

describe('validator rules against cheap strategies', () => {
  it('calibrate: rejects order or length that predicts quality, and any cheap pass', () => {
    // Weakest and shortest first, strongest and longest last.
    const ordered = { ...rateLimiterCal, samples: [{ ...rateLimiterCal.samples[0], text: 'Use Redis. Block when too many.' }, rateLimiterCal.samples[2], rateLimiterCal.samples[1]] };
    expect(interactiveErrors(ordered)).toContainEqual(expect.stringMatching(/ordered by quality/));
    expect(interactiveErrors(ordered)).toContainEqual(expect.stringMatching(/length predicts the score/));
    // Two samples on one dimension, 0 and 3: ranking by position passes.
    const coin = { ...clarityCal, samples: [clarityCal.samples[2], clarityCal.samples[1]] };
    expect(interactiveErrors(coin)).toContainEqual(expect.stringMatching(/^calibrate passes without knowing the answer \(scores by length, ascending, 0-3; /));
    expect(cheapPasses(coin)).toContain('scores by position, ascending, 0-3');
  });

  it('review: needs more fine lines than allowed extras, and rejects a cheap pass', () => {
    expect(interactiveErrors({ ...totalReview, allowedExtra: 1 })).toContainEqual(expect.stringMatching(/more than 1 fine line of the kind its issues are on \(added\); it has 1/));
    // The two issues are exactly the first two added lines, in one category.
    const spec = { id: 'c/m/l/rev-first', type: 'review', diff: '+a = 1\n+b = 2\n+c = 3\n+d = 4\n e = 5', issues: [{ line: 1, category: 'security' }, { line: 2, category: 'security' }] };
    expect(interactiveErrors(spec)).toContainEqual(expect.stringMatching(/passes without knowing the answer \(first 2 added lines as security/));
    expect(interactiveErrors({ ...spec, issues: [{ line: 1, category: 'security' }, { line: 3, category: 'bug' }] })).toEqual([]);
  });

  it('diagram: rejects assertions that a complete graph satisfies, and a chain that passes', () => {
    const threeRules = webhook.assertions.slice(0, 2).concat({ kind: 'path', from: 'client', to: 'primary', mode: 'write', message: 'The order is written' });
    expect(interactiveErrors({ ...webhook, assertions: threeRules })).toContainEqual(expect.stringMatching(/all hold on a complete graph \(async write\)/));
    const chainable = [...threeRules, { kind: 'pathPasses', from: 'client', to: 'primary', through: 'app', message: 'Only through the app' }];
    expect(interactiveErrors({ ...webhook, assertions: chainable })).toContainEqual(expect.stringMatching(/passes without knowing the answer \(chain in palette order, async/));
  });
});

describe('grading rules that make guessing cost', () => {
  it('calibrate: clearly stronger samples must get higher totals', () => {
    // Within 1 everywhere and mean error 0.33, but B (reference 6) and C (reference 4) are tied.
    const tied = gradeInteractive(rateLimiterCal, [[1, 0], [2, 3], [2, 3]]);
    expect(tied.pass).toBe(false);
    expect(tied.results.filter((r) => !r.pass).map((r) => r.name)).toEqual(['Rated the clearly stronger samples above the weaker ones']);
    expect(tied.results.find((r) => !r.pass).message).toBe('1 pair of samples whose quality differs clearly is tied or reversed in your totals.');
    expect(gradeInteractive(rateLimiterCal, referenceAnswer(rateLimiterCal)).results.at(-2)).toMatchObject({ name: 'Rated the clearly stronger samples above the weaker ones', pass: true });
  });

  it('diagram: at most 2 connections per component', () => {
    expect(DIAGRAM_EDGES_PER_NODE).toBe(2);
    const ref = referenceAnswer(readHeavy);
    const extra = graph({ edges: ['client -> lb async read', 'client -> lb async write', 'lb -> app#1 async read', 'lb -> app#2 async read', 'lb -> app#1 async write', 'lb -> app#2 async write'] }).edges;
    const busy = gradeInteractive(readHeavy, { nodes: ref.nodes, edges: [...ref.edges, ...extra] });
    expect(busy.pass).toBe(false);
    expect(busy.results.filter((r) => !r.pass && !r.optional)).toEqual([expect.objectContaining({ name: 'At most 2 connections per component', actual: '15 connections for 7 components' })]);
    expect(gradeInteractive(readHeavy, { nodes: ref.nodes, edges: [...ref.edges, ...extra.slice(1)] }).pass).toBe(true);
  });
});

describe.skipIf(!fs.existsSync(path.resolve('content/build')))('built content', () => {
  it('no cheap strategy passes any active calibrate, review or diagram exercise', () => {
    const retired = new Set(JSON.parse(fs.readFileSync(path.resolve('content/retired.json'), 'utf8')).map((r) => (typeof r === 'string' ? r : r.id)));
    const failures = []; let checked = 0;
    for (const f of fs.readdirSync(path.resolve('content/build')).filter((x) => x.endsWith('.json'))) {
      const course = JSON.parse(fs.readFileSync(path.resolve('content/build', f), 'utf8'));
      for (const m of course.modules) for (const l of m.lessons) for (const ex of l.exercises) {
        if (!['calibrate', 'review', 'diagram'].includes(ex.type) || retired.has(ex.id)) continue;
        checked++;
        const passes = cheapPasses(ex);
        if (passes.length) failures.push(`${ex.id}: ${passes.join('; ')}`);
      }
    }
    expect(checked).toBeGreaterThanOrEqual(25);
    expect(failures).toEqual([]);
  });
});
