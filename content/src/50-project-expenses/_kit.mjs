// Shared helpers for "Project: Expense Tracker (React + API)".
// Everything runs as plain, deterministic Node. There is no React, browser, server or network:
// components are pure functions that return { type, props, children } element trees (the
// convention from courses 12-14), the API is a set of pure handlers and fake clients, and
// browser storage is simulated with plain strings and objects.
import { codeEx, fnEx } from '../_lib.mjs';

export const COURSE = 'project-expenses';

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** A code test: name + body. */
export const t = (name, code) => ({ name, code });

/** Assert that mod exports a function. */
export const has = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a function named ${name}');`;

/** Starter: an exported function signature with a hole. */
export const S = (sig) => `export function ${sig} {\n  // your code here\n}\n`;

/** Async starter. */
export const SA = (sig) => `export async function ${sig} {\n  // your code here\n}\n`;

/** fnEx with cases as [args, expect] pairs. */
export function drill({ cases, ...rest }) {
  return fnEx({ ...rest, cases: cases.map(([args, expect]) => ({ args, expect })) });
}

/** TypeScript fnEx with cases as [args, expect] pairs. */
export function tsDrill({ cases, ...rest }) {
  return fnEx({ language: 'ts', ...rest, cases: cases.map(([args, expect]) => ({ args, expect })) });
}

/** codeEx whose tests are [name, body] pairs; every test first checks the export. */
export function tested({ fn, tests, pre = '', ...rest }) {
  return codeEx({ ...rest, tests: tests.map(([name, body]) => t(name, `${has(fn)}\n${pre}\n${body}`)) });
}

export const CATEGORIES_DOC = "`'food'`, `'transport'`, `'housing'`, `'fun'`, `'other'`";

// ---- Shared TypeScript contract (pasted into TS starters and solutions) ----

export const TS_TYPES = `type Category = 'food' | 'transport' | 'housing' | 'fun' | 'other';
interface ExpenseDto { id: string; amountCents: number; currency: 'USD'; category: Category; note: string; spentOn: string; version: number }
interface CreateExpenseRequest { amountCents: number; category: Category; note: string; spentOn: string }
type ApiErrorCode = 'validation' | 'not_found' | 'conflict' | 'unauthorized' | 'internal';
interface ApiError { code: ApiErrorCode; message: string; fields?: Record<string, string> }
type Result<T> = { ok: true; data: T } | { ok: false; error: ApiError };`;

export const TS_GUARDS = `const CATEGORIES: readonly Category[] = ['food', 'transport', 'housing', 'fun', 'other'];

export function isCategory(x: unknown): x is Category {
  return typeof x === 'string' && (CATEGORIES as readonly string[]).includes(x);
}

export function isIsoDate(x: unknown): x is string {
  if (typeof x !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(x)) return false;
  const [y, m, d] = x.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}`;

// ---- Reusable JavaScript reference code ----

export const CATEGORIES_JS = "const CATEGORIES = ['food', 'transport', 'housing', 'fun', 'other'];";

export const IS_ISO_DATE = `function isIsoDate(x) {
  if (typeof x !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(x)) return false;
  const [y, m, d] = x.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}`;

export const PARSE_AMOUNT = `export function parseAmount(text) {
  if (typeof text !== 'string') return null;
  const m = /^(-)?\\$?(\\d{1,3}(?:,\\d{3})+|\\d*)(?:\\.(\\d{1,2}))?$/.exec(text.trim());
  if (!m || (m[2] === '' && m[3] === undefined)) return null;
  const whole = Number(m[2].replace(/,/g, '') || '0');
  const frac = Number((m[3] ?? '').padEnd(2, '0'));
  const cents = whole * 100 + frac;
  return m[1] && cents !== 0 ? -cents : cents;
}`;

export const FORMAT_USD = `const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function formatUsd(cents) {
  return USD.format(cents / 100);
}`;

export const CENTS_TO_INPUT = `export function centsToInput(cents) {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return sign + Math.floor(abs / 100) + '.' + String(abs % 100).padStart(2, '0');
}`;

export const SPLIT_EVENLY = `export function splitEvenly(totalCents, n) {
  const base = Math.floor(totalCents / n);
  const extra = totalCents - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0));
}`;

export const ALLOCATE = `export function allocate(totalCents, weights) {
  const sum = weights.reduce((a, w) => a + w, 0);
  const exact = weights.map((w) => (totalCents * w) / sum);
  const parts = exact.map(Math.floor);
  let left = totalCents - parts.reduce((a, p) => a + p, 0);
  const order = exact
    .map((x, i) => ({ i, frac: x - Math.floor(x) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (left === 0) break;
    parts[i] += 1;
    left -= 1;
  }
  return parts;
}`;

export const H = `export function h(type, props, ...children) {
  return { type, props: props ?? {}, children: children.flat() };
}`;

export const ELEMENTS =
  'Elements follow the course convention: a plain object `{ type, props, children }`, where `children` is an array of strings and elements. Your file may define its own `h(type, props, ...children)` helper.';
