// End-to-end smoke test: boots the real server on a scratch port with a scratch DB,
// walks the API, grades a right and a wrong submission, checks XP.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const PORT = 8921;
const BASE = `http://localhost:${PORT}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-smoke-'));

const server = spawn(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  ['tsx', 'server/index.ts'],
  {
    env: { ...process.env, PORT: String(PORT), BOOTFORGE_DATA: dataDir },
    stdio: 'pipe',
    shell: process.platform === 'win32',
  }
);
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
  check('exercises loaded', health.exercises > 0, JSON.stringify(health));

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
  }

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
  check('stats endpoint works', typeof stats.totalXp === 'number');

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
