import { lesson, module_, quiz, retrieve, code } from '../_lib.mjs';
import { hunt, huntTest, checkedQuiz, traceViz, annotateViz, fence } from '../_reading.mjs';
import { EXPLAIN_BACKS } from './explain-backs.mjs';

const CACHE = code`
  // query-cache.ts: client-side cache for API reads, keyed by arrays like ['tasks', projectId, page]
  type Key = readonly [string, ...(string | number)[]];
  type Entry<T> = { value: T; at: number };

  class QueryCache {
    private entries = new Map<string, Entry<unknown>>();
    constructor(private ttlMs: number, private now: () => number) {}

    private id(key: Key): string {
      return JSON.stringify(key);
    }

    async get<T>(key: Key, load: () => Promise<T>): Promise<T> {
      const hit = this.entries.get(this.id(key));
      if (hit && this.now() - hit.at < this.ttlMs) return hit.value as T;
      const value = await load();
      this.entries.set(this.id(key), { value, at: this.now() });
      return value;
    }

    invalidate(prefix: Key): number {
      const p = this.id(prefix).slice(0, -1);
      let n = 0;
      for (const k of [...this.entries.keys()]) {
        if (k === p + ']' || k.startsWith(p + ',')) { this.entries.delete(k); n++; }
      }
      return n;
    }

    set<T>(key: Key, value: T): void {
      this.entries.set(this.id(key), { value, at: this.now() });
    }
  }
`;
const PRE = `let clock = 0;
const calls: string[] = [];
const cache = new QueryCache(60_000, () => clock);
const tasksOf = (project: string, page: number) => async () => { calls.push(project + ':' + page); return [project + '-task-' + page]; };`;

const cacheMd = `
## A typed query cache: keys, freshness and invalidation

> **Recap** from [LRU and TTL](/lesson/performance-caching/caches/lru-ttl): a cached value is served while it is younger than its TTL, and the key must say exactly what was cached. This lesson reads a typed client cache and hunts for keys, freshness checks and invalidations that get that wrong.

Client apps cache API reads so that navigating back to a list doesn't refetch it. Libraries like React Query and SWR are built on the same three ideas as the ~30-line cache below, and reading it explains their behavior:

- **Keys are arrays** (\`['tasks', 'p1', 2]\`) serialized to strings. The key must include **every** input that changes the result (project, page, filters), or two different queries share one entry.
- **Freshness:** an entry is used while it is younger than the TTL, and reloaded after that.
- **Invalidation by prefix:** after a write, invalidate \`['tasks', 'p1']\`, which drops the project's list **and** all its pages, but not \`['tasks', 'p10']\`.

The generic \`get<T>\` returns whatever \`load\` returns. The cast \`hit.value as T\` is safe only because the same key always comes with the same loader, which is a convention the types can't enforce.

### Worked example

${annotateViz({
  title: 'query-cache.ts',
  lang: 'ts',
  code: CACHE,
  regions: [
    { lines: [2, 3], kind: 'note', label: 'Types', note: 'A key is a non-empty tuple whose first element names the resource.' },
    { lines: [9, 11], kind: 'state', label: 'Key → string', note: 'JSON keeps the parts separate and typed: `["tasks","p1",2]`.' },
    { lines: [13, 19], kind: 'flow', label: 'get', note: 'A fresh hit returns at once; otherwise load and store with a timestamp.' },
    { lines: [21, 28], kind: 'risk', label: 'invalidate', note: 'Matches the exact key, or keys that continue it after a comma. The trailing `"` in the serialized prefix keeps `p1` from matching `p10`.' },
  ],
})}

${await traceViz({
  title: 'Cache, expire, invalidate',
  lang: 'ts',
  code: CACHE + '\n\n' + PRE + `
await cache.get(['tasks', 'p1'], tasksOf('p1', 1));
await cache.get(['tasks', 'p1'], tasksOf('p1', 1));
await cache.get(['tasks', 'p1', 2], tasksOf('p1', 2));
await cache.get(['tasks', 'p10'], tasksOf('p10', 1));
console.log(cache.invalidate(['tasks', 'p1']), calls.join(' '));
clock = 61_000;
await cache.get(['tasks', 'p10'], tasksOf('p10', 1));
console.log(calls.join(' '));`,
  probes: { 15: ['this.id(key)', 'hit?.at', 'this.now()'], 25: ['k', 'p'] },
  notes: {
    15: ['First read of the p1 list: miss, so load.', 'Same key again within the TTL: hit, no load.', 'Page 2 is a different key: miss.', 'Project p10: miss.', 'At t=61 s the p10 entry is 61 s old, older than the 60 s TTL, so reload.'],
    25: ['Exact key `["tasks","p1"]`: removed.', 'Starts with `["tasks","p1",`: page 2, removed.', '`["tasks","p10"]` does **not** start with `["tasks","p1",`, so it stays.'],
  },
})}

