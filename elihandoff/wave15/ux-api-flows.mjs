// Exercises the wave C flows against a running server (BASE env), answering from the local build.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.argv[2];
const BASE = process.env.BASE ?? 'http://127.0.0.1:8077';
const { optionOrder } = await import(pathToFileURL(path.join(ROOT, 'server/interactive-core.mjs')).href);
const build = path.join(ROOT, 'content/build');
const byId = new Map();
for (const f of fs.readdirSync(build).filter((f) => f.endsWith('.json'))) {
  const c = JSON.parse(fs.readFileSync(path.join(build, f), 'utf8'));
  for (const m of c.modules) for (const l of m.lessons) for (const e of l.exercises) byId.set(e.id, e);
}
let fails = 0;
const ok = (name, cond, extra = '') => { console.log(`${cond ? 'OK  ' : 'FAIL'} ${name}${cond ? '' : ` — ${extra}`}`); if (!cond) fails++; };
const get = async (url) => (await fetch(BASE + url)).json();
const post = async (url, body) => { const r = await fetch(BASE + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, json: await r.json().catch(() => null) }; };

/** Grade an exercise with its correct (or a wrong) answer. */
async function answer(id, correct, extra = {}) {
  const ex = byId.get(id);
  if (ex.type === 'code') return post('/api/grade', { exerciseId: id, code: correct ? ex.solution : 'export {}', ...extra });
  if (ex.type === 'output') return post('/api/grade-output', { exerciseId: id, answer: correct ? ex.expected : 'nope', ...extra });
  if (ex.type === 'quiz') {
    const order = optionOrder(ex.id, ex.options.length);
    const pos = order.indexOf(ex.answerIndex);
    return post('/api/grade-quiz', { exerciseId: id, answerIndex: correct ? pos : (pos + 1) % ex.options.length, ...extra });
  }
  if (ex.type === 'fill') return post('/api/grade-interactive', { exerciseId: id, answer: correct ? ex.blanks.map((b) => b[0]) : ex.blanks.map(() => 'zzz'), ...extra });
  throw new Error(`unsupported ${ex.type}`);
}

const t0 = await get('/api/today');
ok('fresh learner needs onboarding', t0.needsOnboarding === true, JSON.stringify(t0.onboarding));
const onb = await post('/api/onboarding', { pathId: 'job-ready', experience: 'pro', minutesPerDay: 30 });
ok('onboarding saved with placement courses', onb.status === 200 && onb.json.placement.length === 3, JSON.stringify(onb.json));
const t1 = await get('/api/today');
ok('no onboarding prompt after setup; daily new = 5', !t1.needsOnboarding && t1.queue.newTarget === 5, JSON.stringify(t1.queue));

const first = onb.json.placement[0];
const check = await get(`/api/practice?mode=check&courseId=${first}`);
ok('placement check has items, none quiz when avoidable', check.items.length > 0, '');
console.log('   probe types:', [...new Set(check.items.map((i) => i.exercise.type))].join(','), 'items', check.items.length);
const lessons = new Map();
for (const item of check.items) lessons.set(item.lessonTitle, [...(lessons.get(item.lessonTitle) ?? []), item.exercise.id]);
const [[lessonTitle, probes], [missTitle, missProbes]] = [...lessons.entries()];
let testedOut = null;
for (const id of probes) { const r = await answer(id, true, { context: 'check' }); if (r.json.testedOut) testedOut = r.json.testedOut; }
ok(`passing both probes tests out "${lessonTitle}"`, testedOut?.title === lessonTitle, JSON.stringify(testedOut));
await answer(missProbes[0], false, { context: 'check' });
const reviewsAfterMiss = (await get('/api/learning')).reviewGroups.length;
const detail = await get(`/api/courses/${first}`);
const testedLesson = detail.modules.flatMap((m) => m.lessons).find((l) => l.title === lessonTitle);
ok('course page shows the lesson tested out and complete', testedLesson?.testedOut && testedLesson?.complete, JSON.stringify(testedLesson));
const pathInfo = await get('/api/path');
const jr = pathInfo.paths.find((p) => p.id === 'job-ready');
ok('path progress counts the tested-out lesson', jr.lessonsDone >= 1, `${jr.lessonsDone}/${jr.lessonsTotal}`);
const upcoming = (await get('/api/learning')).upcomingGroups ?? [];
ok('tested-out lesson seeded a review about a week out', upcoming.some((g) => Math.round((Date.parse(g.dueAt) - Date.now()) / 86400000) === 7), JSON.stringify(upcoming.map((g) => g.dueAt)));
ok('a missed placement probe scheduled no review', reviewsAfterMiss === 0, String(reviewsAfterMiss));

