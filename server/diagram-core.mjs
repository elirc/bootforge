// Box-and-arrow design diagrams: the graph shape, deterministic constraint grading, critique grading,
// schema checks, and adapters to the analyzers taught in courses 59 (boundaryCrossings) and 60 (findSpofs).
// Plain JS so the server, tools/validate.mjs (through interactive-core.mjs), the mock mode and tests share it.
//
// A graph is { elements: [{ id, kind, label, replicas? }], flows: [{ id, from, to, mode, label? }] }:
// the same elements + flows shape course 59's data-flow diagrams use (toDfd maps kinds to its types and zones).

export const DIAGRAM_KINDS = ['client', 'cdn', 'service', 'worker', 'queue', 'cache', 'db', 'third-party'];
export const KIND_LABELS = { client: 'Client', cdn: 'CDN', service: 'Service', worker: 'Worker', queue: 'Queue', cache: 'Cache', db: 'Database', 'third-party': 'Third party' };
export const FLOW_MODES = ['sync', 'async'];
export const DIAGRAM_TASKS = ['build', 'critique'];
export const DIAGRAM_LIMITS = { elements: 40, flows: 80, label: 60 };

/** Flaw tags a critique item may plant. The learner tags each flawed box or arrow with one of these. */
export const CRITIQUE_TAGS = {
  spof: 'Single point of failure',
  'sync-third-party': 'Synchronous third-party call on the request path',
  'missing-idempotency': 'Retried call with no idempotency key or dedupe',
  'cache-no-invalidation': 'Cache with no invalidation',
  'cross-tenant': 'Data not scoped to the tenant',
  'unbounded-queue': 'Unbounded queue, batch or fan-out',
  'shared-db': 'Database shared by several services',
  'sync-cycle': 'Cycle of synchronous calls',
  'publish-before-persist': 'Publishes before the write is saved',
  'no-auth': 'Crosses a trust boundary without authentication',
};

/** Arrow labels that count as cache invalidation for the cacheInvalidated rule. */
export const INVALIDATION_LABEL = /invalidat|evict|purge|bust|delete|refresh|update/i;

/** The constraint vocabulary: rule name → required and optional arguments (documented in CONTENT_GUIDE via m-mock.json). */
export const RULES = {
  exists: { required: ['node'], optional: ['min', 'max'] },
  absent: { required: ['node'], optional: [] },
  edge: { required: ['from', 'to'], optional: ['mode'] },
  noEdge: { required: ['from', 'to'], optional: ['mode'] },
  path: { required: ['from', 'to'], optional: ['mode'] },
  noPath: { required: ['from', 'to'], optional: ['mode'] },
  before: { required: ['from', 'first', 'then'], optional: [] },
  singleOwner: { required: [], optional: ['store', 'owner'] },
  cacheInvalidated: { required: [], optional: ['cache'] },
  acyclicSync: { required: [], optional: [] },
};

const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v : '');

// ---------- reading and checking graphs ----------

/**
 * Parse a submitted or authored graph. Returns { graph } or { error } with a learner-facing message.
 * Labels are trimmed and capped; ids must be short slugs; arrows must join two different, existing boxes.
 */
export function readGraph(raw) {
  if (!isObj(raw) || !Array.isArray(raw.elements) || !Array.isArray(raw.flows)) return { error: 'The diagram is missing its boxes or arrows.' };
  if (raw.elements.length > DIAGRAM_LIMITS.elements) return { error: `Use at most ${DIAGRAM_LIMITS.elements} boxes.` };
  if (raw.flows.length > DIAGRAM_LIMITS.flows) return { error: `Use at most ${DIAGRAM_LIMITS.flows} arrows.` };
  const elements = [];
  const seen = new Set();
  for (const e of raw.elements) {
    if (!isObj(e) || typeof e.id !== 'string' || !ID.test(e.id)) return { error: 'A box has an invalid id.' };
    if (seen.has(e.id)) return { error: `Two boxes share the id ${e.id}.` };
    if (!DIAGRAM_KINDS.includes(e.kind)) return { error: `Box ${e.id} has an unknown kind.` };
    seen.add(e.id);
    const label = str(e.label).trim().slice(0, DIAGRAM_LIMITS.label) || KIND_LABELS[e.kind];
    const out = { id: e.id, kind: e.kind, label };
    if (Number.isInteger(e.replicas) && e.replicas > 1) out.replicas = Math.min(e.replicas, 9);
    elements.push(out);
  }
  const flows = [];
  const flowIds = new Set();
  for (const f of raw.flows) {
    if (!isObj(f) || typeof f.id !== 'string' || !ID.test(f.id)) return { error: 'An arrow has an invalid id.' };
    if (flowIds.has(f.id)) return { error: `Two arrows share the id ${f.id}.` };
    if (!seen.has(f.from) || !seen.has(f.to)) return { error: 'An arrow points to a box that is not on the diagram.' };
    if (f.from === f.to) return { error: 'An arrow must join two different boxes.' };
    if (!FLOW_MODES.includes(f.mode)) return { error: 'Each arrow must be sync or async.' };
    flowIds.add(f.id);
    const label = str(f.label).trim().slice(0, DIAGRAM_LIMITS.label);
    flows.push({ id: f.id, from: f.from, to: f.to, mode: f.mode, ...(label ? { label } : {}) });
  }
  return { graph: { elements, flows } };
}

