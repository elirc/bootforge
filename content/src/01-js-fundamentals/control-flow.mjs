import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code, traceStateEx } from '../_lib.mjs';
import { explainBack } from './_explain.mjs';
import { pureFnEx } from '../_crud.mjs';

// ---------- Lesson: comparisons & truthiness ----------

const comparisonsLesson = lesson(
  'comparisons-and-truthiness',
  'Comparisons, Truthiness, ??, ||, &&',
  `
## Strict equality and the truthy/falsy world

Always compare with \`===\` / \`!==\`. Loose \`==\` coerces types with rules nobody remembers (\`'' == 0\` is true!). The one idiomatic exception: \`v == null\` matches exactly \`null\` and \`undefined\`.

JavaScript treats every value as **truthy** or **falsy** when a condition needs a boolean. The complete falsy list is short — memorize it:

\`\`\`js
false, 0, -0, 0n, '', null, undefined, NaN   // falsy
\`\`\`

Everything else is truthy — including \`'0'\`, \`'false'\`, \`[]\`, and \`{}\`.

### Worked example: || vs ??

\`\`\`js
const input = 0;
const a = input || 10;   // 10  — || replaces ANY falsy value
const b = input ?? 10;   // 0   — ?? replaces only null/undefined
\`\`\`

Line by line: \`input\` is \`0\`, which is falsy. \`||\` sees a falsy left side and jumps to the fallback, destroying a perfectly valid zero. \`??\` (nullish coalescing) only falls back when the left side is \`null\` or \`undefined\`, so the real \`0\` survives. For "use a default when the value is missing", \`??\` is almost always what you mean.

\`&&\` short-circuits the other way: \`a && b\` evaluates to \`a\` if \`a\` is falsy, else \`b\`. That makes \`user && user.name\` a classic guard (today you'd write \`user?.name\`).

### Common mistakes

- Using \`||\` for defaults when \`0\` or \`''\` are legitimate values — use \`??\`.
- Thinking \`[]\` or \`'0'\` are falsy. Only the eight values above are falsy.
- \`NaN === NaN\` is false — use \`Number.isNaN\`.
`,
  [
    quiz({
      slug: 'quiz-falsy-list',
      skills: ['crud-validation'],
      prompt: 'Which of these values is **falsy**?',
      options: ["`'0'` (a string)", '`[]` (empty array)', '`NaN`', '`{}` (empty object)'],
      answer: 2,
      explanation:
        "The falsy values are exactly: `false`, `0`, `-0`, `0n`, `''`, `null`, `undefined`, `NaN`. Empty arrays, empty objects, and the non-empty string `'0'` are all truthy — a classic source of bugs when checking form input.",
    }),
    quiz({
      slug: 'quiz-loose-vs-strict',
      skills: ['crud-validation'],
      prompt: "What is `'' == 0`, and what is `'' === 0`?",
      options: [
        '`true` and `true`',
        '`true` and `false`',
        '`false` and `false`',
        '`false` and `true`',
      ],
      answer: 1,
      explanation:
        "Loose `==` coerces: the empty string converts to the number 0, so `'' == 0` is true. Strict `===` never coerces — different types means false immediately. This is exactly why you default to `===`.",
    }),
    outputEx({
      slug: 'output-or-vs-nullish',
      skills: ['crud-validation'],
      code: code`
        const count = 0;
        const name = '';
        console.log(count || 5);
        console.log(count ?? 5);
        console.log(name || 'anonymous');
        console.log(name ?? 'anonymous');
      `,
      difficulty: 2,
      hints: ['|| falls back on ANY falsy value; ?? only on null/undefined.'],
      explanation:
        '`0` and `""` are falsy but not nullish. `||` replaces both (printing 5 and anonymous), while `??` keeps both real values (printing 0 and the empty string, which shows as a blank line).',
    }),
    ...variants(
      [
        { slug: 'is-adult', fn: 'isAdult', desc: 'returns `true` when `age` is 18 or more', cases: [{ args: [18], expect: true }, { args: [17], expect: false }, { args: [65], expect: true }], sol: 'export function isAdult(age) {\n  return age >= 18;\n}', hint: 'Return the comparison `age >= 18` directly.', why: 'A comparison already evaluates to a boolean, so you return it directly — `if (x) return true; else return false;` is always redundant.' },
        { slug: 'both-provided', skills: ['crud-validation'], fn: 'bothProvided', desc: 'returns `true` only when both `a` and `b` are neither `null` nor `undefined` (0 and "" count as provided)', cases: [{ args: [1, 2], expect: true }, { args: [0, ''], expect: true }, { args: [null, 2], expect: false }, { args: [1, null], expect: false }], sol: 'export function bothProvided(a, b) {\n  return a != null && b != null;\n}', hint: 'The idiomatic nullish check is `x != null` — it matches exactly null and undefined.', why: '`x != null` is the one accepted use of loose inequality: it is true for every value except `null` and `undefined`, so `0` and `""` pass. Joining two checks with `&&` requires both to hold.' },
        { slug: 'is-falsy', skills: ['crud-validation'], fn: 'isFalsy', desc: 'returns `true` when `v` is falsy, `false` when truthy', cases: [{ args: [0], expect: true }, { args: [''], expect: true }, { args: ['0'], expect: false }, { args: [[]], expect: false }], sol: 'export function isFalsy(v) {\n  return !v;\n}', hint: 'The `!` operator converts to boolean and flips it.', why: '`!v` coerces `v` to a boolean and negates it, so falsy values become `true`. (`!!v` is the companion idiom for "convert to boolean without flipping".)' },
        { slug: 'within-range', skills: ['crud-validation'], fn: 'withinRange', desc: 'returns `true` when `n` is in the inclusive range `[min, max]` (args: n, min, max)', cases: [{ args: [5, 1, 10], expect: true }, { args: [1, 1, 10], expect: true }, { args: [10, 1, 10], expect: true }, { args: [11, 1, 10], expect: false }, { args: [0, 1, 10], expect: false }], sol: 'export function withinRange(n, min, max) {\n  return n >= min && n <= max;\n}', hint: 'Two comparisons joined with && — JavaScript has no `min <= n <= max` syntax.', why: 'Chained math notation like `1 <= n <= 10` parses as `(1 <= n) <= 10` — a boolean compared to 10, which is nonsense that silently "works". Two explicit comparisons joined with `&&` is the correct form.' },
        { slug: 'same-value', fn: 'sameValue', desc: 'returns `true` when `a` and `b` are strictly equal, treating `NaN` as equal to `NaN` (use `Number.isNaN` for that case)', cases: [{ args: [1, 1], expect: true }, { args: [1, '1'], expect: false }, { args: [null, null], expect: true }, { args: [1, 2], expect: false }], sol: 'export function sameValue(a, b) {\n  if (Number.isNaN(a) && Number.isNaN(b)) return true;\n  return a === b;\n}', hint: 'Handle the NaN pair first, then fall back to ===.', why: '`NaN === NaN` is false — the one value not equal to itself — so it needs a special case before the general `===`. (This is exactly what the built-in `Object.is` does differently from `===`.)' },
        { slug: 'to-boolean', skills: ['crud-validation'], fn: 'toBoolean', desc: 'converts any value to `true`/`false` according to its truthiness (use double negation)', cases: [{ args: ['hello'], expect: true }, { args: [0], expect: false }, { args: [[]], expect: true }, { args: [null], expect: false }], sol: 'export function toBoolean(v) {\n  return !!v;\n}', hint: 'Negate twice: the first ! coerces and flips, the second flips back.', why: '`!v` produces a real boolean (the negation of truthiness); the second `!` flips it back, leaving truthiness itself as a boolean. `Boolean(v)` is the explicit spelling of the same thing.' },
        { slug: 'either-provided', skills: ['crud-validation'], fn: 'eitherProvided', desc: 'returns `true` when at least one of `a`, `b` is neither `null` nor `undefined`', cases: [{ args: [null, 2], expect: true }, { args: [null, undefined], expect: false }, { args: [0, null], expect: true }, { args: [1, 2], expect: true }], sol: 'export function eitherProvided(a, b) {\n  return a != null || b != null;\n}', hint: 'Same nullish checks as bothProvided, joined with || instead of &&.', why: '`||` needs only one side to hold. Like `&&`, it short-circuits: if `a != null` is already true, the right side is never evaluated. De Morgan fans can also write `!(a == null && b == null)`.' },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'display-name',
      skills: ['crud-validation'],
      reviewOf: 'js-fundamentals/control-flow/comparisons-and-truthiness/truthiness-challenge',
      title: 'Default display name',
      prompt:
        "Export `displayName(name)` that returns `name` unless it is `null`, `undefined`, or an empty string — in those three cases return `'Guest'`. Note: `'0'` and `' '` (a space) are valid names.",
      fn: 'displayName',
      cases: [
        { args: ['Ada'], expect: 'Ada' },
        { args: [''], expect: 'Guest' },
        { args: [null], expect: 'Guest' },
        { args: ['0'], expect: '0' },
        { args: [' '], expect: ' ' },
      ],
      difficulty: 2,
      starter: 'export function displayName(name) {\n  // your code here\n}\n',
      solution: "export function displayName(name) {\n  return name || 'Guest';\n}",
      hints: [
        'Which operator falls back on empty string as well as null/undefined?',
        "Here `||` is actually correct, because '' should also become 'Guest'.",
      ],
      explanation:
        "This is the mirror image of the ?? lesson: because the spec says empty string should ALSO fall back, `||` is the right tool — it replaces every falsy value. `' '` (a space) and `'0'` are truthy, so they pass through. Choose `||` vs `??` based on whether falsy-but-real values are valid.",
    }),
    fnEx({
      slug: 'settings-default',
      skills: ['crud-validation'],
      title: 'Nullish default',
      prompt:
        'Export `pageSize(config)` that returns `config.limit` unless it is `null` or `undefined`, in which case return `20`. A limit of `0` is valid and must be returned as-is.',
      fn: 'pageSize',
      cases: [
        { args: [{ limit: 50 }], expect: 50 },
        { args: [{ limit: 0 }], expect: 0 },
        { args: [{}], expect: 20 },
        { args: [{ limit: null }], expect: 20 },
      ],
      difficulty: 2,
      starter: 'export function pageSize(config) {\n  // your code here\n}\n',
      solution: 'export function pageSize(config) {\n  return config.limit ?? 20;\n}',
      hints: ['`0` must survive — which operator ignores falsy and only reacts to nullish?'],
      explanation:
        'Because `0` is a legitimate limit, `||` would be a bug here (`0 || 20` → 20). `??` only falls back on `null`/`undefined`: a missing property reads as `undefined`, so `{}` gets the default while `{ limit: 0 }` keeps its zero.',
    }),
    fnEx({
      slug: 'short-circuit-guard',
      skills: ['crud-validation', 'type-narrowing'],
      title: 'Guard with &&',
      prompt:
        "Export `firstChar(s)` that returns the first character of `s` when `s` is a non-empty string, and `''` (empty string) when `s` is `null`, `undefined`, or empty.",
      fn: 'firstChar',
      cases: [
        { args: ['hello'], expect: 'h' },
        { args: [''], expect: '' },
        { args: [null], expect: '' },
      ],
      difficulty: 2,
      starter: 'export function firstChar(s) {\n  // your code here\n}\n',
      solution: "export function firstChar(s) {\n  return (s && s[0]) || '';\n}",
      hints: [
        '`s && s[0]` only indexes when s is truthy.',
        "Then `|| ''` normalizes any falsy result to the empty string.",
      ],
      explanation:
        "`s && s[0]` short-circuits: if `s` is falsy (null, undefined, ''), the index never runs and the expression evaluates to `s` itself. The trailing `|| ''` converts whatever falsy value escaped into a clean empty string. An explicit `if` works too — the point is that `&&` never evaluates its right side when the left is falsy.",
    }),
    codeEx({
      slug: 'truthiness-challenge',
      skills: ['crud-validation', 'type-narrowing'],
      title: 'Challenge: form field normalizer',
      prompt: code`
        Export \`normalizeField(value, fallback)\`:
        - If \`value\` is \`null\` or \`undefined\` → return \`fallback\`.
        - If \`value\` is a string → return it trimmed; if the trimmed result is empty, return \`fallback\`.
        - Otherwise (numbers, booleans, etc.) → return \`value\` unchanged — including \`0\` and \`false\`.
      `,
      difficulty: 3,
      starter: 'export function normalizeField(value, fallback) {\n  // your code here\n}\n',
      solution: code`
        export function normalizeField(value, fallback) {
          if (value == null) return fallback;
          if (typeof value === 'string') {
            const trimmed = value.trim();
            return trimmed || fallback;
          }
          return value;
        }
      `,
      tests: [
        { name: 'null → fallback', code: "assert.equal(typeof mod.normalizeField, 'function', 'export normalizeField'); assert.equal(mod.normalizeField(null, 'N/A'), 'N/A');" },
        { name: 'undefined → fallback', code: "assert.equal(mod.normalizeField(undefined, 'N/A'), 'N/A');" },
        { name: 'string is trimmed', code: "assert.equal(mod.normalizeField('  hi  ', 'N/A'), 'hi');" },
        { name: 'whitespace-only string → fallback', code: "assert.equal(mod.normalizeField('   ', 'N/A'), 'N/A');" },
        { name: '0 survives', code: "assert.equal(mod.normalizeField(0, 'N/A'), 0);" },
        { name: 'false survives', code: "assert.equal(mod.normalizeField(false, 'N/A'), false);" },
      ],
      hints: [
        'Three cases in order: nullish, string, everything else.',
        '`value == null` catches both null and undefined in one check.',
        "After trimming, `trimmed || fallback` is safe because an empty trimmed string SHOULD fall back.",
      ],
      explanation:
        'This combines every tool from the lesson: the `== null` nullish check first, a `typeof` branch for strings, and a deliberate `||` where empty-string-falls-back is the spec. The crucial subtlety is that `0` and `false` must NOT be replaced — which is why the function cannot simply be `value || fallback`.',
    }),
    explainBack({
      slug: 'explain-or-vs-nullish',
      title: 'Explain it back: || or ??',
      prompt: 'A form field `quantity` may be `0`, and a missing field is `undefined`. Explain whether `quantity || 1` or `quantity ?? 1` gives the right default, and why.',
      rubric: [
        ['or-replaces-falsy', 'Says `||` falls back on every falsy value, so a real `0` (or an empty string) is replaced.'],
        ['nullish-only', 'Says `??` falls back only on `null` and `undefined`, so `0` survives and `??` is right here.'],
      ],
      model:
        "?? is right here. || falls back for any falsy value, so a legitimate quantity of 0 would silently become 1. ?? only falls back when the value is null or undefined, so a missing field gets the default while a real 0 is kept. I pick || only when empty values should also be replaced.",
      explanation:
        'The question to ask every time you write a default: are `0`, the empty string and `false` real values here? If yes, `??`; if they should also fall back, `||`.',
    }),
  ]
);

