import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { api, errMsg, DAILY_GOALS, type BackupFile, type Profile } from '../api';
import { useStats } from '../App';
import { useTheme } from '../theme';
import { ProfileForm } from './Onboarding';
import { Icon } from '../icons';
import './settings.css';

// ---- Browser-only preferences (editor font size, motion), applied to <html> ----

const PREFS_KEY = 'bootforge:prefs';
export const EDITOR_FONT_SIZES = [12, 13, 14, 15, 16, 18];
const DEFAULT_FONT_SIZE = 14;
export interface Prefs { editorFontSize: number; reduceMotion: boolean }

export function readPrefs(): Prefs {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null') as Partial<Prefs> | null;
    return {
      editorFontSize: EDITOR_FONT_SIZES.includes(Number(raw?.editorFontSize)) ? Number(raw!.editorFontSize) : DEFAULT_FONT_SIZE,
      reduceMotion: raw?.reduceMotion === true,
    };
  } catch { return { editorFontSize: DEFAULT_FONT_SIZE, reduceMotion: false }; }
}

/** Sets --editor-font-size and data-motion on <html>. Called at startup (App.tsx) and on every change. */
export function applyPrefs(prefs: Prefs = readPrefs()): void {
  const root = document.documentElement;
  if (prefs.editorFontSize === DEFAULT_FONT_SIZE) root.style.removeProperty('--editor-font-size');
  else root.style.setProperty('--editor-font-size', `${prefs.editorFontSize}px`);
  if (prefs.reduceMotion) root.dataset.motion = 'reduce';
  else delete root.dataset.motion;
}

function savePrefs(prefs: Prefs): boolean {
  applyPrefs(prefs);
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); return true; }
  catch { return false; }
}

