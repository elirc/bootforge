import { lesson, module_, quiz, retrieve, code } from '../_lib.mjs';
import { hunt, huntFix, checkedQuiz, traceViz, annotateViz, fence } from '../_reading.mjs';
import { TWINS } from './twins.mjs';
import { TEST_ITEMS } from './tests.mjs';
import { EXPLAIN_BACKS } from './explain-backs.mjs';

const SEARCH = code`
  import { useState, useEffect, useMemo } from 'react';

  const PRODUCTS = ['Red pen', 'Blue pen', 'Red ink', 'Notebook', 'Pencil'];

  function useDebounced(value, ms) {
    const [debounced, setDebounced] = useState(value);
    useEffect(() => {
      const id = setTimeout(() => setDebounced(value), ms);
      return () => clearTimeout(id);
    }, [value, ms]);
    return debounced;
  }

  function Search({ url, navigate }) {
    const params = new URLSearchParams(url.split('?')[1] ?? '');
    const [text, setText] = useState(params.get('q') ?? '');
    const q = useDebounced(text.trim().toLowerCase(), 300);
    const results = useMemo(() => PRODUCTS.filter((p) => p.toLowerCase().includes(q)), [q]);

    useEffect(() => {
      const next = new URLSearchParams(url.split('?')[1] ?? '');
      if (q) next.set('q', q); else next.delete('q');
      const target = '/search' + (next.toString() ? '?' + next : '');
      if (target !== url) navigate(target);
    }, [q, url, navigate]);

    return (
      <div>
        <input placeholder="Search" value={text} onChange={(e) => setText(e.target.value)} />
        <p>{results.length} results</p>
        <ul>{results.map((p) => <li key={p}>{p}</li>)}</ul>
      </div>
    );
  }

  function App({ start }) {
    const [url, setUrl] = useState(start);
    return <Search url={url} navigate={(u) => { console.log('navigate', u); setUrl(u); }} />;
  }
`;
const PRE = `const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const screen = () => console.log(sim.text());`;

const searchMd = `
## Search screens: debounce, derived results and the URL

> **Recap** from [Routing basics](/lesson/react-state/app-patterns/routing-basics): navigable state such as a search query belongs in the URL, so links can be shared and Back works. This lesson reads a search screen that keeps its query there and hunts for the places the two get out of sync.

A search box on a CRUD list looks simple and hides three moving parts:

1. **Debounce:** wait until the user stops typing before searching, so "r", "re", "red" causes one query, not three. The hook keeps a timer and **cancels the previous one** whenever the text changes.
2. **Derived results:** computed from the debounced query, recomputed when the query changes.
3. **URL state:** the query lives in the URL (\`?q=red\`), so links can be shared and Back works. The component reads its **initial** text from the URL and writes the debounced query back, but only when it actually differs, or every render would push a history entry.

### Worked example

${annotateViz({
  title: 'Search.jsx',
  lang: 'jsx',
  code: SEARCH,
  regions: [
    { lines: [5, 12], kind: 'flow', label: 'useDebounced', note: 'Each change schedules a timer and cancels the previous one in the cleanup.' },
    { lines: [15, 16], kind: 'io', label: 'Initial state from the URL', note: 'A shared link `?q=ink` starts with "ink" in the box.' },
    { lines: [17, 18], kind: 'state', label: 'Normalize, debounce, derive', note: 'Trim and lowercase **before** debouncing, so "Red " and "red" are one query.' },
    { lines: [20, 25], kind: 'io', label: 'Write the URL', note: 'Keep other params, set or delete `q`, and navigate only if the URL would change.' },
  ],
})}

${await traceViz({
  title: 'Typing "r", "re", "red" quickly',
  lang: 'jsx',
  react: true,
  code: SEARCH + '\n\n' + PRE + "\nsim.render(<App start=\"/search?q=pen\" />);\nsim.type('Search', 'r');\nsim.type('Search', 're');\nsim.type('Search', 'red');\nawait wait(400);\nscreen();\nsim.render(null);",
  probes: { 8: ['value'], 24: ['q', 'target', 'url'] },
  notes: {
    8: ['Mount: schedule "pen" (it equals the current value, so nothing will change).', 'Typed "r": the cleanup cancelled the previous timer; schedule "r".', '"re": cancel "r", schedule "re".', '"red": cancel "re", schedule "red". When the debounced value later becomes "red", the input value is unchanged, so this effect does not run again.'],
    24: ['Mount: the URL already says `?q=pen`, so no navigation.', 't=300: only the "red" timer survived. Navigate once.', 'The URL prop changed, so the effect ran again, and the guard sees nothing to do.'],
  },
  maxSteps: 40,
})}

### Common mistakes

- A debounce without \`clearTimeout\` in its cleanup: it delays every keystroke instead of collapsing them.
- \`useState('')\` instead of reading the URL, so shared links lose their query.
- Normalizing *after* the debounce, or not at all: "Red " finds nothing.
- Navigating unconditionally in an effect, which pushes duplicate history entries (Back needs two clicks), or loops.
- Memoized results whose deps don't include the query.
`;

