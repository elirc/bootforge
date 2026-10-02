import { module_ } from './_lib.mjs';
import usestateSemantics from './13-react-state/usestate-semantics.mjs';
import immutableUpdates from './13-react-state/immutable-updates.mjs';
import reducers from './13-react-state/reducers.mjs';
import derivedState from './13-react-state/derived-state.mjs';
import effectsThinking from './13-react-state/effects-thinking.mjs';
import cleanupLifecycle from './13-react-state/cleanup-and-lifecycle.mjs';
import fetchLifecycle from './13-react-state/fetch-lifecycle.mjs';
import liftingState from './13-react-state/lifting-state.mjs';

export default {
  id: 'react-state',
  order: 13,
  title: 'React State & Effects',
  description:
    'How state updates really work — immutable updates, reducers, derived data, effects with cleanup, fetch lifecycles, and lifting state for one-way data flow.',
  modules: [
    module_('state-mechanics', 'State Mechanics', [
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
    ]),
  ],
};
