import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole expense tracker, reviewed through the teaching-method formats.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about the expense tracker you built. **Answer it in your head, or out loud, before you flip.** Pulling the answer out of memory is the practice. Rereading your old solutions feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or it was wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *A user types \`19.99\`. Why not store \`Math.floor(parseFloat(text) * 100)\`?*

1. Commit to an answer first, for example "because parseFloat is slow".
2. Flip: \`19.99 * 100\` is \`1998.9999999999998\` in floating point, so flooring saves **1998** cents. Parse the text straight into integer cents instead.
3. Your answer missed the real reason, so press **Again**. That one-cent bug is exactly what the card exists to catch.

The cards follow the project in order: the contract, money, the reducer and views, the form, budgets and reports, and offline sync.

### Common mistakes

- Flipping immediately. Without a committed answer there was no retrieval.
- Rating "Got it" for something you only recognized after flipping.
- Skipping cards that feel easy. Quick, confident answers are cheap to confirm.
`, [
  flashcard({ slug: 'card-types-erased', front: 'TypeScript declares `CreateExpenseRequest`. Why must the server still parse every request body?', back: 'Types are erased at runtime. The body is really `unknown` until a parser checks each field and returns either valid data or a structured error.', explanation: 'A cast like `body as CreateExpenseRequest` checks nothing; only runtime guards protect the server.', skills: ['type-narrowing'] }),
  flashcard({ slug: 'card-integer-cents', front: 'How does the tracker represent $19.99 everywhere except the screen?', back: 'As the integer `1999` cents. Integer addition is exact; dollars appear only in the formatter at render time.', explanation: 'Floats drift (`19.99 * 3` is `59.97000000000001`), integers do not.' }),
  flashcard({ slug: 'card-largest-remainder', front: 'How do you split $10.00 into three parts, or by uneven weights, without losing a cent?', back: 'Give each part the floor of its exact share, then hand the leftover cents one at a time to the parts with the largest fractional remainders. The parts always sum to the total.', explanation: 'This is the largest remainder method; the same idea makes pie percentages add up to 100.' }),
  flashcard({ slug: 'card-pin-locale', front: 'Why does `formatUsd` use `new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })` instead of `toLocaleString()`?', back: 'Without a pinned locale the output follows whatever machine runs the code, so tests and server output change between environments.', explanation: 'Pinning locale and currency makes formatting deterministic; build the formatter once and reuse it.' }),
  flashcard({ slug: 'card-normalized', front: 'What shape does the expense list have in reducer state, and why?', back: '`byId` (id → expense) plus `ids` (display order). Updates touch one key, lookups are direct, and each expense exists exactly once.', explanation: 'Normalized state cannot hold two disagreeing copies of the same expense.', skills: ['reducers'] }),
  flashcard({ slug: 'card-same-state', front: 'What should a reducer return for an action that changes nothing, such as removing an unknown id?', back: 'The same `state` object. Memoized selectors and components then see no change and skip work.', explanation: 'A new object for a no-op makes every subscriber think something changed.', skills: ['reducers', 'immutability'] }),
  flashcard({ slug: 'card-form-strings', front: 'Why are the form\'s values strings, and where do errors live?', back: 'Inputs hold text, including partial states like `"12."`. Errors are not stored: they are derived from the values by `validateExpenseForm(values, today)` on every render.', explanation: 'Derived errors can never fall out of sync with the values.', skills: ['forms'] }),
  flashcard({ slug: 'card-idempotency-key', front: 'When does a save reuse its idempotency key, and when does it get a new one?', back: 'A retry of the same values reuses the key, so the server can replay its stored response. Any edit to the values starts a new submission with a new key.', explanation: 'Reusing the key prevents duplicates after a lost response; a new key prevents replaying a stale response.', skills: ['idempotency'] }),
  flashcard({ slug: 'card-over-budget', front: 'How does `budgetStatus` compute the percent, and how does it decide "over"?', back: 'Percent is `Math.floor(spent * 100 / budget)`: multiply first so the intermediate is an exact integer. "Over" compares cents, `spent > budget`, so a one-cent overspend is never hidden by rounding.', explanation: '`29 / 100 * 100` is `28.999999999999996`; `29 * 100 / 100` is exactly 29.' }),
  flashcard({ slug: 'card-three-way', front: 'In a three-way merge, when is a field a real conflict?', back: 'When both sides changed it from the base, to different values. If only one side changed it, take that side; if both made the same change, there is nothing to resolve.', explanation: 'The base copy reveals who changed what, so most concurrent edits merge automatically.', skills: ['consistency'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a working piece of the project, scrambled. You put them back in order. It isolates **structure**: which check must come first, what must be computed before it is used, and what happens inside a loop. You do not have to recall every bit of syntax.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: the start of \`parseCreateExpense\`. Scrambled:

\`\`\`ts
const o = input as Record<string, unknown>;
if (typeof input !== 'object' || input === null) return fail('body must be a JSON object');
if (!isCategory(o.category)) fields.category = 'unknown category';
\`\`\`

Reasoning: you may only read properties after proving \`input\` is a non-null object, so the guard comes first. The cast creates \`o\`, which the category check reads, so the cast comes second. Each line depends on the one before it, which gives exactly one valid order.

### Common mistakes

- Ignoring indentation. Deeper lines live inside a block.
- Putting an \`await\`ed call before the guard that should prevent it.
- Picking a distractor that "looks shorter" without asking what it changes, for example sorting the caller's array in place.
`, [
  parsonsEx({
    slug: 'parsons-parse-amount', title: 'Parse an amount',
    prompt: 'Arrange the core of `parseAmount` so `"$1,234.5"` becomes `123450`.',
    lines: [
      'const m = /^(-)?\\$?(\\d{1,3}(?:,\\d{3})+|\\d*)(?:\\.(\\d{1,2}))?$/.exec(text.trim());',
      "if (!m || (m[2] === '' && m[3] === undefined)) return null;",
      "const whole = Number(m[2].replace(/,/g, '') || '0');",
      "const frac = Number((m[3] ?? '').padEnd(2, '0'));",
      'const cents = whole * 100 + frac;',
      'return m[1] && cents !== 0 ? -cents : cents;',
    ],
    distractors: ["const frac = Number((m[3] ?? '').padStart(2, '0'));"],
    hints: ['Match first, reject a failed match, then build the number.', 'A fraction like `.5` means fifty hundredths.'],
    explanation: 'The regex match must be checked before its groups are read. The fraction is padded on the end so `.5` becomes 50 cents. The distractor pads at the start, turning `.5` into 5 cents.',
    skills: ['regex-basics'],
  }),
  parsonsEx({
    slug: 'parsons-allocate', title: 'Largest remainder',
    prompt: 'Arrange `allocate(totalCents, weights)` so the parts always add up to the total.',
    lines: [
      'function allocate(totalCents, weights) {',
      '  const sum = weights.reduce((a, w) => a + w, 0);',
      '  const exact = weights.map((w) => (totalCents * w) / sum);',
      '  const parts = exact.map(Math.floor);',
      '  let left = totalCents - parts.reduce((a, p) => a + p, 0);',
      '  const order = exact.map((x, i) => i).sort((a, b) => (exact[b] % 1) - (exact[a] % 1) || a - b);',
      '  for (const i of order.slice(0, left)) parts[i] += 1;',
      '  return parts;',
      '}',
    ],
    hints: ['Each line uses a value computed on an earlier line.'],
    explanation: 'Exact shares need the sum; floors need the exact shares; the leftover needs the floors; the order needs the exact shares; and the loop needs both the order and the leftover. The dependency chain fixes the order.',
  }),
  parsonsEx({
    slug: 'parsons-added-case', title: 'The added case',
    prompt: 'Arrange the `added` case so a repeated expense never duplicates its id.',
    lines: [
      "    case 'added': {",
      '      const e = action.expense;',
      '      const ids = state.byId[e.id] ? state.ids : [e.id, ...state.ids];',
      '      return { ...state, byId: { ...state.byId, [e.id]: e }, ids };',
      '    }',
    ],
    distractors: ['      state.ids.unshift(e.id);'],
    hints: ['Decide the new `ids` before building the returned state.'],
    explanation: 'The case reads the expense, decides whether its id is new, and returns new containers. The distractor mutates `state.ids` in place, which changes the previous state too.',
    skills: ['reducers', 'immutability'],
  }),
  parsonsEx({
    slug: 'parsons-to-request', title: 'Form to minimal patch',
    prompt: 'Arrange the edit branch of `toRequest` so only changed fields are sent.',
    lines: [
      'const changed = {};',
      "for (const key of ['amountCents', 'category', 'note', 'spentOn']) {",
      '  if (next[key] !== original[key]) changed[key] = next[key];',
      '}',
      'if (Object.keys(changed).length === 0) return { ok: true, request: null };',
      'return { ok: true, request: { version: original.version, ...changed } };',
    ],
    distractors: ['return { ok: true, request: { ...original, ...next } };'],
    hints: ['Collect changes before deciding whether there is anything to send.'],
    explanation: 'The loop builds the diff, an empty diff means nothing to save, and otherwise the patch carries the original version plus only the changed fields. The distractor sends the whole object, which would overwrite fields another device changed.',
    skills: ['forms'],
  }),
  parsonsEx({
    slug: 'parsons-month-series', title: 'Fill the monthly series',
    prompt: 'Arrange `monthlySeries` so every month in the range appears, with 0 for empty months.',
    lines: [
      'function monthlySeries(expenses, from, to) {',
      '  const totals = new Map(monthRange(from, to).map((m) => [m, 0]));',
      '  for (const e of expenses) {',
      '    const month = e.spentOn.slice(0, 7);',
      '    if (totals.has(month)) totals.set(month, totals.get(month) + e.amountCents);',
      '  }',
      '  return [...totals].map(([month, totalCents]) => ({ month, totalCents }));',
      '}',
    ],
    distractors: ['    const month = String(new Date(e.spentOn).getMonth());'],
    hints: ['Seed the map before the loop.'],
    explanation: 'Seeding every month with 0 creates the gap-free series, and slicing the ISO string gives the month key with no time zone involved. The distractor uses a zero-based, local-time month number, which is wrong twice.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-sync-retry', title: 'Merge and retry',
    prompt: 'Arrange the conflict branch of `syncEdit`.',
    lines: [
      "if (res.error.code !== 'conflict') return { status: 'failed', error: res.error };",
      'const { merged, conflicts } = mergeExpense(base, mine, res.current);',
      "if (conflicts.length) return { status: 'conflict', merged, conflicts };",
      'base = res.current;',
      'mine = merged;',
      'changed = diffFields(base, mine);',
    ],
    distractors: ['mine = res.current;'],
    hints: ['The new base is the server copy; the new mine is the merge.'],
    explanation: 'Only conflicts are merged; other errors fail. After a clean merge, the server copy becomes the base and the merged copy the next thing to send, and the diff is recomputed. The distractor throws away the user\'s edit by replacing mine with the server copy.',
    skills: ['consistency'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished piece of the project with a few blanks. Each blank is one decision: a method name, an operator, an option value, or a word in a rule. They sit between reading code and writing it.

Type exactly what belongs in each blank. Extra spaces do not matter. Code blanks are case-sensitive; prose blanks are not.

### Worked example

\`\`\`js
const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', signDisplay: '___' });
USD.format(12);   // "+$12.00"
USD.format(0);    // "$0.00"
\`\`\`

Positive amounts get a plus sign, and zero gets no sign at all. Of the \`signDisplay\` values, only \`exceptZero\` behaves like that (\`always\` would print \`+$0.00\`). So the blank is \`exceptZero\`.

### Common mistakes

- Typing a whole expression when the blank is one token.
- Confusing \`padStart\` (formatting cents as \`05\`) with \`padEnd\` (parsing \`.5\` as 50).
- Mixing up \`>\` and \`>=\` in thresholds, a classic off-by-one in budgets.
`, [
  fillEx({
    slug: 'fill-guard-null', title: 'A null-safe guard',
    prompt: 'Complete the object check at the top of a body parser.',
    template: "if (typeof input !== '___' || input ___ null || Array.isArray(input)) {\n  return { ok: false, error: { code: 'validation', message: 'body must be a JSON object' } };\n}",
    blanks: [['object'], ['===', '==']],
    hints: ['`typeof null` is "object".'],
    explanation: 'The `typeof` check narrows to objects, but `null` also reports `"object"`, so it needs its own strict check. Arrays are objects too, hence the third condition.',
    skills: ['type-narrowing'],
  }),
  fillEx({
    slug: 'fill-signed', title: 'Signed currency',
    prompt: 'Complete the formatter so refunds show `+$12.00` and zero shows `$0.00`.',
    template: "const SIGNED = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', signDisplay: '___' });",
    blanks: [['exceptZero']],
    hints: ['Zero must not get a sign.'],
    explanation: '`exceptZero` adds a sign to every non-zero value and leaves zero unsigned, which is what an income/expense list wants.',
  }),
  fillEx({
    slug: 'fill-split-evenly', title: 'Split evenly',
    prompt: 'Complete `splitEvenly` so the leftover cents go to the first parts.',
    template: "const base = Math.___(totalCents / n);\nconst extra = totalCents - base * n;\nreturn Array.from({ length: n }, (_, i) => base + (i ___ extra ? 1 : 0));",
    blanks: [['floor'], ['<']],
    hints: ['Indices 0 to extra - 1 get the extra cent.'],
    explanation: 'Flooring gives every part a safe base, and the first `extra` indices (those with `i < extra`) receive one more cent, so the parts add up exactly.',
  }),
  fillEx({
    slug: 'fill-key-prop', title: 'Stable keys',
    prompt: 'Complete the row so React can track it across deletes and re-sorts.',
    template: "h('li', { key: expense.___, className: 'expense ' + expense.___ }, ...)",
    blanks: [['id'], ['category']],
    hints: ['Keys must stay with the item, not its position.'],
    explanation: 'Keying by id keeps each row\'s identity when rows move; an index key would shift identities after a delete. The category in the class name lets CSS color the row.',
    skills: ['react-rendering'],
  }),
  fillEx({
    slug: 'fill-reuse-key', title: 'Keep the key on retry',
    prompt: 'Complete the `submit` case of the submission reducer.',
    template: "key: state.status === '___' && state.key ? state.key : action.key,",
    blanks: [["failed"]],
    hints: ['Which status means the user is retrying?'],
    explanation: 'Only a retry after a failure keeps the existing key; a fresh submission from `idle` uses the new one. That single condition is the whole client-side idempotency rule.',
    skills: ['idempotency'],
  }),
  fillEx({
    slug: 'fill-last-day', title: 'Days in a month',
    prompt: 'Complete the line that finds the last day of the month for `today = "YYYY-MM-DD"`.',
    template: "const [y, m] = today.split('-').map(Number);\nconst lastDay = new Date(Date.UTC(y, m, ___)).___();",
    blanks: [['0'], ['getUTCDate']],
    hints: ['Day 0 of the next month is the last day of this one.'],
    explanation: 'Month `m` (1-based) is the next month in zero-based `Date.UTC` terms, and day 0 rolls back to the last day of the current month. Reading it with `getUTCDate` keeps the result independent of the server time zone.',
    skills: ['date-math'],
  }),
  fillEx({
    slug: 'fill-outbox-rule', title: 'Coalescing rules',
    mode: 'text',
    prompt: 'Complete the outbox rules.',
    template: 'An update queued after a create is merged into the ___. A delete queued after a create leaves ___ to send.',
    blanks: [['create'], ['nothing', 'no operation', 'no op', 'none']],
    hints: ['Has the server ever seen an expense that was created offline?'],
    explanation: 'The server has never seen an offline-created expense, so later edits ride along with the create, and a delete cancels it completely.',
    skills: ['state-management'],
  }),
  fillEx({
    slug: 'fill-version-bump', title: 'Bump the version',
    prompt: 'Complete the server\'s accepted-write branch.',
    template: "if (version ___ current.version) return conflict(current);\nreturn ok({ ...current, ...fields, version: current.version ___ 1 });",
    blanks: [['!==', '!='], ['+']],
    hints: ['Any version other than the current one is stale.'],
    explanation: 'A patch made against any other version is stale and gets a 409. Every accepted write increments the version, so copies taken before it become detectably stale.',
    skills: ['consistency'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: an input and the wrong result, or a user report. Click the line that **causes** the problem. That is often not the line where the symptom shows up.

### Worked example

Symptom: \`formatUsd(1234)\` shows \`$12.00\`.

\`\`\`js
const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
function formatUsd(cents) {
  const dollars = Math.round(cents / 100);
  return USD.format(dollars);
}
\`\`\`

The return line formats whatever it is given, so it is not the cause. The cents disappear on the \`Math.round\` line, which turns \`12.34\` into \`12\` before the formatter sees it. Click that line.

### Common mistakes

- Clicking where the error is thrown instead of where the bad value was created.
- Guessing from style ("this line looks clumsy") instead of tracing the symptom's input.
- Stopping at the first suspicious line without checking that fixing it explains the whole symptom.
`, [
  spotEx({
    slug: 'spot-lab-cast', title: 'The trusted cast',
    prompt: 'A client posts `{ "amountCents": "12.50", "category": "food", "spentOn": "2026-10-16" }`. The server stores the string `"12.50"` as the amount, and the monthly total becomes `"0" + "12.50"`. Click the line that lets the bad value in.',
    code: code`
      function createHandler(req, store) {
        const body = req.body as CreateExpenseRequest;
        const expense = { id: nextId(), ...body, currency: 'USD', version: 1 };
        store.push(expense);
        return { status: 201, body: { ok: true, data: expense } };
      }`,
    bugLines: [2],
    hints: ['What does `as` check at runtime?'],
    explanation: 'Line 2 casts the body instead of parsing it. Types are erased, so the string amount sails through. Use `parseCreateExpense(req.body)` and return a 422 when it fails.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-lab-padstart-parse', title: 'Fifty cents became five',
    prompt: '`parseAmount("12.5")` returns `1205` instead of `1250`. Click the faulty line.',
    code: code`
      function parseAmount(text) {
        const m = /^(\\d+)(?:\\.(\\d{1,2}))?$/.exec(text.trim());
        if (!m) return null;
        const whole = Number(m[1]);
        const frac = Number((m[2] ?? '').padStart(2, '0'));
        return whole * 100 + frac;
      }`,
    bugLines: [5],
    hints: ['Is `.5` five hundredths or fifty?'],
    explanation: 'Line 5 pads on the left, so `"5"` becomes `"05"`. A decimal fraction must be padded on the right: `padEnd(2, "0")` gives `"50"`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-lab-split-sum', title: 'A cent too many',
    prompt: '`splitEvenly(1000, 3)` returns `[333, 333, 333]` and one cent is lost; `splitEvenly(1001, 2)` returns `[501, 501]`, one cent too many. Click the faulty line.',
    code: code`
      function splitEvenly(totalCents, n) {
        const parts = [];
        for (let i = 0; i < n; i++) {
          parts.push(Math.round(totalCents / n));
        }
        return parts;
      }`,
    bugLines: [4],
    hints: ['Rounding each part independently cannot guarantee the sum.'],
    explanation: 'Line 4 rounds every part on its own, so the sum drifts up or down. Floor each part and hand out the leftover cents one at a time to keep the total exact.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-lab-sort-state', title: 'The list order keeps changing',
    prompt: 'After the user views the "food" filter once, the unfiltered list is permanently sorted by date instead of by insertion order. Click the line that causes it.',
    code: code`
      function selectVisible(state) {
        const { category, month } = state.filter;
        const sorted = state.ids.sort((a, b) => (state.byId[a].spentOn < state.byId[b].spentOn ? 1 : -1));
        return sorted
          .map((id) => state.byId[id])
          .filter((e) => (category === 'all' || e.category === category) && e.spentOn.startsWith(month + '-'));
      }`,
    bugLines: [3],
    hints: ['Does `sort` return a new array?'],
    explanation: 'Line 3 calls `sort` on `state.ids`, which sorts it in place and mutates reducer state from inside a selector. Map to a new array first (or copy with `[...state.ids]`) and sort that.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-lab-future-date', title: 'Today is rejected',
    prompt: 'With `today = "2026-10-16"`, an expense dated `2026-10-16` shows "Date cannot be in the future". Click the faulty line.',
    code: code`
      function dateError(date, today) {
        if (!isIsoDate(date)) return 'Enter a date as YYYY-MM-DD';
        if (date >= today) return 'Date cannot be in the future';
        return null;
      }`,
    bugLines: [3],
    hints: ['Is today in the future?'],
    explanation: 'Line 3 uses `>=`, so today itself is rejected. Only dates strictly after today are in the future: use `date > today`.',
    skills: ['debugging', 'forms'],
  }),
  spotEx({
    slug: 'spot-lab-no-await-guard', title: 'Two lunches',
    prompt: 'A user double-clicks Save and two identical expenses are created. The button has `disabled` while submitting. Click the line that lets the second click through.',
    code: code`
      async function onSave(state, dispatch, api) {
        if (state.status === 'submitting') return;
        const res = await api.createExpense(state.request, newKey());
        dispatch({ type: 'submit' });
        if (res.ok) dispatch({ type: 'succeeded', expense: res.data });
        else dispatch({ type: 'failed', error: res.error });
      }`,
    bugLines: [4],
    hints: ['When does the status become `submitting`?'],
    explanation: 'Line 4 marks the form as submitting only **after** the request returns, so during the request the guard on line 2 and the disabled button still see `idle`. Dispatch `submit` before awaiting the API.',
    skills: ['debugging', 'idempotency'],
  }),
  spotEx({
    slug: 'spot-lab-shares', title: 'The pie adds up to 99%',
    prompt: 'Three equal categories show 33%, 33% and 33% in the pie legend. They should show 34%, 33% and 33%. Click the faulty line.',
    code: code`
      function percentShares(rows) {
        const sum = rows.reduce((s, r) => s + r.totalCents, 0);
        if (sum === 0) return rows.map((r) => ({ category: r.category, percent: 0 }));
        return rows.map((r) => ({ category: r.category, percent: Math.round((r.totalCents * 100) / sum) }));
      }`,
    bugLines: [4],
    hints: ['Independent rounding does not preserve the total.'],
    explanation: 'Line 4 rounds every share on its own, so the labels can sum to 99 or 101. Floor the exact shares and give the missing points to the largest remainders.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-lab-lost-op', title: 'An edit vanished offline',
    prompt: 'Offline, the user edits an expense\'s note, and the sync request fails with a network error. When the connection returns, the edit is never sent. Click the faulty line.',
    code: code`
      async function flush(queue, send) {
        while (queue.length > 0) {
          const op = queue.shift();
          const res = await send(op);
          if (!res.ok && res.error.code === 'network') break;
        }
        return queue;
      }`,
    bugLines: [3],
    hints: ['When is the op removed from the queue?'],
    explanation: 'Line 3 removes the op before it is known to have succeeded. When the network error breaks the loop, that op is already gone. Read `queue[0]`, and `shift()` only after the server has answered.',
    skills: ['debugging', 'async-control-flow'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Match the pairs

Matching asks you to connect ideas: a tool to its job, a symptom to its cause, a state to its meaning. It trains **discrimination**, telling apart things that look similar, which is exactly what you need when choosing between \`padStart\` and \`padEnd\`, or between a 409 and a 422.

Work in two passes. First match the pairs you are sure of. Then use elimination for the rest, and check each remaining pair against its definition, not just "what is left".

### Worked example

Match each status code to when the expense API returns it:

- \`422\`: the body failed validation (a negative amount).
- \`409\`: the patch was made against an old version.
- \`404\`: the expense id does not exist.

If you were unsure about 409 versus 422, ask: is the request itself wrong (422), or was it right when written but the world moved on (409)?

### Common mistakes

- Matching by a shared word instead of by meaning.
- Leaving the hardest pair to "whatever is left" without checking it.
- Rushing; a wrong pair costs more than a slow one.
`, [
  matchEx({
    slug: 'match-status-codes', title: 'Status codes',
    prompt: 'Match each situation with the status the expense API returns.',
    pairs: [
      ['The body has `amountCents: -5`', '422 Unprocessable'],
      ['A PATCH carries version 3 but the expense is at 4', '409 Conflict'],
      ['`GET /api/expenses/e999` for a missing id', '404 Not Found'],
      ['No session token was sent', '401 Unauthorized'],
      ['A new expense was stored', '201 Created'],
    ],
    hints: ['Separate "the request is wrong" from "the request is out of date".'],
    explanation: 'Validation failures are 422, stale versions are 409, missing resources 404, missing credentials 401, and a successful create is 201. One error envelope carries all of them, so the client maps them in one place.',
    skills: ['http-semantics', 'error-contracts'],
  }),
  matchEx({
    slug: 'match-money-tools', title: 'Money tools',
    prompt: 'Match each money task with the technique the tracker uses.',
    pairs: [
      ['Turn typed text into cents', 'Regex parse with padEnd'],
      ['Show cents to a person', 'Intl.NumberFormat at render'],
      ['Split a bill unevenly', 'Largest remainder allocation'],
      ['Apply a tax rate', 'Basis points then Math.round'],
      ['Style the cents smaller', 'formatToParts by type'],
    ],
    hints: ['Only one of these produces a display string.'],
    explanation: 'Each money operation keeps integers as long as possible: parsing never creates a float, splitting and rates round exactly once, and only the formatter at the very edge produces dollars.',
  }),
  matchEx({
    slug: 'match-state-homes', title: 'Where state lives',
    prompt: 'Match each piece of data with where the tracker keeps it.',
    pairs: [
      ['The list of expenses', 'byId and ids in the reducer'],
      ['The visible total', 'A selector over state'],
      ['Field error messages', 'Derived from form values'],
      ['A half-typed expense', 'A draft in storage'],
      ['An unconfirmed delete', 'An op in the outbox'],
    ],
    hints: ['Derived data is computed, never stored.'],
    explanation: 'Source data is stored once (the reducer, drafts, the outbox) and everything derivable (totals, errors) is computed from it, so nothing can drift out of sync.',
    skills: ['state-management'],
  }),
  matchEx({
    slug: 'match-sync-outcomes', title: 'Sync outcomes',
    prompt: 'Match each sync event with what the client does.',
    pairs: [
      ['A network error while flushing', 'Stop and keep the op queued'],
      ['A validation error on a queued op', 'Drop it and report it'],
      ['A create succeeds with id e93', 'Remap later ops from c-1'],
      ['A 409 with no overlapping fields', 'Merge and resend'],
      ['A 409 where both changed the note', 'Ask the user to choose'],
    ],
    hints: ['Temporary failures are retried; permanent ones are not.'],
    explanation: 'Network errors are temporary, so the queue waits. Validation errors are permanent, so they are reported instead of blocking the queue. Successful creates remap ids, and conflicts merge automatically unless both sides changed the same field.',
    skills: ['consistency'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Study a solution step by step

A worked example walks through a complete solution one step at a time. At each checkpoint, **predict the next step before revealing it**. Predicting forces you to run the logic yourself, so the explanation that follows either confirms your model or corrects it at the exact point it went wrong.

### Worked example

Problem: show "per day" advice for a $400.00 food budget with $300.00 spent on October 22.

1. Remaining: \`40000 - 30000 = 10000\` cents.
2. Days left including today: October has 31 days, so \`31 - 22 + 1 = 10\`.
3. Checkpoint: what is the allowance? Predict before reading on.
4. \`Math.floor(10000 / 10) = 1000\` cents, shown as \`$10.00 per day\`.

If you predicted 9 days, the step that corrected you (counting today) is the one to remember.

### Common mistakes

- Reading ahead without predicting. The checkpoint only works if you commit first.
- Treating a wrong prediction as failure. It is the most useful moment in the exercise.
- Skimming the final step. It ties the pieces together.
`, [
  stepsEx({
    slug: 'worked-lab-create-flow', title: 'From keystrokes to a stored expense',
    prompt: 'Goal: follow one expense from the form to the server. Predict each step.',
    steps: [
      { text: 'The user types amount `"8.5"`, picks `fun`, note `" Movie "`, date `2026-10-16`. `validateExpenseForm` finds no errors. Next, `toRequest` converts the values.',
        question: 'What is the request body?', options: ['`{ amountCents: 850, category: "fun", note: "Movie", spentOn: "2026-10-16" }`', '`{ amount: "8.5", category: "fun", note: " Movie ", date: "2026-10-16" }`', '`{ amountCents: 8.5, category: "fun", note: "Movie", spentOn: "2026-10-16" }`'], answer: 0 },
      { text: 'The form speaks contract types now: integer cents, a trimmed note, `spentOn`. The submit reducer moves to `submitting` with key `k1`, and the request times out.',
        question: 'The user clicks Retry. What key is sent?', options: ['`k1`', 'A new key', 'No key'], answer: 0 },
      { text: 'The retry reuses `k1`. The server had stored the first attempt, so it finds `k1` with the same fingerprint.',
        question: 'What does the server return?', options: ['The stored 201 response with the same expense', 'A new expense with a new id', '409 Conflict'], answer: 0 },
      { text: 'The stored response is replayed, so there is exactly one movie expense. The reducer dispatches `succeeded`, the list reducer handles `added`, and the row renders `$8.50` from cents at render time.' },
    ],
    hints: ['A retry is the same intended submission.'],
    explanation: 'The pieces of the course line up: strings in the form, contract types on the wire, an idempotency key that survives a retry, and formatting only at render time.',
    skills: ['idempotency', 'forms'],
  }),
  stepsEx({
    slug: 'worked-lab-budget-row', title: 'One budget row',
    prompt: 'Goal: build the food row for a $400.00 budget in October, with expenses of $125.00, $180.00 and $15.50 in October and $90.00 on September 30. Predict each step.',
    steps: [
      { text: '`spentByCategory` keeps only October expenses for food.',
        question: 'What is the food total in cents?', options: ['`32050`', '`41050`', '`30500`'], answer: 0 },
      { text: '`12500 + 18000 + 1550 = 32050`; the September expense is excluded by the month key. Now `budgetStatus(32050, 40000)` computes the percent with multiplication first.',
        question: 'What is the status?', options: ['`{ percent: 80, state: "warning" }`', '`{ percent: 80, state: "ok" }`', '`{ percent: 81, state: "warning" }`'], answer: 0 },
      { text: '`3205000 / 40000 = 80.125`, floored to 80, which meets the 80% warning threshold, and it is not over. The row also shows the remaining amount.',
        question: 'What does `formatRemaining(40000, 32050)` show?', options: ['`"$79.50 left"`', '`"$79.50 over"`', '`"-$79.50"`'], answer: 0 },
      { text: 'The row is `{ category: "food", spentCents: 32050, remainingCents: 7950, percent: 80, state: "warning" }` with the label `$79.50 left`. Every number came from integer math; only the label is formatted.' },
    ],
    hints: ['Filter by month first.'],
    explanation: 'A budget row is a chain of small pure functions: group by month and category, compute an exact percent, classify by cents, and format last.',
  }),
  stepsEx({
    slug: 'worked-lab-offline', title: 'An offline morning',
    prompt: 'Goal: follow the outbox through an offline session and a sync. Predict each step.',
    steps: [
      { text: 'Offline, the user adds a coffee: `create c-1 { amountCents: 450 }`. Then fixes it to $7.25 with a bagel note: `update c-1 { amountCents: 725, note: "Coffee + bagel" }`.',
        question: 'What is in the outbox?', options: ['One create with amount 725 and the note', 'A create and an update', 'Only the update'], answer: 0 },
      { text: 'The update folds into the create. The user also deletes an old expense `e5`. The outbox is `[create c-1, delete e5]`. The phone comes back online and flushes.',
        question: 'The create returns id `e93`. What happens to the queue?', options: ['Any later ops for c-1 are remapped to e93; the delete for e5 is sent next', 'The whole queue is cleared', 'The delete is skipped because a create for the same expense succeeded first'], answer: 0 },
      { text: 'Later ops for `c-1` (none here) would be remapped. The delete is sent next, but the network drops.',
        question: 'What remains queued?', options: ['`[delete e5]`', '`[]`', '`[create c-1, delete e5]`'], answer: 0 },
      { text: 'The failed delete stays at the head of the queue and will be retried with backoff. The UI keeps hiding `e5` because `applyPending` layers the queued delete over the server list.' },
    ],
    hints: ['A network error stops the loop without removing the op.'],
    explanation: 'Coalescing keeps the outbox small, ordered flushing keeps creates ahead of their edits, remapping connects client ids to server ids, and a network failure loses nothing.',
    skills: ['state-management', 'async-control-flow'],
  }),
  stepsEx({
    slug: 'worked-lab-conflict', title: 'Two devices, one lunch',
    prompt: 'Goal: resolve a concurrent edit with versions and a three-way merge. Predict each step.',
    steps: [
      { text: 'Base (version 3): `{ amountCents: 1200, note: "Lunch" }`. The phone changes the note to `"Lunch with Sam"`. Meanwhile the laptop saves amount `1250`, making the server copy version 4. The phone sends `{ version: 3, note: "Lunch with Sam" }`.',
        question: 'What does the server answer?', options: ['409 with the current version-4 copy', '200, because only the note field changed', '422, because version is invalid'], answer: 0 },
      { text: 'Version 3 is stale, so the server answers 409 with `current`. The phone merges base, mine and theirs.',
        question: 'What is the merge result?', options: ['`{ amountCents: 1250, note: "Lunch with Sam" }` with no conflicts', 'A conflict on `amountCents`', '`{ amountCents: 1200, note: "Lunch with Sam" }`'], answer: 0 },
      { text: 'Only the laptop changed the amount and only the phone changed the note, so both survive. The phone resends the diff against the new base.',
        question: 'What body does it send?', options: ['`{ version: 4, note: "Lunch with Sam" }`', '`{ version: 3, note: "Lunch with Sam" }`', '`{ version: 4, amountCents: 1250, note: "Lunch with Sam" }`'], answer: 0 },
      { text: 'Against base version 4, only the note differs, so the minimal patch carries version 4 and the note. The server accepts it and the expense becomes version 5 with both edits. No one was asked anything, and nothing was lost.' },
    ],
    hints: ['After merging, the server copy is the new base.'],
    explanation: 'Versions detect the stale write, the three-way merge keeps both non-overlapping edits, and the resend uses the server\'s version with a minimal diff, so the second attempt succeeds.',
    skills: ['consistency'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
