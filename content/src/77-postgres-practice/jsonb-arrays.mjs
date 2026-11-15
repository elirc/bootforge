import { lesson, module_, codeEx, quiz, outputEx, fillEx, spotEx, matchEx, code } from '../_lib.mjs';
import { typedFlashcard } from '../_formats.mjs';
import { ref, has, SA, L, pgt } from './_local.mjs';

const M = 'jsonb-arrays';

const PRODUCTS = "CREATE TABLE products (id int PRIMARY KEY, name text NOT NULL, attrs jsonb NOT NULL DEFAULT '{}', tags text[] NOT NULL DEFAULT '{}');";
const SEED = PRODUCTS + " INSERT INTO products VALUES (1, 'tee', '{\"color\":\"red\",\"size\":\"M\"}', '{sale,cotton}'), (2, 'mug', '{\"color\":\"blue\",\"dishwasher\":true}', '{kitchen}'), (3, 'cap', '{\"color\":\"red\",\"size\":\"L\"}', '{}');";

// ---------------------------------------------------------------- Lesson 1: jsonb
const jsonb = lesson('jsonb-columns', 'jsonb Columns: Flexible Attributes, Real Queries', `
## When the shape varies per row

Products in a catalogue have different attributes (a shirt has a size, a mug has "dishwasher safe"). A \`jsonb\` column stores them without one column per attribute, and Postgres can still query and index them.

| operator | meaning | example |
|---|---|---|
| \`->\` | get a field as jsonb | \`attrs -> 'size'\` gives \`"M"\` (JSON) |
| \`->>\` | get a field as text | \`attrs ->> 'size'\` gives \`M\` |
| \`@>\` | contains | \`attrs @> '{"color":"red"}'\` |
| \`?\` | has key | \`attrs ? 'size'\` |
| \`||\` | merge objects | \`attrs || '{"size":"L"}'\` |

### Worked example: filter by an attribute, with a parameter

~~~js
const { rows } = await db.query(
  'SELECT id, name FROM products WHERE attrs @> $1::jsonb ORDER BY id',
  [JSON.stringify({ color: 'red' })],
);
~~~

Line by line: the filter object is built in JavaScript and sent as **one parameter**, serialised with \`JSON.stringify\`; \`::jsonb\` tells Postgres to parse it. \`@>\` asks "does attrs contain this object?", and a **GIN index** on \`attrs\` (\`CREATE INDEX ON products USING gin (attrs)\`) makes it fast on large tables.

### Updating one key

\`UPDATE products SET attrs = attrs || jsonb_build_object($2::text, $3::jsonb) WHERE id = $1\` merges one key without rewriting the others, and without a read-modify-write race in JavaScript.

### When not to use jsonb

Anything you join on, sort by often, or need constraints for (prices, foreign keys, required fields) deserves a real column. jsonb is for genuinely variable attributes.

### Common mistakes

- \`attrs ->> 'size' = $1\` versus \`attrs -> 'size' = $1\`: one compares text, the other jsonb.
- Building the JSON filter with string concatenation (injection, and broken quoting).
- Putting everything in jsonb and losing types and constraints.
`, [
  quiz({
    slug: 'quiz-arrow-operators',
    prompt: "`attrs` is `{\"size\": \"M\"}`. What do `attrs -> 'size'` and `attrs ->> 'size'` return?",
    options: [
      'jsonb `"M"` and text `M`',
      'text `M` and jsonb `"M"`',
      'Both return the text `M`',
      'Both return the jsonb `"M"`',
    ],
    answer: 0,
    hints: ['The double arrow returns text.'],
    explanation: '`->` keeps the value as jsonb (a JSON string, with quotes); `->>` converts it to text. Comparing with a text parameter needs `->>`.',
    skills: ['schema-design'],
  }),
  fillEx({
    slug: 'fill-containment',
    prompt: 'Complete the query: products whose attributes contain the given object, passed as one parameter.',
    template: "await db.query('SELECT id FROM products WHERE attrs ___ $1::jsonb', [___(filter)]);",
    blanks: [['@>'], ['JSON.stringify']],
    hints: ['One operator means "contains"; the parameter must be JSON text.'],
    explanation: '`@>` tests containment and works with a GIN index; the filter object travels as one JSON-encoded parameter.',
    skills: ['injection-defense'],
  }),
  codeEx({
    slug: 'find-by-attrs',
    title: 'Filter by jsonb containment',
    prompt: [
      'The table is `products (id int primary key, name text, attrs jsonb, tags text[])`.',
      '',
      'Export `async function findByAttrs(db, filter)`: return `{ id, name }` of every product whose `attrs` **contains** the object `filter`, ordered by id. Send `filter` as one parameter (`JSON.stringify` plus `::jsonb`). An empty filter `{}` matches every product.',
    ].join('\n'),
    starter: SA('findByAttrs(db, filter)'),
    solution: L(
      'export async function findByAttrs(db, filter) {',
      '  const { rows } = await db.query(',
      "    'SELECT id, name FROM products WHERE attrs @> $1::jsonb ORDER BY id',",
      '    [JSON.stringify(filter)],',
      '  );',
      '  return rows;',
      '}',
    ),
    tests: [
      pgt('one key', SEED, has('findByAttrs') + "assert.deepStrictEqual(await mod.findByAttrs(db, { color: 'red' }), [{ id: 1, name: 'tee' }, { id: 3, name: 'cap' }]);"),
      pgt('several keys must all match', SEED, "assert.deepStrictEqual(await mod.findByAttrs(db, { color: 'red', size: 'L' }), [{ id: 3, name: 'cap' }]);\nassert.deepStrictEqual(await mod.findByAttrs(db, { dishwasher: true }), [{ id: 2, name: 'mug' }]);"),
      pgt('types matter in JSON', SEED, "assert.deepStrictEqual(await mod.findByAttrs(db, { dishwasher: 'true' }), [], 'the string \"true\" is not the boolean true');"),
      pgt('an empty filter matches everything', SEED, "assert.deepStrictEqual((await mod.findByAttrs(db, {})).map((r) => r.id), [1, 2, 3]);"),
      pgt('hostile values stay data', SEED, "const evil = { color: \"red'}'::jsonb OR true --\" };\nassert.deepStrictEqual(await mod.findByAttrs(db, evil), []);"),
    ],
    hints: ['The containment operator `@>` asks whether the left jsonb contains the right one.', '`WHERE attrs @> $1::jsonb` with `[JSON.stringify(filter)]`.'],
    explanation: 'Containment compares JSON values with their types, so the boolean `true` and the string `"true"` differ, which is usually what you want. Serialising the filter in JavaScript and passing it as one parameter means no attribute value can break out into the SQL text.',
    skills: ['injection-defense', 'schema-design'],
  }),
  codeEx({
    slug: 'set-attr',
    title: 'Set one attribute without rewriting the rest',
    prompt: [
      'Export `async function setAttr(db, id, key, value)`: set `attrs[key] = value` for product `id` **in SQL** (merge with `||` and `jsonb_build_object`, or `jsonb_set`), keeping every other key. `value` may be any JSON value (string, number, boolean, object). Return the new `attrs` object, or `null` when the product does not exist.',
    ].join('\n'),
    starter: SA('setAttr(db, id, key, value)'),
    solution: L(
      'export async function setAttr(db, id, key, value) {',
      '  const { rows } = await db.query(',
      "    'UPDATE products SET attrs = attrs || jsonb_build_object($2::text, $3::jsonb) WHERE id = $1 RETURNING attrs',",
      '    [id, key, JSON.stringify(value)],',
      '  );',
      '  return rows[0]?.attrs ?? null;',
      '}',
    ),
    tests: [
      pgt('adds a key and keeps the others', SEED, has('setAttr') + "assert.deepStrictEqual(await mod.setAttr(db, 2, 'capacityMl', 350), { color: 'blue', dishwasher: true, capacityMl: 350 });"),
      pgt('replaces an existing key', SEED, "assert.deepStrictEqual(await mod.setAttr(db, 1, 'size', 'XL'), { color: 'red', size: 'XL' });\nassert.deepStrictEqual((await rows('SELECT attrs FROM products WHERE id = 1'))[0].attrs, { color: 'red', size: 'XL' });"),
      pgt('nested values and booleans keep their types', SEED, "assert.deepStrictEqual(await mod.setAttr(db, 3, 'dims', { w: 20, h: 10 }), { color: 'red', size: 'L', dims: { w: 20, h: 10 } });\nassert.deepStrictEqual(await mod.setAttr(db, 3, 'sale', false), { color: 'red', size: 'L', dims: { w: 20, h: 10 }, sale: false });"),
      pgt('missing products give null; one statement', SEED, "let n = 0;\nconst spy = { query: (text, params) => { n++; return db.query(text, params); } };\nassert.equal(await mod.setAttr(spy, 99, 'x', 1), null);\nassert.equal(n, 1, 'merge in the UPDATE, no SELECT first');\nawait mod.setAttr(spy, 1, 'x', 1);\nassert.equal(n, 2, 'one statement for an existing product too: a SELECT then an UPDATE can lose a concurrent edit');"),
    ],
    hints: ['`attrs || jsonb_build_object($2::text, $3::jsonb)` merges one key.', 'Pass the value as `JSON.stringify(value)` so numbers, booleans and objects keep their JSON types.'],
    explanation: 'Merging in the UPDATE changes one key atomically; reading the object into JavaScript, changing it and writing it back loses a concurrent edit to another key. Casting the value with `::jsonb` from its JSON text keeps `350` a number and `false` a boolean instead of turning everything into strings.',
    skills: ['lost-updates', 'schema-design'],
  }),
  outputEx({
    slug: 'out-json-param',
    prompt: 'What does this print?',
    code: code`
      const filter = { color: 'red', inStock: true, size: null };
      const param = JSON.stringify(filter);
      console.log(param);
      console.log(typeof param, JSON.parse(param).inStock === true);
    `,
    hints: ['`JSON.stringify` keeps `null` and booleans.'],
    explanation: 'The parameter is the JSON text `{"color":"red","inStock":true,"size":null}`, a string, which `::jsonb` parses back into typed JSON on the Postgres side. That round trip is why a jsonb filter can be one safe parameter.',
  }),
  spotEx({
    slug: 'spot-json-concat',
    prompt: 'A search for products with `color` set to `O\'Neil red` fails with a syntax error, and a security scan flags the same function. Which line is the problem?',
    code: code`
      export async function byColor(db, color) {
        const sql = "SELECT id, name FROM products WHERE attrs @> '{\\"color\\":\\"" + color + "\\"}' ORDER BY id";
        const { rows } = await db.query(sql);
        return rows;
      }
    `,
    bugLines: [2],
    hints: ['Where does `color` end up?'],
    explanation: 'Line 2 splices the value into both a JSON literal and a SQL string literal, so a quote breaks the query and lets input rewrite it. Build the object in JavaScript and pass it as `$1::jsonb` with `JSON.stringify({ color })`.',
    skills: ['injection-defense'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2: arrays
const arrays = lesson('array-columns', 'Array Columns and ANY', `
## Small lists inside a row

Postgres columns can hold arrays: \`tags text[]\`. They suit short, unordered lists that belong to the row and are not shared entities (tags, feature flags, allowed IP ranges). Anything with its own attributes or that you join on is better as a separate table.

~~~sql
SELECT id FROM products WHERE $1 = ANY(tags);          -- has this tag
SELECT id FROM products WHERE tags @> ARRAY[$1, $2];    -- has all of these
SELECT id FROM products WHERE tags && $1::text[];       -- has any of these
UPDATE products SET tags = array_append(tags, $2) WHERE id = $1 AND NOT ($2 = ANY(tags));
~~~

Walk through the last line: the \`WHERE\` adds the tag only when it is not already there, in the same statement, so two requests adding the same tag cannot create a duplicate. \`cardinality(tags)\` counts elements, and a GIN index (\`USING gin (tags)\`) speeds up \`@>\` and \`&&\` on large tables.

### Common mistakes

- \`WHERE tags = $1\` when you meant "contains": it compares the whole array.
- Appending without checking, so tags pile up as duplicates.
- Arrays for many-to-many relationships that need their own data (who added the tag, when).
`, [
  quiz({
    slug: 'quiz-array-ops',
    prompt: "`tags` is `{sale,cotton}`. Which condition is **true**?",
    options: ["`tags && ARRAY['sale','new']`", "`tags @> ARRAY['sale','new']`", "`tags = ARRAY['sale']`", "`'new' = ANY(tags)`"],
    answer: 0,
    hints: ['`&&` is "overlaps", `@>` is "contains all".'],
    explanation: '`&&` is true when the arrays share at least one element (`sale`). `@>` needs both `sale` and `new`, `=` compares whole arrays, and `new` is not in the list.',
  }),
  codeEx({
    slug: 'tagged',
    title: 'Find products by tag',
    prompt: [
      'Export `async function tagged(db, anyOf)`: return the ids of products that have **at least one** of the tags in the array `anyOf`, ordered by id. Pass the array as one parameter. An empty `anyOf` returns `[]`.',
    ].join('\n'),
    starter: SA('tagged(db, anyOf)'),
    solution: L(
      'export async function tagged(db, anyOf) {',
      "  const { rows } = await db.query('SELECT id FROM products WHERE tags && $1::text[] ORDER BY id', [anyOf]);",
      '  return rows.map((r) => r.id);',
      '}',
    ),
    tests: [
      pgt('one tag', SEED, has('tagged') + "assert.deepStrictEqual(await mod.tagged(db, ['kitchen']), [2]);"),
      pgt('any of several tags', SEED, "assert.deepStrictEqual(await mod.tagged(db, ['cotton', 'kitchen']), [1, 2]);\nassert.deepStrictEqual(await mod.tagged(db, ['sale', 'nope']), [1]);"),
      pgt('no tags, no rows', SEED, 'assert.deepStrictEqual(await mod.tagged(db, []), []);\nassert.deepStrictEqual(await mod.tagged(db, [\'nope\']), []);'),
    ],
    hints: ['"Any of these" is the overlap operator; "all of these" would be `@>`.', '`tags && $1::text[]` is true when the arrays overlap.'],
    explanation: '`&&` (overlap) expresses "any of these tags" in one condition with one array parameter, and an empty array overlaps nothing, so the empty case needs no special code. `@>` would mean "all of these".',
    skills: ['injection-defense'],
  }),
  codeEx({
    slug: 'add-tag',
    title: 'Add a tag once',
    difficulty: 3,
    prompt: [
      'Export `async function addTag(db, id, tag)`: append `tag` to product `id`\'s `tags` only if it is not already there, in **one statement**. Tags are compared after trimming and lower-casing (do that in JavaScript before sending). Return `\'added\'`, `\'exists\'` (the tag was already there) or `\'missing\'` (no such product).',
      '',
      'Hint: an UPDATE that matches nothing returns no row, and you can tell "missing" from "exists" in one statement with a data-modifying CTE or a second, read-only check only when the update changed nothing.',
    ].join('\n'),
    starter: SA('addTag(db, id, tag)'),
    solution: L(
      'export async function addTag(db, id, tag) {',
      '  const clean = tag.trim().toLowerCase();',
      '  const { rows } = await db.query(',
      "    'WITH upd AS (UPDATE products SET tags = array_append(tags, $2) WHERE id = $1 AND NOT ($2 = ANY(tags)) RETURNING id) ' +",
      "    'SELECT (SELECT count(*) FROM upd)::int AS added, (SELECT count(*) FROM products WHERE id = $1)::int AS found',",
      '    [id, clean],',
      '  );',
      "  if (rows[0].added === 1) return 'added';",
      "  return rows[0].found === 1 ? 'exists' : 'missing';",
      '}',
    ),
    tests: [
      pgt('adds a new tag', SEED, has('addTag') + "assert.equal(await mod.addTag(db, 3, 'Summer '), 'added');\nassert.deepStrictEqual((await rows('SELECT tags FROM products WHERE id = 3'))[0].tags, ['summer']);"),
      pgt('an existing tag is not duplicated', SEED, "assert.equal(await mod.addTag(db, 1, 'SALE'), 'exists');\nassert.deepStrictEqual((await rows('SELECT tags FROM products WHERE id = 1'))[0].tags, ['sale', 'cotton']);"),
      pgt('missing products', SEED, "assert.equal(await mod.addTag(db, 99, 'x'), 'missing');"),
      pgt('repeated adds keep one copy', SEED, "await mod.addTag(db, 2, 'gift');\nawait mod.addTag(db, 2, 'gift');\nawait mod.addTag(db, 2, ' Gift');\nassert.deepStrictEqual((await rows('SELECT tags FROM products WHERE id = 2'))[0].tags, ['kitchen', 'gift']);"),
    ],
    hints: ['The guard `NOT ($2 = ANY(tags))` in the UPDATE\'s WHERE prevents duplicates atomically.', 'To distinguish "exists" from "missing", count the updated rows and the matching product in one query (a CTE), or check existence only after an update that changed nothing.'],
    explanation: 'The membership check inside the UPDATE makes "add if absent" atomic, so concurrent adds of the same tag cannot both append it. A data-modifying CTE reports what happened in the same round trip: the update count says "added", and the existence count separates "exists" from "missing". Normalising in JavaScript first keeps `Gift` and ` gift` from becoming two tags.',
    skills: ['lost-updates', 'idempotency'],
  }),
  codeEx({
    slug: 'remove-tag',
    title: 'Remove a tag in SQL',
    prompt: [
      'Export `async function removeTag(db, id, tag)`: remove every occurrence of `tag` from product `id`\'s tags with `array_remove`, in one statement, and return the remaining tags array, or `null` when the product does not exist.',
    ].join('\n'),
    starter: SA('removeTag(db, id, tag)'),
    solution: L(
      'export async function removeTag(db, id, tag) {',
      "  const { rows } = await db.query('UPDATE products SET tags = array_remove(tags, $2) WHERE id = $1 RETURNING tags', [id, tag]);",
      '  return rows[0]?.tags ?? null;',
      '}',
    ),
    tests: [
      pgt('removes the tag', SEED, has('removeTag') + "assert.deepStrictEqual(await mod.removeTag(db, 1, 'sale'), ['cotton']);"),
      pgt('removing an absent tag changes nothing', SEED, "assert.deepStrictEqual(await mod.removeTag(db, 2, 'sale'), ['kitchen']);\nassert.deepStrictEqual(await mod.removeTag(db, 3, 'x'), []);"),
      pgt('missing products give null', SEED, "assert.equal(await mod.removeTag(db, 42, 'sale'), null);"),
    ],
    hints: ['Postgres has a built-in that removes every matching element from an array.', '`SET tags = array_remove(tags, $2) ... RETURNING tags`.'],
    explanation: '`array_remove` drops every matching element in the database, so there is no read-modify-write in JavaScript to race against a concurrent `addTag`. RETURNING again doubles as the existence check.',
    skills: ['lost-updates'],
    reviewOf: ref(M, 'array-columns', 'add-tag'),
  }),
  matchEx({
    slug: 'match-pg-operators',
    prompt: 'Match each operator with what it tests.',
    pairs: [
      ['`attrs @> \'{"color":"red"}\'`', 'jsonb contains the object'],
      ["`attrs ? 'size'`", 'jsonb has the key'],
      ["`tags && ARRAY['a','b']`", 'arrays share an element'],
      ["`tags @> ARRAY['a','b']`", 'array contains all of them'],
      ['`$1 = ANY(tags)`', 'value is one of the elements'],
    ],
    hints: ['`@>` means "contains" for both jsonb and arrays.'],
    explanation: 'Containment (`@>`), key existence (`?`), overlap (`&&`) and `ANY` cover most jsonb and array filters, and all of them can use GIN indexes.',
  }),
  typedFlashcard({
    slug: 'card-gin',
    front: 'Which index type speeds up `@>` on a jsonb column or `&&` on an array column?',
    back: '**GIN**: `CREATE INDEX ON products USING gin (attrs)`.',
    accept: ['gin', 'GIN', 'a GIN index', 'gin index'],
    explanation: 'A B-tree index cannot answer containment queries; GIN indexes every key or element.',
  }),
]);

export default module_(M, 'jsonb and Arrays', [jsonb, arrays]);
