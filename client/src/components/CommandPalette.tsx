import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errMsg, type SearchResult } from '../api';
import { useTheme } from '../theme';
import { Icon, type IconName } from '../icons';
import './command-palette.css';

type Entry = { key: string; label: string; detail?: string; icon: IconName; group: 'Commands' | 'Lessons' | 'Exercises'; run: () => void };
type SearchState = { term: string; items: SearchResult[]; error: string };

/** Results shown per kind; the server returns at most 60 in total. */
const RESULT_CAP = 25;
const FOCUSABLE = 'input, button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

/**
 * Search lessons and exercises, or jump somewhere. Opened from the topbar button, Ctrl+K, or "/".
 * Mounted only while open: on unmount focus returns to whatever had it before (usually the trigger).
 */
export function CommandPalette({ onClose, initialQuery = '' }: { onClose: () => void; /** Pre-filled search text (old /courses?q= links). */ initialQuery?: string }) {
  const navigate = useNavigate();
  const { theme, toggle } = useTheme();
  const listId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [returnTo] = useState(() => document.activeElement as HTMLElement | null);
  const [query, setQuery] = useState(initialQuery);
  const [active, setActive] = useState(0);
  const [search, setSearch] = useState<SearchState | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    inputRef.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      // Back to the trigger (or the editor the shortcut was pressed in), unless navigation removed it.
      if (returnTo && document.contains(returnTo)) returnTo.focus({ preventScroll: true });
    };
  }, [returnTo]);

  // Same debounce and "results belong to the current term" rule as the old dashboard search box.
  const term = query.trim();
  useEffect(() => {
    let cancelled = false;
    setSearch(null);
    if (term.length < 2) return;
    const timeout = window.setTimeout(() => {
      api.search(term).then((items) => { if (!cancelled) setSearch({ term, items, error: '' }); })
        .catch((e) => { if (!cancelled) setSearch({ term, items: [], error: errMsg(e) }); });
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timeout); };
  }, [term, retry]);
  const current = search && search.term === term ? search : null;
  const searching = term.length >= 2 && !current;

  const go = (to: string) => () => { onClose(); navigate(to); };
  const commands: Entry[] = useMemo(() => [
    { key: 'today', label: 'Go to Today', icon: 'today', group: 'Commands', run: go('/') },
    { key: 'path', label: 'Go to Path', detail: 'All courses', icon: 'path', group: 'Commands', run: go('/courses') },
    { key: 'practice', label: 'Go to Practice', icon: 'practice', group: 'Commands', run: go('/practice') },
    { key: 'review', label: 'Start daily review', icon: 'review', group: 'Commands', run: go('/practice?mode=daily&start=1') },
    { key: 'projects', label: 'Go to Projects', icon: 'projects', group: 'Commands', run: go('/projects') },
    { key: 'progress', label: 'Go to Progress', icon: 'progress', group: 'Commands', run: go('/progress') },
    { key: 'skills', label: 'Go to Key skills', detail: 'Key ideas you keep, by course', icon: 'skills', group: 'Commands', run: go('/skills') },
    { key: 'library', label: 'Open bookmarks and notes', icon: 'library', group: 'Commands', run: go('/progress?tab=library') },
    { key: 'playground', label: 'Go to Playground', icon: 'playground', group: 'Commands', run: go('/playground') },
    { key: 'settings', label: 'Open settings', detail: 'Daily goal, theme, backups', icon: 'settings', group: 'Commands', run: go('/progress?tab=settings') },
    { key: 'theme', label: theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme', detail: 'Toggle theme', icon: theme === 'dark' ? 'sun' : 'moon', group: 'Commands', run: () => { toggle(); onClose(); } },
  ], [theme]); // eslint-disable-line react-hooks/exhaustive-deps

  const entries = useMemo(() => {
    const words = term.toLowerCase().split(/\s+/).filter(Boolean);
    const matching = words.length ? commands.filter((c) => words.every((w) => `${c.label} ${c.detail ?? ''}`.toLowerCase().includes(w))) : commands;
    const results = (current?.items ?? []);
    const toEntry = (r: SearchResult, i: number): Entry => ({
      key: `${r.kind}-${i}-${r.url}`, label: r.title, detail: r.courseTitle, icon: r.kind === 'lesson' ? 'book' : 'practice',
      group: r.kind === 'lesson' ? 'Lessons' : 'Exercises', run: go(r.url),
    });
    return [
      ...matching,
      ...results.filter((r) => r.kind === 'lesson').slice(0, RESULT_CAP).map(toEntry),
      ...results.filter((r) => r.kind === 'exercise').slice(0, RESULT_CAP).map(toEntry),
    ];
  }, [term, current, commands]); // eslint-disable-line react-hooks/exhaustive-deps

  // A new term starts at the top; arriving results keep the highlight where it is, clamped to the list.
  useEffect(() => { setActive(0); }, [term]);
  const activeIndex = Math.min(active, Math.max(0, entries.length - 1));
  const optionId = (i: number) => `${listId}-opt-${i}`;
  useEffect(() => {
    document.getElementById(optionId(activeIndex))?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, entries.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    if (e.key === 'Tab') {
      // Focus trap: cycle between the dialog's own controls.
      const focusable = [...(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
      if (!focusable.length) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      return;
    }
    if (e.target !== inputRef.current) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!entries.length) return;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((activeIndex + step + entries.length) % entries.length);
    } else if (e.key === 'Home' && e.ctrlKey) { e.preventDefault(); setActive(0); }
    else if (e.key === 'End' && e.ctrlKey) { e.preventDefault(); setActive(Math.max(0, entries.length - 1)); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      entries[activeIndex]?.run();
    }
  };

  let status = '';
  if (searching) status = 'Searching lessons and exercises…';
  else if (current?.error) status = `Search failed: ${current.error}`;
  else if (current && !current.items.length) status = `No lessons or exercises match “${term}”.`;
  else if (current) status = `${current.items.length >= 60 ? 'Top ' : ''}${current.items.length} ${current.items.length === 1 ? 'match' : 'matches'}.`;
  else if (term.length === 1) status = 'Type one more letter to search lessons and exercises.';

  let lastGroup = '';
  return <div className="palette-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="palette" role="dialog" aria-modal="true" aria-label="Search and commands" ref={dialogRef} onKeyDown={onKeyDown}>
      <div className="palette-input-row">
        <Icon name="search" size={18} />
        <input ref={inputRef} className="palette-input" type="text" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="Search lessons and exercises, or type a command" aria-label="Search lessons, exercises and commands"
          role="combobox" aria-expanded={entries.length > 0} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={entries.length ? optionId(activeIndex) : undefined} autoComplete="off" spellCheck={false} />
        <button type="button" className="palette-close" onClick={onClose} aria-label="Close search"><Icon name="close" size={16} /></button>
      </div>
      <div className="palette-list" role="listbox" id={listId} ref={listRef} aria-label="Results">
        {entries.map((entry, i) => {
          const heading = entry.group !== lastGroup ? entry.group : '';
          lastGroup = entry.group;
          return <div key={entry.key} role="presentation">
            {heading && <div className="palette-group" role="presentation">{heading}</div>}
            <div id={optionId(i)} role="option" aria-selected={i === activeIndex} className={i === activeIndex ? 'palette-option active' : 'palette-option'}
              onMouseMove={() => { if (i !== activeIndex) setActive(i); }} onClick={entry.run}>
              <Icon name={entry.icon} size={18} />
              <span className="palette-option-text"><span className="palette-option-label">{entry.label}</span>{entry.detail && <span className="palette-option-detail">{entry.detail}</span>}</span>
            </div>
          </div>;
        })}
      </div>
      <div className="palette-footer">
        <span role="status" aria-live="polite" className="palette-status">{status}{current?.error && <> <button type="button" className="link-button" onClick={() => setRetry((n) => n + 1)}>Try again</button></>}</span>
        <span className="palette-keys" aria-hidden="true"><kbd>↑</kbd><kbd>↓</kbd> move <kbd>Enter</kbd> open <kbd>Esc</kbd> close</span>
      </div>
    </div>
  </div>;
}
