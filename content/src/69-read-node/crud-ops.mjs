import { lesson, module_, stepsEx, quiz, retrieve, code } from '../_lib.mjs';
import { hunt, huntFix, huntTest, checkedQuiz, traceViz, annotateViz, fence } from '../_reading.mjs';
import { EXPLAIN_BACKS } from './explain-backs.mjs';

const PAY = code`
  // payments.js: idempotent POST /payments, soft-deleted invoices
  const invoices = new Map([
    ['inv-1', { id: 'inv-1', amount: 500, paid: 0, deletedAt: null }],
    ['inv-2', { id: 'inv-2', amount: 900, paid: 0, deletedAt: '2026-02-01' }],
  ]);
  const idempotency = new Map();
  const ledger = [];

  function fingerprint(body) {
    return JSON.stringify([body.invoiceId, body.amount]);
  }

  function pay(req) {
    const key = req.headers['idempotency-key'];
    if (!key) return { status: 400, body: { error: 'Idempotency-Key required' } };
    const fp = fingerprint(req.body);
    const seen = idempotency.get(key);
    if (seen) {
      if (seen.fingerprint !== fp) return { status: 422, body: { error: 'key reused with a different body' } };
      return seen.response;
    }
    const inv = invoices.get(req.body.invoiceId);
    let response;
    if (!inv || inv.deletedAt !== null) response = { status: 404, body: { error: 'invoice not found' } };
    else if (!Number.isInteger(req.body.amount) || req.body.amount <= 0 || inv.paid + req.body.amount > inv.amount) response = { status: 422, body: { error: 'invalid amount' } };
    else {
      inv.paid += req.body.amount;
      ledger.push({ invoiceId: inv.id, amount: req.body.amount });
      response = { status: 201, body: { invoiceId: inv.id, paid: inv.paid } };
    }
    idempotency.set(key, { fingerprint: fp, response });
    return response;
  }

  function listInvoices() {
    return [...invoices.values()].filter((i) => i.deletedAt === null).map((i) => i.id + ':' + i.paid + '/' + i.amount);
  }
`;
const PRE = `const post = (key, invoiceId, amount) => {
  const r = pay({ headers: key ? { 'idempotency-key': key } : {}, body: { invoiceId, amount } });
  return r.status + ' ' + JSON.stringify(r.body);
};`;

const opsMd = `
## Writes that are safe to retry

> **Recap** from [Caching & idempotency](/lesson/fullstack-crud/api-patterns/caching-idempotency): a client sends one idempotency key per *intended* operation, and the server stores the first response under that key and replays it for every retry, so a timeout never turns into a double charge. This lesson reads that pattern in a real handler and hunts for the ways it breaks.

Reading idempotency code, check:

1. **Lookup by the key**, not by the body. Two genuine payments can have identical bodies.
2. **Same key, different body** is a client bug: reject it (422) instead of silently replaying.
3. **The stored response is replayed exactly**, including errors (a retry of a request that failed validation fails the same way).
4. Every other rule still applies: soft-deleted records are invisible, and limits (no overpaying) consider what was already done.

### Worked example

${annotateViz({
  title: 'payments.js',
  code: PAY,
  regions: [
    { lines: [2, 5], kind: 'state', label: 'Data', note: '`inv-2` is soft-deleted: it still exists, but must behave as if it does not.' },
    { lines: [9, 11], kind: 'note', label: 'Fingerprint', note: 'What makes two requests "the same operation": invoice and amount.' },
    { lines: [16, 21], kind: 'flow', label: 'Replay', note: 'A known key with the same body returns the stored response; with a different body, it is rejected.' },
    { lines: [22, 30], kind: 'io', label: 'Do the work once', note: 'Deleted → 404; bad or excessive amounts → 422; otherwise pay and record in the ledger.' },
    { lines: [31, 32], kind: 'state', label: 'Remember the outcome', note: 'Stored under the key, errors included.' },
  ],
})}

${await traceViz({
  title: 'A payment, a retry, and a reused key',
  code: PAY + '\n\n' + PRE + "\nconsole.log(post('k-1', 'inv-1', 200));\nconsole.log(post('k-1', 'inv-1', 200));\nconsole.log(post('k-1', 'inv-1', 250));\nconsole.log(post('k-2', 'inv-1', 200));\nconsole.log(listInvoices().join(' '), ledger.length);",
  probes: { 18: ['key', 'seen?.response.status'], 27: ['inv.paid', 'req.body.amount'] },
  notes: {
    18: ['First request with k-1: unseen, so do the work.', 'The retry: same key, same body, so replay the stored 201. No second charge.', 'Same key, different amount: a client bug, rejected with 422.', 'A new key: a genuine second payment.'],
    27: ['Pay 200 of 500.', 'Pay another 200: 400 of 500.'],
  },
})}

### Common mistakes

- Deduplicating by request body instead of by key (blocks legitimate identical payments, or never dedupes at all).
- A fingerprint that leaves out fields, so a reused key with a different amount replays the old answer.
- Forgetting the soft-delete filter in one code path.
- Validating each payment alone instead of against the running total.
- Recording running totals where individual amounts belong.
`;

