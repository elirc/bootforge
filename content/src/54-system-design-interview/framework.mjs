import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_sdi.mjs';

const M = 'framework';

// ---------- build-time references ----------
const PLAN = [
  { phase: 'requirements', minutes: 5 },
  { phase: 'estimates', minutes: 5 },
  { phase: 'api', minutes: 5 },
  { phase: 'data-model', minutes: 5 },
  { phase: 'high-level', minutes: 10 },
  { phase: 'deep-dives', minutes: 10 },
  { phase: 'wrap-up', minutes: 5 },
];

function allocateTimeRef(total, weights) {
  const sum = weights.reduce((s, w) => s + w.weight, 0);
  const rows = weights.map((w, i) => {
    const exact = (total * w.weight) / sum;
    return { phase: w.phase, minutes: Math.floor(exact), frac: exact - Math.floor(exact), i };
  });
  let left = total - rows.reduce((s, r) => s + r.minutes, 0);
  const order = [...rows].sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const r of order) {
    if (left <= 0) break;
    r.minutes += 1;
    left -= 1;
  }
  return rows.map((r) => ({ phase: r.phase, minutes: r.minutes }));
}

function phaseAtRef(schedule, minute) {
  let end = 0;
  for (const s of schedule) {
    end += s.minutes;
    if (minute < end) return s.phase;
  }
  return 'overtime';
}

function cumulativeRef(schedule) {
  let start = 0;
  return schedule.map((s) => {
    const row = { phase: s.phase, start, end: start + s.minutes };
    start += s.minutes;
    return row;
  });
}

function minutesBehindRef(schedule, minute, current) {
  const row = cumulativeRef(schedule).find((r) => r.phase === current);
  if (!row) return null;
  return Math.max(0, minute - row.end);
}

function timeReportRef(schedule, actuals) {
  return schedule.map((s) => {
    const actual = actuals[s.phase] ?? 0;
    const delta = actual - s.minutes;
    return { phase: s.phase, planned: s.minutes, actual, delta, status: delta > 2 ? 'over' : delta < -2 ? 'under' : 'on-time' };
  });
}

const NF_WORDS = ['latency', 'p99', 'p95', 'available', 'availability', 'uptime', 'consistent', 'consistency', 'durable', 'durability', 'throughput', 'per second', 'scale'];
function classifyRef(text) {
  const s = text.toLowerCase();
  return NF_WORDS.some((w) => s.includes(w)) ? 'non-functional' : 'functional';
}

const CATS = ['users', 'scale', 'features', 'reads-writes', 'latency', 'consistency', 'availability', 'retention'];
const coverageRef = (questions) => CATS.filter((c) => !questions.some((q) => q.category === c));

function parseScaleRef(str) {
  const m = String(str).trim().match(/^(\d+(?:\.\d+)?)\s*([kmb]?)(?![a-z])/i);
  if (!m) return null;
  const mult = { '': 1, k: 1e3, m: 1e6, b: 1e9 }[m[2].toLowerCase()];
  return Math.round(Number(m[1]) * mult);
}

function scopeFenceRef(features, mustHave, limit) {
  const inScope = mustHave.filter((f) => features.includes(f));
  for (const f of features) {
    if (inScope.length >= limit) break;
    if (!inScope.includes(f)) inScope.push(f);
  }
  return { inScope, outOfScope: features.filter((f) => !inScope.includes(f)) };
}

// ---------- Lesson 1: phases and time ----------

