import { lesson, module_, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import systemsView from './systems-view.mjs';

// ---------- Lesson: ranges & overlap ----------

const rangesOverlapLesson = lesson(
  'ranges-and-overlap',
  'Date ranges & overlap',
  `
## Half-open ranges and the overlap formula

Bookings, meetings, promotions, report windows — all of them are **ranges**: a start instant and an end instant. The professional convention is **half-open** \`[start, end)\`: the start belongs to the range, the end does not. A meeting from 10:00 to 11:00 and the next from 11:00 to 12:00 share the instant 11:00 on paper, but half-open semantics put it in exactly one of them — no double-booking at the boundary.

Two half-open ranges overlap exactly when **each starts before the other ends**:

\`\`\`js
const overlaps = aStart < bEnd && bStart < aEnd;        // the formula
const overlapMs = Math.max(0,
  Math.min(aEnd, bEnd) - Math.max(aStart, bStart));     // and its size
\`\`\`

Line by line (all values epoch ms): the first line is the entire overlap test — strict \`<\` on both sides is what makes touching ranges NOT overlap. The second line measures the shared stretch: the overlap runs from the later start to the earlier end, and clamping with \`Math.max(0, ...)\` turns the negative "gap" of disjoint ranges into zero.

To walk the **days** of a range, start at a UTC midnight and step by 86,400,000 ms, collecting \`toISOString().slice(0, 10)\` labels as you go — every UTC day is exactly one step, leap days included.

### Common mistakes

- Using \`<=\` in the overlap test, which declares back-to-back meetings "in conflict".
- Writing the overlap test as four cases (a-starts-inside-b, b-starts-inside-a, ...) — the two-comparison formula covers every case, including full containment.
- Hotel-math off-by-one: a stay from the 10th to the 13th is **3 nights** (end minus start), but a *calendar listing* of the 10th through the 13th inclusive is 4 days. Know which one you are counting.
`,
  [
    quiz({
      slug: 'quiz-touching-ranges',
      prompt:
        'Meeting A is `[10:00, 12:00)` and meeting B is `[12:00, 14:00)` (half-open). Do they overlap?',
      options: [
        'No — in half-open semantics a range ends BEFORE its end instant, so 12:00 belongs only to B',
        'Yes — they share the instant 12:00',
        'Yes — ranges that touch at 12:00 always share that one millisecond, so they count as overlapping',
        'It depends on the timezone',
      ],
      answer: 0,
      skills: ['calendar-logic'],
      explanation:
        'A half-open range [start, end) excludes its end, so meeting A is over the moment 12:00 arrives and B owns that instant alone. The overlap formula agrees: aStart < bEnd is true, but bStart < aEnd (12:00 < 12:00) is false. This boundary discipline is why calendars built on half-open ranges never report back-to-back meetings as conflicts — and timezones are irrelevant once everything is an epoch number.',
    }),
    outputEx({
      slug: 'output-overlap-formula',
      code: code`
        const aStart = Date.parse('2024-03-10T10:00:00Z');
        const aEnd = Date.parse('2024-03-10T12:00:00Z');
        const bStart = Date.parse('2024-03-10T11:00:00Z');
        const bEnd = Date.parse('2024-03-10T13:00:00Z');
        console.log(aStart < bEnd && bStart < aEnd);
        console.log(Math.min(aEnd, bEnd) - Math.max(aStart, bStart));
        console.log(aStart < bEnd && bStart < aEnd && Math.max(aStart, bStart) >= aStart);
      `,
      skills: ['calendar-logic'],
      hints: ['The ranges share 11:00-12:00. How long is that in ms?'],
      explanation:
        'The ranges overlap (each starts before the other ends), so the first line prints true. The shared stretch runs from the later start (11:00) to the earlier end (12:00): exactly 3,600,000 ms. The third line is a sanity identity — the overlap always begins at or after each range’s own start — and prints true.',
    }),
    ...variants(
      [
        {
          slug: 'ranges-overlap', fn: 'rangesOverlap',
          desc: 'returns `true` when the half-open ranges `[aStartIso, aEndIso)` and `[bStartIso, bEndIso)` overlap (args: aStartIso, aEndIso, bStartIso, bEndIso)',
          cases: [
            { args: ['2024-03-10T10:00:00Z', '2024-03-10T12:00:00Z', '2024-03-10T11:00:00Z', '2024-03-10T13:00:00Z'], expect: true },
            { args: ['2024-03-10T10:00:00Z', '2024-03-10T12:00:00Z', '2024-03-10T12:00:00Z', '2024-03-10T14:00:00Z'], expect: false },
            { args: ['2024-03-10T10:00:00Z', '2024-03-10T11:00:00Z', '2024-03-10T12:00:00Z', '2024-03-10T13:00:00Z'], expect: false },
            { args: ['2024-03-10T10:00:00Z', '2024-03-10T14:00:00Z', '2024-03-10T11:00:00Z', '2024-03-10T12:00:00Z'], expect: true },
          ],
          sol: code`
            export function rangesOverlap(aStartIso, aEndIso, bStartIso, bEndIso) {
              return Date.parse(aStartIso) < Date.parse(bEndIso) && Date.parse(bStartIso) < Date.parse(aEndIso);
            }
          `,
          nudge: "Ranges that only touch (one ends exactly when the other starts) do not overlap when ends are exclusive.",
          hint: 'Each range must start before the other ends — two strict < comparisons.',
          why: 'The two-comparison formula covers every spatial arrangement: partial overlap, full containment (case four — B sits entirely inside A), and both disjoint orders. Strict < on both sides implements half-open semantics, which is why the touching case is false: back-to-back bookings are not conflicts.',
        },
        {
          slug: 'overlap-minutes', vocab: ['date-math'], fn: 'overlapMinutes',
          desc: 'returns how many whole minutes the half-open ranges share, 0 when they do not overlap (args: aStartIso, aEndIso, bStartIso, bEndIso)',
          cases: [
            { args: ['2024-03-10T10:00:00Z', '2024-03-10T12:00:00Z', '2024-03-10T11:00:00Z', '2024-03-10T13:00:00Z'], expect: 60 },
            { args: ['2024-03-10T10:00:00Z', '2024-03-10T12:00:00Z', '2024-03-10T11:30:00Z', '2024-03-10T13:00:00Z'], expect: 30 },
            { args: ['2024-03-10T10:00:00Z', '2024-03-10T14:00:00Z', '2024-03-10T11:00:00Z', '2024-03-10T12:00:00Z'], expect: 60 },
            { args: ['2024-03-10T10:00:00Z', '2024-03-10T11:00:00Z', '2024-03-10T12:00:00Z', '2024-03-10T13:00:00Z'], expect: 0 },
          ],
          sol: code`
            export function overlapMinutes(aStartIso, aEndIso, bStartIso, bEndIso) {
              const start = Math.max(Date.parse(aStartIso), Date.parse(bStartIso));
              const end = Math.min(Date.parse(aEndIso), Date.parse(bEndIso));
              return Math.max(0, end - start) / 60000;
            }
          `,
          nudge: "The shared part starts at the later start and ends at the earlier end.",
          hint: 'Later start to earlier end; clamp the difference at 0 before converting to minutes.',
          why: 'The overlap of two ranges is itself a range — from the later start to the earlier end — and its length is one subtraction. When the ranges are disjoint that subtraction goes negative, and the Math.max(0, ...) clamp converts "they miss each other by an hour" into the honest answer: zero shared minutes. Case three shows containment: the inner range is its own overlap.',
        },
        {
          slug: 'range-contains-range', fn: 'rangeContainsRange',
          desc: 'returns `true` when the half-open outer range fully contains the inner one (args: outerStartIso, outerEndIso, innerStartIso, innerEndIso)',
          cases: [
            { args: ['2024-03-10T10:00:00Z', '2024-03-10T14:00:00Z', '2024-03-10T11:00:00Z', '2024-03-10T12:00:00Z'], expect: true },
            { args: ['2024-03-10T10:00:00Z', '2024-03-10T14:00:00Z', '2024-03-10T10:00:00Z', '2024-03-10T14:00:00Z'], expect: true },
            { args: ['2024-03-10T10:00:00Z', '2024-03-10T14:00:00Z', '2024-03-10T13:00:00Z', '2024-03-10T15:00:00Z'], expect: false },
          ],
          sol: code`
            export function rangeContainsRange(outerStartIso, outerEndIso, innerStartIso, innerEndIso) {
              return Date.parse(outerStartIso) <= Date.parse(innerStartIso) && Date.parse(innerEndIso) <= Date.parse(outerEndIso);
            }
          `,
          nudge: "The inner range must start no earlier and end no later than the outer one.",
          hint: 'Containment is <= on both ends — a range contains itself.',
          why: 'Containment flips the comparisons to NON-strict: the inner range may share either boundary with the outer, and a range contains itself (case two). This is the check behind "is the requested booking inside business hours?" — where partial overlap (case three) is precisely what must be rejected.',
        },
        {
          slug: 'dates-in-range', vocab: ['date-math'], fn: 'datesInRange',
          desc: "takes two `'YYYY-MM-DD'` dates and returns every date from the first through the last INCLUSIVE as `'YYYY-MM-DD'` strings (args: startYmd, endYmd; start <= end)",
          cases: [
            { args: ['2024-02-27', '2024-03-02'], expect: ['2024-02-27', '2024-02-28', '2024-02-29', '2024-03-01', '2024-03-02'] },
            { args: ['2024-03-10', '2024-03-10'], expect: ['2024-03-10'] },
            { args: ['2023-12-30', '2024-01-02'], expect: ['2023-12-30', '2023-12-31', '2024-01-01', '2024-01-02'] },
          ],
          sol: code`
            export function datesInRange(startYmd, endYmd) {
              const start = Date.parse(startYmd + 'T00:00:00Z');
              const end = Date.parse(endYmd + 'T00:00:00Z');
              const out = [];
              for (let t = start; t <= end; t += 86400000) {
                out.push(new Date(t).toISOString().slice(0, 10));
              }
              return out;
            }
          `,
          nudge: "Turn the date labels into instants you can step through, one day at a time, including the end date.",
          hint: "Anchor both dates at UTC midnight (append 'T00:00:00Z'), then step by 86,400,000 ms.",
          why: "Appending T00:00:00Z pins each date to UTC midnight, making the loop a pure arithmetic walk — one 86,400,000 ms step per day, with <= producing the inclusive listing. The leap-day and year-boundary cases cost nothing because the epoch number line has no idea months exist; slice(0, 10) of the canonical ISO form recovers each day's label.",
        },
        {
          slug: 'count-nights', vocab: ['date-math'], fn: 'countNights',
          desc: "returns the number of nights for a hotel stay checking in on `checkInYmd` and out on `checkOutYmd` — the 10th to the 13th is 3 nights (args: checkInYmd, checkOutYmd)",
          cases: [
            { args: ['2024-03-10', '2024-03-13'], expect: 3 },
            { args: ['2024-03-10', '2024-03-10'], expect: 0 },
            { args: ['2024-02-28', '2024-03-01'], expect: 2 },
          ],
          sol: code`
            export function countNights(checkInYmd, checkOutYmd) {
              const inMs = Date.parse(checkInYmd + 'T00:00:00Z');
              const outMs = Date.parse(checkOutYmd + 'T00:00:00Z');
              return (outMs - inMs) / 86400000;
            }
          `,
          nudge: "Count the days between the two dates without adding one: 10th to 13th is 3 nights.",
          hint: 'Nights are the half-open measure: end minus start in days, no +1.',
          why: "Nights are the half-open count — checkout day is not slept through — so the answer is a plain subtraction in days with no +1 anywhere. Contrast with datesInRange, where the inclusive calendar listing of the same stay has one MORE entry than the nights count. The leap-year case (Feb 28 → Mar 1 of 2024 is 2 nights, crossing Feb 29) falls out of epoch arithmetic untouched.",
        },
        {
          slug: 'same-utc-day', fn: 'isSameUtcDay',
          desc: 'returns `true` when two ISO instants (Z or offset form) fall on the same UTC calendar date (args: aIso, bIso)',
          cases: [
            { args: ['2024-03-10T00:00:00Z', '2024-03-10T23:59:59Z'], expect: true },
            { args: ['2024-03-10T23:59:59Z', '2024-03-11T00:00:00Z'], expect: false },
            { args: ['2024-03-10T20:00:00-05:00', '2024-03-11T01:30:00Z'], expect: true },
          ],
          sol: code`
            export function isSameUtcDay(aIso, bIso) {
              const a = new Date(aIso);
              const b = new Date(bIso);
              return (
                a.getUTCFullYear() === b.getUTCFullYear() &&
                a.getUTCMonth() === b.getUTCMonth() &&
                a.getUTCDate() === b.getUTCDate()
              );
            }
          `,
          nudge: "Two instants an hour apart can still land on different UTC dates. Compare the UTC date, not the input text.",
          hint: 'Compare the three UTC calendar fields — or the toISOString().slice(0, 10) labels.',
          why: '"Same day" is a calendar question, so it reads calendar fields rather than measuring distance — two instants one second apart straddling midnight (case two) are on different days, while two 24 hours apart minus a second are on the same one. The offset case is the trap this function exists for: 20:00 at -05:00 is ALREADY March 11 in UTC, which only the UTC getters notice.',
        },
        {
          slug: 'total-booked-minutes', fn: 'totalBookedMinutes',
          desc: 'takes an array of non-overlapping `{ start, end }` ISO ranges and returns the total booked minutes across all of them',
          cases: [
            { args: [[{ start: '2024-03-10T12:00:00Z', end: '2024-03-10T12:30:00Z' }, { start: '2024-03-10T14:00:00Z', end: '2024-03-10T15:00:00Z' }]], expect: 90 },
            { args: [[]], expect: 0 },
            { args: [[{ start: '2024-03-10T09:15:00Z', end: '2024-03-10T10:00:00Z' }]], expect: 45 },
          ],
          sol: code`
            export function totalBookedMinutes(ranges) {
              let totalMs = 0;
              for (const r of ranges) {
                totalMs += Date.parse(r.end) - Date.parse(r.start);
              }
              return totalMs / 60000;
            }
          `,
          nudge: "Add up the length of each range, then convert units once.",
          hint: 'Sum the (end - start) lengths in ms, convert to minutes once at the end.',
          why: 'Each range contributes its length, and summing lengths is valid precisely because the prompt guarantees no overlaps — overlapping ranges would double-count, which is why the merge challenge below exists. Converting to minutes once at the end, instead of per range, avoids accumulating rounding in intermediate steps.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          skills: ['calendar-logic', ...(p.vocab || [])],
          reviewOf: p.reviewOf,
          starter: `export function ${p.fn}(/* ... */) {\n  // parse to epoch ms; ranges are half-open [start, end)\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'free-slots',
      title: 'Find the free slots in a day',
      prompt: code`
        Export \`freeSlots(dayStartIso, dayEndIso, busy)\` for a "find a meeting time" feature. \`busy\` is an array of \`{ start, end }\`
        half-open ISO ranges, in ANY order, that never overlap each other, although they may touch or stick out past the working day.
        Return the gaps inside \`[dayStart, dayEnd)\` that no busy range covers, as \`{ start, end }\` in canonical \`toISOString\` form,
        sorted by start. Do not return zero-length gaps. A day with no busy ranges is one big free slot.
      `,
      fn: 'freeSlots',
      cases: [
        {
          args: ['2024-03-10T09:00:00Z', '2024-03-10T17:00:00Z', [
            { start: '2024-03-10T12:00:00Z', end: '2024-03-10T13:00:00Z' },
            { start: '2024-03-10T09:00:00Z', end: '2024-03-10T10:00:00Z' },
          ]],
          expect: [
            { start: '2024-03-10T10:00:00.000Z', end: '2024-03-10T12:00:00.000Z' },
            { start: '2024-03-10T13:00:00.000Z', end: '2024-03-10T17:00:00.000Z' },
          ],
        },
        {
          args: ['2024-03-10T09:00:00Z', '2024-03-10T17:00:00Z', []],
          expect: [{ start: '2024-03-10T09:00:00.000Z', end: '2024-03-10T17:00:00.000Z' }],
        },
        {
          args: ['2024-03-10T09:00:00Z', '2024-03-10T17:00:00Z', [
            { start: '2024-03-10T16:00:00Z', end: '2024-03-10T18:00:00Z' },
            { start: '2024-03-10T08:00:00Z', end: '2024-03-10T09:30:00Z' },
          ]],
          expect: [{ start: '2024-03-10T09:30:00.000Z', end: '2024-03-10T16:00:00.000Z' }],
        },
        {
          args: ['2024-03-10T09:00:00Z', '2024-03-10T17:00:00Z', [
            { start: '2024-03-10T11:00:00Z', end: '2024-03-10T12:00:00Z' },
            { start: '2024-03-10T10:00:00Z', end: '2024-03-10T11:00:00Z' },
          ]],
          expect: [
            { start: '2024-03-10T09:00:00.000Z', end: '2024-03-10T10:00:00.000Z' },
            { start: '2024-03-10T12:00:00.000Z', end: '2024-03-10T17:00:00.000Z' },
          ],
        },
        {
          args: ['2024-03-10T09:00:00Z', '2024-03-10T17:00:00Z', [{ start: '2024-03-10T09:00:00Z', end: '2024-03-10T17:00:00Z' }]],
          expect: [],
        },
      ],
      difficulty: 2,
      skills: ['calendar-logic', 'date-math'],
      reviewOf: 'dates-formatting/calendar-logic/ranges-and-overlap/merge-ranges',
      starter: code`
        export function freeSlots(dayStartIso, dayEndIso, busy) {
          // sort busy by start, then walk a cursor from dayStart toward dayEnd
        }
      `,
      solution: code`
        export function freeSlots(dayStartIso, dayEndIso, busy) {
          const dayEnd = Date.parse(dayEndIso);
          let cursor = Date.parse(dayStartIso);
          const sorted = busy
            .map((r) => ({ start: Date.parse(r.start), end: Date.parse(r.end) }))
            .sort((a, b) => a.start - b.start);
          const gaps = [];
          for (const b of sorted) {
            if (cursor >= dayEnd) break;
            if (b.start > cursor) gaps.push({ start: cursor, end: Math.min(b.start, dayEnd) });
            cursor = Math.max(cursor, b.end);
          }
          if (cursor < dayEnd) gaps.push({ start: cursor, end: dayEnd });
          return gaps.map((g) => ({ start: new Date(g.start).toISOString(), end: new Date(g.end).toISOString() }));
        }
      `,
      hints: [
        'Sort the busy ranges by start; then a single cursor ("free from here") can sweep the day.',
        'A gap exists only when the next busy range starts strictly AFTER the cursor, which skips touching ranges.',
        'After each busy range, move the cursor to max(cursor, its end); after the loop, whatever remains before dayEnd is free.',
      ],
      explanation:
        'This is the complement of merging: instead of combining busy time, the sweep emits the spaces between it. Sorting first lets one cursor walk the day, and the strict `b.start > cursor` test is what keeps back-to-back meetings from producing an empty 11:00-11:00 gap. Clipping with Math.min at the day end and starting the cursor at the day start handle busy ranges that stick out past working hours, and the final check after the loop picks up the free stretch at the end of the day.',
    }),
    fnEx({
      slug: 'merge-ranges',
      title: 'Challenge: merge overlapping ranges',
      prompt: code`
        Export \`mergeRanges(ranges)\`. \`ranges\` is an array of \`{ start, end }\` half-open ISO ranges, in any order, possibly overlapping or touching.
        Return a NEW array of merged ranges sorted by start, in canonical \`toISOString\` form, where overlapping or touching ranges
        (next start <= current end) are combined into one. An empty input returns \`[]\`. Do not mutate the input.
      `,
      fn: 'mergeRanges',
      cases: [
        {
          args: [[
            { start: '2024-03-10T12:00:00Z', end: '2024-03-10T14:00:00Z' },
            { start: '2024-03-10T09:00:00Z', end: '2024-03-10T10:00:00Z' },
            { start: '2024-03-10T13:00:00Z', end: '2024-03-10T15:00:00Z' },
          ]],
          expect: [
            { start: '2024-03-10T09:00:00.000Z', end: '2024-03-10T10:00:00.000Z' },
            { start: '2024-03-10T12:00:00.000Z', end: '2024-03-10T15:00:00.000Z' },
          ],
        },
        {
          args: [[
            { start: '2024-03-10T10:00:00Z', end: '2024-03-10T12:00:00Z' },
            { start: '2024-03-10T12:00:00Z', end: '2024-03-10T13:00:00Z' },
          ]],
          expect: [{ start: '2024-03-10T10:00:00.000Z', end: '2024-03-10T13:00:00.000Z' }],
        },
        {
          args: [[
            { start: '2024-03-10T10:00:00Z', end: '2024-03-10T11:00:00Z' },
            { start: '2024-03-10T10:30:00Z', end: '2024-03-10T10:45:00Z' },
          ]],
          expect: [{ start: '2024-03-10T10:00:00.000Z', end: '2024-03-10T11:00:00.000Z' }],
        },
        { args: [[]], expect: [] },
      ],
      difficulty: 3,
      skills: ['calendar-logic'],
      starter: code`
        export function mergeRanges(ranges) {
          // 1) map to epoch-ms pairs  2) sort by start  3) sweep once,
          // extending the last merged range when the next one starts at or before its end
        }
      `,
      solution: code`
        export function mergeRanges(ranges) {
          const sorted = ranges
            .map((r) => ({ start: Date.parse(r.start), end: Date.parse(r.end) }))
            .sort((a, b) => a.start - b.start);
          const merged = [];
          for (const r of sorted) {
            const last = merged[merged.length - 1];
            if (last && r.start <= last.end) {
              last.end = Math.max(last.end, r.end);
            } else {
              merged.push({ start: r.start, end: r.end });
            }
          }
          return merged.map((r) => ({
            start: new Date(r.start).toISOString(),
            end: new Date(r.end).toISOString(),
          }));
        }
      `,
      hints: [
        'Sort by start first — after that, only the LAST merged range can ever absorb the next input.',
        'Touching counts as mergeable: compare with <=, not <.',
        'Extend with Math.max(last.end, r.end) — a contained range (case three) must not SHRINK the merged end.',
      ],
      explanation:
        'Sorting by start converts a quadratic all-pairs problem into one linear sweep: once sorted, any range that overlaps something must overlap the most recent merged range, so a single look-back suffices. The two subtle points live in the hints — <= makes touching ranges coalesce (back-to-back busy blocks become one), and Math.max on the end keeps a fully-contained range from truncating its absorber. Mapping to fresh epoch-ms objects up front is also what makes the function safely non-mutating.',
    }),
  ]
);

// ---------- Lesson: business days & recurrence ----------

const businessRecurrenceLesson = lesson(
  'business-days-recurrence',
  'Business days & recurrence',
  `
## Skipping weekends, finding "the next one"

Deadlines move in **business days**, invoices recur **monthly**, standups land **every weekday** — calendar logic is mostly "advance until a rule is satisfied". The primitives: \`getUTCDay()\` gives the UTC day-of-week (0 = Sunday, 6 = Saturday), and stepping a UTC-midnight epoch by 86,400,000 ms moves exactly one day.

\`\`\`js
function nextBusinessDay(ymd, holidays) {
  let t = Date.parse(ymd + 'T00:00:00Z') + 86400000;   // start at the NEXT day
  while (true) {
    const d = new Date(t);
    const label = d.toISOString().slice(0, 10);
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6 && !holidays.includes(label)) return label;
    t += 86400000;
  }
}
nextBusinessDay('2024-03-08', []);              // '2024-03-11' — Friday jumps the weekend
nextBusinessDay('2024-03-08', ['2024-03-11']);  // '2024-03-12' — holiday Monday also skipped
\`\`\`

Line by line: starting at \`+ 86400000\` makes "next" strictly after the given day. Each candidate is tested against two rules — not a weekend, not in the holiday list — and the loop advances one day until both hold. Holidays travel as plain \`'YYYY-MM-DD'\` strings, compared against the candidate's own label.

For "next Tuesday"-style jumps, skip the loop entirely with **modular arithmetic**: \`(target - current + 7) % 7\` is the days ahead, and turning a 0 into 7 makes the result *strictly* in the future. For "every 14 days from a fixed start", divide the elapsed time by the interval and \`Math.ceil\` to find the first occurrence at or after now.

### Common mistakes

- Testing \`day !== 0 && day !== 6\` but forgetting holidays — or checking holidays against a *locale* date string instead of the UTC label.
- \`(target - current) % 7\` without the \`+ 7\`: JavaScript's \`%\` keeps the sign of the left operand, so past-weekday targets go negative.
- Recurrence by repeated adding in a loop when a divide-and-ceil lands the answer in O(1) — fine at small scale, painful for "next occurrence after 10 years".
`,
  [
    quiz({
      slug: 'quiz-slip-business-day',
      prompt:
        'A report is due Friday 2024-03-08 and slips by ONE business day (no holidays). What is the new due date?',
      options: [
        '2024-03-11 — Monday, because business days skip the weekend',
        '2024-03-09 — Saturday, the next calendar day',
        '2024-03-10 — Sunday',
        '2024-03-12 — Tuesday',
      ],
      answer: 0,
      skills: ['calendar-logic'],
      explanation:
        'One business day after Friday is the next weekday: Monday the 11th. Saturday and Sunday are calendar days but not business days, so they are stepped over without being counted. This is why "N business days" and "N days" diverge by roughly 40% over long stretches — 5 business days is a full calendar week.',
    }),
    outputEx({
      slug: 'output-weekday-step',
      code: code`
        const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const friday = Date.parse('2024-03-08T00:00:00Z');
        console.log(NAMES[new Date(friday).getUTCDay()]);
        console.log(NAMES[new Date(friday + 3 * 86400000).getUTCDay()]);
        console.log((1 - 5 + 7) % 7);
      `,
      skills: ['calendar-logic'],
      hints: ['March 8, 2024 is a Friday; the last line is the "days until Monday from Friday" formula.'],
      explanation:
        'March 8, 2024 has getUTCDay() 5 — Friday. Adding exactly 3 days of milliseconds lands on day 1, Monday. The last line evaluates the modular jump formula: from Friday (5) to Monday (1) is (1 - 5 + 7) % 7 = 3 days ahead — the same answer the first two lines demonstrated by stepping.',
    }),
    ...variants(
      [
        {
          slug: 'is-business-day', fn: 'isBusinessDay',
          desc: "returns `true` when the ISO instant falls on a UTC weekday (Mon-Fri) whose `'YYYY-MM-DD'` label is not in the `holidays` array (args: iso, holidays)",
          cases: [
            { args: ['2024-03-06T12:00:00Z', []], expect: true },
            { args: ['2024-03-09T12:00:00Z', []], expect: false },
            { args: ['2024-03-06T12:00:00Z', ['2024-03-06']], expect: false },
          ],
          sol: code`
            export function isBusinessDay(iso, holidays) {
              const d = new Date(iso);
              const day = d.getUTCDay();
              if (day === 0 || day === 6) return false;
              return !holidays.includes(d.toISOString().slice(0, 10));
            }
          `,
          nudge: "A day must pass two independent checks: it is not a weekend, and it is not a holiday.",
          hint: 'Two rules: getUTCDay() not 0 or 6, and the YYYY-MM-DD label not in the holiday list.',
          why: 'Business-day status is a conjunction of two independent rules, and checking the cheap weekend rule first short-circuits past the array scan. Deriving the holiday-lookup label from toISOString — rather than from the raw input string — keeps offset-form inputs honest: the UTC date is what gets compared, matching how the holidays are declared.',
        },
        {
          slug: 'next-business-day', vocab: ['date-math'], fn: 'nextBusinessDay',
          desc: "takes a `'YYYY-MM-DD'` date and a holidays array and returns the next business day STRICTLY after it, as `'YYYY-MM-DD'` (args: ymd, holidays)",
          cases: [
            { args: ['2024-03-06', []], expect: '2024-03-07' },
            { args: ['2024-03-08', []], expect: '2024-03-11' },
            { args: ['2024-03-08', ['2024-03-11']], expect: '2024-03-12' },
          ],
          sol: code`
            export function nextBusinessDay(ymd, holidays) {
              let t = Date.parse(ymd + 'T00:00:00Z') + 86400000;
              while (true) {
                const d = new Date(t);
                const day = d.getUTCDay();
                const label = d.toISOString().slice(0, 10);
                if (day !== 0 && day !== 6 && !holidays.includes(label)) return label;
                t += 86400000;
              }
            }
          `,
          nudge: "Keep stepping forward one day until a day qualifies, starting from the day after.",
          hint: 'Start one day ahead, then loop: advance by 86,400,000 ms until the candidate passes both rules.',
          why: 'The advance-until-valid loop is THE calendar-logic pattern: move one day, re-test the rules, repeat. Starting the cursor one day ahead encodes "strictly after" — Friday’s next business day must never be Friday itself. The holiday case shows the rules compose: Monday is a weekday, but the holiday list vetoes it and the loop simply keeps walking.',
        },
        {
          slug: 'add-business-days', vocab: ['date-math'], fn: 'addBusinessDays',
          desc: "returns the `'YYYY-MM-DD'` date `n` business days after `ymd` (n >= 1), skipping weekends and the given holidays (args: ymd, n, holidays)",
          cases: [
            { args: ['2024-03-04', 4, []], expect: '2024-03-08' },
            { args: ['2024-03-08', 5, []], expect: '2024-03-15' },
            { args: ['2024-03-08', 2, ['2024-03-11']], expect: '2024-03-13' },
          ],
          sol: code`
            export function addBusinessDays(ymd, n, holidays) {
              let t = Date.parse(ymd + 'T00:00:00Z');
              let remaining = n;
              while (remaining > 0) {
                t += 86400000;
                const d = new Date(t);
                const day = d.getUTCDay();
                const label = d.toISOString().slice(0, 10);
                if (day !== 0 && day !== 6 && !holidays.includes(label)) remaining--;
              }
              return new Date(t).toISOString().slice(0, 10);
            }
          `,
          nudge: "Calendar days and business days are different counters; only qualifying days use up n.",
          hint: 'Step one calendar day at a time, but only DECREMENT the counter on days that qualify.',
          why: 'The counter only ticks on qualifying days while the cursor moves through every day — that separation is the whole algorithm. Case three traces it: Monday the 11th is a holiday (cursor moves, counter holds), Tuesday counts as day one, Wednesday as day two. Multiplying n by 86,400,000 up front would be the classic wrong answer, counting weekends it was supposed to skip.',
        },
        {
          slug: 'business-days-between', vocab: ['date-math'], fn: 'businessDaysBetween',
          desc: "counts the business days from `startYmd` (inclusive) to `endYmd` (EXCLUSIVE), skipping weekends and holidays (args: startYmd, endYmd, holidays; start <= end)",
          cases: [
            { args: ['2024-03-04', '2024-03-11', []], expect: 5 },
            { args: ['2024-03-08', '2024-03-11', []], expect: 1 },
            { args: ['2024-03-04', '2024-03-11', ['2024-03-06']], expect: 4 },
            { args: ['2024-03-04', '2024-03-04', []], expect: 0 },
          ],
          sol: code`
            export function businessDaysBetween(startYmd, endYmd, holidays) {
              const end = Date.parse(endYmd + 'T00:00:00Z');
              let count = 0;
              for (let t = Date.parse(startYmd + 'T00:00:00Z'); t < end; t += 86400000) {
                const d = new Date(t);
                const day = d.getUTCDay();
                if (day !== 0 && day !== 6 && !holidays.includes(d.toISOString().slice(0, 10))) count++;
              }
              return count;
            }
          `,
          nudge: "Include the start date, exclude the end date, and count only the days that qualify.",
          hint: 'Walk the half-open [start, end) window one day at a time, counting qualifying days.',
          why: 'The half-open convention returns for counting: Monday-to-Monday spans exactly one working week (5), and a date to itself is 0 — inclusive ends would break both. The full week of case one (Mon 4th through Fri 8th counted, weekend and end-Monday excluded) is the identity worth memorizing: 7 calendar days, 5 business days.',
        },
        {
          slug: 'next-weekday', vocab: ['date-math'], fn: 'nextWeekday',
          desc: "returns the `'YYYY-MM-DD'` of the next occurrence of UTC weekday `targetDay` (0 = Sunday ... 6 = Saturday) STRICTLY after the given date — same weekday means a full week later (args: ymd, targetDay)",
          cases: [
            { args: ['2024-03-10', 1], expect: '2024-03-11' },
            { args: ['2024-03-10', 0], expect: '2024-03-17' },
            { args: ['2024-03-08', 3], expect: '2024-03-13' },
          ],
          sol: code`
            export function nextWeekday(ymd, targetDay) {
              const start = Date.parse(ymd + 'T00:00:00Z');
              const current = new Date(start).getUTCDay();
              const ahead = (targetDay - current + 7) % 7 || 7;
              return new Date(start + ahead * 86400000).toISOString().slice(0, 10);
            }
          `,
          nudge: "Work out how many days ahead the target weekday is; the same weekday means a whole week later, not today.",
          hint: 'Days ahead = (target - current + 7) % 7, then turn a 0 into 7 for the strictly-after rule.',
          why: "Modular arithmetic replaces the scanning loop with one expression: adding 7 before the % neutralizes JavaScript's sign-keeping remainder (target 1 minus current 5 is -4, but +7 makes it 3), and the || 7 converts \"zero days ahead\" into a full week, enforcing strictly-after. Sunday-to-next-Sunday (case two) is that rule in action.",
        },
        {
          slug: 'days-until-weekday', fn: 'daysUntilWeekday',
          desc: 'pure number math: returns how many days ahead UTC weekday `targetDay` is from `fromDay` (both 0-6), where the same day counts as 0 (args: fromDay, targetDay)',
          cases: [
            { args: [5, 1], expect: 3 },
            { args: [1, 5], expect: 4 },
            { args: [3, 3], expect: 0 },
            { args: [0, 6], expect: 6 },
          ],
          sol: code`
            export function daysUntilWeekday(fromDay, targetDay) {
              return (targetDay - fromDay + 7) % 7;
            }
          `,
          nudge: "Weekdays wrap around after 6, so plain subtraction can go negative. Modular arithmetic fixes that.",
          hint: 'One expression: (target - from + 7) % 7.',
          why: 'The week is arithmetic modulo 7, and this is the distance function on that clock: the +7 lifts negative differences (Friday to Monday is -4) into the 0-6 range before the % wraps them. Compare with nextWeekday — same core formula, but here "same day" legitimately answers 0, so there is no || 7 adjustment. Knowing which contract you need is the real skill.',
        },
        {
          slug: 'occurrences-in-month', vocab: ['date-math'], reviewOf: 'dates-formatting/calendar-logic/business-days-recurrence/upcoming-occurrences', fn: 'occurrencesInMonth',
          desc: "returns every `'YYYY-MM-DD'` in the given month (month is 1-12) that falls on UTC weekday `weekday` — all the Mondays of March 2024, say (args: year, month, weekday)",
          cases: [
            { args: [2024, 3, 1], expect: ['2024-03-04', '2024-03-11', '2024-03-18', '2024-03-25'] },
            { args: [2024, 2, 5], expect: ['2024-02-02', '2024-02-09', '2024-02-16', '2024-02-23'] },
            { args: [2024, 3, 0], expect: ['2024-03-03', '2024-03-10', '2024-03-17', '2024-03-24', '2024-03-31'] },
          ],
          sol: code`
            export function occurrencesInMonth(year, month, weekday) {
              const out = [];
              const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
              for (let day = 1; day <= last; day++) {
                const t = Date.UTC(year, month - 1, day);
                if (new Date(t).getUTCDay() === weekday) {
                  out.push(new Date(t).toISOString().slice(0, 10));
                }
              }
              return out;
            }
          `,
          nudge: "Walk every day of the month and keep the ones on the right weekday. Find the month length first.",
          hint: 'Get the month length with the day-0 trick, then test getUTCDay() for each day 1..last.',
          why: 'Scanning all 28-31 days and filtering by getUTCDay is simple and obviously correct — a month is small enough that cleverness buys nothing. The day-0 trick bounds the loop to the real month length, and the Sunday case returning FIVE dates is the detail schedulers forget: months regularly contain a fifth occurrence of early weekdays.',
        },
        {
          slug: 'nth-weekday-of-month', vocab: ['date-math'], fn: 'nthWeekdayOfMonth',
          desc: "returns the `'YYYY-MM-DD'` of the `n`-th occurrence of UTC weekday `weekday` in the month, or `null` when there is no n-th one — Thanksgiving is `nthWeekdayOfMonth(2024, 11, 4, 4)` (args: year, month, weekday, n)",
          cases: [
            { args: [2024, 3, 2, 2], expect: '2024-03-12' },
            { args: [2024, 11, 4, 4], expect: '2024-11-28' },
            { args: [2024, 3, 1, 1], expect: '2024-03-04' },
            { args: [2024, 2, 5, 5], expect: null },
          ],
          sol: code`
            export function nthWeekdayOfMonth(year, month, weekday, n) {
              let count = 0;
              const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
              for (let day = 1; day <= last; day++) {
                const t = Date.UTC(year, month - 1, day);
                if (new Date(t).getUTCDay() === weekday) {
                  count++;
                  if (count === n) return new Date(t).toISOString().slice(0, 10);
                }
              }
              return null;
            }
          `,
          nudge: "Count matching weekdays as you scan the month, and stop at the n-th; some months have no 5th one.",
          hint: 'Same scan as occurrencesInMonth, but return early at the n-th hit — and null if the loop ends first.',
          why: '"Fourth Thursday of November" is how real-world rules are written — US Thanksgiving, "second Tuesday" patch days — and the scan-and-count makes the rule executable. The null case is essential: February 2024 has no fifth Friday, and a function that silently returned the fourth (or rolled into March) would schedule something on the wrong day. Absence is an answer.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          skills: ['calendar-logic', ...(p.vocab || [])],
          reviewOf: p.reviewOf,
          starter: `export function ${p.fn}(/* ... */) {\n  // getUTCDay (0 = Sunday) + one-day steps of 86400000 ms, all in UTC\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'upcoming-occurrences',
      title: 'Challenge: next occurrences of a recurring event',
      prompt: code`
        An event first happens at \`startIso\` and repeats every \`intervalDays\` days, forever.
        Export \`upcomingOccurrences(startIso, intervalDays, nowIso, count)\` returning the first \`count\`
        occurrences AT or AFTER the injected \`nowIso\`, as canonical ISO strings, in order.
        When \`nowIso\` is before the first occurrence, the series simply starts at \`startIso\`.
        Compute the first index directly with division — no scanning loop over past occurrences.
      `,
      fn: 'upcomingOccurrences',
      cases: [
        {
          args: ['2024-03-01T09:00:00Z', 7, '2024-03-10T00:00:00Z', 3],
          expect: ['2024-03-15T09:00:00.000Z', '2024-03-22T09:00:00.000Z', '2024-03-29T09:00:00.000Z'],
        },
        {
          args: ['2024-03-01T09:00:00Z', 10, '2024-02-01T00:00:00Z', 2],
          expect: ['2024-03-01T09:00:00.000Z', '2024-03-11T09:00:00.000Z'],
        },
        {
          args: ['2024-03-01T12:00:00Z', 2, '2024-03-05T12:00:00Z', 2],
          expect: ['2024-03-05T12:00:00.000Z', '2024-03-07T12:00:00.000Z'],
        },
      ],
      difficulty: 3,
      skills: ['calendar-logic', 'date-math'],
      starter: code`
        export function upcomingOccurrences(startIso, intervalDays, nowIso, count) {
          // occurrence k sits at start + k * intervalDays * 86400000
          // find the smallest k with occurrence >= now via Math.ceil, then emit count of them
        }
      `,
      solution: code`
        export function upcomingOccurrences(startIso, intervalDays, nowIso, count) {
          const start = Date.parse(startIso);
          const step = intervalDays * 86400000;
          const now = Date.parse(nowIso);
          const first = now <= start ? 0 : Math.ceil((now - start) / step);
          const out = [];
          for (let k = 0; k < count; k++) {
            out.push(new Date(start + (first + k) * step).toISOString());
          }
          return out;
        }
      `,
      hints: [
        'Occurrence k is start + k × step; you need the smallest k where that is >= now.',
        'That smallest k is Math.ceil((now - start) / step) — but guard the now-before-start case, where k is 0.',
        'The third case has now landing EXACTLY on an occurrence: ceil of a whole number is itself, so that instant is included — check your boundary.',
      ],
      explanation:
        'The series is pure arithmetic — occurrence k lives at start + k·step — so "first at or after now" inverts to k = ceil((now − start) / step), an O(1) jump that works equally well when now is ten years past start. Ceiling (never floor, never round) is what makes the boundary exact in both directions: a now that is mid-cycle rounds UP to the next occurrence, while a now exactly on one divides evenly and keeps it. The max-with-zero guard handles subscribers who arrive before the series begins.',
    }),
  ]
);

export default module_('calendar-logic', 'Calendar Logic', [rangesOverlapLesson, businessRecurrenceLesson, systemsView]);
