import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { DiagramElement, DiagramFields, DiagramFlow, DiagramGraph, DiagramKind, PublicExercise } from '../api';
import './diagram.css';

// m-mock (wave 15): a small box-and-arrow editor. Boxes are laid out automatically (no dragging), so the
// editor works the same with a mouse, a keyboard and a phone: tap a box, then another, to draw an arrow;
// or use the lists under the drawing. Graded by server/diagram-core.mjs.

export const KINDS: { kind: DiagramKind; label: string; tag: string }[] = [
  { kind: 'client', label: 'Client', tag: 'CLIENT' },
  { kind: 'cdn', label: 'CDN', tag: 'CDN' },
  { kind: 'service', label: 'Service', tag: 'SERVICE' },
  { kind: 'worker', label: 'Worker', tag: 'WORKER' },
  { kind: 'queue', label: 'Queue', tag: 'QUEUE' },
  { kind: 'cache', label: 'Cache', tag: 'CACHE' },
  { kind: 'db', label: 'Database', tag: 'DB' },
  { kind: 'third-party', label: 'Third party', tag: 'EXTERNAL' },
];
const KIND = Object.fromEntries(KINDS.map((k) => [k.kind, k])) as Record<DiagramKind, (typeof KINDS)[number]>;
const ORDER = Object.fromEntries(KINDS.map((k, i) => [k.kind, i])) as Record<DiagramKind, number>;
/** Where an unconnected box sits: clients on top, stores and third parties at the bottom. */
const DEFAULT_RANK: Record<DiagramKind, number> = { client: 0, cdn: 1, service: 2, worker: 3, queue: 3, cache: 3, db: 4, 'third-party': 4 };
export const CRITIQUE_TAG_LABELS: Record<string, string> = {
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
const ARROW_WORDS = ['read', 'write', 'publish', 'consume', 'invalidate', 'enqueue', 'charge', 'send email', 'webhook', 'replicate'];
const LIMITS = { elements: 40, flows: 80, label: 60 };

export const emptyGraph = (): DiagramGraph => ({ elements: [], flows: [] });

function parseJson(raw: string): unknown {
  try { return raw ? JSON.parse(raw) : null; } catch { return null; }
}

/** A graph from a stored draft, or the fallback when the draft is empty or unreadable. */
export function parseGraph(raw: string, fallback: DiagramGraph = emptyGraph()): DiagramGraph {
  const v = parseJson(raw) as DiagramGraph | null;
  if (!v || !Array.isArray(v.elements) || !Array.isArray(v.flows)) return fallback;
  return { elements: v.elements.filter((e) => e && typeof e.id === 'string' && KIND[e.kind]), flows: v.flows.filter((f) => f && typeof f.id === 'string' && typeof f.from === 'string' && typeof f.to === 'string') };
}

type Flag = { target: string; tag: string };
const parseFlags = (raw: string): Flag[] => {
  const v = parseJson(raw);
  return Array.isArray(v) ? v.filter((f): f is Flag => !!f && typeof f.target === 'string' && typeof f.tag === 'string') : [];
};

const fields = (ex: PublicExercise) => ex as PublicExercise & DiagramFields;
const isCritique = (ex: PublicExercise) => fields(ex).task === 'critique';
const startOf = (ex: PublicExercise) => fields(ex).start ?? emptyGraph();

export function diagramPayload(ex: PublicExercise, raw: string): unknown {
  return isCritique(ex) ? parseFlags(raw) : parseGraph(raw, startOf(ex));
}
export function diagramComplete(ex: PublicExercise, raw: string): boolean {
  return isCritique(ex) ? parseFlags(raw).length > 0 : parseGraph(raw, startOf(ex)).elements.length > 0;
}
const labelOf = (g: DiagramGraph, id: string) => g.elements.find((e) => e.id === id)?.label ?? id;
const flowText = (g: DiagramGraph, f: DiagramFlow) => `${labelOf(g, f.from)} → ${labelOf(g, f.to)} (${f.mode})${f.label ? `: ${f.label}` : ''}`;
const targetText = (g: DiagramGraph, id: string) => { const f = g.flows.find((x) => x.id === id); return f ? flowText(g, f) : labelOf(g, id); };

/** Readable form of a stored answer for submission history. */
export function formatDiagramAnswer(ex: PublicExercise, raw: string): string {
  if (isCritique(ex)) {
    const g = fields(ex).given ?? emptyGraph();
    return parseFlags(raw).map((f) => `${targetText(g, f.target)}: ${CRITIQUE_TAG_LABELS[f.tag] ?? f.tag}`).join('\n') || '(nothing flagged)';
  }
  const g = parseGraph(raw, startOf(ex));
  return [`${g.elements.length} boxes: ${g.elements.map((e) => `${e.label} (${KIND[e.kind].label})`).join(', ')}`, ...g.flows.map((f) => flowText(g, f))].join('\n');
}

// ---------- layout ----------

const NODE_W = 150, NODE_H = 52, GAP_X = 22, ROW_H = 108, PAD = 14;
interface Placed { el: DiagramElement; x: number; y: number }

/** Layered layout: rank = longest path from a source over non-back edges; rows ordered by parents' positions. */
export function layoutGraph(g: DiagramGraph): { nodes: Map<string, Placed>; width: number; height: number } {
  const ids = g.elements.map((e) => e.id);
  const index = new Map(ids.map((id, i) => [id, i]));
  const back = new Set<string>();
  const state = new Map<string, number>();
  const visit = (id: string) => {
    state.set(id, 1);
    for (const f of g.flows) if (f.from === id) {
      const s = state.get(f.to);
      if (s === 1) back.add(f.id); else if (!s && index.has(f.to)) visit(f.to);
    }
    state.set(id, 2);
  };
  const hasIn = new Set(g.flows.map((f) => f.to));
  const starts = [...g.elements].sort((a, b) => Number(hasIn.has(a.id)) - Number(hasIn.has(b.id)) || ORDER[a.kind] - ORDER[b.kind] || index.get(a.id)! - index.get(b.id)!);
  for (const e of starts) if (!state.has(e.id)) visit(e.id);
  const forward = g.flows.filter((f) => !back.has(f.id) && index.has(f.from) && index.has(f.to));
  const linked = new Set(forward.flatMap((f) => [f.from, f.to]));
  const rank = new Map(g.elements.map((e) => [e.id, linked.has(e.id) ? 0 : DEFAULT_RANK[e.kind]]));
  for (let i = 0; i < ids.length; i++) for (const f of forward) rank.set(f.to, Math.max(rank.get(f.to)!, rank.get(f.from)! + 1));
  const levels = [...new Set(rank.values())].sort((a, b) => a - b);
  const rows = levels.map((lv) => g.elements.filter((e) => rank.get(e.id) === lv).sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || index.get(a.id)! - index.get(b.id)!));
  // One barycentre pass: order each row by the mean column of its parents in earlier rows.
  const col = new Map<string, number>();
  rows.forEach((row, r) => {
    if (r > 0) {
      const score = (e: DiagramElement) => {
        const parents = forward.filter((f) => f.to === e.id && col.has(f.from)).map((f) => col.get(f.from)! / Math.max(1, rows[levels.indexOf(rank.get(f.from)!)].length));
        return parents.length ? parents.reduce((s, x) => s + x, 0) / parents.length : 0.5;
      };
      row.sort((a, b) => score(a) - score(b));
    }
    row.forEach((e, i) => col.set(e.id, i + 0.5));
  });
  const widest = Math.max(1, ...rows.map((r) => r.length));
  const width = Math.max(2, widest) * (NODE_W + GAP_X) - GAP_X + PAD * 2;
  const nodes = new Map<string, Placed>();
  rows.forEach((row, r) => {
    const rowWidth = row.length * (NODE_W + GAP_X) - GAP_X;
    const left = (width - rowWidth) / 2;
    row.forEach((e, i) => nodes.set(e.id, { el: e, x: left + i * (NODE_W + GAP_X), y: PAD + r * ROW_H }));
  });
  return { nodes, width, height: Math.max(1, rows.length) * ROW_H - (ROW_H - NODE_H) + PAD * 2 };
}

