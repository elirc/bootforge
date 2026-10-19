// Fast schema-level checks over the built content (no child processes).
// Deep verification (running every solution) lives in tools/validate.mjs.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { INTERACTIVE_TYPES, interactiveErrors } from '../server/interactive-core.mjs';

const BUILD = path.resolve('content/build');
const exists = fs.existsSync(BUILD);
const files = exists ? fs.readdirSync(BUILD).filter((f) => f.endsWith('.json')) : [];

describe.skipIf(!exists || files.length === 0)('built content', () => {
  const courses = files.map((f) => JSON.parse(fs.readFileSync(path.join(BUILD, f), 'utf8')));

  it('has unique course orders and ids', () => {
    const ids = courses.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    const orders = courses.map((c) => c.order);
    expect(new Set(orders).size).toBe(orders.length);
  });

  it('every exercise id is globally unique and path-shaped', () => {
    const seen = new Set();
    for (const c of courses)
      for (const m of c.modules)
        for (const l of m.lessons)
          for (const ex of l.exercises) {
            expect(seen.has(ex.id), `dup ${ex.id}`).toBe(false);
            seen.add(ex.id);
            expect(ex.id.startsWith(`${c.id}/${m.id}/${l.id}/`)).toBe(true);
          }
    expect(seen.size).toBeGreaterThan(0);
  });

  it('no AUTO sentinels left in output exercises', () => {
    for (const c of courses)
      for (const m of c.modules)
        for (const l of m.lessons)
          for (const ex of l.exercises)
            if (ex.type === 'output') {
              expect(ex.expected, ex.id).not.toBe('__AUTO_OUTPUT__');
              expect(ex.expected.length, ex.id).toBeGreaterThan(0);
            }
  });

  it('quizzes have valid answers and no duplicate options', () => {
    for (const c of courses)
      for (const m of c.modules)
        for (const l of m.lessons)
          for (const ex of l.exercises)
            if (ex.type === 'quiz') {
              expect(ex.answerIndex, ex.id).toBeGreaterThanOrEqual(0);
              expect(ex.answerIndex, ex.id).toBeLessThan(ex.options.length);
              expect(new Set(ex.options).size, ex.id).toBe(ex.options.length);
            }
  });

  it('every exercise has explanation and hints array', () => {
    for (const c of courses)
      for (const m of c.modules)
        for (const l of m.lessons)
          for (const ex of l.exercises) {
            expect(typeof ex.explanation, ex.id).toBe('string');
            expect(ex.explanation.length, ex.id).toBeGreaterThan(20);
            expect(Array.isArray(ex.hints), ex.id).toBe(true);
          }
  });

  it('interactive teaching formats are well-formed and solvable', () => {
    for (const c of courses) for (const m of c.modules) for (const l of m.lessons) for (const ex of l.exercises)
      if (INTERACTIVE_TYPES.includes(ex.type)) expect(interactiveErrors(ex), ex.id).toEqual([]);
  });

  it('written responses have explicit rubrics, model answers, and valid review targets', () => {
    const all = courses.flatMap((c) => c.modules.flatMap((m) => m.lessons.flatMap((l) => l.exercises)));
    const ids = new Set(all.map((ex) => ex.id));
    for (const ex of all) {
      if (ex.reviewOf !== undefined) {
        expect(ids.has(ex.reviewOf), ex.id).toBe(true);
        expect(ex.reviewOf, ex.id).not.toBe(ex.id);
      }
      if (ex.type === 'written') {
        expect(ex.solution.trim().length, ex.id).toBeGreaterThan(100);
        expect(ex.rubric.length, ex.id).toBeGreaterThan(0);
        expect(new Set(ex.rubric.map((r) => r.id)).size, ex.id).toBe(ex.rubric.length);
        for (const criterion of ex.rubric) {
          expect(criterion.id, ex.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
          expect(criterion.label.trim().length, ex.id).toBeGreaterThan(10);
        }
      }
    }
  });

  it('engineering practice includes alternate scenarios for every workflow format', () => {
    const course = courses.find((c) => c.id === 'engineering-practice');
    expect(course, 'generate the engineering-practice course').toBeDefined();
    const exercises = course.modules.flatMap((m) => m.lessons.flatMap((l) => l.exercises));
    for (const format of ['debugging', 'test-writing', 'pr-review', 'schema-migration', 'incident', 'project']) {
      const group = exercises.filter((ex) => ex.format === format);
      expect(group.length, format).toBeGreaterThanOrEqual(2);
      expect(group[0].prompt, format).not.toBe(group[1].prompt);
      expect(group[0].skills.some((skill) => group[1].skills.includes(skill)), format).toBe(true);
      expect(group[1].reviewOf, format).toBe(group[0].id);
    }
  });
});
