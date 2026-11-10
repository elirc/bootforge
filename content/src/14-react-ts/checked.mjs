// Compiler-graded exercises for react-ts: type-level drills (typeEx, graded by `tsc --strict` through
// typeTests) and real React components in TSX (componentEx, graded in jsdom with Testing Library).
// They are appended to the end of each lesson by `withChecked` in the course file, so no existing
// exercise moves.
import { typeEx, componentEx, code } from '../_lib.mjs';

const NO_ANY = 'Do not use `any` or `as`.';

// ---------------------------------------------------------------- typing-props

const typingProps = [
  typeEx({
    slug: 'button-or-link-props',
    title: 'Props that forbid href and onClick together',
    language: 'tsx',
    tier: 'core',
    skills: ['discriminated-unions', 'react-rendering'],
    prompt: code`
      A design-system \`Button\` renders either a link or a real button. Today its props are one loose
      object, so \`{ label: 'Save' }\` (does nothing) and \`{ label: 'Save', href: '/x', onClick: save }\`
      (which one wins?) both compile.

      Replace \`ButtonProps\` with a union of two shapes so that only valid combinations compile:

      - a link: \`label: string\`, \`href: string\`, and \`onClick?: never\`
      - a button: \`label: string\`, \`onClick: () => void\`, and \`href?: never\`

      Keep \`elementFor(props)\` returning \`'a'\` for links and \`'button'\` otherwise, with the return type
      \`'a' | 'button'\`. ${NO_ANY} This exercise is graded by the TypeScript compiler.
    `,
    starter: code`
      export type ButtonProps = {
        label: string;
        href?: string;
        onClick?: () => void;
      };

      export function elementFor(props: ButtonProps): 'a' | 'button' {
        return props.href !== undefined ? 'a' : 'button';
      }
    `,
    solution: code`
      type LinkProps = { label: string; href: string; onClick?: never };
      type ActionProps = { label: string; onClick: () => void; href?: never };

      export type ButtonProps = LinkProps | ActionProps;

      export function elementFor(props: ButtonProps): 'a' | 'button' {
        return props.href !== undefined ? 'a' : 'button';
      }
    `,
    typeTests: code`
      // test: a link with href compiles
      mod.elementFor({ label: 'Docs', href: '/docs' });

      // test: a button with onClick compiles
      mod.elementFor({ label: 'Save', onClick: () => {} });

      // test: href and onClick together do not compile
      // @ts-expect-error
      mod.elementFor({ label: 'Both', href: '/x', onClick: () => {} });

      // test: neither href nor onClick does not compile
      // @ts-expect-error
      mod.elementFor({ label: 'Nothing' });

      // test: elementFor returns 'a' | 'button', not any
      const tag: Expect<Equal<ReturnType<typeof mod.elementFor>, 'a' | 'button'>> = true;
      const notAny: Expect<Equal<IsAny<mod.ButtonProps>, false>> = true;
    `,
    hints: [
      'Write the two valid shapes as separate object types and join them with `|`.',
      'An optional property of type `never` can only be left out, which is how a union member says "this key must not be here".',
      '`{ label: string; href: string; onClick?: never } | { label: string; onClick: () => void; href?: never }`.',
    ],
    explanation:
      'A union of object types accepts a value that matches at least one member. `onClick?: never` on the link shape means the key can only be absent, so an object carrying both keys matches neither member and fails to compile. An object with neither key fails too, because each member requires its own key. The runtime check in `elementFor` stays the same: types describe which calls are legal, they do not change what the function does.',
  }),
  typeEx({
    slug: 'badge-tone-record',
    title: 'A tone union with a complete class map',
    language: 'ts',
    skills: ['react-rendering'],
    prompt: code`
      A \`Badge\` takes a \`tone\`. The starter types it as \`string\` and the class map as
      \`Record<string, string>\`, so \`badgeClass('sucess')\` compiles and returns \`'badge undefined'\`.

      1. Export \`type Tone = 'neutral' | 'success' | 'warning' | 'danger'\` (add \`'danger'\`, which the design
         team asked for; its class is \`'badge-red'\`).
      2. Type \`toneClass\` as \`Record<Tone, string>\` so a missing tone is a compile error.
      3. Type \`badgeClass(tone)\` so it only accepts a \`Tone\` and returns \`string\`.

      ${NO_ANY} Graded by the compiler.
    `,
    starter: code`
      export const toneClass: Record<string, string> = {
        neutral: 'badge-grey',
        success: 'badge-green',
        warning: 'badge-amber',
      };

      export function badgeClass(tone: string) {
        return 'badge ' + toneClass[tone];
      }
    `,
    solution: code`
      export type Tone = 'neutral' | 'success' | 'warning' | 'danger';

      export const toneClass: Record<Tone, string> = {
        neutral: 'badge-grey',
        success: 'badge-green',
        warning: 'badge-amber',
        danger: 'badge-red',
      };

      export function badgeClass(tone: Tone): string {
        return 'badge ' + toneClass[tone];
      }
    `,
    typeTests: code`
      // test: Tone is exactly the four tones
      const tones: Expect<Equal<mod.Tone, 'neutral' | 'success' | 'warning' | 'danger'>> = true;

      // test: toneClass has one entry per tone
      const keys: Expect<Equal<keyof typeof mod.toneClass, mod.Tone>> = true;

      // test: badgeClass accepts a Tone and returns a string
      const param: Expect<Equal<Parameters<typeof mod.badgeClass>, [tone: mod.Tone]>> = true;
      const result: Expect<Equal<ReturnType<typeof mod.badgeClass>, string>> = true;

      // test: a misspelled tone does not compile
      // @ts-expect-error
      mod.badgeClass('sucess');
    `,
    hints: [
      'Start with the union type; everything else refers to it.',
      '`Record<Tone, string>` requires a key for every member of `Tone`, so the map must gain a `danger` entry.',
    ],
    explanation:
      '`Record<Tone, string>` is an object type with exactly the keys of the union, all required. When the union grows, every map typed this way stops compiling until it gets the new entry, which is the check you want when a design system adds a variant. Typing the parameter as `Tone` moves the typo from a runtime `undefined` class to a compile error at the call site.',
  }),
  componentEx({
    slug: 'button-component',
    title: 'Real React: a Button that is a link or a button',
    language: 'tsx',
    tier: 'core',
    difficulty: 2,
    skills: ['discriminated-unions', 'react-rendering'],
    prompt: code`
      Write a real React component \`Button\` (exported) whose props are a union:

      - link: \`{ label: string; href: string; onClick?: never; tone?: 'primary' | 'danger' }\` renders
        \`<a href={href} className=...>{label}</a>\`
      - action: \`{ label: string; onClick: () => void; href?: never; tone?: 'primary' | 'danger' }\` renders
        \`<button type="button" onClick={onClick} className=...>{label}</button>\`

      The class name is \`'btn btn-' + tone\`, with \`tone\` defaulting to \`'primary'\`. Export the props type as
      \`ButtonProps\`. The tests render your component in a DOM and query it by role and name; the type
      tests check that a link with an \`onClick\` does not compile.
    `,
    starter: code`
      export type ButtonProps = {
        label: string;
        href?: string;
        onClick?: () => void;
        tone?: 'primary' | 'danger';
      };

      export function Button(props: ButtonProps) {
        // your code here
        return null;
      }
    `,
    solution: code`
      type Tone = 'primary' | 'danger';
      type LinkProps = { label: string; href: string; onClick?: never; tone?: Tone };
      type ActionProps = { label: string; onClick: () => void; href?: never; tone?: Tone };
      export type ButtonProps = LinkProps | ActionProps;

      export function Button(props: ButtonProps) {
        const className = 'btn btn-' + (props.tone ?? 'primary');
        if (props.href !== undefined) {
          return <a href={props.href} className={className}>{props.label}</a>;
        }
        return <button type="button" className={className} onClick={props.onClick}>{props.label}</button>;
      }
    `,
    previewEntry: "<div><mod.Button label=\"Docs\" href=\"#docs\" /> <mod.Button label=\"Delete\" tone=\"danger\" onClick={() => alert('deleted')} /></div>",
    tests: [
      {
        name: 'a link renders an anchor with its href',
        code: `
          assert.equal(typeof mod.Button, 'function', 'export a component named Button');
          rtl.render(React.createElement(mod.Button, { label: 'Docs', href: '/docs' }));
          const link = rtl.screen.getByRole('link', { name: 'Docs' });
          assert.equal(link.getAttribute('href'), '/docs');
          assert.equal(link.className, 'btn btn-primary');
          assert.equal(rtl.screen.queryByRole('button'), null, 'a link must not also render a button');
        `,
      },
      {
        name: 'an action renders a button that calls onClick',
        code: `
          let clicks = 0;
          rtl.render(React.createElement(mod.Button, { label: 'Save', onClick: () => { clicks++; } }));
          const button = rtl.screen.getByRole('button', { name: 'Save' });
          assert.equal(button.getAttribute('type'), 'button');
          rtl.fireEvent.click(button);
          assert.equal(clicks, 1);
        `,
      },
      {
        name: 'tone sets the class name',
        code: `
          rtl.render(React.createElement(mod.Button, { label: 'Delete', tone: 'danger', onClick: () => {} }));
          assert.equal(rtl.screen.getByRole('button', { name: 'Delete' }).className, 'btn btn-danger');
        `,
      },
    ],
    typeTests: code`
      // test: valid links and buttons compile
      const a = <mod.Button label="Docs" href="/docs" />;
      const b = <mod.Button label="Save" onClick={() => {}} tone="danger" />;

      // test: a link with an onClick does not compile
      // @ts-expect-error
      const c = <mod.Button label="Both" href="/x" onClick={() => {}} />;

      // test: an unknown tone does not compile
      // @ts-expect-error
      const d = <mod.Button label="Odd" href="/x" tone="green" />;
    `,
    hints: [
      'Check `props.href !== undefined` first; inside that branch TypeScript knows you have the link shape.',
      'Compute the class name once: `\'btn btn-\' + (props.tone ?? \'primary\')`.',
    ],
    explanation:
      'The union does two jobs. At compile time it rejects a link that also has a click handler, the call-site mistake that produces a link which navigates and saves at once. At run time the same `href !== undefined` check that narrows the type picks the element. Rendering a real `<a>` for navigation and a real `<button type="button">` for actions gives each the right role, so assistive technology and the tests can find them by role and name.',
  }),
];

