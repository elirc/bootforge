import { lesson, module_, quiz, outputEx, code } from '../_lib.mjs';
import { h, J, TREE, drill, cases } from './_kit.mjs';

const ref = (l, s) => `web-a11y-html/forms/${l}/${s}`;

const TEXT_FN = "const text = (n) => (typeof n === 'string' ? n : n.children.map(text).join(''));";

// A signup form with a mix of labelled and unlabelled controls.
const SIGNUP = h('form', {},
  h('label', { for: 'email' }, 'Email'),
  h('input', { id: 'email', type: 'email' }),
  h('label', {}, 'Name ', h('input', { id: 'name', type: 'text' })),
  h('input', { id: 'phone', type: 'tel', placeholder: 'Phone' }),
  h('span', { id: 'zip-l' }, 'ZIP code'),
  h('input', { id: 'zip', 'aria-labelledby': 'zip-l' }),
  h('input', { type: 'hidden', name: 'csrf' }),
  h('textarea', { name: 'bio', 'aria-label': '  ' }),
  h('select', { id: 'plan', 'aria-label': 'Plan' }, h('option', {}, 'Free')),
  h('button', { type: 'submit' }, 'Sign up'));

// ---------- Lesson: labels-groups ----------

const labelsGroups = lesson(
  'labels-groups',
  'Labels, Fieldsets, and Legends',
  `
## Every control needs a name

When focus lands on a form control, a screen reader announces its **accessible name** and role: "Email, edit text". Without a name it says only "edit text", and the user has to guess. The name usually comes from a \`<label>\`, and there are two correct ways to associate one:

~~~html
<label for="email">Email</label> <input id="email" type="email">   <!-- explicit -->
<label>Name <input type="text"></label>                            <!-- implicit (wrapping) -->
~~~

Labels also enlarge the click target: clicking the label focuses or toggles the control, which matters on touch screens and for users with tremors.

Groups of related controls — especially radio buttons and checkboxes — need a **group name** too. Wrap them in \`<fieldset>\` with a \`<legend>\` as its first child, so the user hears "Shipping speed, group. Express, radio button, 2 of 3".

### Worked example: mapping labels to controls

~~~js
const text = (n) => (typeof n === 'string' ? n : n.children.map(text).join(''));
function labelMap(node, out = {}) {
  if (typeof node === 'string') return out;
  if (node.tag === 'label' && node.attrs.for) out[node.attrs.for] = text(node).trim();
  node.children.forEach((c) => labelMap(c, out));
  return out;
}
// labelMap(<form><label for="email">Email</label>...</form>)  ->  { email: 'Email' }
~~~

Line by line: \`text\` flattens a subtree to its words. \`labelMap\` walks the tree; every \`label\` with a \`for\` attribute records the trimmed label text under the id it points to. With that map, checking a control is one lookup: \`labels[input.attrs.id]\`. A typo in either \`for\` or \`id\` silently breaks the association — the map makes such mismatches visible.

### Common mistakes

- **Placeholder as label**: it disappears on input, often fails contrast, and is not reliably announced as a name.
- \`for\` pointing at a \`name\` instead of an \`id\`, or duplicate ids so the label hits the wrong control.
- Radio groups with a visual heading that is a \`<p>\` instead of a \`<legend>\`.
- \`aria-label\` that differs from the visible label: speech-input users say what they see ("click Email") and nothing matches.
`,
  [
    quiz({
      slug: 'quiz-placeholder-label',
      hints: ['What happens to the placeholder once the user starts typing?'],
      prompt: 'A search field has `placeholder="Search products"` and no label. What is the best fix?',
      options: [
        'Add a visible `<label for>` (or, if design truly forbids it, an `aria-label` matching the visible wording)',
        'Nothing — the placeholder is the label',
        'Add `title="Search"` and remove the placeholder, since screen readers read the title as the field\'s visible label',
        'Make the placeholder text darker',
      ],
      answer: 0,
      skills: ['accessible-forms'],
      explanation:
        'Placeholders vanish when typing starts, are frequently low-contrast, and are an unreliable naming source. A real label is persistent and programmatically associated. When a visible label is impossible, aria-label provides the name, ideally echoing the visible text.',
    }),
    quiz({
      slug: 'quiz-for-id',
      hints: ['`for` refers to one specific attribute of the target element.'],
      prompt: '`<label for="user-email">Email</label><input name="user-email" type="email">` — does the label name the input?',
      options: ['No — `for` must match the input’s `id`, and this input has no id', 'Yes — `for` matches `name`', 'Yes — labels name the next input automatically', 'Only in some browsers'],
      answer: 0,
      skills: ['accessible-forms'],
      explanation:
        '`for` refers to an element id. `name` is the key used when submitting the form, not an id. Add `id="user-email"` to the input (or wrap the input inside the label) to create the association.',
    }),
    quiz({
      slug: 'quiz-radio-fieldset',
      hints: ['The question the radios answer needs a group name.'],
      prompt: 'Three radio buttons — Standard, Express, Overnight — sit under the visual heading "Shipping speed". How should the heading be marked up?',
      options: [
        'Wrap the radios in `<fieldset>` with `<legend>Shipping speed</legend>`',
        'Use `<h3>Shipping speed</h3>` above the radios',
        'Put "Shipping speed" in each radio’s placeholder',
        'Use `<label>Shipping speed</label>` with no for attribute above the radio buttons',
      ],
      answer: 0,
      skills: ['accessible-forms'],
      explanation:
        'Each radio already has its own label ("Express"); the question they answer needs a group name. fieldset + legend provides it, so screen readers announce "Shipping speed" when focus enters the group. A heading is not associated with the controls.',
    }),
    quiz({
      slug: 'quiz-label-in-name',
      hints: ['Voice-control users speak the words they can see.'],
      difficulty: 2,
      prompt: 'A button shows the text "Send" but has `aria-label="Submit message form"`. Which users are most directly harmed?',
      options: [
        'Speech-input users who say "click Send" — the accessible name does not contain the visible text',
        'Keyboard users, who can no longer focus the button once its aria-label differs from the visible text',
        'Nobody; aria-label always improves accessibility',
        'Mouse users, who see a different label',
      ],
      answer: 0,
      skills: ['accessible-forms', 'aria'],
      explanation:
        'aria-label replaces the name computed from content. Voice-control software matches spoken words to accessible names, so "click Send" finds nothing. The rule of thumb (WCAG "label in name"): the accessible name should include the visible label text, ideally starting with it.',
    }),
    outputEx({
      slug: 'output-label-map',
      prompt: 'This snippet maps labels to control ids, then checks which inputs are labelled. Predict exactly what it prints.',
      code: code`
        const h = (tag, attrs, ...children) => ({ tag, attrs, children });
        const form = h('form', {},
          h('label', { for: 'email' }, 'Email '),
          h('input', { id: 'email' }),
          h('label', { for: 'phone' }, 'Phone'),
          h('input', { id: 'tel' }));
        const labels = {};
        for (const c of form.children) if (c.tag === 'label') labels[c.attrs.for] = c.children.join('').trim();
        for (const c of form.children) if (c.tag === 'input') console.log(c.attrs.id, '->', labels[c.attrs.id] ?? '(no label)');
      `,
      hints: ['The second label points at "phone", but the input id is "tel".'],
      skills: ['accessible-forms'],
      explanation:
        'The first label’s for matches the email input, so it prints the trimmed text. The second label says for="phone" but the input’s id is "tel" — a one-word mismatch that leaves the control unnamed even though a label sits right next to it visually.',
    }),
    cases({
      slug: 'label-map',
      title: 'Map label targets to text',
      prompt: 'Export `labelMap(tree)` returning an object mapping each `label` element’s `for` value to that label’s trimmed text content. Labels without a `for` attribute are skipped. If two labels share a `for`, the later one wins.' + TREE,
      fn: 'labelMap',
      params: 'tree',
      sol: TEXT_FN + '\n' + code`
        export function labelMap(node, out = {}) {
          if (typeof node === 'string') return out;
          if (node.tag === 'label' && node.attrs.for !== undefined) out[node.attrs.for] = text(node).trim();
          for (const c of node.children) labelMap(c, out);
          return out;
        }
      `,
      cases: [
        [[SIGNUP], { email: 'Email' }],
        [[h('div', {}, h('label', { for: 'a' }, ' First ', h('abbr', {}, 'name')), h('fieldset', {}, h('label', { for: 'b' }, 'B'), h('label', { for: 'a' }, 'Given name')))], { a: 'Given name', b: 'B' }],
        [[h('div', {}, h('fieldset', {}, h('label', { for: 'a' }, ' First ')), h('label', { for: 'a' }, 'Second ', h('b', {}, 'x')), h('label', {}, 'skip'))], {"a":"Second x"}, "nested labels, and the later label wins"],
      ],
      hints: ["Walk the whole tree; only label elements with a for attribute add an entry.", 'Recurse everywhere — labels can be nested inside fieldsets and divs.'],
      why: 'An explicit label association is just a lookup from id to text. Building the map once makes it cheap to check every control and exposes mismatches such as a label pointing at an id that does not exist.',
      skills: ['accessible-forms', 'data-transformation'],
    }),
    cases({
      slug: 'field-tree',
      title: 'Build a labelled field',
      prompt: code`
        Export \`fieldTree({ id, label, type, required })\` returning
        \`div > [label, input]\`: the label has \`{ for: id }\` and the label text; the input has \`{ id, name: id, type }\` where type
        defaults to \`"text"\`, plus \`required: ""\` when \`required\` is true. The div has \`{ class: "field" }\`.
      ` + TREE,
      fn: 'fieldTree',
      params: '{ id, label, type, required }',
      sol: code`
        export function fieldTree({ id, label, type = 'text', required = false }) {
          const attrs = { id, name: id, type };
          if (required) attrs.required = '';
          return { tag: 'div', attrs: { class: 'field' }, children: [
            { tag: 'label', attrs: { for: id }, children: [label] },
            { tag: 'input', attrs, children: [] },
          ] };
        }
      `,
      cases: [
        [[{ id: 'email', label: 'Email', type: 'email', required: true }], h('div', { class: 'field' }, h('label', { for: 'email' }, 'Email'), h('input', { id: 'email', name: 'email', type: 'email', required: '' }))],
        [[{ id: 'city', label: 'City' }], h('div', { class: 'field' }, h('label', { for: 'city' }, 'City'), h('input', { id: 'city', name: 'city', type: 'text' }))],
        [[{ id: 'nick', label: 'Nickname', required: false }], {"tag":"div","attrs":{"class":"field"},"children":[{"tag":"label","attrs":{"for":"nick"},"children":["Nickname"]},{"tag":"input","attrs":{"id":"nick","name":"nick","type":"text"},"children":[]}]}, "type defaults to text and required is off"],
      ],
      hints: ["The input attrs always have id, name and type; required is added only when it is true.", 'Destructure with defaults: type = "text", required = false.'],
      why: 'Generating label and input together from one id makes a broken association impossible: the same variable feeds both `for` and `id`. That is why component libraries take a single `id` prop for a field.',
      skills: ['accessible-forms', 'react-rendering'],
    }),
    cases({
      slug: 'radio-group',
      title: 'Build a radio group',
      prompt: code`
        Export \`radioGroup({ name, legend, options, checked })\` returning a \`fieldset\` whose first child is \`legend\` (text = legend),
        followed by one \`label\` per option. Each label wraps (implicit labelling) an input
        \`{ type: "radio", name, value: option.value }\` — plus \`checked: ""\` when \`option.value === checked\` — followed by the option’s label text.
        Example option: \`{ value: "exp", label: "Express" }\` → \`label > [input, "Express"]\`.
      ` + TREE,
      fn: 'radioGroup',
      params: '{ name, legend, options, checked }',
      sol: code`
        export function radioGroup({ name, legend, options, checked }) {
          return { tag: 'fieldset', attrs: {}, children: [
            { tag: 'legend', attrs: {}, children: [legend] },
            ...options.map((o) => {
              const attrs = { type: 'radio', name, value: o.value };
              if (o.value === checked) attrs.checked = '';
              return { tag: 'label', attrs: {}, children: [{ tag: 'input', attrs, children: [] }, o.label] };
            }),
          ] };
        }
      `,
      cases: [
        [[{ name: 'ship', legend: 'Shipping speed', options: [{ value: 'std', label: 'Standard' }, { value: 'exp', label: 'Express' }], checked: 'exp' }],
          h('fieldset', {}, h('legend', {}, 'Shipping speed'),
            h('label', {}, h('input', { type: 'radio', name: 'ship', value: 'std' }), 'Standard'),
            h('label', {}, h('input', { type: 'radio', name: 'ship', value: 'exp', checked: '' }), 'Express'))],
        [[{ name: 'size', legend: 'Size', options: [{ value: 's', label: 'Small' }], checked: null }],
          h('fieldset', {}, h('legend', {}, 'Size'), h('label', {}, h('input', { type: 'radio', name: 'size', value: 's' }), 'Small'))],
        [[{ name: 'c', legend: 'Color', options: [{ value: 'r', label: 'Red' }], checked: 'none' }], {"tag":"fieldset","attrs":{},"children":[{"tag":"legend","attrs":{},"children":["Color"]},{"tag":"label","attrs":{},"children":[{"tag":"input","attrs":{"type":"radio","name":"c","value":"r"},"children":[]},"Red"]}]}, "no option matches checked"],
      ],
      hints: ['The legend must be the first child of the fieldset.', 'Spread the mapped labels after the legend.'],
      why: 'The legend names the group, each wrapping label names its radio, and a shared `name` makes them mutually exclusive and arrow-key navigable as one group. All three pieces come from data, so none can be forgotten.',
      skills: ['accessible-forms', 'react-rendering'],
    }),
    cases({
      slug: 'unique-ids',
      title: 'Generate unique field ids',
      prompt: code`
        Export \`uniqueIds(labels)\` returning one id per label: lowercase it, replace every run of characters other than a–z and 0–9
        with \`-\`, strip leading/trailing \`-\` (use \`"field"\` if nothing is left). If the id is already used, append \`-2\`, \`-3\`, …
        choosing the smallest suffix not yet used.
      `,
      fn: 'uniqueIds',
      params: 'labels',
      sol: code`
        export function uniqueIds(labels) {
          const used = new Set();
          return labels.map((label) => {
            const base = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'field';
            let id = base;
            for (let n = 2; used.has(id); n++) id = base + '-' + n;
            used.add(id);
            return id;
          });
        }
      `,
      cases: [
        [[['Email address', 'Phone']], ['email-address', 'phone']],
        [[['Name', 'Name', 'name!']], ['name', 'name-2', 'name-3']],
        [[['A 2', 'A', 'A']], ['a-2', 'a', 'a-3']],
        [[['???', '']], ['field', 'field-2']],
      ],
      hints: ['Keep a Set of ids already handed out.', 'Loop the suffix upward until the candidate is free.'],
      why: 'Labels and aria references depend on ids being unique — a duplicate id makes `for` and `aria-describedby` hit the first match only. Checking the used set (not just counting repeats) also handles a label whose slug collides with a generated suffix, as in the third case.',
      skills: ['accessible-forms', 'data-transformation'],
    }),
    cases({
      slug: 'ungrouped-radios',
      title: 'Find radio groups without a legend',
      prompt: code`
        Export \`ungroupedRadios(tree)\` returning the sorted, de-duplicated \`name\`s of radio groups (inputs with \`type: "radio"\`) that have
        two or more radios, where at least one radio is NOT inside a \`fieldset\` that has a \`legend\` element as a direct child.
      ` + TREE,
      fn: 'ungroupedRadios',
      params: 'tree',
      sol: code`
        export function ungroupedRadios(tree) {
          const count = {};
          const bad = new Set();
          (function walk(node, grouped) {
            if (typeof node === 'string') return;
            let g = grouped;
            if (node.tag === 'fieldset' && node.children.some((c) => typeof c !== 'string' && c.tag === 'legend')) g = true;
            if (node.tag === 'input' && node.attrs.type === 'radio') {
              const n = node.attrs.name;
              count[n] = (count[n] ?? 0) + 1;
              if (!g) bad.add(n);
            }
            for (const c of node.children) walk(c, g);
          })(tree, false);
          return [...bad].filter((n) => count[n] >= 2).sort();
        }
      `,
      cases: [
        [[h('form', {},
          h('fieldset', {}, h('legend', {}, 'Size'), h('label', {}, h('input', { type: 'radio', name: 'size' }), 'S'), h('label', {}, h('input', { type: 'radio', name: 'size' }), 'M')),
          h('p', {}, 'Color'),
          h('input', { type: 'radio', name: 'color' }), h('input', { type: 'radio', name: 'color' }),
          h('fieldset', {}, h('div', {}, h('legend', {}, 'not direct')), h('input', { type: 'radio', name: 'wrap' }), h('input', { type: 'radio', name: 'wrap' })),
          h('input', { type: 'radio', name: 'solo' }))], ['color', 'wrap']],
        [[h('form', {}, h('input', { type: 'checkbox', name: 'x' }), h('input', { type: 'checkbox', name: 'x' }))], []],
        [[h('form', {}, h('fieldset', {}, h('div', {}, h('legend', {}, 'Size')), h('input', { type: 'radio', name: 'size' }), h('input', { type: 'radio', name: 'size' })), h('input', { type: 'radio', name: 'solo' }), h('fieldset', {}, h('legend', {}, 'Ok'), h('input', { type: 'radio', name: 'ok' }), h('input', { type: 'radio', name: 'ok' })))], ["size"], "the legend must be a direct child, and one radio is not a group"],
      ],
      hints: ['Pass a "grouped" flag down the recursion.', 'Count radios per name separately from tracking which names had an ungrouped radio.'],
      why: 'Context flows downward in a tree, so a flag passed through the recursion is the natural way to ask "am I inside a labelled fieldset?". A single radio has nothing to be grouped with, which is why the count filter excludes it.',
      skills: ['accessible-forms', 'recursion'],
    }),
    cases({
      slug: 'find-unlabeled-challenge',
      title: 'Challenge: find unlabeled controls',
      difficulty: 3,
      prompt: code`
        Export \`findUnlabeled(tree)\` returning, in document order, an identifier for every form control without an accessible name.
        Controls: \`select\`, \`textarea\`, and \`input\` except types \`hidden\`, \`submit\`, \`button\`, \`reset\`, \`image\` (a missing type means text).
        A control is labelled if ANY of these holds:
        - \`aria-label\` with non-blank text;
        - \`aria-labelledby\` listing (space-separated) at least one existing element id whose trimmed text is non-empty;
        - it has an \`id\` and some \`label\` with that \`for\` has non-empty trimmed text;
        - it sits inside a \`label\` element (implicit labelling).
        The identifier is \`attrs.id\`, else \`attrs.name\`, else the tag name. Placeholders do NOT count.
      ` + TREE,
      fn: 'findUnlabeled',
      params: 'tree',
      sol: TEXT_FN + '\n' + code`
        const SKIP = new Set(['hidden', 'submit', 'button', 'reset', 'image']);
        function index(node, ids, fors) {
          if (typeof node === 'string') return;
          if (node.attrs.id !== undefined) ids[node.attrs.id] = node;
          if (node.tag === 'label' && node.attrs.for !== undefined && text(node).trim()) fors.add(node.attrs.for);
          for (const c of node.children) index(c, ids, fors);
        }
        export function findUnlabeled(tree) {
          const ids = {};
          const fors = new Set();
          index(tree, ids, fors);
          const out = [];
          (function walk(node, inLabel) {
            if (typeof node === 'string') return;
            const isControl = node.tag === 'select' || node.tag === 'textarea' || (node.tag === 'input' && !SKIP.has(node.attrs.type ?? 'text'));
            if (isControl) {
              const a = node.attrs;
              const ok =
                (a['aria-label'] ?? '').trim() !== '' ||
                (a['aria-labelledby'] ?? '').split(' ').some((r) => r && ids[r] && text(ids[r]).trim()) ||
                (a.id !== undefined && fors.has(a.id)) ||
                inLabel;
              if (!ok) out.push(a.id ?? a.name ?? node.tag);
            }
            for (const c of node.children) walk(c, inLabel || node.tag === 'label');
          })(tree, false);
          return out;
        }
      `,
      cases: [
        [[SIGNUP], ['phone', 'bio']],
        [[h('div', {},
          h('label', { for: 'a' }, '  '), h('input', { id: 'a' }),
          h('input', { id: 'b', 'aria-labelledby': 'missing also' }), h('span', { id: 'also' }, ''),
          h('input', { id: 'c', 'aria-labelledby': 'missing t' }), h('b', { id: 't' }, 'Title'),
          h('input', { type: 'submit' }), h('input', { type: 'image', alt: 'Go' }),
          h('select', {}, h('option', {}, 'x')))], ['a', 'b', 'select']],
        [[h('label', {}, h('span', {}, 'Deep'), h('div', {}, h('textarea', { name: 'note' })))], []],
      ],
      hints: [
        'First index the tree: element by id, and which ids have a non-empty label pointing at them.',
        'Then walk again, passing down whether you are inside a label.',
        'Evaluate the four naming sources with ||; any one is enough.',
      ],
      why: 'Accessible-name checks need global knowledge (labels and labelledby targets can be anywhere) plus local context (wrapping labels). Two passes — index, then judge — keep each concern simple. Note the empty label in the second case: an association that exists but yields no text is still a missing name.',
      skills: ['accessible-forms', 'a11y-audit'],
    }),
    drill({
      slug: 'accessible-name',
      title: 'Compute an accessible name',
      prompt: code`
        Instead of a yes/no audit, compute the actual name a screen reader would announce. Export \`accessibleName(tree, id)\` for the
        element with that id (return \`null\` if no element has it). Use the first source that yields non-empty text, in this priority order:
        1. \`aria-labelledby\`: the trimmed texts of the referenced elements that exist, joined with one space (missing ids skipped);
        2. \`aria-label\`, trimmed;
        3. the text of a \`label\` whose \`for\` equals the id, trimmed;
        4. the text of the nearest ancestor \`label\`, trimmed;
        5. \`title\`, trimmed.
        If none yields text, return \`""\`.
      ` + TREE,
      fn: 'accessibleName',
      params: 'tree, id',
      sol: TEXT_FN + '\n' + code`
        export function accessibleName(tree, id) {
          const byId = {};
          const forText = {};
          let target = null;
          let ancestorLabel = null;
          (function walk(node, label) {
            if (typeof node === 'string') return;
            if (node.attrs.id !== undefined && !(node.attrs.id in byId)) byId[node.attrs.id] = node;
            if (node.tag === 'label' && node.attrs.for !== undefined) forText[node.attrs.for] = text(node).trim();
            if (node.attrs.id === id && target === null) { target = node; ancestorLabel = label; }
            const next = node.tag === 'label' ? node : label;
            for (const c of node.children) walk(c, next);
          })(tree, null);
          if (target === null) return null;
          const a = target.attrs;
          const candidates = [
            () => (a['aria-labelledby'] ?? '').split(' ').filter((r) => r && byId[r]).map((r) => text(byId[r]).trim()).filter(Boolean).join(' '),
            () => (a['aria-label'] ?? '').trim(),
            () => forText[id] ?? '',
            () => (ancestorLabel ? text(ancestorLabel).trim() : ''),
            () => (a.title ?? '').trim(),
          ];
          for (const get of candidates) {
            const name = get();
            if (name) return name;
          }
          return '';
        }
      `,
      tests: [
        ['labelledby wins and concatenates', `const t = ${J(h('div', {}, h('span', { id: 'l1' }, 'Billing '), h('span', { id: 'l2' }, ' ZIP'), h('label', { for: 'z' }, 'Zip'), h('input', { id: 'z', 'aria-labelledby': 'l1 nope l2', 'aria-label': 'ignored' })))}; assert.equal(mod.accessibleName(t, 'z'), 'Billing ZIP');`],
        ['aria-label beats a label element', `const t = ${J(h('div', {}, h('label', { for: 'q' }, 'Query'), h('input', { id: 'q', 'aria-label': ' Search ' })))}; assert.equal(mod.accessibleName(t, 'q'), 'Search');`],
        ['label[for], then wrapping label, then title', `const t = ${J(h('form', {}, h('label', { for: 'e' }, ' Email '), h('input', { id: 'e' }), h('label', {}, 'Name ', h('input', { id: 'n' })), h('input', { id: 'p', title: 'Phone', placeholder: 'ignored' })))}; assert.equal(mod.accessibleName(t, 'e'), 'Email'); assert.equal(mod.accessibleName(t, 'n'), 'Name'); assert.equal(mod.accessibleName(t, 'p'), 'Phone');`],
        ['empty sources fall through; nothing gives ""', `const t = ${J(h('div', {}, h('span', { id: 'blank' }, ' '), h('input', { id: 'x', 'aria-labelledby': 'blank', 'aria-label': '', title: 'Fallback' }), h('input', { id: 'y', placeholder: 'Not a name' })))}; assert.equal(mod.accessibleName(t, 'x'), 'Fallback'); assert.equal(mod.accessibleName(t, 'y'), '');`],
        ['unknown id → null', `assert.equal(mod.accessibleName(${J(h('div', {}))}, 'zzz'), null);`],
      ],
      hints: [
        'One walk can collect: elements by id, label text by for, the target, and the target’s nearest ancestor label.',
        'Express the priority list as an array of small functions and return the first non-empty result.',
      ],
      why: 'This is a simplified version of the W3C accessible-name computation that browsers run. The priority order explains real-world surprises: aria-labelledby silently overrides a visible label, and an empty aria-label falls through rather than blanking the name. Placeholders are deliberately absent from the list here.',
      skills: ['accessible-forms', 'aria'],
      reviewOf: ref('labels-groups', 'find-unlabeled-challenge'),
    }),
  ]
);

