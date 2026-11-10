import { module_ } from './_lib.mjs';
import { applyMeta } from './13-react-state/_meta.mjs';
import warmupBridge from './13-react-state/warmup-bridge.mjs';
import usestateSemantics from './13-react-state/usestate-semantics.mjs';
import immutableUpdates from './13-react-state/immutable-updates.mjs';
import reducers from './13-react-state/reducers.mjs';
import derivedState from './13-react-state/derived-state.mjs';
import effectsThinking from './13-react-state/effects-thinking.mjs';
import cleanupLifecycle from './13-react-state/cleanup-and-lifecycle.mjs';
import fetchLifecycle from './13-react-state/fetch-lifecycle.mjs';
import liftingState from './13-react-state/lifting-state.mjs';
import systemsView from './13-react-state/systems-view.mjs';
import practiceLab from './13-react-state/practice-lab.mjs';
import components from './13-react-state/components.mjs';

/** Appends each lesson's real-component exercises (components.mjs) after its existing ones. */
function withComponents(spec) {
  const used = new Set();
  const modules = spec.modules.map((m) => ({
    ...m,
    lessons: m.lessons.map((l) => {
      const extra = components[l.id];
      if (!extra) return l;
      used.add(l.id);
      for (const ex of extra) if (l.exercises.some((e) => e.id === ex.id)) throw new Error(`components.mjs: duplicate slug ${l.id}/${ex.id}`);
      return { ...l, exercises: [...l.exercises, ...extra] };
    }),
  }));
  for (const id of Object.keys(components)) if (!used.has(id)) throw new Error(`components.mjs: unknown lesson ${id}`);
  return { ...spec, modules };
}

const course = withComponents({
  id: 'react-state',
  order: 13,
  title: 'React State & Effects',
  description:
    'How state updates really work — immutable updates, reducers, derived data, effects with cleanup, fetch lifecycles, and lifting state for one-way data flow.',
  modules: [
    module_('state-mechanics', 'State Mechanics', [
      warmupBridge,
      usestateSemantics,
      immutableUpdates,
      reducers,
      derivedState,
    ]),
    module_('effects-and-data', 'Effects & Data', [
      effectsThinking,
      cleanupLifecycle,
      fetchLifecycle,
      liftingState,
      systemsView,
    ]),
    practiceLab,
  ],
});

// Concept-skill tags (cross-course review threads) and designated review alternates.
// Every difficulty-3 challenge has exactly one alternate in its own lesson.
export default applyMeta(course, {
  skills: {
    'usestate-semantics': {
      closures: ['quiz-double-set', 'quiz-stale-interval', 'quiz-not-immediate', 'output-stale-closure-sim', 'updater-append-factory', 'updater-cap-factory'],
      immutability: ['quiz-replace-not-merge', 'updater-append-factory', 'merge-patch', 'set-field', 'updater-mark-seen', 'updater-push-recent'],
      reducers: ['resolve-update', 'apply-updaters', 'simulate-batch-challenge'],
    },
    'immutable-updates': {
      immutability: [
        'quiz-why-new-ref', 'quiz-mutators', 'output-shallow-spread', 'add-item', 'prepend-item', 'remove-by-id', 'update-by-id',
        'toggle-done', 'update-nested', 'remove-key', 'insert-at', 'replace-at', 'move-item', 'toggle-tag', 'increment-qty',
        'sorted-view', 'add-unique', 'mark-all-done', 'clear-done', 'increment-matching', 'rename-project', 'keep-last-n',
        'reversed-view', 'merge-server-items', 'spot-the-mutation', 'quiz-memo-skip', 'immutable-challenge',
      ],
      'data-transformation': ['merge-server-items', 'increment-matching'],
      reducers: ['spot-the-mutation'],
    },
    reducers: {
      reducers: [
        'quiz-reducer-signature', 'quiz-unknown-action', 'output-dispatch-trace', 'cart-add', 'cart-full', 'wizard-reducer',
        'init-state', 'quiz-mutate-return-state', 'fix-broken-reducer', 'run-actions', 'counter-reducer', 'modal-reducer',
        'tabs-reducer', 'quiz-action-shape', 'output-reducer-identity', 'quiz-when-usereducer', 'undo-challenge',
      ],
      immutability: ['cart-add', 'cart-full', 'fix-broken-reducer', 'quiz-mutate-return-state', 'undo-challenge'],
    },
    'derived-state': {
      'data-transformation': [
        'select-cart-total', 'select-overdue', 'select-group-by-status', 'select-totals-by-cat', 'select-cheapest-in-stock',
        'select-week-max', 'select-breadcrumbs', 'select-completion', 'visible-todos', 'sorted-filtered-view', 'derived-challenge',
      ],
      memoization: ['quiz-usememo-is-cache', 'memoize-last', 'quiz-memo-defeated'],
      pagination: ['derived-challenge'],
    },
    'cleanup-and-lifecycle': {
      'event-driven': ['make-bus', 'effect-subscribe-pair', 'leak-detector', 'output-three-rooms', 'subscribe-many', 'effect-manager-challenge'],
      closures: ['quiz-cleanup-closure', 'interval-effect', 'debounced-effect', 'effect-manager-challenge'],
      'async-control-flow': ['quiz-cleanup-fetch', 'quiz-async-effect'],
    },
    'fetch-lifecycle': {
      reducers: ['output-fetch-trace', 'fetch-request', 'fetch-retry', 'fetch-success', 'fetch-failure', 'fetch-reset', 'fetch-unknown', 'keep-previous-data'],
      'discriminated-unions': ['quiz-union-vs-booleans', 'fetch-success', 'render-status', 'can-fetch', 'data-or-default', 'keep-previous-data'],
      'async-control-flow': ['quiz-race-fix', 'async-load-success', 'latest-guard', 'race-challenge', 'with-timeout', 'quiz-effect-cleanup-ignore'],
      caching: ['dedupe-key'],
    },
    'lifting-state': {
      'react-rendering': [
        'output-callback-up', 'labeled-counter-el', 'badge-component', 'list-view', 'user-card-conditional', 'layout-slots',
        'quiz-keys', 'todo-item-callback', 'find-first-by-type', 'stepper-component', 'temperature-pair', 'find-element',
        'filterable-list-challenge',
      ],
      recursion: ['find-first-by-type', 'find-element'],
      reducers: ['filterable-list-challenge'],
    },
  },
  reviews: {
    'usestate-semantics': { 'apply-updaters': 'simulate-batch-challenge' },
    'immutable-updates': { 'rename-project': 'immutable-challenge' },
    reducers: { 'run-actions': 'undo-challenge' },
    'derived-state': { 'sorted-filtered-view': 'derived-challenge' },
    'effects-thinking': { 'should-run-effect': 'effects-challenge-scheduler' },
    'cleanup-and-lifecycle': { 'leak-detector': 'effect-manager-challenge' },
    'fetch-lifecycle': { 'latest-guard': 'race-challenge' },
    'systems-view': { 'plan-fetches': 'client-timeline-challenge' },
    'lifting-state': { 'temperature-pair': 'filterable-list-challenge', 'fix-presence-effect': 'review-component-refactor' },
  },
});
