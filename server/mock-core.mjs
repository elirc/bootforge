// Mock interview mode: pure, deterministic logic (no I/O) shared by server/mock.ts, content/mocks/build.mjs and tests.
// Case files: content/mocks/cases/<id>.json; framework (phase budgets, follow-up structures): content/mocks/framework.json.
import { RULES, checkConstraint, describeConstraint, readGraph, DIAGRAM_KINDS } from './diagram-core.mjs';

export const MOCK_LENGTHS = [45, 25];
/** Case levels: a full loop (no `level`) or a 25-minute mid-level API and data-model round (`level: 'mid'`). */
export const MOCK_LEVELS = ['mid'];
/** The clock a case runs on by default: its `minutes` when that is a mock length, else 45. */
export const caseMinutes = (mock) => (MOCK_LENGTHS.includes(mock?.minutes) ? mock.minutes : 45);
/** Mid-level rounds first, then by `order` (the picker's order). */
export const caseOrder = (a, b) => (a.level === 'mid' ? 0 : 1) - (b.level === 'mid' ? 0 : 1) || a.order - b.order;
export const STRUCTURES = ['scale', 'whale', 'failure', 'correctness', 'change', 'operability'];
const PHASE_IDS = ['requirements', 'estimates', 'api', 'data-model', 'high-level', 'deep-dives', 'wrap-up'];
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** A key idea id, `course/module/slug` (same rule as ideas-core.mjs IDEA_ID). */
const IDEA_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
const nonEmpty = (v, min = 1) => typeof v === 'string' && v.trim().length >= min;

// ---------- the clock ----------

/** Phase windows in seconds for a 45- or 25-minute mock (course 54's budgets; `short` for 25). */
export function phaseWindows(framework, minutes) {
  let t = 0;
  return framework.phases.map((p) => {
    const length = (minutes === 25 ? p.short : p.minutes) * 60;
    const w = { id: p.id, title: p.title, start: t, end: t + length, prompt: p.prompt };
    t += length;
    return w;
  });
}

/** Two follow-ups with different answer structures, rotated by seed so repeat mocks of a case differ. */
export function pickFollowUps(bank, seed) {
  const pairs = [];
  for (let i = 0; i < bank.length; i++) for (let j = i + 1; j < bank.length; j++) if (bank[i].structure !== bank[j].structure) pairs.push([bank[i], bank[j]]);
  if (!pairs.length) return bank.slice(0, 2);
  return pairs[((seed % pairs.length) + pairs.length) % pairs.length];
}

/**
 * The plan for one mock: phase windows plus three injected interviewer moments at set times:
 * a "skip that, go deeper on X" redirect early in the deep dive, a follow-up late in the deep dive,
 * and a second follow-up as the wrap-up starts.
 */
/** @param {{ minutes?: number, seed?: number }} [options] */
export function planMock(framework, mock, { minutes = NaN, seed = 0 } = {}) {
  // An unknown or missing length falls back to the case's own clock (25 for a mid-level round).
  const length = MOCK_LENGTHS.includes(minutes) ? minutes : caseMinutes(mock);
  const phases = phaseWindows(framework, length);
  const deep = phases.find((p) => p.id === 'deep-dives');
  const wrap = phases.find((p) => p.id === 'wrap-up');
  const span = deep.end - deep.start;
  const [first, second] = pickFollowUps(mock.followUps, seed);
  const redirect = mock.redirects[((seed % mock.redirects.length) + mock.redirects.length) % mock.redirects.length];
  const events = [
    { at: deep.start + Math.round(span * 0.25), kind: 'redirect', id: redirect.id },
    { at: deep.start + Math.round(span * 0.7), kind: 'followup', id: first.id },
    { at: wrap.start, kind: 'followup', id: second.id },
  ];
  return { minutes: length, seed, phases, events };
}

/** The phase window the clock is in at `sec` seconds ('overtime' after the last one). */
export function phaseAt(plan, sec) {
  return plan.phases.find((p) => sec >= p.start && sec < p.end)?.id ?? 'overtime';
}

/** Events whose time has come by `sec` and are not yet shown. */
export function dueEvents(plan, sec, shown = []) {
  return plan.events.filter((e) => e.at <= sec && !shown.includes(e.id));
}

// ---------- scoring ----------

/** Seconds spent per phase from the learner's phase log ([{ id, start, end }]), against each phase's budget. */
export function phaseTimes(plan, log) {
  return plan.phases.map((p) => {
    const spent = (log ?? []).filter((l) => l.id === p.id).reduce((s, l) => s + Math.max(0, (l.end ?? l.start) - l.start), 0);
    const budget = p.end - p.start;
    return { id: p.id, title: p.title, budget, spent, over: spent - budget };
  });
}

