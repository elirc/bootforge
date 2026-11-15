// Seeds content/concept-overlay.json (wave 16, F1). Deterministic and re-runnable:
//   node tools/concept-overlay.mjs [--write] [--samples] [--report <file>]
// Without --write it only prints the per-idea table. Hand-check exclusions live in EXCLUDE below; add one line per
// false positive ("<concept id> <exercise id>") and re-run. Re-running regenerates the whole file.
// Reads content/build + content/retired.json + shared/key-ideas.ts taughtIn lessons; writes the overlay only with --write.
// Selection per idea: regex over title/prompt/options/code (explanation alone never qualifies, except inside the
// taughtIn module), optional `also` regex the full text must match, self-assessed formats excluded, at most
// MAX_PER_IDEA carriers, at most MAX_ADDS concept ids added per exercise, taughtIn lesson first, then spread
// round-robin over courses in course order.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const reportArg = process.argv.indexOf('--report');
const REPORT = reportArg > 0 ? process.argv[reportArg + 1] : null;
const WRITE = process.argv.includes('--write');
const SAMPLES = process.argv.includes('--samples');
const MAX_PER_IDEA = 40;
const MAX_ADDS = 2;

const retired = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'content/retired.json'), 'utf8')).map((x) => (typeof x === 'string' ? x : x.id)));
const registry = fs.readFileSync(path.join(ROOT, 'shared/key-ideas.ts'), 'utf8');
const taughtIn = new Map();
for (const m of registry.matchAll(/\{ id: "([^"]+)", title: "[^"]*", taughtIn: "([^"]+)",(?! sharedFrom)/g)) if (!taughtIn.has(m[1])) taughtIn.set(m[1], m[2]);

const courses = fs.readdirSync(path.join(ROOT, 'content/build')).filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'content/build', f), 'utf8'))).sort((a, b) => a.order - b.order);
const exercises = [];
for (const c of courses) for (const m of c.modules) for (const l of m.lessons) for (const ex of l.exercises) {
  if (retired.has(ex.id)) continue;
  exercises.push({ ex, course: c.id, order: c.order, module: `${c.id}/${m.id}`, lesson: `${c.id}/${m.id}/${l.id}`, lab: m.id === 'practice-lab' });
}
const selfAssessed = (ex) => (ex.type === 'flashcard' && !ex.accept?.length) || ex.type === 'written' || ex.type === 'interview' || ex.type === 'calibrate';
const lc = (v) => (Array.isArray(v) ? v.join('\n') : String(v ?? '')).toLowerCase();
const codeText = (ex) => lc([ex.code, ex.type === 'code' || ex.type === 'spot' ? ex.solution : '', ex.template, ex.lines, ex.starter, ex.diff].filter(Boolean).join('\n'));
const promptText = (ex) => lc([ex.prompt, ex.options, ex.pairs?.map((p) => `${p.left} ${p.right}`), ex.steps?.map((s) => `${s.text} ${s.question ?? ''} ${(s.options ?? []).join(' ')}`), ex.back].filter(Boolean).flat().join('\n'));
const fullText = (ex) => `${lc(ex.title)}\n${promptText(ex)}\n${codeText(ex)}\n${lc(ex.explanation)}\n${lc(ex.solution)}`;

