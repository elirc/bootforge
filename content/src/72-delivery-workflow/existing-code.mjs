import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { spotFix, fixEx, swapOnce, fence } from '../_reading.mjs';
import { t, ref, S, has, PURE } from './_local.mjs';

const M = 'existing-code';

// =====================================================================================
// Legacy modules. Each one is the STARTER of several exercises; solutions are built from
// the same text with swapOnce(), so a starter and its solution can never drift apart.
// =====================================================================================

const ORDERS = `// orders.js (legacy). Amounts are integer cents.
// Callers: checkout page (orderTotalCents), admin CSV export (summarize, orderSubtotal),
// nightly finance report (orderTax), receipt printer (receiptLines).
var TAX_RATES = { standard: 0.2, reduced: 0.05, zero: 0 };

export function lineCents(line) {
  // carts saved by the old app never stored qty; for those it means 1
  var qty = line.qty == null ? 1 : line.qty;
  return line.unitCents * qty;
}

export function orderSubtotal(order) {
  var sum = 0;
  for (var i = 0; i < order.lines.length; i++) sum += lineCents(order.lines[i]);
  return sum;
}

export function orderTax(order) {
  // NOTE: tax is rounded per line, not on the order. Finance reconciles against this.
  var tax = 0;
  for (var i = 0; i < order.lines.length; i++) {
    var line = order.lines[i];
    var rate = TAX_RATES[line.taxClass || 'standard'];
    tax += Math.round(lineCents(line) * rate);
  }
  return tax;
}

export function orderTotalCents(order) {
  return orderSubtotal(order) + orderTax(order);
}

export function formatCents(cents) {
  var sign = cents < 0 ? '-' : '';
  var abs = Math.abs(cents);
  var rest = abs % 100;
  return sign + '$' + Math.floor(abs / 100) + '.' + (rest < 10 ? '0' + rest : '' + rest);
}

export function summarize(order) {
  return {
    id: order.id,
    lineCount: order.lines.length,
    subtotalCents: orderSubtotal(order),
    taxCents: orderTax(order),
    totalCents: orderTotalCents(order),
    status: order.status || 'open',
  };
}

export function receiptLines(order) {
  var out = [];
  for (var i = 0; i < order.lines.length; i++) {
    var line = order.lines[i];
    var qty = line.qty == null ? 1 : line.qty;
    out.push(qty + ' x ' + line.name + '  ' + formatCents(lineCents(line)));
  }
  out.push('Subtotal  ' + formatCents(orderSubtotal(order)));
  out.push('Tax  ' + formatCents(orderTax(order)));
  out.push('Total  ' + formatCents(orderTotalCents(order)));
  return out;
}
`;

let ordersDiscount = swapOnce(ORDERS, `export function orderTotalCents(order) {
  return orderSubtotal(order) + orderTax(order);
}`, `function discountOf(order) {
  var discount = order.discountCents == null ? 0 : order.discountCents;
  if (!Number.isInteger(discount) || discount < 0) throw new RangeError('invalid discount');
  return discount;
}

export function orderTotalCents(order) {
  return Math.max(0, orderSubtotal(order) + orderTax(order) - discountOf(order));
}`, 'orders-discount total');
ordersDiscount = swapOnce(ordersDiscount, `    status: order.status || 'open',
`, `    status: order.status || 'open',
    discountCents: discountOf(order),
`, 'orders-discount summary');
ordersDiscount = swapOnce(ordersDiscount, `  out.push('Total  ' + formatCents(orderTotalCents(order)));`, `  var discount = discountOf(order);
  if (discount > 0) out.push('Discount  ' + formatCents(-discount));
  out.push('Total  ' + formatCents(orderTotalCents(order)));`, 'orders-discount receipt');

const ORDERS_FIXTURE = `${PURE}
  const tea = { name: 'Tea', unitCents: 333, qty: 1, taxClass: 'reduced' };
  const mk = (extra) => freeze({ id: 'o1', lines: [{ ...tea }, { ...tea }, { ...tea }, { name: 'Mug', unitCents: 1250 }], ...extra });`;

const INVOICES = `// invoices.js (legacy billing). Amounts are integer cents. Dates are 'YYYY-MM-DD' strings.
// Callers: invoice screen (transition, listLabel), reminder job (isPastDue),
// mobile API (createInvoice; its output shape is covered by a contract snapshot).
var TRANSITIONS = { draft: ['sent', 'void'], sent: ['paid', 'void'], paid: [], void: [] };

function pad(n) {
  var s = String(n);
  while (s.length < 4) s = '0' + s;
  return s;
}

function money(cents) {
  var rest = cents % 100;
  return '$' + Math.floor(cents / 100) + '.' + (rest < 10 ? '0' + rest : '' + rest);
}

export function createInvoice(input, sequence) {
  var lines = [];
  for (var i = 0; i < input.lines.length; i++) {
    lines.push({ description: input.lines[i].description, cents: input.lines[i].cents });
  }
  return { number: 'INV-' + pad(sequence), customerId: input.customerId, lines: lines, status: 'draft', dueDate: input.dueDate };
}

export function invoiceTotal(invoice) {
  var total = 0;
  for (var i = 0; i < invoice.lines.length; i++) total += invoice.lines[i].cents;
  return total;
}

export function canMoveTo(invoice, to) {
  var allowed = TRANSITIONS[invoice.status] || [];
  return allowed.indexOf(to) !== -1;
}

export function transition(invoice, to) {
  // support tooling greps the logs for this exact message
  if (!canMoveTo(invoice, to)) throw new Error('cannot move from ' + invoice.status + ' to ' + to);
  var next = {};
  for (var key in invoice) next[key] = invoice[key];
  next.status = to;
  return next;
}

export function isPastDue(invoice, today) {
  return invoice.status === 'sent' && invoice.dueDate < today;
}

export function listLabel(invoice) {
  return invoice.number + ' | ' + invoice.status + ' | ' + money(invoiceTotal(invoice));
}
`;

let invoicesPayments = swapOnce(INVOICES, `export function isPastDue(invoice, today) {`, `function paidSoFar(invoice) {
  return invoice.paidCents == null ? 0 : invoice.paidCents;
}

export function balanceDue(invoice) {
  if (invoice.status === 'paid' || invoice.status === 'void') return 0;
  return invoiceTotal(invoice) - paidSoFar(invoice);
}

export function recordPayment(invoice, amountCents) {
  if (invoice.status !== 'sent') throw new Error('cannot pay a ' + invoice.status + ' invoice');
  if (!Number.isInteger(amountCents) || amountCents <= 0 || amountCents > balanceDue(invoice)) throw new RangeError('invalid amount');
  var next = {};
  for (var key in invoice) next[key] = invoice[key];
  next.paidCents = paidSoFar(invoice) + amountCents;
  if (next.paidCents === invoiceTotal(invoice)) next.status = 'paid';
  return next;
}

export function isPastDue(invoice, today) {`, 'invoices-payments fns');
invoicesPayments = swapOnce(invoicesPayments, `  return invoice.number + ' | ' + invoice.status + ' | ' + money(invoiceTotal(invoice));`, `  var label = invoice.number + ' | ' + invoice.status + ' | ' + money(invoiceTotal(invoice));
  if (invoice.status === 'sent' && paidSoFar(invoice) > 0) label += ' | ' + money(balanceDue(invoice)) + ' due';
  return label;`, 'invoices-payments label');

const invoicesVoid = swapOnce(INVOICES, `export function transition(invoice, to) {
  // support tooling greps the logs for this exact message
  if (!canMoveTo(invoice, to)) throw new Error('cannot move from ' + invoice.status + ' to ' + to);
  var next = {};
  for (var key in invoice) next[key] = invoice[key];
  next.status = to;
  return next;
}`, `export function transition(invoice, to, meta) {
  // support tooling greps the logs for this exact message
  if (!canMoveTo(invoice, to)) throw new Error('cannot move from ' + invoice.status + ' to ' + to);
  var reason = meta && typeof meta.reason === 'string' ? meta.reason.trim() : '';
  if (to === 'void' && !reason) throw new Error('void needs a reason');
  var next = {};
  for (var key in invoice) next[key] = invoice[key];
  next.status = to;
  if (to === 'void') next.voidReason = reason;
  return next;
}`, 'invoices-void');

const INVOICES_FIXTURE = `${PURE}
  const mkInvoice = (extra) => freeze({ number: 'INV-0007', customerId: 'c1', lines: [{ description: 'Design', cents: 10000 }, { description: 'Hosting', cents: 2500 }], status: 'sent', dueDate: '2026-03-10', ...extra });`;

const INVOICES_OLD = [
  t('existing: createInvoice keeps its exact shape (mobile contract)', `${has('createInvoice')} ${INVOICES_FIXTURE}
    const input = freeze({ customerId: 'c9', dueDate: '2026-04-01', lines: [{ description: 'Audit', cents: 5005, internalNote: 'x' }] });
    assert.deepStrictEqual(pure('createInvoice', () => mod.createInvoice(input, 42)), { number: 'INV-0042', customerId: 'c9', lines: [{ description: 'Audit', cents: 5005 }], status: 'draft', dueDate: '2026-04-01' });`),
  t('existing: two-argument transitions and their error message', `${has('transition')} ${INVOICES_FIXTURE}
    const sent = mkInvoice();
    assert.deepStrictEqual(pure('transition', () => mod.transition(sent, 'paid')), { ...sent, status: 'paid' });
    assert.deepStrictEqual(mod.transition(mkInvoice({ status: 'draft' }), 'sent'), { ...sent });
    assert.throws(() => mod.transition(mkInvoice({ status: 'paid' }), 'sent'), { message: 'cannot move from paid to sent' });
    assert.equal(mod.canMoveTo(mkInvoice({ status: 'void' }), 'draft'), false);`),
  t('existing: isPastDue, invoiceTotal and plain labels', `${has('listLabel')} ${INVOICES_FIXTURE}
    assert.equal(mod.invoiceTotal(mkInvoice()), 12500);
    assert.equal(mod.isPastDue(mkInvoice(), '2026-03-11'), true);
    assert.equal(mod.isPastDue(mkInvoice(), '2026-03-10'), false);
    assert.equal(mod.isPastDue(mkInvoice({ status: 'paid' }), '2026-12-31'), false);
    assert.equal(mod.listLabel(mkInvoice()), 'INV-0007 | sent | $125.00');
    assert.equal(mod.listLabel(mkInvoice({ status: 'draft', lines: [{ description: 'x', cents: 905 }] })), 'INV-0007 | draft | $9.05');`),
];

const BOOKINGS = `// bookings.js (legacy). Times are minutes since midnight.
// A booking is { id, room, start, end, status } with status 'confirmed' or 'cancelled'.
// Callers: booking form (addBooking), calendar (daySchedule, describe), admin tools (cancelBooking),
// double-booking audit (findConflicts: it passes a STORED booking and expects that booking's own
// id in the result, which it then removes itself).

export function overlaps(a, b) {
  // back-to-back bookings (one ends at 600, the next starts at 600) do NOT overlap
  return a.start < b.end && b.start < a.end;
}

export function findConflicts(bookings, candidate) {
  var out = [];
  for (var i = 0; i < bookings.length; i++) {
    var b = bookings[i];
    if (b.status === 'cancelled') continue;
    if (b.room !== candidate.room) continue;
    if (overlaps(b, candidate)) out.push(b.id);
  }
  return out;
}

export function addBooking(bookings, candidate) {
  if (!(candidate.start < candidate.end)) return { ok: false, error: 'invalid-range' };
  var conflicts = findConflicts(bookings, candidate);
  if (conflicts.length > 0) return { ok: false, error: 'conflict', conflicts: conflicts };
  var copy = bookings.slice();
  copy.push({ id: candidate.id, room: candidate.room, start: candidate.start, end: candidate.end, status: 'confirmed' });
  return { ok: true, bookings: copy };
}

export function cancelBooking(bookings, id) {
  var out = [];
  for (var i = 0; i < bookings.length; i++) {
    var b = bookings[i];
    if (b.id === id && b.status !== 'cancelled') {
      out.push({ id: b.id, room: b.room, start: b.start, end: b.end, status: 'cancelled' });
    } else {
      out.push(b);
    }
  }
  return out;
}

export function daySchedule(bookings, room) {
  var out = [];
  for (var i = 0; i < bookings.length; i++) {
    if (bookings[i].room === room && bookings[i].status !== 'cancelled') out.push(bookings[i]);
  }
  out.sort(function (a, b) { return a.start - b.start; });
  return out;
}

function two(n) {
  return n < 10 ? '0' + n : '' + n;
}

export function describe(booking) {
  var from = two(Math.floor(booking.start / 60)) + ':' + two(booking.start % 60);
  var to = two(Math.floor(booking.end / 60)) + ':' + two(booking.end % 60);
  return booking.room + ' ' + from + '-' + to + (booking.status === 'cancelled' ? ' (cancelled)' : '');
}
`;

