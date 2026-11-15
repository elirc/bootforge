import { lesson, module_, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx } from '../_lib.mjs';
import { R, fullId } from './_css.mjs';

const M = 'grid';
const full = fullId(M);

const ROUND = 'const round2 = (n) => Math.round(n * 100) / 100;';

// ---------- Lesson 1: tracks ----------

const gridTracks = lesson('grid-tracks', 'Tracks, fr & minmax', `
## Rows and columns are tracks

\`display: grid\` divides the container into **tracks** (columns and rows) separated by **lines**. \`grid-template-columns\` lists the column track sizes:

\`\`\`css
.layout { display: grid; grid-template-columns: 200px 1fr 2fr; column-gap: 20px; }
\`\`\`

Track sizes can be:

- **fixed**: \`200px\`, or a percentage of the container (\`25%\`)
- **flexible**: \`fr\` units, which share the **leftover** space after fixed tracks and gaps are subtracted
- **\`minmax(min, max)\`**: never smaller than \`min\`, never larger than \`max\`
- **\`repeat(n, ...)\`**: shorthand for writing a pattern \`n\` times

### How fr is resolved

1. Subtract fixed tracks and all gaps from the container: that is the leftover space.
2. Divide by the total number of \`fr\`: that is the size of \`1fr\`.
3. If a flexible track's share would be smaller than its minimum (from \`minmax\`), it becomes fixed at its minimum, and steps 1 and 2 run again without it.

### Worked example

Container 1040px, \`grid-template-columns: 200px 1fr 3fr\`, \`column-gap: 20px\`.

- Gaps: 3 tracks have 2 gaps = 40px.
- Leftover: 1040 − 200 − 40 = 800px.
- Total fr = 4, so \`1fr\` = 200px.
- Tracks: **200, 200, 600**.

### Responsive grids without media queries

\`repeat(auto-fill, minmax(200px, 1fr))\` creates as many columns as fit at 200px or more, then stretches them to fill the row. The count is \`floor((container + gap) / (min + gap))\`, at least 1. With \`auto-fit\`, empty columns collapse, so a few items stretch across the whole row instead of leaving empty tracks.

The exercises resolve tracks as plain arrays of numbers, a simplified model of the CSS Grid track sizing algorithm (no content-based \`auto\` tracks).

### Common mistakes

- Forgetting to subtract gaps before dividing the leftover space among \`fr\` tracks.
- Expecting \`1fr\` to always be equal widths. It shares leftover space; with \`minmax(0, 1fr)\` versus a plain \`1fr\` and long content, results differ.
- Mixing up \`auto-fill\` (keeps empty tracks) and \`auto-fit\` (collapses them).
`, [
  quiz({
    slug: 'quiz-fr-size',
    prompt: 'A grid is 800px wide with `grid-template-columns: 200px 1fr 1fr;` and no gaps. How wide is each `1fr` column?',
    options: ['300px', '266.67px', '400px', '200px'],
    answer: 0,
    hints: ['fr shares only the space left after fixed tracks.'],
    explanation: 'Leftover space is 800 − 200 = 600px, split over 2fr, so each `1fr` column is 300px. `fr` never includes the fixed tracks in its calculation.',
    skills: ['css-layout'],
  }),
  outputEx({
    slug: 'output-fr-sim',
    prompt: 'This simulation resolves fixed (number) and fr (string) tracks with no gaps. Predict exactly what it prints.',
    code: R`
      function fr(container, tracks) {
        const fixed = tracks.filter((t) => typeof t === 'number').reduce((a, b) => a + b, 0);
        const frs = tracks.filter((t) => typeof t === 'string').reduce((a, t) => a + parseFloat(t), 0);
        const unit = Math.max(0, container - fixed) / frs;
        return tracks.map((t) => (typeof t === 'number' ? t : parseFloat(t) * unit));
      }
      console.log(fr(600, [100, '1fr', '1fr']).join(' '));
      console.log(fr(600, ['1fr', '2fr', '3fr']).join(' '));
      console.log(fr(250, [200, 100, '1fr']).join(' '));`,
    hints: ['In the last call the fixed tracks already exceed the container.'],
    explanation: 'First: 500px left over for 2fr gives 250 each. Second: 600 / 6 = 100 per fr, so 100, 200, 300. Third: the fixed tracks need 300px in a 250px container, so the leftover is clamped to 0 and the fr track gets nothing; the grid overflows.',
    skills: ['css-layout'],
  }),
  stepsEx({
    slug: 'worked-fr-gaps',
    title: 'Resolving fr with gaps',
    prompt: 'Goal: resolve `grid-template-columns: 200px 1fr 3fr` in a 1040px container with `column-gap: 20px`.',
    steps: [
      { text: 'Start with the gaps. Gaps sit between tracks, not at the edges.',
        question: 'How much space do the gaps take?', options: ['40px', '60px', '20px'], answer: 0 },
      { text: 'Three tracks have two gaps: 2 × 20 = 40px. Now subtract the fixed track too.',
        question: 'What is the leftover space for fr tracks?', options: ['800px', '840px', '1000px'], answer: 0 },
      { text: 'Leftover = 1040 − 200 − 40 = 800px. There are 1 + 3 = 4fr in total.',
        question: 'How wide is the `3fr` column?', options: ['600px', '200px', '630px'], answer: 0 },
      { text: '1fr = 800 / 4 = 200px, so the columns are **200, 200, 600**. Check: 200 + 20 + 200 + 20 + 600 = 1040. Forgetting the gaps would make 1fr = 210 and the grid would overflow by 40px.' },
    ],
    explanation: 'Resolve in order: gaps, fixed tracks, then divide what is left by the total fr. Checking that tracks plus gaps add back up to the container catches the most common mistake, forgetting the gaps.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'expand-repeat',
    title: 'Expand repeat()',
    prompt: `Export \`expandRepeat(template)\` that replaces every \`repeat(n, pattern)\` with the pattern written out \`n\` times, and returns the track list separated by single spaces. \`n\` is a positive integer and patterns never contain parentheses.`,
    fn: 'expandRepeat',
    cases: [
      { args: ['repeat(3, 1fr) 200px'], expect: '1fr 1fr 1fr 200px' },
      { args: ['repeat(2, 100px 1fr)'], expect: '100px 1fr 100px 1fr' },
      { args: ['50px repeat(2, 2fr) 50px'], expect: '50px 2fr 2fr 50px' },
      { args: ['1fr'], expect: '1fr' },
      { args: ['repeat(2,  1fr)   repeat(1, 3rem)'], expect: '1fr 1fr 3rem' },
    ],
    starter: 'export function expandRepeat(template) {\n  // your code here\n}\n',
    solution: R`
      export function expandRepeat(template) {
        const expanded = template.replace(/repeat\(\s*(\d+)\s*,\s*([^)]*)\)/g, (m, n, pattern) =>
          Array(Number(n)).fill(pattern.trim()).join(' '));
        return expanded.trim().split(/\s+/).join(' ');
      }`,
    hints: ['A regex with two capture groups can find the count and the pattern.', 'Normalize whitespace at the end by splitting and joining.'],
    explanation: 'A `replace` callback receives the count and pattern for each `repeat()`, so each can be expanded in place with `Array(n).fill(pattern)`. Normalizing whitespace afterwards gives a clean list no matter how the original was spaced.',
    skills: ['css-layout', 'regex-basics'],
  }),
  fnEx({
    slug: 'track-lines',
    title: 'Where each track starts and ends',
    difficulty: 1,
    prompt: `Export \`trackLines(sizes, gap)\` returning \`[start, end]\` for each track, given resolved track sizes and the gap between tracks. The first track starts at 0.`,
    fn: 'trackLines',
    cases: [
      { args: [[100, 200, 100], 10], expect: [[0, 100], [110, 310], [320, 420]] },
      { args: [[50], 0], expect: [[0, 50]] },
      { args: [[], 5], expect: [] },
      { args: [[30, 30], 0], expect: [[0, 30], [30, 60]] },
    ],
    starter: 'export function trackLines(sizes, gap) {\n  // your code here\n}\n',
    solution: R`
      export function trackLines(sizes, gap) {
        let x = 0;
        return sizes.map((size) => {
          const span = [x, x + size];
          x += size + gap;
          return span;
        });
      }`,
    hints: ['Keep a running position and advance by size plus gap.'],
    explanation: 'Each track starts where the previous one ended plus the gap. These offsets are what a browser uses to position an item that starts on a given grid line.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'span-box',
    title: 'Pixel box for a spanning item',
    prompt: `Export \`spanBox(sizes, gap, start, end)\` returning \`{ x, width }\` for an item placed from column line \`start\` to line \`end\` (1-based, end exclusive), given the resolved track sizes and the gap between tracks. A spanning item also covers the gaps between the tracks it spans.`,
    fn: 'spanBox',
    cases: [
      { args: [[100, 200, 100], 10, 1, 3], expect: { x: 0, width: 310 } },
      { args: [[100, 200, 100], 10, 2, 4], expect: { x: 110, width: 310 } },
      { args: [[100, 200, 100], 10, 3, 4], expect: { x: 320, width: 100 } },
      { args: [[50, 50, 50, 50], 0, 2, 3], expect: { x: 50, width: 50 } },
      { args: [[80, 120], 20, 1, 3], expect: { x: 0, width: 220 } },
    ],
    starter: 'export function spanBox(sizes, gap, start, end) {\n  // your code here\n}\n',
    solution: R`
      export function spanBox(sizes, gap, start, end) {
        const sum = (arr) => arr.reduce((a, b) => a + b, 0);
        const x = sum(sizes.slice(0, start - 1)) + gap * (start - 1);
        const width = sum(sizes.slice(start - 1, end - 1)) + gap * (end - start - 1);
        return { x, width };
      }`,
    hints: ['Tracks before the start line are `sizes.slice(0, start - 1)`, and each has a gap after it.', 'An item spanning k tracks covers k − 1 gaps.'],
    explanation: 'Line numbers map to array indexes by subtracting 1. The item\'s x is every track and gap before its start line; its width is the spanned tracks plus the gaps between them, but not the gaps at its outer edges.',
    skills: ['css-layout'],
  }),
  parsonsEx({
    slug: 'parsons-resolve-tracks',
    title: 'Resolve px and fr tracks',
    prompt: 'Arrange the lines into `resolveTracks(container, template, gap)` for templates of `px` and `fr` tracks separated by single spaces.',
    lines: ['function resolveTracks(container, template, gap) {', "  const tracks = template.split(' ');", "  const fixed = tracks.reduce((s, t) => (t.endsWith('px') ? s + parseFloat(t) : s), 0);", '  const leftover = container - fixed - gap * (tracks.length - 1);', "  const frSize = leftover / tracks.reduce((s, t) => (t.endsWith('fr') ? s + parseFloat(t) : s), 0);", "  return tracks.map((t) => (t.endsWith('fr') ? parseFloat(t) * frSize : parseFloat(t)));", '}'],
    distractors: ['  const leftover = container - fixed;'],
    hints: ['Each line uses the value computed by the line before it.'],
    explanation: 'The chain is: parse tracks, sum the fixed sizes, subtract fixed sizes and gaps to get the leftover, divide by the total fr, then map each track. The distractor forgets the gaps, which makes the grid overflow by exactly the total gap width.',
    skills: ['css-layout'],
  }),
  spotEx({
    slug: 'spot-fr-gap',
    title: 'Grid overflows by the gaps',
    prompt: '`resolveTracks(620, "1fr 1fr 1fr", 10)` returns three tracks of about 206.67px, so with the two 10px gaps the grid is 640px wide and overflows its 620px container. Click the buggy line.',
    code: R`
      function resolveTracks(container, template, gap) {
        const tracks = template.split(' ');
        let fixed = 0;
        let totalFr = 0;
        for (const t of tracks) {
          if (t.endsWith('fr')) totalFr += parseFloat(t);
          else fixed += parseFloat(t);
        }
        const frSize = (container - fixed) / totalFr;
        return tracks.map((t) => (t.endsWith('fr') ? parseFloat(t) * frSize : parseFloat(t)));
      }`,
    bugLines: [9],
    hints: ['The `gap` parameter is never used.'],
    explanation: 'Line 9 divides the container minus fixed tracks, but the gaps also take space before fr is resolved. It should subtract `gap * (tracks.length - 1)`, giving 600 / 3 = 200px per track.',
    skills: ['css-layout', 'debugging'],
  }),
  fnEx({
    slug: 'resolve-tracks',
    title: 'Resolve px, %, and fr tracks',
    reviewOf: full('grid-tracks', 'resolve-minmax-tracks'),
    prompt: `Export \`resolveTracks(container, template, gap)\`. The template lists tracks separated by spaces: \`Npx\`, \`N%\` (of the container), or \`Nfr\`. Subtract fixed tracks and gaps, then share the leftover among fr tracks by their fr values. If the leftover is negative, fr tracks get 0. Round to 2 decimals.`,
    fn: 'resolveTracks',
    cases: [
      { args: [600, '100px 1fr 2fr', 0], expect: [100, 166.67, 333.33] },
      { args: [620, '1fr 1fr 1fr', 10], expect: [200, 200, 200] },
      { args: [1000, '25% 1fr 200px', 20], expect: [250, 510, 200] },
      { args: [300, '200px 200px 1fr', 0], expect: [200, 200, 0] },
      { args: [400, '50% 50%', 0], expect: [200, 200] },
    ],
    starter: 'export function resolveTracks(container, template, gap) {\n  // your code here\n}\n',
    solution: R`
      ${ROUND}
      export function resolveTracks(container, template, gap) {
        const tracks = template.trim().split(/\s+/);
        const fixedSize = (t) => (t.endsWith('%') ? (container * parseFloat(t)) / 100 : parseFloat(t));
        let fixed = 0;
        let totalFr = 0;
        for (const t of tracks) {
          if (t.endsWith('fr')) totalFr += parseFloat(t);
          else fixed += fixedSize(t);
        }
        const leftover = Math.max(0, container - fixed - gap * (tracks.length - 1));
        const frSize = totalFr ? leftover / totalFr : 0;
        return tracks.map((t) => round2(t.endsWith('fr') ? parseFloat(t) * frSize : fixedSize(t)));
      }`,
    hints: ['Percentages resolve against the container width.', 'Clamp the leftover at 0 before dividing it among fr tracks.'],
    explanation: 'Fixed tracks (px and %) are sized first, then gaps are reserved, and only what remains is shared by fr. Clamping at 0 models an overfull grid: fr tracks collapse and the fixed tracks overflow, as in the fourth case.',
    skills: ['css-layout'],
  }),
  fillEx({
    slug: 'fill-auto-fill',
    title: 'A responsive card grid',
    prompt: 'Fill the blanks so the grid shows as many columns as fit, each at least 200px wide and stretched to fill the row. Empty tracks should be kept, not collapsed.',
    template: '.cards {\n  display: ___;\n  grid-template-columns: repeat(___, minmax(___, 1fr));\n  gap: 16px;\n}',
    blanks: [['grid'], ['auto-fill'], ['200px']],
    hints: ['Of the two auto keywords, one keeps empty tracks.'],
    explanation: '`repeat(auto-fill, minmax(200px, 1fr))` makes as many 200px-or-wider columns as fit and stretches them with `1fr`. `auto-fill` keeps empty tracks; `auto-fit` would collapse them so a few cards stretch across the row.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'auto-fill-count',
    title: 'How many columns fit?',
    prompt: `Export \`autoFillCount(container, min, gap)\` returning the number of columns created by \`repeat(auto-fill, minmax(min, 1fr))\` with the given gap: the largest n such that n × min + (n − 1) × gap ≤ container, but at least 1.`,
    fn: 'autoFillCount',
    cases: [
      { args: [1000, 200, 0], expect: 5 },
      { args: [1000, 200, 20], expect: 4 },
      { args: [150, 200, 10], expect: 1 },
      { args: [640, 300, 16], expect: 2 },
      { args: [960, 240, 0], expect: 4 },
      { args: [939, 300, 20], expect: 2 },
    ],
    starter: 'export function autoFillCount(container, min, gap) {\n  // your code here\n}\n',
    solution: R`
      export function autoFillCount(container, min, gap) {
        return Math.max(1, Math.floor((container + gap) / (min + gap)));
      }`,
    hints: ['Write the condition for n columns, n × min + (n − 1) × gap ≤ container, and solve it for n.', 'Add one gap to the container so every column can be counted as min + gap.'],
    explanation: 'n columns need n × min + (n − 1) × gap. Adding one extra gap to both sides gives n × (min + gap) ≤ container + gap, so a single division and floor finds n. The `max(1, ...)` matches the spec: at least one repetition, even if it overflows.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'repeat-item-width',
    title: 'auto-fill versus auto-fit',
    prompt: `Export \`repeatItemWidth(container, min, gap, itemCount, mode)\` returning the width of each item for \`repeat(mode, minmax(min, 1fr))\`, where \`mode\` is \`'auto-fill'\` or \`'auto-fit'\` and there are \`itemCount\` items (at least 1).

- First compute the column count n as in the previous exercise.
- \`auto-fill\`: all n columns share the row (empty ones keep their space).
- \`auto-fit\`: empty columns collapse, so only min(n, itemCount) columns share the row.
- Each column gets (container − gaps between the sharing columns) / count, but never less than \`min\`. Round to 2 decimals.`,
    fn: 'repeatItemWidth',
    cases: [
      { args: [1000, 200, 0, 2, 'auto-fill'], expect: 200 },
      { args: [1000, 200, 0, 2, 'auto-fit'], expect: 500 },
      { args: [1000, 200, 20, 10, 'auto-fit'], expect: 235 },
      { args: [1000, 200, 20, 3, 'auto-fit'], expect: 320 },
      { args: [1000, 200, 20, 3, 'auto-fill'], expect: 235 },
      { args: [150, 200, 10, 4, 'auto-fill'], expect: 200 },
    ],
    starter: 'export function repeatItemWidth(container, min, gap, itemCount, mode) {\n  // your code here\n}\n',
    solution: R`
      ${ROUND}
      export function repeatItemWidth(container, min, gap, itemCount, mode) {
        const n = Math.max(1, Math.floor((container + gap) / (min + gap)));
        const k = mode === 'auto-fit' ? Math.min(n, itemCount) : n;
        return round2(Math.max(min, (container - gap * (k - 1)) / k));
      }`,
    hints: ['The two modes differ only in how many columns share the space.', 'Use `Math.max(min, ...)` for the case where even one column does not fit.'],
    explanation: 'With few items, `auto-fill` leaves empty tracks so cards stay near their minimum width, while `auto-fit` collapses those tracks and the items stretch: 2 items become 500px each instead of 200px. With enough items to fill every column, the two modes look identical.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'resolve-minmax-tracks',
    title: 'Challenge: fr tracks with minimums',
    difficulty: 3,
    prompt: `Export \`resolveMinmaxTracks(container, tracks, gap)\`. \`tracks\` is an array of strings: \`'Npx'\`, \`'Nfr'\`, or \`'minmax(Apx, Nfr)'\` (a flexible track of N fr that is never smaller than A).

1. Fixed px tracks and the gaps are subtracted from the container to get the leftover space.
2. 1fr = leftover / total fr of the flexible tracks.
3. If any flexible track's share (fr × 1fr) is below its minimum, **all** such tracks become fixed at their minimum. Remove them, and repeat from step 1 with the remaining flexible tracks.
4. A plain \`Nfr\` track has a minimum of 0. If the leftover is negative, treat it as 0.

Return the sizes rounded to 2 decimals.`,
    fn: 'resolveMinmaxTracks',
    cases: [
      { args: [600, ['minmax(200px, 1fr)', '1fr', '1fr'], 0], expect: [200, 200, 200] },
      { args: [500, ['minmax(250px, 1fr)', '1fr', '1fr'], 0], expect: [250, 125, 125] },
      { args: [800, ['100px', 'minmax(300px, 1fr)', '2fr'], 20], expect: [100, 300, 360] },
      { args: [400, ['minmax(300px, 1fr)', 'minmax(200px, 1fr)'], 0], expect: [300, 200] },
      { args: [900, ['1fr', 'minmax(100px, 2fr)'], 0], expect: [300, 600] },
      { args: [600, ['minmax(150px, 1fr)', 'minmax(150px, 1fr)', '4fr'], 0], expect: [150, 150, 300] },
    ],
    starter: 'export function resolveMinmaxTracks(container, tracks, gap) {\n  // your code here\n}\n',
    solution: R`
      ${ROUND}
      export function resolveMinmaxTracks(container, tracks, gap) {
        const parsed = tracks.map((t) => {
          const m = t.match(/^minmax\(\s*([\d.]+)px\s*,\s*([\d.]+)fr\s*\)$/);
          if (m) return { min: Number(m[1]), fr: Number(m[2]) };
          if (t.endsWith('fr')) return { min: 0, fr: parseFloat(t) };
          return { fixed: parseFloat(t) };
        });
        const sizes = parsed.map((p) => (p.fixed !== undefined ? p.fixed : null));
        while (true) {
          const flexible = parsed.map((_, i) => i).filter((i) => sizes[i] === null);
          if (flexible.length === 0) break;
          const used = sizes.reduce((s, v) => s + (v ?? 0), 0);
          const leftover = Math.max(0, container - used - gap * (tracks.length - 1));
          const unit = leftover / flexible.reduce((s, i) => s + parsed[i].fr, 0);
          const tooSmall = flexible.filter((i) => parsed[i].fr * unit < parsed[i].min);
          if (tooSmall.length === 0) {
            for (const i of flexible) sizes[i] = parsed[i].fr * unit;
            break;
          }
          for (const i of tooSmall) sizes[i] = parsed[i].min;
        }
        return sizes.map(round2);
      }`,
    hints: ['Parse each track into either `{ fixed }` or `{ min, fr }`.', 'Keep sizes in an array where `null` means "still flexible"; frozen tracks count as used space.', 'Each pass: compute 1fr, find every flexible track below its minimum, freeze them all, and repeat until none are too small.'],
    explanation: 'This is the core of the spec\'s "find the size of an fr" step. A track that cannot shrink to its fair share is taken out of the flexible pool at its minimum, and the remaining space is shared again. In the third case the `minmax(300px, 1fr)` track would only get 220px, so it freezes at 300 and the `2fr` track takes the remaining 360px.',
    skills: ['css-layout'],
  }),
]);

