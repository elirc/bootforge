import { lesson, module_, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx } from '../_lib.mjs';
import { R, fullId } from './_css.mjs';

const M = 'responsive-tokens';
const full = fullId(M);

const ROUND = 'const round2 = (n) => Math.round(n * 100) / 100;';
const FEATURE = R`
  function matchesFeature(feature, env) {
    const m = feature.trim().match(/^\(\s*([\w-]+)\s*:\s*([\w-]+?)(px)?\s*\)$/);
    if (!m) return false;
    const [, name, raw] = m;
    const n = Number(raw);
    const orientation = env.height >= env.width ? 'portrait' : 'landscape';
    switch (name) {
      case 'min-width': return env.width >= n;
      case 'max-width': return env.width <= n;
      case 'min-height': return env.height >= n;
      case 'max-height': return env.height <= n;
      case 'orientation': return orientation === raw;
      case 'prefers-color-scheme': return env.colorScheme === raw;
      default: return false;
    }
  }`;

const ENV = { type: 'screen', width: 800, height: 600, colorScheme: 'dark' };

// ---------- Lesson 1: media queries & fluid sizing ----------

const mediaQueries = lesson('media-queries', 'Media Queries & Fluid Sizing', `
## Adapting to the viewport

A **media query** applies a block of CSS only when the environment matches:

\`\`\`css
@media screen and (min-width: 768px) {
  .grid { grid-template-columns: 1fr 1fr; }
}
\`\`\`

A query has an optional **media type** (\`screen\`, \`print\`, \`all\`) and **features** in parentheses joined with \`and\`. A comma means OR: \`print, (max-width: 480px)\` matches either. A leading \`not\` negates the whole query it starts.

\`min-width\` and \`max-width\` are **inclusive**: \`(max-width: 768px)\` matches at exactly 768px. That is why breakpoint ranges are written as \`max-width: 767px\` and \`min-width: 768px\`, so no width matches both.

### Mobile-first

Write the base styles for small screens, then add \`min-width\` queries that layer on changes as the screen grows. Later rules override earlier ones with the same specificity, so **order the queries from small to large**. Media queries add no specificity; they only decide whether the rules inside are applied.

### Relative units and fluid sizing

- \`rem\` is relative to the **root** font size (usually 16px). \`em\` is relative to the **parent's** font size, so it compounds when nested.
- \`vw\` and \`vh\` are 1% of the viewport width and height.
- \`clamp(min, preferred, max)\` keeps a value between two limits. With a \`vw\` term in the middle, a font size can grow smoothly between two viewport widths.

### Worked example: fluid type

Goal: 16px at a 320px viewport, growing to 24px at 1280px.

1. Slope = (24 − 16) / (1280 − 320) = 8 / 960 ≈ 0.00833px per pixel of viewport, which is **0.83vw**.
2. Intercept = 16 − 0.00833 × 320 ≈ **13.33px**.
3. Result: \`font-size: clamp(16px, 13.33px + 0.83vw, 24px);\`

At an 800px viewport: 13.33 + 0.00833 × 800 ≈ 20px, halfway between, as expected.

The exercises match queries against a plain \`env\` object (\`{ type, width, height, colorScheme }\`) instead of a real browser window.

### Common mistakes

- Overlapping breakpoints (\`max-width: 768px\` and \`min-width: 768px\`) so both apply at 768px.
- Putting a narrow \`min-width\` query after a wider one in a mobile-first sheet; the narrow one wins on large screens too.
- Using \`em\` for nested font sizes and getting compounding growth (1.2em inside 1.2em is 1.44 times the root).
`, [
  quiz({
    slug: 'quiz-mobile-first',
    prompt: 'In a mobile-first stylesheet, the styles outside any media query target small screens. Which kind of query do you add for larger screens?',
    options: ['`min-width` queries, ordered from smallest to largest', '`max-width` queries, ordered from largest to smallest', '`min-width` queries in any order', '`orientation` queries'],
    answer: 0,
    hints: ['Each query should add changes as the screen gets wider.'],
    explanation: 'Mobile-first layers enhancements on top of the small-screen base with `min-width` queries. Because all of them match on a wide screen and later rules win ties, they must be ordered from small to large.',
    skills: ['css-layout'],
  }),
  outputEx({
    slug: 'output-breakpoints',
    prompt: 'This loop applies mobile-first rules in source order. Predict exactly what it prints.',
    code: R`
      const rules = [
        { min: 0, cols: 1 },
        { min: 600, cols: 2 },
        { min: 900, cols: 3 },
      ];
      for (const width of [599, 600, 1200]) {
        let cols;
        for (const r of rules) if (width >= r.min) cols = r.cols;
        console.log(width + 'px -> columns: ' + cols);
      }`,
    hints: ['`>=` is inclusive, like `min-width`.'],
    explanation: 'Every matching rule is applied in order, and the last match wins. At 599px only the base rule matches; at exactly 600px the second rule matches because `min-width` is inclusive; at 1200px all three match and the last sets 3 columns.',
    skills: ['css-layout'],
  }),
  stepsEx({
    slug: 'worked-fluid-type',
    title: 'Deriving a clamp() for fluid type',
    prompt: 'Goal: a heading should be 32px at a 600px viewport and 64px at 1400px, staying within those limits outside that range.',
    steps: [
      { text: 'Between the two viewports the size grows linearly. Compute the slope: (64 − 32) / (1400 − 600).',
        question: 'What is the slope, and how is it written in vw?', options: ['0.04, which is 4vw', '0.04, which is 0.04vw', '0.4, which is 40vw'], answer: 0 },
      { text: 'Slope = 32 / 800 = 0.04px per viewport pixel. 1vw is 1% of the viewport, so 0.04 per pixel is **4vw**.',
        question: 'What is the intercept (the px part of the preferred value)?', options: ['8px', '32px', '−24px'], answer: 0 },
      { text: 'Intercept = 32 − 0.04 × 600 = 32 − 24 = **8px**. Check at 1400: 8 + 0.04 × 1400 = 64. Correct.',
        question: 'What size does the heading have at a 1000px viewport?', options: ['48px', '40px', '56px'], answer: 0 },
      { text: 'At 1000px: 8 + 40 = **48px**, the midpoint.\n\n```css\nh1 { font-size: clamp(32px, 8px + 4vw, 64px); }\n```\n\nIn production, write the limits in `rem` so the heading still respects a user\'s browser font-size setting.' },
    ],
    explanation: 'Fluid sizing is a line through two points: slope from the size change over the viewport change, intercept from one known point. `clamp` then caps the line at both ends.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'matches-feature',
    title: 'Match one media feature',
    prompt: `Export \`matchesFeature(feature, env)\` for a single parenthesized feature such as \`'(min-width: 600px)'\`. \`env\` is \`{ type, width, height, colorScheme }\`. Support \`min-width\`, \`max-width\`, \`min-height\`, \`max-height\` (px values, inclusive), \`orientation\` (\`portrait\` when height ≥ width, otherwise \`landscape\`), and \`prefers-color-scheme\` (\`light\` or \`dark\`).`,
    fn: 'matchesFeature',
    cases: [
      { args: ['(min-width: 600px)', ENV], expect: true },
      { args: ['(max-width: 799px)', ENV], expect: false },
      { args: ['(max-width: 800px)', ENV], expect: true },
      { args: ['(orientation: landscape)', ENV], expect: true },
      { args: ['(prefers-color-scheme: light)', ENV], expect: false },
      { args: ['(min-height: 600px)', ENV], expect: true },
      { args: ['(orientation: portrait)', { type: 'screen', width: 400, height: 400, colorScheme: 'light' }], expect: true },
    ],
    starter: 'export function matchesFeature(feature, env) {\n  // your code here\n}\n',
    solution: 'export ' + FEATURE,
    hints: ['Parse the name and value with a regex; strip an optional `px`.', 'min and max are inclusive: use `>=` and `<=`.'],
    explanation: 'Each feature is a name-value test against the environment. Inclusive comparisons match the spec, which is why `(max-width: 800px)` matches an 800px viewport. A square viewport counts as portrait because the rule is height ≥ width.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'matches-query',
    title: 'Match a full media query',
    prompt: `Export \`matchesQuery(query, env)\`. A query is a comma-separated list (OR). Each part is an optional media type (\`screen\`, \`print\`, or \`all\`) and/or features in parentheses, joined with \`and\`. Features follow the previous exercise (\`min-width\`, \`max-width\`, \`min-height\`, \`max-height\`, \`orientation\`, \`prefers-color-scheme\`).`,
    fn: 'matchesQuery',
    cases: [
      { args: ['screen and (min-width: 600px)', ENV], expect: true },
      { args: ['print', ENV], expect: false },
      { args: ['(min-width: 600px) and (max-width: 799px)', ENV], expect: false },
      { args: ['print, (min-width: 768px)', ENV], expect: true },
      { args: ['all and (prefers-color-scheme: dark)', ENV], expect: true },
      { args: ['screen and (orientation: portrait)', ENV], expect: false },
    ],
    starter: 'export function matchesQuery(query, env) {\n  // your code here\n}\n',
    solution: R`
      ${FEATURE}
      export function matchesQuery(query, env) {
        return query.split(',').some((part) =>
          part.trim().split(/\s+and\s+/).every((term) => {
            const t = term.trim();
            if (t.startsWith('(')) return matchesFeature(t, env);
            return t === 'all' || t === env.type;
          }));
      }`,
    hints: ['Split on commas for OR, then on ` and ` for AND.', 'A term that does not start with `(` is a media type; `all` matches everything.'],
    explanation: 'Media query lists are an OR of ANDs, so `some` over the comma parts and `every` over the `and` terms captures the logic. A media type is just one more condition in the AND chain.',
    skills: ['css-layout'],
  }),
  fillEx({
    slug: 'fill-media-syntax',
    title: 'Media query syntax',
    prompt: 'Fill the blanks so each query does what its comment says.',
    template: '/* mobile-first: from 768px wide and up */\n@media (___: 768px) {\n  .grid { grid-template-columns: 1fr 1fr; }\n}\n/* only on screens held sideways */\n@media screen ___ (orientation: ___) {\n  .hero { height: 60vh; }\n}',
    blanks: [['min-width'], ['and'], ['landscape']],
    hints: ['Sideways means wider than tall.'],
    explanation: '`min-width` starts applying at the given width and above. Conditions are joined with `and`, and a viewport wider than it is tall has `landscape` orientation.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'active-breakpoint',
    title: 'Which breakpoint is active?',
    difficulty: 1,
    prompt: `Export \`activeBreakpoint(width, breakpoints)\`. \`breakpoints\` maps names to minimum widths, in any order (for example \`{ sm: 640, md: 768, lg: 1024 }\`). Return the name with the largest minimum that is ≤ \`width\`, or \`'base'\` if none applies.`,
    fn: 'activeBreakpoint',
    cases: [
      { args: [500, { sm: 640, md: 768, lg: 1024, xl: 1280 }], expect: 'base' },
      { args: [640, { sm: 640, md: 768, lg: 1024, xl: 1280 }], expect: 'sm' },
      { args: [900, { sm: 640, md: 768, lg: 1024, xl: 1280 }], expect: 'md' },
      { args: [1279, { sm: 640, md: 768, lg: 1024, xl: 1280 }], expect: 'lg' },
      { args: [2000, { sm: 640, md: 768, lg: 1024, xl: 1280 }], expect: 'xl' },
      { args: [800, { lg: 1024, sm: 640 }], expect: 'sm' },
    ],
    starter: 'export function activeBreakpoint(width, breakpoints) {\n  // your code here\n}\n',
    solution: R`
      export function activeBreakpoint(width, breakpoints) {
        const sorted = Object.entries(breakpoints).sort((a, b) => b[1] - a[1]);
        for (const [name, min] of sorted) {
          if (width >= min) return name;
        }
        return 'base';
      }`,
    hints: ['Sort the entries by minimum width, largest first.', 'The first one that fits is the answer.'],
    explanation: 'Sorting largest first means the first match is the widest breakpoint that applies, the same one a mobile-first stylesheet would end up using. Sorting explicitly protects against objects whose keys are not in ascending order.',
    skills: ['css-layout'],
  }),
  parsonsEx({
    slug: 'parsons-breakpoint',
    title: 'Active breakpoint',
    prompt: 'Arrange the lines into `activeBreakpoint(width, breakpoints)`, which returns the widest breakpoint whose minimum is at most `width`, or `"base"`.',
    lines: ['function activeBreakpoint(width, breakpoints) {', '  const sorted = Object.entries(breakpoints).sort((a, b) => b[1] - a[1]);', '  for (const [name, min] of sorted) {', '    if (width >= min) return name;', '  }', "  return 'base';", '}'],
    distractors: ['  const sorted = Object.entries(breakpoints).sort((a, b) => a[1] - b[1]);'],
    hints: ['The loop returns the first match, so which breakpoint must be checked first?'],
    explanation: 'Because the loop returns on the first match, the breakpoints must be sorted from widest to narrowest. The ascending sort (the distractor) would return the smallest matching breakpoint, `sm`, on every wide screen.',
    skills: ['css-layout'],
  }),
  spotEx({
    slug: 'spot-overlapping-breakpoints',
    title: 'Two layouts at once',
    prompt: 'At exactly 768px wide, both the mobile and tablet layouts apply and fight each other. At 1024px only the desktop layout applies, as intended. Click the buggy line.',
    code: R`
      const queries = {
        mobile: '(max-width: 768px)',
        tablet: '(min-width: 768px) and (max-width: 1023px)',
        desktop: '(min-width: 1024px)',
      };`,
    bugLines: [2],
    hints: ['Are `min-width` and `max-width` inclusive?', 'Compare how the tablet and desktop boundary is written.'],
    explanation: 'Both features are inclusive, so `(max-width: 768px)` and `(min-width: 768px)` both match at 768px. Line 2 should use `767px`, the same pattern the tablet/desktop boundary already follows with 1023px and 1024px.',
    skills: ['css-layout', 'debugging'],
  }),
  fnEx({
    slug: 'to-px',
    title: 'Resolve relative units',
    prompt: `Export \`toPx(value, ctx)\` converting a CSS length to pixels. \`ctx\` is \`{ rootFontSize, parentFontSize, viewportWidth, viewportHeight }\`. Support \`px\`, \`rem\` (root font size), \`em\` (parent font size), \`vw\`, \`vh\` (1% of the viewport), and a bare \`0\`. Round to 2 decimals.`,
    fn: 'toPx',
    cases: [
      { args: ['24px', { rootFontSize: 16, parentFontSize: 20, viewportWidth: 1200, viewportHeight: 800 }], expect: 24 },
      { args: ['1.5rem', { rootFontSize: 16, parentFontSize: 20, viewportWidth: 1200, viewportHeight: 800 }], expect: 24 },
      { args: ['2em', { rootFontSize: 16, parentFontSize: 20, viewportWidth: 1200, viewportHeight: 800 }], expect: 40 },
      { args: ['50vw', { rootFontSize: 16, parentFontSize: 20, viewportWidth: 1200, viewportHeight: 800 }], expect: 600 },
      { args: ['10vh', { rootFontSize: 16, parentFontSize: 20, viewportWidth: 1200, viewportHeight: 800 }], expect: 80 },
      { args: ['0', { rootFontSize: 16, parentFontSize: 20, viewportWidth: 1200, viewportHeight: 800 }], expect: 0 },
      { args: ['0.875rem', { rootFontSize: 16, parentFontSize: 20, viewportWidth: 1200, viewportHeight: 800 }], expect: 14 },
    ],
    starter: 'export function toPx(value, ctx) {\n  // your code here\n}\n',
    solution: R`
      ${ROUND}
      export function toPx(value, ctx) {
        const m = value.trim().match(/^(-?[\d.]+)(px|rem|em|vw|vh)?$/);
        const n = Number(m[1]);
        switch (m[2]) {
          case 'rem': return round2(n * ctx.rootFontSize);
          case 'em': return round2(n * ctx.parentFontSize);
          case 'vw': return round2((n * ctx.viewportWidth) / 100);
          case 'vh': return round2((n * ctx.viewportHeight) / 100);
          default: return round2(n);
        }
      }`,
    hints: ['Split the number from the unit with a regex.', 'Check `rem` before `em` (or match the whole unit), since `rem` ends in `em`.'],
    explanation: 'Each unit is a multiplier against a different reference: the root font size, the parent font size, or the viewport. Matching the full unit token avoids the classic bug of treating `rem` as `em`. For `font-size` specifically, `em` refers to the parent\'s font size, which is why nested `em` sizes compound.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'fluid-size',
    title: 'Fluid size at a viewport width',
    prompt: `Export \`fluidSize(viewport, minSize, maxSize, minViewport, maxViewport)\`. The size grows linearly from \`minSize\` at \`minViewport\` to \`maxSize\` at \`maxViewport\`, and stays clamped outside that range. Round to 2 decimals.`,
    fn: 'fluidSize',
    cases: [
      { args: [320, 16, 24, 320, 1280], expect: 16 },
      { args: [1280, 16, 24, 320, 1280], expect: 24 },
      { args: [2000, 16, 24, 320, 1280], expect: 24 },
      { args: [800, 16, 24, 320, 1280], expect: 20 },
      { args: [100, 16, 24, 320, 1280], expect: 16 },
      { args: [560, 16, 24, 320, 1280], expect: 18 },
    ],
    starter: 'export function fluidSize(viewport, minSize, maxSize, minViewport, maxViewport) {\n  // your code here\n}\n',
    solution: R`
      ${ROUND}
      export function fluidSize(viewport, minSize, maxSize, minViewport, maxViewport) {
        const slope = (maxSize - minSize) / (maxViewport - minViewport);
        const value = minSize + slope * (viewport - minViewport);
        return round2(Math.min(maxSize, Math.max(minSize, value)));
      }`,
    hints: ['Compute the slope from the two known points.', 'Clamp the result between minSize and maxSize.'],
    explanation: 'This is exactly what `clamp(min, intercept + slope·vw, max)` computes in the browser: a straight line between two points, capped at both ends. Halfway between the viewports (800px) gives the halfway size, 20px.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'clamp-expression',
    title: 'Generate the clamp() CSS',
    prompt: `Export \`clampExpression(minSize, maxSize, minViewport, maxViewport)\` returning a CSS string \`"clamp(MINpx, Bpx + Svw, MAXpx)"\` where S is the slope × 100 (vw units) and B is the intercept (minSize − slope × minViewport). Round B and S to 2 decimals and print numbers without trailing zeros (use \`String(number)\`). A negative intercept is written as \`-4px + 5vw\`.`,
    fn: 'clampExpression',
    cases: [
      { args: [16, 24, 320, 1280], expect: 'clamp(16px, 13.33px + 0.83vw, 24px)' },
      { args: [16, 32, 400, 1200], expect: 'clamp(16px, 8px + 2vw, 32px)' },
      { args: [32, 64, 600, 1400], expect: 'clamp(32px, 8px + 4vw, 64px)' },
      { args: [12, 60, 320, 1280], expect: 'clamp(12px, -4px + 5vw, 60px)' },
    ],
    starter: 'export function clampExpression(minSize, maxSize, minViewport, maxViewport) {\n  // your code here\n}\n',
    solution: R`
      ${ROUND}
      export function clampExpression(minSize, maxSize, minViewport, maxViewport) {
        const slope = (maxSize - minSize) / (maxViewport - minViewport);
        const intercept = round2(minSize - slope * minViewport);
        const vw = round2(slope * 100);
        return 'clamp(' + minSize + 'px, ' + intercept + 'px + ' + vw + 'vw, ' + maxSize + 'px)';
      }`,
    hints: ['1vw is 1% of the viewport, so a slope in px per px becomes vw by multiplying by 100.', 'The intercept is the size the line would have at a 0px viewport.'],
    explanation: 'The preferred value is the line `intercept + slope × viewport`, written in CSS units: the slope becomes vw by multiplying by 100. Generating the string from the two design points avoids hand-tuned magic numbers, which is what most fluid-type tools do.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'resolve-responsive',
    title: 'Challenge: responsive cascade',
    difficulty: 3,
    prompt: `Export \`resolveResponsive(rules, env)\`. Each rule is \`{ media, decls }\` in source order, where \`media\` is \`null\` (always applies) or a query string, and all selectors have equal specificity. Apply matching rules in order (later wins per property) and return the final declarations object.

Queries support everything from \`matchesQuery\` (comma lists, media types \`screen\`/\`print\`/\`all\`, \`and\`, the six features) plus two keywords at the start of a comma part: \`only\` (ignored) and \`not\`, which negates the **entire** part it starts (\`not screen and (max-width: 1000px)\` means "not (screen and max-width 1000)").`,
    fn: 'resolveResponsive',
    cases: [
      {
        args: [
          [
            { media: null, decls: { bg: 'white', text: 'black', cols: '1' } },
            { media: '(prefers-color-scheme: dark)', decls: { bg: '#111', text: '#eee' } },
            { media: 'screen and (min-width: 768px)', decls: { cols: '2' } },
            { media: 'print', decls: { bg: 'white', text: 'black' } },
            { media: 'not screen and (max-width: 1000px)', decls: { cols: '3' } },
          ],
          { type: 'screen', width: 900, height: 700, colorScheme: 'dark' },
        ],
        expect: { bg: '#111', text: '#eee', cols: '2' },
      },
      {
        args: [
          [
            { media: null, decls: { bg: 'white', text: 'black', cols: '1' } },
            { media: '(prefers-color-scheme: dark)', decls: { bg: '#111', text: '#eee' } },
            { media: 'screen and (min-width: 768px)', decls: { cols: '2' } },
            { media: 'print', decls: { bg: 'white', text: 'black' } },
            { media: 'not screen and (max-width: 1000px)', decls: { cols: '3' } },
          ],
          { type: 'print', width: 800, height: 1100, colorScheme: 'light' },
        ],
        expect: { bg: 'white', text: 'black', cols: '3' },
      },
      {
        args: [
          [
            { media: null, decls: { bg: 'white', text: 'black', cols: '1' } },
            { media: 'screen and (min-width: 768px)', decls: { cols: '2' } },
            { media: 'not screen and (max-width: 1000px)', decls: { cols: '3' } },
          ],
          { type: 'screen', width: 1300, height: 900, colorScheme: 'light' },
        ],
        expect: { bg: 'white', text: 'black', cols: '3' },
      },
      {
        args: [
          [
            { media: '(max-width: 480px), print', decls: { hideNav: 'yes' } },
            { media: 'only screen and (orientation: portrait)', decls: { layout: 'stack' } },
          ],
          { type: 'screen', width: 400, height: 800, colorScheme: 'light' },
        ],
        expect: { hideNav: 'yes', layout: 'stack' },
      },
      {
        args: [
          [
            { media: '(max-width: 480px), print', decls: { hideNav: 'yes' } },
            { media: 'only screen and (orientation: portrait)', decls: { layout: 'stack' } },
          ],
          { type: 'screen', width: 1000, height: 800, colorScheme: 'light' },
        ],
        expect: {},
      },
    ],
    starter: 'export function resolveResponsive(rules, env) {\n  // your code here\n}\n',
    solution: R`
      ${FEATURE}
      function matchesPart(part, env) {
        let terms = part.trim().split(/\s+and\s+/).map((t) => t.trim());
        let negate = false;
        const first = terms[0].split(/\s+/);
        if (first[0] === 'not' || first[0] === 'only') {
          negate = first[0] === 'not';
          terms[0] = first.slice(1).join(' ');
        }
        const ok = terms.every((t) => (t.startsWith('(') ? matchesFeature(t, env) : t === 'all' || t === env.type));
        return negate ? !ok : ok;
      }
      export function resolveResponsive(rules, env) {
        const out = {};
        for (const rule of rules) {
          const applies = rule.media === null || rule.media.split(',').some((part) => matchesPart(part, env));
          if (applies) Object.assign(out, rule.decls);
        }
        return out;
      }`,
    hints: ['Reuse your feature matcher, and match each comma part separately.', 'Strip a leading `not` or `only` from the first term, evaluate the rest, then negate if it was `not`.', 'Apply matching rules in order with `Object.assign` so later rules overwrite earlier ones.'],
    explanation: 'Media queries never change specificity, so the cascade among them is pure source order: apply every matching block in sequence. The `not` keyword applies to the whole query part, which produces the surprise in the second case: a print document matches `not screen and (max-width: 1000px)` and gets three columns, because "screen and at most 1000px" is false for print. In the first case the 900px screen makes that inner condition true, so the rule is skipped.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'cascade-at-width',
    title: 'Responsive rules at a width',
    reviewOf: full('media-queries', 'resolve-responsive'),
    prompt: `Export \`cascadeAtWidth(rules, width)\`. Each rule is \`{ minWidth, maxWidth, decls }\` in source order; a missing bound means no limit on that side (bounds are inclusive). All rules have equal specificity. Apply the matching rules in order, later overwriting earlier per property, and return the final declarations.`,
    fn: 'cascadeAtWidth',
    cases: [
      { args: [[{ decls: { columns: '1', gap: '8px' } }, { minWidth: 640, decls: { columns: '2' } }, { minWidth: 1024, decls: { columns: '4', gap: '16px' } }], 500], expect: { columns: '1', gap: '8px' } },
      { args: [[{ decls: { columns: '1', gap: '8px' } }, { minWidth: 640, decls: { columns: '2' } }, { minWidth: 1024, decls: { columns: '4', gap: '16px' } }], 800], expect: { columns: '2', gap: '8px' } },
      { args: [[{ decls: { columns: '1', gap: '8px' } }, { minWidth: 640, decls: { columns: '2' } }, { minWidth: 1024, decls: { columns: '4', gap: '16px' } }], 1200], expect: { columns: '4', gap: '16px' } },
      { args: [[{ decls: { nav: 'inline' } }, { maxWidth: 767, decls: { nav: 'menu' } }], 767], expect: { nav: 'menu' } },
      { args: [[{ decls: { nav: 'inline' } }, { maxWidth: 767, decls: { nav: 'menu' } }], 768], expect: { nav: 'inline' } },
      { args: [[{ minWidth: 1024, decls: { size: 'L' } }, { minWidth: 640, decls: { size: 'M' } }], 1200], expect: { size: 'M' } },
    ],
    starter: 'export function cascadeAtWidth(rules, width) {\n  // your code here\n}\n',
    solution: R`
      export function cascadeAtWidth(rules, width) {
        const out = {};
        for (const r of rules) {
          const okMin = r.minWidth === undefined || width >= r.minWidth;
          const okMax = r.maxWidth === undefined || width <= r.maxWidth;
          if (okMin && okMax) Object.assign(out, r.decls);
        }
        return out;
      }`,
    hints: ['A rule matches when both of its bounds (if present) are satisfied.', 'Merge matching declarations in source order.'],
    explanation: 'The last case shows why mobile-first sheets must order queries from small to large: at 1200px both rules match, and the later, narrower `min-width: 640px` rule wins, so the large layout never appears. Bounds are inclusive, so 767 and 768 fall on different sides of the breakpoint.',
    skills: ['css-layout'],
  }),
]);

