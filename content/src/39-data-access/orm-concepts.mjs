import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, DB, SPY, SEED_MD, J } from './_da.mjs';

const M = 'orm-concepts';

// ---------- Lesson 1: identity map ----------

const identityMap = lesson('identity-map', 'The identity map', `
## One row, one object

Load user 1 twice through a plain repository and you get two separate objects. Change the name on one and the other still shows the old name. Later, when both are saved, the last write wins and the first change disappears.

An **identity map** fixes this inside one unit of work (usually one request). It is a cache keyed by **table plus id**. Before querying, the session checks the map; after loading, it stores the object. Every caller in that request then shares one object per row.

Benefits:

- **Consistency**: there is only one in-memory version of each row per request.
- **Fewer queries**: the second \`find(1)\` costs nothing.
- **Change tracking** becomes possible, because there is exactly one object to watch (next lesson).

### Worked example: a session with an identity map

\`\`\`js
function createSession(db) {
  const map = new Map();
  return {
    findUser(id) {
      const key = 'users:' + id;
      if (map.has(key)) return map.get(key);
      const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
      const user = row ? { ...row } : null;
      if (user) map.set(key, user);
      return user;
    },
  };
}
\`\`\`

The key includes the table name, so \`users:1\` and \`posts:1\` never collide. A hit returns the stored object without a query. A miss queries, copies the null-prototype row into a plain object, and stores it. Missing rows are not stored, so a row inserted later in the request can still be found.

## Scope matters

An identity map is **per session**, not global. A process-wide map would serve stale rows forever and leak data between users. Create a new session per request and drop it at the end.

### Common mistakes

- Keying by id alone, so \`find("posts", 1)\` returns user 1.
- Mixing \`1\` and \`"1"\` (route params are strings) and getting two objects for one row.
- Keeping the map alive across requests, turning it into an unbounded, never-invalidated cache.
- Writing to the database without updating the cached object, so the rest of the request reads stale data.
`, [
  quiz({
    slug: 'quiz-two-copies',
    prompt: 'Without an identity map, a request loads user 1 in two places, sets `a.displayName = "A"` on the first copy and `b.email = "b@x.io"` on the second, then saves both copies with full-row UPDATEs. What ends up in the database?',
    options: [
      'Only the email change, because the second save writes its stale displayName over the first',
      'Both changes, because the database merges the two UPDATE statements column by column for you',
      'Only the displayName change',
      'An error, because the row was loaded twice',
    ],
    answer: 0,
    hints: ['Each copy writes every column it holds.'],
    explanation: 'Each copy carries its own version of every column. The second full-row save writes back the old display name, silently undoing the first change. One shared object per row (an identity map) means both edits land on the same object.',
  }),
  outputEx({
    slug: 'output-identity',
    title: 'Same row, same object?',
    code: code`
      let loads = 0;
      const table = { 1: { id: 1, name: 'Ada' } };
      const load = (id) => { loads++; return { ...table[id] }; };
      const a = load(1);
      const b = load(1);
      console.log(a === b, loads);
      const map = new Map();
      const find = (id) => { if (!map.has(id)) map.set(id, load(id)); return map.get(id); };
      const c = find(1);
      const d = find(1);
      c.name = 'Countess';
      console.log(c === d, d.name, loads);
    `,
    hints: ['`load` builds a new object on every call.', '`find` only calls `load` on a miss.'],
    explanation: 'Plain loading makes two different objects and two loads. Through the map, the first `find` loads (the third load overall) and the second is a hit returning the same object, so the rename is visible through `d`.',
  }),
  stepsEx({
    slug: 'worked-identity-map',
    title: 'Building an identity map',
    prompt: 'Goal: make `session.find("users", id)` return one shared object per row for the length of a request.',
    steps: [
      { text: 'Start with a `Map` in the session. On `find`, compute a key and check the map before running SQL.',
        question: 'Which key is safe for `find("users", 1)`?', options: ['`"users:1"`', '`1`', '`"1"`'], answer: 0 },
      { text: 'The key must include the table, or posts and users with the same id collide. A route might pass `"1"` while code passes `1`, so normalize with `String(id)` too: `"users:" + String(id)`.',
        question: 'The row does not exist. Should the session store `null` under the key?', options: ['No, so a row inserted later in the request can still be found', 'Yes, so the next lookup of that id can skip the query entirely', 'Store `undefined`'], answer: 0 },
      { text: 'Caching "missing" would hide rows created later in the same request. Store only real entities.',
        question: 'Where should the map live?', options: ['In the session object created per request', 'In a module-level variable shared by all requests', 'In the database'], answer: 0 },
      { text: 'A per-request session gives consistency and fewer queries without becoming a stale global cache. When the request ends, the session and its map are garbage collected.' },
    ],
    hints: ['Think about collisions, missing rows, and lifetime.'],
    explanation: 'The three design decisions for an identity map are the key (table plus normalized id), what to cache (only found rows), and the lifetime (one unit of work).',
  }),
  codeEx({
    slug: 'identity-map-class',
    title: 'An identity map',
    difficulty: 1,
    prompt: 'Export `createIdentityMap()` returning an object with `get(type, id)` (the entity or `undefined`), `set(type, id, entity)` (stores and returns the entity), `has(type, id)`, `delete(type, id)` (returns whether something was removed), `clear()`, and `size()` (total entities across all types). Entities of different types never collide, and ids `1` and `"1"` refer to the same entity.',
    starter: S('createIdentityMap()'),
    solution: code`
      export function createIdentityMap() {
        const types = new Map();
        const bucket = (type) => {
          if (!types.has(type)) types.set(type, new Map());
          return types.get(type);
        };
        return {
          get: (type, id) => types.get(type)?.get(String(id)),
          set(type, id, entity) {
            bucket(type).set(String(id), entity);
            return entity;
          },
          has: (type, id) => types.get(type)?.has(String(id)) ?? false,
          delete: (type, id) => types.get(type)?.delete(String(id)) ?? false,
          clear: () => types.clear(),
          size: () => [...types.values()].reduce((n, m) => n + m.size, 0),
        };
      }
    `,
    tests: [
      t('stores per type and normalizes ids', `${has('createIdentityMap')}
        const map = mod.createIdentityMap();
        const ada = { id: 1, name: 'Ada' };
        const post = { id: 1, title: 'Notes' };
        assert.strictEqual(map.set('users', 1, ada), ada);
        map.set('posts', 1, post);
        assert.strictEqual(map.get('users', '1'), ada);
        assert.strictEqual(map.get('posts', 1), post);
        assert.strictEqual(map.get('comments', 1), undefined);
        assert.equal(map.has('users', 1), true);
        assert.equal(map.has('users', 2), false);
        assert.equal(map.size(), 2);`),
      t('delete and clear', `${has('createIdentityMap')}
        const map = mod.createIdentityMap();
        map.set('users', 1, {}); map.set('users', 2, {}); map.set('posts', 1, {});
        assert.equal(map.delete('users', '2'), true);
        assert.equal(map.delete('users', 2), false);
        assert.equal(map.delete('tags', 1), false);
        assert.equal(map.size(), 2);
        map.clear();
        assert.equal(map.size(), 0);
        assert.equal(map.has('posts', 1), false);`),
    ],
    hints: ['A Map of Maps (type, then id) keeps types apart.', 'Convert every id with `String(id)` before using it as a key.'],
    explanation: 'Nesting by type makes collisions impossible, and normalizing ids means a route parameter `"1"` and a numeric foreign key `1` find the same object. The identity map is just this small structure; the value comes from consulting it on every load.',
    skills: ['caching'],
  }),
  codeEx({
    slug: 'cached-finder',
    title: 'A finder with an identity map',
    prompt: SEED_MD + '\n\nExport `createUserFinder(db)` returning `{ find(id) }`. `find` returns `{ id, email, displayName }` for the user or `null`. Repeated calls for the same id must return the **same object** and run only one query. Missing users are not cached: each `find` of a missing id queries again.',
    starter: S('createUserFinder(db)'),
    solution: code`
      export function createUserFinder(db) {
        const map = new Map();
        return {
          find(id) {
            const key = String(id);
            if (map.has(key)) return map.get(key);
            const row = db.prepare('SELECT id, email, display_name FROM users WHERE id = ?').get(id);
            if (!row) return null;
            const user = { id: row.id, email: row.email, displayName: row.display_name };
            map.set(key, user);
            return user;
          },
        };
      }
    `,
    tests: [
      t('same object, one query per id', `${has('createUserFinder')}${DB}${SPY}
        const s = spy(db);
        const finder = mod.createUserFinder(s);
        const a = finder.find(2);
        const b = finder.find(2);
        assert.deepStrictEqual(a, { id: 2, email: 'grace@example.com', displayName: 'Grace Hopper' });
        assert.strictEqual(a, b, 'expected the same object');
        finder.find(1);
        assert.equal(s.log.length, 2);`),
      t('missing ids are not cached', `${has('createUserFinder')}${DB}${SPY}
        const s = spy(db);
        const finder = mod.createUserFinder(s);
        assert.strictEqual(finder.find(9), null);
        db.prepare("INSERT INTO users (id, email, display_name, created_at) VALUES (9, 'new@example.com', 'New', 't')").run();
        assert.deepStrictEqual(finder.find(9), { id: 9, email: 'new@example.com', displayName: 'New' });
        assert.equal(s.log.length, 2);`),
      t('each finder has its own cache', `${has('createUserFinder')}${DB}${SPY}
        const s = spy(db);
        const f1 = mod.createUserFinder(s);
        const f2 = mod.createUserFinder(s);
        const a = f1.find(1);
        const b = f2.find(1);
        assert.notStrictEqual(a, b, 'separate finders must not share objects');
        assert.notStrictEqual(f1.find(4), a);
        assert.strictEqual(f1.find(1), a);
        assert.equal(s.log.length, 3);`),
    ],
    hints: ['Keep a `Map` inside the closure created by `createUserFinder`.', 'Return early on a cache hit, before preparing any SQL.'],
    explanation: 'The finder consults its map before SQL and stores only found rows. Because the map lives in the closure of one finder, its lifetime is whatever scope you create the finder in, ideally a single request.',
    skills: ['caching', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-find',
    title: 'Assemble an identity-mapped find',
    prompt: 'Arrange the lines into a session `find(id)` method that checks the identity map first and caches only rows it actually finds.',
    lines: [
      'find(id) {',
      "  const key = 'users:' + id;",
      '  if (this.map.has(key)) return this.map.get(key);',
      "  const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id);",
      '  const entity = row ? { ...row } : null;',
      '  if (entity) this.map.set(key, entity);',
      '  return entity;',
      '}',
    ],
    distractors: ['  this.map.set(key, entity);'],
    hints: ['Check the map before running SQL.', 'Only store real entities.'],
    explanation: 'The map lookup must come before the query, or every call still hits the database. The guarded `set` keeps `null` out of the map, which the unguarded distractor would store.',
    skills: ['caching'],
  }),
  spotEx({
    slug: 'spot-identity-key',
    title: 'The post that turned into a user',
    prompt: 'In one request, `session.find("users", 1)` runs first. Then `session.find("posts", 1).title` is `undefined`, and the object has an `email` field. Click the buggy line.',
    code: code`
      function createSession(db) {
        const map = new Map();
        return {
          find(table, id) {
            if (!['users', 'posts'].includes(table)) throw new Error('unknown table');
            const key = String(id);
            if (map.has(key)) return map.get(key);
            const row = db.prepare('SELECT * FROM ' + table + ' WHERE id = ?').get(id);
            if (row) map.set(key, { ...row });
            return map.get(key) ?? null;
          },
        };
      }`,
    bugLines: [6],
    hints: ['What distinguishes user 1 from post 1 in the map?'],
    explanation: 'Line 6 keys the map by id only, so `posts:1` and `users:1` share the key `"1"` and the second lookup returns the cached user. The key must include the table: `table + ":" + id`. Note the table name in the SQL is safe because line 5 allowlists it.',
    skills: ['debugging', 'caching'],
  }),
  fillEx({
    slug: 'fill-identity-scope',
    title: 'Identity map rules',
    mode: 'text',
    prompt: 'Fill in the rules for an identity map.',
    template: 'The map key combines the ___ name and the id. The map lives for one request (one unit of work); a process-wide map would serve ___ data. Rows that were not found are ___ cached.',
    blanks: [['table', 'type', 'entity'], ['stale', 'outdated', 'old'], ['not', 'never']],
    hints: ['Think about what happens to a cached row when another request updates it.'],
    explanation: 'Table plus id identifies a row. A request-scoped lifetime keeps the cache consistent without invalidation logic, and skipping misses lets rows created during the request be found.',
    skills: ['caching'],
  }),
  codeEx({
    slug: 'find-many-cached',
    title: 'Batch loading through the map',
    prompt: SEED_MD + '\n\nExport `findMany(db, cache, ids)`. `cache` is a `Map` from numeric user id to user object `{ id, email, displayName }`. Return users for `ids` in first-appearance order (deduplicated), skipping missing ids. Ids already in `cache` must not be queried; load all the others with **one** `IN (...)` query (no query at all if every id is cached), and add the loaded users to `cache`. Cached objects are returned as is (same identity).',
    starter: S('findMany(db, cache, ids)'),
    solution: code`
      export function findMany(db, cache, ids) {
        const unique = [...new Set(ids)];
        const missing = unique.filter((id) => !cache.has(id));
        if (missing.length) {
          const marks = missing.map(() => '?').join(', ');
          const rows = db.prepare('SELECT id, email, display_name FROM users WHERE id IN (' + marks + ')').all(...missing);
          for (const r of rows) cache.set(r.id, { id: r.id, email: r.email, displayName: r.display_name });
        }
        return unique.filter((id) => cache.has(id)).map((id) => cache.get(id));
      }
    `,
    tests: [
      t('queries only the uncached ids, once', `${has('findMany')}${DB}${SPY}
        const s = spy(db);
        const ada = { id: 1, email: 'cached', displayName: 'Cached Ada' };
        const cache = new Map([[1, ada]]);
        const got = mod.findMany(s, cache, [4, 1, 2, 4, 99]);
        assert.deepStrictEqual(got.map((u) => u.id), [4, 1, 2]);
        assert.strictEqual(got[1], ada, 'cached objects are reused');
        assert.equal(s.log.length, 1);
        assert.ok(!/IN \\(\\?, \\?, \\?, \\?/.test(s.log[0]), 'only ids 4, 2, 99 should be queried');
        assert.deepStrictEqual(cache.get(4), { id: 4, email: 'margaret@example.com', displayName: 'Margaret Hamilton' });`),
      t('fully cached means zero queries', `${has('findMany')}${DB}${SPY}
        const s = spy(db);
        const cache = new Map();
        const first = mod.findMany(s, cache, [2, 1]);
        const again = mod.findMany(s, cache, [1, 2]);
        assert.equal(s.log.length, 1);
        assert.strictEqual(again[0], first[1]);`),
      t('missing ids are not cached and are asked for again', `${has('findMany')}${DB}${SPY}
        const s = spy(db);
        const cache = new Map();
        assert.deepStrictEqual(mod.findMany(s, cache, [99]), []);
        assert.deepStrictEqual(mod.findMany(s, cache, [99]), []);
        assert.equal(s.log.length, 2);
        assert.equal(cache.has(99), false);
        assert.deepStrictEqual(mod.findMany(s, cache, []), []);
        assert.equal(s.log.length, 2);`),
    ],
    hints: ['Split the ids into cached and missing first.', 'After the query, every found id is in the cache, so build the result from the cache.'],
    explanation: 'This combines two ideas: the identity map avoids re-loading rows the request already has, and the IN query loads the rest in one round trip. ORMs do exactly this when you load a list of related records.',
    skills: ['caching', 'data-transformation'],
  }),
  codeEx({
    slug: 'write-through-rename',
    title: 'Keep the map in sync on writes',
    prompt: SEED_MD + '\n\nExport `renameUser(db, cache, id, displayName)`. `cache` is a `Map` from user id to user objects held by the current request. Run the UPDATE, and if a row changed and the user is in `cache`, update the cached object **in place** so everyone holding it sees the new name. Return `true` if a row changed, else `false` (and leave the cache alone).',
    starter: S('renameUser(db, cache, id, displayName)'),
    solution: code`
      export function renameUser(db, cache, id, displayName) {
        const info = db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(displayName, id);
        if (info.changes !== 1) return false;
        const cached = cache.get(id);
        if (cached) cached.displayName = displayName;
        return true;
      }
    `,
    tests: [
      t('updates database and cached object', `${has('renameUser')}${DB}
        const grace = { id: 2, email: 'grace@example.com', displayName: 'Grace Hopper' };
        const cache = new Map([[2, grace]]);
        const heldElsewhere = cache.get(2);
        assert.equal(mod.renameUser(db, cache, 2, 'Amazing Grace'), true);
        assert.equal(heldElsewhere.displayName, 'Amazing Grace');
        assert.strictEqual(cache.get(2), grace, 'same object, updated in place');
        assert.equal(plain(db.prepare('SELECT display_name FROM users WHERE id = 2').get()).display_name, 'Amazing Grace');`),
      t('uncached and missing users', `${has('renameUser')}${DB}
        const cache = new Map();
        assert.equal(mod.renameUser(db, cache, 4, 'Margaret H.'), true);
        assert.equal(cache.size, 0, 'do not add entries on write');
        const ghost = { id: 99, displayName: 'Ghost' };
        cache.set(99, ghost);
        assert.equal(mod.renameUser(db, cache, 99, 'Still Ghost'), false);
        assert.equal(ghost.displayName, 'Ghost');`),
      t('only the cached object for that id changes, and other fields stay', `${has('renameUser')}${DB}
        const ada = { id: 1, email: 'ada@example.com', displayName: 'Ada Lovelace', role: 'x' };
        const grace = { id: 2, email: 'grace@example.com', displayName: 'Grace Hopper' };
        const cache = new Map([[1, ada], [2, grace]]);
        assert.equal(mod.renameUser(db, cache, 1, 'Countess'), true);
        assert.deepStrictEqual(ada, { id: 1, email: 'ada@example.com', displayName: 'Countess', role: 'x' });
        assert.equal(grace.displayName, 'Grace Hopper');
        assert.deepStrictEqual(db.prepare('SELECT display_name FROM users WHERE id IN (1, 2) ORDER BY id').all().map((r) => r.display_name), ['Countess', 'Grace Hopper']);`),
    ],
    hints: ['Check `changes` before touching the cache.', 'Mutate the cached object; do not replace it with a new one.'],
    explanation: 'An identity map is only trustworthy if writes keep it in sync. Mutating the cached object (rather than replacing it) matters because other code in the request holds references to that exact object.',
    skills: ['caching'],
  }),
  codeEx({
    slug: 'session-identity-challenge',
    title: 'Challenge: a multi-table session',
    difficulty: 3,
    prompt: SEED_MD + '\n\nExport `createSession(db, { tables })` where `tables` is the allowlist of table names. Return:\n\n' +
      '- `find(table, id)`: the row as a plain object (all columns, as stored) or `null`. One object per row per session; ids `1` and `"1"` are the same row. Unknown tables throw.\n' +
      '- `findAll(table, ids)`: rows in first-appearance order, deduplicated, missing skipped; uncached ids are loaded with **one** query (none if all cached).\n' +
      '- `refresh(entity)`: re-read the entity\'s row (the session remembers which table each entity came from) and copy the fresh columns onto the **same** object; return it. If the row is gone, evict it and return `null`. Throw for objects the session did not load.\n' +
      '- `evict(entity)`: forget it, so the next `find` loads a new object.',
    starter: S('createSession(db, { tables })'),
    solution: code`
      export function createSession(db, { tables }) {
        const allowed = new Set(tables);
        const map = new Map();
        const origin = new WeakMap();
        const check = (table) => {
          if (!allowed.has(table)) throw new Error('unknown table: ' + table);
        };
        const key = (table, id) => table + ':' + String(id);
        const remember = (table, row) => {
          const entity = { ...row };
          map.set(key(table, row.id), entity);
          origin.set(entity, table);
          return entity;
        };
        return {
          find(table, id) {
            check(table);
            const k = key(table, id);
            if (map.has(k)) return map.get(k);
            const row = db.prepare('SELECT * FROM ' + table + ' WHERE id = ?').get(id);
            return row ? remember(table, row) : null;
          },
          findAll(table, ids) {
            check(table);
            const unique = [...new Map(ids.map((id) => [String(id), id])).values()];
            const missing = unique.filter((id) => !map.has(key(table, id)));
            if (missing.length) {
              const rows = db.prepare('SELECT * FROM ' + table + ' WHERE id IN (' + missing.map(() => '?').join(', ') + ')').all(...missing);
              for (const row of rows) remember(table, row);
            }
            return unique.filter((id) => map.has(key(table, id))).map((id) => map.get(key(table, id)));
          },
          refresh(entity) {
            const table = origin.get(entity);
            if (!table) throw new Error('entity not managed by this session');
            const row = db.prepare('SELECT * FROM ' + table + ' WHERE id = ?').get(entity.id);
            if (!row) {
              map.delete(key(table, entity.id));
              origin.delete(entity);
              return null;
            }
            return Object.assign(entity, row);
          },
          evict(entity) {
            const table = origin.get(entity);
            if (!table) return;
            map.delete(key(table, entity.id));
            origin.delete(entity);
          },
        };
      }
    `,
    tests: [
      t('find shares objects per table and id', `${has('createSession')}${DB}${SPY}
        const s = spy(db);
        const session = mod.createSession(s, { tables: ['users', 'posts'] });
        const u = session.find('users', 1);
        assert.equal(u.display_name, 'Ada Lovelace');
        assert.strictEqual(session.find('users', '1'), u);
        assert.equal(session.find('posts', 1).title, 'Notes on the Engine');
        assert.strictEqual(session.find('users', 42), null);
        assert.equal(s.log.length, 3);
        assert.equal(Object.getPrototypeOf(u), Object.prototype, 'entities are plain objects');
        assert.throws(() => session.find('comments', 1));
        assert.throws(() => session.find('users; DROP TABLE users', 1));`),
      t('findAll batches only the uncached ids', `${has('createSession')}${DB}${SPY}
        const s = spy(db);
        const session = mod.createSession(s, { tables: ['posts'] });
        const p2 = session.find('posts', 2);
        const list = session.findAll('posts', [4, 2, '4', 1, 77]);
        assert.deepStrictEqual(list.map((p) => p.id), [4, 2, 1]);
        assert.strictEqual(list[1], p2);
        assert.equal(s.log.length, 2);
        session.findAll('posts', [1, 2, 4]);
        assert.equal(s.log.length, 2, 'all cached: no query');`),
      t('refresh updates in place; evict forgets', `${has('createSession')}${DB}
        const session = mod.createSession(db, { tables: ['users'] });
        const grace = session.find('users', 2);
        db.prepare("UPDATE users SET display_name = 'Admiral' WHERE id = 2").run();
        assert.equal(session.find('users', 2).display_name, 'Grace Hopper', 'cached until refreshed');
        assert.strictEqual(session.refresh(grace), grace);
        assert.equal(grace.display_name, 'Admiral');
        session.evict(grace);
        const again = session.find('users', 2);
        assert.notStrictEqual(again, grace);
        const fresh2 = mod.createSession(db, { tables: ['users'] });
        db.prepare("INSERT INTO users (id, email, display_name, created_at) VALUES (8, 'x@example.com', 'X', 't')").run();
        const x = fresh2.find('users', 8);
        db.prepare('DELETE FROM users WHERE id = 8').run();
        assert.strictEqual(fresh2.refresh(x), null);
        assert.strictEqual(fresh2.find('users', 8), null);
        assert.throws(() => fresh2.refresh({ id: 1 }));`),
    ],
    hints: ['Use a `WeakMap` from entity to table name so `refresh` knows where each object came from.', '`Object.assign(entity, row)` updates in place, keeping every reference valid.', 'Dedupe ids by `String(id)` so `4` and `"4"` count once.'],
    explanation: 'This is the core of an ORM session: one object per row, batched loading, and the ability to refresh or evict. The WeakMap holds per-entity metadata without adding fields to the entity and without keeping evicted entities alive.',
    skills: ['caching', 'closures'],
  }),
  codeEx({
    slug: 'deduping-loader',
    title: 'An identity map for an async API',
    reviewOf: ref(M, 'identity-map', 'session-identity-challenge'),
    prompt: 'The same idea works for a remote API. Export `createUserLoader(fetchUser)`. `fetchUser(id)` returns a Promise of a user object (or `null`). Return `{ load(id), forget(id) }`:\n\n' +
      '- `load(id)` returns a Promise of the user. Concurrent and later calls for the same id (with `1` and `"1"` equal) share **one** `fetchUser` call and resolve to the same object.\n' +
      '- If `fetchUser` rejects, every waiting caller gets the rejection, and the failure is **not** cached: the next `load` tries again.\n' +
      '- `forget(id)` drops the cached entry so the next `load` fetches again.',
    starter: S('createUserLoader(fetchUser)'),
    solution: code`
      export function createUserLoader(fetchUser) {
        const cache = new Map();
        return {
          load(id) {
            const key = String(id);
            if (!cache.has(key)) {
              const promise = Promise.resolve().then(() => fetchUser(id));
              promise.catch(() => {
                if (cache.get(key) === promise) cache.delete(key);
              });
              cache.set(key, promise);
            }
            return cache.get(key);
          },
          forget(id) {
            cache.delete(String(id));
          },
        };
      }
    `,
    tests: [
      t('concurrent loads share one fetch', `${has('createUserLoader')}
        let calls = 0;
        const loader = mod.createUserLoader(async (id) => { calls++; await null; return { id: Number(id), name: 'U' + id }; });
        const [a, b, c] = await Promise.all([loader.load(1), loader.load('1'), loader.load(1)]);
        assert.equal(calls, 1);
        assert.strictEqual(a, b);
        assert.strictEqual(b, c);
        assert.strictEqual(await loader.load(1), a);
        await loader.load(2);
        assert.equal(calls, 2);
        loader.forget('1');
        const d = await loader.load(1);
        assert.equal(calls, 3);
        assert.notStrictEqual(d, a);`),
      t('failures reach all waiters and are not cached', `${has('createUserLoader')}
        let calls = 0;
        const loader = mod.createUserLoader(async (id) => { calls++; await null; if (calls === 1) throw new Error('timeout'); return { id }; });
        const results = await Promise.allSettled([loader.load(5), loader.load(5)]);
        assert.deepStrictEqual(results.map((r) => r.status), ['rejected', 'rejected']);
        assert.equal(calls, 1);
        assert.deepStrictEqual(await loader.load(5), { id: 5 });
        assert.equal(calls, 2);`),
      t('null is a cached result; forget starts a fresh fetch', `${has('createUserLoader')}
        let calls = 0;
        const loader = mod.createUserLoader(async (id) => { calls++; await null; return Number(id) === 7 ? null : { id: Number(id) }; });
        assert.strictEqual(await loader.load(7), null);
        assert.strictEqual(await loader.load('7'), null);
        assert.equal(calls, 1, 'null is a result, not a failure');
        const p1 = loader.load(1);
        loader.forget(1);
        const p2 = loader.load(1);
        assert.deepStrictEqual(await p1, { id: 1 });
        assert.deepStrictEqual(await p2, { id: 1 });
        assert.equal(calls, 3);`),
    ],
    hints: ['Cache the **promise**, not the resolved value, so concurrent callers share it.', 'On rejection, delete the entry, but only if it is still the same promise.'],
    explanation: 'Caching the in-flight promise is the async version of an identity map: one fetch, one object, shared by everyone in the scope. Evicting failures keeps a transient error from becoming a permanent one. The identity check in the catch handler avoids deleting a newer entry created after `forget`.',
    skills: ['caching', 'async-control-flow'],
  }),
]);

// ---------- Lesson 2: unit of work ----------

const unitOfWork = lesson('unit-of-work', 'Unit of work and dirty tracking', `
## Collect changes, then write once

With a plain repository, every \`save()\` is its own statement, and a request that changes five objects runs five writes, maybe outside any transaction. A **unit of work** inverts that. During the request you just change objects. At the end you call \`commit()\` (or \`flush()\`), and the unit of work:

1. figures out what changed,
2. writes all inserts, updates, and deletes,
3. inside **one transaction**, so either everything lands or nothing does.

## Dirty tracking with snapshots

How does it know what changed? When an entity is loaded, the unit of work stores a **snapshot**: a deep copy of its fields. At commit time it compares each tracked entity with its snapshot. Only changed fields go into the UPDATE.

### Worked example: computing changes

\`\`\`js
const snapshots = new WeakMap();

function track(entity) {
  snapshots.set(entity, structuredClone(entity));
}

function changes(entity) {
  const before = snapshots.get(entity);
  const out = {};
  for (const key of Object.keys(entity)) {
    if (JSON.stringify(entity[key]) !== JSON.stringify(before[key])) out[key] = entity[key];
  }
  return out;
}
\`\`\`

\`track\` stores a deep copy, so later edits to the entity (even \`entity.tags.push(...)\`) do not touch the snapshot. \`changes\` compares field by field; \`JSON.stringify\` makes arrays compare by content. The result is exactly the set of columns to update.

## Commit order

Foreign keys constrain the order: insert parents before children, delete children before parents. A simple, common rule is **inserts, then updates, then deletes**, each in the order they were registered.

### Common mistakes

- Storing the entity itself as its snapshot (\`snapshots.set(e, e)\`). The comparison is then always equal and nothing is ever saved.
- A shallow snapshot (\`{ ...e }\`) with array fields: pushing into \`tags\` mutates the snapshot too.
- Writing every column on update. You lose the main benefit, and you overwrite concurrent changes to columns you never touched.
- Committing outside a transaction, so a failure halfway leaves half the changes saved.
`, [
  flashcard({
    slug: 'card-unit-of-work',
    front: 'What three lists does a unit of work keep, and when does it write them?',
    back: 'New objects to **insert**, changed (dirty) objects to **update**, and removed objects to **delete**. It writes them all at `commit()`, inside a single transaction.',
    explanation: 'Deferring writes to one commit gives atomicity and lets the unit of work order statements correctly and skip unchanged objects.',
  }),
  quiz({
    slug: 'quiz-snapshot',
    prompt: 'Why does a unit of work store a snapshot when it loads an entity?',
    options: [
      'So it can compare at commit time and update only the fields that changed',
      'So it can restore the entity if the user presses undo',
      'So it can skip the SELECT next time',
      'Because the database requires the old values of every column in each UPDATE it runs',
    ],
    answer: 0,
    hints: ['What does commit need to know about each tracked entity?'],
    explanation: 'Without the snapshot there is nothing to compare against, so the unit of work would have to write every loaded entity in full. The snapshot turns "what changed?" into a field-by-field comparison.',
  }),
  fnEx({
    slug: 'diff-fields',
    title: 'Diff an entity against its snapshot',
    prompt: 'Export `diffFields(snapshot, current)` returning an object with the **current** value of every key whose value differs between the two (compare with `JSON.stringify`, so arrays and nested objects compare by content). Consider keys from both objects; a key missing from `current` reports `null`. Unchanged entities give `{}`. Keys appear in this order: keys of `current` first, then keys only in `snapshot`.',
    fn: 'diffFields',
    cases: [
      { args: [{ id: 1, title: 'A', views: 3 }, { id: 1, title: 'B', views: 3 }], expect: { title: 'B' } },
      { args: [{ id: 1, tags: ['a'] }, { id: 1, tags: ['a', 'b'] }], expect: { tags: ['a', 'b'] } },
      { args: [{ id: 1, tags: ['a'] }, { id: 1, tags: ['a'] }], expect: {} },
      { args: [{ id: 1, deleted_at: null }, { id: 1, deleted_at: '2026-06-01', note: 'x' }], expect: { deleted_at: '2026-06-01', note: 'x' } },
      { args: [{ id: 1, legacy: 'x' }, { id: 1 }], expect: { legacy: null } },
    ],
    starter: S('diffFields(snapshot, current)'),
    solution: code`
      export function diffFields(snapshot, current) {
        const out = {};
        const keys = [...new Set([...Object.keys(current), ...Object.keys(snapshot)])];
        for (const key of keys) {
          if (JSON.stringify(snapshot[key]) !== JSON.stringify(current[key])) out[key] = current[key] ?? null;
        }
        return out;
      }
    `,
    hints: ['Build the union of keys with a `Set`.', '`JSON.stringify(["a"]) === JSON.stringify(["a"])` is true, while `["a"] === ["a"]` is false.'],
    explanation: 'Comparing serialized values catches array and object changes that `===` would miss (or falsely report). The union of keys catches fields that were added or removed. The result is exactly what an UPDATE needs.',
    skills: ['data-transformation'],
  }),
  stepsEx({
    slug: 'worked-commit-order',
    title: 'Ordering a commit',
    prompt: 'A request creates post P (new), adds comment C on P (new), edits user U\'s name, and removes old comment D. Plan the commit.',
    steps: [
      { text: 'The unit of work holds: new = [P, C], dirty = [U] (snapshot differs on `display_name`), removed = [D]. Everything runs between `BEGIN` and `COMMIT`.',
        question: 'Can C be inserted before P?', options: ['No, C\'s post_id must reference an existing post', 'Yes, order never matters inside a single transaction', 'Only if C is deleted first'], answer: 0 },
      { text: 'With foreign keys enforced, inserting C first fails because P does not exist yet. Inserting in registration order (P, then C) works, and P\'s new id must be written into C\'s `post_id` before C is inserted.',
        question: 'What does the UPDATE for U contain?', options: ['Only `display_name`', 'Every column of the users table', 'Nothing; updates run at the next request'], answer: 0 },
      { text: 'Only changed columns: `UPDATE users SET display_name = ? WHERE id = ?`. Untouched columns are not overwritten, which also avoids clobbering a concurrent change to, say, `email`.',
        question: 'The DELETE of D fails with a constraint error. What happens to P, C, and U?', options: ['All rolled back; the database is unchanged', 'P and C stay, U rolls back', 'Everything before the failure is saved and stays committed'], answer: 0 },
      { text: 'The failure triggers `ROLLBACK`, undoing the inserts and the update. The unit of work rethrows the error and keeps its pending lists, so the caller can fix the problem and commit again.' },
    ],
    hints: ['Foreign keys and transactions decide the answers.'],
    explanation: 'A unit of work is a small planner: it orders writes to satisfy constraints, writes only what changed, and wraps everything in one transaction so the database never sees half a request.',
  }),
  codeEx({
    slug: 'change-tracker',
    title: 'A change tracker',
    prompt: 'Export `createChangeTracker()` returning:\n\n' +
      '- `track(entity)`: store a **deep** snapshot (use `structuredClone`).\n' +
      '- `changes(entity)`: an object of fields whose current value differs from the snapshot (compare with `JSON.stringify`; keys from the entity, then snapshot-only keys reported as `null`). Throw if the entity is not tracked.\n' +
      '- `isDirty(entity)`: `true` if `changes` is non-empty.\n' +
      '- `accept(entity)`: take a fresh snapshot (after a successful save).',
    starter: S('createChangeTracker()'),
    solution: code`
      export function createChangeTracker() {
        const snapshots = new WeakMap();
        const changes = (entity) => {
          if (!snapshots.has(entity)) throw new Error('entity is not tracked');
          const before = snapshots.get(entity);
          const out = {};
          for (const key of new Set([...Object.keys(entity), ...Object.keys(before)])) {
            if (JSON.stringify(before[key]) !== JSON.stringify(entity[key])) out[key] = entity[key] ?? null;
          }
          return out;
        };
        return {
          track: (entity) => { snapshots.set(entity, structuredClone(entity)); },
          changes,
          isDirty: (entity) => Object.keys(changes(entity)).length > 0,
          accept: (entity) => { snapshots.set(entity, structuredClone(entity)); },
        };
      }
    `,
    tests: [
      t('detects scalar and nested changes', `${has('createChangeTracker')}
        const tr = mod.createChangeTracker();
        const post = { id: 1, title: 'A', tags: ['x'] };
        tr.track(post);
        assert.equal(tr.isDirty(post), false);
        post.tags.push('y');
        assert.deepStrictEqual(tr.changes(post), { tags: ['x', 'y'] }, 'array mutation must be detected (deep snapshot)');
        post.title = 'B';
        assert.deepStrictEqual(tr.changes(post), { title: 'B', tags: ['x', 'y'] });
        assert.equal(tr.isDirty(post), true);`),
      t('accept resets; untracked throws', `${has('createChangeTracker')}
        const tr = mod.createChangeTracker();
        const u = { id: 2, name: 'Grace' };
        tr.track(u);
        u.name = 'Amazing Grace';
        tr.accept(u);
        assert.deepStrictEqual(tr.changes(u), {});
        u.name = 'Grace';
        assert.deepStrictEqual(tr.changes(u), { name: 'Grace' }, 'reverting after accept is a change');
        assert.throws(() => tr.changes({ id: 3 }));`),
      t('removed keys report null; snapshots belong to objects, not ids', `${has('createChangeTracker')}
        const tr = mod.createChangeTracker();
        const a = { id: 1, note: 'x' };
        const b = { id: 1, note: 'x' };
        tr.track(a);
        tr.track(b);
        delete a.note;
        assert.deepStrictEqual(tr.changes(a), { note: null });
        assert.deepStrictEqual(tr.changes(b), {});
        assert.equal(tr.isDirty(b), false);
        assert.throws(() => tr.changes({ id: 1, note: 'x' }), undefined, 'an untracked object with the same id is still untracked');`),
    ],
    hints: ['Keep snapshots in a `WeakMap` keyed by entity.', '`structuredClone` copies nested arrays, so pushes do not leak into the snapshot.'],
    explanation: 'A deep snapshot is what makes in-place mutations like `tags.push()` detectable. The WeakMap ties each snapshot to its entity without adding properties to it, and `accept` moves the baseline after a successful write.',
    skills: ['immutability'],
  }),
  parsonsEx({
    slug: 'parsons-commit',
    title: 'Assemble commit()',
    prompt: 'Arrange the lines into a unit-of-work `commit()` that writes inserts, then updates, then deletes, all in one transaction, and rolls back on any error.',
    lines: [
      'commit() {',
      "  this.db.exec('BEGIN');",
      '  try {',
      '    for (const e of this.newOnes) this.insert(e);',
      '    for (const e of this.dirty) this.update(e);',
      '    for (const e of this.removed) this.remove(e);',
      "    this.db.exec('COMMIT');",
      '  } catch (err) {',
      "    this.db.exec('ROLLBACK');",
      '    throw err;',
      '  }',
      '}',
    ],
    distractors: ["  } finally {"],
    hints: ['COMMIT belongs at the end of the try block.', 'The catch must undo, then rethrow.'],
    explanation: 'BEGIN opens the transaction, the three loops run in the planned order, and COMMIT runs only if every statement succeeded. Any error jumps to ROLLBACK and is rethrown so the caller knows. A `finally` would run on success too, which is not what you want for ROLLBACK.',
    skills: ['sql-transactions', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-snapshot-alias',
    title: 'Edits that never save',
    prompt: 'Users report that edits never persist. `commit()` runs without errors, but it never issues an UPDATE: `changes(post)` is always `{}`. Click the buggy line.',
    code: code`
      const snapshots = new WeakMap();

      function track(entity) {
        snapshots.set(entity, entity);
      }

      function changes(entity) {
        const before = snapshots.get(entity);
        const out = {};
        for (const key of Object.keys(entity)) {
          if (JSON.stringify(entity[key]) !== JSON.stringify(before[key])) out[key] = entity[key];
        }
        return out;
      }`,
    bugLines: [4],
    hints: ['What is the snapshot compared with?'],
    explanation: 'Line 4 stores the entity itself as its snapshot. Every later edit changes the "snapshot" too, so the comparison on line 11 is always equal. Store a copy: `snapshots.set(entity, structuredClone(entity))`. The symptom appears in commit, but the cause is in `track`.',
    skills: ['debugging', 'immutability'],
  }),
  codeEx({
    slug: 'update-for-changes',
    title: 'An UPDATE from a change set',
    prompt: 'Export `buildUpdateForChanges(table, id, changes, columns)`. `changes` maps domain keys to new values; `columns` maps domain keys to column names. Return `{ sql: "UPDATE posts SET title = ?, tags = ? WHERE id = ?", params }` with assignments in `changes` key order, or `null` if `changes` is empty. Convert arrays to JSON text and booleans to `1`/`0`. Throw for a key missing from `columns` (use an own-property check).',
    starter: S('buildUpdateForChanges(table, id, changes, columns)'),
    solution: code`
      export function buildUpdateForChanges(table, id, changes, columns) {
        const keys = Object.keys(changes);
        if (keys.length === 0) return null;
        const sets = [];
        const params = [];
        for (const key of keys) {
          if (!Object.hasOwn(columns, key)) throw new Error('unknown field: ' + key);
          const v = changes[key];
          sets.push(columns[key] + ' = ?');
          params.push(Array.isArray(v) ? JSON.stringify(v) : typeof v === 'boolean' ? (v ? 1 : 0) : v);
        }
        return { sql: 'UPDATE ' + table + ' SET ' + sets.join(', ') + ' WHERE id = ?', params: [...params, id] };
      }
    `,
    tests: [
      t('builds a minimal update that runs', `${has('buildUpdateForChanges')}${DB}
        const cols = { title: 'title', tags: 'tags', authorId: 'author_id', isAdmin: 'is_admin' };
        const u = mod.buildUpdateForChanges('posts', 3, { title: 'Loops, Finished', tags: ['loops'] }, cols);
        assert.deepStrictEqual(u, { sql: 'UPDATE posts SET title = ?, tags = ? WHERE id = ?', params: ['Loops, Finished', '["loops"]', 3] });
        db.prepare(u.sql).run(...u.params);
        assert.deepStrictEqual(plain(db.prepare('SELECT title, tags, status FROM posts WHERE id = 3').get()), { title: 'Loops, Finished', tags: '["loops"]', status: 'draft' });
        assert.deepStrictEqual(mod.buildUpdateForChanges('users', 2, { isAdmin: true }, cols), { sql: 'UPDATE users SET is_admin = ? WHERE id = ?', params: [1, 2] });`),
      t('empty and unknown', `${has('buildUpdateForChanges')}
        assert.strictEqual(mod.buildUpdateForChanges('posts', 1, {}, { title: 'title' }), null);
        assert.throws(() => mod.buildUpdateForChanges('posts', 1, { views: 1 }, { title: 'title' }));
        assert.throws(() => mod.buildUpdateForChanges('posts', 1, { constructor: 1 }, { title: 'title' }));`),
      t('false and null are written, in changes order', `${has('buildUpdateForChanges')}
        const cols = { displayName: 'display_name', isAdmin: 'is_admin' };
        assert.deepStrictEqual(mod.buildUpdateForChanges('users', 4, { isAdmin: false, displayName: null }, cols), { sql: 'UPDATE users SET is_admin = ?, display_name = ? WHERE id = ?', params: [0, null, 4] });`),
    ],
    hints: ['Collect `"column = ?"` strings and params in one loop.', 'The id is the last param.'],
    explanation: 'Feeding a change set (from the tracker) into this builder produces a minimal UPDATE: only the changed columns, so concurrent edits to other columns survive. Returning `null` for no changes lets the unit of work skip clean entities entirely.',
    skills: ['data-transformation', 'injection-defense'],
  }),
  codeEx({
    slug: 'unit-of-work-basic',
    title: 'A transactional unit of work',
    prompt: SEED_MD + '\n\nExport `createUnitOfWork(db)` returning:\n\n' +
      '- `registerNew(table, row)`: queue an insert of the column object `row`.\n' +
      '- `registerUpdate(table, id, changes)`: queue `UPDATE table SET ... WHERE id = ?` for the column object `changes`.\n' +
      '- `registerDeleted(table, id)`: queue a delete.\n' +
      '- `commit()`: inside `BEGIN`/`COMMIT`, run all inserts (registration order), then updates, then deletes. Return `{ inserted, updated, deleted }` counts of queued operations and clear the queues. On any error, `ROLLBACK`, keep the queues, and rethrow.\n\n' +
      'All table and column names must match `/^[A-Za-z_][A-Za-z0-9_]*$/` (check when registering; throw otherwise).',
    starter: S('createUnitOfWork(db)'),
    solution: code`
      const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
      const check = (...names) => {
        for (const n of names) if (!IDENT.test(n)) throw new Error('bad identifier: ' + n);
      };

      export function createUnitOfWork(db) {
        let inserts = [];
        let updates = [];
        let deletes = [];
        return {
          registerNew(table, row) {
            check(table, ...Object.keys(row));
            inserts.push({ table, row });
          },
          registerUpdate(table, id, changes) {
            check(table, ...Object.keys(changes));
            updates.push({ table, id, changes });
          },
          registerDeleted(table, id) {
            check(table);
            deletes.push({ table, id });
          },
          commit() {
            db.exec('BEGIN');
            try {
              for (const { table, row } of inserts) {
                const cols = Object.keys(row);
                db.prepare('INSERT INTO ' + table + ' (' + cols.join(', ') + ') VALUES (' + cols.map(() => '?').join(', ') + ')').run(...cols.map((c) => row[c]));
              }
              for (const { table, id, changes } of updates) {
                const cols = Object.keys(changes);
                if (!cols.length) continue;
                db.prepare('UPDATE ' + table + ' SET ' + cols.map((c) => c + ' = ?').join(', ') + ' WHERE id = ?').run(...cols.map((c) => changes[c]), id);
              }
              for (const { table, id } of deletes) db.prepare('DELETE FROM ' + table + ' WHERE id = ?').run(id);
              db.exec('COMMIT');
            } catch (err) {
              db.exec('ROLLBACK');
              throw err;
            }
            const result = { inserted: inserts.length, updated: updates.length, deleted: deletes.length };
            inserts = [];
            updates = [];
            deletes = [];
            return result;
          },
        };
      }
    `,
    tests: [
      t('commits everything in one go', `${has('createUnitOfWork')}${DB}
        const uow = mod.createUnitOfWork(db);
        uow.registerNew('posts', { id: 7, author_id: 2, title: 'Nanoseconds', created_at: 't' });
        uow.registerNew('comments', { post_id: 7, author_id: 1, body: 'Neat' });
        uow.registerUpdate('users', 2, { display_name: 'Admiral Hopper' });
        uow.registerDeleted('comments', 6);
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM posts').get().n, 6, 'nothing is written before commit');
        assert.deepStrictEqual(uow.commit(), { inserted: 2, updated: 1, deleted: 1 });
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM comments WHERE post_id = 7').get().n, 1);
        assert.equal(db.prepare('SELECT display_name FROM users WHERE id = 2').get().display_name, 'Admiral Hopper');
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM comments WHERE id = 6').get().n, 0);
        assert.deepStrictEqual(uow.commit(), { inserted: 0, updated: 0, deleted: 0 }, 'queues are cleared');`),
      t('a failure rolls back everything and keeps the queue', `${has('createUnitOfWork')}${DB}
        const uow = mod.createUnitOfWork(db);
        uow.registerNew('comments', { post_id: 1, author_id: 1, body: 'first' });
        uow.registerUpdate('posts', 1, { title: null });
        assert.throws(() => uow.commit(), /NOT NULL/);
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM comments').get().n, 6, 'the insert was rolled back');
        assert.throws(() => uow.commit(), /NOT NULL/, 'queue kept, so the same failure repeats');
        db.prepare('SELECT 1').get();
        assert.throws(() => uow.registerNew('posts; --', { a: 1 }));
        assert.throws(() => uow.registerUpdate('posts', 1, { 'title = 1 --': 'x' }));`),
      t('inserts run before updates and deletes, whatever the registration order', `${has('createUnitOfWork')}${DB}
        const uow = mod.createUnitOfWork(db);
        uow.registerUpdate('posts', 7, { title: 'Renamed' });
        uow.registerDeleted('comments', 10);
        uow.registerNew('posts', { id: 7, author_id: 1, title: 'Draft', created_at: 't' });
        uow.registerNew('comments', { id: 10, post_id: 7, author_id: 2, body: 'temp' });
        assert.deepStrictEqual(uow.commit(), { inserted: 2, updated: 1, deleted: 1 });
        assert.equal(db.prepare('SELECT title FROM posts WHERE id = 7').get().title, 'Renamed');
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM comments WHERE id = 10').get().n, 0);
        db.exec('BEGIN'); db.exec('ROLLBACK');`),
    ],
    hints: ['Store queued operations as plain objects; build SQL only in `commit`.', 'Clear the queues only after `COMMIT` succeeds.', 'The connection must be usable after a rollback, so always run `ROLLBACK` in the catch.'],
    explanation: 'Queuing and then writing inside one transaction makes the whole request atomic. Keeping the queues after a failure leaves the unit of work in a known state the caller can inspect or retry. Validating identifiers at registration time reports a bad call where it happens, not at commit.',
    skills: ['sql-transactions', 'error-handling'],
  }),
  matchEx({
    slug: 'match-uow-terms',
    title: 'Unit of work vocabulary',
    prompt: 'Match each term with what it means.',
    pairs: [
      ['registerNew', 'schedule an INSERT for an object created this request'],
      ['dirty entity', 'a loaded object whose fields differ from its snapshot'],
      ['snapshot', 'a deep copy taken when the object was loaded'],
      ['flush / commit', 'write every pending change in one transaction'],
      ['rollback on error', 'undo every statement of the failed commit'],
      ['accept changes', 'refresh the snapshot after a successful save'],
    ],
    hints: ['Think about the lifecycle: load, change, commit.'],
    explanation: 'These terms map to the lifecycle of a tracked object: loaded with a snapshot, changed (dirty), written at flush, and re-baselined afterward. ORMs such as Hibernate, Doctrine, and SQLAlchemy all use this vocabulary.',
  }),
  codeEx({
    slug: 'session-flush-challenge',
    title: 'Challenge: a session that flushes',
    difficulty: 3,
    prompt: SEED_MD + '\n\nExport `createSession(db)` combining an identity map and a unit of work. Entities are plain objects whose keys are column names.\n\n' +
      '- `load(table, id)`: row as a plain object (identity-mapped: same object per row) or `null`; take a snapshot.\n' +
      '- `add(table, entity)`: schedule an insert. On flush, insert the entity\'s columns (skip `id` if it is `undefined`), set `entity.id` from `lastInsertRowid`, then track it like a loaded entity.\n' +
      '- `remove(entity)`: schedule a delete of a loaded entity.\n' +
      '- `flush()`: in **one transaction**, run inserts (in order added), then one UPDATE per changed tracked entity with **only the changed columns**, then deletes. Return `{ inserted, updated, deleted }`. On success, refresh snapshots and forget removed entities. On error, `ROLLBACK`, rethrow, and leave pending inserts, deletes, and snapshots exactly as before the flush (so fixing the data and flushing again works).\n\n' +
      'Allow only the tables `users`, `posts`, and `comments`.',
    starter: S('createSession(db)'),
    solution: code`
      const TABLES = new Set(['users', 'posts', 'comments']);

      export function createSession(db) {
        const map = new Map();
        const meta = new Map();
        let pendingNew = [];
        let pendingDelete = [];
        const check = (t) => {
          if (!TABLES.has(t)) throw new Error('unknown table: ' + t);
        };
        const track = (table, entity) => {
          map.set(table + ':' + entity.id, entity);
          meta.set(entity, { table, snapshot: { ...entity } });
        };
        const changed = (entity, snapshot) => Object.keys(entity).filter((k) => entity[k] !== snapshot[k]);
        return {
          load(table, id) {
            check(table);
            const key = table + ':' + id;
            if (map.has(key)) return map.get(key);
            const row = db.prepare('SELECT * FROM ' + table + ' WHERE id = ?').get(id);
            if (!row) return null;
            const entity = { ...row };
            track(table, entity);
            return entity;
          },
          add(table, entity) {
            check(table);
            pendingNew.push({ table, entity });
          },
          remove(entity) {
            if (!meta.has(entity)) throw new Error('entity not managed by this session');
            pendingDelete.push(entity);
          },
          flush() {
            const assigned = [];
            let updated = 0;
            db.exec('BEGIN');
            try {
              for (const { table, entity } of pendingNew) {
                const cols = Object.keys(entity).filter((c) => !(c === 'id' && entity.id === undefined));
                const info = db.prepare('INSERT INTO ' + table + ' (' + cols.join(', ') + ') VALUES (' + cols.map(() => '?').join(', ') + ')').run(...cols.map((c) => entity[c]));
                assigned.push([entity, Number(info.lastInsertRowid)]);
              }
              for (const [entity, { table, snapshot }] of meta) {
                if (pendingDelete.includes(entity)) continue;
                const cols = changed(entity, snapshot);
                if (!cols.length) continue;
                db.prepare('UPDATE ' + table + ' SET ' + cols.map((c) => c + ' = ?').join(', ') + ' WHERE id = ?').run(...cols.map((c) => entity[c]), snapshot.id);
                updated++;
              }
              for (const entity of pendingDelete) db.prepare('DELETE FROM ' + meta.get(entity).table + ' WHERE id = ?').run(entity.id);
              db.exec('COMMIT');
            } catch (err) {
              db.exec('ROLLBACK');
              throw err;
            }
            const result = { inserted: pendingNew.length, updated, deleted: pendingDelete.length };
            for (const [entity, id] of assigned) entity.id = id;
            for (const entity of meta.keys()) meta.get(entity).snapshot = { ...entity };
            for (const { table, entity } of pendingNew) track(table, entity);
            for (const entity of pendingDelete) {
              map.delete(meta.get(entity).table + ':' + entity.id);
              meta.delete(entity);
            }
            pendingNew = [];
            pendingDelete = [];
            return result;
          },
        };
      }
    `,
    tests: [
      t('flush writes only what changed', `${has('createSession')}${DB}${SPY}
        const s = spy(db);
        const session = mod.createSession(s);
        const post = session.load('posts', 3);
        assert.strictEqual(session.load('posts', 3), post);
        session.load('users', 2);
        post.title = 'Loops, Finished';
        const c6 = session.load('comments', 6);
        session.remove(c6);
        const added = { post_id: 3, author_id: 2, body: 'Ship it', deleted_at: null };
        session.add('comments', added);
        s.log.length = 0;
        assert.deepStrictEqual(session.flush(), { inserted: 1, updated: 1, deleted: 1 });
        const updates = s.log.filter((q) => /^UPDATE/i.test(q));
        assert.equal(updates.length, 1, 'only the changed post is updated');
        assert.ok(/title = \\?/.test(updates[0]) && !/status|views|author_id/.test(updates[0]), 'only changed columns: ' + updates[0]);
        assert.equal(added.id, 7);
        assert.equal(db.prepare('SELECT title FROM posts WHERE id = 3').get().title, 'Loops, Finished');
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM comments WHERE id = 6').get().n, 0);
        s.log.length = 0;
        assert.deepStrictEqual(session.flush(), { inserted: 0, updated: 0, deleted: 0 });
        assert.equal(s.log.length, 0, 'a clean session writes nothing');
        added.body = 'Ship it now';
        assert.deepStrictEqual(session.flush(), { inserted: 0, updated: 1, deleted: 0 }, 'inserted entities are tracked');
        assert.equal(db.prepare('SELECT body FROM comments WHERE id = 7').get().body, 'Ship it now');`),
      t('a failed flush changes nothing and can be retried', `${has('createSession')}${DB}
        const session = mod.createSession(db);
        const post = session.load('posts', 1);
        post.title = null;
        const c = { post_id: 1, author_id: 4, body: 'Retry me', deleted_at: null };
        session.add('comments', c);
        assert.throws(() => session.flush(), /NOT NULL/);
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM comments').get().n, 6);
        assert.equal(c.id, undefined, 'no id assigned after rollback');
        post.title = 'Notes, Revised';
        assert.deepStrictEqual(session.flush(), { inserted: 1, updated: 1, deleted: 0 });
        assert.equal(db.prepare('SELECT title FROM posts WHERE id = 1').get().title, 'Notes, Revised');
        assert.equal(db.prepare("SELECT COUNT(*) AS n FROM comments WHERE body = 'Retry me'").get().n, 1);
        assert.throws(() => session.load('secrets', 1));
        assert.throws(() => session.remove({ id: 1 }));`),
      t('removed entities are not updated and leave the map; added ones join it', `${has('createSession')}${DB}
        const session = mod.createSession(db);
        const c1 = session.load('comments', 1);
        c1.body = 'edited before delete';
        session.remove(c1);
        const u = { email: 'new@example.com', display_name: 'New', is_admin: 0, created_at: 't', deleted_at: null };
        session.add('users', u);
        assert.deepStrictEqual(session.flush(), { inserted: 1, updated: 0, deleted: 1 });
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM comments WHERE id = 1').get().n, 0);
        assert.equal(u.id, 5);
        assert.strictEqual(session.load('users', 5), u, 'added entities join the identity map');
        assert.strictEqual(session.load('comments', 1), null, 'a removed row is gone');`),
    ],
    hints: ['Keep one metadata record per entity: `{ table, snapshot }`.', 'Do all writes first; only touch ids, snapshots, and pending lists after `COMMIT` succeeds.', 'Compare each column with its snapshot value to decide what goes into the UPDATE.'],
    explanation: 'This is how an ORM session works: loads go through the identity map and record snapshots, and `flush` turns the differences into a minimal, ordered set of statements inside one transaction. Deferring every in-memory bookkeeping step until after COMMIT is what makes a failed flush safe to retry.',
    skills: ['sql-transactions', 'caching'],
  }),
  codeEx({
    slug: 'batch-writer',
    title: 'A unit of work for a key-value store',
    reviewOf: ref(M, 'unit-of-work', 'session-flush-challenge'),
    prompt: 'A key-value store accepts batches: `store.batch(ops)` applies an array of `{ op: "set", key, value }` and `{ op: "delete", key }` atomically (it may throw). Export `createBatchWriter(store)` returning:\n\n' +
      '- `set(key, value)` and `delete(key)`: record intent; nothing is sent yet.\n' +
      '- `pending()`: the coalesced ops: one op per key, the **last** intent wins, ordered by when each key was **first** touched.\n' +
      '- `flush()`: if nothing is pending, return `0` without calling the store. Otherwise call `store.batch(ops)` once, clear pending, and return the number of ops. If `batch` throws, keep pending as it was and rethrow.',
    starter: S('createBatchWriter(store)'),
    solution: code`
      export function createBatchWriter(store) {
        let ops = new Map();
        const pending = () => [...ops.values()].map((o) => ({ ...o }));
        return {
          set(key, value) {
            ops.set(key, { op: 'set', key, value });
          },
          delete(key) {
            ops.set(key, { op: 'delete', key });
          },
          pending,
          flush() {
            if (ops.size === 0) return 0;
            const batch = pending();
            store.batch(batch);
            ops = new Map();
            return batch.length;
          },
        };
      }
    `,
    tests: [
      t('coalesces and flushes once', `${has('createBatchWriter')}
        const calls = [];
        const w = mod.createBatchWriter({ batch: (ops) => calls.push(ops) });
        assert.equal(w.flush(), 0);
        assert.equal(calls.length, 0);
        w.set('a', 1); w.set('b', 2); w.set('a', 3); w.delete('b'); w.delete('c'); w.set('c', 9);
        assert.deepStrictEqual(w.pending(), [{ op: 'set', key: 'a', value: 3 }, { op: 'delete', key: 'b' }, { op: 'set', key: 'c', value: 9 }]);
        assert.equal(w.flush(), 3);
        assert.equal(calls.length, 1);
        assert.deepStrictEqual(calls[0], [{ op: 'set', key: 'a', value: 3 }, { op: 'delete', key: 'b' }, { op: 'set', key: 'c', value: 9 }]);
        assert.deepStrictEqual(w.pending(), []);`),
      t('a failed batch keeps pending work', `${has('createBatchWriter')}
        let fail = true;
        const applied = [];
        const w = mod.createBatchWriter({ batch: (ops) => { if (fail) throw new Error('unavailable'); applied.push(...ops); } });
        w.set('x', 1);
        assert.throws(() => w.flush(), /unavailable/);
        assert.deepStrictEqual(w.pending(), [{ op: 'set', key: 'x', value: 1 }]);
        fail = false;
        w.set('y', 2);
        assert.equal(w.flush(), 2);
        assert.deepStrictEqual(applied.map((o) => o.key), ['x', 'y']);
        const p = w.pending(); p.push('junk');
        assert.deepStrictEqual(w.pending(), [], 'pending() returns a copy');`),
      t('a key keeps the position where it was first touched', `${has('createBatchWriter')}
        const calls = [];
        const w = mod.createBatchWriter({ batch: (ops) => calls.push(ops) });
        w.delete('z'); w.set('a', 1); w.set('z', 0);
        assert.deepStrictEqual(w.pending(), [{ op: 'set', key: 'z', value: 0 }, { op: 'set', key: 'a', value: 1 }]);
        assert.equal(w.flush(), 2);
        assert.equal(w.flush(), 0);
        assert.equal(calls.length, 1);`),
    ],
    hints: ['A `Map` keeps first-insertion order even when you overwrite a key.', 'Clear pending only after `store.batch` returns.'],
    explanation: 'The same unit-of-work idea without SQL: record intent, collapse redundant operations, and send one atomic batch. Keeping pending work after a failure mirrors the rollback rule from the SQLite session.',
    skills: ['data-transformation'],
  }),
]);

// ---------- Lesson 3: lazy loading ----------

const lazyLoading = lesson('lazy-loading', 'Lazy and eager relations', `
## Loading relations on demand

A post has an author and comments. An ORM can load them two ways:

- **Eager**: load them up front, with a JOIN or a second query, because you know you will need them.
- **Lazy**: give the post an \`author\` property that runs a query the first time it is read.

Lazy loading is convenient: code reads \`post.author.displayName\` and the data appears. It also hides queries, which is the root of the N+1 problem in the next module.

### Worked example: a memoized lazy getter

\`\`\`js
function attachAuthor(post, db) {
  let loaded = false;
  let author;
  Object.defineProperty(post, 'author', {
    enumerable: false,
    get() {
      if (!loaded) {
        author = db.prepare('SELECT id, display_name FROM users WHERE id = ?').get(post.author_id) ?? null;
        loaded = true;
      }
      return author;
    },
  });
  return post;
}
\`\`\`

\`Object.defineProperty\` installs a getter instead of a plain value. The closure holds \`loaded\` and \`author\`. The first read runs the query and stores the result; later reads return it without SQL. A separate \`loaded\` flag (rather than \`if (!author)\`) means a missing author (\`null\`) is cached too. \`enumerable: false\` keeps the property out of \`Object.keys\` and \`JSON.stringify\`, so serializing a post does not trigger a query.

## When lazy loading bites

- After the session or connection is closed, a lazy read fails far away from the code that loaded the post. Good ORMs throw a clear "session closed" error.
- Inside a loop over 50 posts, 50 hidden queries.
- During JSON serialization, if the property is enumerable.

### Common mistakes

- Caching with \`if (!cached)\`, so a \`null\` result re-queries every time.
- Making the getter enumerable, so logging or \`res.json(post)\` loads every relation.
- Choosing lazy by default for data you always render. If the page always shows the author, load it eagerly.
`, [
  quiz({
    slug: 'quiz-lazy-when',
    prompt: 'A post has a lazy, non-enumerable `author` getter. Which line runs the author query?',
    options: [
      '`const name = post.author.display_name;`',
      '`const post = repo.findPost(1);`',
      '`JSON.stringify(post);`',
      '`Object.keys(post);`',
    ],
    answer: 0,
    hints: ['Only reading the property calls the getter.'],
    explanation: 'The getter runs only when `post.author` is read. Loading the post does not touch it, and because it is non-enumerable, `Object.keys` and `JSON.stringify` skip it.',
  }),
  outputEx({
    slug: 'output-lazy-getter',
    title: 'How many loads?',
    code: code`
      let queries = 0;
      const post = { id: 1, author_id: 7 };
      let cache;
      Object.defineProperty(post, 'author', {
        enumerable: false,
        get() {
          if (cache === undefined) { queries++; cache = { id: 7, name: 'Ada' }; }
          return cache;
        },
      });
      console.log(queries, JSON.stringify(post));
      console.log(post.author.name, post.author.id, queries);
      console.log(Object.keys(post).join(','));
    `,
    hints: ['Does `JSON.stringify` include non-enumerable properties?'],
    explanation: 'Serializing and listing keys skip the non-enumerable getter, so no query runs for them. The first `post.author` read loads once; the second read uses the cache, so the count ends at 1.',
  }),
  stepsEx({
    slug: 'worked-lazy-property',
    title: 'Designing a lazy relation',
    prompt: 'Goal: give every post an `author` property that loads on first access and never runs more than one query.',
    steps: [
      { text: 'A plain property (`post.author = loadAuthor()`) runs the query immediately, which is eager loading. To defer it, install a getter with `Object.defineProperty(post, "author", { get() { ... } })`.',
        question: 'The getter calls `loadAuthor()` every time it runs. How many queries for three reads?', options: ['Three', 'One', 'Zero'], answer: 0 },
      { text: 'A getter runs on every read, so memoize: keep `loaded` and `value` in a closure and only query when `loaded` is false.',
        question: 'The author was deleted, so the query returns `null`. With `if (!value)` as the guard, what happens on the next read?', options: ['It queries again, because null is falsy', 'It returns null from the cache without a query', 'It throws'], answer: 0 },
      { text: 'A separate boolean flag caches "not found" as well. Next, the API layer calls `res.json(post)`.',
        question: 'What makes the getter safe from serialization?', options: ['`enumerable: false`', '`writable: false`', '`configurable: true`'], answer: 0 },
      { text: 'Final design: non-enumerable getter, closure with `loaded` and `value`, one query on first read, `null` cached. Serializing the post never triggers a query, and the caller decides when the cost is paid.' },
    ],
    hints: ['Getters run on every read.'],
    explanation: 'A lazy relation is a memoized, non-enumerable getter. Each decision closes a specific leak: repeated queries, uncached misses, and accidental loads during serialization.',
  }),
  codeEx({
    slug: 'lazy-value',
    title: 'A lazy value holder',
    difficulty: 1,
    prompt: 'Export `lazy(loader)` returning `{ get(), isLoaded(), reset() }`. `get()` calls `loader()` the first time and returns the cached result after that, **including** when the result is `null` or `undefined`. `isLoaded()` reports whether the value has been loaded. `reset()` forgets the value so the next `get()` loads again. If `loader` throws, the error propagates and nothing is cached.',
    starter: S('lazy(loader)'),
    solution: code`
      export function lazy(loader) {
        let loaded = false;
        let value;
        return {
          get() {
            if (!loaded) {
              value = loader();
              loaded = true;
            }
            return value;
          },
          isLoaded: () => loaded,
          reset() {
            loaded = false;
            value = undefined;
          },
        };
      }
    `,
    tests: [
      t('loads once and caches falsy results', `${has('lazy')}
        let calls = 0;
        const a = mod.lazy(() => { calls++; return null; });
        assert.equal(a.isLoaded(), false);
        assert.strictEqual(a.get(), null);
        assert.strictEqual(a.get(), null);
        assert.equal(calls, 1);
        assert.equal(a.isLoaded(), true);
        const b = mod.lazy(() => { calls++; return undefined; });
        b.get(); b.get();
        assert.equal(calls, 2);`),
      t('reset and errors', `${has('lazy')}
        let n = 0;
        const a = mod.lazy(() => ++n);
        assert.equal(a.get(), 1);
        a.reset();
        assert.equal(a.isLoaded(), false);
        assert.equal(a.get(), 2);
        let fail = true;
        const b = mod.lazy(() => { if (fail) throw new Error('db down'); return 'ok'; });
        assert.throws(() => b.get(), /db down/);
        assert.equal(b.isLoaded(), false);
        fail = false;
        assert.equal(b.get(), 'ok');`),
    ],
    hints: ['Use a boolean flag, not the value, to remember whether loading happened.', 'Set the flag after `loader()` returns, so a throw leaves it false.'],
    explanation: 'The flag separates "not loaded yet" from "loaded and empty". Setting it after the loader returns means a failed load is retried instead of caching a broken state.',
    skills: ['closures', 'memoization'],
  }),
  codeEx({
    slug: 'attach-lazy-author',
    title: 'A lazy author getter over SQLite',
    prompt: SEED_MD + '\n\nExport `attachLazyAuthor(post, db)`. `post` is a plain object with `author_id`. Define a **non-enumerable** getter `author` on it that, on first read, loads `{ id, displayName }` for that user (or `null` if missing) and caches the result, including `null`. Return the same `post`.',
    starter: S('attachLazyAuthor(post, db)'),
    solution: code`
      export function attachLazyAuthor(post, db) {
        let loaded = false;
        let author = null;
        Object.defineProperty(post, 'author', {
          enumerable: false,
          configurable: true,
          get() {
            if (!loaded) {
              const row = db.prepare('SELECT id, display_name FROM users WHERE id = ?').get(post.author_id);
              author = row ? { id: row.id, displayName: row.display_name } : null;
              loaded = true;
            }
            return author;
          },
        });
        return post;
      }
    `,
    tests: [
      t('no query until read, then exactly one', `${has('attachLazyAuthor')}${DB}${SPY}
        const s = spy(db);
        const post = { id: 2, title: 'Compilers for Everyone', author_id: 2 };
        assert.strictEqual(mod.attachLazyAuthor(post, s), post);
        assert.equal(s.log.length, 0);
        assert.equal(JSON.stringify(post), '{"id":2,"title":"Compilers for Everyone","author_id":2}');
        assert.deepStrictEqual(Object.keys(post), ['id', 'title', 'author_id']);
        assert.equal(s.log.length, 0, 'serializing must not load');
        assert.deepStrictEqual(post.author, { id: 2, displayName: 'Grace Hopper' });
        assert.strictEqual(post.author, post.author);
        assert.equal(s.log.length, 1);`),
      t('a missing author is cached as null', `${has('attachLazyAuthor')}${DB}${SPY}
        const s = spy(db);
        const post = mod.attachLazyAuthor({ id: 9, author_id: 404 }, s);
        assert.strictEqual(post.author, null);
        assert.strictEqual(post.author, null);
        assert.equal(s.log.length, 1);`),
      t('each post loads its own author by author_id', `${has('attachLazyAuthor')}${DB}${SPY}
        const s = spy(db);
        const p1 = mod.attachLazyAuthor({ id: 4, author_id: 1 }, s);
        const p2 = mod.attachLazyAuthor({ id: 1, author_id: 4 }, s);
        assert.deepStrictEqual(p2.author, { id: 4, displayName: 'Margaret Hamilton' });
        assert.deepStrictEqual(p1.author, { id: 1, displayName: 'Ada Lovelace' });
        p1.author;
        assert.equal(s.log.length, 2);`),
    ],
    hints: ['`Object.defineProperty(post, "author", { enumerable: false, get() { ... } })`.', 'Keep `loaded` and `author` in the closure of this one call.'],
    explanation: 'Each post gets its own closure, so each post caches its own author. The test proves the three properties that matter: no query until read, exactly one query after, and serialization stays query-free.',
    skills: ['closures', 'memoization'],
  }),
  parsonsEx({
    slug: 'parsons-define-lazy',
    title: 'Assemble a lazy comments getter',
    prompt: 'Arrange the lines to give `post` a lazy, non-enumerable `comments` getter that queries at most once.',
    lines: [
      'let comments;',
      "Object.defineProperty(post, 'comments', {",
      '  enumerable: false,',
      '  get() {',
      "    comments ??= db.prepare('SELECT * FROM comments WHERE post_id = ?').all(post.id);",
      '    return comments;',
      '  },',
      '});',
    ],
    distractors: ['  value: [],'],
    hints: ['The cache variable must exist before the getter that uses it.', 'A property cannot have both a `value` and a `get`.'],
    explanation: '`??=` assigns only when `comments` is still `undefined`, so the query runs once; an array result is never nullish, so it stays cached. A descriptor with both `value` and `get` throws a TypeError.',
    skills: ['closures'],
  }),
  spotEx({
    slug: 'spot-lazy-null',
    title: 'The query that keeps running',
    prompt: 'Post 5\'s author was deleted. A page that reads `post.author` ten times runs the author query **ten** times, while posts with a living author run it once. Click the buggy line.',
    code: code`
      function attachAuthor(post, db) {
        let cached;
        Object.defineProperty(post, 'author', {
          enumerable: false,
          get() {
            if (!cached) {
              cached = db.prepare('SELECT * FROM users WHERE id = ?').get(post.author_id) ?? null;
            }
            return cached;
          },
        });
        return post;
      }`,
    bugLines: [6],
    hints: ['What is `cached` after loading a missing author?'],
    explanation: 'For a missing author `cached` becomes `null`, and `!null` is true, so line 6 sends every read back to the database. Track loading separately (`let loaded = false`) or compare with `undefined`: `if (cached === undefined)`.',
    skills: ['debugging', 'memoization'],
  }),
  fillEx({
    slug: 'fill-define-property',
    title: 'Complete the lazy descriptor',
    prompt: 'Complete the descriptor so the property is hidden from `JSON.stringify` and computed by a function on read.',
    template: "Object.defineProperty(post, 'author', {\n  ___: false,\n  ___() {\n    return loadOnce();\n  },\n});",
    blanks: [['enumerable'], ['get']],
    hints: ['One key controls visibility to `Object.keys`; the other names an accessor.'],
    explanation: '`enumerable: false` hides the property from `Object.keys`, `for...in`, and `JSON.stringify`. `get` makes it an accessor, so reading it calls the function instead of returning a stored value.',
    skills: ['closures'],
  }),
  codeEx({
    slug: 'lazy-session-closed',
    title: 'Lazy references and closed sessions',
    prompt: SEED_MD + '\n\nExport `createLazySession(db)` returning `{ ref(table, id), close() }`. `ref` (tables `users`, `posts`, `comments` only; others throw) returns `{ load() }`: the first `load()` queries the row and returns it as a plain object (or `null`), later calls return the cached result. After `close()`, a `load()` that would need a query throws an `Error` whose message contains `session closed`, while refs already loaded keep returning their cached value.',
    starter: S('createLazySession(db)'),
    solution: code`
      const TABLES = new Set(['users', 'posts', 'comments']);

      export function createLazySession(db) {
        let open = true;
        return {
          ref(table, id) {
            if (!TABLES.has(table)) throw new Error('unknown table: ' + table);
            let loaded = false;
            let value = null;
            return {
              load() {
                if (loaded) return value;
                if (!open) throw new Error('LazyLoadError: session closed before ' + table + ':' + id + ' was loaded');
                const row = db.prepare('SELECT * FROM ' + table + ' WHERE id = ?').get(id);
                value = row ? { ...row } : null;
                loaded = true;
                return value;
              },
            };
          },
          close() {
            open = false;
          },
        };
      }
    `,
    tests: [
      t('loads once per ref', `${has('createLazySession')}${DB}${SPY}
        const s = spy(db);
        const session = mod.createLazySession(s);
        const r = session.ref('posts', 2);
        assert.equal(s.log.length, 0);
        assert.equal(r.load().title, 'Compilers for Everyone');
        assert.strictEqual(r.load(), r.load());
        assert.equal(s.log.length, 1);
        assert.strictEqual(session.ref('users', 99).load(), null);
        assert.throws(() => session.ref('sqlite_master', 1));`),
      t('closed sessions fail loudly, cached refs still work', `${has('createLazySession')}${DB}
        const session = mod.createLazySession(db);
        const early = session.ref('users', 1);
        early.load();
        const late = session.ref('users', 2);
        session.close();
        assert.equal(early.load().display_name, 'Ada Lovelace');
        assert.throws(() => late.load(), /session closed/);`),
      t('a ref loaded as null still works after close; new refs can be made but not loaded', `${has('createLazySession')}${DB}
        const session = mod.createLazySession(db);
        const missing = session.ref('posts', 99);
        assert.strictEqual(missing.load(), null);
        session.close();
        assert.strictEqual(missing.load(), null, 'null was cached before close');
        const late = session.ref('comments', 1);
        assert.throws(() => late.load(), /session closed/);`),
    ],
    hints: ['Keep an `open` flag in the session closure; each ref checks it only when it still needs a query.', "The cache lives in each ref; `close()` only blocks refs that still need a query, and a cached `null` counts as loaded."],
    explanation: 'A clear error at the moment of the lazy read beats a cryptic driver failure or, worse, a silent query on a connection that now belongs to someone else. Already-loaded values are just data, so they stay readable.',
    skills: ['closures', 'error-handling'],
  }),
  codeEx({
    slug: 'eager-or-lazy',
    title: 'Eager when asked, lazy otherwise',
    prompt: SEED_MD + '\n\nExport `listPosts(db, { include = [] } = {})` returning non-deleted posts ordered by id as `{ id, title, authorId }`.\n\n' +
      '- With `include` containing `"author"`: load all needed authors in **one** extra query (`IN (...)`) and set an ordinary enumerable `author` property `{ id, displayName }` (or `null`) on each post. Two queries total.\n' +
      '- Otherwise: give each post a **lazy, non-enumerable** `author` getter (one query on first read, cached). One query total until an author is read.',
    starter: S('listPosts(db, { include = [] } = {})'),
    solution: code`
      const toAuthor = (row) => (row ? { id: row.id, displayName: row.display_name } : null);

      export function listPosts(db, { include = [] } = {}) {
        const posts = db.prepare('SELECT id, title, author_id FROM posts WHERE deleted_at IS NULL ORDER BY id').all()
          .map((r) => ({ id: r.id, title: r.title, authorId: r.author_id }));
        if (include.includes('author')) {
          const ids = [...new Set(posts.map((p) => p.authorId))];
          const rows = ids.length ? db.prepare('SELECT id, display_name FROM users WHERE id IN (' + ids.map(() => '?').join(', ') + ')').all(...ids) : [];
          const byId = new Map(rows.map((r) => [r.id, toAuthor(r)]));
          for (const p of posts) p.author = byId.get(p.authorId) ?? null;
          return posts;
        }
        for (const p of posts) {
          let loaded = false;
          let author = null;
          Object.defineProperty(p, 'author', {
            enumerable: false,
            get() {
              if (!loaded) {
                author = toAuthor(db.prepare('SELECT id, display_name FROM users WHERE id = ?').get(p.authorId));
                loaded = true;
              }
              return author;
            },
          });
        }
        return posts;
      }
    `,
    tests: [
      t('eager: two queries, authors serialized', `${has('listPosts')}${DB}${SPY}
        const s = spy(db);
        const posts = mod.listPosts(s, { include: ['author'] });
        assert.equal(s.log.length, 2);
        assert.deepStrictEqual(JSON.parse(JSON.stringify(posts)), [
          { id: 1, title: 'Notes on the Engine', authorId: 1, author: { id: 1, displayName: 'Ada Lovelace' } },
          { id: 2, title: 'Compilers for Everyone', authorId: 2, author: { id: 2, displayName: 'Grace Hopper' } },
          { id: 3, title: 'Draft: Loops', authorId: 1, author: { id: 1, displayName: 'Ada Lovelace' } },
          { id: 4, title: 'Apollo Guidance', authorId: 4, author: { id: 4, displayName: 'Margaret Hamilton' } },
          { id: 6, title: 'Debugging Moths', authorId: 2, author: { id: 2, displayName: 'Grace Hopper' } },
        ]);`),
      t('lazy: one query, then one per first read', `${has('listPosts')}${DB}${SPY}
        const s = spy(db);
        const posts = mod.listPosts(s);
        assert.equal(s.log.length, 1);
        assert.deepStrictEqual(JSON.parse(JSON.stringify(posts[0])), { id: 1, title: 'Notes on the Engine', authorId: 1 });
        assert.equal(s.log.length, 1);
        assert.equal(posts[3].author.displayName, 'Margaret Hamilton');
        posts[3].author;
        assert.equal(s.log.length, 2);`),
      t('eager asks for each author once; other includes stay lazy', `${has('listPosts')}${DB}${SPY}
        const s = spy(db);
        mod.listPosts(s, { include: ['author'] });
        assert.equal(s.log[1].split('?').length - 1, 3, 'one placeholder per distinct author: ' + s.log[1]);
        const s2 = spy(db);
        const lazy = mod.listPosts(s2, { include: ['comments'] });
        assert.equal(s2.log.length, 1);
        assert.deepStrictEqual(Object.keys(lazy[0]), ['id', 'title', 'authorId']);`),
    ],
    hints: ['Load the posts first, then branch on `include`.', 'For the eager path, collect distinct author ids and index the users in a Map.'],
    explanation: 'This is the `include` option found in most ORMs. Eager loading costs one extra query regardless of how many posts there are; lazy loading costs nothing until used, then one query per post. The next module shows why that difference matters.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'lazy-relations-challenge',
    title: 'Challenge: lazy relations with preload',
    difficulty: 3,
    prompt: SEED_MD + '\n\nExport `createPostRepo(db)` returning:\n\n' +
      '- `findPost(id)`: `{ id, title, authorId }` for a non-deleted post, or `null`. The post gets two **lazy, non-enumerable, memoized** relations: `author` → `{ id, displayName }` or `null`; `comments` → non-deleted comments ordered by id as `[{ id, body, authorId }]`.\n' +
      '- `loaded(post)`: names of relations already loaded for that post, in the order `["author", "comments"]` (only those loaded).\n' +
      '- `preload(post, names)`: load the named relations now (no extra query for relations already loaded). Unknown names throw `Error("unknown relation: <name>")`.\n\n' +
      'Serializing a post must never trigger a query.',
    starter: S('createPostRepo(db)'),
    solution: code`
      export function createPostRepo(db) {
        const state = new WeakMap();
        const loaders = {
          author: (post) => {
            const r = db.prepare('SELECT id, display_name FROM users WHERE id = ?').get(post.authorId);
            return r ? { id: r.id, displayName: r.display_name } : null;
          },
          comments: (post) => db.prepare('SELECT id, body, author_id FROM comments WHERE post_id = ? AND deleted_at IS NULL ORDER BY id').all(post.id)
            .map((r) => ({ id: r.id, body: r.body, authorId: r.author_id })),
        };
        const read = (post, name) => {
          const s = state.get(post);
          if (!s.has(name)) s.set(name, loaders[name](post));
          return s.get(name);
        };
        return {
          findPost(id) {
            const r = db.prepare('SELECT id, title, author_id FROM posts WHERE id = ? AND deleted_at IS NULL').get(id);
            if (!r) return null;
            const post = { id: r.id, title: r.title, authorId: r.author_id };
            state.set(post, new Map());
            for (const name of Object.keys(loaders)) {
              Object.defineProperty(post, name, { enumerable: false, get: () => read(post, name) });
            }
            return post;
          },
          loaded: (post) => Object.keys(loaders).filter((n) => state.get(post)?.has(n)),
          preload(post, names) {
            for (const n of names) if (!Object.hasOwn(loaders, n)) throw new Error('unknown relation: ' + n);
            for (const n of names) read(post, n);
            return post;
          },
        };
      }
    `,
    tests: [
      t('relations load lazily, once each', `${has('createPostRepo')}${DB}${SPY}
        const s = spy(db);
        const repo = mod.createPostRepo(s);
        const post = repo.findPost(4);
        assert.equal(s.log.length, 1);
        assert.equal(JSON.stringify(post), '{"id":4,"title":"Apollo Guidance","authorId":4}');
        assert.deepStrictEqual(repo.loaded(post), []);
        assert.deepStrictEqual(post.comments, [{ id: 4, body: 'Inspiring', authorId: 2 }], 'comment 5 is soft-deleted');
        assert.deepStrictEqual(repo.loaded(post), ['comments']);
        post.comments; post.comments;
        assert.equal(s.log.length, 2);
        assert.deepStrictEqual(post.author, { id: 4, displayName: 'Margaret Hamilton' });
        assert.deepStrictEqual(repo.loaded(post), ['author', 'comments']);
        assert.equal(s.log.length, 3);
        assert.strictEqual(repo.findPost(5), null, 'soft-deleted posts are not found');`),
      t('preload is eager and idempotent', `${has('createPostRepo')}${DB}${SPY}
        const s = spy(db);
        const repo = mod.createPostRepo(s);
        const post = repo.findPost(1);
        post.author;
        repo.preload(post, ['author', 'comments']);
        assert.equal(s.log.length, 3, 'author was already loaded');
        assert.deepStrictEqual(post.comments.map((c) => c.id), [1, 2]);
        assert.equal(s.log.length, 3);
        assert.throws(() => repo.preload(post, ['tags']), /unknown relation: tags/);
        assert.throws(() => repo.preload(repo.findPost(2), ['author', 'toString']), /unknown relation/);`),
      t('posts do not share caches', `${has('createPostRepo')}${DB}
        const repo = mod.createPostRepo(db);
        const a = repo.findPost(2);
        const b = repo.findPost(2);
        a.comments;
        assert.deepStrictEqual(repo.loaded(b), []);
        assert.deepStrictEqual(b.comments.map((c) => c.id), [3, 6]);`),
    ],
    hints: ['Keep a per-post `Map` of loaded relations in a `WeakMap`.', 'Both the getters and `preload` should call one shared `read(post, name)` function.', 'Validate every name before loading any, so a bad list loads nothing.'],
    explanation: 'Routing both lazy reads and explicit preloads through one memoized `read` guarantees each relation is queried at most once per post, whichever path asks first. `loaded()` makes the hidden state visible, which is exactly what you need when hunting N+1 queries.',
    skills: ['closures', 'memoization'],
  }),
  codeEx({
    slug: 'lazy-object',
    title: 'Lazily computed configuration',
    reviewOf: ref(M, 'lazy-loading', 'lazy-relations-challenge'),
    prompt: 'Export `lazyObject(loaders)`. `loaders` maps property names to zero-argument functions. Return an object where each name is an **enumerable** getter that calls its loader once on first read and caches the result (including `null`/`undefined`). The returned object also has a **non-enumerable** method `loadedKeys()` listing the names loaded so far, in the order of `loaders`.',
    starter: S('lazyObject(loaders)'),
    solution: code`
      export function lazyObject(loaders) {
        const cache = new Map();
        const obj = {};
        for (const [name, load] of Object.entries(loaders)) {
          Object.defineProperty(obj, name, {
            enumerable: true,
            get() {
              if (!cache.has(name)) cache.set(name, load());
              return cache.get(name);
            },
          });
        }
        Object.defineProperty(obj, 'loadedKeys', {
          enumerable: false,
          value: () => Object.keys(loaders).filter((n) => cache.has(n)),
        });
        return obj;
      }
    `,
    tests: [
      t('loads each key once', `${has('lazyObject')}
        const calls = [];
        const cfg = mod.lazyObject({ db: () => { calls.push('db'); return { url: 'sqlite::memory:' }; }, flags: () => { calls.push('flags'); return null; } });
        assert.deepStrictEqual(cfg.loadedKeys(), []);
        assert.deepStrictEqual(Object.keys(cfg), ['db', 'flags']);
        assert.strictEqual(cfg.flags, null);
        assert.strictEqual(cfg.flags, null);
        assert.deepStrictEqual(calls, ['flags']);
        assert.deepStrictEqual(cfg.loadedKeys(), ['flags']);
        assert.strictEqual(cfg.db, cfg.db);
        assert.deepStrictEqual(cfg.loadedKeys(), ['db', 'flags']);
        assert.deepStrictEqual(calls, ['flags', 'db']);`),
      t('enumerable getters load on serialization', `${has('lazyObject')}
        let n = 0;
        const cfg = mod.lazyObject({ a: () => ++n, b: () => ++n });
        assert.equal(JSON.stringify(cfg), '{"a":1,"b":2}');
        assert.equal(JSON.stringify(cfg), '{"a":1,"b":2}');
        assert.equal(n, 2);`),
      t('undefined results are cached; loadedKeys follows the loaders order', `${has('lazyObject')}
        let n = 0; let y = 0;
        const cfg = mod.lazyObject({ x: () => { n++; }, y: () => { y++; return 'Y'; }, z: () => 'Z' });
        assert.equal(cfg.z, 'Z');
        assert.strictEqual(cfg.x, undefined);
        assert.strictEqual(cfg.x, undefined);
        assert.equal(n, 1);
        assert.deepStrictEqual(cfg.loadedKeys(), ['x', 'z']);
        assert.equal(y, 0);
        assert.ok(!Object.keys(cfg).includes('loadedKeys'));`),
    ],
    hints: ['One shared `Map` caches every key, and `cache.has` distinguishes "not loaded" from "loaded as null".', 'Define `loadedKeys` with `Object.defineProperty` so it stays out of `Object.keys`.'],
    explanation: 'The same memoized-getter technique, applied to configuration instead of relations. Here the getters are deliberately enumerable, and the second test shows the trade-off: serializing the object loads everything, which is fine for config but is exactly what you avoid for database relations.',
    skills: ['closures', 'memoization'],
  }),
]);

export default module_(M, 'ORM Concepts from Scratch', [identityMap, unitOfWork, lazyLoading]);