// ---------- Lesson: conditionals ----------

const conditionalsLesson = lesson(
  'conditionals',
  'if/else and Guard Clauses',
  `
## Branching

\`if\` runs a block when its condition is truthy; \`else if\` chains alternatives; \`else\` catches the rest. **Order matters**: the first true branch wins and the rest are skipped.

\`\`\`js
function letterGrade(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  return 'F';
}
\`\`\`

Walking through \`letterGrade(85)\`: the first check (85 ≥ 90) fails, the second (85 ≥ 80) passes and returns \`'B'\` immediately — the remaining checks never run. Because each branch \`return\`s, no \`else\` keywords are needed; this flat shape is easier to read than nested else-blocks. Note the thresholds go **highest first** — reverse the order and every passing score would match \`>= 70\` and everything looks like a C.

### Guard clauses

Instead of wrapping the happy path in nested ifs, reject bad input early and return:

\`\`\`js
function ship(order) {
  if (!order) return 'no order';
  if (order.items.length === 0) return 'empty order';
  if (!order.address) return 'missing address';
  return 'shipped: ' + order.items.length + ' items';  // happy path, un-indented
}
\`\`\`

Each guard handles one failure and exits. The main logic sits at the bottom at zero extra indentation — this is the standard shape for validation in every API handler you will ever write.

### Common mistakes

- Using \`if (x = 5)\` (assignment!) instead of \`if (x === 5)\`.
- Ordering range checks lowest-first so an early branch shadows the later ones.
- Deep \`else { if { else { ... } } }\` nesting where guard clauses would flatten it.
`,
  [
    quiz({
      slug: 'quiz-branch-order',
      prompt:
        "What does this return for `score = 95`?\n```js\nif (score >= 70) return 'C';\nif (score >= 80) return 'B';\nif (score >= 90) return 'A';\n```",
      options: ["`'A'`", "`'C'`", "`'A'`, then `'B'`, then `'C'`", '`undefined`'],
      answer: 1,
      explanation:
        "The first true branch wins: 95 ≥ 70, so it returns 'C' and never reaches the other checks. Overlapping range checks must be ordered most-specific (highest threshold) first.",
    }),
    outputEx({
      slug: 'output-if-chain',
      code: code`
        const temp = 15;
        if (temp > 25) {
          console.log('hot');
        } else if (temp > 10) {
          console.log('mild');
        } else {
          console.log('cold');
        }
        console.log('done');
      `,
      explanation:
        "15 is not > 25, so the first branch is skipped; 15 > 10, so 'mild' prints and the else is skipped. Code after the whole if/else chain always runs, so 'done' prints too.",
    }),
    ...variants(
      [
        { slug: 'sign-of', fn: 'signOf', desc: "returns `'positive'`, `'negative'`, or `'zero'` for a number", cases: [{ args: [5], expect: 'positive' }, { args: [1], expect: 'positive' }, { args: [-2], expect: 'negative' }, { args: [0], expect: 'zero' }], sol: "export function signOf(n) {\n  if (n > 0) return 'positive';\n  if (n < 0) return 'negative';\n  return 'zero';\n}", hint: 'Three mutually exclusive cases: two ifs and a final return.', why: 'Because each branch returns, no `else` is needed — if execution reaches the last line, both earlier conditions must have been false, so the value is zero. This flat early-return chain is the house style for classification.' },
        { slug: 'letter-grade', fn: 'letterGrade', desc: "returns `'A'` for 90+, `'B'` for 80–89, `'C'` for 70–79, `'F'` below 70", cases: [{ args: [95], expect: 'A' }, { args: [90], expect: 'A' }, { args: [80], expect: 'B' }, { args: [79], expect: 'C' }, { args: [70], expect: 'C' }, { args: [42], expect: 'F' }], sol: "export function letterGrade(score) {\n  if (score >= 90) return 'A';\n  if (score >= 80) return 'B';\n  if (score >= 70) return 'C';\n  return 'F';\n}", hint: 'Check the highest threshold first and return immediately.', why: 'Ordering thresholds highest-first means each later check only sees scores that already failed the earlier ones, so `score >= 80` really means "between 80 and 89" without writing the upper bound.' },
        { slug: 'shipping-cost', fn: 'shippingCost', desc: 'returns shipping in cents: free (0) for subtotals of 5000+ cents, 499 for 2000–4999, else 999', cases: [{ args: [5000], expect: 0 }, { args: [2000], expect: 499 }, { args: [1999], expect: 999 }, { args: [10000], expect: 0 }], sol: 'export function shippingCost(subtotalCents) {\n  if (subtotalCents >= 5000) return 0;\n  if (subtotalCents >= 2000) return 499;\n  return 999;\n}', hint: 'Same highest-first tier pattern as letter grades, with cents.', why: 'Tiered pricing is the letter-grade pattern wearing a business suit: thresholds descend, first match returns. Keeping money in integer cents (from the numbers lesson) avoids float drift in the comparisons.' },
        { slug: 'max-of-three', fn: 'maxOfThree', desc: 'returns the largest of three numbers WITHOUT using Math.max', cases: [{ args: [1, 2, 3], expect: 3 }, { args: [9, 2, 3], expect: 9 }, { args: [1, 7, 3], expect: 7 }, { args: [4, 4, 4], expect: 4 }], sol: 'export function maxOfThree(a, b, c) {\n  let max = a;\n  if (b > max) max = b;\n  if (c > max) max = c;\n  return max;\n}', hint: 'Start with the first value as the champion; challenge it with each other value.', why: 'The running-champion pattern: assume the first value is the max, then let each contender overwrite it if bigger. It scales to any number of values (it is how you max over an array with a loop) where nested comparisons would explode.' },
        { slug: 'is-leap-year', fn: 'isLeapYear', desc: 'returns `true` for leap years: divisible by 4, except centuries (divisible by 100) unless also divisible by 400', cases: [{ args: [2024], expect: true }, { args: [1900], expect: false }, { args: [2000], expect: true }, { args: [2023], expect: false }], sol: 'export function isLeapYear(year) {\n  if (year % 400 === 0) return true;\n  if (year % 100 === 0) return false;\n  return year % 4 === 0;\n}', hint: 'Check the most specific rule (400) first, then 100, then 4.', why: 'The three rules overlap (2000 is divisible by all three), so order resolves the conflict: most specific exception first. `% n === 0` is the standard divisibility test.' },
        { slug: 'abs-value', fn: 'absValue', desc: 'returns the absolute value of a number WITHOUT using Math.abs', cases: [{ args: [-7], expect: 7 }, { args: [3], expect: 3 }, { args: [0], expect: 0 }], sol: 'export function absValue(n) {\n  if (n < 0) return -n;\n  return n;\n}', hint: 'Negative numbers get flipped with unary minus; everything else passes through.', why: 'One guard clause handles the only case that needs work: negating a negative (`-n`) makes it positive. Zero and positives fall through untouched — no else required.' },
        { slug: 'ticket-price', fn: 'ticketPrice', desc: 'returns the ticket price in cents by age: under 5 → 0, 5–17 → 800, 18–64 → 1500, 65+ → 1000', cases: [{ args: [3], expect: 0 }, { args: [5], expect: 800 }, { args: [17], expect: 800 }, { args: [18], expect: 1500 }, { args: [64], expect: 1500 }, { args: [65], expect: 1000 }], sol: 'export function ticketPrice(age) {\n  if (age < 5) return 0;\n  if (age < 18) return 800;\n  if (age < 65) return 1500;\n  return 1000;\n}', hint: 'Ascending upper bounds this time: each check rules out everything below it.', why: 'The mirror of highest-first: ascending upper bounds work because each check only sees ages that failed the earlier (lower) ones, so `age < 18` effectively means "5 to 17". Either direction is fine — just be consistent and let the order carry the lower bound implicitly.' },
        { slug: 'min-of-three', fn: 'minOfThree', desc: 'returns the smallest of three numbers WITHOUT using Math.min', cases: [{ args: [3, 1, 2], expect: 1 }, { args: [5, 5, 5], expect: 5 }, { args: [9, 8, -1], expect: -1 }], sol: 'export function minOfThree(a, b, c) {\n  let min = a;\n  if (b < min) min = b;\n  if (c < min) min = c;\n  return min;\n}', hint: 'Running champion again — but challengers win by being SMALLER.', why: 'Identical structure to maxOfThree with the comparison flipped. Recognizing that min/max/longest/newest are all the same running-champion pattern with a different comparison is a real level-up moment.' },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'guard-clause-discount',
      skills: ['crud-validation'],
      reviewOf: 'js-fundamentals/control-flow/conditionals/validate-user-challenge',
      title: 'Guard clauses: discount eligibility',
      prompt: code`
        Export \`discountPercent(user)\` using guard clauses:
        - if \`user\` is \`null\`/\`undefined\` → return \`0\`
        - if \`user.banned\` is truthy → return \`0\`
        - if \`user.years >= 5\` → return \`20\`
        - if \`user.years >= 1\` → return \`10\`
        - otherwise → return \`5\`
      `,
      fn: 'discountPercent',
      cases: [
        { args: [null], expect: 0 },
        { args: [{ banned: true, years: 10 }], expect: 0 },
        { args: [{ banned: false, years: 5 }], expect: 20 },
        { args: [{ banned: false, years: 2 }], expect: 10 },
        { args: [{ banned: false, years: 1 }], expect: 10 },
        { args: [{ banned: false, years: 4 }], expect: 10 },
        { args: [{ banned: false, years: 0 }], expect: 5 },
      ],
      difficulty: 2,
      starter: 'export function discountPercent(user) {\n  // your code here\n}\n',
      solution: code`
        export function discountPercent(user) {
          if (user == null) return 0;
          if (user.banned) return 0;
          if (user.years >= 5) return 20;
          if (user.years >= 1) return 10;
          return 5;
        }
      `,
      hints: [
        'One guard per rule, in the order given, each returning immediately.',
        'The null guard MUST come first or `user.banned` throws on null.',
      ],
      explanation:
        'Guards must run in dependency order: checking `user.banned` before confirming `user` exists would throw a TypeError on null. After the rejections, the tiers run highest-first like any range chain. Five rules, five lines, zero nesting.',
    }),
    fnEx({
      slug: 'fizz-classify',
      title: 'Classify by divisibility',
      prompt:
        "Export `classify(n)`: return `'both'` if `n` is divisible by 3 and 5, `'three'` if only by 3, `'five'` if only by 5, else `'neither'`.",
      fn: 'classify',
      cases: [
        { args: [15], expect: 'both' },
        { args: [9], expect: 'three' },
        { args: [10], expect: 'five' },
        { args: [7], expect: 'neither' },
      ],
      difficulty: 2,
      starter: 'export function classify(n) {\n  // your code here\n}\n',
      solution: code`
        export function classify(n) {
          if (n % 3 === 0 && n % 5 === 0) return 'both';
          if (n % 3 === 0) return 'three';
          if (n % 5 === 0) return 'five';
          return 'neither';
        }
      `,
      hints: [
        'Why must the "both" check come first?',
        '15 is divisible by 3, so a bare `% 3` check first would steal it.',
      ],
      explanation:
        "The combined condition must be tested before either single condition, because 15 satisfies all three checks and only the first true branch runs. This check-the-intersection-first ordering is the heart of FizzBuzz and of every overlapping-rules problem.",
    }),
    codeEx({
      slug: 'validate-user-challenge',
      skills: ['crud-validation'],
      title: 'Challenge: registration validator',
      prompt: code`
        Export \`validateRegistration(form)\` where \`form\` is \`{ username, password, age }\`.
        Return the FIRST applicable error string, or \`null\` if valid:
        - \`'username required'\` — username missing (nullish) or empty/whitespace-only
        - \`'username too short'\` — fewer than 3 characters after trimming
        - \`'password too short'\` — password is nullish or shorter than 8 characters
        - \`'must be 13 or older'\` — age is below 13
        Use guard clauses; the happy path returns \`null\`.
      `,
      difficulty: 3,
      starter: 'export function validateRegistration(form) {\n  // your code here\n}\n',
      solution: code`
        export function validateRegistration(form) {
          const username = (form.username ?? '').trim();
          if (username === '') return 'username required';
          if (username.length < 3) return 'username too short';
          if (form.password == null || form.password.length < 8) return 'password too short';
          if (form.age < 13) return 'must be 13 or older';
          return null;
        }
      `,
      tests: [
        { name: 'valid form → null', code: "assert.equal(typeof mod.validateRegistration, 'function', 'export validateRegistration'); assert.equal(mod.validateRegistration({ username: 'ada', password: 'longenough', age: 30 }), null);" },
        { name: 'missing username', code: "assert.equal(mod.validateRegistration({ password: 'longenough', age: 30 }), 'username required');" },
        { name: 'whitespace username', code: "assert.equal(mod.validateRegistration({ username: '   ', password: 'longenough', age: 30 }), 'username required');" },
        { name: 'short username', code: "assert.equal(mod.validateRegistration({ username: 'ab', password: 'longenough', age: 30 }), 'username too short');" },
        { name: 'short password', code: "assert.equal(mod.validateRegistration({ username: 'ada', password: 'short', age: 30 }), 'password too short');" },
        { name: 'missing password', code: "assert.equal(mod.validateRegistration({ username: 'ada', age: 30 }), 'password too short');" },
        { name: 'too young', code: "assert.equal(mod.validateRegistration({ username: 'ada', password: 'longenough', age: 12 }), 'must be 13 or older');" },
        { name: 'first error wins', code: "assert.equal(mod.validateRegistration({ username: '', password: 'x', age: 5 }), 'username required');" },
        { name: 'short username is reported before a short password', code: "assert.equal(mod.validateRegistration({ username: 'ab', password: 'x', age: 30 }), 'username too short');" },
        { name: 'short password is reported before age', code: "assert.equal(mod.validateRegistration({ username: 'ada', password: 'x', age: 5 }), 'password too short');" },
        { name: 'exactly 13 is old enough', code: "assert.equal(mod.validateRegistration({ username: 'ada', password: 'longenough', age: 13 }), null);" },
      ],
      hints: [
        'Normalize the username once at the top: `(form.username ?? "").trim()`.',
        'Each rule is one guard clause returning its error string.',
        'Password may be missing entirely — check nullish before reading .length.',
      ],
      explanation:
        'Real-world validation in miniature: normalize first (`?? ""` turns nullish into a trimmable string), then one guard per rule in spec order so "first error wins" falls out naturally. Checking `form.password == null` before `.length` prevents a TypeError — reading properties of undefined is the most common crash in form handlers.',
    }),
    explainBack({
      slug: 'explain-guard-order',
      title: 'Explain it back: guard clauses and order',
      prompt: 'Explain what a guard clause is, and why `if (user == null) return 0;` has to come before `if (user.banned) return 0;`.',
      rubric: [
        ['early-return', 'Says a guard clause rejects one bad case early with a return, keeping the happy path un-nested.'],
        ['dependency-order', 'Says reading `user.banned` on a null user throws, so the null check must run first.'],
      ],
      model:
        'A guard clause handles one failure case at the top of a function and returns straight away, so the main logic is not buried in nested ifs. Order matters because each guard may depend on the earlier ones: reading user.banned when user is null throws a TypeError, so the null check has to run first.',
      explanation:
        'The same ordering rule decides range checks (highest threshold first) and validation messages (first error wins). Guards run top to bottom, and the first one that matches decides.',
    }),
  ]
);

