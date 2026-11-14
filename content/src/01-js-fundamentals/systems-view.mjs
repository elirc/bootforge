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

On one laptop a random coin flip for a feature flag looks fine. Behind a load balancer, a user's next request may land on a different machine, and the feature would flicker on and off. The deterministic bucket solves this. A pure function of the user id gives every machine the same answer without them talking to each other. That idea returns later in system design under the name *consistent hashing*.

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
      slug: 'quiz-fail-fast',
      skills: [SD, 'reliability'],
      prompt: 'One of 40 machines starts with `PORT=80a` because of a typo. Which behavior is best for the fleet?',
      options: [
        'Silently fall back to port 3000 so that this machine stays up and keeps serving traffic',
        'Refuse to start, with a clear error that names `PORT`',
        'Start anyway on port 80 and let the load balancer health check sort it out later',
        'Use `parseInt`, which turns it into 80',
      ],
      answer: 1,
      explanation:
        'Failing fast at startup turns a hidden misconfiguration into an obvious, attributable error. A load balancer simply never routes traffic to a machine that did not come up. A silent default makes one machine behave differently from the others, and that is among the hardest bugs to track down at scale. `parseInt` "fixes" the typo into a different wrong value.',
      hints: ['Which option makes the mistake visible to a human right away?'],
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
        { args: ['1'], expect: 1 },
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
        { args: [299], expect: 'success' },
        { args: [300], expect: 'redirect' },
        { args: [304], expect: 'redirect' },
        { args: [399], expect: 'redirect' },
        { args: [404], expect: 'client-error' },
        { args: [499], expect: 'client-error' },
        { args: [500], expect: 'server-error' },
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
