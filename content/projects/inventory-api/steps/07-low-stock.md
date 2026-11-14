## Before you start

Can you explain these three without looking? If one is shaky, its lesson is a short refresher.

- Which queries an index helps, what it costs, and how EXPLAIN QUERY PLAN shows it is used ([Indexes: Speed with a Price Tag](/lesson/sql-advanced/schema-integrity/indexes))
- Why the leading columns of an index must match the WHERE clause ([Indexes, Transactions & Access Patterns](/lesson/interview-concepts/databases/db-concepts))
- When a correlated subquery runs once per row, and when that is fine ([Scalar, Correlated & Derived](/lesson/sql-advanced/subqueries-ctes/subqueries))

## Goal

The buyer's weekly question: what do we need to reorder? Answer it with one query, and make sure that
query stays fast when the ledger has millions of rows. "Fast" is not a feeling: SQLite will tell you
how it runs a query with `EXPLAIN QUERY PLAN`.

## What to build

### Migration 5: an index

On-hand sums read `stock_movements` by product (and location). Add an index whose first column is
`product_id`. `(product_id, location_id, qty)` is a good one: it serves the location filter too, and
because it includes `qty`, SQLite can compute the `SUM` from the index alone (a *covering* index).

### src/reports.js

Export the query as a string, `LOW_STOCK_SQL`, with one named parameter `:location` (a location id,
or `null` for all locations), plus a function that runs it. It returns the products whose on-hand is
**at or below** their reorder point. A reorder point of 0 means "never reorder" and is left out.
Order by shortfall (`reorder_point - on_hand`), largest first, then by SKU.

Run the plan yourself while you write it:

```js
db.prepare(`EXPLAIN QUERY PLAN ${LOW_STOCK_SQL}`).all({ location: null }).map((row) => row.detail)
// [ 'SCAN p', 'CORRELATED SCALAR SUBQUERY 1', 'SEARCH m USING COVERING INDEX ... (product_id=?)' ]
```

`SCAN m` (or `SCAN stock_movements`) without `USING INDEX` means the whole ledger is read for every
report. `USING AUTOMATIC ... INDEX` means SQLite builds a temporary index on every run, which is a
hint that you forgot the real one.

### GET /reports/low-stock

`{ items: [{ sku, name, onHand, reorderPoint, shortfall }] }`. `?location=CODE` counts only that
location's stock; an unknown code is a 400 on `location`.

## Acceptance criteria

- [ ] A migration adds an index on `stock_movements` whose first column is `product_id`
- [ ] `EXPLAIN QUERY PLAN` of `LOW_STOCK_SQL` reads `stock_movements` through that index, with and without a location
- [ ] The report lists products at or below their reorder point, worst first, and filters by location

## If you are stuck

- A correlated subquery, `(SELECT SUM(m.qty) FROM stock_movements m WHERE m.product_id = p.id ...)`,
  lets SQLite search the index once per product. A `LEFT JOIN ... GROUP BY` works too.
- `(:location IS NULL OR m.location_id = :location)` handles the optional filter in one query.
- Lessons: [GROUP BY and HAVING](/lesson/sql-advanced/aggregation/group-having),
  [Indexes](/lesson/sql-advanced/schema-integrity/indexes),
  [Search indexes and reporting tables](/lesson/system-design-crud/lists-search/search-reporting).
