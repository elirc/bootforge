import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, stepsEx, code } from '../_lib.mjs';
import { t, ref, S, has, DB, P, TABLES, PRODUCT } from './_inv.mjs';

const M = 'catalog';

const NORMALIZE_SKU = `export function normalizeSku(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().toUpperCase().replace(/[\\s_]+/g, '-');
  if (s.length < 3 || s.length > 32) return null;
  return /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(s) ? s : null;
}`;

const ROW_TO_PRODUCT = `export function rowToProduct(row) {
  return {
    id: row.id, sku: row.sku, name: row.name,
    unitCostCents: row.unit_cost_cents, priceCents: row.price_cents,
    reorderPoint: row.reorder_point, reorderQty: row.reorder_qty,
    active: row.active === 1,
  };
}`;

// ---------- Lesson 1: the product model ----------

const productModel = lesson('product-model', 'The Product Model', `
## What you are building

Over this course you build the core of an **inventory manager**, the kind of back office a small shop or warehouse runs on. It tracks products, records every stock movement in a ledger, reserves stock for orders without overselling, raises low-stock alerts, imports and exports CSV, produces valuation and turnover reports, and keeps a tamper-evident audit log. Each lesson adds a layer on top of the previous one. Database exercises run **real SQLite** (\`node:sqlite\`, in memory); everything else is plain JavaScript.

It starts with the product. A product in this project looks like this:

\`\`\`js
{ id: 1, sku: 'WID-001', name: 'Widget',
  unitCostCents: 250, priceCents: 500,
  reorderPoint: 10, reorderQty: 50, active: true }
\`\`\`

### Money is integer cents

\`0.1 + 0.2\` is \`0.30000000000000004\` in JavaScript, and \`19.99 * 100\` is \`1998.9999999999998\`. An inventory system multiplies prices by quantities all day, so those tiny errors add up into reports that do not balance. The fix is simple: store and compute money as **whole cents** (\`Number.isInteger\`), and only turn it into \`"$19.99"\` at the edge, for display.

### Worked example: parsing a price without floats

\`\`\`js
function parseMoney(text) {
  const clean = text.trim().replace(/^\\$/, '').replaceAll(',', '');
  if (!/^\\d+(\\.\\d{1,2})?$/.test(clean)) return null;
  const [whole, frac = ''] = clean.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}
\`\`\`

Line 2 strips a leading \`$\` and thousands separators. Line 3 rejects anything that is not digits with at most two decimals. Line 4 splits on the dot, and line 5 builds cents from two integers: \`"19.99"\` becomes \`19 * 100 + 99 = 1999\`. No floating-point multiplication ever happens.

### SKUs are normalized once

A **SKU** (stock keeping unit) is the code people type, scan, and paste from spreadsheets. \`" wid-001 "\`, \`"WID_001"\`, and \`"WID-001"\` must all mean the same product, so the model normalizes SKUs (trim, uppercase, one separator) before anything compares or stores them.

### Common mistakes

- Multiplying a float price by 100 and truncating with \`Math.floor\`: \`19.99\` becomes 1998 cents.
- Comparing raw SKUs, so \`wid-001\` and \`WID-001\` become two products.
- Using \`||\` for numeric defaults: a reorder point of \`0\` is a real value. Use \`??\`.
`, [
  quiz({
    slug: 'quiz-integer-cents',
    prompt: 'Why does the inventory manager store `priceCents: 1999` instead of `price: 19.99`?',
    options: [
      'Integer arithmetic is exact, so sums and products of prices never drift by fractions of a cent',
      'SQLite stores REAL values as text, so a decimal price would sort alphabetically instead of by value',
      'Integers take less memory than decimal strings, which matters for catalogs with millions of rows',
      'JSON cannot carry numbers with a fractional part, so decimal prices would break the API responses',
    ],
    answer: 0,
    hints: ['Try `0.1 + 0.2` in your head.'],
    explanation: 'Binary floating point cannot represent most decimal fractions exactly, so repeated money math drifts. Whole cents are integers, and integer addition and multiplication are exact up to very large values.',
  }),
  outputEx({
    slug: 'output-float-money',
    prompt: 'Predict exactly what this prints.',
    code: code`
      console.log(0.1 + 0.2);
      console.log(0.1 + 0.2 === 0.3);
      console.log(10 + 20);
      console.log(19.99 * 100);
      console.log(Math.round(19.99 * 100));
    `,
    hints: ['Only one of the first two lines shows a "clean" number.'],
    explanation: 'Decimal fractions like 0.1 and 19.99 have no exact binary form, so the results are off by a tiny amount. Whole numbers (10 + 20) are exact. `Math.round` rescues the last line, but only because you remembered to round.',
  }),
  stepsEx({
    slug: 'worked-normalize-sku',
    title: 'Normalizing a SKU',
    prompt: 'Goal: turn whatever a person types into one canonical SKU, or `null` if it cannot be one. Rules: trim, uppercase, turn runs of spaces or underscores into one dash, 3 to 32 characters, letters and digits in dash-separated groups.',
    steps: [
      { text: 'Input: `"  wid_001 "`. First `trim()` and `toUpperCase()`.',
        question: 'What is the string after those two calls?', options: ['`"WID_001"`', '`"WID-001"`', '`"  WID_001 "`'], answer: 0 },
      { text: 'Now `"WID_001"`. Next, `replace(/[\\s_]+/g, "-")` turns each run of spaces or underscores into a single dash.',
        question: 'What does `"gad  __ 002"` become after trim, uppercase and this replace?', options: ['`"GAD-002"`', '`"GAD----002"`', '`"GAD-__-002"`'], answer: 0 },
      { text: 'The whole run `"  __ "` is one match, so it becomes one dash: `"GAD-002"`. Last, check the shape with `/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/` and the length.',
        question: 'Which input ends up as `null`?', options: ['`"bolt 7"`', '`"wid--001"`', '`"x9z"`'], answer: 1 },
      { text: '`"wid--001"` keeps its double dash (dashes are not collapsed), and the pattern requires letters or digits between dashes, so it is rejected. `"bolt 7"` becomes `"BOLT-7"` and `"x9z"` becomes `"X9Z"`, both valid.\n\n```js\nfunction normalizeSku(raw) {\n  if (typeof raw !== "string") return null;\n  const s = raw.trim().toUpperCase().replace(/[\\s_]+/g, "-");\n  if (s.length < 3 || s.length > 32) return null;\n  return /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(s) ? s : null;\n}\n```' },
    ],
    hints: ['Apply one transformation per step.'],
    explanation: 'Normalizing in one function means every later comparison (lookup, duplicate check, CSV import) sees the same canonical form. Rejecting odd shapes early keeps junk SKUs out of the database.',
    skills: ['crud-validation'],
  }),
  fnEx({
    slug: 'normalize-sku',
    title: 'Normalize a SKU',
    prompt: 'Export `normalizeSku(raw)`. Trim, uppercase, and replace each run of whitespace or underscores with one `-`. Return the result if it is 3 to 32 characters of letters/digits in dash-separated groups (`/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/`); otherwise return `null`. Non-strings return `null`.',
    fn: 'normalizeSku',
    starter: S('normalizeSku(raw)'),
    solution: NORMALIZE_SKU,
    cases: [
      { args: [' wid-001 '], expect: 'WID-001' },
      { args: ['gad 002'], expect: 'GAD-002' },
      { args: ['bol__003'], expect: 'BOL-003' },
      { args: ['ab'], expect: null },
      { args: ['WID--001'], expect: null },
      { args: ['-WID'], expect: null },
      { args: ['wid.001'], expect: null },
      { args: [42], expect: null },
      { args: ['ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456'], expect: null },
    ],
    hints: ['Do the replace after uppercasing.', 'Check the length before the pattern.'],
    explanation: 'Each rule is one step: clean, canonicalize, then validate. Dashes are not collapsed on purpose, so a typo like `WID--001` is rejected instead of silently becoming a different SKU.',
    skills: ['crud-validation', 'regex-basics'],
  }),
  fnEx({
    slug: 'parse-money',
    title: 'Parse a price into cents',
    prompt: 'Export `parseMoney(text)`. Accept an optional leading `$`, optional thousands commas (`1,234.50`), and at most two decimals. Return integer cents, built from the digits (no float multiplication). Return `null` for anything else: negatives, three decimals, misplaced commas, empty strings.',
    fn: 'parseMoney',
    starter: S('parseMoney(text)'),
    solution: `export function parseMoney(text) {
  if (typeof text !== 'string') return null;
  const s = text.trim().replace(/^\\$/, '');
  if (!/^(\\d{1,3}(,\\d{3})+|\\d+)(\\.\\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.replaceAll(',', '').split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}`,
    cases: [
      { args: ['12.34'], expect: 1234 },
      { args: ['12'], expect: 1200 },
      { args: ['12.5'], expect: 1250 },
      { args: ['$1,234.50'], expect: 123450 },
      { args: ['0.07'], expect: 7 },
      { args: ['19.99'], expect: 1999 },
      { args: ['1,23'], expect: null },
      { args: ['12.345'], expect: null },
      { args: ['-5'], expect: null },
      { args: [''], expect: null },
    ],
    hints: ['Validate the whole string with one regex before converting.', 'Split on "." and pad the fraction to two digits.'],
    explanation: 'Working on the digit strings means `"19.99"` becomes exactly 1999. The regex accepts either correctly grouped commas or plain digits, so `"1,23"` is rejected instead of being read as 123 dollars.',
    skills: ['crud-validation', 'regex-basics'],
  }),
  fnEx({
    slug: 'format-cents',
    title: 'Format cents for display',
    prompt: 'Export `formatCents(cents)`. Return a dollar string with thousands commas and two decimals: `123450` → `"$1,234.50"`, `-305` → `"-$3.05"`, `0` → `"$0.00"`.',
    fn: 'formatCents',
    starter: S('formatCents(cents)'),
    solution: `export function formatCents(cents) {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const dollars = String(Math.floor(abs / 100)).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ',');
  return sign + '$' + dollars + '.' + String(abs % 100).padStart(2, '0');
}`,
    cases: [
      { args: [123450], expect: '$1,234.50' },
      { args: [5], expect: '$0.05' },
      { args: [-305], expect: '-$3.05' },
      { args: [100000000], expect: '$1,000,000.00' },
      { args: [0], expect: '$0.00' },
      { args: [99999], expect: '$999.99' },
    ],
    hints: ['Handle the sign first, then work with the absolute value.', 'Insert commas into the dollar digits with a regex or a loop.'],
    explanation: 'Splitting off the sign avoids `Math.floor(-3.05) = -4` style surprises. Cents only become a string here, at the display edge; everything upstream stays an integer.',
  }),
  spotEx({
    slug: 'spot-margin',
    title: 'Margins are all or nothing',
    prompt: '`marginBps(500, 250)` should return `5000` (50% in basis points) but returns `10000`, and `marginBps(2000, 1200)` returns `0` instead of `4000`. Click the faulty line.',
    code: code`
      function marginBps(priceCents, unitCostCents) {
        if (priceCents === 0) return null;
        const profit = priceCents - unitCostCents;
        return Math.round(profit / priceCents) * 10000;
      }`,
    bugLines: [4],
    hints: ['What does `Math.round(0.4)` return?'],
    explanation: 'Line 4 rounds the fraction (0.5 or 0.4) to 0 or 1 before scaling. Scale first, then round: `Math.round(profit * 10000 / priceCents)`.',
    skills: ['debugging'],
  }),
  fnEx({
    slug: 'margin-bps',
    title: 'Margin in basis points',
    prompt: 'Export `marginBps(priceCents, unitCostCents)`: the gross margin `(price - cost) / price` in basis points (1% = 100 bps), rounded to the nearest whole number. Return `null` when the price is 0. A product sold below cost has a negative margin.',
    fn: 'marginBps',
    starter: S('marginBps(priceCents, unitCostCents)'),
    solution: `export function marginBps(priceCents, unitCostCents) {
  if (priceCents === 0) return null;
  return Math.round(((priceCents - unitCostCents) * 10000) / priceCents);
}`,
    cases: [
      { args: [500, 250], expect: 5000 },
      { args: [2000, 1200], expect: 4000 },
      { args: [15, 5], expect: 6667 },
      { args: [300, 450], expect: -5000 },
      { args: [0, 10], expect: null },
    ],
    hints: ['Multiply by 10000 before dividing.', "Return `null` before dividing when the price is 0; otherwise `Math.round((price - cost) * 10000 / price)` works for negative margins too."],
    explanation: 'Basis points keep the result an integer while preserving two decimal places of a percentage. Scaling before the division and rounding once keeps the answer exact to the nearest bp.',
  }),
  parsonsEx({
    slug: 'parsons-parse-money',
    title: 'Parse money without floats',
    prompt: 'Arrange the lines into `parseMoney(text)` so that `"19.99"` becomes exactly 1999.',
    lines: [
      'function parseMoney(text) {',
      "  const clean = text.trim().replace(/^\\$/, '').replaceAll(',', '');",
      '  if (!/^\\d+(\\.\\d{1,2})?$/.test(clean)) return null;',
      "  const [whole, frac = ''] = clean.split('.');",
      "  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));",
      '}',
    ],
    distractors: ['  return Math.floor(Number(clean) * 100);'],
    hints: ['Clean, validate, split, combine.'],
    explanation: 'The string is cleaned, validated, split into whole and fraction digits, then combined with integer math. The distractor multiplies a float and truncates, which turns 19.99 into 1998.',
  }),
  fillEx({
    slug: 'fill-product-rules',
    title: 'Product field rules',
    prompt: 'Complete the checks: prices must be whole cents and not negative, and a missing reorder point defaults to 0 (but an explicit 0 must be kept).',
    template: "if (!Number.___(input.priceCents) || input.priceCents ___ 0) errors.priceCents = 'must be whole cents >= 0';\nconst reorderPoint = input.reorderPoint ___ 0;",
    blanks: [['isInteger'], ['<'], ['??']],
    hints: ['One method checks for whole numbers. One operator only replaces null/undefined.'],
    explanation: '`Number.isInteger` rejects `19.99`, strings, and `NaN` in one call. `< 0` allows free items (price 0). `??` keeps an explicit `0`, while `||` would replace it.',
    skills: ['crud-validation'],
  }),
  fnEx({
    slug: 'validate-product',
    title: 'Validate a new product',
    prompt: `Export \`validateProduct(input)\`. Include your \`normalizeSku\` in the same file. Return \`{ ok: true, value }\` or \`{ ok: false, errors }\` where \`errors\` maps each bad field to a message:

- \`sku\`: must normalize, else \`'invalid sku'\`
- \`name\`: a string, trimmed, 1 to 120 characters, else \`'name must be 1-120 characters'\`
- \`unitCostCents\`, \`priceCents\`: integers >= 0, else \`'must be whole cents >= 0'\`
- \`reorderPoint\`, \`reorderQty\`: optional (default 0); if given, integers >= 0, else \`'must be a whole number >= 0'\`

\`value\` has exactly \`{ sku, name, unitCostCents, priceCents, reorderPoint, reorderQty }\` (normalized). Ignore any other input fields.`,
    fn: 'validateProduct',
    starter: S('validateProduct(input)'),
    solution: `${NORMALIZE_SKU}

export function validateProduct(input) {
  const errors = {};
  const sku = normalizeSku(input.sku);
  if (sku === null) errors.sku = 'invalid sku';
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 1 || name.length > 120) errors.name = 'name must be 1-120 characters';
  for (const f of ['unitCostCents', 'priceCents']) {
    if (!Number.isInteger(input[f]) || input[f] < 0) errors[f] = 'must be whole cents >= 0';
  }
  const counts = {};
  for (const f of ['reorderPoint', 'reorderQty']) {
    counts[f] = input[f] ?? 0;
    if (!Number.isInteger(counts[f]) || counts[f] < 0) errors[f] = 'must be a whole number >= 0';
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { sku, name, unitCostCents: input.unitCostCents, priceCents: input.priceCents, ...counts } };
}`,
    cases: [
      { args: [{ sku: ' wid-001', name: ' Widget ', unitCostCents: 250, priceCents: 500 }],
        expect: { ok: true, value: { sku: 'WID-001', name: 'Widget', unitCostCents: 250, priceCents: 500, reorderPoint: 0, reorderQty: 0 } } },
      { args: [{ id: 99, sku: 'BOL-003', name: 'Bolt', unitCostCents: 0, priceCents: 0, reorderPoint: 0, reorderQty: 500, active: false }],
        expect: { ok: true, value: { sku: 'BOL-003', name: 'Bolt', unitCostCents: 0, priceCents: 0, reorderPoint: 0, reorderQty: 500 } } },
      { args: [{ sku: 'x', name: '  ', unitCostCents: 2.5, priceCents: -1 }],
        expect: { ok: false, errors: { sku: 'invalid sku', name: 'name must be 1-120 characters', unitCostCents: 'must be whole cents >= 0', priceCents: 'must be whole cents >= 0' } } },
      { args: [{ sku: 'GAD-002', name: 'Gadget', unitCostCents: 1200, priceCents: '2000', reorderPoint: -1, reorderQty: 1.5 }],
        expect: { ok: false, errors: { priceCents: 'must be whole cents >= 0', reorderPoint: 'must be a whole number >= 0', reorderQty: 'must be a whole number >= 0' } } },
    ],
    hints: ['Collect every error before returning, do not stop at the first.', 'Use `??` for the optional counts so an explicit 0 survives.'],
    explanation: 'Building `value` field by field means unknown inputs like `id` and `active` never reach the database. Collecting all errors lets a form or a CSV import report every problem with a row at once.',
    skills: ['crud-validation'],
    reviewOf: ref(M, 'product-model', 'apply-product-patch'),
  }),
  fnEx({
    slug: 'allocate-cents',
    title: 'Split freight across lines',
    prompt: 'A shipment\'s freight charge is spread over its lines in proportion to their weights, to get landed unit costs. Export `allocateCents(totalCents, weights)` returning integer shares that add up to exactly `totalCents`. Give each line `floor(total * w / sum)`, then hand the leftover cents one at a time to the lines with the largest remainders (ties go to the earlier line).',
    fn: 'allocateCents',
    starter: S('allocateCents(totalCents, weights)'),
    solution: `export function allocateCents(totalCents, weights) {
  const sum = weights.reduce((a, w) => a + w, 0);
  const shares = weights.map((w) => Math.floor((totalCents * w) / sum));
  const rems = weights.map((w, i) => ({ i, rem: (totalCents * w) % sum }));
  let left = totalCents - shares.reduce((a, s) => a + s, 0);
  rems.sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (let k = 0; k < left; k++) shares[rems[k].i] += 1;
  return shares;
}`,
    cases: [
      { args: [1000, [1, 1, 1]], expect: [334, 333, 333] },
      { args: [100, [3, 1]], expect: [75, 25] },
      { args: [1001, [2, 1, 1]], expect: [501, 250, 250] },
      { args: [0, [1, 2]], expect: [0, 0] },
      { args: [5, [1, 1, 1, 1, 1, 1]], expect: [1, 1, 1, 1, 1, 0] },
      { args: [10, [1, 3]], expect: [3, 7] },
    ],
    hints: ['Compare integer remainders `(total * w) % sum`, not float fractions.', 'Sort indexes by remainder descending, then index ascending.'],
    explanation: 'Rounding every share independently can make the parts add up to one cent more or less than the total. The largest-remainder method floors everything, then distributes exactly the missing cents, so the books always balance.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'apply-product-patch',
    title: 'Challenge: apply a product edit',
    difficulty: 3,
    prompt: `Export \`applyProductPatch(product, patch)\` for editing an existing product.

- Allowed fields: \`name\`, \`unitCostCents\`, \`priceCents\`, \`reorderPoint\`, \`reorderQty\`, \`active\`.
- \`sku\` or \`id\` in the patch → error \`'<field> cannot change'\`. Any other unknown field → \`'unknown field'\`.
- Validate given fields with the same rules as \`validateProduct\` (\`name\` trimmed 1-120: \`'name must be 1-120 characters'\`; cents: \`'must be whole cents >= 0'\`; counts: \`'must be a whole number >= 0'\`); \`active\` must be a boolean: \`'must be true or false'\`.
- An empty patch → \`{ ok: false, errors: { patch: 'no fields to update' } }\`.
- Success: \`{ ok: true, value, changed }\`. \`value\` is a **new** object (never mutate \`product\`), \`changed\` lists fields whose value actually differs, in the allowed-field order above.`,
    starter: S('applyProductPatch(product, patch)'),
    solution: `const ALLOWED = ['name', 'unitCostCents', 'priceCents', 'reorderPoint', 'reorderQty', 'active'];

export function applyProductPatch(product, patch) {
  const keys = Object.keys(patch);
  if (keys.length === 0) return { ok: false, errors: { patch: 'no fields to update' } };
  const errors = {};
  const clean = {};
  for (const k of keys) {
    const v = patch[k];
    if (k === 'sku' || k === 'id') errors[k] = k + ' cannot change';
    else if (!ALLOWED.includes(k)) errors[k] = 'unknown field';
    else if (k === 'name') {
      const name = typeof v === 'string' ? v.trim() : '';
      if (name.length < 1 || name.length > 120) errors.name = 'name must be 1-120 characters';
      else clean.name = name;
    } else if (k === 'active') {
      if (typeof v !== 'boolean') errors.active = 'must be true or false';
      else clean.active = v;
    } else if (!Number.isInteger(v) || v < 0) {
      errors[k] = k.endsWith('Cents') ? 'must be whole cents >= 0' : 'must be a whole number >= 0';
    } else clean[k] = v;
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  const value = { ...product, ...clean };
  const changed = ALLOWED.filter((k) => k in clean && clean[k] !== product[k]);
  return { ok: true, value, changed };
}`,
    tests: [
      t('applies valid changes and lists them', `${has('applyProductPatch')} ${PRODUCT} const p = product(); const r = mod.applyProductPatch(p, { priceCents: 550, name: ' Widget XL ' }); assert.deepStrictEqual(r, { ok: true, value: product({ priceCents: 550, name: 'Widget XL' }), changed: ['name', 'priceCents'] });`),
      t('does not mutate the original', `${has('applyProductPatch')} ${PRODUCT} const p = product(); const r = mod.applyProductPatch(p, { active: false }); assert.deepStrictEqual(p, product()); assert.notStrictEqual(r.value, p); assert.deepStrictEqual(r.changed, ['active']);`),
      t('unchanged values are not reported', `${has('applyProductPatch')} ${PRODUCT} const r = mod.applyProductPatch(product(), { priceCents: 500, reorderQty: 60 }); assert.equal(r.ok, true); assert.deepStrictEqual(r.changed, ['reorderQty']);`),
      t('rejects identity and unknown fields', `${has('applyProductPatch')} ${PRODUCT} assert.deepStrictEqual(mod.applyProductPatch(product(), { sku: 'NEW-1', id: 7, color: 'red' }), { ok: false, errors: { sku: 'sku cannot change', id: 'id cannot change', color: 'unknown field' } });`),
      t('validates values', `${has('applyProductPatch')} ${PRODUCT} assert.deepStrictEqual(mod.applyProductPatch(product(), { name: '', unitCostCents: 1.5, reorderPoint: -2, active: 'yes' }), { ok: false, errors: { name: 'name must be 1-120 characters', unitCostCents: 'must be whole cents >= 0', reorderPoint: 'must be a whole number >= 0', active: 'must be true or false' } });`),
      t('empty patch', `${has('applyProductPatch')} ${PRODUCT} assert.deepStrictEqual(mod.applyProductPatch(product(), {}), { ok: false, errors: { patch: 'no fields to update' } });`),
    ],
    hints: ['Loop over the patch keys and sort each into an error or a clean value.', 'Build `value` with a spread so the original stays untouched.', 'Compute `changed` by filtering the allowed list against the clean values.'],
    explanation: 'An edit is a different contract from a create: identity fields are frozen, every field is optional, and the caller needs to know what actually changed (the audit log in the last module records exactly that list). Spreading into a new object keeps the old version available for the before/after comparison.',
    skills: ['crud-validation', 'immutability'],
  }),
]);

