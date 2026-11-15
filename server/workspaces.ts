// Project workspace (wave 17, roadmap E3): a cumulative multi-file project built milestone by milestone.
//
// - Definitions live in content/workspaces/*.mjs (BOOTFORGE_WORKSPACES overrides the folder), each a default export
//   { id, title, summary, language, starter, milestones: [{ id, title, brief, tests, hidden, reference, xp }], final }.
// - The learner edits a file tree that is saved on the server (`workspace_files`). Running milestone k grades the tree
//   against the visible and hidden tests of milestones 1..k (earlier milestones are a regression suite) and, for the
//   last milestone, the hidden final integration suite. The tests run in one hardened child (server/project-core.mjs).
// - A pass accepts the milestone and stores a snapshot of the tree (`workspace_milestones`); milestone k+1 starts from
//   it, and the learner can reset to it. Milestones are taken in order. The first acceptance of each pays its XP.
// - Hidden tests are never sent to the client, and a failed hidden test reports only its name.
// - "Export my project" is a .zip of the current tree (server/workspace-zip.ts).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { db } from './db.ts';
import { runProject } from './project-core.mjs';

export type FileTree = Record<string, string>;
export interface WorkspaceMilestone { id: string; title: string; brief: string; tests: FileTree; hidden: FileTree; reference: FileTree; xp: number }
export interface WorkspaceDefinition {
  id: string; title: string; summary: string; language: 'js' | 'ts'; starter: FileTree;
  milestones: WorkspaceMilestone[]; final: { title: string; hidden: FileTree };
}
export interface WorkspaceTestResult { name: string; pass: boolean; message?: string; hidden: boolean; milestoneId: string }
export interface WorkspaceRunResult { pass: boolean; milestoneId: string; accepted: boolean; firstAcceptance: boolean; xpAwarded: number; results: WorkspaceTestResult[]; stdout: string; timedOut: boolean }

export const FILE_LIMITS = { maxFiles: 30, maxFileChars: 50_000, maxTotalChars: 200_000 };
const PATH_RE = /^(?!.*\.\.)(?!test\/)(?!\/)[A-Za-z0-9_\-./]{1,120}\.(?:js|mjs|ts|json|md)$/;

db.exec(`
  CREATE TABLE IF NOT EXISTS workspace_files (project_id TEXT PRIMARY KEY, files_json TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS workspace_milestones (
    project_id TEXT NOT NULL, milestone_id TEXT NOT NULL, accepted_at TEXT NOT NULL, files_json TEXT NOT NULL,
    PRIMARY KEY (project_id, milestone_id)
  );
  CREATE TABLE IF NOT EXISTS workspace_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, project_id TEXT NOT NULL, milestone_id TEXT NOT NULL, ran_at TEXT NOT NULL,
    pass INTEGER NOT NULL, passed INTEGER NOT NULL, total INTEGER NOT NULL
  );
`);

let definitions = new Map<string, WorkspaceDefinition>();

const isTree = (value: unknown): value is FileTree =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value) && Object.values(value as object).every((v) => typeof v === 'string');

/** Throws on a malformed definition (also used by tests/workspace.test.mjs). */
export function checkDefinition(def: WorkspaceDefinition): void {
  const where = `workspace ${def?.id ?? '?'}`;
  if (!def || typeof def.id !== 'string' || !/^[a-z0-9-]+$/.test(def.id)) throw new Error(`${where}: id must be kebab-case`);
  if (!def.title || !def.summary) throw new Error(`${where}: title and summary are required`);
  if (def.language !== 'js' && def.language !== 'ts') throw new Error(`${where}: language must be js or ts`);
  if (!isTree(def.starter) || !Object.keys(def.starter).length) throw new Error(`${where}: starter files are required`);
  if (!Array.isArray(def.milestones) || def.milestones.length < 2) throw new Error(`${where}: at least two milestones`);
  const ids = new Set<string>();
  for (const m of def.milestones) {
    if (!m.id || ids.has(m.id)) throw new Error(`${where}: milestone ids must be unique`);
    ids.add(m.id);
    if (!m.title || !m.brief) throw new Error(`${where}/${m.id}: title and brief are required`);
    if (!isTree(m.tests) || !Object.keys(m.tests).length) throw new Error(`${where}/${m.id}: visible tests are required`);
    if (!isTree(m.hidden) || !Object.keys(m.hidden).length) throw new Error(`${where}/${m.id}: hidden tests are required`);
    if (!isTree(m.reference) || !Object.keys(m.reference).length) throw new Error(`${where}/${m.id}: a reference tree is required`);
    if (!Number.isInteger(m.xp) || m.xp <= 0) throw new Error(`${where}/${m.id}: xp must be a positive integer`);
    for (const p of [...Object.keys(m.tests), ...Object.keys(m.hidden)]) if (!p.startsWith('test/')) throw new Error(`${where}/${m.id}: test files live under test/ (${p})`);
    for (const p of Object.keys(m.reference)) if (!PATH_RE.test(p)) throw new Error(`${where}/${m.id}: bad reference path ${p}`);
  }
  for (const p of Object.keys(def.starter)) if (!PATH_RE.test(p)) throw new Error(`${where}: bad starter path ${p}`);
  if (!def.final?.title || !isTree(def.final.hidden) || !Object.keys(def.final.hidden).length) throw new Error(`${where}: a final hidden integration suite is required`);
}

