import { lesson, quiz, fnEx, variants, code } from '../_lib.mjs';
import { el, ELEMENT_SPEC } from './_react.mjs';
import { outputSortMutates } from './outputs.mjs';

export default lesson(
  'rendering-lists',
  'Rendering Lists and Keys',
  `
## From arrays of data to arrays of elements

There is no loop syntax in JSX, because none is needed — \`.map()\` already turns data into elements:

\`\`\`jsx
function UserList({ users }) {
  return (
    <ul>
      {users.map((u) => <li key={u.id}>{u.name}</li>)}
    </ul>
  );
}
// users.map(...) produces an ARRAY of li elements; it lands in ul's children.
\`\`\`

In our object model, each \`<li key={u.id}>\` is \`{ type: 'li', props: { key: u.id }, children: [u.name] }\`: for simplicity the model keeps \`key\` in \`props\`. **Real React does not.** \`key\` is a reserved attribute: React pulls it out of the props when it creates the element, stores it on the element itself (\`element.key\`), and uses it only to match children between renders. A component never receives it: if the map rendered \`<UserRow key={u.id} />\`, \`props.key\` inside \`UserRow\` would be \`undefined\`. If the row needs the id, pass it again under a normal name: \`<UserRow key={u.id} id={u.id} />\`.

Two more conventions belong to this course's model, not to React: elements here are plain \`{ type, props, children }\` objects, and \`children\` is always an array. In React, \`props.children\` can be a single element, a string, an array or \`undefined\`, so library code treats it as opaque (or uses \`React.Children\` helpers) instead of assuming \`.map\` exists.

Why keys? When the list re-renders after a change, React matches old and new children to update the DOM minimally. The key is each element's identity across renders. Two rules: keys must be **unique among siblings**, and **stable** — the same data must get the same key every render. Database ids are perfect. **Array indexes are not**: insert a row at the top and every index shifts, so React matches the wrong pairs — state like input text and checkboxes visibly attaches to the wrong rows.

Transformations come *before* the map: \`items.filter(...)\` to drop rows, \`[...items].sort(...)\` to order them (note the copy — sort mutates!), \`.slice(0, n)\` to cap. Then one map turns the final data into elements.

### Common mistakes

- \`key={index}\` on reorderable/insertable lists — the misdirected-state bug.
- Sorting props in place: \`items.sort(...)\` mutates the caller's array. Copy first.
- Forgetting the empty case: an empty array renders nothing, silently — often you want an explicit empty state.
`,
  [
    quiz({
      slug: 'quiz-index-key',
      prompt:
        'A todo list uses `key={index}`. The user types into an input inside todo #0, then a new todo is prepended. What happens?',
      options: [
        "The typed text shows in the new first todo, because index 0 moved",
        'Nothing unusual — indexes are fine as keys as long as the list is not too long',
        'React throws a duplicate-key error',
        'The list refuses to re-render',
      ],
      answer: 0,
      explanation:
        'Keys are identity. With index keys, "the element with key 0" is whatever is first *now*, so React believes the old first row and the new first row are the same element and preserves its DOM state (the input text) in the wrong place. Stable ids make matching follow the data.',
    }),
    quiz({
      slug: 'quiz-key-rules',
      prompt: 'What must be true of keys?',
      options: [
        'Unique among siblings and stable across renders, like a database id',
        'Globally unique across the whole application, so no two lists share any keys',
        'Sequential integers starting at 0',
        'Strings only — numbers are invalid',
      ],
      answer: 0,
      explanation:
        'Uniqueness is only required within one children array, and stability is what makes matching meaningful — Math.random() changes every render (everything remounts), indexes change on insert/reorder (state misattaches). Numbers are fine; ids are ideal.',
    }),
    quiz({
      slug: 'quiz-map-array-child',
      prompt: 'What does `{users.map((u) => <li key={u.id}>{u.name}</li>)}` put inside the `<ul>`?',
      options: [
        'An array of li elements, which is flattened into the ul\'s children',
        'A comma-separated string of names',
        'One li containing all the names',
        'Nothing until you convert it with .join()',
      ],
      answer: 0,
      explanation:
        'map returns an array, arrays are valid in children and get flattened (the hFlat behavior) — so the lis become the ul\'s children in data order. This is why there is no JSX loop statement: expressions returning arrays already cover it.',
    }),
    quiz({
      slug: 'quiz-transform-order',
      prompt: 'To show the 5 cheapest in-stock products, the idiomatic pipeline is:',
      options: [
        'filter(inStock) → copy-and-sort by price → slice(0, 5) → map to elements',
        'map to elements first, then filter and sort the elements',
        'sort, then map, then filter, then slice',
        'Use a for loop — map cannot be combined with filter',
      ],
      answer: 0,
      explanation:
        'Shape the DATA first, render last: filtering and sorting elements would mean digging values back out of props. Data-stage pipelines are testable without any rendering — exactly how these exercises test you. And remember the copy before sort.',
    }),
    outputSortMutates,
    ...variants(
      [
        {
          slug: 'render-names',
          fn: 'renderNames',
          desc: "takes an array of unique name strings and returns an **array** of li elements, each with `key` set to the name and the name as its child: `renderNames(['Ada'])` → `[{ type: 'li', props: { key: 'Ada' }, children: ['Ada'] }]`.",
          cases: [
            {
              args: [['Ada', 'Grace']],
              expect: [el('li', { key: 'Ada' }, ['Ada']), el('li', { key: 'Grace' }, ['Grace'])],
            },
            { args: [[]], expect: [] },
            { args: [["Ken","Grace"]], expect: [{"type":"li","props":{"key":"Ken"},"children":["Ken"]},{"type":"li","props":{"key":"Grace"},"children":["Grace"]}], label: 'another input' },
          ],
          sol: code`
            export function renderNames(names) {
              return names.map((name) => ({ type: 'li', props: { key: name }, children: [name] }));
            }
          `,
          hint: 'One map; the name serves as both key and content.',
          hint2: "names.map((name) => ({ type: 'li', props: { key: name }, children: [name] }))",
          why: 'The value itself can be the key when values are unique and stable. Note the function returns the ARRAY — the caller decides which ul/ol to put it in.',
        },
        {
          slug: 'render-users',
          fn: 'renderUsers',
          desc: 'takes an array of `{ id, name }` users and returns an array of li elements with `key: id` (the number) and the name as child.',
          cases: [
            {
              args: [[{ id: 7, name: 'Ada' }, { id: 9, name: 'Linus' }]],
              expect: [el('li', { key: 7 }, ['Ada']), el('li', { key: 9 }, ['Linus'])],
            },
            { args: [[]], expect: [] },
            { args: [[{"id":9,"name":"Ken"},{"id":7,"name":"Linus"}]], expect: [{"type":"li","props":{"key":9},"children":["Ken"]},{"type":"li","props":{"key":7},"children":["Linus"]}], label: 'another input' },
          ],
          sol: code`
            export function renderUsers(users) {
              return users.map((u) => ({ type: 'li', props: { key: u.id }, children: [u.name] }));
            }
          `,
          hint: 'key comes from u.id, content from u.name.',
          hint2: "users.map((u) => ({ type: 'li', props: { key: u.id }, children: [u.name] }))",
          why: 'The canonical shape: database id as key, display field as content. The id is invisible to users but is what keeps React—and your sanity—straight when rows move.',
        },
        {
          slug: 'render-options',
          fn: 'renderOptions',
          desc: 'takes `(options, selectedId)` where options are `{ id, label }`, returning an array of `option` elements with props `{ key: id, value: id, selected: id === selectedId }` and the label as child.',
          cases: [
            {
              args: [[{ id: 1, label: 'One' }, { id: 2, label: 'Two' }], 2],
              expect: [
                el('option', { key: 1, value: 1, selected: false }, ['One']),
                el('option', { key: 2, value: 2, selected: true }, ['Two']),
              ],
            },
            { args: [[{"id":2,"label":"Grace"},{"id":1,"label":"Ken"}],2], expect: [{"type":"option","props":{"key":2,"value":2,"selected":true},"children":["Grace"]},{"type":"option","props":{"key":1,"value":1,"selected":false},"children":["Ken"]}], label: 'another input' },
            { args: [[{"id":1,"label":"Grace"},{"id":2,"label":"Linus"}],2], expect: [{"type":"option","props":{"key":1,"value":1,"selected":false},"children":["Grace"]},{"type":"option","props":{"key":2,"value":2,"selected":true},"children":["Linus"]}], label: 'another input' },
          ],
          sol: code`
            export function renderOptions(options, selectedId) {
              return options.map((o) => ({
                type: 'option',
                props: { key: o.id, value: o.id, selected: o.id === selectedId },
                children: [o.label],
              }));
            }
          `,
          hint: 'Each option compares its own id against selectedId.',
          hint2: "props: { key: o.id, value: o.id, selected: o.id === selectedId }, children: [o.label]",
          why: 'Rendering with reference data: every option derives a boolean from the one selectedId. A dropdown is a list where exactly one item knows it is chosen — computed per item, not stored per item.',
        },
        {
          slug: 'active-users-only',
          fn: 'renderActive',
          desc: 'takes users `{ id, name, active }` and renders ONLY the active ones as li elements (key id, name child) — filter before map.',
          cases: [
            {
              args: [[{ id: 1, name: 'Ada', active: true }, { id: 2, name: 'Bob', active: false }, { id: 3, name: 'Cy', active: true }]],
              expect: [el('li', { key: 1 }, ['Ada']), el('li', { key: 3 }, ['Cy'])],
            },
            { args: [[{ id: 1, name: 'Ada', active: false }]], expect: [] },
            { args: [[{"id":3,"name":"Linus","active":false},{"id":2,"name":"Alan","active":true},{"id":1,"name":"Linus","active":false}]], expect: [{"type":"li","props":{"key":2},"children":["Alan"]}], label: 'another input' },
          ],
          sol: code`
            export function renderActive(users) {
              return users
                .filter((u) => u.active)
                .map((u) => ({ type: 'li', props: { key: u.id }, children: [u.name] }));
            }
          `,
          hint: 'filter, then map — two small steps beat one clever one.',
          hint2: "users.filter((u) => u.active).map((u) => ({ type: 'li', props: { key: u.id }, children: [u.name] }))",
          why: 'Filtered rows keep their original ids as keys — Cy stays key 3 even though he is now the second element. That is the stability property index keys lack, visible in miniature.',
        },
        {
          slug: 'sorted-by-price',
          fn: 'renderByPrice',
          desc: 'takes products `{ id, name, cents }` and returns div elements (key id, child name) sorted by `cents` ascending — WITHOUT mutating the input array.',
          cases: [
            {
              args: [[{ id: 1, name: 'Desk', cents: 9000 }, { id: 2, name: 'Pen', cents: 100 }, { id: 3, name: 'Mouse', cents: 2000 }]],
              expect: [el('div', { key: 2 }, ['Pen']), el('div', { key: 3 }, ['Mouse']), el('div', { key: 1 }, ['Desk'])],
            },
            { args: [[{"id":3,"name":"Barbara","cents":2008},{"id":2,"name":"Linus","cents":107},{"id":1,"name":"Barbara","cents":9006}]], expect: [{"type":"div","props":{"key":2},"children":["Linus"]},{"type":"div","props":{"key":3},"children":["Barbara"]},{"type":"div","props":{"key":1},"children":["Barbara"]}], label: 'another input' },
            { args: [[{"id":1,"name":"Ken","cents":9007},{"id":2,"name":"Margaret","cents":108},{"id":3,"name":"Ken","cents":2009}]], expect: [{"type":"div","props":{"key":2},"children":["Margaret"]},{"type":"div","props":{"key":3},"children":["Ken"]},{"type":"div","props":{"key":1},"children":["Ken"]}], label: 'another input' },
          ],
          sol: code`
            export function renderByPrice(products) {
              return [...products]
                .sort((a, b) => a.cents - b.cents)
                .map((p) => ({ type: 'div', props: { key: p.id }, children: [p.name] }));
            }
          `,
          hint: 'Copy with [...products] before sorting — sort mutates in place.',
          hint2: "[...products].sort((a, b) => a.cents - b.cents).map((p) => ({ type: 'div', props: { key: p.id }, children: [p.name] }))",
          why: 'sort() mutates, and props belong to the caller (lesson two!), so the spread-copy is mandatory, not stylistic. The tests verify order by the keys: 2, 3, 1 — identity travels with the data through the reorder.',
        },
        {
          slug: 'top-n',
          fn: 'renderTopN',
          desc: 'takes `(items, n)` where items are `{ id, title }` and renders only the first n as li elements (key id, title child).',
          cases: [
            {
              args: [[{ id: 1, title: 'a' }, { id: 2, title: 'b' }, { id: 3, title: 'c' }], 2],
              expect: [el('li', { key: 1 }, ['a']), el('li', { key: 2 }, ['b'])],
            },
            { args: [[{ id: 1, title: 'a' }], 5], expect: [el('li', { key: 1 }, ['a'])] },
            { args: [[{"id":3,"title":"c2"},{"id":2,"title":"b"},{"id":1,"title":"a2"}],2], expect: [{"type":"li","props":{"key":3},"children":["c2"]},{"type":"li","props":{"key":2},"children":["b"]}], label: 'another input' },
          ],
          sol: code`
            export function renderTopN(items, n) {
              return items.slice(0, n).map((i) => ({ type: 'li', props: { key: i.id }, children: [i.title] }));
            }
          `,
          hint: 'slice(0, n) caps the list and copies — then map.',
          hint2: "items.slice(0, n).map((it) => ({ type: 'li', props: { key: it.id }, children: [it.title] }))",
          why: 'slice is the polite cutter: non-mutating and forgiving when n exceeds the length. "Show the first N, with a See-all link" is this function plus a conditional from last lesson.',
        },
        {
          slug: 'render-rows',
          fn: 'renderRows',
          desc: 'takes orders `{ id, item, qty }` and returns tr elements (key id) whose children are two td elements: one with the item string, one with the qty **number**.',
          cases: [
            {
              args: [[{ id: 1, item: 'Mouse', qty: 2 }]],
              expect: [el('tr', { key: 1 }, [el('td', {}, ['Mouse']), el('td', {}, [2])])],
            },
            { args: [[]], expect: [] },
            { args: [[{"id":1,"item":"Margaret","qty":8}]], expect: [{"type":"tr","props":{"key":1},"children":[{"type":"td","props":{},"children":["Margaret"]},{"type":"td","props":{},"children":[8]}]}], label: 'another input' },
          ],
          sol: code`
            export function renderRows(orders) {
              return orders.map((o) => ({
                type: 'tr',
                props: { key: o.id },
                children: [
                  { type: 'td', props: {}, children: [o.item] },
                  { type: 'td', props: {}, children: [o.qty] },
                ],
              }));
            }
          `,
          hint: 'Each mapped element is itself a small tree — tr containing two tds.',
          hint2: "rows.map((r) => ({ type: 'tr', props: { key: r.id }, children: [td(r.item), td(r.qty)] })) with td = (v) => ({ type: 'td', props: {}, children: [v] }).",
          why: 'Mapping to structured elements, not just text rows: each datum becomes a subtree. Every data table is this, column by column. The key sits on the OUTERMOST element of each repeated unit — the tr, not the tds.',
        },
        {
          slug: 'render-tags',
          fn: 'renderTags',
          desc: "takes an array of unique tag strings and returns span elements with `key: tag`, `className: 'tag'`, and the tag as child.",
          cases: [
            {
              args: [['js', 'sql']],
              expect: [el('span', { key: 'js', className: 'tag' }, ['js']), el('span', { key: 'sql', className: 'tag' }, ['sql'])],
            },
            { args: [[]], expect: [] },
          ],
          sol: code`
            export function renderTags(tags) {
              return tags.map((tag) => ({ type: 'span', props: { key: tag, className: 'tag' }, children: [tag] }));
            }
          `,
          hint: 'In this course model, key and className live side by side in props.',
          why: 'In this course model, key sits in props next to className. Real React separates them: it lifts key out of props onto the element and keeps it for the reconciler, so the span (or a component) only ever receives className. Tag chips, pill filters, breadcrumbs: all this one-liner.',
        },
        {
          slug: 'dedupe-tags',
          fn: 'renderUniqueTags',
          desc: 'like renderTags, but first removes duplicate strings (keep first occurrence) — duplicate keys among siblings are a bug, so the data must be deduped before rendering.',
          cases: [
            {
              args: [['js', 'sql', 'js']],
              expect: [el('span', { key: 'js', className: 'tag' }, ['js']), el('span', { key: 'sql', className: 'tag' }, ['sql'])],
            },
            { args: [['a', 'a', 'a']], expect: [el('span', { key: 'a', className: 'tag' }, ['a'])] },
            { args: [["js","sql2","js"]], expect: [{"type":"span","props":{"key":"js","className":"tag"},"children":["js"]},{"type":"span","props":{"key":"sql2","className":"tag"},"children":["sql2"]}], label: 'another input' },
          ],
          sol: code`
            export function renderUniqueTags(tags) {
              return [...new Set(tags)].map((tag) => ({ type: 'span', props: { key: tag, className: 'tag' }, children: [tag] }));
            }
          `,
          hint: 'new Set(tags) deduplicates; spread it back to an array.',
          hint2: "[...new Set(tags)].map((t) => ({ type: 'span', props: { key: t, className: 'tag' }, children: [t] }))",
          why: 'Duplicate values mean duplicate keys — React warns because matching becomes ambiguous. The cure lives in the data stage (Set), not the render stage: by the time you map, every item should already be identity-worthy.',
        },
        {
          slug: 'numbered-items',
          fn: 'renderNumbered',
          desc: "takes items `{ id, title }` and returns li elements where the DISPLAY uses the 1-based position — children `['1. Setup']` — but the key is still the id. (Index for display: fine. Index for key: not.)",
          cases: [
            {
              args: [[{ id: 9, title: 'Setup' }, { id: 4, title: 'Deploy' }]],
              expect: [el('li', { key: 9 }, ['1. Setup']), el('li', { key: 4 }, ['2. Deploy'])],
            },
            { args: [[{"id":4,"title":"Alan"},{"id":9,"title":"Barbara"}]], expect: [{"type":"li","props":{"key":4},"children":["1. Alan"]},{"type":"li","props":{"key":9},"children":["2. Barbara"]}], label: 'another input' },
            { args: [[{"id":9,"title":"Ken"},{"id":4,"title":"Barbara"}]], expect: [{"type":"li","props":{"key":9},"children":["1. Ken"]},{"type":"li","props":{"key":4},"children":["2. Barbara"]}], label: 'another input' },
          ],
          sol: code`
            export function renderNumbered(items) {
              return items.map((item, i) => ({
                type: 'li',
                props: { key: item.id },
                children: [i + 1 + '. ' + item.title],
              }));
            }
          `,
          hint: "map's second argument is the index — use it in the text, not the key.",
          hint2: "items.map((it, i) => ({ type: 'li', props: { key: it.id }, children: [(i + 1) + '. ' + it.title] }))",
          why: 'The index is honest data about the CURRENT render (position on screen) and dishonest identity across renders. Using it for the visible number while keying by id is exactly the right division of labor.',
        },
        {
          slug: 'empty-state-list',
          fn: 'renderInbox',
          desc: "takes messages `{ id, subject }` and returns a `ul` of li elements (key id, subject child) — but when the array is empty, returns `<p className=\"empty\">` with child `'No messages'` instead.",
          cases: [
            {
              args: [[{ id: 1, subject: 'Hi' }]],
              expect: el('ul', {}, [el('li', { key: 1 }, ['Hi'])]),
            },
            { args: [[]], expect: el('p', { className: 'empty' }, ['No messages']) },
            { args: [[{"id":1,"subject":"Grace"}]], expect: {"type":"ul","props":{},"children":[{"type":"li","props":{"key":1},"children":["Grace"]}]}, label: 'another input' },
          ],
          sol: code`
            export function renderInbox(messages) {
              if (messages.length === 0) {
                return { type: 'p', props: { className: 'empty' }, children: ['No messages'] };
              }
              return {
                type: 'ul',
                props: {},
                children: messages.map((m) => ({ type: 'li', props: { key: m.id }, children: [m.subject] })),
              };
            }
          `,
          nudge: "An empty inbox renders a different element from a list of messages; decide that first.",
          hint: 'Guard on length === 0 before mapping — lists and conditionals compose.',
          why: 'An empty array maps to an empty ul: technically correct, visually broken ("is it loading? did it crash?"). Explicit empty states are a hallmark of finished UIs, and they are just last lesson\'s guard clause sitting in front of this lesson\'s map.',
        },
        {
          slug: 'nested-categories',
          fn: 'renderCategories',
          desc: 'takes categories `{ id, name, items: string[] }` and returns a ul whose children are li elements (key id) each containing the name string followed by a nested ul of li elements for the items (item string as both key and child).',
          cases: [
            {
              args: [[{ id: 1, name: 'Fruit', items: ['apple', 'plum'] }, { id: 2, name: 'Nuts', items: [] }]],
              expect: el('ul', {}, [
                el('li', { key: 1 }, ['Fruit', el('ul', {}, [el('li', { key: 'apple' }, ['apple']), el('li', { key: 'plum' }, ['plum'])])]),
                el('li', { key: 2 }, ['Nuts', el('ul', {}, [])]),
              ]),
            },
            { args: [[{"id":2,"name":"Barbara","items":[]},{"id":1,"name":"Alan","items":["plum2","apple"]}]], expect: {"type":"ul","props":{},"children":[{"type":"li","props":{"key":2},"children":["Barbara",{"type":"ul","props":{},"children":[]}]},{"type":"li","props":{"key":1},"children":["Alan",{"type":"ul","props":{},"children":[{"type":"li","props":{"key":"plum2"},"children":["plum2"]},{"type":"li","props":{"key":"apple"},"children":["apple"]}]}]}]}, label: 'another input' },
            { args: [[{"id":1,"name":"Barbara","items":["apple2","plum"]},{"id":2,"name":"Ken","items":[]}]], expect: {"type":"ul","props":{},"children":[{"type":"li","props":{"key":1},"children":["Barbara",{"type":"ul","props":{},"children":[{"type":"li","props":{"key":"apple2"},"children":["apple2"]},{"type":"li","props":{"key":"plum"},"children":["plum"]}]}]},{"type":"li","props":{"key":2},"children":["Ken",{"type":"ul","props":{},"children":[]}]}]}, label: 'another input' },
          ],
          sol: code`
            export function renderCategories(categories) {
              return {
                type: 'ul',
                props: {},
                children: categories.map((c) => ({
                  type: 'li',
                  props: { key: c.id },
                  children: [
                    c.name,
                    { type: 'ul', props: {}, children: c.items.map((item) => ({ type: 'li', props: { key: item }, children: [item] })) },
                  ],
                })),
              };
            }
          `,
          nudge: "Each category becomes an li holding its name and a nested ul of its items.",
          hint: 'A map inside a map — the inner one builds each category\'s item list.',
          why: 'Nested lists are nested maps, and each level has its own sibling scope for keys: category ids at the outer level, item strings inside each category. Keys never need to be unique across levels — only among siblings.',
        },
        {
          slug: 'checklist-classes',
          fn: 'renderChecklist',
          desc: "takes todos `{ id, text, done }` and returns li elements with `key: id`, `className: 'todo done'` when done else `'todo'`, and the text as child.",
          cases: [
            {
              args: [[{ id: 1, text: 'Ship', done: true }, { id: 2, text: 'Test', done: false }]],
              expect: [el('li', { key: 1, className: 'todo done' }, ['Ship']), el('li', { key: 2, className: 'todo' }, ['Test'])],
            },
            { args: [[{"id":2,"text":"Grace","done":true},{"id":1,"text":"Ken","done":false}]], expect: [{"type":"li","props":{"key":2,"className":"todo done"},"children":["Grace"]},{"type":"li","props":{"key":1,"className":"todo"},"children":["Ken"]}], label: 'another input' },
            { args: [[{"id":1,"text":"Grace","done":false},{"id":2,"text":"Linus","done":true}]], expect: [{"type":"li","props":{"key":1,"className":"todo"},"children":["Grace"]},{"type":"li","props":{"key":2,"className":"todo done"},"children":["Linus"]}], label: 'another input' },
          ],
          sol: code`
            export function renderChecklist(todos) {
              return todos.map((t) => ({
                type: 'li',
                props: { key: t.id, className: t.done ? 'todo done' : 'todo' },
                children: [t.text],
              }));
            }
          `,
          hint: 'A ternary per item picks the className.',
          hint2: "className: t.done ? 'todo done' : 'todo', key: t.id, children: [t.text]",
          why: 'Per-item conditional rendering inside a map — the two lessons compose without friction because both are just expressions. Every row independently derives its look from its own datum.',
        },
        {
          slug: 'avatar-overflow',
          fn: 'renderAvatars',
          desc: "takes `(users, max)` with users `{ id, name }`. Render the first `max` as span elements (key id, className 'avatar', name child). If more remain, append one extra span `{ key: 'more', className: 'avatar more' }` whose child is `'+' + remainingCount`.",
          cases: [
            {
              args: [[{ id: 1, name: 'A' }, { id: 2, name: 'B' }, { id: 3, name: 'C' }], 2],
              expect: [
                el('span', { key: 1, className: 'avatar' }, ['A']),
                el('span', { key: 2, className: 'avatar' }, ['B']),
                el('span', { key: 'more', className: 'avatar more' }, ['+1']),
              ],
            },
            {
              args: [[{ id: 1, name: 'A' }], 2],
              expect: [el('span', { key: 1, className: 'avatar' }, ['A'])],
            },
            { args: [[{"id":3,"name":"C2"},{"id":2,"name":"B b"},{"id":1,"name":"A2"}],2], expect: [{"type":"span","props":{"key":3,"className":"avatar"},"children":["C2"]},{"type":"span","props":{"key":2,"className":"avatar"},"children":["B b"]},{"type":"span","props":{"key":"more","className":"avatar more"},"children":["+1"]}], label: 'another input' },
          ],
          sol: code`
            export function renderAvatars(users, max) {
              const shown = users.slice(0, max).map((u) => ({
                type: 'span',
                props: { key: u.id, className: 'avatar' },
                children: [u.name],
              }));
              const extra = users.length - max;
              if (extra > 0) {
                shown.push({ type: 'span', props: { key: 'more', className: 'avatar more' }, children: ['+' + extra] });
              }
              return shown;
            }
          `,
          nudge: "Show at most max avatars, then one extra chip that counts the hidden ones, only when some are hidden.",
          hint: 'slice + map for the visible ones; conditionally push the overflow chip.',
          why: 'The facepile widget from every project-management app: a capped map plus one synthetic element. The overflow chip gets its own constant key ("more") — synthetic elements need identities too, they just don\'t come from data.',
        },
        {
          slug: 'search-filter-render',
          fn: 'renderMatching',
          desc: 'takes `(items, query)` with items `{ id, title }`; case-insensitively keeps items whose title contains the query, then renders li elements (key id, title child). Empty query matches everything.',
          cases: [
            {
              args: [[{ id: 1, title: 'SQL Basics' }, { id: 2, title: 'React Keys' }], 'sql'],
              expect: [el('li', { key: 1 }, ['SQL Basics'])],
            },
            {
              args: [[{ id: 1, title: 'SQL Basics' }, { id: 2, title: 'React Keys' }], ''],
              expect: [el('li', { key: 1 }, ['SQL Basics']), el('li', { key: 2 }, ['React Keys'])],
            },
            { args: [[{"id":2,"title":"React Keys b"},{"id":1,"title":"SQL Basics2"}],"sql2"], expect: [], label: 'another input' },
          ],
          sol: code`
            export function renderMatching(items, query) {
              const q = query.toLowerCase();
              return items
                .filter((i) => i.title.toLowerCase().includes(q))
                .map((i) => ({ type: 'li', props: { key: i.id }, children: [i.title] }));
            }
          `,
          hint: 'Lowercase both sides once; includes("") is true for every string, so the empty query needs no special case.',
          hint2: "const q = query.toLowerCase(); items.filter((it) => it.title.toLowerCase().includes(q)).map(...)",
          why: 'Live search is filter-before-map with normalized case. The pleasant surprise: `"anything".includes("")` is true, so the empty-query behavior falls out of the definition instead of needing a branch.',
        },
        {
          slug: 'settings-entries',
          fn: 'renderSettings',
          desc: "takes a flat settings object (string keys/values) and renders Object.entries as an array of div elements: `key: theKey`, `className: 'row'`, children `[key, ': ', value]` (three children).",
          cases: [
            {
              args: [{ theme: 'dark', lang: 'en' }],
              expect: [
                el('div', { key: 'theme', className: 'row' }, ['theme', ': ', 'dark']),
                el('div', { key: 'lang', className: 'row' }, ['lang', ': ', 'en']),
              ],
            },
            { args: [{}], expect: [] },
            { args: [{"theme":"dark","lang":"en2"}], expect: [{"type":"div","props":{"key":"theme","className":"row"},"children":["theme",": ","dark"]},{"type":"div","props":{"key":"lang","className":"row"},"children":["lang",": ","en2"]}], label: 'another input' },
          ],
          sol: code`
            export function renderSettings(settings) {
              return Object.entries(settings).map(([key, value]) => ({
                type: 'div',
                props: { key, className: 'row' },
                children: [key, ': ', value],
              }));
            }
          `,
          hint: 'Object.entries gives [key, value] pairs to map over; the object key doubles as the React key.',
          hint2: "Object.entries(settings).map(([k, v]) => ({ type: 'div', props: { key: k, className: 'row' }, children: [k, ': ', v] }))",
          why: 'Objects render via entries — and an object key is the perfect React key, unique by construction. Several string children in a row are normal; the renderer concatenates them visually.',
        },
        {
          slug: 'two-columns-split',
          fn: 'renderTwoColumns',
          desc: 'takes items `{ id, name }` and returns a div with className "columns" containing two ul elements: the first with li elements for the first HALF (rounded up with Math.ceil), the second with the rest. Each li: key id, name child.',
          cases: [
            {
              args: [[{ id: 1, name: 'a' }, { id: 2, name: 'b' }, { id: 3, name: 'c' }]],
              expect: el('div', { className: 'columns' }, [
                el('ul', {}, [el('li', { key: 1 }, ['a']), el('li', { key: 2 }, ['b'])]),
                el('ul', {}, [el('li', { key: 3 }, ['c'])]),
              ]),
            },
            {
              args: [[]],
              expect: el('div', { className: 'columns' }, [el('ul', {}, []), el('ul', {}, [])]),
            },
            { args: [[{"id":3,"name":"c2"},{"id":2,"name":"b"},{"id":1,"name":"a2"}]], expect: {"type":"div","props":{"className":"columns"},"children":[{"type":"ul","props":{},"children":[{"type":"li","props":{"key":3},"children":["c2"]},{"type":"li","props":{"key":2},"children":["b"]}]},{"type":"ul","props":{},"children":[{"type":"li","props":{"key":1},"children":["a2"]}]}]}, label: 'another input' },
          ],
          sol: code`
            export function renderTwoColumns(items) {
              const li = (i) => ({ type: 'li', props: { key: i.id }, children: [i.name] });
              const mid = Math.ceil(items.length / 2);
              return {
                type: 'div',
                props: { className: 'columns' },
                children: [
                  { type: 'ul', props: {}, children: items.slice(0, mid).map(li) },
                  { type: 'ul', props: {}, children: items.slice(mid).map(li) },
                ],
              };
            }
          `,
          hint: 'Math.ceil(length / 2) is the split point; slice twice, map with a shared helper.',
          hint2: "const mid = Math.ceil(items.length / 2); left = items.slice(0, mid), right = items.slice(mid).",
          why: 'Layout-driven data splitting: one array feeds two sibling lists, and a shared li() helper keeps both halves rendering identically. Items keep their id keys in whichever column they land — identity is independent of position, which is the whole keys lesson.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}\n\n${ELEMENT_SPEC}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'challenge-leaderboard',
      title: 'Challenge: the leaderboard',
      prompt: `Export \`Leaderboard\` taking \`{ players }\` (array of \`{ id, name, score }\`) and returning:

- \`<ol className="board">\` whose children are the **top 3 players by score, descending** (ties broken by name ascending), each as \`<li key={id} className={...}>\` with className \`'gold'\`, \`'silver'\`, \`'bronze'\` by position, and children \`[name, ' — ', score]\` (score stays a number)
- do NOT mutate the players array
- fewer than 3 players → render however many there are
- an empty array → \`<p className="empty">\` with child \`'No players yet'\`

${ELEMENT_SPEC}`,
      fn: 'Leaderboard',
      cases: [
        {
          args: [
            {
              players: [
                { id: 1, name: 'ada', score: 90 },
                { id: 2, name: 'bob', score: 120 },
                { id: 3, name: 'cy', score: 90 },
                { id: 4, name: 'dee', score: 50 },
              ],
            },
          ],
          expect: el('ol', { className: 'board' }, [
            el('li', { key: 2, className: 'gold' }, ['bob', ' — ', 120]),
            el('li', { key: 1, className: 'silver' }, ['ada', ' — ', 90]),
            el('li', { key: 3, className: 'bronze' }, ['cy', ' — ', 90]),
          ]),
        },
        {
          args: [{ players: [{ id: 5, name: 'solo', score: 10 }] }],
          expect: el('ol', { className: 'board' }, [el('li', { key: 5, className: 'gold' }, ['solo', ' — ', 10])]),
        },
        { args: [{ players: [] }], expect: el('p', { className: 'empty' }, ['No players yet']) },
      ],
      difficulty: 3,
      starter: 'export function Leaderboard({ players }) {\n  // your code here\n}\n',
      solution: code`
        const MEDALS = ['gold', 'silver', 'bronze'];

        export function Leaderboard({ players }) {
          if (players.length === 0) {
            return { type: 'p', props: { className: 'empty' }, children: ['No players yet'] };
          }
          const top = [...players]
            .sort((a, b) => b.score - a.score || (a.name < b.name ? -1 : 1))
            .slice(0, 3);
          return {
            type: 'ol',
            props: { className: 'board' },
            children: top.map((p, i) => ({
              type: 'li',
              props: { key: p.id, className: MEDALS[i] },
              children: [p.name, ' — ', p.score],
            })),
          };
        }
      `,
      hints: [
        'Pipeline: guard empty → copy → sort (score desc, name asc tiebreak) → slice(0, 3) → map.',
        'The medal class comes from the index — position IS display data; the key still comes from the id.',
        'Sort tiebreak: b.score - a.score || name comparison.',
      ],
      explanation:
        'The full lists toolkit in one component: an explicit empty state, a non-mutating copy-sort with a deterministic tiebreak, a slice cap, and a map where the index legitimately drives presentation (medals) while ids keep identity (keys). The `||` tiebreak works because `b.score - a.score` is 0 — falsy — exactly when scores tie.',
    }),
  ]
);
