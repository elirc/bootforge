import { module_ } from './_lib.mjs';
import elementsAndJsx from './12-react-fundamentals/elements-and-jsx.mjs';
import componentsAndProps from './12-react-fundamentals/components-and-props.mjs';
import compositionAndChildren from './12-react-fundamentals/composition-and-children.mjs';
import conditionalRendering from './12-react-fundamentals/conditional-rendering.mjs';
import renderingLists from './12-react-fundamentals/rendering-lists.mjs';
import stateThinking from './12-react-fundamentals/state-thinking.mjs';
import eventsAndUpdates from './12-react-fundamentals/events-and-updates.mjs';
import controlledFormsLogic from './12-react-fundamentals/controlled-forms-logic.mjs';

export default {
  id: 'react-fundamentals',
  order: 12,
  title: 'React Fundamentals',
  description:
    'Thinking in components: element trees as plain data, pure components and props, composition, lists and keys, minimal state, immutable updates, and controlled-form logic.',
  modules: [
    module_('components', 'Components', [
      elementsAndJsx,
      componentsAndProps,
      compositionAndChildren,
      conditionalRendering,
    ]),
    module_('lists-and-state-concepts', 'Lists & State Concepts', [
      renderingLists,
      stateThinking,
      eventsAndUpdates,
      controlledFormsLogic,
    ]),
  ],
};
