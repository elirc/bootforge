import { Suspense, lazy, memo, useMemo } from 'react';
import { marked } from 'marked';

marked.setOptions({ gfm: true, breaks: false });

// Visualization fences (built by content/src/_viz.mjs): ~~~viz, one line of JSON, ~~~.
const VIZ_FENCE = /(?:^|\n)~~~viz\n([^\n]*)\n~~~(?=\n|$)/g;
const Viz = lazy(() => import('./components/Viz'));

type Part = { md: string } | { viz: string };
export function splitViz(source: string): Part[] {
  const parts: Part[] = [];
  let last = 0;
  for (const m of source.matchAll(VIZ_FENCE)) {
    if (m.index! > last) parts.push({ md: source.slice(last, m.index) });
    parts.push({ viz: m[1] });
    last = m.index! + m[0].length;
  }
  if (last < source.length) parts.push({ md: source.slice(last) });
  return parts;
}

// Content is authored locally and trusted; no sanitizer needed for a personal app.
export const Markdown = memo(function Markdown({ source, className }: { source: string; className?: string }) {
  const parts = useMemo(() => splitViz(source).map((p) => ('md' in p ? { html: marked.parse(p.md) as string } : p)), [source]);
  if (parts.length === 1 && 'html' in parts[0])
    return <div className={`md ${className ?? ''}`} dangerouslySetInnerHTML={{ __html: parts[0].html }} />;
  return (
    <div className={`md ${className ?? ''}`}>
      {parts.map((p, i) => ('html' in p
        ? <div key={i} className="md-part" dangerouslySetInnerHTML={{ __html: p.html }} />
        : <Suspense key={i} fallback={<div className="viz-loading" aria-busy="true">Loading visualization…</div>}><Viz json={p.viz} /></Suspense>))}
    </div>
  );
});
