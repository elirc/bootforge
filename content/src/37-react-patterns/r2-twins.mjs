// Typed twins (round 2, agent c06; rv-reinforce-a row 14): TSX versions of three of this course's component items.
// Each retrieves a react-ts idea, so course 14 comes back after it ends. Optional items, graded in jsdom with
// Testing Library like the JSX originals, plus type tests.
import { componentEx, retrieve, code } from '../_lib.mjs';
import { need } from './real.mjs';

const NO_ANY = 'Do not use `any` or `as`.';

const listTwin = retrieve('react-ts/typed-logic/hook-logic-is-pure', componentEx({
  slug: 'use-list-state-typed',
  title: 'Typed twin: useListState<T> over a pure reducer',
  language: 'tsx',
  difficulty: 2,
  skills: ['generics', 'reducers'],
  forbid: ['any', 'as'],
  prompt: code`
    The typed version of \`useList\`. Write the logic as a typed pure function and keep the hook thin (course 14):

    - \`export type ListAction<T>\`: \`{ type: 'add'; item: T }\`, \`{ type: 'remove'; id: string }\` or
      \`{ type: 'update'; id: string; patch: Partial<T> }\`.
    - \`export function listReducer<T extends { id: string }>(items: T[], action: ListAction<T>): T[]\`: add appends,
      remove drops the id, update merges the patch into the matching item. Never mutate \`items\`.
    - \`export function useListState<T extends { id: string }>(initial: T[])\`: \`useReducer\` over \`listReducer\`,
      returning \`{ items, add(item), remove(id), update(id, patch) }\`.
    - \`export function TaskEditor({ initial }: { initial: { id: string; title: string; done: boolean }[] })\`: a list
      of \`<li>\` with each title and a button \`'Done ' + title\` that updates \`done: true\` (shown as \` ✓\`), plus a
      button **Add task** that adds \`{ id: 't' + (items.length + 1), title: 'New task', done: false }\`.

    ${NO_ANY}
  `,
  starter: code`
    import { useReducer } from 'react';

    // your code here: ListAction<T>, listReducer, useListState

    export function TaskEditor({ initial }: { initial: { id: string; title: string; done: boolean }[] }) {
      return <ul />;
    }
  `,
  solution: code`
    import { useReducer } from 'react';

    export type ListAction<T> =
      | { type: 'add'; item: T }
      | { type: 'remove'; id: string }
      | { type: 'update'; id: string; patch: Partial<T> };

    export function listReducer<T extends { id: string }>(items: T[], action: ListAction<T>): T[] {
      switch (action.type) {
        case 'add':
          return [...items, action.item];
        case 'remove':
          return items.filter((item) => item.id !== action.id);
        case 'update':
          return items.map((item) => (item.id === action.id ? { ...item, ...action.patch } : item));
      }
    }

    export function useListState<T extends { id: string }>(initial: T[]) {
      const [items, dispatch] = useReducer((state: T[], action: ListAction<T>) => listReducer(state, action), initial);
      return {
        items,
        add: (item: T) => dispatch({ type: 'add', item }),
        remove: (id: string) => dispatch({ type: 'remove', id }),
        update: (id: string, patch: Partial<T>) => dispatch({ type: 'update', id, patch }),
      };
    }

    export function TaskEditor({ initial }: { initial: { id: string; title: string; done: boolean }[] }) {
      const list = useListState(initial);
      return (
        <div>
          <ul>
            {list.items.map((t) => (
              <li key={t.id}>
                {t.title}
                {t.done ? ' ✓' : ''} <button onClick={() => list.update(t.id, { done: true })}>{'Done ' + t.title}</button>
              </li>
            ))}
          </ul>
          <button onClick={() => list.add({ id: 't' + (list.items.length + 1), title: 'New task', done: false })}>Add task</button>
        </div>
      );
    }
  `,
  tests: [
    {
      name: 'listReducer adds, removes and updates without mutating',
      code: `assert.equal(typeof mod.listReducer, 'function', 'export listReducer');\nconst items = Object.freeze([Object.freeze({ id: 'a', title: 'A', done: false }), Object.freeze({ id: 'b', title: 'B', done: false })]);\nassert.deepStrictEqual(mod.listReducer(items, { type: 'add', item: { id: 'c', title: 'C', done: false } }).map((t) => t.id), ['a', 'b', 'c']);\nassert.deepStrictEqual(mod.listReducer(items, { type: 'remove', id: 'a' }).map((t) => t.id), ['b']);\nconst updated = mod.listReducer(items, { type: 'update', id: 'b', patch: { done: true } });\nassert.deepStrictEqual(updated[1], { id: 'b', title: 'B', done: true });\nassert.strictEqual(updated[0], items[0], 'unchanged items keep their identity');`,
    },
    {
      name: 'TaskEditor marks a task done and adds a task',
      code: need('TaskEditor') + `rtl.render(h(mod.TaskEditor, { initial: [{ id: 't1', title: 'Write', done: false }] }));\nawait user.click(rtl.screen.getByRole('button', { name: 'Done Write' }));\nassert.ok(rtl.screen.getByText((text) => text.startsWith('Write ✓')));\nawait user.click(rtl.screen.getByRole('button', { name: 'Add task' }));\nassert.equal(rtl.screen.getAllByRole('listitem').length, 2);\nassert.ok(rtl.screen.getByRole('button', { name: 'Done New task' }));`,
    },
  ],
  typeTests: code`
    type Task = { id: string; title: string; done: boolean };
    // test: an update patch is checked against the item type
    const ok = mod.listReducer<Task>([], { type: 'update', id: 'a', patch: { done: true } });
    // @ts-expect-error 'priority' is not a field of Task
    mod.listReducer<Task>([], { type: 'update', id: 'a', patch: { priority: 1 } });

    // test: items without an id are rejected
    // @ts-expect-error T must have an id
    mod.listReducer([{ title: 'x' }], { type: 'remove', id: 'x' });
  `,
  previewEntry: `<mod.TaskEditor initial={[{ id: 't1', title: 'Write', done: false }]} />`,
  hints: [
    'Put the generic on the reducer: `listReducer<T extends { id: string }>(items: T[], action: ListAction<T>): T[]`.',
    'A `switch` over `action.type` narrows each case, so `action.patch` is only available in `update`.',
    'The hook is a few lines: `useReducer` plus three small functions that dispatch.',
  ],
  explanation:
    'The reducer carries all the logic and all the types: it is pure, generic over any item with an id, and testable with plain arrays. The hook only connects it to React. That is the course 14 pattern, reused for a component API in this course.',
}));

