import stateKinds from './36-client-state/state-kinds.mjs';
import stores from './36-client-state/stores.mjs';
import derived from './36-client-state/derived.mjs';
import serverCache from './36-client-state/server-cache.mjs';
import mutationsPaging from './36-client-state/mutations-paging.mjs';
import practiceLab from './36-client-state/practice-lab.mjs';

export default {
  id: 'client-state',
  order: 36,
  strict: true,
  track: 'frontend',
  title: 'Client State & Data Fetching',
  description:
    'How front-end apps hold data: local vs shared vs URL vs server state, normalized entity tables, building a mini store with middleware, derived state and memoized selectors, a server cache with query keys, stale-while-revalidate and invalidation, optimistic updates with rollback, and client-side pagination and infinite lists. Stores, caches, clocks, and fetchers are small deterministic plain-JS simulations that run in Node, modeled on how real libraries work, not the libraries themselves.',
  modules: [stateKinds, stores, derived, serverCache, mutationsPaging, practiceLab],
};