// ---------------------------------------------------------------- children-and-composition

const childrenComposition = [
  typeEx({
    slug: 'typed-children-props',
    title: 'Type children and a render-prop child',
    language: 'tsx',
    skills: ['react-rendering', 'generics'],
    prompt: code`
      Two components ship with loose props. Type them so the compiler enforces how they are used:

      - \`Card\`: \`title: string\` and **required** \`children: ReactNode\` (a card without content is a bug).
      - \`Toggle\`: \`initial?: boolean\` and \`children\` that is a **function** receiving
        \`ToggleState = { on: boolean; toggle: () => void }\` and returning \`ReactNode\`.

      Export \`CardProps\`, \`ToggleState\` and \`ToggleProps\`. Import the React types with
      \`import type { ReactNode } from 'react'\`. ${NO_ANY} Graded by the compiler.
    `,
    starter: code`
      import { useState } from 'react';

      export type CardProps = { title: string; children?: unknown };
      export type ToggleState = { on: boolean; toggle: () => void };
      export type ToggleProps = { initial?: boolean; children?: unknown };

      export function Card({ title, children }: CardProps) {
        return <section><h2>{title}</h2>{children}</section>;
      }

      export function Toggle({ initial = false, children }: ToggleProps) {
        const [on, setOn] = useState(initial);
        return <>{children({ on, toggle: () => setOn((v) => !v) })}</>;
      }
    `,
    solution: code`
      import { useState } from 'react';
      import type { ReactNode } from 'react';

      export type CardProps = { title: string; children: ReactNode };
      export type ToggleState = { on: boolean; toggle: () => void };
      export type ToggleProps = { initial?: boolean; children: (state: ToggleState) => ReactNode };

      export function Card({ title, children }: CardProps) {
        return <section><h2>{title}</h2>{children}</section>;
      }

      export function Toggle({ initial = false, children }: ToggleProps) {
        const [on, setOn] = useState(initial);
        return <>{children({ on, toggle: () => setOn((v) => !v) })}</>;
      }
    `,
    typeTests: code`
      import type { ReactNode } from 'react';

      // test: a card with text or elements compiles
      const a = <mod.Card title="Plan">Two steps</mod.Card>;
      const b = <mod.Card title="Plan"><p>One</p><p>Two</p></mod.Card>;

      // test: a card without children does not compile
      // @ts-expect-error
      const c = <mod.Card title="Empty" />;

      // test: the render prop receives ToggleState
      const d = <mod.Toggle>{(s) => { const ok: Expect<Equal<typeof s, mod.ToggleState>> = true; return s.on ? 'On' : 'Off'; }}</mod.Toggle>;
      const fn: Expect<Equal<mod.ToggleProps['children'], (state: mod.ToggleState) => ReactNode>> = true;

      // test: plain text is not a valid Toggle child
      // @ts-expect-error
      const e = <mod.Toggle>Not a function</mod.Toggle>;
    `,
    hints: [
      '`ReactNode` covers strings, numbers, elements, arrays of them, `null` and `undefined`.',
      'A render prop is an ordinary function type: `children: (state: ToggleState) => ReactNode`.',
    ],
    explanation:
      'JSX passes whatever sits between the tags as the `children` prop, so its type decides what may go there. `ReactNode` accepts anything React can render; making it required turns an empty card into a compile error. For `Toggle`, a function type means the child must be a function, and its parameter gets `ToggleState` from context, so `s.on` autocompletes and `s.of` fails. With `unknown`, the starter could not even call `children(...)`, which is the compiler telling you the contract was missing.',
  }),
];

// ---------------------------------------------------------------- events-and-handlers

const eventsHandlers = [
  typeEx({
    slug: 'typed-change-handlers',
    title: 'Typed DOM event handlers',
    language: 'tsx',
    tier: 'core',
    skills: ['higher-order-functions', 'dom-events'],
    prompt: code`
      These adapters turn React DOM events into plain values for the parent (the "unwrap at the leaf"
      pattern from the lesson), but under \`strict\` the untyped parameters do not compile.

      Type them with React's event types:

      - \`valueHandler(set: (value: string) => void)\` returns a handler for \`ChangeEvent<HTMLInputElement>\`
        that calls \`set(e.target.value)\`.
      - \`checkedHandler(set: (checked: boolean) => void)\` returns a handler for
        \`ChangeEvent<HTMLInputElement>\` that calls \`set(e.target.checked)\`.
      - \`onEnter(run: (value: string) => void)\` returns a handler for \`KeyboardEvent<HTMLInputElement>\` that
        calls \`run(e.currentTarget.value)\` only when \`e.key === 'Enter'\`.

      Import the types with \`import type { ChangeEvent, KeyboardEvent } from 'react'\`. ${NO_ANY} The compiler
      checks the types; run-time tests check the behaviour.
    `,
    starter: code`
      export function valueHandler(set) {
        return (e) => set(e.target.value);
      }

      export function checkedHandler(set) {
        return (e) => set(e.target.checked);
      }

      export function onEnter(run) {
        return (e) => {
          if (e.key === 'Enter') run(e.currentTarget.value);
        };
      }
    `,
    solution: code`
      import type { ChangeEvent, KeyboardEvent } from 'react';

      export function valueHandler(set: (value: string) => void) {
        return (e: ChangeEvent<HTMLInputElement>) => set(e.target.value);
      }

      export function checkedHandler(set: (checked: boolean) => void) {
        return (e: ChangeEvent<HTMLInputElement>) => set(e.target.checked);
      }

      export function onEnter(run: (value: string) => void) {
        return (e: KeyboardEvent<HTMLInputElement>) => {
          if (e.key === 'Enter') run(e.currentTarget.value);
        };
      }
    `,
    typeTests: code`
      import type { ChangeEvent, KeyboardEvent } from 'react';

      // test: valueHandler takes a ChangeEvent on an input and reports a string
      const p1: Expect<Equal<Parameters<ReturnType<typeof mod.valueHandler>>[0], ChangeEvent<HTMLInputElement>>> = true;
      const i1 = <input onChange={mod.valueHandler((v) => { const s: Expect<Equal<typeof v, string>> = true; })} />;

      // test: checkedHandler reports a boolean
      const i2 = <input type="checkbox" onChange={mod.checkedHandler((c) => { const b: Expect<Equal<typeof c, boolean>> = true; })} />;

      // test: onEnter handles keyboard events
      const p3: Expect<Equal<Parameters<ReturnType<typeof mod.onEnter>>[0], KeyboardEvent<HTMLInputElement>>> = true;
      const i3 = <input onKeyDown={mod.onEnter(() => {})} />;

      // test: a setter for numbers is rejected
      // @ts-expect-error
      mod.valueHandler((n: number) => {});
    `,
    tests: [
      {
        name: 'valueHandler passes the text through',
        code: `
          assert.equal(typeof mod.valueHandler, 'function', 'export valueHandler');
          let got = null;
          mod.valueHandler((v) => { got = v; })({ target: { value: 'milk' } });
          assert.equal(got, 'milk');
        `,
      },
      {
        name: 'checkedHandler passes checked through',
        code: `
          let got = null;
          mod.checkedHandler((c) => { got = c; })({ target: { checked: true } });
          assert.equal(got, true);
        `,
      },
      {
        name: 'onEnter fires only for Enter',
        code: `
          const seen = [];
          const h = mod.onEnter((v) => seen.push(v));
          h({ key: 'a', currentTarget: { value: 'x' } });
          h({ key: 'Enter', currentTarget: { value: 'eggs' } });
          assert.deepStrictEqual(seen, ['eggs']);
        `,
      },
    ],
    hints: [
      'Each starter error is TS7006 ("Parameter implicitly has an \'any\' type"): every parameter needs a type.',
      'The returned arrow needs `(e: ChangeEvent<HTMLInputElement>)` or `(e: KeyboardEvent<HTMLInputElement>)`; the outer parameter is a callback type.',
    ],
    explanation:
      'React wraps DOM events in its own event types, generic over the element: `ChangeEvent<HTMLInputElement>` gives `e.target.value: string` and `e.target.checked: boolean`. Typing the returned arrow lets the adapter drop straight into `onChange` or `onKeyDown`, and typing the callback parameter means the parent\'s setter is checked too: a `(n: number) => void` setter is rejected because the adapter will hand it a string. `currentTarget` is the element the handler is attached to, typed from the generic; `target` on a keyboard event is only an `EventTarget`.',
  }),
  componentEx({
    slug: 'tag-input-component',
    title: 'Real React: a tag input with typed keyboard events',
    language: 'tsx',
    tier: 'core',
    difficulty: 2,
    skills: ['dom-events', 'react-rendering'],
    prompt: code`
      Write \`TagInput({ tags, onAdd, onRemove }: TagInputProps)\` as a real React component. Export the type
      \`TagInputProps = { tags: string[]; onAdd: (tag: string) => void; onRemove: (tag: string) => void }\`.

      - A text input labelled **Add tag** (use \`<label>Add tag <input ... /></label>\` or \`aria-label\`).
        The component keeps the draft text in its own state.
      - Pressing **Enter** in the input calls \`onAdd(draft.trim())\` and clears the draft, but only when the
        trimmed draft is not empty and not already in \`tags\`.
      - Each tag renders as a list item with its text and a button named **Remove &lt;tag&gt;** (for example
        "Remove milk") that calls \`onRemove(tag)\`.

      Type the key handler as \`KeyboardEvent<HTMLInputElement>\` and the change handler as
      \`ChangeEvent<HTMLInputElement>\` (import both as types from \`react\`).
    `,
    starter: code`
      import { useState } from 'react';

      export type TagInputProps = { tags: string[]; onAdd: (tag: string) => void; onRemove: (tag: string) => void };

      export function TagInput({ tags, onAdd, onRemove }: TagInputProps) {
        const [draft, setDraft] = useState('');
        // your code here
        return <input aria-label="Add tag" value={draft} readOnly />;
      }
    `,
    solution: code`
      import { useState } from 'react';
      import type { ChangeEvent, KeyboardEvent } from 'react';

      export type TagInputProps = { tags: string[]; onAdd: (tag: string) => void; onRemove: (tag: string) => void };

      export function TagInput({ tags, onAdd, onRemove }: TagInputProps) {
        const [draft, setDraft] = useState('');

        function handleChange(e: ChangeEvent<HTMLInputElement>) {
          setDraft(e.target.value);
        }

        function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          const tag = draft.trim();
          if (tag === '' || tags.includes(tag)) return;
          onAdd(tag);
          setDraft('');
        }

        return (
          <div>
            <label>
              Add tag <input value={draft} onChange={handleChange} onKeyDown={handleKeyDown} />
            </label>
            <ul>
              {tags.map((tag) => (
                <li key={tag}>
                  {tag} <button type="button" onClick={() => onRemove(tag)}>Remove {tag}</button>
                </li>
              ))}
            </ul>
          </div>
        );
      }
    `,
    previewEntry: code`
      function Host() {
        const [tags, setTags] = React.useState(['milk']);
        return <mod.TagInput tags={tags} onAdd={(t) => setTags([...tags, t])} onRemove={(t) => setTags(tags.filter((x) => x !== t))} />;
      }
      root.render(<Host />);
    `,
    tests: [
      {
        name: 'Enter adds the trimmed tag and clears the input',
        code: `
          assert.equal(typeof mod.TagInput, 'function', 'export a component named TagInput');
          const added = [];
          rtl.render(React.createElement(mod.TagInput, { tags: [], onAdd: (t) => added.push(t), onRemove: () => {} }));
          const input = rtl.screen.getByRole('textbox', { name: 'Add tag' });
          rtl.fireEvent.change(input, { target: { value: '  eggs ' } });
          assert.equal(input.value, '  eggs ', 'the input shows the draft');
          rtl.fireEvent.keyDown(input, { key: 'Enter' });
          assert.deepStrictEqual(added, ['eggs']);
          assert.equal(input.value, '');
        `,
      },
      {
        name: 'blank tags, duplicates and other keys add nothing',
        code: `
          const added = [];
          rtl.render(React.createElement(mod.TagInput, { tags: ['milk'], onAdd: (t) => added.push(t), onRemove: () => {} }));
          const input = rtl.screen.getByRole('textbox', { name: 'Add tag' });
          rtl.fireEvent.change(input, { target: { value: '   ' } });
          rtl.fireEvent.keyDown(input, { key: 'Enter' });
          rtl.fireEvent.change(input, { target: { value: 'milk' } });
          rtl.fireEvent.keyDown(input, { key: 'Enter' });
          rtl.fireEvent.change(input, { target: { value: 'bread' } });
          rtl.fireEvent.keyDown(input, { key: 'a' });
          rtl.fireEvent.keyDown(input, { key: 'Tab' });
          assert.deepStrictEqual(added, []);
          assert.equal(input.value, 'bread', 'the input keeps the draft');
        `,
      },
      {
        name: 'each tag has a Remove button',
        code: `
          const removed = [];
          rtl.render(React.createElement(mod.TagInput, { tags: ['milk', 'eggs'], onAdd: () => {}, onRemove: (t) => removed.push(t) }));
          assert.equal(rtl.screen.getAllByRole('listitem').length, 2);
          rtl.fireEvent.click(rtl.screen.getByRole('button', { name: 'Remove eggs' }));
          assert.deepStrictEqual(removed, ['eggs']);
        `,
      },
    ],
    hints: [
      'Keep `draft` in `useState`; the input is controlled: `value={draft}` plus an `onChange` that sets it.',
      'In the `onKeyDown` handler, return early unless `e.key === \'Enter\'`, then check the trimmed draft against `tags`.',
    ],
    explanation:
      'The draft is local state because only this component cares about half-typed text; the list of tags belongs to the parent, so the component reports `onAdd(tag)` with a plain string instead of the event. Typing the handlers with `ChangeEvent<HTMLInputElement>` and `KeyboardEvent<HTMLInputElement>` gives `e.target.value` and `e.key` their real types. Labelling the input and naming each button "Remove <tag>" is what lets a user of a screen reader, and the tests, find the right control.',
  }),
];

