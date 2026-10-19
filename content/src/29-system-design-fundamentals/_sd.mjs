// Shared helpers for the system-design-fundamentals course.
// Every "system" in this course is a deterministic in-memory simulation: plain objects and
// functions standing in for load balancers, caches, replicas, shards, queues and services.
import { codeEx, variants } from '../_lib.mjs';

export const COURSE = 'system-design-fundamentals';

/** Full exercise id prefix for a module, e.g. `${P('scaling-reads')}/load-balancing/lb-challenge`. */
export const P = (moduleId) => `${COURSE}/${moduleId}`;

/** A named test: t('name', 'assert code'). */
export const t = (name, body) => ({ name, code: body });

/** A starter with a commented signature and a hole. */
export const starter = (sig) => `export function ${sig} {\n  // your code here\n}\n`;
export const asyncStarter = (sig) => `export async function ${sig} {\n  // your code here\n}\n`;

// makeClock(): an injectable fake clock. clock.now() / clock.advance(ms) / clock.set(ms).
export const CLOCK =
  'const makeClock = (start = 0) => { let t = start; return { now: () => t, advance: (ms) => { t += ms; }, set: (ms) => { t = ms; } }; };\n';

// seqRandom([..]) returns a deterministic "random" function cycling through the given values.
export const SEQ_RANDOM = 'const seqRandom = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };\n';

/** Build difficulty-2 code drills from compact param objects (same shape as course 25's drills). */
export function drills(list, defaultSkills) {
  return variants(list, (p) => {
    const skills = p.skills === null ? undefined : p.skills ?? defaultSkills;
    return codeEx({
      slug: p.slug,
      title: p.title,
      prompt: p.prompt,
      difficulty: p.difficulty ?? 2,
      starter: p.starter,
      solution: p.sol,
      tests: p.tests,
      hints: p.hints,
      explanation: p.why,
      ...(skills ? { skills } : {}),
      ...(p.reviewOf ? { reviewOf: p.reviewOf } : {}),
    });
  });
}