// Decoys (D-02): harmless edits, a different set per hunt variant, so a hunt can't be solved by diffing.
const PAY_DECOYS = [
  { rename: ['fp', 'print'] },
  { from: 'const idempotency = new Map();\nconst ledger = [];', to: 'const ledger = [];\nconst idempotency = new Map();' },
  { from: ".map((i) => i.id + ':' + i.paid + '/' + i.amount);", to: '.map((i) => `${i.id}:${i.paid}/${i.amount}`);' },
  { from: 'if (!key) return { status: 400', to: 'if (key === undefined) return { status: 400' },
  { from: 'const inv = invoices.get(req.body.invoiceId);\n  let response;', to: 'let response;\n  const inv = invoices.get(req.body.invoiceId);' },
];

const opsHunts = await hunt(PAY, { prelude: PRE, skills: ['idempotency'], decoys: PAY_DECOYS }, [
  { slug: 'spot-lookup-by-body', title: 'Retries charge twice',
    from: 'const seen = idempotency.get(key);', to: 'const seen = idempotency.get(fp);',
    prompt: 'The mobile app retries a payment after a timeout, with the same `Idempotency-Key`. The customer is charged **twice**. Click the line that causes it.',
    driver: "console.log(post('k-1', 'inv-1', 100));\nconsole.log(post('k-1', 'inv-1', 100));\nconsole.log(listInvoices().join(' '));", buggy: '201 {"invoiceId":"inv-1","paid":100}\n201 {"invoiceId":"inv-1","paid":200}\ninv-1:200/500', fixed: '201 {"invoiceId":"inv-1","paid":100}\n201 {"invoiceId":"inv-1","paid":100}\ninv-1:100/500',
    hints: ['Under which value are responses stored, and under which value are they looked up?'],
    explanation: 'Responses are stored under the **key** but looked up by the **fingerprint**, so the lookup never hits and every retry pays again. Write and read must use the same key. (Deduplicating by body would also be wrong: two genuine 100-cent payments have identical bodies.)' },
  { slug: 'spot-weak-fingerprint', title: 'A reused key replays the wrong payment',
    from: 'return JSON.stringify([body.invoiceId, body.amount]);', to: 'return JSON.stringify([body.invoiceId]);',
    prompt: 'A client bug reuses an idempotency key for a **different** amount (300 instead of 100). Instead of a 422, the API replays the first response, and the client believes 300 was paid. Click the line that causes it.',
    driver: "console.log(post('k-1', 'inv-1', 100));\nconsole.log(post('k-1', 'inv-1', 300));", buggy: '201 {"invoiceId":"inv-1","paid":100}\n201 {"invoiceId":"inv-1","paid":100}', fixed: '201 {"invoiceId":"inv-1","paid":100}\n422 {"error":"key reused with a different body"}',
    hints: ['What does the fingerprint include?'],
    explanation: 'The fingerprint is how the server notices "same key, different request". Without the amount in it, a different amount looks identical, and the old response is replayed as if it answered the new request. Include every field that changes the operation\'s meaning.' },
  { slug: 'spot-soft-delete', title: 'Paying a deleted invoice', skills: ['data-lifecycle'],
    from: 'if (!inv || inv.deletedAt !== null) response', to: 'if (!inv) response',
    prompt: 'Invoice inv-2 was deleted (it is hidden from every list), yet a customer paid it through an old link. Click the line that causes it.',
    driver: "console.log(post('k-9', 'inv-2', 100));\nconsole.log(listInvoices().join(' '));", buggy: '201 {"invoiceId":"inv-2","paid":100}\ninv-1:0/500', fixed: '404 {"error":"invoice not found"}\ninv-1:0/500',
    hints: ['Soft-deleted rows still exist in the map. Which code paths check `deletedAt`?'],
    explanation: 'Soft delete keeps the row but must hide it **everywhere**. The list filters on `deletedAt`, but the payment path only checks existence. Every lookup by id needs the same filter, which is why many codebases put it in one repository function (or a database view).' },
  { slug: 'spot-overpay', title: 'Invoices paid twice over', skills: ['crud-validation'],
    from: 'inv.paid + req.body.amount > inv.amount', to: 'req.body.amount > inv.amount',
    prompt: 'An invoice for 500 shows `paid: 800`. It received two partial payments of 400 each, and both were accepted. Click the line that causes it.',
    driver: "console.log(post('a', 'inv-1', 400));\nconsole.log(post('b', 'inv-1', 400));\nconsole.log(listInvoices().join(' '));", buggy: '201 {"invoiceId":"inv-1","paid":400}\n201 {"invoiceId":"inv-1","paid":800}\ninv-1:800/500', fixed: '201 {"invoiceId":"inv-1","paid":400}\n422 {"error":"invalid amount"}\ninv-1:400/500',
    hints: ['Is each payment checked on its own, or against what was already paid?'],
    explanation: 'Each payment is checked only against the invoice total, not against the remaining balance, so partial payments can add up past it. Limits must consider existing state: `paid + amount <= total`. (With a real database, do this check inside the same transaction or conditional update as the write.)' },
  { slug: 'spot-ledger-total', title: 'The ledger doesn\'t add up', skills: ['data-transformation'],
    from: 'ledger.push({ invoiceId: inv.id, amount: req.body.amount });', to: 'ledger.push({ invoiceId: inv.id, amount: inv.paid });',
    prompt: 'Finance reconciles the ledger against invoices: after payments of 100 and 200, the ledger sums to **400**, although only 300 was paid. Click the line that causes it.',
    driver: "post('a', 'inv-1', 100);\npost('b', 'inv-1', 200);\nconsole.log(ledger.map((l) => l.amount).join('+'), ledger.reduce((s, l) => s + l.amount, 0));", buggy: '100+300 400', fixed: '100+200 300',
    hints: ['What is `inv.paid` right after the line above it runs?'],
    explanation: 'A ledger records **movements** (each payment\'s amount), not balances. `inv.paid` is the running total after the increment, so the second entry records 300 instead of 200. Ledgers and audit logs are where "which number is this?" matters most.' },
]);

