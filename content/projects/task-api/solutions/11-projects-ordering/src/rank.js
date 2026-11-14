// Fractional rank keys: a project's tasks are sorted by a string `rank`, compared byte by byte.
// There is always a key between two keys, so a move rewrites one row and never renumbers the list.
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';

/**
 * A key strictly between `a` and `b` (null means "before everything" / "after everything").
 * Keys never end in '0', so there is always room before a key as well as after it.
 */
export function keyBetween(a, b) {
  const lo = a ?? '';
  let hi = b;
  let out = '';
  for (let i = 0; ; i++) {
    const da = i < lo.length ? DIGITS.indexOf(lo[i]) : 0;
    const db = hi !== null && i < hi.length ? DIGITS.indexOf(hi[i]) : DIGITS.length;
    if (da === db) { out += DIGITS[da]; continue; }
    const mid = Math.floor((da + db) / 2);
    if (mid > da) return out + DIGITS[mid];
    // Adjacent digits (say 'i' and 'j'): keep 'i' and go one place deeper, with no upper limit from here.
    out += DIGITS[da];
    hi = null;
  }
}