/** Which hidden requirements the asked questions surfaced, and how well the questions were chosen. */
export function navigation(mock, asked, plan) {
  const askedIds = new Set((asked ?? []).map((a) => a.id));
  const byId = new Map(mock.clarify.map((q) => [q.id, q]));
  const reqEnd = plan?.phases.find((p) => p.id === 'requirements')?.end ?? Infinity;
  const foundAt = new Map();
  for (const a of asked ?? []) for (const h of byId.get(a.id)?.reveals ?? []) if (!foundAt.has(h)) foundAt.set(h, a.at ?? 0);
  const hidden = mock.hidden.map((h) => ({ id: h.id, text: h.text, found: foundAt.has(h.id), at: foundAt.get(h.id) ?? null }));
  const noise = [...askedIds].filter((id) => byId.get(id)?.noise).length;
  const late = (asked ?? []).filter((a) => byId.has(a.id) && (a.at ?? 0) >= reqEnd).length;
  const numbers = mock.clarify.some((q) => q.numbers && askedIds.has(q.id));
  return { hidden, found: hidden.filter((h) => h.found).length, total: hidden.length, asked: askedIds.size, noise, late, numbers };
}

/** Soft diagram hints for the mock answer: each check with pass/fail, or null when nothing was drawn. */
export function diagramHints(mock, diagram) {
  const read = readGraph(diagram ?? {});
  if (read.error || !read.graph.elements.length) return null;
  return (mock.diagramChecks ?? []).map((c) => ({ name: c.label ?? describeConstraint(c), ...checkConstraint(read.graph, c) }));
}

/** Score a finished session (everything except the self-grade, which arrives later). */
export function scoreSession(mock, plan, session) {
  const words = Object.fromEntries(PHASE_IDS.map((id) => [id, String(session.notes?.[id] ?? '').trim().split(/\s+/).filter(Boolean).length]));
  return {
    navigation: navigation(mock, session.asked, plan),
    phases: phaseTimes(plan, session.phaseLog),
    diagram: diagramHints(mock, session.diagram),
    words,
    followUpsAnswered: (session.followUps ?? []).filter((f) => nonEmpty(f.answer)).length + (nonEmpty(session.redirect?.answer) ? 1 : 0),
  };
}

/** Self-grade: Mid bar = every mid item; Senior = every mid item plus at least two thirds of the senior items. */
export function rubricLevel(rubric, ticked) {
  const set = new Set(ticked ?? []);
  const mid = rubric.filter((r) => r.level === 'mid'), senior = rubric.filter((r) => r.level === 'senior');
  const midTicked = mid.filter((r) => set.has(r.id)).length, seniorTicked = senior.filter((r) => set.has(r.id)).length;
  const level = midTicked < mid.length ? 'not-yet' : seniorTicked >= Math.ceil(senior.length * 2 / 3) ? 'senior' : 'mid';
  return { mid: midTicked, midTotal: mid.length, senior: seniorTicked, seniorTotal: senior.length, level };
}

/** Contrasting cases: the learner marks which statements only the senior answer makes. */
export function contrastScore(contrast, marked) {
  const set = new Set(marked ?? []);
  const items = contrast.deltas.map((d) => ({ id: d.id, senior: d.senior, marked: set.has(d.id), correct: set.has(d.id) === d.senior, why: d.why }));
  return { correct: items.filter((i) => i.correct).length, total: items.length, items };
}

// ---------- what the client sees ----------

/** Case data for the run: clarifying questions with their scripted answers, but no hidden list, reveals, model or rubric. */
export function publicCase(mock) {
  return {
    id: mock.id, title: mock.title, summary: mock.summary, prompt: mock.prompt,
    ...(mock.level === 'mid' ? { level: 'mid' } : {}), minutes: caseMinutes(mock),
    clarify: mock.clarify.map((q) => ({ id: q.id, q: q.q, a: q.a })),
    followUps: mock.followUps.map((f) => ({ id: f.id, structure: f.structure, ask: f.ask })),
    redirects: mock.redirects.map((r) => ({ id: r.id, say: r.say })),
  };
}

