import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, writtenEx, code } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';
import { t, ref, S, has, realThing } from './_local.mjs';

const M = 'boundary-delivery';

// ---------- Lesson 1: the server/client boundary ----------

const FIND_UNSERIALIZABLE_SOLUTION = `export function findUnserializable(value, path = '', ancestors = []) {
  if (value === null) return [];
  const type = typeof value;
  if (type === 'string' || type === 'boolean') return [];
  if (type === 'number') return Number.isFinite(value) ? [] : [{ path, reason: 'non-finite number' }];
  if (type !== 'object') return [{ path, reason: type }];
  if (ancestors.includes(value)) return [{ path, reason: 'circular' }];
  const inside = [...ancestors, value];
  if (Array.isArray(value)) return value.flatMap((item, i) => findUnserializable(item, path + '[' + i + ']', inside));
  if (value instanceof Date) return [{ path, reason: 'Date' }];
  if (value instanceof Map) return [{ path, reason: 'Map' }];
  if (value instanceof Set) return [{ path, reason: 'Set' }];
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return [{ path, reason: 'class instance' }];
  return Object.keys(value).flatMap((key) => findUnserializable(value[key], path ? path + '.' + key : key, inside));
}`;

const boundary = lesson('server-client-boundary', 'What Crosses the Server/Client Boundary', `
## Two programs, one tree

With server rendering, a "React app" is two programs. One runs on the server, next to the database and the secrets. The other runs in the browser, on a machine you do not control. Modern frameworks let both be written as one component tree, and a **boundary** marks where the server part hands over to the client part. Everything that passes through that boundary (the props of the first client component, the data embedded for hydration, the arguments and results of server actions) is **serialised**, sent over the network and rebuilt on the other side.

This course models the wire format as **JSON**. That gives a short list of what survives:

| value | after \`JSON.parse(JSON.stringify(x))\` |
|---|---|
| string, finite number, boolean, \`null\`, plain object, array | unchanged |
| \`Date\` | an ISO **string** (no longer a Date) |
| \`undefined\` property, function property | the key **disappears** |
| \`NaN\`, \`Infinity\` | \`null\` |
| \`Map\`, \`Set\` | \`{}\` |
| class instance | a plain object with its own fields, methods gone |
| \`BigInt\`, circular reference | throws |

That table describes **this course's model**, in which problems are silent. Real frameworks differ in two ways: their formats keep more types intact (which ones depends on the framework, so check its docs), and they tend to **fail loudly**, for example with an error when a server component passes an ordinary function to a client component, where the model just drops the key. Two rules hold everywhere. First, the **code** of an ordinary function or closure, and the prototype of a class instance, cannot be serialised; the one way a function crosses is as a **reference**: a framework can hand the client an id for a server action, and calling it sends a request back to the server. Second, whatever does cross is **visible to the user**.

### Worked example: a row on its way to the browser

~~~js
const row = { id: 7, name: 'Ana', createdAt: new Date('2026-01-05T09:00:00Z'), passwordHash: 'x9...', onSelect() {} };
const wire = JSON.parse(JSON.stringify(row));
// wire.createdAt  -> '2026-01-05T09:00:00.000Z'   a string: wire.createdAt.getFullYear is not a function
// wire.onSelect   -> undefined                     the key is gone (in this JSON model; a real framework reports an error instead)
// wire.passwordHash -> 'x9...'                     still there, and now in the page source
~~~

Line by line: the date arrives as text and must be turned back into a \`Date\` by the client if it needs one. In this model the callback silently vanishes, so the client component gets no handler; a framework would refuse the prop with an error, which is the better behaviour. The hash crosses perfectly, which is the real problem: serialisation does not know what is secret. **You** choose the fields that cross, by building an explicit, minimal object for the client.

### Server-only code and secrets

The boundary also applies to **code**. A module imported by a client component is bundled and shipped to the browser, together with everything it imports. If that chain reaches a module that reads \`process.env.DB_PASSWORD\` or holds a private key, the secret is in a public JavaScript file. Two conventions guard against it: environment variables reach client code only when their name carries a **public prefix**, and server-only modules are marked so that importing them from client code fails the build.

${realThing('Next.js App Router: files are **server components** by default; a `"use client"` directive at the top of a file marks the boundary (that file and what it imports go to the browser); `"use server"` marks **server actions**; the `server-only` package makes a wrong import a build error; only `NEXT_PUBLIC_`-prefixed env vars are exposed to client code (Vite uses `VITE_` for the same purpose). React Router: `loader` and `action` run on the server in framework mode, and their return values are what crosses.')}

### Common mistakes

- Passing a whole database row as props "because the component only renders the name".
- Passing an ordinary callback from a server component to a client component. It cannot cross (dropped in this model, an error in a real framework); define it on the client or pass a server action.
- Calling \`.getTime()\` on a date that crossed as a string.
- Importing a server helper into a client component for one small function, pulling its secrets into the bundle.
`, [
  quiz({
    slug: 'quiz-json-date',
    prompt: 'A loader returns `{ createdAt: new Date(0) }` and the result is sent to the browser as JSON. What is `data.createdAt` on the client?',
    options: ['The string `"1970-01-01T00:00:00.000Z"`', 'A `Date` object for that same instant in time', 'The number `0`', '`undefined`: the key is dropped'],
    answer: 0,
    hints: ['JSON has no date type.', '`Date.prototype.toJSON` exists.'],
    explanation: '`JSON.stringify` calls the date\'s `toJSON`, which returns an ISO string. `JSON.parse` has no way to know the string was a date, so the client receives text and must construct a `Date` itself if it needs one.',
  }),
  outputEx({
    slug: 'output-json-round-trip',
    title: 'What survives the wire?',
    prompt: 'What does this print?',
    code: code`
      class Money { constructor(cents) { this.cents = cents; } format() { return '$' + this.cents / 100; } }
      const props = { price: new Money(500), tags: new Set(['a']), ratio: NaN, note: undefined, onBuy() {} };
      const wire = JSON.parse(JSON.stringify(props));
      console.log(Object.keys(wire).join(','));
      console.log(JSON.stringify(wire));
      console.log(typeof wire.price.format);
    `,
    hints: ['Keys whose value is `undefined` or a function are dropped.', 'A class instance keeps its own data fields but not its prototype.'],
    explanation: 'The `undefined` and function properties disappear. `NaN` becomes `null`, the `Set` becomes an empty object, and the `Money` instance arrives as a plain `{ cents: 500 }` whose `format` method is gone. Nothing warned about any of it.',
    skills: ['data-transformation'],
  }),
  flashcard({
    slug: 'card-use-client',
    front: 'In the Next.js App Router, what do the `"use client"` and `"use server"` directives mark?',
    back: '`"use client"` at the top of a file marks the server-to-client boundary: that module and everything it imports are sent to the browser. `"use server"` marks functions as server actions: they stay on the server and the client gets a reference it can call.',
    explanation: 'Both directives describe the same boundary from each side: which code ships to the browser, and which server code may be invoked from it.',
  }),
  codeEx({
    slug: 'is-wire-safe',
    title: 'Can this value cross unchanged?',
    prompt: `Export \`isWireSafe(value)\`. Return \`true\` only if the value survives a JSON round trip **unchanged**:

- \`null\`, strings, booleans and **finite** numbers are safe;
- arrays are safe when every item is safe;
- **plain** objects (prototype \`Object.prototype\` or \`null\`) are safe when every own enumerable value is safe;
- everything else is not: \`undefined\`, functions, symbols, bigints, \`NaN\`/\`Infinity\`, Dates, Maps, Sets and other class instances.`,
    starter: S('isWireSafe(value)'),
    solution: `export function isWireSafe(value) {
  if (value === null) return true;
  const type = typeof value;
  if (type === 'string' || type === 'boolean') return true;
  if (type === 'number') return Number.isFinite(value);
  if (type !== 'object') return false;
  if (Array.isArray(value)) return value.every(isWireSafe);
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return false;
  return Object.values(value).every(isWireSafe);
}`,
    tests: [
      t('primitives', `${has('isWireSafe')} for (const v of [null, 'a', '', 0, -1.5, true, false]) assert.equal(mod.isWireSafe(v), true, JSON.stringify(v)); for (const v of [undefined, NaN, Infinity, -Infinity, 10n, Symbol('s'), () => {}]) assert.equal(mod.isWireSafe(v), false, String(v));`),
      t('nested plain data', `${has('isWireSafe')} assert.equal(mod.isWireSafe({ user: { id: 1, tags: ['a', 'b'], meta: null }, list: [[1], [{ ok: true }]] }), true); assert.equal(mod.isWireSafe([]), true); assert.equal(mod.isWireSafe({}), true); assert.equal(mod.isWireSafe(Object.create(null)), true);`),
      t('unsafe values anywhere inside', `${has('isWireSafe')} assert.equal(mod.isWireSafe({ a: { b: [1, undefined] } }), false); assert.equal(mod.isWireSafe({ onClick: () => {} }), false); assert.equal(mod.isWireSafe([{ n: NaN }]), false); assert.equal(mod.isWireSafe({ note: undefined }), false);`),
      t('dates, maps, sets, class instances', `${has('isWireSafe')} class Money { constructor() { this.cents = 1; } } assert.equal(mod.isWireSafe(new Date(0)), false); assert.equal(mod.isWireSafe({ at: new Date(0) }), false); assert.equal(mod.isWireSafe(new Map()), false); assert.equal(mod.isWireSafe([new Set()]), false); assert.equal(mod.isWireSafe({ price: new Money() }), false);`),
    ],
    hints: ['Deal with `null` first (its `typeof` is `"object"`), then the primitive types.', 'Arrays recurse with `every`. For other objects, `Object.getPrototypeOf(value)` tells a plain object from a Date, Map or class instance.', 'A plain object is safe only if all of `Object.values(value)` are safe.'],
    explanation: 'The prototype check is what separates data from behaviour: plain objects carry only fields, while Dates, Maps and class instances depend on a prototype that JSON cannot send. Checking for *unchanged* round trips (rather than "does not throw") catches the silent cases, such as a dropped `undefined` key or `NaN` turning into `null`.',
    skills: ['type-narrowing', 'recursion'],
    reviewOf: ref(M, 'server-client-boundary', 'find-unserializable'),
  }),
  codeEx({
    slug: 'revive-dates',
    title: 'Dates arrive as strings',
    prompt: `The server sent a row through JSON, so its date fields are ISO strings. Export \`reviveDates(row, fields)\`: return a **new** object in which every listed field that holds a string is replaced by \`new Date(thatString)\`. Fields that are \`null\`, missing or not strings stay as they are, and missing fields must not be added. Do not modify \`row\`.`,
    starter: S('reviveDates(row, fields)'),
    solution: `export function reviveDates(row, fields) {
  const out = { ...row };
  for (const field of fields) {
    if (typeof out[field] === 'string') out[field] = new Date(out[field]);
  }
  return out;
}`,
    tests: [
      t('revives listed fields', `${has('reviveDates')} const wire = JSON.parse(JSON.stringify({ id: 1, createdAt: new Date('2026-01-05T09:00:00Z'), name: 'Ana' })); assert.equal(typeof wire.createdAt, 'string'); const out = mod.reviveDates(wire, ['createdAt']); assert.ok(out.createdAt instanceof Date); assert.equal(out.createdAt.getTime(), Date.UTC(2026, 0, 5, 9)); assert.equal(out.name, 'Ana'); assert.equal(out.id, 1);`),
      t('null and missing fields are left alone', `${has('reviveDates')} const out = mod.reviveDates({ id: 1, deletedAt: null }, ['deletedAt', 'archivedAt']); assert.deepStrictEqual(out, { id: 1, deletedAt: null }); assert.equal(Object.hasOwn(out, 'archivedAt'), false);`),
      t('other fields keep their type', `${has('reviveDates')} const out = mod.reviveDates({ title: '2026-01-05', at: '2026-01-05T00:00:00Z' }, ['at']); assert.equal(out.title, '2026-01-05'); assert.ok(out.at instanceof Date);`),
      t('does not mutate the input', `${has('reviveDates')} const row = Object.freeze({ at: '2026-01-05T00:00:00Z' }); const out = mod.reviveDates(row, ['at']); assert.notEqual(out, row); assert.equal(row.at, '2026-01-05T00:00:00Z');`),
    ],
    hints: ['Copy the row with a spread, then loop over the field names.', 'Convert only when `typeof value === "string"`, which also skips `null` and missing keys.'],
    explanation: 'The client has to know **which** fields are dates, because a string that looks like a date may be a title. Listing them explicitly is the simplest contract. Copying first keeps the cached wire data intact, so other readers of the same data are not surprised by a changed type.',
    skills: ['immutability'],
  }),
  fnEx({
    slug: 'public-env',
    title: 'Which env vars may reach the browser?',
    difficulty: 1,
    prompt: 'Export `publicEnv(env, prefix)`. Return a new object with only the entries of `env` whose **key starts with** `prefix` (for example `"PUBLIC_"`). Everything else stays on the server.',
    fn: 'publicEnv',
    starter: S('publicEnv(env, prefix)'),
    solution: 'export function publicEnv(env, prefix) {\n  return Object.fromEntries(Object.entries(env).filter(([key]) => key.startsWith(prefix)));\n}',
    cases: [
      { args: [{ PUBLIC_API_URL: 'https://api.example', DB_PASSWORD: 'hunter2', PUBLIC_SENTRY_DSN: 'dsn' }, 'PUBLIC_'], expect: { PUBLIC_API_URL: 'https://api.example', PUBLIC_SENTRY_DSN: 'dsn' } },
      { args: [{ DB_PASSWORD: 'x', SESSION_SECRET: 'y' }, 'PUBLIC_'], expect: {} },
      { args: [{ NOT_PUBLIC_KEY: 'secret', PUBLIC_KEY: 'pk' }, 'PUBLIC_'], expect: { PUBLIC_KEY: 'pk' } },
      { args: [{ VITE_TITLE: 'App', TITLE: 'x' }, 'VITE_'], expect: { VITE_TITLE: 'App' } },
    ],
    hints: ['`Object.entries` → `filter` → `Object.fromEntries`.', 'Use `startsWith`, not `includes`: `NOT_PUBLIC_KEY` is not public.'],
    explanation: 'An allow-list by prefix makes exposure a deliberate act: a variable reaches client code only if someone named it as public. Anything exposed this way is readable by every visitor, so it must never hold a secret, whatever its name says.',
  }),
  fnEx({
    slug: 'find-leaks',
    title: 'Server-only code in the client bundle',
    prompt: `Export \`findLeaks(graph, entry)\`. \`graph\` maps a module name to \`{ imports: [...], serverOnly?: true }\`. \`entry\` is a client component's module: it and everything it imports (transitively) is bundled for the browser.

Return the import chains that pull a **server-only** module into that bundle: one array per reachable server-only module, from \`entry\` to that module, using the **shortest** chain. Order the chains by breadth-first discovery (follow \`imports\` in listed order). Do not look inside a server-only module's own imports. Modules missing from \`graph\` (external packages) are ignored. Import cycles must not hang.`,
    fn: 'findLeaks',
    starter: S('findLeaks(graph, entry)'),
    solution: `export function findLeaks(graph, entry) {
  const leaks = [];
  const seen = new Set([entry]);
  const queue = [[entry]];
  while (queue.length) {
    const chain = queue.shift();
    const mod = graph[chain[chain.length - 1]];
    if (!mod) continue;
    if (mod.serverOnly) {
      leaks.push(chain);
      continue;
    }
    for (const dep of mod.imports ?? []) {
      if (seen.has(dep)) continue;
      seen.add(dep);
      queue.push([...chain, dep]);
    }
  }
  return leaks;
}`,
    cases: [
      { args: [{ 'Cart.client.js': { imports: ['format.js'] }, 'format.js': { imports: [] } }, 'Cart.client.js'], expect: [] },
      { args: [{ 'Cart.client.js': { imports: ['pricing.js'] }, 'pricing.js': { imports: ['db.server.js'] }, 'db.server.js': { imports: ['pg'], serverOnly: true } }, 'Cart.client.js'], expect: [['Cart.client.js', 'pricing.js', 'db.server.js']] },
      { args: [{ 'A.client.js': { imports: ['b.js', 'secrets.js'] }, 'b.js': { imports: ['c.js'] }, 'c.js': { imports: ['secrets.js', 'mailer.js'] }, 'secrets.js': { imports: [], serverOnly: true }, 'mailer.js': { imports: ['secrets.js'], serverOnly: true } }, 'A.client.js'], expect: [['A.client.js', 'secrets.js'], ['A.client.js', 'b.js', 'c.js', 'mailer.js']] },
      { args: [{ 'A.client.js': { imports: ['b.js'] }, 'b.js': { imports: ['A.client.js', 'c.js'] }, 'c.js': { imports: ['b.js'] } }, 'A.client.js'], expect: [] },
      { args: [{ 'A.client.js': { imports: ['react', 'auth.js'] }, 'auth.js': { imports: ['session.js'], serverOnly: true }, 'session.js': { imports: [], serverOnly: true } }, 'A.client.js'], expect: [['A.client.js', 'auth.js']] },
    ],
    hints: ['Breadth-first search, with whole chains in the queue: start with `[[entry]]`.', 'Keep a `seen` set of module names so each module is queued once; that handles cycles and gives the shortest chain.', 'When the module at the end of a chain is server-only, record the chain and do not expand it further.'],
    explanation: 'A breadth-first walk finds each module by its shortest import chain, and the chain is exactly what a developer needs to fix the leak: it shows which innocent-looking import leads to the server-only module. Real bundlers perform this reachability analysis, and "server-only" markers turn a leak into a build error with a similar trace.',
    skills: ['problem-solving', 'modules'],
  }),
  spotEx({
    slug: 'spot-whole-row',
    title: 'Password hashes in the page source',
    prompt: 'Viewing the page source of the team page shows every member\'s `passwordHash` and `resetToken` inside the embedded data, although the UI only shows names. The server component below passes props to a client component. Click the faulty line.',
    code: code`
      async function TeamPage({ params }) {
        const members = await db.users.where({ teamId: params.teamId });
        const title = 'Team ' + params.teamId;
        return h(MemberList, { title, members });
      }
    `,
    bugLines: [4],
    hints: ['Everything in the props of a client component is serialised and sent.', 'What does `MemberList` actually need?'],
    explanation: 'Line 4 hands the full database rows across the boundary, so every column is serialised into the response. Map the rows to the fields the client needs (for example `{ id, name }`) before passing them. Serialisation cannot tell a secret from a name.',
    skills: ['debugging', 'authorization'],
  }),
  pureFnEx({
    slug: 'to-client-shape',
    title: 'An explicit shape for the client',
    difficulty: 1,
    prompt: 'Export `pickFields(row, fields)`. Return a new object with only the listed fields that `row` has as own properties, in the order of `fields`. Do not modify `row`.',
    fn: 'pickFields',
    starter: S('pickFields(row, fields)'),
    solution: `export function pickFields(row, fields) {
  const out = {};
  for (const field of fields) {
    if (Object.hasOwn(row, field)) out[field] = row[field];
  }
  return out;
}`,
    cases: [
      { args: [{ id: 7, name: 'Ana', passwordHash: 'x9', resetToken: 't' }, ['id', 'name']], expect: { id: 7, name: 'Ana' } },
      { args: [{ id: 7, name: 'Ana' }, ['id', 'avatarUrl']], expect: { id: 7 } },
      { args: [{ id: 7, name: null }, ['name']], expect: { name: null } },
      { args: [{ id: 7 }, []], expect: {} },
      { args: [{ id: 7 }, ['toString']], expect: {} },
    ],
    hints: ['Build a fresh object; copy a field only if the row has it.', '`Object.hasOwn` keeps inherited names such as `toString` out.'],
    explanation: 'An allow-list of fields means a new column (say `resetToken`) stays on the server until someone decides to expose it. A deny-list, or passing the whole row, leaks every column added later. This is the data-side twin of the public env prefix.',
    skills: ['immutability', 'authorization'],
  }),
  matchEx({
    slug: 'match-wire-results',
    title: 'What arrives?',
    prompt: 'Each value is a property of an object sent through `JSON.stringify` / `JSON.parse`. Match it to what the client finds.',
    pairs: [
      ['`new Date(0)`', 'an ISO date string'],
      ['`() => save()`', 'the key is missing'],
      ['`NaN`', 'null'],
      ['`new Map([["a", 1]])`', 'an empty object'],
      ['`10n` (a BigInt)', 'nothing: stringify throws'],
      ['`{ id: 7, tags: ["x"] }`', 'an equal plain object'],
    ],
    hints: ['Only plain data survives unchanged.'],
    explanation: 'JSON keeps strings, finite numbers, booleans, null, arrays and plain objects. Everything else is converted, dropped or rejected, mostly without any warning.',
  }),
  parsonsEx({
    slug: 'parsons-find-leaks',
    title: 'Arrange the bundle walk',
    prompt: 'Arrange the loop that finds server-only modules reachable from a client entry.',
    lines: [
      'while (queue.length) {',
      '  const chain = queue.shift();',
      '  const mod = graph[chain.at(-1)];',
      '  if (!mod) continue;',
      '  if (mod.serverOnly) { leaks.push(chain); continue; }',
      '  for (const dep of mod.imports) {',
      '    if (!seen.has(dep)) { seen.add(dep); queue.push([...chain, dep]); }',
      '  }',
      '}',
    ],
    distractors: ['  const chain = queue.pop();'],
    hints: ['Breadth-first search takes from the front of the queue.', 'A missing module must be skipped before its fields are read.'],
    explanation: 'Take the oldest chain, look up its last module, skip externals, record and stop at a server-only module, otherwise queue each unseen import. The distractor uses `pop`, which makes the walk depth-first and no longer guarantees the shortest chain.',
  }),
  fillEx({
    slug: 'fill-plain-object',
    title: 'Data or behaviour?',
    prompt: 'Complete the check for "a plain object that JSON can carry".',
    template: 'const proto = Object.___(value);\nconst plain = proto === Object.___ || proto === ___;',
    blanks: [['getPrototypeOf'], ['prototype'], ['null']],
    hints: ['A class instance has its class\'s prototype.', 'Objects made with `Object.create(null)` have no prototype at all.'],
    explanation: 'A plain object\'s prototype is `Object.prototype` (or `null`). A Date, Map or class instance has a different prototype, which carries the behaviour that cannot be serialised.',
    skills: ['type-narrowing'],
  }),
  stepsEx({
    slug: 'steps-boundary-props',
    title: 'Worked example: props for a client component',
    prompt: 'A server component renders `h(InvoiceRow, { invoice, onPay, dueDate })`, where `InvoiceRow` is a client component, `invoice` is a database row, `onPay` is an ordinary function defined in the server component and `dueDate` is a `Date`. Use this course\'s model: the wire format is plain JSON.',
    steps: [
      { text: 'The props are serialised on the server. Start with `onPay`, an ordinary function.', question: 'What does the client component receive as `onPay`?', options: ['`undefined`', 'The same function', 'The function\'s source text', 'A `null` value'], answer: 0 },
      { text: 'An ordinary function cannot be serialised. In this JSON model the key is dropped and the button does nothing; a real framework would report an error at this point instead. Either way the handler has to be defined **in the client component** (or be a server action, which crosses as a reference). Next: `dueDate`.', question: 'What does `dueDate.getTime()` do on the client?', options: ['Returns the timestamp in ms', 'Throws: it is a string', 'Returns `NaN`', 'Returns `0`'], answer: 1 },
      { text: 'The date arrived as an ISO string, and strings have no `getTime`. The client must build a `Date` from it. Last: `invoice`, the full row with fields such as `internalNotes` and `costPrice`.', question: 'Who can read `invoice.costPrice`?', options: ['Only the server', 'Only the code of `InvoiceRow`', 'Anyone who opens the page', 'Only signed-in admins'], answer: 2 },
      { text: 'Every serialised prop is in the response, so anyone who can load the page can read it, whether or not the component renders it. The fix for all three: pass a small explicit object (`{ id, total, dueDate: iso }`), define the click handler on the client, and let it call a server action.' },
    ],
    hints: ['Ask of each prop: can it be written as JSON, and should the user see it?'],
    explanation: 'The boundary changes props in three ways: behaviour does not cross, rich types are flattened, and everything that crosses is public. Designing the prop object deliberately handles all three.',
  }),
  codeEx({
    slug: 'find-unserializable',
    title: 'Challenge: report what will not cross',
    difficulty: 3,
    prompt: `Export \`findUnserializable(value, path = '')\`. Return a list of \`{ path, reason }\` for every part of \`value\` that would not survive a JSON round trip unchanged, in traversal order (object keys in insertion order, array items by index).

Paths: the root is \`''\`; object keys are joined with \`.\` (\`user.createdAt\`); array indexes use brackets (\`items[2].price\`, \`[0]\` at the root).

Reasons:

- \`'undefined'\`, \`'function'\`, \`'symbol'\`, \`'bigint'\` (the \`typeof\` name);
- \`'non-finite number'\` for \`NaN\` and ±\`Infinity\`;
- \`'Date'\`, \`'Map'\`, \`'Set'\`;
- \`'class instance'\` for any other object whose prototype is neither \`Object.prototype\` nor \`null\`;
- \`'circular'\` when an object or array contains itself (directly or through descendants) — report it at the path where the cycle closes and do not descend again.

Do not descend into Dates, Maps, Sets or class instances. The same object appearing twice in **different** branches is not circular.`,
    starter: "export function findUnserializable(value, path = '') {\n  // your code here\n}\n",
    solution: FIND_UNSERIALIZABLE_SOLUTION,
    tests: [
      t('clean data gives an empty list', `${has('findUnserializable')} assert.deepStrictEqual(mod.findUnserializable({ id: 1, tags: ['a'], meta: null, nested: { ok: true, n: 0.5 } }), []); assert.deepStrictEqual(mod.findUnserializable('x'), []); assert.deepStrictEqual(mod.findUnserializable(null), []);`),
      t('root-level problems use an empty path', `${has('findUnserializable')} assert.deepStrictEqual(mod.findUnserializable(undefined), [{ path: '', reason: 'undefined' }]); assert.deepStrictEqual(mod.findUnserializable(new Date(0)), [{ path: '', reason: 'Date' }]); assert.deepStrictEqual(mod.findUnserializable(NaN), [{ path: '', reason: 'non-finite number' }]);`),
      t('paths through objects and arrays', `${has('findUnserializable')} const value = { user: { name: 'Ana', createdAt: new Date(0), onClick: () => {} }, items: [{ price: 1 }, { price: Infinity }, undefined], id: 10n }; assert.deepStrictEqual(mod.findUnserializable(value), [{ path: 'user.createdAt', reason: 'Date' }, { path: 'user.onClick', reason: 'function' }, { path: 'items[1].price', reason: 'non-finite number' }, { path: 'items[2]', reason: 'undefined' }, { path: 'id', reason: 'bigint' }]);`),
      t('array at the root, nested arrays', `${has('findUnserializable')} assert.deepStrictEqual(mod.findUnserializable([1, [2, Symbol('s')], { a: [undefined] }]), [{ path: '[1][1]', reason: 'symbol' }, { path: '[2].a[0]', reason: 'undefined' }]);`),
      t('maps, sets and class instances are reported, not entered', `${has('findUnserializable')} class Money { constructor() { this.cents = NaN; } } const value = { price: new Money(), seen: new Set([1]), index: new Map(), bare: Object.create(null) }; assert.deepStrictEqual(mod.findUnserializable(value), [{ path: 'price', reason: 'class instance' }, { path: 'seen', reason: 'Set' }, { path: 'index', reason: 'Map' }]);`),
      t('cycles are reported once and do not hang', `${has('findUnserializable')} const node = { name: 'a', children: [] }; node.children.push({ name: 'b', parent: node }); assert.deepStrictEqual(mod.findUnserializable(node), [{ path: 'children[0].parent', reason: 'circular' }]); const self = []; self.push(self); assert.deepStrictEqual(mod.findUnserializable(self), [{ path: '[0]', reason: 'circular' }]);`),
      t('shared but not circular', `${has('findUnserializable')} const shared = { ok: true }; assert.deepStrictEqual(mod.findUnserializable({ a: shared, b: shared, list: [shared] }), []);`),
    ],
    hints: ['Recurse with two extra pieces of state: the path so far and the list of **ancestors** (objects on the way from the root to here).', 'Order the checks: `null`, primitives by `typeof`, the cycle check, arrays, then Date / Map / Set / other prototypes, and finally plain objects.', 'A value is circular only if it is one of its own ancestors. A set of every object ever seen would wrongly flag an object that is shared by two branches.', 'Build child paths as `path + "[" + i + "]"` for arrays and `path ? path + "." + key : key` for objects.'],
    explanation: 'The function is `isWireSafe` turned into a diagnostic: instead of one boolean it names every offending path and why. Tracking the ancestor chain (not a global "seen" set) is what distinguishes a real cycle, which `JSON.stringify` rejects, from one object referenced twice, which it handles. Frameworks print errors of exactly this kind when a server component passes a non-serialisable prop to a client component.',
    skills: ['recursion', 'type-narrowing'],
  }),
]);