export const emptyGraph = () => ({ elements: [], flows: [] });

/** Does element `el` match selector `sel`? A string is an element id; an object filters by id, kind and label keywords. */
export function matchesSelector(el, sel) {
  if (typeof sel === 'string') return el.id === sel;
  if (!isObj(sel)) return false;
  const list = (v) => (v === undefined ? null : Array.isArray(v) ? v : [v]);
  const ids = list(sel.id), kinds = list(sel.kind), words = list(sel.label);
  if (ids && !ids.includes(el.id)) return false;
  if (kinds && !kinds.includes(el.kind)) return false;
  if (words && !words.some((w) => el.label.toLowerCase().includes(String(w).toLowerCase()))) return false;
  return true;
}

export const selectNodes = (graph, sel) => graph.elements.filter((el) => matchesSelector(el, sel));

function describeSelector(sel) {
  if (typeof sel === 'string') return sel;
  const parts = [];
  if (sel.label !== undefined) parts.push(`"${[].concat(sel.label).join('" or "')}"`);
  if (sel.kind !== undefined) parts.push([].concat(sel.kind).map((k) => KIND_LABELS[k]?.toLowerCase() ?? k).join(' or '));
  else if (sel.id !== undefined) parts.push([].concat(sel.id).join(' or '));
  return parts.join(' ') || 'any box';
}

/** Default wording for a constraint, used when the author gives no `label`. */
export function describeConstraint(c, graph) {
  const name = (sel) => {
    if (typeof sel === 'string' && graph) { const el = graph.elements.find((e) => e.id === sel); if (el) return el.label; }
    return describeSelector(sel);
  };
  const mode = c.mode ? `${c.mode} ` : '';
  switch (c.rule) {
    case 'exists': return `The design has ${c.min > 1 ? `at least ${c.min} of ` : 'a '}${name(c.node)}`;
    case 'absent': return `The design has no ${name(c.node)}`;
    case 'edge': return `A ${mode}arrow from ${name(c.from)} to ${name(c.to)}`;
    case 'noEdge': return `No ${mode}arrow from ${name(c.from)} to ${name(c.to)}`;
    case 'path': return `${name(c.from)} reaches ${name(c.to)}${c.mode ? ` through ${c.mode} arrows` : ''}`;
    case 'noPath': return `${name(c.from)} cannot reach ${name(c.to)}${c.mode ? ` through ${c.mode} arrows` : ''}`;
    case 'before': return `${name(c.from)} reaches ${name(c.then)} only through ${name(c.first)}`;
    case 'singleOwner': return `Every ${name(c.store ?? { kind: 'db' })} has exactly one owning ${name(c.owner ?? { kind: 'service' })}`;
    case 'cacheInvalidated': return `Every ${name(c.cache ?? { kind: 'cache' })} has an invalidation arrow`;
    case 'acyclicSync': return 'No cycle among sync calls';
    default: return c.rule;
  }
}

/** Ids reachable from `starts` along flows (optionally only of one mode), never entering `blocked`. */
function reachable(graph, starts, mode, blocked = new Set()) {
  const seen = new Set();
  const stack = starts.filter((id) => !blocked.has(id));
  while (stack.length) {
    const id = stack.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    for (const f of graph.flows) if (f.from === id && (!mode || f.mode === mode) && !blocked.has(f.to) && !seen.has(f.to)) stack.push(f.to);
  }
  return seen;
}

