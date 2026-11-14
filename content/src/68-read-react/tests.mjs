import { code, retrieve } from '../_lib.mjs';
import { testEx } from '../_testing.mjs';

// Wave 15 (c19b): "write the failing test" items for Reading React. React components are graded with
// componentEx (see twins.mjs); these test the plain-JavaScript logic that the lessons' components contain
// (URL state, debounce, latest-response-wins, draft rules, list views, immutable helpers, pricing), each
// wrapped in retrieve() for one of testing-quality's ideas. Keyed by '<module>/<lesson>'.

const SUITES = 'testing-quality/test-writing/suites-judged-by-bugs-caught';
const BOUNDARIES = 'testing-quality/test-design/test-boundaries';
const ERRORS = 'testing-quality/assertions/assert-the-error';
const skills = ['testing', 'test-design', 'code-reading'];

export const TEST_ITEMS = {
  'render-model/renders-and-state': [
    retrieve(SUITES, testEx({
      slug: 'test-add-tag', title: 'Write the tests: an immutable add', difficulty: 2, tier: 'core', subject: 'tags.js', skills,
      implementation: code`
        export function addTag(tags, tag) {
          return tags.includes(tag) ? tags : [...tags, tag];
        }
      `,
      bugs: [
        { name: 'pushes into the array it was given', replace: ['[...tags, tag]', '(tags.push(tag), tags)'] },
        { name: 'adds a tag that is already there', replace: ['tags.includes(tag) ? tags : [...tags, tag]', '[...tags, tag]'] },
        { name: 'returns a new array even when nothing changed', replace: ['tags.includes(tag) ? tags :', 'tags.includes(tag) ? [...tags] :'], hidden: true },
      ],
      prompt: '`addTag` feeds `setTags(addTag(tags, tag))` in a component. React re-renders only when it gets a **different** array, so the helper must return a new array when it adds a tag, and the **same** array when the tag is already there. Write tests that pin both, and that the input array is never changed.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { addTag } from './tags.js';

        test('adding returns a new array and leaves the input alone', () => {
          const tags = Object.freeze(['news']);
          const next = addTag(tags, 'urgent');
          assert.deepEqual(next, ['news', 'urgent']);
          assert.notEqual(next, tags);
        });

        test('a tag that is already there returns the same array', () => {
          const tags = ['news'];
          assert.equal(addTag(tags, 'news'), tags);
        });
      `,
      hints: ['`Object.freeze` makes an in-place push throw.', 'Use `assert.equal` (identity) for "the same array" and `assert.notEqual` for "a new one".'],
      explanation: 'Two identity assertions carry this suite: `notEqual` for a real change (React must see a new reference) and `equal` for a no-op (React can skip the render). A frozen input turns "mutates its argument" into a loud failure. Checking only the contents (`deepEqual`) would pass against all three bugs.',
    })),
  ],
  'render-model/effects': [
    retrieve(SUITES, testEx({
      slug: 'test-feed-subscription', title: 'Write the tests: subscribe and unsubscribe', difficulty: 2, tier: 'core', subject: 'feed.js', skills,
      implementation: code`
        export function createFeed() {
          const listeners = new Set();
          return {
            subscribe(fn) {
              listeners.add(fn);
              return () => listeners.delete(fn);
            },
            publish(value) {
              for (const fn of listeners) fn(value);
            },
            size: () => listeners.size,
          };
        }
      `,
      bugs: [
        { name: 'unsubscribe does nothing', replace: ['return () => listeners.delete(fn);', 'return () => {};'] },
        { name: 'unsubscribe removes every listener', replace: ['return () => listeners.delete(fn);', 'return () => listeners.clear();'] },
        { name: 'publishes only to the first listener', replace: ['for (const fn of listeners) fn(value);', 'const [first] = listeners; if (first) first(value);'], hidden: true },
      ],
      prompt: 'An effect does `return feed.subscribe(onPrice)`, so the function `subscribe` returns **is** the effect\'s cleanup. Write tests for the contract the effect relies on: every subscriber receives each value, and unsubscribing removes exactly that one listener and no other.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { createFeed } from './feed.js';

        test('every subscriber receives the value', () => {
          const feed = createFeed();
          const a = [];
          const b = [];
          feed.subscribe((v) => a.push(v));
          feed.subscribe((v) => b.push(v));
          feed.publish(42);
          assert.deepEqual([a, b], [[42], [42]]);
        });

        test('unsubscribing removes only that listener', () => {
          const feed = createFeed();
          const kept = [];
          const stop = feed.subscribe(() => {});
          feed.subscribe((v) => kept.push(v));
          stop();
          feed.publish(7);
          assert.equal(feed.size(), 1);
          assert.deepEqual(kept, [7]);
        });
      `,
      hints: ['Use two subscribers, so "removes one" and "removes all" give different answers.', 'Publish after unsubscribing and check who still hears it.'],
      explanation: 'With one subscriber, "unsubscribe removes it" and "unsubscribe clears everything" look the same, so the suite needs two. Checking both `size()` and who still receives a value pins exactly what an effect cleanup must undo, no less (a leak) and no more (another component goes deaf).',
    })),
  ],
  'crud-ui/data-hooks': [
    retrieve(SUITES, testEx({
      slug: 'test-latest-wins', title: 'Write the tests: only the latest response counts', difficulty: 2, tier: 'core', subject: 'latest.js', skills,
      implementation: code`
        export function latestOnly(load) {
          let current = 0;
          return async (...args) => {
            const ticket = ++current;
            const result = await load(...args);
            return ticket === current ? { stale: false, result } : { stale: true };
          };
        }
      `,
      bugs: [
        { name: 'never marks a response as stale', replace: ['return ticket === current ? { stale: false, result } : { stale: true };', 'return { stale: false, result };'] },
        { name: 'takes its ticket after the response arrives', replace: ['const ticket = ++current;\n    const result = await load(...args);', 'const result = await load(...args);\n    const ticket = ++current;'] },
        { name: 'returns the promise instead of the result', replace: ['const result = await load(...args);', 'const result = load(...args);'], hidden: true },
      ],
      prompt: '`latestOnly(load)` wraps a loader so that a data hook can drop responses from requests that were superseded (the race guard of the lesson, outside React). Write tests with a loader you control (`(ms, value) => new Promise((r) => setTimeout(() => r(value), ms))`): a slow first request and a fast second one, and a single request on its own.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { latestOnly } from './latest.js';

        const slow = (ms, value) => new Promise((r) => setTimeout(() => r(value), ms));

        test('a slower earlier request is stale, the later one is not', async () => {
          const get = latestOnly(slow);
          const [first, second] = await Promise.all([get(30, 'one'), get(5, 'two')]);
          assert.deepEqual(first, { stale: true });
          assert.deepEqual(second, { stale: false, result: 'two' });
        });

        test('a single request returns its result', async () => {
          const get = latestOnly(slow);
          assert.deepEqual(await get(1, 'only'), { stale: false, result: 'only' });
        });
      `,
      hints: ['Start two requests before either finishes, with the first one slower.', 'Compare whole objects with `deepEqual`, so a promise in `result` fails.'],
      explanation: 'Races are tested by controlling time: two overlapping requests where the older one finishes last. The single-request test looks trivial, yet it is the one that catches the missing `await` (a Promise is not `"only"`), which is the async bug shape most likely to slip into this code.',
    })),
  ],
  'crud-ui/edit-forms': [
    retrieve(ERRORS, testEx({
      slug: 'test-draft-rules', title: 'Write the tests: draft validation and dirty state', difficulty: 2, tier: 'core', subject: 'draft.js', skills,
      implementation: code`
        export function isDirty(draft, task) {
          return draft.title !== task.title || draft.notes !== task.notes || Number(draft.estimate) !== task.estimate;
        }

        export function validateDraft(draft) {
          const errors = {};
          if (!draft.title.trim()) errors.title = 'Title is required';
          const estimate = Number(draft.estimate);
          if (draft.estimate.trim() === '' || !Number.isInteger(estimate) || estimate < 0) errors.estimate = 'Estimate must be a whole number';
          return errors;
        }
      `,
      bugs: [
        { name: 'compares the estimate as a string', replace: ['Number(draft.estimate) !== task.estimate', 'draft.estimate !== task.estimate'] },
        { name: 'accepts a title of spaces', replace: ['if (!draft.title.trim())', 'if (!draft.title)'] },
        { name: 'accepts a cleared estimate', replace: ["draft.estimate.trim() === '' || ", ''] },
        { name: 'rejects an estimate of 0', replace: ['estimate < 0', 'estimate <= 0'], hidden: true },
      ],
      prompt: 'These are the edit form\'s rules, pulled out of the component. A draft holds the input **strings** (`{ title, notes, estimate: "3" }`); a task holds the saved values (`estimate: 3`). `validateDraft` returns an object of field errors (empty when valid). Write tests that assert the **exact** errors: which field, and which message.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { isDirty, validateDraft } from './draft.js';

        const task = { title: 'Docs', notes: '', estimate: 3 };

        test('a draft copied from the task is not dirty', () => {
          assert.equal(isDirty({ title: 'Docs', notes: '', estimate: '3' }, task), false);
        });

        test('blank title and cleared estimate give both field errors', () => {
          assert.deepEqual(validateDraft({ title: '   ', notes: '', estimate: '' }), {
            title: 'Title is required',
            estimate: 'Estimate must be a whole number',
          });
        });

        test('0 is a valid estimate', () => {
          assert.deepEqual(validateDraft({ title: 'Docs', notes: '', estimate: '0' }), {});
        });
      `,
      hints: ['Build the draft the way the form does: the estimate is the string `"3"`.', 'Assert the whole errors object with `deepEqual`, not just "has errors".', 'Which estimate sits exactly on the boundary?'],
      explanation: 'Asserting the full errors object is what makes each bug visible: a check like `Object.keys(errors).length > 0` passes when only one of the two errors appears, or when the wrong field is flagged. The `"0"` case is the boundary of "a whole number of at least 0", and the string `"3"` is the type boundary between a draft and a record.',
    })),
    retrieve(SUITES, testEx({
      slug: 'test-draft-fields', title: 'Write the tests: field updates and the payload', difficulty: 2, subject: 'fields.js', skills,
      implementation: code`
        export function setField(draft, field, value) {
          return { ...draft, [field]: value };
        }

        export function toPayload(task, draft) {
          return { ...task, title: draft.title.trim(), notes: draft.notes, estimate: Number(draft.estimate) };
        }
      `,
      bugs: [
        { name: 'drops the other fields', replace: ['return { ...draft, [field]: value };', 'return { [field]: value };'] },
        { name: 'changes the draft it was given', replace: ['return { ...draft, [field]: value };', 'return Object.assign(draft, { [field]: value });'] },
        { name: 'sends the title untrimmed', replace: ['title: draft.title.trim()', 'title: draft.title'], hidden: true },
      ],
      prompt: '`setField` is what each input\'s `onChange` calls (`setDraft((d) => setField(d, "title", value))`), and `toPayload` builds what the form sends. Write tests that catch the bugs from the hunts: an update that loses the other fields, an update that changes the old draft in place, and a payload that is not normalized.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { setField, toPayload } from './fields.js';

        test('setField keeps the other fields and the old draft', () => {
          const draft = Object.freeze({ title: 'Docs', notes: 'x', estimate: '3' });
          assert.deepEqual(setField(draft, 'title', 'API docs'), { title: 'API docs', notes: 'x', estimate: '3' });
        });

        test('the payload is trimmed and the estimate is a number', () => {
          const task = { id: 1, title: 'Docs', notes: '', estimate: 3 };
          assert.deepEqual(toPayload(task, { title: '  API docs ', notes: 'n', estimate: '5' }), { id: 1, title: 'API docs', notes: 'n', estimate: 5 });
        });
      `,
      hints: ['Freeze the draft you pass in.', 'Give the payload a title with spaces around it.'],
      explanation: 'A frozen draft catches in-place updates (they throw), and checking the full result catches lost fields. The payload test gives the input exactly the mess a real user types (spaces, a string number) and asserts what the server should receive.',
    })),
  ],
  'crud-ui/list-screens': [
    retrieve(BOUNDARIES, testEx({
      slug: 'test-list-view', title: 'Write the tests: filters and pages', difficulty: 2, tier: 'core', subject: 'list.js', skills,
      implementation: code`
        export function visibleTasks(tasks, filter) {
          return tasks.filter((t) => filter === 'all' || (filter === 'done') === t.done);
        }

        export function pageOf(rows, page, size) {
          const pages = Math.max(1, Math.ceil(rows.length / size));
          const current = Math.min(Math.max(1, page), pages);
          return { page: current, pages, rows: rows.slice((current - 1) * size, current * size) };
        }
      `,
      bugs: [
        { name: 'the open filter matches nothing', replace: ["(filter === 'done') === t.done", "filter === 'done' && t.done"] },
        { name: 'keeps a page past the end', replace: ['Math.min(Math.max(1, page), pages)', 'Math.max(1, page)'] },
        { name: 'an empty list has 0 pages', replace: ['Math.max(1, Math.ceil(rows.length / size))', 'Math.ceil(rows.length / size)'], hidden: true },
      ],
      prompt: 'The list screen\'s derived values, pulled out of the component: `visibleTasks` applies the filter (`all`, `open`, `done`), and `pageOf` picks one page and keeps the page number valid. Write boundary tests: each filter, a page number past the end (after a filter shrank the list), and an empty list.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { visibleTasks, pageOf } from './list.js';

        const tasks = [{ id: 1, done: false }, { id: 2, done: true }, { id: 3, done: false }];

        test('each filter picks the right tasks', () => {
          assert.deepEqual(visibleTasks(tasks, 'open').map((t) => t.id), [1, 3]);
          assert.deepEqual(visibleTasks(tasks, 'done').map((t) => t.id), [2]);
          assert.equal(visibleTasks(tasks, 'all').length, 3);
        });

        test('a page past the end is clamped to the last page', () => {
          assert.deepEqual(pageOf([1, 2, 3], 3, 2), { page: 2, pages: 2, rows: [3] });
        });

        test('an empty list is page 1 of 1', () => {
          assert.deepEqual(pageOf([], 1, 2), { page: 1, pages: 1, rows: [] });
        });
      `,
      hints: ['Test the filter that is not "done" too.', 'What happens on page 3 when only 2 pages are left?', 'How many pages does an empty list have?'],
      explanation: 'Every bug here is a boundary: the second value of a two-way filter, one page past the end, and zero rows. "Page 3 of 1" from the lesson is the page-past-the-end case; testing it in a pure function is cheaper and more precise than clicking through a screen.',
    })),
    retrieve(SUITES, testEx({
      slug: 'test-toggle-helpers', title: 'Write the tests: toggle and remove without mutation', difficulty: 2, subject: 'tasks.js', skills,
      implementation: code`
        export function toggleDone(tasks, id) {
          return tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
        }

        export function removeTask(tasks, id) {
          return tasks.filter((t) => t.id !== id);
        }
      `,
      bugs: [
        { name: 'changes the task objects it was given', replace: ['{ ...t, done: !t.done }', 'Object.assign(t, { done: !t.done })'] },
        { name: 'flips every other task', replace: ['t.id === id ?', 't.id !== id ?'] },
        { name: 'removes by position instead of id', replace: ['tasks.filter((t) => t.id !== id)', 'tasks.filter((t, i) => i !== id)'], hidden: true },
      ],
      prompt: 'The list screen updates its state with these helpers (`setTasks((ts) => toggleDone(ts, id))`). The parent component also keeps the original array, so the helpers must never change the task objects they receive. Write tests that would have caught the mutating toggle from the hunts, and the other plausible slips.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { toggleDone, removeTask } from './tasks.js';

        const freezeAll = (list) => Object.freeze(list.map((t) => Object.freeze({ ...t })));

        test('toggle flips only the chosen task, without touching the input', () => {
          const tasks = freezeAll([{ id: 1, done: false }, { id: 2, done: true }]);
          assert.deepEqual(toggleDone(tasks, 1), [{ id: 1, done: true }, { id: 2, done: true }]);
        });

        test('remove removes by id', () => {
          const tasks = [{ id: 5 }, { id: 1 }, { id: 9 }];
          assert.deepEqual(removeTask(tasks, 9), [{ id: 5 }, { id: 1 }]);
        });
      `,
      hints: ['Freeze the tasks **and** the array: `Object.assign` on a frozen object throws.', 'Use ids that differ from the positions, so "by index" and "by id" disagree.'],
      explanation: 'The aliasing bug is invisible on screen, so the test has to make it loud: deep-frozen inputs throw on any write. Ids that are not 0, 1, 2 separate "remove by id" from "remove by position". Both choices come from asking which plausible bug each test should catch.',
    })),
  ],
  'crud-search/search-url': [
    retrieve(BOUNDARIES, testEx({
      slug: 'test-search-url', title: 'Write the tests: query in, URL out', difficulty: 2, tier: 'core', subject: 'url.js', skills,
      implementation: code`
        export function readQuery(url) {
          return new URLSearchParams(url.split('?')[1] ?? '').get('q') ?? '';
        }

        export function normalize(text) {
          return text.trim().toLowerCase();
        }

        export function withQuery(url, q) {
          const next = new URLSearchParams(url.split('?')[1] ?? '');
          if (q) next.set('q', q); else next.delete('q');
          return '/search' + (next.toString() ? '?' + next : '');
        }
      `,
      bugs: [
        { name: 'drops the other parameters', replace: ["const next = new URLSearchParams(url.split('?')[1] ?? '');", 'const next = new URLSearchParams();'] },
        { name: 'keeps an empty q', replace: ["else next.delete('q');", "else next.set('q', '');"] },
        { name: 'does not trim', replace: ['text.trim().toLowerCase()', 'text.toLowerCase()'], hidden: true },
      ],
      prompt: 'The search screen\'s URL logic, outside React: `readQuery` gives the box its first value, `normalize` makes "Red " and "red" one query, and `withQuery` writes the query back while keeping every other parameter. Write tests at the edges: a URL with no query, a cleared query, another parameter that must survive, and padded input.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { readQuery, normalize, withQuery } from './url.js';

        test('reading a URL with and without q', () => {
          assert.equal(readQuery('/search?q=ink'), 'ink');
          assert.equal(readQuery('/search'), '');
        });

        test('writing keeps other params, and an empty query removes q', () => {
          assert.equal(withQuery('/search?sort=price', 'ink'), '/search?sort=price&q=ink');
          assert.equal(withQuery('/search?q=ink', ''), '/search');
        });

        test('normalize trims and lowercases', () => {
          assert.equal(normalize('  Red '), 'red');
        });
      `,
      hints: ['What should the URL be after the user clears the box?', 'Start from a URL that already has `sort=price`.'],
      explanation: 'URL state breaks at its edges: no query at all, a query cleared back to empty, and parameters owned by someone else. A test that only round-trips `?q=ink` passes against all three bugs. The cleared-query case is also what keeps Back working, because `/search?q=` and `/search` are different history entries.',
    })),
    retrieve(BOUNDARIES, testEx({
      slug: 'test-debounce', title: 'Write the tests: a debounce', difficulty: 2, subject: 'debounce.js', skills,
      implementation: code`
        export function debounce(fn, ms) {
          let id = null;
          return (...args) => {
            clearTimeout(id);
            id = setTimeout(() => {
              id = null;
              fn(...args);
            }, ms);
          };
        }
      `,
      bugs: [
        { name: 'never cancels the previous call', replace: ['    clearTimeout(id);\n', ''] },
        { name: 'keeps the first call instead of the last', replace: ['    clearTimeout(id);\n    id = setTimeout(() => {', '    if (id !== null) return;\n    id = setTimeout(() => {'] },
        { name: 'fires straight away', replace: ['    }, ms);', '    }, 0);'], hidden: true },
      ],
      prompt: 'This is the timer logic of `useDebounced`, as a plain function. Write tests with real but short timers (say `ms = 20`, then wait 40 ms): quick calls collapse into **one** call with the **last** arguments, and nothing fires before the delay.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { debounce } from './debounce.js';

        const wait = (ms) => new Promise((r) => setTimeout(r, ms));

        test('quick calls collapse into one call with the last value', async () => {
          const calls = [];
          const search = debounce((q) => calls.push(q), 20);
          search('r');
          search('re');
          search('red');
          await wait(40);
          assert.deepEqual(calls, ['red']);
        });

        test('nothing fires before the delay', async () => {
          const calls = [];
          debounce((q) => calls.push(q), 20)('x');
          await wait(5);
          assert.deepEqual(calls, []);
          await wait(30);
          assert.deepEqual(calls, ['x']);
        });
      `,
      hints: ['Three quick calls, then wait longer than the delay.', 'Check before the delay too, not only after it.'],
      explanation: 'A debounce has a time boundary (not before `ms`) and a count boundary (exactly one call, with the last value). Checking the calls array as a whole catches both "three calls" and "the first value"; checking at 5 ms catches a debounce that does not wait.',
    })),
  ],
  'identity/checkout-hunt': [
    retrieve(ERRORS, testEx({
      slug: 'test-checkout-pricing', title: 'Write the tests: totals and the seat rule', difficulty: 2, tier: 'core', subject: 'pricing.js', skills,
      implementation: code`
        const PRICES = { basic: 900, pro: 2900 };
        const COUPONS = { SPRING: 0.1, VIP: 0.25 };

        export function discountFor(coupon) {
          return COUPONS[coupon.trim().toUpperCase()] ?? 0;
        }

        export function totalCents(plan, seats, coupon) {
          return Math.round(PRICES[plan] * seats * (1 - discountFor(coupon)));
        }

        export function seatsError(seats) {
          return Number.isInteger(seats) && seats >= 1 && seats <= 50 ? null : '1 to 50 seats';
        }
      `,
      bugs: [
        { name: 'coupons are case-sensitive', replace: ['COUPONS[coupon.trim().toUpperCase()]', 'COUPONS[coupon]'] },
        { name: 'NaN seats pass the range check', replace: ["return Number.isInteger(seats) && seats >= 1 && seats <= 50 ? null : '1 to 50 seats';", "return seats < 1 || seats > 50 ? '1 to 50 seats' : null;"] },
        { name: 'rejects exactly 50 seats', replace: ['seats <= 50 ? null', 'seats < 50 ? null'], hidden: true },
      ],
      prompt: 'The checkout\'s rules, outside React: totals in cents with an optional coupon, and the seat rule, which returns the error message or `null`. Write tests that assert the exact total and the exact error for the inputs a real user produces: a lower-case coupon with a space, `Number("abc")`, and the range edges.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { totalCents, seatsError } from './pricing.js';

        test('a coupon is case-insensitive and trimmed', () => {
          assert.equal(totalCents('pro', 3, ' spring'), 7830);
        });

        test('NaN and out-of-range seats get the seat error', () => {
          assert.equal(seatsError(Number('abc')), '1 to 50 seats');
          assert.equal(seatsError(0), '1 to 50 seats');
          assert.equal(seatsError(51), '1 to 50 seats');
        });

        test('1 and 50 seats are fine', () => {
          assert.equal(seatsError(1), null);
          assert.equal(seatsError(50), null);
        });
      `,
      hints: ['Every comparison with NaN is false. What does a range check without a type check do with it?', 'Test both edges of 1 to 50, inside and outside.'],
      explanation: 'The seat rule has four edges (0, 1, 50, 51) and one type hole (NaN), and each test asserts the exact answer: the message or `null`. The coupon test uses the input a real autocomplete produces. These are the rules the hunts found broken inside the component, tested where they are cheapest to test.',
    })),
  ],
};
