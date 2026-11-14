// m-mock (wave 15): diagram exercises (server/diagram-core.mjs) and mock interview mode (server/mock-core.mjs, server/mock.ts).
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  readGraph, checkConstraint, gradeDiagram, diagramErrors, diagramSolutionText, toDfd, boundaryCrossings, toTopology, findSpofs, syncCycle,
} from '../server/diagram-core.mjs';
import { gradeInteractive, interactiveErrors, referenceAnswer, solutionText, INTERACTIVE_TYPES } from '../server/interactive-core.mjs';
import { diagramEx, graph } from '../content/src/_diagram.mjs';
import {
  phaseWindows, planMock, phaseAt, dueEvents, pickFollowUps, navigation, phaseTimes, rubricLevel, contrastScore, scoreSession,
  publicCase, revealCase, validateCase, validateFramework, caseMinutes, caseOrder,
} from '../server/mock-core.mjs';

const MOCKS = path.resolve('content/mocks');
const framework = JSON.parse(fs.readFileSync(path.join(MOCKS, 'framework.json'), 'utf8'));
const caseFiles = fs.readdirSync(path.join(MOCKS, 'cases')).filter((f) => f.endsWith('.json'));
const loadCase = (id) => JSON.parse(fs.readFileSync(path.join(MOCKS, 'cases', `${id}.json`), 'utf8'));

// A checkout design: the order is saved before the event is published, and email is sent by a worker.
const PARTS = [['web', 'client', 'Web app'], ['checkout', 'service', 'Checkout API'], ['orders', 'db', 'Orders DB'],
  ['events', 'queue', 'Order events'], ['mailer', 'worker', 'Email worker'], ['email', 'third-party', 'Email provider'], ['cache', 'cache', 'Product cache']];
const checkout = () => diagramEx({
  slug: 'diagram-checkout', prompt: 'Draw checkout: save the order, publish an event, email the receipt without blocking checkout.',
  parts: PARTS,
  constraints: [
    { rule: 'edge', from: 'checkout', to: 'orders', mode: 'sync', label: 'Checkout saves the order' },
    { rule: 'before', from: 'checkout', first: 'orders', then: 'events', label: 'The order is saved before the event is published' },
    { rule: 'noPath', from: 'checkout', to: 'email', mode: 'sync', label: 'No sync call chain from checkout to the email provider' },
    { rule: 'path', from: 'checkout', to: 'email', label: 'The receipt still reaches the email provider' },
    { rule: 'acyclicSync' },
    { rule: 'absent', node: 'cache', label: 'No product cache is needed here' },
  ],
  reference: { elements: ['web', 'checkout', 'orders', 'events', 'mailer', 'email'], flows: [
    ['web', 'checkout', 'sync', 'POST /orders'], ['checkout', 'orders', 'sync', 'insert order + outbox'], ['orders', 'events', 'async', 'relay publishes'],
    ['events', 'mailer', 'async', 'consume'], ['mailer', 'email', 'sync', 'send receipt']] },
  explanation: 'Saving first and emailing from a worker keeps checkout fast and never loses the event.',
});

