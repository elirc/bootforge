// Case library, cases 7-9 (c16a, wave 15): orders, bookings and a payments ledger. Rebuilt from course 32's
// e-commerce and booking cases and course 30's payments ledger (both archived); their tested SQLite drills are
// reused by slug with take(). Each lesson follows the library template (see workTheCase in _mock.mjs).
import { lesson, module_, quiz, writtenEx, stepsEx, estimateEx, retrieve } from '../_lib.mjs';
import { diagramEx } from '../_diagram.mjs';
import { rubric, BAR, workTheCase, clarifySteps, take, arrange } from './_mock.mjs';
import ecommerce from '../32-system-design-crud-cases/ecommerce-orders.mjs';
import booking from '../32-system-design-crud-cases/booking-reservations.mjs';
import payments from '../30-system-design-case-studies/payments-ledger.mjs';

const M = 'commerce-cases';

// ---------- Case 7: online store, inventory and orders ----------

const ORDERS_REVEAL = `

**After your attempt: what this answer had to cover**

#### Hidden requirements to surface

- Never sell more units than exist, even when thousands of shoppers check out the same product at once.
- An abandoned cart must not lock stock forever: holds expire and are released.
- Payment results arrive late and more than once, so confirming an order must be idempotent.
- Orders follow a strict lifecycle: a cancelled order is never shipped, and a shipped one is never cancelled without a return.

#### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "check stock, then insert the order" | one conditional UPDATE (or a unique hold row) so the database refuses the oversell |
| "reserve items in the cart" | holds with an expiry, a sweeper that releases them, and confirmation on payment |
| "handle the payment webhook" | dedupe by event id, and a confirm that is a no-op on an already-paid order |
| "it scales with more servers" | the flash sale is one hot row: admission control or a queue in front, with the write rate stated |

#### Common mistakes

- Reading stock, checking it in code, then writing it back (two shoppers both see 1 left).
- Decrementing stock only when payment succeeds, so 2,000 people pay for 500 units.
- Holds without an expiry, so a bot can empty the shelf by filling carts.
- Treating the second payment webhook as a second order.
`;

