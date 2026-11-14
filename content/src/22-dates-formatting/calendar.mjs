import { lesson, module_, fnEx, quiz, outputEx, writtenEx, variants, retrieve, code } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';
import systemsView from './systems-view.mjs';
import { dateOnlyLesson } from './date-only.mjs';
import { dstRecurrenceLesson, temporalLesson } from './recurrence.mjs';

/** A variants row with `retrieves` becomes a retrieval item for that (earlier) key idea. */
const wrapRetrieve = (p, built) => (p.retrieves ? retrieve(p.retrieves, built) : built);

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
        'No: 12:00 belongs only to B',
        'Yes: both include the instant 12:00',
        'Yes: touching ranges share one millisecond',
        'Only if both are in the same time zone',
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
            { args: ['2024-03-10T12:00:00Z', '2024-03-10T14:00:00Z', '2024-03-10T10:00:00Z', '2024-03-10T12:00:00Z'], expect: false },
          ],
          tier: 'core',
          hints: ['Each range must start before the other ends: two strict < comparisons.', 'Touching ranges (one ends exactly when the other starts) do not overlap, in either order.'],
          sol: code`
            export function rangesOverlap(aStartIso, aEndIso, bStartIso, bEndIso) {
              return Date.parse(aStartIso) < Date.parse(bEndIso) && Date.parse(bStartIso) < Date.parse(aEndIso);
            }
          `,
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
          hint: 'Containment is <= on both ends — a range contains itself.',
          why: 'Containment flips the comparisons to NON-strict: the inner range may share either boundary with the outer, and a range contains itself (case two). This is the check behind "is the requested booking inside business hours?" — where partial overlap (case three) is precisely what must be rejected.',
        },
        {
          slug: 'dates-in-range', retrieves: 'dates-formatting/calendar-logic/date-only-fields', vocab: ['date-math'], fn: 'datesInRange',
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
          hint: 'Nights are the half-open measure: end minus start in days, no +1.',
          why: "Nights are the half-open count — checkout day is not slept through — so the answer is a plain subtraction in days with no +1 anywhere. Contrast with datesInRange, where the inclusive calendar listing of the same stay has one MORE entry than the nights count. The leap-year case (Feb 28 → Mar 1 of 2024 is 2 nights, crossing Feb 29) falls out of epoch arithmetic untouched.",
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
          hint: 'Sum the (end - start) lengths in ms, convert to minutes once at the end.',
          why: 'Each range contributes its length, and summing lengths is valid precisely because the prompt guarantees no overlaps — overlapping ranges would double-count, which is why the merge challenge below exists. Converting to minutes once at the end, instead of per range, avoids accumulating rounding in intermediate steps.',
        },
      ],
      (p) =>
        wrapRetrieve(p, fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          skills: ['calendar-logic', ...(p.vocab || [])],
          reviewOf: p.reviewOf,
          tier: p.tier,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: p.hints ?? [p.hint],
          explanation: p.why,
        }))
    ),
    retrieve('dates-formatting/formatting/today-in-user-zone', fnEx({
      slug: 'same-local-day',
      title: 'Same day for this user?',
      prompt: code`
        Export \`isSameLocalDay(aIso, bIso, timeZone)\`: \`true\` when the two instants fall on the same calendar date **in \`timeZone\`**
        (a booking page asks this before it shows two slots under one day heading).
      `,
      fn: 'isSameLocalDay',
      cases: [
        { args: ['2024-03-10T00:30:00Z', '2024-03-10T23:30:00Z', 'UTC'], expect: true },
        { args: ['2024-03-10T00:30:00Z', '2024-03-10T23:30:00Z', 'America/New_York'], expect: false },
        { args: ['2024-03-10T20:00:00-05:00', '2024-03-11T01:30:00Z', 'America/New_York'], expect: true },
        { args: ['2024-03-31T21:30:00Z', '2024-03-31T22:30:00Z', 'Europe/Berlin'], expect: false },
      ],
      difficulty: 2,
      skills: ['calendar-logic', 'time-zones'],
      starter: 'export function isSameLocalDay(aIso, bIso, timeZone) {\n  // your code here\n}\n',
      solution: code`
        function dateKey(iso, timeZone) {
          const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
            .formatToParts(new Date(iso));
          const get = (type) => parts.find((p) => p.type === type).value;
          return \`\${get('year')}-\${get('month')}-\${get('day')}\`;
        }

        export function isSameLocalDay(aIso, bIso, timeZone) {
          return dateKey(aIso, timeZone) === dateKey(bIso, timeZone);
        }
      `,
      hints: ['"Same day" is a calendar question: compare the two local date keys.', 'Build each key with Intl.DateTimeFormat and the timeZone, as in the users-today lesson.'],
      explanation:
        'The same pair of instants is one day in UTC and two days in New York, where 00:30Z is still the evening before. Berlin\'s case straddles its midnight on summer time (UTC+2): 21:30Z is 11:30 PM on March 31 and 22:30Z is already 00:30 on April 1. Distance in hours says nothing about which calendar day an instant is on; the zone does.',
    })),
    writtenEx({
      slug: 'explain-half-open',
      title: 'Explain: half-open ranges',
      tier: 'core',
      difficulty: 2,
      skills: ['calendar-logic'],
      prompt: 'In 2–3 sentences, explain what a half-open range `[start, end)` is, the two-comparison test for whether two bookings overlap, and why back-to-back bookings must not count as a conflict.',
      solution:
        'A half-open range includes its start and excludes its end, so [10:00, 12:00) is over the moment 12:00 arrives. Two ranges overlap when aStart < bEnd and bStart < aEnd. With strict < a booking ending at 12:00 and the next starting at 12:00 do not conflict, and adjacent ranges never count a boundary twice.',
      rubric: [
        { id: 'definition', label: 'Defines half-open: start included, end excluded.' },
        { id: 'formula', label: 'Gives the overlap test aStart < bEnd && bStart < aEnd.' },
        { id: 'why', label: 'Explains the why: strict comparisons let back-to-back ranges touch without a conflict or a double count.' },
      ],
      hints: ['Does a meeting that ends at 12:00 still own the instant 12:00?'],
      explanation: 'Bookings, report windows and "today\'s orders" queries are all half-open ranges. One convention, one formula, everywhere, including SQL: `start_at < :end AND end_at > :start`.',
    }),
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
        {
          args: ['2024-03-10T09:00:00Z', '2024-03-10T17:00:00Z', [
            { start: '2024-03-10T18:00:00Z', end: '2024-03-10T19:00:00Z' },
            { start: '2024-03-10T16:00:00Z', end: '2024-03-10T17:00:00Z' },
          ]],
          expect: [{ start: '2024-03-10T09:00:00.000Z', end: '2024-03-10T16:00:00.000Z' }],
        },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['calendar-logic', 'date-math'],
      reviewOf: 'dates-formatting/calendar-logic/ranges-and-overlap/merge-ranges',
      starter: code`
        export function freeSlots(dayStartIso, dayEndIso, busy) {
          // your code here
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
    pureFnEx({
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

export default module_('calendar-logic', 'Date-only Fields, Ranges and Recurrence', [dateOnlyLesson, rangesOverlapLesson, dstRecurrenceLesson, temporalLesson, systemsView]);
