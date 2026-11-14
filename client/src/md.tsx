import { Suspense, createContext, lazy, memo, useMemo } from 'react';
import { marked } from 'marked';

/**
 * Code maps and traces that show the correct version of a bug hunt's file would give the bugs away. A lesson page
 * provides the code of its unsolved spot-the-bug items; a visualization whose code mostly matches one of them stays
 * folded until those hunts are solved (the learner can still open it).
 */
export const HuntSpoilers = createContext<{ unsolvedHuntLines: Set<string> } | null>(null);
const huntLine = (line: string) => line.trim().replace(/\s+/g, ' ');
/** Normalized, non-trivial lines of a snippet (shared by the lesson page and the visualization). */
export function huntLines(code: string): string[] {
  return code.split('\n').map(huntLine).filter((line) => line.length > 3 && !/^[{}()[\];,]*$/.test(line));
}
/** True when at least 60% of the snippet's lines appear in an unsolved hunt. */
export function spoilsHunt(code: string | undefined, unsolved: Set<string> | undefined): boolean {
  if (!code || !unsolved?.size) return false;
  const lines = huntLines(code);
  return lines.length >= 4 && lines.filter((line) => unsolved.has(line)).length / lines.length >= 0.6;
}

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