const orders = arrange(lesson('orders', 'Case 7: online store, inventory and orders', `
## The prompt

**Interviewer:** "Design the inventory and ordering system for our online store: product pages show stock, customers check out carts, payments go through a provider, and a few times a year we run a flash sale."

**What you already know:** a conditional update and a state machine are owned elsewhere (the recap below links them); this case assembles them under load and adds what a store needs on top: holds that expire, and payments that confirm an order exactly once.

**Recap.** A guarded write such as \`UPDATE products SET stock = stock - ? WHERE sku = ? AND stock >= ?\` lets the database refuse an oversell, where read-check-write lets two buyers both win ([races and atomic updates](/lesson/system-design-crud/concurrency/races-atomic)). An order's status changes only through a transition table ([state machines](/lesson/engineering-practice/code-design/state-machines)). The first item retrieves the first of these, and a later item in the lesson the second.

### Numbers (the interviewer's answer when you ask about scale)

Normally about 50 checkouts a minute; a flash sale puts 20k shoppers on one product with 500 units, most of them in the first 10 seconds; a cart holds its items for 15 minutes.

${workTheCase('orders')}
`, [
  stepsEx({
    slug: 'clarify-orders',
    title: 'Clarifying questions',
    prompt: 'You have five minutes for questions. At each step, pick the question you would ask next; the interviewer\'s answer appears only after you choose.',
    steps: clarifySteps('**Interviewer:** "Design inventory and ordering for our online store, including the occasional flash sale. Questions?"', [
      { options: ['Should product pages show "only 3 left"?', 'Is it ever acceptable to sell more units than we have?', 'Which payment provider do we use, and do they support Apple Pay and Google Pay?'], answer: 1,
        ask: 'Is it ever acceptable to sell more units than we have?',
        reply: 'Never. Overselling a flash-sale item means refunds, angry customers and press. Stock must be exact even when thousands check out at once.' },
      { options: ['What happens to items sitting in a cart that nobody checks out?', 'Do we need gift wrapping as an option at checkout?', 'Which currency do prices use?'], answer: 0,
        ask: 'What happens to items sitting in a cart that nobody checks out?',
        reply: 'Today they lock the stock until someone notices. During the last sale, bots filled carts and the item showed sold out while units sat unpaid. Holds have to expire.' },
      { options: ['Do customers get an order confirmation email with their tracking number?', 'How does the payment provider tell us a payment succeeded?', 'Can the order page show a map?'], answer: 1,
        ask: 'How does the payment provider tell us a payment succeeded?',
        reply: 'By webhook. It can arrive minutes late, and the provider resends it until we answer 200, so we sometimes get it twice.' },
    ], '**What you surfaced:** no overselling under concurrency, holds that expire, and payment confirmations that arrive late and twice. Ask about the order lifecycle too (can a shipped order be cancelled?), and you have all four rules the design hangs on.'),
    hints: ['Ask about correctness under concurrency, abandoned work, and how outside systems report back.'],
    explanation: 'Overselling, abandoned holds and duplicated webhooks each add a mechanism: a guarded write, an expiry plus a sweeper, and an idempotent confirm. Presentation questions add none.',
    skills: ['system-design', 'requirements'],
  }),
  retrieve('system-design-crud/concurrency/atomic-updates-over-read-modify-write', take(ecommerce, 'take-stock', {
    schema: true,
    title: 'Atomic conditional decrement',
    tier: 'core',
    explanation: 'One conditional UPDATE is the whole oversell defence: the check and the write are one statement, so two shoppers can never both take the last unit, and `changes` tells the caller who won. Validating the quantity matters too: a negative quantity would turn the decrement into an increment and mint stock.',
  })),
  estimateEx({
    slug: 'est-orders-flash',
    title: 'Estimate the flash-sale write rate',
    tier: 'core',
    prompt: 'From the numbers in the lesson: 20k shoppers try to buy one product in the first 10 seconds of a flash sale. **Estimate the checkout attempts per second against that one product\'s stock row.**',
    unit: 'attempts/s',
    answer: 2000,
    chain: '- 20,000 shoppers / 10 s = 2,000 attempts per second\n- All of them update the same row (one SKU)\n- Only 500 can succeed; 19,500 must hear "sold out" quickly',
    decides: 'The flash sale is a single hot row, not a capacity problem: keep the conditional decrement, put admission control or a queue in front so the database sees a bounded rate, and answer sold-out from a cached counter once stock hits zero.',
    skills: ['capacity-estimation'],
  }),
  diagramEx({
    slug: 'diagram-orders',
    title: 'Draw the store',
    tier: 'core',
    prompt: 'Draw the store with the parts below (not every part belongs). Checkout reserves stock in the database with an expiry and never holds a transaction open while the customer pays. The provider reports payment results by webhook, and the handler confirms the order. A sweeper releases expired holds. No stock decision is made from a cache.',
    parts: [['web', 'client', 'Shopper'], ['checkout', 'service', 'Checkout API'], ['shopdb', 'db', 'Orders + inventory DB'], ['provider', 'third-party', 'Payment provider'],
      ['hooks', 'service', 'Payment webhook handler'], ['sweeper', 'worker', 'Hold sweeper'], ['stockcache', 'cache', 'Stock cache for checkout decisions']],
    constraints: [
      { rule: 'edge', from: 'checkout', to: 'shopdb', label: 'Checkout reserves stock in the database' },
      { rule: 'noPath', from: 'checkout', to: 'provider', mode: 'sync', label: 'Checkout never waits on the payment provider' },
      { rule: 'edge', from: 'provider', to: 'hooks', label: 'Payment results arrive by webhook' },
      { rule: 'edge', from: 'hooks', to: 'shopdb', label: 'The webhook handler confirms the order' },
      { rule: 'edge', from: 'sweeper', to: 'shopdb', label: 'A sweeper releases expired holds' },
      { rule: 'absent', node: 'stockcache', label: 'No stock decision is made from a cache' },
      { rule: 'acyclicSync' },
    ],
    reference: { elements: ['web', 'checkout', 'shopdb', 'provider', 'hooks', 'sweeper'], flows: [
      ['web', 'checkout', 'sync', 'POST /checkout'], ['checkout', 'shopdb', 'sync', 'conditional decrement + hold with expiry'],
      ['web', 'provider', 'sync', 'pay on the provider page'], ['provider', 'hooks', 'async', 'payment webhook'],
      ['hooks', 'shopdb', 'sync', 'confirm order (idempotent)'], ['sweeper', 'shopdb', 'sync', 'release expired holds']] },
    hints: ['Where is stock decided, who talks to the provider, and what happens to a hold nobody pays for?'],
    explanation: 'Stock is decided in one place, the database, by a guarded write that also records a hold with an expiry. The shopper pays on the provider\'s page, so checkout never holds a lock while a card is entered; the webhook confirms the order idempotently, and the sweeper returns expired holds to stock. A cache may show "only 3 left" on product pages, but it must never decide a sale.',
    skills: ['system-design', 'concurrency'],
  }),
  quiz({
    slug: 'api-orders',
    title: 'API and data model: the sold-out checkout',
    prompt: 'A shopper checks out a cart while the last unit is taken by someone else a millisecond earlier. Which response and data model handle it cleanly?',
    options: [
      '200 with an empty order, and the client polls a stock endpoint every few seconds until the units come back in stock',
      '409 Conflict naming the sold-out line; stock lives on products, holds in a reservations table with expires_at',
      '500 Internal Server Error, because the conditional UPDATE changed zero rows, which the driver reports as a failed write',
      '202 Accepted, then the order is created later if stock reappears',
    ],
    answer: 1,
    hints: ['Is a sold-out item a server failure, a success, or a conflict with current state?'],
    explanation: 'Zero rows changed is a normal business outcome, a conflict with the current state, so 409 with the line that failed lets the UI say what happened. Stock stays on the product row (the conditional decrement), and each hold is a reservation row with an expiry that the sweeper can release.',
    skills: ['api-design'],
  }),
  take(ecommerce, 'output-conditional-update'),
  retrieve('engineering-practice/code-design/explicit-state-machines', take(ecommerce, 'next-status', {
    explanation: 'One transition table means the API, the admin tool and the webhook handler share a single definition of what may happen to an order: a duplicate or late `pay` on a cancelled order returns null instead of resurrecting it. The `hasOwn` checks matter, because a plain lookup would treat "toString" as a valid event.',
  })),
  retrieve('design-follow-ups/scale/first-thing-to-saturate', stepsEx({
    slug: 'followups-orders',
    title: 'Three follow-ups: scale, failure, correctness',
    prompt: 'The store is on the board. The interviewer asks three follow-ups in the course 61 structures. Predict the strong first move for each.',
    steps: [
      { text: '**Follow-up 1, scale.** "The next flash sale has 200k shoppers for 5,000 units."',
        question: 'What saturates first?',
        options: ['The product\'s single stock row', 'The number of web servers, which must grow tenfold before the sale', 'The orders table\'s storage'], answer: 0 },
      { text: 'Every attempt updates the same row, so lock waits pile up long before CPU does. Admit shoppers through a waiting room at a rate the row can serve, answer sold-out from a counter once it hits zero, and keep the conditional decrement as the last line of defence. **Follow-up 2, failure.** "The provider\'s webhooks are delayed by an hour during the sale."',
        question: 'What happens to the holds?',
        options: ['Holds expire after 15 minutes, so paid orders lose their stock', 'Nothing changes; webhooks always arrive in time', 'The sweeper is paused until webhooks catch up'], answer: 0 },
      { text: 'That is the trap: the sweeper releases stock that has actually been paid for. Before releasing a hold, query the provider for that payment (or extend holds whose checkout started a payment), and when a late success finds its hold gone, re-take stock or refund automatically. **Follow-up 3, correctness.** "How do you prove you never oversold?"',
        question: 'What is the invariant?',
        options: ['Initial stock = remaining + active holds + sold, per SKU', 'No customer complained about a missing item last month', 'The database never reported an error during the sale'], answer: 0 },
      { text: 'State it and check it: for every SKU, starting stock equals remaining stock plus active holds plus confirmed order lines. A reconciliation job runs it after every sale and pages on any difference, and the CHECK (stock >= 0) constraint backs it up in the schema.' },
    ],
    hints: ['A hot row, a race between the sweeper and the webhook, and an invariant you can count.'],
    explanation: 'Scale answers name the first thing to saturate (one row, not the fleet); failure answers find the second-order bug (the sweeper releasing paid stock); correctness answers state an invariant and a check. Case 13 (the ticket drop) goes deeper on admission control.',
    skills: ['system-design', 'senior-signals'],
  })),
  writtenEx({
    slug: 'written-orders-mock',
    title: 'Mock: the full store answer',
    difficulty: 2,
    prompt: 'Interviewer: **"Design inventory and ordering for our online store: product pages show stock, customers check out carts, payments go through a provider, and a few times a year we run a flash sale. You have 45 minutes."**\n\nWrite the answer you would give, in 10 to 14 sentences: requirements (including the ones I did not say), numbers, data model, the checkout flow, payment confirmation, the flash sale, and what you would deep-dive next. Assume 50 checkouts a minute normally and 20k shoppers for 500 units in a flash sale.',
    starter: 'Requirements (stated and hidden):\n\nNumbers:\n\nData model:\n\nCheckout:\n\nPayment confirmation:\n\nFlash sale:\n\nNext deep dive:\n',
    solution:
      'Requirements: product stock, cart checkout, provider payments and flash sales, plus the unstated rules: never oversell, holds expire so abandoned carts free their stock, payment webhooks arrive late and twice, and orders follow a strict lifecycle.\n' +
      'Numbers: normal load is under one checkout a second; a flash sale is 20k shoppers in 10 seconds, about 2,000 attempts a second on one stock row, of which only 500 succeed.\n' +
      'Data model: products with stock and a CHECK (stock >= 0); reservations (cart, sku, qty, expires_at); orders with a status from a transition table; order_lines; payments keyed by the provider event id.\n' +
      'Checkout: one transaction does the conditional decrement (UPDATE ... WHERE stock >= qty) for every line and inserts the holds with a 15-minute expiry, so a sold-out line returns 409 and nothing is held.\n' +
      'Payment confirmation: the shopper pays on the provider page; the verified webhook, deduped by event id, moves the order from pending to paid, and a duplicate is a no-op. A sweeper releases expired holds, but checks the provider first so a delayed payment never loses its stock.\n' +
      'Flash sale: the stock row is the bottleneck, so a waiting room admits shoppers at a rate the row can serve, and a counter answers sold-out once stock reaches zero; the conditional decrement stays as the guarantee.\n' +
      'Next deep dive: the invariant per SKU (initial = remaining + held + sold) checked after every sale, and what happens when the provider is down mid-sale.',
    rubric: rubric([
      ['mid-hidden-requirements', 'Mid bar: Surfaces the unstated rules: no overselling, expiring holds, late and duplicate webhooks, a strict order lifecycle.'],
      ['mid-guarded-write', 'Mid bar: Decrements stock with one conditional UPDATE (or a unique hold row), not read-check-write.'],
      ['mid-holds', 'Mid bar: Holds have an expiry and a sweeper releases them.'],
      ['mid-idempotent-confirm', 'Mid bar: Confirms payment from a verified webhook, deduped so a second delivery changes nothing.'],
      ['senior-hot-row', 'Senior bar: Turns the flash sale into a per-second rate on one row and puts admission control in front of it.'],
      ['senior-sweeper-race', 'Senior bar: Handles the race between the hold sweeper and a late payment.'],
      ['senior-invariant', 'Senior bar: States the stock invariant per SKU and checks it with a reconciliation.'],
    ]),
    hints: ['Organize around one correctness rule (never oversell) and the three ways it can break: races, abandoned holds and late payments.'],
    explanation: 'A strong answer names the hidden rules first and lands each in one mechanism: a guarded write, an expiry and a sweeper, an idempotent confirm, a transition table. The senior items are quantities and second-order effects: the hot-row rate, the sweeper racing a late webhook, and an invariant you can count.' + BAR + ORDERS_REVEAL,
    skills: ['system-design', 'concurrency'],
  }),
  writtenEx({
    slug: 'explain-orders-holds',
    title: 'Explain it back: holds that expire',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: why does checkout reserve stock with an expiry instead of decrementing only when payment succeeds, and what releases a hold nobody pays for?',
    solution: 'Decrementing only on payment lets more shoppers pay than there are units, so checkout takes the stock at once with a guarded write and records a hold that expires. Abandoned carts must not lock stock, so a sweeper releases expired holds, after checking that no payment for them is still in flight.',
    rubric: rubric([
      ['reserve-early', 'Takes the stock at checkout with a guarded write, so nobody can pay for a unit that is gone.'],
      ['expiry', 'Gives the hold an expiry and a sweeper that releases it.'],
      ['why', 'Gives the why: abandoned carts (and bots) must not lock stock forever.'],
    ]),
    hints: ['What goes wrong if stock is taken late, and what goes wrong if it is never given back?'],
    explanation: 'Reserve early, release on expiry, confirm on payment: that is the whole lifecycle of a unit of stock. The check against in-flight payments is what stops the sweeper from releasing a unit someone has just paid for.',
    skills: ['concurrency'],
  }),
]), ['take-stock', 'clarify-orders']);