// ---------- Lesson 2: catalog schema & repository ----------

const PRODUCTS_DOC = [
  '```sql',
  'CREATE TABLE products(',
  '  id              INTEGER PRIMARY KEY,',
  '  sku             TEXT NOT NULL UNIQUE CHECK(length(sku) BETWEEN 3 AND 32),',
  '  name            TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 120),',
  '  unit_cost_cents INTEGER NOT NULL CHECK(unit_cost_cents >= 0),',
  '  price_cents     INTEGER NOT NULL CHECK(price_cents >= 0),',
  '  reorder_point   INTEGER NOT NULL DEFAULT 0 CHECK(reorder_point >= 0),',
  '  reorder_qty     INTEGER NOT NULL DEFAULT 0 CHECK(reorder_qty >= 0),',
  '  active          INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0, 1))',
  ');',
  '```',
].join('\n');

const NO_DEPS = ['products', 'stock_movements', 'stock_levels', 'reservations', 'alerts', 'audit_log'];
const CATALOG = P(['stock_levels', 'reservations', 'alerts', 'audit_log']);

const INSERT_PRODUCT = `export function insertProduct(db, p) {
  try {
    const r = db.prepare('INSERT INTO products(sku, name, unit_cost_cents, price_cents, reorder_point, reorder_qty) VALUES (?, ?, ?, ?, ?, ?)')
      .run(p.sku, p.name, p.unitCostCents, p.priceCents, p.reorderPoint, p.reorderQty);
    return { ok: true, id: Number(r.lastInsertRowid) };
  } catch (err) {
    if (/UNIQUE constraint failed: products\\.sku/.test(err.message)) return { ok: false, error: 'sku_taken' };
    throw err;
  }
}`;

