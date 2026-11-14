import resourceModeling from './24-api-design/resource-modeling.mjs';
import paginationFiltering from './24-api-design/pagination-filtering.mjs';
import validationContracts from './24-api-design/validation-contracts.mjs';
import errorContracts from './24-api-design/error-contracts.mjs';
import evolutionRobustness from './24-api-design/evolution-robustness.mjs';
import practiceLab from './24-api-design/practice-lab.mjs';
import { openapiTypesLesson } from './24-api-design/openapi-types.mjs';
import { applyCoreShape } from './24-api-design/core-shape.mjs';

// Wave 15 (c12): the contract angle only. Mechanisms owned elsewhere (status codes, the envelope, validation,
// cursor pagination, ETags and idempotency keys, DTO mapping) open each lesson as a retrieval; the lessons then
// decide the ambiguous cases against the house conventions. Contract-first types from OpenAPI are new.
const [schemaValidation, ...restOfValidation] = validationContracts.lessons;

export default applyCoreShape({
  id: 'api-design',
  order: 24,
  title: 'API Design & Data Contracts',
  description:
    'Design the contract clients code against: resource paths and query parameters, list responses and opaque cursors, one schema per payload and contract-first TypeScript types from OpenAPI, house status and error-code conventions for the ambiguous cases, and how to evolve, retry and rate-limit an API without breaking its clients.',
  modules: [
    resourceModeling,
    paginationFiltering,
    { ...validationContracts, lessons: [schemaValidation, openapiTypesLesson, ...restOfValidation] },
    errorContracts,
    evolutionRobustness,
    practiceLab,
  ],
});
