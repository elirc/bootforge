// Written-exercise rules, shared by the server grader and the client's live counter.
// Starter templates pre-fill headings, so only characters the learner wrote count:
// every non-empty starter line still present verbatim in the answer is subtracted once.

/** Floor for the length check; most exercises ask for more (see writtenMinChars). */
export const WRITTEN_MIN_CHARS = 80;
/** Ceiling, so a very long model answer never demands an essay. */
export const WRITTEN_MAX_MIN_CHARS = 600;
/** Share of the model answer's own length that a response must reach. */
const MIN_SHARE = 0.3;

export function ownWrittenChars(answer: string, starter: string): number {
  let count = answer.trim().length;
  for (const raw of (starter ?? '').split('\n')) {
    const line = raw.trim();
    if (line && answer.includes(line)) count -= line.length;
  }
  return Math.max(0, count);
}

/**
 * Minimum characters of the learner's own text: 30% of the model answer (template text excluded), rounded to 10,
 * between WRITTEN_MIN_CHARS and WRITTEN_MAX_MIN_CHARS. A prompt that asks for 12 sentences no longer passes on one line.
 */
export function writtenMinChars(solution: string, starter: string): number {
  const model = ownWrittenChars(solution ?? '', starter ?? '');
  return Math.min(WRITTEN_MAX_MIN_CHARS, Math.max(WRITTEN_MIN_CHARS, Math.round((model * MIN_SHARE) / 10) * 10));
}

/** Rubric items labelled "Senior bar:" are optional stretch goals; everything else is required to pass. */
export function isSeniorCriterion(label: string): boolean {
  return /^\s*senior( bar)?\s*:/i.test(label);
}
