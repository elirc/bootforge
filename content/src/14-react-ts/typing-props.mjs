import { lesson, quiz, outputEx, variants, code } from '../_lib.mjs';
import { tsFnEx, tsCodeEx, TS_CONVENTION } from './_shared.mjs';

export default lesson(
  'typing-props',
  'Typing Props: Interfaces, Optionals, Unions',
  `
${TS_CONVENTION}

## Props get an interface

A component's props are its public API — give them a named type:

\`\`\`ts
interface ButtonProps {
  label: string;
  kind: 'primary' | 'danger';   // a union of literals: only these two strings compile
  disabled?: boolean;           // optional — callers may omit it
}

function Button({ label, kind, disabled = false }: ButtonProps): Element {
  const className = 'btn btn-' + kind + (disabled ? ' btn-disabled' : '');
  return { type: 'button', props: { className, disabled }, children: [label] };
}
\`\`\`

Walk the example:
- \`kind: 'primary' | 'danger'\` is a **literal union** — passing \`'primry'\` is a compile error, which kills a whole class of typo bugs before runtime.
- \`disabled?: boolean\` plus the **destructuring default** \`disabled = false\` is the idiomatic optional-with-default pair: the type says "may be omitted", the default says what omission means.
- The return type \`Element\` (our \`{ type, props, children }\` shape) documents that this is a component.

### Variant → presentation mapping

Union props shine when each variant maps to concrete presentation. Keep the mapping in a typed lookup:

\`\`\`ts
const toneClass: Record<Tone, string> = { ok: 'green', warn: 'amber', danger: 'red' };
\`\`\`

\`Record<Tone, string>\` forces an entry for EVERY member of the union — add a tone, and every mapping that forgot it stops compiling.

### Common mistakes

- \`kind: string\` instead of a literal union — accepts any typo, autocompletes nothing.
- Optional prop without a default: \`disabled\` is then \`boolean | undefined\` everywhere it is used.
- Defaulting with \`||\` (\`props.count || 10\` turns a legitimate 0 into 10 — use \`??\` or destructuring defaults).
`,
  [
    quiz({
      slug: 'quiz-literal-union',
      prompt: "What does typing a prop as `kind: 'primary' | 'danger'` (instead of `kind: string`) buy you?",
      options: [
        'Faster string comparisons at runtime, because literal types are interned by React',
        'The compiler rejects other strings, and editors suggest the valid two',
        'The prop becomes optional',
        'React validates the prop at runtime',
      ],
      answer: 1,
      explanation:
        'A union of string literals narrows the type to exactly the valid values: typos fail at compile time and the editor offers the finite list. At runtime nothing changes — types are erased — which is why the GRADER here checks behavior while the starters still show the union.',
    }),
    quiz({
      slug: 'quiz-optional-default',
      prompt:
        'Props are `{ count?: number }`. The component does `const { count = 10 } = props`. The caller passes `count: 0`. What is `count` inside?',
      options: ['10 — falsy values trigger the default', '0 — destructuring defaults apply only to `undefined`', 'undefined', 'A type error'],
      answer: 1,
      explanation:
        'Destructuring defaults (like `??`) fire ONLY for `undefined` — 0, empty string, and false are respected. This is exactly why `props.count || 10` is a bug for numeric props: `||` treats 0 as missing.',
    }),
    outputEx({
      slug: 'output-default-vs-or',
      title: 'Predict the output: ?? vs ||',
      language: 'ts',
      code: code`
        interface Props { count?: number; label?: string }
        function render(props: Props): string {
          const bad = props.count || 10;
          const good = props.count ?? 10;
          const label = props.label ?? 'items';
          return bad + '/' + good + ' ' + label;
        }
        console.log(render({ count: 0 }));
        console.log(render({}));
      `,
      difficulty: 2,
      hints: ['|| falls back on ANY falsy value; ?? only on null/undefined.'],
      explanation:
        "With `count: 0`: `||` sees falsy 0 and substitutes 10, while `??` keeps the real 0 → '10/0 items'. With `{}` both fall back → '10/10 items'. For numeric and string props, `??` (or a destructuring default) is the correct idiom.",
    }),
    tsFnEx({
      slug: 'button-kind',
      title: 'Button with a kind union',
      prompt: code`
        Export \`Button(props)\` with props typed as
        \`interface ButtonProps { label: string; kind: 'primary' | 'danger' }\`.
        Return \`{ type: 'button', props: { className: 'btn btn-' + kind }, children: [label] }\`.
      `,
      fn: 'Button',
      cases: [
        {
          args: [{ label: 'Save', kind: 'primary' }],
          expect: { type: 'button', props: { className: 'btn btn-primary' }, children: ['Save'] },
        },
        {
          args: [{ label: 'Delete', kind: 'danger' }],
          expect: { type: 'button', props: { className: 'btn btn-danger' }, children: ['Delete'] },
        },
      ],
      difficulty: 1,
      starter: code`
        interface ButtonProps {
          label: string;
          kind: 'primary' | 'danger';
        }

        export function Button({ label, kind }: ButtonProps) {
          // your code here
        }
      `,
      solution: code`
        interface ButtonProps {
          label: string;
          kind: 'primary' | 'danger';
        }

        export function Button({ label, kind }: ButtonProps) {
          return { type: 'button', props: { className: 'btn btn-' + kind }, children: [label] };
        }
      `,
      hints: ['Concatenate the kind into the className; label is the only child.'],
      explanation:
        'The union type restricts `kind` to the two variants the CSS actually defines, so the string concatenation can never build a class that does not exist. The runtime code is one line; the interface is the contract that keeps every caller honest.',
    }),
    tsFnEx({
      slug: 'badge-optional-tone',
      title: 'Optional prop with a default',
      prompt: code`
        Export \`Badge(props)\` typed \`interface BadgeProps { text: string; tone?: 'info' | 'success' | 'error' }\`
        where tone DEFAULTS to \`'info'\` when omitted.
        Return \`{ type: 'span', props: { className: 'badge-' + tone }, children: [text] }\`.
      `,
      fn: 'Badge',
      cases: [
        { args: [{ text: 'New' }], expect: { type: 'span', props: { className: 'badge-info' }, children: ['New'] } },
        {
          args: [{ text: 'Done', tone: 'success' }],
          expect: { type: 'span', props: { className: 'badge-success' }, children: ['Done'] },
        },
      ],
      difficulty: 1,
      starter: code`
        interface BadgeProps {
          text: string;
          tone?: 'info' | 'success' | 'error';
        }

        export function Badge({ text, tone = 'info' }: BadgeProps) {
          // your code here
        }
      `,
      solution: code`
        interface BadgeProps {
          text: string;
          tone?: 'info' | 'success' | 'error';
        }

        export function Badge({ text, tone = 'info' }: BadgeProps) {
          return { type: 'span', props: { className: 'badge-' + tone }, children: [text] };
        }
      `,
      hints: ['The starter already wires the destructuring default — just build the element.'],
      explanation:
        "`tone?:` in the interface plus `tone = 'info'` in the destructuring is the complete optional-prop idiom: callers may omit it, and inside the function `tone` is a plain (never-undefined) union member. The default is visible in the signature, where readers look first.",
    }),
    tsFnEx({
      slug: 'avatar-size-map',
      title: 'Union → values with Record',
      prompt: code`
        Export \`Avatar(props)\` typed \`interface AvatarProps { name: string; size?: 'sm' | 'md' | 'lg' }\` (default 'md').
        Map sizes to pixels with a \`Record<'sm' | 'md' | 'lg', number>\`: sm=24, md=40, lg=64.
        Return \`{ type: 'img', props: { alt: name, width: px, height: px }, children: [] }\`.
      `,
      fn: 'Avatar',
      cases: [
        { args: [{ name: 'Ada' }], expect: { type: 'img', props: { alt: 'Ada', width: 40, height: 40 }, children: [] } },
        { args: [{ name: 'Bo', size: 'lg' }], expect: { type: 'img', props: { alt: 'Bo', width: 64, height: 64 }, children: [] } },
        { args: [{ name: 'Cy', size: 'sm' }], expect: { type: 'img', props: { alt: 'Cy', width: 24, height: 24 }, children: [] } },
      ],
      difficulty: 2,
      starter: code`
        type Size = 'sm' | 'md' | 'lg';

        interface AvatarProps {
          name: string;
          size?: Size;
        }

        const sizePx: Record<Size, number> = { sm: 24, md: 40, lg: 64 };

        export function Avatar({ name, size = 'md' }: AvatarProps) {
          // your code here
        }
      `,
      solution: code`
        type Size = 'sm' | 'md' | 'lg';

        interface AvatarProps {
          name: string;
          size?: Size;
        }

        const sizePx: Record<Size, number> = { sm: 24, md: 40, lg: 64 };

        export function Avatar({ name, size = 'md' }: AvatarProps) {
          const px = sizePx[size];
          return { type: 'img', props: { alt: name, width: px, height: px }, children: [] };
        }
      `,
      hints: ["Default the optional size in the destructuring: { name, size = 'md' }.", 'Look the size up in the Record, use it for both width and height.'],
      explanation:
        '`Record<Size, number>` is exhaustive by construction: add `"xl"` to the Size union and this lookup table refuses to compile until you supply the pixel value. The if/else chain it replaces would just silently fall through.',
    }),
    tsFnEx({
      slug: 'price-tag',
      title: 'Multiple optionals',
      prompt: code`
        Export \`PriceTag(props)\` typed \`interface PriceTagProps { cents: number; currency?: string; strike?: boolean }\`
        with defaults currency='$', strike=false.
        Return \`{ type: 'span', props: { className }, children: [text] }\` where
        text = currency + (cents / 100).toFixed(2), and className is 'price strike' when strike else 'price'.
      `,
      fn: 'PriceTag',
      cases: [
        { args: [{ cents: 1999 }], expect: { type: 'span', props: { className: 'price' }, children: ['$19.99'] } },
        {
          args: [{ cents: 500, currency: '€', strike: true }],
          expect: { type: 'span', props: { className: 'price strike' }, children: ['€5.00'] },
        },
        { args: [{ cents: 0 }], expect: { type: 'span', props: { className: 'price' }, children: ['$0.00'] } },
      ],
      difficulty: 2,
      starter: code`
        interface PriceTagProps {
          cents: number;
          currency?: string;
          strike?: boolean;
        }

        export function PriceTag({ cents, currency = '$', strike = false }: PriceTagProps) {
          // your code here
        }
      `,
      solution: code`
        interface PriceTagProps {
          cents: number;
          currency?: string;
          strike?: boolean;
        }

        export function PriceTag({ cents, currency = '$', strike = false }: PriceTagProps) {
          return {
            type: 'span',
            props: { className: strike ? 'price strike' : 'price' },
            children: [currency + (cents / 100).toFixed(2)],
          };
        }
      `,
      hints: ["Give currency and strike their defaults in the parameter destructuring, then convert cents to dollars once.", 'toFixed(2) formats the dollars; the ternary picks the className.'],
      explanation:
        'Each optional gets its own default at the destructuring site — no `props.currency ? ... : ...` scattered below. Note the money habit carried over from the JS courses: state stores integer cents; only the display layer divides and formats.',
    }),
    tsCodeEx({
      slug: 'required-vs-optional-fix',
      title: 'Fix the props contract',
      prompt: code`
        This \`Stat\` component crashes when \`hint\` is omitted and shows '0' as '—'. Fix BOTH bugs without changing the interface:
        - \`hint\` is optional: when omitted, the hint span's text must be the empty string ''.
        - \`value: number\` must render via \`String(value)\` — including 0 (the current \`value || '—'\` turns 0 into '—').
        Expected tree: \`{ type: 'div', props: {}, children: [ {type:'strong',props:{},children:[String(value)]}, {type:'span',props:{},children:[hint-or-'']} ] }\`.
      `,
      difficulty: 2,
      starter: code`
        interface StatProps {
          value: number;
          hint?: string;
        }

        export function Stat({ value, hint }: StatProps) {
          return {
            type: 'div',
            props: {},
            children: [
              { type: 'strong', props: {}, children: [value || '—'] },
              { type: 'span', props: {}, children: [hint.toUpperCase()] },
            ],
          };
        }
      `,
      solution: code`
        interface StatProps {
          value: number;
          hint?: string;
        }

        export function Stat({ value, hint = '' }: StatProps) {
          return {
            type: 'div',
            props: {},
            children: [
              { type: 'strong', props: {}, children: [String(value)] },
              { type: 'span', props: {}, children: [hint] },
            ],
          };
        }
      `,
      tests: [
        {
          name: 'zero renders as "0", not a dash',
          code: `
            assert.equal(typeof mod.Stat, 'function', 'export Stat');
            const el = mod.Stat({ value: 0, hint: 'today' });
            assert.deepStrictEqual(el.children[0], { type: 'strong', props: {}, children: ['0'] });
          `,
        },
        {
          name: 'omitted hint renders empty string without crashing',
          code: `
            const el = mod.Stat({ value: 42 });
            assert.deepStrictEqual(el.children[1], { type: 'span', props: {}, children: [''] });
            assert.deepStrictEqual(el.children[0].children, ['42']);
          `,
        },
        { name: 'a given hint and a nonzero value are shown as is', code: "const el = mod.Stat({ value: 7, hint: 'per day' }); assert.deepStrictEqual(el.children, [{ type: 'strong', props: {}, children: ['7'] }, { type: 'span', props: {}, children: ['per day'] }]);" },
      ],
      hints: [
        'Give hint a destructuring default of "".',
        'Convert the number explicitly: String(value). The || fallback is the 0-eating bug.',
        'The starter also calls .toUpperCase() on possibly-undefined hint — the crash.',
      ],
      explanation:
        'Two archetypal optional/falsy bugs: calling a method on a possibly-undefined optional (crash), and using `||` on a numeric value (0 eaten). The type `hint?: string` was WARNING about the first one — `hint.toUpperCase()` does not type-check; the runtime crash is what that squiggle was preventing.',
    }),
    quiz({
      slug: 'quiz-interface-vs-inline',
      prompt: 'Why give props a named `interface ButtonProps` instead of typing them inline in the signature?',
      options: [
        'Inline types are not allowed for destructured parameters in a function component',
        'Named types can be exported and reused: the props are the public API',
        'Interfaces run faster than inline types',
        'Inline types cannot have optional fields',
      ],
      answer: 1,
      explanation:
        'Functionally they are the same to the compiler. The named interface earns its keep socially: a wrapper component can accept `ButtonProps & { icon: string }`, tests can import it, and the component’s API is greppable. Inline is fine for tiny private components.',
    }),
    ...variants(
      [
        {
          slug: 'toggle-pill',
          fn: 'TogglePill',
          iface: "interface TogglePillProps { label: string; on: boolean }",
          desc: "returns `{ type: 'button', props: { className: on ? 'pill on' : 'pill', ariaPressed: on }, children: [label] }`.",
          cases: [
            { args: [{ label: 'Wifi', on: true }], expect: { type: 'button', props: { className: 'pill on', ariaPressed: true }, children: ['Wifi'] } },
            { args: [{ label: 'BT', on: false }], expect: { type: 'button', props: { className: 'pill', ariaPressed: false }, children: ['BT'] } },
            { args: [{ label: 'Mute', on: false }], expect: {"type":"button","props":{"className":"pill","ariaPressed":false},"children":["Mute"]}, label: "off state" },
          ],
          sol: code`
            interface TogglePillProps { label: string; on: boolean }

            export function TogglePill({ label, on }: TogglePillProps) {
              return {
                type: 'button',
                props: { className: on ? 'pill on' : 'pill', ariaPressed: on },
                children: [label],
              };
            }
          `,
          hint: 'A ternary for the class; pass the boolean through for ariaPressed.',
          hint2: "className: on ? 'pill on' : 'pill', ariaPressed: on, children: [label].",
          why: 'Booleans flow two ways here: converted to a presentation string (className) and passed raw where the consumer wants the boolean (aria). Keeping the raw value in props preserves information the class string has already flattened.',
        },
        {
          slug: 'progress-clamped',
          fn: 'Progress',
          iface: 'interface ProgressProps { percent: number }',
          desc: "clamps percent into [0, 100] and returns `{ type: 'div', props: { role: 'progressbar', valueNow: clamped }, children: [clamped + '%'] }`.",
          cases: [
            { args: [{ percent: 40 }], expect: { type: 'div', props: { role: 'progressbar', valueNow: 40 }, children: ['40%'] } },
            { args: [{ percent: 140 }], expect: { type: 'div', props: { role: 'progressbar', valueNow: 100 }, children: ['100%'] } },
            { args: [{ percent: -5 }], expect: { type: 'div', props: { role: 'progressbar', valueNow: 0 }, children: ['0%'] } },
          ],
          sol: code`
            interface ProgressProps { percent: number }

            export function Progress({ percent }: ProgressProps) {
              const clamped = Math.min(100, Math.max(0, percent));
              return {
                type: 'div',
                props: { role: 'progressbar', valueNow: clamped },
                children: [clamped + '%'],
              };
            }
          `,
          nudge: "Clamp once into a local const and use that value everywhere the tree needs the percentage.",
          hint: 'Math.min(100, Math.max(0, percent)) before building the tree.',
          why: '`percent: number` cannot promise 0–100 — ranges are beyond the type system — so the component defends at the boundary. Types catch shape errors; runtime clamps catch value errors. You need both.',
        },
        {
          slug: 'link-external',
          fn: 'SmartLink',
          iface: 'interface SmartLinkProps { href: string; text: string }',
          desc: "marks external links: if href starts with 'http', props must include `target: '_blank'` and `rel: 'noopener'`; internal links get neither key... both get `href`. Return `{ type: 'a', props, children: [text] }` where props is `{ href }` for internal and `{ href, target: '_blank', rel: 'noopener' }` for external.",
          cases: [
            { args: [{ href: '/about', text: 'About' }], expect: { type: 'a', props: { href: '/about' }, children: ['About'] } },
            {
              args: [{ href: 'https://x.dev', text: 'Docs' }],
              expect: { type: 'a', props: { href: 'https://x.dev', target: '_blank', rel: 'noopener' }, children: ['Docs'] },
            },
            { args: [{ href: 'http://a.test/b', text: 'A' }], expect: {"type":"a","props":{"href":"http://a.test/b","target":"_blank","rel":"noopener"},"children":["A"]}, label: "plain http is external too" },
          ],
          sol: code`
            interface SmartLinkProps { href: string; text: string }

            export function SmartLink({ href, text }: SmartLinkProps) {
              const external = href.startsWith('http');
              const props = external
                ? { href, target: '_blank', rel: 'noopener' }
                : { href };
              return { type: 'a', props, children: [text] };
            }
          `,
          hint: 'startsWith("http") decides which props object literal to build.',
          hint2: "const props = href.startsWith('http') ? { href, target: '_blank', rel: 'noopener' } : { href };",
          why: 'Conditional PROPS (not just conditional classes): the two branches build structurally different objects, and the absent keys really are absent — matching how React treats undefined-vs-missing attributes differently in edge cases.',
        },
      ],
      (p) =>
        tsFnEx({
          slug: p.slug,
          title: `Typed component: ${p.fn}`,
          prompt: `Export \`${p.fn}(props)\` typed \`${p.iface}\` that ${p.desc}`,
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
          slug: 'chip-count',
          fn: 'Chip',
          iface: 'interface ChipProps { label: string; count?: number }',
          desc: "returns `{ type: 'span', props: { className: 'chip' }, children }` where children is `[label]` when count is omitted, and `[label, ' (' + count + ')']` when provided — INCLUDING count 0.",
          cases: [
            { args: [{ label: 'Inbox' }], expect: { type: 'span', props: { className: 'chip' }, children: ['Inbox'] } },
            { args: [{ label: 'Inbox', count: 3 }], expect: { type: 'span', props: { className: 'chip' }, children: ['Inbox', ' (3)'] } },
            { args: [{ label: 'Spam', count: 0 }], expect: { type: 'span', props: { className: 'chip' }, children: ['Spam', ' (0)'] } },
          ],
          sol: code`
            interface ChipProps { label: string; count?: number }

            export function Chip({ label, count }: ChipProps) {
              const children: string[] = [label];
              if (count !== undefined) children.push(' (' + count + ')');
              return { type: 'span', props: { className: 'chip' }, children };
            }
          `,
          hint: 'Check count !== undefined — NOT truthiness, or 0 disappears.',
          hint2: "children = count === undefined ? [label] : [label, ' (' + count + ')'], so a count of 0 still shows.",
          why: 'The "provided vs truthy" distinction in one drill: `if (count)` hides a real zero, `if (count !== undefined)` renders it. For optional numeric props, undefined is the only correct absence test.',
        },
        {
          slug: 'stock-label',
          fn: 'StockLabel',
          iface: "interface StockLabelProps { status: 'in-stock' | 'low' | 'out' }",
          desc: "maps the status union to display text via a Record — 'in-stock' → 'In stock', 'low' → 'Only a few left', 'out' → 'Sold out' — returning `{ type: 'em', props: { className: 'stock-' + status }, children: [text] }`.",
          cases: [
            { args: [{ status: 'in-stock' }], expect: { type: 'em', props: { className: 'stock-in-stock' }, children: ['In stock'] } },
            { args: [{ status: 'low' }], expect: { type: 'em', props: { className: 'stock-low' }, children: ['Only a few left'] } },
            { args: [{ status: 'out' }], expect: { type: 'em', props: { className: 'stock-out' }, children: ['Sold out'] } },
          ],
          sol: code`
            type Stock = 'in-stock' | 'low' | 'out';

            interface StockLabelProps { status: Stock }

            const text: Record<Stock, string> = {
              'in-stock': 'In stock',
              low: 'Only a few left',
              out: 'Sold out',
            };

            export function StockLabel({ status }: StockLabelProps) {
              return { type: 'em', props: { className: 'stock-' + status }, children: [text[status]] };
            }
          `,
          nudge: "The status is a closed union, so a lookup table typed over that union covers every case at compile time.",
          hint: 'A Record<Stock, string> lookup; quoted keys where the literal has a dash.',
          why: 'Machine values ("in-stock") and human copy ("In stock") should never be the same string — the Record is the translation table, exhaustively checked. Keys with dashes just need quotes.',
        },
        {
          slug: 'rating-stars',
          fn: 'Rating',
          iface: 'interface RatingProps { value: number; max?: number }',
          desc: "(max defaults to 5) clamps value into [0, max] and ROUNDS it, then returns `{ type: 'span', props: { label: rounded + '/' + max }, children: ['*'.repeat(rounded) + '.'.repeat(max - rounded)] }`.",
          cases: [
            { args: [{ value: 3 }], expect: { type: 'span', props: { label: '3/5' }, children: ['***..'] } },
            { args: [{ value: 4.6 }], expect: { type: 'span', props: { label: '5/5' }, children: ['*****'] } },
            { args: [{ value: -2 }], expect: { type: 'span', props: { label: '0/5' }, children: ['.....'] } },
            { args: [{ value: 2, max: 3 }], expect: { type: 'span', props: { label: '2/3' }, children: ['**.'] } },
          ],
          sol: code`
            interface RatingProps { value: number; max?: number }

            export function Rating({ value, max = 5 }: RatingProps) {
              const rounded = Math.min(max, Math.max(0, Math.round(value)));
              return {
                type: 'span',
                props: { label: rounded + '/' + max },
                children: ['*'.repeat(rounded) + '.'.repeat(max - rounded)],
              };
            }
          `,
          nudge: "Default max to 5, then turn value into a whole number of filled stars inside [0, max].",
          hint: 'Round first, then clamp (or clamp the rounded value); repeat builds both halves.',
          why: 'Numbers from ratings APIs are messy (4.6, -2 from bugs); the component normalizes once and derives both the accessible label and the visual from the SAME normalized value, so they can never disagree.',
        },
        {
          slug: 'initials-avatar',
          fn: 'InitialsAvatar',
          iface: 'interface InitialsAvatarProps { name: string }',
          desc: "computes initials: first letter of the first word + first letter of the last word, uppercased (single word → one letter; empty/whitespace name → '?'). Returns `{ type: 'div', props: { className: 'avatar' }, children: [initials] }`.",
          cases: [
            { args: [{ name: 'ada lovelace' }], expect: { type: 'div', props: { className: 'avatar' }, children: ['AL'] } },
            { args: [{ name: 'Plato' }], expect: { type: 'div', props: { className: 'avatar' }, children: ['P'] } },
            { args: [{ name: '  ' }], expect: { type: 'div', props: { className: 'avatar' }, children: ['?'] } },
            { args: [{ name: 'Grace Brewster Hopper' }], expect: { type: 'div', props: { className: 'avatar' }, children: ['GH'] } },
          ],
          sol: code`
            interface InitialsAvatarProps { name: string }

            export function InitialsAvatar({ name }: InitialsAvatarProps) {
              const words = name.trim().split(/\\s+/).filter((w) => w !== '');
              let initials = '?';
              if (words.length === 1) {
                initials = words[0][0].toUpperCase();
              } else if (words.length > 1) {
                initials = (words[0][0] + words[words.length - 1][0]).toUpperCase();
              }
              return { type: 'div', props: { className: 'avatar' }, children: [initials] };
            }
          `,
          nudge: "Split the trimmed name into words with /\\s+/ and filter out empty strings before choosing letters.",
          hint: 'trim, split on whitespace, branch on 0 / 1 / many words. First and LAST word (middle names skipped).',
          why: 'First + LAST word (not first two) is how real avatar initials work — "Grace Brewster Hopper" is GH. The three-way branch over word count is the kind of edge-case enumeration that belongs in a pure function with four tests, not inline JSX.',
        },
      ],
      (p) =>
        tsFnEx({
          slug: p.slug,
          title: `Typed component: ${p.fn}`,
          prompt: `Export \`${p.fn}(props)\` typed \`${p.iface}\` that ${p.desc}`,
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
          slug: 'icon-button-aria',
          fn: 'IconButton',
          iface: 'interface IconButtonProps { icon: string; label: string }',
          desc: "returns `{ type: 'button', props: { ariaLabel: label, className: 'icon-btn' }, children: [icon] }` — the visible child is the icon; the label exists for screen readers.",
          cases: [
            { args: [{ icon: '🗑', label: 'Delete item' }], expect: { type: 'button', props: { ariaLabel: 'Delete item', className: 'icon-btn' }, children: ['🗑'] } },
            { args: [{ icon: '+', label: 'Add row' }], expect: { type: 'button', props: { ariaLabel: 'Add row', className: 'icon-btn' }, children: ['+'] } },
            { args: [{ icon: 'x', label: 'Close dialog' }], expect: {"type":"button","props":{"ariaLabel":"Close dialog","className":"icon-btn"},"children":["x"]}, label: "another icon and label" },
          ],
          sol: code`
            interface IconButtonProps { icon: string; label: string }

            export function IconButton({ icon, label }: IconButtonProps) {
              return { type: 'button', props: { ariaLabel: label, className: 'icon-btn' }, children: [icon] };
            }
          `,
          hint: 'icon goes in children, label goes in ariaLabel.',
          hint2: "return { type: 'button', props: { ariaLabel: label, className: 'icon-btn' }, children: [icon] };",
          why: 'Making `label` REQUIRED in the props type is accessibility enforced by the compiler: nobody can ship an unnamed icon button, because the component will not type-check without the screen-reader text.',
        },
        {
          slug: 'truncated-text',
          fn: 'TruncatedText',
          iface: 'interface TruncatedTextProps { text: string; max?: number }',
          desc: "(max defaults to 20) returns `{ type: 'span', props: { title: text }, children: [display] }` where display is the text unchanged when within max, else the first `max - 1` characters plus '…' (so the display never exceeds max characters).",
          cases: [
            { args: [{ text: 'short' }], expect: { type: 'span', props: { title: 'short' }, children: ['short'] } },
            { args: [{ text: 'exactly-ten', max: 11 }], expect: { type: 'span', props: { title: 'exactly-ten' }, children: ['exactly-ten'] } },
            { args: [{ text: 'hello world', max: 8 }], expect: { type: 'span', props: { title: 'hello world' }, children: ['hello w…'] } },
          ],
          sol: code`
            interface TruncatedTextProps { text: string; max?: number }

            export function TruncatedText({ text, max = 20 }: TruncatedTextProps) {
              const display = text.length <= max ? text : text.slice(0, max - 1) + '…';
              return { type: 'span', props: { title: text }, children: [display] };
            }
          `,
          nudge: "Text that already fits is returned whole; only longer text is cut and gets the ellipsis.",
          hint: 'slice(0, max - 1) + the ellipsis — the ellipsis itself occupies one of the max characters.',
          why: 'The full text survives in `title` (hover reveals it) while the child is bounded — truncation without information loss. The max-1 arithmetic is the detail: naive `slice(0, max) + "…"` produces max+1 characters.',
        },
        {
          slug: 'duration-label',
          fn: 'DurationLabel',
          iface: 'interface DurationLabelProps { seconds: number }',
          desc: "formats whole seconds as 'm:ss' — `{ type: 'time', props: {}, children: [formatted] }`. 65 → '1:05', 9 → '0:09', 600 → '10:00'.",
          cases: [
            { args: [{ seconds: 65 }], expect: { type: 'time', props: {}, children: ['1:05'] } },
            { args: [{ seconds: 9 }], expect: { type: 'time', props: {}, children: ['0:09'] } },
            { args: [{ seconds: 600 }], expect: { type: 'time', props: {}, children: ['10:00'] } },
            { args: [{ seconds: 0 }], expect: { type: 'time', props: {}, children: ['0:00'] } },
          ],
          sol: code`
            interface DurationLabelProps { seconds: number }

            export function DurationLabel({ seconds }: DurationLabelProps) {
              const m = Math.floor(seconds / 60);
              const s = seconds % 60;
              return { type: 'time', props: {}, children: [m + ':' + String(s).padStart(2, '0')] };
            }
          `,
          hint: 'floor-divide for minutes, % for seconds, padStart(2, "0") for the seconds.',
          hint2: "const m = Math.floor(seconds / 60); const s = String(seconds % 60).padStart(2, '0'); label = m + ':' + s.",
          why: "padStart is the difference between '1:5' and '1:05' — the zero-padding every timer UI needs. Formatting lives in the component (a derivation), while state keeps raw seconds for arithmetic.",
        },
        {
          slug: 'money-union',
          fn: 'Money',
          iface: "interface MoneyProps { cents: number; currency: 'usd' | 'eur' | 'gbp' }",
          desc: "maps the currency union to its symbol ($, €, £) via a Record and returns `{ type: 'data', props: { currency }, children: [symbol + (cents / 100).toFixed(2)] }`.",
          cases: [
            { args: [{ cents: 1999, currency: 'usd' }], expect: { type: 'data', props: { currency: 'usd' }, children: ['$19.99'] } },
            { args: [{ cents: 50, currency: 'eur' }], expect: { type: 'data', props: { currency: 'eur' }, children: ['€0.50'] } },
            { args: [{ cents: 100000, currency: 'gbp' }], expect: { type: 'data', props: { currency: 'gbp' }, children: ['£1000.00'] } },
          ],
          sol: code`
            type Currency = 'usd' | 'eur' | 'gbp';

            interface MoneyProps { cents: number; currency: Currency }

            const symbols: Record<Currency, string> = { usd: '$', eur: '€', gbp: '£' };

            export function Money({ cents, currency }: MoneyProps) {
              return {
                type: 'data',
                props: { currency },
                children: [symbols[currency] + (cents / 100).toFixed(2)],
              };
            }
          `,
          nudge: "Two steps: pick the symbol for the currency, then format cents / 100 with two decimals.",
          hint: 'Record<Currency, string> for the symbols; integer cents to display dollars at the edge.',
          why: 'The currency union + Record pair means an unsupported currency cannot reach the formatter, and adding one is a two-line change the compiler walks you through (union member + symbol entry).',
        },
      ],
      (p) =>
        tsFnEx({
          slug: p.slug,
          title: `Typed component: ${p.fn}`,
          prompt: `Export \`${p.fn}(props)\` typed \`${p.iface}\` that ${p.desc}`,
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
      slug: 'quiz-boolean-props',
      prompt: 'A component takes `compact?: boolean`. A teammate proposes `mode?: "compact" | "comfortable" | "spacious"` instead. When is the union the better call?',
      options: [
        'Never — booleans are simpler',
        'When a third variant is likely; two booleans allow impossible combinations',
        'Unions render faster',
        'When the component has children, since booleans cannot be passed alongside them',
      ],
      answer: 1,
      explanation:
        'Boolean props accrete: `compact`, then `dense`, then `tiny` — and suddenly `compact && spacious` is representable nonsense. A single union scales to n variants with exactly n states. Rule of thumb: booleans for true on/off switches, unions for anything that is secretly a mode.',
    }),
    quiz({
      slug: 'quiz-props-readonly-ts',
      prompt: 'Why do teams type props as `Readonly<Props>` (or rely on React’s convention that props are immutable)?',
      options: [
        'It makes rendering faster',
        'Mutating props corrupts the owner\'s data; `readonly` makes it a compile error',
        'Readonly props use less memory, because React can share them between renders safely',
        'It is required for JSX',
      ],
      answer: 1,
      explanation:
        'Props are references into the parent’s state — writing to them edits someone else’s data behind React’s back (the lesson course 13 taught at runtime). `Readonly<T>` makes the compiler enforce the convention: `props.items.push(...)` still needs `ReadonlyArray`, but direct field assignment dies at compile time.',
    }),
    tsCodeEx({
      slug: 'alert-challenge',
      title: 'Challenge: Alert with variants and optional dismiss',
      prompt: code`
        Export \`Alert(props)\` typed:
        \`\`\`ts
        type Severity = 'info' | 'warning' | 'error';
        interface AlertProps {
          severity: Severity;
          message: string;
          onDismiss?: () => void;   // when provided, render a close button
        }
        \`\`\`
        Rules:
        - icon per severity via a Record: info 'i', warning '!', error 'x'.
        - Return \`{ type: 'div', props: { className: 'alert alert-' + severity, role }, children }\` where role is \`'alert'\` for error and \`'status'\` otherwise.
        - children: \`[iconEl, msgEl]\` — plus \`closeBtn\` LAST only when \`onDismiss\` is provided.
          iconEl = \`{ type: 'span', props: { className: 'icon' }, children: [icon] }\`
          msgEl = \`{ type: 'p', props: {}, children: [message] }\`
          closeBtn = \`{ type: 'button', props: { onClick: onDismiss }, children: ['×'] }\` (the SAME function reference).
      `,
      difficulty: 3,
      starter: code`
        type Severity = 'info' | 'warning' | 'error';

        interface AlertProps {
          severity: Severity;
          message: string;
          onDismiss?: () => void;
        }

        const icons: Record<Severity, string> = { info: 'i', warning: '!', error: 'x' };

        export function Alert({ severity, message, onDismiss }: AlertProps) {
          // your code here
        }
      `,
      solution: code`
        type Severity = 'info' | 'warning' | 'error';

        interface AlertProps {
          severity: Severity;
          message: string;
          onDismiss?: () => void;
        }

        const icons: Record<Severity, string> = { info: 'i', warning: '!', error: 'x' };

        export function Alert({ severity, message, onDismiss }: AlertProps) {
          const children: object[] = [
            { type: 'span', props: { className: 'icon' }, children: [icons[severity]] },
            { type: 'p', props: {}, children: [message] },
          ];
          if (onDismiss) {
            children.push({ type: 'button', props: { onClick: onDismiss }, children: ['×'] });
          }
          return {
            type: 'div',
            props: {
              className: 'alert alert-' + severity,
              role: severity === 'error' ? 'alert' : 'status',
            },
            children,
          };
        }
      `,
      tests: [
        {
          name: 'error alert: icon, role, class',
          code: `
            assert.equal(typeof mod.Alert, 'function', 'export Alert');
            const el = mod.Alert({ severity: 'error', message: 'Failed' });
            assert.equal(el.props.className, 'alert alert-error');
            assert.equal(el.props.role, 'alert');
            assert.deepStrictEqual(el.children[0].children, ['x']);
            assert.deepStrictEqual(el.children[1], { type: 'p', props: {}, children: ['Failed'] });
            assert.equal(el.children.length, 2, 'no close button without onDismiss');
          `,
        },
        {
          name: 'info alert uses status role and i icon',
          code: `
            const el = mod.Alert({ severity: 'info', message: 'Saved' });
            assert.equal(el.props.role, 'status');
            assert.deepStrictEqual(el.children[0].children, ['i']);
          `,
        },
        {
          name: 'onDismiss adds the close button with the same function reference',
          code: `
            let called = 0;
            const fn = () => { called++; };
            const el = mod.Alert({ severity: 'warning', message: 'Hm', onDismiss: fn });
            assert.equal(el.children.length, 3);
            const btn = el.children[2];
            assert.equal(btn.type, 'button');
            assert.strictEqual(btn.props.onClick, fn, 'pass the callback through, do not wrap it');
            btn.props.onClick();
            assert.equal(called, 1);
          `,
        },
      ],
      hints: [
        'Build the two fixed children, push the button conditionally.',
        'role: severity === "error" ? "alert" : "status".',
        'Pass onDismiss through untouched — the test checks reference identity.',
      ],
      explanation:
        'Everything from the lesson composes: a severity union driving a Record icon map and a role rule, an optional CALLBACK prop controlling structure (button present or absent), and pass-through of the function reference so memoized children and identity checks keep working. The optional-callback-controls-rendering pattern is everywhere: onClose on modals, onRetry on error panes, onClear on inputs.',
    }),
  ]
);
