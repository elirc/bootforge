// Explain-back items for react-fundamentals (wave 15 core template, agent c06).
// One short written item per core lesson: the learner explains the mechanism in 2–3 sentences and checks the
// answer against the rubric. Each is marked core, so the lesson's derived core shrinks to keep it at five items.
// Appended to their lessons by the course file, after components.mjs.
import { writtenEx } from '../_lib.mjs';

const explain = ({ slug, title, prompt, rubric, solution, hint, explanation, skills = ['react-rendering'] }) =>
  writtenEx({ slug, title, prompt, rubric, solution, difficulty: 2, tier: 'core', skills, hints: [hint], explanation });

export default {
  'elements-and-jsx': [
    explain({
      slug: 'explain-jsx-compiles',
      title: 'Explain it: what JSX turns into',
      prompt: 'In 2–3 sentences, explain what `<a href={url}>Docs</a>` becomes after compilation, and why writing `href="{url}"` is a bug.',
      rubric: [
        { id: 'call-object', label: 'Says JSX compiles to a function call (createElement / h) that returns a plain object describing the element.' },
        { id: 'props-children', label: 'Places `href` in the props object and the text `Docs` in children.' },
        { id: 'quotes-literal', label: 'Explains that quotes make a literal string, so the link points at the text "{url}" instead of the value.' },
      ],
      solution:
        "It becomes a call like `h('a', { href: url }, 'Docs')`, which returns a plain object: type 'a', props `{ href: url }`, children `['Docs']`. Braces switch back to JavaScript, so `url` is evaluated. With quotes, `href` is the literal string \"{url}\" and the link goes nowhere useful.",
      hint: 'Write the object the element becomes, then ask what is inside its props.',
      explanation:
        'JSX is function calls in costume. Once you can say what object a tag compiles to, attribute bugs like quoted expressions and `class` vs `className` stop being mysteries.',
    }),
  ],
  'components-and-props': [
    explain({
      slug: 'explain-props-readonly',
      title: 'Explain it: why props are read-only',
      prompt: 'In 2–3 sentences, explain why a component must not change its props (for example `props.items.push(x)`), and what it should do instead.',
      rubric: [
        { id: 'shared-object', label: 'Says props are the parent\'s values passed by reference, so a change leaks into the parent and other renders.' },
        { id: 'pure', label: 'States that a component should be a pure function: same props in, same output, no side effects.' },
        { id: 'instead', label: 'Says to compute a new value locally (copy, map, filter) or ask the parent to change its state via a callback.' },
      ],
      solution:
        'Props are the parent\'s own objects passed by reference, so pushing into `props.items` changes the parent\'s data behind its back and the next render sees different input. A component should be a pure function of its props. Build a new array locally, or call a callback so the parent updates its state.',
      hint: 'Who owns the array that `props.items` points to?',
      explanation:
        'Purity is what lets React render a component any number of times and get the same tree. The moment a component edits its input, renders stop being repeatable and bugs depend on render order.',
    }),
  ],
  'composition-and-children': [
    explain({
      slug: 'explain-children-slot',
      title: 'Explain it: why `children` beats a `body` prop',
      prompt: 'In 2–3 sentences, explain what the `children` prop is and why a `Card` that renders `children` is more reusable than one that takes a `body` string.',
      rubric: [
        { id: 'what-children', label: 'Says `children` holds whatever the caller nests between the opening and closing tags.' },
        { id: 'any-content', label: 'Explains that the card only places it, so callers can pass any elements (lists, forms, buttons), not just text.' },
        { id: 'no-new-props', label: 'Notes that new uses need no new props or changes to Card.' },
      ],
      solution:
        "`children` is whatever the caller nests inside `<Card>...</Card>`: text, elements or other components. Card only decides where it goes, so one Card can hold a list, a form or a chart. A `body` string prop only fits text, and every new use would need another prop.",
      hint: 'What can a caller put inside `<Card>…</Card>` that a string prop cannot carry?',
      explanation:
        'Composition moves decisions to the caller. A wrapper that places `children` stays small while its uses multiply; a wrapper that tries to know every kind of content grows a prop per feature.',
    }),
  ],
  'conditional-rendering': [
    explain({
      slug: 'explain-zero-and',
      title: 'Explain it: the && zero trap',
      prompt: 'In 2–3 sentences, explain why `{count && <Badge count={count} />}` shows a stray `0` when `count` is 0, and how to fix it.',
      rubric: [
        { id: 'and-returns', label: 'Says `a && b` returns `a` itself when `a` is falsy, so the expression evaluates to the number 0.' },
        { id: 'react-renders-zero', label: 'States that React renders numbers (including 0) as text, and skips only false, null and undefined.' },
        { id: 'fix', label: 'Gives a fix: compare explicitly (`count > 0 &&`), use a ternary with `null`, or return early.' },
      ],
      solution:
        '`&&` returns its left side when that side is falsy, so with `count` 0 the whole expression is the number 0. React renders numbers as text and only skips `false`, `null` and `undefined`, so a 0 appears. Write `count > 0 && <Badge … />` or a ternary that returns `null`.',
      hint: 'What value does `0 && anything` evaluate to?',
      explanation:
        'The bug is two facts combined: what `&&` returns, and which values React skips. Knowing both lets you spot the trap in review without running the code.',
    }),
  ],
  'rendering-lists': [
    explain({
      slug: 'explain-stable-keys',
      title: 'Explain it: why keys must be stable ids',
      prompt: 'In 2–3 sentences, explain what React uses `key` for in a list, and what goes wrong with `key={index}` when a row is inserted at the top.',
      rubric: [
        { id: 'match-rows', label: 'Says React uses keys to match each new row to the row it rendered before, keeping its state and DOM.' },
        { id: 'index-shift', label: 'Explains that inserting at the top shifts every index, so rows are matched to the wrong items.' },
        { id: 'symptom', label: 'Names a visible symptom: a checkbox, input text or focus stays on the wrong row; and the fix: a stable id from the data.' },
      ],
      solution:
        'React matches rows between renders by key, so a row keeps its state and DOM node when the list changes. With `key={index}`, inserting at the top shifts every index, so React reuses each old row for a different item: a ticked checkbox or typed text appears on the wrong row. Use a stable id from the data.',
      hint: 'After the insert, which item now has key 0?',
      explanation:
        'Keys are identity, not order. Index keys are only safe for static lists that never insert, delete or reorder.',
    }),
  ],
  'state-thinking': [
    explain({
      slug: 'explain-minimal-state',
      title: 'Explain it: store todos, derive the rest',
      prompt: 'In 2–3 sentences, explain why a todo screen should store `todos` and `filter` in state but not `visibleTodos` or `remainingCount`.',
      rubric: [
        { id: 'derivable', label: 'Says visibleTodos and remainingCount can be computed from todos and filter on every render.' },
        { id: 'drift', label: 'Explains that a stored copy goes stale when todos change unless every handler remembers to update it too.' },
        { id: 'rule', label: 'States the rule: keep the minimal state and derive everything else during render.' },
      ],
      solution:
        'Both values can be computed from `todos` and `filter` during render. If they were stored too, every handler that adds, toggles or removes a todo would also have to update them, and the first one that forgets shows a stale count. Keep the minimal state and derive the rest.',
      hint: 'What happens to a stored `remainingCount` when a handler toggles a todo and forgets it?',
      explanation:
        'Duplicated state is a consistency problem you create yourself. Derivation is cheap for screen-sized lists, and it can never disagree with its source.',
      skills: ['data-transformation'],
    }),
  ],
  'events-and-updates': [
    explain({
      slug: 'explain-new-reference',
      title: 'Explain it: why push does not re-render',
      prompt: 'In 2–3 sentences, explain why `todos.push(item); setTodos(todos)` may not update the screen, and what the update should look like instead.',
      rubric: [
        { id: 'same-ref', label: 'Says `push` changes the existing array, so setTodos receives the same reference as before.' },
        { id: 'object-is', label: 'Explains that React compares old and new state by reference (Object.is) and skips the render when they are the same.' },
        { id: 'new-array', label: 'Gives the fix: build a new array, for example `setTodos([...todos, item])`, leaving the old one untouched.' },
      ],
      solution:
        '`push` changes the existing array, so `setTodos` gets the very same reference it already holds. React compares state with `Object.is`, sees no change and may skip the render. Create a new array instead, such as `setTodos([...todos, item])`, and leave the old one untouched.',
      hint: 'How does React decide whether the new state differs from the old one?',
      explanation:
        'Reference comparison is what makes React fast, and it is also why every update in this lesson returns a new array or object. The same rule powers memoization later.',
      skills: ['immutability'],
    }),
  ],
  'controlled-forms-logic': [
    explain({
      slug: 'explain-controlled-input',
      title: 'Explain it: a controlled input',
      prompt: 'In 2–3 sentences, explain what makes an input "controlled", and why its error message is derived from state rather than stored.',
      rubric: [
        { id: 'value-from-state', label: 'Says the input shows `value` from state and every keystroke goes through onChange to update that state.' },
        { id: 'single-source', label: 'Explains that state is then the single source of truth, so code can read, validate or reset the value at any time.' },
        { id: 'derived-error', label: 'Says the error is computed from the current value (and touched) on each render, so it can never disagree with it.' },
      ],
      solution:
        'A controlled input takes its `value` from state, and `onChange` writes every keystroke back into that state, so state is the single source of truth. The error message is computed from the current value (and whether the field was touched) on each render, so it always matches what is on screen.',
      hint: 'Where does the text in the box come from on each render?',
      explanation:
        'Controlled inputs turn a form into data: one object of values plus a touched set. Everything else, errors and whether the form may submit, is a function of that data.',
      skills: ['crud-validation'],
    }),
  ],
};
