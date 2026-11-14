// Step 12 is documentation, so these checks read files instead of calling the app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inWorkspace } from './_helpers.mjs';

const read = (name) => (fs.existsSync(inWorkspace(name)) ? fs.readFileSync(inWorkspace(name), 'utf8').replace(/\r\n/g, '\n') : '');
const design = read('DESIGN.md');
const readme = read('README.md');

/** Splits Markdown into { heading (lower case), body } sections at ## and ### headings. */
function sections(text) {
  const out = [];
  for (const line of text.split('\n')) {
    const heading = /^#{2,3}\s+(.+)$/.exec(line);
    if (heading) out.push({ heading: heading[1].trim().toLowerCase(), body: '' });
    else if (out.length) out[out.length - 1].body += `${line}\n`;
  }
  return out;
}
const words = (text) => text.replace(/```[\s\S]*?```/g, ' ').split(/\s+/).filter((word) => /\w/.test(word)).length;
const bullets = (text) => text.split('\n').filter((line) => /^\s*([-*]|\d+\.)\s+\S/.test(line)).length;

const SECTIONS = [
  ['context', 'what the service is for and who calls it'],
  ['data model', 'the tables and why on-hand is derived'],
  ['invariants', 'the rules that must always hold'],
  ['concurrency', 'which operations take the write lock, and why'],
  ['trade-offs', 'what you chose, what you did not, and why'],
];

function section(name) {
  const found = sections(design).find((candidate) => candidate.heading.includes(name) || (name === 'trade-offs' && /trade.?offs?|alternatives/.test(candidate.heading)));
  assert.ok(found, `DESIGN.md needs a "## ${name[0].toUpperCase()}${name.slice(1)}" section.`);
  return found;
}

test('DESIGN.md exists and fits on one page', () => {
  assert.ok(design.trim(), 'Add DESIGN.md: a one-page design document for the inventory API.');
  const count = words(design);
  assert.ok(count >= 250, `DESIGN.md has ${count} words. A useful one-page design doc has about 300 to 900: enough to explain the decisions, short enough to be read.`);
  assert.ok(count <= 1000, `DESIGN.md has ${count} words. One page means at most about 1000: cut detail that the code already says, keep the decisions.`);
});

test('DESIGN.md has the five sections of a design doc', () => {
  for (const [name, what] of SECTIONS) {
    const found = section(name);
    assert.ok(words(found.body) >= 25, `The ${name} section is too short to say anything (${words(found.body)} words). Explain ${what}.`);
  }
});

test('the invariants are listed as rules, and name the stock rules', () => {
  const { body } = section('invariants');
  assert.ok(bullets(body) >= 3, 'List at least three invariants, one per bullet: rules a reviewer could check the code against.');
  assert.match(body, /negative|below (zero|0)|never.*(less|fewer)|>= ?0/i, 'One invariant should say that on-hand never goes below zero.');
  assert.match(body, /reserv/i, 'One invariant should cover reservations (available = on-hand minus live holds).');
});

test('the design explains the ledger, the holds, the import, the lists, the outbox and the webhooks in their own terms', () => {
  for (const [pattern, what] of [
    [/append-only|never (updated|changed|deleted)/i, 'that the ledger is append-only'],
    [/expir/i, 'how reservations expire (the injected clock)'],
    [/idempotency|idempotent/i, 'how the CSV import uses its Idempotency-Key'],
    [/cursor|keyset/i, 'why the lists use cursors instead of OFFSET'],
    [/\bindex/i, 'which index the low-stock report relies on'],
    [/EXPLAIN/, 'how you verified the index with EXPLAIN QUERY PLAN'],
    [/outbox/i, 'why low-stock alerts go through an outbox written in the same transaction as the movement'],
    [/idempotency[- ]key/i, 'which idempotency key the supplier deduplicates alerts by (the worker delivers at least once)'],
    [/lease/i, 'how a worker claims a row with a lease, and what happens when a worker dies'],
    [/HMAC|signature/i, 'how supplier webhooks are verified (an HMAC signature over the raw body)'],
  ]) assert.match(design, pattern, `DESIGN.md does not explain ${what}.`);
  assert.match(section('concurrency').body, /BEGIN IMMEDIATE|write lock/i, 'The concurrency section should say which operations run in BEGIN IMMEDIATE transactions and why.');
});

test('the trade-offs name what you decided against', () => {
  const { body } = section('trade-offs');
  assert.ok(bullets(body) >= 2, 'List at least two trade-offs, one per bullet.');
  assert.match(body, /instead of|rather than|over |rejected|not chosen|considered|alternative|cost/i, 'A trade-off names the option you did not take and what this choice costs, for example "derived on-hand instead of a stored counter: reads cost a SUM, but the two can never disagree".');
});

test('README.md explains setup and lists every endpoint', () => {
  assert.ok(readme.trim() && !/You will replace this file/.test(readme), 'Replace the placeholder README.md.');
  assert.match(readme, /npm (run )?start/, 'Mention npm start.');
  assert.match(readme, /npm (run )?test/, 'Mention npm test.');
  assert.match(readme, /\bPORT\b/, 'Document the PORT environment variable.');
  assert.match(readme, /\bDATABASE_FILE\b/, 'Document the DATABASE_FILE environment variable.');
  const routes = ['GET /health', 'POST /products', 'GET /products', 'GET /products/:sku', 'POST /locations', 'GET /locations', 'POST /movements', 'GET /movements', 'GET /stock/:sku', 'POST /reservations', 'GET /reservations/:id', 'POST /reservations/:id/fulfil', 'DELETE /reservations/:id', 'POST /transfers', 'POST /imports/products', 'GET /reports/low-stock', 'GET /jobs/stats', 'POST /webhooks/supplier', 'GET /purchase-orders/:po'];
  for (const route of routes) assert.ok(readme.includes(route), `The README does not mention ${route}. Write routes as "METHOD /path".`);
  assert.match(readme, /DESIGN\.md/, 'Link to DESIGN.md from the README.');
});