const catalogSchema = lesson('catalog-schema', 'Catalog Schema & Repository', `
## The products table

The validated product needs a home. This is the project's \`products\` table, in real SQLite:

${PRODUCTS_DOC}

A few decisions are worth calling out:

1. **\`sku\` is \`UNIQUE\`, and stored normalized.** Because every SKU passes through \`normalizeSku\` before it is written or looked up, a plain unique index is enough to stop duplicates. Without normalization you would need case-insensitive tricks everywhere.
2. **Money columns end in \`_cents\` and are integers.** The name says the unit, so nobody stores dollars by accident.
3. **\`active\` instead of deleting.** Once a product has stock movements, those ledger rows reference it forever. Deleting it would orphan history, so the catalog **archives** it (\`active = 0\`). A product with no history can still be deleted outright.
4. **\`CHECK\` constraints repeat the validator's rules.** The validator gives friendly messages; the constraint is the guarantee that a script or a future import path cannot store a negative price.

### Worked example: insert and detect a duplicate SKU

\`\`\`js
function insertProduct(db, p) {
  try {
    const r = db.prepare('INSERT INTO products(sku, name, unit_cost_cents, price_cents, reorder_point, reorder_qty) VALUES (?, ?, ?, ?, ?, ?)')
      .run(p.sku, p.name, p.unitCostCents, p.priceCents, p.reorderPoint, p.reorderQty);
    return { ok: true, id: Number(r.lastInsertRowid) };
  } catch (err) {
    if (/UNIQUE constraint failed: products\\.sku/.test(err.message)) return { ok: false, error: 'sku_taken' };
    throw err;
  }
}
\`\`\`

Every value goes through a \`?\` placeholder. The unique index, not a separate "does it exist?" query, decides whether the SKU is taken, so two imports racing each other cannot both win. Only the duplicate-SKU error becomes a result; anything else (a broken \`CHECK\`, a closed connection) is rethrown, because hiding it would hide a bug.

### Common mistakes

- Checking "does this SKU exist?" with a \`SELECT\` and then inserting. Between the two, another writer can insert the same SKU.
- Catching **every** error as "sku taken", which turns real bugs into misleading messages.
- Building \`LIKE\` patterns from user input without escaping \`%\` and \`_\`, so a search for \`50%\` matches everything starting with 50.
- Hard-deleting products that have history.
`, [
  quiz({
    slug: 'quiz-unique-not-select',
    prompt: 'Why does `insertProduct` rely on the `UNIQUE` constraint instead of running `SELECT ... WHERE sku = ?` first?',
    options: [
      'The constraint check and the insert are one atomic step, so two writers cannot both insert the same SKU',
      'A SELECT cannot use a placeholder for the SKU, so the check would need unsafe string concatenation',
      'A UNIQUE constraint lets the insert skip the CHECK constraints, so validation runs one time less',
      'SQLite forbids reading a table and then writing to it on the same connection outside a transaction',
    ],
    answer: 0,
    hints: ['What can happen between the SELECT and the INSERT?'],
    explanation: 'Check-then-insert leaves a gap where another writer can slip in. The unique index is enforced inside the write itself, so the database is the single referee.',
    skills: ['schema-design'],
  }),
  flashcard({
    slug: 'card-archive-not-delete',
    front: 'Why does the catalog archive (`active = 0`) a product instead of deleting it once it has stock movements?',
    back: 'Ledger rows reference the product forever. Deleting it would break the foreign key or orphan history; archiving hides it from active lists while history, reports, and audits stay intact.',
    explanation: 'Inventory history is evidence: valuations and audits need it long after a product stops being sold.',
  }),
  stepsEx({
    slug: 'worked-upsert',
    title: 'Insert or update by SKU',
    prompt: 'Goal: a supplier sends an updated product list. Each SKU should be inserted if new and updated if it already exists, in one statement.',
    steps: [
      { text: 'A plain `INSERT` fails with `UNIQUE constraint failed: products.sku` when the SKU exists. SQLite supports an **upsert**: `INSERT ... ON CONFLICT(sku) DO UPDATE SET ...`.',
        question: 'Inside `DO UPDATE SET`, how do you refer to the value the INSERT tried to write?', options: ['`excluded.name`', '`new.name`', '`VALUES(name)`'], answer: 0 },
      { text: 'SQLite names the rejected row `excluded`. So `name = excluded.name` copies the incoming name onto the existing row:\n\n```sql\nINSERT INTO products(sku, name, unit_cost_cents, price_cents)\nVALUES (?, ?, ?, ?)\nON CONFLICT(sku) DO UPDATE SET\n  name = excluded.name,\n  unit_cost_cents = excluded.unit_cost_cents,\n  price_cents = excluded.price_cents;\n```',
        question: 'The existing row has `reorder_point = 25`. The upsert does not list `reorder_point` in `SET`. What is it afterwards?', options: ['25, unchanged', '0, the column default', 'NULL'], answer: 0 },
      { text: 'Only the listed columns change, so local settings like the reorder point survive a supplier update. One catch: the statement alone does not tell you whether it inserted or updated.',
        question: 'If you need separate "inserted" and "updated" counts, what is the simplest option inside one transaction?', options: ['Look up the SKU first, then INSERT or UPDATE', 'Compare `lastInsertRowid` with the previous max id', 'Count rows before and after the batch'], answer: 0 },
      { text: 'Inside a transaction on a single connection, a lookup followed by a write is safe: nothing else can write in between. That is how the challenge in this lesson counts inserted, updated and unchanged rows, all or nothing.' },
    ],
    hints: ['Look for the name SQLite gives the row that hit the conflict.'],
    explanation: 'Upserts make "insert or update" one statement and leave unlisted columns alone. When you need per-row outcomes, a transaction gives you a safe place to look before you write.',
    skills: ['schema-design'],
  }),
  codeEx({
    slug: 'create-products-table',
    title: 'Create the products table',
    prompt: 'Export `createProductsTable(db)`. Create the `products` table exactly as in the lesson: `id INTEGER PRIMARY KEY`; `sku` text, required, unique, length 3-32; `name` text, required, length 1-120; `unit_cost_cents` and `price_cents` integers, required, >= 0; `reorder_point` and `reorder_qty` integers, required, default 0, >= 0; `active` integer, required, default 1, only 0 or 1.',
    starter: S('createProductsTable(db)'),
    solution: `export function createProductsTable(db) {
  db.exec(\`CREATE TABLE products(
    id INTEGER PRIMARY KEY,
    sku TEXT NOT NULL UNIQUE CHECK(length(sku) BETWEEN 3 AND 32),
    name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 120),
    unit_cost_cents INTEGER NOT NULL CHECK(unit_cost_cents >= 0),
    price_cents INTEGER NOT NULL CHECK(price_cents >= 0),
    reorder_point INTEGER NOT NULL DEFAULT 0 CHECK(reorder_point >= 0),
    reorder_qty INTEGER NOT NULL DEFAULT 0 CHECK(reorder_qty >= 0),
    active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0, 1))
  )\`);
}`,
    tests: [
      t('defaults apply', `${has('createProductsTable')} ${DB} mod.createProductsTable(db); db.prepare("INSERT INTO products(sku, name, unit_cost_cents, price_cents) VALUES ('WID-001', 'Widget', 250, 500)").run(); assert.deepStrictEqual(plain(db.prepare('SELECT reorder_point, reorder_qty, active FROM products').get()), { reorder_point: 0, reorder_qty: 0, active: 1 });`),
      t('sku is unique and sized', `${has('createProductsTable')} ${DB} mod.createProductsTable(db); const ins = (sku) => db.prepare("INSERT INTO products(sku, name, unit_cost_cents, price_cents) VALUES (?, 'A', 1, 1)").run(sku); ins('ABC'); assert.throws(() => ins('ABC')); assert.throws(() => ins('AB')); assert.throws(() => ins('X'.repeat(33)));`),
      t('money and counts cannot be negative', `${has('createProductsTable')} ${DB} mod.createProductsTable(db); assert.throws(() => db.prepare("INSERT INTO products(sku, name, unit_cost_cents, price_cents) VALUES ('AAA', 'A', -1, 1)").run()); assert.throws(() => db.prepare("INSERT INTO products(sku, name, unit_cost_cents, price_cents) VALUES ('AAB', 'A', 1, -1)").run()); assert.throws(() => db.prepare("INSERT INTO products(sku, name, unit_cost_cents, price_cents, reorder_point) VALUES ('AAC', 'A', 1, 1, -5)").run()); assert.throws(() => db.prepare("INSERT INTO products(sku, name, unit_cost_cents, price_cents, reorder_qty) VALUES ('AAD', 'A', 1, 1, -5)").run());`),
      t('name and active rules', `${has('createProductsTable')} ${DB} mod.createProductsTable(db); assert.throws(() => db.prepare("INSERT INTO products(sku, name, unit_cost_cents, price_cents) VALUES ('AAA', '', 1, 1)").run()); assert.throws(() => db.prepare("INSERT INTO products(sku, name, unit_cost_cents, price_cents, active) VALUES ('AAB', 'A', 1, 1, 2)").run()); assert.throws(() => db.prepare("INSERT INTO products(sku, unit_cost_cents, price_cents) VALUES ('AAC', 1, 1)").run());`),
    ],
    hints: ['One `CREATE TABLE` inside `db.exec`.', 'Combine `NOT NULL DEFAULT ... CHECK(...)` on the count columns.'],
    explanation: 'Every validator rule now has a database twin. Even code that bypasses `validateProduct` cannot store a duplicate SKU, a negative price, or an `active` value other than 0 or 1.',
    skills: ['schema-design'],
  }),
  fnEx({
    slug: 'row-to-product',
    title: 'Map a row to a product',
    prompt: 'Export `rowToProduct(row)`. Turn a `products` row into a domain product with exactly `id, sku, name, unitCostCents, priceCents, reorderPoint, reorderQty, active`, where `active` is a boolean (`1` → `true`). Drop any other columns.',
    fn: 'rowToProduct',
    starter: S('rowToProduct(row)'),
    solution: ROW_TO_PRODUCT,
    cases: [
      { args: [{ id: 1, sku: 'WID-001', name: 'Widget', unit_cost_cents: 250, price_cents: 500, reorder_point: 10, reorder_qty: 50, active: 1 }],
        expect: { id: 1, sku: 'WID-001', name: 'Widget', unitCostCents: 250, priceCents: 500, reorderPoint: 10, reorderQty: 50, active: true } },
      { args: [{ id: 7, sku: 'OLD-7', name: 'Old', unit_cost_cents: 0, price_cents: 0, reorder_point: 0, reorder_qty: 0, active: 0, on_hand: 12 }],
        expect: { id: 7, sku: 'OLD-7', name: 'Old', unitCostCents: 0, priceCents: 0, reorderPoint: 0, reorderQty: 0, active: false } },
      { args: [{"id":3,"sku":"BOL-003","name":"Bolt","unit_cost_cents":5,"price_cents":15,"reorder_point":100,"reorder_qty":500,"active":1,"reserved":4,"created_at":99}], expect: {"id":3,"sku":"BOL-003","name":"Bolt","unitCostCents":5,"priceCents":15,"reorderPoint":100,"reorderQty":500,"active":true}, label: "edge: active product with extra columns and distinct numbers" },
    ],
    hints: ['List every field explicitly; `active` needs a comparison.', "Read the snake_case columns (`unit_cost_cents`) into camelCase keys (`unitCostCents`). Do not spread `row`, or extra columns leak into the product."],
    explanation: 'SQLite has no boolean type, so `active` is stored as 0/1 and converted at the edge. Explicit mapping also drops columns like `on_hand` that a joined query might add.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-insert-product',
    title: 'Insert with a duplicate check',
    prompt: 'Arrange the lines into `insertProduct(db, p)` so a duplicate SKU returns `{ ok: false, error: "sku_taken" }` and every other error is rethrown.',
    lines: [
      'function insertProduct(db, p) {',
      '  try {',
      '    const r = insertStmt.run(p.sku, p.name, p.unitCostCents, p.priceCents, p.reorderPoint, p.reorderQty);',
      '    return { ok: true, id: Number(r.lastInsertRowid) };',
      '  } catch (err) {',
      '    if (/UNIQUE constraint failed: products\\.sku/.test(err.message)) return { ok: false, error: "sku_taken" };',
      '    throw err;',
      '  }',
      '}',
    ],
    distractors: ['    return { ok: false, error: "sku_taken" };'],
    hints: ['Only one specific error becomes a result.'],
    explanation: 'The insert runs inside `try`; the catch block turns only the unique-SKU failure into a result and rethrows anything else. The distractor would label every failure (including real bugs) as a duplicate SKU.',
  }),
  codeEx({
    slug: 'insert-product',
    title: 'Insert a product',
    prompt: 'Export `insertProduct(db, p)`. `p` is a validated value `{ sku, name, unitCostCents, priceCents, reorderPoint, reorderQty }`. Insert it with placeholders and return `{ ok: true, id }` (a plain number). If the SKU already exists return `{ ok: false, error: \'sku_taken\' }`. Rethrow any other error. Products 1-3 (`WID-001`, `GAD-002`, `BOL-003`) are already in the table.',
    starter: S('insertProduct(db, p)'),
    solution: INSERT_PRODUCT,
    tests: [
      t('inserts and returns the id', `${has('insertProduct')} ${CATALOG} const r = mod.insertProduct(db, { sku: 'NUT-004', name: "Nut 'n' bolt", unitCostCents: 3, priceCents: 10, reorderPoint: 200, reorderQty: 1000 }); assert.deepStrictEqual(r, { ok: true, id: 4 }); assert.deepStrictEqual(plain(db.prepare('SELECT sku, name, reorder_qty FROM products WHERE id = 4').get()), { sku: 'NUT-004', name: "Nut 'n' bolt", reorder_qty: 1000 });`),
      t('duplicate sku', `${has('insertProduct')} ${CATALOG} assert.deepStrictEqual(mod.insertProduct(db, { sku: 'WID-001', name: 'Again', unitCostCents: 1, priceCents: 1, reorderPoint: 0, reorderQty: 0 }), { ok: false, error: 'sku_taken' }); assert.equal(count('products'), 3);`),
      t('other errors are rethrown', `${has('insertProduct')} ${CATALOG} assert.throws(() => mod.insertProduct(db, { sku: 'NEG-001', name: 'Bad', unitCostCents: -1, priceCents: 1, reorderPoint: 0, reorderQty: 0 }), /CHECK/);`),
    ],
    hints: ['`run()` returns `{ changes, lastInsertRowid }`.', 'Test `err.message` for the unique-constraint text on `products.sku`.'],
    explanation: 'The unique index decides whether a SKU is taken, atomically with the insert. Narrowing the catch to that one message keeps genuine failures loud.',
    skills: ['schema-design', 'error-handling'],
  }),
  codeEx({
    slug: 'find-by-sku',
    title: 'Find a product by SKU',
    prompt: 'Export `findBySku(db, raw)`. Normalize `raw` with your `normalizeSku`, look the product up with a placeholder, and return it mapped with your `rowToProduct`, or `null` if the SKU is invalid or unknown. Put both helpers in the same file.',
    starter: S('findBySku(db, raw)'),
    solution: `${NORMALIZE_SKU}

${ROW_TO_PRODUCT}

export function findBySku(db, raw) {
  const sku = normalizeSku(raw);
  if (sku === null) return null;
  const row = db.prepare('SELECT * FROM products WHERE sku = ?').get(sku);
  return row ? rowToProduct(row) : null;
}`,
    tests: [
      t('finds by messy input', `${has('findBySku')} ${CATALOG} assert.deepStrictEqual(mod.findBySku(db, ' gad_002 '), { id: 2, sku: 'GAD-002', name: 'Gadget', unitCostCents: 1200, priceCents: 2000, reorderPoint: 5, reorderQty: 20, active: true });`),
      t('unknown or invalid', `${has('findBySku')} ${CATALOG} assert.equal(mod.findBySku(db, 'ZZZ-999'), null); assert.equal(mod.findBySku(db, 'x'), null); assert.equal(mod.findBySku(db, "WID-001' OR '1'='1"), null);`),
      t('archived products are still found', `${has('findBySku')} ${CATALOG} db.exec('UPDATE products SET active = 0 WHERE id = 3'); assert.equal(mod.findBySku(db, 'bol-003').active, false);`),
    ],
    hints: ['Normalize first; an invalid SKU never reaches SQL.', "`get` returns `undefined` when no row matches, so turn that into `null`; archived products are still rows, so do not filter on `active`."],
    explanation: 'Because SKUs are stored normalized, normalizing the input is all it takes to make lookups forgiving of case and spacing. The placeholder keeps a hostile string as plain data.',
    skills: ['injection-defense'],
  }),
  spotEx({
    slug: 'spot-search-injection',
    title: 'Searching for O\'Brien',
    prompt: 'Searching the catalog for `O\'Brien Hinge` throws `SQLITE_ERROR: near "Brien": syntax error`. Click the line that causes it.',
    code: code`
      function searchProducts(db, q) {
        const pattern = '%' + q + '%';
        const sql = \`SELECT id, sku, name FROM products WHERE name LIKE '\${pattern}' ORDER BY sku\`;
        return db.prepare(sql).all();
      }`,
    bugLines: [3],
    hints: ['Where does the quote in the input end up?'],
    explanation: 'Line 3 pastes user input into the SQL text, so the apostrophe closes the string literal early. The same hole lets an attacker inject SQL. Use `WHERE name LIKE ?` and pass `pattern` to `.all(pattern)`.',
    skills: ['injection-defense', 'debugging'],
  }),
  codeEx({
    slug: 'search-products',
    title: 'Search the catalog',
    prompt: `Export \`searchProducts(db, { q = '', activeOnly = true, limit = 20 } = {})\`. Return \`[{ id, sku, name }]\` for products whose SKU **or** name contains \`q\` (case-insensitive), ordered by SKU.

- Escape \`%\`, \`_\` and your escape character in \`q\` so they match literally (use \`LIKE ? ESCAPE '!'\` and prefix each of \`!\`, \`%\`, \`_\` with \`!\`).
- \`activeOnly\` hides archived products.
- Clamp \`limit\` to 1..100.`,
    starter: S("searchProducts(db, { q = '', activeOnly = true, limit = 20 } = {})"),
    solution: `export function searchProducts(db, { q = '', activeOnly = true, limit = 20 } = {}) {
  const pattern = '%' + q.replace(/[!%_]/g, (c) => '!' + c) + '%';
  const n = Math.min(100, Math.max(1, Math.trunc(limit)));
  const sql = "SELECT id, sku, name FROM products WHERE (sku LIKE ? ESCAPE '!' OR name LIKE ? ESCAPE '!')"
    + (activeOnly ? ' AND active = 1' : '') + ' ORDER BY sku LIMIT ?';
  return db.prepare(sql).all(pattern, pattern, n).map((r) => ({ id: r.id, sku: r.sku, name: r.name }));
}`,
    tests: [
      t('matches sku or name, case-insensitive', `${has('searchProducts')} ${CATALOG} assert.deepStrictEqual(mod.searchProducts(db, { q: 'GET' }), [{ id: 2, sku: 'GAD-002', name: 'Gadget' }, { id: 1, sku: 'WID-001', name: 'Widget' }]); assert.deepStrictEqual(mod.searchProducts(db, { q: '003' }).map((p) => p.id), [3]);`),
      t('empty query lists all active, sorted', `${has('searchProducts')} ${CATALOG} db.exec('UPDATE products SET active = 0 WHERE id = 2'); assert.deepStrictEqual(mod.searchProducts(db).map((p) => p.sku), ['BOL-003', 'WID-001']); assert.deepStrictEqual(mod.searchProducts(db, { activeOnly: false }).map((p) => p.sku), ['BOL-003', 'GAD-002', 'WID-001']);`),
      t('wildcards match literally', `${has('searchProducts')} ${CATALOG} db.exec("INSERT INTO products(id, sku, name, unit_cost_cents, price_cents) VALUES (4, 'PCT-50', '50% off sign', 1, 1), (5, 'PCT-51', '500 labels', 1, 1), (6, 'BNG-1', 'Bang! sticker', 1, 1)"); assert.deepStrictEqual(mod.searchProducts(db, { q: '50%' }).map((p) => p.id), [4]); assert.deepStrictEqual(mod.searchProducts(db, { q: '_' }), []); assert.deepStrictEqual(mod.searchProducts(db, { q: 'g!' }).map((p) => p.id), [6]);`),
      t('limit is clamped', `${has('searchProducts')} ${CATALOG} assert.equal(mod.searchProducts(db, { limit: 2 }).length, 2); assert.equal(mod.searchProducts(db, { limit: 0 }).length, 1); assert.equal(mod.searchProducts(db, { limit: 5000 }).length, 3);`),
      t('quotes are data', `${has('searchProducts')} ${CATALOG} assert.deepStrictEqual(mod.searchProducts(db, { q: "O'Brien" }), []);`),
    ],
    hints: ['Escape first, then wrap in `%...%`.', 'The same pattern is bound twice: once for sku, once for name.', 'Only the fixed `AND active = 1` text is concatenated; no user input is.'],
    explanation: 'Placeholders protect against injection, but `%` and `_` are still wildcards inside a LIKE pattern. Escaping them (and the escape character itself) makes the search mean "contains this text". The only SQL that varies is a fixed fragment chosen by code, never by the user.',
    skills: ['injection-defense'],
  }),
  fillEx({
    slug: 'fill-upsert',
    title: 'Upsert syntax',
    prompt: 'Complete the upsert so an existing SKU gets the incoming name and price, and everything else on the row stays as it was.',
    template: "INSERT INTO products(sku, name, unit_cost_cents, price_cents) VALUES (?, ?, ?, ?)\nON ___(sku) DO ___ SET\n  name = ___.name,\n  price_cents = excluded.price_cents;",
    blanks: [['CONFLICT', 'conflict'], ['UPDATE', 'update'], ['excluded', 'EXCLUDED']],
    hints: ['Three keywords: what happened, what to do, and the name of the rejected row.'],
    explanation: '`ON CONFLICT(sku)` names the unique column, `DO UPDATE SET` lists the columns to overwrite, and `excluded` is the row the INSERT tried to write. Unlisted columns keep their current values.',
    skills: ['schema-design'],
  }),
  codeEx({
    slug: 'archive-product',
    title: 'Archive or delete',
    prompt: 'Export `archiveProduct(db, id)`. Return `\'not_found\'` if no product has that id. If the product has any rows in `stock_movements`, set `active = 0` and return `\'archived\'`. Otherwise delete it and return `\'deleted\'`.',
    starter: S('archiveProduct(db, id)'),
    solution: `export function archiveProduct(db, id) {
  const exists = db.prepare('SELECT 1 FROM products WHERE id = ?').get(id);
  if (!exists) return 'not_found';
  const used = db.prepare('SELECT 1 FROM stock_movements WHERE product_id = ? LIMIT 1').get(id);
  if (used) {
    db.prepare('UPDATE products SET active = 0 WHERE id = ?').run(id);
    return 'archived';
  }
  db.prepare('DELETE FROM products WHERE id = ?').run(id);
  return 'deleted';
}`,
    tests: [
      t('archives products with history', `${has('archiveProduct')} ${CATALOG} mv(1, 'receive', 5); assert.equal(mod.archiveProduct(db, 1), 'archived'); assert.equal(db.prepare('SELECT active FROM products WHERE id = 1').get().active, 0); assert.equal(count('stock_movements'), 1);`),
      t('deletes products without history', `${has('archiveProduct')} ${CATALOG} mv(1, 'receive', 5); assert.equal(mod.archiveProduct(db, 2), 'deleted'); assert.equal(count('products'), 2); assert.equal(count('products', 'id = 1 AND active = 1'), 1);`),
      t('unknown id', `${has('archiveProduct')} ${CATALOG} assert.equal(mod.archiveProduct(db, 99), 'not_found'); assert.equal(count('products'), 3);`),
    ],
    hints: ['`SELECT 1 ... LIMIT 1` is enough to know whether history exists.', "Check that the product exists first, so an unknown id returns `'not_found'` before any UPDATE or DELETE runs."],
    explanation: 'History decides the operation. Archiving keeps every ledger row valid for reports and audits; deleting is only safe when nothing refers to the product.',
    skills: ['schema-design'],
  }),
  codeEx({
    slug: 'upsert-products',
    title: 'Challenge: sync a supplier catalog',
    difficulty: 3,
    prompt: `Export \`upsertProducts(db, list)\`. Each item is a validated value \`{ sku, name, unitCostCents, priceCents, reorderPoint, reorderQty }\`.

- If two items share a SKU, throw \`Error('duplicate sku in batch: <SKU>')\` before writing anything.
- In **one** transaction: insert new SKUs; for existing SKUs, update \`name, unit_cost_cents, price_cents, reorder_point, reorder_qty\` only if at least one differs (otherwise leave the row alone).
- If any write fails, roll back everything and rethrow.
- Return \`{ inserted, updated, unchanged }\` counts.`,
    starter: S('upsertProducts(db, list)'),
    solution: `export function upsertProducts(db, list) {
  const seen = new Set();
  for (const p of list) {
    if (seen.has(p.sku)) throw new Error('duplicate sku in batch: ' + p.sku);
    seen.add(p.sku);
  }
  const find = db.prepare('SELECT name, unit_cost_cents, price_cents, reorder_point, reorder_qty FROM products WHERE sku = ?');
  const insert = db.prepare('INSERT INTO products(sku, name, unit_cost_cents, price_cents, reorder_point, reorder_qty) VALUES (?, ?, ?, ?, ?, ?)');
  const update = db.prepare('UPDATE products SET name = ?, unit_cost_cents = ?, price_cents = ?, reorder_point = ?, reorder_qty = ? WHERE sku = ?');
  const counts = { inserted: 0, updated: 0, unchanged: 0 };
  db.exec('BEGIN');
  try {
    for (const p of list) {
      const row = find.get(p.sku);
      if (!row) {
        insert.run(p.sku, p.name, p.unitCostCents, p.priceCents, p.reorderPoint, p.reorderQty);
        counts.inserted++;
      } else if (row.name === p.name && row.unit_cost_cents === p.unitCostCents && row.price_cents === p.priceCents
        && row.reorder_point === p.reorderPoint && row.reorder_qty === p.reorderQty) {
        counts.unchanged++;
      } else {
        update.run(p.name, p.unitCostCents, p.priceCents, p.reorderPoint, p.reorderQty, p.sku);
        counts.updated++;
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return counts;
}`,
    tests: [
      t('inserts, updates, and skips', `${has('upsertProducts')} ${CATALOG} const r = mod.upsertProducts(db, [ { sku: 'WID-001', name: 'Widget', unitCostCents: 250, priceCents: 500, reorderPoint: 10, reorderQty: 50 }, { sku: 'GAD-002', name: 'Gadget Pro', unitCostCents: 1300, priceCents: 2200, reorderPoint: 5, reorderQty: 20 }, { sku: 'NUT-004', name: 'Nut', unitCostCents: 3, priceCents: 10, reorderPoint: 0, reorderQty: 0 } ]); assert.deepStrictEqual(r, { inserted: 1, updated: 1, unchanged: 1 }); assert.deepStrictEqual(plain(db.prepare("SELECT name, price_cents FROM products WHERE sku = 'GAD-002'").get()), { name: 'Gadget Pro', price_cents: 2200 }); assert.equal(count('products'), 4);`),
      t('does not touch active or ids', `${has('upsertProducts')} ${CATALOG} db.exec('UPDATE products SET active = 0 WHERE id = 1'); mod.upsertProducts(db, [{ sku: 'WID-001', name: 'Widget 2', unitCostCents: 250, priceCents: 500, reorderPoint: 10, reorderQty: 50 }]); assert.deepStrictEqual(plain(db.prepare("SELECT id, active, name FROM products WHERE sku = 'WID-001'").get()), { id: 1, active: 0, name: 'Widget 2' });`),
      t('duplicate skus in the batch', `${has('upsertProducts')} ${CATALOG} assert.throws(() => mod.upsertProducts(db, [{ sku: 'NEW-1', name: 'A', unitCostCents: 1, priceCents: 1, reorderPoint: 0, reorderQty: 0 }, { sku: 'NEW-1', name: 'B', unitCostCents: 1, priceCents: 1, reorderPoint: 0, reorderQty: 0 }]), /duplicate sku in batch: NEW-1/); assert.equal(count('products'), 3);`),
      t('a failing row rolls back all', `${has('upsertProducts')} ${CATALOG} assert.throws(() => mod.upsertProducts(db, [ { sku: 'NEW-1', name: 'A', unitCostCents: 1, priceCents: 1, reorderPoint: 0, reorderQty: 0 }, { sku: 'GAD-002', name: 'Gadget', unitCostCents: 1200, priceCents: -5, reorderPoint: 5, reorderQty: 20 } ])); assert.equal(count('products'), 3); assert.equal(db.prepare("SELECT price_cents FROM products WHERE sku = 'GAD-002'").get().price_cents, 2000); db.exec('BEGIN'); db.exec('ROLLBACK');`),
    ],
    hints: ['Check duplicates in a first pass with a Set.', 'Inside the transaction, look up each SKU and compare the five fields.', 'ROLLBACK in the catch, then rethrow.'],
    explanation: 'Duplicate detection happens before any write, so a bad file changes nothing. Comparing fields before updating gives honest "unchanged" counts (useful in the import report) and avoids pointless writes. One transaction makes the whole sync atomic.',
    skills: ['sql-transactions', 'data-transformation'],
  }),
  codeEx({
    slug: 'import-price-list',
    title: 'Apply a price list',
    prompt: 'Export `importPriceList(db, rows)` where rows are `[{ sku, priceCents }]` with normalized SKUs. Update each product\'s `price_cents` in **one** transaction. If a SKU matches no product, roll back everything and throw `Error(\'unknown sku: <SKU>\')`. Return the number of rows updated.',
    starter: S('importPriceList(db, rows)'),
    solution: `export function importPriceList(db, rows) {
  const stmt = db.prepare('UPDATE products SET price_cents = ? WHERE sku = ?');
  db.exec('BEGIN');
  try {
    for (const r of rows) {
      if (stmt.run(r.priceCents, r.sku).changes === 0) throw new Error('unknown sku: ' + r.sku);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return rows.length;
}`,
    tests: [
      t('updates prices', `${has('importPriceList')} ${CATALOG} assert.equal(mod.importPriceList(db, [{ sku: 'WID-001', priceCents: 550 }, { sku: 'BOL-003', priceCents: 20 }]), 2); assert.deepStrictEqual(db.prepare('SELECT price_cents AS p FROM products ORDER BY id').all().map((r) => r.p), [550, 2000, 20]);`),
      t('unknown sku rolls back', `${has('importPriceList')} ${CATALOG} assert.throws(() => mod.importPriceList(db, [{ sku: 'WID-001', priceCents: 550 }, { sku: 'ZZZ-9', priceCents: 1 }]), /unknown sku: ZZZ-9/); assert.equal(db.prepare('SELECT price_cents FROM products WHERE id = 1').get().price_cents, 500); db.exec('BEGIN'); db.exec('ROLLBACK');`),
      t('constraint failure rolls back', `${has('importPriceList')} ${CATALOG} assert.throws(() => mod.importPriceList(db, [{ sku: 'WID-001', priceCents: 550 }, { sku: 'GAD-002', priceCents: -1 }])); assert.equal(db.prepare('SELECT price_cents FROM products WHERE id = 1').get().price_cents, 500);`),
    ],
    hints: ['`run()` reports `changes`: 0 means no row matched.', 'Throwing inside `try` sends you to the rollback.'],
    explanation: 'A price list is all or nothing: half-applied prices would leave the shop selling some items at old prices and some at new. `changes === 0` is the cheap way to notice an unknown SKU without a separate lookup.',
    skills: ['sql-transactions'],
    reviewOf: ref(M, 'catalog-schema', 'upsert-products'),
  }),
]);

export default module_(M, 'Products & Catalog', [productModel, catalogSchema]);
