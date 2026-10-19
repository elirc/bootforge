import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx } from '../_lib.mjs';
import { R } from './_css.mjs';

// Practice Lab: the whole CSS & Layout course, practiced through the wave 7 teaching formats.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course. **Answer it before you flip**, out loud or in your head. Pulling an answer out of memory is what makes it stick; rereading a lesson feels productive but builds a much weaker memory.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced it with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Which wins, \`#nav a\` or \`.menu .item .link a\`?*

1. Commit first. Maybe you say "the second one, it has more parts".
2. Flip: \`#nav a\` is (1, 0, 1) and the other is (0, 3, 1). Tuples compare left to right, so one ID wins before classes are even counted.
3. You were wrong, so press **Again**. Getting it wrong and then seeing why is one of the strongest ways to learn.

For layout cards, try to see the boxes as well as the rule: picture the free space, the gaps, or the stacked margins. A quick sketch on paper counts as retrieval too.

### Common mistakes

- Flipping right away. Without a committed answer there was no retrieval.
- Rating "Got it" when you only recognized the answer after flipping. Recognition is not recall.
- Memorizing numbers without the rule. Rebuild the rule ("left to right", "larger margin wins") and the numbers follow.
`, [
  flashcard({ slug: 'card-lexicographic', front: 'Why can eleven classes never beat one ID selector?', back: 'Specificity is a tuple **(ids, classes, types)** compared left to right. The first differing position decides, so (1, 0, 0) beats (0, 11, 0). It is not a base-10 number.', explanation: 'Treating specificity as one summed number is the most common mental-model bug in CSS.', skills: ['css-layout'] }),
  flashcard({ slug: 'card-where-is', front: 'How do `:is()` and `:where()` differ in specificity?', back: '`:is()` (like `:not()` and `:has()`) counts as its **most specific argument**. `:where()` always counts **zero**, so its rules are easy to override.', explanation: 'Libraries wrap defaults in `:where()` so that any user selector overrides them.', skills: ['css-layout'] }),
  flashcard({ slug: 'card-cascade-order', front: 'In what order does the cascade compare competing declarations for the same property?', back: '**Importance** (`!important`), then **inline style**, then **cascade layer**, then **specificity**, then **source order** (last wins).', explanation: 'Each criterion only matters when every earlier one ties.', skills: ['css-layout'] }),
  flashcard({ slug: 'card-inheritance', front: 'Name three properties that inherit by default and three that do not.', back: 'Inherit: `color`, `font-size`, `line-height` (also `font-family`, `text-align`, `visibility`). Do not: `margin`, `padding`, `border` (also `width`, `background`, `display`).', explanation: 'Text properties inherit; box properties do not. `inherit`, `initial`, and `unset` override the default.', skills: ['css-layout'] }),
  flashcard({ slug: 'card-border-box', front: 'What does `box-sizing: border-box` change?', back: '`width` and `height` set the **border box** (content + padding + border) instead of the content box. The content shrinks to make room, so the declared width is the rendered width.', explanation: 'It removes the "width: 100% plus padding overflows" problem.', skills: ['css-layout'] }),
  flashcard({ slug: 'card-margin-collapse', front: 'What gap do a 30px bottom margin and a -10px top margin produce between two blocks?', back: '**20px**. Adjacent vertical margins collapse to the largest positive plus the most negative. Two positives give the larger one; two negatives give the more negative.', explanation: 'Collapsing only happens in normal block flow, never between flex or grid items.', skills: ['css-layout'] }),
  flashcard({ slug: 'card-flex-axes', front: 'In a `flex-direction: column` container, which property centers items vertically?', back: '`justify-content: center`. It always works on the **main axis**, which is vertical in a column. `align-items` works on the cross axis (horizontal here).', explanation: 'The properties are defined by axis, not by screen direction.', skills: ['css-layout'] }),
  flashcard({ slug: 'card-flex-one-auto', front: 'Why do `flex: 1` items end up equal while `flex: auto` items do not?', back: '`flex: 1` is `1 1 0%`: every item starts from a basis of 0 and shares all the space equally. `flex: auto` is `1 1 auto`: items start from their content size and only share the leftover.', explanation: 'The only difference is the basis, and the basis decides what "free space" means.', skills: ['css-layout'] }),
  flashcard({ slug: 'card-fill-fit', front: 'With `repeat(auto-fill, minmax(200px, 1fr))` versus `auto-fit`, what happens when there are only two items in a wide row?', back: '`auto-fill` keeps the empty column tracks, so the two items stay narrow. `auto-fit` collapses the empty tracks, so the two items stretch across the row.', explanation: 'With enough items to fill every column, the two keywords look the same.', skills: ['css-layout'] }),
  flashcard({ slug: 'card-inclusive-breakpoints', front: 'Why write breakpoints as `max-width: 767px` and `min-width: 768px`?', back: 'Both `min-width` and `max-width` are **inclusive**. Using 768px for both would make both queries match at exactly 768px.', explanation: 'Leaving a one-pixel step between ranges guarantees exactly one range matches.', skills: ['css-layout'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a working solution, scrambled. You put them in order. It isolates **program structure**: what must be computed first, what lives inside a loop or branch, and where the result is returned. You do not have to recall syntax from memory.

Some problems include **distractors**: plausible lines that do not belong. In this course they are usually the classic layout mistakes, such as forgetting a gap or splitting space evenly instead of by weight. Leave them out.

### Worked example

Goal: \`freeSpace(container, sizes, gap)\`. Scrambled:

\`\`\`js
  return container - used - gaps;
function freeSpace(container, sizes, gap) {
  const used = sizes.reduce((a, b) => a + b, 0);
}
  const gaps = gap * (sizes.length - 1);
\`\`\`

Reasoning: the signature comes first and the closing brace last. The \`return\` needs both \`used\` and \`gaps\`, so it goes after them. Here \`used\` and \`gaps\` do not depend on each other, so a good Parsons problem would force their order some other way. In this lesson every line depends on an earlier one, or the prompt tells you the order.

### Common mistakes

- Ignoring indentation. Deeper lines live inside blocks.
- Placing a line before the values it uses exist.
- Picking the distractor because it "looks simpler". Check it against the rule from the lesson.
`, [
  parsonsEx({
    slug: 'parsons-strongest',
    title: 'Winning selector',
    prompt: 'Arrange the lines into `strongest(selectors)`, which returns the selector whose declaration applies. Higher specificity wins; on a tie the **later** selector wins.',
    lines: ['function strongest(selectors) {', '  let best = selectors[0];', '  for (const sel of selectors.slice(1)) {', '    if (compareSpecificity(specificity(sel), specificity(best)) >= 0) {', '      best = sel;', '    }', '  }', '  return best;', '}'],
    distractors: ['    if (compareSpecificity(specificity(sel), specificity(best)) > 0) {'],
    hints: ['Which comparison lets a later selector with equal specificity take over?'],
    explanation: 'Scanning in source order and replacing on `>= 0` encodes both rules: higher specificity wins, and among equals the later one wins. With `> 0` (the distractor), the earlier selector would keep winning ties, which is backwards.',
    skills: ['css-layout'],
  }),
  parsonsEx({
    slug: 'parsons-center-margins',
    title: 'Centering with auto margins',
    difficulty: 1,
    prompt: 'Arrange the lines into `centerMargins(container, width)`, returning `[left, right]` for `margin: 0 auto`. An oversized box keeps a 0 left margin and overflows to the right.',
    lines: ['function centerMargins(container, width) {', '  const free = container - width;', '  if (free <= 0) return [0, free];', '  return [free / 2, free / 2];', '}'],
    distractors: ['  if (free <= 0) return [free / 2, free / 2];'],
    hints: ['When the box is too wide, auto margins become 0 and the right margin absorbs the difference.'],
    explanation: 'Auto margins split positive free space equally. With no free space, they become 0 and the over-constrained right margin goes negative, so the box overflows to the right rather than off both edges as the distractor would do.',
    skills: ['css-layout'],
  }),
  parsonsEx({
    slug: 'parsons-shrink',
    title: 'Weighted shrinking',
    prompt: 'Arrange the lines into `shrinkItems(container, items)`. Return early as soon as you know nothing overflows.',
    lines: ['function shrinkItems(container, items) {', '  const overflow = items.reduce((s, it) => s + it.basis, 0) - container;', '  if (overflow <= 0) return items.map((it) => it.basis);', '  const scaled = items.map((it) => it.shrink * it.basis);', '  const total = scaled.reduce((a, b) => a + b, 0);', '  return items.map((it, i) => it.basis - (overflow * scaled[i]) / total);', '}'],
    distractors: ['  const scaled = items.map((it) => it.shrink);'],
    hints: ['The weight for shrinking is not the shrink factor alone.'],
    explanation: 'Overflow comes first so the function can return early. Each item is then weighted by `shrink × basis`, the weights are totaled, and each item gives up its share of the overflow. The distractor splits the overflow by shrink factor alone, which is wrong.',
    skills: ['css-layout'],
  }),
  parsonsEx({
    slug: 'parsons-auto-fill-widths',
    title: 'auto-fill column widths',
    prompt: 'Arrange the lines into `autoFillWidths(container, min, gap)`, the column widths for `repeat(auto-fill, minmax(min, 1fr))` (assume at least one column fits).',
    lines: ['function autoFillWidths(container, min, gap) {', '  const count = Math.max(1, Math.floor((container + gap) / (min + gap)));', '  const width = (container - gap * (count - 1)) / count;', '  return Array(count).fill(width);', '}'],
    distractors: ['  const width = container / count;'],
    hints: ['The columns share what is left after the gaps.'],
    explanation: 'First count how many columns fit, then share the container minus the gaps between them. The distractor ignores the gaps, so the columns plus gaps would overflow the container.',
    skills: ['css-layout'],
  }),
  parsonsEx({
    slug: 'parsons-matches-query',
    title: 'Media query list',
    prompt: 'Arrange the lines into `matchesQuery(query, env)`: a comma-separated list matches if **any** part matches, and a part matches if **every** `and` term matches.',
    lines: ['function matchesQuery(query, env) {', "  return query.split(',').some((part) =>", "    part.trim().split(' and ').every((term) =>", "      term.startsWith('(') ? matchesFeature(term, env) : term === 'all' || term === env.type", '    )', '  );', '}'],
    distractors: ["  return query.split(',').every((part) =>"],
    hints: ['A comma in a media query means OR.'],
    explanation: 'Commas join alternatives, so the outer test is `some`; `and` joins requirements, so the inner test is `every`. Using `every` for the commas (the distractor) would require a print stylesheet to also match a screen.',
    skills: ['css-layout'],
  }),
  parsonsEx({
    slug: 'parsons-resolve-alias',
    title: 'Alias chain with cycle check',
    prompt: 'Arrange the lines into `resolveToken(flat, name)`, which follows `{alias}` values until it reaches a raw value, returning `null` on a cycle or missing token.',
    lines: ['function resolveToken(flat, name) {', '  const seen = new Set();', '  while (/^\\{.+\\}$/.test(flat[name])) {', '    if (seen.has(name)) return null;', '    seen.add(name);', '    name = flat[name].slice(1, -1);', '  }', '  return flat[name] ?? null;', '}'],
    hints: ['Check for a cycle before recording the current name.', 'Move to the alias target last, after the bookkeeping.'],
    explanation: 'Each pass checks whether this name was already visited (a cycle), records it, then follows the alias by stripping the braces. When the value is no longer an alias, it is returned, or `null` if the chain ended at a missing token.',
    skills: ['css-layout'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished snippet with a few blanks. Each blank is one decision: a number you compute, a keyword you choose, or a property name you recall. This sits between reading CSS and writing it from scratch.

Type exactly what belongs in each blank. Extra spaces do not matter. In code mode case matters; in text mode it does not.

### Worked example

\`\`\`css
.layout {
  display: grid;
  grid-template-columns: 200px ___;
}
\`\`\`

The comment says "the second column takes all remaining space". A fixed length would not adapt, and \`auto\` sizes to content. The unit that shares leftover space is \`fr\`, so the blank is \`1fr\`.

For numeric blanks, do the arithmetic on paper first: list the pieces (content, padding, border, gaps), then combine them. Most wrong answers in this course come from a forgotten piece, not from bad arithmetic.

### Common mistakes

- Typing a whole declaration when the blank is a single value.
- Forgetting a gap or a second side (left **and** right) when computing a size.
- Mixing up \`em\` and \`rem\`, or \`min-width\` and \`max-width\`.
`, [
  fillEx({
    slug: 'fill-is-specificity',
    title: 'Specificity with :is()',
    prompt: 'Fill in the specificity tuple for the selector in the comment.',
    template: '// :is(#main, .card) p\nconst spec = [___, ___, ___];',
    blanks: [['1'], ['0'], ['1']],
    hints: [':is() counts as its most specific argument.'],
    explanation: '`:is(#main, .card)` takes its strongest argument, `#main` at (1, 0, 0). Adding the `p` type selector gives (1, 0, 1), even on elements that matched via `.card`.',
    skills: ['css-layout'],
  }),
  fillEx({
    slug: 'fill-cascade-words',
    title: 'Cascade order',
    mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'The cascade checks ___ first (the !important flag), then inline style, then cascade layers, then ___, and finally source ___, where the last declaration wins.',
    blanks: [['importance'], ['specificity'], ['order']],
    hints: ['The middle blank is the tuple you computed in the first module.'],
    explanation: 'Importance outranks everything, specificity only decides among declarations that tie on the earlier criteria, and source order is the final tie-breaker.',
    skills: ['css-layout'],
  }),
  fillEx({
    slug: 'fill-border-box-content',
    title: 'Content width under border-box',
    prompt: 'Fill in the subtraction: first the total horizontal padding, then the total horizontal border.',
    template: '/* box-sizing: border-box; width: 200px; padding: 0 20px; border: 2px solid; */\nconst contentWidth = 200 - ___ - ___; // 156',
    blanks: [['40'], ['4']],
    hints: ['Padding and border both apply on the left and the right.'],
    explanation: 'Under border-box, the 200px includes padding (20 + 20 = 40) and border (2 + 2 = 4), leaving 156px for content.',
    skills: ['css-layout'],
  }),
  fillEx({
    slug: 'fill-collapse-values',
    title: 'Collapsed margins',
    prompt: 'Fill in the gap each pair of adjacent vertical margins produces in normal block flow.',
    template: 'collapse(30, 50) === ___;\ncollapse(30, -10) === ___;\ncollapse(-8, -20) === ___;',
    blanks: [['50'], ['20'], ['-20']],
    hints: ['Largest positive plus most negative.'],
    explanation: 'Two positives give the larger (50). Mixed signs add (30 − 10 = 20). Two negatives give the more negative (−20).',
    skills: ['css-layout'],
  }),
  fillEx({
    slug: 'fill-rigid-sidebar',
    title: 'A rigid flex sidebar',
    prompt: 'Fill the grow and shrink factors so the sidebar stays exactly 250px wide.',
    template: '.sidebar {\n  flex: ___ ___ 250px; /* never grow, never shrink */\n}\n.content {\n  flex: 1; /* takes the rest */\n}',
    blanks: [['0'], ['0']],
    hints: ['The first two numbers in the shorthand are grow and shrink.'],
    explanation: '`flex: 0 0 250px` fixes the basis and turns off both growing and shrinking, so the sidebar keeps its width while `.content` absorbs every change in the container size.',
    skills: ['css-layout'],
  }),
  fillEx({
    slug: 'fill-grid-lines',
    title: 'Grid lines and repeat',
    prompt: 'Fill the blanks so the grid has three equal columns and the banner spans all of them.',
    template: '.page {\n  display: grid;\n  grid-template-columns: ___(3, 1fr);\n}\n.banner {\n  grid-column: 1 / ___;\n}',
    blanks: [['repeat'], ['-1', '4']],
    hints: ['Negative line numbers count from the end.'],
    explanation: '`repeat(3, 1fr)` writes `1fr 1fr 1fr`. Three tracks have lines 1 to 4, and `-1` (or `4`) is the last line, so `1 / -1` spans the full width.',
    skills: ['css-layout'],
  }),
  fillEx({
    slug: 'fill-units',
    title: 'Relative units',
    mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'rem is relative to the ___ font size, em is relative to the ___ font size, and 1vw is 1% of the viewport ___.',
    blanks: [['root'], ['parent'], ['width']],
    hints: ['The "r" in rem stands for the document\'s top element.'],
    explanation: '`rem` uses the root (`html`) font size, so it never compounds. `em` uses the parent\'s font size for `font-size`, so nested `em` values multiply. `vw` is a percentage of the viewport width.',
    skills: ['css-layout'],
  }),
  fillEx({
    slug: 'fill-var-fallback',
    title: 'Custom property with a fallback',
    prompt: 'Fill the blanks so the button uses the `--brand` color if it is defined (black otherwise) and the `--surface` background.',
    template: ':root { --brand: #0af; --surface: #fff; }\n.button {\n  color: var(___, black);\n  background: ___(--surface);\n}',
    blanks: [['--brand'], ['var']],
    hints: ['Custom property names keep their two leading dashes inside var().'],
    explanation: '`var(--brand, black)` reads the custom property and falls back to black when it is not defined. Every custom property reference uses the `var()` function with the full `--name`.',
    skills: ['css-layout'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: an input and the wrong result it produces. Trace the code with that input and click the line (or lines) that cause it.

Layout bugs usually come from a rule applied slightly wrong: a gap left out, a side forgotten, a comparison that is inclusive when it should not be, or a string check that matches more than intended. The simulations in this lab are small, so you can trace them completely.

### Worked example

\`\`\`js
function outerWidth(box) {
  const [, pr, , pl] = box.padding;
  return box.width + pl + pr + box.margin[1];
}
\`\`\`

Symptom: a 100px box with 10px padding and \`margin: 0 8px\` reports 128 instead of 136. Trace it: 100 + 10 + 10 = 120, plus \`margin[1]\` (right, 8) = 128. The left margin, \`margin[3]\`, is missing. The bug is line 3.

Sometimes a fix needs two lines changed, for example a numerator and a denominator that both forgot the same term. Those prompts say "click every buggy line".

### Common mistakes

- Clicking where the wrong value is **returned** instead of where it is **created**.
- Clicking a line that is suspicious but correct. Check each candidate against the symptom's numbers.
`, [
  spotEx({
    slug: 'spot-pseudo-element-bucket',
    title: 'Pseudo-element counted as a class',
    prompt: '`specificity(["p", "::before"])` returns `[0, 1, 1]`, but a pseudo-element should count with types, giving `[0, 0, 2]`. Click the buggy line.',
    code: R`
      function specificity(tokens) {
        const s = [0, 0, 0];
        for (const t of tokens) {
          if (t.startsWith('#')) s[0]++;
          else if (t.startsWith('.') || t.startsWith(':')) s[1]++;
          else if (t !== '*') s[2]++;
        }
        return s;
      }`,
    bugLines: [5],
    hints: ['What does `"::before".startsWith(":")` return?'],
    explanation: 'Line 5 sends every token starting with `:` to the class bucket, and `::before` starts with `:` too. It should exclude double-colon tokens, for example `(t.startsWith(":") && !t.startsWith("::"))`, so pseudo-elements fall through to the type bucket.',
    skills: ['css-layout', 'debugging'],
  }),
  spotEx({
    slug: 'spot-important-loses',
    title: '!important always loses',
    prompt: 'With this comparison, `p { color: blue !important }` loses to `#intro { color: red }` and even to `p { color: green }`. Important declarations never win. Click the buggy line.',
    code: R`
      function beats(x, y) {
        if (x.important !== y.important) return y.important;
        if (x.inline !== y.inline) return x.inline;
        const c = compareSpecificity(x.specificity, y.specificity);
        if (c !== 0) return c > 0;
        return x.order > y.order;
      }`,
    bugLines: [2],
    hints: ['When exactly one of the two is important, which one should win?'],
    explanation: 'When the importance flags differ, `x` should win exactly when `x` is the important one. Line 2 returns `y.important`, which inverts the rule. It should be `return x.important;`.',
    skills: ['css-layout', 'debugging'],
  }),
  spotEx({
    slug: 'spot-unset-color',
    title: 'unset resets inherited colors',
    prompt: 'A child with `color: unset` inside a navy parent comes out black (the initial value) instead of navy. Click the buggy line.',
    code: R`
      const INHERITED = new Set(['color', 'font-size', 'line-height']);
      function computed(prop, declared, parentValue, initialValue) {
        if (declared === 'inherit') return parentValue;
        if (declared === 'initial' || declared === 'unset') return initialValue;
        if (declared === undefined) return INHERITED.has(prop) ? parentValue : initialValue;
        return declared;
      }`,
    bugLines: [4],
    hints: ['`unset` behaves differently for inherited and non-inherited properties.'],
    explanation: 'Line 4 treats `unset` like `initial` for every property. For inherited properties such as `color`, `unset` means inherit. Handling `unset` the same way as a missing declaration (line 5) fixes it.',
    skills: ['css-layout', 'debugging'],
  }),
  spotEx({
    slug: 'spot-missing-border-side',
    title: 'Rendered width too small',
    prompt: 'For a content-box element with `width: 100px; padding: 10px; border: 3px solid;`, `renderedWidth` returns `123` instead of `126`. Click the buggy line.',
    code: R`
      function renderedWidth(box) {
        const [, pr, , pl] = box.padding;
        const [, br, , bl] = box.border;
        if (box.boxSizing === 'border-box') return box.width;
        return box.width + pl + pr + br;
      }`,
    bugLines: [5],
    hints: ['Count the pieces: content, two paddings, two borders.'],
    explanation: 'Line 5 adds only the right border. The left border `bl` is destructured on line 3 but never used, so the result is 3px short. The correct sum is 100 + 10 + 10 + 3 + 3 = 126.',
    skills: ['css-layout', 'debugging'],
  }),
  spotEx({
    slug: 'spot-grow-whole-container',
    title: 'Items grow past the container',
    prompt: '`growItems(600, [{ basis: 100, grow: 1 }, { basis: 100, grow: 1 }])` returns `[400, 400]`, overflowing the 600px container. Expected `[300, 300]`. Click the buggy line.',
    code: R`
      function growItems(container, items) {
        const used = items.reduce((s, it) => s + it.basis, 0);
        const totalGrow = items.reduce((s, it) => s + it.grow, 0);
        if (container <= used || totalGrow === 0) return items.map((it) => it.basis);
        return items.map((it) => it.basis + (container * it.grow) / totalGrow);
      }`,
    bugLines: [5],
    hints: ['What should be distributed: the whole container, or only what the bases leave over?'],
    explanation: 'Line 5 distributes the whole container instead of the free space. It should use `(container - used)`, so each item gets half of the 400px left over and ends at 300px.',
    skills: ['css-layout', 'debugging'],
  }),
  spotEx({
    slug: 'spot-auto-fill-gap',
    title: 'One column too many',
    prompt: '`autoFillCount(1000, 200, 20)` returns `5`, but five 200px columns with four 20px gaps need 1080px, so only 4 fit. Click every buggy line.',
    code: R`
      function autoFillCount(container, min, gap) {
        const perColumn = min;
        const available = container;
        return Math.max(1, Math.floor(available / perColumn));
      }`,
    bugLines: [2, 3],
    hints: ['n columns need n × min + (n − 1) × gap.', 'The trick adds one gap to each side of the division.'],
    explanation: 'Gaps are ignored entirely. Counting each column as `min + gap` (line 2) and adding one extra gap to the container (line 3) gives floor(1020 / 220) = 4. Fixing only one of the two lines gives the wrong count.',
    skills: ['css-layout', 'debugging'],
  }),
  spotEx({
    slug: 'spot-rem-as-em',
    title: 'rem treated as em',
    prompt: '`toPx("1.5rem", { rootFontSize: 16, parentFontSize: 20 })` returns `30` instead of `24`. `toPx("2em", ...)` correctly returns 40. Click the buggy line.',
    code: R`
      function toPx(value, ctx) {
        const n = parseFloat(value);
        if (value.endsWith('em')) return n * ctx.parentFontSize;
        if (value.endsWith('rem')) return n * ctx.rootFontSize;
        if (value.endsWith('px')) return n;
        return 0;
      }`,
    bugLines: [3],
    hints: ['Does `"1.5rem"` end with `"em"`?'],
    explanation: '`"1.5rem"` ends with `"em"`, so line 3 catches it before the `rem` check on line 4 ever runs. The condition on line 3 must exclude `rem` (or the `rem` check must come first); the cause is the overly broad test on line 3.',
    skills: ['css-layout', 'debugging'],
  }),
  spotEx({
    slug: 'spot-css-name-dots',
    title: 'Half-converted variable names',
    prompt: '`cssName("color.blue.500")` returns `"--color-blue.500"` instead of `"--color-blue-500"`. Click the buggy line.',
    code: R`
      function cssName(token) {
        return '--' + token.replace('.', '-');
      }`,
    bugLines: [2],
    hints: ['How many occurrences does `replace` with a string pattern change?'],
    explanation: '`String.prototype.replace` with a string pattern replaces only the first match. Line 2 should use `replaceAll(".", "-")` or `split(".").join("-")` so every dot becomes a dash.',
    skills: ['css-layout', 'debugging'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related items: a selector and its specificity, a unit and what it is relative to, a symptom and its fix. Seeing similar ideas side by side trains you to tell apart things that are easy to confuse, like \`em\` and \`rem\`, or \`space-around\` and \`space-evenly\`.

### Worked example

Match each \`justify-content\` value to where free space goes:

- \`space-between\`: only between items, so the outer items touch the edges.
- \`space-evenly\`: equal gaps everywhere, edges included.
- \`space-around\`: an equal slot around each item, so edge gaps are half the inner gaps.

Start with the pairs you are sure of. Each one you place narrows the remaining choices, and the last one or two often fall out by elimination. But check them against the rule anyway; elimination hides mistakes when an earlier pair was wrong.

### Common mistakes

- Guessing early instead of placing the certain pairs first.
- Matching on a familiar word rather than the actual meaning, for example linking "auto" to every option that mentions automatic behavior.
`, [
  matchEx({
    slug: 'match-specificity-tuples',
    title: 'Selectors and specificity',
    prompt: 'Match each selector with its specificity (ids, classes, types).',
    pairs: [
      ['`#nav a`', '(1, 0, 1)'],
      ['`.btn:hover`', '(0, 2, 0)'],
      ['`ul li::marker`', '(0, 0, 3)'],
      ['`:where(#x) p`', '(0, 0, 1)'],
      ['`a[href]`', '(0, 1, 1)'],
    ],
    hints: ['Pseudo-classes and attribute selectors count with classes; pseudo-elements count with types.'],
    explanation: '`:hover` and `[href]` are in the class bucket, `::marker` is in the type bucket, and `:where()` contributes nothing, leaving only the `p`.',
    skills: ['css-layout'],
  }),
  matchEx({
    slug: 'match-justify-values',
    title: 'Distributing free space',
    prompt: 'Match each `justify-content` value with how it places items along the main axis.',
    pairs: [
      ['`flex-start`', 'Packed at the start, all free space at the end'],
      ['`center`', 'Packed together with equal space before and after'],
      ['`space-between`', 'Outer items touch the edges, equal gaps between'],
      ['`space-around`', 'Edge gaps are half the gaps between items'],
      ['`space-evenly`', 'Every gap is equal, including the edges'],
    ],
    hints: ['Count the gaps each value creates: n − 1, n slots, or n + 1.'],
    explanation: '`space-between` uses n − 1 gaps, `space-around` gives each item a slot split on both sides, and `space-evenly` uses n + 1 equal gaps.',
    skills: ['css-layout'],
  }),
  matchEx({
    slug: 'match-reference-sizes',
    title: 'What is it relative to?',
    prompt: 'Match each unit or value with what it is measured against.',
    pairs: [
      ['`rem`', 'The root element font size'],
      ['`em` (in font-size)', "The parent element's font size"],
      ['`vw`', 'The viewport width'],
      ['`padding-top: 10%`', "The containing block's width"],
      ['`1fr`', 'Leftover space in the grid container'],
    ],
    hints: ['Percentage padding surprises people: it does not use the height.'],
    explanation: '`rem` and `em` differ in which font size they use. `vw` is a share of the viewport. All percentage padding resolves against the containing block width. `fr` shares what is left after fixed tracks and gaps.',
    skills: ['css-layout'],
  }),
  matchEx({
    slug: 'match-symptom-fix',
    title: 'Layout symptom to fix',
    difficulty: 2,
    prompt: 'Match each layout problem with the fix that addresses its cause.',
    pairs: [
      ['A card with `width: 100%` and padding overflows', 'Use box-sizing: border-box'],
      ["A heading's top margin pushes the whole section down", 'Give the parent padding-top or flow-root'],
      ['A flex item will not shrink below a long word', 'Set min-width: 0 on the item'],
      ['Mobile and tablet styles both apply at exactly 768px', 'End the smaller range at 767px'],
      ['Dark mode needs a different button color', 'Override the semantic token'],
    ],
    hints: ['Each fix targets the cause named in one module of the course.'],
    explanation: 'Border-box stops padding from adding to a 100% width. Padding or a new formatting context stops parent-child margin collapse. Flex items default to `min-width: auto`, which refuses to go below the content size. Inclusive breakpoints need a one-pixel step. Themes remap semantic tokens rather than editing components.',
    skills: ['css-layout', 'debugging'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, as long as you stay active.

At each checkpoint, **predict the next step before you reveal it**. For layout problems, that usually means doing a small calculation: free space, a share of it, a clamped size. Write the number down, then compare.

### Worked example

This lesson's exercises *are* the worked examples. For each one:

1. Read the step and the CSS it describes.
2. Answer the checkpoint. If it needs arithmetic, do it on paper.
3. Reveal the next step and check your reasoning, not only your answer.

The four examples combine ideas across the course: a specificity fight, a full page layout with grid areas and breakpoints, a flex row where a minimum width changes the result, and a token pipeline that ends in CSS custom properties.

### Common mistakes

- Clicking through without predicting. You will recognize every step and remember none of them.
- Skipping the arithmetic. Most layout surprises hide in a number you assumed instead of computed.
`, [
  stepsEx({
    slug: 'worked-specificity-fight',
    title: 'Winning a specificity fight without escalating',
    prompt: 'Goal: a `.highlight` class should turn a title red, but this rule keeps it navy.\n\n```css\n#sidebar .title { color: navy; }\n.highlight      { color: red; }\n```',
    steps: [
      { text: 'Score both selectors. `#sidebar .title` has one ID and one class.',
        question: 'What are the two specificities?', options: ['(1, 1, 0) and (0, 1, 0)', '(1, 1, 0) and (1, 0, 0)', '(0, 2, 0) and (0, 1, 0)'], answer: 0 },
      { text: '`#sidebar .title` is (1, 1, 0); `.highlight` is (0, 1, 0). The ID decides it at the first position, so navy wins no matter where `.highlight` appears in the file.',
        question: 'Which change lets `.highlight` win while keeping both selectors simple?', options: ['Rewrite the first rule as `:where(#sidebar) .title`', 'Add `!important` to `.highlight`', 'Change `.highlight` to `#sidebar #sidebar .highlight`'], answer: 0 },
      { text: 'Wrapping the ID in `:where()` drops its specificity to zero: `:where(#sidebar) .title` is (0, 1, 0). Now the two rules tie.',
        question: 'With a tie at (0, 1, 0), what decides the winner?', options: ['Source order: the later rule wins', 'The longer selector wins', 'Neither applies'], answer: 0 },
      { text: 'On a tie, the later rule wins, and `.highlight` comes second, so the title turns **red**. Lowering the specificity of the general rule avoids an arms race of `!important` and repeated IDs, which would make the next override even harder.' },
    ],
    hints: ['Fix the rule that is too strong, rather than making the new rule stronger.'],
    explanation: 'Specificity fights are best solved by lowering the stronger selector, for example with `:where()` or cascade layers. Escalating with `!important` or repeated IDs only moves the problem to the next override.',
    skills: ['css-layout'],
  }),
  stepsEx({
    slug: 'worked-page-layout',
    title: 'A page layout with grid areas and a breakpoint',
    prompt: 'Goal: build this desktop layout in a 1000px container with `column-gap: 20px`, then stack it on small screens.\n\n```css\n.page {\n  display: grid;\n  grid-template-columns: 200px 1fr 200px;\n  grid-template-areas:\n    "header header header"\n    "nav    main   aside"\n    "footer footer footer";\n}\n```',
    steps: [
      { text: 'Resolve the columns. Two gaps take 40px, and the fixed tracks take 400px.',
        question: 'How wide is the `1fr` main column?', options: ['560px', '600px', '580px'], answer: 0 },
      { text: 'Leftover = 1000 − 400 − 40 = **560px**, all of it for the single `1fr` track. Columns: 200, 560, 200.',
        question: 'What are `header`\'s column lines?', options: ['1 / 4', '1 / 3', '1 / -2'], answer: 0 },
      { text: '`header` fills all three cells of row 1, so it runs from column line 1 to line 4 (one past the last cell), the same as `1 / -1`. `main` is row 2, columns 2 / 3.',
        question: 'For phones, which query should hold the stacked layout in a mobile-first sheet?', options: ['None: stacked is the base, and the 3-column grid goes inside `@media (min-width: 768px)`', '`@media (max-width: 768px)` placed first', '`@media (orientation: portrait)`'], answer: 0 },
      { text: 'Mobile-first: the base styles use one column with areas `"header" "nav" "main" "aside" "footer"`, and the three-column template moves into `@media (min-width: 768px)`. Only the template changes; every element keeps its `grid-area` name, so no other CSS has to move.' },
    ],
    hints: ['Subtract gaps and fixed tracks before resolving fr.'],
    explanation: 'Template areas let you redefine a layout per breakpoint by changing one property, while elements keep their area names. Resolving the tracks by hand confirms the main column width before you write any content styles.',
    skills: ['css-layout'],
  }),
  stepsEx({
    slug: 'worked-flex-min-width',
    title: 'Shrinking with a minimum width',
    prompt: 'Goal: a 500px flex row holds two items, each `flex: 0 1 300px`. Item A also has `min-width: 280px`. Find both final widths.',
    steps: [
      { text: 'Bases total 600px in a 500px container: 100px of overflow, so the items shrink. Both have shrink 1 and basis 300, so their weights (shrink × basis) are equal.',
        question: 'Ignoring min-width, what would each item become?', options: ['250px', '200px', '300px'], answer: 0 },
      { text: 'Each would lose 50px and become **250px**. But A has `min-width: 280px`, so 250 is not allowed.',
        question: 'What happens to A?', options: ['It is frozen at 280px and stops taking part', 'It overflows the container', 'It shrinks to 250px anyway'], answer: 0 },
      { text: 'A is clamped up to 280 and **frozen**. The space it refused to give up must come from somewhere else, so the algorithm runs again with only B flexible.',
        question: 'What is B\'s final width?', options: ['220px', '250px', '200px'], answer: 0 },
      { text: 'Free space is now 500 − 280 (A, frozen) − 300 (B\'s basis) = −80, all taken from B: 300 − 80 = **220px**. Final widths: A = 280, B = 220, exactly filling the 500px row. This freeze-and-redistribute loop is how flexbox honors `min-width` and `max-width`.' },
    ],
    hints: ['A clamped item keeps its clamped size, and the others absorb the difference.'],
    explanation: 'Min and max constraints are applied after the proportional split. Items that violate them are frozen at the limit and the leftover space is redistributed among the rest, which is why B ends up smaller than an even split would suggest.',
    skills: ['css-layout'],
  }),
  stepsEx({
    slug: 'worked-token-pipeline',
    title: 'From token JSON to themed CSS',
    prompt: 'Goal: turn these tokens into CSS custom properties, then add a dark theme.\n\n```json\n{ "color": { "blue": { "400": "#60a5fa", "600": "#2563eb" },\n             "action": "{color.blue.600}" },\n  "button": { "bg": "{color.action}" } }\n```',
    steps: [
      { text: 'Flatten the tree to dot-separated names: `color.blue.400`, `color.blue.600`, `color.action`, `button.bg`.',
        question: 'What custom property name does `color.blue.600` become?', options: ['`--color-blue-600`', '`--color.blue.600`', '`--600`'], answer: 0 },
      { text: 'Replace every dot with a dash and add `--`: `--color-blue-600`. Aliases become `var()` references, so `color.action` becomes `--color-action: var(--color-blue-600);` and `button.bg` becomes `--button-bg: var(--color-action);`.',
        question: 'Which declaration should a dark theme add to make buttons light blue?', options: ['`--color-action: var(--color-blue-400);`', '`--button-bg: #60a5fa;`', '`--color-blue-600: #60a5fa;`'], answer: 0 },
      { text: 'Override the **semantic** token: `.dark { --color-action: var(--color-blue-400); }`. Buttons inside `.dark` resolve `--button-bg` → `--color-action` → `#60a5fa`. Overriding `--color-blue-600` would make "blue 600" lie, and overriding `--button-bg` would miss every other component using the action color.',
        question: 'Why does this work for every element inside `.dark` without more CSS?', options: ['Custom properties inherit, and var() is resolved per element', 'The browser re-reads the JSON', 'Because `.dark` has higher specificity than `:root`'], answer: 0 },
      { text: 'Custom properties inherit like `color` does, and each element resolves its `var()` references against its own inherited values. Setting `--color-action` on `.dark` therefore changes the computed button background for the whole subtree.\n\n```css\n:root {\n  --color-blue-400: #60a5fa;\n  --color-blue-600: #2563eb;\n  --color-action: var(--color-blue-600);\n  --button-bg: var(--color-action);\n}\n.dark { --color-action: var(--color-blue-400); }\n```' },
    ],
    hints: ['Keep aliases as var() references instead of resolving them at build time.'],
    explanation: 'Emitting aliases as `var()` keeps the token relationships alive in the browser, so a theme only overrides semantic tokens on a container. Inheritance of custom properties does the rest.',
    skills: ['css-layout'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