// ---------- Lesson: loops ----------

const loopsLesson = lesson(
  'loops',
  'for, while, for...of, break/continue',
  `
## Repeating work

Three loops cover nearly everything:

\`\`\`js
for (let i = 0; i < 5; i++) { ... }   // counted: you need the index
for (const item of items) { ... }     // iterate values: arrays, strings
while (condition) { ... }             // unknown iteration count
\`\`\`

### Worked example: summing with for...of

\`\`\`js
function sum(nums) {
  let total = 0;            // accumulator starts at the identity (0 for +)
  for (const n of nums) {   // visit each value; no index bookkeeping
    total += n;             // fold each value into the accumulator
  }
  return total;             // after the loop, the fold is complete
}
\`\`\`

Line by line: the accumulator is declared with \`let\` **outside** the loop (inside, it would reset every pass). \`for...of\` hands you each element directly — no \`i\`, no off-by-one. Each iteration folds one value in, and the final value is returned after the loop ends.

### break and continue

- \`break\` exits the loop entirely — "found it, stop searching".
- \`continue\` skips to the next iteration — "not interested in this one".

\`\`\`js
for (const u of users) {
  if (!u.active) continue;   // skip inactive users
  if (u.id === target) { found = u; break; }  // stop at first match
}
\`\`\`

### Common mistakes

- \`i <= arr.length\` in a counted loop — one step too far, reads \`undefined\`.
- Declaring the accumulator inside the loop body, resetting it each pass.
- A \`while\` whose condition never changes — infinite loop.
`,
  [
    quiz({
      slug: 'quiz-break-continue',
      prompt:
        'Inside a loop over orders, you want to **skip** cancelled orders but **stop entirely** at the first refunded one. Which pair?',
      options: [
        '`break` for cancelled, `continue` for refunded',
        '`continue` for cancelled orders, `break` at the first refunded one',
        '`continue` for both',
        '`break` for both',
      ],
      answer: 1,
      explanation:
        '`continue` abandons only the current iteration (skip this one, keep looping); `break` abandons the whole loop (stop searching). Skip → continue, stop → break.',
    }),
    outputEx({
      slug: 'output-loop-trace',
      code: code`
        let total = 0;
        for (let i = 1; i <= 4; i++) {
          if (i === 3) continue;
          total += i;
          console.log('added', i);
        }
        console.log('total', total);
      `,
      difficulty: 2,
      hints: ['i runs 1,2,3,4 — which iteration does continue skip?'],
      explanation:
        "The loop visits 1, 2, 3, 4. When i is 3, `continue` jumps straight to i++, skipping both the addition and the log. So 1, 2 and 4 are added (total 7) and three 'added' lines print.",
    }),
    await traceStateEx({
      slug: 'trace-running-max',
      tier: 'core',
      title: 'Trace the running maximum',
      prompt: 'Trace this loop by hand. At each checkpoint, type the values of the variables listed, as they are **just before** that line runs.',
      skills: ['data-transformation'],
      code: code`
        const prices = [400, 1250, 900, 1250, 3000];
        let max = prices[0];
        let changes = 0;
        for (const p of prices) {
          if (p > max) {
            max = p;
            changes++;
          }
        }
        console.log(max, changes);
      `,
      probes: { 5: ['p', 'max', 'changes'], 10: ['max', 'changes'] },
      ask: [{ line: 5, visit: 3, vars: ['p', 'max'] }, { line: 5, visit: 5, vars: ['p', 'max', 'changes'] }, { line: 10 }],
      explanation:
        'The champion starts as the first price. Only a strictly larger price replaces it, so the second 1250 changes nothing: `p > max` is false for a tie. That is why `changes` ends at 2 (400 → 1250, then 1250 → 3000) even though the loop ran five times.',
    }),
    ...variants(
      [
        { slug: 'sum-to-n', tier: 'core', fn: 'sumTo', desc: 'returns the sum 1 + 2 + … + n (and 0 when n < 1)', cases: [{ args: [4], expect: 10 }, { args: [1], expect: 1 }, { args: [0], expect: 0 }], sol: 'export function sumTo(n) {\n  let total = 0;\n  for (let i = 1; i <= n; i++) {\n    total += i;\n  }\n  return total;\n}', hint: 'Counted loop from 1 to n inclusive, accumulating into a `let`.', why: 'The accumulator lives outside the loop so it survives across iterations. When n < 1 the condition `i <= n` is false immediately and the initial 0 is returned — the edge case costs nothing.' },
        { slug: 'count-vowels', skills: ['data-transformation'], fn: 'countVowels', desc: "counts the vowels (a, e, i, o, u — lower-case input) in a string", cases: [{ args: ['banana'], expect: 3 }, { args: ['xyz'], expect: 0 }, { args: ['aeiou'], expect: 5 }], sol: "export function countVowels(s) {\n  let count = 0;\n  for (const ch of s) {\n    if ('aeiou'.includes(ch)) count++;\n  }\n  return count;\n}", hint: 'for...of over the string; check membership with a string includes.', why: "Strings are iterable, so `for...of` yields each character. Using `'aeiou'.includes(ch)` as the membership test avoids a five-way `||` chain — the vowels string acts as a tiny lookup set." },
        { slug: 'repeat-word', fn: 'repeatWord', desc: 'returns `word` repeated `n` times separated by single spaces (empty string for n <= 0), e.g. `("go", 3)` → `"go go go"`', cases: [{ args: ['go', 3], expect: 'go go go' }, { args: ['hi', 1], expect: 'hi' }, { args: ['x', 0], expect: '' }], sol: "export function repeatWord(word, n) {\n  const parts = [];\n  for (let i = 0; i < n; i++) {\n    parts.push(word);\n  }\n  return parts.join(' ');\n}", hint: 'Collect n copies into an array, then join with a space.', why: "Building an array and joining once sidesteps the trailing-separator problem that plagues string concatenation in a loop ('go go go ' with a stray space). Collect-then-join is the idiomatic shape." },
        { slug: 'first-negative', skills: ['data-transformation'], fn: 'firstNegative', desc: 'returns the first negative number in the array, or `null` if there is none — stop looping as soon as it is found', cases: [{ args: [[3, -1, -5, 2]], expect: -1 }, { args: [[0, 2, -3]], expect: -3 }, { args: [[1, 2, 3]], expect: null }, { args: [[]], expect: null }], sol: 'export function firstNegative(nums) {\n  for (const n of nums) {\n    if (n < 0) return n;\n  }\n  return null;\n}', hint: 'Return directly from inside the loop — that stops it even harder than break.', why: 'Returning from inside a loop exits both the loop and the function at once — the cleanest form of early exit for search loops. The `return null` after the loop only runs when nothing matched.' },
        { slug: 'double-until', fn: 'doublingSteps', desc: 'returns how many times you must double `start` (positive) before it reaches at least `target` — e.g. `(1, 8)` → 3, and 0 if start is already >= target', cases: [{ args: [1, 8], expect: 3 }, { args: [100, 50], expect: 0 }, { args: [5, 100], expect: 5 }], sol: 'export function doublingSteps(start, target) {\n  let steps = 0;\n  let value = start;\n  while (value < target) {\n    value *= 2;\n    steps++;\n  }\n  return steps;\n}', hint: 'You cannot know the iteration count up front — that is what while is for.', why: 'The iteration count depends on the data, which is the signature of a `while` problem. The loop body must change something the condition reads (`value`), or it never terminates — the number-one while-loop bug.' },
        { slug: 'sum-until-limit', skills: ['data-transformation'], fn: 'sumUntilLimit', desc: 'sums array values left to right but STOPS (break) before adding any value that would push the total above `limit`; returns the total so far (args: nums, limit)', cases: [{ args: [[3, 4, 5], 10], expect: 7 }, { args: [[5, 5, 1], 10], expect: 10 }, { args: [[1, 1, 1], 10], expect: 3 }, { args: [[20], 10], expect: 0 }], sol: 'export function sumUntilLimit(nums, limit) {\n  let total = 0;\n  for (const n of nums) {\n    if (total + n > limit) break;\n    total += n;\n  }\n  return total;\n}', hint: 'Test the WOULD-BE total before committing the addition.', why: 'The guard checks `total + n` — the hypothetical next state — before mutating, so the loop never overshoots. Check-then-commit ordering like this is exactly how budget caps, rate limits and pagination cutoffs are written.' },
        { slug: 'factorial', fn: 'factorial', desc: 'returns n! (the product 1 × 2 × … × n) using a loop; `factorial(0)` is 1', cases: [{ args: [5], expect: 120 }, { args: [0], expect: 1 }, { args: [1], expect: 1 }], sol: 'export function factorial(n) {\n  let product = 1;\n  for (let i = 2; i <= n; i++) {\n    product *= i;\n  }\n  return product;\n}', hint: 'Like sumTo, but multiply — and the accumulator starts at 1, not 0.', why: 'The accumulator starts at the identity for the operation: 0 for addition, 1 for multiplication. Starting the loop at 2 skips a useless ×1, and n of 0 or 1 never enters the loop, returning the identity — which is exactly the mathematical definition.' },
        { slug: 'sum-digits', fn: 'sumDigits', desc: 'returns the sum of the decimal digits of a non-negative integer, e.g. `493` → 16 — use a while loop with `% 10` and `Math.floor(n / 10)`', cases: [{ args: [493], expect: 16 }, { args: [7], expect: 7 }, { args: [10], expect: 1 }, { args: [0], expect: 0 }], sol: 'export function sumDigits(n) {\n  let sum = 0;\n  while (n > 0) {\n    sum += n % 10;\n    n = Math.floor(n / 10);\n  }\n  return sum;\n}', hint: '`n % 10` peels the last digit; flooring n/10 drops it.', why: 'Each pass extracts the last digit with remainder-10 and shrinks the number with integer division, so the loop provably terminates. Digit-peeling with % and floor-divide is a classic numeric-loop idiom worth owning.' },
        { slug: 'contains-value', skills: ['data-transformation'], fn: 'containsValue', desc: 'returns `true` if the array contains `target` (use a loop and ===, not .includes) (args: arr, target)', cases: [{ args: [[1, 2, 3], 2], expect: true }, { args: [['a', 'b'], 'c'], expect: false }, { args: [[], 1], expect: false }], sol: 'export function containsValue(arr, target) {\n  for (const v of arr) {\n    if (v === target) return true;\n  }\n  return false;\n}', hint: 'Return true from inside the loop; false only after checking everything.', why: 'The true case can be decided early (first match), but the false case requires the whole array to have been checked — which is why `return false` must live AFTER the loop, never inside an else.' },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
          tier: p.tier,
        })
    ),
    codeEx({
      slug: 'fix-const-bug',
      title: 'Fix the reassignment bug',
      prompt:
        'This code throws when run. Fix it by changing **only the declarations** (keep the logic identical) so `nextLevel` computes correctly.',
      difficulty: 2,
      starter: code`
        export function nextLevel(xp) {
          const level = 1;
          const threshold = 100;
          while (xp >= threshold) {
            xp = xp - threshold;
            level = level + 1;        // throws!
            threshold = threshold * 2; // throws!
          }
          return level;
        }
      `,
      solution: code`
        export function nextLevel(xp) {
          let level = 1;
          let threshold = 100;
          while (xp >= threshold) {
            xp = xp - threshold;
            level = level + 1;
            threshold = threshold * 2;
          }
          return level;
        }
      `,
      tests: [
        { name: 'nextLevel(50) → 1', code: "assert.equal(typeof mod.nextLevel, 'function', 'export nextLevel'); assert.equal(mod.nextLevel(50), 1);" },
        { name: 'nextLevel(100) → 2', code: 'assert.equal(mod.nextLevel(100), 2);' },
        { name: 'nextLevel(300) → 3', code: 'assert.equal(mod.nextLevel(300), 3);' },
        { name: 'nextLevel(0) → 1', code: 'assert.equal(mod.nextLevel(0), 1);' },
      ],
      hints: [
        'Which variables are *reassigned* inside the loop?',
        'Any variable that gets a new value after declaration must be `let`, not `const`.',
      ],
      explanation:
        '`level` and `threshold` are both reassigned inside the loop, so they must be declared with `let`. The parameter `xp` is already reassignable. This is the practical rule: write `const`, and the moment you need to reassign, switch that one declaration to `let`.',
    }),
    pureFnEx({
      slug: 'running-totals',
      title: 'Running totals',
      prompt:
        'Export `runningTotals(nums)` returning a NEW array where entry i is the sum of `nums[0]` through `nums[i]`, e.g. `[3, 1, 4]` → `[3, 4, 8]`. An empty array gives `[]`. Choose `const` or `let` deliberately: one binding must be reassigned, the result array must not be.',
      fn: 'runningTotals',
      cases: [
        { args: [[3, 1, 4]], expect: [3, 4, 8] },
        { args: [[]], expect: [] },
        { args: [[5]], expect: [5] },
        { args: [[2, -2, 7]], expect: [2, 0, 7] },
      ],
      difficulty: 2,
      skills: ['data-transformation'],
      starter: 'export function runningTotals(nums) {\n  // your code here\n}\n',
      solution: code`
        export function runningTotals(nums) {
          const totals = [];
          let sum = 0;
          for (const n of nums) {
            sum = sum + n;
            totals.push(sum);
          }
          return totals;
        }
      `,
      hints: [
        'Keep a running sum that changes on every iteration — that one needs `let`.',
        'The result array is only pushed to, never reassigned, so it can be `const`.',
      ],
      explanation:
        'Two bindings, two different jobs: `sum` is reassigned each pass so it must be `let`, while `totals` is mutated with push but never rebound, so `const` is correct. The same judgment applies to every accumulator loop you write.',
    }),
    fnEx({
      slug: 'max-in-array',
      skills: ['data-transformation'],
      title: 'Max via loop',
      prompt:
        'Export `maxIn(nums)` returning the largest number in a non-empty array using a loop (no `Math.max`). Works with all-negative arrays.',
      fn: 'maxIn',
      cases: [
        { args: [[3, 9, 2]], expect: 9 },
        { args: [[-5, -2, -9]], expect: -2 },
        { args: [[7]], expect: 7 },
      ],
      difficulty: 2,
      starter: 'export function maxIn(nums) {\n  // your code here\n}\n',
      solution: code`
        export function maxIn(nums) {
          let max = nums[0];
          for (const n of nums) {
            if (n > max) max = n;
          }
          return max;
        }
      `,
      hints: [
        'Start the champion at nums[0], NOT at 0 — why does 0 break?',
        'An all-negative array never beats a starting champion of 0.',
      ],
      explanation:
        'Seeding the champion with the first element (not 0) is what makes all-negative arrays work: `[-5, -2, -9]` never exceeds 0, so a zero-seeded max would wrongly return 0. Seed from the data, then challenge with each element.',
    }),
    fnEx({
      slug: 'evens-descending',
      tier: 'core',
      skills: ['data-transformation'],
      reviewOf: 'js-fundamentals/control-flow/loops/fizzbuzz-challenge',
      title: 'Countdown, evens only',
      prompt:
        'Export `evenCountdown(n)` returning an array of the even numbers from `n` down to 2 inclusive, e.g. `evenCountdown(7)` → `[6, 4, 2]`. Return `[]` for n < 2.',
      fn: 'evenCountdown',
      cases: [
        { args: [7], expect: [6, 4, 2] },
        { args: [6], expect: [6, 4, 2] },
        { args: [1], expect: [] },
      ],
      difficulty: 2,
      starter: 'export function evenCountdown(n) {\n  // your code here\n}\n',
      solution: code`
        export function evenCountdown(n) {
          const result = [];
          for (let i = n; i >= 2; i--) {
            if (i % 2 === 0) result.push(i);
          }
          return result;
        }
      `,
      hints: [
        'Loop downward with i-- and keep only `i % 2 === 0`.',
        'Alternative: start at the largest even ≤ n and step by -2.',
      ],
      explanation:
        'A descending counted loop plus a parity filter. The accumulator array is `const` (mutated via push, never reassigned). Stepping `i -= 2` from the nearest even number is a fine optimization, but filter-inside-loop reads more clearly at this stage.',
    }),
    codeEx({
      slug: 'fizzbuzz-challenge',
      skills: ['data-transformation'],
      title: 'Challenge: FizzBuzz array',
      prompt: code`
        Export \`fizzBuzz(n)\` returning an array of length \`n\` for the numbers 1..n where each entry is:
        - \`'FizzBuzz'\` if divisible by both 3 and 5
        - \`'Fizz'\` if divisible by 3 only
        - \`'Buzz'\` if divisible by 5 only
        - otherwise the number itself (as a number, not a string)
      `,
      difficulty: 3,
      starter: 'export function fizzBuzz(n) {\n  // your code here\n}\n',
      solution: code`
        export function fizzBuzz(n) {
          const out = [];
          for (let i = 1; i <= n; i++) {
            if (i % 15 === 0) out.push('FizzBuzz');
            else if (i % 3 === 0) out.push('Fizz');
            else if (i % 5 === 0) out.push('Buzz');
            else out.push(i);
          }
          return out;
        }
      `,
      tests: [
        { name: 'fizzBuzz(15) full pattern', code: "assert.equal(typeof mod.fizzBuzz, 'function', 'export fizzBuzz'); assert.deepStrictEqual(mod.fizzBuzz(15), [1, 2, 'Fizz', 4, 'Buzz', 'Fizz', 7, 8, 'Fizz', 'Buzz', 11, 'Fizz', 13, 14, 'FizzBuzz']);" },
        { name: 'numbers stay numbers', code: "assert.strictEqual(mod.fizzBuzz(2)[0], 1);" },
        { name: 'fizzBuzz(0) → []', code: 'assert.deepStrictEqual(mod.fizzBuzz(0), []);' },
      ],
      hints: [
        'Loop 1..n; classify each i; push the result.',
        'The both-divisible case must be checked first (divisible by 15).',
        'Push the raw number i in the default case — not String(i).',
      ],
      explanation:
        'FizzBuzz fuses the lesson: a counted loop, the check-the-intersection-first rule from conditionals (15 before 3 or 5), and an accumulator array. The subtle requirement — plain numbers in the default branch — is why the test uses strictEqual: `"1"` would fail where `1` passes.',
    }),
    explainBack({
      slug: 'explain-accumulator-placement',
      title: 'Explain it back: where the accumulator lives',
      prompt: 'Explain where the `let total = 0` of a summing loop must be declared and what goes wrong if it is declared inside the loop body. Then say when you would pick `while` over `for...of`.',
      rubric: [
        ['outside-loop', 'Says the accumulator is declared before the loop so it keeps its value across iterations; inside the body it is re-created as 0 on every pass.'],
        ['while-unknown-count', 'Says `while` is for an unknown number of iterations, decided by a condition that the body changes.'],
      ],
      model:
        'The accumulator goes before the loop so it survives between iterations and still exists after the loop to be returned. Declared inside the body, it is a new variable set to 0 on every pass. I use for...of to visit every item, and while when the number of passes depends on a condition the body changes.',
      explanation:
        'Scope placement decides lifetime: a variable lives as long as the block that declares it. The same reasoning explains why the loop variable `i` of a `for` loop is gone after the loop.',
    }),
  ]
);

