import { lesson, fnEx, quiz, outputEx, writtenEx, spotEx, matchEx, branchEx, retrieve, code } from '../_lib.mjs';

// Wave 15 (c13b): DST-safe recurring events and a Temporal preview. Every Intl call names its zone; every item
// injects its instants. Node 22 has no Temporal, so the preview lesson teaches it through quizzes and through
// the RFC 9557 string format it uses, built with Intl.

const OFFSET_HELPER = code`
  // Given: the zone's UTC offset in minutes at an instant (epoch ms).
  function offsetMinutes(ms, timeZone) {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric',
      day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(ms);
    const n = (type) => Number(parts.find((p) => p.type === type).value);
    return (Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second')) - ms) / 60000;
  }
`;

const ZONED_BODY = code`
  function zonedTimeToUtc(date, time, timeZone) {
    const wall = Date.parse(\`\${date}T\${time}:00Z\`);
    const before = offsetMinutes(wall - 12 * 3600000, timeZone);
    const after = offsetMinutes(wall + 12 * 3600000, timeZone);
    const fits = [before, after]
      .map((offset) => wall - offset * 60000)
      .filter((t) => wall - t === offsetMinutes(t, timeZone) * 60000);
    const t = fits.length ? Math.min(...fits) : wall - before * 60000;
    return new Date(t).toISOString();
  }
`;

/** Starter prefix for items that use the full conversion. */
const ZONED_HELPER = `${OFFSET_HELPER}\n\n// Given: local date 'YYYY-MM-DD' + time 'HH:MM' in a zone -> instant (gaps move forward, overlaps take the first).\n${ZONED_BODY}`;

