import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: frequency counting ----------

const frequencyLesson = lesson(
  'frequency',
  'Frequency counting with Maps',
  `
## The frequency counter pattern

Many "find the duplicate / the most common / the unique one" problems collapse into one move: **count everything first, then read the counts**. A \`Map\` gives O(1) average lookup and insertion, so the count pass is O(n) — where the naive nested-loop comparison would be O(n²).

Walk through counting the characters of \`'banana'\`:

\`\`\`js
const counts = new Map();
for (const ch of 'banana') {
  counts.set(ch, (counts.get(ch) ?? 0) + 1);
}
// counts: Map { 'b' => 1, 'a' => 3, 'n' => 2 }
\`\`\`

Line by line: \`counts.get(ch)\` returns the current count or \`undefined\` for a first sighting; \`?? 0\` turns that \`undefined\` into 0 so \`+ 1\` always works. Each character costs one get and one set — O(1) each — so the whole pass is O(n). A Map also remembers **insertion order**: iterating it visits \`'b'\`, then \`'a'\`, then \`'n'\`, in first-appearance order, which is exactly what tie-breaking rules like "first unique character" need.

After the count pass, a second O(n) pass answers the actual question (max count, count === 1, and so on). Two linear passes beat one quadratic pass by a widening margin as n grows.

### Common mistakes

- \`counts[ch]++\` on a plain object when the key is missing: \`undefined + 1\` is \`NaN\`. Always seed with \`?? 0\` (or check \`has\`).
- Using \`arr.includes\` or \`indexOf\` inside a loop to detect duplicates — that is the hidden O(n²) the Map exists to avoid.
- Confusing \`Map\` with object literals: objects coerce keys to strings (\`obj[1]\` and \`obj['1']\` collide), Maps do not.
`,
  [
    quiz({
      slug: 'quiz-map-vs-scan',
      prompt:
        'You must detect whether an array of n values contains any duplicate. Compared with checking every pair in nested loops, what does building a Set/Map of seen values change?',
      options: [
        'Nothing — both approaches are O(n²)',
        'Time drops from O(n²) to O(n) because each membership check is O(1) average',
        'It only saves memory, not time',
        'It finds duplicate values that the nested-loop version would sometimes miss',
      ],
      answer: 1,
      skills: ['hash-maps', 'big-o'],
      hints: ['How much does one `seen.has(value)` check cost compared with scanning the array so far?'],
      explanation:
        'The nested-loop version compares every pair: n*(n-1)/2 comparisons, O(n²). With a Set, each element costs one O(1)-average membership check plus one insertion, so the whole scan is O(n). Both find exactly the same duplicates — hashing changes the cost, not the answer.',
    }),
    quiz({
      slug: 'quiz-map-vs-object',
      prompt: 'Which statement about `Map` versus a plain object `{}` used as a dictionary is TRUE?',
      options: [
        'A Map coerces all keys to strings, just like an object',
        'Object iteration order is random, while a Map shuffles its keys',
        'A Map can use any value as a key (numbers, objects) and iterates in insertion order',
        'A Map is always slower than an object, so it should be avoided',
      ],
      answer: 2,
      skills: ['hash-maps'],
      hints: ['What happens to the key `1` when you write `obj[1] = true`?'],
      explanation:
        'Object keys are coerced to strings (obj[1] and obj["1"] are the same slot), and objects inherit prototype keys like "constructor". Map keys keep their type and identity, there are no inherited surprises, and iteration follows insertion order — which the frequency pattern exploits for "first seen" tie-breaking.',
    }),
    outputEx({
      slug: 'output-freq-trace',
      code: code`
        const counts = new Map();
        for (const ch of 'banana') {
          counts.set(ch, (counts.get(ch) ?? 0) + 1);
        }
        for (const [ch, n] of counts) {
          console.log(ch + ': ' + n);
        }
        console.log('distinct: ' + counts.size);
      `,
      skills: ['hash-maps'],
      hints: ['A Map iterates in INSERTION order: which character of "banana" is seen first?'],
      explanation:
        "The Map records keys in first-appearance order: 'b' (index 0), 'a' (index 1), 'n' (index 2) — so the entries print b: 1, a: 3, n: 2, not alphabetically. size counts distinct keys, 3. Insertion-order iteration is guaranteed by the spec, which is why Maps can drive deterministic tie-breaking.",
    }),
    ...variants(
      [
        {
          slug: 'count-frequencies',
          vocab: ['data-transformation'],
          fn: 'countFrequencies',
          desc: 'takes an array of strings and returns a plain object mapping each value to how many times it appears, e.g. `countFrequencies(["a","b","a"])` → `{ a: 2, b: 1 }`',
          cases: [
            { args: [['a', 'b', 'a']], expect: { a: 2, b: 1 } },
            { args: [[]], expect: {} },
            { args: [['x', 'x', 'x']], expect: { x: 3 } },
            { args: [['cat', 'dog', 'cat', 'cat']], expect: { cat: 3, dog: 1 } },
          ],
          sol: 'export function countFrequencies(arr) {\n  const counts = {};\n  for (const v of arr) {\n    counts[v] = (counts[v] ?? 0) + 1;\n  }\n  return counts;\n}',
          nudge: "Use an object as a tally: each value is a key, and each sighting adds one to it.",
          hint: 'One pass; seed missing keys with ?? 0 before adding 1.',
          why: 'One linear pass builds the whole table: read the current count (defaulting to 0), add one, store it back. The ?? 0 is the load-bearing detail — without it the first sighting computes undefined + 1 = NaN and every later increment keeps it NaN. The empty array works for free because the accumulator starts empty.',
        },
        {
          slug: 'most-frequent',
          reviewOf: 'algorithms/maps-sets/frequency/top-k-frequent',
          fn: 'mostFrequent',
          desc: 'takes a non-empty array of strings and returns the value that appears MOST often; when several tie, return the one whose FIRST appearance is earliest',
          cases: [
            { args: [['a', 'b', 'b', 'a', 'b']], expect: 'b' },
            { args: [['a', 'b', 'b', 'a']], expect: 'a' },
            { args: [['solo']], expect: 'solo' },
            { args: [['x', 'y', 'z', 'y']], expect: 'y' },
          ],
          sol: "export function mostFrequent(arr) {\n  const counts = new Map();\n  for (const v of arr) counts.set(v, (counts.get(v) ?? 0) + 1);\n  let best = null;\n  let bestCount = 0;\n  for (const [v, n] of counts) {\n    if (n > bestCount) {\n      best = v;\n      bestCount = n;\n    }\n  }\n  return best;\n}",
          nudge: "Split it into two passes: tally every value, then pick the winner. Think about how ties should break.",
          hint: 'Count first, then scan the Map entries keeping the best — use a STRICT > so earlier entries win ties.',
          why: 'Two passes: count everything, then pick the winner. The tie-break comes free from Map insertion order plus the strict comparison: iterating entries visits values in first-appearance order, and `n > bestCount` (not >=) refuses to replace the incumbent on an equal count, so the earliest-seen value keeps the crown.',
        },
        {
          slug: 'first-unique',
          fn: 'firstUnique',
          desc: 'takes a string and returns the FIRST character that appears exactly once, or `null` when every character repeats, e.g. `firstUnique("swiss")` → `"w"`',
          cases: [
            { args: ['swiss'], expect: 'w' },
            { args: ['aabb'], expect: null },
            { args: [''], expect: null },
            { args: ['z'], expect: 'z' },
          ],
          sol: "export function firstUnique(str) {\n  const counts = new Map();\n  for (const ch of str) counts.set(ch, (counts.get(ch) ?? 0) + 1);\n  for (const ch of str) {\n    if (counts.get(ch) === 1) return ch;\n  }\n  return null;\n}",
          nudge: "You cannot know a character is unique until you have seen the whole string.",
          hint: 'Count all characters first; then walk the STRING again returning the first with count 1.',
          why: 'You cannot know a character is unique until the whole string has been counted, so a single pass cannot answer this. Pass one builds the counts; pass two walks the original string (preserving position order) and returns the first count-1 character. Two O(n) passes — the naive "for each char, scan the rest" version is O(n²).',
        },
        {
          slug: 'has-duplicate',
          fn: 'hasDuplicate',
          desc: 'returns `true` when the array contains any value more than once (strict equality), `false` otherwise — one pass with a Set, no nested loops',
          cases: [
            { args: [[1, 2, 3, 1]], expect: true },
            { args: [[1, 2, 3]], expect: false },
            { args: [[]], expect: false },
            { args: [['a', 'b', 'a']], expect: true },
          ],
          sol: 'export function hasDuplicate(arr) {\n  const seen = new Set();\n  for (const v of arr) {\n    if (seen.has(v)) return true;\n    seen.add(v);\n  }\n  return false;\n}',
          nudge: "Remember what you have already seen as you scan; a value you have seen before is the answer.",
          hint: 'Check seen.has(v) BEFORE adding v; a hit means a duplicate.',
          why: 'The Set is a memory of everything already visited: a has() hit means the current value appeared before, so the function can return true immediately — often well before the end. Checking before adding is the crucial ordering; add-then-check would always find the value you just inserted. One-liner alternative: new Set(arr).size !== arr.length, which always pays for the full scan.',
        },
        {
          slug: 'all-unique',
          fn: 'allUnique',
          desc: 'returns `true` when no character of the string repeats, `false` otherwise (case-sensitive: `"Aa"` has no repeat)',
          cases: [
            { args: ['abc'], expect: true },
            { args: ['aba'], expect: false },
            { args: [''], expect: true },
            { args: ['Aa'], expect: true },
          ],
          sol: 'export function allUnique(str) {\n  return new Set(str).size === str.length;\n}',
          nudge: "If any character repeats, how does the number of distinct characters compare with the string length?",
          hint: 'A Set built from a string keeps one entry per DISTINCT character — compare sizes.',
          why: 'new Set(str) iterates the string and keeps each distinct character once, so its size equals the string length exactly when nothing repeated. This size-comparison idiom is the declarative cousin of the early-exit loop in hasDuplicate: shorter, always O(n), but it cannot stop early on the first repeat.',
        },
        {
          slug: 'two-sum-any',
          fn: 'twoSumAny',
          desc: 'takes an UNSORTED number array and a target; returns `[i, j]` with `i < j` and `arr[i] + arr[j] === target` (the pair that completes EARLIEST — smallest j), or `null` when no pair works. Use a Map from value to index, one pass — the converging-pointer trick does not apply here because the array is unsorted (args: arr, target)',
          cases: [
            { args: [[3, 1, 4, 2], 6], expect: [2, 3] },
            { args: [[5, 5], 10], expect: [0, 1] },
            { args: [[1, 2, 3], 7], expect: null },
            { args: [[2, 7, 11, 15], 9], expect: [0, 1] },
          ],
          sol: 'export function twoSumAny(arr, target) {\n  const seen = new Map();\n  for (let j = 0; j < arr.length; j++) {\n    const need = target - arr[j];\n    if (seen.has(need)) return [seen.get(need), j];\n    seen.set(arr[j], j);\n  }\n  return null;\n}',
          nudge: "The input is unsorted, so pointers will not work. Remember each value's index as you go.",
          hint: 'For each element, compute the partner it NEEDS (target - value) and ask the Map whether that partner was already seen.',
          why: 'The Map answers "have I already seen the exact partner this element needs?" in O(1), turning the all-pairs O(n²) search into one O(n) pass. Checking before inserting guarantees i < j and prevents pairing an element with itself. This is the unsorted-array counterpart of twoSumSorted: hashing replaces the ordering information the converging pointers relied on.',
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
          skills: ['hash-maps', ...(p.vocab ?? [])],
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          reviewOf: p.reviewOf,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'top-k-frequent',
      title: 'Challenge: topKFrequent',
      prompt: code`
        Export \`topKFrequent(arr, k)\` returning an array of the \`k\` values that appear most
        often in \`arr\` (strings), ordered by count DESCENDING; ties are broken by FIRST
        appearance in \`arr\` (earlier first). When fewer than \`k\` distinct values exist,
        return all of them.
      `,
      fn: 'topKFrequent',
      cases: [
        { args: [['a', 'b', 'a', 'c', 'b', 'a'], 2], expect: ['a', 'b'] },
        { args: [['x', 'y'], 1], expect: ['x'] },
        { args: [['r'], 5], expect: ['r'] },
        { args: [['d', 'c', 'c', 'd', 'e'], 3], expect: ['d', 'c', 'e'] },
      ],
      difficulty: 3,
      skills: ['hash-maps', 'sorting'],
      starter: code`
        export function topKFrequent(arr, k) {
          // 1) count with a Map (insertion order = first appearance)
          // 2) sort the entries by count descending — the sort is stable, so ties
          //    keep their first-appearance order
          // 3) take the first k values
          // your code here
        }
      `,
      solution: code`
        export function topKFrequent(arr, k) {
          const counts = new Map();
          for (const v of arr) counts.set(v, (counts.get(v) ?? 0) + 1);
          return [...counts.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, k)
            .map((entry) => entry[0]);
        }
      `,
      hints: [
        'Build the frequency Map first — its insertion order records first appearance.',
        'Spread the entries into an array and sort by count descending: (a, b) => b[1] - a[1].',
        'Array.prototype.sort is stable, so equal counts keep their Map (first-appearance) order; slice(0, k) handles k larger than the distinct count.',
      ],
      explanation:
        'Three standard moves compose: count (O(n)), sort entries by count (O(d log d) for d distinct values), take k. The subtle guarantee is the tie-break: sort is specified to be STABLE, so entries with equal counts stay in Map insertion order, which is first-appearance order — no extra bookkeeping needed. slice(0, k) silently returns fewer than k when the data has fewer distinct values, matching the contract without a special case.',
    }),
  ]
);

// ---------- Lesson: sets, grouping, anagrams ----------

const setsGroupingLesson = lesson(
  'sets-grouping',
  'Sets, grouping & anagrams',
  `
## Set algebra and the canonical-key trick

A \`Set\` stores each distinct value once and answers \`has\` in O(1) average. That makes the classic set operations one-pass affairs. Walk through intersection:

\`\`\`js
function intersection(a, b) {
  const inB = new Set(b);           // O(m): index b for instant membership tests
  const out = [];
  const added = new Set();          // suppress duplicate output values
  for (const v of a) {              // O(n): one decision per element of a
    if (inB.has(v) && !added.has(v)) {
      out.push(v);
      added.add(v);
    }
  }
  return out;
}
\`\`\`

Line by line: building \`inB\` converts "is v in b?" from an O(m) scan into an O(1) lookup. The loop keeps a value when b has it and it was not already emitted, so the output preserves a's order with no repeats. Total O(n + m) — the nested filter/includes version is O(n·m).

**Grouping** uses a Map whose values are arrays: compute a key for each item, append the item to its key's bucket. The power move is choosing a **canonical key** — a representative that is identical for everything that belongs together. For anagrams, sorting a word's letters is canonical: \`'eat'\`, \`'tea'\`, and \`'ate'\` all become \`'aet'\`, so they land in the same bucket.

### Common mistakes

- Sets compare objects by REFERENCE: \`new Set([[1], [1]])\` has size 2. Set dedup only "just works" for primitives.
- Appending to a bucket that was never created — initialize \`[]\` on first sight of a key.
- Trying to sort a string directly: strings have no \`.sort()\`; spread to an array first (\`[...w].sort().join('')\`).
`,
  [
    quiz({
      slug: 'quiz-set-identity',
      prompt: 'What is `new Set([[1], [1]]).size`?',
      options: ['1, because the two arrays have exactly equal contents', '2, because the two arrays are different objects', '0, because arrays cannot be Set members', 'It throws a TypeError'],
      answer: 1,
      skills: ['sets'],
      hints: ['Does a Set compare values by contents or by identity?'],
      explanation:
        'Sets use SameValueZero comparison — essentially === — so two distinct array objects are two distinct members even with identical contents. Set-based dedup therefore works out of the box only for primitives (strings, numbers, booleans); deduplicating objects needs a canonical key, such as a JSON string or an id field.',
    }),
    outputEx({
      slug: 'output-set-ops',
      code: code`
        const a = new Set([1, 2, 3]);
        const b = new Set([2, 3, 4]);
        const union = [...new Set([...a, ...b])];
        const inter = [...a].filter((v) => b.has(v));
        const diff = [...a].filter((v) => !b.has(v));
        console.log('union: ' + union.join(','));
        console.log('inter: ' + inter.join(','));
        console.log('diff: ' + diff.join(','));
      `,
      skills: ['sets'],
      hints: ['Union keeps everything once; intersection keeps what both share; difference keeps what only a has.'],
      explanation:
        "Union spreads both sets into one and re-dedupes: 1,2,3,4 (a's order first, then new values from b). Intersection filters a by membership in b: 2,3. Difference keeps a's members that b lacks: 1. All three are one-pass expressions because has() is O(1) — the same operations with arrays and includes() would be quadratic.",
    }),
    ...variants(
      [
        {
          slug: 'unique-values',
          fn: 'unique',
          desc: 'returns a NEW array with duplicates removed, keeping the FIRST occurrence of each value in its original order (works on unsorted input — no neighbor-compare trick available here)',
          cases: [
            { args: [[1, 2, 1, 3, 2]], expect: [1, 2, 3] },
            { args: [[]], expect: [] },
            { args: [['b', 'a', 'b']], expect: ['b', 'a'] },
            { args: [[7, 7, 7]], expect: [7] },
          ],
          sol: 'export function unique(arr) {\n  return [...new Set(arr)];\n}',
          nudge: "Some structure keeps one of each value and also remembers the order values arrived in.",
          hint: 'A Set keeps one of each and remembers insertion order; spread it back into an array.',
          why: 'A Set both deduplicates and preserves first-insertion order, so spreading it back out is the entire algorithm — O(n) with no sorting required. Contrast with dedupeSorted from the two-pointer module, which needed sorted input to use neighbor comparison; the Set removes that precondition at the cost of O(n) extra memory.',
        },
        {
          slug: 'intersection',
          fn: 'intersection',
          desc: 'takes two arrays (any order, may contain duplicates) and returns the values present in BOTH, in the order they appear in the FIRST array, each value at most once (args: a, b)',
          cases: [
            { args: [[1, 2, 2, 3], [2, 3, 4]], expect: [2, 3] },
            { args: [[1, 2], [3, 4]], expect: [] },
            { args: [['a', 'b'], ['b', 'a']], expect: ['a', 'b'] },
            { args: [[], [1]], expect: [] },
          ],
          sol: 'export function intersection(a, b) {\n  const inB = new Set(b);\n  const out = [];\n  const added = new Set();\n  for (const v of a) {\n    if (inB.has(v) && !added.has(v)) {\n      out.push(v);\n      added.add(v);\n    }\n  }\n  return out;\n}',
          nudge: "Make membership in b a fast lookup, and track what you have already output so each value appears once.",
          hint: 'Index b in a Set first; then walk a, keeping values b has and you have not emitted yet.',
          why: 'Two Sets play different roles: inB makes membership O(1), added suppresses duplicate output while preserving order from a. Total O(n + m). The intersectSorted exercise earlier did this with parallel pointers and zero extra memory — but only because sorted order carried the information the Sets provide here.',
        },
        {
          slug: 'union-values',
          fn: 'union',
          desc: 'takes two arrays and returns every DISTINCT value from either, in first-appearance order scanning `a` then `b` (args: a, b)',
          cases: [
            { args: [[1, 2], [2, 3]], expect: [1, 2, 3] },
            { args: [[], [1, 1]], expect: [1] },
            { args: [[3, 1], [2]], expect: [3, 1, 2] },
            { args: [[], []], expect: [] },
          ],
          sol: 'export function union(a, b) {\n  return [...new Set([...a, ...b])];\n}',
          nudge: "Every value from either array appears once, in the order you first meet it reading a then b.",
          hint: 'Concatenate (spread both into one array), then dedupe with a Set.',
          why: 'Spreading a then b into one array fixes the scan order; the Set then keeps each value at its FIRST position. Values seen in both arrays stay where a introduced them. This concat-then-dedupe shape is O(n + m) and generalizes to any number of input arrays.',
        },
        {
          slug: 'difference-values',
          fn: 'difference',
          desc: 'takes two arrays and returns the distinct values of `a` that do NOT appear in `b`, in a-order (args: a, b)',
          cases: [
            { args: [[1, 2, 3], [2]], expect: [1, 3] },
            { args: [[1, 1, 3], [3]], expect: [1] },
            { args: [[1, 2], []], expect: [1, 2] },
            { args: [[], [1]], expect: [] },
          ],
          sol: 'export function difference(a, b) {\n  const inB = new Set(b);\n  return [...new Set(a)].filter((v) => !inB.has(v));\n}',
          nudge: "Keep a's distinct values, and drop any that b also contains.",
          hint: 'Dedupe a, then filter out anything the Set of b contains.',
          why: 'difference is subtraction: keep what a has that b lacks. Deduping a first (Set preserves order) and filtering by !inB.has runs in O(n + m). Note the asymmetry — difference(a, b) and difference(b, a) are different questions, unlike union and intersection which are symmetric.',
        },
        {
          slug: 'is-anagram',
          fn: 'isAnagram',
          desc: 'returns `true` when strings `a` and `b` are anagrams — the same characters with the same multiplicities, case-sensitive — and `false` otherwise (args: a, b)',
          cases: [
            { args: ['listen', 'silent'], expect: true },
            { args: ['rat', 'car'], expect: false },
            { args: ['aab', 'abb'], expect: false },
            { args: ['', ''], expect: true },
          ],
          sol: 'export function isAnagram(a, b) {\n  if (a.length !== b.length) return false;\n  const counts = new Map();\n  for (const ch of a) counts.set(ch, (counts.get(ch) ?? 0) + 1);\n  for (const ch of b) {\n    const n = counts.get(ch) ?? 0;\n    if (n === 0) return false;\n    counts.set(ch, n - 1);\n  }\n  return true;\n}',
          nudge: "Two strings are anagrams when every character occurs the same number of times in each. Different lengths settle it at once.",
          hint: 'Count characters of a, then DECREMENT for each character of b; any decrement below zero means not an anagram.',
          why: 'The count-then-decrement pattern checks multiplicities, not just membership — that is what separates "aab" from "abb" even though they use the same letter set. The upfront length check makes the final verdict safe: equal lengths plus no failed decrement means every count returned exactly to zero. O(n) versus O(n log n) for the sort-both-and-compare alternative.',
        },
        {
          slug: 'group-by-key',
          vocab: ['data-transformation'],
          reviewOf: 'algorithms/maps-sets/sets-grouping/group-anagrams',
          fn: 'groupByKey',
          desc: "takes an array of objects and a key name; returns a plain object mapping each distinct value of that key to the array of items carrying it, items in input order, e.g. `groupByKey([{t:'a',n:1},{t:'b',n:2},{t:'a',n:3}], 't')` → `{ a: [{t:'a',n:1},{t:'a',n:3}], b: [{t:'b',n:2}] }` (args: items, key)",
          cases: [
            {
              args: [
                [
                  { t: 'a', n: 1 },
                  { t: 'b', n: 2 },
                  { t: 'a', n: 3 },
                ],
                't',
              ],
              expect: { a: [{ t: 'a', n: 1 }, { t: 'a', n: 3 }], b: [{ t: 'b', n: 2 }] },
            },
            { args: [[], 't'], expect: {} },
            {
              args: [[{ kind: 'x', id: 9 }], 'kind'],
              expect: { x: [{ kind: 'x', id: 9 }] },
            },
          ],
          sol: 'export function groupByKey(items, key) {\n  const out = {};\n  for (const item of items) {\n    const k = item[key];\n    if (!out[k]) out[k] = [];\n    out[k].push(item);\n  }\n  return out;\n}',
          nudge: "The result maps each key value to an array; build that array the first time you see its value.",
          hint: 'For each item read item[key]; create the bucket array on first sight, then push.',
          why: 'Grouping is the frequency counter generalized: instead of incrementing a number per key, append the whole item to a per-key bucket. The create-on-first-sight guard (if (!out[k]) out[k] = []) is the step everyone forgets — pushing onto undefined throws. One pass, O(n), and input order survives inside each bucket because push preserves it.',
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
          skills: ['sets', 'hash-maps', ...(p.vocab ?? [])],
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          reviewOf: p.reviewOf,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'group-anagrams',
      title: 'Challenge: groupAnagrams',
      prompt: code`
        Export \`groupAnagrams(words)\` grouping the strings that are anagrams of each other.
        Return an array of groups (arrays of words). Groups appear in the order their first
        member appears in \`words\`, and words inside a group keep their input order.
        \`groupAnagrams(['eat','tea','tan','ate','nat','bat'])\` →
        \`[['eat','tea','ate'], ['tan','nat'], ['bat']]\`.
      `,
      fn: 'groupAnagrams',
      cases: [
        {
          args: [['eat', 'tea', 'tan', 'ate', 'nat', 'bat']],
          expect: [['eat', 'tea', 'ate'], ['tan', 'nat'], ['bat']],
        },
        { args: [[]], expect: [] },
        { args: [['a']], expect: [['a']] },
        { args: [['ab', 'ba', 'ab']], expect: [['ab', 'ba', 'ab']] },
      ],
      difficulty: 3,
      skills: ['hash-maps', 'sets', 'data-transformation'],
      starter: code`
        export function groupAnagrams(words) {
          // canonical key: the word's letters sorted — [...w].sort().join('')
          // bucket words by key in a Map, then return [...map.values()]
          // your code here
        }
      `,
      solution: code`
        export function groupAnagrams(words) {
          const groups = new Map();
          for (const w of words) {
            const key = [...w].sort().join('');
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(w);
          }
          return [...groups.values()];
        }
      `,
      hints: [
        'Anagrams share the same letters, so they share the same SORTED letters — that string is the canonical key.',
        'Strings cannot be sorted directly: spread into an array, sort, join back.',
        'A Map of key → array of words, then [...groups.values()] — Map insertion order gives the group order for free.',
      ],
      explanation:
        "The canonical-key idea does all the work: map each word to a representative that is IDENTICAL exactly when two words are anagrams. Sorted letters is such a key — 'eat', 'tea', 'ate' all become 'aet'. Once the key exists, this is plain grouping, and Map insertion order yields groups ordered by first member with no sorting of groups needed. Cost: O(total letters × log word-length) for the per-word sorts, far better than comparing all O(n²) word pairs with isAnagram.",
    }),
  ]
);

export default module_('maps-sets', 'Maps, Sets & Hashing', [frequencyLesson, setsGroupingLesson]);
