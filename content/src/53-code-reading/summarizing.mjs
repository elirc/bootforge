import { lesson, module_, codeEx, fnEx, quiz, writtenEx, flashcard, parsonsEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, fence, load, casesFrom } from './_cr.mjs';

const M = 'summarizing';

// ---------- legacy snippets (evaluated at build time for expected values) ----------
const CHUNK_LEGACY = code`
  function f(a, n) {
    var o = [], t = [], i;
    for (i = 0; i < a.length; i++) {
      t.push(a[i]);
      if (t.length == n || i == a.length - 1) {
        o.push(t);
        t = [];
      }
    }
    return o;
  }
`;
const EMAILS_LEGACY = code`
  function clean(list) {
    var seen = {}, res = [];
    list.forEach(function (e) {
      var k = String(e).trim().toLowerCase();
      if (k.indexOf('@') < 1) return;
      if (seen[k] !== true) {
        seen[k] = true;
        res[res.length] = k;
      }
    });
    return res;
  }
`;
const PCT_LEGACY = code`
  function pct(done, total) {
    var r;
    if (total) {
      r = done / total * 100;
      if (r > 100) { r = 100; } else { if (r < 0) r = 0; }
      r = Math.round(r);
    } else {
      r = 0;
    }
    return r + '%';
  }
`;
const TAGS_LEGACY = code`
  function idx(posts) {
    var m = {};
    for (var i = 0; i < posts.length; i++) {
      var ts = posts[i].tags || [];
      for (var j = 0; j < ts.length; j++) {
        if (!m.hasOwnProperty(ts[j])) m[ts[j]] = [];
        if (m[ts[j]].indexOf(posts[i].id) === -1) m[ts[j]].push(posts[i].id);
      }
    }
    return m;
  }
`;
const TITLE_LEGACY = code`
  function q(s) {
    var w = s.split(' '), r = '', i = 0;
    while (i < w.length) {
      if (w[i] !== '') {
        if (r !== '') r += ' ';
        r += w[i].charAt(0).toUpperCase() + w[i].substring(1).toLowerCase();
      }
      i = i + 1;
    }
    return r;
  }
`;
const QUOTE_LEGACY = code`
  function quote(o) {
    var base = 0, w = 0, i, it, z, f = o.flags || '';
    for (i = 0; i < o.items.length; i++) {
      it = o.items[i];
      if (it.kind === 'gift-card') continue;
      w += (it.grams || 0) * (it.qty || 1);
    }
    z = o.zone;
    if (z === 'local') { base = 400; }
    else if (z === 'domestic') { base = 700; }
    else { base = 2000; }
    if (w > 1000) {
      base += Math.ceil((w - 1000) / 500) * (z === 'local' ? 100 : 250);
    }
    if (f.indexOf('express') !== -1) base = base * 2;
    if (f.indexOf('member') !== -1 && z !== 'intl') {
      if (base > 1500) base = base - 500; else base = 0;
    }
    if (w === 0) base = 0;
    return { cents: base, label: (base === 0 ? 'Free' : '$' + (base / 100).toFixed(2)) };
  }
`;
const QUERY_LEGACY = code`
  function pq(s) {
    var o = {}, a, i, kv, k, v;
    if (!s) return o;
    if (s.charAt(0) === '?') s = s.substring(1);
    a = s.split('&');
    for (i = 0; i < a.length; i++) {
      if (a[i] === '') continue;
      kv = a[i].split('=');
      k = decodeURIComponent(kv[0]);
      v = kv.length > 1 ? decodeURIComponent(kv.slice(1).join('=')) : '';
      if (o[k] === undefined) o[k] = v;
      else if (Array.isArray(o[k])) o[k].push(v);
      else o[k] = [o[k], v];
    }
    return o;
  }
`;
const FEE_LEGACY = code`
  function fee(d, amt) {
    var x = 0;
    if (d > 0) {
      if (d <= 5) x = 0;
      else if (d <= 30) x = Math.round(amt * 0.05);
      else x = Math.round(amt * 0.05) + (d - 30) * 100;
    }
    if (x > amt) x = amt;
    return x;
  }
`;

// ---------- Lesson 1: summarizing a function ----------

