import { getCourses, getExercise, lessonLocation, listTitle } from './content.ts';
import {
  db, allProgress, allProjectEvidence, allBookmarks, getResume, saveSubmission, knownLessons, localDay,
  allReviewItems, getReviewItem, saveReviewItem, removeReviewItem, recordHelp, type ProgressRow, type ReviewItemRow,
} from './db.ts';
import { ownWrittenChars, writtenMinChars, isSeniorCriterion } from '../shared/written.ts';
import { AGAIN, cardRating, learn, ratingFor, review, type ItemKind, type ItemState, type Rating } from './scheduler.ts';
// @ts-ignore - plain JS module shared with tooling
import { lessonKind } from './tiers-core.mjs';
// k2: key ideas as review items (idea:<id>), credit from mapped exercises, weakest key ideas.
import {
  answerIdeaItem, cleanupIdeaItems, creditFromSubmission, ensureIdeaItems, ideaCourses, ideaModeOf, ideaOfItem, isIdeaItemId,
  orderDue, ownerOf, replacedByIdea, serveIdeaItem, weakIdeas,
} from './ideas.ts';
import type {
  Course, Exercise, GradeResult, LearningOverview, LessonMastery, MissReason, RedoItem, ReviewForecastDay, ReviewItem, ReviewMode,
  SkillSummary, WeakSkill,
} from '../shared/types.ts';

/**
 * The learning engine: what to review and when, mastery, and the weak-skill ranking.
 *
 * Skills (for progress and the weak-skill ranking):
 * - module: `courseId/moduleId`, shown as progress (always present, even for old JSON without metadata)
 * - concept: explicit shared ids that link exercises across courses
 * - lesson: `courseId/moduleId/lessonId`
 *
 * Reviews (wave 15) are scheduled per studied item, not per lesson, by server/scheduler.ts (FSRS-style):
 * - a core code item is re-coded from a blank editor on day 1, 7 and 30, then at FSRS intervals ('recode', or
 *   'alternate' when it has a `reviewOf` twin);
 * - a flashcard is one card in the deck, rated Again/Hard/Good/Easy ('card');
 * - other auto-graded items get a next-day check ('check'), usually with a sibling exercise of the same lesson;
 *   in a lesson that teaches code that single check is all they get;
 * - written answers are self-rated essays and are not scheduled.
 * Items only exist for lessons the learner worked in, and answering a review only moves that item.
 */
export type SkillKind = 'module' | 'concept' | 'lesson';
interface SkillDefinition { id: string; title: string; kind: SkillKind; exercises: Exercise[] }
interface LessonInfo { key: string; course: Course; courseId: string; moduleId: string; lessonId: string; courseTitle: string; lessonTitle: string; url: string; exercises: Exercise[]; core: Exercise[]; drill: boolean; order: number }
interface Placement { courseOrder: number; lessonKey: string; lesson: LessonInfo }

/** Bonus XP for clearing a due review (not for flashcards, which are self-rated). */
export const REVIEW_XP = 5;
/** New flashcards introduced into the review deck per local day. */
export const NEW_CARDS_PER_DAY = 10;

let cached: { courses: unknown; catalog: Map<string, SkillDefinition>; placement: Map<string, Placement>; lessons: Map<string, LessonInfo>; alternates: Map<string, Exercise[]> } | null = null;

function build() {
  const courses = getCourses();
  if (cached?.courses === courses && cached.catalog.size) return cached;
  const catalog = new Map<string, SkillDefinition>();
  const placement = new Map<string, Placement>();
  const lessons = new Map<string, LessonInfo>();
  const alternates = new Map<string, Exercise[]>();
  const moduleTitles = new Map<string, string>();
  for (const course of courses) for (const mod of course.modules) moduleTitles.set(`${course.id}/${mod.id}`, `${course.title}: ${mod.title}`);
  const add = (id: string, title: string, kind: SkillKind, ex: Exercise) => {
    if (!catalog.has(id)) catalog.set(id, { id, title, kind, exercises: [] });
    const skill = catalog.get(id)!;
    if (!skill.exercises.includes(ex)) skill.exercises.push(ex);
  };
  let order = 0;
  for (const course of courses) for (const mod of course.modules) for (const lesson of mod.lessons) {
    const moduleId = `${course.id}/${mod.id}`;
    const lessonKey = `${moduleId}/${lesson.id}`;
    const info: LessonInfo = {
      key: lessonKey, course, courseId: course.id, moduleId: mod.id, lessonId: lesson.id, courseTitle: course.title, lessonTitle: lesson.title,
      url: `/lesson/${encodeURIComponent(course.id)}/${encodeURIComponent(mod.id)}/${encodeURIComponent(lesson.id)}`,
      exercises: lesson.exercises, core: lesson.exercises.filter((ex) => ex.tier === 'core'), drill: lessonKind(course, mod, lesson) === 'drill', order: order++,
    };
    lessons.set(lessonKey, info);
    for (const ex of lesson.exercises) {
      placement.set(ex.id, { courseOrder: course.order, lessonKey, lesson: info });
      if (ex.reviewOf) alternates.set(ex.reviewOf, [...(alternates.get(ex.reviewOf) ?? []), ex]);
      add(moduleId, moduleTitles.get(moduleId)!, 'module', ex);
      add(lessonKey, `${course.title}: ${lesson.title}`, 'lesson', ex);
      for (const id of new Set(ex.skills ?? [])) {
        if (id === moduleId) continue;
        // A module id reused by another course (e.g. advanced SQL tagging sql-data/queries) stays a module skill.
        const title = moduleTitles.get(id) ?? conceptTitle(id);
        add(id, title, moduleTitles.has(id) ? 'module' : 'concept', ex);
      }
    }
  }
  cached = { courses, catalog, placement, lessons, alternates };
  return cached;
}

const ACRONYMS = new Set(['api', 'aria', 'crud', 'css', 'csv', 'dom', 'dto', 'fp', 'html', 'http', 'id', 'io', 'js', 'json', 'jwt', 'lru', 'slo', 'sql', 'sse', 'ts', 'ttl', 'ui', 'url']);

/** `crud-validation` → "CRUD Validation": title-cases a concept id, keeping known acronyms upper-case. */
export function conceptTitle(id: string): string {
  return id.split(/[./_-]+/).filter(Boolean)
    .map((word) => ACRONYMS.has(word.toLowerCase()) ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1)).join(' ');
}