// ---------- Lesson 2: lines, spans, areas ----------

const gridAreas = lesson('grid-areas', 'Lines, Spans & Template Areas', `
## Placing items on lines

Grid lines are numbered from 1. A grid with 3 columns has **4** column lines. Negative numbers count from the end: \`-1\` is the last line. Items are placed by naming the start and end lines:

\`\`\`css
.hero    { grid-column: 1 / -1; }      /* first line to last line: full width */
.sidebar { grid-column: 1 / span 2; }  /* start at line 1, cover 2 tracks */
.badge   { grid-column: 3; }           /* start at line 3, cover 1 track */
\`\`\`

### Template areas

\`grid-template-areas\` draws the layout as text. Each string is a row; each word is a cell. Repeating a name makes an area span cells. A \`.\` is an empty cell.

\`\`\`css
.page {
  grid-template-areas:
    "header header"
    "side   main"
    "footer footer";
}
.page > header { grid-area: header; }
\`\`\`

Every named area must form a **rectangle**. An L-shape or a name split into two pieces makes the whole declaration invalid, and the browser ignores it.

### Worked example

For the template above, \`header\` occupies row 1, columns 1 to 2. Its lines are row 1 → 2 and column 1 → 3 (the end line is one past the last cell). \`main\` is row 2 → 3, column 2 → 3. So \`grid-area: main\` is the same as \`grid-row: 2 / 3; grid-column: 2 / 3\`.

### Auto-placement

Items without a position are auto-placed **row by row**. The default \`grid-auto-flow: row\` is **sparse**: the placement cursor only moves forward, so a wide item that does not fit at the end of a row moves down and leaves a hole. \`grid-auto-flow: row dense\` searches from the start for every item and back-fills holes, at the cost of visual order no longer matching source order.

The exercises model these rules with plain objects: line numbers, area maps, and an occupancy grid for auto-placement.

### Common mistakes

- Off-by-one end lines: an item covering columns 1 and 2 ends at line **3**.
- Writing a non-rectangular area and wondering why the layout silently fails.
- Using \`dense\` for content where order matters for reading or keyboard focus.
`, [
  quiz({
    slug: 'quiz-lines',
    prompt: 'A grid has `grid-template-columns: repeat(4, 1fr)`. What does `grid-column: 2 / -1` cover?',
    options: ['Columns 2, 3, and 4', 'Only column 2', 'Columns 2 and 3', 'Columns 1 to 4'],
    answer: 0,
    hints: ['Four columns have five lines. Which line is -1?'],
    explanation: 'Four tracks create lines 1 to 5, and `-1` is line 5. Line 2 to line 5 covers tracks 2, 3, and 4. `1 / -1` is the common way to make an item span the full width.',
    skills: ['css-layout'],
  }),
  flashcard({
    slug: 'card-dense',
    front: 'What does `grid-auto-flow: dense` change about auto-placement?',
    back: 'Each auto-placed item is searched for from the **start** of the grid, so later small items fill holes left by earlier large ones. Default (sparse) placement only moves forward.',
    explanation: 'Dense packing can reorder items visually, so it suits image galleries better than content where order carries meaning.',
    skills: ['css-layout'],
  }),
  stepsEx({
    slug: 'worked-area-lines',
    title: 'From template to line numbers',
    prompt: 'Goal: find the grid lines for the `nav` area in this template.\n\n```css\ngrid-template-areas:\n  "logo nav  nav"\n  "side main main"\n  "side main main";\n```',
    steps: [
      { text: 'Find every cell named `nav`. It appears in row 1, in columns 2 and 3.',
        question: 'What are nav\'s column lines?', options: ['2 / 4', '2 / 3', '1 / 3'], answer: 0 },
      { text: 'The area starts at column line 2 and ends one past its last cell, column 3, so at line **4**. Rows: it only occupies row 1, so row lines **1 / 2**.',
        question: 'Now `side`: which row lines does it cover?', options: ['2 / 4', '2 / 3', '1 / 3'], answer: 0 },
      { text: '`side` occupies rows 2 and 3 in column 1, so `grid-row: 2 / 4; grid-column: 1 / 2`.',
        question: 'If the last row were changed to `"side side main"`, would the template still be valid?', options: ['No, side would become an L-shape', 'Yes, areas can be any shape', 'Yes, but main would shrink'], answer: 0 },
      { text: 'An L-shaped `side` (column 1 in row 2, columns 1 and 2 in row 3) is not a rectangle, so the whole `grid-template-areas` declaration would be invalid and ignored. Every named area must cover a filled rectangle of cells.' },
    ],
    explanation: 'An area\'s start line is its first cell\'s index plus 1, and its end line is its last cell\'s index plus 2 (one line past the cell). The rectangle rule is checked across the whole template, which is why one bad area breaks everything.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'parse-areas',
    title: 'Parse template areas',
    prompt: `Export \`parseAreas(rows)\`. \`rows\` is an array of \`grid-template-areas\` strings (cells separated by whitespace; \`.\` is an empty cell). Return an object mapping each area name to \`{ rowStart, rowEnd, colStart, colEnd }\` grid line numbers. You can assume every area is a valid rectangle.`,
    fn: 'parseAreas',
    cases: [
      { args: [['header header', 'side main', 'footer footer']], expect: { header: { rowStart: 1, rowEnd: 2, colStart: 1, colEnd: 3 }, side: { rowStart: 2, rowEnd: 3, colStart: 1, colEnd: 2 }, main: { rowStart: 2, rowEnd: 3, colStart: 2, colEnd: 3 }, footer: { rowStart: 3, rowEnd: 4, colStart: 1, colEnd: 3 } } },
      { args: [['a a b', 'a a b', '. c c']], expect: { a: { rowStart: 1, rowEnd: 3, colStart: 1, colEnd: 3 }, b: { rowStart: 1, rowEnd: 3, colStart: 3, colEnd: 4 }, c: { rowStart: 3, rowEnd: 4, colStart: 2, colEnd: 4 } } },
      { args: [['solo']], expect: { solo: { rowStart: 1, rowEnd: 2, colStart: 1, colEnd: 2 } } },
      { args: [['  nav   nav ', ' .  main']], expect: { nav: { rowStart: 1, rowEnd: 2, colStart: 1, colEnd: 3 }, main: { rowStart: 2, rowEnd: 3, colStart: 2, colEnd: 3 } } },
    ],
    starter: 'export function parseAreas(rows) {\n  // your code here\n}\n',
    solution: R`
      export function parseAreas(rows) {
        const areas = {};
        rows.forEach((row, r) => {
          row.trim().split(/\s+/).forEach((name, c) => {
            if (name === '.') return;
            const a = areas[name] ?? (areas[name] = { rowStart: r + 1, rowEnd: r + 2, colStart: c + 1, colEnd: c + 2 });
            a.rowEnd = Math.max(a.rowEnd, r + 2);
            a.colEnd = Math.max(a.colEnd, c + 2);
          });
        });
        return areas;
      }`,
    hints: ['Walk every cell with its row and column index.', 'The first time you see a name, record its start lines; afterwards, extend its end lines.', 'An end line is the cell index plus 2 (index + 1 for the 1-based line, + 1 to go past the cell).'],
    explanation: 'Scanning row by row means the first cell seen for a name is its top-left corner, so start lines are set once. End lines only grow. Converting 0-based cell indexes to 1-based lines is where the off-by-one errors live: a cell at index c sits between lines c + 1 and c + 2.',
    skills: ['css-layout'],
  }),
  parsonsEx({
    slug: 'parsons-parse-areas',
    title: 'Area parser',
    prompt: 'Arrange the lines into `parseAreas(rows)`, which maps each area name to its grid lines.',
    lines: ['function parseAreas(rows) {', '  const areas = {};', '  rows.forEach((row, r) => {', '    row.trim().split(/\\s+/).forEach((name, c) => {', "      if (name === '.') return;", '      const a = areas[name] ?? (areas[name] = { rowStart: r + 1, rowEnd: r + 2, colStart: c + 1, colEnd: c + 2 });', '      Object.assign(a, { rowEnd: Math.max(a.rowEnd, r + 2), colEnd: Math.max(a.colEnd, c + 2) });', '    });', '  });', '  return areas;', '}'],
    distractors: ["      if (name === '.') continue;"],
    hints: ['Inside a `forEach` callback, how do you skip one element?'],
    explanation: 'The nested `forEach` calls visit every cell. Empty cells are skipped with `return`, because `continue` is a syntax error inside a callback function. Each named cell creates or extends its area\'s line numbers.',
    skills: ['css-layout'],
  }),
  spotEx({
    slug: 'spot-area-end-lines',
    title: 'Areas one track too small',
    prompt: 'For `["header header", "side main"]` this parser reports header as `colStart: 1, colEnd: 2` (it should be 3), and `main` gets `rowStart: 2, rowEnd: 2`, an area with no height. Click every buggy line.',
    code: R`
      function parseAreas(rows) {
        const areas = {};
        rows.forEach((row, r) => {
          row.split(' ').forEach((name, c) => {
            if (name === '.') return;
            const a = areas[name] ?? (areas[name] = { rowStart: r + 1, colStart: c + 1, rowEnd: 0, colEnd: 0 });
            a.rowEnd = Math.max(a.rowEnd, r + 1);
            a.colEnd = Math.max(a.colEnd, c + 1);
          });
        });
        return areas;
      }`,
    bugLines: [7, 8],
    hints: ['A cell at index c sits between which two lines?'],
    explanation: 'Lines 7 and 8 record the end line as the cell\'s own start line (`index + 1`). The end line is one past the cell, so both should use `+ 2`. Start lines on line 6 are correct.',
    skills: ['css-layout', 'debugging'],
  }),
  fnEx({
    slug: 'invalid-areas',
    title: 'Find non-rectangular areas',
    prompt: `Export \`invalidAreas(rows)\` returning the alphabetically sorted names of areas that do **not** form a filled rectangle. An area is valid when every cell inside its bounding box has its name. \`.\` cells are empty and never invalid.`,
    fn: 'invalidAreas',
    cases: [
      { args: [['a a', 'a b']], expect: ['a'] },
      { args: [['header header', 'side main', 'footer footer']], expect: [] },
      { args: [['a b a']], expect: ['a'] },
      { args: [['x y', 'y x']], expect: ['x', 'y'] },
      { args: [['. a', 'a a']], expect: ['a'] },
      { args: [['m m .', 'm m .']], expect: [] },
    ],
    starter: 'export function invalidAreas(rows) {\n  // your code here\n}\n',
    solution: R`
      export function invalidAreas(rows) {
        const grid = rows.map((row) => row.trim().split(/\s+/));
        const boxes = {};
        grid.forEach((cells, r) => cells.forEach((name, c) => {
          if (name === '.') return;
          const b = boxes[name] ?? (boxes[name] = { r0: r, r1: r, c0: c, c1: c });
          b.r0 = Math.min(b.r0, r); b.r1 = Math.max(b.r1, r);
          b.c0 = Math.min(b.c0, c); b.c1 = Math.max(b.c1, c);
        }));
        const bad = [];
        for (const [name, b] of Object.entries(boxes)) {
          let ok = true;
          for (let r = b.r0; r <= b.r1; r++) {
            for (let c = b.c0; c <= b.c1; c++) if (grid[r][c] !== name) ok = false;
          }
          if (!ok) bad.push(name);
        }
        return bad.sort();
      }`,
    hints: ['First find each name\'s bounding box (min and max row and column).', 'Then check every cell inside the box.'],
    explanation: 'A shape is a filled rectangle exactly when every cell of its bounding box belongs to it. That catches L-shapes, split areas like `a b a`, and crossed areas. Browsers run the same check and drop the entire declaration if any area fails.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'parse-placement',
    title: 'Parse grid-column values',
    prompt: `Export \`parsePlacement(value, trackCount)\` returning \`{ start, end }\` line numbers for a \`grid-column\` or \`grid-row\` value on a grid with \`trackCount\` explicit tracks. Forms: \`"a"\` (covers one track), \`"a / b"\`, and \`"a / span n"\`. Negative line numbers count from the end: \`-1\` is line \`trackCount + 1\`.`,
    fn: 'parsePlacement',
    cases: [
      { args: ['2 / 4', 3], expect: { start: 2, end: 4 } },
      { args: ['1 / span 2', 4], expect: { start: 1, end: 3 } },
      { args: ['1 / -1', 3], expect: { start: 1, end: 4 } },
      { args: ['3', 5], expect: { start: 3, end: 4 } },
      { args: ['-3 / -1', 4], expect: { start: 3, end: 5 } },
      { args: ['2 / span 3', 6], expect: { start: 2, end: 5 } },
    ],
    starter: 'export function parsePlacement(value, trackCount) {\n  // your code here\n}\n',
    solution: R`
      export function parsePlacement(value, trackCount) {
        const toLine = (n) => (n < 0 ? trackCount + 2 + n : n);
        const [startText, endText] = value.split('/').map((s) => s.trim());
        const start = toLine(Number(startText));
        if (endText === undefined) return { start, end: start + 1 };
        if (endText.startsWith('span')) return { start, end: start + Number(endText.slice(4)) };
        return { start, end: toLine(Number(endText)) };
      }`,
    hints: ['Split on `/` and trim both halves.', 'With n tracks there are n + 1 lines, so line -1 is n + 1 and line -k is n + 2 − k.'],
    explanation: 'Converting negative lines with `trackCount + 2 + n` maps -1 to the last line. `span n` is relative to the start line, so it is added rather than converted. Note that negative lines count from the end of the **explicit** grid, so `1 / -1` does not include implicitly added tracks.',
    skills: ['css-layout'],
  }),
  matchEx({
    slug: 'match-grid-props',
    title: 'Grid properties',
    prompt: 'Match each declaration with what it does.',
    pairs: [
      ['`grid-template-columns`', 'Sets the size of each explicit column track'],
      ['`grid-template-areas`', 'Names regions with a text map of cells'],
      ['`grid-column: 1 / -1`', 'Spans from the first line to the last explicit line'],
      ['`grid-auto-flow: row dense`', 'Back-fills earlier holes with later items'],
      ['`grid-auto-rows`', 'Sizes rows created implicitly by extra items'],
    ],
    hints: ['"auto" properties deal with what the browser creates on its own.'],
    explanation: 'The `template` properties define the explicit grid; the `auto` properties govern implicit tracks and placement. `1 / -1` is the idiom for full width, and `dense` changes the placement search.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'areas-overlap',
    title: 'Do two items overlap?',
    difficulty: 1,
    prompt: `Export \`overlaps(a, b)\` for two placed grid items, each \`{ colStart, colEnd, rowStart, rowEnd }\` (line numbers, end exclusive). Return \`true\` if they share at least one cell. Items that only touch along a line do not overlap.`,
    fn: 'overlaps',
    cases: [
      { args: [{ colStart: 1, colEnd: 3, rowStart: 1, rowEnd: 2 }, { colStart: 2, colEnd: 4, rowStart: 1, rowEnd: 2 }], expect: true },
      { args: [{ colStart: 1, colEnd: 2, rowStart: 1, rowEnd: 2 }, { colStart: 2, colEnd: 3, rowStart: 1, rowEnd: 2 }], expect: false },
      { args: [{ colStart: 1, colEnd: 3, rowStart: 1, rowEnd: 3 }, { colStart: 2, colEnd: 3, rowStart: 2, rowEnd: 3 }], expect: true },
      { args: [{ colStart: 1, colEnd: 3, rowStart: 1, rowEnd: 2 }, { colStart: 1, colEnd: 3, rowStart: 2, rowEnd: 3 }], expect: false },
      { args: [{ colStart: 2, colEnd: 3, rowStart: 1, rowEnd: 4 }, { colStart: 1, colEnd: 4, rowStart: 2, rowEnd: 3 }], expect: true },
    ],
    starter: 'export function overlaps(a, b) {\n  // your code here\n}\n',
    solution: R`
      export function overlaps(a, b) {
        const cols = a.colStart < b.colEnd && b.colStart < a.colEnd;
        const rows = a.rowStart < b.rowEnd && b.rowStart < a.rowEnd;
        return cols && rows;
      }`,
    hints: ['Two ranges [s1, e1) and [s2, e2) overlap when s1 < e2 and s2 < e1.', 'Items overlap only if both their column ranges and their row ranges overlap.'],
    explanation: 'Because end lines are exclusive, strict `<` makes touching items (one ends on line 2, the other starts on line 2) count as separate. Grid allows overlapping items on purpose, for layered designs, so checking for it is a useful tool for linting layouts.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'areas-to-template',
    title: 'Write the template from areas',
    prompt: `Export \`areasToTemplate(areas, rowCount, colCount)\`, the inverse of \`parseAreas\`. \`areas\` maps names to \`{ rowStart, rowEnd, colStart, colEnd }\`. Return an array of \`rowCount\` strings, each with \`colCount\` cell names separated by single spaces, using \`.\` for cells no area covers.`,
    fn: 'areasToTemplate',
    cases: [
      { args: [{ header: { rowStart: 1, rowEnd: 2, colStart: 1, colEnd: 3 }, main: { rowStart: 2, rowEnd: 3, colStart: 2, colEnd: 3 } }, 2, 2], expect: ['header header', '. main'] },
      { args: [{ a: { rowStart: 1, rowEnd: 2, colStart: 1, colEnd: 2 } }, 1, 3], expect: ['a . .'] },
      { args: [{ side: { rowStart: 1, rowEnd: 3, colStart: 1, colEnd: 2 }, top: { rowStart: 1, rowEnd: 2, colStart: 2, colEnd: 4 }, body: { rowStart: 2, rowEnd: 3, colStart: 2, colEnd: 4 } }, 2, 3], expect: ['side top top', 'side body body'] },
      { args: [{}, 2, 1], expect: ['.', '.'] },
    ],
    starter: 'export function areasToTemplate(areas, rowCount, colCount) {\n  // your code here\n}\n',
    solution: R`
      export function areasToTemplate(areas, rowCount, colCount) {
        const grid = Array.from({ length: rowCount }, () => Array(colCount).fill('.'));
        for (const [name, a] of Object.entries(areas)) {
          for (let r = a.rowStart; r < a.rowEnd; r++) {
            for (let c = a.colStart; c < a.colEnd; c++) grid[r - 1][c - 1] = name;
          }
        }
        return grid.map((cells) => cells.join(' '));
      }`,
    hints: ['Start with a grid full of `.`.', 'Line numbers are 1-based and end lines are exclusive, so loop from start to end − 1 and subtract 1 for the array index.'],
    explanation: 'Filling a 2D array then joining each row is the direct inverse of parsing. `Array.from` with a factory creates independent rows; `Array(rowCount).fill([])` would share one row array and corrupt every row at once.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'auto-place',
    title: 'Challenge: sparse auto-placement',
    difficulty: 3,
    prompt: `Export \`autoPlace(columns, items)\` simulating \`grid-auto-flow: row\` (sparse) on a grid with \`columns\` columns and as many rows as needed. Each item is \`{ colSpan, rowSpan }\` (\`rowSpan\` defaults to 1; \`colSpan\` ≤ \`columns\`). Return \`[{ row, col }]\`, each item's 1-based start lines.

Placement: keep a cursor at (row 1, col 1). For each item, starting from the cursor, try positions moving right along the row; if the item would extend past the last column, move to column 1 of the next row. Place the item at the first position where all the cells it covers are free, mark them occupied, and move the cursor to the column just after the item (same row). The cursor never moves backward.`,
    fn: 'autoPlace',
    cases: [
      { args: [3, [{ colSpan: 1 }, { colSpan: 2 }, { colSpan: 2 }, { colSpan: 1 }]], expect: [{ row: 1, col: 1 }, { row: 1, col: 2 }, { row: 2, col: 1 }, { row: 2, col: 3 }] },
      { args: [3, [{ colSpan: 2 }, { colSpan: 2 }, { colSpan: 1 }]], expect: [{ row: 1, col: 1 }, { row: 2, col: 1 }, { row: 2, col: 3 }] },
      { args: [2, [{ colSpan: 1, rowSpan: 2 }, { colSpan: 1 }, { colSpan: 1 }, { colSpan: 1 }]], expect: [{ row: 1, col: 1 }, { row: 1, col: 2 }, { row: 2, col: 2 }, { row: 3, col: 1 }] },
      { args: [4, [{ colSpan: 3 }, { colSpan: 3 }, { colSpan: 1 }]], expect: [{ row: 1, col: 1 }, { row: 2, col: 1 }, { row: 2, col: 4 }] },
      { args: [3, [{ colSpan: 1, rowSpan: 2 }, { colSpan: 2, rowSpan: 2 }, { colSpan: 3 }]], expect: [{ row: 1, col: 1 }, { row: 1, col: 2 }, { row: 3, col: 1 }] },
    ],
    starter: 'export function autoPlace(columns, items) {\n  // your code here\n}\n',
    solution: R`
      export function autoPlace(columns, items) {
        const taken = new Set();
        const key = (r, c) => r + ',' + c;
        const fits = (r, c, cs, rs) => {
          for (let dr = 0; dr < rs; dr++) {
            for (let dc = 0; dc < cs; dc++) if (taken.has(key(r + dr, c + dc))) return false;
          }
          return true;
        };
        let row = 1;
        let col = 1;
        return items.map(({ colSpan, rowSpan = 1 }) => {
          while (true) {
            if (col + colSpan - 1 > columns) { row++; col = 1; continue; }
            if (fits(row, col, colSpan, rowSpan)) break;
            col++;
          }
          for (let dr = 0; dr < rowSpan; dr++) {
            for (let dc = 0; dc < colSpan; dc++) taken.add(key(row + dr, col + dc));
          }
          const placed = { row, col };
          col += colSpan;
          return placed;
        });
      }`,
    hints: ['Track occupied cells in a Set of "row,col" strings.', 'Search from the cursor: wrap to the next row when the item would pass the last column, otherwise step right until it fits.', 'After placing, the cursor moves to `col + colSpan` on the same row.'],
    explanation: 'Sparse placement never looks back, so a wide item that cannot fit at the end of a row leaves a hole that later small items will not fill, as in the second and fourth cases. Row-spanning items occupy cells in later rows, which is why the occupancy set is needed rather than just a cursor.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'auto-place-dense',
    title: 'Dense auto-placement',
    reviewOf: full('grid-areas', 'auto-place'),
    prompt: `Export \`autoPlaceDense(columns, spans)\` simulating \`grid-auto-flow: row dense\` for single-row items. \`spans\` lists each item's column span (≤ \`columns\`). For **every** item, search from row 1, column 1, scanning each row left to right, and place it at the first position where all its cells are free. Return \`[{ row, col }]\` start lines.`,
    fn: 'autoPlaceDense',
    cases: [
      { args: [3, [2, 2, 1]], expect: [{ row: 1, col: 1 }, { row: 2, col: 1 }, { row: 1, col: 3 }] },
      { args: [4, [3, 3, 1]], expect: [{ row: 1, col: 1 }, { row: 2, col: 1 }, { row: 1, col: 4 }] },
      { args: [2, [1, 1, 1]], expect: [{ row: 1, col: 1 }, { row: 1, col: 2 }, { row: 2, col: 1 }] },
      { args: [3, [1, 3, 1]], expect: [{ row: 1, col: 1 }, { row: 2, col: 1 }, { row: 1, col: 2 }] },
    ],
    starter: 'export function autoPlaceDense(columns, spans) {\n  // your code here\n}\n',
    solution: R`
      export function autoPlaceDense(columns, spans) {
        const taken = new Set();
        return spans.map((span) => {
          for (let row = 1; ; row++) {
            for (let col = 1; col + span - 1 <= columns; col++) {
              let free = true;
              for (let c = col; c < col + span; c++) if (taken.has(row + ',' + c)) free = false;
              if (free) {
                for (let c = col; c < col + span; c++) taken.add(row + ',' + c);
                return { row, col };
              }
            }
          }
        });
      }`,
    hints: ['There is no cursor: each search starts at row 1, column 1.', 'Only consider starting columns where the item fits inside the grid.'],
    explanation: 'Dense placement restarts its search for every item, so the 1-column item in the first case fills the hole at row 1, column 3 that sparse placement would leave. The visual order then differs from source order, which is fine for a photo wall but confusing for a list someone reads or tabs through.',
    skills: ['css-layout'],
  }),
]);

export default module_(M, 'Grid Layout', [gridTracks, gridAreas]);