const summarize = lesson('summarize-function', 'Summarizing What a Function Does', `
## One sentence, then the edges

After you read a function, you should be able to say what it does in one sentence, without repeating its code. A useful template:

> **Given** these inputs, it **returns** this, **changes** these things, and **fails** when this happens.

To get there, read in this order:

1. The **return statements**. They tell you what comes out.
2. The **conditions** guarding each return. They tell you the cases.
3. Anything written outside the function: mutations of arguments, globals, I/O. Those are side effects.
4. The **edge cases**: empty input, missing fields, zero, negative numbers.

Then look for an idiom in disguise. A lot of legacy code is a well-known operation (group by, dedupe, chunk, clamp) written the long way.

### Worked example

~~~js
function clean(list) {
  var seen = {}, res = [];
  list.forEach(function (e) {
    var k = String(e).trim().toLowerCase();
    if (k.indexOf('@') < 1) return;
    if (seen[k] !== true) { seen[k] = true; res[res.length] = k; }
  });
  return res;
}
~~~

Line 2 sets up \`seen\` (a lookup) and \`res\` (the output). Line 4 normalizes each entry. Line 5 skips entries with no \`@\`, or with \`@\` as the very first character, since \`indexOf\` returns -1 or 0 for those. Line 6 adds each normalized value only the first time. \`res[res.length] = k\` is just \`push\`.

Summary: *Given a list of strings, returns the unique email-like values, trimmed and lowercased, in first-seen order. It does not mutate the input.* Now the code can be rewritten as a \`Set\` over a \`map\` and \`filter\`, and the summary becomes its doc comment.

### Common mistakes

- Paraphrasing each line ("it loops, then it checks...") instead of stating the result.
- Missing a quirk, such as \`< 1\` rejecting a leading \`@\`. A summary should mention quirks that callers can observe.
- Fixing a quirk while "just cleaning up". A rewrite should keep behavior; file the quirk separately.
`, [
  quiz({
    slug: 'quiz-best-summary', title: 'Pick the best summary',
    prompt: 'Which sentence best summarizes this function?\n\n' + fence(code`
      function pick(users) {
        const out = {};
        for (const u of users) {
          if (!u.active) continue;
          if (!out[u.team] || u.joined < out[u.team].joined) out[u.team] = u;
        }
        return out;
      }
    `),
    options: [
      'Returns, for each team, its longest-serving active user',
      'Loops over users and skips inactive ones, then sets out[u.team]',
      'Returns the newest active user of each team',
      'Removes inactive users from the array',
    ],
    answer: 0,
    hints: ['Which user wins when two share a team: the smaller or larger `joined`?'],
    explanation: 'A smaller `joined` value means an earlier join date, so each team keeps its earliest active member. The second option paraphrases the code instead of summarizing it, and nothing is removed from the input array.',
  }),
  flashcard({
    slug: 'card-summary-template',
    front: 'What four parts belong in a summary of a function?',
    back: 'What it takes (**given**), what it **returns**, what it **changes** (side effects), and when it **fails** (errors or edge cases).',
    explanation: 'Each part answers a question a caller has. Leaving out side effects or failures is how surprises reach production.',
  }),
  stepsEx({
    slug: 'worked-summarize-chunk', title: 'Naming a disguised idiom', skills: ['code-reading'],
    prompt: 'Summarize this function in one sentence.\n\n' + fence(CHUNK_LEGACY),
    steps: [
      { text: 'Find the return: `o`, an array that receives `t` arrays. So the output is an array of arrays.',
        question: 'When is `t` pushed onto `o`?', options: ['When it has `n` items, or at the last element', 'After every element', 'Only at the very end, after the loop has finished'], answer: 0 },
      { text: '`t` is flushed when it reaches `n` items or when `i` is the last index. After each flush, `t` restarts as an empty array.',
        question: 'What does `f([1, 2, 3, 4, 5], 2)` return?', options: ['`[[1, 2], [3, 4], [5]]`', '`[[1, 2], [3, 4]]`', '`[[1, 3, 5], [2, 4]]`'], answer: 0 },
      { text: 'The final partial group `[5]` is kept by the "last element" check. This is the well-known **chunk** operation.',
        question: 'What does `f([], 3)` return?', options: ['`[]`', '`[[]]`', 'It throws'], answer: 0 },
      { text: 'The loop body never runs, so `o` stays empty. Summary: *Splits `a` into consecutive groups of `n` items; the last group may be shorter; an empty input gives `[]`.* With the idiom named, the function deserves the name `chunk(items, size)`.' },
    ],
    hints: ['Follow what happens to `t` on each iteration.'],
    explanation: 'Starting from the return value and the condition that guards each push turns twelve lines into one familiar word: chunk. Checking the empty case completes the summary.',
  }),
  spotEx({
    slug: 'spot-doc-mismatch', title: 'The comment says newest',
    prompt: '`latestPosts(posts)` should return the 3 newest posts (largest `publishedAt` first), as its comment promises. It returns the 3 **oldest**. Click the line that causes it.',
    code: code`
      // Returns the 3 most recently published posts, newest first.
      // Drafts (publishedAt === null) are never included.
      function latestPosts(posts) {
        const published = posts.filter((p) => p.publishedAt !== null);
        const sorted = [...published].sort((a, b) => a.publishedAt - b.publishedAt);
        return sorted.slice(0, 3);
      }`,
    bugLines: [5],
    hints: ['Does `a - b` sort ascending or descending?'],
    explanation: 'The comparator `a - b` sorts ascending, oldest first, so `slice(0, 3)` takes the oldest posts. Line 5 should use `b.publishedAt - a.publishedAt`. Comparing a summary comment against the code is a quick way to find bugs.',
    skills: ['debugging', 'code-reading'],
  }),
  parsonsEx({
    slug: 'parsons-unique-emails', title: 'The clear version',
    prompt: 'Arrange the lines into `uniqueEmails(list)`: trim and lowercase every entry, keep only values with an `@` after the first character, and return the unique values in first-seen order.',
    lines: [
      'function uniqueEmails(list) {',
      '  const normalized = list.map((e) => String(e).trim().toLowerCase());',
      "  const valid = normalized.filter((e) => e.indexOf('@') > 0);",
      '  return [...new Set(valid)];',
      '}',
    ],
    distractors: ["  const valid = normalized.filter((e) => e.includes('@'));"],
    hints: ['`"@x.test"` must be rejected.'],
    explanation: 'Normalize first so that duplicates differing only in case or spaces collapse. A `Set` keeps insertion order, so spreading it gives first-seen order. The distractor accepts a leading `@`, which the original rejects with `indexOf("@") < 1`.',
    skills: ['data-transformation'],
  }),
  matchEx({
    slug: 'match-idioms', title: 'Idioms in disguise',
    prompt: 'Match each snippet with the idiom it implements.',
    pairs: [
      ['`Object.keys(o).length === 0`', 'Checks for an empty object'],
      ['`arr.filter((x, i) => arr.indexOf(x) === i)`', 'Removes duplicates, keeping first occurrences'],
      ['`x !== x`', 'Detects NaN'],
      ['`!!value`', 'Converts a value to a boolean'],
      ['`((n % m) + m) % m`', 'Remainder that is never negative'],
      ['`Math.min(Math.max(v, lo), hi)`', 'Limits a value to a range'],
    ],
    hints: ['Try each snippet on a small example, such as `n = -1, m = 5`.'],
    explanation: 'Each snippet is a common idiom written in a compact or old-fashioned way. Recognizing them lets you summarize a line in one word and move on.',
  }),
  writtenEx({
    slug: 'write-summary', title: 'Write the doc comment', difficulty: 2,
    prompt: 'Write a doc comment (3-6 sentences) for this function that a caller could rely on without reading the body. Cover what it takes, what it returns, its side effects, and its edge cases.\n\n' + fence(code`
      const hits = new Map();

      function allow(key, now, limit = 5, windowMs = 60000) {
        const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
        if (list.length >= limit) {
          hits.set(key, list);
          return false;
        }
        list.push(now);
        hits.set(key, list);
        return true;
      }
    `),
    starter: '/**\n *\n */',
    solution: '/**\n * Sliding-window rate limiter. Returns true when a request for `key` at time `now` (ms) is allowed,\n * meaning fewer than `limit` allowed requests (default 5) for that key fall within the last `windowMs`\n * milliseconds (default 60000); otherwise returns false.\n * Side effect: records allowed request times in the module-level `hits` map and prunes expired times on every call.\n * Rejected requests are not recorded, so they do not extend a block. Keys are independent.\n * A request exactly `windowMs` after an earlier one no longer counts that earlier one (strict `<`).\n * Memory grows with the number of distinct keys, which are never deleted.\n */',
    rubric: [
      { id: 'returns', label: 'States the return value: true when allowed, false when the limit is reached within the window.' },
      { id: 'defaults', label: 'Mentions the defaults (5 requests per 60000 ms) and that times are in milliseconds.' },
      { id: 'side-effect', label: 'Names the side effect: it stores timestamps in shared module state and prunes old ones.' },
      { id: 'rejected-not-recorded', label: 'Notes that rejected calls are not recorded.' },
      { id: 'edge', label: 'Mentions at least one edge case: the strict `<` window boundary, per-key independence, or keys never being removed.' },
    ],
    hints: ['Read the two return statements first, then everything that touches `hits`.'],
    explanation: 'A good doc comment answers caller questions: what does true mean, what are the defaults, and what state does it keep? The quirks (rejected calls not counted, keys never evicted) are exactly the details a caller would otherwise learn the hard way.',
    skills: ['code-reading'],
  }),
  fnEx({
    slug: 'untangle-chunk', title: 'Write the chunk function',
    prompt: 'Export `chunk(items, size)` that behaves exactly like this legacy function, written clearly.\n\n' + fence(CHUNK_LEGACY),
    fn: 'chunk',
    cases: casesFrom(load(CHUNK_LEGACY, 'f'), [[[1, 2, 3, 4, 5], 2], [['a', 'b', 'c'], 3], [[1, 2, 3], 5], [[], 3], [[1, 2, 3, 4], 1]]),
    starter: S('chunk(items, size)'),
    solution: code`
      export function chunk(items, size) {
        const groups = [];
        for (let i = 0; i < items.length; i += size) {
          groups.push(items.slice(i, i + size));
        }
        return groups;
      }
    `,
    hints: ['Step the index by `size` and slice.', "`for (let i = 0; i < items.length; i += size) groups.push(items.slice(i, i + size))` gives full groups and a shorter last one, and `[]` for an empty array, which is what the legacy loop does."],
    explanation: 'Once the idiom is named, the clear version steps through the array `size` at a time. `slice` handles the short final group automatically, which replaces the legacy "or last index" check.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'untangle-emails', title: 'Write the email cleaner',
    prompt: 'Export `uniqueEmails(list)` with exactly the behavior of the legacy function from the lesson:\n\n' + fence(EMAILS_LEGACY),
    fn: 'uniqueEmails',
    cases: casesFrom(load(EMAILS_LEGACY, 'clean'), [
      [[' Ana@X.test', 'ana@x.test', 'ben@x.test ']],
      [['@nouser.test', 'no-at-sign', 'cy@x.test', 'CY@X.TEST']],
      [[42, 'a@b', null]],
      [[]],
    ]),
    starter: S('uniqueEmails(list)'),
    solution: code`
      export function uniqueEmails(list) {
        const normalized = list.map((e) => String(e).trim().toLowerCase());
        return [...new Set(normalized.filter((e) => e.indexOf('@') > 0))];
      }
    `,
    hints: ['`String(e)` means numbers and `null` become strings, too.', '`indexOf("@") < 1` rejects both "missing" (-1) and "first character" (0).'],
    explanation: 'Normalize, filter, dedupe: three named steps replace the hand-rolled lookup object. `String(null)` is `"null"`, which has no `@`, so it is dropped, exactly like the original.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'untangle-progress', title: 'Write the progress label',
    prompt: 'Export `progressLabel(done, total)` that matches this legacy function, including its edge cases.\n\n' + fence(PCT_LEGACY),
    fn: 'progressLabel',
    cases: casesFrom(load(PCT_LEGACY, 'pct'), [[3, 4], [5, 4], [-1, 4], [0, 0], [1, 3], [2, 3], [7, null]]),
    starter: S('progressLabel(done, total)'),
    solution: code`
      export function progressLabel(done, total) {
        if (!total) return '0%';
        const percent = Math.min(100, Math.max(0, (done / total) * 100));
        return Math.round(percent) + '%';
      }
    `,
    hints: ['`if (total)` is false for 0, null, and undefined.', 'The nested if/else is a clamp to the range 0-100.'],
    explanation: 'The legacy branches hide two idioms: a falsy guard for a missing total and a clamp. Naming them makes the function three lines long. Rounding happens after clamping in both versions, so `5/4` becomes `100%`, not `125%`.',
  }),
  fnEx({
    slug: 'untangle-tags', title: 'Write the tag index',
    prompt: 'Export `postsByTag(posts)` that matches this legacy function. Posts look like `{ id, tags }`, and `tags` may be missing.\n\n' + fence(TAGS_LEGACY),
    fn: 'postsByTag',
    cases: casesFrom(load(TAGS_LEGACY, 'idx'), [
      [[{ id: 1, tags: ['js', 'node'] }, { id: 2, tags: ['js'] }, { id: 3 }]],
      [[{ id: 7, tags: ['a', 'a'] }, { id: 8, tags: [] }, { id: 7, tags: ['b', 'a'] }]],
      [[]],
    ]),
    starter: S('postsByTag(posts)'),
    solution: code`
      export function postsByTag(posts) {
        const index = {};
        for (const post of posts) {
          for (const tag of post.tags ?? []) {
            index[tag] ??= [];
            if (!index[tag].includes(post.id)) index[tag].push(post.id);
          }
        }
        return index;
      }
    `,
    hints: ['It is a group-by from tag to post ids.', 'Each id appears at most once per tag.'],
    explanation: 'This is an inverted index: tag → post ids, without duplicates. `??=` replaces the `hasOwnProperty` dance and `includes` replaces `indexOf(...) === -1`. A post that repeats a tag, or appears twice, still contributes its id once.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'untangle-title-case', title: 'Write the title-caser',
    prompt: 'Export `titleCase(text)` that matches this legacy function. Read it carefully: what happens to repeated spaces?\n\n' + fence(TITLE_LEGACY),
    fn: 'titleCase',
    cases: casesFrom(load(TITLE_LEGACY, 'q'), [['hello world'], ['  the   QUICK fox '], ['a'], [''], ['mIxEd cAsE']]),
    starter: S('titleCase(text)'),
    solution: code`
      export function titleCase(text) {
        return text
          .split(' ')
          .filter((word) => word !== '')
          .map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase())
          .join(' ');
      }
    `,
    hints: ['Splitting `"a  b"` on one space gives an empty string between the words.', 'The `r !== ""` check means no leading space and single spaces between words.'],
    explanation: 'The `while` loop is `split`, `filter` out empty words, `map` to capitalized words, and `join` with single spaces. The side effect of skipping empty words is that runs of spaces collapse and leading or trailing spaces disappear, which a summary should mention.',
  }),
  fnEx({
    slug: 'untangle-query', title: 'Write the query-string parser',
    prompt: 'Export `parseQuery(text)` that behaves exactly like this legacy parser, written clearly. Summarize it first: what happens to repeated keys, to a key with no `=`, and to a value that itself contains `=`?\n\n' + fence(QUERY_LEGACY),
    fn: 'parseQuery',
    cases: casesFrom(load(QUERY_LEGACY, 'pq'), [
      ['?q=red%20shoes&page=2'],
      ['tag=a&tag=b&tag=c&x=1'],
      ['flag&empty=&token=abc=='],
      ['a=1&&b=2&a=3'],
      [''],
      ['?'],
      ['name=Ana+Lee'],
    ]),
    starter: S('parseQuery(text)'),
    solution: code`
      export function parseQuery(text) {
        const result = {};
        if (!text) return result;
        const query = text.startsWith('?') ? text.slice(1) : text;
        for (const pair of query.split('&')) {
          if (pair === '') continue;
          const [rawKey, ...rest] = pair.split('=');
          const key = decodeURIComponent(rawKey);
          const value = rest.length ? decodeURIComponent(rest.join('=')) : '';
          if (!(key in result)) result[key] = value;
          else if (Array.isArray(result[key])) result[key].push(value);
          else result[key] = [result[key], value];
        }
        return result;
      }
    `,
    hints: ['A key seen once holds a string; seen again, it becomes an array of all its values.', 'Everything after the first `=` is the value, so `token=abc==` keeps `abc==`.', '`decodeURIComponent` does not turn `+` into a space.'],
    explanation: 'Summary: strips a leading `?`, skips empty pairs, decodes keys and values, treats a bare key as an empty string, keeps `=` signs inside values, and collects repeated keys into arrays. The `+` quirk is worth a note in the summary: form-encoded spaces stay as `+`, which callers may not expect.',
    skills: ['code-reading'],
  }),
  fnEx({
    slug: 'untangle-shipping-quote', title: 'Challenge: untangle a shipping quote', difficulty: 3,
    prompt: 'This legacy quote engine is called on every checkout. Orders look like `{ zone, flags, items: [{ kind, grams, qty }] }`.\n\n' + fence(QUOTE_LEGACY) + '\n\nExport `quoteShipping(order)` with identical results, written as named steps (for example: weigh the order, pick a base rate, add weight surcharges, apply flags). Watch the details: unknown zones, how `flags` is matched, and when the order of rules matters.',
    fn: 'quoteShipping',
    cases: casesFrom(load(QUOTE_LEGACY, 'quote'), [
      [{ zone: 'local', items: [{ grams: 300, qty: 2 }] }],
      [{ zone: 'domestic', flags: 'express', items: [{ grams: 1200, qty: 1 }, { kind: 'gift-card', grams: 5000 }] }],
      [{ zone: 'intl', flags: 'member', items: [{ grams: 2600 }] }],
      [{ zone: 'domestic', flags: 'express,member', items: [{ grams: 3000, qty: 2 }] }],
      [{ zone: 'domestic', flags: 'member', items: [{ grams: 100 }] }],
      [{ zone: 'moon', items: [{ grams: 10 }] }],
      [{ zone: 'local', flags: 'express', items: [{ kind: 'gift-card', grams: 20, qty: 3 }] }],
      [{ zone: 'local', items: [{ grams: 1001 }] }],
    ]),
    starter: S('quoteShipping(order)'),
    solution: code`
      const BASE = { local: 400, domestic: 700 };

      function weigh(items) {
        return items
          .filter((item) => item.kind !== 'gift-card')
          .reduce((grams, item) => grams + (item.grams || 0) * (item.qty || 1), 0);
      }

      function surcharge(grams, zone) {
        if (grams <= 1000) return 0;
        const steps = Math.ceil((grams - 1000) / 500);
        return steps * (zone === 'local' ? 100 : 250);
      }

      export function quoteShipping(order) {
        const flags = order.flags || '';
        const grams = weigh(order.items);
        let cents = (BASE[order.zone] ?? 2000) + surcharge(grams, order.zone);
        if (flags.includes('express')) cents *= 2;
        if (flags.includes('member') && order.zone !== 'intl') cents = cents > 1500 ? cents - 500 : 0;
        if (grams === 0) cents = 0;
        return { cents, label: cents === 0 ? 'Free' : '$' + (cents / 100).toFixed(2) };
      }
    `,
    hints: ['Any zone other than local or domestic costs 2000, including unknown ones.', 'Express doubles **before** the member discount, so the order of those two lines matters.', 'An order whose only items are gift cards weighs 0 and is free, whatever the flags say.'],
    explanation: 'Splitting the engine into `weigh`, `surcharge`, and the flag rules turns 20 dense lines into steps you can test alone. The traps are all things a careful read reveals: unknown zones fall into the international price, flags are matched by substring, express is applied before the member rule, and the zero-weight rule runs last and overrides everything.',
    skills: ['code-reading'],
  }),
  fnEx({
    slug: 'untangle-late-fee', title: 'Untangle a late fee',
    reviewOf: ref(M, 'summarize-function', 'untangle-shipping-quote'),
    prompt: 'Summarize this legacy rule, then export `lateFee(daysLate, amountCents)` with identical results.\n\n' + fence(FEE_LEGACY),
    fn: 'lateFee',
    cases: casesFrom(load(FEE_LEGACY, 'fee'), [[0, 10000], [5, 10000], [6, 10000], [30, 10001], [31, 10000], [45, 2000], [-3, 5000], [400, 3000]]),
    starter: S('lateFee(daysLate, amountCents)'),
    solution: code`
      export function lateFee(daysLate, amountCents) {
        if (daysLate <= 5) return 0; // grace period (also covers early or on-time payment)
        let fee = Math.round(amountCents * 0.05);
        if (daysLate > 30) fee += (daysLate - 30) * 100;
        return Math.min(fee, amountCents);
      }
    `,
    hints: ['Up to 5 days late is free. Then 5% of the amount, plus $1 per day after day 30.', 'The fee is capped at the amount itself.'],
    explanation: 'Summary: no fee for a grace period of 5 days, then a 5% fee, plus 100 cents per day after day 30, never more than the amount. With that sentence written down, the nested `if` collapses into a guard, a base fee, a surcharge, and a cap.',
    skills: ['code-reading'],
  }),
]);

