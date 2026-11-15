// Shared "generated change" base files for course 71. Each base is the CORRECT version of a change
// that was generated for a stated ask; hunt() variants reintroduce one plausible defect at a time.
import { code } from '../_lib.mjs';

// ---- A: orders list (pure JS) ----------------------------------------------------------------
export const ASK_ORDERS =
  "**The ask the code was generated for:** *Add `listOrders(orders, query, timeZone)`. An optional `query.status` filters. Newest first. `page` is 1-based (default 1); `pageSize` defaults to 20 and is capped at 100; a value that is not a positive integer falls back to its default. Return `{ items, page, pageSize, total, totalPages }`. Each item has `totalCents` (subtotal minus discount, never below 0; a missing or null discount means no discount) and `day`, the calendar day of `createdAt` in the shop's time zone.*";

export const ORDERS = code`
  // orders-list.js
  const MAX_PAGE_SIZE = 100;

  function toInt(value, fallback) {
    const n = Number(value);
    return Number.isInteger(n) && n > 0 ? n : fallback;
  }

  function orderTotal(order) {
    const discount = order.discountCents ?? 0;
    return Math.max(0, order.subtotalCents - discount);
  }

  function shopDay(iso, timeZone) {
    const format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    return format.format(new Date(iso));
  }

  function listOrders(orders, query = {}, timeZone = 'UTC') {
    const page = toInt(query.page, 1);
    const pageSize = Math.min(toInt(query.pageSize, 20), MAX_PAGE_SIZE);
    const matching = orders
      .filter((o) => query.status === undefined || o.status === query.status)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id - b.id);
    const start = (page - 1) * pageSize;
    const items = matching.slice(start, start + pageSize).map((o) => ({
      id: o.id,
      status: o.status,
      day: shopDay(o.createdAt, timeZone),
      totalCents: orderTotal(o),
    }));
    return {
      items,
      page,
      pageSize,
      total: matching.length,
      totalPages: Math.ceil(matching.length / pageSize),
    };
  }
`;

export const ORDERS_PRELUDE = `const DATA = [
  { id: 1, status: 'paid', createdAt: '2026-03-01T02:30:00Z', subtotalCents: 5000, discountCents: 500 },
  { id: 2, status: 'paid', createdAt: '2026-03-02T15:00:00Z', subtotalCents: 2000, discountCents: null },
  { id: 3, status: 'open', createdAt: '2026-03-03T09:00:00Z', subtotalCents: 1200 },
  { id: 4, status: 'paid', createdAt: '2026-03-04T18:45:00Z', subtotalCents: 800, discountCents: 0 },
  { id: 5, status: 'paid', createdAt: '2026-03-05T11:10:00Z', subtotalCents: 3000, discountCents: 3500 },
];
const TZ = 'America/New_York';
const ids = (r) => '[' + r.items.map((o) => o.id).join(',') + ']';`;

export const ORDERS_DATA_NOTE =
  '\n\n*Test data: five orders with ids 1 to 5, created on 1 to 5 March 2026 (id 5 is the newest). Order 1 was created at 02:30 UTC on 1 March; the shop is in New York. Order 3 has no `discountCents` field; order 5 has a discount larger than its subtotal.*';

// ---- B: notes repository (real node:sqlite) ----------------------------------------------------
export const ASK_NOTES =
  '**The ask the code was generated for:** *Write the data-access functions for notes. Every function receives the signed-in `user` (`{ id, orgId, role }`) and may only see or change notes of `user.orgId`. Use SQL placeholders for every value. `updateNote` returns 400 for a blank title and 404 for a note the caller cannot see. Only admins may delete. `importNotes` is all-or-nothing and must report a failure.*';

export const NOTES = code`
  // notes-repo.js: notes in a multi-tenant app. Every row belongs to one organisation.

  // Returns the note only if it belongs to the caller's organisation.
  function getNote(db, user, id) {
    const row = db.prepare('SELECT id, org_id, title, body FROM notes WHERE id = ? AND org_id = ?').get(id, user.orgId);
    return row ?? null;
  }

  // Case-insensitive title search inside the caller's organisation.
  function searchNotes(db, user, term) {
    return db
      .prepare('SELECT id, title FROM notes WHERE org_id = ? AND instr(lower(title), lower(?)) > 0 ORDER BY id')
      .all(user.orgId, term);
  }

  // Replaces title and body. 400 for a blank title, 404 when the note is not the caller's.
  function updateNote(db, user, id, patch) {
    if (typeof patch.title !== 'string' || patch.title.trim() === '') {
      return { ok: false, status: 400, error: 'title is required' };
    }
    const result = db
      .prepare('UPDATE notes SET title = ?, body = ? WHERE id = ? AND org_id = ?')
      .run(patch.title.trim(), patch.body ?? '', id, user.orgId);
    if (result.changes === 0) return { ok: false, status: 404, error: 'note not found' };
    return { ok: true, status: 200, note: getNote(db, user, id) };
  }

  // Admins only, and only inside their own organisation.
  function deleteNote(db, user, id) {
    if (user.role !== 'admin') return { ok: false, status: 403, error: 'admins only' };
    const result = db.prepare('DELETE FROM notes WHERE id = ? AND org_id = ?').run(id, user.orgId);
    return result.changes === 1 ? { ok: true, status: 204 } : { ok: false, status: 404, error: 'note not found' };
  }

  // All-or-nothing import. A failing row rolls everything back and is reported.
  function importNotes(db, user, rows) {
    const insert = db.prepare('INSERT INTO notes (org_id, title, body) VALUES (?, ?, ?)');
    db.exec('BEGIN');
    try {
      for (const row of rows) insert.run(user.orgId, row.title, row.body ?? '');
      db.exec('COMMIT');
      return { ok: true, imported: rows.length };
    } catch (error) {
      db.exec('ROLLBACK');
      return { ok: false, status: 400, error: 'import failed: ' + error.message };
    }
  }
`;

export const NOTES_PRELUDE = `const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec("CREATE TABLE notes (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '')");
db.exec("INSERT INTO notes (org_id, title, body) VALUES (1, 'Roadmap', 'q3 plan'), (1, 'Hiring plan', ''), (2, 'Salaries', 'confidential'), (2, 'Roadmap ideas', '')");
const ana = { id: 1, orgId: 1, role: 'member' };
const bo = { id: 2, orgId: 1, role: 'admin' };
const eve = { id: 3, orgId: 2, role: 'admin' };
const show = (v) => console.log(JSON.stringify(v));`;

export const NOTES_DATA_NOTE =
  '\n\n*Test data (real in-memory SQLite): notes 1 "Roadmap" and 2 "Hiring plan" belong to organisation 1; notes 3 "Salaries" and 4 "Roadmap ideas" belong to organisation 2. Ana is a member of organisation 1, Bo is an admin of organisation 1, Eve is an admin of organisation 2.*';