/** Loads every definition from the workspaces folder. Safe to call again (reload). */
export async function loadWorkspaces(dir = path.resolve(process.env.BOOTFORGE_WORKSPACES ?? 'content/workspaces')): Promise<number> {
  const next = new Map<string, WorkspaceDefinition>();
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.mjs')).sort() : [];
  for (const file of files) {
    const mod = await import(pathToFileURL(path.join(dir, file)).href);
    const def = mod.default as WorkspaceDefinition;
    checkDefinition(def);
    if (next.has(def.id)) throw new Error(`workspace ${def.id}: defined twice`);
    next.set(def.id, def);
  }
  definitions = next;
  return next.size;
}

export const workspaceDefinition = (id: string) => definitions.get(id);
export const allWorkspaceDefinitions = () => [...definitions.values()];

/** Validates a learner tree: allowed paths only, size limits. Returns an error message or null. */
export function treeError(files: unknown): string | null {
  if (!isTree(files)) return 'Send files as an object of path → text.';
  const entries = Object.entries(files);
  if (!entries.length) return 'A project needs at least one file.';
  if (entries.length > FILE_LIMITS.maxFiles) return `At most ${FILE_LIMITS.maxFiles} files.`;
  let total = 0;
  for (const [p, text] of entries) {
    if (!PATH_RE.test(p)) return `"${p}" is not an allowed path: use letters, digits, - _ . /, a .js, .mjs, .ts, .json or .md extension, and keep files out of test/.`;
    if (text.length > FILE_LIMITS.maxFileChars) return `"${p}" is longer than ${FILE_LIMITS.maxFileChars} characters.`;
    total += text.length;
  }
  if (total > FILE_LIMITS.maxTotalChars) return `The project is larger than ${FILE_LIMITS.maxTotalChars} characters.`;
  return null;
}

interface AcceptedRow { milestone_id: string; accepted_at: string; files_json: string }
const acceptedRows = (projectId: string) =>
  db.prepare('SELECT milestone_id, accepted_at, files_json FROM workspace_milestones WHERE project_id = ?').all(projectId) as unknown as AcceptedRow[];

/** The latest accepted snapshot in milestone order, or the starter. */
function baseline(def: WorkspaceDefinition): { from: string; files: FileTree } {
  const accepted = new Map(acceptedRows(def.id).map((row) => [row.milestone_id, row]));
  for (let i = def.milestones.length - 1; i >= 0; i--) {
    const row = accepted.get(def.milestones[i].id);
    if (row) return { from: def.milestones[i].id, files: JSON.parse(row.files_json) };
  }
  return { from: 'starter', files: { ...def.starter } };
}

export function currentFiles(def: WorkspaceDefinition): FileTree {
  const row = db.prepare('SELECT files_json FROM workspace_files WHERE project_id = ?').get(def.id) as { files_json: string } | undefined;
  return row ? JSON.parse(row.files_json) : baseline(def).files;
}

export function saveFiles(def: WorkspaceDefinition, files: FileTree, now = new Date()): void {
  db.prepare('INSERT INTO workspace_files (project_id, files_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(project_id) DO UPDATE SET files_json = excluded.files_json, updated_at = excluded.updated_at')
    .run(def.id, JSON.stringify(files), now.toISOString());
}

/** Resets the tree to the latest accepted milestone (or the starter). Returns where it came from. */
export function resetFiles(def: WorkspaceDefinition, now = new Date()): { from: string; files: FileTree } {
  const base = baseline(def);
  saveFiles(def, base.files, now);
  return base;
}

/** Public view: no hidden tests, no references. */
export function workspaceView(def: WorkspaceDefinition) {
  const accepted = new Map(acceptedRows(def.id).map((row) => [row.milestone_id, row.accepted_at]));
  const nextIndex = def.milestones.findIndex((m) => !accepted.has(m.id));
  return {
    id: def.id, title: def.title, summary: def.summary, language: def.language,
    milestones: def.milestones.map((m, index) => ({
      id: m.id, title: m.title, brief: m.brief, tests: m.tests, hiddenCount: Object.keys(m.hidden).length, xp: m.xp,
      acceptedAt: accepted.get(m.id) ?? null, unlocked: index === 0 || accepted.has(def.milestones[index - 1].id),
    })),
    final: { title: def.final.title, hiddenCount: Object.keys(def.final.hidden).length },
    nextMilestoneId: nextIndex === -1 ? null : def.milestones[nextIndex].id,
    complete: nextIndex === -1,
    files: currentFiles(def),
    startedFrom: baseline(def).from,
    limits: FILE_LIMITS,
  };
}

