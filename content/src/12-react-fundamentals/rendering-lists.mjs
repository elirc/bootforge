import { lesson, quiz, fnEx, variants, code } from '../_lib.mjs';
import { el, ELEMENT_SPEC, immutEx } from './_react.mjs';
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

In our object model, each \`<li key={u.id}>\` is \`{ type: 'li', props: { key: u.id }, children: [u.name] }\` — **the key is just a prop** on each element of the array.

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
        'The typed text shows up in the NEW first todo',
        'The typed text stays with the original todo, which is now in second place',
        'React throws a duplicate-key error, since two rows briefly share key 0',
        'The list does not re-render, because the keys 0 and 1 still exist',
      ],
      answer: 0,
      explanation:
        'Keys are identity. Prepending shifts every index, so React matches old key 0 to the new row. With index keys, "the element with key 0" is whatever is first *now*, so React believes the old first row and the new first row are the same element and preserves its DOM state (the input text) in the wrong place. Stable ids make matching follow the data.',
    }),
    quiz({
      slug: 'quiz-key-rules',
      prompt: 'What must be true of keys?',
      options: [
        'Unique among siblings and stable across renders',
        'Globally unique across the whole application, so no two lists reuse a key',
        'Sequential integers starting at 0',
        'Strings only, since numeric keys get confused with array positions',
      ],
      answer: 0,
      explanation:
        'Uniqueness is only required within one children array, and stability is what makes matching meaningful — Math.random() changes every render (everything remounts), indexes change on insert/reorder (state misattaches). Numbers are fine; a database id is ideal.',
    }),
    quiz({
      slug: 'quiz-map-array-child',
      prompt: 'What does `{users.map((u) => <li key={u.id}>{u.name}</li>)}` put inside the `<ul>`?',
      options: [
        'An array of li elements, flattened into the ul\'s children',
        'A comma-separated string of names',
        'One li containing all the names',
        "Nothing until you call .join('')",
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
        'map to elements first, then filter and sort those elements by their price props',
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
          slug: 'render-users',
          fn: 'renderUsers',
          desc: 'takes an array of `{ id, name }` users and returns an array of li elements with `key: id` (the number) and the name as child.',
          cases: [
            {
              args: [[{ id: 7, name: 'Ada' }, { id: 9, name: 'Linus' }]],
              expect: [el('li', { key: 7 }, ['Ada']), el('li', { key: 9 }, ['Linus'])],
            },
            { args: [[]], expect: [] },
          ],
          sol: code`
            export function renderUsers(users) {
              return users.map((u) => ({ type: 'li', props: { key: u.id }, children: [u.name] }));
            }
          `,
          hint: 'key comes from u.id, content from u.name.',
          why: 'The canonical shape: database id as key, display field as content. The id is invisible to users but is what keeps React—and your sanity—straight when rows move.',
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
          ],
          sol: code`
            export function renderActive(users) {
              return users
                .filter((u) => u.active)
                .map((u) => ({ type: 'li', props: { key: u.id }, children: [u.name] }));
            }
          `,
          hint: 'filter, then map — two small steps beat one clever one.',
          why: 'Filtered rows keep their original ids as keys — Cy stays key 3 even though he is now the second element. That is the stability property index keys lack, visible in miniature.',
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
          ],
          sol: code`
            export function renderTopN(items, n) {
              return items.slice(0, n).map((i) => ({ type: 'li', props: { key: i.id }, children: [i.title] }));
            }
          `,
          hint: 'slice(0, n) caps the list and copies — then map.',
          why: 'slice is the polite cutter: non-mutating and forgiving when n exceeds the length. "Show the first N, with a See-all link" is this function plus a conditional from last lesson.',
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
          ],
          sol: code`
            export function renderUniqueTags(tags) {
              return [...new Set(tags)].map((tag) => ({ type: 'span', props: { key: tag, className: 'tag' }, children: [tag] }));
            }
          `,
          hint: 'new Set(tags) deduplicates; spread it back to an array.',
          why: 'Duplicate values mean duplicate keys — React warns because matching becomes ambiguous. The cure lives in the data stage (Set), not the render stage: by the time you map, every item should already be identity-worthy.',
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
          hint: 'A map inside a map — the inner one builds each category\'s item list.',
          why: 'Nested lists are nested maps, and each level has its own sibling scope for keys: category ids at the outer level, item strings inside each category. Keys never need to be unique across levels — only among siblings.',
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
            {
              args: [[{ id: 1, name: 'A' }, { id: 2, name: 'B' }], 2],
              expect: [el('span', { key: 1, className: 'avatar' }, ['A']), el('span', { key: 2, className: 'avatar' }, ['B'])],
            },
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
          why: 'Live search is filter-before-map with normalized case. The pleasant surprise: `"anything".includes("")` is true, so the empty-query behavior falls out of the definition instead of needing a branch.',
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
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    immutEx({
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