/** The shortest chain of element ids from any start to any target (along flows of `mode`, if given), or null. */
function findChain(graph, starts, targets, mode) {
  const parent = new Map(starts.map((id) => [id, null]));
  const queue = [...starts];
  while (queue.length) {
    const id = queue.shift();
    for (const f of graph.flows) {
      if (f.from !== id || (mode && f.mode !== mode) || parent.has(f.to)) continue;
      parent.set(f.to, id);
      if (targets.has(f.to)) {
        const chain = [f.to];
        for (let at = id; at !== null; at = parent.get(at)) chain.unshift(at);
        return chain;
      }
      queue.push(f.to);
    }
  }
  return null;
}

/** A cycle of sync flows as a list of element ids (first id repeated at the end), or null. */
export function syncCycle(graph) {
  const next = new Map(graph.elements.map((e) => [e.id, []]));
  for (const f of graph.flows) if (f.mode === 'sync') next.get(f.from)?.push(f.to);
  const state = new Map();
  const stack = [];
  const visit = (id) => {
    state.set(id, 1); stack.push(id);
    for (const to of next.get(id) ?? []) {
      if (state.get(to) === 1) return [...stack.slice(stack.indexOf(to)), to];
      if (!state.has(to)) { const found = visit(to); if (found) return found; }
    }
    state.set(id, 2); stack.pop();
    return null;
  };
  for (const e of graph.elements) if (!state.has(e.id)) { const found = visit(e.id); if (found) return found; }
  return null;
}

/** Elements of `store` kind and the matching owners they connect to (either arrow direction). */
function owners(graph, store, owner) {
  const byId = new Map(graph.elements.map((e) => [e.id, e]));
  return selectNodes(graph, store).map((s) => {
    const linked = new Set();
    for (const f of graph.flows) {
      const other = f.from === s.id ? f.to : f.to === s.id ? f.from : null;
      if (other && matchesSelector(byId.get(other), owner)) linked.add(other);
    }
    return { store: s, owners: [...linked] };
  });
}

/** Caches (per selector) that have no invalidation arrow: one labelled like an invalidation, or from a worker. */
export function uninvalidatedCaches(graph, cacheSel = { kind: 'cache' }) {
  const byId = new Map(graph.elements.map((e) => [e.id, e]));
  return selectNodes(graph, cacheSel).filter((c) => !graph.flows.some((f) => f.to === c.id
    && (INVALIDATION_LABEL.test(f.label ?? '') || byId.get(f.from)?.kind === 'worker')));
}

const labelsOf = (graph, ids) => ids.map((id) => graph.elements.find((e) => e.id === id)?.label ?? id).join(', ');