describe('diagram graphs', () => {
  it('reads graphs and rejects malformed ones with learner-facing messages', () => {
    expect(readGraph({ elements: [{ id: 'a', kind: 'service', label: ' API ' }], flows: [] }).graph.elements[0].label).toBe('API');
    expect(readGraph({ elements: [{ id: 'a', kind: 'robot', label: 'x' }], flows: [] }).error).toMatch(/unknown kind/);
    expect(readGraph({ elements: [{ id: 'a', kind: 'db', label: 'x' }], flows: [{ id: 'f1', from: 'a', to: 'b', mode: 'sync' }] }).error).toMatch(/not on the diagram/);
    expect(readGraph({ elements: [{ id: 'a', kind: 'db', label: 'x' }], flows: [{ id: 'f1', from: 'a', to: 'a', mode: 'sync' }] }).error).toMatch(/two different/);
    expect(readGraph({ elements: [{ id: 'a', kind: 'db' }, { id: 'a', kind: 'db' }], flows: [] }).error).toMatch(/share the id/);
    expect(readGraph({ elements: [{ id: 'a', kind: 'db' }, { id: 'b', kind: 'db' }], flows: [{ id: 'f', from: 'a', to: 'b', mode: 'maybe' }] }).error).toMatch(/sync or async/);
    expect(readGraph(null).error).toBeTruthy();
  });

  it('checks every rule in the vocabulary', () => {
    const g = readGraph(graph({ elements: [['api', 'service', 'Orders API'], ['db', 'db', 'Orders DB'], ['db2', 'db', 'Shared DB'], ['billing', 'service', 'Billing'],
      ['c', 'cache', 'Cache'], ['q', 'queue', 'Events'], ['w', 'worker', 'Refresher']],
    flows: [['api', 'db', 'sync'], ['api', 'c', 'sync', 'read'], ['api', 'q', 'async'], ['q', 'w', 'async'], ['api', 'db2', 'sync'], ['billing', 'db2', 'sync']] })).graph;
    const ok = (c) => checkConstraint(g, c).pass;
    expect(ok({ rule: 'exists', node: { kind: 'queue' } })).toBe(true);
    expect(ok({ rule: 'exists', node: { kind: 'db' }, min: 3 })).toBe(false);
    expect(ok({ rule: 'exists', node: { kind: 'service', label: 'billing' } })).toBe(true);
    expect(ok({ rule: 'absent', node: { kind: 'third-party' } })).toBe(true);
    expect(ok({ rule: 'edge', from: 'api', to: 'q', mode: 'async' })).toBe(true);
    expect(checkConstraint(g, { rule: 'edge', from: 'api', to: 'q', mode: 'sync' }).message).toMatch(/not sync/);
    expect(ok({ rule: 'noEdge', from: { kind: 'service' }, to: { kind: 'queue' }, mode: 'sync' })).toBe(true);
    expect(ok({ rule: 'path', from: 'api', to: 'w' })).toBe(true);
    expect(ok({ rule: 'noPath', from: 'api', to: 'w', mode: 'sync' })).toBe(true);
    expect(ok({ rule: 'noPath', from: 'api', to: 'w' })).toBe(false);
    // The queue is reachable without going through the database first: publish before persist.
    expect(checkConstraint(g, { rule: 'before', from: 'api', first: 'db', then: 'q' }).message).toMatch(/skips the first step/);
    const single = checkConstraint(g, { rule: 'singleOwner' });
    expect(single.pass).toBe(false);
    expect(single.message).toMatch(/Shared DB: 2 owners/);
    expect(checkConstraint(g, { rule: 'cacheInvalidated' }).message).toMatch(/Nothing invalidates Cache/);
    const fixed = { ...g, flows: [...g.flows, { id: 'inv', from: 'w', to: 'c', mode: 'async' }] };
    expect(checkConstraint(fixed, { rule: 'cacheInvalidated' }).pass).toBe(true);
    expect(checkConstraint({ ...g, flows: [...g.flows, { id: 'lbl', from: 'billing', to: 'c', mode: 'sync', label: 'invalidate plan' }] }, { rule: 'cacheInvalidated' }).pass).toBe(true);
    expect(ok({ rule: 'acyclicSync' })).toBe(true);
    const cyclic = { ...g, flows: [...g.flows, { id: 'back', from: 'db', to: 'api', mode: 'sync' }] };
    expect(syncCycle(cyclic)).toEqual(['api', 'db', 'api']);
    expect(checkConstraint(cyclic, { rule: 'acyclicSync' }).message).toMatch(/Orders API → Orders DB → Orders API/);
    // An async back edge is not a sync cycle.
    expect(checkConstraint({ ...g, flows: [...g.flows, { id: 'back', from: 'w', to: 'api', mode: 'async' }] }, { rule: 'acyclicSync' }).pass).toBe(true);
  });
});