// ---------------------------------------------------------------- generic-components

const genericComponents = [
  typeEx({
    slug: 'generic-list-props',
    title: 'A generic List<T> with a typed renderItem',
    language: 'tsx',
    tier: 'core',
    skills: ['generics', 'react-rendering'],
    prompt: code`
      The starter's \`List\` takes \`items: any[]\`, so \`renderItem={(u) => u.emial}\` compiles and renders
      nothing. Make it generic:

      \`\`\`ts
      export type ListProps<T> = {
        items: readonly T[];
        getKey: (item: T) => string | number;
        renderItem: (item: T, index: number) => ReactNode;
        empty?: ReactNode;
      };
      export function List<T>(props: ListProps<T>) { ... }
      \`\`\`

      Keep the rendering as it is. ${NO_ANY} Graded by the compiler: the tests check that \`T\` is inferred from
      \`items\` at the call site and that a wrong property in \`renderItem\` is an error.
    `,
    starter: code`
      import type { ReactNode } from 'react';

      export type ListProps = {
        items: any[];
        getKey: (item: any) => string | number;
        renderItem: (item: any, index: number) => ReactNode;
        empty?: ReactNode;
      };

      export function List({ items, getKey, renderItem, empty = null }: ListProps) {
        if (items.length === 0) return <>{empty}</>;
        return <ul>{items.map((item, i) => <li key={getKey(item)}>{renderItem(item, i)}</li>)}</ul>;
      }
    `,
    solution: code`
      import type { ReactNode } from 'react';

      export type ListProps<T> = {
        items: readonly T[];
        getKey: (item: T) => string | number;
        renderItem: (item: T, index: number) => ReactNode;
        empty?: ReactNode;
      };

      export function List<T>({ items, getKey, renderItem, empty = null }: ListProps<T>) {
        if (items.length === 0) return <>{empty}</>;
        return <ul>{items.map((item, i) => <li key={getKey(item)}>{renderItem(item, i)}</li>)}</ul>;
      }
    `,
    typeTests: code`
      type User = { id: number; name: string };
      const users: User[] = [{ id: 1, name: 'Ada' }];

      // test: renderItem receives the item type inferred from items
      const a = <mod.List items={users} getKey={(u) => u.id} renderItem={(u) => { const ok: Expect<Equal<typeof u, User>> = true; return u.name; }} />;
      const b = <mod.List items={['a', 'b']} getKey={(s) => s} renderItem={(s) => s.toUpperCase()} />;

      // test: a property the item does not have is an error
      // @ts-expect-error
      const c = <mod.List items={users} getKey={(u) => u.id} renderItem={(u) => u.emial} />;

      // test: ListProps is generic, not any
      const d: Expect<Equal<Parameters<mod.ListProps<User>['renderItem']>[0], User>> = true;
      const e: Expect<Equal<mod.ListProps<User>['items'], readonly User[]>> = true;
    `,
    hints: [
      'Add a type parameter to both the props type and the function: `ListProps<T>` and `function List<T>(props: ListProps<T>)`.',
      'Replace every `any` in the props with `T`. TypeScript infers `T` from the `items` prop when the component is used.',
    ],
    explanation:
      'A generic component is a generic function: `List<T>` declares a type parameter, and JSX infers it from the props at each use, the same way `map` infers from its array. Because `items`, `getKey` and `renderItem` all mention the same `T`, the callbacks get the item type for free and a typo inside them fails to compile. `readonly T[]` accepts both mutable and readonly arrays and promises the component will not change the caller\'s list.',
  }),
  typeEx({
    slug: 'select-props-generic',
    title: 'A generic Select whose value matches its options',
    language: 'ts',
    skills: ['generics'],
    prompt: code`
      Type the props of a generic \`Select\` so the value, the label function and the change callback all
      agree with the options:

      \`\`\`ts
      export type SelectProps<T> = {
        options: readonly T[];
        value: T | null;
        getLabel: (option: T) => string;
        onChange: (next: T) => void;
      };
      \`\`\`

      and export \`optionLabels<T>(props: SelectProps<T>): string[]\` returning the label of every option. A
      value of a different type than the options (for example a string code when the options are objects)
      must not compile. ${NO_ANY} Graded by the compiler.
    `,
    starter: code`
      export type SelectProps = {
        options: readonly unknown[];
        value: unknown;
        getLabel: (option: unknown) => string;
        onChange: (next: unknown) => void;
      };

      export function optionLabels(props: SelectProps): string[] {
        return props.options.map(props.getLabel);
      }
    `,
    solution: code`
      export type SelectProps<T> = {
        options: readonly T[];
        value: T | null;
        getLabel: (option: T) => string;
        onChange: (next: T) => void;
      };

      export function optionLabels<T>(props: SelectProps<T>): string[] {
        return props.options.map(props.getLabel);
      }
    `,
    typeTests: code`
      type Lang = { code: string; name: string };
      const dutch: Lang = { code: 'nl', name: 'Dutch' };

      // test: onChange and getLabel receive the option type
      mod.optionLabels({
        options: [dutch],
        value: null,
        getLabel: (o) => o.name,
        onChange: (o) => { const ok: Expect<Equal<typeof o, Lang>> = true; },
      });

      // test: a value of another type does not compile
      mod.optionLabels({
        options: [dutch],
        // @ts-expect-error
        value: 'nl',
        getLabel: (o) => o.name,
        onChange: () => {},
      });

      // test: optionLabels returns string[]
      const r: Expect<Equal<ReturnType<typeof mod.optionLabels<Lang>>, string[]>> = true;
      const v: Expect<Equal<mod.SelectProps<Lang>['value'], Lang | null>> = true;
    `,
    hints: [
      'One type parameter `T` is the option type; every prop mentions it.',
      'Make the function generic too, so `T` is inferred from `options` at each call.',
    ],
    explanation:
      'With one `T` shared by `options`, `value`, `getLabel` and `onChange`, the compiler infers `T` from the options and then checks the rest against it. A string `value` next to object options has no common type with them, so the call fails at the `value` line. With `unknown` the starter compiled everything, but `getLabel` could not read `o.name` without a cast, which is the cost of an untyped component.',
  }),
  componentEx({
    slug: 'list-component',
    title: 'Real React: a generic List component',
    language: 'tsx',
    tier: 'core',
    difficulty: 2,
    skills: ['generics', 'react-rendering'],
    prompt: code`
      Write a real generic component \`List<T>\` and export it with its props type:

      \`\`\`ts
      export type ListProps<T> = {
        label: string;                       // accessible name of the list
        items: readonly T[];
        getKey: (item: T) => string | number;
        renderItem: (item: T) => ReactNode;
        emptyText: string;
      };
      \`\`\`

      - With items: \`<ul aria-label={label}>\` with one \`<li key={getKey(item)}>\` per item containing
        \`renderItem(item)\`.
      - Without items: a \`<p>\` containing \`emptyText\`, and no list.

      Tests query the list by role and name and count its list items; the type tests check that
      \`renderItem\` gets the inferred item type.
    `,
    starter: code`
      import type { ReactNode } from 'react';

      export type ListProps<T> = {
        label: string;
        items: readonly T[];
        getKey: (item: T) => string | number;
        renderItem: (item: T) => ReactNode;
        emptyText: string;
      };

      export function List<T>(props: ListProps<T>) {
        // your code here
        return null;
      }
    `,
    solution: code`
      import type { ReactNode } from 'react';

      export type ListProps<T> = {
        label: string;
        items: readonly T[];
        getKey: (item: T) => string | number;
        renderItem: (item: T) => ReactNode;
        emptyText: string;
      };

      export function List<T>({ label, items, getKey, renderItem, emptyText }: ListProps<T>) {
        if (items.length === 0) return <p>{emptyText}</p>;
        return (
          <ul aria-label={label}>
            {items.map((item) => <li key={getKey(item)}>{renderItem(item)}</li>)}
          </ul>
        );
      }
    `,
    previewEntry: "<mod.List label=\"Team\" items={[{ id: 1, name: 'Ada' }, { id: 2, name: 'Linus' }]} getKey={(u) => u.id} renderItem={(u) => <strong>{u.name}</strong>} emptyText=\"Nobody yet\" />",
    tests: [
      {
        name: 'renders one list item per item, inside a named list',
        code: `
          assert.equal(typeof mod.List, 'function', 'export a component named List');
          const users = [{ id: 1, name: 'Ada' }, { id: 2, name: 'Linus' }];
          rtl.render(React.createElement(mod.List, { label: 'Team', items: users, getKey: (u) => u.id, renderItem: (u) => u.name, emptyText: 'Nobody' }));
          const list = rtl.screen.getByRole('list', { name: 'Team' });
          const rows = rtl.within(list).getAllByRole('listitem');
          assert.deepStrictEqual(rows.map((r) => r.textContent), ['Ada', 'Linus']);
        `,
      },
      {
        name: 'renderItem output is rendered as elements',
        code: `
          rtl.render(React.createElement(mod.List, {
            label: 'Links', items: ['docs', 'blog'], getKey: (s) => s,
            renderItem: (s) => React.createElement('a', { href: '/' + s }, s), emptyText: 'None',
          }));
          assert.equal(rtl.screen.getByRole('link', { name: 'blog' }).getAttribute('href'), '/blog');
        `,
      },
      {
        name: 'empty items show the empty text and no list',
        code: `
          rtl.render(React.createElement(mod.List, { label: 'Team', items: [], getKey: (u) => u, renderItem: (u) => u, emptyText: 'Nobody yet' }));
          assert.ok(rtl.screen.getByText('Nobody yet'));
          assert.equal(rtl.screen.queryByRole('list'), null);
        `,
      },
    ],
    typeTests: code`
      type User = { id: number; name: string };
      const users: User[] = [{ id: 1, name: 'Ada' }];

      // test: renderItem receives the inferred item type
      const a = <mod.List label="Team" items={users} getKey={(u) => u.id} renderItem={(u) => { const ok: Expect<Equal<typeof u, User>> = true; return u.name; }} emptyText="-" />;

      // test: a wrong property in renderItem does not compile
      // @ts-expect-error
      const b = <mod.List label="Team" items={users} getKey={(u) => u.id} renderItem={(u) => u.title} emptyText="-" />;
    `,
    hints: [
      'Destructure the props, return the `<p>` early when `items.length === 0`.',
      '`aria-label={label}` on the `<ul>` gives the list its accessible name.',
    ],
    explanation:
      'The component is generic in exactly the way `Array.prototype.map` is: the caller\'s `items` fix `T`, and the callbacks are checked against it. Keys come from the caller through `getKey` because only the caller knows which field is stable; using the index would make React reuse the wrong row after a reorder. The empty state is a separate branch, so a screen reader does not announce an empty list.',
  }),
];

