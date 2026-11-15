import { lesson, module_, codeEx, quiz, outputEx, code } from '../_lib.mjs';

const C = 'realtime-events/pubsub-protocols';
const NL = '\n';
const t = (name, body) => ({ name, code: body });

const MATCH_SOL = code`
  function matchTopic(pattern, topic) {
    const p = pattern.split('.');
    const s = topic.split('.');
    for (let i = 0; i < p.length; i++) {
      if (p[i] === '#') return i === p.length - 1;
      if (i >= s.length) return false;
      if (p[i] !== '*' && p[i] !== s[i]) return false;
    }
    return p.length === s.length;
  }
`;

// ---------- Lesson: topics ----------

const topics = lesson(
  'topics',
  'Topics and wildcard subscriptions',
  `
## From emitters to pub/sub

An emitter connects listeners to **one object**. **Publish/subscribe** puts a **broker** in the middle: publishers send messages to a *topic* without knowing who receives them, and subscribers register interest in topics without knowing who publishes. Chat rooms, live dashboards, MQTT devices, Redis channels and cloud message buses all follow this shape.

Topics are usually dot- or slash-separated paths like \`orders.eu.created\`. Subscribers can use **wildcards**. This lesson uses the common AMQP-style rules:

- \`*\` matches **exactly one** segment: \`orders.*.created\` matches \`orders.eu.created\` but not \`orders.created\`.
- \`#\` as the **last** segment matches **zero or more** remaining segments: \`orders.#\` matches \`orders\`, \`orders.eu\` and \`orders.eu.created\`.

\`\`\`js
function matchTopic(pattern, topic) {
  const p = pattern.split('.');
  const s = topic.split('.');
  for (let i = 0; i < p.length; i++) {
    if (p[i] === '#') return i === p.length - 1; // rest matches
    if (i >= s.length) return false;            // topic too short
    if (p[i] !== '*' && p[i] !== s[i]) return false;
  }
  return p.length === s.length;                 // no extra segments
}

matchTopic('orders.*', 'orders.created');        // true
matchTopic('orders.*', 'orders.eu.created');     // false: * is one segment
matchTopic('orders.#', 'orders');                // true: # can match zero
\`\`\`

Walk through the second call: segment 0 matches literally, segment 1 \`*\` matches \`eu\`, the loop ends, and then the final length check fails because the topic still has \`created\` left over. That last line is easy to forget. Without it, \`orders.*\` would match everything under \`orders\`.

A broker keeps a list of \`{ pattern, handler }\` subscriptions. \`publish(topic, message)\` delivers to every subscription whose pattern matches, in subscription order, and typically returns how many handlers received it.

### Common mistakes

- Treating \`*\` like \`#\`, so one-segment subscriptions receive deep topics.
- Forgetting the final length check, which turns every pattern into a prefix match.
- Building topics from user input without validating them. A topic like \`orders.#\` published as a literal string should not act as a wildcard.
- Letting one subscriber's exception stop delivery to the rest. A broker should isolate subscribers.
`,
  [
    quiz({
      slug: 'quiz-star-vs-hash',
      prompt: 'Which topic does the pattern `chat.*.message` match?',
      options: ['chat.lobby.message', 'chat.message', 'chat.lobby.private.message', 'chat.lobby.message.edited'],
      answer: 0,
      hints: ['* stands for exactly one segment.'],
      explanation:
        '`*` consumes exactly one segment, so the topic must have exactly three segments with chat first and message last. Only chat.lobby.message fits. Zero segments, two segments, or trailing extra segments all fail.',
    }),
    quiz({
      slug: 'quiz-decoupling',
      prompt: 'What is the main design benefit of publishing `order.created` to a broker instead of calling `sendEmail()`, `updateStats()` and `notifyWarehouse()` directly from the order service?',
      options: [
        'The order service no longer needs to know which features react to new orders',
        'Messages are delivered faster than function calls, so checkout finishes sooner',
        'The broker guarantees every handler succeeds',
        'It removes the need to validate order data',
      ],
      answer: 0,
      hints: ['Think about what changes when a fourth feature needs the event.'],
      explanation:
        'Pub/sub decouples producers from consumers. A new feature subscribes to order.created without anyone editing the order service. The costs are indirection (it is harder to see who reacts to what) and the need for explicit contracts about message shape, which is the next lesson.',
    }),
    outputEx({
      slug: 'output-topic-matching',
      code: MATCH_SOL + NL + code`
        const topics = ['orders', 'orders.eu', 'orders.eu.created', 'users.eu.created'];
        for (const pattern of ['orders.*', 'orders.#', '*.eu.created']) {
          console.log(pattern, '->', topics.filter((t) => matchTopic(pattern, t)).join(', '));
        }
      `,
      difficulty: 2,
      hints: ['# may match zero segments. * must match exactly one.'],
      explanation:
        'orders.* needs exactly two segments starting with orders, so only orders.eu matches. orders.# matches orders itself (zero extra segments) and everything below it. *.eu.created matches any first segment followed by eu.created, which picks up both the orders and the users topic.',
    }),
    codeEx({
      slug: 'match-star',
      title: 'Match single-segment wildcards',
      prompt: code`
        Export \`matchTopic(pattern, topic)\`. Both are dot-separated strings. A \`*\` segment in the pattern matches exactly one segment of the topic. Every other segment must match literally, and the segment counts must be equal.
        (No \`#\` support yet.)
      `,
      starter: 'export function matchTopic(pattern, topic) {\n  // your code here\n}\n',
      solution: code`
        export function matchTopic(pattern, topic) {
          const p = pattern.split('.');
          const s = topic.split('.');
          if (p.length !== s.length) return false;
          return p.every((seg, i) => seg === '*' || seg === s[i]);
        }
      `,
      tests: [
        t('literal and star matches', "assert.equal(typeof mod.matchTopic, 'function', 'export matchTopic'); assert.equal(mod.matchTopic('a.b', 'a.b'), true); assert.equal(mod.matchTopic('a.*', 'a.x'), true); assert.equal(mod.matchTopic('*.*', 'q.r'), true);"),
        t('star is exactly one segment', "assert.equal(mod.matchTopic('a.*', 'a'), false); assert.equal(mod.matchTopic('a.*', 'a.b.c'), false);"),
        t('literal mismatch', "assert.equal(mod.matchTopic('a.b', 'a.c'), false); assert.equal(mod.matchTopic('a.*.c', 'a.b.d'), false);"),
      ],
      hints: ['Split both on dots and compare lengths first.', 'Each pattern segment must be * or equal to the topic segment.'],
      skills: ['message-protocols'],
      explanation:
        'With only single-segment wildcards, matching is a position-by-position comparison of two equal-length arrays. The length check is what keeps a pattern from silently becoming a prefix match.',
    }),
    codeEx({
      slug: 'match-hash',
      title: 'Add the # multi-segment wildcard',
      prompt: code`
        Export \`matchTopic(pattern, topic)\` supporting both wildcards:
        - \`*\` matches exactly one segment.
        - \`#\` may only appear as the **last** pattern segment and matches **zero or more** remaining segments.
        - A \`#\` anywhere else makes the pattern invalid: throw \`Error('invalid pattern: <pattern>')\`.
      `,
      starter: 'export function matchTopic(pattern, topic) {\n  // your code here\n}\n',
      solution: code`
        export function matchTopic(pattern, topic) {
          const p = pattern.split('.');
          const s = topic.split('.');
          if (p.slice(0, -1).includes('#')) throw new Error('invalid pattern: ' + pattern);
          for (let i = 0; i < p.length; i++) {
            if (p[i] === '#') return true;
            if (i >= s.length) return false;
            if (p[i] !== '*' && p[i] !== s[i]) return false;
          }
          return p.length === s.length;
        }
      `,
      tests: [
        t('# matches zero or more', "assert.equal(typeof mod.matchTopic, 'function', 'export matchTopic'); assert.equal(mod.matchTopic('orders.#', 'orders'), true); assert.equal(mod.matchTopic('orders.#', 'orders.eu'), true); assert.equal(mod.matchTopic('orders.#', 'orders.eu.created'), true); assert.equal(mod.matchTopic('#', 'anything.at.all'), true);"),
        t('# still needs the prefix', "assert.equal(mod.matchTopic('orders.#', 'users.eu'), false); assert.equal(mod.matchTopic('a.*.#', 'a'), false); assert.equal(mod.matchTopic('a.*.#', 'a.b'), true);"),
        t('* rules unchanged', "assert.equal(mod.matchTopic('a.*', 'a.b.c'), false); assert.equal(mod.matchTopic('a.*.c', 'a.b.c'), true);"),
        t('# in the middle is invalid', "assert.throws(() => mod.matchTopic('a.#.c', 'a.b.c'), { message: 'invalid pattern: a.#.c' });"),
      ],
      hints: ['Validate first: # may only be the final segment.', 'Walk the pattern. Hitting # means the rest matches. Running out of topic first means no match.', 'After the loop, the counts must be equal.'],
      skills: ['message-protocols'],
      explanation:
        'Restricting # to the final segment keeps matching linear. A mid-pattern multi-segment wildcard needs backtracking and is ambiguous. Rejecting invalid patterns at subscribe time is better than letting them silently never match.',
    }),
    codeEx({
      slug: 'exact-broker',
      title: 'A broker with exact topics',
      prompt: code`
        Export \`createBroker()\` with:
        - \`subscribe(topic, handler)\` returning an unsubscribe function
        - \`publish(topic, message)\` calling \`handler(message, topic)\` for every subscription to exactly that topic, in subscription order, and returning the number of handlers called.
      `,
      starter: 'export function createBroker() {\n  // your code here\n}\n',
      solution: code`
        export function createBroker() {
          const subs = [];
          return {
            subscribe(topic, handler) {
              const sub = { topic, handler };
              subs.push(sub);
              return () => {
                const i = subs.indexOf(sub);
                if (i !== -1) subs.splice(i, 1);
              };
            },
            publish(topic, message) {
              const targets = subs.filter((s) => s.topic === topic);
              for (const s of targets) s.handler(message, topic);
              return targets.length;
            },
          };
        }
      `,
      tests: [
        t('delivers to exact subscribers', "assert.equal(typeof mod.createBroker, 'function', 'export createBroker'); const b = mod.createBroker(); const got = []; b.subscribe('room.1', (m, t) => got.push([t, m])); b.subscribe('room.2', (m) => got.push(['other', m])); assert.equal(b.publish('room.1', 'hi'), 1); assert.deepStrictEqual(got, [['room.1', 'hi']]);"),
        t('order and count', "const b = mod.createBroker(); const got = []; b.subscribe('t', () => got.push(1)); b.subscribe('t', () => got.push(2)); assert.equal(b.publish('t', null), 2); assert.deepStrictEqual(got, [1, 2]); assert.equal(b.publish('nobody', null), 0);"),
        t('unsubscribe', "const b = mod.createBroker(); let n = 0; const off = b.subscribe('t', () => n++); off(); off(); assert.equal(b.publish('t', 1), 0); assert.equal(n, 0);"),
      ],
      hints: ['Store subscription objects in an array so order is kept.', 'filter by topic, call each, return the length.'],
      skills: ['event-driven'],
      explanation:
        "A broker is an emitter whose 'event names' are topics, plus a uniform handler signature. Passing the topic to the handler matters once wildcards arrive: a subscriber to orders.# needs to know which concrete topic each message came from.",
    }),
    codeEx({
      slug: 'wildcard-broker',
      title: 'A broker with wildcard subscriptions',
      prompt: code`
        Export \`createBroker()\` like before (\`subscribe\` returns unsubscribe; \`publish\` returns the count and calls \`handler(message, topic)\`), but subscriptions may use \`*\` and \`#\` patterns as in \`matchTopic\`.
        Delivery is in subscription order. Publishing to a topic that contains a wildcard character must throw \`Error('cannot publish to a pattern')\`.
      `,
      starter: 'export function createBroker() {\n  // your code here\n}\n',
      solution: MATCH_SOL + NL + code`
        export function createBroker() {
          const subs = [];
          return {
            subscribe(pattern, handler) {
              const sub = { pattern, handler };
              subs.push(sub);
              return () => {
                const i = subs.indexOf(sub);
                if (i !== -1) subs.splice(i, 1);
              };
            },
            publish(topic, message) {
              if (topic.split('.').some((s) => s === '*' || s === '#')) throw new Error('cannot publish to a pattern');
              const targets = subs.filter((s) => matchTopic(s.pattern, topic));
              for (const s of targets) s.handler(message, topic);
              return targets.length;
            },
          };
        }
      `,
      tests: [
        t('wildcards route messages', "assert.equal(typeof mod.createBroker, 'function', 'export createBroker'); const b = mod.createBroker(); const got = []; b.subscribe('orders.#', (m, t) => got.push('all:' + t)); b.subscribe('orders.*.created', (m, t) => got.push('created:' + t)); b.subscribe('users.#', () => got.push('users')); assert.equal(b.publish('orders.eu.created', {}), 2); assert.equal(b.publish('orders', {}), 1); assert.deepStrictEqual(got, ['all:orders.eu.created', 'created:orders.eu.created', 'all:orders']);"),
        t('cannot publish a pattern', "const b = mod.createBroker(); assert.throws(() => b.publish('orders.*', 1), { message: 'cannot publish to a pattern' }); assert.throws(() => b.publish('#', 1), { message: 'cannot publish to a pattern' });"),
        t('unsubscribe a wildcard', "const b = mod.createBroker(); let n = 0; const off = b.subscribe('#', () => n++); b.publish('a.b', 1); off(); assert.equal(b.publish('a.b', 1), 0); assert.equal(n, 1);"),
      ],
      hints: ['Reuse your matchTopic logic inside the module.', 'Check the published topic for * or # segments before matching.'],
      skills: ['event-driven', 'message-protocols'],
      explanation:
        'Subscriptions are patterns and publications are concrete topics. Mixing the two up is how a message published to orders.# accidentally reaches subscribers as if it were a wildcard broadcast. Refusing wildcard characters on publish keeps that boundary explicit.',
    }),
    codeEx({
      slug: 'topic-index',
      title: 'Which subscribers would receive what?',
      prompt: code`
        Export \`routingTable(patterns, topics)\`. Return an object mapping each pattern to the array of topics it matches, in the order the topics were given, using the \`*\`/\`#\` rules.
        Patterns that match nothing map to an empty array. This is the kind of table you would print while debugging "why didn't my subscriber get it?".
      `,
      starter: 'export function routingTable(patterns, topics) {\n  // your code here\n}\n',
      solution: MATCH_SOL + NL + code`
        export function routingTable(patterns, topics) {
          return Object.fromEntries(patterns.map((p) => [p, topics.filter((t) => matchTopic(p, t))]));
        }
      `,
      tests: [
        t('builds the table', "assert.equal(typeof mod.routingTable, 'function', 'export routingTable'); assert.deepStrictEqual(mod.routingTable(['a.*', 'a.#', 'b'], ['a', 'a.x', 'a.x.y', 'c']), { 'a.*': ['a.x'], 'a.#': ['a', 'a.x', 'a.x.y'], b: [] });"),
        t('empty inputs', "assert.deepStrictEqual(mod.routingTable([], ['a']), {}); assert.deepStrictEqual(mod.routingTable(['a'], []), { a: [] });"),
        t("# matches zero or more words, * exactly one", "assert.deepStrictEqual(mod.routingTable(['a.#', 'a.*', '#', '*.b'], ['a', 'a.b', 'a.b.c', 'x.b']), { 'a.#': ['a', 'a.b', 'a.b.c'], 'a.*': ['a.b'], '#': ['a', 'a.b', 'a.b.c', 'x.b'], '*.b': ['a.b', 'x.b'] });"),
      ],
      hints: ['Object.fromEntries over patterns.map(...)', 'Each value is topics.filter(...) with your matcher.'],
      skills: ['data-transformation', 'message-protocols'],
      explanation:
        'Turning routing rules into a table of pattern to topics makes the matching rules inspectable. Tools like RabbitMQ\'s management UI show this kind of binding table so that you can debug routing without publishing test messages.',
    }),
    codeEx({
      slug: 'retained-broker',
      title: 'Retained messages',
      prompt: code`
        Export \`createRetainedBroker()\` with \`subscribe(topic, handler)\` and \`publish(topic, message, { retain = false } = {})\` (exact topics, no wildcards).
        When \`retain\` is true, the broker remembers this message as the topic's **last known value**, replacing any earlier one. When a handler subscribes to a topic that has a retained message, it is called **immediately** with \`(message, topic)\`.
        Publishing with \`retain: true\` and \`message === null\` clears the retained value. Nothing is delivered for that clearing publish.
        \`publish\` returns the number of handlers called.
      `,
      starter: 'export function createRetainedBroker() {\n  // your code here\n}\n',
      solution: code`
        export function createRetainedBroker() {
          const subs = [];
          const retained = new Map();
          return {
            subscribe(topic, handler) {
              subs.push({ topic, handler });
              if (retained.has(topic)) handler(retained.get(topic), topic);
            },
            publish(topic, message, { retain = false } = {}) {
              if (retain && message === null) {
                retained.delete(topic);
                return 0;
              }
              if (retain) retained.set(topic, message);
              const targets = subs.filter((s) => s.topic === topic);
              for (const s of targets) s.handler(message, topic);
              return targets.length;
            },
          };
        }
      `,
      tests: [
        t('late subscriber gets the retained value', "assert.equal(typeof mod.createRetainedBroker, 'function', 'export createRetainedBroker'); const b = mod.createRetainedBroker(); b.publish('device.7.status', 'online', { retain: true }); b.publish('device.7.status', 'busy', { retain: true }); const got = []; b.subscribe('device.7.status', (m, t) => got.push([t, m])); assert.deepStrictEqual(got, [['device.7.status', 'busy']]);"),
        t('non-retained messages are not remembered', "const b = mod.createRetainedBroker(); b.publish('t', 'once'); const got = []; b.subscribe('t', (m) => got.push(m)); assert.deepStrictEqual(got, []); assert.equal(b.publish('t', 'live'), 1); assert.deepStrictEqual(got, ['live']);"),
        t('null retained clears', "const b = mod.createRetainedBroker(); b.publish('t', 'x', { retain: true }); assert.equal(b.publish('t', null, { retain: true }), 0); const got = []; b.subscribe('t', (m) => got.push(m)); assert.deepStrictEqual(got, []);"),
      ],
      hints: ['Keep a Map of topic -> last retained message.', 'subscribe checks the Map after registering.'],
      skills: ['event-driven', 'message-protocols'],
      explanation:
        'Retained messages turn a stream of events into a queryable "current state" for each topic. A dashboard that subscribes to device.7.status needs the current status now, not after the next change. MQTT uses exactly this flag, and an empty retained payload is its convention for clearing it.',
    }),
    codeEx({
      slug: 'broker-challenge',
      title: 'Challenge: an isolating wildcard broker',
      difficulty: 3,
      prompt: code`
        Export \`createBroker()\` with:
        - \`subscribe(pattern, handler)\` supporting \`*\` and \`#\` (invalid patterns throw \`Error('invalid pattern: <pattern>')\` at subscribe time). Returns an unsubscribe function.
        - \`publish(topic, message)\`: deliver \`handler(message, topic)\` to every matching subscription in subscription order. A handler that throws must not stop delivery to the others. Record each failure in \`broker.deadLetters\` as \`{ topic, message, error }\` (error is the thrown error's message). Return \`{ delivered, failed }\` counts.
        - Delivery uses a snapshot: subscriptions added by a handler during a publish do not receive that same message, and subscriptions removed during a publish by an earlier handler do not receive it either.
      `,
      starter: 'export function createBroker() {\n  // your code here\n}\n',
      solution: MATCH_SOL + NL + code`
        export function createBroker() {
          const subs = [];
          const deadLetters = [];
          return {
            deadLetters,
            subscribe(pattern, handler) {
              if (pattern.split('.').slice(0, -1).includes('#')) throw new Error('invalid pattern: ' + pattern);
              const sub = { pattern, handler, active: true };
              subs.push(sub);
              return () => {
                sub.active = false;
                const i = subs.indexOf(sub);
                if (i !== -1) subs.splice(i, 1);
              };
            },
            publish(topic, message) {
              let delivered = 0;
              let failed = 0;
              for (const sub of subs.filter((s) => matchTopic(s.pattern, topic))) {
                if (!sub.active) continue;
                try {
                  sub.handler(message, topic);
                  delivered++;
                } catch (err) {
                  failed++;
                  deadLetters.push({ topic, message, error: err instanceof Error ? err.message : String(err) });
                }
              }
              return { delivered, failed };
            },
          };
        }
      `,
      tests: [
        t('routes with wildcards and counts', "assert.equal(typeof mod.createBroker, 'function', 'export createBroker'); const b = mod.createBroker(); const got = []; b.subscribe('chat.*', (m, t) => got.push('star:' + t)); b.subscribe('chat.#', (m, t) => got.push('hash:' + t)); assert.deepStrictEqual(b.publish('chat.lobby', 'hi'), { delivered: 2, failed: 0 }); assert.deepStrictEqual(b.publish('chat.lobby.typing', 'x'), { delivered: 1, failed: 0 }); assert.deepStrictEqual(got, ['star:chat.lobby', 'hash:chat.lobby', 'hash:chat.lobby.typing']);"),
        t('throwing handlers are isolated and dead-lettered', "const b = mod.createBroker(); const got = []; b.subscribe('a', () => { throw new Error('db down'); }); b.subscribe('a', (m) => got.push(m)); assert.deepStrictEqual(b.publish('a', 7), { delivered: 1, failed: 1 }); assert.deepStrictEqual(got, [7]); assert.deepStrictEqual(b.deadLetters, [{ topic: 'a', message: 7, error: 'db down' }]);"),
        t('invalid pattern rejected at subscribe', "const b = mod.createBroker(); assert.throws(() => b.subscribe('a.#.b', () => {}), { message: 'invalid pattern: a.#.b' });"),
        t('subscribe during publish waits for next message', "const b = mod.createBroker(); const got = []; let added = false; b.subscribe('x', () => { if (!added) { added = true; b.subscribe('x', (m) => got.push('late:' + m)); } }); b.publish('x', 1); b.publish('x', 2); assert.deepStrictEqual(got, ['late:2']);"),
        t('unsubscribe during publish skips the removed handler', "const b = mod.createBroker(); const got = []; let offB; b.subscribe('x', () => { got.push('a'); offB(); }); offB = b.subscribe('x', () => got.push('b')); assert.deepStrictEqual(b.publish('x', 0), { delivered: 1, failed: 0 }); assert.deepStrictEqual(got, ['a']);"),
      ],
      hints: [
        'Take the matching subscriptions as a snapshot array before calling anything.',
        'Mark subscriptions inactive when unsubscribed, and skip inactive ones while looping the snapshot.',
        'try/catch around each handler. Push { topic, message, error: err.message } on failure.',
      ],
      skills: ['event-driven', 'error-handling'],
      explanation:
        "Two rules are combined here. The snapshot stops subscriptions added mid-publish from seeing the message, and the active flag stops subscriptions removed mid-publish from receiving it. Note that this differs from Node's emitter, which still calls removed listeners for the current emit. Brokers that serve unrelated teams usually prefer the stricter rule because unsubscribe then means 'never again'. Dead-lettering failures instead of throwing keeps one broken consumer from breaking delivery for everyone, while still leaving evidence to replay or alert on.",
    }),
    codeEx({
      slug: 'acl-broker',
      title: 'Topic permissions per client',
      reviewOf: `${C}/topics/broker-challenge`,
      prompt: code`
        A multi-tenant realtime server must stop clients reading other tenants' topics. Export \`createAclBroker(acl)\`. \`acl\` maps a client id to \`{ publish: [patterns], subscribe: [patterns] }\` using \`*\`/\`#\` rules.
        - \`subscribe(clientId, pattern, handler)\`: allowed only if \`pattern\` is **exactly equal** to one of the client's subscribe patterns, or contains no wildcards and matches one of them. Otherwise throw \`Error('forbidden')\`.
        - \`publish(clientId, topic, message)\`: allowed only if \`topic\` matches one of the client's publish patterns, otherwise throw \`Error('forbidden')\`. Deliver \`handler(message, topic)\` to matching subscriptions in order and return the count.
        - Unknown clients are forbidden everything.
      `,
      starter: 'export function createAclBroker(acl) {\n  // your code here\n}\n',
      solution: MATCH_SOL + NL + code`
        const hasWildcard = (p) => p.split('.').some((s) => s === '*' || s === '#');
        export function createAclBroker(acl) {
          const subs = [];
          const rules = (id) => acl[id] ?? { publish: [], subscribe: [] };
          return {
            subscribe(clientId, pattern, handler) {
              const allowed = rules(clientId).subscribe.some((p) => p === pattern || (!hasWildcard(pattern) && matchTopic(p, pattern)));
              if (!allowed) throw new Error('forbidden');
              subs.push({ pattern, handler });
            },
            publish(clientId, topic, message) {
              if (!rules(clientId).publish.some((p) => matchTopic(p, topic))) throw new Error('forbidden');
              const targets = subs.filter((s) => matchTopic(s.pattern, topic));
              for (const s of targets) s.handler(message, topic);
              return targets.length;
            },
          };
        }
      `,
      tests: [
        t('allowed traffic flows', "assert.equal(typeof mod.createAclBroker, 'function', 'export createAclBroker'); const b = mod.createAclBroker({ alice: { publish: ['t1.chat.*'], subscribe: ['t1.#'] }, bob: { publish: [], subscribe: ['t1.chat.*'] } }); const got = []; b.subscribe('alice', 't1.#', (m, t) => got.push('alice:' + t)); b.subscribe('bob', 't1.chat.general', (m) => got.push('bob:' + m)); assert.equal(b.publish('alice', 't1.chat.general', 'hey'), 2); assert.deepStrictEqual(got, ['alice:t1.chat.general', 'bob:hey']);"),
        t('cannot widen a subscription with a broader wildcard', "const b = mod.createAclBroker({ bob: { publish: [], subscribe: ['t1.chat.*'] } }); assert.throws(() => b.subscribe('bob', 't1.#', () => {}), { message: 'forbidden' }); assert.throws(() => b.subscribe('bob', '*.chat.*', () => {}), { message: 'forbidden' }); assert.throws(() => b.subscribe('bob', 't2.chat.x', () => {}), { message: 'forbidden' });"),
        t('publish is checked', "const b = mod.createAclBroker({ bob: { publish: ['t1.presence.bob'], subscribe: [] } }); assert.throws(() => b.publish('bob', 't1.chat.general', 'x'), { message: 'forbidden' }); assert.equal(b.publish('bob', 't1.presence.bob', 'here'), 0);"),
        t('unknown client forbidden', "const b = mod.createAclBroker({}); assert.throws(() => b.subscribe('eve', 'a', () => {}), { message: 'forbidden' }); assert.throws(() => b.publish('eve', 'a', 1), { message: 'forbidden' });"),
      ],
      hints: [
        'A concrete subscribe topic is allowed if any permitted pattern matches it.',
        'A wildcard subscription is only allowed if it equals a permitted pattern exactly, because a broader wildcard would leak other topics.',
      ],
      skills: ['message-protocols', 'authorization'],
      explanation:
        'This review reuses wildcard routing in a security context. The subtle part is subscribing with a wildcard: matchTopic answers "does this topic match?", not "is this pattern a subset of that one?", so a client asking for t1.# must not be approved just because some topic under it is allowed. Requiring exact equality for wildcard subscriptions is a simple, safe approximation of pattern containment.',
    }),
  ]
);

