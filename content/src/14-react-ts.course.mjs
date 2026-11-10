import { module_, lesson } from './_lib.mjs';
import { applyMeta } from './14-react-ts/_meta.mjs';
import warmupBridge from './14-react-ts/warmup-bridge.mjs';
import typingProps from './14-react-ts/typing-props.mjs';
import childrenComposition from './14-react-ts/children-composition.mjs';
import eventsHandlers from './14-react-ts/events-handlers.mjs';
import genericComponents from './14-react-ts/generic-components.mjs';
import typedHooksLogic from './14-react-ts/typed-hooks-logic.mjs';
import typedReducers from './14-react-ts/typed-reducers.mjs';
import apiDataTypes from './14-react-ts/api-data-types.mjs';
import formsTyped from './14-react-ts/forms-typed.mjs';
import systemsView from './14-react-ts/systems-view.mjs';
import practiceLab from './14-react-ts/practice-lab.mjs';
import { checked } from './14-react-ts/checked.mjs';

// Appends the compiler-graded exercises (checked.mjs) to the end of each lesson; lesson() rechecks slugs.
const withChecked = (l) => (checked[l.id] ? lesson(l.id, l.title, l.explanation, [...l.exercises, ...checked[l.id]]) : l);

const course = {
  id: 'react-ts',
  order: 14,
  title: 'React with TypeScript',
  description:
    'Typed components, hooks, and API data: prop interfaces and unions, generic components, discriminated-union reducers, DTO mappers, and fully typed forms.',
  modules: [
    module_('typed-components', 'Typed Components', [
      withChecked(warmupBridge),
      withChecked(typingProps),
      withChecked(childrenComposition),
      withChecked(eventsHandlers),
      withChecked(genericComponents),
    ]),
    module_('typed-logic', 'Typed Logic', [
      withChecked(typedHooksLogic),
      withChecked(typedReducers),
      withChecked(apiDataTypes),
      withChecked(formsTyped),
      withChecked(systemsView),
    ]),
    practiceLab,
  ],
};

for (const id of Object.keys(checked))
  if (!course.modules.some((m) => m.lessons.some((l) => l.id === id))) throw new Error(`checked.mjs: unknown lesson ${id}`);

// Concept-skill tags (cross-course review threads) and designated review alternates.
// Every difficulty-3 challenge has exactly one alternate in its own lesson.
export default applyMeta(course, {
  skills: {
    'typing-props': {
      'react-rendering': [
        'button-kind', 'badge-optional-tone', 'price-tag', 'toggle-pill', 'progress-clamped', 'link-external', 'chip-count',
        'stock-label', 'rating-stars', 'icon-button-aria', 'truncated-text', 'money-union', 'alert-challenge',
      ],
      'discriminated-unions': ['money-union'],
    },
    'children-and-composition': {
      'react-rendering': [
        'output-passthrough', 'card-with-children', 'panel-slots', 'list-render-prop', 'toolbar-separator', 'figure-slots',
        'definition-list', 'breadcrumbs-elements', 'media-object', 'empty-state', 'stack-spacing', 'wrap-each',
        'count-text-children', 'tabs-challenge',
      ],
      generics: ['quiz-render-prop-generic', 'list-render-prop'],
      'higher-order-functions': ['wrap-each'],
      'type-narrowing': ['count-text-children'],
    },
    'events-and-handlers': {
      'higher-order-functions': [
        'quiz-call-vs-pass', 'output-handler-adapter', 'compose-handlers', 'on-enter', 'field-handler-factory',
        'handler-with-payload', 'checkbox-adapter', 'once-handler', 'guard-handler', 'search-box-challenge',
      ],
      closures: ['field-handler-factory', 'handler-with-payload', 'once-handler'],
      'react-rendering': ['search-box-challenge'],
    },
    'generic-components': {
      generics: [
        'quiz-accessor-why', 'quiz-erasure', 'output-coldef', 'select-generic', 'key-by', 'first-match-generic',
        'partition-generic', 'unique-by', 'sort-by-accessor', 'group-by-accessor', 'max-by-accessor', 'sum-count-by',
        'pluck-column', 'chunk-rows', 'quiz-two-type-params', 'quiz-generic-constraint', 'table-challenge',
      ],
      'data-transformation': ['key-by', 'partition-generic', 'unique-by', 'group-by-accessor', 'sum-count-by'],
      'react-rendering': ['table-challenge'],
    },
    'typed-hooks-logic': {
      pagination: ['page-info', 'paginate-slice', 'showing-text', 'visible-page-numbers', 'pagination-logic-challenge'],
      closures: ['make-counter-logic', 'make-toggle-logic', 'make-list-logic', 'pagination-logic-challenge'],
      immutability: ['selection-logic', 'make-list-logic'],
    },
    'typed-reducers': {
      reducers: [
        'output-union-trace', 'todo-reducer-core', 'form-reducer-union', 'fetch-reducer-ts', 'filters-reducer',
        'notifications-reducer', 'quiz-action-constraint', 'squash-history', 'with-history-challenge',
      ],
      'discriminated-unions': [
        'quiz-narrowing', 'quiz-never-trick', 'output-union-trace', 'todo-reducer-core', 'creator-add', 'creator-toggle',
        'form-reducer-union', 'fetch-reducer-ts', 'filters-reducer', 'output-as-const', 'quiz-payload-shape',
        'notifications-reducer', 'creator-with-meta', 'quiz-union-vs-enum',
      ],
      generics: ['with-history-challenge'],
      immutability: ['squash-history'],
    },
    'api-data-types': {
      'data-transformation': [
        'user-dto-mapper', 'normalize-list', 'denormalize-list', 'product-dto-mapper', 'order-dto-mapper',
        'comment-dto-mapper', 'select-by-ids', 'api-payload-challenge',
      ],
      immutability: ['upsert-entity', 'remove-entity', 'merge-pages'],
      generics: ['page-helpers'],
      pagination: ['page-helpers', 'merge-pages', 'has-next-page'],
      'type-narrowing': ['output-mapper-boundary', 'quiz-unknown-boundary'],
    },
    'forms-typed': {
      'crud-validation': [
        'output-validator-run', 'validator-required', 'validator-minlength', 'validator-email', 'validator-range',
        'validate-all', 'visible-errors', 'validator-maxlength', 'validator-matches', 'first-error-field', 'registration-challenge',
      ],
      immutability: ['set-field-value', 'touch-field', 'mark-all-touched'],
      reducers: ['form-reducer', 'output-submit-flow'],
      'discriminated-unions': ['registration-challenge'],
    },
  },
  reviews: {
    'typing-props': { 'avatar-size-map': 'alert-challenge' },
    'children-and-composition': { 'panel-slots': 'tabs-challenge' },
    'events-and-handlers': { 'guard-handler': 'search-box-challenge' },
    'generic-components': { 'select-generic': 'table-challenge' },
    'typed-hooks-logic': { 'page-info': 'pagination-logic-challenge' },
    'typed-reducers': { 'squash-history': 'with-history-challenge' },
    'api-data-types': { 'normalize-list': 'api-payload-challenge' },
    'forms-typed': { 'validate-all': 'registration-challenge' },
    'systems-view': { 'decide-attempt': 'retry-client-challenge' },
  },
});
