// Real React component exercises for react-state (graded in jsdom with Testing Library).
// Two per lesson, author-marked core; the second builds on the first. The older plain-function
// exercises in each lesson stay as extra practice. Appended to their lessons by the course file.
// Time and data come in as props (an injected timer, an injected fetcher): no real timers or network.
import { componentEx, code } from '../_lib.mjs';

/** First line of every test: the export exists. */
const need = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a component named ${name}');\nconst h = React.createElement;\nconst absent = (el, msg) => assert.ok(el === null, msg || 'expected no matching element');\n// Fast settings: no delay between keystrokes, no pointer-events CSS walk; role queries skip the\n// visibility check (nothing in these components is hidden).\nconst user = rtl.userEvent.setup({ delay: null, pointerEventsCheck: 0 });\n`;

const core = (spec) => componentEx({ tier: 'core', difficulty: 2, ...spec });

// ---------------------------------------------------------------- usestate-semantics

const SCORE = code`
  import { useState } from 'react';

  export function Score() {
    const [score, setScore] = useState(0);
    function addOne() {
      setScore((s) => s + 1);
    }
    function addTwo() {
      addOne();
      addOne();
    }
    return (
      <div>
        <p>Score: {score}</p>
        <button onClick={addOne}>Add 1</button>
        <button onClick={addTwo}>Add 2</button>
      </div>
    );
  }
`;

const usestateSemantics = [
  core({
    slug: 'score-two-updates',
    title: 'Two updates in one handler',
    skills: ['state-management', 'closures'],
    prompt: code`
      The starter's **Add 2** button calls \`addOne()\` twice, but the score only goes up by one. Fix
      \`Score\` so that:

      - **Add 1** adds one,
      - **Add 2** adds two, and it still does so by calling \`addOne()\` twice (keep that structure: in real
        code the two calls often come from two different helpers).

      The score is shown as **Score: N**. The tests click with \`userEvent\` and read \`getByText('Score: 2')\`.
    `,
    starter: code`
      import { useState } from 'react';

      export function Score() {
        const [score, setScore] = useState(0);
        function addOne() {
          setScore(score + 1);
        }
        function addTwo() {
          addOne();
          addOne();
        }
        return (
          <div>
            <p>Score: {score}</p>
            <button onClick={addOne}>Add 1</button>
            <button onClick={addTwo}>Add 2</button>
          </div>
        );
      }
    `,
    solution: SCORE,
    tests: [
      {
        name: 'starts at 0 and Add 1 adds one',
        code: need('Score') + code`
          rtl.render(h(mod.Score));
          assert.ok(rtl.screen.getByText('Score: 0'));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add 1' }));
          assert.ok(rtl.screen.getByText('Score: 1'));
        `,
      },
      {
        name: 'Add 2 adds two',
        code: need('Score') + code`
          rtl.render(h(mod.Score));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add 2' }));
          assert.ok(rtl.screen.getByText('Score: 2'));
        `,
      },
      {
        name: 'clicks accumulate: Add 2, Add 2, Add 1 gives 5',
        code: need('Score') + code`
          rtl.render(h(mod.Score));
          const two = rtl.screen.getByRole('button', { hidden: true, name: 'Add 2' });
          await user.click(two);
          await user.click(two);
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add 1' }));
          assert.ok(rtl.screen.getByText('Score: 5'));
        `,
      },
    ],
    hints: [
      'During one click, `score` is a constant: both calls read the value from the render that created the handler.',
      'Pass the setter a function instead of a value. React queues it and calls it with the latest pending state.',
      'The shape is `setScore((s) => s + 1)`.',
    ],
    explanation: code`
      \`score\` inside a handler is the value from the render that created it, so \`setScore(score + 1)\`
      twice queues "set to 1" twice. A functional update, \`setScore((s) => s + 1)\`, queues a step instead
      of a value; React applies the queued steps in order, each one to the result of the previous, so two
      calls add two. The most common wrong approach is reading \`score\` again after the first call and
      expecting it to have changed: state updates are applied on the next render, not in the middle of the
      handler.
    `,
  }),
  core({
    slug: 'score-clicks-and-double',
    title: 'Ordered updates across two state values',
    skills: ['state-management'],
    prompt: code`
      Extend \`Score\` with a click counter and a **Double +1** button:

      - the paragraph now reads **Score: S after C clicks**, where C counts clicks on any button,
      - **Add 1** and **Add 2** work as before (Add 2 still calls \`addOne()\` twice, and counts as one click),
      - **Double +1** doubles the score and then adds one, as two separate queued updates in that order
        (from 2 it gives 5, from 0 it gives 1).

      The tests read \`getByText('Score: 5 after 2 clicks')\`.
    `,
    starter: SCORE,
    solution: code`
      import { useState } from 'react';

      export function Score() {
        const [score, setScore] = useState(0);
        const [clicks, setClicks] = useState(0);
        const click = () => setClicks((c) => c + 1);
        function addOne() {
          setScore((s) => s + 1);
        }
        function addTwo() {
          addOne();
          addOne();
          click();
        }
        function doublePlusOne() {
          setScore((s) => s * 2);
          setScore((s) => s + 1);
          click();
        }
        return (
          <div>
            <p>Score: {score} after {clicks} clicks</p>
            <button onClick={() => { addOne(); click(); }}>Add 1</button>
            <button onClick={addTwo}>Add 2</button>
            <button onClick={doublePlusOne}>Double +1</button>
          </div>
        );
      }
    `,
    tests: [
      {
        name: 'starts at Score: 0 after 0 clicks',
        code: need('Score') + code`
          rtl.render(h(mod.Score));
          assert.ok(rtl.screen.getByText('Score: 0 after 0 clicks'));
        `,
      },
      {
        name: 'Add 2 adds two and counts one click',
        code: need('Score') + code`
          rtl.render(h(mod.Score));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add 2' }));
          assert.ok(rtl.screen.getByText('Score: 2 after 1 clicks'));
        `,
      },
      {
        name: 'Double +1 applies both updates in order',
        code: need('Score') + code`
          rtl.render(h(mod.Score));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add 2' }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Double +1' }));
          assert.ok(rtl.screen.getByText('Score: 5 after 2 clicks'));
        `,
      },
      {
        name: 'Double +1 from zero gives 1, then Add 1 gives 2',
        code: need('Score') + code`
          rtl.render(h(mod.Score));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Double +1' }));
          assert.ok(rtl.screen.getByText('Score: 1 after 1 clicks'));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add 1' }));
          assert.ok(rtl.screen.getByText('Score: 2 after 2 clicks'));
        `,
      },
    ],
    hints: [
      'The click count is a second `useState`. Count once per button press, not once per `addOne` call.',
      'Each queued updater receives the result of the one before it, so order matters: double first, then add one.',
      '`setScore((s) => s * 2); setScore((s) => s + 1);` inside one handler gives `2 * s + 1`.',
    ],
    explanation: code`
      React batches every update made during one event and then renders once. Updaters for the same state run
      in the order they were queued, each on the previous result, so doubling then adding one turns 2 into 5.
      The click counter is separate state updated once per handler. The most common wrong approach is
      \`setScore(score * 2); setScore(score + 1);\`: both read the same render's \`score\`, the second
      replaces the first, and from 2 you get 3. Counting clicks inside \`addOne\` is the other slip: Add 2 then
      counts two clicks.
    `,
  }),
];

// ---------------------------------------------------------------- immutable-updates

const TODOS = `[{ id: 1, title: 'Milk', done: false }, { id: 2, title: 'Bread', done: false }, { id: 3, title: 'Eggs', done: true }]`;
const FROZEN = `const initial = Object.freeze(${TODOS}.map((t) => Object.freeze(t)));`;

const TODO_LIST = code`
  import { useState } from 'react';

  export function TodoList({ initial }) {
    const [todos, setTodos] = useState(initial);
    function toggle(id) {
      setTodos(todos.map((todo) => (todo.id === id ? { ...todo, done: !todo.done } : todo)));
    }
    const left = todos.filter((todo) => !todo.done).length;
    return (
      <div>
        <ul aria-label="Todos">
          {todos.map((todo) => (
            <li key={todo.id}>
              <label>
                <input type="checkbox" checked={todo.done} onChange={() => toggle(todo.id)} /> {todo.title}
              </label>
            </li>
          ))}
        </ul>
        <p>{left} left</p>
      </div>
    );
  }
`;

