import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

const recall = lesson('recall-deck', 'Recall Deck', `
## Studying with flashcards

Flashcards train **retrieval**: pulling an idea out of memory, which strengthens it much more than re-reading. Say your answer out loud (or write it) *before* flipping, then rate yourself honestly. A vague "I sort of knew it" counts as a miss.

### Worked example

Front: *"When does a list screen show \`no-matches\` instead of \`empty\`?"* Before flipping, give the full answer: "When the load succeeded with zero rows **and filters are active**; the fix to offer is Clear filters." If you only said "when there are no rows", you missed the part that decides the UI, so rate it lower.

This deck covers the whole course: view states, saved views, selection, select-all-matching, bulk actions and endpoints, inline edits and undoable deletes.

### Common mistakes

- Flipping first, then deciding you knew it.
- Rating generously, so the scheduler stops showing the cards you actually miss.
- Memorising the card's exact words. Explain the idea with a different example instead.
`, [
  flashcard({ slug: 'card-lab-reset', front: 'Which list-screen state resets when a filter changes, and which survives a sort change?', back: 'A filter change resets the page to 1 **and** clears the selection, because the result set changed. A sort change resets the page but keeps the selection, because it is the same rows reordered.', explanation: 'A selection must never include rows that no longer match the query; a bulk action would otherwise hit rows the user did not mean.', skills: ['state-management'] }),
  flashcard({ slug: 'card-lab-all-mode', front: 'How is "select all 2,431 matching" stored on the client?', back: '`{ mode: "all", excluded: [...] }`, meaning everything matching the current filters except the excluded ids. The request sends the filters plus the exclusions; the server resolves the rows within the user\'s access.', explanation: 'The client never needs every id.', skills: ['state-management'] }),
  flashcard({ slug: 'card-lab-bulk-200', front: 'A bulk endpoint processed every item but some failed. Which HTTP status, and where do the failures go?', back: '`200` with per-item results and a summary. Request-level errors (bad envelope, too many items) are `400`.', explanation: 'A request-level error code would make clients treat the successful items as failures.', skills: ['http-semantics'] }),
  flashcard({ slug: 'card-lab-row-queue', front: 'What does a per-row save queue guarantee?', back: 'At most one save in flight per row; edits made meanwhile are merged into one follow-up request. Responses therefore arrive in edit order and never overwrite newer values.', explanation: 'It trades a little latency for correctness.', skills: ['async-control-flow'] }),
  flashcard({ slug: 'card-lab-soft-delete', front: 'Why does a server-side soft delete beat a deferred client delete for a multi-device app?', back: 'Every device sees the delete immediately, the undo survives the tab closing, and a Trash view comes for free. The cost is a purge job and making every query exclude deleted rows.', explanation: 'Deferred deletes are local to one tab until the timer fires.', skills: ['data-integrity'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Studying with Parsons problems

A Parsons problem gives you the right lines in the wrong order, so you practise the **structure** of a solution without fighting syntax. Before you drag anything, say the steps out loud: what must happen first, what depends on what. Then find the line for each step. Distractors are near-copies of real lines with one decisive difference; read them character by character.

### Worked example

For \`toggleAllVisible\` the steps are: build a Set of the selection → decide whether every visible id is selected (with a non-empty guard) → either remove the visible ids or append the missing ones. A distractor might drop the \`visibleIds.length > 0\` guard. You can spot it by remembering the vacuous-truth trap from the selection lesson.

### Common mistakes

- Ordering lines by how they look instead of by data dependencies.
- Missing a distractor that differs from a real line by one token.
- Forgetting that early \`return\`s are part of the structure.
`, [
  parsonsEx({ slug: 'parsons-lab-list-view', title: 'Derive the view', prompt: 'Arrange `listView`. House rule: check `loading` first, then `error`.', lines: [
    'function listView({ status, items, hasFilters }) {',
    "  if (status === 'loading') return items === null ? 'loading' : 'refreshing';",
    "  if (status === 'error') return items === null ? 'error' : 'error-stale';",
    "  if (items.length === 0) return hasFilters ? 'no-matches' : 'empty';",
    "  return 'ready';",
    '}',
  ], hints: ['The zero-rows check needs `items` to be an array, which only the success path guarantees.'], explanation: 'Loading and error are decided first (they also cover `items === null`); only then is it safe to read `items.length`.', skills: ['state-management'] }),
  parsonsEx({ slug: 'parsons-lab-toggle-all', title: 'Header click', prompt: 'Arrange `toggleAllVisible`.', lines: [
    'function toggleAllVisible(visibleIds, selectedIds) {',
    '  const selected = new Set(selectedIds);',
    '  const all = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));',
    '  if (all) return selectedIds.filter((id) => !visibleIds.includes(id));',
    '  return [...selectedIds, ...visibleIds.filter((id) => !selected.has(id))];',
    '}',
  ], distractors: ['  const all = visibleIds.every((id) => selected.has(id));'], hints: ['Watch out for empty pages.'], explanation: 'The non-empty guard prevents an empty page from counting as "all selected". The distractor drops it.', skills: ['state-management'] }),
  parsonsEx({ slug: 'parsons-lab-run-bulk', title: 'Sequential batches', prompt: 'Arrange the loop of `runBulk`.', lines: [
    'for (let i = 0; i < ids.length; i += size) {',
    '  const batch = ids.slice(i, i + size);',
    '  try {',
    '    const { results } = await send(batch);',
    '    for (const r of results) byId.set(r.id, r);',
    '  } catch {',
    "    for (const id of batch) byId.set(id, { id, ok: false, error: 'network' });",
    '  }',
    '}',
  ], hints: ['The try/catch is per batch.'], explanation: 'Each batch is awaited inside its own try/catch, so one failure is attributed to its own ids and the loop continues.', skills: ['async-control-flow'] }),
  parsonsEx({ slug: 'parsons-lab-undo', title: 'Undo while pending', prompt: 'Arrange `undo(id)` for the deferred-delete queue.', lines: [
    'undo(id) {',
    '  if (!timers.has(id)) return false;',
    '  cancel(timers.get(id));',
    '  timers.delete(id);',
    '  return true;',
    '}',
  ], distractors: ['  timers.clear();'], hints: ['You need the handle before you forget it.'], explanation: 'Check pending, cancel using the stored handle, forget the id, report success. Deleting before cancelling would lose the handle; the distractor would forget every pending delete.', skills: ['closures'] }),
  parsonsEx({ slug: 'parsons-lab-classify', title: 'Classify a bulk item', prompt: 'Arrange the classification of one requested id (`row` is `byId.get(id)`).', lines: [
    "if (!row) return { id, status: 'not_found' };",
    "if (row.archived_at !== null) return { id, status: 'unchanged' };",
    "if (row.status === 'locked') return { id, status: 'locked' };",
    "return { id, status: 'archivable' };",
  ], hints: ['A retry of a completed archive must succeed even for a locked row.'], explanation: 'Missing first (it guards the rest), then already-archived (so retries succeed), then locked, then archivable.' }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Studying with completion problems

Each blank is one decision: a token, an operator, a status code, a state name. Read the whole template first and let the surrounding code tell you what the blank must be. If several answers seem possible, the lines after the blank usually rule all but one out.

### Worked example

Template: \`return items === null ? 'loading' : '___';\`, inside the \`status === 'loading'\` branch. The surrounding code distinguishes "nothing loaded yet" from "something loaded before", so the blank is the state that keeps the old rows on screen: \`refreshing\`.

### Common mistakes

- Filling the blank with what usually goes there instead of what this code needs.
- Ignoring the code after the blank.
- Writing a whole expression when the blank is a single token.
`, [
  fillEx({ slug: 'fill-lab-refreshing', title: 'Loading vs refreshing', prompt: 'Complete the view logic.', template: "if (status === 'loading') return items === ___ ? 'loading' : 'refreshing';\nif (items.length === 0) return hasFilters ? '___' : 'empty';", blanks: [['null'], ['no-matches']], hints: ['What is `items` before the first successful load?'], explanation: '`items` is null until the first success, and zero rows with filters active is `no-matches`.', skills: ['state-management'] }),
  fillEx({ slug: 'fill-lab-null-filter', title: 'Unassigned in SQL', prompt: 'Complete the filter for "unassigned" tasks.', template: "if (filter.assigneeId === null) where.push('assignee_id ___');\nelse { where.push('assignee_id = ?'); params.push(filter.assigneeId); }", blanks: [['IS NULL', 'is null']], hints: ['`= NULL` is never true in SQL.'], explanation: 'SQL compares NULL with `IS NULL`; `= NULL` evaluates to unknown and matches nothing.' }),
  fillEx({ slug: 'fill-lab-bulk-codes', title: 'Bulk envelope errors', mode: 'text', prompt: 'Fill in the status codes.', template: 'Body has no ids array: ___\nBody has 600 ids, the cap is 500: ___\nBest-effort run, 3 of 50 items locked: ___', blanks: [['400', '422'], ['400', '413', '422'], ['200']], hints: ['Request-level errors versus item-level results.'], explanation: 'Envelope problems are request-level 400s (some APIs use 413 or 422 for the cap); item failures inside a processed request still give 200 with per-item results.', skills: ['http-semantics'] }),
  fillEx({ slug: 'fill-lab-cell', title: 'Cell transitions', mode: 'text', prompt: 'Complete the cell state machine.', template: 'Escape while editing → mode ___\nCommit with an unchanged draft → mode ___\nSave failed → mode ___, draft is ___', blanks: [['view'], ['view'], ['error'], ['kept', 'preserved', 'unchanged', 'kept as typed', 'retained', 'kept intact']], hints: ['A failure never throws away what the user typed.'], explanation: 'Escape and no-op commits return to view without a request; failures keep the draft in the error mode.', skills: ['state-management'] }),
  fillEx({ slug: 'fill-lab-restore', title: 'A conditional restore', prompt: 'Complete the UPDATE so a restore cannot race the purge or cross owners.', template: "UPDATE tasks SET deleted_at = NULL\nWHERE id = ? AND ___ = ? AND deleted_at IS NOT NULL AND deleted_at ___ ?", blanks: [['owner_id'], ['>=']], hints: ['Who may restore, and until when?'], explanation: 'Scoping by owner and re-checking the window inside the UPDATE makes the write itself enforce the rules.', skills: ['data-integrity'] }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Studying with spot-the-bug

Each item gives a symptom and a short piece of code. Do not scan for lines that merely look suspicious. **Trace the symptom's input** through the code until the state goes wrong, and click the line where the fault is *caused*.

### Worked example

Symptom: "the header checkbox is checked on an empty page". Input: \`visibleIds = []\`. Trace: \`count\` is 0, \`visibleIds.length\` is 0, and \`count === visibleIds.length\` is true, so the function returns \`all\`. The faulty line is that comparison, which lacks a non-empty guard.

### Common mistakes

- Clicking where the wrong value is returned or displayed instead of where it is produced.
- Fixing an unrelated issue and missing the one the symptom describes.
- Reasoning abstractly instead of running the symptom's actual input.
`, [
  spotEx({ slug: 'spot-lab-page-kept', title: 'Filtering lands on an empty page', prompt: 'On page 7 of the results, the user filters by status and sees "No results", although 30 rows match (page 1 has them). Click the faulty line.', code: code`
    function listReducer(state, action) {
      if (action.type === 'setFilter') {
        const filters = { ...state.filters, [action.key]: action.value };
        return { ...state, filters, selected: [] };
      }
      return state;
    }
  `, bugLines: [4], hints: ['Which field should a filter change reset besides the selection?'], explanation: 'Line 4 clears the selection but keeps `page: 7`, which no longer exists for the smaller result set. Reset `page` to 1 as well.', skills: ['state-management'] }),
  spotEx({ slug: 'spot-lab-count-all', title: 'Wrong count in all mode', prompt: 'After choosing "select all 2,431 matching" and unticking 2 rows, the banner still says 2,431 selected. Click the faulty line.', code: code`
    function selectionCount(sel, total) {
      if (sel.mode === 'ids') return sel.ids.length;
      return total;
    }
  `, bugLines: [3], hints: ['What does the excluded list mean?'], explanation: 'Line 3 ignores the exclusions. In all mode the count is `total - excluded.length` (de-duplicated, never below 0).', skills: ['state-management'] }),
  spotEx({ slug: 'spot-lab-retry-permanent', title: 'Retry loops on locked tasks', prompt: 'Clicking Retry re-sends locked tasks forever, and they fail the same way each time. Click the faulty line.', code: code`
    function splitRetryable(results) {
      const retry = [];
      for (const r of results) {
        if (!r.ok) retry.push(r.id);
      }
      return retry;
    }
  `, bugLines: [4], hints: ['Which failures can succeed on a retry?'], explanation: 'Line 4 retries every failure. Only transient errors (network, timeout, rate_limited) should be retried; locked, not_found and forbidden are permanent.', skills: ['reliability'] }),
  spotEx({ slug: 'spot-lab-saved-columns', title: 'Renamed column lost the user\'s choice', prompt: 'The `owner` column was renamed to `assignee`. Users who had hidden it now see it again. (`renames` is `{ owner: "assignee" }`.) Click the faulty line.', code: code`
    function reconcileColumns(saved, defs, renames) {
      const known = new Set(defs.map((d) => d.id));
      const out = [];
      for (const col of saved) if (known.has(col.id)) out.push({ id: col.id, visible: col.visible });
      for (const d of defs) if (!out.some((c) => c.id === d.id)) out.push({ id: d.id, visible: d.defaultVisible });
      return out;
    }
  `, bugLines: [4], hints: ['Where should the rename be applied?'], explanation: 'Line 4 checks `col.id` without mapping it through `renames`, so `owner` is dropped as unknown and `assignee` is appended with its default. Map the id first: `const id = Object.hasOwn(renames, col.id) ? renames[col.id] : col.id` (a plain `renames[col.id] ?? col.id` would pick up `Object.prototype` members for ids like `constructor`).', skills: ['debugging'] }),
  spotEx({ slug: 'spot-lab-restore-owner', title: 'Restoring someone else\'s task', prompt: 'A user restored a task belonging to another account by calling `POST /tasks/88/restore`. Click the faulty line.', code: code`
    function restoreTask(db, id, ownerId, now, windowMs) {
      const info = db.prepare('UPDATE tasks SET deleted_at = NULL WHERE id = ? AND deleted_at >= ?').run(id, now - windowMs);
      return info.changes ? { ok: true } : { ok: false, error: 'not_found' };
    }
  `, bugLines: [2], hints: ['Where is `ownerId` used?'], explanation: 'The UPDATE on line 2 never scopes by owner, so any id inside the window can be restored by anyone. Add `AND owner_id = ?` and pass `ownerId`.', skills: ['authorization'] }),
]);

const matching = lesson('matching', 'Matching', `
## Studying with matching

Matching practises **discrimination**: telling apart ideas that sound alike. Several states in this course ("empty", "no-matches", "error-stale") or modes ("best-effort", "atomic") are easy to blur. Before you choose, name the single property that makes each left item unique, then look for the right-hand item that states exactly that property.

### Worked example

Left: *"error-stale"*. Its unique property: a refetch failed **while old rows are still on screen**. A right-hand option such as "first request failed" describes \`error\`, not \`error-stale\`. Matching on the shared word "error" gets it wrong; matching on "old rows exist" gets it right.

### Common mistakes

- Matching on shared words instead of meaning.
- Locking in early matches and forcing the last ones to fit.
- Choosing before reading every option on the right.
`, [
  matchEx({ slug: 'match-lab-states', title: 'State → UI', prompt: 'Match each view state to what the user should see.', pairs: [['loading', 'skeleton rows'], ['refreshing', 'old rows plus a small spinner'], ['error-stale', 'old rows plus a retry banner'], ['empty', 'onboarding and a create button'], ['no-matches', 'a clear-filters button']], hints: ['Do old rows exist? Are filters active?'], explanation: 'Each state has a distinct, more useful UI than a generic spinner or blank table.', skills: ['state-management'] }),
  matchEx({ slug: 'match-lab-results', title: 'Bulk item status → meaning', prompt: 'Match each per-item bulk status to its meaning.', pairs: [['archived', 'changed by this request'], ['unchanged', 'already in the target state; success'], ['locked', 'blocked by a rule; retry will not help'], ['not_found', 'missing or not visible to this user'], ['skipped', 'not applied because an atomic batch failed']], hints: ['Which ones count as success?'], explanation: 'Archived and unchanged are successes; locked and not_found are permanent failures; skipped only happens in atomic mode.', skills: ['http-semantics'] }),
  matchEx({ slug: 'match-lab-bugs', title: 'Symptom → cause', prompt: 'Match each symptom to its cause.', pairs: [['Table flashes on every refresh', 'items reset to null when a fetch starts'], ['Bulk action hit hidden rows', 'selection not cleared on filter change'], ['Older value reappears after quick edits', 'concurrent saves for one row'], ['Undo shows a row the server deleted', 'timer callback never forgot the id'], ['Checked header on an empty page', 'missing non-empty guard']], hints: ['Each cause is a lesson in this course.'], explanation: 'These five bugs account for most list-screen complaints, and each has a one-line fix.', skills: ['debugging'] }),
  matchEx({ slug: 'match-lab-mode', title: 'Selection mode → payload', prompt: 'Match each selection to the bulk request body it produces.', pairs: [['ids mode with 4, 9, 12', 'an ids array'], ['all mode with no exclusions', 'filter plus empty excludeIds'], ['all mode with 2 unticked rows', 'filter plus two excludeIds'], ['empty selection', 'no request at all']], hints: ['All mode always sends the filter.'], explanation: 'ids mode sends ids; all mode sends filters plus exceptions; nothing selected means no request.', skills: ['state-management'] }),
  matchEx({ slug: 'match-lab-tools', title: 'Problem → technique', prompt: 'Match each problem to the technique that solves it.', pairs: [['New columns hidden for old layouts', 'reconcile saved columns with current defs'], ['Rows created after "select all"', 'pin the selection with selectedAt or a max id'], ['Partial failures in a bulk run', 'per-item results and a summary'], ['Tab closes during the undo window', 'flush pending deletes on pagehide']], hints: ['Think of the lesson each problem came from.'], explanation: 'Each technique closes one specific gap between what the user saw and what the system does.', skills: ['state-management'] }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Studying with worked examples

A worked example shows an expert solution one step at a time and asks you to **predict the next step** before revealing it. The prediction is where the learning happens, so commit to an answer (even a guess) before you click. A wrong prediction is the most useful moment: re-read that step's text slowly.

### Worked example

Step: "The user has 3 rows selected on page 2 and types in the search box." Checkpoint: "What happens to the selection?" Predict with the course's rule (a filter change clears the selection): it is cleared, and the page resets to 1. The reveal confirms it and explains why: hidden selected rows would be hit by the next bulk action.

### Common mistakes

- Clicking through without predicting.
- Treating a wrong prediction as failure instead of a signal.
- Skipping the final step, which usually shows the finished solution.
`, [
  stepsEx({ slug: 'worked-lab-search-selection', title: 'Search with a selection', prompt: 'The user has rows 4 and 9 selected on page 2 and types "inv" into the search box.', steps: [
    { text: 'Typing dispatches `setFilter` with key `q`.', question: 'What happens to page and selection?', options: ['Page 1, selection cleared', 'Page 2 stays, and the selection is kept so the user does not lose work', 'Page 1, selection kept'], answer: 0 },
    { text: 'The result set changed, so both reset. The refetch starts with old rows still shown.', question: 'Which view state renders during the fetch?', options: ['refreshing', 'loading', 'empty'], answer: 0 },
    { text: '`refreshing`: old rows stay, dimmed. If zero rows match "inv", the view becomes `no-matches` with a Clear filters button, not the onboarding message.' },
  ], hints: ['Filter change → reset; old rows → refreshing.'], explanation: 'The reducer rules and the derived view work together so the screen stays stable and honest.', skills: ['state-management'] }),
  stepsEx({ slug: 'worked-lab-bulk-run', title: 'A bulk run with a flaky network', prompt: 'Archive 5 tasks in batches of 2; batch 2 rejects with a network error; task 1 is locked.', steps: [
    { text: 'Batch [1, 2] returns: 1 locked, 2 ok.', question: 'Batch [3, 4] rejects. What is recorded for 3 and 4?', options: ['network failures', 'nothing; the run stops', 'successes'], answer: 0 },
    { text: 'Both are marked `network`, and batch [5] still runs and succeeds.', question: 'What does Retry re-send?', options: ['3 and 4', '1, 3 and 4', 'all five'], answer: 0 },
    { text: 'Only transient failures are retried. The toast says "2 archived, 3 failed", and tasks 1, 3 and 4 stay selected. Task 1 shows "locked" with no retry offered.' },
  ], hints: ['Per-batch try/catch; transient-only retry.'], explanation: 'Honest summaries, scoped failures and targeted retries are what make bulk actions trustworthy.', skills: ['reliability'] }),
  stepsEx({ slug: 'worked-lab-all-matching', title: 'Resolving all matching on the server', prompt: 'Payload `{ filter: { status: "open" }, excludeIds: [6], selectedAt: 1000 }` for owner 1.', steps: [
    { text: 'The server builds `WHERE owner_id = ? AND created_at <= ? AND status = ? AND id NOT IN (?)`.', question: 'Where does `owner_id` come from?', options: ['The authenticated session', 'The payload, which the client fills in from the current account', 'The filter'], answer: 0 },
    { text: 'Access scope always comes from authentication, never from the request. The query returns the ids.', question: 'The count is 2,612 but the user confirmed 2,431. What now?', options: ['Ask the user to confirm the new count', 'Proceed silently, since the user already confirmed a selection', 'Fail with 500'], answer: 0 },
    { text: 'A large drift means the set changed meaningfully, so the client shows the new count and asks again. Small drifts can proceed if product decides so. Either way, rows created after `selectedAt` were never included.' },
  ], hints: ['Scope from auth; pin to the selection time.'], explanation: 'Server-side resolution must re-apply access control and guard against drift.', skills: ['authorization'] }),
  stepsEx({ slug: 'worked-lab-inline-fail', title: 'An inline edit that fails', prompt: 'A user edits a title cell from "Ship" to "Ship v2" and presses Enter; the server answers 403 "title is locked".', steps: [
    { text: 'Enter dispatches `commit`; the draft differs, so the mode becomes `saving` and the row saver sends the patch.', question: 'The save fails. What does the cell show?', options: ['"Ship v2" with the error message', '"Ship" (the stored value) with the error message below it', '"Ship" and no message'], answer: 0 },
    { text: 'The `error` mode keeps the draft. The user presses Escape.', question: 'What happens?', options: ['Back to view with "Ship"; no request', 'Another save attempt', 'The draft is saved anyway, since the user typed it on purpose'], answer: 0 },
    { text: 'Cancel restores the stored value without touching the server. If the user had instead typed again, the mode would go back to `editing` and the error would clear.' },
  ], hints: ['Failures keep the draft; Escape cancels.'], explanation: 'The cell machine keeps user input safe through failures and gives an obvious way out.', skills: ['state-management'] }),
  stepsEx({ slug: 'worked-lab-trash', title: 'Trash and purge', prompt: 'Restore window 30 days. A task was deleted 29 days ago; another 31 days ago.', steps: [
    { text: 'The user opens Trash and clicks Restore on the 29-day-old task.', question: 'Result?', options: ['Restored', 'expired', 'not_found'], answer: 0 },
    { text: 'It is still inside the window, so the conditional UPDATE succeeds. Now the 31-day-old task.', question: 'Result?', options: ['expired (or already purged)', 'Restored', 'not_deleted'], answer: 0 },
    { text: 'Outside the window: expired, and the nightly purge may already have removed it. The purge and the restore use the same window arithmetic, so a row is never purged while it can still be restored.' },
  ], hints: ['Same window for restore and purge.'], explanation: 'A single window definition shared by restore and purge keeps the two consistent.', skills: ['data-integrity'] }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
