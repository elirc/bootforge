import { lesson, module_, codeEx, quiz, outputEx, writtenEx, reviewEx, estimateEx, branchEx, code } from '../_lib.mjs';
import { starter } from './_perf.mjs';

// ---------- Lesson: frontend-performance (wave 15, rv-reinforce-a gap 13) ----------

const VISIBLE_RANGE = `function visibleRange({ scrollTop, viewportHeight, rowHeight, total, overscan = 0 }) {
  const first = Math.floor(scrollTop / rowHeight);                  // first row touching the viewport
  const last = Math.ceil((scrollTop + viewportHeight) / rowHeight); // one past the last visible row
  return {
    start: Math.max(0, first - overscan),
    end: Math.min(total, last + overscan),
  };
}`;

const frontendPerformance = lesson(
  'frontend-performance',
  'Frontend Performance: LCP, INP and Long Lists',
  `
## Two numbers users feel

Server work is only half of a slow page. The browser has to download, parse and run your JavaScript, paint the page, and answer every click. Two Core Web Vitals summarize how that feels:

- **LCP (Largest Contentful Paint)**: the time until the largest image or text block in the viewport is painted. Good is **2.5 s or less**. On most product pages the LCP element is the hero image.
- **INP (Interaction to Next Paint)**: for each click, tap or key press, the time until the next frame is painted; the page's INP is close to its worst interaction. Good is **200 ms or less**. A long task (over 50 ms) on the main thread blocks that paint.
- **CLS (Cumulative Layout Shift)** completes the set: content jumping as late images arrive. Good is 0.1 or less.

Judge them at the **75th percentile of real visits** (field data, such as the \`web-vitals\` library or the Chrome UX Report), not one Lighthouse run on a fast laptop.

## LCP: ship less before the first paint

- **Split code by route.** \`const Reports = lazy(() => import('./Reports.jsx'))\`, written once at module level, makes the bundler emit a separate chunk that downloads only when that route renders. The first view then needs the shared code plus one route.
- **Prioritize the hero.** Load the LCP image eagerly with \`fetchpriority="high"\`. Never put \`loading="lazy"\` on it.
- **Defer the rest.** Images below the fold get \`loading="lazy"\` **and** \`width\` and \`height\`, so the browser reserves their space and nothing shifts. Fingerprinted chunks get \`immutable\` caching from the previous module.

## INP: less work per interaction

Re-rendering 6,000 table rows on every key press is the classic INP failure. **Virtualization** renders only the rows in the viewport plus a few extra (the *overscan*), and positions them inside a spacer as tall as the whole list.

\`\`\`js
${VISIBLE_RANGE}

visibleRange({ scrollTop: 4000, viewportHeight: 600, rowHeight: 40, total: 10000, overscan: 3 });
// { start: 97, end: 118 }: 21 rows in the DOM instead of 10,000
\`\`\`

Line by line: \`scrollTop / rowHeight\` is how many whole rows are above the viewport, so \`first\` is the first row that touches it (100). \`(scrollTop + viewportHeight) / rowHeight\` rounded **up** is one past the last row that touches the bottom edge (115), so \`end\` is exclusive. Overscan widens the window by 3 rows on each side so fast scrolling does not flash blank rows, and the clamps keep the range inside 0 and \`total\`. The work per render is now about viewport ÷ row height, whatever the list length.

> This course cannot run a browser. The items below compute budgets and windows as plain functions and ask you to judge real markup; measure the real thing in your browser's Performance panel.

### Common mistakes

- \`loading="lazy"\` on the hero image, which delays the LCP element itself.
- Images without \`width\` and \`height\`, so text jumps as each one arrives (CLS).
- Calling \`lazy()\` inside a component: every render creates a new component type, which remounts and reloads it.
- Virtualizing rows whose heights vary without measuring them, so the scroll bar jumps.
- Optimizing a lab score instead of the field p75 your users actually see.
`,
  [
    quiz({
      slug: 'quiz-lcp-element',
      prompt: 'A product page\'s LCP on phones is 4.1 s, and the LCP element is the hero image. Which change targets LCP most directly?',
      options: [
        'Load the hero eagerly with fetchpriority="high" and preload it, rather than lazy-loading it',
        'Wrap the related-products grid in React.memo so it renders fewer times',
        'Debounce the search box in the page header by 300 ms',
        'Throttle the scroll handler that updates the sticky header',
      ],
      answer: 0,
      hints: ['LCP is about one element. What delays that element from being painted?'],
      explanation:
        'LCP measures when the largest element, here the hero image, is painted, so the fix is to start that download early and at high priority. Memoizing the grid, debouncing search and throttling scroll all reduce work after interactions, which helps INP, not the first paint.',
      skills: ['frontend-performance'],
    }),
    quiz({
      slug: 'quiz-inp-cause',
      prompt: 'Typing in a filter box above a 5,000-row table feels laggy, and the profiler shows a 280 ms task after every key press. Which metric suffers, and what is the fix?',
      options: [
        'INP: render only the visible rows so each key press does less work',
        'LCP: preload the table data so the first paint happens sooner after load',
        'CLS: give each row a fixed height so the table stops shifting',
        'TTFB: cache the filter API response at the CDN for a minute',
      ],
      answer: 0,
      hints: ['The delay is between an input and the next paint, and it happens on every key press.'],
      explanation:
        'A 280 ms main-thread task after each key press is exactly what INP measures: input to next paint. The work is rendering 5,000 rows, so virtualizing the table (or rendering far fewer rows) fixes it. Preloading helps LCP, fixed heights help CLS, and there is no request to cache.',
      skills: ['frontend-performance'],
    }),
    quiz({
      slug: 'quiz-cls-dimensions',
      prompt: 'Below-the-fold product images use `loading="lazy"` but have no `width` or `height`. What do users see as they scroll?',
      options: [
        'Text jumps as each image arrives, since no space was reserved',
        'The images never load, because lazy images need explicit dimensions to start',
        'All the images download at once on page load, ignoring the lazy attribute',
        'Each image is stretched to the full page width until its file finishes loading',
      ],
      answer: 0,
      hints: ['How tall is an image box before the browser knows the image\'s size?'],
      explanation:
        'Without dimensions the browser lays each image out at zero height, then pushes the content below it down once the file arrives. That is layout shift (CLS). Setting width and height (or a CSS aspect-ratio) reserves the box up front while lazy loading still defers the download.',
      skills: ['frontend-performance'],
    }),
    quiz({
      slug: 'quiz-route-split',
      prompt: 'The app defines `const Reports = lazy(() => import(\'./Reports.jsx\'))` at module level and renders it only on `/reports`. What changes for a user who only ever opens the dashboard?',
      options: [
        'Reports is built as a separate chunk that this user never downloads',
        'Reports is downloaded first, then rendered when idle',
        'Nothing: lazy() only delays rendering, not downloading',
        'The app becomes one smaller bundle that is minified twice',
      ],
      answer: 0,
      hints: ['What does a dynamic `import()` tell the bundler?'],
      explanation:
        'A dynamic import is a split point: the bundler emits Reports and everything only it uses as a separate chunk, fetched the first time the component renders. A dashboard-only user never pays for it, so the first view downloads and parses less JavaScript.',
      skills: ['frontend-performance'],
    }),
    outputEx({
      slug: 'output-visible-window',
      difficulty: 2,
      code: VISIBLE_RANGE + '\n' + code`
        const list = { viewportHeight: 400, rowHeight: 40, total: 1000, overscan: 2 };
        for (const scrollTop of [0, 1000, 39600]) {
          const { start, end } = visibleRange({ ...list, scrollTop });
          console.log(scrollTop, start, end, end - start);
        }
      `,
      hints: ['400 / 40 = 10 rows fit in the viewport; overscan adds 2 on each side, unless a clamp stops it.'],
      explanation:
        'At the top, rows 0–9 are visible and overscan adds two below, but nothing above row 0: 12 rows. At 1000 px, rows 25–34 are visible, widened to 23–36: 14 rows. At the bottom (39600 = 40000 − 400), rows 990–999 are visible, widened to 988 but clamped at 1000: 12 rows. However long the list is, about 14 rows are in the DOM.',
      skills: ['frontend-performance'],
    }),
    codeEx({
      slug: 'visible-range',
      title: 'Compute the visible window of a long list',
      tier: 'core',
      prompt: code`
        Export \`visibleRange({ scrollTop, viewportHeight, rowHeight, total, overscan })\` for a virtualized list of fixed-height rows. Return \`{ start, end }\`, the rows to render, with \`end\` exclusive:

        - the first row is the one that contains pixel \`scrollTop\`: \`Math.floor(scrollTop / rowHeight)\`;
        - the window ends after the row that contains the viewport's bottom edge: \`Math.ceil((scrollTop + viewportHeight) / rowHeight)\`;
        - widen both sides by \`overscan\` rows (default 0), then clamp to \`0\` and \`total\`.

        \`scrollTop\` always lies within the list.
      `,
      starter: starter('visibleRange({ scrollTop, viewportHeight, rowHeight, total, overscan })'),
      solution: 'export function visibleRange({ scrollTop, viewportHeight, rowHeight, total, overscan = 0 }) {\n  const first = Math.floor(scrollTop / rowHeight);\n  const last = Math.ceil((scrollTop + viewportHeight) / rowHeight);\n  return { start: Math.max(0, first - overscan), end: Math.min(total, last + overscan) };\n}',
      tests: [
        { name: 'middle of a long list', code: "assert.equal(typeof mod.visibleRange, 'function', 'export visibleRange'); assert.deepStrictEqual(mod.visibleRange({ scrollTop: 4000, viewportHeight: 600, rowHeight: 40, total: 10000, overscan: 3 }), { start: 97, end: 118 });" },
        { name: 'clamps at the top', code: 'assert.deepStrictEqual(mod.visibleRange({ scrollTop: 0, viewportHeight: 600, rowHeight: 40, total: 10000, overscan: 5 }), { start: 0, end: 20 });' },
        { name: 'clamps at the bottom', code: 'assert.deepStrictEqual(mod.visibleRange({ scrollTop: 4200, viewportHeight: 600, rowHeight: 40, total: 120, overscan: 3 }), { start: 102, end: 120 });' },
        { name: 'partly visible rows count, overscan defaults to 0', code: 'assert.deepStrictEqual(mod.visibleRange({ scrollTop: 50, viewportHeight: 100, rowHeight: 40, total: 50 }), { start: 1, end: 4 }); assert.deepStrictEqual(mod.visibleRange({ scrollTop: 40, viewportHeight: 80, rowHeight: 40, total: 50 }), { start: 1, end: 3 });' },
        { name: 'short and empty lists', code: 'assert.deepStrictEqual(mod.visibleRange({ scrollTop: 0, viewportHeight: 600, rowHeight: 40, total: 4, overscan: 2 }), { start: 0, end: 4 }); assert.deepStrictEqual(mod.visibleRange({ scrollTop: 0, viewportHeight: 600, rowHeight: 40, total: 0 }), { start: 0, end: 0 });' },
      ],
      hints: ['Compute the first and one-past-last visible rows from pixels, then widen and clamp.', 'Round the bottom edge up: a row that is only partly visible still has to render.'],
      explanation:
        'Virtualization libraries (react-window, TanStack Virtual) run this calculation on every scroll event. Floor for the top edge and ceil for the bottom edge include partly visible rows; overscan hides the blank flash while new rows mount; the clamps keep the window inside the list. The DOM then holds about viewport ÷ row height + 2 × overscan rows, so a key press re-renders dozens of rows, not thousands.',
      skills: ['frontend-performance'],
    }),
    codeEx({
      slug: 'image-attrs',
      title: 'Attributes for hero and below-the-fold images',
      prompt: code`
        Export \`imageAttrs({ src, alt, width, height, priority })\` returning the attributes for an \`<img>\` as a new object.
        Without positive numeric \`width\` and \`height\`, throw a \`TypeError\` (missing dimensions cause layout shift).
        With \`priority: true\` (the LCP hero) return \`{ src, alt, width, height, loading: 'eager', fetchpriority: 'high' }\`; otherwise \`{ src, alt, width, height, loading: 'lazy', decoding: 'async' }\`. Do not mutate the input.
      `,
      starter: starter('imageAttrs({ src, alt, width, height, priority })'),
      solution: "export function imageAttrs({ src, alt, width, height, priority = false }) {\n  const ok = (n) => typeof n === 'number' && n > 0;\n  if (!ok(width) || !ok(height)) throw new TypeError('width and height are required');\n  return priority\n    ? { src, alt, width, height, loading: 'eager', fetchpriority: 'high' }\n    : { src, alt, width, height, loading: 'lazy', decoding: 'async' };\n}",
      tests: [
        { name: 'hero is eager and high priority', code: "assert.equal(typeof mod.imageAttrs, 'function', 'export imageAttrs'); assert.deepStrictEqual(mod.imageAttrs({ src: '/hero.avif', alt: 'Mug', width: 1200, height: 800, priority: true }), { src: '/hero.avif', alt: 'Mug', width: 1200, height: 800, loading: 'eager', fetchpriority: 'high' });" },
        { name: 'others are lazy by default', code: "assert.deepStrictEqual(mod.imageAttrs({ src: '/t.webp', alt: '', width: 160, height: 160 }), { src: '/t.webp', alt: '', width: 160, height: 160, loading: 'lazy', decoding: 'async' });" },
        { name: 'dimensions are required', code: "assert.throws(() => mod.imageAttrs({ src: '/a.png', alt: 'a', width: 100 }), TypeError); assert.throws(() => mod.imageAttrs({ src: '/a.png', alt: 'a', width: 0, height: 50 }), TypeError); assert.throws(() => mod.imageAttrs({ src: '/a.png', alt: 'a', width: '100', height: 50 }), TypeError);" },
        { name: 'any positive size is accepted', code: "assert.equal(mod.imageAttrs({ src: '/px.gif', alt: '', width: 1, height: 1 }).width, 1);" },
        { name: 'input is left untouched', code: "const input = Object.freeze({ src: '/a.png', alt: 'a', width: 10, height: 10 }); const out = mod.imageAttrs(input); assert.notEqual(out, input); assert.equal(out.loading, 'lazy');" },
      ],
      hints: ['Validate the dimensions first, then branch on priority.'],
      explanation:
        'Encoding the rule in one helper means no image ships without dimensions, and only the one hero opts out of lazy loading. Eager plus `fetchpriority="high"` starts the LCP download early; `loading="lazy"` with `decoding="async"` keeps the other images off the critical path, and the reserved box keeps CLS near zero.',
      skills: ['frontend-performance'],
    }),
    estimateEx({
      slug: 'est-bundle-download',
      title: 'Estimate: one big bundle on a slow phone',
      tier: 'core',
      prompt: 'A dashboard ships a single **1.2 MB** (compressed) JavaScript bundle. Your phone test profile is "slow 4G", about **1.6 Mbit/s**. **Estimate the seconds spent just downloading the bundle**, before any of it runs.',
      unit: 'seconds',
      answer: 6,
      tolerance: 2,
      chain: '- 1.6 Mbit/s ÷ 8 = 0.2 MB/s (200 KB/s)\n- 1.2 MB ÷ 0.2 MB/s = 6 s\n- Parsing and running it on a mid-range phone adds more on top',
      decides: 'Six seconds blows the 2.5 s LCP budget before rendering starts: split by route so the first view downloads a few hundred KB.',
      skills: ['frontend-performance', 'capacity-estimation'],
    }),
    estimateEx({
      slug: 'est-rows-rendered',
      title: 'Estimate: rows in the DOM after virtualizing',
      prompt: 'An orders table has **20,000** rows of **36 px**, a **720 px** viewport, and an overscan of **5 rows** on each side. **Estimate how many rows are mounted at once** after virtualization.',
      unit: 'rows',
      answer: 31,
      tolerance: { factor: 1.5 },
      chain: '- 720 ÷ 36 = 20 visible rows, plus 1 when the top row is cut off\n- + 5 overscan above and 5 below\n- ≈ 31 rows, the same for 200 or 2,000,000 rows',
      decides: 'About 30 rows per render fits easily inside a 200 ms INP budget; 20,000 never would.',
      skills: ['frontend-performance'],
    }),
    reviewEx({
      slug: 'review-product-page',
      title: 'Review: a product page component',
      lang: 'jsx',
      prompt: 'Review this product page. The hero image is the LCP element, the related grid sits below the fold, and reviews load on demand. Flag each line with a problem and tag it.',
      code: [
        "import { lazy, Suspense } from 'react';",
        '',
        'export function ProductPage({ product, related }) {',
        "  const Reviews = lazy(() => import('./Reviews.jsx'));",
        '  return (',
        '    <main>',
        '      <img src={product.heroUrl} alt={product.name} loading="lazy" />',
        '      <h1>{product.name}</h1>',
        '      <ul>',
        '        {related.map((p) => (',
        '          <li key={p.id}><img src={p.thumbUrl} alt={p.name} /></li>',
        '        ))}',
        '      </ul>',
        '      <Suspense fallback={<p>Loading reviews</p>}>',
        '        <Reviews productId={product.id} />',
        '      </Suspense>',
        '    </main>',
        '  );',
        '}',
      ].join('\n'),
      issues: [
        { match: "const Reviews = lazy(", category: 'bug', note: '`lazy()` inside the component makes a new component type on every render, so Reviews remounts and reloads each time. Define it once at module level.' },
        { match: 'alt={product.name} loading="lazy"', category: 'performance', note: 'The hero is the LCP element; lazy loading delays the very image LCP waits for. Load it eagerly with `fetchpriority="high"`.' },
        { match: '<img src={p.thumbUrl} alt={p.name} />', category: 'performance', note: 'Below-the-fold thumbnails without `width`/`height` shift the layout as they arrive (CLS) and compete with the hero. Add dimensions and `loading="lazy"`.' },
      ],
      explanation: 'Each fix targets one metric: the hero for LCP, reserved image boxes for CLS, and a stable lazy component so later interactions do not remount and refetch.',
      skills: ['frontend-performance', 'code-reading'],
    }),
    branchEx({
      slug: 'debug-slow-typing',
      title: 'Debugging session: a laggy search box',
      prompt: 'Support reports that **typing in the order-search box lags** on the 6,000-row orders table: letters appear in bursts. Field data shows an INP p75 of 640 ms on that page.',
      steps: [
        { text: 'You can reproduce it on a mid-range test phone.', question: 'What do you do first?', options: [
          { text: 'Record a Performance profile while typing and look for long tasks', correct: true, result: 'Each key press runs a 520 ms task: filtering takes 8 ms, re-rendering 6,000 rows takes the rest.' },
          { text: 'Rewrite the filter with a Set to make it linear', result: 'The filter was 8 ms of a 520 ms task, so INP barely moves.' },
          { text: 'Put the orders API behind the CDN', result: 'No request happens on a key press; the lag is all on the main thread.' },
        ] },
        { text: 'Every key press re-renders all 6,000 rows, but the viewport shows about 18.', question: 'What is the fix?', options: [
          { text: 'Wrap each row in React.memo and keep rendering all of them', result: 'The filter changes which rows exist, so thousands still render: about 300 ms per key press.' },
          { text: 'Virtualize the table so only the visible rows plus overscan render', result: 'The task per key press drops to about 25 ms, and INP p75 falls to around 120 ms.' },
          { text: 'Debounce filtering by 2 seconds', result: 'Results now appear 2 s late, and the 500 ms render still freezes the page when they do.' },
        ], answer: 1 },
        { text: 'The virtualized table is fast, but the scroll bar jumps when rows with long notes are taller than the rest.', question: 'What do you do?', options: [
          { text: 'Give rows a fixed height (truncate notes), or measure and cache each height', correct: true, result: 'The spacer has the right height, so the scroll position stays stable.' },
          { text: 'Turn virtualization off for rows that have notes', result: 'Those rows are back to full rendering cost, and the lag returns on accounts with many notes.' },
          { text: 'Raise the overscan to 500 rows', result: 'Every scroll renders 1,000 rows again, so the jank returns and the jump stays.' },
        ] },
      ],
      resolution: 'The lag was render work, not the filter or the network. Virtualizing the table cut INP p75 from 640 ms to about 120 ms, and stable row heights kept scrolling smooth.',
      skills: ['frontend-performance', 'debugging'],
    }),
    writtenEx({
      slug: 'explain-frontend-budget',
      title: 'Explain: LCP, INP and what moves each',
      tier: 'core',
      difficulty: 2,
      starter: '',
      prompt: 'In 2–3 sentences, explain what LCP and INP measure, one change that improves each, and why you judge them on real devices rather than your laptop.',
      solution:
        'LCP is when the largest content, often the hero image, is painted; aim for 2.5 s. INP is the slowest input-to-next-paint; aim for 200 ms. Load the hero eagerly and split code by route for LCP; keep handlers short and virtualize long lists for INP. Fast laptops hide what phones feel.',
      rubric: [
        { id: 'lcp', label: 'Says LCP is when the largest visible element is painted (good at 2.5 s or less) and names a fix such as an eager hero or route splitting.' },
        { id: 'inp', label: 'Says INP is the delay from an interaction to the next paint (good at 200 ms or less) and names a fix such as virtualization or shorter tasks.' },
        { id: 'why-field', label: 'Says real users on slower phones and networks (field p75) see much worse numbers than a developer laptop.' },
      ],
      hints: ['One metric is about the first load, the other about every click and key press.'],
      explanation: 'Naming the metric first keeps the fix honest: preloading cannot fix a slow click, and virtualizing a list cannot fix a slow hero image.',
      skills: ['frontend-performance'],
    }),
  ]
);

export default module_('frontend', 'Frontend Performance', [frontendPerformance]);
