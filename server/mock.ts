// Mock interview mode (/mock): case files, the session table, and the /api/mock routes.
// Pure logic (plans, scoring, schema) lives in mock-core.mjs; this module does the I/O.
import fs from 'node:fs';
import path from 'node:path';
import type express from 'express';
import { db } from './db.ts';
import { creditIdeas } from './ideas.ts'; // k2: self-graded rubric items and deltas credit key ideas
// @ts-ignore - plain JS module shared with tooling
import { MOCK_LENGTHS, caseMinutes, caseOrder, planMock, scoreSession, rubricLevel, contrastScore, publicCase, revealCase, validateCase, validateFramework } from './mock-core.mjs';
// @ts-ignore - plain JS module shared with tooling
import { readGraph } from './diagram-core.mjs';
import type { DiagramGraph, MockPlan } from '../shared/types.ts';

const MOCK_DIR = path.resolve(process.env.BOOTFORGE_MOCKS ?? 'content/mocks');
const MAX_NOTE = 20000;
const MAX_ELAPSED = 4 * 3600;

interface Phase { id: string; title: string; minutes: number; short: number; prompt: string; notes: string }
interface Framework { phases: Phase[]; overBudget: string; structures: Record<string, { title: string; steps: string[] }> }
interface Clarify { id: string; q: string; a: string; reveals?: string[]; numbers?: boolean; noise?: boolean }
export interface MockCase {
  id: string; order: number; title: string; summary: string; prompt: string;
  /** int1 (c16b request): 'mid' marks a 25-minute mid-level round; `minutes` is the case's default clock. */
  level?: 'mid'; minutes?: number;
  hidden: { id: string; text: string }[]; numbers: string; clarify: Clarify[];
  followUps: { id: string; structure: string; ask: string; lookFor: string[]; model: string; idea?: string }[];
  redirects: { id: string; say: string; lookFor: string[]; model: string }[];
  modelAnswer: { title: string; text: string }[]; rubric: { id: string; level: 'mid' | 'senior'; label: string; idea?: string }[];
  midSenior: { mid: string; senior: string }[]; mistakes: string[];
  contrast: { mid: string; deltas: { id: string; text: string; senior: boolean; why: string; idea?: string }[] };
  /** k2: key ideas this case retrieves (sites; `idea` on rubric items and deltas is what a self-grade credits). */
  keyIdeas?: string[];
  diagramChecks: unknown[];
  source: { course: string; module: string; lesson: string; exercise?: string };
}

let framework: Framework | null = null;
let cases: MockCase[] = [];

/** Read framework.json and cases/*.json; invalid files are skipped with a warning. */
export function loadMocks(dir = MOCK_DIR): { cases: number } {
  framework = null;
  cases = [];
  try {
    const fw = JSON.parse(fs.readFileSync(path.join(dir, 'framework.json'), 'utf8')) as Framework;
    const problems = validateFramework(fw) as string[];
    if (problems.length) { console.warn(`[mock] framework.json: ${problems.join('; ')}`); return { cases: 0 }; }
    framework = fw;
  } catch (error) { console.warn('[mock] no framework.json:', (error as Error).message); return { cases: 0 }; }
  const caseDir = path.join(dir, 'cases');
  const files = fs.existsSync(caseDir) ? fs.readdirSync(caseDir).filter((f) => f.endsWith('.json')).sort() : [];
  for (const file of files) {
    try {
      const mock = JSON.parse(fs.readFileSync(path.join(caseDir, file), 'utf8')) as MockCase;
      const problems = validateCase(mock, framework) as string[];
      if (problems.length) console.warn(`[mock] skipped ${file}: ${problems.slice(0, 3).join('; ')}`);
      else cases.push(mock);
    } catch (error) { console.warn(`[mock] could not read ${file}:`, (error as Error).message); }
  }
  cases.sort(caseOrder);
  return { cases: cases.length };
}

