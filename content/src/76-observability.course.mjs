import logging from './76-observability/logging.mjs';
import metrics from './76-observability/metrics.mjs';
import tracing from './76-observability/tracing.mjs';
import slos from './76-observability/slos.mjs';
import practiceLab from './76-observability/practice-lab.mjs';
import { tagByDoing } from './76-observability/_local.mjs';

export default {
  id: 'observability',
  order: 76,
  track: 'tooling',
  strict: true,
  title: 'Observability: Logs, Metrics, Traces and SLOs',
  description:
    'Make a CRUD backend explain itself in production: structured JSON logs with levels, child loggers, error serialization and redaction of secrets and personal data; request ids carried with AsyncLocalStorage; counters, gauges and histograms with reset-safe rates, nearest-rank percentiles, histogram quantiles and bounded label cardinality; W3C traceparent propagation, span trees, slowest paths, self time and head and tail sampling; and SLIs, SLOs, error budgets, multi-window burn-rate alerts and liveness and readiness endpoints in real Express. Vendor-neutral: the ideas map directly onto OpenTelemetry, Prometheus and any log platform, but every exercise runs locally with injected clocks and sinks.',
  modules: [logging, metrics, tracing, slos, practiceLab].map(tagByDoing),
};