/** True when the OS asks for less motion or the learner turned it on in Settings. */
export function prefersReducedMotion(): boolean {
  return document.documentElement.dataset.motion === 'reduce' || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

const formatBytes = (bytes: number) => bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
/** `progress-2026-11-09.db` or `progress-2026-11-09-1762700000000.db` -> a readable date. */
function backupLabel(name: string): string {
  const match = /^progress-(\d{4}-\d{2}-\d{2})(?:-(\d+))?\.db$/.exec(name);
  if (!match) return name;
  if (match[2]) return new Date(Number(match[2])).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  return `${new Date(`${match[1]}T12:00:00`).toLocaleDateString(undefined, { dateStyle: 'medium' })} (automatic)`;
}

/** `bootforge-export-2026-11-09.json`, using the local calendar date (not UTC). */
function exportName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `bootforge-export-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

type PendingImport ={ fileName: string; data: unknown; exportedAt: string; rows: number };

export function Settings() {
  const { stats, refresh } = useStats();
  const { theme, toggle } = useTheme();

  // Daily goal
  const [goalPicked, setGoalPicked] = useState<number | null>(null);
  const [goalBusy, setGoalBusy] = useState(false);
  const [goalError, setGoalError] = useState('');
  const goal = goalPicked ?? stats?.dailyGoal ?? 50;
  const changeGoal = async (next: number) => {
    if (goalBusy) return;
    setGoalBusy(true); setGoalError(''); setGoalPicked(next);
    try { await api.setDailyGoal(next); refresh(); }
    catch (e) { setGoalPicked(null); setGoalError(errMsg(e)); }
    finally { setGoalBusy(false); }
  };

  // Browser preferences
  const [prefs, setPrefs] = useState<Prefs>(readPrefs);
  const [prefsSaved, setPrefsSaved] = useState(true);
  const updatePrefs = (patch: Partial<Prefs>) => { const next = { ...prefs, ...patch }; setPrefs(next); setPrefsSaved(savePrefs(next)); };

  // Profile
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [profileError, setProfileError] = useState('');
  const [profileNote, setProfileNote] = useState('');
  const [profileVersion, setProfileVersion] = useState(0);
  const [resetBusy, setResetBusy] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setProfileError('');
    api.profile().then((value) => { if (!cancelled) setProfile(value.profile); }, (e) => { if (!cancelled) { setProfile(null); setProfileError(errMsg(e)); } });
    return () => { cancelled = true; };
  }, [profileVersion]);
  const profileSaved = () => { setProfileNote('Profile saved. Today follows the new goal.'); setProfileVersion((n) => n + 1); refresh(); };
  const resetOnboarding = async () => {
    if (resetBusy) return;
    setResetBusy(true); setProfileNote(''); setProfileError('');
    try {
      await api.clearProfile();
      // Today hides the questions for the session once they are skipped; a reset must bring them back.
      try { sessionStorage.removeItem('bootforge.onboarding-skipped'); } catch { /* Storage unavailable: nothing to clear. */ }
      setProfileNote('Onboarding reset. The setup questions show on Today again.'); setProfileVersion((n) => n + 1);
    }
    catch (e) { setProfileError(errMsg(e)); }
    finally { setResetBusy(false); }
  };

  // Data
  const [backups, setBackups] = useState<BackupFile[] | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupNote, setBackupNote] = useState('');
  const [dataError, setDataError] = useState('');
  const [pending, setPending] = useState<PendingImport | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importNote, setImportNote] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const confirmHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    let cancelled = false;
    api.backups().then((list) => { if (!cancelled) setBackups(list); }, (e) => { if (!cancelled) { setBackups([]); setDataError(errMsg(e)); } });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => { if (pending) confirmHeading.current?.focus(); }, [pending]);

  const backupNow = async () => {
    if (backupBusy) return;
    setBackupBusy(true); setBackupNote(''); setDataError('');
    try {
      const result = await api.backupNow();
      setBackups(result.backups);
      setBackupNote(result.created ? 'Backup saved.' : 'Nothing to back up yet: there is no progress.');
    } catch (e) { setDataError(errMsg(e)); }
    finally { setBackupBusy(false); }
  };

  // The server names the download by its UTC date, and that header beats the link's download attribute.
  // Fetching the file and saving it from a blob URL lets the name carry the learner's local date.
  const [exportBusy, setExportBusy] = useState(false);
  const exportNow = async () => {
    if (exportBusy) return;
    setExportBusy(true); setDataError('');
    try {
      const response = await fetch(api.exportUrl);
      if (!response.ok) throw new Error(`${response.status}: export failed`);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url; link.download = exportName();
      document.body.appendChild(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) { setDataError(`Could not export: ${errMsg(e)}`); }
    finally { setExportBusy(false); }
  };

  const chooseFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    setImportNote(''); setDataError(''); setPending(null);
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()) as { app?: unknown; exportedAt?: unknown; tables?: unknown };
      if (!data || data.app !== 'bootforge' || !data.tables || typeof data.tables !== 'object') throw new Error('This is not a BootForge export file.');
      const rows = Object.values(data.tables as Record<string, unknown>).reduce<number>((sum, table) => sum + (Array.isArray(table) ? table.length : 0), 0);
      setPending({ fileName: file.name, data, exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : '', rows });
    } catch (e) {
      setDataError(e instanceof SyntaxError ? 'That file is not valid JSON.' : errMsg(e));
    }
  };
  const confirmImport = async () => {
    if (!pending || importBusy) return;
    setImportBusy(true); setDataError('');
    try {
      const result = await api.importData(pending.data);
      setPending(null);
      setImportNote(`Imported ${result.rows.toLocaleString()} rows. Your previous data was backed up first.`);
      refresh();
      api.backups().then(setBackups, () => {});
    } catch (e) { setDataError(errMsg(e)); }
    finally { setImportBusy(false); }
  };
  const cancelImport = () => { setPending(null); fileInput.current?.focus(); };

  return <div className="settings">
    <section className="surface-card settings-card" aria-labelledby="settings-goal">
      <h2 id="settings-goal">Daily goal</h2>
      <fieldset className="choice-row">
        <legend className="muted small">XP to earn each day. A lesson's core set is usually 30 to 60 XP.</legend>
        {DAILY_GOALS.map((g) => <label key={g} className={`choice${goal === g ? ' picked' : ''}`}>
          <input type="radio" name="daily-goal" value={g} checked={goal === g} disabled={goalBusy && goal !== g} onChange={() => void changeGoal(g)} />
          <span>{g === 0 ? 'Off' : `${g} XP`}</span>
        </label>)}
      </fieldset>
      {goalError && <p className="error" role="alert">Could not save the goal: {goalError}</p>}
    </section>

    <section className="surface-card settings-card" aria-labelledby="settings-display">
      <h2 id="settings-display">Display</h2>
      <fieldset className="choice-row">
        <legend className="field-label">Theme</legend>
        {(['dark', 'light'] as const).map((t) => <label key={t} className={`choice${theme === t ? ' picked' : ''}`}>
          <input type="radio" name="theme" value={t} checked={theme === t} onChange={() => { if (theme !== t) toggle(); }} />
          <Icon name={t === 'dark' ? 'moon' : 'sun'} size={16} /><span>{t === 'dark' ? 'Dark' : 'Light'}</span>
        </label>)}
      </fieldset>
      <div className="settings-field">
        <label className="field-label" htmlFor="settings-font">Code editor font size</label>
        <select id="settings-font" value={prefs.editorFontSize} onChange={(e) => updatePrefs({ editorFontSize: Number(e.target.value) })}>
          {EDITOR_FONT_SIZES.map((size) => <option key={size} value={size}>{size}px{size === DEFAULT_FONT_SIZE ? ' (default)' : ''}</option>)}
        </select>
      </div>
      <label className="settings-check">
        <input type="checkbox" checked={prefs.reduceMotion} onChange={(e) => updatePrefs({ reduceMotion: e.target.checked })} />
        <span>Reduce motion<span className="muted small"> Turns off animations and smooth scrolling even if your system allows them.</span></span>
      </label>
      <p className="muted small" role="status">{prefsSaved ? 'Display settings are saved in this browser.' : 'Could not save in this browser; the change lasts until you reload.'}</p>
    </section>

    <section className="surface-card settings-card" aria-labelledby="settings-profile">
      <h2 id="settings-profile">Profile</h2>
      <p className="muted small">Your goal decides which courses Today puts first. Time per day sets a suggested daily goal.</p>
      {profile === undefined ? <p className="muted" role="status">Loading your profile…</p>
        : <ProfileForm key={profileVersion} current={profile} onSaved={profileSaved} submitLabel="Save profile" />}
      {profileError && <p className="error" role="alert">{profileError}</p>}
      {profileNote && <p className="success-text" role="status">{profileNote}</p>}
      <div className="settings-actions">
        <button type="button" className="btn ghost" onClick={() => void resetOnboarding()} aria-disabled={resetBusy || undefined}>{resetBusy ? 'Resetting…' : 'Reset onboarding'}</button>
        <span className="muted small">Clears the saved profile so the setup questions show again. Progress is kept.</span>
      </div>
    </section>

    <section className="surface-card settings-card" aria-labelledby="settings-data">
      <h2 id="settings-data">Your data</h2>
      <p className="muted small">Progress lives in one local database file. The server backs it up once a day and keeps the newest 14 copies.</p>
      <div className="settings-actions">
        <button type="button" className="btn secondary" onClick={() => void backupNow()} aria-disabled={backupBusy || undefined}>{backupBusy ? 'Backing up…' : 'Back up now'}</button>
        <a className="btn secondary inline-button" href={api.exportUrl} download={exportName()} aria-disabled={exportBusy || undefined}
          onClick={(e) => { e.preventDefault(); void exportNow(); }}><Icon name="download" size={16} /> {exportBusy ? 'Exporting…' : 'Export as JSON'}</a>
        <button type="button" className="btn secondary" onClick={() => fileInput.current?.click()}><Icon name="upload" size={16} /> Import…</button>
        <input ref={fileInput} type="file" accept="application/json,.json" className="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={(e) => void chooseFile(e)} />
      </div>
      {backupNote && <p className="success-text small" role="status">{backupNote}</p>}
      {importNote && <p className="success-text" role="status">{importNote}</p>}
      {dataError && <p className="error" role="alert">{dataError}</p>}
      {pending && <div className="settings-confirm" role="group" aria-labelledby="import-confirm-title">
        <h3 id="import-confirm-title" ref={confirmHeading} tabIndex={-1}>Replace all progress with this file?</h3>
        <p className="small"><strong>{pending.fileName}</strong>{pending.exportedAt && <>, exported {new Date(pending.exportedAt).toLocaleString()}</>}, {pending.rows.toLocaleString()} rows.</p>
        <p className="small">Importing replaces <strong>all</strong> current progress, notes, reviews and settings stored on the server. A backup of the current data is made first, so you can restore it from the backups folder.</p>
        <div className="settings-actions">
          <button type="button" className="btn primary danger" onClick={() => void confirmImport()} aria-disabled={importBusy || undefined}>{importBusy ? 'Importing…' : 'Replace my progress'}</button>
          <button type="button" className="btn ghost" onClick={cancelImport}>Cancel</button>
        </div>
      </div>}
      <h3 className="settings-subhead">Backups</h3>
      {backups === null ? <p className="muted small" role="status">Loading backups…</p>
        : backups.length ? <ul className="settings-backups">
          {backups.map((b) => <li key={b.name}><span>{backupLabel(b.name)}</span><span className="muted small">{formatBytes(b.bytes)}</span></li>)}
        </ul> : <p className="muted small">No backups yet. The first one is made once there is progress to save.</p>}
    </section>
  </div>;
}