// ---------------------------------------------------------------- typed-hooks-logic

const typedHooksLogic = [
  typeEx({
    slug: 'typed-use-state-init',
    title: 'Type useState when the initial value is too narrow',
    language: 'tsx',
    tier: 'core',
    skills: ['state-management', 'type-narrowing'],
    prompt: code`
      This hook does not compile under \`strict\`:

      \`\`\`
      TS2345 Argument of type 'User' is not assignable to parameter of type 'SetStateAction<null>'.
      TS2322 Type 'string' is not assignable to type 'never'.
      \`\`\`

      \`useState\` infers the state type from the initial value: \`useState(null)\` gives a state that can only
      ever be \`null\`, and \`useState([])\` gives \`never[]\`. \`useState('idle')\` compiles but widens to
      \`string\`, so \`setStatus('done')\` (a typo for \`'saved'\`) is accepted.

      Pass type arguments so that \`user\` is \`User | null\`, \`tags\` is \`string[]\` and \`status\` is \`Status\`.
      Do not change the initial values. ${NO_ANY}
    `,
    starter: code`
      import { useState } from 'react';

      export type User = { id: number; name: string };
      export type Status = 'idle' | 'saving' | 'saved' | 'failed';

      export function useProfile() {
        const [user, setUser] = useState(null);
        const [tags, setTags] = useState([]);
        const [status, setStatus] = useState('idle');
        return {
          user,
          tags,
          status,
          signIn: (u: User) => setUser(u),
          signOut: () => setUser(null),
          addTag: (tag: string) => setTags((current) => [...current, tag]),
          setStatus,
        };
      }
    `,
    solution: code`
      import { useState } from 'react';

      export type User = { id: number; name: string };
      export type Status = 'idle' | 'saving' | 'saved' | 'failed';

      export function useProfile() {
        const [user, setUser] = useState<User | null>(null);
        const [tags, setTags] = useState<string[]>([]);
        const [status, setStatus] = useState<Status>('idle');
        return {
          user,
          tags,
          status,
          signIn: (u: User) => setUser(u),
          signOut: () => setUser(null),
          addTag: (tag: string) => setTags((current) => [...current, tag]),
          setStatus,
        };
      }
    `,
    typeTests: code`
      type Profile = ReturnType<typeof mod.useProfile>;
      declare const p: Profile;

      // test: user is User | null
      const u: Expect<Equal<Profile['user'], mod.User | null>> = true;

      // test: tags is string[]
      const t: Expect<Equal<Profile['tags'], string[]>> = true;

      // test: status is the Status union
      const s: Expect<Equal<Profile['status'], mod.Status>> = true;
      p.setStatus('saved');
      p.setStatus((prev) => (prev === 'saving' ? 'saved' : prev));

      // test: an unknown status does not compile
      // @ts-expect-error
      p.setStatus('done');
    `,
    hints: [
      'The type argument goes between `useState` and the parentheses: `useState<User | null>(null)`.',
      'Each of the three calls needs one: `User | null`, `string[]`, `Status`.',
    ],
    explanation:
      '`useState<S>(initial: S)` infers `S` from its argument when you do not pass one. `null` and `[]` carry almost no information, so the inferred state is `null` or `never[]` and every later update fails to compile. A string literal widens to `string`, which compiles but loses the union. Writing the type argument states the full set of values the state may hold; the initial value then only has to be one of them.',
  }),
];

// ---------------------------------------------------------------- typed-reducers

