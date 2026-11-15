import { lesson, module_, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx } from '../_lib.mjs';
import { R, fullId } from './_css.mjs';

const M = 'flexbox';
const full = fullId(M);

const ROUND = 'const round2 = (n) => Math.round(n * 100) / 100;';

// ---------- Lesson 1: axes, alignment, wrapping ----------

const flexAxes = lesson('flex-axes', 'Axes, Alignment & Wrapping', `
## Two axes, not "horizontal and vertical"

\`display: flex\` lays children out along a **main axis**. \`flex-direction\` picks it:

- \`row\` (default): main axis runs left to right, cross axis top to bottom.
- \`column\`: main axis runs top to bottom, cross axis left to right.
- \`row-reverse\` and \`column-reverse\` flip the direction of the main axis.

Every alignment property is defined in terms of these axes, not screen directions:

- \`justify-content\` distributes **free space along the main axis**.
- \`align-items\` positions items **along the cross axis** within their line.

So in a column container, \`justify-content: center\` centers vertically. This is the single most common flexbox confusion.

### Distributing free space

Free space is the container's main size minus the items' sizes (and gaps). \`justify-content\` decides where it goes:

| value | free space goes |
|---|---|
| \`flex-start\` / \`flex-end\` | all at the end / all at the start |
| \`center\` | half before the first item, half after the last |
| \`space-between\` | equally between items, none at the edges |
| \`space-around\` | equal slot around each item, so edges get half a gap |
| \`space-evenly\` | equal gaps everywhere, edges included |

With \`flex-wrap: wrap\`, items that do not fit start a new **flex line**. Each line is laid out and justified on its own, and lines stack along the cross axis.

### Worked example

Container 300px, three 50px items, so 150px is free.

- \`space-between\`: two gaps of 75 → items at 0, 125, 250.
- \`space-around\`: each item gets a 50px slot, 25 on each side → 25, 125, 225.
- \`space-evenly\`: four gaps of 37.5 → 37.5, 125, 212.5.

The exercises simulate these rules with plain arrays of item sizes, the same arithmetic a browser runs for each flex line.

### Common mistakes

- Using \`align-items\` to center along the main axis, or \`justify-content\` for the cross axis.
- Expecting \`align-items: stretch\` to stretch an item that has an explicit height. A set size wins over stretch.
- Forgetting that \`order\` and \`row-reverse\` change only the visual order, not the tab order or reading order for screen readers.
`, [
  quiz({
    slug: 'quiz-column-justify',
    prompt: 'A container has `display: flex; flex-direction: column; height: 400px; justify-content: center;`. What does `justify-content: center` do here?',
    options: ['Centers the items vertically', 'Centers the items horizontally', 'Nothing, because justify-content only works on rows', 'Centers the text inside each item'],
    answer: 0,
    hints: ['`justify-content` always works along the main axis. Which way does the main axis run in a column?'],
    explanation: 'In a column container the main axis is vertical, so `justify-content` distributes free vertical space. To center horizontally in a column you would use `align-items: center`, which works on the cross axis.',
    skills: ['css-layout'],
  }),
  outputEx({
    slug: 'output-axes',
    prompt: 'This snippet maps a flex direction to the physical dimension each alignment property controls. Predict exactly what it prints.',
    code: R`
      const axes = (dir) => (dir.startsWith('row') ? ['width', 'height'] : ['height', 'width']);
      for (const dir of ['row', 'column-reverse']) {
        const [main, cross] = axes(dir);
        console.log(dir + ': justify-content -> ' + main + ', align-items -> ' + cross);
      }`,
    hints: ['`column-reverse` still starts with "column".'],
    explanation: 'A row\'s main axis is horizontal, so `justify-content` works on width. Any column direction, reversed or not, has a vertical main axis, so the two properties swap. Reversal changes direction, not which axis is main.',
    skills: ['css-layout'],
  }),
  stepsEx({
    slug: 'worked-nav-spacing',
    title: 'Spacing a nav bar',
    prompt: 'Goal: a 500px nav bar holds three links that are 80px, 120px, and 100px wide. Find each link\'s left edge under `space-between`, then under `space-evenly`.',
    steps: [
      { text: 'First compute the free space: 500 − (80 + 120 + 100) = 200px.',
        question: 'With `space-between`, how big is each gap?', options: ['100px', '50px', '66.67px'], answer: 0 },
      { text: '`space-between` puts free space only between items. Three items have two gaps, so each gap is 200 / 2 = 100px. Left edges: 0, then 0 + 80 + 100 = **180**, then 180 + 120 + 100 = **400**. The last link ends exactly at 500.',
        question: 'With `space-evenly`, how many equal gaps share the 200px?', options: ['4', '3', '2'], answer: 0 },
      { text: '`space-evenly` puts equal gaps before, between, and after: n + 1 = 4 gaps of 50px.',
        question: 'Where does the second link start under `space-evenly`?', options: ['180', '130', '200'], answer: 0 },
      { text: 'Left edges: **50**, 50 + 80 + 50 = **180**, 180 + 120 + 50 = **350**. The last link ends at 450, leaving the final 50px gap.\n\nThe second link starts at 180 in both cases by coincidence; the outer links move inward by one gap each.' },
    ],
    explanation: 'Every `justify-content` value is a rule for splitting the same free space. Count the gaps the value creates (n − 1, n + 1, or n slots), divide, then walk the items accumulating size plus gap.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'flex-axes',
    title: 'Name the axes',
    difficulty: 1,
    prompt: `Export \`axes(direction)\` for a \`flex-direction\` value (\`'row'\`, \`'row-reverse'\`, \`'column'\`, \`'column-reverse'\`). Return \`{ main, cross, reversed }\` where \`main\` and \`cross\` are \`'horizontal'\` or \`'vertical'\`.`,
    fn: 'axes',
    cases: [
      { args: ['row'], expect: { main: 'horizontal', cross: 'vertical', reversed: false } },
      { args: ['row-reverse'], expect: { main: 'horizontal', cross: 'vertical', reversed: true } },
      { args: ['column'], expect: { main: 'vertical', cross: 'horizontal', reversed: false } },
      { args: ['column-reverse'], expect: { main: 'vertical', cross: 'horizontal', reversed: true } },
    ],
    starter: 'export function axes(direction) {\n  // your code here\n}\n',
    solution: R`
      export function axes(direction) {
        const row = direction.startsWith('row');
        return {
          main: row ? 'horizontal' : 'vertical',
          cross: row ? 'vertical' : 'horizontal',
          reversed: direction.endsWith('-reverse'),
        };
      }`,
    hints: ['Two independent questions: row or column, and reversed or not.'],
    explanation: 'The direction value encodes two separate facts. `row` versus `column` picks which physical axis is main, and the cross axis is always the other one. `-reverse` only flips the direction items flow along the main axis.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'justify-offsets',
    title: 'justify-content offsets',
    prompt: `Export \`justifyOffsets(containerSize, sizes, justify)\` returning the main-axis start position of each item. Supported values: \`flex-start\`, \`flex-end\`, \`center\`, \`space-between\`, \`space-around\`, \`space-evenly\`. There is no gap, and you can assume the items fit (free space ≥ 0). A single item under \`space-between\` sits at the start.`,
    fn: 'justifyOffsets',
    cases: [
      { args: [300, [50, 50, 50], 'flex-start'], expect: [0, 50, 100] },
      { args: [300, [50, 50, 50], 'flex-end'], expect: [150, 200, 250] },
      { args: [300, [50, 50, 50], 'center'], expect: [75, 125, 175] },
      { args: [300, [50, 50, 50], 'space-between'], expect: [0, 125, 250] },
      { args: [300, [50, 50, 50], 'space-around'], expect: [25, 125, 225] },
      { args: [300, [50, 50, 50], 'space-evenly'], expect: [37.5, 125, 212.5] },
      { args: [100, [40], 'space-between'], expect: [0] },
      { args: [500, [80, 120, 100], 'space-between'], expect: [0, 180, 400] },
    ],
    starter: 'export function justifyOffsets(containerSize, sizes, justify) {\n  // your code here\n}\n',
    solution: R`
      export function justifyOffsets(containerSize, sizes, justify) {
        const n = sizes.length;
        const free = containerSize - sizes.reduce((a, b) => a + b, 0);
        let start = 0;
        let between = 0;
        if (justify === 'flex-end') start = free;
        else if (justify === 'center') start = free / 2;
        else if (justify === 'space-between') between = n > 1 ? free / (n - 1) : 0;
        else if (justify === 'space-around') { between = free / n; start = between / 2; }
        else if (justify === 'space-evenly') { between = free / (n + 1); start = between; }
        const out = [];
        let x = start;
        for (const size of sizes) {
          out.push(x);
          x += size + between;
        }
        return out;
      }`,
    hints: ['Every value reduces to two numbers: where the first item starts, and the extra space between items.', 'space-around: each item gets free / n, half on each side, so the start is half a slot.'],
    explanation: 'Reducing each keyword to a start offset plus a between-items gap means one loop places every item. `space-around` is the subtle one: each item owns a slot of free / n split on both sides, so edges get half the gap that sits between items.',
    skills: ['css-layout'],
  }),
  parsonsEx({
    slug: 'parsons-center-offsets',
    title: 'Centering along the main axis',
    prompt: 'Arrange the lines into `centerOffsets(container, sizes)`, which returns each item\'s start position under `justify-content: center`.',
    lines: ['function centerOffsets(container, sizes) {', '  const total = sizes.reduce((a, b) => a + b, 0);', '  let x = (container - total) / 2;', '  return sizes.map((size) => {', '    const start = x;', '    x += size;', '    return start;', '  });', '}'],
    distractors: ['  let x = container - total;'],
    hints: ['Record the current position before advancing it.'],
    explanation: 'Centering puts half the free space before the first item, so `x` starts at `(container - total) / 2`. Inside the map, the start is captured before `x` advances by the item size. The distractor starts at the full free space, which is `flex-end`.',
    skills: ['css-layout'],
  }),
  spotEx({
    slug: 'spot-space-around',
    title: 'space-around pushed right',
    prompt: '`spaceAround(300, [50, 50, 50])` returns `[50, 150, 250]`. A browser gives `[25, 125, 225]`, and the last item should not touch the right edge. Click the buggy line.',
    code: R`
      function spaceAround(container, sizes) {
        const free = container - sizes.reduce((a, b) => a + b, 0);
        const slot = free / sizes.length;
        let x = slot;
        return sizes.map((s) => {
          const at = x;
          x += s + slot;
          return at;
        });
      }`,
    bugLines: [4],
    hints: ['Each item\'s slot is split on both sides. How much of it lies before the first item?'],
    explanation: 'With `space-around`, each item gets a slot of free / n split evenly on its two sides, so only half a slot lies before the first item. Line 4 starts at a whole slot, shifting everything right by 25px. It should be `slot / 2`.',
    skills: ['css-layout', 'debugging'],
  }),
  fnEx({
    slug: 'wrap-lines',
    title: 'Break items into flex lines',
    prompt: `Export \`wrapLines(containerSize, sizes, gap)\` for \`flex-wrap: wrap\`. Fill each line greedily: an item joins the current line if the line's used size plus \`gap\` (when the line is not empty) plus the item size is at most \`containerSize\`; otherwise it starts a new line. An item larger than the container still gets a line of its own. Return an array of lines, each an array of item indexes.`,
    fn: 'wrapLines',
    cases: [
      { args: [300, [100, 100, 100, 100], 0], expect: [[0, 1, 2], [3]] },
      { args: [300, [100, 100, 100, 100], 10], expect: [[0, 1], [2, 3]] },
      { args: [200, [250, 50, 50], 0], expect: [[0], [1, 2]] },
      { args: [500, [], 8], expect: [] },
      { args: [100, [30, 30, 30, 30], 5], expect: [[0, 1, 2], [3]] },
      { args: [200, [50, 250, 50], 0], expect: [[0], [1], [2]] },
    ],
    starter: 'export function wrapLines(containerSize, sizes, gap) {\n  // your code here\n}\n',
    solution: R`
      export function wrapLines(containerSize, sizes, gap) {
        const lines = [];
        let line = [];
        let used = 0;
        sizes.forEach((size, i) => {
          const needed = line.length ? used + gap + size : size;
          if (line.length && needed > containerSize) {
            lines.push(line);
            line = [i];
            used = size;
          } else {
            line.push(i);
            used = needed;
          }
        });
        if (line.length) lines.push(line);
        return lines;
      }`,
    hints: ['Track the current line and how much of it is used.', 'Only add a gap when the line already has an item.', 'Do not forget to push the last line after the loop.'],
    explanation: 'Flex wrapping is greedy: each item goes on the current line if it fits, otherwise it starts the next one. Checking `line.length` before breaking ensures an oversized item still lands somewhere instead of producing an empty line. The 5px gaps in the fifth case fit exactly, since 30 + 5 + 30 + 5 + 30 = 100.',
    skills: ['css-layout'],
  }),
  fillEx({
    slug: 'fill-center-column',
    title: 'Center in a column',
    prompt: 'Fill the blanks so the toolbar\'s children are centered both vertically and horizontally.',
    template: '.toolbar {\n  display: ___;\n  flex-direction: column;\n  /* center along the vertical (main) axis */\n  ___: center;\n  /* center along the horizontal (cross) axis */\n  ___: center;\n}',
    blanks: [['flex'], ['justify-content'], ['align-items']],
    hints: ['In a column, the main axis is vertical.'],
    explanation: '`display: flex` makes it a flex container. In a column, `justify-content` works on the vertical main axis and `align-items` on the horizontal cross axis.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'align-cross',
    title: 'align-items on the cross axis',
    prompt: `Export \`alignCross(lineSize, items, align)\` returning \`[{ offset, size }]\` for each item along the cross axis of one flex line. Each item is \`{ size, explicit }\`: \`size\` is its natural or declared cross size, and \`explicit\` is true when the size was set in CSS. Support \`flex-start\`, \`flex-end\`, \`center\`, and \`stretch\`. \`stretch\` grows an item to \`lineSize\` only if its size is not explicit; otherwise the item stays at \`flex-start\`.`,
    fn: 'alignCross',
    cases: [
      { args: [100, [{ size: 40, explicit: false }, { size: 60, explicit: true }], 'stretch'], expect: [{ offset: 0, size: 100 }, { offset: 0, size: 60 }] },
      { args: [100, [{ size: 40, explicit: false }, { size: 60, explicit: true }], 'center'], expect: [{ offset: 30, size: 40 }, { offset: 20, size: 60 }] },
      { args: [100, [{ size: 40, explicit: false }, { size: 60, explicit: true }], 'flex-end'], expect: [{ offset: 60, size: 40 }, { offset: 40, size: 60 }] },
      { args: [100, [{ size: 40, explicit: false }, { size: 60, explicit: true }], 'flex-start'], expect: [{ offset: 0, size: 40 }, { offset: 0, size: 60 }] },
      { args: [48, [{ size: 24, explicit: true }], 'center'], expect: [{ offset: 12, size: 24 }] },
    ],
    starter: 'export function alignCross(lineSize, items, align) {\n  // your code here\n}\n',
    solution: R`
      export function alignCross(lineSize, items, align) {
        return items.map(({ size, explicit }) => {
          if (align === 'stretch') return { offset: 0, size: explicit ? size : lineSize };
          if (align === 'flex-end') return { offset: lineSize - size, size };
          if (align === 'center') return { offset: (lineSize - size) / 2, size };
          return { offset: 0, size };
        });
      }`,
    hints: ['Each item is aligned independently within the line.', 'For stretch, check `explicit` before changing the size.'],
    explanation: 'Cross-axis alignment treats each item separately: its free space is just `lineSize - size`. `stretch` is the default, which is why flex items in a row all become as tall as the tallest one, unless an explicit height switches stretching off for that item.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'visual-order',
    title: 'order and reverse directions',
    prompt: `Export \`visualOrder(items, direction)\` returning item ids in the order they appear along the main axis from the physical start (left for rows, top for columns). Each item is \`{ id, order }\`; a missing \`order\` is 0. Items sort by \`order\` ascending, keeping source order for ties. A \`-reverse\` direction reverses the result.`,
    fn: 'visualOrder',
    cases: [
      { args: [[{ id: 'a' }, { id: 'b', order: -1 }, { id: 'c' }], 'row'], expect: ['b', 'a', 'c'] },
      { args: [[{ id: 'a', order: 2 }, { id: 'b', order: 1 }, { id: 'c', order: 1 }], 'row'], expect: ['b', 'c', 'a'] },
      { args: [[{ id: 'a', order: 2 }, { id: 'b', order: 1 }, { id: 'c', order: 1 }], 'row-reverse'], expect: ['a', 'c', 'b'] },
      { args: [[{ id: 'x' }, { id: 'y' }], 'column-reverse'], expect: ['y', 'x'] },
      { args: [[{ id: 'logo' }, { id: 'menu', order: 1 }, { id: 'search' }], 'column'], expect: ['logo', 'search', 'menu'] },
    ],
    starter: 'export function visualOrder(items, direction) {\n  // your code here\n}\n',
    solution: R`
      export function visualOrder(items, direction) {
        const sorted = items
          .map((it, i) => ({ id: it.id, order: it.order ?? 0, i }))
          .sort((a, b) => a.order - b.order || a.i - b.i)
          .map((it) => it.id);
        return direction.endsWith('-reverse') ? sorted.reverse() : sorted;
      }`,
    hints: ['Default missing `order` with `?? 0`.', 'Break ties by source index, then reverse at the end if needed.'],
    explanation: 'The visual sequence is "sort by order, stable", then optionally reversed by the direction. Only the painting changes: keyboard focus and screen readers still follow the source order, which is why reordering meaningful content with CSS is an accessibility risk.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'layout-flex-wrap',
    title: 'Challenge: wrapped, justified flex layout',
    difficulty: 3,
    prompt: `Export \`layoutFlexWrap(containerWidth, items, gap, justify)\` returning \`[{ x, y }]\` (top-left corner) for each item in a row container with \`flex-wrap: wrap\` and \`gap\` used for both rows and columns. Each item is \`{ w, h }\` and does not grow or shrink.

1. Break items into lines greedily (an item joins the current line if used + gap + w ≤ containerWidth; an oversized item gets its own line).
2. Each line's height is its tallest item. Lines stack from y = 0 with \`gap\` between them; items sit at the top of their line.
3. Within each line, apply \`justify\` (\`flex-start\`, \`flex-end\`, \`center\`, \`space-between\`) to the free space left after item widths and gaps. A one-item line under \`space-between\` sits at the start.`,
    fn: 'layoutFlexWrap',
    cases: [
      { args: [300, [{ w: 100, h: 40 }, { w: 100, h: 60 }, { w: 100, h: 20 }, { w: 50, h: 30 }], 10, 'flex-start'], expect: [{ x: 0, y: 0 }, { x: 110, y: 0 }, { x: 0, y: 70 }, { x: 110, y: 70 }] },
      { args: [300, [{ w: 100, h: 40 }, { w: 100, h: 60 }, { w: 100, h: 20 }, { w: 50, h: 30 }], 10, 'space-between'], expect: [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 0, y: 70 }, { x: 250, y: 70 }] },
      { args: [300, [{ w: 100, h: 40 }, { w: 100, h: 60 }, { w: 100, h: 20 }, { w: 50, h: 30 }], 10, 'center'], expect: [{ x: 45, y: 0 }, { x: 155, y: 0 }, { x: 70, y: 70 }, { x: 180, y: 70 }] },
      { args: [300, [{ w: 100, h: 40 }, { w: 100, h: 60 }, { w: 100, h: 20 }, { w: 50, h: 30 }], 10, 'flex-end'], expect: [{ x: 90, y: 0 }, { x: 200, y: 0 }, { x: 140, y: 70 }, { x: 250, y: 70 }] },
      { args: [200, [{ w: 60, h: 10 }, { w: 60, h: 10 }, { w: 60, h: 10 }], 10, 'space-between'], expect: [{ x: 0, y: 0 }, { x: 70, y: 0 }, { x: 140, y: 0 }] },
      { args: [240, [{ w: 200, h: 30 }, { w: 200, h: 50 }], 0, 'space-between'], expect: [{ x: 0, y: 0 }, { x: 0, y: 30 }] },
    ],
    starter: 'export function layoutFlexWrap(containerWidth, items, gap, justify) {\n  // your code here\n}\n',
    solution: R`
      export function layoutFlexWrap(containerWidth, items, gap, justify) {
        const lines = [];
        let line = [];
        let used = 0;
        items.forEach((it, i) => {
          const needed = line.length ? used + gap + it.w : it.w;
          if (line.length && needed > containerWidth) {
            lines.push(line);
            line = [i];
            used = it.w;
          } else {
            line.push(i);
            used = needed;
          }
        });
        if (line.length) lines.push(line);
        const out = new Array(items.length);
        let y = 0;
        for (const ids of lines) {
          const n = ids.length;
          const widths = ids.reduce((s, i) => s + items[i].w, 0);
          const free = containerWidth - widths - gap * (n - 1);
          let x = 0;
          let extra = 0;
          if (justify === 'flex-end') x = free;
          else if (justify === 'center') x = free / 2;
          else if (justify === 'space-between' && n > 1) extra = free / (n - 1);
          for (const i of ids) {
            out[i] = { x, y };
            x += items[i].w + gap + extra;
          }
          y += Math.max(...ids.map((i) => items[i].h)) + gap;
        }
        return out;
      }`,
    hints: ['Do it in two passes: first group items into lines, then place each line.', 'Per line, free space = container − item widths − gaps between items.', 'Advance y by the tallest item in the line plus the gap.'],
    explanation: 'Flex layout really is per line: wrapping decides the lines first, then each line is justified independently and lines stack along the cross axis. That is why the last line of a wrapped `space-between` row often looks odd: its items spread across the full width even when there are only two of them, as in the second case.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'justify-with-gap',
    title: 'Justify with a gap',
    reviewOf: full('flex-axes', 'layout-flex-wrap'),
    prompt: `Export \`justifyWithGap(containerSize, sizes, gap, justify)\` returning each item's start position on one flex line with a \`gap\` between adjacent items. The gap is always applied; \`justify-content\` then distributes whatever free space remains (container − sizes − gaps). Support \`flex-start\`, \`flex-end\`, \`center\`, \`space-between\`, \`space-around\`, and \`space-evenly\`. Assume free space ≥ 0.`,
    fn: 'justifyWithGap',
    cases: [
      { args: [300, [50, 50, 50], 10, 'flex-start'], expect: [0, 60, 120] },
      { args: [300, [50, 50, 50], 10, 'flex-end'], expect: [130, 190, 250] },
      { args: [300, [50, 50, 50], 10, 'center'], expect: [65, 125, 185] },
      { args: [300, [50, 50, 50], 10, 'space-between'], expect: [0, 125, 250] },
      { args: [200, [40, 40], 20, 'space-around'], expect: [25, 135] },
      { args: [190, [40, 40], 20, 'space-evenly'], expect: [30, 120] },
    ],
    starter: 'export function justifyWithGap(containerSize, sizes, gap, justify) {\n  // your code here\n}\n',
    solution: R`
      export function justifyWithGap(containerSize, sizes, gap, justify) {
        const n = sizes.length;
        const free = containerSize - sizes.reduce((a, b) => a + b, 0) - gap * (n - 1);
        let start = 0;
        let extra = 0;
        if (justify === 'flex-end') start = free;
        else if (justify === 'center') start = free / 2;
        else if (justify === 'space-between') extra = n > 1 ? free / (n - 1) : 0;
        else if (justify === 'space-around') { extra = free / n; start = extra / 2; }
        else if (justify === 'space-evenly') { extra = free / (n + 1); start = extra; }
        const out = [];
        let x = start;
        for (const size of sizes) {
          out.push(x);
          x += size + gap + extra;
        }
        return out;
      }`,
    hints: ['Subtract the gaps from the free space before distributing it.', 'Each step advances by size + gap + the distributed extra.'],
    explanation: '`gap` is a minimum spacing that is reserved first; `justify-content` only sees the space that is left. That is why `space-between` with a gap gives the same positions as without one when the free space is large: the gap is folded into the distribution.',
    skills: ['css-layout'],
  }),
]);

