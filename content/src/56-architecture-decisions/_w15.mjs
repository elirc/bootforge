// Wave 15 (c17a) shaping helpers for this course: explain-backs, "upgrade this answer" items built from the
// key idea's `senior` line, and `shape()`, which applies a per-lesson plan (retrievals first, cuts, additions,
// explicit core picks, a short recap that links the owner lesson) to a module built by the lesson files.
import fs from 'node:fs';
import { writtenEx } from '../_lib.mjs';

const COURSE = 'architecture-decisions';
const IDEAS_FILE = new URL(`../../key-ideas/${COURSE}.json`, import.meta.url);

let ideaCache;
/** The live key ideas of this course, by id. */
export function idea(id) {
  if (!ideaCache) {
    ideaCache = new Map();
    const file = JSON.parse(fs.readFileSync(IDEAS_FILE, 'utf8'));
    for (const list of Object.values(file.modules)) for (const k of list) ideaCache.set(k.id, k);
  }
  const k = ideaCache.get(id);
  if (!k) throw new Error(`unknown key idea ${id}`);
  return k;
}

const rows = (list) => list.map(([id, label]) => ({ id, label }));

/** Explain-back: a short core written item (2–3 rubric rows, model answer of 200–350 characters). */
export function explain({ slug, title, prompt, solution, rubric, hints = [], explanation, skills }) {
  if (solution.length < 200 || solution.length > 350) throw new Error(`${slug}: explain-back model answer is ${solution.length} characters (200–350)`);
  if (rubric.length < 2 || rubric.length > 3) throw new Error(`${slug}: explain-back needs 2–3 rubric rows`);
  return writtenEx({ slug, title, prompt, solution, rubric: rows(rubric), hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });
}

/** The bullet every "upgrade this answer" rubric shares. */
export const SHARED_UPGRADE_ROW = {
  id: 'keeps-the-mid',
  label: 'Keeps what the mid answer got right and ties the addition to this system (its numbers, failure or operation), not generic advice.',
};

/**
 * "Upgrade this answer" (rv-reinforce-b §4, the senior delta as an exercise): the prompt is a passing mid-level
 * answer; the rubric is the key idea's `senior` line plus one shared row.
 */
export function upgrade({ slug, ideaId, title, question, mid, solution, skills }) {
  const k = idea(ideaId);
  if (!k.senior) throw new Error(`${slug}: ${ideaId} has no senior line`);
  return writtenEx({
    slug,
    title: `Upgrade this answer: ${title}`,
    prompt: `**Interviewer:** ${question}\n\n**A passing mid-level answer:**\n\n> ${mid}\n\nThis answer would pass at mid level. Rewrite it as a senior answer: keep what is right and add what is missing, in 2–4 more sentences.`,
    solution,
    rubric: [{ id: 'senior-delta', label: k.senior }, SHARED_UPGRADE_ROW],
    starter: '',
    difficulty: 2,
    tier: 'extra',
    hints: ['What would a senior interviewer ask next about this answer?'],
    explanation: `The mid answer is correct; the senior delta is: ${k.senior} Why it matters: ${k.why}`,
    ...(skills ? { skills } : {}),
  });
}

/**
 * Apply a plan to a module. plan = { lessons: { [lessonId]: { recap?, first?: [ex], cut?: [slug], add?: [ex],
 * core?: [slug], patch?: { slug: fn } } }, drop?: [lessonId] }. `core` lists the lesson's whole core set (it replaces the derived one).
 */
export function shape(mod, plan) {
  const drop = new Set(plan.drop ?? []);
  const known = new Set(mod.lessons.map((l) => l.id));
  for (const id of [...Object.keys(plan.lessons ?? {}), ...drop]) if (!known.has(id)) throw new Error(`shape ${mod.id}: unknown lesson ${id}`);
  const lessons = mod.lessons.filter((l) => !drop.has(l.id)).map((l) => {
    const p = plan.lessons?.[l.id];
    if (!p) return l;
    // patch: { slug: (ex) => ex } edits an existing exercise in place (for example, dropping a reviewOf whose target is cut).
    for (const slug of Object.keys(p.patch ?? {})) if (!l.exercises.some((ex) => ex.id === slug)) throw new Error(`shape ${l.id}: cannot patch unknown ${slug}`);
    const patched = l.exercises.map((ex) => (p.patch?.[ex.id] ? p.patch[ex.id](ex) : ex));
    const cut = new Set(p.cut ?? []);
    for (const slug of cut) if (!l.exercises.some((ex) => ex.id === slug)) throw new Error(`shape ${l.id}: cannot cut unknown ${slug}`);
    let exercises = [...(p.first ?? []), ...patched.filter((ex) => !cut.has(ex.id)), ...(p.add ?? [])];
    const core = new Set(p.core ?? []);
    for (const slug of core) if (!exercises.some((ex) => ex.id === slug)) throw new Error(`shape ${l.id}: core item ${slug} not in the lesson`);
    // The listed core is the whole core: every other item gets its non-core tier now, so nothing is derived on top.
    if (core.size) exercises = exercises.map((ex) => (core.has(ex.id) ? { ...ex, tier: 'core' }
      : { ...ex, tier: ex.tier && ex.tier !== 'core' ? ex.tier : ex.difficulty === 3 ? 'challenge' : 'extra' }));
    const seen = new Set();
    for (const ex of exercises) { if (seen.has(ex.id)) throw new Error(`shape ${l.id}: duplicate ${ex.id}`); seen.add(ex.id); }
    const explanation = p.recap ? `${p.recap.trim()}\n\n${l.explanation.replace(/^\n+/, '')}` : l.explanation;
    return { ...l, explanation, exercises };
  });
  return { ...mod, lessons };
}