db.exec(`
  CREATE TABLE IF NOT EXISTS mock_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_id TEXT NOT NULL,
    minutes INTEGER NOT NULL,
    seed INTEGER NOT NULL,
    started_at TEXT NOT NULL,
    finished_at TEXT NOT NULL,
    answer_json TEXT NOT NULL,
    score_json TEXT NOT NULL,
    grade_json TEXT,
    graded_at TEXT
  );
  CREATE INDEX IF NOT EXISTS mock_sessions_case ON mock_sessions (case_id, finished_at);
`);

interface SessionRow { id: number; case_id: string; minutes: number; seed: number; started_at: string; finished_at: string; answer_json: string; score_json: string; grade_json: string | null; graded_at: string | null }
const getCase = (id: string) => cases.find((c) => c.id === id);
const sessionCount = (caseId: string) => (db.prepare('SELECT COUNT(*) AS n FROM mock_sessions WHERE case_id = ?').get(caseId) as { n: number }).n;

export interface MockAnswer {
  asked: { id: string; at: number }[];
  phaseLog: { id: string; start: number; end: number }[];
  notes: Record<string, string>;
  diagram: DiagramGraph | null;
  followUps: { id: string; answer: string }[];
  redirect: { id: string; answer: string } | null;
  elapsed: number;
}

const num = (v: unknown, max = MAX_ELAPSED) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(0, Math.round(v)), max) : null);
const text = (v: unknown, max = MAX_NOTE) => (typeof v === 'string' ? v.slice(0, max) : '');

/** Validate and normalize a submitted session against its case and plan; returns an error message or the answer. */
export function readAnswer(mock: MockCase, plan: MockPlan, body: Record<string, unknown>): MockAnswer | string {
  const elapsed = num(body.elapsed);
  if (elapsed === null) return 'elapsed (seconds) is required';
  const questionIds = new Set(mock.clarify.map((q) => q.id));
  const asked: MockAnswer['asked'] = [];
  for (const a of Array.isArray(body.asked) ? body.asked.slice(0, 60) : []) {
    const at = num((a as { at?: unknown })?.at);
    const id = (a as { id?: unknown })?.id;
    if (typeof id === 'string' && questionIds.has(id) && at !== null && !asked.some((x) => x.id === id)) asked.push({ id, at });
  }
  const phaseIds = new Set(plan.phases.map((p) => p.id));
  const phaseLog: MockAnswer['phaseLog'] = [];
  for (const p of Array.isArray(body.phaseLog) ? body.phaseLog.slice(0, 200) : []) {
    const id = (p as { id?: unknown })?.id, start = num((p as { start?: unknown })?.start), end = num((p as { end?: unknown })?.end);
    if (typeof id === 'string' && phaseIds.has(id as never) && start !== null && end !== null && end >= start) phaseLog.push({ id, start, end });
  }
  const notes: Record<string, string> = {};
  const rawNotes = body.notes && typeof body.notes === 'object' ? body.notes as Record<string, unknown> : {};
  for (const id of phaseIds) { const t = text(rawNotes[id]); if (t.trim()) notes[id] = t; }
  let diagram: DiagramGraph | null = null;
  if (body.diagram) {
    const read = readGraph(body.diagram) as { graph?: DiagramGraph; error?: string };
    if (read.error) return `diagram: ${read.error}`;
    diagram = read.graph!.elements.length ? read.graph! : null;
  }
  const eventIds = new Set(plan.events.map((e) => e.id));
  const followUps: MockAnswer['followUps'] = [];
  for (const f of Array.isArray(body.followUps) ? body.followUps.slice(0, 5) : []) {
    const id = (f as { id?: unknown })?.id;
    if (typeof id === 'string' && eventIds.has(id) && mock.followUps.some((x) => x.id === id)) followUps.push({ id, answer: text((f as { answer?: unknown }).answer, 10000) });
  }
  const r = body.redirect as { id?: unknown; answer?: unknown } | null | undefined;
  const redirect = r && typeof r.id === 'string' && eventIds.has(r.id) && mock.redirects.some((x) => x.id === r.id) ? { id: r.id, answer: text(r.answer, 10000) } : null;
  return { asked, phaseLog, notes, diagram, followUps, redirect, elapsed };
}

