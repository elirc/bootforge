import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, spotEx, fillEx, matchEx, stepsEx, estimateEx, retrieve, code } from '../_lib.mjs';
import { diagramEx } from '../_diagram.mjs';
import { t, has, ref, S, rubric, BAR, load, cases, workTheCase, arrange, clarifySteps, FNV } from './_mock.mjs';

const M = 'billing';
const DAY = 86400000;

// ---------- solutions (also used as build-time references) ----------

const SOL_PERIOD_KEY = code`
  export function periodKey(sub, now) {
    const local = new Date(now + sub.tzOffsetMin * 60000);
    let y = local.getUTCFullYear();
    let m = local.getUTCMonth() + 1;
    const d = local.getUTCDate();
    if (sub.interval === 'year') {
      if (m < sub.anchorMonth || (m === sub.anchorMonth && d < sub.anchorDay)) y -= 1;
      m = sub.anchorMonth;
    } else if (d < sub.anchorDay) {
      m -= 1;
      if (m === 0) { m = 12; y -= 1; }
    }
    const pad = (n) => String(n).padStart(2, '0');
    return sub.id + ':' + y + '-' + pad(m) + '-' + pad(sub.anchorDay);
  }
`;
const periodKeyRef = load(SOL_PERIOD_KEY, 'periodKey');

const SOL_INVOICE_RUN = code`
  export function invoiceRun(subs, period, existing) {
    const seen = new Set(existing);
    const created = [];
    const skipped = [];
    for (const s of subs) {
      const key = s.id + ':' + period;
      if (s.status !== 'active') skipped.push({ subId: s.id, reason: 'inactive' });
      else if (seen.has(key)) skipped.push({ subId: s.id, reason: 'exists' });
      else {
        seen.add(key);
        created.push({ key, subId: s.id, amountCents: s.priceCents });
      }
    }
    return { created, skipped };
  }
`;
const invoiceRunRef = load(SOL_INVOICE_RUN, 'invoiceRun');

const SOL_BUILD_INVOICE = code`
  export function buildInvoice(sub, period, priorInvoices, creditNotes) {
    const key = sub.id + ':' + period;
    const prior = priorInvoices.find((inv) => inv.key === key);
    if (prior && prior.status !== 'draft') return { status: 'exists', key, invoiceId: prior.id };
    const invoiceId = prior ? prior.id : 'inv_' + key;
    const lines = [{ desc: 'Plan', cents: sub.planCents }];
    const extra = sub.seats - sub.includedSeats;
    if (extra > 0) lines.push({ desc: 'Extra seats x' + extra, cents: extra * sub.seatCents });
    for (const a of sub.adjustments) lines.push({ desc: a.desc, cents: a.cents });
    const subtotal = lines.reduce((s, l) => s + l.cents, 0);
    if (sub.discountPct > 0 && subtotal > 0) {
      const off = Math.round((subtotal * sub.discountPct) / 100);
      if (off > 0) lines.push({ desc: 'Discount ' + sub.discountPct + '%', cents: -off });
    }
    let due = lines.reduce((s, l) => s + l.cents, 0);
    const creditsUsed = [];
    for (const c of creditNotes) {
      if (c.subId !== sub.id || c.remainingCents <= 0 || due <= 0) continue;
      const use = Math.min(c.remainingCents, due);
      lines.push({ desc: 'Credit ' + c.id, cents: -use });
      creditsUsed.push({ id: c.id, cents: use });
      due -= use;
    }
    return { status: 'built', key, invoiceId, lines, totalCents: Math.max(0, due), carryCents: Math.max(0, -due), creditsUsed };
  }
`;
const buildInvoiceRef = load(SOL_BUILD_INVOICE, 'buildInvoice');

const SOL_DUNNING = code`
  const DAY = 86400000;
  const RETRY_DAYS = [1, 3, 5];

  export function dunningNext(state, event, now) {
    const s = { status: state.status, attempts: state.attempts, nextRetryAt: state.nextRetryAt };
    if (s.status === 'canceled') return { ...s, action: 'none' };
    if (event.type === 'canceled') return { status: 'canceled', attempts: s.attempts, nextRetryAt: null, action: 'cut-access' };
    if (event.type === 'payment_succeeded') {
      if (s.status === 'active') return { ...s, action: 'none' };
      return { status: 'active', attempts: 0, nextRetryAt: null, action: s.status === 'suspended' ? 'restore-access' : 'send-receipt' };
    }
    if (event.type === 'payment_failed') {
      if (s.status === 'suspended') return { ...s, action: 'none' };
      const attempts = s.attempts + 1;
      if (attempts > RETRY_DAYS.length) return { status: 'suspended', attempts, nextRetryAt: null, action: 'cut-access' };
      return { status: 'past_due', attempts, nextRetryAt: now + RETRY_DAYS[attempts - 1] * DAY, action: 'notify-failed' };
    }
    if (event.type === 'retry_due' && s.status === 'past_due' && now >= s.nextRetryAt) return { ...s, action: 'retry-charge' };
    return { ...s, action: 'none' };
  }
`;
const dunningRef = load(SOL_DUNNING, 'dunningNext');

const SOL_ENTITLEMENTS = code`
  export function entitlementsAt(plans, events, t) {
    const ordered = events
      .map((e, i) => ({ e, i }))
      .filter(({ e }) => e.at <= t)
      .sort((a, b) => a.e.at - b.e.at || a.i - b.i)
      .map(({ e }) => e);
    let plan = null;
    let suspended = false;
    const addons = new Set();
    for (const e of ordered) {
      if (e.type === 'plan') plan = e.value;
      else if (e.type === 'addon') addons.add(e.value);
      else if (e.type === 'remove-addon') addons.delete(e.value);
      else if (e.type === 'suspend') suspended = true;
      else if (e.type === 'resume') suspended = false;
    }
    const features = suspended || plan === null ? [] : [...new Set([...(plans[plan] ?? []), ...addons])].sort();
    return { plan, suspended, features };
  }
`;
const entitlementsRef = load(SOL_ENTITLEMENTS, 'entitlementsAt');

const SOL_SPREAD = FNV + '\n\n' + code`
  export function renewalSpread(subIds, windowMin, perMinute) {
    const load = new Array(windowMin).fill(0);
    const schedule = {};
    const overflow = [];
    for (const id of subIds) {
      let m = fnv1a(id) % windowMin;
      while (m < windowMin && load[m] >= perMinute) m++;
      if (m === windowMin) { overflow.push(id); continue; }
      load[m]++;
      schedule[id] = m;
    }
    return { schedule, overflow, busiestMinute: Math.max(...load) };
  }
`;
const spreadRef = load(SOL_SPREAD, 'renewalSpread');

const PLANS = { starter: ['projects', 'seats-10'], pro: ['projects', 'seats-50', 'sso'], enterprise: ['projects', 'seats-unlimited', 'sso', 'audit-log'] };

// ---------- Lesson A: the 45-minute answer ----------

const REVEAL_ANSWER = `

**After your attempt: what this answer had to cover**

#### Hidden requirements to surface

- Never double-invoice or double-charge, even when the billing job crashes and retries.
- Finalized invoices are **immutable**; corrections are credit notes.
- Entitlement checks ("may this tenant use SSO?") happen on every request and must be fast.
- Customers span time zones, so "the 1st" is a local date.

#### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| invoices table with a status | draft, finalized, paid, void; finalized rows are never edited |
| "retry failed jobs" | UNIQUE (subscription, period) plus provider idempotency keys, so retries are no-ops |
| "check the plan on each request" | a cached entitlement snapshot with explicit invalidation and a staleness bound |
| "run billing at midnight" | 120k invoices in 2 hours vs the provider's rate limit, so spread the run |

#### Common mistakes

- Generating a fresh invoice id per attempt, so a retry creates a second invoice.
- Editing a finalized invoice to fix it instead of issuing a credit note.
- Computing "the 1st" in UTC for a customer in Tokyo or Los Angeles.
- Reading entitlements by joining subscriptions and invoices on every request.
`;

const REVEAL_DEEP = `

**After your attempt: what this answer had to cover**

#### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "retry failed payments a few times" | an explicit state machine with idempotent transitions and a terminal state |
| "cache the plan" | entitlements as a fold over events, so the cache can be rebuilt and audited |
| "the provider might be slow" | provider errors are not card declines: do not start the dunning clock on an outage |
| "raise prices in the database" | versioned prices, grandfathering, and switching at each renewal |

#### Common mistakes

- Treating a provider outage as a decline and suspending good customers.
- Sending a receipt for every duplicate webhook.
- Mutating a price row, which silently re-prices every existing customer.
- Random jitter for the spike, so a retried run reshuffles the schedule.
`;

