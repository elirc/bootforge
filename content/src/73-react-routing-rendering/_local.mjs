// Local authoring helpers for course 73 (Routing, Data Loading & Rendering Modes).
// Everything in this course is a simplified, dependency-free model: route trees, loaders,
// element trees and "wire formats" are plain objects and pure functions that run in Node.
import { crudHelpers } from '../_crud.mjs';

export const COURSE = 'react-routing-rendering';
export const { t, ref, S, has } = crudHelpers(COURSE);

/** A clearly labelled callout that maps a hand-rolled mechanism to real API vocabulary. */
export const realThing = (body) => `> **The real thing this maps to.** ${body} *(Names and concepts only. The exercises use simplified models, so check the current docs of the library you use for exact behaviour.)*`;

// ---- Helper sources given to learners inside starters (each exercise is its own module) ----

export const MATCH_PATTERN_SRC = `// Given: match one pattern (static segments, :params, a trailing * splat) against a path.
function matchPattern(pattern, path) {
  const pat = pattern.split('/').filter(Boolean);
  const segs = path.split('/').filter(Boolean);
  const params = {};
  for (let i = 0; i < pat.length; i++) {
    if (pat[i] === '*') {
      params['*'] = segs.slice(i).map(decodeURIComponent).join('/');
      return params;
    }
    if (i >= segs.length) return null;
    if (pat[i].startsWith(':')) params[pat[i].slice(1)] = decodeURIComponent(segs[i]);
    else if (pat[i] !== segs[i]) return null;
  }
  return segs.length === pat.length ? params : null;
}
`;

export const EXPAND_SRC = `// Given: expand optional segments ("/:lang?/docs") into plain patterns, longest first.
function expandOptional(pattern) {
  let out = [[]];
  for (const seg of pattern.split('/').filter(Boolean)) {
    if (seg.endsWith('?')) out = out.flatMap((prefix) => [[...prefix, seg.slice(0, -1)], prefix]);
    else out = out.map((prefix) => [...prefix, seg]);
  }
  return out.map((segs) => '/' + segs.join('/'));
}
`;

export const SCORE_SRC = `// Given: specificity score. Static segment 10, :param 3, * splat -2.
function scorePattern(pattern) {
  let score = 0;
  for (const seg of pattern.split('/').filter(Boolean)) {
    if (seg === '*') score -= 2;
    else if (seg.startsWith(':')) score += 3;
    else score += 10;
  }
  return score;
}
`;

export const FLATTEN_SRC = `// Given: one branch per leaf route, with the full path and the ids from root to leaf.
function flattenRoutes(routes, parentPath = '/', parentIds = []) {
  const out = [];
  for (const route of routes) {
    const path = '/' + (parentPath + '/' + (route.path ?? '')).split('/').filter(Boolean).join('/');
    const ids = [...parentIds, route.id];
    if (route.children && route.children.length) out.push(...flattenRoutes(route.children, path, ids));
    else out.push({ path, ids });
  }
  return out;
}
`;

export const ESCAPE_SRC = `// Given: escape text for HTML content and double-quoted attributes.
function escapeHtml(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
`;

export const ATTRS_SRC = `// Given: render props as HTML attributes (unsafe names and handlers skipped, booleans handled, values escaped).
function serverAttrs(props) {
  let out = '';
  for (const [name, value] of Object.entries(props)) {
    if (!/^[A-Za-z_:][-A-Za-z0-9_:.]*$/.test(name)) continue; // never write an odd attribute name
    if (/^on[A-Z]/.test(name) || value === false || value === null || value === undefined) continue;
    const attr = name === 'className' ? 'class' : name === 'htmlFor' ? 'for' : name;
    out += value === true ? ' ' + attr : ' ' + attr + '="' + escapeHtml(value) + '"';
  }
  return out;
}
`;

export const RENDER_SRC = `// Given: render an element tree ({ type, props, children }) to an HTML string.
const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link']);
function renderToHtml(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return escapeHtml(node);
  if (Array.isArray(node)) return node.map(renderToHtml).join('');
  if (typeof node.type === 'function') return renderToHtml(node.type({ ...node.props, children: node.children }));
  const open = '<' + node.type + serverAttrs(node.props) + '>';
  return VOID.has(node.type) ? open : open + renderToHtml(node.children) + '</' + node.type + '>';
}
`;

export const EMBED_SRC = `// Given: JSON that is safe to place inside a <script> element.
function embedState(data) {
  return JSON.stringify(data).replace(/</g, '\\\\u003c');
}
`;

export const H_SRC = `const h = (type, props, ...children) => ({ type, props: props ?? {}, children });`;

/** Test prelude: `defer()` gives a promise plus its resolve/reject; `tick()` flushes microtasks. No timers. */
export const DEFER = "const defer = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; }; const tick = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };";

export const SIM_ROUTES = '*(Simplified model: routes are plain objects, a "path" is a string, and nothing touches a browser. Citing: the History API itself (`pushState`, `popstate`) is taught in **DOM & Browser APIs**.)*';
