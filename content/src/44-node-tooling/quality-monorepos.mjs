import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested, rcode } from './_kit.mjs';

const C = 'node-tooling/quality-monorepos';

// The course's tiny tokenizer. Its source text is also the reference solution of the
// tokenizer drill, and it produces token fixtures for the lint-rule drills below.
function tokenize(source) {
  const KEYWORDS = ['var', 'let', 'const', 'function', 'return', 'if', 'else', 'for', 'while', 'new', 'typeof', 'null', 'true', 'false'];
  const PUNCT = ['===', '!==', '==', '!=', '=>', '<=', '>=', '&&', '||', '++', '--'];
  const tokens = [];
  let i = 0;
  let line = 1;
  while (i < source.length) {
    const ch = source[i];
    if (ch === '\n') { line++; i++; continue; }
    if (/\s/.test(ch)) { i++; continue; }
    if (source.startsWith('//', i)) {
      let j = source.indexOf('\n', i);
      if (j === -1) j = source.length;
      tokens.push({ type: 'comment', value: source.slice(i, j), line });
      i = j;
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < source.length && /[\w$]/.test(source[j])) j++;
      const value = source.slice(i, j);
      tokens.push({ type: KEYWORDS.includes(value) ? 'keyword' : 'identifier', value, line });
      i = j;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let j = i + 1;
      while (j < source.length && /[0-9.]/.test(source[j])) j++;
      tokens.push({ type: 'number', value: source.slice(i, j), line });
      i = j;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < source.length && source[j] !== ch && source[j] !== '\n') j++;
      tokens.push({ type: 'string', value: source.slice(i, j + 1), line });
      i = j + 1;
      continue;
    }
    const p = PUNCT.find((op) => source.startsWith(op, i)) ?? ch;
    tokens.push({ type: 'punctuator', value: p, line });
    i += p.length;
  }
  return tokens;
}

const T = (src) => tokenize(src);

const SAMPLE = [
  'var total = 0;',
  'if (count == 0) console.log("empty");',
  'const ok = value != null && value === 1;',
  'console.error("bad");',
  'let name = "a == b";',
].join('\n');

// ---------------------------------------------------------------- Lesson 1