let bookingsBuffer = swapOnce(BOOKINGS, `export function findConflicts(bookings, candidate) {
  var out = [];`, `export function findConflicts(bookings, candidate, bufferMinutes) {
  var buffer = bufferMinutes || 0;
  var out = [];`, 'bookings-buffer signature');
bookingsBuffer = swapOnce(bookingsBuffer, `    if (overlaps(b, candidate)) out.push(b.id);`, `    if (b.start < candidate.end + buffer && candidate.start < b.end + buffer) out.push(b.id);`, 'bookings-buffer compare');
bookingsBuffer = swapOnce(bookingsBuffer, `export function addBooking(bookings, candidate) {
  if (!(candidate.start < candidate.end)) return { ok: false, error: 'invalid-range' };
  var conflicts = findConflicts(bookings, candidate);`, `export function addBooking(bookings, candidate, options) {
  if (!(candidate.start < candidate.end)) return { ok: false, error: 'invalid-range' };
  var buffer = options && options.bufferMinutes != null ? options.bufferMinutes : 0;
  if (!Number.isInteger(buffer) || buffer < 0) return { ok: false, error: 'invalid-buffer' };
  var conflicts = findConflicts(bookings, candidate, buffer);`, 'bookings-buffer add');

const RESCHEDULE_FN = `export function rescheduleBooking(bookings, id, start, end) {
  var current = null;
  for (var i = 0; i < bookings.length; i++) {
    if (bookings[i].id === id) current = bookings[i];
  }
  if (!current) return { ok: false, error: 'not-found' };
  if (current.status === 'cancelled') return { ok: false, error: 'cancelled' };
  if (!(start < end)) return { ok: false, error: 'invalid-range' };
  var moved = { id: current.id, room: current.room, start: start, end: end, status: current.status };
  var conflicts = findConflicts(bookings, moved).filter(function (other) { return other !== id; });
  if (conflicts.length > 0) return { ok: false, error: 'conflict', conflicts: conflicts };
  return { ok: true, bookings: bookings.map(function (b) { return b.id === id ? moved : b; }) };
}`;

const bookingsReschedule = swapOnce(BOOKINGS, `export function cancelBooking(bookings, id) {`, `${RESCHEDULE_FN}

export function cancelBooking(bookings, id) {`, 'bookings-reschedule');

const BOOKINGS_FIXTURE = `${PURE}
  const mkBookings = () => freeze([
    { id: 'b1', room: 'A', start: 540, end: 600, status: 'confirmed' },
    { id: 'b2', room: 'A', start: 660, end: 720, status: 'confirmed' },
    { id: 'b3', room: 'A', start: 600, end: 660, status: 'cancelled' },
    { id: 'b4', room: 'B', start: 540, end: 720, status: 'confirmed' },
  ]);`;

const BOOKINGS_OLD = [
  t('existing: two-argument addBooking allows back-to-back and stores the same shape', `${has('addBooking')} ${BOOKINGS_FIXTURE}
    const bookings = mkBookings();
    const result = pure('addBooking', () => mod.addBooking(bookings, freeze({ id: 'n1', room: 'A', start: 600, end: 660, note: 'ignored' })));
    assert.deepStrictEqual(result, { ok: true, bookings: [...bookings, { id: 'n1', room: 'A', start: 600, end: 660, status: 'confirmed' }] });
    assert.equal(bookings.length, 4);
    assert.deepStrictEqual(mod.addBooking(bookings, { id: 'n2', room: 'A', start: 590, end: 670 }), { ok: false, error: 'conflict', conflicts: ['b1', 'b2'] });
    assert.deepStrictEqual(mod.addBooking(bookings, { id: 'n3', room: 'A', start: 700, end: 700 }), { ok: false, error: 'invalid-range' });`),
  t('existing: overlaps and the audit use of findConflicts', `${has('findConflicts')} ${BOOKINGS_FIXTURE}
    const bookings = mkBookings();
    assert.equal(mod.overlaps({ start: 540, end: 600 }, { start: 600, end: 660 }), false);
    assert.equal(mod.overlaps({ start: 540, end: 601 }, { start: 600, end: 660 }), true);
    assert.deepStrictEqual(pure('findConflicts', () => mod.findConflicts(bookings, bookings[0])), ['b1'], 'the audit expects a stored booking to appear in its own conflicts');
    assert.deepStrictEqual(mod.findConflicts(bookings, { id: 'x', room: 'B', start: 0, end: 541 }), ['b4']);`),
  t('existing: cancelBooking, daySchedule and describe', `${has('cancelBooking')} ${BOOKINGS_FIXTURE}
    const bookings = mkBookings();
    const cancelled = pure('cancelBooking', () => mod.cancelBooking(bookings, 'b2'));
    assert.deepStrictEqual(cancelled[1], { id: 'b2', room: 'A', start: 660, end: 720, status: 'cancelled' });
    assert.equal(cancelled[0], bookings[0]);
    assert.deepStrictEqual(pure('daySchedule', () => mod.daySchedule(freeze([bookings[1], bookings[2], bookings[0]]), 'A')).map((b) => b.id), ['b1', 'b2']);
    assert.equal(mod.describe(bookings[0]), 'A 09:00-10:00');
    assert.equal(mod.describe(bookings[2]), 'A 10:00-11:00 (cancelled)');`),
];

const STOCK = `// stock.js (legacy warehouse). An item is { sku, onHand, reserved }.
// Callers: checkout (reserve), order cancellation (release), purchasing dashboard (lowStock).

export function available(item) {
  return item.onHand - item.reserved;
}

function indexOfSku(stock, sku) {
  for (var i = 0; i < stock.length; i++) {
    if (stock[i].sku === sku) return i;
  }
  return -1;
}

export function reserve(stock, sku, qty) {
  var at = indexOfSku(stock, sku);
  if (at === -1) return { ok: false, error: 'unknown-sku' };
  if (!(qty > 0)) return { ok: false, error: 'invalid-qty' };
  var item = stock[at];
  if (qty > available(item)) return { ok: false, error: 'insufficient', available: available(item) };
  var copy = stock.slice();
  copy[at] = { sku: item.sku, onHand: item.onHand, reserved: item.reserved + qty };
  return { ok: true, stock: copy };
}

export function release(stock, sku, qty) {
  var at = indexOfSku(stock, sku);
  if (at === -1) return { ok: false, error: 'unknown-sku' };
  var item = stock[at];
  // a cancellation can arrive twice, so releasing more than is reserved stops at zero
  var reserved = item.reserved - qty;
  if (reserved < 0) reserved = 0;
  var copy = stock.slice();
  copy[at] = { sku: item.sku, onHand: item.onHand, reserved: reserved };
  return { ok: true, stock: copy };
}

export function lowStock(stock, threshold) {
  var limit = threshold == null ? 5 : threshold;
  var out = [];
  for (var i = 0; i < stock.length; i++) {
    if (available(stock[i]) <= limit) out.push(stock[i].sku);
  }
  out.sort();
  return out;
}
`;

// A teammate's "minimum order quantity" change: happy path works, existing callers break.
let stockMinBuggy = swapOnce(STOCK, `export function reserve(stock, sku, qty) {
  var at = indexOfSku(stock, sku);
  if (at === -1) return { ok: false, error: 'unknown-sku' };
  if (!(qty > 0)) return { ok: false, error: 'invalid-qty' };
  var item = stock[at];
  if (qty > available(item)) return { ok: false, error: 'insufficient', available: available(item) };
  var copy = stock.slice();
  copy[at] = { sku: item.sku, onHand: item.onHand, reserved: item.reserved + qty };
  return { ok: true, stock: copy };
}`, `export function reserve(stock, sku, qty, options) {
  var at = indexOfSku(stock, sku);
  if (at === -1) return { ok: false, error: 'unknown-sku' };
  if (!(qty > 0)) return { ok: false, error: 'invalid-qty' };
  if (qty < options.minQty) return { ok: false, error: 'below-minimum', minQty: options.minQty };
  var item = stock[at];
  if (qty > available(item)) return { ok: false, error: 'insufficient', available: available(item) };
  item.reserved += qty;
  return { ok: true, stock: stock };
}`, 'stock-min buggy');

let stockMinFixed = swapOnce(stockMinBuggy, `  if (qty < options.minQty) return { ok: false, error: 'below-minimum', minQty: options.minQty };`, `  var minQty = options && options.minQty != null ? options.minQty : 0;
  if (qty < minQty) return { ok: false, error: 'below-minimum', minQty: minQty };`, 'stock-min fix options');
stockMinFixed = swapOnce(stockMinFixed, `  item.reserved += qty;
  return { ok: true, stock: stock };`, `  var copy = stock.slice();
  copy[at] = { sku: item.sku, onHand: item.onHand, reserved: item.reserved + qty };
  return { ok: true, stock: copy };`, 'stock-min fix mutation');

let stockBackorder = swapOnce(STOCK, `export function reserve(stock, sku, qty) {
  var at = indexOfSku(stock, sku);
  if (at === -1) return { ok: false, error: 'unknown-sku' };
  if (!(qty > 0)) return { ok: false, error: 'invalid-qty' };
  var item = stock[at];
  if (qty > available(item)) return { ok: false, error: 'insufficient', available: available(item) };
  var copy = stock.slice();
  copy[at] = { sku: item.sku, onHand: item.onHand, reserved: item.reserved + qty };
  return { ok: true, stock: copy };
}`, `function backorderedOf(item) {
  return item.backordered == null ? 0 : item.backordered;
}

function withCounts(item, onHand, reserved, backordered) {
  var next = { sku: item.sku, onHand: onHand, reserved: reserved };
  if (item.backordered != null || backordered > 0) next.backordered = backordered;
  return next;
}

export function reserve(stock, sku, qty, options) {
  var at = indexOfSku(stock, sku);
  if (at === -1) return { ok: false, error: 'unknown-sku' };
  if (!(qty > 0)) return { ok: false, error: 'invalid-qty' };
  var item = stock[at];
  var free = available(item);
  var copy = stock.slice();
  if (qty > free) {
    if (!(options && options.allowBackorder === true)) return { ok: false, error: 'insufficient', available: free };
    copy[at] = withCounts(item, item.onHand, item.reserved + free, backorderedOf(item) + (qty - free));
    return { ok: true, stock: copy, backordered: qty - free };
  }
  copy[at] = withCounts(item, item.onHand, item.reserved + qty, backorderedOf(item));
  return { ok: true, stock: copy };
}

export function fulfilBackorders(stock, sku, received) {
  var at = indexOfSku(stock, sku);
  if (at === -1) return { ok: false, error: 'unknown-sku' };
  if (!Number.isInteger(received) || received <= 0) return { ok: false, error: 'invalid-qty' };
  var item = stock[at];
  var onHand = item.onHand + received;
  var moved = Math.min(backorderedOf(item), onHand - item.reserved);
  var copy = stock.slice();
  copy[at] = withCounts(item, onHand, item.reserved + moved, backorderedOf(item) - moved);
  return { ok: true, stock: copy, fulfilled: moved };
}`, 'stock-backorder reserve');
stockBackorder = swapOnce(stockBackorder, `  copy[at] = { sku: item.sku, onHand: item.onHand, reserved: reserved };`, `  copy[at] = withCounts(item, item.onHand, reserved, backorderedOf(item));`, 'stock-backorder release');

const STOCK_FIXTURE = `${PURE}
  const mkStock = () => freeze([{ sku: 'mug', onHand: 10, reserved: 4 }, { sku: 'tea', onHand: 3, reserved: 0 }, { sku: 'pot', onHand: 40, reserved: 2 }]);`;

