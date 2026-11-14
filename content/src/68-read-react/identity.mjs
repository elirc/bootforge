import { lesson, module_, matchEx, stepsEx, writtenEx, quiz, retrieve, code } from '../_lib.mjs';
import { hunt, huntFix, spotFix, fixEx, checkedQuiz, traceViz, annotateViz, fence } from '../_reading.mjs';
import { TWINS } from './twins.mjs';
import { TEST_ITEMS } from './tests.mjs';
import { EXPLAIN_BACKS } from './explain-backs.mjs';

const C = 'read-react';
const M = 'identity';
const ref = (lessonId, slug) => `${C}/${M}/${lessonId}/${slug}`;
const SIM_NOTE = '\n\n*The last lines drive the simulated render: read `sim.click("x")` as "the user clicks x".*';

// ---------------------------------------------------------------- lesson: keys
const ROWS = code`
  import { useState } from 'react';

  function Row({ task, onDone }) {
    const [open, setOpen] = useState(false);
    return (
      <li>
        <button onClick={() => setOpen(!open)}>{open ? 'v' : '>'} {task.title}</button>
        {open && <em> notes: {task.notes}</em>}
        <button onClick={() => onDone(task.id)}>done {task.id}</button>
      </li>
    );
  }

  function Tasks() {
    const [tasks, setTasks] = useState([
      { id: 'a', title: 'Ship', notes: 'Friday' },
      { id: 'b', title: 'Test', notes: 'staging' },
      { id: 'c', title: 'Docs', notes: 'README' },
    ]);
    const done = (id) => setTasks(tasks.filter((t) => t.id !== id));
    return <ul>{tasks.map((t, i) => <Row key={i} task={t} onDone={done} />)}</ul>;
  }

  sim.render(<Tasks />);
  sim.click('> Test');
  sim.click('done a');
`;

const keysMd = `
## Keys decide which state belongs to which row

> **Recap** from [Rendering lists](/lesson/react-fundamentals/lists-and-state-concepts/rendering-lists): list items get stable keys from data ids, never array indexes, when the list can change. This lesson shows exactly where the state goes when that rule is broken, and how a key can be changed on purpose.

When a component renders a list, React matches each child to an existing component instance **by key** (or by position, if there is no key). The instance carries its state with it: open/closed toggles, input drafts, animations, effect subscriptions. So when you read a list, ask: **if an item is inserted, removed or reordered, does each key still point at the same item?**

- \`key={item.id}\`: state follows the item.
- \`key={index}\`: state follows the **position**. Remove the first item, and every row's state shifts to the next item.
- A key that changes on every render (\`key={Math.random()}\`): every row remounts every time, losing all its state.

### Worked example: index keys move state to the wrong row

${await traceViz({
  title: 'Open "Test", then finish "Ship"',
  lang: 'jsx',
  react: true,
  code: ROWS,
  probes: { 5: ['task.title', 'open'], 25: [], 26: [] },
  notes: {
    5: ['Mount: row for Ship (key 0).', 'Row for Test (key 1).', 'Row for Docs (key 2).', 'Only the instance with key 1 re-renders: its own state changed, so the other rows bail out. `open` is now `true`.', 'After "done a", the instance with key 0 renders **Test**, with its own `open: false`.', 'The instance with key 1 now renders **Docs**, and it still has `open: true`.'],
    25: 'The user expands the "Test" row.',
    26: 'Ship is finished and removed. Watch where the open state goes.',
  },
  maxSteps: 40,
})}

After removing "Ship", the expanded row is **Docs**, not Test. The open state belonged to the instance with key \`1\`, and key 1 now renders the second remaining item. With \`key={t.id}\`, the instance for \`b\` keeps its state and the one for \`a\` unmounts.

### Common mistakes

- \`key={index}\` on lists that can be reordered, filtered, or have items removed from anywhere but the end.
- Generating keys during render (\`crypto.randomUUID()\`, \`Math.random()\`), which remounts everything on every render.
- Forgetting that a key can be used on purpose: \`<Editor key={doc.id} />\` resets all of the editor's state when the document changes.
`;