describe('diagram exercises', () => {
  it('builds with diagramEx, passes the reference, and names each unmet constraint', () => {
    const ex = checkout();
    expect(diagramErrors(ex)).toEqual([]);
    expect(gradeDiagram(ex, ex.reference).pass).toBe(true);
    // Checkout calls the email provider directly and publishes before saving.
    const naive = graph({ elements: ['web', 'checkout', 'orders', 'events', 'email'], flows: [['web', 'checkout', 'sync'], ['checkout', 'email', 'sync'], ['checkout', 'events', 'async'], ['checkout', 'orders', 'sync']] }, ex.parts);
    const graded = gradeDiagram(ex, naive);
    expect(graded.pass).toBe(false);
    expect(graded.results.filter((r) => !r.pass).map((r) => r.name)).toEqual([
      'The order is saved before the event is published', 'No sync call chain from checkout to the email provider']);
    expect(graded.results.find((r) => r.name.startsWith('No sync')).message).toMatch(/chain Checkout API → Email provider/);
    expect(graded.results.find((r) => r.name === 'No cycle among sync calls')).toMatchObject({ pass: true });
    expect(gradeDiagram(ex, { elements: [], flows: [] }).results[0].message).toMatch(/Add boxes/);
    expect(diagramSolutionText(ex)).toMatch(/Checkout API → Orders DB \(sync\): insert order \+ outbox/);
  });

  it('plugs into interactive-core (type list, grading, schema, reference, solution)', () => {
    const ex = checkout();
    expect(INTERACTIVE_TYPES).toContain('diagram');
    expect(interactiveErrors(ex)).toEqual([]);
    expect(gradeInteractive(ex, referenceAnswer(ex)).pass).toBe(true);
    expect(solutionText(ex)).toMatch(/^Boxes:/);
    expect(gradeInteractive(ex, 'nonsense').pass).toBe(false);
  });

  it('rejects broken authoring: unknown rules, bad selectors, failing references, trivial starts', () => {
    const ex = checkout();
    expect(diagramErrors({ ...ex, constraints: [...ex.constraints, { rule: 'teleport' }] })).toContainEqual(expect.stringMatching(/unknown rule teleport/));
    expect(diagramErrors({ ...ex, constraints: [...ex.constraints, { rule: 'edge', from: 'ghost', to: 'orders' }] })).toContainEqual(expect.stringMatching(/"ghost", which is not a part/));
    expect(diagramErrors({ ...ex, constraints: [...ex.constraints, { rule: 'edge', from: 'checkout', to: 'cache', label: 'x' }] })).toContainEqual(expect.stringMatching(/reference answer does not pass/));
    expect(diagramErrors({ ...ex, constraints: [{ rule: 'exists', node: { kind: 'robot' } }, { rule: 'acyclicSync' }] })).toContainEqual(expect.stringMatching(/unknown kind robot/));
    expect(diagramErrors({ ...ex, constraints: [{ rule: 'acyclicSync' }, { rule: 'absent', node: { kind: 'cdn' } }] })).toContainEqual(expect.stringMatching(/already passes/));
    expect(() => diagramEx({ slug: 'x', prompt: 'p', explanation: 'e', parts: PARTS, constraints: [{ rule: 'acyclicSync' }], reference: {} })).toThrow(/2\+ constraints/);
  });

  it('grades critique items: found, named correctly, no false alarms, with mechanically proven flaws', () => {
    const ex = diagramEx({
      slug: 'critique-checkout', task: 'critique', prompt: 'Review this checkout design.',
      given: { elements: [['web', 'client', 'Web app'], ['api', 'service', 'Checkout API'], ['stripe', 'third-party', 'Payments'], ['db', 'db', 'Orders DB'], ['c', 'cache', 'Price cache']],
        flows: [{ id: 'f1', from: 'web', to: 'api', mode: 'sync' }, { id: 'f2', from: 'api', to: 'stripe', mode: 'sync', label: 'charge' }, { id: 'f3', from: 'api', to: 'db', mode: 'sync' }, { id: 'f4', from: 'api', to: 'c', mode: 'sync', label: 'read' }] },
      flaws: [
        { target: 'db', tag: 'spof', why: 'One database with no replica: losing it stops every checkout.' },
        { target: 'c', tag: 'cache-no-invalidation', why: 'Prices change, but nothing evicts the cached price, so checkout can charge a stale price.' },
      ],
      explanation: 'Name what each flaw costs and the smallest fix.',
    });
    expect(diagramErrors(ex)).toEqual([]);
    expect(gradeDiagram(ex, referenceAnswer(ex)).pass).toBe(true);
    const partial = gradeDiagram(ex, [{ target: 'db', tag: 'shared-db' }, { target: 'f1', tag: 'no-auth' }]);
    expect(partial.results.map((r) => [r.pass, r.message])).toEqual([[false, '1 of 2 found.'], [false, '1 flagged item has a tag that is not the main problem.'], [false, '1 flagged item is fine as drawn.']]);
    // The validator proves tags a graph can show: f3 is not a third-party call, and the cache is not a SPOF.
    expect(diagramErrors({ ...ex, flaws: [...ex.flaws, { target: 'f3', tag: 'sync-third-party', why: 'This is wrong on purpose for the test.' }] })).toContainEqual(expect.stringMatching(/sync-third-party must target/));
    expect(diagramErrors({ ...ex, flaws: [{ target: 'c', tag: 'spof', why: 'The cache is not actually on the client-to-database path.' }] })).toContainEqual(expect.stringMatching(/spof must target/));
    expect(diagramErrors({ ...ex, flaws: [{ target: 'nope', tag: 'spof', why: 'Points to nothing on the diagram at all.' }] })).toContainEqual(expect.stringMatching(/target must be/));
    expect(solutionText(ex)).toMatch(/Orders DB: Single point of failure/);
  });

  it('adapts graphs to the course 59 and 60 analyzers', () => {
    const g = readGraph(graph({ elements: [['web', 'client', 'Web'], ['lb', 'service', 'Balancer'], ['app', 'service', 'App', 2], ['db', 'db', 'DB'], ['pay', 'third-party', 'Payments']],
      flows: [['web', 'lb', 'sync'], ['lb', 'app', 'sync'], ['app', 'db', 'sync'], ['app', 'pay', 'sync']] })).graph;
    expect(boundaryCrossings(toDfd(g)).map((c) => c.id)).toEqual(['f1', 'f3', 'f4']);
    // Same rules as course 60's reference: the replicated app tier is not a SPOF, the balancer and the database are.
    expect(findSpofs(toTopology(g))).toEqual({ spofs: ['db', 'lb', 'web'], external: [], zones: [] });
    // Course 60's own first test case gives the same answer through the ported analyzer.
    expect(findSpofs({ entries: ['lb'], sinks: ['db', 'stripe'], edges: [['lb', 'app'], ['app', 'db'], ['app', 'stripe'], ['app', 'cache'], ['cache', 'app']],
      groups: { app: ['app1', 'app2'] }, zones: { 'az-a': ['lb', 'app1', 'db', 'cache'], 'az-b': ['app2'] }, external: ['stripe'] }))
      .toEqual({ spofs: ['db', 'lb'], external: ['stripe'], zones: ['az-a'] });
  });
});

