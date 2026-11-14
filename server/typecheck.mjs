// Main-thread client for the type-check worker (server/typecheck-worker.mjs).
// One persistent worker per process, started lazily, restarted if it dies.
// The worker is unref'd while idle so it never keeps a CLI or test process alive.
import { Worker } from 'node:worker_threads';

const WORKER_URL = new URL('./typecheck-worker.mjs', import.meta.url);
// Generous: the first check parses lib.es2023 + @types/node (~170 files), which takes 2-3 s on an idle
// machine and far longer under load. The timeout only exists to replace a stuck worker.
const TIMEOUT_MS = 120000;

let worker = null;
let nextId = 1;
const pending = new Map();

function failAll(message) {
  for (const { reject, timer } of pending.values()) { clearTimeout(timer); reject(new Error(message)); }
  pending.clear();
}

function getWorker() {
  if (worker) return worker;
  const w = new Worker(WORKER_URL, { stdout: false, stderr: false });
  w.unref();
  w.on('message', (msg) => {
    const job = pending.get(msg?.id);
    if (!job) return;
    pending.delete(msg.id);
    clearTimeout(job.timer);
    if (!pending.size) w.unref();
    if (msg.error) job.reject(new Error(msg.error));
    else job.resolve(msg.diagnostics);
  });
  w.on('error', (err) => { if (worker === w) worker = null; failAll(`type checker crashed: ${String(err?.message ?? err)}`); });
  w.on('exit', (code) => { if (worker === w) worker = null; if (pending.size) failAll(`type checker stopped (exit ${code})`); });
  worker = w;
  return w;
}

function send(payload) {
  const w = getWorker();
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      // A stuck check blocks every later one: replace the worker.
      if (worker === w) worker = null;
      w.terminate().catch(() => {});
      failAll('type checker timed out');
      reject(new Error('type checker timed out'));
    }, TIMEOUT_MS);
    pending.set(id, { resolve, reject, timer });
    w.ref();
    w.postMessage({ ...payload, id });
  });
}

/**
 * Type-check one learner file (strict). Diagnostics are 1-based.
 * @param {{ code: string, typeTests?: string, jsx?: boolean, dom?: boolean }} input  dom: browser globals for a .ts file (env: 'dom')
 * @returns {Promise<{ file: 'solution'|'typeTests'|'options', line: number, column: number, code: number, message: string, label?: string }[]>}
 */
export function typecheck({ code, typeTests, jsx = false, dom = false }) {
  return send({ code: String(code), typeTests: typeTests ? String(typeTests) : undefined, jsx: Boolean(jsx), dom: Boolean(dom) });
}

/**
 * Check learner code against source rules (`forbid`, `structure`) from its syntax tree, in the worker
 * (TypeScript stays off the Express thread). See analyzeCode in typecheck-worker.mjs.
 * @param {{ code: string, language: string, forbid?: string[], structure?: object }} input
 * @returns {Promise<{ forbid: { rule: string, line: number, text: string }[], structure: { rule: string, name: string, pass: boolean, message?: string }[] }>}
 */
export function analyzeSource({ code, language, forbid, structure }) {
  return send({ type: 'analyze', code: String(code), language, forbid: forbid ?? [], structure });
}

/** Start the worker and parse the libs ahead of the first real check (optional). */
export function warmTypechecker({ jsx = false } = {}) {
  return send({ type: 'warm', jsx }).catch(() => []);
}

/** Stop the worker (tests and CLIs; the next check starts a new one). */
export async function stopTypechecker() {
  const w = worker;
  worker = null;
  failAll('type checker stopped');
  if (w) await w.terminate();
}

/** `// test: <label>` comments in type tests, with 1-based line numbers (mirrors the worker). */
export function typeTestLabels(typeTests) {
  const labels = [];
  String(typeTests).split('\n').forEach((text, i) => {
    const m = /^\s*\/\/\s*test:\s*(.+?)\s*$/.exec(text);
    if (m) labels.push({ line: i + 1, label: m[1] });
  });
  return labels;
}
