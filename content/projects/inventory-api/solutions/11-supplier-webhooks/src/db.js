// Each migration runs once, in order. Never edit a migration that has already run somewhere:
// add a new one to the end instead.
const migrations = [
  // 1: the catalog. SKUs and location codes are stored upper-case, so 'wid-001' and 'WID-001' are one product.
  `CREATE TABLE products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sku TEXT NOT NULL UNIQUE CHECK (length(sku) BETWEEN 3 AND 32 AND sku NOT GLOB '*[^A-Z0-9-]*'),
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
    reorder_point INTEGER NOT NULL DEFAULT 0 CHECK (reorder_point >= 0),
    created_at INTEGER NOT NULL
  );
  CREATE TABLE locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE CHECK (length(code) BETWEEN 2 AND 16 AND code NOT GLOB '*[^A-Z0-9-]*'),
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
    created_at INTEGER NOT NULL
  );`,
  // 2: the stock ledger. A movement is never changed or deleted: a mistake is fixed by a correcting
  // movement, so the history always explains the current numbers. On-hand is SUM(qty), never stored.
  `CREATE TABLE stock_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id),
    location_id INTEGER NOT NULL REFERENCES locations(id),
    kind TEXT NOT NULL CHECK (kind IN ('receive', 'ship', 'adjust', 'transfer_out', 'transfer_in')),
    qty INTEGER NOT NULL CHECK (qty <> 0),
    reason TEXT,
    ref TEXT,
    created_at INTEGER NOT NULL,
    CHECK ((kind IN ('receive', 'transfer_in') AND qty > 0) OR (kind IN ('ship', 'transfer_out') AND qty < 0) OR kind = 'adjust')
  );
  CREATE TRIGGER stock_movements_no_update BEFORE UPDATE ON stock_movements
  BEGIN SELECT RAISE(ABORT, 'stock_movements is append-only: record a correcting movement instead'); END;
  CREATE TRIGGER stock_movements_no_delete BEFORE DELETE ON stock_movements
  BEGIN SELECT RAISE(ABORT, 'stock_movements is append-only: record a correcting movement instead'); END;`,
  // 3: reservations. 'expired' is written lazily; a 'held' row whose expires_at has passed is expired too.
  // The partial unique index allows one live hold per order, product and location.
  `CREATE TABLE reservations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id),
    location_id INTEGER NOT NULL REFERENCES locations(id),
    order_ref TEXT NOT NULL CHECK (length(order_ref) BETWEEN 1 AND 100),
    qty INTEGER NOT NULL CHECK (qty > 0),
    status TEXT NOT NULL DEFAULT 'held' CHECK (status IN ('held', 'fulfilled', 'released', 'expired')),
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    closed_at INTEGER
  );
  CREATE UNIQUE INDEX reservations_one_hold ON reservations (order_ref, product_id, location_id) WHERE status = 'held';
  CREATE INDEX reservations_active ON reservations (product_id, location_id, status, expires_at);`,
  // 4: idempotency keys. The stored response is replayed for a retry with the same key and body.
  `CREATE TABLE idempotency_keys (
    key TEXT PRIMARY KEY,
    request_hash TEXT NOT NULL,
    status INTEGER NOT NULL,
    response TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );`,
  // 5: on-hand sums read stock_movements by product (and location). With qty in the index, SQLite
  // answers them from the index alone (a covering index) instead of scanning the whole ledger.
  'CREATE INDEX stock_movements_product_location ON stock_movements (product_id, location_id, qty);',
  // 6: the outbox. A low-stock alert is written in the same transaction as the movement that caused it;
  // a worker delivers it later. idempotency_key is fixed when the row is written and sent with every
  // attempt, so the supplier can tell a retry from a new alert. available_at is when the next attempt
  // may start (backoff); lease_until is when a claimed row may be taken over by another worker.
  `CREATE TABLE outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    topic TEXT NOT NULL,
    payload TEXT NOT NULL,
    idempotency_key TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'dead')),
    attempts INTEGER NOT NULL DEFAULT 0,
    available_at INTEGER NOT NULL,
    lease_until INTEGER,
    lease_token TEXT,
    last_error TEXT,
    created_at INTEGER NOT NULL,
    sent_at INTEGER
  );
  CREATE INDEX outbox_due ON outbox (status, available_at);`,
  // 7: incoming supplier webhooks. The inbox keeps every verified event once (event_id is the
  // supplier's id), so a redelivery is recognised; processed_at stays NULL until it was applied.
  // purchase_orders keeps the newest status by the supplier's sequence number.
  `CREATE TABLE webhook_inbox (
    event_id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    payload TEXT NOT NULL,
    received_at INTEGER NOT NULL,
    processed_at INTEGER,
    error TEXT
  );
  CREATE TABLE purchase_orders (
    po TEXT PRIMARY KEY,
    status TEXT NOT NULL,
    sequence INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );`,
];

/** Brings the database up to the newest schema. Safe to call on every start. */
export function migrate(db) {
  // Foreign keys are off by default in SQLite, and the setting belongs to the connection, not the file.
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY)');
  const { applied } = db.prepare('SELECT COALESCE(MAX(version), 0) AS applied FROM schema_migrations').get();
  for (let version = applied + 1; version <= migrations.length; version++) {
    db.exec('BEGIN');
    try {
      db.exec(migrations[version - 1]);
      db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(version);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
}