const billingAnswer = arrange(lesson('billing-answer', 'Billing: the 45-minute answer', `
## The prompt

**Interviewer:** "Design billing for our B2B SaaS: monthly and annual plans, seat-based pricing, upgrades mid-cycle, invoices emailed on renewal, card payments through a provider like Stripe, and access cut off if payment keeps failing."

SaaS-shaped prompts like this are common at product companies, and they reward exactly the CRUD depth this track builds. **What you already know:** course 16's \`project-billing-portal\` built a subscriptions-and-invoices project and its \`test-proration\` drill covered proration math; the ledger case in this library covers money movement and reconciliation; course 42 covered provider webhooks and idempotency keys. This lesson does not re-drill any of those. It asks you to assemble them into one 45-minute answer and then codes the part that interviews probe hardest: the **idempotent invoice run**.

**Recap.** Two workers that check "is there an invoice?" and then insert can both see "no"; a unique constraint with an atomic insert closes that race ([races and atomic updates](/lesson/system-design-crud/concurrency/races-atomic)). The first item below asks you to apply it before the case starts.

### Numbers (the interviewer's answer when you ask about scale)

200k subscriptions; 60% renew on the 1st, inside a 2-hour window; the provider accepts about 25 charges per second on your account; every product request checks entitlements, about 20k checks per second.

${workTheCase('billing')}
`, [
  quiz({
    slug: 'quiz-billing-clarify',
    title: 'The clarifying question that changes the design',
    prompt: 'Interviewer: "Any questions before you start?" Which question changes the billing design the most?',
    options: [
      'Fixed fees in advance, or usage billed in arrears?',
      'Should invoice emails include the company logo, a footer, and a link to the customer billing page?',
      'Which programming language does the billing team prefer?',
      'Do you want the invoice PDF in portrait or landscape?',
    ],
    answer: 0,
    hints: ['Which answer would add a whole pipeline to your diagram?'],
    explanation: 'Usage billed in arrears adds a metering pipeline, late events, and closed periods (case 2 of this course). Fixed fees in advance keep billing a scheduled job over subscriptions. The other questions are details that change no box on the diagram.'
  }),
  flashcard({
    slug: 'card-billing-idempotency',
    front: 'What two keys make an invoice run safe to retry after a crash?',
    back: 'A database `UNIQUE (subscription_id, period)` on invoices, so a re-run cannot create a second invoice, and a provider **idempotency key derived from the invoice id**, so a re-sent charge returns the first result instead of charging again.',
    explanation: 'One key protects your database, the other protects the customer\'s card. You need both because the crash can happen on either side of the provider call.',
    skills: ['idempotency'],
  }),
  stepsEx({
    slug: 'worked-billing-answer',
    title: 'Reveal: the model answer, step by step',
    prompt: 'After your own mock answer: walk through the model 45-minute billing answer and compare it with yours. Predict each move before revealing it.',
    steps: [
      { text: '**Requirements (5 min).** Plans (monthly/annual), seats, mid-cycle upgrades, invoices on renewal, card payments through a provider, suspension after repeated failure. You ask whether there is usage billing (no, fixed fees for now) and surface the hidden rules: no double charges, immutable finalized invoices, fast entitlement checks, local-time renewals.',
        question: 'Which hidden requirement most shapes the invoice table?',
        options: ['Finalized invoices are immutable; corrections are credit notes', 'Invoices are emailed as PDFs with the brand template and footer', 'Plans have marketing names'], answer: 0 },
      { text: '**Estimates (5 min).** 200k subscriptions, 60% on the 1st in a 2-hour window: 120,000 / 7,200 s is about **17 invoices per second**, each with one provider call. Entitlement checks run at **20k per second** against data that changes a few times a day.',
        question: 'Which number decides how entitlements are served?',
        options: ['20k checks a second on rarely changing data', '17 invoices per second during the renewal window on the 1st', '200k total subscriptions'], answer: 0 },
      { text: '**Data model (10 min).** `plans`, `prices` (versioned, never edited), `subscriptions` (price_id, seats, anchor day, time zone, status), `invoices` (draft, finalized, paid, void) with `UNIQUE (subscription_id, period)`, `invoice_lines`, `credit_notes`, and `payment_attempts`.',
        question: 'The billing job crashes after creating half the invoices and is restarted. What stops duplicates?',
        options: ['The UNIQUE (subscription_id, period) key makes re-creating an invoice a no-op', 'The job keeps its position in memory', 'An admin deletes duplicates the next morning'], answer: 0 },
      { text: '**High-level flow (10 min).** A billing-run job pages over subscriptions due in each local day, builds a draft, finalizes it, and charges with idempotency key `inv-<invoice id>`. The provider\'s webhook (verified, deduped by event id) moves the invoice to paid or failed.',
        question: 'The charge is declined. What happens next?',
        options: ['The subscription goes past_due; dunning retries', 'Access is cut off immediately and the customer is emailed a final notice', 'The invoice is voided, deleted and rebuilt on the next run'], answer: 0 },
      { text: '**Deep dive: dunning and entitlements (10 min).** Dunning retries after 1, 3 and 5 days, then suspends. Entitlements are a per-tenant snapshot (plan features plus add-ons, minus suspension) cached at the edge of the app and invalidated on any subscription change event.',
        question: 'A tenant is suspended. How fast must the cached snapshot reflect it?',
        options: ['Within a stated bound, via invalidation plus a TTL', 'Instantly, so every request reads the billing database directly', 'At the next deploy'], answer: 0 },
      { text: '**Wrap-up (5 min), senior extension.** Spread the renewal spike across the window with a stable per-subscription offset (the provider limit is the real ceiling); compare charges against invoices daily; render dates in the customer\'s time zone; proration follows course 16\'s rules and lands as adjustment lines on the next invoice. Name what you skipped: tax, multi-currency, refunds via credit notes.' },
    ],
    hints: ['Requirements, numbers, tables with the unique key, the flow through the provider, then dunning and entitlements.'],
    explanation: 'The answer is organized around two correctness rules (one invoice per period, one charge per invoice) and one performance rule (entitlements are cached, not computed). Everything else hangs off those, which is what makes the answer feel driven rather than listed.',
    skills: ['system-design', 'idempotency'],
  }),
  stepsEx({
    slug: 'clarify-billing',
    title: 'Clarifying questions',
    prompt: 'You have five minutes for questions. At each step, pick the question you would ask next; the interviewer\'s answer appears only after you choose.',
    steps: clarifySteps('**Interviewer:** "Design billing for our B2B SaaS: plans and seats, mid-cycle upgrades, invoices on renewal, card payments through a provider, and access cut off if payment keeps failing. Questions?"', [
      { options: ['What happens today when the billing job or a charge fails partway?', 'Should the invoice emails use the brand template?', 'Which language does the billing team use for services?'], answer: 0,
        ask: 'What happens today when the billing job or a charge fails partway?',
        reply: 'Jobs do crash and get rerun. A customer charged twice for one month is a P1 incident at finance, so a rerun must never create a second invoice or a second charge.' },
      { options: ['Is the invoice PDF portrait or landscape?', 'Can an invoice change after it is sent?', 'Do we bill in dollars and in euros, or in one currency for now?'], answer: 1,
        ask: 'Can an invoice change after it is sent?',
        reply: 'No. A finalized invoice may already be in the customer\'s books. Mistakes are fixed with a credit note, never by editing the invoice.' },
      { options: ['How many admins will use the billing back office each day?', 'Should the plans page show annual savings in green?', 'How does the product decide what a tenant may use?'], answer: 2,
        ask: 'How does the product decide what a tenant may use?',
        reply: 'Every request checks the tenant\'s plan: may this workspace use SSO, how many seats does it have. That check is on the hot path of the whole product.' },
      { options: ['Where are customers, and whose "1st" is the renewal date?', 'Do we need dark mode in the billing settings screen?', 'Who designed the current plan names?'], answer: 0,
        ask: 'Where are customers, and whose "1st" is the renewal date?',
        reply: 'Customers are worldwide. A renewal happens on the customer\'s own calendar date: the 1st in Tokyo is not the 1st in Los Angeles.' },
    ], '**What you surfaced:** no double invoice or charge on a rerun, finalized invoices are immutable, entitlement checks are on the hot path, and renewals follow the customer\'s local date. None of these was in the prompt; each one becomes a key, a table rule or a cache in your design.'),
    hints: ['Prefer the question whose answer would add or change a box, a key or a table.'],
    explanation: 'Good clarifying questions are about failure, change and the hot path, because their answers change the design; presentation questions (templates, PDFs, colors) change nothing on the board. The timed [mock interview](/mock) scores which of these requirements you find on your own.',
    skills: ['system-design', 'requirements'],
  }),
  retrieve('system-design-crud/concurrency/atomic-updates-over-read-modify-write', quiz({
    slug: 'retrieve-billing-unique',
    title: 'Two workers, one invoice',
    tier: 'core',
    prompt: 'Two billing workers pick up the same page of subscriptions. Each runs `SELECT ... WHERE subscription_id = ? AND period = ?`, sees no invoice, and inserts one. What makes the second insert a no-op?',
    options: [
      'Wrap the SELECT and the INSERT in one transaction so the two workers run one after the other',
      'A UNIQUE (subscription_id, period) constraint and INSERT ... ON CONFLICT DO NOTHING',
      'Check again for an existing invoice right before inserting, and sleep a random 50 ms first',
      'Give each worker its own sequence of invoice ids so the two rows never collide',
    ],
    answer: 1,
    hints: ['Which option lets the database refuse the second row instead of hoping the check wins the race?'],
    explanation: 'Check-then-insert races under concurrency, and a transaction at the default isolation level does not stop two readers from both seeing "no invoice". A unique constraint on the natural key makes the database the referee: the second insert conflicts and does nothing. Separate id sequences make the duplicate *more* likely to slip in, because the rows no longer collide on anything.',
    skills: ['idempotency', 'sql-transactions'],
  })),
  estimateEx({
    slug: 'est-billing-spike',
    title: 'Estimate the renewal spike',
    tier: 'core',
    prompt: 'From the numbers in the lesson: 200k subscriptions, 60% renew on the 1st inside a 2-hour window. **Estimate the invoice rate during that window, in invoices per second.** Each invoice needs one provider charge, and the provider allows about 25 charges per second.',
    unit: 'invoices/s',
    answer: 17,
    chain: '- 60% of 200k = 120,000 invoices on the 1st\n- 2 hours = 7,200 s\n- 120,000 / 7,200 ≈ 17 invoices (and charges) per second',
    decides: 'It fits under the provider\'s 25 per second, so one queued billing job works; at a 10-per-second limit the run would need 3.3 hours and must be spread with a stable per-subscription offset.',
    explanation: 'Entitlement checks (20k per second) are a different number for a different decision: they decide that entitlements are cached, not computed per request.',
    skills: ['capacity-estimation'],
  }),
  diagramEx({
    slug: 'diagram-billing',
    title: 'Draw the billing design',
    tier: 'core',
    prompt: 'Draw billing with the parts below (not every part belongs). Renewal charges come from a job, never from a user request. Payment results arrive by webhook and update the billing database. Every product request checks entitlements without reading the billing database, and a subscription change must reach that check quickly. Nothing may serialize the whole billing run.',
    parts: [['web', 'client', 'Web app'], ['api', 'service', 'Product API'], ['ent', 'cache', 'Entitlement cache'], ['billingdb', 'db', 'Billing DB'],
      ['run', 'worker', 'Billing run'], ['provider', 'third-party', 'Payment provider'], ['hooks', 'service', 'Webhook handler'], ['lock', 'service', 'Global billing lock']],
    constraints: [
      { rule: 'path', from: 'run', to: 'provider', label: 'Renewal charges reach the provider from the billing job' },
      { rule: 'noPath', from: 'api', to: 'provider', mode: 'sync', label: 'No product request waits on the payment provider' },
      { rule: 'edge', from: 'provider', to: 'hooks', label: 'Payment results arrive by webhook' },
      { rule: 'edge', from: 'hooks', to: 'billingdb', label: 'The webhook handler records the payment result' },
      { rule: 'edge', from: 'api', to: 'ent', label: 'Product requests check entitlements in the cache' },
      { rule: 'cacheInvalidated', label: 'A subscription change invalidates the entitlement cache' },
      { rule: 'absent', node: 'lock', label: 'Nothing serializes the whole billing run' },
      { rule: 'acyclicSync' },
    ],
    reference: { elements: ['web', 'api', 'ent', 'billingdb', 'run', 'provider', 'hooks'], flows: [
      ['web', 'api', 'sync', 'product request'], ['api', 'ent', 'sync', 'check features'], ['ent', 'billingdb', 'sync', 'load snapshot on miss'],
      ['run', 'billingdb', 'sync', 'insert invoice ON CONFLICT DO NOTHING'], ['run', 'provider', 'sync', 'charge with key inv-<id>'],
      ['provider', 'hooks', 'async', 'payment webhook'], ['hooks', 'billingdb', 'sync', 'mark paid or failed'], ['hooks', 'ent', 'async', 'invalidate tenant snapshot']] },
    hints: ['Who calls the provider, and who hears back from it?', 'What tells the cache that a tenant was suspended?'],
    explanation: 'The provider sits behind the billing job on one side and the webhook handler on the other, so no product request ever waits on it. The entitlement cache is the only thing the hot path touches, and the webhook handler (or any subscription change) invalidates it, which is what bounds how long a suspended tenant keeps paid features. A global lock would serialize 120k invoices and still double-charge if a crash landed after the charge: the unique key and the provider idempotency key do that job instead.',
    skills: ['system-design'],
  }),
  fnEx({
    slug: 'period-key',
    title: 'Which billing period is it, locally?',
    prompt: "Export `periodKey(sub, now)`. `sub` is `{ id, interval, anchorDay, anchorMonth, tzOffsetMin }` (`interval` is `'month'` or `'year'`; `anchorDay` is 1-28; `anchorMonth` 1-12 is used only for yearly plans). `now` is epoch ms.\n\nShift `now` by `tzOffsetMin` minutes and read the local date with UTC getters. A monthly period starts on `anchorDay` of the current local month, or of the previous month if today is before `anchorDay`. A yearly period starts on `anchorMonth`/`anchorDay` of the current local year, or the previous year if today is before that date. Return `id + ':' + 'YYYY-MM-DD'` of the period start.",
    fn: 'periodKey',
    cases: cases(periodKeyRef, [
      [{ id: 's1', interval: 'month', anchorDay: 1, tzOffsetMin: 0 }, Date.UTC(2026, 0, 31, 23, 0)],
      [{ id: 's2', interval: 'month', anchorDay: 1, tzOffsetMin: 120 }, Date.UTC(2026, 0, 31, 23, 0)],
      [{ id: 's3', interval: 'month', anchorDay: 1, tzOffsetMin: -300 }, Date.UTC(2026, 1, 1, 3, 0)],
      [{ id: 's4', interval: 'month', anchorDay: 15, tzOffsetMin: 0 }, Date.UTC(2026, 2, 14, 12, 0)],
      [{ id: 's4', interval: 'month', anchorDay: 15, tzOffsetMin: 0 }, Date.UTC(2026, 2, 15, 0, 0)],
      [{ id: 's5', interval: 'month', anchorDay: 10, tzOffsetMin: 540 }, Date.UTC(2026, 0, 5, 0, 0)],
      [{ id: 'y1', interval: 'year', anchorDay: 1, anchorMonth: 7, tzOffsetMin: 0 }, Date.UTC(2026, 5, 30, 12, 0)],
      [{ id: 'y2', interval: 'year', anchorDay: 1, anchorMonth: 7, tzOffsetMin: -480 }, Date.UTC(2026, 6, 1, 5, 0)],
      [{ id: 'y3', interval: 'year', anchorDay: 1, anchorMonth: 7, tzOffsetMin: 0 }, Date.UTC(2026, 6, 1, 5, 0)],
      [{ id: 'y4', interval: 'year', anchorDay: 15, anchorMonth: 7, tzOffsetMin: 0 }, Date.UTC(2026, 6, 10, 12, 0)],
      [{ id: 'y5', interval: 'year', anchorDay: 15, anchorMonth: 7, tzOffsetMin: 0 }, Date.UTC(2026, 8, 3, 12, 0)],
    ]),
    starter: S('periodKey(sub, now)'),
    solution: SOL_PERIOD_KEY,
    hints: ['`new Date(now + offset * 60000)` read with `getUTC*` gives the local wall-clock date.', 'Moving back one month from January lands in December of the previous year.'],
    explanation: 'The period key is the idempotency key of the invoice run, so it must be computed the same way on every retry and for the customer\'s own calendar. At 23:00 UTC on January 31 a customer at UTC+2 is already in February, while one at UTC-5 three hours later is still in January. Fixed offsets keep the drill deterministic; production code uses IANA zones because offsets change with daylight saving.',
    skills: ['date-math', 'idempotency'],
  }),
  fnEx({
    slug: 'invoice-run',
    title: 'An idempotent invoice run',
    prompt: "Export `invoiceRun(subs, period, existing)`. `subs` is a page of `{ id, status, priceCents }` (a retried page may contain the same subscription twice), `existing` is an array of invoice keys already in the database, and an invoice key is `id + ':' + period`.\n\nFor each subscription in order: if `status !== 'active'`, skip it with reason `'inactive'`; else if its key already exists (in `existing` or created earlier in this run), skip it with reason `'exists'`; otherwise create `{ key, subId, amountCents }`. Return `{ created, skipped }` where skipped entries are `{ subId, reason }`.",
    fn: 'invoiceRun',
    cases: cases(invoiceRunRef, [
      [[{ id: 's1', status: 'active', priceCents: 4900 }, { id: 's2', status: 'canceled', priceCents: 4900 }, { id: 's3', status: 'active', priceCents: 9900 }, { id: 's4', status: 'active', priceCents: 1900 }, { id: 's4', status: 'active', priceCents: 1900 }], '2026-03-01', ['s1:2026-03-01', 's3:2026-03-01']],
      [[{ id: 'a', status: 'active', priceCents: 100 }, { id: 'b', status: 'past_due', priceCents: 200 }], '2026-04-01', ['a:2026-03-01']],
      [[{ id: 'a', status: 'active', priceCents: 100 }], '2026-04-01', ['a:2026-04-01']],
    ]),
    starter: S('invoiceRun(subs, period, existing)'),
    solution: SOL_INVOICE_RUN,
    hints: ['Put the existing keys in a Set and add each new key as you create it.'],
    explanation: "A re-run after a crash finds `s1` and `s3` already invoiced and only creates the rest; the duplicated `s4` row (a retried page) is created once. `past_due` subscriptions are skipped here because dunning owns them. In SQL the same rule is `INSERT ... ON CONFLICT (subscription_id, period) DO NOTHING`, which also protects you from two workers running the same page.",
    skills: ['idempotency', 'data-transformation'],
    reviewOf: ref(M, 'billing-answer', 'build-invoice'),
    tier: 'core',
  }),
  outputEx({
    slug: 'output-billing-retry',
    title: 'Trace a crashed and retried run',
    prompt: 'The first run crashes after two invoices; the retry runs the whole page again. Predict exactly what is printed.',
    code: code`
      const invoices = new Set();
      function run(subs, period, crashAfter) {
        let made = 0;
        for (const s of subs) {
          const key = s + ':' + period;
          if (invoices.has(key)) { console.log('skip ' + key); continue; }
          if (made === crashAfter) { console.log('crash'); return; }
          invoices.add(key);
          made++;
          console.log('create ' + key);
        }
      }
      run(['s1', 's2', 's3'], '03', 2);
      run(['s1', 's2', 's3'], '03', -1);
      console.log(invoices.size);
    `,
    hints: ['The retry sees what the first run stored.'],
    explanation: 'The first run creates s1 and s2, then crashes before s3. The retry skips the two existing keys and creates only s3, so there are exactly 3 invoices. Without the natural key, the retry would have created s1 and s2 again.',
    skills: ['idempotency'],
  }),
  matchEx({
    slug: 'match-billing-parts',
    title: 'Billing components',
    prompt: 'Match each component of the design with the job it does.',
    pairs: [
      ['`UNIQUE (subscription_id, period)`', 'One invoice per period, even on retry'],
      ['Provider idempotency key', 'One charge per invoice'],
      ['Verified payment webhooks', 'Authoritative payment status'],
      ['Dunning state machine', 'Retries, reminders, then suspension'],
      ['Entitlement snapshot cache', 'Fast feature checks on every request'],
      ['Credit notes', 'Corrections without editing invoices'],
    ],
    hints: ['Two are about duplicates, one about status, one about failure, one about speed, one about mistakes.'],
    explanation: 'Each component answers one hidden requirement. Being able to say which requirement a box exists for is what keeps a design from reading like a list of buzzwords.'
  }),
  quiz({
    slug: 'quiz-billing-senior',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "How do you guarantee a customer is never charged twice for the same month?" Which answer is the senior one?',
    options: [
      'A UNIQUE (subscription, period) key, an idempotency key per charge, and a daily charges-vs-invoices check.',
      'Before creating an invoice, query whether one exists for that subscription and month, and only then call the provider to charge.',
      'Billing runs as event-driven microservices on an exactly-once stream replicated synchronously across three regions.',
      'A distributed lock around the whole billing job, so only one worker can ever be charging cards at a time.',
    ],
    answer: 0,
    hints: ['Look for protection on both sides of the provider call, plus a way to detect what slipped through.'],
    explanation: 'The senior answer layers a database constraint, a provider-side idempotency key, and a detection mechanism. Check-then-act races under concurrent workers; a global lock serializes the spike and still double-charges if the crash lands after the charge; the multi-region exactly-once stream is over-engineered and still needs the same keys at the provider boundary.',
    skills: ['idempotency', 'senior-signals'],
  }),
  parsonsEx({
    slug: 'parsons-charge-invoice',
    title: 'Create and charge, safely',
    prompt: 'Arrange the lines into `chargeInvoice(db, provider, sub, period)`: insert the invoice if missing (ignoring a conflict), read it back, skip if already paid, and charge with a key derived from the invoice id.',
    lines: [
      'function chargeInvoice(db, provider, sub, period) {',
      "  const key = sub.id + ':' + period;",
      "  const ins = db.prepare('INSERT INTO invoices (key, cents) VALUES (?, ?) ON CONFLICT (key) DO NOTHING').run(key, sub.priceCents);",
      "  const inv = db.prepare('SELECT id, status FROM invoices WHERE key = ?').get(key);",
      "  if (inv.status === 'paid') return { key, charged: false };",
      "  const res = provider.charge(sub.customerId, sub.priceCents, { idempotencyKey: 'inv-' + inv.id });",
      '  return { key, charged: res.ok, created: ins.changes === 1 };',
      '}',
    ],
    distractors: ['  const res = provider.charge(sub.customerId, sub.priceCents);'],
    hints: ['The SELECT must run after the INSERT so the row exists on the first run.'],
    explanation: 'The natural key comes first, the conflict-ignoring insert makes creation idempotent, the read-back finds either the new or the old invoice, and the charge carries a key derived from that invoice. The distractor charges without an idempotency key, so a retry after a timeout can charge the card twice.',
    skills: ['idempotency', 'sql-transactions'],
  }),
  writtenEx({
    slug: 'written-billing-mock',
    title: 'Mock: the full billing answer',
    difficulty: 2,
    prompt: 'Interviewer: **"Design billing for our B2B SaaS: monthly and annual plans, seat-based pricing, mid-cycle upgrades, invoices emailed on renewal, card payments through a provider, and access cut off if payment keeps failing. You have 45 minutes."**\n\nWrite the answer you would give, in 12 to 15 sentences: requirements (including the ones I did not say), numbers, data model, the billing-run flow, dunning, entitlements, and what you would deep-dive next. Assume 200k subscriptions, 60% renewing on the 1st in a 2-hour window, and 20k entitlement checks per second.',
    starter: 'Requirements (stated and hidden):\n\nNumbers:\n\nData model:\n\nBilling run:\n\nDunning:\n\nEntitlements:\n\nNext deep dive:\n',
    solution:
      'Requirements: plans, seats, mid-cycle upgrades, renewal invoices, card charges and suspension, plus the unstated rules: never double-invoice or double-charge, finalized invoices are immutable (corrections are credit notes), entitlement checks are on the hot path, and renewals happen on the customer\'s local date.\n' +
      'Numbers: 60% of 200k is 120k invoices in 2 hours, about 17 per second, each with a provider call; entitlements are 20k reads per second against data that changes a few times a day.\n' +
      'Data model: plans and versioned prices that are never edited; subscriptions with price_id, seats, anchor day, time zone and status; invoices with status draft, finalized, paid or void and UNIQUE (subscription_id, period); invoice_lines; credit_notes; payment_attempts.\n' +
      'Billing run: a job pages through subscriptions due today in each zone, inserts the draft with ON CONFLICT DO NOTHING, adds plan, seat and adjustment lines (mid-cycle upgrades land as proration adjustment lines, using the rules from course 16), finalizes, and charges with idempotency key inv-<id>. Verified provider webhooks, deduped by event id, move the invoice to paid or failed.\n' +
      'Dunning: a failed charge moves the subscription to past_due; retries go out after 1, 3 and 5 days with emails, and a fourth failure suspends access. Success restores access and sends a receipt.\n' +
      'Entitlements: a per-tenant snapshot (plan features plus add-ons, empty when suspended) cached in the app tier, invalidated by subscription-change events with a 60-second TTL as the safety net, so revocation is bounded and checks never hit the billing database.\n' +
      'Next deep dive: the renewal spike against the provider rate limit (spread with a stable per-subscription offset), and a daily comparison of provider charges against invoices to catch anything the keys missed.',
    rubric: rubric([
      ['mid-hidden-requirements', 'Mid bar: Surfaces the unstated requirements: no double invoice or charge, immutable finalized invoices, fast entitlement checks, local-time renewals.'],
      ['mid-data-model', 'Mid bar: Sketches plans/prices, subscriptions, invoices with a status lifecycle, invoice lines, and credit notes.'],
      ['mid-idempotent-run', 'Mid bar: Makes the run idempotent with a unique (subscription, period) key and passes a provider idempotency key.'],
      ['mid-dunning', 'Mid bar: Uses webhooks for payment status and a dunning schedule that ends in suspension and restores on success.'],
      ['senior-spike-numbers', 'Senior bar: Turns the 60%-in-2-hours figure into a per-second rate and checks it against the provider limit.'],
      ['senior-entitlement-bound', 'Senior bar: Serves entitlements from a cached snapshot with explicit invalidation and a stated staleness bound.'],
      ['senior-detection', 'Senior bar: Adds a way to detect drift between invoices and provider charges instead of trusting the keys alone.'],
    ]),
    hints: ['Organize around the two correctness rules and the one hot path.'],
    explanation: 'A strong full answer makes the hidden requirements explicit before drawing anything, then shows each one landing in a specific table, key, or cache. The senior items are about quantities and detection: the spike rate against the provider, a bound on revocation lag, and a check that catches what idempotency keys miss.' + BAR + REVEAL_ANSWER,
    skills: ['system-design', 'idempotency'],
  }),
  writtenEx({
    slug: 'explain-billing-invoice-key',
    title: 'Explain it back: the invoice key',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: why is an invoice identified by (subscription, period) instead of an id generated per attempt, and what does that buy you when the billing job crashes and reruns?',
    solution: 'An invoice is identified by what it bills, so every rerun computes the same key and UNIQUE (subscription_id, period) turns a second insert into a no-op. Idempotency then lives in a constraint, not in hope: a crashed run can restart from the top without double-invoicing anyone.',
    rubric: rubric([
      ['natural-key', 'Says the key is derived from what the invoice bills (subscription and period), so a rerun computes the same key.'],
      ['constraint', 'Names the unique constraint (or ON CONFLICT DO NOTHING) as what makes the second insert a no-op.'],
      ['why', 'Gives the why: a crashed run can be rerun safely, idempotency enforced as a constraint.'],
    ]),
    hints: ['What would a random id per attempt do on the rerun?'],
    explanation: 'A per-attempt id is new on every rerun, so nothing collides and the customer gets a second invoice. The natural key is the same on every attempt, so the database can refuse the duplicate. The provider idempotency key `inv-<invoice id>` extends the same idea across the charge.',
    skills: ['idempotency'],
  }),
  fnEx({
    slug: 'build-invoice',
    title: 'Challenge: build one invoice',
    difficulty: 3,
    prompt: "Export `buildInvoice(sub, period, priorInvoices, creditNotes)`. `sub` is `{ id, planCents, seats, includedSeats, seatCents, discountPct, adjustments }` where `adjustments` are `{ desc, cents }` lines computed elsewhere (for example proration, course 16). The invoice key is `sub.id + ':' + period`.\n\n" +
      "1. If `priorInvoices` (`{ id, key, status }`) has this key with a status other than `'draft'`, return `{ status: 'exists', key, invoiceId }`. A draft is rebuilt and keeps its id; otherwise the id is `'inv_' + key`.\n" +
      "2. Lines in order: `{ desc: 'Plan', cents: planCents }`; if `seats > includedSeats`, `{ desc: 'Extra seats x' + n, cents: n * seatCents }`; then each adjustment.\n" +
      "3. If `discountPct > 0` and the subtotal so far is positive, add `{ desc: 'Discount ' + discountPct + '%', cents: -off }` with `off = Math.round(subtotal * discountPct / 100)` (skip the line if `off` is 0).\n" +
      "4. Apply credit notes (`{ id, subId, remainingCents }`) for this subscription, in order, while the amount due is positive: use `min(remainingCents, due)` and add `{ desc: 'Credit ' + id, cents: -used }`.\n" +
      "5. Return `{ status: 'built', key, invoiceId, lines, totalCents, carryCents, creditsUsed }`: `totalCents` is the final due amount floored at 0, `carryCents` is the amount below zero (to issue as a new credit note), and `creditsUsed` lists `{ id, cents }`.",
    fn: 'buildInvoice',
    cases: cases(buildInvoiceRef, [
      [{ id: 's1', planCents: 9900, seats: 12, includedSeats: 10, seatCents: 800, discountPct: 10, adjustments: [{ desc: 'Seats added mid-cycle', cents: 1200 }] }, '2026-03-01', [], [{ id: 'cn1', subId: 's1', remainingCents: 500 }, { id: 'cn9', subId: 's2', remainingCents: 5000 }]],
      [{ id: 's1', planCents: 9900, seats: 5, includedSeats: 10, seatCents: 800, discountPct: 0, adjustments: [] }, '2026-03-01', [{ id: 'inv_77', key: 's1:2026-03-01', status: 'finalized' }], []],
      [{ id: 's1', planCents: 9900, seats: 5, includedSeats: 10, seatCents: 800, discountPct: 0, adjustments: [] }, '2026-03-01', [{ id: 'inv_77', key: 's1:2026-03-01', status: 'draft' }, { id: 'inv_70', key: 's1:2026-02-01', status: 'paid' }], [{ id: 'cn2', subId: 's1', remainingCents: 20000 }, { id: 'cn3', subId: 's1', remainingCents: 100 }]],
      [{ id: 's3', planCents: 2000, seats: 1, includedSeats: 1, seatCents: 500, discountPct: 25, adjustments: [{ desc: 'Downgrade refund', cents: -3500 }] }, '2026-03-01', [], [{ id: 'cn4', subId: 's3', remainingCents: 900 }]],
      [{ id: 's4', planCents: 3, seats: 1, includedSeats: 1, seatCents: 0, discountPct: 10, adjustments: [] }, '2026-03-01', [], []],
      [{ id: 's5', planCents: 10, seats: 1, includedSeats: 1, seatCents: 0, discountPct: 10, adjustments: [] }, '2026-03-01', [], []],
      [{ id: 's6', planCents: 9900, seats: 1, includedSeats: 1, seatCents: 0, discountPct: 1, adjustments: [] }, '2026-03-01', [], []],
    ]),
    starter: S('buildInvoice(sub, period, priorInvoices, creditNotes)'),
    solution: SOL_BUILD_INVOICE,
    hints: ['Handle the existing-invoice check before building anything.', 'Compute the discount from the subtotal of plan, seats and adjustments only.', 'Track the due amount as you add credit lines and stop when it reaches 0.'],
    explanation: 'The invoice builder is where the hidden requirements become code: a finalized invoice is returned untouched (immutability and idempotency), a draft is rebuilt under the same id, credits are consumed only up to what is owed, and an invoice never goes negative; the excess becomes a new credit note instead. In the fourth case a downgrade refund larger than the plan fee leaves 1,500 cents to carry forward, and the existing credit is not touched because nothing is due.',
    skills: ['data-transformation', 'idempotency'],
  }),
]), ['retrieve-billing-unique', 'clarify-billing', 'est-billing-spike', 'diagram-billing', 'period-key', 'invoice-run', 'output-billing-retry', 'quiz-billing-clarify', 'match-billing-parts', 'quiz-billing-senior', 'parsons-charge-invoice', 'written-billing-mock', 'worked-billing-answer', 'explain-billing-invoice-key', 'card-billing-idempotency', 'build-invoice']);

