import type { RunResult } from './api';

// Mirrors TIMEOUT_MS (8000) in server/grade-core.mjs.
export const RUN_TIMEOUT_SECONDS = 8;

export function formatRun(r: RunResult): string {
  return [r.stdout, r.stderr && `[stderr]\n${r.stderr}`, r.timedOut && `[Timed out after ${RUN_TIMEOUT_SECONDS} seconds]`,
    !r.timedOut && r.exitCode != null && r.exitCode !== 0 && `[Exited with code ${r.exitCode}]`,
    !r.timedOut && r.error && !r.stderr && `[Run error] ${r.error}`].filter(Boolean).join('\n') || '(no output)';
}