/** Check one constraint against a graph: { pass, message }. Messages say what is wrong without drawing the fix. */
export function checkConstraint(graph, c) {
  const nodes = (sel) => selectNodes(graph, sel).map((e) => e.id);
  const flowsBetween = (from, to, mode) => {
    const a = new Set(nodes(from)), b = new Set(nodes(to));
    return graph.flows.filter((f) => a.has(f.from) && b.has(f.to) && (!mode || f.mode === mode));
  };
  const ok = { pass: true };
  const no = (message) => ({ pass: false, message });
  switch (c.rule) {
    case 'exists': {
      const n = nodes(c.node).length, min = c.min ?? 1;
      if (n < min) return no(n ? `Only ${n} on the diagram; ${min} needed.` : 'Nothing like this is on the diagram yet.');
      if (c.max !== undefined && n > c.max) return no(`${n} on the diagram; at most ${c.max}.`);
      return ok;
    }
    case 'absent': { const n = nodes(c.node); return n.length ? no(`Remove or rethink: ${labelsOf(graph, n)}.`) : ok; }
    case 'edge': {
      if (flowsBetween(c.from, c.to, c.mode).length) return ok;
      if (c.mode && flowsBetween(c.from, c.to).length) return no(`The arrow exists but it is not ${c.mode}.`);
      return no(nodes(c.from).length && nodes(c.to).length ? 'These boxes are not connected this way.' : 'One of these boxes is missing.');
    }
    case 'noEdge': { const bad = flowsBetween(c.from, c.to, c.mode); return bad.length ? no(`Rethink ${bad.map((f) => `${labelsOf(graph, [f.from])} → ${labelsOf(graph, [f.to])} (${f.mode})`).join('; ')}.`) : ok; }
    case 'path': case 'noPath': {
      const chain = findChain(graph, nodes(c.from), new Set(nodes(c.to)), c.mode);
      if (c.rule === 'path') return chain ? ok : no(nodes(c.from).length && nodes(c.to).length ? 'No chain of arrows connects them.' : 'One of these boxes is missing.');
      return chain ? no(`Rethink the ${c.mode ? c.mode + ' ' : ''}chain ${labelsOf(graph, chain).replace(/, /g, ' → ')}.`) : ok;
    }
    case 'before': {
      const from = nodes(c.from), then = new Set(nodes(c.then)), first = new Set(nodes(c.first));
      if (!first.size) return no(`${describeConstraint({ rule: 'exists', node: c.first }, graph).replace('The design has ', 'Add ')}.`);
      if (![...reachable(graph, from)].some((id) => then.has(id))) return no('The second step is not reached at all.');
      const around = [...reachable(graph, from, undefined, first)].some((id) => then.has(id));
      return around ? no('There is a route that skips the first step.') : ok;
    }
    case 'singleOwner': {
      const bad = owners(graph, c.store ?? { kind: 'db' }, c.owner ?? { kind: 'service' }).filter((o) => o.owners.length !== 1);
      return bad.length ? no(bad.map((o) => `${o.store.label}: ${o.owners.length ? `${o.owners.length} owners (${labelsOf(graph, o.owners)})` : 'no owner'}`).join('; ') + '.') : ok;
    }
    case 'cacheInvalidated': {
      const bad = uninvalidatedCaches(graph, c.cache ?? { kind: 'cache' });
      return bad.length ? no(`Nothing invalidates ${bad.map((e) => e.label).join(', ')}. Label the arrow that does (for example "invalidate").`) : ok;
    }
    case 'acyclicSync': { const cycle = syncCycle(graph); return cycle ? no(`Sync cycle: ${labelsOf(graph, cycle).replace(/, /g, ' → ')}.`) : ok; }
    default: return no(`Unknown rule ${c.rule}.`);
  }
}

// ---------- exercises ----------

const taskOf = (ex) => ex.task ?? 'build';
const targetIds = (graph) => new Set([...graph.elements.map((e) => e.id), ...graph.flows.map((f) => f.id)]);

/** Grade a diagram exercise. Build: every constraint is a named check. Critique: found, named, no false alarms. */
export function gradeDiagram(ex, answer) {
  const bad = (message) => ({ pass: false, results: [{ name: 'Answer format', pass: false, message }] });
  if (taskOf(ex) === 'critique') {
    if (!Array.isArray(answer) || answer.length > 200 || answer.some((a) => !isObj(a) || typeof a.target !== 'string' || typeof a.tag !== 'string'))
      return bad('Flag the boxes or arrows that are flawed, and tag each one.');
    const picked = new Map(answer.map((a) => [a.target, a.tag]));
    const flaws = ex.flaws ?? [];
    const found = flaws.filter((f) => picked.has(f.target));
    const wrongTag = found.filter((f) => picked.get(f.target) !== f.tag).length;
    const extra = [...picked.keys()].filter((t) => !flaws.some((f) => f.target === t)).length;
    const results = [
      { name: flaws.length === 1 ? 'Found the planted flaw' : `Found all ${flaws.length} planted flaws`, pass: found.length === flaws.length,
        message: found.length === flaws.length ? undefined : `${found.length} of ${flaws.length} found.` },
      { name: 'Named each flaw correctly', pass: found.length > 0 && wrongTag === 0,
        message: !found.length ? 'Nothing flagged is a planted flaw yet.' : wrongTag ? `${wrongTag} flagged item${wrongTag === 1 ? ' has' : 's have'} a tag that is not the main problem.` : undefined },
      { name: 'No false alarms', pass: extra === 0, message: extra ? `${extra} flagged item${extra === 1 ? ' is' : 's are'} fine as drawn.` : undefined },
    ];
    return { pass: results.every((r) => r.pass), results };
  }
  const read = readGraph(answer);
  if (read.error) return bad(read.error);
  if (!read.graph.elements.length) return bad('Add boxes and arrows to draw your design.');
  const results = (ex.constraints ?? []).map((c) => ({ name: c.label ?? describeConstraint(c, ex.reference), ...checkConstraint(read.graph, c) }));
  return { pass: results.length > 0 && results.every((r) => r.pass), results };
}