const immutableUpdates = [
  core({
    slug: 'todo-toggle-component',
    title: 'Toggle a todo without mutating it',
    skills: ['immutability'],
    prompt: code`
      Export \`TodoList({ initial })\`. It keeps the todos in state (starting from \`initial\`) and renders:

      - \`<ul aria-label="Todos">\` with one \`<li>\` per todo, each holding a checkbox labelled with the
        todo's title (\`<label><input type="checkbox" ... /> Milk</label>\`), checked when \`done\`,
      - a paragraph **N left** counting todos that are not done.

      Clicking a checkbox toggles that todo. The tests pass a **frozen** \`initial\` array of frozen objects,
      so changing a todo in place throws: build new objects and a new array. They use
      \`getByLabelText('Milk')\` and \`getByText('1 left')\`.
    `,
    starter: code`
      import { useState } from 'react';

      export function TodoList({ initial }) {
        const [todos, setTodos] = useState(initial);
        function toggle(id) {
          const todo = todos.find((t) => t.id === id);
          todo.done = !todo.done;
          setTodos(todos);
        }
        return (
          <ul aria-label="Todos">
            {todos.map((todo) => (
              <li key={todo.id}>
                <label>
                  <input type="checkbox" checked={todo.done} onChange={() => toggle(todo.id)} /> {todo.title}
                </label>
              </li>
            ))}
          </ul>
        );
      }
    `,
    solution: TODO_LIST,
    tests: [
      {
        name: 'renders a checkbox per todo and the remaining count',
        code: need('TodoList') + FROZEN + code`
          rtl.render(h(mod.TodoList, { initial }));
          assert.equal(rtl.screen.getByLabelText('Milk').checked, false);
          assert.equal(rtl.screen.getByLabelText('Eggs').checked, true);
          assert.ok(rtl.screen.getByText('2 left'));
        `,
      },
      {
        name: 'clicking a checkbox toggles that todo',
        code: need('TodoList') + FROZEN + code`
          rtl.render(h(mod.TodoList, { initial }));
          await user.click(rtl.screen.getByLabelText('Milk'));
          assert.equal(rtl.screen.getByLabelText('Milk').checked, true);
          assert.equal(rtl.screen.getByLabelText('Bread').checked, false);
          assert.ok(rtl.screen.getByText('1 left'));
        `,
      },
      {
        name: 'toggling twice and toggling a done todo both work',
        code: need('TodoList') + FROZEN + code`
          rtl.render(h(mod.TodoList, { initial }));
          const milk = () => rtl.screen.getByLabelText('Milk');
          await user.click(milk());
          await user.click(milk());
          assert.equal(milk().checked, false);
          await user.click(rtl.screen.getByLabelText('Eggs'));
          assert.ok(rtl.screen.getByText('3 left'));
        `,
      },
      {
        name: 'the initial prop is left untouched',
        code: need('TodoList') + code`
          const initial = ${TODOS};
          const before = JSON.stringify(initial);
          rtl.render(h(mod.TodoList, { initial }));
          await user.click(rtl.screen.getByLabelText('Bread'));
          assert.equal(JSON.stringify(initial), before, 'do not change the objects in initial');
        `,
      },
    ],
    previewEntry: `<mod.TodoList initial={${TODOS}} />`,
    hints: [
      'React compares the new state with the old by reference. Setting the same array, even after changing what is inside it, looks like "no change".',
      'Build a new array with `map`, and a new object for the one todo that changes.',
      '`todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t))`.',
    ],
    explanation: code`
      \`map\` returns a new array, and the spread makes a new object for the toggled todo while the others are
      reused as they are. React sees a new state reference, renders, and the checkbox follows \`done\`. The
      starter shows the most common wrong approach: it flips \`todo.done\` in place and calls
      \`setTodos(todos)\` with the same array. React compares with \`Object.is\`, sees no change and skips the
      render (and with frozen data the assignment throws). It also changes the parent's \`initial\` objects,
      which the parent never agreed to.
    `,
  }),
  core({
    slug: 'todo-remove-and-clear',
    title: 'Remove items and clear completed',
    skills: ['immutability'],
    prompt: code`
      Extend \`TodoList\`:

      - each \`<li>\` gets a button with the accessible name \`'Remove ' + title\` (for example
        \`<button aria-label="Remove Milk">x</button>\`) that removes that todo,
      - after the list, a **Clear completed** button removes every done todo,
      - toggling keeps working after removals (toggle by \`id\`, not by position),
      - **N left** still counts the todos that are not done.

      \`initial\` is still frozen. The tests use \`getByRole('button', { name: 'Remove Milk' })\`,
      \`getByRole('button', { name: 'Clear completed' })\` and the checkboxes.
    `,
    starter: TODO_LIST,
    solution: code`
      import { useState } from 'react';

      export function TodoList({ initial }) {
        const [todos, setTodos] = useState(initial);
        function toggle(id) {
          setTodos(todos.map((todo) => (todo.id === id ? { ...todo, done: !todo.done } : todo)));
        }
        function remove(id) {
          setTodos(todos.filter((todo) => todo.id !== id));
        }
        function clearCompleted() {
          setTodos(todos.filter((todo) => !todo.done));
        }
        const left = todos.filter((todo) => !todo.done).length;
        return (
          <div>
            <ul aria-label="Todos">
              {todos.map((todo) => (
                <li key={todo.id}>
                  <label>
                    <input type="checkbox" checked={todo.done} onChange={() => toggle(todo.id)} /> {todo.title}
                  </label>
                  <button aria-label={'Remove ' + todo.title} onClick={() => remove(todo.id)}>x</button>
                </li>
              ))}
            </ul>
            <p>{left} left</p>
            <button onClick={clearCompleted}>Clear completed</button>
          </div>
        );
      }
    `,
    tests: [
      {
        name: 'Remove deletes only that todo',
        code: need('TodoList') + FROZEN + code`
          rtl.render(h(mod.TodoList, { initial }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Remove Bread' }));
          const names = rtl.screen.getAllByRole('checkbox', { hidden: true }).map((box) => box.parentElement.textContent.trim());
          assert.deepStrictEqual(names, ['Milk', 'Eggs']);
        `,
      },
      {
        name: 'toggle still targets the right todo after a removal',
        code: need('TodoList') + FROZEN + code`
          rtl.render(h(mod.TodoList, { initial }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Remove Milk' }));
          await user.click(rtl.screen.getByLabelText('Bread'));
          assert.equal(rtl.screen.getByLabelText('Bread').checked, true);
          assert.equal(rtl.screen.getByLabelText('Eggs').checked, true);
          assert.ok(rtl.screen.getByText('0 left'));
        `,
      },
      {
        name: 'Clear completed removes every done todo',
        code: need('TodoList') + FROZEN + code`
          rtl.render(h(mod.TodoList, { initial }));
          await user.click(rtl.screen.getByLabelText('Milk'));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Clear completed' }));
          const names = rtl.screen.getAllByRole('checkbox', { hidden: true }).map((box) => box.parentElement.textContent.trim());
          assert.deepStrictEqual(names, ['Bread']);
          assert.ok(rtl.screen.getByText('1 left'));
        `,
      },
      {
        name: 'removing works with frozen data and leaves initial alone',
        code: need('TodoList') + code`
          const initial = ${TODOS};
          const before = JSON.stringify(initial);
          rtl.render(h(mod.TodoList, { initial }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Remove Eggs' }));
          absent(rtl.screen.queryByLabelText('Eggs'));
          assert.equal(JSON.stringify(initial), before);
        `,
      },
    ],
    previewEntry: `<mod.TodoList initial={${TODOS}} />`,
    hints: [
      'Removing is filtering: keep every todo whose id is not the one clicked.',
      'Clear completed is the same `filter` with a different condition.',
      '`setTodos(todos.filter((t) => t.id !== id))`; give the button `aria-label={\'Remove \' + todo.title}`.',
    ],
    explanation: code`
      \`filter\` returns a new array without the removed items and never touches the old one, so it is the
      immutable counterpart of \`splice\`. Every handler works by \`id\`, so removing Milk does not change
      which todo "Bread" refers to. The most common wrong approach is \`todos.splice(index, 1)\` followed by
      \`setTodos(todos)\`: it mutates the array in place (throwing on frozen data), and React bails out on the
      unchanged reference. Removing by index captured at render time is the other trap once items move.
    `,
  }),
];

// ---------------------------------------------------------------- reducers

const PRODUCTS = `[{ id: 'apple', name: 'Apple', price: 120 }, { id: 'pear', name: 'Pear', price: 250 }]`;

const CART = code`
  import { useReducer } from 'react';

  export function cartReducer(state, action) {
    switch (action.type) {
      case 'add': {
        const line = state.lines.find((l) => l.id === action.product.id);
        if (line) {
          return { lines: state.lines.map((l) => (l.id === line.id ? { ...l, qty: l.qty + 1 } : l)) };
        }
        return { lines: [...state.lines, { id: action.product.id, name: action.product.name, price: action.product.price, qty: 1 }] };
      }
      default:
        return state;
    }
  }

  const money = (cents) => '$' + (cents / 100).toFixed(2);

  export function Cart({ products }) {
    const [state, dispatch] = useReducer(cartReducer, { lines: [] });
    const total = state.lines.reduce((sum, l) => sum + l.price * l.qty, 0);
    return (
      <div>
        {products.map((p) => (
          <button key={p.id} onClick={() => dispatch({ type: 'add', product: p })}>Add {p.name}</button>
        ))}
        <ul aria-label="Cart">
          {state.lines.map((l) => (
            <li key={l.id}>{l.name} x {l.qty}</li>
          ))}
        </ul>
        <p>Total: {money(total)}</p>
      </div>
    );
  }
`;

const FROZEN_STATE = `const deepFreeze = (v) => { if (v && typeof v === 'object') { Object.values(v).forEach(deepFreeze); Object.freeze(v); } return v; };\n`;