// ---------- Lesson 2: design tokens ----------

const FLATTEN = R`
  function flatten(tree, prefix = '', out = {}) {
    for (const [key, value] of Object.entries(tree)) {
      const name = prefix ? prefix + '.' + key : key;
      if (value !== null && typeof value === 'object' && !('$value' in value)) flatten(value, name, out);
      else out[name] = value !== null && typeof value === 'object' ? value.$value : value;
    }
    return out;
  }`;

const FLAT = {
  'color.blue.500': '#3b82f6',
  'color.primary': '{color.blue.500}',
  'color.button.bg': '{color.primary}',
  'color.loop.a': '{color.loop.b}',
  'color.loop.b': '{color.loop.a}',
  'color.broken': '{color.nope}',
};

const designTokens = lesson('design-tokens', 'Design Tokens & Custom Properties', `
## Naming your design decisions

**Design tokens** are named values for the decisions in a design system: colors, spacing, font sizes, radii, shadows. Instead of writing \`#2563eb\` in forty places, you write \`color.action\` and define it once.

Tokens usually come in tiers:

- **Primitive** tokens hold raw values: \`color.blue.600 = #2563eb\`, \`space.4 = 16px\`.
- **Semantic** tokens name a purpose and point at a primitive: \`color.action = {color.blue.600}\`.
- **Component** tokens scope a decision to one component: \`button.bg = {color.action}\`.

The \`{path.to.token}\` syntax is an **alias**. Resolving a token means following aliases until you reach a raw value. A **theme** (dark mode, a brand variant) overrides a few semantic tokens, and every component that points at them changes automatically.

Tokens are often stored as nested JSON and compiled to CSS **custom properties**:

\`\`\`css
:root {
  --color-blue-600: #2563eb;
  --color-action: var(--color-blue-600);
}
.button { background: var(--color-action, #2563eb); }
\`\`\`

Custom properties inherit, so values set on \`:root\` are available everywhere, and a theme class can redefine them for a subtree. \`var(--name, fallback)\` uses the fallback when the property is not defined. If a \`var()\` cannot be resolved and has no fallback, the declaration becomes "invalid at computed-value time" and the property behaves as if it were \`unset\`.

### Worked example

\`\`\`text
button.bg      = {color.action}
color.action   = {color.blue.600}
color.blue.600 = #2563eb
\`\`\`

Resolve \`button.bg\`: it is an alias, follow it to \`color.action\`; still an alias, follow to \`color.blue.600\`; that is a raw value, so \`button.bg = #2563eb\`. A dark theme that sets \`color.action = {color.blue.400}\` changes the button without touching any button code.

The exercises build a tiny token pipeline in plain JavaScript: flatten, resolve aliases, emit CSS variables, and resolve \`var()\` with fallbacks.

### Common mistakes

- Resolving only one level of aliases, leaving \`{color.primary}\` in the output.
- Not detecting alias cycles, which loop forever.
- Naming semantic tokens after values (\`color.blue-button\`) so they lie after a rebrand.
`, [
  quiz({
    slug: 'quiz-semantic-tokens',
    prompt: 'Why should `button.bg` point at `{color.action}` instead of directly at `#2563eb`?',
    options: ['A theme can change `color.action` once and every component using it follows', 'Aliases make the CSS file smaller', 'Browsers render aliased colors faster', 'Hex values are not allowed in tokens'],
    answer: 0,
    hints: ['Think about what happens during a rebrand or when adding dark mode.'],
    explanation: 'The alias records intent: the button uses "the action color", whatever that is. Changing one semantic token updates every component that references it, which is the main reason to have tiers at all.',
    skills: ['css-layout'],
  }),
  flashcard({
    slug: 'card-custom-properties',
    front: 'What happens when `var(--x)` cannot be resolved and has no fallback?',
    back: 'The declaration becomes **invalid at computed-value time**, and the property behaves as `unset` (inherits if it is an inherited property, otherwise takes its initial value). It does not fall back to an earlier declaration.',
    explanation: 'This surprises people who expect the previous rule\'s value to survive; the cascade already chose this declaration before `var()` was resolved.',
    skills: ['css-layout'],
  }),
  stepsEx({
    slug: 'worked-alias-chain',
    title: 'Resolving an alias chain',
    prompt: 'Goal: resolve `button.bg` in the light theme, then see what changes in the dark theme.\n\n```text\ncolor.blue.400 = #60a5fa\ncolor.blue.600 = #2563eb\ncolor.action   = {color.blue.600}\nbutton.bg      = {color.action}\n```',
    steps: [
      { text: 'Look up `button.bg`. Its value `{color.action}` is wrapped in braces, so it is an alias.',
        question: 'What do you look up next?', options: ['`color.action`', '`#2563eb`', '`button.action`'], answer: 0 },
      { text: 'Follow the alias to `color.action`, whose value is `{color.blue.600}`: another alias.',
        question: 'What is the final value of `button.bg`?', options: ['#2563eb', '{color.blue.600}', '#60a5fa'], answer: 0 },
      { text: '`color.blue.600` is a raw value, `#2563eb`, so the chain ends there. Now the dark theme overrides one token: `color.action = {color.blue.400}`.',
        question: 'Which tokens must change for the button to turn light blue in dark mode?', options: ['Only `color.action`', '`button.bg` and `color.action`', 'Every token'], answer: 0 },
      { text: 'Only the semantic token changes. `button.bg` still says `{color.action}`, which now resolves to `#60a5fa`. Components never mention raw colors, so themes stay small.\n\nA resolver must follow aliases until it reaches a raw value, and stop with an error if it ever revisits a token (a cycle).' },
    ],
    explanation: 'Alias resolution is a loop: while the value is an alias, look up its target. The tiered structure is what keeps a theme down to a handful of overrides.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'flatten-tokens',
    title: 'Flatten a token tree',
    prompt: `Export \`flattenTokens(tree)\` that turns a nested token object into a flat object with dot-separated names. Leaves are strings or numbers. An object with a \`$value\` key is also a leaf (the W3C design-token format), and its flat value is that \`$value\`.`,
    fn: 'flattenTokens',
    cases: [
      { args: [{ color: { blue: { 500: '#3b82f6' }, primary: '{color.blue.500}' }, space: { 1: '4px' } }], expect: { 'color.blue.500': '#3b82f6', 'color.primary': '{color.blue.500}', 'space.1': '4px' } },
      { args: [{ radius: { sm: { $value: '2px', $type: 'dimension' }, lg: { $value: '8px' } } }], expect: { 'radius.sm': '2px', 'radius.lg': '8px' } },
      { args: [{}], expect: {} },
      { args: [{ font: { size: { base: 16 } } }], expect: { 'font.size.base': 16 } },
    ],
    starter: 'export function flattenTokens(tree) {\n  // your code here\n}\n',
    solution: R`
      export function flattenTokens(tree, prefix = '', out = {}) {
        for (const [key, value] of Object.entries(tree)) {
          const name = prefix ? prefix + '.' + key : key;
          if (value !== null && typeof value === 'object' && !('$value' in value)) flattenTokens(value, name, out);
          else out[name] = value !== null && typeof value === 'object' ? value.$value : value;
        }
        return out;
      }`,
    hints: ['Recurse into objects, building the name as you go.', 'Treat an object with `$value` as a leaf instead of recursing into it.'],
    explanation: 'Flattening is a depth-first walk that carries the path so far. Passing the same `out` object down the recursion collects every leaf in one place. Checking for `$value` lets the same code handle both plain nested JSON and the W3C token format, where metadata like `$type` sits next to the value.',
    skills: ['css-layout', 'recursion'],
  }),
  parsonsEx({
    slug: 'parsons-flatten',
    title: 'Flatten recursively',
    prompt: 'Arrange the lines into `flattenTokens(tree, prefix, out)`, which flattens nested tokens into dot-separated names.',
    lines: ["function flattenTokens(tree, prefix = '', out = {}) {", '  for (const [key, value] of Object.entries(tree)) {', "    const name = prefix ? prefix + '.' + key : key;", "    if (typeof value === 'object') {", '      flattenTokens(value, name, out);', '    } else {', '      out[name] = value;', '    }', '  }', '  return out;', '}'],
    distractors: ["    const name = prefix + '.' + key;"],
    hints: ['The top-level names should not start with a dot.'],
    explanation: 'The name is built from the prefix only when there is one, so top-level keys stay clean. Objects recurse with the longer name and the shared `out`; everything else is a leaf. The distractor would produce names like `.color.primary`.',
    skills: ['css-layout', 'recursion'],
  }),
  spotEx({
    slug: 'spot-one-level-alias',
    title: 'Alias left unresolved',
    prompt: 'With `color.button.bg = {color.primary}` and `color.primary = {color.blue.500}`, `resolveToken(flat, "color.button.bg")` returns the string `"{color.blue.500}"` instead of `"#3b82f6"`. Click the buggy line.',
    code: R`
      function resolveToken(flat, name) {
        const value = flat[name];
        const m = /^\{(.+)\}$/.exec(value);
        if (m) return flat[m[1]];
        return value;
      }`,
    bugLines: [4],
    hints: ['What if the target of an alias is itself an alias?'],
    explanation: 'Line 4 follows exactly one alias and returns whatever it finds, even another alias. It should keep resolving, for example `return resolveToken(flat, m[1])` (with cycle protection in real code).',
    skills: ['css-layout', 'debugging'],
  }),
  fnEx({
    slug: 'to-css-variables',
    title: 'Emit CSS custom properties',
    prompt: `Export \`toCssVariables(flat)\` returning a \`:root\` block with one custom property per token, in the object's key order. Names replace dots with dashes and get a \`--\` prefix. A value that is exactly an alias like \`{color.blue.500}\` becomes \`var(--color-blue-500)\`. Format:

\`\`\`text
:root {
  --name: value;
}
\`\`\`

(two-space indent, newline-separated, and \`:root {\\n}\` for no tokens).`,
    fn: 'toCssVariables',
    cases: [
      { args: [{ 'color.blue.500': '#3b82f6', 'color.primary': '{color.blue.500}' }], expect: ':root {\n  --color-blue-500: #3b82f6;\n  --color-primary: var(--color-blue-500);\n}' },
      { args: [{}], expect: ':root {\n}' },
      { args: [{ 'space.2': '8px', 'font.size.base': 16 }], expect: ':root {\n  --space-2: 8px;\n  --font-size-base: 16;\n}' },
    ],
    starter: 'export function toCssVariables(flat) {\n  // your code here\n}\n',
    solution: R`
      export function toCssVariables(flat) {
        const cssName = (name) => '--' + name.split('.').join('-');
        const lines = Object.entries(flat).map(([name, value]) => {
          const m = /^\{(.+)\}$/.exec(String(value));
          const v = m ? 'var(' + cssName(m[1]) + ')' : value;
          return '  ' + cssName(name) + ': ' + v + ';';
        });
        return [':root {', ...lines, '}'].join('\n');
      }`,
    hints: ['Write a helper that turns `a.b.c` into `--a-b-c`.', 'Turn aliases into `var()` references so the relationship survives in CSS.'],
    explanation: 'Emitting aliases as `var()` instead of resolved values keeps the token structure alive in the browser: a theme can redefine `--color-blue-500` or `--color-primary` on a class and everything downstream updates. Building the lines as an array and joining avoids fiddly string concatenation.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'resolve-var',
    title: 'Resolve var() with fallbacks',
    prompt: `Export \`resolveVar(expr, vars)\`. \`expr\` is a CSS value that may contain any number of \`var(--name)\` or \`var(--name, fallback)\` references, possibly nested inside other functions (like \`calc()\`) or inside fallbacks. \`vars\` maps custom property names to values, which may themselves contain \`var()\`. Replace every reference with its resolved value: the variable's value if defined, otherwise the resolved fallback. If a reference has neither, return \`null\`.`,
    fn: 'resolveVar',
    cases: [
      { args: ['var(--gap)', { '--gap': '8px', '--brand': '#0af', '--accent': 'var(--brand)' }], expect: '8px' },
      { args: ['var(--missing, 4px)', { '--gap': '8px', '--brand': '#0af', '--accent': 'var(--brand)' }], expect: '4px' },
      { args: ['var(--missing, var(--gap))', { '--gap': '8px', '--brand': '#0af', '--accent': 'var(--brand)' }], expect: '8px' },
      { args: ['var(--accent)', { '--gap': '8px', '--brand': '#0af', '--accent': 'var(--brand)' }], expect: '#0af' },
      { args: ['calc(var(--gap) * 2)', { '--gap': '8px', '--brand': '#0af', '--accent': 'var(--brand)' }], expect: 'calc(8px * 2)' },
      { args: ['var(--missing)', { '--gap': '8px', '--brand': '#0af', '--accent': 'var(--brand)' }], expect: null },
      { args: ['1px solid var(--brand)', { '--gap': '8px', '--brand': '#0af', '--accent': 'var(--brand)' }], expect: '1px solid #0af' },
      { args: ['16px', {}], expect: '16px' },
    ],
    starter: 'export function resolveVar(expr, vars) {\n  // your code here\n}\n',
    solution: R`
      export function resolveVar(expr, vars) {
        let out = '';
        let i = 0;
        while (i < expr.length) {
          const at = expr.indexOf('var(', i);
          if (at === -1) { out += expr.slice(i); break; }
          out += expr.slice(i, at);
          let depth = 0;
          let comma = -1;
          let j = at + 3;
          for (; j < expr.length; j++) {
            const ch = expr[j];
            if (ch === '(') depth++;
            else if (ch === ')') { depth--; if (depth === 0) break; }
            else if (ch === ',' && depth === 1 && comma === -1) comma = j;
          }
          const name = expr.slice(at + 4, comma === -1 ? j : comma).trim();
          const fallback = comma === -1 ? null : expr.slice(comma + 1, j).trim();
          let value = name in vars ? resolveVar(vars[name], vars) : null;
          if (value === null && fallback !== null) value = resolveVar(fallback, vars);
          if (value === null) return null;
          out += value;
          i = j + 1;
        }
        return out;
      }`,
    hints: ['Find each `var(` and scan forward counting parentheses to find its matching `)`.', 'The first comma at depth 1 separates the name from the fallback; the fallback may contain more commas and parentheses.', 'Resolve values and fallbacks recursively, since they can contain `var()` too.'],
    explanation: 'A regex cannot reliably match nested parentheses, so the solution scans with a depth counter: that finds the right closing parenthesis and the one comma that splits name from fallback. Recursion handles variables defined in terms of other variables and fallbacks that are themselves `var()` calls. Returning `null` models the "invalid at computed-value time" outcome.',
    skills: ['css-layout', 'recursion'],
  }),
  fnEx({
    slug: 'spacing-scale',
    title: 'Generate a spacing scale',
    difficulty: 1,
    prompt: `Export \`spacingScale(base, ratio, steps)\` returning \`steps\` spacing values: \`base × ratio^i\` for i = 0 to steps − 1, each rounded to the nearest whole pixel.`,
    fn: 'spacingScale',
    cases: [
      { args: [4, 2, 5], expect: [4, 8, 16, 32, 64] },
      { args: [16, 1.25, 4], expect: [16, 20, 25, 31] },
      { args: [8, 1.5, 3], expect: [8, 12, 18] },
      { args: [10, 1, 2], expect: [10, 10] },
      { args: [12, 1.5, 0], expect: [] },
    ],
    starter: 'export function spacingScale(base, ratio, steps) {\n  // your code here\n}\n',
    solution: R`
      export function spacingScale(base, ratio, steps) {
        return Array.from({ length: steps }, (_, i) => Math.round(base * ratio ** i));
      }`,
    hints: ['`Array.from({ length: n }, (_, i) => ...)` builds an array from an index.'],
    explanation: 'A geometric scale gives small steps at the small end and big steps at the large end, which matches how people perceive spacing. Generating the primitive tokens from two numbers keeps the scale consistent; rounding keeps values on whole pixels.',
    skills: ['css-layout'],
  }),
  matchEx({
    slug: 'match-token-tiers',
    title: 'Token tiers',
    prompt: 'Match each kind of token with its role.',
    pairs: [
      ['Primitive (`color.blue.600: #2563eb`)', 'A raw value with no purpose attached'],
      ['Semantic (`color.danger`)', 'Names a purpose and points at a primitive'],
      ['Component (`button.bg`)', 'Scoped to one widget, points at a semantic token'],
      ['Theme', 'A set of overrides that remaps semantic tokens'],
    ],
    hints: ['Which tier would a dark mode change?'],
    explanation: 'Primitives hold values, semantic tokens hold meaning, and component tokens hold local decisions. A theme mostly remaps the semantic tier, which is why components rarely need to know a theme exists.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'theme-tokens',
    title: 'Apply a theme override',
    prompt: `Export \`themeTokens(base, overrides)\` returning a new token tree where values from \`overrides\` replace those in \`base\`. Merge nested objects recursively; any non-object override value (or an object replacing a non-object) replaces the base value. Do not mutate either input.`,
    fn: 'themeTokens',
    cases: [
      { args: [{ color: { bg: '#fff', text: '#111' }, space: { 1: '4px' } }, { color: { bg: '#111', text: '#eee' } }], expect: { color: { bg: '#111', text: '#eee' }, space: { 1: '4px' } } },
      { args: [{ a: { b: { c: '1', d: '2' } } }, { a: { b: { d: '3' }, e: '4' } }], expect: { a: { b: { c: '1', d: '3' }, e: '4' } } },
      { args: [{ x: '1' }, {}], expect: { x: '1' } },
      { args: [{ x: '1' }, { x: { y: '2' } }], expect: { x: { y: '2' } } },
    ],
    starter: 'export function themeTokens(base, overrides) {\n  // your code here\n}\n',
    solution: R`
      export function themeTokens(base, overrides) {
        const isObj = (v) => v !== null && typeof v === 'object';
        const out = { ...base };
        for (const [key, value] of Object.entries(overrides)) {
          out[key] = isObj(value) && isObj(base[key]) ? themeTokens(base[key], value) : value;
        }
        return out;
      }`,
    hints: ['Start from a shallow copy of `base`.', 'Recurse only when both the base value and the override value are objects.'],
    explanation: 'Copying at each level and recursing only where both sides are objects gives a deep merge without mutation. That is how a dark theme can list just the tokens it changes while inheriting everything else from the base theme.',
    skills: ['css-layout', 'immutability'],
  }),
  fnEx({
    slug: 'build-tokens',
    title: 'Challenge: a token build step',
    difficulty: 3,
    prompt: `Export \`buildTokens(tree)\` that runs a small token pipeline and returns \`{ tokens, errors }\`:

1. Flatten the tree to dot-separated names (objects with \`$value\` are leaves, as before).
2. Resolve aliases. A value may be exactly one alias (\`{color.border}\`) or contain aliases inside a larger string (\`1px solid {color.border}\`); replace each one with the referenced token's fully resolved value.
3. A token that references a missing token, is part of an alias cycle, or references a failing token **fails**.

\`tokens\` maps every successful token to its resolved value. \`errors\` lists the failing names, sorted alphabetically.`,
    fn: 'buildTokens',
    cases: [
      { args: [{ color: { gray: { 900: '#111' }, border: '{color.gray.900}', text: '{color.border}' }, border: { default: '1px solid {color.border}' } }], expect: { tokens: { 'color.gray.900': '#111', 'color.border': '#111', 'color.text': '#111', 'border.default': '1px solid #111' }, errors: [] } },
      { args: [{ a: '{b}', b: '{a}', c: '{missing}', d: 'ok', e: '{d} and {c}' }], expect: { tokens: { d: 'ok' }, errors: ['a', 'b', 'c', 'e'] } },
      { args: [{ space: { sm: { $value: '4px' }, md: '{space.sm} {space.sm}' } }], expect: { tokens: { 'space.sm': '4px', 'space.md': '4px 4px' }, errors: [] } },
      { args: [{ self: '{self}', fine: '2px' }], expect: { tokens: { fine: '2px' }, errors: ['self'] } },
    ],
    starter: 'export function buildTokens(tree) {\n  // your code here\n}\n',
    solution: R`
      ${FLATTEN}
      export function buildTokens(tree) {
        const flat = flatten(tree);
        const done = {};
        const failed = new Set();
        function resolve(name, visiting) {
          if (name in done) return done[name];
          if (failed.has(name) || !(name in flat) || visiting.has(name)) return null;
          visiting.add(name);
          let ok = true;
          const value = String(flat[name]).replace(/\{([^}]+)\}/g, (m, ref) => {
            const r = resolve(ref, visiting);
            if (r === null) { ok = false; return m; }
            return r;
          });
          visiting.delete(name);
          if (!ok) { failed.add(name); return null; }
          done[name] = typeof flat[name] === 'string' ? value : flat[name];
          return done[name];
        }
        for (const name of Object.keys(flat)) resolve(name, new Set());
        const tokens = {};
        for (const name of Object.keys(flat)) if (name in done) tokens[name] = done[name];
        return { tokens, errors: Object.keys(flat).filter((n) => !(n in done)).sort() };
      }`,
    hints: ['Flatten first, then resolve each token with a recursive function and a memo of finished results.', 'Keep a `visiting` set for the current chain: seeing a name already in it means a cycle.', 'Use `replace` with a callback to resolve every `{alias}` inside a string; if any reference fails, the whole token fails.'],
    explanation: 'Memoizing finished tokens keeps the build linear, and the `visiting` set detects cycles: when `a` needs `b` and `b` needs `a`, the second lookup of `a` finds it mid-resolution. Failure propagates, so `e` fails because it references the broken `c`, even though its other alias is fine. Real token tools like Style Dictionary follow the same plan and report these errors instead of emitting broken CSS.',
    skills: ['css-layout', 'recursion'],
  }),
  fnEx({
    slug: 'resolve-token',
    title: 'Follow an alias chain',
    reviewOf: full('design-tokens', 'build-tokens'),
    prompt: `Export \`resolveToken(flat, name)\`. \`flat\` maps dot-separated token names to values; a value that is exactly \`{other.name}\` is an alias. Follow aliases until you reach a raw value and return it. Return \`null\` if the token or any token in the chain is missing, or if the chain loops back on itself.`,
    fn: 'resolveToken',
    cases: [
      { args: [FLAT, 'color.blue.500'], expect: '#3b82f6' },
      { args: [FLAT, 'color.primary'], expect: '#3b82f6' },
      { args: [FLAT, 'color.button.bg'], expect: '#3b82f6' },
      { args: [FLAT, 'color.loop.a'], expect: null },
      { args: [FLAT, 'color.broken'], expect: null },
      { args: [FLAT, 'color.missing'], expect: null },
    ],
    starter: 'export function resolveToken(flat, name) {\n  // your code here\n}\n',
    solution: R`
      export function resolveToken(flat, name) {
        const seen = new Set();
        let current = name;
        while (true) {
          if (!(current in flat) || seen.has(current)) return null;
          seen.add(current);
          const m = /^\{(.+)\}$/.exec(String(flat[current]));
          if (!m) return flat[current];
          current = m[1];
        }
      }`,
    hints: ['Loop while the current value is an alias.', 'Remember every name you have visited; meeting one again means a cycle.'],
    explanation: 'An alias chain is a linked list through the token map. Walking it with a `seen` set gives both the answer and cycle detection in one loop. This is the single-token version of the build step, without embedded aliases.',
    skills: ['css-layout'],
  }),
]);

export default module_(M, 'Responsive Design & Design Tokens', [mediaQueries, designTokens]);