const STOCK_OLD = [
  t('existing: three-argument reserve returns a new stock and leaves the old one alone', `${has('reserve')} ${STOCK_FIXTURE}
    const stock = mkStock();
    const result = pure('reserve', () => mod.reserve(stock, 'mug', 6));
    assert.deepStrictEqual(result, { ok: true, stock: [{ sku: 'mug', onHand: 10, reserved: 10 }, stock[1], stock[2]] });
    assert.notEqual(result.stock, stock, 'reserve must return a new array');
    assert.equal(result.stock[1], stock[1]);
    assert.deepStrictEqual(stock[0], { sku: 'mug', onHand: 10, reserved: 4 });`),
  t('existing: reserve errors are unchanged', `${has('reserve')} ${STOCK_FIXTURE}
    const stock = mkStock();
    assert.deepStrictEqual(pure('reserve', () => mod.reserve(stock, 'mug', 7)), { ok: false, error: 'insufficient', available: 6 });
    assert.deepStrictEqual(mod.reserve(stock, 'cup', 1), { ok: false, error: 'unknown-sku' });
    assert.deepStrictEqual(mod.reserve(stock, 'mug', 0), { ok: false, error: 'invalid-qty' });`),
  t('existing: release stops at zero; lowStock and available are unchanged', `${has('release')} ${STOCK_FIXTURE}
    const stock = mkStock();
    assert.deepStrictEqual(pure('release', () => mod.release(stock, 'mug', 9)), { ok: true, stock: [{ sku: 'mug', onHand: 10, reserved: 0 }, stock[1], stock[2]] });
    assert.deepStrictEqual(mod.release(stock, 'cup', 1), { ok: false, error: 'unknown-sku' });
    assert.deepStrictEqual(pure('lowStock', () => mod.lowStock(stock)), ['tea']);
    assert.deepStrictEqual(mod.lowStock(stock, 6), ['mug', 'tea']);
    assert.equal(mod.available(stock[2]), 38);`),
];

// ---------- Lesson 5: orient before you edit ----------