export const dstRecurrenceLesson = lesson(
  'dst-recurrence',
  'DST-safe recurring events',
  `
## A day is not always 24 hours

In New York on 10 March 2024 the clocks jumped from 1:59 AM to 3:00 AM: that day had **23 hours**. On 3 November they fell back from 1:59 AM to 1:00 AM: **25 hours**. Berlin switches on different dates (31 March, 27 October), Tokyo and Kolkata not at all, and Sydney's summer is New York's winter.

So "the same time next week" is not "+ 7 × 24 hours":

\`\`\`js
const standup = Date.parse('2024-03-08T14:00:00Z'); // Friday 9:00 AM EST in New York
const naive = standup + 7 * 86400000;              // 2024-03-15T14:00:00Z
// = 10:00 AM EDT: an hour late for everyone in New York from now until November
\`\`\`

## Store the rule, compute the instants

A recurring event is a rule in a place: **a local time, a calendar pattern and an IANA zone** (\`{ firstDate: '2024-03-01', time: '09:00', timeZone: 'America/New_York', every: 7 days }\`). Each occurrence is computed in two steps:

1. Calendar step on date-only values: \`'2024-03-01'\`, \`'2024-03-08'\`, \`'2024-03-15'\`, ... (UTC as a plain calendar, from the date-only lesson).
2. Convert that date and \`'09:00'\` in the zone to an instant: \`14:00Z\`, \`14:00Z\`, then \`13:00Z\` after the change.

## Wall time to instant, including the gaps

The users-today lesson converted a wall time by reading the offset twice. Two wall times need a rule of their own:

- **Gap**: 02:30 on 10 March in New York never happens. The common rule (Temporal's default, \`'compatible'\`) moves it forward by the size of the jump: **03:30 EDT**.
- **Overlap**: 01:30 on 3 November happens twice. Take the **first** one (01:30 EDT).

One way to code it: read the offsets 12 hours before and after the wall time (no zone changes twice in a day), keep the candidates whose offset checks out, take the earliest, and in a gap use the offset from before the jump:

\`\`\`js
${ZONED_BODY}
zonedTimeToUtc('2024-03-10', '02:30', 'America/New_York'); // '2024-03-10T07:30:00.000Z' (03:30 EDT)
zonedTimeToUtc('2024-11-03', '01:30', 'America/New_York'); // '2024-11-03T05:30:00.000Z' (the first 01:30)
\`\`\`

## Which arithmetic, when?

| Question | Use |
|---|---|
| "Expires 24 hours after login" | exact duration: \`instant + 24 * 3600000\` |
| "Every Monday at 9:00 for the team in Berlin" | calendar date + local time + zone |
| "How long is this local day?" | start of the next day minus start of this one |

Durations are exact time; calendar rules are wall-clock time in a place. Pick the one the product means.

### Common mistakes

- Storing \`next_run_at\` and adding 7 × 24 h after each run.
- Storing the event's UTC offset instead of its zone.
- Testing recurrence only in June: test across both changes, for a zone west and a zone east of UTC.
- Running the conversion with the server's local getters (\`setDate\`, \`getHours\`): that is the server's zone, not the event's.
`,
  [
    quiz({
      slug: 'quiz-plus-seven-days',
      prompt: 'A weekly standup is created for Friday 8 March 2024 at 9:00 AM in New York (`14:00Z`). The scheduler stores the next run as `start + 7 * 24 * 3600 * 1000`. When does the 15 March standup start on New York clocks?',
      options: ['10:00 AM', '9:00 AM', '8:00 AM', '2:00 PM'],
      answer: 0,
      skills: ['calendar-logic', 'time-zones'],
      explanation:
        'New York moved to daylight time (UTC-4) on 10 March. 14:00Z was 9:00 AM in winter time but is 10:00 AM in summer time, so adding exact days keeps the instant and moves the wall clock. A recurring meeting means "9:00 on New York clocks", so it must be recomputed from the local time and the zone: 13:00Z.',
    }),
    retrieve('dates-formatting/formatting/intl-with-timezone', outputEx({
      slug: 'output-around-the-jump',
      code: code`
        const ny = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
        const jump = Date.parse('2024-03-10T07:00:00Z');
        console.log(ny.format(jump - 60000));
        console.log(ny.format(jump));
        console.log(ny.format(Date.parse('2024-03-08T14:00:00Z') + 7 * 86400000));
      `,
      difficulty: 2,
      skills: ['calendar-logic', 'time-zones'],
      hints: ['07:00Z on 10 March is the moment New York moves from EST (UTC-5) to EDT (UTC-4).', 'One real minute apart can be an hour apart on the clock.'],
      explanation:
        'One minute before 07:00Z the clock reads 1:59 AM EST; at 07:00Z it reads 3:00 AM EDT, because 2:00 to 2:59 does not exist that night. The last line is the naive weekly step: 14:00Z a week later is 10:00 AM EDT, an hour later on the clock than the 9:00 AM meeting it was meant to repeat.',
    })),
    fnEx({
      slug: 'weekly-occurrences',
      reviewOf: 'dates-formatting/calendar-logic/dst-recurrence/next-occurrence',
      title: 'The next weekly occurrences',
      prompt: code`
        Export \`weeklyOccurrences(firstDate, time, timeZone, count)\` returning \`count\` instants (canonical ISO): the event at
        \`time\` (\`'HH:MM'\`) on \`firstDate\` (\`'YYYY-MM-DD'\`) and every 7 calendar days after it, in \`timeZone\`.
        \`zonedTimeToUtc(date, time, timeZone)\` is given in the starter.
      `,
      fn: 'weeklyOccurrences',
      cases: [
        { args: ['2024-03-01', '09:00', 'America/New_York', 3], expect: ['2024-03-01T14:00:00.000Z', '2024-03-08T14:00:00.000Z', '2024-03-15T13:00:00.000Z'] },
        { args: ['2024-10-21', '18:30', 'Europe/Berlin', 2], expect: ['2024-10-21T16:30:00.000Z', '2024-10-28T17:30:00.000Z'] },
        { args: ['2024-03-04', '10:00', 'Asia/Tokyo', 2], expect: ['2024-03-04T01:00:00.000Z', '2024-03-11T01:00:00.000Z'] },
        { args: ['2024-03-01', '09:00', 'America/New_York', 0], expect: [] },
        { args: ['2024-03-03', '02:30', 'America/New_York', 2], expect: ['2024-03-03T07:30:00.000Z', '2024-03-10T07:30:00.000Z'] },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['calendar-logic', 'time-zones'],
      starter: `${ZONED_HELPER}\n\nexport function weeklyOccurrences(firstDate, time, timeZone, count) {\n  // your code here\n}\n`,
      solution: `${ZONED_HELPER}\n\n` + code`
        export function weeklyOccurrences(firstDate, time, timeZone, count) {
          const first = Date.parse(firstDate + 'T00:00:00Z');
          const out = [];
          for (let i = 0; i < count; i++) {
            const date = new Date(first + i * 7 * 86400000).toISOString().slice(0, 10);
            out.push(zonedTimeToUtc(date, time, timeZone));
          }
          return out;
        }
      `,
      hints: [
        'Step the calendar date, not the instant: each occurrence date is firstDate plus 7·i days, with UTC as a plain calendar.',
        'Convert each date with the given zonedTimeToUtc(date, time, timeZone).',
      ],
      explanation:
        'The loop never adds time to an instant. It adds days to a date-only value, where every day is the same length, and converts each date at 09:00 in the zone. That is why the third New York occurrence comes out at 13:00Z: same wall clock, new offset. Tokyo has no DST, so its instants stay a week apart exactly.',
    }),
    fnEx({
      slug: 'zoned-time-to-utc',
      title: 'Wall time in a zone to an instant, gaps included',
      prompt: code`
        Export \`zonedTimeToUtc(date, time, timeZone)\`: the instant (canonical ISO) when the wall clock in \`timeZone\` shows
        \`time\` (\`'HH:MM'\`) on \`date\` (\`'YYYY-MM-DD'\`). \`offsetMinutes(ms, timeZone)\` is given.
        - Normal times: the one instant whose offset matches.
        - A time that happens twice (clocks fall back): the **earlier** instant.
        - A time that never happens (clocks spring forward): move it forward by the jump (02:30 becomes 03:30).
      `,
      fn: 'zonedTimeToUtc',
      cases: [
        { args: ['2024-03-08', '09:00', 'America/New_York'], expect: '2024-03-08T14:00:00.000Z' },
        { args: ['2024-03-11', '09:00', 'America/New_York'], expect: '2024-03-11T13:00:00.000Z' },
        { args: ['2024-06-01', '18:45', 'Asia/Kolkata'], expect: '2024-06-01T13:15:00.000Z' },
        { args: ['2024-03-10', '02:30', 'America/New_York'], expect: '2024-03-10T07:30:00.000Z' },
        { args: ['2024-11-03', '01:30', 'America/New_York'], expect: '2024-11-03T05:30:00.000Z' },
        { args: ['2024-03-31', '02:30', 'Europe/Berlin'], expect: '2024-03-31T01:30:00.000Z' },
        { args: ['2024-10-27', '02:30', 'Europe/Berlin'], expect: '2024-10-27T00:30:00.000Z' },
        { args: ['2024-10-06', '02:30', 'Australia/Sydney'], expect: '2024-10-05T16:30:00.000Z' },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['time-zones', 'calendar-logic'],
      starter: `${OFFSET_HELPER}\n\nexport function zonedTimeToUtc(date, time, timeZone) {\n  // your code here\n}\n`,
      solution: `${OFFSET_HELPER}\n\nexport ${ZONED_BODY}`,
      hints: [
        'Read the wall time as if it were UTC: wall = Date.parse(`${date}T${time}:00Z`).',
        'Candidate instants are wall minus an offset. Try the offsets 12 hours before and after; keep a candidate when the zone\'s offset at that candidate is the one you subtracted.',
        'Several candidates (an overlap): take the earliest. None (a gap): use the offset from before the jump, which lands after it.',
      ],
      explanation:
        'Every normal wall time has exactly one instant whose offset matches, and the before/after offsets are the only two candidates because zones change at most once a day. In an overlap both match, and the earlier one is the conventional pick; in a gap neither matches, and using the pre-jump offset moves the time forward by the jump. The Berlin and Sydney cases check that this works east of UTC and in the southern hemisphere, where the jumps go the other way in the calendar.',
    }),
    retrieve('dates-formatting/calendar-logic/half-open-overlap', fnEx({
      slug: 'hours-in-local-day',
      title: 'How long is this day here?',
      prompt: code`
        Export \`hoursInLocalDay(dateKey, timeZone)\`: how many hours the date \`'YYYY-MM-DD'\` lasts in \`timeZone\`
        (usually 24; 23 or 25 on DST days). \`zonedTimeToUtc\` is given in the starter.
      `,
      fn: 'hoursInLocalDay',
      cases: [
        { args: ['2024-06-01', 'America/New_York'], expect: 24 },
        { args: ['2024-03-10', 'America/New_York'], expect: 23 },
        { args: ['2024-11-03', 'America/New_York'], expect: 25 },
        { args: ['2024-03-31', 'Europe/Berlin'], expect: 23 },
        { args: ['2024-03-31', 'Asia/Tokyo'], expect: 24 },
      ],
      difficulty: 2,
      skills: ['calendar-logic', 'time-zones'],
      starter: `${ZONED_HELPER}\n\nexport function hoursInLocalDay(dateKey, timeZone) {\n  // your code here\n}\n`,
      solution: `${ZONED_HELPER}\n\n` + code`
        export function hoursInLocalDay(dateKey, timeZone) {
          const next = new Date(Date.parse(dateKey + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
          const start = Date.parse(zonedTimeToUtc(dateKey, '00:00', timeZone));
          const end = Date.parse(zonedTimeToUtc(next, '00:00', timeZone));
          return (end - start) / 3600000;
        }
      `,
      hints: ['A local day is the half-open range [its midnight, the next midnight).', 'Convert both midnights to instants and subtract.'],
      explanation:
        'The length of a day is a fact about a place, so it comes from converting both of its midnights. In New York, 10 March has 23 hours and 3 November 25; Berlin\'s short day is 31 March; Tokyo never changes. Any code that assumes 86,400,000 ms per local day is off by an hour on these days.',
    })),
    spotEx({
      slug: 'spot-plus-24h',
      title: 'Daily digest an hour late',
      prompt: 'The 7:00 AM daily digest for users in Berlin arrives at 8:00 AM from 31 March on. Click the line that causes it.',
      code: code`
        export function scheduleNext(job) {
          const sentAt = Date.parse(job.nextRunAt);
          const nextRunAt = new Date(sentAt + 24 * 60 * 60 * 1000).toISOString();
          return { ...job, nextRunAt, lastRunAt: new Date(sentAt).toISOString() };
        }
      `,
      bugLines: [3],
      skills: ['calendar-logic', 'time-zones'],
      hints: ['How long was 31 March 2024 in Berlin?'],
      explanation:
        'Line 3 adds exactly 24 hours to the last run, so the digest goes out at 06:00Z every day. That was 7:00 AM in winter time (UTC+1); from 31 March Berlin is on summer time (UTC+2) and 06:00Z is 8:00 AM. A daily job at a local time needs the calendar: compute tomorrow\'s date and convert 07:00 in Europe/Berlin.',
    }),
    retrieve('dates-formatting/formatting/store-iana-zone', quiz({
      slug: 'quiz-store-recurring-rule',
      title: 'What does a recurring event store?',
      prompt: 'A shared calendar lets a team in Berlin create "every Monday at 9:00". What should the `events` row store so the meeting stays at 9:00 all year?',
      options: [
        "Date, `'09:00'`, weekly rule and `'Europe/Berlin'`",
        "The first instant in UTC and `interval_ms = 604800000`",
        "The first instant in UTC plus the current offset `'+01:00'`",
        "The time `'09:00'` only, read later in the server's zone",
      ],
      answer: 0,
      skills: ['calendar-logic', 'time-zones'],
      explanation:
        'The event means 9:00 on Berlin clocks, so it stores what defines that: local time, calendar rule and the IANA zone, and computes each instant when needed. A fixed interval or a stored offset is right only until the next DST change, and the server\'s zone is nobody\'s.',
    })),
    quiz({
      slug: 'quiz-gap-time',
      prompt: 'A reminder is set for 02:30 every day in New York. On 10 March 2024 the clocks jump from 1:59 AM to 3:00 AM. With the `\'compatible\'` rule (Temporal\'s default), when does that day\'s reminder fire?',
      options: ['3:30 AM EDT', '1:30 AM EST', '2:30 AM EST', 'It is skipped'],
      answer: 0,
      skills: ['calendar-logic', 'time-zones'],
      explanation:
        '02:30 does not exist that night. The compatible rule moves a time in a gap forward by the size of the jump, so it fires at 03:30 EDT (07:30Z). Skipping it silently would lose a reminder; 1:30 EST would fire before the user asked. For a time that happens twice in November, the same rule takes the first one.',
    }),
    branchEx({
      slug: 'branch-late-reminders',
      title: 'Debugging session: weekly reminders an hour late',
      tier: 'core',
      skills: ['calendar-logic', 'time-zones'],
      prompt: 'Since Monday 11 March 2024, users in New York say their weekly 9:00 AM "Plan your week" reminder arrives at 10:00. Users in Tokyo are fine. Work the bug.',
      steps: [
        {
          text: 'The `reminders` row for one New York user: `{ next_run_at: \'2024-03-11T14:00:00.000Z\' }`. After each send the job runs `next_run_at = next_run_at + 7 * 24 * 3600 * 1000`.',
          question: 'What do you check first?',
          options: [
            { text: 'Format `next_run_at` in America/New_York and compare it with 9:00', correct: true, result: '14:00Z on 11 March is 10:00 AM EDT. The stored instant itself is an hour late; the sender is fine.' },
            { text: 'Restart the job worker in case its clock drifted', result: 'Nothing changes: next week the job sends at the stored 14:00Z again.' },
            { text: 'Set the server\'s TZ to America/New_York', result: 'The job still adds 7 × 24 h; only the logs read differently, and every other zone now depends on the server setting.' },
            { text: 'Subtract one hour from every New York reminder', result: 'March is fixed and November breaks: when the clocks go back, every reminder is an hour early.' },
          ],
        },
        {
          text: 'The instant was created in winter time (UTC-5). Since 10 March New York is UTC-4, and exact weeks keep the instant.',
          question: 'What must the job know to compute 9:00 AM next week?',
          options: [
            { text: 'The local time 09:00, the weekday or date, and the IANA zone; recompute each run from them', correct: true, result: 'Each run converts next week\'s date at 09:00 in America/New_York: 13:00Z in summer, 14:00Z in winter.' },
            { text: 'The UTC offset -05:00 saved next to the reminder', result: 'That offset is the winter one: the same bug with an extra column.' },
            { text: 'next_run_at as a local time string without Z', result: 'The worker parses it in its own zone (UTC in the container), so every user gets 9:00 UTC.' },
          ],
        },
        {
          text: 'You change the job to `zonedTimeToUtc(nextDate, row.local_time, row.time_zone)` with `nextDate` from date-only arithmetic.',
          question: 'Which tests do you add before shipping?',
          options: [
            { text: 'Runs across both changes for New York and for Berlin, plus a time inside the spring gap', correct: true, result: 'The New York run on 15 March lands at 13:00Z, Berlin\'s after 31 March at 07:00Z for 9:00, and 02:30 on 10 March becomes 03:30.' },
            { text: 'One run in June', result: 'June has no change, so the old bug would pass this test too.' },
            { text: 'A run at the current time from Date.now()', result: 'A test that reads the real clock passes or fails depending on the day it runs.' },
          ],
        },
      ],
      resolution: 'Reminders store the rule (local time, day, IANA zone) and recompute each run from the wall clock in that zone. The tests pin instants on both sides of each DST change, west and east of UTC.',
      explanation: 'The first move is to look at the data in the user\'s zone. "An hour off since a Sunday in March" is the fingerprint of exact-duration arithmetic applied to a wall-clock rule.',
    }),
    writtenEx({
      slug: 'explain-recurrence',
      title: 'Explain: recurring events across DST',
      tier: 'core',
      difficulty: 2,
      skills: ['calendar-logic', 'time-zones'],
      prompt: 'In 2–3 sentences, explain how to store and compute a weekly event such as "Mondays at 9:00 in Berlin", and why adding 7 × 24 hours to the last occurrence is wrong.',
      solution:
        'Store the rule: the local time, the day or first date and the IANA zone. For each occurrence, step the date on the calendar and convert that date at 9:00 in the zone to a UTC instant. Adding 7 × 24 hours keeps the instant fixed, but a local day can be 23 or 25 hours, so after a DST change the meeting moves an hour on the clock.',
      rubric: [
        { id: 'rule', label: 'Says to store the local time, the calendar rule and the IANA zone (not one instant or an offset).' },
        { id: 'compute', label: 'Says each occurrence is the next calendar date at that local time, converted in the zone.' },
        { id: 'why', label: 'Explains the why: local days are 23 or 25 hours at DST changes, so exact durations move the wall-clock time.' },
      ],
      hints: ['How many hours were there in New York on 10 March 2024?'],
      explanation: 'Durations measure exact time; recurrence follows the clock on the wall in one place. Choosing the wrong one is invisible until the first Sunday in March.',
    }),
    fnEx({
      slug: 'next-occurrence',
      title: 'Challenge: the next occurrence after now',
      prompt: code`
        Export \`nextOccurrence(rule, nowIso)\`. \`rule\` is \`{ firstDate, time, timeZone }\` for a weekly event. Return the first
        occurrence (canonical ISO) at or after \`nowIso\`; if \`nowIso\` is before the first one, return the first one.
        \`zonedTimeToUtc\` is given in the starter.
      `,
      fn: 'nextOccurrence',
      cases: [
        { args: [{ firstDate: '2024-03-01', time: '09:00', timeZone: 'America/New_York' }, '2024-03-12T12:00:00Z'], expect: '2024-03-15T13:00:00.000Z' },
        { args: [{ firstDate: '2024-03-01', time: '09:00', timeZone: 'America/New_York' }, '2024-03-08T14:00:00Z'], expect: '2024-03-08T14:00:00.000Z' },
        { args: [{ firstDate: '2024-03-01', time: '09:00', timeZone: 'America/New_York' }, '2024-02-01T00:00:00Z'], expect: '2024-03-01T14:00:00.000Z' },
        { args: [{ firstDate: '2024-10-21', time: '18:30', timeZone: 'Europe/Berlin' }, '2024-10-22T00:00:00Z'], expect: '2024-10-28T17:30:00.000Z' },
        { args: [{ firstDate: '2023-01-02', time: '08:00', timeZone: 'Asia/Tokyo' }, '2024-03-10T12:00:00Z'], expect: '2024-03-10T23:00:00.000Z' },
        { args: [{ firstDate: '2024-03-03', time: '02:30', timeZone: 'America/New_York' }, '2024-03-09T00:00:00Z'], expect: '2024-03-10T07:30:00.000Z' },
      ],
      difficulty: 3,
      skills: ['calendar-logic', 'time-zones'],
      starter: `${ZONED_HELPER}\n\nexport function nextOccurrence(rule, nowIso) {\n  // your code here\n}\n`,
      solution: `${ZONED_HELPER}\n\n` + code`
        export function nextOccurrence(rule, nowIso) {
          const now = Date.parse(nowIso);
          const first = Date.parse(rule.firstDate + 'T00:00:00Z');
          const WEEK = 7 * 86400000;
          // Jump close to now on the calendar, then step forward: a week before the estimate covers the zone offset.
          let week = Math.max(0, Math.floor((now - first) / WEEK) - 1);
          for (;;) {
            const date = new Date(first + week * WEEK).toISOString().slice(0, 10);
            const at = zonedTimeToUtc(date, rule.time, rule.timeZone);
            if (Date.parse(at) >= now) return at;
            week += 1;
          }
        }
      `,
      hints: [
        'Occurrence k is on firstDate + 7·k calendar days at rule.time in rule.timeZone.',
        'Estimate k from (now - first) / one week, start one week earlier to be safe, and step forward until the occurrence is at or after now.',
        '"At or after" means >=: an occurrence exactly at now is the answer.',
      ],
      explanation:
        'Jumping straight to the right week keeps this fast for a series that started years ago, and starting a week early absorbs the up-to-a-day difference between the UTC calendar and the zone. Each candidate is still computed from the wall clock, so the answer is 9:00 in New York on both sides of the March change. The Tokyo series started in 2023 and lands on Monday 08:00 JST, which is Sunday 23:00Z.',
    }),
  ]
);

export const temporalLesson = lesson(
  'temporal-preview',
  'Temporal: a preview',
  `
## The API this course has been building by hand

\`Temporal\` is the new JavaScript date and time API (a TC39 standard). Browsers and runtimes are shipping it; **Node 22, which this app runs, does not have it** (\`typeof Temporal\` is \`'undefined'\`), so here you read it as a preview and practise its string format with Intl. Until your runtime has it, the polyfills (\`@js-temporal/polyfill\`, \`temporal-polyfill\`) give you the same API.

Its types are the distinctions this course drew:

| This course | Temporal |
|---|---|
| an instant, stored in UTC | \`Temporal.Instant\` |
| a date-only field | \`Temporal.PlainDate\` |
| a local time such as \`'09:00'\` | \`Temporal.PlainTime\` |
| an instant seen in a zone | \`Temporal.ZonedDateTime\` |
| an exact length of time | \`Temporal.Duration\` |

\`\`\`js
// Read, not run: Node 22 has no Temporal.
Temporal.PlainDate.from('2024-01-31').add({ months: 1 });       // 2024-02-29 (overflow: 'constrain')
const meet = Temporal.ZonedDateTime.from('2024-03-09T09:00[America/New_York]');
meet.add({ days: 1 }).toString();   // '2024-03-10T09:00:00-04:00[America/New_York]'  same wall clock
meet.add({ hours: 24 }).toString(); // '2024-03-10T10:00:00-04:00[America/New_York]'  exact duration
Temporal.Now.plainDateISO('Asia/Tokyo');                          // the user's today
\`\`\`

- Months are 1-based, objects are immutable, and there is no machine-zone default hidden in arithmetic.
- \`add({ days })\` is calendar arithmetic and \`add({ hours })\` exact arithmetic: the table from the DST lesson, as two methods.
- A wall time in a gap or an overlap is resolved with \`disambiguation\` (default \`'compatible'\`: forward in a gap, first in an overlap), the rule you coded.

## The string format: RFC 9557

A \`ZonedDateTime\` prints as an ISO instant with its offset **and** the zone in brackets: \`'2024-03-11T09:00:00-04:00[America/New_York]'\`. The offset makes it an exact instant even to a reader that ignores the bracket; the zone says how to do calendar arithmetic with it. Parsing checks that the offset is the zone's real offset at that instant and rejects a mismatch by default. You can produce and check this format today with Intl, which is the exercise below.

### What does not change

Store instants in UTC, date-only values as \`YYYY-MM-DD\`, zones as IANA ids, and recurring events as rules. Temporal makes each of those a type; it does not change which one a field is.
`,
  [
    quiz({
      slug: 'quiz-temporal-birthday',
      prompt: 'With Temporal, which type fits `users.birthday`?',
      options: ['`Temporal.PlainDate`', '`Temporal.Instant`', '`Temporal.ZonedDateTime`', '`Temporal.Duration`'],
      answer: 0,
      skills: ['date-only'],
      explanation:
        'A birthday is a date-only value: PlainDate, a calendar date with no time and no zone. An Instant would bring back the "midnight UTC" shift, a ZonedDateTime pins it to one place, and a Duration is a length of time, not a date.',
    }),
    retrieve('dates-formatting/calendar-logic/recurrence-in-zone', quiz({
      slug: 'quiz-temporal-weekly',
      title: 'The weekly standup in Temporal',
      prompt: "`standup` is the `Temporal.ZonedDateTime` for Friday 8 March 2024, 9:00 in America/New_York. Which call gives next week's standup at 9:00 on New York clocks, after the DST change?",
      options: [
        '`standup.add({ weeks: 1 })`',
        '`standup.add({ hours: 168 })`',
        '`standup.toInstant().add({ hours: 168 })`',
        '`standup.add({ milliseconds: 604800000 })`',
      ],
      answer: 0,
      skills: ['calendar-logic', 'time-zones'],
      explanation:
        'Adding weeks (or days) to a ZonedDateTime is calendar arithmetic: same wall-clock time, next date, new offset. That is the rule-based recurrence from the DST lesson, done by the library. Hours and milliseconds are exact durations, so all three other calls land at 10:00 EDT, the "+ 7 × 24 h" bug.',
    })),
    matchEx({
      slug: 'match-temporal-types',
      title: 'Which Temporal type?',
      prompt: 'Match each field with the Temporal type that models it.',
      pairs: [
        ['`payments.paid_at`', '`Temporal.Instant`'],
        ['`invoices.due_date`', '`Temporal.PlainDate`'],
        ['`shops.opens_at` ("09:00")', '`Temporal.PlainTime`'],
        ['"next standup, 9:00 in Berlin"', '`Temporal.ZonedDateTime`'],
        ['`sessions.ttl` (24 hours)', '`Temporal.Duration`'],
      ],
      skills: ['date-only', 'time-zones'],
      explanation:
        'Each row is a distinction from this course: instants, date-only values, local times, an instant viewed in a zone, and exact lengths of time. Temporal gives each its own type, so mixing them up becomes a type error instead of an off-by-a-day bug.',
    }),
    quiz({
      slug: 'quiz-add-days-vs-hours',
      prompt: "`meet` is `2024-03-09T09:00[America/New_York]` as a `Temporal.ZonedDateTime`. New York switches to daylight time early on 10 March. What do `meet.add({ days: 1 })` and `meet.add({ hours: 24 })` show on the clock?",
      options: [
        '9:00 AM and 10:00 AM on 10 March',
        '9:00 AM on 10 March for both of them',
        '10:00 AM and 9:00 AM on 10 March',
        '8:00 AM and 9:00 AM on 10 March',
      ],
      answer: 0,
      skills: ['calendar-logic', 'time-zones'],
      explanation:
        'Adding a day is calendar arithmetic: the same wall-clock time on the next date, 9:00 AM EDT. Adding 24 hours is exact: 10 March has only 23 hours in New York, so 24 hours later the clock shows 10:00 AM. It is the same choice as in the DST lesson, written as two methods.',
    }),
    quiz({
      slug: 'quiz-bracket-zone',
      prompt: "In `'2024-03-11T09:00:00-04:00[America/New_York]'`, what does the `[America/New_York]` part add that `-04:00` does not?",
      options: [
        'The rules for calendar arithmetic, such as the offset after the next DST change',
        'Nothing: the bracket repeats the offset in words for human readers',
        'The exact instant, which the offset alone cannot pin down',
        'The locale to use when the value is formatted for display',
      ],
      answer: 0,
      skills: ['time-zones'],
      explanation:
        'The offset already makes the string an exact instant. The zone adds what an offset cannot: how the offset changes, so "add 1 day" or "next Monday 9:00" lands on the right wall clock after a DST change. Locale is a display concern and is not part of the value.',
    }),
    fnEx({
      slug: 'zoned-string',
      title: 'Write the RFC 9557 string',
      prompt: code`
        Export \`zonedString(iso, timeZone)\` returning the Temporal-style string for the instant in \`timeZone\`:
        local date and time to the second, the offset as \`±HH:MM\`, then the zone in brackets, for example
        \`'2024-03-11T09:00:00-04:00[America/New_York]'\`. \`offsetMinutes(ms, timeZone)\` is given.
      `,
      fn: 'zonedString',
      cases: [
        { args: ['2024-03-11T13:00:00Z', 'America/New_York'], expect: '2024-03-11T09:00:00-04:00[America/New_York]' },
        { args: ['2024-03-31T22:30:00Z', 'Asia/Kolkata'], expect: '2024-04-01T04:00:00+05:30[Asia/Kolkata]' },
        { args: ['2024-01-15T12:00:00Z', 'UTC'], expect: '2024-01-15T12:00:00+00:00[UTC]' },
        { args: ['2024-07-01T02:00:00Z', 'America/St_Johns'], expect: '2024-06-30T23:30:00-02:30[America/St_Johns]' },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['time-zones'],
      starter: `${OFFSET_HELPER}\n\nexport function zonedString(iso, timeZone) {\n  // your code here\n}\n`,
      solution: `${OFFSET_HELPER}\n\n` + code`
        export function zonedString(iso, timeZone) {
          const ms = Date.parse(iso);
          const offset = offsetMinutes(ms, timeZone);
          const local = new Date(ms + offset * 60000).toISOString().slice(0, 19);
          const abs = Math.abs(offset);
          const hh = String(Math.floor(abs / 60)).padStart(2, '0');
          const mm = String(abs % 60).padStart(2, '0');
          return \`\${local}\${offset < 0 ? '-' : '+'}\${hh}:\${mm}[\${timeZone}]\`;
        }
      `,
      hints: [
        'Shifting the instant by its offset and printing it with toISOString gives the local wall clock (drop the Z and milliseconds).',
        'The offset sign is - west of UTC; split the absolute minutes into hours and minutes and pad both.',
        'UTC prints as +00:00.',
      ],
      explanation:
        'Shifting by the offset and reading the result "as UTC" is the same trick as in offsetMinutes, run backwards. Offsets are not always whole hours (Kolkata +05:30, St John\'s -02:30), so both halves are padded. A string in this format is both an exact instant and a pointer to the zone\'s rules, which is why Temporal uses it.',
    }),
    fnEx({
      slug: 'parse-zoned-string',
      title: 'Check a zoned string like Temporal does',
      prompt: code`
        Export \`parseZonedString(s)\` returning \`{ instant, timeZone }\` (instant in canonical ISO) or \`null\`. Accept only
        \`<date>T<time>±HH:MM[<zone>]\`. Return \`null\` when the zone is unknown to Intl, or when the offset in the string is not the
        zone's real offset at that instant (Temporal rejects that mismatch by default). \`offsetMinutes(ms, timeZone)\` is given.
      `,
      fn: 'parseZonedString',
      cases: [
        { args: ['2024-03-11T09:00:00-04:00[America/New_York]'], expect: { instant: '2024-03-11T13:00:00.000Z', timeZone: 'America/New_York' } },
        { args: ['2024-04-01T04:00:00+05:30[Asia/Kolkata]'], expect: { instant: '2024-03-31T22:30:00.000Z', timeZone: 'Asia/Kolkata' } },
        { args: ['2024-07-11T09:00:00-05:00[America/New_York]'], expect: null },
        { args: ['2024-03-11T09:00:00+00:00[Mars/Base]'], expect: null },
        { args: ['2024-03-11T09:00:00-04:00'], expect: null },
        { args: ['2024-03-11T09:00:00Z[UTC]'], expect: null },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['time-zones', 'crud-validation'],
      starter: `${OFFSET_HELPER}\n\nexport function parseZonedString(s) {\n  // your code here\n}\n`,
      solution: `${OFFSET_HELPER}\n\n` + code`
        export function parseZonedString(s) {
          const m = /^(\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}(?::\\d{2})?)([+-])(\\d{2}):(\\d{2})\\[([^\\]]+)\\]$/.exec(s);
          if (!m) return null;
          const [, local, sign, hh, mm, timeZone] = m;
          try {
            new Intl.DateTimeFormat('en-US', { timeZone });
          } catch {
            return null;
          }
          const offset = (sign === '-' ? -1 : 1) * (Number(hh) * 60 + Number(mm));
          const ms = Date.parse(\`\${local}\${sign}\${hh}:\${mm}\`);
          if (Number.isNaN(ms) || offsetMinutes(ms, timeZone) !== offset) return null;
          return { instant: new Date(ms).toISOString(), timeZone };
        }
      `,
      hints: [
        'One anchored regex can capture the local part, the offset sign, hours and minutes, and the bracketed zone.',
        'Validate the zone by constructing an Intl.DateTimeFormat with it (it throws a RangeError when unknown).',
        'Parse the instant from the local part plus offset, then compare offsetMinutes at that instant with the offset you read.',
      ],
      explanation:
        'The July case says -05:00 for New York, but New York is -04:00 in July: the two halves of the string disagree, and silently trusting either one would be a guess. Rejecting the mismatch is what Temporal does by default, and it catches data written with a stale offset. The Z form is rejected because this format always spells out the offset.',
    }),
    writtenEx({
      slug: 'explain-temporal',
      title: 'Explain: Temporal types for your fields',
      tier: 'core',
      difficulty: 2,
      skills: ['date-only', 'time-zones'],
      prompt: 'In 2–3 sentences, say which Temporal type you would use for `paid_at`, `birthday` and "every Monday at 9:00 in Berlin", and why having separate types prevents the bugs this course fixed by hand.',
      solution:
        'paid_at is a Temporal.Instant, birthday a Temporal.PlainDate, and the meeting a rule of PlainTime 09:00 plus Europe/Berlin that yields ZonedDateTime values. Separate types keep instants, calendar dates and wall-clock times from being mixed up, so a birthday cannot shift through a zone and add({ days }) cannot be confused with add({ hours }).',
      rubric: [
        { id: 'types', label: 'Maps paid_at to Instant, birthday to PlainDate, and the meeting to PlainTime + zone / ZonedDateTime.' },
        { id: 'arithmetic', label: 'Mentions calendar vs exact arithmetic (add days vs add hours) or the compatible disambiguation.' },
        { id: 'why', label: 'Explains the why: distinct types stop instants, dates and wall times from being mixed, the source of the course\'s bugs.' },
      ],
      hints: ['Which of the three has a zone, which has no time, and which repeats?'],
      explanation: 'Temporal does not change the modelling decisions; it gives each one a name the compiler and the reader can see.',
    }),
  ]
);
