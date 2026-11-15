import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, CLOCK } from './_jobs.mjs';

const M = 'scheduling';
const SQLITE = "const { DatabaseSync } = await import('node:sqlite');";

// ---------- shared preludes (given to learners in starters, repeated in solutions) ----------

const FIELD_PRELUDE = code`
  // Provided: expands one cron field into sorted numbers. Supports *, n, a-b, lists, and /step.
  function parseField(field, min, max) {
    const values = new Set();
    const num = (s) => {
      if (!/^\\d+$/.test(s)) throw new Error('invalid value "' + s + '"');
      const n = Number(s);
      if (n < min || n > max) throw new Error(n + ' is out of range ' + min + '-' + max);
      return n;
    };
    for (const item of field.split(',')) {
      const [range, stepText, extra] = item.split('/');
      if (extra !== undefined) throw new Error('invalid item "' + item + '"');
      let step = 1;
      if (stepText !== undefined) {
        if (!/^\\d+$/.test(stepText) || Number(stepText) === 0) throw new Error('invalid step "' + stepText + '"');
        step = Number(stepText);
      }
      let lo;
      let hi;
      if (range === '*') {
        lo = min;
        hi = max;
      } else if (range.includes('-')) {
        const [a, b, more] = range.split('-');
        if (more !== undefined) throw new Error('invalid range "' + range + '"');
        lo = num(a);
        hi = num(b);
        if (lo > hi) throw new Error('range ' + range + ' is backwards');
      } else {
        lo = num(range);
        hi = stepText !== undefined ? max : lo;
      }
      for (let v = lo; v <= hi; v += step) values.add(v);
    }
    return [...values].sort((a, b) => a - b);
  }
`;

const CRON_PRELUDE = code`
  // Provided: parse a 5-field cron expression (UTC) and test a Date against it.
  function parseCron(expr) {
    const bounds = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 7]];
    const fields = expr.trim().split(/\\s+/);
    const sets = fields.map((field, i) => {
      const [min, max] = bounds[i];
      const set = new Set();
      for (const item of field.split(',')) {
        const [range, stepText = '1'] = item.split('/');
        let lo = min;
        let hi = max;
        if (range !== '*') {
          if (range.includes('-')) [lo, hi] = range.split('-').map(Number);
          else [lo, hi] = [Number(range), item.includes('/') ? max : Number(range)];
        }
        for (let v = lo; v <= hi; v += Number(stepText)) set.add(i === 4 && v === 7 ? 0 : v);
      }
      return set;
    });
    return { minute: sets[0], hour: sets[1], dom: sets[2], month: sets[3], dow: sets[4], domStar: fields[2] === '*', dowStar: fields[4] === '*' };
  }

  function dayMatches(c, d) {
    const domOk = c.dom.has(d.getUTCDate());
    const dowOk = c.dow.has(d.getUTCDay());
    const dayOk = !c.domStar && !c.dowStar ? domOk || dowOk : domOk && dowOk;
    return dayOk && c.month.has(d.getUTCMonth() + 1);
  }

  function matches(c, d) {
    return dayMatches(c, d) && c.hour.has(d.getUTCHours()) && c.minute.has(d.getUTCMinutes());
  }
`;

const NEXT_RUN_IMPL = code`
  function nextRunMs(c, fromMs) {
    const d = new Date(fromMs);
    d.setUTCSeconds(0, 0);
    d.setUTCMinutes(d.getUTCMinutes() + 1);
    const limit = fromMs + 5 * 366 * 24 * 3600 * 1000;
    while (d.getTime() < limit) {
      if (!dayMatches(c, d)) { d.setUTCHours(24, 0, 0, 0); continue; }
      if (!c.hour.has(d.getUTCHours())) { d.setUTCHours(d.getUTCHours() + 1, 0, 0, 0); continue; }
      if (!c.minute.has(d.getUTCMinutes())) { d.setUTCMinutes(d.getUTCMinutes() + 1, 0, 0); continue; }
      return d.getTime();
    }
    return null;
  }
`;

const RUNS_IMPL = code`
  function runsBetweenMs(expr, fromMs, toMs) {
    const c = parseCron(expr);
    const out = [];
    let t = nextRunMs(c, fromMs);
    while (t !== null && t <= toMs && out.length < 1000) {
      out.push(t);
      t = nextRunMs(c, t);
    }
    return out;
  }
`;

// Build-time reference so expected values come from the same algorithm the learner implements.
const REF = new Function(`${CRON_PRELUDE}\n${NEXT_RUN_IMPL}\n${RUNS_IMPL}\nreturn { parseCron, nextRunMs, runsBetweenMs };`)();
const iso = (ms) => new Date(ms).toISOString();
const refNext = (expr, from) => {
  const ms = REF.nextRunMs(REF.parseCron(expr), Date.parse(from));
  return ms === null ? null : iso(ms);
};
const refRuns = (expr, from, to) => REF.runsBetweenMs(expr, Date.parse(from), Date.parse(to)).map(iso);

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// ---------- Lesson 1: parsing cron ----------