// ---------- Lesson 2: server actions, splitting, modes ----------

const delivery = lesson('actions-splitting-modes', 'Server Actions as Endpoints, Code Splitting and Rendering Modes', `
## A server action is an endpoint

A **server action** looks like a function call: the client component imports \`renameProject\` and calls it from a form. What actually happens is a network request. The framework creates an HTTP endpoint for the function, and the "call" is a POST to it with the serialised arguments. Two consequences follow, and neither is visible in the code:

1. **Anyone can call it**, with **any arguments**, without your UI. The form's validation, hidden buttons and disabled states do not exist for a hand-written request.
2. The arguments are **client input**, exactly like a request body. An \`ownerId\` argument is a claim, not a fact.

So an action needs what every endpoint needs, in this order: **authenticate** (who is calling, from the session), **validate** (is the input well-formed), **authorize** (may this user do this to this record), and only then **write**. Input validation is owned by **Forms, Validation & UX** and **API Design & Data Contracts**, access checks by **Web Security & Auth Fundamentals**. The point here is that the RPC syntax does not excuse an action from any of them.

### Worked example: the four steps

~~~js
function renameProject(input, ctx, db) {
  if (!ctx.user) return { ok: false, status: 401 };                        // 1 authenticate
  const name = typeof input?.name === 'string' ? input.name.trim() : '';
  if (!name || name.length > 60) return { ok: false, status: 400 };        // 2 validate
  const project = db.projects.find((p) => p.id === input.id);
  if (!project || project.ownerId !== ctx.user.id) return { ok: false, status: 404 };  // 3 authorize
  project.name = name;                                                     // 4 write
  return { ok: true };
}
~~~

Line by line: identity comes from \`ctx\` (the session), never from \`input\`. The name is checked for type and length before it is used. Ownership is compared with the session's user id; a project that exists but belongs to someone else gets the same 404 as a missing one, so the action does not reveal which ids exist.

## Delivery: how much JavaScript, and in what order

**Code splitting** cuts the bundle along the route tree. Each route's code is its own **chunk**, loaded when that route is first needed, on top of a **shared** chunk (framework and common code). The first visit pays for the shared chunk plus the chunks of one chain; a later navigation pays only for chunks it does not have yet.

Splitting can create a new waterfall. If the route's code must arrive before the app knows what data to fetch, the requests line up: **chunk, then data**. The same fix as in the loaders lesson applies: know the route's needs from the URL, and start the chunk and the data **in parallel** (and preload both when the user hovers the link). To reason about any page load, list the requests with what each one waits for; the page is ready at the end of the longest chain.

## Rendering modes, briefly

Where and when HTML is produced is a per-page choice: **SSG** (at build time), **ISR** (static, regenerated in the background), **SSR** (per request) or **CSR** (in the browser). **Architecture Decisions & Boundaries** owns that decision and **Performance & Caching** owns the HTTP caching behind it. Everything in this course works the same in each mode: routes match, loaders provide data, the tree renders, and the client hydrates.

${realThing('Next.js: server actions (`"use server"`), automatic per-route code splitting, `next/dynamic` and `<Link>` prefetching. React Router: a route\'s `lazy` property, with the `loader` kept separate so data and code load in parallel. React: `lazy()` with `<Suspense>` and dynamic `import()`. TanStack Query: `prefetchQuery` on hover.')}

### Common mistakes

- Trusting an action's arguments because "only our form calls it".
- Checking that the user is signed in, but not that the record is theirs.
- Putting everything in one bundle, or splitting so finely that every click waits for a download.
- Loading a route's code first and only then starting its data request.
`, [
  quiz({
    slug: 'quiz-action-is-endpoint',
    prompt: 'A server action `deleteProject(projectId)` is only ever called from a "Delete" button that is rendered for the project\'s owner. Who can invoke the action?',
    options: ['Anyone who can send a request', 'Only users who see the button', 'Only the project\'s owner', 'Only code in the same module'],
    answer: 0,
    hints: ['What does the call become on the network?'],
    explanation: 'A server action is exposed as an HTTP endpoint. Anyone can send that request with any `projectId`, whether or not the UI showed them a button, so the action itself must check the session and the ownership.',
    skills: ['authorization'],
  }),
  codeEx({
    slug: 'rename-project',
    title: 'An action with all four steps',
    prompt: `Export \`renameProject(input, ctx, db)\`: the server side of a "rename" form. \`ctx.user\` is the session's user (\`{ id }\`) or \`null\`. \`db.projects\` is an array of \`{ id, ownerId, name }\`. \`input\` is whatever the client sent.

1. No \`ctx.user\` → \`{ ok: false, status: 401, error: 'unauthenticated' }\`.
2. \`input\` must be an object whose \`id\` and \`name\` are strings, and \`name.trim()\` must be 1–60 characters → otherwise \`{ ok: false, status: 400, error: 'invalid input' }\`.
3. The project must exist **and** belong to \`ctx.user.id\` → otherwise \`{ ok: false, status: 404, error: 'not found' }\` (the same answer for both cases).
4. Store the trimmed name and return \`{ ok: true, project: { id, name } }\`.

Nothing in \`input\` other than \`id\` and \`name\` may influence the result. A failed call must not change \`db\`.`,
    starter: S('renameProject(input, ctx, db)'),
    solution: `export function renameProject(input, ctx, db) {
  if (!ctx.user) return { ok: false, status: 401, error: 'unauthenticated' };
  if (!input || typeof input !== 'object' || typeof input.id !== 'string' || typeof input.name !== 'string') {
    return { ok: false, status: 400, error: 'invalid input' };
  }
  const name = input.name.trim();
  if (name.length < 1 || name.length > 60) return { ok: false, status: 400, error: 'invalid input' };
  const project = db.projects.find((p) => p.id === input.id);
  if (!project || project.ownerId !== ctx.user.id) return { ok: false, status: 404, error: 'not found' };
  project.name = name;
  return { ok: true, project: { id: project.id, name } };
}`,
    tests: [
      t('owner renames, name is trimmed', `${has('renameProject')} const db = { projects: [{ id: 'p1', ownerId: 'u1', name: 'Old' }] }; assert.deepStrictEqual(mod.renameProject({ id: 'p1', name: '  New name  ' }, { user: { id: 'u1' } }, db), { ok: true, project: { id: 'p1', name: 'New name' } }); assert.equal(db.projects[0].name, 'New name');`),
      t('no session: 401 before anything else', `${has('renameProject')} const db = { projects: [{ id: 'p1', ownerId: 'u1', name: 'Old' }] }; assert.deepStrictEqual(mod.renameProject({ id: 'p1', name: 'X' }, { user: null }, db), { ok: false, status: 401, error: 'unauthenticated' }); assert.deepStrictEqual(mod.renameProject(null, { user: null }, db), { ok: false, status: 401, error: 'unauthenticated' }); assert.equal(db.projects[0].name, 'Old');`),
      t('hostile input shapes: 400', `${has('renameProject')} const db = { projects: [{ id: 'p1', ownerId: 'u1', name: 'Old' }] }; const ctx = { user: { id: 'u1' } }; for (const input of [null, undefined, 'p1', { id: 'p1' }, { id: 'p1', name: 42 }, { id: 'p1', name: ['a'] }, { id: 'p1', name: { trim: () => 'x', length: 1 } }, { id: 7, name: 'ok' }, { id: 'p1', name: '   ' }, { id: 'p1', name: 'x'.repeat(61) }]) assert.deepStrictEqual(mod.renameProject(input, ctx, db), { ok: false, status: 400, error: 'invalid input' }, JSON.stringify(input)); assert.equal(db.projects[0].name, 'Old');`),
      t('sixty characters is allowed', `${has('renameProject')} const db = { projects: [{ id: 'p1', ownerId: 'u1', name: 'Old' }] }; assert.equal(mod.renameProject({ id: 'p1', name: 'x'.repeat(60) }, { user: { id: 'u1' } }, db).ok, true);`),
      t("someone else's project looks exactly like a missing one", `${has('renameProject')} const db = { projects: [{ id: 'p1', ownerId: 'u1', name: 'Old' }] }; const other = mod.renameProject({ id: 'p1', name: 'Mine now' }, { user: { id: 'u2' } }, db); const missing = mod.renameProject({ id: 'nope', name: 'Mine now' }, { user: { id: 'u2' } }, db); assert.deepStrictEqual(other, { ok: false, status: 404, error: 'not found' }); assert.deepStrictEqual(missing, other); assert.equal(db.projects[0].name, 'Old');`),
      t('claims in the input are ignored', `${has('renameProject')} const db = { projects: [{ id: 'p1', ownerId: 'u1', name: 'Old' }] }; const res = mod.renameProject({ id: 'p1', name: 'Hacked', ownerId: 'u2', userId: 'u1', isAdmin: true }, { user: { id: 'u2' } }, db); assert.equal(res.status, 404); assert.deepStrictEqual(db.projects[0], { id: 'p1', ownerId: 'u1', name: 'Old' });`),
    ],
    hints: ['Follow the order in the prompt: session, input shape, ownership, write.', 'Check `typeof input.name === "string"` before calling `.trim()`; the input may be `null`, a string, or an object with a fake `trim`.', 'Ownership compares `project.ownerId` with `ctx.user.id`. Do not read an owner or user id from `input`.'],
    explanation: 'Each step guards the next: there is no point validating input from an anonymous caller, and no safe way to look up a record with an unvalidated id. The tests call the function the way an attacker would, with malformed bodies and extra fields claiming ownership, because nothing forces a real caller to go through your form. Returning the same 404 for "not yours" and "does not exist" keeps the action from confirming which ids are real.',
    skills: ['authorization', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-trusts-userid',
    title: 'Anyone can delete any account',
    prompt: 'A request sent by hand with another user\'s id deletes that user\'s account, although the caller is signed in as someone else. Click the faulty line of this server action.',
    code: code`
      async function deleteAccount(input, ctx, db) {
        if (!ctx.user) return { ok: false, status: 401 };
        if (typeof input.userId !== 'string') return { ok: false, status: 400 };
        await db.users.delete({ id: input.userId });
        return { ok: true };
      }
    `,
    bugLines: [4],
    hints: ['Where does the id of the account to delete come from?', 'Who decides which account belongs to the caller?'],
    explanation: 'Line 4 deletes the account named by the client. The action authenticates the caller and validates the type, but never checks that the caller may delete *that* account. For "delete my account" the id must come from the session (`ctx.user.id`); the argument should not exist at all.',
    skills: ['debugging', 'authorization'],
    reviewOf: ref(M, 'actions-splitting-modes', 'review-settings-pr'),
  }),
  parsonsEx({
    slug: 'parsons-action-order',
    title: 'Arrange the action',
    prompt: 'Arrange the body of an `archiveInvoice(input, ctx, db)` action.',
    lines: [
      "if (!ctx.user) return { ok: false, status: 401 };",
      "if (typeof input?.id !== 'string') return { ok: false, status: 400 };",
      'const invoice = db.invoices.find((row) => row.id === input.id);',
      "if (!invoice || invoice.orgId !== ctx.user.orgId) return { ok: false, status: 404 };",
      'invoice.archived = true;',
      'return { ok: true };',
    ],
    distractors: ["if (!invoice || invoice.orgId !== input.orgId) return { ok: false, status: 404 };"],
    hints: ['Authenticate, validate, authorize, write.', 'Which `orgId` can the caller not forge?'],
    explanation: 'The session check comes first, then the input check, then the lookup and the tenant check, then the write. The distractor compares against an `orgId` supplied by the caller, which an attacker would simply set to the victim\'s organisation.',
    skills: ['authorization'],
  }),
  fnEx({
    slug: 'first-load-kb',
    title: 'What does the first visit download?',
    difficulty: 1,
    prompt: 'Export `firstLoadKb(chain, manifest)`. `chain` lists the route ids of the matched chain. `manifest` is `{ shared, routes }`: the size of the shared chunk in KB and the size of each route\'s chunk by id. Return the total KB for a first visit: the shared chunk plus the chunk of every route in the chain. Routes missing from `manifest.routes` have no chunk of their own (0 KB).',
    fn: 'firstLoadKb',
    starter: S('firstLoadKb(chain, manifest)'),
    solution: 'export function firstLoadKb(chain, manifest) {\n  return chain.reduce((sum, id) => sum + (manifest.routes[id] ?? 0), manifest.shared);\n}',
    cases: [
      { args: [['root', 'team', 'members'], { shared: 90, routes: { root: 12, team: 30, members: 18, settings: 45 } }], expect: 150 },
      { args: [['root', 'home'], { shared: 90, routes: { root: 12, team: 30 } }], expect: 102 },
      { args: [[], { shared: 90, routes: {} }], expect: 90 },
      { args: [['root', 'team', 'settings'], { shared: 90, routes: { root: 12, team: 30, members: 18, settings: 45 } }], expect: 177 },
    ],
    hints: ['Start the sum at `manifest.shared`.', 'Use `?? 0` for routes without a chunk.'],
    explanation: 'With route-based splitting a first visit pays for the shared chunk and one chain of route chunks, not for the whole app. The `settings` chunk (45 KB) costs nothing until someone opens settings.',
  }),
  pureFnEx({
    slug: 'chunks-to-load',
    title: 'What does a navigation download?',
    prompt: `Export \`chunksToLoad(chain, manifest, loaded)\`. \`loaded\` lists chunk names the browser already has (\`'shared'\` and route ids). Return \`{ chunks, kb }\`:

- \`chunks\`: the names still needed for this chain, in the order \`'shared'\` first and then the chain's route ids, skipping names in \`loaded\` and routes with no chunk in \`manifest.routes\`;
- \`kb\`: their total size.

Do not modify the inputs.`,
    fn: 'chunksToLoad',
    starter: S('chunksToLoad(chain, manifest, loaded)'),
    solution: `export function chunksToLoad(chain, manifest, loaded) {
  const sizes = { shared: manifest.shared, ...manifest.routes };
  const chunks = ['shared', ...chain].filter((name) => Object.hasOwn(sizes, name) && !loaded.includes(name));
  return { chunks, kb: chunks.reduce((sum, name) => sum + sizes[name], 0) };
}`,
    cases: [
      { args: [['root', 'team', 'members'], { shared: 90, routes: { root: 12, team: 30, members: 18, settings: 45 } }, []], expect: { chunks: ['shared', 'root', 'team', 'members'], kb: 150 } },
      { args: [['root', 'team', 'settings'], { shared: 90, routes: { root: 12, team: 30, members: 18, settings: 45 } }, ['shared', 'root', 'team', 'members']], expect: { chunks: ['settings'], kb: 45 } },
      { args: [['root', 'team', 'members'], { shared: 90, routes: { root: 12, team: 30, members: 18 } }, ['shared', 'root', 'team', 'members']], expect: { chunks: [], kb: 0 } },
      { args: [['root', 'home'], { shared: 90, routes: { root: 12 } }, ['shared']], expect: { chunks: ['root'], kb: 12 } },
      { args: [['root', 'billing'], { shared: 90, routes: { root: 12, billing: 60 } }, ['shared', 'root', 'team']], expect: { chunks: ['billing'], kb: 60 } },
    ],
    hints: ['The candidate list is `["shared", ...chain]`.', 'Keep a name only if it has a size and is not already loaded.', 'Sum the sizes of what is left.'],
    explanation: 'Chunks are cached once loaded, so a navigation costs only the difference between what the new chain needs and what the browser has. Persistent layouts pay off a second time here: moving between tabs of the same team downloads one leaf chunk.',
    skills: ['caching', 'capacity-estimation'],
  }),
  fnEx({
    slug: 'finish-times',
    title: 'When is the page ready?',
    prompt: `Export \`finishTimes(requests)\`. Each request is \`{ id, ms, after }\`: its duration and the ids of the requests that must **finish** before it can start (\`after\` may be empty). Requests are listed so that dependencies come first. A request starts as soon as all its dependencies have finished (at 0 if it has none).

Return \`{ finish, total }\`: \`finish\` maps each id to its finish time, and \`total\` is the latest finish time (0 for an empty list).`,
    fn: 'finishTimes',
    starter: S('finishTimes(requests)'),
    solution: `export function finishTimes(requests) {
  const finish = {};
  let total = 0;
  for (const req of requests) {
    const start = req.after.reduce((latest, id) => Math.max(latest, finish[id]), 0);
    finish[req.id] = start + req.ms;
    total = Math.max(total, finish[req.id]);
  }
  return { finish, total };
}`,
    cases: [
      { args: [[{ id: 'html', ms: 100, after: [] }, { id: 'chunk', ms: 120, after: ['html'] }, { id: 'data', ms: 200, after: ['chunk'] }]], expect: { finish: { html: 100, chunk: 220, data: 420 }, total: 420 } },
      { args: [[{ id: 'html', ms: 100, after: [] }, { id: 'chunk', ms: 120, after: ['html'] }, { id: 'data', ms: 200, after: ['html'] }]], expect: { finish: { html: 100, chunk: 220, data: 300 }, total: 300 } },
      { args: [[{ id: 'a', ms: 50, after: [] }, { id: 'b', ms: 80, after: [] }, { id: 'c', ms: 10, after: ['a', 'b'] }]], expect: { finish: { a: 50, b: 80, c: 90 }, total: 90 } },
      { args: [[]], expect: { finish: {}, total: 0 } },
      { args: [[{ id: 'user', ms: 100, after: [] }, { id: 'team', ms: 100, after: ['user'] }, { id: 'members', ms: 100, after: ['team'] }, { id: 'avatar', ms: 30, after: [] }]], expect: { finish: { user: 100, team: 200, members: 300, avatar: 30 }, total: 300 } },
    ],
    hints: ['Process the requests in the given order and remember each finish time.', 'A request\'s start time is the **maximum** finish time of its dependencies, or 0.', 'The total is the largest finish time, not the last one in the list.'],
    explanation: 'A request that waits for another is a link in a chain, and the page is ready at the end of the longest chain. The first two cases are the same three requests: when the data waits for the chunk the page needs 420 ms; when both start as soon as the HTML is in, it needs 300 ms. Removing a dependency shortens the chain without making any request faster.',
    skills: ['capacity-estimation', 'async-control-flow'],
  }),
  outputEx({
    slug: 'output-chain-vs-parallel',
    title: 'Chunk then data, or both at once?',
    prompt: 'What does this print?',
    code: code`
      const chunk = 120;
      const data = 200;
      const lazyThenFetch = chunk + data;
      const inParallel = Math.max(chunk, data);
      console.log(lazyThenFetch, inParallel, lazyThenFetch - inParallel);
    `,
    hints: ['Sequential adds; parallel takes the larger.'],
    explanation: 'Fetching the data only after the route\'s code has loaded costs 320 ms. Starting both from the URL costs 200 ms, the slower of the two. The 120 ms saved is the whole chunk download, hidden behind the data request.',
  }),
  quiz({
    slug: 'quiz-lazy-waterfall',
    prompt: 'A lazily loaded route component fetches its data in an effect. The user clicks its link for the first time. In what order do the requests happen?',
    options: ['Chunk first, then the data', 'Data first, then the chunk', 'Both at the same time', 'Only the data: the chunk is inlined'],
    answer: 0,
    hints: ['The effect is inside the code that has not been downloaded yet.'],
    explanation: 'The fetch lives in the component, and the component lives in the chunk, so the data request cannot start until the chunk has arrived and rendered. Declaring the data need on the route (a loader) lets the router start both together.',
    skills: ['async-control-flow'],
  }),
  matchEx({
    slug: 'match-rendering-modes',
    title: 'Rendering modes recap',
    prompt: 'Match each mode to **when** its HTML is produced. (The decision of which to use is covered in Architecture Decisions & Boundaries.)',
    pairs: [
      ['SSG', 'once, at build time'],
      ['ISR', 'statically, then regenerated in the background'],
      ['SSR', 'on the server, for every request'],
      ['CSR', 'in the browser, after the JavaScript loads'],
    ],
    hints: ['Order them by how early the HTML exists.'],
    explanation: 'The four modes differ only in when and where the same render runs. SSG and ISR output can sit on a CDN; SSR is fresh per request; CSR ships an empty shell and renders on the device.',
  }),
  quiz({
    slug: 'quiz-mode-same-mechanics',
    prompt: 'A marketing page is built with SSG and a dashboard with CSR. Which statement about the mechanics from this course is true for both?',
    options: ['A URL is matched to a route chain', 'HTML is rendered for every request', 'No JavaScript is sent to the browser', 'Loader data is embedded in the HTML'],
    answer: 0,
    hints: ['Which step does not depend on where the render runs?'],
    explanation: 'Route matching is the same in every mode. Per-request rendering is SSR only, both pages still ship JavaScript, and a CSR page has no server-rendered data to embed.',
  }),
  flashcard({
    slug: 'card-code-splitting-apis',
    front: 'Which real APIs split code by route, and how do you avoid the "chunk, then data" waterfall they can cause?',
    back: 'React `lazy()` with dynamic `import()`, React Router\'s route `lazy`, Next.js automatic per-route splitting and `next/dynamic`. Avoid the waterfall by declaring data on the route (a loader, or server-side fetching) so code and data start in parallel, and by preloading on link hover.',
    explanation: 'Splitting reduces the bytes of the first load; parallel loading makes sure the split does not add a round trip to every navigation.',
  }),
  stepsEx({
    slug: 'steps-waterfall-audit',
    title: 'Worked example: auditing a slow navigation',
    prompt: 'Clicking "Reports" takes 700 ms. The network tab shows: `reports.js` (150 ms), then `/api/me` (100 ms), then `/api/reports?org=…` (250 ms), then `/api/reports/summary` (200 ms). Each started when the previous one finished.',
    steps: [
      { text: 'Four requests in a strict chain: 150 + 100 + 250 + 200 = 700 ms. First question: which requests **need** the result of another?', question: '`/api/reports?org=…` needs the org id from `/api/me`. What does `/api/reports/summary` need before it can start?', options: ['Only the org id', 'The report rows', 'The `reports.js` chunk', 'Nothing at all'], answer: 0 },
      { text: 'Both data requests need the org id from `/api/me`, and nothing else: the summary is computed on the server and does not need the rows the browser fetched. Neither needs the chunk, which is required to **render**, not to fetch. So the real dependencies are `me → reports` and `me → summary`.', question: 'With a route loader, what can start at click time?', options: ['Only the `reports.js` chunk', '`reports.js` and `/api/me`', 'All four requests', 'Only `/api/me`'], answer: 1 },
      { text: 'The chunk and `/api/me` start together. When `/api/me` returns at 100 ms, reports and summary start in parallel.', question: 'When is the page ready now?', options: ['350 ms', '450 ms', '250 ms', '700 ms'], answer: 0 },
      { text: 'Chunk: done at 150. `/api/me`: 100. Reports: 100 + 250 = 350. Summary: 100 + 200 = 300. The longest chain ends at **350 ms**, half the original, and no request got faster. One step remains: the session already knows the org id, so the server could drop the `/api/me` dependency too and bring the page to 250 ms.' },
    ],
    hints: ['Separate "needs the result of" from "happened to run after".'],
    explanation: 'Most waterfalls are accidental: requests wait for each other because of where the code that starts them lives, not because they need each other\'s results. Listing the real dependencies and starting everything else at once is the whole method.',
    skills: ['async-control-flow', 'capacity-estimation'],
  }),
  fillEx({
    slug: 'fill-action-steps',
    title: 'The four steps',
    mode: 'text',
    prompt: 'Fill in the order of checks in a server action (one word each).',
    template: '1. ___ the caller from the session\n2. ___ the input\n3. ___ the caller for this record\n4. write',
    blanks: [['authenticate', 'identify'], ['validate', 'check', 'parse'], ['authorize', 'authorise']],
    hints: ['Who are you? Is this well-formed? May you?'],
    explanation: 'Authentication establishes identity from the session, validation makes the input safe to use, and authorization decides whether this identity may act on this record. Only then does the write happen.',
    skills: ['authorization'],
  }),
  writtenEx({
    slug: 'review-settings-pr',
    title: 'Senior review: a settings page across the boundary',
    format: 'pr-review',
    skills: ['authorization', 'threat-modeling'],
    prompt: `Review this pull request, "Add billing settings page". The app uses server components, client components and server actions; the wire format between them is the framework's serialisation.

~~~js
// app/settings/billing/page.client.js
'use client';
import { stripe, STRIPE_SECRET } from '../../../lib/billing.js';   // lib/billing.js reads process.env.STRIPE_SECRET_KEY
import { cancelSubscription } from './actions.js';

export default function BillingPage({ account }) {                  // account = the full accounts row
  const [plan, setPlan] = useState(null);
  const [invoices, setInvoices] = useState([]);
  useEffect(() => {
    fetch('/api/plan?account=' + account.id).then((r) => r.json()).then((p) => {
      setPlan(p);
      fetch('/api/invoices?plan=' + p.id).then((r) => r.json()).then(setInvoices);
    });
  }, [account.id]);
  return <Billing plan={plan} invoices={invoices} renewsAt={account.renewsAt.toLocaleDateString()}
                  onCancel={() => cancelSubscription(account.id)} />;
}

// app/settings/billing/actions.js
'use server';
export async function cancelSubscription(accountId) {
  await db.subscriptions.update({ accountId }, { status: 'cancelled' });
}
~~~

The route is lazy-loaded. Write a senior-level review. Cover: what leaks to the browser, what an attacker can do with the action, what is wrong with the data loading and the date, and how you would restructure the page. Prioritise your findings and say what you would block the merge on.`,
    starter: 'Blocking findings:\n\nNon-blocking findings:\n\nProposed structure:\n\nTests / verification:\n',
    solution: `Blocking findings (security):

1. Secret in the client bundle. \`page.client.js\` is a client module, so \`lib/billing.js\` and everything it imports are bundled for the browser. The Stripe secret key is read at module level and would be shipped (or, if the framework strips non-public env vars, the import breaks at runtime). The secret must be treated as exposed if this was ever deployed: rotate it. Fix: no client module imports \`lib/billing.js\`; mark it server-only so the build fails on such an import.

2. The server action has no authentication and no authorization. \`cancelSubscription(accountId)\` is an HTTP endpoint; anyone can call it with any account id and cancel any customer's subscription. Fix: read the user from the session inside the action, derive the account from the session (do not accept an id at all, or check membership and role for the given id), validate the input, and return a clear result.

3. The full \`accounts\` row is passed as props to a client component, so every column (payment provider ids, internal flags, anything added later) is serialised into the response. Fix: pass an explicit minimal object.

Non-blocking findings:

4. Request waterfall: lazy chunk → \`/api/plan\` → \`/api/invoices\`, three round trips in a row, started from an effect after render. The plan and invoices are known from the URL and the session. Load them on the server (in the page's server component or a loader) in parallel; invoices do not need the plan id if the server resolves the account.

5. \`account.renewsAt.toLocaleDateString()\`: after crossing the boundary in a JSON-like format the value may be a string (a crash), and even as a Date the default locale/time zone differs between server and browser, which causes a hydration mismatch. Send an ISO string and format with an explicit locale and time zone, or format after mount.

6. No pending or error state for cancellation and no confirmation of a destructive action.

Proposed structure: a server component \`page.js\` that authenticates, loads \`{ plan, invoices, renewsAtIso }\` in parallel and renders a small client component \`BillingActions\` with only that data; the client component defines the click handler and calls the server action; the action re-checks the session and ownership and then revalidates the page data.

Tests / verification: call the action directly as (a) anonymous, (b) a user of another account, (c) the owner; inspect the built client bundle (or the page source) for the secret key name and for unexpected account fields; check the network tab shows no chained requests on navigation; load the page with a non-UTC time zone and confirm there is no hydration warning.`,
    rubric: [
      { id: 'secret-in-bundle', label: 'Identifies that a client module imports the module holding the Stripe secret, so it is bundled for the browser (and recommends rotation or a server-only guard).' },
      { id: 'action-unauthenticated', label: 'States that the server action is a public endpoint with no session check and no ownership check on `accountId`, and describes the attack (cancelling any account).' },
      { id: 'action-fix', label: 'Proposes deriving identity/account from the session inside the action (plus validation), not trusting the argument.' },
      { id: 'overexposed-props', label: 'Flags passing the full accounts row across the boundary and proposes a minimal explicit prop object.' },
      { id: 'waterfall', label: 'Identifies the chunk → plan → invoices waterfall from fetch-in-effect and proposes loading on the server / in a loader in parallel.' },
      { id: 'date-boundary', label: 'Explains the `renewsAt` problem: it may arrive as a string, and locale/time-zone formatting causes a hydration mismatch.' },
      { id: 'prioritisation', label: 'Separates merge-blocking security findings from non-blocking performance/UX findings.' },
      { id: 'verification', label: 'Names concrete verification: direct calls to the action as different users, and inspecting the bundle or page source for the secret and extra fields.' },
    ],
    hints: ['Take the file\'s first line seriously: what does `"use client"` do to everything it imports?', 'Call `cancelSubscription` in your head as an attacker, without the UI.', 'Count the round trips before the invoices appear.'],
    explanation: 'The PR crosses the server/client boundary carelessly in every direction: server code and secrets flow into the client bundle, a whole row flows into the props, and an unauthenticated write flows back through the action. A senior review ranks these (the secret and the open action block the merge), proposes a structure that keeps data loading and secrets on the server, and asks for verification that does not rely on the UI.',
  }),
]);

export default module_(M, 'The Server/Client Boundary and Delivery', [boundary, delivery]);
