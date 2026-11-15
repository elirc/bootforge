import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, type SearchResult } from '../api';
import { useTheme } from '../theme';
import './palette.css';

interface Action { id: string; label: string; hint: string; run: () => void }
type Option = { kind: 'action'; action: Action } | { kind: 'result'; result: SearchResult };

/**
 * Ctrl+K / ⌘K command palette (C7): curriculum search (courses first, then lessons, then exercises) plus
 * app actions. Opened from anywhere, including the "Search" button in the top bar.
 */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const { theme, toggle } = useTheme();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const go = (url: string) => { onClose(); navigate(url); };
  const actions: Action[] = useMemo(() => [
    { id: 'review', label: 'Start daily review', hint: 'Due reviews, most overdue first', run: () => go('/practice?mode=daily&start=1') },
    { id: 'today', label: 'Go to Today', hint: 'Your queue for today', run: () => go('/') },
    { id: 'courses', label: 'Browse courses', hint: 'The course catalog', run: () => go('/courses') },
    { id: 'practice', label: 'Custom practice', hint: 'Build a drill by course, format and difficulty', run: () => go('/practice') },
    { id: 'notes', label: 'Open notes', hint: 'Every lesson note you wrote', run: () => go('/notes') },
    { id: 'progress', label: 'Go to Progress', hint: 'Stats, skills, mastery map', run: () => go('/progress') },
    { id: 'map', label: 'Open the mastery map', hint: 'Modules × lessons, coloured by how you solved them', run: () => go('/progress/map') },
    { id: 'week', label: 'This week', hint: 'Weekly review', run: () => go('/progress/week') },
    { id: 'theme', label: theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme', hint: 'Toggle theme', run: () => { toggle(); onClose(); } },
    { id: 'settings', label: 'Go to settings', hint: 'Backups, export, daily goal', run: () => go('/settings') },
    { id: 'playground', label: 'Open the playground', hint: 'Scratch code runner', run: () => go('/playground') },
  ], [theme]); // eslint-disable-line react-hooks/exhaustive-deps

  const term = query.trim().toLowerCase();
  const matchedActions = term ? actions.filter((action) => action.label.toLowerCase().includes(term) || action.hint.toLowerCase().includes(term)) : actions;
  const options: Option[] = [...matchedActions.slice(0, term ? 4 : actions.length).map((action) => ({ kind: 'action' as const, action })), ...results.map((result) => ({ kind: 'result' as const, result }))];

  useEffect(() => {
    if (!open) return;
    returnFocus.current = document.activeElement as HTMLElement | null;
    setQuery(''); setResults([]); setActive(0);
    window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => { returnFocus.current?.focus?.(); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setActive(0);
    if (term.length < 2) { setResults([]); setSearching(false); return; }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(() => {
      api.search(term).then((list) => { if (!cancelled) setResults(list.slice(0, 30)); })
        .catch(() => { if (!cancelled) setResults([]); })
        .finally(() => { if (!cancelled) setSearching(false); });
    }, 120);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [term, open]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  if (!open) return null;
  const choose = (option: Option | undefined) => {
    if (!option) return;
    if (option.kind === 'action') option.action.run();
    else go(option.result.url);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') { event.preventDefault(); onClose(); }
    else if (event.key === 'ArrowDown') { event.preventDefault(); setActive((i) => Math.min(options.length - 1, i + 1)); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (event.key === 'Enter') { event.preventDefault(); choose(options[active]); }
    else if (event.key === 'Tab') event.preventDefault(); // focus stays in the palette
  };

  return <div className="palette-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="palette" role="dialog" aria-modal="true" aria-label="Search and commands" onKeyDown={onKeyDown}>
      <input ref={inputRef} className="palette-input" type="text" role="combobox" aria-expanded="true" aria-controls="palette-list"
        aria-activedescendant={options[active] ? `palette-option-${active}` : undefined} aria-autocomplete="list"
        placeholder="Search courses, lessons, exercises — or type a command" value={query} onChange={(e) => setQuery(e.target.value)} />
      <ul id="palette-list" ref={listRef} className="palette-list" role="listbox" aria-label="Results">
        {options.map((option, i) => <li key={option.kind === 'action' ? `a-${option.action.id}` : `r-${option.result.kind}-${option.result.url}`}
          id={`palette-option-${i}`} data-index={i} role="option" aria-selected={i === active}
          className={`palette-option${i === active ? ' active' : ''}`} onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); choose(option); }}>
          {option.kind === 'action'
            ? <><span className="palette-kind">Action</span><span className="palette-title">{option.action.label}</span><span className="palette-sub muted small">{option.action.hint}</span></>
            : <><span className="palette-kind">{option.result.kind}</span><span className="palette-title">{option.result.title}</span><span className="palette-sub muted small">{option.result.courseTitle}{option.result.kind !== 'course' && option.result.excerpt ? ` · ${option.result.excerpt}` : ''}</span></>}
        </li>)}
        {term.length >= 2 && !searching && !results.length && <li className="palette-empty muted small" role="presentation">No curriculum matches for “{query.trim()}”.</li>}
      </ul>
      <p className="palette-foot muted small" aria-live="polite">{searching ? 'Searching…' : '↑↓ to move · Enter to open · Esc to close'}</p>
    </div>
  </div>;
}
