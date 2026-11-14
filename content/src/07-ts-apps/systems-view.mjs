import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';

// ---------- Lesson: systems-view ----------
// Final lesson: typed message envelopes and versioned DTOs between services.
// Brokers, consumers, and services are SIMULATED as arrays of strings/objects and plain functions.

const CHALLENGE = 'ts-apps/modeling/systems-view/consumer-pipeline-challenge';
const SD = 'system-design';

const ENVELOPE = 'interface Envelope<T> { id: string; type: string; version: number; at: number; payload: T }';

const ts = (p) => fnEx({ language: 'ts', difficulty: 2, ...p });

export default lesson(
  'systems-view',
  'Systems view: TypeScript for applications at scale',
  `
## Messages between services need types too

When services talk through a message broker (a queue such as RabbitMQ, or a log such as Kafka), there is no function call to type-check. One service writes JSON, another reads it minutes later, possibly running an older or newer version of the code. The techniques from this course are how teams keep that safe:

- **Generics** from *Generic Functions* give every message the same outer shape, an **envelope**, while the payload type varies: \`Envelope<OrderPlaced>\`, \`Envelope<UserDeleted>\`.
- **Discriminated unions** from *Discriminated Unions* let a consumer \`switch\` on \`type\` and get the right payload type in each branch.
- **Runtime validation** from *Runtime Validation* (\`parseUser\`, \`isArrayOf\`) is mandatory at the edge, because a broker delivers whatever bytes it was given.
- **DTO mapping** from *API Types & DTO Mapping* (\`toUserDto\`, \`keysToCamel\`) separates the internal model from the wire format, so each can change on its own schedule.
- **Reducers** from *Type-safe State Machines* are how a consumer builds its own view by applying events one at a time.

### The envelope

~~~ts
${ENVELOPE}
~~~

\`id\` makes duplicate deliveries detectable. Most brokers promise *at least once*, so the same message can arrive twice. \`type\` routes the message, \`version\` says which payload shape to expect, and \`at\` records when it happened. Only \`payload\` changes from message to message, which is exactly what a type parameter is for.

### Worked example: upcasting old versions

Producers and consumers deploy separately, so a consumer must read both v1 and v2 of a message for a while. The usual trick is to **upcast** every old version to the latest shape at the boundary, so the rest of the code handles one shape:

~~~ts
type UserV1 = { version: 1; name: string };
type UserV2 = { version: 2; firstName: string; lastName: string };

function upcast(u: UserV1 | UserV2): UserV2 {
  if (u.version === 2) return u;                 // 1. already latest
  const [firstName, ...rest] = u.name.split(' '); // 2. narrowed to UserV1
  return { version: 2, firstName, lastName: rest.join(' ') }; // 3. new shape
}
~~~

Line 1 narrows on the numeric literal \`version\`, so \`u\` is \`UserV2\` there. After it, TypeScript knows \`u\` is \`UserV1\`, so reading \`u.name\` on line 2 is legal. Line 3 builds a value the compiler checks against \`UserV2\`. Add a v3 and every upcaster that misses it stops compiling.

The broker, queues, and services in this lesson are simulated with arrays and plain functions. The typing and validation are what production consumers do.

### Common mistakes

- **\`payload: any\`.** It turns off the compiler exactly where data is least trustworthy. Use a generic \`T\`, or \`unknown\` plus a guard.
- **Crashing on unknown types.** A newer producer may publish a type your consumer has never seen. *Park* it (a dead-letter queue) and keep going. Do not throw and block the whole stream.
- **Breaking the wire format in place.** Renaming a field in v1 breaks every consumer still on v1. Publish v2 alongside it and upcast.
- **Assuming exactly-once delivery.** Dedupe by \`id\`, or make handlers idempotent.
`,
  [
    quiz({
      slug: 'quiz-envelope-why',
      title: 'Why an envelope?',
      prompt: 'Why do services wrap every message as `{ id, type, version, at, payload }` instead of sending the bare payload?',
      options: [
        "Brokers reject any JSON message that does not have an `id` field",
        "Shared outer fields let consumers dedupe, route and version-check first",
        "It makes each message smaller, because the payload can be compressed",
        "TypeScript requires an outer object before a payload can be generic",
      ],
      answer: 1,
      skills: [SD, 'generics'],
      hints: ['What can a consumer do with a message before it knows what kind it is?'],
      explanation:
        'The envelope is the part every message shares, so generic infrastructure such as dedupe by `id`, routing by `type`, upcasting by `version`, and dead-lettering can be written once as `Envelope<T>` for any `T`. Only the handler for a specific type needs to know the payload shape.',
    }),
    quiz({
      slug: 'quiz-unknown-type',
      title: 'An unknown message type',
      difficulty: 2,
      prompt:
        'Your consumer handles `order.placed` and `order.cancelled`. A newer producer starts publishing `order.refunded`. What should the consumer do with it?',
      options: [
        "Throw, so the consumer process crashes and is restarted",
        "Retry it forever, until a later deploy adds a handler for the new type",
        "Dead-letter it with a reason, acknowledge it, and keep going",
        "Treat it as `order.cancelled`, the closest known type, so nothing is lost",
      ],
      answer: 2,
      skills: [SD, 'reliability'],
      hints: ['If the consumer crashes on this message, what happens to every message after it?'],
      explanation:
        'Throwing or retrying forever blocks every message behind it, a so-called *poison message*, and guessing the meaning corrupts data. Parking it in a dead-letter queue with a reason keeps the stream flowing and leaves the message for people (or a later deploy) to handle.',
    }),
    outputEx({
      slug: 'output-upcast',
      title: 'Upcast a mixed batch',
      language: 'ts',
      code: code`
        type V1 = { version: 1; name: string };
        type V2 = { version: 2; first: string; last: string };

        function up(u: V1 | V2): V2 {
          if (u.version === 2) return u;
          const [first, ...rest] = u.name.split(' ');
          return { version: 2, first, last: rest.join(' ') };
        }

        const users: (V1 | V2)[] = [
          { version: 1, name: 'Ada Lovelace' },
          { version: 2, first: 'Alan', last: 'Turing' },
          { version: 1, name: 'Grace Brewster Hopper' },
        ];
        for (const u of users.map(up)) console.log(u.last + ', ' + u.first);
      `,
      skills: [SD, 'discriminated-unions'],
      hints: ['`rest.join(" ")` keeps every word after the first.'],
      explanation:
        'v2 entries pass through untouched. v1 names split on spaces: the first word becomes `first` and the remaining words are joined back into `last`, so "Grace Brewster Hopper" becomes "Brewster Hopper, Grace". After `map(up)` every element is V2, so the loop needs no version checks.',
    }),
    ts({
      slug: 'is-envelope',
      title: 'Guard an incoming envelope',
      skills: [SD, 'type-narrowing'],
      prompt: code`
        Messages arrive from the broker as \`unknown\`. Export \`isEnvelope(x: unknown): boolean\`, which is \`true\` only when \`x\` is a non-null, non-array object with:
        \`id\` and \`type\` as non-empty strings, \`version\` a positive integer, \`at\` a number, and a \`payload\` key present (any value, even \`null\`).
      `,
      fn: 'isEnvelope',
      cases: [
        { args: [{ id: 'm1', type: 'a.b', version: 1, at: 10, payload: { x: 1 } }], expect: true },
        { args: [{ id: 'm1', type: 'a.b', version: 2, at: 10, payload: null }], expect: true },
        { args: [{ id: 'm1', type: 'a.b', version: 1, at: 10 }], expect: false },
        { args: [{ id: '', type: 'a.b', version: 1, at: 10, payload: 1 }], expect: false },
        { args: [{ id: 'm1', type: 'a.b', version: 0, at: 10, payload: 1 }], expect: false },
        { args: [{ id: 'm1', type: 'a.b', version: '1', at: 10, payload: 1 }], expect: false },
        { args: [{ id: 'm1', type: 'a.b', version: 1, at: '10', payload: 1 }], expect: false },
        { args: [null], expect: false },
        { args: [[1, 2]], expect: false },
      ],
      starter: 'export function isEnvelope(x: unknown): boolean {\n  // your code here\n}\n',
      solution: code`
        export function isEnvelope(x: unknown): boolean {
          if (typeof x !== 'object' || x === null || Array.isArray(x)) return false;
          const e = x as Record<string, unknown>;
          return (
            typeof e.id === 'string' && e.id !== '' &&
            typeof e.type === 'string' && e.type !== '' &&
            typeof e.version === 'number' && Number.isInteger(e.version) && e.version > 0 &&
            typeof e.at === 'number' &&
            'payload' in e
          );
        }
      `,
      hints: ['After excluding null and arrays, view it as `Record<string, unknown>` and check each field.', 'Use `"payload" in e` so a `null` payload still counts as present.'],
      explanation:
        'This guard checks only the envelope, the part shared by every message, and leaves the payload to the type-specific handler. `"payload" in e` distinguishes "explicitly null" from "missing", and `Number.isInteger` rejects the stringly-typed `"1"` that a careless producer might send. As in Runtime Validation, the guard is what makes the static type honest.',
    }),
    ts({
      slug: 'upcast-user',
      title: 'Upcast user events',
      skills: [SD, 'discriminated-unions'],
      prompt: code`
        Export \`upcastUser(u: UserV1 | UserV2): UserV2\`:

        ~~~ts
        type UserV1 = { version: 1; id: number; name: string };
        type UserV2 = { version: 2; id: number; firstName: string; lastName: string };
        ~~~

        v2 passes through unchanged. For v1, trim the name, then split on the **first** space: the part before is \`firstName\` and the rest is \`lastName\` (\`''\` if there is no space).
      `,
      fn: 'upcastUser',
      cases: [
        { args: [{ version: 1, id: 1, name: 'Ada Lovelace' }], expect: { version: 2, id: 1, firstName: 'Ada', lastName: 'Lovelace' } },
        { args: [{ version: 1, id: 2, name: 'Grace Brewster Hopper' }], expect: { version: 2, id: 2, firstName: 'Grace', lastName: 'Brewster Hopper' } },
        { args: [{ version: 1, id: 3, name: '  Cher ' }], expect: { version: 2, id: 3, firstName: 'Cher', lastName: '' } },
        { args: [{ version: 2, id: 4, firstName: 'Alan', lastName: 'Turing' }], expect: { version: 2, id: 4, firstName: 'Alan', lastName: 'Turing' } },
      ],
      starter:
        "type UserV1 = { version: 1; id: number; name: string };\ntype UserV2 = { version: 2; id: number; firstName: string; lastName: string };\n\nexport function upcastUser(u: UserV1 | UserV2): UserV2 {\n  // your code here\n}\n",
      solution: code`
        type UserV1 = { version: 1; id: number; name: string };
        type UserV2 = { version: 2; id: number; firstName: string; lastName: string };

        export function upcastUser(u: UserV1 | UserV2): UserV2 {
          if (u.version === 2) return u;
          const name = u.name.trim();
          const space = name.indexOf(' ');
          if (space === -1) return { version: 2, id: u.id, firstName: name, lastName: '' };
          return { version: 2, id: u.id, firstName: name.slice(0, space), lastName: name.slice(space + 1) };
        }
      `,
      hints: ['Narrow on `u.version === 2` first.', '`indexOf(" ")` finds the first space. `-1` means a single name.'],
      explanation:
        'The numeric literal `version` is the discriminant, so after the early return TypeScript knows `u` is UserV1. Upcasting at the consumer edge keeps the rest of the service on one shape. Real names make this conversion lossy, which is one reason teams avoid splitting fields and add new optional fields instead.',
    }),
    codeEx({
      slug: 'route-or-park',
      title: 'Route messages or park them',
      language: 'ts',
      reviewOf: CHALLENGE,
      skills: [SD, 'discriminated-unions'],
      prompt: code`
        Export \`routeOrPark(envs: Envelope<unknown>[], handlers: Record<string, (payload: unknown) => unknown>)\`, returning

        ~~~ts
        { handled: { id: string; result: unknown }[]; parked: { id: string; reason: string }[] }
        ~~~

        For each envelope, in order: if \`handlers\` has an **own** entry for its \`type\`, call it with the payload and record \`{ id, result }\`. Otherwise park it with \`reason: 'no handler: <type>'\`. One unknown type must not stop the rest.
      `,
      starter:
        ENVELOPE +
        '\n\nexport function routeOrPark(envs: Envelope<unknown>[], handlers: Record<string, (payload: unknown) => unknown>) {\n  // your code here\n}\n',
      solution: code`
        ${ENVELOPE}

        export function routeOrPark(envs: Envelope<unknown>[], handlers: Record<string, (payload: unknown) => unknown>) {
          const handled: { id: string; result: unknown }[] = [];
          const parked: { id: string; reason: string }[] = [];
          for (const env of envs) {
            if (Object.hasOwn(handlers, env.type)) handled.push({ id: env.id, result: handlers[env.type](env.payload) });
            else parked.push({ id: env.id, reason: 'no handler: ' + env.type });
          }
          return { handled, parked };
        }
      `,
      tests: [
        { name: 'exports routeOrPark', code: "assert.equal(typeof mod.routeOrPark, 'function', 'export routeOrPark');" },
        {
          name: 'routes known types and parks unknown ones without stopping',
          code: `
            const env = (id, type, payload) => ({ id, type, version: 1, at: 0, payload });
            const out = mod.routeOrPark(
              [env('m1', 'order.placed', { total: 10 }), env('m2', 'order.refunded', {}), env('m3', 'order.placed', { total: 5 })],
              { 'order.placed': (p) => 'charged ' + p.total }
            );
            assert.deepEqual(out, {
              handled: [{ id: 'm1', result: 'charged 10' }, { id: 'm3', result: 'charged 5' }],
              parked: [{ id: 'm2', reason: 'no handler: order.refunded' }],
            });
          `,
        },
        {
          name: 'handler receives the payload, not the envelope',
          code: `
            let got;
            mod.routeOrPark([{ id: 'x', type: 't', version: 1, at: 0, payload: { a: 1 } }], { t: (p) => { got = p; return null; } });
            assert.deepEqual(got, { a: 1 });
          `,
        },
        {
          name: 'inherited names such as toString are not handlers',
          code: "const out = mod.routeOrPark([{ id: 'y', type: 'toString', version: 1, at: 0, payload: null }], {}); assert.deepEqual(out, { handled: [], parked: [{ id: 'y', reason: 'no handler: toString' }] });",
        },
        { name: 'empty batch', code: "assert.deepEqual(mod.routeOrPark([], {}), { handled: [], parked: [] });" },
      ],
      hints: ['Loop once and push into one of two arrays.', 'Use `Object.hasOwn(handlers, type)`: a plain object inherits `toString`.'],
      explanation:
        'Routing by `type` through a handler table is the consumer form of a discriminated-union switch. Parking unknown types instead of throwing is what keeps one new message kind from stopping the whole stream. The `Object.hasOwn` check closes a subtle hole: without it, a message typed `toString` would call `Object.prototype.toString` as a handler.',
    }),
    writtenEx({
      slug: 'review-order-events',
      title: 'Design review: order events between services',
      difficulty: 2,
      format: 'pr-review',
      skills: [SD, 'discriminated-unions'],
      prompt: code`
        The orders team proposes this event contract. The email and warehouse services will consume it from a broker that delivers **at least once**. All three services deploy independently.

        ~~~ts
        export type OrderEvent = { kind: string; data: any };

        // warehouse consumer
        export function onEvent(raw: string) {
          const e = JSON.parse(raw) as OrderEvent;
          if (e.kind === 'placed') reserveStock(e.data.items);
          else if (e.kind === 'cancelled') releaseStock(e.data.items);
          else throw new Error('unknown event ' + e.kind);
        }
        ~~~

        Next sprint, orders plans to rename \`data.items\` to \`data.lines\`.

        Review the contract and the consumer. Name each risk and its production consequence, and propose a typed design using this course's techniques.
      `,
      starter: 'Risks:\n\nConsequences:\n\nProposed contract and consumer:\n',
      solution: code`
        Risks and consequences:
        1. kind: string and data: any switch off the compiler: a typo such as 'canceled' or e.data.itmes compiles and fails silently in production.
        2. No id: with at-least-once delivery a redelivered 'placed' reserves stock twice, and nothing can detect the duplicate.
        3. No version: renaming items to lines breaks every consumer that has not deployed yet. data.items becomes undefined and reserveStock crashes or reserves nothing.
        4. The cast is not validation: malformed JSON or shapes go straight into stock logic.
        5. Throwing on unknown kinds makes any new event (e.g. 'refunded') a poison message that blocks the warehouse queue.

        Proposed design:
        interface Envelope<T> { id: string; type: string; version: number; at: number; payload: T }
        type OrderEvent =
          | { type: 'order.placed'; version: 2; payload: { orderId: string; lines: { sku: string; qty: number }[] } }
          | { type: 'order.cancelled'; version: 1; payload: { orderId: string } };

        Consumer: parseMessage (JSON + isEnvelope guard) -> dedupe by id against a processed-ids table -> upcast order.placed v1 (items) to v2 (lines) at the boundary -> switch on type with an exhaustive never check -> unknown types are parked in a dead-letter queue with a reason, not thrown. For the rename, publish v2 alongside v1, upgrade consumers to upcast, then stop producing v1. Keep the contract in one shared types module imported with import type by all three services.
      `,
      rubric: [
        { id: 'typed-union', label: 'Replaces `kind: string` / `data: any` with a discriminated union (or generic envelope) so typos and wrong fields fail to compile.' },
        { id: 'dedupe-id', label: 'Explains that at-least-once delivery can double-reserve stock and adds a message id plus a dedupe or idempotency step.' },
        { id: 'versioning', label: 'Explains why the items → lines rename breaks independent deploys and proposes a version field with publish-both and upcasting.' },
        { id: 'runtime-validation', label: 'Notes that `as OrderEvent` does not validate and adds a runtime guard on the raw message.' },
        { id: 'poison-message', label: 'Identifies throwing on unknown kinds as a poison-message risk and proposes dead-lettering and continuing.' },
      ],
      hints: ['Replay the same "placed" message twice and trace what happens to stock.', 'Deploy orders with `lines` while warehouse still expects `items`. What breaks?'],
      explanation:
        'Event contracts outlive the code that writes them and are read by services you do not deploy. Every course technique has a job here: generics for the envelope, discriminated unions for routing, guards for untrusted bytes, version fields and upcasting for evolution, and DTO discipline so internal renames do not leak onto the wire.',
    }),
    codeEx({
      slug: 'consumer-pipeline-challenge',
      title: 'Challenge: a typed consumer pipeline',
      language: 'ts',
      difficulty: 3,
      skills: [SD, 'idempotency'],
      prompt: code`
        Assemble a (simulated) message consumer from this lesson's parts. Export

        ~~~ts
        consumeBatch(
          raws: string[],
          handlers: Record<string, (payload: unknown) => unknown>,
          opts: { seen: string[]; maxVersion: number }
        ): {
          handled: { id: string; type: string; result: unknown }[];
          duplicates: string[];
          deadLetters: { index: number; reason: string }[];
          seen: string[];
        }
        ~~~

        For each raw string (\`index\` is its position in \`raws\`), apply the **first** rule that matches:
        1. invalid JSON → dead letter \`'invalid json'\`;
        2. fails the envelope rules (as in \`isEnvelope\`) → \`'invalid envelope'\`;
        3. \`id\` is in \`opts.seen\` or was already **handled** earlier in this batch → push the id to \`duplicates\`;
        4. \`version > opts.maxVersion\` → \`'unsupported version: <version>'\`;
        5. no own handler for \`type\` → \`'no handler: <type>'\`;
        6. handler throws → \`'handler failed: <message>'\` (use \`String(err)\` for non-Errors). The id is **not** marked seen, so a redelivery can try again;
        7. otherwise record \`{ id, type, result }\`.

        Return \`seen\` as \`opts.seen\` followed by the ids handled in this batch. Do not mutate \`opts.seen\`. Never throw.
      `,
      starter:
        ENVELOPE +
        '\n\nexport function consumeBatch(\n  raws: string[],\n  handlers: Record<string, (payload: unknown) => unknown>,\n  opts: { seen: string[]; maxVersion: number }\n) {\n  // parse -> validate -> dedupe -> version -> route -> run\n}\n',
      solution: code`
        ${ENVELOPE}

        function isEnvelope(x: unknown): x is Envelope<unknown> {
          if (typeof x !== 'object' || x === null || Array.isArray(x)) return false;
          const e = x as Record<string, unknown>;
          return typeof e.id === 'string' && e.id !== '' && typeof e.type === 'string' && e.type !== '' &&
            typeof e.version === 'number' && Number.isInteger(e.version) && e.version > 0 &&
            typeof e.at === 'number' && 'payload' in e;
        }

        export function consumeBatch(
          raws: string[],
          handlers: Record<string, (payload: unknown) => unknown>,
          opts: { seen: string[]; maxVersion: number }
        ) {
          const known = new Set(opts.seen);
          const newlySeen: string[] = [];
          const handled: { id: string; type: string; result: unknown }[] = [];
          const duplicates: string[] = [];
          const deadLetters: { index: number; reason: string }[] = [];

          raws.forEach((raw, index) => {
            let data: unknown;
            try {
              data = JSON.parse(raw);
            } catch {
              deadLetters.push({ index, reason: 'invalid json' });
              return;
            }
            if (!isEnvelope(data)) return void deadLetters.push({ index, reason: 'invalid envelope' });
            const env = data;
            if (known.has(env.id)) return void duplicates.push(env.id);
            if (env.version > opts.maxVersion) return void deadLetters.push({ index, reason: 'unsupported version: ' + env.version });
            if (!Object.hasOwn(handlers, env.type)) return void deadLetters.push({ index, reason: 'no handler: ' + env.type });
            let result: unknown;
            try {
              result = handlers[env.type](env.payload);
            } catch (err) {
              deadLetters.push({ index, reason: 'handler failed: ' + (err instanceof Error ? err.message : String(err)) });
              return;
            }
            handled.push({ id: env.id, type: env.type, result });
            known.add(env.id);
            newlySeen.push(env.id);
          });

          return { handled, duplicates, deadLetters, seen: [...opts.seen, ...newlySeen] };
        }
      `,
      tests: [
        { name: 'exports consumeBatch', code: "assert.equal(typeof mod.consumeBatch, 'function', 'export consumeBatch');" },
        {
          name: 'happy path handles each message and extends seen',
          code: `
            const raws = [
              JSON.stringify({ id: 'm1', type: 'order.placed', version: 1, at: 1, payload: { total: 10 } }),
              JSON.stringify({ id: 'm2', type: 'order.placed', version: 2, at: 2, payload: { total: 7 } }),
            ];
            const seen = Object.freeze(['m0']);
            const out = mod.consumeBatch(raws, { 'order.placed': (p) => p.total * 2 }, { seen, maxVersion: 2 });
            assert.deepEqual(out, {
              handled: [{ id: 'm1', type: 'order.placed', result: 20 }, { id: 'm2', type: 'order.placed', result: 14 }],
              duplicates: [], deadLetters: [], seen: ['m0', 'm1', 'm2'],
            });
            assert.deepEqual(seen, ['m0'], 'do not mutate opts.seen');
          `,
        },
        {
          name: 'each failure kind is dead-lettered with its index, and the batch continues',
          code: `
            const env = (o) => JSON.stringify({ at: 0, payload: {}, version: 1, ...o });
            const raws = [
              '{broken',
              JSON.stringify({ id: 'm1', type: 't' }),
              env({ id: 'm2', type: 't', version: 3 }),
              env({ id: 'm3', type: 'unknown.kind' }),
              env({ id: 'm4', type: 'boom' }),
              env({ id: 'm5', type: 'boom2' }),
              env({ id: 'm6', type: 't' }),
            ];
            const out = mod.consumeBatch(raws, {
              t: () => 'ok',
              boom: () => { throw new Error('db down'); },
              boom2: () => { throw 'bare string'; },
            }, { seen: [], maxVersion: 2 });
            assert.deepEqual(out.deadLetters, [
              { index: 0, reason: 'invalid json' },
              { index: 1, reason: 'invalid envelope' },
              { index: 2, reason: 'unsupported version: 3' },
              { index: 3, reason: 'no handler: unknown.kind' },
              { index: 4, reason: 'handler failed: db down' },
              { index: 5, reason: 'handler failed: bare string' },
            ]);
            assert.deepEqual(out.handled, [{ id: 'm6', type: 't', result: 'ok' }]);
            assert.deepEqual(out.seen, ['m6']);
          `,
        },
        {
          name: 'duplicates: previously seen and repeated within the batch',
          code: `
            let calls = 0;
            const e = (id) => JSON.stringify({ id, type: 't', version: 1, at: 0, payload: null });
            const out = mod.consumeBatch([e('old'), e('n1'), e('n1')], { t: () => ++calls }, { seen: ['old'], maxVersion: 1 });
            assert.deepEqual(out.duplicates, ['old', 'n1']);
            assert.equal(calls, 1, 'the handler runs once per id');
            assert.deepEqual(out.seen, ['old', 'n1']);
          `,
        },
        {
          name: 'a failed message can be retried later in the same batch',
          code: `
            let fail = true;
            const e = JSON.stringify({ id: 'r1', type: 't', version: 1, at: 0, payload: null });
            const out = mod.consumeBatch([e, e], { t: () => { if (fail) { fail = false; throw new Error('flaky'); } return 'done'; } }, { seen: [], maxVersion: 1 });
            assert.deepEqual(out.deadLetters, [{ index: 0, reason: 'handler failed: flaky' }]);
            assert.deepEqual(out.handled, [{ id: 'r1', type: 't', result: 'done' }]);
            assert.deepEqual(out.duplicates, []);
          `,
        },
        {
          name: 'rule order: a seen id with a bad version counts as a duplicate',
          code: `
            const e = JSON.stringify({ id: 'z', type: 'nope', version: 99, at: 0, payload: null });
            const out = mod.consumeBatch([e], {}, { seen: ['z'], maxVersion: 1 });
            assert.deepEqual(out.duplicates, ['z']); assert.deepEqual(out.deadLetters, []);
          `,
        },
        {
          name: 'rule order: version is judged before the handler lookup, and version 0 is not a valid envelope',
          code: `
            const tooNew = JSON.stringify({ id: 'v', type: 'nope', version: 5, at: 0, payload: null });
            const zero = JSON.stringify({ id: 'w', type: 't', version: 0, at: 0, payload: null });
            const out = mod.consumeBatch([tooNew, zero], { t: () => 'ok' }, { seen: [], maxVersion: 1 });
            assert.deepEqual(out.deadLetters, [{ index: 0, reason: 'unsupported version: 5' }, { index: 1, reason: 'invalid envelope' }]);
          `,
        },
        {
          name: 'inherited handler names are not handlers',
          code: `
            const e = JSON.stringify({ id: 'p', type: 'constructor', version: 1, at: 0, payload: null });
            assert.deepEqual(mod.consumeBatch([e], {}, { seen: [], maxVersion: 1 }).deadLetters, [{ index: 0, reason: 'no handler: constructor' }]);
          `,
        },
      ],
      hints: [
        'Write it as a loop with early exits, one rule per `if`, in the stated order.',
        'Keep a local `Set` built from `opts.seen`. Add an id only after its handler succeeds.',
        'Wrap only `JSON.parse` and the handler call in `try`, so each catch knows exactly which rule failed.',
      ],
      explanation:
        'This is the skeleton of every reliable consumer: validate untrusted bytes, dedupe for at-least-once delivery, refuse versions you cannot read, route by type, and isolate handler failures so one bad message never stops the batch. The ordering choices are policy. Duplicates are checked before version and handler rules because an already-processed message needs no further judgment. Marking an id seen only after success means a failed message is retried on redelivery instead of silently lost.',
    }),
  ]
);
