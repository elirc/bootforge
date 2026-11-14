## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. Search and filter state lives in the URL as the single source of truth; the input is debounced and history entries are used deliberately (push vs replace). [Search, Debounce & URL State](/lesson/read-react/crud-search/search-url)
2. Load-more pages are merged by id and fetched with the server's cursor; offset pages skip or repeat rows when items are inserted. [Pagination and Load More](/lesson/react-patterns/server-state/paginated-lists)
3. A slower earlier response must never overwrite a newer one: abort or ignore responses from superseded requests. [Server State: Query Keys and a Shared Cache](/lesson/react-patterns/server-state/query-cache)

## Goal

Filter the list on the server, keep the filter in the address bar so a reload or a shared link
opens the same view, page through long lists with task-api's cursors, and make sure a slow answer
for an old filter can never overwrite the list for the new one.

## What to build

1. **Query strings:** `listTasks(params)` puts the filters in the query with `URLSearchParams`
   and leaves out `undefined`, `null` and empty values. (Hand-built strings break on a cursor that
   contains `=` or `+`.)
2. **A Status filter:** a `<select>` labelled **Status** with the options `""` (All), `todo`,
   `doing` and `done`. Choosing one loads `GET /tasks?status=done`: the server filters, the
   browser does not hide rows.
3. **The URL:** keep the filter in `?status=...`. Read it from `window.location.search` before the
   first request (so a page opened at `/?status=doing` sends one request, already filtered) and
   write it with `history.pushState` when it changes. Listen to `popstate` so Back works.
4. **Load more:** when the answer has a `nextCursor`, show a **Load more** button. It loads
   `GET /tasks?cursor=<nextCursor>` (plus the filter) and appends the page after the rows you have.
   When `nextCursor` is `null`, hide the button. task-api's default page is 20 tasks.
5. **Races:** when the filter changes while the old request is still running, the old answer must
   not win. The effect's cleanup from step 1 already aborts it, if the filter is a dependency of
   the effect.

## Acceptance criteria

- [ ] `listTasks` puts the filters in the query string and leaves out empty ones
- [ ] A "Status" select filters the list through the request
- [ ] The status filter is kept in the address bar
- [ ] Opening the page with `?status=doing` starts with that filter
- [ ] "Load more" appends the next page and disappears after the last one
- [ ] A slow answer for an old filter never replaces the list for the new one

## If you are stuck

- [Filtering and sorting](/lesson/fullstack-crud/api-patterns/filtering-sorting),
  [Pagination](/lesson/fullstack-crud/api-patterns/pagination),
  [Pagination and Load More](/lesson/react-patterns/server-state/paginated-lists) and
  [Saved views](/lesson/crud-lists/list-states/saved-views).
- Initialise the state with a function, `useState(readStatus)`, so the URL is read once, before
  the first render.
- If "Load more" replaces the list, append: `[...current.items, ...page.items]`.
