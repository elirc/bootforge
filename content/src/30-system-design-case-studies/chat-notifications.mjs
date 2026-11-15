import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { t, rubric, ref } from './_cs.mjs';

const M = 'chat-notifications';

// ---------- Lesson 1: ordering, presence and receipts ----------

const ordering = lesson(
  'ordering-presence',
  'Message ordering, presence and receipts',
  `
## What you already know

- **Events, Queues & Real-Time Apps**: "Classify a message by sequence number", "Reorder messages by sequence", "Presence reducer", "Expire stale presence" and "Heartbeat monitor on an injected clock". This module assembles those client-side pieces into a chat **server**.
- **React State & Effects**: reducers. A delivery receipt is a tiny state machine applied with a reducer that never moves backwards.
- **Dates, Time & Formatting**: clocks on different machines disagree, which is why ordering cannot rely on them.

## The system

One-to-one and group chat with online presence, "delivered" and "read" receipts, and messages that wait for users who are offline.

**Functional:** send to a conversation, receive in order, see who is online, see delivered/read status, get missed messages after reconnecting.
**Non-functional:** low latency (under a few hundred ms) for online users; no lost messages; order preserved **within a conversation** (global order is unnecessary and very expensive).

### Estimate

50 million concurrent users each hold a WebSocket. If a gateway server holds 50,000 connections and you keep 20% headroom, you need 50,000,000 / 40,000 = **1,250 gateway servers**. Connections, not messages, are often the first scaling limit for chat.

### Ordering with sequence numbers

Client timestamps are unreliable: phones have skewed clocks and messages travel different network paths. Instead, the server assigns each conversation a **monotonic sequence number** when it accepts a message. Clients then deliver strictly by sequence, buffering anything that arrives early.

\`\`\`js
function createReorderBuffer(start = 1) {
  let expected = start;
  const waiting = new Map();                  // seq -> message
  return {
    receive(msg) {
      if (msg.seq < expected || waiting.has(msg.seq)) return [];   // duplicate
      waiting.set(msg.seq, msg);
      const ready = [];
      while (waiting.has(expected)) {         // release every consecutive message
        ready.push(waiting.get(expected));
        waiting.delete(expected++);
      }
      return ready;
    },
  };
}
\`\`\`

Line by line: anything below \`expected\` or already buffered is a duplicate (redelivery is normal with at-least-once networks) and is ignored. Otherwise the message is buffered, and then we release the longest consecutive run starting at \`expected\`. If message 3 arrives before 2, it waits; when 2 arrives, both 2 and 3 are released together.

> Gateways, inboxes and presence here are **in-memory simulations** with injected clocks. Real systems put sockets on gateway servers and messages in a durable store, but this ordering and receipt logic is the same.

### Common mistakes

- Ordering by client timestamps.
- Requiring a global order across all conversations (one sequencer for everything becomes a bottleneck).
- Letting receipts move backwards ("read" then a late "delivered").
- Treating presence as exact: it is a hint derived from heartbeats and is always slightly stale.
`,
  [
    quiz({
      slug: 'quiz-seq-vs-clock',
      prompt: 'Why does the chat server stamp each message with a per-conversation sequence number instead of ordering by the sender\'s timestamp?',
      options: [
        'Device clocks are skewed and messages take different paths, so timestamps can contradict the order the server accepted them in',
        'Sequence numbers use less storage than timestamps',
        'Timestamps cannot be sent over WebSockets',
        'Sequence numbers make messages encrypted',
      ],
      answer: 0,
      hints: ['Two phones can disagree about the time by minutes.'],
      skills: ['consistency', 'system-design'],
      explanation:
        'A phone with a clock two minutes fast would have its messages sorted above replies to them. The server is the single place where a conversation\'s messages meet, so the order it accepts them in, recorded as a sequence number, is the order everyone sees.',
    }),
    quiz({
      slug: 'quiz-gateways',
      prompt: 'You expect 50 million concurrent connections. Each gateway server can hold 50,000 WebSockets, and you want 20% headroom for failover. About how many gateway servers do you need?',
      options: ['1,250', '1,000', '250', '50,000'],
      answer: 0,
      hints: ['With 20% headroom each server holds 40,000 connections.'],
      skills: ['capacity-estimation'],
      explanation:
        '50,000,000 / 40,000 = 1,250. Without headroom you would need 1,000, but then losing a server (or deploying) would push its 50,000 users onto servers that are already full.',
    }),
    quiz({
      slug: 'quiz-receipt-order',
      prompt: 'A message\'s receipt is "read". Then a delayed "delivered" event for the same message arrives. What should the status become?',
      options: ['Stay "read": receipts only move forward', 'Change to "delivered", since that event arrived last', 'Change to "sent"', 'Throw an error'],
      answer: 0,
      hints: ['Being read implies being delivered.'],
      skills: ['consistency', 'reducers'],
      explanation:
        'Receipts form an ordered progression: sent, delivered, read. Events can arrive out of order, so the reducer keeps the maximum. This is the same "never go backwards" rule as presence with per-user versions in Events, Queues & Real-Time Apps.',
    }),
    outputEx({
      slug: 'output-reorder',
      code: code`
        let expected = 1;
        const waiting = new Map();
        const out = [];
        for (const seq of [2, 1, 1, 4, 3, 5]) {
          if (seq < expected || waiting.has(seq)) { out.push('dup' + seq); continue; }
          waiting.set(seq, true);
          const ready = [];
          while (waiting.has(expected)) { ready.push(expected); waiting.delete(expected++); }
          out.push(ready.length ? ready.join('+') : 'wait');
        }
        console.log(out.join(' '));
      `,
      difficulty: 2,
      hints: ['2 arrives before 1, so it waits.', 'The second 1 is a duplicate.'],
      skills: ['consistency'],
      explanation:
        '2 waits; 1 releases 1+2; the repeated 1 is a duplicate; 4 waits; 3 releases 3+4; 5 is delivered immediately. The buffer turns an out-of-order, duplicated stream into exactly-once, in-order delivery for the user.',
    }),
    codeEx({
      slug: 'sequencer',
      title: 'Per-conversation sequencer',
      prompt: code`
        Export \`createSequencer()\` with \`next(conversationId)\` returning 1, 2, 3, ... independently per conversation, and \`current(conversationId)\` returning the last number issued (0 if none).
      `,
      starter: 'export function createSequencer() {\n  // your code here\n}\n',
      solution: code`
        export function createSequencer() {
          const last = new Map();
          return {
            next(conv) {
              const n = (last.get(conv) ?? 0) + 1;
              last.set(conv, n);
              return n;
            },
            current(conv) {
              return last.get(conv) ?? 0;
            },
          };
        }
      `,
      tests: [
        t('independent counters', "assert.equal(typeof mod.createSequencer, 'function', 'export createSequencer'); const s = mod.createSequencer(); assert.equal(s.current('a'), 0); assert.equal(s.next('a'), 1); assert.equal(s.next('a'), 2); assert.equal(s.next('b'), 1); assert.equal(s.next('a'), 3); assert.equal(s.current('a'), 3); assert.equal(s.current('b'), 1);"),
        t("current does not advance", "const s = mod.createSequencer(); assert.equal(s.current('x'), 0); assert.equal(s.current('x'), 0); assert.equal(s.next('x'), 1, 'current must not issue numbers'); assert.equal(s.current('x'), 1); assert.equal(s.current('x'), 1); assert.equal(s.next('x'), 2);"),
        t("two sequencers are independent", "const a = mod.createSequencer(); const b = mod.createSequencer(); a.next('c'); a.next('c'); assert.equal(b.next('c'), 1); assert.equal(b.current('c'), 1); assert.equal(a.current('c'), 2);"),
      ],
      hints: ['A Map from conversation id to the last number.', "next reads the stored number (default 0), adds 1, stores it and returns it; current only reads."],
      skills: ['consistency', 'partitioning'],
      explanation:
        'One counter per conversation means ordering work can be partitioned: each conversation lives on one owner (for example by hashing its id), so there is no global bottleneck. Global order across conversations is not a product requirement, so we do not pay for it.',
    }),
    codeEx({
      slug: 'reorder-buffer',
      title: 'Reorder buffer on the client',
      prompt: code`
        Restating the Events, Queues & Real-Time Apps idea: export \`createReorderBuffer(start = 1)\` with:
        - \`receive(msg)\` where \`msg.seq\` is a number. Ignore duplicates (\`seq\` below the next expected number, or already buffered) by returning \`[]\`. Otherwise buffer it and return every message that is now deliverable in order (possibly several, possibly none).
        - \`pending()\`: how many messages are buffered waiting for a gap to fill.
      `,
      starter: 'export function createReorderBuffer(start = 1) {\n  // your code here\n}\n',
      solution: code`
        export function createReorderBuffer(start = 1) {
          let expected = start;
          const waiting = new Map();
          return {
            receive(msg) {
              if (msg.seq < expected || waiting.has(msg.seq)) return [];
              waiting.set(msg.seq, msg);
              const ready = [];
              while (waiting.has(expected)) {
                ready.push(waiting.get(expected));
                waiting.delete(expected);
                expected++;
              }
              return ready;
            },
            pending() {
              return waiting.size;
            },
          };
        }
      `,
      tests: [
        t('releases consecutive runs', "assert.equal(typeof mod.createReorderBuffer, 'function', 'export createReorderBuffer'); const b = mod.createReorderBuffer(); assert.deepStrictEqual(b.receive({ seq: 2, text: 'b' }), []); assert.equal(b.pending(), 1); assert.deepStrictEqual(b.receive({ seq: 1, text: 'a' }).map((m) => m.text), ['a', 'b']); assert.deepStrictEqual(b.receive({ seq: 1, text: 'a' }), []); assert.deepStrictEqual(b.receive({ seq: 4, text: 'd' }), []); assert.deepStrictEqual(b.receive({ seq: 4, text: 'd' }), [], 'already buffered'); assert.deepStrictEqual(b.receive({ seq: 3, text: 'c' }).map((m) => m.text), ['c', 'd']); assert.equal(b.pending(), 0);"),
        t('custom start after reconnect', "const b = mod.createReorderBuffer(10); assert.deepStrictEqual(b.receive({ seq: 9 }), []); assert.deepStrictEqual(b.receive({ seq: 10 }).map((m) => m.seq), [10]);"),
        t("returns the message objects and ignores old duplicates", "const b = mod.createReorderBuffer(); const m3 = { seq: 3, body: 'x' }; assert.deepStrictEqual(b.receive(m3), []); assert.deepStrictEqual(b.receive({ seq: 1 }), [{ seq: 1 }]); assert.deepStrictEqual(b.receive({ seq: 0 }), [], 'below expected'); assert.equal(b.pending(), 1); const out = b.receive({ seq: 2 }); assert.equal(out.length, 2); assert.equal(out[1], m3, 'deliver the buffered object itself'); assert.equal(b.pending(), 0); assert.deepStrictEqual(b.receive({ seq: 3 }), [], 'already delivered');"),
      ],
      hints: ['Track the next expected sequence number and a Map of early arrivals.', 'After buffering, loop while the expected number is in the Map.'],
      skills: ['consistency', 'idempotency'],
      explanation:
        'The start parameter matters after a reconnect: a client that already has messages up to 9 starts its buffer at 10. Ignoring duplicates makes redelivery harmless, which is what lets the server use simple at-least-once delivery.',
    }),
    fnEx({
      slug: 'missing-ranges',
      title: 'Which messages to re-request',
      prompt: code`
        After reconnecting, a client knows the conversation is at sequence \`upTo\` and which sequence numbers it has. Export \`missingRanges(receivedSeqs, upTo)\` returning the missing numbers in \`1..upTo\` as inclusive ranges \`[[from, to], ...]\` in ascending order. \`receivedSeqs\` may be unsorted and contain duplicates.
      `,
      fn: 'missingRanges',
      cases: [
        { args: [[1, 2, 5, 6, 8], 9], expect: [[3, 4], [7, 7], [9, 9]] },
        { args: [[3, 1, 2, 2], 3], expect: [] },
        { args: [[], 3], expect: [[1, 3]] },
        { args: [[2], 2], expect: [[1, 1]] },
        { args: [[], 0], expect: [] },
      ],
      starter: 'export function missingRanges(receivedSeqs, upTo) {\n  // your code here\n}\n',
      solution: code`
        export function missingRanges(receivedSeqs, upTo) {
          const have = new Set(receivedSeqs);
          const ranges = [];
          for (let s = 1; s <= upTo; s++) {
            if (have.has(s)) continue;
            const last = ranges[ranges.length - 1];
            if (last && last[1] === s - 1) last[1] = s;
            else ranges.push([s, s]);
          }
          return ranges;
        }
      `,
      hints: ['Put the received numbers in a Set.', 'Extend the last range when the missing number is adjacent to it.'],
      skills: ['consistency'],
      explanation:
        'Asking for ranges ("send me 3-4 and 7") is far cheaper than asking per message or re-downloading the conversation. Sequence numbers make gaps detectable at all; with timestamps a client cannot tell whether something is missing.',
    }),
    fnEx({
      slug: 'presence-status',
      title: 'Presence from heartbeats',
      prompt: code`
        Export \`presenceStatus(lastSeen, now, { awayMs, offlineMs })\`. \`lastSeen\` is the time of the last heartbeat or \`null\`.
        Return \`'offline'\` if \`lastSeen\` is \`null\` or \`now - lastSeen >= offlineMs\`; \`'away'\` if \`now - lastSeen >= awayMs\`; otherwise \`'online'\`.
      `,
      fn: 'presenceStatus',
      cases: [
        { args: [1000, 1500, { awayMs: 30000, offlineMs: 120000 }], expect: 'online' },
        { args: [0, 30000, { awayMs: 30000, offlineMs: 120000 }], expect: 'away' },
        { args: [0, 119999, { awayMs: 30000, offlineMs: 120000 }], expect: 'away' },
        { args: [0, 120000, { awayMs: 30000, offlineMs: 120000 }], expect: 'offline' },
        { args: [null, 5, { awayMs: 30000, offlineMs: 120000 }], expect: 'offline' },
      ],
      starter: 'export function presenceStatus(lastSeen, now, { awayMs, offlineMs }) {\n  // your code here\n}\n',
      solution: code`
        export function presenceStatus(lastSeen, now, { awayMs, offlineMs }) {
          if (lastSeen === null) return 'offline';
          const idle = now - lastSeen;
          if (idle >= offlineMs) return 'offline';
          if (idle >= awayMs) return 'away';
          return 'online';
        }
      `,
      hints: ['Check offline first, then away.'],
      explanation:
        'Presence is derived from heartbeats, not from connect/disconnect events alone, because mobile connections often die silently. Thresholds trade accuracy for traffic: shorter heartbeat intervals give fresher presence but cost millions of extra messages per minute.',
    }),
    fnEx({
      slug: 'apply-receipt',
      title: 'Receipt reducer',
      prompt: code`
        Export \`applyReceipt(state, event)\`. \`state\` is \`{ messageId, status }\` and \`event\` is \`{ messageId, status }\`, with statuses ordered \`sent < delivered < read\`.
        If the event is for another message, or not newer than the current status, return \`state\` unchanged (the same object). Otherwise return a **new** state with the event's status.
      `,
      fn: 'applyReceipt',
      cases: [
        { args: [{ messageId: 'c:1', status: 'sent' }, { messageId: 'c:1', status: 'delivered' }], expect: { messageId: 'c:1', status: 'delivered' } },
        { args: [{ messageId: 'c:1', status: 'read' }, { messageId: 'c:1', status: 'delivered' }], expect: { messageId: 'c:1', status: 'read' } },
        { args: [{ messageId: 'c:1', status: 'sent' }, { messageId: 'c:2', status: 'read' }], expect: { messageId: 'c:1', status: 'sent' } },
        { args: [{ messageId: 'c:1', status: 'sent' }, { messageId: 'c:1', status: 'read' }], expect: { messageId: 'c:1', status: 'read' } },
      ],
      starter: 'export function applyReceipt(state, event) {\n  // your code here\n}\n',
      solution: code`
        const RANK = { sent: 0, delivered: 1, read: 2 };

        export function applyReceipt(state, event) {
          if (event.messageId !== state.messageId) return state;
          if (RANK[event.status] <= RANK[state.status]) return state;
          return { ...state, status: event.status };
        }
      `,
      hints: ['Give each status a rank number.', 'Only move to a higher rank.'],
      skills: ['reducers', 'consistency'],
      explanation:
        'This is a reducer like those in React State & Effects, and it is commutative in effect: applying delivered then read, or read then delivered, ends in "read". Such max-based merges are how replicas converge when events arrive in any order.',
    }),
    fnEx({
      slug: 'group-status',
      title: 'Group message status',
      prompt: code`
        Export \`groupMessageStatus(receipts, members, sender)\`. Recipients are \`members\` except \`sender\`. \`receipts\` is \`[{ user, status }]\` (a user may appear several times; their best status counts).
        Return \`'read'\` if every recipient has read it, \`'delivered'\` if every recipient has at least delivered, otherwise \`'sent'\`.
      `,
      fn: 'groupMessageStatus',
      cases: [
        { args: [[{ user: 'b', status: 'read' }, { user: 'c', status: 'delivered' }], ['a', 'b', 'c'], 'a'], expect: 'delivered' },
        { args: [[{ user: 'b', status: 'read' }, { user: 'c', status: 'read' }, { user: 'c', status: 'delivered' }], ['a', 'b', 'c'], 'a'], expect: 'read' },
        { args: [[{ user: 'b', status: 'read' }], ['a', 'b', 'c'], 'a'], expect: 'sent' },
        { args: [[{ user: 'a', status: 'read' }, { user: 'b', status: 'delivered' }], ['a', 'b'], 'a'], expect: 'delivered' },
      ],
      starter: 'export function groupMessageStatus(receipts, members, sender) {\n  // your code here\n}\n',
      solution: code`
        const RANK = { sent: 0, delivered: 1, read: 2 };

        export function groupMessageStatus(receipts, members, sender) {
          const best = new Map();
          for (const { user, status } of receipts) best.set(user, Math.max(best.get(user) ?? 0, RANK[status]));
          const recipients = members.filter((m) => m !== sender);
          const min = Math.min(...recipients.map((u) => best.get(u) ?? 0));
          return ['sent', 'delivered', 'read'][min];
        }
      `,
      hints: ['Compute each recipient\'s best rank.', 'The group status is the minimum over recipients.'],
      skills: ['data-transformation', 'consistency'],
      explanation:
        'A group message is only as far along as its slowest recipient, so the aggregate is a minimum of per-user maxima. In large groups, apps often stop showing aggregate receipts at all, because tracking thousands of per-user receipts per message costs more than it is worth.',
    }),
    fnEx({
      slug: 'gateway-count',
      title: 'Gateway servers for connections',
      difficulty: 1,
      prompt: code`
        Export \`gatewayServers({ concurrentUsers, perServer, headroom })\`: each server is filled to \`Math.floor(perServer * (1 - headroom))\` connections. Return \`Math.ceil(concurrentUsers / thatCapacity)\`.
      `,
      fn: 'gatewayServers',
      cases: [
        { args: [{ concurrentUsers: 50000000, perServer: 50000, headroom: 0.2 }], expect: 1250 },
        { args: [{ concurrentUsers: 1000000, perServer: 100000, headroom: 0 }], expect: 10 },
        { args: [{ concurrentUsers: 1, perServer: 10, headroom: 0.5 }], expect: 1 },
        { args: [{ concurrentUsers: 90001, perServer: 10000, headroom: 0.1 }], expect: 11 },
      ],
      starter: 'export function gatewayServers({ concurrentUsers, perServer, headroom }) {\n  // your code here\n}\n',
      solution: code`
        export function gatewayServers({ concurrentUsers, perServer, headroom }) {
          return Math.ceil(concurrentUsers / Math.floor(perServer * (1 - headroom)));
        }
      `,
      hints: ['Compute usable capacity per server first.'],
      skills: ['capacity-estimation'],
      explanation:
        'Headroom is what lets you lose a server or roll a deploy without overloading the rest. The last case shows why you round up: 90,001 users at 9,000 per server is just over 10 servers, so you need 11.',
    }),
  ],
);

