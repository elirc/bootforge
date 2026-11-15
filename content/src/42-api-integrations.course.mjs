import clientDesign from './42-api-integrations/client-design.mjs';
import errorsRetries from './42-api-integrations/errors-retries.mjs';
import limitsPagination from './42-api-integrations/limits-pagination.mjs';
import webhooks from './42-api-integrations/webhooks.mjs';
import mappingEnvironments from './42-api-integrations/mapping-environments.mjs';
import practiceLab from './42-api-integrations/practice-lab.mjs';

export default {
  id: 'api-integrations',
  order: 42,
  strict: true,
  track: 'backend',
  title: 'Third-Party API Integration',
  description:
    'Integrate with other people\'s APIs from the consumer side: design clients around an injectable transport, send API keys and cache OAuth tokens, classify provider failures, add timeouts, retries and idempotency keys, honor 429 and Retry-After, page through cursor and Link-header APIs, verify webhook signatures with HMAC and block replays, map external DTOs into your own domain, and keep sandbox and production apart. No network is used: providers, transports, clocks and timers are deterministic plain-JS fakes, while HMAC runs for real with node:crypto.',
  modules: [clientDesign, errorsRetries, limitsPagination, webhooks, mappingEnvironments, practiceLab],
};
