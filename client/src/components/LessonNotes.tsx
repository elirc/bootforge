import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMsg, NOTE_MAX_CHARS } from '../api';

type Status = 'loading' | 'load-failed' | 'idle' | 'dirty' | 'saving' | 'saved' | 'save-failed';
const SAVE_DELAY_MS = 800;

const noteUrl = (c: string, m: string, l: string) => `/api/notes/${encodeURIComponent(c)}/${encodeURIComponent(m)}/${encodeURIComponent(l)}`;

/** Fire-and-forget save that survives the page going away (tab close, reload, navigation). */
function flushWithKeepalive(url: string, body: string) {
  try {
    void fetch(url, { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body }) }).catch(() => {});
  } catch { /* the page is going away; nothing else to do */ }
}

/**
 * Private, autosaved notes for one lesson. Mount with a `key` per lesson so state never leaks between lessons.
 * Saves are serialized (one request at a time, always sending the latest text), so a slow earlier save can
 * never land after a later one.
 */
export function LessonNotes({ courseId, moduleId, lessonId }: { courseId: string; moduleId: string; lessonId: string }) {
  const [body, setBody] = useState('');
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  // Latest text not yet confirmed by the server (null when everything is saved).
  const pending = useRef<string | null>(null);
  const inFlight = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const alive = useRef(true);
  const url = noteUrl(courseId, moduleId, lessonId);

  useEffect(() => {
    alive.current = true;
    setStatus('loading');
    setError('');
    api.note(courseId, moduleId, lessonId).then((note) => {
      if (!alive.current) return;
      setBody(note.body);
      setSavedAt(note.updatedAt);
      setOpen(Boolean(note.body));
      setStatus('idle');
    }, (e) => { if (alive.current) { setError(errMsg(e)); setStatus('load-failed'); } });
    return () => { alive.current = false; };
  }, [courseId, moduleId, lessonId, reload]);

  // Leaving the lesson, hiding the tab or closing it: send unsaved text with keepalive so it is not lost.
  useEffect(() => {
    const flush = () => { if (pending.current !== null) { window.clearTimeout(timer.current); flushWithKeepalive(url, pending.current); } };
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
      window.clearTimeout(timer.current);
      flush();
    };
  }, [url]);

  const save = async () => {
    window.clearTimeout(timer.current);
    if (inFlight.current || pending.current === null) return;
    const text = pending.current;
    inFlight.current = true;
    if (alive.current) setStatus('saving');
    try {
      const note = await api.saveNote(courseId, moduleId, lessonId, text);
      if (pending.current === text) pending.current = null;
      if (alive.current) { setSavedAt(note.updatedAt); setError(''); }
    } catch (e) {
      if (alive.current) { setError(errMsg(e)); setStatus('save-failed'); }
      inFlight.current = false;
      return;
    }
    inFlight.current = false;
    // Typing continued while this request was out: send the newer text next.
    if (pending.current !== null) void save();
    else if (alive.current) setStatus('saved');
  };

  const onChange = (text: string) => {
    setBody(text);
    pending.current = text;
    if (!inFlight.current) setStatus('dirty');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void save(), SAVE_DELAY_MS);
  };

  const editable = status !== 'loading' && status !== 'load-failed';
  const label = status === 'loading' ? 'Loading…'
    : status === 'load-failed' ? 'Could not load your note'
    : status === 'saving' ? 'Saving…'
    : status === 'dirty' ? 'Unsaved changes'
    : status === 'save-failed' ? 'Not saved'
    : savedAt ? `Saved ${new Date(savedAt).toLocaleString()}` : 'Only you can see these notes.';
  const over = body.length > NOTE_MAX_CHARS;

  return <details className="lesson-notes surface-card" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
    <summary><strong>My notes</strong>{body.trim() && !open ? <span className="muted small"> · {body.trim().split(/\s+/).length} words</span> : null}</summary>
    <textarea id={`notes-${lessonId}`} aria-label="Notes for this lesson" className="text-input lesson-notes-input" rows={5} value={body} disabled={!editable}
      placeholder="Key ideas, gotchas, links to your own code… Saved automatically."
      onChange={(e) => onChange(e.target.value)} onBlur={() => { if (pending.current !== null) void save(); }}
      aria-describedby={`notes-status-${lessonId}`} aria-invalid={over || undefined} />
    <p id={`notes-status-${lessonId}`} className="muted small lesson-notes-status">
      {label}{' · '}<Link to="/progress?tab=library">All notes</Link>
      {over && <span className="error"> · {body.length.toLocaleString()} / {NOTE_MAX_CHARS.toLocaleString()} characters: shorten it to save.</span>}
    </p>
    {status === 'load-failed' && <p className="error small" role="alert">Could not load your note: {error} <button type="button" className="btn secondary" onClick={() => setReload((n) => n + 1)}>Retry</button></p>}
    {status === 'save-failed' && <p className="error small" role="alert">Could not save your note: {error} <button type="button" className="btn secondary" onClick={() => void save()}>Retry</button></p>}
  </details>;
}