// ---------- Lesson: switch & ternary ----------

const switchTernaryLesson = lesson(
  'switch-and-ternary',
  'switch and the Ternary Operator',
  `
## switch: matching one value against many cases

\`\`\`js
function statusLabel(status) {
  switch (status) {
    case 'open':
      return 'Open';
    case 'in-progress':
      return 'In progress';
    case 'done':
    case 'closed':         // deliberate fall-through: two cases, one answer
      return 'Finished';
    default:
      return 'Unknown';
  }
}
\`\`\`

Line by line: \`switch\` compares \`status\` against each \`case\` with **strict equality** (\`===\`). The stacked \`case 'done': case 'closed':\` pair shares one body — the only good use of fall-through. Each body here \`return\`s; if you are not returning, you MUST end each case with \`break\`, or execution falls into the next case — the classic switch bug. \`default\` catches everything unmatched.

## Ternary: an if/else that is an expression

\`\`\`js
const label = count === 1 ? 'item' : 'items';
\`\`\`

Reads as: condition \`?\` value-if-true \`:\` value-if-false. Because it **produces a value**, it slots into assignments, template literals and return statements where an \`if\` cannot. Keep ternaries to one level — nested ternaries are write-only code; use if/else or switch instead.

### Common mistakes

- Forgetting \`break\` in a non-returning switch case (accidental fall-through).
- Using ternaries for side effects: \`ok ? doA() : doB();\` — that is an if.
- Remember switch uses \`===\`: \`switch (1)\` will not match \`case '1'\`.
`,
  [
    quiz({
      slug: 'quiz-switch-fallthrough',
      prompt:
        "What does `label('b')` return?\n```js\nfunction label(x) {\n  let out = '';\n  switch (x) {\n    case 'a':\n      out = 'A';\n    case 'b':\n      out = 'B';\n    case 'c':\n      out = 'C';\n  }\n  return out;\n}\n```",
      options: ["`'B'`", "`'C'`", "`'BC'`", "`'ABC'`"],
      answer: 1,
      explanation:
        "No `break` statements, so after matching `case 'b'` execution falls through into `case 'c'` and reassigns `out` to 'C'. Every non-returning case needs a `break` unless fall-through is deliberate.",
    }),
    outputEx({
      slug: 'output-ternary',
      code: code`
        const stock = 0;
        const msg = stock > 0 ? 'in stock' : 'sold out';
        console.log(msg);
        const n = 1;
        console.log(\`\${n} \${n === 1 ? 'file' : 'files'}\`);
      `,
      explanation:
        "The first ternary picks 'sold out' because 0 > 0 is false. The second sits inside a template literal — legal because a ternary is an expression — and picks the singular 'file' for n === 1.",
    }),
    ...variants(
      [
        { slug: 'http-status-text', skills: ['http-semantics'], fn: 'statusText', desc: "maps an HTTP code with a switch: 200 → `'OK'`, 201 → `'Created'`, 404 → `'Not Found'`, 500 → `'Server Error'`, anything else → `'Unknown'`", cases: [{ args: [200], expect: 'OK' }, { args: [201], expect: 'Created' }, { args: [404], expect: 'Not Found' }, { args: [500], expect: 'Server Error' }, { args: [418], expect: 'Unknown' }], sol: "export function statusText(code) {\n  switch (code) {\n    case 200: return 'OK';\n    case 201: return 'Created';\n    case 404: return 'Not Found';\n    case 500: return 'Server Error';\n    default: return 'Unknown';\n  }\n}", hint: 'One case per code, each returning; default handles the rest.', why: 'When every case returns, no breaks are needed — the return exits the whole function before fall-through can happen. Fixed value→value mappings like this are exactly what switch (or a lookup object) is for.' },
        { slug: 'day-type', fn: 'dayType', desc: "returns `'weekend'` for `'sat'`/`'sun'` and `'weekday'` for `'mon'`–`'fri'` using deliberate case fall-through, `'invalid'` otherwise", cases: [{ args: ['sat'], expect: 'weekend' }, { args: ['sun'], expect: 'weekend' }, { args: ['wed'], expect: 'weekday' }, { args: ['xyz'], expect: 'invalid' }], sol: "export function dayType(day) {\n  switch (day) {\n    case 'sat':\n    case 'sun':\n      return 'weekend';\n    case 'mon':\n    case 'tue':\n    case 'wed':\n    case 'thu':\n    case 'fri':\n      return 'weekday';\n    default:\n      return 'invalid';\n  }\n}", hint: 'Stack the cases that share an answer directly on top of each other.', why: 'Stacked empty cases are the one legitimate fall-through: several labels funnel into one body. The alternative — repeating the body five times — is noise. The default case keeps bad input from silently returning undefined.' },
        { slug: 'season-of', fn: 'seasonOf', desc: "maps month number (1-12) to season with stacked cases: 12,1,2 → `'winter'`; 3,4,5 → `'spring'`; 6,7,8 → `'summer'`; 9,10,11 → `'fall'`; other → `'invalid'`", cases: [{ args: [1], expect: 'winter' }, { args: [12], expect: 'winter' }, { args: [4], expect: 'spring' }, { args: [7], expect: 'summer' }, { args: [10], expect: 'fall' }, { args: [13], expect: 'invalid' }], sol: "export function seasonOf(month) {\n  switch (month) {\n    case 12:\n    case 1:\n    case 2:\n      return 'winter';\n    case 3:\n    case 4:\n    case 5:\n      return 'spring';\n    case 6:\n    case 7:\n    case 8:\n      return 'summer';\n    case 9:\n    case 10:\n    case 11:\n      return 'fall';\n    default:\n      return 'invalid';\n  }\n}", hint: 'Four groups of three stacked cases each.', why: 'Grouped fall-through scales: twelve inputs collapse into four bodies. Note winter wraps around the year boundary (12, 1, 2) — a range check like month <= 2 would need an awkward || for December, but stacked cases handle it flatly.' },
        { slug: 'pluralize', fn: 'pluralize', desc: 'returns `count + \' \' + word`, adding `\'s\'` to the word unless count is exactly 1 — use a ternary. e.g. `(1, \'file\')` → `\'1 file\'`, `(3, \'file\')` → `\'3 files\'`', cases: [{ args: [1, 'file'], expect: '1 file' }, { args: [3, 'file'], expect: '3 files' }, { args: [0, 'item'], expect: '0 items' }], sol: "export function pluralize(count, word) {\n  return count + ' ' + (count === 1 ? word : word + 's');\n}", hint: 'The ternary picks between word and word + "s" inline.', why: "Because a ternary is an expression, the singular/plural choice embeds directly in the concatenation — no temporary variable, no if/else block. Note 0 takes the plural ('0 items'), so the test is `=== 1`, not `< 2`." },
        { slug: 'parity-label', fn: 'parityLabel', desc: "returns `'even'` or `'odd'` for an integer using a single ternary (negative numbers too: -3 is odd)", cases: [{ args: [4], expect: 'even' }, { args: [7], expect: 'odd' }, { args: [0], expect: 'even' }, { args: [-3], expect: 'odd' }], sol: "export function parityLabel(n) {\n  return n % 2 === 0 ? 'even' : 'odd';\n}", hint: 'Test `n % 2 === 0` — comparing to 0 dodges the negative-remainder trap.', why: 'JavaScript remainder keeps the sign of the left operand, so `-3 % 2` is `-1`, not `1`. Comparing against 0 (`% 2 === 0`) is safe for both signs, where `n % 2 === 1` would misreport every negative odd number.' },
        { slug: 'grade-points', fn: 'gradePoints', desc: "maps a letter grade to GPA points with a switch: `'A'` → 4, `'B'` → 3, `'C'` → 2, `'D'` → 1, anything else → 0", cases: [{ args: ['A'], expect: 4 }, { args: ['B'], expect: 3 }, { args: ['D'], expect: 1 }, { args: ['F'], expect: 0 }, { args: ['Z'], expect: 0 }], sol: "export function gradePoints(letter) {\n  switch (letter) {\n    case 'A': return 4;\n    case 'B': return 3;\n    case 'C': return 2;\n    case 'D': return 1;\n    default: return 0;\n  }\n}", hint: 'F needs no case of its own — let default absorb it.', why: 'F and invalid input share the answer 0, so both route through `default`. When a legitimate value and the error fallback coincide, merging them into default keeps the switch minimal — just make sure that is truly the intended behavior.' },
        { slug: 'yes-no', fn: 'yesNo', desc: "converts a boolean to the string `'yes'` or `'no'` with a ternary", cases: [{ args: [true], expect: 'yes' }, { args: [false], expect: 'no' }], sol: "export function yesNo(b) {\n  return b ? 'yes' : 'no';\n}", hint: 'The boolean IS the condition — no comparison needed.', why: 'Writing `b === true ? …` is redundant: `b` is already a boolean and the ternary consumes it directly. Boolean-to-label conversion is the smallest possible ternary and a very common display helper.' },
        { slug: 'abs-ternary', fn: 'absTernary', desc: 'returns the absolute value of `n` as a single ternary expression (no Math.abs, no if)', cases: [{ args: [-4], expect: 4 }, { args: [9], expect: 9 }, { args: [0], expect: 0 }], sol: 'export function absTernary(n) {\n  return n < 0 ? -n : n;\n}', hint: 'Same logic as the if-based absValue, compressed into one expression.', why: 'The ternary expresses choose-a-value logic in one expression: flip negatives, pass everything else. Comparing this to the earlier if-version of abs shows exactly what ternaries are for — value selection, not control flow.' },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'traffic-light',
      skills: ['crud-validation'],
      reviewOf: 'js-fundamentals/control-flow/switch-and-ternary/calculator-challenge',
      title: 'Traffic light actions',
      prompt:
        "Export `nextAction(light)` with a switch: `'green'` → `'go'`, `'yellow'` → `'slow'`, `'red'` → `'stop'`. For any other input return `'stop'` (fail safe).",
      fn: 'nextAction',
      cases: [
        { args: ['green'], expect: 'go' },
        { args: ['yellow'], expect: 'slow' },
        { args: ['red'], expect: 'stop' },
        { args: ['purple'], expect: 'stop' },
      ],
      difficulty: 2,
      starter: 'export function nextAction(light) {\n  // your code here\n}\n',
      solution: code`
        export function nextAction(light) {
          switch (light) {
            case 'green': return 'go';
            case 'yellow': return 'slow';
            default: return 'stop';
          }
        }
      `,
      hints: [
        "Notice 'red' and unknown inputs share the same answer…",
        'Let default cover both — fewer cases, fail-safe by construction.',
      ],
      explanation:
        "Because unknown input must behave like 'red', the red case can merge into `default` — the safest state is the fallback, so an unrecognized light can never cause a 'go'. Designing the default to be the safe outcome is a small instance of fail-safe design.",
    }),
    fnEx({
      slug: 'ternary-clamp-msg',
      title: 'Ternary chain: temperature label',
      prompt:
        "Export `tempLabel(c)` using a single return with (at most) two chained ternaries: below 0 → `'freezing'`, 0 to 25 inclusive → `'mild'`, above 25 → `'hot'`.",
      fn: 'tempLabel',
      cases: [
        { args: [-5], expect: 'freezing' },
        { args: [0], expect: 'mild' },
        { args: [25], expect: 'mild' },
        { args: [26], expect: 'hot' },
      ],
      difficulty: 2,
      starter: 'export function tempLabel(c) {\n  // your code here\n}\n',
      solution: "export function tempLabel(c) {\n  return c < 0 ? 'freezing' : c <= 25 ? 'mild' : 'hot';\n}",
      hints: [
        "Shape: `a ? x : b ? y : z` — the second ternary is the first one's else-branch.",
      ],
      explanation:
        "A chained ternary reads top-to-bottom like an if/else-if chain when formatted as `cond1 ? v1 : cond2 ? v2 : v3`. Two levels is the readability ceiling — this exercise is also a calibration point for when to STOP using ternaries and reach for if/else.",
    }),
    codeEx({
      slug: 'calculator-challenge',
      skills: ['crud-validation'],
      title: 'Challenge: switch calculator',
      prompt: code`
        Export \`calc(a, op, b)\` where \`op\` is one of \`'+'\`, \`'-'\`, \`'*'\`, \`'/'\`.
        - Return the arithmetic result for the four operators.
        - Division by zero returns \`null\` (not Infinity).
        - An unknown operator returns \`null\`.
        Use a switch.
      `,
      difficulty: 3,
      starter: 'export function calc(a, op, b) {\n  // your code here\n}\n',
      solution: code`
        export function calc(a, op, b) {
          switch (op) {
            case '+': return a + b;
            case '-': return a - b;
            case '*': return a * b;
            case '/': return b === 0 ? null : a / b;
            default: return null;
          }
        }
      `,
      tests: [
        { name: 'addition', code: "assert.equal(typeof mod.calc, 'function', 'export calc'); assert.equal(mod.calc(2, '+', 3), 5);" },
        { name: 'subtraction', code: "assert.equal(mod.calc(10, '-', 4), 6);" },
        { name: 'multiplication', code: "assert.equal(mod.calc(6, '*', 7), 42);" },
        { name: 'division', code: "assert.equal(mod.calc(10, '/', 4), 2.5);" },
        { name: 'divide by zero → null', code: "assert.strictEqual(mod.calc(5, '/', 0), null);" },
        { name: 'unknown op → null', code: "assert.strictEqual(mod.calc(5, '%', 2), null);" },
      ],
      hints: [
        'One case per operator, each returning its expression.',
        'The division case needs a guard — a ternary inside the case works.',
        'In raw JS, 5 / 0 is Infinity, not an error — you must check b yourself.',
      ],
      explanation:
        'The switch dispatches on the operator string; each case returns, so no breaks. The interesting case is division: JavaScript happily evaluates `5 / 0` to `Infinity` without throwing, so the zero check must be explicit — a ternary inside the case keeps it compact. Unknown operators fall to `default`, the same null-for-invalid contract.',
    }),
    explainBack({
      slug: 'explain-switch-break',
      title: 'Explain it back: switch fall-through',
      prompt: 'Explain what happens in a `switch` when a case body has no `break` or `return`, and when stacking cases on purpose is the right tool.',
      rubric: [
        ['falls-through', 'Says execution continues into the next case body until a `break`, a `return` or the end of the switch.'],
        ['stacked-labels', 'Says stacked empty cases (`case "sat": case "sun":`) share one body, which is the deliberate use.'],
      ],
      model:
        'Without break or return, a matched case keeps running into the next case bodies, so a later assignment can overwrite the right answer. The deliberate version is stacking empty case labels, like sat and sun, so several values share one body. When every case returns, no break is needed.',
      explanation:
        'Fall-through is the one switch behaviour that surprises people, so either return from every case or end every non-empty case with `break`. A ternary is the other tool from this lesson: an expression that picks one of two values.',
    }),
  ]
);

export default module_('control-flow', 'Control Flow', [
  comparisonsLesson,
  conditionalsLesson,
  loopsLesson,
  switchTernaryLesson,
]);
