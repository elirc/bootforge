import { createHmac } from 'node:crypto';
import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { t, rubric, ref, S, withSchema, USABLE, CLOCK } from './_crud.mjs';

const M = 'side-effects';

const signRef = (secret, ts, body) => 't=' + ts + ',v1=' + createHmac('sha256', secret).update(ts + '.' + body).digest('hex');

// In-memory cache used by tests: a Map plus counters.
const CACHE = 'const makeCache = () => { const m = new Map(); return { m, get: (k) => m.get(k), set: (k, v) => { m.set(k, v); }, delete: (k) => { m.delete(k); }, has: (k) => m.has(k) }; };';

// ---------- Lesson 1: cache invalidation and read-your-writes ----------

const cacheInvalidation = lesson(
  'cache-invalidation',
  'Cache invalidation and read-your-writes',
  `
## What you already know

- **Performance & Caching**: cache-aside reads, TTLs, LRU eviction and stampede protection.
- **Full-Stack CRUD Patterns** (Systems view): caching layers on the request path.
- **System Design Fundamentals** (scaling reads): read replicas, replication lag and read-your-writes routing.
- **React State & Effects**: stale-while-revalidate on the client, the same problem one layer up.

## The write path is the hard part

Caching reads is easy; keeping the cache correct when data changes is the famous hard problem. For a CRUD app the rules are concrete:

- **Delete, don't update, on write.** After committing a change, delete the cached item; the next read reloads it. Writing the new value into the cache from the write path races with concurrent readers and with other writers.
- **Invalidate after commit.** Deleting before the transaction commits lets a reader repopulate the cache with the old row in between.
- **Lists are the trap.** One task update can change many cached lists: its project's list, a filtered "open tasks" list, a search page, a count. Enumerating every list key is impossible. Instead, put a **generation number** in list keys: \`list:project:7:g12:status=open\`. Any write to project 7 bumps its generation to 13; every old list key becomes unreachable at once and ages out through TTL or LRU.
- **Moves touch two scopes.** Moving a task from project 7 to 9 must invalidate both projects' lists.

## Read-your-writes

With read replicas (or a CDN, or a cache), a user who just saved may read a slightly stale copy and think the save failed. A common fix: after a write, remember the **version** (or log position) the write produced in the user's session, and route that user's reads to a replica only if it has applied at least that version, otherwise to the primary.

In this lesson caches, replicas and stores are **plain-JS simulations** (a \`Map\` stands in for Redis).

### Worked example: cache-aside with delete-on-write

\`\`\`js
function cachedRepo(repo, cache) {
  const key = (id) => 'item:' + id;
  return {
    get(id) {
      if (cache.has(key(id))) return cache.get(key(id));   // hit
      const item = repo.get(id);                            // miss: load from the database
      if (item != null) cache.set(key(id), item);
      return item ?? null;
    },
    update(id, patch) {
      const updated = repo.update(id, patch);               // commit first
      cache.delete(key(id));                                // then invalidate
      return updated;
    },
  };
}
\`\`\`

\`get\` serves hits from the cache and fills it on a miss (not caching \`null\`, so a later create is visible). \`update\` commits to the database first and only then deletes the key, so the next read reloads the fresh row. It never writes the new value into the cache itself.

### Common mistakes

- Invalidating the item key but not the lists that contain the item.
- Deleting the cache entry before the database commit (a reader refills it with old data).
- Building list keys from unsorted filter objects, so \`{a, b}\` and \`{b, a}\` are different keys.
- Caching "not found" forever, so a newly created record stays invisible.
`,
  [
    quiz({
      slug: 'quiz-delete-vs-set',
      prompt: 'After updating a product price, should the write path delete the cached product or set the new value in the cache?',
      options: [
        'Delete it: the next read reloads from the database, so a slower writer cannot put an older value back',
        'Set it to the new value: that saves one database read and the cache is never empty, not even for a moment',
        'Neither: wait for the TTL to expire',
        'Flush the whole cache',
      ],
      answer: 0,
      hints: ['Two writers update the price at nearly the same time. Which cache.set lands last?'],
      skills: ['caching'],
      explanation:
        'With set-on-write, two concurrent writers can commit in one order and write the cache in the other, leaving the older price cached until the TTL. Delete-on-write converges: whatever happens, the next miss reads the committed value.',
    }),
    quiz({
      slug: 'quiz-list-keys',
      prompt: 'Task 42 moves from "In progress" to "Done". Which cached entries can now be wrong?',
      options: [
        'The task itself, every cached list that included it or should now include it, and any cached counts',
        'Only task:42',
        'Only the "Done" list',
        'Nothing beyond task:42, because cached lists only store task ids and always read each task fresh from its own key',
      ],
      answer: 0,
      hints: ['Think about every screen where task 42 appears.'],
      skills: ['caching'],
      explanation:
        'A single row participates in many derived results. That is why list caches use generation (version) keys or short TTLs: you cannot enumerate every filter combination that might contain the row.',
    }),
    quiz({
      slug: 'quiz-generation-keys',
      prompt: "List keys look like list:project:7:g12:<filters>. A task in project 7 changes and the code increments gen:project:7 to 13. What happens to the old list entries?",
      options: [
        'Nothing deletes them, but no request builds a g12 key anymore, so they are never read and expire via TTL or LRU',
        'They are deleted immediately',
        'They are renamed to g13',
        'They keep being served to readers until their TTL expires, because nothing deleted them when the generation changed',
      ],
      answer: 0,
      hints: ['How does a reader build the key?'],
      skills: ['caching'],
      explanation:
        'Generation keys turn "invalidate an unknown set of keys" into one counter increment. The cost is orphaned entries using memory until eviction, which an LRU (Performance & Caching) handles naturally.',
    }),
    quiz({
      slug: 'quiz-ryw',
      prompt: 'A user renames a project, the primary commits at log position 1050, and the page reloads from a replica that has applied up to 1032. What should the router do for this user?',
      options: [
        'Send the read to the primary (or a replica at 1050 or later), because the session needs at least position 1050',
        'Serve the replica; eventual consistency is fine',
        'Make the user retry later',
        'Block all writes until the replica catches up to the primary, then serve this read from that same replica as usual',
      ],
      answer: 0,
      hints: ['Recall read-your-writes routing from System Design Fundamentals.'],
      skills: ['consistency'],
      explanation:
        'Read-your-writes is a per-user guarantee: only the user who wrote needs the fresh copy, so routing just their reads by version keeps most traffic on replicas while hiding replication lag from the writer.',
    }),
    outputEx({
      slug: 'output-stale-race',
      prompt: 'This plain-JS simulation interleaves a cache reader and a writer step by step. Predict exactly what it prints.',
      code: code`
        const db = { price: 10 };
        const cache = new Map();
        // reader: cache miss, reads the database...
        const readerSaw = db.price;
        // writer: commits and invalidates
        db.price = 12;
        cache.delete('price');
        // reader (slow): fills the cache with what it read
        cache.set('price', readerSaw);
        console.log('db', db.price, 'cache', cache.get('price'));
        // a later write invalidates again
        db.price = 13;
        cache.delete('price');
        console.log('after next write:', cache.has('price') ? cache.get('price') : 'miss');
      `,
      difficulty: 2,
      hints: ['The reader read before the write but filled the cache after the invalidation.'],
      skills: ['caching', 'consistency'],
      explanation:
        'Even delete-on-write leaves this narrow race: a slow reader can put a value read before the write back into the cache after the delete, so the cache shows 10 while the database has 12 until the next write or the TTL. That is why cached entries still get a TTL, and why some systems version entries or delete twice (once more after a short delay).',
    }),
    codeEx({
      slug: 'cached-repo',
      title: 'Cache-aside with delete-on-write',
      reviewOf: ref(M, 'cache-invalidation', 'task-service'),
      prompt: code`
        Export \`cachedRepo(repo, cache)\`. \`repo\` has \`get(id)\` (an item or \`null\`) and \`update(id, patch)\` (the updated item or \`null\`); \`cache\` has \`get\`, \`set\`, \`delete\`, \`has\` (a \`Map\`-like simulation of Redis). Return \`{ get(id), update(id, patch) }\`:
        - \`get\`: key \`'item:' + id\`; return a cached value on a hit; on a miss call \`repo.get\`, cache the item if it is not \`null\`, and return it (or \`null\`);
        - \`update\`: call \`repo.update\` first, then delete the key, and return the repo's result. Never write the new value into the cache.
      `,
      starter: S('cachedRepo(repo, cache)'),
      solution: code`
        export function cachedRepo(repo, cache) {
          const key = (id) => 'item:' + id;
          return {
            get(id) {
              if (cache.has(key(id))) return cache.get(key(id));
              const item = repo.get(id);
              if (item != null) cache.set(key(id), item);
              return item ?? null;
            },
            update(id, patch) {
              const updated = repo.update(id, patch);
              cache.delete(key(id));
              return updated;
            },
          };
        }
      `,
      tests: [
        t('hits, misses and invalidation', `${CACHE} assert.equal(typeof mod.cachedRepo, 'function', 'export cachedRepo');
          const rows = { 1: { id: 1, title: 'A' } }; let reads = 0; const order = [];
          const repo = { get: (id) => { reads++; return rows[id] ? { ...rows[id] } : null; }, update: (id, patch) => { order.push('db'); if (!rows[id]) return null; rows[id] = { ...rows[id], ...patch }; return { ...rows[id] }; } };
          const cache = makeCache(); const origDelete = cache.delete; cache.delete = (k) => { order.push('del ' + k); origDelete(k); };
          const r = mod.cachedRepo(repo, cache);
          assert.deepStrictEqual(r.get(1), { id: 1, title: 'A' }); assert.deepStrictEqual(r.get(1), { id: 1, title: 'A' });
          assert.equal(reads, 1, 'second read is a cache hit');
          assert.deepStrictEqual(r.update(1, { title: 'B' }), { id: 1, title: 'B' });
          assert.deepStrictEqual(order, ['db', 'del item:1'], 'commit first, then invalidate');
          assert.equal(cache.has('item:1'), false, 'update must not write the cache');
          assert.deepStrictEqual(r.get(1), { id: 1, title: 'B' }); assert.equal(reads, 2);`),
        t('does not cache misses', `${CACHE}
          const rows = {}; let reads = 0;
          const r = mod.cachedRepo({ get: (id) => { reads++; return rows[id] ?? null; }, update: () => null }, makeCache());
          assert.equal(r.get(7), null); assert.equal(r.get(7), null); assert.equal(reads, 2);
          rows[7] = { id: 7 };
          assert.deepStrictEqual(r.get(7), { id: 7 }, 'a later create is visible');`),
        t("only the updated key is invalidated", `${CACHE} const rows = { 1: { id: 1, t: 'a' }, 2: { id: 2, t: 'b' } }; const repo = { get: (id) => (rows[id] ? { ...rows[id] } : null), update: (id, p) => (rows[id] ? (rows[id] = { ...rows[id], ...p }) : null) }; const cache = makeCache(); const r = mod.cachedRepo(repo, cache); r.get(1); r.get(2); r.update(1, { t: 'A' }); assert.equal(cache.has('item:1'), false); assert.deepStrictEqual(cache.get('item:2'), { id: 2, t: 'b' }); assert.equal(r.update(9, { t: 'x' }), null); assert.deepStrictEqual(r.get(1), { id: 1, t: 'A' });`),
      ],
      hints: ['Check cache.has before calling the repo.', 'In update: repo.update(...) then cache.delete(key).'],
      skills: ['caching'],
      explanation:
        'This is the cache-aside pattern from Performance & Caching wired into a CRUD write path. The order (commit, then delete) and the refusal to write values from the write path are what keep it from serving stale data indefinitely.',
    }),
    fnEx({
      slug: 'list-key',
      title: 'Stable list cache keys with a generation',
      prompt: code`
        Export \`listKey(scope, gen, filters)\` returning \`'list:' + scope + ':g' + gen + ':' + parts\` where \`parts\` is the filters as \`key=value\` pairs sorted by key and joined with \`&\`, skipping keys whose value is \`null\` or \`undefined\`. Values are strings, numbers or booleans (use \`String(value)\`).
      `,
      fn: 'listKey',
      cases: [
        { args: ['project:7', 12, { status: 'open', assignee: 'u1' }], expect: 'list:project:7:g12:assignee=u1&status=open' },
        { args: ['project:7', 12, { assignee: 'u1', status: 'open' }], expect: 'list:project:7:g12:assignee=u1&status=open' },
        { args: ['project:7', 0, {}], expect: 'list:project:7:g0:' },
        { args: ['tenant:acme', 3, { done: false, page: 2, tag: null }], expect: 'list:tenant:acme:g3:done=false&page=2' },
      ],
      starter: S('listKey(scope, gen, filters)'),
      solution: code`
        export function listKey(scope, gen, filters) {
          const parts = Object.keys(filters)
            .filter((k) => filters[k] !== null && filters[k] !== undefined)
            .sort()
            .map((k) => k + '=' + String(filters[k]))
            .join('&');
          return 'list:' + scope + ':g' + gen + ':' + parts;
        }
      `,
      hints: ["Build the filter part first, then join the fixed pieces: 'list:', the scope, ':g' plus the generation, and ':'.", 'Object.keys, filter out null/undefined, sort, map to k=v, join with &.'],
      skills: ['caching'],
      explanation:
        'Sorting the filters makes logically equal queries share one cache entry; including the generation lets one counter increment invalidate every list in the scope. Production code would also URL-encode values so a value containing "&" cannot collide with another key.',
    }),
    codeEx({
      slug: 'list-cache',
      title: 'Generation-based list invalidation',
      prompt: code`
        Export \`makeListCache(cache)\` returning \`{ get(scope, filters, load), bump(scope) }\`:
        - the scope's generation lives in the cache under \`'gen:' + scope\` (missing means 0);
        - \`get\` builds the key exactly like the previous exercise (\`'list:' + scope + ':g' + gen + ':' + sorted k=v pairs joined by &\`, skipping null/undefined values), returns the cached value on a hit, or calls \`load()\`, caches and returns the result;
        - \`bump\` increments the scope's generation (every existing list key for that scope becomes unreachable).
      `,
      starter: S('makeListCache(cache)'),
      solution: code`
        function listKey(scope, gen, filters) {
          const parts = Object.keys(filters).filter((k) => filters[k] != null).sort().map((k) => k + '=' + String(filters[k])).join('&');
          return 'list:' + scope + ':g' + gen + ':' + parts;
        }
        export function makeListCache(cache) {
          const gen = (scope) => cache.get('gen:' + scope) ?? 0;
          return {
            get(scope, filters, load) {
              const key = listKey(scope, gen(scope), filters);
              if (cache.has(key)) return cache.get(key);
              const value = load();
              cache.set(key, value);
              return value;
            },
            bump(scope) {
              cache.set('gen:' + scope, gen(scope) + 1);
            },
          };
        }
      `,
      tests: [
        t('caches per filter set and invalidates per scope', `${CACHE} assert.equal(typeof mod.makeListCache, 'function', 'export makeListCache');
          const cache = makeCache(); const lc = mod.makeListCache(cache); let loads = 0;
          const load = (v) => () => { loads++; return v; };
          assert.deepStrictEqual(lc.get('project:7', { status: 'open' }, load(['t1'])), ['t1']);
          assert.deepStrictEqual(lc.get('project:7', { status: 'open' }, load(['WRONG'])), ['t1']);
          assert.deepStrictEqual(lc.get('project:7', { status: 'done' }, load(['t2'])), ['t2']);
          assert.deepStrictEqual(lc.get('project:9', { status: 'open' }, load(['t9'])), ['t9']);
          assert.equal(loads, 3);
          assert.ok(cache.has('list:project:7:g0:status=open'), 'uses the documented key format');
          lc.bump('project:7');
          assert.equal(cache.get('gen:project:7'), 1);
          assert.deepStrictEqual(lc.get('project:7', { status: 'open' }, load(['t1', 't3'])), ['t1', 't3']);
          assert.deepStrictEqual(lc.get('project:7', { status: 'done' }, load(['t2b'])), ['t2b']);
          assert.deepStrictEqual(lc.get('project:9', { status: 'open' }, load(['WRONG'])), ['t9'], 'other scopes keep their cache');
          assert.equal(loads, 5);
          lc.bump('project:7'); lc.bump('project:7');
          assert.ok(cache.has('list:project:7:g1:status=open') && !cache.has('list:project:7:g3:status=open'));`),
        t("null filters are skipped and key order does not matter", `${CACHE} const cache = makeCache(); const lc = mod.makeListCache(cache); let loads = 0; const load = (v) => () => { loads++; return v; }; assert.deepStrictEqual(lc.get('s', { b: 2, a: 1, c: null, d: undefined }, load(['x'])), ['x']); assert.ok(cache.has('list:s:g0:a=1&b=2')); assert.deepStrictEqual(lc.get('s', { a: 1, b: 2 }, load(['WRONG'])), ['x']); assert.equal(loads, 1);`),
        t("falsy cached values are still hits; bump on a new scope", `${CACHE} const cache = makeCache(); const lc = mod.makeListCache(cache); let loads = 0; assert.equal(lc.get('cnt', {}, () => { loads++; return 0; }), 0); assert.equal(lc.get('cnt', {}, () => { loads++; return 99; }), 0); assert.equal(loads, 1); assert.ok(cache.has('list:cnt:g0:')); lc.bump('fresh'); assert.equal(cache.get('gen:fresh'), 1);`),
      ],
      hints: ["Read the generation with cache.get('gen:' + scope) ?? 0.", 'bump writes gen + 1 back into the cache.'],
      skills: ['caching', 'closures'],
      explanation:
        'Storing the generation in the shared cache means every app server sees the bump immediately. Old entries are left for eviction to clean up, which trades some memory for never having to know which list keys exist.',
    }),
    fnEx({
      slug: 'keys-for-event',
      title: 'Which keys does a write invalidate?',
      prompt: code`
        Export \`keysToInvalidate(event)\`. \`event\` is \`{ type, tenant, task: { id, projectId, status }, before }\` where \`type\` is \`'task.created' | 'task.updated' | 'task.deleted'\` and \`before\` (updates only) is the previous \`{ projectId, status }\`. Return the sorted, de-duplicated list of keys to delete or bump:
        - \`'task:<id>'\` for updates and deletes (not creates: nothing was cached yet);
        - \`'gen:<tenant>:project:<projectId>'\` for the task's project, and also for \`before.projectId\` when an update moved the task;
        - \`'count:<tenant>'\` for creates and deletes, and for updates whose status changed.
      `,
      fn: 'keysToInvalidate',
      cases: [
        { args: [{ type: 'task.created', tenant: 'acme', task: { id: 1, projectId: 7, status: 'open' } }], expect: ['count:acme', 'gen:acme:project:7'] },
        { args: [{ type: 'task.updated', tenant: 'acme', task: { id: 1, projectId: 7, status: 'open' }, before: { projectId: 7, status: 'open' } }], expect: ['gen:acme:project:7', 'task:1'] },
        { args: [{ type: 'task.updated', tenant: 'acme', task: { id: 1, projectId: 9, status: 'done' }, before: { projectId: 7, status: 'open' } }], expect: ['count:acme', 'gen:acme:project:7', 'gen:acme:project:9', 'task:1'] },
        { args: [{ type: 'task.deleted', tenant: 'globex', task: { id: 5, projectId: 2, status: 'done' } }], expect: ['count:globex', 'gen:globex:project:2', 'task:5'] },
      ],
      starter: S('keysToInvalidate(event)'),
      solution: code`
        export function keysToInvalidate(event) {
          const { type, tenant, task, before } = event;
          const keys = new Set();
          if (type !== 'task.created') keys.add('task:' + task.id);
          keys.add('gen:' + tenant + ':project:' + task.projectId);
          if (before && before.projectId !== task.projectId) keys.add('gen:' + tenant + ':project:' + before.projectId);
          if (type !== 'task.updated' || (before && before.status !== task.status)) keys.add('count:' + tenant);
          return [...keys].sort();
        }
      `,
      hints: ['Collect keys in a Set, then sort.', 'A move needs both the old and the new project.'],
      skills: ['caching', 'event-driven'],
      explanation:
        'Deriving invalidations from a change event (with the before image) keeps them in one tested function instead of sprinkled across handlers. The same event can later feed webhooks and search indexing, as the next lesson shows.',
    }),
    fnEx({
      slug: 'choose-read-target',
      title: 'Route reads for read-your-writes',
      prompt: code`
        Export \`chooseReadTarget(session, replicas)\`. \`session\` is \`null\` or \`{ minVersion }\`, the version produced by this user's last write. \`replicas\` is \`[{ name, appliedVersion }]\` in preference order. Return the name of the first replica whose \`appliedVersion\` is at least the required version (0 when there is no session), or \`'primary'\` if none qualifies.
      `,
      fn: 'chooseReadTarget',
      cases: [
        { args: [null, [{ name: 'r1', appliedVersion: 10 }, { name: 'r2', appliedVersion: 12 }]], expect: 'r1' },
        { args: [{ minVersion: 11 }, [{ name: 'r1', appliedVersion: 10 }, { name: 'r2', appliedVersion: 12 }]], expect: 'r2' },
        { args: [{ minVersion: 12 }, [{ name: 'r1', appliedVersion: 10 }, { name: 'r2', appliedVersion: 12 }]], expect: 'r2' },
        { args: [{ minVersion: 1050 }, [{ name: 'r1', appliedVersion: 1032 }]], expect: 'primary' },
        { args: [{ minVersion: 1 }, []], expect: 'primary' },
      ],
      starter: S('chooseReadTarget(session, replicas)'),
      solution: code`
        export function chooseReadTarget(session, replicas) {
          const need = session ? session.minVersion : 0;
          const r = replicas.find((x) => x.appliedVersion >= need);
          return r ? r.name : 'primary';
        }
      `,
      hints: ['need = session ? session.minVersion : 0', 'Array.prototype.find in preference order.'],
      skills: ['consistency', 'scalability'],
      explanation:
        'This restates the read-your-writes routing from System Design Fundamentals in CRUD terms: the session carries the version of the user\'s last write (for example from a commit LSN or an updated_at version), so only that user pays the cost of reading from the primary, and only until a replica catches up.',
    }),
    codeEx({
      slug: 'negative-cache',
      title: 'Cache misses without hiding creates',
      prompt: code`
        Bots probing \`/users/<random id>\` hammer the database with lookups that always miss. Export \`cachedLookup(repo, cache)\` returning \`{ get(id), create(user) }\`:
        - \`get\`: key \`'user:' + id\`. A cached \`{ missing: true }\` marker means "known not to exist": return \`null\` without calling the repo. Otherwise return a cached user, or call \`repo.get(id)\`; cache the user, or cache \`{ missing: true }\` when it returns \`null\`;
        - \`create(user)\`: call \`repo.create(user)\` (returns the id), then delete \`'user:' + id\` so the marker cannot hide the new user. Return the id.
      `,
      starter: S('cachedLookup(repo, cache)'),
      solution: code`
        export function cachedLookup(repo, cache) {
          const key = (id) => 'user:' + id;
          return {
            get(id) {
              if (cache.has(key(id))) {
                const v = cache.get(key(id));
                return v && v.missing === true ? null : v;
              }
              const user = repo.get(id);
              cache.set(key(id), user ?? { missing: true });
              return user ?? null;
            },
            create(user) {
              const id = repo.create(user);
              cache.delete(key(id));
              return id;
            },
          };
        }
      `,
      tests: [
        t('caches misses and clears them on create', `${CACHE} assert.equal(typeof mod.cachedLookup, 'function', 'export cachedLookup');
          const rows = { 1: { id: 1, name: 'Ana' } }; let reads = 0;
          const repo = { get: (id) => { reads++; return rows[id] ?? null; }, create: (u) => { rows[u.id] = u; return u.id; } };
          const cache = makeCache(); const c = mod.cachedLookup(repo, cache);
          assert.equal(c.get(5), null); assert.equal(c.get(5), null); assert.equal(c.get(5), null);
          assert.equal(reads, 1, 'misses are cached');
          assert.deepStrictEqual(cache.get('user:5'), { missing: true });
          assert.equal(c.create({ id: 5, name: 'Eve' }), 5);
          assert.deepStrictEqual(c.get(5), { id: 5, name: 'Eve' }, 'the marker no longer hides the user');
          assert.deepStrictEqual(c.get(1), { id: 1, name: 'Ana' }); assert.deepStrictEqual(c.get(1), { id: 1, name: 'Ana' });
          assert.equal(reads, 3);`),
        t("a cached user skips the repo", `${CACHE} let reads = 0; const c = mod.cachedLookup({ get: (id) => { reads++; return { id }; }, create: () => 0 }, makeCache()); assert.deepStrictEqual(c.get(1), { id: 1 }); assert.deepStrictEqual(c.get(1), { id: 1 }); assert.equal(reads, 1); assert.deepStrictEqual(c.get(2), { id: 2 }); assert.equal(reads, 2);`),
        t("create clears the marker of the id the repo returns", `${CACHE} const rows = {}; const repo = { get: (id) => rows[id] ?? null, create: (u) => { rows[7] = { ...u, id: 7 }; return 7; } }; const cache = makeCache(); const c = mod.cachedLookup(repo, cache); assert.equal(c.get(7), null); assert.equal(c.get(6), null); assert.equal(c.create({ name: 'x' }), 7); assert.deepStrictEqual(c.get(7), { name: 'x', id: 7 }); assert.deepStrictEqual(cache.get('user:6'), { missing: true }, 'other markers stay');`),
      ],
      hints: ['Store an explicit marker object for misses, not undefined.', 'create must delete the key after the repo call.'],
      skills: ['caching'],
      explanation:
        'Negative caching protects the database from repeated lookups for ids that do not exist (and from cache-penetration attacks), but it creates a new invalidation duty: every code path that creates the record must clear the marker. Short TTLs on markers are the usual backstop.',
    }),
    codeEx({
      slug: 'task-service',
      title: 'Challenge: a cached task service that survives moves',
      difficulty: 3,
      prompt: code`
        Export \`createTaskService(store, cache)\`. \`store\` (a plain-JS stand-in for the database) has \`get(id)\` → task or \`null\`, \`listByProject(projectId)\` → tasks, \`create(task)\` → the stored task, \`update(id, patch)\` → the updated task or \`null\`. Tasks look like \`{ id, projectId, title }\`. \`cache\` is \`Map\`-like (\`get\`, \`set\`, \`delete\`, \`has\`). Return:
        - \`get(id)\`: cache-aside under \`'task:' + id\` (do not cache \`null\`);
        - \`list(projectId)\`: cache-aside under \`'list:project:' + projectId + ':g' + gen\`, where \`gen\` is \`cache.get('gen:project:' + projectId) ?? 0\`;
        - \`create(task)\`: store it, bump the generation of its project, return the stored task;
        - \`update(id, patch)\`: read the **current** task from the store (not the cache); if missing return \`null\`; update the store, delete \`'task:' + id\`, bump the generation of the old project and, if the task moved, of the new project; return the updated task.
        After any sequence of calls, \`get\` and \`list\` must never return stale data.
      `,
      starter: S('createTaskService(store, cache)'),
      solution: code`
        export function createTaskService(store, cache) {
          const genKey = (p) => 'gen:project:' + p;
          const gen = (p) => cache.get(genKey(p)) ?? 0;
          const bump = (p) => cache.set(genKey(p), gen(p) + 1);
          return {
            get(id) {
              const key = 'task:' + id;
              if (cache.has(key)) return cache.get(key);
              const task = store.get(id);
              if (task != null) cache.set(key, task);
              return task ?? null;
            },
            list(projectId) {
              const key = 'list:project:' + projectId + ':g' + gen(projectId);
              if (cache.has(key)) return cache.get(key);
              const tasks = store.listByProject(projectId);
              cache.set(key, tasks);
              return tasks;
            },
            create(task) {
              const stored = store.create(task);
              bump(stored.projectId);
              return stored;
            },
            update(id, patch) {
              const before = store.get(id);
              if (!before) return null;
              const after = store.update(id, patch);
              cache.delete('task:' + id);
              bump(before.projectId);
              if (after.projectId !== before.projectId) bump(after.projectId);
              return after;
            },
          };
        }
      `,
      tests: (() => {
        const STORE = `const makeStore = () => {
            const rows = new Map(); let nextId = 1; const calls = { get: 0, list: 0 };
            return {
              calls,
              get: (id) => { calls.get++; return rows.has(id) ? { ...rows.get(id) } : null; },
              listByProject: (p) => { calls.list++; return [...rows.values()].filter((r) => r.projectId === p).sort((a, b) => a.id - b.id).map((r) => ({ ...r })); },
              create: (t) => { const row = { ...t, id: nextId++ }; rows.set(row.id, row); return { ...row }; },
              update: (id, patch) => { if (!rows.has(id)) return null; rows.set(id, { ...rows.get(id), ...patch }); return { ...rows.get(id) }; },
            };
          };`;
        return [
          t('caches and stays fresh across creates and edits', `${CACHE} ${STORE} assert.equal(typeof mod.createTaskService, 'function', 'export createTaskService');
            const store = makeStore(); const cache = makeCache(); const svc = mod.createTaskService(store, cache);
            const a = svc.create({ projectId: 7, title: 'A' });
            assert.deepStrictEqual(svc.list(7), [{ id: a.id, projectId: 7, title: 'A' }]);
            svc.list(7); assert.equal(store.calls.list, 1, 'list is cached');
            const b = svc.create({ projectId: 7, title: 'B' });
            assert.deepStrictEqual(svc.list(7).map((t) => t.title), ['A', 'B'], 'create invalidates the project list');
            svc.get(a.id); svc.get(a.id);
            const getsBefore = store.calls.get;
            svc.get(a.id); assert.equal(store.calls.get, getsBefore, 'get is cached');
            svc.update(a.id, { title: 'A2' });
            assert.equal(svc.get(a.id).title, 'A2');
            assert.deepStrictEqual(svc.list(7).map((t) => t.title), ['A2', 'B']);
            assert.equal(svc.update(999, { title: 'x' }), null);`),
          t('moves invalidate both projects', `${CACHE} ${STORE}
            const store = makeStore(); const cache = makeCache(); const svc = mod.createTaskService(store, cache);
            const a = svc.create({ projectId: 7, title: 'A' }); svc.create({ projectId: 9, title: 'Z' });
            assert.equal(svc.list(7).length, 1); assert.equal(svc.list(9).length, 1); svc.get(a.id);
            cache.set('task:' + a.id, { id: a.id, projectId: 7, title: 'A' });
            const moved = svc.update(a.id, { projectId: 9 });
            assert.deepStrictEqual(moved, { id: a.id, projectId: 9, title: 'A' });
            assert.deepStrictEqual(svc.list(7), [], 'old project list no longer shows the task');
            assert.deepStrictEqual(svc.list(9).map((t) => t.title), ['A', 'Z'], 'new project list shows it');
            assert.equal(svc.get(a.id).projectId, 9);
            assert.equal(cache.get('gen:project:7'), 2); assert.equal(cache.get('gen:project:9'), 2);`),
          t('update reads the current row from the store, not a stale cache', `${CACHE} ${STORE}
            const store = makeStore(); const cache = makeCache(); const svc = mod.createTaskService(store, cache);
            const a = svc.create({ projectId: 7, title: 'A' });
            cache.set('task:' + a.id, { id: a.id, projectId: 3, title: 'stale' });
            svc.list(7);
            svc.update(a.id, { projectId: 8 });
            assert.deepStrictEqual(svc.list(7), [], 'the real old project (7) was invalidated');
            assert.deepStrictEqual(svc.list(8).map((t) => t.id), [a.id]);`),
        ];
      })(),
      hints: [
        'Write gen(p) and bump(p) helpers around the gen:project: key.',
        'In update, read before from the store so a stale cache cannot hide the old project.',
        'Bump the old project always, and the new one only when projectId changed.',
      ],
      skills: ['caching', 'consistency'],
      explanation:
        'Item keys are deleted, list keys are versioned, and moves invalidate both sides. Reading the before image from the store (the source of truth) matters: if a stale cache said the task was in project 3, invalidating project 3 would leave project 7\'s list showing a task that has left.',
    }),
    writtenEx({
      slug: 'review-stale-bug',
      title: 'Bug report review: "my changes disappear"',
      format: 'incident',
      difficulty: 2,
      skills: ['system-design', 'caching'],
      prompt: code`
        Support forwards this report for a project tracker running 6 app servers, Postgres with 2 read replicas (typical lag 200 ms, spikes to 5 s) and Redis:

        > "I rename a task and press save. The page reloads with the OLD name. If I refresh a few times it eventually shows the new name. Also, when I move a task to another project, it shows up in BOTH project boards for up to 10 minutes."

        The code: \`PUT /tasks/:id\` updates the row on the primary, then runs \`redis.set('task:' + id, updatedTask)\`. \`GET /tasks/:id\` and the board query read from a random replica, and boards are cached in Redis under \`board:<projectId>\` with a 10-minute TTL.

        Write the investigation: the likely causes of each symptom, how you would confirm them, and the fixes (with tradeoffs).
      `,
      starter: 'Causes:\n\nHow to confirm:\n\nFixes:\n',
      solution: code`
        Causes: (1) Old name after save: the reload reads from a replica that has not applied the update yet (replication lag), and depending on the code path the replica read can also refill the cache with the old row. The set-on-write in Redis can also race with a concurrent reader that loaded the old row from a lagging replica and writes it after the update. (2) Task on both boards: board caches are keyed by project and never invalidated on writes; a move changes two boards, and both stay cached until the 10-minute TTL.
        How to confirm: log the replica's replay position and the commit position on writes; correlate stale reads with lag spikes; add cache hit/miss and key logging for task: and board: keys; reproduce with an artificial replica delay in staging.
        Fixes: (a) read-your-writes: after a write, store the commit position (or a version) in the session for a short window and route that user's reads to the primary or a replica that has caught up; (b) delete-on-write after commit instead of set-on-write, with a TTL as the backstop for the remaining race; (c) versioned board keys board:<projectId>:g<gen> where every task create/update/delete bumps the project's generation, and a move bumps both projects; (d) keep the TTL for memory, not correctness. Tradeoffs: more primary reads right after writes, orphaned board entries until eviction, and slightly more complex keys; all are cheaper than users losing trust in saves.
      `,
      rubric: rubric([
        ['replica-lag', 'Attributes the old name after save to replica lag and proposes read-your-writes routing.'],
        ['set-race', 'Explains why set-on-write races and replaces it with delete-after-commit plus a TTL backstop.'],
        ['list-invalidation', 'Identifies that board caches are never invalidated and that a move affects two boards.'],
        ['versioned-keys', 'Proposes generation keys (or explicit invalidation of both boards) for list caches.'],
        ['confirmation', 'Describes how to confirm each cause with logs, metrics or a staging reproduction.'],
      ]),
      hints: ['Two different symptoms usually mean two different causes.', 'Which caches are touched on write, and which are not?'],
      explanation:
        'Stale-data bugs come from layers that each look fine alone: replicas, item caches and list caches. The fixes are this lesson\'s rules: route by version for the writer, delete after commit, and version list keys by scope.',
    }),
  ],
);

