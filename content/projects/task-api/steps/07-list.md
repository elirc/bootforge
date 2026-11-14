## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. List endpoints validate filter and sort against allowlists, cap the limit, and page with an opaque cursor that includes a tie-breaker. [Filtering, Sorting & Pagination](/lesson/project-task-api/lists-tests/list-queries)
2. List logic filters, then sorts with a unique tie-breaker, then paginates; any other order or a missing tie-breaker gives wrong or unstable pages. [List Endpoints: Filters, Sorting & Pagination](/lesson/read-js/crud-logic/list-endpoints)
3. Values go in bound parameters; identifiers that cannot be parameters (sort column, direction) come from an allowlist. [SQL Injection and Parameterized Queries](/lesson/auth-flows/web-attacks/sql-injection)

## Goal

Build the endpoint every client calls most: the list. It filters, it sorts, and it hands out results
one page at a time in a way that stays correct while the data changes underneath.

## What to build: `GET /tasks`

The answer is always:

```json
{ "items": [ { "id": 9, "title": "..." } ], "nextCursor": "eyJ2Ijox..." }
```

`items` holds full task objects. `nextCursor` is a string when there are more results and `null` on
the last page. Deleted tasks are never listed.

### Query parameters

| Parameter | Values | Default |
|---|---|---|
| `status` | `todo`, `doing`, `done` | all |
| `priority` | `low`, `medium`, `high` | all |
| `tag` | one tag; clean it like stored tags (trim, lowercase). Matches tasks that have exactly this tag | all |
| `sort` | `createdAt`, `updatedAt`, `title` | `createdAt` |
| `order` | `asc`, `desc` | `desc` |
| `limit` | a whole number from 1 to 100 | 20 |
| `cursor` | the `nextCursor` of the previous page | first page |

Filters combine with AND. Any other value is a 400 `validation_failed` (a query value that does not parse is a 400; 422 is for the fields of a body) whose `details` name the
parameter (`limit=0`, `limit=ten`, `sort=dueDate`, a cursor you did not issue, ...).

### Sorting needs a tie-breaker

Many tasks can share a `createdAt`. If you sort by that column alone, the database may return tied
rows in any order, and the order can differ between two requests. Always sort by the chosen column
and then by `id`, both in the same direction:

```sql
ORDER BY created_at DESC, id DESC
```

### Cursor pagination

Do not page with `OFFSET`. If a new task arrives between two requests, every later row shifts by one
and the client sees a task twice (or, after a delete, misses one). Instead the cursor remembers the
last row the client saw, and the next query continues strictly after it:

```sql
-- descending, after a row with created_at = :value and id = :id
WHERE (created_at < :value OR (created_at = :value AND id < :id))
ORDER BY created_at DESC, id DESC
LIMIT :limit
```

For ascending order the two `<` become `>`.

- The cursor holds the sort value and the id of the last item on the page. Encode it, for example as
  base64url of a small JSON array, so clients treat it as an opaque token.
- To know whether there is a next page, ask the database for `limit + 1` rows. If the extra row
  arrives, drop it and issue a cursor; if not, `nextCursor` is `null`.
- Decode defensively. A cursor is client input: garbage must produce a 400, never a 500.

### Filtering by tag

`tags` is JSON text, so `LIKE '%home%'` would also match `homework`. SQLite can look inside JSON:

```sql
EXISTS (SELECT 1 FROM json_each(tasks.tags) WHERE value = ?)
```

### Build the SQL safely

Collect `WHERE` conditions in an array with their parameters in a second array, then join with
`AND`. Values always go in as `?` parameters. Column names and `ASC`/`DESC` cannot be parameters, so
take them from a fixed map in your code after validating the input, never from the query string itself.

## Acceptance criteria

- [ ] `GET /tasks` answers `{ items, nextCursor }`, newest first, and `{ items: [], nextCursor: null }` when empty
- [ ] Deleted tasks are not listed
- [ ] `status`, `priority` and `tag` filter and combine with AND; `tag=home` does not match `homework`; `tag=Work` matches `work`
- [ ] `sort` and `order` work for `createdAt`, `updatedAt` and `title`; `order` defaults to `desc`
- [ ] A page holds 20 tasks by default; `nextCursor` is `null` when the page ends exactly at the last task
- [ ] Following `nextCursor` visits every task exactly once, in order, even when many share a timestamp
- [ ] Cursors work together with filters and with `sort=title`
- [ ] A task created between two page requests does not repeat or shift results
- [ ] Bad `status`, `priority`, `sort`, `order`, `limit` or `cursor` is a 400 naming the parameter

## Try it

```sh
curl "http://127.0.0.1:3000/tasks?status=todo&sort=title&order=asc&limit=2"
```

Copy `nextCursor` from the answer and add `&cursor=...` to get the next page.

## If you are stuck

- `Buffer.from(JSON.stringify([value, id])).toString('base64url')` encodes;
  `JSON.parse(Buffer.from(text, 'base64url').toString())` decodes. Wrap the decode in `try`/`catch`
  and check the types of what comes out.
- `req.query.limit` is text. `/^\d+$/` tells you it is a whole number before you convert it.
- Register `GET /` on the tasks router; it does not clash with `GET /:id`.
- Lessons: [Filtering, Sorting & Pagination](/lesson/project-task-api/lists-tests/list-queries),
  [Cursor pagination](/lesson/api-design/pagination-filtering/cursor-pagination),
  [Sorting and filtering](/lesson/api-design/pagination-filtering/sorting-filtering).
