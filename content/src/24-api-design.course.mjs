import resourceModeling from './24-api-design/resource-modeling.mjs';
import paginationFiltering from './24-api-design/pagination-filtering.mjs';
import validationContracts from './24-api-design/validation-contracts.mjs';
import errorContracts from './24-api-design/error-contracts.mjs';
import evolutionRobustness from './24-api-design/evolution-robustness.mjs';
import practiceLab from './24-api-design/practice-lab.mjs';

export default {
  id: 'api-design',
  strict: true,
  order: 24,
  title: 'API Design & Data Contracts',
  description:
    'Design APIs clients can trust: resource modeling and routing, offset and cursor pagination, schema validation and DTO mapping, consistent error contracts, and the robustness patterns — versioning, idempotency keys, ETags, rate limiting — that keep them working under change and failure.',
  modules: [
    resourceModeling,
    paginationFiltering,
    validationContracts,
    errorContracts,
    evolutionRobustness,
    practiceLab,
  ],
};
