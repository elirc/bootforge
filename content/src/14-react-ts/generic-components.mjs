import { lesson, quiz, outputEx, variants, code } from '../_lib.mjs';
import { tsFnEx, tsCodeEx, TS_CONVENTION } from './_shared.mjs';

export default lesson(
  'generic-components',
  'Generic Components: List<T>, Select<T>, Table<T>',
  `
${TS_CONVENTION}

## One component, any row type

A generic component takes its data type as a parameter. The component never touches \`T\`'s insides directly — the caller supplies the accessor functions:

\`\`\`ts
interface SelectProps<T> {
  options: T[];
  getValue: (opt: T) => string;   // the caller knows how to identify an option
  getLabel: (opt: T) => string;   // ...and how to display it
  selected: string;
}
\`\`\`

The division of knowledge is the design: \`Select\` owns structure (the \`option\` elements, the selected flag); the caller owns domain (what a User or a Currency looks like).

### Column definitions drive tables

The flagship pattern. A table is configured by an array of typed column definitions:

\`\`\`ts
interface ColumnDef<T> {
  header: string;
  cell: (row: T) => string;    // every column knows how to render its cell from a row
}

const cols: ColumnDef<User>[] = [
  { header: 'Name',  cell: (u) => u.name },
  { header: 'Email', cell: (u) => u.email.toLowerCase() },
];
\`\`\`

Walk it: the table component loops rows × columns calling \`col.cell(row)\` — it needs zero knowledge of User. Adding a column is DATA (a new entry), not new component code. Every serious table library (TanStack Table, AG Grid) is this pattern grown up.

### Common mistakes

- Writing \`options: any[]\` — then \`getLabel\` for the wrong type is accepted silently.
- The component reaching into \`T\` (\`opt.label\`) — now it only works for one shape; accessors exist so it never has to.
- Forgetting generics are ERASED: at runtime there is no \`T\`, so behavior tests look identical to JS — the types pay off at the call sites.
`,
  [
    quiz({
      slug: 'quiz-accessor-why',
      prompt: 'Why does `Select<T>` take `getLabel: (opt: T) => string` instead of reading `opt.label` itself?',
      options: [
        'Property access is slow',
        'So Select works for any option type; the caller knows its own shape',
        'Because generic code cannot access properties on a value of a type parameter at all',
        'To avoid re-renders',
      ],
      answer: 1,
      explanation:
        'If Select reads `.label`, only label-shaped options ever work. With the accessor, `Select<Currency>` uses `(c) => c.code` and `Select<User>` uses `(u) => u.name` — same component. And since the accessor’s parameter is `T`, passing a user-accessor with currency options is a compile error.',
    }),
    quiz({
      slug: 'quiz-erasure',
      prompt: 'What remains of `function List<T>(props: ListProps<T>)` in the JavaScript that actually runs?',
      options: [
        'A runtime type check on items',
        'Just `function List(props)` — generics and annotations are erased at compile time',
        'A hidden `T` argument',
        'A Proxy that validates property access',
      ],
      answer: 1,
      explanation:
        'TypeScript types exist only before transpilation; emitted JS has no trace of them. That is why our grader tests behavior — and why "it compiles" never replaces tests: the types verify CONSISTENCY between call sites, the tests verify what the code does.',
    }),
    outputEx({
      slug: 'output-coldef',
      title: 'Predict the output: columns as data',
      language: 'ts',
      code: code`
        interface ColumnDef<T> { header: string; cell: (row: T) => string }
        interface User { name: string; admin: boolean }
        const cols: ColumnDef<User>[] = [
          { header: 'Name', cell: (u) => u.name },
          { header: 'Role', cell: (u) => (u.admin ? 'admin' : 'member') },
        ];
        const rows: User[] = [
          { name: 'Ada', admin: true },
          { name: 'Bo', admin: false },
        ];
        console.log(cols.map((c) => c.header).join('|'));
        for (const r of rows) {
          console.log(cols.map((c) => c.cell(r)).join('|'));
        }
      `,
      difficulty: 2,
      hints: ['Header line first, then one line per row: each column’s cell(row).'],
      explanation:
        'Name|Role, then Ada|admin and Bo|member. The nested map — rows outside, columns inside, `cell(row)` at the intersection — is the entire rendering algorithm of a data table. Everything else (sorting, totals, custom cells) hangs off this loop.',
    }),
    tsCodeEx({
      slug: 'select-generic',
      title: 'Select<T> with accessors',
      prompt: code`
        Export \`Select<T>(props)\` typed:
        \`\`\`ts
        interface SelectProps<T> {
          options: T[];
          getValue: (opt: T) => string;
          getLabel: (opt: T) => string;
          selected: string;
        }
        \`\`\`
        Return \`{ type: 'select', props: {}, children }\` with per option:
        \`{ type: 'option', props: { value: getValue(opt), selected: getValue(opt) === selected }, children: [getLabel(opt)] }\`.
      `,
      difficulty: 2,
      starter: code`
        interface SelectProps<T> {
          options: T[];
          getValue: (opt: T) => string;
          getLabel: (opt: T) => string;
          selected: string;
        }

        export function Select<T>({ options, getValue, getLabel, selected }: SelectProps<T>) {
          // your code here
        }
      `,
      solution: code`
        interface SelectProps<T> {
          options: T[];
          getValue: (opt: T) => string;
          getLabel: (opt: T) => string;
          selected: string;
        }

        export function Select<T>({ options, getValue, getLabel, selected }: SelectProps<T>) {
          return {
            type: 'select',
            props: {},
            children: options.map((opt) => ({
              type: 'option',
              props: { value: getValue(opt), selected: getValue(opt) === selected },
              children: [getLabel(opt)],
            })),
          };
        }
      `,
      tests: [
        {
          name: 'renders currency options through the accessors',
          code: `
            assert.equal(typeof mod.Select, 'function', 'export Select');
            const currencies = [
              { code: 'USD', name: 'US Dollar' },
              { code: 'EUR', name: 'Euro' },
            ];
            const el = mod.Select({
              options: currencies,
              getValue: (c) => c.code,
              getLabel: (c) => c.name,
              selected: 'EUR',
            });
            assert.equal(el.type, 'select');
            assert.deepStrictEqual(el.children.map((o) => o.props.value), ['USD', 'EUR']);
            assert.deepStrictEqual(el.children.map((o) => o.props.selected), [false, true]);
            assert.deepStrictEqual(el.children.map((o) => o.children[0]), ['US Dollar', 'Euro']);
          `,
        },
        {
          name: 'works for plain strings too',
          code: `
            const el = mod.Select({
              options: ['s', 'm', 'l'],
              getValue: (s) => s,
              getLabel: (s) => s.toUpperCase(),
              selected: 'm',
            });
            assert.deepStrictEqual(el.children.map((o) => o.children[0]), ['S', 'M', 'L']);
            assert.equal(el.children[1].props.selected, true);
          `,
        },
        {
          name: 'no match: nothing selected',
          code: `
            const el = mod.Select({ options: ['a'], getValue: (s) => s, getLabel: (s) => s, selected: 'zzz' });
            assert.equal(el.children[0].props.selected, false);
          `,
        },
      ],
      hints: ["The component never inspects T itself: it only calls getValue and getLabel on each option.", 'map options; call the two accessors per option; compare getValue(opt) to selected.'],
      explanation:
        'Currencies and plain strings render through the SAME component — the two tests are the generic’s proof. Select touches options only through getValue/getLabel, so it is closed to domain changes: a new option type means new accessors at the call site, never a new Select.',
    }),
    tsCodeEx({
      slug: 'key-by',
      title: 'Generic helper: keyBy',
      prompt: code`
        Export \`keyBy<T>(items: T[], getKey: (item: T) => string): Record<string, T>\` mapping each item under its key. Later duplicates OVERWRITE earlier ones.
        \`keyBy([{id:'a',v:1}], x => x.id)\` → \`{ a: {id:'a',v:1} }\`.
      `,
      difficulty: 2,
      starter: code`
        export function keyBy<T>(items: T[], getKey: (item: T) => string): Record<string, T> {
          // your code here
        }
      `,
      solution: code`
        export function keyBy<T>(items: T[], getKey: (item: T) => string): Record<string, T> {
          const out: Record<string, T> = {};
          for (const item of items) {
            out[getKey(item)] = item;
          }
          return out;
        }
      `,
      tests: [
        {
          name: 'keys items by the accessor',
          code: `
            assert.equal(typeof mod.keyBy, 'function', 'export keyBy');
            const got = mod.keyBy([{ id: 'a', v: 1 }, { id: 'b', v: 2 }], (x) => x.id);
            assert.deepStrictEqual(got, { a: { id: 'a', v: 1 }, b: { id: 'b', v: 2 } });
          `,
        },
        {
          name: 'later duplicates win',
          code: `
            const got = mod.keyBy([{ id: 'a', v: 1 }, { id: 'a', v: 9 }], (x) => x.id);
            assert.deepStrictEqual(got, { a: { id: 'a', v: 9 } });
          `,
        },
        { name: 'empty input → empty record', code: 'assert.deepStrictEqual(mod.keyBy([], (x) => String(x)), {});' },
      ],
      hints: ['Loop and assign out[getKey(item)] = item.', "const out: Record<string, T> = {}; for (const item of items) out[getKey(item)] = item; return out;"],
      explanation:
        'The lookup-building workhorse behind normalized state: O(1) access by id instead of repeated array.find. Generic + accessor again: keyBy knows indexes, the caller knows identity. "Last duplicate wins" makes re-keying a refreshed server list idempotent.',
    }),
    ...variants(
      [
        {
          slug: 'first-match-generic',
          fn: 'firstWhere',
          sig: 'firstWhere<T>(items: T[], pred: (item: T) => boolean, fallback: T): T',
          desc: 'returns the first item satisfying the predicate, or the fallback when none does.',
          tests: [
            {
              name: 'finds the first match',
              codeStr: `assert.equal(typeof mod.firstWhere, 'function', 'export firstWhere'); assert.deepStrictEqual(mod.firstWhere([1, 5, 8, 9], (n) => n > 4, -1), 5);`,
            },
            { name: 'fallback when nothing matches', codeStr: `assert.equal(mod.firstWhere([1, 2], (n) => n > 10, -1), -1);` },
            {
              name: 'objects flow through unchanged',
              codeStr: `const items = [{ id: 1, done: false }, { id: 2, done: true }]; assert.strictEqual(mod.firstWhere(items, (t) => t.done, items[0]), items[1]);`,
            },
          ],
          sol: code`
            export function firstWhere<T>(items: T[], pred: (item: T) => boolean, fallback: T): T {
              for (const item of items) {
                if (pred(item)) return item;
              }
              return fallback;
            }
          `,
          hint: 'Loop + early return; fall through to the fallback.',
          hint2: "for (const item of items) if (pred(item)) return item; return fallback;",
          why: 'Like Array.find but total: the fallback removes `undefined` from the return type, so callers never need a null check. Encoding "this cannot be missing" in a signature is a small generic utility doing real API design.',
        },
        {
          slug: 'partition-generic',
          fn: 'partition',
          sig: 'partition<T>(items: T[], pred: (item: T) => boolean): [T[], T[]]',
          desc: 'splits items into a tuple: [matching, non-matching], both preserving order.',
          tests: [
            {
              name: 'splits by the predicate',
              codeStr: `assert.equal(typeof mod.partition, 'function', 'export partition'); assert.deepStrictEqual(mod.partition([1, 2, 3, 4], (n) => n % 2 === 0), [[2, 4], [1, 3]]);`,
            },
            { name: 'all one side', codeStr: `assert.deepStrictEqual(mod.partition([1, 3], (n) => n % 2 === 0), [[], [1, 3]]);` },
            { name: 'empty input', codeStr: `assert.deepStrictEqual(mod.partition([], () => true), [[], []]);` },
          ],
          sol: code`
            export function partition<T>(items: T[], pred: (item: T) => boolean): [T[], T[]] {
              const yes: T[] = [];
              const no: T[] = [];
              for (const item of items) {
                (pred(item) ? yes : no).push(item);
              }
              return [yes, no];
            }
          `,
          hint: 'Two accumulators, one pass, return them as a tuple.',
          hint2: "const yes: T[] = [], no: T[] = []; for (const item of items) (pred(item) ? yes : no).push(item); return [yes, no];",
          why: 'The tuple return type `[T[], T[]]` tells destructuring callers exactly what each position holds: `const [done, todo] = partition(...)`. UIs partition constantly — active/archived, read/unread — in one pass instead of two filters.',
        },
        {
          slug: 'unique-by',
          fn: 'uniqueBy',
          sig: 'uniqueBy<T>(items: T[], getKey: (item: T) => string): T[]',
          desc: 'returns the items with duplicates (same key) removed, keeping the FIRST occurrence, order preserved.',
          tests: [
            {
              name: 'first occurrence wins',
              codeStr: `assert.equal(typeof mod.uniqueBy, 'function', 'export uniqueBy'); assert.deepStrictEqual(mod.uniqueBy([{ id: 'a', v: 1 }, { id: 'b', v: 2 }, { id: 'a', v: 3 }], (x) => x.id), [{ id: 'a', v: 1 }, { id: 'b', v: 2 }]);`,
            },
            { name: 'no duplicates passes through', codeStr: `assert.deepStrictEqual(mod.uniqueBy(['x', 'y'], (s) => s), ['x', 'y']);` },
            { name: 'empty', codeStr: `assert.deepStrictEqual(mod.uniqueBy([], (s) => s), []);` },
          ],
          sol: code`
            export function uniqueBy<T>(items: T[], getKey: (item: T) => string): T[] {
              const seen = new Set<string>();
              const out: T[] = [];
              for (const item of items) {
                const key = getKey(item);
                if (!seen.has(key)) {
                  seen.add(key);
                  out.push(item);
                }
              }
              return out;
            }
          `,
          hint: 'A Set of seen keys; push only unseen ones.',
          why: 'Deduping merged API pages before rendering keyed lists prevents the dreaded duplicate-key warning. First-wins (not last-wins like keyBy) preserves the order users already saw — append-only pagination stays stable.',
        },
      ],
      (p) =>
        tsCodeEx({
          slug: p.slug,
          title: `Generic utility: ${p.fn}`,
          prompt: `Export \`${p.sig}\` that ${p.desc}`,
          difficulty: 2,
          starter: `export function ${p.fn}<T>(/* typed params */) {\n  // your code here\n}\n`,
          solution: p.sol,
          tests: p.tests.map((t) => ({ name: t.name, code: t.codeStr })),
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'sort-by-accessor',
          fn: 'sortBy',
          sig: "sortBy<T>(items: T[], getKey: (item: T) => number | string, dir: 'asc' | 'desc'): T[]",
          desc: 'returns a NEW sorted array (input untouched): numbers numerically, strings lexicographically (use < and >), direction per `dir`. Equal keys keep input order.',
          tests: [
            {
              name: 'numeric asc and desc',
              codeStr: `assert.equal(typeof mod.sortBy, 'function', 'export sortBy'); const xs = [{ p: 3 }, { p: 1 }, { p: 2 }]; assert.deepStrictEqual(mod.sortBy(xs, (x) => x.p, 'asc').map((x) => x.p), [1, 2, 3]); assert.deepStrictEqual(mod.sortBy(xs, (x) => x.p, 'desc').map((x) => x.p), [3, 2, 1]); assert.deepStrictEqual(xs.map((x) => x.p), [3, 1, 2], 'input must not be mutated');`,
            },
            {
              name: 'string keys',
              codeStr: `const ws = [{ n: 'pear' }, { n: 'apple' }]; assert.deepStrictEqual(mod.sortBy(ws, (w) => w.n, 'asc').map((w) => w.n), ['apple', 'pear']);`,
            },
            {
              name: 'stable on ties',
              codeStr: `const ts = [{ k: 1, tag: 'first' }, { k: 1, tag: 'second' }]; assert.deepStrictEqual(mod.sortBy(ts, (t) => t.k, 'asc').map((t) => t.tag), ['first', 'second']);`,
            },
          ],
          sol: code`
            export function sortBy<T>(
              items: T[],
              getKey: (item: T) => number | string,
              dir: 'asc' | 'desc'
            ): T[] {
              const sign = dir === 'desc' ? -1 : 1;
              return [...items].sort((a, b) => {
                const ka = getKey(a);
                const kb = getKey(b);
                if (ka < kb) return -1 * sign;
                if (ka > kb) return 1 * sign;
                return 0;
              });
            }
          `,
          hint: 'Copy first, compare with </> (works for both key types), multiply by a direction sign.',
          hint2: "const sign = dir === 'asc' ? 1 : -1; return [...items].sort((a, b) => (getKey(a) < getKey(b) ? -sign : getKey(a) > getKey(b) ? sign : 0));",
          why: 'The </> comparator handles numbers AND strings, unlike subtraction (NaN for strings). The direction as a ±1 multiplier avoids duplicating the comparator. Copy-before-sort carries the immutability rule into generic utilities — table sorting must never reorder state.',
        },
        {
          slug: 'group-by-accessor',
          fn: 'groupBy',
          sig: 'groupBy<T>(items: T[], getKey: (item: T) => string): Record<string, T[]>',
          desc: 'buckets items by key, preserving input order within each bucket.',
          tests: [
            {
              name: 'groups and preserves order',
              codeStr: `assert.equal(typeof mod.groupBy, 'function', 'export groupBy'); const xs = [{ t: 'a', v: 1 }, { t: 'b', v: 2 }, { t: 'a', v: 3 }]; assert.deepStrictEqual(mod.groupBy(xs, (x) => x.t), { a: [{ t: 'a', v: 1 }, { t: 'a', v: 3 }], b: [{ t: 'b', v: 2 }] });`,
            },
            { name: 'empty input', codeStr: `assert.deepStrictEqual(mod.groupBy([], (x) => String(x)), {});` },
            { name: 'keys come from the accessor and buckets keep input order', code: "const items = [{ n: 'a', t: 'x' }, { n: 'b', t: 'y' }, { n: 'c', t: 'x' }]; assert.deepStrictEqual(mod.groupBy(items, (i) => i.t), { x: [items[0], items[2]], y: [items[1]] }); assert.deepStrictEqual(Object.keys(mod.groupBy(items, (i) => i.n)), ['a', 'b', 'c']);" },
          ],
          sol: code`
            export function groupBy<T>(items: T[], getKey: (item: T) => string): Record<string, T[]> {
              const out: Record<string, T[]> = {};
              for (const item of items) {
                const key = getKey(item);
                if (!out[key]) out[key] = [];
                out[key].push(item);
              }
              return out;
            }
          `,
          hint: 'Initialize the bucket on first sight, then push.',
          hint2: "const key = getKey(item); (out[key] ??= []).push(item);",
          why: 'groupBy feeds every sectioned list UI: transactions by month, tickets by status. The lazy bucket initialization (`if (!out[key])`) is the one moving part; everything else is a loop. Kanban boards are groupBy + a column order array.',
        },
        {
          slug: 'max-by-accessor',
          fn: 'maxBy',
          sig: 'maxBy<T>(items: T[], getScore: (item: T) => number): T | null',
          desc: 'returns the item with the highest score, first on ties, or null for an empty array.',
          tests: [
            {
              name: 'finds the max, first wins ties',
              codeStr: `assert.equal(typeof mod.maxBy, 'function', 'export maxBy'); const xs = [{ id: 'a', s: 2 }, { id: 'b', s: 5 }, { id: 'c', s: 5 }]; assert.strictEqual(mod.maxBy(xs, (x) => x.s), xs[1]);`,
            },
            { name: 'null on empty', codeStr: `assert.strictEqual(mod.maxBy([], (x) => 0), null);` },
            { name: 'negative scores', codeStr: `const xs = [{ s: -5 }, { s: -2 }]; assert.strictEqual(mod.maxBy(xs, (x) => x.s), xs[1]);` },
          ],
          sol: code`
            export function maxBy<T>(items: T[], getScore: (item: T) => number): T | null {
              let best: T | null = null;
              let bestScore = -Infinity;
              for (const item of items) {
                const score = getScore(item);
                if (score > bestScore) {
                  best = item;
                  bestScore = score;
                }
              }
              return best;
            }
          `,
          hint: 'Track best + bestScore starting at -Infinity; strict > keeps the first tie.',
          hint2: "let best: T | null = null, bestScore = -Infinity; for (const item of items) { const s = getScore(item); if (s > bestScore) { best = item; bestScore = s; } } return best;",
          why: '-Infinity as the seed makes all-negative arrays work (a 0 seed would return null-ish wrongly). `T | null` is honest about emptiness — callers must handle it, unlike a sneaky undefined.',
        },
      ],
      (p) =>
        tsCodeEx({
          slug: p.slug,
          title: `Generic utility: ${p.fn}`,
          prompt: `Export \`${p.sig}\` that ${p.desc}`,
          difficulty: 2,
          starter: `export function ${p.fn}<T>(/* typed params */) {\n  // your code here\n}\n`,
          solution: p.sol,
          tests: p.tests.map((t) => ({ name: t.name, code: t.codeStr })),
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    tsCodeEx({
      slug: 'sum-count-by',
      title: 'sumBy and countBy',
      prompt: code`
        Export TWO aggregators:
        - \`sumBy<T>(items: T[], getNum: (item: T) => number): number\` — sum of the accessor over all items (0 for empty).
        - \`countBy<T>(items: T[], pred: (item: T) => boolean): number\` — how many items satisfy the predicate.
      `,
      difficulty: 2,
      starter: code`
        export function sumBy<T>(items: T[], getNum: (item: T) => number): number {
          // your code here
        }

        export function countBy<T>(items: T[], pred: (item: T) => boolean): number {
          // your code here
        }
      `,
      solution: code`
        export function sumBy<T>(items: T[], getNum: (item: T) => number): number {
          return items.reduce((sum, item) => sum + getNum(item), 0);
        }

        export function countBy<T>(items: T[], pred: (item: T) => boolean): number {
          return items.reduce((n, item) => n + (pred(item) ? 1 : 0), 0);
        }
      `,
      tests: [
        {
          name: 'sumBy totals through the accessor',
          code: `
            assert.equal(typeof mod.sumBy, 'function', 'export sumBy');
            assert.equal(mod.sumBy([{ cents: 100 }, { cents: 250 }], (x) => x.cents), 350);
            assert.equal(mod.sumBy([], (x) => 1), 0);
          `,
        },
        {
          name: 'countBy counts matches',
          code: `
            assert.equal(typeof mod.countBy, 'function', 'export countBy');
            assert.equal(mod.countBy([1, 2, 3, 4], (n) => n % 2 === 0), 2);
            assert.equal(mod.countBy([], () => true), 0);
          `,
        },
        { name: 'empty inputs give 0 and negative numbers are summed', code: "assert.equal(mod.sumBy([], (x) => x), 0); assert.equal(mod.countBy([], () => true), 0); assert.equal(mod.sumBy([{ v: -2 }, { v: 5 }], (i) => i.v), 3); assert.equal(mod.countBy([1, 2, 3, 4], (n) => n % 2 === 0), 2);" },
      ],
      hints: ['Both are reduce with a 0 seed; countBy adds 1 or 0.', "sumBy: items.reduce((s, i) => s + getNum(i), 0); countBy: items.reduce((n, i) => n + (pred(i) ? 1 : 0), 0)."],
      explanation:
        'The two aggregations behind every stat tile: `sumBy(cart, l => l.cents)` and `countBy(todos, t => !t.done)`. Accessor-parameterized, they never need to know the row type — and the 0 seed makes empty data a non-event instead of an edge case.',
    }),
    tsFnEx({
      slug: 'range-numbers',
      title: 'range for pagers and grids',
      prompt:
        'Export `range(start: number, end: number): number[]` — the integers from start (inclusive) to end (EXCLUSIVE). `range(1, 5)` → `[1,2,3,4]`; `range(3, 3)` → `[]`; start > end also → `[]`.',
      fn: 'range',
      cases: [
        { args: [1, 5], expect: [1, 2, 3, 4] },
        { args: [3, 3], expect: [] },
        { args: [5, 2], expect: [] },
        { args: [0, 3], expect: [0, 1, 2] },
      ],
      difficulty: 1,
      starter: 'export function range(start: number, end: number): number[] {\n  // your code here\n}\n',
      solution: code`
        export function range(start: number, end: number): number[] {
          const out: number[] = [];
          for (let i = start; i < end; i++) out.push(i);
          return out;
        }
      `,
      hints: ['A for loop from start while < end.'],
      explanation:
        'UIs constantly render "n of something" with no backing array — page buttons, star ratings, skeleton rows. `range(1, totalPages + 1).map(renderPageButton)` is the standard move; half-open intervals ([start, end)) compose without off-by-ones.',
    }),
    tsCodeEx({
      slug: 'pluck-column',
      title: 'pluck with keyof',
      prompt: code`
        Export \`pluck<T, K extends keyof T>(items: T[], key: K): T[K][]\` — the values of one property across all items.
        The signature is the exercise: K must be a real key of T, and the return type is the ARRAY OF THAT PROPERTY'S TYPE.
      `,
      difficulty: 2,
      starter: code`
        export function pluck<T, K extends keyof T>(items: T[], key: K): T[K][] {
          // your code here
        }
      `,
      solution: code`
        export function pluck<T, K extends keyof T>(items: T[], key: K): T[K][] {
          return items.map((item) => item[key]);
        }
      `,
      tests: [
        {
          name: 'plucks a property',
          code: `
            assert.equal(typeof mod.pluck, 'function', 'export pluck');
            assert.deepStrictEqual(mod.pluck([{ id: 1, name: 'a' }, { id: 2, name: 'b' }], 'name'), ['a', 'b']);
            assert.deepStrictEqual(mod.pluck([{ id: 1 }], 'id'), [1]);
          `,
        },
        { name: 'empty input', code: "assert.deepStrictEqual(mod.pluck([], 'anything'), []);" },
      ],
      hints: ['One map with an index access — the types do the interesting work.'],
      explanation:
        'Runtime: a one-line map. Compile time: `K extends keyof T` rejects misspelled keys at the call site, and `T[K][]` means plucking `id` from users gives `number[]` while `name` gives `string[]` — the return type CHANGES with the argument. Indexed access types are how library-quality signatures are built.',
    }),
    tsFnEx({
      slug: 'chunk-rows',
      title: 'chunk for grid layouts',
      prompt:
        'Export `chunk<T>(items: T[], size: number): T[][]` splitting items into consecutive groups of `size` (last group may be shorter). `chunk([1,2,3,4,5], 2)` → `[[1,2],[3,4],[5]]`. Size is at least 1.',
      fn: 'chunk',
      cases: [
        { args: [[1, 2, 3, 4, 5], 2], expect: [[1, 2], [3, 4], [5]] },
        { args: [['a', 'b'], 5], expect: [['a', 'b']] },
        { args: [[], 3], expect: [] },
      ],
      difficulty: 2,
      starter: 'export function chunk<T>(items: T[], size: number): T[][] {\n  // your code here\n}\n',
      solution: code`
        export function chunk<T>(items: T[], size: number): T[][] {
          const out: T[][] = [];
          for (let i = 0; i < items.length; i += size) {
            out.push(items.slice(i, i + size));
          }
          return out;
        }
      `,
      hints: ['A for loop striding by size; slice handles the short tail.'],
      explanation:
        'Grid layouts are chunk + nested map: chunk(products, 3) gives the rows, each row maps to cells. The stride loop with slice is cleaner than index arithmetic inside reduce — and slice’s end-clamping makes the ragged last row free.',
    }),
    ...variants(
      [
        {
          slug: 'toggle-sort-dir',
          fn: 'nextSortState',
          desc: "cycles a table column's sort state: `nextSortState(current: 'none' | 'asc' | 'desc')` returns the next in the cycle none → asc → desc → none.",
          cases: [
            { args: ['none'], expect: 'asc' },
            { args: ['asc'], expect: 'desc' },
            { args: ['desc'], expect: 'none' },
          ],
          sol: code`
            type SortState = 'none' | 'asc' | 'desc';

            export function nextSortState(current: SortState): SortState {
              if (current === 'none') return 'asc';
              if (current === 'asc') return 'desc';
              return 'none';
            }
          `,
          hint: 'Three-member cycle, two ifs and a fallthrough.',
          why: 'Clicking a sortable header cycles through three states, and the three-member union makes "unsorted" a first-class value instead of a null-direction hack. This transition pairs with sortBy to complete the sortable table.',
          d: 1,
        },
        {
          slug: 'column-letter',
          fn: 'columnLabel',
          desc: "produces spreadsheet column labels: `columnLabel(index: number)` for 0-based index — 0 → 'A', 25 → 'Z', 26 → 'AA', 27 → 'AB', 51 → 'AZ', 52 → 'BA' (bijective base 26).",
          cases: [
            { args: [0], expect: 'A' },
            { args: [25], expect: 'Z' },
            { args: [26], expect: 'AA' },
            { args: [27], expect: 'AB' },
            { args: [51], expect: 'AZ' },
            { args: [52], expect: 'BA' },
            { args: [701], expect: 'ZZ' },
          ],
          sol: code`
            export function columnLabel(index: number): string {
              let n = index + 1;
              let label = '';
              while (n > 0) {
                const rem = (n - 1) % 26;
                label = String.fromCharCode(65 + rem) + label;
                n = Math.floor((n - 1) / 26);
              }
              return label;
            }
          `,
          nudge: "Like base 26, except there is no zero digit: Z is followed by AA, not BA.",
          hint: 'Bijective base-26: work with n-1 at each step; build the string right to left.',
          why: "There is no zero digit in spreadsheet labels (no column before A), which is why ordinary base-26 fails and the (n-1) adjustment appears at both steps. A classic 'looks trivial, isn't' — now in your toolbox for any grid header.",
          d: 2,
        },
        {
          slug: 'take-around',
          fn: 'neighbors',
          desc: 'for carousels/preloading: `neighbors(items: string[], index: number)` returns `{ prev, current, next }` where prev/next are the adjacent items with WRAP-AROUND, and a single-item array returns it for all three. Assume a valid index and non-empty array.',
          cases: [
            { args: [['a', 'b', 'c'], 1], expect: { prev: 'a', current: 'b', next: 'c' } },
            { args: [['a', 'b', 'c'], 0], expect: { prev: 'c', current: 'a', next: 'b' } },
            { args: [['a', 'b', 'c'], 2], expect: { prev: 'b', current: 'c', next: 'a' } },
            { args: [['solo'], 0], expect: { prev: 'solo', current: 'solo', next: 'solo' } },
          ],
          sol: code`
            export function neighbors(items: string[], index: number) {
              const n = items.length;
              return {
                prev: items[(index - 1 + n) % n],
                current: items[index],
                next: items[(index + 1) % n],
              };
            }
          `,
          nudge: "prev and next wrap around the ends: the item before index 0 is the last one.",
          hint: 'The +n before % n handles index 0 going to the last element.',
          why: 'Image carousels preload prev/next; the wrap arithmetic is cycleIndex from the hooks lesson applied twice. The single-item case needs no special code — the modulo collapses everything to index 0 naturally.',
          d: 2,
        },
        {
          slug: 'move-sort-keys',
          fn: 'applySort',
          desc: "combines state + data: `applySort(rows: Array<{ [k: string]: string | number }>, key: string, dir: 'none' | 'asc' | 'desc')` returns the rows sorted by `rows[i][key]` (numbers numerically, strings with < / >) per dir — or the ORIGINAL ARRAY (same reference) when dir is 'none'. No input mutation when sorting.",
          cases: [
            {
              args: [[{ n: 2 }, { n: 1 }], 'n', 'asc'],
              expect: [{ n: 1 }, { n: 2 }],
            },
            {
              args: [[{ n: 2 }, { n: 1 }], 'n', 'desc'],
              expect: [{ n: 2 }, { n: 1 }],
            },
            {
              args: [[{ n: 2 }, { n: 1 }], 'n', 'none'],
              expect: [{ n: 2 }, { n: 1 }],
            },
          ],
          sol: code`
            export function applySort(
              rows: Array<{ [k: string]: string | number }>,
              key: string,
              dir: 'none' | 'asc' | 'desc'
            ) {
              if (dir === 'none') return rows;
              const sign = dir === 'desc' ? -1 : 1;
              return [...rows].sort((a, b) => {
                if (a[key] < b[key]) return -1 * sign;
                if (a[key] > b[key]) return 1 * sign;
                return 0;
              });
            }
          `,
          hint: "'none' returns rows untouched (the unsorted original IS the answer); otherwise copy + sort.",
          hint2: "if (dir === 'none') return rows; const sign = dir === 'asc' ? 1 : -1; return [...rows].sort((a, b) => (a[key] < b[key] ? -sign : a[key] > b[key] ? sign : 0));",
          why: "The 'none' state is why tables keep their ORIGINAL row order around: unsorted means server order, not 'sorted by nothing'. Returning the same reference for none also lets memoized rows skip re-rendering when a user cycles back to unsorted.",
          d: 2,
        },
      ],
      (p) =>
        tsFnEx({
          slug: p.slug,
          title: `Table state: ${p.fn}`,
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
      slug: 'quiz-two-type-params',
      prompt: 'mapPage-style helpers use TWO type parameters: `map<T, U>(items: T[], fn: (t: T) => U): U[]`. Why not just one?',
      options: [
        'Two parameters run faster',
        'Input and output types differ: User in, string out needs two parameters',
        'U is required for arrays',
        'One parameter is a syntax error when the function both receives and returns values',
      ],
      answer: 1,
      explanation:
        'Each type parameter is an independent degree of freedom. `<T>` alone could only type transformations T→T; the second parameter lets the compiler infer the OUTPUT type from the callback and flow it onward — which is exactly how Array.prototype.map is typed in the standard library.',
    }),
    quiz({
      slug: 'quiz-generic-constraint',
      prompt: 'A table needs each row to have an `id: string` for keys. How do you express "any row type, as long as it has an id"?',
      options: [
        '`function Table<T>(...)` and hope',
        '`function Table<T extends { id: string }>(...)`',
        '`function Table(rows: { id: string }[])` — forget generics',
        '`function Table<T | { id: string }>(...)`',
      ],
      answer: 1,
      explanation:
        '`T extends { id: string }` keeps the full row type flowing through (cells still see every field) while guaranteeing the one property the component itself reads. Option 3 type-checks but NARROWS rows to just `{id}` inside — your cell accessors lose their fields.',
    }),
    tsCodeEx({
      slug: 'table-challenge',
      title: 'Challenge: Table<T> driven by ColumnDef<T>[]',
      prompt: code`
        Export \`Table<T>(props)\` typed:
        \`\`\`ts
        interface ColumnDef<T> { header: string; cell: (row: T) => string }
        interface TableProps<T> {
          columns: ColumnDef<T>[];
          rows: T[];
          getRowKey: (row: T) => string;
          emptyMessage?: string;          // default 'No data'
        }
        \`\`\`
        Return \`{ type: 'table', props: {}, children: [thead, tbody] }\`:
        - thead = \`{ type: 'thead', props: {}, children: [headRow] }\`; headRow = \`{ type: 'tr', props: {}, children }\` with \`{ type: 'th', props: {}, children: [col.header] }\` per column.
        - tbody = \`{ type: 'tbody', props: {}, children }\`:
          - with rows: per row \`{ type: 'tr', props: { key: getRowKey(row) }, children }\`, each cell \`{ type: 'td', props: {}, children: [col.cell(row)] }\` in column order.
          - with NO rows: a single \`{ type: 'tr', props: {}, children: [ { type: 'td', props: { colSpan: columns.length }, children: [emptyMessage] } ] }\`.
      `,
      difficulty: 3,
      starter: code`
        interface ColumnDef<T> { header: string; cell: (row: T) => string }

        interface TableProps<T> {
          columns: ColumnDef<T>[];
          rows: T[];
          getRowKey: (row: T) => string;
          emptyMessage?: string;
        }

        export function Table<T>({ columns, rows, getRowKey, emptyMessage = 'No data' }: TableProps<T>) {
          // your code here
        }
      `,
      solution: code`
        interface ColumnDef<T> { header: string; cell: (row: T) => string }

        interface TableProps<T> {
          columns: ColumnDef<T>[];
          rows: T[];
          getRowKey: (row: T) => string;
          emptyMessage?: string;
        }

        export function Table<T>({ columns, rows, getRowKey, emptyMessage = 'No data' }: TableProps<T>) {
          const headRow = {
            type: 'tr',
            props: {},
            children: columns.map((col) => ({ type: 'th', props: {}, children: [col.header] })),
          };
          const bodyChildren = rows.length
            ? rows.map((row) => ({
                type: 'tr',
                props: { key: getRowKey(row) },
                children: columns.map((col) => ({ type: 'td', props: {}, children: [col.cell(row)] })),
              }))
            : [
                {
                  type: 'tr',
                  props: {},
                  children: [{ type: 'td', props: { colSpan: columns.length }, children: [emptyMessage] }],
                },
              ];
          return {
            type: 'table',
            props: {},
            children: [
              { type: 'thead', props: {}, children: [headRow] },
              { type: 'tbody', props: {}, children: bodyChildren },
            ],
          };
        }
      `,
      tests: [
        {
          name: 'headers from column defs',
          code: `
            assert.equal(typeof mod.Table, 'function', 'export Table');
            const columns = [
              { header: 'Name', cell: (u) => u.name },
              { header: 'Age', cell: (u) => String(u.age) },
            ];
            const el = mod.Table({ columns, rows: [], getRowKey: (u) => u.name });
            const ths = el.children[0].children[0].children;
            assert.deepStrictEqual(ths.map((th) => th.children[0]), ['Name', 'Age']);
          `,
        },
        {
          name: 'cells computed per row × column, keys from getRowKey',
          code: `
            const columns = [
              { header: 'Name', cell: (u) => u.name },
              { header: 'Age', cell: (u) => String(u.age) },
            ];
            const rows = [{ id: 'u1', name: 'Ada', age: 36 }, { id: 'u2', name: 'Bo', age: 29 }];
            const el = mod.Table({ columns, rows, getRowKey: (u) => u.id });
            const trs = el.children[1].children;
            assert.equal(trs.length, 2);
            assert.deepStrictEqual(trs.map((tr) => tr.props.key), ['u1', 'u2']);
            assert.deepStrictEqual(trs[0].children.map((td) => td.children[0]), ['Ada', '36']);
            assert.deepStrictEqual(trs[1].children.map((td) => td.children[0]), ['Bo', '29']);
          `,
        },
        {
          name: 'empty rows: default message spanning all columns',
          code: `
            const columns = [{ header: 'A', cell: () => '' }, { header: 'B', cell: () => '' }, { header: 'C', cell: () => '' }];
            const el = mod.Table({ columns, rows: [], getRowKey: () => '' });
            const tr = el.children[1].children[0];
            assert.equal(tr.children.length, 1);
            assert.equal(tr.children[0].props.colSpan, 3);
            assert.deepStrictEqual(tr.children[0].children, ['No data']);
          `,
        },
        {
          name: 'custom empty message',
          code: `
            const el = mod.Table({ columns: [{ header: 'X', cell: () => '' }], rows: [], getRowKey: () => '', emptyMessage: 'Nothing yet' });
            assert.deepStrictEqual(el.children[1].children[0].children[0].children, ['Nothing yet']);
          `,
        },
      ],
      hints: [
        'Head: one tr of th from columns. Body: rows.map over columns.map.',
        'The empty state replaces the row list — one tr with one td whose colSpan is columns.length.',
        'All of T flows through getRowKey and col.cell; the Table itself never reads row fields.',
      ],
      explanation:
        'The config-driven table: the component is a dumb rows×columns loop, while columns — data, not code — decide what is shown. Adding a formatted date column or a computed total column means appending a ColumnDef at the call site, with the compiler checking each `cell` against the row type. The colSpan empty state is the detail that separates demo tables from product tables.',
    }),
  ]
);