const orientFirst = lesson('orient-first', 'Orient Before You Edit', `
## The code was working before you arrived

Your ticket adds something. Everything the module already does is an unwritten second ticket: **keep it working**. In an unfamiliar module you cannot keep a promise you have not read, so the first hour goes to orientation, not editing.

**Reading Unfamiliar Code** teaches the mechanics this lesson relies on: finding the seam and copying the existing pattern ("Adding a Feature to an Existing Module") and pinning behaviour with characterization tests ("Refactoring Without Changing Behavior"). Here they are put in delivery order, with one question added at each step: *who else depends on this?*

1. **Find the callers.** Search for every use of the functions you expect to touch. Each caller is a contract: the arguments it passes, the shape it reads from the result, the error text it matches.
2. **List the existing behaviour**, including the odd parts: defaults for missing fields, rounding, ordering, exact messages, whether inputs are modified.
3. **Pin it.** If tests exist, read them. Where they are thin and your edit is risky, add characterization tests *before* changing anything. They record what the code does today, not what it should do.
4. **Find the seam** and make the smallest change there that follows the module's existing pattern.
5. **Map each acceptance criterion to a test**, then add one group more: "existing callers are unaffected".

### Worked example

Ticket: *"Orders can carry a discount."* The module (shown in the exercises below) has this function:

~~~js
export function orderTax(order) {
  // NOTE: tax is rounded per line, not on the order. Finance reconciles against this.
  var tax = 0;
  for (var i = 0; i < order.lines.length; i++) {
    var line = order.lines[i];
    var rate = TAX_RATES[line.taxClass || 'standard'];
    tax += Math.round(lineCents(line) * rate);
  }
  return tax;
}
~~~

Line 2 is a contract hidden in a comment: rounding happens per line. Line 6 hides another one: a line without \`taxClass\` is taxed at the standard rate. A search shows \`orderTax\` is called by the nightly finance report as well as by \`orderTotalCents\`. So the tempting implementation, "subtract the discount from the subtotal, then compute tax on the result", would change what the finance report sees for every discounted order. The safe seam is \`orderTotalCents\`, which can subtract the discount *after* tax, leaving \`orderSubtotal\` and \`orderTax\` returning exactly what they return today.

Before touching it, pin the quirks: three reduced-rate lines of 333 cents produce 17 + 17 + 17 = 51 cents of tax, not round(49.95) = 50.

### When pinning finds a bug

Sometimes the characterization test records behaviour that is plainly wrong. Pin it anyway, and raise it separately. Other code, or other people, may depend on the wrong answer, and fixing it inside your feature PR hides a behaviour change in an unrelated diff.

### Common mistakes

- Editing the first function that looks relevant, without searching for who calls it.
- "Tidying" a quirk (per-line rounding, a default) that a caller silently depends on.
- Adding a required parameter to an existing function. Every old call site now passes \`undefined\`.
- Writing only tests for the new behaviour, so nothing would notice if the old behaviour moved.
`, [
  quiz({
    slug: 'quiz-first-step',
    prompt: 'Your ticket needs a change to `formatAddress` in a module you have never opened. What do you do first?',
    options: [
      'Rewrite the function in a modern style so it is easier to work on',
      'Search for every caller and note what each one passes and reads',
      'Add the new parameter and see which tests fail in the pipeline',
      'Ask the original author to make the change for you instead',
    ],
    answer: 1,
    hints: ['What do you need to know before you can promise not to break anything?'],
    explanation: 'The callers are the contracts you have to keep, so finding them comes first. Rewriting changes behaviour before you know what the behaviour is, relying on the pipeline assumes the existing tests cover every caller, and handing the work back skips the skill the ticket is asking for.',
    skills: ['code-reading'],
  }),
  flashcard({
    slug: 'card-existing-behaviour',
    front: 'When you add a feature to a legacy function, what counts as "existing behaviour" that must not change?',
    back: 'Everything a caller can observe: return shape, defaults for missing fields, rounding and ordering, exact error messages, and whether the inputs are left unmodified.',
    explanation: 'The list is longer than "the return value for normal input". Quirks are part of the contract once someone relies on them.',
    skills: ['code-reading'],
  }),
  outputEx({
    slug: 'output-per-line-rounding',
    prompt: 'This is the tax rule from the legacy orders module, reduced to its core. Predict exactly what the three lines print.',
    code: code`
      const RATES = { standard: 0.2, reduced: 0.05 };

      function orderTax(order) {
        let tax = 0;
        for (const line of order.lines) {
          tax += Math.round(line.cents * RATES[line.taxClass || 'standard']);
        }
        return tax;
      }

      const tea = { cents: 333, taxClass: 'reduced' };
      console.log(orderTax({ lines: [tea, tea, tea] }));
      console.log(Math.round(999 * RATES.reduced));
      console.log(orderTax({ lines: [{ cents: 1000 }] }));
    `,
    hints: ['Round each line first: what is 5% of 333, rounded?', 'A line with no `taxClass` falls back to a default.'],
    explanation: 'Each tea line owes 16.65 cents, which rounds to 17, so three lines give 51. Rounding once on the 999-cent total gives 50 instead. That one-cent difference is exactly what a characterization test should pin before anyone "simplifies" the loop. The last line has no `taxClass`, so it is taxed at the standard 20%: 200.',
    skills: ['code-reading'],
  }),
  stepsEx({
    slug: 'worked-orient-orders',
    title: 'Worked example: orienting in the orders module',
    prompt: 'Ticket: "Orders can carry an optional `discountCents`." You have never opened `orders.js`. Walk through the orientation before any edit.',
    steps: [
      {
        text: 'The module exports `lineCents`, `orderSubtotal`, `orderTax`, `orderTotalCents`, `summarize` and `receiptLines`. Its header comment lists callers: the checkout page uses `orderTotalCents`, the admin CSV export uses `summarize` and `orderSubtotal`, the nightly finance report uses `orderTax`.',
        question: 'A teammate suggests: "Just subtract the discount inside `orderSubtotal`; everything else is built on it." What breaks?',
        options: [
          'Nothing; it is the simplest correct change',
          'The CSV export starts showing a smaller subtotal',
          'The checkout page stops showing a total',
          'The receipt printer crashes on every order saved by the old app',
        ],
        answer: 1,
      },
      {
        text: '`orderSubtotal` is called directly by the CSV export, which would now show a discounted subtotal next to a tax figure that `orderTax` still computes from the full line amounts. The finance report itself would not move, but the export would stop adding up. Changing a function at the bottom of the call graph changes every caller above it. The safer seam is higher up: `orderTotalCents`.\n\nBefore editing, look at what `orderTax` does with a line that has no `taxClass`:\n\n~~~js\nvar rate = TAX_RATES[line.taxClass || \'standard\'];\n~~~',
        question: 'What should you do about that default before making your change?',
        options: [
          'Remove it, since new orders always have a tax class',
          'Pin it with a test, because old orders rely on it',
          'Replace it with an error for missing tax classes',
          'Ignore it; it is unrelated to discounts',
        ],
        answer: 1,
      },
      {
        text: 'It is existing behaviour that old data depends on, so it gets a characterization test: an order with one 1250-cent line and no `taxClass` owes 250 cents of tax. Add a second one for the per-line rounding (three 333-cent reduced-rate lines owe 51, not 50). Both pass on the untouched module. Now the ticket has an unstated question: is tax calculated before or after the discount?',
        question: 'How should that question be handled?',
        options: [
          'Pick whichever is easier to implement, and mention it in the PR description',
          'Ask product now, proposing "tax is unaffected by the discount"',
          'Leave it for the reviewer to notice in the PR',
          'Implement both behind a flag to be safe',
        ],
        answer: 1,
      },
      {
        text: 'It changes the numbers customers and finance see, and it is costly to reverse once orders exist: a blocking question, asked with a default. Product confirms the default. The plan is now small and safe:\n\n1. `orderSubtotal` and `orderTax` are not touched.\n2. `orderTotalCents` subtracts the discount after tax and never goes below zero.\n3. `summarize` gains a `discountCents` key; existing keys keep their values.\n4. Tests: one per new criterion, plus the two characterization tests, plus "an order without a discount produces exactly today\'s output".',
      },
    ],
    hints: ['For each proposed edit, ask which callers sit above the function being changed.'],
    explanation: 'Orientation found three things the ticket did not mention: a caller that reads the subtotal directly, a default that old orders rely on, and a product question about tax. Each one would otherwise have surfaced as a production bug or a review comment.',
    skills: ['code-reading'],
  }),
  await spotFix({
    slug: 'spot-required-option',
    title: 'Old carts crash at checkout',
    prompt: 'A wholesale feature added an `options` argument to `lineCents`. The new wholesale path works. But since the release, the checkout page throws `TypeError` for carts saved by the old app, which have no `qty` on their lines. Carts with a `qty` are fine. Click the line that causes it.',
    code: `function lineCents(line, options) {
  var qty = line.qty || options.defaultQty;
  return line.unitCents * qty;
}

function orderSubtotal(order) {
  var sum = 0;
  for (var i = 0; i < order.lines.length; i++) sum += lineCents(order.lines[i]);
  return sum;
}

function wholesaleSubtotal(order) {
  var sum = 0;
  for (var i = 0; i < order.lines.length; i++) sum += lineCents(order.lines[i], { defaultQty: 12 });
  return sum;
}`,
    fixed: `function lineCents(line, options) {
  var qty = line.qty || (options && options.defaultQty) || 1;
  return line.unitCents * qty;
}

function orderSubtotal(order) {
  var sum = 0;
  for (var i = 0; i < order.lines.length; i++) sum += lineCents(order.lines[i]);
  return sum;
}

function wholesaleSubtotal(order) {
  var sum = 0;
  for (var i = 0; i < order.lines.length; i++) sum += lineCents(order.lines[i], { defaultQty: 12 });
  return sum;
}`,
    check: {
      driver: `const run = (label, fn) => { try { console.log(label, fn()); } catch (e) { console.log(label, e.constructor.name); } };
run('new cart', () => orderSubtotal({ lines: [{ unitCents: 500, qty: 2 }] }));
run('old cart', () => orderSubtotal({ lines: [{ unitCents: 500 }] }));
run('wholesale', () => wholesaleSubtotal({ lines: [{ unitCents: 500 }] }));`,
      buggy: 'new cart 1000\nold cart TypeError\nwholesale 6000',
      fixed: 'new cart 1000\nold cart 500\nwholesale 6000',
    },
    hints: ['`orderSubtotal` still calls `lineCents` with one argument. What is `options` there?', 'Why do carts that have a `qty` not crash?'],
    explanation: 'The existing caller passes one argument, so `options` is `undefined`. For lines that have a `qty` the `||` never evaluates its right side, which is why the happy path and every new test passed. Old carts reach `options.defaultQty` and throw. The bug is caused in `lineCents`, not in `orderSubtotal`, which did nothing new: a new parameter on an existing function must be optional, and the old default (1) must survive.',
    skills: ['debugging', 'code-reading'],
  }),
  matchEx({
    slug: 'match-orientation-steps',
    prompt: 'Match each orientation step to the question it answers.',
    pairs: [
      ['Search for callers', 'Who would notice if this changed?'],
      ['Read the existing tests', 'What is already promised in writing?'],
      ['Write characterization tests', 'What does it do today, quirks included?'],
      ['Find the seam', 'Where does a change like this belong?'],
      ['Map criteria to tests', 'How will I show the ticket is done?'],
    ],
    hints: ['Two of the steps are about the past (what exists), two about the change, one about proof.'],
    explanation: 'Callers reveal who depends on the code, tests reveal what was promised, characterization tests capture what is true but unwritten, the seam locates the change, and the criteria-to-test map is the evidence you will later put in the PR.',
    skills: ['code-reading'],
  }),
  parsonsEx({
    slug: 'parsons-characterization-test',
    title: 'Arrange a characterization test',
    prompt: 'Arrange the lines into a test that pins the legacy tax behaviour and also proves the order is not modified. The snapshot must be taken before the call, and the tax assertion comes before the mutation check.',
    lines: [
      "test('orderTax rounds per line and leaves the order alone', () => {",
      "  const order = { lines: [{ unitCents: 333, taxClass: 'reduced' }, { unitCents: 333, taxClass: 'reduced' }] };",
      '  const before = structuredClone(order);',
      '  const tax = orderTax(order);',
      '  assert.equal(tax, 34);',
      '  assert.deepStrictEqual(order, before);',
      '});',
    ],
    distractors: ['  const before = order;'],
    hints: ['A snapshot that is the same object as the original can never differ from it.'],
    explanation: 'Arrange, snapshot, act, assert the value, assert the input is unchanged. Two reduced-rate lines of 333 cents owe 17 cents each, so 34. The distractor `const before = order` copies only the reference: if `orderTax` modified the order, `before` would change with it and the final assertion would still pass.',
    skills: ['testing'],
  }),
  codeEx({
    slug: 'pin-order-tax',
    title: 'Pin the tax quirks before the change',
    format: 'test-writing',
    prompt: `Before adding discounts, pin what the legacy tax function does today.

${fence(`var TAX_RATES = { standard: 0.2, reduced: 0.05, zero: 0 };

function orderTax(order) {
  // NOTE: tax is rounded per line, not on the order. Finance reconciles against this.
  var tax = 0;
  for (var i = 0; i < order.lines.length; i++) {
    var line = order.lines[i];
    var qty = line.qty == null ? 1 : line.qty;
    var rate = TAX_RATES[line.taxClass || 'standard'];
    tax += Math.round(line.unitCents * qty * rate);
  }
  return tax;
}`)}

Export \`pinOrderTax(orderTax)\`. It receives an implementation, must **return normally** when that implementation behaves like the legacy code on the orders you choose, and must **throw** (use \`node:assert\`) when it does not. The grader runs it against the legacy function, a faithful rewrite, and four "simplified" versions that each change one behaviour: rounding once on the order total, rounding down, treating a missing \`qty\` as 0, and treating a missing \`taxClass\` as zero-rated.`,
    starter: `import assert from 'node:assert/strict';

export function pinOrderTax(orderTax) {
  // choose orders that expose each quirk, and assert what the legacy code returns for them
}
`,
    solution: `import assert from 'node:assert/strict';

export function pinOrderTax(orderTax) {
  const tea = { name: 'Tea', unitCents: 333, qty: 1, taxClass: 'reduced' };
  // per line: 16.65 rounds to 17, three times. Rounding once on 999 would give 50; rounding down gives 48.
  assert.equal(orderTax({ lines: [tea, tea, tea] }), 51);
  // no qty means 1, no taxClass means the standard rate
  assert.equal(orderTax({ lines: [{ name: 'Mug', unitCents: 1250 }] }), 250);
  assert.equal(orderTax({ lines: [] }), 0);
}
`,
    tests: (() => {
      const pre = `assert.equal(typeof mod.pinOrderTax, 'function', 'export a function named pinOrderTax');
        const RATES = { standard: 0.2, reduced: 0.05, zero: 0 };
        const qtyOf = (line) => (line.qty == null ? 1 : line.qty);`;
      // .bind() hides the source text, so a "test" that inspects String(candidate) learns nothing.
      const detect = (candidate) => `${pre} const candidate = (${candidate}).bind(null);
        assert.throws(() => mod.pinOrderTax(candidate), { name: 'AssertionError' }, 'your assertions must detect this changed behaviour');`;
      return [
        t('accepts the legacy implementation', `${pre}
          const legacy = (order) => { let tax = 0; for (const line of order.lines) tax += Math.round(line.unitCents * qtyOf(line) * RATES[line.taxClass || 'standard']); return tax; };
          mod.pinOrderTax(legacy);`),
        t('accepts a faithful rewrite', `${pre}
          const rewrite = (order) => order.lines.reduce((sum, line) => sum + Math.round(line.unitCents * qtyOf(line) * RATES[line.taxClass || 'standard']), 0);
          mod.pinOrderTax(rewrite);`),
        t('accepts a correct implementation whatever its source text looks like', `${pre}
          const floorPlanTax = (order) => { const zero = 'zero'; let total = 0; for (const line of order.lines) total += Math.round(line.unitCents * qtyOf(line) * RATES[line.taxClass || 'standard']); return Math.floor(total) || 0; };
          mod.pinOrderTax(floorPlanTax);`),
        t('detects rounding once on the order total', detect("(order) => Math.round(order.lines.reduce((sum, line) => sum + line.unitCents * qtyOf(line) * RATES[line.taxClass || 'standard'], 0))")),
        t('detects rounding down per line', detect("(order) => order.lines.reduce((sum, line) => sum + Math.floor(line.unitCents * qtyOf(line) * RATES[line.taxClass || 'standard']), 0)")),
        t('detects a missing qty treated as 0', detect("(order) => order.lines.reduce((sum, line) => sum + Math.round(line.unitCents * (line.qty || 0) * RATES[line.taxClass || 'standard']), 0)")),
        t('detects a missing taxClass treated as zero-rated', detect("(order) => order.lines.reduce((sum, line) => sum + Math.round(line.unitCents * qtyOf(line) * RATES[line.taxClass || 'zero']), 0)")),
      ];
    })(),
    hints: ['You need an order where rounding each line gives a different answer from rounding the total: several lines whose tax ends in more than half a cent.', 'A line with no `qty` and no `taxClass` exposes both defaults at once.', 'Three reduced-rate lines of 333 cents owe 51 in the legacy code. Work out what each simplified version would return for the same order.'],
    explanation: 'A characterization test is only as good as the inputs it picks. Ordinary orders (round prices, standard rate, explicit quantities) give the same answer in all six implementations, so they pin nothing. The inputs that matter sit on the quirks: fractions that round differently per line, and fields that are missing. This applies the technique from "Refactoring Without Changing Behavior" in the Reading Unfamiliar Code course to a module you are about to extend.',
    skills: ['testing', 'code-reading'],
  }),
  codeEx({
    slug: 'record-behaviour',
    title: 'Record what a function does today',
    prompt: 'Export `recordBehaviour(fn, inputs)`, a small "golden master" recorder. `inputs` is an array of argument lists. For each one, call `fn` with a **deep copy** of the arguments (`structuredClone`) and return an array of records in the same order:\n\n- `{ input, output }` when the call returns, or\n- `{ input, error }` holding the thrown error\'s `message` when it throws.\n\n`input` is a deep copy of the argument list taken **before** the call, so a function that modifies its arguments cannot change what was recorded. `inputs` itself must not be modified.',
    starter: S('recordBehaviour(fn, inputs)'),
    solution: `export function recordBehaviour(fn, inputs) {
  return inputs.map((args) => {
    const input = structuredClone(args);
    try {
      return { input, output: fn(...structuredClone(args)) };
    } catch (error) {
      return { input, error: error.message };
    }
  });
}`,
    tests: [
      t('records outputs in order', `${has('recordBehaviour')}
        assert.deepStrictEqual(mod.recordBehaviour((a, b) => a + b, [[1, 2], [5, 5]]), [{ input: [1, 2], output: 3 }, { input: [5, 5], output: 10 }]);
        assert.deepStrictEqual(mod.recordBehaviour(() => 1, []), []);`),
      t('records a thrown error by its message and keeps going', `${has('recordBehaviour')}
        const size = (s) => { if (s === '') throw new Error('empty'); return s.length; };
        assert.deepStrictEqual(mod.recordBehaviour(size, [['ab'], [''], ['abc']]), [{ input: ['ab'], output: 2 }, { input: [''], error: 'empty' }, { input: ['abc'], output: 3 }]);`),
      t('a function that modifies its argument cannot change the recorded input or the data it was given',`${has('recordBehaviour')}
        const inputs = [[[3, 1, 2]]];
        const rows = mod.recordBehaviour((list) => list.sort(), inputs);
        assert.deepStrictEqual(rows, [{ input: [[3, 1, 2]], output: [1, 2, 3] }]);
        assert.deepStrictEqual(inputs, [[[3, 1, 2]]], 'the caller\\'s inputs must be untouched');`),
      t('the record shares no objects with the inputs, at any depth', `${has('recordBehaviour')}
        const inputs = [[{ tags: ['a'] }, 2]];
        const rows = mod.recordBehaviour((item) => item.tags.length, inputs);
        assert.notEqual(rows[0].input[0], inputs[0][0], 'record a deep copy of each argument');
        inputs[0][0].tags.push('b');
        assert.deepStrictEqual(rows, [{ input: [{ tags: ['a'] }, 2], output: 1 }], 'changing the inputs later must not change the record');`),
      t('works when the inputs are frozen', `${has('recordBehaviour')} ${PURE}
        const inputs = freeze([[{ qty: 1 }]]);
        const rows = pure('recordBehaviour', () => mod.recordBehaviour((line) => { line.qty += 1; return line.qty; }, inputs));
        assert.deepStrictEqual(rows, [{ input: [{ qty: 1 }], output: 2 }]);
        assert.notEqual(rows[0].input, inputs[0], 'record a copy, not the original argument list');`),
    ],
    hints: ['Make two copies per call: one to record, one to hand to `fn`.', 'Wrap only the call in `try`/`catch`, and return a record from both branches.'],
    explanation: 'Recording a table of input, output pairs is the quickest way to pin a function you do not yet understand: run it on today\'s code, save the table, and compare after your change. The two copies matter. If the function mutates its arguments, a recorder that shares them would save the *modified* input and silently misreport what was passed in.',
    skills: ['testing', 'immutability'],
  }),
  codeEx({
    slug: 'find-callers',
    title: 'Who calls this function?',
    prompt: 'Export `findCallers(sources, name)`. `sources` maps file names to source text; `name` is a plain identifier. Return the sorted list of files that **call** `name`: the identifier followed by optional whitespace and `(`.\n\n- The character before the name must not be a letter, digit, `_` or `$` (so `subtotal(` is not a call of `total`). A dot is fine: `orders.total(` counts.\n- The definition itself, `function name(`, is not a call.\n\n*(This is a text search: a simplified model of an editor\'s "find references", which parses the code. Unlike the real thing it would also match inside comments and strings.)*',
    starter: S('findCallers(sources, name)'),
    solution: `export function findCallers(sources, name) {
  const call = new RegExp('(?<![\\\\w$])' + name + '\\\\s*\\\\(', 'g');
  return Object.keys(sources)
    .filter((file) => {
      for (const match of sources[file].matchAll(call)) {
        if (!/function\\s+$/.test(sources[file].slice(0, match.index))) return true;
      }
      return false;
    })
    .sort();
}`,
    tests: [
      t('finds direct and namespaced calls, sorted', `${has('findCallers')}
        const sources = { 'report.js': 'const t = orders.orderTax(order);', 'checkout.js': 'show(orderTotalCents(order));', 'orders.js': 'export function orderTax(order) { return 1; }\\nexport function orderTotalCents(order) { return orderTax(order); }' };
        assert.deepStrictEqual(mod.findCallers(sources, 'orderTax'), ['orders.js', 'report.js']);
        assert.deepStrictEqual(mod.findCallers(sources, 'orderTotalCents'), ['checkout.js']);`),
      t('a longer identifier ending in the name is not a call', `${has('findCallers')}
        const sources = { 'a.js': 'const s = subtotal(order);', 'b.js': 'const s = $total(order) + _total(1);', 'c.js': 'x = total (order);' };
        assert.deepStrictEqual(mod.findCallers(sources, 'total'), ['c.js']);`),
      t('the definition alone is not a call, but a file that defines and calls it counts', `${has('findCallers')}
        const sources = { 'def.js': 'function  total(order) { return 0; }', 'both.js': 'function total(o) { return 0; }\\nconsole.log(total({}));', 'none.js': 'const total = 5;' };
        assert.deepStrictEqual(mod.findCallers(sources, 'total'), ['both.js']);`),
      t('no callers gives an empty list', `${has('findCallers')}
        assert.deepStrictEqual(mod.findCallers({ 'a.js': 'let x = 1;' }, 'total'), []);
        assert.deepStrictEqual(mod.findCallers({}, 'total'), []);`),
    ],
    hints: ['Searching for the name followed by `(` also finds `subtotal(` when the name is `total`. What do you need to know about the character just before each match?', 'Build the pattern with `new RegExp(...)` so the name can be inserted, and reject a preceding identifier character (a lookbehind can do that).', 'Use `matchAll` with the `g` flag and look at the text just before each match to rule out `function name(`.'],
    explanation: 'The lookbehind is what separates `total(` from `subtotal(`, and checking the text before each match is what separates a call from the definition. The limits are worth knowing: text search finds calls in comments, and misses calls made through an alias. That is why you read each hit rather than trusting the count.',
    skills: ['regex-basics', 'code-reading'],
  }),
  codeEx({
    slug: 'orders-discount',
    title: 'Ticket: orders can carry a discount',
    prompt: `The starter is the legacy \`orders.js\`. Implement the ticket **inside it**, without breaking any existing caller.

**Acceptance criteria**

1. An order may have \`discountCents\` (an integer, 0 or more). An order without the field behaves exactly as today.
2. \`orderTotalCents\` returns subtotal + tax - discount, and never less than 0.
3. Tax is not affected by the discount. \`orderSubtotal\` and \`orderTax\` return what they return today (the CSV export and the finance report call them directly).
4. \`summarize\` gains \`discountCents\` (0 when there is none). Every existing key keeps its value, and \`totalCents\` reflects the discount.
5. \`receiptLines\` adds a line \`"Discount  -$5.00"\` between the Tax and Total lines, only when the discount is greater than 0. A receipt for an order without a discount is identical to today's.
6. A \`discountCents\` that is negative or not an integer makes \`orderTotalCents\`, \`summarize\` and \`receiptLines\` throw \`new RangeError("invalid discount")\`.
7. The order object is never modified.`,
    starter: ORDERS,
    solution: ordersDiscount,
    tests: [
      t('existing: subtotal, per-line tax and total for an order with no discount', `${has('orderTotalCents')} ${ORDERS_FIXTURE}
        const order = mk();
        assert.equal(pure('orderSubtotal', () => mod.orderSubtotal(order)), 2249);
        assert.equal(pure('orderTax', () => mod.orderTax(order)), 301, 'tax is rounded per line: 17 + 17 + 17 + 250');
        assert.equal(pure('orderTotalCents', () => mod.orderTotalCents(order)), 2550);
        assert.equal(mod.lineCents({ unitCents: 1250 }), 1250);
        assert.equal(mod.formatCents(905), '$9.05');`),
      t('existing: the receipt for an order with no discount is unchanged', `${has('receiptLines')} ${ORDERS_FIXTURE}
        assert.deepStrictEqual(pure('receiptLines', () => mod.receiptLines(mk())), ['1 x Tea  $3.33', '1 x Tea  $3.33', '1 x Tea  $3.33', '1 x Mug  $12.50', 'Subtotal  $22.49', 'Tax  $3.01', 'Total  $25.50']);
        assert.deepStrictEqual(mod.receiptLines(mk({ discountCents: 0 })).length, 7, 'a zero discount adds no line');`),
      t('AC2 + AC3: the discount comes off the total; subtotal and tax do not move', `${has('orderTotalCents')} ${ORDERS_FIXTURE}
        const order = mk({ discountCents: 500 });
        assert.equal(pure('orderTotalCents', () => mod.orderTotalCents(order)), 2050);
        assert.equal(mod.orderSubtotal(order), 2249, 'the CSV export reads the subtotal directly; it must not include the discount');
        assert.equal(mod.orderTax(order), 301, 'tax is not affected by the discount');`),
      t('AC2: the total never goes below zero', `${has('orderTotalCents')} ${ORDERS_FIXTURE}
        assert.equal(mod.orderTotalCents(mk({ discountCents: 99999 })), 0);
        assert.equal(mod.orderTotalCents(mk({ discountCents: 2550 })), 0);
        assert.equal(mod.summarize(mk({ discountCents: 99999 })).totalCents, 0, 'summarize must report the same clamped total');
        assert.deepStrictEqual(mod.receiptLines(mk({ discountCents: 99999 })).slice(-2), ['Discount  -$999.99', 'Total  $0.00'], 'the receipt total is clamped too');`),
      t('AC4: summarize adds discountCents and keeps every existing key', `${has('summarize')} ${ORDERS_FIXTURE}
        assert.deepStrictEqual(pure('summarize', () => mod.summarize(mk())), { id: 'o1', lineCount: 4, subtotalCents: 2249, taxCents: 301, totalCents: 2550, status: 'open', discountCents: 0 });
        assert.deepStrictEqual(mod.summarize(mk({ discountCents: 500, status: 'paid' })), { id: 'o1', lineCount: 4, subtotalCents: 2249, taxCents: 301, totalCents: 2050, status: 'paid', discountCents: 500 });`),
      t('AC5: the receipt shows the discount between Tax and Total', `${has('receiptLines')} ${ORDERS_FIXTURE}
        assert.deepStrictEqual(pure('receiptLines', () => mod.receiptLines(mk({ discountCents: 500 }))).slice(4), ['Subtotal  $22.49', 'Tax  $3.01', 'Discount  -$5.00', 'Total  $20.50']);`),
      t('AC6: an invalid discount is rejected', `${has('orderTotalCents')} ${ORDERS_FIXTURE}
        for (const bad of [-1, 2.5, '500', '', NaN, false]) {
          assert.throws(() => mod.orderTotalCents(mk({ discountCents: bad })), { name: 'RangeError', message: 'invalid discount' });
          assert.throws(() => mod.summarize(mk({ discountCents: bad })), { name: 'RangeError', message: 'invalid discount' });
          assert.throws(() => mod.receiptLines(mk({ discountCents: bad })), { name: 'RangeError', message: 'invalid discount' });
        }`),
    ],
    hints: ['Leave `orderSubtotal` and `orderTax` alone. The seam is `orderTotalCents`.', 'Write one small helper that reads the discount (defaulting to 0) and validates it, and call it from the three places that need it.', '`formatCents` already handles negative amounts: `formatCents(-500)` is `"-$5.00"`.'],
    explanation: 'The whole feature lives above the functions other callers depend on: `orderTotalCents` subtracts after tax, and `summarize` and `receiptLines` read the same validated helper. The tests that matter most are the ones about old behaviour: a subtotal that silently includes the discount would pass every "new feature" test and change the finance export. Reading the discount with a default, instead of writing it back onto the order, is what keeps the input untouched.',
    skills: ['immutability', 'code-reading'],
  }),
  quiz({
    slug: 'quiz-pinned-bug',
    difficulty: 2,
    prompt: 'While writing characterization tests for a legacy `shippingCost` function, you find that it charges nothing for parcels of exactly 20 kg, which looks like an off-by-one bug. Your ticket is about adding a new carrier. What do you do?',
    options: [
      'Fix it in the same PR, since you already have the file open',
      'Pin today\'s result in the test and raise the bug separately',
      'Leave that case out of your tests so nothing looks wrong',
      'Change the test to expect the correct price and let it fail',
    ],
    answer: 1,
    hints: ['A characterization test records what the code does, not what it should do.'],
    explanation: 'Pin the current behaviour and report the bug as its own ticket. Someone may be relying on the free 20 kg parcels (a customer contract, a report), and a pricing fix hidden inside a "new carrier" PR is a behaviour change nobody reviewed as one. Leaving the case out, or committing a failing test, loses the information you just found.',
    skills: ['testing'],
  }),
]);