// Tightened retag queries (from reviewC's proposal; see the report for what changed and why).
const IDEAS = {
  'async-error-handling': { re: /unhandled ?(promise )?rejection|promise\.all(settled)?`?[\s\S]{0,120}(reject|fail)|(forgot|forgetting|missing) (the |an )?`?await|floating promise|fail-fast|allsettled/ },
  'derived-state': { re: /derived? state|derive[ds]? (it|from|during)|single source of truth|lift(ing)? (the )?state|duplicat(ed|ing) state|compute (it )?during render|redundant state/, also: /react|render|component|usestate|setstate|reducer/ },
  'effect-cleanup': { re: /useeffect[\s\S]{0,400}(return \(\) =>|cleanup|abort|ignore|cancel)|abortcontroller|stale (response|request|result)|out-of-order (response|result)|cleanup function/, also: /useeffect|component|unmount|react|render/ },
  'patch-semantics': { re: /partial update|merge patch|\bpatch\b[\s\S]{0,150}(undefined|absent|omitted|missing field)|absent (field|key)s?[\s\S]{0,60}(leave|keep|unchanged)|null (clears|means clear)/ },
  'lost-updates': { re: /lost update|if-match|\b412\b|precondition failed|optimistic (lock|concurrency)|version (column|mismatch|check)|stale write|and version = /, also: /version|etag|if-match|concurren|lost update|overwrit/ },
  'optimistic-updates': { re: /optimistic(ally)? (update|ui|insert|delete|toggle|add|remove|create)|roll ?back (the )?(ui|list|state|optimistic)|rollback on (failure|error)/ },
  'sort-filter-allowlist': { re: /(sort|order|filter)[\s\S]{0,60}allow-?list|allow-?list[\s\S]{0,60}(sort|column|field)|order by \$\{|sortable (column|field)|unknown sort (field|key|column)/, also: /sort|order by|filter/ },
  'soft-delete': { re: /soft[- ]delet|deleted_at|restore (a|the) deleted|undo (the |a )?delete/ },
  'reading-errors': { re: /stack trace|stack frame|top frame|typeerror: cannot read|read the (error|stack)|error message (says|tells|names)/ },
  'debugging-loop': { re: /\brepro\b|reproduce (the|a|it|this)|reproduction|hypothes[ie]s|\bbisect|minimal (repro|reproduction|case|example)|root cause/ },
  'reading-tests': { re: /read(ing)? the tests? (first|to learn|before)|tests? (as|are) (documentation|the spec)|what (does|do) (this|these) tests? (tell|say|reveal|pin|promise)|only (this|the) test/, noCode: true },
  'focus-management': { re: /focus (management|trap|order|ring|moves|returns|back)|tabindex|keyboard (user|access|navigation|only|support|focus)|\.focus\(\)|focus-visible|move focus/ },
  'server-state-cache': { re: /refetch|stale-while-revalidate|server state|query key|query cache|invalidate (the |a )?(quer|list|cache entr)|usequery/, also: /client|react|component|\bui\b|browser|screen/ },
  'url-state': { re: /usesearchparams|search ?params[\s\S]{0,80}(state|filter|page|share|sort)|query string[\s\S]{0,80}(state|filter|page|share|sort)|deep link|url (as|is) (the )?(state|source)|shareable url|bookmark|url state|back button/, also: /filter|share|bookmark|back|history|router|location|page|sort|tab/, noCode: true },
  'password-storage': { re: /scrypt|bcrypt|argon2|pbkdf2|timingsafeequal|password hash|hash(ing|es|ed)? (the |a )?password|salted hash|sha-?256[\s\S]{0,40}password/, also: /password/ },
  'cookie-security': { re: /httponly|samesite|\bcsrf\b|set-cookie|session fixation|secure cookie/ },
  'indexing': { re: /create (unique )?index|explain (query plan|analyze)|full (table )?scan|composite index|covering index|\bindex(es)? (on|for) (the )?\w+ column|use an index|query plan/ },
  'llm-output-validation': { re: /prompt injection|structured output|model output|validate the (model|llm)|json schema|untrusted (model|llm)|llm output/, also: /model|llm|prompt|completion/ },
  'regression-tests': { re: /regression test|failing test|test that fails|red[ ,]+green|write a test that (fails|reproduces)|reproduce (it|the bug) in a test|fails on the (original|old) (bug|code)/, noCode: true },
  'test-doubles': { re: /\bmock(s|ed|ing)?\b|\bstub(s|bed)?\b|\bspy\b|\bspies\b|test double|\bfake (clock|timer|server|repo|repository|store|db|database|mailer|client)/, also: /test/ },
  'verify-ai-output': { re: /hallucinat|ai[- ](generated|assistant|suggest|written)|assistant('s)? (code|suggestion|output|diff|claim)|generated (code|diff|test)|copilot|the model (claims|says|suggest)/ },
  'time-zones': { re: /time ?zones?\b|timezone|\biana\b|daylight saving|\bdst\b|utc (offset|midnight|day|date|instant)|in utc\b|local (time|date|midnight)|to utc\b/, noCode: true },
  'money-rounding': { re: /\bcents\b|0\.1 ?\+ ?0\.2|floating[- ]point (error|rounding|math|arithmetic|money)|minor units|tofixed|round(ing)? (money|currency|totals?)|integer (cents|money)|\bcurrency\b/, also: /\bcents?\b|money|price|amount|total|\bcurrency\b|0\.1/ },
  'layering': { re: /repository (pattern|layer)|service layer|data access layer|thin (route|handler|controller)s?|routes?, services? and repositor|handlers? (stay|stays|kept|are) thin|business (rules|logic) (in|out of|inside) the (handler|route)/, noCode: true },
  'requirements-first': { re: /clarifying question|clarify (the )?requirements|functional requirements|non-functional requirements|requirements first|scope (the|it) first/ },
  'trade-offs': { re: /trade-?offs?\b/, noCode: true },
  'n-plus-one': { re: /\bn ?\+ ?1 (quer|problem|pattern|select)|\bn\+1\b|one query per (row|item|record|post|user|order)|query per row|dataloader|batch(ed|ing)? (the )?(queries|loads|lookups)/, noCode: true },
};

const MERGE = {
  validation: 'regex-basics', 'request-validation': 'crud-validation',
  'structured-logging': 'observability', alerting: 'observability', percentiles: 'observability', tracing: 'observability',
  'circuit-breaker': 'reliability', outbox: 'delivery-semantics', complexity: 'big-o', 'consistent-hashing': 'partitioning', 'job-queues': 'background-jobs',
};
// Hand-check exclusions (false positives found reading the samples).
const EXCLUDE = new Set([
 "reading-tests crud-updates/json-patch/json-patch-ops/quiz-test-op",
 "layering production-architecture/fault-isolation/cells/worked-cell-design",
 "layering crud-lists/row-edits/undo-delete/restore-response",
 "layering crud-relations/many-to-many/set-sync/my-teams-with-counts",
 "url-state errors-modules/errors/defensive-coding/quiz-throw-or-default",
 "url-state api-integrations/practice-lab/worked-examples/worked-lab-client",
 "n-plus-one engineering-practice/practice-lab/fill-in/fill-capacity",
 "regression-tests deployment-ops/practice-lab/spot-the-bug/spot-missing-need",
 "regression-tests ai-assisted-dev/steering/restart-or-patch/match-signal-response",
 "money-rounding debugging-craft/logging-bisection/logging-strategies/worked-bracketing",
 "money-rounding architecture-evolution/strangler/strangler-routing/acl-translate",
 "soft-delete http-rest/http/methods-and-semantics/quiz-delete-twice",
 "patch-semantics api-integrations/client-design/transport-seam/api-client",
 "patch-semantics read-ts/typed-crud/mappers/spot-date-identity",
 "optimistic-updates data-access/orm-concepts/unit-of-work/match-uow-terms",
 "optimistic-updates project-expenses/ui-state/expense-reducer/worked-reducer-added",
 "password-storage llm-features/trust-boundaries/output-handling/spot-sql-from-model",
 "password-storage auth-flows/account-tokens/remember-me/quiz-remember-cookie",
 "cookie-security project-task-api/handlers/create-read/worked-create-handler",
 "cookie-security dom-browser/practice-lab/worked-examples/worked-cross-tab-logout",
 "cookie-security interview-concepts/practice-lab/worked-examples/worked-cors-preflight",
 "indexing engineering-practice/practice-lab/matching/match-project-evidence",
 "llm-output-validation ai-assisted-dev/practice-lab/matching/match-lab-terms",
 "verify-ai-output ts-basics/unions-narrowing/literal-types-and-enums/quiz-enum-keyword",
 "test-doubles functions-deep/applied-patterns/pure-functions/quiz-why-testable",
 "requirements-first design-follow-ups/scale/growth-stages/delta-for",
 "requirements-first ai-assisted-dev/steering/restart-or-patch/quiz-loop-signal",
 "debugging-loop design-follow-ups/change/testing-a-design/quiz-senior-testing",
 "reading-errors errors-modules/errors/validation-patterns/quiz-result-shape",
 "server-state-cache crud-lists/list-states/view-states/match-view-states",
 "async-error-handling client-state/server-cache/query-cache/swr-cache"
]);

const merged = (skills) => [...new Set(skills.map((id) => MERGE[id] ?? id))];
const adds = new Map(); // exercise id -> concept ids
const report = [];
const before = new Map();
for (const { ex } of exercises) for (const id of merged(ex.skills ?? [])) before.set(id, (before.get(id) ?? 0) + 1);
for (const [idea, conf] of Object.entries(IDEAS)) {
  const home = taughtIn.get(idea) ?? '';
  const homeModule = home.split('/').slice(0, 2).join('/');
  const homeCourse = home.split('/')[0];
  const cands = [];
  for (const item of exercises) {
    const { ex } = item;
    if (selfAssessed(ex) || EXCLUDE.has(`${idea} ${ex.id}`)) continue;
    if ((ex.skills ?? []).includes(idea)) continue;
    const title = conf.re.test(lc(ex.title)), prompt = conf.re.test(promptText(ex)), code = !conf.noCode && conf.re.test(codeText(ex));
    const weak = !title && !prompt && !code && !conf.noCode && conf.re.test(fullText(ex));
    const inModule = item.module === homeModule;
    if (!(title || prompt || code || (weak && inModule))) continue;
    if (conf.also && !conf.also.test(fullText(ex))) continue;
    const score = (title ? 4 : 0) + (prompt ? 3 : 0) + (code ? 2 : 0) + (item.lesson === home ? 6 : inModule ? 3 : item.course === homeCourse ? 1 : 0) +
      (['code', 'output', 'fill', 'parsons'].includes(ex.type) ? 1 : 0);
    cands.push({ ...item, score, where: [title && 'title', prompt && 'prompt', code && 'code', weak && 'expl'].filter(Boolean).join('+') });
  }
  cands.sort((a, b) => b.score - a.score || a.order - b.order || a.ex.id.localeCompare(b.ex.id));
  const room = (c) => (adds.get(c.ex.id)?.length ?? 0) < MAX_ADDS;
  const picked = [];
  for (const c of cands) if (c.lesson === home && picked.length < 8 && room(c)) picked.push(c);
  const byCourse = new Map();
  for (const c of cands) if (!picked.includes(c)) { if (!byCourse.has(c.course)) byCourse.set(c.course, []); byCourse.get(c.course).push(c); }
  const queues = [...byCourse.values()].sort((a, b) => a[0].order - b[0].order);
  for (let round = 0; picked.length < MAX_PER_IDEA && queues.some((q) => q.length); round++) {
    for (const q of queues) {
      while (q.length && !room(q[0])) q.shift();
      // Only strong matches beyond the first two per course.
      if (q.length && (round < 2 || q[0].score >= 3)) picked.push(q.shift());
      else if (q.length && round >= 2) q.shift();
      if (picked.length >= MAX_PER_IDEA) break;
    }
  }
  for (const c of picked) { if (!adds.has(c.ex.id)) adds.set(c.ex.id, []); adds.get(c.ex.id).push(idea); }
  report.push({ idea, home, candidates: cands.length, picked, courses: new Set(picked.map((c) => c.course)).size });
}

// S2: `debugging` is a format tag on spot exercises; drop it where the spot carries a real concept id.
const remove = {};
for (const { ex } of exercises) {
  const skills = merged(ex.skills ?? []);
  if (ex.type !== 'spot' || !skills.includes('debugging')) continue;
  const concepts = skills.slice(1).filter((id) => !id.includes('/') && id !== 'debugging');
  if (concepts.length || adds.has(ex.id)) remove[ex.id] = ['debugging'];
}

const sortObj = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
const overlay = {
  about: 'Concept-id overlay applied to exercise.skills at load (server/content.ts). add: extra concept ids; remove: ids to drop; merge: old id -> new id everywhere. skills[0] (the module skill) is never touched. Seeded by tools/concept-overlay.mjs; see content/CONTENT_GUIDE.md "Key ideas and the concept overlay".',
  merge: sortObj(MERGE),
  add: sortObj(Object.fromEntries([...adds].map(([id, list]) => [id, [...list].sort()]))),
  remove: sortObj(remove),
};
if (WRITE) fs.writeFileSync(path.join(ROOT, 'content/concept-overlay.json'), `${JSON.stringify(overlay, null, 1)}\n`);

const after = new Map(before);
for (const [, list] of adds) for (const id of list) after.set(id, (after.get(id) ?? 0) + 1);
for (const [id] of Object.entries(remove)) after.set('debugging', after.get('debugging') - 1);
const lines = [];
lines.push(`adds: ${adds.size} exercises, ${[...adds.values()].reduce((s, l) => s + l.length, 0)} concept tags; remove debugging: ${Object.keys(remove).length}; merges: ${Object.keys(MERGE).length}`);
lines.push('| idea | taughtIn | candidates | before | after | courses | in taughtIn lesson |');
lines.push('|---|---|---|---|---|---|---|');
for (const r of report) lines.push(`| ${r.idea} | ${r.home} | ${r.candidates} | ${before.get(r.idea) ?? 0} | ${after.get(r.idea) ?? 0} | ${r.courses} | ${r.picked.filter((c) => c.lesson === r.home).length} |`);
for (const id of [...new Set(Object.values(MERGE))]) lines.push(`merge target ${id}: ${after.get(id)}`);
lines.push(`debugging: ${before.get('debugging')} -> ${after.get('debugging')}`);
if (SAMPLES) for (const r of report) {
  lines.push(`\n## ${r.idea} (${r.picked.length})`);
  const step = Math.max(1, Math.floor(r.picked.length / 10));
  for (let i = 0; i < r.picked.length && i / step < 10; i += step) {
    const c = r.picked[i];
    lines.push(`- [${c.where}] ${c.ex.id} (${c.ex.type}) ${c.ex.title} :: ${c.ex.prompt.replace(/\s+/g, ' ').slice(0, 150)}`);
  }
}
if (REPORT) fs.writeFileSync(REPORT, lines.join('\n'));
console.log(lines.slice(0, 40).join('\n'));