const typedReducers = [
  typeEx({
    slug: 'exhaustive-reducer-never',
    title: 'An exhaustive reducer with a never check',
    language: 'ts',
    tier: 'core',
    skills: ['reducers', 'discriminated-unions'],
    prompt: code`
      Product added two actions to \`TodoAction\` (\`remove\` and \`clearDone\`). The reducer already ends in
      \`default: return assertNever(action);\`, so it now fails to compile:

      \`\`\`
      TS2345 Argument of type '{ type: "remove"; id: number; } | { type: "clearDone"; }' is not assignable
      to parameter of type 'never'.
      \`\`\`

      That error is the point of the \`never\` check: it lists the actions nobody handles. Handle both:

      - \`remove\` drops the todo with that \`id\`.
      - \`clearDone\` drops every todo with \`done: true\`.

      Return new state objects; keep \`nextId\` unchanged for both. Keep the \`assertNever\` default and export it.
      The compiler and run-time tests both grade this.
    `,
    starter: code`
      export type Todo = { id: number; text: string; done: boolean };
      export type TodoState = { todos: Todo[]; nextId: number };
      export type TodoAction =
        | { type: 'add'; text: string }
        | { type: 'toggle'; id: number }
        | { type: 'remove'; id: number }
        | { type: 'clearDone' };

      export function assertNever(value: never): never {
        throw new Error('Unhandled action: ' + JSON.stringify(value));
      }

      export function todoReducer(state: TodoState, action: TodoAction): TodoState {
        switch (action.type) {
          case 'add':
            return {
              todos: [...state.todos, { id: state.nextId, text: action.text, done: false }],
              nextId: state.nextId + 1,
            };
          case 'toggle':
            return {
              ...state,
              todos: state.todos.map((t) => (t.id === action.id ? { ...t, done: !t.done } : t)),
            };
          default:
            return assertNever(action);
        }
      }
    `,
    solution: code`
      export type Todo = { id: number; text: string; done: boolean };
      export type TodoState = { todos: Todo[]; nextId: number };
      export type TodoAction =
        | { type: 'add'; text: string }
        | { type: 'toggle'; id: number }
        | { type: 'remove'; id: number }
        | { type: 'clearDone' };

      export function assertNever(value: never): never {
        throw new Error('Unhandled action: ' + JSON.stringify(value));
      }

      export function todoReducer(state: TodoState, action: TodoAction): TodoState {
        switch (action.type) {
          case 'add':
            return {
              todos: [...state.todos, { id: state.nextId, text: action.text, done: false }],
              nextId: state.nextId + 1,
            };
          case 'toggle':
            return {
              ...state,
              todos: state.todos.map((t) => (t.id === action.id ? { ...t, done: !t.done } : t)),
            };
          case 'remove':
            return { ...state, todos: state.todos.filter((t) => t.id !== action.id) };
          case 'clearDone':
            return { ...state, todos: state.todos.filter((t) => !t.done) };
          default:
            return assertNever(action);
        }
      }
    `,
    typeTests: code`
      declare const s: mod.TodoState;

      // test: the reducer takes TodoAction and returns TodoState
      const p: Expect<Equal<Parameters<typeof mod.todoReducer>[1], mod.TodoAction>> = true;
      const r: Expect<Equal<ReturnType<typeof mod.todoReducer>, mod.TodoState>> = true;

      // test: unknown or incomplete actions do not compile
      // @ts-expect-error
      mod.todoReducer(s, { type: 'rename', id: 1 });
      // @ts-expect-error
      mod.todoReducer(s, { type: 'remove' });

      // test: assertNever accepts only never
      const n: Expect<Equal<Parameters<typeof mod.assertNever>[0], never>> = true;
      // @ts-expect-error
      mod.assertNever('remove');
    `,
    tests: [
      {
        name: 'remove drops the todo with that id',
        code: `
          assert.equal(typeof mod.todoReducer, 'function', 'export todoReducer');
          const s = { todos: [{ id: 1, text: 'a', done: false }, { id: 2, text: 'b', done: false }], nextId: 3 };
          const next = mod.todoReducer(s, { type: 'remove', id: 1 });
          assert.deepStrictEqual(next, { todos: [{ id: 2, text: 'b', done: false }], nextId: 3 });
          assert.equal(s.todos.length, 2, 'do not mutate the old state');
        `,
      },
      {
        name: 'clearDone drops finished todos',
        code: `
          const s = { todos: [{ id: 1, text: 'a', done: true }, { id: 2, text: 'b', done: false }, { id: 3, text: 'c', done: true }], nextId: 4 };
          assert.deepStrictEqual(mod.todoReducer(s, { type: 'clearDone' }), { todos: [{ id: 2, text: 'b', done: false }], nextId: 4 });
        `,
      },
      {
        name: 'add and toggle still work',
        code: `
          let s = mod.todoReducer({ todos: [], nextId: 1 }, { type: 'add', text: 'milk' });
          s = mod.todoReducer(s, { type: 'toggle', id: 1 });
          assert.deepStrictEqual(s, { todos: [{ id: 1, text: 'milk', done: true }], nextId: 2 });
        `,
      },
    ],
    hints: [
      'Read the error: it names the two members of the union that reach `default`.',
      'Add `case \'remove\':` and `case \'clearDone\':` before `default`; inside `case \'remove\'` the compiler knows `action.id` exists.',
    ],
    explanation:
      'In each `case`, TypeScript narrows `action` to the members with that `type`. After the last case, whatever is left reaches `default`; when every member is handled, nothing is left and `action` has type `never`, so `assertNever(action)` compiles. Adding an action to the union without a case makes the leftover non-empty, and the compiler names it. The function still throws at run time, which catches a bad action that arrives from untyped code such as a server message.',
  }),
  componentEx({
    slug: 'todo-reducer-component',
    title: 'Real React: a todo list driven by a typed reducer',
    language: 'tsx',
    tier: 'core',
    difficulty: 2,
    skills: ['reducers', 'react-rendering'],
    prompt: code`
      Build \`TodoApp({ initial }: { initial?: string[] })\` with \`useReducer\` and a typed reducer. Export both
      \`TodoApp\` and \`todoReducer(state: TodoState, action: TodoAction): TodoState\` where

      \`\`\`ts
      type Todo = { id: number; text: string; done: boolean };
      type TodoState = { todos: Todo[]; nextId: number };
      type TodoAction = { type: 'add'; text: string } | { type: 'toggle'; id: number } | { type: 'remove'; id: number };
      \`\`\`

      Ids start at 1 (the \`initial\` texts get ids 1, 2, ...). The UI:

      - a text input labelled **New todo** and a button **Add** (in a \`<form>\`; submitting adds the trimmed
        text and clears the input; blank text adds nothing)
      - each todo as a list item with a checkbox labelled with the todo text (checked when done; toggles it)
        and a button **Delete &lt;text&gt;**
      - a status line \`<p role="status">\` reading \`N left\` (todos not done)
    `,
    starter: code`
      import { useReducer, useState } from 'react';

      export type Todo = { id: number; text: string; done: boolean };
      export type TodoState = { todos: Todo[]; nextId: number };
      export type TodoAction = { type: 'add'; text: string } | { type: 'toggle'; id: number } | { type: 'remove'; id: number };

      export function todoReducer(state: TodoState, action: TodoAction): TodoState {
        // your code here
        return state;
      }

      export function TodoApp({ initial = [] }: { initial?: string[] }) {
        // your code here
        return <p role="status">0 left</p>;
      }
    `,
    solution: code`
      import { useReducer, useState } from 'react';
      import type { FormEvent } from 'react';

      export type Todo = { id: number; text: string; done: boolean };
      export type TodoState = { todos: Todo[]; nextId: number };
      export type TodoAction = { type: 'add'; text: string } | { type: 'toggle'; id: number } | { type: 'remove'; id: number };

      export function todoReducer(state: TodoState, action: TodoAction): TodoState {
        switch (action.type) {
          case 'add':
            return { todos: [...state.todos, { id: state.nextId, text: action.text, done: false }], nextId: state.nextId + 1 };
          case 'toggle':
            return { ...state, todos: state.todos.map((t) => (t.id === action.id ? { ...t, done: !t.done } : t)) };
          case 'remove':
            return { ...state, todos: state.todos.filter((t) => t.id !== action.id) };
        }
      }

      function init(texts: string[]): TodoState {
        return { todos: texts.map((text, i) => ({ id: i + 1, text, done: false })), nextId: texts.length + 1 };
      }

      export function TodoApp({ initial = [] }: { initial?: string[] }) {
        const [state, dispatch] = useReducer(todoReducer, initial, init);
        const [draft, setDraft] = useState('');
        const left = state.todos.filter((t) => !t.done).length;

        function submit(e: FormEvent<HTMLFormElement>) {
          e.preventDefault();
          const text = draft.trim();
          if (text === '') return;
          dispatch({ type: 'add', text });
          setDraft('');
        }

        return (
          <div>
            <form onSubmit={submit}>
              <label>New todo <input value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
              <button type="submit">Add</button>
            </form>
            <ul>
              {state.todos.map((t) => (
                <li key={t.id}>
                  <label>
                    <input type="checkbox" checked={t.done} onChange={() => dispatch({ type: 'toggle', id: t.id })} /> {t.text}
                  </label>
                  <button type="button" onClick={() => dispatch({ type: 'remove', id: t.id })}>Delete {t.text}</button>
                </li>
              ))}
            </ul>
            <p role="status">{left} left</p>
          </div>
        );
      }
    `,
    previewEntry: "<mod.TodoApp initial={['Buy milk', 'Write tests']} />",
    tests: [
      {
        name: 'the reducer is pure and handles every action',
        code: `
          assert.equal(typeof mod.todoReducer, 'function', 'export todoReducer');
          const s0 = { todos: [], nextId: 1 };
          const s1 = mod.todoReducer(s0, { type: 'add', text: 'a' });
          assert.deepStrictEqual(s0, { todos: [], nextId: 1 }, 'do not mutate state');
          const s2 = mod.todoReducer(s1, { type: 'toggle', id: 1 });
          assert.equal(s2.todos[0].done, true);
          assert.deepStrictEqual(mod.todoReducer(s2, { type: 'remove', id: 1 }).todos, []);
        `,
      },
      {
        name: 'adding through the form updates the list and the count',
        code: `
          assert.equal(typeof mod.TodoApp, 'function', 'export a component named TodoApp');
          rtl.render(React.createElement(mod.TodoApp));
          const input = rtl.screen.getByRole('textbox', { name: 'New todo' });
          rtl.fireEvent.change(input, { target: { value: ' Buy milk ' } });
          rtl.fireEvent.click(rtl.screen.getByRole('button', { name: 'Add' }));
          assert.ok(rtl.screen.getByRole('checkbox', { name: 'Buy milk' }));
          assert.equal(input.value, '');
          assert.equal(rtl.screen.getByRole('status').textContent, '1 left');
          rtl.fireEvent.click(rtl.screen.getByRole('button', { name: 'Add' }));
          assert.equal(rtl.screen.getAllByRole('listitem').length, 1, 'blank text adds nothing');
        `,
      },
      {
        name: 'toggling a checkbox changes the count',
        code: `
          rtl.render(React.createElement(mod.TodoApp, { initial: ['a', 'b'] }));
          assert.equal(rtl.screen.getByRole('status').textContent, '2 left');
          const box = rtl.screen.getByRole('checkbox', { name: 'a' });
          rtl.fireEvent.click(box);
          assert.equal(box.checked, true);
          assert.equal(rtl.screen.getByRole('status').textContent, '1 left');
        `,
      },
      {
        name: 'Delete removes only that todo',
        code: `
          rtl.render(React.createElement(mod.TodoApp, { initial: ['a', 'b', 'c'] }));
          rtl.fireEvent.click(rtl.screen.getByRole('button', { name: 'Delete b' }));
          assert.deepStrictEqual(rtl.screen.getAllByRole('checkbox').map((c) => c.parentElement.textContent.trim()), ['a', 'c']);
          assert.equal(rtl.screen.getByRole('status').textContent, '2 left');
        `,
      },
    ],
    typeTests: code`
      declare const s: mod.TodoState;
      // test: the reducer rejects unknown actions
      // @ts-expect-error
      mod.todoReducer(s, { type: 'clear' });
      // test: the reducer returns TodoState
      const r: Expect<Equal<ReturnType<typeof mod.todoReducer>, mod.TodoState>> = true;
    `,
    hints: [
      'Write and test `todoReducer` first; the component only dispatches actions and renders `state`.',
      '`useReducer(todoReducer, initial, init)` builds the first state from the texts with a third "init" argument.',
      'Derive the count with `state.todos.filter((t) => !t.done).length`; do not store it.',
    ],
    explanation:
      'All state changes go through one typed function, so the component code is a list of `dispatch` calls whose action objects the compiler checks against `TodoAction`. Because every case returns, a `switch` over the full union needs no default to satisfy the `TodoState` return type; a missing case would be a compile error. The count is derived on every render instead of kept in state, so it cannot drift from the list.',
  }),
];

