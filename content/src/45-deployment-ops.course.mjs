import configEnvironments from './45-deployment-ops/config-environments.mjs';
import containers from './45-deployment-ops/containers.mjs';
import ciPipelines from './45-deployment-ops/ci-pipelines.mjs';
import healthDeploys from './45-deployment-ops/health-deploys.mjs';
import flagsOps from './45-deployment-ops/flags-ops.mjs';
import practiceLab from './45-deployment-ops/practice-lab.mjs';

export default {
  id: 'deployment-ops',
  order: 45,
  strict: true,
  track: 'tooling',
  title: 'Deployment & Operations',
  description:
    'Ship code safely and keep it running: twelve-factor config and layered loaders, build-once artifacts with content digests and promotion, Dockerfile layers and build caching, CI pipelines as dependency graphs, health and readiness checks, rolling, blue-green, and canary deploys, feature flags with hash-based percentage rollouts, and log-driven incident response. Everything is an honest plain-JS simulation with fake clocks: config loaders read plain objects, Dockerfiles are parsed as text with a modeled layer cache, and pipelines, load balancers, and deploys are in-memory models. No real Docker, network, or file system is used.',
  modules: [configEnvironments, containers, ciPipelines, healthDeploys, flagsOps, practiceLab],
};