const keys = lesson('keys', 'Keys & Component Identity', keysMd, [
  retrieve('react-fundamentals/lists-and-state-concepts/stable-keys', await spotFix({
    slug: 'spot-index-key-drafts', title: 'A comment jumps to another row', lang: 'jsx', skills: ['code-reading', 'debugging', 'react-rendering'],
    prompt: 'Each invoice row has a draft comment box. A user types "late" as the comment on **INV-2**, then deletes INV-1, and the comment jumps to **INV-3**. Click the line that causes it.',
    code: code`
      import { useState } from 'react';

      function InvoiceRow({ invoice, onDelete }) {
        const [draft, setDraft] = useState('');
        return (
          <li>
            {invoice.number} [{draft}]
            <input aria-label={'comment ' + invoice.number} value={draft} onChange={(e) => setDraft(e.target.value)} />
            <button onClick={() => onDelete(invoice.number)}>delete {invoice.number}</button>
          </li>
        );
      }

      function Invoices() {
        const [list, setList] = useState([{ number: 'INV-1' }, { number: 'INV-2' }, { number: 'INV-3' }]);
        const remove = (n) => setList((xs) => xs.filter((x) => x.number !== n));
        return (
          <ul>
            {list.map((inv, index) => (
              <InvoiceRow key={index} invoice={inv} onDelete={remove} />
            ))}
          </ul>
        );
      }
    `,
    fixed: code`
      import { useState } from 'react';

      function InvoiceRow({ invoice, onDelete }) {
        const [draft, setDraft] = useState('');
        return (
          <li>
            {invoice.number} [{draft}]
            <input aria-label={'comment ' + invoice.number} value={draft} onChange={(e) => setDraft(e.target.value)} />
            <button onClick={() => onDelete(invoice.number)}>delete {invoice.number}</button>
          </li>
        );
      }

      function Invoices() {
        const [list, setList] = useState([{ number: 'INV-1' }, { number: 'INV-2' }, { number: 'INV-3' }]);
        const remove = (n) => setList((xs) => xs.filter((x) => x.number !== n));
        return (
          <ul>
            {list.map((inv, index) => (
              <InvoiceRow key={inv.number} invoice={inv} onDelete={remove} />
            ))}
          </ul>
        );
      }
    `,
    lang: 'jsx',
    check: { driver: `sim.render(<Invoices />);\nsim.type('comment INV-2', 'late');\nsim.click('delete INV-1');\nconsole.log(sim.text().replace(/delete INV-\\d/g, ''));`, buggy: 'INV-2 []INV-3 [late]', fixed: 'INV-2 [late]INV-3 []' },
    hints: ['Which instance of `InvoiceRow` holds the draft "late"? Identify it by its key.', 'After INV-1 is removed, which invoice does that key render?'],
    explanation: 'The draft lives in the instance with key `1` (the second position). After INV-1 is deleted, position 1 renders INV-3, so INV-3 inherits the draft. That reads `INV-2 []INV-3 [late]` on screen, instead of `INV-2 [late]INV-3 []`. Keying by the stable `inv.number` keeps each draft with its own invoice. Index keys are only safe for lists that never reorder or remove items from the middle.',
  })),
  fixEx({
    slug: 'fix-index-key-drafts', title: 'Fix it in React: a comment jumps to another row', difficulty: 2, tier: 'core', language: 'jsx',
    skills: ['code-reading', 'debugging', 'react-rendering'],
    prompt: 'This is the invoice list from "A comment jumps to another row", exported as `Invoices` for real React. Fix it so each draft comment stays with its own invoice when another invoice is deleted.',
    buggy: code`
      import { useState } from 'react';

      function InvoiceRow({ invoice, onDelete }) {
        const [draft, setDraft] = useState('');
        return (
          <li>
            {invoice.number} [{draft}]
            <input aria-label={'comment ' + invoice.number} value={draft} onChange={(e) => setDraft(e.target.value)} />
            <button onClick={() => onDelete(invoice.number)}>delete {invoice.number}</button>
          </li>
        );
      }

      export function Invoices() {
        const [list, setList] = useState([{ number: 'INV-1' }, { number: 'INV-2' }, { number: 'INV-3' }]);
        const remove = (n) => setList((xs) => xs.filter((x) => x.number !== n));
        return (
          <ul>
            {list.map((inv, index) => (
              <InvoiceRow key={index} invoice={inv} onDelete={remove} />
            ))}
          </ul>
        );
      }
    `,
    fixed: code`
      import { useState } from 'react';

      function InvoiceRow({ invoice, onDelete }) {
        const [draft, setDraft] = useState('');
        return (
          <li>
            {invoice.number} [{draft}]
            <input aria-label={'comment ' + invoice.number} value={draft} onChange={(e) => setDraft(e.target.value)} />
            <button onClick={() => onDelete(invoice.number)}>delete {invoice.number}</button>
          </li>
        );
      }

      export function Invoices() {
        const [list, setList] = useState([{ number: 'INV-1' }, { number: 'INV-2' }, { number: 'INV-3' }]);
        const remove = (n) => setList((xs) => xs.filter((x) => x.number !== n));
        return (
          <ul>
            {list.map((inv, index) => (
              <InvoiceRow key={inv.number} invoice={inv} onDelete={remove} />
            ))}
          </ul>
        );
      }
    `,
    tests: [
      { name: 'a draft stays with its invoice after a delete', code: `
        assert.equal(typeof mod.Invoices, 'function', 'export Invoices');
        const h = React.createElement; const { screen, fireEvent } = rtl;
        rtl.render(h(mod.Invoices));
        fireEvent.change(screen.getByLabelText('comment INV-2'), { target: { value: 'late' } });
        fireEvent.click(screen.getByRole('button', { name: 'delete INV-1' }));
        assert.equal(screen.getByLabelText('comment INV-2').value, 'late');
        assert.equal(screen.getByLabelText('comment INV-3').value, '');
        assert.equal(screen.queryByLabelText('comment INV-1'), null);` },
      { name: 'deleting the last row leaves the other drafts alone', code: `
        const h = React.createElement; const { screen, fireEvent } = rtl;
        rtl.render(h(mod.Invoices));
        fireEvent.change(screen.getByLabelText('comment INV-1'), { target: { value: 'paid' } });
        fireEvent.click(screen.getByRole('button', { name: 'delete INV-3' }));
        assert.equal(screen.getByLabelText('comment INV-1').value, 'paid');
        assert.equal(screen.getAllByRole('listitem').length, 2);` },
    ],
    hints: ['Which instance holds the draft, identified by its key?', 'Key each row by something that belongs to the invoice, not to its position.'],
    explanation: 'With \`key={inv.number}\`, React keeps each \`InvoiceRow\` instance, and its draft, with its invoice. The second test shows why index keys survive casual testing: deleting the **last** row works even with index keys, so only a delete from the start or middle reveals the bug. Real React and the simulator agree on this one.',
  }),
  await checkedQuiz({
    slug: 'quiz-key-reset', title: 'Changing a key on purpose', difficulty: 2, skills: ['code-reading', 'react-rendering'],
    prompt: 'The form below is keyed by `formId`. After typing and then clicking **New form**, what does the screen show, and how many times did `Form` mount?' + SIM_NOTE + '\n\n' + fence(code`
      import { useState } from 'react';

      let mounts = 0;
      function Form() {
        const [name, setName] = useState(() => { mounts++; return ''; });
        return <input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />;
      }

      function Page() {
        const [formId, setFormId] = useState(1);
        return (
          <div>
            <Form key={formId} />
            <button onClick={() => setFormId(formId + 1)}>New form</button>
          </div>
        );
      }

      sim.render(<Page />);
      sim.type('Name', 'Kim');
      sim.click('New form');
      console.log(sim.text(), mounts);
    `, 'jsx'),
    run: { title: 'a key change remounts', lang: 'jsx', react: true, code: code`
      import { useState } from 'react';

      let mounts = 0;
      function Form() {
        const [name, setName] = useState(() => { mounts++; return ''; });
        return <input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />;
      }

      function Page() {
        const [formId, setFormId] = useState(1);
        return (
          <div>
            <Form key={formId} />
            <button onClick={() => setFormId(formId + 1)}>New form</button>
          </div>
        );
      }

      sim.render(<Page />);
      sim.type('Name', 'Kim');
      sim.click('New form');
      console.log(sim.text(), mounts);
    `, probes: { 6: ['name'] } },
    options: ['New form 2', 'New form 1', 'KimNew form 1', 'KimNew form 2'],
    answer: 'New form 2',
    hints: ['A different key means a different component instance.', 'A lazy initializer `useState(() => ...)` runs once per mount.'],
    explanation: 'Changing `key` from 1 to 2 tells React that this is a **new** `Form`. The old instance (with "Kim") unmounts and a fresh one mounts with an empty name, so the lazy initializer runs a second time: `mounts` is 2. (Inputs have no text content, so only the button text shows.) "Reset this subtree" by changing its key is a deliberate, common pattern. Recognize it when you read it.',
  }),
  await checkedQuiz({
    slug: 'quiz-memo-inline-callback', title: 'Does memo help here?', difficulty: 2, skills: ['code-reading', 'react-rendering', 'memoization'],
    reviewOf: ref('keys', 'spot-index-key-drafts'),
    prompt: 'Every `Row` is wrapped in `memo`. The user toggles the theme twice. How many times did each row render in total, and what is printed?' + SIM_NOTE + '\n\n' + fence(code`
      import { useState, useCallback, memo } from 'react';

      const renders = { plain: 0, stable: 0 };
      const Row = memo(function Row({ label, onPick }) {
        renders[label]++;
        return <li onClick={onPick}>{label}</li>;
      });

      function List() {
        const [dark, setDark] = useState(false);
        const pickStable = useCallback(() => console.log('picked'), []);
        return (
          <div>
            <button onClick={() => setDark(!dark)}>Theme</button>
            <ul>
              <Row label="plain" onPick={() => console.log('picked')} />
              <Row label="stable" onPick={pickStable} />
            </ul>
          </div>
        );
      }

      sim.render(<List />);
      sim.click('Theme');
      sim.click('Theme');
      console.log(renders.plain, renders.stable);
    `, 'jsx'),
    run: { title: 'memo and callback identity', lang: 'jsx', react: true, code: code`
      import { useState, useCallback, memo } from 'react';

      const renders = { plain: 0, stable: 0 };
      const Row = memo(function Row({ label, onPick }) {
        renders[label]++;
        return <li onClick={onPick}>{label}</li>;
      });

      function List() {
        const [dark, setDark] = useState(false);
        const pickStable = useCallback(() => console.log('picked'), []);
        return (
          <div>
            <button onClick={() => setDark(!dark)}>Theme</button>
            <ul>
              <Row label="plain" onPick={() => console.log('picked')} />
              <Row label="stable" onPick={pickStable} />
            </ul>
          </div>
        );
      }

      sim.render(<List />);
      sim.click('Theme');
      sim.click('Theme');
      console.log(renders.plain, renders.stable);
    `, probes: { 5: ['label'] } },
    options: ['3 1', '1 1', '3 3', '1 3'],
    answer: '3 1',
    hints: ['`memo` skips a render only if **every** prop is `Object.is`-equal to last time.', 'An inline arrow is a new function on every render. `useCallback(fn, [])` returns the same one.'],
    explanation: 'The "plain" row gets a brand-new arrow on every `List` render, so `memo`\'s comparison fails and it renders 3 times (mount + 2 toggles). The "stable" row gets the same `useCallback` function each time, so it renders only on mount. When you read `memo`, check every prop for identity: one inline object or arrow makes it useless.',
  }),
  await spotFix({
    slug: 'spot-stale-callback', title: 'Save sends the old title', lang: 'jsx', skills: ['code-reading', 'debugging', 'closures'],
    prompt: 'Users type a new title and click **Save**, but the saved value is the title from when the page loaded: after typing "Q4 plan", the log shows `saving: Untitled`. Click the line that causes it.',
    code: code`
      import { useState, useCallback } from 'react';

      function TitleEditor({ onSave }) {
        const [title, setTitle] = useState('Untitled');
        const save = useCallback(() => {
          onSave(title.trim());
        }, [onSave]);
        return (
          <div>
            <input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <button onClick={save}>Save</button>
          </div>
        );
      }

      const log = (t) => console.log('saving:', t);
    `,
    fixed: code`
      import { useState, useCallback } from 'react';

      function TitleEditor({ onSave }) {
        const [title, setTitle] = useState('Untitled');
        const save = useCallback(() => {
          onSave(title.trim());
        }, [onSave, title]);
        return (
          <div>
            <input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <button onClick={save}>Save</button>
          </div>
        );
      }

      const log = (t) => console.log('saving:', t);
    `,
    lang: 'jsx',
    check: { driver: `sim.render(<TitleEditor onSave={log} />);\nsim.type('Title', ' Q4 plan ');\nsim.click('Save');`, buggy: 'saving: Untitled', fixed: 'saving: Q4 plan' },
    hints: ['`useCallback` returns the **same** function until a dependency changes. Which render\'s `title` does that function see?'],
    explanation: '`useCallback` keeps the function from the first render because `title` is missing from its deps (line 7), so the callback closes over `"Untitled"` forever. It is the same stale-closure bug as an effect with missing deps. Every value the callback reads must be listed. (For "always read the latest" without re-creating the function, use the updater form or a ref.)',
  }),
  matchEx({
    slug: 'match-identity', title: 'Identity in React code', skills: ['code-reading', 'react-rendering'],
    prompt: 'Match each line to its effect on component identity or re-rendering.',
    pairs: [
      ['`items.map((x, i) => <Row key={i} />)`', 'State follows the position'],
      ['`items.map((x) => <Row key={x.id} />)`', 'State follows the item'],
      ['`<Row key={Math.random()} />`', 'Remounts on every render'],
      ['`<Editor key={doc.id} />`', 'Resets editor state per document'],
      ['`<Memo onClick={() => go(id)} />`', 'memo never skips'],
    ],
    explanation: 'Keys decide *which* instance renders an item; prop identity decides *whether* a memoized instance renders at all. Both are visible in the JSX.',
  }),
  EXPLAIN_BACKS['identity/keys'],
]);

