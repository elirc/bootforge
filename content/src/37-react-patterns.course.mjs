import hookRuntime from './37-react-patterns/hook-runtime.mjs';
import contextProviders from './37-react-patterns/context-providers.mjs';
import componentApis from './37-react-patterns/component-apis.mjs';
import renderPerformance from './37-react-patterns/render-performance.mjs';
import boundariesSuspense from './37-react-patterns/boundaries-suspense.mjs';
import serverState from './37-react-patterns/server-state.mjs';
import react19 from './37-react-patterns/react-19.mjs';
import practiceLab from './37-react-patterns/practice-lab.mjs';
import real from './37-react-patterns/real.mjs';
import { lessons as clientState } from './37-react-patterns/state-kinds.mjs';
import { applyR2 } from './37-react-patterns/r2.mjs';
import { module_ } from './_lib.mjs';

// Ported from the archived Client State & Data Fetching course (36) in round 2: placement, normalization, a store, selectors.
const stateKinds = module_('state-kinds', 'Client State: Placement, Normalized Data and Stores', [clientState.taxonomy, clientState.normalized, clientState.miniStore, clientState.selectors]);

/**
 * Wave 15 (React App Architecture): appends each lesson's real-React core items (real.mjs) after its existing
 * exercises, and makes the lesson's worked example part of the core (README §3 core template: worked example,
 * one retrieval item, one or two code items, one explain-back). The older plain-JS drills stay as extra practice.
 */
function withReal(spec) {
  const used = new Set();
  const modules = spec.modules.map((m) => m.id === 'practice-lab' ? m : ({
    ...m,
    lessons: m.lessons.map((l) => {
      const extra = real[l.id] ?? [];
      if (extra.length) used.add(l.id);
      for (const ex of extra) if (l.exercises.some((e) => e.id === ex.id)) throw new Error(`real.mjs: duplicate slug ${l.id}/${ex.id}`);
      let marked = l.exercises.some((e) => e.type === 'steps' && e.tier === 'core');
      const exercises = l.exercises.map((e) => {
        if (marked || e.type !== 'steps' || e.tier !== undefined) return e;
        marked = true;
        return { ...e, tier: 'core' };
      });
      return { ...l, exercises: [...exercises, ...extra] };
    }),
  }));
  for (const id of Object.keys(real)) if (!used.has(id)) throw new Error(`real.mjs: unknown lesson ${id}`);
  return { ...spec, modules };
}

export default applyR2(withReal({
  id: 'react-patterns',
  order: 37,
  track: 'frontend',
  title: 'React App Architecture',
  description:
    'How real React apps are structured: custom hooks and the rules of hooks, context and provider design, compound and controlled components, render performance and what the React Compiler automates, where client state lives (local, URL, a store, normalized tables) and selectors with useSyncExternalStore, error boundaries and Suspense, server state (a shared query cache, optimistic updates with rollback, cursor pagination), and React 19 actions and Server Components. Core exercises are real React 18 components graded in jsdom with Testing Library; the plain-JS hook-runtime and render models stay as extra practice, and React 19 APIs, Server Components and the Compiler are taught as concepts because the grader runs React 18. Absorbs the archived Client State & Data Fetching course.',
  modules: [hookRuntime, contextProviders, componentApis, renderPerformance, stateKinds, boundariesSuspense, serverState, react19, practiceLab],
}));
