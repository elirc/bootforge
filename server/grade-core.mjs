// Core code-grading harness, shared by the live server and the content validator.
// Runs learner code in a separate `node` process with a hard timeout.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import esbuild from 'esbuild';

const MARKER = '__BOOTFORGE_RESULTS__';
const TIMEOUT_MS = 8000;

const RUNNER = `
import assert from 'node:assert/strict';
import fs from 'node:fs';
const tests = JSON.parse(fs.readFileSync(new URL('./tests.json', import.meta.url), 'utf8'));
let mod;
const results = [];
try {
  mod = await import('./solution.mjs');
} catch (err) {
  results.push({ name: 'code loads without errors', pass: false, message: String(err?.message ?? err) });
  console.log('${MARKER}' + JSON.stringify(results));
  process.exit(0);
}
const AsyncFunction = (async () => {}).constructor;
for (const t of tests) {
  try {
    const fn = new AsyncFunction('mod', 'assert', t.code);
    await fn(mod, assert);
    results.push({ name: t.name, pass: true });
  } catch (err) {
    results.push({ name: t.name, pass: false, message: String(err?.message ?? err).slice(0, 500) });
  }
}
console.log('${MARKER}' + JSON.stringify(results));
`;

/**
 * @param {string} code learner code (js or ts)
 * @param {'js'|'ts'} language
 * @param {{name: string, code: string}[]} tests
 * @returns {Promise<{pass: boolean, results: {name: string, pass: boolean, message?: string}[]}>}
 */
export async function gradeCode(code, language, tests) {
  let jsCode = code;
  if (language === 'ts') {
    try {
      const out = await esbuild.transform(code, { loader: 'ts', format: 'esm' });
      jsCode = out.code;
    } catch (err) {
      return {
        pass: false,
        results: [
          {
            name: 'TypeScript compiles',
            pass: false,
            message: String(err?.message ?? err).slice(0, 500),
          },
        ],
      };
    }
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-'));
  try {
    fs.writeFileSync(path.join(dir, 'solution.mjs'), jsCode);
    fs.writeFileSync(path.join(dir, 'tests.json'), JSON.stringify(tests));
    fs.writeFileSync(path.join(dir, 'runner.mjs'), RUNNER);
    const { stdout, stderr, timedOut } = await run('node', ['runner.mjs'], dir);
    if (timedOut) {
      return {
        pass: false,
        results: [
          { name: 'finishes in time', pass: false, message: `Timed out after ${TIMEOUT_MS / 1000}s — infinite loop?` },
        ],
      };
    }
    const line = stdout.split('\n').find((l) => l.startsWith(MARKER));
    if (!line) {
      return {
        pass: false,
        results: [
          {
            name: 'code runs',
            pass: false,
            message: (stderr || stdout || 'process produced no output').slice(0, 500),
          },
        ],
      };
    }
    const results = JSON.parse(line.slice(MARKER.length));
    return { pass: results.every((r) => r.pass), results };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Run a code snippet and capture stdout (for output-prediction authoring/validation).
 * @returns {Promise<{stdout: string, stderr: string, timedOut: boolean}>}
 */
export async function runSnippet(code, language = 'js') {
  let jsCode = code;
  if (language === 'ts') {
    const out = await esbuild.transform(code, { loader: 'ts', format: 'esm' });
    jsCode = out.code;
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-'));
  try {
    fs.writeFileSync(path.join(dir, 'snippet.mjs'), jsCode);
    return await run('node', ['snippet.mjs'], dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function run(cmd, args, cwd) {
  return new Promise((resolve) => {
    const child = execFile(
      cmd,
      args,
      { cwd, timeout: TIMEOUT_MS, windowsHide: true, maxBuffer: 1024 * 1024 },
      (err, stdout, stderr) => {
        resolve({
          stdout: stdout ?? '',
          stderr: stderr ?? '',
          timedOut: Boolean(err && (err.killed || err.signal === 'SIGTERM')),
        });
      }
    );
    child.on('error', () => resolve({ stdout: '', stderr: 'failed to spawn node', timedOut: false }));
  });
}

/** Normalize output for comparison: CRLF -> LF, trim trailing whitespace per line and at ends. */
export function normalizeOutput(s) {
  return s
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n')
    .replace(/^\n+|\n+$/g, '');
}

export const _internal = { MARKER, TIMEOUT_MS };
