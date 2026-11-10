import typesAsDocs from './67-read-ts/types-as-docs.mjs';
import typedApps from './67-read-ts/typed-apps.mjs';
import typedCrud from './67-read-ts/typed-crud.mjs';
import typedCache from './67-read-ts/typed-cache.mjs';
import compilerErrors from './67-read-ts/compiler-errors.mjs';
import { module_ } from './_lib.mjs';

// "Fix the type error" lesson, appended after the existing lessons of the first module.
const typesAsDocsWithErrors = module_(typesAsDocs.id, typesAsDocs.title, [...typesAsDocs.lessons, compilerErrors]);

export default {
  id: 'read-ts',
  order: 67,
  track: 'code-reading',
  title: 'Reading TypeScript: Types, Lies & Typed Apps',
  description:
    'Read TypeScript codebases with the types as your map: discriminated unions, generics and utility types tell you what the code may do, while casts, non-null assertions, `any` and JSON tell you where it might be lying. Traces of the real (erased) runtime, long typed snippets, and bug hunts in typed services.',
  modules: [typesAsDocsWithErrors, typedCrud, typedCache, typedApps],
};