describe('mock interview logic', () => {
  const billing = loadCase('billing');

  it('has a valid framework and six valid case files', () => {
    expect(validateFramework(framework)).toEqual([]);
    // At least the six original cases; later waves add more (no exact count).
    expect(caseFiles.length).toBeGreaterThanOrEqual(6);
    for (const f of caseFiles) expect(validateCase(JSON.parse(fs.readFileSync(path.join(MOCKS, 'cases', f), 'utf8')), framework), f).toEqual([]);
  });

  it('lays out 45- and 25-minute clocks with the course 54 budgets', () => {
    const full = phaseWindows(framework, 45);
    expect(full.map((p) => (p.end - p.start) / 60)).toEqual([5, 5, 5, 5, 10, 10, 5]);
    expect(full.at(-1).end).toBe(45 * 60);
    expect(phaseWindows(framework, 25).at(-1).end).toBe(25 * 60);
    const plan = planMock(framework, billing, { minutes: 45, seed: 0 });
    expect(phaseAt(plan, 0)).toBe('requirements');
    expect(phaseAt(plan, 5 * 60)).toBe('estimates');
    expect(phaseAt(plan, 45 * 60)).toBe('overtime');
  });

  it('injects a redirect and two follow-ups at set times, rotating by seed', () => {
    const plan = planMock(framework, billing, { minutes: 45, seed: 0 });
    expect(plan.events.map((e) => [e.kind, e.at / 60])).toEqual([['redirect', 32.5], ['followup', 37], ['followup', 40]]);
    const [a, b] = plan.events.filter((e) => e.kind === 'followup').map((e) => billing.followUps.find((f) => f.id === e.id));
    expect(a.structure).not.toBe(b.structure);
    expect(dueEvents(plan, 33 * 60).map((e) => e.kind)).toEqual(['redirect']);
    expect(dueEvents(plan, 41 * 60, [plan.events[0].id]).length).toBe(2);
    const short = planMock(framework, billing, { minutes: 25, seed: 0 });
    expect(short.events.every((e) => e.at < 25 * 60)).toBe(true);
    const pairs = new Set([0, 1, 2, 3, 4, 5].map((seed) => planMock(framework, billing, { seed }).events.slice(1).map((e) => e.id).join('+')));
    expect(pairs.size).toBe(6);
    expect(planMock(framework, billing, { seed: 1 }).events[0].id).not.toBe(planMock(framework, billing, { seed: 0 }).events[0].id);
    expect(pickFollowUps([{ id: 'x', structure: 'scale' }, { id: 'y', structure: 'scale' }], 3).map((f) => f.id)).toEqual(['x', 'y']);
  });

  it('runs a mid-level round on its own 25-minute clock and lists mid rounds first (int1)', () => {
    const mids = caseFiles.map((f) => loadCase(f.replace(/\.json$/, ''))).filter((c) => c.level === 'mid');
    expect(mids.length).toBeGreaterThan(0);
    const mid = mids[0];
    expect(caseMinutes(mid)).toBe(25);
    expect(caseMinutes(billing)).toBe(45);
    expect(planMock(framework, mid, { seed: 0 }).minutes).toBe(25);
    expect(planMock(framework, mid, { minutes: 45, seed: 0 }).minutes).toBe(45);
    expect(planMock(framework, mid, { minutes: Number(undefined), seed: 0 }).minutes).toBe(25);
    expect(publicCase(mid)).toMatchObject({ level: 'mid', minutes: 25 });
    expect(publicCase(billing)).not.toHaveProperty('level');
    expect([billing, mid].sort(caseOrder)[0].id).toBe(mid.id);
    expect(validateCase({ ...mid, level: 'junior' }, framework).join(' ')).toMatch(/level must be/);
    expect(validateCase({ ...mid, minutes: 30 }, framework).join(' ')).toMatch(/minutes must be/);
  });

  it('scores navigation, time per phase, rubric levels and contrasting cases', () => {
    const plan = planMock(framework, billing, { minutes: 45, seed: 0 });
    const nav = navigation(billing, [{ id: 'retries', at: 40 }, { id: 'logo', at: 60 }, { id: 'scale', at: 90 }, { id: 'where', at: 400 }], plan);
    expect(nav.found).toBe(2);
    expect(nav.hidden.find((h) => h.id === 'no-double')).toMatchObject({ found: true, at: 40 });
    expect(nav.hidden.find((h) => h.id === 'immutable').found).toBe(false);
    expect(nav).toMatchObject({ total: 4, asked: 4, noise: 1, late: 1, numbers: true });
    const times = phaseTimes(plan, [{ id: 'requirements', start: 0, end: 420 }, { id: 'estimates', start: 420, end: 500 }, { id: 'requirements', start: 500, end: 560 }]);
    expect(times[0]).toMatchObject({ id: 'requirements', budget: 300, spent: 480, over: 180 });
    expect(times[1].spent).toBe(80);
    expect(times[6].spent).toBe(0);
    const mids = billing.rubric.filter((r) => r.level === 'mid').map((r) => r.id);
    const seniors = billing.rubric.filter((r) => r.level === 'senior').map((r) => r.id);
    expect(rubricLevel(billing.rubric, mids.slice(1)).level).toBe('not-yet');
    expect(rubricLevel(billing.rubric, mids).level).toBe('mid');
    expect(rubricLevel(billing.rubric, [...mids, ...seniors.slice(0, 2)])).toMatchObject({ level: 'senior', mid: 4, senior: 2, seniorTotal: 3 });
    const right = billing.contrast.deltas.filter((d) => d.senior).map((d) => d.id);
    expect(contrastScore(billing.contrast, right)).toMatchObject({ correct: billing.contrast.deltas.length });
    expect(contrastScore(billing.contrast, ['unique-key']).correct).toBe(billing.contrast.deltas.length - right.length - 1);
    const scored = scoreSession(billing, plan, { asked: [], phaseLog: [], notes: { requirements: 'no double charges, credit notes' },
      diagram: graph({ elements: [['w', 'worker', 'Billing run'], ['p', 'third-party', 'Stripe']], flows: [['w', 'p', 'sync']] }), followUps: [{ id: 'x', answer: 'queue it' }], redirect: null });
    expect(scored.words.requirements).toBe(5);
    expect(scored.diagram.find((c) => c.name.startsWith('Renewal charges'))).toMatchObject({ pass: true });
    expect(scored.followUpsAnswered).toBe(1);
  });

  it('keeps the answer key out of the run payload and puts it in the reveal', () => {
    const pub = JSON.stringify(publicCase(billing));
    for (const secret of ['reveals', 'hidden', 'modelAnswer', 'rubric', 'lookFor', 'contrast', billing.followUps[0].model.slice(0, 40)]) expect(pub).not.toContain(secret);
    const reveal = revealCase(billing, framework);
    expect(reveal.hidden.find((h) => h.id === 'no-double').askedBy[0]).toMatch(/fails partway/);
    expect(reveal.followUps[0].steps.length).toBeGreaterThan(2);
    expect(JSON.stringify(reveal.contrast)).not.toMatch(/"senior":(true|false)/);
  });

  it('reports schema problems in a case file', () => {
    const broken = { ...billing, clarify: billing.clarify.filter((q) => !q.reveals?.includes('immutable')), followUps: billing.followUps.slice(0, 2) };
    const errs = validateCase(broken, framework);
    expect(errs).toContainEqual(expect.stringMatching(/no question reveals hidden requirement immutable/));
    expect(errs).toContainEqual(expect.stringMatching(/3\+ follow-ups/));
  });

  it('accepts key idea fields on a case, its follow-ups, deltas and rubric items, and rejects malformed ones (k2)', () => {
    const tagged = {
      ...billing, keyIdeas: ['async-js/patterns/retry-backoff'],
      followUps: billing.followUps.map((f, i) => (i === 0 ? { ...f, idea: 'async-js/patterns/retry-backoff' } : f)),
      rubric: billing.rubric.map((r, i) => (i === 0 ? { ...r, idea: 'http-rest/semantics/idempotent-methods' } : r)),
      contrast: { ...billing.contrast, deltas: billing.contrast.deltas.map((d, i) => (i === 0 ? { ...d, idea: 'sql-data/tx/unique-keys' } : d)) },
    };
    expect(validateCase(tagged, framework)).toEqual([]);
    const bad = { ...tagged, keyIdeas: ['Not An Id'], rubric: billing.rubric.map((r, i) => (i === 0 ? { ...r, idea: 42 } : r)) };
    const errs = validateCase(bad, framework);
    expect(errs).toContainEqual(expect.stringMatching(/keyIdeas must be distinct key idea ids/));
    expect(errs).toContainEqual(expect.stringMatching(/rubric item .*: idea must be a key idea id/));
  });
});