const reducers = [
  core({
    slug: 'cart-usereducer-add',
    title: 'A useReducer cart',
    skills: ['reducers', 'immutability'],
    prompt: code`
      Export two things:

      1. \`cartReducer(state, action)\`, a pure reducer over \`{ lines: [{ id, name, price, qty }] }\`. The
         action \`{ type: 'add', product }\` adds a line with \`qty: 1\`, or adds one to the \`qty\` of an
         existing line with the same \`id\`. Any other action returns the same \`state\` object.
      2. \`Cart({ products })\`, which uses \`useReducer(cartReducer, { lines: [] })\` and renders one button
         per product named **Add Apple** (\`'Add ' + name\`), a \`<ul aria-label="Cart">\` with one item per
         line reading **Apple x 2**, and **Total: $4.90** (prices are integer cents; format with
         \`(cents / 100).toFixed(2)\`).

      The tests call the reducer with frozen state and click the buttons.
    `,
    starter: code`
      import { useReducer } from 'react';

      export function cartReducer(state, action) {
        // your code here
        return state;
      }

      export function Cart({ products }) {
        const [state, dispatch] = useReducer(cartReducer, { lines: [] });
        return (
          <div>
            {products.map((p) => (
              <button key={p.id}>Add {p.name}</button>
            ))}
            <ul aria-label="Cart" />
            <p>Total: $0.00</p>
          </div>
        );
      }
    `,
    solution: CART,
    tests: [
      {
        name: 'the reducer adds a line and then increments it, without mutating',
        code: 'assert.equal(typeof mod.cartReducer, \'function\', \'export cartReducer\');\n' + FROZEN_STATE + code`
          const apple = { id: 'apple', name: 'Apple', price: 120 };
          const s0 = deepFreeze({ lines: [] });
          const s1 = deepFreeze(mod.cartReducer(s0, { type: 'add', product: apple }));
          assert.deepStrictEqual(s1, { lines: [{ id: 'apple', name: 'Apple', price: 120, qty: 1 }] });
          const s2 = mod.cartReducer(s1, { type: 'add', product: apple });
          assert.deepStrictEqual(s2, { lines: [{ id: 'apple', name: 'Apple', price: 120, qty: 2 }] });
          assert.notStrictEqual(s2, s1);
        `,
      },
      {
        name: 'an unknown action returns the same state object',
        code: 'assert.equal(typeof mod.cartReducer, \'function\', \'export cartReducer\');\n' + code`
          const state = { lines: [] };
          assert.strictEqual(mod.cartReducer(state, { type: 'nope' }), state);
        `,
      },
      {
        name: 'clicking Add buttons fills the cart',
        code: need('Cart') + code`
          rtl.render(h(mod.Cart, { products: ${PRODUCTS} }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add Apple' }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add Pear' }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add Apple' }));
          const cart = rtl.screen.getByRole('list', { hidden: true, name: 'Cart' });
          assert.deepStrictEqual(rtl.within(cart).getAllByRole('listitem', { hidden: true }).map((li) => li.textContent), ['Apple x 2', 'Pear x 1']);
        `,
      },
      {
        name: 'the total is computed from the lines',
        code: need('Cart') + code`
          rtl.render(h(mod.Cart, { products: ${PRODUCTS} }));
          assert.ok(rtl.screen.getByText('Total: $0.00'));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add Apple' }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add Apple' }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add Pear' }));
          assert.ok(rtl.screen.getByText('Total: $4.90'));
        `,
      },
    ],
    previewEntry: `<mod.Cart products={${PRODUCTS}} />`,
    hints: [
      'The reducer describes how one action turns the old state into a new one; the component only dispatches.',
      'For `add`, look for an existing line by id: `map` it to a copy with `qty + 1`, or append a new line with `[...state.lines, line]`.',
      'In the component, `onClick={() => dispatch({ type: \'add\', product: p })}`; derive the total with `reduce` during render.',
    ],
    explanation: code`
      \`useReducer\` moves every state change into one pure function: given the same state and action it
      returns the same result and touches nothing else, which is why it can be tested on its own with frozen
      input. React calls it with the current state on each dispatch and re-renders when the returned
      reference changes; returning \`state\` for an unknown action means "no change". The total is derived,
      not stored. The most common wrong approach is \`line.qty++\` or \`state.lines.push(...)\` followed by
      \`return state\`: the state is mutated, the reference is the same, and React skips the render.
    `,
  }),
  core({
    slug: 'cart-usereducer-remove',
    title: 'Cart: remove one and clear',
    skills: ['reducers', 'immutability'],
    prompt: code`
      Extend your cart with two more actions:

      - \`{ type: 'remove', id }\`: subtract one from that line's \`qty\`; at zero the line disappears,
      - \`{ type: 'clear' }\`: empty the cart.

      In \`Cart\`, each line gets a button named \`'Remove one ' + name\` (**Remove one Apple**), and there is a
      **Clear cart** button. When the cart has no lines, render \`<p>Your cart is empty</p>\` instead of the
      list. The total still shows (**Total: $0.00** when empty). The tests check the reducer with frozen
      state and click through the component.
    `,
    starter: CART,
    solution: code`
      import { useReducer } from 'react';

      export function cartReducer(state, action) {
        switch (action.type) {
          case 'add': {
            const line = state.lines.find((l) => l.id === action.product.id);
            if (line) {
              return { lines: state.lines.map((l) => (l.id === line.id ? { ...l, qty: l.qty + 1 } : l)) };
            }
            return { lines: [...state.lines, { id: action.product.id, name: action.product.name, price: action.product.price, qty: 1 }] };
          }
          case 'remove':
            return {
              lines: state.lines
                .map((l) => (l.id === action.id ? { ...l, qty: l.qty - 1 } : l))
                .filter((l) => l.qty > 0),
            };
          case 'clear':
            return { lines: [] };
          default:
            return state;
        }
      }

      const money = (cents) => '$' + (cents / 100).toFixed(2);

      export function Cart({ products }) {
        const [state, dispatch] = useReducer(cartReducer, { lines: [] });
        const total = state.lines.reduce((sum, l) => sum + l.price * l.qty, 0);
        return (
          <div>
            {products.map((p) => (
              <button key={p.id} onClick={() => dispatch({ type: 'add', product: p })}>Add {p.name}</button>
            ))}
            {state.lines.length === 0 ? (
              <p>Your cart is empty</p>
            ) : (
              <ul aria-label="Cart">
                {state.lines.map((l) => (
                  <li key={l.id}>
                    {l.name} x {l.qty}{' '}
                    <button onClick={() => dispatch({ type: 'remove', id: l.id })}>Remove one {l.name}</button>
                  </li>
                ))}
              </ul>
            )}
            <p>Total: {money(total)}</p>
            <button onClick={() => dispatch({ type: 'clear' })}>Clear cart</button>
          </div>
        );
      }
    `,
    tests: [
      {
        name: 'remove decrements and drops a line at zero, without mutating',
        code: 'assert.equal(typeof mod.cartReducer, \'function\', \'export cartReducer\');\n' + FROZEN_STATE + code`
          const s = deepFreeze({ lines: [{ id: 'apple', name: 'Apple', price: 120, qty: 2 }, { id: 'pear', name: 'Pear', price: 250, qty: 1 }] });
          const a = mod.cartReducer(s, { type: 'remove', id: 'apple' });
          assert.deepStrictEqual(a.lines.map((l) => [l.id, l.qty]), [['apple', 1], ['pear', 1]]);
          const b = mod.cartReducer(s, { type: 'remove', id: 'pear' });
          assert.deepStrictEqual(b.lines.map((l) => l.id), ['apple']);
        `,
      },
      {
        name: 'clear empties the cart; add still works',
        code: 'assert.equal(typeof mod.cartReducer, \'function\', \'export cartReducer\');\n' + FROZEN_STATE + code`
          const s = deepFreeze({ lines: [{ id: 'apple', name: 'Apple', price: 120, qty: 2 }] });
          assert.deepStrictEqual(mod.cartReducer(s, { type: 'clear' }), { lines: [] });
          assert.equal(mod.cartReducer(s, { type: 'add', product: { id: 'apple', name: 'Apple', price: 120 } }).lines[0].qty, 3);
        `,
      },
      {
        name: 'Remove one updates the list, the total and the empty state',
        code: need('Cart') + code`
          rtl.render(h(mod.Cart, { products: ${PRODUCTS} }));
          assert.ok(rtl.screen.getByText('Your cart is empty'));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add Apple' }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add Apple' }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Remove one Apple' }));
          assert.ok(rtl.screen.getByText('Total: $1.20'));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Remove one Apple' }));
          absent(rtl.screen.queryByRole('list', { hidden: true, name: 'Cart' }));
          assert.ok(rtl.screen.getByText('Your cart is empty'));
        `,
      },
      {
        name: 'Clear cart empties everything',
        code: need('Cart') + code`
          rtl.render(h(mod.Cart, { products: ${PRODUCTS} }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add Pear' }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add Apple' }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Clear cart' }));
          assert.ok(rtl.screen.getByText('Your cart is empty'));
          assert.ok(rtl.screen.getByText('Total: $0.00'));
        `,
      },
    ],
    previewEntry: `<mod.Cart products={${PRODUCTS}} />`,
    hints: [
      'Add a `case` per new action type to the switch; the component only gains dispatch calls.',
      'For `remove`, map the matching line to `qty - 1`, then `filter` out lines whose qty reached 0.',
      'Clear returns a fresh `{ lines: [] }`. In the JSX, choose between the empty message and the list with a ternary on `state.lines.length`.',
    ],
    explanation: code`
      Each action is one case in the reducer, so the rules for the cart live in one place and the component
      stays a thin layer of \`dispatch\` calls. \`map\` then \`filter\` expresses "decrement, and drop it at
      zero" without mutating anything. The most common wrong approach is to decrement and forget the
      \`filter\`, leaving an **Apple x 0** line; the other is to handle removal with \`setState\` logic in the
      component next to the reducer, so the cart's rules end up split across two places.
    `,
  }),
];

// ---------------------------------------------------------------- derived-state