// ---------------------------------------------------------------- lab: checkout form
const FORM = code`
  import { useState, useEffect, useMemo } from 'react';

  const PRICES = { basic: 900, pro: 2900 };
  const COUPONS = { SPRING: 0.1, VIP: 0.25 };

  function Checkout({ onSubmit }) {
    const [plan, setPlan] = useState('basic');
    const [seats, setSeats] = useState(1);
    const [coupon, setCoupon] = useState('');
    const [errors, setErrors] = useState({});
    const [submitting, setSubmitting] = useState(false);

    const subtotal = PRICES[plan] * seats;
    const discount = COUPONS[coupon.trim().toUpperCase()] ?? 0;
    const total = useMemo(() => Math.round(subtotal * (1 - discount)), [subtotal, discount]);

    useEffect(() => {
      setErrors((e) => ({ ...e, coupon: coupon && !discount ? 'Unknown coupon' : undefined }));
    }, [coupon, discount]);

    async function handleSubmit(e) {
      e.preventDefault();
      if (seats < 1 || seats > 50) return setErrors((x) => ({ ...x, seats: '1 to 50 seats' }));
      if (errors.coupon || submitting) return;
      setSubmitting(true);
      await onSubmit({ plan, seats, coupon: discount ? coupon.trim().toUpperCase() : null, total });
      setSubmitting(false);
    }

    return (
      <form aria-label="checkout" onSubmit={handleSubmit}>
        <select name="plan" value={plan} onChange={(e) => setPlan(e.target.value)}><option value="basic">Basic</option><option value="pro">Pro</option></select>
        <input name="seats" value={seats} onChange={(e) => setSeats(Number(e.target.value))} />
        <input name="coupon" value={coupon} onChange={(e) => setCoupon(e.target.value)} />
        <p>Total: {(total / 100).toFixed(2)}</p>
        {errors.seats && <p>{errors.seats}</p>}
        {errors.coupon && <p>{errors.coupon}</p>}
        <button disabled={submitting}>Pay</button>
      </form>
    );
  }
`;
const SUBMIT = `const sent = [];\nconst submit = async (order) => { sent.push(order); };`;