// ---------- Lesson 2: invariants and contracts ----------

function addIntervalRef(intervals, [s, e]) {
  const out = [];
  let ns = s, ne = e, placed = false;
  for (const [a, b] of intervals) {
    if (b < ns) out.push([a, b]);
    else if (a > ne) { if (!placed) { out.push([ns, ne]); placed = true; } out.push([a, b]); }
    else { ns = Math.min(ns, a); ne = Math.max(ne, b); }
  }
  if (!placed) out.push([ns, ne]);
  return out;
}
function intervalProblemsRef(list) {
  const problems = [];
  list.forEach(([a, b], i) => {
    if (a > b) problems.push('bad interval at ' + i);
    if (i > 0) {
      const [pa, pb] = list[i - 1];
      if (a < pa) problems.push('unsorted at ' + i);
      else if (a <= pb) problems.push('overlap at ' + i);
    }
  });
  return problems;
}

const SORTED_STARTER = code`
  // Invariant: this.items is always sorted ascending.
  export class SortedList {
    constructor() {
      this.items = [];
    }

    add(value) {
      this.items.push(value);
      return this;
    }

    has(value) {
      let lo = 0;
      let hi = this.items.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (this.items[mid] === value) return true;
        if (this.items[mid] < value) lo = mid + 1;
        else hi = mid - 1;
      }
      return false;
    }

    min() {
      return this.items[0];
    }
  }
`;