// ---------- Lesson 2: webhooks, background jobs and the outbox ----------

const OUTBOX_SQL =
  'CREATE TABLE tasks(id INTEGER PRIMARY KEY, title TEXT NOT NULL, created_at INTEGER NOT NULL); ' +
  'CREATE TABLE outbox(id INTEGER PRIMARY KEY AUTOINCREMENT, topic TEXT NOT NULL, payload TEXT NOT NULL, created_at INTEGER NOT NULL, published_at INTEGER);';
const RETRY_RULES =
  'a status of 200-299 is success; 0 (network error/timeout), 408, 429 and 500-599 are retryable; any other status (for example 400, 404, 410) fails immediately without retrying';
const HMAC = "const { createHmac } = await import('node:crypto'); const sign = (secret, ts, body) => 't=' + ts + ',v1=' + createHmac('sha256', secret).update(ts + '.' + body).digest('hex');";

const webhooksJobs = lesson(
  'webhooks-jobs',
  'Webhooks, background jobs and the outbox',
  `
## What you already know

- **System Design Fundamentals** (async and queues): the transactional outbox, at-least-once delivery and idempotent consumers. This lesson **applies** it to a CRUD create rather than re-teaching it.
- **Web Security & Auth Fundamentals**: HMAC with \`node:crypto\`, and constant-time comparison with \`timingSafeEqual\`.
- **Events, Queues & Real-Time Apps**: retries, dead-letter queues, and why "exactly once" is really "at least once plus dedupe".
- **API Design & Data Contracts**: idempotency keys and versioned payloads.

## Side effects of CRUD

Creating a task should also: notify subscribers through **webhooks**, send an **email** to the assignee, update a **search index**, maybe start an **export**. None of these belong inside the request's database transaction (module 3), and none may be lost if the process crashes after the commit.

The pattern:

1. In the same transaction as the CRUD write, insert an **outbox** row (\`task.created\` + payload).
2. A relay drains the outbox in order and hands each event to its consumers (webhook dispatcher, job queue, search indexer), marking rows published.
3. Delivery is **at least once**, so every consumer must be idempotent: dedupe by event id.

## Webhooks done right

- **Sign** each delivery: \`HMAC-SHA256(secret, timestamp + '.' + body)\`, sent as \`t=<ts>,v1=<hex>\`. The receiver recomputes it, compares in constant time, and rejects timestamps outside a tolerance (replay protection).
- **Retry** failures with exponential backoff (\`base * 2^attempt\`, capped; add jitter in production), retrying only errors that may succeed later (timeouts, 429, 5xx), and give up into a dead-letter state after N attempts.
- **Dedupe** on the receiver by event id, because a delivery that timed out may have been processed.

In this lesson HTTP calls, clocks and queues are **simulated** with plain functions; the outbox uses real SQLite; signatures use real \`node:crypto\`.

### Worked example: signing a payload

\`\`\`js
import { createHmac } from 'node:crypto';
function signPayload(secret, timestamp, body) {
  const mac = createHmac('sha256', secret).update(timestamp + '.' + body).digest('hex');
  return 't=' + timestamp + ',v1=' + mac;
}
signPayload('whsec_test', 1760000000, '{"id":"evt_1"}');
// '${signRef('whsec_test', 1760000000, '{"id":"evt_1"}')}'
\`\`\`

The timestamp is part of the signed message, so an attacker cannot replay an old body with a fresh timestamp. The body is signed **exactly as sent** (the raw string), which is why receivers must verify before parsing and re-serializing JSON. The \`v1=\` prefix leaves room to rotate algorithms later.

### Common mistakes

- Sending webhooks or emails inside the database transaction (or before the commit).
- Comparing signatures with \`===\` (timing leak) or verifying a re-serialized body.
- Retrying 400s forever, or retrying 5xx with no backoff and no cap.
- Receivers that process duplicates twice (double emails, double charges).
`,
  [
    quiz({
      slug: 'quiz-sign-why',
      prompt: 'Why does a webhook signature cover the timestamp as well as the body, and why does the receiver check that timestamp?',
      options: [
        'So an attacker who captured a valid delivery cannot replay it later: the old timestamp falls outside the tolerance, and changing it breaks the signature',
        'So the receiver knows the sender\'s time zone',
        'Because HMAC requires a number in the input',
        'To compress the payload',
      ],
      answer: 0,
      hints: ['What can an attacker do with a captured request if only the body is signed?'],
      skills: ['idempotency'],
      explanation:
        'Signing proves who sent the body; signing the timestamp and enforcing a window (for example 5 minutes) bounds how long a captured request stays useful. Receiver dedupe by event id covers replays inside the window.',
    }),
    quiz({
      slug: 'quiz-timing-safe',
      prompt: 'Why should a receiver compare signatures with crypto.timingSafeEqual instead of ===?',
      options: [
        '=== can stop at the first differing byte, so timing leaks how much of a guess is right; timingSafeEqual takes constant time',
        '=== does not work reliably on strings longer than 64 characters, so long hex signatures can sometimes compare as equal by mistake',
        'timingSafeEqual also verifies the timestamp',
        'There is no difference for hex strings',
      ],
      answer: 0,
      hints: ['Recall the timing attacks discussion in Web Security & Auth Fundamentals.'],
      explanation:
        'Early-exit comparison lets an attacker discover a valid signature byte by byte by measuring response times. timingSafeEqual requires equal-length buffers, so check the length (or decode to fixed-size bytes) first.',
    }),
    quiz({
      slug: 'quiz-receiver-dedupe',
      prompt: 'A webhook delivery times out after the receiver has already processed it. The sender retries. What prevents a second "order shipped" email?',
      options: [
        'The receiver records processed event ids and acknowledges duplicates without processing them again',
        'The sender should never retry timeouts',
        'HTTPS guarantees exactly-once delivery',
        'The signature changes on every retry, so the receiver can ignore any delivery whose signature it has seen',
      ],
      answer: 0,
      hints: ['The sender cannot know whether the timed-out attempt was processed.'],
      skills: ['idempotency', 'reliability'],
      explanation:
        'At-least-once delivery plus idempotent receivers is the practical form of exactly-once processing (Events, Queues & Real-Time Apps). The event id is the idempotency key; it must stay the same across retries even though the signature timestamp changes.',
    }),
    quiz({
      slug: 'quiz-outbox-crud',
      prompt: 'POST /tasks inserts a task and then publishes task.created to the webhook queue. The process crashes between the commit and the publish. With an outbox, what happens instead?',
      options: [
        'The outbox row was committed with the task, so the relay publishes it after the restart; without it the event would be lost',
        'The task insert is rolled back automatically',
        'The event is published twice immediately',
        'The webhook is sent before the task is committed, so the receiver already has the event by the time the process crashes',
      ],
      answer: 0,
      hints: ['What is written in the same transaction as the task?'],
      skills: ['event-driven', 'reliability'],
      explanation:
        'The outbox (System Design Fundamentals) makes "the task exists" and "an event will be published" one atomic fact. The relay may publish an event twice after a crash, which is why consumers dedupe.',
    }),
    outputEx({
      slug: 'output-backoff',
      prompt: 'Predict exactly what this prints.',
      code: code`
        const base = 500, cap = 8000;
        const delays = [];
        for (let i = 0; i < 6; i++) delays.push(Math.min(cap, base * 2 ** i));
        console.log(delays.join(' '));
        console.log('total wait', delays.reduce((a, b) => a + b, 0));
      `,
      difficulty: 1,
      hints: ['Double each time, but never above 8000.'],
      skills: ['reliability'],
      explanation:
        'Exponential backoff doubles the wait (500, 1000, 2000, 4000, 8000) until the cap holds it at 8000. Seven attempts therefore span about 23.5 s; real dispatchers often stretch schedules over hours and add random jitter so many failed deliveries do not retry in lockstep.',
    }),
    fnEx({
      slug: 'sign-payload',
      title: 'Sign a webhook payload',
      prompt: code`
        Export \`signPayload(secret, timestamp, body)\` returning \`'t=<timestamp>,v1=<hex>'\` where \`hex\` is the HMAC-SHA256 of \`timestamp + '.' + body\` keyed with \`secret\`, as lowercase hex. Use \`createHmac\` from \`node:crypto\`.
      `,
      fn: 'signPayload',
      cases: [
        ['whsec_test', 1760000000, '{"id":"evt_1"}'],
        ['whsec_test', 1760000001, '{"id":"evt_1"}'],
        ['other_secret', 1760000000, '{"id":"evt_1"}'],
        ['s', 0, ''],
      ].map((args) => ({ args, expect: signRef(...args) })),
      starter: S('signPayload(secret, timestamp, body)'),
      solution: code`
        import { createHmac } from 'node:crypto';
        export function signPayload(secret, timestamp, body) {
          return 't=' + timestamp + ',v1=' + createHmac('sha256', secret).update(timestamp + '.' + body).digest('hex');
        }
      `,
      hints: ["createHmac('sha256', secret).update(message).digest('hex')", 'The message is timestamp + "." + body.'],
      skills: ['idempotency'],
      explanation:
        'Changing any of the secret, the timestamp or a single byte of the body produces a completely different MAC, which is what lets the receiver detect forgery and tampering. Only holders of the shared secret can produce a valid signature.',
    }),
    codeEx({
      slug: 'verify-signature',
      title: 'Verify a webhook on the receiver',
      prompt: code`
        Export \`verifySignature(secret, header, body, nowSec, toleranceSec = 300)\` returning \`{ ok: true }\` or \`{ ok: false, reason }\`:
        - parse \`header\` like \`'t=1760000000,v1=<64 hex chars>'\` (comma-separated \`key=value\` pairs, any order); if \`t\` is not an integer or \`v1\` is not exactly 64 hex characters → \`'malformed'\`;
        - if \`|nowSec - t| > toleranceSec\` → \`'expired'\`;
        - recompute HMAC-SHA256 of \`t + '.' + body\` with \`secret\` and compare the raw bytes with \`timingSafeEqual\` → \`'bad signature'\` if different.
      `,
      starter: S('verifySignature(secret, header, body, nowSec, toleranceSec = 300)'),
      solution: code`
        import { createHmac, timingSafeEqual } from 'node:crypto';
        export function verifySignature(secret, header, body, nowSec, toleranceSec = 300) {
          const parts = {};
          for (const kv of String(header).split(',')) {
            const i = kv.indexOf('=');
            if (i > 0) parts[kv.slice(0, i).trim()] = kv.slice(i + 1).trim();
          }
          const ts = Number(parts.t);
          if (!/^\\d+$/.test(parts.t ?? '') || !Number.isInteger(ts) || !/^[0-9a-f]{64}$/i.test(parts.v1 ?? '')) return { ok: false, reason: 'malformed' };
          if (Math.abs(nowSec - ts) > toleranceSec) return { ok: false, reason: 'expired' };
          const expected = createHmac('sha256', secret).update(ts + '.' + body).digest();
          if (!timingSafeEqual(expected, Buffer.from(parts.v1, 'hex'))) return { ok: false, reason: 'bad signature' };
          return { ok: true };
        }
      `,
      tests: [
        t('accepts valid deliveries', `${HMAC} assert.equal(typeof mod.verifySignature, 'function', 'export verifySignature');
          const body = '{"id":"evt_1","type":"task.created"}';
          assert.deepStrictEqual(mod.verifySignature('sec', sign('sec', 1000, body), body, 1000), { ok: true });
          assert.deepStrictEqual(mod.verifySignature('sec', sign('sec', 1000, body), body, 1300), { ok: true }, 'inside the tolerance');
          const [tp, vp] = sign('sec', 1000, body).split(',');
          assert.deepStrictEqual(mod.verifySignature('sec', vp + ',' + tp, body, 1000), { ok: true }, 'pairs in any order');
          assert.deepStrictEqual(mod.verifySignature('sec', sign('sec', 1000, body), body, 1010, 5), { ok: false, reason: 'expired' });`),
        t('rejects tampering, replays and garbage', `${HMAC}
          const body = '{"id":"evt_1","amount":100}';
          const h = sign('sec', 1000, body);
          assert.deepStrictEqual(mod.verifySignature('sec', h, '{"id":"evt_1","amount":999}', 1000), { ok: false, reason: 'bad signature' });
          assert.deepStrictEqual(mod.verifySignature('wrong', h, body, 1000), { ok: false, reason: 'bad signature' });
          assert.deepStrictEqual(mod.verifySignature('sec', h.replace('t=1000', 't=1001'), body, 1000), { ok: false, reason: 'bad signature' }, 'the timestamp is signed');
          assert.deepStrictEqual(mod.verifySignature('sec', h, body, 1301), { ok: false, reason: 'expired' });
          assert.deepStrictEqual(mod.verifySignature('sec', h, body, 699), { ok: false, reason: 'expired' });
          for (const bad of ['', 'v1=abc', 't=1000', 't=abc,v1=' + 'a'.repeat(64), 't=1000,v1=' + 'a'.repeat(63), 't=1000,v1=' + 'g'.repeat(64)])
            assert.deepStrictEqual(mod.verifySignature('sec', bad, body, 1000), { ok: false, reason: 'malformed' }, 'malformed: ' + bad);`),
      ],
      hints: ['Parse the pairs into an object first and validate both fields.', 'Check the timestamp window before computing the HMAC.', "Compare digest() bytes with Buffer.from(v1, 'hex') using timingSafeEqual."],
      skills: ['idempotency', 'crud-validation'],
      explanation:
        'Validating the format first guarantees both buffers are 32 bytes, so timingSafeEqual cannot throw. Verifying the raw body string (before JSON.parse) matters: re-serializing parsed JSON can reorder keys or change spacing and break a valid signature.',
    }),
    fnEx({
      slug: 'retry-schedule',
      title: 'An exponential backoff schedule',
      prompt: code`
        Export \`retrySchedule(maxAttempts, baseMs, capMs)\` returning the delays (ms) to wait **between** attempts: \`maxAttempts - 1\` numbers where delay \`i\` (from 0) is \`min(capMs, baseMs * 2 ** i)\`. Return \`[]\` when \`maxAttempts <= 1\`.
      `,
      fn: 'retrySchedule',
      cases: [
        { args: [5, 1000, 60000], expect: [1000, 2000, 4000, 8000] },
        { args: [7, 500, 8000], expect: [500, 1000, 2000, 4000, 8000, 8000] },
        { args: [1, 1000, 5000], expect: [] },
        { args: [3, 60000, 3600000], expect: [60000, 120000] },
      ],
      starter: S('retrySchedule(maxAttempts, baseMs, capMs)'),
      solution: code`
        export function retrySchedule(maxAttempts, baseMs, capMs) {
          const out = [];
          for (let i = 0; i < maxAttempts - 1; i++) out.push(Math.min(capMs, baseMs * 2 ** i));
          return out;
        }
      `,
      hints: ['Loop i from 0 to maxAttempts - 2.', "Each delay is baseMs * 2 ** i passed through Math.min with capMs; a maxAttempts of 1 or less never enters the loop."],
      skills: ['reliability'],
      explanation:
        'The schedule is pure data, which makes it easy to show to customers ("we retry for up to 3 days") and to test. Production dispatchers add jitter on top (System Design Fundamentals) so a failed endpoint is not hit by thousands of synchronized retries.',
    }),
    codeEx({
      slug: 'deliver',
      title: 'Deliver with retries and a dead-letter state',
      reviewOf: ref(M, 'webhooks-jobs', 'dispatch'),
      prompt:
        'Export `deliver(send, clock, { maxAttempts, baseMs, capMs })`. `send(attempt)` performs one simulated HTTP attempt (attempt counts from 1) and returns a status code; ' +
        RETRY_RULES +
        '.\n\nRecord each attempt in `log` as `{ attempt, at: clock.now(), status }`. Between attempts call `clock.advance(min(capMs, baseMs * 2 ** (attempt - 1)))`. Return `{ state, attempts, log }` where `state` is `\'delivered\'`, `\'failed\'` (non-retryable status) or `\'dead\'` (all attempts used).',
      starter: S('deliver(send, clock, { maxAttempts, baseMs, capMs })'),
      solution: code`
        export function deliver(send, clock, { maxAttempts, baseMs, capMs }) {
          const log = [];
          for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            const status = send(attempt);
            log.push({ attempt, at: clock.now(), status });
            if (status >= 200 && status < 300) return { state: 'delivered', attempts: attempt, log };
            const retryable = status === 0 || status === 408 || status === 429 || (status >= 500 && status < 600);
            if (!retryable) return { state: 'failed', attempts: attempt, log };
            if (attempt < maxAttempts) clock.advance(Math.min(capMs, baseMs * 2 ** (attempt - 1)));
          }
          return { state: 'dead', attempts: maxAttempts, log };
        }
      `,
      tests: [
        t('retries transient failures with backoff', `${CLOCK} assert.equal(typeof mod.deliver, 'function', 'export deliver');
          const clock = makeClock(0); const statuses = [500, 0, 429, 204];
          const r = mod.deliver((n) => statuses[n - 1], clock, { maxAttempts: 5, baseMs: 1000, capMs: 3000 });
          assert.deepStrictEqual(r, { state: 'delivered', attempts: 4, log: [{ attempt: 1, at: 0, status: 500 }, { attempt: 2, at: 1000, status: 0 }, { attempt: 3, at: 3000, status: 429 }, { attempt: 4, at: 6000, status: 204 }] });`),
        t('fails fast and goes dead', `${CLOCK}
          const c1 = makeClock(100);
          assert.deepStrictEqual(mod.deliver(() => 410, c1, { maxAttempts: 5, baseMs: 1000, capMs: 3000 }), { state: 'failed', attempts: 1, log: [{ attempt: 1, at: 100, status: 410 }] });
          assert.equal(c1.now(), 100, 'no waiting after a permanent failure');
          const c2 = makeClock(0);
          const r = mod.deliver(() => 503, c2, { maxAttempts: 3, baseMs: 10, capMs: 1000 });
          assert.equal(r.state, 'dead'); assert.equal(r.attempts, 3);
          assert.deepStrictEqual(r.log.map((l) => l.at), [0, 10, 30]);
          assert.equal(c2.now(), 30, 'no sleep after the last attempt');
          assert.equal(mod.deliver(() => 408, makeClock(0), { maxAttempts: 2, baseMs: 1, capMs: 1 }).state, 'dead');
          assert.equal(mod.deliver(() => 400, makeClock(0), { maxAttempts: 2, baseMs: 1, capMs: 1 }).state, 'failed');`),
        t("the cap, other 2xx codes, and 600 is not retryable", `${CLOCK} const clock = makeClock(0); const st = [500, 500, 500, 201]; assert.deepStrictEqual(mod.deliver((n) => st[n - 1], clock, { maxAttempts: 5, baseMs: 1000, capMs: 1500 }).log.map((l) => l.at), [0, 1000, 2500, 4000]); assert.equal(mod.deliver(() => 299, makeClock(0), { maxAttempts: 3, baseMs: 1, capMs: 1 }).state, 'delivered'); assert.equal(mod.deliver(() => 300, makeClock(0), { maxAttempts: 3, baseMs: 1, capMs: 1 }).state, 'failed'); assert.deepStrictEqual(mod.deliver(() => 600, makeClock(0), { maxAttempts: 3, baseMs: 1, capMs: 1 }), { state: 'failed', attempts: 1, log: [{ attempt: 1, at: 0, status: 600 }] });`),
      ],
      hints: ['Classify the status: success, retryable or permanent.', 'Advance the clock only if another attempt will follow.'],
      skills: ['reliability'],
      explanation:
        'Distinguishing retryable from permanent failures avoids hammering an endpoint that will never accept the request (410 Gone means "stop"). The dead state is the dead-letter queue: the delivery is kept for inspection and manual replay instead of silently dropped.',
    }),
    codeEx({
      slug: 'receiver',
      title: 'An idempotent webhook receiver',
      prompt: code`
        Export \`makeReceiver(handler)\` returning \`{ receive(event) }\` for events \`{ id, type, data }\`:
        - if \`event.id\` was already processed, return \`'duplicate'\` without calling \`handler\`;
        - otherwise call \`handler(event)\`; if it throws, do **not** mark the id (so a retry can process it) and rethrow;
        - on success mark the id and return \`'processed'\`.
        (A real receiver would store processed ids in its database, ideally in the same transaction as the handler's writes.)
      `,
      starter: S('makeReceiver(handler)'),
      solution: code`
        export function makeReceiver(handler) {
          const seen = new Set();
          return {
            receive(event) {
              if (seen.has(event.id)) return 'duplicate';
              handler(event);
              seen.add(event.id);
              return 'processed';
            },
          };
        }
      `,
      tests: [
        t('dedupes by event id', `assert.equal(typeof mod.makeReceiver, 'function', 'export makeReceiver');
          const handled = []; const r = mod.makeReceiver((e) => handled.push(e.id));
          assert.equal(r.receive({ id: 'evt_1', type: 'task.created', data: {} }), 'processed');
          assert.equal(r.receive({ id: 'evt_1', type: 'task.created', data: {} }), 'duplicate');
          assert.equal(r.receive({ id: 'evt_2', type: 'task.created', data: {} }), 'processed');
          assert.deepStrictEqual(handled, ['evt_1', 'evt_2']);`),
        t('a failed attempt can be retried', `
          let fail = true; const handled = [];
          const r = mod.makeReceiver((e) => { if (fail) throw new Error('db down'); handled.push(e.id); });
          assert.throws(() => r.receive({ id: 'evt_9', type: 'x', data: {} }), /db down/);
          fail = false;
          assert.equal(r.receive({ id: 'evt_9', type: 'x', data: {} }), 'processed');
          assert.equal(r.receive({ id: 'evt_9', type: 'x', data: {} }), 'duplicate');
          assert.deepStrictEqual(handled, ['evt_9']);`),
        t("receivers are independent and get the event itself", "const seen = []; const a = mod.makeReceiver((e) => seen.push(e)); const b = mod.makeReceiver(() => {}); const ev = { id: 'x', type: 't', data: { n: 1 } }; assert.equal(a.receive(ev), 'processed'); assert.equal(b.receive(ev), 'processed', 'b has its own memory'); assert.equal(seen[0], ev); assert.equal(a.receive({ id: 'y', type: 't', data: {} }), 'processed');"),
      ],
      hints: ["The receiver has to remember which event ids it has finished; a Set created inside makeReceiver works.", 'Check the Set first; add to it only after the handler returns.'],
      skills: ['idempotency', 'closures'],
      explanation:
        'Marking after success is what makes retries safe in both directions: duplicates of a processed event are ignored, while an event whose processing failed is still accepted when the sender retries. Marking before calling the handler would silently drop events whenever the handler crashed.',
    }),
    codeEx({
      slug: 'outbox-create',
      title: 'The outbox applied to a CRUD create',
      prompt:
        'The tests create:\n\n```sql\nCREATE TABLE tasks(id INTEGER PRIMARY KEY, title TEXT NOT NULL, created_at INTEGER NOT NULL);\nCREATE TABLE outbox(id INTEGER PRIMARY KEY AUTOINCREMENT, topic TEXT NOT NULL, payload TEXT NOT NULL,\n  created_at INTEGER NOT NULL, published_at INTEGER);\n```\n\n' +
        'As in System Design Fundamentals, export:\n' +
        "- `createTask(db, clock, { title })`: in one transaction insert the task (`created_at = clock.now()`) and an outbox row with topic `'task.created'` and payload `JSON.stringify({ id, title })`; return the task id; roll back on error;\n" +
        '- `drainOutbox(db, clock, publish)`: for unpublished rows in id order, call `publish({ id, topic, payload })` (payload parsed); after each successful call set `published_at = clock.now()`; if `publish` throws, stop and leave that row unpublished. Return the number published.',
      starter: S('createTask(db, clock, { title })') + '\n' + S('drainOutbox(db, clock, publish)'),
      solution: code`
        export function createTask(db, clock, { title }) {
          db.exec('BEGIN');
          try {
            const now = clock.now();
            const id = Number(db.prepare('INSERT INTO tasks(title, created_at) VALUES (?, ?)').run(title, now).lastInsertRowid);
            db.prepare("INSERT INTO outbox(topic, payload, created_at) VALUES ('task.created', ?, ?)").run(JSON.stringify({ id, title }), now);
            db.exec('COMMIT');
            return id;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
        export function drainOutbox(db, clock, publish) {
          let n = 0;
          const mark = db.prepare('UPDATE outbox SET published_at = ? WHERE id = ?');
          for (const row of db.prepare('SELECT id, topic, payload FROM outbox WHERE published_at IS NULL ORDER BY id').all()) {
            try {
              publish({ id: row.id, topic: row.topic, payload: JSON.parse(row.payload) });
            } catch {
              break;
            }
            mark.run(clock.now(), row.id);
            n++;
          }
          return n;
        }
      `,
      tests: [
        t('creates and relays in order', `${withSchema(OUTBOX_SQL)} ${CLOCK} assert.equal(typeof mod.createTask, 'function', 'export createTask'); assert.equal(typeof mod.drainOutbox, 'function', 'export drainOutbox');
          const clock = makeClock(100);
          const a = mod.createTask(db, clock, { title: 'Write spec' }); clock.advance(1);
          const b = mod.createTask(db, clock, { title: 'Review spec' });
          assert.deepStrictEqual(plain(db.prepare('SELECT topic, payload, created_at, published_at FROM outbox ORDER BY id').all()), [
            { topic: 'task.created', payload: JSON.stringify({ id: a, title: 'Write spec' }), created_at: 100, published_at: null },
            { topic: 'task.created', payload: JSON.stringify({ id: b, title: 'Review spec' }), created_at: 101, published_at: null },
          ]);
          const got = []; clock.set(500);
          assert.equal(mod.drainOutbox(db, clock, (e) => got.push(e)), 2);
          assert.deepStrictEqual(plain(got.map((e) => [e.topic, e.payload.title])), [['task.created', 'Write spec'], ['task.created', 'Review spec']]);
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM outbox WHERE published_at = 500').get().n, 2);
          assert.equal(mod.drainOutbox(db, clock, () => { throw new Error('should not be called'); }), 0);`),
        t('no event without a task, and failed publishes are retried', `${withSchema(OUTBOX_SQL)} ${CLOCK}
          const clock = makeClock(1);
          assert.throws(() => mod.createTask(db, clock, { title: null }), /NOT NULL/);
          ${USABLE}
          assert.equal(db.prepare('SELECT COUNT(*) AS n FROM outbox').get().n, 0, 'a failed create emits nothing');
          mod.createTask(db, clock, { title: 'one' }); mod.createTask(db, clock, { title: 'two' }); mod.createTask(db, clock, { title: 'three' });
          let calls = 0;
          assert.equal(mod.drainOutbox(db, clock, (e) => { calls++; if (e.payload.title === 'two') throw new Error('broker down'); }), 1);
          assert.equal(calls, 2, 'stop at the first failure to keep order');
          const got = [];
          assert.equal(mod.drainOutbox(db, clock, (e) => got.push(e.payload.title)), 2);
          assert.deepStrictEqual(got, ['two', 'three']);`),
        t("publish receives the outbox id and the parsed payload", `${withSchema(OUTBOX_SQL)} ${CLOCK} const clock = makeClock(3); assert.equal(mod.drainOutbox(db, clock, () => { throw new Error('nothing to publish'); }), 0); const id = mod.createTask(db, clock, { title: 'x' }); const got = []; assert.equal(mod.drainOutbox(db, clock, (e) => got.push(e)), 1); assert.deepStrictEqual(plain(got), [{ id: 1, topic: 'task.created', payload: { id, title: 'x' } }]); assert.equal(db.prepare('SELECT published_at FROM outbox').get().published_at, 3);`),
      ],
      hints: ['The task insert and the outbox insert share one BEGIN/COMMIT.', 'In drainOutbox, mark a row only after publish returns; break on the first throw.'],
      skills: ['event-driven', 'sql-transactions'],
      explanation:
        'This is System Design Fundamentals\' outbox applied to an ordinary create: a task never exists without its event, and an event never exists without its task. Stopping at the first failure preserves order per outbox; a crash between publish and mark causes a re-publish, which receivers dedupe by id.',
    }),
    fnEx({
      slug: 'jobs-for-event',
      title: 'Turn CRUD events into background jobs',
      prompt: code`
        Export \`jobsFor(event)\` mapping an event \`{ type, data }\` to background jobs, each with a dedupe \`key\` so a re-delivered event does not enqueue twice:
        - \`'user.created'\` \`{ userId, email }\` → \`[{ type: 'email', template: 'welcome', to: email, key: 'welcome:<userId>' }]\`;
        - \`'task.assigned'\` \`{ taskId, assigneeId, actorId, assigneeEmail }\` → \`[]\` if the assignee assigned themselves, else \`[{ type: 'email', template: 'assigned', to: assigneeEmail, key: 'assigned:<taskId>:<assigneeId>' }]\`;
        - \`'export.requested'\` \`{ exportId, rows, chunkSize }\` → \`[{ type: 'export', key: 'export:<exportId>', chunks: max(1, ceil(rows / chunkSize)) }]\`;
        - \`'project.deleted'\` \`{ projectId }\` → \`[{ type: 'cleanup', key: 'cleanup:project:<projectId>' }, { type: 'webhook', key: 'webhook:project.deleted:<projectId>' }]\`;
        - anything else → \`[]\`.
      `,
      fn: 'jobsFor',
      cases: [
        { args: [{ type: 'user.created', data: { userId: 7, email: 'ana@x.com' } }], expect: [{ type: 'email', template: 'welcome', to: 'ana@x.com', key: 'welcome:7' }] },
        { args: [{ type: 'task.assigned', data: { taskId: 42, assigneeId: 'u2', actorId: 'u1', assigneeEmail: 'ben@x.com' } }], expect: [{ type: 'email', template: 'assigned', to: 'ben@x.com', key: 'assigned:42:u2' }] },
        { args: [{ type: 'task.assigned', data: { taskId: 42, assigneeId: 'u1', actorId: 'u1', assigneeEmail: 'ana@x.com' } }], expect: [] },
        { args: [{ type: 'export.requested', data: { exportId: 'ex1', rows: 25001, chunkSize: 5000 } }], expect: [{ type: 'export', key: 'export:ex1', chunks: 6 }] },
        { args: [{ type: 'export.requested', data: { exportId: 'ex2', rows: 0, chunkSize: 5000 } }], expect: [{ type: 'export', key: 'export:ex2', chunks: 1 }] },
        { args: [{ type: 'project.deleted', data: { projectId: 9 } }], expect: [{ type: 'cleanup', key: 'cleanup:project:9' }, { type: 'webhook', key: 'webhook:project.deleted:9' }] },
        { args: [{ type: 'task.viewed', data: {} }], expect: [] },
      ],
      starter: S('jobsFor(event)'),
      solution: code`
        export function jobsFor(event) {
          const d = event.data;
          switch (event.type) {
            case 'user.created':
              return [{ type: 'email', template: 'welcome', to: d.email, key: 'welcome:' + d.userId }];
            case 'task.assigned':
              return d.assigneeId === d.actorId ? [] : [{ type: 'email', template: 'assigned', to: d.assigneeEmail, key: 'assigned:' + d.taskId + ':' + d.assigneeId }];
            case 'export.requested':
              return [{ type: 'export', key: 'export:' + d.exportId, chunks: Math.max(1, Math.ceil(d.rows / d.chunkSize)) }];
            case 'project.deleted':
              return [{ type: 'cleanup', key: 'cleanup:project:' + d.projectId }, { type: 'webhook', key: 'webhook:project.deleted:' + d.projectId }];
            default:
              return [];
          }
        }
      `,
      hints: ['One switch on event.type.', 'Keys are built only from stable ids, never from timestamps.'],
      skills: ['event-driven', 'idempotency'],
      explanation:
        'Deriving jobs from events keeps request handlers thin: they write data and an outbox row, and this pure function decides the follow-up work. Deterministic keys let the job queue drop duplicates when the relay re-delivers an event after a crash.',
    }),
    fnEx({
      slug: 'export-chunk',
      title: 'A resumable CSV export chunk',
      prompt: code`
        Big exports run as background jobs in chunks so a crash resumes instead of restarting. Export \`exportChunk(rows, offset, chunkSize, columns)\` returning \`{ csv, nextOffset, done }\`:
        - take \`rows.slice(offset, offset + chunkSize)\`; each row becomes one CSV line of the \`columns\` values joined by commas;
        - include the header line (the column names) only when \`offset === 0\`;
        - escape a value that contains a comma, a double quote or a newline by wrapping it in double quotes and doubling inner quotes; \`null\`/\`undefined\` become empty;
        - \`csv\` joins the lines with \`'\\n'\`; \`nextOffset = offset + rows taken\`; \`done = nextOffset >= rows.length\`.
      `,
      fn: 'exportChunk',
      cases: (() => {
        const rows = [
          { id: 1, title: 'Plain', owner: 'ana' },
          { id: 2, title: 'Has, comma', owner: null },
          { id: 3, title: 'Say "hi"', owner: 'ben' },
          { id: 4, title: 'Two\nlines', owner: 'cy' },
        ];
        const cols = ['id', 'title', 'owner'];
        return [
          { args: [rows, 0, 2, cols], expect: { csv: 'id,title,owner\n1,Plain,ana\n2,"Has, comma",', nextOffset: 2, done: false } },
          { args: [rows, 2, 2, cols], expect: { csv: '3,"Say ""hi""",ben\n4,"Two\nlines",cy', nextOffset: 4, done: true } },
          { args: [rows, 3, 10, ['owner', 'id']], expect: { csv: 'cy,4', nextOffset: 4, done: true } },
          { args: [[], 0, 5, ['id']], expect: { csv: 'id', nextOffset: 0, done: true } },
        ];
      })(),
      starter: S('exportChunk(rows, offset, chunkSize, columns)'),
      solution: code`
        const cell = (v) => {
          if (v === null || v === undefined) return '';
          const s = String(v);
          return /[",\\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
        };
        export function exportChunk(rows, offset, chunkSize, columns) {
          const slice = rows.slice(offset, offset + chunkSize);
          const lines = slice.map((r) => columns.map((c) => cell(r[c])).join(','));
          if (offset === 0) lines.unshift(columns.map(cell).join(','));
          const nextOffset = offset + slice.length;
          return { csv: lines.join('\\n'), nextOffset, done: nextOffset >= rows.length };
        }
      `,
      hints: ['Write a cell(v) escaper first.', 'Prepend the header only for the first chunk.'],
      skills: ['data-transformation'],
      explanation:
        'Each chunk is a pure function of (rows, offset), so a job runner can store nextOffset after each chunk and resume after a crash or deploy, the same cursor idea as the backfills in module 4. Correct CSV escaping matters because exported titles are user input.',
    }),
    codeEx({
      slug: 'dispatch',
      title: 'Challenge: a signed webhook dispatcher',
      difficulty: 3,
      prompt:
        'Export `dispatch(events, subscriptions, send, clock, { maxAttempts, baseMs, capMs })` (a plain-JS simulation of a webhook service):\n' +
        '- `events` are `{ id, type, data }` in outbox order; `subscriptions` are `{ id, url, secret, types }`;\n' +
        '- for each event, for each subscription (in order) whose `types` includes `event.type`: the body is `JSON.stringify({ id, type, data })` of the event; each attempt calls `send(url, headers, body)` with headers `{ \'webhook-id\': event.id, \'webhook-signature\': signature }` where the signature is `\'t=<ts>,v1=<hex HMAC-SHA256 of ts + "." + body with the subscription secret>\'` and `ts = Math.floor(clock.now() / 1000)` **at that attempt** (retries are re-signed);\n' +
        '- retry policy: ' + RETRY_RULES + '; between attempts `clock.advance(min(capMs, baseMs * 2 ** (attempt - 1)))`;\n' +
        "- return a log `[{ eventId, subId, state, attempts }]` with `state` `'delivered'`, `'failed'` or `'dead'`.",
      starter: S('dispatch(events, subscriptions, send, clock, { maxAttempts, baseMs, capMs })'),
      solution: code`
        import { createHmac } from 'node:crypto';
        export function dispatch(events, subscriptions, send, clock, { maxAttempts, baseMs, capMs }) {
          const log = [];
          for (const event of events) {
            const body = JSON.stringify({ id: event.id, type: event.type, data: event.data });
            for (const sub of subscriptions) {
              if (!sub.types.includes(event.type)) continue;
              let state = 'dead';
              let attempts = 0;
              for (let attempt = 1; attempt <= maxAttempts; attempt++) {
                attempts = attempt;
                const ts = Math.floor(clock.now() / 1000);
                const sig = 't=' + ts + ',v1=' + createHmac('sha256', sub.secret).update(ts + '.' + body).digest('hex');
                const status = send(sub.url, { 'webhook-id': event.id, 'webhook-signature': sig }, body);
                if (status >= 200 && status < 300) { state = 'delivered'; break; }
                const retryable = status === 0 || status === 408 || status === 429 || (status >= 500 && status < 600);
                if (!retryable) { state = 'failed'; break; }
                if (attempt < maxAttempts) clock.advance(Math.min(capMs, baseMs * 2 ** (attempt - 1)));
              }
              log.push({ eventId: event.id, subId: sub.id, state, attempts });
            }
          }
          return log;
        }
      `,
      tests: [
        t('signs, routes and retries', `${CLOCK} ${HMAC} assert.equal(typeof mod.dispatch, 'function', 'export dispatch');
          const clock = makeClock(1760000000000);
          const subs = [
            { id: 'sub_a', url: 'https://a.example/hook', secret: 'sec_a', types: ['task.created', 'task.deleted'] },
            { id: 'sub_b', url: 'https://b.example/hook', secret: 'sec_b', types: ['task.created'] },
            { id: 'sub_c', url: 'https://c.example/hook', secret: 'sec_c', types: ['task.deleted'] },
          ];
          const events = [{ id: 'evt_1', type: 'task.created', data: { id: 1, title: 'A' } }, { id: 'evt_2', type: 'task.deleted', data: { id: 1 } }];
          const seen = []; let bFails = 2;
          const send = (url, headers, body) => {
            const secret = { 'https://a.example/hook': 'sec_a', 'https://b.example/hook': 'sec_b', 'https://c.example/hook': 'sec_c' }[url];
            const ts = Math.floor(clock.now() / 1000);
            assert.equal(headers['webhook-signature'], sign(secret, ts, body), 'signature must match ' + url + ' at ts ' + ts);
            assert.equal(headers['webhook-id'], JSON.parse(body).id);
            seen.push([url[8], JSON.parse(body).id, ts]);
            if (url.includes('b.') && bFails-- > 0) return 503;
            if (url.includes('c.')) return 410;
            return 200;
          };
          const log = mod.dispatch(events, subs, send, clock, { maxAttempts: 4, baseMs: 2000, capMs: 10000 });
          assert.deepStrictEqual(log, [
            { eventId: 'evt_1', subId: 'sub_a', state: 'delivered', attempts: 1 },
            { eventId: 'evt_1', subId: 'sub_b', state: 'delivered', attempts: 3 },
            { eventId: 'evt_2', subId: 'sub_a', state: 'delivered', attempts: 1 },
            { eventId: 'evt_2', subId: 'sub_c', state: 'failed', attempts: 1 },
          ]);
          assert.deepStrictEqual(seen.filter((s) => s[0] === 'b').map((s) => s[2]), [1760000000, 1760000002, 1760000006], 'retries are re-signed with the current time');
          assert.equal(JSON.stringify(seen.map((s) => s[1])), JSON.stringify(['evt_1', 'evt_1', 'evt_1', 'evt_1', 'evt_2', 'evt_2']));`),
        t('dead letters and exact bodies', `${CLOCK} ${HMAC}
          const clock = makeClock(0); const bodies = [];
          const log = mod.dispatch([{ id: 'e', type: 't', data: { n: 1 } }], [{ id: 's', url: 'u', secret: 'k', types: ['t'] }, { id: 'skip', url: 'v', secret: 'k', types: ['other'] }], (url, h, body) => { bodies.push(body); return 0; }, clock, { maxAttempts: 3, baseMs: 1000, capMs: 1500 });
          assert.deepStrictEqual(log, [{ eventId: 'e', subId: 's', state: 'dead', attempts: 3 }]);
          assert.deepStrictEqual(bodies, Array(3).fill('{"id":"e","type":"t","data":{"n":1}}'));
          assert.equal(clock.now(), 2500);`),
        t("whole-second timestamps and no matching subscriptions", `${CLOCK} ${HMAC} const clock = makeClock(1999); const got = []; const body = '{"id":"e","type":"x","data":null}'; const log = mod.dispatch([{ id: 'e', type: 'x', data: null }], [{ id: 's', url: 'u', secret: 'k', types: ['x'] }], (url, h, b) => { got.push([url, h['webhook-id'], h['webhook-signature'], b]); return 204; }, clock, { maxAttempts: 2, baseMs: 1, capMs: 1 }); assert.deepStrictEqual(log, [{ eventId: 'e', subId: 's', state: 'delivered', attempts: 1 }]); assert.deepStrictEqual(got, [['u', 'e', sign('k', 1, body), body]]); assert.deepStrictEqual(mod.dispatch([{ id: 'e', type: 'y', data: 1 }], [{ id: 's', url: 'u', secret: 'k', types: ['x'] }], () => { throw new Error('no send expected'); }, clock, { maxAttempts: 2, baseMs: 1, capMs: 1 }), []);`),
      ],
      hints: [
        'Build the body once per event; loop over matching subscriptions.',
        'Inside the attempt loop: compute ts from the clock, sign, send, classify the status.',
        'Reuse the retry policy from deliver: advance the clock only before another attempt.',
      ],
      skills: ['reliability', 'idempotency'],
      explanation:
        'The dispatcher composes this lesson\'s pieces: the outbox order, HMAC signatures that receivers can verify, re-signing on each retry so the timestamp stays inside the receiver\'s tolerance, a stable event id for receiver dedupe, and a retry policy that ends in delivered, failed or dead. A real service would persist each attempt in a delivery log and run subscriptions in parallel so one slow endpoint does not delay the others.',
    }),
    writtenEx({
      slug: 'review-inline-side-effects',
      title: 'Design review: side effects in the request handler',
      format: 'pr-review',
      difficulty: 2,
      skills: ['system-design', 'event-driven'],
      prompt: code`
        A PR adds integrations to task creation in a project tracker:

        \`\`\`js
        app.post('/tasks', auth, async (req, res) => {
          await db.run('BEGIN');
          const task = await tasks.insert(req.auth.tenantId, req.body);
          for (const hook of await webhooks.forTenant(req.auth.tenantId)) {
            await fetch(hook.url, { method: 'POST', body: JSON.stringify(task) });   // no signature, no retry
          }
          await mailer.send(task.assigneeEmail, 'You were assigned', task.title);
          await searchIndex.add(task.id, task.title);
          await db.run('COMMIT');
          res.status(201).json(task);
        });
        \`\`\`

        Customers report slow task creation when one of their webhook endpoints is down, receivers report duplicate deliveries after timeouts, and a security review asks how receivers know a webhook is genuine.
        Write a review: the defects with concrete failure scenarios, and the design you would accept.
      `,
      starter: 'Defects:\n\nAccepted design:\n\nTests I would require:\n',
      solution: code`
        Defects:
        1. Network calls inside the transaction: a slow or dead webhook endpoint holds the transaction (and locks) open and makes task creation slow for the whole tenant; a timeout in fetch fails the request after side effects already happened.
        2. Side effects before commit: if COMMIT fails or the process crashes before it, webhooks and the email describe a task that does not exist. Simply moving them after COMMIT is not enough either: a crash between the commit and the calls loses the events entirely.
        3. No signature: receivers cannot verify the sender, so anyone can forge task events. Sign with HMAC-SHA256 over timestamp.body using a per-subscription secret, include a stable event id, and document verification (tolerance window, constant-time compare).
        4. No retries or dead-lettering: one failed delivery is lost forever. Retries with exponential backoff and a cap, only for 408/429/5xx/network errors, then a dead state with manual replay.
        5. Duplicates: there is no event id, so receivers cannot dedupe retries; include webhook-id and ask receivers to store processed ids.
        6. Sequential delivery: one slow subscriber delays the others and the user's response.
        Accepted design: in one transaction insert the task and an outbox row (task.created, payload with a versioned schema). Respond 201 immediately. A relay drains the outbox and fans out to a webhook dispatcher (per subscription, signed, retried, logged), an email job keyed assigned:<taskId>:<assigneeId>, and a search-index job. Consumers are idempotent by event id or job key.
        Tests: a dead endpoint does not slow POST /tasks; a failed create emits no outbox row; a crash between commit and relay still delivers after restart; signatures verify with the subscriber's secret and fail when the body changes; a timed-out delivery retried twice is processed once by a deduping receiver.
      `,
      rubric: rubric([
        ['no-network-in-tx', 'Moves webhooks, email and indexing out of the transaction and the request path, citing latency and lock time.'],
        ['outbox', 'Uses an outbox row in the same transaction so events are neither lost nor sent for rolled-back tasks.'],
        ['signatures', 'Requires HMAC signatures with a timestamp, per-subscription secret and receiver verification guidance.'],
        ['retries-dlq', 'Adds backoff retries for retryable failures only and a dead-letter state.'],
        ['dedupe', 'Adds a stable event id and idempotent consumers or job keys.'],
        ['tests', 'Names tests for slow endpoints, rollback, crash recovery, signature verification and duplicates.'],
      ]),
      hints: ['What happens to POST /tasks latency when hook.url hangs for 30 s?', 'What does a receiver need to verify and dedupe a delivery?'],
      explanation:
        'Inline side effects are the most common integration bug in CRUD apps. The accepted design is the module in one picture: commit data plus an outbox row, then deliver asynchronously with signatures, retries, dead letters and idempotent consumers.',
    }),
  ],
);

export default module_(M, 'Side effects and integrations', [cacheInvalidation, webhooksJobs]);