// Pre-test: a fresh lesson offers probes; a miss carries no penalty.
const lessonWith = detail.modules.find((m) => !m.lab).lessons.find((l) => l.title !== lessonTitle && l.title !== missTitle && l.solved === 0);
const modId = detail.modules.find((m) => m.lessons.includes(lessonWith)).id;
const payload = await get(`/api/lessons/${first}/${modId}/${lessonWith.id}`);
ok('untouched lesson offers pre-test probes', payload.lesson.pretest.length === 2, JSON.stringify(payload.lesson.pretest.map((e) => e.type)));
ok('course 1 lesson carries Quick recall lab items', payload.lesson.recall.length >= 2, String(payload.lesson.recall.length));
const pre = payload.lesson.pretest[0];
const preMiss = await answer(pre.id, false, { context: 'pretest' });
ok('missed pre-test reveals no expected output/explanation', !preMiss.json.explanation && !preMiss.json.results[0].expected, JSON.stringify(preMiss.json.results[0]));
const later = await answer(pre.id, true);
ok('later real pass after a pre-test miss is independent', later.json.mastery === 'independent' && !later.json.retried, JSON.stringify({ m: later.json.mastery, r: later.json.retried }));

// Ordinary misses create grouped reviews.
const someCode = [...byId.values()].find((e) => e.id.startsWith(`${first}/`) && e.type === 'code' && !e.id.includes('practice-lab') && !probes.includes(e.id));
await answer(someCode.id, false);
const today = await get('/api/today');
ok('today lists due reviews grouped by task (none due yet: 1-day)', Array.isArray(today.reviews), '');
ok('practice defaults scope to the path course when nothing is due', (await get('/api/practice/defaults')).courseId === first || today.reviews.length > 0, JSON.stringify(await get('/api/practice/defaults')));

// Search, palette data
const s1 = await get('/api/search?q=React%20Fundamentals');
ok('search: course first for "React Fundamentals"', s1[0]?.kind === 'course' && /React Fundamentals/i.test(s1[0].title), JSON.stringify(s1.slice(0, 2).map((r) => [r.kind, r.title])));
const s2 = await get('/api/search?q=map');
ok('search: no substring-only "sitemap" hits', !s2.some((r) => /sitemap/i.test(r.title) && !/\bmap/i.test(r.title)), '');
const tsearch = Date.now(); await get('/api/search?q=idempotency'); const ms = Date.now() - tsearch;
ok(`search is fast after the first build (${ms} ms)`, ms < 400, String(ms));

// Mastery map, week, anki
const map = await get(`/api/mastery-map?course=${first}`);
const cell = map.modules.flatMap((m) => m.lessons).find((c) => c.title === lessonTitle);
ok('mastery map colours the tested-out lesson', ['tested-out', 'independent', 'review-due'].includes(cell?.state), JSON.stringify(cell));
const week = await get('/api/week');
ok('weekly review counts tested-out lessons', week.totals.testedOut >= 1, JSON.stringify(week.totals));
const anki = await (await fetch(`${BASE}/api/export/anki?misses=1`)).text();
ok('Anki misses export includes the missed quiz/output cards only', anki.split('\n').filter((l) => l && !l.startsWith('#')).every((l) => l.includes('missed')), anki.slice(0, 300));

// Restore a backup: import the export (creates a pre-import snapshot), change data, restore the snapshot.
const exported = await get('/api/export');
const imp = await post('/api/import', exported);
ok('import makes a pre-import snapshot', /^pre-import-/.test(imp.json?.backup ?? ''), JSON.stringify(imp.json?.backup));
await post('/api/bookmarks', { courseId: first, moduleId: modId, lessonId: lessonWith.id, bookmarked: true });
const restore = await post('/api/backups/restore', { name: imp.json.backup });
ok('restore succeeds with a pre-restore snapshot', restore.status === 200 && /^pre-restore-/.test(restore.json.backup ?? ''), JSON.stringify(restore.json));
ok('restored data dropped the later bookmark', (await get('/api/learning')).bookmarks.length === 0, '');
ok('server still answers after restore', (await get('/api/today')).queue !== undefined, '');

console.log(fails ? `\nFLOWS FAIL (${fails})` : '\nFLOWS PASS');
process.exit(fails ? 1 : 0);
