// Renders the build-time visualizations produced by content/src/_viz.mjs:
//   trace    — step through a real execution (line, variables, call stack, timers, panels, console)
//   annotate — a numbered map of a code listing
//   diff     — a fix shown line by line
import { Fragment, memo, useContext, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { marked } from 'marked';
import { HuntSpoilers, spoilsHunt } from '../md';
import './viz.css';

interface TraceStep {
  line: number | null; note?: string; vars: [string, string][]; stack: string[]; out: number;
  clock?: number; timers?: string[]; panels?: Record<string, string[]>; error?: boolean;
}
interface TraceSpec { kind: 'trace'; title: string; lang: string; code: string; caption?: string; marks?: Record<string, string>; steps: TraceStep[]; output: string[]; react?: boolean }
interface Region { from: number; to: number; kind: string; label: string; note?: string }
interface AnnotateSpec { kind: 'annotate'; title: string; lang: string; code: string; caption?: string; regions: Region[] }
interface DiffSpec { kind: 'diff'; title: string; lang: string; caption?: string; rows: [' ' | '+' | '-', string][] }
export type VizSpec = TraceSpec | AnnotateSpec | DiffSpec;

// ---- tiny syntax highlighter (JS/TS/JSX), line based ----
const KEYWORDS = new Set('const let var function return if else for while do switch case default break continue new class extends import from export async await try catch finally throw typeof instanceof in of this null undefined true false interface type enum implements readonly as keyof void delete yield static public private protected satisfies'.split(' '));
const TOKEN = /(\/\/.*$)|(\/\*.*?\*\/)|('(?:\\.|[^'\\])*'?|"(?:\\.|[^"\\])*"?|`(?:\\.|[^`\\])*`?)|(\b\d[\d_]*(?:\.\d+)?n?\b)|([A-Za-z_$][\w$]*)/g;