// ---------- Lesson: envelopes ----------

const envelopes = lesson(
  'envelopes',
  'Envelopes, validation & versioning',
  `
## Messages need a contract

Once messages cross a process or network boundary they are just bytes. The receiver must parse them, check them, and decide what to do. A **message envelope** gives every message the same outer shape, so that this work is uniform:

\`\`\`json
{ "type": "chat.sent", "v": 2, "id": "m-81", "ts": 1700000000000, "payload": { "text": "hi" } }
\`\`\`

- \`type\` is the **discriminant**. It selects the handler and the payload shape.
- \`v\` is the **schema version** of this type, so old and new clients can coexist.
- \`id\` uniquely identifies the message, which matters for deduplication later in this course.
- \`ts\` and \`payload\` carry the data. The payload is checked per type.

### Parse, validate, upgrade, dispatch

\`\`\`js
function handleRaw(raw, handlers) {
  let msg;
  try { msg = JSON.parse(raw); }
  catch { return { ok: false, error: 'invalid-json' }; }
  if (typeof msg !== 'object' || msg === null || Array.isArray(msg))
    return { ok: false, error: 'not-object' };
  if (typeof msg.type !== 'string') return { ok: false, error: 'missing-type' };
  const handler = handlers[msg.type];
  if (!handler) return { ok: false, error: 'unknown-type' };
  return { ok: true, result: handler(msg.payload) };
}
\`\`\`

Line by line: \`JSON.parse\` throws on malformed input, so it **must** be wrapped. The bytes are untrusted, and a crash per bad frame is a denial-of-service hole. \`typeof null === 'object'\` and arrays are objects too, so both are excluded explicitly. The \`type\` field picks a handler from a lookup table, and an unknown type is a **result**, not an exception. The function returns a discriminated union, \`{ ok: true, result }\` or \`{ ok: false, error }\`, so callers must handle both cases.

**Versioning:** when a payload shape changes, bump \`v\` and write an **upgrader** that converts old versions to the current one before dispatch. Handlers then only ever see the newest shape. Unknown future versions should be rejected clearly, not half-processed.

### Common mistakes

- Calling \`JSON.parse\` on network input without \`try/catch\`.
- Trusting \`payload\` fields without checking their types (\`text\` might be a number or an object).
- Branching on optional fields ("if it has \`author\` it must be v2") instead of on an explicit version number.
- Throwing for unknown message types. Newer peers will send types you don't know yet, so ignore or reject them gracefully.
`,
  [
    quiz({
      slug: 'quiz-envelope-why',
      prompt: 'Why give every message an explicit `type` and `v` field instead of guessing the kind of message from which payload fields are present?',
      options: [
        'The receiver can dispatch and validate deterministically, and old and new shapes can be told apart',
        'It makes the JSON smaller',
        'JSON.parse requires a type field',
        'It removes the need for payload validation',
      ],
      answer: 0,
      hints: ['What happens when two message kinds share most of their fields?'],
      explanation:
        'Guessing from field presence breaks as soon as two shapes overlap or a field becomes optional. An explicit discriminant gives a single switch point, and an explicit version tells the receiver which schema to validate against and which upgrader to run. Validation is still required, because the envelope only says what the message claims to be.',
    }),
    quiz({
      slug: 'quiz-parse-untrusted',
      prompt: 'A WebSocket server does `const msg = JSON.parse(data)` with no try/catch. What can a single client do by sending the text `{oops`?',
      options: [
        'Throw an uncaught exception in the message handler, which may crash the process or drop the connection for everyone',
        'Nothing: JSON.parse returns undefined for bad input, so the handler simply skips that one message and carries on',
        'Only their own message is ignored',
        'JSON.parse fixes the input automatically',
      ],
      answer: 0,
      difficulty: 2,
      hints: ['What does JSON.parse do with malformed input?'],
      explanation:
        'JSON.parse throws a SyntaxError on malformed input. In an event handler with no try/catch, that exception can take down the process. Every boundary that parses untrusted bytes must catch the error and turn it into a rejected-message result.',
    }),
    outputEx({
      slug: 'output-dispatch-union',
      code: code`
        function describe(msg) {
          switch (msg.type) {
            case 'join': return msg.user + ' joined';
            case 'leave': return msg.user + ' left';
            case 'chat': return msg.user + ': ' + msg.text;
            default: return 'ignored ' + msg.type;
          }
        }
        const inbox = [
          { type: 'join', user: 'ana' },
          { type: 'chat', user: 'ana', text: 'hi all' },
          { type: 'typing', user: 'ben' },
          { type: 'leave', user: 'ana' },
        ];
        for (const m of inbox) console.log(describe(m));
      `,
      hints: ['typing has no case of its own.'],
      explanation:
        'The type field selects the branch, and each branch reads only the fields that variant guarantees. The unknown typing message falls to the default branch and is reported, not crashed on. That is the forward-compatible behaviour you want when newer clients send message kinds an older server doesn\'t know.',
    }),
    codeEx({
      slug: 'make-envelope',
      title: 'Build an envelope',
      prompt: code`
        Export \`makeEnvelope(type, payload, { id, now })\`. \`id\` is a function returning a fresh id string and \`now\` returns the current time in ms. Both are injected, so the result is deterministic.
        Return \`{ type, v: 1, id: id(), ts: now(), payload }\`. Throw \`TypeError('type must be a non-empty string')\` if \`type\` is not a non-empty string.
      `,
      starter: 'export function makeEnvelope(type, payload, { id, now }) {\n  // your code here\n}\n',
      solution: code`
        export function makeEnvelope(type, payload, { id, now }) {
          if (typeof type !== 'string' || type === '') throw new TypeError('type must be a non-empty string');
          return { type, v: 1, id: id(), ts: now(), payload };
        }
      `,
      tests: [
        t('builds a deterministic envelope', "assert.equal(typeof mod.makeEnvelope, 'function', 'export makeEnvelope'); let n = 0; const deps = { id: () => 'm-' + (++n), now: () => 1000 }; assert.deepStrictEqual(mod.makeEnvelope('chat.sent', { text: 'hi' }, deps), { type: 'chat.sent', v: 1, id: 'm-1', ts: 1000, payload: { text: 'hi' } }); assert.equal(mod.makeEnvelope('x', null, deps).id, 'm-2');"),
        t('rejects bad types', "const deps = { id: () => 'a', now: () => 0 }; assert.throws(() => mod.makeEnvelope('', {}, deps), { name: 'TypeError', message: 'type must be a non-empty string' }); assert.throws(() => mod.makeEnvelope(5, {}, deps), TypeError);"),
        t("id and now run once per envelope, and not for a rejected one", "let ids = 0; let clock = 0; const deps = { id: () => 'id-' + ++ids, now: () => (clock += 5) }; const payload = { n: 1 }; const a = mod.makeEnvelope('t', payload, deps); const b = mod.makeEnvelope('t', null, deps); assert.deepStrictEqual(a, { type: 't', v: 1, id: 'id-1', ts: 5, payload }); assert.strictEqual(a.payload, payload); assert.deepStrictEqual(b, { type: 't', v: 1, id: 'id-2', ts: 10, payload: null }); assert.throws(() => mod.makeEnvelope('', {}, deps), TypeError); assert.equal(ids, 2, 'do not call id() for a rejected envelope');"),
      ],
      hints: ['Validate type first, then call id() and now() once each.', "`if (typeof type !== 'string' || type === '') throw new TypeError('type must be a non-empty string');` comes before any call to `id()` or `now()`, so a rejected envelope uses no id."],
      explanation:
        'Injecting id and now keeps envelope creation pure from the test\'s point of view, so tests can assert the exact object. In production, id would be crypto.randomUUID and now would be Date.now, passed in at the edge of the program.',
    }),
    codeEx({
      slug: 'parse-message',
      title: 'Parse untrusted message text',
      prompt: code`
        Export \`parseMessage(raw)\`. Return a result union:
        - \`{ ok: false, error: 'invalid-json' }\` if \`raw\` is not valid JSON
        - \`{ ok: false, error: 'not-object' }\` if it parses to anything other than a plain object (null, arrays and primitives all count)
        - \`{ ok: false, error: 'missing-type' }\` if \`type\` is not a non-empty string
        - otherwise \`{ ok: true, msg }\`
        Never throw.
      `,
      starter: 'export function parseMessage(raw) {\n  // your code here\n}\n',
      solution: code`
        export function parseMessage(raw) {
          let msg;
          try {
            msg = JSON.parse(raw);
          } catch {
            return { ok: false, error: 'invalid-json' };
          }
          if (typeof msg !== 'object' || msg === null || Array.isArray(msg)) return { ok: false, error: 'not-object' };
          if (typeof msg.type !== 'string' || msg.type === '') return { ok: false, error: 'missing-type' };
          return { ok: true, msg };
        }
      `,
      tests: [
        t('valid message', "assert.equal(typeof mod.parseMessage, 'function', 'export parseMessage'); assert.deepStrictEqual(mod.parseMessage('{\"type\":\"ping\",\"v\":1}'), { ok: true, msg: { type: 'ping', v: 1 } });"),
        t('invalid json', "assert.deepStrictEqual(mod.parseMessage('{oops'), { ok: false, error: 'invalid-json' }); assert.deepStrictEqual(mod.parseMessage(''), { ok: false, error: 'invalid-json' });"),
        t('not an object', "for (const raw of ['null', '[1,2]', '42', '\"hi\"', 'true']) assert.deepStrictEqual(mod.parseMessage(raw), { ok: false, error: 'not-object' }, raw);"),
        t('missing or bad type', "assert.deepStrictEqual(mod.parseMessage('{}'), { ok: false, error: 'missing-type' }); assert.deepStrictEqual(mod.parseMessage('{\"type\":7}'), { ok: false, error: 'missing-type' }); assert.deepStrictEqual(mod.parseMessage('{\"type\":\"\"}'), { ok: false, error: 'missing-type' });"),
      ],
      hints: ['Wrap only JSON.parse in try/catch.', 'typeof null is "object", so check null and Array.isArray explicitly.'],
      skills: ['message-protocols', 'error-handling'],
      explanation:
        'Each failure mode gets its own stable error code, so the server can count, log or reply with them. Returning a result instead of throwing keeps the receive loop simple: no exception from one bad frame can escape and affect other connections.',
    }),
    codeEx({
      slug: 'validate-chat',
      title: 'Validate a payload by type',
      prompt: code`
        Export \`validateMessage(msg)\` for an already-parsed envelope. Return an **array of error strings** (empty when valid), checking in this order:
        - \`v\` must be the number \`1\`, otherwise \`'unsupported version'\`
        - \`id\` must be a non-empty string, otherwise \`'id required'\`
        - for \`type: 'chat.sent'\`: \`payload.text\` must be a string of 1 to 500 characters, otherwise \`'text must be 1-500 chars'\`
        - for \`type: 'presence.set'\`: \`payload.status\` must be one of \`'online' | 'away' | 'offline'\`, otherwise \`'invalid status'\`
        - any other type: \`'unknown type'\`
        A missing or non-object payload counts as failing the payload check.
      `,
      starter: 'export function validateMessage(msg) {\n  // your code here\n}\n',
      solution: code`
        export function validateMessage(msg) {
          const errors = [];
          if (msg.v !== 1) errors.push('unsupported version');
          if (typeof msg.id !== 'string' || msg.id === '') errors.push('id required');
          const p = typeof msg.payload === 'object' && msg.payload !== null ? msg.payload : {};
          if (msg.type === 'chat.sent') {
            if (typeof p.text !== 'string' || p.text.length < 1 || p.text.length > 500) errors.push('text must be 1-500 chars');
          } else if (msg.type === 'presence.set') {
            if (!['online', 'away', 'offline'].includes(p.status)) errors.push('invalid status');
          } else {
            errors.push('unknown type');
          }
          return errors;
        }
      `,
      tests: [
        t('valid messages', "assert.equal(typeof mod.validateMessage, 'function', 'export validateMessage'); assert.deepStrictEqual(mod.validateMessage({ type: 'chat.sent', v: 1, id: 'a', payload: { text: 'hi' } }), []); assert.deepStrictEqual(mod.validateMessage({ type: 'presence.set', v: 1, id: 'b', payload: { status: 'away' } }), []);"),
        t('collects several errors in order', "assert.deepStrictEqual(mod.validateMessage({ type: 'chat.sent', v: 2, payload: { text: '' } }), ['unsupported version', 'id required', 'text must be 1-500 chars']);"),
        t('payload type checks', "assert.deepStrictEqual(mod.validateMessage({ type: 'chat.sent', v: 1, id: 'a', payload: { text: 'x'.repeat(501) } }), ['text must be 1-500 chars']); assert.deepStrictEqual(mod.validateMessage({ type: 'chat.sent', v: 1, id: 'a', payload: { text: 5 } }), ['text must be 1-500 chars']); assert.deepStrictEqual(mod.validateMessage({ type: 'presence.set', v: 1, id: 'a' }), ['invalid status']);"),
        t('unknown type', "assert.deepStrictEqual(mod.validateMessage({ type: 'admin.nuke', v: 1, id: 'a', payload: {} }), ['unknown type']);"),
      ],
      hints: ['Push each problem onto an errors array instead of returning early.', 'Default a missing payload to {} so property reads do not throw.'],
      skills: ['crud-validation', 'message-protocols'],
      explanation:
        'Collecting every error, instead of stopping at the first, lets a client fix all problems in one round trip, just like request-body validation in an HTTP API. Validating the payload against the declared type is what turns the envelope from a claim into a guarantee for the handler.',
    }),
    codeEx({
      slug: 'upgrade-message',
      title: 'Upgrade old message versions',
      prompt: code`
        Version 1 of \`chat.sent\` had \`payload: { text, user }\` where \`user\` is a user id string. Version 2 changed it to \`payload: { text, author: { id } }\`.
        Export \`upgrade(msg)\` returning a **new** v2 message for v1 input, returning v2 input unchanged (the same object is fine), and throwing \`Error('unsupported version <v>')\` for any other version.
        Never mutate the input message or its payload.
      `,
      starter: 'export function upgrade(msg) {\n  // your code here\n}\n',
      solution: code`
        export function upgrade(msg) {
          if (msg.v === 2) return msg;
          if (msg.v === 1) {
            const { user, ...rest } = msg.payload;
            return { ...msg, v: 2, payload: { ...rest, author: { id: user } } };
          }
          throw new Error('unsupported version ' + msg.v);
        }
      `,
      tests: [
        t('v1 becomes v2', "assert.equal(typeof mod.upgrade, 'function', 'export upgrade'); const v1 = { type: 'chat.sent', v: 1, id: 'm1', payload: { text: 'hi', user: 'u7' } }; assert.deepStrictEqual(mod.upgrade(v1), { type: 'chat.sent', v: 2, id: 'm1', payload: { text: 'hi', author: { id: 'u7' } } });"),
        t('input not mutated', "const v1 = { type: 'chat.sent', v: 1, id: 'm1', payload: { text: 'hi', user: 'u7' } }; mod.upgrade(v1); assert.deepStrictEqual(v1, { type: 'chat.sent', v: 1, id: 'm1', payload: { text: 'hi', user: 'u7' } });"),
        t('v2 passes through', "const v2 = { type: 'chat.sent', v: 2, id: 'm2', payload: { text: 'yo', author: { id: 'u1' } } }; assert.deepStrictEqual(mod.upgrade(v2), v2);"),
        t('unknown versions rejected', "assert.throws(() => mod.upgrade({ type: 'chat.sent', v: 3, payload: {} }), { message: 'unsupported version 3' }); assert.throws(() => mod.upgrade({ type: 'chat.sent', payload: {} }), { message: 'unsupported version undefined' });"),
      ],
      hints: ['Destructure user out of the payload with rest syntax.', 'Spread the message and replace v and payload.'],
      skills: ['message-protocols', 'immutability'],
      explanation:
        'Upgraders let you change a schema without coordinating every client release: old clients keep sending v1, and the server converts at the boundary so handlers only know v2. Chaining upgraders (v1 to v2 to v3) scales to many versions. Rejecting unknown future versions loudly beats guessing at their shape.',
    }),
    codeEx({
      slug: 'room-reducer',
      title: 'Discriminated-union room reducer',
      prompt: code`
        Export \`roomReducer(state, msg)\`. State is \`{ members: string[], log: string[] }\`. Messages:
        - \`{ type: 'join', user }\`: add \`user\` to members if absent and append \`'<user> joined'\` to log. A duplicate join changes nothing.
        - \`{ type: 'leave', user }\`: remove user and append \`'<user> left'\`. Leaving when not a member changes nothing.
        - \`{ type: 'chat', user, text }\`: append \`'<user>: <text>'\`, but only if user is a member.
        - Any other type: return the **same** state object.
        Never mutate \`state\`. When nothing changes, return the same object.
      `,
      starter: 'export function roomReducer(state, msg) {\n  // your code here\n}\n',
      solution: code`
        export function roomReducer(state, msg) {
          switch (msg.type) {
            case 'join':
              if (state.members.includes(msg.user)) return state;
              return { members: [...state.members, msg.user], log: [...state.log, msg.user + ' joined'] };
            case 'leave':
              if (!state.members.includes(msg.user)) return state;
              return { members: state.members.filter((m) => m !== msg.user), log: [...state.log, msg.user + ' left'] };
            case 'chat':
              if (!state.members.includes(msg.user)) return state;
              return { ...state, log: [...state.log, msg.user + ': ' + msg.text] };
            default:
              return state;
          }
        }
      `,
      tests: [
        t('join, chat, leave', "assert.equal(typeof mod.roomReducer, 'function', 'export roomReducer'); const s0 = { members: [], log: [] }; const s3 = [{ type: 'join', user: 'ana' }, { type: 'chat', user: 'ana', text: 'hi' }, { type: 'leave', user: 'ana' }].reduce(mod.roomReducer, s0); assert.deepStrictEqual(s3, { members: [], log: ['ana joined', 'ana: hi', 'ana left'] }); assert.deepStrictEqual(s0, { members: [], log: [] });"),
        t('no-ops return the same object', "const s = { members: ['ana'], log: [] }; assert.equal(mod.roomReducer(s, { type: 'join', user: 'ana' }), s); assert.equal(mod.roomReducer(s, { type: 'leave', user: 'bob' }), s); assert.equal(mod.roomReducer(s, { type: 'chat', user: 'bob', text: 'x' }), s); assert.equal(mod.roomReducer(s, { type: 'typing', user: 'ana' }), s);"),
        t('does not mutate', "const s = { members: ['ana'], log: ['ana joined'] }; const frozen = JSON.stringify(s); mod.roomReducer(s, { type: 'join', user: 'bob' }); mod.roomReducer(s, { type: 'chat', user: 'ana', text: 'yo' }); assert.equal(JSON.stringify(s), frozen);"),
      ],
      hints: ['switch on msg.type, with one case per variant.', 'Return state itself for every no-op path, including default.'],
      skills: ['discriminated-unions', 'reducers'],
      explanation:
        'A reducer over a message union is the natural consumer of a protocol. The switch is the dispatch table, each case reads only its variant\'s fields, and returning the same reference for no-ops lets UIs skip re-rendering. The default branch is what keeps old clients working when the server adds message types.',
    }),
    codeEx({
      slug: 'exhaustive-ts',
      title: 'Exhaustive handler in TypeScript',
      language: 'ts',
      prompt: code`
        Write TypeScript. Define and export the union
        \`type ServerMsg = { type: 'ack'; id: string } | { type: 'error'; id: string; code: number } | { type: 'event'; topic: string; data: unknown }\`.
        Export \`describe(msg: ServerMsg): string\` returning:
        - ack: \`'ack <id>'\`
        - error: \`'error <id> (<code>)'\`
        - event: \`'event on <topic>'\`
        Use a \`switch\` with an \`assertNever(x: never): never\` helper in the default branch that throws \`Error('unexpected message: ' + JSON.stringify(x))\`. At runtime an unknown type must throw that error.
      `,
      starter: "export type ServerMsg = never; // define the union\n\nexport function describe(msg: ServerMsg): string {\n  // your code here\n  return '';\n}\n",
      solution: code`
        export type ServerMsg =
          | { type: 'ack'; id: string }
          | { type: 'error'; id: string; code: number }
          | { type: 'event'; topic: string; data: unknown };

        function assertNever(x: never): never {
          throw new Error('unexpected message: ' + JSON.stringify(x));
        }

        export function describe(msg: ServerMsg): string {
          switch (msg.type) {
            case 'ack':
              return 'ack ' + msg.id;
            case 'error':
              return 'error ' + msg.id + ' (' + msg.code + ')';
            case 'event':
              return 'event on ' + msg.topic;
            default:
              return assertNever(msg);
          }
        }
      `,
      tests: [
        t('describes each variant', "assert.equal(typeof mod.describe, 'function', 'export describe'); assert.equal(mod.describe({ type: 'ack', id: 'm1' }), 'ack m1'); assert.equal(mod.describe({ type: 'error', id: 'm2', code: 429 }), 'error m2 (429)'); assert.equal(mod.describe({ type: 'event', topic: 'chat.lobby', data: 1 }), 'event on chat.lobby');"),
        t('unknown variant throws at runtime', "assert.throws(() => mod.describe({ type: 'pong' }), { message: 'unexpected message: {\"type\":\"pong\"}' });"),
        t("falsy fields still render", "assert.equal(mod.describe({ type: 'error', id: 'e1', code: 0 }), 'error e1 (0)'); assert.equal(mod.describe({ type: 'event', topic: '', data: null }), 'event on '); assert.equal(mod.describe({ type: 'ack', id: '' }), 'ack ');"),
      ],
      hints: ['Each union member has a literal type field.', 'In the default branch msg has type never. Pass it to assertNever.'],
      skills: ['discriminated-unions'],
      explanation:
        "assertNever does two jobs. At compile time, adding a fourth variant without a case makes msg no longer never in the default branch, so TypeScript flags the missing handler. At runtime, a malformed message from the wire, which the type system cannot vouch for, fails with a descriptive error instead of returning undefined.",
    }),
    codeEx({
      slug: 'ndjson-decoder',
      title: 'Decode newline-delimited JSON chunks',
      prompt: code`
        Streams deliver text in arbitrary chunks, so a message can be split across two chunks. Export \`createNdjsonDecoder()\` returning \`{ push(chunk) }\`.
        \`push\` appends the chunk to an internal buffer and returns an array of the **complete** lines parsed as JSON, in order. A line is complete when a \`\\n\` follows it. Keep any trailing partial line for the next push. Skip empty lines.
        If a complete line is invalid JSON, return \`{ error: 'invalid-json', line }\` in its place instead of throwing, and keep going.
      `,
      starter: 'export function createNdjsonDecoder() {\n  // your code here\n}\n',
      solution: code`
        export function createNdjsonDecoder() {
          let buffer = '';
          return {
            push(chunk) {
              buffer += chunk;
              const lines = buffer.split('\\n');
              buffer = lines.pop();
              const out = [];
              for (const line of lines) {
                if (line.trim() === '') continue;
                try {
                  out.push(JSON.parse(line));
                } catch {
                  out.push({ error: 'invalid-json', line });
                }
              }
              return out;
            },
          };
        }
      `,
      tests: [
        t('whole lines in one chunk', "assert.equal(typeof mod.createNdjsonDecoder, 'function', 'export createNdjsonDecoder'); const d = mod.createNdjsonDecoder(); assert.deepStrictEqual(d.push('{\"a\":1}\\n{\"a\":2}\\n'), [{ a: 1 }, { a: 2 }]);"),
        t('message split across chunks', "const d = mod.createNdjsonDecoder(); assert.deepStrictEqual(d.push('{\"type\":\"ch'), []); assert.deepStrictEqual(d.push('at\"}\\n{\"x\"'), [{ type: 'chat' }]); assert.deepStrictEqual(d.push(':1}\\n'), [{ x: 1 }]);"),
        t('bad lines reported, empty lines skipped', "const d = mod.createNdjsonDecoder(); assert.deepStrictEqual(d.push('\\n{bad}\\n[1]\\n'), [{ error: 'invalid-json', line: '{bad}' }, [1]]);"),
      ],
      hints: ['split on newline. The last element is the unfinished remainder.', 'Keep the remainder in a closure variable for the next push.'],
      skills: ['message-protocols', 'error-handling'],
      explanation:
        'Transport chunks and message boundaries are unrelated: TCP, pipes and fetch streams can split anywhere, even inside a multi-byte character. Framing (here, one JSON value per line) plus a buffer that carries the partial tail is how every streaming protocol reassembles messages, and you will use the same idea for SSE in the last module.',
    }),
    codeEx({
      slug: 'protocol-challenge',
      title: 'Challenge: a full message pipeline',
      difficulty: 3,
      prompt: code`
        Export \`createProtocol(handlers)\`. \`handlers\` maps a message type to a function \`(payload, msg) => result\`. Return \`{ handle(raw) }\` where \`handle\` runs the full pipeline and **never throws**:
        1. Parse JSON. On failure return \`{ status: 'rejected', reason: 'invalid-json' }\`.
        2. Require a plain object with a non-empty string \`type\` and a string \`id\`, otherwise \`{ status: 'rejected', reason: 'bad-envelope' }\`.
        3. Upgrade versions: a missing \`v\` or \`v: 1\` means v1, where the payload is under \`data\` instead of \`payload\`. Convert to \`v: 2\` with \`payload\` (an absent \`data\` becomes \`{}\`). \`v: 2\` is current. Any other \`v\` gives \`{ status: 'rejected', reason: 'unsupported-version', id }\`.
        4. Reject duplicate ids that were already handled successfully: \`{ status: 'duplicate', id }\`.
        5. Unknown type: \`{ status: 'rejected', reason: 'unknown-type', id }\`.
        6. Call the handler. If it throws, return \`{ status: 'failed', id, error: <message> }\`. A failed id may be retried later. Otherwise return \`{ status: 'ok', id, result }\`.
      `,
      starter: 'export function createProtocol(handlers) {\n  // your code here\n}\n',
      solution: code`
        export function createProtocol(handlers) {
          const seen = new Set();
          const upgrade = (msg) => {
            if (msg.v === undefined || msg.v === 1) {
              const { data, ...rest } = msg;
              return { ...rest, v: 2, payload: data ?? {} };
            }
            if (msg.v === 2) return msg;
            return null;
          };
          return {
            handle(raw) {
              let msg;
              try {
                msg = JSON.parse(raw);
              } catch {
                return { status: 'rejected', reason: 'invalid-json' };
              }
              if (typeof msg !== 'object' || msg === null || Array.isArray(msg) || typeof msg.type !== 'string' || msg.type === '' || typeof msg.id !== 'string')
                return { status: 'rejected', reason: 'bad-envelope' };
              const current = upgrade(msg);
              if (!current) return { status: 'rejected', reason: 'unsupported-version', id: msg.id };
              if (seen.has(current.id)) return { status: 'duplicate', id: current.id };
              const handler = Object.hasOwn(handlers, current.type) ? handlers[current.type] : undefined;
              if (typeof handler !== 'function') return { status: 'rejected', reason: 'unknown-type', id: current.id };
              try {
                const result = handler(current.payload, current);
                seen.add(current.id);
                return { status: 'ok', id: current.id, result };
              } catch (err) {
                return { status: 'failed', id: current.id, error: err instanceof Error ? err.message : String(err) };
              }
            },
          };
        }
      `,
      tests: [
        t('happy path v2', "assert.equal(typeof mod.createProtocol, 'function', 'export createProtocol'); const p = mod.createProtocol({ add: (pl) => pl.a + pl.b }); assert.deepStrictEqual(p.handle(JSON.stringify({ type: 'add', id: '1', v: 2, payload: { a: 2, b: 3 } })), { status: 'ok', id: '1', result: 5 });"),
        t('v1 is upgraded from data', "const seen = []; const p = mod.createProtocol({ add: (pl, msg) => { seen.push(msg.v); return pl.a + pl.b; } }); assert.deepStrictEqual(p.handle(JSON.stringify({ type: 'add', id: 'x', data: { a: 1, b: 1 } })), { status: 'ok', id: 'x', result: 2 }); assert.deepStrictEqual(p.handle(JSON.stringify({ type: 'add', id: 'y', v: 1 })).status, 'ok'); assert.deepStrictEqual(seen, [2, 2]);"),
        t('rejections', "const p = mod.createProtocol({ ping: () => 'pong' }); assert.deepStrictEqual(p.handle('nope'), { status: 'rejected', reason: 'invalid-json' }); assert.deepStrictEqual(p.handle('[1]'), { status: 'rejected', reason: 'bad-envelope' }); assert.deepStrictEqual(p.handle('{\"type\":\"ping\"}'), { status: 'rejected', reason: 'bad-envelope' }); assert.deepStrictEqual(p.handle('{\"type\":\"ping\",\"id\":\"a\",\"v\":9}'), { status: 'rejected', reason: 'unsupported-version', id: 'a' }); assert.deepStrictEqual(p.handle('{\"type\":\"toString\",\"id\":\"b\",\"v\":2}'), { status: 'rejected', reason: 'unknown-type', id: 'b' });"),
        t('duplicates after success only', "let calls = 0; const p = mod.createProtocol({ charge: () => { calls++; if (calls === 1) throw new Error('gateway timeout'); return 'charged'; } }); const raw = JSON.stringify({ type: 'charge', id: 'c1', v: 2, payload: {} }); assert.deepStrictEqual(p.handle(raw), { status: 'failed', id: 'c1', error: 'gateway timeout' }); assert.deepStrictEqual(p.handle(raw), { status: 'ok', id: 'c1', result: 'charged' }); assert.deepStrictEqual(p.handle(raw), { status: 'duplicate', id: 'c1' }); assert.equal(calls, 2);"),
      ],
      hints: [
        'Write the stages in order and return as soon as one rejects.',
        'Upgrade by moving data into payload with rest destructuring. Return null for unsupported versions.',
        'Only add the id to the seen Set after the handler succeeds. Use Object.hasOwn so "toString" is not mistaken for a handler.',
      ],
      skills: ['message-protocols', 'discriminated-unions'],
      explanation:
        "Every real message endpoint is this pipeline: parse, check the envelope, normalize the version, deduplicate, dispatch, and report a typed outcome. Each status is a variant of a discriminated union that the caller can switch on, for example to send an ack or an error frame back to the client. Recording ids only after success gives at-least-once safety: a failed attempt can be retried, while a successful one is never applied twice. Object.hasOwn stops prototype keys like toString from being treated as handlers.",
    }),
    codeEx({
      slug: 'reply-frames',
      title: 'Reply frames for a batch of messages',
      reviewOf: `${C}/envelopes/protocol-challenge`,
      prompt: code`
        A game server receives a batch of raw client messages per tick and must answer each one. Export \`replyToBatch(rawMessages, state)\`. \`state\` is \`{ positions: { [player]: { x, y } } }\`. Process messages in order and return \`{ state, replies }\`:
        - Invalid JSON gives reply \`{ type: 'error', id: null, reason: 'invalid-json' }\`.
        - Every valid message must look like \`{ id: string, type: 'move' | 'ping', ... }\`. Otherwise reply \`{ type: 'error', id: <id or null>, reason: 'bad-message' }\`.
        - \`move\` needs \`player\` (a string) and integer \`dx\` and \`dy\` each within -1..1. Bad fields reply \`'bad-message'\`. Valid moves update the player's position immutably (an unknown player starts at \`{ x: 0, y: 0 }\`) and reply \`{ type: 'ack', id }\`.
        - \`ping\` replies \`{ type: 'pong', id }\`.
        Never mutate the input state.
      `,
      starter: 'export function replyToBatch(rawMessages, state) {\n  // your code here\n}\n',
      solution: code`
        const step = (n) => Number.isInteger(n) && n >= -1 && n <= 1;
        export function replyToBatch(rawMessages, state) {
          let current = state;
          const replies = [];
          for (const raw of rawMessages) {
            let msg;
            try {
              msg = JSON.parse(raw);
            } catch {
              replies.push({ type: 'error', id: null, reason: 'invalid-json' });
              continue;
            }
            const isObj = typeof msg === 'object' && msg !== null && !Array.isArray(msg);
            const id = isObj && typeof msg.id === 'string' ? msg.id : null;
            if (!isObj || id === null) {
              replies.push({ type: 'error', id, reason: 'bad-message' });
              continue;
            }
            if (msg.type === 'ping') {
              replies.push({ type: 'pong', id });
            } else if (msg.type === 'move' && typeof msg.player === 'string' && step(msg.dx) && step(msg.dy)) {
              const prev = current.positions[msg.player] ?? { x: 0, y: 0 };
              current = { ...current, positions: { ...current.positions, [msg.player]: { x: prev.x + msg.dx, y: prev.y + msg.dy } } };
              replies.push({ type: 'ack', id });
            } else {
              replies.push({ type: 'error', id, reason: 'bad-message' });
            }
          }
          return { state: current, replies };
        }
      `,
      tests: [
        t('moves and pings', "assert.equal(typeof mod.replyToBatch, 'function', 'export replyToBatch'); const s0 = { positions: { ana: { x: 2, y: 2 } } }; const out = mod.replyToBatch([JSON.stringify({ id: 'a', type: 'move', player: 'ana', dx: 1, dy: 0 }), JSON.stringify({ id: 'b', type: 'ping' }), JSON.stringify({ id: 'c', type: 'move', player: 'ben', dx: 0, dy: -1 })], s0); assert.deepStrictEqual(out.replies, [{ type: 'ack', id: 'a' }, { type: 'pong', id: 'b' }, { type: 'ack', id: 'c' }]); assert.deepStrictEqual(out.state, { positions: { ana: { x: 3, y: 2 }, ben: { x: 0, y: -1 } } }); assert.deepStrictEqual(s0, { positions: { ana: { x: 2, y: 2 } } });"),
        t('errors per message, batch continues', "const out = mod.replyToBatch(['{bad', '{\"type\":\"ping\"}', JSON.stringify({ id: 'x', type: 'move', player: 'p', dx: 5, dy: 0 }), JSON.stringify({ id: 'y', type: 'teleport' }), JSON.stringify({ id: 'z', type: 'ping' })], { positions: {} }); assert.deepStrictEqual(out.replies, [{ type: 'error', id: null, reason: 'invalid-json' }, { type: 'error', id: null, reason: 'bad-message' }, { type: 'error', id: 'x', reason: 'bad-message' }, { type: 'error', id: 'y', reason: 'bad-message' }, { type: 'pong', id: 'z' }]); assert.deepStrictEqual(out.state, { positions: {} });"),
        t('non-integer steps rejected', "const out = mod.replyToBatch([JSON.stringify({ id: 'q', type: 'move', player: 'p', dx: 0.5, dy: 0 })], { positions: {} }); assert.deepStrictEqual(out.replies, [{ type: 'error', id: 'q', reason: 'bad-message' }]);"),
      ],
      hints: ['Handle each raw message inside a loop with its own try/catch.', 'Keep a current state variable and replace it with a new object for each valid move.'],
      skills: ['message-protocols', 'immutability'],
      explanation:
        'This review uses the same parse, validate and dispatch stages as the challenge, but in a server-reply setting: every input frame must produce exactly one output frame, so clients can correlate errors by id. Processing the batch with per-message error handling means one malformed packet costs only its own reply, and immutable state updates keep the previous tick\'s snapshot intact for comparison or rollback.',
    }),
  ]
);

export default module_('pubsub-protocols', 'Pub/Sub & Message Protocols', [topics, envelopes]);