// ---------- Lesson B: deep dive and gauntlet ----------

const billingDeepDive = arrange(lesson('billing-deep-dive', 'Billing: deep dive and follow-up gauntlet', `
## After the 45 minutes

If you have not yet run this case timed, do it first in the [mock interview](/mock): this lesson drills the seams that round probes.

You have given the full answer (Lesson A). The interviewer now picks a seam and pushes. This lesson never re-asks the whole design: it drills the three deep dives billing interviews reach for, then runs the follow-up gauntlet.

**Recap.** Webhooks arrive at least once, so "exactly once" means an idempotent effect behind at-least-once delivery ([end-to-end semantics](/lesson/distributed-data/delivery-sagas/end-to-end-semantics)). A scheduler that runs on two pods stays safe only when it enqueues one job per (schedule, run time) ([next-run scheduling](/lesson/background-jobs/scheduling/next-run)). The first two items retrieve both before the deep dives.

### From the answer, worked: one invoice per period

\`\`\`js
const key = sub.id + ':' + period;          // 1. the natural key of an invoice
if (seen.has(key)) return 'exists';          // 2. a retry finds the earlier work
seen.add(key);                               // 3. claim the key before side effects
charge(sub, { idempotencyKey: 'inv-' + key });// 4. the provider dedupes the charge too
\`\`\`

Line 1 is the whole idea: an invoice is identified by *what it bills* (this subscription, this period), not by a random id minted per attempt. Line 2 is what a \`UNIQUE (subscription_id, period)\` constraint does in the database. Line 3 claims the key before anything leaves the building. Line 4 passes a key derived from the invoice, so a crash between "charge sent" and "charge recorded" cannot charge twice: the provider returns the first result.

### Deep dive 1: dunning as a state machine

Payment failure is not one event; it is a small state machine: \`active\` to \`past_due\` on a failed charge, retries after 1, 3 and 5 days, \`suspended\` after the fourth failure, back to \`active\` on success. The timer that says "retry is due" belongs to a durable timer service (course 57 owns durable timers and their replay; cite it, do not rebuild it). Your code only decides the **transition** and the **action** for each event, and it must ignore duplicates and early timer firings.

### Deep dive 2: entitlements at a point in time

Entitlements are a fold over subscription events: plan changes, add-ons, suspension. Folding up to time \`t\` answers both "what may this tenant do now?" (the cached snapshot) and "what did they have when support says the feature broke?" (an audit question).

### Deep dive 3: the renewal spike

120k invoices in 2 hours meets a provider rate limit. Spread the run with a **stable** offset per subscription (a hash of its id), so a retry lands the same subscription in the same slot.

### Worked example: a duplicate webhook

\`\`\`js
dunningNext({ status: 'active', attempts: 0, nextRetryAt: null }, { type: 'payment_succeeded' }, now);
// -> { status: 'active', attempts: 0, nextRetryAt: null, action: 'none' }
\`\`\`

The state is already active, so a second \`payment_succeeded\` (providers deliver webhooks at least once) produces \`action: 'none'\`: no second receipt email. The same rule makes an early \`retry_due\` harmless: the transition checks \`now >= nextRetryAt\` itself instead of trusting whoever fired the timer.
`, [
  quiz({
    slug: 'quiz-billing-outage-senior',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "The payment provider is down for three hours during your renewal spike on the 1st. What happens?" Which answer is the senior one?',
    options: [
      'Invoices still finalize; charges queue and retry with the same keys; no one enters dunning.',
      'Charges fail, so those subscriptions enter dunning and we retry them on the normal 1/3/5-day schedule.',
      'We fail over to a second provider in another region through a multi-provider payment mesh we build.',
      'We pause the whole billing job until the provider is back, then run it again from the very beginning.',
    ],
    answer: 0,
    hints: ['Whose failure is it: the card\'s or the provider\'s?'],
    explanation: 'The senior answer separates a provider outage from a card decline: the invoice is still correct and final, charges wait in a queue and retry with the same idempotency keys, and nobody is pushed toward suspension because the provider was down. Pausing and restarting works only because of idempotency and wastes the window; a home-built multi-provider mesh is over-engineering for a three-hour outage.',
    skills: ['reliability', 'senior-signals'],
  }),
  flashcard({
    slug: 'card-credit-note',
    front: 'A finalized invoice turns out to be wrong. How is it corrected?',
    back: 'Issue a **credit note** that references the invoice (and, if needed, a new invoice). The finalized invoice itself is never edited, because it may already be in the customer\'s accounting system.',
    explanation: 'Immutability is what lets customers, auditors, and your own ledger trust an invoice number.',
  }),
  stepsEx({
    slug: 'worked-billing-deep-dive',
    title: 'Deep dive: revocation and the spike',
    prompt: 'The interviewer pushes on two seams: entitlement revocation and the renewal spike. Predict each move.',
    steps: [
      { text: '**Interviewer:** "A tenant is suspended at 10:00:00. How long can they keep using paid features?" Entitlements are cached per tenant in each app instance at 20k checks per second.',
        question: 'What bounds the staleness?',
        options: ['An invalidation event on change, plus a short TTL', 'Nothing explicit: entries expire when the LRU evicts them under memory pressure', 'Every request reads the billing database'], answer: 0 },
      { text: 'Publish a `subscription.changed` event; each instance drops that tenant\'s snapshot. If an instance misses the event, the 60 s TTL caps the damage. So: **revocation within seconds normally, 60 s worst case**, and you say that number out loud.',
        question: 'The interviewer asks: "Why not just read the database every time?" What is the cost?',
        options: ['20k reads per second for data that changes a few times a day', 'It would be slower to write invoices', 'It breaks idempotency keys'], answer: 0 },
      { text: 'A short TTL plus invalidation keeps 99.9%+ of checks in memory. **Interviewer:** "Now the spike: 120k invoices at 17 per second, and the provider allows 10."',
        question: 'How do you schedule the charges?',
        options: ['Spread over a longer window with a stable hash offset per subscription', 'Charge as fast as the queue allows and lean on backoff retries whenever the provider answers 429', 'Randomly shuffle the subscriptions each run'], answer: 0 },
      { text: 'At 10 per second the spike needs 3.3 hours, so widen the window. A stable offset (hash of the subscription id) means a retried run puts each subscription back in the same slot, and per-minute caps keep you under the limit. 429s still happen, so the queue retries with backoff and the same idempotency key.' },
    ],
    hints: ['Name the staleness bound, then compare the spike rate with the limit.'],
    explanation: 'Both seams end with a number: a revocation bound and a schedule length. Deep dives go well when each mechanism you add is justified by one of those numbers.',
    skills: ['caching', 'capacity-estimation'],
  }),
  fnEx({
    slug: 'dunning-next',
    title: 'The dunning state machine',
    prompt: "Export `dunningNext(state, event, now)`. `state` is `{ status, attempts, nextRetryAt }` with status `'active' | 'past_due' | 'suspended' | 'canceled'`. Retries wait `RETRY_DAYS = [1, 3, 5]` days (`DAY = 86400000` ms). Return the new `{ status, attempts, nextRetryAt, action }`:\n\n" +
      "- `canceled` is terminal: any event returns the state unchanged with `action: 'none'`. A `canceled` event on any other status returns `{ status: 'canceled', attempts, nextRetryAt: null, action: 'cut-access' }`.\n" +
      "- `payment_succeeded`: from `active`, unchanged with `'none'` (duplicate webhook); otherwise `{ status: 'active', attempts: 0, nextRetryAt: null }` with action `'restore-access'` from suspended, else `'send-receipt'`.\n" +
      "- `payment_failed`: from `suspended`, unchanged with `'none'`. Otherwise `attempts + 1`; if that exceeds 3, `{ status: 'suspended', nextRetryAt: null, action: 'cut-access' }`; else `{ status: 'past_due', nextRetryAt: now + RETRY_DAYS[attempts - 1] * DAY, action: 'notify-failed' }`.\n" +
      "- `retry_due` (fired by the timer service): `'retry-charge'` only when `past_due` and `now >= nextRetryAt`; otherwise unchanged with `'none'`.",
    fn: 'dunningNext',
    cases: cases(dunningRef, [
      [{ status: 'active', attempts: 0, nextRetryAt: null }, { type: 'payment_failed' }, 1000],
      [{ status: 'past_due', attempts: 1, nextRetryAt: 1000 + DAY }, { type: 'payment_failed' }, 1000 + DAY],
      [{ status: 'past_due', attempts: 3, nextRetryAt: 9 * DAY }, { type: 'payment_failed' }, 9 * DAY],
      [{ status: 'suspended', attempts: 4, nextRetryAt: null }, { type: 'payment_succeeded' }, 10 * DAY],
      [{ status: 'past_due', attempts: 2, nextRetryAt: 5 * DAY }, { type: 'payment_succeeded' }, 4 * DAY],
      [{ status: 'active', attempts: 0, nextRetryAt: null }, { type: 'payment_succeeded' }, 500],
      [{ status: 'past_due', attempts: 1, nextRetryAt: 2 * DAY }, { type: 'retry_due' }, 2 * DAY - 1],
      [{ status: 'past_due', attempts: 1, nextRetryAt: 2 * DAY }, { type: 'retry_due' }, 2 * DAY],
      [{ status: 'canceled', attempts: 2, nextRetryAt: null }, { type: 'payment_failed' }, 50],
      [{ status: 'past_due', attempts: 2, nextRetryAt: 3 * DAY }, { type: 'canceled' }, 50],
      [{ status: 'canceled', attempts: 1, nextRetryAt: null }, { type: 'canceled' }, 60],
      [{ status: 'past_due', attempts: 2, nextRetryAt: 5 * DAY }, { type: 'payment_failed' }, 5 * DAY],
    ]),
    starter: 'const DAY = 86400000;\nconst RETRY_DAYS = [1, 3, 5];\n\n' + S('dunningNext(state, event, now)'),
    solution: SOL_DUNNING,
    hints: ['Handle the terminal state first, then branch on the event type.', 'The 4th failure (attempts becomes 4) suspends.'],
    explanation: 'Each transition is idempotent where it must be: duplicate success webhooks send no second receipt, and an early or duplicate `retry_due` does nothing because the transition checks `nextRetryAt` itself. The timer service that fires `retry_due` is a separate durable component (course 57); keeping the decision here and the clock there is what makes both testable.',
    skills: ['reducers', 'idempotency'],
    tier: 'core',
  }),
  fnEx({
    slug: 'entitlements-at',
    title: 'Entitlements at a point in time',
    prompt: "Export `entitlementsAt(plans, events, t)`. `plans` maps plan name to a feature list. `events` are `{ at, type, value }` with type `'plan' | 'addon' | 'remove-addon' | 'suspend' | 'resume'`, possibly out of order. Apply events with `at <= t`, sorted by `at` (ties keep input order). Return `{ plan, suspended, features }`: `plan` is the latest plan or `null`; `features` is the sorted, de-duplicated union of the plan's features and active add-ons, or `[]` when suspended or with no plan.",
    fn: 'entitlementsAt',
    cases: cases(entitlementsRef, [
      [PLANS, [{ at: 10, type: 'plan', value: 'starter' }, { at: 50, type: 'plan', value: 'pro' }, { at: 30, type: 'addon', value: 'audit-log' }], 60],
      [PLANS, [{ at: 10, type: 'plan', value: 'starter' }, { at: 50, type: 'plan', value: 'pro' }, { at: 30, type: 'addon', value: 'audit-log' }], 40],
      [PLANS, [{ at: 10, type: 'plan', value: 'pro' }, { at: 20, type: 'suspend' }, { at: 25, type: 'addon', value: 'sandbox' }], 30],
      [PLANS, [{ at: 10, type: 'plan', value: 'pro' }, { at: 20, type: 'suspend' }, { at: 40, type: 'resume' }, { at: 20, type: 'addon', value: 'sso' }], 45],
      [PLANS, [{ at: 5, type: 'addon', value: 'sandbox' }, { at: 5, type: 'remove-addon', value: 'sandbox' }, { at: 7, type: 'plan', value: 'enterprise' }], 9],
      [PLANS, [{ at: 100, type: 'plan', value: 'pro' }], 50],
      [PLANS, [{ at: 10, type: 'plan', value: 'starter' }, { at: 50, type: 'plan', value: 'pro' }], 50],
    ]),
    starter: S('entitlementsAt(plans, events, t)'),
    solution: SOL_ENTITLEMENTS,
    hints: ['Filter by time first, then sort with the original index as the tie-breaker.', 'A Set de-duplicates features that are both in the plan and bought as an add-on.'],
    explanation: 'Treating entitlements as a fold over subscription events gives you two things for free: the cache can be rebuilt from the log at any time, and support can answer "what did this tenant have on the 14th?" exactly. Suspension hides features without forgetting add-ons, so `resume` brings them back.',
    skills: ['reducers', 'data-transformation'],
  }),
  codeEx({
    slug: 'renewal-spread',
    title: 'Spread the renewal spike',
    prompt: 'Export `renewalSpread(subIds, windowMin, perMinute)`. The starter includes `fnv1a(s)`, a 32-bit hash. For each id in order, its preferred minute is `fnv1a(id) % windowMin`. If that minute already holds `perMinute` subscriptions, try the next minute, and so on; if no minute up to `windowMin - 1` has room, add the id to `overflow`.\n\nReturn `{ schedule, overflow, busiestMinute }`: `schedule` maps id to its minute, and `busiestMinute` is the largest number of subscriptions placed in any one minute.',
    starter: FNV + '\n\n' + S('renewalSpread(subIds, windowMin, perMinute)'),
    solution: SOL_SPREAD,
    tests: [
      t('places every id within the cap', `${has('renewalSpread')}
        const ids = Array.from({ length: 12 }, (_, i) => 'sub-' + i);
        const got = mod.renewalSpread(ids, 6, 3);
        assert.deepStrictEqual(got, ${JSON.stringify(spreadRef(Array.from({ length: 12 }, (_, i) => 'sub-' + i), 6, 3))});
        assert.ok(got.busiestMinute <= 3);`),
      t('the schedule is stable across retries', `${has('renewalSpread')}
        const ids = ['acme', 'globex', 'initech', 'umbrella', 'hooli'];
        const a = mod.renewalSpread(ids, 10, 1);
        const b = mod.renewalSpread(ids, 10, 1);
        assert.deepStrictEqual(a, ${JSON.stringify(spreadRef(['acme', 'globex', 'initech', 'umbrella', 'hooli'], 10, 1))});
        assert.deepStrictEqual(a, b, 'same ids, same slots');`),
      t('overflow when the window is too small', `${has('renewalSpread')}
        const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
        assert.deepStrictEqual(mod.renewalSpread(ids, 3, 2), ${JSON.stringify(spreadRef(['a', 'b', 'c', 'd', 'e', 'f', 'g'], 3, 2))});`),
    ],
    hints: ['Keep an array of counts per minute.', 'Walk forward from the preferred minute; do not wrap around.'],
    explanation: 'Hashing the id gives each subscription a stable "preferred" slot, so a retried run, or next month\'s run, puts it in the same place; random jitter would reshuffle everything and make a half-finished run hard to reason about. The per-minute cap is derived from the provider rate limit, and a non-empty overflow is the signal to widen the window rather than exceed the limit.',
    skills: ['rate-limiting', 'capacity-estimation'],
  }),
  outputEx({
    slug: 'output-dunning-trace',
    title: 'Trace a dunning sequence',
    prompt: 'A compact dunning reducer processes four events. Predict exactly what is printed.',
    code: code`
      const RETRY = [1, 3, 5];
      function next(s, ev) {
        if (ev === 'ok') return s.status === 'active' ? { ...s, note: 'none' } : { status: 'active', attempts: 0, note: 'receipt' };
        const attempts = s.attempts + 1;
        if (attempts > RETRY.length) return { status: 'suspended', attempts, note: 'cut' };
        return { status: 'past_due', attempts, note: 'retry in ' + RETRY[attempts - 1] + 'd' };
      }
      let s = { status: 'active', attempts: 0 };
      for (const ev of ['fail', 'fail', 'ok', 'ok']) {
        s = next(s, ev);
        console.log(ev + ' -> ' + s.status + ' (' + s.note + ')');
      }
    `,
    hints: ['A success resets the attempt counter.'],
    explanation: 'Two failures schedule retries after 1 and then 3 days; the first success restores the account and sends a receipt; the duplicate success changes nothing. Resetting `attempts` on success matters: otherwise a customer who failed twice in March would be suspended by a single failure in April.'
  }),
  spotEx({
    slug: 'spot-dunning-early',
    title: 'Suspended one retry too early',
    prompt: 'Customers are being suspended on their **third** failed payment, and the promised third retry (after 5 days) never happens. Click the buggy line.',
    code: code`
      const RETRY_DAYS = [1, 3, 5];
      function onPaymentFailed(state, now) {
        const attempts = state.attempts + 1;
        if (attempts >= RETRY_DAYS.length) {
          return { status: 'suspended', attempts, nextRetryAt: null };
        }
        const wait = RETRY_DAYS[attempts - 1] * 86400000;
        return { status: 'past_due', attempts, nextRetryAt: now + wait };
      }`,
    bugLines: [4],
    hints: ['After the third failure, which retry should still be scheduled?'],
    explanation: 'With `>=`, the third failure (attempts 3) suspends instead of scheduling the 5-day retry. The schedule has three retries, so suspension belongs to the fourth failure: `attempts > RETRY_DAYS.length`.',
    skills: ['debugging'],
  }),
  retrieve('distributed-data/delivery-sagas/exactly-once-is-dedupe', quiz({
    slug: 'retrieve-billing-exactly-once',
    title: 'Is payment handling exactly-once?',
    tier: 'core',
    prompt: 'The provider delivers each payment webhook at least once. Interviewer: "So is your payment handling exactly-once?" Which answer holds up?',
    options: [
      'Delivery is at-least-once; the effect is once: dedupe by event id, make the update idempotent',
      'Yes: the provider guarantees exactly-once delivery when webhooks are signed with an HMAC and a timestamp',
      'Yes, as long as the handler acknowledges each webhook only after commit, the provider never resends it',
      'No, so we accept an occasional duplicate receipt and refund customers who complain',
    ],
    answer: 0,
    hints: ['Can a network guarantee a message arrives exactly once, or only that you handle it once?'],
    explanation: 'No transport can promise exactly-once delivery: an acknowledgement can be lost after the commit, and the provider resends. What you can promise is an exactly-once *effect*: dedupe by event id and make the state change idempotent (an already-paid invoice stays paid, with no second receipt). Signatures prove who sent the webhook, not how many times.',
    skills: ['idempotency'],
  })),
  retrieve('background-jobs/scheduling/enqueue-by-run-key', quiz({
    slug: 'retrieve-billing-run-key',
    title: 'Two schedulers, one billing run',
    prompt: 'Two scheduler pods both fire the "billing run for 2026-03-01" cron at 00:00 UTC. What keeps it to one run?',
    options: [
      'Each pod enqueues a job keyed by (schedule, run time); the second insert conflicts and is dropped',
      'Run the scheduler on one pod only, with a health check that restarts it on another pod when it dies',
      'Add a random delay of up to a minute to each pod, so the two pods almost never fire in the same second',
      'Keep a "running" flag in the pod\'s memory and check it before starting',
    ],
    answer: 0,
    hints: ['Which option still holds when both pods are healthy and fire in the same millisecond?'],
    explanation: 'A run key makes the duplicate scheduler harmless: both pods try to enqueue (billing, 2026-03-01T00:00Z) and the unique key keeps one job. One pod plus a health check leaves a gap (and a double run during failover); a random delay only makes the collision rarer; an in-memory flag is per pod, so each pod sees its own "not running".',
    skills: ['idempotency', 'scheduling'],
  })),
  retrieve('design-follow-ups/correctness/invariants-checked-and-repaired', stepsEx({
    slug: 'followups-billing',
    title: 'Three follow-ups: scale, correctness, operability',
    prompt: 'The interviewer has your billing design on the board and asks three follow-ups in the course 61 structures. Predict the strong first move for each.',
    steps: [
      { text: '**Follow-up 1, scale.** "We grow to 2 million subscriptions. What happens on the 1st?"',
        question: 'What hits a wall first?',
        options: ['The provider limit: 1.2M charges in 2 hours is about 167/s against 25/s', 'The invoices table: 1.2M rows a month needs sharding by tenant right away', 'Entitlement checks, which grow tenfold'], answer: 0 },
      { text: 'At 25 per second the run takes about 13 hours, so spread charges across the day with a stable offset and ask the provider for a higher limit; a few hundred invoice inserts per second is one database\'s normal load. **Follow-up 2, correctness.** "How would you know, with evidence, that nobody was charged twice last month?"',
        question: 'What is the evidence?',
        options: ['A daily join of provider charges to invoices by key, with mismatches bucketed', 'The UNIQUE constraint makes a double charge impossible, so no check is needed', 'Support tickets that say "charged twice", refunded each month'], answer: 0 },
      { text: 'The constraint covers invoices, not the card: the charge lives at the provider, so only a reconciliation proves it. The buckets are charges with no invoice, invoices charged twice, and paid invoices with no charge; small doubles are refunded with a credit note, anything else pages. **Follow-up 3, operability.** "It is 01:30 on the 1st. How do you know the run is healthy?"',
        question: 'Which signal should page someone?',
        options: ['Charge-queue age, and invoices finalized versus due', 'CPU and memory on the billing worker, with an alert at 80% for five minutes', 'Any single declined card'], answer: 0 },
      { text: 'Age of the oldest queued charge and "invoices finalized so far versus subscriptions due" are symptoms a customer would feel; a declined card is normal, and CPU says nothing about correctness. Alert on absence too: no invoice finalized for 15 minutes inside the window means the run stopped.' },
    ],
    hints: ['Name the first resource to saturate, the invariant and its check, then a symptom-based signal.'],
    explanation: 'Each follow-up has a structure (course 61): scale names the first wall and the cheap lever, correctness states the invariant and the reconciliation that proves it, operability alerts on what a customer feels. The timed [mock interview](/mock) injects these while you answer.',
    skills: ['system-design', 'senior-signals'],
  })),
  matchEx({
    slug: 'match-billing-gauntlet',
    title: 'Gauntlet: first move',
    prompt: 'Match each follow-up the interviewer throws at your billing design with the first move of a good answer.',
    pairs: [
      ['"The provider is down on the 1st"', 'Queue charges and retry with the same keys'],
      ['"We are raising prices 20%"', 'New price version, switch at next renewal'],
      ['"Refund after the invoice was paid"', 'Issue a credit note against the invoice'],
      ['"We now sell in the EU"', 'Store tax per line from a tax service'],
      ['"Move to usage-based pricing"', 'Add metering that feeds closed periods'],
    ],
    hints: ['Each answer protects one of the hidden requirements.'],
    explanation: 'Each first move preserves an invariant from the original design: idempotent charges, immutable prices and invoices, and closed billing periods. Usage-based pricing is case 2 of this course.',
  }),
  quiz({
    slug: 'quiz-refund-finalized',
    title: 'Refund after finalization',
    prompt: 'A customer is refunded $50 after their March invoice was finalized and paid. What changes in the billing records?',
    options: [
      'A credit note against the March invoice; the invoice itself is unchanged',
      'The March invoice total is edited down by $50 and a corrected PDF is emailed to the billing contact',
      'The March invoice is deleted and a new one is issued for the corrected amount',
      'Nothing; refunds live only in the payment provider',
    ],
    answer: 0,
    hints: ['Which record may never change?'],
    explanation: 'A finalized invoice may already be in the customer\'s books. The credit note documents the correction, links to the original, and keeps your totals reconcilable with the provider.',
  }),
  writtenEx({
    slug: 'written-billing-outage',
    title: 'Gauntlet: the provider outage',
    difficulty: 2,
    prompt: 'Interviewer: **"Your payment provider is down from 00:00 to 03:00 UTC on the 1st, right in the renewal spike. Walk me through what your system does during and after the outage, and what you would change."** (6 to 10 sentences.)',
    starter: 'During the outage:\n\nAfter recovery:\n\nWhat I would change:\n',
    solution:
      'During the outage the invoice run keeps going: invoices are built and finalized because they do not depend on the provider, and each charge goes onto a queue with its idempotency key. The charge worker sees timeouts and 5xx errors, classifies them as provider errors rather than card declines, opens a circuit breaker after a burst of failures, and stops hammering the provider. No subscription moves to past_due because of a provider error, so nobody starts the dunning clock or loses access. Entitlements are unaffected because they come from the subscription state, not from payment calls.\n' +
      'After recovery the breaker half-opens, and the queue drains at the provider limit: about 120k charges at 25 per second take roughly 80 minutes, so customers see charges a few hours late. Retries reuse the same idempotency keys, so a charge that actually succeeded right before the outage is not repeated. Webhooks that arrive late or twice are deduped by event id.\n' +
      'I would add an alert on queue age, a status-page note for finance, and a daily check comparing finalized invoices with provider charges so anything stuck is visible.',
    rubric: rubric([
      ['mid-invoices-continue', 'Mid bar: Keeps building and finalizing invoices during the outage; only charging waits.'],
      ['mid-same-keys', 'Mid bar: Retries charges from a queue with the same idempotency keys, so nothing is charged twice.'],
      ['mid-no-dunning', 'Mid bar: Does not treat provider errors as declines, so no one enters dunning or loses access.'],
      ['senior-drain-math', 'Senior bar: Estimates the catch-up time from the backlog and the provider rate limit.'],
      ['senior-breaker-alert', 'Senior bar: Adds a circuit breaker and an alert on charge-queue age or a daily invoice-vs-charge check.'],
    ]),
    hints: ['Split the work into what needs the provider and what does not.'],
    explanation: 'The core insight is that the provider is only needed for one step, so the outage should delay charging and nothing else. A senior answer adds the catch-up arithmetic and the signals that would page someone if the backlog did not drain.' + BAR + REVEAL_DEEP,
    skills: ['reliability', 'idempotency'],
    reviewOf: ref(M, 'billing-deep-dive', 'written-price-change'),
  }),
  writtenEx({
    slug: 'written-price-change',
    title: 'Senior follow-up: changing prices under live customers',
    prompt: 'Interviewer: **"Product wants to raise prices 20% for existing customers next quarter, and in a year move the Pro plan to usage-based pricing. How does your design absorb both without a billing incident?"** (8 to 12 sentences.)',
    starter: 'Price rise:\n\nRollout and safety:\n\nUsage-based move:\n\nWhat could go wrong:\n',
    solution:
      'Price rise: prices are versioned rows that are never edited, and each subscription points at a price_id. The rise is a new price version; existing subscriptions move to it at their next renewal, so no mid-period proration and no invoice ever mixes two prices. Customers on annual plans keep their price until the annual renewal unless the contract says otherwise, and anyone grandfathered simply never gets a migration row.\n' +
      'Rollout and safety: the migration is a scheduled change per subscription (subscription_id, effective_period, new_price_id), created by an idempotent bulk job, so re-running it adds nothing. Customers get notice 30 days ahead with an invoice preview built by the same buildInvoice code, and finance reviews a dry-run revenue diff. I would migrate in cohorts (internal accounts, then 5% of a region) and watch payment failure and churn rates per cohort before widening. Rolling back is cheap until a cohort renews: delete its pending migration rows.\n' +
      'Usage-based move: the invoice already supports adjustment lines, so usage arrives as lines computed from closed metering periods (the metering case). Pro customers get a new price version with a usage component; the first usage invoice is billed in arrears for a period that is closed, never estimated.\n' +
      'What could go wrong: double-applying the migration (prevented by the unique key), a rise hitting a customer mid-dispute (exclude open disputes), and tax or currency rounding differences between the preview and the invoice, so the preview must use the real builder.',
    rubric: rubric([
      ['mid-versioned-prices', 'Mid bar: Creates a new price version instead of editing the price; subscriptions reference a price id.'],
      ['mid-at-renewal', 'Mid bar: Switches each subscription at its next renewal, avoiding mid-period mixed pricing.'],
      ['mid-grandfathering', 'Mid bar: Handles grandfathered customers and annual contracts explicitly.'],
      ['senior-idempotent-migration', 'Senior bar: Makes the bulk migration an idempotent, reviewable dataset (one row per subscription and period) with a dry-run revenue diff.'],
      ['senior-cohorts-rollback', 'Senior bar: Rolls out in cohorts with metrics (failures, churn) and states the rollback point.'],
      ['senior-usage-bridge', 'Senior bar: Bridges to usage pricing via closed-period usage lines, billed in arrears.'],
    ]),
    hints: ['Where does the price live, and when does a subscription start seeing the new one?', 'How would you make the change reversible?'],
    explanation: 'Price changes are where billing designs show whether they treated prices and invoices as immutable history. The senior moves are the reviewable migration dataset, cohort rollout with a rollback point, and recognizing that usage pricing needs closed periods.' + BAR,
    skills: ['senior-signals', 'architecture-decisions'],
  }),
  writtenEx({
    slug: 'explain-billing-entitlements',
    title: 'Explain it back: entitlements off the hot path',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: why do entitlement checks read a cached snapshot instead of the billing database, and what bounds how long a suspended tenant keeps paid features?',
    solution: 'At 20k checks per second against data that changes a few times a day, billing must stay off the hot path, so each app instance serves a per-tenant snapshot. A subscription-change event invalidates it within seconds, and a 60-second TTL bounds the worst case if an event is missed.',
    rubric: rubric([
      ['off-hot-path', 'Gives the why: billing must never be on the hot path (20k checks per second, rarely changing data).'],
      ['invalidation', 'Names an invalidation event on subscription change.'],
      ['bound', 'States a worst-case staleness bound, such as a short TTL.'],
    ]),
    hints: ['Say the read rate, the mechanism, and the number you would tell product.'],
    explanation: 'The snapshot keeps billing off the request path; invalidation makes it fresh in the normal case; the TTL is the honest worst case when an event is lost. Saying "seconds normally, 60 seconds worst case" out loud is the senior signal.',
    skills: ['caching'],
  }),
]), ['retrieve-billing-exactly-once', 'retrieve-billing-run-key', 'quiz-billing-outage-senior', 'worked-billing-deep-dive', 'dunning-next', 'entitlements-at', 'renewal-spread', 'output-dunning-trace', 'spot-dunning-early', 'match-billing-gauntlet', 'followups-billing', 'quiz-refund-finalized', 'written-billing-outage', 'written-price-change', 'explain-billing-entitlements', 'card-credit-note']);

export default module_(M, 'Case 1: Subscription Billing', [billingAnswer, billingDeepDive]);