// ---------- Lesson: validation-schema ----------

const FIELDS = [
  { id: 'email', label: 'Email', type: 'email', required: true, hint: 'We never share it.' },
  { id: 'name', label: 'Name', required: true, minLength: 2 },
  { id: 'age', label: 'Age', type: 'number' },
];

const validationSchema = lesson(
  'validation-schema',
  'Validation Wiring and Schema-Built Forms',
  `
## Errors people can find, understand, and fix

Validation is only half done when the code knows a field is wrong. The user must also be **told** — in a way that works without sight and without color:

- \`required\` on the control, so "required" is announced along with the name.
- \`aria-invalid="true"\` on a control whose current value failed validation (not before the user has tried).
- \`aria-describedby="email-hint email-error"\`: a space-separated list of ids whose text is read after the name. Hints and error messages both go here.
- An **error summary** at the top on submit, with links to each broken field, focused so a screen reader announces it.

### Worked example: wiring one field

~~~js
function controlAttrs(field, error) {
  const ids = [];
  if (field.hint) ids.push(field.id + '-hint');
  if (error) ids.push(field.id + '-error');
  const attrs = { id: field.id, name: field.id, type: field.type ?? 'text' };
  if (field.required) attrs.required = '';
  if (error) attrs['aria-invalid'] = 'true';
  if (ids.length) attrs['aria-describedby'] = ids.join(' ');
  return attrs;
}
controlAttrs({ id: 'email', type: 'email', required: true, hint: 'Work address' }, 'Email is required');
// { id:'email', name:'email', type:'email', required:'', 'aria-invalid':'true',
//   'aria-describedby':'email-hint email-error' }
~~~

Line by line: the describedby list is built in a fixed order (hint, then error) from ids derived from the field id, so the matching \`<p id="email-hint">\` and \`<p id="email-error">\` can be generated from the same rule. \`aria-invalid\` appears only when there is an error — never \`"false"\` noise on every field. Because every attribute comes from the schema, a form of thirty fields is wired exactly as carefully as a form of one.

### Common mistakes

- Signalling errors with a red border only (color alone fails WCAG 1.4.1).
- \`aria-describedby\` pointing at an id that is not rendered (the error \`<p>\` only exists sometimes) — the reference silently resolves to nothing.
- Marking every empty field \`aria-invalid\` on page load.
- Error text like "Invalid" — say what is wrong and how to fix it: "Name must be at least 2 characters".
`,
  [
    quiz({
      slug: 'quiz-aria-invalid-when',
      hints: ['Has the user done anything yet on page load?'],
      prompt: 'When should a required email field get `aria-invalid="true"`?',
      options: [
        'After the user submits (or leaves the field) and its value fails validation',
        'On page load, because the field starts out empty and is marked required in the markup',
        'Always, so users know it can be invalid',
        'Never — `required` already covers it',
      ],
      answer: 0,
      skills: ['accessible-forms'],
      explanation:
        'aria-invalid describes the current value as wrong. Flagging untouched fields on load announces "invalid entry" before the user has done anything. Set it once validation has actually run and failed, and remove it when the value is fixed.',
    }),
    quiz({
      slug: 'quiz-describedby-multiple',
      hints: ['ID-reference attributes accept a list — what separates the items?'],
      prompt: 'A password field has a hint (`#pw-hint`) and an error message (`#pw-error`). How do you associate both?',
      options: ['`aria-describedby="pw-hint pw-error"`', 'Two separate `aria-describedby` attributes', '`aria-describedby="pw-hint,pw-error"`', '`aria-labelledby` for the hint and `title` for the error'],
      answer: 0,
      skills: ['accessible-forms', 'aria'],
      explanation:
        'ID-reference attributes take a space-separated list, read in order. An element cannot have the same attribute twice, and commas are not separators. Descriptions (hints, errors) belong in describedby; labelledby is for the name.',
    }),
    quiz({
      slug: 'quiz-error-color',
      hints: ['Consider someone who cannot see red, or cannot see the screen at all.'],
      prompt: 'A form marks invalid fields only by turning their border red. Which WCAG problem does this create?',
      options: [
        'Information conveyed by color alone — users who cannot perceive the color (or use a screen reader) miss the error',
        'Insufficient line height',
        'No problem, red is universally understood',
        'Missing page title',
      ],
      answer: 0,
      skills: ['accessible-forms'],
      explanation:
        'WCAG 1.4.1 (Use of Color) requires another cue. Add a text message associated with the field (aria-describedby), an icon with text, and aria-invalid so assistive technology announces the state.',
    }),
    quiz({
      slug: 'quiz-summary-focus',
      hints: ['If focus does not move, what does a screen reader announce?'],
      difficulty: 2,
      prompt: 'A long form is submitted with three errors. The page re-renders with an error summary at the top, but focus stays on the Submit button at the bottom. What should happen instead?',
      options: [
        'Move focus to the summary (it has tabindex="-1") so it is announced, and let its links jump to each field',
        'Leave focus on the Submit button; the red borders and inline messages are enough for every user to find the errors',
        'Move focus to the first field without any summary',
        'Show a browser alert() listing the errors',
      ],
      answer: 0,
      skills: ['accessible-forms'],
      explanation:
        'Focusing the summary tells screen-reader and keyboard users immediately that submission failed and how many problems there are; tabindex="-1" allows programmatic focus without adding a tab stop. Each link then moves the user straight to a broken field. Leaving focus at the bottom means nothing is announced at all.',
    }),
    outputEx({
      slug: 'output-describedby',
      prompt: 'This helper builds aria-describedby values. Predict exactly what it prints.',
      code: code`
        function describedBy({ id, hint, error }) {
          const ids = [];
          if (hint) ids.push(id + '-hint');
          if (error) ids.push(id + '-error');
          return ids.length ? ids.join(' ') : null;
        }
        console.log(describedBy({ id: 'pw', hint: '8+ chars', error: 'Too short' }));
        console.log(describedBy({ id: 'pw', hint: '', error: 'Too short' }));
        console.log(describedBy({ id: 'name' }));
      `,
      hints: ['An empty string is falsy.'],
      skills: ['accessible-forms'],
      explanation:
        'Ids are collected in a fixed order and joined with spaces — the exact format aria-describedby expects. With no hint and no error the helper returns null so the attribute can be omitted entirely instead of rendered empty.',
    }),
    cases({
      slug: 'validate-field',
      title: 'Validate one field',
      prompt: code`
        Export \`validateField(field, value)\` returning an error message string, or \`null\` when valid. \`field\` has \`label\` and optional
        \`required\`, \`type\` (\`"email"\` or \`"number"\`), \`minLength\`, \`pattern\` (a regex source string). Check in this order:
        1. trimmed value empty → \`"<label> is required"\` if required, otherwise \`null\` (skip other checks);
        2. type number and \`Number(value)\` is not finite → \`"<label> must be a number"\`;
        3. type email and the value does not match \`/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/\` → \`"<label> must be a valid email"\`;
        4. trimmed length below minLength → \`"<label> must be at least N characters"\`;
        5. pattern given and the whole value does not match it → \`"<label> is not in the expected format"\`.
      `,
      fn: 'validateField',
      params: 'field, value',
      sol: code`
        export function validateField(field, value) {
          const v = value.trim();
          const { label } = field;
          if (v === '') return field.required ? label + ' is required' : null;
          if (field.type === 'number' && !Number.isFinite(Number(v))) return label + ' must be a number';
          if (field.type === 'email' && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(v)) return label + ' must be a valid email';
          if (field.minLength !== undefined && v.length < field.minLength) return label + ' must be at least ' + field.minLength + ' characters';
          if (field.pattern !== undefined && !new RegExp('^(?:' + field.pattern + ')$').test(value)) return label + ' is not in the expected format';
          return null;
        }
      `,
      cases: [
        [[{ label: 'Email', required: true, type: 'email' }, '  '], 'Email is required'],
        [[{ label: 'Nickname' }, ''], null],
        [[{ label: 'Age', type: 'number' }, 'ten'], 'Age must be a number'],
        [[{ label: 'Email', type: 'email' }, 'ann@example'], 'Email must be a valid email'],
        [[{ label: 'Name', minLength: 2 }, ' A '], 'Name must be at least 2 characters'],
        [[{ label: 'ZIP', pattern: '[0-9]{5}' }, '1234a'], 'ZIP is not in the expected format'],
        [[{ label: 'ZIP', pattern: '[0-9]{5}' }, '12345'], null],
        [[{ label: 'Email', required: true, type: 'email', minLength: 3 }, 'a@b.co'], null],
      ],
      hints: ['Return as soon as one check fails.', 'Wrap the pattern as ^(?:...)$ so it must match the whole value.'],
      why: 'Ordered, early-returning checks give one clear message per field — the most fundamental problem first. Messages name the field and the fix, which is what makes them useful when read aloud out of visual context.',
      skills: ['crud-validation', 'accessible-forms'],
    }),
    cases({
      slug: 'validate-form',
      title: 'Validate a whole form',
      prompt: code`
        Export \`validateForm(fields, values)\` returning an object of errors keyed by field id (only failing fields). Each field has
        \`id\`, \`label\`, optional \`required\`, \`minLength\`, and \`match\` (the id of another field whose value must be identical).
        A missing value counts as \`""\`. Per field, first failing check wins:
        required (trimmed empty) → \`"<label> is required"\`; minLength (trimmed) → \`"<label> must be at least N characters"\`;
        match → \`"<label> must match <other field's label>"\`. Empty optional fields skip the other checks.
      `,
      fn: 'validateForm',
      params: 'fields, values',
      sol: code`
        export function validateForm(fields, values) {
          const errors = {};
          const byId = Object.fromEntries(fields.map((f) => [f.id, f]));
          for (const f of fields) {
            const v = (values[f.id] ?? '').trim();
            let msg = null;
            if (v === '') msg = f.required ? f.label + ' is required' : null;
            else if (f.minLength !== undefined && v.length < f.minLength) msg = f.label + ' must be at least ' + f.minLength + ' characters';
            else if (f.match !== undefined && (values[f.id] ?? '') !== (values[f.match] ?? '')) msg = f.label + ' must match ' + byId[f.match].label;
            if (msg) errors[f.id] = msg;
          }
          return errors;
        }
      `,
      cases: [
        [[[{ id: 'pw', label: 'Password', required: true, minLength: 8 }, { id: 'pw2', label: 'Confirm password', required: true, match: 'pw' }], { pw: 'hunter22', pw2: 'hunter2' }], { pw2: 'Confirm password must match Password' }],
        [[[{ id: 'pw', label: 'Password', required: true, minLength: 8 }, { id: 'pw2', label: 'Confirm password', required: true, match: 'pw' }], { pw: 'short' }], { pw: 'Password must be at least 8 characters', pw2: 'Confirm password is required' }],
        [[[{ id: 'nick', label: 'Nickname', minLength: 3 }], {}], {}],
      ],
      hints: ['Index fields by id so a match rule can look up the other label.', 'Use if / else-if so only the first failing check produces a message.'],
      why: 'Cross-field rules (confirmations, ranges) are why validation needs the whole form, not one value. Returning an object keyed by id is the exact shape the rendering code needs to wire each message to its control.',
      skills: ['crud-validation', 'data-transformation'],
    }),
    cases({
      slug: 'control-attrs',
      title: 'Wire a control’s ARIA attributes',
      prompt: code`
        Export \`controlAttrs(field, error)\` returning the input’s attrs: \`id\` and \`name\` (both the field id), \`type\` (default \`"text"\`),
        \`required: ""\` if required, \`"aria-invalid": "true"\` if \`error\` is a non-empty string, and \`"aria-describedby"\` listing
        \`<id>-hint\` (when \`field.hint\`) then \`<id>-error\` (when error), space-separated — omitted when empty.
      `,
      fn: 'controlAttrs',
      params: 'field, error',
      sol: code`
        export function controlAttrs(field, error) {
          const ids = [];
          if (field.hint) ids.push(field.id + '-hint');
          if (error) ids.push(field.id + '-error');
          const attrs = { id: field.id, name: field.id, type: field.type ?? 'text' };
          if (field.required) attrs.required = '';
          if (error) attrs['aria-invalid'] = 'true';
          if (ids.length) attrs['aria-describedby'] = ids.join(' ');
          return attrs;
        }
      `,
      cases: [
        [[FIELDS[0], 'Email is required'], { id: 'email', name: 'email', type: 'email', required: '', 'aria-invalid': 'true', 'aria-describedby': 'email-hint email-error' }],
        [[FIELDS[0], null], { id: 'email', name: 'email', type: 'email', required: '', 'aria-describedby': 'email-hint' }],
        [[FIELDS[2], 'Age must be a number'], { id: 'age', name: 'age', type: 'number', 'aria-invalid': 'true', 'aria-describedby': 'age-error' }],
        [[FIELDS[1], ''], { id: 'name', name: 'name', type: 'text', required: '' }],
      ],
      hints: ["Start from the attributes every input has, then add the optional ones one condition at a time.", 'Collect describedby ids in an array and join at the end.'],
      why: 'Deriving every reference from the field id guarantees the control points at elements the renderer will produce with the same ids. Attributes are added only when meaningful, so the markup stays quiet for valid fields.',
      skills: ['accessible-forms', 'aria'],
    }),
    cases({
      slug: 'error-summary',
      title: 'Error summary with links',
      prompt: code`
        Export \`errorSummary(fields, errors)\` returning \`null\` when \`errors\` has no keys. Otherwise return
        \`div{ role: "alert", tabindex: "-1" } > [h2, ul]\`: the h2 says \`"There is 1 problem"\` or \`"There are N problems"\`; the ul has one
        \`li > a{ href: "#<id>" }\` per error, text = the message, ordered by the field order in \`fields\` (errors for unknown ids are ignored).
      ` + TREE,
      fn: 'errorSummary',
      params: 'fields, errors',
      sol: code`
        export function errorSummary(fields, errors) {
          const items = fields.filter((f) => errors[f.id]).map((f) => ({ tag: 'li', attrs: {}, children: [{ tag: 'a', attrs: { href: '#' + f.id }, children: [errors[f.id]] }] }));
          if (items.length === 0) return null;
          const title = items.length === 1 ? 'There is 1 problem' : 'There are ' + items.length + ' problems';
          return { tag: 'div', attrs: { role: 'alert', tabindex: '-1' }, children: [
            { tag: 'h2', attrs: {}, children: [title] },
            { tag: 'ul', attrs: {}, children: items },
          ] };
        }
      `,
      cases: [
        [[FIELDS, { age: 'Age must be a number', email: 'Email is required' }], h('div', { role: 'alert', tabindex: '-1' }, h('h2', {}, 'There are 2 problems'),
          h('ul', {}, h('li', {}, h('a', { href: '#email' }, 'Email is required')), h('li', {}, h('a', { href: '#age' }, 'Age must be a number'))))],
        [[FIELDS, { name: 'Name is required', ghost: 'x' }], h('div', { role: 'alert', tabindex: '-1' }, h('h2', {}, 'There is 1 problem'), h('ul', {}, h('li', {}, h('a', { href: '#name' }, 'Name is required'))))],
        [[FIELDS, {}], null],
      ],
      hints: ["No errors means no summary. Otherwise the heading wording depends on the count, and the list order follows the form.", 'Iterate fields (not the errors object) to get a stable, visual order.'],
      why: 'The summary is announced immediately (role="alert"), can receive focus programmatically (tabindex="-1"), and each link jumps straight to the broken field. Ordering by the form’s field order matches what sighted users see.',
      skills: ['accessible-forms', 'react-rendering'],
    }),
    cases({
      slug: 'build-form-challenge',
      title: 'Challenge: render a form from a schema',
      difficulty: 3,
      prompt: code`
        Export \`buildForm(fields, values, errors)\` returning \`form{ novalidate: "" }\` whose children are, in order:
        1. the error summary (exactly as in the previous drill) when there are errors;
        2. for each field, \`div{ class: "field" }\` containing:
           - \`label{ for: id }\` with text = label, plus \`" (required)"\` when required;
           - when \`field.hint\`: \`p{ id: "<id>-hint", class: "hint" }\` with the hint;
           - \`input\` with the attrs from \`controlAttrs\` (previous drills) plus \`value: String(values[id])\` when \`values[id]\` is not undefined;
           - when there is an error: \`p{ id: "<id>-error", class: "error" }\` with the message;
        3. \`button{ type: "submit" }\` with text \`"Submit"\`.
      ` + TREE,
      fn: 'buildForm',
      params: 'fields, values, errors',
      sol: code`
        const el = (tag, attrs, children = []) => ({ tag, attrs, children });
        function controlAttrs(field, error) {
          const ids = [];
          if (field.hint) ids.push(field.id + '-hint');
          if (error) ids.push(field.id + '-error');
          const attrs = { id: field.id, name: field.id, type: field.type ?? 'text' };
          if (field.required) attrs.required = '';
          if (error) attrs['aria-invalid'] = 'true';
          if (ids.length) attrs['aria-describedby'] = ids.join(' ');
          return attrs;
        }
        function errorSummary(fields, errors) {
          const items = fields.filter((f) => errors[f.id]).map((f) => el('li', {}, [el('a', { href: '#' + f.id }, [errors[f.id]])]));
          if (items.length === 0) return null;
          const title = items.length === 1 ? 'There is 1 problem' : 'There are ' + items.length + ' problems';
          return el('div', { role: 'alert', tabindex: '-1' }, [el('h2', {}, [title]), el('ul', {}, items)]);
        }
        export function buildForm(fields, values, errors) {
          const children = [];
          const summary = errorSummary(fields, errors);
          if (summary) children.push(summary);
          for (const f of fields) {
            const error = errors[f.id];
            const parts = [el('label', { for: f.id }, [f.label + (f.required ? ' (required)' : '')])];
            if (f.hint) parts.push(el('p', { id: f.id + '-hint', class: 'hint' }, [f.hint]));
            const attrs = controlAttrs(f, error);
            if (values[f.id] !== undefined) attrs.value = String(values[f.id]);
            parts.push(el('input', attrs));
            if (error) parts.push(el('p', { id: f.id + '-error', class: 'error' }, [error]));
            children.push(el('div', { class: 'field' }, parts));
          }
          children.push(el('button', { type: 'submit' }, ['Submit']));
          return el('form', { novalidate: '' }, children);
        }
      `,
      cases: [
        [[FIELDS, { name: 'A', age: 30 }, { email: 'Email is required', name: 'Name must be at least 2 characters' }], h('form', { novalidate: '' },
          h('div', { role: 'alert', tabindex: '-1' }, h('h2', {}, 'There are 2 problems'), h('ul', {},
            h('li', {}, h('a', { href: '#email' }, 'Email is required')),
            h('li', {}, h('a', { href: '#name' }, 'Name must be at least 2 characters')))),
          h('div', { class: 'field' },
            h('label', { for: 'email' }, 'Email (required)'),
            h('p', { id: 'email-hint', class: 'hint' }, 'We never share it.'),
            h('input', { id: 'email', name: 'email', type: 'email', required: '', 'aria-invalid': 'true', 'aria-describedby': 'email-hint email-error' }),
            h('p', { id: 'email-error', class: 'error' }, 'Email is required')),
          h('div', { class: 'field' },
            h('label', { for: 'name' }, 'Name (required)'),
            h('input', { id: 'name', name: 'name', type: 'text', required: '', 'aria-invalid': 'true', 'aria-describedby': 'name-error', value: 'A' }),
            h('p', { id: 'name-error', class: 'error' }, 'Name must be at least 2 characters')),
          h('div', { class: 'field' },
            h('label', { for: 'age' }, 'Age'),
            h('input', { id: 'age', name: 'age', type: 'number', value: '30' })),
          h('button', { type: 'submit' }, 'Submit'))],
        [[[{ id: 'q', label: 'Search' }], {}, {}], h('form', { novalidate: '' },
          h('div', { class: 'field' }, h('label', { for: 'q' }, 'Search'), h('input', { id: 'q', name: 'q', type: 'text' })),
          h('button', { type: 'submit' }, 'Submit'))],
        [[[{ id: 'qty', label: 'Quantity', type: 'number' }], { qty: 0 }, {}], {"tag":"form","attrs":{"novalidate":""},"children":[{"tag":"div","attrs":{"class":"field"},"children":[{"tag":"label","attrs":{"for":"qty"},"children":["Quantity"]},{"tag":"input","attrs":{"id":"qty","name":"qty","type":"number","value":"0"},"children":[]}]},{"tag":"button","attrs":{"type":"submit"},"children":["Submit"]}]}, "no errors and a zero value"],
      ],
      hints: [
        'Paste in controlAttrs and errorSummary from the earlier drills — composition is the point.',
        'Build each field’s children array conditionally: label, optional hint, input, optional error.',
        'Add value to the attrs only when values has an entry for the id (0 must still render as "0").',
      ],
      why: 'A schema-driven renderer makes accessible wiring the default: every hint and error gets a stable id, every describedby points at an element that is actually rendered, and the required state is both announced (`required`) and visible ("(required)"). `novalidate` hands validation to your code so messages are consistent and associated.',
      skills: ['accessible-forms', 'react-rendering'],
    }),
    cases({
      slug: 'audit-describedby',
      title: 'Audit description wiring',
      prompt: code`
        Check wiring on markup someone else wrote. Export \`auditDescribedBy(tree)\` returning issue strings in document order. For each element:
        - for every id in its (space-separated) \`aria-describedby\` that matches no element id in the tree, push \`"missing-ref:<who>-><ref>"\`;
        - if it has \`aria-invalid: "true"\` but no non-blank \`aria-describedby\`, push \`"invalid-without-message:<who>"\`.
        \`<who>\` is \`attrs.id\`, else \`attrs.name\`, else the tag. Missing-ref issues for an element come before its invalid issue.
      ` + TREE,
      fn: 'auditDescribedBy',
      params: 'tree',
      sol: code`
        export function auditDescribedBy(tree) {
          const ids = new Set();
          (function collect(n) {
            if (typeof n === 'string') return;
            if (n.attrs.id !== undefined) ids.add(n.attrs.id);
            n.children.forEach(collect);
          })(tree);
          const out = [];
          (function walk(n) {
            if (typeof n === 'string') return;
            const who = n.attrs.id ?? n.attrs.name ?? n.tag;
            const refs = (n.attrs['aria-describedby'] ?? '').split(' ').filter(Boolean);
            for (const r of refs) if (!ids.has(r)) out.push('missing-ref:' + who + '->' + r);
            if (n.attrs['aria-invalid'] === 'true' && refs.length === 0) out.push('invalid-without-message:' + who);
            n.children.forEach(walk);
          })(tree);
          return out;
        }
      `,
      cases: [
        [[h('form', {},
          h('input', { id: 'email', 'aria-invalid': 'true', 'aria-describedby': 'email-hint email-error' }),
          h('p', { id: 'email-hint' }, 'Work email'),
          h('input', { name: 'zip', 'aria-invalid': 'true', 'aria-describedby': '  ' }),
          h('textarea', { 'aria-describedby': 'gone' }))], ['missing-ref:email->email-error', 'invalid-without-message:zip', 'missing-ref:textarea->gone']],
        [[h('form', {}, h('input', { id: 'a', 'aria-invalid': 'false' }), h('input', { id: 'b', 'aria-describedby': 'a' }))], []],
        [[h('div', {}, h('input', { name: 'q', 'aria-invalid': 'true', 'aria-describedby': ' q-err  nope ' }), h('select', { 'aria-invalid': 'true' }), h('p', { id: 'q-err' }, 'bad'))], ["missing-ref:q->nope","invalid-without-message:select"], "forward references, extra spaces, and the name and tag fallbacks"],
      ],
      hints: ['Collect all ids first; references may point forward in the document.', 'Split on spaces and drop empty strings before checking.'],
      why: 'Broken id references fail silently — nothing renders wrong, the description just is not read. A dedicated audit catches the most common cause: an error paragraph that only renders conditionally while the control still references it (or the reverse).',
      skills: ['accessible-forms', 'a11y-audit'],
      reviewOf: ref('validation-schema', 'build-form-challenge'),
    }),
  ]
);

export default module_('forms', 'Accessible Forms', [labelsGroups, validationSchema]);
