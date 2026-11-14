import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { errMsg, projectsApi } from '../api';
import { Markdown } from '../md';
import { useTitle } from '../title';
import './projects.css';

// ---- API (kept here: client/src/api.ts belongs to another workstream) ----

type StepState = 'done' | 'current' | 'locked';
/** What bf reported with a pass (server/projects.ts StepLog). */
interface StepLog { checks?: number; totalChecks?: number; commit?: string; subject?: string; dirty?: boolean }
interface StepSummary {
  id: string; number: number; title: string; xp: number; done: boolean; completedAt: string | null; state: StepState;
  log?: StepLog; skills?: { id: string; title: string }[]; keyIdeas?: string[];
}
/** Set while the project's unlockAfter courses are unfinished (and no step is done); the project stays openable. */
interface ProjectLock { after: string[]; courses?: { id: string; title: string }[] }
interface ProjectSummary {
  id: string; title: string; summary: string;
  /** Place in the path order (the server already sorts the list by it). */
  order?: number;
  locked?: ProjectLock | null;
  prerequisites: { id: string; title: string }[];
  steps: StepSummary[];
  stepsTotal: number; stepsDone: number; xpTotal: number; xpEarned: number;
  complete: boolean; currentStepId: string | null; workspace: string | null;
}
interface StepDetail extends StepSummary { markdown: string; lessons: { url: string; title: string; courseTitle: string }[] }
interface ProjectDetail extends Omit<ProjectSummary, 'steps'> {
  steps: StepDetail[];
  commands: { init: string; check: string; next: string; status: string; log?: string; checkFromRepo: string; repo: string };
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try { message = JSON.parse(text).error ?? text; } catch { /* Plain-text error response. */ }
    throw new Error(`${res.status}: ${String(message).slice(0, 300)}`);
  }
  return res.json() as Promise<T>;
}
const fetchProjects = () => request<ProjectSummary[]>('/api/projects');
const fetchProject = (id: string) => request<ProjectDetail>(`/api/projects/${encodeURIComponent(id)}`);
const undoStep = (id: string, stepId: string) => request<ProjectDetail>(`/api/projects/${encodeURIComponent(id)}/steps/${encodeURIComponent(stepId)}`, { method: 'DELETE' });

