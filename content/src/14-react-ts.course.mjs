import { module_ } from './_lib.mjs';
import typingProps from './14-react-ts/typing-props.mjs';
import childrenComposition from './14-react-ts/children-composition.mjs';
import eventsHandlers from './14-react-ts/events-handlers.mjs';
import genericComponents from './14-react-ts/generic-components.mjs';
import typedHooksLogic from './14-react-ts/typed-hooks-logic.mjs';
import typedReducers from './14-react-ts/typed-reducers.mjs';
import apiDataTypes from './14-react-ts/api-data-types.mjs';
import formsTyped from './14-react-ts/forms-typed.mjs';

export default {
  id: 'react-ts',
  order: 14,
  title: 'React with TypeScript',
  description:
    'Typed components, hooks, and API data: prop interfaces and unions, generic components, discriminated-union reducers, DTO mappers, and fully typed forms.',
  modules: [
    module_('typed-components', 'Typed Components', [
      typingProps,
      childrenComposition,
      eventsHandlers,
      genericComponents,
    ]),
    module_('typed-logic', 'Typed Logic', [
      typedHooksLogic,
      typedReducers,
      apiDataTypes,
      formsTyped,
    ]),
  ],
};