const ITEMS = `[{ id: 1, name: 'Desk', price: 300, inStock: true }, { id: 2, name: 'Chair', price: 120, inStock: false }, { id: 3, name: 'Lamp', price: 40, inStock: true }, { id: 4, name: 'Desk mat', price: 25, inStock: true }]`;

const PRODUCT_TABLE = code`
  import { useState } from 'react';

  export function ProductList({ products }) {
    const [query, setQuery] = useState('');
    const [sort, setSort] = useState('name');
    const needle = query.toLowerCase();
    const visible = products
      .filter((p) => p.name.toLowerCase().includes(needle))
      .sort((a, b) => (sort === 'price' ? a.price - b.price : a.name.localeCompare(b.name)));
    return (
      <div>
        <label>
          Search <input value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <label>
          Sort by{' '}
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="name">Name</option>
            <option value="price">Price</option>
          </select>
        </label>
        <ul aria-label="Products">
          {visible.map((p) => (
            <li key={p.id}>{p.name}</li>
          ))}
        </ul>
      </div>
    );
  }
`;

const NAMES = `const names = () => rtl.within(rtl.screen.getByRole('list', { hidden: true, name: 'Products' })).queryAllByRole('listitem', { hidden: true }).map((li) => li.textContent);\n`;

const derivedState = [
  core({
    slug: 'product-list-derived',
    title: 'Filtered, sorted list without copied state',
    skills: ['data-transformation', 'state-management'],
    prompt: code`
      Export \`ProductList({ products })\` with two pieces of state, the search text and the sort key, and
      everything else derived during render:

      - a text input labelled **Search** (case-insensitive substring match on \`name\`),
      - a \`<select>\` labelled **Sort by** with options **Name** (\`value="name"\`, A to Z, the default) and
        **Price** (\`value="price"\`, lowest first),
      - \`<ul aria-label="Products">\` with one \`<li>\` per visible product showing its name.

      Do not copy \`products\` into state: when the parent passes a new \`products\` array, the list must
      show it. The tests type into \`getByLabelText('Search')\`, use
      \`userEvent.selectOptions\` on \`getByRole('combobox', { name: 'Sort by' })\`, and re-render with new
      products.
    `,
    starter: code`
      import { useState } from 'react';

      export function ProductList({ products }) {
        const [items] = useState(products);
        return (
          <div>
            <label>
              Search <input />
            </label>
            <ul aria-label="Products">
              {items.map((p) => (
                <li key={p.id}>{p.name}</li>
              ))}
            </ul>
          </div>
        );
      }
    `,
    solution: PRODUCT_TABLE,
    tests: [
      {
        name: 'sorts by name by default',
        code: need('ProductList') + NAMES + code`
          rtl.render(h(mod.ProductList, { products: ${ITEMS} }));
          assert.deepStrictEqual(names(), ['Chair', 'Desk', 'Desk mat', 'Lamp']);
        `,
      },
      {
        name: 'search filters, ignoring case',
        code: need('ProductList') + NAMES + code`
          rtl.render(h(mod.ProductList, { products: ${ITEMS} }));
          await user.type(rtl.screen.getByLabelText('Search'), 'DESK');
          assert.deepStrictEqual(names(), ['Desk', 'Desk mat']);
        `,
      },
      {
        name: 'sorting by price orders lowest first and keeps the filter',
        code: need('ProductList') + NAMES + code`
          rtl.render(h(mod.ProductList, { products: ${ITEMS} }));
          await user.selectOptions(rtl.screen.getByRole('combobox', { hidden: true, name: 'Sort by' }), 'price');
          assert.deepStrictEqual(names(), ['Desk mat', 'Lamp', 'Chair', 'Desk']);
          await user.type(rtl.screen.getByLabelText('Search'), 'desk');
          assert.deepStrictEqual(names(), ['Desk mat', 'Desk']);
        `,
      },
      {
        name: 'new products from the parent show up (no copied state)',
        code: need('ProductList') + NAMES + code`
          const view = rtl.render(h(mod.ProductList, { products: ${ITEMS} }));
          view.rerender(h(mod.ProductList, { products: [{ id: 9, name: 'Bookcase', price: 90, inStock: true }] }));
          assert.deepStrictEqual(names(), ['Bookcase']);
        `,
      },
      {
        name: 'the products prop is not reordered',
        code: need('ProductList') + code`
          const products = ${ITEMS};
          rtl.render(h(mod.ProductList, { products }));
          await user.selectOptions(rtl.screen.getByRole('combobox', { hidden: true, name: 'Sort by' }), 'price');
          assert.deepStrictEqual(products.map((p) => p.id), [1, 2, 3, 4], 'sort a copy: filter() first, or [...products]');
        `,
      },
    ],
    previewEntry: `<mod.ProductList products={${ITEMS}} />`,
    hints: [
      'Only what the user changes is state here: the search text and the sort key. The visible list follows from them and the prop.',
      'Compute `visible` in the component body with `filter` and then `sort`, on every render.',
      '`sort` reorders in place, so sort the array `filter` returned (a copy), never `products` itself. Compare names with `localeCompare`.',
    ],
    explanation: code`
      The visible list is a pure function of \`products\`, \`query\` and \`sort\`, so computing it during render
      means it can never be out of date. \`filter\` returns a new array, which makes the following in-place
      \`sort\` safe for the prop. The most common wrong approach is \`useState(products)\` (or a filtered copy
      in state kept up to date with an effect): the initial value is read once, so a new \`products\` prop is
      ignored, and an effect that syncs it renders a stale list first and doubles the renders.
    `,
  }),
  core({
    slug: 'product-list-stock-count',
    title: 'Add a stock filter and a count',
    skills: ['data-transformation', 'state-management'],
    prompt: code`
      Extend \`ProductList\`:

      - a checkbox labelled **In stock only** that hides products with \`inStock: false\`,
      - after the list, a paragraph **Showing N of M** (N visible, M in the prop),
      - when nothing is visible, \`<p>No products match</p>\` instead of the list.

      Keep the same rule: only user choices are state. A new \`products\` prop must update both the list
      and the count. The tests use \`getByLabelText('In stock only')\` and the texts above.
    `,
    starter: PRODUCT_TABLE,
    solution: code`
      import { useState } from 'react';

      export function ProductList({ products }) {
        const [query, setQuery] = useState('');
        const [sort, setSort] = useState('name');
        const [inStockOnly, setInStockOnly] = useState(false);
        const needle = query.toLowerCase();
        const visible = products
          .filter((p) => p.name.toLowerCase().includes(needle))
          .filter((p) => !inStockOnly || p.inStock)
          .sort((a, b) => (sort === 'price' ? a.price - b.price : a.name.localeCompare(b.name)));
        return (
          <div>
            <label>
              Search <input value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <label>
              Sort by{' '}
              <select value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="name">Name</option>
                <option value="price">Price</option>
              </select>
            </label>
            <label>
              <input type="checkbox" checked={inStockOnly} onChange={(e) => setInStockOnly(e.target.checked)} /> In stock only
            </label>
            {visible.length === 0 ? (
              <p>No products match</p>
            ) : (
              <ul aria-label="Products">
                {visible.map((p) => (
                  <li key={p.id}>{p.name}</li>
                ))}
              </ul>
            )}
            <p>Showing {visible.length} of {products.length}</p>
          </div>
        );
      }
    `,
    tests: [
      {
        name: 'In stock only hides unavailable products',
        code: need('ProductList') + NAMES + code`
          rtl.render(h(mod.ProductList, { products: ${ITEMS} }));
          assert.ok(rtl.screen.getByText('Showing 4 of 4'));
          await user.click(rtl.screen.getByLabelText('In stock only'));
          assert.deepStrictEqual(names(), ['Desk', 'Desk mat', 'Lamp']);
          assert.ok(rtl.screen.getByText('Showing 3 of 4'));
        `,
      },
      {
        name: 'all three controls combine',
        code: need('ProductList') + NAMES + code`
          rtl.render(h(mod.ProductList, { products: ${ITEMS} }));
          await user.click(rtl.screen.getByLabelText('In stock only'));
          await user.selectOptions(rtl.screen.getByRole('combobox', { hidden: true, name: 'Sort by' }), 'price');
          await user.type(rtl.screen.getByLabelText('Search'), 'a');
          assert.deepStrictEqual(names(), ['Desk mat', 'Lamp']);
          assert.ok(rtl.screen.getByText('Showing 2 of 4'));
        `,
      },
      {
        name: 'nothing visible shows the empty message',
        code: need('ProductList') + code`
          rtl.render(h(mod.ProductList, { products: ${ITEMS} }));
          await user.type(rtl.screen.getByLabelText('Search'), 'sofa');
          absent(rtl.screen.queryByRole('list', { hidden: true, name: 'Products' }));
          assert.ok(rtl.screen.getByText('No products match'));
          assert.ok(rtl.screen.getByText('Showing 0 of 4'));
        `,
      },
      {
        name: 'a new products prop updates the list and the count, keeping the filters',
        code: need('ProductList') + NAMES + code`
          const view = rtl.render(h(mod.ProductList, { products: ${ITEMS} }));
          await user.click(rtl.screen.getByLabelText('In stock only'));
          view.rerender(h(mod.ProductList, { products: [{ id: 7, name: 'Shelf', price: 60, inStock: false }, { id: 8, name: 'Rug', price: 80, inStock: true }] }));
          assert.deepStrictEqual(names(), ['Rug']);
          assert.ok(rtl.screen.getByText('Showing 1 of 2'));
        `,
      },
    ],
    previewEntry: `<mod.ProductList products={${ITEMS}} />`,
    hints: [
      'The checkbox is one more boolean of state; the count is not state at all.',
      'Add a second `filter` step: `.filter((p) => !inStockOnly || p.inStock)`.',
      'Read `visible.length` and `products.length` straight into the paragraph; pick between the list and the empty message with a ternary.',
    ],
    explanation: code`
      Three user choices are state; the visible list, the count and the empty state are all derived from those
      choices and the prop in one pass, so they always agree. A checkbox reports its value in
      \`event.target.checked\`, not \`value\`. The most common wrong approach is a \`count\` state updated in each
      handler (or in an effect after \`visible\` changes): it is easy to miss a path, such as a new
      \`products\` prop, and the count then disagrees with the list.
    `,
  }),
];