### Common mistakes

- Keys that leave out an input (only the resource name, or no page/filter), so different queries return each other's data.
- \`>\` vs \`<\` on the age check, which inverts freshness.
- Treating a cached \`0\`, \`""\` or \`null\` as "no entry" because of a truthiness check.
- Invalidating with a plain string prefix (\`"tasks:p1"\` also matches \`"tasks:p10"\`), or forgetting the exact key itself.
`;

// Decoys (D-02): harmless edits, a different set per hunt variant, so a hunt can't be solved by diffing.
const CACHE_DECOYS = [
  { rename: ['n', 'removed'] },
  { from: 'const value = await load();\n    this.entries.set(this.id(key), { value, at: this.now() });', to: 'const value = await load();\n    this.entries.set(this.id(key), { at: this.now(), value });' },
  { rename: ['p', 'stem'] },
  { from: 'set<T>(key: Key, value: T): void {\n    this.entries.set(this.id(key), { value, at: this.now() });', to: 'set<T>(key: Key, value: T): void {\n    this.entries.set(this.id(key), { at: this.now(), value });' },
];

const cacheHunts = await hunt(CACHE, { lang: 'ts', prelude: PRE, skills: ['caching'], decoys: CACHE_DECOYS }, [
  { slug: 'spot-key-too-short', title: 'Project B shows project A\'s tasks',
    from: 'return JSON.stringify(key);', to: 'return String(key[0]);',
    prompt: 'Switching from project p1 to project p2 shows **p1\'s** tasks, and the network tab shows no request for p2. Click the line that causes it.',
    driver: "const a = await cache.get(['tasks', 'p1', 1], tasksOf('p1', 1));\nconst b = await cache.get(['tasks', 'p2', 1], tasksOf('p2', 1));\nconsole.log(JSON.stringify(a), JSON.stringify(b), calls.join());", buggy: '["p1-task-1"] ["p1-task-1"] p1:1', fixed: '["p1-task-1"] ["p2-task-1"] p1:1,p2:1',
    hints: ['Which parts of the key reach the cache\'s map?'],
    explanation: 'Only the first element (`"tasks"`) is used as the cache key, so every project and page shares one entry, and whatever loaded first is returned for all of them. The key must include every input of the query. Typed keys help callers *write* complete keys, but this function threw the extra parts away.' },
  { slug: 'spot-ttl-inverted', title: 'Fresh data is refetched, stale data is served',
    from: 'this.now() - hit.at < this.ttlMs', to: 'this.now() - hit.at > this.ttlMs',
    prompt: 'The cache seems backwards: reading the same key twice in a row loads it twice, but after an hour the list shows data that is an hour old. Click the line that causes it.',
    driver: "const counts: number[] = [];\nawait cache.get(['tasks', 'p1', 1], tasksOf('p1', 1)); counts.push(calls.length);\nawait cache.get(['tasks', 'p1', 1], tasksOf('p1', 1)); counts.push(calls.length);\nclock = 3_600_000;\nawait cache.get(['tasks', 'p1', 1], tasksOf('p1', 1)); counts.push(calls.length);\nconsole.log(counts.join(','));", buggy: '1,2,2', fixed: '1,1,2',
    hints: ['Say the condition out loud: "use the hit if its age is … than the TTL".'],
    explanation: 'An entry is fresh while its age is **less** than the TTL. With `>`, young entries are refetched and old ones served. Every comparison with a TTL or deadline deserves the "say it out loud" test.' },
  { slug: 'spot-exact-key-kept', title: 'The list stays stale after creating a task',
    from: "if (k === p + ']' || k.startsWith(p + ','))", to: "if (k.startsWith(p + ','))",
    prompt: 'After creating a task, the app calls `invalidate([\'tasks\', \'p1\'])`. The paged keys are refreshed, but the main list (key `[\'tasks\', \'p1\']`) still shows the old data. Click the line that causes it.',
    driver: "cache.set(['tasks', 'p1'], ['old list']);\ncache.set(['tasks', 'p1', 2], ['old page 2']);\nconsole.log(cache.invalidate(['tasks', 'p1']));\nconsole.log(JSON.stringify(await cache.get(['tasks', 'p1'], async () => ['new list'])));", buggy: '1\n["old list"]', fixed: '2\n["new list"]',
    hints: ['What does the serialized exact key look like? Does it start with `p + ","`?'],
    explanation: 'The exact key `["tasks","p1"]` ends with `]`, not `,`, so the prefix check alone never matches it. Prefix invalidation must cover "the key itself" **and** "keys that extend it". That is why the original has two conditions.' },
  { slug: 'spot-falsy-hit', title: 'Zero is never cached',
    from: 'if (hit && this.now()', to: 'if (hit?.value && this.now()',
    prompt: 'The unread-count badge shows 0 most of the time, and every page view sends a fresh `/unread-count` request whenever the count is 0. Click the line that causes it.',
    driver: "const count = async () => { calls.push('count'); return 0; };\nawait cache.get(['unread'], count);\nawait cache.get(['unread'], count);\nconsole.log(calls.join());", buggy: 'count,count', fixed: 'count',
    hints: ['Is `0` truthy?'],
    explanation: 'Testing `hit?.value` treats a cached `0` (or `""`, `false`, `null`) as a miss, so those values are reloaded every time. The question is "is there an entry?", which the original asks with `hit`. Truthiness checks on *values* are a bug magnet.' },
]);

