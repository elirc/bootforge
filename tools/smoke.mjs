// End-to-end smoke test: boots the real server on a scratch port with a scratch DB,
// walks the API, grades a right and a wrong submission, checks XP.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const PORT = 8921;
const BASE = `http://localhost:${PORT}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-smoke-'));

// Refuse to run against a stale server: the port must be free before we spawn.
let portBusy = false;
try {
  await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(3000) });
  portBusy = true;
} catch {
  // port free (or holder unresponsive within 3s) — good
}
if (portBusy) {
  console.error(
    `FATAL: something is already listening on port ${PORT} (stale server from an earlier run?). Kill it first.`
  );
  fs.rmSync(dataDir, { recursive: true, force: true });
  process.exit(1);
}

// Expected exercise count straight from the built content (same dir the server
// reads), so a stale or partially-loaded server can never pass.
const buildDir = path.resolve(process.env.BOOTFORGE_CONTENT ?? 'content/build');
// Retired exercises (content/retired.json) are loaded but taken out of circulation, so the server does not count them.
const retiredFile = path.resolve(buildDir, "..", "retired.json");
const retiredIds = new Set(fs.existsSync(retiredFile) ? JSON.parse(fs.readFileSync(retiredFile, "utf8")).map((entry) => (typeof entry === "string" ? entry : entry.id)) : []);
let expectedExercises = 0;
for (const f of fs.readdirSync(buildDir).filter((f) => f.endsWith('.json'))) {
  const course = JSON.parse(fs.readFileSync(path.join(buildDir, f), 'utf8'));
  for (const m of course.modules) for (const l of m.lessons) expectedExercises += l.exercises.filter((ex) => !retiredIds.has(ex.id)).length;
}

// Run the server IN the spawned node process itself (`node --import tsx`), not via
// tsx's CLI wrapper: the wrapper re-spawns the real server as a grandchild, and on
// Windows kill() is TerminateProcess with no signal relay — the grandchild survives
// as a zombie on the port. That exact bug once left a stale server passing smokes.
const server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
  env: { ...process.env, PORT: String(PORT), BOOTFORGE_DATA: dataDir },
  stdio: 'pipe',
});
server.stderr.on('data', (d) => process.stderr.write(`[server] ${d}`));

let failures = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? '✓' : '✗'} ${name}${cond ? '' : ' — ' + extra}`);
  if (!cond) failures++;
};

async function waitFor(url, ms = 90000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const r = await fetch(url);
      if (r.ok) return r;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error('server did not start');
}

