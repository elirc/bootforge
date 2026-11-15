// C7 / F12: a curriculum search index built once per loaded catalog (not per query), with word-boundary
// scoring. Courses come first, then lessons, then exercises; drill variants collapse into one result.
// The index is inverted (word -> entries) over a sorted vocabulary, so a query term's prefix matches are one
// binary-searched range instead of a scan over every exercise.
import { getCourses, lessonLocation } from './content.ts';
import { isRetired } from './completion.ts';
import type { Course, SearchResult } from '../shared/types.ts';

interface Entry { kind: 'course' | 'lesson' | 'exercise'; title: string; titleKey: string; courseTitle: string; url: string; excerpt: string }
/** Field weights: where in an entry a word occurs (best field kept). */
const TITLE = 3, CONTEXT = 2, BODY = 1;

interface Index {
  courses: Course[];
  entries: Entry[];
  /** Sorted unique words. */
  vocabulary: string[];
  /** word -> (entry index -> best field weight). */
  postings: Map<string, Map<number, number>>;
}
let index: Index | null = null;

const tokenize = (value: string) => value.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
// Visualization fences (one line of JSON each) are not searchable prose.
const plain = (value: string) => value.replace(/~~~viz\n[^\n]*\n~~~/g, ' ');
const excerptOf = (value: string) => plain(value).replace(/[`#*_>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 180);

/** An index built one course at a time (see warmSearchIndex), finished with the sorted vocabulary. */
function builder() {
  const entries: Entry[] = [];
  const postings = new Map<string, Map<number, number>>();
  const add = (entry: Entry, title: string, context: string, body: string) => {
    const id = entries.push(entry) - 1;
    const note = (words: string[], weight: number) => {
      for (const word of words) {
        let list = postings.get(word);
        if (!list) postings.set(word, list = new Map());
        if ((list.get(id) ?? 0) < weight) list.set(id, weight);
      }
    };
    note(tokenize(body), BODY);
    note(tokenize(context), CONTEXT);
    note(tokenize(title), TITLE);
  };
  const addCourse = (course: Course) => {
    add({ kind: 'course', title: course.title, titleKey: tokenize(course.title).join(' '), courseTitle: course.title, url: `/course/${encodeURIComponent(course.id)}`, excerpt: excerptOf(course.description) },
      course.title, '', course.description);
    for (const mod of course.modules) for (const lesson of mod.lessons) {
      const context = `${course.title} ${mod.title}`;
      add({ kind: 'lesson', title: lesson.title, titleKey: tokenize(lesson.title).join(' '), courseTitle: course.title, url: lessonLocation(course.id, mod.id, lesson.id)!.url, excerpt: excerptOf(lesson.explanation) },
        lesson.title, context, plain(lesson.explanation));
      // Variants ("reviewOf") and same-titled drills in one lesson collapse into the first exercise.
      const seenTitles = new Set<string>();
      for (const exercise of lesson.exercises) {
        if (exercise.reviewOf || isRetired(exercise.id)) continue;
        const titleKey = exercise.title.trim().toLowerCase();
        if (seenTitles.has(titleKey)) continue;
        seenTitles.add(titleKey);
        add({ kind: 'exercise', title: exercise.title, titleKey: tokenize(exercise.title).join(' '), courseTitle: course.title, url: lessonLocation(course.id, mod.id, lesson.id, exercise.id)!.url, excerpt: excerptOf(exercise.prompt) },
          exercise.title, `${context} ${lesson.title}`, `${plain(exercise.prompt)} ${(exercise.skills ?? []).join(' ')} ${exercise.format ?? ''}`);
      }
    }
  };
  const finish = (courses: Course[]): Index => ({ courses, entries, vocabulary: [...postings.keys()].sort(), postings });
  return { addCourse, finish };
}

function build(courses: Course[]): Index {
  const b = builder();
  for (const course of courses) b.addCourse(course);
  return b.finish(courses);
}

/** Builds (or returns) the index for the currently loaded catalog. */
export function searchIndex(): Index {
  const courses = getCourses();
  if (index?.courses !== courses) index = build(courses);
  return index;
}

/**
 * A8: builds the index in the background right after the server starts listening, so the first search does not
 * pay the build (6 to 12 s on a busy machine). Non-blocking: it adds courses in slices of about 25 ms and yields to
 * pending requests between slices. A search that arrives first simply builds the index itself (the warm-up stops).
 */
export function warmSearchIndex(): void {
  const courses = getCourses();
  const b = builder();
  const started = Date.now();
  let next = 0;
  const step = () => {
    if (index?.courses === courses || getCourses() !== courses) return;
    try {
      const until = Date.now() + 25;
      while (next < courses.length && Date.now() < until) b.addCourse(courses[next++]);
      if (next < courses.length) { setImmediate(step); return; }
      index = b.finish(courses);
      console.log(`[search] index ready in ${Date.now() - started} ms (built in the background)`);
    } catch (error) {
      console.error('[search] could not build the index; the first search will retry.', error);
    }
  };
  setTimeout(step, 50).unref?.();
}

/** Words in the sorted vocabulary that start with `prefix`. */
function withPrefix(vocabulary: string[], prefix: string): string[] {
  let lo = 0, hi = vocabulary.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (vocabulary[mid] < prefix) lo = mid + 1; else hi = mid; }
  const out: string[] = [];
  for (let i = lo; i < vocabulary.length && vocabulary[i].startsWith(prefix); i++) out.push(vocabulary[i]);
  return out;
}

const KIND_RANK = { course: 0, lesson: 1, exercise: 2 } as const;
const CAPS = { course: 8, lesson: 30, exercise: 30 } as const;
const POINTS = { [TITLE]: 10, [CONTEXT]: 3, [BODY]: 1 } as Record<number, number>;

/**
 * Every query term must start a word somewhere in the entry ("map" finds "map" and "mapping", not "sitemap").
 * Title hits outweigh context (course/module names) which outweigh body text; whole-word title hits count most.
 */
export function search(query: string, limit = 60): SearchResult[] {
  const terms = [...new Set(tokenize(query.slice(0, 300)))];
  if (!terms.length) return [];
  const { entries, vocabulary, postings } = searchIndex();
  let scores: Map<number, number> | null = null;
  for (const term of terms) {
    const termScores = new Map<number, number>();
    for (const word of withPrefix(vocabulary, term)) {
      const exact = word === term;
      for (const [id, weight] of postings.get(word)!) {
        const points = POINTS[weight] + (exact && weight === TITLE ? 4 : 0);
        if ((termScores.get(id) ?? 0) < points) termScores.set(id, points);
      }
    }
    if (!scores) scores = termScores;
    else {
      const next = new Map<number, number>();
      for (const [id, score] of scores) { const add = termScores.get(id); if (add !== undefined) next.set(id, score + add); }
      scores = next;
    }
    if (!scores.size) return [];
  }
  const phrase = terms.join(' ');
  const ranked = [...scores!.entries()].map(([id, score]) => ({ entry: entries[id], score: score + (entries[id].titleKey === phrase ? 20 : 0) }))
    .sort((a, b) => KIND_RANK[a.entry.kind] - KIND_RANK[b.entry.kind] || b.score - a.score || a.entry.title.localeCompare(b.entry.title));
  const taken = { course: 0, lesson: 0, exercise: 0 };
  const out: SearchResult[] = [];
  for (const { entry } of ranked) {
    if (out.length >= limit) break;
    if (taken[entry.kind]++ >= CAPS[entry.kind]) continue;
    out.push({ title: entry.title, excerpt: entry.excerpt, courseTitle: entry.courseTitle, url: entry.url, kind: entry.kind });
  }
  return out;
}