const labMd = `
## Bug hunt: a checkout form

Forms concentrate everything from this course: several pieces of state, derived values, an effect that keeps errors in sync, and an async submit. Build the map first. For each piece of state, ask who sets it, and what reads it.

${annotateViz({
  title: 'Checkout.jsx',
  lang: 'jsx',
  code: FORM,
  regions: [
    { lines: [3, 4], kind: 'note', label: 'Static data', note: 'Prices in cents; coupons as discount fractions.' },
    { lines: [7, 11], kind: 'state', label: 'Five state slots', note: 'Three inputs, an errors object, and a submitting flag.' },
    { lines: [13, 15], kind: 'flow', label: 'Derived values', note: 'Recomputed each render from state, so they are never stored and never stale.' },
    { lines: [17, 19], kind: 'state', label: 'Error sync effect', note: 'Recomputes only the coupon error, keeping other errors.' },
    { lines: [21, 28], kind: 'io', label: 'Submit', note: 'Validate, guard double-submits, send a normalized order, reset the flag.' },
    { lines: [30, 40], kind: 'io', label: 'Markup', note: 'Error messages render only when present.' },
  ],
})}

${await traceViz({
  title: 'Choose pro, 3 seats, coupon "spring", pay',
  lang: 'jsx',
  react: true,
  code: FORM + `\n\n${SUBMIT}\nsim.render(<Checkout onSubmit={submit} />);\nsim.type('plan', 'pro');\nsim.type('seats', '3');\nsim.type('coupon', 'spring');\nawait sim.act(async () => sim.submit('checkout'));\nconsole.log(JSON.stringify(sent));`,
  probes: { 15: ['plan', 'seats', 'subtotal', 'discount'], 22: ['errors'], 26: ['coupon.trim().toUpperCase()', 'total'] },
  notes: {
    15: ['First render with the defaults: 900 cents.', 'The coupon effect ran after mount and stored a **new** `errors` object, which costs an extra render. (A hint for the review below.)', 'Plan changed: 2900.', 'Three seats: 8700.', 'The coupon is case-insensitive: "spring" → SPRING → 10%.', 'The coupon effect ran again (no error), and stored another new object.', 'Submitting: the button is disabled.', 'Done: the flag is reset.'],
    22: 'Submit handler: `errors.coupon` is `undefined`, so validation passes.',
    26: 'The order is normalized before it is sent: uppercased coupon, total in cents.',
  },
  maxSteps: 60,
})}
`;

