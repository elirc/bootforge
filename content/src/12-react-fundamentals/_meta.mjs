// Concept-skill tags and review alternates for the react-fundamentals course.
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
  'elements-and-jsx': {
    'react-rendering': ['quiz-jsx-compiles', 'implement-h', 'make-badge', 'make-card', 'make-labeled-input', 'make-button', 'classed-element', 'make-pair-list', 'compile-nav', 'compile-mixed-children', 'compile-computed', 'challenge-h-flat'],
  },
  'components-and-props': {
    'react-rendering': ['quiz-props-readonly', 'quiz-purity', 'badge-component', 'badge-default-color', 'greeting-conditional', 'avatar-size', 'user-card-nested', 'link-button', 'progress-bar', 'dynamic-heading', 'pill-tone', 'challenge-member-row'],
  },
  'composition-and-children': {
    'react-rendering': ['quiz-children-prop', 'card-with-children', 'container', 'list-wraps-items', 'panel-slots', 'two-column', 'modal-three-slots', 'repeat-component', 'component-as-prop', 'challenge-page-composition'],
  },
  'conditional-rendering': {
    'react-rendering': ['quiz-zero-and', 'quiz-return-null', 'status-ternary', 'maybe-badge', 'logged-in-gate', 'loading-state', 'safe-count-line', 'visibility-gate', 'plural-label', 'empty-tag', 'challenge-notification-bell'],
  },
  'rendering-lists': {
    'react-rendering': ['quiz-index-key', 'quiz-key-rules', 'render-names', 'render-users', 'render-options', 'active-users-only', 'sorted-by-price', 'top-n', 'render-rows', 'render-tags', 'dedupe-tags', 'numbered-items', 'empty-state-list', 'nested-categories', 'checklist-classes', 'avatar-overflow', 'search-filter-render', 'settings-entries', 'two-columns-split', 'challenge-leaderboard'],
    'data-transformation': ['active-users-only', 'sorted-by-price', 'top-n', 'dedupe-tags', 'search-filter-render', 'challenge-leaderboard'],
  },
  'state-thinking': {
    'data-transformation': ['cart-total', 'cart-count', 'remaining-todos', 'filtered-todos', 'selected-item', 'page-slice', 'status-counts', 'search-items', 'order-summary', 'visible-sorted', 'challenge-view-model'],
    pagination: ['page-slice'],
  },
  'events-and-updates': {
    immutability: ['quiz-why-not-push', 'quiz-shallow-spread', 'add-todo', 'toggle-todo', 'remove-todo', 'rename-todo', 'clear-completed', 'toggle-all', 'update-field', 'add-to-cart', 'change-qty', 'move-up', 'mark-all-read', 'append-capped', 'merge-settings', 'dismiss-by-id', 'undoable-set', 'challenge-todos-reducer'],
    reducers: ['challenge-todos-reducer'],
  },
  'controlled-forms-logic': {
    immutability: ['update-field', 'toggle-checkbox', 'touch-field', 'update-nested-field', 'touch-all'],
    'crud-validation': ['quiz-errors-derived', 'required-error', 'email-error', 'min-length-error', 'match-error', 'password-error', 'validate-login', 'visible-errors', 'challenge-signup-logic'],
  },
};

// 'lessonId/alternateSlug' → 'lessonId/difficulty3Slug' (the alternate gets reviewOf)
export const reviews = {
  'elements-and-jsx/implement-h': 'elements-and-jsx/challenge-h-flat',
  'components-and-props/badge-default-color': 'components-and-props/challenge-member-row',
  'composition-and-children/panel-slots': 'composition-and-children/challenge-page-composition',
  'conditional-rendering/maybe-badge': 'conditional-rendering/challenge-notification-bell',
  'rendering-lists/top-n': 'rendering-lists/challenge-leaderboard',
  'state-thinking/filtered-todos': 'state-thinking/challenge-view-model',
  'events-and-updates/toggle-todo': 'events-and-updates/challenge-todos-reducer',
  'controlled-forms-logic/validate-login': 'controlled-forms-logic/challenge-signup-logic',
};
