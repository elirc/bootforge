import { applyMeta } from './15-fullstack-crud/_meta.mjs';
import warmupBridge from './15-fullstack-crud/warmup-bridge.mjs';
import apiPatterns from './15-fullstack-crud/api-patterns.mjs';
import dataLayer from './15-fullstack-crud/data-layer.mjs';
import integration from './15-fullstack-crud/integration.mjs';
import systemsView from './15-fullstack-crud/systems-view.mjs';
import practiceLab from './15-fullstack-crud/practice-lab.mjs';
import { withTickets } from './15-fullstack-crud/tickets.mjs';
import { withCore } from './15-fullstack-crud/core.mjs';
import { withReinforce } from './15-fullstack-crud/reinforce.mjs';
import cookieSessions from './15-fullstack-crud/cookie-sessions.mjs';
import envConfig from './15-fullstack-crud/env-config.mjs';

/** Inserts a lesson after (or before) the lesson with id `anchor`. */
const place = (lessons, anchor, lesson, after = true) => {
  const at = lessons.findIndex((l) => l.id === anchor);
  if (at < 0) throw new Error('place: no lesson ' + anchor);
  return [...lessons.slice(0, at + (after ? 1 : 0)), lesson, ...lessons.slice(at + (after ? 1 : 0))];
};

const course = {
  id: 'fullstack-crud',
  order: 15,
  title: 'Full-Stack CRUD Patterns',
  description:
    'The patterns every production CRUD app ships (pagination, filtering, signed tokens, cookie sessions and password hashes, caching and idempotency keys, repositories, SQL, transactions, migrations, validation, services, client and server config, and optimistic UI), each one practised here and then built for real in the task-api and task-web projects.',
  modules: [
    withReinforce(withCore(withTickets({ ...apiPatterns, lessons: place([warmupBridge, ...apiPatterns.lessons], 'auth-tokens', cookieSessions) }))),
    withReinforce(withCore(withTickets(dataLayer))),
    withReinforce(withCore(withTickets({ ...integration, lessons: [...place(integration.lessons, 'capstone-drills', envConfig, false), systemsView] }))),
    practiceLab,
  ],
};