/** The answer the reference solution submits (validate proves it passes). */
export function diagramReference(ex) {
  return taskOf(ex) === 'critique' ? (ex.flaws ?? []).map((f) => ({ target: f.target, tag: f.tag })) : ex.reference;
}

/** A readable reference answer for the reveal. */
export function diagramSolutionText(ex) {
  if (taskOf(ex) === 'critique') {
    const g = ex.given ?? emptyGraph();
    const name = (id) => { const e = g.elements.find((x) => x.id === id); if (e) return e.label; const f = g.flows.find((x) => x.id === id); return f ? `${labelsOf(g, [f.from])} → ${labelsOf(g, [f.to])}${f.label ? ` (${f.label})` : ''}` : id; };
    return (ex.flaws ?? []).map((f) => `${name(f.target)}: ${CRITIQUE_TAGS[f.tag] ?? f.tag}. ${f.why ?? ''}`.trim()).join('\n');
  }
  const g = ex.reference ?? emptyGraph();
  return ['Boxes:', ...g.elements.map((e) => `- ${e.label} (${KIND_LABELS[e.kind]})`), 'Arrows:',
    ...g.flows.map((f) => `- ${labelsOf(g, [f.from])} → ${labelsOf(g, [f.to])} (${f.mode})${f.label ? `: ${f.label}` : ''}`)].join('\n');
}

function selectorErrors(sel, where, knownIds) {
  if (typeof sel === 'string') return knownIds.has(sel) ? [] : [`${where} names "${sel}", which is not a part or a starting box`];
  if (!isObj(sel)) return [`${where} must be an element id or { kind, label, id }`];
  const errs = [];
  for (const k of Object.keys(sel)) if (!['kind', 'label', 'id'].includes(k)) errs.push(`${where} has unknown key ${k}`);
  for (const k of [].concat(sel.kind ?? [])) if (!DIAGRAM_KINDS.includes(k)) errs.push(`${where} has unknown kind ${k}`);
  for (const id of [].concat(sel.id ?? [])) if (!knownIds.has(id)) errs.push(`${where} names "${id}", which is not a part or a starting box`);
  if (sel.label !== undefined && [].concat(sel.label).some((w) => typeof w !== 'string' || !w.trim())) errs.push(`${where} label keywords must be nonempty strings`);
  if (sel.kind === undefined && sel.label === undefined && sel.id === undefined) errs.push(`${where} selects every box; give a kind, label or id`);
  return errs;
}