const linting = lesson('linting', 'Linters, Formatters, and Writing a Lint Rule', `
## Machines that review your code

A **formatter** (Prettier, \`dprint\`, \`biome format\`) only changes *how code looks*: indentation, quotes, line breaks. It has opinions, not rules, and it never changes behavior.

A **linter** (ESLint, Biome lint) finds *patterns that are likely bugs or against team conventions*: \`==\` instead of \`===\`, unused variables, a stray \`console.log\`. Each check is a **rule**, configured as \`"off"\`, \`"warn"\`, or \`"error"\`. Errors fail CI; warnings do not.

Under the hood, a linter turns source text into **tokens** (and usually a syntax tree), then runs every enabled rule over them. Each rule reports \`{ line, message }\` objects. Some rules also offer a **fix**: a text replacement for a range of characters.

### Worked example: an eqeqeq rule

Source:

\`\`\`js
if (count == 0) console.log("empty");
\`\`\`

Tokens (type and value):

\`\`\`text
keyword if | punctuator ( | identifier count | punctuator == | number 0 | punctuator ) | identifier console | ...
\`\`\`

\`\`\`js
function eqeqeq(tokens) {
  return tokens
    .filter((t) => t.type === 'punctuator' && (t.value === '==' || t.value === '!='))
    .map((t) => ({ line: t.line, message: \`Expected '\${t.value}=' and instead saw '\${t.value}'.\` }));
}
\`\`\`

1. Working on tokens, not raw text, means \`"a == b"\` inside a string is one \`string\` token and is never flagged.
2. The tokenizer matched \`===\` before \`==\`, so a correct comparison is a single \`===\` token.
3. The rule only reports. The engine decides severity, applies \`// eslint-disable-next-line\` comments, and sorts the output.

### Common mistakes

- Using a linter for formatting. Let the formatter own style, and turn off lint rules that fight it.
- Searching raw text with a regex: it matches inside strings and comments.
- Sprinkling \`eslint-disable\` without naming the rule. Name it, so other problems on that line are still caught.
- Leaving hundreds of warnings. Nobody reads them; make important rules errors.
`, [
  quiz({
    slug: 'quiz-linter-vs-formatter',
    prompt: 'Which problem is a job for a linter rather than a formatter?',
    options: ['A comparison written with `==` instead of `===`', 'Single quotes instead of double quotes', 'Inconsistent indentation', 'A line longer than 100 characters that could be wrapped'],
    answer: 0,
    hints: ['Which one could change how the program behaves?'],
    explanation: '`==` performs type coercion and can change behavior, so a linter flags it. Quotes, indentation, and wrapping are presentation, which a formatter rewrites automatically without asking.',
  }),
  flashcard({
    slug: 'card-disable-next-line',
    front: 'What does `// eslint-disable-next-line no-console` do?',
    back: 'It suppresses reports from the `no-console` rule on the **next line only**. Other rules still run on that line.',
    explanation: 'Naming the rule keeps the exception narrow and documents why the line is special.',
  }),
  stepsEx({
    slug: 'worked-rule-run',
    title: 'Running a rule over tokens',
    prompt: 'Run an `eqeqeq` rule (flag `==` and `!=` punctuators) over:\n\n```js\nconst a = x === 1;\nconst b = "x == y";\nif (y != null) go();\n```',
    steps: [
      { text: 'Tokenize line 1: `const`, `a`, `=`, `x`, `===`, `1`, `;`. The tokenizer tries the longest punctuator first.',
        question: 'Does line 1 produce a report?', options: ['Yes, it contains `==`', 'No, `===` is a single token'], answer: 1 },
      { text: '`===` is one token, so there is nothing to flag. Line 2 has the characters `==` inside quotes.',
        question: 'Is line 2 reported?', options: ['Yes', 'No, the whole quoted text is one string token'], answer: 1 },
      { text: 'The string `"x == y"` is a single `string` token, so the rule never sees an `==` punctuator. Line 3 has `!=`.',
        question: 'What does the rule report for line 3?', options: ["`Expected '!==' and instead saw '!='.`", 'Nothing, comparisons with `null` are always allowed'], answer: 0 },
      { text: 'Plain `eqeqeq` reports line 3. ESLint\'s `"smart"` option would allow it, because `x != null` is a common idiom for "not null and not undefined". Final result: one report, on line 3.' },
    ],
    hints: ['Think about what each token\'s type and value are.'],
    explanation: 'Token-based rules are precise in a way regex search is not: strings and comments are opaque, and operators are already split correctly. Options like `smart` encode the team\'s judgment about idioms.',
  }),
  drill({
    slug: 'tokenize', title: 'A tiny tokenizer',
    prompt: [
      'Export `tokenize(source)` returning `{ type, value, line }` tokens (lines start at 1). Skip whitespace; newlines increase `line`. Recognize, in this order:',
      '- `comment`: `//` to the end of the line (value includes the `//`);',
      '- `keyword` or `identifier`: starts with a letter, `_`, or `$`, continues with word characters or `$`. Keywords: `var let const function return if else for while new typeof null true false`;',
      '- `number`: a digit followed by digits or dots;',
      '- `string`: from a `"` or `\'` to the matching quote on the same line (value includes the quotes);',
      '- `punctuator`: one of `=== !== == != => <= >= && || ++ --` (longest first), else any other single character.',
    ].join('\n'),
    fn: 'tokenize', params: 'source',
    sol: 'export ' + tokenize.toString(),
    cases: [
      [['const x = 1;'], [{ type: 'keyword', value: 'const', line: 1 }, { type: 'identifier', value: 'x', line: 1 }, { type: 'punctuator', value: '=', line: 1 }, { type: 'number', value: '1', line: 1 }, { type: 'punctuator', value: ';', line: 1 }]],
      [['a === b\nc != "d == e"'], [{ type: 'identifier', value: 'a', line: 1 }, { type: 'punctuator', value: '===', line: 1 }, { type: 'identifier', value: 'b', line: 1 }, { type: 'identifier', value: 'c', line: 2 }, { type: 'punctuator', value: '!=', line: 2 }, { type: 'string', value: '"d == e"', line: 2 }]],
      [["// note\nreturn $el && 'x'; // done"], [{ type: 'comment', value: '// note', line: 1 }, { type: 'keyword', value: 'return', line: 2 }, { type: 'identifier', value: '$el', line: 2 }, { type: 'punctuator', value: '&&', line: 2 }, { type: 'string', value: "'x'", line: 2 }, { type: 'punctuator', value: ';', line: 2 }, { type: 'comment', value: '// done', line: 2 }]],
      [['i++ >= 3.5'], [{ type: 'identifier', value: 'i', line: 1 }, { type: 'punctuator', value: '++', line: 1 }, { type: 'punctuator', value: '>=', line: 1 }, { type: 'number', value: '3.5', line: 1 }]],
      [['\n\n  '], []],
    ],
    hints: ['Loop with an index `i`; each branch consumes some characters and pushes one token.', 'Check the multi-character punctuators before falling back to a single character, longest first.'],
    why: 'Every linter, formatter, and compiler starts here. Recognizing strings and comments as whole tokens is what lets later rules ignore their contents, and trying `===` before `==` is what keeps a correct comparison from looking like a wrong one.',
    skills: ['linting'],
  }),
  drill({
    slug: 'rule-no-var', title: 'Rule: no-var', difficulty: 1,
    prompt: 'Export `noVar(tokens)`. For every `keyword` token with value `var`, report `{ line, rule: "no-var", message: "Unexpected var, use let or const instead." }`.',
    fn: 'noVar', params: 'tokens',
    sol: code`
      export function noVar(tokens) {
        return tokens
          .filter((t) => t.type === 'keyword' && t.value === 'var')
          .map((t) => ({ line: t.line, rule: 'no-var', message: 'Unexpected var, use let or const instead.' }));
      }`,
    cases: [
      [[T(SAMPLE)], [{ line: 1, rule: 'no-var', message: 'Unexpected var, use let or const instead.' }]],
      [[T('var a = 1;\nvar b = "var";\nconst variable = 2;')], [{ line: 1, rule: 'no-var', message: 'Unexpected var, use let or const instead.' }, { line: 2, rule: 'no-var', message: 'Unexpected var, use let or const instead.' }]],
      [[T('// var is old\nlet x = 1;')], []],
    ],
    hints: ['Filter by type and value, then map to report objects.'],
    why: 'Checking the token type means `"var"` in a string, `variable` as a name, and the word in a comment are all ignored. A text search for `var` would flag all three.',
    skills: ['linting'],
  }),
  drill({
    slug: 'rule-eqeqeq', title: 'Rule: eqeqeq with a smart option',
    prompt: 'Export `eqeqeq(tokens, smart)`. For every `punctuator` `==` or `!=`, report `{ line, rule: "eqeqeq", message }` with message `"Expected \'===\' and instead saw \'==\'."` (or the `!==`/`!=` version). When `smart` is `true`, skip comparisons where the token right before or right after the operator is the keyword `null`.',
    fn: 'eqeqeq', params: 'tokens, smart',
    sol: code`
      export function eqeqeq(tokens, smart) {
        const out = [];
        tokens.forEach((t, i) => {
          if (t.type !== 'punctuator' || (t.value !== '==' && t.value !== '!=')) return;
          if (smart && (tokens[i - 1]?.value === 'null' || tokens[i + 1]?.value === 'null')) return;
          out.push({ line: t.line, rule: 'eqeqeq', message: "Expected '" + t.value + "=' and instead saw '" + t.value + "'." });
        });
        return out;
      }`,
    cases: [
      [[T(SAMPLE), false], [{ line: 2, rule: 'eqeqeq', message: "Expected '===' and instead saw '=='." }, { line: 3, rule: 'eqeqeq', message: "Expected '!==' and instead saw '!='." }]],
      [[T(SAMPLE), true], [{ line: 2, rule: 'eqeqeq', message: "Expected '===' and instead saw '=='." }]],
      [[T('if (null == x) {}\nif (a === b) {}'), true], []],
    ],
    hints: ['Use the index to look at the neighbors: `tokens[i - 1]` and `tokens[i + 1]`.', 'Build the expected operator by appending `=`.'],
    why: 'Line 5 of the sample (`"a == b"` in a string) is never reported, because the operator is hidden inside a string token. The smart option shows how rules encode judgment: `x == null` is a deliberate idiom for "null or undefined", so many teams allow exactly that case.',
    skills: ['linting'],
  }),
  drill({
    slug: 'rule-no-console', title: 'Rule: no-console with allowed methods',
    prompt: 'Export `noConsole(tokens, allow)`. Report `{ line, rule: "no-console", message: "Unexpected console statement." }` for each identifier `console` followed by a `.` punctuator and an identifier method that is **not** in the `allow` array.',
    fn: 'noConsole', params: 'tokens, allow',
    sol: code`
      export function noConsole(tokens, allow) {
        const out = [];
        for (let i = 0; i + 2 < tokens.length; i++) {
          const [a, dot, method] = [tokens[i], tokens[i + 1], tokens[i + 2]];
          if (a.type === 'identifier' && a.value === 'console' && dot.value === '.' && method.type === 'identifier' && !allow.includes(method.value)) {
            out.push({ line: a.line, rule: 'no-console', message: 'Unexpected console statement.' });
          }
        }
        return out;
      }`,
    cases: [
      [[T(SAMPLE), []], [{ line: 2, rule: 'no-console', message: 'Unexpected console statement.' }, { line: 4, rule: 'no-console', message: 'Unexpected console statement.' }]],
      [[T(SAMPLE), ['error', 'warn']], [{ line: 2, rule: 'no-console', message: 'Unexpected console statement.' }]],
      [[T('const consoleLog = 1;\nlogger.console.log("x");\nconsole;'), []], [{ line: 2, rule: 'no-console', message: 'Unexpected console statement.' }]],
    ],
    hints: ['Look at three tokens at a time: `console`, `.`, method.', "At index `i`, report when `tokens[i]` is the identifier `console`, `tokens[i + 1]` is the punctuator `.`, and `tokens[i + 2]` is an identifier whose value is not in `allow`. Use the line of the `console` token."],
    why: 'A common team rule: no debugging leftovers, but `console.error` and `console.warn` are allowed for real diagnostics. Matching a sequence of tokens is the token-level version of pattern matching, and it ignores `consoleLog` because that is a different identifier. The rule is deliberately simple, so it still flags `logger.console.log`; real ESLint uses scope analysis to be more precise.',
    skills: ['linting'],
  }),
  drill({
    slug: 'rule-max-len', title: 'Rule: max-len', difficulty: 1,
    prompt: 'Export `maxLen(source, max)`. For each line (split on `\\n`) longer than `max` characters, report `{ line, rule: "max-len", message: "This line has a length of N. Maximum allowed is MAX." }`.',
    fn: 'maxLen', params: 'source, max',
    sol: code`
      export function maxLen(source, max) {
        const out = [];
        source.split('\\n').forEach((text, i) => {
          if (text.length > max) out.push({ line: i + 1, rule: 'max-len', message: 'This line has a length of ' + text.length + '. Maximum allowed is ' + max + '.' });
        });
        return out;
      }`,
    cases: [
      [['short\n' + 'x'.repeat(12) + '\nok', 10], [{ line: 2, rule: 'max-len', message: 'This line has a length of 12. Maximum allowed is 10.' }]],
      [['abc\nabcd', 3], [{ line: 2, rule: 'max-len', message: 'This line has a length of 4. Maximum allowed is 3.' }]],
      [['', 80], []],
    ],
    hints: ['Some rules need raw lines, not tokens.'],
    why: 'Not every rule needs tokens: line length is about the raw text. This rule is also a classic example of overlap with formatters; with Prettier wrapping lines, many teams turn `max-len` off so the two tools do not fight.',
    skills: ['linting'],
  }),
  drill({
    slug: 'format-whitespace', title: 'A whitespace formatter',
    prompt: 'Export `formatWhitespace(source)`. Convert `\\r\\n` to `\\n`, remove trailing spaces and tabs from every line, collapse runs of two or more blank lines into one, remove blank lines at the start, and make the file end with exactly one `\\n` (an empty or all-blank file becomes `""`).',
    fn: 'formatWhitespace', params: 'source',
    sol: rcode`
      export function formatWhitespace(source) {
        const lines = source.replace(/\r\n/g, '\n').split('\n').map((l) => l.replace(/[ \t]+$/, ''));
        const out = [];
        for (const line of lines) {
          if (line === '' && out.length && out[out.length - 1] === '') continue;
          out.push(line);
        }
        while (out.length && out[0] === '') out.shift();
        while (out.length && out[out.length - 1] === '') out.pop();
        return out.length ? out.join('\n') + '\n' : '';
      }`,
    cases: [
      [['const a = 1;   \r\nconst b = 2;\t\r\n'], 'const a = 1;\nconst b = 2;\n'],
      [['a\n\n\n\nb'], 'a\n\nb\n'],
      [['\n\nx\n\n\n'], 'x\n'],
      [['  \n\t\n'], ''],
      [['if (x) {\n  y();\n}'], 'if (x) {\n  y();\n}\n'],
    ],
    hints: ['Normalize line endings first, then work line by line.', 'Track whether the previous kept line was blank.'],
    why: 'This is a formatter in miniature: purely mechanical, no judgment, and safe to run on save. Leading indentation is kept, only trailing whitespace goes. Normalizing line endings matters on Windows, where `\\r\\n` otherwise shows up as noise in every diff.',
    skills: ['linting'],
  }),
  parsonsEx({
    slug: 'parsons-rule', title: 'A token rule',
    prompt: 'Arrange the lines into a `noDebugger(tokens)` rule that reports every `debugger` identifier.',
    lines: [
      'function noDebugger(tokens) {',
      '  const reports = [];',
      '  for (const token of tokens) {',
      '    if (token.type === "identifier" && token.value === "debugger") {',
      '      reports.push({ line: token.line, message: "Unexpected debugger statement." });',
      '    }',
      '  }',
      '  return reports;',
      '}',
    ],
    distractors: ['    if (token.value.includes("debugger")) {'],
    hints: ['A rule checks the token type as well as its value.'],
    explanation: 'The rule walks the tokens, matches on both type and exact value, and returns a list of reports for the engine to handle. The distractor uses `includes` on any token, so the string `"remove debugger later"` would be flagged.',
    skills: ['linting'],
  }),
  spotEx({
    slug: 'spot-eqeqeq-includes', title: 'Correct code gets flagged',
    prompt: 'After this rule was added, CI fails on `if (a === b)` with "Expected \'===\' and instead saw \'==\'". Click the buggy line.',
    code: code`
      function eqeqeq(tokens) {
        const reports = [];
        for (const t of tokens) {
          if (t.type !== 'punctuator') continue;
          if (t.value.includes('==') && !t.value.startsWith('!')) {
            reports.push({ line: t.line, message: "Expected '===' and instead saw '=='." });
          }
        }
        return reports;
      }`,
    bugLines: [5],
    hints: ['Does `"===".includes("==")` return true?'],
    explanation: 'The value `===` contains `==`, so the `includes` check matches correct comparisons too. Compare exactly: `t.value === "=="` (and handle `!=` separately). The tokenizer already did the hard work of splitting operators; the rule should use its exact values.',
    skills: ['debugging', 'linting'],
  }),
  matchEx({
    slug: 'match-quality-tools',
    prompt: 'Match each tool with its job in a JavaScript project.',
    pairs: [
      ['ESLint', 'Reports likely bugs and convention breaks'],
      ['Prettier', 'Rewrites code into one consistent style'],
      ['`tsc --noEmit`', 'Type-checks without producing output files'],
      ['lint-staged', 'Runs checks only on files staged for commit'],
      ['EditorConfig', 'Shares basic editor settings like indent size'],
    ],
    hints: ['Which one changes code, and which only reports?'],
    explanation: 'Each tool has a narrow job: the linter judges, the formatter rewrites, the type checker proves types, lint-staged keeps pre-commit hooks fast, and EditorConfig gets editors to agree before any tool runs.',
  }),
  tested({
    slug: 'lint-engine', title: 'Challenge: a lint engine', difficulty: 3,
    prompt: [
      'Export `lint(tokens, rules, config)`. `rules` maps rule names to functions `(tokens) => [{ line, message }]`. `config` maps rule names to `"off"`, `"warn"`, `"error"` or `0`, `1`, `2`. Rules missing from `config` are off.',
      '- If `config` names a rule not in `rules`, throw `Error("Definition for rule \'NAME\' was not found")`.',
      '- Comment tokens are directives: `// eslint-disable-next-line` suppresses reports on the next line; `// eslint-disable-line` on the same line. If rule names follow (comma-separated), only those rules are suppressed; otherwise all rules are.',
      '- Return `{ messages, errorCount, warningCount }` where each message is `{ line, rule, severity, message }` with severity `"error"` or `"warning"`, sorted by line, then rule name.',
    ].join('\n'),
    fn: 'lint', params: 'tokens, rules, config',
    pre: `const RULES = {
  'no-var': (ts) => ts.filter((t) => t.value === 'var' && t.type === 'keyword').map((t) => ({ line: t.line, message: 'Unexpected var.' })),
  eqeqeq: (ts) => ts.filter((t) => t.type === 'punctuator' && (t.value === '==' || t.value === '!=')).map((t) => ({ line: t.line, message: 'Use ' + t.value + '=.' })),
  'no-console': (ts) => ts.filter((t) => t.value === 'console').map((t) => ({ line: t.line, message: 'No console.' })),
};`,
    sol: rcode`
      export function lint(tokens, rules, config) {
        const LEVEL = { off: null, 0: null, warn: 'warning', 1: 'warning', error: 'error', 2: 'error' };
        for (const name of Object.keys(config)) {
          if (!Object.hasOwn(rules, name)) throw new Error("Definition for rule '" + name + "' was not found");
        }
        const disabled = [];
        for (const t of tokens) {
          if (t.type !== 'comment') continue;
          const m = /^\/\/\s*eslint-disable-(next-line|line)\b\s*(.*)$/.exec(t.value);
          if (!m) continue;
          const names = m[2].split(',').map((s) => s.trim()).filter(Boolean);
          disabled.push({ line: m[1] === 'line' ? t.line : t.line + 1, names });
        }
        const isDisabled = (line, rule) => disabled.some((d) => d.line === line && (d.names.length === 0 || d.names.includes(rule)));
        const messages = [];
        for (const [rule, setting] of Object.entries(config)) {
          const severity = LEVEL[setting];
          if (!severity) continue;
          for (const r of rules[rule](tokens)) {
            if (!isDisabled(r.line, rule)) messages.push({ line: r.line, rule, severity, message: r.message });
          }
        }
        messages.sort((a, b) => a.line - b.line || (a.rule < b.rule ? -1 : a.rule > b.rule ? 1 : 0));
        return {
          messages,
          errorCount: messages.filter((m) => m.severity === 'error').length,
          warningCount: messages.filter((m) => m.severity === 'warning').length,
        };
      }`,
    tests: [
      ['severities and sorting', `const tokens = ${JSON.stringify(T(SAMPLE))};
assert.deepStrictEqual(mod.lint(tokens, RULES, { eqeqeq: 'error', 'no-var': 1, 'no-console': 'warn' }), {
  messages: [
    { line: 1, rule: 'no-var', severity: 'warning', message: 'Unexpected var.' },
    { line: 2, rule: 'eqeqeq', severity: 'error', message: 'Use ===.' },
    { line: 2, rule: 'no-console', severity: 'warning', message: 'No console.' },
    { line: 3, rule: 'eqeqeq', severity: 'error', message: 'Use !==.' },
    { line: 4, rule: 'no-console', severity: 'warning', message: 'No console.' },
  ],
  errorCount: 2, warningCount: 3,
});`],
      ['off rules and unconfigured rules do not run', `const tokens = ${JSON.stringify(T(SAMPLE))};
const r = mod.lint(tokens, RULES, { eqeqeq: 'off', 'no-var': 2 }); assert.deepStrictEqual(r.messages.map((m) => m.rule), ['no-var']); assert.equal(r.errorCount, 1);
assert.deepStrictEqual(mod.lint(tokens, RULES, { 'no-console': 0 }), { messages: [], errorCount: 0, warningCount: 0 });`],
      ['disable directives', `const tokens = ${JSON.stringify(T('// eslint-disable-next-line no-console\nconsole.log(a == b);\nvar x; // eslint-disable-line\n// eslint-disable-next-line\nconsole.log(y != z);\nconsole.log(1);'))};
assert.deepStrictEqual(mod.lint(tokens, RULES, { eqeqeq: 'error', 'no-var': 'error', 'no-console': 'warn' }).messages, [
  { line: 2, rule: 'eqeqeq', severity: 'error', message: 'Use ===.' },
  { line: 6, rule: 'no-console', severity: 'warning', message: 'No console.' },
]);`],
      ['a directive may list several rules', `const tokens = ${JSON.stringify(T('var a = b == c; // eslint-disable-line no-var, eqeqeq\nvar d;'))};
assert.deepStrictEqual(mod.lint(tokens, RULES, { eqeqeq: 'error', 'no-var': 'error' }).messages, [{ line: 2, rule: 'no-var', severity: 'error', message: 'Unexpected var.' }]);`],
      ['unknown rules throw', `assert.throws(() => mod.lint([], RULES, { 'no-alert': 'error' }), /Definition for rule 'no-alert' was not found/);`],
    ],
    hints: ['First collect the disable directives from comment tokens: which line, which rules.', 'Map the setting to a severity with a lookup table; skip rules that map to nothing.', 'Sort with `a.line - b.line || ruleCompare`.'],
    why: 'This is the shape of ESLint\'s core loop: configuration chooses which rules run and how loudly, rules only produce reports, and the engine filters them through inline directives before reporting. Keeping rules ignorant of severity and directives is what makes thousands of community rules composable.',
    skills: ['linting', 'higher-order-functions'],
  }),
  tested({
    slug: 'apply-fixes', title: 'Apply autofixes without collisions',
    prompt: [
      'Rules can attach fixes: `{ range: [start, end], text }` meaning "replace characters `start` to `end` (exclusive) with `text`". Export `applyFixes(source, fixes)`.',
      '- Consider fixes in order of `range[0]` (keep the original order for equal starts).',
      '- Apply a fix only if it starts **strictly after** the end of the last applied fix; otherwise skip it. (As in ESLint, a fix that starts exactly where the previous one ended also counts as a collision.)',
      'Return `{ output, applied, skipped }` (counts). Do not mutate `fixes`.',
    ].join('\n'),
    fn: 'applyFixes', params: 'source, fixes',
    sol: code`
      export function applyFixes(source, fixes) {
        const sorted = fixes.map((f, i) => ({ ...f, i })).sort((a, b) => a.range[0] - b.range[0] || a.i - b.i);
        let output = '';
        let pos = 0;
        let lastEnd = -1;
        let applied = 0;
        let skipped = 0;
        for (const fix of sorted) {
          const [start, end] = fix.range;
          if (start <= lastEnd) { skipped++; continue; }
          output += source.slice(pos, start) + fix.text;
          pos = end;
          lastEnd = end;
          applied++;
        }
        return { output: output + source.slice(pos), applied, skipped };
      }`,
    tests: [
      ['applies fixes in position order', `const src = 'var a = b == c;';
assert.deepStrictEqual(mod.applyFixes(src, [{ range: [10, 12], text: '===' }, { range: [0, 3], text: 'let' }]), { output: 'let a = b === c;', applied: 2, skipped: 0 });`],
      ['overlapping fixes are skipped', `const src = 'abcdef';
assert.deepStrictEqual(mod.applyFixes(src, [{ range: [1, 4], text: 'X' }, { range: [2, 3], text: 'Y' }, { range: [5, 6], text: 'Z' }]), { output: 'aXeZ', applied: 2, skipped: 1 });
assert.deepStrictEqual(mod.applyFixes(src, [{ range: [0, 2], text: '' }, { range: [2, 3], text: 'C' }]), { output: 'cdef', applied: 1, skipped: 1 });`],
      ['equal starts keep the original order; inserts work', `assert.deepStrictEqual(mod.applyFixes('ab', [{ range: [1, 1], text: '1' }, { range: [1, 1], text: '2' }, { range: [2, 2], text: ';' }]), { output: 'a1b;', applied: 2, skipped: 1 });`],
      ['does not mutate the input', `const fixes = [{ range: [3, 4], text: 'x' }, { range: [0, 1], text: 'y' }]; mod.applyFixes('abcd', fixes); assert.deepStrictEqual(fixes.map((f) => f.range[0]), [3, 0]);`],
    ],
    hints: ['Copy and sort the fixes, then build the output in one left-to-right pass.', 'Track the end of the last applied fix; a new fix must start after it.'],
    why: 'Two fixes touching the same characters cannot both be applied safely, so the engine applies the first and skips the other. ESLint then re-lints and repeats (up to 10 passes), so a skipped fix usually gets applied on the next pass. It is the engine side of the challenge from a different angle: turning reports into edits instead of filtering them.',
    skills: ['linting', 'immutability'],
    reviewOf: `${C}/linting/lint-engine`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const PKGS = [
  { name: '@acme/utils', dir: 'packages/utils', version: '1.0.0', dependencies: { zod: '^3.22.0' } },
  { name: '@acme/ui', dir: 'packages/ui', version: '2.1.0', dependencies: { '@acme/utils': 'workspace:*', react: '^18.2.0' } },
  { name: '@acme/ui-kit', dir: 'packages/ui-kit', version: '0.3.0', dependencies: { '@acme/ui': 'workspace:^' } },
  { name: '@acme/api', dir: 'apps/api', version: '1.4.0', dependencies: { '@acme/utils': 'workspace:*', zod: '^3.23.0' }, devDependencies: { vitest: '^1.6.0' } },
  { name: '@acme/web', dir: 'apps/web', version: '3.0.0', dependencies: { '@acme/ui': 'workspace:^', react: '^18.2.0' }, devDependencies: { vitest: '^1.5.0', '@acme/utils': 'workspace:*' } },
];

const monorepos = lesson('monorepos', 'Monorepos and Workspaces', `
## Many packages, one repository

A **monorepo** keeps several related packages in one repository: shared utilities, a UI library, an API, and a web app. npm, pnpm, and Yarn all support **workspaces**:

\`\`\`json
// root package.json
{ "private": true, "workspaces": ["packages/*", "apps/*"] }
\`\`\`

- \`npm install\` at the root installs everything once and **links** each workspace package into \`node_modules\`, so \`import "@acme/utils"\` in the web app uses the local source, not a published copy.
- \`npm run build --workspace=apps/web\` runs a script in one package; \`--workspaces\` runs it in all of them.
- pnpm and Yarn add the \`workspace:\` protocol (\`"@acme/utils": "workspace:*"\`) to say "always use the local package". It is rewritten to a real version when publishing.

### Worked example: build order

\`\`\`text
@acme/utils   (no internal deps)
@acme/ui      -> @acme/utils
@acme/api     -> @acme/utils
@acme/web     -> @acme/ui, @acme/utils
\`\`\`

1. A package can only be built after the packages it depends on. That is a **topological order** of the dependency graph.
2. \`utils\` has no internal dependencies, so it goes first.
3. With \`utils\` done, both \`api\` and \`ui\` are ready. They do not depend on each other, so they can build **in parallel**.
4. \`web\` waits for \`ui\`. Order: \`utils\` → \`api\` + \`ui\` → \`web\`.

Tools like Turborepo and Nx add two ideas on top: **affected** detection (only build and test packages touched by a change, plus everything that depends on them) and **caching** (skip a task whose inputs have not changed).

### Common mistakes

- Importing a sibling package without declaring it as a dependency. It works by accident through hoisting, then breaks in CI or after publishing.
- Dependency cycles between workspaces. There is no valid build order.
- Letting the same external dependency drift to different ranges in different packages, which installs several copies.
- Detecting changes with a plain prefix check: \`packages/ui\` is also a prefix of \`packages/ui-kit\`.
`, [
  quiz({
    slug: 'quiz-workspaces',
    prompt: 'In an npm workspaces monorepo, `apps/web` depends on `@acme/ui`, which lives in `packages/ui`. After `npm install` at the root, what does `import "@acme/ui"` load?',
    options: ['The local `packages/ui` source, through a link in `node_modules`', 'The latest `@acme/ui` from the npm registry', 'Nothing until `@acme/ui` is published', 'A copy of `packages/ui` made at install time, which does not see later edits'],
    answer: 0,
    hints: ['Workspaces exist so that local changes are visible immediately.'],
    explanation: 'npm links workspace packages into `node_modules` (a symlink to the folder), so edits in `packages/ui` are visible in the web app right away, with no publish step.',
  }),
  outputEx({
    slug: 'out-waves',
    prompt: 'This code groups packages into build "waves" (each wave depends only on earlier waves). Predict the output.',
    code: code`
      const deps = { utils: [], ui: ['utils'], api: ['utils'], web: ['ui', 'utils'], docs: ['web'] };
      const done = new Set();
      let wave = 1;
      while (done.size < Object.keys(deps).length) {
        const ready = Object.keys(deps).filter((p) => !done.has(p) && deps[p].every((d) => done.has(d)));
        console.log('wave ' + wave + ': ' + ready.sort().join(', '));
        ready.forEach((p) => done.add(p));
        wave++;
      }`,
    hints: ['A package is ready when all of its dependencies are done.'],
    explanation: '`utils` has no dependencies, so it forms wave 1. Then `api` and `ui` are both ready and can run in parallel. `web` needs `ui`, and `docs` needs `web`, so each gets its own wave. The number of waves, not the number of packages, sets the minimum build time.',
  }),
  flashcard({
    slug: 'card-workspace-protocol',
    front: 'What does `"@acme/utils": "workspace:^"` become when the package is published?',
    back: 'A normal range built from the local package\'s current version, such as `"^1.0.0"`. `workspace:*` becomes the exact version and `workspace:~` becomes `~1.0.0`.',
    explanation: 'The protocol guarantees local linking during development, and publishing converts it into a range that works for users installing from the registry.',
  }),
  stepsEx({
    slug: 'worked-affected',
    title: 'Which packages does a change affect?',
    prompt: 'Packages: `utils` (packages/utils), `ui` (packages/ui, depends on utils), `ui-kit` (packages/ui-kit, depends on ui), `api` (apps/api, depends on utils), `web` (apps/web, depends on ui). A pull request changes `packages/ui/src/button.tsx`.',
    steps: [
      { text: 'Find the package that owns the file: its directory must be a prefix of the path **followed by a slash**. `packages/ui/` matches.',
        question: 'Does `ui-kit` own the file too?', options: ['Yes, `packages/ui` is a prefix of `packages/ui-kit`', 'No, the path does not start with `packages/ui-kit/`'], answer: 1 },
      { text: 'Only `ui` changed directly. But anything that depends on `ui` may break, so walk the graph in reverse.',
        question: 'Which packages depend on `ui`, directly or indirectly?', options: ['`utils` and `api`', '`ui-kit` and `web`', 'Every package'], answer: 1 },
      { text: '`ui-kit` and `web` depend on `ui`. Nothing depends on them, so the walk stops. `utils` and `api` are untouched: `ui` depends on `utils`, not the other way around.',
        question: 'In what order should the affected packages build?', options: ['`ui` first, then `ui-kit` and `web` in parallel', 'All three in parallel, since they share a cache', '`web` first'], answer: 0 },
      { text: 'Affected set: `ui`, `ui-kit`, `web`. Build `ui` first, then `ui-kit` and `web` together. CI runs 3 packages instead of 5, and the savings grow with the repository.' },
    ],
    hints: ['Changes flow from a package to the packages that depend on it.'],
    explanation: 'Affected detection is "find the owner, then collect its dependents" on the reversed graph, followed by a topological order. It is how large monorepos keep CI fast without skipping anything that could break.',
  }),
  drill({
    slug: 'workspace-glob', title: 'Match a workspace glob',
    prompt: 'Export `matchWorkspaceGlob(pattern, dir)`. Both are `/`-separated paths. In the pattern, a segment `**` matches zero or more whole segments; inside any other segment, `*` matches any characters (but never `/`). Everything else must match exactly. Return a boolean.',
    fn: 'matchWorkspaceGlob', params: 'pattern, dir',
    sol: code`
      export function matchWorkspaceGlob(pattern, dir) {
        const segMatch = (p, s) => {
          const parts = p.split('*');
          if (parts.length === 1) return p === s;
          if (!s.startsWith(parts[0]) || !s.endsWith(parts[parts.length - 1])) return false;
          let pos = parts[0].length;
          const limit = s.length - parts[parts.length - 1].length;
          for (const mid of parts.slice(1, -1)) {
            const at = s.indexOf(mid, pos);
            if (at === -1 || at + mid.length > limit) return false;
            pos = at + mid.length;
          }
          return pos <= limit;
        };
        const match = (ps, ss) => {
          if (ps.length === 0) return ss.length === 0;
          if (ps[0] === '**') return match(ps.slice(1), ss) || (ss.length > 0 && match(ps, ss.slice(1)));
          return ss.length > 0 && segMatch(ps[0], ss[0]) && match(ps.slice(1), ss.slice(1));
        };
        return match(pattern.split('/'), dir.split('/'));
      }`,
    cases: [
      [['packages/*', 'packages/ui'], true],
      [['packages/*', 'packages/ui/nested'], false],
      [['packages/*', 'apps/web'], false],
      [['apps/**', 'apps/web/admin'], true],
      [['apps/**', 'apps'], true],
      [['packages/ui-*', 'packages/ui-kit'], true],
      [['packages/ui-*', 'packages/ui'], false],
      [['tools/cli', 'tools/cli'], true],
      [['**/plugins/*', 'apps/web/plugins/auth'], true],
      [['*-*-*', 'a-b'], false],
    ],
    hints: ['Split both into segments and match recursively.', 'For `**`, try matching zero segments, or consume one segment and keep the `**`.', 'Within a segment, `*` is a wildcard for any characters.'],
    why: 'Workspace globs decide which folders become packages. `*` stays inside one folder level, so `packages/*` does not pick up nested folders, while `**` can descend any depth. Recursion makes the "zero or more" behavior of `**` easy to express.',
    skills: ['monorepos', 'recursion'],
  }),
  drill({
    slug: 'list-workspaces', title: 'List workspace packages',
    prompt: 'Export `listWorkspaces(globs, dirs)`. `dirs` lists every folder that contains a `package.json`. Return, sorted, the folders matched by at least one glob and by no negated glob (a glob starting with `!`). Globs only use `*` as a whole segment (one folder level) in this exercise.',
    fn: 'listWorkspaces', params: 'globs, dirs',
    sol: code`
      export function listWorkspaces(globs, dirs) {
        const matches = (glob, dir) => {
          const g = glob.split('/'), d = dir.split('/');
          return g.length === d.length && g.every((seg, i) => seg === '*' || seg === d[i]);
        };
        const include = globs.filter((g) => !g.startsWith('!'));
        const exclude = globs.filter((g) => g.startsWith('!')).map((g) => g.slice(1));
        return dirs.filter((d) => include.some((g) => matches(g, d)) && !exclude.some((g) => matches(g, d))).sort();
      }`,
    cases: [
      [[['packages/*', 'apps/*'], ['packages/utils', 'apps/web', 'packages/ui', 'docs', 'packages/ui/examples']], ['apps/web', 'packages/ui', 'packages/utils']],
      [[['packages/*', '!packages/legacy'], ['packages/a', 'packages/legacy']], ['packages/a']],
      [[['tools/cli'], ['tools/cli', 'tools/other']], ['tools/cli']],
      [[[], ['packages/a']], []],
    ],
    hints: ['Split the globs into includes and excludes first.', "Match a glob against a folder segment by segment: same length, and each glob segment is `*` or equal. Keep a folder when some include matches and no exclude (the glob without its `!`) matches, then sort."],
    why: 'The `workspaces` field is the source of truth for what counts as a package. Negations let you keep an old package in the tree without installing or building it, and the root folder itself (`docs` here, or `.`) is not a workspace unless a glob says so.',
    skills: ['monorepos'],
  }),
  drill({
    slug: 'workspace-graph', title: 'Build the internal dependency graph',
    prompt: 'Export `workspaceGraph(packages)`. Each package has `name` and optional `dependencies` and `devDependencies`. Return an object mapping every package name to a sorted, unique array of the **workspace** packages it depends on (from both sections). External packages are ignored.',
    fn: 'workspaceGraph', params: 'packages',
    sol: code`
      export function workspaceGraph(packages) {
        const names = new Set(packages.map((p) => p.name));
        const graph = {};
        for (const p of packages) {
          const deps = [...Object.keys(p.dependencies ?? {}), ...Object.keys(p.devDependencies ?? {})];
          graph[p.name] = [...new Set(deps.filter((d) => names.has(d)))].sort();
        }
        return graph;
      }`,
    cases: [
      [[PKGS], { '@acme/utils': [], '@acme/ui': ['@acme/utils'], '@acme/ui-kit': ['@acme/ui'], '@acme/api': ['@acme/utils'], '@acme/web': ['@acme/ui', '@acme/utils'] }],
      [[[{ name: 'a', dependencies: { b: '1' } }, { name: 'b', devDependencies: { a: '1', lodash: '4' } }]], { a: ['b'], b: ['a'] }],
      [[[]], {}],
    ],
    hints: ['Put all workspace names in a `Set` first, then filter each package\'s dependency names.', 'For each package, combine the keys of `dependencies ?? {}` and `devDependencies ?? {}`, keep the ones in the Set, de-duplicate, and sort. A package with no workspace dependencies maps to `[]`.'],
    why: 'Only edges between workspace packages matter for build order and affected detection; external packages come from the registry already built. Dev dependencies count too: a package\'s tests may need a sibling\'s build. The second case is a cycle, which the next exercise must detect.',
    skills: ['monorepos', 'data-transformation'],
  }),
  tested({
    slug: 'build-order', title: 'Topological build order',
    prompt: [
      'Export `buildOrder(graph)`. `graph` maps each package to the packages it depends on. Return all packages in an order where every package comes after its dependencies. When several packages are ready at once, take them alphabetically.',
      'If a cycle makes this impossible, throw `Error("Cycle detected among: a, b")` listing the packages that could not be ordered, sorted.',
    ].join('\n\n'),
    fn: 'buildOrder', params: 'graph',
    sol: code`
      export function buildOrder(graph) {
        const remaining = new Map(Object.entries(graph).map(([name, deps]) => [name, new Set(deps)]));
        const order = [];
        while (remaining.size) {
          const ready = [...remaining].filter(([, deps]) => deps.size === 0).map(([name]) => name).sort();
          if (ready.length === 0) throw new Error('Cycle detected among: ' + [...remaining.keys()].sort().join(', '));
          const next = ready[0];
          order.push(next);
          remaining.delete(next);
          for (const deps of remaining.values()) deps.delete(next);
        }
        return order;
      }`,
    tests: [
      ['dependencies come first', `assert.deepStrictEqual(mod.buildOrder({ web: ['ui', 'utils'], ui: ['utils'], api: ['utils'], utils: [] }), ['utils', 'api', 'ui', 'web']);`],
      ['alphabetical among ready packages', `assert.deepStrictEqual(mod.buildOrder({ c: [], b: [], a: ['c'] }), ['b', 'c', 'a']);`],
      ['cycles are reported', `assert.throws(() => mod.buildOrder({ a: ['b'], b: ['c'], c: ['a'], d: [] }), { message: 'Cycle detected among: a, b, c' }); assert.throws(() => mod.buildOrder({ x: ['x'] }), { message: 'Cycle detected among: x' });`],
      ['empty graph', `assert.deepStrictEqual(mod.buildOrder({}), []);`],
    ],
    hints: ['Repeatedly take a package with no remaining dependencies, then remove it from everyone else\'s list.', 'If nothing is ready but packages remain, they form (or wait on) a cycle.'],
    why: 'This is Kahn\'s algorithm, the standard topological sort. Choosing alphabetically among ready packages makes the order deterministic, so CI logs are comparable between runs. Packages stuck behind a cycle are reported too, since none of them can be built.',
    skills: ['monorepos'],
  }),
  drill({
    slug: 'rewrite-workspace-deps', title: 'Rewrite workspace: specs for publishing',
    prompt: [
      'Export `rewriteWorkspaceDeps(pkg, versions)`. `versions` maps workspace package names to their current versions. Return a **new** manifest where, in `dependencies`, `devDependencies`, `peerDependencies`, and `optionalDependencies`, every `workspace:` spec is replaced:',
      '- `workspace:*` → the exact version; `workspace:^` → `^VERSION`; `workspace:~` → `~VERSION`;',
      '- `workspace:RANGE` (anything else) → `RANGE`.',
      'Throw `Error("Unknown workspace package: NAME")` if a `workspace:*`, `^`, or `~` spec names a package missing from `versions`.',
    ].join('\n'),
    fn: 'rewriteWorkspaceDeps', params: 'pkg, versions',
    sol: code`
      export function rewriteWorkspaceDeps(pkg, versions) {
        const out = { ...pkg };
        for (const section of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
          if (!pkg[section]) continue;
          out[section] = {};
          for (const [name, spec] of Object.entries(pkg[section])) {
            if (!spec.startsWith('workspace:')) { out[section][name] = spec; continue; }
            const rest = spec.slice('workspace:'.length);
            if (rest === '*' || rest === '^' || rest === '~') {
              if (!Object.hasOwn(versions, name)) throw new Error('Unknown workspace package: ' + name);
              out[section][name] = (rest === '*' ? '' : rest) + versions[name];
            } else {
              out[section][name] = rest;
            }
          }
        }
        return out;
      }`,
    cases: [
      [[{ name: '@acme/web', dependencies: { '@acme/ui': 'workspace:^', '@acme/utils': 'workspace:*', react: '^18.2.0' }, devDependencies: { '@acme/config': 'workspace:~' } }, { '@acme/ui': '2.1.0', '@acme/utils': '1.0.0', '@acme/config': '0.4.2' }],
        { name: '@acme/web', dependencies: { '@acme/ui': '^2.1.0', '@acme/utils': '1.0.0', react: '^18.2.0' }, devDependencies: { '@acme/config': '~0.4.2' } }],
      [[{ name: 'x', peerDependencies: { '@acme/ui': 'workspace:>=2.0.0' } }, {}], { name: 'x', peerDependencies: { '@acme/ui': '>=2.0.0' } }],
      [[{ name: 'y' }, {}], { name: 'y' }],
    ],
    hints: ['Strip the `workspace:` prefix, then branch on what is left.', "After `spec.slice('workspace:'.length)`: `*` gives the version, `^` and `~` give that prefix plus the version, and anything else is an explicit range kept as it is. Copy each section so the input manifest is never changed."],
    why: '`workspace:` only means something inside the monorepo. Published manifests must contain real ranges, or users would get an install error. Deriving the range from the local version at publish time keeps internal packages in lockstep without hand-editing versions.',
    skills: ['monorepos', 'dependency-management'],
  }),
  drill({
    slug: 'version-mismatches', title: 'Find mismatched external versions',
    prompt: 'Export `versionMismatches(packages)`. For each **external** dependency (not a workspace package name) used with two or more different ranges across `dependencies` and `devDependencies` of all packages, return a line `"DEP: RANGE1 (pkgA, pkgB); RANGE2 (pkgC)"` with ranges sorted as strings and package names sorted. Sort lines by dependency name.',
    fn: 'versionMismatches', params: 'packages',
    sol: code`
      export function versionMismatches(packages) {
        const names = new Set(packages.map((p) => p.name));
        const usage = new Map();
        for (const p of packages) {
          for (const [dep, range] of Object.entries({ ...(p.dependencies ?? {}), ...(p.devDependencies ?? {}) })) {
            if (names.has(dep)) continue;
            if (!usage.has(dep)) usage.set(dep, new Map());
            const byRange = usage.get(dep);
            if (!byRange.has(range)) byRange.set(range, []);
            byRange.get(range).push(p.name);
          }
        }
        return [...usage]
          .filter(([, byRange]) => byRange.size > 1)
          .map(([dep, byRange]) => dep + ': ' + [...byRange.keys()].sort().map((r) => r + ' (' + byRange.get(r).sort().join(', ') + ')').join('; '))
          .sort();
      }`,
    cases: [
      [[PKGS], ['vitest: ^1.5.0 (@acme/web); ^1.6.0 (@acme/api)', 'zod: ^3.22.0 (@acme/utils); ^3.23.0 (@acme/api)']],
      [[[{ name: 'a', dependencies: { react: '^18.2.0' } }, { name: 'b', dependencies: { react: '^18.2.0' } }]], []],
      [[[{ name: 'z', dependencies: { lodash: '^4.0.0', a: '1.0.0' } }, { name: 'a', devDependencies: { lodash: '^4.17.0', z: '2.0.0' } }, { name: 'm', dependencies: { lodash: '^4.0.0', a: '1.1.0' } }]], ['lodash: ^4.0.0 (m, z); ^4.17.0 (a)']],
    ],
    hints: ['Build a map: dependency → range → list of packages.', "Skip names that are workspace packages. Keep only dependencies with two or more ranges; sort the ranges and each list of package names as strings, then join them as `RANGE (a, b)` parts separated by `; `."],
    why: 'Different ranges for the same library across a monorepo lead to several installed copies, larger bundles, and "works in one app, breaks in another" bugs. Tools like `syncpack` and `manypkg` run this check in CI so the drift gets fixed when it starts.',
    skills: ['monorepos', 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-kahn', title: 'Kahn\'s algorithm',
    prompt: 'Arrange the lines into `topoSort(graph)`, which repeatedly takes a package whose dependencies are all built.',
    lines: [
      'function topoSort(graph) {',
      '  const done = [];',
      '  const pending = new Set(Object.keys(graph));',
      '  while (pending.size > 0) {',
      '    const next = [...pending].find((p) => graph[p].every((d) => done.includes(d)));',
      '    if (next === undefined) throw new Error("cycle");',
      '    done.push(next);',
      '    pending.delete(next);',
      '  }',
      '  return done;',
      '}',
    ],
    distractors: ['    const next = [...pending].find((p) => graph[p].length === 0);'],
    hints: ['A package is ready when all of its dependencies are already in `done`.'],
    explanation: 'Each round picks a package whose dependencies are all done, records it, and removes it from the pending set; if none qualifies, the rest form a cycle. The distractor only accepts packages with no dependencies at all, so the loop would throw as soon as it needed a package that has dependencies.',
    skills: ['monorepos'],
  }),
  spotEx({
    slug: 'spot-prefix-affected', title: 'Too many packages rebuild',
    prompt: 'A change to `packages/ui-kit/src/grid.ts` makes CI rebuild `@acme/ui` and everything that depends on it, even though only `@acme/ui-kit` changed. Click the buggy line.',
    code: code`
      function changedPackages(packages, files) {
        const changed = new Set();
        for (const file of files) {
          for (const pkg of packages) {
            if (file.startsWith(pkg.dir)) {
              changed.add(pkg.name);
            }
          }
        }
        return [...changed];
      }`,
    bugLines: [5],
    hints: ['Is `packages/ui` a prefix of `packages/ui-kit/src/grid.ts`?'],
    explanation: '`"packages/ui-kit/..."` starts with `"packages/ui"`, so `@acme/ui` is wrongly marked as changed. Check `file.startsWith(pkg.dir + "/")` so only real children of the folder match. The extra rebuilds happen later, but the faulty test is on line 5.',
    skills: ['debugging', 'monorepos'],
  }),
  fillEx({
    slug: 'fill-workspaces', title: 'Workspace commands',
    prompt: 'Fill in the blanks: declare the workspaces, run the web app\'s dev script alone, and run tests in every workspace.',
    template: '// package.json at the root\n{ "private": true, "___": ["packages/*", "apps/*"] }\n\n$ npm run dev --___=apps/web\n$ npm test --___',
    blanks: [['workspaces'], ['workspace', 'w'], ['workspaces', 'ws']],
    hints: ['The flag for one package is singular; for all packages it is plural.'],
    explanation: '`workspaces` in the root manifest lists the package folders. `--workspace` (or `-w`) targets one package, and `--workspaces` runs the script in every package that defines it.',
  }),
  tested({
    slug: 'task-plan', title: 'Challenge: affected packages in parallel waves', difficulty: 3,
    prompt: [
      'Export `taskPlan(packages, changedFiles)`. Each package has `name`, `dir`, and optional `dependencies`/`devDependencies` (workspace packages are the ones named in `packages`).',
      '1. A file belongs to a package if it starts with `dir + "/"`. A changed file that belongs to **no** package affects **every** package, unless it ends with `.md`.',
      '2. The affected set is the directly changed packages plus everything that depends on them, transitively.',
      '3. Return the affected packages as **waves**: an array of arrays, where each wave holds the affected packages whose affected workspace dependencies are all in earlier waves, sorted alphabetically.',
      '4. If affected packages form a cycle, throw `Error("Cycle detected")`.',
    ].join('\n'),
    fn: 'taskPlan', params: 'packages, changedFiles',
    pre: `const PKGS = ${JSON.stringify(PKGS)};`,
    sol: code`
      export function taskPlan(packages, changedFiles) {
        const names = new Set(packages.map((p) => p.name));
        const depsOf = new Map(packages.map((p) => [p.name, Object.keys({ ...(p.dependencies ?? {}), ...(p.devDependencies ?? {}) }).filter((d) => names.has(d))]));
        const affected = new Set();
        for (const file of changedFiles) {
          const owner = packages.find((p) => file.startsWith(p.dir + '/'));
          if (owner) affected.add(owner.name);
          else if (!file.endsWith('.md')) packages.forEach((p) => affected.add(p.name));
        }
        let grew = true;
        while (grew) {
          grew = false;
          for (const [name, deps] of depsOf) {
            if (!affected.has(name) && deps.some((d) => affected.has(d))) { affected.add(name); grew = true; }
          }
        }
        const waves = [];
        const done = new Set();
        while (done.size < affected.size) {
          const wave = [...affected].filter((n) => !done.has(n) && depsOf.get(n).every((d) => !affected.has(d) || done.has(d))).sort();
          if (wave.length === 0) throw new Error('Cycle detected');
          wave.forEach((n) => done.add(n));
          waves.push(wave);
        }
        return waves;
      }`,
    tests: [
      ['a leaf change affects its dependents', `assert.deepStrictEqual(mod.taskPlan(PKGS, ['packages/ui/src/button.tsx']), [['@acme/ui'], ['@acme/ui-kit', '@acme/web']]);`],
      ['a shared package fans out', `assert.deepStrictEqual(mod.taskPlan(PKGS, ['packages/utils/index.ts']), [['@acme/utils'], ['@acme/api', '@acme/ui'], ['@acme/ui-kit', '@acme/web']]);`],
      ['prefixes are not ownership', `assert.deepStrictEqual(mod.taskPlan(PKGS, ['packages/ui-kit/grid.ts', 'apps/api/server.ts']), [['@acme/api', '@acme/ui-kit']]);`],
      ['root files affect everything, except docs', `assert.deepStrictEqual(mod.taskPlan(PKGS, ['README.md']), []); assert.deepStrictEqual(mod.taskPlan(PKGS, ['tsconfig.base.json']), [['@acme/utils'], ['@acme/api', '@acme/ui'], ['@acme/ui-kit', '@acme/web']]);`],
      ['dev dependencies count, cycles throw', `const pk = [{ name: 'a', dir: 'a', dependencies: { b: '1' } }, { name: 'b', dir: 'b', devDependencies: { a: '1' } }, { name: 'c', dir: 'c' }];
assert.throws(() => mod.taskPlan(pk, ['a/x.js']), /Cycle detected/); assert.deepStrictEqual(mod.taskPlan(pk, ['c/x.js']), [['c']]);`],
    ],
    hints: ['Find the directly changed packages first, remembering the `dir + "/"` rule.', 'Grow the affected set until a full pass adds nothing new.', 'Build waves like the build-order exercise, but only among affected packages.'],
    why: 'This is what `turbo run build --filter=...[origin/main]` or `nx affected` do: find owners, expand to dependents, and schedule in parallel waves. Unaffected dependencies (like `@acme/utils` in the first test) are not rebuilt, because their cached output is still valid. Treating unknown root files as "affects everything" is the safe default: a changed shared config can break any package.',
    skills: ['monorepos', 'system-design'],
  }),
  tested({
    slug: 'cascade-bumps', title: 'Cascade version bumps to dependents',
    prompt: [
      'When a workspace package is released, packages that depend on it need a new release too. Export `cascadeBumps(packages, bumps)`. Each package has `name`, `version`, and optional `dependencies`; `bumps` maps some names to their new versions.',
      'Every package that depends (directly or transitively, through `dependencies` only) on a bumped package, and is not in `bumps` itself, gets a **patch** bump. Return an object with every package that gets a new version (the explicit bumps plus the cascaded ones).',
    ].join('\n\n'),
    fn: 'cascadeBumps', params: 'packages, bumps',
    pre: `const PKGS = ${JSON.stringify(PKGS)};`,
    sol: code`
      export function cascadeBumps(packages, bumps) {
        const result = { ...bumps };
        let grew = true;
        while (grew) {
          grew = false;
          for (const p of packages) {
            if (Object.hasOwn(result, p.name)) continue;
            if (Object.keys(p.dependencies ?? {}).some((d) => Object.hasOwn(result, d))) {
              const [major, minor, patch] = p.version.split('.').map(Number);
              result[p.name] = major + '.' + minor + '.' + (patch + 1);
              grew = true;
            }
          }
        }
        return result;
      }`,
    tests: [
      ['bumps flow to dependents', `assert.deepStrictEqual(mod.cascadeBumps(PKGS, { '@acme/ui': '2.2.0' }), { '@acme/ui': '2.2.0', '@acme/ui-kit': '0.3.1', '@acme/web': '3.0.1' });`],
      ['transitive and explicit bumps', `assert.deepStrictEqual(mod.cascadeBumps(PKGS, { '@acme/utils': '2.0.0', '@acme/web': '4.0.0' }), { '@acme/utils': '2.0.0', '@acme/web': '4.0.0', '@acme/ui': '2.1.1', '@acme/api': '1.4.1', '@acme/ui-kit': '0.3.1' });`],
      ['dev dependencies do not cascade', `const pk = [{ name: 'a', version: '1.0.0' }, { name: 'b', version: '1.0.9', devDependencies: { a: 'workspace:*' } }]; assert.deepStrictEqual(mod.cascadeBumps(pk, { a: '1.1.0' }), { a: '1.1.0' });`],
      ['nothing bumped', `assert.deepStrictEqual(mod.cascadeBumps(PKGS, {}), {});`],
    ],
    hints: ['Repeat passes over the packages until nothing new is bumped.', 'A patch bump increments the last number.'],
    why: 'This is the reverse-graph walk from the challenge, applied to releases instead of builds: tools like Changesets do exactly this so a published dependent always points at the new version of its dependency. Dev dependencies are not shipped to users, so changing them does not require a new release.',
    skills: ['monorepos', 'semver'],
    reviewOf: `${C}/monorepos/task-plan`,
  }),
]);

export default module_('quality-monorepos', 'Linting, Formatting & Monorepos', [linting, monorepos]);
