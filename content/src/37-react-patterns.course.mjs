import hookRuntime from './37-react-patterns/hook-runtime.mjs';
import contextProviders from './37-react-patterns/context-providers.mjs';
import componentApis from './37-react-patterns/component-apis.mjs';
import renderPerformance from './37-react-patterns/render-performance.mjs';
import boundariesSuspense from './37-react-patterns/boundaries-suspense.mjs';
import practiceLab from './37-react-patterns/practice-lab.mjs';

export default {
  id: 'react-patterns',
  order: 37,
  strict: true,
  track: 'frontend',
  title: 'Advanced React Patterns',
  description:
    'Go past the basics of components and state: build a hook runtime to see why the rules of hooks exist, write custom hooks, design context providers, compose compound components, support controlled and uncontrolled modes, reason about render performance with memo and referential equality, and model error boundaries and suspense-style loading. The grader has no React or DOM, so hooks, context, memo, boundaries, and suspense are honest plain-JS simulations that follow the same rules React does.',
  modules: [hookRuntime, contextProviders, componentApis, renderPerformance, boundariesSuspense, practiceLab],
};