const opsLesson = lesson('idempotency', 'Idempotent Writes & Soft Deletes', opsMd, [
  retrieve('fullstack-crud/api-patterns/etags-and-idempotency-keys', quiz({
    slug: 'quiz-retry-same-key', title: 'A retry with the same key', difficulty: 1, tier: 'core', skills: ['idempotency', 'http-semantics'],
    prompt: 'A client sends `POST /payments` with `Idempotency-Key: k-7`. The connection drops before the response arrives, and the client retries with the same key and the same body. What should the server do?',
    options: ['Return the response it stored for `k-7`, without paying again', 'Run the payment again, since the first response never arrived', 'Reject the retry with 409, because the key was already used', 'Ignore the key and deduplicate by comparing request bodies'],
    answer: 0,
    hints: ['What is the key for, if not for exactly this retry?'],
    explanation: 'The key names one intended operation. The server did the work the first time, so a retry must get the **stored** answer back, not a second charge and not an error. Comparing bodies cannot tell a retry from a genuine second payment of the same amount.',
  })),
  ...opsHunts,
  huntFix(opsHunts, 'spot-weak-fingerprint', {
    slug: 'fix-weak-fingerprint', title: 'Fix: a reused key replays the wrong payment', difficulty: 2, exports: ['pay', 'listInvoices'],
    skills: ['code-reading', 'debugging', 'idempotency'],
    prompt: 'This is the payments module from the hunt "A reused key replays the wrong payment" (it exports `pay` and `listInvoices`). Fix it so a key reused with a **different** request is rejected with 422, while a true retry (same key, same body) still replays the stored response.',
    extraTests: [
      { name: 'a true retry still replays, and pays once', code: `
        const post = (key, invoiceId, amount) => mod.pay({ headers: { 'idempotency-key': key }, body: { invoiceId, amount } });
        const paidBefore = Number(mod.listInvoices()[0].split(':')[1].split('/')[0]);
        const first = post('r-1', 'inv-1', 50);
        assert.equal(first.status, 201);
        assert.deepStrictEqual(post('r-1', 'inv-1', 50), first);
        assert.equal(post('r-1', 'inv-2', 50).status, 422);
        assert.deepStrictEqual(mod.listInvoices(), ['inv-1:' + (paidBefore + 50) + '/500']);` },
      { name: 'the amount rules are unchanged at their limits', code: `
        const post = (key, invoiceId, amount) => mod.pay({ headers: { 'idempotency-key': key }, body: { invoiceId, amount } });
        const paid = Number(mod.listInvoices()[0].split(':')[1].split('/')[0]);
        assert.equal(post('z-0', 'inv-1', 0).status, 422);
        assert.equal(post('z-1', 'inv-1', 1).status, 201);
        assert.equal(post('z-rest', 'inv-1', 499 - paid).status, 201);
        assert.equal(post('z-over', 'inv-1', 1).status, 422);
        assert.deepStrictEqual(mod.listInvoices(), ['inv-1:500/500']);` },
    ],
    hints: ['What does the fingerprint include? Which fields change what the request means?'],
    explanation: 'The fingerprint must cover every field that changes the operation: the invoice **and** the amount. The extra test checks both directions of the rule: the same body replays the stored answer (no second charge), and a different invoice under the same key is a 422.',
  }),
  await huntTest(opsHunts, {
    slug: 'test-idempotent-payments', title: 'Write the tests: retries and reused keys', difficulty: 2, tier: 'core', subject: 'payments.js', exports: ['pay', 'listInvoices'],
    retrieves: 'testing-quality/test-writing/suites-judged-by-bugs-caught',
    bugs: [
      { variant: 'spot-lookup-by-body', name: 'charges a retry again' },
      { variant: 'spot-weak-fingerprint', name: 'replays a reused key with a different amount' },
      { variant: 'spot-overpay', name: 'lets payments add up past the total' },
      { variant: 'spot-soft-delete', name: 'accepts payments for a deleted invoice', hidden: true },
    ],
    prompt: 'The module starts with `inv-1` (amount 500, nothing paid) and `inv-2` (soft-deleted), and every test in your file shares that state. Write tests for the payment rules a retrying client depends on: a retry pays once and gets the same answer, a reused key with a different body is rejected, and payments never exceed the invoice.',
    solution: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { pay, listInvoices } from './payments.js';

      const post = (key, invoiceId, amount) => pay({ headers: { 'idempotency-key': key }, body: { invoiceId, amount } });

      test('a retry with the same key replays the first answer and pays once', () => {
        const first = post('k1', 'inv-1', 100);
        assert.equal(first.status, 201);
        assert.deepEqual(post('k1', 'inv-1', 100), first);
        assert.deepEqual(listInvoices(), ['inv-1:100/500']);
      });

      test('the same key with a different amount is a 422', () => {
        assert.equal(post('k1', 'inv-1', 300).status, 422);
      });

      test('payments cannot add up past the invoice total', () => {
        assert.equal(post('k2', 'inv-1', 400).status, 201);
        assert.equal(post('k3', 'inv-1', 1).status, 422);
      });

      test('a deleted invoice cannot be paid', () => {
        assert.equal(post('k4', 'inv-2', 100).status, 404);
      });
    `,
    hints: ['Send the same request twice with one key. What must be true of the two answers and of the invoice?', 'Pay up to exactly 500, then try 1 more.'],
    explanation: 'Every test is a scenario a real client produces: a timeout retry, a client bug that reuses a key, two partial payments, an old link to a deleted invoice. Checking the invoice state (`listInvoices`) and not only the status is what catches the double charge: both buggy and correct versions answer 201 to the first call.',
  }),
  await huntTest(opsHunts, {
    slug: 'test-payment-limits', title: 'Write the tests: exact limits and the ledger', difficulty: 2, subject: 'payments.js', exports: ['pay', 'listInvoices', 'ledger'],
    retrieves: 'testing-quality/test-design/test-boundaries',
    bugs: [
      { variant: 'spot-ledger-total', name: 'records running totals in the ledger' },
      { name: 'rejects paying exactly the remaining balance', replace: ['inv.paid + req.body.amount > inv.amount', 'inv.paid + req.body.amount >= inv.amount'] },
      { name: 'accepts a zero amount', replace: ['req.body.amount <= 0', 'req.body.amount < 0'], hidden: true },
    ],
    prompt: 'Write boundary tests for the amount rules and the ledger: a payment that brings the invoice to **exactly** its total, an amount of 0, and the amounts the ledger records. `inv-1` starts at 0 of 500, and your tests share its state.',
    solution: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { pay, listInvoices, ledger } from './payments.js';

      const post = (key, invoiceId, amount) => pay({ headers: { 'idempotency-key': key }, body: { invoiceId, amount } });

      test('paying exactly the remaining balance is allowed', () => {
        assert.equal(post('a', 'inv-1', 300).status, 201);
        assert.equal(post('b', 'inv-1', 200).status, 201);
        assert.deepEqual(listInvoices(), ['inv-1:500/500']);
      });

      test('a zero amount is rejected', () => {
        assert.equal(post('c', 'inv-1', 0).status, 422);
      });

      test('the ledger records each payment, not the running total', () => {
        assert.deepEqual(ledger.map((entry) => entry.amount), [300, 200]);
      });
    `,
    hints: ['Which amounts sit exactly on the rules: the remaining balance, and the smallest amount that is not positive?', 'After two payments, what should the ledger hold?'],
    explanation: 'The amount rule has two edges, `amount > 0` and `paid + amount <= total`, and each test sits exactly on one: 0, and the payment that completes the invoice. The ledger test needs two payments, because with one payment the running total and the amount are the same number.',
  }),
  await checkedQuiz({
    slug: 'quiz-retry-sequence', title: 'A flaky client\'s request log', difficulty: 2, skills: ['code-reading', 'idempotency'],
    prompt: 'Using the original `pay`, what statuses does this client see (in order)?\n\n' + fence(code`
      console.log([
        post('x', 'inv-1', 600),
        post('x', 'inv-1', 600),
        post(null, 'inv-1', 100),
        post('y', 'inv-1', 500),
        post('z', 'inv-1', 1),
        post('y', 'inv-1', 500),
      ].map((r) => r.split(' ')[0]).join(' '));
    `),
    run: { title: 'six requests', code: PAY + '\n\n' + PRE + "\nconsole.log([post('x', 'inv-1', 600), post('x', 'inv-1', 600), post(null, 'inv-1', 100), post('y', 'inv-1', 500), post('z', 'inv-1', 1), post('y', 'inv-1', 500)].map((r) => r.split(' ')[0]).join(' '));", probes: { 17: ['key'] } },
    options: ['422 422 400 201 422 201', '422 201 400 201 422 201', '422 422 400 201 201 201', '422 422 201 201 422 422'],
    answer: '422 422 400 201 422 201',
    hints: ['Errors are stored and replayed too.', 'After paying 500 of 500, even 1 more is too much.'],
    explanation: '600 exceeds the 500 total (422), and its retry replays that stored 422. No key → 400. Key `y` pays the full 500 (201). Key `z` asks for 1 more, which would overpay (422). The retry of `y` replays its 201 without charging again.',
  }),
  stepsEx({
    slug: 'walk-idempotency-crash', title: 'What if the server crashes mid-request?', skills: ['code-reading', 'idempotency', 'sql-transactions'],
    prompt: 'The lesson\'s `pay` keeps everything in memory. In production, `invoices`, `ledger` and `idempotency` are database tables. Think through a crash.',
    steps: [
      { text: 'Suppose the process crashes **after** `inv.paid += …` and the ledger insert are committed, but **before** the idempotency record is saved.',
        question: 'The client retries with the same key. What happens?', options: ['The payment runs again: a double charge', 'The stored response is replayed to the client', 'The API answers 422: key reused with a new body', 'The retry is rejected with 400: the key is missing'], answer: 0 },
      { text: 'The idempotency record is missing, so the retry looks like a new payment. The protection has a hole exactly where it is needed most: partial failures.',
        question: 'What closes the hole?', options: ['One transaction for the payment, ledger entry and key record', 'Retry the idempotency save in a loop until it succeeds', 'Save the idempotency record first, before any of the payment work', 'Use a longer key so collisions after a crash are rarer'], answer: 0 },
      { text: 'All three writes go in **one transaction**, so either all exist or none do. Many implementations also insert the key first with status "in progress", so a concurrent duplicate gets a 409 instead of running in parallel. In-memory code can\'t show this; reading for "what if we crash between these two lines?" can.' },
    ],
    explanation: 'Idempotency only works if "did the work" and "remembered that I did" are atomic. Whenever two writes must agree, look for the transaction that binds them.',
  }),
  EXPLAIN_BACKS['crud-ops/idempotency'],
]);

export default module_('crud-ops', 'Idempotency & Soft Deletes', [opsLesson]);
