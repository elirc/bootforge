/**
 * Spaced-repetition scheduler (wave 15, e1-engine). Local, dependency-free, deterministic.
 *
 * Memory model: FSRS-4.5 (Free Spaced Repetition Scheduler, open-spaced-repetition) with its published default
 * weights. Each item has
 * - stability S: days until the probability of recalling it falls to 90%;
 * - difficulty D: 1 (easy) to 10 (hard), which slows how fast S grows.
 * A review rated Again (1), Hard (2), Good (3) or Easy (4) updates S and D; the next interval is the time until
 * predicted recall drops to the desired retention (90%, so the interval equals S).
 *
 * On top of the memory model this module adds BootForge's own rules:
 * - Code items follow a fixed re-code ladder first: day 1, 7 and 30 after learning, then FSRS intervals.
 * - "Check" items (quick verified formats) get one next-day check; in lessons that teach code that is all they get
 *   (`check-once`), elsewhere they continue on FSRS intervals.
 * - There is no interval cap (the old scheduler capped at 30 days). An item retires after two consecutive passed
 *   reviews that each came after a long interval (21+ days); a later miss of it brings it back.
 * - Again always comes back the next day (or in a few hours after a confident miss), never in minutes: this app
 *   is visited once or twice a day.
 */

export type Rating = 1 | 2 | 3 | 4;
export const AGAIN: Rating = 1, HARD: Rating = 2, GOOD: Rating = 3, EASY: Rating = 4;

/** code = core code item (re-code ladder); card = flashcard; check = quick verified item on FSRS; check-once = one next-day check;
 *  idea = a key idea (k2: one item per idea, id `idea:<ideaId>`, served by rotating through its exercises). */
export type ItemKind = 'code' | 'card' | 'check' | 'check-once' | 'idea';

/** k2: per-priority rules of an idea item (server/ideas-core.mjs RETENTION and RETIRE): target retention, and how many
 *  passes after an interval of at least `minIntervalDays` retire it. */
export interface IdeaRules { retention: number; retire: { passes: number; minIntervalDays: number } }

/** FSRS-4.5 default parameters w0..w16. */
const W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
const DECAY = -0.5;
/** Chosen so that retrievability(S, S) = 0.9. */
const FACTOR = 19 / 81;
export const DESIRED_RETENTION = 0.9;
/** A review after at least this many days is a "long-interval" review. */
export const LONG_INTERVAL_DAYS = 21;
/** Consecutive passed long-interval reviews that retire an item. */
export const RETIRE_AFTER_LONG_PASSES = 2;
/** Days after first learning at which a code item is re-coded from a blank editor, before FSRS takes over. */
export const RECODE_LADDER = [1, 7, 30] as const;
/** Due delay after a confident miss ("I was sure, and it was wrong"): sooner than a normal next-day review. */
export const SURPRISE_DELAY_DAYS = 0.25;
/** Sanity bound only (ten years); intervals are otherwise uncapped. */
const MAX_INTERVAL_DAYS = 3650;

export interface MemoryState { stability: number; difficulty: number }

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const round2 = (value: number) => Math.round(value * 100) / 100;

/** Probability of recall after `elapsedDays` for an item with stability S. */
export function retrievability(elapsedDays: number, stability: number): number {
  return Math.pow(1 + FACTOR * Math.max(0, elapsedDays) / Math.max(0.01, stability), DECAY);
}

/** Days until recall probability falls to `retention` (equals S at 90%). */
export function intervalFor(stability: number, retention = DESIRED_RETENTION): number {
  return clamp(stability / FACTOR * (Math.pow(retention, 1 / DECAY) - 1), 1, MAX_INTERVAL_DAYS);
}

const initialDifficulty = (rating: Rating) => clamp(W[4] - (rating - 3) * W[5], 1, 10);

/** Memory state after the first successful (or failed) learning of an item. */
export function initialState(rating: Rating): MemoryState {
  return { stability: round2(W[rating - 1]), difficulty: round2(initialDifficulty(rating)) };
}

/** Memory state after a review `elapsedDays` after the previous one. */
export function nextState(state: MemoryState, rating: Rating, elapsedDays: number): MemoryState {
  const S = Math.max(0.01, state.stability), D = clamp(state.difficulty, 1, 10);
  const R = retrievability(elapsedDays, S);
  // Difficulty moves with the rating and reverts slightly toward the default.
  const difficulty = clamp(W[7] * initialDifficulty(GOOD) + (1 - W[7]) * (D - W[6] * (rating - 3)), 1, 10);
  let stability: number;
  if (rating === AGAIN) {
    stability = Math.min(S, W[11] * Math.pow(D, -W[12]) * (Math.pow(S + 1, W[13]) - 1) * Math.exp(W[14] * (1 - R)));
  } else {
    const hard = rating === HARD ? W[15] : 1;
    const easy = rating === EASY ? W[16] : 1;
    stability = S * (Math.exp(W[8]) * (11 - D) * Math.pow(S, -W[9]) * (Math.exp(W[10] * (1 - R)) - 1) * hard * easy + 1);
  }
  return { stability: round2(clamp(stability, 0.01, MAX_INTERVAL_DAYS * 2)), difficulty: round2(difficulty) };
}

