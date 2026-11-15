import measuringCost from './25-performance-caching/measuring-cost.mjs';
import memoization from './25-performance-caching/memoization.mjs';
import caches from './25-performance-caching/caches.mjs';
import rateControl from './25-performance-caching/rate-control.mjs';
import httpCaching from './25-performance-caching/http-caching.mjs';
import practiceLab from './25-performance-caching/practice-lab.mjs';

export default {
  id: 'performance-caching',
  strict: true,
  order: 25,
  title: 'Performance & Caching',
  description:
    'Make code fast on purpose: count the cost of hidden loops, index and batch lookups, memoize safely, build LRU/TTL and stale-while-revalidate caches on an injected clock, debounce, throttle and apply backpressure on a fake scheduler, and get HTTP caching right with ETags, Cache-Control and Vary.',
  modules: [measuringCost, memoization, caches, rateControl, httpCaching, practiceLab],
};