function edgePath(a: Placed, b: Placed): { d: string; mid: { x: number; y: number } } {
  const ax = a.x + NODE_W / 2, bx = b.x + NODE_W / 2;
  let p0, p1, p2, p3;
  if (b.y > a.y) { // downward: bottom of the source to the top of the target
    p0 = { x: ax, y: a.y + NODE_H }; p3 = { x: bx, y: b.y };
    const dy = (p3.y - p0.y) / 2; p1 = { x: p0.x, y: p0.y + dy }; p2 = { x: p3.x, y: p3.y - dy };
  } else if (b.y === a.y) { // same row: side to side, bowed upward
    const right = bx > ax;
    p0 = { x: right ? a.x + NODE_W : a.x, y: a.y + NODE_H / 2 }; p3 = { x: right ? b.x : b.x + NODE_W, y: b.y + NODE_H / 2 };
    p1 = { x: p0.x + (right ? 30 : -30), y: p0.y - 26 }; p2 = { x: p3.x + (right ? -30 : 30), y: p3.y - 26 };
  } else { // upward (a back edge): leave from the side and curve around
    p0 = { x: a.x + NODE_W, y: a.y + NODE_H / 2 }; p3 = { x: b.x + NODE_W, y: b.y + NODE_H / 2 };
    p1 = { x: p0.x + 46, y: p0.y }; p2 = { x: p3.x + 46, y: p3.y };
  }
  const mid = { x: (p0.x + 3 * p1.x + 3 * p2.x + p3.x) / 8, y: (p0.y + 3 * p1.y + 3 * p2.y + p3.y) / 8 };
  return { d: `M${p0.x},${p0.y} C${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}`, mid };
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

function Shape({ kind }: { kind: DiagramKind }) {
  const w = NODE_W, h = NODE_H;
  switch (kind) {
    case 'db': return <><path className="dg-shape" d={`M0,7 a${w / 2},7 0 0,1 ${w},0 v${h - 14} a${w / 2},7 0 0,1 ${-w},0 z`} /><path className="dg-shape-line" d={`M0,7 a${w / 2},7 0 0,0 ${w},0`} /></>;
    case 'queue': return <><rect className="dg-shape" width={w} height={h} rx={4} />{[0, 1, 2].map((i) => <line key={i} className="dg-shape-line" x1={w - 10 - i * 7} x2={w - 10 - i * 7} y1={6} y2={h - 6} />)}</>;
    case 'cache': return <><rect className="dg-shape" width={w} height={h} rx={4} /><rect className="dg-shape-line" x={3} y={3} width={w - 6} height={h - 6} rx={3} fill="none" /></>;
    case 'client': return <rect className="dg-shape" width={w} height={h} rx={14} />;
    case 'third-party': return <rect className="dg-shape dg-dashed" width={w} height={h} rx={4} />;
    case 'cdn': return <path className="dg-shape" d={`M14,0 h${w - 28} l14,${h / 2} l-14,${h / 2} h${-(w - 28)} l-14,${-h / 2} z`} />;
    default: return <rect className="dg-shape" width={w} height={h} rx={6} />;
  }
}

export interface GraphViewProps {
  graph: DiagramGraph;
  /** Selected box or arrow id. */
  selected?: string | null;
  /** Ids drawn as flagged (critique mode). */
  flagged?: ReadonlySet<string>;
  /** Box an arrow is being drawn from. */
  pendingFrom?: string | null;
  onSelect?: (kind: 'element' | 'flow', id: string) => void;
  label: string;
}

/** SVG drawing of a graph. Boxes and arrows are focusable buttons when onSelect is given. */
export function GraphView({ graph, selected, flagged, pendingFrom, onSelect, label }: GraphViewProps) {
  const { nodes, width, height } = useMemo(() => layoutGraph(graph), [graph]);
  const marker = useId().replace(/:/g, '');
  const press = (kind: 'element' | 'flow', id: string) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect?.(kind, id); }
  };
  if (!graph.elements.length) return <div className="dg-empty muted small">Nothing drawn yet. Add boxes from the palette.</div>;
  return <svg className="dg-svg" viewBox={`0 0 ${width} ${height}`} style={{ maxWidth: `${Math.round(width * 1.05)}px` }} role="group" aria-label={label}>
    <defs>
      {['', '-on', '-flag'].map((v) => <marker key={v} id={`${marker}${v}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z" className={`dg-head${v}`} /></marker>)}
    </defs>
    {graph.flows.map((f) => {
      const a = nodes.get(f.from), b = nodes.get(f.to);
      if (!a || !b) return null;
      const { d, mid } = edgePath(a, b);
      const on = selected === f.id, flag = flagged?.has(f.id);
      const name = `Arrow ${labelOf(graph, f.from)} to ${labelOf(graph, f.to)}, ${f.mode}${f.label ? `, ${f.label}` : ''}${flag ? ', flagged' : ''}`;
      return <g key={f.id} className={`dg-flow ${f.mode}${on ? ' on' : ''}${flag ? ' flag' : ''}`}
        {...(onSelect ? { role: 'button', tabIndex: 0, 'aria-pressed': on, onClick: () => onSelect('flow', f.id), onKeyDown: press('flow', f.id) } : {})} aria-label={name}>
        <title>{name}</title>
        <path className="dg-hit" d={d} />
        <path className="dg-line" d={d} markerEnd={`url(#${marker}${flag ? '-flag' : on ? '-on' : ''})`} />
        {f.label && <text className="dg-flow-label" x={mid.x} y={mid.y + 4} textAnchor="middle">{clip(f.label, 22)}</text>}
      </g>;
    })}
    {[...nodes.values()].map(({ el, x, y }) => {
      const on = selected === el.id || pendingFrom === el.id, flag = flagged?.has(el.id);
      const name = `${KIND[el.kind].label}: ${el.label}${el.replicas ? `, ${el.replicas} replicas` : ''}${flag ? ', flagged' : ''}${pendingFrom === el.id ? ', drawing an arrow from here' : ''}`;
      return <g key={el.id} className={`dg-node k-${el.kind}${on ? ' on' : ''}${flag ? ' flag' : ''}`} transform={`translate(${x},${y})`}
        {...(onSelect ? { role: 'button', tabIndex: 0, 'aria-pressed': on, onClick: () => onSelect('element', el.id), onKeyDown: press('element', el.id) } : {})} aria-label={name}>
        <title>{name}</title>
        <Shape kind={el.kind} />
        <text className="dg-kind" x={NODE_W / 2} y={el.kind === 'db' ? 24 : 18} textAnchor="middle">{KIND[el.kind].tag}{el.replicas ? ` ×${el.replicas}` : ''}</text>
        <text className="dg-label" x={NODE_W / 2} y={el.kind === 'db' ? 40 : 36} textAnchor="middle">{clip(el.label, 19)}</text>
      </g>;
    })}
  </svg>;
}