/** Schema problems for one diagram exercise (empty when valid), including a proof that the reference passes. */
export function diagramErrors(ex) {
  const errs = [];
  const task = taskOf(ex);
  if (!DIAGRAM_TASKS.includes(task)) return [`diagram task must be one of ${DIAGRAM_TASKS.join(', ')}`];
  if (task === 'critique') {
    const read = readGraph(ex.given);
    if (read.error) return [`critique diagram: ${read.error}`];
    const g = read.graph;
    const ids = targetIds(g);
    if (ids.size !== g.elements.length + g.flows.length) errs.push('critique diagram ids must be unique across boxes and arrows');
    if (!Array.isArray(ex.flaws) || !ex.flaws.length) return [...errs, 'critique needs 1+ planted flaws'];
    const tags = ex.tags ?? Object.keys(CRITIQUE_TAGS);
    if (!Array.isArray(tags) || tags.some((t) => !CRITIQUE_TAGS[t])) errs.push(`critique tags must come from: ${Object.keys(CRITIQUE_TAGS).join(', ')}`);
    if (new Set(ex.flaws.map((f) => f?.target)).size !== ex.flaws.length) errs.push('each flaw needs its own target');
    const topo = findSpofs(toTopology(g));
    for (const [i, f] of ex.flaws.entries()) {
      const at = `flaw ${i + 1}`;
      if (!isObj(f) || !ids.has(f.target)) { errs.push(`${at} target must be a box or arrow id on the diagram`); continue; }
      if (!CRITIQUE_TAGS[f.tag]) { errs.push(`${at} has unknown tag ${f.tag}`); continue; }
      if (Array.isArray(tags) && !tags.includes(f.tag)) errs.push(`${at} tag ${f.tag} is not offered in tags`);
      if (typeof f.why !== 'string' || f.why.trim().length < 20) errs.push(`${at} needs a why of 20+ characters`);
      const el = g.elements.find((e) => e.id === f.target);
      const flow = g.flows.find((x) => x.id === f.target);
      const kindOf = (id) => g.elements.find((e) => e.id === id)?.kind;
      // Mechanical proof for the tags a graph can show.
      if (f.tag === 'sync-third-party' && !(flow && flow.mode === 'sync' && kindOf(flow.to) === 'third-party')) errs.push(`${at}: sync-third-party must target a sync arrow into a third-party box`);
      if (f.tag === 'sync-cycle' && !(flow && flow.mode === 'sync' && [...reachable(g, [flow.to], 'sync')].includes(flow.from))) errs.push(`${at}: sync-cycle must target a sync arrow that is part of a sync cycle`);
      if (f.tag === 'spof' && !(el && topo.spofs.includes(el.id))) errs.push(`${at}: spof must target a box whose failure alone cuts a client off from a database (findSpofs)`);
      if (f.tag === 'cache-no-invalidation' && !(el && el.kind === 'cache' && uninvalidatedCaches(g).some((c) => c.id === el.id))) errs.push(`${at}: cache-no-invalidation must target a cache that nothing invalidates`);
      if (f.tag === 'shared-db' && !(el && el.kind === 'db' && (owners(g, el.id, { kind: 'service' })[0]?.owners.length ?? 0) > 1)) errs.push(`${at}: shared-db must target a database linked to 2+ services`);
      if (f.tag === 'publish-before-persist' && !(flow && kindOf(flow.to) === 'queue')) errs.push(`${at}: publish-before-persist must target an arrow into a queue`);
    }
    if (!errs.length && !gradeDiagram(ex, diagramReference(ex)).pass) errs.push('reference answer does not pass its own grader');
    return errs;
  }
  // build
  const parts = ex.parts ?? [];
  if (!Array.isArray(parts)) return ['diagram parts must be an array'];
  const partRead = readGraph({ elements: parts, flows: [] });
  if (partRead.error) errs.push(`parts: ${partRead.error}`);
  let start = emptyGraph();
  if (ex.start !== undefined) {
    const read = readGraph(ex.start);
    if (read.error) errs.push(`start: ${read.error}`); else start = read.graph;
    if (start.elements.some((e) => parts.some((p) => p.id === e.id))) errs.push('a starting box reuses a part id');
  }
  const known = new Set([...parts.map((p) => p.id), ...start.elements.map((e) => e.id)]);
  if (!Array.isArray(ex.constraints) || ex.constraints.length < 2) errs.push('diagram needs 2+ constraints');
  for (const [i, c] of (ex.constraints ?? []).entries()) {
    const at = `constraint ${i + 1}`;
    const spec = isObj(c) ? RULES[c.rule] : undefined;
    if (!spec) { errs.push(`${at} has unknown rule ${c?.rule}; use one of ${Object.keys(RULES).join(', ')}`); continue; }
    for (const k of Object.keys(c)) if (!['rule', 'label', ...spec.required, ...spec.optional].includes(k)) errs.push(`${at} (${c.rule}) has unknown key ${k}`);
    for (const k of spec.required) if (c[k] === undefined) errs.push(`${at} (${c.rule}) needs ${k}`);
    for (const k of ['node', 'from', 'to', 'first', 'then', 'store', 'owner', 'cache']) if (c[k] !== undefined) errs.push(...selectorErrors(c[k], `${at} ${k}`, known));
    if (c.mode !== undefined && !FLOW_MODES.includes(c.mode)) errs.push(`${at} mode must be sync or async`);
    for (const k of ['min', 'max']) if (c[k] !== undefined && (!Number.isInteger(c[k]) || c[k] < 0)) errs.push(`${at} ${k} must be a whole number`);
    if (c.label !== undefined && (typeof c.label !== 'string' || !c.label.trim())) errs.push(`${at} label must be nonempty text`);
  }
  const ref = readGraph(ex.reference);
  if (ref.error) return [...errs, `reference: ${ref.error}`];
  for (const e of ref.graph.elements) {
    const part = parts.find((p) => p.id === e.id);
    if (part && part.kind !== e.kind) errs.push(`reference box ${e.id} must keep its part kind ${part.kind}`);
  }
  for (const e of start.elements) if (!ref.graph.elements.some((r) => r.id === e.id)) errs.push(`reference drops starting box ${e.id}`);
  if (errs.length) return errs;
  const graded = gradeDiagram(ex, ref.graph);
  if (!graded.pass) errs.push(`reference answer does not pass its own grader: ${graded.results.filter((r) => !r.pass).map((r) => r.name).join('; ')}`);
  if (gradeDiagram(ex, start).pass) errs.push('the starting diagram already passes; the learner has nothing to do');
  const placedAll = { elements: [...start.elements, ...parts], flows: start.flows };
  if (placedAll.elements.length && gradeDiagram(ex, placedAll).pass) errs.push('placing every part with no new arrows already passes');
  return errs;
}

