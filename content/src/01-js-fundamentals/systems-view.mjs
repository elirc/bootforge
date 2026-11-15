import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';

// ---------- Lesson: systems-view (Wave 5) ----------
// How the fundamentals (strings, numbers, truthiness, conditionals, loops,
// closures) show up when a real service starts up, decides what to do, and
// reports on itself. Everything is plain, deterministic JS.

const SD = 'system-design';

export default lesson(
  'systems-view',
  'Systems view: JavaScript fundamentals at scale',
  `
## The same fundamentals, running on a fleet

A production web service is a JavaScript program like the ones you have written in this course. The difference is scale. The same code runs on ten or a hundred machines at once, each started with its own **configuration**, and each one must decide quickly and consistently what to do with every request. Three everyday jobs use only the fundamentals you already know:

1. **Parsing configuration.** Services read settings such as port, timeout and debug mode from *environment variables*. An environment variable is **always a string**, or missing (\`undefined\`). In **Primitive Types & typeof** and **Numbers, Math, and Floating Point** you saw that \`Number('')\` is \`0\` and \`Number('80a')\` is \`NaN\`. A config loader is where those facts start to matter.
2. **Feature flags.** A flag is a conditional that decides whether new code runs. A *percentage rollout* turns a feature on for, say, 10% of users. It needs a **deterministic** bucket per user: the same user must get the same answer on every machine and every request. A loop over a string's character codes, from **Strings & Template Literals**, can do this.
3. **Request-log summaries.** Every request writes a log line. Counting the lines with status \`>= 500\` is a loop with a guard clause, the pattern from **for, while, for...of**. It is also the first number an engineer checks during an outage.

The lesson's examples are small simulations: plain strings and objects stand in for real environment variables and log files.

### Worked example: a port that survives real input

\`\`\`js
function parsePort(raw) {
  if (raw === undefined) return null;      // variable not set at all
  const text = raw.trim();                 // ' 8080 ' from a sloppy deploy file
  if (!/^[0-9]+$/.test(text)) return null; // '80a', '', '-1' are not ports
  const n = Number(text);
  return n >= 1 && n <= 65535 ? n : null;  // range check: a guard clause
}

parsePort(' 8080 ');  // 8080
parsePort('80a');     // null  (parseInt would have said 80!)
parsePort('');        // null  (Number('') would have said 0!)
\`\`\`

Line by line: a missing variable is reported as \`null\` rather than guessed. \`trim()\` forgives harmless whitespace. The digit check rejects anything that only *looks* numeric. Only then do we convert, and the range check is the same inclusive \`>= && <=\` pattern from **Comparisons, Truthiness, ??, ||, &&**. The function never throws and never invents a value, so the caller can decide to **fail fast at startup**. A misconfigured machine should refuse to start rather than serve traffic on the wrong port.

### Why "consistent" matters at scale

On one laptop a random coin flip for a feature flag looks fine. Behind a load balancer, a user's next request may land on a different machine, and the feature would flicker on and off. The deterministic bucket solves this. A pure function of the user id gives every machine the same answer without them talking to each other. That idea, *stable (deterministic) hashing*, returns again and again in system design, from feature-flag rollouts to choosing which shard holds a record. (Its more elaborate cousin, consistent hashing, also keeps most keys in place when machines are added or removed.)

### Common mistakes

- Using \`||\` for numeric defaults: \`Number(raw) || 5000\` turns a deliberate timeout of \`0\` into \`5000\`. Use \`??\` on a value that is truly missing, as the truthiness lesson taught.
- Treating the string \`'false'\` as false. It is a non-empty string, so it is **truthy**. \`Boolean(process.env.DEBUG)\` is \`true\` for \`DEBUG=false\`.
- \`parseInt('80a')\` returns \`80\`. It quietly accepts garbage, so validate the whole string first.
- Using \`Math.random()\` for rollouts. The same user then sees different behavior on each request.
- Swallowing bad config with a silent default. One machine with a typo then behaves differently from the rest of the fleet, which is very hard to debug.
`,
  [
    quiz({
      slug: 'quiz-env-strings',
      skills: [SD, 'crud-validation'],
      prompt: "A service runs with the environment variable `DEBUG=false`. The code says `const debug = Boolean(process.env.DEBUG);`. What is `debug`?",
      options: ['`false`, because the text says false', '`true`, because any non-empty string is truthy', '`undefined`, because env values are not booleans', 'It throws a TypeError'],
      answer: 1,
      explanation:
        "Environment variables are always strings. `'false'` is a non-empty string, and from the truthiness lesson, every non-empty string is truthy. So `Boolean('false')` is `true`, and debug logging turns on across the whole fleet. Config loaders must compare text explicitly, for example `raw.trim().toLowerCase() === 'true'`.",
      hints: ['What type does every environment variable have?', 'Recall the list of the eight falsy values. Is `\'false\'` on it?'],
    }),
    quiz({
      slug: 'quiz-timeout-default',
      skills: [SD, 'crud-validation'],
      prompt: "An operator sets `TIMEOUT_MS=0` on purpose, meaning \"no timeout\". Which line keeps that 0 and still defaults to 5000 when the variable is missing?",
      options: [
        '`const t = Number(raw) || 5000;`',
        '`const t = raw === undefined ? 5000 : Number(raw);`',
        '`const t = parseInt(raw) || 5000;`',
        '`const t = raw ? Number(raw) : 5000;`',
      ],
      answer: 1,
      explanation:
        "Only the explicit `undefined` check tells \"not set\" apart from \"set to 0\". Both `||` versions replace the falsy `0` with 5000. `raw ? ... : ...` gets `'0'` right, because `'0'` is a truthy string, but it treats an empty `TIMEOUT_MS=` as missing. That may or may not be what you want, but it is not what the operator asked for. This is the `??` versus `||` lesson applied to configuration.",
      hints: ['Which operators treat 0 as \"missing\"?', 'You want to test for undefined, not for falsiness.'],
    }),
    quiz({
      slug: 'quiz-fail-fast',
      skills: [SD, 'reliability'],
      prompt: 'One of 40 machines starts with `PORT=80a` because of a typo. Which behavior is best for the fleet?',
      options: [
        'Silently fall back to port 3000 so the machine stays up',
        'Refuse to start and log a clear error naming PORT, so the deploy is flagged and the other 39 keep serving',
        'Start anyway and let the first request crash',
        'Use `parseInt`, which turns it into 80',
      ],
      answer: 1,
      explanation:
        'Failing fast at startup turns a hidden misconfiguration into an obvious, attributable error. A load balancer simply never routes traffic to a machine that did not come up. A silent default makes one machine behave differently from the others, and that is among the hardest bugs to track down at scale. `parseInt` "fixes" the typo into a different wrong value.',
      hints: ['Which option makes the mistake visible to a human right away?'],
    }),
    quiz({
      slug: 'quiz-deterministic-rollout',
      skills: [SD],
      prompt: 'A feature is being rolled out to 10% of users. Why compute each user\'s bucket from their user id instead of calling `Math.random() < 0.1` per request?',
      options: [
        '`Math.random` is too slow for production',
        'A user\'s requests hit different machines, and random checks would make the feature flicker on and off for them. A function of the id gives every machine the same answer.',
        'Math.random can return values above 1',
        'There is no difference at large scale',
      ],
      answer: 1,
      explanation:
        'Determinism is what makes many independent machines agree without coordinating. A pure function of the user id, like the pure functions you wrote in this course, returns the same bucket every time. The user therefore has a stable experience, and raising the percentage from 10 to 20 only adds users without reshuffling the ones already in.',
      hints: ['Think about a user whose two requests land on two different servers.'],
    }),
    outputEx({
      slug: 'output-number-parsing',
      skills: [SD, 'crud-validation'],
      prompt: 'Config values arrive as strings. Predict exactly what this prints.',
      code: code`
        console.log(Number(''));
        console.log(Number(' 8080 '));
        console.log(Number('80a'));
        console.log(parseInt('80a', 10));
      `,
      explanation:
        "`Number('')` is `0`. That is surprising, and it is dangerous for a required setting. `Number` ignores surrounding whitespace, so `' 8080 '` becomes 8080. `Number('80a')` is `NaN` because the whole string must be numeric. `parseInt` stops at the first non-digit and returns 80, quietly hiding the typo. That is why a config loader validates the full text before converting.",
      hints: ['Number() needs the whole (trimmed) string to be numeric.', 'parseInt reads digits until it hits something else.'],
    }),
    outputEx({
      slug: 'output-flag-truthiness',
      skills: [SD],
      prompt: 'Three machines read the same flag from slightly different deploy files. Predict the output.',
      code: code`
        const values = ['true', 'false', ''];
        for (const raw of values) {
          const naive = raw ? 'on' : 'off';
          const strict = raw.trim().toLowerCase() === 'true' ? 'on' : 'off';
          console.log(JSON.stringify(raw) + ' naive=' + naive + ' strict=' + strict);
        }
      `,
      explanation:
        "The naive check is a truthiness test, so `'false'` (non-empty) turns the feature on. Only the empty string is falsy. The strict check compares the text and gets all three right. One string, two interpretations: this is how a fleet ends up with some machines running a feature that was supposedly off.",
      hints: ['Which of the three strings are truthy?'],
    }),
    outputEx({
      slug: 'output-log-tally',
      skills: [SD, 'observability'],
      prompt: 'A tiny request-log summary. Predict the output.',
      code: code`
        const lines = ['GET /a 200', 'GET /b 503', 'POST /c 201', 'GET /d 500', 'GET /e 404'];
        let errors = 0;
        let clientErrors = 0;
        for (const line of lines) {
          const status = Number(line.split(' ')[2]);
          if (status >= 500) {
            errors += 1;
            continue;
          }
          if (status >= 400) clientErrors += 1;
        }
        console.log('server errors: ' + errors);
        console.log('client errors: ' + clientErrors);
        console.log('error rate: ' + (errors / lines.length) * 100 + '%');
      `,
      explanation:
        'Splitting on spaces puts the status code at index 2. The 503 and 500 lines count as server errors, and `continue` skips the client-error check for them. The 404 is the only client error. 2 of 5 requests is 40%. Server errors (5xx) and client errors (4xx) are tracked separately because only 5xx usually means "our system is broken".',
      hints: ['`continue` jumps to the next line of the log.', 'The status is the third word.'],
    }),
    fnEx({
      slug: 'parse-port',
      skills: [SD, 'crud-validation'],
      title: 'Parse a port from config',
      prompt:
        'Every server in a fleet reads its port from an environment variable, which is a string or `undefined`. Export `parsePort(raw)`. Trim the text. If what remains is made only of digits and is an integer from 1 to 65535 inclusive, return it as a number. Otherwise (missing, empty, has letters or a sign, out of range) return `null`. Never guess: `parseInt`-style leniency is exactly the bug to avoid.',
      fn: 'parsePort',
      starter: 'export function parsePort(raw) {\n  // your code here\n}\n',
      solution: code`
        export function parsePort(raw) {
          if (raw === undefined) return null;
          const text = raw.trim();
          if (!/^[0-9]+$/.test(text)) return null;
          const n = Number(text);
          return n >= 1 && n <= 65535 ? n : null;
        }
      `,
      cases: [
        { args: ['8080'], expect: 8080 },
        { args: [' 3000 '], expect: 3000 },
        { args: ['80a'], expect: null },
        { args: [''], expect: null },
        { args: ['0'], expect: null },
        { args: ['65536'], expect: null },
        { args: ['-1'], expect: null },
        { args: ['65535'], expect: 65535 },
      ],
      hints: ['Handle the undefined case first, then trim.', 'Test the whole string for digits before converting, e.g. /^[0-9]+$/.', 'Finish with an inclusive range guard.'],
      explanation:
        'Validating the whole text before converting closes both traps: `Number(\'\')` would give 0, and `parseInt(\'80a\')` would give 80. The inclusive range check is the comparison pattern from early in this course. Returning `null` instead of a guessed default lets the startup code fail fast with a clear message.',
    }),
    fnEx({
      slug: 'parse-bool-flag',
      skills: [SD, 'crud-validation'],
      title: 'Parse a boolean flag',
      prompt:
        "Export `parseBool(raw, fallback)` for feature-flag environment variables. Compare case-insensitively after trimming. `'true'`, `'1'`, `'yes'` and `'on'` mean `true`. `'false'`, `'0'`, `'no'` and `'off'` mean `false`. A missing value (`undefined`), an empty string or any other text returns `fallback`. Remember: `Boolean('false')` is `true`, so you must compare the text.",
      fn: 'parseBool',
      starter: 'export function parseBool(raw, fallback) {\n  // your code here\n}\n',
      solution: code`
        export function parseBool(raw, fallback) {
          if (raw === undefined) return fallback;
          const text = raw.trim().toLowerCase();
          if (text === 'true' || text === '1' || text === 'yes' || text === 'on') return true;
          if (text === 'false' || text === '0' || text === 'no' || text === 'off') return false;
          return fallback;
        }
      `,
      cases: [
        { args: ['true', false], expect: true },
        { args: [' YES ', false], expect: true },
        { args: ['false', true], expect: false },
        { args: ['0', true], expect: false },
        { args: ['Off', true], expect: false },
        { args: ['', true], expect: true },
        { args: ['maybe', false], expect: false },
      ],
      hints: ['Normalize first: trim, then lowercase.', 'Two groups of accepted words; everything else falls through to the fallback.'],
      explanation:
        'Normalizing with `trim().toLowerCase()` makes `\' YES \'` and `\'yes\'` identical, so harmless formatting differences between deploy files do not change behavior. Explicit word lists replace truthiness, which would treat `\'false\'` and `\'0\'` as true. Unknown text falls back instead of guessing.',
    }),
    fnEx({
      slug: 'read-timeout',
      skills: [SD, 'crud-validation'],
      title: 'Timeout with a real default',
      prompt:
        'Export `readTimeout(raw, fallback)`. If `raw` is `undefined` or only whitespace, return `fallback`. Otherwise convert with `Number(raw)`. If the result is a finite number `>= 0`, return it. Note that `0` is a legal value meaning "no timeout" and must be kept. For `NaN`, negatives or infinities, return `fallback`.',
      fn: 'readTimeout',
      starter: 'export function readTimeout(raw, fallback) {\n  // your code here\n}\n',
      solution: code`
        export function readTimeout(raw, fallback) {
          if (raw === undefined || raw.trim() === '') return fallback;
          const n = Number(raw);
          if (Number.isFinite(n) && n >= 0) return n;
          return fallback;
        }
      `,
      cases: [
        { args: ['2500', 5000], expect: 2500 },
        { args: ['0', 5000], expect: 0 },
        { args: ['   ', 5000], expect: 5000 },
        { args: ['abc', 5000], expect: 5000 },
        { args: ['-5', 5000], expect: 5000 },
        { args: ['Infinity', 5000], expect: 5000 },
        { args: ['1.5', 5000], expect: 1.5 },
      ],
      hints: ['Check for "missing" explicitly instead of using ||.', 'Number.isFinite rejects NaN and both infinities in one test.'],
      explanation:
        'The bug this avoids is `Number(raw) || fallback`, which turns the deliberate 0 into the fallback. Checking for missing input first, then validating with `Number.isFinite`, keeps every legal value, including 0, and rejects only nonsense. Treating whitespace-only as missing matters because `Number(\'   \')` is 0.',
    }),
    fnEx({
      slug: 'flag-mode',
      skills: [SD],
      title: 'Feature flag modes',
      prompt:
        "A flag service stores each flag as a mode string. Export `flagEnabled(mode, role)` using a `switch`: `'on'` → `true`; `'off'` → `false`; `'staff'` → true only when `role === 'staff'`; `'beta'` → true when role is `'staff'` or `'beta'`. For any unknown mode return `false`, so a typo in the flag store fails closed and the new code stays off.",
      fn: 'flagEnabled',
      starter: 'export function flagEnabled(mode, role) {\n  // your code here\n}\n',
      solution: code`
        export function flagEnabled(mode, role) {
          switch (mode) {
            case 'on':
              return true;
            case 'off':
              return false;
            case 'staff':
              return role === 'staff';
            case 'beta':
              return role === 'staff' || role === 'beta';
            default:
              return false;
          }
        }
      `,
      cases: [
        { args: ['on', 'guest'], expect: true },
        { args: ['off', 'staff'], expect: false },
        { args: ['staff', 'staff'], expect: true },
        { args: ['staff', 'beta'], expect: false },
        { args: ['beta', 'beta'], expect: true },
        { args: ['beta', 'guest'], expect: false },
        { args: ['ON', 'staff'], expect: false },
      ],
      hints: ['One case per mode, each returning directly.', 'The default branch is your safety net for typos.'],
      explanation:
        'A `switch` with a return in every case, from the switch lesson, reads like a policy table. The `default: return false` branch is a deliberate *fail-closed* choice. Unknown modes, including the case typo `ON`, keep unfinished code switched off instead of exposing it to everyone.',
    }),
    fnEx({
      slug: 'user-bucket',
      skills: [SD],
      title: 'Deterministic user bucket',
      prompt:
        'For percentage rollouts every machine must put a user in the same bucket. Export `bucketOf(userId)`: loop over the string and add up `userId.charCodeAt(i) * (i + 1)` for every index `i`. Return the total modulo 100, a number from 0 to 99. No randomness: the same id must always give the same bucket.',
      fn: 'bucketOf',
      starter: 'export function bucketOf(userId) {\n  // your code here\n}\n',
      solution: code`
        export function bucketOf(userId) {
          let total = 0;
          for (let i = 0; i < userId.length; i++) {
            total += userId.charCodeAt(i) * (i + 1);
          }
          return total % 100;
        }
      `,
      cases: [
        { args: ['a'], expect: 97 },
        { args: ['ab'], expect: 93 },
        { args: ['ba'], expect: 92 },
        { args: ['u42'], expect: 71 },
        { args: [''], expect: 0 },
      ],
      hints: ['A counted for loop gives you the index i you need for the weight.', 'Weighting by position makes "ab" and "ba" land in different buckets.'],
      explanation:
        'This is a tiny hash function: a loop that folds a string into a number, then `% 100` to squeeze it into buckets. Multiplying by the position stops anagrams from colliding. Because the function is pure, every server computes the same bucket for `u42` without any coordination. Real systems use stronger hashes, but the idea is the same.',
    }),
    fnEx({
      slug: 'in-rollout',
      skills: [SD],
      title: 'Percentage rollout check',
      prompt:
        'Export `inRollout(userId, percent)`. Compute the bucket exactly as in the previous exercise: sum `userId.charCodeAt(i) * (i + 1)` over the string, then `% 100`. Return `true` when the bucket is less than `percent`. So `percent` 0 includes nobody, 100 includes everybody, and raising the percent only ever adds users.',
      fn: 'inRollout',
      starter: 'export function inRollout(userId, percent) {\n  // your code here\n}\n',
      solution: code`
        function bucketOf(userId) {
          let total = 0;
          for (let i = 0; i < userId.length; i++) total += userId.charCodeAt(i) * (i + 1);
          return total % 100;
        }

        export function inRollout(userId, percent) {
          return bucketOf(userId) < percent;
        }
      `,
      cases: [
        { args: ['u42', 71], expect: false },
        { args: ['u42', 72], expect: true },
        { args: ['a', 100], expect: true },
        { args: ['a', 0], expect: false },
        { args: ['ab', 93], expect: false },
        { args: ['ab', 94], expect: true },
      ],
      hints: ['Reuse the bucket loop as a small helper function.', 'Strictly less than: bucket 93 is in at 94% but not at 93%.'],
      explanation:
        'Comparing a stable bucket to a threshold gives a rollout that only grows. A user in at 10% is still in at 20%, so nobody sees a feature appear and then vanish. The `<` comparison makes the edges exact: 0% is nobody, and 100% is everybody because buckets stop at 99.',
    }),
    fnEx({
      slug: 'status-class',
      skills: [SD, 'observability'],
      title: 'Classify status codes',
      prompt:
        "Dashboards group responses by class. Export `statusClass(code)`. Return `'success'` for 200–299, `'redirect'` for 300–399, `'client-error'` for 400–499 and `'server-error'` for 500–599. Anything else, including non-integers, returns `'unknown'`. Use guard clauses (early returns).",
      fn: 'statusClass',
      starter: 'export function statusClass(code) {\n  // your code here\n}\n',
      solution: code`
        export function statusClass(code) {
          if (!Number.isInteger(code)) return 'unknown';
          if (code >= 200 && code <= 299) return 'success';
          if (code >= 300 && code <= 399) return 'redirect';
          if (code >= 400 && code <= 499) return 'client-error';
          if (code >= 500 && code <= 599) return 'server-error';
          return 'unknown';
        }
      `,
      cases: [
        { args: [200], expect: 'success' },
        { args: [304], expect: 'redirect' },
        { args: [404], expect: 'client-error' },
        { args: [503], expect: 'server-error' },
        { args: [600], expect: 'unknown' },
        { args: [99], expect: 'unknown' },
        { args: [404.5], expect: 'unknown' },
      ],
      hints: ['Reject non-integers first.', 'Each range is an inclusive pair of comparisons.'],
      explanation:
        'A ladder of guard clauses reads top to bottom like the spec. Rejecting non-integers first keeps junk such as `404.5` out of every bucket. Splitting 4xx from 5xx matters at scale: a rise in 4xx usually means callers are misusing the API, while a rise in 5xx means the service itself is failing.',
    }),
    fnEx({
      slug: 'count-server-errors',
      skills: [SD, 'observability'],
      title: 'Count 5xx lines in a log',
      prompt:
        "Each log line looks like `'METHOD /path STATUS DURATIONms'`, for example `'GET /users 503 120ms'`. Export `countServerErrors(lines)`, which returns how many lines have a status of 500 or above. Skip blank or malformed lines whose status is not a number.",
      fn: 'countServerErrors',
      starter: 'export function countServerErrors(lines) {\n  // your code here\n}\n',
      solution: code`
        export function countServerErrors(lines) {
          let count = 0;
          for (const line of lines) {
            const status = Number(line.split(' ')[2]);
            if (Number.isNaN(status)) continue;
            if (status >= 500) count += 1;
          }
          return count;
        }
      `,
      cases: [
        { args: [['GET /a 200 5ms', 'GET /b 503 90ms', 'POST /c 500 12ms']], expect: 2 },
        { args: [['GET /a 200 5ms', 'GET /b 404 3ms']], expect: 0 },
        { args: [['', 'garbage', 'GET /x 502 1ms']], expect: 1 },
        { args: [[]], expect: 0 },
      ],
      hints: ['split(\' \') and take index 2.', 'Number(undefined) is NaN, so a malformed line can be skipped with Number.isNaN.'],
      explanation:
        'The loop pulls the third field out of each line, skips anything unparseable with `continue`, and counts the rest. Real log pipelines do exactly this across billions of lines. They also skip malformed lines instead of crashing, because one bad line must not stop the whole report.',
    }),
    fnEx({
      slug: 'error-rate',
      skills: [SD, 'observability'],
      title: 'Error rate percentage',
      prompt:
        'Export `errorRate(errors, total)`, which returns the percentage of failed requests rounded to one decimal place (for example 1 of 3 is `33.3`). When `total` is 0, return `0` instead of `NaN`, because an idle service has no errors. Round with `Math.round(errors / total * 1000) / 10`.',
      fn: 'errorRate',
      starter: 'export function errorRate(errors, total) {\n  // your code here\n}\n',
      solution: code`
        export function errorRate(errors, total) {
          if (total === 0) return 0;
          return Math.round((errors / total) * 1000) / 10;
        }
      `,
      cases: [
        { args: [1, 3], expect: 33.3 },
        { args: [0, 50], expect: 0 },
        { args: [5, 0], expect: 0 },
        { args: [2, 3], expect: 66.7 },
        { args: [1, 1000], expect: 0.1 },
      ],
      hints: ['Guard the zero-total case first, since 0/0 is NaN.', 'Multiply by 1000, round, then divide by 10 to keep one decimal.'],
      explanation:
        'Guarding the division first avoids `NaN`, and a NaN on a dashboard is worse than useless because it breaks alert comparisons. The scale-round-unscale trick, from the floating-point lesson, gives a stable one-decimal percentage. Error rate (failed / total) is the standard health number that alerting rules compare against a threshold.',
    }),
    codeEx({
      slug: 'request-counter',
      skills: [SD, 'closures'],
      title: 'Request counter with a closure',
      prompt:
        "In **Block Scope, Shadowing, Closures** you used a closure to keep a private balance. Here the same pattern keeps a server's request statistics. Export `makeRequestCounter()`. It returns an object with `record(status)`, which counts one request (statuses >= 500 also count as errors), and `summary()`, which returns the string `'total=T errors=E'`. The counts must be private, and every counter must be independent.",
      starter: 'export function makeRequestCounter() {\n  // your code here\n}\n',
      solution: code`
        export function makeRequestCounter() {
          let total = 0;
          let errors = 0;
          return {
            record(status) {
              total += 1;
              if (status >= 500) errors += 1;
            },
            summary() {
              return 'total=' + total + ' errors=' + errors;
            },
          };
        }
      `,
      tests: [
        { name: 'counts requests and errors', code: "assert.equal(typeof mod.makeRequestCounter, 'function', 'export makeRequestCounter'); const c = mod.makeRequestCounter(); c.record(200); c.record(503); c.record(404); assert.equal(c.summary(), 'total=3 errors=1');" },
        { name: 'starts at zero', code: "assert.equal(mod.makeRequestCounter().summary(), 'total=0 errors=0');" },
        { name: 'counters are independent', code: "const a = mod.makeRequestCounter(); const b = mod.makeRequestCounter(); a.record(500); assert.equal(b.summary(), 'total=0 errors=0'); assert.equal(a.summary(), 'total=1 errors=1');" },
        { name: 'state is private', code: 'const c = mod.makeRequestCounter(); c.record(200); assert.strictEqual(c.total, undefined); assert.strictEqual(c.errors, undefined);' },
      ],
      hints: ['Declare two `let` variables inside the factory.', 'Return an object whose two functions both close over those variables.'],
      explanation:
        'Both methods close over the same two variables, so they share state that nothing outside can change. Each call to the factory creates fresh variables, which is why counters are independent. That matches reality: every server process keeps its own in-memory counters, and a metrics system later adds them up across the fleet.',
    }),
    codeEx({
      slug: 'load-config-challenge',
      skills: [SD, 'crud-validation'],
      title: 'Challenge: fail-fast config loader',
      difficulty: 3,
      prompt: code`
        Combine the parsers from this lesson into a startup config loader. Export \`loadConfig(env)\`, where \`env\` is an object of strings (a simulated \`process.env\`). Validate these fields in this order:

        1. \`PORT\` is **required**. It is the trimmed digits 1–65535, as in parsePort. If it is missing or invalid, add the error \`'PORT must be an integer from 1 to 65535'\`.
        2. \`DEBUG\` is optional and defaults to \`false\`. It accepts true/1/yes/on and false/0/no/off, case-insensitive and trimmed. If it is present but unrecognized, add \`'DEBUG must be a boolean word'\`. An empty string counts as missing.
        3. \`TIMEOUT_MS\` is optional and defaults to \`5000\`. It must be a finite number \`>= 0\`, and \`'0'\` is valid. If it is present but invalid, add \`'TIMEOUT_MS must be a number >= 0'\`. Whitespace-only counts as missing.
        4. \`REGION\` is optional and defaults to \`'us'\`. It must be one of \`'us'\`, \`'eu'\` or \`'ap'\`, compared after trimming and lowercasing. Otherwise add \`'REGION must be us, eu, or ap'\`.

        Return \`{ ok: true, config: { port, debug, timeoutMs, region } }\` when there are no errors. Otherwise return \`{ ok: false, errors }\` with **every** error, in the order above, so an operator can fix them all in one deploy.
      `,
      starter: 'export function loadConfig(env) {\n  const errors = [];\n  // your code here\n}\n',
      solution: code`
        export function loadConfig(env) {
          const errors = [];

          let port = null;
          if (env.PORT !== undefined) {
            const text = env.PORT.trim();
            if (/^[0-9]+$/.test(text)) {
              const n = Number(text);
              if (n >= 1 && n <= 65535) port = n;
            }
          }
          if (port === null) errors.push('PORT must be an integer from 1 to 65535');

          let debug = false;
          if (env.DEBUG !== undefined && env.DEBUG.trim() !== '') {
            const t = env.DEBUG.trim().toLowerCase();
            if (t === 'true' || t === '1' || t === 'yes' || t === 'on') debug = true;
            else if (t === 'false' || t === '0' || t === 'no' || t === 'off') debug = false;
            else errors.push('DEBUG must be a boolean word');
          }

          let timeoutMs = 5000;
          if (env.TIMEOUT_MS !== undefined && env.TIMEOUT_MS.trim() !== '') {
            const n = Number(env.TIMEOUT_MS);
            if (Number.isFinite(n) && n >= 0) timeoutMs = n;
            else errors.push('TIMEOUT_MS must be a number >= 0');
          }

          let region = 'us';
          if (env.REGION !== undefined) {
            const r = env.REGION.trim().toLowerCase();
            if (r === 'us' || r === 'eu' || r === 'ap') region = r;
            else errors.push('REGION must be us, eu, or ap');
          }

          if (errors.length > 0) return { ok: false, errors };
          return { ok: true, config: { port, debug, timeoutMs, region } };
        }
      `,
      tests: [
        { name: 'minimal env uses defaults', code: "assert.equal(typeof mod.loadConfig, 'function', 'export loadConfig'); assert.deepStrictEqual(mod.loadConfig({ PORT: '8080' }), { ok: true, config: { port: 8080, debug: false, timeoutMs: 5000, region: 'us' } });" },
        { name: 'all fields set and normalized', code: "assert.deepStrictEqual(mod.loadConfig({ PORT: ' 443 ', DEBUG: 'Yes', TIMEOUT_MS: '0', REGION: ' EU ' }), { ok: true, config: { port: 443, debug: true, timeoutMs: 0, region: 'eu' } });" },
        { name: 'DEBUG=false is false', code: "assert.deepStrictEqual(mod.loadConfig({ PORT: '80', DEBUG: 'false' }).config.debug, false);" },
        { name: 'missing PORT fails', code: "assert.deepStrictEqual(mod.loadConfig({}), { ok: false, errors: ['PORT must be an integer from 1 to 65535'] });" },
        { name: 'every error collected in order', code: "assert.deepStrictEqual(mod.loadConfig({ PORT: '80a', DEBUG: 'maybe', TIMEOUT_MS: '-1', REGION: 'mars' }), { ok: false, errors: ['PORT must be an integer from 1 to 65535', 'DEBUG must be a boolean word', 'TIMEOUT_MS must be a number >= 0', 'REGION must be us, eu, or ap'] });" },
        { name: 'blank optional values fall back', code: "assert.deepStrictEqual(mod.loadConfig({ PORT: '3000', DEBUG: '', TIMEOUT_MS: '   ' }), { ok: true, config: { port: 3000, debug: false, timeoutMs: 5000, region: 'us' } });" },
        { name: 'one bad field among good ones', code: "assert.deepStrictEqual(mod.loadConfig({ PORT: '3000', TIMEOUT_MS: 'soon' }), { ok: false, errors: ['TIMEOUT_MS must be a number >= 0'] });" },
      ],
      hints: [
        'Handle one field at a time: start each variable at its default, then overwrite it or push an error.',
        'Keep going after an error. Collect all of them in one array instead of returning early.',
        'Return the ok:false shape if the errors array is non-empty at the end.',
      ],
      explanation:
        'Each field follows the same three-step shape: start at the default, validate if present, then either accept the value or record an error. Collecting every error instead of stopping at the first means an operator fixes the whole deploy file in one pass. Returning a result object instead of half-working config lets the startup code fail fast. On a fleet, a bad machine never joins the load balancer, and the error message says exactly why.',
    }),
    codeEx({
      slug: 'check-limits',
      reviewOf: 'js-fundamentals/functions/systems-view/load-config-challenge',
      skills: [SD, 'crud-validation'],
      title: 'Validate connection limits',
      prompt: code`
        A database proxy reads two settings. Export \`checkLimits(env)\`, which returns an **array of error strings** (empty when everything is valid). Check them in this order:

        - \`MAX_CONNECTIONS\` is required. Its trimmed text must be digits only, with a value from 1 to 1000. Otherwise add \`'MAX_CONNECTIONS must be 1-1000'\`.
        - \`LOG_LEVEL\` is optional. If present, its trimmed lowercase value must be one of \`debug\`, \`info\`, \`warn\` or \`error\`. Otherwise add \`'LOG_LEVEL is not a known level'\`.

        Report every problem, not just the first.
      `,
      starter: 'export function checkLimits(env) {\n  // your code here\n}\n',
      solution: code`
        export function checkLimits(env) {
          const errors = [];
          const raw = env.MAX_CONNECTIONS;
          const text = raw === undefined ? '' : raw.trim();
          const n = Number(text);
          if (!/^[0-9]+$/.test(text) || n < 1 || n > 1000) errors.push('MAX_CONNECTIONS must be 1-1000');
          if (env.LOG_LEVEL !== undefined) {
            const level = env.LOG_LEVEL.trim().toLowerCase();
            if (level !== 'debug' && level !== 'info' && level !== 'warn' && level !== 'error') {
              errors.push('LOG_LEVEL is not a known level');
            }
          }
          return errors;
        }
      `,
      tests: [
        { name: 'valid settings → no errors', code: "assert.equal(typeof mod.checkLimits, 'function', 'export checkLimits'); assert.deepStrictEqual(mod.checkLimits({ MAX_CONNECTIONS: '200', LOG_LEVEL: ' Warn ' }), []);" },
        { name: 'missing required setting', code: "assert.deepStrictEqual(mod.checkLimits({}), ['MAX_CONNECTIONS must be 1-1000']);" },
        { name: 'out of range and bad level both reported', code: "assert.deepStrictEqual(mod.checkLimits({ MAX_CONNECTIONS: '5000', LOG_LEVEL: 'loud' }), ['MAX_CONNECTIONS must be 1-1000', 'LOG_LEVEL is not a known level']);" },
        { name: 'non-digits rejected', code: "assert.deepStrictEqual(mod.checkLimits({ MAX_CONNECTIONS: '10x' }), ['MAX_CONNECTIONS must be 1-1000']);" },
        { name: 'edges are inclusive', code: "assert.deepStrictEqual(mod.checkLimits({ MAX_CONNECTIONS: '1' }), []); assert.deepStrictEqual(mod.checkLimits({ MAX_CONNECTIONS: '1000' }), []); assert.deepStrictEqual(mod.checkLimits({ MAX_CONNECTIONS: '0' }), ['MAX_CONNECTIONS must be 1-1000']);" },
      ],
      hints: ['Start with an empty errors array and push into it.', 'Treat a missing MAX_CONNECTIONS as empty text so the digit check rejects it.'],
      explanation:
        'This uses the same collect-every-error shape as the config loader, in a different service. A digit-only check plus an inclusive range check guards the required number, and a normalized comparison guards the enumerated level. A connection limit matters at scale: set too high, a fleet of proxies can exhaust the database, and set to 0 the service is useless.',
    }),
    writtenEx({
      slug: 'review-config-loader',
      title: 'Design review: a fleet-wide config loader',
      format: 'pr-review',
      difficulty: 2,
      skills: [SD, 'reliability'],
      prompt: code`
        A teammate opens a pull request for the config loader that 40 API servers will run at startup:

        \`\`\`js
        const port = Number(process.env.PORT) || 3000;
        const debug = Boolean(process.env.DEBUG);
        const timeoutMs = parseInt(process.env.TIMEOUT_MS) || 5000;
        const rollout = Math.random() * 100 < Number(process.env.NEW_CHECKOUT_PCT);
        startServer({ port, debug, timeoutMs, rollout });
        \`\`\`

        The deploy files currently contain \`DEBUG=false\`, \`TIMEOUT_MS=0\` (the team wants no timeout on an internal batch box) and \`NEW_CHECKOUT_PCT=10\`. One machine has the typo \`PORT=80a\`.

        Write a review. For each line, say what actually happens with these real values, explain why it matters on a 40-machine fleet, and propose a corrected approach.
      `,
      starter: 'Findings (per line):\n\nWhy it matters at fleet scale:\n\nCorrected approach:\n',
      solution: code`
        Findings:
        - PORT: Number('80a') is NaN and NaN || 3000 gives 3000, so the typo machine silently listens on 3000. If the load balancer expects 80a's intended port, that machine gets no traffic or the wrong traffic, and nobody is told. Also Number('') would be 0, which || also hides.
        - DEBUG: Boolean('false') is true because 'false' is a non-empty string. Debug logging turns on across all 40 machines, raising log volume and possibly leaking details.
        - TIMEOUT_MS: parseInt('0') is 0 and 0 || 5000 gives 5000, so the deliberate "no timeout" is ignored. parseInt also accepts '50abc' as 50.
        - Rollout: Math.random runs once per process, so each machine is either fully in or fully out. Users then see the new checkout flicker depending on which machine serves them. It is not 10% of users, it is roughly 10% of machines. Per-request randomness would be just as bad.

        Why it matters: at fleet scale, silent defaults make one machine behave differently from the rest. Inconsistent behavior across machines behind a load balancer shows up to users as flicker and to engineers as unreproducible bugs.

        Corrected approach: parse each variable with explicit validators (digit-check plus range for PORT, word lists for DEBUG, an undefined check instead of || so TIMEOUT_MS=0 survives). Collect every error and refuse to start with a clear message naming the bad variable (fail fast). Decide the rollout per user with a deterministic bucket, a pure hash of the user id compared to the percentage, so every machine agrees.
      `,
      rubric: [
        { id: 'port-silent-default', label: 'Explains that PORT=80a becomes NaN and then 3000 via ||, hiding the typo, and recommends rejecting it at startup.' },
        { id: 'debug-truthy-string', label: "Identifies that Boolean('false') is true because non-empty strings are truthy, and proposes comparing the text explicitly." },
        { id: 'timeout-zero-lost', label: 'Shows that TIMEOUT_MS=0 is replaced by 5000 because || treats 0 as missing, and fixes it with an explicit undefined check (or ??).' },
        { id: 'rollout-not-deterministic', label: 'Explains that Math.random makes the rollout differ per machine/request, and replaces it with a deterministic bucket from the user id.' },
        { id: 'fleet-consistency', label: 'Connects the issues to scale: silent defaults and randomness make machines behind a load balancer behave inconsistently, so it recommends fail-fast validation with clear errors.' },
      ],
      hints: ['Evaluate each line with the actual deploy values, not the intended ones.', 'Ask: if one machine gets this wrong, would anyone notice?'],
      explanation:
        'Each bug is a fundamentals fact from this course: truthy strings, || versus ??, the leniency of parseInt, and the non-determinism of randomness. At fleet scale they share one effect: machines silently disagree with each other. The cure is explicit validation, collected errors, fail-fast startup and deterministic decisions.',
    }),
  ]
);
