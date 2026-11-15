import debuggingLoop from './46-debugging-craft/debugging-loop.mjs';
import errorsTraces from './46-debugging-craft/errors-traces.mjs';
import loggingBisection from './46-debugging-craft/logging-bisection.mjs';
import asyncBugs from './46-debugging-craft/async-bugs.mjs';
import perfReports from './46-debugging-craft/perf-reports.mjs';
import practiceLab from './46-debugging-craft/practice-lab.mjs';

export default {
  id: 'debugging-craft',
  order: 46,
  strict: true,
  track: 'tooling',
  title: 'Debugging Craft',
  description:
    'Debug on purpose instead of by guesswork: run the scientific debugging loop, shrink failures into minimal reproductions, read and parse stack traces, log with structure and bisect to the first bad change, track down async races, lost rejections, and hangs, spot memory and performance clues, and write bug reports others can act on. Most code drills hand you buggy code with a failing test to fix, or ask you to build a debugging tool such as a trace parser, a bisector, a log filter, or a repro reducer. Traces, logs, heap summaries, and profiles are plain deterministic data, so nothing depends on a real debugger or clock.',
  modules: [debuggingLoop, errorsTraces, loggingBisection, asyncBugs, perfReports, practiceLab],
};