/** Everything shown after the mock: hidden requirements, numbers, model answer, rubric, follow-up models, contrast. */
export function revealCase(mock, framework) {
  const senior = mock.modelAnswer.map((s) => (s.title ? `${s.title}: ${s.text}` : s.text)).join('\n\n');
  return {
    hidden: mock.hidden.map((h) => ({ ...h, askedBy: mock.clarify.filter((q) => q.reveals?.includes(h.id)).map((q) => q.q) })),
    numbers: mock.numbers, modelAnswer: mock.modelAnswer, rubric: mock.rubric,
    midSenior: mock.midSenior, mistakes: mock.mistakes, source: mock.source,
    followUps: mock.followUps.map((f) => ({ ...f, structureTitle: framework.structures[f.structure]?.title, steps: framework.structures[f.structure]?.steps ?? [] })),
    redirects: mock.redirects,
    contrast: { mid: mock.contrast.mid, senior, deltas: mock.contrast.deltas.map((d) => ({ id: d.id, text: d.text })) },
  };
}

// ---------- schema ----------

export function validateFramework(fw) {
  const errs = [];
  if (!isObj(fw) || !Array.isArray(fw.phases)) return ['framework needs phases'];
  if (fw.phases.map((p) => p.id).join() !== PHASE_IDS.join()) errs.push(`phases must be ${PHASE_IDS.join(', ')} in order`);
  const sum = (k) => fw.phases.reduce((s, p) => s + (p[k] ?? 0), 0);
  if (sum('minutes') !== 45) errs.push('full budgets must add up to 45 minutes');
  if (sum('short') !== 25) errs.push('short budgets must add up to 25 minutes');
  for (const p of fw.phases) if (!nonEmpty(p.title) || !nonEmpty(p.prompt, 20)) errs.push(`phase ${p.id} needs a title and a prompt`);
  for (const s of STRUCTURES) if (!isObj(fw.structures?.[s]) || !Array.isArray(fw.structures[s].steps) || fw.structures[s].steps.length < 3) errs.push(`structure ${s} needs a title and 3+ steps`);
  return errs;
}

function checkErrors(c, at) {
  const spec = isObj(c) ? RULES[c.rule] : undefined;
  if (!spec) return [`${at} has unknown rule ${c?.rule}`];
  const errs = [];
  for (const k of spec.required) if (c[k] === undefined) errs.push(`${at} needs ${k}`);
  for (const k of ['node', 'from', 'to', 'first', 'then', 'store', 'owner', 'cache']) {
    if (c[k] === undefined) continue;
    // A mock diagram is free-form, so checks select by kind and label words, never by id.
    if (!isObj(c[k]) || c[k].id !== undefined || (c[k].kind === undefined && c[k].label === undefined)) errs.push(`${at} ${k} must select by kind or label`);
    for (const kind of [].concat(c[k]?.kind ?? [])) if (!DIAGRAM_KINDS.includes(kind)) errs.push(`${at} has unknown kind ${kind}`);
  }
  if (!nonEmpty(c.label)) errs.push(`${at} needs a label`);
  return errs;
}

