// Written-exercise length check, shared by the server grader and the client's live counter.
// Starter templates pre-fill headings, so only characters the learner wrote count:
// every non-empty starter line still present verbatim in the answer is subtracted once.

export const WRITTEN_MIN_CHARS = 80;

export function ownWrittenChars(answer: string, starter: string): number {
  let count = answer.trim().length;
  for (const raw of (starter ?? '').split('\n')) {
    const line = raw.trim();
    if (line && answer.includes(line)) count -= line.length;
  }
  return Math.max(0, count);
}
