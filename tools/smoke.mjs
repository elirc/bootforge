// End-to-end smoke test: boots the real server on a scratch port with a scratch DB,
// walks the API, grades a right and a wrong submission, checks XP.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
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
let expectedExercises = 0;
for (const f of fs.readdirSync(buildDir).filter((f) => f.endsWith('.json'))) {
  const course = JSON.parse(fs.readFileSync(path.join(buildDir, f), 'utf8'));
  for (const m of course.modules) for (const l of m.lessons) expectedExercises += l.exercises.length;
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
    // The studied item is scheduled. After a revealed (assisted) pass, an item with a `reviewOf` twin is served by
    // the twin; without one it is a re-code of the same exercise from a blank editor.
    const item = [...learning.reviews, ...(learning.upcomingReviews ?? [])].find((review) => review.sourceExerciseId === pub.id);
    const hasTwin = updatedLesson.lesson.exercises.some((e) => e.reviewOf === pub.id && e.type === pub.type);
    check('a review item is scheduled for the solved exercise', Boolean(item), JSON.stringify(learning.upcomingReviews?.slice(0, 2)));
    check(hasTwin ? 'the assisted item is served by its review twin' : 'the item without a twin is a re-code of itself',
      Boolean(item) && (hasTwin ? item.exerciseId !== pub.id : item.mode === 'recode' && item.exerciseId === pub.id), JSON.stringify(item));
    if (pub.tier === 'core') {
      // The pass was assisted (reveal), so it waits in the redo queue from the next local day. Move this scratch
      // database's submissions of it back one day instead of waiting.
      const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
      const scratchDb = new DatabaseSync(path.join(dataDir, 'progress.db'));
      try {
        scratchDb.prepare('UPDATE submissions SET submitted_at = ? WHERE exercise_id = ?').run(new Date(Date.now() - 86400000).toISOString(), pub.id);
      } finally { scratchDb.close(); }
      const nextDay = await (await fetch(`${BASE}/api/learning`)).json();
      check('the revealed core exercise is in the redo queue the next day', (nextDay.redo ?? []).some((entry) => entry.exerciseId === pub.id), JSON.stringify(nextDay.redo));
    }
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
  // Archived courses appear in activity only once the learner has worked in them.
  const onPath = courses.filter((c) => !c.archived).length;
  check('activity covers every course on the path', activity.courses?.length >= onPath && activity.courses.length <= courses.length && activity.totals.solved >= 1, JSON.stringify(activity.totals));
  const badges = await (await fetch(`${BASE}/api/achievements`)).json();
  check('achievements derived from progress', badges.find((b) => b.id === 'first-solve')?.earned === true);
  const daily = await (await fetch(`${BASE}/api/practice?mode=daily&count=10`)).json();
  // Daily review: due reviews, cards and redo items (the revealed exercise above is a redo by now), then refreshes.
  check('daily review returns tagged items', Array.isArray(daily.items) && daily.items.every((i) => ['review', 'card', 'redo', 'refresh'].includes(i.reason)), JSON.stringify(daily.items?.map((i) => i.reason)));
  const practice = await (await fetch(`${BASE}/api/practice?mode=unsolved&count=5`)).json();
  check('practice set returns stripped exercises', practice.items.length === 5 &&
    practice.items.every((i) => !('solution' in i.exercise) && !('answerIndex' in i.exercise) && !('expected' in i.exercise) && !('tests' in i.exercise)));

  // k4: the module checkpoint of the first module (with key ideas) of the first course that has an ideas file. Its
  // lessons are marked solved in this scratch database, then the route must serve the set (5 items; 6 when the module
  // has 5 or more priority-1 ideas) and a run must start, take a graded answer with its origin and finish.
  let ideaView = null;
  for (const c of courses.filter((x) => !x.archived)) {
    const view = await (await fetch(`${BASE}/api/key-ideas/${c.id}`)).json();
    if (view.modules?.length) { ideaView = view; break; }
  }
  check('a course with a key-ideas file exists', Boolean(ideaView));
  if (ideaView) {
    const mod = ideaView.modules[0];
    const locked = await (await fetch(`${BASE}/api/checkpoint/${ideaView.courseId}/${mod.id}`)).json();
    const detail = await (await fetch(`${BASE}/api/courses/${ideaView.courseId}`)).json();
    const lessons = detail.modules.find((x) => x.id === mod.id).lessons;
    const ids = [];
    for (const lesson of lessons) {
      const les = await (await fetch(`${BASE}/api/lessons/${ideaView.courseId}/${mod.id}/${lesson.id}`)).json();
      ids.push(...les.lesson.exercises.map((e) => e.id));
    }
    const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
    const scratchDb = new DatabaseSync(path.join(dataDir, 'progress.db'));
    try {
      const at = new Date(Date.now() - 2 * 86400000).toISOString();
      const put = scratchDb.prepare("INSERT INTO progress (exercise_id, status, attempts, solved_at, mastery, first_try) VALUES (?, 'solved', 1, ?, 'independent', 1) ON CONFLICT(exercise_id) DO UPDATE SET status = 'solved', solved_at = excluded.solved_at");
      for (const id of ids) put.run(id, at);
    } finally { scratchDb.close(); }
    const res = await fetch(`${BASE}/api/checkpoint/${ideaView.courseId}/${mod.id}`);
    const set = await res.json();
    const expected = mod.ideas.filter((i) => i.priority === 1).length >= 5 ? 6 : 5;
    check(`checkpoint ${ideaView.courseId}/${mod.id}: locked before, ${expected} items after its lessons are solved`,
      locked.available === false && res.status === 200 && set.available === true && set.items?.length === expected, JSON.stringify({ locked: locked.reason, status: res.status, available: set.available, reason: set.reason, n: set.items?.length }));
    const started = await fetch(`${BASE}/api/generated-runs`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'checkpoint', courseId: ideaView.courseId, moduleId: mod.id }) });
    const run = await started.json();
    const quizItem = run.set?.items?.find((item) => item.mode === 'check');
    let graded = true;
    if (quizItem) {
      const g = await fetch(`${BASE}/api/grade-quiz`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ exerciseId: quizItem.exerciseId, answerIndex: 0, context: 'review', origin: `run:${run.runId}` }) });
      graded = g.status === 200 || g.status === 400; // a non-quiz check type answers 400 here; the run still finishes
    }
    const finished = await fetch(`${BASE}/api/generated-runs/${run.runId}/finish`, { method: 'POST' });
    const result = await finished.json();
    check('a checkpoint run starts, takes a graded answer and finishes with a server score',
      started.status === 200 && Number.isInteger(run.runId) && graded && finished.status === 200 && result.total === expected && typeof result.passed === 'boolean' && Array.isArray(result.revisit),
      JSON.stringify({ start: started.status, finish: finished.status, result }));
    const session = await (await fetch(`${BASE}/api/session`)).json();
    check('the daily session answers with at most one generated set', session && (session.generated === undefined || typeof session.generated.url === 'string'), JSON.stringify(session.generated));
  }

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