// ---------- the editor ----------

const nextId = (prefix: string, taken: string[]) => {
  let n = 1;
  const set = new Set(taken);
  while (set.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
};

export interface GraphEditorProps {
  graph: DiagramGraph;
  onChange: (graph: DiagramGraph) => void;
  /** Named components offered in the palette; each can be placed once (its id is kept). */
  parts?: DiagramElement[];
  disabled?: boolean;
  label?: string;
}

export function GraphEditor({ graph, onChange, parts = [], disabled = false, label = 'Your design' }: GraphEditorProps) {
  const uid = useId().replace(/:/g, '');
  const [selected, setSelected] = useState<string | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [mode, setMode] = useState<'sync' | 'async'>('sync');
  const [status, setStatus] = useState('');
  const [form, setForm] = useState({ from: '', to: '', mode: 'sync' as 'sync' | 'async', label: '' });
  const root = useRef<HTMLDivElement>(null);
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    const sel = focusNext.current;
    focusNext.current = null;
    if (sel) root.current?.querySelector<HTMLElement>(sel)?.focus();
  });
  const ids = [...graph.elements.map((e) => e.id), ...graph.flows.map((f) => f.id)];
  const set = (next: DiagramGraph) => onChange(next);

  const addBox = (el: DiagramElement) => {
    if (graph.elements.length >= LIMITS.elements) { setStatus(`At most ${LIMITS.elements} boxes.`); return; }
    set({ ...graph, elements: [...graph.elements, el] });
    setStatus(`Added ${el.label}.`);
    focusNext.current = `[data-box-label="${el.id}"]`;
  };
  const addKind = (kind: DiagramKind) => {
    const n = graph.elements.filter((e) => e.kind === kind).length + 1;
    addBox({ id: nextId('n', ids), kind, label: `${KIND[kind].label} ${n}` });
  };
  const addFlow = (a: string, b: string, m: 'sync' | 'async', text = '') => {
    if (a === b) { setStatus('An arrow must join two different boxes.'); return; }
    if (graph.flows.length >= LIMITS.flows) { setStatus(`At most ${LIMITS.flows} arrows.`); return; }
    if (graph.flows.some((f) => f.from === a && f.to === b)) { setStatus(`${labelOf(graph, a)} already has an arrow to ${labelOf(graph, b)}.`); return; }
    const id = nextId('f', ids);
    set({ ...graph, flows: [...graph.flows, { id, from: a, to: b, mode: m, ...(text.trim() ? { label: text.trim().slice(0, LIMITS.label) } : {}) }] });
    setStatus(`Arrow added: ${labelOf(graph, a)} → ${labelOf(graph, b)} (${m}).`);
    setSelected(id);
  };
  const updateBox = (id: string, patch: Partial<DiagramElement>) => set({ ...graph, elements: graph.elements.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  const updateFlow = (id: string, patch: Partial<DiagramFlow>) => set({ ...graph, flows: graph.flows.map((f) => (f.id === id ? { ...f, ...patch } : f)) });
  const removeBox = (id: string) => {
    const name = labelOf(graph, id);
    set({ elements: graph.elements.filter((e) => e.id !== id), flows: graph.flows.filter((f) => f.from !== id && f.to !== id) });
    if (from === id) setFrom(null);
    setSelected(null);
    setStatus(`Removed ${name} and its arrows.`);
    focusNext.current = '[data-palette]';
  };
  const removeFlow = (id: string) => {
    set({ ...graph, flows: graph.flows.filter((f) => f.id !== id) });
    setSelected(null);
    setStatus('Arrow removed.');
  };
  const onSelect = (kind: 'element' | 'flow', id: string) => {
    if (disabled) return;
    if (kind === 'flow') { setFrom(null); setSelected(id); focusNext.current = `[data-flow-label="${id}"]`; return; }
    if (from && from !== id) { addFlow(from, id, mode); setFrom(null); return; }
    if (from === id) { setFrom(null); setStatus('Arrow cancelled.'); return; }
    setFrom(id); setSelected(id);
    setStatus(`Drawing an arrow from ${labelOf(graph, id)}: select the box it goes to, or select ${labelOf(graph, id)} again to cancel.`);
  };
  const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape' && from) { setFrom(null); setStatus('Arrow cancelled.'); } };
  const placed = new Set(graph.elements.map((e) => e.id));

  return <div className="dg-editor" ref={root} onKeyDown={onKeyDown}>
    <div className="dg-palette" role="group" aria-label="Add a box">
      <span className="field-label">Add a box</span>
      <div className="dg-chips">
        {KINDS.map((k, i) => <button key={k.kind} type="button" className={`dg-chip k-${k.kind}`} {...(i === 0 ? { 'data-palette': true } : {})} disabled={disabled} onClick={() => addKind(k.kind)}>+ {k.label}</button>)}
      </div>
      {parts.length > 0 && <>
        <span className="field-label dg-parts-label">Named parts <span className="muted small">(not every part belongs in the design)</span></span>
        <div className="dg-chips">
          {parts.map((p) => <button key={p.id} type="button" className={`dg-chip part k-${p.kind}`} disabled={disabled || placed.has(p.id)} aria-pressed={placed.has(p.id)}
            onClick={() => addBox({ ...p })}>{placed.has(p.id) ? '✓ ' : '+ '}{p.label} <span className="muted">({KIND[p.kind].label})</span></button>)}
        </div>
      </>}
    </div>

    <div className="dg-canvas">
      <div className="dg-canvas-bar">
        <span className="muted small">Select a box, then another, to draw an arrow. New arrows are</span>
        <span className="dg-mode" role="radiogroup" aria-label="New arrows are">
          {(['sync', 'async'] as const).map((m) => <label key={m} className={mode === m ? 'on' : ''}>
            <input type="radio" name={`${uid}-mode`} checked={mode === m} disabled={disabled} onChange={() => setMode(m)} /> {m === 'sync' ? 'sync (solid)' : 'async (dashed)'}</label>)}
        </span>
      </div>
      <GraphView graph={graph} selected={selected} pendingFrom={from} onSelect={disabled ? undefined : onSelect} label={label} />
      <p className="dg-status small" role="status" aria-live="polite">{status}</p>
    </div>

    <div className="dg-lists">
      <section aria-labelledby={`${uid}-boxes`}>
        <h4 id={`${uid}-boxes`} className="dg-list-title">Boxes <span className="muted">({graph.elements.length})</span></h4>
        {!graph.elements.length && <p className="muted small">No boxes yet.</p>}
        <ul className="dg-rows">
          {graph.elements.map((e) => <li key={e.id} className={`dg-row${selected === e.id ? ' on' : ''}`}>
            <span className={`dg-badge k-${e.kind}`}>{KIND[e.kind].label}</span>
            <input className="text-input dg-input" data-box-label={e.id} value={e.label} maxLength={LIMITS.label} disabled={disabled}
              aria-label={`Label for ${KIND[e.kind].label.toLowerCase()} ${e.label}`} onChange={(ev) => updateBox(e.id, { label: ev.target.value })} onFocus={() => setSelected(e.id)} />
            <button type="button" className="btn ghost dg-icon" disabled={disabled} aria-label={`Remove ${e.label}`} onClick={() => removeBox(e.id)}>✕</button>
          </li>)}
        </ul>
      </section>

      <section aria-labelledby={`${uid}-arrows`}>
        <h4 id={`${uid}-arrows`} className="dg-list-title">Arrows <span className="muted">({graph.flows.length})</span></h4>
        {!graph.flows.length && <p className="muted small">No arrows yet.</p>}
        <ul className="dg-rows">
          {graph.flows.map((f) => <li key={f.id} className={`dg-row dg-flow-row${selected === f.id ? ' on' : ''}`}>
            <span className="dg-flow-ends">{labelOf(graph, f.from)} → {labelOf(graph, f.to)}</span>
            <select className="text-input dg-select" value={f.mode} disabled={disabled} aria-label={`Arrow ${labelOf(graph, f.from)} to ${labelOf(graph, f.to)}: sync or async`}
              onChange={(ev) => updateFlow(f.id, { mode: ev.target.value as 'sync' | 'async' })}>
              <option value="sync">sync</option><option value="async">async</option>
            </select>
            <input className="text-input dg-input" data-flow-label={f.id} list={`${uid}-words`} value={f.label ?? ''} maxLength={LIMITS.label} placeholder="label (optional)" disabled={disabled}
              aria-label={`Label for arrow ${labelOf(graph, f.from)} to ${labelOf(graph, f.to)}`} onFocus={() => setSelected(f.id)}
              onChange={(ev) => updateFlow(f.id, ev.target.value ? { label: ev.target.value } : { label: undefined })} />
            <button type="button" className="btn ghost dg-icon" disabled={disabled} aria-label={`Reverse arrow ${labelOf(graph, f.from)} to ${labelOf(graph, f.to)}`}
              onClick={() => updateFlow(f.id, { from: f.to, to: f.from })}>⇄</button>
            <button type="button" className="btn ghost dg-icon" disabled={disabled} aria-label={`Remove arrow ${labelOf(graph, f.from)} to ${labelOf(graph, f.to)}`} onClick={() => removeFlow(f.id)}>✕</button>
          </li>)}
        </ul>
        <datalist id={`${uid}-words`}>{ARROW_WORDS.map((w) => <option key={w} value={w} />)}</datalist>
        {graph.elements.length >= 2 && <form className="dg-add" onSubmit={(ev) => { ev.preventDefault(); if (form.from && form.to) { addFlow(form.from, form.to, form.mode, form.label); setForm({ ...form, label: '' }); } }}>
          <span className="field-label">Add an arrow</span>
          <div className="dg-add-row">
            <select className="text-input dg-select" aria-label="From" value={form.from} disabled={disabled} onChange={(ev) => setForm({ ...form, from: ev.target.value })}>
              <option value="">From…</option>{graph.elements.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
            </select>
            <select className="text-input dg-select" aria-label="To" value={form.to} disabled={disabled} onChange={(ev) => setForm({ ...form, to: ev.target.value })}>
              <option value="">To…</option>{graph.elements.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
            </select>
            <select className="text-input dg-select" aria-label="Sync or async" value={form.mode} disabled={disabled} onChange={(ev) => setForm({ ...form, mode: ev.target.value as 'sync' | 'async' })}>
              <option value="sync">sync</option><option value="async">async</option>
            </select>
            <input className="text-input dg-input" aria-label="Arrow label" list={`${uid}-words`} placeholder="label" value={form.label} disabled={disabled} onChange={(ev) => setForm({ ...form, label: ev.target.value })} />
            <button type="submit" className="btn secondary" disabled={disabled || !form.from || !form.to || form.from === form.to}>Add arrow</button>
          </div>
        </form>}
      </section>
    </div>
  </div>;
}

function CritiqueInput({ exercise, value, onChange, disabled }: DiagramInputProps) {
  const g = fields(exercise).given ?? emptyGraph();
  const tags = fields(exercise).tags ?? Object.keys(CRITIQUE_TAG_LABELS);
  const flags = parseFlags(value);
  const byTarget = new Map(flags.map((f) => [f.target, f.tag]));
  const [selected, setSelected] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const setTag = (target: string, tag: string) => {
    const next = flags.filter((f) => f.target !== target);
    if (tag) next.push({ target, tag });
    onChange(JSON.stringify(next));
  };
  const items = [...g.elements.map((e) => ({ id: e.id, text: `${KIND[e.kind].label}: ${e.label}` })), ...g.flows.map((f) => ({ id: f.id, text: `Arrow ${flowText(g, f)}` }))];
  const onSelect = (_kind: 'element' | 'flow', id: string) => {
    setSelected(id);
    root.current?.querySelector<HTMLSelectElement>(`[data-flag="${id}"]`)?.focus();
  };
  return <div className="dg-critique" ref={root}>
    <p className="muted small">Select a box or arrow (or use the list) and tag what is wrong with it. {fields(exercise).flawCount ? `This design has ${fields(exercise).flawCount} planted flaw${fields(exercise).flawCount === 1 ? '' : 's'}.` : ''} Leave sound parts as "Fine".</p>
    <div className="dg-canvas"><GraphView graph={g} selected={selected} flagged={new Set(byTarget.keys())} onSelect={disabled ? undefined : onSelect} label="Design to critique" /></div>
    <p className="small" role="status">{flags.length} flagged</p>
    <ul className="dg-rows dg-critique-rows">
      {items.map((it) => <li key={it.id} className={`dg-row${byTarget.has(it.id) ? ' flagged' : ''}${selected === it.id ? ' on' : ''}`}>
        <label className="dg-flow-ends" htmlFor={`flag-${exercise.id}-${it.id}`}>{it.text}</label>
        <select id={`flag-${exercise.id}-${it.id}`} data-flag={it.id} className="text-input dg-select dg-tag" value={byTarget.get(it.id) ?? ''} disabled={disabled}
          onFocus={() => setSelected(it.id)} onChange={(ev) => setTag(it.id, ev.target.value)}>
          <option value="">Fine</option>
          {tags.map((t) => <option key={t} value={t}>{CRITIQUE_TAG_LABELS[t] ?? t}</option>)}
        </select>
      </li>)}
    </ul>
  </div>;
}

export interface DiagramInputProps { exercise: PublicExercise; value: string; onChange: (raw: string) => void; disabled: boolean }

/** The lesson-workspace input for a `diagram` exercise (build or critique). */
export function DiagramEditor(props: DiagramInputProps) {
  const { exercise, value, onChange, disabled } = props;
  if (isCritique(exercise)) return <CritiqueInput {...props} />;
  const graph = parseGraph(value, startOf(exercise));
  return <GraphEditor graph={graph} parts={fields(exercise).parts} disabled={disabled} label="Your design" onChange={(g) => onChange(JSON.stringify(g))} />;
}
