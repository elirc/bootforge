import runtime from './08-node-core/runtime.mjs';
import nodePatterns from './08-node-core/node-patterns.mjs';
import warmup from './08-node-core/warmup.mjs';
import practiceLab from './08-node-core/practice-lab.mjs';
import systemsView from './08-node-core/systems-view.mjs';
import nodeIo from './08-node-core/node-io.mjs';
import { applyMeta } from './08-node-core/_tags.mjs';

// Concept skills (CONTENT_GUIDE "Concept skills"): lesson path -> skill -> slugs.
const TAGS = {
  'runtime/process-and-env': {
    'crud-validation': ['quiz-env-strings', 'env-int', 'env-bool', 'require-env', 'select-mode', 'load-config'],
    'error-handling': ['require-env'],
    'data-transformation': ['redact-env', 'env-prefix', 'parse-kv-args', 'parse-args-challenge'],
    'design-patterns': ['quiz-env-param'],
  },
  'runtime/paths-and-urls': {
    'data-transformation': ['split-path', 'path-segments', 'query-to-record', 'parse-url-parts', 'route-match-challenge'],
  },
  'runtime/buffers-and-encoding': {
    tokens: ['quiz-base64-security', 'basic-auth', 'base64url'],
  },
  'runtime/events': {
    'event-driven': [
      'quiz-once-vs-on', 'quiz-emit-return', 'quiz-off-reference', 'quiz-emit-sync', 'output-emitter', 'create-bus', 'bus-with-off',
      'once-bus', 'any-bus', 'event-log-bus', 'collect-payloads', 'first-payload', 'had-listeners', 'listener-order', 'remove-one',
      'listener-counts', 'relay-events', 'typed-bus-challenge',
    ],
    closures: ['create-bus', 'bus-with-off', 'once-bus', 'typed-bus-challenge'],
  },
  'node-patterns/crypto-and-ids': {
    tokens: ['quiz-password-hash', 'make-token'],
    caching: ['cache-key'],
    testing: ['quiz-uuid-testing'],
    'data-transformation': ['distribute', 'integrity-check-challenge'],
  },
  'node-patterns/json-config': {
    'error-handling': ['quiz-parse-throws', 'parse-json-safe', 'require-config'],
    immutability: ['quiz-shallow-merge', 'merge-config', 'layer-configs', 'deep-merge-challenge'],
    recursion: ['flatten-config', 'list-paths', 'deep-merge-challenge'],
    'crud-validation': ['coerce-config-types', 'require-config'],
    'type-narrowing': ['is-plain-object'],
  },
  'node-patterns/streams-concepts': {
    'async-control-flow': ['quiz-backpressure', 'quiz-write-false'],
    closures: ['byte-counter', 'chunk-buffer', 'buffered-writer', 'line-splitter-challenge'],
    'data-transformation': ['rechunk', 'batch-items', 'chunk-stats'],
  },
  'node-patterns/async-node': {
    'async-control-flow': [
      'quiz-error-first', 'quiz-micro-macro', 'quiz-promisify', 'quiz-all-rejects', 'quiz-sequential-await', 'output-event-loop',
      'async-sum', 'delayed-double', 'delay', 'delay-value', 'fetch-user-both', 'promisify', 'with-timeout', 'timeout-fallback',
      'all-settled-lite', 'retry', 'map-series', 'race-first', 'map-concurrency-challenge',
    ],
    'error-handling': ['quiz-error-first', 'quiz-all-rejects', 'fetch-user-both', 'with-timeout', 'timeout-fallback', 'all-settled-lite', 'retry'],
  },
};

// Review alternates: alternate exercise -> the difficulty-3 challenge it stands in for.
const REVIEWS = {
  'runtime/process-and-env/parse-kv-args': 'runtime/process-and-env/parse-args-challenge',
  'runtime/paths-and-urls/path-segments': 'runtime/paths-and-urls/route-match-challenge',
  'runtime/buffers-and-encoding/char-vs-bytes': 'runtime/buffers-and-encoding/truncate-bytes-challenge',
  'runtime/events/bus-with-off': 'runtime/events/typed-bus-challenge',
  'node-patterns/crypto-and-ids/verify-hash': 'node-patterns/crypto-and-ids/integrity-check-challenge',
  'node-patterns/json-config/merge-config': 'node-patterns/json-config/deep-merge-challenge',
  'node-patterns/streams-concepts/chunk-buffer': 'node-patterns/streams-concepts/line-splitter-challenge',
  'node-patterns/async-node/map-series': 'node-patterns/async-node/map-concurrency-challenge',
};

export default applyMeta(
  {
    id: 'node-core',
    order: 8,
    strict: true,
    title: 'Node.js Core',
    description:
      'argv, env, paths, URLs, buffers, events, crypto, config, streams, and async patterns — the runtime machinery under every backend.',
    modules: [{ ...runtime, lessons: [warmup, ...runtime.lessons] }, { ...nodePatterns, lessons: [...nodePatterns.lessons, systemsView] }, nodeIo, practiceLab],
  },
  TAGS,
  REVIEWS
);
