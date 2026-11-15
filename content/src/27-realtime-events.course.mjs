import emitters from './27-realtime-events/emitters.mjs';
import pubsub from './27-realtime-events/pubsub-protocols.mjs';
import realtimeClient from './27-realtime-events/realtime-client.mjs';
import jobQueues from './27-realtime-events/job-queues.mjs';
import ssePolling from './27-realtime-events/sse-polling.mjs';
import practiceLab from './27-realtime-events/practice-lab.mjs';

export default {
  id: 'realtime-events',
  order: 27,
  strict: true,
  title: 'Events, Queues & Real-Time Apps',
  description:
    'Event-driven architecture from the inside out: build emitters and pub/sub brokers, design versioned message protocols, write resilient real-time client logic, run job queues with retries and idempotency, and stream with SSE. Everything runs as a deterministic simulation with injected clocks, schedulers and random sources (no real sockets or timers).',
  modules: [emitters, pubsub, realtimeClient, jobQueues, ssePolling, practiceLab],
};
