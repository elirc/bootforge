import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Debugging Craft course, reviewed through six teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course. **Answer it in your head, or out loud, before you flip.** Pulling the answer out of memory is the exercise. Rereading notes feels productive, but retrieval builds much stronger memories.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong.
- **Got it**: you produced it, with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *What must be true for bisection to work?*

1. Commit to an answer first, for example "the list has to be sorted".
2. Flip: the answer is that the predicate must be **monotonic**: everything before the first bad item is good, and everything from it on is bad.
3. Your answer was close but not the real requirement, so press **Again**. Treat near-misses the same way you would treat a bug report with a vague title: precise matters.

### Common mistakes

- Flipping immediately. If you never commit to an answer, no retrieval happened.
- Rating "Got it" when you only recognized the answer after reading it. Recognition is not recall.
- Skipping cards that feel easy. Quick wins still strengthen the memory, and they take seconds.
`, [
  flashcard({ slug: 'card-loop-steps', front: 'Name the six steps of the scientific debugging loop, in order.', back: 'Observe, reproduce, hypothesize, predict, experiment, conclude (then fix and rerun the repro).', explanation: 'The predict step is the one people skip, and it is what makes an experiment able to prove you wrong.', skills: ['debugging'] }),
  flashcard({ slug: 'card-shotgun', front: 'What is "shotgun debugging", and why does it fail?', back: 'Changing several things at once and rerunning. Even if the bug disappears, you do not know which change fixed it, and the other changes may add new bugs.', explanation: 'Changing one thing per experiment is what lets each result teach you something.' }),
  flashcard({ slug: 'card-one-minimal', front: 'What does it mean for a reduced input to be **1-minimal**?', back: 'It still fails, and removing any single remaining item makes the failure disappear. Every item left is necessary.', explanation: 'Reducers like greedy removal and ddmin guarantee 1-minimality, which is why their output is a trustworthy repro.' }),
  flashcard({ slug: 'card-reading-message', front: "In `Cannot read properties of undefined (reading 'total')`, what was `undefined`?", back: 'The value that `.total` was read **from**, the expression just before `.total`, not `total` itself.', explanation: 'Reading the message precisely tells you which value to trace back, instead of guessing from the error type.' }),
  flashcard({ slug: 'card-top-frame', front: 'Is the top frame of a stack trace always where the bug is?', back: 'No. It is where the error was **created**. The bad value may have been produced by a caller further down the trace.', explanation: 'Walk down the frames to find who created the bad value; the top frame is often just its first victim.' }),
  flashcard({ slug: 'card-structured-logs', front: 'Why log structured fields like `{ msg, orderId, reqId }` instead of sentences?', back: 'Fields can be filtered, counted, and joined across services reliably. A request id lets you pull every line of one request out of millions.', explanation: 'Prose logs only work for grep patterns you guessed in advance.' }),
  flashcard({ slug: 'card-monotonic', front: 'What must be true for bisection to find the first bad item?', back: 'The predicate must be **monotonic**: every item before the first bad one is good, and every item from it on is bad.', explanation: 'Flaky tests and bugs that come and go break monotonicity, which sends bisection into the wrong half.' }),
  flashcard({ slug: 'card-return-await', front: 'Inside `try`, why write `return await fetchIt()` instead of `return fetchIt()`?', back: 'Without `await`, the function leaves the `try` before the promise rejects, so the `catch` never runs. `return await` waits inside the `try`.', explanation: 'This is one of the few places where `return await` changes behavior.', skills: ['async-control-flow', 'error-handling'] }),
  flashcard({ slug: 'card-unhandled', front: 'What does modern Node do with a promise rejection that nothing handles?', back: 'It prints the error and exits the process with a non-zero code (the default since Node 15).', explanation: 'A fire-and-forget async call inside a try/catch is still unhandled, because the try only covers what it awaits.' }),
  flashcard({ slug: 'card-self-total', front: 'In a CPU profile, what is the difference between **self** and **total** time?', back: 'Self time counts samples where the function itself was running (top frame). Total time also includes time spent in functions it called.', explanation: 'High self time marks the code doing the work; high total with low self means look at its callees.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a working solution, scrambled. You put them back in order. It isolates **structure**: what must happen first, what belongs inside a loop or a callback, and when to return. You do not have to recall syntax from scratch.

Some problems include a **distractor**: a plausible line that does not belong. In this course most distractors are real bugs you met in the modules, such as an async callback passed to \`forEach\` or a listener removed with a brand-new arrow function. Spotting them is debugging practice too.

### Worked example

Goal: wrap a callback API in a promise that always settles. Scrambled:

\`\`\`js
      resolve(text);
function readText(readFile, name) {
    });
      if (err) return reject(err);
  return new Promise((resolve, reject) => {
    readFile(name, (err, text) => {
  });
}
\`\`\`

Reasoning: the signature comes first and its closing brace last. The promise wraps the callback call. Inside the callback, the error check must come before \`resolve\`, so a failure rejects instead of falling through. Indentation shows which closing line belongs to which block.

### Common mistakes

- Ignoring indentation, which is a strong hint about nesting.
- Using a distractor because it "also works" for the happy path. Ask what it does on the failure path.
- Placing a check before the value it checks has been computed.
`, [
  parsonsEx({
    slug: 'parsons-lab-still-possible',
    title: 'Rule out hypotheses',
    prompt: 'Arrange `stillPossible(hypotheses, exp, result)`. Keep hypotheses that made no prediction for `exp`, or predicted `result`.',
    lines: [
      'function stillPossible(hypotheses, exp, result) {',
      '  return hypotheses.filter((h) => {',
      '    if (!(exp in h.predicts)) return true;',
      '    return h.predicts[exp] === result;',
      '  });',
      '}',
    ],
    distractors: ['    if (!(exp in h.predicts)) return false;'],
    hints: ['An experiment says nothing about a hypothesis that made no prediction for it.'],
    explanation: 'A hypothesis is only refuted by an experiment it made a prediction about. Hypotheses with no prediction stay in the list; the distractor would throw them out without evidence.',
  }),
  parsonsEx({
    slug: 'parsons-lab-error-chain',
    title: 'Walk the cause chain',
    prompt: 'Arrange `errorChain(err)` so it returns `"Name: message"` for the error and each of its causes.',
    lines: [
      'function errorChain(err) {',
      '  const out = [];',
      '  let current = err;',
      '  while (current instanceof Error) {',
      "    out.push(current.name + ': ' + current.message);",
      '    current = current.cause;',
      '  }',
      '  return out;',
      '}',
    ],
    distractors: ['  const current = err;'],
    hints: ['The loop moves `current` to the next cause, so it must be reassignable.'],
    explanation: 'The loop records the current error, then steps to its `cause`, stopping when there is no further error. The variable is reassigned on every step, so the `const` distractor would throw a TypeError on the first iteration.',
  }),
  parsonsEx({
    slug: 'parsons-lab-bisect',
    title: 'Bisect between known endpoints',
    prompt: 'Arrange `bisect(versions, isBad)`. The first version is known good, the last is known bad; return the first bad version.',
    lines: [
      'function bisect(versions, isBad) {',
      '  let good = 0, bad = versions.length - 1;',
      '  while (bad - good > 1) {',
      '    const mid = Math.floor((good + bad) / 2);',
      '    if (isBad(versions[mid])) bad = mid;',
      '    else good = mid;',
      '  }',
      '  return versions[bad];',
      '}',
    ],
    distractors: ['    const mid = (good + bad) / 2;'],
    hints: ['The loop ends when the good and bad indexes are neighbors.'],
    explanation: 'Each test moves either the good or the bad boundary to the middle, and the loop stops when they are adjacent, so `versions[bad]` is the first bad version. Without `Math.floor` (the distractor), `mid` can be 1.5 and `versions[mid]` is undefined.',
  }),
  parsonsEx({
    slug: 'parsons-lab-save-all',
    title: 'Save one at a time',
    prompt: 'Arrange `saveAll(items, save)` so each save finishes before the next starts and the function resolves with how many were saved.',
    lines: [
      'async function saveAll(items, save) {',
      '  let count = 0;',
      '  for (const item of items) {',
      '    await save(item);',
      '    count++;',
      '  }',
      '  return count;',
      '}',
    ],
    distractors: ['  items.forEach(async (item) => {'],
    hints: ['Which loop actually waits for an `await` inside it?'],
    explanation: '`for...of` with `await` pauses the function on each save, so saves run in order and a rejection stops the loop and reaches the caller. The `forEach` distractor discards the callback promises, so the function would return before anything is saved.',
    skills: ['async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-lab-promise-wrapper',
    title: 'A wrapper that always settles',
    prompt: 'Arrange `readText(readFile, name)` so it resolves with the text or rejects with the read error. It must never hang.',
    lines: [
      'function readText(readFile, name) {',
      '  return new Promise((resolve, reject) => {',
      '    readFile(name, (err, text) => {',
      '      if (err) return reject(err);',
      '      resolve(text);',
      '    });',
      '  });',
      '}',
    ],
    distractors: ['      if (err) return;'],
    hints: ['Every path through the callback must call `resolve` or `reject`.'],
    explanation: 'The error path rejects and returns, and the success path resolves, so every path settles the promise. The distractor returns without settling, which is exactly the silent hang from the async module.',
    skills: ['async-control-flow', 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-lab-listener',
    title: 'Mount without leaking',
    prompt: 'Arrange `mountWidget(bus, render)` so it subscribes to `tick` and returns an `unmount` function that removes the same listener.',
    lines: [
      'function mountWidget(bus, render) {',
      '  const handler = () => render();',
      "  bus.on('tick', handler);",
      '  return function unmount() {',
      "    bus.off('tick', handler);",
      '  };',
      '}',
    ],
    distractors: ["    bus.off('tick', () => render());"],
    hints: ['`off` removes a listener by identity.'],
    explanation: 'Storing the handler in a variable lets `unmount` pass the identical function to `off`. The distractor creates a new arrow function that was never registered, so nothing is removed and every mount leaks one listener.',
    skills: ['event-driven'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program or sentence with a few blanks. Each blank is one decision: an operator, a keyword, an index, a term. They sit between reading code and writing it, so you can focus on the exact detail that makes code correct.

In debugging, the bug is very often one token: \`<=\` instead of \`<\`, a missing \`await\`, \`floor\` instead of \`round\`, \`hi = mid - 1\` instead of \`hi = mid\`. Practicing those single decisions trains your eye for them.

### Worked example

\`\`\`js
async function load(fetchIt) {
  try {
    return ___ fetchIt();
  } catch {
    return null;
  }
}
\`\`\`

Ask what the blank must achieve: the \`catch\` should handle a rejected promise. That only happens if the function waits for the promise **inside** the \`try\`. The answer is \`await\`.

### Common mistakes

- Filling the blank with something that "looks right" without tracing a concrete input through the line.
- Forgetting the failure path: many blanks here exist to make errors, empty inputs, or late responses behave.
- Typing a whole line where one token is asked for.
`, [
  fillEx({
    slug: 'fill-lab-null-access', title: 'Read the message precisely', mode: 'text',
    prompt: 'Fill in the blank.',
    template: "In the message Cannot read properties of undefined (reading 'total'), the value that was undefined is the expression just ___ .total in the source line.",
    blanks: [['before', 'left of', 'preceding']],
    hints: ['Which value was the property read from?'],
    explanation: 'The message names the property being read. The missing value is whatever that property was read from, so you trace the expression to its left.',
  }),
  fillEx({
    slug: 'fill-lab-cause', title: 'Keep the original error',
    prompt: 'Complete the rethrow so the original error is kept for debugging.',
    template: "try {\n  await db.insert(order);\n} catch (err) {\n  throw new Error('could not save order ' + order.id, { ___: err });\n}",
    blanks: [['cause']],
    hints: ['Which `Error` option links to the lower-level error?'],
    explanation: '`{ cause: err }` attaches the original error to the new one, so logs can show both what you were doing and what actually failed underneath.',
    skills: ['error-handling'],
  }),
  fillEx({
    slug: 'fill-lab-frame-groups', title: 'Pick the capture groups',
    prompt: 'The regex splits `C:\\app\\db.js:4:2` into file, line, and column. Fill in the group numbers.',
    template: 'const m = /^(.*):(\\d+):(\\d+)$/.exec(location);\nconst file = m[___];\nconst line = Number(m[___]);\nconst column = Number(m[3]);',
    blanks: [['1'], ['2']],
    hints: ['Group 0 is the whole match.'],
    explanation: 'Group 1 is the greedy `(.*)`, which takes everything up to the last two `:digits` groups, including the colon in `C:`. Group 2 is the line and group 3 the column.',
  }),
  fillEx({
    slug: 'fill-lab-log-level', title: 'The level check',
    prompt: 'Complete the check so a line is written when its level is at or above the threshold.',
    template: 'const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };\nif (LEVELS[level] ___ LEVELS[threshold]) sink(entry);',
    blanks: [['>=']],
    hints: ['With threshold `warn`, an `error` line must be written.'],
    explanation: 'Higher numbers are more severe, so a line passes when its number is greater than or equal to the threshold. Inverting it prints debug noise and hides errors.',
    skills: ['observability'],
  }),
  fillEx({
    slug: 'fill-lab-bisect-count', title: 'How fast is bisection?', mode: 'text',
    prompt: 'Fill in the blanks.',
    template: 'Bisecting 1,000 commits needs about ___ tests, because each test ___ the number of remaining candidates.',
    blanks: [['10', 'ten'], ['halves', 'splits', 'cuts', 'divides']],
    hints: ['2 to the 10th power is 1,024.'],
    explanation: 'Every test throws away half the candidates, so the count of tests grows with the logarithm of the range: 10 tests for 1,000 commits, 20 for a million.',
  }),
  fillEx({
    slug: 'fill-lab-return-await', title: 'Let the catch see it',
    prompt: 'Fill the blank so a rejected `fetchIt()` returns `null`.',
    template: 'async function load(fetchIt) {\n  try {\n    return ___ fetchIt();\n  } catch {\n    return null;\n  }\n}',
    blanks: [['await']],
    hints: ['The function must still be inside the `try` when the promise rejects.'],
    explanation: '`return await` waits for the promise inside the `try`, so a rejection lands in the `catch`. A bare `return` hands back the pending promise and leaves the `try` immediately.',
    skills: ['async-control-flow'],
  }),
  fillEx({
    slug: 'fill-lab-sort-numeric', title: 'Sort numbers as numbers',
    prompt: 'Complete the comparator so `median` sorts a copy numerically.',
    template: 'const sorted = [...nums].sort((a, b) => ___);',
    blanks: [['a - b', 'a-b']],
    hints: ['A negative result puts `a` first.'],
    explanation: 'Without a comparator, `sort` compares strings, so 10 sorts before 2. `a - b` is negative when `a` is smaller, which gives ascending numeric order. Spreading into a new array keeps the caller\'s array untouched.',
  }),
  fillEx({
    slug: 'fill-lab-report-sections', title: 'The heart of a bug report', mode: 'text',
    prompt: 'Fill in the blanks.',
    template: 'A useful bug report gives numbered steps to ___ the problem, then states the ___ result and the actual result separately.',
    blanks: [['reproduce', 'recreate', 'trigger'], ['expected']],
    hints: ['What should someone be able to do with your steps?'],
    explanation: 'Steps let someone else see the bug for themselves, and the expected-versus-actual pair defines exactly what "wrong" means, which is also what the regression test will assert.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the line that causes it

Each problem shows a short snippet and a **symptom**: an input and the wrong output or error it produces. Click the line or lines that must change. This is the debugging loop compressed: read the symptom, form a hypothesis, and check it against the code by tracing the exact input.

The line that **causes** a bug is often not the line where it **shows up**. A crash inside \`isBad\` can be caused by a \`mid\` computed one line earlier; a confusing log line can be caused by a sort that runs too late. Trace values backwards from the symptom to where they first went wrong.

### Worked example

\`\`\`js
function firstBad(n, isBad) {
  let lo = 0, hi = n;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (isBad(mid)) hi = mid;
    else lo = mid;
  }
  return lo;
}
\`\`\`

Symptom: \`firstBad(10, (i) => i >= 7)\` never returns. Trace it: \`lo\` reaches 6 and \`hi\` 7, so \`mid\` is 6, which is good, so \`lo = mid\` sets \`lo\` to 6 again. The range stops shrinking. The fix is \`lo = mid + 1\` on line 6.

### Common mistakes

- Clicking the line where the error message points instead of where the bad value was created.
- Picking a line that *could* be improved but does not cause the described symptom.
- Not tracing the specific input from the prompt. General impressions miss off-by-one bugs.
`, [
  spotEx({
    slug: 'spot-lab-shrink-condition',
    title: 'The reducer removes the bug',
    prompt: '`shrink([1, 2, 3, 4], (l) => l.includes(3))` returns `[1, 2]`, an input that no longer fails. Click the line that causes it.',
    code: code`
      function shrink(items, stillFails) {
        let current = [...items];
        let i = 0;
        while (i < current.length) {
          const candidate = current.filter((_, j) => j !== i);
          if (!stillFails(candidate)) current = candidate;
          else i++;
        }
        return current;
      }`,
    bugLines: [6],
    hints: ['Which removals should a reducer keep?'],
    explanation: 'A reducer keeps a removal only when the smaller input **still fails**. Line 6 negates the check, so it keeps exactly the removals that make the bug disappear and ends with a passing input. Remove the `!`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-lab-lost-cause',
    title: 'The log hides the real problem',
    prompt: 'When an order body is malformed JSON, the logs show only `Error: bad order`, and `err.cause` is `undefined`, so nobody can tell what was wrong with the JSON. Click the line that causes it.',
    code: code`
      function parseOrder(text) {
        try {
          return JSON.parse(text);
        } catch (err) {
          throw new Error('bad order');
        }
      }`,
    bugLines: [5],
    hints: ['What happens to `err`?'],
    explanation: 'Line 5 throws a new error and drops the original, including the parser\'s exact message. Passing `{ cause: err }` (and ideally including `err.message`) keeps the evidence.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-lab-frame-file',
    title: 'Every Windows crash is in file "C"',
    prompt: '`frameFile("    at save (C:\\\\app\\\\db.js:4:2)")` returns `"C"` instead of `"C:\\\\app\\\\db.js"`. Click the line that causes it.',
    code: code`
      function frameFile(line) {
        const text = line.trim().slice(3);
        const location = text.slice(text.indexOf('(') + 1, -1);
        return location.split(':')[0];
      }`,
    bugLines: [4],
    hints: ['How many colons are in the location?'],
    explanation: 'The location is `C:\\app\\db.js:4:2`. Line 4 splits on every colon and takes the first piece, `C`. The file is everything before the **last two** colons, so split from the right with `lastIndexOf` or a regex like `/^(.*):(\\d+):(\\d+)$/`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-lab-trace-order',
    title: 'Negative times in a request timeline',
    prompt: 'For log entries that arrive out of order, `traceRequest` prints lines like `"+-12ms start"`. Click the two lines that must change.',
    code: code`
      function traceRequest(entries, reqId) {
        const mine = entries.filter((e) => e.reqId === reqId);
        const start = mine[0].ts;
        mine.sort((a, b) => a.ts - b.ts);
        return mine.map((e) => '+' + (e.ts - start) + 'ms ' + e.msg);
      }`,
    bugLines: [3, 4],
    hints: ['When `start` is read, are the entries sorted yet?'],
    explanation: 'Line 3 takes the start time from whichever entry arrived first, before line 4 sorts by time. If an earlier entry arrived later, its offset is negative. Swap the two lines so `start` comes from the earliest entry.',
    skills: ['debugging', 'observability'],
  }),
  spotEx({
    slug: 'spot-lab-bisect-stuck',
    title: 'Bisection never finishes',
    prompt: '`firstBad(10, (i) => i >= 7)` never returns. Click the line that causes it.',
    code: code`
      function firstBad(n, isBad) {
        let lo = 0;
        let hi = n;
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (isBad(mid)) hi = mid;
          else lo = mid;
        }
        return lo === n ? -1 : lo;
      }`,
    bugLines: [7],
    hints: ['Trace the loop once `lo` is 6 and `hi` is 7.'],
    explanation: 'With `lo = 6` and `hi = 7`, `mid` is 6, which is good, and line 7 sets `lo` to 6 again, so the range never shrinks. A good `mid` cannot be the answer, so the update must be `lo = mid + 1`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-lab-unawaited-map',
    title: 'No active users found',
    prompt: '`await loadAll([1, 2], async (id) => ({ id, active: true }))` returns `[]` instead of both users. Click the line that causes it.',
    code: code`
      async function loadAll(ids, load) {
        const users = ids.map(async (id) => await load(id));
        return users.filter((u) => u.active);
      }`,
    bugLines: [2],
    hints: ['What does `map` with an async callback return?'],
    explanation: 'Line 2 produces an array of **promises**, and a promise has no `active` property, so the filter on line 3 removes everything. Wait for them first: `const users = await Promise.all(ids.map(load));`.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-lab-timer-alive',
    title: 'The script will not exit',
    prompt: 'A script awaits `withTimeout(fastPromise, 60000)`. The work finishes instantly, but the process stays alive for a full minute before exiting. Click the two lines that must change.',
    code: code`
      function withTimeout(promise, ms) {
        const timeout = new Promise((_, reject) => {
          setTimeout(() => reject(new Error('timed out')), ms);
        });
        return Promise.race([promise, timeout]);
      }`,
    bugLines: [3, 5],
    hints: ['A pending timer keeps Node running. Who could cancel it?'],
    explanation: 'The timer from line 3 is never cleared, so Node keeps running until it fires. Line 3 must keep the timer id (for example `timer = setTimeout(...)`), and line 5 must clear it when the race settles: `.finally(() => clearTimeout(timer))`.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-lab-evict-newest',
    title: 'The cache forgets what it just learned',
    prompt: 'With `max = 2`, calling `remember` for keys `a`, `b`, then `c` leaves the cache holding `a` and `b`: the new key `c` is evicted immediately and never hits. Click the line that causes it.',
    code: code`
      function remember(cache, key, value, max) {
        cache.set(key, value);
        if (cache.size > max) {
          const victim = [...cache.keys()].pop();
          cache.delete(victim);
        }
      }`,
    bugLines: [4],
    hints: ['A `Map` keeps keys in insertion order. Which end is the oldest?'],
    explanation: 'Line 4 picks the **last** key, which is the one just inserted, so new entries are thrown away and old ones stay forever. Evict the oldest instead: `cache.keys().next().value`.',
    skills: ['debugging', 'caching'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching problems ask you to pair items from two columns. They practice **discrimination**: telling apart ideas that are easy to confuse, such as a \`TypeError\` and a \`ReferenceError\`, or "bisect the commits" and "shrink the input". Knowing a technique is not enough; you need to know *when* it is the right one.

Work in two passes. First match the pairs you are sure of. Then use elimination on the rest, and check every remaining pair actually fits instead of just taking what is left.

### Worked example

Left: "A test fails about 1 run in 20." Candidates on the right include "Bisect the commits", "Compare heap snapshots", and "Measure the failure rate, then remove nondeterminism".

Bisection needs a reliable good/bad test, which a 1-in-20 failure is not. Heap snapshots are for memory growth. So the match is measuring the rate and removing nondeterminism (time, randomness, ordering) until the test fails every time.

### Common mistakes

- Matching on a shared keyword ("test", "error") instead of the actual meaning.
- Taking the last remaining option without checking that it fits.
- Rushing the pairs you feel sure about; they are where confident misconceptions hide.
`, [
  matchEx({
    slug: 'match-lab-techniques',
    title: 'Problem to technique',
    prompt: 'Match each debugging situation with the technique that fits it best.',
    pairs: [
      ['It worked in release 3.2 and fails in 3.9', 'Bisect the releases in between'],
      ['A 40,000-line input crashes the parser', 'Shrink the input to a minimal repro'],
      ['A value is wrong somewhere inside a long pipeline', 'Log the value between steps'],
      ['A test fails about 1 run in 20', 'Measure the rate, then remove nondeterminism'],
      ['Memory grows with every identical request', 'Compare two heap snapshots'],
    ],
    hints: ['Ask what kind of search space each situation has.'],
    explanation: 'Each technique searches a different space: history, input, program steps, sources of randomness, or memory. Naming the space usually tells you which tool to reach for.',
  }),
  matchEx({
    slug: 'match-lab-error-names',
    title: 'Error name to example',
    prompt: 'Match each error type with code that throws it.',
    pairs: [
      ['`TypeError`', 'null.length'],
      ['`ReferenceError`', 'calling totl() when only total exists'],
      ['`RangeError`', 'new Array(-1)'],
      ['`SyntaxError`', "JSON.parse('{bad')"],
    ],
    hints: ['"Wrong kind of value", "no such name", "out of range", "unparseable text".'],
    explanation: 'A `TypeError` is a value of the wrong kind for the operation, a `ReferenceError` is a name that does not exist, a `RangeError` is a value outside its allowed range, and `JSON.parse` reports invalid text as a `SyntaxError`.',
  }),
  matchEx({
    slug: 'match-lab-async-fixes',
    title: 'Async bug to fix',
    prompt: 'Match each async bug with its fix.',
    pairs: [
      ['An async callback passed to forEach', 'A for...of loop with await inside'],
      ['An old response overwrites a newer one', 'Tag each request and check after the await'],
      ['Two requests both reserve the same seat', 'Serialize operations per seat'],
      ['A promise wrapper hangs when the read fails', 'Reject on every error path'],
      ['Results come back in a random order', 'Use Promise.all, which keeps input order'],
    ],
    hints: ['Each fix makes one kind of ordering explicit.'],
    explanation: 'Async fixes share a theme: make the order of events explicit instead of hoping timing works out. Waiting in sequence, dropping stale results, serializing conflicting work, always settling, and keeping input order each remove one source of timing luck.',
  }),
  matchEx({
    slug: 'match-lab-report-terms',
    title: 'Bug report vocabulary',
    prompt: 'Match each term with its meaning.',
    pairs: [
      ['Minimal reproduction', 'The smallest input and code that still shows the bug'],
      ['Regression test', 'An automated check that fails if the fixed bug returns'],
      ['Triage', 'Deciding how urgent a report is and who handles it'],
      ['Workaround', 'A way for users to avoid the bug until it is fixed'],
      ['Root cause', 'The underlying defect, as opposed to where it surfaced'],
    ],
    hints: ['Two of these are artifacts you produce; the others are decisions or findings.'],
    explanation: 'These words describe the life of a bug: you find the root cause, capture it in a minimal repro, triage it, offer a workaround if the fix takes time, and leave a regression test behind when it is fixed.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem, one step at a time

A worked example walks through a complete investigation step by step. Before each step is revealed, you predict what comes next. Predicting keeps you active: you compare your reasoning with an expert's at every step instead of nodding along at the end.

These examples replay whole investigations from the course: a flaky test, a stack trace that points at the wrong place, a configuration bisection, and a memory leak. Each one uses the debugging loop, so watch for where the hypothesis, the prediction, and the experiment happen.

### How to work through one

1. Read the step and the evidence it shows.
2. Answer the checkpoint **before** revealing the next step. Commit to an answer.
3. When the next step appears, check whether your reasoning matched, not just your answer.

### Worked example in miniature

Evidence: "Search results sometimes show an older query." Checkpoint: what triggers it? If you predicted "the older request finishes last", the next step confirms it and shows the fix: tag requests and drop stale ones after the \`await\`.

### Common mistakes

- Guessing quickly to see the next step. The value is in the prediction.
- Skipping a step whose answer you got right without checking the explanation.
- Treating the final fix as the lesson; the method that found it is the lesson.
`, [
  stepsEx({
    slug: 'worked-lab-flaky-test',
    title: 'A test that fails at night',
    prompt: 'The test "trial ends in 7 days" fails a few times a week in CI and never on your laptop. Investigate.',
    steps: [
      { text: 'First measure. Running the test 200 times locally gives 0 failures. CI failures cluster between 23:00 and 01:00 UTC.',
        question: 'What does the timing suggest?', options: ['The code depends on the current time or date', 'The CI machines are slower, so the test times out under load', 'The test data is random'], answer: 0 },
      { text: 'The function is `trialEnd(user)` and it calls `new Date()` inside to compute "7 days from today" in local time, while the test computes the expected date in UTC. Near midnight the two disagree by one day.',
        question: 'How do you turn this into a reliable repro?', options: ['Pass the current time in, and test with a fixed time near midnight', 'Rerun CI until it passes', 'Add a one-second sleep before the assertion so the clock can settle'], answer: 0 },
      { text: 'Change the signature to `trialEnd(user, now)`. A test with `now` fixed at 23:30 UTC fails every time on the old logic: the repro is now deterministic.',
        question: 'What should the fix do?', options: ['Compute the end date from `now` in UTC consistently', 'Skip the test at night', 'Round the end date to the nearest day so the hour no longer matters'], answer: 0 },
      { text: 'Computing in UTC from the injected `now` makes the function agree with the test at every hour. Keep the 23:30 test as a regression test. The flaky test was a real bug: customers near midnight saw the wrong trial end date.' },
    ],
    hints: ['Failures that cluster at a time of day point at the clock.'],
    explanation: 'Measuring the failure pattern produced the hypothesis, injecting the clock produced a deterministic repro, and the fixed-time test became the regression test. Flaky tests often hide real bugs, which is why "rerun until green" is the wrong move.',
    skills: ['debugging', 'testing'],
  }),
  stepsEx({
    slug: 'worked-lab-trace',
    title: 'The trace blames the library',
    prompt: 'A crash report arrives with this trace. Find the cause.',
    steps: [
      { text: '```\nTypeError: Cannot read properties of undefined (reading \'toLowerCase\')\n    at normalizeEmail (/app/node_modules/validator/lib/normalize.js:12:18)\n    at Object.signup (/app/src/routes/users.js:27:21)\n    at Layer.handle (/app/node_modules/express/lib/router/layer.js:95:5)\n```',
        question: 'Which frame do you open first?', options: ['`users.js:27`, the first frame in your own code', '`normalize.js:12` in the validator library', '`layer.js:95` in express'], answer: 0 },
      { text: 'The top frame is in a well-tested library that just received bad input. Line 27 of `users.js` is `const email = normalizeEmail(req.body.emial);`.',
        question: 'What is the cause?', options: ['A typo: `emial` is undefined, so the library gets undefined', 'The validator library has a bug', 'Express parsed the body wrong'], answer: 0 },
      { text: '`req.body.emial` does not exist, so `undefined` was passed in and the library crashed calling `.toLowerCase()` on it. The trace surfaced the error in the library; the cause is the typo one frame down.',
        question: 'Besides fixing the typo, what prevents a repeat?', options: ['Validate the request body before using it, and add a test for signup', 'Wrap the call in try/catch and ignore errors so the signup request still succeeds', 'Pin the library version'], answer: 0 },
      { text: 'Fix the typo, validate that `email` is a non-empty string (returning 400 otherwise), and add a signup test. A request with a missing email now gets a clear 400 instead of a 500 with a library stack trace.' },
    ],
    hints: ['Libraries usually crash because they were given bad input.'],
    explanation: 'The first app frame was the right entry point, and reading the line with the message in mind (`undefined` reading `toLowerCase`) pointed straight at the typo. Validation at the boundary turns this whole class of crash into a clear client error.',
  }),
  stepsEx({
    slug: 'worked-lab-bisect-flags',
    title: 'Which feature flag broke checkout?',
    prompt: 'Turning on a release with 16 new feature flags broke checkout. With all flags off, checkout works. Find the culprit, assuming one flag is responsible.',
    steps: [
      { text: 'Testing flags one at a time would take up to 16 checkout runs. Instead, enable flags 1 to 8 only.',
        question: 'Checkout still works with flags 1 to 8 on. What next?', options: ['Enable flags 9 to 12 only', 'Enable flags 1 to 4 only', 'Enable all 16 again'], answer: 0 },
      { text: 'Flags 1 to 8 are cleared, so the culprit is among 9 to 16. Halve again: flags 9 to 12 on, and checkout breaks.',
        question: 'How many candidates remain, and how many more tests are needed?', options: ['4 candidates, 2 more tests', '8 candidates, 3 more tests', '2 candidates, 1 more test'], answer: 0 },
      { text: 'Test flags 9 and 10: checkout works. Test flag 11 alone: checkout breaks. Flag 11, `new-tax-service`, is the culprit after 4 tests instead of up to 16.' },
      { text: 'Turn off flag 11 in production right away as the workaround, then reproduce locally with only that flag on and debug the tax service call. The bisection log (which flag sets were tested and the results) goes into the bug report.' },
    ],
    hints: ['Treat the set of flags like a list you can cut in half.'],
    explanation: 'Configuration can be bisected like commits: each test enables half of the remaining suspects. The assumption of a single culprit matters; if two flags only break together, both halves would pass, and you would need a reducer like ddmin instead.',
  }),
  stepsEx({
    slug: 'worked-lab-leak',
    title: 'Memory that only goes up',
    prompt: 'A websocket server\'s memory climbs from 300 MB to 2 GB over a day, then it is restarted. Investigate.',
    steps: [
      { text: 'Readings after each hour of steady traffic: 300, 380, 455, 540, 620 MB. Every step is up by about 80 MB, even though the number of connected clients stays around 5,000.',
        question: 'What kind of problem is this?', options: ['A leak: something is retained per connection or event', 'Normal garbage collection behavior', 'A CPU problem'], answer: 0 },
      { text: 'Steady growth under constant load is the leak signature. Take a heap snapshot now and another an hour later, and compare object counts by type.',
        question: 'The diff shows +290,000 `Timeout` objects and +290,000 closures. What do you suspect?', options: ['A timer created per connection that is never cleared', 'Large messages being buffered', 'Too many clients'], answer: 0 },
      { text: 'Searching for `setInterval` finds the heartbeat: every new connection starts `setInterval(() => ping(socket), 30000)`, and nothing clears it when the socket closes. Each interval keeps its closure, and the closure keeps the socket.',
        question: 'What is the fix?', options: ['Store the interval id and call `clearInterval` in the socket\'s close handler', 'Restart the server more often', 'Increase the heartbeat interval so fewer timers are created per minute on each socket'], answer: 0 },
      { text: 'With `clearInterval` on close, the hourly readings level off around 310 MB. The before-and-after readings go into the incident notes, and a test now checks that closing a connection leaves no active heartbeat timer.' },
    ],
    hints: ['Constant load with rising memory means something is never released.'],
    explanation: 'Readings established the leak, a snapshot diff named what was accumulating, and the object types (timers plus closures) led to the code. Verifying with new readings closed the loop, just as rerunning the repro does for a functional bug.',
    skills: ['debugging', 'observability'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
