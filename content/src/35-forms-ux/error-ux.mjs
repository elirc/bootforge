import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested, ASYNC_KIT } from './_kit.mjs';

const C = 'forms-ux/error-ux';

// ---------------------------------------------------------------- Lesson 1

const messages = lesson('message-design', 'Writing Error Messages People Can Act On', `
## An error message is a tiny piece of UI

A user who sees an error wants to know two things: **what is wrong** and **what to do about it**. Most bad messages fail one of these.

| Bad | Better |
|---|---|
| Invalid input | Enter a date like 17/10/2026 |
| Error 422: VALIDATION_FAILED | Enter your postcode |
| Password does not meet requirements | Use at least 8 characters, including a number |
| You forgot the email!!! | Enter your email address |

Good messages are **specific** (name the field and the rule), **constructive** (say how to fix it), **calm** (no blame, no shouting, no exclamation marks), and **in the user's language** (no codes or field ids). Show the rules *before* the user fails them, as a hint under the label, and the error mostly confirms what the hint already said.

### Message catalogs

Validation code should not build sentences. It returns **codes with parameters**, such as \`{ code: 'too_short', params: { min: 8 } }\`, and a **catalog** turns them into words:

\`\`\`js
const catalog = {
  required: 'Enter your {label}',
  too_short: '{label} must be at least {min} characters',
};
function formatMessage(template, params) {
  return template.replace(/\\{(\\w+)\\}/g, (whole, key) => (key in params ? String(params[key]) : whole));
}
formatMessage(catalog.too_short, { label: 'Password', min: 8 });
// 'Password must be at least 8 characters'
\`\`\`

1. The regular expression finds every \`{word}\` placeholder (the \`g\` flag means all of them, not just the first).
2. The callback looks up each key in \`params\`; unknown placeholders are left as they are, which makes a missing parameter easy to spot in testing.
3. Translators edit the catalog, not your validation code, and one catalog per locale gives you internationalization for free.

### Timing

"Reward early, punish late": remove an error **as soon as** the input becomes valid, but only add one after the user has finished with the field. That is the touched rule from the first module, seen from the user's side.

### Common mistakes

- Generic messages ("Invalid") that leave the user guessing which rule they broke.
- Building messages by string concatenation inside validators, which makes translation impossible.
- Grammar bugs such as "1 characters"; plural rules belong in the catalog.
- Exposing internal names: "first_name is required" instead of "Enter your first name".
`, [
  quiz({
    slug: 'quiz-best-message',
    prompt: 'A user typed `31/02/2026` into a date-of-birth field. Which message is best?',
    options: [
      'Date of birth must be a real date, for example 27/03/1990',
      'Invalid date',
      'Error: DATE_PARSE_FAILED',
      'You entered a wrong date! Please check the field and try again.',
    ],
    answer: 0,
    hints: ['Which one tells the user how to fix it?'],
    explanation: 'The first option names the field, says what is wrong, and shows a valid example. "Invalid date" says nothing about how to fix it, the code is meaningless to users, and the last one blames and shouts.',
  }),
  flashcard({
    slug: 'card-reward-early',
    front: 'What does "reward early, punish late" mean for inline validation?',
    back: 'Remove an error the moment the input becomes valid (reward early), but wait until the user has finished with a field, usually on blur or submit, before showing a new error (punish late).',
    explanation: 'It keeps the form quiet while the user types and gives instant relief once a problem is fixed.',
  }),
  stepsEx({
    slug: 'worked-rewrite-message',
    title: 'Rewriting a server error for humans',
    prompt: 'The API returns `{ field: "postcode", code: "PATTERN_MISMATCH", pattern: "^[A-Z]{1,2}\\\\d" }`. Turn it into something a user can act on.',
    steps: [
      { text: 'Showing the raw code ("PATTERN_MISMATCH") or the regular expression helps nobody. Start with the field name in plain words.',
        question: 'What should the message lead with?', options: ['The field in user terms, such as "Postcode"', 'The regular expression the field failed', 'The HTTP status code'], answer: 0 },
      { text: 'Lead with "Postcode". Next, state what is wrong in terms of the user\'s input, not the rule implementation.',
        question: 'Which wording fits best?', options: ['"Enter a real postcode"', '"Postcode failed regex"', '"Postcode error"'], answer: 0 },
      { text: '"Enter a real postcode" is a clear instruction. One more piece makes it actionable: an example of the expected shape.',
        question: 'Where should this text live in the code?', options: ['In a message catalog keyed by the code, with the field label as a parameter', 'Hard-coded in the server', 'Inside the regular expression, as a named group for each rule'], answer: 0 },
      { text: 'Final catalog entry: `PATTERN_MISMATCH: "Enter a real {label}, like {example}"`, rendered as "Enter a real postcode, like SW1A 1AA". The server sends codes; the client chooses words, so the message can be translated and improved without touching validation.' },
    ],
    hints: ['Users never need to see codes or patterns.'],
    explanation: 'A good message names the field, says what to do, and often gives an example. Keeping the words in a catalog keyed by code separates the rule (server or schema) from the copy (designers, translators).',
    skills: ['forms', 'error-contracts'],
  }),
  drill({
    slug: 'format-message', title: 'Fill in placeholders', difficulty: 1,
    prompt: 'Export `formatMessage(template, params)`. Replace every `{key}` placeholder (word characters only) with `String(params[key])`. Leave a placeholder unchanged when `params` has no such key.',
    fn: 'formatMessage', params: 'template, params',
    sol: code`
      export function formatMessage(template, params) {
        return template.replace(/\\{(\\w+)\\}/g, (whole, key) => (key in params ? String(params[key]) : whole));
      }`,
    cases: [
      [['{label} must be at least {min} characters', { label: 'Password', min: 8 }], 'Password must be at least 8 characters'],
      [['Between {min} and {max}', { min: 2, max: 10 }], 'Between 2 and 10'],
      [['Hello {name}', {}], 'Hello {name}'],
      [['{n} of {n} left', { n: 0 }], '0 of 0 left'],
      [['No placeholders', { x: 1 }], 'No placeholders'],
    ],
    hints: ['`String.prototype.replace` with a global regex and a callback.', 'Use `key in params` so a value of `0` still counts.'],
    why: 'The global flag replaces every placeholder, and the callback lets you decide per key. Checking `in` rather than truthiness keeps values like `0` and `""`, while unknown keys stay visible so a missing parameter is caught in testing instead of printing "undefined".',
    skills: ['regex-basics'],
  }),
  drill({
    slug: 'message-for', title: 'Codes to messages through a catalog',
    prompt: 'Export `messageFor(issue, catalog, label)`. `issue` is `{ code, params }` (`params` may be missing). Look up `catalog[issue.code]`, falling back to `catalog.default`. Fill `{label}` with `label` and any other `{key}` from `params`. Unknown placeholders stay as they are.',
    fn: 'messageFor', params: 'issue, catalog, label',
    sol: code`
      export function messageFor(issue, catalog, label) {
        const template = catalog[issue.code] ?? catalog.default;
        const params = { label, ...(issue.params ?? {}) };
        return template.replace(/\\{(\\w+)\\}/g, (whole, key) => (key in params ? String(params[key]) : whole));
      }`,
    cases: [
      [[{ code: 'required' }, { required: 'Enter your {label}', default: 'Check your {label}' }, 'email address'], 'Enter your email address'],
      [[{ code: 'too_short', params: { min: 8 } }, { too_short: '{label} must be at least {min} characters', default: 'x' }, 'Password'], 'Password must be at least 8 characters'],
      [[{ code: 'weird' }, { default: 'Check your {label}' }, 'postcode'], 'Check your postcode'],
      [[{ code: 'range', params: { min: 1 } }, { range: '{label}: {min} to {max}', default: '' }, 'Quantity'], 'Quantity: 1 to {max}'],
    ],
    hints: ['Merge `label` into the params, then reuse the placeholder logic.', "`const template = catalog[issue.code] ?? catalog.default;` then replace each `{name}` with `{ ...issue.params, label }[name]`; `params` may be missing, so default it to `{}`."],
    why: 'Validators return codes, catalogs own the words. A default entry guarantees every code produces something readable, and treating the label as one more parameter lets the same template work for every field.',
  }),
  drill({
    slug: 'plural-messages', title: 'Plural-aware templates',
    prompt: [
      'Export `pluralFormat(template, params)`. Support two placeholder forms:',
      '- `{key}`: replaced with `String(params[key])`.',
      '- `{key, plural, one {...} other {...}}`: choose the `one` branch when `params[key] === 1`, otherwise `other`, and replace `#` inside the branch with the number.',
      'Branches never contain braces. Leave unknown simple placeholders unchanged.',
    ].join('\n'),
    fn: 'pluralFormat', params: 'template, params',
    sol: code`
      export function pluralFormat(template, params) {
        const plural = template.replace(/\\{(\\w+), plural, one \\{([^}]*)\\} other \\{([^}]*)\\}\\}/g, (whole, key, one, other) => {
          const n = params[key];
          return (n === 1 ? one : other).replace(/#/g, String(n));
        });
        return plural.replace(/\\{(\\w+)\\}/g, (whole, key) => (key in params ? String(params[key]) : whole));
      }`,
    cases: [
      [['Must be at least {min, plural, one {# character} other {# characters}}', { min: 1 }], 'Must be at least 1 character'],
      [['Must be at least {min, plural, one {# character} other {# characters}}', { min: 8 }], 'Must be at least 8 characters'],
      [['{count, plural, one {There is # problem} other {There are # problems}} in {form}', { count: 3, form: 'Signup' }], 'There are 3 problems in Signup'],
      [['{count, plural, one {# file} other {# files}} too many', { count: 0 }], '0 files too many'],
    ],
    hints: ['Replace the plural form first, then the simple placeholders.', '`[^}]*` captures a branch that contains no closing brace.'],
    why: 'This is a tiny slice of ICU MessageFormat, which real i18n libraries use. Putting plural rules in the template means "1 characters" can never happen, and languages with different plural rules can supply their own branches without code changes.',
    skills: ['regex-basics'],
  }),
  drill({
    slug: 'localize', title: 'Locale fallback chain',
    prompt: 'Export `localize(code, locale, catalogs)`. `catalogs` maps locale tags to `{ code: message }`. Try the full locale (`"fr-CA"`), then its language (`"fr"`), then `"en"`, and return the first message found. If none has it, return the code itself.',
    fn: 'localize', params: 'code, locale, catalogs',
    sol: code`
      export function localize(code, locale, catalogs) {
        const chain = [locale, locale.split('-')[0], 'en'];
        for (const tag of chain) {
          const msg = catalogs[tag]?.[code];
          if (msg !== undefined) return msg;
        }
        return code;
      }`,
    cases: [
      [['required', 'fr-CA', { 'fr-CA': { required: 'Champ requis (CA)' }, fr: { required: 'Champ requis' }, en: { required: 'Required' } }], 'Champ requis (CA)'],
      [['required', 'fr-CA', { fr: { required: 'Champ requis' }, en: { required: 'Required' } }], 'Champ requis'],
      [['too_long', 'de-AT', { de: {}, en: { too_long: 'Too long' } }], 'Too long'],
      [['mystery', 'es', { en: {} }], 'mystery'],
    ],
    hints: ['Build the chain of tags, then loop.', 'Optional chaining handles a missing catalog.'],
    why: 'Regional catalogs usually override only a few strings, so falling back to the base language and then to English fills the gaps. Returning the code as the last resort makes missing translations visible instead of showing an empty error.',
  }),
  drill({
    slug: 'lint-message', title: 'Lint your error copy',
    prompt: [
      'Export `lintMessage(msg)` returning a list of problem ids, in this order, for checks that fail:',
      '- `"vague"`: the whole message is "invalid", "error", "wrong", or "invalid input" (any case, optional trailing period).',
      '- `"shouting"`: the message has more than 3 letters and no lowercase letters, or contains `"!"`.',
      '- `"blame"`: contains "you failed", "you forgot", or "you didn\'t" (any case).',
      '- `"jargon"`: contains a 3-digit status code (as a whole word), `null`, `undefined`, `NaN`, or an uppercase snake-case token like `EMAIL_TAKEN`.',
    ].join('\n'),
    fn: 'lintMessage', params: 'msg',
    sol: code`
      export function lintMessage(msg) {
        const out = [];
        if (/^(invalid|error|wrong|invalid input)\\.?$/i.test(msg.trim())) out.push('vague');
        const letters = msg.replace(/[^a-z]/gi, '');
        if ((letters.length > 3 && !/[a-z]/.test(msg)) || msg.includes('!')) out.push('shouting');
        if (/\\byou (failed|forgot|didn't)\\b/i.test(msg)) out.push('blame');
        if (/\\b\\d{3}\\b|\\bnull\\b|\\bundefined\\b|\\bNaN\\b|\\b[A-Z]+_[A-Z_]+\\b/.test(msg)) out.push('jargon');
        return out;
      }`,
    cases: [
      [['Invalid input.'], ['vague']],
      [['ENTER YOUR NAME'], ['shouting']],
      [['You forgot the email!'], ['shouting', 'blame']],
      [['Error 422: EMAIL_TAKEN'], ['jargon']],
      [['Expected string, got undefined'], ['jargon']],
      [['Enter an email address, like name@example.com'], []],
      [['OK'], []],
    ],
    hints: ['One regular expression per check keeps it readable.', 'For shouting, strip non-letters first and count what remains.'],
    why: 'Copy quality can be checked like code. A lint step in tests catches messages that leak internals (status codes, `undefined`) or speak to users in a hostile tone before anyone ships them.',
    skills: ['regex-basics'],
  }),
  drill({
    slug: 'describe-constraints', title: 'Tell people the rules up front',
    prompt: [
      'Export `describeConstraints(c)` to build the hint text shown under a label before the user types. `c` may have `min`, `max` (characters), `digit`, `upper`, `symbol` (booleans). Build parts in this order and join with `", "`:',
      '- length: `"8 to 64 characters"` when both, `"At least 8 characters"` or `"Up to 64 characters"` when one (`"character"` when the number is 1).',
      '- then `"one number"`, `"one uppercase letter"`, `"one symbol"` for each true flag.',
      'If there is a length part, the flag parts are introduced with `"including "` before the first flag. Capitalize the first letter of the result. Return `""` when there are no constraints.',
    ].join('\n'),
    fn: 'describeConstraints', params: 'c',
    sol: code`
      const chars = (n) => n + (n === 1 ? ' character' : ' characters');
      export function describeConstraints(c) {
        let length = '';
        if (c.min !== undefined && c.max !== undefined) length = c.min + ' to ' + chars(c.max);
        else if (c.min !== undefined) length = 'at least ' + chars(c.min);
        else if (c.max !== undefined) length = 'up to ' + chars(c.max);
        const flags = [];
        if (c.digit) flags.push('one number');
        if (c.upper) flags.push('one uppercase letter');
        if (c.symbol) flags.push('one symbol');
        const parts = [];
        if (length) parts.push(length);
        if (flags.length) {
          if (length) flags[0] = 'including ' + flags[0];
          parts.push(...flags);
        }
        const text = parts.join(', ');
        return text ? text[0].toUpperCase() + text.slice(1) : '';
      }`,
    cases: [
      [[{ min: 8, max: 64 }], '8 to 64 characters'],
      [[{ min: 8, digit: true }], 'At least 8 characters, including one number'],
      [[{ max: 1 }], 'Up to 1 character'],
      [[{ min: 12, digit: true, upper: true, symbol: true }], 'At least 12 characters, including one number, one uppercase letter, one symbol'],
      [[{ upper: true }], 'One uppercase letter'],
      [[{}], ''],
    ],
    hints: ['Build the length part and the flag parts separately, then join.', 'Capitalize at the very end.'],
    why: 'Hints prevent errors instead of reporting them. Generating the hint from the same constraints the validator uses keeps the promise and the check in sync, and the plural helper avoids "1 characters".',
  }),
  parsonsEx({
    slug: 'parsons-message-for', title: 'Catalog lookup with a fallback',
    prompt: 'Arrange the lines into `messageFor(issue, catalog, label)`.',
    lines: [
      'function messageFor(issue, catalog, label) {',
      '  const params = { label, ...issue.params };',
      '  const message = (catalog[issue.code] ?? catalog.default).replace(/\\{(\\w+)\\}/g, (whole, key) =>',
      '    key in params ? String(params[key]) : whole);',
      '  return message;',
      '}',
    ],
    distractors: ['  const message = (catalog[issue.code] ?? catalog.default).replace(/\\{(\\w+)\\}/, (whole, key) =>'],
    hints: ['A message can contain more than one placeholder.'],
    explanation: 'The label is merged into the params, the template comes from the catalog with a default fallback, and one global replace fills every placeholder before the result is returned. The distractor lacks the `g` flag, so only the first placeholder would be replaced.',
    skills: ['regex-basics'],
  }),
  spotEx({
    slug: 'spot-first-placeholder', title: 'Half-filled message',
    prompt: '`formatMessage("Between {min} and {max} characters", { min: 2, max: 10 })` returns `"Between 2 and {max} characters"`. Click the buggy line.',
    code: code`
      function formatMessage(template, params) {
        const pattern = /\\{(\\w+)\\}/;
        return template.replace(pattern, (whole, key) => {
          if (key in params) return String(params[key]);
          return whole;
        });
      }`,
    bugLines: [2],
    hints: ['How many matches does `replace` handle without a flag?'],
    explanation: 'Line 2 builds the regular expression without the `g` flag, so `replace` only handles the first match. Use `/\\{(\\w+)\\}/g` to replace every placeholder.',
    skills: ['debugging', 'regex-basics'],
  }),
  matchEx({
    slug: 'match-message-fixes', title: 'Diagnose the message',
    prompt: 'Match each weak message with what is wrong with it.',
    pairs: [
      ['"Invalid input"', 'Does not say which rule failed or how to fix it'],
      ['"first_name is required"', 'Leaks an internal field name'],
      ['"Must be at least 1 characters"', 'Wrong plural form'],
      ['"YOU MUST ACCEPT THE TERMS!!!"', 'Shouts at the user'],
      ['"Error 500"', 'Shows a status code instead of next steps'],
    ],
    hints: ['Each message breaks a different rule.'],
    explanation: 'Good copy is specific, uses the words on the label, is grammatical for every number, stays calm, and tells the user what to do next. Each example breaks exactly one of those.',
  }),
  drill({
    slug: 'build-messages', title: 'Challenge: from issues to on-screen messages', difficulty: 3,
    prompt: [
      'Export `buildMessages(issues, { catalogs, locale, labels })`. Each issue is `{ path, code, params? }`. Return `{ [path]: message }`, keeping the first issue per path.',
      '- **Template**: look up `code` with the locale chain (full locale, language, `"en"`); if nothing is found, use the same chain for `"default"`.',
      '- **Label**: `labels[path]`, otherwise humanize the last path segment that is not a number: split camelCase into words, lowercase them, and capitalize the first letter (`"items.1.unitPrice"` gives `"Unit price"`).',
      '- **Fill**: first `{key, plural, one {...} other {...}}` forms (with `#` as the number), then simple `{key}` placeholders from `{ label, ...params }`. Unknown placeholders stay.',
    ].join('\n'),
    fn: 'buildMessages', params: 'issues, { catalogs, locale, labels }',
    sol: code`
      function lookup(code, locale, catalogs) {
        for (const tag of [locale, locale.split('-')[0], 'en']) {
          const msg = catalogs[tag]?.[code];
          if (msg !== undefined) return msg;
        }
        return undefined;
      }
      function humanize(path) {
        const seg = path.split('.').filter((s) => !/^\\d+$/.test(s)).pop() ?? path;
        const words = seg.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
        return words[0].toUpperCase() + words.slice(1);
      }
      function fill(template, params) {
        const plural = template.replace(/\\{(\\w+), plural, one \\{([^}]*)\\} other \\{([^}]*)\\}\\}/g, (w, key, one, other) =>
          (params[key] === 1 ? one : other).replace(/#/g, String(params[key])));
        return plural.replace(/\\{(\\w+)\\}/g, (w, key) => (key in params ? String(params[key]) : w));
      }
      export function buildMessages(issues, { catalogs, locale, labels }) {
        const out = {};
        for (const issue of issues) {
          if (issue.path in out) continue;
          const template = lookup(issue.code, locale, catalogs) ?? lookup('default', locale, catalogs);
          const label = labels[issue.path] ?? humanize(issue.path);
          out[issue.path] = fill(template, { label, ...(issue.params ?? {}) });
        }
        return out;
      }`,
    cases: [
      [[[{ path: 'email', code: 'required' }], { catalogs: { en: { required: 'Enter your {label}', default: 'Check {label}' } }, locale: 'en', labels: { email: 'email address' } }],
        { email: 'Enter your email address' }],
      [[[{ path: 'items.1.unitPrice', code: 'min', params: { min: 1 } }], { catalogs: { en: { min: '{label} must be at least {min}', default: '?' } }, locale: 'en-GB', labels: {} }],
        { 'items.1.unitPrice': 'Unit price must be at least 1' }],
      [[[{ path: 'bio', code: 'too_long', params: { max: 1 } }], { catalogs: { en: { too_long: '{label}: up to {max, plural, one {# character} other {# characters}}', default: '?' } }, locale: 'en', labels: {} }],
        { bio: 'Bio: up to 1 character' }],
      [[[{ path: 'zip', code: 'required' }, { path: 'zip', code: 'pattern' }], { catalogs: { fr: { required: '{label} requis' }, en: { required: 'Enter {label}', default: '?' } }, locale: 'fr-CA', labels: { zip: 'Code postal' } }],
        { zip: 'Code postal requis' }],
      [[[{ path: 'firstName', code: 'odd' }], { catalogs: { de: { default: 'Bitte {label} prüfen' }, en: { default: 'Check {label}' } }, locale: 'de', labels: {} }],
        { firstName: 'Bitte First name prüfen' }],
    ],
    hints: ['Split the work into `lookup`, `humanize`, and `fill` helpers.', 'For camelCase, insert a space before each uppercase letter that follows a lowercase letter or digit.', 'Skip an issue when its path already has a message.'],
    why: 'This is the full pipeline real apps use: codes from validation, locale-aware templates, labels from the UI (or a sensible fallback), and plural-safe interpolation. Keeping each step a small pure function makes every part testable and lets designers and translators change words without touching validation.',
    skills: ['forms', 'data-transformation'],
  }),
  drill({
    slug: 'length-feedback', title: 'Live length feedback',
    prompt: [
      'A text area shows live feedback below it. Export `lengthFeedback(value, min, max)`:',
      '- shorter than `min`: `"n more characters needed"` (`"1 more character needed"` for one).',
      '- longer than `max`: `"n characters too many"` (`"1 character too many"`).',
      '- otherwise: `"n characters left"` (`"1 character left"`), where n is `max - length`.',
      'An empty value counts as length 0.',
    ].join('\n'),
    fn: 'lengthFeedback', params: 'value, min, max',
    sol: code`
      const chars = (n) => n + (n === 1 ? ' character' : ' characters');
      export function lengthFeedback(value, min, max) {
        const len = (value ?? '').length;
        if (len < min) return chars(min - len).replace(' character', ' more character') + ' needed';
        if (len > max) return chars(len - max) + ' too many';
        return chars(max - len) + ' left';
      }`,
    cases: [
      [['hi', 10, 20], '8 more characters needed'],
      [['abcdefghi', 10, 20], '1 more character needed'],
      [['abcdefghijk', 10, 12], '1 character left'],
      [['abcdefghijklmn', 10, 12], '2 characters too many'],
      [['abcdefghijklm', 10, 12], '1 character too many'],
      [['', 0, 5], '5 characters left'],
    ],
    hints: ['A `chars(n)` helper handles singular and plural once.', "`chars(n) = n === 1 ? '1 character' : n + ' characters'`. Check too short first (`min - value.length` needed), then too long (`value.length - max` over), and otherwise use the in-range message."],
    why: 'Live feedback that counts toward the goal ("3 more characters needed") is gentler than an error and tells the user exactly how far they are. The same plural helper as the hint text keeps the grammar right at every count.',
    reviewOf: `${C}/message-design/build-messages`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const a11y = lesson('accessible-errors', 'Accessible Errors, Focus and Announcements', `
## Errors that everyone can perceive

A red border means nothing to a screen reader user, and little to someone who is color-blind. An accessible error has four parts:

1. **Visible text** next to the field, not just color or an icon.
2. \`aria-invalid="true"\` on the input, so assistive technology reports "invalid".
3. The error element's id in the input's \`aria-describedby\`, so the message is read with the field. The attribute is a **space-separated list of ids**: a hint, a character counter, and the error can all be referenced at once.
4. On submit, **move focus** somewhere useful: to an error summary at the top (listing every problem as links to the fields), or to the first invalid field in document order.

This lesson simulates elements as plain objects with an \`attrs\` map. The attribute rules are the real ones.

### Worked example: adding an error without losing the hint

\`\`\`js
function addToken(list, id) {
  const tokens = (list ?? '').split(/\\s+/).filter(Boolean);
  return tokens.includes(id) ? tokens.join(' ') : [...tokens, id].join(' ');
}
const attrs = { 'aria-describedby': 'email-hint' };
attrs['aria-describedby'] = addToken(attrs['aria-describedby'], 'email-error');
attrs['aria-invalid'] = 'true';
// { 'aria-describedby': 'email-hint email-error', 'aria-invalid': 'true' }
\`\`\`

1. Split the existing attribute into ids, dropping empty strings from extra spaces.
2. Append the error id only if it is not already present.
3. Join back with single spaces. The hint is still referenced, so it is still read.

Overwriting the attribute with just the error id would silently remove the hint.

### Announcements

Live regions (\`aria-live="polite"\` or \`role="alert"\`) read out text changes. Use them sparingly: announcing on every keystroke is noise. Debounce announcements, and remember that screen readers may ignore a region whose text did not change, so repeating the same message needs a small trick.

### Common mistakes

- Replacing \`aria-describedby\` instead of merging, so hints disappear.
- Leaving \`aria-invalid="true"\` after the error is fixed.
- Focusing the first invalid field in **error object order** instead of document order.
- Wrapping every error in \`role="alert"\`, which interrupts the user repeatedly.
`, [
  quiz({
    slug: 'quiz-focus-after-submit',
    prompt: 'A user submits a long form with three errors. Where should keyboard focus go?',
    options: [
      'To an error summary at the top, or to the first invalid field in document order',
      'Nowhere; leave it on the Submit button so the user can simply press it again',
      'To the last invalid field',
      'To the browser address bar',
    ],
    answer: 0,
    hints: ['A screen reader user only hears what has focus or what is announced.'],
    explanation: 'If focus stays on the button, a screen reader user hears nothing and does not know the submit failed. Moving focus to a summary announces the problems and offers links; moving to the first invalid field puts them right where the fixing starts.',
  }),
  outputEx({
    slug: 'output-describedby-tokens',
    prompt: 'This merges ids into an `aria-describedby` value. Predict the output.',
    code: code`
      const add = (list, id) => {
        const tokens = (list ?? '').split(/\\s+/).filter(Boolean);
        return tokens.includes(id) ? tokens.join(' ') : [...tokens, id].join(' ');
      };
      const remove = (list, id) => (list ?? '').split(/\\s+/).filter((t) => t && t !== id).join(' ');
      let d = '  email-hint   ';
      d = add(d, 'email-error');
      console.log(JSON.stringify(d));
      d = add(d, 'email-error');
      console.log(JSON.stringify(d));
      d = remove(d, 'email-hint');
      console.log(JSON.stringify(d));
      console.log(JSON.stringify(remove(d, 'email-error')));`,
    hints: ['`filter(Boolean)` drops empty strings created by extra spaces.'],
    explanation: 'Splitting on whitespace and dropping empty strings normalizes the messy spacing. Adding the same id twice is a no-op, removing a token keeps the rest, and removing the last token leaves an empty string, which real code should turn into removing the attribute.',
  }),
  stepsEx({
    slug: 'worked-failed-submit',
    title: 'A failed submit, as a screen reader user hears it',
    prompt: 'A form has Name (empty, required) and Email (invalid). The user presses Submit. Design what happens step by step.',
    steps: [
      { text: 'Validation fails. First, each invalid field gets visible error text, `aria-invalid="true"`, and the error id added to its `aria-describedby`.',
        question: 'Focus is still on Submit. What does a screen reader user hear if nothing else happens?', options: ['Nothing that says the submit failed', 'Every error read automatically, one by one', 'A beep'], answer: 0 },
      { text: 'Nothing changes for them. So the page renders an error summary above the form: a heading "There are 2 problems" and a list of links, in document order, each pointing to its field.',
        question: 'What makes the summary get read out?', options: ['Moving focus to the summary container (it has `tabindex="-1"`)', 'Making the text red', 'Adding `aria-hidden="true"` to the visual error text, so it is announced only once'], answer: 0 },
      { text: 'Focusing the summary makes the screen reader read its heading and list. The user activates the "Enter your name" link.',
        question: 'Where should that link take them?', options: ['To the Name input itself, focusing it', 'To the top of the page', 'To the error message paragraph itself'], answer: 0 },
      { text: 'The link targets the input\'s id, so focus lands in the Name field and the screen reader reads its label, "invalid", and its description: hint plus "Enter your name". The user fixes it, the error text is removed, `aria-invalid` is dropped, and the error id leaves `aria-describedby`.' },
    ],
    hints: ['Only focused content or live regions get announced.'],
    explanation: 'Accessible failure handling chains together: per-field attributes make each field self-describing, the summary plus a focus move announces the failure, and links route the user to each field. Cleaning up attributes after a fix matters as much as adding them.',
  }),
  drill({
    slug: 'merge-describedby', title: 'Merge aria-describedby tokens', difficulty: 1,
    prompt: 'Export `mergeDescribedBy(current, add, remove)`. `current` is an attribute value (a space-separated id list, possibly messy) or `null`. Remove every id in the `remove` array, then append each id in `add` that is not already present. Return the joined string, or `null` when no ids remain.',
    fn: 'mergeDescribedBy', params: 'current, add, remove',
    sol: code`
      export function mergeDescribedBy(current, add, remove) {
        let tokens = (current ?? '').split(/\\s+/).filter(Boolean).filter((t) => !remove.includes(t));
        for (const id of add) if (!tokens.includes(id)) tokens = [...tokens, id];
        return tokens.length ? tokens.join(' ') : null;
      }`,
    cases: [
      [['email-hint', ['email-error'], []], 'email-hint email-error'],
      [['email-hint email-error', [], ['email-error']], 'email-hint'],
      [[null, ['a'], []], 'a'],
      [['  a   b ', ['b', 'c'], []], 'a b c'],
      [['err', [], ['err']], null],
      [['count hint', ['err'], ['count']], 'hint err'],
    ],
    hints: ['Split on `/\\s+/` and drop empty strings.', 'Return `null` for an empty list so the caller can remove the attribute.'],
    why: '`aria-describedby` is shared by hints, counters, and errors, so code must edit it as a set of ids. Returning `null` for an empty list signals "remove the attribute" rather than leaving an empty one.',
  }),
  drill({
    slug: 'apply-error', title: 'Apply or clear a field error',
    prompt: [
      'Export `applyError(attrs, errorId, message)`. `attrs` is an input\'s attribute map. Return a new map:',
      '- with a `message`: set `"aria-invalid": "true"` and add `errorId` to `aria-describedby`, keeping existing ids.',
      '- with `message` `null`: delete `aria-invalid`, remove `errorId` from `aria-describedby`, and delete `aria-describedby` entirely if no ids remain.',
      'Leave every other attribute as it is.',
    ].join('\n'),
    fn: 'applyError', params: 'attrs, errorId, message',
    sol: code`
      export function applyError(attrs, errorId, message) {
        const out = { ...attrs };
        const tokens = (attrs['aria-describedby'] ?? '').split(/\\s+/).filter((t) => t && t !== errorId);
        if (message) {
          out['aria-invalid'] = 'true';
          tokens.push(errorId);
        } else {
          delete out['aria-invalid'];
        }
        if (tokens.length) out['aria-describedby'] = tokens.join(' ');
        else delete out['aria-describedby'];
        return out;
      }`,
    cases: [
      [[{ id: 'email', 'aria-describedby': 'email-hint' }, 'email-error', 'Enter an email address'], { id: 'email', 'aria-describedby': 'email-hint email-error', 'aria-invalid': 'true' }],
      [[{ id: 'email', 'aria-describedby': 'email-hint email-error', 'aria-invalid': 'true' }, 'email-error', null], { id: 'email', 'aria-describedby': 'email-hint' }],
      [[{ id: 'pin', 'aria-describedby': 'pin-error', 'aria-invalid': 'true' }, 'pin-error', null], { id: 'pin' }],
      [[{ id: 'pin', 'aria-describedby': 'pin-error', 'aria-invalid': 'true' }, 'pin-error', 'Use 4 digits'], { id: 'pin', 'aria-describedby': 'pin-error', 'aria-invalid': 'true' }],
    ],
    hints: ['Filter the error id out first; add it back only when there is a message.', "Split `aria-describedby` on spaces, drop empty parts and `errorId`, push `errorId` back only with a message, and remove the attribute (and `aria-invalid`) when nothing is left."],
    why: 'Removing first and re-adding makes the operation idempotent: applying the same error twice never duplicates the id. Cleaning up on success matters, because a stale `aria-invalid` keeps announcing "invalid" for a field the user already fixed.',
    skills: ['forms', 'immutability'],
  }),
  drill({
    slug: 'error-id', title: 'Ids for error elements', difficulty: 1,
    prompt: 'Export `errorIdFor(formId, path)`. Build `"<formId>-<path>-error"`, where every run of characters other than letters, digits, `_`, and `-` in the path becomes one `-`. So `("signup", "items.1.qty")` gives `"signup-items-1-qty-error"`.',
    fn: 'errorIdFor', params: 'formId, path',
    sol: code`
      export function errorIdFor(formId, path) {
        return formId + '-' + path.replace(/[^A-Za-z0-9_-]+/g, '-') + '-error';
      }`,
    cases: [
      [['signup', 'email'], 'signup-email-error'],
      [['signup', 'items.1.qty'], 'signup-items-1-qty-error'],
      [['checkout', 'address[city]'], 'checkout-address-city--error'],
      [['f', 'first name'], 'f-first-name-error'],
    ],
    hints: ['A character class negated with `^` and a `+` quantifier collapses runs.'],
    why: 'Ids must be unique on the page and safe to use in `aria-describedby` and `href="#..."` links. Prefixing with the form id keeps two forms on one page from colliding, and deriving the id from the field path means the error, the input, and the summary link all agree.',
    skills: ['regex-basics'],
  }),
  drill({
    slug: 'first-invalid', title: 'First invalid field in document order',
    prompt: 'Export `firstInvalid(fields, errors)`. `fields` lists `{ name, hidden?, disabled? }` in document order; `errors` maps names to messages (a `_form` key may be present and is never focusable). Return the name of the first field that has an error and is neither hidden nor disabled, or `null`.',
    fn: 'firstInvalid', params: 'fields, errors',
    sol: code`
      export function firstInvalid(fields, errors) {
        for (const f of fields) {
          if (f.hidden || f.disabled) continue;
          if (errors[f.name]) return f.name;
        }
        return null;
      }`,
    cases: [
      [[[{ name: 'name' }, { name: 'email' }, { name: 'zip' }], { zip: 'Required', email: 'Invalid' }], 'email'],
      [[[{ name: 'a', hidden: true }, { name: 'b' }], { a: 'x', b: 'y' }], 'b'],
      [[[{ name: 'a', disabled: true }], { a: 'x', _form: 'Try again' }], null],
      [[[{ name: 'a' }], {}], null],
    ],
    hints: ['Loop over `fields`, not over `errors`.', "Return the name of the first field that has an error and is neither `hidden` nor `disabled`; `_form` is never in `fields`, so it can never be returned."],
    why: 'Object key order reflects when errors were added, not where fields appear. Iterating over the fields in document order matches what the user sees, and skipping hidden or disabled fields avoids sending focus somewhere it cannot go.',
  }),
  drill({
    slug: 'announce-changes', title: 'What changed? Announce only that',
    prompt: [
      'After each validation pass, a polite live region announces the changes. Export `announceChanges(prev, next, labels)`. Both are `{ field: message }` maps. In the order of `Object.keys(labels)`:',
      '- a field with a message in `next` that differs from `prev`: `"<Label>: <message>"`.',
      '- a field with a message in `prev` and none in `next`: `"<Label> fixed"`.',
      'Join the parts with `". "` and end with `"."`. Return `""` when nothing changed.',
    ].join('\n'),
    fn: 'announceChanges', params: 'prev, next, labels',
    sol: code`
      export function announceChanges(prev, next, labels) {
        const parts = [];
        for (const [field, label] of Object.entries(labels)) {
          if (next[field] && next[field] !== prev[field]) parts.push(label + ': ' + next[field]);
          else if (prev[field] && !next[field]) parts.push(label + ' fixed');
        }
        return parts.length ? parts.join('. ') + '.' : '';
      }`,
    cases: [
      [[{}, { email: 'Enter a valid email' }, { name: 'Name', email: 'Email' }], 'Email: Enter a valid email.'],
      [[{ email: 'Enter a valid email' }, {}, { name: 'Name', email: 'Email' }], 'Email fixed.'],
      [[{ name: 'Required' }, { name: 'Required', email: 'Too long' }, { name: 'Name', email: 'Email' }], 'Email: Too long.'],
      [[{ name: 'Required', email: 'Too long' }, { email: 'Use a real domain' }, { name: 'Name', email: 'Email' }], 'Name fixed. Email: Use a real domain.'],
      [[{ a: 'x' }, { a: 'x' }, { a: 'A' }], ''],
    ],
    hints: ['Compare each field\'s previous and next message.', "Walk `Object.keys(labels)` so the announcements come in label order; a field with no message before and none after says nothing."],
    why: 'Announcing the whole error list after every change repeats what the user already heard. A diff announces only news: a new or changed problem, or a fixed one, which keeps the live region useful instead of noisy.',
  }),
  tested({
    slug: 'announcer', title: 'A debounced live-region announcer',
    prompt: [
      'Export `createAnnouncer(region, timers, delay)`. `region` is an object with a `text` property (a simulated live region); `timers` has `setTimeout` and `clearTimeout`. Return `{ say(message) }`:',
      '- `say` cancels any pending announcement and schedules `message` to be written to `region.text` after `delay` ms. Only the last message in a burst is written.',
      '- Screen readers may skip a region whose text did not change. If the message equals the last message written, append a non-breaking space (`"\\u00A0"`) to it, and remove it again the next time the same message repeats (toggle).',
    ].join('\n'),
    fn: 'createAnnouncer', params: 'region, timers, delay',
    sol: code`
      export function createAnnouncer(region, timers, delay) {
        let pending = null;
        let last = null;
        let toggle = false;
        return {
          say(message) {
            if (pending !== null) timers.clearTimeout(pending);
            pending = timers.setTimeout(() => {
              pending = null;
              if (message === last) toggle = !toggle;
              else toggle = false;
              last = message;
              region.text = toggle ? message + '\\u00A0' : message;
            }, delay);
          },
        };
      }`,
    pre: ASYNC_KIT + `const t = fakeTimers(); const region = { text: '' };`,
    tests: [
      ['waits for the delay', `const a = mod.createAnnouncer(region, t, 500); a.say('Email: Required');
t.advance(499); assert.equal(region.text, ''); t.advance(1); assert.equal(region.text, 'Email: Required');`],
      ['only the last message of a burst', `const a = mod.createAnnouncer(region, t, 300); a.say('E'); t.advance(100); a.say('Em'); t.advance(100); a.say('Email: Required');
t.advance(300); assert.equal(region.text, 'Email: Required'); assert.equal(t.pending(), 0, 'cancelled timers must not be left pending');`],
      ['repeats toggle a trailing non-breaking space', `const a = mod.createAnnouncer(region, t, 10);
a.say('2 problems'); t.advance(10); assert.equal(region.text, '2 problems');
a.say('2 problems'); t.advance(10); assert.equal(region.text, '2 problems\\u00A0');
a.say('2 problems'); t.advance(10); assert.equal(region.text, '2 problems');
a.say('Fixed'); t.advance(10); assert.equal(region.text, 'Fixed');`],
    ],
    hints: ['Keep the pending timer id in the closure and clear it on every call.', 'Remember the last message written, not the last one requested.'],
    why: 'Debouncing turns a burst of validation results into one announcement, so typing does not trigger a stream of speech. The non-breaking space trick forces a real text change, because many screen readers only speak when the region content actually differs.',
    skills: ['forms', 'closures'],
  }),
  drill({
    slug: 'audit-field', title: 'Audit an error state',
    prompt: [
      'Export `auditField(field)` returning problem ids in this order. `field` is `{ label, placeholder, invalid, errorText, errorId, attrs }`:',
      '- `"placeholder-as-label"`: no `label` but a `placeholder`.',
      '- `"color-only"`: `invalid` is true but `errorText` is empty or missing.',
      '- `"missing-aria-invalid"`: `invalid` but `attrs["aria-invalid"]` is not `"true"`.',
      '- `"error-not-linked"`: `invalid` with `errorText`, but `errorId` is not one of the ids in `attrs["aria-describedby"]`.',
      '- `"stale-aria-invalid"`: not `invalid` but `attrs["aria-invalid"]` is `"true"`.',
    ].join('\n'),
    fn: 'auditField', params: 'field',
    sol: code`
      export function auditField(f) {
        const out = [];
        const ids = (f.attrs['aria-describedby'] ?? '').split(/\\s+/).filter(Boolean);
        if (!f.label && f.placeholder) out.push('placeholder-as-label');
        if (f.invalid && !f.errorText) out.push('color-only');
        if (f.invalid && f.attrs['aria-invalid'] !== 'true') out.push('missing-aria-invalid');
        if (f.invalid && f.errorText && !ids.includes(f.errorId)) out.push('error-not-linked');
        if (!f.invalid && f.attrs['aria-invalid'] === 'true') out.push('stale-aria-invalid');
        return out;
      }`,
    cases: [
      [[{ label: 'Email', invalid: true, errorText: 'Enter an email', errorId: 'e-err', attrs: { 'aria-invalid': 'true', 'aria-describedby': 'e-hint e-err' } }], []],
      [[{ placeholder: 'Email', invalid: true, errorText: '', errorId: 'e-err', attrs: {} }], ['placeholder-as-label', 'color-only', 'missing-aria-invalid']],
      [[{ label: 'Zip', invalid: true, errorText: 'Use 5 digits', errorId: 'z-err', attrs: { 'aria-invalid': 'true', 'aria-describedby': 'z-hint' } }], ['error-not-linked']],
      [[{ label: 'Zip', invalid: false, attrs: { 'aria-invalid': 'true' } }], ['stale-aria-invalid']],
    ],
    hints: ['Parse `aria-describedby` into an id list once.', "Check the rules in the order the prompt lists them and push each problem id once; an invalid field whose error text is not referenced by `aria-describedby` is a problem even when the text exists."],
    why: 'Each check maps to a real failure: placeholders vanish when typing, color alone is invisible to many users, a missing `aria-invalid` or unlinked message means a screen reader never hears the problem, and a stale `aria-invalid` keeps reporting a fixed field.',
  }),
  parsonsEx({
    slug: 'parsons-focus-first', title: 'Focus the first problem',
    prompt: 'Arrange the lines into `focusFirstError(fields, errors, focus)`, which focuses the first visible field with an error, in document order, and returns its name.',
    lines: [
      'function focusFirstError(fields, errors, focus) {',
      '  for (const field of fields) {',
      '    if (field.hidden || !errors[field.name]) continue;',
      '    focus(field.name);',
      '    return field.name;',
      '  }',
      '  return null;',
      '}',
    ],
    distractors: ['  for (const name of Object.keys(errors)) {'],
    hints: ['Which list is in document order?'],
    explanation: 'Looping over `fields` follows document order, skipping hidden fields and fields without errors. The distractor loops over the error object, whose key order is the order errors were added, not the order the user sees.',
  }),
  spotEx({
    slug: 'spot-hint-lost', title: 'The hint goes silent',
    prompt: 'The password hint "At least 8 characters" is read by screen readers until an error appears. After that, only the error is read, even once it is fixed. Click the buggy line.',
    code: code`
      function showError(input, errorEl, message) {
        errorEl.text = message;
        input.attrs['aria-invalid'] = 'true';
        input.attrs['aria-describedby'] = errorEl.id;
      }
      function clearError(input, errorEl) {
        errorEl.text = '';
        delete input.attrs['aria-invalid'];
        delete input.attrs['aria-describedby'];
      }`,
    bugLines: [4],
    hints: ['What happened to the hint\'s id when the error id was written?'],
    explanation: 'Line 4 overwrites `aria-describedby` with only the error id, dropping the hint. The fix is to add the error id to the existing list. `clearError` then removes all ids because line 4 already lost the hint; once line 4 merges, the cleanup should remove only the error id as well.',
    skills: ['debugging', 'forms'],
  }),
  fillEx({
    slug: 'fill-aria-wiring', title: 'Wire an accessible error',
    prompt: 'Complete the markup for an invalid email field with a hint and an error message.',
    template: '<label for="email">Email</label>\n<p id="email-hint">We will only use this for receipts.</p>\n<input id="email" name="email" ___="true" aria-describedby="email-hint ___">\n<p id="email-error">Enter an email address, like name@example.com</p>\n<div ___="polite" id="form-status"></div>',
    blanks: [['aria-invalid'], ['email-error'], ['aria-live']],
    hints: ['One attribute marks the field invalid, one region announces status changes.'],
    explanation: '`aria-invalid="true"` reports the invalid state, `aria-describedby` lists both the hint and the error ids so both are read, and `aria-live="polite"` makes the status region announce changes without interrupting.',
  }),
  drill({
    slug: 'submit-feedback', title: 'Challenge: the whole failed-submit plan', difficulty: 3,
    prompt: [
      'Export `submitFeedback(fields, errors)`. `fields` lists `{ name, id, hintId? }` in document order; `errors` maps names to messages, plus an optional `_form` message. Return a plan:',
      '- `fieldAttrs`: for every field, `{ "aria-invalid": "true" }` only when it has an error, and `"aria-describedby"`: its `hintId` then `"<id>-error"` (when it has an error), joined with a space; omit the key if empty.',
      '- `summary`: `null` when there are no errors at all. Otherwise `{ title, items }`: `title` is `"There is a problem"` for one error or `"There are N problems"` (counting `_form`); `items` lists `{ text: _form message, href: null }` first if present, then `{ text, href: "#<id>" }` for each field error in document order.',
      '- `focus`: `"error-summary"` when there are errors, otherwise `null`.',
      '- `announce`: `"Form submitted"` when there are no errors, otherwise `null` (the focus move announces the summary).',
    ].join('\n'),
    fn: 'submitFeedback', params: 'fields, errors',
    sol: code`
      export function submitFeedback(fields, errors) {
        const fieldAttrs = {};
        const items = [];
        if (errors._form) items.push({ text: errors._form, href: null });
        for (const f of fields) {
          const msg = errors[f.name];
          const attrs = {};
          if (msg) attrs['aria-invalid'] = 'true';
          const ids = [f.hintId, msg ? f.id + '-error' : null].filter(Boolean);
          if (ids.length) attrs['aria-describedby'] = ids.join(' ');
          fieldAttrs[f.name] = attrs;
          if (msg) items.push({ text: msg, href: '#' + f.id });
        }
        if (!items.length) return { fieldAttrs, summary: null, focus: null, announce: 'Form submitted' };
        const title = items.length === 1 ? 'There is a problem' : 'There are ' + items.length + ' problems';
        return { fieldAttrs, summary: { title, items }, focus: 'error-summary', announce: null };
      }`,
    cases: [
      [[[{ name: 'name', id: 'f-name' }, { name: 'email', id: 'f-email', hintId: 'f-email-hint' }], { email: 'Enter an email address', name: 'Enter your name' }],
        { fieldAttrs: { name: { 'aria-invalid': 'true', 'aria-describedby': 'f-name-error' }, email: { 'aria-invalid': 'true', 'aria-describedby': 'f-email-hint f-email-error' } },
          summary: { title: 'There are 2 problems', items: [{ text: 'Enter your name', href: '#f-name' }, { text: 'Enter an email address', href: '#f-email' }] },
          focus: 'error-summary', announce: null }],
      [[[{ name: 'email', id: 'f-email', hintId: 'f-email-hint' }], {}],
        { fieldAttrs: { email: { 'aria-describedby': 'f-email-hint' } }, summary: null, focus: null, announce: 'Form submitted' }],
      [[[{ name: 'card', id: 'pay-card' }], { _form: 'Your card was declined. Try another card.' }],
        { fieldAttrs: { card: {} }, summary: { title: 'There is a problem', items: [{ text: 'Your card was declined. Try another card.', href: null }] }, focus: 'error-summary', announce: null }],
    ],
    hints: ['Build field attributes and summary items in one pass over `fields`.', 'Put the `_form` item first, before the loop.', 'Count the items to choose the title.'],
    why: 'This is the GOV.UK-style error pattern as data: every field describes itself, the summary lists problems in document order with links, and focus moves to the summary so the failure is announced. Returning a plan instead of touching a DOM keeps it testable, and a renderer applies it in one step.',
  }),
  drill({
    slug: 'summary-title', title: 'Error summary title and order',
    prompt: 'Export `summaryLines(fields, errors)`. `fields` lists names in document order; `errors` maps names to messages (ignore names not in `fields`). Return a list of strings: first the title (`"There is a problem"` or `"There are N problems"`), then each message in document order. Return `[]` when there are no errors.',
    fn: 'summaryLines', params: 'fields, errors',
    sol: code`
      export function summaryLines(fields, errors) {
        const msgs = fields.filter((f) => errors[f]).map((f) => errors[f]);
        if (!msgs.length) return [];
        const title = msgs.length === 1 ? 'There is a problem' : 'There are ' + msgs.length + ' problems';
        return [title, ...msgs];
      }`,
    cases: [
      [[['name', 'email', 'zip'], { zip: 'Enter a postcode', name: 'Enter your name' }], ['There are 2 problems', 'Enter your name', 'Enter a postcode']],
      [[['email'], { email: 'Enter an email address' }], ['There is a problem', 'Enter an email address']],
      [[['a'], { b: 'stray' }], []],
    ],
    hints: ['Filter and map over `fields` to keep document order.', "`const named = fields.filter((name) => errors[name]);` Return `[]` when it is empty; otherwise the title line first, then one line per named field."],
    why: 'The summary must read in the same order as the form so the user can work top to bottom. Counting only real field errors keeps the title honest when stray keys are present.',
    reviewOf: `${C}/accessible-errors/submit-feedback`,
  }),
]);

export default module_('error-ux', 'Error Messages & Accessible Errors', [messages, a11y]);
