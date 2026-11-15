// Probe selection for the skill check (placement / test-out) and the pre-test before reading, plus the
// server-side record of which probes were actually issued (so a grade request cannot claim a probe context).
import { isRetired } from './completion.ts';
import type { Exercise } from '../shared/types.ts';

/**
 * Test-out evidence formats, best first. Only generative formats count: predicting output and typing blanks
 * are retrieval; code is strong evidence but slow. Click formats (quiz, spot, match, parsons) can be passed by
 * elimination or answer-length tells (reviewer B: 235 of 825 lessons could be tested out by "pick the longest
 * option"), so they are never test-out probes. A lesson with only click formats cannot be tested out.
 */
const PROBE_RANK: Partial<Record<Exercise['type'], number>> = { output: 6, fill: 5, code: 4 };
/** Click-only formats: a guess can pass them. Used in the pre-test (no credit at stake) but never for test-out. */
export const CLOSED_PROBE_TYPES: ReadonlySet<Exercise['type']> = new Set(['spot', 'parsons', 'match', 'quiz']);

/** Every test-out probe candidate of a lesson (generative, difficulty 1–2, not retired), best format first, then authored order. */
export function probeCandidates(exercises: Exercise[]): Exercise[] {
  return exercises
    .map((exercise, index) => ({ exercise, index, rank: PROBE_RANK[exercise.type] }))
    .filter((entry) => entry.rank !== undefined && entry.exercise.difficulty <= 2 && !isRetired(entry.exercise.id))
    .sort((a, b) => b.rank! - a.rank! || a.index - b.index)
    .map((entry) => entry.exercise);
}

/**
 * True when a lesson has graded exercises a skill check could ask about, but only in click formats, so it can
 * never be tested out (the skill check says so instead of offering a guessable probe).
 */
export function closedOnlyLesson(exercises: Exercise[]): boolean {
  const active = exercises.filter((exercise) => !isRetired(exercise.id) && exercise.difficulty <= 2);
  return probeCandidates(exercises).length === 0 && active.some((exercise) => CLOSED_PROBE_TYPES.has(exercise.type));
}

/**
 * Up to `count` probes for one lesson, all generative (see probeCandidates). Within the best available format
 * tier the pick is random, so a retake sees different questions.
 */
export function pickProbes(exercises: Exercise[], count: number, random: () => number = Math.random): Exercise[] {
  const picked: Exercise[] = [];
  const rest = probeCandidates(exercises);
  while (picked.length < count && rest.length) {
    // Prefer the highest rank still left; break ties randomly.
    const top = PROBE_RANK[rest[0].type];
    const tier = rest.filter((exercise) => PROBE_RANK[exercise.type] === top);
    const choice = tier[Math.floor(random() * tier.length)];
    picked.push(choice);
    rest.splice(rest.indexOf(choice), 1);
  }
  return picked;
}

/**
 * Pre-test tiers (finding A7): predicting output and typing blanks first, then a warm-up (difficulty 1) code
 * task, then click formats. A missed click probe counts toward the retry limit of a later lesson pass.
 */
const PRETEST_TIER = (exercise: Exercise): number | undefined => {
  if (exercise.type === 'output' || exercise.type === 'fill') return 0;
  if (exercise.type === 'code') return exercise.difficulty === 1 ? 1 : undefined;
  return CLOSED_PROBE_TYPES.has(exercise.type) ? (exercise.type === 'quiz' ? 3 : 2) : undefined;
};

/** Pre-test before reading: two quick probes, chosen deterministically so a reload shows the same ones. */
export function pretestProbes(exercises: Exercise[]): Exercise[] {
  return exercises
    .map((exercise, index) => ({ exercise, index, tier: PRETEST_TIER(exercise) }))
    .filter((entry) => entry.tier !== undefined && entry.exercise.difficulty <= 2 && !isRetired(entry.exercise.id))
    .sort((a, b) => a.tier! - b.tier! || a.exercise.difficulty - b.exercise.difficulty || a.index - b.index)
    .slice(0, 2)
    .map((entry) => entry.exercise);
}

// ---- Issued skill-check probes (B-2: the grade context is server-authoritative) ----

/** How long an issued skill-check probe stays answerable in context 'check'. */
export const ISSUED_PROBE_TTL_MS = 6 * 3600 * 1000;
const MAX_ISSUED = 2000;
/** exercise id -> expiry (ms). In memory: a server restart turns a half-finished check into ordinary practice. */
const issued = new Map<string, number>();