// ---------------------------------------------------------------- effects-thinking

const TITLE_COUNTER = code`
  import { useEffect, useState } from 'react';

  export function ClickTitle() {
    const [clicks, setClicks] = useState(0);
    useEffect(() => {
      document.title = 'Clicks: ' + clicks;
    }, [clicks]);
    return <button onClick={() => setClicks(clicks + 1)}>Add click</button>;
  }
`;

const effectsThinking = [
  core({
    slug: 'document-title-effect',
    title: 'Sync document.title with an effect',
    skills: ['state-management'],
    prompt: code`
      Export \`ClickTitle()\`: a button **Add click** that counts clicks in state, and an effect that keeps
      \`document.title\` equal to **Clicks: N**.

      \`document.title\` lives outside React, so it is updated from \`useEffect\`, after the render, with the
      count in the dependency list. The tests read \`document.title\` after mounting and after clicks.
    `,
    starter: code`
      import { useState } from 'react';

      export function ClickTitle() {
        const [clicks, setClicks] = useState(0);
        return <button onClick={() => setClicks(clicks + 1)}>Add click</button>;
      }
    `,
    solution: TITLE_COUNTER,
    tests: [
      {
        name: 'sets the title on mount',
        code: need('ClickTitle') + code`
          document.title = 'Before';
          rtl.render(h(mod.ClickTitle));
          assert.equal(document.title, 'Clicks: 0');
        `,
      },
      {
        name: 'updates the title after each click',
        code: need('ClickTitle') + code`
          rtl.render(h(mod.ClickTitle));
          const button = rtl.screen.getByRole('button', { hidden: true, name: 'Add click' });
          await user.click(button);
          assert.equal(document.title, 'Clicks: 1');
          await user.click(button);
          await user.click(button);
          assert.equal(document.title, 'Clicks: 3');
        `,
      },
      {
        name: 'does not rewrite the title when an unrelated parent re-render happens',
        code: need('ClickTitle') + code`
          const view = rtl.render(h(mod.ClickTitle));
          document.title = 'Changed elsewhere';
          view.rerender(h(mod.ClickTitle));
          assert.equal(document.title, 'Changed elsewhere', 'list clicks as the effect dependency so it runs only when the count changes');
        `,
      },
    ],
    hints: [
      'Changing `document.title` is a side effect: it belongs in `useEffect`, not in the render body.',
      'The effect reads `clicks`, so `clicks` goes in the dependency array.',
      '`useEffect(() => { document.title = \'Clicks: \' + clicks; }, [clicks]);`',
    ],
    explanation: code`
      An effect runs after React has committed the render, which is the right time to push state out to
      something React does not own, like the document title. The dependency array \`[clicks]\` makes it run
      on mount and whenever the count changes, and skip renders where the count is the same. The most common
      wrong approach is leaving the dependency array out: the effect then runs after every render, so any
      re-render from a parent overwrites the title even when nothing changed. Writing \`document.title\`
      straight in the render body has the same problem and also runs during renders React throws away.
    `,
  }),
  core({
    slug: 'document-title-hook-restore',
    title: 'A title hook that restores on unmount',
    skills: ['state-management'],
    prompt: code`
      Move the effect into a custom hook and use it from a second component:

      - export \`useDocumentTitle(title)\`: sets \`document.title\` to \`title\` whenever it changes, and when
        the component unmounts, restores the title that was there **before the component mounted**,
      - export \`Inbox({ unread })\`: renders \`<h1>Inbox</h1>\` and uses the hook with **(3) Inbox** when
        \`unread\` is 3, or **Inbox** when it is 0,
      - keep \`ClickTitle\`, now written with the hook.

      The tests set \`document.title = 'App'\`, render, re-render with new props, and unmount.
    `,
    starter: TITLE_COUNTER,
    solution: code`
      import { useEffect, useRef, useState } from 'react';

      export function useDocumentTitle(title) {
        const previous = useRef(null);
        useEffect(() => {
          previous.current = document.title;
          return () => {
            document.title = previous.current;
          };
        }, []);
        useEffect(() => {
          document.title = title;
        }, [title]);
      }

      export function Inbox({ unread }) {
        useDocumentTitle(unread > 0 ? '(' + unread + ') Inbox' : 'Inbox');
        return <h1>Inbox</h1>;
      }

      export function ClickTitle() {
        const [clicks, setClicks] = useState(0);
        useDocumentTitle('Clicks: ' + clicks);
        return <button onClick={() => setClicks(clicks + 1)}>Add click</button>;
      }
    `,
    tests: [
      {
        name: 'Inbox shows the unread count in the title',
        code: need('Inbox') + code`
          document.title = 'App';
          rtl.render(h(mod.Inbox, { unread: 3 }));
          assert.ok(rtl.screen.getByRole('heading', { hidden: true, name: 'Inbox' }));
          assert.equal(document.title, '(3) Inbox');
        `,
      },
      {
        name: 'the title follows prop changes',
        code: need('Inbox') + code`
          document.title = 'App';
          const view = rtl.render(h(mod.Inbox, { unread: 3 }));
          view.rerender(h(mod.Inbox, { unread: 0 }));
          assert.equal(document.title, 'Inbox');
          view.rerender(h(mod.Inbox, { unread: 12 }));
          assert.equal(document.title, '(12) Inbox');
          view.rerender(h(mod.Inbox, { unread: 1 }));
          assert.equal(document.title, '(1) Inbox', 'one unread message still shows the count');
        `,
      },
      {
        name: 'unmounting restores the title from before mount, even after updates',
        code: need('Inbox') + code`
          document.title = 'App';
          const view = rtl.render(h(mod.Inbox, { unread: 3 }));
          view.rerender(h(mod.Inbox, { unread: 5 }));
          view.unmount();
          assert.equal(document.title, 'App');
        `,
      },
      {
        name: 'ClickTitle still works through the hook',
        code: need('ClickTitle') + code`
          assert.equal(typeof mod.useDocumentTitle, 'function', 'export useDocumentTitle');
          document.title = 'App';
          const view = rtl.render(h(mod.ClickTitle));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Add click' }));
          assert.equal(document.title, 'Clicks: 1');
          view.unmount();
          assert.equal(document.title, 'App');
        `,
      },
    ],
    previewEntry: `<mod.Inbox unread={3} />`,
    hints: [
      'A custom hook is a function whose name starts with `use` and that calls other hooks. Move the effect into it.',
      'Remembering the old title is a mount/unmount concern: an effect with `[]` that saves it and returns a cleanup that puts it back.',
      'Keep the "set the title" effect separate, with `[title]`. If you restore in that effect\'s cleanup instead, each update restores the previous value, not the original one.',
    ],
    explanation: code`
      Two effects with two jobs: one, with \`[]\`, runs once on mount to save the old title and its cleanup
      runs once on unmount to restore it; the other, with \`[title]\`, applies each new title. Effects run in
      the order they are declared, so the save happens before the first set. The most common wrong approach is
      one effect that saves and restores around every change: its cleanup runs before each re-run too, so on
      unmount it restores the previous Inbox title instead of \`App\`.
    `,
  }),
];

// ---------------------------------------------------------------- cleanup-and-lifecycle

const FAKE_TIMER = code`
  function fakeTimer() {
    let next = 1;
    const active = new Map();
    const log = [];
    return {
      active, log,
      setInterval(fn, ms) { const id = next++; active.set(id, { fn, ms }); log.push('set ' + ms); return id; },
      clearInterval(id) { log.push('clear ' + id); active.delete(id); },
      tick() { for (const { fn } of [...active.values()]) fn(); },
    };
  }
  const timer = fakeTimer();
  const tick = (n = 1) => rtl.act(() => { for (let i = 0; i < n; i++) timer.tick(); });
` + '\n';

const STOPWATCH = code`
  import { useEffect, useState } from 'react';

  export function Stopwatch({ timer }) {
    const [seconds, setSeconds] = useState(0);
    useEffect(() => {
      const id = timer.setInterval(() => setSeconds((s) => s + 1), 1000);
      return () => timer.clearInterval(id);
    }, [timer]);
    return <p>Elapsed: {seconds} s</p>;
  }
`;