// ---------- adapters to the course 59 / 60 analyzers ----------

const DFD_TYPE = { client: 'external', 'third-party': 'external', cdn: 'process', service: 'process', worker: 'process', queue: 'store', cache: 'store', db: 'store' };
const DFD_ZONE = { client: 'internet', 'third-party': 'third-party', cdn: 'edge', service: 'app', worker: 'app', queue: 'data', cache: 'data', db: 'data' };

/** Course 59's data-flow diagram shape: { zones, elements: [{ id, type, zone }], flows: [{ id, from, to, data, controls }] }. */
export function toDfd(graph) {
  return {
    zones: { internet: 0, 'third-party': 0, edge: 1, app: 2, data: 3 },
    elements: graph.elements.map((e) => ({ id: e.id, type: DFD_TYPE[e.kind], zone: DFD_ZONE[e.kind] })),
    flows: graph.flows.map((f) => ({ id: f.id, from: f.from, to: f.to, data: f.label ? [f.label] : [], controls: [] })),
  };
}

/** Course 59 `boundaryCrossings`: flows whose ends sit in different zones. */
export function boundaryCrossings(dfd) {
  const zoneOf = new Map(dfd.elements.map((e) => [e.id, e.zone]));
  return dfd.flows.filter((f) => zoneOf.get(f.from) !== zoneOf.get(f.to)).map((f) => ({ id: f.id, from: zoneOf.get(f.from), to: zoneOf.get(f.to) }));
}

/** Course 60's topology shape: clients are entries, databases are sinks, a box with replicas > 1 is a group. */
export function toTopology(graph) {
  const groups = {};
  for (const e of graph.elements) if (e.replicas > 1) groups[e.id] = Array.from({ length: e.replicas }, (_, i) => `${e.id}#${i + 1}`);
  return {
    entries: graph.elements.filter((e) => e.kind === 'client').map((e) => e.id),
    sinks: graph.elements.filter((e) => e.kind === 'db').map((e) => e.id),
    edges: graph.flows.map((f) => [f.from, f.to]),
    groups,
    external: graph.elements.filter((e) => e.kind === 'third-party').map((e) => e.id),
  };
}

/** Course 60 `findSpofs` (reference solution): single nodes, external dependencies and zones whose failure breaks an entry-sink pair. */
export function findSpofs(topology) {
  const groups = topology.groups ?? {};
  const external = new Set(topology.external ?? []);
  const next = new Map();
  for (const [from, to] of topology.edges) { if (!next.has(from)) next.set(from, []); next.get(from).push(to); }
  const breaks = (down) => {
    const failed = new Set(down);
    const up = (n) => (groups[n] ? groups[n].some((m) => !failed.has(m)) : !failed.has(n));
    for (const entry of topology.entries) {
      const seen = new Set(up(entry) ? [entry] : []);
      const queue = [...seen];
      while (queue.length) {
        const n = queue.shift();
        for (const m of next.get(n) ?? []) if (!seen.has(m) && up(m)) { seen.add(m); queue.push(m); }
      }
      if (topology.sinks.some((s) => !seen.has(s))) return true;
    }
    return false;
  };
  const names = new Set([...topology.entries, ...topology.sinks, ...topology.edges.flat()]);
  const nodes = new Set([...names].filter((n) => !groups[n]));
  for (const members of Object.values(groups)) for (const m of members) nodes.add(m);
  const spofs = [], ext = [];
  for (const n of nodes) { if (!breaks([n])) continue; (external.has(n) ? ext : spofs).push(n); }
  const zones = Object.entries(topology.zones ?? {}).filter(([, members]) => breaks(members)).map(([z]) => z);
  return { spofs: spofs.sort(), external: ext.sort(), zones: zones.sort() };
}