const phasesTiming = lesson('phases-timing', 'The framework and the clock', `
## Why a framework at all?

A system design interview is a 45-minute conversation about a deliberately vague prompt such as "design a ticketing site". The interviewer is not looking for one correct diagram. They watch **how you get there**: whether you pin down what to build, size it, define interfaces, and then go deep on the hard part while naming trade-offs. Courses 29 to 32 taught the building blocks and the classic case studies. This course is about running the interview.

The standard framework has seven phases. A good default budget for 45 minutes:

| phase | minutes | output on the whiteboard |
|---|---|---|
| requirements | 5 | functional list, non-functional targets, out-of-scope list |
| estimates | 5 | QPS, peak, storage, bandwidth |
| api | 5 | 3 to 6 endpoints with methods and key fields |
| data-model | 5 | tables or documents, keys, the main index |
| high-level | 10 | boxes and arrows for the main read and write paths |
| deep-dives | 10 | one or two hard components in detail |
| wrap-up | 5 | bottlenecks, failure modes, what you would do next |

### Worked example: where am I in the plan?

\`\`\`js
const plan = [{ phase: 'requirements', minutes: 5 }, { phase: 'estimates', minutes: 5 } /* ... */];
function phaseAt(schedule, minute) {
  let end = 0;
  for (const s of schedule) {
    end += s.minutes;              // running end time of this phase
    if (minute < end) return s.phase;
  }
  return 'overtime';
}
phaseAt(plan, 0);   // 'requirements'
phaseAt(plan, 5);   // 'estimates'  (minute 5 is the first minute of phase two)
\`\`\`

Line by line: \`end\` accumulates each phase's length, and the first phase whose end is **after** the current minute is the one you should be in. Using \`<\` instead of \`<=\` matters: at minute 5 the requirements phase is over.

Treat the plan as a compass, not a contract. If the interviewer pulls you into a deep dive early, follow them, but glance at the clock and say out loud what you are skipping.

### Common mistakes

- Drawing boxes in minute two, before you know the read/write ratio or the scale.
- Spending 15 minutes on estimates that never influence a decision.
- Never reaching a deep dive, which is where most of the signal is.
- Running out of time with no wrap-up, so you never mention bottlenecks or failure modes.
`, [
  quiz({
    slug: 'quiz-first-move',
    prompt: 'The interviewer says "Design a ticket booking site." What is your best first move?',
    options: [
      'Ask clarifying questions about users, scale, and which features matter',
      'Draw a load balancer, app servers, and a database',
      'Pick a database and justify it',
      'Start estimating storage for ten years of tickets',
    ],
    answer: 0,
    hints: ['You cannot size or design something you have not defined.'],
    explanation: 'Every later phase depends on the requirements. Estimates need scale, the API needs features, and the design needs the non-functional targets. Two or three minutes of questions saves you from designing the wrong system.',
  }),
  flashcard({
    slug: 'card-seven-phases',
    front: 'Name the seven phases of the interview framework in order.',
    back: 'Requirements, estimates, API, data model, high-level design, deep dives, wrap-up (trade-offs, bottlenecks, next steps).',
    explanation: 'The order follows dependencies: each phase uses what the previous ones produced.',
  }),
  stepsEx({
    slug: 'worked-pastebin-timeline',
    title: 'A 45-minute answer, phase by phase',
    prompt: 'Prompt: "Design a Pastebin." Follow a candidate through the clock and predict each move.',
    steps: [
      { text: '**0 to 5 min, requirements.** The candidate asks: anonymous pastes? expiry? max size? They settle on: create a paste up to 1 MB, read by URL, optional expiry, 5M new pastes a day, reads 10x writes. Syntax highlighting and accounts are out of scope.',
        question: 'What should the next five minutes produce?', options: ['Write and read QPS plus storage per year', 'A class diagram of the Paste object', 'The choice of programming language'], answer: 0 },
      { text: '**5 to 10 min, estimates.** 5M writes a day is about 58 writes per second, so roughly 580 reads per second. At an average of 10 KB per paste, storage is 50 GB a day, about 18 TB a year. That number says "blob storage for bodies, a small database for metadata".',
        question: 'What comes next?', options: ['The API: create and read endpoints', 'Sharding the metadata database by paste id', 'A CDN deep dive'], answer: 0 },
      { text: '**10 to 20 min, API and data model.** \`POST /pastes { body, expiresInDays } -> { key }\` and \`GET /pastes/:key\`. Table \`pastes(key PK, blob_ref, created_at, expires_at)\`, bodies in object storage under their key.',
        question: 'Which part is the natural deep dive for this prompt?', options: ['Generating unique short keys and expiring old pastes', 'Choosing a CSS framework', 'Writing the login flow'], answer: 0 },
      { text: '**20 to 30 min, high-level design**: clients, load balancer, stateless app servers, metadata DB, object store, cache for hot pastes. **30 to 40 min, deep dives**: key generation without collisions, and a lazy plus batch expiry job. **40 to 45 min, wrap-up**: hot paste on the front page (cache plus CDN), what breaks first at 10x, and monitoring. Each phase produced something the next one used.' },
    ],
    hints: ['Each phase feeds the next one.'],
    explanation: 'The framework keeps the answer moving: requirements bound the problem, estimates pick the storage tier, the API and schema make the boxes concrete, and the deep dive goes where the prompt is hard. Time checks at each boundary keep the deep dive from being squeezed out.',
    skills: ['system-design'],
  }),
  fnEx({
    slug: 'phase-at',
    title: 'Which phase should I be in?',
    prompt: 'Export `phaseAt(schedule, minute)`. `schedule` is an array of `{ phase, minutes }` in order, starting at minute 0. Return the name of the phase that contains `minute` (a phase covers `[start, end)`), or `\'overtime\'` when `minute` is at or past the end of the last phase.',
    fn: 'phaseAt',
    cases: [[PLAN, 0], [PLAN, 4], [PLAN, 5], [PLAN, 24], [PLAN, 30], [PLAN, 44], [PLAN, 45], [[{ phase: 'a', minutes: 3 }], 2]].map((args) => ({ args, expect: phaseAtRef(...args) })),
    starter: S('phaseAt(schedule, minute)'),
    solution: code`
      export function phaseAt(schedule, minute) {
        let end = 0;
        for (const s of schedule) {
          end += s.minutes;
          if (minute < end) return s.phase;
        }
        return 'overtime';
      }
    `,
    hints: ['Keep a running end time.', 'A phase ends at its end minute, so use `<`.'],
    explanation: 'A running total turns lengths into boundaries. The half-open interval means minute 5 already belongs to the second phase, which is how a real clock works: when 5 minutes have passed, phase one is over.',
  }),
  fnEx({
    slug: 'cumulative-starts',
    title: 'Turn a plan into clock times',
    prompt: 'Export `cumulativeStarts(schedule)` that maps `[{ phase, minutes }]` to `[{ phase, start, end }]`, where the first phase starts at 0 and each phase starts where the previous one ended.',
    fn: 'cumulativeStarts',
    cases: [[PLAN], [[{ phase: 'requirements', minutes: 8 }, { phase: 'design', minutes: 30 }]], [[]]].map((args) => ({ args, expect: cumulativeRef(...args) })),
    starter: S('cumulativeStarts(schedule)'),
    solution: code`
      export function cumulativeStarts(schedule) {
        let start = 0;
        return schedule.map((s) => {
          const row = { phase: s.phase, start, end: start + s.minutes };
          start += s.minutes;
          return row;
        });
      }
    `,
    hints: ['Carry the running start in a variable outside the map callback.', "Start with `let start = 0`; each phase's `end` is `start + minutes`, and that end becomes the next phase's start."],
    explanation: 'Writing the clock times next to each phase ("estimates by 0:10, API by 0:15") is a habit strong candidates use. It turns a vague budget into checkpoints you can glance at.',
  }),
  fnEx({
    slug: 'allocate-time',
    title: 'Split the interview by weight',
    prompt: 'Export `allocateTime(total, weights)`. `weights` is `[{ phase, weight }]`. Give each phase `floor(total * weight / sumOfWeights)` minutes, then hand out the leftover minutes one at a time to the phases with the **largest fractional parts** (ties go to the earlier phase). Return `[{ phase, minutes }]` in the original order. The minutes must add up to `total`.',
    fn: 'allocateTime',
    cases: [
      [45, [{ phase: 'requirements', weight: 1 }, { phase: 'estimates', weight: 1 }, { phase: 'api', weight: 1 }, { phase: 'data-model', weight: 1 }, { phase: 'high-level', weight: 2 }, { phase: 'deep-dives', weight: 2 }, { phase: 'wrap-up', weight: 1 }]],
      [60, [{ phase: 'requirements', weight: 1 }, { phase: 'design', weight: 3 }, { phase: 'deep-dives', weight: 3 }]],
      [35, [{ phase: 'a', weight: 1 }, { phase: 'b', weight: 1 }, { phase: 'c', weight: 1 }]],
      [10, [{ phase: 'only', weight: 5 }]],
    ].map((args) => ({ args, expect: allocateTimeRef(...args) })),
    starter: S('allocateTime(total, weights)'),
    solution: code`
      export function allocateTime(total, weights) {
        const sum = weights.reduce((s, w) => s + w.weight, 0);
        const rows = weights.map((w, i) => {
          const exact = (total * w.weight) / sum;
          return { phase: w.phase, minutes: Math.floor(exact), frac: exact - Math.floor(exact), i };
        });
        let left = total - rows.reduce((s, r) => s + r.minutes, 0);
        const byFrac = [...rows].sort((a, b) => b.frac - a.frac || a.i - b.i);
        for (const r of byFrac) {
          if (left <= 0) break;
          r.minutes += 1;
          left -= 1;
        }
        return rows.map((r) => ({ phase: r.phase, minutes: r.minutes }));
      }
    `,
    hints: ['Flooring alone loses minutes. Count how many are left over.', 'Sort a copy by fractional part, descending, with the index as the tie-breaker.'],
    explanation: 'This is the largest-remainder method. Flooring every share keeps each phase under its fair share, and the leftover minutes go where rounding cut the most. For a 60-minute interview with weights 1:3:3, you get 9, 26, and 25 minutes, still summing to 60.',
  }),
  fnEx({
    slug: 'minutes-behind',
    title: 'How far behind am I?',
    prompt: 'Export `minutesBehind(schedule, minute, currentPhase)`. Find the planned end of `currentPhase` and return how many minutes past it you are (`minute - plannedEnd`), or `0` if you are not past it. Return `null` if the phase is not in the schedule.',
    fn: 'minutesBehind',
    cases: [[PLAN, 12, 'api'], [PLAN, 18, 'estimates'], [PLAN, 30, 'high-level'], [PLAN, 41, 'deep-dives'], [PLAN, 3, 'caching']].map((args) => ({ args, expect: minutesBehindRef(...args) })),
    starter: S('minutesBehind(schedule, minute, currentPhase)'),
    solution: code`
      export function minutesBehind(schedule, minute, currentPhase) {
        let end = 0;
        for (const s of schedule) {
          end += s.minutes;
          if (s.phase === currentPhase) return Math.max(0, minute - end);
        }
        return null;
      }
    `,
    hints: ['Walk the schedule keeping a running end until you reach the current phase.', "Add each phase's minutes to the running end; at `currentPhase` return `Math.max(0, minute - end)`. If the loop finishes without finding it, return `null`."],
    explanation: 'Still doing estimates at minute 18 means you are 8 minutes behind, so you should cut the API sketch to one or two endpoints and say so. Being explicit about the trade-off scores better than silently running out of time.',
  }),
  outputEx({
    slug: 'output-checkpoints',
    title: 'Print the checkpoints',
    code: code`
      const plan = [['requirements', 5], ['estimates', 5], ['api', 5], ['high-level', 12], ['deep-dives', 13], ['wrap-up', 5]];
      let clock = 0;
      for (const [phase, minutes] of plan) {
        clock += minutes;
        if (minutes >= 10) console.log(phase + ' ends at ' + clock);
      }
      console.log('total ' + clock);`,
    hints: ['Only phases of 10 minutes or more are printed, but every phase moves the clock.'],
    explanation: 'The clock advances for every phase, so `high-level` ends at 5+5+5+12 = 27 and `deep-dives` at 40. The short phases are not printed but still count. The total is 45.',
  }),
  parsonsEx({
    slug: 'parsons-time-report',
    title: 'Planned versus actual',
    prompt: 'Arrange the lines into `overBudget(schedule, actuals)`, which returns the phases where the actual minutes exceed the plan by more than 2.',
    lines: [
      'function overBudget(schedule, actuals) {',
      '  const over = [];',
      '  for (const { phase, minutes } of schedule) {',
      '    const actual = actuals[phase] ?? 0;',
      '    if (actual - minutes > 2) over.push(phase);',
      '  }',
      '  return over;',
      '}',
    ],
    distractors: ['    if (minutes - actual > 2) over.push(phase);'],
    hints: ['Over budget means actual is bigger than planned.'],
    explanation: 'The result array exists before the loop, each phase reads its actual time (missing means 0), and only overruns larger than the 2-minute tolerance are collected. The distractor subtracts the wrong way and would list phases that finished early.',
  }),
  spotEx({
    slug: 'spot-phase-boundary',
    title: 'One minute late',
    prompt: 'With phases of 5 minutes each, `phaseAt(plan, 5)` returns `\'requirements\'` instead of `\'estimates\'`, and `phaseAt(plan, 45)` returns `\'wrap-up\'` instead of `\'overtime\'`. Click the buggy line.',
    code: code`
      function phaseAt(schedule, minute) {
        let end = 0;
        for (const s of schedule) {
          end += s.minutes;
          if (minute <= end) return s.phase;
        }
        return 'overtime';
      }`,
    bugLines: [5],
    hints: ['Is minute 5 inside a phase that covers minutes 0 to 5?'],
    explanation: 'A phase covers `[start, end)`. Line 5 uses `<=`, which keeps the end minute inside the old phase, so every boundary is a minute late and the final minute never reports overtime. Changing it to `<` fixes both symptoms.',
  }),
  matchEx({
    slug: 'match-phase-output',
    title: 'What each phase produces',
    prompt: 'Match each phase with what it should leave on the whiteboard.',
    pairs: [
      ['requirements', 'In-scope features, targets, and an out-of-scope list'],
      ['estimates', 'Peak QPS, storage per year, bandwidth'],
      ['api', 'A handful of endpoints with methods and fields'],
      ['data-model', 'Entities, keys, and the main index'],
      ['deep-dives', 'One hard component worked out in detail'],
      ['wrap-up', 'Bottlenecks, failure modes, and next steps'],
    ],
    hints: ['Each phase answers a different question about the system.'],
    explanation: 'If a phase ends without its output, the next phase has nothing to stand on. Saying "so the output of this step is..." out loud also helps the interviewer follow you.',
  }),
  fnEx({
    slug: 'time-report',
    title: 'A post-mock time report',
    prompt: 'After a mock interview you note the minutes you actually spent per phase. Export `timeReport(schedule, actuals)` returning one row per schedule phase: `{ phase, planned, actual, delta, status }`. `actual` is `actuals[phase]` or 0 if missing, `delta = actual - planned`, and `status` is `\'over\'` when `delta > 2`, `\'under\'` when `delta < -2`, otherwise `\'on-time\'`.',
    fn: 'timeReport',
    cases: [
      [PLAN, { requirements: 9, estimates: 12, api: 4, 'data-model': 2, 'high-level': 13, 'deep-dives': 5 }],
      [PLAN.slice(0, 3), { requirements: 5, estimates: 7, api: 8 }],
      [[{"phase":"a","minutes":5},{"phase":"b","minutes":10},{"phase":"c","minutes":4}],{"a":7,"b":8,"extra":30}],
    ].map((args) => ({ args, expect: timeReportRef(...args) })),
    starter: S('timeReport(schedule, actuals)'),
    solution: code`
      export function timeReport(schedule, actuals) {
        return schedule.map(({ phase, minutes }) => {
          const actual = actuals[phase] ?? 0;
          const delta = actual - minutes;
          const status = delta > 2 ? 'over' : delta < -2 ? 'under' : 'on-time';
          return { phase, planned: minutes, actual, delta, status };
        });
      }
    `,
    hints: ['Missing phases count as 0 minutes, which makes them "under".', "Compute `delta` first, then test `delta > 2` and `delta < -2`: a delta of exactly 2 or -2 is still on time."],
    explanation: 'Reviewing mocks with numbers shows your real habit, for example "I always overspend on estimates and skip the wrap-up". A 2-minute tolerance keeps the report from flagging normal drift.',
    reviewOf: ref(M, 'phases-timing', 'review-transcript'),
  }),
  codeEx({
    slug: 'review-transcript',
    title: 'Challenge: grade a mock interview transcript',
    difficulty: 3,
    prompt:
      'Export `reviewTranscript(transcript, end, schedule)`.\n\n' +
      '- `transcript` is `[{ phase, start }]` sorted by `start` (minutes). Each entry lasts until the next entry starts; the last lasts until `end`. A phase may appear more than once (you went back to it), so **sum** its durations.\n' +
      '- `schedule` is `[{ phase, minutes }]`, the plan.\n\n' +
      'Return `{ durations, missing, over, deepDiveShare, verdict }`:\n' +
      '- `durations`: object mapping each phase that appears to its total minutes.\n' +
      '- `missing`: schedule phases with no time at all, in schedule order.\n' +
      '- `over`: schedule phases whose duration exceeds the plan by more than 2 minutes, in schedule order.\n' +
      "- `deepDiveShare`: `Math.round(100 * durations['deep-dives'] / end)`, or 0 if there were no deep dives.\n" +
      "- `verdict`: `'pass'` when nothing is missing, nothing is over, and `deepDiveShare >= 20`; otherwise `'rework'`.",
    starter: S('reviewTranscript(transcript, end, schedule)'),
    solution: code`
      export function reviewTranscript(transcript, end, schedule) {
        const durations = {};
        transcript.forEach((entry, i) => {
          const stop = i + 1 < transcript.length ? transcript[i + 1].start : end;
          durations[entry.phase] = (durations[entry.phase] ?? 0) + (stop - entry.start);
        });
        const missing = schedule.filter((s) => !durations[s.phase]).map((s) => s.phase);
        const over = schedule.filter((s) => (durations[s.phase] ?? 0) - s.minutes > 2).map((s) => s.phase);
        const deepDiveShare = durations['deep-dives'] ? Math.round((100 * durations['deep-dives']) / end) : 0;
        const verdict = !missing.length && !over.length && deepDiveShare >= 20 ? 'pass' : 'rework';
        return { durations, missing, over, deepDiveShare, verdict };
      }
    `,
    tests: [
      t('a balanced interview passes', `${has('reviewTranscript')}
        const plan = ${JSON.stringify(PLAN)};
        const tr = [{ phase: 'requirements', start: 0 }, { phase: 'estimates', start: 6 }, { phase: 'api', start: 10 }, { phase: 'data-model', start: 15 }, { phase: 'high-level', start: 20 }, { phase: 'deep-dives', start: 30 }, { phase: 'wrap-up', start: 41 }];
        assert.deepStrictEqual(mod.reviewTranscript(tr, 45, plan), {
          durations: { requirements: 6, estimates: 4, api: 5, 'data-model': 5, 'high-level': 10, 'deep-dives': 11, 'wrap-up': 4 },
          missing: [], over: [], deepDiveShare: 24, verdict: 'pass' });`),
      t('revisits are summed, gaps and overruns are flagged', `${has('reviewTranscript')}
        const plan = ${JSON.stringify(PLAN)};
        const tr = [{ phase: 'requirements', start: 0 }, { phase: 'estimates', start: 4 }, { phase: 'requirements', start: 14 }, { phase: 'high-level', start: 17 }, { phase: 'deep-dives', start: 33 }];
        assert.deepStrictEqual(mod.reviewTranscript(tr, 45, plan), {
          durations: { requirements: 7, estimates: 10, 'high-level': 16, 'deep-dives': 12 },
          missing: ['api', 'data-model', 'wrap-up'], over: ['estimates', 'high-level'], deepDiveShare: 27, verdict: 'rework' });`),
      t('no deep dive means share 0 and rework', `${has('reviewTranscript')}
        const plan = [{ phase: 'requirements', minutes: 5 }, { phase: 'high-level', minutes: 10 }];
        const r = mod.reviewTranscript([{ phase: 'requirements', start: 0 }, { phase: 'high-level', start: 5 }], 15, plan);
        assert.equal(r.deepDiveShare, 0);
        assert.deepStrictEqual(r.missing, []);
        assert.equal(r.verdict, 'rework');`),
    ],
    hints: ['Compute each entry\'s length from the next entry\'s start, or from `end` for the last one.', 'Accumulate into an object so repeated phases add up.', 'Missing means no duration at all; over means duration minus planned is greater than 2.'],
    explanation: 'Grading your own mocks against the plan makes time management concrete. Summing revisits matters because going back to requirements mid-design is common and fine, but it still costs minutes. The deep-dive share is the single best predictor of a strong interview, since that is where depth shows.',
    skills: ['data-transformation'],
  }),
]);

