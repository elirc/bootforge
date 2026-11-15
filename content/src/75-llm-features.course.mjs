import callingModels from './75-llm-features/calling-models.mjs';
import structuredOutput from './75-llm-features/structured-output.mjs';
import trustBoundaries from './75-llm-features/trust-boundaries.mjs';
import retrieval from './75-llm-features/retrieval.mjs';
import costLatency from './75-llm-features/cost-latency.mjs';
import evaluating from './75-llm-features/evaluating.mjs';
import practiceLab from './75-llm-features/practice-lab.mjs';
import { tagByDoing } from './75-llm-features/_local.mjs';

export default {
  id: 'llm-features',
  order: 75,
  track: 'backend',
  title: 'Shipping LLM Features in a CRUD App',
  description:
    'Build AI features into a product (this is not about coding assistants; course 71 covers those): call a model from your backend with timeouts, retries, backoff and idempotency keys; stream tokens to the UI over Server-Sent Events; get structured output you validate, repair once or reject; keep prompt injection contained with tool allowlists, session-derived identity, output encoding and PII redaction; retrieve per-tenant context with cited sources; control cost and latency with token budgets, caching, per-user limits and fallbacks; and evaluate changes with golden sets, calibrated LLM judges and feedback. Provider-agnostic: the course names the common vocabulary (chat messages with roles, tool calling, JSON mode and structured outputs, SSE stream events, embeddings) but depends on no SDK. Every model call goes to a deterministic fake client the tests inject, with no network; embeddings are small given vectors; hashing uses real node:crypto and the text-to-filter exercise runs real in-memory SQLite.',
  modules: [callingModels, structuredOutput, trustBoundaries, retrieval, costLatency, evaluating, practiceLab].map(tagByDoing),
};