// ---------- Lesson 2: grow, shrink, basis ----------

const flexSizing = lesson('flex-sizing', 'Grow, Shrink & Basis', `
## How flex items get their size

Each flex item has three sizing properties, usually set with the \`flex\` shorthand:

- \`flex-basis\`: the starting size along the main axis (\`auto\` means "use width/height, or the content size").
- \`flex-grow\`: how much of the **positive** free space the item takes, as a ratio.
- \`flex-shrink\`: how much the item gives up when there is **negative** free space (overflow).

The algorithm, simplified:

1. Start every item at its basis. Free space = container − sum of bases − gaps.
2. If free space is positive, hand it out in proportion to \`flex-grow\`. An item with \`flex-grow: 2\` gets twice the share of one with \`1\`.
3. If it is negative, take it back in proportion to **\`flex-shrink × basis\`**. Big items shrink more in absolute terms, so a 400px item and a 200px item with the same \`flex-shrink\` lose space 2:1.
4. Clamp to \`min-width\`/\`max-width\`. Items that hit a limit are frozen, and the leftover space is redistributed among the rest.

### The shorthand

| shorthand | grow shrink basis |
|---|---|
| \`flex: initial\` (the default) | 0 1 auto |
| \`flex: auto\` | 1 1 auto |
| \`flex: none\` | 0 0 auto |
| \`flex: 1\` | 1 1 0% |
| \`flex: 200px\` | 1 1 200px |

### Worked example

Container 600px. Items: A \`flex: 1 1 100px\`, B \`flex: 2 1 100px\`, C \`flex: 0 1 100px\`.

Free space = 600 − 300 = 300. Total grow = 1 + 2 + 0 = 3. A gets 100, B gets 200, C gets 0. Final sizes: **200, 300, 100**.

Shrinking: container 500px, items with bases 400 and 200, both \`flex-shrink: 1\`. Overflow = 100. Scaled factors 400 and 200 (sum 600). They lose 66.67 and 33.33, ending at **333.33 and 166.67**.

The exercises implement this algorithm on plain numbers. Real browsers also account for content-based minimum sizes (\`min-width: auto\`), which this course leaves out.

### Common mistakes

- Expecting \`flex: 1\` and \`flex: auto\` to behave the same. \`flex: 1\` has a basis of 0, so items end up equal; \`flex: auto\` starts from content size, so bigger content stays bigger.
- Assuming shrink is split evenly. It is weighted by basis.
- Fighting overflow with \`flex-shrink\` when the real cause is \`min-width: auto\`. Long words and wide children stop items from shrinking; \`min-width: 0\` lets them.
`, [
  quiz({
    slug: 'quiz-flex-one',
    prompt: 'Three items in a row all have `flex: 1`. Their text content is 40px, 100px, and 220px wide, and the container has plenty of room. How do their final widths compare?',
    options: ['All three are equal', 'They keep the 40 : 100 : 220 ratio', 'Each gets its content width plus an equal share of the leftover space', 'Only the widest item grows'],
    answer: 0,
    hints: ['What is the basis in `flex: 1`?'],
    explanation: '`flex: 1` means `1 1 0%`: every item starts from a basis of 0 and receives an equal share of all the space, so they end up equal. With `flex: auto` (basis auto) they would start from their content widths and keep those differences.',
    skills: ['css-layout'],
  }),
  flashcard({
    slug: 'card-shrink-weighted',
    front: 'When flex items overflow, how is the overflow split between them?',
    back: 'In proportion to **`flex-shrink × flex-basis`**. With equal `flex-shrink`, a 400px item gives up twice as much as a 200px item.',
    explanation: 'Weighting by basis keeps small items from collapsing to nothing while large items barely change.',
    skills: ['css-layout'],
  }),
  stepsEx({
    slug: 'worked-shrink',
    title: 'Shrinking two items',
    prompt: 'Goal: a 300px row holds A (`flex: 0 2 200px`) and B (`flex: 0 1 200px`). Find their final widths.',
    steps: [
      { text: 'Bases add up to 400px, but the container is 300px. Free space is −100px, so the items **shrink**; `flex-grow` does not matter.',
        question: 'What are the scaled shrink factors (shrink × basis) for A and B?', options: ['400 and 200', '2 and 1', '200 and 200'], answer: 0 },
      { text: 'A: 2 × 200 = 400. B: 1 × 200 = 200. Total 600. Each item loses overflow × (its factor / total).',
        question: 'How much does A lose?', options: ['66.67px', '50px', '33.33px'], answer: 0 },
      { text: 'A loses 100 × 400/600 = 66.67px. B loses 100 × 200/600 = 33.33px. Final widths: **A = 133.33px, B = 166.67px**. Together they fill exactly 300px.\n\nIf A had `min-width: 150px`, A would freeze at 150 and B would absorb the rest of the overflow, ending at 150.' },
    ],
    hints: ['Shrinking uses flex-shrink times basis, not flex-shrink alone.'],
    explanation: 'Identify the mode (grow or shrink) from the sign of the free space, compute scaled factors, then split proportionally. The last step previews the freezing step you implement in the challenge.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'parse-flex',
    title: 'Expand the flex shorthand',
    prompt: `Export \`parseFlex(value)\` returning \`{ grow, shrink, basis }\` (numbers, numbers, and a basis string). Rules:

- \`'initial'\` → 0 1 auto, \`'auto'\` → 1 1 auto, \`'none'\` → 0 0 auto.
- One unitless number \`n\` → n 1 0%. One length such as \`'200px'\` → 1 1 that length.
- Two values: two numbers → grow shrink 0%; a number and a length → grow 1 length.
- Three values → grow shrink basis.`,
    fn: 'parseFlex',
    cases: [
      { args: ['none'], expect: { grow: 0, shrink: 0, basis: 'auto' } },
      { args: ['auto'], expect: { grow: 1, shrink: 1, basis: 'auto' } },
      { args: ['initial'], expect: { grow: 0, shrink: 1, basis: 'auto' } },
      { args: ['1'], expect: { grow: 1, shrink: 1, basis: '0%' } },
      { args: ['2'], expect: { grow: 2, shrink: 1, basis: '0%' } },
      { args: ['200px'], expect: { grow: 1, shrink: 1, basis: '200px' } },
      { args: ['1 2'], expect: { grow: 1, shrink: 2, basis: '0%' } },
      { args: ['2 100px'], expect: { grow: 2, shrink: 1, basis: '100px' } },
      { args: ['1 0 300px'], expect: { grow: 1, shrink: 0, basis: '300px' } },
      { args: ['0 0 auto'], expect: { grow: 0, shrink: 0, basis: 'auto' } },
    ],
    starter: 'export function parseFlex(value) {\n  // your code here\n}\n',
    solution: R`
      export function parseFlex(value) {
        const v = value.trim();
        if (v === 'initial') return { grow: 0, shrink: 1, basis: 'auto' };
        if (v === 'auto') return { grow: 1, shrink: 1, basis: 'auto' };
        if (v === 'none') return { grow: 0, shrink: 0, basis: 'auto' };
        const parts = v.split(/\s+/);
        const isNum = (p) => /^\d*\.?\d+$/.test(p);
        if (parts.length === 1) {
          return isNum(parts[0]) ? { grow: Number(parts[0]), shrink: 1, basis: '0%' } : { grow: 1, shrink: 1, basis: parts[0] };
        }
        if (parts.length === 2) {
          return isNum(parts[1])
            ? { grow: Number(parts[0]), shrink: Number(parts[1]), basis: '0%' }
            : { grow: Number(parts[0]), shrink: 1, basis: parts[1] };
        }
        return { grow: Number(parts[0]), shrink: Number(parts[1]), basis: parts[2] };
      }`,
    hints: ['Handle the three keywords first.', 'Then branch on the number of space-separated parts, and on whether a part is a unitless number.'],
    explanation: 'The shorthand is ambiguous until you check whether each part is a bare number. The key surprise is that `flex: 1` sets the basis to `0%`, not `auto`; that one detail explains why `flex: 1` items come out equal.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'free-space',
    title: 'Free space on a line',
    difficulty: 1,
    prompt: `Export \`freeSpace(container, bases, gap)\` returning the container size minus the sum of the bases minus one \`gap\` between each pair of adjacent items. It can be negative (overflow).`,
    fn: 'freeSpace',
    cases: [
      { args: [600, [100, 200], 0], expect: 300 },
      { args: [600, [100, 200, 100], 20], expect: 160 },
      { args: [300, [200, 200], 10], expect: -110 },
      { args: [500, [], 10], expect: 500 },
      { args: [100, [100], 50], expect: 0 },
    ],
    starter: 'export function freeSpace(container, bases, gap) {\n  // your code here\n}\n',
    solution: R`
      export function freeSpace(container, bases, gap) {
        const gaps = bases.length > 1 ? gap * (bases.length - 1) : 0;
        return container - bases.reduce((a, b) => a + b, 0) - gaps;
      }`,
    hints: ['n items have n − 1 gaps, and zero items have none.'],
    explanation: 'The sign of the free space decides the whole algorithm: positive means grow, negative means shrink. Gaps are reserved before any flexing happens, and there are only n − 1 of them, which is why a single item ignores the gap entirely.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'grow-items',
    title: 'Distribute positive free space',
    prompt: `Export \`growItems(container, items)\`. Each item is \`{ basis, grow }\`. If there is positive free space and the total grow is above 0, add free × grow / totalGrow to each basis. Otherwise return the bases unchanged. Round each result to 2 decimals.`,
    fn: 'growItems',
    cases: [
      { args: [600, [{ basis: 100, grow: 1 }, { basis: 100, grow: 2 }, { basis: 100, grow: 0 }]], expect: [200, 300, 100] },
      { args: [500, [{ basis: 0, grow: 1 }, { basis: 0, grow: 1 }, { basis: 0, grow: 3 }]], expect: [100, 100, 300] },
      { args: [300, [{ basis: 200, grow: 1 }, { basis: 200, grow: 1 }]], expect: [200, 200] },
      { args: [400, [{ basis: 100, grow: 0 }, { basis: 100, grow: 0 }]], expect: [100, 100] },
      { args: [100, [{ basis: 0, grow: 1 }, { basis: 0, grow: 1 }, { basis: 0, grow: 1 }]], expect: [33.33, 33.33, 33.33] },
    ],
    starter: 'export function growItems(container, items) {\n  // your code here\n}\n',
    solution: R`
      ${ROUND}
      export function growItems(container, items) {
        const free = container - items.reduce((s, it) => s + it.basis, 0);
        const totalGrow = items.reduce((s, it) => s + it.grow, 0);
        if (free <= 0 || totalGrow === 0) return items.map((it) => it.basis);
        return items.map((it) => round2(it.basis + (free * it.grow) / totalGrow));
      }`,
    hints: ['Compute the free space and the total grow factor first.', 'Guard against dividing by a total grow of 0.'],
    explanation: 'Growth is a proportional split of the free space by grow factor, added on top of each basis. Items with `flex-grow: 0` keep their basis. When nothing can grow, the leftover space simply stays empty, and `justify-content` decides where it goes.',
    skills: ['css-layout'],
  }),
  parsonsEx({
    slug: 'parsons-grow',
    title: 'Grow step',
    prompt: 'Arrange the lines into `growItems(container, items)`. Return early as soon as you know there is no positive free space, before doing any more work.',
    lines: ['function growItems(container, items) {', '  const used = items.reduce((sum, it) => sum + it.basis, 0);', '  const free = container - used;', '  if (free <= 0) return items.map((it) => it.basis);', '  const perGrow = free / items.reduce((sum, it) => sum + it.grow, 0);', '  return items.map((it) => it.basis + it.grow * perGrow);', '}'],
    distractors: ['  const perGrow = free / items.length;'],
    hints: ['Free space depends on the used space, and the early return depends on free space.'],
    explanation: 'Each line depends on the one before it: used space, then free space, then the early return, then the share per unit of grow. The distractor splits the space evenly per item, ignoring the grow factors.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'shrink-items',
    title: 'Take back negative free space',
    prompt: `Export \`shrinkItems(container, items)\`. Each item is \`{ basis, shrink }\`. If the bases overflow the container, each item loses overflow × (shrink × basis) / (sum of shrink × basis). If nothing overflows, or no item can shrink, return the bases. Round each result to 2 decimals.`,
    fn: 'shrinkItems',
    cases: [
      { args: [500, [{ basis: 400, shrink: 1 }, { basis: 200, shrink: 1 }]], expect: [333.33, 166.67] },
      { args: [500, [{ basis: 300, shrink: 1 }, { basis: 300, shrink: 0 }]], expect: [200, 300] },
      { args: [600, [{ basis: 200, shrink: 1 }, { basis: 200, shrink: 1 }]], expect: [200, 200] },
      { args: [300, [{ basis: 200, shrink: 2 }, { basis: 200, shrink: 1 }]], expect: [133.33, 166.67] },
      { args: [100, [{ basis: 100, shrink: 0 }, { basis: 100, shrink: 0 }]], expect: [100, 100] },
    ],
    starter: 'export function shrinkItems(container, items) {\n  // your code here\n}\n',
    solution: R`
      ${ROUND}
      export function shrinkItems(container, items) {
        const overflow = items.reduce((s, it) => s + it.basis, 0) - container;
        const totalScaled = items.reduce((s, it) => s + it.shrink * it.basis, 0);
        if (overflow <= 0 || totalScaled === 0) return items.map((it) => it.basis);
        return items.map((it) => round2(it.basis - (overflow * it.shrink * it.basis) / totalScaled));
      }`,
    hints: ['First compute the overflow: the sum of the bases minus the container. If it is not positive, or every shrink factor is 0, return the bases unchanged.', 'The weight for each item is `shrink * basis`, not `shrink` alone.'],
    explanation: 'Weighting by basis means large items absorb most of the overflow. In the first case both items have `flex-shrink: 1`, yet the 400px item loses twice as much as the 200px one. When every shrink factor is 0, the items overflow the container instead.',
    skills: ['css-layout'],
  }),
  spotEx({
    slug: 'spot-shrink-unweighted',
    title: 'Even shrinking',
    prompt: '`shrinkItems(500, [{ basis: 400, shrink: 1 }, { basis: 200, shrink: 1 }])` returns `[350, 150]`, but a browser gives `[333.33, 166.67]`. Click every buggy line.',
    code: R`
      function shrinkItems(container, items) {
        const overflow = items.reduce((s, it) => s + it.basis, 0) - container;
        if (overflow <= 0) return items.map((it) => it.basis);
        const total = items.reduce((s, it) => s + it.shrink, 0);
        return items.map((it) => it.basis - (overflow * it.shrink) / total);
      }`,
    bugLines: [4, 5],
    hints: ['Shrinking is weighted by something besides flex-shrink.', 'Both the total and each item\'s share must use the same weight.'],
    explanation: 'Flex shrinking weights each item by `shrink × basis`. Line 4 totals only the shrink factors and line 5 uses only `it.shrink`, so the overflow is split evenly. Both must change to use `it.shrink * it.basis`; fixing just one would make the shares stop adding up to the overflow.',
    skills: ['css-layout', 'debugging'],
  }),
  matchEx({
    slug: 'match-flex-shorthand',
    title: 'flex shorthand values',
    prompt: 'Match each `flex` shorthand with its grow, shrink, and basis.',
    pairs: [
      ['`flex: 1`', '1 1 0%'],
      ['`flex: auto`', '1 1 auto'],
      ['`flex: none`', '0 0 auto'],
      ['`flex: initial`', '0 1 auto'],
      ['`flex: 200px`', '1 1 200px'],
    ],
    hints: ['A single unitless number sets the grow factor and a basis of 0%.'],
    explanation: '`flex: 1` and `flex: auto` differ only in basis, which is why one gives equal columns and the other content-sized ones. `none` is fully rigid, and `initial` (the default) can shrink but not grow.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'sizes-from-shorthand',
    title: 'From shorthand to sizes',
    prompt: `Export \`sizesFromShorthand(container, specs)\`. Each spec is \`{ flex, content }\`: a \`flex\` shorthand (\`'initial'\`, \`'auto'\`, \`'none'\`, \`'n'\`, \`'n m'\`, \`'n Npx'\`, or \`'n m Npx'\`) and the item's content width. Basis \`auto\` uses the content width, \`0%\` is 0, and \`Npx\` is N. Then grow (by grow factor) or shrink (by shrink × basis) to fill the container exactly, if any item can flex that way. Round results to 2 decimals.`,
    fn: 'sizesFromShorthand',
    cases: [
      { args: [600, [{ flex: '1', content: 100 }, { flex: '1', content: 300 }]], expect: [300, 300] },
      { args: [600, [{ flex: 'auto', content: 100 }, { flex: 'auto', content: 300 }]], expect: [200, 400] },
      { args: [600, [{ flex: 'none', content: 150 }, { flex: '1', content: 50 }]], expect: [150, 450] },
      { args: [600, [{ flex: '2 100px', content: 0 }, { flex: 'initial', content: 80 }]], expect: [520, 80] },
      { args: [300, [{ flex: 'auto', content: 200 }, { flex: 'none', content: 200 }]], expect: [100, 200] },
    ],
    starter: 'export function sizesFromShorthand(container, specs) {\n  // your code here\n}\n',
    solution: R`
      ${ROUND}
      function parseFlex(value) {
        if (value === 'initial') return { grow: 0, shrink: 1, basis: 'auto' };
        if (value === 'auto') return { grow: 1, shrink: 1, basis: 'auto' };
        if (value === 'none') return { grow: 0, shrink: 0, basis: 'auto' };
        const parts = value.split(/\s+/);
        const isNum = (p) => /^\d*\.?\d+$/.test(p);
        if (parts.length === 1) return isNum(parts[0]) ? { grow: +parts[0], shrink: 1, basis: '0%' } : { grow: 1, shrink: 1, basis: parts[0] };
        if (parts.length === 2) return isNum(parts[1]) ? { grow: +parts[0], shrink: +parts[1], basis: '0%' } : { grow: +parts[0], shrink: 1, basis: parts[1] };
        return { grow: +parts[0], shrink: +parts[1], basis: parts[2] };
      }
      export function sizesFromShorthand(container, specs) {
        const items = specs.map((s) => {
          const f = parseFlex(s.flex);
          const basis = f.basis === 'auto' ? s.content : f.basis === '0%' ? 0 : parseFloat(f.basis);
          return { ...f, basis };
        });
        const free = container - items.reduce((s, it) => s + it.basis, 0);
        if (free > 0) {
          const total = items.reduce((s, it) => s + it.grow, 0);
          if (total === 0) return items.map((it) => it.basis);
          return items.map((it) => round2(it.basis + (free * it.grow) / total));
        }
        const total = items.reduce((s, it) => s + it.shrink * it.basis, 0);
        if (free === 0 || total === 0) return items.map((it) => it.basis);
        return items.map((it) => round2(it.basis + (free * it.shrink * it.basis) / total));
      }`,
    hints: ['First turn each spec into `{ grow, shrink, basis }` with a numeric basis.', 'Then branch on the sign of the free space.'],
    explanation: 'This connects the shorthand to the algorithm. The first two cases show the classic difference: `flex: 1` gives equal halves because both bases are 0, while `flex: auto` keeps the 200px content difference. In the last case only the `auto` item can shrink, so it absorbs all 100px of overflow.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'flex-with-limits',
    title: 'Challenge: flexing with min and max',
    difficulty: 3,
    prompt: `Export \`flexWithLimits(container, items)\`. Each item is \`{ basis, grow, shrink, min, max }\` (\`max\` may be \`null\` for no limit). Implement this simplified version of the CSS flex algorithm:

1. Mode: **grow** if the sum of bases is less than the container, otherwise **shrink**.
2. Items whose factor for the mode is 0 are frozen at their basis clamped to [min, max].
3. Loop: free = container − frozen sizes − unfrozen bases. Each unfrozen item's target is basis + free × grow / (total unfrozen grow) when growing, or basis + free × (shrink × basis) / (total unfrozen shrink × basis) when shrinking. Clamp each target to [min, max]. Let violation = sum of (clamped − target). If violation is 0, every unfrozen item takes its clamped target and you are done. If positive, freeze only the items clamped up by their min; if negative, freeze only the items clamped down by their max. Frozen items keep their clamped size. Repeat until no unfrozen items remain or violation is 0.

Return the sizes rounded to 2 decimals.`,
    fn: 'flexWithLimits',
    cases: [
      { args: [600, [{ basis: 100, grow: 1, shrink: 1, min: 0, max: 150 }, { basis: 100, grow: 1, shrink: 1, min: 0, max: null }, { basis: 100, grow: 1, shrink: 1, min: 0, max: null }]], expect: [150, 225, 225] },
      { args: [300, [{ basis: 300, grow: 0, shrink: 1, min: 200, max: null }, { basis: 300, grow: 0, shrink: 1, min: 0, max: null }]], expect: [200, 100] },
      { args: [500, [{ basis: 0, grow: 1, shrink: 1, min: 300, max: null }, { basis: 0, grow: 1, shrink: 1, min: 0, max: null }]], expect: [300, 200] },
      { args: [400, [{ basis: 100, grow: 0, shrink: 1, min: 0, max: null }, { basis: 100, grow: 3, shrink: 1, min: 0, max: 250 }]], expect: [100, 250] },
      { args: [300, [{ basis: 200, grow: 1, shrink: 1, min: 0, max: null }, { basis: 200, grow: 0, shrink: 3, min: 0, max: null }]], expect: [175, 125] },
      { args: [100, [{ basis: 0, grow: 1, shrink: 1, min: 0, max: null }, { basis: 0, grow: 1, shrink: 1, min: 0, max: null }, { basis: 0, grow: 1, shrink: 1, min: 0, max: null }]], expect: [33.33, 33.33, 33.33] },
    ],
    starter: 'export function flexWithLimits(container, items) {\n  // your code here\n}\n',
    solution: R`
      ${ROUND}
      export function flexWithLimits(container, items) {
        const clamp = (v, it) => Math.min(it.max ?? Infinity, Math.max(it.min ?? 0, v));
        const growing = items.reduce((s, it) => s + it.basis, 0) < container;
        const factor = (it) => (growing ? it.grow : it.shrink * it.basis);
        const sizes = items.map(() => null);
        items.forEach((it, i) => {
          if ((growing ? it.grow : it.shrink) === 0) sizes[i] = clamp(it.basis, it);
        });
        while (sizes.some((s) => s === null)) {
          const open = items.map((_, i) => i).filter((i) => sizes[i] === null);
          const frozenTotal = sizes.reduce((s, v) => s + (v ?? 0), 0);
          const free = container - frozenTotal - open.reduce((s, i) => s + items[i].basis, 0);
          const totalFactor = open.reduce((s, i) => s + factor(items[i]), 0);
          const targets = {};
          const clamped = {};
          let violation = 0;
          for (const i of open) {
            targets[i] = items[i].basis + (totalFactor ? (free * factor(items[i])) / totalFactor : 0);
            clamped[i] = clamp(targets[i], items[i]);
            violation += clamped[i] - targets[i];
          }
          if (Math.abs(violation) < 1e-9) {
            for (const i of open) sizes[i] = clamped[i];
          } else {
            for (const i of open) {
              if (violation > 0 && clamped[i] > targets[i]) sizes[i] = clamped[i];
              if (violation < 0 && clamped[i] < targets[i]) sizes[i] = clamped[i];
            }
          }
        }
        return sizes.map(round2);
      }`,
    hints: ['Keep an array of sizes where `null` means "not frozen yet".', 'Each loop pass recomputes free space using frozen sizes plus the bases of the unfrozen items.', 'Freeze only one kind of violator per pass, chosen by the sign of the total violation.'],
    explanation: 'Freezing is what makes min and max work: once an item hits a limit, it stops taking part and the space it could not absorb flows to the others. In the first case the 150px max frees 50px, which the other two split, giving 225 each. Freezing only one kind of violator per pass, chosen by the sign of the total, is the rule from the CSS Flexbox spec that keeps the result stable.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'flex-sizes',
    title: 'Grow or shrink with a gap',
    reviewOf: full('flex-sizing', 'flex-with-limits'),
    prompt: `Export \`flexSizes(container, items, gap)\`. Each item is \`{ basis, grow, shrink }\`. Reserve \`gap\` between adjacent items, then grow (by grow factor) if free space is positive or shrink (by shrink × basis) if it is negative. If no item can flex in the needed direction, return the bases. Round to 2 decimals.`,
    fn: 'flexSizes',
    cases: [
      { args: [620, [{ basis: 100, grow: 1, shrink: 1 }, { basis: 200, grow: 1, shrink: 1 }], 20], expect: [250, 350] },
      { args: [300, [{ basis: 200, grow: 1, shrink: 1 }, { basis: 200, grow: 0, shrink: 3 }], 0], expect: [175, 125] },
      { args: [400, [{ basis: 100, grow: 0, shrink: 1 }, { basis: 100, grow: 0, shrink: 1 }], 0], expect: [100, 100] },
      { args: [210, [{ basis: 0, grow: 1, shrink: 1 }, { basis: 0, grow: 2, shrink: 1 }], 10], expect: [66.67, 133.33] },
      { args: [390, [{ basis: 200, grow: 1, shrink: 1 }, { basis: 200, grow: 1, shrink: 1 }], 10], expect: [190, 190] },
    ],
    starter: 'export function flexSizes(container, items, gap) {\n  // your code here\n}\n',
    solution: R`
      ${ROUND}
      export function flexSizes(container, items, gap) {
        const gaps = items.length > 1 ? gap * (items.length - 1) : 0;
        const free = container - gaps - items.reduce((s, it) => s + it.basis, 0);
        const weight = (it) => (free > 0 ? it.grow : it.shrink * it.basis);
        const total = items.reduce((s, it) => s + weight(it), 0);
        if (free === 0 || total === 0) return items.map((it) => it.basis);
        return items.map((it) => round2(it.basis + (free * weight(it)) / total));
      }`,
    hints: ['One weight function can cover both modes: grow factor when free > 0, shrink × basis otherwise.', 'Because free is negative when shrinking, the same formula subtracts.'],
    explanation: 'Grow and shrink are the same proportional split with different weights, and the sign of the free space selects which. Reserving the gaps first matters: in the last case 10px of gap pushes the line into overflow, so both items shrink to 190.',
    skills: ['css-layout'],
  }),
]);

export default module_(M, 'Flexbox', [flexAxes, flexSizing]);