// Decoys (D-02): harmless edits, a different set per hunt variant, so a hunt can't be solved by diffing.
const SEARCH_DECOYS = [
  { rename: ['debounced', 'settled'] },
  { from: "const target = '/search' + (next.toString() ? '?' + next : '');", to: "const target = '/search' + (String(next) ? '?' + next : '');" },
  { from: "if (q) next.set('q', q); else next.delete('q');", to: "if (!q) next.delete('q'); else next.set('q', q);" },
  { from: 'PRODUCTS.filter((p) => p.toLowerCase().includes(q))', to: 'PRODUCTS.filter((name) => name.toLowerCase().includes(q))' },
];

const searchHunts = await hunt(SEARCH, { lang: 'jsx', prelude: PRE, skills: ['react-rendering'], decoys: SEARCH_DECOYS }, [
  { slug: 'spot-debounce-no-clear', title: 'One keystroke, one navigation',
    from: 'return () => clearTimeout(id);', to: 'return () => {};',
    prompt: 'Typing "red" quickly produces **three** navigations (`?q=r`, `?q=re`, `?q=red`) and three history entries, so Back walks through every prefix. Click the line that causes it.\n\n*The driver types three values in a row, then lets 400 ms pass.*',
    driver: "sim.render(<App start=\"/search?q=pen\" />);\nsim.type('Search', 'r');\nsim.type('Search', 're');\nsim.type('Search', 'red');\nawait wait(400);\nscreen();\nsim.render(null);", buggy: 'navigate /search?q=r\nnavigate /search?q=re\nnavigate /search?q=red\n2 resultsRed penRed ink', fixed: 'navigate /search?q=red\n2 resultsRed penRed ink',
    hints: ['What happens to the previous timer when the text changes?'],
    explanation: 'Without `clearTimeout` in the cleanup, every keystroke\'s timer still fires. The "debounce" only *delays* each update instead of collapsing them. The cleanup is the half of the debounce that does the actual work.' },
  { slug: 'spot-results-memo', title: 'Results never change', skills: ['memoization'],
    from: '[q]);', to: '[]);',
    prompt: 'Typing "red" updates the URL to `?q=red`, but the list still shows the results for "pen" (3 results). Click the line that causes it.',
    driver: "sim.render(<App start=\"/search?q=pen\" />);\nsim.type('Search', 'red');\nawait wait(400);\nscreen();\nsim.render(null);", buggy: 'navigate /search?q=red\n3 resultsRed penBlue penPencil', fixed: 'navigate /search?q=red\n2 resultsRed penRed ink',
    hints: ['When does `useMemo` recompute?'],
    explanation: '`useMemo(fn, [])` computes once, on mount, so the results stay those of the initial query forever, while everything around them (the URL) updates correctly. Every value the memoized function reads (`q`) must be in its deps.' },
  { slug: 'spot-ignore-url', title: 'Shared search links lose their query',
    from: "useState(params.get('q') ?? '')", to: "useState('')",
    prompt: 'A colleague sends a link to `/search?q=ink`. Opening it shows **all** products, and the address bar changes to `/search`. Click the line that causes it.',
    driver: "sim.render(<App start=\"/search?q=ink\" />);\nawait wait(400);\nscreen();\nsim.render(null);", buggy: 'navigate /search\n5 resultsRed penBlue penRed inkNotebookPencil', fixed: '1 resultsRed ink',
    hints: ['Where does the text box get its first value?'],
    explanation: 'The input starts empty instead of with the URL\'s `q`, so the debounced query is `""` and all products match. Then the URL-sync effect "corrects" the URL to match the empty query, erasing the shared state. When state is mirrored in the URL, the URL must be the **initial** source of truth.' },
  { slug: 'spot-normalize-search', title: '"Red " finds nothing',
    from: 'useDebounced(text.trim().toLowerCase(), 300)', to: 'useDebounced(text, 300)',
    prompt: 'Searching for "Red " (capital R, trailing space from autocomplete) shows **0 results**, and the URL becomes `?q=Red+`. Click the line that causes it.',
    driver: "sim.render(<App start=\"/search\" />);\nsim.type('Search', 'Red ');\nawait wait(400);\nscreen();\nsim.render(null);", buggy: 'navigate /search?q=Red+\n0 results', fixed: 'navigate /search?q=red\n2 resultsRed penRed ink',
    hints: ['The filter lowercases each product. What about the query?'],
    explanation: 'The query is used raw, so `"red pen".includes("Red ")` is false. Normalizing once, before debouncing, makes the search case-insensitive *and* keeps the URL canonical (`?q=red`), so "Red " and "red" share history entries and caches.' },
  { slug: 'spot-navigate-always', title: 'Back needs two clicks',
    from: 'if (target !== url) navigate(target);', to: 'navigate(target);',
    prompt: 'Users complain that after opening `/search?q=pen`, pressing Back does nothing the first time: the page pushed a duplicate history entry for the same URL. Click the line that causes it.',
    driver: "sim.render(<App start=\"/search?q=pen\" />);\nawait wait(400);\nscreen();\nsim.render(null);", buggy: 'navigate /search?q=pen\n3 resultsRed penBlue penPencil', fixed: '3 resultsRed penBlue penPencil',
    hints: ['On mount, the effect computes a target URL. Is it different from the current one?'],
    explanation: 'Without the guard, the sync effect navigates on mount even though the URL is already correct, pushing a duplicate entry. With a `navigate` prop that changes every render, an unguarded effect can even loop. Effects that write to external state (URL, storage, document title) need an "only if different" check.' },
]);

