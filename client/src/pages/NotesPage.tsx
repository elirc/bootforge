import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMsg, type NoteListItem } from '../api';

const lessonUrl = (n: NoteListItem) => `/lesson/${encodeURIComponent(n.courseId)}/${encodeURIComponent(n.moduleId)}/${encodeURIComponent(n.lessonId)}`;

/** Notes as one Markdown document, grouped by course in curriculum order. */
function toMarkdown(groups: { title: string; notes: NoteListItem[] }[]): string {
  const parts = ['# My BootForge notes', '', `Exported ${new Date().toLocaleString()}.`, ''];
  for (const group of groups) {
    parts.push(`## ${group.title}`, '');
    for (const note of group.notes) parts.push(`### ${note.lessonTitle}`, '', note.body.trim(), '');
  }
  return parts.join('\n');
}

/** Progress › Library: every lesson note, grouped by course. */
export function NotesSection() {
  const [notes, setNotes] = useState<NoteListItem[] | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    let cancelled = false;
    setError('');
    api.notes().then((list) => { if (!cancelled) setNotes(list); }, (e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, [retry]);

  const groups = useMemo(() => {
    const term = filter.trim().toLowerCase();
    const shown = (notes ?? []).filter((n) => !term || `${n.courseTitle} ${n.lessonTitle} ${n.body}`.toLowerCase().includes(term));
    const byCourse = new Map<string, { title: string; order: number; notes: NoteListItem[] }>();
    for (const note of shown) {
      const group = byCourse.get(note.courseId) ?? { title: note.courseTitle, order: note.courseOrder, notes: [] };
      group.notes.push(note);
      byCourse.set(note.courseId, group);
    }
    for (const group of byCourse.values()) group.notes.sort((a, b) => a.lessonOrder - b.lessonOrder);
    return [...byCourse.values()].sort((a, b) => a.order - b.order);
  }, [notes, filter]);

  const exportNotes = () => {
    const blob = new Blob([toMarkdown(groups)], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bootforge-notes.md';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const shownCount = groups.reduce((sum, g) => sum + g.notes.length, 0);

  return <section className="notes-page learning-section" aria-labelledby="notes-title">
    <h2 id="notes-title">Lesson notes</h2>
    <p className="muted">Everything you wrote in the notes box on lesson pages, grouped by course. Notes are stored only in your local BootForge database.</p>
    {error && <p className="error" role="alert">Unable to load your notes: {error} <button className="btn secondary" onClick={() => setRetry((n) => n + 1)}>Try again</button></p>}
    {!notes && !error && <p className="muted" role="status">Loading notes…</p>}
    {notes && notes.length === 0 && <div className="empty-state" role="status">No notes yet. Open any lesson and use the <strong>My notes</strong> box under the explanation. <Link to="/courses">Browse the path</Link></div>}
    {notes && notes.length > 0 && <>
      <div className="notes-toolbar">
        <label className="field-label" htmlFor="notes-filter">Filter</label>
        <input id="notes-filter" className="text-input" type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Course, lesson, or words in a note" />
        <button type="button" className="btn secondary" onClick={exportNotes} disabled={!shownCount}>Export {shownCount === notes.length ? 'all' : shownCount} as Markdown</button>
      </div>
      <p className="muted small" aria-live="polite">{shownCount === notes.length ? `${notes.length} ${notes.length === 1 ? 'note' : 'notes'}` : `${shownCount} of ${notes.length} notes match`}</p>
      {groups.map((group) => <section key={group.title} className="notes-group" aria-label={group.title}>
        <h3 className="notes-course">{group.title}</h3>
        {group.notes.map((note) => <article key={`${note.moduleId}/${note.lessonId}`} className="surface-card note-card">
          <h4>{note.missing ? <span>{note.lessonTitle} <span className="muted small">(lesson no longer exists)</span></span> : <Link to={lessonUrl(note)}>{note.lessonTitle}</Link>}</h4>
          {note.missing && <button type="button" className="btn ghost small" onClick={() => void api.saveNote(note.courseId, note.moduleId, note.lessonId, '').then(() => setRetry((n) => n + 1), (e) => setError(errMsg(e)))}>Delete this note</button>}
          <p className="note-body">{note.body}</p>
          {note.updatedAt && <p className="muted small">Updated {new Date(note.updatedAt).toLocaleString()}</p>}
        </article>)}
      </section>)}
    </>}
  </section>;
}