// ---------- Lesson 6: shipping a feature inside a legacy module ----------

const featureInLegacy = lesson('feature-in-legacy', 'Shipping a Feature Inside a Legacy Module', `
## Three groups of tests, not one

When the acceptance criteria are explicit and the module is old, the work has a predictable shape. Read each criterion and decide which of three groups its test belongs to:

1. **New behaviour**: one test or more per criterion, including the refusals ("an invalid amount is rejected").
2. **Old behaviour**: every existing export still returns what it returned, for the callers that exist today. Calls with the *old number of arguments* are the most important cases.
3. **No side effects**: the inputs are left as they were, if the module promised that before.

A change that passes group 1 alone is the classic bad PR: the demo works, and next week a different screen breaks.

### Techniques that keep old callers safe

- **New parameters are optional and come last.** \`addBooking(bookings, candidate, options)\` with \`options\` defaulting to "behave as before".
- **Old data has no new field.** Read it with a default (\`invoice.paidCents == null ? 0 : invoice.paidCents\`) instead of assuming it is there, and do not write the field back onto records that never had it if a caller compares whole objects.
- **Add next to, not inside.** A new exported function is safer than a new mode inside a function five callers use.
- **Keep messages and shapes byte-for-byte.** Error text and result keys are part of the contract when someone matches on them.
- **Build new objects.** If the module returns copies today, your feature returns copies too.

### Worked example

Legacy code and a ticket: *"Bookings in the same room need a configurable gap between them."*

~~~js
export function overlaps(a, b) {
  // back-to-back bookings do NOT overlap
  return a.start < b.end && b.start < a.end;
}
~~~

The tempting one-line change is \`a.start <= b.end\`. It satisfies the demo ("a booking right after another is refused") and breaks every existing caller that relies on back-to-back bookings being allowed. Instead:

~~~js
export function findConflicts(bookings, candidate, bufferMinutes) {
  var buffer = bufferMinutes || 0;
  // ...
  if (b.start < candidate.end + buffer && candidate.start < b.end + buffer) out.push(b.id);
~~~

Line 1 adds an optional third parameter. Line 2 gives old callers a buffer of 0, which makes line 4 exactly the old comparison. \`overlaps\` is not touched, so nothing that calls it can change. The test list writes itself: with a buffer of 15, a gap of 14 conflicts and a gap of 15 does not, on both sides; with no buffer, back-to-back is still allowed; the stored booking has the candidate's own times; the input array is unchanged.

### Common mistakes

- Changing a shared helper because it is the shortest diff.
- Widening the candidate's times "temporarily" by assigning to it, which modifies the caller's object.
- Testing the new parameter only when it is present.
- Checking conditions in a different order from the existing code, so an old error is replaced by a new one for the same input.
`, [
  quiz({
    slug: 'quiz-test-groups',
    prompt: 'You added an optional `options.bufferMinutes` to `addBooking`. Which test is the most important one to add for existing callers?',
    options: [
      'A buffer of 15 refuses a booking that starts 10 minutes after another',
      'A call with no `options` still allows back-to-back bookings',
      'A buffer of 0 passed explicitly behaves like a buffer of 0',
      'A negative buffer is rejected with a clear error code',
    ],
    answer: 1,
    hints: ['Every call site that exists today passes two arguments.'],
    explanation: 'Existing callers do not pass `options` at all, so the two-argument call is the case that protects them. The other three are worth having, but they all exercise the new parameter; none of them would fail if the old behaviour quietly changed.',
    skills: ['testing'],
  }),
  flashcard({
    slug: 'card-three-test-groups',
    front: 'What three groups of tests does a feature added to a legacy module need?',
    back: 'New behaviour (each acceptance criterion, including refusals), old behaviour (existing exports and old call shapes still give the same results), and no side effects (inputs are not modified).',
    explanation: 'Only the first group is visible in a demo. The other two are what stop the change from breaking a different screen.',
    skills: ['testing'],
  }),
  fillEx({
    slug: 'fill-optional-parameter',
    prompt: 'Complete the change so that existing two-argument callers get exactly the old behaviour.',
    template: 'export function findConflicts(bookings, candidate, bufferMinutes) {\n  var buffer = bufferMinutes || ___;\n  var out = [];\n  for (var i = 0; i < bookings.length; i++) {\n    var b = bookings[i];\n    if (b.status === \'cancelled\') ___;\n    if (b.start < candidate.end + buffer && candidate.start < b.end + ___) out.push(b.id);\n  }\n  return out;\n}',
    blanks: [['0'], ['continue'], ['buffer']],
    hints: ['What buffer makes the new comparison identical to the old one?', 'The gap applies on both sides of a booking.'],
    explanation: 'A default of 0 turns the widened comparison back into the original overlap test, so old callers cannot tell the function changed. Cancelled bookings are skipped as before, and the buffer is added on both sides so that a booking too soon *before* an existing one is caught as well as one too soon after.',
  }),
  stepsEx({
    slug: 'worked-criteria-to-tests',
    title: 'Worked example: from criteria to a test list',
    prompt: 'Ticket: "Invoices can receive partial payments." The legacy `invoices.js` has `createInvoice`, `transition`, `isPastDue` and `listLabel`. Turn the criteria into tests before writing any code.',
    steps: [
      {
        text: 'Criteria from the ticket:\n\n1. `recordPayment(invoice, amountCents)` returns a new invoice with `paidCents` increased.\n2. Only a `sent` invoice can be paid.\n3. The amount must be a positive whole number of cents, no more than the balance.\n4. Paying the full balance sets the status to `paid`.\n\nNothing in the ticket mentions invoices that already exist.',
        question: 'Which unstated question about existing data must be answered before coding?',
        options: [
          'Which font the payment form should use',
          'What `paidCents` is for invoices created before this feature',
          'Whether `recordPayment` should be an arrow function or a declaration',
          'How many payments an average customer makes',
        ],
        answer: 1,
      },
      {
        text: 'Every stored invoice lacks `paidCents`. Reading it without a default gives `undefined`, and `undefined + 5000` is `NaN`. Criterion 5: *an invoice without `paidCents` counts as 0 paid.* There is a second existing-data trap. The old "Mark as paid" button calls `transition(invoice, "paid")`, so there are invoices with status `paid` and no `paidCents` at all.',
        question: 'What should the balance due be for one of those invoices?',
        options: ['The full total', 'Zero', '`NaN`', 'It should throw'],
        answer: 1,
      },
      {
        text: 'Zero: the status says it is paid, and the status is the older, more trusted fact. Criterion 6: *a `paid` or `void` invoice has a balance of 0 whatever its `paidCents`.* Now the old behaviour. The mobile API returns `createInvoice` output, and a contract snapshot compares it exactly.',
        question: 'A teammate wants `createInvoice` to set `paidCents: 0` on new invoices "for consistency". What is the effect?',
        options: [
          'None; an extra field is always harmless',
          'The contract snapshot fails and the mobile payload changes',
          'Old invoices are migrated automatically',
          'The reminder job stops finding overdue invoices',
        ],
        answer: 1,
      },
      {
        text: 'An extra key changes the exact shape a snapshot (and possibly a strict client) depends on, and it is unnecessary once every read uses a default. Leave `createInvoice` alone. The finished test list:\n\n**New**: a part payment increases `paidCents`; a second payment adds to it; the final payment sets `paid`; a draft invoice is refused with a clear error; zero, negative, fractional and too-large amounts are refused; a legacy invoice with no `paidCents` accepts a payment; a legacy `paid` invoice has a balance of 0.\n\n**Old**: `createInvoice` output is exactly as before; `transition` still moves `sent` to `paid` and keeps its error message; `isPastDue` and plain `listLabel` output are unchanged.\n\n**No side effects**: the invoice passed to `recordPayment` is not modified.',
      },
    ],
    hints: ['For every new field, ask what it holds on rows created last year.'],
    explanation: 'Four criteria became seven new-behaviour tests, four old-behaviour tests and one mutation test. Two of the most important cases (missing `paidCents`, and invoices marked paid by the old button) were not in the ticket at all; they came from asking what existing data looks like.',
    skills: ['testing', 'edge-cases'],
  }),
  matchEx({
    slug: 'match-criteria-tests',
    prompt: 'Ticket: "Bookings can be rescheduled." Match each acceptance criterion to the test that checks it.',
    pairs: [
      ['Moving a booking keeps its id and room', 'Result holds the same id with new times'],
      ['A booking may overlap its own old slot', 'Shift 30 minutes later inside a 60-minute slot'],
      ['A cancelled booking cannot be moved', 'Reschedule a cancelled id and expect a refusal'],
      ['Other rooms never conflict', 'Move onto a time taken only in another room'],
      ['The input list is not modified', 'Freeze the list, then call and compare'],
    ],
    hints: ['One of these tests is the "conflicts with itself" case that a naive implementation fails.'],
    explanation: 'Each criterion gets a test that would fail if only that criterion were broken. The self-overlap test is the one most implementations miss: reusing the conflict check without excluding the booking being moved makes every small shift look like a clash.',
    skills: ['testing'],
  }),
  await spotFix({
    slug: 'spot-reschedule-self-conflict',
    title: 'Nobody can move a booking by half an hour',
    prompt: 'A new `rescheduleBooking` passed its demo: moving a booking to a free slot later in the day works. In production, customers report that moving a 9:00-10:00 booking to 9:30-10:30 is always refused as a conflict, even in an otherwise empty room. Click the line that causes it.',
    code: `function findConflicts(bookings, candidate) {
  var out = [];
  for (var i = 0; i < bookings.length; i++) {
    var b = bookings[i];
    if (b.status === 'cancelled') continue;
    if (b.room !== candidate.room) continue;
    if (b.start < candidate.end && candidate.start < b.end) out.push(b.id);
  }
  return out;
}

function rescheduleBooking(bookings, id, start, end) {
  var current = bookings.find(function (b) { return b.id === id; });
  if (!current) return { ok: false, error: 'not-found' };
  var moved = { id: current.id, room: current.room, start: start, end: end, status: current.status };
  var conflicts = findConflicts(bookings, moved);
  if (conflicts.length > 0) return { ok: false, error: 'conflict', conflicts: conflicts };
  return { ok: true, bookings: bookings.map(function (b) { return b.id === id ? moved : b; }) };
}`,
    fixed: `function findConflicts(bookings, candidate) {
  var out = [];
  for (var i = 0; i < bookings.length; i++) {
    var b = bookings[i];
    if (b.status === 'cancelled') continue;
    if (b.room !== candidate.room) continue;
    if (b.start < candidate.end && candidate.start < b.end) out.push(b.id);
  }
  return out;
}

function rescheduleBooking(bookings, id, start, end) {
  var current = bookings.find(function (b) { return b.id === id; });
  if (!current) return { ok: false, error: 'not-found' };
  var moved = { id: current.id, room: current.room, start: start, end: end, status: current.status };
  var conflicts = findConflicts(bookings, moved).filter(function (other) { return other !== id; });
  if (conflicts.length > 0) return { ok: false, error: 'conflict', conflicts: conflicts };
  return { ok: true, bookings: bookings.map(function (b) { return b.id === id ? moved : b; }) };
}`,
    check: {
      driver: `const bookings = [{ id: 'b1', room: 'A', start: 540, end: 600, status: 'confirmed' }];
console.log(JSON.stringify(rescheduleBooking(bookings, 'b1', 840, 900).ok));
const shifted = rescheduleBooking(bookings, 'b1', 570, 630);
console.log(shifted.ok ? 'moved' : shifted.error + ' with ' + shifted.conflicts.join(','));
console.log(JSON.stringify(findConflicts(bookings, bookings[0])));`,
      buggy: 'true\nconflict with b1\n["b1"]',
      fixed: 'true\nmoved\n["b1"]',
    },
    hints: ['Which bookings does `findConflicts` compare the moved booking against?', 'The booking being moved is still in the list, at its old time.'],
    explanation: 'The stored list still contains the booking at its old time, so the moved copy overlaps *itself*. The demo moved it to a slot far away, where old and new times do not touch. The fix belongs in the new function, which filters out its own id, and not in `findConflicts`: the driver\'s last line shows an existing caller (the audit) that relies on a stored booking appearing in its own conflicts.',
    skills: ['debugging', 'edge-cases'],
  }),
  codeEx({
    slug: 'bookings-buffer',
    title: 'Ticket: a gap between bookings',
    prompt: `The starter is the legacy \`bookings.js\`. Implement the ticket inside it.

**Acceptance criteria**

1. \`addBooking(bookings, candidate, options)\` accepts \`options.bufferMinutes\`. With a buffer of N, the candidate conflicts with a confirmed booking in the same room when they overlap **or** when fewer than N minutes separate them. A gap of exactly N minutes is allowed.
2. The buffer applies on both sides: before an existing booking as well as after it.
3. Calls with two arguments behave exactly as today, so back-to-back bookings are still allowed.
4. Cancelled bookings and bookings in other rooms never conflict.
5. \`overlaps(a, b)\` and two-argument \`findConflicts(bookings, candidate)\` return what they return today.
6. The stored booking has the candidate's own \`start\` and \`end\` and the same shape as today. The buffer is not stored.
7. A \`bufferMinutes\` that is negative or not an integer returns \`{ ok: false, error: "invalid-buffer" }\`. The existing \`invalid-range\` check still comes first.
8. Neither \`bookings\` nor \`candidate\` nor \`options\` is modified.`,
    starter: BOOKINGS,
    solution: bookingsBuffer,
    tests: [
      ...BOOKINGS_OLD,
      t('AC1: with a buffer, a gap smaller than the buffer conflicts and an exact gap is allowed', `${has('addBooking')} ${BOOKINGS_FIXTURE}
        const bookings = mkBookings();
        const options = freeze({ bufferMinutes: 15 });
        assert.deepStrictEqual(pure('addBooking', () => mod.addBooking(bookings, freeze({ id: 'n1', room: 'A', start: 600, end: 640 }), options)), { ok: false, error: 'conflict', conflicts: ['b1'] });
        assert.deepStrictEqual(mod.addBooking(bookings, { id: 'n1', room: 'A', start: 614, end: 640 }, options), { ok: false, error: 'conflict', conflicts: ['b1'] });
        assert.equal(mod.addBooking(bookings, { id: 'n1', room: 'A', start: 615, end: 645 }, options).ok, true, 'a gap of exactly 15 minutes is allowed');`),
      t('AC2: the buffer also applies before an existing booking', `${has('addBooking')} ${BOOKINGS_FIXTURE}
        const bookings = mkBookings();
        assert.deepStrictEqual(mod.addBooking(bookings, { id: 'n1', room: 'A', start: 620, end: 650 }, { bufferMinutes: 15 }), { ok: false, error: 'conflict', conflicts: ['b2'] });
        assert.deepStrictEqual(mod.addBooking(bookings, { id: 'n1', room: 'A', start: 610, end: 650 }, { bufferMinutes: 15 }), { ok: false, error: 'conflict', conflicts: ['b1', 'b2'] });`),
      t('AC4 + AC6: cancelled bookings and other rooms are ignored; the stored times are those of the candidate',`${has('addBooking')} ${BOOKINGS_FIXTURE}
        const bookings = mkBookings();
        const result = pure('addBooking', () => mod.addBooking(bookings, freeze({ id: 'n1', room: 'A', start: 615, end: 645 }), freeze({ bufferMinutes: 15 })));
        assert.deepStrictEqual(result, { ok: true, bookings: [...bookings, { id: 'n1', room: 'A', start: 615, end: 645, status: 'confirmed' }] });
        assert.equal(mod.addBooking(bookings, { id: 'n2', room: 'C', start: 540, end: 600 }, { bufferMinutes: 60 }).ok, true);`),
      t('AC3: an empty options object, or a buffer of 0, behaves like no buffer', `${has('addBooking')} ${BOOKINGS_FIXTURE}
        const bookings = mkBookings();
        assert.equal(mod.addBooking(bookings, { id: 'n1', room: 'A', start: 600, end: 660 }, {}).ok, true);
        assert.equal(mod.addBooking(bookings, { id: 'n1', room: 'A', start: 600, end: 660 }, { bufferMinutes: 0 }).ok, true);`),
      t('AC7: an invalid buffer is refused, after the range check', `${has('addBooking')} ${BOOKINGS_FIXTURE}
        const bookings = mkBookings();
        assert.deepStrictEqual(mod.addBooking(bookings, { id: 'n1', room: 'C', start: 0, end: 30 }, { bufferMinutes: -5 }), { ok: false, error: 'invalid-buffer' });
        assert.deepStrictEqual(mod.addBooking(bookings, { id: 'n1', room: 'C', start: 0, end: 30 }, { bufferMinutes: 7.5 }), { ok: false, error: 'invalid-buffer' });
        assert.deepStrictEqual(mod.addBooking(bookings, { id: 'n1', room: 'C', start: 0, end: 30 }, { bufferMinutes: '15' }), { ok: false, error: 'invalid-buffer' }, 'the string "15" is not an integer');
        assert.deepStrictEqual(mod.addBooking(bookings, { id: 'n1', room: 'C', start: 30, end: 30 }, { bufferMinutes: -5 }), { ok: false, error: 'invalid-range' });`),
    ],
    hints: ['Do not change `overlaps`. Other callers rely on back-to-back bookings not overlapping.', 'Give `findConflicts` an optional third parameter that defaults to 0, and widen the comparison by that amount on both sides.', 'Never assign to `candidate.start` or `candidate.end`; add the buffer inside the comparison instead.'],
    explanation: 'The buffer is a property of the comparison, not of the booking, so it lives inside the conflict check as an optional number that defaults to 0. With 0 the comparison is the original one, which is why every existing test keeps passing. The two shortcuts the tests reject are changing `overlaps` to `<=` (which forbids back-to-back bookings for everyone) and widening the candidate itself (which modifies the caller\'s object and stores the wrong times).',
    skills: ['immutability', 'edge-cases'],
  }),
  codeEx({
    slug: 'bookings-reschedule',
    title: 'Ticket: reschedule a booking',
    prompt: `The starter is the legacy \`bookings.js\`. Add a new export, \`rescheduleBooking(bookings, id, start, end)\`.

**Acceptance criteria** (checks happen in this order)

1. An unknown \`id\` returns \`{ ok: false, error: "not-found" }\`.
2. A cancelled booking returns \`{ ok: false, error: "cancelled" }\`.
3. Unless \`start < end\`, return \`{ ok: false, error: "invalid-range" }\`.
4. If the new time conflicts with **another** confirmed booking in the same room, return \`{ ok: false, error: "conflict", conflicts }\` listing their ids. The booking's own current slot never counts, so moving it to a time that overlaps its old one is fine.
5. Otherwise return \`{ ok: true, bookings }\`: a new array in the same order, in which that booking has the new \`start\` and \`end\` and the same \`id\`, \`room\` and \`status\`. Every other element is the same object as before.
6. Nothing passed in is modified.
7. Every existing export behaves as today. In particular \`findConflicts(bookings, storedBooking)\` still includes that booking's own id, because the double-booking audit relies on it.`,
    starter: BOOKINGS,
    solution: bookingsReschedule,
    tests: [
      ...BOOKINGS_OLD,
      t('AC5: moves the booking, keeps order and identity of the others', `${has('rescheduleBooking')} ${BOOKINGS_FIXTURE}
        const bookings = mkBookings();
        const result = pure('rescheduleBooking', () => mod.rescheduleBooking(bookings, 'b1', 480, 540));
        assert.deepStrictEqual(result, { ok: true, bookings: [{ id: 'b1', room: 'A', start: 480, end: 540, status: 'confirmed' }, bookings[1], bookings[2], bookings[3]] });
        assert.equal(result.bookings[1], bookings[1], 'untouched bookings stay the same objects');
        assert.deepStrictEqual(bookings[0], { id: 'b1', room: 'A', start: 540, end: 600, status: 'confirmed' });`),
      t('AC4: a booking may overlap its own old slot', `${has('rescheduleBooking')} ${BOOKINGS_FIXTURE}
        const bookings = mkBookings();
        const result = pure('rescheduleBooking', () => mod.rescheduleBooking(bookings, 'b1', 570, 630));
        assert.equal(result.ok, true, 'moving b1 from 9:00-10:00 to 9:30-10:30 must not conflict with itself');
        assert.deepStrictEqual(result.bookings[0], { id: 'b1', room: 'A', start: 570, end: 630, status: 'confirmed' });`),
      t('AC4: conflicts with other confirmed bookings in the same room are reported', `${has('rescheduleBooking')} ${BOOKINGS_FIXTURE}
        const bookings = mkBookings();
        assert.deepStrictEqual(mod.rescheduleBooking(bookings, 'b1', 630, 690), { ok: false, error: 'conflict', conflicts: ['b2'] });
        assert.deepStrictEqual(mod.rescheduleBooking(bookings, 'b1', 570, 700), { ok: false, error: 'conflict', conflicts: ['b2'] }, 'overlapping its own old slot does not excuse a clash with another booking');
        assert.equal(mod.rescheduleBooking(bookings, 'b1', 600, 660).ok, true, 'a cancelled booking in that slot does not conflict');
        assert.deepStrictEqual(mod.rescheduleBooking(bookings, 'b4', 0, 1000), { ok: true, bookings: [bookings[0], bookings[1], bookings[2], { id: 'b4', room: 'B', start: 0, end: 1000, status: 'confirmed' }] });`),
      t('AC1 to AC3: refusals, in order', `${has('rescheduleBooking')} ${BOOKINGS_FIXTURE}
        const bookings = mkBookings();
        assert.deepStrictEqual(mod.rescheduleBooking(bookings, 'nope', 700, 600), { ok: false, error: 'not-found' });
        assert.deepStrictEqual(mod.rescheduleBooking(bookings, 'b3', 700, 600), { ok: false, error: 'cancelled' });
        assert.deepStrictEqual(mod.rescheduleBooking(bookings, 'b1', 700, 700), { ok: false, error: 'invalid-range' });`),
    ],
    hints: ['Find the booking first; the first three criteria are plain early returns.', 'Build the moved booking as a new object and reuse `findConflicts` for the conflict check.', 'The moved booking will "conflict" with its own stored copy. Remove its id from the result in your new function, not inside `findConflicts`.'],
    explanation: 'Reusing `findConflicts` keeps one definition of "conflict" in the module, and filtering out the booking\'s own id handles the self-overlap. Putting that filter inside `findConflicts` would also pass the reschedule tests, but it changes what the audit caller receives, which the existing-behaviour test catches. Adding a function beside the old ones, instead of a mode inside them, is why nothing else needed to change.',
    skills: ['immutability', 'edge-cases'],
  }),
  codeEx({
    slug: 'invoices-partial-payment',
    title: 'Ticket: partial payments',
    prompt: `The starter is the legacy \`invoices.js\`. Implement the ticket inside it.

**Acceptance criteria**

1. New export \`recordPayment(invoice, amountCents)\` returns a **new** invoice whose \`paidCents\` has increased by the amount. The invoice passed in is not modified.
2. Only a \`sent\` invoice can be paid. Otherwise throw \`new Error("cannot pay a " + status + " invoice")\`. This check comes first.
3. The amount must be a positive integer no larger than the balance due. Otherwise throw \`new RangeError("invalid amount")\`.
4. When \`paidCents\` reaches the invoice total, the returned invoice has status \`"paid"\`.
5. New export \`balanceDue(invoice)\`: total minus \`paidCents\`. Invoices created before this feature have no \`paidCents\`; that means 0 paid. A \`paid\` or \`void\` invoice always has a balance of 0 (the old "Mark as paid" button sets the status without recording any payment).
6. \`listLabel\` appends \`" | $75.00 due"\` (the balance) only for a \`sent\` invoice with \`paidCents\` greater than 0. Every other label is unchanged.
7. \`createInvoice\` output is exactly as today (the mobile contract snapshot compares it), and \`transition\`, \`canMoveTo\`, \`isPastDue\` and \`invoiceTotal\` behave as today.`,
    starter: INVOICES,
    solution: invoicesPayments,
    tests: [
      ...INVOICES_OLD,
      t('AC1: a part payment returns a new invoice and leaves the old one alone', `${has('recordPayment')} ${INVOICES_FIXTURE}
        const invoice = mkInvoice();
        const paid = pure('recordPayment', () => mod.recordPayment(invoice, 5000));
        assert.deepStrictEqual(paid, { ...invoice, paidCents: 5000 });
        assert.equal(Object.hasOwn(invoice, 'paidCents'), false);
        assert.deepStrictEqual(mod.recordPayment(paid, 2500), { ...invoice, paidCents: 7500 });`),
      t('AC4: paying the rest marks the invoice paid', `${has('recordPayment')} ${INVOICES_FIXTURE}
        assert.deepStrictEqual(mod.recordPayment(mkInvoice({ paidCents: 5000 }), 7500), { ...mkInvoice(), paidCents: 12500, status: 'paid' });
        assert.deepStrictEqual(mod.recordPayment(mkInvoice(), 12500), { ...mkInvoice(), paidCents: 12500, status: 'paid' });`),
      t('AC2: only a sent invoice can be paid, and that check comes first', `${has('recordPayment')} ${INVOICES_FIXTURE}
        assert.throws(() => mod.recordPayment(mkInvoice({ status: 'draft' }), 100), { name: 'Error', message: 'cannot pay a draft invoice' });
        assert.throws(() => mod.recordPayment(mkInvoice({ status: 'paid' }), 100), { name: 'Error', message: 'cannot pay a paid invoice' });
        assert.throws(() => mod.recordPayment(mkInvoice({ status: 'void' }), -5), { name: 'Error', message: 'cannot pay a void invoice' });`),
      t('AC3: invalid amounts are rejected', `${has('recordPayment')} ${INVOICES_FIXTURE}
        for (const bad of [0, -100, 12.5, '100', 12501]) assert.throws(() => mod.recordPayment(mkInvoice(), bad), { name: 'RangeError', message: 'invalid amount' });
        assert.throws(() => mod.recordPayment(mkInvoice({ paidCents: 12000 }), 501), { name: 'RangeError', message: 'invalid amount' });`),
      t('AC5: balanceDue handles old invoices and invoices marked paid by the old button', `${has('balanceDue')} ${INVOICES_FIXTURE}
        assert.equal(pure('balanceDue', () => mod.balanceDue(mkInvoice())), 12500);
        assert.equal(mod.balanceDue(mkInvoice({ paidCents: 5000 })), 7500);
        assert.equal(mod.balanceDue(mod.transition(mkInvoice(), 'paid')), 0, 'an invoice marked paid without payments owes nothing');
        assert.equal(mod.balanceDue(mkInvoice({ status: 'void', paidCents: 100 })), 0);`),
      t('AC6: the label shows the balance only for a part-paid sent invoice', `${has('listLabel')} ${INVOICES_FIXTURE}
        assert.equal(mod.listLabel(mkInvoice({ paidCents: 5000 })), 'INV-0007 | sent | $125.00 | $75.00 due');
        assert.equal(mod.listLabel(mkInvoice({ paidCents: 0 })), 'INV-0007 | sent | $125.00');
        assert.equal(mod.listLabel(mkInvoice({ status: 'draft', paidCents: 5000 })), 'INV-0007 | draft | $125.00', 'only a sent invoice shows a balance');
        assert.equal(mod.listLabel(mod.recordPayment(mkInvoice(), 12500)), 'INV-0007 | paid | $125.00');`),
    ],
    hints: ['Write a tiny helper that reads `paidCents` with a default of 0, and use it everywhere.', 'Copy the invoice the same way `transition` does before changing `paidCents` and `status` on the copy.', 'Do not add `paidCents` to `createInvoice`: the contract test compares its exact output.'],
    explanation: 'Old data drives the design: because every read of `paidCents` goes through a default, no migration and no change to `createInvoice` is needed, and the contract snapshot stays green. `balanceDue` trusts the status for `paid` and `void`, which is what makes invoices closed by the old button correct. Checking the status before the amount keeps the error a caller sees stable when both are wrong.',
    skills: ['immutability', 'crud-validation'],
  }),
  codeEx({
    slug: 'invoices-void-reason',
    title: 'Ticket: voiding needs a reason',
    prompt: `The starter is the legacy \`invoices.js\`. Implement the ticket inside it.

**Acceptance criteria**

1. \`transition(invoice, "void", meta)\` requires \`meta.reason\` to be a string that is not blank after trimming. Otherwise throw \`new Error("void needs a reason")\`.
2. The returned invoice has \`voidReason\` set to the trimmed reason.
3. An illegal move still throws the existing message, and that check still comes first: voiding a \`paid\` invoice with no reason throws \`"cannot move from paid to void"\`.
4. Every other transition ignores the third argument and never adds \`voidReason\`. Existing two-argument calls such as \`transition(invoice, "paid")\` behave exactly as today.
5. Neither \`invoice\` nor \`meta\` is modified.
6. \`createInvoice\`, \`canMoveTo\`, \`isPastDue\`, \`invoiceTotal\` and \`listLabel\` behave as today.`,
    starter: INVOICES,
    solution: invoicesVoid,
    tests: [
      ...INVOICES_OLD,
      t('AC1 + AC2: voiding with a reason stores the trimmed reason on a new invoice', `${has('transition')} ${INVOICES_FIXTURE}
        const invoice = mkInvoice();
        const meta = freeze({ reason: '  duplicate of INV-0006 ' });
        assert.deepStrictEqual(pure('transition', () => mod.transition(invoice, 'void', meta)), { ...invoice, status: 'void', voidReason: 'duplicate of INV-0006' });
        assert.deepStrictEqual(mod.transition(mkInvoice({ status: 'draft' }), 'void', { reason: 'typo' }), { ...invoice, status: 'void', voidReason: 'typo' });
        assert.equal(invoice.status, 'sent');`),
      t('AC1: a missing or blank reason is refused', `${has('transition')} ${INVOICES_FIXTURE}
        assert.throws(() => mod.transition(mkInvoice(), 'void'), { message: 'void needs a reason' });
        assert.throws(() => mod.transition(mkInvoice(), 'void', {}), { message: 'void needs a reason' });
        assert.throws(() => mod.transition(mkInvoice(), 'void', { reason: '   ' }), { message: 'void needs a reason' });
        assert.throws(() => mod.transition(mkInvoice(), 'void', { reason: 42 }), { message: 'void needs a reason' });
        assert.throws(() => mod.transition(mkInvoice(), 'void', { reason: ['typo'] }), { message: 'void needs a reason' });
        assert.throws(() => mod.transition(mkInvoice(), 'void', { reason: true }), { message: 'void needs a reason' });`),
      t('AC3: the illegal-move check still comes first', `${has('transition')} ${INVOICES_FIXTURE}
        assert.throws(() => mod.transition(mkInvoice({ status: 'paid' }), 'void'), { message: 'cannot move from paid to void' });
        assert.throws(() => mod.transition(mkInvoice({ status: 'void' }), 'void', { reason: 'again' }), { message: 'cannot move from void to void' });`),
      t('AC4: other transitions ignore meta and gain no voidReason', `${has('transition')} ${INVOICES_FIXTURE}
        const invoice = mkInvoice();
        assert.deepStrictEqual(pure('transition', () => mod.transition(invoice, 'paid', freeze({ reason: 'cash' }))), { ...invoice, status: 'paid' });
        assert.equal(Object.hasOwn(mod.transition(invoice, 'paid'), 'voidReason'), false);`),
    ],
    hints: ['Add an optional third parameter; do not reorder the existing first check.', 'Work out the trimmed reason once, guarding against a missing `meta` and a non-string reason.', 'Set `voidReason` on the copy only when `to` is `"void"`.'],
    explanation: 'The new rule slots in after the existing legality check, so every input that used to fail still fails with the same message. Because `meta` is optional and read defensively, the "Mark as paid" button and the send flow, which pass two arguments, never reach the new code. Adding `voidReason` only for void transitions keeps the result shape for other moves identical to before.',
    skills: ['crud-validation', 'error-handling'],
  }),
  fixEx({
    slug: 'stock-min-qty-fix',
    title: 'Fix a teammate\'s change that broke checkout',
    reviewOf: ref(M, 'feature-in-legacy', 'stock-backorder'),
    prompt: `A teammate's PR added a minimum order quantity to the legacy \`stock.js\`. Their one new test passes, but the PR broke two promises the module made before. The starter is their version. Fix it.

**Ticket criteria**

1. \`reserve(stock, sku, qty, options)\`: when \`options.minQty\` is given and \`qty\` is below it, return \`{ ok: false, error: "below-minimum", minQty }\`. The existing \`unknown-sku\` and \`invalid-qty\` checks still come first.
2. Existing three-argument callers (checkout) behave exactly as before the PR.
3. As before the PR, \`reserve\` returns a **new** stock array with a new object for the changed item, and never modifies the array or the items it was given.`,
    buggy: stockMinBuggy,
    fixed: stockMinFixed,
    tests: [
      ...STOCK_OLD,
      t('ticket: a quantity below the minimum is refused, after the older checks', `${has('reserve')} ${STOCK_FIXTURE}
        const stock = mkStock();
        assert.deepStrictEqual(pure('reserve', () => mod.reserve(stock, 'pot', 5, freeze({ minQty: 6 }))), { ok: false, error: 'below-minimum', minQty: 6 });
        assert.deepStrictEqual(mod.reserve(stock, 'cup', 1, { minQty: 6 }), { ok: false, error: 'unknown-sku' });
        assert.deepStrictEqual(mod.reserve(stock, 'pot', 0, { minQty: 6 }), { ok: false, error: 'invalid-qty' });`),
      t('ticket: at or above the minimum reserves normally, without modifying the stock', `${has('reserve')} ${STOCK_FIXTURE}
        const stock = mkStock();
        const result = pure('reserve', () => mod.reserve(stock, 'pot', 6, freeze({ minQty: 6 })));
        assert.deepStrictEqual(result, { ok: true, stock: [stock[0], stock[1], { sku: 'pot', onHand: 40, reserved: 8 }] });
        assert.equal(stock[2].reserved, 2);
        assert.equal(mod.reserve(stock, 'pot', 1, {}).ok, true, 'an options object without minQty means no minimum');`),
    ],
    hints: ['Call `reserve(stock, "mug", 1)` with three arguments in your head. What is `options`?', 'Compare the last lines of `reserve` with `release`, which still follows the module\'s convention.', 'Read the minimum with a default of 0, then restore the copy-and-replace that the original function used.'],
    explanation: 'Two separate regressions hid behind a passing demo. Reading `options.minQty` when checkout passes no options throws for every existing caller, and "simplifying" the end of the function into `item.reserved += qty` turned a function that returned a new stock into one that edits shared state: a failed order would now leave phantom reservations. Neither is visible when you test only the new argument.',
    skills: ['debugging', 'immutability'],
  }),
  codeEx({
    slug: 'stock-backorder',
    title: 'Challenge: backorders in the legacy stock module',
    difficulty: 3,
    prompt: `The starter is the legacy \`stock.js\`. Implement the ticket inside it.

**Acceptance criteria**

1. \`reserve(stock, sku, qty, options)\`: with \`options.allowBackorder === true\` and \`qty\` greater than what is available, reserve everything available and record the rest as a backorder. The item's \`reserved\` grows by the available amount and its \`backordered\` grows by the shortfall. The result is \`{ ok: true, stock, backordered: shortfall }\`.
2. When there is enough stock, the result is exactly as today (\`{ ok: true, stock }\`, no extra key), whether or not the option is set.
3. Without the option, everything is exactly as today, including \`{ ok: false, error: "insufficient", available }\`.
4. Existing items have no \`backordered\` field; that means 0, and such an item does **not** gain the field unless it actually gets a backorder. Once an item has the field it keeps it (possibly as 0) through \`reserve\`, \`release\` and \`fulfilBackorders\`. Today both \`reserve\` and \`release\` rebuild the item from three fields, which would drop it.
5. New export \`fulfilBackorders(stock, sku, received)\`: \`received\` units arrive. \`onHand\` grows by \`received\`; then as many backordered units as are now available move from \`backordered\` to \`reserved\`. Return \`{ ok: true, stock, fulfilled }\` with the number moved. An unknown sku returns \`{ ok: false, error: "unknown-sku" }\`; otherwise a \`received\` that is not a positive integer returns \`{ ok: false, error: "invalid-qty" }\`.
6. \`available\`, \`lowStock\` and three-argument \`reserve\` and \`release\` behave as today, and nothing passed in is modified.`,
    starter: STOCK,
    solution: stockBackorder,
    tests: [
      ...STOCK_OLD,
      t('AC1: a short reservation with allowBackorder reserves what there is and backorders the rest', `${has('reserve')} ${STOCK_FIXTURE}
        const stock = mkStock();
        const result = pure('reserve', () => mod.reserve(stock, 'tea', 5, freeze({ allowBackorder: true })));
        assert.deepStrictEqual(result, { ok: true, stock: [stock[0], { sku: 'tea', onHand: 3, reserved: 3, backordered: 2 }, stock[2]], backordered: 2 });
        const again = mod.reserve(result.stock, 'tea', 4, { allowBackorder: true });
        assert.deepStrictEqual(again.stock[1], { sku: 'tea', onHand: 3, reserved: 3, backordered: 6 });
        assert.equal(again.backordered, 4);`),
      t('AC2 + AC3: enough stock, or no option, is exactly as today', `${has('reserve')} ${STOCK_FIXTURE}
        const stock = mkStock();
        assert.deepStrictEqual(mod.reserve(stock, 'tea', 3, { allowBackorder: true }), { ok: true, stock: [stock[0], { sku: 'tea', onHand: 3, reserved: 3 }, stock[2]] });
        assert.deepStrictEqual(mod.reserve(stock, 'tea', 5, { allowBackorder: false }), { ok: false, error: 'insufficient', available: 3 });
        assert.deepStrictEqual(mod.reserve(stock, 'tea', 5, {}), { ok: false, error: 'insufficient', available: 3 });
        assert.deepStrictEqual(mod.reserve(stock, 'tea', 5, { allowBackorder: 'no' }), { ok: false, error: 'insufficient', available: 3 }, 'only the boolean true allows a backorder');
        assert.deepStrictEqual(mod.reserve(stock, 'tea', 0, { allowBackorder: true }), { ok: false, error: 'invalid-qty' });`),
      t('AC4: an item keeps its backordered count through reserve and release', `${has('release')} ${STOCK_FIXTURE}
        const stock = freeze([{ sku: 'tea', onHand: 10, reserved: 4, backordered: 3 }]);
        assert.deepStrictEqual(pure('release', () => mod.release(stock, 'tea', 1)), { ok: true, stock: [{ sku: 'tea', onHand: 10, reserved: 3, backordered: 3 }] });
        assert.deepStrictEqual(pure('reserve', () => mod.reserve(stock, 'tea', 2)), { ok: true, stock: [{ sku: 'tea', onHand: 10, reserved: 6, backordered: 3 }] });`),
      t('AC5: received stock fulfils backorders first', `${has('fulfilBackorders')} ${STOCK_FIXTURE}
        const stock = freeze([{ sku: 'tea', onHand: 3, reserved: 3, backordered: 6 }, { sku: 'mug', onHand: 10, reserved: 4 }]);
        assert.deepStrictEqual(pure('fulfilBackorders', () => mod.fulfilBackorders(stock, 'tea', 4)), { ok: true, stock: [{ sku: 'tea', onHand: 7, reserved: 7, backordered: 2 }, stock[1]], fulfilled: 4 });
        assert.deepStrictEqual(mod.fulfilBackorders(stock, 'tea', 10), { ok: true, stock: [{ sku: 'tea', onHand: 13, reserved: 9, backordered: 0 }, stock[1]], fulfilled: 6 });
        assert.deepStrictEqual(mod.fulfilBackorders(stock, 'mug', 5), { ok: true, stock: [stock[0], { sku: 'mug', onHand: 15, reserved: 4 }], fulfilled: 0 });
        const spare = freeze([{ sku: 'pot', onHand: 10, reserved: 3, backordered: 3 }]);
        assert.deepStrictEqual(mod.fulfilBackorders(spare, 'pot', 1), { ok: true, stock: [{ sku: 'pot', onHand: 11, reserved: 6, backordered: 0 }], fulfilled: 3 }, 'units that were already available count, not only the ones that just arrived');`),
      t('AC5: fulfilBackorders refusals', `${has('fulfilBackorders')} ${STOCK_FIXTURE}
        const stock = mkStock();
        assert.deepStrictEqual(mod.fulfilBackorders(stock, 'cup', 0), { ok: false, error: 'unknown-sku' });
        assert.deepStrictEqual(mod.fulfilBackorders(stock, 'mug', 0), { ok: false, error: 'invalid-qty' });
        assert.deepStrictEqual(mod.fulfilBackorders(stock, 'mug', 2.5), { ok: false, error: 'invalid-qty' });`),
    ],
    hints: ['Before writing anything, find every place where the module builds an item object. Each one is a place where a new field could be lost.', 'One helper that reads `backordered` with a default of 0, and one that builds the next item (adding the `backordered` key only when the old item had it or the new count is above 0), can serve `reserve`, `release` and `fulfilBackorders` alike.', 'In `fulfilBackorders`, the number moved is the smaller of the backordered count and what is available after the delivery.'],
    explanation: 'The hard part is not the new arithmetic but the module\'s habit of rebuilding items from exactly three fields: any path left unchanged would silently erase a backorder. Routing every rebuild through one helper fixes that, and the same helper enforces the rule that items which never had a backorder look exactly as they did, so the existing callers\' results do not change by a single key.',
    skills: ['immutability', 'edge-cases'],
  }),
  quiz({
    slug: 'quiz-new-field-old-rows',
    difficulty: 2,
    prompt: 'Your feature adds `priority` to tasks. Forty thousand existing tasks have no such field, and an existing export job compares each task object against a stored snapshot. Which approach is least likely to break something?',
    options: [
      'Write `priority: "normal"` onto every task whenever it is loaded',
      'Read `priority` with a default and leave stored tasks untouched',
      'Throw an error for any task that has no `priority` yet',
      'Hide all tasks without a `priority` until someone edits them',
    ],
    answer: 1,
    hints: ['Which option changes nothing for code that does not know about the feature?'],
    explanation: 'Reading with a default makes old rows behave correctly without changing their shape, so the snapshot comparison and every other reader see exactly what they saw before. Writing the field on load changes objects as a side effect of reading them, throwing breaks every old task, and hiding them removes data from users.',
    skills: ['edge-cases'],
  }),
]);

export default module_(M, 'Working in the Existing Code', [orientFirst, featureInLegacy]);
