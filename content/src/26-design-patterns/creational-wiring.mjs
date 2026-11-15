import { lesson, module_, quiz, outputEx, code } from '../_lib.mjs';
import { cx, ref, suiteEx } from './_h.mjs';

const M = 'creational-wiring';

// ---------- Lesson: factories ----------

const factories = lesson(
  'factories',
  'Factory Functions & Config Defaults',
  `
## Objects made by functions

A **factory** is any function that builds and returns a new object. In JavaScript you rarely need \`class\` plus \`new\` to get that: a plain function can create private state with a closure, merge configuration defaults, and hand back an object whose methods share that state. Factories are the most common creational pattern in web code: \`createStore\`, \`createLogger\`, \`createRouter\` and \`createClient\` are all factories.

\`\`\`js
const DEFAULTS = { retries: 3, timeoutMs: 1000 };

function createClient(options = {}) {
  const config = { ...DEFAULTS, ...options };
  let calls = 0;
  return {
    config,
    request(path) {
      calls += 1;
      return 'GET ' + path + ' (try up to ' + config.retries + ')';
    },
    stats: () => ({ calls }),
  };
}

const a = createClient({ retries: 5 });
const b = createClient();
a.request('/users');
a.stats(); // { calls: 1 }
b.stats(); // { calls: 0 }  each client owns its own counter
\`\`\`

Line by line: \`options = {}\` lets callers omit the argument entirely. The spread \`{ ...DEFAULTS, ...options }\` copies the defaults first and the caller's options second, so the caller wins on any key both define. \`calls\` lives in the factory's scope, so no outside code can reach it except through \`request\` and \`stats\`. Every call to \`createClient\` runs the body again, which creates a fresh \`calls\` variable. That is why \`a\` and \`b\` never share state.

Factories also centralize **choice**. A function like \`createShape(kind, size)\` can look up a constructor-like function in a table and hide which concrete object it builds. Callers depend on the shape of the result, not on how it was made.

### Common mistakes

- **Spreading in the wrong order.** \`{ ...options, ...DEFAULTS }\` silently ignores every option.
- **Explicit \`undefined\` overrides defaults.** \`{ ...DEFAULTS, ...{ retries: undefined } }\` leaves \`retries\` as \`undefined\`. Filter undefined values when that matters.
- **Shallow merges of nested config.** Spreading replaces a nested object wholesale; \`{ db: { port: 1 } }\` wipes out \`db.host\`.
- **Sharing a mutable object between instances.** Returning the same \`DEFAULTS\` object (not a copy) lets one instance corrupt every other.
`,
  [
    quiz({
      slug: 'quiz-spread-order',
      prompt: 'Given `const DEFAULTS = { retries: 3, timeoutMs: 1000 }`, which expression lets a caller override `retries` while keeping the default `timeoutMs`?',
      options: [
        '`{ ...DEFAULTS, ...options }`',
        '`{ ...options, ...DEFAULTS }`',
        '`Object.assign(DEFAULTS, options)`',
        '`options || DEFAULTS`',
      ],
      answer: 0,
      hints: ['When two spreads define the same key, which one wins?'],
      explanation:
        'Later spreads win, so defaults go first and options second. Reversing the order makes the defaults overwrite every option. `Object.assign(DEFAULTS, options)` produces the right values but MUTATES the shared defaults, so the next caller inherits the previous caller\'s settings. `options || DEFAULTS` throws away all defaults the moment any options object is passed.',
    }),
    quiz({
      slug: 'quiz-factory-vs-singleton',
      prompt: 'Why do many codebases export `createCache()` instead of exporting one ready-made `cache` object?',
      options: [
        'Each caller (and each test) gets an independent instance with its own state and configuration',
        'Factories run faster than object literals',
        'A factory makes the cache immutable automatically',
        'Exported objects cannot have methods',
      ],
      answer: 0,
      hints: ['Think about what happens when two tests import the same object.'],
      skills: ['design-patterns', 'closures'],
      explanation:
        'A factory runs its body on every call, so every instance gets fresh private state. A single exported object is shared by everything that imports it, and state leaks between callers and between tests. Speed and immutability have nothing to do with it.',
    }),
    outputEx({
      slug: 'output-independent-counters',
      code: code`
        function createCounter(start = 0) {
          let n = start;
          return { next: () => ++n };
        }
        const a = createCounter();
        const b = createCounter(10);
        a.next();
        a.next();
        console.log(a.next(), b.next());
      `,
      skills: ['closures'],
      hints: ['Each createCounter call creates its own `n`.'],
      explanation:
        'The two counters close over different `n` variables. `a` advances 1, 2, 3 and the third call prints 3; `b` starts at 10 and its first `next()` returns 11. Factories give each instance private state without classes.',
    }),
    outputEx({
      slug: 'output-shallow-defaults',
      difficulty: 2,
      code: code`
        const DEFAULTS = { db: { host: 'localhost', port: 5432 }, debug: false };
        const config = { ...DEFAULTS, ...{ db: { port: 6543 } } };
        console.log(config.db.host, config.db.port, config.debug);
      `,
      hints: ['Spread copies top-level keys only. What does the `db` key hold afterwards?'],
      explanation:
        'Spread merges only the top level. The override\'s `db` object replaces the default `db` object entirely, so `host` is gone (`undefined`) while `port` is 6543. `debug` was never overridden and stays false. Nested config needs a per-key merge.',
    }),
    cx({
      slug: 'create-counter',
      title: 'Counter factory with options',
      fn: 'createCounter',
      sig: 'createCounter(options = {})',
      prompt:
        'Export `createCounter(options)` where options may contain `start` (default 0) and `step` (default 1). Return an object with `next()` (adds step, returns the new value), `value()` (current value), and `reset()` (back to start, returns start). Each counter keeps independent state.',
      solution: code`
        export function createCounter(options = {}) {
          const { start = 0, step = 1 } = options;
          let n = start;
          return {
            next() { n += step; return n; },
            value: () => n,
            reset() { n = start; return n; },
          };
        }
      `,
      tests: [
        ['defaults', 'const c = mod.createCounter(); assert.equal(c.next(), 1); assert.equal(c.next(), 2); assert.equal(c.value(), 2);'],
        ['custom start and step', 'const c = mod.createCounter({ start: 10, step: 5 }); assert.equal(c.next(), 15); assert.equal(c.reset(), 10); assert.equal(c.value(), 10);'],
        ['instances are independent', 'const a = mod.createCounter(); const b = mod.createCounter(); a.next(); a.next(); assert.equal(b.next(), 1); assert.equal(a.value(), 2);'],
      ],
      nudge: "A factory is a function that creates fresh local variables on every call and returns methods that use them.",
      hint: 'Destructure with defaults, keep `n` in a `let`, and return methods that close over it.',
      why: 'Destructuring defaults (`{ start = 0, step = 1 } = options`) is the idiomatic way to give a factory optional configuration. The `let n` lives in the factory call, so every counter has private, independent state that only its methods can touch.',
      skills: ['closures'],
    }),
    cx({
      slug: 'create-logger',
      title: 'Logger factory with an injected sink',
      fn: 'createLogger',
      sig: 'createLogger(prefix, sink)',
      prompt:
        "Export `createLogger(prefix, sink)`. `sink` is an array the logger pushes lines into. Return `{ info(msg), warn(msg), error(msg) }`; each pushes `'[' + prefix + '] LEVEL: ' + msg` where LEVEL is INFO, WARN or ERROR. Example: `createLogger('api', lines).warn('slow')` pushes `'[api] WARN: slow'`.",
      solution: code`
        export function createLogger(prefix, sink) {
          const write = (level) => (msg) => { sink.push('[' + prefix + '] ' + level + ': ' + msg); };
          return { info: write('INFO'), warn: write('WARN'), error: write('ERROR') };
        }
      `,
      tests: [
        ['formats each level', "const lines = []; const log = mod.createLogger('api', lines); log.info('up'); log.warn('slow'); log.error('down'); assert.deepStrictEqual(lines, ['[api] INFO: up', '[api] WARN: slow', '[api] ERROR: down']);"],
        ['two loggers share one sink but keep their prefix', "const lines = []; mod.createLogger('a', lines).info('x'); mod.createLogger('b', lines).info('y'); assert.deepStrictEqual(lines, ['[a] INFO: x', '[b] INFO: y']);"],
        ["writes into the caller's array, empty messages too", "const lines = ['old']; const log = mod.createLogger('db', lines); log.error(''); log.warn('a b'); assert.deepStrictEqual(lines, ['old', '[db] ERROR: ', '[db] WARN: a b']);"],
      ],
      nudge: "The three methods differ only in the LEVEL word; the prefix and the sink come from the factory parameters.",
      hint: 'A tiny helper `write(level)` that returns a function of `msg` avoids three copies of the same code.',
      why: 'Passing the sink in (instead of calling console.log) is the first taste of dependency injection: the test hands over an array and inspects exactly what was written. The `write(level)` helper is a factory inside a factory; each method is a closure over prefix, sink and its level.',
      skills: ['closures', 'dependency-injection'],
    }),
    cx({
      slug: 'with-defaults',
      title: 'Defaults that ignore undefined',
      fn: 'withDefaults',
      sig: 'withDefaults(options = {})',
      prompt:
        "Export `withDefaults(options)` that returns a NEW config object built from `DEFAULTS = { retries: 3, timeoutMs: 1000, baseUrl: '/' }` (define it in your module) overridden by `options`. Keys whose value is `undefined` in options must NOT override the default (but `null`, `0` and `''` do). Keys not in DEFAULTS are kept too. Never mutate DEFAULTS.",
      solution: code`
        const DEFAULTS = { retries: 3, timeoutMs: 1000, baseUrl: '/' };
        export function withDefaults(options = {}) {
          const out = { ...DEFAULTS };
          for (const [key, value] of Object.entries(options)) {
            if (value !== undefined) out[key] = value;
          }
          return out;
        }
      `,
      tests: [
        ['no options', "assert.deepStrictEqual(mod.withDefaults(), { retries: 3, timeoutMs: 1000, baseUrl: '/' });"],
        ['undefined does not override', "assert.deepStrictEqual(mod.withDefaults({ retries: undefined, timeoutMs: 50 }), { retries: 3, timeoutMs: 50, baseUrl: '/' });"],
        ['falsy values do override', "assert.deepStrictEqual(mod.withDefaults({ retries: 0, baseUrl: '' }), { retries: 0, timeoutMs: 1000, baseUrl: '' });"],
        ['extra keys kept, defaults untouched', "assert.deepStrictEqual(mod.withDefaults({ debug: true }), { retries: 3, timeoutMs: 1000, baseUrl: '/', debug: true }); assert.equal(mod.withDefaults().retries, 3);"],
      ],
      nudge: "Start from a copy of DEFAULTS so the shared object is never touched.",
      hint: 'Copy the defaults, then loop over Object.entries(options) and skip values that are strictly undefined.',
      why: 'Plain spread treats an explicit `undefined` as a real value, which bites when callers forward optional parameters (`{ retries: opts.retries }`). Checking `!== undefined` (not truthiness) keeps legitimate falsy settings like 0 retries or an empty base URL. Copying DEFAULTS first guarantees the shared defaults never change.',
    }),
    cx({
      slug: 'merge-config',
      title: 'One-level-deep config merge',
      fn: 'mergeConfig',
      sig: 'mergeConfig(defaults, overrides)',
      prompt:
        'Export `mergeConfig(defaults, overrides)`. Top-level keys merge like spread, except when BOTH sides hold a plain object (not an array, not null): then merge those two objects with spread (override wins). Return a new object; mutate neither input. Example: `mergeConfig({ db: { host: "h", port: 1 } }, { db: { port: 2 } })` gives `{ db: { host: "h", port: 2 } }`.',
      solution: code`
        const isPlain = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
        export function mergeConfig(defaults, overrides) {
          const out = { ...defaults };
          for (const [key, value] of Object.entries(overrides)) {
            out[key] = isPlain(value) && isPlain(defaults[key]) ? { ...defaults[key], ...value } : value;
          }
          return out;
        }
      `,
      tests: [
        ['nested objects merge', "assert.deepStrictEqual(mod.mergeConfig({ db: { host: 'h', port: 1 }, debug: false }, { db: { port: 2 } }), { db: { host: 'h', port: 2 }, debug: false });"],
        ['arrays replace, not merge', "assert.deepStrictEqual(mod.mergeConfig({ tags: ['a', 'b'] }, { tags: ['c'] }), { tags: ['c'] });"],
        ['null replaces an object', "assert.deepStrictEqual(mod.mergeConfig({ db: { port: 1 } }, { db: null }), { db: null });"],
        ['inputs untouched', "const d = { db: { port: 1 } }; const o = { db: { host: 'x' } }; mod.mergeConfig(d, o); assert.deepStrictEqual(d, { db: { port: 1 } }); assert.deepStrictEqual(o, { db: { host: 'x' } });"],
      ],
      hint: 'Write an `isPlain(v)` check (object, not null, not array). Merge only when both sides pass it.',
      why: 'This fixes the shallow-merge pitfall from the lesson for the common one-level case (database, server and logging sections). The guard matters: arrays and null are objects to `typeof`, and merging them key by key produces nonsense, so they replace the default instead.',
      skills: ['immutability'],
    }),
    cx({
      slug: 'create-shape',
      title: 'Factory that chooses the product',
      fn: 'createShape',
      sig: 'createShape(kind, size)',
      prompt:
        "Export `createShape(kind, size)`. Use a lookup table, not a chain of ifs. Supported kinds: `'square'` (area = size * size, perimeter = 4 * size) and `'circle'` (size is the radius; area = Math.PI * size * size, perimeter = 2 * Math.PI * size). Return `{ kind, area, perimeter }` with both numbers rounded to 2 decimals (`Math.round(x * 100) / 100`). Unknown kinds throw an Error with message `'unknown shape: ' + kind`.",
      solution: code`
        const round2 = (x) => Math.round(x * 100) / 100;
        const BUILDERS = {
          square: (s) => ({ area: s * s, perimeter: 4 * s }),
          circle: (r) => ({ area: Math.PI * r * r, perimeter: 2 * Math.PI * r }),
        };
        export function createShape(kind, size) {
          const build = Object.hasOwn(BUILDERS, kind) ? BUILDERS[kind] : null;
          if (!build) throw new Error('unknown shape: ' + kind);
          const { area, perimeter } = build(size);
          return { kind, area: round2(area), perimeter: round2(perimeter) };
        }
      `,
      tests: [
        ['square', "assert.deepStrictEqual(mod.createShape('square', 3), { kind: 'square', area: 9, perimeter: 12 });"],
        ['circle', "assert.deepStrictEqual(mod.createShape('circle', 1), { kind: 'circle', area: 3.14, perimeter: 6.28 });"],
        ['unknown kind throws', "assert.throws(() => mod.createShape('hexagon', 2), { message: 'unknown shape: hexagon' });"],
        ['inherited names are not kinds', "assert.throws(() => mod.createShape('toString', 2), { message: 'unknown shape: toString' });"],
      ],
      hints: ['Store one builder function per kind in an object.', "Use Object.hasOwn so 'toString' does not resolve to Object.prototype.toString."],
      why: 'The table is the factory\'s "menu": adding a triangle means adding one entry, not editing a branch. Callers only depend on the `{ kind, area, perimeter }` shape. The `Object.hasOwn` check closes a classic lookup-table hole, where inherited properties like `toString` would otherwise be treated as valid kinds.',
      skills: ['design-patterns'],
    }),
    cx({
      slug: 'create-id-generator',
      title: 'Prefixed id generator',
      fn: 'createIdGenerator',
      sig: 'createIdGenerator(prefix, width = 0)',
      prompt:
        "Export `createIdGenerator(prefix, width = 0)` returning a function that yields `prefix + '-' + n` for n = 1, 2, 3... with n left-padded with zeros to `width` digits. Example: `createIdGenerator('ord', 3)` yields 'ord-001', 'ord-002'. Generators are independent.",
      solution: code`
        export function createIdGenerator(prefix, width = 0) {
          let n = 0;
          return () => {
            n += 1;
            return prefix + '-' + String(n).padStart(width, '0');
          };
        }
      `,
      tests: [
        ['sequential ids', "const next = mod.createIdGenerator('u'); assert.equal(next(), 'u-1'); assert.equal(next(), 'u-2');"],
        ['padding', "const next = mod.createIdGenerator('ord', 3); assert.equal(next(), 'ord-001'); next(); assert.equal(next(), 'ord-003');"],
        ['independent generators', "const a = mod.createIdGenerator('a'); const b = mod.createIdGenerator('b'); a(); a(); assert.equal(b(), 'b-1');"],
      ],
      nudge: "The counter must live inside createIdGenerator, not at module level, so each generator starts at 1.",
      hint: "Keep a counter in the factory scope; String(n).padStart(width, '0') does the padding.",
      why: 'An id generator is a tiny factory whose product is a stateful function. Because tests can create a fresh generator, ids are predictable ("ord-001") instead of random, which is exactly what later DI exercises inject into services.',
    }),
    cx({
      slug: 'create-stack-ts',
      title: 'Typed stack factory (TS)',
      language: 'ts',
      fn: 'createStack',
      sig: 'createStack<T>(initial: T[] = [])',
      prompt:
        'Export a generic factory `createStack<T>(initial: T[] = [])` returning `{ push(item: T): number, pop(): T | undefined, peek(): T | undefined, size(): number, toArray(): T[] }`. `push` returns the new size, `toArray` returns a copy (bottom first), and the factory must copy `initial` so later changes to the caller\'s array do not leak in.',
      solution: code`
        export function createStack<T>(initial: T[] = []) {
          const items: T[] = [...initial];
          return {
            push(item: T): number { items.push(item); return items.length; },
            pop(): T | undefined { return items.pop(); },
            peek(): T | undefined { return items[items.length - 1]; },
            size: (): number => items.length,
            toArray: (): T[] => [...items],
          };
        }
      `,
      tests: [
        ['push, peek, pop', "const s = mod.createStack(); assert.equal(s.push('a'), 1); assert.equal(s.push('b'), 2); assert.equal(s.peek(), 'b'); assert.equal(s.pop(), 'b'); assert.equal(s.size(), 1);"],
        ['empty stack', 'const s = mod.createStack(); assert.equal(s.pop(), undefined); assert.equal(s.peek(), undefined); assert.equal(s.size(), 0);'],
        ['initial is copied, toArray is a copy', 'const init = [1, 2]; const s = mod.createStack(init); init.push(99); assert.deepStrictEqual(s.toArray(), [1, 2]); s.toArray().push(5); assert.equal(s.size(), 2);'],
      ],
      nudge: "The array is private state inside the factory; callers only ever see copies of it.",
      hint: 'Copy `initial` into a private array with spread, and return spread copies from toArray.',
      why: 'The type parameter ties every method together: whatever T you push is what pop and peek return. At runtime the important part is defensive copying in both directions, so neither the caller\'s initial array nor the array handed out by toArray can reach the private state.',
      skills: ['closures', 'immutability'],
    }),
    cx({
      slug: 'plugin-registry-challenge',
      title: 'Challenge: a plugin registry factory',
      difficulty: 3,
      fn: 'createRegistry',
      sig: 'createRegistry()',
      prompt: code`
        Export \`createRegistry()\` returning an object with:
        - \`register(name, factory, defaults = {})\`: stores a factory function with its default options. Registering a name twice throws an Error \`'already registered: ' + name\`.
        - \`create(name, options = {})\`: calls \`factory({ ...defaults, ...options })\` and returns the result. Unknown names throw \`'unknown plugin: ' + name\`.
        - \`list()\`: registered names, sorted alphabetically.
        - \`has(name)\`: boolean.
        Registries are independent of each other. The defaults object the caller passed must not be mutated by create.
      `,
      solution: code`
        export function createRegistry() {
          const entries = new Map();
          return {
            register(name, factory, defaults = {}) {
              if (entries.has(name)) throw new Error('already registered: ' + name);
              entries.set(name, { factory, defaults });
            },
            create(name, options = {}) {
              const entry = entries.get(name);
              if (!entry) throw new Error('unknown plugin: ' + name);
              return entry.factory({ ...entry.defaults, ...options });
            },
            list: () => [...entries.keys()].sort(),
            has: (name) => entries.has(name),
          };
        }
      `,
      tests: [
        ['register and create with merged options', "const r = mod.createRegistry(); r.register('cache', (o) => ({ type: 'cache', ttl: o.ttl, max: o.max }), { ttl: 60, max: 100 }); assert.deepStrictEqual(r.create('cache', { max: 5 }), { type: 'cache', ttl: 60, max: 5 });"],
        ['duplicate registration throws', "const r = mod.createRegistry(); r.register('a', () => 1); assert.throws(() => r.register('a', () => 2), { message: 'already registered: a' });"],
        ['unknown plugin throws', "const r = mod.createRegistry(); assert.throws(() => r.create('nope'), { message: 'unknown plugin: nope' });"],
        ['list is sorted, has works', "const r = mod.createRegistry(); r.register('zeta', () => 0); r.register('alpha', () => 0); assert.deepStrictEqual(r.list(), ['alpha', 'zeta']); assert.equal(r.has('zeta'), true); assert.equal(r.has('beta'), false);"],
        ['registries are independent', "const a = mod.createRegistry(); const b = mod.createRegistry(); a.register('x', () => 1); assert.equal(b.has('x'), false); b.register('x', () => 2); assert.equal(b.create('x'), 2);"],
        ['defaults are not mutated', "const r = mod.createRegistry(); const d = { level: 1 }; r.register('p', (o) => { o.level = 99; return o.level; }, d); assert.equal(r.create('p'), 99); assert.deepStrictEqual(d, { level: 1 });"],
        ['factory runs on every create', "const r = mod.createRegistry(); r.register('obj', () => ({})); assert.notStrictEqual(r.create('obj'), r.create('obj'));"],
      ],
      hints: [
        'Keep a private Map from name to { factory, defaults } inside createRegistry.',
        'create merges with a fresh spread every time, which also protects the stored defaults.',
        "list() is [...map.keys()].sort().",
      ],
      explanation:
        'A registry is a factory of factories: it decouples "which implementations exist" from "who creates them", which is how plugin systems, storage drivers and payment providers are wired. The fresh `{ ...defaults, ...options }` on every create both applies option precedence and shields the stored defaults from a plugin that mutates its options. Because the Map lives inside createRegistry, two registries (for example, two tests) never see each other\'s plugins.',
      skills: ['design-patterns', 'closures'],
    }),
    cx({
      slug: 'formatter-factory',
      title: 'Formatter factory with per-type defaults',
      reviewOf: ref(M, 'factories', 'plugin-registry-challenge'),
      fn: 'createFormatter',
      sig: 'createFormatter(type, options = {})',
      prompt: code`
        Export \`createFormatter(type, options = {})\` returning a function of a number. Types and their default options:
        - \`'currency'\`, defaults \`{ symbol: '$', decimals: 2 }\`: \`symbol + n.toFixed(decimals)\`
        - \`'percent'\`, defaults \`{ decimals: 0 }\`: \`(n * 100).toFixed(decimals) + '%'\`
        - \`'units'\`, defaults \`{ unit: 'kg', decimals: 1 }\`: \`n.toFixed(decimals) + ' ' + unit\`
        Caller options override the defaults. Unknown types throw an Error \`'unknown format: ' + type\`. Use a table, not if/else.
      `,
      solution: code`
        const FORMATS = {
          currency: { defaults: { symbol: '$', decimals: 2 }, make: (o) => (n) => o.symbol + n.toFixed(o.decimals) },
          percent: { defaults: { decimals: 0 }, make: (o) => (n) => (n * 100).toFixed(o.decimals) + '%' },
          units: { defaults: { unit: 'kg', decimals: 1 }, make: (o) => (n) => n.toFixed(o.decimals) + ' ' + o.unit },
        };
        export function createFormatter(type, options = {}) {
          if (!Object.hasOwn(FORMATS, type)) throw new Error('unknown format: ' + type);
          const { defaults, make } = FORMATS[type];
          return make({ ...defaults, ...options });
        }
      `,
      tests: [
        ['currency defaults and override', "assert.equal(mod.createFormatter('currency')(3.5), '$3.50'); assert.equal(mod.createFormatter('currency', { symbol: 'EUR ', decimals: 0 })(3.5), 'EUR 4');"],
        ['percent', "assert.equal(mod.createFormatter('percent')(0.256), '26%'); assert.equal(mod.createFormatter('percent', { decimals: 1 })(0.256), '25.6%');"],
        ['units', "assert.equal(mod.createFormatter('units')(2), '2.0 kg'); assert.equal(mod.createFormatter('units', { unit: 'lb' })(2), '2.0 lb');"],
        ['unknown type', "assert.throws(() => mod.createFormatter('date'), { message: 'unknown format: date' });"],
        ['formatter is reusable', "const f = mod.createFormatter('currency'); assert.deepStrictEqual([1, 2].map(f), ['$1.00', '$2.00']);"],
      ],
      hints: ['Each table entry can hold its defaults plus a `make(options)` function that returns the formatter.', 'Merge with `{ ...defaults, ...options }` before calling make.'],
      why: 'This replays the registry idea in a fixed, closed form: the table plays the registry, each entry pairs a factory with its defaults, and the merge applies caller precedence. The product here is a configured function rather than an object, which shows factories are not limited to objects.',
      skills: ['design-patterns', 'higher-order-functions'],
    }),
  ]
);