/**
 * Rating for an auto-graded submission:
 * - a miss, or a pass that needed help (hint, reveal, explanation) → Again;
 * - a pass after earlier failed tries, or a correct answer the learner was not sure of → Hard;
 * - a clean first-try pass → Good. (Easy comes only from a flashcard rating; a verified answer cannot show that
 *   the item was effortless.)
 */
export function ratingFor(attempt: { pass: boolean; assisted: boolean; firstTry: boolean; confidence?: 'sure' | 'unsure' | null }): Rating {
  if (!attempt.pass || attempt.assisted) return AGAIN;
  if (!attempt.firstTry || attempt.confidence === 'unsure') return HARD;
  return GOOD;
}

/** Flashcard self-ratings as sent by the client. */
export function cardRating(answer: string): Rating | null {
  let value: unknown = answer;
  try { value = JSON.parse(answer); } catch { /* a bare string */ }
  return value === 'again' ? AGAIN : value === 'hard' ? HARD : value === 'good' ? GOOD : value === 'easy' ? EASY : null;
}

export interface ItemState extends MemoryState {
  reps: number; lapses: number; step: number; longPasses: number;
}

export interface Outcome {
  state: ItemState;
  /** Days from now until the item is due again (fractional). */
  dueInDays: number;
  retired: boolean;
  /** Interval used, in days (for display and logs). */
  intervalDays: number;
  /** True for the fixed re-code ladder (day 1, 7, 30): the caller must not spread these dates. */
  fixed?: boolean;
}

/** Schedule for an item just learned (first pass in a lesson or practice), rated from that learning. */
export function learn(kind: ItemKind, rating: Rating, surprised = false): Outcome {
  const memory = initialState(rating);
  const state: ItemState = { ...memory, reps: 0, lapses: 0, step: 0, longPasses: 0 };
  // Code: first rung of the ladder. Checks: the next-day check. Cards: their first FSRS interval.
  let days = kind === 'card' && rating !== AGAIN ? Math.round(intervalFor(memory.stability)) : RECODE_LADDER[0];
  if (surprised) days = SURPRISE_DELAY_DAYS;
  return { state, dueInDays: days, retired: false, intervalDays: days };
}

/**
 * Schedule after answering a due review `elapsedDays` after the previous review (or the first learning).
 * `rules` (idea items only): the idea's target retention and retirement rule replace the defaults (90%, two passes at
 * 21+ days).
 */
export function review(kind: ItemKind, previous: ItemState, rating: Rating, elapsedDays: number, surprised = false, rules?: IdeaRules): Outcome {
  const memory = nextState(previous, rating, elapsedDays);
  if (rating === AGAIN) {
    // A lapse: back soon, and the code ladder repeats the rung that was missed.
    const days = surprised ? SURPRISE_DELAY_DAYS : 1;
    return { state: { ...memory, reps: previous.reps + 1, lapses: previous.lapses + 1, step: previous.step, longPasses: 0 }, dueInDays: days, retired: false, intervalDays: days };
  }
  const idea = kind === 'idea' && rules ? rules : null;
  const longPasses = elapsedDays >= (idea?.retire.minIntervalDays ?? LONG_INTERVAL_DAYS) ? previous.longPasses + 1 : 0;
  const state: ItemState = { ...memory, reps: previous.reps + 1, lapses: previous.lapses, step: previous.step, longPasses };
  if (kind === 'check-once' || longPasses >= (idea?.retire.passes ?? RETIRE_AFTER_LONG_PASSES)) return { state, dueInDays: 0, retired: true, intervalDays: 0 };
  if (idea) {
    const days = Math.round(intervalFor(memory.stability, idea.retention));
    return { state, dueInDays: days, retired: false, intervalDays: days };
  }
  let days: number;
  if (kind === 'code' && previous.step < RECODE_LADDER.length - 1) {
    // Passed rung `step`: the next rung is RECODE_LADDER[step + 1] days after learning.
    state.step = previous.step + 1;
    days = RECODE_LADDER[state.step] - RECODE_LADDER[previous.step];
    return { state, dueInDays: days, retired: false, intervalDays: days, fixed: true };
  } else {
    if (kind === 'code') state.step = RECODE_LADDER.length;
    days = Math.round(intervalFor(memory.stability));
  }
  return { state, dueInDays: days, retired: false, intervalDays: days };
}