const cleanupAndLifecycle = [
  core({
    slug: 'stopwatch-interval-cleanup',
    title: 'An interval cleared on unmount',
    skills: ['closures', 'event-driven'],
    prompt: code`
      Export \`Stopwatch({ timer })\`. \`timer\` has the same shape as the browser functions:
      \`timer.setInterval(fn, ms)\` returns an id and \`timer.clearInterval(id)\` stops it. (It is injected so
      the tests can tick time by hand.)

      - On mount, start **one** interval of 1000 ms that adds one second.
      - Render \`<p>Elapsed: N s</p>\`.
      - On unmount, clear that interval with its id.

      The tests tick the fake timer several times inside \`act\`, read \`getByText('Elapsed: 3 s')\`, unmount,
      and check the timer's log (\`set 1000\`, then \`clear 1\`).
    `,
    starter: code`
      import { useEffect, useState } from 'react';

      export function Stopwatch({ timer }) {
        const [seconds, setSeconds] = useState(0);
        useEffect(() => {
          timer.setInterval(() => setSeconds(seconds + 1), 1000);
        }, []);
        return <p>Elapsed: {seconds} s</p>;
      }
    `,
    solution: STOPWATCH,
    tests: [
      {
        name: 'starts one 1000 ms interval on mount',
        code: need('Stopwatch') + FAKE_TIMER + code`
          rtl.render(h(mod.Stopwatch, { timer }));
          assert.ok(rtl.screen.getByText('Elapsed: 0 s'));
          assert.deepStrictEqual(timer.log, ['set 1000']);
        `,
      },
      {
        name: 'each tick adds a second (no stale closure)',
        code: need('Stopwatch') + FAKE_TIMER + code`
          rtl.render(h(mod.Stopwatch, { timer }));
          await tick();
          assert.ok(rtl.screen.getByText('Elapsed: 1 s'));
          await tick(2);
          assert.ok(rtl.screen.getByText('Elapsed: 3 s'));
        `,
      },
      {
        name: 'unmount clears the interval it started',
        code: need('Stopwatch') + FAKE_TIMER + code`
          const view = rtl.render(h(mod.Stopwatch, { timer }));
          await tick();
          view.unmount();
          assert.deepStrictEqual(timer.log, ['set 1000', 'clear 1']);
          assert.equal(timer.active.size, 0, 'no interval may keep running after unmount');
        `,
      },
    ],
    previewEntry: `<mod.Stopwatch timer={{ setInterval: (fn, ms) => window.setInterval(fn, ms), clearInterval: (id) => window.clearInterval(id) }} />`,
    hints: [
      'The effect starts something that keeps running, so it needs to return a function that stops it.',
      'Keep the id from `timer.setInterval(...)` and return `() => timer.clearInterval(id)` from the effect.',
      'The interval callback was created once, so it sees the first render\'s `seconds` forever. Use the functional form: `setSeconds((s) => s + 1)`.',
    ],
    explanation: code`
      The effect runs once after mount and returns a cleanup that React calls on unmount, so the interval's
      lifetime matches the component's. Because the callback is created once, it must not read \`seconds\`
      from its closure; \`setSeconds((s) => s + 1)\` asks React for the current value instead. The starter shows
      both common wrong approaches: no cleanup (the interval keeps firing and calling \`setSeconds\` on an
      unmounted component, a leak), and \`setSeconds(seconds + 1)\` with \`[]\` deps, which sticks at 1 because
      every tick computes \`0 + 1\`.
    `,
  }),
  core({
    slug: 'stopwatch-pause-resume',
    title: 'Pause and resume the interval',
    skills: ['closures', 'event-driven'],
    prompt: code`
      Extend \`Stopwatch({ timer })\` with a **Pause** / **Resume** button:

      - while running the button reads **Pause**; clicking it clears the interval and the count stops,
      - while paused it reads **Resume**; clicking it starts a new interval and the count continues from
        where it stopped,
      - unmounting clears the interval if one is running, and calls nothing extra if paused.

      Hold the running flag in state and let the effect depend on it. The tests check the fake timer's log,
      for example \`['set 1000', 'clear 1', 'set 1000']\` after a pause and a resume.
    `,
    starter: STOPWATCH,
    solution: code`
      import { useEffect, useState } from 'react';

      export function Stopwatch({ timer }) {
        const [seconds, setSeconds] = useState(0);
        const [running, setRunning] = useState(true);
        useEffect(() => {
          if (!running) return undefined;
          const id = timer.setInterval(() => setSeconds((s) => s + 1), 1000);
          return () => timer.clearInterval(id);
        }, [timer, running]);
        return (
          <div>
            <p>Elapsed: {seconds} s</p>
            <button onClick={() => setRunning(!running)}>{running ? 'Pause' : 'Resume'}</button>
          </div>
        );
      }
    `,
    tests: [
      {
        name: 'Pause clears the interval and stops the count',
        code: need('Stopwatch') + FAKE_TIMER + code`
          rtl.render(h(mod.Stopwatch, { timer }));
          await tick(2);
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Pause' }));
          assert.deepStrictEqual(timer.log, ['set 1000', 'clear 1']);
          await tick(3);
          assert.ok(rtl.screen.getByText('Elapsed: 2 s'));
        `,
      },
      {
        name: 'Resume starts a new interval and the count continues',
        code: need('Stopwatch') + FAKE_TIMER + code`
          rtl.render(h(mod.Stopwatch, { timer }));
          await tick();
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Pause' }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Resume' }));
          assert.deepStrictEqual(timer.log, ['set 1000', 'clear 1', 'set 1000']);
          await tick(2);
          assert.ok(rtl.screen.getByText('Elapsed: 3 s'));
          assert.ok(rtl.screen.getByRole('button', { hidden: true, name: 'Pause' }));
        `,
      },
      {
        name: 'unmount while running clears the current interval',
        code: need('Stopwatch') + FAKE_TIMER + code`
          const view = rtl.render(h(mod.Stopwatch, { timer }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Pause' }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Resume' }));
          view.unmount();
          assert.deepStrictEqual(timer.log, ['set 1000', 'clear 1', 'set 1000', 'clear 2']);
          assert.equal(timer.active.size, 0);
        `,
      },
      {
        name: 'unmount while paused clears nothing more',
        code: need('Stopwatch') + FAKE_TIMER + code`
          const view = rtl.render(h(mod.Stopwatch, { timer }));
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Pause' }));
          view.unmount();
          assert.deepStrictEqual(timer.log, ['set 1000', 'clear 1']);
        `,
      },
    ],
    previewEntry: `<mod.Stopwatch timer={{ setInterval: (fn, ms) => window.setInterval(fn, ms), clearInterval: (id) => window.clearInterval(id) }} />`,
    hints: [
      'Make "running" state, and let the same effect start or skip the interval based on it.',
      'Add `running` to the dependency array. When it changes, React runs the old cleanup (clearing the interval) before the new effect.',
      'Inside the effect: `if (!running) return;` before starting the interval, so a paused stopwatch has nothing to clean up.',
    ],
    explanation: code`
      With \`running\` in the dependencies, toggling it makes React run the previous effect's cleanup (clear the
      old interval) and then the effect again (start a new one, or do nothing when paused). Start and stop
      stay paired in one place, so no path can leak an interval. The most common wrong approach is calling
      \`timer.clearInterval\` from the Pause handler with an id kept in a variable or ref, next to an effect
      that also starts intervals: it is easy to clear the wrong id or start a second interval on Resume, and
      the count then runs at double speed.
    `,
  }),
];

// ---------------------------------------------------------------- fetch-lifecycle

const DEFERRED = code`
  function deferredFetcher() {
    const calls = [];
    const fetcher = (id) => new Promise((resolve, reject) => { calls.push({ id, resolve, reject }); });
    return { fetcher, calls };
  }
  const { fetcher, calls } = deferredFetcher();
  const settle = (fn) => rtl.act(async () => { fn(); await Promise.resolve(); });
` + '\n';

const USER_PROFILE = code`
  import { useEffect, useState } from 'react';

  export function UserProfile({ userId, fetcher }) {
    const [state, setState] = useState({ status: 'loading' });
    useEffect(() => {
      setState({ status: 'loading' });
      fetcher(userId).then(
        (user) => setState({ status: 'done', user }),
        () => setState({ status: 'error' }),
      );
    }, [userId, fetcher]);
    if (state.status === 'loading') return <p role="status">Loading...</p>;
    if (state.status === 'error') return <p role="alert">Could not load user</p>;
    return <h2>{state.user.name}</h2>;
  }
`;