const searchHunt = Object.fromEntries(searchHunts.map((e) => [e.id, e]));

const searchLesson = lesson('search-url', 'Search, Debounce & URL State', searchMd, [
  retrieve('react-state/app-patterns/url-holds-navigable-state', searchHunt['spot-ignore-url']),
  retrieve('performance-caching/rate-control/debounce-vs-throttle', searchHunt['spot-debounce-no-clear']),
  searchHunt['spot-results-memo'],
  searchHunt['spot-normalize-search'],
  searchHunt['spot-navigate-always'],
  huntFix(searchHunts, 'spot-debounce-no-clear', TWINS['spot-debounce-no-clear']),
  ...TEST_ITEMS['crud-search/search-url'],
  await checkedQuiz({
    slug: 'quiz-search-history', title: 'Which URLs get pushed?', difficulty: 2, skills: ['code-reading', 'react-rendering'],
    prompt: 'Using the **original** `App`, what navigations are logged?\n\n' + fence(code`
      sim.render(<App start="/search?sort=price" />);
      sim.type('Search', 'Ink');
      await wait(400);
      sim.type('Search', '');
      await wait(100);
      sim.type('Search', 'pad');
      await wait(400);
    `, 'jsx'),
    run: { title: 'URL updates', lang: 'jsx', react: true, code: SEARCH + '\n\n' + PRE + "\nsim.render(<App start=\"/search?sort=price\" />);\nsim.type('Search', 'Ink');\nawait wait(400);\nsim.type('Search', '');\nawait wait(100);\nsim.type('Search', 'pad');\nawait wait(400);\nsim.render(null);", probes: { 24: ['target'] } },
    options: ['navigate /search?sort=price&q=ink / navigate /search?sort=price&q=pad', 'navigate /search?q=ink / navigate /search / navigate /search?q=pad', 'navigate /search?sort=price&q=ink / navigate /search?sort=price / navigate /search?sort=price&q=pad', 'navigate /search?sort=price&q=Ink / navigate /search?sort=price&q=pad'],
    answer: 'navigate /search?sort=price&q=ink / navigate /search?sort=price&q=pad',
    hints: ['The cleared box lasts only 100 ms. Does its timer ever fire?', 'Other query parameters are kept.'],
    explanation: '"Ink" is normalized to `ink`, and the existing `sort=price` is preserved. The empty box lasts only 100 ms, so its debounce timer is cancelled when "pad" is typed, and the empty query never reaches the URL. Then `pad` replaces `ink`. The debounce turned three edits into two navigations.',
  }),
  retrieve('forms-ux/async-validation/debounce-ignore-stale', quiz({
    slug: 'quiz-debounce-vs-race', title: 'Does debounce fix races?', difficulty: 2, skills: ['code-reading', 'async-control-flow'],
    reviewOf: ref('search-url', 'spot-debounce-no-clear'),
    prompt: 'The search results now come from a server request started whenever the debounced query changes. A teammate says: "Debouncing means only one request is in flight, so we don\'t need an `ignore` flag." Is that right?',
    options: ['No: requests can still overlap and finish out of order', 'Yes: debouncing serializes every request it lets through', 'Yes, provided the debounce delay is at least 300 ms long', 'No, but only because React batches the updates'],
    answer: 0,
    hints: ['Debouncing limits how *often* requests start. Does it control when they finish?'],
    explanation: 'Debouncing reduces how many requests start; it doesn\'t stop two requests from overlapping if the user pauses and types again, or stop them finishing out of order. You still need the "latest request wins" guard (an `ignore` flag or `AbortController`) from the data-hooks lesson.',
  })),
  EXPLAIN_BACKS['crud-search/search-url'],
]);

function ref(lessonId, slug) { return `read-react/crud-search/${lessonId}/${slug}`; }

export default module_('crud-search', 'Search & URL State', [searchLesson]);
