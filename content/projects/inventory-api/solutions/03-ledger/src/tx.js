/**
 * Runs `work` inside one write transaction and returns its result. A throw rolls everything back.
 *
 * BEGIN IMMEDIATE takes SQLite's write lock before the first read. With a plain (deferred) BEGIN,
 * two connections can both read the stock level, then both try to upgrade to a write lock: one of
 * them gets SQLITE_BUSY halfway through, or, with a busy timeout, they wait on each other. Taking the
 * lock first means the check ("is there enough stock?") and the write that depends on it can never
 * interleave with another writer.
 */
export function immediate(db, work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
