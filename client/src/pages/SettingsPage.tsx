import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ankiUrl, errMsg, EXPORT_URL, type BackupFile, type CourseSummary, type ImportSummary, type ServerSettings } from '../api';
import { useTitle } from '../title';
import { DailyGoal } from '../components/DailyGoal';
import { TRACKS } from '../../../shared/tracks';
import './settings.css';

const IMPORTED_FLAG = 'bootforge:imported';
const RESTORED_FLAG = 'bootforge:restored';
const KIND_LABEL: Record<BackupFile['kind'], string> = { daily: 'Daily', 'pre-import': 'Before import', 'pre-restore': 'Before restore' };
const MAX_IMPORT_BYTES = 120 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const tableLabel = (table: string) => table.replace(/_/g, ' ');

type Pending = { fileName: string; json: string; summary: ImportSummary };

export function SettingsPage() {
  useTitle('Settings');
  const [settings, setSettings] = useState<ServerSettings | null>(null);
  const [backups, setBackups] = useState<BackupFile[] | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [pending, setPending] = useState<Pending | null>(null);
  const [importError, setImportError] = useState('');
  const [busy, setBusy] = useState<'' | 'checking' | 'importing'>('');
  const [justImported, setJustImported] = useState(false);
  const [justRestored, setJustRestored] = useState('');
  const [restoreTarget, setRestoreTarget] = useState<BackupFile | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState('');
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [ankiCourse, setAnkiCourse] = useState('');
  const [ankiMisses, setAnkiMisses] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(IMPORTED_FLAG)) { sessionStorage.removeItem(IMPORTED_FLAG); setJustImported(true); }
      const restored = sessionStorage.getItem(RESTORED_FLAG);
      if (restored) { sessionStorage.removeItem(RESTORED_FLAG); setJustRestored(restored); }
    } catch { /* Storage unavailable: skip the confirmation banner. */ }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.courses().then((list) => { if (!cancelled) setCourses(list); }, () => { /* The Anki course filter just stays at "All courses". */ });
    return () => { cancelled = true; };
  }, []);

  const confirmRestore = async () => {
    if (!restoreTarget || restoring) return;
    setRestoring(true);
    setRestoreError('');
    try {
      await api.restoreBackup(restoreTarget.name);
      try { sessionStorage.setItem(RESTORED_FLAG, restoreTarget.name); } catch { /* The reload still shows the restored progress. */ }
      // Every open view was built from the old data.
      window.location.reload();
    } catch (e) {
      setRestoreError(errMsg(e));
      setRestoring(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setError('');
    Promise.all([api.settings(), api.backups()]).then(([info, list]) => {
      if (cancelled) return;
      setSettings(info);
      setBackups(list.backups);
    }, (e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, [retry]);

  const chooseFile = async (file: File | undefined) => {
    if (fileInput.current) fileInput.current.value = ''; // picking the same file again must fire onChange
    if (!file) return;
    setPending(null);
    setImportError('');
    setJustImported(false);
    if (file.size > MAX_IMPORT_BYTES) return setImportError('That file is too large to be a BootForge export.');
    setBusy('checking');
    try {
      const json = await file.text();
      try { JSON.parse(json); } catch { throw new Error('That file is not valid JSON. Choose a file saved with “Export progress”.'); }
      setPending({ fileName: file.name, json, summary: await api.importProgress(json, true) });
    } catch (e) {
      setImportError(errMsg(e));
    } finally {
      setBusy('');
    }
  };

  const confirmImport = async () => {
    if (!pending || busy) return;
    setBusy('importing');
    setImportError('');
    try {
      await api.importProgress(pending.json, false);
      try { sessionStorage.setItem(IMPORTED_FLAG, '1'); } catch { /* The reload still shows the restored progress. */ }
      // Every open view (header stats, drafts, review queues) was built from the old data.
      window.location.reload();
    } catch (e) {
      setImportError(errMsg(e));
      setBusy('');
    }
  };

  const inFile = pending?.summary.tables.filter((t) => t.inFile) ?? [];
  const kept = pending?.summary.tables.filter((t) => !t.inFile) ?? [];
  const incomingTotal = inFile.reduce((sum, t) => sum + t.incoming, 0);
  const currentTotal = inFile.reduce((sum, t) => sum + t.current, 0);

  return <div className="settings-page">
    <p className="breadcrumb"><Link to="/courses">Courses</Link> / Settings</p>
    <h1>Settings</h1>
    <p className="muted">Where your progress lives, how to back it up or move it, and who can reach this BootForge server.</p>
    {error && <p className="error" role="alert">Unable to load settings: {error} <button type="button" className="btn secondary" onClick={() => setRetry((n) => n + 1)}>Try again</button></p>}
    {justImported && <p className="settings-ok" role="status">Import complete — your progress was replaced with the imported file.</p>}
    {justRestored && <p className="settings-ok" role="status">Restore complete — your progress is back to <code>{justRestored}</code>. The data you had before is kept as a “Before restore” backup.</p>}

    <section className="surface-card settings-section" aria-labelledby="settings-goal">
      <h2 id="settings-goal">Daily goal</h2>
      <p>Your daily goal is to clear today’s queue: every review that is due, plus the number of new exercises you pick here. XP is still counted, as flavour; it is no longer the goal.</p>
      <DailyGoal />
    </section>

    <section className="surface-card settings-section" aria-labelledby="settings-data">
      <h2 id="settings-data">Your data</h2>
      <p>All progress, submissions, reviews, bookmarks, and notes are stored in one database file on this computer:</p>
      {settings ? <code className="settings-path">{settings.dbPath}</code> : !error && <p className="muted" role="status">Loading…</p>}
      {settings?.pathsRedacted && <p className="muted small">Full folder paths are only shown when you open this page on the computer running BootForge.</p>}
      {settings?.legacyDbPath && <p className="settings-warning" role="alert"><strong>Another progress database was found</strong> at <code>{settings.legacyDbPath}</code>, in the folder the server was started from. It is not the one in use. If progress looks missing, stop the server and copy that file over the database above.</p>}
      <p className="muted small">The location no longer depends on the folder the server was started from. Set <code>BOOTFORGE_DATA</code> to keep it somewhere else.</p>
    </section>

    <section className="surface-card settings-section" aria-labelledby="settings-transfer">
      <h2 id="settings-transfer">Export and import</h2>
      <p>Export saves everything as one JSON file you can keep as a backup or carry to another computer. Import <strong>replaces</strong> every table found in the export file with the file’s rows; a table the file does not contain (for example, an export made before that feature existed) is left untouched.</p>
      <div className="settings-actions">
        <a className="btn primary" href={EXPORT_URL} download>Export progress</a>
        <button type="button" className="btn secondary" disabled={Boolean(busy)} onClick={() => fileInput.current?.click()}>
          {busy === 'checking' ? 'Checking file…' : 'Import from file…'}
        </button>
        <input ref={fileInput} className="settings-file" type="file" accept="application/json,.json" tabIndex={-1} aria-hidden="true"
          onChange={(e) => void chooseFile(e.target.files?.[0])} />
      </div>
      {importError && <p className="error" role="alert">{importError}</p>}
      {pending && <div role="region" aria-label="Import preview">
        <div className="settings-warning">
          <strong>Nothing has changed yet.</strong> Importing <code>{pending.fileName}</code>
          {pending.summary.exportedAt && <> (exported {new Date(pending.summary.exportedAt).toLocaleString()})</>} will replace {currentTotal.toLocaleString()} saved
          {' '}{currentTotal === 1 ? 'row' : 'rows'} with {incomingTotal.toLocaleString()}. A backup of the current database is taken first.
          {inFile.length > 0 && incomingTotal === 0 && currentTotal > 0 && <> <strong>This file contains no rows for these tables — importing it erases them.</strong></>}
          {kept.length > 0 && <> <strong>{kept.length === 1 ? 'One table is' : `${kept.length} tables are`} not in this file and will be kept exactly as {kept.length === 1 ? 'it is' : 'they are'}:</strong> {kept.map((t) => tableLabel(t.table)).join(', ')}.</>}
          {inFile.length === 0 && <> <strong>This file contains no tables, so importing it changes nothing.</strong></>}
        </div>
        <div className="settings-table-wrap">
          <table className="settings-table">
            <thead><tr><th scope="col">Data</th><th scope="col" className="num">Now</th><th scope="col" className="num">After import</th></tr></thead>
            <tbody>
              {pending.summary.tables.map((t) => <tr key={t.table} className={t.current !== t.incoming ? 'changed' : undefined}>
                <th scope="row">{tableLabel(t.table)}</th>
                <td className="num">{t.current.toLocaleString()}</td>
                <td className="num">{t.inFile ? t.incoming.toLocaleString() : `${t.incoming.toLocaleString()} (not in file — kept)`}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <div className="settings-actions">
          <button type="button" className="btn primary" disabled={Boolean(busy)} onClick={() => void confirmImport()}>
            {busy === 'importing' ? 'Importing…' : 'Replace my progress with this file'}
          </button>
          <button type="button" className="btn ghost" disabled={Boolean(busy)} onClick={() => { setPending(null); setImportError(''); }}>Cancel</button>
        </div>
      </div>}
    </section>

    <section className="surface-card settings-section" aria-labelledby="settings-anki">
      <h2 id="settings-anki">Export to Anki</h2>
      <p>Download flashcards, plus the quizzes and output predictions you missed, as a tab-separated file for Anki.</p>
      <div className="settings-actions">
        <label className="field-label" htmlFor="anki-course">Course</label>
        <select id="anki-course" className="text-input" style={{ width: 'auto', maxWidth: '100%' }} value={ankiCourse} onChange={(e) => setAnkiCourse(e.target.value)}>
          <option value="">All courses</option>
          {TRACKS.map((t) => { const items = courses.filter((c) => c.track === t.id); return items.length ? <optgroup key={t.id} label={t.title}>
            {items.map((c) => <option key={c.id} value={c.id}>{String(c.order).padStart(2, '0')} · {c.title}</option>)}
          </optgroup> : null; })}
          {/* Courses whose track this build does not know still appear. */}
          {courses.filter((c) => !TRACKS.some((t) => t.id === c.track)).map((c) => <option key={c.id} value={c.id}>{String(c.order).padStart(2, '0')} · {c.title}</option>)}
        </select>
        <label><input type="checkbox" checked={ankiMisses} onChange={(e) => setAnkiMisses(e.target.checked)} /> Only what I missed</label>
      </div>
      <div className="settings-actions">
        <a className="btn secondary" href={ankiUrl({ courseId: ankiCourse || undefined, misses: ankiMisses })} download>Download Anki file (.txt, tab-separated)</a>
      </div>
      <p className="muted small">In Anki choose File → Import and pick the file; it maps the columns to Front, Back and Tags. It holds every flashcard plus the quizzes and output predictions you have missed (with “Only what I missed”, just the cards you missed or rated “Again”).</p>
    </section>

    <section className="surface-card settings-section" aria-labelledby="settings-backups">
      <h2 id="settings-backups">Automatic backups</h2>
      <p>BootForge snapshots the database the first time it starts each day and keeps the newest seven, plus one before every import.</p>
      {settings && <code className="settings-path">{settings.backupDir}</code>}
      {backups && backups.length === 0 && <p className="muted" role="status">No backups yet. The first one is written the next time the server starts with progress to protect.</p>}
      {backups && backups.length > 0 && <div className="settings-table-wrap">
        <table className="settings-table">
          <thead><tr><th scope="col">File</th><th scope="col">Kind</th><th scope="col">Created</th><th scope="col" className="num">Size</th><th scope="col">Action</th></tr></thead>
          <tbody>
            {backups.map((b) => <tr key={b.name} className={restoreTarget?.name === b.name ? 'changed' : undefined}>
              <th scope="row"><code>{b.name}</code></th>
              <td>{KIND_LABEL[b.kind] ?? b.kind}</td>
              <td>{new Date(b.createdAt).toLocaleString()}</td>
              <td className="num">{formatBytes(b.bytes)}</td>
              <td><button type="button" className="btn ghost" disabled={restoring || Boolean(busy)}
                onClick={() => { setRestoreTarget(b); setRestoreError(''); }} aria-label={`Restore ${b.name}`}>Restore</button></td>
            </tr>)}
          </tbody>
        </table>
      </div>}
      {restoreTarget && <div role="region" aria-label="Restore confirmation" className="settings-warning">
        <p><strong>Restore <code>{restoreTarget.name}</code> from {new Date(restoreTarget.createdAt).toLocaleString()}?</strong> Every table is replaced with the backup’s rows. Your current data is snapshotted first (a “Before restore” backup), so you can undo this.</p>
        <div className="settings-actions">
          <button type="button" className="btn primary" disabled={restoring} onClick={() => void confirmRestore()}>{restoring ? 'Restoring…' : 'Restore this backup'}</button>
          <button type="button" className="btn ghost" disabled={restoring} onClick={() => { setRestoreTarget(null); setRestoreError(''); }}>Cancel</button>
        </div>
      </div>}
      {restoreError && <p className="error" role="alert">The backup was not restored: {restoreError}</p>}
      <p className="muted small">Restoring keeps a “Before restore” snapshot of what you had. With the server stopped, you can still restore by hand: copy a backup file over <code>progress.db</code> and delete any <code>progress.db-wal</code> and <code>progress.db-shm</code> next to it.</p>
    </section>

    <section className="surface-card settings-section" aria-labelledby="settings-network">
      <h2 id="settings-network">Network access</h2>
      {settings && settings.loopbackOnly && <>
        <p><strong>Only this computer can reach BootForge.</strong> The server runs your exercise and playground code directly on this machine, so by default it listens on <code>{settings.host}</code> only and ignores requests from other websites.</p>
        <p>To study from a phone or tablet on the same Wi-Fi:</p>
        <ol className="settings-list">
          <li>Build the client once (<code>npm run build</code>), then start the server with <code>BOOTFORGE_HOST=0.0.0.0</code>.</li>
          <li>Open <code>http://&lt;this computer’s IP address&gt;:{settings.port}</code> on the phone. The address is printed here and in the server log once LAN access is on.</li>
          <li>If you reach it by a custom name, or through the dev client on port 5192, list those names or addresses in <code>BOOTFORGE_ALLOWED_HOSTS</code> (comma-separated).</li>
        </ol>
        <p className="settings-warning">Only do this on a network you trust: anyone who can reach the server can run code on this computer.</p>
      </>}
      {settings && !settings.loopbackOnly && <>
        <p className="settings-warning"><strong>LAN access is on</strong> (<code>BOOTFORGE_HOST={settings.host}</code>). Anyone on this network can run code on this computer through BootForge. Unset <code>BOOTFORGE_HOST</code> and restart to turn it off.</p>
        {settings.lanUrls.length > 0 && <>
          <p>Open one of these on your phone:</p>
          <ul className="settings-list">{settings.lanUrls.map((url) => <li key={url}><code>{url}</code></li>)}</ul>
        </>}
      </>}
      {settings && settings.allowedHosts.length > 0 && <p className="muted small">Extra allowed host names: {settings.allowedHosts.join(', ')}</p>}
      {!settings && !error && <p className="muted" role="status">Loading…</p>}
    </section>
  </div>;
}
