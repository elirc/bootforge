import { lesson, module_, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx } from '../_lib.mjs';
import { R, fullId } from './_css.mjs';

const M = 'box-model';
const full = fullId(M);

const SHORTHAND = R`
  function expand(value) {
    const nums = String(value).trim().split(/\s+/).map((v) => (v === 'auto' ? 0 : parseFloat(v)));
    const [t, r = t, b = t, l = r] = nums;
    return [t, r, b, l];
  }`;
const COLLAPSE = R`
  function collapseMargins(a, b) {
    if (a >= 0 && b >= 0) return Math.max(a, b);
    if (a < 0 && b < 0) return Math.min(a, b);
    return a + b;
  }`;

// ---------- Lesson 1: box sizing ----------

const boxSizing = lesson('box-sizing', 'Box Sizing Math', `
## Every element is a box

Each element generates a rectangular box made of four layers, from the inside out:

1. **content**: where text and children go
2. **padding**: space inside the border, painted with the background
3. **border**
4. **margin**: transparent space outside the border that pushes neighbors away

\`padding\`, \`border-width\`, and \`margin\` accept 1 to 4 values in **top, right, bottom, left** order (clockwise from the top). Missing values copy their opposite side: \`10px 20px\` means top and bottom 10, left and right 20. \`1px 2px 3px\` means left copies right, so it is \`1 2 3 2\`.

### What \`width\` measures

By default (\`box-sizing: content-box\`), \`width\` and \`height\` set the **content** box. Padding and border are added on top. With \`box-sizing: border-box\`, \`width\` sets the **border** box, and the content shrinks to make room for padding and border. Many projects start with \`*, *::before, *::after { box-sizing: border-box; }\` because it makes sizes predictable.

Percentages for padding and margin, **including top and bottom**, resolve against the containing block's **width**. That surprises people, but it is what made the old "padding-top: 56.25%" 16:9 trick work.

### Worked example

\`\`\`css
.card { width: 300px; padding: 24px; border: 1px solid; }
\`\`\`

With \`content-box\`: the rendered width is 300 + 24 + 24 + 1 + 1 = **350px**. Put it in a 320px column and it overflows by 30px.

Switch to \`border-box\`: the rendered width is exactly **300px**, and the content area becomes 300 − 48 − 2 = **250px**.

If a border-box element's padding and border are larger than its width, the content clamps at 0 and the box grows to fit the padding and border.

The exercises below compute these numbers with plain JavaScript box objects. A real browser does the same arithmetic during layout.

### Common mistakes

- Forgetting that \`content-box\` adds padding and border to \`width: 100%\`, causing horizontal overflow.
- Reading \`1px 2px 3px\` as top, right, bottom with a left of 0. Left copies right.
- Resolving \`padding-top: 10%\` against the parent's height. It uses the width.
`, [
  quiz({
    slug: 'quiz-border-box',
    prompt: 'A page sets `* { box-sizing: border-box; }`. An element has `width: 50%; padding: 20px; border: 2px solid;` inside a 400px-wide container. How wide is its border box?',
    options: ['200px', '244px', '156px', '240px'],
    answer: 0,
    hints: ['With border-box, `width` already includes padding and border.'],
    explanation: '50% of 400px is 200px, and with `border-box` that 200px is the border box. The content area shrinks to 200 − 40 − 4 = 156px. Under `content-box` the rendered width would be 244px.',
    skills: ['css-layout'],
  }),
  outputEx({
    slug: 'output-rendered-width',
    prompt: 'This helper models the rendered (border-box) width of an element with equal padding and border on both sides. Predict exactly what it prints.',
    code: R`
      function rendered(width, pad, border, sizing) {
        const extra = 2 * (pad + border);
        return sizing === 'border-box' ? Math.max(width, extra) : width + extra;
      }
      console.log(rendered(200, 10, 2, 'content-box'));
      console.log(rendered(200, 10, 2, 'border-box'));
      console.log(rendered(10, 10, 2, 'border-box'));`,
    hints: ['The third call has more padding and border than width.'],
    explanation: 'Content-box adds 24px of padding and border to 200, giving 224. Border-box keeps 200. In the third call the padding and border alone need 24px, so the content clamps to 0 and the box grows to 24.',
    skills: ['css-layout'],
  }),
  stepsEx({
    slug: 'worked-card-overflow',
    title: 'Why the card overflows',
    prompt: 'Goal: a card with `width: 100%; padding: 0 16px; border: 1px solid;` overflows its 360px column. Find out by how much, and fix it.',
    steps: [
      { text: 'The page uses the default `box-sizing: content-box`. So `width: 100%` makes the **content** box 360px, the full column width.',
        question: 'What is the card\'s rendered border-box width?', options: ['394px', '360px', '392px'], answer: 0 },
      { text: 'Add the horizontal padding and border: 360 + 16 + 16 + 1 + 1 = 394px. The card sticks out of the column by 394 − 360 = **34px**, which causes horizontal scrolling on a phone.',
        question: 'With `box-sizing: border-box`, what is the content width?', options: ['326px', '360px', '328px'], answer: 0 },
      { text: 'Under `border-box`, the 360px is the border box. The content becomes 360 − 32 − 2 = **326px**, and nothing overflows.\n\n```css\n.card { box-sizing: border-box; width: 100%; padding: 0 16px; border: 1px solid; }\n```\n\nFor a block element you could also drop `width: 100%` entirely: an auto-width block already fills its container, padding and border included.' },
    ],
    hints: ['List the four horizontal pieces: content, padding left and right, border left and right.'],
    explanation: '`width: 100%` plus padding is the most common source of accidental horizontal overflow. Border-box makes the declared width the final width; leaving `width` as auto is the other fix, because auto width subtracts padding and border for you.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'expand-shorthand',
    title: 'Expand a box shorthand',
    prompt: `Export \`expandShorthand(value)\` that turns a \`padding\`/\`margin\`/\`border-width\` shorthand string with 1 to 4 space-separated lengths into \`[top, right, bottom, left]\` numbers. Lengths are like \`10px\` or \`0\`. Treat \`auto\` as \`0\`.`,
    fn: 'expandShorthand',
    cases: [
      { args: ['10px'], expect: [10, 10, 10, 10] },
      { args: ['10px 20px'], expect: [10, 20, 10, 20] },
      { args: ['1px 2px 3px'], expect: [1, 2, 3, 2] },
      { args: ['1px 2px 3px 4px'], expect: [1, 2, 3, 4] },
      { args: ['0'], expect: [0, 0, 0, 0] },
      { args: ['  8px   auto '], expect: [8, 0, 8, 0] },
    ],
    starter: 'export function expandShorthand(value) {\n  // your code here\n}\n',
    solution: R`
      export function expandShorthand(value) {
        const nums = value.trim().split(/\s+/).map((v) => (v === 'auto' ? 0 : parseFloat(v)));
        const [t, r = t, b = t, l = r] = nums;
        return [t, r, b, l];
      }`,
    hints: ['Split on runs of whitespace after trimming.', 'Destructuring defaults can refer to earlier variables: `[t, r = t, b = t, l = r]`.'],
    explanation: 'The shorthand rule is "missing sides copy their opposite": right copies top, bottom copies top, left copies right. Destructuring defaults express that exactly, since each default can use variables declared to its left. `parseFloat` reads the number and ignores the `px` unit.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'outer-width',
    title: 'Total horizontal space',
    difficulty: 1,
    prompt: `Export \`outerWidth(box)\` for a \`content-box\` element. \`box\` is \`{ width, padding, border, margin }\` where the last three are \`[top, right, bottom, left]\` arrays. Return the total horizontal space the element takes, margins included.`,
    fn: 'outerWidth',
    cases: [
      { args: [{ width: 200, padding: [10, 20, 10, 20], border: [1, 1, 1, 1], margin: [0, 8, 0, 8] }], expect: 258 },
      { args: [{ width: 100, padding: [0, 0, 0, 0], border: [0, 0, 0, 0], margin: [0, 0, 0, 0] }], expect: 100 },
      { args: [{ width: 50, padding: [5, 5, 5, 5], border: [2, 3, 2, 3], margin: [0, 10, 0, 0] }], expect: 76 },
      { args: [{ width: 0, padding: [9, 4, 9, 6], border: [0, 0, 0, 0], margin: [7, 0, 7, 0] }], expect: 10 },
    ],
    starter: 'export function outerWidth(box) {\n  // your code here\n}\n',
    solution: R`
      export function outerWidth(box) {
        const h = (sides) => sides[1] + sides[3];
        return box.width + h(box.padding) + h(box.border) + h(box.margin);
      }`,
    hints: ['Only the right (index 1) and left (index 3) sides matter for width.'],
    explanation: 'Horizontal space is content width plus the left and right of each surrounding layer. Top and bottom values (indexes 0 and 2) never affect width, which is why the last case ignores the 7px vertical margins.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'rendered-size',
    title: 'Rendered size for either box-sizing',
    prompt: `Export \`renderedSize(box)\` returning the border-box \`{ width, height }\`. \`box\` is \`{ width, height, padding, border, boxSizing }\` (sides as \`[top, right, bottom, left]\`).

- \`content-box\`: add padding and border to \`width\` and \`height\`.
- \`border-box\`: \`width\` and \`height\` are the border box, except the box can never be smaller than its own padding plus border.`,
    fn: 'renderedSize',
    cases: [
      { args: [{ width: 200, height: 100, padding: [10, 10, 10, 10], border: [2, 2, 2, 2], boxSizing: 'content-box' }], expect: { width: 224, height: 124 } },
      { args: [{ width: 200, height: 100, padding: [10, 10, 10, 10], border: [2, 2, 2, 2], boxSizing: 'border-box' }], expect: { width: 200, height: 100 } },
      { args: [{ width: 20, height: 20, padding: [10, 10, 10, 10], border: [5, 5, 5, 5], boxSizing: 'border-box' }], expect: { width: 30, height: 30 } },
      { args: [{ width: 300, height: 0, padding: [4, 8, 4, 8], border: [0, 1, 0, 1], boxSizing: 'content-box' }], expect: { width: 318, height: 8 } },
      { args: [{ width: 120, height: 10, padding: [6, 0, 6, 0], border: [1, 0, 1, 0], boxSizing: 'border-box' }], expect: { width: 120, height: 14 } },
    ],
    starter: 'export function renderedSize(box) {\n  // your code here\n}\n',
    solution: R`
      export function renderedSize(box) {
        const extraW = box.padding[1] + box.padding[3] + box.border[1] + box.border[3];
        const extraH = box.padding[0] + box.padding[2] + box.border[0] + box.border[2];
        if (box.boxSizing === 'border-box') {
          return { width: Math.max(box.width, extraW), height: Math.max(box.height, extraH) };
        }
        return { width: box.width + extraW, height: box.height + extraH };
      }`,
    hints: ['Compute the horizontal and vertical padding-plus-border once.', 'For border-box, use `Math.max` so the box is never smaller than its padding and border.'],
    explanation: 'Both modes need the same "extra" sums; they differ only in whether those sums are added or already included. The `Math.max` handles the clamp: in the last case a 10px-tall border-box element with 14px of vertical padding and border renders 14px tall.',
    skills: ['css-layout'],
  }),
  parsonsEx({
    slug: 'parsons-rendered-width',
    title: 'Rendered width',
    prompt: 'Arrange the lines into `renderedWidth(box)`, which returns the border-box width for either `box-sizing`. Margins are not part of the border box.',
    lines: ['function renderedWidth(box) {', '  const extra = box.padding[1] + box.padding[3] + box.border[1] + box.border[3];', "  if (box.boxSizing === 'border-box') {", '    return Math.max(box.width, extra);', '  }', '  return box.width + extra;', '}'],
    distractors: ['  return box.width + extra + box.margin[1] + box.margin[3];'],
    hints: ['The border-box branch returns early.'],
    explanation: 'The padding-plus-border sum is computed once, then the border-box branch returns the declared width (clamped), and everything else falls through to content-box addition. Margins sit outside the border box, so the distractor computes the wrong quantity.',
    skills: ['css-layout'],
  }),
  spotEx({
    slug: 'spot-border-box-margin',
    title: 'Content too narrow',
    prompt: 'For a border-box element with `width: 200px; padding: 10px; border: 1px solid; margin: 0 20px;`, `contentWidth` returns `138` instead of `178`. Click the buggy line.',
    code: R`
      function contentWidth(box) {
        const [, pr, , pl] = box.padding;
        const [, br, , bl] = box.border;
        const [, mr, , ml] = box.margin;
        if (box.boxSizing === 'border-box') {
          return box.width - pl - pr - bl - br - ml - mr;
        }
        return box.width;
      }`,
    bugLines: [6],
    hints: ['Which layer lies outside the border box?'],
    explanation: 'Line 6 subtracts the margins, but border-box `width` covers content, padding, and border only. Margins sit outside it. The correct result is 200 − 20 − 2 = 178. Line 4 becomes unused but is not wrong.',
    skills: ['css-layout', 'debugging'],
  }),
  fnEx({
    slug: 'content-size',
    title: 'Content area size',
    prompt: `Export \`contentSize(box)\` returning the content-box \`{ width, height }\` for \`{ width, height, padding, border, boxSizing }\`. For \`border-box\`, subtract padding and border, never going below 0. For \`content-box\`, the declared size is the content size.`,
    fn: 'contentSize',
    cases: [
      { args: [{ width: 200, height: 100, padding: [10, 20, 10, 20], border: [1, 1, 1, 1], boxSizing: 'border-box' }], expect: { width: 158, height: 78 } },
      { args: [{ width: 200, height: 100, padding: [10, 20, 10, 20], border: [1, 1, 1, 1], boxSizing: 'content-box' }], expect: { width: 200, height: 100 } },
      { args: [{ width: 10, height: 10, padding: [8, 8, 8, 8], border: [0, 0, 0, 0], boxSizing: 'border-box' }], expect: { width: 0, height: 0 } },
      { args: [{ width: 48, height: 48, padding: [12, 12, 12, 12], border: [2, 2, 2, 2], boxSizing: 'border-box' }], expect: { width: 20, height: 20 } },
    ],
    starter: 'export function contentSize(box) {\n  // your code here\n}\n',
    solution: R`
      export function contentSize(box) {
        if (box.boxSizing !== 'border-box') return { width: box.width, height: box.height };
        const w = box.width - box.padding[1] - box.padding[3] - box.border[1] - box.border[3];
        const h = box.height - box.padding[0] - box.padding[2] - box.border[0] - box.border[2];
        return { width: Math.max(0, w), height: Math.max(0, h) };
      }`,
    hints: ['Content-box needs no arithmetic.', 'Clamp the border-box results with `Math.max(0, ...)`.'],
    explanation: 'This is the inverse of the rendered-size calculation. A 48px icon button with 12px padding and a 2px border leaves only 20px for the icon, which is a useful number to know when a design spec gives the outer size.',
    skills: ['css-layout'],
  }),
  fillEx({
    slug: 'fill-box-layers',
    title: 'Box layers',
    mode: 'text',
    prompt: 'Fill each blank with one word (or one hyphenated term).',
    template: 'From the inside out, a box has content, ___, ___, and ___. With box-sizing: ___, the width property sets the size of the border box. Percentage padding on any side resolves against the containing block\'s ___.',
    blanks: [['padding'], ['border'], ['margin'], ['border-box'], ['width']],
    hints: ['The background paints under the second layer but not the fourth.'],
    explanation: 'Padding sits between content and border, and margin is outside the border. `border-box` makes `width` include padding and border. All percentage padding, top and bottom included, uses the containing block\'s width.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'percent-padding',
    title: 'Percentage padding',
    prompt: `Export \`percentPadding(containerWidth, percents)\`. \`percents\` is \`[top, right, bottom, left]\` padding percentages. Return the pixel values. Remember which dimension percentages resolve against for padding.`,
    fn: 'percentPadding',
    cases: [
      { args: [400, [10, 5, 10, 5]], expect: [40, 20, 40, 20] },
      { args: [250, [0, 10, 0, 10]], expect: [0, 25, 0, 25] },
      { args: [1000, [56.25, 0, 0, 0]], expect: [562.5, 0, 0, 0] },
      { args: [320, [25, 0, 50, 0]], expect: [80, 0, 160, 0] },
    ],
    starter: 'export function percentPadding(containerWidth, percents) {\n  // your code here\n}\n',
    solution: R`
      export function percentPadding(containerWidth, percents) {
        return percents.map((p) => (containerWidth * p) / 100);
      }`,
    hints: ['Top and bottom padding percentages do not use the height.', 'All four values resolve against `containerWidth`, so one `map` over `percents` computing `containerWidth * p / 100` covers every side.'],
    explanation: 'Every padding percentage resolves against the containing block\'s width, so a single `map` handles all four sides. A 56.25% top padding on a 1000px-wide box gives 562.5px, a 16:9 ratio, which is why that trick predates the `aspect-ratio` property.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'box-report',
    title: 'Challenge: box report from CSS text',
    difficulty: 3,
    prompt: `Export \`boxReport(css)\`. \`css\` is a declaration string such as \`"width: 200px; padding: 10px 20px; box-sizing: border-box"\`. Supported properties: \`width\`, \`height\`, \`padding\`, \`border-width\`, \`margin\` (1 to 4 values; \`auto\` counts as 0), and \`box-sizing\`. Missing lengths are 0; missing \`box-sizing\` is \`content-box\`.

Return \`{ content, padding, border, margin }\`, each a \`{ width, height }\` for that layer's box (the padding box includes content plus padding, and so on). For \`border-box\`, the content clamps at 0 and the box grows to fit its padding and border.`,
    fn: 'boxReport',
    cases: [
      { args: ['width: 200px; height: 50px; padding: 10px 20px; border-width: 2px; margin: 0 auto; box-sizing: border-box'], expect: { content: { width: 156, height: 26 }, padding: { width: 196, height: 46 }, border: { width: 200, height: 50 }, margin: { width: 200, height: 50 } } },
      { args: ['width: 100px; height: 40px; padding: 5px; border-width: 1px 3px; margin: 8px 4px 0'], expect: { content: { width: 100, height: 40 }, padding: { width: 110, height: 50 }, border: { width: 116, height: 52 }, margin: { width: 124, height: 60 } } },
      { args: ['box-sizing: border-box; width: 10px; height: 10px; padding: 8px'], expect: { content: { width: 0, height: 0 }, padding: { width: 16, height: 16 }, border: { width: 16, height: 16 }, margin: { width: 16, height: 16 } } },
      { args: ['width: 50px;'], expect: { content: { width: 50, height: 0 }, padding: { width: 50, height: 0 }, border: { width: 50, height: 0 }, margin: { width: 50, height: 0 } } },
    ],
    starter: 'export function boxReport(css) {\n  // your code here\n}\n',
    solution: R`
      ${SHORTHAND}
      export function boxReport(css) {
        const decl = {};
        for (const part of css.split(';')) {
          const i = part.indexOf(':');
          if (i === -1) continue;
          decl[part.slice(0, i).trim()] = part.slice(i + 1).trim();
        }
        const pad = expand(decl.padding ?? '0');
        const bor = expand(decl['border-width'] ?? '0');
        const mar = expand(decl.margin ?? '0');
        const w = parseFloat(decl.width ?? '0');
        const h = parseFloat(decl.height ?? '0');
        const pw = pad[1] + pad[3], ph = pad[0] + pad[2];
        const bw = bor[1] + bor[3], bh = bor[0] + bor[2];
        let cw = w, ch = h;
        if (decl['box-sizing'] === 'border-box') {
          cw = Math.max(0, w - pw - bw);
          ch = Math.max(0, h - ph - bh);
        }
        const content = { width: cw, height: ch };
        const padding = { width: cw + pw, height: ch + ph };
        const border = { width: padding.width + bw, height: padding.height + bh };
        const margin = { width: border.width + mar[1] + mar[3], height: border.height + mar[0] + mar[2] };
        return { content, padding, border, margin };
      }`,
    hints: ['First parse the string into a property-to-value object, splitting on `;` then on the first `:`.', 'Expand each shorthand into four sides, defaulting to 0.', 'Find the content size first (subtracting for border-box, with a clamp), then build each outer layer by adding.'],
    explanation: 'Splitting the work into parse, expand, and compute keeps each step small. Computing the content box first and then growing outward means both box-sizing modes share the same layer arithmetic. In the third case the clamped content of 0 makes the padding box 16px even though `width` says 10px, matching how browsers treat an impossible border-box size.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'width-for-target',
    title: 'What width should you write?',
    reviewOf: full('box-sizing', 'box-report'),
    prompt: `A design spec says a button's border box must be exactly \`target\` pixels wide. Export \`widthForTarget(target, padding, borderWidth, boxSizing)\` returning the \`width\` value (a number) you should write in CSS. \`padding\` and \`borderWidth\` are shorthand strings with 1 to 4 values. For \`content-box\`, never return less than 0.`,
    fn: 'widthForTarget',
    cases: [
      { args: [120, '8px 16px', '1px', 'content-box'], expect: 86 },
      { args: [120, '8px 16px', '1px', 'border-box'], expect: 120 },
      { args: [44, '0 10px 0 6px', '2px 1px', 'content-box'], expect: 26 },
      { args: [10, '12px', '0', 'content-box'], expect: 0 },
    ],
    starter: 'export function widthForTarget(target, padding, borderWidth, boxSizing) {\n  // your code here\n}\n',
    solution: R`
      ${SHORTHAND}
      export function widthForTarget(target, padding, borderWidth, boxSizing) {
        if (boxSizing === 'border-box') return target;
        const p = expand(padding);
        const b = expand(borderWidth);
        return Math.max(0, target - p[1] - p[3] - b[1] - b[3]);
      }`,
    hints: ['Under border-box, the declared width already is the border box.', 'Under content-box, subtract the left and right padding and border from the target.'],
    explanation: 'This runs the box report backwards: start from the desired border box and peel off the layers the declared width does not include. Under border-box there is nothing to peel, which is one more reason teams prefer it.',
    skills: ['css-layout'],
  }),
]);

