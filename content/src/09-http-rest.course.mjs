import http from './09-http-rest/http.mjs';
import restAndUrls from './09-http-rest/rest-and-urls.mjs';
import warmup from './09-http-rest/warmup.mjs';
import systemsView from './09-http-rest/systems-view.mjs';
import practiceLab from './09-http-rest/practice-lab.mjs';
import { fetchLesson, browserRulesLesson } from './09-http-rest/client-and-browser.mjs';
import { openapiLesson } from './09-http-rest/openapi.mjs';
import { applyMeta } from './09-http-rest/_tags.mjs';
import { applyCoreShape } from './09-http-rest/explain-backs.mjs';

// Concept skills (CONTENT_GUIDE "Concept skills"): lesson path -> skill -> slugs.
const TAGS = {
  'http/requests-and-responses': {
    'http-semantics': [
      'quiz-request-parts', 'quiz-get-body', 'output-request-fields', 'has-body', 'is-json-request', 'is-write-request',
      'parse-request-line', 'parse-raw-request',
    ],
    immutability: ['with-header', 'with-body'],
    'data-transformation': ['normalize-headers', 'parse-raw-request'],
  },
  'http/methods-and-semantics': {
    'http-semantics': [
      'quiz-retry-post', 'quiz-put-vs-patch', 'quiz-safe-methods', 'quiz-delete-twice', 'quiz-get-mutation', 'output-idempotency-table',
      'scenario-fetch-profile', 'scenario-replace-doc', 'scenario-toggle-flag', 'scenario-new-order', 'scenario-remove-comment',
      'scenario-upsert-settings', 'scenario-trigger-export', 'is-idempotent', 'is-safe', 'can-have-body', 'needs-idempotency-key',
      'choose-method', 'describe-method', 'request-lint',
    ],
  },
  'http/status-codes': {
    'http-semantics': [
      'quiz-401-vs-403', 'quiz-301-vs-302', 'quiz-200-error-body', 'output-status-families', 'categorize-code', 'is-success',
      'is-client-error', 'should-retry', 'status-summary',
    ],
    'error-contracts': ['quiz-200-error-body'],
    'data-transformation': ['status-summary'],
  },
  'http/headers-and-content': {
    'http-semantics': [
      'quiz-ct-vs-accept', 'quiz-cache-directives', 'quiz-response-content-type', 'parse-content-type', 'accepts-json',
      'parse-cache-control', 'max-age-of', 'with-json-headers', 'negotiate-content',
    ],
    tokens: ['quiz-bearer-shape', 'quiz-auth-sensitivity', 'parse-auth-header', 'extract-bearer'],
    immutability: ['merge-headers'],
  },
  'rest-and-urls/urls-and-query-strings': {
    pagination: ['parse-pagination', 'build-list-url'],
    'crud-validation': ['is-valid-url', 'parse-pagination', 'parse-sort'],
  },
  'rest-and-urls/rest-resource-design': {
    'http-semantics': ['quiz-no-verbs', 'quiz-post-on-item', 'quiz-405', 'action-route', 'crud-routes'],
  },
  'rest-and-urls/json-apis': {
    'error-contracts': [
      'quiz-error-code-vs-message', 'make-error', 'err-not-found', 'err-validation', 'err-unauthorized', 'err-conflict', 'is-error-response',
    ],
    pagination: ['meta-for', 'paginated-response'],
    'data-transformation': ['pick-fields', 'user-to-public', 'users-to-public', 'redact-fields'],
    'crud-validation': ['safe-json-parse'],
    'error-handling': ['safe-json-parse'],
  },
  'rest-and-urls/request-validation': {
    'crud-validation': [
      'quiz-all-errors', 'quiz-why-server-validates', 'quiz-400-vs-422', 'parse-bool-param', 'validate-id-param', 'errors-by-field',
      'missing-fields', 'type-errors', 'too-long-fields', 'validate-enum', 'validate-range', 'clean-body', 'validate-new-todo',
      'validate-login', 'validate-new-user', 'validate-body-generic', 'process-registration',
    ],
    'error-contracts': ['errors-by-field', 'quiz-400-vs-422'],
  },
};

// Review alternates: alternate exercise -> the difficulty-3 challenge it stands in for.
const REVIEWS = {
  'http/requests-and-responses/parse-header-line': 'http/requests-and-responses/parse-raw-request',
  'http/methods-and-semantics/describe-method': 'http/methods-and-semantics/request-lint',
  'http/methods-and-semantics/needs-idempotency-key': 'http/methods-and-semantics/idempotency-key-layer',
  'http/status-codes/categorize-code': 'http/status-codes/status-summary',
  'http/headers-and-content/accepts-json': 'http/headers-and-content/negotiate-content',
  'rest-and-urls/urls-and-query-strings/merge-query': 'rest-and-urls/urls-and-query-strings/build-list-url',
  'rest-and-urls/rest-resource-design/is-item-route': 'rest-and-urls/rest-resource-design/is-conventional-route',
  'rest-and-urls/rest-resource-design/nested-route': 'rest-and-urls/rest-resource-design/parse-route-chain',
  'rest-and-urls/rest-resource-design/action-route': 'rest-and-urls/rest-resource-design/crud-routes',
  'rest-and-urls/json-apis/meta-for': 'rest-and-urls/json-apis/paginated-response',
  'rest-and-urls/request-validation/validate-new-todo': 'rest-and-urls/request-validation/validate-body-generic',
  'rest-and-urls/request-validation/validate-new-user': 'rest-and-urls/request-validation/process-registration',
};

export default applyCoreShape(applyMeta(
  {
    id: 'http-rest',
    order: 9,
    title: 'HTTP & REST',
    description:
      "Speak the web's protocol fluently: requests and responses, method semantics, status codes, headers, URLs, the REST conventions every JSON API is built on, reading an OpenAPI contract, and the client side: a fetch client, cookies, CORS and CSRF.",
    modules: [
      { ...http, lessons: [warmup, ...http.lessons] },
      { ...restAndUrls, lessons: [...restAndUrls.lessons, openapiLesson, systemsView] },
      { id: 'client-and-browser', title: 'The Client Side: fetch, Cookies & CORS', lessons: [fetchLesson, browserRulesLesson] },
      practiceLab,
    ],
  },
  TAGS,
  REVIEWS
));