// ---------- Lesson: dependency-injection ----------

const di = lesson(
  'dependency-injection',
  'Dependency Injection via Parameters',
  `
## Pass in what you use

**Dependency injection (DI)** sounds like a framework feature, but in JavaScript it is just a habit: a function receives the collaborators it needs (a repository, a clock, a logger, a random source) as parameters instead of reaching for globals or importing singletons. No container or decorators are needed.

Compare two versions of the same service:

\`\`\`js
// Hard-wired: impossible to test deterministically
import { db } from './db.js';
export function register(name) {
  const user = { name, createdAt: Date.now() };
  db.users.push(user);
  return user;
}

// Injected: every collaborator is a parameter
export function createUserService({ repo, clock, logger }) {
  return {
    register(name) {
      const user = repo.save({ name, createdAt: clock() });
      logger.info('registered ' + name);
      return user;
    },
  };
}
\`\`\`

Walk through the second version. \`createUserService\` is a factory whose parameters are its **dependencies**. \`register\` asks \`clock()\` for the time instead of calling \`Date.now()\`, so a test can pass \`() => 1700000000000\` and assert an exact \`createdAt\`. \`repo\` can be an in-memory fake with a \`save\` method, and \`logger\` can push into an array. Production code wires the real implementations once, at startup, in a "composition root". The service never knows the difference.

### Why module singletons hurt tests

A module-level \`const db = new Map()\` is created once per process and shared by every importer. Test A inserts a row and test B sees it. Order-dependent failures appear, and you start writing \`resetDb()\` helpers that production never needs. A factory that receives its store as a parameter gives each test a clean instance for free.

### Common mistakes

- **Injecting too much.** Pass what the function uses, not a giant \`context\` object; narrow dependencies make the contract readable.
- **Calling the dependency at wiring time.** Inject the clock function \`clock\`, not its value \`clock()\`, or every call sees the same timestamp.
- **Defaulting to a real global.** \`clock = Date.now\` as a default is convenient but silently makes forgotten injections non-deterministic.
`,
  [
    quiz({
      slug: 'quiz-singleton-tests',
      prompt: 'A module exports `const sessions = new Map()` and functions that read and write it. Why do tests of those functions become flaky?',
      options: [
        'Every test in the process shares the same Map, so data written by one test leaks into the next',
        'Maps cannot be used in test files',
        'The Map is garbage-collected between tests',
        'Module exports are frozen, so writes fail',
      ],
      answer: 0,
      hints: ['How many times is a module evaluated per process?'],
      skills: ['dependency-injection'],
      explanation:
        'An ES module is evaluated once per process, so its top-level Map is a singleton shared by every importer, including every test. Results start depending on test order. Creating the store inside a factory, or passing it in, gives each test its own instance.',
    }),
    quiz({
      slug: 'quiz-inject-clock',
      prompt: 'Which signature makes `isExpired` easiest to test deterministically?',
      options: [
        '`isExpired(session, now)`, with the caller passing the current time',
        '`isExpired(session)`, calling `Date.now()` inside',
        '`isExpired(session)`, reading a global `CURRENT_TIME` variable that tests set',
        '`isExpired()`, reading the session from a module-level variable',
      ],
      answer: 0,
      hints: ['Which version lets a test choose what now means?'],
      explanation:
        'When time is an argument (or an injected clock), a test can pin it to any instant and check the boundary exactly. Calling Date.now() inside makes the result depend on when the test runs, and globals reintroduce shared state.',
    }),
    outputEx({
      slug: 'output-singleton-leak',
      code: code`
        // a "module" with a singleton store
        const store = [];
        function addItem(item) { store.push(item); return store.length; }

        // "test 1"
        console.log('test 1 count:', addItem('apple'));
        // "test 2" expects a fresh store
        console.log('test 2 count:', addItem('pear'));
      `,
      hints: ['Is `store` recreated between the two calls?'],
      explanation:
        'The store is created once, so the second "test" sees the first test\'s apple and reports 2 instead of 1. In a real suite this produces order-dependent failures. A `createStore()` factory or an injected store fixes it.',
    }),
    outputEx({
      slug: 'output-fake-clock',
      difficulty: 2,
      code: code`
        function createStamper(clock) {
          return (label) => label + '@' + clock();
        }
        let t = 1000;
        const fakeClock = () => (t += 500);
        const stamp = createStamper(fakeClock);
        console.log(stamp('a'));
        console.log(stamp('b'));
        const frozen = createStamper(() => 42);
        console.log(frozen('c'), frozen('d'));
      `,
      skills: ['dependency-injection', 'closures'],
      hints: ['fakeClock adds 500 BEFORE returning. The frozen clock always returns 42.'],
      explanation:
        'Each call to `fakeClock` advances `t` by 500 and returns it, giving a@1500 then b@2000. The second stamper gets a constant clock, so both labels carry 42. Because the stamper calls whatever clock it was given, tests decide what "now" means.',
    }),
    cx({
      slug: 'greeting-clock',
      title: 'Greeting with an injected clock',
      fn: 'greeting',
      sig: 'greeting(name, clock)',
      prompt:
        "Export `greeting(name, clock)`. `clock()` returns epoch milliseconds. Using the UTC hour (`new Date(clock()).getUTCHours()`), return `'Good morning, ' + name` for hours 5-11, `'Good afternoon, '` for 12-17, and `'Good evening, '` otherwise. Never call Date.now.",
      solution: code`
        export function greeting(name, clock) {
          const hour = new Date(clock()).getUTCHours();
          const part = hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'afternoon' : 'evening';
          return 'Good ' + part + ', ' + name;
        }
      `,
      tests: [
        ['morning at 05:00 UTC', "assert.equal(mod.greeting('Ada', () => Date.UTC(2024, 0, 1, 5, 0)), 'Good morning, Ada');"],
        ['afternoon boundary at 12:00', "assert.equal(mod.greeting('Ada', () => Date.UTC(2024, 0, 1, 12, 0)), 'Good afternoon, Ada');"],
        ['evening at 18:00 and at 04:59', "assert.equal(mod.greeting('Bo', () => Date.UTC(2024, 0, 1, 18, 0)), 'Good evening, Bo'); assert.equal(mod.greeting('Bo', () => Date.UTC(2024, 0, 1, 4, 59)), 'Good evening, Bo');"],
        ['11:59 is still morning', "assert.equal(mod.greeting('Cy', () => Date.UTC(2024, 0, 1, 11, 59)), 'Good morning, Cy');"],
      ],
      nudge: "Turn the clock reading into an hour first; then there are three ranges: 5-11, 12-17 and everything else.",
      hint: 'Read the hour from `new Date(clock())` with getUTCHours, then compare against the boundaries.',
      why: 'With the clock injected, every boundary (04:59, 05:00, 11:59, 12:00, 18:00) can be tested in milliseconds instead of waiting for the right time of day. Using UTC getters keeps the result independent of the machine\'s time zone.',
    }),
    cx({
      slug: 'user-service',
      title: 'User service with a fake repository',
      fn: 'createUserService',
      sig: 'createUserService({ repo, clock })',
      prompt: code`
        Export \`createUserService({ repo, clock })\`. \`repo\` has \`findByEmail(email)\` (returns a user or null) and \`save(user)\` (returns the saved user, with an \`id\` added).
        Return \`{ register(email, name) }\`:
        - trim and lowercase the email; if it is empty or has no '@', throw an Error \`'invalid email'\`
        - if \`repo.findByEmail(email)\` finds a user, throw an Error \`'email taken'\`
        - otherwise return \`repo.save({ email, name, createdAt: clock() })\`
      `,
      solution: code`
        export function createUserService({ repo, clock }) {
          return {
            register(email, name) {
              const normalized = String(email).trim().toLowerCase();
              if (!normalized || !normalized.includes('@')) throw new Error('invalid email');
              if (repo.findByEmail(normalized)) throw new Error('email taken');
              return repo.save({ email: normalized, name, createdAt: clock() });
            },
          };
        }
      `,
      tests: [
        ['saves a normalized user with the clock time', "const saved = []; const repo = { findByEmail: () => null, save: (u) => { saved.push(u); return { id: 1, ...u }; } }; const svc = mod.createUserService({ repo, clock: () => 123 }); assert.deepStrictEqual(svc.register('  Ada@Example.COM ', 'Ada'), { id: 1, email: 'ada@example.com', name: 'Ada', createdAt: 123 }); assert.equal(saved.length, 1);"],
        ['duplicate email', "const repo = { findByEmail: (e) => (e === 'ada@x.io' ? { id: 9 } : null), save: () => { throw new Error('save must not be called'); } }; const svc = mod.createUserService({ repo, clock: () => 0 }); assert.throws(() => svc.register('ADA@x.io', 'A'), { message: 'email taken' });"],
        ['invalid email checked before the repo', "let looked = false; const repo = { findByEmail: () => { looked = true; return null; }, save: (u) => u }; const svc = mod.createUserService({ repo, clock: () => 0 }); assert.throws(() => svc.register('   ', 'A'), { message: 'invalid email' }); assert.throws(() => svc.register('nope', 'A'), { message: 'invalid email' }); assert.equal(looked, false);"],
      ],
      hints: ['Normalize first, validate, then ask the repo.', 'The test fakes are plain objects; call exactly the methods the prompt names.'],
      why: 'The tests never touch a database: each one builds a two-method fake that returns exactly what the scenario needs and records what was called. That is the payoff of injection: business rules (normalize, validate, uniqueness) are tested in isolation and in microseconds, and the "save must not be called" fake proves the guard short-circuits.',
      skills: ['dependency-injection', 'error-handling'],
    }),
    cx({
      slug: 'session-checker',
      title: 'Session validity with injected time and TTL',
      fn: 'createSessionChecker',
      sig: 'createSessionChecker({ clock, ttlMs })',
      prompt:
        'Export `createSessionChecker({ clock, ttlMs })` returning `{ isValid(session), remainingMs(session) }`. A session is `{ startedAt, revoked }`. It is valid while `clock() - startedAt < ttlMs` and it is not revoked. `remainingMs` returns `max(0, startedAt + ttlMs - clock())`, or 0 for revoked sessions. Read the clock on every call, never once at creation.',
      solution: code`
        export function createSessionChecker({ clock, ttlMs }) {
          const remainingMs = (s) => (s.revoked ? 0 : Math.max(0, s.startedAt + ttlMs - clock()));
          return { isValid: (s) => remainingMs(s) > 0, remainingMs };
        }
      `,
      tests: [
        ['valid inside the window', 'const c = mod.createSessionChecker({ clock: () => 1500, ttlMs: 1000 }); assert.equal(c.isValid({ startedAt: 1000 }), true); assert.equal(c.remainingMs({ startedAt: 1000 }), 500);'],
        ['expires exactly at the TTL', 'const c = mod.createSessionChecker({ clock: () => 2000, ttlMs: 1000 }); assert.equal(c.isValid({ startedAt: 1000 }), false); assert.equal(c.remainingMs({ startedAt: 1000 }), 0);'],
        ['revoked sessions are invalid', 'const c = mod.createSessionChecker({ clock: () => 1000, ttlMs: 1000 }); assert.equal(c.isValid({ startedAt: 1000, revoked: true }), false); assert.equal(c.remainingMs({ startedAt: 1000, revoked: true }), 0);'],
        ['reads the clock on every call', 'let now = 0; const c = mod.createSessionChecker({ clock: () => now, ttlMs: 100 }); const s = { startedAt: 0 }; assert.equal(c.isValid(s), true); now = 100; assert.equal(c.isValid(s), false);'],
      ],
      nudge: "Every method must call clock() itself, so a later clock value changes the answer.",
      hint: 'Implement remainingMs first; isValid is just "remaining > 0".',
      why: 'Deriving isValid from remainingMs guarantees the two never disagree at the boundary. The last test is the important DI lesson: a checker that captured `clock()` once at construction would freeze time, so the clock function itself is injected and called per request.',
      skills: ['dependency-injection', 'closures'],
    }),
    cx({
      slug: 'token-generator',
      title: 'Token generator with an injected random source',
      fn: 'createTokenGenerator',
      sig: 'createTokenGenerator({ random, length = 8 })',
      prompt:
        "Export `createTokenGenerator({ random, length = 8 })`. `random()` returns a number in [0, 1). Return a function producing a token of `length` characters, each chosen as `ALPHABET[Math.floor(random() * ALPHABET.length)]` with `ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'`. Call random exactly once per character.",
      solution: code`
        const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
        export function createTokenGenerator({ random, length = 8 }) {
          return () => {
            let out = '';
            for (let i = 0; i < length; i++) out += ALPHABET[Math.floor(random() * ALPHABET.length)];
            return out;
          };
        }
      `,
      tests: [
        ['constant random source', "const gen = mod.createTokenGenerator({ random: () => 0 }); assert.equal(gen(), 'aaaaaaaa');"],
        ['sequence and custom length', "const seq = [0, 0.5, 0.999, 0.75]; let i = 0; const gen = mod.createTokenGenerator({ random: () => seq[i++ % seq.length], length: 4 }); assert.equal(gen(), 'as91');"],
        ['one random call per character', 'let calls = 0; const gen = mod.createTokenGenerator({ random: () => { calls++; return 0.1; }, length: 6 }); gen(); gen(); assert.equal(calls, 12);'],
      ],
      nudge: "Each character needs exactly one fresh random() value; nothing else is random.",
      hint: 'Loop `length` times, mapping each random() value to an index with Math.floor(r * 36).',
      why: 'Randomness is a dependency just like time. Injecting `random` lets tests feed exact sequences and assert exact tokens, while production passes a cryptographically secure source. The "one call per character" test pins the contract so a refactor cannot silently change how entropy is consumed.',
      skills: ['dependency-injection'],
    }),
    cx({
      slug: 'cart-factory',
      title: 'Refactor a singleton cart into a factory',
      fn: 'createCart',
      sig: 'createCart(prices)',
      prompt: code`
        A legacy module kept its cart in a module-level array, so every test shared one cart. Replace it with \`createCart(prices)\` where \`prices\` maps sku to unit price in cents.
        Return \`{ add(sku, qty = 1), remove(sku), items(), totalCents() }\`:
        - \`add\` throws an Error \`'unknown sku: ' + sku\` if the sku has no price, otherwise increases that sku's quantity
        - \`remove\` deletes the line
        - \`items()\` returns a fresh array of \`{ sku, qty }\` in insertion order
        - \`totalCents()\` sums price * qty
      `,
      solution: code`
        export function createCart(prices) {
          const lines = new Map();
          return {
            add(sku, qty = 1) {
              if (!Object.hasOwn(prices, sku)) throw new Error('unknown sku: ' + sku);
              lines.set(sku, (lines.get(sku) ?? 0) + qty);
            },
            remove(sku) { lines.delete(sku); },
            items: () => [...lines].map(([sku, qty]) => ({ sku, qty })),
            totalCents: () => [...lines].reduce((sum, [sku, qty]) => sum + prices[sku] * qty, 0),
          };
        }
      `,
      tests: [
        ['adds and totals', "const c = mod.createCart({ tea: 450, mug: 1200 }); c.add('tea', 2); c.add('mug'); c.add('tea'); assert.deepStrictEqual(c.items(), [{ sku: 'tea', qty: 3 }, { sku: 'mug', qty: 1 }]); assert.equal(c.totalCents(), 2550);"],
        ['remove and unknown sku', "const c = mod.createCart({ tea: 450 }); c.add('tea'); c.remove('tea'); assert.equal(c.totalCents(), 0); assert.throws(() => c.add('cake'), { message: 'unknown sku: cake' });"],
        ['carts are independent', "const prices = { tea: 450 }; const a = mod.createCart(prices); const b = mod.createCart(prices); a.add('tea', 5); assert.deepStrictEqual(b.items(), []); assert.equal(b.totalCents(), 0);"],
        ['items() is a copy', "const c = mod.createCart({ tea: 450 }); c.add('tea'); c.items()[0].qty = 100; c.items().push({ sku: 'x', qty: 1 }); assert.equal(c.totalCents(), 450);"],
      ],
      nudge: "All cart state (the quantities) must be created inside createCart, so two carts never share it.",
      hint: 'A Map from sku to qty keeps insertion order. Build fresh objects in items().',
      why: 'Moving the state from module scope into the factory is the smallest refactor that makes the code testable: every test calls createCart and gets a clean cart. Injecting the price table also removes a hidden dependency on a global catalog.',
    }),
    cx({
      slug: 'greeter-ts',
      title: 'Typed dependencies (TS)',
      language: 'ts',
      fn: 'createGreeter',
      sig: 'createGreeter(deps: { clock: Clock; logger: Logger })',
      starter:
        'export interface Clock { now(): number }\nexport interface Logger { info(msg: string): void }\n\nexport function createGreeter(deps: { clock: Clock; logger: Logger }) {\n  // your code here\n}\n',
      prompt:
        "Declare `interface Clock { now(): number }` and `interface Logger { info(msg: string): void }`. Export `createGreeter(deps: { clock: Clock; logger: Logger })` returning `{ greet(name: string): string }`. `greet` returns `'Hello, ' + name` and logs `'greeted ' + name + ' at ' + deps.clock.now()`. It also counts calls: `count(): number`.",
      solution: code`
        export interface Clock { now(): number }
        export interface Logger { info(msg: string): void }

        export function createGreeter(deps: { clock: Clock; logger: Logger }) {
          let calls = 0;
          return {
            greet(name: string): string {
              calls += 1;
              deps.logger.info('greeted ' + name + ' at ' + deps.clock.now());
              return 'Hello, ' + name;
            },
            count: (): number => calls,
          };
        }
      `,
      tests: [
        ['greets and logs with the clock', "const lines = []; const g = mod.createGreeter({ clock: { now: () => 77 }, logger: { info: (m) => lines.push(m) } }); assert.equal(g.greet('Ada'), 'Hello, Ada'); assert.deepStrictEqual(lines, ['greeted Ada at 77']);"],
        ['clock read per call, count tracked', "let t = 0; const lines = []; const g = mod.createGreeter({ clock: { now: () => ++t }, logger: { info: (m) => lines.push(m) } }); g.greet('a'); g.greet('b'); assert.deepStrictEqual(lines, ['greeted a at 1', 'greeted b at 2']); assert.equal(g.count(), 2);"],
        ["each greeter has its own count", "const deps = { clock: { now: () => 5 }, logger: { info: () => {} } }; const a = mod.createGreeter(deps); const b = mod.createGreeter(deps); assert.equal(a.count(), 0); a.greet('x'); a.greet('y'); assert.equal(a.count(), 2); assert.equal(b.count(), 0); assert.equal(b.greet(''), 'Hello, ');"],
      ],
      nudge: "Keep a call counter in the factory scope next to the injected deps.",
      hint: 'Interfaces describe the dependencies; the body only calls `deps.clock.now()` and `deps.logger.info(...)`.',
      why: 'In TypeScript the interfaces become the explicit contract of the dependency: any object with a matching `now()` satisfies Clock, so a test fake needs no special base class. Structural typing is what makes parameter-based DI so lightweight in TS.',
    }),
    suiteEx({
      slug: 'tw-overdue',
      title: 'Write the tests: overdue tasks with an injected clock',
      skills: ['testing', 'dependency-injection'],
      contract:
        'Candidate signature: isOverdue(task, clock). `task` is `{ dueAt, done }` (dueAt in epoch ms, done boolean); `clock()` returns the current epoch ms. Returns true exactly when the task is not done AND clock() is strictly greater than dueAt. A task due exactly now is not overdue yet.',
      solution: code`
        import assert from 'node:assert/strict';
        export function verify(candidate) {
          const at = (t) => () => t;
          assert.equal(candidate({ dueAt: 100, done: false }, at(101)), true);
          assert.equal(candidate({ dueAt: 100, done: false }, at(100)), false);
          assert.equal(candidate({ dueAt: 100, done: false }, at(50)), false);
          assert.equal(candidate({ dueAt: 100, done: true }, at(500)), false);
        }
      `,
      candidates: [
        ['accepts the straightforward implementation', '(task, clock) => !task.done && clock() > task.dueAt', true],
        ['accepts an implementation that reads the clock first', '(task, clock) => { const now = clock(); if (task.done) return false; return now - task.dueAt > 0; }', true],
        ['detects >= at the boundary', '(task, clock) => !task.done && clock() >= task.dueAt', false],
        ['detects ignoring the done flag', '(task, clock) => clock() > task.dueAt', false],
        ['detects reversed comparison', '(task, clock) => !task.done && clock() < task.dueAt', false],
        ['detects an implementation that ignores the injected clock', '(task, clock) => !task.done && 1700000000000 > task.dueAt', false],
      ],
      hints: [
        'Make a tiny helper that builds a fixed clock: `const at = (t) => () => t;`.',
        'Probe one millisecond after, exactly at, and before the due time.',
        'A done task far past its due date must still be false.',
      ],
      explanation:
        'Because the clock is injected, the suite can place "now" at the exact boundary that separates > from >=, which a real clock could never do reliably. The done-but-late case catches the implementation that forgets the flag, and the before-due case catches both the reversed comparison and the one that hard-codes a timestamp instead of calling clock().',
    }),
    cx({
      slug: 'checkout-challenge',
      title: 'Challenge: checkout service with four injected collaborators',
      difficulty: 3,
      fn: 'createCheckout',
      sig: 'createCheckout({ carts, orders, payments, clock, logger })',
      prompt: code`
        Export \`createCheckout({ carts, orders, payments, clock, logger })\` returning \`{ placeOrder(cartId) }\`. Collaborators:
        - \`carts.get(cartId)\` returns \`{ items: [{ sku, priceCents, qty }] }\` or null
        - \`payments.charge(amountCents)\` returns \`{ chargeId }\` or THROWS on decline
        - \`orders.save(order)\` stores an order
        - \`logger.info(msg)\` / \`logger.error(msg)\`
        Rules for \`placeOrder(cartId)\`:
        1. Missing cart: throw an Error \`'cart not found'\`. Cart with no items: throw \`'empty cart'\`. Neither case charges anything.
        2. Compute total = sum of priceCents * qty and call \`payments.charge(total)\`.
        3. If charge throws: call \`logger.error('payment failed for ' + cartId + ': ' + err.message)\`, save NOTHING, and return \`{ ok: false, error: 'payment failed' }\`.
        4. On success: build \`{ id: 'o-' + n, cartId, totalCents, chargeId, placedAt: clock() }\` where n counts successful orders from 1 for this checkout instance, save it, log \`'order ' + id + ' placed'\` with logger.info, and return \`{ ok: true, order }\`.
      `,
      solution: code`
        export function createCheckout({ carts, orders, payments, clock, logger }) {
          let placed = 0;
          return {
            placeOrder(cartId) {
              const cart = carts.get(cartId);
              if (!cart) throw new Error('cart not found');
              if (!cart.items.length) throw new Error('empty cart');
              const totalCents = cart.items.reduce((sum, i) => sum + i.priceCents * i.qty, 0);
              let charge;
              try {
                charge = payments.charge(totalCents);
              } catch (err) {
                logger.error('payment failed for ' + cartId + ': ' + err.message);
                return { ok: false, error: 'payment failed' };
              }
              placed += 1;
              const order = { id: 'o-' + placed, cartId, totalCents, chargeId: charge.chargeId, placedAt: clock() };
              orders.save(order);
              logger.info('order ' + order.id + ' placed');
              return { ok: true, order };
            },
          };
        }
      `,
      tests: [
        [
          'happy path wires every collaborator',
          "const saved = [], logs = [], charged = []; const deps = { carts: { get: (id) => (id === 'c1' ? { items: [{ sku: 'a', priceCents: 500, qty: 2 }, { sku: 'b', priceCents: 250, qty: 1 }] } : null) }, orders: { save: (o) => saved.push(o) }, payments: { charge: (amt) => { charged.push(amt); return { chargeId: 'ch_1' }; } }, clock: () => 999, logger: { info: (m) => logs.push('I ' + m), error: (m) => logs.push('E ' + m) } }; const co = mod.createCheckout(deps); const res = co.placeOrder('c1'); const order = { id: 'o-1', cartId: 'c1', totalCents: 1250, chargeId: 'ch_1', placedAt: 999 }; assert.deepStrictEqual(res, { ok: true, order }); assert.deepStrictEqual(charged, [1250]); assert.deepStrictEqual(saved, [order]); assert.deepStrictEqual(logs, ['I order o-1 placed']);",
        ],
        [
          'declined payment saves nothing and logs an error',
          "const saved = [], logs = []; const deps = { carts: { get: () => ({ items: [{ sku: 'a', priceCents: 100, qty: 1 }] }) }, orders: { save: (o) => saved.push(o) }, payments: { charge: () => { throw new Error('card declined'); } }, clock: () => 1, logger: { info: (m) => logs.push('I ' + m), error: (m) => logs.push('E ' + m) } }; const res = mod.createCheckout(deps).placeOrder('c9'); assert.deepStrictEqual(res, { ok: false, error: 'payment failed' }); assert.deepStrictEqual(saved, []); assert.deepStrictEqual(logs, ['E payment failed for c9: card declined']);",
        ],
        [
          'missing and empty carts never charge',
          "let charges = 0; const deps = { carts: { get: (id) => (id === 'empty' ? { items: [] } : null) }, orders: { save: () => {} }, payments: { charge: () => { charges++; return { chargeId: 'x' }; } }, clock: () => 1, logger: { info() {}, error() {} } }; const co = mod.createCheckout(deps); assert.throws(() => co.placeOrder('nope'), { message: 'cart not found' }); assert.throws(() => co.placeOrder('empty'), { message: 'empty cart' }); assert.equal(charges, 0);",
        ],
        [
          'order numbers count only successes, per instance',
          "let fail = true; const mk = () => ({ carts: { get: () => ({ items: [{ sku: 'a', priceCents: 1, qty: 1 }] }) }, orders: { save() {} }, payments: { charge: () => { if (fail) { fail = false; throw new Error('x'); } return { chargeId: 'k' }; } }, clock: () => 5, logger: { info() {}, error() {} } }); const co = mod.createCheckout(mk()); co.placeOrder('a'); assert.equal(co.placeOrder('a').order.id, 'o-1'); assert.equal(co.placeOrder('a').order.id, 'o-2'); const other = mod.createCheckout(mk()); assert.equal(other.placeOrder('a').order.id, 'o-1');",
        ],
        [
          'the clock is read at placement time',
          "let now = 10; const deps = { carts: { get: () => ({ items: [{ sku: 'a', priceCents: 1, qty: 1 }] }) }, orders: { save() {} }, payments: { charge: () => ({ chargeId: 'k' }) }, clock: () => now, logger: { info() {}, error() {} } }; const co = mod.createCheckout(deps); now = 20; assert.equal(co.placeOrder('a').order.placedAt, 20); now = 30; assert.equal(co.placeOrder('a').order.placedAt, 30);",
        ],
      ],
      hints: [
        'Validate the cart before touching payments; compute the total with reduce.',
        'Wrap ONLY the charge call in try/catch so a bug elsewhere is not reported as a declined card.',
        'Keep the success counter inside createCheckout and increment it only after a charge succeeds.',
      ],
      explanation:
        'Every source of nondeterminism or side effect (storage, money, time, logs) arrives as a parameter, so the tests can stage a declined card, an empty cart or a frozen clock with three-line fakes and then assert precisely what was charged, saved and logged. Narrowing the try/catch to the charge call keeps the error contract honest: a payment decline becomes `{ ok: false }`, while a programming error still throws loudly. The per-instance counter shows why the factory shape matters; two checkouts (or two tests) never share order numbers.',
      skills: ['dependency-injection', 'error-handling'],
    }),
    cx({
      slug: 'subscription-renewer',
      title: 'Subscription renewer with injected billing',
      reviewOf: ref(M, 'dependency-injection', 'checkout-challenge'),
      fn: 'createRenewer',
      sig: 'createRenewer({ subscriptions, billing, clock, logger })',
      prompt: code`
        Export \`createRenewer({ subscriptions, billing, clock, logger })\` returning \`{ renewDue() }\`.
        - \`subscriptions.all()\` returns \`[{ id, status, renewsAt, periodMs, priceCents }]\`; \`subscriptions.update(id, patch)\` applies a patch
        - \`billing.charge(id, priceCents)\` returns normally or THROWS
        \`renewDue()\` reads \`clock()\` once, then for each subscription with status \`'active'\` and \`renewsAt <= now\` (in the order given):
        - charge it; on success update \`{ renewsAt: renewsAt + periodMs }\`
        - on failure update \`{ status: 'past_due' }\` and call \`logger.error('renewal failed: ' + id)\`
        Return \`{ renewed: [ids], failed: [ids] }\`. Subscriptions that are not due or not active are untouched.
      `,
      solution: code`
        export function createRenewer({ subscriptions, billing, clock, logger }) {
          return {
            renewDue() {
              const now = clock();
              const renewed = [];
              const failed = [];
              for (const s of subscriptions.all()) {
                if (s.status !== 'active' || s.renewsAt > now) continue;
                try {
                  billing.charge(s.id, s.priceCents);
                } catch {
                  subscriptions.update(s.id, { status: 'past_due' });
                  logger.error('renewal failed: ' + s.id);
                  failed.push(s.id);
                  continue;
                }
                subscriptions.update(s.id, { renewsAt: s.renewsAt + s.periodMs });
                renewed.push(s.id);
              }
              return { renewed, failed };
            },
          };
        }
      `,
      tests: [
        [
          'renews due subscriptions and marks failures',
          "const subs = [{ id: 'a', status: 'active', renewsAt: 100, periodMs: 50, priceCents: 900 }, { id: 'b', status: 'active', renewsAt: 90, periodMs: 50, priceCents: 900 }, { id: 'c', status: 'active', renewsAt: 500, periodMs: 50, priceCents: 900 }, { id: 'd', status: 'cancelled', renewsAt: 10, periodMs: 50, priceCents: 900 }]; const updates = [], logs = [], charges = []; const r = mod.createRenewer({ subscriptions: { all: () => subs, update: (id, p) => updates.push([id, p]) }, billing: { charge: (id, amt) => { charges.push([id, amt]); if (id === 'b') throw new Error('declined'); } }, clock: () => 100, logger: { error: (m) => logs.push(m) } }); assert.deepStrictEqual(r.renewDue(), { renewed: ['a'], failed: ['b'] }); assert.deepStrictEqual(updates, [['a', { renewsAt: 150 }], ['b', { status: 'past_due' }]]); assert.deepStrictEqual(charges, [['a', 900], ['b', 900]]); assert.deepStrictEqual(logs, ['renewal failed: b']);",
        ],
        [
          'nothing due',
          "const r = mod.createRenewer({ subscriptions: { all: () => [{ id: 'a', status: 'active', renewsAt: 200, periodMs: 1, priceCents: 1 }], update: () => { throw new Error('no update expected'); } }, billing: { charge: () => { throw new Error('no charge expected'); } }, clock: () => 199, logger: { error() {} } }); assert.deepStrictEqual(r.renewDue(), { renewed: [], failed: [] });",
        ],
        [
          'clock read once per run',
          "let calls = 0; const r = mod.createRenewer({ subscriptions: { all: () => [{ id: 'a', status: 'active', renewsAt: 1, periodMs: 1, priceCents: 1 }, { id: 'b', status: 'active', renewsAt: 1, periodMs: 1, priceCents: 1 }], update() {} }, billing: { charge() {} }, clock: () => { calls++; return 5; }, logger: { error() {} } }); assert.deepStrictEqual(r.renewDue().renewed, ['a', 'b']); assert.equal(calls, 1);",
        ],
      ],
      hints: ['Read `now` once at the start of renewDue.', 'Skip inactive and not-yet-due subscriptions with `continue`; wrap only the charge in try/catch.'],
      why: 'This revisits the checkout design with a batch job instead of a single request: the same injected repository, billing and clock let tests stage a mixed batch where one customer\'s decline must not stop the others. Reading the clock once per run gives every subscription in a batch the same notion of "now", which avoids subtle drift at boundaries.',
      skills: ['dependency-injection', 'error-handling'],
    }),
  ]
);

export default module_(M, 'Creational Patterns & Wiring', [factories, di]);