// Concept-skill tags (cross-course review threads) and designated review alternates.
// Every difficulty-3 challenge has exactly one alternate in its own lesson.
export default applyMeta(course, {
  skills: {
    pagination: {
      pagination: [
        'quiz-clamp-why', 'quiz-cursor-vs-offset', 'clamp-limit', 'parse-pagination', 'paginate-rows', 'decode-cursor',
        'cursor-page', 'build-page-links', 'paginate-query-challenge',
      ],
      'crud-validation': ['to-positive-int', 'clamp-limit', 'parse-pagination', 'decode-cursor'],
    },
    'filtering-sorting': {
      'data-transformation': [
        'compare-rows', 'sort-rows', 'filter-eq', 'apply-filters', 'query-pipeline-challenge',
      ],
      'crud-validation': ['quiz-whitelist-why', 'parse-sort', 'validate-fields', 'parse-filter-triple'],
      immutability: ['sort-rows'],
      pagination: ['query-pipeline-challenge'],
    },
    'auth-tokens': {
      tokens: [
        'quiz-unsigned-token', 'parse-bearer', 'read-token', 'is-expired', 'make-token', 'require-auth', 'with-auth-middleware',
      ],
      hashing: ['quiz-salt', 'hash-password', 'verify-password'],
      authorization: ['require-auth', 'with-auth-middleware'],
    },
    'caching-idempotency': {
      caching: [
        'make-cache', 'get-or-compute', 'quiz-no-store-vs-no-cache', 'handle-conditional', 'cached-handler-challenge',
      ],
      'http-semantics': [
        'quiz-304', 'etag-for', 'handle-conditional', 'should-cache-status', 'not-modified-check',
        'quiz-no-store-vs-no-cache', 'cached-handler-challenge',
      ],
      memoization: ['get-or-compute'],
      idempotency: ['quiz-idempotency-key', 'idempotency-store'],
    },
    repositories: {
      'repository-pattern': [
        'quiz-copies-out', 'quiz-null-vs-throw', 'repo-read', 'repo-crud', 'repo-soft-delete', 'find-all-by', 'repo-audited-challenge',
      ],
      immutability: ['quiz-copies-out', 'replace-by-id', 'remove-by-id', 'apply-patch', 'repo-read'],
      'data-transformation': ['find-all-by', 'pluck-field'],
    },
    'sql-crud-integration': {
      'injection-defense': [
        'quiz-params-not-concat', 'sql-search-like', 'sql-insert-todo', 'sql-retitle',
      ],
      'sql-joins': ['sql-join-owner', 'sql-open-per-user', 'sql-keyset-page-challenge'],
      'sql-aggregation': ['sql-count-for-meta', 'sql-open-per-user', 'sql-group-by-done'],
      pagination: ['quiz-offset-formula', 'sql-list-page', 'sql-count-for-meta', 'sql-keyset-page-challenge'],
      'sql-subqueries': ['sql-users-with-done'],
    },
    'transactions-and-consistency': {
      'sql-transactions': [
        'quiz-rollback', 'transfer-tx', 'with-transaction', 'quiz-nested-begin', 'place-order-challenge',
      ],
      'data-integrity': ['quiz-optimistic-409', 'update-if-version', 'deduct-stock', 'place-order-challenge'],
      immutability: ['plan-transfer-pure', 'apply-ledger'],
    },
    'migrations-thinking': {
      'schema-migrations': [
        'quiz-expand-contract', 'quiz-edit-applied', 'pending-migrations', 'check-history', 'run-migrations',
        'make-migrator-challenge',
      ],
      'data-integrity': ['idempotent-seed'],
    },
    'validation-pipeline': {
      'crud-validation': [
        'quiz-field-keyed', 'output-collect-errors', 'check-required', 'check-type', 'check-range', 'validate-body', 'sanitize-body', 'clean-and-validate', 'quiz-sanitize-first', 'coerce-number-fields',
        'validation-middleware-challenge',
      ],
      'error-contracts': ['quiz-field-keyed', 'validate-body', 'validation-middleware-challenge'],
    },
    'service-layer': {
      'error-handling': [
        'quiz-result-vs-throw', 'result-ctors', 'result-from-nullable', 'combine-results',
      ],
      'error-contracts': ['status-for-error', 'result-to-response', 'service-handler-challenge'],
      'dependency-injection': ['quiz-di-idgen', 'todo-service-create-get', 'todo-service-complete'],
    },
    'optimistic-ui-sync': {
      reducers: ['apply-op-add', 'apply-op-update', 'apply-op-remove', 'project-state', 'optimistic-lifecycle', 'process-responses-challenge'],
      immutability: ['apply-op-add', 'apply-op-update', 'apply-op-remove', 'mark-failed-retry', 'process-responses-challenge'],
    },
    'capstone-drills': {
      'http-semantics': ['quiz-status-codes', 'respond-helpers', 'quiz-single-response'],
      'higher-order-functions': ['quiz-middleware-order'],
      authorization: ['flow-auth-validate-create', 'final-boss', 'list-mine-handler'],
      'crud-validation': ['flow-auth-validate-create'],
      'error-contracts': ['make-api-memory', 'make-api-sqlite'],
      closures: ['make-api-memory'],
      'injection-defense': ['make-api-sqlite', 'sql-todo-repo'],
      pagination: ['final-boss', 'list-mine-handler'],
    },
  },
  reviews: {
    pagination: { 'decode-cursor': 'cursor-page', 'paginate-rows': 'paginate-query-challenge' },
    'filtering-sorting': { 'apply-filters': 'query-pipeline-challenge' },
    'auth-tokens': { 'read-token': 'require-auth', 'parse-bearer': 'with-auth-middleware' },
    'caching-idempotency': { 'handle-conditional': 'cached-handler-challenge' },
    repositories: { 'repo-read': 'repo-soft-delete', 'repo-crud': 'repo-audited-challenge' },
    'sql-crud-integration': { 'sql-group-by-done': 'sql-open-per-user', 'sql-list-page': 'sql-keyset-page-challenge' },
    'transactions-and-consistency': { 'plan-transfer-pure': 'apply-ledger', 'transfer-tx': 'place-order-challenge' },
    'migrations-thinking': { 'run-migrations': 'make-migrator-challenge' },
    'validation-pipeline': { 'check-type': 'validate-body', 'clean-and-validate': 'validation-middleware-challenge' },
    'service-layer': { 'result-to-response': 'service-handler-challenge' },
    'optimistic-ui-sync': { 'mark-failed-retry': 'process-responses-challenge' },
    'systems-view': { 'cache-aside-log': 'stack-simulation-challenge' },
    'capstone-drills': {
      'final-boss': 'flow-auth-validate-create',
      'make-api-sqlite': 'make-api-memory',
      'sql-todo-repo': 'make-api-sqlite',
      'list-mine-handler': 'final-boss',
    },
  },
});