/** Schema problems for one built case file (empty when valid). */
export function validateCase(mock, framework) {
  const errs = [];
  for (const k of ['id', 'title', 'summary', 'prompt', 'numbers']) if (!nonEmpty(mock[k])) errs.push(`missing ${k}`);
  if (!Number.isInteger(mock.order)) errs.push('order must be a whole number');
  if (mock.level !== undefined && !MOCK_LEVELS.includes(mock.level)) errs.push(`level must be one of ${MOCK_LEVELS.join(', ')} (or absent for a full loop)`);
  if (mock.minutes !== undefined && !MOCK_LENGTHS.includes(mock.minutes)) errs.push(`minutes must be one of ${MOCK_LENGTHS.join(', ')}`);
  const ids = (list) => (list ?? []).map((x) => x.id);
  const unique = (list, what) => { if (new Set(ids(list)).size !== (list ?? []).length) errs.push(`${what} ids must be unique`); };
  if (!Array.isArray(mock.hidden) || mock.hidden.length < 3) errs.push('needs 3+ hidden requirements');
  for (const h of mock.hidden ?? []) if (!nonEmpty(h.id) || !nonEmpty(h.text, 15)) errs.push(`hidden requirement ${h.id} needs text`);
  unique(mock.hidden, 'hidden');
  const hiddenIds = new Set(ids(mock.hidden));
  if (!Array.isArray(mock.clarify) || mock.clarify.length < 7) errs.push('needs 7+ clarifying questions');
  unique(mock.clarify, 'clarify');
  for (const q of mock.clarify ?? []) {
    if (!nonEmpty(q.q, 15) || !nonEmpty(q.a, 15)) errs.push(`question ${q.id} needs a question and an answer`);
    for (const r of q.reveals ?? []) if (!hiddenIds.has(r)) errs.push(`question ${q.id} reveals unknown requirement ${r}`);
    if (q.noise && q.reveals?.length) errs.push(`question ${q.id} is noise but reveals a requirement`);
  }
  for (const h of hiddenIds) if (!(mock.clarify ?? []).some((q) => q.reveals?.includes(h))) errs.push(`no question reveals hidden requirement ${h}`);
  if (!(mock.clarify ?? []).some((q) => q.numbers)) errs.push('one question must reveal the numbers');
  if ((mock.clarify ?? []).filter((q) => q.noise).length < 2) errs.push('needs 2+ noise questions (questions that change nothing)');
  if (!Array.isArray(mock.followUps) || mock.followUps.length < 3) errs.push('needs 3+ follow-ups');
  unique(mock.followUps, 'follow-up');
  if (new Set((mock.followUps ?? []).map((f) => f.structure)).size < 3) errs.push('follow-ups must use 3+ different structures');
  for (const f of mock.followUps ?? []) {
    if (!STRUCTURES.includes(f.structure)) errs.push(`follow-up ${f.id} has unknown structure ${f.structure}`);
    if (!nonEmpty(f.ask, 20) || !nonEmpty(f.model, 120) || !Array.isArray(f.lookFor) || f.lookFor.length < 3) errs.push(`follow-up ${f.id} needs an ask, 3+ lookFor items and a model answer`);
  }
  if (!Array.isArray(mock.redirects) || !mock.redirects.length) errs.push('needs 1+ redirect');
  unique(mock.redirects, 'redirect');
  for (const r of mock.redirects ?? []) if (!nonEmpty(r.say, 20) || !nonEmpty(r.model, 120) || !Array.isArray(r.lookFor) || r.lookFor.length < 3) errs.push(`redirect ${r.id} needs say, 3+ lookFor items and a model answer`);
  const allEventIds = [...ids(mock.followUps), ...ids(mock.redirects)];
  if (new Set(allEventIds).size !== allEventIds.length) errs.push('follow-up and redirect ids must not collide');
  if (!Array.isArray(mock.modelAnswer) || mock.modelAnswer.length < 4) errs.push('model answer needs 4+ sections');
  const rubric = mock.rubric ?? [];
  if (rubric.filter((r) => r.level === 'mid').length < 3 || rubric.filter((r) => r.level === 'senior').length < 2) errs.push('rubric needs 3+ mid and 2+ senior items');
  unique(rubric, 'rubric');
  const c = mock.contrast;
  if (!isObj(c) || !nonEmpty(c.mid, 400) || !Array.isArray(c.deltas)) errs.push('contrast needs a mid answer (400+ chars) and deltas');
  else {
    unique(c.deltas, 'delta');
    if (c.deltas.filter((d) => d.senior === true).length < 3 || c.deltas.filter((d) => d.senior === false).length < 2) errs.push('contrast needs 3+ senior-only deltas and 2+ shared ones');
    for (const d of c.deltas) if (!nonEmpty(d.text, 20) || typeof d.senior !== 'boolean' || !nonEmpty(d.why, 20)) errs.push(`delta ${d.id} needs text, senior true/false and why`);
  }
  for (const [i, check] of (mock.diagramChecks ?? []).entries()) errs.push(...checkErrors(check, `diagram check ${i + 1}`));
  // k2: key ideas (optional). `keyIdeas` on the case; `idea` on follow-ups, contrast deltas and rubric items. A ticked
  // rubric item or a correctly marked senior delta credits its idea (server/mock.ts).
  if (mock.keyIdeas !== undefined && (!Array.isArray(mock.keyIdeas) || mock.keyIdeas.some((id) => typeof id !== 'string' || !IDEA_ID.test(id)) || new Set(mock.keyIdeas).size !== mock.keyIdeas.length))
    errs.push('keyIdeas must be distinct key idea ids (course/module/slug)');
  const ideaField = (entry, what) => { if (entry?.idea !== undefined && (typeof entry.idea !== 'string' || !IDEA_ID.test(entry.idea))) errs.push(`${what} ${entry.id}: idea must be a key idea id (course/module/slug)`); };
  for (const f of mock.followUps ?? []) ideaField(f, 'follow-up');
  for (const d of isObj(mock.contrast) && Array.isArray(mock.contrast.deltas) ? mock.contrast.deltas : []) ideaField(d, 'delta');
  for (const r of mock.rubric ?? []) ideaField(r, 'rubric item');
  if (framework) {
    try { for (const minutes of MOCK_LENGTHS) { const plan = planMock(framework, mock, { minutes, seed: 0 }); if (plan.events.length !== 3) errs.push(`${minutes}-minute plan must inject 3 events`); } }
    catch (e) { errs.push(`cannot plan: ${e.message}`); }
  }
  return errs;
}
