import typeLevel from './78-ts-advanced/type-level.mjs';
import apiSafety from './78-ts-advanced/api-safety.mjs';
import boundaries from './78-ts-advanced/boundaries.mjs';
import genericDesign from './78-ts-advanced/generic-design.mjs';
import practiceLab from './78-ts-advanced/practice-lab.mjs';
import { tagByDoing } from './78-ts-advanced/_local.mjs';

export default {
  id: 'ts-advanced',
  order: 78,
  track: 'js-depth',
  strict: true,
  title: 'Advanced TypeScript: Types That Catch Bugs',
  description:
    'Type-level TypeScript for application code, each idea paired with the runtime code that makes it honest: conditional types and infer, mapped types with key remapping, template literal types for typed routes, branded ids and money, exhaustive unions and state machines, type predicates, assertion functions and satisfies, schema parsers that infer their types, Result types, a typed event emitter, const type parameters and NoInfer, overloads and variance, and an immutable typed query builder. Every code exercise is type-checked in strict mode, and type-level checks (with @ts-expect-error for calls that must not compile) test the types themselves.',
  modules: [typeLevel, apiSafety, boundaries, genericDesign, practiceLab].map(tagByDoing),
};
