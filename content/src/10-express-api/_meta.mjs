// Concept-skill tags and review alternates for the express-api course.
// Kept in one table (instead of inline on ~180 exercise calls, many of them built
// by variants()) and applied to the assembled spec by applyMeta(), which throws on
// any unknown slug, more than two concept skills, or a difficulty-3 exercise that
// has no designated review alternate.

export function applyMeta(spec, { tags, reviews }) {
  const index = new Map();
  for (const m of spec.modules)
    for (const l of m.lessons)
      for (const ex of l.exercises) index.set(`${l.id}/${ex.id}`, { ex, full: `${spec.id}/${m.id}/${l.id}/${ex.id}` });
  const get = (key) => {
    const hit = index.get(key);
    if (!hit) throw new Error(`${spec.id} meta: unknown exercise ${key}`);
    return hit;
  };
  for (const [lessonId, bySkill] of Object.entries(tags))
    for (const [skill, slugs] of Object.entries(bySkill))
      for (const slug of slugs) {
        const { ex } = get(`${lessonId}/${slug}`);
        ex.skills = [...new Set([...(ex.skills ?? []), skill])];
        if (ex.skills.length > 2) throw new Error(`${spec.id} meta: ${lessonId}/${slug} has more than two concept skills`);
      }
  for (const [alt, target] of Object.entries(reviews)) {
    const a = get(alt);
    const t = get(target);
    if (a === t) throw new Error(`${spec.id} meta: ${alt} cannot review itself`);
    if (a.ex.reviewOf && a.ex.reviewOf !== t.full) throw new Error(`${spec.id} meta: ${alt} already reviews ${a.ex.reviewOf}`);
    a.ex.reviewOf = t.full;
  }
  const targets = new Set([...index.values()].map((v) => v.ex.reviewOf).filter(Boolean));
  for (const { ex, full } of index.values())
    if (ex.difficulty === 3 && !targets.has(full)) throw new Error(`${full}: difficulty-3 exercise has no review alternate`);
  return spec;
}