// ---------- Case 8: hotel rooms and meeting-room bookings ----------

const BOOKINGS_REVEAL = `

**After your attempt: what this answer had to cover**

#### Hidden requirements to surface

- Two guests can never hold the same room for overlapping nights, even when they book in the same second.
- A guest holds a room for about 10 minutes while paying; an unpaid hold must free itself.
- Nights and slots are in the hotel's local time zone, including across daylight saving changes.
- Back-to-back bookings are allowed: a checkout on the 12th and a check-in on the 12th do not conflict.

#### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "check availability, then insert" | the check and the insert in one transaction under a lock, or a key the database enforces |
| "store dates" | half-open intervals [check-in, check-out) in the hotel's zone, so back-to-back bookings pass |
| "temporary holds" | holds with an expiry that the availability rule ignores once expired; the cleanup job only tidies |
| "cache search results" | searches on replicas or a cache; the booking check always on the primary |

#### Common mistakes

- Closed intervals, so a checkout and a check-in on the same day look like a conflict.
- Checking availability on a read replica that lags behind the booking just made.
- Relying on the hold-cleanup job for correctness, so a late job double books a room.
- Storing local dates without the hotel's zone, so a DST change shifts every booking by an hour.
`;

const bookings = arrange(lesson('bookings', 'Case 8: hotel rooms and meeting rooms', `
## The prompt

**Interviewer:** "Design booking for a chain of 300 hotels: guests search availability, hold a room while they pay, and get a confirmation. The hotels' meeting rooms book in 30-minute slots."

**What you already know:** half-open intervals and UTC-plus-zone storage are date habits you have practised; replicas and their lag are course 29's. This case puts them on the critical path of a booking.

**Recap.** Read replicas lag behind the primary, so a read that must see the latest write (does this room have a booking?) goes to the primary ([replicas and caches](/lesson/system-design-fundamentals/scaling-reads/replicas-caches)). The first item retrieves it before the case starts.

### Numbers (the interviewer's answer when you ask about scale)

300 hotels with about 200 rooms each; 2M availability searches a day, with a peak of about 5 times the average; about 50k bookings a day; a hold lasts 10 minutes.

${workTheCase('bookings')}
`, [
  stepsEx({
    slug: 'clarify-bookings',
    title: 'Clarifying questions',
    prompt: 'You have five minutes for questions. At each step, pick the question you would ask next; the interviewer\'s answer appears only after you choose.',
    steps: clarifySteps('**Interviewer:** "Design booking for a chain of 300 hotels, including meeting rooms in 30-minute slots. Questions?"', [
      { options: ['Two guests try to book the last room for the same nights within a second. Who gets it?', 'Do we show room photos in a carousel?', 'Which loyalty tiers exist?'], answer: 0,
        ask: 'Two guests try to book the last room for the same nights within a second. Who gets it?',
        reply: 'Exactly one of them. A double-booked room means a guest at the front desk with nowhere to sleep; it must never happen.' },
      { options: ['Can guests pick their bed type?', 'Is the confirmation email sent in the guest\'s own language and with the hotel\'s branding?', 'How long can a guest hold a room while paying?'], answer: 2,
        ask: 'How long can a guest hold a room while paying?',
        reply: 'About 10 minutes. If they abandon the payment page, the room must come back on its own.' },
      { options: ['Which time zone are check-in dates and meeting slots in?', 'Do meeting rooms have projectors?', 'Should the search page remember a guest\'s last search and suggest similar hotels?'], answer: 0,
        ask: 'Which time zone are check-in dates and meeting slots in?',
        reply: 'The hotel\'s local time. A 9:00 meeting in Lisbon is 9:00 in Lisbon all year, across daylight saving changes.' },
    ], '**What you surfaced:** exactly one winner for the last room, holds that expire after 10 minutes, and dates in the hotel\'s zone. Ask whether a checkout and a check-in on the same day conflict (they must not), and you have the interval rule too.'),
    hints: ['Ask about the race, the hold, and the clock.'],
    explanation: 'The race decides where the booking check runs and how it is enforced; the hold decides the expiry rule; the clock decides how dates are stored. Photos and loyalty tiers change none of that.',
    skills: ['system-design', 'requirements'],
  }),
  retrieve('system-design-fundamentals/scaling-reads/replica-lag', quiz({
    slug: 'retrieve-bookings-replica',
    title: 'Which database answers "is it free?"',
    tier: 'core',
    prompt: 'Searches run on read replicas that lag up to 2 seconds. A guest picks a room from the results and clicks Book. Where must the booking check read?',
    options: [
      'The same replica that served the search, so the guest sees consistent results',
      'Any replica, because 2 seconds of lag is too short to matter for a booking',
      'The primary, inside the transaction that inserts the hold',
      'A cache of availability refreshed every minute from the primary database',
    ],
    answer: 2,
    hints: ['Which store has seen the booking made 500 ms ago?'],
    explanation: 'A booking made half a second ago is on the primary and maybe not yet on a replica, so a replica check can approve a double booking. Searches may be stale (the booking check catches it); the decision itself reads and writes the primary in one transaction.',
    skills: ['consistency'],
  })),
  estimateEx({
    slug: 'est-bookings-search',
    title: 'Estimate peak search traffic',
    tier: 'core',
    prompt: 'From the numbers in the lesson: 2M availability searches a day, with a peak of about 5 times the average. **Estimate peak searches per second.**',
    unit: 'searches/s',
    answer: 116,
    chain: '- 2,000,000 / 86,400 s ≈ 23 searches/s on average\n- × 5 at peak ≈ 116 searches/s\n- Bookings: 50k a day is under 1 per second on average',
    decides: 'Searches are the load and can be served from replicas or a cache; bookings are tiny in volume, so the design effort goes into the overlap check on the primary, not into scaling writes.',
    skills: ['capacity-estimation'],
  }),
  diagramEx({
    slug: 'diagram-bookings',
    title: 'Draw the booking system',
    tier: 'core',
    prompt: 'Draw booking with the parts below (not every part belongs). Searches read a replica and never load the primary. Holds and confirmations write the primary, and the booking check never reads a replica. A job cancels expired holds. Nothing serializes every booking in the chain behind one lock.',
    parts: [['guest', 'client', 'Guest'], ['search', 'service', 'Availability search'], ['replica', 'db', 'Read replica'], ['booking', 'service', 'Booking API'],
      ['primary', 'db', 'Bookings DB (primary)'], ['provider', 'third-party', 'Payment provider'], ['expirer', 'worker', 'Hold expiry job'], ['lock', 'service', 'Global booking lock']],
    constraints: [
      { rule: 'edge', from: 'search', to: 'replica', label: 'Searches read a replica' },
      { rule: 'noPath', from: 'search', to: 'primary', label: 'Searches never load the primary' },
      { rule: 'edge', from: 'booking', to: 'primary', label: 'Holds and confirmations write the primary' },
      { rule: 'noPath', from: 'booking', to: 'replica', mode: 'sync', label: 'The booking check never reads a replica' },
      { rule: 'edge', from: 'expirer', to: 'primary', label: 'A job cancels expired holds' },
      { rule: 'absent', node: 'lock', label: 'No single lock serializes every booking' },
      { rule: 'acyclicSync' },
    ],
    reference: { elements: ['guest', 'search', 'replica', 'booking', 'primary', 'provider', 'expirer'], flows: [
      ['guest', 'search', 'sync', 'search dates'], ['search', 'replica', 'sync', 'free rooms query'],
      ['guest', 'booking', 'sync', 'hold, then confirm'], ['booking', 'primary', 'sync', 'insert hold if no overlap (one transaction)'],
      ['guest', 'provider', 'sync', 'pay'], ['provider', 'booking', 'async', 'payment webhook'],
      ['expirer', 'primary', 'sync', 'cancel expired holds'], ['primary', 'replica', 'async', 'replication']] },
    hints: ['Split the read path from the decision path, then ask who frees an abandoned hold.'],
    explanation: 'Search and booking have different contracts: search may be slightly stale and lives on replicas; the booking decision reads and writes the primary in one transaction, so replication lag can never approve a double booking. The expiry job only tidies statuses, because the availability rule already ignores expired holds. A global lock would serialize 300 hotels for a rule that only needs per-room exclusivity.',
    skills: ['system-design', 'consistency'],
  }),
  quiz({
    slug: 'api-bookings',
    title: 'API and data model: when do two stays conflict?',
    prompt: 'Booking A is for nights [10th, 12th) and booking B asks for [12th, 14th) in the same room. With stays stored as half-open intervals `[check_in, check_out)`, which overlap condition is right, and what is the answer here?',
    options: [
      '`new.check_in <= old.check_out AND new.check_out >= old.check_in`, so A and B conflict and B must pick another room',
      '`new.check_in < old.check_out AND old.check_in < new.check_out`, so A and B do not conflict',
      '`new.check_in = old.check_in`, so only two stays that start on exactly the same night can ever conflict',
      'Any shared date conflicts, so A and B cannot both exist',
    ],
    answer: 1,
    hints: ['A checks out on the 12th; does B sleep there on the night of the 11th?'],
    explanation: 'With half-open intervals, two stays overlap when each starts before the other ends. A ends on the 12th exactly when B starts, so they do not overlap: back-to-back bookings are allowed, which is what hotels want. Closed intervals (`<=`) would refuse every back-to-back stay.',
    skills: ['date-math', 'sql'],
  }),
  take(booking, 'output-overlap-query'),
  take(booking, 'book-slots', { tier: 'core' }),
  take(booking, 'expire-holds', { schema: true }),
  retrieve('design-follow-ups/failure/decide-degradation', stepsEx({
    slug: 'followups-bookings',
    title: 'Three follow-ups: failure, scale, change',
    prompt: 'Three follow-ups in the course 61 structures. Predict the strong first move for each.',
    steps: [
      { text: '**Follow-up 1, failure.** "The payment provider is down for 20 minutes on a Friday evening."',
        question: 'What should guests experience?',
        options: ['Holds extend while the provider is down; book now, pay later', 'Searches are switched off until the provider is back, so nobody starts a booking', 'Holds expire as usual'], answer: 0 },
      { text: 'Decide the degradation per dependency: searches and holds do not need the provider, so they keep working; holds whose payment could not start are extended (or the hotel accepts pay-at-desk for loyal guests), and the expiry job uses the extended time. **Follow-up 2, scale.** "A conference opens 2,000 rooms in one city at 09:00."',
        question: 'Where is the pressure?',
        options: ['A burst of holds on a few hundred rooms', 'Search on the replicas', 'The payment provider\'s rate limit, which must be raised before 09:00 by the provider'], answer: 0 },
      { text: 'Searches scale on replicas and caches; what concentrates is the hold path for one hotel set. Keep the per-room check short, return "taken" fast, and offer the next free room instead of a generic error. **Follow-up 3, change.** "Meeting rooms now need recurring bookings, every Tuesday for a year."',
        question: 'How do you store them?',
        options: ['A rule plus materialized slot rows, each checked by the key', 'One row with a recurrence string, checked against new bookings in application code', 'Recurring bookings skip the conflict check'], answer: 0 },
      { text: 'Keep the database as the referee: store the recurrence rule for display and editing, and materialize the next months of slots as rows the primary key protects, extending the window with a job. Each slot is in the hotel\'s zone, so DST changes keep "Tuesday at 9:00" local.' },
    ],
    hints: ['Degrade per dependency, find the concentrated write, and keep the key as the referee.'],
    explanation: 'Failure answers say what keeps working and what degrades; scale answers find where load concentrates (a few rooms, not the fleet); change answers keep the invariant enforced by the database.',
    skills: ['system-design', 'senior-signals'],
  })),
  writtenEx({
    slug: 'written-bookings-mock',
    title: 'Mock: the full booking answer',
    difficulty: 2,
    prompt: 'Interviewer: **"Design booking for a chain of 300 hotels: guests search availability, hold a room while they pay, and get a confirmation; meeting rooms book in 30-minute slots. You have 45 minutes."**\n\nWrite the answer you would give, in 10 to 14 sentences: requirements (including the ones I did not say), numbers, data model, search, the booking transaction, holds, and what you would deep-dive next. Assume 2M searches and 50k bookings a day.',
    starter: 'Requirements (stated and hidden):\n\nNumbers:\n\nData model:\n\nSearch:\n\nBooking:\n\nHolds:\n\nNext deep dive:\n',
    solution:
      'Requirements: search, hold while paying, confirmation, and meeting-room slots, plus the unstated rules: never double book even in the same second, holds expire after about 10 minutes, dates and slots are in the hotel\'s local zone, and back-to-back stays are allowed.\n' +
      'Numbers: 2M searches a day is about 23 a second, around 116 at peak, while 50k bookings a day is under one a second, so reads are the load and correctness is the problem.\n' +
      'Data model: hotels with an IANA zone; rooms; bookings with room_id, a half-open [check_in, check_out), status held, confirmed or cancelled, and hold_expires_at; meeting slots as rows keyed by (room, slot_start).\n' +
      'Search: availability queries run on replicas (an anti-join of rooms against overlapping active bookings) and may be a second stale, because the booking check is authoritative.\n' +
      'Booking: on the primary, one transaction checks for an overlapping active booking (new.in < old.out and old.in < new.out, ignoring expired holds) and inserts the hold; for slots the primary key does it, and a duplicate insert simply fails.\n' +
      'Holds: the availability rule treats an expired hold as free, so correctness never waits for a job; a cleanup job marks them cancelled for reports, and a payment webhook confirms the hold.\n' +
      'Next deep dive: the hold during a provider outage, and recurring meeting bookings materialized as slot rows.',
    rubric: rubric([
      ['mid-hidden-requirements', 'Mid bar: Surfaces the unstated rules: no double booking under concurrency, expiring holds, local time zones, back-to-back stays allowed.'],
      ['mid-half-open', 'Mid bar: Stores stays as half-open intervals and states the overlap condition.'],
      ['mid-one-transaction', 'Mid bar: Checks overlap and inserts the hold in one transaction on the primary (or lets a key enforce slots).'],
      ['mid-holds', 'Mid bar: Holds expire and a payment confirmation turns a hold into a booking.'],
      ['senior-read-write-split', 'Senior bar: Separates stale-tolerant search on replicas from the authoritative check on the primary, with the numbers to justify it.'],
      ['senior-expiry-rule', 'Senior bar: Makes expired holds free by rule, so correctness never depends on the cleanup job.'],
      ['senior-zones', 'Senior bar: Stores the hotel\'s IANA zone and explains how DST affects nights and slots.'],
    ]),
    hints: ['One correctness rule (no overlap) enforced in one place, and a read path that may be stale.'],
    explanation: 'A strong booking answer is mostly about where the decision happens: one transaction on the primary with a half-open overlap rule, or a key for fixed slots. The senior moves are the read/write split justified by the numbers, expiry by rule rather than by job, and honest time-zone handling.' + BAR + BOOKINGS_REVEAL,
    skills: ['system-design', 'concurrency'],
  }),
  writtenEx({
    slug: 'explain-bookings-overlap',
    title: 'Explain it back: no overlap by construction',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: how does the design guarantee that two guests never hold the same room for overlapping nights, and why is a check in application code not enough?',
    solution: 'Two requests in the same second can both read "free" and both insert, so the database must be the referee. The overlap check and the insert run in one transaction on the primary, using half-open intervals, and fixed meeting slots go further: their primary key rejects a second booking outright.',
    rubric: rubric([
      ['why', 'Gives the why: concurrent requests both pass an application check (check-then-act).'],
      ['one-tx', 'Runs the overlap check and the insert in one transaction on the primary.'],
      ['key', 'Uses half-open intervals, and a key the database enforces where slots are fixed.'],
    ]),
    hints: ['What happens between your SELECT and your INSERT?'],
    explanation: 'The window between reading and writing is where double bookings come from. Closing it with a transaction (and, for slots, a key) is what "by construction" means: no interleaving of application code can break it.',
    skills: ['concurrency'],
  }),
]), ['retrieve-bookings-replica', 'clarify-bookings']);

