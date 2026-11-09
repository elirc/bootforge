import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

const recall = lesson('recall-deck', 'Recall Deck', `
## Studying with flashcards

Flashcards practise **retrieval**: pulling an idea out of memory, which strengthens it far more than re-reading. The rule is to answer *before* you flip, out loud or on paper, and then rate yourself honestly. "I sort of knew it" is a miss.

### Worked example

Front: *"What does \`null\` mean in a merge-patch body?"* Before flipping, say the full answer: "Remove or clear that member, as opposed to leaving the key out, which means keep it." Then flip and compare. If you said only "clear it" and forgot the contrast with an absent key, rate it lower. The contrast is the part you will need when you debug a PATCH handler.

This deck covers the whole course: PATCH semantics, minimal patches, masks, field policies, JSON Patch, action endpoints and change history.

### Common mistakes

- Flipping first and then deciding you "knew it".
- Rating generously, so the scheduler stops showing cards you actually miss.
- Memorising the card's wording instead of the idea. Try explaining it with a different example.
`, [
  flashcard({ slug: 'card-three-states', front: 'Name the three states of a field in a PATCH body and what each one does.', back: 'Absent → keep the stored value. Present with `null` → clear it. Present with a value → validate and set it.', explanation: 'Every PATCH bug in this course comes from merging two of these states.', skills: ['http-semantics'] }),
  flashcard({ slug: 'card-put-vs-patch', front: 'What happens to a field that a PUT body leaves out?', back: 'It is reset to its default. A PUT body is the complete new representation. Server-owned fields (`id`, `createdAt`, `version`) still come from the server.', explanation: 'PUT keeping old values for omitted fields is PATCH behaviour under the wrong name.', skills: ['http-semantics'] }),
  flashcard({ slug: 'card-mask-absent', front: 'In a field-mask update, what happens to a path that is in the mask but has no value in the body?', back: 'It is cleared (set to null). The mask, not the body, decides what changes.', explanation: 'That explicitness is what masks add over merge patch.', skills: ['http-semantics'] }),
  flashcard({ slug: 'card-test-op', front: 'What is the JSON Patch `test` operation for?', back: 'A precondition: the value at a path must equal the given value, or the whole patch fails without applying anything.', explanation: 'It lets a client say "only if nobody changed it" per field.', skills: ['http-semantics'] }),
  flashcard({ slug: 'card-revert-check', front: 'When is reverting a history entry unsafe?', back: 'When the field no longer holds the entry\'s `to` value, because someone changed it since. A blind revert would destroy that newer change.', explanation: 'Safe reverts check `current === entry.to` first.', skills: ['data-integrity'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Studying with Parsons problems

A Parsons problem gives you the right lines in the wrong order. It isolates **structure**, the order of decisions, from syntax. Before dragging anything, say what the function must do first, second and last. Then look for the line that each step needs.

### Worked example

For a PATCH handler the skeleton is always: load the record (404 if missing) → validate the body (400) → check field policy (403) → no-op check → write → respond. Given shuffled lines, find the \`repo.get\` line first, because everything else depends on the record, then the validator call, and so on. A distractor will often swap the order of two checks, for example validating before loading, which turns a 404 into a 400 for missing records.

### Common mistakes

- Arranging by "what looks like code that goes together" instead of by data dependencies.
- Missing the distractor because it is almost identical to a real line. Read every character of near-duplicates.
- Forgetting that \`return\` after an error response is part of the structure.
`, [
  parsonsEx({ slug: 'parsons-policy-check', title: 'Forbidden fields', prompt: 'Arrange the lines into `forbiddenFields`, which judges the patch against the stored state.',
    lines: [
      'function forbiddenFields(patch, policy, role, state) {',
      '  return Object.keys(patch).filter((field) => {',
      '    const rule = Object.hasOwn(policy, field) ? policy[field] : null;',
      '    if (!rule || !rule.roles.includes(role)) return true;',
      '    return rule.states !== undefined && !rule.states.includes(state);',
      '  }).sort();',
      '}',
    ],
    distractors: ['    if (!rule) return false;'],
    hints: ['Unknown fields are forbidden, not allowed.'],
    explanation: 'Look up the rule, reject unknown or role-forbidden fields, then apply the state rule. The distractor would let any field without a rule through.', skills: ['authorization'] }),
  parsonsEx({ slug: 'parsons-atomic-patch', title: 'Atomic apply', prompt: 'Arrange the lines so a failing op leaves the input untouched.',
    lines: [
      'function applyPatchDoc(doc, ops) {',
      '  const out = structuredClone(doc);',
      '  for (let index = 0; index < ops.length; index++) {',
      '    const error = step(out, ops[index]);',
      '    if (error) return { ok: false, index, error };',
      '  }',
      '  return { ok: true, doc: out };',
      '}',
    ],
    distractors: ['  const out = doc;'],
    hints: ['Copy first; apply to the copy.'],
    explanation: 'Copy, apply each op to the copy, bail out on the first error. The distractor aliases the input, so a failure leaves earlier ops applied.', skills: ['immutability'] }),
  parsonsEx({ slug: 'parsons-normalize', title: 'Normalise a form', prompt: 'Arrange the lines into `normalizeFormValues`.',
    lines: [
      'function normalizeFormValues(values, optional) {',
      '  const out = {};',
      '  for (const [key, value] of Object.entries(values)) {',
      "    if (typeof value !== 'string') { out[key] = value; continue; }",
      '    const trimmed = value.trim();',
      "    out[key] = trimmed === '' && optional.includes(key) ? null : trimmed;",
      '  }',
      '  return out;',
      '}',
    ],
    hints: ['Non-strings pass through before any trimming.'],
    explanation: 'Non-strings are copied, strings are trimmed, and emptied optional fields become an explicit null.', skills: ['forms'] }),
  parsonsEx({ slug: 'parsons-action-order', title: 'Action handler checks', prompt: 'Arrange the body of an action handler. House rules: an unknown action is rejected before any database read, the role check runs on a loaded record, and a retried action that already happened returns 200.',
    lines: [
      "if (!Object.hasOwn(actions, name)) return res.status(404).json({ error: { code: 'unknown_action' } });",
      'const action = actions[name];',
      'const record = repo.get(id);',
      "if (!record) return res.status(404).json({ error: { code: 'not_found' } });",
      "if (action.roles && !action.roles.includes(req.user.role)) return res.status(403).json({ error: { code: 'forbidden' } });",
      'if (record.status === action.to) return res.status(200).json(record);',
      "if (!action.from.includes(record.status)) return res.status(409).json({ error: { code: 'invalid_transition' } });",
    ],
    hints: ['`action` can only be read after the name is known to be valid.', 'The already-done check must come before the wrong-state check.'],
    explanation: 'Unknown action, look up the action, load the record, missing record, role, already-done, wrong state. If the 409 check came before the already-done check, a retried cancel would fail; if the role check came after it, a member could get a 200 for an approve they may not make.', skills: ['http-semantics'] }),
  parsonsEx({ slug: 'parsons-revert-entry', title: 'Safe revert', prompt: 'Arrange the lines into `revertEntry`.',
    lines: [
      'function revertEntry(current, entry) {',
      '  const now = Object.hasOwn(current, entry.field) ? current[entry.field] : null;',
      "  if (JSON.stringify(now) !== JSON.stringify(entry.to)) return { ok: false, reason: 'changed-since', current: now };",
      '  return { ok: true, patch: { [entry.field]: entry.from } };',
      '}',
    ],
    distractors: ["  if (JSON.stringify(now) !== JSON.stringify(entry.from)) return { ok: false, reason: 'changed-since', current: now };"],
    hints: ['The field must still hold what the entry wrote.'],
    explanation: 'Compare against `entry.to`; only then is it safe to restore `entry.from`. The distractor compares against the wrong side.', skills: ['data-integrity'] }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Studying with completion problems

Fill-in exercises hide one decision at a time inside working code or definitions. Before typing, read the whole template and work out what the blank *must* be for the surrounding lines to make sense. Each blank is a single decision: an operator, a method name, or a status code.

### Worked example

Template: \`if (!Object.___(body, key)) return 'keep';\`. The surrounding code is asking "is the key present?", not "is the value truthy?", so the blank is \`hasOwn\`. If you were tempted to write \`keys\`, notice that \`Object.keys(body, key)\` does not answer a yes/no question at all.

### Common mistakes

- Filling the blank with what "usually" goes there instead of what this code needs.
- Ignoring the code after the blank, which often constrains it (a later \`return\` shape, a later variable use).
- Typing a whole expression when the blank is one token.
`, [
  fillEx({ slug: 'fill-presence', title: 'Presence, not truthiness', prompt: 'Complete the intent reader.', template: "function fieldIntent(body, field) {\n  if (!Object.___(body, field)) return 'keep';\n  return body[field] === ___ ? 'clear' : 'set';\n}", blanks: [['hasOwn'], ['null']], hints: ['Which Object method asks about an own key?'], explanation: '`Object.hasOwn` tests presence; `null` means clear. Everything else, falsy values included, is a set.', skills: ['crud-validation'] }),
  fillEx({ slug: 'fill-status-codes', title: 'Update status codes', mode: 'text', prompt: 'Fill in the status code for each outcome.', template: 'PATCH body fails validation: ___\nReviewer patches a field they may not write: ___\nApprove a draft (wrong state): ___\nRetry cancel on an already cancelled order: ___', blanks: [['400', '422'], ['403'], ['409'], ['200']], hints: ['Bad input, not allowed, conflicts with state, already done.'], explanation: 'Validation is 400 (or 422 in APIs that use it), a policy violation is 403, a wrong-state transition is 409, and a repeated action that already took effect is a 200 no-op.', skills: ['http-semantics', 'error-contracts'] }),
  fillEx({ slug: 'fill-mask-prefix', title: 'Prefix at a dot boundary', prompt: 'Complete the allowed-path check so `address` allows `address.city` but not `addressLine`.', template: "const ok = (path) => allowed.some((a) => path === a || path.startsWith(a + ___));", blanks: [["'.'", '"."']], hints: ['What character separates path segments?'], explanation: 'Appending the separator stops `address` from matching every key that merely starts with the same letters.', skills: ['authorization'] }),
  fillEx({ slug: 'fill-tx', title: 'Update + audit transaction', prompt: 'Complete the transaction control.', template: "db.exec('___');\ntry {\n  update.run(...values, id);\n  for (const e of entries) insert.run(...e);\n  db.exec('COMMIT');\n} catch {\n  db.exec('___');\n}", caseSensitive: false, blanks: [['BEGIN', 'BEGIN TRANSACTION', 'BEGIN IMMEDIATE', 'BEGIN DEFERRED'], ['ROLLBACK', 'ROLLBACK TRANSACTION']], hints: ['Open, then undo on failure.'], explanation: 'One transaction around both writes means a constraint failure or an audit failure leaves no trace in either table.', skills: ['sql-transactions'] }),
  fillEx({ slug: 'fill-array-index', title: 'JSON Patch array bounds', mode: 'text', prompt: 'Complete the bounds rules for an array of length n.', template: '`add` at index i is valid when 0 <= i <= ___.\n`remove` at index i is valid when 0 <= i < ___.\nThe special index for appending is ___.', blanks: [['n'], ['n'], ['-', '"-"']], hints: ['You can insert after the last element, but only remove an element that exists.'], explanation: 'Add may target position n (the end); remove and replace need an existing element. `-` appends.', skills: ['http-semantics'] }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Studying with spot-the-bug

Each exercise gives you a symptom (an input and the wrong result) and a short piece of code. Resist scanning for "suspicious" lines. Instead, **trace the symptom's input** through the code line by line until the state goes wrong. Click the line where the fault is *caused*, which is not always where it shows up.

### Worked example

Symptom: "clearing the due date is ignored". Input body \`{ dueDate: null }\`. Trace: the loop reaches \`dueDate\`; the condition \`if (body[key])\` evaluates \`null\` as falsy; the assignment is skipped. The cause is the condition, not the loop or the return.

### Common mistakes

- Clicking the line where the wrong value is *returned* rather than where it was produced.
- Fixing a second, unrelated bug and missing the one the symptom describes.
- Not running the symptom's actual input. Abstract reading misses falsy and shifted-index cases.
`, [
  spotEx({ slug: 'spot-lab-validate-order', title: 'Missing tasks return 400', prompt: 'This API\'s documented contract is "a missing task is always 404, whatever the body". `PATCH /tasks/999` with an invalid body returns 400. Click the check that runs too early.', code: code`
    function patchTask(req, res) {
      const result = validate(req.body);
      if (!result.ok) return res.status(400).json({ errors: result.errors });
      const task = repo.get(Number(req.params.id));
      if (!task) return res.status(404).end();
      return res.json(repo.update(task.id, result.value));
    }
  `, bugLines: [2], hints: ['Which check runs first?'], explanation: 'Validation on line 2 runs before the lookup, so a missing task with a bad body reports 400. Under this contract, load the record first. (Validating first is a legitimate design that saves a read, as in *Project: Task Tracker API*, but then the contract must say that a bad body wins over a missing task.)', skills: ['http-semantics'] }),
  spotEx({ slug: 'spot-lab-diff-removed', title: 'Emptied fields keep their old value', prompt: 'The form removes the `phone` key when the user deletes the number, but the saved contact still has the old phone. Click the faulty line.', code: code`
    function diffPatch(original, edited) {
      const patch = {};
      for (const key of Object.keys(edited)) {
        if (JSON.stringify(original[key]) !== JSON.stringify(edited[key])) patch[key] = edited[key];
      }
      return patch;
    }
  `, bugLines: [3], hints: ['Which keys does the loop visit?'], explanation: 'Line 3 only visits keys of `edited`, so a removed key is never seen and no `null` is sent. Loop over the union of both key sets and emit `null` for removals.', skills: ['data-transformation'] }),
  spotEx({ slug: 'spot-lab-test-identity', title: 'test always fails on arrays', prompt: 'A JSON Patch with `{ op: "test", path: "/tags", value: ["a"] }` fails even though tags is `["a"]`. Click the faulty line.', code: code`
    function testValue(doc, keys, value) {
      let cur = doc;
      for (const key of keys) {
        if (cur === null || typeof cur !== 'object' || !Object.hasOwn(cur, key)) return false;
        cur = cur[key];
      }
      return cur === value;
    }
  `, bugLines: [7], hints: ['How does `===` compare two arrays?'], explanation: 'Line 7 compares by identity. Two different arrays with the same items are never `===`. Compare structurally.', skills: ['debugging'] }),
  spotEx({ slug: 'spot-lab-audit-noop', title: 'History full of "changed X from A to A"', prompt: 'Every save writes audit rows for every field, including unchanged ones. Click the faulty line.', code: code`
    function auditFor(before, patch, actor, at) {
      const entries = [];
      for (const field of Object.keys(patch)) {
        if (field in before) entries.push({ field, from: before[field], to: patch[field], actor, at });
      }
      return entries;
    }
  `, bugLines: [4], hints: ['What should the condition compare?'], explanation: 'Line 4 checks that the field exists instead of checking that its value changed. Use `before[field] !== patch[field]` (or a structural comparison) so no-op fields produce no entry.', skills: ['data-integrity'] }),
  spotEx({ slug: 'spot-lab-retry-409', title: 'Retried cancels fail', prompt: 'A client retries `POST /orders/9/cancel` after a timeout and gets 409, although the order is cancelled. Click the check that runs too early.', code: code`
    function cancel(order) {
      if (!['pending', 'paid'].includes(order.status)) return { status: 409 };
      if (order.status === 'cancelled') return { status: 200, order };
      return { status: 200, order: { ...order, status: 'cancelled' } };
    }
  `, bugLines: [2], hints: ['Which check must run first for a retry to succeed?'], explanation: 'Line 2 rejects every status outside `from`, including the target state, so line 3 is unreachable for a cancelled order. Check "already cancelled" before the transition check.', skills: ['idempotency'] }),
]);

const matching = lesson('matching', 'Matching', `
## Studying with matching

Matching practises **discrimination**: telling apart ideas that sound alike. Merge patch, field masks, JSON Patch and PUT all "update a resource". The skill is knowing which property separates them. Before choosing, name the one feature that makes each left item unique, then find the right item that states it.

### Worked example

Left: *"Field mask"*. Its unique property is that an explicit list of paths decides what changes. Right options include "mirrors the document; null deletes" (merge patch) and "the complete new representation" (PUT). Only one right item names the explicit list, so that is the match. Matching by keyword ("mask" ↔ "masked") fails as soon as the options are reworded.

### Common mistakes

- Matching by shared words instead of shared meaning.
- Locking in early matches and forcing the last ones to fit. Revisit the earlier choices.
- Not reading all right-hand options before choosing.
`, [
  matchEx({ slug: 'match-lab-status', title: 'Outcome → status', prompt: 'Match each update outcome to its status code.', pairs: [['Body has an unknown field', '400'], ['Member edits a manager-only field', '403'], ['Record does not exist', '404'], ['Transition from the wrong state', '409'], ['Patch changes nothing', '200']], hints: ['Bad input, not allowed, missing, conflict, success.'], explanation: 'Each outcome has a distinct meaning, and the codes let a client react without parsing messages. A no-op is still a successful request.', skills: ['http-semantics'] }),
  matchEx({ slug: 'match-lab-bugs', title: 'Symptom → cause', prompt: 'Match each symptom to its most likely cause.', pairs: [['Cannot set an estimate to 0', 'truthiness check instead of presence'], ['Every array field shows as changed', 'identity comparison of arrays'], ['Failed patch half-applied', 'mutating the stored document'], ['Locked field edited via status change', 'policy checked against patched state'], ['Old secrets in audit rows', 'redacting only the new value']], hints: ['Each cause is a lesson in this course.'], explanation: 'These are the five recurring update-path bugs; each has a one-line fix once you know the cause.', skills: ['debugging'] }),
  matchEx({ slug: 'match-lab-history', title: 'History feature → technique', prompt: 'Match each history feature to the technique it needs.', pairs: [['As-of view', 'undo newer entries, newest first'], ['Safe revert', 'check the field still holds the entry\'s to value'], ['Timeline grouping', 'group by save id or actor and time'], ['Consistent history', 'same transaction as the update']], hints: ['Think about what goes wrong without each technique.'], explanation: 'Each technique prevents a specific failure: wrong reconstructed values, clobbered newer edits, noisy timelines and history that disagrees with data.', skills: ['data-integrity'] }),
  matchEx({ slug: 'match-lab-ops', title: 'JSON Patch op → precondition', prompt: 'Match each JSON Patch op on an object member to its precondition.', pairs: [['add', 'the parent must exist'], ['replace', 'the member must already exist'], ['remove', 'the member must exist; it is deleted'], ['test', 'the value at the path must equal the given value']], hints: ['Only one op may create a member.'], explanation: 'Add creates or overwrites; replace and remove require the member; test only checks.', skills: ['http-semantics'] }),
  matchEx({ slug: 'match-lab-fields', title: 'Field kind → PATCH handling', prompt: 'Match each kind of field to how a PATCH handler treats it.', pairs: [['id, createdAt', 'read-only: reject'], ['title (required)', 'null is rejected'], ['notes (optional)', 'null clears it'], ['status', 'only via action endpoints'], ['amount after submission', 'locked by the state policy']], hints: ['Who owns each field, and when?'], explanation: 'Server-owned fields are read-only, required fields cannot be cleared, optional ones can, transitions go through actions, and state policies lock fields over time.', skills: ['crud-validation'] }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Studying with worked examples

Worked examples show an expert solution one step at a time and ask you to **predict the next step** before it is revealed. The prediction is the learning: it forces you to apply the idea, and the reveal gives immediate feedback. Commit to an answer (even a guess) before clicking.

### Worked example

Step: "The policy says \`amount\` is draft-only. The stored expense is submitted; the patch is \`{ status: 'draft', amount: 1 }\`." Checkpoint: "Is the patch allowed?" Predict using the course's rule (judge against the stored state): no, because \`amount\` is locked in \`submitted\`, and \`status\` has no PATCH rule at all. The reveal confirms it and explains the trap.

### Common mistakes

- Clicking through without predicting, which turns the exercise into reading.
- Treating a wrong prediction as failure. It is the most useful moment, so re-read that step's explanation.
- Skipping the final step, which usually shows the complete solution.
`, [
  stepsEx({ slug: 'worked-lab-patch-pipeline', title: 'A PATCH request end to end', prompt: 'Follow `PATCH /expenses/5` with `{ "notes": "ok", "amount": 90 }` from a member. The expense is submitted.', steps: [
    { text: 'The client normalised and diffed the form before sending, so the body contains only changed fields. The server loads expense 5 first.', question: 'What is checked next?', options: ['The body against the schema (validation)', 'The field policy for the member role and the stored status', 'The no-op check'], answer: 0 },
    { text: 'Validation passes: both fields are known and have the right types. Next is the field policy, judged against the stored status `submitted`.', question: 'What does the policy say?', options: ['403: amount is forbidden in submitted', '200: both fields are writable by members', '409: wrong state'], answer: 0 },
    { text: 'The policy rejects the whole request with `{ code: "forbidden_fields", fields: ["amount"] }`. Nothing is written and no audit rows appear. The UI, which renders from the same policy, should have shown `amount` as locked in the first place.' },
  ], hints: ['Load, validate, policy, no-op, write.'], explanation: 'The pipeline order guarantees each failure gets its own precise response and that rejected requests leave no trace.', skills: ['authorization', 'http-semantics'] }),
  stepsEx({ slug: 'worked-lab-mask', title: 'Applying a mask', prompt: 'Stored `{ title: "A", dueDate: "2026-12-01", owner: { id: 1, name: "Ana" } }`, update `{ title: "B", owner: { id: 2 } }`, mask `owner.id,dueDate`.', steps: [
    { text: 'Walk the mask paths. First `dueDate`: it is in the mask.', question: 'Is there a value for dueDate in the update?', options: ['No, so it is cleared to null', 'Yes, because masked paths without a value keep 2026-12-01', 'The mask is invalid'], answer: 0 },
    { text: '`dueDate` becomes null. Next `owner.id`: the update has `owner.id = 2`.', question: 'What happens to owner.name?', options: ['It survives as "Ana"', 'It is cleared', 'It becomes undefined'], answer: 0 },
    { text: 'Only the masked leaf changes, so `owner` is `{ id: 2, name: "Ana" }`. Finally `title: "B"` is in the body but not in the mask, so it is ignored. Result: `{ title: "A", dueDate: null, owner: { id: 2, name: "Ana" } }`.' },
  ], hints: ['The mask decides.'], explanation: 'Masks set present paths, clear absent ones, and ignore unmasked values. That is all there is to it.', skills: ['http-semantics'] }),
  stepsEx({ slug: 'worked-lab-json-patch', title: 'A JSON Patch with a test', prompt: 'Doc `{ status: "open", tags: ["a", "b"] }`, patch `[remove /tags/0, test /status = "open", add /tags/- "z"]`.', steps: [
    { text: 'Op 0 removes index 0 from the copy.', question: 'What are the tags now?', options: ['["b"]', '["a"]', '["a", "b"]'], answer: 0 },
    { text: 'Tags are `["b"]`. Op 1 tests the status.', question: 'Does the test pass?', options: ['Yes, status is still open', 'No, the tags changed', 'Tests are skipped after a remove'], answer: 0 },
    { text: 'It passes. Op 2 appends `z`: `{ status: "open", tags: ["b", "z"] }`. If the status had been `closed`, the result would be `{ ok: false, index: 1, error: "test failed" }` and the stored doc unchanged.' },
  ], hints: ['Each op sees the result of the previous one.'], explanation: 'Sequential application on a copy, with test as a precondition, is the whole semantics of atomic JSON Patch.', skills: ['http-semantics'] }),
  stepsEx({ slug: 'worked-lab-as-of', title: 'Reconstructing a past state', prompt: 'Current `{ tier: "enterprise", seats: 10 }`. Entries: tier free→pro at 10, seats 5→10 at 15, tier pro→enterprise at 20. What was the state at t=12?', steps: [
    { text: 'Undo entries newer than 12, newest first. First the t=20 entry.', question: 'What is tier after undoing it?', options: ['pro', 'free', 'enterprise'], answer: 0 },
    { text: 'Tier goes back to `pro`. Next, the t=15 entry.', question: 'What are seats after undoing it?', options: ['5', '10', '15'], answer: 0 },
    { text: 'Seats go back to 5. The t=10 entry is not newer than 12, so it stays applied. State at t=12: `{ tier: "pro", seats: 5 }`.' },
  ], hints: ['Only entries after t are undone.'], explanation: 'Undoing newest-first restores each field to its value at the target time.', skills: ['data-transformation'] }),
  stepsEx({ slug: 'worked-lab-shape', title: 'Choosing an update shape', prompt: 'Requirement: "Mark a support ticket resolved; resolving records a resolution note and emails the requester."', steps: [
    { text: 'Ask first: is this a plain field edit, or a business transition with rules and side effects?', question: 'Which is it?', options: ['A transition: rules, stamp, email', 'A plain field edit of the status column, like any other PATCH', 'A full replacement'], answer: 0 },
    { text: 'It is a transition, so use an action endpoint: `POST /tickets/:id/resolve` with `{ note }`.', question: 'The ticket is already resolved and the client retries. Response?', options: ['200 with the ticket, no new email', '409 invalid_transition, because the ticket is not in an open state', '500'], answer: 0 },
    { text: 'Already in the target state → a safe 200 with no new side effect. Wrong states (for example `closed`) → 409. The email goes out via an outbox row written in the same transaction as the state change.' },
  ], hints: ['Rules + side effects → action.'], explanation: 'Classifying the requirement first makes the shape obvious, and the idempotent "already there" rule makes retries harmless.', skills: ['http-semantics'] }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
