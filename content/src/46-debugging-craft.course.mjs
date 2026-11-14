import debuggingLoop from './46-debugging-craft/debugging-loop.mjs';
import errorsTraces from './46-debugging-craft/errors-traces.mjs';
import loggingBisection from './46-debugging-craft/logging-bisection.mjs';
import asyncBugs from './46-debugging-craft/async-bugs.mjs';
import perfReports from './46-debugging-craft/perf-reports.mjs';
import practiceLab from './46-debugging-craft/practice-lab.mjs';
import { incidentLesson, applyWave15 } from './46-debugging-craft/wave15.mjs';

export default applyWave15({
  id: 'debugging-craft',
  order: 46,
  track: 'tooling',
  title: 'Debugging Craft',
  description:
    'Debug on purpose instead of by guesswork: run the scientific debugging loop, shrink failures into minimal reproductions that become regression tests, read errors and stack traces back to their cause, log with structure and bisect to the first bad change, replay a real incident from JSON logs to rollback, track down async races, lost rejections and hangs, profile slow endpoints and leaks, and write bug reports others can act on. The core is ticket fixes and step-by-step debugging sessions where each wrong move shows its cost; traces, logs, heap summaries and profiles are plain deterministic data, so nothing depends on a real debugger or clock.',
  modules: [
    debuggingLoop,
    errorsTraces,
    { ...loggingBisection, lessons: [...loggingBisection.lessons, incidentLesson] },
    asyncBugs,
    perfReports,
    practiceLab,
  ],
});
