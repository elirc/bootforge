## Before you start

Can you explain these three without looking? If one is shaky, its lesson is a short refresher.

- What a list endpoint validates, and what goes into an opaque cursor ([Filtering, Sorting & Pagination](/lesson/project-task-api/lists-tests/list-queries))
- Why every sort ends with a unique tie-breaker such as the id ([Sorting & Filtering](/lesson/api-design/pagination-filtering/sorting-filtering))
- Why OFFSET pages skip or repeat rows when rows are inserted while you page ([Pagination and Load More](/lesson/react-patterns/server-state/paginated-lists))

## Goal

Lists that stay correct while data changes. With `LIMIT 20 OFFSET 40`, a row added to an earlier page
pushes everything along, and the next page repeats a row (or, after a delete, skips one). Keyset
pagination asks for "rows after this one" instead, so new rows cannot shift a page.

## What to build

Both lists answer `{ items, nextCursor }`. `limit` defaults to 20 and must be 1 to 100; `cursor` is
the `nextCursor` of the previous page. `nextCursor` is `null` on the last page. A bad `limit` or a
cursor this API did not make is a 400 on that field.

- `GET /products`: ordered by SKU. The next page is `WHERE sku > :last ORDER BY sku`.
- `GET /movements`: newest first (highest id first), each item
  `{ id, sku, location, kind, qty, reason, ref, createdAt }`, with optional `?sku=` and
  `?location=` filters (unknown values are 400s). The next page is `WHERE id < :last`.

Make the cursor opaque, for example base64url of a small JSON object, so clients pass it back instead
of building their own. Fetch `limit + 1` rows: if the extra row exists, there is a next page, and you
need no `COUNT(*)`.

## Acceptance criteria

- [ ] `GET /products` pages through every product once, in SKU order, 20 per page by default
- [ ] A product added while paging does not repeat or shift a page
- [ ] `GET /movements` pages newest first, filters by SKU and location, and is stable while movements are added
- [ ] A bad `limit` or `cursor` is a 400

## If you are stuck

- `Buffer.from(JSON.stringify({ k: key })).toString('base64url')` and back with
  `Buffer.from(text, 'base64url')`; wrap the decoding in `try`.
- Sort by a unique column (SKU, id), or add one as a tie-breaker; otherwise "after this row" is ambiguous.
- Lessons: [Cursor pagination](/lesson/api-design/pagination-filtering/cursor-pagination),
  [Keyset and counts](/lesson/system-design-crud/lists-search/keyset-counts),
  [Pagination](/lesson/fullstack-crud/api-patterns/pagination).