const cacheLesson = lesson('query-cache', 'A Typed Query Cache', cacheMd, [
  retrieve('performance-caching/caches/lru-and-ttl', cacheHunts.find((e) => e.id === 'spot-ttl-inverted')),
  ...cacheHunts.filter((e) => e.id !== 'spot-ttl-inverted'),
  await huntTest(cacheHunts, {
    slug: 'test-cache-freshness', title: 'Write the tests: freshness at the TTL', difficulty: 2, tier: 'core', subject: 'query-cache.js', exports: ['QueryCache'],
    retrieves: 'testing-quality/test-design/test-boundaries',
    bugs: [
      { variant: 'spot-ttl-inverted', name: 'serves stale entries and refetches fresh ones' },
      { variant: 'spot-falsy-hit', name: 'never caches a falsy value' },
      { name: 'treats an entry exactly at the TTL as fresh', replace: ['this.now() - hit.at < this.ttlMs', 'this.now() - hit.at <= this.ttlMs'], hidden: true },
    ],
    prompt: '`new QueryCache(ttlMs, now)` takes the time from the `now()` function you pass, so a test can move the clock by hand. `get(key, load)` returns a cached value while it is younger than `ttlMs` and calls `load()` otherwise. Write tests at the edges of freshness: one millisecond before the TTL, exactly at the TTL, and a cached value of `0`.',
    solution: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { QueryCache } from './query-cache.js';

      function setup() {
        let clock = 0;
        let loads = 0;
        const cache = new QueryCache(1000, () => clock);
        const load = async () => { loads++; return 0; };
        return { cache, load, tick: (ms) => { clock += ms; }, loads: () => loads };
      }

      test('an entry younger than the TTL is served from the cache', async () => {
        const s = setup();
        await s.cache.get(['n'], s.load);
        s.tick(999);
        await s.cache.get(['n'], s.load);
        assert.equal(s.loads(), 1);
      });

      test('an entry exactly as old as the TTL is reloaded', async () => {
        const s = setup();
        await s.cache.get(['n'], s.load);
        s.tick(1000);
        await s.cache.get(['n'], s.load);
        assert.equal(s.loads(), 2);
      });
    `,
    hints: ['Inject the clock: `new QueryCache(1000, () => clock)`, then change `clock`.', 'Which ages decide freshness: 999 ms, 1000 ms?', 'Let the loader return `0`, and count how often it runs.'],
    explanation: 'A TTL check has one boundary, and the tests sit on both sides of it: 999 ms must hit and 1000 ms must miss. Returning `0` from the loader makes the same two tests catch the truthiness bug for free, because a falsy value that is "never cached" reloads on the first test. An injected clock is what makes boundary tests on time possible at all.',
  }),
  await huntTest(cacheHunts, {
    slug: 'test-cache-keys', title: 'Write the tests: keys and invalidation', difficulty: 2, subject: 'query-cache.js', exports: ['QueryCache'],
    retrieves: 'testing-quality/test-writing/suites-judged-by-bugs-caught',
    bugs: [
      { variant: 'spot-key-too-short', name: 'keys entries by the first part only' },
      { variant: 'spot-exact-key-kept', name: 'keeps the exact key on invalidate' },
      { name: 'reports how many it removed wrongly', replace: ['this.entries.delete(k); n++;', 'this.entries.delete(k);'], hidden: true },
    ],
    prompt: 'Keys are arrays such as `["tasks", "p1", 2]`. `invalidate(prefix)` removes the key equal to the prefix and every key that extends it, and returns how many it removed. Write tests for both promises: different keys never share an entry, and invalidation removes exactly the right entries (watch out for `p1` versus `p12`).',
    solution: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { QueryCache } from './query-cache.js';

      test('different projects get different entries', async () => {
        const cache = new QueryCache(60000, () => 0);
        assert.deepEqual(await cache.get(['tasks', 'p1', 1], async () => ['a']), ['a']);
        assert.deepEqual(await cache.get(['tasks', 'p2', 1], async () => ['b']), ['b']);
      });

      test('invalidate removes the key itself and its extensions, nothing else', async () => {
        const cache = new QueryCache(60000, () => 0);
        for (const key of [['tasks', 'p1'], ['tasks', 'p1', 2], ['tasks', 'p12', 1]]) cache.set(key, ['old']);
        assert.equal(cache.invalidate(['tasks', 'p1']), 2);
        assert.deepEqual(await cache.get(['tasks', 'p1'], async () => ['new']), ['new']);
        assert.deepEqual(await cache.get(['tasks', 'p12', 1], async () => ['new']), ['old']);
      });
    `,
    hints: ['Load two keys that differ only after the first part.', 'Seed the exact key, an extension and a key whose text merely starts the same, then invalidate.'],
    explanation: 'The invalidation test is built from the three kinds of key a prefix can meet: itself, an extension, and a look-alike (`p12` starts with the text `p1`). Asserting the returned count **and** reading the entries back catches a check that removes too little and one that removes too much.',
  }),
  await checkedQuiz({
    slug: 'quiz-invalidate-counts', title: 'What gets invalidated?', difficulty: 2, language: 'ts', skills: ['code-reading', 'caching'],
    prompt: 'Using the original cache, what does this print?\n\n' + fence(code`
      for (const key of [['tasks', 'p1'], ['tasks', 'p1', 1], ['tasks', 'p1', 2], ['tasks', 'p12', 1], ['projects'], ['tasks', 'p1', 'open', 1]] as Key[]) cache.set(key, []);
      console.log(cache.invalidate(['tasks', 'p1']), cache.invalidate(['tasks']), cache.invalidate(['projects', 'p1']));
    `, 'ts'),
    run: { title: 'prefix invalidation', lang: 'ts', code: CACHE + '\n\n' + PRE + "\nfor (const key of [['tasks', 'p1'], ['tasks', 'p1', 1], ['tasks', 'p1', 2], ['tasks', 'p12', 1], ['projects'], ['tasks', 'p1', 'open', 1]] as Key[]) cache.set(key, []);\nconsole.log(cache.invalidate(['tasks', 'p1']), cache.invalidate(['tasks']), cache.invalidate(['projects', 'p1']));", probes: { 23: ['p'] } },
    options: ['4 1 0', '3 2 0', '5 0 1', '4 1 1'],
    answer: '4 1 0',
    hints: ['`["tasks","p12",1]` does not continue `["tasks","p1"`.', '`["projects"]` is shorter than the prefix `["projects","p1"]`.'],
    explanation: 'The p1 prefix removes the exact key plus three longer keys (pages 1 and 2, and the filtered page): 4. `["tasks","p12",1]` survives it and is removed by the `["tasks"]` prefix: 1. `["projects"]` is not an extension of `["projects","p1"]`, so nothing matches: 0.',
  }),
  quiz({
    slug: 'quiz-cache-inflight', title: 'Two components, one key', difficulty: 2, skills: ['code-reading', 'caching', 'async-control-flow'],
    prompt: 'Two components mount at the same time and both call `cache.get([\'me\'], loadMe)` on an empty cache. How many times does `loadMe` run with the original `QueryCache`?',
    options: ['Twice: the entry is stored only after the first load finishes', 'Once: the second call finds the first call’s pending promise in the Map', 'Once: a Map lookup and the later write happen atomically together', 'Never: the second call gets undefined'],
    answer: 0,
    hints: ['When is `this.entries.set` called, relative to the `await`?'],
    explanation: 'Both calls miss, because the entry is written only after `await load()`. This is the same "cache the value after the await" problem as the in-flight cache challenge in the JavaScript course. Storing the **promise** immediately would dedupe concurrent calls, which is exactly what React Query does.',
  }),
  EXPLAIN_BACKS['typed-cache/query-cache'],
]);

export default module_('typed-cache', 'Client Caching', [cacheLesson]);
