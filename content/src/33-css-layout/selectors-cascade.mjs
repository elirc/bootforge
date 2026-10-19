import { lesson, module_, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

import { R } from './_css.mjs';

const M = 'selectors-cascade';
const full = (l, slug) => `css-layout/${M}/${l}/${slug}`;

const SPEC_FN = R`
  function specificity(selector) {
    const counts = [0, 0, 0];
    const tokens = selector.match(/#[\w-]+|\.[\w-]+|\[[^\]]*\]|::[\w-]+|:[\w-]+(?:\([^)]*\))?|\*|[a-zA-Z][\w-]*/g) || [];
    for (const t of tokens) {
      if (t[0] === '#') counts[0]++;
      else if (t[0] === '.' || t[0] === '[' || (t[0] === ':' && t[1] !== ':')) counts[1]++;
      else if (t !== '*') counts[2]++;
    }
    return counts;
  }
  function compare(a, b) {
    for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
    return 0;
  }`;

// ---------- Lesson 1: specificity ----------

const specificityLesson = lesson('specificity', 'Specificity: Scoring Selectors', `
## Why one rule beats another

When two rules set the same property on the same element, the browser needs a tie-breaker. After importance and origin (next lesson), the main one is **specificity**: a score computed from the selector alone.

Specificity is a tuple of three counts, usually written \`(a, b, c)\`:

- **a**: ID selectors (\`#nav\`)
- **b**: class selectors (\`.item\`), attribute selectors (\`[type="text"]\`), and pseudo-classes (\`:hover\`, \`:nth-child(2)\`)
- **c**: type selectors (\`a\`, \`li\`) and pseudo-elements (\`::before\`)

The universal selector \`*\` and combinators (space, \`>\`, \`+\`, \`~\`) add nothing.

Tuples are compared **left to right**, like words in a dictionary. Any ID beats any number of classes. \`(1, 0, 0)\` beats \`(0, 11, 0)\`. Specificity is not a base-10 number.

### Worked example

\`\`\`css
#nav .item a:hover { color: red; }
\`\`\`

Walk the selector token by token:

1. \`#nav\` is an ID: a = 1.
2. \`.item\` is a class: b = 1.
3. The space is a combinator: nothing.
4. \`a\` is a type: c = 1.
5. \`:hover\` is a pseudo-class: b = 2.

Result: \`(1, 2, 1)\`. Against \`.menu .item a\` at \`(0, 2, 1)\`, the first wins because it has an ID, even though the class counts tie.

Functional pseudo-classes have their own rules. \`:is()\`, \`:not()\`, and \`:has()\` count as their **most specific argument**. \`:where()\` always counts zero, which makes it useful for low-priority defaults.

In this lesson you build a specificity calculator in plain JavaScript. It handles the selector syntax above; real browser parsers handle more (escapes, namespaces, legacy single-colon pseudo-elements).

### Common mistakes

- Adding the counts into one number. Eleven classes never beat one ID.
- Counting \`:hover\` as a type or \`::before\` as a class. Single colon is a pseudo-class (b), double colon is a pseudo-element (c).
- Raising specificity to win a fight (\`#app #app .btn\`). Prefer lowering the other rule's specificity, for example with \`:where()\`.
`, [
  quiz({
    slug: 'quiz-id-vs-classes',
    prompt: 'Both rules set `color` on the same link. Which one wins?\n\n```css\n#sidebar a { color: green; }\n.nav .menu .item a { color: purple; }\n```',
    options: ['`#sidebar a`, because one ID outranks any number of classes', '`.nav .menu .item a`, because it has more selectors', '`.nav .menu .item a`, because it comes later', 'They tie, so the browser picks randomly'],
    answer: 0,
    hints: ['Write each selector as (ids, classes, types) and compare left to right.'],
    explanation: '`#sidebar a` is (1, 0, 1) and `.nav .menu .item a` is (0, 3, 1). The first position decides it: 1 ID beats 0 IDs, so the class count never gets compared. Source order only matters when the tuples are equal.',
    skills: ['css-layout'],
  }),
  flashcard({
    slug: 'card-specificity-parts',
    front: 'What do the three numbers in a specificity tuple `(a, b, c)` count?',
    back: '**a**: IDs. **b**: classes, attribute selectors, and pseudo-classes. **c**: type selectors and pseudo-elements. `*` and combinators count nothing.',
    explanation: 'Knowing which bucket each kind of simple selector falls into is all you need to score any selector by hand.',
    skills: ['css-layout'],
  }),
  stepsEx({
    slug: 'worked-score-selector',
    title: 'Scoring a long selector',
    prompt: 'Goal: compute the specificity of `ul#menu li.active > a::before` by walking it token by token.',
    steps: [
      { text: 'Split the selector into simple selectors and combinators: `ul`, `#menu`, (space), `li`, `.active`, `>`, `a`, `::before`.',
        question: 'Which tokens add nothing to specificity?', options: ['The space and the `>`', '`ul` and `li`', '`::before`', 'None of them'], answer: 0 },
      { text: 'Combinators only describe relationships between elements, so the space and `>` score zero. Now sort the rest into buckets. `#menu` is an ID.',
        question: 'How many tokens land in the b bucket (classes, attributes, pseudo-classes)?', options: ['1', '2', '0'], answer: 0 },
      { text: 'Only `.active` is a class. `::before` has two colons, so it is a pseudo-element, which belongs in c, not b.',
        question: 'What is the c count?', options: ['3', '4', '2'], answer: 1 },
      { text: 'The c bucket holds `ul`, `li`, `a`, and `::before`: 4. The final specificity is **(1, 1, 4)**.\n\nA rule like `#menu .active a` at (1, 1, 1) loses to it on the last position, because the first two positions tie.' },
    ],
    hints: ['Two colons means pseudo-element.'],
    explanation: 'Tokenize first, discard combinators, then bucket each simple selector. Pseudo-elements count with types, which is why the c count is 4 rather than 3.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'compare-specificity',
    title: 'Compare two tuples',
    difficulty: 1,
    prompt: `Export \`compareSpecificity(a, b)\`. Each argument is a tuple \`[ids, classes, types]\`. Return \`1\` if \`a\` is more specific, \`-1\` if \`b\` is, and \`0\` if they are equal. Compare left to right; do not add the counts together.`,
    fn: 'compareSpecificity',
    cases: [
      { args: [[1, 0, 0], [0, 11, 0]], expect: 1 },
      { args: [[0, 2, 1], [0, 2, 1]], expect: 0 },
      { args: [[0, 1, 3], [0, 2, 0]], expect: -1 },
      { args: [[0, 0, 1], [0, 0, 0]], expect: 1 },
      { args: [[2, 0, 0], [1, 9, 9]], expect: 1 },
      { args: [[0, 0, 5], [0, 1, 0]], expect: -1 },
    ],
    starter: 'export function compareSpecificity(a, b) {\n  // your code here\n}\n',
    solution: R`
      export function compareSpecificity(a, b) {
        for (let i = 0; i < 3; i++) {
          if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
        }
        return 0;
      }`,
    hints: ['Loop over the three positions.', 'The first position where the tuples differ decides the result.'],
    explanation: 'Specificity is compared lexicographically: the first differing position decides, and later positions are never consulted. That is why `[1, 0, 0]` beats `[0, 11, 0]`, which a summed score would get wrong.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'tokenize-selector',
    title: 'Tokenize a selector',
    prompt: `Export \`tokenizeSelector(selector)\` that returns the **kind** of each token in order. Kinds: \`'id'\`, \`'class'\`, \`'attribute'\`, \`'pseudo-class'\`, \`'pseudo-element'\`, \`'type'\`, \`'universal'\`, and \`'combinator'\` (whitespace, \`>\`, \`+\`, or \`~\`, with any surrounding spaces counting as one combinator).

Example: \`tokenizeSelector('nav > a.link:hover')\` returns \`['type', 'combinator', 'type', 'class', 'pseudo-class']\`.`,
    fn: 'tokenizeSelector',
    cases: [
      { args: ['nav > a.link:hover'], expect: ['type', 'combinator', 'type', 'class', 'pseudo-class'] },
      { args: ['#app .card'], expect: ['id', 'combinator', 'class'] },
      { args: ['input[required]::placeholder'], expect: ['type', 'attribute', 'pseudo-element'] },
      { args: ['* + p'], expect: ['universal', 'combinator', 'type'] },
      { args: ['li:nth-child(2n+1) ~ li'], expect: ['type', 'pseudo-class', 'combinator', 'type'] },
      { args: ['  ul li  '], expect: ['type', 'combinator', 'type'] },
    ],
    starter: 'export function tokenizeSelector(selector) {\n  // your code here\n}\n',
    solution: R`
      export function tokenizeSelector(selector) {
        const re = /\s*[>+~]\s*|\s+|#[\w-]+|\.[\w-]+|\[[^\]]*\]|::[\w-]+|:[\w-]+(?:\([^)]*\))?|\*|[a-zA-Z][\w-]*/g;
        return (selector.trim().match(re) || []).map((t) => {
          if (!t.trim() || /^\s*[>+~]\s*$/.test(t)) return 'combinator';
          if (t[0] === '#') return 'id';
          if (t[0] === '.') return 'class';
          if (t[0] === '[') return 'attribute';
          if (t.startsWith('::')) return 'pseudo-element';
          if (t[0] === ':') return 'pseudo-class';
          if (t === '*') return 'universal';
          return 'type';
        });
      }`,
    hints: ['One regular expression with alternatives can match every token kind; order the alternatives carefully.', 'Try the combinator pattern `\\s*[>+~]\\s*` before plain whitespace, and `::` before `:`.', 'Trim the selector first so leading spaces do not become a combinator.'],
    explanation: 'A global regex with one alternative per token kind walks the selector left to right. Alternative order matters: `::name` must be tried before `:name`, and a spaced `>` must be tried before bare whitespace, or you would get two tokens where there should be one. Including an optional `(...)` group keeps `:nth-child(2n+1)` as a single pseudo-class token instead of misreading the `+` as a combinator.',
    skills: ['css-layout', 'regex-basics'],
  }),
  fnEx({
    slug: 'specificity-calculator',
    title: 'Specificity calculator',
    prompt: `Export \`specificity(selector)\` returning \`[ids, classes, types]\`.

- IDs (\`#x\`) count in position 0.
- Classes (\`.x\`), attribute selectors (\`[x]\`), and pseudo-classes (\`:x\`, including \`:nth-child(...)\`) count in position 1.
- Type selectors (\`p\`) and pseudo-elements (\`::x\`) count in position 2.
- \`*\` and combinators count nothing.

You do not need to handle \`:is()\`, \`:not()\`, \`:has()\`, or \`:where()\` here.`,
    fn: 'specificity',
    cases: [
      { args: ['p'], expect: [0, 0, 1] },
      { args: ['.card'], expect: [0, 1, 0] },
      { args: ['#nav .item a:hover'], expect: [1, 2, 1] },
      { args: ['ul#menu li.active > a::before'], expect: [1, 1, 4] },
      { args: ['input[type="text"]:focus'], expect: [0, 2, 1] },
      { args: ['*'], expect: [0, 0, 0] },
      { args: ['li:nth-child(2n+1)'], expect: [0, 1, 1] },
      { args: ['a[href="#top"]'], expect: [0, 1, 1] },
      { args: ['div + p ~ span'], expect: [0, 0, 3] },
    ],
    starter: 'export function specificity(selector) {\n  // your code here\n}\n',
    solution: R`
      export function specificity(selector) {
        const counts = [0, 0, 0];
        const tokens = selector.match(/#[\w-]+|\.[\w-]+|\[[^\]]*\]|::[\w-]+|:[\w-]+(?:\([^)]*\))?|\*|[a-zA-Z][\w-]*/g) || [];
        for (const t of tokens) {
          if (t[0] === '#') counts[0]++;
          else if (t[0] === '.' || t[0] === '[' || (t[0] === ':' && t[1] !== ':')) counts[1]++;
          else if (t !== '*') counts[2]++;
        }
        return counts;
      }`,
    hints: ['Match the simple selectors with a regex and ignore everything else.', 'Match attribute selectors as a whole `[...]` so a `#` or `.` inside the quotes is not miscounted.', 'Classify by first character: `#`, `.` or `[` or a single `:`, otherwise type or pseudo-element.'],
    explanation: 'Matching each simple selector as one token makes classification a matter of looking at its first one or two characters. Matching `[...]` as a unit is what keeps `a[href="#top"]` at (0, 1, 1) instead of picking up a fake ID. Combinators are simply never matched, so they contribute nothing.',
    skills: ['css-layout'],
  }),
  parsonsEx({
    slug: 'parsons-compare',
    title: 'Lexicographic compare',
    prompt: 'Arrange the lines into `compareSpecificity(a, b)`, which returns 1, -1, or 0 by comparing the tuples position by position.',
    lines: ['function compareSpecificity(a, b) {', '  for (let i = 0; i < 3; i++) {', '    if (a[i] !== b[i]) {', '      return a[i] > b[i] ? 1 : -1;', '    }', '  }', '  return 0;', '}'],
    distractors: ['  const sum = (s) => s[0] * 100 + s[1] * 10 + s[2];'],
    hints: ['The function only returns 0 after checking every position.'],
    explanation: 'The loop returns at the first differing position, so `return 0` must come after the loop closes. The summing helper is the distractor: a weighted sum breaks as soon as any count reaches 10.',
    skills: ['css-layout'],
  }),
  spotEx({
    slug: 'spot-base-ten',
    title: 'Eleven classes beat an ID',
    prompt: '`wins(".a.b.c.d.e.f.g.h.i.j.k", "#main")` returns `true`, but an ID should always beat classes. `specificity` itself is correct. Click the buggy line.',
    code: R`
      function score(selector) {
        const [a, b, c] = specificity(selector);
        return a * 100 + b * 10 + c;
      }
      function wins(x, y) {
        return score(x) > score(y);
      }`,
    bugLines: [3],
    hints: ['What is the score of 11 classes? Of 1 ID?'],
    explanation: 'Line 3 turns the tuple into a base-10 number, so 11 classes score 110 and beat one ID at 100. Specificity positions never carry over. Compare the tuples position by position instead.',
    skills: ['css-layout', 'debugging'],
  }),
  fillEx({
    slug: 'fill-score',
    title: 'Score it by hand',
    prompt: 'Fill in the specificity tuple for the selector in the comment.',
    template: '// nav#top a.link:hover\nconst spec = [___, ___, ___];',
    blanks: [['1'], ['2'], ['2']],
    hints: ['`:hover` counts with classes.'],
    explanation: '`#top` is the only ID. `.link` and `:hover` are both in the class bucket. `nav` and `a` are types. So the tuple is [1, 2, 2].',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'strongest-selector',
    title: 'Pick the winning selector',
    prompt: `Export \`strongestSelector(selectors)\`. All selectors match the same element and set the same property, in source order. Return the selector whose declaration applies: the highest specificity wins, and on a tie the **later** selector wins.

Use the same specificity rules as the calculator exercise (IDs; classes, attributes, pseudo-classes; types and pseudo-elements).`,
    fn: 'strongestSelector',
    cases: [
      { args: [['p', '.note', 'div p']], expect: '.note' },
      { args: [['#a', '.b.c.d.e.f.g.h.i.j.k.l']], expect: '#a' },
      { args: [['.x', '.y']], expect: '.y' },
      { args: [['ul li a', 'li a']], expect: 'ul li a' },
      { args: [['a:hover', 'a.link']], expect: 'a.link' },
      { args: [['main p', 'p::first-line', 'p']], expect: 'p::first-line' },
    ],
    starter: 'export function strongestSelector(selectors) {\n  // your code here\n}\n',
    solution: R`
      ${SPEC_FN}
      export function strongestSelector(selectors) {
        let best = null;
        let bestSpec = null;
        for (const sel of selectors) {
          const s = specificity(sel);
          if (best === null || compare(s, bestSpec) >= 0) {
            best = sel;
            bestSpec = s;
          }
        }
        return best;
      }`,
    hints: ['Reuse your specificity and compare helpers inside this file.', 'Using `>=` instead of `>` when comparing lets a later tie replace the current best.'],
    explanation: 'Scanning in source order and replacing the best on `>=` encodes both rules at once: higher specificity wins, and among equals the later declaration wins. `main p` and `p::first-line` are both (0, 0, 2), so the later one wins.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'application-order',
    title: 'Order rules by priority',
    prompt: `Export \`applicationOrder(selectors)\` that returns the selectors sorted from **lowest** to **highest** priority: ascending specificity, and for equal specificity keep source order. Applying declarations in this order, later overwriting earlier, gives the cascade result. Do not mutate the input.`,
    fn: 'applicationOrder',
    cases: [
      { args: [['.a', 'p', '#x', 'div p']], expect: ['p', 'div p', '.a', '#x'] },
      { args: [['.x', 'a', '.y']], expect: ['a', '.x', '.y'] },
      { args: [[]], expect: [] },
      { args: [['li.on', 'ul > li', '[data-x]', 'li:hover']], expect: ['ul > li', '[data-x]', 'li.on', 'li:hover'] },
    ],
    starter: 'export function applicationOrder(selectors) {\n  // your code here\n}\n',
    solution: R`
      ${SPEC_FN}
      export function applicationOrder(selectors) {
        return selectors
          .map((sel, i) => ({ sel, i, spec: specificity(sel) }))
          .sort((x, y) => compare(x.spec, y.spec) || x.i - y.i)
          .map((x) => x.sel);
      }`,
    hints: ['Attach each selector\'s index before sorting.', 'Sort by specificity, then by original index as the tie-breaker.'],
    explanation: 'Sorting ascending means the strongest declaration is applied last and overwrites the rest, which mirrors how the cascade resolves conflicts. Carrying the original index makes the tie-break explicit rather than relying on sort stability. `[data-x]` (0, 1, 0) sorts before `li.on` (0, 1, 1).',
    skills: ['css-layout', 'data-transformation'],
  }),
  fnEx({
    slug: 'specificity-functional',
    title: 'Challenge: :is, :not, :has, :where',
    difficulty: 3,
    prompt: `Export \`specificityFull(selector)\` returning \`[ids, classes, types]\`, extending the calculator with functional pseudo-classes:

- \`:is(...)\`, \`:not(...)\`, and \`:has(...)\` count as their **most specific** comma-separated argument (the pseudo-class itself adds nothing).
- \`:where(...)\` always counts zero.
- Arguments never contain nested parentheses.
- Everything else follows the normal rules (\`:nth-child(2)\` is still one pseudo-class).`,
    fn: 'specificityFull',
    cases: [
      { args: [':is(#a, .b) p'], expect: [1, 0, 1] },
      { args: [':where(#a, .b) p'], expect: [0, 0, 1] },
      { args: ['a:not(.x, .y.z)'], expect: [0, 2, 1] },
      { args: ['li:has(> img)'], expect: [0, 0, 2] },
      { args: ['#main :where(.card) h2:hover'], expect: [1, 1, 1] },
      { args: ['button.primary'], expect: [0, 1, 1] },
      { args: [':not(#x):is(.a, div)'], expect: [1, 1, 0] },
      { args: ['tr:nth-child(2):not(:last-child)'], expect: [0, 2, 1] },
    ],
    starter: 'export function specificityFull(selector) {\n  // your code here\n}\n',
    solution: R`
      ${SPEC_FN}
      export function specificityFull(selector) {
        const total = [0, 0, 0];
        const rest = selector.replace(/:(is|not|has|where)\(([^()]*)\)/g, (m, name, args) => {
          if (name !== 'where') {
            let best = [0, 0, 0];
            for (const part of args.split(',')) {
              const s = specificity(part);
              if (compare(s, best) > 0) best = s;
            }
            for (let i = 0; i < 3; i++) total[i] += best[i];
          }
          return ' ';
        });
        const base = specificity(rest);
        return total.map((n, i) => n + base[i]);
      }`,
    hints: ['Handle the functional pseudo-classes first, then score what is left with your normal calculator.', 'A `replace` callback can score each `:name(args)` and remove it from the string.', 'For `:is/:not/:has`, split the arguments on commas and keep the maximum tuple; for `:where`, add nothing.'],
    explanation: 'Pulling out each functional pseudo-class with a regex lets you score its arguments separately and take the maximum, as the spec requires. Replacing it with a space leaves a selector the simple calculator already handles. `:where()` contributes nothing, which is why it is the standard tool for defaults that are easy to override.',
    skills: ['css-layout', 'regex-basics'],
  }),
  fnEx({
    slug: 'pseudo-specificity',
    title: 'Score one functional pseudo-class',
    reviewOf: full('specificity', 'specificity-functional'),
    prompt: `Export \`functionalPseudoSpecificity(pseudo)\`. The input is exactly one functional pseudo-class such as \`':is(#a, .b)'\`. Return its contribution as \`[ids, classes, types]\`:

- \`:is\`, \`:not\`, \`:has\`: the most specific comma-separated argument.
- \`:where\`: \`[0, 0, 0]\`.

Arguments are simple selectors or compound selectors with combinators, never nested functions.`,
    fn: 'functionalPseudoSpecificity',
    cases: [
      { args: [':is(#a, .b)'], expect: [1, 0, 0] },
      { args: [':where(#a, .b)'], expect: [0, 0, 0] },
      { args: [':not(p, .x)'], expect: [0, 1, 0] },
      { args: [':has(img, svg)'], expect: [0, 0, 1] },
      { args: [':is(ul li, ol > li.item)'], expect: [0, 1, 2] },
    ],
    starter: 'export function functionalPseudoSpecificity(pseudo) {\n  // your code here\n}\n',
    solution: R`
      ${SPEC_FN}
      export function functionalPseudoSpecificity(pseudo) {
        const m = pseudo.match(/^:(is|not|has|where)\((.*)\)$/);
        if (!m || m[1] === 'where') return [0, 0, 0];
        let best = [0, 0, 0];
        for (const part of m[2].split(',')) {
          const s = specificity(part);
          if (compare(s, best) > 0) best = s;
        }
        return best;
      }`,
    hints: ['Pull out the name and the argument list with one regex.', 'Score each argument and keep the largest tuple.'],
    explanation: 'The pseudo-class name decides the rule: `:where` is always zero, and the others take their strongest argument. Here the strongest argument of `:is(ul li, ol > li.item)` is `ol > li.item` at (0, 1, 2). This is the piece of the full calculator that makes `:is()` lists behave differently from writing the selectors out separately.',
    skills: ['css-layout'],
  }),
]);

// ---------- Lesson 2: cascade & inheritance ----------

const CMP = R`
  function compare(a, b) {
    for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
    return 0;
  }`;
const BEATS = R`
  ${CMP}
  function beats(x, y) {
    if (!!x.important !== !!y.important) return !!x.important;
    if (!!x.inline !== !!y.inline) return !!x.inline;
    const c = compare(x.specificity, y.specificity);
    if (c !== 0) return c > 0;
    return x.order > y.order;
  }`;
const INHERITED_SRC = "const INHERITED = ['color', 'font-size', 'font-family', 'line-height', 'visibility', 'text-align'];";
const INITIAL = { color: 'black', 'font-size': '16px', margin: '0', border: 'none' };

const cascadeLesson = lesson('cascade-inheritance', 'The Cascade & Inheritance', `
## Two different questions

Styling an element answers two separate questions for every property:

1. **Cascade**: several declarations target this element. Which one wins?
2. **Inheritance**: no declaration targets this element. Where does the value come from?

### The cascade, in order

For one property on one element, the browser compares competing declarations by these criteria, moving on only when there is a tie:

1. **Importance**: \`!important\` declarations beat normal ones.
2. **Inline style**: a \`style="..."\` attribute beats any selector.
3. **Cascade layers**: with \`@layer\`, later layers beat earlier ones, and unlayered styles beat all layers. For \`!important\`, the order flips.
4. **Specificity**: the tuple from the previous lesson.
5. **Source order**: the last declaration wins.

(Origins also matter: browser default styles lose to yours. This course models author styles only.)

### Inheritance

Some properties **inherit**: if nothing sets them, the element takes its parent's computed value. Text properties such as \`color\`, \`font-size\`, \`font-family\`, \`line-height\`, \`text-align\`, and \`visibility\` inherit. Box properties such as \`margin\`, \`padding\`, \`border\`, \`width\`, and \`background\` do not. They fall back to their **initial value**.

Keywords override the default behavior: \`inherit\` forces the parent's value, \`initial\` forces the initial value, and \`unset\` means "inherit if this property normally inherits, otherwise initial".

### Worked example

\`\`\`css
.btn   { color: white; }
#save  { color: yellow; }
button { color: black !important; }
\`\`\`

For \`<button id="save" class="btn">\`: the \`!important\` declaration wins outright, so the text is black, even though \`#save\` has far higher specificity. Remove \`!important\` and \`#save\` (1, 0, 0) beats \`.btn\` (0, 1, 0), giving yellow. If the button had a \`<span>\` inside with no color rule, the span would inherit the button's computed color.

### Common mistakes

- Treating specificity as the first criterion. Importance and inline styles are checked before it.
- Expecting \`margin\` or \`border\` to inherit. They never do unless you write \`inherit\`.
- Using \`!important\` to win a specificity fight. It starts an arms race; fix the selectors instead.
`, [
  quiz({
    slug: 'quiz-which-inherits',
    prompt: 'A `<div>` sets `color: navy; padding: 20px; border: 1px solid;`. A `<p>` inside it has no styles of its own. Which of these does the `<p>` get from the div?',
    options: ['Only the navy color', 'The color, padding, and border', 'The padding and border, but not the color', 'Nothing; children never take parent styles'],
    answer: 0,
    hints: ['Text properties inherit; box properties do not.'],
    explanation: '`color` is an inherited property, so the paragraph picks up navy. `padding` and `border` are not inherited; the paragraph uses their initial values (0 and none). If every child inherited borders, nested elements would draw boxes inside boxes.',
    skills: ['css-layout'],
  }),
  outputEx({
    slug: 'output-cascade-sim',
    prompt: 'This plain-JS cascade simulation resolves one property. Predict exactly what it prints.',
    code: R`
      const cmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
      function winner(decls) {
        return decls.reduce((best, d) => {
          if (!!d.important !== !!best.important) return d.important ? d : best;
          const c = cmp(d.spec, best.spec);
          if (c !== 0) return c > 0 ? d : best;
          return d.order > best.order ? d : best;
        });
      }
      const decls = [
        { value: 'red', spec: [0, 1, 0], order: 1 },
        { value: 'blue', spec: [0, 0, 2], order: 2 },
        { value: 'green', spec: [0, 1, 0], order: 3 },
      ];
      console.log(winner(decls).value);
      decls.push({ value: 'black', spec: [0, 0, 0], order: 4, important: true });
      console.log(winner(decls).value);`,
    hints: ['`red` and `green` tie on specificity.', 'Importance is checked before specificity.'],
    explanation: 'First run: `blue` (0, 0, 2) loses to the (0, 1, 0) declarations, and between `red` and `green` the later one wins, so `green`. Second run: `black` is `!important`, which beats every normal declaration regardless of its zero specificity.',
    skills: ['css-layout'],
  }),
  stepsEx({
    slug: 'worked-resolve-color',
    title: 'Resolving a color step by step',
    prompt: 'Goal: find the text color of `<a id="home" class="nav-link" style="color: teal">` with these rules:\n\n```css\na.nav-link { color: gray; }\n#home      { color: orange; }\na          { color: red !important; }\n```',
    steps: [
      { text: 'Collect every declaration that sets `color` on this element: `gray` from `a.nav-link`, `orange` from `#home`, `red !important` from `a`, and `teal` from the inline style.',
        question: 'Which criterion does the cascade check first?', options: ['Importance', 'Specificity', 'Source order'], answer: 0 },
      { text: 'Importance comes first. Exactly one declaration is `!important`: `red`. No other declaration can beat it, so the link is **red**.',
        question: 'If the `!important` were removed, which declaration would win?', options: ['`teal`, the inline style', '`orange`, from the ID selector', '`gray`, from the class selector'], answer: 0 },
      { text: 'Without `!important`, the next criterion is inline style. The `style` attribute beats any selector, so the link would be **teal**.',
        question: 'If the inline style were also removed, what would win between `gray` (0, 1, 1), `orange` (1, 0, 0), and `red` (0, 0, 1)?', options: ['`orange`', '`gray`', '`red`, because it comes last'], answer: 0 },
      { text: 'Now specificity decides: `#home` at (1, 0, 0) beats `a.nav-link` at (0, 1, 1), so **orange**. Source order would only matter for a tie. Each removed layer of the cascade exposes the next criterion.' },
    ],
    explanation: 'The cascade is a sequence of tie-breakers: importance, inline, specificity, then source order. Peeling the declarations away one at a time shows that specificity only matters once the earlier criteria tie.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'cascade-winner',
    title: 'Cascade winner for one property',
    prompt: `Export \`cascadeWinner(decls)\`. Each declaration targets the same property on the same element: \`{ value, important, inline, specificity: [a, b, c], order }\`. Missing \`important\` or \`inline\` means \`false\`. Return the winning \`value\`, or \`null\` for an empty list.

Criteria in order: \`important\` beats normal, then \`inline\` beats selectors, then higher specificity, then higher \`order\` (later in source).`,
    fn: 'cascadeWinner',
    cases: [
      { args: [[{ value: 'red', specificity: [0, 1, 0], order: 1 }, { value: 'blue', specificity: [0, 0, 1], order: 2 }]], expect: 'red' },
      { args: [[{ value: 'red', specificity: [0, 1, 0], order: 1 }, { value: 'green', specificity: [0, 1, 0], order: 2 }]], expect: 'green' },
      { args: [[{ value: 'gray', specificity: [1, 0, 0], order: 1 }, { value: 'black', important: true, specificity: [0, 0, 1], order: 2 }]], expect: 'black' },
      { args: [[{ value: 'a', specificity: [1, 0, 0], order: 2 }, { value: 'b', inline: true, specificity: [0, 0, 0], order: 1 }]], expect: 'b' },
      { args: [[{ value: 'inl', inline: true, specificity: [0, 0, 0], order: 3 }, { value: 'imp', important: true, specificity: [0, 1, 0], order: 1 }]], expect: 'imp' },
      { args: [[]], expect: null },
    ],
    starter: 'export function cascadeWinner(decls) {\n  // your code here\n}\n',
    solution: R`
      ${BEATS}
      export function cascadeWinner(decls) {
        let best = null;
        for (const d of decls) if (!best || beats(d, best)) best = d;
        return best ? best.value : null;
      }`,
    hints: ['Write a `beats(x, y)` helper that checks one criterion at a time.', 'Convert missing flags with `!!` so `undefined` compares equal to `false`.'],
    explanation: 'Each criterion only matters when the previous ones tie, so the helper returns as soon as two declarations differ on a criterion. Normalizing missing flags with `!!` avoids treating `undefined` and `false` as different. The empty case returns `null` because no declaration means the value comes from inheritance or the initial value instead.',
    skills: ['css-layout'],
  }),
  parsonsEx({
    slug: 'parsons-beats',
    title: 'Cascade comparison',
    prompt: 'Arrange the lines into `beats(x, y)`, which returns true when declaration `x` wins over `y`. Check, in order: importance, inline style, specificity, then source order.',
    lines: ['function beats(x, y) {', '  if (x.important !== y.important) return x.important;', '  if (x.inline !== y.inline) return x.inline;', '  const c = compareSpecificity(x.specificity, y.specificity);', '  if (c !== 0) return c > 0;', '  return x.order > y.order;', '}'],
    distractors: ['  return x.order < y.order;'],
    hints: ['Source order is the final tie-breaker, and later wins.'],
    explanation: 'Each line handles one criterion and returns only when the two declarations differ on it. The last line runs only for a full tie, where the later declaration (larger `order`) wins; the distractor would make the earlier one win.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'compute-styles',
    title: 'Resolve every property',
    prompt: `Export \`computeStyles(decls)\`. Each declaration is \`{ property, value, important, specificity, order }\` (\`important\` may be missing). Return an object mapping each property to its winning value, using: importance, then specificity, then later \`order\`.`,
    fn: 'computeStyles',
    cases: [
      { args: [[{ property: 'color', value: 'red', specificity: [0, 1, 0], order: 1 }, { property: 'margin', value: '0', specificity: [0, 0, 1], order: 2 }, { property: 'color', value: 'blue', specificity: [0, 0, 1], order: 3 }]], expect: { color: 'red', margin: '0' } },
      { args: [[{ property: 'color', value: 'red', specificity: [1, 0, 0], order: 1 }, { property: 'color', value: 'teal', important: true, specificity: [0, 0, 1], order: 2 }]], expect: { color: 'teal' } },
      { args: [[]], expect: {} },
      { args: [[{ property: 'padding', value: '4px', specificity: [0, 1, 0], order: 1 }, { property: 'padding', value: '8px', specificity: [0, 1, 0], order: 2 }, { property: 'display', value: 'flex', specificity: [0, 1, 0], order: 3 }]], expect: { padding: '8px', display: 'flex' } },
    ],
    starter: 'export function computeStyles(decls) {\n  // your code here\n}\n',
    solution: R`
      ${BEATS}
      export function computeStyles(decls) {
        const best = {};
        for (const d of decls) {
          const cur = best[d.property];
          if (!cur || beats(d, cur)) best[d.property] = d;
        }
        const out = {};
        for (const [prop, d] of Object.entries(best)) out[prop] = d.value;
        return out;
      }`,
    hints: ['Keep the current best declaration per property in an object.', 'Map the winners to their values at the end.'],
    explanation: 'The cascade runs independently for each property, so grouping by property and keeping a running winner is enough. Storing whole declarations until the end lets every comparison see importance, specificity, and order, not just the value.',
    skills: ['css-layout', 'data-transformation'],
  }),
  fnEx({
    slug: 'matches-compound',
    title: 'Does the selector match?',
    prompt: `Before the cascade can run, the browser must know which rules match. Export \`matchesCompound(selector, el)\` for a **compound** selector (no combinators) made of a type, \`*\`, \`#id\`, and \`.class\` parts. \`el\` is \`{ tag, id, classes }\`. Return \`true\` only if every part matches.`,
    fn: 'matchesCompound',
    cases: [
      { args: ['p', { tag: 'p', id: 'intro', classes: ['note', 'wide'] }], expect: true },
      { args: ['p.note', { tag: 'p', id: 'intro', classes: ['note', 'wide'] }], expect: true },
      { args: ['p.note.hidden', { tag: 'p', id: 'intro', classes: ['note', 'wide'] }], expect: false },
      { args: ['#intro.wide', { tag: 'p', id: 'intro', classes: ['note', 'wide'] }], expect: true },
      { args: ['div.note', { tag: 'p', id: 'intro', classes: ['note', 'wide'] }], expect: false },
      { args: ['*', { tag: 'p', id: 'intro', classes: [] }], expect: true },
      { args: ['.note#other', { tag: 'p', id: 'intro', classes: ['note'] }], expect: false },
      { args: ['*.wide', { tag: 'section', id: '', classes: ['wide'] }], expect: true },
    ],
    starter: 'export function matchesCompound(selector, el) {\n  // your code here\n}\n',
    solution: R`
      export function matchesCompound(selector, el) {
        const parts = selector.match(/#[\w-]+|\.[\w-]+|\*|[a-zA-Z][\w-]*/g) || [];
        return parts.every((p) => {
          if (p === '*') return true;
          if (p[0] === '#') return el.id === p.slice(1);
          if (p[0] === '.') return el.classes.includes(p.slice(1));
          return el.tag === p.toLowerCase();
        });
      }`,
    hints: ['Split the compound selector into its simple parts.', 'Use `every`: one failing part means no match.'],
    explanation: 'A compound selector is an AND of its parts: `p.note.hidden` requires the tag and both classes. Splitting into parts and checking each with `every` captures that directly. Browsers actually match selectors right to left, starting from the element, which is why a final compound like this is checked first.',
    skills: ['css-layout'],
  }),
  spotEx({
    slug: 'spot-inherited-margin',
    title: 'Margins leaking into children',
    prompt: 'In this style resolver, a `<p>` with no margin of its own ends up with its parent\'s `24px` margin. Its color, correctly, comes from the parent. Click the buggy line.',
    code: R`
      const INHERITED = ['color', 'font-size', 'margin', 'line-height'];
      function computed(prop, declared, parentValue, initialValue) {
        if (declared !== undefined) return declared;
        return INHERITED.includes(prop) ? parentValue : initialValue;
      }`,
    bugLines: [1],
    hints: ['Which of these four properties does not inherit in CSS?'],
    explanation: 'The logic on line 4 is right; the data on line 1 is wrong. `margin` is not an inherited property, so listing it makes every child copy its parent\'s margin. Removing it makes undeclared margins fall back to the initial value, 0.',
    skills: ['css-layout', 'debugging'],
  }),
  fnEx({
    slug: 'inherit-styles',
    title: 'Inheritance and keywords',
    prompt: `Export \`inheritStyles(parent, declared, initial)\`.

- \`initial\` maps every property to its initial value; compute exactly those properties.
- \`parent\` is the parent's computed style, or \`null\` for the root (treat the root's parent values as the initial values).
- These properties inherit: \`color\`, \`font-size\`, \`font-family\`, \`line-height\`, \`visibility\`, \`text-align\`. All others do not.
- A declared value of \`'inherit'\` takes the parent value, \`'initial'\` takes the initial value, and \`'unset'\` (or no declaration) inherits for inherited properties and uses the initial value otherwise.`,
    fn: 'inheritStyles',
    cases: [
      { args: [{ color: 'navy', 'font-size': '20px', margin: '8px', border: '1px solid' }, {}, INITIAL], expect: { color: 'navy', 'font-size': '20px', margin: '0', border: 'none' } },
      { args: [{ color: 'navy', 'font-size': '20px', margin: '8px', border: '1px solid' }, { color: 'red', margin: 'inherit' }, INITIAL], expect: { color: 'red', 'font-size': '20px', margin: '8px', border: 'none' } },
      { args: [{ color: 'navy', 'font-size': '20px', margin: '8px', border: '1px solid' }, { 'font-size': 'initial', border: 'unset', color: 'unset' }, INITIAL], expect: { color: 'navy', 'font-size': '16px', margin: '0', border: 'none' } },
      { args: [null, { color: 'inherit', margin: '4px' }, INITIAL], expect: { color: 'black', 'font-size': '16px', margin: '4px', border: 'none' } },
    ],
    starter: 'export function inheritStyles(parent, declared, initial) {\n  // your code here\n}\n',
    solution: R`
      ${INHERITED_SRC}
      export function inheritStyles(parent, declared, initial) {
        const out = {};
        for (const prop of Object.keys(initial)) {
          const fromParent = parent ? parent[prop] : initial[prop];
          let v = declared[prop];
          if (v === undefined || v === 'unset') v = INHERITED.includes(prop) ? 'inherit' : 'initial';
          if (v === 'inherit') out[prop] = fromParent;
          else if (v === 'initial') out[prop] = initial[prop];
          else out[prop] = v;
        }
        return out;
      }`,
    hints: ['First turn "no declaration" and `unset` into either `inherit` or `initial`.', 'Then handle the two keywords and fall through to the literal value.'],
    explanation: 'Rewriting the missing and `unset` cases into `inherit` or `initial` leaves only three cases to handle. That is exactly how the spec defines `unset`: it behaves like `inherit` on inherited properties and like `initial` on the rest. The root has no parent, so inheriting there yields the initial value.',
    skills: ['css-layout'],
  }),
  matchEx({
    slug: 'match-keywords',
    title: 'Global keywords',
    prompt: 'Match each CSS-wide keyword with what it does.',
    pairs: [
      ['`inherit`', "Take the parent's computed value"],
      ['`initial`', "Use the property's spec-defined starting value"],
      ['`unset`', 'Inherit if the property inherits, otherwise reset'],
      ['`revert`', "Roll back to the browser's default for that element"],
    ],
    hints: ['`initial` for `display` is `inline`, even on a `<div>`. One keyword avoids that surprise.'],
    explanation: '`inherit` and `initial` force one source. `unset` picks the natural one for the property. `revert` goes back to the browser stylesheet, which is why `display: revert` on a div gives `block` while `display: initial` gives `inline`.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'layer-winner',
    title: 'Cascade layers',
    prompt: `Export \`layerWinner(decls, layerOrder)\`. Each declaration is \`{ value, layer, important, specificity, order }\`, where \`layer\` is a name from \`layerOrder\` (declared first to last) or \`null\` for unlayered.

- Normal declarations: a later layer beats an earlier one, and unlayered beats every layer.
- \`!important\` declarations beat all normal ones, and among them the order **flips**: an earlier layer beats a later one, and unlayered is weakest.
- Within the same layer and importance, use specificity, then later \`order\`.`,
    fn: 'layerWinner',
    cases: [
      { args: [[{ value: 'a', layer: 'components', specificity: [1, 0, 0], order: 1 }, { value: 'b', layer: null, specificity: [0, 0, 1], order: 2 }], ['reset', 'base', 'components']], expect: 'b' },
      { args: [[{ value: 'a', layer: 'reset', specificity: [0, 1, 0], order: 2 }, { value: 'b', layer: 'base', specificity: [0, 0, 1], order: 1 }], ['reset', 'base', 'components']], expect: 'b' },
      { args: [[{ value: 'a', layer: 'reset', important: true, specificity: [0, 0, 1], order: 1 }, { value: 'b', layer: 'components', important: true, specificity: [1, 0, 0], order: 2 }, { value: 'c', layer: null, important: true, specificity: [1, 0, 0], order: 3 }], ['reset', 'base', 'components']], expect: 'a' },
      { args: [[{ value: 'x', layer: 'base', specificity: [0, 1, 0], order: 1 }, { value: 'y', layer: 'base', specificity: [0, 2, 0], order: 2 }, { value: 'z', layer: 'base', specificity: [0, 1, 0], order: 3 }], ['reset', 'base', 'components']], expect: 'y' },
      { args: [[{ value: 'n', layer: null, specificity: [1, 0, 0], order: 5 }, { value: 'i', layer: 'components', important: true, specificity: [0, 0, 1], order: 1 }], ['reset', 'base', 'components']], expect: 'i' },
    ],
    starter: 'export function layerWinner(decls, layerOrder) {\n  // your code here\n}\n',
    solution: R`
      ${CMP}
      export function layerWinner(decls, layerOrder) {
        const n = layerOrder.length;
        const rank = (d) => {
          const idx = d.layer === null ? n : layerOrder.indexOf(d.layer);
          if (!d.important) return idx;
          return 1000 + (d.layer === null ? 0 : n - idx);
        };
        let best = null;
        for (const d of decls) {
          if (!best) { best = d; continue; }
          const r = rank(d) - rank(best);
          const c = r !== 0 ? r : compare(d.specificity, best.specificity) || d.order - best.order;
          if (c > 0) best = d;
        }
        return best ? best.value : null;
      }`,
    hints: ['Turn importance plus layer into a single numeric rank, then fall back to specificity and order.', 'For normal declarations the rank can be the layer index, with unlayered getting the highest index.', 'For important ones, add a large constant and reverse the index.'],
    explanation: 'Folding importance and layer into one rank makes the comparison a simple chain. The flip for `!important` exists so that a low-level layer (like a reset) can protect a value that later layers cannot override. Specificity only breaks ties inside the same layer, which is why layers let you stop fighting specificity wars.',
    skills: ['css-layout'],
  }),
  fnEx({
    slug: 'resolve-tree',
    title: 'Challenge: compute styles for a tree',
    difficulty: 3,
    prompt: `Export \`resolveTree(tree, initial)\`. Each node is \`{ id, declared, children }\` where \`declared\` maps properties to values (possibly \`'inherit'\`, \`'initial'\`, or \`'unset'\`). \`initial\` maps every property to compute to its initial value.

Return an object mapping **every node id** to its computed style object. Inherited properties: \`color\`, \`font-size\`, \`font-family\`, \`line-height\`, \`visibility\`, \`text-align\`. The root's parent values are the initial values.`,
    fn: 'resolveTree',
    cases: [
      {
        args: [
          { id: 'html', declared: { color: '#222', 'font-size': '18px' }, children: [
            { id: 'nav', declared: { margin: '12px', color: 'white' }, children: [{ id: 'link', declared: { margin: 'inherit' }, children: [] }] },
            { id: 'main', declared: { 'font-size': 'initial', border: '1px solid' }, children: [{ id: 'p', declared: { border: 'inherit', color: 'unset' }, children: [] }] },
          ] },
          INITIAL,
        ],
        expect: {
          html: { color: '#222', 'font-size': '18px', margin: '0', border: 'none' },
          nav: { color: 'white', 'font-size': '18px', margin: '12px', border: 'none' },
          link: { color: 'white', 'font-size': '18px', margin: '12px', border: 'none' },
          main: { color: '#222', 'font-size': '16px', margin: '0', border: '1px solid' },
          p: { color: '#222', 'font-size': '16px', margin: '0', border: '1px solid' },
        },
      },
      { args: [{ id: 'root', declared: {}, children: [] }, INITIAL], expect: { root: { color: 'black', 'font-size': '16px', margin: '0', border: 'none' } } },
      {
        args: [
          { id: 'a', declared: { 'text-align': 'center', margin: '4px' }, children: [{ id: 'b', declared: { 'text-align': 'initial' }, children: [{ id: 'c', declared: {}, children: [] }] }] },
          { 'text-align': 'start', margin: '0' },
        ],
        expect: { a: { 'text-align': 'center', margin: '4px' }, b: { 'text-align': 'start', margin: '0' }, c: { 'text-align': 'start', margin: '0' } },
      },
    ],
    starter: 'export function resolveTree(tree, initial) {\n  // your code here\n}\n',
    solution: R`
      ${INHERITED_SRC}
      export function resolveTree(tree, initial) {
        const result = {};
        function visit(node, parent) {
          const style = {};
          for (const prop of Object.keys(initial)) {
            let v = node.declared[prop];
            if (v === undefined || v === 'unset') v = INHERITED.includes(prop) ? 'inherit' : 'initial';
            if (v === 'inherit') style[prop] = parent[prop];
            else if (v === 'initial') style[prop] = initial[prop];
            else style[prop] = v;
          }
          result[node.id] = style;
          for (const child of node.children) visit(child, style);
        }
        visit(tree, initial);
        return result;
      }`,
    hints: ['Compute a node\'s style, then pass that style down as the parent of its children.', 'Start the recursion with the initial values as the root\'s parent.', 'Reuse the keyword rules: missing and `unset` become `inherit` or `initial` depending on the property.'],
    explanation: 'Inheritance uses the parent\'s **computed** value, so styles must be computed top-down: a node is resolved before its children, then passed to them. Note how `link` inherits `margin` only because it says `inherit` explicitly, while `c` gets `start` because its parent reset `text-align` with `initial`. Passing the initial values as the root\'s parent removes the special case for the root.',
    skills: ['css-layout', 'recursion'],
  }),
  fnEx({
    slug: 'computed-color-chain',
    title: 'Follow a color down the tree',
    reviewOf: full('cascade-inheritance', 'resolve-tree'),
    prompt: `Export \`computedColor(chain)\`. \`chain\` lists the declared \`color\` of each element from the root down to a target element: a color string, \`null\` (nothing declared), \`'inherit'\`, \`'initial'\`, or \`'unset'\`. The initial color is \`'black'\`, and \`color\` is an inherited property. Return the target's computed color.`,
    fn: 'computedColor',
    cases: [
      { args: [[null, null]], expect: 'black' },
      { args: [['navy', null, null]], expect: 'navy' },
      { args: [['navy', 'red', 'inherit']], expect: 'red' },
      { args: [['navy', 'initial', null]], expect: 'black' },
      { args: [['navy', null, 'unset']], expect: 'navy' },
      { args: [['green', 'initial', 'purple']], expect: 'purple' },
    ],
    starter: 'export function computedColor(chain) {\n  // your code here\n}\n',
    solution: R`
      export function computedColor(chain) {
        let current = 'black';
        for (const declared of chain) {
          if (declared === null || declared === 'inherit' || declared === 'unset') continue;
          current = declared === 'initial' ? 'black' : declared;
        }
        return current;
      }`,
    hints: ['Walk from the root and carry the current computed color.', 'For an inherited property, nothing declared, `inherit`, and `unset` all keep the parent value.'],
    explanation: 'Because `color` inherits, three of the five cases simply keep the parent\'s value; only a real color or `initial` changes it. Carrying one value down the chain is the single-property version of resolving a whole tree.',
    skills: ['css-layout'],
  }),
]);

export default module_(M, 'Selectors, Specificity & the Cascade', [specificityLesson, cascadeLesson]);
