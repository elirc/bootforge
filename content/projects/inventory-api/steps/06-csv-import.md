## Before you start

Can you explain these three without looking? If one is shaky, its lesson is a short refresher.

- Why `split(",")` is not a CSV parser, and how errors point at file lines ([A Streaming CSV Parser](/lesson/files-streams/transforms/csv-parsing))
- How a bulk endpoint reports per-row results without claiming success for the whole batch ([Running Bulk Actions from the Client](/lesson/crud-lists/bulk-actions/bulk-client))
- How an idempotency key and its stored response make a retried POST safe ([Idempotent Writes & Soft Deletes](/lesson/read-node/crud-ops/idempotency))

## Goal

The buyer keeps the catalog in a spreadsheet and uploads it as CSV. Real files have quoted names with
commas in them, empty cells and a few bad lines. Import what is valid, report what is not by line
number, and make a retried upload (a flaky connection, a double click) apply only once.

## What to build

### Migration 4: `idempotency_keys`

`key TEXT PRIMARY KEY`, `request_hash TEXT NOT NULL`, `status INTEGER NOT NULL`,
`response TEXT NOT NULL`, `created_at INTEGER NOT NULL`.

### POST /imports/products

The body is CSV (`Content-Type: text/csv`; read it with `express.text({ type: 'text/csv' })` on this
route). The request needs an `Idempotency-Key` header (1 to 200 characters).

**Parsing.** Write a small parser (RFC 4180): fields are separated by commas and records by LF or
CRLF; a field in double quotes may contain commas, line breaks and `""` for one quote. The first line
is the header: it must have `sku` and `name` columns; `reorder_point` is optional, and an empty cell
means 0. Columns may come in any order.

**Rows.** Validate every row with the same rules as `POST /products`. A valid row is created, or
updated if the SKU exists (`INSERT ... ON CONFLICT (sku) DO UPDATE`). A bad row is skipped and
reported as `{ row, field, message }`, where `row` is the line number in the file (the header is
line 1) and `field` is the CSV column name. A SKU that appears twice in one file is an error on its
second line.

**Response.** `200` with `{ created, updated, errors }`. A file that cannot be read at all (no body,
missing columns, an unclosed quote) is a `400 validation_failed` and imports nothing.

**Idempotency.** In one `BEGIN IMMEDIATE` transaction: look the key up.

- Unknown key: run the import, then store the key, a SHA-256 hash of the body, the status and the
  response JSON. Storing it in the same transaction means a crash cannot apply the import without
  remembering the key, or the other way round.
- Known key, same hash: send the **stored** response again, with the header
  `Idempotent-Replayed: true`. Do not run the import again.
- Known key, different hash: `422 idempotency_key_reused`.

A request that was rejected with 400 stores nothing, so the client can fix the file and retry with
the same key.

## Acceptance criteria

- [ ] Valid rows are created or updated; bad rows are reported with their line and column
- [ ] Quoted fields with commas and doubled quotes are read correctly; empty `reorder_point` is 0
- [ ] The same key and file replays the stored response, marked `Idempotent-Replayed: true`, without importing again
- [ ] The same key with a different file is `422 idempotency_key_reused`
- [ ] A missing key, a missing column, an empty body or an unclosed quote is a 400 that imports nothing

## If you are stuck

- `createHash('sha256').update(text).digest('hex')` from `node:crypto`.
- Count lines while you parse: a line break inside quotes still moves to the next line.
- Lessons: [Designing a bulk endpoint](/lesson/crud-lists/bulk-actions/bulk-endpoint),
  [CSV parsing](/lesson/files-streams/transforms/csv-parsing),
  [Idempotency and ETags](/lesson/api-design/evolution-robustness/idempotency-etags).
