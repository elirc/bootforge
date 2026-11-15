import { lesson, quiz, outputEx, variants, code } from '../_lib.mjs';
import { tsFnEx, tsCodeEx, TS_CONVENTION } from './_shared.mjs';

export default lesson(
  'children-and-composition',
  'Children, Slots, and Render Props',
  `
${TS_CONVENTION}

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
        '`Element`',
      ],
      answer: 1,
      explanation:
        'Children are heterogeneous: text nodes are plain strings, everything else is an element object. The union array keeps both legal while still rejecting numbers, null holes, or raw data objects. (`any[]` also "works" — by turning off checking entirely.)',
    }),
    quiz({
      slug: 'quiz-render-prop-generic',
      prompt:
        'Why type List as `List<T>` with `items: T[]; renderItem: (item: T) => Element` instead of using `any`?',
      options: [
        'Generics make the loop faster',
        'It links the props: with `items: User[]`, `renderItem` must accept a `User`',
        'Generics are required for arrays',
        'So List can render without a renderItem, falling back to the items\' own string form',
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
        { args: [{ header: { type: 'h2', props: {}, children: ['H'] }, body: { type: 'div', props: {}, children: [] } }], expect: {"type":"section","props":{"className":"panel"},"children":[{"type":"header","props":{},"children":[{"type":"h2","props":{},"children":["H"]}]},{"type":"div","props":{},"children":[{"type":"div","props":{},"children":[]}]}]}, label: "no footer" },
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
      hints: ["footer is optional: the result has two wrapped children without it and three with it.", 'Build the two required wraps, push the footer wrap conditionally.'],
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
      hints: ['Push a separator before every child except the first (i > 0).', "children.forEach((child, i) => { if (i > 0) out.push(separator); out.push(child); });"],
      explanation:
        'A wrapper that INSPECTS positions but not contents: it counts children to place separators yet never looks inside one. The i > 0 guard is the classic join pattern — n items, n−1 separators — the same shape as `array.join` but producing elements.',
    }),
    quiz({
      slug: 'quiz-slot-vs-children',
      prompt: 'When do named slots (`header`, `footer` props) beat a single `children` array?',
      options: [
        'Always — children is legacy',
        'When different pieces go in different places in the layout',
        'When there are more than three children, since children only holds a few elements',
        'When the children are strings',
      ],
      answer: 1,
      explanation:
        'One children blob works when content flows into one place. The moment the component’s layout has distinct regions — header here, footer there — positional children would force a fragile "first child is the header" convention; named props make the mapping explicit and type-checked.',
    }),
    ...variants(
      [
        {
          slug: 'figure-slots',
          fn: 'Figure',
          iface: 'interface FigureProps { image: Element; caption?: string }',
          desc: "returns `{ type: 'figure', props: {}, children }`: the image element, plus `{ type: 'figcaption', props: {}, children: [caption] }` ONLY when caption is provided and non-empty.",
          cases: [
            {
              args: [{ image: { type: 'img', props: { src: 'a.png' }, children: [] }, caption: 'A' }],
              expect: {
                type: 'figure',
                props: {},
                children: [
                  { type: 'img', props: { src: 'a.png' }, children: [] },
                  { type: 'figcaption', props: {}, children: ['A'] },
                ],
              },
            },
            {
              args: [{ image: { type: 'img', props: { src: 'b.png' }, children: [] } }],
              expect: { type: 'figure', props: {}, children: [{ type: 'img', props: { src: 'b.png' }, children: [] }] },
            },
            {
              args: [{ image: { type: 'img', props: { src: 'c.png' }, children: [] }, caption: '' }],
              expect: { type: 'figure', props: {}, children: [{ type: 'img', props: { src: 'c.png' }, children: [] }] },
            },
          ],
          sol: code`
            interface Element { type: string; props: object; children: (Element | string)[] }

            interface FigureProps { image: Element; caption?: string }

            export function Figure({ image, caption }: FigureProps) {
              const children: Element[] = [image];
              if (caption) {
                children.push({ type: 'figcaption', props: {}, children: [caption] });
              }
              return { type: 'figure', props: {}, children };
            }
          `,
          nudge: "The image is always the first child; a figcaption follows only when there is caption text.",
          hint: 'Truthiness is RIGHT here: both undefined and "" mean "no caption".',
          why: 'Contrast with Chip’s count: for optional STRINGS, empty usually means absent, so plain truthiness is the correct check — a reminder that the undefined-vs-falsy decision is per-type, not a reflex.',
        },
        {
          slug: 'definition-list',
          fn: 'DefinitionList',
          iface: 'interface DefinitionListProps { entries: Array<{ term: string; def: string }> }',
          desc: "returns `{ type: 'dl', props: {}, children }` where each entry contributes TWO consecutive children: `{ type: 'dt', props: {}, children: [term] }` then `{ type: 'dd', props: {}, children: [def] }`.",
          cases: [
            {
              args: [{ entries: [{ term: 'CPU', def: 'brain' }, { term: 'RAM', def: 'memory' }] }],
              expect: {
                type: 'dl',
                props: {},
                children: [
                  { type: 'dt', props: {}, children: ['CPU'] },
                  { type: 'dd', props: {}, children: ['brain'] },
                  { type: 'dt', props: {}, children: ['RAM'] },
                  { type: 'dd', props: {}, children: ['memory'] },
                ],
              },
            },
            { args: [{ entries: [] }], expect: { type: 'dl', props: {}, children: [] } },
            { args: [{ entries: [] }], expect: {"type":"dl","props":{},"children":[]}, label: "edge: no entries" },
          ],
          sol: code`
            interface DefinitionListProps { entries: Array<{ term: string; def: string }> }

            export function DefinitionList({ entries }: DefinitionListProps) {
              return {
                type: 'dl',
                props: {},
                children: entries.flatMap((e) => [
                  { type: 'dt', props: {}, children: [e.term] },
                  { type: 'dd', props: {}, children: [e.def] },
                ]),
              };
            }
          `,
          hint: 'One entry → two elements: flatMap (or a loop pushing twice).',
          hint2: "entries.flatMap((e) => [{ type: 'dt', props: {}, children: [e.term] }, { type: 'dd', props: {}, children: [e.def] }])",
          why: 'When one datum produces MULTIPLE children, `flatMap` is the tool: map would nest arrays. The flat dt/dd sequence is also how the real `<dl>` element works — structure encoded by order, not nesting.',
        },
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
          nudge: "Each link's href is the path up to and including its own part, so the third link points at /a/b/c.",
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
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'media-object',
          fn: 'MediaObject',
          iface: 'interface MediaObjectProps { media: Element; body: Element; align?: "left" | "right" }',
          desc: "(align defaults to 'left') returns `{ type: 'div', props: { className: 'media media-' + align }, children }` where children is `[media, body]` for left and `[body, media]` for right.",
          cases: [
            {
              args: [{ media: { type: 'img', props: {}, children: [] }, body: { type: 'p', props: {}, children: ['x'] } }],
              expect: {
                type: 'div',
                props: { className: 'media media-left' },
                children: [{ type: 'img', props: {}, children: [] }, { type: 'p', props: {}, children: ['x'] }],
              },
            },
            {
              args: [{ media: { type: 'img', props: {}, children: [] }, body: { type: 'p', props: {}, children: ['x'] }, align: 'right' }],
              expect: {
                type: 'div',
                props: { className: 'media media-right' },
                children: [{ type: 'p', props: {}, children: ['x'] }, { type: 'img', props: {}, children: [] }],
              },
            },
            { args: [{ media: { type: 'img', props: {}, children: [] }, body: { type: 'p', props: {}, children: ['y'] }, align: 'right' }], expect: {"type":"div","props":{"className":"media media-right"},"children":[{"type":"p","props":{},"children":["y"]},{"type":"img","props":{},"children":[]}]}, label: "right aligned" },
          ],
          sol: code`
            interface Element { type: string; props: object; children: (Element | string)[] }

            interface MediaObjectProps { media: Element; body: Element; align?: 'left' | 'right' }

            export function MediaObject({ media, body, align = 'left' }: MediaObjectProps) {
              return {
                type: 'div',
                props: { className: 'media media-' + align },
                children: align === 'right' ? [body, media] : [media, body],
              };
            }
          `,
          nudge: "Default align to 'left'; it decides both the className suffix and whether media comes first.",
          hint: 'A ternary picks the children ORDER; the className carries the variant too.',
          why: 'Slot order driven by a union prop: the component owns layout decisions (which side), the caller owns content. The avatar-next-to-text "media object" is one of the oldest named patterns in CSS — here typed.',
        },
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
            { args: [{ items: [], empty: { type: 'p', props: {}, children: ['Nothing'] } }], expect: {"type":"div","props":{"className":"empty"},"children":[{"type":"p","props":{},"children":["Nothing"]}]}, label: "empty list shows the empty element" },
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
          nudge: "Two different trees: one for a list with items, one for zero items. Decide with items.length first.",
          hint: 'An early return for the empty branch keeps both trees flat and readable.',
          why: 'Empty states are first-class UI, not an afterthought — and the EMPTY content arrives as a slot, so each screen writes its own ("No invoices yet" + CTA) while the branching logic is shared. Components may return entirely different trees per branch.',
        },
        {
          slug: 'stack-spacing',
          fn: 'Stack',
          iface: "interface StackProps { children: Element[]; gap?: 'sm' | 'md' | 'lg' }",
          desc: "(gap defaults to 'md') returns `{ type: 'div', props: { className: 'stack gap-' + gap }, children }` — children passed through untouched.",
          cases: [
            {
              args: [{ children: [{ type: 'p', props: {}, children: ['a'] }] }],
              expect: { type: 'div', props: { className: 'stack gap-md' }, children: [{ type: 'p', props: {}, children: ['a'] }] },
            },
            {
              args: [{ children: [], gap: 'lg' }],
              expect: { type: 'div', props: { className: 'stack gap-lg' }, children: [] },
            },
            { args: [{ children: [{ type: 'p', props: {}, children: ['a'] }, { type: 'p', props: {}, children: ['b'] }], gap: 'lg' }], expect: {"type":"div","props":{"className":"stack gap-lg"},"children":[{"type":"p","props":{},"children":["a"]},{"type":"p","props":{},"children":["b"]}]}, label: "large gap, two children" },
          ],
          sol: code`
            interface Element { type: string; props: object; children: (Element | string)[] }

            interface StackProps { children: Element[]; gap?: 'sm' | 'md' | 'lg' }

            export function Stack({ children, gap = 'md' }: StackProps) {
              return { type: 'div', props: { className: 'stack gap-' + gap }, children };
            }
          `,
          hint: 'One wrapper div; the gap union becomes a class suffix.',
          hint2: "className: 'stack gap-' + gap with gap defaulting to 'md'; the children pass through unchanged.",
          why: 'Layout primitives (Stack, Inline, Grid) are the thinnest useful components: a typed gap scale + pass-through children. Design systems are built from dozens of these one-liners precisely BECAUSE the union type pins spacing to the approved scale.',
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
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    quiz({
      slug: 'quiz-different-roots',
      prompt: 'ListOrEmpty returns a `ul` OR a `div` depending on data. Is a component allowed to return differently-shaped trees across renders?',
      options: [
        'No — the root type must be stable',
        'Yes: any valid tree each render; React replaces subtrees whose type changed',
        'Only with a key prop',
        'Only class components can do this, since function components keep one root element',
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
      hints: ['map each child into a new wrapper literal containing it.', "children.map((child) => ({ type: wrapperType, props: {}, children: [child] }))"],
      explanation:
        'This is what a List does to its children internally (`li` around each) and what layout primitives like Stack do with spacing wrappers. New wrappers, same inner references — structure is added, content identity preserved.',
    }),
    tsFnEx({
      slug: 'count-text-children',
      title: 'Inspect mixed children',
      prompt: code`
        Export \`childStats(children: (Element | string)[])\` returning \`{ textNodes: number; elements: number; totalTextLength: number }\`
        — strings count as textNodes (their lengths summed); objects count as elements (no recursion — top level only).
      `,
      fn: 'childStats',
      cases: [
        {
          args: [[ 'hi', { type: 'b', props: {}, children: [] }, 'yo!' ]],
          expect: { textNodes: 2, elements: 1, totalTextLength: 5 },
        },
        { args: [[]], expect: { textNodes: 0, elements: 0, totalTextLength: 0 } },
        {
          args: [[{ type: 'i', props: {}, children: [] }, { type: 'u', props: {}, children: [] }]],
          expect: { textNodes: 0, elements: 2, totalTextLength: 0 },
        },
      ],
      difficulty: 2,
      starter: code`
        interface Element { type: string; props: object; children: unknown[] }

        export function childStats(children: (Element | string)[]) {
          // your code here
        }
      `,
      solution: code`
        interface Element { type: string; props: object; children: unknown[] }

        export function childStats(children: (Element | string)[]) {
          let textNodes = 0;
          let elements = 0;
          let totalTextLength = 0;
          for (const child of children) {
            if (typeof child === 'string') {
              textNodes++;
              totalTextLength += child.length;
            } else {
              elements++;
            }
          }
          return { textNodes, elements, totalTextLength };
        }
      `,
      hints: ["typeof child === 'string' is the discriminator for the union.", "for each child: if (typeof child === 'string') { textNodes++; totalTextLength += child.length; } else elements++;"],
      explanation:
        '`typeof` narrowing on a union of string | object: inside the if, TypeScript knows `child.length` is a string length; in the else, that it is an element. The same narrowing you used for discriminated unions, driven by a typeof check instead of a tag field.',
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