/** Save a finished mock and return its id and score. */
export function saveMockSession(mock: MockCase, plan: MockPlan, answer: MockAnswer, now = new Date()) {
  const score = scoreSession(mock, plan, answer);
  const finished = now.toISOString();
  const started = new Date(now.getTime() - answer.elapsed * 1000).toISOString();
  const info = db.prepare('INSERT INTO mock_sessions (case_id, minutes, seed, started_at, finished_at, answer_json, score_json) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(mock.id, plan.minutes, plan.seed, started, finished, JSON.stringify(answer), JSON.stringify(score));
  return { id: Number(info.lastInsertRowid), score };
}

/** Store the self-grade (rubric ticks and contrast marks); returns the computed grade. */
export function gradeMockSession(id: number, rubricIds: string[], deltaIds: string[], now = new Date()) {
  const row = db.prepare('SELECT * FROM mock_sessions WHERE id = ?').get(id) as SessionRow | undefined;
  const mock = row && getCase(row.case_id);
  if (!row || !mock) return null;
  const rubricKnown = new Set(mock.rubric.map((r) => r.id)), deltaKnown = new Set(mock.contrast.deltas.map((d) => d.id));
  const ticked = [...new Set(rubricIds.filter((x) => rubricKnown.has(x)))];
  const marked = [...new Set(deltaIds.filter((x) => deltaKnown.has(x)))];
  const grade = { rubric: ticked, deltas: marked, ...rubricLevel(mock.rubric, ticked), contrast: contrastScore(mock.contrast, marked) };
  // k2: a rubric item ticked, or a senior-only delta marked, for the first time in this session credits its key idea.
  let before: { rubric?: string[]; deltas?: string[] } = {};
  try { before = row.grade_json ? JSON.parse(row.grade_json) : {}; } catch { before = {}; }
  const ideas = [
    ...mock.rubric.filter((r) => r.idea && ticked.includes(r.id) && !(before.rubric ?? []).includes(r.id)).map((r) => r.idea!),
    ...mock.contrast.deltas.filter((d) => d.idea && d.senior && marked.includes(d.id) && !(before.deltas ?? []).includes(d.id)).map((d) => d.idea!),
  ];
  db.prepare('UPDATE mock_sessions SET grade_json = ?, graded_at = ? WHERE id = ?').run(JSON.stringify(grade), now.toISOString(), id);
  if (ideas.length) {
    try { creditIdeas(ideas, { kind: 'mock', ref: `mock:${mock.id}` }, now); } catch (error) { console.warn('[mock] key idea credit failed:', (error as Error).message); }
  }
  return grade;
}

function summary(row: SessionRow) {
  const score = JSON.parse(row.score_json);
  const grade = row.grade_json ? JSON.parse(row.grade_json) : null;
  return {
    id: row.id, caseId: row.case_id, title: getCase(row.case_id)?.title ?? row.case_id, minutes: row.minutes,
    startedAt: row.started_at, finishedAt: row.finished_at,
    found: score.navigation.found, total: score.navigation.total, noise: score.navigation.noise,
    phases: score.phases.map((p: { id: string; title: string; budget: number; spent: number }) => ({ id: p.id, title: p.title, budget: p.budget, spent: p.spent })),
    level: grade?.level ?? null, mid: grade?.mid ?? null, midTotal: grade?.midTotal ?? null, senior: grade?.senior ?? null, seniorTotal: grade?.seniorTotal ?? null,
    contrast: grade ? { correct: grade.contrast.correct, total: grade.contrast.total } : null,
  };
}

export function mockHistory(caseId?: string) {
  const rows = (caseId
    ? db.prepare('SELECT * FROM mock_sessions WHERE case_id = ? ORDER BY finished_at DESC, id DESC LIMIT 100').all(caseId)
    : db.prepare('SELECT * FROM mock_sessions ORDER BY finished_at DESC, id DESC LIMIT 100').all()) as unknown as SessionRow[];
  return rows.map(summary);
}

const publicFramework = () => ({
  phases: framework!.phases.map((p) => ({ id: p.id, title: p.title, minutes: p.minutes, short: p.short, prompt: p.prompt, notes: p.notes })),
  overBudget: framework!.overBudget,
});

export function registerMock(app: express.Express): void {
  loadMocks();
  const ready = (res: express.Response) => { if (framework && cases.length) return true; res.status(503).json({ error: 'Mock interview cases are not available. Run node content/mocks/build.mjs.' }); return false; };

  app.get('/api/mock/cases', (_req, res) => {
    if (!ready(res)) return;
    const history = mockHistory();
    res.json({
      framework: publicFramework(), lengths: MOCK_LENGTHS,
      cases: cases.map((c) => {
        const mine = history.filter((h) => h.caseId === c.id);
        return { id: c.id, order: c.order, title: c.title, summary: c.summary, ...(c.level === 'mid' ? { level: 'mid' as const } : {}), minutes: caseMinutes(c), sessions: sessionCount(c.id), last: mine[0] ?? null };
      }),
    });
  });

  app.get('/api/mock/cases/:caseId', (req, res) => {
    if (!ready(res)) return;
    const mock = getCase(req.params.caseId);
    if (!mock) return res.status(404).json({ error: 'mock case not found' });
    // No (or an unknown) ?minutes= runs the case on its own clock (planMock falls back to caseMinutes).
    const minutes = req.query.minutes === undefined ? caseMinutes(mock) : Number(req.query.minutes);
    // The seed rotates follow-ups and redirects, so the next mock of a case asks different ones.
    const plan = planMock(framework, mock, { minutes, seed: sessionCount(mock.id) }) as MockPlan;
    res.json({ case: publicCase(mock), plan, framework: publicFramework() });
  });

  app.post('/api/mock/sessions', (req, res) => {
    if (!ready(res)) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const mock = typeof body.caseId === 'string' ? getCase(body.caseId) : undefined;
    if (!mock) return res.status(404).json({ error: 'mock case not found' });
    const seed = Number.isInteger(body.seed) ? body.seed as number : 0;
    const plan = planMock(framework, mock, { minutes: Number(body.minutes), seed }) as MockPlan;
    const answer = readAnswer(mock, plan, body);
    if (typeof answer === 'string') return res.status(400).json({ error: answer });
    const saved = saveMockSession(mock, plan, answer);
    res.json({ id: saved.id, score: saved.score, reveal: revealCase(mock, framework) });
  });

  app.get('/api/mock/sessions', (req, res) => {
    const caseId = typeof req.query.case === 'string' ? req.query.case : undefined;
    res.json(mockHistory(caseId));
  });

  app.get('/api/mock/sessions/:id', (req, res) => {
    if (!ready(res)) return;
    const row = db.prepare('SELECT * FROM mock_sessions WHERE id = ?').get(Number(req.params.id)) as SessionRow | undefined;
    const mock = row && getCase(row.case_id);
    if (!row || !mock) return res.status(404).json({ error: 'mock session not found' });
    res.json({ ...summary(row), answer: JSON.parse(row.answer_json), score: JSON.parse(row.score_json), grade: row.grade_json ? JSON.parse(row.grade_json) : null, reveal: revealCase(mock, framework), case: publicCase(mock), plan: planMock(framework, mock, { minutes: row.minutes, seed: row.seed }) });
  });

  app.put('/api/mock/sessions/:id/grade', (req, res) => {
    const { rubric, deltas } = req.body ?? {};
    const strings = (v: unknown) => Array.isArray(v) && v.length <= 50 && v.every((x) => typeof x === 'string');
    if (!strings(rubric) || !strings(deltas)) return res.status(400).json({ error: 'rubric and deltas must be arrays of ids' });
    const grade = gradeMockSession(Number(req.params.id), rubric, deltas);
    if (!grade) return res.status(404).json({ error: 'mock session not found' });
    res.json(grade);
  });
}
