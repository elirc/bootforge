// Refs and focus (round 2, agent c06; rv-reinforce-a gap 8): useRef as a box that survives renders, DOM refs,
// moving focus after a submit or a delete, and ref as a prop in React 19 (a concept: the grader runs React 18).
import { lesson, quiz, componentEx, writtenEx, code } from '../_lib.mjs';

/** First lines of every test: the export exists, plus shorthands. */
const need = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a component named ${name}');\nconst h = React.createElement;\n// Fast settings: no delay between keystrokes, no pointer-events CSS walk.\nconst user = rtl.userEvent.setup({ delay: null, pointerEventsCheck: 0 });\n`;
const needAny = (name) => `assert.ok(mod.${name}, 'export a component named ${name}');\nconst h = React.createElement;\nconst user = rtl.userEvent.setup({ delay: null, pointerEventsCheck: 0 });\n`;

const TASKS = `Object.freeze([{ id: 'a', title: 'Milk' }, { id: 'b', title: 'Bread' }, { id: 'c', title: 'Eggs' }].map((t) => Object.freeze(t)))`;

export default lesson(
  'refs-and-focus',
  'Refs and Focus',
  `
## A box that survives renders

\`useRef(initial)\` returns the same object on every render: \`{ current: initial }\`. You may read and write
\`ref.current\` freely, and **changing it does not re-render**. That makes a ref the right home for two kinds of
values:

1. **A DOM node.** \`<input ref={inputRef} />\` makes React put the input element into \`inputRef.current\` after it
   is committed to the page (and \`null\` when it is removed). Then \`inputRef.current.focus()\` works.
2. **A value the screen does not show**: a timer id, the previous value of a prop, "which row should get focus after
   this update". State would cause a useless re-render; a plain variable would be lost on the next render.

\`\`\`jsx
function AddTask({ onAdd }) {
  const [title, setTitle] = useState('');
  const inputRef = useRef(null);
  function handleSubmit(event) {
    event.preventDefault();
    if (title.trim()) onAdd(title.trim());
    setTitle('');
    inputRef.current.focus();      // the input exists already: focus it right here, in the handler
  }
  return (
    <form onSubmit={handleSubmit}>
      <label>New task <input ref={inputRef} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <button>Add</button>
    </form>
  );
}
\`\`\`

The rule of thumb: **if the value changes what is on screen, it is state; otherwise it can be a ref.** And because a
DOM ref is only filled in after the commit, **read refs in event handlers and effects, never during render**.

## Moving focus on purpose

Clicking "Add" moves keyboard focus to the button. Deleting a row removes the button that had focus, and the browser
drops focus onto \`<body>\`: a keyboard or screen-reader user is thrown back to the top of the page. So after a change,
put focus somewhere sensible:

- **after a submit**: back into the input, ready for the next entry;
- **after a delete**: on the row that took the deleted row's place, else the previous row, else a heading of the list
  (give it \`tabIndex={-1}\` so it can take focus without joining the Tab order).

The element you want may only exist **after** the next render. Remember the target in a ref, update state, and focus
in an effect:

\`\`\`jsx
const buttons = useRef(new Map());          // id -> button element, kept by a ref callback
const pendingFocus = useRef(null);
useEffect(() => {
  if (pendingFocus.current === null) return;
  buttons.current.get(pendingFocus.current)?.focus();
  pendingFocus.current = null;
});
// <button ref={(node) => node ? buttons.current.set(t.id, node) : buttons.current.delete(t.id)} ...>
\`\`\`

A **ref callback** (a function passed as \`ref\`) is called with the node when it mounts and with \`null\` when it
unmounts, which is how one ref can track a whole list of elements.

## Passing a ref to your own component

A parent sometimes needs the DOM node inside a child, for example to focus a \`TextInput\` that wraps an \`<input>\`. In
**React 18** (the version these exercises run), \`ref\` is not a normal prop, so the child opts in with \`forwardRef\`:

\`\`\`jsx
const TextInput = forwardRef(function TextInput({ label, ...rest }, ref) {
  return <label>{label} <input ref={ref} {...rest} /></label>;
});
\`\`\`

In **React 19**, \`ref\` is an ordinary prop for function components: \`function TextInput({ label, ref, ...rest })\`
works and \`forwardRef\` becomes unnecessary. React 19 ref callbacks may also return a cleanup function. Both are
concepts here; the "React 19 actions" lesson comes back to them.

### Common mistakes

- Keeping something the screen shows in a ref: it changes, but nothing re-renders.
- Reading \`ref.current\` during render (it is \`null\` on the first render, and stale later).
- Losing focus after a delete, or sprinkling \`autoFocus\` everywhere instead of moving focus on purpose.
- Focusing an element in the same handler that creates it: it is not on the page until React re-renders.
`,
  [
    quiz({
      slug: 'quiz-ref-no-render',
      title: 'Change a ref in a click handler',
      prompt: 'A component shows `<p>{clicks.current}</p>`, where `clicks = useRef(0)`, and a button runs `clicks.current += 1`. What happens after three clicks, if nothing else re-renders the component?',
      options: [
        'The paragraph shows 3, because React tracks writes to `ref.current`',
        'It still shows 0: `clicks.current` is 3, but a ref change never re-renders',
        'The paragraph shows 1, because each render resets the ref to its initial value',
        'React throws, because `ref.current` is read-only outside effects',
      ],
      answer: 1,
      skills: ['react-rendering'],
      hints: ['What makes React render a component again?'],
      explanation:
        'A ref is a plain mutable box: the value really is 3, but React does not know it changed, so the old output stays. Only state updates (or a parent re-render) cause a render. A value the screen shows belongs in state.',
    }),
    quiz({
      slug: 'quiz-ref-during-render',
      title: 'Where to read a DOM ref',
      prompt: 'Where can a component safely call `inputRef.current.focus()`, given `<input ref={inputRef} />`?',
      options: [
        'In the component body during render, right after `useRef`',
        'In the initial value: `useRef(document.querySelector("input"))`',
        'In an event handler or an effect, after React attached the node',
        'Only in a class component, because function components have no DOM',
      ],
      answer: 2,
      skills: ['react-rendering'],
      hints: ['When is `inputRef.current` first set?'],
      explanation:
        'React fills `inputRef.current` during the commit, after rendering. During the first render it is still `null`, so focusing there throws. Handlers run after the commit, and effects run after it too, so both see the node.',
    }),
    quiz({
      slug: 'quiz-focus-after-delete',
      title: 'Focus after deleting a row',
      prompt: 'A keyboard user presses the "Delete" button of the second of three rows. The row disappears. Where should focus go?',
      options: [
        'To the "Delete" button of the row that took its place (the old third row)',
        'Nowhere: the browser keeps focus on the removed button until the next Tab',
        'To the first focusable element on the page, so the user can start over',
        'To a confirmation toast, which then closes itself after two seconds',
      ],
      answer: 0,
      skills: ['accessibility'],
      hints: ['Where was the user working, and what is left there?'],
      explanation:
        'When the focused element is removed, browsers drop focus onto `<body>`, which sends a keyboard or screen-reader user to the top of the page. Keep them where they were: the next row, else the previous row, else the list heading. A toast that steals focus and vanishes leaves them lost again.',
    }),
    quiz({
      slug: 'quiz-forward-ref-18',
      title: 'A ref to an input inside your component (React 18)',
      prompt: 'In React 18, a parent renders `<TextInput ref={searchRef} label="Search" />` and later calls `searchRef.current.focus()`. Which `TextInput` makes that work?',
      options: [
        '`function TextInput({ label, ref }) { return <input ref={ref} aria-label={label} />; }`',
        '`const TextInput = forwardRef(({ label }, ref) => <input ref={ref} aria-label={label} />);`',
        '`function TextInput({ label }) { const ref = useRef(null); return <input ref={ref} aria-label={label} />; }`',
        '`function TextInput({ label, inputRef = useRef(null) }) { return <input ref={inputRef} aria-label={label} />; }`',
      ],
      answer: 1,
      skills: ['react-rendering'],
      hints: ['In React 18, is `ref` passed to a function component as a prop?'],
      explanation:
        'React 18 strips `ref` from props, so reading it as a prop gives `undefined`; that version is the React 19 style. A ref created inside the child is invisible to the parent, and a hook in a default parameter breaks the rules of hooks. `forwardRef` hands the parent\'s ref to the child as a second argument.',
    }),
    componentEx({
      slug: 'add-task-refocus',
      title: 'Add a task and keep typing',
      tier: 'core',
      difficulty: 2,
      skills: ['react-rendering', 'accessibility'],
      prompt: code`
        Export \`AddTask({ onAdd })\`: a \`<form>\` with an input labelled **New task** and a button **Add**.

        On submit (click or Enter):

        - when the trimmed text is not empty, call \`onAdd(trimmedText)\`;
        - clear the input;
        - **move focus back to the input**, even when the text was blank, so a keyboard user can type the next task
          right away.

        Do not reload the page. The tests click the button (which moves focus to it) and check
        \`document.activeElement\`.
      `,
      starter: code`
        import { useState } from 'react';

        export function AddTask({ onAdd }) {
          const [title, setTitle] = useState('');
          function handleSubmit(event) {
            event.preventDefault();
            // your code here
          }
          return (
            <form onSubmit={handleSubmit}>
              <label>
                New task <input value={title} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <button>Add</button>
            </form>
          );
        }
      `,
      solution: code`
        import { useRef, useState } from 'react';

        export function AddTask({ onAdd }) {
          const [title, setTitle] = useState('');
          const inputRef = useRef(null);
          function handleSubmit(event) {
            event.preventDefault();
            const text = title.trim();
            if (text) onAdd(text);
            setTitle('');
            inputRef.current.focus();
          }
          return (
            <form onSubmit={handleSubmit}>
              <label>
                New task <input ref={inputRef} value={title} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <button>Add</button>
            </form>
          );
        }
      `,
      tests: [
        {
          name: 'Add calls onAdd with the trimmed text and clears the input',
          code: need('AddTask') + code`
            const added = [];
            rtl.render(h(mod.AddTask, { onAdd: (t) => added.push(t) }));
            const input = rtl.screen.getByLabelText('New task');
            await user.type(input, '  Buy milk ');
            await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add' }));
            assert.deepStrictEqual(added, ['Buy milk']);
            assert.equal(input.value, '');
          `,
        },
        {
          name: 'after clicking Add, focus is back in the input',
          code: need('AddTask') + code`
            rtl.render(h(mod.AddTask, { onAdd: () => {} }));
            const input = rtl.screen.getByLabelText('New task');
            await user.type(input, 'Bread');
            await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add' }));
            assert.equal(document.activeElement, input, 'focus should return to the New task input');
            await user.keyboard('Eggs{Enter}');
            assert.equal(document.activeElement, input);
            assert.equal(input.value, '');
          `,
        },
        {
          name: 'a blank submit adds nothing but still refocuses the input',
          code: need('AddTask') + code`
            const added = [];
            rtl.render(h(mod.AddTask, { onAdd: (t) => added.push(t) }));
            const input = rtl.screen.getByLabelText('New task');
            await user.type(input, '   ');
            await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add' }));
            assert.deepStrictEqual(added, []);
            assert.equal(document.activeElement, input);
          `,
        },
        {
          name: 'Enter submits once per press',
          code: need('AddTask') + code`
            const added = [];
            rtl.render(h(mod.AddTask, { onAdd: (t) => added.push(t) }));
            await user.type(rtl.screen.getByLabelText('New task'), 'One{Enter}Two{Enter}');
            assert.deepStrictEqual(added, ['One', 'Two']);
          `,
        },
      ],
      previewEntry: '<mod.AddTask onAdd={(t) => console.log("added", t)} />',
      hints: [
        'Create `const inputRef = useRef(null)` and pass it as `ref={inputRef}` on the input.',
        'The input already exists when the handler runs, so `inputRef.current.focus()` can go right in the handler.',
        'Trim once, call `onAdd` only for non-empty text, and always clear and refocus.',
      ],
      explanation:
        'The ref gives the handler the real input element. Focusing in the handler is fine here because the input is already on the page; only the text changes. The tests use `document.activeElement`, which is exactly what a keyboard user experiences: where the next keystroke goes.',
    }),
    componentEx({
      slug: 'delete-moves-focus',
      title: 'Delete a row without losing focus',
      tier: 'core',
      difficulty: 2,
      skills: ['react-rendering', 'accessibility'],
      prompt: code`
        Export \`TaskList({ initial })\` (\`initial\` is a frozen array of \`{ id, title }\`). Render:

        - \`<h2 tabIndex={-1}>Tasks</h2>\`,
        - a \`<ul>\` with one \`<li>\` per task: the title and a button with the accessible name \`'Delete ' + title\`
          (for example \`<button aria-label="Delete Milk">Delete</button>\`) that removes that task.

        After a delete, move focus to:

        1. the **Delete** button of the task that now sits where the deleted one was (the next task), else
        2. the **Delete** button of the previous task, else (the list is now empty)
        3. the **Tasks** heading.

        The tests click the buttons and check \`document.activeElement\`.
      `,
      starter: code`
        import { useState } from 'react';

        export function TaskList({ initial }) {
          const [tasks, setTasks] = useState(initial);
          function remove(id) {
            setTasks(tasks.filter((t) => t.id !== id));
          }
          return (
            <section>
              <h2 tabIndex={-1}>Tasks</h2>
              <ul>
                {tasks.map((t) => (
                  <li key={t.id}>
                    {t.title} <button aria-label={'Delete ' + t.title} onClick={() => remove(t.id)}>Delete</button>
                  </li>
                ))}
              </ul>
            </section>
          );
        }
      `,
      solution: code`
        import { useEffect, useRef, useState } from 'react';

        export function TaskList({ initial }) {
          const [tasks, setTasks] = useState(initial);
          const buttons = useRef(new Map());
          const heading = useRef(null);
          const pendingFocus = useRef(null);

          useEffect(() => {
            const target = pendingFocus.current;
            if (target === null) return;
            pendingFocus.current = null;
            if (target === 'heading') heading.current.focus();
            else buttons.current.get(target)?.focus();
          });

          function remove(id) {
            const index = tasks.findIndex((t) => t.id === id);
            const next = tasks.filter((t) => t.id !== id);
            const neighbour = next[index] ?? next[index - 1];
            pendingFocus.current = neighbour ? neighbour.id : 'heading';
            setTasks(next);
          }

          return (
            <section>
              <h2 tabIndex={-1} ref={heading}>Tasks</h2>
              <ul>
                {tasks.map((t) => (
                  <li key={t.id}>
                    {t.title}{' '}
                    <button
                      aria-label={'Delete ' + t.title}
                      ref={(node) => {
                        if (node) buttons.current.set(t.id, node);
                        else buttons.current.delete(t.id);
                      }}
                      onClick={() => remove(t.id)}
                    >
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        }
      `,
      tests: [
        {
          name: 'deleting a middle row focuses the next row',
          code: need('TaskList') + `const initial = ${TASKS};\n` + code`
            rtl.render(h(mod.TaskList, { initial }));
            await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Delete Bread' }));
            assert.equal(rtl.screen.queryByText('Bread'), null, 'Bread should be gone');
            assert.equal(document.activeElement, rtl.screen.getByRole('button', { hidden: true, name: 'Delete Eggs' }));
          `,
        },
        {
          name: 'deleting the last row focuses the previous row',
          code: need('TaskList') + `const initial = ${TASKS};\n` + code`
            rtl.render(h(mod.TaskList, { initial }));
            await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Delete Eggs' }));
            assert.equal(document.activeElement, rtl.screen.getByRole('button', { hidden: true, name: 'Delete Bread' }));
          `,
        },
        {
          name: 'deleting the first row focuses the new first row',
          code: need('TaskList') + `const initial = ${TASKS};\n` + code`
            rtl.render(h(mod.TaskList, { initial }));
            await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Delete Milk' }));
            assert.equal(document.activeElement, rtl.screen.getByRole('button', { hidden: true, name: 'Delete Bread' }));
          `,
        },
        {
          name: 'emptying the list focuses the heading',
          code: need('TaskList') + `const initial = ${TASKS};\n` + code`
            rtl.render(h(mod.TaskList, { initial }));
            for (const name of ['Delete Milk', 'Delete Bread', 'Delete Eggs']) {
              await user.click(rtl.screen.getByRole('button', { hidden: true, name }));
            }
            assert.equal(rtl.screen.queryAllByRole('listitem', { hidden: true }).length, 0);
            assert.equal(document.activeElement, rtl.screen.getByRole('heading', { hidden: true, name: 'Tasks' }));
          `,
        },
        {
          name: 'the Tab order is unchanged: the heading is not tabbable',
          code: need('TaskList') + `const initial = ${TASKS};\n` + code`
            rtl.render(h(mod.TaskList, { initial }));
            assert.equal(rtl.screen.getByRole('heading', { hidden: true, name: 'Tasks' }).getAttribute('tabindex'), '-1');
          `,
        },
      ],
      previewEntry: `<mod.TaskList initial={[{ id: 'a', title: 'Milk' }, { id: 'b', title: 'Bread' }, { id: 'c', title: 'Eggs' }]} />`,
      hints: [
        'The button you want to focus may be re-rendered by the delete, so focus it in an effect, after React has updated the page.',
        'Keep a `Map` of id → button in a ref, filled by a ref callback: `ref={(node) => node ? map.set(id, node) : map.delete(id)}`.',
        'Before `setTasks`, work out the neighbour from the new array: `next[index] ?? next[index - 1]`, and remember its id (or "heading") in another ref.',
      ],
      explanation:
        'Two refs do the work: a map of the live button elements, and the id that should receive focus after the next render. The effect runs after React has committed the shorter list, so the neighbour\'s button is on the page. None of this is state, because none of it changes what is drawn.',
    }),
    componentEx({
      slug: 'forward-ref-input',
      title: 'Focus a child input from the parent (React 18)',
      difficulty: 2,
      skills: ['react-rendering'],
      prompt: code`
        Export two components:

        - \`TextInput\`: renders \`<label>{label} <input /></label>\` and passes any other props to the input. A parent
          must be able to give it a ref that ends up on the **input element**. This is React 18: use \`forwardRef\`.
        - \`SearchBar()\`: renders \`<TextInput label="Search" />\` and a button **Focus search** that focuses that input.
      `,
      starter: code`
        import { forwardRef, useRef } from 'react';

        export const TextInput = function TextInput({ label, ...rest }) {
          return <label>{label} <input {...rest} /></label>;
        };

        export function SearchBar() {
          return (
            <div>
              <TextInput label="Search" />
              <button>Focus search</button>
            </div>
          );
        }
      `,
      solution: code`
        import { forwardRef, useRef } from 'react';

        export const TextInput = forwardRef(function TextInput({ label, ...rest }, ref) {
          return <label>{label} <input ref={ref} {...rest} /></label>;
        });

        export function SearchBar() {
          const searchRef = useRef(null);
          return (
            <div>
              <TextInput label="Search" ref={searchRef} />
              <button onClick={() => searchRef.current.focus()}>Focus search</button>
            </div>
          );
        }
      `,
      tests: [
        {
          name: 'Focus search moves focus into the input',
          code: need('SearchBar') + code`
            rtl.render(h(mod.SearchBar));
            await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Focus search' }));
            assert.equal(document.activeElement, rtl.screen.getByLabelText('Search'));
          `,
        },
        {
          name: 'a ref passed to TextInput points at the input element',
          code: needAny('TextInput') + code`
            const ref = React.createRef();
            rtl.render(h(mod.TextInput, { label: 'Name', ref, placeholder: 'Ada' }));
            assert.ok(ref.current instanceof HTMLInputElement, 'ref.current should be the <input>');
            assert.equal(ref.current.getAttribute('placeholder'), 'Ada', 'other props reach the input');
          `,
        },
      ],
      previewEntry: '<mod.SearchBar />',
      hints: ['Wrap the function: `forwardRef(function TextInput({ label, ...rest }, ref) { ... })`.', 'The parent creates the ref with `useRef(null)` and passes it as `ref={...}`.'],
      explanation:
        'React 18 keeps `ref` out of props, so a component that should expose a DOM node opts in with `forwardRef` and receives the ref as a second argument. In React 19 you would write `function TextInput({ label, ref, ...rest })` instead; the parent code is the same.',
    }),
    writtenEx({
      slug: 'explain-ref-or-state',
      title: 'Explain it: ref or state?',
      difficulty: 2,
      tier: 'core',
      skills: ['react-rendering'],
      prompt: 'In 2–3 sentences, explain when a value belongs in a ref rather than in state, and why the delete exercise moves focus in an effect instead of during render.',
      rubric: [
        { id: 'no-render', label: 'Says changing a ref does not re-render, so a ref suits values the screen does not show (DOM nodes, timer ids, a pending focus target), while shown values are state.' },
        { id: 'after-commit', label: 'Explains that DOM refs are only set after React commits, so they are read in handlers or effects, not during render.' },
        { id: 'focus-why', label: 'Says focus must be moved on purpose because removing the focused button drops focus onto the page body.' },
      ],
      solution:
        'A ref survives renders but changing it does not re-render, so it holds things the screen does not show: DOM nodes, timer ids, which row gets focus next. Shown values are state. DOM refs are filled in after the commit, so the effect runs once the new list is on the page and can focus the neighbour.',
      hints: ['What does React do when `ref.current` changes?'],
      explanation:
        'State is for what you draw; refs are for what you need to reach. Focus is one of the few things React leaves to you, and losing it after a delete is a real accessibility bug.',
    }),
  ]
);