export function workspaceSummaries() {
  return allWorkspaceDefinitions().map((def) => {
    const accepted = new Set(acceptedRows(def.id).map((row) => row.milestone_id));
    return { id: def.id, title: def.title, summary: def.summary, language: def.language, milestones: def.milestones.length, accepted: def.milestones.filter((m) => accepted.has(m.id)).length };
  });
}

const HIDDEN_TAG = ' · hidden · ';
/** Prefix every test a file registers, so results say which milestone (and whether hidden) they belong to. */
function tagTests(tree: FileTree, label: string): FileTree {
  const out: FileTree = {};
  for (const [p, source] of Object.entries(tree)) {
    const tag = JSON.stringify(label);
    out[p] = `const test = (name, fn) => globalThis.test(${tag} + name, fn); const it = test;\n${source}`;
  }
  return out;
}

/** The suite for milestone `index`: visible and hidden tests of milestones 0..index, plus the final suite at the end. */
export function suiteFor(def: WorkspaceDefinition, index: number): FileTree {
  const suite: FileTree = {};
  for (const m of def.milestones.slice(0, index + 1)) {
    Object.assign(suite, tagTests(m.tests, `${m.id} · `));
    Object.assign(suite, tagTests(m.hidden, `${m.id}${HIDDEN_TAG}`));
  }
  if (index === def.milestones.length - 1) Object.assign(suite, tagTests(def.final.hidden, `final${HIDDEN_TAG}`));
  return suite;
}

/** Grades `files` for one milestone without touching the database (used by the run endpoint and the content tests). */
export async function gradeMilestone(def: WorkspaceDefinition, milestoneId: string, files: FileTree) {
  const index = def.milestones.findIndex((m) => m.id === milestoneId);
  if (index === -1) throw new Error(`unknown milestone ${milestoneId}`);
  const raw = await runProject({ files, tests: suiteFor(def, index), language: def.language });
  const results: WorkspaceTestResult[] = raw.results.map((r: { name: string; pass: boolean; message?: string }) => {
    const hidden = r.name.includes(HIDDEN_TAG);
    const milestone = r.name.split(' · ')[0];
    const name = r.name.replace(HIDDEN_TAG, ' · ');
    // A hidden test reports only that it failed: its message could quote the expectation.
    return { name, pass: r.pass, hidden, milestoneId: milestone, ...(r.pass || hidden ? {} : { message: r.message }) };
  });
  return { pass: raw.pass && results.length > 0, results, stdout: String(raw.stdout ?? '').slice(0, 20_000), timedOut: raw.timedOut };
}

const XP_ID = (projectId: string, milestoneId: string) => `workspace:${projectId}/${milestoneId}`;

/** Saves `files`, runs the milestone and, on a pass, accepts it. Milestones must be taken in order. */
export async function runMilestone(def: WorkspaceDefinition, milestoneId: string, files: FileTree, now = new Date()): Promise<WorkspaceRunResult | { error: string }> {
  const index = def.milestones.findIndex((m) => m.id === milestoneId);
  if (index === -1) return { error: 'Unknown milestone.' };
  const accepted = new Set(acceptedRows(def.id).map((row) => row.milestone_id));
  if (index > 0 && !accepted.has(def.milestones[index - 1].id)) return { error: `Finish "${def.milestones[index - 1].title}" first.` };
  saveFiles(def, files, now);
  const graded = await gradeMilestone(def, milestoneId, files);
  const passed = graded.results.filter((r) => r.pass).length;
  db.prepare('INSERT INTO workspace_runs (project_id, milestone_id, ran_at, pass, passed, total) VALUES (?, ?, ?, ?, ?, ?)')
    .run(def.id, milestoneId, now.toISOString(), graded.pass ? 1 : 0, passed, graded.results.length);
  let firstAcceptance = false;
  let xpAwarded = 0;
  if (graded.pass) {
    firstAcceptance = !accepted.has(milestoneId);
    db.prepare('INSERT INTO workspace_milestones (project_id, milestone_id, accepted_at, files_json) VALUES (?, ?, ?, ?) ON CONFLICT(project_id, milestone_id) DO UPDATE SET accepted_at = excluded.accepted_at, files_json = excluded.files_json')
      .run(def.id, milestoneId, now.toISOString(), JSON.stringify(files));
    if (firstAcceptance) {
      xpAwarded = def.milestones[index].xp;
      db.prepare('INSERT INTO xp_events (ts, exercise_id, xp) VALUES (?, ?, ?)').run(now.toISOString(), XP_ID(def.id, milestoneId), xpAwarded);
    }
  }
  return { pass: graded.pass, milestoneId, accepted: graded.pass, firstAcceptance, xpAwarded, results: graded.results, stdout: graded.stdout, timedOut: graded.timedOut };
}
