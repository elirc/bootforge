import { lesson, module_, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: zero-padding & date patterns ----------

const datePatternsLesson = lesson(
  'date-patterns',
  'Zero-padding & date patterns',
  `
## Building date strings by hand

Every date display — \`2024-03-05\`, \`03/05/2024\`, \`March 5, 2024\` — is the same recipe: read the UTC fields, pad the numeric ones, assemble the string. The one helper you will write a hundred times:

\`\`\`js
const pad = (n) => String(n).padStart(2, '0');

const d = new Date('2024-03-05T09:08:07Z');
const ymd = d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
// '2024-03-05'
\`\`\`

Line by line: \`padStart(2, '0')\` is a **string** method, so the number is converted first; it left-pads to width 2 (\`'5'\` → \`'05'\`) and leaves longer strings alone. \`getUTCMonth()\` is 0-based, so March needs the \`+ 1\` **before** padding. Year is four digits already and skips the pad.

For names rather than numbers, index a fixed English array: \`MONTHS[d.getUTCMonth()]\` (0-based month is finally convenient!). You *could* use \`Intl.DateTimeFormat\` instead — if you ever do, pin **both** the locale and the zone: \`new Intl.DateTimeFormat('en-US', { timeZone: 'UTC' })\`. An unpinned locale or zone follows the machine, and some ICU versions even change invisible characters in the output. In this course we format manually: fixed arrays, explicit pads, zero surprises.

### Common mistakes

- Padding before the month's \`+ 1\`: \`pad(d.getUTCMonth()) + 1\` produces \`'021'\`-style garbage — the \`+ 1\` must happen on the number.
- Using local getters (\`getMonth\`, \`getDate\`) — the rendered date silently shifts by a day for users west or east of UTC.
- Expecting \`padStart\` to truncate: \`String(123).padStart(2, '0')\` is \`'123'\`, untouched. Padding sets a minimum width, not a maximum.
`,
  [
    quiz({
      slug: 'quiz-padstart',
      prompt: "What does `String(7).padStart(2, '0')` evaluate to?",
      options: ["'07'", "'70'", "'7'", "'007'"],
      answer: 0,
      skills: ['formatting'],
      explanation:
        "padStart pads on the LEFT until the string reaches length 2, so '7' gains one leading zero: '07'. It never pads past the target length, and padEnd would give '70'. Remember it lives on strings — String(7) first, then pad.",
    }),
    outputEx({
      slug: 'output-pad-assemble',
      code: code`
        const pad = (n) => String(n).padStart(2, '0');
        const d = new Date('2024-03-05T09:08:07Z');
        console.log(d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()));
        console.log(pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ':' + pad(d.getUTCSeconds()));
        console.log(String(123).padStart(2, '0'));
      `,
      skills: ['formatting'],
      hints: ['getUTCMonth is 0-based; padStart never truncates.'],
      explanation:
        "The first line assembles 2024-03-05 — month 2 plus one, then padded. The second gives 09:08:07, every field padded to two. The third prints 123 unchanged: padStart guarantees a minimum width and does nothing when the string is already longer.",
    }),
    ...variants(
      [
        {
          slug: 'pad2', fn: 'pad2',
          desc: 'converts a non-negative integer to a string left-padded with zeros to at least 2 characters (longer numbers pass through unchanged)',
          cases: [
            { args: [5], expect: '05' },
            { args: [12], expect: '12' },
            { args: [0], expect: '00' },
            { args: [123], expect: '123' },
          ],
          sol: "export function pad2(n) {\n  return String(n).padStart(2, '0');\n}",
          nudge: "Turn the number into text first; padding is a string operation.",
          hint: "String(n) first — padStart is a string method.",
          why: "The workhorse of all clock-style formatting: convert, then pad to a minimum width of 2 with '0'. The 123 case pins the 'minimum, not maximum' semantics — padStart never truncates, which is exactly what you want for years or large hour counts.",
        },
        {
          slug: 'format-ymd', fn: 'formatYmd',
          desc: "formats an ISO instant as `'YYYY-MM-DD'` of its UTC calendar date — use the UTC getters, because offset inputs must land on the right UTC day",
          cases: [
            { args: ['2024-03-05T09:00:00Z'], expect: '2024-03-05' },
            { args: ['1999-12-31T23:00:00Z'], expect: '1999-12-31' },
            { args: ['2024-03-01T22:00:00-05:00'], expect: '2024-03-02' },
          ],
          sol: code`
            export function formatYmd(iso) {
              const d = new Date(iso);
              const pad = (n) => String(n).padStart(2, '0');
              return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
            }
          `,
          nudge: "An offset input such as '...T23:00-05:00' is already the next day in UTC, so do not slice the input text.",
          hint: 'Slicing the input string fails the offset case — go through a Date and the UTC getters.',
          why: "The tempting shortcut iso.slice(0, 10) copies the input's LOCAL calendar date, which is wrong the moment an offset appears: 22:00 at -05:00 is already 03:00Z the NEXT day. Parsing to an instant and reading UTC fields gives the date the rest of your UTC-based system will agree with.",
        },
        {
          slug: 'format-us-date', fn: 'formatUsDate',
          desc: "formats an ISO instant as US-style `'MM/DD/YYYY'` using its UTC fields",
          cases: [
            { args: ['2024-03-05T09:00:00Z'], expect: '03/05/2024' },
            { args: ['1999-12-31T23:00:00Z'], expect: '12/31/1999' },
            { args: ['2024-01-09T00:00:00Z'], expect: '01/09/2024' },
          ],
          sol: code`
            export function formatUsDate(iso) {
              const d = new Date(iso);
              const pad = (n) => String(n).padStart(2, '0');
              return pad(d.getUTCMonth() + 1) + '/' + pad(d.getUTCDate()) + '/' + d.getUTCFullYear();
            }
          `,
          hint: 'Same three fields as YYYY-MM-DD, reordered with slashes.',
          why: "Same fields, different order and separator — which is the point: once fields and padding are separated from assembly, any regional format is a rearrangement. Note that MM/DD/YYYY is ambiguous to half the world (is 03/05 March 5 or May 3?), which is why machine-facing strings should stay YYYY-MM-DD.",
        },
        {
          slug: 'format-time24', fn: 'formatTime24',
          desc: "formats an ISO instant's UTC time of day as `'HH:MM:SS'`",
          cases: [
            { args: ['2024-03-05T09:08:07Z'], expect: '09:08:07' },
            { args: ['2024-03-05T23:00:00Z'], expect: '23:00:00' },
            { args: ['2024-03-05T00:00:30Z'], expect: '00:00:30' },
          ],
          sol: code`
            export function formatTime24(iso) {
              const d = new Date(iso);
              const pad = (n) => String(n).padStart(2, '0');
              return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ':' + pad(d.getUTCSeconds());
            }
          `,
          nudge: "Read the three UTC time fields and pad each to two digits.",
          hint: 'getUTCHours / getUTCMinutes / getUTCSeconds, each through pad.',
          why: "The time-of-day half of the formatting toolkit: three UTC getters, three pads, two colons. Midnight renders as 00:00:30-style strings rather than disappearing — zero is a value like any other once padding is unconditional.",
        },
        {
          slug: 'format-long-date', fn: 'formatLongDate',
          desc: "formats an ISO instant as `'March 5, 2024'` — full English month name from a fixed array, unpadded day, full year",
          cases: [
            { args: ['2024-03-05T09:00:00Z'], expect: 'March 5, 2024' },
            { args: ['1999-12-31T23:00:00Z'], expect: 'December 31, 1999' },
            { args: ['2024-01-01T00:00:00Z'], expect: 'January 1, 2024' },
          ],
          sol: code`
            const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

            export function formatLongDate(iso) {
              const d = new Date(iso);
              return MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear();
            }
          `,
          nudge: "Month names come from a lookup array; the day is not padded.",
          hint: 'A 12-element names array indexed by getUTCMonth() — 0-based is an advantage here.',
          why: "The 0-based month finally pays off: it indexes the names array directly, no + 1. A fixed English array makes the output identical on every machine, which is the manual alternative to Intl.DateTimeFormat — were you to use Intl instead, you would pin both 'en-US' and timeZone: 'UTC'.",
        },
        {
          slug: 'format-weekday-date', fn: 'formatWeekdayDate',
          desc: "formats an ISO instant as `'Sunday, March 10, 2024'` — English weekday name, then the long date",
          cases: [
            { args: ['2024-03-10T12:00:00Z'], expect: 'Sunday, March 10, 2024' },
            { args: ['1970-01-01T00:00:00Z'], expect: 'Thursday, January 1, 1970' },
            { args: ['2024-12-25T06:00:00Z'], expect: 'Wednesday, December 25, 2024' },
          ],
          sol: code`
            const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
            const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

            export function formatWeekdayDate(iso) {
              const d = new Date(iso);
              return DAYS[d.getUTCDay()] + ', ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear();
            }
          `,
          nudge: "This is formatLongDate with a weekday name in front, from a second lookup array.",
          hint: 'Two lookup arrays: DAYS indexed by getUTCDay() (0 = Sunday), MONTHS by getUTCMonth().',
          why: "Two parallel arrays, two getters, one assembly line. getUTCDay (day-of-week, 0 = Sunday) and getUTCDate (day-of-month) differ by one letter and burn everyone once — the test cases would catch the swap immediately, which is what good cases are for.",
        },
        {
          slug: 'ordinal-suffix', fn: 'ordinal',
          desc: "appends the correct English ordinal suffix to a positive integer: `1` → `'1st'`, `2` → `'2nd'`, `3` → `'3rd'`, `4` → `'4th'` — and mind the teens: `11` → `'11th'`, `112` → `'112th'`",
          cases: [
            { args: [1], expect: '1st' },
            { args: [2], expect: '2nd' },
            { args: [3], expect: '3rd' },
            { args: [4], expect: '4th' },
            { args: [11], expect: '11th' },
            { args: [12], expect: '12th' },
            { args: [13], expect: '13th' },
            { args: [21], expect: '21st' },
            { args: [103], expect: '103rd' },
            { args: [112], expect: '112th' },
          ],
          sol: code`
            export function ordinal(n) {
              const mod100 = n % 100;
              if (mod100 >= 11 && mod100 <= 13) return n + 'th';
              const mod10 = n % 10;
              if (mod10 === 1) return n + 'st';
              if (mod10 === 2) return n + 'nd';
              if (mod10 === 3) return n + 'rd';
              return n + 'th';
            }
          `,
          nudge: "Most numbers follow the last digit, except 11, 12 and 13 (and 111, 112...), which always take 'th'.",
          hint: 'Check n % 100 for the 11-13 exception BEFORE looking at n % 10.',
          why: "English ordinals follow the last digit (1→st, 2→nd, 3→rd) EXCEPT the teens: 11th, 12th, 13th — and that exception recurs every hundred (111th, 112th). Testing n % 100 against 11-13 before the last-digit rules encodes the exception at the right precedence; checking n % 10 first ships '21st'-style code that also says '11st'.",
        },
        {
          slug: 'format-compact-stamp', fn: 'formatCompact',
          desc: "formats an ISO instant as the 8-character stamp `'YYYYMMDD'` (UTC fields, no separators) — the shape used in log and backup filenames",
          cases: [
            { args: ['2024-03-05T09:08:07Z'], expect: '20240305' },
            { args: ['1999-12-31T23:00:00Z'], expect: '19991231' },
            { args: ['2024-11-09T00:00:00Z'], expect: '20241109' },
          ],
          sol: code`
            export function formatCompact(iso) {
              const d = new Date(iso);
              const pad = (n) => String(n).padStart(2, '0');
              return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate());
            }
          `,
          hint: 'YYYY-MM-DD without the dashes — padding becomes load-bearing.',
          why: "Without separators the padding IS the format: an unpadded March would make 2024305 ambiguous (March 05? or the 30th of month 5?). Fixed-width fields keep the stamp parseable and — a bonus shared with ISO dates — make alphabetical order equal chronological order in file listings.",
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
          skills: ['formatting', ...(p.vocab || [])],
          reviewOf: p.reviewOf,
          starter: `export function ${p.fn}(/* ... */) {\n  // UTC getters + String(n).padStart(2, '0') — no local-time methods\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'format-time12',
      title: '12-hour clock tokens',
      prompt: code`
        Export \`formatTime12(iso, pattern)\` that renders the UTC time of day through a 12-hour token pattern.
        Tokens: \`h\` (hour 1-12, NOT padded), \`mm\` (2-digit minute), \`A\` (\`AM\` or \`PM\`).
        Midnight is \`12 AM\` and noon is \`12 PM\`. Other characters (patterns contain no other letters) pass through:
        \`formatTime12('2024-03-05T21:07:00Z', 'h:mm A')\` → \`'9:07 PM'\`.
      `,
      fn: 'formatTime12',
      cases: [
        { args: ['2024-03-05T00:05:00Z', 'h:mm A'], expect: '12:05 AM' },
        { args: ['2024-03-05T12:30:00Z', 'h:mm A'], expect: '12:30 PM' },
        { args: ['2024-03-05T09:08:00Z', 'h:mm A'], expect: '9:08 AM' },
        { args: ['2024-03-05T23:59:00Z', 'A h.mm'], expect: 'PM 11.59' },
        { args: ['2024-03-05T13:00:00+02:00', '[h:mm A]'], expect: '[11:00 AM]' },
      ],
      difficulty: 2,
      skills: ['formatting'],
      reviewOf: 'dates-formatting/formatting/date-patterns/format-date-tokens',
      starter: code`
        export function formatTime12(iso, pattern) {
          // map each token to its string, then replace all tokens in one pass
        }
      `,
      solution: code`
        export function formatTime12(iso, pattern) {
          const d = new Date(iso);
          const h24 = d.getUTCHours();
          const tokens = {
            h: String(h24 % 12 || 12),
            mm: String(d.getUTCMinutes()).padStart(2, '0'),
            A: h24 < 12 ? 'AM' : 'PM',
          };
          return pattern.replace(/mm|h|A/g, (t) => tokens[t]);
        }
      `,
      hints: [
        'h24 % 12 gives 0 for both midnight and noon; turn that 0 into 12.',
        'AM is hours 0-11 and PM is 12-23, so noon is PM.',
        'One replace with /mm|h|A/g and a replacer function substitutes every token in a single pass.',
      ],
      explanation:
        'The token-map-plus-single-replace technique from the challenge carries over, but the field conversion is new: the 12-hour clock maps 0 and 12 both to 12, which `h24 % 12 || 12` handles in one expression, and the AM/PM boundary sits at noon (12:30 is PM). The unpadded `h` token is a deliberate contrast with the padded `mm`; mixing padded and unpadded fields is normal in display formats. The offset case shows the fields are still read with UTC getters: 13:00 at +02:00 is 11:00 UTC.',
    }),
    fnEx({
      slug: 'format-date-tokens',
      title: 'Challenge: token-pattern formatDate',
      prompt: code`
        Export \`formatDate(iso, pattern)\` that renders an ISO instant through a token pattern using its UTC fields.
        Tokens: \`YYYY\` (4-digit year), \`MM\` (2-digit month), \`DD\` (2-digit day), \`HH\` (2-digit hour), \`mm\` (2-digit minute), \`ss\` (2-digit second).
        Non-token characters pass through untouched: \`formatDate('2024-03-05T09:08:07Z', 'DD/MM/YYYY HH:mm')\` → \`'05/03/2024 09:08'\`.
      `,
      fn: 'formatDate',
      cases: [
        { args: ['2024-03-05T09:08:07Z', 'YYYY-MM-DD'], expect: '2024-03-05' },
        { args: ['2024-03-05T09:08:07Z', 'DD/MM/YYYY HH:mm'], expect: '05/03/2024 09:08' },
        { args: ['2024-12-25T23:59:08Z', 'HH:mm:ss'], expect: '23:59:08' },
        { args: ['2024-03-05T09:08:07Z', 'MM-DD'], expect: '03-05' },
        { args: ['2024-03-05T09:08:07Z', 'at HH:mm'], expect: 'at 09:08' },
      ],
      difficulty: 3,
      skills: ['formatting'],
      starter: code`
        export function formatDate(iso, pattern) {
          // build a token -> padded-string map from the UTC getters,
          // then replace all tokens in one pass
        }
      `,
      solution: code`
        export function formatDate(iso, pattern) {
          const d = new Date(iso);
          const pad = (n) => String(n).padStart(2, '0');
          const tokens = {
            YYYY: String(d.getUTCFullYear()),
            MM: pad(d.getUTCMonth() + 1),
            DD: pad(d.getUTCDate()),
            HH: pad(d.getUTCHours()),
            mm: pad(d.getUTCMinutes()),
            ss: pad(d.getUTCSeconds()),
          };
          return pattern.replace(/YYYY|MM|DD|HH|mm|ss/g, (t) => tokens[t]);
        }
      `,
      hints: [
        'Compute every token value once up front into an object.',
        "One global regex alternation — /YYYY|MM|DD|HH|mm|ss/g — with a replacer function does all substitutions in a single pass.",
        'Replacing tokens one-by-one in sequence is a trap: an earlier replacement can inject digits that a later token pattern then mangles.',
      ],
      explanation:
        "This is a tiny template engine, the heart of every date library's format(). The single-pass replace with an alternation regex is the crucial move: each piece of the pattern is consumed exactly once, so token values containing digits can never be re-matched. Chained .replace calls fail subtly — after MM becomes 03, a later pass might find token-like text that the first pass created. The token map also makes the dialect trivially extensible: supporting a new token is one more entry, not new parsing logic.",
    }),
  ]
);

// ---------- Lesson: validated parsing & number formatting ----------

const numbersValidationLesson = lesson(
  'numbers-validation',
  'Validated parsing & number formatting',
  `
## Trust nothing, normalize everything

\`Date.parse\` is dangerously forgiving: \`'2024-02-30T00:00:00Z'\` does not fail — it **rolls over** to March 1 and returns a perfectly healthy number. A birthday form that accepts February 30th has a bug no exception will ever surface. Strict parsing is a three-step discipline:

\`\`\`js
function parseYmdStrict(text) {
  const m = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(text);   // 1. shape
  if (!m) return null;
  const [year, month, day] = m.slice(1).map(Number);
  if (month < 1 || month > 12) return null;              // 2. range
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day < 1 || day > last) return null;                // 3. calendar
  return { year, month, day };
}
\`\`\`

Line by line: the anchored regex rejects anything that is not exactly four-two-two digits; the range check rejects month 13; and the day-0 trick from the UTC-math module supplies the real month length, so February 30th — and February 29th in a non-leap year — return \`null\` instead of rolling over.

Number formatting is the same assembly discipline in reverse. Group thousands by walking the digits and dropping a comma every third position from the right. Keep **money in integer cents** — \`0.1 + 0.2 !== 0.3\` in floating point, but \`10 + 20 === 30\` in cents, always. (\`Intl.NumberFormat('en-US')\` can group for you — pinned to an explicit locale — but you should know what it does under the hood.)

### Common mistakes

- Validating with \`!Number.isNaN(Date.parse(text))\` alone — rollover means invalid *calendar* dates still parse.
- Doing money math in floating-point dollars, then \`toFixed\` hiding the drift until the pennies stop adding up.
- Grouping digits from the left: commas count from the **right** (\`1,234,567\` — the leftmost group is the short one).
`,
  [
    quiz({
      slug: 'quiz-feb30',
      prompt: "What does `Date.parse('2024-02-30T00:00:00Z')` do?",
      options: [
        'Returns the epoch millis of 2024-03-01T00:00:00Z — the date rolls over',
        'Returns NaN, because February 30th does not exist',
        'Throws a RangeError',
        'Returns the epoch millis of 2024-02-29T00:00:00Z — clamped to the month end',
      ],
      answer: 0,
      skills: ['formatting', 'timestamps'],
      explanation:
        'The day is within the 01-31 grammar, so parsing succeeds and the out-of-range day arithmetic ROLLS OVER into March 1. No error, no NaN, no clamping — just a silently different date. This is exactly why validated parsing must check the day against the real month length instead of trusting Date.parse. (A month of 13, by contrast, fails the grammar and does return NaN.)',
    }),
    outputEx({
      slug: 'output-rollover-tofixed',
      code: code`
        console.log(new Date('2024-02-30T00:00:00Z').toISOString());
        console.log(Date.parse('2024-13-01T00:00:00Z'));
        console.log((3.5).toFixed(2));
        console.log((0.1 + 0.2 === 0.3));
      `,
      skills: ['formatting'],
      hints: ['Feb 30 rolls over; month 13 fails the grammar; toFixed returns a padded STRING.'],
      explanation:
        "February 30th rolls over to 2024-03-01 — valid grammar, impossible calendar date, silent correction. Month 13 violates the ISO grammar itself, so that parse is NaN. toFixed(2) renders 3.5 as the string '3.50', padding the decimals. And 0.1 + 0.2 is 0.30000000000000004 in binary floating point — the reason money lives in integer cents.",
    }),
    ...variants(
      [
        {
          slug: 'thousands-sep', fn: 'thousands',
          desc: "formats an integer with comma thousands separators: `1234567` → `'1,234,567'` (negatives keep their sign: `-1234` → `'-1,234'`)",
          cases: [
            { args: [1234567], expect: '1,234,567' },
            { args: [999], expect: '999' },
            { args: [1000], expect: '1,000' },
            { args: [-1234], expect: '-1,234' },
            { args: [0], expect: '0' },
          ],
          sol: code`
            export function thousands(n) {
              const sign = n < 0 ? '-' : '';
              const digits = String(Math.abs(n));
              let out = '';
              for (let i = 0; i < digits.length; i++) {
                out += digits[i];
                const fromEnd = digits.length - 1 - i;
                if (fromEnd > 0 && fromEnd % 3 === 0) out += ',';
              }
              return sign + out;
            }
          `,
          nudge: "Group digits in threes from the right, and keep the minus sign out of the grouping.",
          hint: 'Split off the sign first, then walk the digits placing a comma whenever the remaining count is a positive multiple of 3.',
          why: "Commas count from the RIGHT, so the walk tracks how many digits remain: a comma lands after a digit when the remainder is a positive multiple of three, which naturally makes the leftmost group the short one. Handling the sign separately keeps '-1,234' from becoming '-,1,234'. Intl.NumberFormat('en-US').format does the same thing — pinned locale required — but now you know the algorithm inside it.",
        },
        {
          slug: 'fixed-two', fn: 'formatFixed',
          desc: "formats a number with exactly 2 decimal places using toFixed: `3.5` → `'3.50'`, `2` → `'2.00'`",
          cases: [
            { args: [3.5], expect: '3.50' },
            { args: [2], expect: '2.00' },
            { args: [1.239], expect: '1.24' },
          ],
          sol: "export function formatFixed(n) {\n  return n.toFixed(2);\n}",
          nudge: "One Number method rounds and pads to a fixed number of decimals.",
          hint: 'toFixed(2) both rounds and pads — and returns a string.',
          why: "toFixed does two jobs at once: rounds to the requested precision (1.239 → '1.24') and pads with zeros (3.5 → '3.50'). The return type is a STRING — the padding would be unrepresentable in a number. Treat it as a display-edge tool only; doing further math on its output means parsing it back and reintroducing float error.",
        },
        {
          slug: 'cents-to-usd', fn: 'centsToUsd',
          desc: "renders integer cents as a US dollar string with thousands grouping: `123456` → `'$1,234.56'`; negatives as `'-$5.00'`. All arithmetic stays in integers",
          cases: [
            { args: [123456], expect: '$1,234.56' },
            { args: [99], expect: '$0.99' },
            { args: [100000], expect: '$1,000.00' },
            { args: [-500], expect: '-$5.00' },
          ],
          sol: code`
            export function centsToUsd(cents) {
              const sign = cents < 0 ? '-' : '';
              const abs = Math.abs(cents);
              const dollars = String(Math.floor(abs / 100));
              const rem = String(abs % 100).padStart(2, '0');
              let grouped = '';
              for (let i = 0; i < dollars.length; i++) {
                grouped += dollars[i];
                const fromEnd = dollars.length - 1 - i;
                if (fromEnd > 0 && fromEnd % 3 === 0) grouped += ',';
              }
              return sign + '$' + grouped + '.' + rem;
            }
          `,
          nudge: "Never divide into a float: split the integer cents into whole dollars and leftover cents.",
          hint: 'floor(abs / 100) for dollars, abs % 100 padded to 2 for cents, thousands-group the dollars, reattach the sign in front of the $.',
          why: "Integer divmod splits cents into dollars and remainder with zero floating-point involvement — 99 cents is $0.99 by arithmetic, not by rounding luck. Padding the cents field matters ($1,000.00, never $1,000.0), and placing the sign before the $ (-$5.00) is the US convention. Everything stays exact because no value was ever a float.",
        },
        {
          slug: 'parse-usd', vocab: ['regex-basics'], fn: 'parseUsd',
          desc: "parses a strict US dollar string back into integer cents: `'$1,234.56'` → `123456`. Require the $, correct comma grouping, and exactly 2 decimals; anything else (including `'$1234.56'`) returns `null`",
          cases: [
            { args: ['$1,234.56'], expect: 123456 },
            { args: ['$0.99'], expect: 99 },
            { args: ['$12.00'], expect: 1200 },
            { args: ['$1234.56'], expect: null },
            { args: ['12.34'], expect: null },
          ],
          sol: code`
            export function parseUsd(text) {
              const m = /^\\$(\\d{1,3}(?:,\\d{3})*)\\.(\\d{2})$/.exec(text);
              if (!m) return null;
              const dollars = Number(m[1].replace(/,/g, ''));
              return dollars * 100 + Number(m[2]);
            }
          `,
          nudge: "Check the whole shape first ($, comma groups, two decimals); only then strip characters and compute cents.",
          hint: "The grouping pattern is \\d{1,3} followed by zero or more (?:,\\d{3}) groups; strip the commas only AFTER the shape check passes.",
          why: "The regex encodes the full format contract: leading $, a 1-3 digit head, then comma-separated groups of exactly three, then exactly two decimals. '$1234.56' fails because four ungrouped digits cannot match the head — strictness catches malformed data instead of guessing. Once the shape is verified, stripping commas and converting to integer cents is safe, and the result feeds straight back into exact integer math.",
        },
        {
          slug: 'parse-ymd-strict', vocab: ['regex-basics'], reviewOf: 'dates-formatting/formatting/numbers-validation/parse-us-date-strict', fn: 'parseYmdStrict',
          desc: "parses `'YYYY-MM-DD'` into `{ year, month, day }` with FULL calendar validation — reject month 0 or 13, day 0, and days that do not exist in that month (leap years matter). Return `null` on any failure",
          cases: [
            { args: ['2024-03-05'], expect: { year: 2024, month: 3, day: 5 } },
            { args: ['2024-02-29'], expect: { year: 2024, month: 2, day: 29 } },
            { args: ['2023-02-29'], expect: null },
            { args: ['2024-02-30'], expect: null },
            { args: ['2024-13-01'], expect: null },
            { args: ['hello'], expect: null },
          ],
          sol: code`
            export function parseYmdStrict(text) {
              const m = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(text);
              if (!m) return null;
              const year = Number(m[1]);
              const month = Number(m[2]);
              const day = Number(m[3]);
              if (month < 1 || month > 12) return null;
              const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
              if (day < 1 || day > last) return null;
              return { year, month, day };
            }
          `,
          nudge: "Validate in layers: the text shape, then the month range, then whether that day exists in that month.",
          hint: 'Shape (regex) → range (month 1-12) → calendar (day against the real month length via the Date.UTC day-0 trick).',
          why: "The three validation layers each catch what the previous cannot: the regex rejects 'hello', the range check rejects month 13, and the day-0 month-length lookup rejects Feb 30 always and Feb 29 in non-leap years — the exact dates Date.parse would silently roll over. The 2024/2023 case pair is the leap-year rule made executable.",
        },
        {
          slug: 'format-percent', fn: 'formatPercent',
          desc: "formats `part` of `whole` as a percentage with one decimal place: `formatPercent(1, 4)` → `'25.0%'` (args: part, whole; whole is never 0)",
          cases: [
            { args: [1, 4], expect: '25.0%' },
            { args: [1, 3], expect: '33.3%' },
            { args: [2, 2], expect: '100.0%' },
            { args: [0, 5], expect: '0.0%' },
          ],
          sol: code`
            export function formatPercent(part, whole) {
              return ((part / whole) * 100).toFixed(1) + '%';
            }
          `,
          nudge: "Turn the ratio into a percentage first, then fix the decimals and add the sign.",
          hint: "Scale the ratio by 100 BEFORE toFixed(1), then append '%'.",
          why: "Order matters: toFixed must see the already-scaled value, or 1/3 would render as '0.3%' instead of '33.3%'. One decimal of precision keeps 33.333... honest without noise, and even 100 gets the uniform treatment — '100.0%' keeps columns aligned in a report.",
        },
        {
          slug: 'parse-time24', vocab: ['regex-basics'], fn: 'parseTime24',
          desc: "parses a strict `'HH:MM'` wall-clock time (both exactly 2 digits, hours 00-23, minutes 00-59) into minutes since midnight, or `null`: `'09:30'` → `570`",
          cases: [
            { args: ['09:30'], expect: 570 },
            { args: ['23:59'], expect: 1439 },
            { args: ['00:00'], expect: 0 },
            { args: ['24:00'], expect: null },
            { args: ['9:30'], expect: null },
            { args: ['12:60'], expect: null },
          ],
          sol: code`
            export function parseTime24(text) {
              const m = /^(\\d{2}):(\\d{2})$/.exec(text);
              if (!m) return null;
              const hours = Number(m[1]);
              const minutes = Number(m[2]);
              if (hours > 23 || minutes > 59) return null;
              return hours * 60 + minutes;
            }
          `,
          nudge: "Shape check first, then range check. A clock time has a maximum hour.",
          hint: "Shape first, then range — and unlike a duration, a wall-clock hour IS capped at 23.",
          why: "Compare this to the duration parser from the previous module's lesson: identical shape check, but now hours cap at 23 because '24:00' is not a time on the clock. Whether a field has a semantic ceiling depends on what the value MEANS, not what it looks like. Minutes-since-midnight output turns later time comparisons into plain integer math.",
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
          skills: ['formatting', ...(p.vocab || [])],
          reviewOf: p.reviewOf,
          starter: `export function ${p.fn}(/* ... */) {\n  // validate shape, then range, then meaning — return null on any failure\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'parse-us-date-strict',
      title: 'Challenge: strict US date to canonical ISO',
      prompt: code`
        Export \`parseUsDate(text)\` for strict \`'MM/DD/YYYY'\` input (each part exactly 2-2-4 digits).
        Validate the month (01-12) and the day against the REAL length of that month in that year (leap years!).
        On success return the canonical ISO instant for UTC midnight of that date (\`toISOString\` form); on any failure return \`null\`.
      `,
      fn: 'parseUsDate',
      cases: [
        { args: ['03/05/2024'], expect: '2024-03-05T00:00:00.000Z' },
        { args: ['02/29/2024'], expect: '2024-02-29T00:00:00.000Z' },
        { args: ['02/29/2023'], expect: null },
        { args: ['13/01/2024'], expect: null },
        { args: ['00/10/2024'], expect: null },
        { args: ['3/5/2024'], expect: null },
        { args: ['01/01/2024'], expect: '2024-01-01T00:00:00.000Z', label: 'boundary: January 1st is valid' },
        { args: ['12/31/2023'], expect: '2023-12-31T00:00:00.000Z', label: 'boundary: December 31st is valid' },
      ],
      difficulty: 3,
      skills: ['formatting', 'timestamps'],
      starter: code`
        export function parseUsDate(text) {
          // shape: /^(\\d{2})\\/(\\d{2})\\/(\\d{4})$/ — then range, then real month length,
          // then build the instant with Date.UTC and return toISOString()
        }
      `,
      solution: code`
        export function parseUsDate(text) {
          const m = /^(\\d{2})\\/(\\d{2})\\/(\\d{4})$/.exec(text);
          if (!m) return null;
          const month = Number(m[1]);
          const day = Number(m[2]);
          const year = Number(m[3]);
          if (month < 1 || month > 12) return null;
          const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
          if (day < 1 || day > last) return null;
          return new Date(Date.UTC(year, month - 1, day)).toISOString();
        }
      `,
      hints: [
        'Forward slashes need escaping inside a regex literal: \\/.',
        'US order is month FIRST — m[1] is the month, m[2] the day.',
        'Only after all three validation layers pass do you touch Date.UTC — remember it wants a 0-based month.',
      ],
      explanation:
        "This challenge chains the whole lesson: strict shape, range check, real calendar check, and only then construction — by which point Date.UTC's rollover behavior is harmless because every field is already proven valid. Returning the canonical toISOString form converts a locale-specific human format into the one representation the rest of a UTC-based system speaks. The 02/29 pair of cases is the regression test that catches any shortcut: 2024 passes, 2023 must not.",
    }),
  ]
);

export default module_('formatting', 'Formatting & Parsing', [datePatternsLesson, numbersValidationLesson]);