// ---------- Case 9: a wallet and its ledger ----------

const LEDGER_REVEAL = `

**After your attempt: what this answer had to cover**

#### Hidden requirements to surface

- Money is never created or lost: every movement balances to zero, including fees.
- A client that retries after a timeout must not pay twice.
- Support and auditors ask for the balance at any past moment, so history is never edited.
- The card provider and the bank are the outside truth: the ledger reconciles with them daily.

#### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "a balance column per user" | balances derived from immutable, balanced entries; corrections are reversing entries |
| "use transactions" | each payment is one transaction of legs that sum to zero, with a check for accounts that may not go negative |
| "retry failed payments" | an idempotency key stored with the result, so a retry returns the first outcome |
| "the provider is the source of truth" | a daily reconciliation that classifies every mismatch and repairs it with entries |

#### Common mistakes

- Updating a balance column in place, so a disputed balance cannot be explained.
- Floats for money instead of integer minor units.
- Posting the debit and the credit in separate transactions.
- Deleting a wrong entry instead of posting a reversal.
`;

const ledger = arrange(lesson('ledger', 'Case 9: a wallet and its ledger', `
## The prompt

**Interviewer:** "Design the money movement for a wallet app: users top up from cards, pay merchants, and withdraw to their bank. They see a balance and a history."

**What you already know:** idempotency keys for creates are owned by course 31 and the recap below links them; billing (case 1) already used provider keys. This case is about the ledger itself: entries that always balance.

**Recap.** A create that a client may retry carries an idempotency key, stored with the result, so the retry returns the first answer instead of doing the work twice ([versions and double submits](/lesson/system-design-crud/concurrency/versions-double-submit)). The first item retrieves it before the case starts.

### Numbers (the interviewer's answer when you ask about scale)

5M users; about 20M money movements a day, each posted as 2 or 3 entries; the peak is about 3 times the average.

### The ledger schema used by the drills

Accounts may or may not go negative (the outside world, \`bank\`, may); every transaction has entries whose amounts are integers in cents. The drills seed \`bank\`, \`ana\`, \`ben\` and \`fees\`, and a first transaction \`t0\` that moved 10,000 from \`bank\` to \`ana\`.

${workTheCase('ledger')}
`, [
  stepsEx({
    slug: 'clarify-ledger',
    title: 'Clarifying questions',
    prompt: 'You have five minutes for questions. At each step, pick the question you would ask next; the interviewer\'s answer appears only after you choose.',
    steps: clarifySteps('**Interviewer:** "Design the money movement for a wallet app: top-ups, merchant payments, bank withdrawals, balances and history. Questions?"', [
      { options: ['Which card networks do we accept?', 'What does the app show as the wallet\'s colour theme?', 'Do merchants pay fees, and must fees and splits always add up exactly?'], answer: 2,
        ask: 'Do merchants pay fees, and must fees and splits always add up exactly?',
        reply: 'Yes, a percentage fee on every merchant payment. Finance needs every cent accounted for: nothing created, nothing lost, fees included.' },
      { options: ['What happens when the app times out and the user taps Pay again?', 'Can users set a profile photo?', 'How many countries are we launching in this year, and which languages do they need?'], answer: 0,
        ask: 'What happens when the app times out and the user taps Pay again?',
        reply: 'It happens all the time on bad networks. A second tap must never pay the merchant twice.' },
      { options: ['Should history show merchant logos?', 'What must support be able to answer about a past balance?', 'Do we round displayed amounts to whole units in the history list?'], answer: 1,
        ask: 'What must support be able to answer about a past balance?',
        reply: 'Exactly what the balance was at any moment, and why. Regulators and disputes ask for it, so history can never be rewritten.' },
    ], '**What you surfaced:** balanced movements including fees, retries that never pay twice, and history that explains any past balance. Ask how you know the card provider and the bank agree with you, and you have the fourth rule: a daily reconciliation.'),
    hints: ['Ask about exactness, retries and the past.'],
    explanation: 'Fees decide the shape of a transaction (legs that sum to zero), retries decide the idempotency key, and past balances decide that entries are immutable. Themes and logos decide nothing.',
    skills: ['system-design', 'requirements'],
  }),
  retrieve('system-design-crud/concurrency/double-submit', quiz({
    slug: 'retrieve-ledger-retry',
    title: 'The second tap on Pay',
    tier: 'core',
    prompt: 'The app sends `POST /payments` with header `Idempotency-Key: 7f3a`, times out, and sends the same request again. What should the server do with the second request?',
    options: [
      'Process it as a new payment, because the first one may have failed',
      'Find the stored result for key 7f3a and return it without posting anything',
      'Reject it with 400, because a key may only be sent once',
      'Wait one minute, then check the merchant\'s balance to see whether it increased',
    ],
    answer: 1,
    hints: ['The client cannot know whether the first request committed.'],
    explanation: 'The key is stored with the outcome in the same transaction as the entries, so the retry finds the first result and returns it: same payment id, no second posting. Rejecting the retry leaves the client unsure what happened; re-processing pays twice.',
    skills: ['idempotency'],
  })),
  estimateEx({
    slug: 'est-ledger-entries',
    title: 'Estimate the peak entry rate',
    tier: 'core',
    prompt: 'From the numbers in the lesson: 20M money movements a day, about 2.5 entries each, and a peak of 3 times the average. **Estimate the peak rate of ledger entries written, per second.**',
    unit: 'entries/s',
    answer: 1700,
    chain: '- 20,000,000 × 2.5 = 50M entries a day\n- 50M / 86,400 s ≈ 580 entries/s on average\n- × 3 at peak ≈ 1,700 entries/s',
    decides: 'A single well-indexed primary handles this, so no sharding yet; the real risk is a hot merchant account taking a lock on every payment, which you handle with sub-accounts or batched settlement.',
    skills: ['capacity-estimation'],
  }),
  diagramEx({
    slug: 'diagram-ledger',
    title: 'Draw the wallet',
    tier: 'core',
    prompt: 'Draw the wallet with the parts below (not every part belongs). Every money movement is posted as balanced entries in the ledger, and events are published only after the entries commit. Top-ups reach the card provider with an idempotency key. A daily job reconciles the ledger with the provider and the bank. Balances are never stored as an editable number.',
    parts: [['app', 'client', 'Wallet app'], ['api', 'service', 'Payments API'], ['ledgerdb', 'db', 'Ledger (entries + outbox)'], ['events', 'queue', 'Ledger events'],
      ['provider', 'third-party', 'Card provider'], ['bank', 'third-party', 'Bank'], ['recon', 'worker', 'Reconciliation job'], ['balances', 'db', 'Editable balances table']],
    constraints: [
      { rule: 'edge', from: 'api', to: 'ledgerdb', label: 'Every movement is posted as entries in the ledger' },
      { rule: 'before', from: 'api', first: 'ledgerdb', then: 'events', label: 'Events are published only after the entries commit' },
      { rule: 'path', from: 'api', to: 'provider', label: 'Top-ups reach the card provider' },
      { rule: 'edge', from: 'recon', to: 'ledgerdb', label: 'Reconciliation reads the ledger' },
      { rule: 'edge', from: 'recon', to: 'provider', label: 'Reconciliation compares with the provider' },
      { rule: 'edge', from: 'recon', to: 'bank', label: 'Reconciliation compares with the bank' },
      { rule: 'absent', node: 'balances', label: 'Balances are derived from entries, never edited' },
      { rule: 'acyclicSync' },
    ],
    reference: { elements: ['app', 'api', 'ledgerdb', 'events', 'provider', 'bank', 'recon'], flows: [
      ['app', 'api', 'sync', 'POST /payments with Idempotency-Key'], ['api', 'ledgerdb', 'sync', 'balanced entries + key + outbox row'],
      ['api', 'provider', 'sync', 'charge with idempotency key'], ['ledgerdb', 'events', 'async', 'outbox relay'],
      ['recon', 'ledgerdb', 'sync', 'read entries'], ['recon', 'provider', 'sync', 'settlement report'], ['recon', 'bank', 'sync', 'bank statement']] },
    hints: ['Where does a payment become real, and how do you find out you disagree with the outside world?'],
    explanation: 'The ledger is the single place money moves: each payment is one transaction of entries that sum to zero, with its idempotency key and an outbox row, so events never describe money that did not move. The provider call carries its own key. Balances are a query over entries, so any past balance is exact, and the reconciliation job is how you learn the provider or the bank disagrees.',
    skills: ['system-design', 'idempotency'],
  }),
  quiz({
    slug: 'api-ledger',
    title: 'API and data model: a refund',
    prompt: 'A merchant refunds a 1,000-cent payment that posted `ana -1000, shop +970, fees +30`. What does the ledger record?',
    options: [
      'Delete the original three entries, so ana\'s history no longer shows the payment and her balance is back where it started',
      'A new transaction that reverses the legs: ana +1000, shop -970, fees -30, linked to the original',
      'Update ana\'s balance column by +1000 and leave the entries as they were',
      'Edit the original amounts to zero, keeping the transaction row and its id so the history still lists it',
    ],
    answer: 1,
    hints: ['Which option lets support explain the balance before and after the refund?'],
    explanation: 'Entries are immutable, so a correction is a new balanced transaction that reverses the original legs and points at it. History then shows both, every past balance stays explainable, and the sum is still zero. Deleting or editing entries destroys exactly the evidence a dispute needs.',
    skills: ['data-modeling'],
  }),
  take(payments, 'output-ledger-sums'),
  take(payments, 'post-entries', { schema: true, tier: 'core', note: 'Seed: accounts `bank` (may go negative), `ana`, `ben` and `fees`; transaction `t0` moved 10,000 from `bank` to `ana`.' }),
  take(payments, 'balance-as-of', { schema: true, note: 'Seed: accounts `bank` (may go negative), `ana`, `ben` and `fees`; `t0` (at 0) moved 10,000 from `bank` to `ana`; later transactions vary per test.' }),
  retrieve('design-follow-ups/correctness/reconcile-with-external', stepsEx({
    slug: 'followups-ledger',
    title: 'Three follow-ups: correctness, failure, scale',
    prompt: 'Three follow-ups in the course 61 structures. Predict the strong first move for each.',
    steps: [
      { text: '**Follow-up 1, correctness.** "The bank statement shows 3 withdrawals that your ledger does not. What now?"',
        question: 'What is the first move?',
        options: ['Classify each mismatch and repair with entries, never edits', 'Trust our ledger and ignore the bank, since our database is the source of truth', 'Delete the bank rows'], answer: 0 },
      { text: 'Reconciliation buckets every difference: in the bank but not in the ledger (a withdrawal whose webhook was lost), in the ledger but not the bank (still in flight, or failed), and amount mismatches. Lost webhooks are repaired by posting the missing entries with an audit note; anything unexplained after a day goes to finance. **Follow-up 2, failure.** "The card provider times out on a top-up. Did it charge?"',
        question: 'How do you find out?',
        options: ['Retry with the same idempotency key, or query by that key', 'Charge again with a new key; refund later if both succeed', 'Assume it failed and tell the user'], answer: 0 },
      { text: 'The same key makes the retry safe: the provider returns the first result if the charge happened. Until you know, the top-up stays pending in the ledger (a pending entry against a clearing account), never credited twice. **Follow-up 3, scale.** "One merchant now takes 30% of all payments."',
        question: 'What breaks?',
        options: ['Lock contention on that merchant\'s account row', 'The ledger table needs to be sharded by user before anything else, starting with the merchant', 'Nothing, since entries are append-only'], answer: 0 },
      { text: 'Every payment credits the same account, so its row (or its balance check) serializes them. Credit a set of merchant sub-accounts chosen by hash, or post to a clearing account and settle to the merchant in batches; the invariants are unchanged because every batch still sums to zero.' },
    ],
    hints: ['Repair with entries, retry with the same key, and split the hot account.'],
    explanation: 'Correctness answers reconcile against the outside world and repair with new entries; failure answers resolve uncertainty with the idempotency key; scale answers find the hot account rather than the hot table.',
    skills: ['system-design', 'senior-signals'],
  })),
  writtenEx({
    slug: 'written-ledger-mock',
    title: 'Mock: the full wallet answer',
    difficulty: 2,
    prompt: 'Interviewer: **"Design the money movement for a wallet app: users top up from cards, pay merchants, and withdraw to their bank; they see a balance and a history. You have 45 minutes."**\n\nWrite the answer you would give, in 10 to 14 sentences: requirements (including the ones I did not say), numbers, the ledger model, posting a payment, retries, reconciliation, and what you would deep-dive next. Assume 5M users and 20M money movements a day.',
    starter: 'Requirements (stated and hidden):\n\nNumbers:\n\nLedger model:\n\nPosting a payment:\n\nRetries:\n\nReconciliation:\n\nNext deep dive:\n',
    solution:
      'Requirements: top-ups, merchant payments, withdrawals, balances and history, plus the unstated rules: nothing is created or lost (fees included), a retry never pays twice, any past balance is explainable, and the ledger agrees with the card provider and the bank.\n' +
      'Numbers: 20M movements a day at about 2.5 entries each is 50M entries, about 580 a second on average and 1,700 at peak, which one indexed primary handles.\n' +
      'Ledger model: accounts (users, merchants, fees, and external accounts such as bank and card clearing that may go negative), transactions, and immutable entries in integer cents; a balance is the sum of an account\'s entries, so the balance at any past moment is a query.\n' +
      'Posting a payment: one transaction inserts the transaction row and its legs, checks they sum to zero and that no account that may not go negative does, stores the idempotency key with the result, and writes an outbox row for the event.\n' +
      'Retries: the same Idempotency-Key returns the stored result; provider calls carry their own key, and an unknown outcome stays pending against a clearing account until resolved.\n' +
      'Reconciliation: a daily job compares the ledger with the provider settlement report and the bank statement, buckets every mismatch, repairs lost events with new entries, and sends the rest to finance; corrections are reversing transactions, never edits.\n' +
      'Next deep dive: a hot merchant account, split into hashed sub-accounts or settled in batches.',
    rubric: rubric([
      ['mid-hidden-requirements', 'Mid bar: Surfaces the unstated rules: balanced movements with fees, no double payment on retry, explainable past balances, agreement with provider and bank.'],
      ['mid-double-entry', 'Mid bar: Models money as immutable entries in integer cents that sum to zero per transaction.'],
      ['mid-one-transaction', 'Mid bar: Posts all legs of a payment in one transaction with a non-negative check where required.'],
      ['mid-idempotency', 'Mid bar: Stores an idempotency key with the result so a retry returns the first outcome.'],
      ['senior-derived-balances', 'Senior bar: Derives balances from entries and corrects with reversing transactions, so any past balance is exact.'],
      ['senior-reconciliation', 'Senior bar: Reconciles daily with the provider and the bank and says how each kind of mismatch is repaired.'],
      ['senior-hot-account', 'Senior bar: Sizes the write rate and names the hot merchant account as the real scaling risk.'],
    ]),
    hints: ['One invariant (every transaction sums to zero) and three ways the outside world disagrees with you.'],
    explanation: 'A strong ledger answer is built on one invariant, balanced immutable entries, and shows every requirement landing on it: fees are legs, refunds are reversals, history is a query. The senior moves are reconciliation with the outside truth and finding the hot account.' + BAR + LEDGER_REVEAL,
    skills: ['system-design', 'idempotency'],
  }),
  writtenEx({
    slug: 'explain-ledger-zero-sum',
    title: 'Explain it back: entries that sum to zero',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: why does the wallet record money as balanced entries instead of updating a balance column, and how is a mistake corrected?',
    solution: 'Every transaction is a set of immutable entries that sum to zero, so money can only move, never appear or vanish, and a balance is derived by summing entries, exact for any past moment. A mistake is corrected with a new reversing transaction linked to the original, never by editing or deleting entries.',
    rubric: rubric([
      ['zero-sum', 'Records each transaction as entries that sum to zero (nothing created or lost).'],
      ['why', 'Gives the why: balances are derived, so any past balance can be explained.'],
      ['reversal', 'Corrects mistakes with a reversing transaction, never an edit.'],
    ]),
    hints: ['What can a balance column not tell you about last Tuesday?'],
    explanation: 'A balance column holds the current number and forgets how it got there; entries keep the whole story, and the zero-sum rule is the check that nothing leaked. Reversals keep that story intact when something was wrong.',
    skills: ['data-modeling'],
  }),
]), ['retrieve-ledger-retry', 'clarify-ledger']);

export default module_(M, 'Cases 7-9: Orders, Bookings and a Ledger', [orders, bookings, ledger]);