const tabsTwin = retrieve('react-ts/typed-components/children-as-reactnode', componentEx({
  slug: 'tabs-typed-context',
  title: 'Typed twin: compound Tabs with a typed context',
  language: 'tsx',
  difficulty: 2,
  skills: ['react-rendering', 'generics'],
  forbid: ['any', 'as', 'non-null'],
  prompt: code`
    The typed version of the compound tabs. Type it so the compiler checks how the parts are used (course 14):

    - \`Tabs({ defaultValue, children }: { defaultValue: string; children: ReactNode })\` owns the selected value and
      provides \`{ value, select }\` through a context created with \`createContext<TabsState | null>(null)\`.
    - \`useTabs()\` returns \`TabsState\` (never null): it throws \`Tab parts must be used inside <Tabs>\` when there is
      no provider, so callers never need \`!\` or optional chaining.
    - \`Tab({ value, children })\`: \`<button role="tab" aria-selected={...}>\`, selects on click.
      \`TabPanel({ value, children })\`: renders \`<div role="tabpanel">\` only when selected.

    ${NO_ANY} No \`!\` either: narrow the null away in \`useTabs\`.
  `,
  starter: code`
    import { createContext, useContext, useState } from 'react';
    import type { ReactNode } from 'react';

    // your code here
  `,
  solution: code`
    import { createContext, useContext, useState } from 'react';
    import type { ReactNode } from 'react';

    type TabsState = { value: string; select: (value: string) => void };
    const TabsContext = createContext<TabsState | null>(null);

    export function useTabs(): TabsState {
      const tabs = useContext(TabsContext);
      if (tabs === null) throw new Error('Tab parts must be used inside <Tabs>');
      return tabs;
    }

    export function Tabs({ defaultValue, children }: { defaultValue: string; children: ReactNode }) {
      const [value, select] = useState(defaultValue);
      return <TabsContext.Provider value={{ value, select }}>{children}</TabsContext.Provider>;
    }

    export function Tab({ value, children }: { value: string; children: ReactNode }) {
      const tabs = useTabs();
      return (
        <button role="tab" aria-selected={tabs.value === value} onClick={() => tabs.select(value)}>
          {children}
        </button>
      );
    }

    export function TabPanel({ value, children }: { value: string; children: ReactNode }) {
      const tabs = useTabs();
      if (tabs.value !== value) return null;
      return <div role="tabpanel">{children}</div>;
    }
  `,
  tests: [
    {
      name: 'selects tabs and shows only the selected panel',
      code: need('Tabs') + `rtl.render(h(mod.Tabs, { defaultValue: 'a' }, h(mod.Tab, { value: 'a' }, 'Alpha'), h(mod.Tab, { value: 'b' }, 'Beta'), h(mod.TabPanel, { value: 'a' }, 'Panel A'), h(mod.TabPanel, { value: 'b' }, 'Panel B')));\nassert.equal(rtl.screen.getByRole('tabpanel').textContent, 'Panel A');\nawait user.click(rtl.screen.getByRole('tab', { name: 'Beta' }));\nassert.equal(rtl.screen.getByRole('tabpanel').textContent, 'Panel B');\nassert.equal(rtl.screen.getByRole('tab', { name: 'Beta' }).getAttribute('aria-selected'), 'true');`,
    },
    {
      name: 'a part outside Tabs throws a helpful error',
      code: need('Tab') + `const saved = console.error; console.error = () => {};\ntry { assert.throws(() => rtl.render(h(mod.Tab, { value: 'x' }, 'X')), /inside <Tabs>/); } finally { console.error = saved; }`,
    },
  ],
  typeTests: code`
    import type { ReactNode } from 'react';
    // test: text, elements and lists are valid children
    const a = <mod.Tabs defaultValue="a">Some text</mod.Tabs>;
    const b = <mod.Tabs defaultValue="a">{[<mod.Tab key="a" value="a">A</mod.Tab>, null]}</mod.Tabs>;

    // test: defaultValue is required
    // @ts-expect-error defaultValue is missing
    const c = <mod.Tabs>Text</mod.Tabs>;

    // test: useTabs never returns null
    const state: Expect<Equal<ReturnType<typeof mod.useTabs>, { value: string; select: (value: string) => void }>> = true;
  `,
  previewEntry: `<mod.Tabs defaultValue="a"><mod.Tab value="a">Alpha</mod.Tab><mod.Tab value="b">Beta</mod.Tab><mod.TabPanel value="a">Panel A</mod.TabPanel><mod.TabPanel value="b">Panel B</mod.TabPanel></mod.Tabs>`,
  hints: [
    '`children: ReactNode` accepts text, elements, arrays and null.',
    'Create the context with `createContext<TabsState | null>(null)` and narrow in `useTabs` with `if (tabs === null) throw ...`.',
    'After the throw, TypeScript knows `tabs` is `TabsState`, so the parts need no `!`.',
  ],
  explanation:
    'Two types do most of the work: `ReactNode` for the slots, and a context that is nullable at creation and narrowed once in `useTabs`. Every part then reads a non-null state, and a part outside `Tabs` fails loudly instead of rendering nothing.',
}));

