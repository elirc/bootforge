import { lesson, quiz, outputEx, variants, code } from '../_lib.mjs';
import { tsFnEx, tsCodeEx } from './_shared.mjs';

export default lesson(
  'children-and-composition',
  'Children, Slots, and Render Props',
  `
## Components that hold other components

Three composition styles cover almost everything:

**1. Children** — the component wraps whatever it is given:

\`\`\`ts
type Child = Element | string;

interface CardProps { title: string; children: Child[] }

function Card({ title, children }: CardProps): Element {
  return {
    type: 'div',
    props: { className: 'card' },
    children: [
      { type: 'h3', props: {}, children: [title] },
      { type: 'div', props: { className: 'card-body' }, children },
    ],
  };
}
\`\`\`

The body div receives the children ARRAY as-is — Card positions them without inspecting them.

**2. Slots** — multiple named children: \`{ header: Element, footer: Element }\`. Use when "the children" is not one blob but distinct regions.

**3. Render props** — the parent provides a FUNCTION that produces elements:

\`\`\`ts
interface ListProps<T> {
  items: T[];
  renderItem: (item: T) => Element;
}
\`\`\`

\`List\` owns the looping and the \`<ul>\`/\`<li>\` scaffolding; the caller owns what each row looks like. The generic \`<T>\` ties the two props together: whatever type \`items\` holds, \`renderItem\` must accept.

### Common mistakes

- Typing children as \`any[]\` — you lose every guarantee; use \`(Element | string)[]\`.
- A wrapper that clones/rebuilds its children — pass the references through untouched.
- Render props typed \`(item: any) => any\`, which silently accepts a renderItem for the wrong row type.
`,
  [
    quiz({
      slug: 'quiz-children-type',
      prompt: 'In our simulation, what is the right type for a `children` prop that accepts text and elements?',
      options: [
        '`string[]`',
        '`(Element | string)[]`',
        '`any[]`',
        '`Element[] | string[]`',
      ],
      answer: 1,
      explanation:
        'Children are heterogeneous: text nodes are plain strings, everything else is an element object. The union array keeps both legal while still rejecting numbers, null holes, or raw data objects. `Element[] | string[]` looks close but allows only all-text or all-element lists, never a mix. (`any[]` also "works" — by turning off checking entirely.)',
    }),
    quiz({
      slug: 'quiz-render-prop-generic',
      prompt:
        'Why type List as `List<T>` with `items: T[]; renderItem: (item: T) => Element` instead of using `any`?',
      options: [
        'Generics make the loop faster',
        '`T` is inferred from `items`, so `renderItem` must accept that same type',
        'Without a type parameter, TypeScript rejects `.map` over an array of objects',
        'So List can call `renderItem` with a default item when `items` is empty',
      ],
      answer: 1,
      explanation:
        'The type parameter is a CONSTRAINT between props: one `T` inferred from `items` flows into `renderItem`’s parameter. With `any`, a renderItem written for products happily receives users and explodes at runtime on the first missing field.',
    }),
    outputEx({
      slug: 'output-passthrough',
      title: 'Predict the output: children pass through by reference',
      language: 'ts',
      code: code`
        interface El { type: string; props: object; children: unknown[] }
        function Wrapper({ children }: { children: El[] }): El {
          return { type: 'section', props: {}, children };
        }
        const inner: El = { type: 'p', props: {}, children: ['hi'] };
        const wrapped = Wrapper({ children: [inner] });
        console.log(wrapped.type);
        console.log(wrapped.children[0] === inner);
        console.log((wrapped.children[0] as El).children[0]);
      `,
      difficulty: 1,
      hints: ['The wrapper stores the SAME array/objects it was handed.'],
      explanation:
        'section, true, hi. The wrapper adds structure around its children but never copies them — `wrapped.children[0]` IS `inner`. Reference pass-through is what lets React skip re-rendering children whose elements are unchanged between renders.',
    }),
    tsFnEx({
      slug: 'card-with-children',
      title: 'Card: title + children blob',
      prompt: code`
        Export \`Card(props)\` typed \`interface CardProps { title: string; children: (Element | string)[] }\` returning
        \`{ type: 'div', props: { className: 'card' }, children: [titleEl, bodyEl] }\` where
        titleEl = \`{ type: 'h3', props: {}, children: [title] }\` and
        bodyEl = \`{ type: 'div', props: { className: 'card-body' }, children }\` (the children array passed through).
      `,
      fn: 'Card',
      cases: [
        {
          args: [{ title: 'Hello', children: ['text', { type: 'p', props: {}, children: ['para'] }] }],
          expect: {
            type: 'div',
            props: { className: 'card' },
            children: [
              { type: 'h3', props: {}, children: ['Hello'] },
              {
                type: 'div',
                props: { className: 'card-body' },
                children: ['text', { type: 'p', props: {}, children: ['para'] }],
              },
            ],
          },
        },
        {
          args: [{ title: 'Empty', children: [] }],
          expect: {
            type: 'div',
            props: { className: 'card' },
            children: [
              { type: 'h3', props: {}, children: ['Empty'] },
              { type: 'div', props: { className: 'card-body' }, children: [] },
            ],
          },
        },
      ],
      difficulty: 1,
      starter: code`
        interface Element { type: string; props: object; children: (Element | string)[] }

        interface CardProps {
          title: string;
          children: (Element | string)[];
        }

        export function Card({ title, children }: CardProps) {
          // your code here
        }
      `,
      solution: code`
        interface Element { type: string; props: object; children: (Element | string)[] }

        interface CardProps {
          title: string;
          children: (Element | string)[];
        }

        export function Card({ title, children }: CardProps) {
          return {
            type: 'div',
            props: { className: 'card' },
            children: [
              { type: 'h3', props: {}, children: [title] },
              { type: 'div', props: { className: 'card-body' }, children },
            ],
          };
        }
      `,
      hints: ['The body div takes the children array directly — do not wrap each child.'],
      explanation:
        'Card adds chrome (border, title) around content it treats as opaque. Shorthand `children` in the body literal passes the array by reference — zero copying, zero knowledge of what is inside, maximum reusability.',
    }),
    tsFnEx({
      slug: 'panel-slots',
      title: 'Named slots',
      prompt: code`
        Export \`Panel(props)\` typed \`interface PanelProps { header: Element; body: Element; footer?: Element }\`.
        Return \`{ type: 'section', props: { className: 'panel' }, children }\` where children is
        \`[headerWrap, bodyWrap]\` plus \`footerWrap\` ONLY when footer is provided:
        headerWrap = \`{ type: 'header', props: {}, children: [header] }\`,
        bodyWrap = \`{ type: 'div', props: {}, children: [body] }\`,
        footerWrap = \`{ type: 'footer', props: {}, children: [footer] }\`.
      `,
      fn: 'Panel',
      cases: [
        {
          args: [{
            header: { type: 'h1', props: {}, children: ['T'] },
            body: { type: 'p', props: {}, children: ['B'] },
            footer: { type: 'small', props: {}, children: ['F'] },
          }],
          expect: {
            type: 'section',
            props: { className: 'panel' },
            children: [
              { type: 'header', props: {}, children: [{ type: 'h1', props: {}, children: ['T'] }] },
              { type: 'div', props: {}, children: [{ type: 'p', props: {}, children: ['B'] }] },
              { type: 'footer', props: {}, children: [{ type: 'small', props: {}, children: ['F'] }] },
            ],
          },
        },
        {
          args: [{
            header: { type: 'h1', props: {}, children: ['T'] },
            body: { type: 'p', props: {}, children: ['B'] },
          }],
          expect: {
            type: 'section',
            props: { className: 'panel' },
            children: [
              { type: 'header', props: {}, children: [{ type: 'h1', props: {}, children: ['T'] }] },
              { type: 'div', props: {}, children: [{ type: 'p', props: {}, children: ['B'] }] },
            ],
          },
        },
      ],
      difficulty: 2,
      starter: code`
        interface Element { type: string; props: object; children: (Element | string)[] }

        interface PanelProps {
          header: Element;
          body: Element;
          footer?: Element;
        }

        export function Panel({ header, body, footer }: PanelProps) {
          // your code here
        }
      `,
      solution: code`
        interface Element { type: string; props: object; children: (Element | string)[] }

        interface PanelProps {
          header: Element;
          body: Element;
          footer?: Element;
        }

        export function Panel({ header, body, footer }: PanelProps) {
          const children: Element[] = [
            { type: 'header', props: {}, children: [header] },
            { type: 'div', props: {}, children: [body] },
          ];
          if (footer) {
            children.push({ type: 'footer', props: {}, children: [footer] });
          }
          return { type: 'section', props: { className: 'panel' }, children };
        }
      `,
      hints: ['Build the two required wraps, push the footer wrap conditionally.'],
      explanation:
        'When regions have distinct meanings, named slots beat one children blob: the type documents exactly what goes where, `footer?:` encodes which regions are optional, and the component cannot receive them in the wrong order — the caller names them.',
    }),
    tsCodeEx({
      slug: 'list-render-prop',
      title: 'List with a render prop',
      prompt: code`
        Export a generic \`List<T>(props)\` typed:
        \`\`\`ts
        interface ListProps<T> {
          items: T[];
          renderItem: (item: T, index: number) => Element;
        }
        \`\`\`
        Return \`{ type: 'ul', props: { className: 'list' }, children }\` where children has, per item,
        \`{ type: 'li', props: { key: index }, children: [renderItem(item, index)] }\`.
      `,
      difficulty: 2,
      starter: code`
        interface Element { type: string; props: object; children: unknown[] }

        interface ListProps<T> {
          items: T[];
          renderItem: (item: T, index: number) => Element;
        }

        export function List<T>({ items, renderItem }: ListProps<T>) {
          // your code here
        }
      `,
      solution: code`
        interface Element { type: string; props: object; children: unknown[] }

        interface ListProps<T> {
          items: T[];
          renderItem: (item: T, index: number) => Element;
        }

        export function List<T>({ items, renderItem }: ListProps<T>) {
          return {
            type: 'ul',
            props: { className: 'list' },
            children: items.map((item, index) => ({
              type: 'li',
              props: { key: index },
              children: [renderItem(item, index)],
            })),
          };
        }
      `,
      tests: [
        {
          name: 'renders each item through the render prop',
          code: `
            assert.equal(typeof mod.List, 'function', 'export List');
            const el = mod.List({
              items: ['a', 'b'],
              renderItem: (s, i) => ({ type: 'em', props: {}, children: [i + ':' + s] }),
            });
            assert.equal(el.type, 'ul');
            assert.equal(el.children.length, 2);
            assert.deepStrictEqual(el.children[0], {
              type: 'li', props: { key: 0 }, children: [{ type: 'em', props: {}, children: ['0:a'] }],
            });
            assert.deepStrictEqual(el.children[1].children[0].children, ['1:b']);
          `,
        },
        {
          name: 'works for object rows (the generic in action)',
          code: `
            const users = [{ name: 'Ada' }, { name: 'Bo' }];
            const el = mod.List({
              items: users,
              renderItem: (u) => ({ type: 'span', props: {}, children: [u.name] }),
            });
            assert.deepStrictEqual(el.children.map((li) => li.children[0].children[0]), ['Ada', 'Bo']);
          `,
        },
        {
          name: 'empty items → empty ul',
          code: `
            const el = mod.List({ items: [], renderItem: () => ({ type: 'i', props: {}, children: [] }) });
            assert.deepStrictEqual(el.children, []);
          `,
        },
      ],
      hints: [
        'map items into li wrappers; call renderItem(item, index) inside each.',
        'The generic changes nothing at runtime — it is erased — but the starter signature shows the contract.',
      ],
      explanation:
        'Inversion of control: List owns iteration and scaffolding, the caller owns row rendering, and `<T>` guarantees they agree on the row type. The second test is the generic earning its keep — the SAME List renders strings and user objects with full type safety at each call site.',
    }),
    tsFnEx({
      slug: 'toolbar-separator',
      title: 'Interleave children',
      prompt: code`
        Export \`Toolbar(props)\` typed \`interface ToolbarProps { children: Element[] }\` returning
        \`{ type: 'div', props: { className: 'toolbar' }, children: out }\` where \`out\` is the children with a
        separator \`{ type: 'span', props: { className: 'sep' }, children: ['|'] }\` inserted BETWEEN each pair
        (none before the first or after the last). A NEW separator object per gap.
      `,
      fn: 'Toolbar',
      cases: [
        {
          args: [{ children: [{ type: 'button', props: {}, children: ['A'] }, { type: 'button', props: {}, children: ['B'] }] }],
          expect: {
            type: 'div',
            props: { className: 'toolbar' },
            children: [
              { type: 'button', props: {}, children: ['A'] },
              { type: 'span', props: { className: 'sep' }, children: ['|'] },
              { type: 'button', props: {}, children: ['B'] },
            ],
          },
        },
        {
          args: [{ children: [{ type: 'button', props: {}, children: ['Solo'] }] }],
          expect: { type: 'div', props: { className: 'toolbar' }, children: [{ type: 'button', props: {}, children: ['Solo'] }] },
        },
        {
          args: [{ children: [] }],
          expect: { type: 'div', props: { className: 'toolbar' }, children: [] },
        },
      ],
      difficulty: 2,
      starter: code`
        interface Element { type: string; props: object; children: (Element | string)[] }

        interface ToolbarProps {
          children: Element[];
        }

        export function Toolbar({ children }: ToolbarProps) {
          // your code here
        }
      `,
      solution: code`
        interface Element { type: string; props: object; children: (Element | string)[] }

        interface ToolbarProps {
          children: Element[];
        }

        export function Toolbar({ children }: ToolbarProps) {
          const out: Element[] = [];
          children.forEach((child, i) => {
            if (i > 0) {
              out.push({ type: 'span', props: { className: 'sep' }, children: ['|'] });
            }
            out.push(child);
          });
          return { type: 'div', props: { className: 'toolbar' }, children: out };
        }
      `,
      hints: ['Push a separator before every child except the first (i > 0).'],
      explanation:
        'A wrapper that INSPECTS positions but not contents: it counts children to place separators yet never looks inside one. The i > 0 guard is the classic join pattern — n items, n−1 separators — the same shape as `array.join` but producing elements.',
    }),
    quiz({
      slug: 'quiz-slot-vs-children',
      prompt: 'When do named slots (`header`, `footer` props) beat a single `children` array?',
      options: [
        'Always: React has deprecated the `children` prop in favor of named slots',
        'When different pieces go in different regions of the layout',
        'When the children update often, since slot props are compared by value, not by reference',
        'When the children are strings',
      ],
      answer: 1,
      explanation:
        'One children blob works when content flows into one place. The moment the component’s layout has distinct regions — header here, footer there — positional children would force a fragile "first child is the header" convention; named props make the mapping explicit and type-checked.',
    }),
    ...variants(
      [
        {
          slug: 'breadcrumbs-elements',
          fn: 'Breadcrumbs',
          iface: 'interface BreadcrumbsProps { parts: string[] }',
          desc: "returns `{ type: 'nav', props: {}, children }`: each part as `{ type: 'a', props: { href: cumulative }, children: [part] }` where cumulative is '/' + the parts so far joined with '/' ('/shop', then '/shop/books', …), separated by the STRING ' / ' between links.",
          cases: [
            {
              args: [{ parts: ['shop', 'books'] }],
              expect: {
                type: 'nav',
                props: {},
                children: [
                  { type: 'a', props: { href: '/shop' }, children: ['shop'] },
                  ' / ',
                  { type: 'a', props: { href: '/shop/books' }, children: ['books'] },
                ],
              },
            },
            {
              args: [{ parts: ['home'] }],
              expect: { type: 'nav', props: {}, children: [{ type: 'a', props: { href: '/home' }, children: ['home'] }] },
            },
            { args: [{ parts: [] }], expect: { type: 'nav', props: {}, children: [] } },
          ],
          sol: code`
            interface BreadcrumbsProps { parts: string[] }

            export function Breadcrumbs({ parts }: BreadcrumbsProps) {
              const children: (object | string)[] = [];
              parts.forEach((part, i) => {
                if (i > 0) children.push(' / ');
                children.push({
                  type: 'a',
                  props: { href: '/' + parts.slice(0, i + 1).join('/') },
                  children: [part],
                });
              });
              return { type: 'nav', props: {}, children };
            }
          `,
          hint: 'Separator before each non-first link (the Toolbar pattern); href from parts.slice(0, i + 1).',
          why: 'Two patterns fused: interleaved separators (from Toolbar) and cumulative paths via slice+join. Children arrays holding BOTH strings and elements is normal — text nodes are first-class children.',
        },
      ],
      (p) =>
        tsFnEx({
          slug: p.slug,
          title: `Composition: ${p.fn}`,
          prompt: `Export \`${p.fn}(props)\` typed \`${p.iface}\` that ${p.desc} (Element = \`{ type, props, children }\`.)`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `${p.iface}\n\nexport function ${p.fn}(props: ${p.fn}Props) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'empty-state',
          fn: 'ListOrEmpty',
          iface: 'interface ListOrEmptyProps { items: Element[]; empty: Element }',
          desc: "returns `{ type: 'ul', props: {}, children: items }` when items is non-empty, otherwise `{ type: 'div', props: { className: 'empty' }, children: [empty] }` — a DIFFERENT root type per branch.",
          cases: [
            {
              args: [{ items: [{ type: 'li', props: {}, children: ['a'] }], empty: { type: 'p', props: {}, children: ['none'] } }],
              expect: { type: 'ul', props: {}, children: [{ type: 'li', props: {}, children: ['a'] }] },
            },
            {
              args: [{ items: [], empty: { type: 'p', props: {}, children: ['none'] } }],
              expect: { type: 'div', props: { className: 'empty' }, children: [{ type: 'p', props: {}, children: ['none'] }] },
            },
          ],
          sol: code`
            interface Element { type: string; props: object; children: (Element | string)[] }

            interface ListOrEmptyProps { items: Element[]; empty: Element }

            export function ListOrEmpty({ items, empty }: ListOrEmptyProps) {
              if (items.length === 0) {
                return { type: 'div', props: { className: 'empty' }, children: [empty] };
              }
              return { type: 'ul', props: {}, children: items };
            }
          `,
          hint: 'An early return for the empty branch keeps both trees flat and readable.',
          why: 'Empty states are first-class UI, not an afterthought — and the EMPTY content arrives as a slot, so each screen writes its own ("No invoices yet" + CTA) while the branching logic is shared. Components may return entirely different trees per branch.',
        },
      ],
      (p) =>
        tsFnEx({
          slug: p.slug,
          title: `Composition: ${p.fn}`,
          prompt: `Export \`${p.fn}(props)\` typed \`${p.iface}\` that ${p.desc} (Element = \`{ type, props, children }\`.)`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `${p.iface}\n\nexport function ${p.fn}(props: ${p.fn}Props) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    quiz({
      slug: 'quiz-different-roots',
      prompt: 'ListOrEmpty returns a `ul` OR a `div` depending on data. Is a component allowed to return differently-shaped trees across renders?',
      options: [
        'No: React throws when the root element type differs from the previous render',
        'Yes: when the root type changes, React replaces that subtree',
        'Only if both roots carry the same `key`, so React can match the two trees',
        'Only class components can do this',
      ],
      answer: 1,
      explanation:
        'Components are functions of props/state to trees — ANY valid tree. When the root type changes between renders, React tears down the old subtree and mounts the new one (losing its local state — worth knowing), but it is entirely legal and common for empty/loading/error branches.',
    }),
    tsCodeEx({
      slug: 'wrap-each',
      title: 'Higher-order wrapping',
      prompt: code`
        Export \`wrapEach(children: Element[], wrapperType: string): Element[]\` returning a new array where each child
        is wrapped: \`{ type: wrapperType, props: {}, children: [child] }\`. The original children objects are reused
        by reference (not cloned); the input array is not mutated.
      `,
      difficulty: 2,
      starter: code`
        interface Element { type: string; props: object; children: unknown[] }

        export function wrapEach(children: Element[], wrapperType: string): Element[] {
          // your code here
        }
      `,
      solution: code`
        interface Element { type: string; props: object; children: unknown[] }

        export function wrapEach(children: Element[], wrapperType: string): Element[] {
          return children.map((child) => ({ type: wrapperType, props: {}, children: [child] }));
        }
      `,
      tests: [
        {
          name: 'wraps each child, reusing references',
          code: `
            assert.equal(typeof mod.wrapEach, 'function', 'export wrapEach');
            const a = { type: 'span', props: {}, children: ['a'] };
            const b = { type: 'span', props: {}, children: ['b'] };
            const out = mod.wrapEach([a, b], 'li');
            assert.equal(out.length, 2);
            assert.equal(out[0].type, 'li');
            assert.strictEqual(out[0].children[0], a, 'the original child must be reused by reference');
            assert.strictEqual(out[1].children[0], b);
          `,
        },
        {
          name: 'input array untouched',
          code: `
            const kids = [{ type: 'i', props: {}, children: [] }];
            const out = mod.wrapEach(kids, 'div');
            assert.equal(kids.length, 1);
            assert.notStrictEqual(out, kids);
          `,
        },
        { name: 'empty in, empty out', code: "assert.deepStrictEqual(mod.wrapEach([], 'li'), []);" },
      ],
      hints: ['map each child into a new wrapper literal containing it.'],
      explanation:
        'This is what a List does to its children internally (`li` around each) and what layout primitives like Stack do with spacing wrappers. New wrappers, same inner references — structure is added, content identity preserved.',
    }),
    tsCodeEx({
      slug: 'tabs-challenge',
      title: 'Challenge: Tabs from slot objects',
      prompt: code`
        Export \`Tabs(props)\` typed:
        \`\`\`ts
        interface Tab { id: string; label: string; content: Element }
        interface TabsProps { tabs: Tab[]; activeId: string; onSelect: (id: string) => void }
        \`\`\`
        Return \`{ type: 'div', props: { className: 'tabs' }, children: [tabBar, activePane] }\`:
        - tabBar = \`{ type: 'nav', props: {}, children }\` with one button per tab:
          \`{ type: 'button', props: { className, onClick }, children: [label] }\`, className 'tab active' when it is the active tab else 'tab'; onClick() calls \`onSelect(tab.id)\`.
        - activePane = \`{ type: 'div', props: { className: 'pane' }, children: [content] }\` of the ACTIVE tab; when \`activeId\` matches no tab, fall back to the FIRST tab's content; with zero tabs, children is \`[]\`.
      `,
      difficulty: 3,
      starter: code`
        interface Element { type: string; props: object; children: unknown[] }

        interface Tab { id: string; label: string; content: Element }

        interface TabsProps {
          tabs: Tab[];
          activeId: string;
          onSelect: (id: string) => void;
        }

        export function Tabs({ tabs, activeId, onSelect }: TabsProps) {
          // your code here
        }
      `,
      solution: code`
        interface Element { type: string; props: object; children: unknown[] }

        interface Tab { id: string; label: string; content: Element }

        interface TabsProps {
          tabs: Tab[];
          activeId: string;
          onSelect: (id: string) => void;
        }

        export function Tabs({ tabs, activeId, onSelect }: TabsProps) {
          const active = tabs.find((t) => t.id === activeId) ?? tabs[0];
          return {
            type: 'div',
            props: { className: 'tabs' },
            children: [
              {
                type: 'nav',
                props: {},
                children: tabs.map((tab) => ({
                  type: 'button',
                  props: {
                    className: active && tab.id === active.id ? 'tab active' : 'tab',
                    onClick: () => onSelect(tab.id),
                  },
                  children: [tab.label],
                })),
              },
              { type: 'div', props: { className: 'pane' }, children: active ? [active.content] : [] },
            ],
          };
        }
      `,
      tests: [
        {
          name: 'renders buttons and the active pane',
          code: `
            assert.equal(typeof mod.Tabs, 'function', 'export Tabs');
            const tabs = [
              { id: 'a', label: 'Alpha', content: { type: 'p', props: {}, children: ['A!'] } },
              { id: 'b', label: 'Beta', content: { type: 'p', props: {}, children: ['B!'] } },
            ];
            const el = mod.Tabs({ tabs, activeId: 'b', onSelect: () => {} });
            const nav = el.children[0];
            assert.deepStrictEqual(nav.children.map((b) => b.children[0]), ['Alpha', 'Beta']);
            assert.deepStrictEqual(nav.children.map((b) => b.props.className), ['tab', 'tab active']);
            assert.deepStrictEqual(el.children[1].children, [tabs[1].content]);
          `,
        },
        {
          name: 'clicking a tab reports its id',
          code: `
            const picked = [];
            const tabs = [
              { id: 'x', label: 'X', content: { type: 'p', props: {}, children: [] } },
              { id: 'y', label: 'Y', content: { type: 'p', props: {}, children: [] } },
            ];
            const el = mod.Tabs({ tabs, activeId: 'x', onSelect: (id) => picked.push(id) });
            el.children[0].children[1].props.onClick();
            assert.deepStrictEqual(picked, ['y']);
          `,
        },
        {
          name: 'unknown activeId falls back to the first tab',
          code: `
            const tabs = [{ id: 'a', label: 'A', content: { type: 'p', props: {}, children: ['first'] } }];
            const el = mod.Tabs({ tabs, activeId: 'zzz', onSelect: () => {} });
            assert.deepStrictEqual(el.children[1].children, [tabs[0].content]);
            assert.equal(el.children[0].children[0].props.className, 'tab active');
          `,
        },
        {
          name: 'zero tabs: empty nav and pane',
          code: `
            const el = mod.Tabs({ tabs: [], activeId: '', onSelect: () => {} });
            assert.deepStrictEqual(el.children[0].children, []);
            assert.deepStrictEqual(el.children[1].children, []);
          `,
        },
      ],
      hints: [
        'Resolve the active tab first: find by id, ?? tabs[0].',
        'The className compares against the RESOLVED active tab, so the fallback highlights correctly.',
        'Guard the empty case: active may be undefined.',
      ],
      explanation:
        'Tabs combine every composition tool: an array of slot OBJECTS (id + label + content), a controlled selection (activeId down, onSelect up — the owner holds which tab is open), and defensive resolution so a stale activeId cannot blank the pane. Resolving `active` once and using it for both the highlight and the pane keeps the two views consistent by construction.',
    }),
  ]
);