// ---------- Lesson 2: clarifying questions ----------

const clarifying = lesson('clarifying-questions', 'Clarifying requirements', `
## Turning a vague prompt into a spec

"Design a ride-sharing app" could mean a weekend project or a global platform. The first five minutes turn the prompt into a short spec that everything else depends on. Ask about:

- **Users and scale**: who uses it, how many daily active users, which regions.
- **Features**: the two or three core user actions. Everything else goes on an explicit **out-of-scope** list.
- **Reads versus writes**: the ratio drives caching, replicas, and fan-out choices.
- **Non-functional targets**: latency (p99), availability, consistency, durability, retention.

**Functional** requirements say *what* the system does ("riders request a ride"). **Non-functional** requirements say *how well* ("match within 5 seconds at p99", "99.9% available").

When the interviewer says "you decide", state an assumption and write it down: "I'll assume 10M DAU and a 100:1 read/write ratio." Written assumptions keep the later math honest.

### Worked example: parsing scale words

You will hear numbers like "10M DAU" or "500k writes a day". A tiny parser keeps estimation code readable:

\`\`\`js
function parseScale(str) {
  const m = String(str).trim().match(/^(\\d+(?:\\.\\d+)?)\\s*([kmb]?)(?![a-z])/i);
  if (!m) return null;                                   // not a number at all
  const mult = { '': 1, k: 1e3, m: 1e6, b: 1e9 }[m[2].toLowerCase()];
  return Math.round(Number(m[1]) * mult);
}
parseScale('10M DAU');  // 10000000
parseScale('1.5k');     // 1500
\`\`\`

The regex reads a number, then an optional single-letter suffix that is not followed by another letter (so "10 months" is not read as millions). \`Math.round\` removes float noise such as \`1.1 * 1e6 = 1100000.0000000002\`.

### Common mistakes

- Asking twenty questions and never committing. Ask the few that change the design, then assume the rest.
- Listing features without an out-of-scope list, so scope creeps during the design.
- Forgetting non-functional requirements. "Must never double-sell a seat" changes the whole data model.
- Hiding assumptions in your head instead of writing them on the board.
`, [
  quiz({
    slug: 'quiz-non-functional',
    prompt: 'Which of these is a non-functional requirement?',
    options: [
      'Search results return within 200 ms at p99',
      'Users can search for events by city',
      'Users can save an event to a wishlist',
      'Organizers can upload a seating chart',
    ],
    answer: 0,
    hints: ['Which one describes how well, not what?'],
    explanation: 'A latency target describes a quality of the system rather than a feature. The other three are things users can do, which makes them functional requirements.',
  }),
  flashcard({
    slug: 'card-assume-out-loud',
    front: 'The interviewer answers your scale question with "you decide". What do you do?',
    back: 'State a concrete assumption ("10M DAU, 100:1 reads to writes"), write it on the board, and move on. You can revisit it if the interviewer pushes back.',
    explanation: 'An explicit assumption is better than a vague one, and far better than stalling. It also makes your estimates checkable.',
  }),
  stepsEx({
    slug: 'worked-clarify-photo-app',
    title: 'Clarifying a photo-sharing prompt',
    prompt: 'Prompt: "Design a photo-sharing app." Follow the clarifying questions and predict which answer changes the design.',
    steps: [
      { text: 'Candidate: "Who are the users, and roughly how many?" Interviewer: "Consumers, say 20M daily active." Candidate writes **20M DAU** on the board.',
        question: 'Which question should come next to size the write path?', options: ['How many photos does a user upload per day, and how big are they?', 'Which image formats and sizes should the thumbnails use on each device?', 'Should the app have dark mode?'], answer: 0 },
      { text: '"About 1 upload per 10 users per day, around 2 MB each." So 2M uploads a day and roughly 4 TB of new photos a day. Reads are much higher: each user views about 50 photos a day.',
        question: 'Roughly what is the read/write ratio for photos?', options: ['About 500:1', 'About 1:1', 'About 10:1'], answer: 0 },
      { text: '20M users times 50 views is 1B views a day, against 2M uploads: **500:1**. That ratio says the read path (CDN, cache, thumbnails) is where the design effort goes.',
        question: 'Which item belongs on the out-of-scope list for a 45-minute answer?', options: ['Direct messaging between users', 'Uploading a photo', 'Viewing a feed of photos'], answer: 0 },
      { text: 'The spec on the board: **functional** upload a photo, view a feed, follow users; **non-functional** feed loads under 300 ms at p99, photos never lost; **out of scope** messaging, stories, search; **assumptions** 20M DAU, 2M uploads/day at 2 MB, 500:1 reads. Four minutes, and every later phase has numbers to work with.' },
    ],
    hints: ['Scale first, then the ratio, then the fence.'],
    explanation: 'Good clarifying questions are the ones whose answers change the design. Scale and the read/write ratio decide where caching and storage effort go, and the out-of-scope list keeps the answer focused.',
    skills: ['system-design', 'capacity-estimation'],
  }),
  fnEx({
    slug: 'classify-requirement',
    title: 'Functional or non-functional?',
    prompt: `Export \`classifyRequirement(text)\`. Return \`'non-functional'\` if the lowercased text contains any of these keywords: ${NF_WORDS.map((w) => '`' + w + '`').join(', ')}. Otherwise return \`'functional'\`.`,
    fn: 'classifyRequirement',
    cases: ['Riders can request a ride', 'Match a driver within 5 seconds at P99 latency', 'The service must be 99.95% available', 'Drivers can rate riders', 'Handle 50k location updates per second', 'Payments are durable once confirmed'].map((s) => ({ args: [s], expect: classifyRef(s) })),
    starter: S('classifyRequirement(text)'),
    solution: code`
      const KEYWORDS = ${JSON.stringify(NF_WORDS)};
      export function classifyRequirement(text) {
        const s = text.toLowerCase();
        return KEYWORDS.some((w) => s.includes(w)) ? 'non-functional' : 'functional';
      }
    `,
    hints: ['Lowercase once, then check each keyword with `includes`.', "Keep the keywords in an array and use `keywords.some((k) => lower.includes(k))`. `per second` contains a space, so do not split the text into words."],
    explanation: 'A keyword check is crude, but it mirrors the habit you need: for each line on the board, ask whether it is a feature or a quality target. Qualities usually mention a number with a unit (ms, per second, nines).',
  }),
  fnEx({
    slug: 'parse-scale',
    title: 'Parse "10M DAU"',
    prompt: 'Export `parseScale(str)`. Read a leading number (integer or decimal) and an optional suffix `k`, `m`, or `b` (any case) meaning thousand, million, billion. The suffix may follow a space, and must not be followed directly by another letter. Ignore any trailing words. Return the number rounded with `Math.round`, or `null` when the string does not start with a number.',
    fn: 'parseScale',
    cases: ['10M DAU', '1.5k', '2B', '250', ' 3.2 m writes/day', '1.1M', '12 months', 'lots'].map((s) => ({ args: [s], expect: parseScaleRef(s) })),
    starter: S('parseScale(str)'),
    solution: code`
      export function parseScale(str) {
        const m = String(str).trim().match(/^(\\d+(?:\\.\\d+)?)\\s*([kmb]?)(?![a-z])/i);
        if (!m) return null;
        const mult = { '': 1, k: 1e3, m: 1e6, b: 1e9 }[m[2].toLowerCase()];
        return Math.round(Number(m[1]) * mult);
      }
    `,
    hints: ['A regex with two groups: the number and an optional suffix letter.', 'A negative lookahead `(?![a-z])` stops "12 months" from reading as 12 million.', '`1.1 * 1e6` is not exactly 1100000, so round.'],
    explanation: 'Interview numbers arrive as words. Parsing them once, with rounding, keeps later estimation code exact. The lookahead matters: "12 months" is 12, not 12 million.',
    skills: ['capacity-estimation'],
  }),
  fnEx({
    slug: 'question-coverage',
    title: 'Which categories did I skip?',
    prompt: `Export \`coverage(questions)\`. Each question is \`{ text, category }\`. Return the categories from this list that **no** question covers, in this order: ${CATS.map((c) => "`'" + c + "'`").join(', ')}.`,
    fn: 'coverage',
    cases: [
      [[{ text: 'How many daily users?', category: 'users' }, { text: 'Peak traffic?', category: 'scale' }, { text: 'Which features first?', category: 'features' }]],
      [CATS.map((c) => ({ text: 'q', category: c }))],
      [[{ text: 'How fresh must the feed be?', category: 'consistency' }, { text: 'Keep data how long?', category: 'retention' }, { text: 'Extra', category: 'cost' }]],
    ].map((args) => ({ args, expect: coverageRef(...args) })),
    starter: S('coverage(questions)'),
    solution: code`
      const CATEGORIES = ${JSON.stringify(CATS)};
      export function coverage(questions) {
        return CATEGORIES.filter((c) => !questions.some((q) => q.category === c));
      }
    `,
    hints: ['Filter the fixed category list, not the questions.', "Put the covered categories in a `Set`, then return the fixed list filtered to the ones the Set does not have."],
    explanation: 'Driving the result from the canonical list keeps the order stable and ignores categories outside the checklist. In a real interview you will not ask about all eight, but you should know which ones you skipped and assume the rest.',
  }),
  fnEx({
    slug: 'scope-fence',
    title: 'Fence the scope',
    prompt: 'Export `scopeFence(features, mustHave, limit)`. `inScope` starts with the `mustHave` features that appear in `features` (in `mustHave` order), then adds other features in `features` order until it holds `limit` items. If the must-haves alone exceed `limit`, keep them all. `outOfScope` is every remaining feature in `features` order. Return `{ inScope, outOfScope }`.',
    fn: 'scopeFence',
    cases: [
      [['search', 'book', 'pay', 'reviews', 'chat', 'wishlist'], ['book', 'pay'], 3],
      [['post', 'follow', 'feed', 'dm', 'stories'], ['feed', 'post', 'follow', 'dm'], 2],
      [['a', 'b', 'c'], ['z'], 5],
    ].map((args) => ({ args, expect: scopeFenceRef(...args) })),
    starter: S('scopeFence(features, mustHave, limit)'),
    solution: code`
      export function scopeFence(features, mustHave, limit) {
        const inScope = mustHave.filter((f) => features.includes(f));
        for (const f of features) {
          if (inScope.length >= limit) break;
          if (!inScope.includes(f)) inScope.push(f);
        }
        return { inScope, outOfScope: features.filter((f) => !inScope.includes(f)) };
      }
    `,
    hints: ['Seed the list with the must-haves, then top it up.', 'A must-have that is not in `features` is ignored.'],
    explanation: 'Three core features is a good limit for 45 minutes. Saying the out-of-scope list out loud shows judgment, and it gives the interviewer an easy way to redirect you if they care about one of them.',
  }),
  parsonsEx({
    slug: 'parsons-read-write-ratio',
    title: 'State the read/write ratio',
    prompt: 'Arrange the lines into `readWriteRatio(dau, readsPerUser, writesPerUser)`, which returns a string like `"100:1"` with the ratio rounded to a whole number.',
    lines: [
      'function readWriteRatio(dau, readsPerUser, writesPerUser) {',
      '  const reads = dau * readsPerUser;',
      '  const writes = dau * writesPerUser;',
      '  if (writes === 0) return "reads only";',
      '  return Math.round(reads / writes) + ":1";',
      '}',
    ],
    distractors: ['  return Math.round(writes / reads) + ":1";'],
    hints: ['Guard the division before you divide.'],
    explanation: 'Daily reads and writes come from DAU times per-user activity, the zero-writes case is handled before dividing, and the ratio is reads over writes. The distractor inverts it, which would report a read-heavy system as `0:1`.',
    skills: ['capacity-estimation'],
  }),
  spotEx({
    slug: 'spot-scale-suffix',
    title: 'Thousands become millions',
    prompt: '`parseScale("500k")` returns `500000000` instead of `500000`. Click the buggy line.',
    code: code`
      function parseScale(str) {
        const m = String(str).trim().match(/^(\\d+(?:\\.\\d+)?)\\s*([kmb]?)/i);
        if (!m) return null;
        const mult = { '': 1, k: 1e6, m: 1e6, b: 1e9 }[m[2].toLowerCase()];
        return Math.round(Number(m[1]) * mult);
      }`,
    bugLines: [4],
    hints: ['Check each entry of the multiplier table.'],
    explanation: 'Line 4 maps `k` to `1e6`. A thousand is `1e3`. A bad multiplier like this quietly inflates every estimate downstream by 1000x, which is why you sanity-check results against intuition.',
    skills: ['capacity-estimation'],
  }),
  matchEx({
    slug: 'match-vague-question',
    title: 'Vague phrase, sharp question',
    prompt: 'Match each vague phrase from a prompt with the clarifying question that pins it down.',
    pairs: [
      ['"lots of users"', 'How many daily active users, at peak?'],
      ['"real-time"', 'What end-to-end delay is acceptable, in seconds?'],
      ['"never lose data"', 'Is a write acknowledged before or after it is replicated?'],
      ['"global"', 'Which regions, and must data stay in-region?'],
      ['"keep history"', 'How long is data retained, and is old data read?'],
    ],
    hints: ['Turn each adjective into a number or a yes/no decision.'],
    explanation: 'Each vague word hides a number or a decision. "Real-time" might mean 100 ms or 10 seconds, and those lead to very different designs.',
  }),
  codeEx({
    slug: 'requirements-doc',
    title: 'A requirements board',
    prompt:
      'Export `createRequirementsDoc()` returning an object with chainable methods `functional(text)`, `nonFunctional(text)`, `outOfScope(text)`, and `assume(key, value)` (each returns the doc), plus `summary()`.\n\n' +
      '`summary()` returns these four sections joined by `\\n`, each a heading line followed by one `- item` line per entry, in insertion order:\n' +
      '`Functional:`, `Non-functional:`, `Out of scope:`, `Assumptions:` (items formatted `- key = value`). A section with no entries shows `- (none)`.',
    starter: S('createRequirementsDoc()'),
    solution: code`
      export function createRequirementsDoc() {
        const f = [], nf = [], out = [], assumptions = [];
        const doc = {
          functional(text) { f.push(text); return doc; },
          nonFunctional(text) { nf.push(text); return doc; },
          outOfScope(text) { out.push(text); return doc; },
          assume(key, value) { assumptions.push(key + ' = ' + value); return doc; },
          summary() {
            const section = (title, items) => [title + ':', ...(items.length ? items : ['(none)']).map((i) => '- ' + i)];
            return [
              ...section('Functional', f),
              ...section('Non-functional', nf),
              ...section('Out of scope', out),
              ...section('Assumptions', assumptions),
            ].join('\\n');
          },
        };
        return doc;
      }
    `,
    tests: [
      t('chains and summarizes', `${has('createRequirementsDoc')}
        const doc = mod.createRequirementsDoc();
        const same = doc.functional('book a seat').functional('view seat map').nonFunctional('never double-sell').assume('dau', '2M').assume('peak', '50x');
        assert.equal(same, doc, 'methods return the doc for chaining');
        assert.equal(doc.summary(), ['Functional:', '- book a seat', '- view seat map', 'Non-functional:', '- never double-sell', 'Out of scope:', '- (none)', 'Assumptions:', '- dau = 2M', '- peak = 50x'].join('\\n'));`),
      t('empty doc', `${has('createRequirementsDoc')}
        assert.equal(mod.createRequirementsDoc().summary(), 'Functional:\\n- (none)\\nNon-functional:\\n- (none)\\nOut of scope:\\n- (none)\\nAssumptions:\\n- (none)');`),
      t('docs are independent', `${has('createRequirementsDoc')}
        const a = mod.createRequirementsDoc().outOfScope('chat');
        const b = mod.createRequirementsDoc();
        assert.ok(a.summary().includes('- chat'));
        assert.ok(!b.summary().includes('- chat'), 'each doc has its own lists');`),
    ],
    hints: ['Keep four arrays in a closure.', 'One helper can format any section, including the `(none)` case.'],
    explanation: 'This is the board you leave behind after minute five. Four fixed sections, always present, make gaps visible: an empty "Non-functional" or "Out of scope" section is a prompt to go back and ask.',
    skills: ['closures'],
    reviewOf: ref(M, 'clarifying-questions', 'requirements-from-notes'),
  }),
  writtenEx({
    slug: 'written-clarify-delivery',
    title: 'Mock answer: clarify a delivery-tracking prompt',
    difficulty: 2,
    prompt: 'The interviewer says: **"Design the live order-tracking page for a food delivery app."** Write the clarifying questions you would ask in the first five minutes (5 to 8 questions), then the spec you would write on the board, assuming reasonable answers. Include functional requirements, non-functional targets with numbers, an out-of-scope list, and your written assumptions.',
    starter: 'Questions:\n1.\n\nSpec\nFunctional:\nNon-functional:\nOut of scope:\nAssumptions:\n',
    solution:
      'Questions:\n1. Who watches the page: the customer only, or also the restaurant and support agents?\n2. How many orders are active at peak, and how many viewers per order?\n3. How often does a courier phone send its location?\n4. How fresh must the courier dot be on the map (1 s, 5 s, 30 s)?\n5. Do we show an ETA, and who computes it?\n6. What happens if the courier loses signal?\n7. Do we keep location history after delivery, and for how long?\n\n' +
      'Spec\nFunctional: customer sees order status (accepted, cooking, picked up, delivered); customer sees courier position and ETA while en route.\n' +
      'Non-functional: position on screen at most 5 s old at p99; status changes visible within 2 s; page available 99.9%; location data deleted 30 days after delivery.\n' +
      'Out of scope: ordering and payment, courier dispatch, chat with the courier, restaurant dashboards.\n' +
      'Assumptions: 500k active orders at dinner peak; couriers send a location every 4 s (125k updates/s); 1 to 2 viewers per order; ETA comes from an existing service.',
    rubric: [
      { id: 'scale-question', label: 'Asks about scale with a number in mind (active orders at peak, viewers per order).' },
      { id: 'freshness-question', label: 'Asks how fresh the location must be and turns the answer into a seconds target.' },
      { id: 'update-rate', label: 'Asks or assumes the courier update interval, which drives write QPS.' },
      { id: 'non-functional-numbers', label: 'Non-functional targets carry numbers (latency/staleness, availability, retention).' },
      { id: 'out-of-scope', label: 'Writes an explicit out-of-scope list that excludes ordering, payment, and dispatch.' },
      { id: 'written-assumptions', label: 'Writes concrete assumptions that later estimates can use.' },
    ],
    hints: ['Which answers would change the design? Ask those first.'],
    explanation: 'Freshness and update rate are the questions that matter most here: a 4-second update interval at 125k couriers is a serious write load, while "status only" would be a trivial CRUD page. Writing assumptions as numbers makes the next phase (estimates) mechanical.',
    skills: ['system-design'],
  }),
  codeEx({
    slug: 'requirements-from-notes',
    title: 'Challenge: turn interview notes into a spec',
    difficulty: 3,
    prompt:
      'Export `requirementsFromNotes(lines)`. Each line has a prefix (any case, spaces around the colon allowed):\n\n' +
      '- `F: text` functional, `NF: text` non-functional, `OUT: text` out of scope\n' +
      '- `ASSUME: key=value` an assumption. Trim key and value. If the value parses as a scale number (a leading number with optional `k`/`m`/`b` suffix not followed by a letter, like `parseScale`), store the number; otherwise store the trimmed string.\n' +
      '- anything else goes to `unparsed` (the original line, trimmed). Blank lines are skipped.\n\n' +
      'Return `{ functional, nonFunctional, outOfScope, assumptions, unparsed, warnings }` where `assumptions` is an object and `warnings` lists, in this order and only when they apply: `\'no non-functional requirements\'`, `\'no scale assumption (dau)\'` (no `dau` key), `\'nothing marked out of scope\'`.',
    starter: S('requirementsFromNotes(lines)'),
    solution: code`
      function parseScale(str) {
        const m = String(str).trim().match(/^(\\d+(?:\\.\\d+)?)\\s*([kmb]?)(?![a-z])/i);
        if (!m) return null;
        const mult = { '': 1, k: 1e3, m: 1e6, b: 1e9 }[m[2].toLowerCase()];
        return Math.round(Number(m[1]) * mult);
      }

      export function requirementsFromNotes(lines) {
        const spec = { functional: [], nonFunctional: [], outOfScope: [], assumptions: {}, unparsed: [], warnings: [] };
        for (const raw of lines) {
          const line = raw.trim();
          if (!line) continue;
          const m = line.match(/^(F|NF|OUT|ASSUME)\\s*:\\s*(.*)$/i);
          if (!m) { spec.unparsed.push(line); continue; }
          const kind = m[1].toUpperCase();
          const text = m[2].trim();
          if (kind === 'F') spec.functional.push(text);
          else if (kind === 'NF') spec.nonFunctional.push(text);
          else if (kind === 'OUT') spec.outOfScope.push(text);
          else {
            const eq = text.indexOf('=');
            if (eq < 0) { spec.unparsed.push(line); continue; }
            const key = text.slice(0, eq).trim();
            const value = text.slice(eq + 1).trim();
            const n = parseScale(value);
            spec.assumptions[key] = n === null ? value : n;
          }
        }
        if (!spec.nonFunctional.length) spec.warnings.push('no non-functional requirements');
        if (!('dau' in spec.assumptions)) spec.warnings.push('no scale assumption (dau)');
        if (!spec.outOfScope.length) spec.warnings.push('nothing marked out of scope');
        return spec;
      }
    `,
    tests: [
      t('parses a full set of notes', `${has('requirementsFromNotes')}
        const notes = ['F: riders request a ride', 'f : drivers accept or decline', 'NF: match within 5 s at p99', 'OUT: scheduled rides', 'ASSUME: dau = 10M', 'ASSUME: region=us-east', 'ASSUME: updates per driver = 1 every 4s', ''];
        assert.deepStrictEqual(mod.requirementsFromNotes(notes), {
          functional: ['riders request a ride', 'drivers accept or decline'],
          nonFunctional: ['match within 5 s at p99'],
          outOfScope: ['scheduled rides'],
          assumptions: { dau: 10000000, region: 'us-east', 'updates per driver': 1 },
          unparsed: [], warnings: [] });`),
      t('collects unparsed lines and warnings', `${has('requirementsFromNotes')}
        const r = mod.requirementsFromNotes(['F: post a photo', 'remember to ask about video', 'ASSUME: peak = 3x', '  ']);
        assert.deepStrictEqual(r.unparsed, ['remember to ask about video']);
        assert.deepStrictEqual(r.assumptions, { peak: '3x' }, '"3x" is not a scale number');
        assert.deepStrictEqual(r.warnings, ['no non-functional requirements', 'no scale assumption (dau)', 'nothing marked out of scope']);`),
      t('decimal suffixes and words', `${has('requirementsFromNotes')}
        const r = mod.requirementsFromNotes(['ASSUME: dau=1.5m', 'ASSUME: retention = 12 months', 'NF: 99.9% available', 'OUT: chat']);
        assert.deepStrictEqual(r.assumptions, { dau: 1500000, retention: 12 });
        assert.deepStrictEqual(r.warnings, []);`),
    ],
    hints: ['One regex can split the prefix from the rest: `^(F|NF|OUT|ASSUME)\\s*:\\s*(.*)$` with the `i` flag.', 'Split assumptions on the first `=` only.', 'Reuse the scale parser from earlier in the lesson.'],
    explanation: 'Structured notes are what you want on the board at minute five. The warnings encode the three gaps interviewers notice most: no quality targets, no scale, and no scope fence. Parsing assumption values into numbers means the next phase can compute with them directly.',
    skills: ['data-transformation', 'regex-basics'],
  }),
]);

export default module_(M, 'The Interview Framework', [phasesTiming, clarifying]);