function highlight(line: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  TOKEN.lastIndex = 0;
  while ((m = TOKEN.exec(line))) {
    if (m.index > last) out.push(line.slice(last, m.index));
    const [text] = m;
    let cls = '';
    if (m[1] || m[2]) cls = 'tk-com';
    else if (m[3]) cls = 'tk-str';
    else if (m[4]) cls = 'tk-num';
    else if (m[5]) cls = KEYWORDS.has(text) ? 'tk-kw' : line[m.index + text.length] === '(' ? 'tk-fn' : /^[A-Z]/.test(text) ? 'tk-type' : '';
    out.push(cls ? <span key={m.index} className={cls}>{text}</span> : text);
    last = m.index + text.length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}
const useLines = (code: string) => useMemo(() => code.split('\n').map((l) => highlight(l)), [code]);
const inline = (md: string) => ({ __html: marked.parseInline(md) as string });
const kindLabel = { trace: 'Step through', annotate: 'Code map', diff: 'The fix' } as const;

function Frame({ spec, children, extra, onKeyDown }: { spec: VizSpec; children: ReactNode; extra?: ReactNode; onKeyDown?: (e: KeyboardEvent) => void }) {
  return (
    <figure className={`viz viz-${spec.kind}`} tabIndex={onKeyDown ? 0 : undefined} onKeyDown={onKeyDown} aria-label={`${kindLabel[spec.kind]}: ${spec.title}`}>
      <figcaption className="viz-head">
        <span className="viz-kind">{kindLabel[spec.kind]}</span>
        <span className="viz-title">{spec.title}</span>
        {extra}
      </figcaption>
      {spec.caption && <p className="viz-caption" dangerouslySetInnerHTML={inline(spec.caption)} />}
      {children}
    </figure>
  );
}

// ---- trace ----
function Trace({ spec }: { spec: TraceSpec }) {
  const [i, setI] = useState(0);
  const lines = useLines(spec.code);
  const codeRef = useRef<HTMLDivElement>(null);
  const last = spec.steps.length - 1;
  const step = spec.steps[Math.min(i, last)];
  const prev = i > 0 ? spec.steps[i - 1] : null;
  const prevVars = useMemo(() => new Map(prev?.vars ?? []), [prev]);
  const seen = useMemo(() => new Set(spec.steps.slice(0, i).map((s) => s.line)), [spec.steps, i]);
  const go = (n: number) => setI(Math.max(0, Math.min(last, n)));
  const move = (d: number) => setI((cur) => Math.max(0, Math.min(last, cur + d)));

  // Keep the current line in view inside the code panel without scrolling the page.
  useEffect(() => {
    const box = codeRef.current;
    const row = box?.querySelector<HTMLElement>('.viz-line.cur');
    if (!box || !row) return;
    const top = row.offsetTop - box.offsetTop;
    if (top < box.scrollTop + 8 || top + row.offsetHeight > box.scrollTop + box.clientHeight - 8)
      box.scrollTop = Math.max(0, top - box.clientHeight / 3);
  }, [i]);

  const onKey = (e: KeyboardEvent) => {
    const keys: Record<string, () => void> = { ArrowRight: () => move(1), ArrowDown: () => move(1), ArrowLeft: () => move(-1), ArrowUp: () => move(-1), Home: () => go(0), End: () => go(last) };
    if (keys[e.key] && e.target === e.currentTarget) { e.preventDefault(); keys[e.key](); }
  };
  const output = spec.output.slice(0, step.out);
  const newOut = prev ? step.out - prev.out : step.out;

  return (
    <Frame spec={spec} onKeyDown={onKey} extra={<span className="viz-count" aria-live="polite">Step {i + 1} / {spec.steps.length}</span>}>
      <div className="viz-trace-body">
        <div className="viz-code" ref={codeRef} role="presentation">
          {lines.map((tokens, n) => {
            const ln = n + 1;
            const mark = spec.marks?.[ln];
            const cls = ['viz-line', step.line === ln ? (step.error ? 'cur err' : 'cur') : seen.has(ln) ? 'seen' : '', mark ? `mark-${mark}` : ''].filter(Boolean).join(' ');
            return (
              <div key={n} className={cls}>
                <span className="viz-ln">{ln}</span>
                <span className="viz-arrow" aria-hidden="true">{step.line === ln ? '➜' : ''}</span>
                <code>{tokens.length ? tokens : ' '}</code>
              </div>
            );
          })}
        </div>
        <div className="viz-side">
          {step.vars.length > 0 && (
            <section>
              <h4>Variables</h4>
              <dl className="viz-vars">
                {step.vars.map(([k, v]) => {
                  const changed = prev ? prevVars.get(k) !== v : false;
                  return (
                    <Fragment key={k}>
                      <dt>{k}</dt>
                      <dd className={changed ? 'changed' : undefined} title={changed && prevVars.has(k) ? `was ${prevVars.get(k)}` : undefined}>{v}</dd>
                    </Fragment>
                  );
                })}
              </dl>
            </section>
          )}
          {step.stack.length > 0 && (
            <section>
              <h4>Call stack</h4>
              <ol className="viz-stack">{step.stack.map((f, n) => <li key={n} className={n === 0 ? 'top' : undefined}>{f}</li>)}</ol>
            </section>
          )}
          {(step.timers?.length || step.clock !== undefined) && (
            <section>
              <h4>Timers <span className="viz-clock">clock t={step.clock ?? 0}ms</span></h4>
              {step.timers?.length ? <ul className="viz-list">{step.timers.map((t, n) => <li key={n}>{t}</li>)}</ul> : <p className="viz-empty">none pending</p>}
            </section>
          )}
          {step.panels && Object.entries(step.panels).map(([name, items]) => (
            <section key={name}>
              <h4>{name}</h4>
              <pre className="viz-panel">{items.join('\n') || ' '}</pre>
            </section>
          ))}
          <section>
            <h4>Console</h4>
            {output.length ? (
              <pre className="viz-console">{output.map((l, n) => <span key={n} className={n >= output.length - newOut ? 'new' : undefined}>{l}{'\n'}</span>)}</pre>
            ) : <p className="viz-empty">nothing printed yet</p>}
          </section>
        </div>
      </div>
      <div className={`viz-note${step.error ? ' err' : ''}`} aria-live="polite">
        <span className="viz-where">{step.line === null ? 'Done' : `Line ${step.line}${step.error ? ' · throws' : ' · about to run'}`}</span>
        {step.note && <span dangerouslySetInnerHTML={inline(step.note)} />}
      </div>
      <div className="viz-controls">
        <button type="button" className="btn secondary" onClick={() => go(0)} disabled={i === 0} aria-label="First step">⏮</button>
        <button type="button" className="btn secondary" onClick={() => move(-1)} disabled={i === 0}>◀ Back</button>
        <input type="range" min={0} max={last} value={i} onChange={(e) => go(Number(e.target.value))} aria-label="Step" />
        <button type="button" className="btn" onClick={() => move(1)} disabled={i === last}>Next ▶</button>
        <button type="button" className="btn secondary" onClick={() => go(last)} disabled={i === last} aria-label="Last step">⏭</button>
      </div>
      {spec.react && <p className="viz-foot">Rendered with BootForge's small React-like simulator (hooks, keys, batching, effects after commit). It is not React itself.</p>}
    </Frame>
  );
}

// ---- annotate ----
function Annotate({ spec }: { spec: AnnotateSpec }) {
  const [active, setActive] = useState<number | null>(null);
  const lines = useLines(spec.code);
  const regionOf = (ln: number) => spec.regions.findIndex((r) => ln >= r.from && ln <= r.to);
  return (
    <Frame spec={spec}>
      <div className="viz-annotate-body">
        <div className="viz-code">
          {lines.map((tokens, n) => {
            const ln = n + 1;
            const ri = active !== null && ln >= spec.regions[active].from && ln <= spec.regions[active].to ? active : regionOf(ln);
            const r = ri >= 0 ? spec.regions[ri] : null;
            const cls = ['viz-line', r ? `rk-${r.kind}` : '', active !== null && ri === active ? 'active' : '', active !== null && ri !== active ? 'dim' : ''].filter(Boolean).join(' ');
            const toggle = () => setActive(ri >= 0 && ri !== active ? ri : null);
            // The first line of each region is a keyboard stop (Enter or Space toggles it); any line still works with a pointer.
            const stop = r !== null && r.from === ln;
            return (
              <div key={n} className={cls} onClick={toggle}
                {...(stop ? {
                  role: 'button', tabIndex: 0, 'aria-pressed': active === ri,
                  'aria-label': `Region ${ri + 1}: ${r.label}, lines ${r.from === r.to ? r.from : `${r.from} to ${r.to}`}`,
                  onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } },
                } : {})}>
                <span className="viz-ln">{ln}</span>
                <span className="viz-badge" aria-hidden="true">{r && r.from === ln ? ri + 1 : ''}</span>
                <code>{tokens.length ? tokens : ' '}</code>
              </div>
            );
          })}
        </div>
        <ol className="viz-legend">
          {spec.regions.map((r, n) => (
            <li key={n} className={`rk-${r.kind}${active === n ? ' active' : ''}`}>
              <button type="button" onClick={() => setActive(active === n ? null : n)} aria-pressed={active === n}>
                <span className="viz-badge">{n + 1}</span>
                <span className="viz-legend-text">
                  <strong>{r.label}</strong> <span className="viz-range">lines {r.from === r.to ? r.from : `${r.from}–${r.to}`}</span>
                  {r.note && <span className="viz-legend-note" dangerouslySetInnerHTML={inline(r.note)} />}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </Frame>
  );
}

// ---- diff ----
function Diff({ spec }: { spec: DiffSpec }) {
  let a = 0;
  let b = 0;
  const rows = spec.rows.map(([t, text]) => {
    if (t !== '+') a++;
    if (t !== '-') b++;
    return { t, text, a: t === '+' ? '' : a, b: t === '-' ? '' : b, tokens: highlight(text) };
  });
  const added = rows.filter((r) => r.t === '+').length;
  const removed = rows.filter((r) => r.t === '-').length;
  return (
    <Frame spec={spec} extra={<span className="viz-count"><span className="add">+{added}</span> <span className="del">−{removed}</span></span>}>
      <div className="viz-code viz-diff-code">
        {rows.map((r, n) => (
          <div key={n} className={`viz-line d-${r.t === '+' ? 'add' : r.t === '-' ? 'del' : 'ctx'}`}>
            <span className="viz-ln">{r.a}</span>
            <span className="viz-ln">{r.b}</span>
            <span className="viz-sign" aria-label={r.t === '+' ? 'added' : r.t === '-' ? 'removed' : undefined}>{r.t === ' ' ? '' : r.t === '-' ? '−' : '+'}</span>
            <code>{r.tokens.length ? r.tokens : ' '}</code>
          </div>
        ))}
      </div>
    </Frame>
  );
}

export const Viz = memo(function Viz({ json }: { json: string }) {
  const spec = useMemo<VizSpec | null>(() => { try { return JSON.parse(json); } catch { return null; } }, [json]);
  const spoilers = useContext(HuntSpoilers);
  const [showAnyway, setShowAnyway] = useState(false);
  if (!spec) return <p className="viz-broken">This visualization could not be loaded.</p>;
  // A map or trace of the correct file a bug hunt is built from stays folded until those hunts are solved.
  if (!showAnyway && (spec.kind === 'annotate' || spec.kind === 'trace') && spoilsHunt(spec.code, spoilers?.unsolvedHuntLines)) {
    return (
      <div className="viz viz-spoiler" role="note">
        <p><strong>{kindLabel[spec.kind]} hidden: {spec.title}</strong></p>
        <p className="small muted">It shows the correct version of the file this lesson's bug hunts are built from, so comparing line by line would give the bugs away. It unlocks when you have solved the hunts.</p>
        <button type="button" className="btn secondary" onClick={() => setShowAnyway(true)}>Show it anyway</button>
      </div>
    );
  }
  if (spec.kind === 'trace') return <Trace spec={spec} />;
  if (spec.kind === 'annotate') return <Annotate spec={spec} />;
  if (spec.kind === 'diff') return <Diff spec={spec} />;
  return <p className="viz-broken">Unknown visualization.</p>;
});
export default Viz;
