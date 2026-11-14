## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. A list screen has distinct loading, empty, no-match (filters active), error and stale-but-showing states, each with its own message and action. [Loading, Empty, and Error States](/lesson/crud-lists/list-states/view-states)
2. Error boundaries catch errors thrown while rendering, not in event handlers or async code, so async failures must become state the UI renders. [Error Boundaries](/lesson/react-patterns/boundaries-suspense/error-boundaries)
3. Model fetch state as a status (idle, loading, success, error) and ignore or abort responses from superseded requests. [Fetching: States, Reducers, and Races](/lesson/react-state/effects-and-data/fetch-lifecycle)

## Goal

A screen that fetches data has at least four states: loading, empty, failed and ready. Step 1 only
drew the last one. Here you draw all four, so the learner never stares at a blank page wondering
whether something is wrong.

## What to build

Model the list as one state value, for example
`{ phase: 'loading' | 'ready' | 'error', items, nextCursor, error }`, instead of separate booleans
that can contradict each other (`loading` and `error` both true).

1. **Loading:** while the first page is on its way, show `<p role="status">Loading tasks…</p>`.
   `role="status"` makes screen readers announce it without moving focus.
2. **Empty:** when the answer has no items, say so ("No tasks yet."). An empty `<ul>` looks like a
   bug.
3. **Failed:** when `listTasks` rejects (not with an `AbortError`), show the `ApiError`'s message
   in an element with `role="alert"`, and a **Try again** button that loads the list again. A failed
   load is not an empty list: do not say "no tasks" when you could not find out.
4. **Ready:** the list from step 1. The loading message disappears once the list arrives.

A simple way to implement "Try again" is a counter in state that the effect depends on:
incrementing it re-runs the effect.

## Acceptance criteria

- [ ] While the first page loads, an element with `role="status"` says it is loading
- [ ] The loading message goes away when the list arrives
- [ ] An empty list says there are no tasks
- [ ] A failed load shows the server's message in an alert, and does not say "no tasks"
- [ ] A load that gets no answer at all shows an alert too
- [ ] "Try again" loads the list again after a failure

## If you are stuck

- [Conditional rendering](/lesson/react-fundamentals/components/conditional-rendering) covers
  the `&&` and ternary patterns; [View states](/lesson/crud-lists/list-states/view-states) covers
  why one `phase` value beats several booleans.
- If the alert never appears, check that your `.catch` sets the error state for every error that
  is not an `AbortError`, including `ApiError`s with status 0.
