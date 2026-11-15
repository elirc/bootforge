import eventsStreams from './69-read-node/events-streams.mjs';
import handlersWorkers from './69-read-node/handlers-workers.mjs';
import crudApi from './69-read-node/crud-api.mjs';
import crudOps from './69-read-node/crud-ops.mjs';

export default {
  id: 'read-node',
  order: 69,
  strict: true,
  track: 'code-reading',
  title: 'Reading Node.js: Events, Streams & Handlers',
  description:
    'Read the code that runs Node services: synchronous event emitters, chunked streams and backpressure, the nextTick/microtask/timer order, middleware chains and async error flow, and a job-queue worker. Traces of real runs, symptom-checked bugs and their fixes as diffs.',
  modules: [eventsStreams, crudApi, crudOps, handlersWorkers],
};