/** Records the probes of a skill check / placement set the server just served. */
export function issueCheckProbes(exerciseIds: string[], now = Date.now()): void {
  for (const [id, expires] of issued) if (expires <= now) issued.delete(id);
  for (const id of exerciseIds) {
    issued.delete(id);
    issued.set(id, now + ISSUED_PROBE_TTL_MS);
  }
  // Oldest first (Map insertion order); a runaway client cannot grow the map without bound.
  while (issued.size > MAX_ISSUED) issued.delete(issued.keys().next().value!);
}

/**
 * True when `exerciseId` belongs to an unexpired, issued skill-check set. A probe is one try: `consume`
 * (a grade request) uses it up, so a second submission is ordinary lesson work.
 */
export function isIssuedCheckProbe(exerciseId: string, consume: boolean, now = Date.now()): boolean {
  const expires = issued.get(exerciseId);
  if (expires === undefined) return false;
  if (expires <= now) { issued.delete(exerciseId); return false; }
  if (consume) issued.delete(exerciseId);
  return true;
}

/** Test helper: forget every issued probe. */
export function clearIssuedProbes(): void {
  issued.clear();
}

// ---- Grade-context resolvers ----

/**
 * A resolver says whether a submission for `exerciseId` really runs in its context. `consume` is true for a
 * grade request (one try per probe) and false for hints and reveals, which only ask.
 */
/** What else the request said, for resolvers that check more than the exercise (wave 17: the lesson a recall item was served in). */
export interface GradeContextClaim { lessonKey?: unknown }
export type GradeContextResolver = (exerciseId: string, consume: boolean, claim: GradeContextClaim) => boolean;
const resolvers = new Map<string, GradeContextResolver>();

/**
 * Registers a server-authoritative grade context ('pretest', 'check', 'checkpoint', and wave 17's 'recall' / 'recap').
 * A context nobody registered is never honoured.
 */
export function registerGradeContext(name: string, resolver: GradeContextResolver): void {
  resolvers.set(name, resolver);
}

/**
 * The context a grade, hint or reveal request runs in: the context the client claims, but only when its
 * resolver confirms it for this exercise. Anything else is an ordinary lesson submission.
 */
export function resolveGradeContext(exerciseId: unknown, claimed: unknown, consume: boolean, claim: GradeContextClaim = {}): string | undefined {
  if (typeof exerciseId !== 'string' || typeof claimed !== 'string') return undefined;
  const resolver = resolvers.get(claimed);
  return resolver && resolver(exerciseId, consume, claim) ? claimed : undefined;
}

// ---- Served lesson extras: Quick recall and recap probes (wave 17, the 'recall' and 'recap' contexts) ----

/** How long a recall item or recap probe the lesson page served stays answerable in its context. */
export const SERVED_TTL_MS = 6 * 3600 * 1000;
const MAX_SERVED = 4000;
export type ServedKind = 'recall' | 'recap';
/** `kind|exerciseId|lessonKey` -> expiry (ms). In memory, like issued probes: a restart makes them ordinary work. */
const served = new Map<string, number>();
const servedKey = (kind: ServedKind, exerciseId: string, lessonKey: string) => `${kind}|${exerciseId}|${lessonKey}`;

/** Records the recall items (or recap probes) the lesson endpoint just served for `lessonKey`. */
export function recordServed(kind: ServedKind, lessonKey: string, exerciseIds: string[], now = Date.now()): void {
  for (const [key, expires] of served) if (expires <= now) served.delete(key);
  for (const id of exerciseIds) {
    const key = servedKey(kind, id, lessonKey);
    served.delete(key);
    served.set(key, now + SERVED_TTL_MS);
  }
  while (served.size > MAX_SERVED) served.delete(served.keys().next().value!);
}

/**
 * True when the lesson page served `exerciseId` as a `kind` item for the claimed lesson within the TTL. Not consumed:
 * every submission of a served item (a miss, then the retry) runs in the context, so its first solve is never "new".
 */
export function wasServed(kind: ServedKind, exerciseId: string, lessonKey: unknown, now = Date.now()): boolean {
  if (typeof lessonKey !== 'string') return false;
  const expires = served.get(servedKey(kind, exerciseId, lessonKey));
  return expires !== undefined && expires > now;
}

/** Test helper: forget every served item. */
export function clearServed(): void {
  served.clear();
}
