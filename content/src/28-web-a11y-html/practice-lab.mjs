import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for Semantic HTML, Forms & Accessibility: the whole course reviewed through the
// teaching-method formats (recall, Parsons, fill-in, spot-the-bug, matching, worked examples).
// HTML snippets here are markup to read and arrange; nothing is rendered.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about semantic HTML, escaping, forms, ARIA, or auditing. **Answer it in your head (or out loud) before you flip.**
Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got part of it wrong. The card comes back in your review queue soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Why is a placeholder not a substitute for a label?*

1. Commit to an answer first, for example "because it is grey".
2. Flip: the placeholder disappears as soon as the user types, it often fails contrast, and it is not reliably announced as the control's name. A visible \`<label>\` fixes all three.
3. "Because it is grey" names only one of the three problems, so press **Again**.

Accessibility cards often have an answer with two halves: *who* is harmed (a screen-reader user, a keyboard user, someone with low vision) and *what* the fix is. Practice saying both.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Remembering the fix without the reason. "Use a button" is easier to apply correctly when you also remember that a div is not focusable and ignores Enter and Space.
`, [
  flashcard({ slug: 'card-implicit-landmarks', front: 'Which landmark roles do `<nav>`, `<main>`, `<aside>`, and a top-level `<header>` and `<footer>` expose without any ARIA?', back: 'navigation, main, complementary, banner, and contentinfo.', explanation: 'Native elements carry implicit roles, so screen-reader users can jump between regions without any extra attributes.', skills: ['semantic-html'] }),
  flashcard({ slug: 'card-heading-levels', front: 'What should decide whether a heading is an `h2` or an `h4`?', back: 'Its place in the outline: an `h3` belongs under the nearest preceding `h2`. Font size is a CSS decision and has nothing to do with the level.', explanation: 'Screen-reader users navigate by the heading list. A jump from h2 to h4 suggests a missing section.', skills: ['semantic-html'] }),
  flashcard({ slug: 'card-one-main', front: 'How many visible `<main>` elements should a page have, and why?', back: 'Exactly one. "Skip to main content" links and landmark navigation need a single target. With none, the jump has nowhere to go. With several, it is ambiguous.', explanation: 'The main landmark is how keyboard and screen-reader users skip past repeated headers and navigation.', skills: ['semantic-html'] }),
  flashcard({ slug: 'card-label-navs', front: 'A page has two `<nav>` regions. What should you add, and why?', back: 'An `aria-label` on each, such as "Main" and "Footer". Otherwise the landmark list reads "navigation, navigation" and the user cannot tell them apart.', explanation: 'Landmarks of the same type need distinct names to be useful for navigation.', skills: ['semantic-html', 'aria'] }),
  flashcard({ slug: 'card-button-or-link', front: 'How do you decide between `<a href>` and `<button>`?', back: 'By what happens: if it **navigates** to a URL, use a link. If it **does something** on this page (open, delete, toggle), use `<button type="button">`. If it submits a form, use `<button type="submit">`.', explanation: 'Links activate on Enter and can open in a new tab. Buttons activate on Enter and Space. Users rely on those expectations.', skills: ['semantic-html'] }),
  flashcard({ slug: 'card-table-headers', front: 'How do you mark up a data table so a screen reader announces "Pro, Price, $12" for a cell?', back: 'Give it a `<caption>`, make the column headers `<th scope="col">`, and make the first cell of each row a `<th scope="row">`.', explanation: 'Header cells let the screen reader announce the row and column labels as the user moves between cells. Plain `td`s announce only the value.', skills: ['semantic-html'] }),
  flashcard({ slug: 'card-list-children', front: 'Which elements may be direct children of `<ul>` or `<ol>`?', back: 'Only `<li>` (plus script-supporting elements). Anything else breaks the "list, 4 items" announcement that tells a listener how much is coming.', explanation: 'Put other content inside the `li`s, not between them.', skills: ['semantic-html'] }),
  flashcard({ slug: 'card-escape-amp-first', front: 'In a chain of `.replace` calls that escapes HTML, why must `&` be replaced first?', back: 'Every other replacement introduces `&` characters. Replacing `&` last would turn `&lt;` into `&amp;lt;`, which shows up on screen as a literal "&lt;".', explanation: 'Double escaping is the visible symptom of getting the order wrong.', skills: ['html-escaping'] }),
  flashcard({ slug: 'card-escape-contexts', front: 'Which characters must be escaped in text content, and which in a quoted attribute value?', back: 'Text content: `&`, `<`, `>`. Quoted attribute value: those three plus `"` and `\'`.', explanation: 'Quotes are harmless in text but would close an attribute early. Escaping is always for one specific context.', skills: ['html-escaping', 'injection-defense'] }),
  flashcard({ slug: 'card-url-not-escaping', front: 'An `href` value is correctly attribute-escaped. Why can it still be dangerous?', back: 'A `javascript:` URL has no special characters to escape, so it stays inside the attribute and runs script when clicked. URLs need a **scheme allowlist** in addition to escaping.', explanation: 'Escaping stops data from breaking out of an attribute. It does nothing about data that is dangerous while staying inside one.', skills: ['injection-defense'] }),
  flashcard({ slug: 'card-url-normalize', front: 'Why does a check like `url.startsWith("javascript:")` fail?', back: 'Browsers ignore leading spaces, delete tabs and newlines anywhere, and compare schemes case-insensitively, so `" JaVa\\tScript:alert(1)"` is still `javascript:`. Normalize the same way, then allowlist `http`, `https`, `mailto` and relative URLs.', explanation: 'A blocklist has to predict every trick. An allowlist only has to name what is known to be safe.', skills: ['injection-defense'] }),
  flashcard({ slug: 'card-escape-default', front: 'What is the durable structural fix for forgetting to escape?', back: 'A template system that escapes **by default**, so the unsafe path needs an explicit, searchable marker such as React\'s `dangerouslySetInnerHTML` or a `{ __html }` object.', explanation: 'Making the safe path the easy path means a forgotten call produces escaped text, not an XSS hole.', skills: ['html-escaping', 'injection-defense'] }),
  flashcard({ slug: 'card-label-two-ways', front: 'What are the two correct ways to associate a `<label>` with an input?', back: 'Explicit: `<label for="email">` plus `<input id="email">`. Implicit: wrap the input inside the label element.', explanation: 'Either way, the screen reader announces the label as the control\'s name, and clicking the label focuses the control.', skills: ['accessible-forms'] }),
  flashcard({ slug: 'card-placeholder', front: 'Why is a placeholder not a substitute for a label?', back: 'It disappears when the user types, often fails contrast, and is not reliably announced as the control\'s name. Use a visible `<label>`.', explanation: 'Users who look away and back, or who rely on speech or screen readers, lose the hint exactly when they need it.', skills: ['accessible-forms'] }),
  flashcard({ slug: 'card-fieldset-legend', front: 'How should a group of radio buttons get its group name?', back: 'Wrap them in `<fieldset>` with a `<legend>` as its first child. The user then hears "Shipping speed, group. Express, radio button, 2 of 3".', explanation: 'A `<p>` above the radios looks like a heading but is never announced with them.', skills: ['accessible-forms', 'semantic-html'] }),
  flashcard({ slug: 'card-describedby-invalid', front: 'How do you connect a hint and an error message to a field, and when does the field get `aria-invalid="true"`?', back: '`aria-describedby="pw-hint pw-error"` lists both ids, separated by a space. `aria-invalid="true"` is added only after the value has failed validation, not on page load.', explanation: 'Described-by text is read after the name. Marking every empty field invalid before the user tries is noise.', skills: ['accessible-forms', 'aria'] }),
  flashcard({ slug: 'card-first-rule-aria', front: 'What is the first rule of ARIA, and what does `role="button"` on a `<div>` actually change?', back: 'Use a native element whenever one exists. `role="button"` only changes what assistive technology is told. The div is still not focusable and still ignores Enter and Space.', explanation: 'Native elements bring role, focus, keyboard behavior and state together. ARIA only supplies the announcement.', skills: ['aria'] }),
  flashcard({ slug: 'card-aria-hidden-focus', front: 'Why must `aria-hidden="true"` never contain focusable elements?', back: 'Keyboard users can still Tab into those elements, but the screen reader claims they do not exist, so focus lands on something silent.', explanation: 'To hide a background behind a modal, make it `inert` or remove its content from the tab order as well.', skills: ['aria'] }),
  flashcard({ slug: 'card-roving-tabindex', front: 'What is roving tabindex?', back: 'In a composite widget (toolbar, tabs, listbox), only the active item has `tabindex="0"`. All others have `tabindex="-1"`, and arrow keys move the active item. One Tab press enters or leaves the widget.', explanation: 'Without it, a keyboard user has to Tab through every item of every toolbar.', skills: ['aria'] }),
  flashcard({ slug: 'card-positive-tabindex', front: 'What does `tabindex="1"` on a button do, and why avoid it?', back: 'It moves the button ahead of every element with `tabindex="0"` or no tabindex, so the page\'s Tab order no longer follows the visual order.', explanation: 'Use `0` to make something focusable in document order and `-1` for focus from script only.', skills: ['aria'] }),
  flashcard({ slug: 'card-live-regions', front: 'When do you use `role="status"` and when `role="alert"`?', back: '`status` (polite) for routine updates such as "Draft saved", announced when the user is idle. `alert` (assertive) only for urgent errors, because it interrupts.', explanation: 'Also add the region to the page before its content changes. Many screen readers only announce changes to a region that already exists.', skills: ['aria'] }),
  flashcard({ slug: 'card-empty-alt', front: 'What `alt` should a purely decorative image have, and why must a linter allow it?', back: '`alt=""`, which tells screen readers to skip the image. A rule that flagged it would push developers to write noise like "divider".', explanation: 'Only a missing `alt` attribute is an error. An empty one is a deliberate decision.', skills: ['a11y-audit'] }),
  flashcard({ slug: 'card-contrast-formula', front: 'What is the WCAG contrast ratio formula, and what do normal and large text need for AA?', back: '`(L_lighter + 0.05) / (L_darker + 0.05)` using relative luminance. Normal text needs 4.5:1 and large text 3:1 for AA (7:1 and 4.5:1 for AAA).', explanation: 'Large text means at least 24px, or at least 18.66px bold. The ratio runs from 1:1 to 21:1.', skills: ['a11y-audit'] }),
  flashcard({ slug: 'card-no-round-up', front: 'Grey `#777` on white has a contrast ratio of 4.478. Does it pass AA for normal text?', back: 'No. Never round a ratio up before comparing. 4.478 is below 4.5, so it fails. `#767676` (4.54) is the lightest grey that passes on white.', explanation: 'Rounding to one decimal would report 4.5 and hide a real failure.', skills: ['a11y-audit'] }),
  flashcard({ slug: 'card-shell-holes', front: 'How can a page that greets the user by name still be cached at a CDN?', back: 'Cache a public **shell** that is the same for everyone, and fill per-user **holes** (the name, the cart count) at request time, escaped. Otherwise mark the page `private`.', explanation: 'A personalized page cached publicly shows one user\'s name to the next visitor.', skills: ['caching', 'system-design'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order.
It isolates **structure**: what must happen first, what belongs inside a block, and which element contains which. In this course, some problems are JavaScript over element trees and some are plain HTML markup. For markup, the nesting of opening and closing tags is your main clue.

Some problems include **distractors**: plausible lines that do not belong. Here a distractor is usually an accessibility mistake from the course, such as a placeholder used as a label or an alt check that rejects decorative images. Leave them out.

### Worked example

Goal: a labelled email field. Scrambled:

\`\`\`html
  <input id="email" name="email" type="email">
<div>
</div>
  <label for="email">Email</label>
  <input name="email" type="email" placeholder="Email">
\`\`\`

Reasoning: the \`div\` opens first and closes last. Inside, the label comes before the control it names. Two inputs are offered: the one with \`id="email"\` is the one the label's \`for\` points to. The placeholder version has no id, so no label can point to it. It is the distractor.

### Common mistakes

- Ignoring indentation. Deeper lines live inside the element or block above them.
- Matching a closing tag to the wrong opening tag. Count them as you go.
- Picking a line because it looks complete. Check every attribute against the prompt.
`, [
  parsonsEx({
    slug: 'parsons-heading-levels', title: 'Collect heading levels',
    prompt: 'Arrange the lines into `headingLevels(node, out = [])`, which returns the level of every `h1` to `h6` in document order. Nodes are `{ tag, attrs, children }` or text strings.',
    lines: ['function headingLevels(node, out = []) {', '  if (typeof node === "string") return out;', '  const m = /^h([1-6])$/.exec(node.tag);', '  if (m) out.push(Number(m[1]));', '  for (const child of node.children) headingLevels(child, out);', '  return out;', '}'],
    hints: ['A text node has no `children`, so what must happen before the loop?', 'Record this node\'s heading before descending, so the result stays in document order.'],
    explanation: 'Text nodes return early because they have no tag or children. The element\'s own level is recorded before recursing into its children, which keeps the levels in document order, the same order as a screen reader\'s heading list.',
    skills: ['semantic-html', 'recursion'],
  }),
  parsonsEx({
    slug: 'parsons-data-table', title: 'An accessible data table',
    prompt: 'Arrange the markup into a table captioned "Opening hours", with column headers Day and Hours, and one body row where "Mon" labels the row.',
    lines: ['<table>', '  <caption>Opening hours</caption>', '  <thead>', '    <tr><th scope="col">Day</th><th scope="col">Hours</th></tr>', '  </thead>', '  <tbody>', '    <tr><th scope="row">Mon</th><td>9 to 5</td></tr>', '  </tbody>', '</table>'],
    distractors: ['    <tr><td>Mon</td><td>9 to 5</td></tr>'],
    hints: ['The caption must be the first child of the table.', 'Which body row lets "Mon" label the row?'],
    explanation: 'The caption names the table, `thead` holds the column headers, and the body row starts with `th scope="row"`, so moving to "9 to 5" announces "Mon, Hours, 9 to 5". The distractor uses a plain `td`, which would announce only the value.',
    skills: ['semantic-html'],
  }),
  parsonsEx({
    slug: 'parsons-radio-group', title: 'A named radio group', difficulty: 1,
    prompt: 'Arrange the markup into a radio group named "Shipping speed" with the options Standard, then Express, so a screen reader announces the group name with each radio.',
    lines: ['<fieldset>', '  <legend>Shipping speed</legend>', '  <label><input type="radio" name="speed" value="standard"> Standard</label>', '  <label><input type="radio" name="speed" value="express"> Express</label>', '</fieldset>'],
    distractors: ['  <p>Shipping speed</p>'],
    hints: ['Which element gives a fieldset its name?'],
    explanation: 'The `legend` must be the first child of the `fieldset`, and it becomes the group\'s accessible name. A `<p>` looks the same on screen but is never announced with the radios.',
    skills: ['accessible-forms', 'semantic-html'],
  }),
  parsonsEx({
    slug: 'parsons-escape-attr', title: 'Escape an attribute value',
    prompt: 'Arrange the lines into `escapeAttr`, replacing every `&`, `<`, `>`, `"` and `\'`, in that order.',
    lines: ['const escapeAttr = (s) => s', '  .replace(/&/g, "&amp;")', '  .replace(/</g, "&lt;")', '  .replace(/>/g, "&gt;")', '  .replace(/"/g, "&quot;")', '  .replace(/\'/g, "&#39;");'],
    distractors: ['  .replace("<", "&lt;")'],
    hints: ['A string pattern in `replace` only replaces the first match.', 'Why must `&` come first?'],
    explanation: '`&` comes first because the later replacements introduce ampersands, and escaping them again would double-escape. Every pattern uses the `/g` flag. The distractor uses a string pattern, which would escape only the first `<`.',
    skills: ['html-escaping'],
  }),
  parsonsEx({
    slug: 'parsons-url-scheme', title: 'Read the effective scheme',
    prompt: 'Arrange the lines into `urlScheme(url)`: normalize like a browser (remove tabs, newlines and carriage returns, then trim), read the scheme, and return it in lowercase, or `null` for a relative URL.',
    lines: ['function urlScheme(url) {', '  const s = url.replace(/[\\t\\n\\r]/g, "").trim();', '  const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(s);', '  return m ? m[1].toLowerCase() : null;', '}'],
    distractors: ['  return m ? m[1] : null;'],
    hints: ['Browsers treat `JaVaScRiPt:` the same as `javascript:`.'],
    explanation: 'Normalizing first makes the check see what the browser sees, and the anchored pattern reads a real scheme only. Lowercasing makes the allowlist comparison case-insensitive. The distractor keeps the original case, so a valid `HTTPS://example.com` link would fail the allowlist, and every later check would depend on how the scheme happened to be typed.',
    skills: ['injection-defense'],
  }),
  parsonsEx({
    slug: 'parsons-is-safe-url', title: 'Allowlist URL schemes', difficulty: 1,
    prompt: 'Arrange the lines into `isSafeUrl(url)` using `urlScheme` from the previous problem: relative URLs are safe, and otherwise only `http`, `https` and `mailto` are allowed.',
    lines: ['function isSafeUrl(url) {', '  const scheme = urlScheme(url);', '  if (scheme === null) return true;', '  return ["http", "https", "mailto"].includes(scheme);', '}'],
    distractors: ['  return !url.startsWith("javascript:");'],
    hints: ['An allowlist names what is safe. A blocklist tries to name what is dangerous.'],
    explanation: 'The scheme is computed once, relative URLs pass, and everything else must be on the allowlist. The distractor is a blocklist, which `" JaVaScript:"`, a tab inside the scheme, or `data:` would all get past.',
    skills: ['injection-defense'],
  }),
  parsonsEx({
    slug: 'parsons-labelled-field', title: 'A labelled field with a hint',
    prompt: 'Arrange the markup into a required email field: the label first, then the input, then a hint paragraph that the input points to with `aria-describedby`.',
    lines: ['<div>', '  <label for="email">Email</label>', '  <input id="email" name="email" type="email" required aria-describedby="email-hint">', '  <p id="email-hint">Use your work address.</p>', '</div>'],
    distractors: ['  <input name="email" type="email" placeholder="Email">'],
    hints: ['A label\'s `for` must match an `id`.'],
    explanation: 'The label\'s `for="email"` matches the input\'s `id`, which gives the input its name. `aria-describedby` points at the hint\'s id, so the hint is read after the name. The distractor has no id and relies on a placeholder, so it would have no reliable accessible name.',
    skills: ['accessible-forms'],
  }),
  parsonsEx({
    slug: 'parsons-described-by', title: 'Build an aria-describedby value',
    prompt: 'Arrange the lines into `describedBy(field, error)`: list the hint id (`<id>-hint`) when the field has a hint, then the error id (`<id>-error`) when there is an error. Return the ids separated by spaces, or `undefined` when there are none.',
    lines: ['function describedBy(field, error) {', '  const ids = [];', '  if (field.hint) ids.push(field.id + "-hint");', '  if (error) ids.push(field.id + "-error");', '  return ids.length ? ids.join(" ") : undefined;', '}'],
    distractors: ['  return ids.join(",");'],
    hints: ['How does `aria-describedby` separate multiple ids?'],
    explanation: 'Ids are collected in a fixed order (hint, then error) so the matching elements can be generated from the same rule. `aria-describedby` is a space-separated list. The comma version would be one id, `"pw-hint,pw-error"`, that matches nothing.',
    skills: ['accessible-forms', 'aria'],
  }),
  parsonsEx({
    slug: 'parsons-validate-field', title: 'Validate one field',
    prompt: 'Arrange the lines into `validateField(field, value)`. A required field that is blank after trimming gives `"<label> is required"`. An optional blank field is valid. An email field without `@` gives `"<label> must be an email address"`. Otherwise return `null`.',
    lines: ['function validateField(field, value) {', '  const v = value.trim();', '  if (field.required && v === "") return field.label + " is required";', '  if (v === "") return null;', '  if (field.type === "email" && !v.includes("@")) return field.label + " must be an email address";', '  return null;', '}'],
    hints: ['An optional email field left blank must not get the email error.', 'The required check must run before blank fields are accepted.'],
    explanation: 'The required check runs first, then any other blank field is accepted, and only non-empty values reach the format check. Swapping the middle checks would let a required field pass blank, or flag an empty optional email as invalid. Each message names the field and says what to fix.',
    skills: ['accessible-forms', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-disclosure', title: 'A disclosure widget', difficulty: 1,
    prompt: 'Arrange the markup into a collapsed disclosure: a native button that reports its state and names the panel it controls, followed by the hidden panel.',
    lines: ['<button type="button" aria-expanded="false" aria-controls="faq-1">', '  Shipping', '</button>', '<div id="faq-1" hidden>', '  We ship within 2 days.', '</div>'],
    distractors: ['<div role="button" aria-expanded="false" aria-controls="faq-1">'],
    hints: ['Which element is focusable and handles Enter and Space without extra code?'],
    explanation: 'A native `<button>` is focusable and keyboard-operable, and `aria-expanded` reports the state the panel is in. `aria-controls` points at the panel id. The `div role="button"` distractor would be announced as a button but could not be reached or activated with the keyboard.',
    skills: ['aria', 'semantic-html'],
  }),
  parsonsEx({
    slug: 'parsons-roving-tabindex', title: 'Roving tabindex values', difficulty: 1,
    prompt: 'Arrange the lines into `rovingTabindex(count, active)`, returning `"0"` for the active item and `"-1"` for every other item.',
    lines: ['function rovingTabindex(count, active) {', '  const out = [];', '  for (let i = 0; i < count; i++) {', '    out.push(i === active ? "0" : "-1");', '  }', '  return out;', '}'],
    distractors: ['    out.push("0");'],
    hints: ['How many items of a composite widget should be in the tab order?'],
    explanation: 'Only the active item gets `"0"`, so one Tab press enters the widget and the next leaves it. The distractor puts every item in the tab order, which forces keyboard users to Tab through all of them.',
    skills: ['aria'],
  }),
  parsonsEx({
    slug: 'parsons-next-enabled', title: 'Skip disabled items',
    prompt: 'Arrange the lines into `nextEnabled(disabled, current)`: move forward to the next item that is not disabled, wrapping around. If every other item is disabled, stay on `current`.',
    lines: ['function nextEnabled(disabled, current) {', '  const n = disabled.length;', '  for (let step = 1; step <= n; step++) {', '    const i = (current + step) % n;', '    if (!disabled[i]) return i;', '  }', '  return current;', '}'],
    distractors: ['    const i = current + step;'],
    hints: ['After the last item, focus should wrap to the first.'],
    explanation: 'Each step looks one item further, and `% n` wraps past the end back to index 0. The loop tries at most `n` positions, so it always ends. The distractor never wraps and reads past the end of the array.',
    skills: ['aria'],
  }),
  parsonsEx({
    slug: 'parsons-missing-alt', title: 'The missing-alt rule',
    prompt: 'Arrange the lines into `missingAlt(tree)`, which returns the `src` of every `img` with no `alt` attribute at all. `alt=""` is correct for decorative images and must not be reported.',
    lines: ['function missingAlt(tree) {', '  const out = [];', '  (function walk(n) {', '    if (typeof n === "string") return;', '    if (n.tag === "img" && n.attrs.alt === undefined) out.push(n.attrs.src);', '    n.children.forEach(walk);', '  })(tree);', '  return out;', '}'],
    distractors: ['    if (n.tag === "img" && !n.attrs.alt) out.push(n.attrs.src);'],
    hints: ['Is `""` falsy?'],
    explanation: 'The rule fires only when `alt` is absent (`undefined`). The distractor uses `!n.attrs.alt`, which is also true for `""`, so it would flag every correctly marked decorative image.',
    skills: ['a11y-audit', 'recursion'],
  }),
  parsonsEx({
    slug: 'parsons-wcag-level', title: 'Map a ratio to a WCAG level',
    prompt: 'Arrange the lines into `wcagLevel(ratio, large)`. Normal text: 7 or more is AAA, 4.5 or more is AA. Large text: 4.5 or more is AAA, 3 or more is AA. Anything lower is `"fail"`. Never round.',
    lines: ['function wcagLevel(ratio, large) {', '  const [aaa, aa] = large ? [4.5, 3] : [7, 4.5];', '  if (ratio >= aaa) return "AAA";', '  if (ratio >= aa) return "AA";', '  return "fail";', '}'],
    distractors: ['  if (Math.round(ratio * 10) / 10 >= aa) return "AA";'],
    hints: ['Check the stricter level first.', 'What would rounding do to 4.478?'],
    explanation: 'The thresholds depend on text size, so they are chosen first. AAA is checked before AA because every AAA ratio also passes AA. The distractor rounds 4.478 to 4.5 and reports a pass for a color pair that fails.',
    skills: ['a11y-audit'],
  }),
  parsonsEx({
    slug: 'parsons-gate-audit', title: 'A regression gate',
    prompt: 'Arrange the lines into `gateAudit(baseline, current)`. Both map a rule to an issue count, and a missing rule counts as 0. A rule regresses when its current count is above its baseline. Pass only when nothing regressed.',
    lines: ['function gateAudit(baseline, current) {', '  const regressions = [];', '  for (const rule of Object.keys(current)) {', '    if ((current[rule] ?? 0) > (baseline[rule] ?? 0)) regressions.push(rule);', '  }', '  return { pass: regressions.length === 0, regressions };', '}'],
    hints: ['Compare each rule against its own baseline, not against zero.'],
    explanation: 'Each rule is compared with its baseline count, so existing issues do not fail the build but new ones do. That is what keeps a CI gate switched on: teams can pay down old issues gradually while regressions are blocked.',
    skills: ['a11y-audit', 'system-design'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show nearly finished markup or code with a few blanks. They sit between reading and writing: you focus on the one decision each blank represents. In this course a blank is often an attribute name, such as \`for\`, \`scope\` or \`aria-describedby\`. Those small words are exactly what decides whether assistive technology gets the right information.

Type exactly what belongs in each blank. Extra spaces don't matter, and code blanks are case-sensitive. The last few exercises are vocabulary blanks, where you type one plain word.

### Worked example

\`\`\`html
<label ___="email">Email</label>
<input ___="email" type="email">
\`\`\`

The label must point at the input, and the input must be identified by the same value. A label points with \`for\`, and the value it matches is the input's \`id\`, so the blanks are \`for\` and \`id\`. A common wrong answer for the second blank is \`name\`: \`name\` is what the form submits, and a label can never point at it.

### Common mistakes

- Typing the value instead of the attribute name, or the other way around.
- Writing ARIA attribute names without the \`aria-\` prefix where the template does not supply it.
- Forgetting the quotes rule from escaping: an attribute value always sits inside quotes.
`, [
  fillEx({
    slug: 'fill-label-navs', title: 'Name two navigation regions', difficulty: 1,
    prompt: 'Complete the markup so the two navigation landmarks have distinct names, and the main content sits in the main landmark.',
    template: '<nav aria-___="Main">...</nav>\n<___>\n  <h1>Orders</h1>\n</main>\n<nav aria-___="Footer">...</nav>',
    blanks: [['label'], ['main'], ['label']],
    hints: ['Which ARIA attribute gives an element a name directly?'],
    explanation: '`aria-label` names each navigation region, so the landmark list reads "Main navigation" and "Footer navigation" instead of two identical entries. The `<main>` element is the main landmark that skip links jump to.',
    skills: ['semantic-html', 'aria'],
  }),
  fillEx({
    slug: 'fill-table-scope', title: 'Table headers',
    prompt: 'Complete the table so it has a title, and so each header labels its column or its row.',
    template: '<table>\n  <___>Plans</caption>\n  <tr><th ___="col">Plan</th><th scope="col">Price</th></tr>\n  <tr><th scope="___">Pro</th><td>$12</td></tr>\n</table>',
    blanks: [['caption'], ['scope'], ['row']],
    hints: ['The closing tag tells you the first element.', 'The first cell of the body row labels the whole row.'],
    explanation: 'The caption names the table. `scope="col"` makes a header label its column, and `scope="row"` makes "Pro" label its row, so the price cell is announced as "Pro, Price, $12".',
    skills: ['semantic-html'],
  }),
  fillEx({
    slug: 'fill-button-link', title: 'Button or link', difficulty: 1,
    prompt: 'The first control opens a dialog on this page. The second takes the user to another page. Complete both.',
    template: '<button type="___" onclick="openDialog()">Edit</button>\n<a ___="/users/7">View profile</a>',
    blanks: [['button'], ['href']],
    hints: ['Inside a form, a button without a type submits the form.'],
    explanation: 'An action on the page is a `<button type="button">`, and the explicit type stops it from submitting a surrounding form. Navigation is a link with a real `href`, which also works without JavaScript and can open in a new tab.',
    skills: ['semantic-html'],
  }),
  fillEx({
    slug: 'fill-escape-text', title: 'Escape text content',
    prompt: 'Complete `escapeText` so `&`, `<` and `>` become entities, in the safe order.',
    template: 'const escapeText = (s) => s\n  .replace(/&/g, "___")\n  .replace(/</g, "___")\n  .replace(/>/g, "&gt;");',
    blanks: [['&amp;'], ['&lt;']],
    hints: ['Each entity starts with `&` and ends with `;`.'],
    explanation: '`&amp;` and `&lt;` are the entities for `&` and `<`. The ampersand is replaced first so the entities introduced afterwards are not escaped a second time.',
    skills: ['html-escaping'],
  }),
  fillEx({
    slug: 'fill-escape-quotes', title: 'Escape quotes for attributes',
    prompt: 'Complete the last two replacements of `escapeAttr`, which also make values safe inside quoted attributes.',
    template: '  .replace(/"/g, "___")\n  .replace(/\'/___, "&#39;");',
    blanks: [['&quot;', '&#34;'], ['g']],
    hints: ['Without one flag, `replace` changes only the first match.'],
    explanation: '`&quot;` keeps a double quote from closing the attribute early. The `g` flag replaces every occurrence. Without it, only the first single quote would be escaped.',
    skills: ['html-escaping', 'injection-defense'],
  }),
  fillEx({
    slug: 'fill-url-normalize', title: 'Normalize before checking',
    prompt: 'Complete `urlScheme` so it trims the URL after removing tabs and newlines, and compares schemes case-insensitively.',
    template: 'const s = url.replace(/[\\t\\n\\r]/g, "").___();\nconst m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(s);\nreturn m ? m[1].___() : null;',
    blanks: [['trim'], ['toLowerCase']],
    hints: ['Browsers ignore leading spaces and treat schemes case-insensitively.'],
    explanation: '`trim` removes the leading and trailing spaces a browser would ignore, and `toLowerCase` makes `JaVaScript` and `javascript` identical. The check then sees the same scheme the browser will act on.',
    skills: ['injection-defense'],
  }),
  fillEx({
    slug: 'fill-scheme-allowlist', title: 'The allowlist',
    prompt: 'Complete `isSafeUrl`: relative URLs (no scheme) are allowed, and otherwise only web links and email links.',
    template: 'const scheme = urlScheme(url);\nif (scheme === ___) return true;\nreturn ["http", "https", "___"].includes(scheme);',
    blanks: [['null'], ['mailto']],
    hints: ['What does `urlScheme` return for `/profile/7`?'],
    explanation: '`urlScheme` returns `null` for relative URLs, which stay on the same site and are safe. `mailto` completes the allowlist of schemes that cannot run script.',
    skills: ['injection-defense'],
  }),
  fillEx({
    slug: 'fill-label-for-id', title: 'Connect a label', difficulty: 1,
    prompt: 'Complete the markup so the label names the input.',
    template: '<label ___="email">Email</label>\n<input ___="email" name="email" type="email">',
    blanks: [['for'], ['id']],
    hints: ['The label points at the input\'s identity, not at the name it submits.'],
    explanation: 'The label\'s `for` must match the input\'s `id`. Then the screen reader announces "Email, edit text", and clicking the label focuses the field.',
    skills: ['accessible-forms'],
  }),
  fillEx({
    slug: 'fill-fieldset-legend', title: 'Name a radio group',
    prompt: 'Complete the markup so the group name is announced with each radio button.',
    template: '<___>\n  <___>Contact preference</legend>\n  <label><input type="radio" name="contact" value="email"> Email</label>\n  <label><input type="radio" name="contact" value="phone"> Phone</label>\n</fieldset>',
    blanks: [['fieldset'], ['legend']],
    hints: ['The closing tags give both answers away.'],
    explanation: 'A `fieldset` groups the radios, and its first child `legend` names the group. A screen reader then says "Contact preference, group" before reading each option.',
    skills: ['accessible-forms', 'semantic-html'],
  }),
  fillEx({
    slug: 'fill-error-wiring', title: 'Wire a failed field',
    prompt: 'The password failed validation. Complete the input so the hint and the error are both read after its name, and so it is announced as invalid.',
    template: '<input id="pw" type="password" aria-___="pw-hint pw-error" aria-invalid="___">\n<p id="pw-hint">At least 12 characters.</p>\n<p id="pw-error">Password is too short.</p>',
    blanks: [['describedby'], ['true']],
    hints: ['One attribute takes a space-separated list of ids.', 'ARIA states are strings.'],
    explanation: '`aria-describedby` lists both ids, so the hint and the error are read after the name. `aria-invalid="true"` tells the user this field currently fails, and it is added only after validation has run.',
    skills: ['accessible-forms', 'aria'],
  }),
  fillEx({
    slug: 'fill-toggle-button', title: 'A toggle button',
    prompt: 'Complete the bold-formatting control so a screen reader announces "Bold, toggle button, not pressed".',
    template: '<___ type="button" aria-___="false">Bold</button>',
    blanks: [['button'], ['pressed']],
    hints: ['A native element first, then the state attribute for toggles.'],
    explanation: 'A native `<button>` brings focus and keyboard support for free. `aria-pressed` turns it into a toggle button, and its value must be updated together with the formatting state.',
    skills: ['aria'],
  }),
  fillEx({
    slug: 'fill-disclosure-state', title: 'Flip the expanded state',
    prompt: 'Complete `toggleDisclosure` so `open` is the opposite of the current state, and the new attribute is a string.',
    template: 'const open = button.attrs["aria-expanded"] ___ "true";\nconst newButton = { ...button, attrs: { ...button.attrs, "aria-expanded": ___(open) } };',
    blanks: [['!==', '!='], ['String']],
    hints: ['ARIA attribute values are strings, never booleans.'],
    explanation: 'Comparing with `!== "true"` treats `"false"` and a missing attribute as closed, so the toggle opens them. `String(open)` writes `"true"` or `"false"`, the only valid values.',
    skills: ['aria', 'immutability'],
  }),
  fillEx({
    slug: 'fill-arrow-wrap', title: 'Arrow keys that wrap',
    prompt: 'Complete `nextIndex` so ArrowLeft on the first item goes to the last one, and End jumps to the last item.',
    template: 'case "ArrowLeft": return (current - 1 ___ count) % count;\ncase "Home": return 0;\ncase "End": return count ___ 1;',
    blanks: [['+'], ['-']],
    hints: ['In JavaScript, `-1 % 3` is `-1`.'],
    explanation: 'Adding `count` before the modulo keeps the result non-negative, so 0 moves to `count - 1`. End jumps straight to the last index, `count - 1`.',
    skills: ['aria'],
  }),
  fillEx({
    slug: 'fill-live-region', title: 'Choose live regions',
    prompt: 'Complete the two regions: the first announces routine updates politely, and the second interrupts for urgent errors.',
    template: '<div role="___">Draft saved</div>\n<div role="___">Payment failed: card declined</div>',
    blanks: [['status'], ['alert']],
    hints: ['One role is polite and the other is assertive.'],
    explanation: '`role="status"` is a polite live region, read when the user is idle. `role="alert"` is assertive and interrupts, so it is reserved for urgent errors like a failed payment.',
    skills: ['aria'],
  }),
  fillEx({
    slug: 'fill-alt-rule', title: 'Missing, not empty',
    prompt: 'Complete the rule so it reports images with no `alt` attribute, but allows `alt=""`.',
    template: 'if (n.tag === "img" && n.attrs.alt ___ ___) out.push(n.attrs.src);',
    blanks: [['===', '=='], ['undefined']],
    hints: ['An empty string is falsy, so `!n.attrs.alt` would be wrong.'],
    explanation: 'Comparing to `undefined` matches only a missing attribute. `alt=""` is the correct markup for a decorative image, so a rule that flagged it would push people to add noise.',
    skills: ['a11y-audit'],
  }),
  fillEx({
    slug: 'fill-contrast', title: 'Contrast ratio and threshold',
    prompt: 'Complete the contrast ratio formula and the AA threshold for normal text.',
    template: 'const ratio = (lighter + ___) / (darker + 0.05);\nconst passesAA = ratio >= ___;',
    blanks: [['0.05'], ['4.5']],
    hints: ['The same constant is added on both sides of the fraction.'],
    explanation: 'WCAG adds 0.05 to both luminances, which keeps the ratio finite for black and caps it at 21:1. Normal text needs at least 4.5:1 for AA, compared without rounding.',
    skills: ['a11y-audit'],
  }),
  fillEx({
    slug: 'fill-vocab-structure', title: 'Structure vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Regions such as navigation and main are called ___. Heading levels describe nesting, not font ___. The element that gives a data table its title is the ___.',
    blanks: [['landmarks'], ['size'], ['caption']],
    hints: ['These terms come from the Semantic Structure module.'],
    explanation: 'Screen-reader users jump between landmarks and headings. Levels form an outline regardless of how big they look, and a caption names a table the way a heading names a section.',
    skills: ['semantic-html'],
  }),
  fillEx({
    slug: 'fill-vocab-escaping', title: 'Escaping vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'When untrusted data becomes running script in a page, that is cross-site ___. A list of known-good URL schemes is an ___, which is safer than a blocklist. Safe template systems escape values by ___.',
    blanks: [['scripting'], ['allowlist', 'whitelist'], ['default']],
    hints: ['These terms come from the Escaping and Safe Rendering module.'],
    explanation: 'XSS is what escaping prevents. Allowlists only name what is known to be safe, so tricks like mixed case or tabs cannot sneak past them. Escape-by-default makes forgetting harmless.',
    skills: ['injection-defense'],
  }),
  fillEx({
    slug: 'fill-vocab-aria', title: 'Forms and ARIA vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'The words a screen reader announces for a control are its accessible ___. Keeping only one item of a toolbar in the tab order is called roving ___. An area that announces changes without moving focus is a live ___.',
    blanks: [['name'], ['tabindex'], ['region']],
    hints: ['These terms come from the Accessible Forms and ARIA and Keyboard modules.'],
    explanation: 'Every control needs an accessible name. Roving tabindex lets one Tab press move past a whole widget, and live regions make background updates audible.',
    skills: ['aria', 'accessible-forms'],
  }),
  fillEx({
    slug: 'fill-vocab-auditing', title: 'Auditing vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A decorative image should have an ___ alt attribute. Large text needs a contrast ratio of at least ___ to pass AA. A CI accessibility gate should compare results against a ___ so that only regressions fail the build.',
    blanks: [['empty'], ['3'], ['baseline']],
    hints: ['These terms come from the Auditing and Reports module.'],
    explanation: '`alt=""` tells screen readers to skip decoration. Large text needs only 3:1 because bigger glyphs are easier to read. A baseline lets teams block new issues without failing on every old one.',
    skills: ['a11y-audit'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a description of how it misbehaves: what a screen reader announces, what a keyboard user experiences, or what a function returns. Read the markup or code, trace the example, and click the line that causes the problem. A few snippets have two faulty lines, and the prompt says so.

Accessibility bugs are easy to miss because the page usually *looks* fine. The symptom only appears with a screen reader, a keyboard, or hostile input. Learning to predict those symptoms from the source is the skill.

### Worked example

\`\`\`html
<p>Blue mug, 1 in cart</p>
<a href="#" onclick="removeItem(7)">Remove</a>
\`\`\`

Symptom: the screen reader announces "Remove, link", and a keyboard user who presses Space scrolls the page instead of removing the item. Trace it: "Remove" changes something on this page and goes nowhere, so it is an action, which means it should be a \`<button type="button">\`. Links activate only on Enter, and Space scrolls. The bug is line 2. Line 1 is plain text and is fine.

### Common mistakes

- Clicking the line where the symptom shows up instead of the line that causes it.
- Assuming that markup which looks right on screen is announced correctly.
- In escaping code, forgetting that order and the \`/g\` flag both matter.
`, [
  spotEx({
    slug: 'spot-heading-skip', title: 'A missing heading level', difficulty: 1,
    prompt: 'A screen reader\'s heading list for this page reads "Billing, heading level 1" and then "Payment method, heading level 4", and the outline audit reports a skipped level. Click the buggy line.',
    code: code`
      <main>
        <h1>Billing</h1>
        <h4>Payment method</h4>
        <p>Visa ending 4242</p>
      </main>`,
    bugLines: [3],
    hints: ['What level should come directly under an `h1`?'],
    explanation: 'Line 3 jumps from level 1 to level 4, so a listener hears a subsection with no parent section. It should be an `h2`. If it should look smaller, change its CSS, not its level.',
    skills: ['debugging', 'semantic-html'],
  }),
  spotEx({
    slug: 'spot-clickable-div', title: 'A delete control nobody can reach',
    prompt: 'Keyboard users cannot Tab to the delete control, and a screen reader does not announce it at all. Mouse users can click it. Click the buggy line.',
    code: code`
      <li>
        Invoice #42
        <div class="icon-trash" onclick="deleteInvoice(42)"></div>
      </li>`,
    bugLines: [3],
    hints: ['Which element is focusable, announced, and handles Enter and Space by default?'],
    explanation: 'Line 3 uses a `div` with a click handler: not focusable, no role, no keyboard activation, and no text. It should be `<button type="button" aria-label="Delete invoice 42">` with the icon inside it.',
    skills: ['debugging', 'semantic-html'],
  }),
  spotEx({
    slug: 'spot-row-headers', title: 'Which plan costs $12?',
    prompt: 'When a screen-reader user moves to "$12", they hear "Price, $12" but not which plan it belongs to. Click the two buggy lines.',
    code: code`
      <table>
        <caption>Plans</caption>
        <tr><th scope="col">Plan</th><th scope="col">Price</th></tr>
        <tr><td>Basic</td><td>$5</td></tr>
        <tr><td>Pro</td><td>$12</td></tr>
      </table>`,
    bugLines: [4, 5],
    hints: ['Which cells should label their rows?'],
    explanation: 'The column headers on line 3 are correct, but on lines 4 and 5 the plan names are plain `td` cells, so nothing labels the rows. Making them `<th scope="row">` lets the screen reader announce "Pro, Price, $12".',
    skills: ['debugging', 'semantic-html'],
  }),
  spotEx({
    slug: 'spot-heading-regex', title: 'Heading levels come back as NaN',
    prompt: '`headingLevels(tree)` for a page with an `h1` and an `h2` returns `[NaN, NaN]` instead of `[1, 2]`. Click the buggy line.',
    code: code`
      function headingLevels(node, out = []) {
        if (typeof node === "string") return out;
        const m = /^h[1-6]$/.exec(node.tag);
        if (m) out.push(Number(m[1]));
        for (const child of node.children) headingLevels(child, out);
        return out;
      }`,
    bugLines: [3],
    hints: ['What is `m[1]` when the pattern has no parentheses?'],
    explanation: 'The `NaN` appears on line 4, but the cause is line 3. Without a capture group, `m[1]` is `undefined` and `Number(undefined)` is `NaN`. The pattern should be `/^h([1-6])$/`.',
    skills: ['debugging', 'recursion'],
  }),
  spotEx({
    slug: 'spot-escape-order', title: 'Literal &lt; on the page',
    prompt: '`escapeText("a < b")` returns `"a &amp;lt; b"`, and the page shows the literal text "a &lt; b". Click the two buggy lines.',
    code: code`
      const escapeText = (s) => s
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/&/g, "&amp;");`,
    bugLines: [2, 4],
    hints: ['Which replacement must run before the others introduce new ampersands?', 'Two lines need to trade places.'],
    explanation: 'The `&` replacement runs last, so it re-escapes the ampersands that line 2 just introduced. Swapping lines 2 and 4 puts `&` first. The `>` replacement on line 3 can stay where it is.',
    skills: ['debugging', 'html-escaping'],
  }),
  spotEx({
    slug: 'spot-unquoted-attr', title: 'An injected event handler',
    prompt: 'With the value `x onfocus=alert(1) autofocus`, `renderInput("q", value)` produces an input that runs script as soon as the page loads, even though the value is escaped. Click the buggy line.',
    code: code`
      function renderInput(name, value) {
        return '<input name="' + escapeAttr(name) + '" value=' + escapeAttr(value) + '>';
      }`,
    bugLines: [2],
    hints: ['Look at what surrounds the value attribute.'],
    explanation: 'The value attribute on line 2 is unquoted, so the first space ends it, and `onfocus` and `autofocus` become real attributes. Escaping does not touch spaces. The fix is to put double quotes around the value inside the string, so the attribute reads `value="..."`.',
    skills: ['debugging', 'injection-defense'],
  }),
  spotEx({
    slug: 'spot-url-blocklist', title: 'A blocklist that lets script through', difficulty: 1,
    prompt: '`isSafeUrl(" JaVaScript:alert(1)")` returns `true`, and the link runs script when clicked. Click the buggy line.',
    code: code`
      function isSafeUrl(url) {
        return !url.startsWith("javascript:");
      }`,
    bugLines: [2],
    hints: ['How does a browser treat the leading space and the mixed case?'],
    explanation: 'Line 2 is a blocklist on the raw string. A leading space or different case defeats it, yet the browser still runs the URL. Normalize like the browser (remove tabs and newlines, trim, lowercase the scheme) and allowlist `http`, `https`, `mailto` and relative URLs.',
    skills: ['debugging', 'injection-defense'],
  }),
  spotEx({
    slug: 'spot-link-no-scheme-check', title: 'An escaped link that still attacks',
    prompt: 'A user sets their website to `javascript:fetch("/api/me")`. `renderLink` escapes it, yet the profile page shows a link that runs the script when clicked. Click the buggy line.',
    code: code`
      function renderLink({ href, text }) {
        const safeHref = escapeAttr(href.trim());
        return '<a href="' + safeHref + '">' + escapeText(text) + '</a>';
      }`,
    bugLines: [2],
    hints: ['Does escaping change a URL that has no special characters?'],
    explanation: 'Escaping only stops data from breaking out of the attribute. The `javascript:` URL stays inside it unchanged. Line 2 must also check the scheme, for example `isSafeUrl(href) ? escapeAttr(href.trim()) : "#"`.',
    skills: ['debugging', 'injection-defense'],
  }),
  spotEx({
    slug: 'spot-label-name', title: 'A label that names nothing',
    prompt: 'When the field gets focus, the screen reader says only "edit text", and clicking the word "Email" does not focus the field. Click the buggy line.',
    code: code`
      <form action="/subscribe" method="post">
        <label for="user-email">Email</label>
        <input name="user-email" type="email">
        <button type="submit">Subscribe</button>
      </form>`,
    bugLines: [3],
    hints: ['A label\'s `for` matches which attribute of the control?'],
    explanation: '`for` refers to an id. The input on line 3 has the value only as its `name`, so the label points at nothing. Adding `id="user-email"` to the input fixes it.',
    skills: ['debugging', 'accessible-forms'],
  }),
  spotEx({
    slug: 'spot-legend-paragraph', title: 'Radios without a group name',
    prompt: 'Each radio is announced as "Standard, radio button, 1 of 2" with no mention of "Shipping speed". Click the buggy line.',
    code: code`
      <fieldset>
        <p>Shipping speed</p>
        <label><input type="radio" name="speed" value="standard"> Standard</label>
        <label><input type="radio" name="speed" value="express"> Express</label>
      </fieldset>`,
    bugLines: [2],
    hints: ['Which element names a fieldset?'],
    explanation: 'A fieldset takes its name from a `legend` as its first child. The `<p>` on line 2 looks like a heading but is never announced with the radios. It should be `<legend>Shipping speed</legend>`.',
    skills: ['debugging', 'accessible-forms'],
  }),
  spotEx({
    slug: 'spot-describedby-always', title: 'References to an error that is not there',
    prompt: 'An audit of a form with no errors reports a dangling `aria-describedby` reference on every field, such as `email-error`, which is not rendered. Click the buggy line.',
    code: code`
      function controlAttrs(field, error) {
        const attrs = { id: field.id, name: field.id };
        if (error) attrs["aria-invalid"] = "true";
        attrs["aria-describedby"] = field.id + "-error";
        return attrs;
      }`,
    bugLines: [4],
    hints: ['The error paragraph is only rendered when there is an error.'],
    explanation: 'Line 4 adds the error id unconditionally, but the `<p id="email-error">` only exists when there is an error. A reference to a missing id silently resolves to nothing. The attribute should be added only when `error` is set.',
    skills: ['debugging', 'accessible-forms'],
  }),
  spotEx({
    slug: 'spot-required-whitespace', title: 'A blank name gets through',
    prompt: '`validateField({ label: "Name", required: true }, "   ")` returns `null`, so a name made of spaces is accepted. Click the buggy line.',
    code: code`
      function validateField(field, value) {
        if (field.required && value === "") return field.label + " is required";
        if (field.type === "email" && value !== "" && !value.includes("@")) return field.label + " must be an email address";
        return null;
      }`,
    bugLines: [2],
    hints: ['Is `"   "` equal to `""`?'],
    explanation: 'Line 2 compares the raw value with `""`, and three spaces are not an empty string. Trimming first, `value.trim() === ""`, treats whitespace-only input as blank.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-disclosure-boolean', title: 'A disclosure that will not close',
    prompt: 'A panel is open (`aria-expanded="true"`). Calling `toggleDisclosure` on it returns a button that still says `"true"` and a panel that is still visible. Click the buggy line.',
    code: code`
      function toggleDisclosure(button, panel) {
        const open = button.attrs["aria-expanded"] !== true;
        const { hidden, ...rest } = panel.attrs;
        return [
          { ...button, attrs: { ...button.attrs, "aria-expanded": String(open) } },
          { ...panel, attrs: open ? rest : { ...rest, hidden: "" } },
        ];
      }`,
    bugLines: [2],
    hints: ['Is the attribute value the boolean `true` or the string `"true"`?'],
    explanation: 'ARIA attribute values are strings. Line 2 compares `"true"` with the boolean `true`, which is always unequal, so `open` is always `true`. It should compare with `"true"`.',
    skills: ['debugging', 'aria'],
  }),
  spotEx({
    slug: 'spot-negative-modulo', title: 'Focus moves to item -1',
    prompt: '`nextIndex(0, 3, "ArrowLeft")` returns `-1` instead of wrapping to `2`, and focus disappears. Click the buggy line.',
    code: code`
      function nextIndex(current, count, key) {
        switch (key) {
          case "ArrowRight": return (current + 1) % count;
          case "ArrowLeft": return (current - 1) % count;
          case "Home": return 0;
          case "End": return count - 1;
          default: return current;
        }
      }`,
    bugLines: [4],
    hints: ['In JavaScript, what is `-1 % 3`?'],
    explanation: 'JavaScript\'s `%` keeps the sign of the left side, so `-1 % 3` is `-1`. Line 4 should add `count` first: `(current - 1 + count) % count`.',
    skills: ['debugging', 'aria'],
  }),
  spotEx({
    slug: 'spot-aria-hidden-links', title: 'Silent focus behind a modal',
    prompt: 'While the dialog is open, keyboard users can still Tab to the "Home" link behind it, and the screen reader announces nothing when they land on it. Click the buggy line.',
    code: code`
      <div aria-hidden="true">
        <a href="/">Home</a>
      </div>
      <div role="dialog" aria-modal="true" aria-labelledby="t">
        <h2 id="t">Delete this file?</h2>
      </div>`,
    bugLines: [1],
    hints: ['Does `aria-hidden` remove elements from the tab order?'],
    explanation: '`aria-hidden="true"` on line 1 hides the background from screen readers but leaves its link focusable. Using `inert` instead hides it from assistive technology and removes it from the tab order together.',
    skills: ['debugging', 'aria'],
  }),
  spotEx({
    slug: 'spot-toolbar-tab-stops', title: 'Tabbing through every button',
    prompt: 'Getting past this toolbar takes four Tab presses (one per button and one more to leave) instead of two (one to enter, one to leave). Arrow keys already move between the buttons. Click the two buggy lines.',
    code: code`
      <div role="toolbar" aria-label="Formatting">
        <button type="button" tabindex="0">Bold</button>
        <button type="button" tabindex="0">Italic</button>
        <button type="button" tabindex="0">Underline</button>
      </div>`,
    bugLines: [3, 4],
    hints: ['With roving tabindex, how many items have `tabindex="0"`?'],
    explanation: 'With roving tabindex, only the active item (Bold, on line 2) has `tabindex="0"`. Lines 3 and 4 should be `tabindex="-1"`, so Tab enters the toolbar once and the arrow keys move inside it.',
    skills: ['debugging', 'aria'],
  }),
  spotEx({
    slug: 'spot-alt-falsy', title: 'Decorative images flagged',
    prompt: 'The linter reports `divider.svg`, which has `alt=""` on purpose, as a missing-alt error. Click the buggy line.',
    code: code`
      function missingAlt(tree) {
        const out = [];
        (function walk(n) {
          if (typeof n === "string") return;
          if (n.tag === "img" && !n.attrs.alt) out.push(n.attrs.src);
          n.children.forEach(walk);
        })(tree);
        return out;
      }`,
    bugLines: [5],
    hints: ['Is the empty string truthy or falsy?'],
    explanation: '`!n.attrs.alt` is true for both a missing attribute and `""`. Line 5 should test `n.attrs.alt === undefined`, so decorative images marked with `alt=""` are allowed.',
    skills: ['debugging', 'a11y-audit'],
  }),
  spotEx({
    slug: 'spot-luminance-average', title: 'Blue and green look the same',
    prompt: 'This checker reports the same contrast ratio, 7.67, for pure blue on black and pure green on black. The real ratios are about 2.44 and 15.3. Click the buggy line.',
    code: code`
      const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
      const L = ([r, g, b]) => (lin(r) + lin(g) + lin(b)) / 3;
      const ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };`,
    bugLines: [2],
    hints: ['Does the eye see all three channels as equally bright?'],
    explanation: 'Line 2 averages the channels. Relative luminance weights them by how bright they look: `0.2126 * R + 0.7152 * G + 0.0722 * B`. With the average, blue and green both come out at one third, so their ratios are identical.',
    skills: ['debugging', 'a11y-audit'],
  }),
  spotEx({
    slug: 'spot-contrast-rounding', title: 'A failing grey that passes',
    prompt: '`passesAA(4.478, false)` returns `true`, so grey `#777` on white is reported as passing. Click the buggy line.',
    code: code`
      function passesAA(ratio, large) {
        const needed = large ? 3 : 4.5;
        return Math.round(ratio * 10) / 10 >= needed;
      }`,
    bugLines: [3],
    hints: ['What is 4.478 rounded to one decimal place?'],
    explanation: 'Line 3 rounds 4.478 up to 4.5 before comparing, which turns a failure into a pass. Compare the raw ratio: `return ratio >= needed;`.',
    skills: ['debugging', 'a11y-audit'],
  }),
  spotEx({
    slug: 'spot-hole-unescaped', title: 'Markup in a display name',
    prompt: 'A user sets their display name to `<img src=x onerror=alert(1)>`. `fill(shell, values)` inserts it into the cached header as a real image tag, and the script runs. Click the buggy line.',
    code: code`
      function fill(html, values) {
        return html.replace(/<!--hole:([a-z0-9-]+)-->/g, (_, name) => String(values[name] ?? ""));
      }`,
    bugLines: [2],
    hints: ['Hole values are untrusted text going into text content.'],
    explanation: 'Line 2 inserts each hole value as raw markup. Each value must be escaped for text content (`&`, `<`, `>`) before it replaces the marker, exactly as in the course\'s shell-and-holes example.',
    skills: ['debugging', 'injection-defense'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: an element and its implicit role, a context and its escaping rule, a scenario and the right live-region setting. Accessibility has many pairs that are easy to blur (\`aria-label\` versus \`aria-describedby\`, \`status\` versus \`alert\`, empty alt versus missing alt). Seeing them side by side forces you to state the difference.

### Worked example

Match each element with the landmark role it exposes:

- \`<nav>\` → navigation. The name says it.
- \`<aside>\` → complementary. This is the one people forget, so place it by elimination only after the obvious ones.
- A top-level \`<footer>\` → contentinfo.

Do the pairs you are sure of first. Each one you place removes an option. Then check the last pairs on their merits instead of accepting whatever is left over.

### Common mistakes

- Guessing early. Place the sure pairs first.
- Matching on a shared word. Several options mention "label" or "focus". Ask what each one actually does for the user.
`, [
  matchEx({
    slug: 'match-implicit-roles', title: 'Implicit landmark roles',
    prompt: 'Match each element with the landmark role it exposes without any ARIA.',
    pairs: [['`<nav>`', 'navigation'], ['`<main>`', 'main'], ['`<aside>`', 'complementary'], ['top-level `<header>`', 'banner'], ['top-level `<footer>`', 'contentinfo']],
    hints: ['Two of these roles have names that differ from the element name.'],
    explanation: 'Native elements carry these roles for free, so screen-reader users can list and jump between regions. A `<header>` or `<footer>` inside an article or section does not become banner or contentinfo, which is why "top-level" matters.',
    skills: ['semantic-html'],
  }),
  matchEx({
    slug: 'match-control-choice', title: 'Pick the element',
    prompt: 'Match each job with the element that does it natively.',
    pairs: [['Go to another page', 'a with an href'], ['Open a dialog on this page', 'button with type button'], ['Send the form', 'button with type submit'], ['Name a group of radio buttons', 'fieldset with a legend'], ['A list of items with a count', 'ul or ol with li children']],
    explanation: 'Each native element brings its role, keyboard behavior and announcements along. Choosing by what the control does, not how it looks, is the rule behind every pair.',
    skills: ['semantic-html'],
  }),
  matchEx({
    slug: 'match-escape-contexts', title: 'Escaping by context', difficulty: 2,
    prompt: 'Match each place untrusted data lands with what it needs.',
    pairs: [['Text content, like `<p>DATA</p>`', 'Escape & < >'], ['Quoted attribute, like `title="DATA"`', 'Escape & < > and both quote marks'], ['A URL in `href="DATA"`', 'Scheme allowlist plus attribute escaping'], ['Unquoted attribute, like `value=DATA`', 'Never safe: add quotes first']],
    hints: ['Escaping is always specific to one context.'],
    explanation: 'Text needs the three structural characters escaped. Attributes also need quotes escaped so the value cannot close early. URLs can be dangerous without any special characters, so they need a scheme check. Unquoted attributes end at the first space, which escaping does not touch.',
    skills: ['html-escaping', 'injection-defense'],
  }),
  matchEx({
    slug: 'match-url-schemes', title: 'What the browser sees', difficulty: 2,
    prompt: 'Match each href with its effective scheme after browser-style normalization.',
    pairs: [['`" JaVa\\tScript:alert(1)"`', 'javascript, so reject it'], ['`"/profile/7"`', 'no scheme: relative, so allow it'], ['`"HTTPS://example.com"`', 'https, so allow it'], ['`"mailto:help@example.com"`', 'mailto, so allow it'], ['`"data:text/html,<b>hi</b>"`', 'data, not on the allowlist']],
    hints: ['Remove tabs and newlines, trim, then lowercase the scheme.'],
    explanation: 'After removing the tab and trimming, the first href is `javascript:`. A path starting with `/` has no scheme. Case does not matter for schemes, and anything not on the allowlist, like `data:`, is rejected.',
    skills: ['injection-defense'],
  }),
  matchEx({
    slug: 'match-form-attributes', title: 'Form wiring',
    prompt: 'Match each attribute with what it tells assistive technology.',
    pairs: [['`required`', 'The field must be filled in'], ['`aria-invalid="true"`', 'The current value failed validation'], ['`aria-describedby`', 'Ids of hint and error text read after the name'], ['`<label for>`', 'Which control this text names'], ['`<legend>`', 'The name of a group of controls']],
    explanation: 'A name comes from a label or legend, extra help comes through `aria-describedby`, and state comes from `required` and `aria-invalid`. Together they let a screen-reader user find, understand and fix an error.',
    skills: ['accessible-forms'],
  }),
  matchEx({
    slug: 'match-name-sources', title: 'Where a name comes from', difficulty: 2,
    prompt: 'Match each technique with how it affects the control\'s accessible name.',
    pairs: [['`<label for="x">` plus `id="x"`', 'Explicit label: names the control'], ['Input wrapped inside a `<label>`', 'Implicit label: names the control'], ['`aria-labelledby="t"`', 'Uses another element\'s text and overrides other sources'], ['`aria-label="Close"`', 'A name for controls with no visible text'], ['`placeholder="Search"`', 'Disappears on input and is not a reliable name']],
    hints: ['One of these is a common mistake, not a real naming technique.'],
    explanation: 'Labels are the default way to name form controls. `aria-labelledby` takes priority over other sources, and `aria-label` suits icon-only buttons. A placeholder is a hint at best, and a missing one once the user types.',
    skills: ['accessible-forms', 'aria'],
  }),
  matchEx({
    slug: 'match-aria-states', title: 'ARIA states',
    prompt: 'Match each attribute with the widget or job it belongs to.',
    pairs: [['`aria-expanded`', 'A disclosure or accordion trigger'], ['`aria-pressed`', 'A toggle button such as Bold'], ['`aria-selected`', 'The current tab in a tablist'], ['`aria-checked="mixed"`', 'A select-all checkbox with some children checked'], ['`aria-hidden="true"`', 'Removes content from the accessibility tree']],
    explanation: 'Each state describes one kind of widget, and its value must change together with what is on screen. `aria-hidden` is different: it hides content from assistive technology, which is why it must never contain focusable elements.',
    skills: ['aria'],
  }),
  matchEx({
    slug: 'match-keys', title: 'Keyboard contract for composite widgets',
    prompt: 'Match each key with what it does in a toolbar or tablist that uses roving tabindex.',
    pairs: [['Tab', 'Leaves the widget in one press'], ['ArrowRight', 'Moves to the next item'], ['ArrowLeft on the first item', 'Wraps to the last item'], ['Home', 'Jumps to the first item'], ['End', 'Jumps to the last item']],
    explanation: 'Tab moves between widgets, and arrow keys move inside one. Wrapping and Home/End jumps mean a keyboard user never gets stuck at either end.',
    skills: ['aria'],
  }),
  matchEx({
    slug: 'match-live-regions', title: 'Announcing updates', difficulty: 2,
    prompt: 'Match each situation with the right handling.',
    pairs: [['"Draft saved" after an autosave', 'role status (polite)'], ['"Payment failed: card declined"', 'role alert (assertive)'], ['20 price updates per second', 'Coalesce into an occasional summary'], ['A region inserted together with its text', 'Often not announced at all']],
    hints: ['Assertive interrupts the user.'],
    explanation: 'Routine confirmations are polite, and only urgent errors interrupt. A flood of updates makes a screen reader unusable, so summarize them. Live regions should exist before their content changes, because many screen readers announce changes, not insertions.',
    skills: ['aria'],
  }),
  matchEx({
    slug: 'match-lint-findings', title: 'Linter verdicts',
    prompt: 'Match each piece of markup with the right audit verdict.',
    pairs: [['`<img src="hero.png">`', 'missing-alt error'], ['`<img src="rule.svg" alt="">`', 'Fine: a decorative image'], ['`<img src="a.jpg" alt="IMG_2048.jpg">`', 'A file name is a useless description'], ['`<a href="/plans">Click here</a>`', 'Vague link text out of context'], ['Two elements with `id="email"`', 'Duplicate id breaks label association']],
    explanation: 'Only a missing alt is an automatic error, and an empty alt is a deliberate choice. Some useless alt text and vague link text can be caught by patterns, but a clean report is still a floor, not a certificate.',
    skills: ['a11y-audit'],
  }),
  matchEx({
    slug: 'match-contrast-levels', title: 'Contrast verdicts', difficulty: 2,
    prompt: 'Match each ratio and text size with its WCAG verdict.',
    pairs: [['7.2:1, 16px regular', 'AAA'], ['4.6:1, 16px regular', 'AA'], ['4.478:1, 16px regular', 'Fail: never round up to 4.5'], ['3.2:1, 24px regular', 'AA because large text needs only 3:1']],
    hints: ['Large text means at least 24px, or at least 18.66px bold.'],
    explanation: 'Normal text needs 4.5:1 for AA and 7:1 for AAA. 24px counts as large, so 3:1 is enough for AA. Ratios are compared without rounding, so 4.478 fails.',
    skills: ['a11y-audit'],
  }),
  matchEx({
    slug: 'match-at-scale', title: 'Accessible HTML at scale',
    prompt: 'Match each large-site problem with the standard fix.',
    pairs: [['A cached page shows the previous user\'s name', 'Cache a shared shell and fill escaped holes'], ['The JavaScript bundle fails to load', 'Real links, buttons and form actions first'], ['50,000 findings from one template bug', 'Group findings by template and path'], ['CI fails on every old issue and gets switched off', 'Gate on regressions against a baseline'], ['2 million pages are too many to audit nightly', 'Sample a few pages per template']],
    explanation: 'These are the systems-view ideas: keep personal data out of shared caches, enhance pages that already work without JavaScript, and make audits actionable by grouping, sampling and comparing to a baseline.',
    skills: ['system-design', 'a11y-audit'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, and it works best when you stay active.

At each checkpoint, **predict the next step before you reveal it**. In this course, many checkpoints ask what a screen reader would announce or what a function returns for a tricky input. Say the announcement out loud, or write the output down, before you look.

### Worked example

This lesson's exercises *are* the worked examples. Use the same routine on each one:

1. Read the step and picture the user: keyboard only, screen reader, low vision, or an attacker typing into a form.
2. Answer the checkpoint from that user's point of view.
3. Lock in your answer, then compare it with the next step's explanation.

### Common mistakes

- Clicking through without predicting. Without the prediction, the example becomes passive reading.
- Checking only the happy path. Most checkpoints here hinge on an edge: an empty alt, a mixed-case scheme, a ratio just under a threshold.
`, [
  stepsEx({
    slug: 'worked-heading-outline', title: 'Auditing a heading outline', difficulty: 1,
    prompt: 'Goal: find the outline problem in this page by collecting heading levels in document order.\n\n```html\n<body>\n  <h1>Guides</h1>\n  <section>\n    <h2>Setup</h2>\n    <h4>Windows</h4>\n  </section>\n  <section>\n    <h2>Usage</h2>\n  </section>\n</body>\n```',
    steps: [
      { text: 'Walk the tree in document order, recording each heading\'s level. A screen reader\'s heading list shows exactly this order.',
        question: 'What levels does the walk collect?', options: ['[1, 2, 4, 2]', '[1, 2, 2, 4]', '[1, 4, 2, 2]'], answer: 0 },
      { text: 'The levels are `[1, 2, 4, 2]`. A skip happens where a level is more than one deeper than the previous heading: `levels[i] > levels[i - 1] + 1`.',
        question: 'At which index is there a skip?', options: ['Index 2 (the h4)', 'Index 3 (the second h2)', 'No skip'], answer: 0 },
      { text: 'Index 2 jumps from 2 to 4. Going back up (from 4 to 2 at index 3) is always fine, because a new section can start at any higher level.',
        question: 'What is the right fix if "Windows" should look small?', options: ['Make it an h3 and style it smaller with CSS', 'Keep the h4, because it looks right'], answer: 0 },
      { text: 'Change "Windows" to an `h3`. The level states structure (Windows is a subsection of Setup), and CSS controls how big it looks. The fixed outline is `[1, 2, 3, 2]`.' },
    ],
    hints: ['Only a jump downward by more than one level is a skip.'],
    explanation: 'Document-order levels reproduce the screen reader\'s heading list. Skips only happen going deeper, and the fix is always to correct the level and adjust appearance with CSS.',
    skills: ['semantic-html'],
  }),
  stepsEx({
    slug: 'worked-button-or-link', title: 'Choosing controls in a list row',
    prompt: 'Goal: an invoice list row shows "Invoice #42", a "View" control that opens `/invoices/42`, and a trash icon that deletes the invoice without leaving the page. Choose the markup.',
    steps: [
      { text: 'Apply the rule: decide by **what happens**, not by how it looks.',
        question: 'What should "View" be?', options: ['`<a href="/invoices/42">View</a>`', '`<button onclick="location.href=\'/invoices/42\'">View</button>`'], answer: 0 },
      { text: '"View" navigates, so it is a link. That gives users middle-click, "open in new tab", and correct announcements, and it works without JavaScript.',
        question: 'What should the trash icon be?', options: ['`<a href="#" onclick="del(42)">`', '`<button type="button">` with an accessible name'], answer: 1 },
      { text: 'Deleting is an action on this page, so it is a button: focusable, activated by Enter and Space, announced as a button.',
        question: 'The button contains only an icon. How does it get a name?', options: ['`aria-label="Delete invoice 42"`', 'It does not need one, the icon is enough'], answer: 0 },
      { text: 'Final markup:\n\n```html\n<li>\n  Invoice #42\n  <a href="/invoices/42">View</a>\n  <button type="button" aria-label="Delete invoice 42">\n    <svg aria-hidden="true">...</svg>\n  </button>\n</li>\n```\n\nThe icon is hidden from screen readers because the button\'s label already describes it. Including the invoice number makes each delete button distinct in a list of many.' },
    ],
    hints: ['Navigation means a link. An action means a button.'],
    explanation: 'Links navigate and buttons act, and the native elements bring the right keyboard behavior and announcements. Icon-only buttons need a name, and a specific one helps users tell many similar buttons apart.',
    skills: ['semantic-html', 'aria'],
  }),
  stepsEx({
    slug: 'worked-pricing-table', title: 'Building an accessible pricing table',
    prompt: 'Goal: mark up a pricing table with plans Basic ($5) and Pro ($12), so a screen reader announces "Pro, Price, $12" when the user moves to the $12 cell.',
    steps: [
      { text: 'Start with the table and a title. The title of a table is its `<caption>`, which must be its first child.',
        question: 'How should the "Plan" and "Price" headers be marked up?', options: ['`<th scope="col">`', '`<td><b>Plan</b></td>`'], answer: 0 },
      { text: 'Header cells with `scope="col"` label their columns. Bold text in a `td` only looks like a header.',
        question: 'What about "Basic" and "Pro" at the start of each body row?', options: ['`<td>` like the prices', '`<th scope="row">`'], answer: 1 },
      { text: 'The plan names label their rows, so they are `th scope="row"`. Now moving to "$12" can announce both the row header and the column header.',
        question: 'Which announcement does the user hear for $12?', options: ['"$12"', '"Pro, Price, $12"'], answer: 1 },
      { text: 'Final markup:\n\n```html\n<table>\n  <caption>Plans</caption>\n  <thead>\n    <tr><th scope="col">Plan</th><th scope="col">Price</th></tr>\n  </thead>\n  <tbody>\n    <tr><th scope="row">Basic</th><td>$5</td></tr>\n    <tr><th scope="row">Pro</th><td>$12</td></tr>\n  </tbody>\n</table>\n```' },
    ],
    hints: ['Every data cell should have one row header and one column header.'],
    explanation: 'Column headers and row headers together give every data cell its context. Without the row headers, a user hears prices with no idea which plan they belong to.',
    skills: ['semantic-html'],
  }),
  stepsEx({
    slug: 'worked-escape-attribute', title: 'Escaping a value for an attribute',
    prompt: 'Goal: render `<abbr title="...">TC</abbr>` where the title is the untrusted company name `Tom "T" & <Co>`.',
    steps: [
      { text: 'Concatenating the raw value gives `title="Tom "T" & <Co>"`. The browser ends the attribute at the second quote.',
        question: 'Which characters must be escaped for a quoted attribute?', options: ['Only `"`', '`&`, `<`, `>`, `"` and `\'`', 'Only `<` and `>`'], answer: 1 },
      { text: 'Quoted attributes need all five. Order matters: `&` goes first.',
        question: 'If `&` were escaped last, what would the `&lt;` produced for `<` become?', options: ['`&lt;`', '`&amp;lt;`'], answer: 1 },
      { text: 'The `&` in `&lt;` would be escaped again, producing `&amp;lt;`, and the user would see a literal "&lt;". With `&` first, each character is escaped exactly once.',
        question: 'What does the escaped title look like?', options: ['`Tom &quot;T&quot; &amp; &lt;Co&gt;`', '`Tom \\"T\\" & <Co>`'], answer: 0 },
      { text: 'Final code:\n\n```js\nconst escapeAttr = (s) => s\n  .replace(/&/g, "&amp;")\n  .replace(/</g, "&lt;")\n  .replace(/>/g, "&gt;")\n  .replace(/"/g, "&quot;")\n  .replace(/\'/g, "&#39;");\n\'<abbr title="\' + escapeAttr(name) + \'">TC</abbr>\';\n```\n\nThe browser decodes the entities when it parses the attribute, so sighted users and screen readers both get the original text.' },
    ],
    hints: ['Replacements that introduce `&` must come after the `&` replacement.'],
    explanation: 'Quoted attributes need quotes escaped as well as the structural characters, and `&` must go first to avoid double escaping. Backslashes mean nothing in HTML, so they cannot escape a quote.',
    skills: ['html-escaping', 'injection-defense'],
  }),
  stepsEx({
    slug: 'worked-url-scheme', title: 'What scheme does the browser see?',
    prompt: 'Goal: decide whether these user-supplied hrefs are safe: `" JaVa\\tScript:alert(1)"`, `"/a:b"`, and `"HTTPS://example.com"`.',
    steps: [
      { text: 'First normalize like a browser: remove every tab, newline and carriage return, then trim. The first href becomes `"JaVaScript:alert(1)"`.',
        question: 'What scheme does the anchored pattern `/^([a-zA-Z][a-zA-Z0-9+.-]*):/` read, after lowercasing?', options: ['`javascript`', 'No scheme, because of the capital letters'], answer: 0 },
      { text: 'The scheme is `javascript`, which is not on the allowlist, so it is rejected. A `startsWith("javascript:")` check would have missed it twice: the leading space and the mixed case.',
        question: 'What about `"/a:b"`? It contains a colon.', options: ['Its scheme is `/a`', 'It has no scheme, because `/` cannot start a scheme'], answer: 1 },
      { text: 'A scheme must start with a letter, so `/a:b` is a relative path and is allowed. Relative URLs stay on your own site.',
        question: 'And `"HTTPS://example.com"`?', options: ['Rejected, because the allowlist is lowercase', 'Allowed, because the scheme is lowercased to `https` first'], answer: 1 },
      { text: 'Final code:\n\n```js\nfunction isSafeUrl(url) {\n  const s = url.replace(/[\\t\\n\\r]/g, "").trim();\n  const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(s);\n  if (!m) return true;\n  return ["http", "https", "mailto"].includes(m[1].toLowerCase());\n}\n```\n\nNormalize, read the scheme, and allowlist it. Then escape the URL for the attribute as well.' },
    ],
    hints: ['Do exactly what the browser does before you decide.'],
    explanation: 'A safety check must see the URL the way the browser will. Normalizing and then allowlisting lowercase schemes defeats case tricks and whitespace tricks, while relative links still work.',
    skills: ['injection-defense'],
  }),
  stepsEx({
    slug: 'worked-safe-template', title: 'An escape-by-default template',
    prompt: 'Goal: understand a tagged template `html` that escapes every interpolated value unless it is a trusted `{ __html }` object, and returns `{ __html: string }`.\n\n```js\nconst name = "<b>Ada</b>";\nconst row = html`<td>${name}</td>`;\nconst table = html`<table><tr>${row}</tr></table>`;\n```',
    steps: [
      { text: 'A tag function receives the literal pieces (`strings`) and the values separately, so it can treat them differently: the literal pieces were written by the developer, and the values may come from users.',
        question: 'What does `row.__html` contain?', options: ['`<td><b>Ada</b></td>`', '`<td>&lt;b&gt;Ada&lt;/b&gt;</td>`'], answer: 1 },
      { text: '`name` is a plain string, so it is escaped. The user sees the literal text "<b>Ada</b>" instead of bold text.',
        question: 'When `row` is interpolated into `table`, should it be escaped again?', options: ['Yes, every value is escaped', 'No, it is already a trusted `{ __html }` object'], answer: 1 },
      { text: 'Trusted objects are inserted as-is. That is what lets templates compose without double escaping. The only way to create one is through `html` itself, or an explicit marker that is easy to search for in code review.',
        question: 'A developer forgets to think about escaping and writes html`<p>${comment}</p>`. What happens?', options: ['The comment is escaped anyway', 'The comment is inserted as raw HTML'], answer: 0 },
      { text: 'That is the point of escape-by-default: forgetting produces safe output. The core of the tag:\n\n```js\nfunction html(strings, ...values) {\n  let out = strings[0];\n  values.forEach((v, i) => {\n    out += v && typeof v.__html === "string" ? v.__html : escapeText(String(v));\n    out += strings[i + 1];\n  });\n  return { __html: out };\n}\n```' },
    ],
    hints: ['Developer-written parts and data parts arrive separately.'],
    explanation: 'Tagged templates separate trusted literal markup from untrusted values. Escaping values by default and passing trusted objects through unchanged gives safe composition, and the unsafe path stays explicit.',
    skills: ['html-escaping', 'injection-defense'],
  }),
  stepsEx({
    slug: 'worked-field-wiring', title: 'Wiring a field with a hint and an error',
    prompt: 'Goal: produce the input attributes for `{ id: "email", type: "email", required: true, hint: "Work address" }` after it failed validation with "Email is required".',
    steps: [
      { text: 'Start with identity: `id` and `name` are both `"email"`, and `type` is `"email"`. The field is required, so add `required: ""` (a boolean attribute is present with an empty value).',
        question: 'Which ids go into `aria-describedby`, and in what order?', options: ['`"email-hint email-error"`', '`"email-error"` only', '`"email-hint,email-error"`'], answer: 0 },
      { text: 'Both the hint and the error are read after the name, in a fixed order, separated by a space. The matching `<p id="email-hint">` and `<p id="email-error">` are generated from the same rule.',
        question: 'Should the field get `aria-invalid="true"`?', options: ['Yes, it failed validation', 'No, `aria-invalid` is only for page load'], answer: 0 },
      { text: 'It failed, so `aria-invalid="true"` is added. A field that has never been validated, or that passed, gets no `aria-invalid` at all.',
        question: 'If the same field had no error, what would `aria-describedby` be?', options: ['`"email-hint"`', '`"email-hint email-error"`'], answer: 0 },
      { text: 'Without an error, the error paragraph is not rendered, so its id must not be referenced. Final result for the failing field:\n\n```js\n{ id: "email", name: "email", type: "email", required: "",\n  "aria-invalid": "true", "aria-describedby": "email-hint email-error" }\n```' },
    ],
    hints: ['Reference only ids that are actually rendered.'],
    explanation: 'Deriving every id and attribute from the schema keeps a large form consistent. The error id appears only when the error exists, and `aria-invalid` appears only after a failure, so screen readers hear accurate information.',
    skills: ['accessible-forms', 'aria'],
  }),
  stepsEx({
    slug: 'worked-accessible-name', title: 'Which name is announced?',
    prompt: 'Goal: work out what a screen reader announces as the name of this button.\n\n```html\n<h2 id="dlg-title">Delete file</h2>\n<button aria-labelledby="dlg-title" aria-label="Remove">\n  <svg aria-hidden="true">...</svg> Trash\n</button>\n```',
    steps: [
      { text: 'The button has three possible name sources: its text content ("Trash"), `aria-label` ("Remove"), and `aria-labelledby`, which points at the heading.',
        question: 'Which source wins?', options: ['`aria-labelledby`', '`aria-label`', 'The text content'], answer: 0 },
      { text: '`aria-labelledby` takes priority over `aria-label`, which takes priority over the element\'s own content. The name is the referenced element\'s text: "Delete file".',
        question: 'A speech-input user sees "Trash" and says "click Trash". What happens?', options: ['It works', 'Nothing matches, because the name is "Delete file"'], answer: 1 },
      { text: 'The visible text and the accessible name disagree, so speech input fails. The best fix is to make the visible label part of the name, or to drop the ARIA and let the visible text be the name.',
        question: 'What is the simplest correct markup?', options: ['`<button type="button">Delete file</button>`', 'Add a third name with `title`'], answer: 0 },
      { text: 'Prefer visible text as the name. Use `aria-label` only when there is no visible text (an icon-only button), and use `aria-labelledby` to reuse visible text that lives elsewhere. Whatever you choose, the name should include the words the user can see.' },
    ],
    hints: ['ARIA naming attributes override the content of the element.'],
    explanation: '`aria-labelledby` beats `aria-label`, which beats content. Mismatched visible and accessible names break speech input, so the safest name is the visible text itself.',
    skills: ['aria', 'accessible-forms'],
  }),
  stepsEx({
    slug: 'worked-disclosure-toggle', title: 'Toggling a disclosure twice',
    prompt: 'Goal: trace `toggleDisclosure(button, panel)` twice, starting from a button with `aria-expanded="false"` and a panel with `hidden: ""`.',
    steps: [
      { text: 'The function computes `open = button.attrs["aria-expanded"] !== "true"`. The current value is `"false"`.',
        question: 'What is `open` after the first call?', options: ['`true`', '`false`'], answer: 0 },
      { text: '`open` is `true`. The new button gets `"aria-expanded": "true"` (as a string), and the panel loses its `hidden` attribute through rest destructuring.',
        question: 'After the second call, what are the button\'s state and the panel\'s attributes?', options: ['`"false"` and `hidden: ""` is back', '`"true"` and still visible'], answer: 0 },
      { text: 'The second call reads `"true"`, so `open` is `false`: the button says `"false"` and `hidden` is added back. The originals were never mutated.',
        question: 'Why update the button and the panel in the same function?', options: ['So the announced state and the real visibility cannot drift apart', 'To save one line of code'], answer: 0 },
      { text: 'Final code:\n\n```js\nfunction toggleDisclosure(button, panel) {\n  const open = button.attrs["aria-expanded"] !== "true";\n  const { hidden, ...rest } = panel.attrs;\n  return [\n    { ...button, attrs: { ...button.attrs, "aria-expanded": String(open) } },\n    { ...panel, attrs: open ? rest : { ...rest, hidden: "" } },\n  ];\n}\n```\n\nThe ARIA state and the visual state change together, which is the essence of every custom widget.' },
    ],
    hints: ['ARIA values are strings.'],
    explanation: 'Flipping the string state and the panel visibility in one pure function keeps them in sync. A widget whose `aria-expanded` disagrees with what is on screen is worse than no ARIA at all.',
    skills: ['aria', 'immutability'],
  }),
  stepsEx({
    slug: 'worked-roving-trace', title: 'Tracing roving focus',
    prompt: 'Goal: a toolbar has 4 buttons, and button 0 is active. The user presses ArrowLeft, ArrowLeft, Home, End. Trace the active index with `nextIndex` (wrapping) and the tabindex values.',
    steps: [
      { text: 'ArrowLeft computes `(current - 1 + count) % count`. From 0 that is `(0 - 1 + 4) % 4`.',
        question: 'Where is the active index after the first ArrowLeft?', options: ['3', '-1', '0'], answer: 0 },
      { text: 'It wraps to 3. Adding `count` before `%` keeps the result non-negative. The second ArrowLeft goes from 3 to 2.',
        question: 'Where is it after Home, and then after End?', options: ['0, then 3', '1, then 4', '0, then 4'], answer: 0 },
      { text: 'Home jumps to 0 and End jumps to `count - 1`, which is 3. With roving tabindex, the active item is the only one with `"0"`.',
        question: 'What are the four tabindex values when index 3 is active?', options: ['`["-1", "-1", "-1", "0"]`', '`["0", "0", "0", "0"]`', '`["0", "-1", "-1", "-1"]`'], answer: 0 },
      { text: 'Only the active item is in the tab order, so Tab from outside lands on it, and Tab again leaves the toolbar. The sequence of active indexes was 3, 2, 0, 3. Real code also moves DOM focus to the new active item after each key.' },
    ],
    hints: ['Add `count` before taking the remainder when moving backwards.'],
    explanation: 'Wrapping arithmetic keeps focus inside the widget, Home and End give fast jumps, and roving tabindex keeps exactly one item tabbable, so keyboard users move through the page efficiently.',
    skills: ['aria'],
  }),
  stepsEx({
    slug: 'worked-contrast-777', title: 'Is #777 on white readable enough?',
    prompt: 'Goal: compute the WCAG contrast ratio of grey `#777777` text on a white background and decide whether it passes AA for 16px text.',
    steps: [
      { text: 'Each channel of `#777777` is `0x77`, which is 119. Divide by 255 to get 0.4667, then linearize: `((0.4667 + 0.055) / 1.055) ** 2.4` is about 0.1845.',
        question: 'All three channels are equal. What is the relative luminance?', options: ['About 0.1845', 'About 0.4667', 'About 0.5535'], answer: 0 },
      { text: 'The weights add up to 1 (`0.2126 + 0.7152 + 0.0722`), so a pure grey\'s luminance equals its linearized channel: about 0.1845. White has luminance 1.',
        question: 'What is `(1 + 0.05) / (0.1845 + 0.05)`?', options: ['About 4.48', 'About 5.42', 'Exactly 4.5'], answer: 0 },
      { text: 'The ratio is about 4.478. Normal 16px text needs 4.5 for AA.',
        question: 'Does it pass?', options: ['Yes, it rounds to 4.5', 'No, 4.478 is below 4.5'], answer: 1 },
      { text: 'It fails, and rounding must never turn it into a pass. One step darker, `#767676`, gives about 4.54 and passes. As text of 24px or more it would pass anyway, since large text needs only 3:1.\n\n```js\nconst lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };\nconst L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);\n(L([255, 255, 255]) + 0.05) / (L([119, 119, 119]) + 0.05); // 4.478...\n```' },
    ],
    hints: ['Linearize the channel before weighting it.'],
    explanation: 'Contrast is plain arithmetic: linearize, weight, and divide with the 0.05 offsets. The famous `#777` result shows why thresholds are compared without rounding.',
    skills: ['a11y-audit'],
  }),
  stepsEx({
    slug: 'worked-audit-gate', title: 'Gating a deploy on an audit',
    prompt: 'Goal: last night\'s baseline was `{ "missing-alt": 40, "empty-link": 3 }`. Tonight\'s run is `{ "missing-alt": 35, "empty-link": 5, "duplicate-id": 1 }`. Decide whether the deploy passes a regression gate.',
    steps: [
      { text: 'Compare each rule with its own baseline, counting a missing rule as 0. `missing-alt` went from 40 to 35.',
        question: 'Is `missing-alt` a regression?', options: ['No, it improved', 'Yes, 35 issues remain'], answer: 0 },
      { text: 'It improved by 5. A gate that failed on any remaining issue would block this deploy even though it made things better, and teams would soon switch it off.',
        question: 'Which rules regressed?', options: ['`empty-link` and `duplicate-id`', 'Only `empty-link`', 'All three'], answer: 0 },
      { text: '`empty-link` rose from 3 to 5, and `duplicate-id` rose from 0 to 1. Both are regressions.',
        question: 'Does the deploy pass?', options: ['No, because there are regressions', 'Yes, because the total went down from 43 to 41'], answer: 0 },
      { text: 'The gate fails even though the total dropped, because a lower total can hide new bugs. Result:\n\n```js\n{ pass: false, regressions: ["empty-link", "duplicate-id"], improvements: ["missing-alt"] }\n```\n\nWhen the fix lands and tonight\'s numbers become the new baseline, the improvements are locked in.' },
    ],
    hints: ['Compare per rule, not totals.'],
    explanation: 'Per-rule comparison against a baseline blocks new problems without punishing old ones. Comparing totals would let one improvement hide a brand-new class of bug.',
    skills: ['a11y-audit', 'system-design'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