// ---------------------------------------------------------------- api-data-types

const apiDataTypes = [
  typeEx({
    slug: 'infer-from-validator',
    title: 'Infer the User type from its validator',
    language: 'ts',
    tier: 'core',
    skills: ['type-narrowing', 'crud-validation'],
    prompt: code`
      The team keeps a \`User\` interface and a separate \`parseUser\` validator, and they drift apart. Make the
      validator the single source: write \`parseUser(input: unknown)\` **without a return type annotation**, and
      export \`type User = ReturnType<typeof parseUser>\`.

      \`parseUser\` must:
      - throw \`Error('user must be an object')\` unless \`input\` is a non-null object
      - throw \`Error('id must be a number')\` unless \`input.id\` is a number
      - throw \`Error('name must be a string')\` unless \`input.name\` is a string
      - return \`{ id, name, email }\` where \`email\` is \`input.email\` when it is a string, else \`null\`

      Narrow with \`typeof\` and \`'key' in input\`. ${NO_ANY} The inferred \`User\` must come out as
      \`{ id: number; name: string; email: string | null }\`.
    `,
    starter: code`
      export function parseUser(input: any) {
        return { id: input.id, name: input.name, email: input.email ?? null };
      }

      export type User = ReturnType<typeof parseUser>;
    `,
    solution: code`
      export function parseUser(input: unknown) {
        if (typeof input !== 'object' || input === null) throw new Error('user must be an object');
        if (!('id' in input) || typeof input.id !== 'number') throw new Error('id must be a number');
        if (!('name' in input) || typeof input.name !== 'string') throw new Error('name must be a string');
        const email = 'email' in input && typeof input.email === 'string' ? input.email : null;
        return { id: input.id, name: input.name, email };
      }

      export type User = ReturnType<typeof parseUser>;
    `,
    typeTests: code`
      // test: User is inferred exactly
      const shape: Expect<Equal<mod.User, { id: number; name: string; email: string | null }>> = true;

      // test: parseUser accepts unknown input
      const p: Expect<Equal<Parameters<typeof mod.parseUser>, [input: unknown]>> = true;

      // test: a User with a string id does not compile
      // @ts-expect-error
      const bad: mod.User = { id: '1', name: 'Ada', email: null };
    `,
    tests: [
      {
        name: 'parses a full user',
        code: `
          assert.equal(typeof mod.parseUser, 'function', 'export parseUser');
          assert.deepStrictEqual(mod.parseUser({ id: 1, name: 'Ada', email: 'ada@example.com', role: 'admin' }), { id: 1, name: 'Ada', email: 'ada@example.com' });
        `,
      },
      {
        name: 'missing or non-string email becomes null',
        code: `
          assert.deepStrictEqual(mod.parseUser({ id: 2, name: 'Linus' }), { id: 2, name: 'Linus', email: null });
          assert.deepStrictEqual(mod.parseUser({ id: 3, name: 'Grace', email: 42 }), { id: 3, name: 'Grace', email: null });
        `,
      },
      {
        name: 'bad input throws the right message',
        code: `
          assert.throws(() => mod.parseUser(null), /user must be an object/);
          assert.throws(() => mod.parseUser({ id: '1', name: 'Ada' }), /id must be a number/);
          assert.throws(() => mod.parseUser({ id: 1 }), /name must be a string/);
        `,
      },
    ],
    hints: [
      'Start with `input: unknown`; the compiler will then refuse `input.id` until you have checked `typeof input === \'object\'`, `input !== null` and `\'id\' in input`.',
      'After `if (!(\'id\' in input) || typeof input.id !== \'number\') throw ...`, the compiler knows `input.id` is a number on the next line.',
    ],
    explanation:
      'With `unknown` the compiler makes you prove every property before use, and each check narrows the type: `\'id\' in input` adds an `id: unknown` property, and `typeof input.id !== \'number\'` followed by a throw leaves `number`. The returned object literal then has an exact inferred type, and `ReturnType` turns it into `User`. Change the validator and the type follows; with `any` the starter inferred `User` as `any`, which accepted everything.',
  }),
  typeEx({
    slug: 'branded-ids',
    title: 'Branded ids that cannot be swapped',
    language: 'ts',
    skills: ['type-narrowing'],
    prompt: code`
      \`orderUrl(userId, orderId)\` takes two strings, and a caller passed them in the wrong order. Brand them:

      \`\`\`ts
      export type UserId = string & { readonly __brand: 'UserId' };
      export type OrderId = string & { readonly __brand: 'OrderId' };
      \`\`\`

      - \`isUserId(raw: string): raw is UserId\` is true for strings starting with \`'u_'\`; \`isOrderId\` the same for
        \`'o_'\`.
      - \`toUserId(raw: string): UserId\` returns \`raw\` when \`isUserId(raw)\`, else throws
        \`Error('bad user id: ' + raw)\`. \`toOrderId\` likewise (\`'bad order id: '\`).
      - \`orderUrl(userId: UserId, orderId: OrderId): string\` returns \`'/users/' + userId + '/orders/' + orderId\`.

      Use the type predicates instead of \`as\`, and no \`any\`.
    `,
    starter: code`
      export type UserId = string;
      export type OrderId = string;

      export function isUserId(raw: string) { return raw.startsWith('u_'); }
      export function isOrderId(raw: string) { return raw.startsWith('o_'); }

      export function toUserId(raw: string): UserId {
        if (!isUserId(raw)) throw new Error('bad user id: ' + raw);
        return raw;
      }

      export function toOrderId(raw: string): OrderId {
        if (!isOrderId(raw)) throw new Error('bad order id: ' + raw);
        return raw;
      }

      export function orderUrl(userId: UserId, orderId: OrderId): string {
        return '/users/' + userId + '/orders/' + orderId;
      }
    `,
    solution: code`
      export type UserId = string & { readonly __brand: 'UserId' };
      export type OrderId = string & { readonly __brand: 'OrderId' };

      export function isUserId(raw: string): raw is UserId { return raw.startsWith('u_'); }
      export function isOrderId(raw: string): raw is OrderId { return raw.startsWith('o_'); }

      export function toUserId(raw: string): UserId {
        if (!isUserId(raw)) throw new Error('bad user id: ' + raw);
        return raw;
      }

      export function toOrderId(raw: string): OrderId {
        if (!isOrderId(raw)) throw new Error('bad order id: ' + raw);
        return raw;
      }

      export function orderUrl(userId: UserId, orderId: OrderId): string {
        return '/users/' + userId + '/orders/' + orderId;
      }
    `,
    typeTests: code`
      const u = mod.toUserId('u_7');
      const o = mod.toOrderId('o_42');

      // test: branded ids pass in the right order and still work as strings
      mod.orderUrl(u, o);
      const asText: string = u;

      // test: swapped ids do not compile
      // @ts-expect-error
      mod.orderUrl(o, u);

      // test: plain strings do not compile
      // @ts-expect-error
      mod.orderUrl('u_7', 'o_42');

      // test: the brands are distinct types, not any
      const r: Expect<Equal<ReturnType<typeof mod.toUserId>, mod.UserId>> = true;
      const d: Expect<NotEqual<mod.UserId, mod.OrderId>> = true;
      const n: Expect<Equal<IsAny<mod.UserId>, false>> = true;
    `,
    tests: [
      {
        name: 'valid ids pass through',
        code: `
          assert.equal(typeof mod.toUserId, 'function', 'export toUserId');
          assert.equal(mod.orderUrl(mod.toUserId('u_7'), mod.toOrderId('o_42')), '/users/u_7/orders/o_42');
        `,
      },
      {
        name: 'invalid ids throw',
        code: `
          assert.throws(() => mod.toUserId('o_42'), /bad user id: o_42/);
          assert.throws(() => mod.toOrderId('u_7'), /bad order id: u_7/);
        `,
      },
    ],
    hints: [
      'An intersection with a property that no plain string has (`{ readonly __brand: \'UserId\' }`) makes a type that a plain string is not assignable to.',
      'Return type `raw is UserId` makes `isUserId` a type predicate: after `if (!isUserId(raw)) throw`, `raw` is a `UserId`.',
    ],
    explanation:
      'TypeScript compares types by structure, so two `string` aliases are interchangeable. Intersecting with a different `__brand` property makes `UserId` and `OrderId` incompatible with each other and with plain strings, while both stay usable wherever a `string` is expected. The brand exists only in the type system; at run time the value is the same string. The type predicate is the one place that turns a checked string into a `UserId`, so every id in the program has passed the check.',
  }),
  componentEx({
    slug: 'remote-user-panel',
    title: 'Real React: render every state of a RemoteData union',
    language: 'tsx',
    tier: 'core',
    difficulty: 2,
    skills: ['discriminated-unions', 'react-rendering'],
    prompt: code`
      Write \`UserPanel({ state, onRetry }: UserPanelProps)\` where

      \`\`\`ts
      export type User = { id: number; name: string; email: string };
      export type RemoteData<T> =
        | { status: 'loading' }
        | { status: 'error'; message: string }
        | { status: 'success'; data: T };
      export type UserPanelProps = { state: RemoteData<User>; onRetry: () => void };
      \`\`\`

      Render, by \`state.status\`:
      - loading: \`<p role="status">Loading user…</p>\`
      - error: \`<div role="alert">\` with the message and a button **Retry** that calls \`onRetry\`
      - success: \`<h2>\` with the name and a \`mailto:\` link whose text is the email

      Use a \`switch\` on \`state.status\` so each branch reads only the fields its member has.
    `,
    starter: code`
      export type User = { id: number; name: string; email: string };
      export type RemoteData<T> =
        | { status: 'loading' }
        | { status: 'error'; message: string }
        | { status: 'success'; data: T };
      export type UserPanelProps = { state: RemoteData<User>; onRetry: () => void };

      export function UserPanel({ state, onRetry }: UserPanelProps) {
        // your code here
        return null;
      }
    `,
    solution: code`
      export type User = { id: number; name: string; email: string };
      export type RemoteData<T> =
        | { status: 'loading' }
        | { status: 'error'; message: string }
        | { status: 'success'; data: T };
      export type UserPanelProps = { state: RemoteData<User>; onRetry: () => void };

      export function UserPanel({ state, onRetry }: UserPanelProps) {
        switch (state.status) {
          case 'loading':
            return <p role="status">Loading user…</p>;
          case 'error':
            return (
              <div role="alert">
                <p>{state.message}</p>
                <button type="button" onClick={onRetry}>Retry</button>
              </div>
            );
          case 'success':
            return (
              <section>
                <h2>{state.data.name}</h2>
                <a href={'mailto:' + state.data.email}>{state.data.email}</a>
              </section>
            );
        }
      }
    `,
    previewEntry: "<div><mod.UserPanel state={{ status: 'loading' }} onRetry={() => {}} /><mod.UserPanel state={{ status: 'error', message: 'Network error' }} onRetry={() => alert('retry')} /><mod.UserPanel state={{ status: 'success', data: { id: 1, name: 'Ada Lovelace', email: 'ada@example.com' } }} onRetry={() => {}} /></div>",
    tests: [
      {
        name: 'loading shows a status message',
        code: `
          assert.equal(typeof mod.UserPanel, 'function', 'export a component named UserPanel');
          rtl.render(React.createElement(mod.UserPanel, { state: { status: 'loading' }, onRetry: () => {} }));
          assert.equal(rtl.screen.getByRole('status').textContent, 'Loading user…');
          assert.equal(rtl.screen.queryByRole('alert'), null);
        `,
      },
      {
        name: 'error shows an alert with a Retry button',
        code: `
          let retries = 0;
          rtl.render(React.createElement(mod.UserPanel, { state: { status: 'error', message: 'Network error' }, onRetry: () => { retries++; } }));
          const alert = rtl.screen.getByRole('alert');
          assert.match(alert.textContent, /Network error/);
          rtl.fireEvent.click(rtl.within(alert).getByRole('button', { name: 'Retry' }));
          assert.equal(retries, 1);
        `,
      },
      {
        name: 'success shows the name and a mailto link',
        code: `
          rtl.render(React.createElement(mod.UserPanel, { state: { status: 'success', data: { id: 1, name: 'Ada', email: 'ada@example.com' } }, onRetry: () => {} }));
          assert.ok(rtl.screen.getByRole('heading', { name: 'Ada' }));
          assert.equal(rtl.screen.getByRole('link', { name: 'ada@example.com' }).getAttribute('href'), 'mailto:ada@example.com');
          assert.equal(rtl.screen.queryByRole('status'), null);
        `,
      },
    ],
    typeTests: code`
      // test: a success state without data does not compile
      // @ts-expect-error
      const a = <mod.UserPanel state={{ status: 'success' }} onRetry={() => {}} />;
      // test: an error state needs a message
      // @ts-expect-error
      const b = <mod.UserPanel state={{ status: 'error' }} onRetry={() => {}} />;
    `,
    hints: [
      'Inside `case \'error\':` TypeScript has narrowed `state` to the member with `message`.',
      'Give each branch its own role: `status` for loading, `alert` for the error.',
    ],
    explanation:
      'The union makes impossible states unrepresentable: there is no way to build a success without data or an error without a message, and the component cannot read `state.data` outside the success branch. The `switch` returns in every case, so the compiler accepts the function without a default. The roles matter for users: `status` is announced politely, `alert` immediately, and the Retry button sits inside the alert where a screen-reader user lands.',
  }),
];

