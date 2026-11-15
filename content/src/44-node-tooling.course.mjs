import packages from './44-node-tooling/packages.mjs';
import dependencies from './44-node-tooling/dependencies.mjs';
import scriptsConfig from './44-node-tooling/scripts-config.mjs';
import moduleResolution from './44-node-tooling/module-resolution.mjs';
import qualityMonorepos from './44-node-tooling/quality-monorepos.mjs';
import practiceLab from './44-node-tooling/practice-lab.mjs';

export default {
  id: 'node-tooling',
  order: 44,
  strict: true,
  track: 'tooling',
  title: 'The Node Toolchain',
  description:
    'How the tools around your code work: package.json fields, semantic versioning (implement compare and range satisfies), dependency resolution and lockfiles, npm scripts and lifecycle hooks, dotenv-style config loading and validation, ESM vs CommonJS module resolution, linting with token-based rules, and monorepo workspaces. Registries, lockfiles, file systems, env files, and source tokens are small deterministic in-memory simulations in plain JS, modeled on how npm, Node, and ESLint behave, not the real tools.',
  modules: [packages, dependencies, scriptsConfig, moduleResolution, qualityMonorepos, practiceLab],
};
