import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { t, rubric, ref, DB, USABLE, schema, S } from './_cc.mjs';

const M = 'booking-reservations';

const BOOK_SQL =
  'CREATE TABLE rooms(id TEXT PRIMARY KEY, hotel TEXT NOT NULL, capacity INTEGER NOT NULL CHECK(capacity > 0)); ' +
  "CREATE TABLE bookings(id INTEGER PRIMARY KEY AUTOINCREMENT, room_id TEXT NOT NULL REFERENCES rooms(id), guest TEXT NOT NULL, start_at INTEGER NOT NULL, end_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('held','confirmed','cancelled')), hold_expires_at INTEGER, CHECK(end_at > start_at), CHECK(status <> 'held' OR hold_expires_at IS NOT NULL)); " +
  'CREATE INDEX bookings_room_time ON bookings(room_id, start_at);';

const BOOK_DOC = code`
  \`\`\`sql
  CREATE TABLE rooms(id TEXT PRIMARY KEY, hotel TEXT NOT NULL,
    capacity INTEGER NOT NULL CHECK(capacity > 0));
  CREATE TABLE bookings(id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id TEXT NOT NULL REFERENCES rooms(id), guest TEXT NOT NULL,
    start_at INTEGER NOT NULL, end_at INTEGER NOT NULL,          -- UTC instants, [start, end)
    status TEXT NOT NULL DEFAULT 'confirmed'
      CHECK(status IN ('held','confirmed','cancelled')),
    hold_expires_at INTEGER,
    CHECK(end_at > start_at),
    CHECK(status <> 'held' OR hold_expires_at IS NOT NULL));
  CREATE INDEX bookings_room_time ON bookings(room_id, start_at);
  \`\`\`

  A booking is **active** at time \`now\` when \`status = 'confirmed'\`, or \`status = 'held' AND hold_expires_at > now\`.
`;

const SEED = "db.exec(\"INSERT INTO rooms VALUES ('r1', 'sea', 2), ('r2', 'sea', 2), ('r3', 'sea', 4), ('m1', 'city', 1)\");";
const BK = `${DB} ${schema(BOOK_SQL)} ${SEED}`;
const ADD =
  "const add = (room, guest, s, e, status = 'confirmed', exp = null) => Number(db.prepare('INSERT INTO bookings(room_id, guest, start_at, end_at, status, hold_expires_at) VALUES (?, ?, ?, ?, ?, ?)').run(room, guest, s, e, status, exp).lastInsertRowid);";

const NY = [
  { from: 0, offsetMinutes: -300 },
  { from: Date.UTC(2026, 2, 8, 7), offsetMinutes: -240 },
  { from: Date.UTC(2026, 10, 1, 6), offsetMinutes: -300 },
];

// ---------- Lesson 1 ----------