// ---------------------------------------------------------------- forms-typed

const formsTyped = [
  typeEx({
    slug: 'patch-dto-types',
    title: 'Derive create and PATCH DTOs with Omit, Pick and Partial',
    language: 'ts',
    tier: 'core',
    skills: ['crud-validation', 'immutability'],
    prompt: code`
      The task form posts a create DTO and the edit form sends a PATCH. Derive both from \`Task\` instead of
      copying fields:

      - \`NewTask\`: every field of \`Task\` except the server-owned \`id\` and \`createdAt\` (use \`Omit\`).
      - \`TaskPatch\`: \`title\`, \`notes\` and \`done\`, each optional (use \`Partial\` and \`Pick\`). \`id\`,
        \`ownerId\` and \`createdAt\` cannot be patched.
      - \`applyPatch(task: Task, patch: TaskPatch): Task\` returns a new task with the fields the patch sets.
        A field present with the value \`undefined\` is ignored.

      ${NO_ANY} The compiler checks the DTO types; run-time tests check \`applyPatch\`.
    `,
    starter: code`
      export interface Task {
        id: number;
        title: string;
        notes: string;
        done: boolean;
        createdAt: string;
        ownerId: number;
      }

      export type NewTask = Task;
      export type TaskPatch = Task;

      export function applyPatch(task: Task, patch: TaskPatch): Task {
        return { ...task, ...patch };
      }
    `,
    solution: code`
      export interface Task {
        id: number;
        title: string;
        notes: string;
        done: boolean;
        createdAt: string;
        ownerId: number;
      }

      export type NewTask = Omit<Task, 'id' | 'createdAt'>;
      export type TaskPatch = Partial<Pick<Task, 'title' | 'notes' | 'done'>>;

      export function applyPatch(task: Task, patch: TaskPatch): Task {
        const next = { ...task };
        if (patch.title !== undefined) next.title = patch.title;
        if (patch.notes !== undefined) next.notes = patch.notes;
        if (patch.done !== undefined) next.done = patch.done;
        return next;
      }
    `,
    typeTests: code`
      // test: NewTask has every field except id and createdAt
      const n: Expect<Equal<mod.NewTask, { title: string; notes: string; done: boolean; ownerId: number }>> = true;

      // test: TaskPatch makes the three editable fields optional
      const p: Expect<Equal<mod.TaskPatch, { title?: string; notes?: string; done?: boolean }>> = true;
      const empty: mod.TaskPatch = {};

      // test: server-owned fields cannot be patched
      // @ts-expect-error
      const withId: mod.TaskPatch = { id: 2 };
      // @ts-expect-error
      const withOwner: mod.TaskPatch = { ownerId: 9 };

      // test: applyPatch returns a Task
      const r: Expect<Equal<ReturnType<typeof mod.applyPatch>, mod.Task>> = true;
    `,
    tests: [
      {
        name: 'applies only the fields the patch sets',
        code: `
          assert.equal(typeof mod.applyPatch, 'function', 'export applyPatch');
          const task = { id: 1, title: 'Old', notes: 'n', done: false, createdAt: '2026-01-01', ownerId: 3 };
          const next = mod.applyPatch(task, { title: 'New' });
          assert.deepStrictEqual(next, { ...task, title: 'New' });
          assert.equal(task.title, 'Old', 'do not mutate the task');
          assert.notStrictEqual(next, task);
        `,
      },
      {
        name: 'undefined values are ignored',
        code: `
          const task = { id: 1, title: 'Keep', notes: 'n', done: false, createdAt: '2026-01-01', ownerId: 3 };
          assert.deepStrictEqual(mod.applyPatch(task, { title: undefined, done: true }), { ...task, done: true });
        `,
      },
    ],
    hints: [
      '`Omit<Task, \'id\' | \'createdAt\'>` removes keys; `Pick<Task, \'title\' | \'notes\' | \'done\'>` keeps only those.',
      'Wrap the `Pick` in `Partial` to make each kept field optional. In `applyPatch`, copy the task and set each field only when it is not `undefined`.',
    ],
    explanation:
      'Deriving DTOs from the entity keeps them in step: rename `notes` on `Task` and both DTOs follow, and every form using the old name fails to compile. `Omit` expresses "what the client sends on create", `Pick` plus `Partial` expresses "what a PATCH may change", and excess-property checks reject `id` or `ownerId` in a patch literal. Optional fields can still arrive as an explicit `undefined`, so `applyPatch` checks each one instead of spreading the patch over the task.',
  }),
  typeEx({
    slug: 'form-errors-type',
    title: 'A FieldErrors type keyed by the form values',
    language: 'ts',
    skills: ['crud-validation', 'generics'],
    prompt: code`
      Error maps for forms are typed \`Record<string, string>\`, so a validator can report an error under
      \`'emial'\` and no field ever shows it. Write:

      - \`export type FieldErrors<V> = Partial<Record<keyof V, string>>\`
      - \`validateSignup(v: SignupValues): FieldErrors<SignupValues>\` with these rules: \`email\` must contain
        \`'@'\` (message \`'Enter a valid email'\`), \`password\` at least 8 characters (\`'At least 8 characters'\`),
        \`age\` at least 13 (\`'You must be 13 or older'\`). Only failing fields appear.
      - \`firstError<K extends string>(errors: Partial<Record<K, string>>, order: readonly NoInfer<K>[]): string | null\`
        returns the first message in \`order\`, or \`null\`. \`NoInfer\` makes the compiler take \`K\` from
        \`errors\` only, so \`order\` is checked against the fields instead of widening \`K\`.

      ${NO_ANY}
    `,
    starter: code`
      export type SignupValues = { email: string; password: string; age: number };

      export type FieldErrors = Record<string, string>;

      export function validateSignup(v: SignupValues): FieldErrors {
        const errors: FieldErrors = {};
        if (!v.email.includes('@')) errors.emial = 'Enter a valid email';
        if (v.password.length < 8) errors.password = 'At least 8 characters';
        if (v.age < 13) errors.age = 'You must be 13 or older';
        return errors;
      }

      export function firstError(errors: FieldErrors, order: string[]): string | null {
        for (const key of order) if (errors[key]) return errors[key];
        return null;
      }
    `,
    solution: code`
      export type SignupValues = { email: string; password: string; age: number };

      export type FieldErrors<V> = Partial<Record<keyof V, string>>;

      export function validateSignup(v: SignupValues): FieldErrors<SignupValues> {
        const errors: FieldErrors<SignupValues> = {};
        if (!v.email.includes('@')) errors.email = 'Enter a valid email';
        if (v.password.length < 8) errors.password = 'At least 8 characters';
        if (v.age < 13) errors.age = 'You must be 13 or older';
        return errors;
      }

      export function firstError<K extends string>(errors: Partial<Record<K, string>>, order: readonly NoInfer<K>[]): string | null {
        for (const key of order) {
          const message = errors[key];
          if (message !== undefined) return message;
        }
        return null;
      }
    `,
    typeTests: code`
      // test: FieldErrors has one optional string per field
      const shape: Expect<Equal<mod.FieldErrors<{ a: string; b: number }>, { a?: string; b?: string }>> = true;
      const r: Expect<Equal<ReturnType<typeof mod.validateSignup>, mod.FieldErrors<mod.SignupValues>>> = true;

      // test: an error under an unknown field does not compile
      // @ts-expect-error
      const typo: mod.FieldErrors<mod.SignupValues> = { emial: 'Enter a valid email' };

      // test: firstError only accepts field names in order
      const errs = mod.validateSignup({ email: 'x', password: 'secret', age: 20 });
      mod.firstError(errs, ['email', 'password']);
      // @ts-expect-error
      mod.firstError(errs, ['email', 'nickname']);
    `,
    tests: [
      {
        name: 'validateSignup reports only failing fields',
        code: `
          assert.equal(typeof mod.validateSignup, 'function', 'export validateSignup');
          assert.deepStrictEqual(mod.validateSignup({ email: 'a@b.c', password: 'longenough', age: 30 }), {});
          assert.deepStrictEqual(mod.validateSignup({ email: 'nope', password: 'short', age: 12 }), {
            email: 'Enter a valid email', password: 'At least 8 characters', age: 'You must be 13 or older',
          });
        `,
      },
      {
        name: 'firstError follows the given order',
        code: `
          const errs = { password: 'At least 8 characters', age: 'You must be 13 or older' };
          assert.equal(mod.firstError(errs, ['email', 'age', 'password']), 'You must be 13 or older');
          assert.equal(mod.firstError({}, ['email']), null);
        `,
      },
    ],
    hints: [
      '`Record<keyof V, string>` has exactly the field names of `V`; `Partial` makes each optional.',
      'Once `errors` is a `FieldErrors<SignupValues>`, the compiler points at the `emial` typo in the starter.',
      'For `firstError`, take `K` from `errors` alone by writing the `order` element type as `NoInfer<K>`.',
    ],
    explanation:
      '`keyof V` ties the error map to the form\'s own field names, so a misspelled key is a compile error instead of an error message nobody sees. `Partial` matches the run-time shape: a valid field has no entry at all. `firstError` is generic over the key union `K`; without `NoInfer`, the compiler would also infer `K` from `order` and widen it to include `\'nickname\'`, so the bad call would compile.',
  }),
  componentEx({
    slug: 'signup-form-component',
    title: 'Real React: a typed controlled signup form',
    language: 'tsx',
    tier: 'core',
    difficulty: 2,
    skills: ['forms', 'crud-validation'],
    prompt: code`
      Build \`SignupForm({ onSubmit }: { onSubmit: (values: SignupValues) => void })\` with controlled inputs,
      where \`SignupValues = { email: string; password: string }\` (export the type).

      - Inputs labelled **Email** (\`type="email"\`) and **Password** (\`type="password"\`), each controlled by
        state and updated with a handler typed \`ChangeEvent<HTMLInputElement>\`.
      - Errors: email must contain \`'@'\` (\`Enter a valid email\`), password at least 8 characters
        (\`At least 8 characters\`). Show a field's error in an element with \`role="alert"\` only after that
        field has lost focus once (blur), and set \`aria-invalid\` on the input when its error is shown.
      - A submit button **Create account**, disabled while any field is invalid. Submitting calls
        \`onSubmit({ email, password })\` and must not reload the page.
    `,
    starter: code`
      import { useState } from 'react';

      export type SignupValues = { email: string; password: string };

      export function SignupForm({ onSubmit }: { onSubmit: (values: SignupValues) => void }) {
        // your code here
        return <form aria-label="Sign up"></form>;
      }
    `,
    solution: code`
      import { useState } from 'react';
      import type { ChangeEvent, FormEvent } from 'react';

      export type SignupValues = { email: string; password: string };
      type Field = keyof SignupValues;

      function validate(v: SignupValues): Partial<Record<Field, string>> {
        const errors: Partial<Record<Field, string>> = {};
        if (!v.email.includes('@')) errors.email = 'Enter a valid email';
        if (v.password.length < 8) errors.password = 'At least 8 characters';
        return errors;
      }

      export function SignupForm({ onSubmit }: { onSubmit: (values: SignupValues) => void }) {
        const [values, setValues] = useState<SignupValues>({ email: '', password: '' });
        const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
        const errors = validate(values);
        const valid = Object.keys(errors).length === 0;

        const change = (field: Field) => (e: ChangeEvent<HTMLInputElement>) =>
          setValues((v) => ({ ...v, [field]: e.target.value }));
        const blur = (field: Field) => () => setTouched((t) => ({ ...t, [field]: true }));
        const shown = (field: Field) => (touched[field] ? errors[field] : undefined);

        function submit(e: FormEvent<HTMLFormElement>) {
          e.preventDefault();
          if (valid) onSubmit(values);
        }

        return (
          <form aria-label="Sign up" onSubmit={submit}>
            <label>
              Email
              <input type="email" value={values.email} onChange={change('email')} onBlur={blur('email')} aria-invalid={shown('email') ? true : undefined} />
            </label>
            {shown('email') && <p role="alert">{shown('email')}</p>}
            <label>
              Password
              <input type="password" value={values.password} onChange={change('password')} onBlur={blur('password')} aria-invalid={shown('password') ? true : undefined} />
            </label>
            {shown('password') && <p role="alert">{shown('password')}</p>}
            <button type="submit" disabled={!valid}>Create account</button>
          </form>
        );
      }
    `,
    previewEntry: "<mod.SignupForm onSubmit={(v) => alert(JSON.stringify(v))} />",
    tests: [
      {
        name: 'submit is disabled until both fields are valid',
        code: `
          assert.equal(typeof mod.SignupForm, 'function', 'export a component named SignupForm');
          rtl.render(React.createElement(mod.SignupForm, { onSubmit: () => {} }));
          const button = rtl.screen.getByRole('button', { name: 'Create account' });
          assert.equal(button.disabled, true);
          rtl.fireEvent.change(rtl.screen.getByLabelText('Email'), { target: { value: 'ada@example.com' } });
          assert.equal(button.disabled, true, 'password is still empty');
          rtl.fireEvent.change(rtl.screen.getByLabelText('Password'), { target: { value: 'correct horse' } });
          assert.equal(button.disabled, false);
        `,
      },
      {
        name: 'no error before blur; the error shows after blur',
        code: `
          rtl.render(React.createElement(mod.SignupForm, { onSubmit: () => {} }));
          const email = rtl.screen.getByLabelText('Email');
          rtl.fireEvent.change(email, { target: { value: 'ada' } });
          assert.equal(rtl.screen.queryByRole('alert'), null, 'do not show errors while the user is still typing');
          rtl.fireEvent.blur(email);
          assert.equal(rtl.screen.getByRole('alert').textContent, 'Enter a valid email');
          assert.equal(email.getAttribute('aria-invalid'), 'true');
        `,
      },
      {
        name: 'fixing the field removes its error',
        code: `
          rtl.render(React.createElement(mod.SignupForm, { onSubmit: () => {} }));
          const pw = rtl.screen.getByLabelText('Password');
          rtl.fireEvent.change(pw, { target: { value: 'short' } });
          rtl.fireEvent.blur(pw);
          assert.equal(rtl.screen.getByRole('alert').textContent, 'At least 8 characters');
          rtl.fireEvent.change(pw, { target: { value: 'short and long' } });
          assert.equal(rtl.screen.queryByRole('alert'), null);
          assert.notEqual(pw.getAttribute('aria-invalid'), 'true');
        `,
      },
      {
        name: 'submitting calls onSubmit with the typed values',
        code: `
          const sent = [];
          rtl.render(React.createElement(mod.SignupForm, { onSubmit: (v) => sent.push(v) }));
          rtl.fireEvent.change(rtl.screen.getByLabelText('Email'), { target: { value: 'ada@example.com' } });
          rtl.fireEvent.change(rtl.screen.getByLabelText('Password'), { target: { value: 'correct horse' } });
          rtl.fireEvent.click(rtl.screen.getByRole('button', { name: 'Create account' }));
          assert.deepStrictEqual(sent, [{ email: 'ada@example.com', password: 'correct horse' }]);
        `,
      },
    ],
    hints: [
      'Keep `values` and `touched` in state; compute `errors` from `values` on every render instead of storing them.',
      'A field shows its error when `touched[field]` is true and `errors[field]` exists. `onBlur` sets `touched`.',
      'Call `e.preventDefault()` in the form\'s `onSubmit` handler, typed `FormEvent<HTMLFormElement>`.',
    ],
    explanation:
      'The form keeps only what the user did (values and which fields they left) and derives errors and the disabled state from it, so they never disagree. Showing an error only after blur avoids shouting at someone who has typed one letter. `keyof SignupValues` keeps the field names in the handlers, the touched map and the error map in step, and the typed `onSubmit` prop tells the parent exactly what it receives.',
  }),
];

export const checked = {
  'typing-props': typingProps,
  'children-and-composition': childrenComposition,
  'events-and-handlers': eventsHandlers,
  'generic-components': genericComponents,
  'typed-hooks-logic': typedHooksLogic,
  'typed-reducers': typedReducers,
  'api-data-types': apiDataTypes,
  'forms-typed': formsTyped,
};
