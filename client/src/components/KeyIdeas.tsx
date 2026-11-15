import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { KeyIdeaCounts, KeyIdeaStatus, KeyIdeaStatusName } from '../api';
import './key-ideas.css';

/** Status chips carry a text label and a symbol, never colour alone. */
export const IDEA_STATUS: Record<KeyIdeaStatusName, { label: string; mark: string; help: string }> = {
  'not-started': { label: 'Not started', mark: '○', help: 'The lesson that teaches it is not done yet.' },
  taught: { label: 'Taught', mark: '◐', help: 'Learned once; not yet retrieved later from another lesson.' },
  retrieved: { label: 'Retrieved', mark: '●', help: 'Recalled first try outside its lesson, days after learning it.' },
  shaky: { label: 'Shaky', mark: '!', help: 'A recent miss, help or retry, or an overdue review: practise it soon.' },
  mastered: { label: 'Mastered', mark: '★', help: 'First-try passes on several exercises in different lessons, spread over two weeks or more.' },
};

export function IdeaStatusChip({ status }: { status: KeyIdeaStatusName }) {
  const info = IDEA_STATUS[status];
  return <span className={`idea-chip idea-${status}`} title={info.help}><span aria-hidden="true">{info.mark}</span> {info.label}</span>;
}

/** One idea: title, status, statement and the two links (where it is taught, practise it). */
export function KeyIdeaCard({ idea, headingLevel = 3 }: { idea: KeyIdeaStatus; headingLevel?: 3 | 4 }) {
  const H = `h${headingLevel}` as 'h3' | 'h4';
  return <article className="key-idea">
    <div className="key-idea-head"><H className="key-idea-title">{idea.title}</H><IdeaStatusChip status={idea.status} /></div>
    <p className="key-idea-statement">{idea.statement}</p>
    <p className="key-idea-links small">
      <Link to={idea.practiceUrl}>Practice this idea →</Link>
      {idea.taughtUrl && <Link to={idea.taughtUrl} className="muted">Taught in: {idea.taughtTitle ?? idea.taughtIn}</Link>}
      {idea.evidence.nextReviewAt && <span className="muted">Next review {new Date(idea.evidence.nextReviewAt).toLocaleDateString()}</span>}
    </p>
  </article>;
}

export function countLine(counts: KeyIdeaCounts): string {
  return `${counts.mastered} mastered · ${counts.retrieved} retrieved · ${counts.shaky} shaky of ${counts.total}`;
}

export function countIdeas(ideas: KeyIdeaStatus[]): KeyIdeaCounts {
  const n = (s: KeyIdeaStatusName) => ideas.filter((idea) => idea.status === s).length;
  return { total: ideas.length, mastered: n('mastered'), retrieved: n('retrieved'), shaky: n('shaky'), taught: n('taught'), notStarted: n('not-started') };
}

/** Compact panel: the counts line, expandable to the cards. */
export function KeyIdeasPanel({ ideas, title = 'Key ideas', id, defaultOpen = false, intro, level = 2 }: { ideas: KeyIdeaStatus[]; title?: string; id: string; defaultOpen?: boolean; intro?: string; level?: 2 | 3 | 4 }) {
  const H = `h${level}` as 'h2' | 'h3' | 'h4';
  const [open, setOpen] = useState(defaultOpen);
  if (!ideas.length) return null;
  const counts = countIdeas(ideas);
  return <section className="key-ideas-panel" aria-labelledby={`${id}-title`}>
    <div className="key-ideas-panel-head">
      <H id={`${id}-title`} className="key-ideas-panel-title">{title}</H>
      <span className="muted small">{countLine(counts)}</span>
      <button type="button" className="link-button small" aria-expanded={open} aria-controls={`${id}-list`} onClick={() => setOpen((v) => !v)}>{open ? 'Hide' : 'Show'} the {ideas.length} {ideas.length === 1 ? 'idea' : 'ideas'}</button>
    </div>
    {intro && open && <p className="muted small">{intro}</p>}
    {open && <div id={`${id}-list`} className="key-ideas-list">{ideas.map((idea) => <KeyIdeaCard key={idea.id} idea={idea} headingLevel={level >= 3 ? 4 : 3} />)}</div>}
  </section>;
}
