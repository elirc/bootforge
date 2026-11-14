// Item analytics report (review D, R17): flags exercises that almost always or almost never pass on the first try.
//
//   npx tsx tools/item-report.mjs [--course <id>] [--min 10] [--high 0.95] [--low 0.15] [--json]
//   node tools/item-report.mjs --url http://127.0.0.1:8020 [...]     read a running server's GET /api/item-stats
//
// Without --url it imports server/analytics.ts (needs tsx) and reads the database in BOOTFORGE_DATA (default data/),
// read-only. BootForge has one learner, so a "learner" is an OCCASION: the first contact with an item on one day
// (see server/analytics.ts). An item is flagged once it has at least --min occasions and a first-try rate above
// --high (too easy: a free point, or the answer leaks) or below --low (too hard, or the prompt or tests are wrong).
// With one learner, few items reach 10 occasions for months; --min 3 gives an early, noisier signal, and the
// per-course table (all occasions pooled) is meaningful sooner.
const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const minOccasions = Number(opt('--min', 10));
const high = Number(opt('--high', 0.95));
const low = Number(opt('--low', 0.15));
const course = opt('--course');
const url = opt('--url');

async function load() {
  if (url) {
    const res = await fetch(`${url.replace(/\/$/, '')}/api/item-stats${course ? `?course=${encodeURIComponent(course)}` : ''}`);
    if (!res.ok) throw new Error(`GET /api/item-stats: HTTP ${res.status}`);
    return res.json();
  }
  let analytics;
  try {
    const content = await import('../server/content.ts');
    content.loadContent?.();
    analytics = await import('../server/analytics.ts');
  } catch (err) {
    console.error(`Could not load server/analytics.ts (${String(err?.message ?? err).split('\n')[0]}).\nRun with tsx: npx tsx tools/item-report.mjs, or point --url at a running server.`);
    process.exit(2);
  }
  return analytics.itemStats({ courseId: course });
}

const report = await load();
const items = report.items ?? [];
const flagged = items
  .filter((i) => i.occasions >= minOccasions && i.firstTryRate !== null && (i.firstTryRate > high || i.firstTryRate < low))
  .map((i) => ({ ...i, flag: i.firstTryRate > high ? 'too-easy' : 'too-hard' }));

if (args.includes('--json')) {
  console.log(JSON.stringify({ method: report.method, minOccasions, high, low, totals: report.totals, flagged }, null, 1));
} else {
  const pct = (x) => (x === null || x === undefined ? '  -' : `${String(Math.round(100 * x)).padStart(3)}%`);
  console.log(`Item analytics${course ? ` for ${course}` : ''}: ${items.length} items, ${report.totals?.attempts ?? 0} submissions, ${report.totals?.occasions ?? 0} occasions, first-try ${pct(report.totals?.firstTryRate)}`);
  console.log(`Method: ${report.method}`);
  const byCourse = new Map();
  for (const i of items) {
    const c = byCourse.get(i.courseId) ?? { items: 0, occasions: 0, first: 0, hints: 0, reveals: 0 };
    c.items++; c.occasions += i.occasions; c.first += i.firstTryPasses; c.hints += i.hintsUsed; c.reveals += Number(i.revealed);
    byCourse.set(i.courseId, c);
  }
  if (byCourse.size) {
    console.log('\ncourse                          items occasions first-try hints reveals');
    for (const [id, c] of [...byCourse].sort(([a], [b]) => a.localeCompare(b)))
      console.log(`${id.padEnd(31)} ${String(c.items).padStart(5)} ${String(c.occasions).padStart(9)} ${pct(c.occasions ? c.first / c.occasions : null).padStart(9)} ${String(c.hints).padStart(5)} ${String(c.reveals).padStart(7)}`);
  }
  console.log(`\nFlagged (>= ${minOccasions} occasions, first-try > ${Math.round(high * 100)}% or < ${Math.round(low * 100)}%): ${flagged.length}`);
  for (const i of flagged) console.log(`  ${i.flag.padEnd(8)} ${pct(i.firstTryRate)} over ${i.occasions} occasions, median ${i.medianAttemptsToPass ?? '-'} attempts to pass, ${i.hintsUsed} hints${i.revealed ? ', revealed' : ''}  ${i.exerciseId}`);
  const close = items.filter((i) => i.occasions > 0 && i.occasions < minOccasions).length;
  if (!flagged.length && close) console.log(`  (${close} items have fewer than ${minOccasions} occasions; try --min 3 for an early signal)`);
}