const fetchLifecycle = [
  core({
    slug: 'user-profile-fetch',
    title: 'Load data from an injected fetcher',
    skills: ['async-control-flow', 'state-management'],
    prompt: code`
      Export \`UserProfile({ userId, fetcher })\`. \`fetcher(userId)\` returns a promise of a user like
      \`{ id: 1, name: 'Ada' }\` (it is injected; in the app it would wrap \`fetch\`). Render:

      - \`<p role="status">Loading...</p>\` until the promise settles,
      - \`<h2>\` with the user's name when it resolves,
      - \`<p role="alert">Could not load user</p>\` when it rejects.

      Load in an effect that depends on \`userId\` and \`fetcher\`, so a new \`userId\` loads again (and shows
      Loading... meanwhile). The tests hand you a fetcher whose promises they resolve or reject by hand.
    `,
    starter: code`
      import { useState } from 'react';

      export function UserProfile({ userId, fetcher }) {
        const [user, setUser] = useState(null);
        if (!user) return <p role="status">Loading...</p>;
        return <h2>{user.name}</h2>;
      }
    `,
    solution: USER_PROFILE,
    tests: [
      {
        name: 'shows Loading... and calls the fetcher with the id',
        code: need('UserProfile') + DEFERRED + code`
          rtl.render(h(mod.UserProfile, { userId: 1, fetcher }));
          assert.equal(rtl.screen.getByRole('status', { hidden: true }).textContent, 'Loading...');
          assert.deepStrictEqual(calls.map((c) => c.id), [1]);
        `,
      },
      {
        name: 'shows the name when the request resolves',
        code: need('UserProfile') + DEFERRED + code`
          rtl.render(h(mod.UserProfile, { userId: 1, fetcher }));
          await settle(() => calls[0].resolve({ id: 1, name: 'Ada' }));
          assert.ok(await rtl.screen.findByRole('heading', { hidden: true, level: 2, name: 'Ada' }));
          absent(rtl.screen.queryByRole('status', { hidden: true }));
        `,
      },
      {
        name: 'shows the error when the request rejects',
        code: need('UserProfile') + DEFERRED + code`
          rtl.render(h(mod.UserProfile, { userId: 1, fetcher }));
          await settle(() => calls[0].reject(new Error('500')));
          assert.equal((await rtl.screen.findByRole('alert', { hidden: true })).textContent, 'Could not load user');
        `,
      },
      {
        name: 'a new userId loads again and shows Loading... meanwhile',
        code: need('UserProfile') + DEFERRED + code`
          const view = rtl.render(h(mod.UserProfile, { userId: 1, fetcher }));
          await settle(() => calls[0].resolve({ id: 1, name: 'Ada' }));
          await rtl.screen.findByRole('heading', { hidden: true, name: 'Ada' });
          view.rerender(h(mod.UserProfile, { userId: 2, fetcher }));
          assert.deepStrictEqual(calls.map((c) => c.id), [1, 2]);
          assert.ok(rtl.screen.getByRole('status', { hidden: true }));
          await settle(() => calls[1].resolve({ id: 2, name: 'Grace' }));
          assert.ok(await rtl.screen.findByRole('heading', { hidden: true, name: 'Grace' }));
        `,
      },
    ],
    previewEntry: `<mod.UserProfile userId={1} fetcher={(id) => new Promise((ok) => setTimeout(() => ok({ id, name: 'Ada' }), 600))} />`,
    hints: [
      'Fetching is a side effect: start it in `useEffect`, with `[userId, fetcher]` as dependencies.',
      'Keep one state value with a status (`loading`, `done`, `error`) so the three screens cannot mix.',
      'In the effect: set loading, then `fetcher(userId).then((user) => setState({ status: \'done\', user }), () => setState({ status: \'error\' }))`.',
    ],
    explanation: code`
      The effect runs after the first render and again whenever \`userId\` changes, so the component always
      shows data for the id it was given. One status value makes loading, success and error mutually
      exclusive, and setting \`loading\` at the start of each run hides the previous user while the next one
      loads. The most common wrong approach is calling \`fetcher\` in the render body: every render starts
      another request, and each response's \`setState\` causes another render, a loop. Handling only the
      success path is the other: a rejected promise leaves the spinner up forever.
    `,
  }),
  core({
    slug: 'user-profile-stale-response',
    title: 'Ignore a stale response',
    skills: ['async-control-flow', 'state-management'],
    prompt: code`
      Responses can arrive out of order. If the user switches from id 1 to id 2 and the request for 1
      answers **last**, the starter shows user 1 under id 2. Change \`UserProfile\` so that a response (or
      error) for an id that is no longer current is ignored, and nothing is set after unmount.

      Use the effect's cleanup: each run gets its own \`ignore\` flag, and the cleanup sets it. Everything
      else stays as in the previous exercise (Loading..., the \`<h2>\` name, the alert).
    `,
    starter: USER_PROFILE,
    solution: code`
      import { useEffect, useState } from 'react';

      export function UserProfile({ userId, fetcher }) {
        const [state, setState] = useState({ status: 'loading' });
        useEffect(() => {
          let ignore = false;
          setState({ status: 'loading' });
          fetcher(userId).then(
            (user) => { if (!ignore) setState({ status: 'done', user }); },
            () => { if (!ignore) setState({ status: 'error' }); },
          );
          return () => { ignore = true; };
        }, [userId, fetcher]);
        if (state.status === 'loading') return <p role="status">Loading...</p>;
        if (state.status === 'error') return <p role="alert">Could not load user</p>;
        return <h2>{state.user.name}</h2>;
      }
    `,
    tests: [
      {
        name: 'a late response for the old id is ignored',
        code: need('UserProfile') + DEFERRED + code`
          const view = rtl.render(h(mod.UserProfile, { userId: 1, fetcher }));
          view.rerender(h(mod.UserProfile, { userId: 2, fetcher }));
          await settle(() => calls[1].resolve({ id: 2, name: 'Grace' }));
          await rtl.screen.findByRole('heading', { hidden: true, name: 'Grace' });
          await settle(() => calls[0].resolve({ id: 1, name: 'Ada' }));
          absent(rtl.screen.queryByRole('heading', { hidden: true, name: 'Ada' }), 'the response for id 1 arrived late and must be ignored');
          assert.ok(rtl.screen.getByRole('heading', { hidden: true, name: 'Grace' }));
        `,
      },
      {
        name: 'a late error for the old id is ignored',
        code: need('UserProfile') + DEFERRED + code`
          const view = rtl.render(h(mod.UserProfile, { userId: 1, fetcher }));
          view.rerender(h(mod.UserProfile, { userId: 2, fetcher }));
          await settle(() => calls[1].resolve({ id: 2, name: 'Grace' }));
          await settle(() => calls[0].reject(new Error('timeout')));
          absent(rtl.screen.queryByRole('alert', { hidden: true }));
          assert.ok(rtl.screen.getByRole('heading', { hidden: true, name: 'Grace' }));
        `,
      },
      {
        name: 'while the new id loads, an old response does not flash',
        code: need('UserProfile') + DEFERRED + code`
          const view = rtl.render(h(mod.UserProfile, { userId: 1, fetcher }));
          view.rerender(h(mod.UserProfile, { userId: 2, fetcher }));
          await settle(() => calls[0].resolve({ id: 1, name: 'Ada' }));
          assert.ok(rtl.screen.getByRole('status', { hidden: true }), 'still loading id 2');
          absent(rtl.screen.queryByRole('heading', { hidden: true }));
        `,
      },
      {
        name: 'the normal path still works',
        code: need('UserProfile') + DEFERRED + code`
          rtl.render(h(mod.UserProfile, { userId: 7, fetcher }));
          assert.ok(rtl.screen.getByRole('status', { hidden: true }));
          await settle(() => calls[0].resolve({ id: 7, name: 'Linus' }));
          assert.ok(await rtl.screen.findByRole('heading', { hidden: true, level: 2, name: 'Linus' }));
        `,
      },
    ],
    previewEntry: `<mod.UserProfile userId={1} fetcher={(id) => new Promise((ok) => setTimeout(() => ok({ id, name: 'Ada' }), 600))} />`,
    hints: [
      'Every run of the effect is a separate request. When `userId` changes, React runs the old run\'s cleanup first.',
      'Declare `let ignore = false` inside the effect, and return `() => { ignore = true; }`.',
      'Guard both callbacks: `if (!ignore) setState(...)`. Each closure sees its own run\'s flag.',
    ],
    explanation: code`
      Each effect run creates its own \`ignore\` variable, and its callbacks close over that variable. When
      \`userId\` changes (or the component unmounts), React calls the cleanup of the old run, which flips only
      the old run's flag. A late response for id 1 then finds \`ignore === true\` and is dropped, while the
      run for id 2 still has \`false\`. The most common wrong approach is one shared flag or a ref such as
      \`latestId\` that is compared in some callbacks but not the error path, or a check like
      \`user.id === userId\` that reads the stale \`userId\` from the old closure and always matches.
    `,
  }),
];

// ---------------------------------------------------------------- lifting-state

const CONVERT = code`
  const round = (n) => String(Math.round(n * 10) / 10);
  const toF = (c) => round((c * 9) / 5 + 32);
  const toC = (f) => round(((f - 32) * 5) / 9);
  const convert = (value, fn) => (value.trim() === '' || Number.isNaN(Number(value)) ? '' : fn(Number(value)));
`;

const TEMPERATURE = CONVERT + '\n' + code`
  export function TemperatureInput({ label, value, onChange }) {
    return (
      <label>
        {label} <input value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
    );
  }

  export function TemperatureConverter() {
    const [temp, setTemp] = useState({ scale: 'c', value: '' });
    const celsius = temp.scale === 'c' ? temp.value : convert(temp.value, toC);
    const fahrenheit = temp.scale === 'f' ? temp.value : convert(temp.value, toF);
    return (
      <div>
        <TemperatureInput label="Celsius" value={celsius} onChange={(value) => setTemp({ scale: 'c', value })} />
        <TemperatureInput label="Fahrenheit" value={fahrenheit} onChange={(value) => setTemp({ scale: 'f', value })} />
      </div>
    );
  }
`;

const box = (name) => `rtl.screen.getByLabelText('${name}')`;

