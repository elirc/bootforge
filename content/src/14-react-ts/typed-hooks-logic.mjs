import { lesson, quiz, outputEx, variants, code } from '../_lib.mjs';
import { tsFnEx, tsCodeEx, TS_CONVENTION } from './_shared.mjs';

export default lesson(
  'typed-hooks-logic',
  'Custom-Hook Logic as Pure Functions',
  `
${TS_CONVENTION}

## The hook is a wrapper; the logic is a function

A custom hook like \`useCounter\` is 90% plain logic and 10% React wiring. We extract the 90% and type it:

\`\`\`ts
interface CounterLogic {
  value: number;
  increment: () => CounterLogic;   // transitions return the NEXT logic object
  decrement: () => CounterLogic;
  reset: () => CounterLogic;
}

function makeCounterLogic(value: number, initial = value): CounterLogic {
  return {
    value,
    increment: () => makeCounterLogic(value + 1, initial),
    decrement: () => makeCounterLogic(value - 1, initial),
    reset: () => makeCounterLogic(initial, initial),
  };
}
\`\`\`

Walk it: each action **returns a new logic object** instead of mutating — the same replace-don't-mutate contract as setState. The real hook becomes a four-liner (\`useState\` + delegating callbacks), and THIS function is where tests and types live.

Pagination is the other classic:

\`\`\`ts
interface PageInfo {
  page: number; totalPages: number;
  canPrev: boolean; canNext: boolean;
  start: number; end: number;      // slice window for the current page
}
\`\`\`

Everything in \`PageInfo\` derives from three numbers (totalItems, pageSize, requested page). One pure function computes it; the component slices with \`items.slice(start, end)\`.

### Common mistakes

- Logic buried inside the hook closure — untestable without rendering.
- Mutating the returned object (\`logic.value++\`) instead of calling a transition.
- Pagination recomputed ad-hoc in five components, each with its own off-by-one.
`,
  [
    quiz({
      slug: 'quiz-why-extract',
      prompt: 'Why extract `makeCounterLogic` out of `useCounter` instead of writing the logic inline in the hook?',
      options: [
        'Hooks cannot contain arithmetic',
        'The pure function is easy to test and reuse; the hook just wires state',
        'It avoids re-renders',
        'TypeScript requires separate files for logic and for hooks, or the build fails',
      ],
      answer: 1,
      explanation:
        'Everything interesting (transitions, clamps, invariants) lives in a function you can call a hundred times in a unit test with zero rendering. The hook that remains is trivial glue: hold the logic object in state, replace it on each action. This is also exactly how reducer-based hooks are structured.',
    }),
    quiz({
      slug: 'quiz-tuple-return',
      prompt: 'useState returns `[number, (n: number) => void]` — a TUPLE type. What does the tuple type give you over `Array<number | Function>`?',
      options: [
        'Nothing, they are identical',
        'Each position has its own type: index 0 the value, index 1 the setter',
        'Tuples are mutable, arrays are not, so only a tuple can be destructured safely',
        'Tuples allocate less memory',
      ],
      answer: 1,
      explanation:
        'A tuple type fixes length and per-position types, so `const [count, setCount] = ...` types each binding exactly. The union-array version would make EVERY element `number | Function` and force narrowing at each use. Return tuples when positions have distinct meanings.',
    }),
    outputEx({
      slug: 'output-logic-chain',
      title: 'Predict the output: chaining transitions',
      language: 'ts',
      code: code`
        interface Logic { value: number; inc: () => Logic; reset: () => Logic }
        function make(value: number, initial: number): Logic {
          return {
            value,
            inc: () => make(value + 1, initial),
            reset: () => make(initial, initial),
          };
        }
        const a = make(10, 10);
        const b = a.inc().inc();
        console.log(a.value);
        console.log(b.value);
        console.log(b.reset().value);
      `,
      difficulty: 2,
      hints: ['Each call returns a NEW object; the old ones are unchanged.'],
      explanation:
        '10, 12, 10. `a` is never mutated — transitions return fresh objects, so chaining `.inc().inc()` walks forward while `a.value` still reads 10. Immutable self-returning objects make time explicit: every state the counter ever had is still inspectable.',
    }),
    tsCodeEx({
      slug: 'make-counter-logic',
      title: 'makeCounterLogic',
      prompt: code`
        Export \`makeCounterLogic(value: number, initial?: number)\` (initial defaults to \`value\`) returning:
        \`\`\`ts
        interface CounterLogic {
          value: number;
          increment: () => CounterLogic;
          decrement: () => CounterLogic;
          reset: () => CounterLogic;     // back to the ORIGINAL initial, even after many steps
        }
        \`\`\`
        Transitions return NEW logic objects; nothing is mutated.
      `,
      difficulty: 2,
      starter: code`
        interface CounterLogic {
          value: number;
          increment: () => CounterLogic;
          decrement: () => CounterLogic;
          reset: () => CounterLogic;
        }

        export function makeCounterLogic(value: number, initial: number = value): CounterLogic {
          // your code here
        }
      `,
      solution: code`
        interface CounterLogic {
          value: number;
          increment: () => CounterLogic;
          decrement: () => CounterLogic;
          reset: () => CounterLogic;
        }

        export function makeCounterLogic(value: number, initial: number = value): CounterLogic {
          return {
            value,
            increment: () => makeCounterLogic(value + 1, initial),
            decrement: () => makeCounterLogic(value - 1, initial),
            reset: () => makeCounterLogic(initial, initial),
          };
        }
      `,
      tests: [
        {
          name: 'increment and decrement return new logic',
          code: `
            assert.equal(typeof mod.makeCounterLogic, 'function', 'export makeCounterLogic');
            const c = mod.makeCounterLogic(5);
            const up = c.increment();
            assert.equal(up.value, 6);
            assert.equal(c.value, 5, 'the original logic object must be unchanged');
            assert.equal(up.decrement().value, 5);
          `,
        },
        {
          name: 'reset returns to the original initial after many steps',
          code: `
            const c = mod.makeCounterLogic(10);
            const moved = c.increment().increment().increment();
            assert.equal(moved.value, 13);
            assert.equal(moved.reset().value, 10, 'reset must remember the ORIGINAL initial through the chain');
          `,
        },
        {
          name: 'transitions keep working after reset',
          code: `
            const c = mod.makeCounterLogic(0);
            assert.equal(c.increment().reset().increment().value, 1);
          `,
        },
      ],
      hints: [
        'Each transition calls makeCounterLogic again with the next value AND the same initial.',
        'The second parameter threads the original initial through every generation — that is what reset reads.',
      ],
      explanation:
        'The tricky part is `initial` surviving the chain: every transition passes it along, so reset works after any number of steps. In the real hook this object sits in useState and each action does `setLogic(logic.increment())` — or more commonly the hook exposes `[value, actions]` built from this.',
    }),
    ...variants(
      [
        {
          slug: 'page-info',
          fn: 'getPageInfo',
          desc: code`
            computes pagination state. Signature: \`getPageInfo(totalItems: number, pageSize: number, page: number)\`.
            Return \`{ page, totalPages, canPrev, canNext, start, end }\`:
            totalPages = max(1, ceil(totalItems / pageSize)); page clamped into [1, totalPages];
            start = (page - 1) * pageSize; end = min(start + pageSize, totalItems);
            canPrev = page > 1; canNext = page < totalPages.
          `,
          cases: [
            { args: [45, 10, 2], expect: { page: 2, totalPages: 5, canPrev: true, canNext: true, start: 10, end: 20 } },
            { args: [45, 10, 5], expect: { page: 5, totalPages: 5, canPrev: true, canNext: false, start: 40, end: 45 } },
            { args: [45, 10, 99], expect: { page: 5, totalPages: 5, canPrev: true, canNext: false, start: 40, end: 45 } },
            { args: [0, 10, 1], expect: { page: 1, totalPages: 1, canPrev: false, canNext: false, start: 0, end: 0 } },
          ],
          sol: code`
            export function getPageInfo(totalItems: number, pageSize: number, page: number) {
              const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
              const clamped = Math.min(totalPages, Math.max(1, page));
              const start = (clamped - 1) * pageSize;
              const end = Math.min(start + pageSize, totalItems);
              return { page: clamped, totalPages, canPrev: clamped > 1, canNext: clamped < totalPages, start, end };
            }
          `,
          nudge: "An empty list still has one page, so totalPages is at least 1, and the requested page is clamped into [1, totalPages].",
          hint: 'Compute totalPages first (min 1!), clamp the page, then derive the window and flags.',
          why: 'Every pagination fact flows from three inputs through four lines of arithmetic — which is why it belongs in ONE function. The max(1, …) on totalPages is the empty-list edge case that crashes naive implementations, and the clamp absorbs stale page numbers after a filter change.',
          d: 2,
        },
        {
          slug: 'paginate-slice',
          fn: 'paginate',
          desc: 'returns the current page of items: `paginate(items: T[], pageSize: number, page: number)` slices using the SAME math as getPageInfo (page clamped to valid range; last page may be short). Works for any T.',
          cases: [
            { args: [['a', 'b', 'c', 'd', 'e'], 2, 2], expect: ['c', 'd'] },
            { args: [['a', 'b', 'c', 'd', 'e'], 2, 3], expect: ['e'] },
            { args: [['a', 'b'], 2, 99], expect: ['a', 'b'] },
            { args: [[], 5, 1], expect: [] },
          ],
          sol: code`
            export function paginate<T>(items: T[], pageSize: number, page: number): T[] {
              const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
              const clamped = Math.min(totalPages, Math.max(1, page));
              const start = (clamped - 1) * pageSize;
              return items.slice(start, start + pageSize);
            }
          `,
          nudge: "Reuse the clamping rule from getPageInfo so the slice and the page label always agree.",
          hint: 'Clamp the page exactly like getPageInfo, then slice(start, start + pageSize).',
          why: 'slice gracefully truncates past the end, so the short last page needs no special case. The duplication with getPageInfo is intentional in the drill — in a codebase, paginate would CALL getPageInfo so the two can never disagree.',
          d: 2,
        },
        {
          slug: 'showing-text',
          fn: 'rangeText',
          desc: `builds the "Showing X–Y of Z" label: \`rangeText(totalItems: number, pageSize: number, page: number)\` returns \`'Showing <start+1>-<end> of <total>'\` using the clamped window, or \`'No results'\` when totalItems is 0. (Plain hyphen between the numbers.)`,
          cases: [
            { args: [45, 10, 2], expect: 'Showing 11-20 of 45' },
            { args: [45, 10, 5], expect: 'Showing 41-45 of 45' },
            { args: [0, 10, 1], expect: 'No results' },
            { args: [3, 10, 1], expect: 'Showing 1-3 of 3' },
          ],
          sol: code`
            export function rangeText(totalItems: number, pageSize: number, page: number): string {
              if (totalItems === 0) return 'No results';
              const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
              const clamped = Math.min(totalPages, Math.max(1, page));
              const start = (clamped - 1) * pageSize;
              const end = Math.min(start + pageSize, totalItems);
              return 'Showing ' + (start + 1) + '-' + end + ' of ' + totalItems;
            }
          `,
          nudge: "Zero items has its own label; otherwise the first item shown is start + 1 and the last is min(start + pageSize, totalItems).",
          hint: 'Zero-items guard first; then the same window math; display is start+1 because humans count from 1.',
          why: 'The `start + 1` is the classic zero-based-to-one-based display shift — slice indexes start at 0, humans start at 1. Deriving the label from the same math as the slice guarantees the text never contradicts the rows on screen.',
          d: 2,
        },
      ],
      (p) =>
        tsFnEx({
          slug: p.slug,
          title: `Pagination logic: ${p.fn}`,
          prompt: `Export \`${p.fn}\` that ${p.desc}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: p.d,
          starter: `export function ${p.fn}(/* typed params */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    tsCodeEx({
      slug: 'make-toggle-logic',
      title: 'makeToggleLogic',
      prompt: code`
        Export \`makeToggleLogic(on: boolean)\` returning
        \`{ on: boolean; toggle: () => ToggleLogic; setOn: () => ToggleLogic; setOff: () => ToggleLogic }\`
        — immutable transitions returning new logic objects.
      `,
      difficulty: 2,
      starter: code`
        interface ToggleLogic {
          on: boolean;
          toggle: () => ToggleLogic;
          setOn: () => ToggleLogic;
          setOff: () => ToggleLogic;
        }

        export function makeToggleLogic(on: boolean): ToggleLogic {
          // your code here
        }
      `,
      solution: code`
        interface ToggleLogic {
          on: boolean;
          toggle: () => ToggleLogic;
          setOn: () => ToggleLogic;
          setOff: () => ToggleLogic;
        }

        export function makeToggleLogic(on: boolean): ToggleLogic {
          return {
            on,
            toggle: () => makeToggleLogic(!on),
            setOn: () => makeToggleLogic(true),
            setOff: () => makeToggleLogic(false),
          };
        }
      `,
      tests: [
        {
          name: 'toggle flips, original untouched',
          code: `
            assert.equal(typeof mod.makeToggleLogic, 'function', 'export makeToggleLogic');
            const t = mod.makeToggleLogic(false);
            assert.equal(t.toggle().on, true);
            assert.equal(t.on, false);
            assert.equal(t.toggle().toggle().on, false);
          `,
        },
        {
          name: 'setOn/setOff are idempotent',
          code: `
            const t = mod.makeToggleLogic(false);
            assert.equal(t.setOn().setOn().on, true);
            assert.equal(t.setOn().setOff().on, false);
          `,
        },
        { name: 'chained calls build new states and leave earlier ones alone', code: "const a = mod.makeToggleLogic(false); const b = a.toggle().toggle().setOn(); assert.equal(b.on, true); assert.equal(a.on, false); assert.equal(b.setOff().toggle().on, true); assert.notStrictEqual(a.toggle(), a.toggle());" },
      ],
      hints: ['Mirror makeCounterLogic with a boolean.', "return { on, toggle: () => makeToggleLogic(!on), setOn: () => makeToggleLogic(true), setOff: () => makeToggleLogic(false) };"],
      explanation:
        'The simplest self-returning logic object — and already useful: `useToggle` hooks across codebases are this plus `useState`. `setOn`/`setOff` existing alongside `toggle` matters for correctness under double-fire: "open the modal" should be idempotent, not a toggle.',
    }),
    tsCodeEx({
      slug: 'selection-logic',
      title: 'Multi-select logic',
      prompt: code`
        Export \`makeSelection(selected: string[])\` returning:
        \`\`\`ts
        interface Selection {
          selected: string[];                       // kept in the order items were selected
          isSelected: (id: string) => boolean;
          toggle: (id: string) => Selection;        // add if absent, remove if present
          clear: () => Selection;
          count: number;
        }
        \`\`\`
        All transitions immutable (new arrays, new objects).
      `,
      difficulty: 2,
      starter: code`
        interface Selection {
          selected: string[];
          isSelected: (id: string) => boolean;
          toggle: (id: string) => Selection;
          clear: () => Selection;
          count: number;
        }

        export function makeSelection(selected: string[]): Selection {
          // your code here
        }
      `,
      solution: code`
        interface Selection {
          selected: string[];
          isSelected: (id: string) => boolean;
          toggle: (id: string) => Selection;
          clear: () => Selection;
          count: number;
        }

        export function makeSelection(selected: string[]): Selection {
          return {
            selected,
            count: selected.length,
            isSelected: (id: string) => selected.includes(id),
            toggle: (id: string) =>
              makeSelection(
                selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]
              ),
            clear: () => makeSelection([]),
          };
        }
      `,
      tests: [
        {
          name: 'toggle adds then removes',
          code: `
            assert.equal(typeof mod.makeSelection, 'function', 'export makeSelection');
            const s0 = mod.makeSelection([]);
            const s1 = s0.toggle('a').toggle('b');
            assert.deepStrictEqual(s1.selected, ['a', 'b']);
            assert.equal(s1.count, 2);
            assert.equal(s1.isSelected('a'), true);
            const s2 = s1.toggle('a');
            assert.deepStrictEqual(s2.selected, ['b']);
            assert.equal(s2.isSelected('a'), false);
          `,
        },
        {
          name: 'immutability: earlier generations unchanged',
          code: `
            const s0 = mod.makeSelection(['x']);
            const s1 = s0.toggle('y');
            assert.deepStrictEqual(s0.selected, ['x'], 'toggle must not mutate the previous selection');
            assert.equal(s0.count, 1);
            assert.deepStrictEqual(s1.selected, ['x', 'y']);
          `,
        },
        {
          name: 'clear empties',
          code: `
            const s = mod.makeSelection(['a', 'b']).clear();
            assert.deepStrictEqual(s.selected, []);
            assert.equal(s.count, 0);
          `,
        },
      ],
      hints: [
        'toggle reuses the toggleTag pattern: includes ? filter : spread-append.',
        'count and isSelected are derivations over the selected array — compute them in the factory.',
      ],
      explanation:
        'Checkbox-column selection as a logic object: the array is the only state; `count` and `isSelected` are derivations baked in at construction. Components call `setSel(sel.toggle(id))` and render `sel.isSelected(row.id)` — no booleans scattered on rows.',
    }),
    quiz({
      slug: 'quiz-logic-in-state',
      prompt: 'A hook stores a logic object: `const [counter, setCounter] = useState(() => makeCounterLogic(0))`. How does an action run?',
      options: [
        '`counter.increment()` — the object updates itself and React notices the change',
        '`setCounter(counter.increment())`: the next object replaces the state',
        '`setCounter(counter)` after calling increment',
        'Logic objects cannot live in state',
      ],
      answer: 1,
      explanation:
        'Calling `counter.increment()` alone computes a new object and throws it away — nothing re-renders. The transition’s RETURN VALUE must go through the setter. (And the functional form `setCounter(c => c.increment())` is the batch-safe version — the same rules as any state.)',
    }),
    ...variants(
      [
        {
          slug: 'visible-page-numbers',
          fn: 'visiblePages',
          desc: code`
            computes which page buttons a pager shows: \`visiblePages(page: number, totalPages: number, width: number)\`
            returns \`width\` consecutive page numbers (or fewer if totalPages < width) with the current page as centered
            as possible, clamped to [1, totalPages]. Center rule: start at \`page - floor(width / 2)\`, clamp the start to
            \`[1, totalPages - width + 1]\` (lower bound 1 wins when they conflict).
            \`visiblePages(5, 10, 3)\` → \`[4, 5, 6]\`; \`visiblePages(1, 10, 3)\` → \`[1, 2, 3]\`; \`visiblePages(10, 10, 3)\` → \`[8, 9, 10]\`.
          `,
          cases: [
            { args: [5, 10, 3], expect: [4, 5, 6] },
            { args: [1, 10, 3], expect: [1, 2, 3] },
            { args: [10, 10, 3], expect: [8, 9, 10] },
            { args: [2, 2, 5], expect: [1, 2] },
          ],
          sol: code`
            export function visiblePages(page: number, totalPages: number, width: number): number[] {
              const count = Math.min(width, totalPages);
              let start = page - Math.floor(width / 2);
              start = Math.min(start, totalPages - count + 1);
              start = Math.max(1, start);
              const out: number[] = [];
              for (let i = 0; i < count; i++) out.push(start + i);
              return out;
            }
          `,
          nudge: "The window has width numbers (or fewer when there are fewer pages) and should be centred on page when possible.",
          hint: 'Compute the ideal start, clamp its upper bound first, then its lower bound, then emit count numbers.',
          why: 'Clamp ORDER matters: upper bound first, then lower, so that near the end the window slides left but never below 1. Every pager with a sliding window (Google-style) runs exactly this arithmetic.',
          d: 2,
        },
        {
          slug: 'cycle-index',
          fn: 'cycleIndex',
          desc: 'moves a carousel/list index with wrap-around: `cycleIndex(current: number, delta: number, length: number)` returns `(current + delta) mod length`, correct for NEGATIVE results (JS % keeps the sign!). Length is at least 1. `cycleIndex(0, -1, 3)` → `2`.',
          cases: [
            { args: [0, 1, 3], expect: 1 },
            { args: [2, 1, 3], expect: 0 },
            { args: [0, -1, 3], expect: 2 },
            { args: [1, -5, 3], expect: 2 },
            { args: [0, 0, 1], expect: 0 },
          ],
          sol: code`
            export function cycleIndex(current: number, delta: number, length: number): number {
              return ((current + delta) % length + length) % length;
            }
          `,
          nudge: "JavaScript's % keeps the sign of the left side, so -1 % 5 is -1, not 4.",
          hint: 'The double-mod idiom: ((x % n) + n) % n.',
          why: "JavaScript's % is a remainder, not a modulo: `-1 % 3` is `-1`, which would index backwards off the array. The ((x % n) + n) % n idiom produces the mathematician's always-positive answer — memorize it; every carousel, roving tab index, and keyboard menu needs it.",
          d: 2,
        },
        {
          slug: 'step-value',
          fn: 'stepValue',
          desc: 'implements a number-input stepper: `stepValue(current: number, dir: 1 | -1, step: number, min: number, max: number)` moves by `dir * step` and clamps into [min, max].',
          cases: [
            { args: [10, 1, 5, 0, 20], expect: 15 },
            { args: [18, 1, 5, 0, 20], expect: 20 },
            { args: [2, -1, 5, 0, 20], expect: 0 },
            { args: [0, -1, 1, 0, 9], expect: 0 },
          ],
          sol: code`
            export function stepValue(current: number, dir: 1 | -1, step: number, min: number, max: number): number {
              return Math.min(max, Math.max(min, current + dir * step));
            }
          `,
          hint: 'current + dir * step, then the min/max clamp sandwich.',
          why: 'The `dir: 1 | -1` literal type is a tiny API win: callers cannot pass 2 or 0, so "one step" is enforced by the signature. The clamp keeps repeated clicks pinned at the rails instead of overshooting.',
          d: 1,
        },
        {
          slug: 'percent-complete',
          fn: 'percentComplete',
          desc: 'for progress UIs: `percentComplete(done: number, total: number)` returns the whole-number percentage (Math.round), 0 when total is 0, clamped to [0, 100] even for weird inputs (done > total or negative).',
          cases: [
            { args: [1, 4], expect: 25 },
            { args: [0, 0], expect: 0 },
            { args: [5, 4], expect: 100 },
            { args: [-1, 4], expect: 0 },
            { args: [2, 3], expect: 67 },
          ],
          sol: code`
            export function percentComplete(done: number, total: number): number {
              if (total <= 0) return 0;
              return Math.min(100, Math.max(0, Math.round((done / total) * 100)));
            }
          `,
          hint: 'Guard total <= 0, then round and clamp.',
          why: 'Progress data arrives dirty — totals of zero mid-load, done counts briefly exceeding totals during optimistic updates. The function absorbs all of it so the progress bar component stays a dumb width-setter.',
          d: 1,
        },
      ],
      (p) =>
        tsFnEx({
          slug: p.slug,
          title: `Hook arithmetic: ${p.fn}`,
          prompt: `Export \`${p.fn}\` that ${p.desc}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: p.d,
          starter: `export function ${p.fn}(/* typed params */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    tsCodeEx({
      slug: 'make-list-logic',
      title: 'makeListLogic',
      prompt: code`
        Export \`makeListLogic<T>(items: T[])\` returning:
        \`\`\`ts
        interface ListLogic<T> {
          items: T[];
          count: number;
          isEmpty: boolean;
          add: (item: T) => ListLogic<T>;              // append (immutably)
          removeAt: (index: number) => ListLogic<T>;   // out-of-range index → same logic object back
          clear: () => ListLogic<T>;
        }
        \`\`\`
      `,
      difficulty: 2,
      starter: code`
        interface ListLogic<T> {
          items: T[];
          count: number;
          isEmpty: boolean;
          add: (item: T) => ListLogic<T>;
          removeAt: (index: number) => ListLogic<T>;
          clear: () => ListLogic<T>;
        }

        export function makeListLogic<T>(items: T[]): ListLogic<T> {
          // your code here
        }
      `,
      solution: code`
        interface ListLogic<T> {
          items: T[];
          count: number;
          isEmpty: boolean;
          add: (item: T) => ListLogic<T>;
          removeAt: (index: number) => ListLogic<T>;
          clear: () => ListLogic<T>;
        }

        export function makeListLogic<T>(items: T[]): ListLogic<T> {
          const self: ListLogic<T> = {
            items,
            count: items.length,
            isEmpty: items.length === 0,
            add: (item: T) => makeListLogic([...items, item]),
            removeAt: (index: number) => {
              if (index < 0 || index >= items.length) return self;
              return makeListLogic(items.filter((_, i) => i !== index));
            },
            clear: () => makeListLogic<T>([]),
          };
          return self;
        }
      `,
      tests: [
        {
          name: 'add and derived fields',
          code: `
            assert.equal(typeof mod.makeListLogic, 'function', 'export makeListLogic');
            const l = mod.makeListLogic([]).add('a').add('b');
            assert.deepStrictEqual(l.items, ['a', 'b']);
            assert.equal(l.count, 2);
            assert.equal(l.isEmpty, false);
          `,
        },
        {
          name: 'removeAt in range; original untouched',
          code: `
            const l0 = mod.makeListLogic(['x', 'y', 'z']);
            const l1 = l0.removeAt(1);
            assert.deepStrictEqual(l1.items, ['x', 'z']);
            assert.deepStrictEqual(l0.items, ['x', 'y', 'z']);
          `,
        },
        {
          name: 'out-of-range removeAt returns the SAME logic object',
          code: `
            const l = mod.makeListLogic(['a']);
            assert.strictEqual(l.removeAt(5), l);
            assert.strictEqual(l.removeAt(-1), l);
          `,
        },
        {
          name: 'clear empties',
          code: `
            const l = mod.makeListLogic(['a']).clear();
            assert.equal(l.isEmpty, true);
            assert.deepStrictEqual(l.items, []);
          `,
        },
      ],
      hints: [
        'Build the object into a `self` constant so removeAt can return it for the no-op case.',
        'filter by index removes one position immutably.',
      ],
      explanation:
        'The `self` constant enables the bail-out convention inside a factory: invalid transitions return the same object so a `setLogic` with it changes nothing and React skips the render. `count` and `isEmpty` baked in at construction are derivations priced at zero.',
    }),
    ...variants(
      [
        {
          slug: 'wizard-progress',
          fn: 'wizardInfo',
          desc: "summarizes a wizard: `wizardInfo(step: number, stepNames: string[])` returns `{ step, name, isFirst, isLast, percent }` where step is clamped into [0, length-1], name is the clamped step's label, and percent is Math.round(((step + 1) / length) * 100). Assume at least one step.",
          cases: [
            { args: [0, ['Account', 'Billing', 'Confirm']], expect: { step: 0, name: 'Account', isFirst: true, isLast: false, percent: 33 } },
            { args: [2, ['Account', 'Billing', 'Confirm']], expect: { step: 2, name: 'Confirm', isFirst: false, isLast: true, percent: 100 } },
            { args: [9, ['Only']], expect: { step: 0, name: 'Only', isFirst: true, isLast: true, percent: 100 } },
          ],
          sol: code`
            export function wizardInfo(step: number, stepNames: string[]) {
              const last = stepNames.length - 1;
              const s = Math.min(last, Math.max(0, step));
              return {
                step: s,
                name: stepNames[s],
                isFirst: s === 0,
                isLast: s === last,
                percent: Math.round(((s + 1) / stepNames.length) * 100),
              };
            }
          `,
          nudge: "Clamp step into the valid index range of stepNames before reading the name or computing the flags.",
          hint: 'Clamp, then derive the four facts from the clamped step.',
          why: 'Back button disabled? isFirst. "Finish" instead of "Next"? isLast. Progress bar width? percent. One derivation object feeds all three widgets, so they can never disagree about where the user is.',
          d: 2,
        },
        {
          slug: 'scroll-window',
          fn: 'visibleWindow',
          desc: 'computes virtual-list bounds: `visibleWindow(scrollTop: number, rowHeight: number, viewportHeight: number, totalRows: number)` returns `{ first, last }` — the indexes of the first and last visible rows: first = floor(scrollTop / rowHeight); last = min(totalRows - 1, floor((scrollTop + viewportHeight - 1) / rowHeight)); both clamped to ≥ 0. Zero totalRows → { first: 0, last: -1 } (empty window).',
          cases: [
            { args: [0, 20, 100, 50], expect: { first: 0, last: 4 } },
            { args: [95, 20, 100, 50], expect: { first: 4, last: 9 } },
            { args: [980, 20, 100, 50], expect: { first: 49, last: 49 } },
            { args: [0, 20, 100, 0], expect: { first: 0, last: -1 } },
          ],
          sol: code`
            export function visibleWindow(
              scrollTop: number,
              rowHeight: number,
              viewportHeight: number,
              totalRows: number
            ) {
              if (totalRows === 0) return { first: 0, last: -1 };
              const first = Math.max(0, Math.floor(scrollTop / rowHeight));
              const last = Math.min(totalRows - 1, Math.floor((scrollTop + viewportHeight - 1) / rowHeight));
              return { first, last };
            }
          `,
          nudge: "Row i covers pixels i * rowHeight to (i + 1) * rowHeight - 1; find the rows under the first and last visible pixel.",
          hint: 'floor for the first row; the last PIXEL of the viewport (scrollTop + height - 1) determines the last row.',
          why: 'This arithmetic is the heart of every virtualized list (react-window and friends): render only rows [first, last] out of 100k. The -1 in the last-pixel computation avoids rendering a row that starts exactly one pixel below the fold.',
          d: 2,
        },
        {
          slug: 'debounce-decision',
          fn: 'shouldFire',
          desc: 'models throttle bookkeeping: `shouldFire(lastFiredAt: number | null, now: number, intervalMs: number)` returns true when lastFiredAt is null OR `now - lastFiredAt >= intervalMs`.',
          cases: [
            { args: [null, 1000, 300], expect: true },
            { args: [800, 1000, 300], expect: false },
            { args: [700, 1000, 300], expect: true },
            { args: [1000, 1000, 300], expect: false },
          ],
          sol: code`
            export function shouldFire(lastFiredAt: number | null, now: number, intervalMs: number): boolean {
              return lastFiredAt === null || now - lastFiredAt >= intervalMs;
            }
          `,
          hint: 'Null means never fired; otherwise compare the elapsed time.',
          why: 'Separating the DECISION (pure, testable with plain numbers) from the clock (impure) is why this has four trivial tests instead of flaky timer tests. The hook supplies Date.now(); this function supplies the policy.',
          d: 1,
        },
      ],
      (p) =>
        tsFnEx({
          slug: p.slug,
          title: `Hook logic: ${p.fn}`,
          prompt: `Export \`${p.fn}\` that ${p.desc}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: p.d,
          starter: `export function ${p.fn}(/* typed params */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    quiz({
      slug: 'quiz-logic-vs-reducer',
      prompt: 'Logic objects (methods returning next objects) vs reducers (one function + actions) — when does the reducer style win?',
      options: [
        'Reducers are always better',
        'When you need an action log: replay, devtools, undo, tests as data',
        'When the state is a single number, since objects cannot hold logic in TypeScript',
        'Logic objects cannot be immutable',
      ],
      answer: 1,
      explanation:
        'Both are pure state machines. Method calls vanish without a trace; dispatched actions are DATA — loggable, replayable, storable, wrappable (your withHistory works on any reducer, but not on arbitrary logic objects). Ergonomics favor logic objects for small local state; auditability favors reducers as state grows.',
    }),
    tsCodeEx({
      slug: 'pagination-logic-challenge',
      title: 'Challenge: makePaginationLogic',
      prompt: code`
        Combine it all. Export \`makePaginationLogic(totalItems: number, pageSize: number, page: number = 1)\` returning:
        \`\`\`ts
        interface PaginationLogic {
          page: number;           // clamped into [1, totalPages]
          totalPages: number;     // max(1, ceil(totalItems / pageSize))
          canPrev: boolean;
          canNext: boolean;
          next: () => PaginationLogic;      // moves forward but never past totalPages
          prev: () => PaginationLogic;      // never below 1
          goTo: (p: number) => PaginationLogic;   // clamped
          slice: <T>(items: T[]) => T[];    // the current page's window of any array
        }
        \`\`\`
        All transitions return new logic objects built from the same totalItems/pageSize.
      `,
      difficulty: 3,
      starter: code`
        interface PaginationLogic {
          page: number;
          totalPages: number;
          canPrev: boolean;
          canNext: boolean;
          next: () => PaginationLogic;
          prev: () => PaginationLogic;
          goTo: (p: number) => PaginationLogic;
          slice: <T>(items: T[]) => T[];
        }

        export function makePaginationLogic(
          totalItems: number,
          pageSize: number,
          page: number = 1
        ): PaginationLogic {
          // your code here
        }
      `,
      solution: code`
        interface PaginationLogic {
          page: number;
          totalPages: number;
          canPrev: boolean;
          canNext: boolean;
          next: () => PaginationLogic;
          prev: () => PaginationLogic;
          goTo: (p: number) => PaginationLogic;
          slice: <T>(items: T[]) => T[];
        }

        export function makePaginationLogic(
          totalItems: number,
          pageSize: number,
          page: number = 1
        ): PaginationLogic {
          const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
          const current = Math.min(totalPages, Math.max(1, page));
          const start = (current - 1) * pageSize;
          return {
            page: current,
            totalPages,
            canPrev: current > 1,
            canNext: current < totalPages,
            next: () => makePaginationLogic(totalItems, pageSize, current + 1),
            prev: () => makePaginationLogic(totalItems, pageSize, current - 1),
            goTo: (p: number) => makePaginationLogic(totalItems, pageSize, p),
            slice: <T,>(items: T[]) => items.slice(start, start + pageSize),
          };
        }
      `,
      tests: [
        {
          name: 'derives pages and flags',
          code: `
            assert.equal(typeof mod.makePaginationLogic, 'function', 'export makePaginationLogic');
            const p = mod.makePaginationLogic(45, 10);
            assert.equal(p.page, 1);
            assert.equal(p.totalPages, 5);
            assert.equal(p.canPrev, false);
            assert.equal(p.canNext, true);
          `,
        },
        {
          name: 'next/prev clamp at the edges',
          code: `
            const p = mod.makePaginationLogic(30, 10, 3);
            assert.equal(p.next().page, 3, 'next on the last page stays put');
            assert.equal(p.prev().page, 2);
            assert.equal(mod.makePaginationLogic(30, 10, 1).prev().page, 1);
          `,
        },
        {
          name: 'goTo clamps wild values',
          code: `
            const p = mod.makePaginationLogic(30, 10, 1);
            assert.equal(p.goTo(99).page, 3);
            assert.equal(p.goTo(-5).page, 1);
          `,
        },
        {
          name: 'slice windows any array',
          code: `
            const p = mod.makePaginationLogic(5, 2, 2);
            assert.deepStrictEqual(p.slice(['a', 'b', 'c', 'd', 'e']), ['c', 'd']);
            assert.deepStrictEqual(p.goTo(3).slice(['a', 'b', 'c', 'd', 'e']), ['e']);
          `,
        },
        {
          name: 'constructor clamps a stale page',
          code: `
            const p = mod.makePaginationLogic(10, 10, 7);
            assert.equal(p.page, 1);
            assert.equal(p.canNext, false);
          `,
        },
        {
          name: 'empty data: one page, both flags false',
          code: `
            const p = mod.makePaginationLogic(0, 10);
            assert.equal(p.totalPages, 1);
            assert.equal(p.canNext, false);
            assert.deepStrictEqual(p.slice([]), []);
          `,
        },
      ],
      hints: [
        'Clamp ONCE in the factory; every transition just calls the factory with a raw candidate page.',
        'next: factory(current + 1) — the clamp inside handles the edge. Same for prev and goTo.',
        'slice closes over the start computed from the clamped page.',
      ],
      explanation:
        'The elegant move: transitions do NO clamping of their own — they pass a candidate page to the factory, whose single clamp enforces the invariant for everyone (including stale pages arriving from the constructor). One guarded doorway instead of four careful callers. The generic `slice` on a non-generic interface shows a method can introduce its own type parameter.',
    }),
  ]
);