const SPLIT_STARTER = code`
  /**
   * splitBill(totalCents, people)
   * Pre:  totalCents is a non-negative integer; people is an integer >= 1.
   *       Otherwise throw TypeError (not integers) or RangeError (out of range).
   * Post: returns an array of length people whose parts sum to totalCents,
   *       differ by at most 1 cent, and are in non-increasing order.
   */
  export function splitBill(totalCents, people) {
    const share = Math.floor(totalCents / people);
    return new Array(people).fill(share);
  }
`;

const invariants = lesson('invariants', 'Invariants and Contracts', `
## What must always be true

A function's **contract** is the deal it offers its callers:

- **Preconditions**: what must be true of the inputs before the call (\`nums\` is non-empty).
- **Postconditions**: what the function guarantees afterward (the result is sorted, the parts sum to the total).
- **Invariants**: facts that stay true across every operation on a data structure or every iteration of a loop (the list is always sorted; the balance always equals the sum of the ledger entries).

Most code never writes these down. Reading well means **recovering** them: from guard clauses, from assertions, from the way other code relies on the data, and from tests. Once you know an invariant, you can check any change against it in seconds: "does this new method keep the list sorted?"

### Worked example: a loop invariant

~~~js
function lowerBound(arr, target) {   // arr is sorted ascending (precondition)
  let lo = 0, hi = arr.length;
  // invariant: every index < lo holds a value < target,
  //            every index >= hi holds a value >= target
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] < target) lo = mid + 1;   // arr[mid] < target, so mid joins the "< target" side
    else hi = mid;                         // arr[mid] >= target, so mid joins the ">= target" side
  }
  return lo;                               // lo === hi: the first index whose value is >= target
}
~~~

Line 2 makes the invariant true trivially: nothing is below \`lo = 0\` and nothing is at or above \`hi = arr.length\`. Each branch moves one boundary while keeping the invariant. When the loop ends, \`lo === hi\`, so the invariant itself says that \`lo\` is the insertion point. You did not need to trace a single example to trust it.

### Common mistakes

- Reading a method in isolation and missing the invariant that every other method relies on (a \`push\` into a list that \`has\` binary-searches).
- Confusing a precondition with a validation: a precondition is the caller's job unless the function checks and throws.
- Checking only the happy path. Invariants are usually broken at the edges: empty structures, duplicates, the last element.
`, [
  quiz({
    slug: 'quiz-precondition', title: 'What must the caller guarantee?',
    prompt: 'What precondition does this function rely on but never check?\n\n' + fence(code`
      function averageRating(reviews) {
        const total = reviews.reduce((sum, r) => sum + r.stars, 0);
        return Math.round((total / reviews.length) * 10) / 10;
      }
    `),
    options: ['`reviews` is non-empty; otherwise it returns NaN', '`reviews` is sorted by stars, so the average is taken in order', 'Every review has a unique id', 'The result is between 1 and 5'],
    answer: 0,
    hints: ['What is `0 / 0`?'],
    explanation: 'With an empty array, `total` is 0 and `reviews.length` is 0, so the division gives `NaN`. The function silently assumes at least one review. A caller who does not know this will display "NaN stars". The last option is a postcondition, not a precondition.',
  }),
  flashcard({
    slug: 'card-invariant',
    front: 'What is an invariant, and how is it different from a postcondition?',
    back: 'An invariant is a fact that stays true across **every** operation (each method of a structure, each loop iteration). A postcondition is what **one** function guarantees when it returns.',
    explanation: 'Knowing a structure\'s invariant lets you review any of its methods quickly: each one must preserve it.',
  }),
  quiz({
    slug: 'quiz-loop-invariant', title: 'State the loop invariant', difficulty: 2,
    prompt: 'In the lesson\'s `lowerBound`, which statement stays true before every iteration?',
    options: [
      'Every index below `lo` holds a value < target, and every index at or above `hi` holds a value >= target',
      '`arr[lo] === target`',
      '`hi - lo` is always even',
      '`mid` is always the index of the target',
    ],
    answer: 0,
    hints: ['Check that the statement holds at the start (`lo = 0`, `hi = arr.length`) and that both branches keep it.'],
    explanation: 'The invariant partitions the array into "known smaller", "unknown", and "known not smaller". It holds trivially at the start and each branch shrinks the unknown middle while keeping it, so when `lo === hi` the answer follows directly.',
    skills: ['code-reading'],
  }),
  stepsEx({
    slug: 'worked-ledger-invariant', title: 'Which method breaks the invariant?', skills: ['code-reading'],
    prompt: 'An account must always satisfy: `balance === sum of entries` and `balance >= 0`. Read the methods.\n\n' + fence(code`
      class Account {
        constructor() { this.entries = []; this.balance = 0; }
        deposit(cents) { this.entries.push(cents); this.balance += cents; }
        withdraw(cents) {
          if (cents > this.balance) throw new Error('insufficient funds');
          this.entries.push(-cents);
          this.balance -= cents;
        }
        refund(cents) {
          this.entries.push(cents);
          this.balance += cents;
          this.balance += cents;
        }
      }
    `),
    steps: [
      { text: 'Check each method against the invariant. The constructor starts with no entries and a balance of 0: the sum of no entries is 0, so it holds.',
        question: 'Does `deposit` keep `balance === sum(entries)`?', options: ['Yes, it adds the same amount to both', 'No, it only updates the balance'], answer: 0 },
      { text: '`deposit` adds `cents` to both sides, so equality holds. `withdraw` pushes `-cents` and subtracts `cents`; the guard also keeps the balance non-negative.',
        question: 'What does `refund(100)` do to the two sides?', options: ['Entries grow by 100, balance by 200', 'Both grow by 100', 'Both shrink by 100'], answer: 0 },
      { text: 'The balance is increased twice, so after one refund the balance is 100 more than the sum of entries. The invariant is broken, and every later report that recomputes from entries will disagree with the stored balance.',
        question: 'Which test would catch this immediately?', options: ['After each operation, assert balance equals the sum of entries', 'Assert that deposit returns undefined', 'Assert that withdraw throws on overdraft, in a separate test per amount'], answer: 0 },
      { text: 'An invariant check after every operation pinpoints the first method that breaks it. Fix: delete the duplicated `this.balance += cents;` in `refund`. Reading against an invariant found the bug without running anything.' },
    ],
    hints: ['For each method, compare what happens to `entries` with what happens to `balance`.'],
    explanation: 'An invariant turns review into a checklist: for each method, does it preserve the rule? Only `refund` changes the two sides by different amounts. Asserting the invariant after every operation in tests catches this kind of bug at its source.',
  }),
  spotEx({
    slug: 'spot-sorted-insert', title: 'Values go missing',
    prompt: 'After `list.add(5).add(1).add(3)`, `list.has(1)` returns `false` and `list.min()` returns `5`. The class comment says `items` is always sorted. Click the line that breaks the invariant.',
    code: code`
      class SortedList {
        constructor() { this.items = []; }
        add(value) {
          this.items.push(value);
          return this;
        }
        has(value) {
          let lo = 0, hi = this.items.length - 1;
          while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            if (this.items[mid] === value) return true;
            if (this.items[mid] < value) lo = mid + 1;
            else hi = mid - 1;
          }
          return false;
        }
        min() { return this.items[0]; }
      }`,
    bugLines: [4],
    hints: ['`has` and `min` are correct only if the array is sorted. Which method can make it unsorted?'],
    explanation: 'The failures show up in `has` and `min`, but both are correct for a sorted array. Line 4 appends without keeping order, so `items` becomes `[5, 1, 3]`. `add` must insert at the right position.',
    skills: ['debugging', 'code-reading'],
  }),
  matchEx({
    slug: 'match-contract-terms', title: 'Contract vocabulary',
    prompt: 'Match each term with its meaning.',
    pairs: [
      ['Precondition', 'Must be true of the inputs before the call'],
      ['Postcondition', 'Guaranteed to be true when the call returns'],
      ['Invariant', 'Stays true across every operation or iteration'],
      ['Side effect', 'A change visible outside the function'],
      ['Idempotent', 'Calling it twice has the same effect as calling it once'],
    ],
    hints: ['"Pre" is before, "post" is after.'],
    explanation: 'These five words describe almost every promise a function makes. When you summarize a function, try to state each of them.',
  }),
  parsonsEx({
    slug: 'parsons-lower-bound', title: 'Binary search by its invariant',
    prompt: 'Arrange the lines into `lowerBound(arr, target)`, which returns the first index whose value is `>= target` in a sorted array (or `arr.length`). Keep the lesson\'s invariant in mind.',
    lines: [
      'function lowerBound(arr, target) {',
      '  let lo = 0, hi = arr.length;',
      '  while (lo < hi) {',
      '    const mid = (lo + hi) >> 1;',
      '    if (arr[mid] < target) lo = mid + 1;',
      '    else hi = mid;',
      '  }',
      '  return lo;',
      '}',
    ],
    distractors: ['  while (lo <= hi) {'],
    hints: ['When `lo === hi`, the unknown region is empty.'],
    explanation: 'The invariant says indexes below `lo` are smaller and indexes from `hi` up are not. With `hi = arr.length` (exclusive), the loop must stop when `lo === hi`. The `<=` distractor would loop forever, because `hi = mid` stops changing once `lo === hi`.',
  }),
  fnEx({
    slug: 'count-in-range', title: 'Count values in a range',
    prompt: 'Export `countInRange(sorted, min, max)`: how many values `v` in the ascending array `sorted` satisfy `min <= v <= max`. The array may contain duplicates. Use two binary searches (a lower bound for `min` and the first index greater than `max`) rather than scanning.',
    fn: 'countInRange',
    cases: [
      { args: [[1, 3, 3, 5, 8, 13], 3, 8], expect: 4 },
      { args: [[1, 3, 3, 5, 8, 13], 4, 4], expect: 0 },
      { args: [[2, 2, 2], 2, 2], expect: 3 },
      { args: [[], 0, 10], expect: 0 },
      { args: [[1, 2, 3], 5, 1], expect: 0 },
      { args: [[-5, 0, 5, 10], -100, 100], expect: 4 },
    ],
    starter: S('countInRange(sorted, min, max)'),
    solution: code`
      function firstIndex(arr, pred) {
        let lo = 0, hi = arr.length; // invariant: !pred below lo, pred at or above hi
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (pred(arr[mid])) hi = mid;
          else lo = mid + 1;
        }
        return lo;
      }

      export function countInRange(sorted, min, max) {
        const start = firstIndex(sorted, (v) => v >= min);
        const end = firstIndex(sorted, (v) => v > max);
        return Math.max(0, end - start);
      }
    `,
    hints: ['Both searches are "first index where a condition becomes true".', 'If `min > max`, the end can come before the start; clamp the result at 0.'],
    explanation: 'One generic "first index where pred is true" search, justified by its invariant, answers both boundaries. The count is the distance between them. Writing the invariant as a comment is what makes the search trustworthy at a glance.',
  }),
  codeEx({
    slug: 'cart-violations', title: 'Check a cart against its invariants',
    prompt: 'A cart object must satisfy these invariants. Export `cartViolations(cart)` that returns an array of messages, checked in this order:\n\n1. every item `id` is unique → `"duplicate id <id>"` (once per repeated id, at its second occurrence)\n2. every `qty` is a positive integer → `"bad qty for <id>"`\n3. `cart.subtotal` equals the sum of `qty * price` → `"subtotal mismatch"`\n4. `cart.discount` is between 0 and `cart.subtotal` → `"bad discount"`\n5. `cart.total === cart.subtotal - cart.discount` → `"total mismatch"`\n\nReturn `[]` for a valid cart.',
    starter: S('cartViolations(cart)'),
    solution: code`
      export function cartViolations(cart) {
        const problems = [];
        const seen = new Set();
        const reported = new Set();
        for (const item of cart.items) {
          if (seen.has(item.id) && !reported.has(item.id)) {
            problems.push('duplicate id ' + item.id);
            reported.add(item.id);
          }
          seen.add(item.id);
        }
        for (const item of cart.items) {
          if (!Number.isInteger(item.qty) || item.qty < 1) problems.push('bad qty for ' + item.id);
        }
        const sum = cart.items.reduce((s, item) => s + item.qty * item.price, 0);
        if (cart.subtotal !== sum) problems.push('subtotal mismatch');
        if (cart.discount < 0 || cart.discount > cart.subtotal) problems.push('bad discount');
        if (cart.total !== cart.subtotal - cart.discount) problems.push('total mismatch');
        return problems;
      }
    `,
    tests: [
      t('a valid cart', `${has('cartViolations')}
        const cart = { items: [{ id: 'a', qty: 2, price: 500 }, { id: 'b', qty: 1, price: 250 }], subtotal: 1250, discount: 250, total: 1000 };
        assert.deepStrictEqual(mod.cartViolations(cart), []);`),
      t('duplicates and bad quantities', `${has('cartViolations')}
        const cart = { items: [{ id: 'a', qty: 1, price: 100 }, { id: 'a', qty: 0, price: 100 }, { id: 'b', qty: 1.5, price: 100 }, { id: 'a', qty: 1, price: 100 }], subtotal: 350, discount: 0, total: 350 };
        assert.deepStrictEqual(mod.cartViolations(cart), ['duplicate id a', 'bad qty for a', 'bad qty for b']);`),
      t('money invariants', `${has('cartViolations')}
        const cart = { items: [{ id: 'a', qty: 2, price: 500 }], subtotal: 900, discount: 1000, total: 0 };
        assert.deepStrictEqual(mod.cartViolations(cart), ['subtotal mismatch', 'bad discount', 'total mismatch']);
        const neg = { items: [], subtotal: 0, discount: -5, total: 5 };
        assert.deepStrictEqual(mod.cartViolations(neg), ['bad discount']);`),
    ],
    hints: ['Use a `Set` of seen ids and another of already-reported ids.', '`Number.isInteger(1.5)` is false; check positivity separately.'],
    explanation: 'Writing invariants as an executable checker turns "the cart looks wrong" into a precise list. Running such a checker after every cart operation in tests catches the first operation that breaks a rule, like the refund bug in the worked example.',
    skills: ['crud-validation'],
  }),
  codeEx({
    slug: 'fix-sorted-list', title: 'Restore the sorted invariant',
    prompt: 'This class has the bug from the spot-the-bug exercise. Fix `add` so `items` stays sorted ascending after every call (duplicates allowed). Do not change `has` or `min`: they are correct for a sorted array.',
    starter: SORTED_STARTER,
    solution: code`
      // Invariant: this.items is always sorted ascending.
      export class SortedList {
        constructor() {
          this.items = [];
        }

        add(value) {
          let lo = 0;
          let hi = this.items.length;
          while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (this.items[mid] < value) lo = mid + 1;
            else hi = mid;
          }
          this.items.splice(lo, 0, value);
          return this;
        }

        has(value) {
          let lo = 0;
          let hi = this.items.length - 1;
          while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            if (this.items[mid] === value) return true;
            if (this.items[mid] < value) lo = mid + 1;
            else hi = mid - 1;
          }
          return false;
        }

        min() {
          return this.items[0];
        }
      }
    `,
    tests: [
      t('items stay sorted', `${has('SortedList')}
        const list = new mod.SortedList();
        list.add(5).add(1).add(3).add(3).add(-2);
        assert.deepStrictEqual(list.items, [-2, 1, 3, 3, 5]);`),
      t('has and min work after unsorted inserts', `${has('SortedList')}
        const list = new mod.SortedList();
        for (const v of [9, 4, 7, 1, 8]) list.add(v);
        assert.equal(list.has(1), true);
        assert.equal(list.has(7), true);
        assert.equal(list.has(6), false);
        assert.equal(list.min(), 1);`),
      t('the invariant holds after every add', `${has('SortedList')}
        const list = new mod.SortedList();
        for (const v of [3, 1, 4, 1, 5, 9, 2, 6]) {
          list.add(v);
          const copy = [...list.items].sort((a, b) => a - b);
          assert.deepStrictEqual(list.items, copy);
        }`),
    ],
    hints: ['Find the insertion point with a lower-bound search.', '`splice(index, 0, value)` inserts without removing anything.'],
    explanation: 'Every method relies on the sorted invariant, so the one method that adds data must preserve it. Inserting at the lower bound keeps order in O(log n) comparisons. Sorting the whole array after each push also works, but it hides the intent and costs more.',
  }),
  codeEx({
    slug: 'honor-split-contract', title: 'Make the code honor its contract',
    prompt: 'The doc comment states the contract, but the code breaks it: it never validates, and its parts do not always sum to the total. Make `splitBill` honor every pre- and postcondition in the comment. For example, `splitBill(1000, 3)` must return `[334, 333, 333]`.',
    starter: SPLIT_STARTER,
    solution: code`
      /**
       * splitBill(totalCents, people)
       * Pre:  totalCents is a non-negative integer; people is an integer >= 1.
       *       Otherwise throw TypeError (not integers) or RangeError (out of range).
       * Post: returns an array of length people whose parts sum to totalCents,
       *       differ by at most 1 cent, and are in non-increasing order.
       */
      export function splitBill(totalCents, people) {
        if (!Number.isInteger(totalCents) || !Number.isInteger(people)) throw new TypeError('totalCents and people must be integers');
        if (totalCents < 0 || people < 1) throw new RangeError('totalCents must be >= 0 and people >= 1');
        const share = Math.floor(totalCents / people);
        const remainder = totalCents % people;
        return Array.from({ length: people }, (_, i) => (i < remainder ? share + 1 : share));
      }
    `,
    tests: [
      t('parts sum to the total', `${has('splitBill')}
        assert.deepStrictEqual(mod.splitBill(1000, 3), [334, 333, 333]);
        assert.deepStrictEqual(mod.splitBill(10, 4), [3, 3, 2, 2]);
        assert.deepStrictEqual(mod.splitBill(0, 2), [0, 0]);
        assert.deepStrictEqual(mod.splitBill(7, 1), [7]);`),
      t('postconditions hold for many inputs', `${has('splitBill')}
        for (let total = 0; total < 60; total += 7) {
          for (let people = 1; people <= 6; people++) {
            const parts = mod.splitBill(total, people);
            assert.equal(parts.length, people);
            assert.equal(parts.reduce((a, b) => a + b, 0), total);
            assert.ok(Math.max(...parts) - Math.min(...parts) <= 1);
            for (let i = 1; i < parts.length; i++) assert.ok(parts[i] <= parts[i - 1]);
          }
        }`),
      t('preconditions are enforced', `${has('splitBill')}
        assert.throws(() => mod.splitBill(10.5, 2), TypeError);
        assert.throws(() => mod.splitBill(10, '2'), TypeError);
        assert.throws(() => mod.splitBill(-1, 2), RangeError);
        assert.throws(() => mod.splitBill(10, 0), RangeError);`),
    ],
    hints: ['Check types first (TypeError), then ranges (RangeError).', 'The remainder `totalCents % people` tells you how many people pay one extra cent.'],
    explanation: 'The contract was written down but never enforced. Guards make the preconditions real, and giving the remainder to the first people makes all three postconditions hold: the sum is exact, the parts differ by at most one, and larger parts come first. The property-style test checks the postconditions over many inputs instead of a few examples.',
    skills: ['crud-validation'],
  }),
  fnEx({
    slug: 'is-min-heap', title: 'Check a heap invariant',
    prompt: 'A binary min-heap stored in an array has one invariant: every element is `<=` its children, which live at indexes `2i + 1` and `2i + 2`. Export `isMinHeap(arr)` returning whether the invariant holds.',
    fn: 'isMinHeap',
    cases: [
      { args: [[1, 3, 2, 7, 4, 5]], expect: true },
      { args: [[1, 3, 2, 0]], expect: false },
      { args: [[]], expect: true },
      { args: [[5]], expect: true },
      { args: [[2, 2, 2, 3]], expect: true },
      { args: [[1, 2, 3, 4, 5, 2]], expect: false },
    ],
    starter: S('isMinHeap(arr)'),
    solution: code`
      export function isMinHeap(arr) {
        for (let i = 0; i < arr.length; i++) {
          for (const child of [2 * i + 1, 2 * i + 2]) {
            if (child < arr.length && arr[child] < arr[i]) return false;
          }
        }
        return true;
      }
    `,
    hints: ['Check each parent against the children that exist.', "For each index `i`, look at `2 * i + 1` and `2 * i + 2`, skip a child index past the end, and return `false` as soon as a child is smaller than its parent. Empty and one-element arrays are heaps."],
    explanation: 'A heap is defined by its invariant, so checking the invariant is checking the structure. Note that a heap is not a sorted array: `[1, 3, 2]` is a valid heap. Equal values are allowed because the rule is `<=`.',
  }),
  codeEx({
    slug: 'with-invariant', title: 'Enforce an invariant after every method',
    prompt: 'Export `withInvariant(target, check)`. It returns a wrapper object with the same method names as `target` (its own properties and its prototype\'s, excluding `constructor`). Each wrapper method calls the original on `target` with the same arguments, then calls `check(target)`. If `check` returns false, throw `new Error("invariant violated after <methodName>")`. Otherwise return the original method\'s result.',
    starter: S('withInvariant(target, check)'),
    solution: code`
      export function withInvariant(target, check) {
        const names = new Set();
        for (const source of [target, Object.getPrototypeOf(target)]) {
          for (const name of Object.getOwnPropertyNames(source)) {
            if (name !== 'constructor' && typeof target[name] === 'function') names.add(name);
          }
        }
        const wrapper = {};
        for (const name of names) {
          wrapper[name] = (...args) => {
            const result = target[name](...args);
            if (!check(target)) throw new Error('invariant violated after ' + name);
            return result;
          };
        }
        return wrapper;
      }
    `,
    tests: [
      t('passes results through while the invariant holds', `${has('withInvariant')}
        class Account { constructor() { this.entries = []; this.balance = 0; } deposit(c) { this.entries.push(c); this.balance += c; return this.balance; } }
        const acct = new Account();
        const safe = mod.withInvariant(acct, (a) => a.balance === a.entries.reduce((s, x) => s + x, 0));
        assert.equal(safe.deposit(100), 100);
        assert.equal(safe.deposit(50), 150);`),
      t('throws naming the method that broke it', `${has('withInvariant')}
        class Account {
          constructor() { this.entries = []; this.balance = 0; }
          deposit(c) { this.entries.push(c); this.balance += c; }
          refund(c) { this.entries.push(c); this.balance += 2 * c; }
        }
        const safe = mod.withInvariant(new Account(), (a) => a.balance === a.entries.reduce((s, x) => s + x, 0));
        safe.deposit(10);
        assert.throws(() => safe.refund(5), { message: 'invariant violated after refund' });`),
      t('works with plain objects too', `${has('withInvariant')}
        const stack = { items: [], push(x) { this.items.push(x); }, popTwice() { this.items.pop(); return this.items.pop(); } };
        const safe = mod.withInvariant(stack, (s) => s.items.length <= 2);
        safe.push(1); safe.push(2);
        assert.throws(() => safe.push(3), /after push/);
        assert.equal(typeof safe.popTwice, 'function');`),
    ],
    hints: ['Class methods live on the prototype, so collect names from `Object.getPrototypeOf(target)` as well.', 'Call `target[name](...args)` so `this` is the real object.'],
    explanation: 'Wrapping every method with an invariant check is a cheap, powerful debugging tool: the error names the first operation that broke the rule, not the later one that tripped over it. Calling through `target[name]` keeps `this` pointing at the real object.',
    skills: ['higher-order-functions'],
  }),
  fnEx({
    slug: 'add-interval', title: 'Challenge: keep an interval set valid', difficulty: 3,
    prompt: 'A schedule stores busy time as a list of `[start, end]` intervals with this invariant: sorted by start, and no two intervals overlap or touch (`[1, 3]` and `[3, 5]` touch and must be one interval `[1, 5]`; `[1, 3]` and `[4, 5]` are separate). Export `addInterval(intervals, interval)` that returns a **new** valid list including the new interval, merging where needed. Do not mutate the input.',
    fn: 'addInterval',
    cases: casesFrom(addIntervalRef, [
      [[[1, 3], [6, 9]], [2, 5]],
      [[[1, 2], [3, 5], [6, 7], [8, 10], [12, 16]], [4, 8]],
      [[], [5, 7]],
      [[[1, 5]], [6, 8]],
      [[[1, 3]], [3, 4]],
      [[[4, 6], [10, 12]], [0, 1]],
      [[[4, 6], [10, 12]], [13, 20]],
      [[[1, 2], [5, 6]], [0, 10]],
    ]),
    starter: S('addInterval(intervals, interval)'),
    solution: code`
      export function addInterval(intervals, [start, end]) {
        const result = [];
        let i = 0;
        // 1. intervals entirely before the new one
        while (i < intervals.length && intervals[i][1] < start) result.push([...intervals[i++]]);
        // 2. merge everything that overlaps or touches
        while (i < intervals.length && intervals[i][0] <= end) {
          start = Math.min(start, intervals[i][0]);
          end = Math.max(end, intervals[i][1]);
          i++;
        }
        result.push([start, end]);
        // 3. intervals entirely after
        while (i < intervals.length) result.push([...intervals[i++]]);
        return result;
      }
    `,
    hints: ['Because the input is valid, it splits into three runs: before, overlapping, after.', 'An existing interval touches the new one when its end equals the new start, or its start equals the new end. Use `<` and `<=` carefully.', 'Copy the untouched intervals so the result shares no arrays with the input.'],
    explanation: 'Relying on the input invariant (sorted, disjoint) is what makes a single pass possible: everything before, then one merged block, then everything after. The output re-establishes the same invariant, so the function can be called again on its own result. Touching intervals merge because the before-check uses strict `<` and the merge check uses `<=`.',
    skills: ['code-reading'],
  }),
  fnEx({
    slug: 'interval-problems', title: 'Report interval-set violations',
    reviewOf: ref(M, 'invariants', 'add-interval'),
    prompt: 'Export `intervalProblems(list)` that reports how a list of `[start, end]` pairs breaks the interval-set invariant. For each index `i`, in order: if `start > end`, add `"bad interval at i"`. Then, for `i > 0`, compare with the previous interval: if its start is smaller than the previous start, add `"unsorted at i"`; otherwise, if its start is `<=` the previous end (overlap or touch), add `"overlap at i"`.',
    fn: 'intervalProblems',
    cases: casesFrom(intervalProblemsRef, [
      [[[1, 2], [4, 6], [8, 9]]],
      [[[1, 3], [3, 5]]],
      [[[5, 6], [1, 2]]],
      [[[4, 2], [5, 7], [6, 9]]],
      [[]],
    ]),
    starter: S('intervalProblems(list)'),
    solution: code`
      export function intervalProblems(list) {
        const problems = [];
        list.forEach(([start, end], i) => {
          if (start > end) problems.push('bad interval at ' + i);
          if (i === 0) return;
          const [prevStart, prevEnd] = list[i - 1];
          if (start < prevStart) problems.push('unsorted at ' + i);
          else if (start <= prevEnd) problems.push('overlap at ' + i);
        });
        return problems;
      }
    `,
    hints: ['Each interval is checked on its own, then against its neighbor.', 'Touching (start equal to the previous end) counts as an overlap.'],
    explanation: 'An invariant checker is the test-side twin of a function that maintains the invariant. Running it on the output of `addInterval` for many random inputs is a strong test, because it checks the rule itself instead of a handful of hand-computed answers.',
  }),
]);

export default module_(M, 'Summaries and Contracts', [summarize, invariants]);