// Decoys (D-02): harmless edits, a different set per hunt variant, so a hunt can't be solved by diffing.
const CHECKOUT_DECOYS = [
  { from: 'const subtotal = PRICES[plan] * seats;', to: 'const subtotal = seats * PRICES[plan];' },
  { rename: ['handleSubmit', 'onPay'] },
  { from: "const [coupon, setCoupon] = useState('');\n  const [errors, setErrors] = useState({});", to: "const [errors, setErrors] = useState({});\n  const [coupon, setCoupon] = useState('');" },
  { from: 'COUPONS[coupon.trim().toUpperCase()] ?? 0;', to: 'COUPONS[coupon.trim().toUpperCase()] || 0;' },
];

const checkoutHunts = await hunt(FORM, { lang: 'jsx', decoys: CHECKOUT_DECOYS }, [
  { slug: 'spot-errors-overwritten', title: 'The seat error vanishes', skills: ['forms'],
    from: "setErrors((e) => ({ ...e, coupon: coupon && !discount ? 'Unknown coupon' : undefined }));", to: "setErrors({ coupon: coupon && !discount ? 'Unknown coupon' : undefined });",
    prompt: 'Enter 0 seats and click **Pay**: "1 to 50 seats" appears. Then type a valid coupon, and the seat error disappears, although seats is still 0. Click the line that causes it.',
    driver: `${SUBMIT}\nsim.render(<Checkout onSubmit={submit} />);\nsim.type('seats', '0');\nsim.submit('checkout');\nconsole.log(sim.text().includes('1 to 50 seats'));\nsim.type('coupon', 'VIP');\nconsole.log(sim.text().includes('1 to 50 seats'));`, buggy: 'true\nfalse', fixed: 'true\ntrue',
    hints: ['Two different places write to `errors`. Does each one keep what the other wrote?'],
    explanation: 'The coupon effect replaces the whole `errors` object with `{ coupon }`, wiping the `seats` error that the submit handler set. When several writers share one state object, each must merge (`(e) => ({ ...e, coupon })`), or the state should be split into separate slots. The bug shows up only in a specific sequence, which is why reading for "who writes this?" beats clicking around.' },
  { slug: 'spot-coupon-memo-deps', title: 'The total ignores the coupon', skills: ['memoization'],
    from: '[subtotal, discount]);', to: '[subtotal]);',
    prompt: 'Choosing a plan updates the total, but applying a coupon doesn\'t: with basic × 1 and coupon `VIP`, the total still reads `9.00` instead of `6.75`. Click the line that causes it.',
    driver: `${SUBMIT}\nsim.render(<Checkout onSubmit={submit} />);\nsim.type('coupon', 'VIP');\nconsole.log(sim.text().match(/Total: [\\d.]+/)[0]);`, buggy: 'Total: 9.00', fixed: 'Total: 6.75',
    hints: ['`useMemo` recomputes only when a dependency changes. What does the computation read?'],
    explanation: 'The memoized total reads `discount` but lists only `[subtotal]`, so a coupon change never recomputes it, and it shows the cached value from before. Missing deps in `useMemo` produce stale *values*, just as they produce stale closures in effects and callbacks. (Here the memo is unnecessary anyway: the math is trivial. Deleting `useMemo` would also fix it.)' },
  { slug: 'spot-double-submit', title: 'Two charges from one double-click', skills: ['idempotency'],
    from: 'if (errors.coupon || submitting) return;', to: 'if (errors.coupon) return;',
    prompt: 'A user double-clicks **Pay** and is charged twice. The code has a `submitting` guard, yet two orders are sent. Click the line that removes the protection.',
    driver: `const sent = [];\nlet release;\nconst submit = (order) => { sent.push(order); return new Promise((r) => { release = r; }); };\nsim.render(<Checkout onSubmit={submit} />);\nsim.submit('checkout');\nsim.submit('checkout');\nrelease();\nawait null;\nconsole.log(sent.length);`, buggy: '2', fixed: '1',
    hints: ['A disabled button helps with real clicks, but the handler must also refuse a second submit on its own.', 'Which line decides whether a second submit returns early?'],
    explanation: 'The early return no longer checks `submitting`, so a second submit that arrives before the first finishes sends another order. (The disabled button only helps after a re-render, and submits can arrive by keyboard or by a fast double event.) Guard in the handler, and for payments, also send an idempotency key so the server can drop duplicates.' },
]);
const checkoutHunt = Object.fromEntries(checkoutHunts.map((e) => [e.id, e]));

