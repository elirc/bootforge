// Readable titles for exercises whose authored title is a helper default ("Recall", "Quick check", …).
// Derived at load time so the exercise rail, search, review queue and practice strip can tell items apart.
// Ids never change; only the displayed title does.

export const GENERIC_TITLES = new Set(['Recall', 'Quick check', 'Predict the output', 'Match them up']);
const MAX = 60;
const SMALL = new Set(['a', 'an', 'the', 'of', 'in', 'on', 'to', 'for', 'and', 'or', 'vs', 'with', 'by', 'at', 'is']);
const UPPER = new Set(['api', 'css', 'csv', 'dom', 'dto', 'html', 'http', 'id', 'io', 'js', 'json', 'jsx', 'jwt', 'sql', 'ts', 'tsx', 'ttl', 'ui', 'url', 'crud', 'nan', 'utc', 'etag', 'cors', 'csrf', 'xss']);
const PREFIXES = /^(?:quiz|q|card|fc|flash|flashcard|output|out|predict|trace|match|recall|check)[-_]+/i;

/** `quiz-const-reassign` -> "Const reassign" */
export function humanizeSlug(slug) {
  const words = String(slug).replace(PREFIXES, '').split(/[-_]+/).filter(Boolean);
  if (!words.length) return '';
  return words.map((word, i) => UPPER.has(word.toLowerCase()) ? word.toUpperCase() : i === 0 ? word[0].toUpperCase() + word.slice(1) : SMALL.has(word) ? word : word).join(' ');
}

const plain = (markdown) => String(markdown ?? '')
  .replace(/~~~[\s\S]*?~~~/g, ' ').replace(/```[\s\S]*?```/g, ' ')
  .replace(/`([^`\n]*)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*\n]+)\*/g, '$1')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/^#+\s*/gm, '').replace(/\s+/g, ' ').trim();

function clip(text) {
  if (text.length <= MAX) return text;
  const cut = text.slice(0, MAX - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > MAX * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.—-]+$/, '')}…`;
}

/** The first sentence or question of a prompt, as plain text. */
function firstSentence(markdown) {
  const text = plain(markdown);
  const match = /^(.+?[.?!])(?:\s|$)/.exec(text);
  return (match ? match[1] : text).replace(/[.:]$/, '').trim();
}

const BOILERPLATE = /^(?:what (?:happens|is printed|does (?:this|the (?:code|snippet|following))|will|is the (?:output|result))|which (?:line|option|statement|of (?:these|the following))|read the code|predict|given (?:this|the)|consider|look at|what is logged|what gets logged|choose|pick|select)\b/i;

export function derivedTitle(ex) {
  const slug = String(ex.id).split('/').pop() ?? '';
  const fromSlug = humanizeSlug(slug);
  if (ex.type === 'flashcard') {
    const front = firstSentence(ex.prompt);
    return clip(front || fromSlug || ex.title);
  }
  if (ex.type === 'output') return clip(fromSlug ? `Predict: ${fromSlug[0].toLowerCase()}${fromSlug.slice(1)}` : ex.title);
  // Quizzes use the slug too: a prompt's first sentence is usually boilerplate or too long.
  return clip(fromSlug || ex.title);
}

/** Replaces generic titles in a course (mutates) and keeps titles unique within each lesson. */
export function deriveTitles(course) {
  for (const mod of course.modules ?? []) for (const lesson of mod.lessons ?? []) {
    const seen = new Map();
    for (const ex of lesson.exercises ?? []) {
      if (GENERIC_TITLES.has(ex.title)) {
        const title = derivedTitle(ex);
        // A derived title can hint at the answer; `titleDerived` lets lists hide it until the exercise is solved.
        if (title) { ex.title = title; ex.titleDerived = true; }
      }
      const count = (seen.get(ex.title) ?? 0) + 1;
      seen.set(ex.title, count);
      if (count > 1) ex.title = `${ex.title} (${count})`;
    }
  }
  return course;
}