describe('mock sessions and routes (server/mock.ts)', () => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-mock-test-'));
  const original = { data: process.env.BOOTFORGE_DATA, content: process.env.BOOTFORGE_CONTENT };
  let mock, content, database, server, base;
  beforeAll(async () => {
    process.env.BOOTFORGE_DATA = scratch;
    const build = path.join(scratch, 'content');
    fs.mkdirSync(build);
    const ex = { ...checkout(), id: 'fixture/m/l/diagram-checkout' };
    fs.writeFileSync(path.join(build, 'fixture.json'), JSON.stringify({ id: 'fixture', order: 1, title: 'Fixture', description: 'A fixture course.', modules: [{ id: 'm', title: 'M', lessons: [{ id: 'l', title: 'L', explanation: 'Draw it.', exercises: [ex] }] }] }));
    process.env.BOOTFORGE_CONTENT = build;
    database = await import('../server/db.ts');
    mock = await import('../server/mock.ts');
    content = await import('../server/content.ts');
    content.loadContent();
    const express = (await import('express')).default;
    const app = express();
    app.use(express.json());
    mock.registerMock(app);
    await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
    base = `http://127.0.0.1:${server.address().port}`;
  }, 120000);
  afterAll(() => {
    server?.close();
    database?.db.close();
    for (const [k, v] of [['BOOTFORGE_DATA', original.data], ['BOOTFORGE_CONTENT', original.content]]) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    fs.rmSync(scratch, { recursive: true, force: true });
  });
  const call = async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: res.status, body: await res.json() };
  };

  it('strips the diagram answer key in toPublic', () => {
    const pub = content.toPublic(content.getExercise('fixture/m/l/diagram-checkout'));
    expect(pub).toMatchObject({ type: 'diagram', task: 'build', checkCount: 6 });
    expect(pub.reference).toBeUndefined();
    expect(pub.constraints).toBeUndefined();
    expect(pub.explanation).toBeUndefined();
    expect(pub.parts.length).toBe(7);
  });

  it('creates the mock_sessions table', () => {
    expect(database.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'mock_sessions'").get()).toBeTruthy();
  });

  it('runs a whole mock over HTTP: list, start, finish, grade, history, review', async () => {
    const list = await call('GET', '/api/mock/cases');
    expect(list.status).toBe(200);
    expect(list.body.cases.map((c) => c.id)).toEqual(expect.arrayContaining(['billing', 'metering', 'flag-service', 'bulk-io', 'audit-platform', 'approvals']));
    expect(list.body.cases.length).toBe(caseFiles.length);
    const started = await call('GET', '/api/mock/cases/billing?minutes=25');
    expect(started.body.plan).toMatchObject({ minutes: 25, seed: 0 });
    expect(JSON.stringify(started.body.case)).not.toContain('reveals');
    const [redirect, follow1] = started.body.plan.events;
    const finished = await call('POST', '/api/mock/sessions', {
      caseId: 'billing', minutes: 25, seed: 0, elapsed: 1500,
      asked: [{ id: 'retries', at: 30 }, { id: 'edits', at: 60 }, { id: 'logo', at: 70 }, { id: 'not-a-question', at: 80 }],
      phaseLog: [{ id: 'requirements', start: 0, end: 200 }, { id: 'estimates', start: 200, end: 300 }, { id: 'bogus', start: 300, end: 900 }],
      notes: { requirements: 'never double charge', 'not-a-phase': 'dropped' },
      diagram: graph({ elements: [['w', 'worker', 'Billing run'], ['p', 'third-party', 'Stripe']], flows: [['w', 'p', 'sync']] }),
      followUps: [{ id: follow1.id, answer: 'queue and retry with the same keys' }], redirect: { id: redirect.id, answer: 'state machine' },
    });
    expect(finished.status).toBe(200);
    expect(finished.body.score.navigation).toMatchObject({ found: 2, total: 4, asked: 3, noise: 1 });
    expect(finished.body.score.phases.find((p) => p.id === 'requirements')).toMatchObject({ spent: 200, budget: 180 });
    expect(finished.body.score.followUpsAnswered).toBe(2);
    expect(finished.body.reveal.modelAnswer.length).toBeGreaterThan(3);
    const bad = await call('POST', '/api/mock/sessions', { caseId: 'billing', minutes: 45, seed: 0, elapsed: 10, diagram: { elements: [{ id: 'a', kind: 'robot' }], flows: [] } });
    expect(bad.status).toBe(400);
    const mids = (await call('GET', `/api/mock/sessions/${finished.body.id}`)).body.reveal.rubric.filter((r) => r.level === 'mid').map((r) => r.id);
    const graded = await call('PUT', `/api/mock/sessions/${finished.body.id}/grade`, { rubric: [...mids, 'unknown'], deltas: ['spike-rate', 'unique-key'] });
    expect(graded.body).toMatchObject({ level: 'mid', mid: 4, senior: 0 });
    expect(graded.body.rubric).not.toContain('unknown');
    expect(graded.body.contrast.items.find((i) => i.id === 'unique-key')).toMatchObject({ correct: false, senior: false });
    const history = await call('GET', '/api/mock/sessions?case=billing');
    expect(history.body[0]).toMatchObject({ caseId: 'billing', found: 2, total: 4, level: 'mid', minutes: 25 });
    const review = await call('GET', `/api/mock/sessions/${finished.body.id}`);
    expect(review.body.answer.notes).toEqual({ requirements: 'never double charge' });
    expect(review.body.grade.level).toBe('mid');
    // The next mock of the same case rotates its follow-ups.
    const again = await call('GET', '/api/mock/cases/billing?minutes=25');
    expect(again.body.plan.seed).toBe(1);
    expect((await call('GET', '/api/mock/cases/nope')).status).toBe(404);
  });
});