const toggleTwin = retrieve('react-ts/typed-components/typed-props', componentEx({
  slug: 'toggle-props-union',
  title: 'Typed twin: controlled or uncontrolled, by type',
  language: 'tsx',
  difficulty: 2,
  skills: ['discriminated-unions', 'react-rendering'],
  forbid: ['any', 'as'],
  prompt: code`
    The typed version of \`Toggle\`. Let the props type rule out the broken combinations (course 14):

    \`\`\`ts
    export type ToggleProps = { label: string } & (
      | { on: boolean; onChange: (next: boolean) => void; defaultOn?: never }   // controlled
      | { on?: undefined; defaultOn?: boolean; onChange?: (next: boolean) => void } // uncontrolled
    );
    \`\`\`

    Export that type and \`Toggle(props: ToggleProps)\`: a \`<button role="switch" aria-checked={...}>{label}</button>\`.
    Controlled: shows \`on\` and only calls \`onChange(next)\`. Uncontrolled: keeps its own state from \`defaultOn\`
    (default false) and calls \`onChange(next)\` if given. ${NO_ANY}
  `,
  starter: code`
    import { useState } from 'react';

    // your code here: ToggleProps and Toggle
  `,
  solution: code`
    import { useState } from 'react';

    export type ToggleProps = { label: string } & (
      | { on: boolean; onChange: (next: boolean) => void; defaultOn?: never }
      | { on?: undefined; defaultOn?: boolean; onChange?: (next: boolean) => void }
    );

    export function Toggle(props: ToggleProps) {
      const [inner, setInner] = useState(props.defaultOn ?? false);
      const controlled = props.on !== undefined;
      const value = props.on !== undefined ? props.on : inner;
      function flip() {
        const next = !value;
        if (!controlled) setInner(next);
        props.onChange?.(next);
      }
      return (
        <button role="switch" aria-checked={value} onClick={flip}>
          {props.label}
        </button>
      );
    }
  `,
  tests: [
    {
      name: 'uncontrolled: starts from defaultOn and flips itself',
      code: need('Toggle') + `const seen = [];\nrtl.render(h(mod.Toggle, { label: 'Wi-Fi', defaultOn: true, onChange: (v) => seen.push(v) }));\nconst sw = rtl.screen.getByRole('switch', { name: 'Wi-Fi' });\nassert.equal(sw.getAttribute('aria-checked'), 'true');\nawait user.click(sw);\nassert.equal(sw.getAttribute('aria-checked'), 'false');\nassert.deepStrictEqual(seen, [false]);`,
    },
    {
      name: 'controlled: a click asks the parent and does not change by itself',
      code: need('Toggle') + `const seen = [];\nrtl.render(h(mod.Toggle, { label: 'Wi-Fi', on: false, onChange: (v) => seen.push(v) }));\nconst sw = rtl.screen.getByRole('switch', { name: 'Wi-Fi' });\nawait user.click(sw);\nassert.equal(sw.getAttribute('aria-checked'), 'false');\nassert.deepStrictEqual(seen, [true]);`,
    },
  ],
  typeTests: code`
    // test: both modes compile
    const a = <mod.Toggle label="A" defaultOn />;
    const b = <mod.Toggle label="B" on={true} onChange={() => {}} />;

    // test: controlled without onChange does not compile
    // @ts-expect-error a controlled toggle needs onChange
    const c = <mod.Toggle label="C" on={true} />;

    // test: on and defaultOn together do not compile
    // @ts-expect-error pick one mode
    const d = <mod.Toggle label="D" on={false} onChange={() => {}} defaultOn />;
  `,
  previewEntry: '<mod.Toggle label="Wi-Fi" defaultOn />',
  hints: [
    'Keep `props` whole instead of destructuring, so the union stays intact.',
    '`props.on !== undefined` tells the modes apart at runtime; the type has already ruled out the mixed cases.',
  ],
  explanation:
    'The runtime check is the same as in the JSX version; the difference is that the type makes the two mistakes from this lesson (controlled with no way to change, and both modes at once) compile errors at the call site.',
}));

export const TWINS = {
  'custom-hooks': [listTwin],
  'compound-components': [tabsTwin],
  'controlled-uncontrolled': [toggleTwin],
};
