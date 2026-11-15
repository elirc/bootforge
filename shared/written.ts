// Written-exercise length check, shared by the server grader and the client's live counter.
// Only text the learner wrote counts (the characters of their sentences, not the whitespace between them), and only once:
// 1. Starter templates pre-fill headings: every non-empty starter line still present verbatim is removed once.
// 2. A sentence (or line) repeated counts once: pasting one sentence twelve times is still one sentence (A15).
// 3. Filler with very few different words ("lorem ipsum lorem ipsum ...", "xxxx...") counts at most
//    WRITTEN_CHARS_PER_WORD characters per distinct word (B-12). Ordinary prose stays far below that cap.

export const WRITTEN_MIN_CHARS = 80;
/** Rule 3: the most characters a single distinct word can contribute on average. */
export const WRITTEN_CHARS_PER_WORD = 12;

/**
 * Minimum own characters for a written answer: 80, plus about a sentence per rubric item beyond two,
 * capped at 400. A seven-item design critique needs more than one line to address seven criteria.
 */
export function writtenMinChars(rubricCount: number): number {
  return Math.min(400, Math.max(WRITTEN_MIN_CHARS, 40 * rubricCount));
}

/** Rubric items labelled "Senior bar: …" are optional extras above the required (Mid bar) answer. */
export function isSeniorCriterion(label: string): boolean {
  return /^\W*Senior bar\b/i.test(label);
}

export interface WrittenCount {
  /** Characters that count toward the minimum. */
  chars: number;
  /** Characters not counted because a sentence or line repeats an earlier one. */
  repeatedChars: number;
  /** Distinct words (letters/digits, case-insensitive) in the learner's own text. */
  distinctWords: number;
  /** True when rule 3 (too few different words) lowered the count. */
  lowVariety: boolean;
}

const normalize = (unit: string) => unit.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * The three rules above, with what each one removed, so the UI can say what is missing. The count is the
 * characters of the learner's own sentences (each trimmed); the whitespace between them does not count.
 */
export function countWritten(answer: string, starter: string): WrittenCount {
  let own = answer;
  for (const raw of (starter ?? '').split('\n')) {
    const line = raw.trim();
    if (line && own.includes(line)) own = own.replace(line, '\n');
  }
  // Sentences end at a line break or after . ! ? followed by whitespace; case and punctuation do not make one new.
  const seen = new Set<string>();
  let total = 0;
  let repeatedChars = 0;
  for (const raw of own.split(/\n|(?<=[.!?])\s+/)) {
    const unit = raw.trim();
    if (!unit) continue;
    const key = normalize(unit);
    if (key && seen.has(key)) { repeatedChars += unit.length; continue; }
    if (key) seen.add(key);
    total += unit.length;
  }
  const distinctWords = new Set(own.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).size;
  const cap = distinctWords * WRITTEN_CHARS_PER_WORD;
  return { chars: Math.min(total, cap), repeatedChars, distinctWords, lowVariety: total > cap };
}

export function ownWrittenChars(answer: string, starter: string): number {
  return countWritten(answer, starter).chars;
}

/** One line for the live counter / grader message when rule 2 or 3 discounted text; empty when neither did. */
export function writtenDiscountNote(count: WrittenCount): string {
  const notes: string[] = [];
  if (count.repeatedChars > 0) notes.push('repeated sentences count once');
  if (count.lowVariety) notes.push(`text with few different words counts up to ${WRITTEN_CHARS_PER_WORD} characters per distinct word (${count.distinctWords} so far)`);
  return notes.length ? `${notes.join('; ')}.` : '';
}
