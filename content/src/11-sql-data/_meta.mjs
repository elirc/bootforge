// Concept-skill tags and review alternates for the sql-data course.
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
  'select-basics': {
    pagination: ['quiz-limit-offset', 'limit-offset-page', 'param-limit', 'challenge-newest-page'],
    'injection-defense': ['param-country', 'param-min-age', 'param-limit', 'challenge-newest-page'],
  },
  'filtering-and-functions': {
    'sql-aggregation': ['quiz-aggregates-null', 'count-all', 'count-filtered', 'count-star-vs-column', 'sum-stock', 'avg-rounded', 'min-max', 'challenge-stock-report'],
    'injection-defense': ['param-like-contains', 'param-price-band'],
  },
  grouping: {
    'sql-aggregation': ['quiz-where-vs-having', 'quiz-group-shape', 'quiz-select-list-rule', 'count-per-status', 'sum-per-customer', 'avg-per-customer', 'count-ordered-by-count', 'min-max-per-customer', 'where-then-group', 'having-count', 'having-sum', 'group-two-columns', 'count-distinct', 'group-by-month', 'month-revenue', 'order-groups-by-agg', 'where-group-having', 'param-status-counts', 'param-having-threshold', 'challenge-top-spender'],
  },
  joins: {
    'sql-joins': ['quiz-inner-vs-left', 'quiz-on-clause', 'quiz-left-join-where-trap', 'inner-join-basic', 'join-aliases', 'join-filter-published', 'join-where-author', 'left-join-all-users', 'users-without-posts', 'posts-per-user', 'three-table-join', 'comments-per-post', 'self-commenters', 'commenters-of-post-1', 'comments-written-per-user', 'published-per-user-on-clause', 'drafts-with-author', 'prolific-authors', 'param-posts-by-author', 'challenge-most-commented'],
    'sql-aggregation': ['posts-per-user', 'comments-per-post', 'comments-written-per-user', 'prolific-authors', 'challenge-most-commented'],
  },
  'insert-update-delete': {
    'injection-defense': ['insert-basic', 'update-param-shift'],
    idempotency: ['challenge-complete-task'],
  },
  'schema-design': {
    'schema-design': ['quiz-integer-pk', 'quiz-default-vs-null', 'quiz-type-affinity', 'create-notes', 'create-typed-table', 'not-null-name', 'unique-email', 'default-status', 'default-zero', 'check-nonnegative', 'check-enum', 'fk-basic', 'composite-unique', 'text-primary-key', 'not-null-plus-default', 'challenge-blog-schema'],
  },
  'constraints-and-integrity': {
    'schema-design': ['quiz-fk-pragma', 'quiz-violation-effect', 'quiz-unique-vs-pk', 'quiz-cascade', 'unique-username-fire', 'two-not-nulls', 'fk-insert-violation', 'fk-delete-restrict', 'fk-cascade-delete', 'fk-set-null', 'fk-update-violation', 'check-range', 'check-cross-column', 'composite-unique-votes', 'pk-duplicate', 'not-null-update-fire', 'check-update-fire', 'challenge-warehouse-schema'],
  },
  'query-building-js': {
    'injection-defense': ['quiz-injection-why', 'quiz-identifiers-not-params', 'quiz-like-user-wildcards', 'make-placeholders', 'build-conditions', 'build-where', 'build-in', 'escape-like', 'build-search', 'safe-order-by', 'is-safe-identifier', 'quote-ident', 'build-insert', 'build-update', 'challenge-build-task-query'],
    pagination: ['build-limit-offset', 'page-meta', 'challenge-build-task-query'],
    'crud-validation': ['pick-allowed', 'parse-sort'],
    'schema-design': ['review-schema-change'],
    'sql-transactions': ['review-schema-change'],
  },
};

// 'lessonId/alternateSlug' → 'lessonId/difficulty3Slug' (the alternate gets reviewOf)
export const reviews = {
  'select-basics/limit-offset-page': 'select-basics/challenge-newest-page',
  'filtering-and-functions/count-filtered': 'filtering-and-functions/challenge-stock-report',
  'grouping/order-groups-by-agg': 'grouping/challenge-top-spender',
  'joins/comments-per-post': 'joins/challenge-most-commented',
  'insert-update-delete/update-returning': 'insert-update-delete/challenge-complete-task',
  'schema-design/fk-basic': 'schema-design/challenge-blog-schema',
  'constraints-and-integrity/fk-cascade-delete': 'constraints-and-integrity/challenge-warehouse-schema',
  'query-building-js/build-where': 'query-building-js/challenge-build-task-query',
  'constraints-and-integrity/challenge-warehouse-schema': 'query-building-js/review-schema-change',
};
