import measuringCost from './25-performance-caching/measuring-cost.mjs';
import memoization from './25-performance-caching/memoization.mjs';
import caches from './25-performance-caching/caches.mjs';
import rateControl from './25-performance-caching/rate-control.mjs';
import httpCaching from './25-performance-caching/http-caching.mjs';
import frontend from './25-performance-caching/frontend.mjs';
import practiceLab from './25-performance-caching/practice-lab.mjs';

export default {
  id: 'performance-caching',
  order: 25,
  title: 'Performance & Caching',
  description:
    'Make code fast on purpose: estimate and count the cost of hidden loops, batch N+1 lookups, key memo caches and dedupe in-flight requests, size LRU/TTL caches and invalidate them safely, debounce and bound queues on a fake scheduler, get HTTP caching right with ETags, Cache-Control and Vary, and keep LCP and INP inside budget with route splitting, lazy images and virtualized lists.',
  modules: [measuringCost, memoization, caches, rateControl, httpCaching, frontend, practiceLab],
};
