import { lesson, module_, stepsEx, code } from '../_lib.mjs';
import { hunt, checkedQuiz, traceViz, annotateViz, fence } from '../_reading.mjs';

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

Networks fail **after** the server has done the work: the payment went through, but the response never arrived, so the client retries. Without protection, the customer pays twice. The standard defense, used by Stripe and most payment APIs, is an **idempotency key**: the client generates a unique key per *intended* operation and sends it with every retry. The server stores the response under that key and **replays** it for repeats.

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

const opsHunts = await hunt(PAY, { prelude: PRE, skills: ['idempotency'] }, [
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
  ...opsHunts,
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
        question: 'The client retries with the same key. What happens?', options: ['The key is unknown, so the payment runs again: a double charge', 'The stored response is replayed', 'The API returns 422', 'The retry is rejected with 400'], answer: 0 },
      { text: 'The idempotency record is missing, so the retry looks like a new payment. The protection has a hole exactly where it is needed most: partial failures.',
        question: 'What closes the hole?', options: ['Write the payment, the ledger entry and the idempotency record in one transaction', 'Retry the save in a loop', 'Save the idempotency record after returning', 'Use a longer key'], answer: 0 },
      { text: 'All three writes go in **one transaction**, so either all exist or none do. Many implementations also insert the key first with status "in progress", so a concurrent duplicate gets a 409 instead of running in parallel. In-memory code can\'t show this; reading for "what if we crash between these two lines?" can.' },
    ],
    explanation: 'Idempotency only works if "did the work" and "remembered that I did" are atomic. Whenever two writes must agree, look for the transaction that binds them.',
  }),
]);

export default module_('crud-ops', 'Idempotency & Soft Deletes', [opsLesson]);