const overlap = lesson(
  'availability-overlap',
  'Availability and overlap in SQL',
  `
## What you already know

- **Dates, Time & Formatting**: *Date ranges & overlap* ("rangesOverlap", "countNights", "Find the free slots in a day", "Challenge: merge overlapping ranges") and "Display an instant in a region" from *Systems view: time at scale*. Those pure functions move into SQL here.
- **Advanced SQL & Data Modeling**: *Self-Joins & Anti-Joins*. "Which rooms are free?" is an anti-join (\`NOT EXISTS\`).
- **SQL & Data Modeling**: CHECK constraints and indexes.
- **E-commerce module** (this course): reserving scarce inventory atomically. A room-night is inventory with a time dimension.

## The system

A booking app for hotel rooms (the same design fits appointment slots, desks or rental cars).

**Functional:** search availability for a date range, hold a room while the guest pays, confirm, cancel, show stays in the hotel's local time.
**Non-functional:** **no double bookings**, ever. Searches are frequent and can be slightly stale; bookings must be checked against current data.

### Store ranges, not nights

One row per room-night is simple but large: 2,000 hotels x 100 rooms x 365 nights is 73 million rows per year before anything is booked. Storing each booking as a **half-open range** \`[start_at, end_at)\` of UTC instants keeps one row per stay. Half-open matters: a stay ending at 11:00 and another starting at 11:00 the same day do not overlap.

> These exercises run **real SQLite** (\`node:sqlite\`, in memory). The schema:

${BOOK_DOC}

### Worked example: the overlap query

\`\`\`js
const conflicts = db.prepare(
  'SELECT id FROM bookings WHERE room_id = ? AND start_at < ? AND ? < end_at ' +
  "AND (status = 'confirmed' OR (status = 'held' AND hold_expires_at > ?)) ORDER BY id"
).all(roomId, end, start, now);
\`\`\`

Line by line: two half-open ranges overlap exactly when each starts before the other ends: \`existing.start < new.end\` **and** \`new.start < existing.end\`. Note the parameter order: the new range's \`end\` is compared with \`start_at\`, and its \`start\` with \`end_at\`. Cancelled bookings and expired holds are ignored, so they never block a room. The index on \`(room_id, start_at)\` lets the database jump to one room's bookings instead of scanning the table.

### Time zones

Store **UTC instants**. A hotel's "check-in from 15:00" is local time; convert with the hotel's offset when booking and when displaying. Never store a local wall-clock time without its zone.

### Common mistakes

- Closed intervals (\`<=\`), which make back-to-back stays conflict.
- Swapping the parameters in the overlap test.
- Counting cancelled bookings or expired holds as occupied.
- Converting dates with the **server's** time zone instead of the hotel's.
`,
  [
    quiz({
      slug: 'quiz-half-open',
      prompt: 'Bookings are half-open ranges [start, end). Which condition says that existing booking a overlaps requested range b?',
      options: ['a.start < b.end AND b.start < a.end', 'a.start <= b.end AND b.start <= a.end', 'a.start = b.start OR a.end = b.end', 'a.start < b.start AND a.end > b.end'],
      answer: 0,
      hints: ['Back-to-back stays (one ends at 11:00, the next starts at 11:00) must not conflict.'],
      skills: ['date-math'],
      explanation:
        'Each range must start strictly before the other ends. With <= a checkout and a check-in at the same instant would conflict. The last option only detects containment and misses partial overlaps.',
    }),
    quiz({
      slug: 'quiz-room-nights',
      prompt: 'A chain has 2,000 hotels with 100 rooms each. If availability were stored as one row per room per night, about how many rows would one year need?',
      options: ['About 73 million', 'About 730,000', 'About 7.3 billion', 'About 200,000'],
      answer: 0,
      hints: ['2,000 x 100 x 365.'],
      skills: ['capacity-estimation'],
      explanation:
        '200,000 rooms x 365 nights = 73 million rows a year, mostly saying "free". Range rows grow with actual bookings instead. Per-night rows do have one advantage: a UNIQUE(room, night) constraint makes double booking impossible at the database level, which is why slot-based systems sometimes accept the size.',
    }),
    quiz({
      slug: 'quiz-store-utc',
      prompt: 'A guest in Tokyo books a New York hotel with check-in at 15:00 on 2026-07-01. What should the bookings table store?',
      options: [
        'The UTC instant of 15:00 New York time that day; the hotel record keeps its zone for display',
        'The string "2026-07-01 15:00" with no zone',
        "The instant of 15:00 in the guest's Tokyo time zone, since the guest is the person who books and pays",
        "The instant of 15:00 in the server's time zone",
      ],
      answer: 0,
      hints: ['Whose clock defines check-in?'],
      skills: ['timestamps'],
      explanation:
        'Check-in is defined by the hotel\'s local clock, so convert with the hotel\'s zone and store a UTC instant that sorts and compares correctly. Display converts back with the hotel\'s zone (or the viewer\'s, for "your stay starts in 3 hours"). A zoneless string is ambiguous, and the guest\'s or server\'s zone is simply the wrong clock.',
    }),
    outputEx({
      slug: 'output-overlap-query',
      prompt: 'This snippet runs real SQLite in memory. Predict exactly what it prints.',
      code: code`
        process.removeAllListeners('warning');
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE b(id INTEGER, s INTEGER, e INTEGER)');
        db.exec('INSERT INTO b VALUES (1, 10, 20), (2, 20, 30), (3, 25, 40)');
        const q = db.prepare('SELECT id FROM b WHERE s < ? AND ? < e ORDER BY id');
        for (const [s, e] of [[15, 20], [20, 25], [30, 35], [40, 50]]) {
          console.log(s + '-' + e, q.all(e, s).map((r) => r.id).join(',') || 'free');
        }
      `,
      difficulty: 2,
      hints: ['Ranges are half-open: [20, 30) does not overlap [15, 20).', 'The first parameter is the new end, the second the new start.'],
      skills: ['date-math'],
      explanation:
        '15-20 overlaps only booking 1 (booking 2 starts exactly at 20). 20-25 overlaps booking 2 but not 1 (which ends at 20) or 3 (which starts at 25). 30-35 overlaps only 3. 40-50 starts exactly when 3 ends, so it is free.',
    }),
    codeEx({
      slug: 'booking-schema',
      title: 'Create the booking schema',
      prompt:
        'Export `createBookingSchema(db)` that creates the tables and index exactly as documented (foreign keys are already on):\n\n' +
        BOOK_DOC +
        '\n\nThe tests check behavior: empty or inverted ranges, unknown statuses, holds without an expiry and unknown rooms must be rejected, and the index must exist.',
      starter: S('createBookingSchema(db)'),
      solution: code`
        export function createBookingSchema(db) {
          db.exec(
            'CREATE TABLE rooms(id TEXT PRIMARY KEY, hotel TEXT NOT NULL, capacity INTEGER NOT NULL CHECK(capacity > 0)); ' +
              'CREATE TABLE bookings(id INTEGER PRIMARY KEY AUTOINCREMENT, room_id TEXT NOT NULL REFERENCES rooms(id), ' +
              'guest TEXT NOT NULL, start_at INTEGER NOT NULL, end_at INTEGER NOT NULL, ' +
              "status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('held','confirmed','cancelled')), " +
              "hold_expires_at INTEGER, CHECK(end_at > start_at), CHECK(status <> 'held' OR hold_expires_at IS NOT NULL)); " +
              'CREATE INDEX bookings_room_time ON bookings(room_id, start_at);',
          );
        }
      `,
      tests: [
        t('accepts valid bookings', `${DB} assert.equal(typeof mod.createBookingSchema, 'function', 'export createBookingSchema'); mod.createBookingSchema(db); ${SEED} db.exec("INSERT INTO bookings(room_id, guest, start_at, end_at) VALUES ('r1', 'ana', 10, 20); INSERT INTO bookings(room_id, guest, start_at, end_at, status, hold_expires_at) VALUES ('r1', 'ben', 20, 30, 'held', 99)"); assert.equal(db.prepare('SELECT status FROM bookings WHERE id = 1').get().status, 'confirmed'); assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = 'bookings_room_time'").get(), 'index bookings_room_time');`),
        t('rejects invalid bookings', `${DB} mod.createBookingSchema(db); ${SEED} const ins = db.prepare('INSERT INTO bookings(room_id, guest, start_at, end_at, status, hold_expires_at) VALUES (?, ?, ?, ?, ?, ?)'); assert.throws(() => ins.run('r1', 'a', 10, 10, 'confirmed', null), /CHECK/); assert.throws(() => ins.run('r1', 'a', 20, 10, 'confirmed', null), /CHECK/); assert.throws(() => ins.run('r1', 'a', 10, 20, 'maybe', null), /CHECK/); assert.throws(() => ins.run('r1', 'a', 10, 20, 'held', null), /CHECK/); assert.throws(() => ins.run('zz', 'a', 10, 20, 'confirmed', null), /FOREIGN KEY/); assert.throws(() => db.exec("INSERT INTO rooms VALUES ('x', 'sea', 0)"), /CHECK/);`),
        t("cancelled rows need no expiry, guests are NOT NULL, room ids are unique, and the index covers (room_id, start_at)", `${DB} mod.createBookingSchema(db); db.exec("INSERT INTO rooms VALUES ('r1', 'sea', 2)"); assert.throws(() => db.exec("INSERT INTO rooms VALUES ('r1', 'city', 3)"), /UNIQUE|PRIMARY KEY/); const ins = db.prepare('INSERT INTO bookings(room_id, guest, start_at, end_at, status, hold_expires_at) VALUES (?, ?, ?, ?, ?, ?)'); ins.run('r1', 'a', 1, 2, 'cancelled', null); ins.run('r1', 'b', 1, 2, 'held', 5); assert.throws(() => ins.run('r1', null, 1, 2, 'confirmed', null), /NOT NULL/); assert.throws(() => db.exec("INSERT INTO bookings(room_id, guest, start_at) VALUES ('r1', 'c', 1)"), /NOT NULL/); assert.deepStrictEqual(db.prepare("SELECT name FROM pragma_index_info('bookings_room_time') ORDER BY seqno").all().map((r) => r.name), ['room_id', 'start_at']); assert.deepStrictEqual(plain(db.prepare('SELECT id FROM bookings ORDER BY id').all()), [{ id: 1 }, { id: 2 }]);`),
      ],
      hints: ['Table CHECK constraints go after the column list.', "status <> 'held' OR hold_expires_at IS NOT NULL encodes 'a hold must expire'."],
      skills: ['schema-design'],
      explanation:
        'The CHECKs make impossible bookings unrepresentable: zero-length or inverted stays, misspelled statuses, and holds that would block a room forever because nobody set an expiry. The composite index matches the hottest query (one room, by time).',
    }),
    codeEx({
      slug: 'find-conflicts',
      title: 'Find conflicting bookings',
      prompt:
        'The tests create the booking schema and seed rooms `r1`, `r2`, `r3` (hotel `sea`) and `m1` (hotel `city`).\n\n' +
        'Export `conflicts(db, { roomId, start, end, now })`: the ids (ascending) of **active** bookings for that room that overlap the half-open range `[start, end)`. Use one parameterized query.',
      starter: S('conflicts(db, { roomId, start, end, now })'),
      solution: code`
        export function conflicts(db, { roomId, start, end, now }) {
          return db
            .prepare(
              'SELECT id FROM bookings WHERE room_id = ? AND start_at < ? AND ? < end_at ' +
                "AND (status = 'confirmed' OR (status = 'held' AND hold_expires_at > ?)) ORDER BY id",
            )
            .all(roomId, end, start, now)
            .map((r) => r.id);
        }
      `,
      tests: [
        t('overlaps, boundaries and statuses', `${BK} ${ADD} assert.equal(typeof mod.conflicts, 'function', 'export conflicts'); const a = add('r1', 'ana', 10, 20); const b = add('r1', 'ben', 20, 30, 'held', 100); add('r1', 'cat', 12, 18, 'cancelled'); const d = add('r1', 'dan', 25, 40, 'held', 50); add('r2', 'eve', 10, 40); assert.deepStrictEqual(mod.conflicts(db, { roomId: 'r1', start: 15, end: 26, now: 0 }), [a, b, d]); assert.deepStrictEqual(mod.conflicts(db, { roomId: 'r1', start: 15, end: 26, now: 50 }), [a, b], 'expired hold ignored'); assert.deepStrictEqual(mod.conflicts(db, { roomId: 'r1', start: 0, end: 10, now: 0 }), []); assert.deepStrictEqual(mod.conflicts(db, { roomId: 'r1', start: 40, end: 50, now: 0 }), []); assert.deepStrictEqual(mod.conflicts(db, { roomId: 'r1', start: 11, end: 12, now: 0 }), [a]); assert.deepStrictEqual(mod.conflicts(db, { roomId: 'r1', start: 0, end: 100, now: 100 }), [a]); assert.deepStrictEqual(mod.conflicts(db, { roomId: "r1' OR '1'='1", start: 0, end: 100, now: 0 }), []);`),
        t("a hold expiring exactly at now stops counting, and other rooms never count", `${BK} ${ADD} const a = add('r3', 'ana', 0, 10, 'held', 7); add('r2', 'ben', 0, 10); assert.deepStrictEqual(mod.conflicts(db, { roomId: 'r3', start: 5, end: 6, now: 6 }), [a]); assert.deepStrictEqual(mod.conflicts(db, { roomId: 'r3', start: 5, end: 6, now: 7 }), []); assert.deepStrictEqual(mod.conflicts(db, { roomId: 'm1', start: 0, end: 100, now: 0 }), []);`),
        t("containment both ways overlaps, and ids come back ascending", `${BK} ${ADD} const inner = add('r1', 'b', 40, 50, 'held', 999); const outer = add('r1', 'a', 0, 100); assert.deepStrictEqual(mod.conflicts(db, { roomId: 'r1', start: 45, end: 46, now: 0 }), [inner, outer], 'ids ascending, not by start time'); assert.deepStrictEqual(mod.conflicts(db, { roomId: 'r1', start: 99, end: 200, now: 0 }), [outer]); assert.deepStrictEqual(mod.conflicts(db, { roomId: 'r1', start: 100, end: 200, now: 0 }), []);`),
      ],
      hints: ['start_at < newEnd AND newStart < end_at.', "Active: confirmed, or held with hold_expires_at > now."],
      skills: ['date-math', 'injection-defense'],
      explanation:
        'This query is the single source of truth for "is this room taken?". Holds expire by time rather than by a job, so a stale hold stops blocking the room the instant it expires, even if the cleanup job has not run.',
    }),
    codeEx({
      slug: 'free-rooms',
      title: 'Search free rooms with an anti-join',
      prompt:
        'The tests create the booking schema and seed rooms described above.\n\n' +
        'Export `freeRooms(db, { hotel, start, end, now, guests = 1 })`: ids (ascending) of rooms in that hotel with `capacity >= guests` and **no** active booking overlapping `[start, end)`. Use `NOT EXISTS`.',
      starter: S('freeRooms(db, { hotel, start, end, now, guests = 1 })'),
      solution: code`
        export function freeRooms(db, { hotel, start, end, now, guests = 1 }) {
          return db
            .prepare(
              'SELECT r.id FROM rooms r WHERE r.hotel = ? AND r.capacity >= ? AND NOT EXISTS (' +
                'SELECT 1 FROM bookings b WHERE b.room_id = r.id AND b.start_at < ? AND ? < b.end_at ' +
                "AND (b.status = 'confirmed' OR (b.status = 'held' AND b.hold_expires_at > ?))) ORDER BY r.id",
            )
            .all(hotel, guests, end, start, now)
            .map((r) => r.id);
        }
      `,
      tests: [
        t('filters by hotel, capacity and availability', `${BK} ${ADD} assert.equal(typeof mod.freeRooms, 'function', 'export freeRooms'); add('r1', 'ana', 10, 20); add('r2', 'ben', 0, 12, 'held', 30); add('r3', 'cat', 10, 20, 'cancelled'); assert.deepStrictEqual(mod.freeRooms(db, { hotel: 'sea', start: 11, end: 15, now: 0 }), ['r3']); assert.deepStrictEqual(mod.freeRooms(db, { hotel: 'sea', start: 11, end: 15, now: 30 }), ['r2', 'r3']); assert.deepStrictEqual(mod.freeRooms(db, { hotel: 'sea', start: 20, end: 25, now: 0 }), ['r1', 'r2', 'r3']); assert.deepStrictEqual(mod.freeRooms(db, { hotel: 'sea', start: 20, end: 25, now: 0, guests: 3 }), ['r3']); assert.deepStrictEqual(mod.freeRooms(db, { hotel: 'city', start: 0, end: 5, now: 0 }), ['m1']); assert.deepStrictEqual(mod.freeRooms(db, { hotel: 'nowhere', start: 0, end: 5, now: 0 }), []);`),
        t("capacity is inclusive and the hotel must match", `${BK} assert.deepStrictEqual(mod.freeRooms(db, { hotel: 'sea', start: 0, end: 5, now: 0, guests: 2 }), ['r1', 'r2', 'r3']); assert.deepStrictEqual(mod.freeRooms(db, { hotel: 'sea', start: 0, end: 5, now: 0, guests: 4 }), ['r3']); assert.deepStrictEqual(mod.freeRooms(db, { hotel: 'sea', start: 0, end: 5, now: 0, guests: 5 }), []); assert.deepStrictEqual(mod.freeRooms(db, { hotel: 'city', start: 0, end: 5, now: 0, guests: 2 }), []);`),
        t("back-to-back bookings leave a gap free, and a hold blocks until its expiry", `${BK} ${ADD} add('r1', 'a', 0, 10); add('r1', 'b', 20, 30); add('r2', 'c', 0, 30, 'held', 5); add('r3', 'd', 5, 25); assert.deepStrictEqual(mod.freeRooms(db, { hotel: 'sea', start: 10, end: 20, now: 5 }), ['r1', 'r2']); assert.deepStrictEqual(mod.freeRooms(db, { hotel: 'sea', start: 10, end: 20, now: 4 }), ['r1']);`),
      ],
      hints: ['SELECT rooms WHERE NOT EXISTS (an active overlapping booking for that room).', 'Remember the capacity filter.'],
      skills: ['sql-joins', 'date-math'],
      explanation:
        'The anti-join from Advanced SQL answers "rooms with no conflicting booking" in one query that the index can serve per room. Search results are advisory: between search and booking someone else may take the room, which is why booking re-checks inside a transaction.',
    }),
    codeEx({
      slug: 'book-room',
      title: 'Book a room without double booking',
      prompt:
        'The tests create the booking schema and seed rooms described above.\n\n' +
        'Export `bookRoom(db, { roomId, guest, start, end, now })`:\n' +
        "- throw `Error('invalid range')` unless `start` and `end` are integers with `end > start`;\n" +
        "- in one transaction: throw `Error('unknown room')` if the room does not exist and `Error('conflict')` if any active booking overlaps; otherwise insert a `confirmed` booking;\n" +
        '- roll back on error. Return the new booking id as a number.\n\n' +
        'SQLite serializes writers, so check-and-insert inside one transaction is safe here; the next lesson looks at databases where it is not.',
      starter: S('bookRoom(db, { roomId, guest, start, end, now })'),
      solution: code`
        export function bookRoom(db, { roomId, guest, start, end, now }) {
          if (!Number.isInteger(start) || !Number.isInteger(end) || end <= start) throw new Error('invalid range');
          db.exec('BEGIN IMMEDIATE');
          try {
            if (!db.prepare('SELECT 1 FROM rooms WHERE id = ?').get(roomId)) throw new Error('unknown room');
            const clash = db
              .prepare("SELECT 1 FROM bookings WHERE room_id = ? AND start_at < ? AND ? < end_at AND (status = 'confirmed' OR (status = 'held' AND hold_expires_at > ?))")
              .get(roomId, end, start, now);
            if (clash) throw new Error('conflict');
            const r = db.prepare('INSERT INTO bookings(room_id, guest, start_at, end_at) VALUES (?, ?, ?, ?)').run(roomId, guest, start, end);
            db.exec('COMMIT');
            return Number(r.lastInsertRowid);
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('books free ranges, back to back', `${BK} assert.equal(typeof mod.bookRoom, 'function', 'export bookRoom'); const a = mod.bookRoom(db, { roomId: 'r1', guest: 'ana', start: 10, end: 20, now: 0 }); assert.equal(typeof a, 'number'); const b = mod.bookRoom(db, { roomId: 'r1', guest: 'ben', start: 20, end: 30, now: 0 }); assert.ok(b > a); assert.deepStrictEqual(plain(db.prepare('SELECT guest, start_at, end_at, status FROM bookings ORDER BY id').all()), [{ guest: 'ana', start_at: 10, end_at: 20, status: 'confirmed' }, { guest: 'ben', start_at: 20, end_at: 30, status: 'confirmed' }]);`),
        t('refuses conflicts and bad input', `${BK} ${ADD} add('r1', 'ana', 10, 20); add('r2', 'old', 10, 20, 'held', 5); assert.throws(() => mod.bookRoom(db, { roomId: 'r1', guest: 'x', start: 19, end: 21, now: 0 }), /conflict/); assert.throws(() => mod.bookRoom(db, { roomId: 'r1', guest: 'x', start: 5, end: 25, now: 0 }), /conflict/); assert.throws(() => mod.bookRoom(db, { roomId: 'zz', guest: 'x', start: 1, end: 2, now: 0 }), /unknown room/); for (const [s, e] of [[5, 5], [6, 5], [1.5, 3], ['1', 3]]) assert.throws(() => mod.bookRoom(db, { roomId: 'r1', guest: 'x', start: s, end: e, now: 0 }), /invalid range/); ${USABLE} assert.equal(count('bookings'), 2); mod.bookRoom(db, { roomId: 'r2', guest: 'y', start: 10, end: 20, now: 5 }); assert.equal(count('bookings', "room_id = 'r2' AND status = 'confirmed'"), 1, 'an expired hold does not block');`),
        t("a live hold blocks, a cancelled booking does not, and the stored rows are exact", `${BK} ${ADD} add('r1', 'h', 10, 20, 'held', 50); add('r2', 'c', 10, 20, 'cancelled'); assert.throws(() => mod.bookRoom(db, { roomId: 'r1', guest: 'x', start: 15, end: 16, now: 49 }), /conflict/); db.exec('BEGIN'); db.exec('ROLLBACK'); const id = mod.bookRoom(db, { roomId: 'r1', guest: 'x', start: 15, end: 16, now: 50 }); const id2 = mod.bookRoom(db, { roomId: 'r2', guest: 'y', start: 10, end: 20, now: 0 }); assert.deepStrictEqual(plain(db.prepare('SELECT id, room_id, guest, start_at, end_at, status, hold_expires_at FROM bookings WHERE id IN (?, ?) ORDER BY id').all(id, id2)), [{ id, room_id: 'r1', guest: 'x', start_at: 15, end_at: 16, status: 'confirmed', hold_expires_at: null }, { id: id2, room_id: 'r2', guest: 'y', start_at: 10, end_at: 20, status: 'confirmed', hold_expires_at: null }]);`),
      ],
      hints: ['Validate the range before opening the transaction.', 'Reuse the overlap condition from the conflicts exercise.', 'Wrap lastInsertRowid in Number() so callers always get a plain number.'],
      skills: ['sql-transactions', 'date-math'],
      explanation:
        'Check and insert happen in one transaction. BEGIN IMMEDIATE takes SQLite\'s write lock up front, so no other writer can insert a booking between the check and the insert. On Postgres at READ COMMITTED this pattern still races; you need SERIALIZABLE, a row lock on the room, or an exclusion constraint (next lesson).',
    }),
    fnEx({
      slug: 'stay-instants',
      title: 'Hotel-local stay to UTC instants',
      prompt: code`
        Export \`stayInstants(checkIn, checkOut, offsetMinutes)\`: \`checkIn\`/\`checkOut\` are \`'YYYY-MM-DD'\` dates in the hotel's local calendar, and \`offsetMinutes\` is the hotel's UTC offset on those dates (New York in winter is \`-300\`).
        Check-in is 15:00 local and check-out is 11:00 local. Return \`{ start, end }\` as UTC epoch milliseconds, or \`null\` if either date is malformed or not a real calendar date, or if check-out is not after check-in.
      `,
      fn: 'stayInstants',
      cases: [
        { args: ['2026-07-01', '2026-07-03', 120], expect: { start: Date.UTC(2026, 6, 1, 13), end: Date.UTC(2026, 6, 3, 9) } },
        { args: ['2026-12-30', '2027-01-02', -300], expect: { start: Date.UTC(2026, 11, 30, 20), end: Date.UTC(2027, 0, 2, 16) } },
        { args: ['2026-03-01', '2026-03-02', 330], expect: { start: Date.UTC(2026, 2, 1, 9, 30), end: Date.UTC(2026, 2, 2, 5, 30) } },
        { args: ['2026-07-03', '2026-07-03', 0], expect: null },
        { args: ['2026-07-04', '2026-07-03', 0], expect: null },
        { args: ['2026-02-30', '2026-03-02', 0], expect: null },
        { args: ['7/1/2026', '2026-07-03', 0], expect: null },
      ],
      starter: S('stayInstants(checkIn, checkOut, offsetMinutes)'),
      solution: code`
        function parseDay(s) {
          const m = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(s);
          if (!m) return null;
          const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
          const ms = Date.UTC(y, mo - 1, d);
          const back = new Date(ms);
          if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
          return ms;
        }
        export function stayInstants(checkIn, checkOut, offsetMinutes) {
          const a = parseDay(checkIn);
          const b = parseDay(checkOut);
          if (a === null || b === null || b <= a) return null;
          const HOUR = 3600000;
          const shift = offsetMinutes * 60000;
          return { start: a + 15 * HOUR - shift, end: b + 11 * HOUR - shift };
        }
      `,
      hints: ['Date.UTC(y, m - 1, d) gives local midnight as if it were UTC.', 'Local time = UTC + offset, so UTC = local - offset.', 'Round-trip the date to reject 2026-02-30.'],
      skills: ['date-math', 'timestamps'],
      explanation:
        'The hotel\'s calendar defines the stay, so build the local wall-clock time and subtract the hotel\'s offset to get UTC. A real system looks the offset up from the hotel\'s IANA zone (offsets change with daylight saving), which is the next lesson\'s transition table.',
    }),
    fnEx({
      slug: 'free-slots',
      title: 'Free appointment slots',
      prompt: code`
        Appointment booking uses fixed slots. Restating "Find the free slots in a day" from Dates, Time & Formatting: export \`freeSlots(dayStart, dayEnd, slotMs, busy)\` returning the start times of every slot \`[s, s + slotMs)\` with \`s = dayStart + k * slotMs\` and \`s + slotMs <= dayEnd\` that does not overlap any half-open \`busy\` range \`{ start, end }\`.
      `,
      fn: 'freeSlots',
      cases: [
        { args: [0, 100, 25, [{ start: 30, end: 40 }]], expect: [0, 50, 75] },
        { args: [0, 100, 25, [{ start: 25, end: 50 }]], expect: [0, 50, 75] },
        { args: [0, 90, 30, []], expect: [0, 30, 60] },
        { args: [0, 100, 30, []], expect: [0, 30, 60] },
        { args: [100, 200, 50, [{ start: 0, end: 120 }, { start: 190, end: 300 }]], expect: [] },
        { args: [0, 60, 20, [{ start: 20, end: 20 }]], expect: [0, 20, 40] },
      ],
      starter: S('freeSlots(dayStart, dayEnd, slotMs, busy)'),
      solution: code`
        export function freeSlots(dayStart, dayEnd, slotMs, busy) {
          const out = [];
          for (let s = dayStart; s + slotMs <= dayEnd; s += slotMs) {
            const e = s + slotMs;
            if (!busy.some((b) => b.start < e && s < b.end)) out.push(s);
          }
          return out;
        }
      `,
      hints: ['Loop s from dayStart while s + slotMs <= dayEnd.', 'Use the half-open overlap test against every busy range.'],
      skills: ['date-math'],
      explanation:
        'Slots are a grid aligned to the day start, and a slot is free when no busy range overlaps it. The last case shows a zero-length busy range overlapping nothing, which the half-open test handles without special cases.',
    }),
    fnEx({
      slug: 'format-local',
      title: 'Show an instant in the hotel\'s time',
      prompt: code`
        Export \`formatLocal(ms, offsetMinutes)\` returning \`'YYYY-MM-DD HH:mm'\` for the UTC instant \`ms\` shown at the given UTC offset (zero-padded, 24-hour clock).
      `,
      fn: 'formatLocal',
      cases: [
        { args: [Date.UTC(2026, 6, 1, 13), 120], expect: '2026-07-01 15:00' },
        { args: [Date.UTC(2026, 11, 31, 23, 30), 60], expect: '2027-01-01 00:30' },
        { args: [Date.UTC(2026, 0, 1, 2, 5), -300], expect: '2025-12-31 21:05' },
        { args: [Date.UTC(2026, 2, 1, 9, 30), 330], expect: '2026-03-01 15:00' },
      ],
      starter: S('formatLocal(ms, offsetMinutes)'),
      solution: code`
        export function formatLocal(ms, offsetMinutes) {
          const d = new Date(ms + offsetMinutes * 60000);
          const p = (n) => String(n).padStart(2, '0');
          return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
        }
      `,
      hints: ['Shift the instant by the offset, then read the UTC getters.', 'padStart(2, "0") for every field.'],
      skills: ['timestamps'],
      explanation:
        'Shifting by the offset and reading UTC fields avoids the server\'s own time zone entirely, which is the usual source of "works on my laptop" date bugs. The second and third cases cross a year boundary in each direction.',
    }),
    codeEx({
      slug: 'occupancy',
      title: 'Occupancy for a range',
      prompt:
        'The tests create the booking schema and seed rooms described above.\n\n' +
        'Export `occupancy(db, { hotel, start, end, now })` returning `{ booked, total }`: `total` is the number of rooms in the hotel and `booked` the number of **distinct** rooms with at least one active booking overlapping `[start, end)`. Use SQL aggregation.',
      starter: S('occupancy(db, { hotel, start, end, now })'),
      solution: code`
        export function occupancy(db, { hotel, start, end, now }) {
          const total = db.prepare('SELECT COUNT(*) AS n FROM rooms WHERE hotel = ?').get(hotel).n;
          const booked = db
            .prepare(
              'SELECT COUNT(DISTINCT b.room_id) AS n FROM bookings b JOIN rooms r ON r.id = b.room_id ' +
                "WHERE r.hotel = ? AND b.start_at < ? AND ? < b.end_at AND (b.status = 'confirmed' OR (b.status = 'held' AND b.hold_expires_at > ?))",
            )
            .get(hotel, end, start, now).n;
          return { booked, total };
        }
      `,
      tests: [
        t('counts distinct occupied rooms', `${BK} ${ADD} assert.equal(typeof mod.occupancy, 'function', 'export occupancy'); add('r1', 'a', 0, 10); add('r1', 'b', 10, 20); add('r2', 'c', 5, 15, 'held', 50); add('r3', 'd', 0, 30, 'cancelled'); add('m1', 'e', 0, 30); assert.deepStrictEqual(mod.occupancy(db, { hotel: 'sea', start: 0, end: 20, now: 0 }), { booked: 2, total: 3 }); assert.deepStrictEqual(mod.occupancy(db, { hotel: 'sea', start: 0, end: 20, now: 50 }), { booked: 1, total: 3 }); assert.deepStrictEqual(mod.occupancy(db, { hotel: 'sea', start: 20, end: 30, now: 0 }), { booked: 0, total: 3 }); assert.deepStrictEqual(mod.occupancy(db, { hotel: 'city', start: 0, end: 1, now: 0 }), { booked: 1, total: 1 });`),
        t("several bookings in one room count once; an unknown hotel is 0 of 0", `${BK} ${ADD} add('r3', 'a', 0, 5); add('r3', 'b', 5, 10); add('r3', 'c', 7, 9, 'held', 100); assert.deepStrictEqual(mod.occupancy(db, { hotel: 'sea', start: 0, end: 10, now: 0 }), { booked: 1, total: 3 }); assert.deepStrictEqual(mod.occupancy(db, { hotel: 'nowhere', start: 0, end: 10, now: 0 }), { booked: 0, total: 0 });`),
        t("a new room raises the total and other hotels never count", `${BK} ${ADD} db.exec("INSERT INTO rooms VALUES ('m2', 'city', 2)"); add('m1', 'a', 0, 10); add('r1', 'b', 0, 10); add('m2', 'c', 10, 20); assert.deepStrictEqual(mod.occupancy(db, { hotel: 'city', start: 0, end: 10, now: 0 }), { booked: 1, total: 2 }); assert.deepStrictEqual(mod.occupancy(db, { hotel: 'city', start: 5, end: 15, now: 0 }), { booked: 2, total: 2 });`),
      ],
      hints: ['COUNT(DISTINCT room_id) so two bookings of one room count once.', 'JOIN rooms to filter by hotel.'],
      skills: ['sql-aggregation', 'sql-joins'],
      explanation:
        'Revenue managers watch occupancy to set prices. COUNT(DISTINCT) matters because a room with two short stays in the range is still one room. A dashboard running this for every hotel every minute is a candidate for a summary table (the reporting module).',
    }),
    fnEx({
      slug: 'double-bookings',
      title: 'Audit for double bookings',
      prompt: code`
        An invariant check for the nightly audit job. Export \`doubleBookings(bookings)\` where each booking is \`{ id, room, start, end, status }\`. Return every pair \`[a, b]\` (ids, \`a < b\`) of bookings for the **same room**, neither \`'cancelled'\`, whose half-open ranges overlap. Sort pairs by \`a\`, then \`b\`.
      `,
      fn: 'doubleBookings',
      cases: [
        {
          args: [[
            { id: 1, room: 'r1', start: 10, end: 20, status: 'confirmed' },
            { id: 2, room: 'r1', start: 15, end: 25, status: 'confirmed' },
            { id: 3, room: 'r1', start: 20, end: 30, status: 'held' },
            { id: 4, room: 'r2', start: 10, end: 20, status: 'confirmed' },
            { id: 5, room: 'r1', start: 0, end: 50, status: 'cancelled' },
          ]],
          expect: [[1, 2], [2, 3]],
        },
        { args: [[{ id: 9, room: 'x', start: 0, end: 10, status: 'confirmed' }, { id: 3, room: 'x', start: 5, end: 6, status: 'confirmed' }]], expect: [[3, 9]] },
        { args: [[{ id: 1, room: 'x', start: 0, end: 10, status: 'confirmed' }, { id: 2, room: 'x', start: 10, end: 20, status: 'confirmed' }]], expect: [] },
        { args: [[]], expect: [] },
      ],
      starter: S('doubleBookings(bookings)'),
      solution: code`
        export function doubleBookings(bookings) {
          const live = bookings.filter((b) => b.status !== 'cancelled');
          const pairs = [];
          for (let i = 0; i < live.length; i++)
            for (let j = i + 1; j < live.length; j++) {
              const x = live[i];
              const y = live[j];
              if (x.room === y.room && x.start < y.end && y.start < x.end) pairs.push(x.id < y.id ? [x.id, y.id] : [y.id, x.id]);
            }
          return pairs.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
        }
      `,
      hints: ['Compare every pair of non-cancelled bookings in the same room.', 'Order each pair so the smaller id comes first, then sort.'],
      skills: ['consistency', 'data-transformation'],
      explanation:
        'Like the trial balance in the payments ledger, an audit that should always return [] catches bugs that bypass the booking path (an admin import, a migration). For large tables you would group by room and sort by start so each booking is compared only with its neighbours.',
    }),
  ],
);