export function skillCatalog(): Map<string, SkillDefinition> {
  return build().catalog;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const addDays = (now: Date, days: number) => new Date(now.getTime() + days * DAY_MS).toISOString();
const daysBetween = (from: string, to: Date) => Math.max(0, (to.getTime() - new Date(from).getTime()) / DAY_MS);

/** Deterministic ±1 day spread so long-interval reviews do not all land on one day. */
function jitter(key: string, days: number): number {
  if (days < 7) return days;
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return days + (Math.abs(hash) % 3) - 1;
}

/** Self-rated formats: the learner judges the pass, so it is never verified mastery. */
const SELF_RATED = new Set(['flashcard', 'written']);
const isSelfRated = (ex: Exercise) => SELF_RATED.has(ex.type);

// ---- Verified-effort XP (E-11) ----

/** XP caps for quick verified formats by difficulty: half of a code exercise or less. */
const QUICK_XP = [5, 10, 15];
const FLASHCARD_XP = 2;

/**
 * XP for a first pass, proportional to verified effort (applies to passes from wave 15 on; earlier XP stays):
 * - code and written: the authored XP (written is self-rated and pays only once, like every first pass);
 * - flashcards: 2 XP, on the first recall only;
 * - every other format (quiz, output, Parsons, fill, spot, match, steps, …): at most half of a code exercise of the
 *   same difficulty (5/10/15), halved after one wrong attempt and quartered after two or more.
 */
export function effortXp(ex: Exercise, priorFails = 0): number {
  if (ex.type === 'code' || ex.type === 'written') return ex.xp;
  if (ex.type === 'flashcard') return Math.min(ex.xp, FLASHCARD_XP);
  const base = Math.min(ex.xp, QUICK_XP[ex.difficulty - 1] ?? QUICK_XP[1]);
  const factor = priorFails <= 0 ? 1 : priorFails === 1 ? 0.5 : 0.25;
  return Math.max(1, Math.floor(base * factor));
}

// ---- Studied lessons and lesson completion ----

/**
 * Lessons the learner has actually worked on: tested out of, or with a submission on an exercise that was not
 * served as a review. Reviews only ever draw from these, so a review never teaches new material and passing one
 * never spreads reviews into lessons the learner has not started.
 */
export function studiedLessons(): Set<string> {
  const { placement } = build();
  const viaReview = new Set((db.prepare('SELECT DISTINCT exercise_id FROM review_log').all() as { exercise_id: string }[]).map((row) => row.exercise_id));
  const studied = new Set(knownLessons());
  for (const row of db.prepare('SELECT DISTINCT exercise_id FROM submissions WHERE review = 0').all() as { exercise_id: string }[]) {
    if (viaReview.has(row.exercise_id)) continue;
    const place = placement.get(row.exercise_id);
    if (place) studied.add(place.lessonKey);
  }
  return studied;
}

const solvedRow = (row?: ProgressRow) => row?.status === 'solved';
/** An unassisted pass (legacy solves predate help tracking and get the benefit of the doubt; self-rated passes without help count). */
function masteredItem(ex: Exercise, row?: ProgressRow): boolean {
  if (!solvedRow(row)) return false;
  if (row!.mastery === 'independent' || row!.mastery === 'legacy') return true;
  return isSelfRated(ex) && !row!.hints_used && !row!.revealed;
}

function masteryOf(info: LessonInfo, progress: Map<string, ProgressRow>, known: Set<string>): LessonMastery {
  const solved = info.core.filter((ex) => solvedRow(progress.get(ex.id)));
  const isKnown = known.has(info.key);
  const firstTry = solved.filter((ex) => progress.get(ex.id)?.first_try === 1 && masteredItem(ex, progress.get(ex.id))).length;
  const assisted = solved.filter((ex) => !masteredItem(ex, progress.get(ex.id))).length;
  const toRedo = solved.filter((ex) => !masteredItem(ex, progress.get(ex.id)) && !isSelfRated(ex)).length;
  const complete = info.core.length > 0 && (isKnown || solved.length === info.core.length);
  return {
    lessonKey: info.key, coreTotal: info.core.length, coreSolved: solved.length, firstTry, afterRetries: solved.length - firstTry - assisted,
    assisted, toRedo: isKnown ? 0 : toRedo, complete, mastered: complete && (isKnown || info.core.every((ex) => masteredItem(ex, progress.get(ex.id)))),
  };
}

/**
 * Mastery of one lesson. A lesson is *complete* when its core set is solved (the path moves on), and *mastered*
 * when every core item also has an unassisted pass, even one earned later in a blank-editor redo.
 */
export function lessonMastery(lessonKey: string): LessonMastery | null {
  const info = build().lessons.get(lessonKey);
  if (!info || !info.core.length) return null;
  return masteryOf(info, new Map(allProgress().map((row) => [row.exercise_id, row])), knownLessons());
}

/** Mastery of every lesson that has a core set, keyed by lesson key. */
export function lessonMasteryAll(progress = new Map(allProgress().map((row) => [row.exercise_id, row])), known = knownLessons()): Map<string, LessonMastery> {
  const out = new Map<string, LessonMastery>();
  for (const info of build().lessons.values()) if (info.core.length) out.set(info.key, masteryOf(info, progress, known));
  return out;
}

// ---- Item kinds, served exercises, modes ----

/** How an item is scheduled; null = not scheduled (self-rated essays). */
export function itemKind(ex: Exercise): ItemKind | null {
  if (ex.type === 'flashcard') return 'card';
  if (ex.type === 'written') return null;
  if (ex.type === 'code' && ex.tier === 'core') return 'code';
  const lesson = build().placement.get(ex.id)?.lesson;
  // k2: an exercise mapped to a key idea is reviewed through the idea's item, not its own check (no double review).
  if (replacedByIdea(ex, lesson?.key)) return null;
  // Recognition reviews do not keep a code skill: in a lesson that teaches code, quick items get one next-day check.
  if (ex.type === 'code' || !lesson || lesson.core.some((item) => item.type === 'code')) return 'check-once';
  return 'check';
}

/** The `reviewOf` twin of a code item, when it can be served without spoiling an unsolved core exercise. */
function alternateOf(ex: Exercise, progress: Map<string, ProgressRow>): Exercise | undefined {
  return (build().alternates.get(ex.id) ?? []).find((alt) => alt.type === ex.type && alt.id !== ex.id && (alt.tier !== 'core' || solvedRow(progress.get(alt.id))));
}

/**
 * The exercise presented when an item is due:
 * - code: the item itself from a blank editor; its `reviewOf` twin on odd ladder rungs and after an assisted pass;
 * - flashcard: the card;
 * - other formats: a sibling of the same lesson (its review twin, else optional practice of the same format, else
 *   any optional item), so the next-day check is not the very question just answered. Unsolved core items are
 *   never used: they belong to the lesson's first pass.
 */
function learnServe(ex: Exercise, step: number, assisted: boolean, progress = new Map(allProgress().map((row) => [row.exercise_id, row]))): Exercise {
  if (ex.type === 'flashcard') return ex;
  if (ex.type === 'code') {
    const alt = alternateOf(ex, progress);
    return alt && (assisted || step % 2 === 1) ? alt : ex;
  }
  return checkCandidates(ex, progress)[0] ?? ex;
}

/** Siblings that can present a check of `ex`, best first: its review twin, the same format, unseen optional practice. */
function checkCandidates(ex: Exercise, progress: Map<string, ProgressRow>): Exercise[] {
  const lesson = build().placement.get(ex.id)?.lesson;
  if (!lesson) return [];
  const usable = lesson.exercises.filter((other) => other.id !== ex.id && !SELF_RATED.has(other.type) && other.type !== 'code' &&
    other.prompt.trim() !== ex.prompt.trim() && (other.tier !== 'core' || solvedRow(progress.get(other.id))));
  return usable.sort((a, b) => checkScore(ex, b, progress) - checkScore(ex, a, progress) || a.id.localeCompare(b.id));
}
const checkScore = (ex: Exercise, other: Exercise, progress: Map<string, ProgressRow>) => (other.reviewOf === ex.id ? 100 : 0) +
  (other.type === ex.type ? 10 : 0) + (!progress.has(other.id) ? 5 : 0) + (other.tier === 'extra' ? 2 : 0);

/** The learner's progress rows keyed by exercise id. */
export type ProgressMap = Map<string, ProgressRow>;
/** A per-item schedule row (table review_items). */
export type ReviewRow = ReviewItemRow;

/**
 * The exercise presented for a due item, chosen when the item comes due (RE-05), so the siblings solved since it was
 * learned count. `taken` holds exercises already serving other due items: a serve is unique within the due set.
 * - flashcard: the card itself;
 * - code: the alternate chosen by the ladder (stored serve) while it is still a usable twin and free, else the item
 *   itself (re-code from a blank editor);
 * - every other format (and k2's idea items): the best free sibling of the same lesson (review twin, same format,
 *   unseen optional practice; never an unsolved core item). The item serves itself only when its lesson has nothing
 *   else; when every sibling is taken it serves itself if free, else shares the best sibling.
 * `pending` (optional) holds the sources of due items still waiting for a serve: among equally good siblings one of
 * those is preferred, so an all-core lesson's due checks serve each other in a cycle (a→b, b→c, c→a) and none is
 * left with only itself.
 */
export function serveFor(item: ReviewRow, progress: ProgressMap, taken: Set<string>, pending: Set<string> = new Set()): Exercise {
  if (isIdeaItemId(item.exercise_id)) {
    // k2: an idea item rotates through its idea's exercises (ideas.ts serveIdeaItem), unique within the due set.
    const served = serveIdeaItem(item, progress, taken) ?? getExercise(item.serve_id);
    if (served) return served;
    throw new Error(`serveFor: nothing to serve for ${item.exercise_id}`);
  }
  const ex = getExercise(item.exercise_id);
  if (!ex) {
    const stored = getExercise(item.serve_id);
    if (stored) return stored;
    throw new Error(`serveFor: unknown exercise ${item.exercise_id}`);
  }
  if (ex.type === 'flashcard') return ex;
  if (ex.type === 'code') {
    const twins = build().alternates.get(ex.id) ?? [];
    const stored = item.serve_id !== ex.id ? twins.find((alt) => alt.id === item.serve_id) : undefined;
    return stored && stored.type === ex.type && (stored.tier !== 'core' || solvedRow(progress.get(stored.id))) && !taken.has(stored.id) ? stored : ex;
  }
  const candidates = checkCandidates(ex, progress);
  if (!candidates.length) return ex;
  const free = candidates.filter((other) => !taken.has(other.id));
  if (!free.length) return taken.has(ex.id) ? candidates[0] : ex;
  const best = checkScore(ex, free[0], progress);
  return free.find((other) => checkScore(ex, other, progress) === best && pending.has(other.id)) ?? free[0];
}

/**
 * Picks the serve of every due item that has none for its current due date yet (serve_at !== due_at), most overdue
 * first, keeping the serves already picked for this due date. Idempotent: an item's serve changes only when it comes
 * due again, so a playlist built from the queue stays answerable while the learner works through it.
 */
export function pickDueServes(now = new Date()): void {
  const nowIso = now.toISOString();
  const due = allReviewItems().filter((item) => item.due_at <= nowIso);
  const open = due.filter((item) => item.serve_at !== item.due_at && (isIdeaItemId(item.exercise_id) ? ideaOfItem(item) : getExercise(item.exercise_id)));
  if (!open.length) return;
  const progress: ProgressMap = new Map(allProgress().map((row) => [row.exercise_id, row]));
  const taken = new Set(due.filter((item) => item.serve_at === item.due_at).map((item) => item.serve_id));
  const pending = new Set(open.map((item) => item.exercise_id));
  for (const item of open) {
    pending.delete(item.exercise_id);
    let served: Exercise;
    try { served = serveFor(item, progress, taken, pending); } catch (error) {
      if (isIdeaItemId(item.exercise_id)) continue; // an idea with nothing servable keeps its old serve
      throw error;
    }
    taken.add(served.id);
    saveReviewItem({ ...item, serve_id: served.id, serve_at: item.due_at });
  }
}

function modeFor(item: Exercise, served: Exercise): ReviewMode {
  if (served.type === 'flashcard') return 'card';
  if (served.type === 'code') return served.id === item.id ? 'recode' : 'alternate';
  return 'check';
}

// ---- Blank-editor starter for re-coding ----

/** Formats whose starter is existing code to change: re-coding starts from that original starter. */
const MODIFY_FORMATS = new Set(['debugging', 'ticket', 'pr-review', 'schema-migration', 'test-writing']);
const PLACEHOLDER = /your code here|TODO|\/\*\s*\.\.\.\s*\*\//i;

/** Groups source lines into top-level statements (brace/paren depth 0), ignoring braces inside strings and comments. */
function topLevelBlocks(source: string): string[] {
  const blocks: string[] = [];
  let current: string[] = [], depth = 0, parens = 0, inBlockComment = false;
  for (const line of source.replace(/\r\n/g, '\n').split('\n')) {
    if (!current.length && !line.trim()) continue;
    current.push(line);
    let code = '';
    for (let i = 0; i < line.length; i++) {
      if (inBlockComment) { if (line.startsWith('*/', i)) { inBlockComment = false; i++; } continue; }
      if (line.startsWith('/*', i)) { inBlockComment = true; i++; continue; }
      if (line.startsWith('//', i)) break;
      const ch = line[i];
      if (ch === '"' || ch === "'" || ch === '`') {
        const close = line.indexOf(ch, i + 1);
        if (close < 0) break;
        i = close;
        continue;
      }
      code += ch;
    }
    for (const ch of code) {
      if (ch === '{') depth++; else if (ch === '}') depth--;
      else if (ch === '(' || ch === '[') parens++; else if (ch === ')' || ch === ']') parens--;
    }
    const trimmed = code.trim();
    if (depth <= 0 && parens <= 0 && !inBlockComment && !/[=,(+\-*/?:&|.]$|=>$/.test(trimmed)) {
      blocks.push(current.join('\n'));
      current = []; depth = 0; parens = 0;
    }
  }
  if (current.length) blocks.push(current.join('\n'));
  return blocks;
}

const declaredName = (block: string) => /^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/.exec(block.trim())?.[1];

/** The header of a function/class block up to and including its body brace (the last `{` ending a header line). */
function headerOf(block: string): string | null {
  const lines = block.split('\n');
  for (let i = 0; i < Math.min(lines.length, 8); i++) if (/\{\s*$/.test(lines[i].replace(/\/\/.*$/, ''))) return lines.slice(0, i + 1).join('\n').replace(/\{\s*$/, '{');
  return null;
}

function blankBlock(block: string, keepTypes: boolean, starterHeaders: Map<string, string>): string | null {
  const text = block.trim();
  const name = declaredName(text);
  const fromStarter = name ? starterHeaders.get(name) : undefined;
  const body = '\n  // your code here\n}';
  if (/^import\b/.test(text) || /^export\s*(\*|\{)/.test(text) || /^export\s+default\s+(?!function|class|async)/.test(text) || /^(module\.)?exports\b/.test(text)) return text;
  if (/^export\s+(?:declare\s+)?(?:type|interface|enum)\b/.test(text)) {
    if (keepTypes) return text;
    if (/^export\s+type\b/.test(text)) return `export type ${name} = unknown; // your code here`;
    return `${headerOf(text) ?? `export interface ${name} {`}\n  // your code here\n}`;
  }
  if (/^export\s+(?:default\s+)?(?:async\s+)?function\b|^(?:async\s+)?function\b/.test(text) || /^export\s+(?:default\s+)?(?:abstract\s+)?class\b/.test(text)) {
    const header = fromStarter ?? headerOf(text);
    return header ? `${header}${body}` : text;
  }
  const arrow = /^(export\s+(?:const|let|var)\s+[A-Za-z_$][\w$]*[^=]*=\s*(?:async\s*)?(?:<[^>]*>\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)(?:\s*:\s*[^=]+?)?\s*=>)/s.exec(text);
  if (arrow) return `${fromStarter && /=>\s*\{?$/.test(fromStarter) ? fromStarter.replace(/\s*\{$/, '') : arrow[1]} {${body};`;
  if (/^export\s+(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=\s*(?:async\s+)?function\b/.test(text)) {
    const header = headerOf(text);
    return header ? `${header}${body};` : text;
  }
  if (/^export\s+(?:const|let|var)\b/.test(text) && name) return `export const ${name} = undefined; // your code here`;
  return null;
}

/**
 * Starter for re-coding an exercise from memory: its imports and exported signatures with empty bodies, built
 * from the reference solution (the original starter's signature line wins, so parameters it hides stay hidden).
 * Exercises that ask the learner to change existing code (debugging, tickets, reviews, test writing, or a starter
 * with real code and no placeholder) restart from their original starter instead. Never includes the solution's
 * bodies; falls back to the original starter when nothing can be derived.
 */
export function recodeStarter(ex: Exercise): string {
  const starter = ex.type === 'code' || ex.type === 'written' ? ex.starter ?? '' : '';
  if (ex.type !== 'code') return starter;
  const starterHasCode = starter.trim() !== '' && !PLACEHOLDER.test(starter) &&
    topLevelBlocks(starter).some((block) => { const header = headerOf(block); return header !== null && block.trim().length > header.length + 2; });
  if ((ex.format && MODIFY_FORMATS.has(ex.format)) || starterHasCode) return starter;
  const starterHeaders = new Map<string, string>();
  for (const block of topLevelBlocks(starter)) {
    const name = declaredName(block);
    const header = /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function|class)\b/.test(block) || /=>\s*\{\s*$/m.test(block.split('\n')[0]) ? headerOf(block) : null;
    if (name && header) starterHeaders.set(name, header);
  }
  const blocks = topLevelBlocks(ex.solution);
  const hasCode = blocks.some((block) => /^\s*export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var)\b/.test(block) && !/^\s*export\s+(?:type|interface)/.test(block));
  const commonJs = !blocks.some((block) => /^\s*export\b/.test(block)) && blocks.some((block) => /^\s*(module\.)?exports\b/.test(block));
  const out = blocks.flatMap((block) => {
    if (commonJs && /^\s*(?:async\s+)?function\b/.test(block)) { const header = starterHeaders.get(declaredName(block) ?? '') ?? headerOf(block); return header ? [`${header}\n  // your code here\n}`] : []; }
    const blank = blankBlock(block, hasCode, starterHeaders);
    return blank === null ? [] : [blank];
  });
  return out.length ? `${out.join('\n\n')}\n` : starter;
}

// ---- Scheduling ----

function stateOf(item: ReviewItemRow): ItemState {
  return { stability: item.stability, difficulty: item.difficulty, reps: item.reps, lapses: item.lapses, step: item.step, longPasses: item.long_passes };
}

function writeOutcome(ex: Exercise, base: Partial<ReviewItemRow> & { created_at: string }, outcome: ReturnType<typeof learn>, now: Date, reason: string, serve: Exercise, rating: Rating): void {
  // FSRS intervals of a week or more are spread by ±1 day; the re-code ladder (day 1, 7, 30) is kept exact.
  const days = outcome.dueInDays >= 7 && !outcome.fixed ? jitter(ex.id, outcome.dueInDays) : outcome.dueInDays;
  saveReviewItem({
    exercise_id: ex.id, serve_id: serve.id, due_at: addDays(now, outcome.retired ? 0 : days), stability: outcome.state.stability, difficulty: outcome.state.difficulty,
    reps: outcome.state.reps, lapses: outcome.state.lapses, step: outcome.state.step, long_passes: outcome.state.longPasses, interval_days: outcome.intervalDays,
    last_review: base.last_review ?? null, last_rating: rating, reason, created_at: base.created_at, retired_at: outcome.retired ? now.toISOString() : null,
  });
}

const REASONS: Record<string, string> = {
  code: 'Re-code it from memory to keep the skill',
  card: 'Flashcard due',
  check: 'A quick check of yesterday’s lesson',
  again: 'Missed at the last try: back for another go',
  surprise: 'You were sure, and it was wrong: a quick second look',
  practice: 'A recent attempt needs more practice',
};

/** Starts (or, on the day of first learning, restarts) an item's schedule from a lesson or practice attempt. */
function learnItem(ex: Exercise, pass: boolean, assisted: boolean, firstTry: boolean, confidence: 'sure' | 'unsure' | undefined, answer: string, now: Date): void {
  const kind = itemKind(ex);
  if (!kind) return;
  const existing = getReviewItem(ex.id);
  const learningToday = existing && existing.reps === 0 && localDay(existing.created_at) === localDay(now);
  const surprised = !pass && confidence === 'sure' && kind !== 'card';
  if (existing && !learningToday) {
    // Practice outside a review: a miss or a helped pass brings the item back by tomorrow (a retired one comes back).
    if (!pass || (assisted && kind !== 'card') || (kind === 'card' && cardRating(answer) === AGAIN)) {
      const due = addDays(now, surprised ? 0.25 : 1);
      saveReviewItem({ ...existing, due_at: existing.retired_at || existing.due_at > due ? due : existing.due_at, retired_at: null, long_passes: 0, reason: surprised ? REASONS.surprise : REASONS.practice });
    }
    return;
  }
  const rating: Rating = kind === 'card' ? cardRating(answer) ?? AGAIN : pass ? ratingFor({ pass, assisted, firstTry, confidence }) : AGAIN;
  const outcome = learn(kind, rating, surprised);
  writeOutcome(ex, { created_at: existing?.created_at ?? now.toISOString() }, outcome, now,
    surprised ? REASONS.surprise : !pass ? REASONS.again : kind === 'code' ? REASONS.code : kind === 'card' ? REASONS.card : REASONS.check,
    learnServe(ex, 0, assisted), rating);
}

/** Moves an item after its due review was answered; returns the rating used. */
function answerItem(item: ReviewItemRow, ex: Exercise, served: Exercise, pass: boolean, assisted: boolean, confidence: 'sure' | 'unsure' | undefined, answer: string, now: Date): Rating {
  const kind = itemKind(ex) ?? 'check-once';
  const rating: Rating = served.type === 'flashcard' ? cardRating(answer) ?? AGAIN : ratingFor({ pass, assisted, firstTry: true, confidence });
  const surprised = !pass && confidence === 'sure' && served.type !== 'flashcard';
  const elapsed = daysBetween(item.last_review ?? item.created_at, now);
  const outcome = review(kind, stateOf(item), rating, elapsed, surprised);
  const nextServe = outcome.retired ? served : learnServe(ex, outcome.state.step, assisted);
  writeOutcome(ex, { ...item, last_review: now.toISOString() }, outcome, now,
    rating === AGAIN ? (surprised ? REASONS.surprise : REASONS.again) : kind === 'code' ? REASONS.code : kind === 'card' ? REASONS.card : REASONS.check, nextServe, rating);
  if (rating !== AGAIN) {
    db.prepare('INSERT INTO review_log (skill_id, exercise_id, cleared_at, rating, mode, age_days) VALUES (?, ?, ?, ?, ?, ?)')
      .run(item.exercise_id, served.id, now.toISOString(), rating, modeFor(ex, served), Math.round(daysBetween(item.created_at, now) * 10) / 10);
  }
  return rating;
}

/**
 * Compatibility entry point (hint and reveal routes): help on an exercise is recorded by the progress row's
 * help_at, which makes the next pass assisted and its rating Again. Nothing else to move here.
 */
export function scheduleReview(_exercise: Exercise, _passed: boolean, _assisted: boolean, _now = new Date(), _onlyUnits?: Set<string>): void {
  /* intentionally empty since wave 15 */
}

export interface SubmissionContext { probe?: boolean; context?: 'review'; confidence?: 'sure' | 'unsure' }

export function completeSubmission(exercise: Exercise, answer: string, result: GradeResult, now = new Date(), options: SubmissionContext = {}): GradeResult {
  const nowIso = now.toISOString();
  const context = options.probe ? 'check' : options.context === 'review' ? 'review' : undefined;
  const before = db.prepare('SELECT status, attempts FROM progress WHERE exercise_id = ?').get(exercise.id) as { status: string; attempts: number } | undefined;
  const priorFails = before && before.status !== 'solved' ? before.attempts : 0;
  // A due item is answered by its served exercise. Re-coding the same exercise (or a redo) only counts from the
  // blank editor (context 'review'): the lesson page pre-fills the learner's last answer.
  // Serves are picked when items come due (RE-05), so the stored serve_id is the one the learner was shown.
  if (context !== 'check') pickDueServes(now);
  // Re-coding a code item itself from a blank editor answers its own item even when its twin was served, and a
  // blank-editor redo answers the exercise's own item (left out of dueReviews while it waits in the redo queue). A
  // quick check is only answered by the exercise it was served: one answer, one item (RE-05).
  const ownItem = context === 'review' && (exercise.type === 'code' || redoQueue(now).some((entry) => entry.exerciseId === exercise.id));
  // k2: an idea item served as code (a blank-editor item) only counts from the blank editor, like a re-code.
  const answered = context === 'check' ? [] : allReviewItems().filter((item) => item.due_at <= nowIso && (
    (item.serve_id === exercise.id && (item.serve_id !== item.exercise_id || context === 'review' || exercise.type === 'flashcard') &&
      (!isIdeaItemId(item.exercise_id) || exercise.type !== 'code' || context === 'review')) ||
    (item.exercise_id === exercise.id && ownItem)));
  const saved = saveSubmission(exercise.id, answer, result, effortXp(exercise, priorFails), { context: context ?? (answered.length ? 'review' : undefined), confidence: options.confidence });
  const latest = db.prepare('SELECT assisted FROM submissions WHERE id = ?').get(saved.submissionId!) as { assisted: number };
  const helped = Boolean(latest.assisted) && !saved.selfAssessed;
  if (!saved.pass && options.confidence === 'sure' && !saved.selfAssessed) saved.confidentMiss = true;

  const answeredIdeas = new Set<string>();
  if (answered.length) {
    let cleared = false;
    for (const item of answered) {
      let rating: Rating;
      if (isIdeaItemId(item.exercise_id)) {
        // k2: a due idea item answered by the exercise it served.
        const idea = ideaOfItem(item);
        if (idea) answeredIdeas.add(idea.id);
        rating = answerIdeaItem(item, exercise, { pass: saved.pass, assisted: helped, confidence: options.confidence, answer }, now);
      } else {
        const source = getExercise(item.exercise_id);
        if (!source) continue;
        rating = answerItem(item, source, exercise, saved.pass, helped, options.confidence, answer, now);
      }
      if (rating !== AGAIN) cleared = true;
      saved.reviewRating = rating;
      saved.nextReviewAt = getReviewItem(item.exercise_id)?.retired_at ? undefined : getReviewItem(item.exercise_id)?.due_at;
    }
    if (cleared) {
      saved.reviewCleared = true;
      // Review XP is for verified recall: not for flashcards or self-rated written self-checks.
      if (!isSelfRated(exercise)) {
        db.prepare('INSERT INTO xp_events (ts, exercise_id, xp) VALUES (?, ?, ?)').run(nowIso, exercise.id, REVIEW_XP);
        saved.xpAwarded += REVIEW_XP;
        saved.reviewXp = REVIEW_XP;
      }
    }
  } else if (context !== 'check') {
    const firstTry = (db.prepare('SELECT first_try FROM progress WHERE exercise_id = ?').get(exercise.id) as { first_try: number | null } | undefined)?.first_try === 1;
    learnItem(exercise, saved.pass, helped, firstTry, options.confidence, answer, now);
  }
  if (context !== 'check') {
    // k2: a pass of an exercise mapped to key ideas credits them (a confident miss is Again for them); the pass that
    // completes an owner lesson's core creates its ideas' items (first due tomorrow).
    creditFromSubmission(exercise, { pass: saved.pass, assisted: helped, confidence: options.confidence, selfAssessed: Boolean(saved.selfAssessed) }, now, answeredIdeas);
    const lessonKey = build().placement.get(exercise.id)?.lessonKey;
    if (saved.pass && exercise.tier === 'core' && lessonKey) ensureIdeaItems(now, lessonKey);
  }
  if (saved.pass) db.prepare('UPDATE remediation SET done_at = ? WHERE exercise_id = ? AND done_at IS NULL').run(nowIso, exercise.id);
  // Probes are marked so a failed one (material not studied yet) is not counted as a weakness.
  if (context === 'check' && saved.submissionId) db.prepare("UPDATE submissions SET context = 'check' WHERE id = ?").run(saved.submissionId);
  if (saved.pass && exercise.tier === 'core') {
    const place = build().placement.get(exercise.id);
    const summary = place ? lessonMastery(place.lessonKey) : null;
    if (summary?.complete) saved.lessonSummary = summary;
  }
  if (saved.submissionId) db.prepare('UPDATE submissions SET result_json = ? WHERE id = ?').run(JSON.stringify(saved), saved.submissionId);
  return saved;
}

/** "Surprised? Here is why": the explanation after a confident miss. Reading it counts as help for the next pass. */
export function explainMiss(exerciseId: string, now = new Date()): { explanation: string } | null {
  const ex = getExercise(exerciseId);
  if (!ex) return null;
  const confidentMiss = db.prepare("SELECT 1 FROM submissions WHERE exercise_id = ? AND pass = 0 AND confidence = 'sure' ORDER BY id DESC LIMIT 1").get(exerciseId);
  if (!confidentMiss) return null;
  recordHelp(exerciseId, now);
  return { explanation: ex.explanation };
}

/** The first line of the reference solution that the starter does not already show (imports, comments and blank lines skipped). */
function solutionFirstLine(ex: Exercise): string | null {
  if (ex.type !== 'code') return null;
  const given = new Set((ex.starter ?? '').split('\n').map((line) => line.trim()).filter(Boolean));
  const line = ex.solution.replace(/\r\n/g, '\n').split('\n').find((text) => {
    const trimmed = text.trim();
    return trimmed && !/^(import\b|\/\/|\/\*|\*)/.test(trimmed) && !given.has(trimmed) && !/^[{}()[\];,]+$/.test(trimmed);
  });
  return line ?? null;
}

/** Hint ladder, last rungs before a full reveal. Reports what exists; records nothing. */
export function helpOptions(exerciseId: string): { firstLine: boolean; parsons: { url: string; title: string } | null } | null {
  const ex = getExercise(exerciseId);
  const place = build().placement.get(exerciseId);
  if (!ex || !place) return null;
  const lesson = place.lesson;
  const parsons = lesson.exercises.find((other) => other.type === 'parsons' && other.reviewOf === ex.id) ??
    (ex.type === 'code' ? lesson.exercises.find((other) => other.type === 'parsons') : undefined);
  return {
    firstLine: solutionFirstLine(ex) !== null,
    parsons: parsons ? { url: `${lesson.url}?exercise=${encodeURIComponent(parsons.id)}`, title: listTitle(parsons, lesson.lessonTitle, false) } : null,
  };
}

/** "Show the first line": returns it and records help (the next pass is assisted, like after a hint). */
export function firstLineOf(exerciseId: string, now = new Date()): string | null {
  const ex = getExercise(exerciseId);
  const line = ex ? solutionFirstLine(ex) : null;
  if (line === null) return null;
  recordHelp(exerciseId, now);
  return line;
}

/**
 * Removes item schedules for lessons the learner never studied (older scheduling allowed this) and re-targets
 * served exercises that are gone or sit in an unstudied lesson. Idempotent; runs at server start.
 */
export function cleanupReviews(now = new Date()): { removed: number; retargeted: number } {
  // k2 first: merged idea ids move to their survivor, mapped check rows fold into idea items, missing items are made.
  const ideas = cleanupIdeaItems(now);
  if (ideas.aliases || ideas.folded || ideas.created) console.log(`[reviews] key ideas: ${ideas.aliases} merged id(s) moved, ${ideas.folded} check row(s) folded, ${ideas.created} idea item(s) created`);
  const { placement } = build();
  const studied = studiedLessons();
  const progress = new Map(allProgress().map((row) => [row.exercise_id, row]));
  let removed = 0, retargeted = 0;
  for (const item of allReviewItems()) {
    const source = getExercise(item.exercise_id);
    const lesson = placement.get(item.exercise_id)?.lessonKey;
    if (!source || !lesson) continue;
    if (!studied.has(lesson)) { removeReviewItem(item.exercise_id); removed++; continue; }
    const servedLesson = placement.get(item.serve_id)?.lessonKey;
    if (!servedLesson || (servedLesson !== lesson && !studied.has(servedLesson))) {
      saveReviewItem({ ...item, serve_id: learnServe(source, item.step, false, progress).id, serve_at: null });
      retargeted++;
    }
  }
  return { removed, retargeted };
}

export function deferReview(skillId: string, now = new Date()): boolean {
  const item = getReviewItem(skillId);
  if (!item || item.retired_at) return false;
  saveReviewItem({ ...item, due_at: addDays(now, 1) });
  return true;
}

// ---- Queues ----

/** k2: an idea item as a review item: the served exercise, the idea's first owner lesson as its place. */
function ideaReviewItem(item: ReviewItemRow): ReviewItem | null {
  const idea = ideaOfItem(item);
  const served = getExercise(item.serve_id);
  const servedPlace = served ? build().placement.get(served.id) : undefined;
  if (!idea || !served || !servedPlace) return null;
  const owner = ownerOf(idea);
  const mode = ideaModeOf(served);
  return {
    skillId: item.exercise_id, skillTitle: idea.idea, dueAt: item.due_at, reason: item.reason || 'Key idea: retrieve it from memory',
    exerciseId: served.id, title: listTitle(served, servedPlace.lesson.lessonTitle, false),
    url: `${servedPlace.lesson.url}?exercise=${encodeURIComponent(served.id)}${mode === 'recode' ? '' : '&review=1'}`, sourceExerciseId: item.exercise_id,
    mode, itemId: item.exercise_id, intervalDays: item.interval_days, exerciseType: served.type,
    courseId: owner.courseId, moduleId: owner.moduleId, lessonId: owner.lessonId, courseTitle: owner.courseTitle, lessonTitle: owner.lessonTitle,
    ideaId: idea.id,
    ...(mode === 'recode' ? { starter: recodeStarter(served) } : {}),
    ...(served.type === 'written' ? { selfCheck: { prompt: served.prompt, modelAnswer: served.solution, idea: idea.idea } } : {}),
  };
}

function toReviewItem(item: ReviewItemRow): ReviewItem | null {
  if (isIdeaItemId(item.exercise_id)) return ideaReviewItem(item);
  const source = getExercise(item.exercise_id);
  const served = getExercise(item.serve_id) ?? source;
  const place = build().placement.get(item.exercise_id);
  const servedPlace = served ? build().placement.get(served.id) : undefined;
  if (!source || !served || !place || !servedPlace) return null;
  const mode = modeFor(source, served);
  const lesson = place.lesson;
  return {
    skillId: item.exercise_id, skillTitle: `${lesson.courseTitle}: ${lesson.lessonTitle}`, dueAt: item.due_at, reason: item.reason || REASONS.check,
    exerciseId: served.id, title: listTitle(served, servedPlace.lesson.lessonTitle, false),
    // `review=1` makes the lesson page answer it as a review (RE-13), even when the served exercise is already solved.
    url: `${servedPlace.lesson.url}?exercise=${encodeURIComponent(served.id)}${mode === 'check' ? '&review=1' : ''}`, sourceExerciseId: item.exercise_id,
    mode, itemId: item.exercise_id, intervalDays: item.interval_days, exerciseType: served.type,
    courseId: lesson.courseId, moduleId: lesson.moduleId, lessonId: lesson.lessonId, courseTitle: lesson.courseTitle, lessonTitle: lesson.lessonTitle,
    ...(mode === 'recode' || mode === 'alternate' ? { starter: recodeStarter(served) } : {}),
  };
}

/** Due review items (not flashcards), most overdue first. Items that are in the redo queue are answered there. */
export function dueReviews(now = new Date()): ReviewItem[] {
  const nowIso = now.toISOString();
  // k2: ideas of lessons completed or tested out since the last look get their items (due from tomorrow on).
  ensureIdeaItems(now);
  pickDueServes(now);
  const redo = new Set(redoQueue(now).map((item) => item.exerciseId));
  // Idea items keep their self-check cards (mode 'card') here; they are ordered among themselves by overdue ratio ×
  // priority weight (ideas.ts orderDue), everything else stays most overdue first.
  return orderDue(allReviewItems().filter((item) => item.due_at <= nowIso && !redo.has(item.exercise_id)), now)
    .flatMap((item) => toReviewItem(item) ?? []).filter((item) => item.mode !== 'card' || Boolean(item.ideaId));
}

/**
 * The flashcard deck: cards of completed lessons, plus the practice-lab Recall Decks of courses whose core lessons
 * are all complete (or tested out). Curriculum order.
 */
function deck(progress: Map<string, ProgressRow>, known: Set<string>): Exercise[] {
  const mastery = lessonMasteryAll(progress, known);
  const courseDone = new Map<string, boolean>();
  for (const info of build().lessons.values()) {
    const state = mastery.get(info.key);
    if (state) courseDone.set(info.courseId, (courseDone.get(info.courseId) ?? true) && state.complete);
  }
  const cards: Exercise[] = [];
  for (const info of [...build().lessons.values()].sort((a, b) => a.order - b.order)) {
    if (info.course.archived && !info.exercises.some((ex) => progress.has(ex.id))) continue;
    const open = info.drill ? courseDone.get(info.courseId) === true : mastery.get(info.key)?.complete === true;
    if (open) for (const ex of info.exercises) if (ex.type === 'flashcard') cards.push(ex);
  }
  return cards;
}

/**
 * Flashcards due now: rated cards whose interval is up (most overdue first), then up to NEW_CARDS_PER_DAY cards
 * from the deck that were never rated (minus the new cards already rated today).
 */
export function cardsDue(now = new Date()): ReviewItem[] {
  const nowIso = now.toISOString();
  const items = allReviewItems(true);
  const byId = new Map(items.map((item) => [item.exercise_id, item]));
  // Idea self-checks (mode 'card' with an ideaId) are listed by dueReviews, not here.
  const due = items.filter((item) => !item.retired_at && item.due_at <= nowIso && !isIdeaItemId(item.exercise_id)).flatMap((item) => toReviewItem(item) ?? []).filter((item) => item.mode === 'card');
  const today = localDay(now);
  const newToday = items.filter((item) => getExercise(item.exercise_id)?.type === 'flashcard' && localDay(item.created_at) === today).length;
  const progress = new Map(allProgress().map((row) => [row.exercise_id, row]));
  const fresh = deck(progress, knownLessons()).filter((card) => !byId.has(card.id)).slice(0, Math.max(0, NEW_CARDS_PER_DAY - newToday));
  const { placement } = build();
  return [...due, ...fresh.map((card): ReviewItem => {
    const lesson = placement.get(card.id)!.lesson;
    return {
      skillId: card.id, skillTitle: `${lesson.courseTitle}: ${lesson.lessonTitle}`, dueAt: nowIso, reason: 'New card in your deck', exerciseId: card.id,
      title: listTitle(card, lesson.lessonTitle, false), url: `${lesson.url}?exercise=${encodeURIComponent(card.id)}`, sourceExerciseId: card.id,
      mode: 'card', itemId: card.id, intervalDays: 0, exerciseType: card.type,
      courseId: lesson.courseId, moduleId: lesson.moduleId, lessonId: lesson.lessonId, courseTitle: lesson.courseTitle, lessonTitle: lesson.lessonTitle,
    };
  })];
}

/** Reviews and cards falling due on each of the next `days` local days (day 0 = today, including overdue). */
export function reviewForecast(days = 14, now = new Date()): ReviewForecastDay[] {
  const out: ReviewForecastDay[] = [];
  const index = new Map<string, number>();
  for (let i = 0; i < days; i++) {
    const date = localDay(new Date(now.getTime() + i * DAY_MS));
    index.set(date, i);
    out.push({ date, reviews: 0, cards: 0 });
  }
  if (!out.length) return out;
  const today = out[0].date;
  for (const item of allReviewItems()) {
    // k2: idea items count as reviews.
    const ex = isIdeaItemId(item.exercise_id) ? (ideaOfItem(item) ? getExercise(item.serve_id) : undefined) : getExercise(item.exercise_id);
    if (!ex || !build().placement.has(ex.id)) continue;
    const day = localDay(item.due_at);
    const slot = day <= today ? 0 : index.get(day);
    if (slot === undefined) continue;
    if (ex.type === 'flashcard') out[slot].cards++; else out[slot].reviews++;
  }
  return out;
}

/**
 * Blank-editor redo queue (E-09) and error-pattern remediation, oldest first. A core item passed only with help
 * (hint, reveal, copied solution) waits until the next local day; a redo without help earns the unassisted pass
 * that the mastery gate needs. Remediation items are queued by miss tags (see tagMissReason).
 */
export function redoQueue(now = new Date()): RedoItem[] {
  const today = localDay(now);
  const { placement } = build();
  const rows = db.prepare(`SELECT p.exercise_id AS id, MAX(s.submitted_at) AS last FROM progress p JOIN submissions s ON s.exercise_id = p.exercise_id
    WHERE p.status = 'solved' AND p.mastery = 'assisted' GROUP BY p.exercise_id`).all() as { id: string; last: string }[];
  const out: RedoItem[] = [];
  const item = (ex: Exercise, kind: RedoItem['kind'], reason: string, since: string, blank: boolean): RedoItem | null => {
    const lesson = placement.get(ex.id)?.lesson;
    if (!lesson || lesson.course.archived) return null;
    return {
      kind, exerciseId: ex.id, title: listTitle(ex, lesson.lessonTitle, kind === 'redo'), url: `${lesson.url}?exercise=${encodeURIComponent(ex.id)}`, reason,
      courseId: lesson.courseId, moduleId: lesson.moduleId, lessonId: lesson.lessonId, courseTitle: lesson.courseTitle, lessonTitle: lesson.lessonTitle,
      exerciseType: ex.type, blank, ...(blank ? { starter: recodeStarter(ex) } : {}), since,
    };
  };
  for (const row of rows) {
    const ex = getExercise(row.id);
    if (!ex || ex.tier !== 'core' || isSelfRated(ex) || localDay(row.last) >= today) continue;
    const entry = item(ex, 'redo', 'Solved with help: redo it from a blank editor to master the lesson', row.last, true);
    if (entry) out.push(entry);
  }
  for (const row of db.prepare('SELECT exercise_id, reason, queued_at FROM remediation WHERE done_at IS NULL ORDER BY queued_at').all() as { exercise_id: string; reason: string; queued_at: string }[]) {
    const ex = getExercise(row.exercise_id);
    if (!ex || localDay(row.queued_at) >= today || out.some((entry) => entry.exerciseId === ex.id)) continue;
    const entry = item(ex, 'remediation', row.reason, row.queued_at, false);
    if (entry) out.push(entry);
  }
  return out.sort((a, b) => a.since.localeCompare(b.since));
}

// ---- Miss reasons and remediation ----

const MISS_REASON_TEXT: Record<MissReason, string> = {
  concept: 'You tagged a miss here as a concept gap: revisit the idea itself',
  misread: 'You tagged a misread prompt: restate the requirements before coding',
  syntax: 'You tagged a syntax slip: practice writing it cleanly',
  careless: 'You tagged a careless slip: check edge cases before submitting',
};
export const MISS_REASONS = Object.keys(MISS_REASON_TEXT) as MissReason[];

function queueRemediation(ex: Exercise | undefined, lessonKey: string, reason: string, now: Date): boolean {
  if (!ex) return false;
  return Number(db.prepare('INSERT OR IGNORE INTO remediation (exercise_id, lesson_key, reason, queued_at) VALUES (?, ?, ?, ?)').run(ex.id, lessonKey, reason, now.toISOString()).changes) > 0;
}

/**
 * Error-pattern remediation: two misses tagged "concept" in one lesson queue that lesson's worked example (steps)
 * plus one more code exercise for the next day; a "syntax" tag queues a Parsons version of the lesson's code
 * when one exists. Optional practice and unsolved items are preferred; unsolved core items are never used.
 */
function remediate(exerciseId: string, reason: MissReason, now: Date): void {
  const place = build().placement.get(exerciseId);
  if (!place) return;
  const lesson = place.lesson;
  const progress = new Map(allProgress().map((row) => [row.exercise_id, row]));
  // Optional, unsolved, and not a review twin (those are kept for the spaced reviews).
  const open = (ex: Exercise) => ex.id !== exerciseId && !solvedRow(progress.get(ex.id)) && ex.tier !== 'core' && !ex.reviewOf;
  if (reason === 'concept') {
    const ids = lesson.exercises.map((ex) => ex.id);
    const tagged = (db.prepare(`SELECT COUNT(*) AS n FROM submissions WHERE miss_reason = 'concept' AND exercise_id IN (${ids.map(() => '?').join(',')})`).get(...ids) as { n: number }).n;
    if (tagged < 2) return;
    const steps = lesson.exercises.find((ex) => ex.type === 'steps' && ex.id !== exerciseId && !solvedRow(progress.get(ex.id))) ?? lesson.exercises.find((ex) => ex.type === 'steps' && ex.id !== exerciseId);
    const code = lesson.exercises.find((ex) => ex.type === 'code' && open(ex));
    queueRemediation(steps, lesson.key, 'Two concept gaps in this lesson: walk through its worked example again', now);
    queueRemediation(code, lesson.key, 'Two concept gaps in this lesson: one more exercise on the idea', now);
  } else if (reason === 'syntax') {
    const parsons = lesson.exercises.find((ex) => ex.type === 'parsons' && ex.reviewOf === exerciseId) ??
      lesson.exercises.find((ex) => ex.type === 'parsons' && open(ex)) ?? lesson.exercises.find((ex) => ex.type === 'parsons' && ex.id !== exerciseId);
    queueRemediation(parsons, lesson.key, 'You tagged a syntax slip: put the lines of a solution in order', now);
  }
}

/** Learner's own diagnosis of a failed submission; it sharpens review reasons, the weak-skill ranking and remediation. */
export function tagMissReason(submissionId: number, reason: MissReason, now = new Date()): { ok: true } | { error: string; status: number } {
  const row = db.prepare('SELECT exercise_id, pass FROM submissions WHERE id = ?').get(submissionId) as { exercise_id: string; pass: number } | undefined;
  if (!row) return { error: 'submission not found', status: 404 };
  if (row.pass) return { error: 'Only failed submissions can be tagged.', status: 400 };
  db.prepare('UPDATE submissions SET miss_reason = ? WHERE id = ?').run(reason, submissionId);
  const item = getReviewItem(row.exercise_id);
  if (item && !item.retired_at) saveReviewItem({ ...item, reason: MISS_REASON_TEXT[reason] });
  remediate(row.exercise_id, reason, now);
  return { ok: true };
}

// ---- Weak skills ----

/** A miss that was followed by an independent pass of the same exercise counts this much. */
const RESOLVED_MISS_WEIGHT = 0.5;
/** No skill ranks as weak until the learner's history is at least this old: a first session's corrected misses are learning, not weakness. */
const WEAK_MIN_HISTORY_MS = 24 * 60 * 60 * 1000;
/** A weak skill needs this many distinct exercises attempted, and misses on at least WEAK_MIN_MISSED of them. */
const WEAK_MIN_EXERCISES = 3;
const WEAK_MIN_MISSED = 2;

/**
 * Skills ranked by the share of attempts that were misses (failed, or passed only with help).
 * - Each attempt counts at most once, so a score never exceeds 1; concept-gap tags rank ties.
 * - Misses on an exercise that was later passed independently count half (they decay, not vanish).
 * - Skills whose misses come from exactly the same exercises (a module and the concept tagged on
 *   those exercises) are the same weakness: only one is listed, preferring the concept.
 * - Self-rated formats: a pass is the learner's own judgment, so only an explicit "not yet" counts as a miss.
 */
export function weakSkills(limit = 5, now = new Date()): WeakSkill[] {
  const rows = db.prepare("SELECT exercise_id, pass, assisted, miss_reason, submitted_at FROM submissions WHERE context IS NULL OR pass = 1 ORDER BY id").all() as { exercise_id: string; pass: number; assisted: number; miss_reason: string | null; submitted_at: string }[];
  if (!rows.length) return [];
  if (now.getTime() - new Date(rows[0].submitted_at).getTime() < WEAK_MIN_HISTORY_MS) return [];
  const byExercise = new Map<string, typeof rows>();
  for (const row of rows) {
    if (!byExercise.has(row.exercise_id)) byExercise.set(row.exercise_id, []);
    byExercise.get(row.exercise_id)!.push(row);
  }
  // k2: weakest key ideas first (verified ideas by first-try misses, then lowest retrievability) for courses with an
  // ideas file; their skills leave the old ranking, which stays the fallback for every other course.
  const keyIdeas = weakIdeas(limit, now);
  const withIdeas = ideaCourses();
  const courseOfEx = (id: string) => build().placement.get(id)?.lesson.courseId ?? '';
  const ranked: (WeakSkill & { missedIn: string })[] = [];
  for (const skill of skillCatalog().values()) {
    if (skill.kind === 'lesson') continue;
    if (withIdeas.size && skill.exercises.length && skill.exercises.every((ex) => withIdeas.has(courseOfEx(ex.id)))) continue;
    let attempts = 0, failed = 0, assisted = 0, conceptGaps = 0, weight = 0, tried = 0;
    const missed: string[] = [];
    for (const ex of skill.exercises) {
      const history = byExercise.get(ex.id) ?? [];
      const selfRated = SELF_RATED.has(ex.type);
      const isMiss = (row: (typeof rows)[number]) => !row.pass || (!selfRated && Boolean(row.assisted));
      let lastIndependent = -1;
      history.forEach((row, i) => { if (!isMiss(row)) lastIndependent = i; });
      history.forEach((row, i) => {
        attempts++;
        if (!row.pass) failed++;
        else if (row.assisted && !selfRated) assisted++;
        if (row.miss_reason === 'concept') conceptGaps++;
        if (isMiss(row)) weight += i < lastIndependent ? RESOLVED_MISS_WEIGHT : 1;
      });
      if (history.length) tried++;
      if (history.some(isMiss)) missed.push(ex.id);
    }
    // One exercise missed a few times is a hard exercise, not a weak skill (RE-14): a skill ranks only after misses
    // on at least two different exercises, out of at least three different exercises attempted.
    if (tried < WEAK_MIN_EXERCISES || missed.length < WEAK_MIN_MISSED || weight <= 0) continue;
    const score = Math.min(1, weight / attempts);
    ranked.push({ id: skill.id, title: skill.title, kind: skill.kind as WeakSkill['kind'], attempts, failed, assisted, conceptGaps, score: Math.round(score * 100) / 100, missedIn: missed.sort().join('\n') });
  }
  const order = (a: WeakSkill, b: WeakSkill) => b.score - a.score || b.conceptGaps - a.conceptGaps || b.attempts - a.attempts || a.id.localeCompare(b.id);
  ranked.sort(order);
  const kept: typeof ranked = [];
  for (const skill of ranked) {
    const twin = kept.findIndex((other) => other.missedIn === skill.missedIn);
    if (twin < 0) kept.push(skill);
    else if (skill.kind === 'concept' && kept[twin].kind === 'module') kept[twin] = skill;
  }
  return [...keyIdeas, ...kept.sort(order).map(({ missedIn: _missedIn, ...skill }) => skill)].slice(0, limit);
}

// ---- Overview ----

export function learningOverview(now = new Date()): LearningOverview {
  const progress = new Map(allProgress().map((row) => [row.exercise_id, row]));
  const known = knownLessons();
  const evidence = allProjectEvidence();
  const mastery = lessonMasteryAll(progress, known);
  const moduleLessons = new Map<string, LessonMastery[]>();
  for (const info of build().lessons.values()) {
    const state = mastery.get(info.key);
    if (!state) continue;
    const id = `${info.courseId}/${info.moduleId}`;
    moduleLessons.set(id, [...(moduleLessons.get(id) ?? []), state]);
  }
  const skills: SkillSummary[] = [...skillCatalog().values()].filter((skill) => skill.kind !== 'lesson').map((skill) => {
    const lessons = moduleLessons.get(skill.id) ?? [];
    return {
      id: skill.id, title: skill.title, kind: skill.kind as 'module' | 'concept', total: skill.exercises.length,
      assisted: skill.exercises.filter((ex) => progress.get(ex.id)?.mastery === 'assisted').length,
      independent: skill.exercises.filter((ex) => progress.get(ex.id)?.mastery === 'independent').length,
      legacy: skill.exercises.filter((ex) => progress.get(ex.id)?.mastery === 'legacy').length,
      projectEvidence: evidence.filter((item) => item.skillId === skill.id),
      ...(skill.kind === 'module' ? { lessons: lessons.length, lessonsComplete: lessons.filter((l) => l.complete).length, lessonsMastered: lessons.filter((l) => l.mastered).length } : {}),
    };
  });
  const nowIso = now.toISOString();
  const redo = redoQueue(now);
  // Due now, counted exactly as path.ts dueQueue(now) counts them (RE-09): due reviews (most overdue first), then
  // rated flashcards that are due (new deck cards are `newCards`), one entry per served exercise.
  const isNewCard = (card: ReviewItem) => card.intervalDays === 0 && card.reason === 'New card in your deck';
  const newCardList = cardsDue(now);
  const seen = new Set<string>();
  const reviews = [...dueReviews(now), ...newCardList.filter((card) => !isNewCard(card))].filter((item) => !seen.has(item.exerciseId) && Boolean(seen.add(item.exerciseId)));
  const upcomingReviews = allReviewItems().filter((row) => row.due_at > nowIso).flatMap((row) => toReviewItem(row) ?? []);
  const resume = getResume();
  return {
    resume: resume ? lessonLocation(resume.courseId, resume.moduleId, resume.lessonId, resume.exerciseId) : null,
    bookmarks: allBookmarks().flatMap((bookmark) => {
      const location = lessonLocation(bookmark.courseId, bookmark.moduleId, bookmark.lessonId);
      return location ? [location] : [];
    }), skills, reviews, upcomingReviews, weakSkills: weakSkills(5, now),
    redo, newCards: newCardList.filter(isNewCard).length, forecast: reviewForecast(14, now),
  };
}

export function gradeWritten(exercise: Extract<Exercise, { type: 'written' }>, answer: string, criteria: string[]): GradeResult {
  // Template headings the learner left in place do not count toward the minimum.
  const own = ownWrittenChars(answer, exercise.starter ?? '');
  const min = writtenMinChars(exercise.solution, exercise.starter ?? '');
  const substantial = own >= min;
  // Mid-bar (and unlabelled) items are required; "Senior bar:" items are optional and reported in one summary row.
  const required = exercise.rubric.filter((criterion) => !isSeniorCriterion(criterion.label));
  const senior = exercise.rubric.filter((criterion) => isSeniorCriterion(criterion.label));
  const seniorMet = senior.filter((criterion) => criteria.includes(criterion.id));
  const results = [
    { name: 'Written response', pass: substantial, message: substantial ? undefined : `Write at least ${min} characters of your own reasoning (template text does not count; ${own} so far).` },
    ...required.map((criterion) => ({ name: criterion.label, pass: criteria.includes(criterion.id), message: criteria.includes(criterion.id) ? undefined : 'Review your response against this criterion before marking it complete.' })),
  ];
  const pass = results.every((result) => result.pass);
  if (senior.length) results.push({
    name: `Senior bar (optional): ${seniorMet.length} of ${senior.length} covered`, pass: true,
    message: seniorMet.length < senior.length ? 'Not needed to pass at the mid level. Compare your answer with the example response to see what the senior items add.' : undefined,
  });
  return {
    pass, results, xpAwarded: 0, selfAssessed: true,
    ...(pass ? { explanation: exercise.explanation, solution: exercise.solution } : {}),
  };
}