// ---------- Lesson 2: margins & normal flow ----------

const marginsFlow = lesson('margins-flow', 'Margins & Normal Flow', `
## How blocks stack

In **normal flow**, block boxes stack vertically, each starting on a new line, and fill the width of their container. Two width rules matter:

- A block with \`width: auto\` fills the container: its content width is the container width minus its own horizontal margins, borders, and padding.
- A block with a fixed width leaves horizontal space over. \`margin: 0 auto\` splits that space equally, which centers it. If the box is wider than its container, auto margins become 0 and the right margin goes negative (in left-to-right text), so the box overflows to the right.

### Margin collapsing

Vertical margins between blocks **collapse**: instead of adding, adjacent margins combine into one.

- Both positive: the larger wins. \`margin-bottom: 24px\` above \`margin-top: 16px\` gives a 24px gap, not 40px.
- Both negative: the most negative wins.
- Mixed: add the largest positive and the most negative.

A first child's top margin also collapses **through** its parent when the parent has no top padding or border. The margin then appears outside the parent. This is the classic "my heading's margin pushed the whole section down" bug.

Margins **do not collapse** for flex items, grid items, floats, absolutely positioned boxes, or across padding or border. Horizontal margins never collapse.

### Worked example

\`\`\`text
h2  height 30, margin-bottom 32
p   height 60, margin-top 16, margin-bottom 16
\`\`\`

In a container with 10px of padding, \`h2\` sits at 10. Its bottom edge is at 40. The gap to \`p\` is collapse(32, 16) = 32, so \`p\` starts at 72 and ends at 132. Add \`p\`'s 16px bottom margin and the 10px padding: the container is 158px tall. Change the container to \`display: flex; flex-direction: column\` and the gap becomes 48px, because flex items never collapse margins.

### Common mistakes

- Adding vertical margins between siblings. They collapse.
- Fixing an escaped child margin by adding margins to the parent. Add \`padding-top\`, use flex or grid, or use \`display: flow-root\` on the parent.
- Expecting \`margin: auto\` to center vertically in normal flow. It only does that in flex and grid.
`, [
  quiz({
    slug: 'quiz-sibling-collapse',
    prompt: 'Two stacked paragraphs in a normal block container: the first has `margin-bottom: 24px`, the second has `margin-top: 16px`. How much space is between them?',
    options: ['24px', '40px', '16px', '8px'],
    answer: 0,
    hints: ['Adjacent vertical margins between block siblings collapse.'],
    explanation: 'Both margins are positive, so they collapse to the larger one: 24px. They would add up to 40px only if collapsing were prevented, for example in a flex column.',
    skills: ['css-layout'],
  }),
  flashcard({
    slug: 'card-no-collapse',
    front: 'Name three situations where vertical margins do **not** collapse.',
    back: 'Between flex or grid items; when padding or a border separates a parent from its first or last child; and for floated or absolutely positioned boxes. (Also: horizontal margins never collapse.)',
    explanation: 'Knowing when collapse is switched off explains why the same spacing CSS looks different inside a flex container.',
    skills: ['css-layout'],
  }),
  stepsEx({
    slug: 'worked-escaping-margin',
    title: 'The margin that escaped',
    prompt: 'Goal: a `<section>` with no padding contains an `<h2 style="margin-top: 40px">`. The section\'s own background starts 40px lower than expected... or does it? Work out where the gap goes.',
    steps: [
      { text: 'The `h2` is the section\'s first child. The section has no top padding and no top border, so nothing separates the two top margins.',
        question: 'What happens to the h2\'s 40px top margin?', options: ['It collapses through the section and appears above it', 'It stays inside the section, above the h2', 'It is ignored'], answer: 0 },
      { text: 'The margin collapses through the parent. The section\'s top edge moves down 40px (the gap appears **above** the section, outside its background), and the `h2` sits flush at the top of the section.',
        question: 'Which fix keeps the 40px gap inside the section, above the heading?', options: ['Add `padding-top: 1px` (or any padding/border) to the section', 'Add `margin-top: 40px` to the section', 'Give the h2 `margin-top: 80px`'], answer: 0 },
      { text: 'Any top padding or border stops the collapse, so the 40px stays inside the section\'s background. Other fixes: `display: flow-root` on the section, or making it a flex or grid container. Adding margin to the section would just add a second gap.' },
    ],
    explanation: 'Parent-child collapse only happens when nothing separates the two margins. Padding, border, a new block formatting context (`flow-root`), or flex/grid layout all separate them.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'collapse-margins',
    title: 'Collapse two margins',
    prompt: `Export \`collapseMargins(a, b)\` returning the gap produced when vertical margin \`a\` (bottom of the upper block) meets margin \`b\` (top of the lower block). Both positive: the larger. Both negative: the more negative. Mixed: their sum.`,
    fn: 'collapseMargins',
    cases: [
      { args: [20, 30], expect: 30 },
      { args: [-10, -25], expect: -25 },
      { args: [40, -15], expect: 25 },
      { args: [0, 0], expect: 0 },
      { args: [-5, 5], expect: 0 },
      { args: [16, 16], expect: 16 },
      { args: [0, -12], expect: -12 },
    ],
    starter: 'export function collapseMargins(a, b) {\n  // your code here\n}\n',
    solution: R`
      export function collapseMargins(a, b) {
        if (a >= 0 && b >= 0) return Math.max(a, b);
        if (a < 0 && b < 0) return Math.min(a, b);
        return a + b;
      }`,
    hints: ['Handle the three sign cases separately.', 'In the mixed case, the positive and negative margins add.'],
    explanation: 'The rule is "largest positive plus most negative". With two positives there is no negative, so it is just the max; with two negatives it is the min; with one of each it is their sum. Zero behaves like a positive margin of 0, which is why `(0, -12)` gives -12.',
    skills: ['css-layout'],
  }),
  spotEx({
    slug: 'spot-collapse-sum',
    title: 'Gaps too big',
    prompt: '`collapseMargins(20, 30)` returns `50`, so stacked cards have double the spacing a browser would show. The negative cases work. Click the buggy line.',
    code: R`
      function collapseMargins(a, b) {
        if (a >= 0 && b >= 0) return a + b;
        if (a < 0 && b < 0) return Math.min(a, b);
        return a + b;
      }`,
    bugLines: [2],
    hints: ['What does a browser do with two positive margins?'],
    explanation: 'Line 2 adds two positive margins, but collapsing keeps only the larger: `Math.max(a, b)`. Adding is correct only in the mixed-sign case on line 4.',
    skills: ['css-layout', 'debugging'],
  }),
  fnEx({
    slug: 'collapse-all',
    title: 'Collapse many margins',
    prompt: `Several margins can meet at one point (for example a parent's top margin, its first child's top margin, and that child's first child's top margin). Export \`collapseAll(margins)\` returning the collapsed result: the largest positive margin (or 0) plus the most negative margin (or 0).`,
    fn: 'collapseAll',
    cases: [
      { args: [[20, 30, 10]], expect: 30 },
      { args: [[20, -5, -15]], expect: 5 },
      { args: [[-4, -8]], expect: -8 },
      { args: [[]], expect: 0 },
      { args: [[0, 12]], expect: 12 },
      { args: [[24, -30, 8]], expect: -6 },
    ],
    starter: 'export function collapseAll(margins) {\n  // your code here\n}\n',
    solution: R`
      export function collapseAll(margins) {
        let largest = 0;
        let mostNegative = 0;
        for (const m of margins) {
          if (m > largest) largest = m;
          if (m < mostNegative) mostNegative = m;
        }
        return largest + mostNegative;
      }`,
    hints: ['Track two numbers, both starting at 0.', 'The result is their sum.'],
    explanation: 'Starting both trackers at 0 handles every case at once: an all-positive list has no negative to add, an all-negative list has no positive, and an empty list gives 0. The two-margin rule from the previous exercise is the special case of this one.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'auto-block-width',
    title: 'Auto width in normal flow',
    difficulty: 1,
    prompt: `Export \`autoBlockWidth(containerWidth, box)\` returning the content width of a \`content-box\` block with \`width: auto\`. \`box\` has \`padding\`, \`border\`, and \`margin\` as \`[top, right, bottom, left]\`. The width can never be negative.`,
    fn: 'autoBlockWidth',
    cases: [
      { args: [600, { padding: [0, 16, 0, 16], border: [0, 1, 0, 1], margin: [0, 0, 0, 0] }], expect: 566 },
      { args: [800, { padding: [0, 0, 0, 0], border: [0, 0, 0, 0], margin: [0, 40, 0, 40] }], expect: 720 },
      { args: [300, { padding: [0, 200, 0, 200], border: [0, 0, 0, 0], margin: [0, 0, 0, 0] }], expect: 0 },
      { args: [500, { padding: [20, 10, 20, 10], border: [3, 3, 3, 3], margin: [10, 5, 10, 5] }], expect: 464 },
    ],
    starter: 'export function autoBlockWidth(containerWidth, box) {\n  // your code here\n}\n',
    solution: R`
      export function autoBlockWidth(containerWidth, box) {
        const h = (s) => s[1] + s[3];
        return Math.max(0, containerWidth - h(box.margin) - h(box.border) - h(box.padding));
      }`,
    hints: ['An auto-width block fills whatever its margins, borders, and padding leave over.'],
    explanation: 'Auto width is computed by subtraction: the margin box of a block exactly fills its container. That is why an auto-width block never overflows the way `width: 100%` with padding does.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'resolve-auto-margins',
    title: 'Auto margins and over-constraint',
    prompt: `Export \`resolveAutoMargins(containerWidth, width, left, right)\` returning \`[left, right]\` used margins for a block whose border box is \`width\` wide. \`left\` and \`right\` are numbers or \`'auto'\`.

- If \`width\` plus the non-auto margins is larger than the container, treat any \`'auto'\` as 0 first.
- Both auto: split the remaining space equally. One auto: it takes all the remaining space.
- No autos (over-constrained): keep \`left\` and recompute \`right\` so the total fits (left-to-right text).`,
    fn: 'resolveAutoMargins',
    cases: [
      { args: [1000, 600, 'auto', 'auto'], expect: [200, 200] },
      { args: [1000, 600, 100, 'auto'], expect: [100, 300] },
      { args: [1000, 600, 'auto', 0], expect: [400, 0] },
      { args: [1000, 600, 50, 50], expect: [50, 350] },
      { args: [500, 700, 'auto', 'auto'], expect: [0, -200] },
      { args: [500, 700, 'auto', 10], expect: [0, -200] },
    ],
    starter: 'export function resolveAutoMargins(containerWidth, width, left, right) {\n  // your code here\n}\n',
    solution: R`
      export function resolveAutoMargins(containerWidth, width, left, right) {
        const fixed = (left === 'auto' ? 0 : left) + (right === 'auto' ? 0 : right);
        const free = containerWidth - width - fixed;
        if (free < 0) {
          if (left === 'auto') left = 0;
          if (right === 'auto') right = 0;
        }
        if (left === 'auto' && right === 'auto') return [free / 2, free / 2];
        if (left === 'auto') return [free, right];
        if (right === 'auto') return [left, free];
        return [left, containerWidth - width - left];
      }`,
    hints: ['Compute the free space with autos counted as 0.', 'If it is negative, replace autos with 0 and fall through to the over-constrained case.', 'Over-constrained: right = container − width − left.'],
    explanation: 'This follows the CSS 2 block-width rules. Auto margins absorb free space, which is how `margin: 0 auto` centers. When there is no free space, autos become 0 and the right margin is recomputed, possibly negative, so an oversized box overflows to the right instead of being centered off both edges.',
    skills: ['css-layout'],
  }),
  matchEx({
    slug: 'match-collapse-cases',
    title: 'Collapse or not?',
    prompt: 'Match each situation with what happens to the vertical margins.',
    pairs: [
      ['Two stacked `<p>` siblings in a block container', 'Collapse to the larger margin'],
      ['A 30px margin meets a -10px margin', 'Combine into a 20px gap'],
      ['Two items in a flex column', 'Both margins apply in full'],
      ['First child top margin; parent has `padding-top: 1px`', 'Stay inside the parent'],
      ['First child top margin; parent has no padding or border', 'Escape above the parent'],
    ],
    hints: ['Flex items never collapse margins.'],
    explanation: 'Sibling blocks collapse to the larger margin; mixed signs combine. Flex items keep both margins. A parent with padding separates its child\'s margin from its own, while a parent with nothing in between lets the child\'s margin collapse through it.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'horizontal-overflow',
    title: 'Does width: N% overflow?',
    prompt: `Export \`horizontalOverflow(containerWidth, box)\` returning how many pixels the element's border box sticks out past the container (0 if it fits). \`box\` is \`{ widthPercent, padding, border, boxSizing }\`, where \`width\` is \`widthPercent\` of the container width. Ignore margins.`,
    fn: 'horizontalOverflow',
    cases: [
      { args: [400, { widthPercent: 100, padding: [0, 20, 0, 20], border: [0, 1, 0, 1], boxSizing: 'content-box' }], expect: 42 },
      { args: [400, { widthPercent: 100, padding: [0, 20, 0, 20], border: [0, 1, 0, 1], boxSizing: 'border-box' }], expect: 0 },
      { args: [500, { widthPercent: 50, padding: [0, 10, 0, 10], border: [0, 0, 0, 0], boxSizing: 'content-box' }], expect: 0 },
      { args: [300, { widthPercent: 90, padding: [0, 10, 0, 10], border: [0, 5, 0, 5], boxSizing: 'content-box' }], expect: 0 },
      { args: [300, { widthPercent: 95, padding: [0, 10, 0, 10], border: [0, 5, 0, 5], boxSizing: 'content-box' }], expect: 15 },
    ],
    starter: 'export function horizontalOverflow(containerWidth, box) {\n  // your code here\n}\n',
    solution: R`
      export function horizontalOverflow(containerWidth, box) {
        const width = (containerWidth * box.widthPercent) / 100;
        const extra = box.padding[1] + box.padding[3] + box.border[1] + box.border[3];
        const rendered = box.boxSizing === 'border-box' ? Math.max(width, extra) : width + extra;
        return Math.max(0, rendered - containerWidth);
      }`,
    hints: ['Resolve the percentage first, then find the rendered border-box width.', 'Only the left and right sides count: `padding[1] + padding[3] + border[1] + border[3]`. Content-box adds that to the width; border-box renders the larger of the width and that sum. Overflow is never negative.'],
    explanation: 'The percentage resolves against the container, then box-sizing decides whether padding and border are added. With content-box, `width: 100%` plus any horizontal padding always overflows, by exactly the padding plus border. The 90% case fits exactly at 300px, so it reports 0.',
    skills: ['css-layout'],
  }),
  parsonsEx({
    slug: 'parsons-stack-height',
    title: 'Height of a stack',
    prompt: 'Arrange the lines into `stackHeight(blocks)`: the distance from the first block\'s top edge to the last block\'s bottom edge, with sibling margins collapsed by `collapseMargins`.',
    lines: ['function stackHeight(blocks) {', '  if (blocks.length === 0) return 0;', '  let total = blocks[0].height;', '  for (let i = 1; i < blocks.length; i++) {', '    const gap = collapseMargins(blocks[i - 1].marginBottom, blocks[i].marginTop);', '    total += gap + blocks[i].height;', '  }', '  return total;', '}'],
    distractors: ['    const gap = blocks[i - 1].marginBottom + blocks[i].marginTop;'],
    hints: ['The loop starts at the second block, because each gap needs a block above it.'],
    explanation: 'The first block contributes only its height; every later block adds one collapsed gap plus its own height. The distractor adds the margins, which is what flex layout would do, not normal block flow.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'layout-blocks',
    title: 'Challenge: lay out a block container',
    difficulty: 3,
    prompt: `Export \`layoutBlocks(container, blocks)\`. \`container\` is \`{ display, paddingTop, paddingBottom }\` with \`display\` either \`'block'\` or \`'flex'\` (a flex column). Each block is \`{ height, marginTop, marginBottom }\`. Return \`{ tops, height }\`: the y position of each block's top border edge (0 is the container's top border edge) and the container's total height including its padding.

- **block**: adjacent sibling margins collapse (largest positive plus most negative). If \`paddingTop\` is 0, the first block's top margin escapes through the container: the block sits at y = 0 and that margin is not part of the container's height. Likewise, with \`paddingBottom\` 0 the last block's bottom margin escapes.
- **flex**: no margins collapse or escape; every margin applies in full inside the container.`,
    fn: 'layoutBlocks',
    cases: [
      { args: [{ display: 'block', paddingTop: 10, paddingBottom: 10 }, [{ height: 50, marginTop: 20, marginBottom: 30 }, { height: 40, marginTop: 10, marginBottom: 20 }]], expect: { tops: [30, 110], height: 180 } },
      { args: [{ display: 'flex', paddingTop: 10, paddingBottom: 10 }, [{ height: 50, marginTop: 20, marginBottom: 30 }, { height: 40, marginTop: 10, marginBottom: 20 }]], expect: { tops: [30, 120], height: 190 } },
      { args: [{ display: 'block', paddingTop: 0, paddingBottom: 0 }, [{ height: 50, marginTop: 20, marginBottom: 30 }, { height: 40, marginTop: 10, marginBottom: 20 }]], expect: { tops: [0, 80], height: 120 } },
      { args: [{ display: 'block', paddingTop: 5, paddingBottom: 5 }, [{ height: 10, marginTop: 0, marginBottom: 20 }, { height: 10, marginTop: -5, marginBottom: 0 }, { height: 10, marginTop: 8, marginBottom: 4 }]], expect: { tops: [5, 30, 48], height: 67 } },
      { args: [{ display: 'block', paddingTop: 10, paddingBottom: 10 }, []], expect: { tops: [], height: 20 } },
      { args: [{ display: 'flex', paddingTop: 0, paddingBottom: 0 }, [{ height: 20, marginTop: 6, marginBottom: 6 }]], expect: { tops: [6], height: 32 } },
    ],
    starter: 'export function layoutBlocks(container, blocks) {\n  // your code here\n}\n',
    solution: R`
      ${COLLAPSE}
      export function layoutBlocks(container, blocks) {
        const flex = container.display === 'flex';
        const tops = [];
        let y = container.paddingTop;
        blocks.forEach((b, i) => {
          if (i === 0) {
            if (flex || container.paddingTop > 0) y += b.marginTop;
          } else {
            const prev = blocks[i - 1];
            y += flex ? prev.marginBottom + b.marginTop : collapseMargins(prev.marginBottom, b.marginTop);
          }
          tops.push(y);
          y += b.height;
        });
        if (blocks.length) {
          const last = blocks[blocks.length - 1];
          if (flex || container.paddingBottom > 0) y += last.marginBottom;
        }
        return { tops, height: y + container.paddingBottom };
      }`,
    hints: ['Walk down the blocks with a running y position, starting at `paddingTop`.', 'Between blocks, add either the collapsed gap (block) or both margins (flex).', 'The first block\'s top margin and the last block\'s bottom margin only count when flex is used or padding separates them from the container edge.'],
    explanation: 'A running y cursor turns layout into addition: each block adds its gap and then its height. The only difference between block and flex is how gaps are computed and whether edge margins can escape. In the zero-padding block case, the 20px and 20px edge margins escape, so the container is just 50 + 30 + 40 = 120px tall.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'stack-height',
    title: 'Height of a stack of blocks',
    reviewOf: full('margins-flow', 'layout-blocks'),
    prompt: `Export \`stackHeight(blocks)\`: the distance from the first block's top border edge to the last block's bottom border edge in normal block flow. Each block is \`{ height, marginTop, marginBottom }\`; adjacent sibling margins collapse (largest positive plus most negative). Outer margins of the first and last block are not included. Return 0 for no blocks.`,
    fn: 'stackHeight',
    cases: [
      { args: [[{ height: 50, marginTop: 20, marginBottom: 30 }, { height: 40, marginTop: 10, marginBottom: 20 }]], expect: 120 },
      { args: [[{ height: 75, marginTop: 10, marginBottom: 10 }]], expect: 75 },
      { args: [[]], expect: 0 },
      { args: [[{ height: 10, marginTop: 0, marginBottom: 20 }, { height: 10, marginTop: -5, marginBottom: 0 }, { height: 10, marginTop: 8, marginBottom: 4 }]], expect: 53 },
    ],
    starter: 'export function stackHeight(blocks) {\n  // your code here\n}\n',
    solution: R`
      ${COLLAPSE}
      export function stackHeight(blocks) {
        if (blocks.length === 0) return 0;
        let total = blocks[0].height;
        for (let i = 1; i < blocks.length; i++) {
          total += collapseMargins(blocks[i - 1].marginBottom, blocks[i].marginTop) + blocks[i].height;
        }
        return total;
      }`,
    hints: ['Each gap between two neighbours is ONE collapsed margin, not the sum of two margins. Call `collapseMargins` once per neighbouring pair.', 'Start with the first block\'s height; each later block adds one collapsed gap and its height.'],
    explanation: 'This is the core of block layout without the container edge rules: heights add, and each pair of neighbors contributes one collapsed gap. In the last case the gaps are collapse(20, -5) = 15 and collapse(0, 8) = 8.',
    skills: ['css-layout'],
  }),
]);

export default module_(M, 'The Box Model', [boxSizing, marginsFlow]);
