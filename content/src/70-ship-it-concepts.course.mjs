import gitModel from './70-ship-it-concepts/git-model.mjs';
import gitHistory from './70-ship-it-concepts/git-history.mjs';
import packagesDeps from './70-ship-it-concepts/packages-deps.mjs';
import configScripts from './70-ship-it-concepts/config-scripts.mjs';
import modulesQuality from './70-ship-it-concepts/modules-quality.mjs';
import containersCi from './70-ship-it-concepts/containers-ci.mjs';
import deploysOps from './70-ship-it-concepts/deploys-ops.mjs';

// Ship It: concepts (wave 15, c14). Replaces git-workflow (43), node-tooling (44) and deployment-ops (45), which
// are archived: their mental-model, quiz and spot items live on here (see _carry.mjs); the practice is the real
// `ship-it` project (/projects/ship-it), and every module ends with a pointer to its matching steps.
export default {
  id: 'ship-it-concepts',
  order: 70,
  track: 'tooling',
  title: 'Ship It: concepts',
  description:
    'The mental models behind shipping a Node service: git as snapshots and movable refs, merges, rebases, bisect and reviewable pull requests; package.json, semver judgement and lockfiles; npm scripts, strict config and build-once artifacts; module formats, lint in CI and workspaces; Dockerfile layers, well-behaved images and CI as a dependency graph; liveness and readiness, shutdown in a container, rolling, blue-green and canary deploys, feature flags, and incident logs. Short code items model one idea each; the real practice is the ship-it project.',
  modules: [gitModel, gitHistory, packagesDeps, configScripts, modulesQuality, containersCi, deploysOps],
};
