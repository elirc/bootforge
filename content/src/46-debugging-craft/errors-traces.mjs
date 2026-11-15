import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_kit.mjs';

const M = 'errors-traces';

// ---------- Lesson 1: reading an error ----------

const anatomy = lesson('error-anatomy', 'Reading an error message', `
## The error is telling you something precise

Every JavaScript error has three parts worth reading slowly:

- **\`name\`**: the category. \`TypeError\` means a value was the wrong kind for the operation (calling a non-function, reading a property of \`undefined\`). \`ReferenceError\` means a name does not exist in scope. \`RangeError\` means a value is outside an allowed range. \`SyntaxError\` from \`JSON.parse\` means the text is not valid JSON.
- **\`message\`**: the specifics. Modern V8 messages are very exact. \`Cannot read properties of undefined (reading 'name')\` does **not** say "name is broken". It says *the thing you tried to read \`.name\` from* was \`undefined\`.
- **\`stack\`**: where it happened (the next lesson).

Errors can also carry a **\`cause\`**. When you catch a low-level error and throw a clearer one, pass the original along: \`new Error('could not load config', { cause: err })\`. Then the top-level message explains *what you were doing*, and the cause still says *what went wrong underneath*.

### Worked example: decoding a message

\`\`\`js
const label = order.customer.name.toUpperCase();
// TypeError: Cannot read properties of undefined (reading 'name')
\`\`\`

1. The name is \`TypeError\`: a value had the wrong type.
2. The message says it was reading \`'name'\`. In this line, \`.name\` is read from \`order.customer\`.
3. So \`order.customer\` was \`undefined\`. \`order\` itself was fine, or the message would have said \`(reading 'customer')\`.
4. The next question is not "why is name broken" but "why does this order have no customer?" Maybe guest checkouts never set it.

### Common mistakes

- Reading only the first word ("TypeError") and guessing from there.
- Catching an error and throwing a new one **without** \`cause\`, which deletes the most useful evidence.
- Catching an error, logging it, and carrying on with \`undefined\`, so the program crashes later with a confusing message far from the real problem.
- Throwing plain strings (\`throw 'bad'\`), which have no name, no stack, and no cause.
`, [
  quiz({
    slug: 'quiz-which-undefined',
    prompt: 'This line throws `TypeError: Cannot read properties of undefined (reading \'city\')`:\n\n```js\nconst city = user.profile.address.city;\n```\n\nWhich value was `undefined`?',
    options: ['`user.profile.address`', '`user.profile`', '`user`', '`city`'],
    answer: 0,
    hints: ['The message names the property being read, not the missing value.'],
    explanation: 'The error happened while reading `.city`, so the value `.city` was read from, `user.profile.address`, was undefined. If `user.profile` had been undefined, the message would say `(reading \'address\')`.',
  }),
  outputEx({
    slug: 'output-error-names',
    title: 'Name that error',
    prompt: 'Each function throws. Predict exactly what is printed.',
    code: code`
      const attempts = [
        () => null.length,
        () => missingFunction(),
        () => (5).toFixed(200),
        () => JSON.parse('{bad'),
        () => { const x = 1; x = 2; },
      ];
      attempts.forEach((fn, i) => {
        try {
          fn();
        } catch (e) {
          console.log(i, e.name);
        }
      });
      try { null.length; } catch (e) { console.log(e.message); }
    `,
    hints: ['A name that was never declared gives a different error than a value of the wrong type.', 'Reassigning a `const` is a type problem, not a syntax problem, at runtime.'],
    explanation: 'Reading a property of `null` is a `TypeError`. Calling an undeclared name is a `ReferenceError`. `toFixed(200)` is outside the allowed 0 to 100, so it is a `RangeError`. Invalid JSON is a `SyntaxError`, and assigning to a `const` at runtime is a `TypeError`. The last line shows V8\'s exact wording for a null property read.',
  }),
  flashcard({
    slug: 'card-error-cause',
    front: 'What is `error.cause` for, and how do you set it?',
    back: 'It links a higher-level error to the lower-level error that caused it: `throw new Error("could not load config", { cause: err })`. The new message explains what you were doing; `cause` keeps the original evidence.',
    explanation: 'Without `cause`, rethrowing a clearer error destroys the original message and stack, which are often what you need to find the real problem.',
    skills: ['error-handling'],
  }),
  stepsEx({
    slug: 'worked-read-typeerror',
    title: 'From message to cause',
    prompt: 'A user report comes with this error. Work from the message back to the cause.',
    steps: [
      { text: '```\nTypeError: Cannot read properties of undefined (reading \'toUpperCase\')\n    at formatName (/app/src/users.js:4:39)\n```\nLine 4 of `users.js` is:\n```js\nreturn user.profile.nickname.toUpperCase();\n```',
        question: 'Which value was undefined?', options: ['`user.profile.nickname`', '`user.profile`', '`toUpperCase`'], answer: 0 },
      { text: 'The error was reading `.toUpperCase`, so the value before it, `user.profile.nickname`, was undefined. `user.profile` existed, otherwise the message would say `(reading \'nickname\')`.',
        question: 'What is the most useful next question?', options: ['Which users have a profile but no nickname?', 'Is `toUpperCase` broken in this Node version?', 'Should we wrap the line in try/catch?'], answer: 0 },
      { text: 'Checking the data: users who signed up before nicknames existed have `profile` but no `nickname`. That is the cause. The message pointed straight at it once it was read precisely.',
        question: 'Which fix addresses the cause?', options: ['Fall back to another field: `(user.profile.nickname ?? user.profile.fullName).toUpperCase()`', 'Wrap the call in try/catch and return an empty string, so the page still renders without any name', 'Delete old users'], answer: 0 },
      { text: 'Falling back to `fullName` handles the real data shape. Catching and returning `""` would hide the problem and show blank names. Add a test with a nickname-less user so the case stays covered.' },
    ],
    hints: ['Find the property after "reading", then look at what it was read from.'],
    explanation: 'The message names the property being read; the missing value is whatever sits directly before that property. Turning that into a question about the data ("who has no nickname?") is what leads to the real cause.',
  }),
  fnEx({
    slug: 'classify-error',
    title: 'Classify common error messages',
    prompt:
      'Export `classifyError(message)` that recognizes common V8 messages and returns `{ kind, name }`:\n\n' +
      '| message pattern | kind | name |\n|---|---|---|\n' +
      '| `Cannot read properties of undefined (reading \'X\')` (or `null`) | `"null-access"` | `X` |\n' +
      '| `X is not a function` | `"not-a-function"` | `X` |\n' +
      '| `X is not defined` | `"not-defined"` | `X` |\n' +
      '| `Cannot access \'X\' before initialization` | `"tdz"` | `X` |\n' +
      '| `Assignment to constant variable.` | `"const-assignment"` | `null` |\n' +
      '| anything else | `"unknown"` | `null` |',
    fn: 'classifyError',
    cases: [
      { args: ["Cannot read properties of undefined (reading 'name')"], expect: { kind: 'null-access', name: 'name' } },
      { args: ["Cannot read properties of null (reading 'length')"], expect: { kind: 'null-access', name: 'length' } },
      { args: ['user.getName is not a function'], expect: { kind: 'not-a-function', name: 'user.getName' } },
      { args: ['totl is not defined'], expect: { kind: 'not-defined', name: 'totl' } },
      { args: ["Cannot access 'config' before initialization"], expect: { kind: 'tdz', name: 'config' } },
      { args: ['Assignment to constant variable.'], expect: { kind: 'const-assignment', name: null } },
      { args: ['Unexpected token } in JSON at position 4'], expect: { kind: 'unknown', name: null } },
    ],
    starter: S('classifyError(message)'),
    solution: code`
      const RULES = [
        [/^Cannot read properties of (?:undefined|null) \\(reading '(.+)'\\)$/, 'null-access'],
        [/^(.+) is not a function$/, 'not-a-function'],
        [/^(.+) is not defined$/, 'not-defined'],
        [/^Cannot access '(.+)' before initialization$/, 'tdz'],
        [/^Assignment to constant variable\\.$/, 'const-assignment'],
      ];

      export function classifyError(message) {
        for (const [pattern, kind] of RULES) {
          const m = pattern.exec(message);
          if (m) return { kind, name: m[1] ?? null };
        }
        return { kind: 'unknown', name: null };
      }
    `,
    hints: ['One anchored regex per row, each with a capture group for the name.', 'Escape the parentheses and the final period in the patterns.'],
    explanation: 'Each kind of message points at a different kind of cause: a missing value, a wrong type, a typo or missing import, or code running too early. Error-tracking tools group crashes with rules like these so the same bug is counted once.',
    skills: ['debugging', 'regex-basics'],
    reviewOf: ref(M, 'error-anatomy', 'explain-null-access'),
  }),
  codeEx({
    slug: 'error-chain',
    title: 'Walk the cause chain',
    prompt:
      'Export `errorChain(err)` that returns one string per link in the cause chain, starting with `err`:\n\n' +
      '- An `Error` becomes `"Name: message"`.\n' +
      '- Any other value (a thrown string, an object) becomes `String(value)`.\n' +
      '- Follow `.cause` until it is `undefined` or `null`, or until you reach an error you have already listed (a cycle).',
    starter: S('errorChain(err)'),
    solution: code`
      export function errorChain(err) {
        const out = [];
        const seen = new Set();
        let current = err;
        while (current !== undefined && current !== null && !seen.has(current)) {
          if (typeof current === 'object') seen.add(current);
          out.push(current instanceof Error ? current.name + ': ' + current.message : String(current));
          current = current instanceof Error ? current.cause : undefined;
        }
        return out;
      }
    `,
    tests: [
      t('three links', `${has('errorChain')}
        const low = new SyntaxError('Unexpected token b in JSON');
        const mid = new Error('could not parse config.json', { cause: low });
        const top = new Error('server failed to start', { cause: mid });
        assert.deepStrictEqual(mod.errorChain(top), ['Error: server failed to start', 'Error: could not parse config.json', 'SyntaxError: Unexpected token b in JSON']);`),
      t('single errors and non-error causes', `${has('errorChain')}
        assert.deepStrictEqual(mod.errorChain(new RangeError('too big')), ['RangeError: too big']);
        assert.deepStrictEqual(mod.errorChain(new Error('wrapped', { cause: 'ECONNRESET' })), ['Error: wrapped', 'ECONNRESET']);
        assert.deepStrictEqual(mod.errorChain('thrown string'), ['thrown string']);`),
      t('stops on cycles', `${has('errorChain')}
        const a = new Error('a'); const b = new Error('b', { cause: a }); a.cause = b;
        assert.deepStrictEqual(mod.errorChain(b), ['Error: b', 'Error: a']);`),
    ],
    hints: ['Loop while the current value is not null or undefined.', 'Keep a `Set` of errors you have visited to stop on cycles.'],
    explanation: 'The top of the chain says what the program was trying to do; the bottom says what actually failed. Printing the whole chain is how you avoid the classic "Error: server failed to start" log line with no clue why.',
    skills: ['error-handling'],
  }),
  codeEx({
    slug: 'load-config-fix',
    title: 'Ticket: "Something went wrong"',
    prompt:
      'Ticket #520: when `config.json` is broken, the server log just says `Error: Something went wrong`. Nobody can tell what failed.\n\n' +
      'Fix `loadConfig(text)`:\n\n' +
      '- If `JSON.parse` fails, throw an `Error` whose message starts with `"Invalid config JSON: "` followed by the original error\'s message, with `cause` set to the original error.\n' +
      '- If the JSON parses but is not a plain object (an array, `null`, a number, a string), throw a `TypeError` with the message `"Config must be a JSON object"`.\n' +
      '- Otherwise return the parsed object.',
    starter: code`
      export function loadConfig(text) {
        try {
          return JSON.parse(text);
        } catch (err) {
          throw new Error('Something went wrong');
        }
      }
    `,
    solution: code`
      export function loadConfig(text) {
        let value;
        try {
          value = JSON.parse(text);
        } catch (err) {
          throw new Error('Invalid config JSON: ' + err.message, { cause: err });
        }
        if (value === null || typeof value !== 'object' || Array.isArray(value)) {
          throw new TypeError('Config must be a JSON object');
        }
        return value;
      }
    `,
    tests: [
      t('valid config passes through', `${has('loadConfig')}
        assert.deepStrictEqual(mod.loadConfig('{"port": 8080}'), { port: 8080 });`),
      t('parse errors keep their cause', `${has('loadConfig')}
        let caught;
        try { mod.loadConfig('{"port": 80,}'); } catch (e) { caught = e; }
        assert.ok(caught, 'expected a throw');
        assert.ok(caught.message.startsWith('Invalid config JSON: '), 'message should say what failed: ' + caught.message);
        assert.ok(caught.cause instanceof SyntaxError, 'cause should be the original SyntaxError');
        assert.ok(caught.message.endsWith(caught.cause.message), 'message should include the original message');`),
      t('non-object JSON is rejected', `${has('loadConfig')}
        for (const text of ['[1,2]', 'null', '42', '"text"']) {
          assert.throws(() => mod.loadConfig(text), (e) => e instanceof TypeError && e.message === 'Config must be a JSON object', 'for ' + text);
        }`),
    ],
    hints: ['Keep the original error: pass `{ cause: err }` as the second argument to `new Error`.', 'Parse inside the try; validate the shape after it.'],
    explanation: 'The original message ("Expected double-quoted property name...") said exactly what was wrong, and the starter threw it away. Wrapping with a contextual message plus `cause` gives both layers of information. The shape check catches a config that is valid JSON but the wrong kind of value, which would otherwise fail later with a confusing property-read error.',
    format: 'debugging',
    skills: ['debugging', 'error-handling'],
  }),
  codeEx({
    slug: 'get-user-name-fix',
    title: 'Ticket: crash on a deleted user',
    prompt:
      'Ticket #533: opening a comment by a deleted user crashes with `TypeError: Cannot read properties of undefined (reading \'name\')`. The API should answer 404 instead, which the route does when it catches a `NotFoundError`.\n\n' +
      'Fix `getUserName(users, id)`: return the user\'s `name` (even when it is an empty string), or throw `new NotFoundError("user <id> not found")` when no user has that id. Keep exporting `NotFoundError`.',
    starter: code`
      export class NotFoundError extends Error {
        constructor(message) {
          super(message);
          this.name = 'NotFoundError';
        }
      }

      export function getUserName(users, id) {
        return users.find((u) => u.id === id).name;
      }
    `,
    solution: code`
      export class NotFoundError extends Error {
        constructor(message) {
          super(message);
          this.name = 'NotFoundError';
        }
      }

      export function getUserName(users, id) {
        const user = users.find((u) => u.id === id);
        if (!user) throw new NotFoundError('user ' + id + ' not found');
        return user.name;
      }
    `,
    tests: [
      t('finds users', `${has('getUserName')}
        const users = [{ id: 1, name: 'Ada' }, { id: 2, name: '' }];
        assert.equal(mod.getUserName(users, 1), 'Ada');
        assert.equal(mod.getUserName(users, 2), '');`),
      t('missing users throw NotFoundError', `${has('getUserName')}
        assert.equal(typeof mod.NotFoundError, 'function', 'keep exporting NotFoundError');
        assert.throws(() => mod.getUserName([{ id: 1, name: 'Ada' }], 7), (e) => e instanceof mod.NotFoundError && e.name === 'NotFoundError' && e.message === 'user 7 not found');
        assert.throws(() => mod.getUserName([], 'abc'), (e) => e instanceof mod.NotFoundError && e.message === 'user abc not found');`),
      t('falsy ids and exact id matches', `${has('getUserName')}
        const users = [{ id: 0, name: 'Root' }, { id: 1, name: 'Ada' }];
        assert.equal(mod.getUserName(users, 0), 'Root');
        assert.throws(() => mod.getUserName(users, '1'), (e) => e instanceof mod.NotFoundError && e.message === 'user 1 not found');`),
    ],
    hints: ['`find` returns `undefined` when nothing matches.', 'Check the result before reading `.name` from it.'],
    explanation: 'The TypeError was a symptom: the real situation, "this user does not exist", was never handled. Throwing a named error at the point where you know what happened lets the route map it to 404, and the message says which id was missing.',
    format: 'debugging',
    skills: ['debugging', 'error-handling'],
  }),
  codeEx({
    slug: 'serialize-error',
    title: 'Serialize errors for logs',
    prompt:
      '`JSON.stringify(new Error("x"))` gives `"{}"`, because `name` and `message` are not own enumerable properties. That is why many logs show empty error objects. Export `serializeError(value)`:\n\n' +
      '- For an `Error`: `{ name, message }`, plus `code` if the error has one, plus `cause: serializeError(cause)` if `cause` is not `undefined`.\n' +
      '- For a thrown non-error: `{ name: "NonError", message }` where `message` is the value itself if it is a string, otherwise `JSON.stringify(value)`.\n' +
      '- Never include `stack` (it is long and environment-specific).',
    starter: S('serializeError(value)'),
    solution: code`
      export function serializeError(value) {
        if (value instanceof Error) {
          const out = { name: value.name, message: value.message };
          if (value.code !== undefined) out.code = value.code;
          if (value.cause !== undefined) out.cause = serializeError(value.cause);
          return out;
        }
        return { name: 'NonError', message: typeof value === 'string' ? value : JSON.stringify(value) };
      }
    `,
    tests: [
      t('plain and coded errors', `${has('serializeError')}
        assert.deepStrictEqual(mod.serializeError(new TypeError('bad type')), { name: 'TypeError', message: 'bad type' });
        const e = new Error('connect failed'); e.code = 'ECONNREFUSED';
        assert.deepStrictEqual(mod.serializeError(e), { name: 'Error', message: 'connect failed', code: 'ECONNREFUSED' });`),
      t('nested causes', `${has('serializeError')}
        const e = new Error('save failed', { cause: new RangeError('id too large') });
        assert.deepStrictEqual(mod.serializeError(e), { name: 'Error', message: 'save failed', cause: { name: 'RangeError', message: 'id too large' } });
        assert.ok(!('stack' in mod.serializeError(e)));`),
      t('thrown non-errors', `${has('serializeError')}
        assert.deepStrictEqual(mod.serializeError('oops'), { name: 'NonError', message: 'oops' });
        assert.deepStrictEqual(mod.serializeError({ status: 500 }), { name: 'NonError', message: '{"status":500}' });
        assert.deepStrictEqual(mod.serializeError(new Error('w', { cause: 404 })), { name: 'Error', message: 'w', cause: { name: 'NonError', message: '404' } });`),
    ],
    hints: ['Read `name` and `message` explicitly; do not rely on spreading the error.', 'Recurse for `cause`.'],
    explanation: 'Error properties live on the prototype or are non-enumerable, so spreading or stringifying an error loses them. Building the object explicitly keeps the fields you need for debugging, including codes like `ECONNREFUSED` and the full cause chain, in a shape any log system can store.',
    skills: ['error-handling', 'observability'],
  }),
  codeEx({
    slug: 'parse-age-fix',
    title: 'Ticket: the age field accepts "12abc"',
    prompt:
      'Ticket #540: the signup form accepted the age `"12abc"`, and the age `"abc"` was saved as `NaN`. When it does reject, the generic `Error("bad age")` tells the form nothing about why.\n\n' +
      'Fix `parseAge(input)`:\n\n' +
      '- Trim the string. If it is not one or more digits only, throw a `TypeError` whose message is `age must be a whole number`.\n' +
      '- If the number is above 150, throw a `RangeError` whose message is `age out of range: <n>`.\n' +
      '- Otherwise return the number.',
    starter: code`
      export function parseAge(input) {
        const age = parseInt(input, 10);
        if (age < 0 || age > 150) throw new Error('bad age');
        return age;
      }
    `,
    solution: code`
      export function parseAge(input) {
        const text = String(input).trim();
        if (!/^\\d+$/.test(text)) throw new TypeError('age must be a whole number');
        const age = Number(text);
        if (age > 150) throw new RangeError('age out of range: ' + age);
        return age;
      }
    `,
    tests: [
      t('valid ages', `${has('parseAge')}
        assert.equal(mod.parseAge('42'), 42);
        assert.equal(mod.parseAge(' 0 '), 0);
        assert.equal(mod.parseAge('150'), 150);`),
      t('junk is a TypeError', `${has('parseAge')}
        for (const bad of ['12abc', 'abc', '', '-3', '4.5']) {
          assert.throws(() => mod.parseAge(bad), (e) => e instanceof TypeError && e.message === 'age must be a whole number', 'for ' + JSON.stringify(bad));
        }`),
      t('out of range is a RangeError', `${has('parseAge')}
        assert.throws(() => mod.parseAge('151'), (e) => e instanceof RangeError && e.message === 'age out of range: 151');`),
    ],
    hints: ['`parseInt("12abc", 10)` is 12 and `parseInt("abc", 10)` is NaN, and `NaN < 0` is false.', 'Validate the text with a regex before converting.'],
    explanation: 'Two bugs shared a cause: `parseInt` reads leading digits and ignores the rest, and NaN fails every comparison, so it slipped past the range check. Distinct error types also help the next person debugging: a `TypeError` says "wrong kind of input", a `RangeError` says "right kind, wrong size".',
    format: 'debugging',
    skills: ['debugging', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-wrap-cause',
    title: 'Rethrow with context',
    prompt: 'Arrange `readSettings(text)` so a parse failure is rethrown with a clear message and the original error attached as its cause.',
    lines: [
      'function readSettings(text) {',
      '  try {',
      '    return JSON.parse(text);',
      '  } catch (err) {',
      "    throw new Error('settings file is not valid JSON', { cause: err });",
      '  }',
      '}',
    ],
    distractors: ['    return {};'],
    hints: ['Silently returning a default would hide the broken file.'],
    explanation: 'The `try` wraps only the risky parse, and the `catch` adds context while keeping the original error as `cause`. The distractor swallows the error: the app would start with empty settings and fail later in a way that never mentions the broken file.',
    skills: ['error-handling'],
  }),
  spotEx({
    slug: 'spot-swallowed-parse',
    title: 'A confusing crash',
    prompt: '`loadSettings("{oops")` crashes with `TypeError: Cannot read properties of undefined (reading \'theme\')` instead of a clear error about invalid JSON. Click the line that should change.',
    code: code`
      function loadSettings(text) {
        let settings;
        try {
          settings = JSON.parse(text);
        } catch (err) {
          console.log('bad settings');
        }
        return settings.theme;
      }`,
    bugLines: [6],
    hints: ['After the catch block runs, what is the value of `settings`?'],
    explanation: 'The crash surfaces on line 8, but it is caused on line 6: the catch block logs and carries on, leaving `settings` undefined. Rethrowing there (for example `throw new Error("invalid settings JSON", { cause: err })`) would report the real problem at the moment it happened.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-lost-this',
    title: 'this is undefined',
    prompt: 'Running this throws `TypeError: Cannot read properties of undefined (reading \'items\')` from inside `add`. Click the line that causes it.',
    code: code`
      class Cart {
        constructor() { this.items = []; }
        add(item) { this.items.push(item); }
      }
      const cart = new Cart();
      const addAll = (list, add) => list.forEach(add);
      addAll(['apple', 'pear'], cart.add);`,
    bugLines: [7],
    hints: ['The stack trace points at line 3, but who called `add`, and with what `this`?'],
    explanation: 'Passing `cart.add` hands over the bare function without its object, so `forEach` calls it with `this` undefined (class bodies are strict). The trace points at line 3, where `this.items` is read, but the cause is line 7. Pass `(item) => cart.add(item)` or `cart.add.bind(cart)` instead.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-error-messages',
    title: 'What the message means',
    prompt: 'Match each error message with what it most likely means.',
    pairs: [
      ["`Cannot read properties of undefined (reading 'id')`", 'The value before .id was undefined'],
      ['`items.map is not a function`', 'items holds a value without that method'],
      ['`totl is not defined`', 'A typo or a missing import or declaration'],
      ['`Assignment to constant variable.`', 'Code reassigns a binding declared with const'],
      ["`Cannot access 'config' before initialization`", 'A let or const is used above its declaration'],
      ['`Maximum call stack size exceeded`', 'Recursion that never reaches its base case'],
    ],
    hints: ['"not defined" and "undefined" mean different things.'],
    explanation: '"is not defined" means the name does not exist at all, while "reading of undefined" means the name exists but holds `undefined`. Each message narrows the search to a different kind of cause, which is why reading it carefully saves time.',
  }),
  fnEx({
    slug: 'explain-null-access',
    title: 'Challenge: which expression was undefined?',
    difficulty: 3,
    prompt:
      'Given a V8 message and the source line it came from, find the expression that was `undefined` or `null`. Export `explainNullAccess(message, sourceLine)`.\n\n' +
      '- If `message` is not `Cannot read properties of undefined|null (reading \'P\')`, return `null`.\n' +
      '- Otherwise find every `.P` in `sourceLine` where `P` is not followed by another identifier character (letters, digits, `_`, `$`). Skip occurrences written as `?.P` (optional access cannot throw there).\n' +
      '- For each occurrence, walk **backwards** from the dot to collect the expression it is read from: identifier characters, dots (including `?.`), and balanced `(...)` and `[...]` groups. Stop at anything else (a space, an operator, an unmatched bracket).\n' +
      '- Return `{ value, property, candidates }`: `value` is `"undefined"` or `"null"`, `property` is `P`, and `candidates` lists the distinct expressions in order of appearance.',
    fn: 'explainNullAccess',
    cases: [
      { args: ["Cannot read properties of undefined (reading 'name')", 'const n = order.customer.name;'], expect: { value: 'undefined', property: 'name', candidates: ['order.customer'] } },
      { args: ["Cannot read properties of undefined (reading 'length')", 'if (items.length > 0 && user.tags.length) {'], expect: { value: 'undefined', property: 'length', candidates: ['items', 'user.tags'] } },
      { args: ["Cannot read properties of null (reading 'id')", 'return rows[0].id + getUser(req.query.id).id;'], expect: { value: 'null', property: 'id', candidates: ['rows[0]', 'req.query', 'getUser(req.query.id)'] } },
      { args: ["Cannot read properties of undefined (reading 'name')", 'log(user.names.length, user?.name, team.lead.name)'], expect: { value: 'undefined', property: 'name', candidates: ['team.lead'] } },
      { args: ["Cannot read properties of undefined (reading 'c')", 'x = a?.b.c + a?.b.c;'], expect: { value: 'undefined', property: 'c', candidates: ['a?.b'] } },
      { args: ['x is not defined', 'x.y'], expect: null },
    ],
    starter: S('explainNullAccess(message, sourceLine)'),
    solution: code`
      const IDENT = /[A-Za-z0-9_$]/;

      function exprBefore(s, dot) {
        let j = dot - 1;
        while (j >= 0) {
          const ch = s[j];
          if (IDENT.test(ch)) { j--; continue; }
          if (ch === '.') { j--; if (s[j] === '?') j--; continue; }
          if (ch === ')' || ch === ']') {
            const open = ch === ')' ? '(' : '[';
            let depth = 0;
            let k = j;
            for (; k >= 0; k--) {
              if (s[k] === ch) depth++;
              else if (s[k] === open) { depth--; if (depth === 0) break; }
            }
            if (k < 0) break;
            j = k - 1;
            continue;
          }
          break;
        }
        return s.slice(j + 1, dot);
      }

      export function explainNullAccess(message, sourceLine) {
        const m = /^Cannot read properties of (undefined|null) \\(reading '(.+)'\\)$/.exec(message);
        if (!m) return null;
        const [, value, property] = m;
        const candidates = [];
        let idx = sourceLine.indexOf('.' + property);
        while (idx !== -1) {
          const after = sourceLine[idx + 1 + property.length];
          const optional = sourceLine[idx - 1] === '?';
          if (!optional && (after === undefined || !IDENT.test(after))) {
            const expr = exprBefore(sourceLine, idx);
            if (expr && !candidates.includes(expr)) candidates.push(expr);
          }
          idx = sourceLine.indexOf('.' + property, idx + 1);
        }
        return { value, property, candidates };
      }
    `,
    hints: ['Use `indexOf` in a loop to find each `.P`, and check the character after it.', 'Write `exprBefore(line, dotIndex)` that walks left over identifier characters, dots, and balanced bracket groups.', 'For a `)` or `]`, scan left counting depth until the matching opener, then keep walking.'],
    explanation: 'This is what you do in your head when you read the message carefully: find each place the property is read and ask what it was read from. When a line has several candidates, the list tells you exactly which values to log or check next, instead of guessing.',
    skills: ['debugging'],
  }),
]);

// ---------- Lesson 2: stack traces ----------

const traces = lesson('stack-traces', 'Parsing stack traces', `
## Reading a trace from the top

A stack trace is the list of function calls that were active when an error was **created**. In Node (V8) it looks like this:

\`\`\`
TypeError: Cannot read properties of undefined (reading 'price')
    at lineTotal (/app/src/cart.js:8:21)
    at Array.reduce (<anonymous>)
    at cartTotal (/app/src/cart.js:12:16)
    at async checkout (/app/src/routes/checkout.js:30:19)
    at Layer.handle (/app/node_modules/express/lib/router/layer.js:95:5)
\`\`\`

- The **header** is \`Name: message\`.
- Each **frame** is \`at <function> (<file>:<line>:<column>)\`. Top-level and anonymous code has no function name: \`at /app/src/index.js:3:1\`.
- \`at async fn\` means \`fn\` was waiting on an \`await\` when the error happened further down.
- \`at new Cart (...)\` is a constructor call. \`(<anonymous>)\` is a built-in such as \`Array.reduce\`, with no source file.
- \`node:internal/...\` frames are Node itself; \`node_modules\` frames are dependencies. Usually your bug is in the first frame that is **your** code.

The top frame is where the error was thrown, which is not always where it was caused. Read down the trace to see who passed the bad value in.

### Worked example: splitting a frame

\`\`\`js
const line = '    at addItem (C:\\\\app\\\\src\\\\cart.js:12:5)';
const text = line.trim().slice(3);                 // 'addItem (C:\\app\\src\\cart.js:12:5)'
const open = text.lastIndexOf(' (');
const fn = text.slice(0, open);                    // 'addItem'
const location = text.slice(open + 2, -1);         // 'C:\\app\\src\\cart.js:12:5'
const m = /^(.*):(\\d+):(\\d+)$/.exec(location);   // file, line, column
\`\`\`

The location is split from the **right**, because Windows paths and \`file://\` URLs contain colons of their own. A greedy \`(.*)\` followed by two \`:digits\` groups does exactly that.

### Common mistakes

- Splitting the location on every \`:\`, which breaks on Windows drive letters such as \`C:\` and \`file:///\`.
- Stopping at the top frame when it is inside a library; the useful frame is usually lower.
- Assuming the top frame is the cause. It is where the error surfaced.
- Ignoring the \`async\` frames, which show the chain of awaits that led to the failure.
`, [
  quiz({
    slug: 'quiz-top-frame',
    prompt: 'In a Node stack trace, what does the first `at ...` line tell you?',
    options: [
      'The function and position that was running when the error was created',
      'The function that contains the root cause of the bug, which is always the line you need to change',
      'The first function your program called at startup',
      'The function that caught the error',
    ],
    answer: 0,
    hints: ['A trace is captured at one moment. Which moment?'],
    explanation: 'The stack is captured when the `Error` object is created, so the top frame is where execution was at that moment. The cause may be further down, in whichever caller passed in the bad value.',
  }),
  flashcard({
    slug: 'card-which-frame',
    front: 'A trace starts with three `node_modules/express` frames, then `at createOrder (/app/src/orders.js:41:9)`. Where do you look first?',
    back: '`orders.js` line 41, the first frame in your own code. Library frames show how your code was called, but the bad input usually comes from your code.',
    explanation: 'Libraries are far more heavily used and tested than your app code, so start with your own first frame and only dig into dependency frames if that line looks correct.',
  }),
  stepsEx({
    slug: 'worked-first-app-frame',
    title: 'Where it surfaced and where it started',
    prompt: 'Read this trace from a checkout endpoint and find the cause.',
    steps: [
      { text: '```\nTypeError: Cannot read properties of undefined (reading \'price\')\n    at lineTotal (/app/src/cart.js:8:21)\n    at Array.reduce (<anonymous>)\n    at cartTotal (/app/src/cart.js:12:16)\n    at checkout (/app/src/routes/checkout.js:30:19)\n    at Layer.handle (/app/node_modules/express/lib/router/layer.js:95:5)\n```',
        question: 'Where was the error thrown?', options: ['`lineTotal`, cart.js line 8', '`Layer.handle` in express', '`Array.reduce`'], answer: 0 },
      { text: 'The top frame is `lineTotal` at `cart.js:8`, which is `return item.price * item.qty;`. So `item` was undefined. But `lineTotal` just uses what it is given.',
        question: 'Which frame decided what `item` would be?', options: ['A caller further down: `cartTotal` or `checkout`', 'The express frame', 'Nothing; `lineTotal` is the top app frame, so it must be the cause'], answer: 0 },
      { text: '`cartTotal` (line 12) runs `items.reduce((sum, item) => sum + lineTotal(item), 0)`. It passes each element through unchanged, so the array itself must contain `undefined`. Keep going down: `checkout.js:30` builds that array.',
        question: 'Line 30 is `const items = cart.ids.map((id) => catalog[id]);`. What produces undefined?', options: ['An id that is not in the catalog', 'A typo in `reduce`', 'Express passing the wrong request'], answer: 0 },
      { text: 'An id for a discontinued product is not in `catalog`, so the lookup yields `undefined`, which travels through `cartTotal` into `lineTotal`. The fix belongs at line 30: drop or report unknown ids there. The top frame only showed where the bad value finally got used.' },
    ],
    hints: ['Follow the bad value backwards through the callers.'],
    explanation: 'The trace is a path. The top shows where the bad value was finally used; walking down shows who created it. Stopping at the first app frame would have patched `lineTotal` and left the real problem, unknown catalog ids, in place.',
  }),
  fnEx({
    slug: 'parse-frame',
    title: 'Parse one frame',
    prompt:
      'Export `parseFrame(line)` that parses one V8 stack frame line into `{ fn, file, line, column, async }`.\n\n' +
      '- Trim the line. If it does not start with `at `, return `null`.\n' +
      '- An `async ` prefix after `at ` sets `async: true` (otherwise `false`).\n' +
      '- `at FN (LOCATION)` gives `fn: FN`. `at LOCATION` with no parentheses gives `fn: "<anonymous>"`.\n' +
      '- If LOCATION ends with `:line:column`, split it **from the right** into `file`, `line`, and `column` (numbers). Otherwise `file` is the whole location and `line`/`column` are `null`.',
    fn: 'parseFrame',
    cases: [
      { args: ['    at addItem (/app/src/cart.js:12:5)'], expect: { fn: 'addItem', file: '/app/src/cart.js', line: 12, column: 5, async: false } },
      { args: ['    at /app/src/index.js:3:1'], expect: { fn: '<anonymous>', file: '/app/src/index.js', line: 3, column: 1, async: false } },
      { args: ['    at async loadUser (file:///app/src/users.mjs:20:15)'], expect: { fn: 'loadUser', file: 'file:///app/src/users.mjs', line: 20, column: 15, async: true } },
      { args: ['    at new Cart (C:\\app\\src\\cart.js:4:11)'], expect: { fn: 'new Cart', file: 'C:\\app\\src\\cart.js', line: 4, column: 11, async: false } },
      { args: ['    at Array.map (<anonymous>)'], expect: { fn: 'Array.map', file: '<anonymous>', line: null, column: null, async: false } },
      { args: ['TypeError: boom'], expect: null },
    ],
    starter: S('parseFrame(line)'),
    solution: code`
      export function parseFrame(line) {
        let text = line.trim();
        if (!text.startsWith('at ')) return null;
        text = text.slice(3);
        let isAsync = false;
        if (text.startsWith('async ')) {
          isAsync = true;
          text = text.slice(6);
        }
        let fn = '<anonymous>';
        let location = text;
        const open = text.lastIndexOf(' (');
        if (open !== -1 && text.endsWith(')')) {
          fn = text.slice(0, open);
          location = text.slice(open + 2, -1);
        }
        const m = /^(.*):(\\d+):(\\d+)$/.exec(location);
        if (!m) return { fn, file: location, line: null, column: null, async: isAsync };
        return { fn, file: m[1], line: Number(m[2]), column: Number(m[3]), async: isAsync };
      }
    `,
    hints: ['Strip `at ` and an optional `async ` first.', 'Use `lastIndexOf(" (")` to separate the function name from the location.', '`/^(.*):(\\d+):(\\d+)$/` splits from the right because `.*` is greedy.'],
    explanation: 'Frames come in a few shapes: named, anonymous, async, constructor, and built-in. Splitting the location from the right is the important detail, because the file part can itself contain colons on Windows and in `file://` URLs.',
    skills: ['debugging', 'regex-basics'],
  }),
  fnEx({
    slug: 'parse-stack',
    title: 'Parse a whole stack',
    prompt:
      'Export `parseStack(stack)` returning `{ name, message, frames }`.\n\n' +
      '- Header lines are all lines before the first line that starts with `at ` (after trimming). Join them with `"\\n"`.\n' +
      '- If the header matches `Name: rest` (Name is an identifier), `name` is Name and `message` is the rest (which may contain more colons and newlines). Otherwise `name` is the whole header and `message` is `""`.\n' +
      '- `frames` are the remaining lines parsed as in `parseFrame` (same shape); skip lines that do not parse.',
    fn: 'parseStack',
    cases: [
      { args: ["TypeError: Cannot read properties of undefined (reading 'x')\n    at f (/app/a.js:1:2)\n    at /app/b.js:3:4"], expect: { name: 'TypeError', message: "Cannot read properties of undefined (reading 'x')", frames: [{ fn: 'f', file: '/app/a.js', line: 1, column: 2, async: false }, { fn: '<anonymous>', file: '/app/b.js', line: 3, column: 4, async: false }] } },
      { args: ['Error: config: missing key: port\n    at async load (/app/c.js:9:9)'], expect: { name: 'Error', message: 'config: missing key: port', frames: [{ fn: 'load', file: '/app/c.js', line: 9, column: 9, async: true }] } },
      { args: ['Error: line one\nline two\n    at g (/app/d.js:5:1)'], expect: { name: 'Error', message: 'line one\nline two', frames: [{ fn: 'g', file: '/app/d.js', line: 5, column: 1, async: false }] } },
      { args: ['Error'], expect: { name: 'Error', message: '', frames: [] } },
    ],
    starter: S('parseStack(stack)'),
    solution: code`
      function parseFrame(line) {
        let text = line.trim();
        if (!text.startsWith('at ')) return null;
        text = text.slice(3);
        let isAsync = false;
        if (text.startsWith('async ')) { isAsync = true; text = text.slice(6); }
        let fn = '<anonymous>';
        let location = text;
        const open = text.lastIndexOf(' (');
        if (open !== -1 && text.endsWith(')')) { fn = text.slice(0, open); location = text.slice(open + 2, -1); }
        const m = /^(.*):(\\d+):(\\d+)$/.exec(location);
        if (!m) return { fn, file: location, line: null, column: null, async: isAsync };
        return { fn, file: m[1], line: Number(m[2]), column: Number(m[3]), async: isAsync };
      }

      export function parseStack(stack) {
        const lines = stack.split('\\n');
        let i = 0;
        while (i < lines.length && !lines[i].trim().startsWith('at ')) i++;
        const header = lines.slice(0, i).join('\\n');
        const m = /^([A-Za-z_$][\\w$]*): ([\\s\\S]*)$/.exec(header);
        const frames = lines.slice(i).map(parseFrame).filter(Boolean);
        return m ? { name: m[1], message: m[2], frames } : { name: header, message: '', frames };
      }
    `,
    hints: ['Find the index of the first frame line; everything before it is the header.', 'Split the header only at the first `": "`; a regex with `[\\s\\S]*` keeps newlines in the message.'],
    explanation: 'Messages can contain colons and even newlines, so the header is everything before the first frame, and only the first `": "` separates name from message. With a structured trace you can filter frames, group crashes, and print shortened paths, which is what error trackers do.',
    skills: ['debugging'],
  }),
  fnEx({
    slug: 'first-app-frame',
    title: 'Find your first frame',
    difficulty: 1,
    prompt:
      'Export `firstAppFrame(frames)`. Frames have the shape from `parseFrame`. Return the first frame that is your own code, or `null`.\n\n' +
      'Skip a frame when its `file` starts with `node:`, contains `node_modules`, is `<anonymous>`, or its `line` is `null`.',
    fn: 'firstAppFrame',
    cases: [
      { args: [[{ fn: 'Layer.handle', file: '/app/node_modules/express/lib/router/layer.js', line: 95, column: 5 }, { fn: 'createOrder', file: '/app/src/orders.js', line: 41, column: 9 }]], expect: { fn: 'createOrder', file: '/app/src/orders.js', line: 41, column: 9 } },
      { args: [[{ fn: 'Array.map', file: '<anonymous>', line: null, column: null }, { fn: 'Module._compile', file: 'node:internal/modules/cjs/loader', line: 1256, column: 14 }, { fn: 'main', file: 'C:\\app\\main.js', line: 2, column: 1 }]], expect: { fn: 'main', file: 'C:\\app\\main.js', line: 2, column: 1 } },
      { args: [[{ fn: 'x', file: 'node:fs', line: 1, column: 1 }]], expect: null },
      { args: [[]], expect: null },
    ],
    starter: S('firstAppFrame(frames)'),
    solution: code`
      export function firstAppFrame(frames) {
        for (const f of frames) {
          if (f.file.startsWith('node:')) continue;
          if (f.file.includes('node_modules')) continue;
          if (f.file === '<anonymous>' || f.line === null) continue;
          return f;
        }
        return null;
      }
    `,
    hints: ['Use `continue` for each kind of frame to skip, then return the first survivor.'],
    explanation: 'Most traces in a real app are dominated by framework and runtime frames. Jumping straight to the first frame in your own code is the fastest way in, and it is exactly what error-tracking dashboards highlight.',
    skills: ['debugging'],
  }),
  fnEx({
    slug: 'format-frame',
    title: 'Short, readable locations',
    prompt:
      'Export `formatFrame(frame, root)` that prints a frame as `"<relative path>:<line>:<column> in <fn>"`.\n\n' +
      '- If `file` starts with `file://`, remove that prefix (`file:///app/x.mjs` becomes `/app/x.mjs`).\n' +
      '- Replace every backslash with `/`, in both `file` and `root`.\n' +
      '- If the file starts with `root` followed by `/`, remove that prefix. Otherwise keep the full path.',
    fn: 'formatFrame',
    cases: [
      { args: [{ fn: 'addItem', file: '/app/src/cart.js', line: 12, column: 5 }, '/app'], expect: 'src/cart.js:12:5 in addItem' },
      { args: [{ fn: 'loadUser', file: 'file:///app/src/users.mjs', line: 20, column: 15 }, '/app'], expect: 'src/users.mjs:20:15 in loadUser' },
      { args: [{ fn: 'new Cart', file: 'C:\\work\\shop\\src\\cart.js', line: 4, column: 11 }, 'C:\\work\\shop'], expect: 'src/cart.js:4:11 in new Cart' },
      { args: [{ fn: 'helper', file: '/application/x.js', line: 1, column: 1 }, '/app'], expect: '/application/x.js:1:1 in helper' },
    ],
    starter: S('formatFrame(frame, root)'),
    solution: code`
      export function formatFrame(frame, root) {
        let file = frame.file;
        if (file.startsWith('file://')) file = file.slice('file://'.length);
        file = file.replaceAll('\\\\', '/');
        const base = root.replaceAll('\\\\', '/') + '/';
        if (file.startsWith(base)) file = file.slice(base.length);
        return file + ':' + frame.line + ':' + frame.column + ' in ' + frame.fn;
      }
    `,
    hints: ['Normalize slashes before comparing paths.', 'Compare against `root + "/"`, so `/app` does not match `/application`.'],
    explanation: 'Short relative paths make traces readable in logs and bug reports. Comparing with a trailing slash is the subtle part: a plain `startsWith("/app")` would wrongly strip part of `/application`.',
    skills: ['debugging'],
    reviewOf: ref(M, 'stack-traces', 'symbolicate'),
  }),
  fnEx({
    slug: 'group-by-top-frame',
    title: 'Group crashes by signature',
    prompt:
      'An error tracker receives hundreds of stack strings. Export `groupByTopFrame(stacks)` that groups them by signature.\n\n' +
      '- The error name is the first line up to its first `": "` (or the whole first line if there is none).\n' +
      '- Find the first app frame: the first `at` line whose location ends in `:line:column` and whose file does not start with `node:` or contain `node_modules`. Use the frame shapes from `parseFrame`.\n' +
      '- The signature is `"<name> at <fn> (<file>:<line>)"`, or `"<name> at <unknown>"` when there is no app frame.\n' +
      '- Return `[{ signature, count }]` sorted by count (highest first), then by signature alphabetically.',
    fn: 'groupByTopFrame',
    cases: [
      {
        args: [[
          "TypeError: Cannot read properties of undefined (reading 'price')\n    at lineTotal (/app/src/cart.js:8:21)\n    at cartTotal (/app/src/cart.js:12:16)",
          "TypeError: Cannot read properties of null (reading 'price')\n    at lineTotal (/app/src/cart.js:8:21)",
          'RangeError: Invalid array length\n    at Layer.handle (/app/node_modules/express/layer.js:95:5)\n    at paginate (/app/src/list.js:3:9)',
          'Error: timeout\n    at node:internal/timers:500:7',
        ]],
        expect: [
          { signature: 'TypeError at lineTotal (/app/src/cart.js:8)', count: 2 },
          { signature: 'Error at <unknown>', count: 1 },
          { signature: 'RangeError at paginate (/app/src/list.js:3)', count: 1 },
        ],
      },
      { args: [[]], expect: [] },
      {
        args: [[
          'Error\n    at async saveOrder (/app/src/orders.js:40:11)',
          'Error: boom\n    at saveOrder (/app/src/orders.js:40:3)',
          'TypeError: x is not a function\n    at Object.<anonymous> (/app/node_modules/lib/index.js:1:1)\n    at /app/src/boot.js:7:2',
          'AbortError: cancelled\n    at processTicksAndRejections (node:internal/process/task_queues:95:5)',
        ]],
        expect: [
          { signature: 'Error at saveOrder (/app/src/orders.js:40)', count: 2 },
          { signature: 'AbortError at <unknown>', count: 1 },
          { signature: 'TypeError at <anonymous> (/app/src/boot.js:7)', count: 1 },
        ],
        label: 'edge: async and anonymous frames, a name with no message, columns ignored',
      },
    ],
    starter: S('groupByTopFrame(stacks)'),
    solution: code`
      function appFrame(lines) {
        for (const raw of lines) {
          let text = raw.trim();
          if (!text.startsWith('at ')) continue;
          text = text.slice(3).replace(/^async /, '');
          let fn = '<anonymous>';
          let location = text;
          const open = text.lastIndexOf(' (');
          if (open !== -1 && text.endsWith(')')) { fn = text.slice(0, open); location = text.slice(open + 2, -1); }
          const m = /^(.*):(\\d+):(\\d+)$/.exec(location);
          if (!m) continue;
          if (m[1].startsWith('node:') || m[1].includes('node_modules')) continue;
          return { fn, file: m[1], line: Number(m[2]) };
        }
        return null;
      }

      export function groupByTopFrame(stacks) {
        const counts = new Map();
        for (const stack of stacks) {
          const lines = stack.split('\\n');
          const first = lines[0];
          const sep = first.indexOf(': ');
          const name = sep === -1 ? first : first.slice(0, sep);
          const f = appFrame(lines.slice(1));
          const sig = f ? name + ' at ' + f.fn + ' (' + f.file + ':' + f.line + ')' : name + ' at <unknown>';
          counts.set(sig, (counts.get(sig) ?? 0) + 1);
        }
        return [...counts]
          .map(([signature, count]) => ({ signature, count }))
          .sort((a, b) => b.count - a.count || (a.signature < b.signature ? -1 : a.signature > b.signature ? 1 : 0));
      }
    `,
    hints: ['Messages are left out of the signature on purpose: `undefined` vs `null` is the same bug.', 'Count signatures in a `Map`, then sort with a two-level comparator.'],
    explanation: 'Grouping by name plus first app frame collapses many reports of the same bug into one row, even when messages differ slightly. Sorting by count tells you which crash hurts the most users, which is usually the one to debug first.',
    skills: ['debugging', 'data-transformation'],
  }),
  fnEx({
    slug: 'split-location-fix',
    title: 'Ticket: Windows traces show file "C"',
    prompt:
      'Ticket #602: the crash dashboard shows the file as `"C"` for every crash from Windows servers, and as `"file"` for ES module crashes.\n\n' +
      'Fix `splitLocation(location)` so it returns `{ file, line, column }` for any location ending in `:line:column`, splitting from the right.',
    fn: 'splitLocation',
    cases: [
      { args: ['/app/src/cart.js:12:5'], expect: { file: '/app/src/cart.js', line: 12, column: 5 } },
      { args: ['C:\\app\\src\\cart.js:10:3'], expect: { file: 'C:\\app\\src\\cart.js', line: 10, column: 3 } },
      { args: ['file:///app/src/users.mjs:20:15'], expect: { file: 'file:///app/src/users.mjs', line: 20, column: 15 } },
    ],
    starter: code`
      export function splitLocation(location) {
        const [file, line, column] = location.split(':');
        return { file, line: Number(line), column: Number(column) };
      }
    `,
    solution: code`
      export function splitLocation(location) {
        const lastColon = location.lastIndexOf(':');
        const column = Number(location.slice(lastColon + 1));
        const rest = location.slice(0, lastColon);
        const secondColon = rest.lastIndexOf(':');
        return { file: rest.slice(0, secondColon), line: Number(rest.slice(secondColon + 1)), column };
      }
    `,
    hints: ['How many colons are in `C:\\app\\x.js:10:3`?', 'Take the last two colons with `lastIndexOf`.'],
    explanation: 'Splitting on every colon assumes the file path has none, which is false for Windows drive letters and `file://` URLs. The line and column are always the last two fields, so splitting from the right works for every platform.',
    format: 'debugging',
    skills: ['debugging'],
  }),
  parsonsEx({
    slug: 'parsons-parse-frame',
    title: 'Split a frame line',
    prompt: 'Arrange `frameParts(line)` for a named frame like `"    at addItem (/app/cart.js:12:5)"`. It returns `{ fn, file, line, column }`.',
    lines: [
      'function frameParts(line) {',
      '  const text = line.trim().slice(3);',
      "  const open = text.lastIndexOf(' (');",
      '  const location = text.slice(open + 2, -1);',
      '  const m = /^(.*):(\\d+):(\\d+)$/.exec(location);',
      '  return { fn: text.slice(0, open), file: m[1], line: Number(m[2]), column: Number(m[3]) };',
      '}',
    ],
    distractors: ["  const [file, lineNo, column] = location.split(':');"],
    hints: ['Each line uses a value computed on the line before it.'],
    explanation: 'Trim and drop `at `, find the opening parenthesis of the location, cut out the location, then split it from the right with a greedy regex. The distractor splits on every colon, which breaks on Windows paths and `file://` URLs.',
    skills: ['regex-basics'],
  }),
  spotEx({
    slug: 'spot-app-frame-or',
    title: 'The dashboard blames Express',
    prompt: 'For a trace whose frames are `[express router frame in node_modules, /app/src/routes.js]`, `firstAppFrame` returns the Express frame instead of `routes.js`. Click the line that causes it.',
    code: code`
      function firstAppFrame(frames) {
        for (const f of frames) {
          const internal = f.file.startsWith('node:');
          const vendor = f.file.includes('node_modules');
          if (!internal || !vendor) return f;
        }
        return null;
      }`,
    bugLines: [5],
    hints: ['For the Express frame, `internal` is false and `vendor` is true. Evaluate the condition.'],
    explanation: 'A frame is app code only if it is neither internal **and** not vendor: `!internal && !vendor`. With `||`, any frame that fails just one of the checks qualifies, so the Express frame (not internal) is returned immediately.',
    skills: ['debugging'],
  }),
  fillEx({
    slug: 'fill-split-location',
    title: 'Split from the right',
    prompt: 'Complete the code so it splits `C:\\app\\cart.js:12:5` into file, line, and column correctly.',
    template: "const lastColon = location.___(':');\nconst column = Number(location.slice(lastColon + 1));\nconst rest = location.slice(0, lastColon);\nconst secondColon = rest.lastIndexOf(':');\nconst line = Number(rest.___(secondColon + 1));\nconst file = rest.slice(0, ___);",
    blanks: [['lastIndexOf'], ['slice', 'substring'], ['secondColon']],
    hints: ['The line and column are the last two fields.'],
    explanation: '`lastIndexOf` finds the colon before the column, then the colon before the line. Everything before the second-to-last colon is the file, including the drive letter colon in `C:`.',
  }),
  matchEx({
    slug: 'match-frame-kinds',
    title: 'Kinds of frames',
    prompt: 'Match each frame with what it tells you.',
    pairs: [
      ['`at async loadUser (/app/users.js:20:15)`', 'loadUser was awaiting when the error happened'],
      ['`at new Cart (/app/cart.js:4:11)`', 'A constructor call'],
      ['`at Module._compile (node:internal/modules/cjs/loader:1256:14)`', 'Node runtime internals'],
      ['`at Layer.handle (/app/node_modules/express/lib/router/layer.js:95:5)`', 'Code from a dependency'],
      ['`at Array.map (<anonymous>)`', 'A built-in method with no source file'],
      ['`at /app/src/index.js:3:1`', 'Anonymous or top-level code'],
    ],
    hints: ['Look at the prefix before the name and at the file part.'],
    explanation: 'The shape of a frame tells you whether to read it closely. Your own named, anonymous, constructor, and async frames are where you usually look; runtime, dependency, and built-in frames explain how you got there.',
  }),
  codeEx({
    slug: 'symbolicate',
    title: 'Challenge: map minified frames back to source',
    difficulty: 3,
    prompt:
      'Production bundles are minified, so traces point at `bundle.js:1:48213`. A source map translates them back. Export `symbolicate(frames, maps)` using a simplified map format:\n\n' +
      '- `frames`: `{ fn, file, line, column }` objects.\n' +
      '- `maps[file]` (if present) is an **unsorted** list of mappings `{ genLine, genCol, source, line, column, name? }`.\n' +
      '- For each frame with a map, choose the mapping with `genLine === frame.line` and the **largest** `genCol` that is `<= frame.column`. If one exists, return `{ fn: mapping.name ?? frame.fn, file: mapping.source, line: mapping.line, column: mapping.column }`.\n' +
      '- Frames with no map or no matching mapping are returned as copies, unchanged.\n' +
      '- Return a new array and do not mutate the inputs.',
    starter: S('symbolicate(frames, maps)'),
    solution: code`
      export function symbolicate(frames, maps) {
        return frames.map((frame) => {
          const mappings = maps[frame.file];
          if (!mappings) return { ...frame };
          let best = null;
          for (const m of mappings) {
            if (m.genLine !== frame.line || m.genCol > frame.column) continue;
            if (!best || m.genCol > best.genCol) best = m;
          }
          if (!best) return { ...frame };
          return { fn: best.name ?? frame.fn, file: best.source, line: best.line, column: best.column };
        });
      }
    `,
    tests: [
      t('maps frames to the closest preceding mapping', `${has('symbolicate')}
        const maps = { '/dist/bundle.js': [
          { genLine: 1, genCol: 500, source: 'src/cart.js', line: 12, column: 4, name: 'cartTotal' },
          { genLine: 1, genCol: 100, source: 'src/cart.js', line: 8, column: 10, name: 'lineTotal' },
          { genLine: 1, genCol: 900, source: 'src/routes/checkout.js', line: 30, column: 2 },
          { genLine: 2, genCol: 0, source: 'src/main.js', line: 1, column: 0 },
        ] };
        const frames = [
          { fn: 'a', file: '/dist/bundle.js', line: 1, column: 140 },
          { fn: 'b', file: '/dist/bundle.js', line: 1, column: 500 },
          { fn: 'c', file: '/dist/bundle.js', line: 1, column: 1200 },
        ];
        assert.deepStrictEqual(mod.symbolicate(frames, maps), [
          { fn: 'lineTotal', file: 'src/cart.js', line: 8, column: 10 },
          { fn: 'cartTotal', file: 'src/cart.js', line: 12, column: 4 },
          { fn: 'c', file: 'src/routes/checkout.js', line: 30, column: 2 },
        ]);`),
      t('leaves unmapped frames alone', `${has('symbolicate')}
        const maps = { '/dist/bundle.js': [{ genLine: 1, genCol: 100, source: 's.js', line: 1, column: 1 }] };
        const frames = [
          { fn: 'early', file: '/dist/bundle.js', line: 1, column: 50 },
          { fn: 'otherLine', file: '/dist/bundle.js', line: 3, column: 500 },
          { fn: 'Layer.handle', file: '/app/node_modules/express/layer.js', line: 95, column: 5 },
        ];
        const before = structuredClone(frames);
        const out = mod.symbolicate(frames, maps);
        assert.deepStrictEqual(out, before);
        assert.notEqual(out[0], frames[0], 'return copies, not the same objects');
        assert.deepStrictEqual(frames, before, 'do not mutate frames');`),
      t('an exact column match counts, and maps are not modified', `${has('symbolicate')}
        const maps = Object.freeze({ 'b.js': Object.freeze([
          Object.freeze({ genLine: 4, genCol: 30, source: 'src/b.js', line: 9, column: 1, name: 'save' }),
          Object.freeze({ genLine: 4, genCol: 0, source: 'src/a.js', line: 2, column: 0 }),
          Object.freeze({ genLine: 5, genCol: 10, source: 'src/c.js', line: 7, column: 3 }),
        ]) });
        const frames = [
          { fn: 'x', file: 'b.js', line: 4, column: 0 },
          { fn: 'y', file: 'b.js', line: 4, column: 29 },
          { fn: 'z', file: 'b.js', line: 4, column: 30 },
        ];
        assert.deepStrictEqual(mod.symbolicate(frames, maps), [
          { fn: 'x', file: 'src/a.js', line: 2, column: 0 },
          { fn: 'y', file: 'src/a.js', line: 2, column: 0 },
          { fn: 'save', file: 'src/b.js', line: 9, column: 1 },
        ]);`),
    ],
    hints: ['Filter mappings to the same generated line and a column at or before the frame\'s column.', 'Keep the one with the largest `genCol`; the list is not sorted.'],
    explanation: 'A mapping covers the generated code from its column up to the next mapping, so the right one is the closest mapping at or before the error column. This is the core lookup every error tracker does with real source maps, which encode the same table compactly.',
    skills: ['debugging'],
  }),
]);

export default module_(M, 'Errors & Stack Traces', [anatomy, traces]);
