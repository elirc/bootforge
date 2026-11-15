import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested } from './_kit.mjs';

const C = 'dom-browser/storage';

// A quota-enforcing fake storage used by tests (test-side only).
const FAKE_QUOTA = `
function quotaStore(quota) {
  const m = new Map();
  const size = () => [...m].reduce((s, [k, v]) => s + (k.length + v.length) * 2, 0);
  return {
    m,
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    removeItem: (k) => { m.delete(k); },
    setItem(k, v) {
      k = String(k); v = String(v);
      const old = m.has(k) ? (k.length + m.get(k).length) * 2 : 0;
      if (size() - old + (k.length + v.length) * 2 > quota) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }
      m.set(k, v);
    },
  };
}
`;

// ---------------------------------------------------------------- Lesson 1

const semantics = lesson('storage-semantics', 'How localStorage Really Behaves', `
## A small, synchronous, string-only map

\`localStorage\` looks like a plain key-value store, and mostly it is. Its exact rules cause a steady stream of bugs, though:

- **Values are strings.** \`setItem('count', 5)\` stores \`"5"\`. Objects become \`"[object Object]"\` unless you \`JSON.stringify\` them first.
- **Missing keys give \`null\`**, not \`undefined\`.
- **It is per origin** (scheme + host + port) and shared by every tab on that origin. \`sessionStorage\` has the same API but is scoped to a single tab and cleared when the tab closes.
- **It is synchronous.** Every call blocks the main thread, so keep the data small.
- **It has a quota**, around 5 MB per origin in most browsers. Browsers count characters, and JavaScript strings are UTF-16, so a useful estimate is \`(key.length + value.length) * 2\` bytes. Going over makes \`setItem\` throw a \`QuotaExceededError\`.
- **It can be unavailable**: disabled by settings or policy, or throwing in some privacy modes. Code should survive that.

Node has no \`localStorage\`, so this lesson builds faithful simulations of it.

### Worked example: a visit counter

\`\`\`js
const raw = localStorage.getItem('visits');      // "3" or null
const visits = raw === null ? 0 : Number(raw);   // convert explicitly
localStorage.setItem('visits', String(visits + 1));
\`\`\`

1. \`getItem\` returns a string or \`null\`, never a number.
2. The explicit \`Number(raw)\` matters. Without it, \`"3" + 1\` is \`"31"\`.
3. Writing \`String(...)\` is optional, since \`setItem\` would coerce anyway, but it makes the conversion visible.

### JSON round-trips lose information

\`JSON.parse(JSON.stringify(x))\` turns \`Date\` objects into ISO strings, drops \`undefined\` and functions, turns \`NaN\` into \`null\`, and turns a \`Map\` into \`{}\`. Revive what you need after parsing, and always guard \`JSON.parse\`, because stored data can be corrupt, hand-edited, or from an older version of your app.

### Common mistakes

- Doing arithmetic on \`getItem\` results without converting.
- \`JSON.parse(localStorage.getItem(k))\` with no \`try/catch\` or null check.
- Assuming \`setItem\` always succeeds.
- Storing auth tokens where any injected script can read them.
`, [
  quiz({
    slug: 'quiz-string-values',
    prompt: 'After `localStorage.setItem("n", 5)`, what is `localStorage.getItem("n") + 1`?',
    options: ['"51"', '6', '"6"', 'NaN'],
    answer: 0,
    hints: ['What type does storage hand back?'],
    explanation: 'Storage keeps strings only, so the 5 was stored as `"5"`. `"5" + 1` is string concatenation: `"51"`. Convert with `Number(...)` before doing arithmetic.',
  }),
  outputEx({
    slug: 'output-json-roundtrip',
    prompt: 'This shows what survives a JSON round-trip, which is how objects are usually put into storage. Predict the output.',
    code: code`
      const original = {
        when: new Date(Date.UTC(2024, 0, 2)),
        missing: undefined,
        ratio: NaN,
        tags: new Map([['a', 1]]),
        n: 7,
      };
      const back = JSON.parse(JSON.stringify(original));
      console.log(typeof back.when, back.when);
      console.log('missing' in back, back.ratio);
      console.log(JSON.stringify(back.tags), back.n);
      console.log(String({ a: 1 }));`,
    hints: ['Dates serialize through `toJSON`, which gives an ISO string.', '`String(obj)` is what `setItem` does to a non-string.'],
    explanation: 'The Date comes back as an ISO string, `undefined` properties are dropped, `NaN` becomes `null`, and a Map has no enumerable own properties, so it becomes `{}`. The last line shows what `setItem` stores if you forget `JSON.stringify`: `"[object Object]"`.',
  }),
  stepsEx({
    slug: 'worked-storage-model',
    title: 'Modeling the Storage API',
    prompt: 'Goal: write `createStorage()` that behaves like `localStorage` (without the quota) so code can be tested in Node.',
    steps: [
      { text: 'Back it with a `Map`, because a plain object would have inherited keys like `toString`. Start with `getItem(key)`.',
        question: 'What should `getItem("nope")` return?', options: ['`undefined`', '`null`', 'An empty string'], answer: 1 },
      { text: 'Missing keys return `null`, so use `map.has(k) ? map.get(k) : null`. Next, `setItem(key, value)`.',
        question: 'What should `setItem("n", 5)` store?', options: ['The number 5', 'The string "5"', 'It should throw'], answer: 1 },
      { text: 'Both the key and the value go through `String()`, so `setItem(1, {})` stores `"[object Object]"` under `"1"`. `removeItem` deletes and `clear` empties the map.',
        question: 'How should `length` be exposed so it stays current?', options: ['A property set once at creation, never updated', 'A getter that returns `map.size`', 'A method `length()`'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction createStorage() {\n  const m = new Map();\n  return {\n    get length() { return m.size; },\n    key: (i) => [...m.keys()][i] ?? null,\n    getItem: (k) => (m.has(String(k)) ? m.get(String(k)) : null),\n    setItem: (k, v) => { m.set(String(k), String(v)); },\n    removeItem: (k) => { m.delete(String(k)); },\n    clear: () => m.clear(),\n  };\n}\n```' },
    ],
    hints: ['Start from what each method returns for missing data.'],
    explanation: 'A faithful fake mirrors the edge cases: `null` for missing keys, string coercion on write, and a live `length`. Tests written against this fake catch the same bugs the real API would cause.',
  }),
  drill({
    slug: 'stored-strings', title: 'What setItem stores', difficulty: 1,
    prompt: 'Export `storedForms(values)`: return what `localStorage.setItem` would store for each value, which is `String(value)`.',
    fn: 'storedForms', params: 'values',
    sol: code`
      export function storedForms(values) {
        return values.map((v) => String(v));
      }`,
    cases: [
      [[[5, true, null]], ['5', 'true', 'null']],
      [[[{ a: 1 }, [1, 2], 'x']], ['[object Object]', '1,2', 'x']],
      [[[[], 0.5, '']], ['', '0.5', '']],
    ],
    hints: ['`setItem` coerces with `String()`.'],
    why: 'Seeing the coerced forms explains common bugs: an object becomes `"[object Object]"`, an array loses its brackets, `null` becomes the four-letter string `"null"`, and an empty array becomes an empty string. Always serialize with `JSON.stringify` on purpose.',
  }),
  tested({
    slug: 'create-storage', title: 'A faithful Storage fake',
    prompt: 'Export `createStorage()` returning an object with `getItem`, `setItem`, `removeItem`, `clear`, `key(index)`, and a live `length` getter. Coerce keys and values with `String`. `getItem` and `key` return `null` for anything missing. `key(i)` follows insertion order.',
    fn: 'createStorage',
    sol: code`
      export function createStorage() {
        const m = new Map();
        return {
          get length() { return m.size; },
          key: (i) => [...m.keys()][i] ?? null,
          getItem: (k) => (m.has(String(k)) ? m.get(String(k)) : null),
          setItem: (k, v) => { m.set(String(k), String(v)); },
          removeItem: (k) => { m.delete(String(k)); },
          clear: () => m.clear(),
        };
      }`,
    tests: [
      ['missing keys give null', `const s = mod.createStorage(); assert.strictEqual(s.getItem('x'), null); assert.strictEqual(s.key(0), null);`],
      ['values and keys are coerced to strings', `const s = mod.createStorage(); s.setItem('n', 5); s.setItem(1, { a: 1 }); assert.strictEqual(s.getItem('n'), '5'); assert.strictEqual(s.getItem('1'), '[object Object]'); assert.strictEqual(s.getItem(1), '[object Object]');`],
      ['length is live and key follows insertion order', `const s = mod.createStorage(); s.setItem('b', '1'); s.setItem('a', '2'); assert.equal(s.length, 2); assert.equal(s.key(0), 'b'); assert.equal(s.key(1), 'a'); s.removeItem('b'); assert.equal(s.length, 1); assert.equal(s.key(0), 'a');`],
      ['clear empties everything', `const s = mod.createStorage(); s.setItem('a', 1); s.setItem('b', 2); s.clear(); assert.equal(s.length, 0); assert.strictEqual(s.getItem('a'), null);`],
      ['inherited names are not keys', `const s = mod.createStorage(); assert.strictEqual(s.getItem('toString'), null);`],
    ],
    hints: ['Use a `Map`, not a plain object.', '`get length() { ... }` defines a getter.'],
    why: 'A `Map` avoids prototype keys such as `toString` appearing to exist. The `length` getter recomputes on every read, matching the real API, and coercing with `String` reproduces the exact surprises learners hit in a browser.',
  }),
  drill({
    slug: 'read-json', title: 'Read JSON safely',
    prompt: 'Export `readJSON(raw, fallback)`. `raw` is what `getItem` returned. Return `fallback` when `raw` is `null` or is not valid JSON; otherwise return the parsed value.',
    fn: 'readJSON', params: 'raw, fallback',
    sol: code`
      export function readJSON(raw, fallback) {
        if (raw === null) return fallback;
        try {
          return JSON.parse(raw);
        } catch {
          return fallback;
        }
      }`,
    cases: [
      [['{"theme":"dark"}', {}], { theme: 'dark' }],
      [[null, { theme: 'light' }], { theme: 'light' }],
      [['{oops', []], []],
      [['[object Object]', null], null],
      [['0', 5], 0],
      [['null', 'x'], null],
    ],
    hints: ['`JSON.parse` throws on invalid input; catch it.', 'A stored `"0"` or `"null"` is valid JSON and should be returned as parsed.'],
    why: 'Stored data outlives your code: it may be corrupt, from an older version, or written by a bug like a missing `JSON.stringify` (`"[object Object]"`). Guarding the parse keeps one bad value from crashing app start. Checking `raw === null` rather than falsiness keeps legitimate values like `0`.',
    skills: ['error-handling'],
  }),
  tested({
    slug: 'load-settings', title: 'Revive a Date after parsing',
    prompt: 'Export `loadSettings(raw)`. `raw` is JSON like `{"theme":"dark","savedAt":"2024-01-02T00:00:00.000Z"}`. Return the parsed object with `savedAt` turned back into a `Date`. If `raw` is `null` or invalid JSON, return `{ theme: "light", savedAt: null }`.',
    fn: 'loadSettings', params: 'raw',
    sol: code`
      export function loadSettings(raw) {
        try {
          const data = JSON.parse(raw);
          if (data && typeof data === 'object') return { ...data, savedAt: new Date(data.savedAt) };
        } catch {}
        return { theme: 'light', savedAt: null };
      }`,
    tests: [
      ['savedAt becomes a Date', `const s = mod.loadSettings('{"theme":"dark","savedAt":"2024-01-02T00:00:00.000Z"}'); assert.ok(s.savedAt instanceof Date, 'savedAt must be a Date'); assert.equal(s.savedAt.getTime(), Date.UTC(2024, 0, 2)); assert.equal(s.theme, 'dark');`],
      ['round-trips a saved object', `const saved = { theme: 'blue', savedAt: new Date(Date.UTC(2023, 5, 1, 12)) }; const s = mod.loadSettings(JSON.stringify(saved)); assert.equal(s.savedAt.getTime(), saved.savedAt.getTime()); assert.equal(s.theme, 'blue');`],
      ['null gives defaults', `assert.deepStrictEqual(mod.loadSettings(null), { theme: 'light', savedAt: null });`],
      ['corrupt data gives defaults', `assert.deepStrictEqual(mod.loadSettings('{bad'), { theme: 'light', savedAt: null });`],
    ],
    hints: ['`JSON.parse(null)` returns `null`, so check that the result is an object.', '`new Date(isoString)` revives the timestamp.'],
    why: 'JSON has no date type, so a `Date` is stored as its ISO string and must be revived by hand. Doing it in one load function, next to the defaults, keeps the rest of the app working with real `Date` objects.',
    skills: ['error-handling', 'timestamps'],
  }),
  drill({
    slug: 'usage-bytes', title: 'Estimate storage usage',
    prompt: 'Export `usageBytes(entries)`. `entries` is an object of stored key/value strings. Estimate the bytes used as `(key.length + value.length) * 2` per entry (UTF-16 code units are 2 bytes each), summed.',
    fn: 'usageBytes', params: 'entries',
    sol: code`
      export function usageBytes(entries) {
        let total = 0;
        for (const [k, v] of Object.entries(entries)) total += (k.length + v.length) * 2;
        return total;
      }`,
    cases: [
      [[{ a: 'xyz' }], 8],
      [[{}], 0],
      [[{ theme: 'dark', lang: 'en' }], 30],
      [[{ face: '\u{1F600}' }], 12],
    ],
    hints: ['`String.prototype.length` counts UTF-16 code units, so an emoji counts as 2.', "`Object.entries(entries).reduce((sum, [k, v]) => sum + (k.length + v.length) * 2, 0)`; an empty object gives 0."],
    why: 'Keys count toward the quota too, and JavaScript lengths are UTF-16 code units, which is why an emoji costs as much as two letters. Browsers differ in the details, but this estimate is the one commonly used to stay under the ~5 MB budget.',
  }),
  parsonsEx({
    slug: 'parsons-read-json', title: 'Guarded JSON read',
    prompt: 'Arrange the lines into `readPrefs(storage)`, which returns the stored prefs object, or `{}` if it is missing or corrupt.',
    lines: [
      'function readPrefs(storage) {',
      "  const raw = storage.getItem('prefs');",
      '  if (raw === null) return {};',
      '  try {',
      '    return JSON.parse(raw);',
      '  } catch {',
      '    return {};',
      '  }',
      '}',
    ],
    distractors: ['  if (raw === undefined) return {};'],
    hints: ['What does `getItem` return for a missing key?'],
    explanation: '`getItem` returns `null` for a missing key, so the guard must compare with `null`. The `try/catch` handles corrupt data; the distractor would never fire and would let `JSON.parse(null)` return `null` instead of `{}`.',
    skills: ['error-handling'],
  }),
  spotEx({
    slug: 'spot-visit-counter', title: 'The counter that grows strangely',
    prompt: 'A visit counter stored in `localStorage` shows `1`, then `11`, then `111` on later visits. Click the line that causes it.',
    code: code`
      function countVisit(storage) {
        const visits = storage.getItem('visits') || 0;
        const next = visits + 1;
        storage.setItem('visits', next);
        return next;
      }`,
    bugLines: [2],
    hints: ['On the second visit, what type is `visits`?'],
    explanation: 'On later visits `getItem` returns the string `"1"`, so line 3 concatenates `"1" + 1 = "11"`. The fault is on line 2, which never converts: use `Number(storage.getItem("visits") ?? 0)`. Line 3 is only where the wrong type shows up.',
    skills: ['debugging'],
  }),
  fillEx({
    slug: 'fill-json-storage', title: 'Store and load an object',
    prompt: 'Complete the code so the cart survives a reload.',
    template: "localStorage.setItem('cart', JSON.___(cart));\n\nconst raw = localStorage.getItem('cart');\nconst loaded = raw === ___ ? [] : JSON.___(raw);",
    blanks: [['stringify'], ['null'], ['parse']],
    hints: ['Serialize on the way in, parse on the way out.', 'A missing key is not `undefined`.'],
    explanation: '`JSON.stringify` turns the cart into a string the store can keep. `getItem` gives `null` when nothing is stored, and `JSON.parse` turns the string back into an array.',
  }),
  tested({
    slug: 'quota-storage', title: 'Challenge: storage with a quota', difficulty: 3,
    prompt: [
      'Export `createQuotaStorage(quotaBytes)`: a `createStorage()`-style object (`getItem`, `setItem`, `removeItem`, `clear`, `key`, live `length`, string coercion, `null` for missing) that also enforces a quota.',
      'Usage is the sum of `(key.length + value.length) * 2` over all entries. If a `setItem` would push usage above `quotaBytes`, throw an `Error` whose `name` is `"QuotaExceededError"` and leave the storage **unchanged**. Replacing an existing key only counts the new size.',
      'Also expose `usage()` returning the current byte count.',
    ].join('\n\n'),
    fn: 'createQuotaStorage', params: 'quotaBytes',
    sol: code`
      export function createQuotaStorage(quotaBytes) {
        const m = new Map();
        let used = 0;
        const cost = (k, v) => (k.length + v.length) * 2;
        return {
          get length() { return m.size; },
          key: (i) => [...m.keys()][i] ?? null,
          getItem: (k) => (m.has(String(k)) ? m.get(String(k)) : null),
          setItem(k, v) {
            k = String(k);
            v = String(v);
            const old = m.has(k) ? cost(k, m.get(k)) : 0;
            const next = used - old + cost(k, v);
            if (next > quotaBytes) {
              const err = new Error('Storage quota exceeded');
              err.name = 'QuotaExceededError';
              throw err;
            }
            m.set(k, v);
            used = next;
          },
          removeItem(k) {
            k = String(k);
            if (m.has(k)) { used -= cost(k, m.get(k)); m.delete(k); }
          },
          clear() { m.clear(); used = 0; },
          usage: () => used,
        };
      }`,
    tests: [
      ['basic semantics', `const s = mod.createQuotaStorage(1000); s.setItem('n', 5); assert.strictEqual(s.getItem('n'), '5'); assert.strictEqual(s.getItem('x'), null); assert.equal(s.length, 1); assert.equal(s.key(0), 'n'); assert.equal(s.usage(), 4);`],
      ['exactly at the quota is allowed', `const s = mod.createQuotaStorage(8); s.setItem('a', 'xyz'); assert.equal(s.usage(), 8);`],
      ['over the quota throws QuotaExceededError', `const s = mod.createQuotaStorage(8); s.setItem('a', 'xy'); assert.throws(() => s.setItem('b', 'cd'), (e) => e.name === 'QuotaExceededError'); assert.strictEqual(s.getItem('b'), null); assert.equal(s.usage(), 6);`],
      ['a failed replace keeps the old value', `const s = mod.createQuotaStorage(10); s.setItem('a', 'xy'); assert.throws(() => s.setItem('a', 'xxxxxx'), (e) => e.name === 'QuotaExceededError'); assert.equal(s.getItem('a'), 'xy');`],
      ['replacing counts only the new size', `const s = mod.createQuotaStorage(10); s.setItem('a', 'xxxx'); s.setItem('a', 'yyyy'); assert.equal(s.getItem('a'), 'yyyy'); assert.equal(s.usage(), 10);`],
      ['remove and clear free space', `const s = mod.createQuotaStorage(8); s.setItem('a', 'xyz'); s.removeItem('a'); s.setItem('b', 'xyz'); s.clear(); assert.equal(s.usage(), 0); assert.equal(s.length, 0); s.setItem('c', 'xyz'); assert.equal(s.getItem('c'), 'xyz');`],
    ],
    hints: ['Track `used` incrementally, or recompute it from the map.', 'Compute the would-be total before writing anything.', 'For a replace, subtract the old entry\'s cost first.'],
    why: 'Checking before writing is what makes a failed `setItem` leave storage untouched, which is the real browser behavior. Treating a replace as "remove old cost, add new cost" avoids rejecting an update that actually shrinks or keeps the size. The error name is how callers recognize this specific failure.',
    skills: ['error-handling'],
  }),
  tested({
    slug: 'safe-set-item', title: 'Evict cache entries on quota errors',
    prompt: [
      'Export `safeSetItem(storage, key, value)`. Try `storage.setItem(key, value)`. If it throws an error named `"QuotaExceededError"`, remove the oldest entry whose key starts with `"cache:"` (the first one in `storage.key(i)` order) and try again. Repeat until the write succeeds (return `true`) or no `cache:` entries remain (return `false`).',
      'Errors with any other name must be rethrown. Never remove non-cache keys.',
    ].join('\n\n'),
    fn: 'safeSetItem', params: 'storage, key, value',
    sol: code`
      function oldestCacheKey(storage) {
        for (let i = 0; i < storage.length; i++) {
          const k = storage.key(i);
          if (k.startsWith('cache:')) return k;
        }
        return null;
      }
      export function safeSetItem(storage, key, value) {
        for (;;) {
          try {
            storage.setItem(key, value);
            return true;
          } catch (err) {
            if (err.name !== 'QuotaExceededError') throw err;
            const victim = oldestCacheKey(storage);
            if (victim === null) return false;
            storage.removeItem(victim);
          }
        }
      }`,
    pre: FAKE_QUOTA,
    tests: [
      ['writes normally when there is room', `const s = quotaStore(100); assert.equal(mod.safeSetItem(s, 'k', 'v'), true); assert.equal(s.getItem('k'), 'v');`],
      ['evicts the oldest cache entries until it fits', `const s = quotaStore(60); s.setItem('cache:1', 'aaaa'); s.setItem('user', 'bob'); s.setItem('cache:2', 'bbbb');
assert.equal(mod.safeSetItem(s, 'draft', 'hello'), true);
assert.strictEqual(s.getItem('cache:1'), null); assert.equal(s.getItem('cache:2'), 'bbbb'); assert.equal(s.getItem('user'), 'bob'); assert.equal(s.getItem('draft'), 'hello');`],
      ['returns false when only non-cache data remains', `const s = quotaStore(20); s.setItem('user', 'bob'); assert.equal(mod.safeSetItem(s, 'draft', 'too long value'), false); assert.equal(s.getItem('user'), 'bob');`],
      ['other errors are rethrown', `const s = { length: 0, key: () => null, setItem() { throw new TypeError('denied'); }, removeItem() {} }; assert.throws(() => mod.safeSetItem(s, 'a', 'b'), TypeError);`],
    ],
    hints: ['Loop: try the write, and on a quota error evict one cache key and retry.', 'Scan `storage.key(i)` from 0 to find the oldest `cache:` key.'],
    why: 'Quota errors are recoverable when some data is disposable. Separating cache keys by prefix makes eviction safe, retrying after each eviction removes no more than needed, and rethrowing unrelated errors avoids hiding real bugs such as disabled storage.',
    skills: ['error-handling', 'caching'],
    reviewOf: `${C}/storage-semantics/quota-storage`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const patterns = lesson('persistence-patterns', 'Persistence Patterns', `
## Storing data you can still read next year

Once an app writes to storage, that data outlives the code that wrote it. A few patterns keep it manageable.

**Namespaced keys.** Prefix every key, for example \`todo:v2:items\`. You can find, measure, or clear your own data without touching other scripts on the same origin.

**Versioned shapes and migrations.** Store a \`version\` field. On load, run migrations step by step (1 → 2 → 3) until the data is current. Never assume stored data has today's shape.

**Expiry (TTL).** Storage never expires by itself. Wrap values as \`{ v, exp }\` and treat expired entries as missing.

**Cross-tab sync.** When one tab changes \`localStorage\`, **other** tabs on the same origin receive a \`storage\` event with \`key\`, \`oldValue\`, and \`newValue\`. The tab that made the change does not get the event. \`clear()\` sends one event with \`key: null\`. Writing the same value again sends nothing.

**Graceful fallback.** Probe storage with a \`try/catch\` once at startup. If it fails, fall back to an in-memory map so the app still works for the session.

**Know what not to store.** Anything in \`localStorage\` is readable by any script running on the page, including injected ones. Session tokens are better kept in \`HttpOnly\` cookies. Large or structured data belongs in IndexedDB.

### Worked example: a migration chain

\`\`\`js
function migrate(data) {
  if (!data.version) data = { ...data, version: 1 };
  if (data.version === 1) data = { version: 2, theme: data.theme, fontSize: parseInt(data.fontSize, 10) };
  if (data.version === 2) data = { version: 3, appearance: { theme: data.theme, fontSize: data.fontSize } };
  return data;
}
\`\`\`

Each \`if\` upgrades exactly one version, and they are **not** \`else if\`, so version 1 data flows through every step. Unversioned data is treated as version 1.

### Common mistakes

- Expecting the writing tab to receive its own \`storage\` event.
- Chaining migrations with \`else if\`, which stops after one step.
- Treating an expired or corrupt entry as valid instead of as missing.
- Putting tokens or personal data in \`localStorage\` "for convenience".
`, [
  quiz({
    slug: 'quiz-storage-event',
    prompt: 'Tabs A and B are open on the same site. Tab A calls `localStorage.setItem("theme", "dark")` (it was "light"). Which tabs receive a `storage` event?',
    options: ['Only tab B', 'Only tab A', 'Both tabs', 'Neither, storage events are for sessionStorage'],
    answer: 0,
    hints: ['The event is meant for keeping *other* tabs in sync.'],
    explanation: 'The `storage` event fires in every other same-origin window that shares the storage area, not in the window that made the change. The writing tab already knows what it changed.',
    skills: ['event-driven'],
  }),
  flashcard({
    slug: 'card-session-vs-local',
    front: 'How does `sessionStorage` differ from `localStorage`?',
    back: 'Same API, different scope and lifetime: `sessionStorage` belongs to one tab and is cleared when that tab closes, while `localStorage` is shared by all tabs of the origin and persists until it is cleared.',
    explanation: 'Use `sessionStorage` for per-tab state like a wizard step, and `localStorage` for preferences that should follow the user across tabs and visits.',
  }),
  stepsEx({
    slug: 'worked-ttl',
    title: 'Adding expiry to stored values',
    prompt: 'Goal: cache an API response in `localStorage` for 10 minutes. Storage has no expiry of its own.',
    steps: [
      { text: 'Store the value together with its expiry time: `{ v: data, exp: now + ttlMs }`, serialized with `JSON.stringify`.',
        question: 'When reading at time `now`, when is the entry expired?', options: ['When `now >= exp`', 'When `now < exp`', 'Never, storage handles it'], answer: 0 },
      { text: 'Treat `now >= exp` as expired. Pass `now` in as a parameter instead of calling `Date.now()` inside, so the function is easy to test.',
        question: 'What should the reader return for an expired entry?', options: ['The stale value', 'The same thing as a missing entry, `null`', 'Throw an error'], answer: 1 },
      { text: 'Expired means missing: return `null`, and optionally remove the key. Corrupt JSON or a value without a numeric `exp` should be treated as missing as well.',
        question: 'Which inputs should also give `null`?', options: ['`null` raw values and unparseable strings', 'Only `null`', 'Only expired entries'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction readWithTTL(raw, now) {\n  if (raw === null) return null;\n  try {\n    const e = JSON.parse(raw);\n    if (!e || typeof e.exp !== \'number\' || now >= e.exp) return null;\n    return e.v;\n  } catch {\n    return null;\n  }\n}\n```' },
    ],
    hints: ['Expiry has to be stored next to the value.'],
    explanation: 'A TTL wrapper puts the expiry time inside the stored value, and the reader turns expired or malformed entries into "missing". Injecting `now` keeps the logic deterministic for tests.',
    skills: ['caching', 'timestamps'],
  }),
  drill({
    slug: 'namespaced-keys', title: 'List keys in a namespace', difficulty: 1,
    prompt: 'Export `namespacedKeys(keys, prefix)`: return the keys that start with `prefix`, with the prefix removed, in their original order.',
    fn: 'namespacedKeys', params: 'keys, prefix',
    sol: code`
      export function namespacedKeys(keys, prefix) {
        return keys.filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length));
      }`,
    cases: [
      [[['todo:v2:items', 'todo:v2:filter', 'other:x'], 'todo:v2:'], ['items', 'filter']],
      [[['a', 'b'], 'todo:'], []],
      [[['todo:v1:items', 'todo:v2:items'], 'todo:v2:'], ['items']],
      [[['app:', 'app:x'], 'app:'], ['', 'x']],
    ],
    hints: ['`startsWith`, then `slice(prefix.length)`.'],
    why: 'A consistent prefix turns one shared origin-wide store into separate namespaces. You can list, migrate, measure, or clear only your own keys, and include the version in the prefix to keep old data apart.',
  }),
  drill({
    slug: 'read-with-ttl', title: 'Read a value with expiry',
    prompt: 'Export `readWithTTL(raw, now)`. `raw` is a stored string like `{"v":...,"exp":1700000}`. Return `v` if the entry is valid and `now < exp`. Return `null` if `raw` is `null`, not valid JSON, has no numeric `exp`, or is expired.',
    fn: 'readWithTTL', params: 'raw, now',
    sol: code`
      export function readWithTTL(raw, now) {
        if (raw === null) return null;
        try {
          const e = JSON.parse(raw);
          if (!e || typeof e !== 'object' || typeof e.exp !== 'number' || now >= e.exp) return null;
          return e.v;
        } catch {
          return null;
        }
      }`,
    cases: [
      [['{"v":{"n":1},"exp":2000}', 1000], { n: 1 }],
      [['{"v":{"n":1},"exp":2000}', 2000], null],
      [[null, 5], null],
      [['nope', 5], null],
      [['{"v":3}', 5], null],
      [['{"v":[1,2],"exp":10}', 9], [1, 2]],
      [['5', 1], null],
    ],
    hints: ['Check the shape after parsing: an object with a numeric `exp`.', "Return `null` for `raw === null`, wrap `JSON.parse` in `try/catch`, then require `typeof data?.exp === 'number'` and `now < data.exp` before returning `data.v`."],
    why: 'Every way an entry can be unusable (missing, corrupt, wrong shape, expired) collapses to `null`, so callers handle one "not cached" case. The expiry boundary is inclusive: at exactly `exp` the entry is already stale.',
    skills: ['caching', 'error-handling'],
  }),
  drill({
    slug: 'migrate', title: 'Migrate stored settings',
    prompt: [
      'Export `migrate(data)` that upgrades stored settings to version 3:',
      '- `null` (nothing stored) → `{ version: 3, appearance: { theme: "light", fontSize: 16 } }`.',
      '- No `version` field means version 1: `{ theme, fontSize: "14px" }`.',
      '- 1 → 2: `{ version: 2, theme, fontSize: parseInt(fontSize, 10) }`.',
      '- 2 → 3: `{ version: 3, appearance: { theme, fontSize } }`.',
      '- Version 3 or any newer version is returned unchanged.',
    ].join('\n'),
    fn: 'migrate', params: 'data',
    sol: code`
      export function migrate(data) {
        if (data === null) return { version: 3, appearance: { theme: 'light', fontSize: 16 } };
        if (!data.version) data = { ...data, version: 1 };
        if (data.version === 1) data = { version: 2, theme: data.theme, fontSize: parseInt(data.fontSize, 10) };
        if (data.version === 2) data = { version: 3, appearance: { theme: data.theme, fontSize: data.fontSize } };
        return data;
      }`,
    cases: [
      [[{ theme: 'dark', fontSize: '14px' }], { version: 3, appearance: { theme: 'dark', fontSize: 14 } }],
      [[{ version: 2, theme: 'blue', fontSize: 18 }], { version: 3, appearance: { theme: 'blue', fontSize: 18 } }],
      [[{ version: 3, appearance: { theme: 'x', fontSize: 1 } }], { version: 3, appearance: { theme: 'x', fontSize: 1 } }],
      [[null], { version: 3, appearance: { theme: 'light', fontSize: 16 } }],
      [[{ version: 9, future: true }], { version: 9, future: true }],
      [[{ version: 1, theme: 'red', fontSize: '20px' }], { version: 3, appearance: { theme: 'red', fontSize: 20 } }],
    ],
    hints: ['Use separate `if` statements, not `else if`, so data flows through every step.', "Handle `null` first. Then upgrade 1 to 2 when there is no version, and 2 to 3 when the version is 2, so old data passes through both steps and ends at version 3."],
    why: 'Step-by-step migrations mean each version change is written once and old data of any age is upgraded by running the chain. Leaving newer versions untouched protects data written by a newer deployment in another tab.',
    skills: ['data-transformation'],
  }),
  tested({
    slug: 'storage-fallback', title: 'Probe storage, fall back to memory',
    prompt: 'Export `getStorage(candidate)`. Probe `candidate` by writing and then removing a test key inside `try/catch`. If that works, return `candidate` itself. If `candidate` is missing or the probe throws, return an in-memory object with `getItem` (returns `null` for missing keys), `setItem`, and `removeItem`, coercing keys and values with `String`.',
    fn: 'getStorage', params: 'candidate',
    sol: code`
      export function getStorage(candidate) {
        try {
          candidate.setItem('__probe__', '1');
          candidate.removeItem('__probe__');
          return candidate;
        } catch {
          const m = new Map();
          return {
            getItem: (k) => (m.has(String(k)) ? m.get(String(k)) : null),
            setItem: (k, v) => { m.set(String(k), String(v)); },
            removeItem: (k) => { m.delete(String(k)); },
          };
        }
      }`,
    pre: `const working = { data: {}, setItem(k, v) { this.data[k] = String(v); }, getItem(k) { return k in this.data ? this.data[k] : null; }, removeItem(k) { delete this.data[k]; } };
const broken = { setItem() { const e = new Error('denied'); e.name = 'SecurityError'; throw e; }, getItem() { return null; }, removeItem() {} };`,
    tests: [
      ['working storage is returned as is and left clean', `const s = mod.getStorage(working); assert.equal(s, working); assert.deepStrictEqual(working.data, {});`],
      ['broken storage falls back to memory', `const s = mod.getStorage(broken); assert.notEqual(s, broken); s.setItem('n', 5); assert.strictEqual(s.getItem('n'), '5'); assert.strictEqual(s.getItem('x'), null); s.removeItem('n'); assert.strictEqual(s.getItem('n'), null);`],
      ['missing storage falls back to memory', `const s = mod.getStorage(undefined); s.setItem('a', 'b'); assert.equal(s.getItem('a'), 'b');`],
    ],
    hints: ['Calling a method on `undefined` throws too, so one `try` covers both cases.', "Inside the `try`: `candidate.setItem(key, '1'); candidate.removeItem(key); return candidate;`. The fallback is a small object whose methods read and write a `Map`."],
    why: 'Storage can be absent or throw on access depending on browser settings and policies. Probing once and falling back to memory means features degrade (nothing persists after reload) instead of the whole app crashing on its first `setItem`.',
    skills: ['error-handling'],
  }),
  drill({
    slug: 'prune-expired', title: 'Find entries to prune',
    prompt: 'Export `pruneList(entries, now)`. `entries` maps keys to stored strings shaped like `{"v":...,"exp":number}`. Return the keys that should be removed, sorted alphabetically: entries that are expired (`now >= exp`), unparseable, or missing a numeric `exp`.',
    fn: 'pruneList', params: 'entries, now',
    sol: code`
      export function pruneList(entries, now) {
        const out = [];
        for (const [k, raw] of Object.entries(entries)) {
          let e;
          try { e = JSON.parse(raw); } catch { out.push(k); continue; }
          if (!e || typeof e.exp !== 'number' || now >= e.exp) out.push(k);
        }
        return out.sort();
      }`,
    cases: [
      [[{ b: '{"v":1,"exp":10}', a: '{"v":1,"exp":5}', c: 'garbage' }, 7], ['a', 'c']],
      [[{ x: '{"v":1,"exp":100}' }, 7], []],
      [[{ z: '{"v":1}', y: 'null', w: '{"v":2,"exp":7}' }, 7], ['w', 'y', 'z']],
      [[{}, 0], []],
    ],
    hints: ['Reuse the TTL validity rules from `readWithTTL`.', "A key is removed when its value does not parse, has no numeric `exp`, or has `now >= exp`. Collect those keys and sort them."],
    why: 'Expired entries keep using quota until something removes them. A periodic prune at startup reclaims that space, and treating corrupt entries the same way stops them from lingering forever.',
    skills: ['caching'],
  }),
  parsonsEx({
    slug: 'parsons-save-ttl', title: 'Write a value with expiry',
    prompt: 'Arrange the lines into `saveWithTTL(storage, key, value, ttlMs, now)`, which stores the value with its expiry and reports whether the write succeeded.',
    lines: [
      'function saveWithTTL(storage, key, value, ttlMs, now) {',
      '  const entry = { v: value, exp: now + ttlMs };',
      '  try {',
      '    storage.setItem(key, JSON.stringify(entry));',
      '    return true;',
      '  } catch {',
      '    return false;',
      '  }',
      '}',
    ],
    distractors: ['    storage.setItem(key, entry);'],
    hints: ['What would `setItem` store if you passed the object directly?'],
    explanation: 'The entry is built first, serialized with `JSON.stringify`, and written inside `try` because `setItem` can throw a quota error. Passing the object directly would store `"[object Object]"`.',
    skills: ['caching', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-migration-chain', title: 'Stuck at version 2',
    prompt: '`migrate({ theme: "dark", fontSize: "14px" })` returns `{ version: 2, ... }` instead of a version 3 object. Click the buggy line.',
    code: code`
      function migrate(data) {
        if (!data.version) data = { ...data, version: 1 };
        if (data.version === 1) {
          data = { version: 2, theme: data.theme, fontSize: parseInt(data.fontSize, 10) };
        } else if (data.version === 2) {
          data = { version: 3, appearance: { theme: data.theme, fontSize: data.fontSize } };
        }
        return data;
      }`,
    bugLines: [5],
    hints: ['After the 1 → 2 step runs, does the 2 → 3 step get a chance?'],
    explanation: 'The `else` on line 5 means the 2 → 3 step only runs for data that was *already* version 2. Data upgraded from 1 to 2 skips it. Each migration step must be its own `if` so the chain continues.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-where-to-store', title: 'Where should it live?',
    prompt: 'Match each piece of client data with the best place to keep it.',
    pairs: [
      ['Session token', 'HttpOnly cookie set by the server'],
      ['Theme preference', 'localStorage'],
      ['Current step of a checkout wizard in this tab', 'sessionStorage'],
      ['Thousands of offline records with indexes', 'IndexedDB'],
      ['Filter state you want to share by link', 'URL query string'],
    ],
    hints: ['Consider who can read it, how long it lives, and how big it is.'],
    explanation: 'Tokens belong where page scripts cannot read them (HttpOnly cookies). Small cross-tab preferences fit localStorage, per-tab state fits sessionStorage, and large structured data needs IndexedDB. Shareable view state belongs in the URL.',
    skills: ['authentication'],
  }),
  tested({
    slug: 'storage-area', title: 'Challenge: simulate cross-tab storage events', difficulty: 3,
    prompt: [
      'Export `createArea()`, a shared storage area for one origin. It has a `tab()` method that returns a new tab object with `getItem`, `setItem`, `removeItem`, `clear`, and an `onstorage` property (initially `null`) that tests may set to a function.',
      'All tabs share the same data. When a tab **changes** the data, call `onstorage({ key, oldValue, newValue })` on every **other** tab that has a handler, in the order the tabs were created:',
      '- `setItem`: coerce with `String`. `oldValue` is the previous value or `null`. If the value is unchanged, send nothing.',
      '- `removeItem`: `newValue` is `null`. Removing a missing key sends nothing.',
      '- `clear`: one event `{ key: null, oldValue: null, newValue: null }`, only if the area was not already empty.',
      '(Real browsers deliver these events asynchronously; deliver them synchronously here.)',
    ].join('\n\n'),
    fn: 'createArea',
    sol: code`
      export function createArea() {
        const data = new Map();
        const tabs = [];
        const broadcast = (from, key, oldValue, newValue) => {
          for (const t of tabs) if (t !== from && typeof t.onstorage === 'function') t.onstorage({ key, oldValue, newValue });
        };
        return {
          tab() {
            const t = {
              onstorage: null,
              getItem: (k) => (data.has(String(k)) ? data.get(String(k)) : null),
              setItem(k, v) {
                k = String(k); v = String(v);
                const old = data.has(k) ? data.get(k) : null;
                if (old === v) return;
                data.set(k, v);
                broadcast(t, k, old, v);
              },
              removeItem(k) {
                k = String(k);
                if (!data.has(k)) return;
                const old = data.get(k);
                data.delete(k);
                broadcast(t, k, old, null);
              },
              clear() {
                if (data.size === 0) return;
                data.clear();
                broadcast(t, null, null, null);
              },
            };
            tabs.push(t);
            return t;
          },
        };
      }`,
    pre: `const setup = () => { const area = mod.createArea(); const a = area.tab(); const b = area.tab(); const c = area.tab(); const log = []; for (const [name, t] of [['a', a], ['b', b], ['c', c]]) t.onstorage = (e) => log.push([name, e.key, e.oldValue, e.newValue]); return { area, a, b, c, log }; };`,
    tests: [
      ['data is shared between tabs', `const { a, b } = setup(); a.setItem('n', 5); assert.strictEqual(b.getItem('n'), '5'); assert.strictEqual(b.getItem('zz'), null);`],
      ['other tabs get the event, the writer does not', `const { a, log } = setup(); a.setItem('theme', 'dark'); assert.deepStrictEqual(log, [['b', 'theme', null, 'dark'], ['c', 'theme', null, 'dark']]);`],
      ['oldValue is reported and same-value writes are silent', `const { a, b, log } = setup(); a.setItem('t', 'x'); log.length = 0; b.setItem('t', 'y'); b.setItem('t', 'y'); assert.deepStrictEqual(log, [['a', 't', 'x', 'y'], ['c', 't', 'x', 'y']]);`],
      ['removeItem sends newValue null, missing keys are silent', `const { a, c, log } = setup(); a.setItem('k', '1'); log.length = 0; c.removeItem('k'); c.removeItem('k'); assert.deepStrictEqual(log, [['a', 'k', '1', null], ['b', 'k', '1', null]]);`],
      ['clear sends key null once, and nothing when empty', `const { a, b, log } = setup(); b.clear(); assert.deepStrictEqual(log, []); a.setItem('x', '1'); log.length = 0; b.clear(); assert.deepStrictEqual(log, [['a', null, null, null], ['c', null, null, null]]); assert.strictEqual(a.getItem('x'), null);`],
      ['tabs without a handler are skipped', `const area = mod.createArea(); const a = area.tab(); const b = area.tab(); a.setItem('q', '1'); assert.equal(b.getItem('q'), '1');`],
    ],
    hints: ['Keep one `Map` and a list of tabs in the `createArea` closure.', 'Each tab needs a reference to itself so `broadcast` can skip it.', 'Compute `oldValue` before writing, and return early when nothing changes.'],
    why: 'The storage event exists so other tabs can react to changes they did not make, which is why the writer is skipped and why no-op writes are silent. Modeling it shows how to keep tabs in sync: listen for `storage`, check `key`, and treat `key === null` as "everything was cleared".',
    skills: ['event-driven'],
  }),
  drill({
    slug: 'storage-events-for', title: 'Which tabs hear what?',
    prompt: [
      'Export `storageEvents(tabs, ops)`. `tabs` is a list of tab names. Each op is `{ tab, op: "set", key, value }`, `{ tab, op: "remove", key }`, or `{ tab, op: "clear" }` against one shared store (values are strings).',
      'Return every storage event delivered, as `{ to, key, oldValue, newValue }`, in order. For each change, deliver to all tabs except the one that made it, in `tabs` order. Same-value sets, removes of missing keys, and clears of an empty store deliver nothing. A clear delivers `key`, `oldValue`, and `newValue` as `null`.',
    ].join('\n\n'),
    fn: 'storageEvents', params: 'tabs, ops',
    sol: code`
      export function storageEvents(tabs, ops) {
        const data = new Map();
        const out = [];
        const send = (from, key, oldValue, newValue) => {
          for (const to of tabs) if (to !== from) out.push({ to, key, oldValue, newValue });
        };
        for (const o of ops) {
          if (o.op === 'set') {
            const old = data.has(o.key) ? data.get(o.key) : null;
            if (old === o.value) continue;
            data.set(o.key, o.value);
            send(o.tab, o.key, old, o.value);
          } else if (o.op === 'remove') {
            if (!data.has(o.key)) continue;
            const old = data.get(o.key);
            data.delete(o.key);
            send(o.tab, o.key, old, null);
          } else if (o.op === 'clear') {
            if (data.size === 0) continue;
            data.clear();
            send(o.tab, null, null, null);
          }
        }
        return out;
      }`,
    cases: [
      [[['A', 'B'], [{ tab: 'A', op: 'set', key: 'k', value: '1' }]], [{ to: 'B', key: 'k', oldValue: null, newValue: '1' }]],
      [[['A', 'B', 'C'], [{ tab: 'B', op: 'set', key: 'k', value: '1' }, { tab: 'C', op: 'set', key: 'k', value: '1' }, { tab: 'C', op: 'remove', key: 'k' }]],
        [{ to: 'A', key: 'k', oldValue: null, newValue: '1' }, { to: 'C', key: 'k', oldValue: null, newValue: '1' }, { to: 'A', key: 'k', oldValue: '1', newValue: null }, { to: 'B', key: 'k', oldValue: '1', newValue: null }]],
      [[['A', 'B'], [{ tab: 'A', op: 'clear' }, { tab: 'A', op: 'remove', key: 'x' }]], []],
      [[['A', 'B'], [{ tab: 'B', op: 'set', key: 'x', value: 'v' }, { tab: 'B', op: 'clear' }]], [{ to: 'A', key: 'x', oldValue: null, newValue: 'v' }, { to: 'A', key: null, oldValue: null, newValue: null }]],
    ],
    hints: ['Replay the ops against a `Map` and emit events as you go.', "A change fires a storage event in every other tab, never in the tab that made it. Record the old value before each change; a `set` to the same value, or removing a missing key, changes nothing."],
    why: 'Replaying operations against a shared store and fanning each real change out to every other tab is the whole storage-event contract. The silent cases (no-op writes, missing removes, empty clears) matter because handlers often trigger expensive re-renders.',
    skills: ['event-driven'],
    reviewOf: `${C}/persistence-patterns/storage-area`,
  }),
]);

export default module_('storage', 'Browser Storage', [semantics, patterns]);
