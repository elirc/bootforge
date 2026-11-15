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
        'Brokers reject JSON without an `id` field',
        'The shared outer fields let any consumer dedupe, route, and version-check a message before it knows the payload type',
        'It makes messages smaller',
        'TypeScript requires it for generics',
      ],
      answer: 1,
      skills: [SD, 'generics'],
      hints: ['What can a consumer do with a message before it knows what kind it is?'],
      explanation:
        'The envelope is the part every message shares, so generic infrastructure such as dedupe by `id`, routing by `type`, upcasting by `version`, and dead-lettering can be written once as `Envelope<T>` for any `T`. Only the handler for a specific type needs to know the payload shape.',
    }),
    quiz({
      slug: 'quiz-upcast-where',
      title: 'Where to handle old versions',
      prompt:
        'A consumer receives `user.created` v1 and v2 during a rolling deploy. Where should the v1 → v2 conversion happen?',
      options: [
        'In every function that reads a user, with `if (u.version === 1)` checks',
        'Once, at the consumer boundary, so everything after it sees only v2',
        'In the producer, by rewriting old messages already in the queue',
        'Nowhere: drop v1 messages',
      ],
      answer: 1,
      skills: [SD, 'discriminated-unions'],
      hints: ['Recall how API Types & DTO Mapping converted snake_case in one place.'],
      explanation:
        'Converting at the boundary keeps version knowledge in one function, like key conversion at the API edge in API Types & DTO Mapping. Scattered version checks multiply with each new version, rewriting the queue is usually impossible, and dropping v1 loses real events.',
    }),
    quiz({
      slug: 'quiz-unknown-type',
      title: 'An unknown message type',
      difficulty: 2,
      prompt:
        'Your consumer handles `order.placed` and `order.cancelled`. A newer producer starts publishing `order.refunded`. What should the consumer do with it?',
      options: [
        'Throw, so the consumer process crashes and restarts',
        'Retry it forever until a handler appears',
        'Move it to a dead-letter queue with a reason, acknowledge it, and keep processing the rest',
        'Treat it as `order.cancelled`',
      ],
      answer: 2,
      skills: [SD, 'reliability'],
      hints: ['If the consumer crashes on this message, what happens to every message after it?'],
      explanation:
        'Throwing or retrying forever blocks every message behind it, a so-called *poison message*, and guessing the meaning corrupts data. Parking it in a dead-letter queue with a reason keeps the stream flowing and leaves the message for people (or a later deploy) to handle.',
    }),
    quiz({
      slug: 'quiz-generic-vs-any',
      title: 'Typing the payload',
      difficulty: 2,
      prompt: 'Which declaration lets `handle(env)` read `env.payload.orderId` with full type checking, while infrastructure code still works for any message?',
      options: [
        'interface Envelope { payload: any }',
        'interface Envelope<T> { payload: T }, using Envelope<OrderPlaced> in the handler and Envelope<unknown> in infrastructure',
        'interface Envelope { payload: object }',
        'type Envelope = string',
      ],
      answer: 1,
      skills: [SD, 'generics'],
      hints: ['One type, many payload shapes: that is what a type parameter is for.'],
      explanation:
        '`Envelope<T>` keeps one outer shape and lets each use site choose the payload type. Infrastructure that does not care about the payload uses `Envelope<unknown>`, which forces a check before any payload access. `any` would let typos through, and `object` would allow no property access at all.',
    }),
    outputEx({
      slug: 'output-envelope-dispatch',
      title: 'Dispatch on type',
      language: 'ts',
      code: code`
        type Msg =
          | { id: string; type: 'user.created'; payload: { name: string } }
          | { id: string; type: 'user.deleted'; payload: { userId: number } };

        const inbox: Msg[] = [
          { id: 'm1', type: 'user.created', payload: { name: 'Ada' } },
          { id: 'm2', type: 'user.deleted', payload: { userId: 7 } },
          { id: 'm1', type: 'user.created', payload: { name: 'Ada' } },
        ];
        const seen = new Set<string>();
        for (const m of inbox) {
          if (seen.has(m.id)) { console.log('skip ' + m.id); continue; }
          seen.add(m.id);
          switch (m.type) {
            case 'user.created': console.log('welcome ' + m.payload.name); break;
            case 'user.deleted': console.log('goodbye #' + m.payload.userId); break;
          }
        }
      `,
      skills: [SD, 'idempotency'],
      hints: ['The third message has the same id as the first.'],
      explanation:
        'The first two messages are new and dispatch to their branches, where narrowing on `type` gives each its payload shape. The third is a redelivery of m1, which at-least-once brokers do, so the seen-set skips it. Without the dedupe, Ada would get two welcome emails.',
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
      slug: 'make-envelope',
      title: 'Build a typed envelope',
      skills: [SD, 'generics'],
      prompt: code`
        Export \`makeEnvelope<T>(type: string, version: number, payload: T, meta: { id: string; at: number }): Envelope<T>\` with

        ~~~ts
        ${ENVELOPE}
        ~~~

        The id and timestamp are injected through \`meta\` (no \`randomUUID\` or \`Date.now\` inside), so the function is deterministic and testable.
      `,
      fn: 'makeEnvelope',
      cases: [
        {
          args: ['order.placed', 1, { orderId: 'o-1', totalCents: 4200 }, { id: 'm-1', at: 1000 }],
          expect: { id: 'm-1', type: 'order.placed', version: 1, at: 1000, payload: { orderId: 'o-1', totalCents: 4200 } },
        },
        {
          args: ['user.deleted', 3, { userId: 9 }, { id: 'm-2', at: 5 }],
          expect: { id: 'm-2', type: 'user.deleted', version: 3, at: 5, payload: { userId: 9 } },
        },
        { args: ['ping', 1, null, { id: 'm-3', at: 0 }], expect: { id: 'm-3', type: 'ping', version: 1, at: 0, payload: null } },
      ],
      starter: ENVELOPE + '\n\nexport function makeEnvelope<T>(type: string, version: number, payload: T, meta: { id: string; at: number }): Envelope<T> {\n  // your code here\n}\n',
      solution: code`
        ${ENVELOPE}

        export function makeEnvelope<T>(type: string, version: number, payload: T, meta: { id: string; at: number }): Envelope<T> {
          return { id: meta.id, type, version, at: meta.at, payload };
        }
      `,
      hints: ['The type parameter `T` flows from the `payload` argument into the return type.'],
      explanation:
        'Callers get back `Envelope<OrderPlaced>` when they pass an `OrderPlaced`, so the payload type follows the message all the way to the handler. Injecting `id` and `at` follows the course rule for deterministic code: production passes `randomUUID()` and `Date.now()`, and tests pass fixed values.',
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
    ts({
      slug: 'on-failure',
      title: 'Retry or dead-letter',
      skills: [SD, 'reliability'],
      prompt: code`
        A message handler just failed. Export \`onFailure(d: Delivery, maxAttempts: number, error: string): Decision\` with

        ~~~ts
        type Delivery = { messageId: string; attempts: number };
        type Decision =
          | { action: 'retry'; delivery: Delivery }
          | { action: 'dead-letter'; messageId: string; attempts: number; reason: string };
        ~~~

        This failure counts as one more attempt (\`attempts + 1\`). If that reaches \`maxAttempts\`, dead-letter with the new count and \`reason: error\`. Otherwise retry with a **new** delivery object carrying the new count. Do not mutate \`d\`.
      `,
      fn: 'onFailure',
      cases: [
        { args: [{ messageId: 'm1', attempts: 0 }, 3, 'timeout'], expect: { action: 'retry', delivery: { messageId: 'm1', attempts: 1 } } },
        { args: [{ messageId: 'm1', attempts: 1 }, 3, 'timeout'], expect: { action: 'retry', delivery: { messageId: 'm1', attempts: 2 } } },
        { args: [{ messageId: 'm1', attempts: 2 }, 3, 'db down'], expect: { action: 'dead-letter', messageId: 'm1', attempts: 3, reason: 'db down' } },
        { args: [{ messageId: 'm9', attempts: 0 }, 1, 'bad payload'], expect: { action: 'dead-letter', messageId: 'm9', attempts: 1, reason: 'bad payload' } },
      ],
      starter:
        "type Delivery = { messageId: string; attempts: number };\ntype Decision =\n  | { action: 'retry'; delivery: Delivery }\n  | { action: 'dead-letter'; messageId: string; attempts: number; reason: string };\n\nexport function onFailure(d: Delivery, maxAttempts: number, error: string): Decision {\n  // your code here\n}\n",
      solution: code`
        type Delivery = { messageId: string; attempts: number };
        type Decision =
          | { action: 'retry'; delivery: Delivery }
          | { action: 'dead-letter'; messageId: string; attempts: number; reason: string };

        export function onFailure(d: Delivery, maxAttempts: number, error: string): Decision {
          const attempts = d.attempts + 1;
          if (attempts >= maxAttempts) return { action: 'dead-letter', messageId: d.messageId, attempts, reason: error };
          return { action: 'retry', delivery: { ...d, attempts } };
        }
      `,
      hints: ['Compute the new attempt count once.', 'Spread `d` into a new object for the retry branch.'],
      explanation:
        'Returning a discriminated `Decision` instead of performing the side effect keeps the policy pure and testable. The broker code switches on `action` and does the I/O. Capping attempts turns a poison message into a dead letter instead of an infinite loop, and the reason travels with it for whoever investigates.',
    }),
    ts({
      slug: 'parse-message',
      title: 'Parse raw broker bytes',
      skills: [SD, 'crud-validation'],
      prompt: code`
        Export \`parseMessage(raw: string): Result\`, where

        ~~~ts
        type Result = { ok: true; value: Envelope<unknown> } | { ok: false; error: 'invalid json' | 'invalid envelope' };
        ~~~

        Invalid JSON gives \`'invalid json'\`. Valid JSON that fails the envelope rules from \`isEnvelope\` (non-null, non-array object; non-empty string \`id\` and \`type\`; positive integer \`version\`; number \`at\`; \`payload\` key present) gives \`'invalid envelope'\`. Never throw.
      `,
      fn: 'parseMessage',
      cases: [
        {
          args: ['{"id":"m1","type":"order.placed","version":1,"at":5,"payload":{"orderId":"o1"}}'],
          expect: { ok: true, value: { id: 'm1', type: 'order.placed', version: 1, at: 5, payload: { orderId: 'o1' } } },
        },
        { args: ['{"id":"m1","type":"order.placed"'], expect: { ok: false, error: 'invalid json' } },
        { args: ['{"id":"m1","type":"order.placed","version":1,"at":5}'], expect: { ok: false, error: 'invalid envelope' } },
        { args: ['null'], expect: { ok: false, error: 'invalid envelope' } },
        { args: [''], expect: { ok: false, error: 'invalid json' } },
      ],
      starter:
        ENVELOPE +
        "\ntype Result = { ok: true; value: Envelope<unknown> } | { ok: false; error: 'invalid json' | 'invalid envelope' };\n\nexport function parseMessage(raw: string): Result {\n  // your code here\n}\n",
      solution: code`
        ${ENVELOPE}
        type Result = { ok: true; value: Envelope<unknown> } | { ok: false; error: 'invalid json' | 'invalid envelope' };

        function isEnvelope(x: unknown): x is Envelope<unknown> {
          if (typeof x !== 'object' || x === null || Array.isArray(x)) return false;
          const e = x as Record<string, unknown>;
          return typeof e.id === 'string' && e.id !== '' && typeof e.type === 'string' && e.type !== '' &&
            typeof e.version === 'number' && Number.isInteger(e.version) && e.version > 0 &&
            typeof e.at === 'number' && 'payload' in e;
        }

        export function parseMessage(raw: string): Result {
          let data: unknown;
          try {
            data = JSON.parse(raw);
          } catch {
            return { ok: false, error: 'invalid json' };
          }
          return isEnvelope(data) ? { ok: true, value: data } : { ok: false, error: 'invalid envelope' };
        }
      `,
      hints: ['Keep the `try` around `JSON.parse` only.', 'A type predicate `x is Envelope<unknown>` lets the success branch return `data` without a cast.'],
      explanation:
        'Two different failures get two different literal error codes, so the dead-letter queue can say *why* a message was parked: a producer writing broken JSON is a different bug from one sending the wrong shape. Narrowing the `try` to `JSON.parse` keeps validation bugs from being mislabelled as JSON errors, and the type predicate carries the proof into the return type.',
    }),
    ts({
      slug: 'group-by-type',
      title: 'Batch messages by type',
      skills: [SD, 'generics'],
      prompt: code`
        Consumers often process a batch per message type (one database write per type, for example). Export \`groupByType<T extends { type: string }>(items: T[]): Record<string, T[]>\`, keeping the original order inside each group.
      `,
      fn: 'groupByType',
      cases: [
        {
          args: [[{ type: 'a', n: 1 }, { type: 'b', n: 2 }, { type: 'a', n: 3 }]],
          expect: { a: [{ type: 'a', n: 1 }, { type: 'a', n: 3 }], b: [{ type: 'b', n: 2 }] },
        },
        { args: [[{ type: 'order.placed', id: 'm1' }]], expect: { 'order.placed': [{ type: 'order.placed', id: 'm1' }] } },
        { args: [[]], expect: {} },
      ],
      starter: 'export function groupByType<T extends { type: string }>(items: T[]): Record<string, T[]> {\n  // your code here\n}\n',
      solution: code`
        export function groupByType<T extends { type: string }>(items: T[]): Record<string, T[]> {
          const out: Record<string, T[]> = {};
          for (const item of items) (out[item.type] ??= []).push(item);
          return out;
        }
      `,
      hints: ['`T extends { type: string }` is the constraint from Constraints: extends and keyof.', '`(out[k] ??= []).push(item)` creates the group on first sight.'],
      explanation:
        'The constraint asks only for a `type` field, so the same function groups envelopes, deliveries, or any tagged record, and it returns them with their full type `T` intact. This is `groupBy` from Constraints: extends and keyof, specialized for routing messages.',
    }),
    ts({
      slug: 'dedupe-by-id',
      title: 'Idempotent consumer: drop redeliveries',
      skills: [SD, 'idempotency'],
      prompt: code`
        At-least-once brokers redeliver messages. Export \`dedupeById<T extends { id: string }>(batch: T[], seen: string[]): { fresh: T[]; duplicates: string[] }\`:
        - a message is a duplicate if its \`id\` is in \`seen\` **or** appeared earlier in this same batch;
        - \`fresh\` keeps the first occurrence of each new id, in order; \`duplicates\` lists the ids of skipped messages, in order;
        - do not mutate \`seen\`.
      `,
      fn: 'dedupeById',
      cases: [
        {
          args: [[{ id: 'm1', v: 1 }, { id: 'm2', v: 2 }, { id: 'm1', v: 1 }, { id: 'm3', v: 3 }], ['m3']],
          expect: { fresh: [{ id: 'm1', v: 1 }, { id: 'm2', v: 2 }], duplicates: ['m1', 'm3'] },
        },
        { args: [[{ id: 'a' }], []], expect: { fresh: [{ id: 'a' }], duplicates: [] } },
        { args: [[{ id: 'a' }, { id: 'a' }, { id: 'a' }], ['a']], expect: { fresh: [], duplicates: ['a', 'a', 'a'] } },
      ],
      starter: 'export function dedupeById<T extends { id: string }>(batch: T[], seen: string[]): { fresh: T[]; duplicates: string[] } {\n  // your code here\n}\n',
      solution: code`
        export function dedupeById<T extends { id: string }>(batch: T[], seen: string[]): { fresh: T[]; duplicates: string[] } {
          const known = new Set(seen);
          const fresh: T[] = [];
          const duplicates: string[] = [];
          for (const msg of batch) {
            if (known.has(msg.id)) duplicates.push(msg.id);
            else {
              known.add(msg.id);
              fresh.push(msg);
            }
          }
          return { fresh, duplicates };
        }
      `,
      hints: ['Copy `seen` into a new `Set` so you can add to it without mutating the input.'],
      explanation:
        'Deduping by message id makes the consumer *idempotent*: processing a redelivered message has no extra effect. The local Set handles both kinds of duplicates in one structure, previously processed and repeated within the batch. In production `seen` lives in a database table with a unique index on the id, often written in the same transaction as the handler\'s effect.',
    }),
    ts({
      slug: 'deliver-in-order',
      title: 'Reorder by sequence number',
      skills: [SD, 'consistency'],
      prompt: code`
        A partition delivers messages with sequence numbers, but retries can shuffle them. Export \`deliverInOrder(seqs: number[], nextSeq: number): { delivered: number[]; buffered: number[]; nextSeq: number }\`:
        - drop any seq \`< nextSeq\` (already processed) and any repeat;
        - deliver the longest **contiguous** run starting at \`nextSeq\`;
        - \`buffered\`: the remaining seqs sorted ascending (waiting for a gap to fill);
        - return the new \`nextSeq\` (one past the last delivered).
      `,
      fn: 'deliverInOrder',
      cases: [
        { args: [[3, 1, 2, 5], 1], expect: { delivered: [1, 2, 3], buffered: [5], nextSeq: 4 } },
        { args: [[7, 6, 9], 5], expect: { delivered: [], buffered: [6, 7, 9], nextSeq: 5 } },
        { args: [[4, 2, 3, 3, 5], 3], expect: { delivered: [3, 4, 5], buffered: [], nextSeq: 6 } },
        { args: [[], 10], expect: { delivered: [], buffered: [], nextSeq: 10 } },
      ],
      starter: 'export function deliverInOrder(seqs: number[], nextSeq: number): { delivered: number[]; buffered: number[]; nextSeq: number } {\n  // your code here\n}\n',
      solution: code`
        export function deliverInOrder(seqs: number[], nextSeq: number): { delivered: number[]; buffered: number[]; nextSeq: number } {
          const pending = new Set(seqs.filter((s) => s >= nextSeq));
          const delivered: number[] = [];
          let next = nextSeq;
          while (pending.has(next)) {
            delivered.push(next);
            pending.delete(next);
            next++;
          }
          return { delivered, buffered: [...pending].sort((a, b) => a - b), nextSeq: next };
        }
      `,
      hints: ['A Set removes repeats and gives fast "is the next one here?" checks.', 'Loop while the set has `next`. Whatever remains is buffered.'],
      explanation:
        'Consumers that must apply changes in order, such as a replica applying a change log, buffer early arrivals until the gap fills. Old seqs are dropped because they were already applied, which also makes redelivery harmless. Sorting with `(a, b) => a - b` matters: the default sort compares numbers as strings.',
    }),
    ts({
      slug: 'to-order-event-v2',
      title: 'Map an order to its wire DTO',
      skills: [SD, 'data-transformation'],
      prompt: code`
        In *API Types & DTO Mapping* you wrote \`toUserDto\`. Events need DTOs too. Export \`toOrderEventV2(order: Order): OrderPlacedV2\`:

        ~~~ts
        interface Order { id: string; customerId: string; items: { sku: string; qty: number; priceCents: number }[]; placedAt: number; internalNotes: string }
        interface OrderPlacedV2 { version: 2; order_id: string; customer_id: string; item_count: number; total_cents: number; placed_at: number }
        ~~~

        \`item_count\` sums \`qty\`, and \`total_cents\` sums \`qty * priceCents\`. \`internalNotes\` must **not** appear on the wire.
      `,
      fn: 'toOrderEventV2',
      cases: [
        {
          args: [{ id: 'o-1', customerId: 'c-9', items: [{ sku: 'lamp', qty: 2, priceCents: 1500 }, { sku: 'bulb', qty: 4, priceCents: 250 }], placedAt: 1000, internalNotes: 'VIP, call first' }],
          expect: { version: 2, order_id: 'o-1', customer_id: 'c-9', item_count: 6, total_cents: 4000, placed_at: 1000 },
        },
        {
          args: [{ id: 'o-2', customerId: 'c-1', items: [], placedAt: 7, internalNotes: '' }],
          expect: { version: 2, order_id: 'o-2', customer_id: 'c-1', item_count: 0, total_cents: 0, placed_at: 7 },
        },
      ],
      starter:
        "interface Order { id: string; customerId: string; items: { sku: string; qty: number; priceCents: number }[]; placedAt: number; internalNotes: string }\ninterface OrderPlacedV2 { version: 2; order_id: string; customer_id: string; item_count: number; total_cents: number; placed_at: number }\n\nexport function toOrderEventV2(order: Order): OrderPlacedV2 {\n  // your code here\n}\n",
      solution: code`
        interface Order { id: string; customerId: string; items: { sku: string; qty: number; priceCents: number }[]; placedAt: number; internalNotes: string }
        interface OrderPlacedV2 { version: 2; order_id: string; customer_id: string; item_count: number; total_cents: number; placed_at: number }

        export function toOrderEventV2(order: Order): OrderPlacedV2 {
          let itemCount = 0;
          let total = 0;
          for (const it of order.items) {
            itemCount += it.qty;
            total += it.qty * it.priceCents;
          }
          return { version: 2, order_id: order.id, customer_id: order.customerId, item_count: itemCount, total_cents: total, placed_at: order.placedAt };
        }
      `,
      hints: ['Build the DTO field by field instead of spreading `order`, so nothing private leaks.'],
      explanation:
        'Listing each wire field explicitly is the defense from the spread-leak quiz: `internalNotes` cannot escape because it is never copied. Precomputing totals in the event means every consumer agrees on the number instead of re-deriving it with its own rounding. The literal `version: 2` in the DTO type stamps every event with its contract version.',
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
    ts({
      slug: 'negotiate-version',
      title: 'Negotiate a contract version',
      skills: [SD],
      prompt: code`
        Before streaming, a producer and a consumer agree on a message version. Export \`negotiateVersion(producer: number[], consumer: number[]): number | null\`, returning the **highest** version both support, or \`null\` if they share none. Inputs are in no particular order.
      `,
      fn: 'negotiateVersion',
      cases: [
        { args: [[1, 2, 3], [2, 3, 4]], expect: 3 },
        { args: [[3, 1], [1]], expect: 1 },
        { args: [[4, 5], [1, 2]], expect: null },
        { args: [[], [1]], expect: null },
      ],
      starter: 'export function negotiateVersion(producer: number[], consumer: number[]): number | null {\n  // your code here\n}\n',
      solution: code`
        export function negotiateVersion(producer: number[], consumer: number[]): number | null {
          const theirs = new Set(consumer);
          let best: number | null = null;
          for (const v of producer) if (theirs.has(v) && (best === null || v > best)) best = v;
          return best;
        }
      `,
      hints: ["Find the versions both sides support and pick the highest one.", 'Put one list in a Set, then scan the other for the largest shared value.'],
      explanation:
        'Version negotiation lets old and new code coexist: each side lists what it can speak, and they choose the newest common version. Returning `number | null` instead of a default forces the caller to handle "no common version", usually by refusing to connect with a clear error rather than sending messages the other side cannot read.',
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
            const seen = ['m0'];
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