try {
  const health = await (await waitFor(`${BASE}/api/health`)).json();
  check('health ok', health.ok === true);
  check(
    `all built exercises loaded (${expectedExercises})`,
    health.exercises === expectedExercises,
    `server reports ${health.exercises}, build has ${expectedExercises}`
  );

  const courses = await (await fetch(`${BASE}/api/courses`)).json();
  check('courses list non-empty', courses.length > 0);

  const course = await (await fetch(`${BASE}/api/courses/${courses[0].id}`)).json();
  check('course detail has modules', course.modules?.length > 0);

  const m = course.modules[0];
  const l = m.lessons[0];
  const lessonRes = await (
    await fetch(`${BASE}/api/lessons/${course.id}/${m.id}/${l.id}`)
  ).json();
  check('lesson has explanation', lessonRes.lesson.explanation.length > 100);
  check('lesson has exercises', lessonRes.lesson.exercises.length > 0);
  const pub = lessonRes.lesson.exercises.find((e) => e.type === 'code');
  check('code exercise present', Boolean(pub));
  check('solution stripped from payload', pub && !('solution' in pub) && !('tests' in pub));

  if (pub) {
    // wrong submission
    const bad = await (
      await fetch(`${BASE}/api/grade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exerciseId: pub.id, code: 'export const nothing = 1;' }),
      })
    ).json();
    check('wrong code fails', bad.pass === false);
    const tag = await fetch(`${BASE}/api/miss-reason`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ submissionId: bad.submissionId, reason: 'concept' }) });
    const badTag = await fetch(`${BASE}/api/miss-reason`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ submissionId: bad.submissionId, reason: 'bogus' }) });
    check('miss reason tags a failed submission', tag.status === 200 && badTag.status === 400);
    const failedState = await (await fetch(`${BASE}/api/exercise-state?exerciseId=${encodeURIComponent(pub.id)}`)).json();
    check('failed submission and diagnostic details survive in history',
      failedState.attempts === 1 && failedState.submissions[0]?.answer === 'export const nothing = 1;' &&
      JSON.stringify(failedState.submissions[0]?.result.results) === JSON.stringify(bad.results));

    // correct submission: fetch the real solution via reveal on a COPY exercise? Instead use reveal then grade.
    const sol = await (
      await fetch(`${BASE}/api/reveal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exerciseId: pub.id }),
      })
    ).json();
    check('reveal returns solution', typeof sol.solution === 'string' && sol.solution.length > 0);

    const good = await (
      await fetch(`${BASE}/api/grade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exerciseId: pub.id, code: sol.solution }),
      })
    ).json();
    check('reference solution passes grader', good.pass === true, JSON.stringify(good.results?.slice(0, 2)));
    check('no xp after reveal (anti-cheese)', good.xpAwarded === 0);
    const completedState = await (await fetch(`${BASE}/api/exercise-state?exerciseId=${encodeURIComponent(pub.id)}`)).json();
    check('revealed exercise still completes with assisted mastery and both submissions',
      completedState.mastery === 'assisted' && completedState.attempts === 2 && completedState.submissions.length === 2);
    const updatedLesson = await (await fetch(`${BASE}/api/lessons/${course.id}/${m.id}/${l.id}`)).json();
    check('assisted completion persists in lesson navigation', updatedLesson.lesson.exercises.find((e) => e.id === pub.id)?.status === 'solved');
    const learning = await (await fetch(`${BASE}/api/learning`)).json();
    check('alternate review is scheduled with a different exercise',
      [...learning.reviews, ...(learning.upcomingReviews ?? [])].some((review) => review.sourceExerciseId === pub.id && review.exerciseId !== pub.id));
  }

  // Walk EVERY course: detail + first lesson of every module loads
  let walked = 0;
  let walkFails = 0;
  for (const c of courses) {
    const detail = await (await fetch(`${BASE}/api/courses/${c.id}`)).json();
    if (!detail.modules?.length) {
      walkFails++;
      console.log(`  ✗ ${c.id}: no modules`);
      continue;
    }
    for (const mod of detail.modules) {
      const first = mod.lessons?.[0];
      if (!first) {
        walkFails++;
        console.log(`  ✗ ${c.id}/${mod.id}: module has no lessons`);
        continue;
      }
      const les = await (
        await fetch(`${BASE}/api/lessons/${c.id}/${mod.id}/${first.id}`)
      ).json();
      if (!les.lesson?.exercises?.length || !(les.lesson.explanation?.length > 100)) {
        walkFails++;
        console.log(`  ✗ ${c.id}/${mod.id}/${first.id}: bad lesson payload`);
      }
      walked++;
    }
  }
  check(`walked first lesson of every module across ${courses.length} courses (${walked} lessons)`, walkFails === 0);

  // Find and grade a quiz exercise (wrong then right via reveal-free search)
  let quizEx = null;
  let outputEx = null;
  outer: for (const c of courses) {
    const detail = await (await fetch(`${BASE}/api/courses/${c.id}`)).json();
    for (const mod of detail.modules) {
      for (const l of mod.lessons) {
        const les = await (
          await fetch(`${BASE}/api/lessons/${c.id}/${mod.id}/${l.id}`)
        ).json();
        for (const e of les.lesson.exercises) {
          if (!quizEx && e.type === 'quiz') quizEx = e;
          if (!outputEx && e.type === 'output') outputEx = e;
        }
        if (quizEx && outputEx) break outer;
      }
    }
  }
  check('found quiz + output exercises', Boolean(quizEx && outputEx));

  if (quizEx) {
    check('quiz answer stripped from payload', !('answerIndex' in quizEx));
    // brute-force the options; exactly one must pass and award xp once
    let passes = 0;
    let xpTotal = 0;
    for (let i = 0; i < quizEx.options.length; i++) {
      const r = await (
        await fetch(`${BASE}/api/grade-quiz`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ exerciseId: quizEx.id, answerIndex: i }),
        })
      ).json();
      if (r.pass) {
        passes++;
        xpTotal += r.xpAwarded;
        check('quiz pass returns explanation', typeof r.explanation === 'string' && r.explanation.length > 0);
      }
    }
    check('exactly one quiz option passes', passes === 1, `${passes} passed`);
    check('quiz awards xp once', xpTotal > 0);
  }

  if (outputEx) {
    check('expected stripped from output exercise', !('expected' in outputEx));
    const wrongO = await (
      await fetch(`${BASE}/api/grade-output`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exerciseId: outputEx.id, answer: '___definitely wrong___' }),
      })
    ).json();
    check('wrong output prediction fails', wrongO.pass === false);
    const sol = await (
      await fetch(`${BASE}/api/reveal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exerciseId: outputEx.id }),
      })
    ).json();
    const rightO = await (
      await fetch(`${BASE}/api/grade-output`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exerciseId: outputEx.id, answer: sol.solution + '\r\n' }),
      })
    ).json();
    check('revealed output passes (CRLF-tolerant)', rightO.pass === true);
  }

  // TS grading path end to end: find a ts code exercise and grade its revealed solution
  let tsEx = null;
  outerTs: for (const c of courses) {
    if (!c.id.startsWith('ts-')) continue;
    const detail = await (await fetch(`${BASE}/api/courses/${c.id}`)).json();
    for (const mod of detail.modules) {
      for (const l of mod.lessons) {
        const les = await (
          await fetch(`${BASE}/api/lessons/${c.id}/${mod.id}/${l.id}`)
        ).json();
        tsEx = les.lesson.exercises.find((e) => e.type === 'code' && e.language === 'ts');
        if (tsEx) break outerTs;
      }
    }
  }
  check('found a TypeScript code exercise', Boolean(tsEx));
  if (tsEx) {
    const sol = await (
      await fetch(`${BASE}/api/reveal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exerciseId: tsEx.id }),
      })
    ).json();
    const r = await (
      await fetch(`${BASE}/api/grade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exerciseId: tsEx.id, code: sol.solution }),
      })
    ).json();
    check('TS exercise grades end to end', r.pass === true, JSON.stringify(r.results?.slice(0, 2)));
  }

  // 404 paths
  const miss = await fetch(`${BASE}/api/lessons/nope/nope/nope`);
  check('missing lesson → 404', miss.status === 404);
  const missEx = await fetch(`${BASE}/api/grade`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ exerciseId: 'nope/nope/nope/nope', code: 'x' }),
  });
  check('missing exercise grade → 404', missEx.status === 404);

  // run endpoint
  const run = await (
    await fetch(`${BASE}/api/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'console.log(21 * 2)', language: 'js' }),
    })
  ).json();
  check('playground run works', run.stdout.trim() === '42', JSON.stringify(run));

  const stats = await (await fetch(`${BASE}/api/stats`)).json();
  check('stats endpoint works', typeof stats.totalXp === 'number' && typeof stats.bestStreak === 'number');

  const activity = await (await fetch(`${BASE}/api/activity`)).json();
  check('activity covers every course', activity.courses?.length === courses.length && activity.totals.solved >= 1, JSON.stringify(activity.totals));
  const badges = await (await fetch(`${BASE}/api/achievements`)).json();
  check('achievements derived from progress', badges.find((b) => b.id === 'first-solve')?.earned === true);
  const daily = await (await fetch(`${BASE}/api/practice?mode=daily&count=10`)).json();
  check('daily review returns tagged items', Array.isArray(daily.items) && daily.items.every((i) => i.reason === 'review' || i.reason === 'refresh'));
  const practice = await (await fetch(`${BASE}/api/practice?mode=unsolved&count=5`)).json();
  check('practice set returns stripped exercises', practice.items.length === 5 &&
    practice.items.every((i) => !('solution' in i.exercise) && !('answerIndex' in i.exercise) && !('expected' in i.exercise) && !('tests' in i.exercise)));

  // ---- Wave C: Today, daily queue, onboarding, path choice, search, progress views, exports ----
  const postJson = (url, body) => fetch(`${BASE}${url}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const today = await (await fetch(`${BASE}/api/today`)).json();
  check('today returns the queue, grouped reviews and the next lesson', typeof today.queue?.progress === 'number' && Array.isArray(today.reviews) &&
    today.reviews.every((group) => Array.isArray(group.covers) && group.covers.length > 0) && 'next' in today && typeof today.onboarding === 'object');
  check('reviews are counted once per task', new Set(today.reviews.map((group) => group.exerciseId)).size === today.reviews.length && today.queue.reviewsDue === today.reviews.length);
  const goalRes = await (await postJson('/api/daily-goal', { newCount: 5 })).json();
  check('daily goal is a new-exercise count on top of the review queue', goalRes.dailyNew === 5 && goalRes.queue?.newTarget === 5);
  check('daily goal rejects other counts', (await postJson('/api/daily-goal', { newCount: 7 })).status === 400);
  const onboarding = await (await postJson('/api/onboarding', { pathId: 'job-ready', experience: 'some', minutesPerDay: 30 })).json();
  check('onboarding stores the plan and offers placement courses', onboarding.pathId === 'job-ready' && Array.isArray(onboarding.placement) && onboarding.placement.length > 0);
  const chosen = await (await fetch(`${BASE}/api/path`)).json();
  check('chosen path is stored on the server', chosen.chosenPathId === 'job-ready' && typeof chosen.paths[0].lessonsTotal === 'number');
  const defaults = await (await fetch(`${BASE}/api/practice/defaults`)).json();
  check('practice defaults to due reviews or a scoped course, never the whole catalog', defaults.mode === 'daily' || Boolean(defaults.courseId || defaults.courseIds?.length));
  const firstCourse = courses[0];
  const checkSet = await (await fetch(`${BASE}/api/practice?mode=check&courseId=${firstCourse.id}`)).json();
  const perLesson = new Map();
  for (const item of checkSet.items) perLesson.set(item.lessonTitle, (perLesson.get(item.lessonTitle) ?? 0) + 1);
  check('skill check asks up to two probes per lesson', checkSet.items.length > 0 && [...perLesson.values()].every((n) => n <= 2) && [...perLesson.values()].some((n) => n === 2));
  const search = await (await fetch(`${BASE}/api/search?q=${encodeURIComponent(firstCourse.title)}`)).json();
  check('search returns the course first', search[0]?.kind === 'course' && search[0]?.title === firstCourse.title, JSON.stringify(search.slice(0, 2)));
  const sitemap = await (await fetch(`${BASE}/api/search?q=map`)).json();
  check('search matches on word boundaries', sitemap.length > 0 && sitemap.every((r) => !/sitemap/i.test(r.title) || /\bmap/i.test(`${r.title} ${r.excerpt}`)));
  const detail = await (await fetch(`${BASE}/api/courses/${firstCourse.id}`)).json();
  const firstLesson = detail.modules.find((mod) => !mod.lab).lessons[0];
  check('course detail reports lesson completion and the lab as extras', typeof firstLesson.complete === 'boolean' && detail.modules.some((mod) => mod.lab === true) && typeof detail.lessonsTotal === 'number');
  const lessonC = await (await fetch(`${BASE}/api/lessons/${firstCourse.id}/${detail.modules[0].id}/${firstLesson.id}`)).json();
  check('lesson payload carries completion, Quick recall and pre-test probes', typeof lessonC.complete === 'boolean' && Array.isArray(lessonC.lesson.recall) && Array.isArray(lessonC.lesson.pretest) &&
    lessonC.lesson.recall.every((ex) => (ex.id.includes('/practice-lab/') || typeof ex.recallOf?.id === 'string') && !('blanks' in ex) && !('bugLines' in ex)));
  const map = await (await fetch(`${BASE}/api/mastery-map?course=${firstCourse.id}`)).json();
  check('mastery map lists modules × lessons with a state per cell', map.modules?.length > 0 && map.modules.every((mod) => mod.lessons.every((cell) => typeof cell.state === 'string')));
  const week = await (await fetch(`${BASE}/api/week`)).json();
  check('weekly review covers seven days', week.days?.length === 7 && typeof week.totals?.reviewsCleared === 'number');
  const anki = await fetch(`${BASE}/api/export/anki?course=${firstCourse.id}`);
  const ankiText = await anki.text();
  check('Anki export is tab-separated text with a header', anki.status === 200 && ankiText.startsWith('#separator:tab') && ankiText.split('\n').slice(3).filter(Boolean).every((line) => line.split('\t').length === 3));
  check('session log accepts a timed session', (await postJson('/api/practice/sessions', { mode: 'unsolved', timed: true, limitSeconds: 300, items: [{ exerciseId: pub?.id ?? quizEx?.id, ms: 4200, outcome: 'passed' }] })).status === 201);
  check('restore refuses an unknown backup', (await postJson('/api/backups/restore', { name: 'nope.db' })).status === 400);

  // Wave 17: dismissals live on the server; a skipped pre-test stays skipped.
  const lessonKey = `${firstCourse.id}/${detail.modules[0].id}/${firstLesson.id}`;
  const dismissed = await (await postJson('/api/dismissals', { pretest: [lessonKey, 'no/such/lesson'], placement: [firstCourse.id] })).json();
  check('dismissals are stored and unknown keys dropped', dismissed.pretest.includes(lessonKey) && !dismissed.pretest.includes('no/such/lesson') && dismissed.placement.includes(firstCourse.id));
  const lessonD = await (await fetch(`${BASE}/api/lessons/${lessonKey}`)).json();
  check('a dismissed pre-test is not served again', lessonD.pretestDismissed === true && lessonD.lesson.pretest.length === 0);
  check('dismissals reject a bad body', (await postJson('/api/dismissals', { pretest: 'x' })).status === 400);
  const todayD = await (await fetch(`${BASE}/api/today`)).json();
  check('Today reports placement dismissals from the server', Array.isArray(todayD.placementDone) && todayD.placementDone.includes(firstCourse.id));

  // Wave 17: project workspace.
  const projects = await (await fetch(`${BASE}/api/workspaces`)).json();
  check('project workspaces are listed', Array.isArray(projects) && projects.some((p) => p.id === 'task-api') && projects.every((p) => p.accepted === 0));
  const project = await (await fetch(`${BASE}/api/workspaces/task-api`)).json();
  check('workspace view carries files and visible tests, never hidden ones', Object.keys(project.files ?? {}).length > 0 && project.milestones?.[0]?.hiddenCount > 0 && !JSON.stringify(project).includes('hidden.test'));
  const putBad = await fetch(`${BASE}/api/workspaces/task-api/files`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ files: { 'test/x.test.js': '' } }) });
  check('workspace refuses files under test/', putBad.status === 400);
  const locked = await postJson('/api/workspaces/task-api/run', { milestoneId: project.milestones[1].id, files: project.files });
  check('workspace milestones run in order', locked.status === 400);
  const starterRun = await (await postJson('/api/workspaces/task-api/run', { milestoneId: project.milestones[0].id, files: project.files })).json();
  check('the starter fails milestone 1 and hidden failures carry no message', starterRun.pass === false && starterRun.results.some((r) => r.hidden) && starterRun.results.filter((r) => r.hidden).every((r) => r.message === undefined), JSON.stringify(starterRun.results?.slice(0, 2)));
  const zipRes = await fetch(`${BASE}/api/workspaces/task-api/export`);
  const zipBytes = Buffer.from(await zipRes.arrayBuffer());
  check('workspace export is a zip', zipRes.status === 200 && zipBytes.readUInt32LE(0) === 0x04034b50 && /zip/.test(zipRes.headers.get('content-type') ?? ''));
  check('unknown workspace → 404', (await fetch(`${BASE}/api/workspaces/nope`)).status === 404);

  console.log(failures === 0 ? '\nSMOKE PASS' : `\nSMOKE FAIL (${failures})`);
} catch (err) {
  console.error('SMOKE CRASH:', err);
  failures++;
} finally {
  server.kill();
  // Give Windows a beat to release the DB file before cleanup
  setTimeout(() => {
    try {
      fs.rmSync(dataDir, { recursive: true, force: true });
    } catch {}
    process.exit(failures ? 1 : 0);
  }, 500);
}
