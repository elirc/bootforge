import generics from './07-ts-apps/generics.mjs';
import modeling from './07-ts-apps/modeling.mjs';
import warmup from './07-ts-apps/warmup.mjs';
import practiceLab from './07-ts-apps/practice-lab.mjs';
import systemsView from './07-ts-apps/systems-view.mjs';
import { applyMeta } from './07-ts-apps/_tags.mjs';

// Concept skills (CONTENT_GUIDE "Concept skills"): lesson path -> skill -> slugs.
const TAGS = {
  'generics/generic-functions': {
    generics: ['output-identity', 'identity', 'make-pair', 'first-or-null', 'zip', 'pluck', 'map-array', 'filter-array', 'partition-challenge'],
    'data-transformation': ['compact', 'chunk', 'count-occurrences', 'flatten-once', 'map-array', 'filter-array', 'partition-challenge'],
  },
  'generics/generic-constraints': {
    generics: ['quiz-k-extends-keyof', 'output-getprop', 'get-prop', 'set-prop', 'group-by-challenge'],
    immutability: ['set-prop', 'rename-key'],
    'data-transformation': ['sum-by', 'unique-by', 'sort-by', 'count-by', 'avg-by', 'where-equals', 'top-n', 'group-by-challenge'],
  },
  'generics/generic-data-structures': {
    closures: ['quiz-closure-privacy', 'create-stack', 'create-queue', 'create-registry', 'create-history', 'create-toggle', 'min-stack-challenge'],
    generics: ['quiz-explicit-type-arg', 'create-stack', 'create-pair', 'create-registry'],
  },
  'generics/built-in-utility-types': {
    immutability: ['quiz-readonly', 'quiz-shallow', 'fill-defaults', 'merge-all', 'freeze-copy'],
    'data-transformation': ['impl-pick', 'impl-omit', 'to-record', 'invert-record', 'record-from-items', 'map-values', 'project-rename-challenge'],
    generics: ['impl-pick', 'map-values'],
  },
  'modeling/discriminated-unions': {
    'discriminated-unions': [
      'quiz-discriminant', 'quiz-exhaustive', 'output-area-switch', 'area', 'perimeter', 'describe-shape', 'scale-shape',
      'api-message', 'unwrap-or', 'is-ok', 'event-label', 'payment-fee', 'notification-text', 'result-to-http', 'map-result',
      'summarize-results-challenge',
    ],
    'type-narrowing': ['quiz-narrowing', 'is-ok'],
  },
  'modeling/type-safe-state': {
    reducers: [
      'quiz-reducer-pure', 'output-reducer-run', 'counter-reducer', 'toggle-reducer', 'fetch-reducer', 'wizard-reducer', 'volume-reducer',
      'tabs-reducer', 'selection-reducer', 'stopwatch-reducer', 'run-machine', 'form-reducer-challenge',
    ],
    'discriminated-unions': ['fetch-reducer'],
    immutability: ['form-reducer-challenge'],
  },
  'modeling/runtime-validation': {
    'type-narrowing': [
      'quiz-guard-syntax', 'quiz-null-object', 'output-guard-flow', 'is-nonempty-string', 'is-string-array', 'is-user', 'is-product',
      'parse-user', 'parse-config-challenge',
    ],
    'higher-order-functions': ['is-array-of'],
    'crud-validation': ['parse-user', 'parse-int-strict', 'require-keys', 'check-field-types', 'clean-records', 'parse-port', 'parse-config-challenge'],
  },
  'modeling/api-types': {
    'data-transformation': ['keys-to-camel', 'keys-to-snake', 'to-user-dto', 'to-product-dto', 'map-rows', 'to-order-dto', 'deep-keys-to-camel-challenge'],
    recursion: ['deep-keys-to-camel-challenge'],
    pagination: ['list-response'],
    'crud-validation': ['build-patch'],
    'error-contracts': ['error-body'],
  },
};

// Review alternates: alternate exercise -> the difficulty-3 challenge it stands in for.
const REVIEWS = {
  'generics/generic-functions/filter-array': 'generics/generic-functions/partition-challenge',
  'generics/generic-constraints/count-by': 'generics/generic-constraints/group-by-challenge',
  'generics/generic-data-structures/create-stack': 'generics/generic-data-structures/min-stack-challenge',
  'generics/built-in-utility-types/impl-pick': 'generics/built-in-utility-types/project-rename-challenge',
  'modeling/discriminated-unions/map-result': 'modeling/discriminated-unions/summarize-results-challenge',
  'modeling/type-safe-state/wizard-reducer': 'modeling/type-safe-state/form-reducer-challenge',
  'modeling/runtime-validation/parse-user': 'modeling/runtime-validation/parse-config-challenge',
  'modeling/api-types/keys-to-camel': 'modeling/api-types/deep-keys-to-camel-challenge',
  'modeling/schema-first-types/user-schema': 'modeling/schema-first-types/object-schema-challenge',
};

export default applyMeta(
  {
    id: 'ts-apps',
    order: 7,
    title: 'TypeScript for Applications',
    description:
      'Generics, constraints, discriminated unions, type guards, schema-first types, and DTO mapping — the type techniques real codebases lean on every day, written by you and checked by the compiler.',
    modules: [{ ...generics, lessons: [warmup, ...generics.lessons] }, { ...modeling, lessons: [...modeling.lessons, systemsView] }, practiceLab],
  },
  TAGS,
  REVIEWS
);