const liftingState = [
  core({
    slug: 'temperature-lifted-state',
    title: 'Two inputs sharing state through a parent',
    skills: ['state-management'],
    prompt: code`
      Export two components:

      - \`TemperatureInput({ label, value, onChange })\`: a **controlled** input with no state of its own:
        \`<label>{label} <input value={value} ... /></label>\`, calling \`onChange(newText)\` with the typed text.
      - \`TemperatureConverter()\`: renders two of them, labelled **Celsius** and **Fahrenheit**, and owns the
        state. Typing in one updates the other: F = C × 9 / 5 + 32 and C = (F − 32) × 5 / 9, rounded to one
        decimal place (\`String(Math.round(n * 10) / 10)\`, so 100 gives \`212\` and 100 °F gives \`37.8\`).
        An empty or non-numeric entry leaves the other field empty.

      Store only what the user typed and which scale it was in; compute the other field during render.
      The tests use \`getByLabelText('Celsius')\` and \`getByLabelText('Fahrenheit')\`.
    `,
    starter: code`
      import { useState } from 'react';

      export function TemperatureInput({ label }) {
        const [value, setValue] = useState('');
        return (
          <label>
            {label} <input value={value} onChange={(e) => setValue(e.target.value)} />
          </label>
        );
      }

      export function TemperatureConverter() {
        return (
          <div>
            <TemperatureInput label="Celsius" />
            <TemperatureInput label="Fahrenheit" />
          </div>
        );
      }
    `,
    solution: "import { useState } from 'react';\n\n" + TEMPERATURE,
    tests: [
      {
        name: 'typing Celsius fills Fahrenheit',
        code: need('TemperatureConverter') + code`
          rtl.render(h(mod.TemperatureConverter));
          await user.type(${box('Celsius')}, '100');
          assert.equal(${box('Fahrenheit')}.value, '212');
        `,
      },
      {
        name: 'typing Fahrenheit fills Celsius, rounded to one decimal',
        code: need('TemperatureConverter') + code`
          rtl.render(h(mod.TemperatureConverter));
          await user.type(${box('Fahrenheit')}, '100');
          assert.equal(${box('Celsius')}.value, '37.8');
          assert.equal(${box('Fahrenheit')}.value, '100');
        `,
      },
      {
        name: 'switching fields and clearing work',
        code: need('TemperatureConverter') + code`
          rtl.render(h(mod.TemperatureConverter));
          await user.type(${box('Celsius')}, '0');
          assert.equal(${box('Fahrenheit')}.value, '32');
          await user.clear(${box('Fahrenheit')});
          await user.type(${box('Fahrenheit')}, '50');
          assert.equal(${box('Celsius')}.value, '10');
          await user.clear(${box('Fahrenheit')});
          assert.equal(${box('Celsius')}.value, '');
        `,
      },
      {
        name: 'TemperatureInput is controlled by its props',
        code: need('TemperatureInput') + code`
          const seen = [];
          rtl.render(h(mod.TemperatureInput, { label: 'Kelvin', value: '273', onChange: (v) => seen.push(v) }));
          const input = ${box('Kelvin')};
          assert.equal(input.value, '273');
          await user.type(input, '4');
          assert.deepStrictEqual(seen, ['2734']);
          assert.equal(input.value, '273', 'the value comes from the parent, so it does not change until the parent re-renders');
        `,
      },
    ],
    previewEntry: `<mod.TemperatureConverter />`,
    hints: [
      'Two inputs that must agree cannot each own their value. Move the state up to the closest common parent.',
      'The parent stores `{ scale, value }` for the field the user typed in, and passes each child a `value` and an `onChange`.',
      'Compute the other field during render: `const fahrenheit = temp.scale === \'f\' ? temp.value : convert(temp.value, toF);`',
    ],
    explanation: code`
      Lifting state means the parent owns the single source of truth and the children are controlled: they
      display \`value\` and report changes through \`onChange\`. Storing only the typed text and its scale keeps
      the user's exact input (\`37.8\` does not overwrite what they typed in the other box) and makes the
      other field a derived value. The most common wrong approach is keeping state in each
      \`TemperatureInput\` and trying to sync them with effects or by storing both numbers: the two copies drift
      and rounding feeds back into the field the user is typing in.
    `,
  }),
  core({
    slug: 'temperature-verdict-reset',
    title: 'More consumers of the lifted state',
    skills: ['state-management'],
    prompt: code`
      Extend \`TemperatureConverter\` (keep \`TemperatureInput\` as it is). The lifted state now feeds two more
      things in the parent:

      - a \`<p role="status">\` verdict: **Water boils** when the Celsius value is at least 100, **Water
        freezes** when it is at most 0, **Water is liquid** otherwise, and empty text when there is no valid
        number,
      - a **Reset** button that clears both fields (and so the verdict).

      Typing 212 in Fahrenheit must give **Water boils**, the same as 100 in Celsius. The tests read
      \`getByRole('status')\` and click \`getByRole('button', { name: 'Reset' })\`.
    `,
    starter: "import { useState } from 'react';\n\n" + TEMPERATURE,
    solution: "import { useState } from 'react';\n\n" + CONVERT + '\n' + code`
      export function TemperatureInput({ label, value, onChange }) {
        return (
          <label>
            {label} <input value={value} onChange={(e) => onChange(e.target.value)} />
          </label>
        );
      }

      function verdict(celsius) {
        if (celsius === '') return '';
        const c = Number(celsius);
        if (c >= 100) return 'Water boils';
        if (c <= 0) return 'Water freezes';
        return 'Water is liquid';
      }

      export function TemperatureConverter() {
        const [temp, setTemp] = useState({ scale: 'c', value: '' });
        const celsius = temp.scale === 'c' ? convert(temp.value, Number) : convert(temp.value, toC);
        const shownC = temp.scale === 'c' ? temp.value : celsius;
        const fahrenheit = temp.scale === 'f' ? temp.value : convert(temp.value, toF);
        return (
          <div>
            <TemperatureInput label="Celsius" value={shownC} onChange={(value) => setTemp({ scale: 'c', value })} />
            <TemperatureInput label="Fahrenheit" value={fahrenheit} onChange={(value) => setTemp({ scale: 'f', value })} />
            <p role="status">{verdict(celsius)}</p>
            <button onClick={() => setTemp({ scale: 'c', value: '' })}>Reset</button>
          </div>
        );
      }
    `,
    tests: [
      {
        name: 'the verdict follows the Celsius field',
        code: need('TemperatureConverter') + code`
          rtl.render(h(mod.TemperatureConverter));
          assert.equal(rtl.screen.getByRole('status', { hidden: true }).textContent, '');
          await user.type(${box('Celsius')}, '100');
          assert.equal(rtl.screen.getByRole('status', { hidden: true }).textContent, 'Water boils');
          await user.clear(${box('Celsius')});
          await user.type(${box('Celsius')}, '20');
          assert.equal(rtl.screen.getByRole('status', { hidden: true }).textContent, 'Water is liquid');
          await user.clear(${box('Celsius')});
          await user.type(${box('Celsius')}, '0');
          assert.equal(rtl.screen.getByRole('status', { hidden: true }).textContent, 'Water freezes', '0 °C is freezing');
          await user.clear(${box('Celsius')});
          await user.type(${box('Celsius')}, '1');
          assert.equal(rtl.screen.getByRole('status', { hidden: true }).textContent, 'Water is liquid', '1 °C is liquid');
        `,
      },
      {
        name: 'the verdict works from Fahrenheit too',
        code: need('TemperatureConverter') + code`
          rtl.render(h(mod.TemperatureConverter));
          await user.type(${box('Fahrenheit')}, '212');
          assert.equal(rtl.screen.getByRole('status', { hidden: true }).textContent, 'Water boils');
          await user.clear(${box('Fahrenheit')});
          await user.type(${box('Fahrenheit')}, '14');
          assert.equal(rtl.screen.getByRole('status', { hidden: true }).textContent, 'Water freezes');
        `,
      },
      {
        name: 'Reset clears both fields and the verdict',
        code: need('TemperatureConverter') + code`
          rtl.render(h(mod.TemperatureConverter));
          await user.type(${box('Fahrenheit')}, '50');
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Reset' }));
          assert.equal(${box('Celsius')}.value, '');
          assert.equal(${box('Fahrenheit')}.value, '');
          assert.equal(rtl.screen.getByRole('status', { hidden: true }).textContent, '');
        `,
      },
      {
        name: 'conversion still works in both directions',
        code: need('TemperatureConverter') + code`
          rtl.render(h(mod.TemperatureConverter));
          await user.type(${box('Celsius')}, '37');
          assert.equal(${box('Fahrenheit')}.value, '98.6');
          await user.clear(${box('Fahrenheit')});
          await user.type(${box('Fahrenheit')}, 'abc');
          assert.equal(${box('Celsius')}.value, '');
          assert.equal(rtl.screen.getByRole('status', { hidden: true }).textContent, '');
        `,
      },
    ],
    previewEntry: `<mod.TemperatureConverter />`,
    hints: [
      'Because the state already lives in the parent, the verdict and the Reset button can sit right next to it.',
      'Derive the Celsius number from the state whichever field was typed in, and compute the verdict from it during render.',
      'Reset is one state update: `setTemp({ scale: \'c\', value: \'\' })`. Both inputs follow because they are controlled.',
    ],
    explanation: code`
      Once state is lifted, any number of components can read it: the two inputs, the verdict and the Reset
      button all work from the same \`{ scale, value }\`. The verdict is derived during render, so it agrees with
      both fields by construction, and Reset needs one update because the inputs have no state of their own.
      The most common wrong approach is computing the verdict from \`temp.value\` directly, which treats
      212 typed in Fahrenheit as 212 °C; convert to one scale first, then decide.
    `,
  }),
];

export default {
  'usestate-semantics': usestateSemantics,
  'immutable-updates': immutableUpdates,
  reducers,
  'derived-state': derivedState,
  'effects-thinking': effectsThinking,
  'cleanup-and-lifecycle': cleanupAndLifecycle,
  'fetch-lifecycle': fetchLifecycle,
  'lifting-state': liftingState,
};