// ---------- Lesson 2: offline queues and notification fan-out ----------

const offline = lesson(
  'offline-delivery',
  'Offline queues, dedupe and notifications',
  `
## What you already know

- **Lesson 1**: sequence numbers, reorder buffers and receipts.
- **Performance & Caching**: "Bounded queue that drops the oldest". An offline inbox must be bounded too.
- **Events, Queues & Real-Time Apps**: at-least-once delivery and idempotent consumers. Messages may be delivered twice, so clients dedupe by message id.
- **Dates, Time & Formatting**: hour-of-day logic for quiet hours.

## Delivering to users who are not connected

When a message is accepted, the server routes it per recipient:

1. **Online** (has a live connection on some gateway): push it over the socket now.
2. **Offline**: append it to that user's **offline inbox**, and maybe send a **push notification** (respecting mute settings and quiet hours).
3. On reconnect, the client drains its inbox, then switches to live delivery.

The inbox must be **bounded**: a user who has been away for a month in 50 busy groups cannot have an unlimited queue. Dropping the oldest is acceptable because the client can fetch history by sequence range (lesson 1's \`missingRanges\`).

### Worked example: routing one message

\`\`\`js
function routeMessage(sender, members, online) {
  const isOnline = new Set(online);
  const push = [], queue = [];
  for (const m of members) {
    if (m === sender) continue;                  // never deliver to yourself
    (isOnline.has(m) ? push : queue).push(m);
  }
  return { push, queue };
}
routeMessage('ana', ['ana', 'ben', 'cy'], ['ben']); // { push: ['ben'], queue: ['cy'] }
\`\`\`

Line by line: a Set makes each online check O(1), which matters in a 10,000-member group. The sender is skipped (their own client already shows the message). Everyone else is either pushed live or queued.

**Notifications** are batched: ten messages in a minute should produce one "10 new messages" notification, not ten buzzes. That is the same coalescing you used for click counts in the URL shortener module.

> Inboxes, gateways and notification channels here are **in-memory simulations**.

### Common mistakes

- Unbounded offline queues.
- No client-side dedupe, so a redelivered message shows twice.
- Notifying the sender, or muted users.
- Draining the inbox and then losing messages that arrive during the drain: flush in sequence order and let the reorder buffer handle overlap.
`,
  [
    quiz({
      slug: 'quiz-client-dedupe',
      prompt: 'The server pushes a message, the client\'s ack is lost, and the server redelivers the message after reconnecting. How should the system avoid showing it twice?',
      options: [
        'The client ignores message ids (or sequence numbers) it already has',
        'The server must guarantee exactly-once delivery over the network itself',
        'Never redeliver; lost acks mean lost messages',
        'Show duplicates and let the user delete one',
      ],
      answer: 0,
      hints: ['Exactly-once delivery over an unreliable network is not achievable; exactly-once processing is.'],
      skills: ['idempotency', 'reliability'],
      explanation:
        'Redelivery is how at-least-once systems avoid losing messages when acks vanish. Making the receiver idempotent, by deduping on a stable id, turns at-least-once delivery into exactly-once display.',
    }),
    quiz({
      slug: 'quiz-group-fanout',
      prompt: 'A message is sent to a 10,000-member group whose online members are spread over 300 gateway servers. What is an efficient way to deliver it?',
      options: [
        'Send it once to each of the 300 gateways, which push it to their local members',
        'Open 10,000 separate connections from the chat service, one for each group member',
        'Store it and wait for each member to poll every second',
        'Send it to one gateway and let members find it',
      ],
      answer: 0,
      hints: ['Group the recipients by the gateway that holds their connection.'],
      skills: ['system-design', 'scalability'],
      explanation:
        'Grouping recipients by gateway turns 10,000 sends into 300 internal messages, and each gateway does the last-hop fan-out over sockets it already holds. Offline members go to inboxes and notifications instead.',
    }),
    outputEx({
      slug: 'output-bounded-inbox',
      code: code`
        const max = 3;
        const inbox = [];
        let dropped = 0;
        for (const m of ['m1', 'm2', 'm3', 'm4', 'm5']) {
          inbox.push(m);
          if (inbox.length > max) { inbox.shift(); dropped++; }
        }
        console.log(inbox.join(','), 'dropped', dropped);
      `,
      hints: ['The two oldest messages fall out.'],
      explanation:
        'With a cap of 3, m1 and m2 are dropped, leaving m3,m4,m5. The client notices the gap through sequence numbers on reconnect and fetches m1 and m2 from history, so dropping from the inbox loses nothing permanently.',
    }),
    codeEx({
      slug: 'offline-inbox',
      title: 'Bounded offline inbox',
      prompt: code`
        Export \`createOfflineInbox({ maxPerUser })\` with:
        - \`enqueue(user, msg)\`: append; if the user's inbox now exceeds \`maxPerUser\`, drop the oldest. Return the number dropped by this call (0 or 1);
        - \`drain(user)\`: return the user's messages oldest first and empty the inbox;
        - \`size(user)\`: current count (0 for unknown users).
      `,
      starter: 'export function createOfflineInbox({ maxPerUser }) {\n  // your code here\n}\n',
      solution: code`
        export function createOfflineInbox({ maxPerUser }) {
          const boxes = new Map();
          return {
            enqueue(user, msg) {
              if (!boxes.has(user)) boxes.set(user, []);
              const box = boxes.get(user);
              box.push(msg);
              if (box.length > maxPerUser) {
                box.shift();
                return 1;
              }
              return 0;
            },
            drain(user) {
              const box = boxes.get(user) ?? [];
              boxes.delete(user);
              return box;
            },
            size(user) {
              return boxes.get(user)?.length ?? 0;
            },
          };
        }
      `,
      tests: [
        t('bounded per user', "assert.equal(typeof mod.createOfflineInbox, 'function', 'export createOfflineInbox'); const ib = mod.createOfflineInbox({ maxPerUser: 2 }); assert.equal(ib.enqueue('u', 'a'), 0); assert.equal(ib.enqueue('u', 'b'), 0); assert.equal(ib.enqueue('u', 'c'), 1); assert.equal(ib.enqueue('v', 'x'), 0); assert.equal(ib.size('u'), 2); assert.deepStrictEqual(ib.drain('u'), ['b', 'c']); assert.equal(ib.size('u'), 0); assert.deepStrictEqual(ib.drain('u'), []); assert.deepStrictEqual(ib.drain('v'), ['x']); assert.equal(ib.size('nobody'), 0);"),
        t("cap of one keeps only the newest", "const ib = mod.createOfflineInbox({ maxPerUser: 1 }); assert.equal(ib.enqueue('u', 'a'), 0); assert.equal(ib.enqueue('u', 'b'), 1); assert.equal(ib.enqueue('u', 'c'), 1); assert.equal(ib.size('u'), 1); assert.deepStrictEqual(ib.drain('u'), ['c']);"),
        t("drain empties only that user", "const ib = mod.createOfflineInbox({ maxPerUser: 5 }); ib.enqueue('u', 1); ib.enqueue('v', 2); ib.enqueue('u', 3); assert.deepStrictEqual(ib.drain('u'), [1, 3]); assert.equal(ib.size('v'), 1); ib.enqueue('u', 4); assert.deepStrictEqual(ib.drain('u'), [4], 'a drained inbox starts empty'); assert.deepStrictEqual(ib.drain('ghost'), []);"),
      ],
      hints: ['A Map from user to array.', 'push then shift when over the cap.'],
      skills: ['reliability', 'system-design'],
      explanation:
        'The cap protects storage from users who never come back. Returning the dropped count lets the server record a metric, and the client can repair gaps via sequence ranges. This is the "drop the oldest" policy from Performance & Caching applied per user.',
    }),
    codeEx({
      slug: 'dedupe-window',
      title: 'Remember recent message ids',
      prompt: code`
        A client cannot remember every id forever. Export \`createDedupe(capacity)\` with \`seen(id)\`: return \`true\` if \`id\` is among the last \`capacity\` distinct ids remembered; otherwise remember it (forgetting the oldest remembered id when over capacity) and return \`false\`.
      `,
      starter: 'export function createDedupe(capacity) {\n  // your code here\n}\n',
      solution: code`
        export function createDedupe(capacity) {
          const ids = new Set();
          return {
            seen(id) {
              if (ids.has(id)) return true;
              ids.add(id);
              if (ids.size > capacity) ids.delete(ids.values().next().value);
              return false;
            },
          };
        }
      `,
      tests: [
        t('detects repeats within the window', "assert.equal(typeof mod.createDedupe, 'function', 'export createDedupe'); const d = mod.createDedupe(2); assert.equal(d.seen('a'), false); assert.equal(d.seen('a'), true); assert.equal(d.seen('b'), false); assert.equal(d.seen('c'), false); assert.equal(d.seen('b'), true); assert.equal(d.seen('a'), false, 'a was forgotten when c arrived');"),
        t("capacity of one", "const d = mod.createDedupe(1); assert.equal(d.seen('a'), false); assert.equal(d.seen('a'), true); assert.equal(d.seen('b'), false); assert.equal(d.seen('a'), false, 'a was forgotten'); assert.equal(d.seen('a'), true);"),
        t("each dedupe has its own memory", "const x = mod.createDedupe(3); const y = mod.createDedupe(3); x.seen(1); x.seen(2); assert.equal(y.seen(1), false); assert.equal(x.seen(1), true); assert.equal(x.seen(2), true);"),
      ],
      hints: ['A Set iterates in insertion order, like a Map.', 'Delete the first value when the Set grows past capacity.'],
      skills: ['idempotency'],
      explanation:
        'A bounded window is enough because redeliveries happen soon after the original. Combined with sequence numbers (anything below the last delivered seq is a duplicate), clients dedupe with constant memory.',
    }),
    fnEx({
      slug: 'route-message',
      title: 'Push or queue each recipient',
      prompt: code`
        Export \`routeMessage(sender, members, online)\` returning \`{ push, queue }\`: every member except the sender goes to \`push\` if they are in the \`online\` array, else to \`queue\`. Keep the order of \`members\`.
      `,
      fn: 'routeMessage',
      cases: [
        { args: ['ana', ['ana', 'ben', 'cy'], ['ben']], expect: { push: ['ben'], queue: ['cy'] } },
        { args: ['x', ['x'], ['x']], expect: { push: [], queue: [] } },
        { args: ['a', ['d', 'a', 'c', 'b'], ['a', 'b', 'd']], expect: { push: ['d', 'b'], queue: ['c'] } },
      ],
      starter: 'export function routeMessage(sender, members, online) {\n  // your code here\n}\n',
      solution: code`
        export function routeMessage(sender, members, online) {
          const isOnline = new Set(online);
          const push = [];
          const queue = [];
          for (const m of members) {
            if (m === sender) continue;
            (isOnline.has(m) ? push : queue).push(m);
          }
          return { push, queue };
        }
      `,
      hints: ['Turn online into a Set.', 'Skip the sender.'],
      skills: ['system-design', 'data-transformation'],
      explanation:
        'Routing is a pure function of membership and presence, which makes it easy to test and to run on any server. Presence may be slightly stale, so an "online" user whose socket just died must still get the message later: the push path falls back to the inbox when no ack arrives.',
    }),
    fnEx({
      slug: 'notification-plan',
      title: 'Plan notifications with quiet hours',
      prompt: code`
        Export \`notificationPlan(event, users)\`. \`event\` is \`{ from, hour }\` (hour 0-23). Each user is \`{ id, muted, channels, quietHours }\` where \`channels\` lists \`'push'\` and/or \`'email'\` and \`quietHours\` is \`null\` or \`[start, end]\`.
        Quiet hours cover \`start <= hour < end\`, or wrap past midnight when \`start > end\` (\`[22, 7]\` covers 22-23 and 0-6).
        Return \`[{ user, channel }]\` in user then channel order, skipping the sender, muted users, and \`'push'\` during quiet hours (email is still sent).
      `,
      fn: 'notificationPlan',
      cases: [
        {
          args: [{ from: 'a', hour: 23 }, [
            { id: 'a', muted: false, channels: ['push'], quietHours: null },
            { id: 'b', muted: false, channels: ['push', 'email'], quietHours: [22, 7] },
            { id: 'c', muted: true, channels: ['push'], quietHours: null },
            { id: 'd', muted: false, channels: ['push'], quietHours: [1, 5] },
          ]],
          expect: [{ user: 'b', channel: 'email' }, { user: 'd', channel: 'push' }],
        },
        {
          args: [{ from: 'z', hour: 7 }, [{ id: 'b', muted: false, channels: ['push', 'email'], quietHours: [22, 7] }]],
          expect: [{ user: 'b', channel: 'push' }, { user: 'b', channel: 'email' }],
        },
        {
          args: [{ from: 'z', hour: 3 }, [{ id: 'd', muted: false, channels: ['push'], quietHours: [1, 5] }, { id: 'e', muted: false, channels: ['push'], quietHours: [22, 7] }]],
          expect: [],
        },
      ],
      starter: 'export function notificationPlan(event, users) {\n  // your code here\n}\n',
      solution: code`
        const inQuiet = (q, h) => q !== null && (q[0] <= q[1] ? h >= q[0] && h < q[1] : h >= q[0] || h < q[1]);

        export function notificationPlan(event, users) {
          const plan = [];
          for (const u of users) {
            if (u.id === event.from || u.muted) continue;
            const quiet = inQuiet(u.quietHours, event.hour);
            for (const channel of u.channels) {
              if (channel === 'push' && quiet) continue;
              plan.push({ user: u.id, channel });
            }
          }
          return plan;
        }
      `,
      hints: ['Write an inQuiet(range, hour) helper that handles wrap-around.', 'The end hour is exclusive.'],
      skills: ['system-design', 'date-math'],
      explanation:
        'Notification rules are business logic that changes often, so keeping them a pure function of (event, preferences) makes them easy to test. Wrap-around ranges are the classic bug: [22, 7] fails a naive start <= h < end check for every hour.',
    }),
    fnEx({
      slug: 'batch-notifications',
      title: 'Coalesce notifications per user',
      prompt: code`
        Export \`batchNotifications(events, windowMs)\`. \`events\` is \`[{ user, ts }]\` sorted by \`ts\`. Per user, a batch starts at the first event not yet batched and includes that user's events with \`ts < firstTs + windowMs\`.
        Return \`[{ user, count, firstTs }]\` sorted by \`firstTs\`, then \`user\`.
      `,
      fn: 'batchNotifications',
      cases: [
        {
          args: [[{ user: 'a', ts: 0 }, { user: 'b', ts: 10 }, { user: 'a', ts: 500 }, { user: 'a', ts: 1000 }, { user: 'a', ts: 1200 }, { user: 'b', ts: 3000 }], 1000],
          expect: [{ user: 'a', count: 2, firstTs: 0 }, { user: 'b', count: 1, firstTs: 10 }, { user: 'a', count: 2, firstTs: 1000 }, { user: 'b', count: 1, firstTs: 3000 }],
        },
        { args: [[{ user: 'b', ts: 5 }, { user: 'a', ts: 5 }], 10], expect: [{ user: 'a', count: 1, firstTs: 5 }, { user: 'b', count: 1, firstTs: 5 }] },
        { args: [[], 100], expect: [] },
      ],
      starter: 'export function batchNotifications(events, windowMs) {\n  // your code here\n}\n',
      solution: code`
        export function batchNotifications(events, windowMs) {
          const open = new Map();
          const batches = [];
          for (const { user, ts } of events) {
            const b = open.get(user);
            if (b && ts < b.firstTs + windowMs) b.count++;
            else {
              const nb = { user, count: 1, firstTs: ts };
              open.set(user, nb);
              batches.push(nb);
            }
          }
          return batches.sort((x, y) => x.firstTs - y.firstTs || (x.user < y.user ? -1 : x.user > y.user ? 1 : 0));
        }
      `,
      hints: ['Keep the currently open batch per user.', 'An event outside the window starts a new batch.'],
      skills: ['data-transformation', 'system-design'],
      explanation:
        'Coalescing reduces notification spam and provider costs. Note the boundary: the event at ts 1000 is not inside [0, 1000), so it starts a new batch. This is the same windowed coalescing as the click batcher in the URL shortener.',
    }),
    fnEx({
      slug: 'unread-counts',
      title: 'Unread counts from sequence numbers',
      prompt: code`
        Export \`unreadCounts(lastSeqByConv, lastReadByConv)\`: for each conversation in \`lastSeqByConv\`, the unread count is \`lastSeq - lastRead\` (missing \`lastRead\` means 0), never below 0. Return an object with the same keys.
      `,
      fn: 'unreadCounts',
      cases: [
        { args: [{ c1: 10, c2: 4, c3: 7 }, { c1: 7, c2: 4 }], expect: { c1: 3, c2: 0, c3: 7 } },
        { args: [{ c1: 5 }, { c1: 9 }], expect: { c1: 0 } },
        { args: [{}, { c1: 1 }], expect: {} },
      ],
      starter: 'export function unreadCounts(lastSeqByConv, lastReadByConv) {\n  // your code here\n}\n',
      solution: code`
        export function unreadCounts(lastSeqByConv, lastReadByConv) {
          const out = {};
          for (const [conv, last] of Object.entries(lastSeqByConv)) out[conv] = Math.max(0, last - (lastReadByConv[conv] ?? 0));
          return out;
        }
      `,
      hints: ['Iterate Object.entries of the sequence map.', "Use lastReadByConv[conv] ?? 0 for conversations with no read marker, and Math.max(0, ...) so a read marker ahead of the sequence gives 0."],
      skills: ['data-transformation'],
      explanation:
        'Sequence numbers make unread counts a subtraction instead of a COUNT query over messages. Storing one "last read seq" per user per conversation also replaces per-message read flags, which would cost a row for every message times every member.',
    }),
    codeEx({
      slug: 'chat-challenge',
      title: 'Challenge: a chat server with offline delivery and receipts',
      difficulty: 3,
      prompt: code`
        Export \`createChatServer()\` with:
        - \`join(conv, user)\`; \`connect(user)\`; \`disconnect(user)\`. Users start offline.
        - \`send(conv, from, text)\`: throw \`Error('not a member')\` if \`from\` has not joined \`conv\`. Assign the next per-conversation \`seq\` (from 1) and \`id = conv + ':' + seq\`. The message object is \`{ id, conv, seq, from, text }\`. Online recipients (members except the sender) receive it immediately; offline recipients get it in an offline queue. Return \`{ id, seq }\`.
        - \`connect(user)\` marks the user online and returns the queued messages in the order they were sent (they are now received). It returns \`[]\` if nothing is queued.
        - \`inbox(user)\`: every message the user has received, in the order received.
        - \`markRead(user, id)\`: marks it read if the user has received it (otherwise ignore).
        - \`status(id)\`: over all recipients, \`'read'\` if all read, \`'delivered'\` if all have received it, else \`'sent'\`.
      `,
      starter: 'export function createChatServer() {\n  // your code here\n}\n',
      solution: code`
        export function createChatServer() {
          const members = new Map();
          const seqs = new Map();
          const online = new Set();
          const queues = new Map();
          const inboxes = new Map();
          const receipts = new Map();
          const RANK = { sent: 0, delivered: 1, read: 2 };
          const get = (m, k, make) => {
            if (!m.has(k)) m.set(k, make());
            return m.get(k);
          };
          function deliver(user, msg) {
            get(inboxes, user, () => []).push(msg);
            const r = receipts.get(msg.id);
            if (r.get(user) === 'sent') r.set(user, 'delivered');
          }
          return {
            join(conv, user) {
              get(members, conv, () => new Set()).add(user);
            },
            connect(user) {
              online.add(user);
              const queued = queues.get(user) ?? [];
              queues.delete(user);
              for (const msg of queued) deliver(user, msg);
              return queued;
            },
            disconnect(user) {
              online.delete(user);
            },
            send(conv, from, text) {
              const ms = members.get(conv);
              if (!ms || !ms.has(from)) throw new Error('not a member');
              const seq = (seqs.get(conv) ?? 0) + 1;
              seqs.set(conv, seq);
              const msg = { id: conv + ':' + seq, conv, seq, from, text };
              const r = new Map();
              receipts.set(msg.id, r);
              for (const m of ms) {
                if (m === from) continue;
                r.set(m, 'sent');
                if (online.has(m)) deliver(m, msg);
                else get(queues, m, () => []).push(msg);
              }
              return { id: msg.id, seq };
            },
            inbox(user) {
              return [...(inboxes.get(user) ?? [])];
            },
            markRead(user, id) {
              const r = receipts.get(id);
              if (r && r.get(user) === 'delivered') r.set(user, 'read');
            },
            status(id) {
              const r = receipts.get(id);
              const min = Math.min(...[...r.values()].map((s) => RANK[s]));
              return ['sent', 'delivered', 'read'][min];
            },
          };
        }
      `,
      tests: [
        t('live delivery and sequence numbers', "assert.equal(typeof mod.createChatServer, 'function', 'export createChatServer'); const s = mod.createChatServer(); s.join('c', 'ana'); s.join('c', 'ben'); s.connect('ana'); s.connect('ben'); assert.deepStrictEqual(s.send('c', 'ana', 'hi'), { id: 'c:1', seq: 1 }); assert.deepStrictEqual(s.send('c', 'ben', 'yo'), { id: 'c:2', seq: 2 }); assert.deepStrictEqual(s.inbox('ben'), [{ id: 'c:1', conv: 'c', seq: 1, from: 'ana', text: 'hi' }]); assert.deepStrictEqual(s.inbox('ana').map((m) => m.text), ['yo']); assert.equal(s.status('c:1'), 'delivered'); assert.throws(() => s.send('c', 'eve', 'x'), /not a member/); assert.throws(() => s.send('nope', 'ana', 'x'), /not a member/);"),
        t('offline queue flushed on connect in order', "const s = mod.createChatServer(); for (const u of ['a', 'b', 'c']) s.join('g', u); s.join('d', 'a'); s.join('d', 'b'); s.connect('a'); s.send('g', 'a', 'one'); s.send('d', 'a', 'two'); s.send('g', 'a', 'three'); assert.equal(s.status('g:1'), 'sent'); assert.deepStrictEqual(s.inbox('b'), []); const flushed = s.connect('b'); assert.deepStrictEqual(flushed.map((m) => m.id), ['g:1', 'd:1', 'g:2']); assert.deepStrictEqual(s.inbox('b').map((m) => m.text), ['one', 'two', 'three']); assert.deepStrictEqual(s.connect('b'), []); assert.equal(s.status('d:1'), 'delivered'); assert.equal(s.status('g:1'), 'sent', 'c is still offline');"),
        t('read receipts aggregate over recipients', "const s = mod.createChatServer(); for (const u of ['a', 'b', 'c']) { s.join('g', u); s.connect(u); } const { id } = s.send('g', 'a', 'hello'); s.markRead('b', id); assert.equal(s.status(id), 'delivered'); s.markRead('a', id); assert.equal(s.status(id), 'delivered', 'the sender is not a recipient'); s.markRead('c', id); assert.equal(s.status(id), 'read'); s.disconnect('c'); const m2 = s.send('g', 'b', 'later'); s.markRead('c', m2.id); assert.equal(s.status(m2.id), 'sent', 'cannot read before receiving'); s.connect('c'); s.markRead('c', m2.id); s.markRead('a', m2.id); assert.equal(s.status(m2.id), 'read');"),
        t('disconnect queues again', "const s = mod.createChatServer(); s.join('x', 'p'); s.join('x', 'q'); s.connect('q'); s.send('x', 'p', '1'); s.disconnect('q'); s.send('x', 'p', '2'); assert.deepStrictEqual(s.inbox('q').map((m) => m.text), ['1']); assert.deepStrictEqual(s.connect('q').map((m) => m.text), ['2']); assert.deepStrictEqual(s.inbox('q').map((m) => m.seq), [1, 2]);"),
      ],
      hints: [
        'Keep members per conversation, a sequence per conversation, an online Set, offline queues, inboxes, and per-message receipts (Map user -> status).',
        'One deliver(user, msg) helper should append to the inbox and upgrade the receipt from sent to delivered.',
        'status is the minimum rank over the recipients\' receipts.',
      ],
      skills: ['system-design', 'consistency'],
      explanation:
        'The server combines the module\'s parts: per-conversation sequencing, presence-based routing, bounded-in-production offline queues flushed in send order, and receipts that only move forward and aggregate as a minimum. Making "delivered" mean "placed in the inbox of a connected user" is a simplification; real systems wait for a client ack before upgrading the receipt.',
    }),
    fnEx({
      slug: 'simulate-delivery',
      title: 'Replay a 1:1 chat session',
      reviewOf: ref(M, 'offline-delivery', 'chat-challenge'),
      prompt: code`
        For a support-chat incident, you replay an event log. Export \`simulateDelivery(events)\`. Events are \`{ type: 'connect' | 'disconnect', user }\` or \`{ type: 'send', from, to, text }\`. Users start offline.
        A send to an online user is received immediately; otherwise it waits in the recipient's offline queue and is received (in send order) when they connect.
        Return an object \`{ [user]: [texts received in order] }\` containing only users who received at least one message.
      `,
      fn: 'simulateDelivery',
      cases: [
        {
          args: [[
            { type: 'connect', user: 'ana' },
            { type: 'send', from: 'ana', to: 'ben', text: 'hi' },
            { type: 'send', from: 'ana', to: 'ben', text: 'you there?' },
            { type: 'connect', user: 'ben' },
            { type: 'send', from: 'ben', to: 'ana', text: 'yes' },
            { type: 'disconnect', user: 'ana' },
            { type: 'send', from: 'ben', to: 'ana', text: 'bye' },
          ]],
          expect: { ben: ['hi', 'you there?'], ana: ['yes'] },
        },
        {
          args: [[{ type: 'send', from: 'x', to: 'y', text: '1' }, { type: 'connect', user: 'y' }, { type: 'disconnect', user: 'y' }, { type: 'send', from: 'x', to: 'y', text: '2' }, { type: 'connect', user: 'y' }]],
          expect: { y: ['1', '2'] },
        },
        { args: [[]], expect: {} },
      ],
      starter: 'export function simulateDelivery(events) {\n  // your code here\n}\n',
      solution: code`
        export function simulateDelivery(events) {
          const online = new Set();
          const queues = {};
          const received = {};
          const give = (user, text) => (received[user] ??= []).push(text);
          for (const e of events) {
            if (e.type === 'connect') {
              online.add(e.user);
              for (const text of queues[e.user] ?? []) give(e.user, text);
              delete queues[e.user];
            } else if (e.type === 'disconnect') online.delete(e.user);
            else if (online.has(e.to)) give(e.to, e.text);
            else (queues[e.to] ??= []).push(e.text);
          }
          return received;
        }
      `,
      hints: ['Track online users, per-user queues and per-user received lists.', 'On connect, flush the queue before anything else happens.'],
      skills: ['system-design', 'reliability'],
      explanation:
        'Replaying an event log against a pure model is a strong debugging technique: the "bye" message here is still queued for ana, which is exactly the evidence you need when a user reports a missing message. The output object only gains keys for users who received something.',
    }),
    writtenEx({
      slug: 'review-chat-design',
      title: 'Design review: chat MVP to production',
      format: 'pr-review',
      difficulty: 2,
      skills: ['system-design', 'reliability'],
      prompt: code`
        The chat MVP is moving to production. Current design:

        - Clients send \`{ text, sentAt: Date.now() }\`; the server stores messages and every client sorts by \`sentAt\`.
        - Messages are pushed over WebSockets. If the recipient is offline, the message is **dropped** ("they can scroll back").
        - Clients poll \`GET /presence\` for every contact once per second.
        - The server sends one push notification per message, including to muted users "so they don't miss anything".
        - No message ids are exposed; clients append whatever the socket delivers.

        Target: 20M daily users, 5M concurrent, groups up to 5,000 members.
        Write a review covering ordering, delivery guarantees, presence cost, notifications and duplicates, with at least one estimate.
      `,
      starter: 'Findings:\n\nChanges:\n\nEstimate:\n',
      solution: code`
        Findings and changes:
        - Ordering by client sentAt breaks with skewed clocks: replies can sort above the messages they answer. The server should assign a per-conversation sequence number on accept; clients order by seq and buffer early arrivals.
        - Dropping offline messages loses data, and "scroll back" has no way to detect gaps. Add a bounded per-user offline inbox drained on reconnect, plus history fetch by sequence range (missing ranges) for anything evicted.
        - Without message ids, at-least-once redelivery after a lost ack shows duplicates. Give every message a stable id (conv:seq), dedupe on the client, and ack deliveries.
        - Presence polling is far too expensive (see estimate). Derive presence from heartbeats on existing sockets and push presence changes only for contacts currently on screen, with online/away/offline thresholds.
        - One notification per message, sent to muted users, ignores user intent and multiplies provider cost. Respect mute and quiet hours, and coalesce per user per window ("5 new messages").
        - 5,000-member groups: fan out once per gateway rather than per member, and consider dropping aggregate read receipts for large groups.
        Estimate: 5M concurrent clients polling presence every second for, say, 100 contacts each would be 5M requests/s (or 500M presence lookups/s if per contact) purely for presence, more than all chat traffic. Heartbeats every 30s on existing sockets are about 170k small frames/s.
      `,
      rubric: rubric([
        ['ordering', 'Replaces client timestamps with server-assigned per-conversation sequence numbers and client reorder buffering.'],
        ['offline', 'Replaces dropping with bounded offline inboxes and gap repair by sequence range.'],
        ['dedupe', 'Adds stable message ids, acks and client dedupe for at-least-once redelivery.'],
        ['presence', 'Replaces polling with heartbeat-derived presence and estimates the polling cost.'],
        ['notifications', 'Respects mute/quiet hours and coalesces notifications.'],
      ]),
      hints: ['Trace a message to a user whose phone is in a tunnel.', 'Multiply 5M clients by one request per second.'],
      explanation:
        'Each MVP shortcut works for a demo and fails at scale or under unreliable networks. The fixes are exactly the components from this module: sequencers and reorder buffers, bounded inboxes, dedupe windows, heartbeat presence and coalesced notifications.',
    }),
  ],
);

export default module_(M, 'Case study: chat and notifications', [ordering, offline]);