// ---------- Lesson 2 ----------

const holds = lesson(
  'holds-and-races',
  'Temporary holds, races and time zones',
  `
## What you already know

- **E-commerce module** (this course): reservations with \`expires_at\` and a sweeper; compare-and-set status changes.
- **Lesson 1**: the active-booking rule (\`confirmed\`, or \`held\` with \`hold_expires_at > now\`).
- **Dates, Time & Formatting**: "Display an instant in a region" and "Leases with a clock-skew margin" in *Systems view: time at scale*. A hold is a lease on a room.
- **Advanced SQL & Data Modeling**: UNIQUE constraints and \`INSERT\` conflicts.

## Holds

Payment takes minutes, so the flow is **hold -> pay -> confirm**. A hold blocks the room for a few minutes; if payment does not complete, the hold expires and the room frees itself. Because "active" is defined by \`hold_expires_at > now\`, an expired hold stops blocking immediately; a cleanup job (\`expireHolds\`) only tidies the status column.

### The double-booking race

Two guests request overlapping stays at the same moment. If both run "check for conflicts" before either inserts, both see a free room. Defenses, from strongest to weakest:

1. **Let the database enforce it.** Fixed slots: \`PRIMARY KEY(resource, slot_start)\` makes the second insert fail. Ranges on Postgres: an exclusion constraint (\`EXCLUDE USING gist (room_id WITH =, tstzrange(start_at, end_at) WITH &&)\`).
2. **Serialize writers** for that room: SQLite's single writer with \`BEGIN IMMEDIATE\`, \`SELECT ... FOR UPDATE\` on the room row, or SERIALIZABLE isolation.
3. Application-level locks. Easy to get wrong across several servers.

### Worked example: slots enforced by a key

\`\`\`js
db.exec('CREATE TABLE slot_bookings(resource TEXT NOT NULL, slot_start INTEGER NOT NULL, guest TEXT NOT NULL, PRIMARY KEY(resource, slot_start))');
try {
  db.prepare('INSERT INTO slot_bookings VALUES (?, ?, ?)').run('dr-lee', 900, 'ana');
} catch (err) {
  if (!/UNIQUE|PRIMARY/.test(err.message)) throw err;   // someone else got it
}
\`\`\`

Line by line: the primary key says one booking per resource per slot. Whoever inserts second gets a constraint error, regardless of how the requests interleave in application code. Only the specific constraint error means "taken"; anything else is rethrown.

### Daylight saving time

An offset is not a time zone. New York is UTC-5 in winter and UTC-4 in summer, and the switch moves wall clocks: 02:30 on the spring-forward night never happens, and 01:30 on the fall-back night happens twice. Real systems use the IANA zone database; here a **transition table** \`[{ from, offsetMinutes }]\` simulates it deterministically.

### Common mistakes

- Treating an expired hold as occupied until a job runs (rooms look sold out).
- Confirming a hold after it expired, when someone else may already have the room.
- Catching every database error as "slot taken".
- Hard-coding one UTC offset per hotel.
`,
  [
    quiz({
      slug: 'quiz-why-holds',
      prompt: 'Why does a booking flow place a short hold before payment instead of confirming immediately or not reserving at all?',
      options: [
        'Payment takes minutes; a hold stops someone else taking the room meanwhile, and expires by itself if payment never completes',
        'Holds make the database faster',
        'Payment providers require holds',
        'Holds remove the need to check for overlaps',
      ],
      answer: 0,
      hints: ['What happens if two guests reach the payment page for the last room?'],
      skills: ['system-design'],
      explanation:
        'Without a hold, two guests can pay for the same room and one must be refunded. Confirming before payment lets unpaid bookings block rooms forever. A hold is a lease: exclusive, but time-limited, so abandoned checkouts release the room automatically.',
    }),
    outputEx({
      slug: 'output-booking-race',
      code: code`
        const overlaps = (x, y) => x.s < y.e && y.s < x.e;
        const requests = [{ id: 'A', s: 10, e: 20 }, { id: 'B', s: 15, e: 25 }];
        const naive = [];
        const checks = requests.map((r) => naive.some((b) => overlaps(b, r)));
        requests.forEach((r, i) => { if (!checks[i]) naive.push(r); });
        console.log('naive:', naive.map((b) => b.id).join(','));
        const serial = [];
        for (const r of requests) if (!serial.some((b) => overlaps(b, r))) serial.push(r);
        console.log('serialized:', serial.map((b) => b.id).join(','));
      `,
      hints: ['In the naive run, both checks happen before any insert.'],
      skills: ['consistency'],
      explanation:
        'Both naive checks run against an empty list, so both requests are inserted and the room is double booked. Serialized, B checks after A was inserted and is refused. This interleaving is exactly what happens with two servers and check-then-insert at READ COMMITTED.',
    }),
    fnEx({
      slug: 'hold-deadline',
      title: 'When should a hold expire?',
      prompt: code`
        Export \`holdDeadline(now, holdMs, startAt, minLeadMs)\`: a hold normally lasts \`holdMs\`, but it must expire at least \`minLeadMs\` before the stay starts (so the room can still be resold). Return \`min(now + holdMs, startAt - minLeadMs)\`, or \`null\` if that deadline is not after \`now\` (too late to hold; the guest must pay immediately).
      `,
      fn: 'holdDeadline',
      cases: [
        { args: [0, 600, 100000, 3600], expect: 600 },
        { args: [0, 600, 4000, 3600], expect: 400 },
        { args: [1000, 600, 4600, 3600], expect: null },
        { args: [1000, 600, 4000, 3600], expect: null },
        { args: [50, 10, 1000, 0], expect: 60 },
      ],
      starter: S('holdDeadline(now, holdMs, startAt, minLeadMs)'),
      solution: code`
        export function holdDeadline(now, holdMs, startAt, minLeadMs) {
          const deadline = Math.min(now + holdMs, startAt - minLeadMs);
          return deadline > now ? deadline : null;
        }
      `,
      hints: ['Take the earlier of the two deadlines.', 'A deadline equal to now is already expired.'],
      skills: ['date-math'],
      explanation:
        'Holds are leases, and leases need policy at the edges: a 15-minute hold on a room that starts in 10 minutes would block a walk-in guest. Returning null forces the caller into a different flow instead of creating a hold that is born expired.',
    }),
    codeEx({
      slug: 'place-hold',
      title: 'Place a hold',
      prompt:
        'The tests create the booking schema and seed rooms from lesson 1.\n\n' +
        'Export `placeHold(db, { roomId, guest, start, end, now, holdMs })`:\n' +
        "- throw `Error('invalid range')` unless `start`/`end` are integers with `end > start`;\n" +
        "- in one transaction: throw `Error('unknown room')` or `Error('conflict')` (any active overlapping booking, including other live holds); otherwise insert a booking with `status 'held'` and `hold_expires_at = now + holdMs`;\n" +
        '- roll back on error. Return `{ id, expiresAt }` (id as a number).',
      starter: S('placeHold(db, { roomId, guest, start, end, now, holdMs })'),
      solution: code`
        export function placeHold(db, { roomId, guest, start, end, now, holdMs }) {
          if (!Number.isInteger(start) || !Number.isInteger(end) || end <= start) throw new Error('invalid range');
          db.exec('BEGIN IMMEDIATE');
          try {
            if (!db.prepare('SELECT 1 FROM rooms WHERE id = ?').get(roomId)) throw new Error('unknown room');
            const clash = db
              .prepare("SELECT 1 FROM bookings WHERE room_id = ? AND start_at < ? AND ? < end_at AND (status = 'confirmed' OR (status = 'held' AND hold_expires_at > ?))")
              .get(roomId, end, start, now);
            if (clash) throw new Error('conflict');
            const expiresAt = now + holdMs;
            const r = db
              .prepare("INSERT INTO bookings(room_id, guest, start_at, end_at, status, hold_expires_at) VALUES (?, ?, ?, ?, 'held', ?)")
              .run(roomId, guest, start, end, expiresAt);
            db.exec('COMMIT');
            return { id: Number(r.lastInsertRowid), expiresAt };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('holds block until they expire', `${BK} assert.equal(typeof mod.placeHold, 'function', 'export placeHold'); const h = mod.placeHold(db, { roomId: 'r1', guest: 'ana', start: 100, end: 200, now: 0, holdMs: 50 }); assert.deepStrictEqual(h, { id: 1, expiresAt: 50 }); assert.throws(() => mod.placeHold(db, { roomId: 'r1', guest: 'ben', start: 150, end: 250, now: 49, holdMs: 50 }), /conflict/); assert.deepStrictEqual(mod.placeHold(db, { roomId: 'r1', guest: 'ben', start: 150, end: 250, now: 50, holdMs: 50 }), { id: 2, expiresAt: 100 }); assert.deepStrictEqual(plain(db.prepare('SELECT guest, status, hold_expires_at FROM bookings WHERE id = 2').get()), { guest: 'ben', status: 'held', hold_expires_at: 100 });`),
        t('validation and confirmed conflicts', `${BK} ${ADD} add('r2', 'x', 0, 100); assert.throws(() => mod.placeHold(db, { roomId: 'r2', guest: 'a', start: 50, end: 60, now: 0, holdMs: 5 }), /conflict/); assert.throws(() => mod.placeHold(db, { roomId: 'zz', guest: 'a', start: 1, end: 2, now: 0, holdMs: 5 }), /unknown room/); assert.throws(() => mod.placeHold(db, { roomId: 'r2', guest: 'a', start: 2, end: 1, now: 0, holdMs: 5 }), /invalid range/); ${USABLE} assert.equal(count('bookings'), 1);`),
        t("the hold expiry comes from now + holdMs and other rooms are independent", `${BK} ${ADD} add('r1', 'x', 0, 100); const h = mod.placeHold(db, { roomId: 'r2', guest: 'a', start: 50, end: 60, now: 1000, holdMs: 300 }); assert.deepStrictEqual(h, { id: 2, expiresAt: 1300 }); assert.throws(() => mod.placeHold(db, { roomId: 'r2', guest: 'b', start: 59, end: 70, now: 1299, holdMs: 1 }), /conflict/); assert.throws(() => mod.placeHold(db, { roomId: 'r2', guest: 'b', start: 1.5, end: 3, now: 0, holdMs: 1 }), /invalid range/); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.deepStrictEqual(plain(db.prepare('SELECT room_id, status, hold_expires_at FROM bookings ORDER BY id').all()), [{ room_id: 'r1', status: 'confirmed', hold_expires_at: null }, { room_id: 'r2', status: 'held', hold_expires_at: 1300 }]);`),
      ],
      hints: ['Same shape as bookRoom, with a held status and an expiry.', 'Other live holds count as conflicts; expired ones do not.'],
      skills: ['sql-transactions', 'date-math'],
      explanation:
        'A hold is just a booking row with a deadline. Because the active rule checks hold_expires_at > now, the second guest can take the room at exactly the instant the first hold expires, without waiting for any cleanup job.',
    }),
    codeEx({
      slug: 'confirm-hold',
      title: 'Confirm a hold before it expires',
      prompt:
        'The tests create the booking schema and seed rooms from lesson 1.\n\n' +
        'Export `confirmHold(db, { bookingId, now })`:\n' +
        "- run one conditional UPDATE: set `status = 'confirmed'` and `hold_expires_at = NULL` only where `status = 'held' AND hold_expires_at > now`; if it applied return `'confirmed'`;\n" +
        "- otherwise look at the row: missing -> throw `Error('not found')`; already confirmed -> return `'already-confirmed'` (a retried request); cancelled -> throw `Error('cancelled')`; held but expired -> throw `Error('hold expired')`.",
      starter: S('confirmHold(db, { bookingId, now })'),
      solution: code`
        export function confirmHold(db, { bookingId, now }) {
          const r = db
            .prepare("UPDATE bookings SET status = 'confirmed', hold_expires_at = NULL WHERE id = ? AND status = 'held' AND hold_expires_at > ?")
            .run(bookingId, now);
          if (r.changes === 1) return 'confirmed';
          const row = db.prepare('SELECT status FROM bookings WHERE id = ?').get(bookingId);
          if (!row) throw new Error('not found');
          if (row.status === 'confirmed') return 'already-confirmed';
          if (row.status === 'cancelled') throw new Error('cancelled');
          throw new Error('hold expired');
        }
      `,
      tests: [
        t('confirms live holds once', `${BK} ${ADD} assert.equal(typeof mod.confirmHold, 'function', 'export confirmHold'); const h = add('r1', 'ana', 10, 20, 'held', 100); assert.equal(mod.confirmHold(db, { bookingId: h, now: 99 }), 'confirmed'); assert.deepStrictEqual(plain(db.prepare('SELECT status, hold_expires_at FROM bookings WHERE id = ?').get(h)), { status: 'confirmed', hold_expires_at: null }); assert.equal(mod.confirmHold(db, { bookingId: h, now: 500 }), 'already-confirmed');`),
        t('refuses expired, cancelled and unknown', `${BK} ${ADD} const h = add('r1', 'ana', 10, 20, 'held', 100); assert.throws(() => mod.confirmHold(db, { bookingId: h, now: 100 }), /hold expired/); assert.equal(db.prepare('SELECT status FROM bookings WHERE id = ?').get(h).status, 'held'); const c = add('r1', 'ben', 30, 40, 'cancelled'); assert.throws(() => mod.confirmHold(db, { bookingId: c, now: 0 }), /cancelled/); assert.throws(() => mod.confirmHold(db, { bookingId: 999, now: 0 }), /not found/);`),
        t("only the target hold changes; confirmed bookings report already-confirmed", `${BK} ${ADD} const h1 = add('r1', 'a', 10, 20, 'held', 100); const h2 = add('r2', 'b', 10, 20, 'held', 100); assert.equal(mod.confirmHold(db, { bookingId: h2, now: 99 }), 'confirmed'); assert.deepStrictEqual(plain(db.prepare('SELECT id, status, hold_expires_at FROM bookings ORDER BY id').all()), [{ id: h1, status: 'held', hold_expires_at: 100 }, { id: h2, status: 'confirmed', hold_expires_at: null }]); const c = add('r3', 'c', 0, 5); assert.equal(mod.confirmHold(db, { bookingId: c, now: 0 }), 'already-confirmed'); assert.throws(() => mod.confirmHold(db, { bookingId: h1, now: 101 }), /hold expired/);`),
      ],
      hints: ['Put the expiry check in the UPDATE\'s WHERE clause.', 'Only when changes is 0, read the row to choose the error.'],
      skills: ['consistency', 'idempotency'],
      explanation:
        'The conditional UPDATE is a compare-and-set on both status and time, so a hold cannot be confirmed after it lapsed, even if the payment callback arrives a second late and another guest has since taken the room. Returning already-confirmed makes retries of a successful confirm harmless.',
    }),
    codeEx({
      slug: 'expire-holds',
      title: 'Tidy expired holds',
      prompt:
        'The tests create the booking schema and seed rooms from lesson 1.\n\n' +
        "Export `expireHolds(db, now)`: mark every booking with `status = 'held'` and `hold_expires_at <= now` as `'cancelled'` in one statement. Return the number of rows changed. Confirmed bookings and live holds are untouched.",
      starter: S('expireHolds(db, now)'),
      solution: code`
        export function expireHolds(db, now) {
          return db.prepare("UPDATE bookings SET status = 'cancelled' WHERE status = 'held' AND hold_expires_at <= ?").run(now).changes;
        }
      `,
      tests: [
        t('cancels only expired holds', `${BK} ${ADD} assert.equal(typeof mod.expireHolds, 'function', 'export expireHolds'); add('r1', 'a', 0, 10, 'held', 50); add('r1', 'b', 10, 20, 'held', 60); add('r2', 'c', 0, 10); add('r3', 'd', 0, 10, 'held', 40); assert.equal(mod.expireHolds(db, 50), 2); assert.deepStrictEqual(db.prepare('SELECT status FROM bookings ORDER BY id').all().map((r) => r.status), ['cancelled', 'held', 'confirmed', 'cancelled']); assert.equal(mod.expireHolds(db, 50), 0); assert.equal(mod.expireHolds(db, 1000), 1);`),
        t("a hold expiring exactly at now is cancelled; cancelled rows are not counted again", `${BK} ${ADD} add('r1', 'a', 0, 10, 'held', 30); add('r2', 'b', 0, 10, 'cancelled'); add('r3', 'c', 0, 10, 'held', 31); assert.equal(mod.expireHolds(db, 30), 1); assert.deepStrictEqual(db.prepare('SELECT status FROM bookings ORDER BY id').all().map((r) => r.status), ['cancelled', 'cancelled', 'held']); assert.equal(mod.expireHolds(db, 30), 0);`),
        t("nothing to expire returns 0, and confirmed bookings are never touched", `${BK} ${ADD} assert.equal(mod.expireHolds(db, 1000), 0); add('r1', 'a', 0, 10, 'held', 5); add('m1', 'b', 0, 10); assert.equal(mod.expireHolds(db, 4), 0); assert.equal(mod.expireHolds(db, 6), 1); assert.deepStrictEqual(db.prepare('SELECT status FROM bookings ORDER BY id').all().map((r) => r.status), ['cancelled', 'confirmed']);`),
      ],
      hints: ["A hold has run out when its expiry is at or before now; cancel exactly those rows and nothing else.", 'One UPDATE with both conditions in the WHERE clause.'],
      skills: ['date-math'],
      explanation:
        'Correctness never depends on this job: the active rule already ignores expired holds. The job keeps statuses honest for reports and support screens. It is idempotent, so overlapping runs or retries are safe.',
    }),
    codeEx({
      slug: 'book-slots',
      title: 'Slots enforced by a primary key',
      prompt:
        'Appointment slots are fixed, so the database can enforce exclusivity. The tests create:\n\n' +
        '```sql\nCREATE TABLE slot_bookings(resource TEXT NOT NULL, slot_start INTEGER NOT NULL,\n  guest TEXT NOT NULL, PRIMARY KEY(resource, slot_start));\n```\n\n' +
        'Export `bookSlots(db, { resource, starts, guest })`: in one transaction insert one row per slot start (a long appointment takes several consecutive slots). If any insert hits the primary-key constraint, roll back **all** of them and return `false`. Rethrow any other error (after rolling back). Return `true` on success.',
      starter: S('bookSlots(db, { resource, starts, guest })'),
      solution: code`
        export function bookSlots(db, { resource, starts, guest }) {
          db.exec('BEGIN');
          try {
            const ins = db.prepare('INSERT INTO slot_bookings(resource, slot_start, guest) VALUES (?, ?, ?)');
            for (const s of starts) ins.run(resource, s, guest);
            db.exec('COMMIT');
            return true;
          } catch (err) {
            db.exec('ROLLBACK');
            if (/UNIQUE|PRIMARY/.test(err.message)) return false;
            throw err;
          }
        }
      `,
      tests: [
        t('all or nothing by constraint', `${DB} db.exec('CREATE TABLE slot_bookings(resource TEXT NOT NULL, slot_start INTEGER NOT NULL, guest TEXT NOT NULL, PRIMARY KEY(resource, slot_start))'); assert.equal(typeof mod.bookSlots, 'function', 'export bookSlots'); assert.equal(mod.bookSlots(db, { resource: 'dr-lee', starts: [900, 930], guest: 'ana' }), true); assert.equal(mod.bookSlots(db, { resource: 'dr-lee', starts: [1000, 930, 1030], guest: 'ben' }), false); assert.equal(count('slot_bookings'), 2, 'no partial booking'); assert.equal(mod.bookSlots(db, { resource: 'dr-kim', starts: [930], guest: 'ben' }), true); assert.equal(mod.bookSlots(db, { resource: 'dr-lee', starts: [1000, 1030], guest: 'ben' }), true); assert.equal(count('slot_bookings'), 5); ${USABLE}`),
        t('other errors are rethrown', `${DB} db.exec('CREATE TABLE slot_bookings(resource TEXT NOT NULL, slot_start INTEGER NOT NULL, guest TEXT NOT NULL, PRIMARY KEY(resource, slot_start))'); assert.throws(() => mod.bookSlots(db, { resource: 'dr-lee', starts: [900, 930], guest: null }), /NOT NULL/); ${USABLE} assert.equal(count('slot_bookings'), 0);`),
        t("an empty list books nothing; a slot repeated inside one request rolls back", `${DB} db.exec('CREATE TABLE slot_bookings(resource TEXT NOT NULL, slot_start INTEGER NOT NULL, guest TEXT NOT NULL, PRIMARY KEY(resource, slot_start))'); assert.equal(mod.bookSlots(db, { resource: 'r', starts: [], guest: 'a' }), true); assert.equal(count('slot_bookings'), 0); assert.equal(mod.bookSlots(db, { resource: 'r', starts: [100, 130, 100], guest: 'a' }), false); assert.equal(count('slot_bookings'), 0, 'the first two slots are rolled back'); assert.equal(mod.bookSlots(db, { resource: 'r', starts: [100, 130], guest: 'a' }), true); assert.deepStrictEqual(plain(db.prepare('SELECT resource, slot_start, guest FROM slot_bookings ORDER BY slot_start').all()), [{ resource: 'r', slot_start: 100, guest: 'a' }, { resource: 'r', slot_start: 130, guest: 'a' }]); db.exec('BEGIN'); db.exec('ROLLBACK');`),
      ],
      hints: ['Insert every slot inside one BEGIN/COMMIT.', 'In catch: roll back, then return false only for UNIQUE/PRIMARY KEY errors.'],
      skills: ['sql-transactions', 'consistency'],
      explanation:
        'Here no interleaving of application code can double book, because the database rejects the second row for a (resource, slot) pair. This is the strongest defense, and it is why slot-based schedulers often store one row per slot despite the extra rows. Distinguishing the constraint error from other failures keeps real bugs visible.',
    }),
    fnEx({
      slug: 'hotel-local-time',
      title: 'Local time across daylight saving',
      prompt: code`
        Offsets change with daylight saving. Export \`hotelLocalTime(ms, transitions)\` where \`transitions\` is sorted by \`from\` and each entry \`{ from, offsetMinutes }\` gives the offset in effect from that UTC instant on (before the first entry, use the first entry's offset). Return \`'YYYY-MM-DD HH:mm'\` local time.

        The tests use New York 2026: UTC-5, then UTC-4 from 2026-03-08 07:00 UTC, then UTC-5 again from 2026-11-01 06:00 UTC.
      `,
      fn: 'hotelLocalTime',
      cases: [
        { args: [Date.UTC(2026, 2, 8, 6, 59), NY], expect: '2026-03-08 01:59' },
        { args: [Date.UTC(2026, 2, 8, 7, 0), NY], expect: '2026-03-08 03:00' },
        { args: [Date.UTC(2026, 6, 1, 19, 0), NY], expect: '2026-07-01 15:00' },
        { args: [Date.UTC(2026, 10, 1, 5, 30), NY], expect: '2026-11-01 01:30' },
        { args: [Date.UTC(2026, 10, 1, 6, 30), NY], expect: '2026-11-01 01:30' },
        { args: [Date.UTC(2026, 11, 25, 20, 0), [{ from: Date.UTC(2027, 0, 1), offsetMinutes: 60 }]], expect: '2026-12-25 21:00' },
      ],
      starter: S('hotelLocalTime(ms, transitions)'),
      solution: code`
        export function hotelLocalTime(ms, transitions) {
          let offset = transitions[0].offsetMinutes;
          for (const tr of transitions) if (tr.from <= ms) offset = tr.offsetMinutes;
          const d = new Date(ms + offset * 60000);
          const p = (n) => String(n).padStart(2, '0');
          return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
        }
      `,
      hints: ['Find the last transition with from <= ms.', 'Then format exactly as in formatLocal.'],
      skills: ['timestamps', 'date-math'],
      explanation:
        'At the spring-forward instant the wall clock jumps from 01:59 to 03:00, and on the fall-back night 01:30 occurs twice (the fourth and fifth cases are an hour apart in UTC). Storing UTC instants and converting for display is the only way bookings on those nights stay unambiguous.',
    }),
    codeEx({
      slug: 'cancel-booking',
      title: 'Cancel with a refund policy',
      prompt:
        'The tests create the booking schema and seed rooms from lesson 1.\n\n' +
        'Export `cancelBooking(db, { bookingId, now, freeCancelMs })`:\n' +
        "- throw `Error('not found')` for an unknown booking and `Error('already cancelled')` if it is cancelled;\n" +
        "- set `status = 'cancelled'` with a compare-and-set on the status you read;\n" +
        "- return `{ refund }`: `'full'` for a hold, or for a confirmed booking cancelled at least `freeCancelMs` before `start_at`; otherwise `'none'`.",
      starter: S('cancelBooking(db, { bookingId, now, freeCancelMs })'),
      solution: code`
        export function cancelBooking(db, { bookingId, now, freeCancelMs }) {
          const row = db.prepare('SELECT status, start_at FROM bookings WHERE id = ?').get(bookingId);
          if (!row) throw new Error('not found');
          if (row.status === 'cancelled') throw new Error('already cancelled');
          const r = db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ? AND status = ?").run(bookingId, row.status);
          if (r.changes !== 1) throw new Error('concurrent update');
          const refund = row.status === 'held' || row.start_at - now >= freeCancelMs ? 'full' : 'none';
          return { refund };
        }
      `,
      tests: [
        t('refund policy at the boundary', `${BK} ${ADD} assert.equal(typeof mod.cancelBooking, 'function', 'export cancelBooking'); const a = add('r1', 'a', 1000, 2000); const b = add('r2', 'b', 1000, 2000); const h = add('r3', 'c', 1000, 2000, 'held', 990); assert.deepStrictEqual(mod.cancelBooking(db, { bookingId: a, now: 500, freeCancelMs: 500 }), { refund: 'full' }); assert.deepStrictEqual(mod.cancelBooking(db, { bookingId: b, now: 501, freeCancelMs: 500 }), { refund: 'none' }); assert.deepStrictEqual(mod.cancelBooking(db, { bookingId: h, now: 980, freeCancelMs: 500 }), { refund: 'full' }); assert.equal(count('bookings', "status = 'cancelled'"), 3); assert.throws(() => mod.cancelBooking(db, { bookingId: a, now: 0, freeCancelMs: 0 }), /already cancelled/); assert.throws(() => mod.cancelBooking(db, { bookingId: 77, now: 0, freeCancelMs: 0 }), /not found/);`),
        t("cancelling well ahead is free; after the start it is not", `${BK} ${ADD} const a = add('r1', 'a', 1000, 2000); const b = add('r2', 'b', 1000, 2000); assert.deepStrictEqual(mod.cancelBooking(db, { bookingId: a, now: 0, freeCancelMs: 999 }), { refund: 'full' }); assert.deepStrictEqual(mod.cancelBooking(db, { bookingId: b, now: 1500, freeCancelMs: 0 }), { refund: 'none' }); assert.deepStrictEqual(db.prepare('SELECT status FROM bookings ORDER BY id').all().map((r) => r.status), ['cancelled', 'cancelled']);`),
        t("any hold refunds in full, and only the target row changes", `${BK} ${ADD} const h = add('r1', 'a', 100, 200, 'held', 10); const k = add('r2', 'b', 100, 200); assert.deepStrictEqual(mod.cancelBooking(db, { bookingId: h, now: 150, freeCancelMs: 1000 }), { refund: 'full' }); assert.equal(db.prepare('SELECT status FROM bookings WHERE id = ?').get(k).status, 'confirmed'); assert.throws(() => mod.cancelBooking(db, { bookingId: h, now: 151, freeCancelMs: 0 }), /already cancelled/);`),
      ],
      hints: ['Read the row, decide the error, then CAS the status.', 'Exactly freeCancelMs before the start still earns a full refund.'],
      skills: ['date-math', 'consistency'],
      explanation:
        'Cancellation policies are time arithmetic on UTC instants, so "48 hours before check-in" is exact regardless of the guest\'s or server\'s zone. The compare-and-set keeps a cancel from racing a confirm into an inconsistent state, and rejecting a second cancel prevents a double refund.',
    }),
    codeEx({
      slug: 'booking-challenge',
      title: 'Challenge: the booking service',
      difficulty: 3,
      prompt:
        'Export `createBookingService(db, { now })` for an empty `node:sqlite` database with foreign keys on (`now()` is an injected clock):\n\n' +
        '- `init()`: create the schema from lesson 1 exactly (both tables and the index).\n' +
        '- `addRoom(id, hotel, capacity)`.\n' +
        "- `book(roomId, guest, start, end)`: a confirmed booking; `hold(roomId, guest, start, end, holdMs)`: a hold expiring at `now() + holdMs`, returning `{ id, expiresAt }`. Both: `'invalid range'`, `'unknown room'`, `'conflict'` (against active bookings at `now()`), in one transaction. `book` returns the id.\n" +
        "- `confirm(id)`: as in `confirmHold` (`'confirmed'`, `'already-confirmed'`, or throw `'not found'`, `'cancelled'`, `'hold expired'`).\n" +
        "- `cancel(id)`: throw `'not found'` / `'already cancelled'`, else cancel and return `'cancelled'`.\n" +
        '- `expire()`: cancel holds with `hold_expires_at <= now()`; return the count.\n' +
        '- `available(hotel, start, end, guests = 1)`: free room ids (ascending) as in `freeRooms`.\n' +
        '- `schedule(roomId)`: active bookings for the room at `now()` as `[{ id, guest, start, end, status }]` ordered by start.',
      starter: S('createBookingService(db, { now })'),
      solution: code`
        const ACTIVE = "(status = 'confirmed' OR (status = 'held' AND hold_expires_at > ?))";
        export function createBookingService(db, { now }) {
          const tx = (fn) => {
            db.exec('BEGIN IMMEDIATE');
            try {
              const result = fn();
              db.exec('COMMIT');
              return result;
            } catch (err) {
              db.exec('ROLLBACK');
              throw err;
            }
          };
          const insert = (roomId, guest, start, end, status, expiresAt) => {
            if (!Number.isInteger(start) || !Number.isInteger(end) || end <= start) throw new Error('invalid range');
            return tx(() => {
              if (!db.prepare('SELECT 1 FROM rooms WHERE id = ?').get(roomId)) throw new Error('unknown room');
              if (db.prepare('SELECT 1 FROM bookings WHERE room_id = ? AND start_at < ? AND ? < end_at AND ' + ACTIVE).get(roomId, end, start, now()))
                throw new Error('conflict');
              const r = db
                .prepare('INSERT INTO bookings(room_id, guest, start_at, end_at, status, hold_expires_at) VALUES (?, ?, ?, ?, ?, ?)')
                .run(roomId, guest, start, end, status, expiresAt);
              return Number(r.lastInsertRowid);
            });
          };
          return {
            init() {
              db.exec(
                'CREATE TABLE rooms(id TEXT PRIMARY KEY, hotel TEXT NOT NULL, capacity INTEGER NOT NULL CHECK(capacity > 0)); ' +
                  "CREATE TABLE bookings(id INTEGER PRIMARY KEY AUTOINCREMENT, room_id TEXT NOT NULL REFERENCES rooms(id), guest TEXT NOT NULL, start_at INTEGER NOT NULL, end_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('held','confirmed','cancelled')), hold_expires_at INTEGER, CHECK(end_at > start_at), CHECK(status <> 'held' OR hold_expires_at IS NOT NULL)); " +
                  'CREATE INDEX bookings_room_time ON bookings(room_id, start_at);',
              );
            },
            addRoom(id, hotel, capacity) {
              db.prepare('INSERT INTO rooms VALUES (?, ?, ?)').run(id, hotel, capacity);
            },
            book: (roomId, guest, start, end) => insert(roomId, guest, start, end, 'confirmed', null),
            hold(roomId, guest, start, end, holdMs) {
              const expiresAt = now() + holdMs;
              return { id: insert(roomId, guest, start, end, 'held', expiresAt), expiresAt };
            },
            confirm(id) {
              const r = db
                .prepare("UPDATE bookings SET status = 'confirmed', hold_expires_at = NULL WHERE id = ? AND status = 'held' AND hold_expires_at > ?")
                .run(id, now());
              if (r.changes === 1) return 'confirmed';
              const row = db.prepare('SELECT status FROM bookings WHERE id = ?').get(id);
              if (!row) throw new Error('not found');
              if (row.status === 'confirmed') return 'already-confirmed';
              if (row.status === 'cancelled') throw new Error('cancelled');
              throw new Error('hold expired');
            },
            cancel(id) {
              const row = db.prepare('SELECT status FROM bookings WHERE id = ?').get(id);
              if (!row) throw new Error('not found');
              if (row.status === 'cancelled') throw new Error('already cancelled');
              db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ? AND status = ?").run(id, row.status);
              return 'cancelled';
            },
            expire: () => db.prepare("UPDATE bookings SET status = 'cancelled' WHERE status = 'held' AND hold_expires_at <= ?").run(now()).changes,
            available(hotel, start, end, guests = 1) {
              return db
                .prepare(
                  'SELECT r.id FROM rooms r WHERE r.hotel = ? AND r.capacity >= ? AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.room_id = r.id AND b.start_at < ? AND ? < b.end_at ' +
                    "AND (b.status = 'confirmed' OR (b.status = 'held' AND b.hold_expires_at > ?))) ORDER BY r.id",
                )
                .all(hotel, guests, end, start, now())
                .map((r) => r.id);
            },
            schedule(roomId) {
              return db
                .prepare('SELECT id, guest, start_at, end_at, status FROM bookings WHERE room_id = ? AND ' + ACTIVE + ' ORDER BY start_at')
                .all(roomId, now())
                .map((r) => ({ id: r.id, guest: r.guest, start: r.start_at, end: r.end_at, status: r.status }));
            },
          };
        }
      `,
      tests: [
        t('hold, confirm, schedule', `${DB} assert.equal(typeof mod.createBookingService, 'function', 'export createBookingService'); let clock = 0; const s = mod.createBookingService(db, { now: () => clock }); s.init(); s.addRoom('r1', 'sea', 2); s.addRoom('r2', 'sea', 4); assert.deepStrictEqual(s.hold('r1', 'ana', 100, 200, 50), { id: 1, expiresAt: 50 }); assert.throws(() => s.book('r1', 'ben', 150, 250), /conflict/); assert.deepStrictEqual(s.available('sea', 150, 160), ['r2']); assert.equal(s.confirm(1), 'confirmed'); assert.equal(s.confirm(1), 'already-confirmed'); clock = 60; assert.throws(() => s.book('r1', 'ben', 150, 250), /conflict/, 'confirmed bookings never expire'); const b = s.book('r1', 'ben', 200, 300); assert.equal(b, 2); assert.deepStrictEqual(plain(s.schedule('r1')), [{ id: 1, guest: 'ana', start: 100, end: 200, status: 'confirmed' }, { id: 2, guest: 'ben', start: 200, end: 300, status: 'confirmed' }]); assert.deepStrictEqual(s.available('sea', 0, 1000, 3), ['r2']);`),
        t('expiry, cancel and errors', `${DB} let clock = 0; const s = mod.createBookingService(db, { now: () => clock }); s.init(); s.addRoom('r1', 'sea', 2); s.hold('r1', 'ana', 100, 200, 50); clock = 50; assert.throws(() => s.confirm(1), /hold expired/); assert.deepStrictEqual(s.available('sea', 100, 200), ['r1'], 'expired hold frees the room before cleanup'); assert.deepStrictEqual(plain(s.schedule('r1')), []); const h2 = s.hold('r1', 'ben', 120, 180, 100); assert.equal(h2.expiresAt, 150); assert.equal(s.expire(), 1); assert.throws(() => s.confirm(1), /cancelled/); assert.equal(s.cancel(h2.id), 'cancelled'); assert.throws(() => s.cancel(h2.id), /already cancelled/); assert.throws(() => s.cancel(99), /not found/); assert.throws(() => s.confirm(99), /not found/); assert.throws(() => s.book('zz', 'x', 1, 2), /unknown room/); assert.throws(() => s.book('r1', 'x', 2, 2), /invalid range/); ${USABLE} assert.equal(s.book('r1', 'cat', 100, 200), 3);`),
        t("capacity, hold conflicts, schedule order by start, and expiry", `${DB} let clock = 1000; const s = mod.createBookingService(db, { now: () => clock }); s.init(); s.addRoom('a', 'lake', 1); s.addRoom('b', 'lake', 3); s.addRoom('c', 'hill', 2); const late = s.book('b', 'x', 500, 600); const early = s.hold('b', 'y', 100, 200, 10); assert.deepStrictEqual(early, { id: 2, expiresAt: 1010 }); assert.throws(() => s.hold('b', 'z', 150, 160, 5), /conflict/); assert.deepStrictEqual(plain(s.schedule('b')), [{ id: early.id, guest: 'y', start: 100, end: 200, status: 'held' }, { id: late, guest: 'x', start: 500, end: 600, status: 'confirmed' }]); assert.deepStrictEqual(s.available('lake', 150, 160), ['a']); assert.deepStrictEqual(s.available('lake', 150, 160, 2), []); assert.deepStrictEqual(s.available('lake', 300, 400, 2), ['b']); clock = 1010; assert.deepStrictEqual(s.available('lake', 150, 160, 2), ['b']); assert.equal(s.expire(), 1); assert.equal(s.cancel(late), 'cancelled'); assert.deepStrictEqual(plain(s.schedule('b')), []);`),
      ],
      hints: [
        'One insert helper shared by book and hold (validation, room check, conflict check, insert) inside a tx helper.',
        'Every "active" check uses now() at the moment of the call.',
        'confirm and cancel reuse the compare-and-set exercises.',
      ],
      skills: ['system-design', 'sql-transactions'],
      explanation:
        'The service combines the module\'s pieces: half-open ranges in UTC, an active rule that makes expired holds harmless immediately, check-and-insert under SQLite\'s write lock, compare-and-set confirmations, and an anti-join search. On a multi-writer database you would swap the check-and-insert for an exclusion constraint or a per-room lock and keep everything else.',
    }),
    codeEx({
      slug: 'reschedule-booking',
      title: 'Reschedule without blocking yourself',
      reviewOf: ref(M, 'holds-and-races', 'booking-challenge'),
      prompt:
        'Guests move their stays. The tests create the booking schema and seed rooms from lesson 1.\n\n' +
        'Export `rescheduleBooking(db, { bookingId, start, end, now })`:\n' +
        "- throw `Error('invalid range')` unless `start`/`end` are integers with `end > start`;\n" +
        "- in one transaction: throw `Error('not found')` if the booking does not exist or is not `confirmed`; throw `Error('conflict')` if another active booking for the **same room** overlaps the new range (the booking must not conflict with **itself**); otherwise update `start_at`/`end_at`;\n" +
        '- roll back on error. Return `{ id, start, end }`.',
      starter: S('rescheduleBooking(db, { bookingId, start, end, now })'),
      solution: code`
        export function rescheduleBooking(db, { bookingId, start, end, now }) {
          if (!Number.isInteger(start) || !Number.isInteger(end) || end <= start) throw new Error('invalid range');
          db.exec('BEGIN IMMEDIATE');
          try {
            const b = db.prepare("SELECT room_id FROM bookings WHERE id = ? AND status = 'confirmed'").get(bookingId);
            if (!b) throw new Error('not found');
            const clash = db
              .prepare("SELECT 1 FROM bookings WHERE room_id = ? AND id <> ? AND start_at < ? AND ? < end_at AND (status = 'confirmed' OR (status = 'held' AND hold_expires_at > ?))")
              .get(b.room_id, bookingId, end, start, now);
            if (clash) throw new Error('conflict');
            db.prepare('UPDATE bookings SET start_at = ?, end_at = ? WHERE id = ?').run(start, end, bookingId);
            db.exec('COMMIT');
            return { id: bookingId, start, end };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('moves within and around its own slot', `${BK} ${ADD} assert.equal(typeof mod.rescheduleBooking, 'function', 'export rescheduleBooking'); const a = add('r1', 'ana', 100, 200); add('r1', 'ben', 300, 400); add('r2', 'cat', 0, 1000); assert.deepStrictEqual(mod.rescheduleBooking(db, { bookingId: a, start: 150, end: 250, now: 0 }), { id: a, start: 150, end: 250 }); assert.deepStrictEqual(mod.rescheduleBooking(db, { bookingId: a, start: 200, end: 300, now: 0 }), { id: a, start: 200, end: 300 }); assert.deepStrictEqual(plain(db.prepare('SELECT start_at, end_at FROM bookings WHERE id = ?').get(a)), { start_at: 200, end_at: 300 });`),
        t('conflicts and errors leave it unchanged', `${BK} ${ADD} const a = add('r1', 'ana', 100, 200); add('r1', 'ben', 300, 400); add('r1', 'hold', 500, 600, 'held', 50); const c = add('r1', 'gone', 700, 800, 'cancelled'); assert.throws(() => mod.rescheduleBooking(db, { bookingId: a, start: 250, end: 350, now: 0 }), /conflict/); assert.throws(() => mod.rescheduleBooking(db, { bookingId: a, start: 550, end: 560, now: 0 }), /conflict/); assert.deepStrictEqual(mod.rescheduleBooking(db, { bookingId: a, start: 550, end: 560, now: 50 }), { id: a, start: 550, end: 560 }); assert.throws(() => mod.rescheduleBooking(db, { bookingId: c, start: 900, end: 950, now: 0 }), /not found/); assert.throws(() => mod.rescheduleBooking(db, { bookingId: a, start: 9, end: 9, now: 0 }), /invalid range/); ${USABLE} assert.equal(db.prepare('SELECT start_at FROM bookings WHERE id = ?').get(a).start_at, 550);`),
        t("other rooms never conflict, holds cannot be moved, and a refused move keeps the old range", `${BK} ${ADD} const a = add('r1', 'a', 100, 200); add('r2', 'b', 300, 400); const h = add('r1', 'h', 400, 500, 'held', 100); assert.deepStrictEqual(mod.rescheduleBooking(db, { bookingId: a, start: 300, end: 400, now: 0 }), { id: a, start: 300, end: 400 }); assert.throws(() => mod.rescheduleBooking(db, { bookingId: h, start: 0, end: 50, now: 0 }), /not found/); assert.throws(() => mod.rescheduleBooking(db, { bookingId: a, start: 399, end: 450, now: 99 }), /conflict/); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.deepStrictEqual(plain(db.prepare('SELECT start_at, end_at FROM bookings WHERE id = ?').get(a)), { start_at: 300, end_at: 400 }); assert.throws(() => mod.rescheduleBooking(db, { bookingId: 999, start: 1, end: 2, now: 0 }), /not found/);`),
      ],
      hints: ['Exclude the booking itself with id <> ?.', 'Use the booking\'s own room_id for the conflict query.'],
      skills: ['sql-transactions', 'date-math'],
      explanation:
        'Rescheduling is the classic place where the overlap check is subtly wrong: without id <> ? a booking conflicts with its own old range and can never be extended or shifted by a day. Doing the check and the update in one write transaction keeps the no-double-booking guarantee during the move.',
    }),
    writtenEx({
      slug: 'review-booking-pr',
      title: 'Design review: appointment booking PR',
      format: 'pr-review',
      difficulty: 2,
      skills: ['system-design', 'consistency'],
      prompt: code`
        A clinic chain (300 clinics in 4 time zones) gets this PR for online appointment booking:

        \`\`\`js
        app.post('/appointments', async (req, res) => {
          const start = new Date(req.body.date + ' ' + req.body.time);   // "2026-11-01" + "01:30"
          const end = new Date(start.getTime() + 30 * 60000);
          const clash = await db.get(
            'SELECT 1 FROM appointments WHERE doctor_id = ? AND start_at <= ? AND end_at >= ?',
            req.body.doctorId, end.getTime(), start.getTime());
          if (clash) return res.status(409).end();
          await db.run('INSERT INTO appointments(doctor_id, patient_id, start_at, end_at, status) VALUES (?, ?, ?, ?, ?)',
            req.body.doctorId, req.user.id, start.getTime(), end.getTime(), 'confirmed');
          res.status(201).end();
        });
        \`\`\`

        Payment happens on the next screen; unpaid appointments are deleted by a nightly job. The database is Postgres at READ COMMITTED with three API servers. Write a review: defects with concrete failure scenarios, and the design you would accept.
      `,
      starter: 'Defects:\n\nAccepted design:\n\nTests I would require:\n',
      solution: code`
        Defects:
        1. Time zones: new Date("2026-11-01 01:30") parses in the server's zone, not the clinic's. A server in UTC books a New York appointment 4-5 hours off, and 01:30 on 2026-11-01 happens twice in New York. Convert the clinic-local date and time with the clinic's IANA zone, reject nonexistent times (spring-forward gap) and disambiguate repeated ones, store UTC instants.
        2. Closed-interval overlap (<= and >=): back-to-back appointments (09:00-09:30 and 09:30-10:00) conflict. Use half-open ranges: start_at < newEnd AND newStart < end_at.
        3. Check-then-insert race: at READ COMMITTED two servers both see no clash and both insert. Use a database guarantee: fixed 30-minute slots with UNIQUE(doctor_id, slot_start), or an exclusion constraint on tstzrange(start_at, end_at) per doctor, or lock the doctor row (SELECT ... FOR UPDATE) inside a transaction.
        4. Confirmed before payment, cleaned up nightly: an abandoned checkout blocks the doctor for the rest of the day. Use holds with hold_expires_at (minutes), treat expired holds as free in every query, confirm with a compare-and-set that fails if the hold expired.
        5. Cancelled or expired rows are not excluded from the clash query (no status filter), so they block slots.
        6. No idempotency on the POST: a retry after a timeout creates a second appointment. Use an idempotency key or return the existing hold for the same patient and slot.
        Accepted design: GET availability (anti-join, advisory) -> POST /holds (transaction: conflict check guarded by constraint or lock, insert held row with a short expiry) -> payment -> POST /holds/:id/confirm (conditional UPDATE WHERE status = 'held' AND hold_expires_at > now) -> a frequent job marks expired holds cancelled for reporting. All instants in UTC, displayed with the clinic's zone.
        Tests: two concurrent requests for one slot (exactly one wins); back-to-back slots both succeed; an expired hold frees the slot immediately; confirm after expiry fails; booking at 01:30 on the fall-back night and at 02:30 on the spring-forward night; retry with the same idempotency key returns the same hold.
      `,
      rubric: rubric([
        ['time-zones', 'Flags server-zone parsing and DST ambiguity, and requires conversion with the clinic\'s zone to UTC instants.'],
        ['half-open', 'Identifies the closed-interval comparison that blocks back-to-back slots and gives the half-open condition.'],
        ['race', 'Explains the check-then-insert race at READ COMMITTED across servers and proposes a database-enforced fix (unique slots, exclusion constraint or row lock).'],
        ['holds', 'Replaces confirm-before-payment plus nightly deletion with short expiring holds and a guarded confirm.'],
        ['statuses-retries', 'Notes the missing status filter and the non-idempotent POST.'],
        ['tests', 'Names concrete tests for the race, boundaries, expiry and DST nights.'],
      ]),
      hints: ['Run the handler on a server whose TZ is UTC.', 'What does READ COMMITTED guarantee about two concurrent SELECTs?'],
      explanation:
        'Booking systems fail at the seams this module practiced: half-open ranges, time zones with DST, races between check and insert, and holds that expire on their own. A strong review names the failure a patient would see (double-booked doctor, appointment at the wrong hour) for each defect.',
    }),
  ],
);

export default module_(M, 'Case study: booking and reservations', [overlap, holds]);