/** Downloads the build log (Markdown made by the server from the recorded passes) as a file. */
async function downloadBuildLog(projectId?: string) {
  const markdown = await projectsApi.buildLog(projectId);
  const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${projectId ?? 'bootforge'}-build-log-${new Date().toISOString().slice(0, 10)}.md`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "Export build log": one Markdown file with the date, step, checks and commit of every passed step. */
function ExportLog({ projectId, disabled }: { projectId?: string; disabled?: boolean }) {
  const [state, setState] = useState<'idle' | 'busy' | 'error'>('idle');
  const run = async () => {
    if (state === 'busy' || disabled) return;
    setState('busy');
    try { await downloadBuildLog(projectId); setState('idle'); } catch { setState('error'); }
  };
  return (
    <span className="pj-export">
      <button type="button" className="btn secondary" aria-disabled={state === 'busy' || disabled || undefined} onClick={run}>
        {state === 'busy' ? 'Exporting…' : 'Export build log'}
      </button>
      {disabled && <span className="small muted"> Available after the first passed step.</span>}
      {state === 'error' && <span className="small error" role="alert"> The build log could not be exported. Is the server running?</span>}
    </span>
  );
}

/** "12 checks · commit abc1234": what bf recorded with the pass. */
function passSummary(log: StepLog | undefined): string {
  if (!log) return '';
  const parts: string[] = [];
  if (log.totalChecks !== undefined) parts.push(`${log.totalChecks} checks passed in this and earlier steps`);
  else if (log.checks !== undefined) parts.push(`${log.checks} checks passed`);
  if (log.commit) parts.push(`commit ${log.commit}${log.dirty ? ' (with uncommitted changes)' : ''}`);
  return parts.join(' · ');
}

// ---- Shared pieces ----

/** "Unlocks after Full-Stack CRUD and Engineering Practice", with links to the courses. */
function UnlocksAfter({ lock }: { lock: ProjectLock }) {
  const courses = lock.courses?.length ? lock.courses : lock.after.map((id) => ({ id, title: id }));
  return (
    <>
      Unlocks after{' '}
      {courses.map((course, index) => (
        <span key={course.id}>
          {index > 0 && (index === courses.length - 1 ? ' and ' : ', ')}
          <Link to={`/course/${course.id}`}>{course.title}</Link>
        </span>
      ))}
    </>
  );
}

function Meter({ done, total, label }: { done: number; total: number; label: string }) {
  return (
    <div className="pj-meter" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
      <span style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} />
    </div>
  );
}

/** A command the learner types in a terminal, with a copy button. */
function Command({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch { /* Clipboard access can be blocked; the text is selectable. */ }
  };
  return (
    <div className="pj-command">
      <code>{text}</code>
      <button type="button" className="btn ghost pj-copy" onClick={copy} aria-label={`Copy the command to ${label}`}>{copied ? 'Copied' : 'Copy'}</button>
    </div>
  );
}

const HowItWorks = () => (
  <p className="pj-note">
    You build a project in your own editor, in a folder on this computer. The <code>bf</code> tool runs the checks of the step
    and of every step before it there, so a later change cannot quietly break earlier work, and reports a pass to BootForge.
    Each pass counts as evidence for the skills the step uses (see Progress) and adds a row to the build log.
    Nothing is uploaded, and BootForge takes the tool's word for it.
  </p>
);

// ---- /projects ----

export function ProjectsPage() {
  useTitle('Projects');
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    fetchProjects().then((list) => { if (live) setProjects(list); }).catch((e) => { if (live) setError(errMsg(e)); });
    return () => { live = false; };
  }, []);

  return (
    <div className="projects-page">
      <h1>Projects</h1>
      <p className="pj-lede">Lessons teach one idea at a time. A project makes you put them together: real files, your own editor, a terminal, and checks that tell you when each step works.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {!projects && !error && <p className="muted" aria-busy="true">Loading projects…</p>}
      {projects && projects.length === 0 && (
        <div className="empty-state">
          <p>There are no projects yet.</p>
          <p className="small">Projects live in <code>content/projects</code>. Once one is there, start it from the BootForge folder with <code>npm run bf -- init &lt;project&gt;</code>.</p>
        </div>
      )}
      {projects && projects.length > 0 && (
        <ul className="pj-list">
          {projects.map((project) => (
            <li key={project.id} className={`pj-card${project.locked ? ' locked' : ''}`}>
              <div className="pj-card-head">
                <h2><Link to={`/projects/${project.id}`}>{project.title}</Link></h2>
                {project.complete && <span className="pj-badge done">Complete</span>}
                {!project.complete && project.stepsDone > 0 && <span className="pj-badge">In progress</span>}
                {project.locked && <span className="pj-badge locked">Locked</span>}
              </div>
              {project.locked && <p className="small pj-unlock"><UnlocksAfter lock={project.locked} />. You can read the steps now.</p>}
              <p>{project.summary}</p>
              <Meter done={project.stepsDone} total={project.stepsTotal} label={`${project.title} progress`} />
              <p className="small muted pj-card-meta">
                {project.stepsDone} of {project.stepsTotal} steps done · {project.xpEarned} of {project.xpTotal} XP
              </p>
              {project.prerequisites.length > 0 && (
                <p className="small pj-prereqs">
                  <span className="muted">Builds on: </span>
                  {project.prerequisites.map((course, index) => (
                    <span key={course.id}>{index > 0 && ', '}<Link to={`/course/${course.id}`}>{course.title}</Link></span>
                  ))}
                </p>
              )}
              <Link className={`btn ${project.locked ? 'secondary' : 'primary'} pj-open`} to={`/projects/${project.id}`}>
                {project.complete ? 'Review the steps' : project.stepsDone > 0 ? `Continue with step ${project.stepsDone + 1}` : project.locked ? 'Read the steps' : 'Start this project'}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {projects && projects.length > 0 && (
        <section className="pj-log" aria-labelledby="pj-log-title">
          <h2 id="pj-log-title">Build log</h2>
          <p className="small">A Markdown file for your portfolio: every passed step with its date, the checks that passed and the git commit it was recorded at. <code>bf log</code> prints the same thing in a terminal.</p>
          <ExportLog disabled={!projects.some((project) => project.stepsDone > 0)} />
        </section>
      )}
      <HowItWorks />
    </div>
  );
}

// ---- /projects/:projectId ----

const STATE_LABEL: Record<StepState, string> = { done: 'Done', current: 'Current step', locked: 'Not started' };
const STATE_MARK: Record<StepState, string> = { done: '✓', current: '→', locked: '' };

export function ProjectPage() {
  const { projectId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const latest = useRef<ProjectDetail | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusHeading = useRef(false);
  useTitle(project ? project.title : 'Project');

  const load = useCallback(async (announce: boolean) => {
    setBusy(true);
    try {
      const next = await fetchProject(projectId);
      const before = latest.current?.id === next.id ? latest.current.steps.find((step) => step.state === 'current') : undefined;
      latest.current = next;
      setProject(next);
      setError('');
      const passed = before && next.steps.find((step) => step.id === before.id)?.done;
      if (passed) setNotice(`Step ${before.number} is recorded as done.`);
      else if (announce && before) setNotice(`Looked at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}: step ${before.number} is not recorded as passed yet.`);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }, [projectId]);

  useEffect(() => { latest.current = null; setProject(null); setNotice(''); void load(false); }, [load]);
  // Coming back from the terminal is the moment the status may have changed.
  useEffect(() => {
    const onFocus = () => { void load(false); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);

  const selectedId = params.get('step');
  const selected = project?.steps.find((step) => step.id === selectedId)
    ?? project?.steps.find((step) => step.state === 'current')
    ?? project?.steps[project.steps.length - 1];

  useEffect(() => {
    if (!focusHeading.current) return;
    focusHeading.current = false;
    heading.current?.focus();
  }, [selected?.id]);

  if (error && !project) {
    return (
      <div className="projects-page">
        <p><Link to="/projects">← All projects</Link></p>
        <p className="error" role="alert">{error}</p>
      </div>
    );
  }
  if (!project || !selected) return <div className="projects-page"><p className="muted" aria-busy="true">Loading project…</p></div>;

  const current = project.steps.find((step) => step.state === 'current');
  const started = project.stepsDone > 0 || Boolean(project.workspace);
  const select = (stepId: string) => {
    focusHeading.current = true;
    setNotice('');
    setParams(stepId === current?.id ? {} : { step: stepId }, { replace: true });
  };
  const undo = async () => {
    const later = project.steps.filter((step) => step.done && step.number > selected.number).length;
    const warning = later
      ? `Mark step ${selected.number} and the ${later} completed step${later === 1 ? '' : 's'} after it as not done? Their XP is removed until the checks pass again.`
      : `Mark step ${selected.number} as not done? Its XP is removed until the check passes again.`;
    if (busy || !window.confirm(warning)) return;
    setBusy(true);
    try { const next = await undoStep(project.id, selected.id); latest.current = next; setProject(next); setNotice(''); setError(''); }
    catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  };

  return (
    <div className="projects-page">
      <p className="small"><Link to="/projects">← All projects</Link></p>
      <header className="pj-header">
        <h1>{project.title}</h1>
        <p className="pj-lede">{project.summary}</p>
        <Meter done={project.stepsDone} total={project.stepsTotal} label="Project progress" />
        <p className="small muted">{project.stepsDone} of {project.stepsTotal} steps done · {project.xpEarned} of {project.xpTotal} XP</p>
        {project.locked && (
          <p className="pj-state pj-unlock"><span><UnlocksAfter lock={project.locked} />. Read ahead as much as you like; Today offers the project once those courses are done, and you can start it earlier if you want to.</span></p>
        )}
      </header>

      {!started && (
        <section className="pj-start" aria-labelledby="pj-start-title">
          <h2 id="pj-start-title">Set up the project folder</h2>
          <p>Open a terminal in the BootForge folder (<code>{project.commands.repo}</code>) and run:</p>
          <Command text={project.commands.init} label="create the project folder" />
          <p className="small muted">
            This copies the starter files to <code>workspace/{project.id}</code> and prints the commands to use from there.
            To put the project somewhere else, add a folder path at the end. Then open the folder in your editor and come back here for step 1.
          </p>
        </section>
      )}

      <div className="pj-layout">
        <nav className="pj-steps" aria-label="Steps">
          <ol>
            {project.steps.map((step) => (
              <li key={step.id}>
                <button type="button" className={`pj-step ${step.state}${step.id === selected.id ? ' selected' : ''}`} aria-current={step.id === selected.id ? 'step' : undefined} onClick={() => select(step.id)}>
                  <span className="pj-step-mark" aria-hidden="true">{STATE_MARK[step.state] || step.number}</span>
                  <span className="pj-step-text">
                    <span className="pj-step-title">{step.title}</span>
                    <span className="small muted">Step {step.number} · {STATE_LABEL[step.state]} · {step.xp} XP</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <article className="pj-main">
          <p className="eyebrow">Step {selected.number} of {project.stepsTotal} · {selected.xp} XP</p>
          <h2 ref={heading} tabIndex={-1} className="pj-step-heading">{selected.title}</h2>

          {selected.state === 'done' && (
            <p className="pj-state done">
              <span>✓ Done{selected.completedAt ? ` on ${new Date(selected.completedAt).toLocaleDateString()}` : ''}.{passSummary(selected.log) ? <span className="small muted"> {passSummary(selected.log)}.</span> : null}</span>
              <button type="button" className="btn ghost" aria-disabled={busy} onClick={undo}>Mark as not done</button>
            </p>
          )}
          {selected.state === 'locked' && current && (
            <p className="pj-state">You can read ahead, but steps are completed in order. You are on step {current.number}, <button type="button" className="pj-link" onClick={() => select(current.id)}>{current.title}</button>.</p>
          )}
          {project.complete && selected.state === 'done' && selected.number === project.stepsTotal && (
            <p className="pj-state done">The project is complete. The folder is yours: keep building on it.</p>
          )}

          {selected.state === 'current' && (
            <section className="pj-run" aria-labelledby="pj-run-title">
              <h3 id="pj-run-title">Check your work</h3>
              <p className="small">In a terminal, from your project folder{project.workspace ? <> (<code>{project.workspace}</code>)</> : null}:</p>
              <Command text={project.commands.check} label="check this step" />
              <p className="small muted">Or from the BootForge folder: <code>{project.commands.checkFromRepo}</code></p>
              <div className="pj-run-actions">
                <button type="button" className="btn secondary" aria-disabled={busy} onClick={() => { if (!busy) void load(true); }}>{busy ? 'Checking…' : 'Check again'}</button>
                <span className="small muted" role="status">{notice}</span>
              </div>
              <p className="small muted">A step is marked done by the <code>bf</code> tool on your own machine when its checks pass. This page only shows what the tool reported.</p>
            </section>
          )}
          {error && <p className="error" role="alert">{error}</p>}

          <Markdown source={selected.markdown} className="pj-md" />

          {(selected.skills?.length ?? 0) > 0 && (
            <p className="small pj-skills">
              <span className="muted">{selected.done ? 'Recorded as evidence for: ' : 'A pass counts as evidence for: '}</span>
              {selected.skills!.map((skill) => skill.title).join(', ')}
            </p>
          )}

          {selected.lessons.length > 0 && (
            <section className="pj-lessons" aria-labelledby="pj-lessons-title">
              <h3 id="pj-lessons-title">Lessons that teach this step</h3>
              <ul>
                {selected.lessons.map((lesson) => (
                  <li key={lesson.url}><Link to={lesson.url}>{lesson.title}</Link> <span className="small muted">in {lesson.courseTitle}</span></li>
                ))}
              </ul>
            </section>
          )}
        </article>
      </div>
      <section className="pj-log" aria-labelledby="pj-log-title">
        <h2 id="pj-log-title">Build log</h2>
        <p className="small">The steps of this project you passed, with dates, checks and commits, as Markdown.{project.commands.log ? <> In a terminal: <code>{project.commands.log}</code></> : null}</p>
        <ExportLog projectId={project.id} disabled={project.stepsDone === 0} />
      </section>
      <HowItWorks />
    </div>
  );
}