const cronParsing = lesson('cron-parsing', 'Parsing cron expressions', `
## Five fields that describe a schedule

Recurring jobs (nightly reports, hourly syncs, monthly invoices) are usually described with a **cron expression**: five space-separated fields.

\`\`\`text
┌ minute (0-59)
│ ┌ hour (0-23)
│ │ ┌ day of month (1-31)
│ │ │ ┌ month (1-12)
│ │ │ │ ┌ day of week (0-6, Sunday = 0; 7 also means Sunday)
* * * * *
\`\`\`

Each field accepts:

- \`*\` for every value;
- a number, \`5\`;
- a range, \`9-17\` (inclusive at **both** ends);
- a list, \`1,15,30\`;
- a step, \`*/15\` (every 15th value from the minimum), \`9-17/2\` (every 2nd value in the range), or \`10/20\` (from 10 to the maximum in steps of 20).

A time matches when every field matches, with one historical twist: when **both** day-of-month and day-of-week are restricted (neither is \`*\`), a day matches if **either** one matches. \`0 9 13 * 5\` runs at 09:00 on the 13th of each month **and** on every Friday, not only on Friday the 13th.

### Worked example: expanding a field

\`\`\`js
parseField('9-17/4', 0, 23);
// split on '/': range '9-17', step 4
// split the range: lo 9, hi 17
// walk 9, 13, 17 -> [9, 13, 17]
\`\`\`

Parsing \`0 9-17/2 * * 1-5\` field by field gives minute \`[0]\`, hour \`[9, 11, 13, 15, 17]\`, every day of month, every month, and weekdays \`[1, 2, 3, 4, 5]\`. Turning the text into explicit sets of numbers once makes every later question ("does 13:00 on Wednesday match?") a simple membership check.

### Validate strictly

Cron strings come from config files and admin screens, so treat them as untrusted input. Reject out-of-range numbers (\`60\` minutes), backwards ranges (\`5-2\`), zero steps (\`*/0\`, which would loop forever), and junk. Be careful with \`Number("")\`: it is \`0\`, so an empty piece would silently mean "minute 0". Test each piece against \`/^\\d+$/\` before converting.

### Common mistakes

- Treating ranges as exclusive, so \`1-5\` (Monday to Friday) skips Friday.
- Forgetting that day-of-week 7 is Sunday.
- Using AND for day-of-month and day-of-week when both are restricted.
- Accepting \`*/0\` and hanging the parser in an infinite loop.
`, [
  quiz({
    slug: 'quiz-cron-meaning',
    prompt: 'What does `*/15 9-17 * * 1-5` mean?',
    options: [
      'Every 15 minutes from 09:00 through 17:45, Monday to Friday',
      'Every 15 hours on weekdays',
      'At 09:15 and 17:15 every day',
      'Every 15 minutes from 09:00 to 17:00, every day except Friday',
    ],
    answer: 0,
    hints: ['The second field is the hour, and ranges include both ends.'],
    explanation: 'Minutes 0, 15, 30, 45 of every hour from 9 through 17 (so the last run is 17:45), on days of week 1 through 5. Both ends of `9-17` and `1-5` are included.',
  }),
  flashcard({
    slug: 'card-cron-fields',
    front: 'List the five cron fields in order, with their ranges.',
    back: 'minute (0-59), hour (0-23), day of month (1-31), month (1-12), day of week (0-6, Sunday = 0, and 7 also means Sunday).',
    explanation: 'The order goes from the smallest unit to the largest, then day of week last. Mixing up minute and hour is the classic cron typo: `9 0 * * *` runs at 00:09, not 09:00.',
  }),
  matchEx({
    slug: 'match-cron',
    title: 'Read the schedule',
    prompt: 'Match each cron expression with when it runs.',
    pairs: [
      ['`0 * * * *`', 'At minute 0 of every hour'],
      ['`*/5 * * * *`', 'Every five minutes'],
      ['`30 2 * * *`', 'Every day at 02:30'],
      ['`0 9 * * 1`', 'Mondays at 09:00'],
      ['`0 0 1 * *`', 'Midnight on the first day of each month'],
      ['`0 9 13 * 5`', 'At 09:00 on the 13th and on every Friday'],
    ],
    explanation: 'Read left to right: minute, hour, day of month, month, day of week. The last one shows the OR rule when both day fields are restricted.',
  }),
  outputEx({
    slug: 'output-expand-field',
    code: code`
      function expand(item, min, max) {
        const [range, stepText] = item.split('/');
        const step = stepText ? Number(stepText) : 1;
        const [lo, hi] = range === '*' ? [min, max] : range.split('-').map(Number);
        const out = [];
        for (let v = lo; v <= (hi ?? lo); v += step) out.push(v);
        return out;
      }
      console.log(expand('*/20', 0, 59).join(','));
      console.log(expand('9-17/4', 0, 23).join(','));
      console.log(expand('5', 0, 59).join(','));
    `,
    hints: ['For `"5"`, `split("-")` gives one element, so `hi` is `undefined`.'],
    explanation: '`*/20` walks 0, 20, 40 (60 is past the max). `9-17/4` walks 9, 13, 17. A single number has no `hi`, so `hi ?? lo` makes the loop run once.',
  }),
  stepsEx({
    slug: 'worked-parse-cron',
    title: 'Parsing a full expression',
    prompt: 'Parse `0 9-17/2 * * 1-5` field by field. Predict each result.',
    steps: [
      { text: 'Split on whitespace: `["0", "9-17/2", "*", "*", "1-5"]`. Five fields, so the shape is valid. Minute is the single value `0`.',
        question: 'What does the hour field `9-17/2` expand to?', options: ['[9, 11, 13, 15, 17]', '[9, 11, 13, 15]', '[2, 4, 6, ..., 16]'], answer: 0 },
      { text: 'Start at 9, add 2 while the value is at most 17: 9, 11, 13, 15, 17. The range end is inclusive, and 17 is reached exactly.',
        question: 'What do the two `*` fields expand to?', options: ['1-31 for day of month and 1-12 for month', '0-31 and 0-12', 'Nothing; `*` is skipped and matches any value'], answer: 0 },
      { text: '`*` means every value in that field\'s own range: days 1 to 31 and months 1 to 12. Day of week `1-5` gives `[1, 2, 3, 4, 5]`.',
        question: 'Day of month is `*`, so how do the two day fields combine?', options: ['AND: the day must be a weekday', 'OR: any day of month or a weekday', 'Day of week is ignored'], answer: 0 },
      { text: 'The OR rule only applies when both day fields are restricted. Here day of month is `*`, so the job runs at minute 0 of hours 9, 11, 13, 15, 17 on weekdays only: 25 runs a week.' },
    ],
    hints: ['Each field has its own minimum and maximum.'],
    explanation: 'Expanding every field into explicit numbers turns a dense string into data you can check, count, and test.',
  }),
  codeEx({
    slug: 'parse-field',
    title: 'Parse one cron field',
    prompt:
      'Export `parseField(field, min, max)` returning the sorted, de-duplicated numbers a field matches. Support `*`, `n`, `a-b` (inclusive), comma lists, and steps: `*/s`, `a-b/s`, and `n/s` (from n up to max). Throw an `Error` for anything invalid: a piece that is not digits (including empty), a value outside `[min, max]`, a backwards range, or a step that is not a positive integer.',
    starter: S('parseField(field, min, max)'),
    solution: `${FIELD_PRELUDE.replace('// Provided: expands one cron field into sorted numbers. Supports *, n, a-b, lists, and /step.\n', '').replace('function parseField', 'export function parseField')}\n`,
    tests: [
      t('expands every syntax', `${has('parseField')}
        assert.deepStrictEqual(mod.parseField('*', 0, 5), [0, 1, 2, 3, 4, 5]);
        assert.deepStrictEqual(mod.parseField('*/15', 0, 59), [0, 15, 30, 45]);
        assert.deepStrictEqual(mod.parseField('1-5', 0, 6), [1, 2, 3, 4, 5]);
        assert.deepStrictEqual(mod.parseField('9-17/4', 0, 23), [9, 13, 17]);
        assert.deepStrictEqual(mod.parseField('1,15,30', 1, 31), [1, 15, 30]);
        assert.deepStrictEqual(mod.parseField('5,1,5', 0, 59), [1, 5]);
        assert.deepStrictEqual(mod.parseField('10/20', 0, 59), [10, 30, 50]);
        assert.deepStrictEqual(mod.parseField('0-4/2,30', 0, 59), [0, 2, 4, 30]);
        assert.deepStrictEqual(mod.parseField('*/7', 1, 12), [1, 8]);`),
      t('rejects invalid fields', `${has('parseField')}
        for (const bad of ['60', '5-2', '*/0', 'abc', '', '1-', '*/x', '1,,2', '-1', '1-2-3', '*/5/2'])
          assert.throws(() => mod.parseField(bad, 0, 59), Error, 'should reject ' + JSON.stringify(bad));
        assert.throws(() => mod.parseField('0', 1, 31), Error, 'day of month starts at 1');`),
      t('bounds are inclusive and steps start at the low end', `${has('parseField')} assert.equal(mod.parseField('0-59', 0, 59).length, 60); assert.deepStrictEqual(mod.parseField('59', 0, 59), [59]); assert.deepStrictEqual(mod.parseField('31', 1, 31), [31]); assert.deepStrictEqual(mod.parseField('12-12', 1, 12), [12]); assert.deepStrictEqual(mod.parseField('*/10', 5, 30), [5, 15, 25]); assert.deepStrictEqual(mod.parseField('3/5', 1, 12), [3, 8]); assert.throws(() => mod.parseField('13', 1, 12), Error);`),
    ],
    hints: ['Split on `,`, then each item on `/`, then the range part on `-`.', 'Check every number with `/^\\d+$/` before `Number()`, because `Number("")` is 0.', 'A `Set` handles duplicates; sort numerically at the end.'],
    explanation: 'Strict parsing turns config typos into immediate errors instead of jobs that silently run at the wrong time (or never). The `*/0` check is not pedantry: a zero step would make the expansion loop forever.',
    skills: ['background-jobs', 'crud-validation'],
  }),
  codeEx({
    slug: 'parse-cron',
    title: 'Parse a whole expression',
    prompt:
      'Export `parseCron(expr)` returning `{ minute, hour, dayOfMonth, month, dayOfWeek }`, each a sorted array of numbers. `parseField` from the previous exercise is provided in the starter. Split on runs of whitespace (ignore leading and trailing spaces); throw an `Error` unless there are exactly 5 fields. Day of week accepts 0 to 7, and 7 must be reported as 0 (no duplicates).',
    starter: S('parseCron(expr)', FIELD_PRELUDE),
    solution: code`
      ${'__FIELD__'}

      export function parseCron(expr) {
        const fields = expr.trim().split(/\\s+/);
        if (fields.length !== 5) throw new Error('expected 5 fields, got ' + fields.length);
        const dow = parseField(fields[4], 0, 7).map((d) => (d === 7 ? 0 : d));
        return {
          minute: parseField(fields[0], 0, 59),
          hour: parseField(fields[1], 0, 23),
          dayOfMonth: parseField(fields[2], 1, 31),
          month: parseField(fields[3], 1, 12),
          dayOfWeek: [...new Set(dow)].sort((a, b) => a - b),
        };
      }
    `.replace('__FIELD__', () => FIELD_PRELUDE),
    tests: [
      t('parses each field with its own range', `${has('parseCron')}
        const r = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
        assert.deepStrictEqual(mod.parseCron('0 9-17/2 * * 1-5'), { minute: [0], hour: [9, 11, 13, 15, 17], dayOfMonth: r(1, 31), month: r(1, 12), dayOfWeek: [1, 2, 3, 4, 5] });
        assert.deepStrictEqual(mod.parseCron('  */30   0 1,15 */3 *  '), { minute: [0, 30], hour: [0], dayOfMonth: [1, 15], month: [1, 4, 7, 10], dayOfWeek: r(0, 6) });`),
      t('7 means Sunday', `${has('parseCron')}
        assert.deepStrictEqual(mod.parseCron('0 0 * * 0,7').dayOfWeek, [0]);
        assert.deepStrictEqual(mod.parseCron('0 0 * * 5-7').dayOfWeek, [0, 5, 6]);
        assert.deepStrictEqual(mod.parseCron('0 0 * * *').dayOfWeek, [0, 1, 2, 3, 4, 5, 6]);`),
      t('rejects the wrong shape or bad fields', `${has('parseCron')}
        assert.throws(() => mod.parseCron('* * * *'), Error);
        assert.throws(() => mod.parseCron('* * * * * *'), Error);
        assert.throws(() => mod.parseCron('0 24 * * *'), Error);
        assert.throws(() => mod.parseCron('0 0 0 * *'), Error);
        assert.throws(() => mod.parseCron('0 0 * 13 *'), Error);`),
    ],
    hints: ['`expr.trim().split(/\\s+/)` handles repeated spaces.', 'Parse day of week with max 7, then map 7 to 0 and de-duplicate.'],
    explanation: 'Each field gets its own bounds, which is what catches `24` as an hour or `0` as a day of month. Normalizing 7 to 0 means the rest of the system only ever sees one number for Sunday.',
    skills: ['background-jobs', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-expand-range',
    title: 'Expand a stepped range',
    prompt: 'Arrange the lines into `expandRange(item, min, max)`, which expands `"*/15"` or `"9-17/2"` (step defaults to 1) into an array of values, including the range end when the step lands on it.',
    lines: [
      'function expandRange(item, min, max) {',
      "  const [range, stepText = '1'] = item.split('/');",
      "  const [lo, hi] = range === '*' ? [min, max] : range.split('-').map(Number);",
      '  const values = [lo];',
      '  while (values.at(-1) + Number(stepText) <= hi) {',
      '    values.push(values.at(-1) + Number(stepText));',
      '  }',
      '  return values;',
      '}',
    ],
    distractors: ['  while (values.at(-1) + Number(stepText) < hi) {'],
    hints: ['The bounds depend on `range`, and the first value depends on the bounds.', 'Should `9-17/2` include 17?'],
    explanation: 'The split comes first because both later lines use its pieces, and the array starts at `lo`. The loop condition uses `<=` so a step that lands exactly on the range end includes it; the `<` distractor would drop 17 from `9-17/2`.',
    skills: ['background-jobs'],
  }),
  spotEx({
    slug: 'spot-range-exclusive',
    title: 'No jobs on Fridays',
    prompt: 'A report scheduled with `0 8 * * 1-5` runs Monday to Thursday but never on Friday. `expandRange(1, 5, 1)` returns `[1, 2, 3, 4]`. Click the buggy line.',
    code: code`
      function expandRange(lo, hi, step) {
        const values = [];
        for (let v = lo; v < hi; v += step) {
          values.push(v);
        }
        return values;
      }`,
    bugLines: [3],
    hints: ['Cron ranges include both ends.'],
    explanation: 'Line 3 stops before `hi`, treating the range as half-open like `slice`. Cron ranges are inclusive, so the condition must be `v <= hi`.',
    skills: ['debugging', 'background-jobs'],
  }),
  fnEx({
    slug: 'matches-cron',
    title: 'Does this minute match?',
    prompt:
      'Export `matchesCron(expr, t)`, where `t` is `{ minute, hour, dayOfMonth, month, dayOfWeek }` (day of week 0 to 6). `parseField(field, min, max)` is provided in the starter. Parse day of week with max 7 and treat 7 as 0. All of minute, hour, and month must match. For the day: if **both** the day-of-month and day-of-week fields are restricted (neither is exactly `*`), the day matches when **either** matches; otherwise both must match.',
    fn: 'matchesCron',
    cases: [
      { args: ['*/15 9-17 * * 1-5', { minute: 30, hour: 10, dayOfMonth: 14, month: 10, dayOfWeek: 3 }], expect: true },
      { args: ['*/15 9-17 * * 1-5', { minute: 30, hour: 10, dayOfMonth: 17, month: 10, dayOfWeek: 6 }], expect: false },
      { args: ['*/15 9-17 * * 1-5', { minute: 31, hour: 10, dayOfMonth: 14, month: 10, dayOfWeek: 3 }], expect: false },
      { args: ['0 9 13 * 5', { minute: 0, hour: 9, dayOfMonth: 13, month: 10, dayOfWeek: 2 }], expect: true },
      { args: ['0 9 13 * 5', { minute: 0, hour: 9, dayOfMonth: 23, month: 10, dayOfWeek: 5 }], expect: true },
      { args: ['0 9 13 * 5', { minute: 0, hour: 9, dayOfMonth: 14, month: 10, dayOfWeek: 4 }], expect: false },
      { args: ['0 9 13 * *', { minute: 0, hour: 9, dayOfMonth: 14, month: 10, dayOfWeek: 1 }], expect: false },
      { args: ['0 9 * * 7', { minute: 0, hour: 9, dayOfMonth: 18, month: 10, dayOfWeek: 0 }], expect: true },
      { args: ['0 9 * 1-6 *', { minute: 0, hour: 9, dayOfMonth: 18, month: 10, dayOfWeek: 0 }], expect: false },
    ],
    starter: S('matchesCron(expr, t)', FIELD_PRELUDE),
    solution: code`
      ${'__FIELD__'}

      export function matchesCron(expr, t) {
        const [mi, h, dom, mon, dow] = expr.trim().split(/\\s+/);
        const days = parseField(dow, 0, 7).map((d) => (d === 7 ? 0 : d));
        const domOk = parseField(dom, 1, 31).includes(t.dayOfMonth);
        const dowOk = days.includes(t.dayOfWeek);
        const dayOk = dom !== '*' && dow !== '*' ? domOk || dowOk : domOk && dowOk;
        return dayOk && parseField(mi, 0, 59).includes(t.minute) && parseField(h, 0, 23).includes(t.hour) && parseField(mon, 1, 12).includes(t.month);
      }
    `.replace('__FIELD__', () => FIELD_PRELUDE),
    hints: ['Check the raw field text against `"*"` to decide between OR and AND.', 'When one day field is `*`, it matches every day, so AND reduces to the other field.'],
    explanation: 'The OR rule surprises people, but it is how cron has behaved for decades: `0 9 13 * 5` fires on every 13th and every Friday. Deciding by the raw `*` text (not by whether the expanded list happens to be full) matches standard cron behavior.',
    skills: ['background-jobs'],
  }),
  fnEx({
    slug: 'runs-per-week',
    title: 'How often does it run?',
    prompt: 'Before you deploy a schedule, check its load. Export `runsPerWeek(expr)`. Assume the day-of-month and month fields are both `*`. Return how many times the expression fires in one week: (minute values) x (hour values) x (distinct days of week, with 7 counted as 0). `parseField` is provided in the starter.',
    fn: 'runsPerWeek',
    cases: [
      { args: ['*/15 9-17 * * 1-5'], expect: 180 },
      { args: ['0 * * * *'], expect: 168 },
      { args: ['30 2 * * 0,7'], expect: 1 },
      { args: ['*/5 * * * 6'], expect: 288 },
      { args: ['* * * * *'], expect: 10080 },
    ],
    starter: S('runsPerWeek(expr)', FIELD_PRELUDE),
    solution: code`
      ${'__FIELD__'}

      export function runsPerWeek(expr) {
        const [mi, h, , , dow] = expr.trim().split(/\\s+/);
        const days = new Set(parseField(dow, 0, 7).map((d) => (d === 7 ? 0 : d)));
        return parseField(mi, 0, 59).length * parseField(h, 0, 23).length * days.size;
      }
    `.replace('__FIELD__', () => FIELD_PRELUDE),
    hints: ['Multiply the sizes of the expanded fields.', '`0,7` is one day, not two.'],
    explanation: 'A one-character change can multiply load: `* * * * *` is 10,080 runs a week while `0 * * * *` is 168. Counting runs before deploying catches the "meant hourly, wrote every minute" mistake.',
    skills: ['background-jobs', 'capacity-estimation'],
  }),
  codeEx({
    slug: 'parse-cron-strict',
    title: 'Challenge: a production-grade cron parser',
    difficulty: 3,
    prompt:
      'Export `parseCronStrict(expr)` returning `{ minute, hour, dayOfMonth, month, dayOfWeek }` (sorted arrays, day of week 7 reported as 0). `parseField` is provided in the starter. Add:\n\n' +
      '- **Aliases** (the whole expression): `@yearly` and `@annually` = `0 0 1 1 *`, `@monthly` = `0 0 1 * *`, `@weekly` = `0 0 * * 0`, `@daily` and `@midnight` = `0 0 * * *`, `@hourly` = `0 * * * *`. Any other `@word` throws an `Error` mentioning `unknown alias`.\n' +
      '- **Names**, case-insensitive: months `JAN` to `DEC` (1 to 12) in the month field and days `SUN` to `SAT` (0 to 6) in the day-of-week field, usable anywhere a number is (`MON-FRI`, `jan,jul`). Names are only valid in those two fields.\n' +
      '- **Errors** that say where: exactly 5 fields or throw an `Error` mentioning `expected 5 fields`; any field error must be rethrown as an `Error` whose message starts with the field name and a colon (`minute:`, `hour:`, `dayOfMonth:`, `month:`, `dayOfWeek:`). An unknown three-letter name is a field error too.',
    starter: S('parseCronStrict(expr)', FIELD_PRELUDE),
    solution: code`
      ${'__FIELD__'}

      const ALIASES = { '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *' };
      const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
      const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
      const SPEC = [
        ['minute', 0, 59, null, 0],
        ['hour', 0, 23, null, 0],
        ['dayOfMonth', 1, 31, null, 0],
        ['month', 1, 12, MONTHS, 1],
        ['dayOfWeek', 0, 7, DAYS, 0],
      ];

      export function parseCronStrict(expr) {
        let text = expr.trim();
        if (text.startsWith('@')) {
          const alias = ALIASES[text.toLowerCase()];
          if (!alias) throw new Error('unknown alias ' + text);
          text = alias;
        }
        const fields = text.split(/\\s+/);
        if (fields.length !== 5) throw new Error('expected 5 fields, got ' + fields.length);
        const out = {};
        SPEC.forEach(([name, min, max, names, offset], i) => {
          try {
            let field = fields[i];
            if (names) {
              field = field.toUpperCase().replace(/[A-Z]+/g, (word) => {
                const idx = names.indexOf(word);
                if (idx < 0) throw new Error('unknown name ' + word);
                return String(idx + offset);
              });
            }
            let values = parseField(field, min, max);
            if (name === 'dayOfWeek') values = [...new Set(values.map((d) => (d === 7 ? 0 : d)))].sort((a, b) => a - b);
            out[name] = values;
          } catch (err) {
            throw new Error(name + ': ' + err.message);
          }
        });
        return out;
      }
    `.replace('__FIELD__', () => FIELD_PRELUDE),
    tests: [
      t('aliases', `${has('parseCronStrict')}
        const r = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
        assert.deepStrictEqual(mod.parseCronStrict('@daily'), { minute: [0], hour: [0], dayOfMonth: r(1, 31), month: r(1, 12), dayOfWeek: r(0, 6) });
        assert.deepStrictEqual(mod.parseCronStrict('@weekly').dayOfWeek, [0]);
        assert.deepStrictEqual(mod.parseCronStrict('@HOURLY').hour, r(0, 23));
        assert.deepStrictEqual(mod.parseCronStrict('@annually').month, [1]);
        assert.deepStrictEqual(mod.parseCronStrict(' @monthly ').dayOfMonth, [1]);
        assert.throws(() => mod.parseCronStrict('@often'), /unknown alias/);`),
      t('month and day names', `${has('parseCronStrict')}
        const a = mod.parseCronStrict('0 9 * JAN,jul MON-FRI');
        assert.deepStrictEqual(a.month, [1, 7]); assert.deepStrictEqual(a.dayOfWeek, [1, 2, 3, 4, 5]);
        assert.deepStrictEqual(mod.parseCronStrict('*/30 22-23 1 * SUN,7').dayOfWeek, [0]);
        assert.deepStrictEqual(mod.parseCronStrict('0 0 1 oct-Dec/1 sat').month, [10, 11, 12]);
        assert.deepStrictEqual(mod.parseCronStrict('0 0 1 * fri-sat').dayOfWeek, [5, 6]);`),
      t('errors name the field', `${has('parseCronStrict')}
        assert.throws(() => mod.parseCronStrict('0 24 * * *'), /^Error: hour: /);
        assert.throws(() => mod.parseCronStrict('61 * * * *'), /^Error: minute: /);
        assert.throws(() => mod.parseCronStrict('0 0 * FOO *'), /^Error: month: /);
        assert.throws(() => mod.parseCronStrict('0 0 * * 1-8'), /^Error: dayOfWeek: /);
        assert.throws(() => mod.parseCronStrict('0 0 32 * *'), /^Error: dayOfMonth: /);
        assert.throws(() => mod.parseCronStrict('MON 0 * * *'), /^Error: minute: /);
        assert.throws(() => mod.parseCronStrict('0 0 * * JAN'), /^Error: dayOfWeek: /);
        assert.throws(() => mod.parseCronStrict('* * * *'), /expected 5 fields/);`),
    ],
    hints: ['Resolve an alias to its 5-field form first, then parse normally.', 'For month and day-of-week fields, uppercase the text and replace each run of letters with its number before calling `parseField`.', 'Wrap each field\'s parsing in `try/catch` and rethrow with the field name prefixed.'],
    explanation: 'Production schedulers accept aliases and names because people write them, and they report errors by field because "invalid cron" is useless at 3 a.m. Translating names to numbers up front lets one well-tested `parseField` do the rest.',
    skills: ['background-jobs', 'crud-validation'],
  }),
  fnEx({
    slug: 'validate-cron',
    title: 'Report every invalid field',
    reviewOf: ref(M, 'cron-parsing', 'parse-cron-strict'),
    prompt:
      'An admin form wants to highlight **all** bad fields at once, not just the first. Export `validateCron(expr)` returning an array of invalid field names in field order (`"minute"`, `"hour"`, `"dayOfMonth"`, `"month"`, `"dayOfWeek"`), or `[]` when valid. If the expression does not have exactly 5 whitespace-separated fields, return `["fieldCount"]`. `parseField` (which throws on invalid input) is provided; day of week allows 0 to 7.',
    fn: 'validateCron',
    cases: [
      { args: ['*/15 9-17 * * 1-5'], expect: [] },
      { args: ['60 24 * * *'], expect: ['minute', 'hour'] },
      { args: ['0 0 0 13 8'], expect: ['dayOfMonth', 'month', 'dayOfWeek'] },
      { args: ['* * *'], expect: ['fieldCount'] },
      { args: ['*/0 * * * 7'], expect: ['minute'] },
      { args: ['  0  0  1  1  0  '], expect: [] },
    ],
    starter: S('validateCron(expr)', FIELD_PRELUDE),
    solution: code`
      ${'__FIELD__'}

      const SPEC = [['minute', 0, 59], ['hour', 0, 23], ['dayOfMonth', 1, 31], ['month', 1, 12], ['dayOfWeek', 0, 7]];

      export function validateCron(expr) {
        const fields = expr.trim().split(/\\s+/);
        if (fields.length !== 5) return ['fieldCount'];
        const bad = [];
        SPEC.forEach(([name, min, max], i) => {
          try {
            parseField(fields[i], min, max);
          } catch {
            bad.push(name);
          }
        });
        return bad;
      }
    `.replace('__FIELD__', () => FIELD_PRELUDE),
    hints: ['Run each field through `parseField` inside its own `try/catch`.', 'Collect names instead of stopping at the first error.'],
    explanation: 'Throwing on the first error suits code paths; collecting every error suits forms, where a person fixes several fields in one pass. Both reuse the same strict field parser.',
    skills: ['background-jobs', 'crud-validation'],
  }),
]);

// ---------- Lesson 2: next run times and schedulers ----------

const RUNS_PRELUDE = code`
  ${'__CRON__'}

  ${'__NEXT__'}

  ${'__RUNS__'}
`.replace('__CRON__', () => CRON_PRELUDE).replace('__NEXT__', () => NEXT_RUN_IMPL).replace('__RUNS__', () => RUNS_IMPL);

const nextRunLesson = lesson('next-run', 'Next run times and reliable schedulers', `
## From expression to timestamps

A scheduler's core question is: **given a cron expression and a moment, when is the next run?** The simple answer is to walk forward one minute at a time from the moment (strictly after it, with seconds dropped) until a minute matches. A faster answer skips whole units: if the day does not match, jump to midnight of the next day; if the hour does not match, jump to the next hour; only then step by minutes.

All times here are **UTC**. Schedules evaluated in a local time zone meet daylight-saving transitions: a job at 02:30 local is skipped on the spring-forward night and may run twice on the fall-back night. Either evaluate in UTC, or use a time-zone library and decide explicitly what happens in those gaps.

### Worked example: the next Monday run

\`\`\`js
nextRun('30 9 * * 1', '2026-10-17T10:00:00.000Z'); // a Saturday
// Saturday and Sunday fail the day-of-week check -> jump to midnight twice
// Monday 2026-10-19 00:00: day ok, hour 0 != 9 -> jump hour by hour to 09:00
// minute 0 != 30 -> step to 09:30, which matches
// -> '2026-10-19T09:30:00.000Z'
\`\`\`

### Making a scheduler reliable

A scheduler that calls \`enqueue\` when the clock passes a run time has three classic failure modes.

1. **Missed runs.** The scheduler was down from 03:00 to 09:30. When it starts, should the hourly job fire 6 times, once, or not at all? Choose a policy per schedule: **latest** (fire only the most recent missed run), **catch-up** (fire the most recent N, oldest first), or **skip** (fire nothing until the next future run).
2. **Duplicates across replicas.** Run two scheduler instances for availability and both will enqueue every run. Give each run a deterministic id, such as \`daily-report@2026-10-19T09:30:00.000Z\`, and **claim** it in shared storage with a unique key. Only the instance whose insert wins enqueues.
3. **Off-by-one at the boundary.** A run due at exactly 09:00:00.000 must fire on a tick at exactly that moment. Compare \`runAt <= now\`, not \`<\`.

### Common mistakes

- Computing the next run from \`now\` after a delay, which silently skips the runs that were due in between.
- Evaluating schedules in the server's local time zone.
- Relying on "only one replica runs the scheduler" without a lock or claim, then getting double invoices the day a deploy overlaps two instances.
- Firing on \`runAt < now\`, so every run is late by one tick.
`, [
  quiz({
    slug: 'quiz-utc-schedules',
    prompt: 'A job is scheduled for 02:30 every day in a local time zone that observes daylight saving. What happens on the night clocks spring forward from 02:00 to 03:00?',
    options: [
      'There is no 02:30 that night, so the run may be skipped',
      'It runs twice',
      'It runs at 02:30 as usual, because the OS clock adjusts it',
      'The scheduler crashes',
    ],
    answer: 0,
    hints: ['Which local times exist that night?'],
    explanation: 'Local 02:00 to 02:59 does not exist on the spring-forward night, and 01:00 to 01:59 happens twice in autumn. Evaluating schedules in UTC avoids both, or you must choose explicit behavior for the gap and the overlap.',
  }),
  outputEx({
    slug: 'output-minute-steps',
    code: code`
      const d = new Date('2026-03-01T23:58:30.000Z');
      d.setUTCSeconds(0, 0);
      for (let i = 0; i < 3; i++) {
        d.setUTCMinutes(d.getUTCMinutes() + 1);
        console.log(d.toISOString());
      }
    `,
    hints: ['Seconds are dropped first.', '`setUTCMinutes(60)` rolls over into the next hour, day, and month.'],
    explanation: 'After truncating to 23:58:00, each step adds a minute. Setting minute 60 rolls the date over to 00:00 the next day, so `Date` handles hour, day, and month boundaries for you when you walk in UTC.',
  }),
  flashcard({
    slug: 'card-missed-run-policies',
    front: 'A scheduler was down while 6 hourly runs came due. Name three policies for what to fire when it restarts.',
    back: '**Latest**: fire only the most recent missed run. **Catch-up**: fire the most recent N missed runs, oldest first. **Skip**: fire none and wait for the next future run.',
    explanation: 'A cache refresh only needs the latest run; a per-hour billing export needs every missed hour; a "good morning" notification is pointless late and should be skipped.',
  }),
  stepsEx({
    slug: 'worked-next-run',
    title: 'Finding the next run',
    prompt: 'Compute `nextRun("0 */6 * * 1-5", "2026-10-16T19:20:00.000Z")`. 2026-10-16 is a Friday. Predict each step.',
    steps: [
      { text: 'Drop the seconds and start one minute after the given moment: Friday 19:21. Friday is day 5, inside `1-5`, so the day matches.',
        question: 'Which hours does `*/6` allow, and what happens at 19:21?', options: ['0, 6, 12, 18; hour 19 fails, so jump to 20:00', '6, 12, 18, 24; hour 19 is between, so it matches', 'Every hour; it matches'], answer: 0 },
      { text: 'Hours 0, 6, 12, 18 are allowed. 19, 20, 21, 22, 23 all fail, and each failure jumps to the next hour. The next jump crosses midnight into Saturday 00:00.',
        question: 'Does Saturday 00:00 match?', options: ['No: Saturday (6) is outside 1-5, so jump to the next midnight', 'Yes: hour 0 and minute 0 are both allowed, so the run fires then', 'Only if day of month is restricted'], answer: 0 },
      { text: 'Saturday fails the day check and so does Sunday, each jumping a whole day. Monday 2026-10-19 00:00: day 1 is allowed, hour 0 is allowed, minute 0 is allowed.',
        question: 'What is the result?', options: ['2026-10-19T00:00:00.000Z', '2026-10-17T00:00:00.000Z', '2026-10-16T18:00:00.000Z'], answer: 0 },
      { text: 'The answer is `2026-10-19T00:00:00.000Z`. Skipping by day and by hour reached it in about ten checks instead of thousands of minute steps.' },
    ],
    hints: ['Check the day first, then the hour, then the minute.'],
    explanation: 'Checking the coarsest unit first and jumping past whole days or hours keeps next-run calculations fast even for schedules that fire once a year.',
  }),
  fnEx({
    slug: 'next-run',
    title: 'Compute the next run',
    prompt:
      'Export `nextRun(expr, fromIso)` returning the ISO string (`toISOString()` format) of the first minute **strictly after** `fromIso` that matches the cron expression, in UTC. Return `null` if nothing matches within 5 years. The starter provides `parseCron(expr)` and `matches(c, date)` / `dayMatches(c, date)` helpers. Walking one minute at a time works but is slow for rare schedules; jump to the next midnight when the day does not match, and to the next hour when the hour does not match.',
    fn: 'nextRun',
    cases: [
      ['*/15 * * * *', '2026-10-17T10:07:30.000Z'],
      ['*/15 * * * *', '2026-10-17T10:15:00.000Z'],
      ['30 9 * * 1', '2026-10-17T10:00:00.000Z'],
      ['0 0 1 * *', '2026-12-15T12:00:00.000Z'],
      ['0 12 29 2 *', '2026-03-01T00:00:00.000Z'],
      ['0 9 13 * 5', '2026-10-17T00:00:00.000Z'],
      ['59 23 31 12 *', '2026-12-31T23:59:00.000Z'],
      ['0 0 30 2 *', '2026-01-01T00:00:00.000Z'],
    ].map(([e, f]) => ({ args: [e, f], expect: refNext(e, f) })),
    starter: S('nextRun(expr, fromIso)', CRON_PRELUDE),
    solution: code`
      ${'__CRON__'}

      ${'__NEXT__'}

      export function nextRun(expr, fromIso) {
        const ms = nextRunMs(parseCron(expr), Date.parse(fromIso));
        return ms === null ? null : new Date(ms).toISOString();
      }
    `.replace('__CRON__', () => CRON_PRELUDE).replace('__NEXT__', () => NEXT_RUN_IMPL),
    hints: ['Copy the date, `setUTCSeconds(0, 0)`, then add one minute so the result is strictly after the start.', 'If `dayMatches` fails, `d.setUTCHours(24, 0, 0, 0)` jumps to the next midnight.', 'Stop after 5 years of simulated time and return `null` (February 30 never happens).'],
    explanation: 'The checks go from coarse to fine so most candidate minutes are skipped in bulk. The 5-year limit covers leap-day schedules (`0 12 29 2 *` waits until 2028) while guaranteeing an impossible schedule returns `null` instead of looping forever.',
    skills: ['background-jobs', 'date-math'],
  }),
  fnEx({
    slug: 'runs-between',
    title: 'All runs in a window',
    prompt: 'Export `runsBetween(expr, fromIso, toIso)` returning every matching run time as ISO strings with `fromIso < t <= toIso`, in order (at most 1000). The starter provides `parseCron`, `dayMatches`, `matches`, and `nextRunMs(c, fromMs)`, which returns the next matching time in ms strictly after `fromMs` (or `null`).',
    fn: 'runsBetween',
    cases: [
      ['0 */6 * * *', '2026-10-17T00:00:00.000Z', '2026-10-18T00:00:00.000Z'],
      ['*/20 9 * * *', '2026-10-17T09:10:00.000Z', '2026-10-17T10:00:00.000Z'],
      ['0 0 1 1 *', '2026-10-17T00:00:00.000Z', '2026-12-31T00:00:00.000Z'],
      ['30 8 * * 1-5', '2026-10-16T08:30:00.000Z', '2026-10-21T08:30:00.000Z'],
    ].map(([e, f, to]) => ({ args: [e, f, to], expect: refRuns(e, f, to) })),
    starter: S('runsBetween(expr, fromIso, toIso)', `${CRON_PRELUDE}\n\n${NEXT_RUN_IMPL}`),
    solution: code`
      ${'__CRON__'}

      ${'__NEXT__'}

      export function runsBetween(expr, fromIso, toIso) {
        const c = parseCron(expr);
        const to = Date.parse(toIso);
        const out = [];
        let t = nextRunMs(c, Date.parse(fromIso));
        while (t !== null && t <= to && out.length < 1000) {
          out.push(new Date(t).toISOString());
          t = nextRunMs(c, t);
        }
        return out;
      }
    `.replace('__CRON__', () => CRON_PRELUDE).replace('__NEXT__', () => NEXT_RUN_IMPL),
    hints: ['Call `nextRunMs` repeatedly, feeding each result back in as the new start.', 'The start is exclusive and the end is inclusive.'],
    explanation: 'Every scheduler feature that deals with gaps (missed runs, backfills, previews in an admin UI) is built on "list the runs between two moments". Exclusive start and inclusive end mean consecutive windows never count a run twice.',
    skills: ['background-jobs', 'date-math'],
  }),
  parsonsEx({
    slug: 'parsons-scheduler-tick',
    title: 'A scheduler tick',
    prompt: 'Arrange the lines into `tick(schedules, now, enqueue)`: for every schedule whose `nextRunAt` has arrived, enqueue the run with its scheduled time, then advance `nextRunAt` with `s.next(previousRunAt)`.',
    lines: [
      'function tick(schedules, now, enqueue) {',
      '  for (const s of schedules) {',
      '    if (s.nextRunAt > now) continue;',
      '    enqueue(s.name, { scheduledFor: s.nextRunAt });',
      '    s.nextRunAt = s.next(s.nextRunAt);',
      '  }',
      '}',
    ],
    distractors: ['    if (s.nextRunAt < now) continue;'],
    hints: ['Skip schedules that are not due yet.', 'The payload needs the run time before it is advanced.'],
    explanation: 'A schedule is skipped only when its run is still in the future, so a run due exactly at `now` fires. The enqueue uses the old `nextRunAt` as `scheduledFor` (useful as a dedupe key), and only then is it advanced. The distractor skips the due schedules and fires the future ones.',
    skills: ['background-jobs'],
  }),
  spotEx({
    slug: 'spot-late-by-one-tick',
    title: 'Always one minute late',
    prompt: 'An hourly job is due at exactly 09:00:00.000. The scheduler ticks exactly on each minute boundary. The job runs at 09:01, 10:01, 11:01, always one tick late. Click the buggy line.',
    code: code`
      function tick(schedules, now, enqueue) {
        for (const s of schedules) {
          if (s.nextRunAt < now) {
            enqueue(s.name);
            s.nextRunAt += s.everyMs;
          }
        }
      }`,
    bugLines: [3],
    hints: ['At 09:00:00.000, `nextRunAt` equals `now`. Is the run considered due?'],
    explanation: 'Line 3 uses `<`, so a run due exactly at the tick time is not due until the following tick. Using `<=` fires it on time.',
    skills: ['debugging', 'background-jobs'],
  }),
  codeEx({
    slug: 'claim-run-sql',
    title: 'Claim a run across replicas (SQLite)',
    prompt:
      'Two scheduler replicas share a real SQLite table `schedule_runs (schedule TEXT, run_at TEXT, claimed_by TEXT, PRIMARY KEY (schedule, run_at))`. Export `claimRun(db, schedule, runAt, instanceId)`: try to insert the claim with `INSERT OR IGNORE`, then return the `claimed_by` value stored for that `(schedule, runAt)`. The caller enqueues only if the returned owner is itself.',
    starter: S('claimRun(db, schedule, runAt, instanceId)'),
    solution: code`
      export function claimRun(db, schedule, runAt, instanceId) {
        db.prepare('INSERT OR IGNORE INTO schedule_runs (schedule, run_at, claimed_by) VALUES (?, ?, ?)').run(schedule, runAt, instanceId);
        return db.prepare('SELECT claimed_by FROM schedule_runs WHERE schedule = ? AND run_at = ?').get(schedule, runAt).claimed_by;
      }
    `,
    tests: [
      t('the first claim wins and both replicas agree', `${SQLITE}\n${has('claimRun')}
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE schedule_runs (schedule TEXT NOT NULL, run_at TEXT NOT NULL, claimed_by TEXT NOT NULL, PRIMARY KEY (schedule, run_at))');
        const at = '2026-10-19T09:30:00.000Z';
        assert.equal(mod.claimRun(db, 'daily-report', at, 'A'), 'A');
        assert.equal(mod.claimRun(db, 'daily-report', at, 'B'), 'A', 'B sees that A owns the run');
        assert.equal(mod.claimRun(db, 'daily-report', '2026-10-20T09:30:00.000Z', 'B'), 'B');
        assert.equal(mod.claimRun(db, 'cleanup', at, 'B'), 'B', 'different schedules do not collide');
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM schedule_runs').get().n, 3);`),
      t('only the owner enqueues', `${SQLITE}\n${has('claimRun')}
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE schedule_runs (schedule TEXT NOT NULL, run_at TEXT NOT NULL, claimed_by TEXT NOT NULL, PRIMARY KEY (schedule, run_at))');
        const enqueued = [];
        for (const instance of ['A', 'B', 'C', 'B'])
          if (mod.claimRun(db, 'invoice', '2026-11-01T00:00:00.000Z', instance) === instance) enqueued.push(instance);
        assert.deepStrictEqual(enqueued, ['A']);`),
      t('an existing claim is never overwritten', `${SQLITE} ${has('claimRun')} const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE schedule_runs (schedule TEXT NOT NULL, run_at TEXT NOT NULL, claimed_by TEXT NOT NULL, PRIMARY KEY (schedule, run_at))'); const at = '2026-10-19T09:30:00.000Z'; db.prepare('INSERT INTO schedule_runs VALUES (?, ?, ?)').run('report', at, 'Z'); assert.equal(mod.claimRun(db, 'report', at, 'A'), 'Z'); assert.equal(mod.claimRun(db, 'report', '2026-10-19T09:31:00.000Z', 'A'), 'A'); assert.equal(mod.claimRun(db, 'report', '2026-10-19T09:31:00.000Z', 'A'), 'A', 'claiming again is harmless'); assert.deepStrictEqual(db.prepare('SELECT claimed_by FROM schedule_runs ORDER BY run_at').all().map((r) => r.claimed_by), ['Z', 'A']);`),
    ],
    hints: ['`INSERT OR IGNORE` does nothing when the primary key already exists.', 'Read back the row to learn who owns it.'],
    explanation: 'The composite primary key turns "who fires this run?" into a race the database settles atomically. Each replica asks the same question and gets the same answer, so exactly one enqueues even when both tick at the same instant.',
    skills: ['background-jobs', 'idempotency'],
  }),
  fnEx({
    slug: 'missed-runs',
    title: 'Missed-run policies',
    prompt:
      'Export `missedRuns(expr, lastRunIso, nowIso, policy, maxCatchUp = 5)`. Let `due` be the runs with `lastRunIso < t <= nowIso` (oldest first). Return ISO strings: `"skip"` returns `[]`; `"latest"` returns only the last due run (or `[]`); `"catch-up"` returns the **most recent** `maxCatchUp` due runs, oldest first. The starter provides `runsBetweenMs(expr, fromMs, toMs)`.',
    fn: 'missedRuns',
    cases: [
      { args: ['0 * * * *', '2026-10-17T03:00:00.000Z', '2026-10-17T09:30:00.000Z', 'latest'], expect: ['2026-10-17T09:00:00.000Z'] },
      { args: ['0 * * * *', '2026-10-17T03:00:00.000Z', '2026-10-17T09:30:00.000Z', 'catch-up', 3], expect: ['2026-10-17T07:00:00.000Z', '2026-10-17T08:00:00.000Z', '2026-10-17T09:00:00.000Z'] },
      { args: ['0 * * * *', '2026-10-17T03:00:00.000Z', '2026-10-17T09:30:00.000Z', 'catch-up'], expect: ['2026-10-17T05:00:00.000Z', '2026-10-17T06:00:00.000Z', '2026-10-17T07:00:00.000Z', '2026-10-17T08:00:00.000Z', '2026-10-17T09:00:00.000Z'] },
      { args: ['0 * * * *', '2026-10-17T03:00:00.000Z', '2026-10-17T09:30:00.000Z', 'skip'], expect: [] },
      { args: ['0 * * * *', '2026-10-17T09:00:00.000Z', '2026-10-17T09:30:00.000Z', 'latest'], expect: [] },
      { args: ['30 2 * * *', '2026-10-14T02:30:00.000Z', '2026-10-17T02:30:00.000Z', 'catch-up', 10], expect: ['2026-10-15T02:30:00.000Z', '2026-10-16T02:30:00.000Z', '2026-10-17T02:30:00.000Z'] },
    ],
    starter: S('missedRuns(expr, lastRunIso, nowIso, policy, maxCatchUp = 5)', RUNS_PRELUDE),
    solution: code`
      ${'__RUNS__'}

      export function missedRuns(expr, lastRunIso, nowIso, policy, maxCatchUp = 5) {
        const due = runsBetweenMs(expr, Date.parse(lastRunIso), Date.parse(nowIso)).map((ms) => new Date(ms).toISOString());
        if (policy === 'latest') return due.slice(-1);
        if (policy === 'catch-up') return due.slice(Math.max(0, due.length - maxCatchUp));
        return [];
      }
    `.replace('__RUNS__', () => RUNS_PRELUDE),
    hints: ['Compute all due runs once, then pick by policy.', '`slice(-1)` of an empty array is `[]`.'],
    explanation: 'Catch-up keeps the most recent runs because they matter most and caps the count so a week of downtime does not unleash 168 hourly jobs at once. Which policy fits depends on whether each run carries unique work (billing per hour) or just refreshes state (latest is enough).',
    skills: ['background-jobs'],
  }),
  codeEx({
    slug: 'cron-scheduler',
    title: 'Challenge: a replicated cron scheduler',
    difficulty: 3,
    prompt:
      'Export `createScheduler({ clock, schedules, enqueue, claims, instanceId })`. `clock.now()` returns ms. Each schedule is `{ name, cron, missed, maxCatchUp }` with `missed` either `"latest"` or `"catch-up"` (`maxCatchUp` defaults to 5). `claims` is a `Map` **shared** by all replicas. The starter provides `runsBetweenMs(expr, fromMs, toMs)` (exclusive start, inclusive end).\n\n' +
      'Return `{ tick() }`. Each schedule remembers the time it was last checked, starting at `clock.now()` when the scheduler is created (runs in the past never fire). `tick()`:\n\n' +
      '1. For each schedule in order, take its runs in `(lastChecked, now]` and keep the last one (`latest`) or the last `maxCatchUp` (`catch-up`), oldest first.\n' +
      '2. For each kept run, build the key `<name>@<ISO time>`. If `claims` does not have the key, set it to `instanceId` and call `enqueue(name, { scheduledFor: <ISO time> })`.\n' +
      '3. Set the schedule\'s `lastChecked` to `now`.\n\n' +
      'Return the keys this instance fired during the tick, in order.',
    starter: S('createScheduler({ clock, schedules, enqueue, claims, instanceId })', RUNS_PRELUDE),
    solution: code`
      ${'__RUNS__'}

      export function createScheduler({ clock, schedules, enqueue, claims, instanceId }) {
        const state = schedules.map((s) => ({ ...s, lastChecked: clock.now() }));
        return {
          tick() {
            const now = clock.now();
            const fired = [];
            for (const s of state) {
              const runs = runsBetweenMs(s.cron, s.lastChecked, now);
              const keep = s.missed === 'catch-up' ? runs.slice(Math.max(0, runs.length - (s.maxCatchUp ?? 5))) : runs.slice(-1);
              for (const ms of keep) {
                const at = new Date(ms).toISOString();
                const key = s.name + '@' + at;
                if (claims.has(key)) continue;
                claims.set(key, instanceId);
                enqueue(s.name, { scheduledFor: at });
                fired.push(key);
              }
              s.lastChecked = now;
            }
            return fired;
          },
        };
      }
    `.replace('__RUNS__', () => RUNS_PRELUDE),
    tests: [
      t('two replicas share claims; policies apply after a gap', `${CLOCK}\n${has('createScheduler')}
        const clock = makeClock(Date.parse('2026-10-17T08:59:30.000Z'));
        const claims = new Map(); const jobs = [];
        const schedules = [{ name: 'hourly-report', cron: '0 * * * *', missed: 'latest' }, { name: 'sync', cron: '*/15 * * * *', missed: 'catch-up', maxCatchUp: 2 }];
        const A = mod.createScheduler({ clock, schedules, claims, instanceId: 'A', enqueue: (name, p) => jobs.push(['A', name, p.scheduledFor]) });
        const B = mod.createScheduler({ clock, schedules, claims, instanceId: 'B', enqueue: (name, p) => jobs.push(['B', name, p.scheduledFor]) });
        clock.advance(30000);
        assert.deepStrictEqual(A.tick(), ['hourly-report@2026-10-17T09:00:00.000Z', 'sync@2026-10-17T09:00:00.000Z']);
        assert.deepStrictEqual(B.tick(), [], 'B finds both runs already claimed');
        clock.set(Date.parse('2026-10-17T09:50:00.000Z'));
        assert.deepStrictEqual(B.tick(), ['sync@2026-10-17T09:30:00.000Z', 'sync@2026-10-17T09:45:00.000Z'], 'catch-up keeps the last 2 of 3');
        assert.deepStrictEqual(A.tick(), []);
        clock.set(Date.parse('2026-10-17T12:10:00.000Z'));
        assert.deepStrictEqual(A.tick(), ['hourly-report@2026-10-17T12:00:00.000Z', 'sync@2026-10-17T11:45:00.000Z', 'sync@2026-10-17T12:00:00.000Z']);
        assert.deepStrictEqual(jobs.map((j) => j.join(' ')), [
          'A hourly-report 2026-10-17T09:00:00.000Z', 'A sync 2026-10-17T09:00:00.000Z',
          'B sync 2026-10-17T09:30:00.000Z', 'B sync 2026-10-17T09:45:00.000Z',
          'A hourly-report 2026-10-17T12:00:00.000Z', 'A sync 2026-10-17T11:45:00.000Z', 'A sync 2026-10-17T12:00:00.000Z',
        ]);
        assert.equal(claims.get('sync@2026-10-17T09:30:00.000Z'), 'B');`),
      t('nothing fires for the past or twice for the same window', `${CLOCK}\n${has('createScheduler')}
        const clock = makeClock(Date.parse('2026-10-17T09:00:00.000Z'));
        const claims = new Map(); const jobs = [];
        const s = mod.createScheduler({ clock, claims, instanceId: 'solo', schedules: [{ name: 'daily', cron: '0 9 * * *', missed: 'catch-up' }], enqueue: (n, p) => jobs.push(p.scheduledFor) });
        assert.deepStrictEqual(s.tick(), [], 'the run at creation time is not after lastChecked');
        clock.advance(24 * 3600 * 1000);
        assert.deepStrictEqual(s.tick(), ['daily@2026-10-18T09:00:00.000Z']);
        assert.deepStrictEqual(s.tick(), [], 'a second tick at the same time fires nothing');
        clock.advance(3 * 24 * 3600 * 1000);
        assert.deepStrictEqual(s.tick().length, 3, 'default maxCatchUp is 5, and only 3 runs were missed');
        assert.equal(jobs.length, 4);`),
      t('latest fires only the newest missed run; claims by others are respected', `${CLOCK} ${has('createScheduler')} const clock = makeClock(Date.parse('2026-10-17T00:00:30.000Z')); const claims = new Map(); const jobs = []; const s = mod.createScheduler({ clock, claims, instanceId: 'A', schedules: [{ name: 'nightly', cron: '0 0 * * *', missed: 'latest' }], enqueue: (name, p) => jobs.push([name, p]) }); clock.set(Date.parse('2026-10-20T00:00:30.000Z')); assert.deepStrictEqual(s.tick(), ['nightly@2026-10-20T00:00:00.000Z']); assert.deepStrictEqual(jobs, [['nightly', { scheduledFor: '2026-10-20T00:00:00.000Z' }]]); claims.set('nightly@2026-10-21T00:00:00.000Z', 'X'); clock.set(Date.parse('2026-10-21T00:00:30.000Z')); assert.deepStrictEqual(s.tick(), []); assert.equal(jobs.length, 1); assert.equal(claims.get('nightly@2026-10-21T00:00:00.000Z'), 'X');`),
    ],
    hints: ['Copy the schedules into per-instance state with a `lastChecked` field set at creation.', 'Choose the runs to keep by policy, then claim each one through the shared `Map` before enqueuing.', 'Update `lastChecked` after processing a schedule, even when nothing fired.'],
    explanation: 'Three ideas make this scheduler safe to run on several machines: deterministic run keys, a shared claim checked before every enqueue, and per-schedule policies for runs that came due while nobody was ticking. In production the `Map` becomes the SQLite (or Postgres) claim table from the earlier exercise.',
    skills: ['background-jobs', 'idempotency'],
  }),
  fnEx({
    slug: 'plan-restart',
    title: 'Plan what fires after downtime',
    reviewOf: ref(M, 'next-run', 'cron-scheduler'),
    prompt:
      'Before restarting a scheduler that was down, an operator wants a preview. Export `planRestart(schedules, downAtIso, upAtIso)`. Each schedule is `{ name, cron, missed, maxCatchUp }` with `missed` one of `"skip"`, `"latest"`, `"catch-up"` (`maxCatchUp` defaults to 3). For each schedule take the runs in `(downAt, upAt]` and apply its policy as in `missedRuns`. Return one merged list of `{ name, runAt }` sorted by `runAt`, ties by `name`. The starter provides `runsBetweenMs`.',
    fn: 'planRestart',
    cases: [
      { args: [[
        { name: 'cache-refresh', cron: '*/10 * * * *', missed: 'latest' },
        { name: 'billing', cron: '0 * * * *', missed: 'catch-up' },
        { name: 'digest', cron: '0 8 * * *', missed: 'skip' },
        { name: 'audit', cron: '0 * * * *', missed: 'catch-up', maxCatchUp: 1 },
      ], '2026-10-17T03:20:00.000Z', '2026-10-17T08:05:00.000Z'], expect: [
        { name: 'billing', runAt: '2026-10-17T06:00:00.000Z' },
        { name: 'billing', runAt: '2026-10-17T07:00:00.000Z' },
        { name: 'audit', runAt: '2026-10-17T08:00:00.000Z' },
        { name: 'billing', runAt: '2026-10-17T08:00:00.000Z' },
        { name: 'cache-refresh', runAt: '2026-10-17T08:00:00.000Z' },
      ] },
      { args: [[{ name: 'x', cron: '0 0 1 1 *', missed: 'catch-up' }], '2026-10-17T00:00:00.000Z', '2026-10-18T00:00:00.000Z'], expect: [] },
      { args: [[{"name":"zeta","cron":"0 * * * *","missed":"catch-up"},{"name":"alpha","cron":"0 * * * *","missed":"latest"},{"name":"mid","cron":"*/30 * * * *","missed":"skip"}],"2026-10-17T00:00:00.000Z","2026-10-17T05:00:00.000Z"], expect: [{"name":"zeta","runAt":"2026-10-17T03:00:00.000Z"},{"name":"zeta","runAt":"2026-10-17T04:00:00.000Z"},{"name":"alpha","runAt":"2026-10-17T05:00:00.000Z"},{"name":"zeta","runAt":"2026-10-17T05:00:00.000Z"}], label: "edge: default maxCatchUp is 3, ties sorted by name, skip adds nothing" },
    ],
    starter: S('planRestart(schedules, downAtIso, upAtIso)', RUNS_PRELUDE),
    solution: code`
      ${'__RUNS__'}

      export function planRestart(schedules, downAtIso, upAtIso) {
        const out = [];
        for (const s of schedules) {
          const due = runsBetweenMs(s.cron, Date.parse(downAtIso), Date.parse(upAtIso));
          let keep = [];
          if (s.missed === 'latest') keep = due.slice(-1);
          else if (s.missed === 'catch-up') keep = due.slice(Math.max(0, due.length - (s.maxCatchUp ?? 3)));
          for (const ms of keep) out.push({ name: s.name, runAt: new Date(ms).toISOString() });
        }
        return out.sort((a, b) => (a.runAt < b.runAt ? -1 : a.runAt > b.runAt ? 1 : a.name.localeCompare(b.name)));
      }
    `.replace('__RUNS__', () => RUNS_PRELUDE),
    hints: ['ISO strings in the same format sort correctly as plain strings.', 'Apply each schedule\'s own policy before merging.'],
    explanation: 'A dry-run preview lets an operator see that billing will backfill three hours while the digest is skipped, before anything is enqueued. It reuses the same policy logic as the live scheduler, which is exactly why that logic should be a pure function.',
    skills: ['background-jobs'],
  }),
]);

export default module_(M, 'Scheduled & Cron Jobs', [cronParsing, nextRunLesson]);
