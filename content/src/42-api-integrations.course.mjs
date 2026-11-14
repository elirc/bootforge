import clientDesign from './42-api-integrations/client-design.mjs';
import errorsRetries from './42-api-integrations/errors-retries.mjs';
import limitsPagination from './42-api-integrations/limits-pagination.mjs';
import webhooks from './42-api-integrations/webhooks.mjs';
import { outboundWebhooks } from './42-api-integrations/outbound-webhooks.mjs';
import mappingEnvironments from './42-api-integrations/mapping-environments.mjs';
import llmFeatures from './42-api-integrations/llm-features.mjs';
import practiceLab from './42-api-integrations/practice-lab.mjs';
import { applyCoreShape } from './42-api-integrations/core-shape.mjs';

export default applyCoreShape({
  id: 'api-integrations',
  order: 42,
  track: 'backend',
  title: 'Third-Party & LLM APIs',
  description:
    'Integrate with other people\'s APIs from the consumer side, and add model-powered features safely: clients around an injectable transport, API keys and cached OAuth tokens, failures classified by outcome before any retry, outbound idempotency keys, rate limits shared across processes, cursor and Link-header pagination, webhooks received (HMAC over the raw body, replay windows) and sent to customer URLs without SSRF, external DTOs mapped at the edge, sandbox and production kept apart, and LLM features in CRUD apps: streamed replies, validated structured output, timeouts, retries and cost caps, and prompt-injection boundaries. No network is used: providers, models, transports, clocks and timers are deterministic fakes, while HMAC runs for real with node:crypto.',
  modules: [
    clientDesign,
    errorsRetries,
    limitsPagination,
    { ...webhooks, title: 'Webhooks: Receiving and Sending', lessons: [...webhooks.lessons, outboundWebhooks] },
    mappingEnvironments,
    llmFeatures,
    practiceLab,
  ],
});