const lab = lesson('checkout-hunt', 'Bug Hunt: A Checkout Form', labMd, [
  checkoutHunt['spot-errors-overwritten'],
  checkoutHunt['spot-coupon-memo-deps'],
  retrieve('forms-ux/submission-wizards/submission-states', checkoutHunt['spot-double-submit']),
  huntFix(checkoutHunts, 'spot-errors-overwritten', TWINS['spot-errors-overwritten']),
  ...TEST_ITEMS['identity/checkout-hunt'],
  stepsEx({
    slug: 'walk-submit-flow', title: 'Read the submit handler', skills: ['code-reading', 'forms', 'async-control-flow'],
    prompt: 'Read `handleSubmit` from the original form (lines 21–28 of the map) and predict its behavior.',
    steps: [
      { text: 'Line 22 stops the browser\'s default form navigation. Line 23 validates seats; note that it **returns** the result of `setErrors`, which is just a short way to stop.',
        question: 'Seats is 0 and the coupon is unknown. What does one submit do?', options: ['Shows the seat error and sends nothing', 'Sends the order with the coupon left empty', 'Sets both the seat and the coupon errors', 'Throws, because `setErrors` returns undefined'], answer: 0 },
      { text: 'Validation order matters: the seat check returns before the coupon check is reached. The coupon error, though, is already on screen, because the effect computes it while you type.',
        question: 'Valid input. `onSubmit` takes 2 s and then **rejects**. What happens to `submitting`?', options: ['It stays true, so Pay stays disabled', 'It goes back to false in the next render', 'The form resets all of its fields to defaults', 'React catches the rejection and resets it'], answer: 0 },
      { text: '`await onSubmit(...)` throws, so line 27 never runs, and the form is stuck "submitting" with no error shown. The fix is `try { … } finally { setSubmitting(false) }`, plus a `catch` that shows a message.',
        question: 'What does the order contain if the coupon box holds `" vip "`?', options: ['coupon: "VIP", and total includes 25% off', 'coupon: " vip "', 'coupon: null', 'coupon: "vip"'], answer: 0 },
      { text: 'The coupon is trimmed and uppercased both for the lookup and in the payload, so the server receives a normalized `"VIP"`. Reading the submit path end to end turned up one real bug (stuck after a failure) and confirmed one deliberate behavior (normalization).' },
    ],
    explanation: 'For any async handler, trace three paths: validation failure, success, and rejection. The rejection path is the one most often unhandled.',
  }),
  writtenEx({
    slug: 'review-checkout', title: 'Review the checkout form', difficulty: 3, format: 'pr-review', skills: ['code-reading', 'forms'],
    prompt: 'You are reviewing the **original** checkout form from this lesson\'s code map before it ships. Write a review: list the real problems you would block on, and the ones you would merely suggest. Consider the submit path, the effect, and what happens with odd inputs (`seats` field cleared, typing "abc", a decimal).',
    starter: 'Blocking:\n\nSuggestions:\n\nQuestions:\n',
    solution: 'Blocking: (1) A rejected `onSubmit` leaves `submitting` true forever with no error shown. Wrap it in try/finally and show a message. (2) `Number(e.target.value)` turns "" into 0 and "abc" into NaN; NaN passes `seats < 1 || seats > 50` (both comparisons are false), so a NaN-seat order with total NaN can be submitted. Validate `Number.isInteger(seats)`. Decimals like 2.5 also pass. Suggestions: the coupon error is derived from state, so compute it during render instead of syncing it with an effect (that removes a render and the merge risk). Send an idempotency key with the payment. Questions: should the total shown come from the server, to avoid price drift?',
    rubric: [
      { id: 'stuck-submitting', label: 'Identifies that a rejected onSubmit leaves submitting true (no try/finally).' },
      { id: 'nan-seats', label: 'Notices that Number() on the seats input allows NaN or decimals past the range check.' },
      { id: 'derived-error', label: 'Suggests deriving the coupon error during render instead of syncing it in an effect, or otherwise flags the effect as unnecessary.' },
      { id: 'prioritized', label: 'Separates blocking issues from suggestions.' },
    ],
    hints: ['Evaluate `NaN < 1 || NaN > 50`.', 'Follow `handleSubmit` when `onSubmit` rejects.'],
    explanation: 'Good reviews come from tracing inputs and failure paths, not from style preferences. NaN slipping through a range check is a classic: every comparison with NaN is false.',
  }),
  quiz({
    slug: 'quiz-nan-range', title: 'Does NaN pass the range check?', difficulty: 2, skills: ['code-reading', 'crud-validation'],
    reviewOf: ref('checkout-hunt', 'review-checkout'),
    prompt: 'In the original form, the user types `abc` into the seats field, so `seats` becomes `Number("abc")`. What does `handleSubmit` do on line 23?',
    options: ['Passes the check: `NaN < 1 || NaN > 50` is false', 'Shows the "1 to 50 seats" error under the field', 'Throws a TypeError while comparing NaN to a number', 'Coerces NaN to 0, so the check fails'],
    answer: 0,
    hints: ['Every comparison with NaN returns false.'],
    explanation: '`NaN < 1` and `NaN > 50` are both `false`, so the guard does not trigger, and an order with NaN seats (and a NaN total) can be submitted. Range checks must also check the type: `!Number.isInteger(seats) || seats < 1 || seats > 50`.',
  }),
  EXPLAIN_BACKS['identity/checkout-hunt'],
]);

export default module_(M, 'Identity, Keys & a Form Bug Hunt', [keys, lab]);