// lessonId → { conceptSkill: [slugs] } (an exercise may appear under at most two skills)
export const tags = {
  'warmup-bridge': {}, // tagged inline
  'handler-basics': {
    'http-semantics': ['quiz-default-status', 'handler-teapot', 'handler-not-found', 'handler-unauthorized', 'handler-rate-limited', 'handler-no-content', 'quiz-204-convention', 'handler-from-result'],
    'error-contracts': ['handler-teapot', 'handler-not-found', 'handler-unauthorized', 'handler-rate-limited', 'fix-missing-return', 'handler-from-result'],
    'crud-validation': ['handler-greet', 'fix-missing-return'],
    closures: ['make-static-handler', 'quiz-factory-vs-handler', 'output-closure-independence'],
    'higher-order-functions': ['make-static-handler'],
  },
  'route-params-and-query': {
    'crud-validation': ['quiz-param-type', 'get-square', 'limit-with-default', 'search-handler', 'todo-filter-handler', 'to-int-or', 'sort-whitelist', 'verbose-flag', 'parse-list-query', 'range-handler'],
    'error-contracts': ['get-square', 'range-handler'],
    closures: ['make-get-user', 'search-handler', 'paginated-list-handler'],
    'data-transformation': ['todo-filter-handler'],
    pagination: ['parse-list-query', 'paginated-list-handler'],
    'http-semantics': ['quiz-empty-result'],
  },
  'crud-handlers': {
    'http-semantics': ['quiz-create-status', 'quiz-delete-again', 'crud-get', 'crud-create', 'crud-remove', 'quiz-put-vs-patch-handler', 'crud-replace', 'crud-exists'],
    closures: ['quiz-why-factory', 'make-user-handlers'],
    'data-transformation': ['next-id', 'sort-ids-numerically', 'crud-get-fields'],
    'error-contracts': ['crud-get', 'crud-update', 'crud-create-conflict', 'crud-get-fields', 'make-user-handlers'],
    'crud-validation': ['crud-create', 'crud-update', 'crud-replace', 'crud-create-conflict'],
    immutability: ['sort-ids-numerically'],
  },
  'error-responses': {
    'error-contracts': ['quiz-code-style', 'quiz-500-message', 'quiz-error-name', 'status-for-error', 'to-http-error', 'send-validation-details', 'http-error-builder'],
    'error-handling': ['quiz-500-message', 'quiz-throw-unhandled', 'quiz-error-name', 'output-error-name', 'to-http-error', 'quiz-why-one-wrapper', 'output-catch-branch', 'make-error-fns', 'with-error-handling', 'throwing-handler', 'quiz-async-errors', 'get-or-throw-helper', 'wrap-all-handlers'],
    'http-semantics': ['status-for-error', 'is-client-fault'],
    'higher-order-functions': ['quiz-why-one-wrapper', 'with-error-handling', 'wrap-all-handlers'],
    'async-control-flow': ['quiz-async-errors'],
    'crud-validation': ['send-validation-details'],
  },
  'middleware-chain': {
    'higher-order-functions': ['quiz-mw-signature', 'make-logger-mw', 'compose-two-mw', 'run-chain'],
    closures: ['make-logger-mw', 'request-id-mw', 'block-methods-mw', 'deny-paths-mw', 'run-chain', 'rate-limiter-mw', 'daily-quota-mw'],
    'crud-validation': ['require-body-mw', 'require-json-mw', 'query-defaults-mw'],
    'http-semantics': ['block-methods-mw', 'require-json-mw', 'rate-limiter-mw', 'daily-quota-mw'],
    pagination: ['query-defaults-mw'],
  },
  'auth-middleware': {
    authorization: ['quiz-auth-then-role', 'require-role-mw', 'require-any-role-mw', 'can-access-resource', 'quiz-optional-auth-usecase', 'quiz-least-privilege', 'output-role-rank', 'has-at-least-role', 'require-verified-mw', 'ownership-guard-mw', 'protected-endpoint'],
    tokens: ['quiz-401-messages', 'quiz-token-in-query', 'token-of-request', 'make-auth-mw', 'public-session-view', 'optional-auth-mw', 'session-expired', 'mask-token', 'api-key-auth-mw', 'protected-endpoint'],
    'error-contracts': ['quiz-401-messages'],
    closures: ['make-auth-mw'],
    'higher-order-functions': ['require-role-mw'],
    'http-semantics': ['quiz-www-authenticate'],
  },
  routing: {
    'http-semantics': ['route-decision', 'allowed-methods'],
    'higher-order-functions': ['build-router', 'router-with-chain'],
  },
  'rest-integration': {
    pagination: ['quiz-pipeline-order', 'paginate-items', 'list-todos-handler'],
    immutability: ['quiz-sort-mutates', 'sort-todos', 'apply-list-query'],
    'data-transformation': ['filter-todos', 'sort-todos', 'list-todos-handler', 'output-pipeline-stages', 'apply-list-query'],
    'crud-validation': ['create-todo-handler', 'validate-todo-body', 'review-todo-update'],
    'error-contracts': ['create-todo-handler', 'toggle-todo-handler', 'get-todo-handler'],
    'http-semantics': ['remove-todo-handler'],
    authorization: ['todos-api-capstone', 'secured-stats-handler', 'review-todo-update'],
    tokens: ['todos-api-capstone', 'secured-stats-handler'],
  },
};

// 'lessonId/alternateSlug' → 'lessonId/difficulty3Slug' (the alternate gets reviewOf)
export const reviews = {
  'handler-basics/fix-missing-return': 'handler-basics/handler-from-result',
  'route-params-and-query/limit-with-default': 'route-params-and-query/paginated-list-handler',
  'crud-handlers/crud-create': 'crud-handlers/crud-create-conflict',
  'crud-handlers/crud-get': 'crud-handlers/crud-get-fields',
  'crud-handlers/crud-update': 'crud-handlers/make-user-handlers',
  'error-responses/to-http-error': 'error-responses/with-error-handling',
  'error-responses/throwing-handler': 'error-responses/wrap-all-handlers',
  'middleware-chain/require-body-mw': 'middleware-chain/compose-two-mw',
  'middleware-chain/compose-two-mw': 'middleware-chain/run-chain',
  'middleware-chain/daily-quota-mw': 'middleware-chain/rate-limiter-mw',
  'auth-middleware/can-access-resource': 'auth-middleware/ownership-guard-mw',
  'auth-middleware/make-auth-mw': 'auth-middleware/protected-endpoint',
  'routing/path-for-pattern': 'routing/match-route',
  'routing/allowed-methods': 'routing/route-decision',
  'routing/route-decision': 'routing/build-router',
  'routing/build-router': 'routing/router-with-chain',
  'routing/sort-routes-static-first': 'routing/patterns-overlap',
  'rest-integration/filter-todos': 'rest-integration/sort-todos',
  'rest-integration/sort-todos': 'rest-integration/apply-list-query',
  'rest-integration/paginate-items': 'rest-integration/list-todos-handler',
  'rest-integration/validate-todo-body': 'rest-integration/create-todo-handler',
  'rest-integration/secured-stats-handler': 'rest-integration/todos-api-capstone',
  'rest-integration/create-todo-handler': 'rest-integration/review-todo-update',
};
