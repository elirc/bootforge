// Wave 15 round 2 (agent c08): retrieval openers for ideas owned by earlier courses. Each lesson listed here opens
// with existing items wrapped in retrieve() and a recap of two sentences that links the owner lesson.
import { retrieve, quiz } from '../_lib.mjs';

const L = (path, label) => `[${label}](/lesson/${path})`;

export const PREPEND = {
  'network-routing/fetch-abort': `> **Retrieve first (courses 4 and 9).** \`fetch\` resolves for every HTTP status, so you check \`res.ok\` (${L('http-rest/client-and-browser/fetch-client', 'HTTP & REST: a fetch client')}), and work is cancelled by passing an \`AbortSignal\` down (${L('async-js/patterns/cancellation', 'Async JavaScript: cancellation')}); the first two items check both. This lesson applies them to the page: every request has four endings to render, and a superseded one must not touch the DOM.\n\n`,
};

export const RETRIEVE = {
  'network-routing/fetch-abort': {
    'get-json': 'http-rest/client-and-browser/check-response-ok',
    'with-timeout': 'async-js/patterns/abort-signal',
  },
};

export const ADDED = {
  'storage/persistence-patterns': [quiz({
    slug: 'quiz-token-in-storage',
    title: 'Where does the session credential live?',
    tier: 'extra',
    skills: ['storage', 'tokens'],
    prompt: 'A single-page app receives a session token after login. A teammate wants to keep it in `localStorage` "so it survives reloads". What is the problem, and what is the usual fix?',
    options: [
      'localStorage is cleared on every reload, so the token would be lost; use sessionStorage instead',
      'Any script on the page, including injected XSS, can read localStorage; let the server set an HttpOnly cookie',
      'localStorage values are limited to 100 characters, which is too short for a signed token string',
      'Nothing: localStorage is encrypted per origin, so other sites and scripts cannot read the token',
    ],
    answer: 1,
    explanation: 'Storage is readable by every script on the origin, so one XSS hands the token to an attacker for as long as it is valid. An HttpOnly cookie set by the server is sent automatically and is invisible to scripts; drafts and preferences are what localStorage is for.',
  })],
};

export function applyReinforcement(course) {
  const touched = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    if (PREPEND[key]) { l.explanation = PREPEND[key] + l.explanation.replace(/^\s*\n/, ''); touched.add(`p:${key}`); }
    if (ADDED[key]) { l.exercises = [...l.exercises, ...ADDED[key]]; touched.add(`a:${key}`); }
    const wraps = RETRIEVE[key];
    if (wraps) {
      for (const slug of Object.keys(wraps)) if (!l.exercises.some((e) => e.id === slug)) throw new Error(`dom-browser: no exercise ${key}/${slug} to wrap`);
      l.exercises = l.exercises.map((e) => (wraps[e.id] ? retrieve(wraps[e.id], { ...e, tier: undefined }) : e));
      l.exercises = [...l.exercises.filter((e) => e.retrieves), ...l.exercises.filter((e) => !e.retrieves)];
      touched.add(`r:${key}`);
    }
  }
  for (const [tag, table] of [['p', PREPEND], ['a', ADDED], ['r', RETRIEVE]])
    for (const key of Object.keys(table)) if (!touched.has(`${tag}:${key}`)) throw new Error(`dom-browser: no lesson ${key}`);
  return course;
}
