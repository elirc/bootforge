import jsAsync from './52-interview-concepts/js-async.mjs';
import typescript from './52-interview-concepts/typescript.mjs';
import httpApis from './52-interview-concepts/http-apis.mjs';
import databases from './52-interview-concepts/databases.mjs';
import reactBrowser from './52-interview-concepts/react-browser.mjs';
import securityPerf from './52-interview-concepts/security-perf.mjs';
import practiceLab from './52-interview-concepts/practice-lab.mjs';

export default {
  id: 'interview-concepts',
  order: 52,
  strict: true,
  track: 'interview',
  title: 'Web Concepts Interview Drill',
  description:
    'Rapid recall, explanation, and classic implement-it questions for web developer interviews, across JavaScript and the event loop, TypeScript, HTTP and REST, SQL and databases, React and the browser, and security and performance. Build curry, memoize, deepEqual, Promise.all, a concurrency pool, debounce, an LRU cache, a typed event emitter, a token bucket, a DataLoader, a hook runtime, and a JWT verifier, then practice saying "explain it to an interviewer" answers against a rubric. Code runs in plain Node: SQL uses real in-memory SQLite (node:sqlite), while timers, clocks, DOM nodes, events, and React hooks are small deterministic simulations, not a real browser or React.',
  modules: [jsAsync, typescript, httpApis, databases, reactBrowser, securityPerf, practiceLab],
};
