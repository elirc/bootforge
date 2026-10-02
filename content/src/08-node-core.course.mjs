import runtime from './08-node-core/runtime.mjs';
import nodePatterns from './08-node-core/node-patterns.mjs';

export default {
  id: 'node-core',
  order: 8,
  title: 'Node.js Core',
  description:
    'argv, env, paths, URLs, buffers, events, crypto, config, streams, and async patterns — the runtime machinery under every backend.',
  modules: [runtime, nodePatterns],
};
