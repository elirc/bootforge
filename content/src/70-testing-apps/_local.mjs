// Local authoring helpers for course 70 "Testing Real Apps".
//
// Three small, hand-rolled SIMULATIONS live here as source strings. The grader pastes them in
// front of a test body, so learner code and candidate implementations can use them without
// any import:
//   APP - a mini Express-style app (createApp) and inject(app, request): a simplified model
//         of supertest / light-my-request. No network port is involved.
//   DB  - a fresh REAL in-memory SQLite database from node:sqlite (not a simulation).
//   UI  - a mini renderer with role/text/label queries and user events: a simplified model
//         of React Testing Library plus user-event.
// The sources avoid backticks and dollar-brace so they can be embedded anywhere.
import { codeEx, quiz } from '../_lib.mjs';

export const COURSE = 'testing-apps';
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;
export const t = (name, body) => ({ name, code: body });
export const has = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a function named ${name}');\n`;
export const S = (sig) => `export function ${sig} {\n  // your code here\n}\n`;

// ---------------------------------------------------------------- mini HTTP app + inject
export const APP = `
function createApp() {
  const layers = [];
  const app = { layers, use(fn) { layers.push({ fn }); return app; } };
  for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
    app[method.toLowerCase()] = (path, ...fns) => {
      for (const fn of fns) layers.push({ method, path, fn });
      return app;
    };
  }
  return app;
}
function matchPath(pattern, path) {
  const a = pattern.split('/').filter(Boolean);
  const b = path.split('/').filter(Boolean);
  if (a.length !== b.length) return null;
  const params = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) params[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}
function inject(app, options) {
  const { method = 'GET', url = '/', headers = {}, body } = options || {};
  return new Promise((resolve) => {
    const [path, qs = ''] = url.split('?');
    const req = {
      method: method.toUpperCase(), url, path, params: {},
      query: Object.fromEntries(new URLSearchParams(qs)),
      headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)])),
      body: body === undefined ? undefined : JSON.parse(JSON.stringify(body)),
    };
    let sent = false;
    const res = {
      statusCode: 200, headers: {},
      status(code) { res.statusCode = code; return res; },
      set(name, value) { res.headers[String(name).toLowerCase()] = String(value); return res; },
      json(payload) {
        if (!('content-type' in res.headers)) res.set('content-type', 'application/json');
        return res.end(payload === undefined ? undefined : JSON.parse(JSON.stringify(payload)));
      },
      send(text) {
        if (!('content-type' in res.headers)) res.set('content-type', 'text/plain');
        return res.end(String(text));
      },
      end(payload) {
        if (sent) throw new Error('response already sent');
        sent = true;
        resolve({ status: res.statusCode, headers: { ...res.headers }, body: payload });
        return res;
      },
    };
    let i = 0;
    const next = (err) => {
      if (sent) return;
      while (i < app.layers.length) {
        const layer = app.layers[i++];
        const handlesErrors = layer.fn.length === 4;
        if (err ? !handlesErrors : handlesErrors) continue;
        if (layer.method) {
          if (layer.method !== req.method) continue;
          const params = matchPath(layer.path, path);
          if (!params) continue;
          req.params = params;
        }
        try {
          const out = err ? layer.fn(err, req, res, next) : layer.fn(req, res, next);
          if (out && typeof out.then === 'function') out.then(undefined, next);
        } catch (thrown) { next(thrown); }
        return;
      }
      if (err) res.status(500).json({ error: 'internal error' });
      else res.status(404).json({ error: 'not found' });
    };
    next();
  });
}
`;

// ---------------------------------------------------------------- real in-memory SQLite
/** Test prelude: newDb() opens a fresh real in-memory SQLite database with foreign keys on. */
export const DB = `
process.removeAllListeners('warning');
const { DatabaseSync } = await import('node:sqlite');
const newDb = (schema) => { const d = new DatabaseSync(':memory:'); d.exec('PRAGMA foreign_keys = ON'); if (schema) d.exec(schema); return d; };
const plain = (v) => JSON.parse(JSON.stringify(v));
`;

// ---------------------------------------------------------------- mini renderer + queries
export const UI = `
let __hooks = null;
// A failed query fails the test like a failed assertion does.
function notFound(message) { throw new assert.AssertionError({ message }); }
function useState(initial) { return __hooks.useState(initial); }
function h(type, props, ...children) {
  return { type, props: props || {}, children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false && c !== true) };
}
const IMPLICIT_ROLES = { button: 'button', h1: 'heading', h2: 'heading', h3: 'heading', ul: 'list', ol: 'list', li: 'listitem', select: 'combobox', textarea: 'textbox', img: 'img', form: 'form', nav: 'navigation', table: 'table' };
function roleOf(node) {
  if (node.props.role) return node.props.role;
  if (node.type === 'a') return node.props.href ? 'link' : null;
  if (node.type === 'input') return node.props.type === 'checkbox' ? 'checkbox' : node.props.type === 'password' ? null : 'textbox';
  return IMPLICIT_ROLES[node.type] || null;
}
function textOf(node) {
  if (typeof node === 'string') return node;
  return node.children.map(textOf).join('');
}
function ownText(node) {
  return node.children.filter((c) => typeof c === 'string').join('').trim();
}
function walk(node, visit, parents = []) {
  if (typeof node === 'string') return;
  visit(node, parents);
  for (const child of node.children) walk(child, visit, [...parents, node]);
}
function labelOf(root, target) {
  let found = null;
  walk(root, (node, parents) => {
    if (node.type !== 'label') return;
    if (target.props.id !== undefined && node.props.htmlFor === target.props.id) found = textOf(node).trim();
  });
  if (found !== null) return found;
  walk(root, (node, parents) => {
    if (node === target) { const wrap = parents.filter((p) => p.type === 'label').pop(); if (wrap) found = textOf(wrap).trim(); }
  });
  return found;
}
const FORM_CONTROLS = ['input', 'select', 'textarea'];
function nameOf(root, node) {
  if (node.props['aria-label']) return node.props['aria-label'];
  if (FORM_CONTROLS.includes(node.type)) return labelOf(root, node) || '';
  if (node.type === 'img') return node.props.alt || '';
  return textOf(node).trim();
}
const matches = (text, matcher) => (matcher instanceof RegExp ? matcher.test(text) : text === matcher);
function render(Component, props) {
  const slots = [];
  let cursor = 0;
  let root = null;
  const expand = (node, path) => {
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (typeof node.type === 'function') return expand(node.type({ ...node.props, children: node.children }), path);
    const out = { type: node.type, props: node.props, path, children: [] };
    out.children = node.children.map((child, i) => expand(child, path + '/' + i));
    return out;
  };
  const rerender = () => {
    const before = __hooks;
    cursor = 0;
    __hooks = {
      useState(initial) {
        const i = cursor++;
        if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
        return [slots[i], (v) => { slots[i] = typeof v === 'function' ? v(slots[i]) : v; rerender(); }];
      },
    };
    try { root = expand(h(Component, props || {}), '0'); } finally { __hooks = before; }
  };
  rerender();
  const handle = (node) => ({ type: node.type, props: node.props, path: node.path, role: roleOf(node), name: nameOf(root, node), text: textOf(node), value: node.props.value, checked: Boolean(node.props.checked), disabled: Boolean(node.props.disabled) });
  const collect = (test) => { const out = []; walk(root, (node, parents) => { if (test(node, parents)) out.push(handle(node)); }); return out; };
  const one = (list, what) => {
    if (list.length === 0) notFound('Unable to find an element ' + what);
    if (list.length > 1) notFound('Found multiple elements ' + what);
    return list[0];
  };
  const maybe = (list, what) => {
    if (list.length > 1) notFound('Found multiple elements ' + what);
    return list[0] || null;
  };
  const byRole = (role, opts) => collect((node) => roleOf(node) === role && (!opts || opts.name === undefined || matches(nameOf(root, node), opts.name)));
  const byText = (matcher) => collect((node) => ownText(node) !== '' && matches(ownText(node), matcher));
  const byLabel = (matcher) => collect((node) => FORM_CONTROLS.includes(node.type) && matches(nameOf(root, node), matcher));
  const roleWhat = (role, opts) => 'with the role "' + role + '"' + (opts && opts.name !== undefined ? ' and name "' + opts.name + '"' : '');
  const live = (el) => {
    let found = null;
    walk(root, (node) => { if (node.path === el.path && node.type === el.type) found = node; });
    if (!found) notFound('The element is no longer in the document');
    return found;
  };
  const formOf = (target) => { let form = null; walk(root, (node, parents) => { if (node === target) form = parents.filter((p) => p.type === 'form').pop() || null; }); return form; };
  const html = (node) => {
    if (typeof node === 'string') return node;
    const attrs = Object.entries(node.props).filter(([k, v]) => typeof v !== 'function' && v !== false && v !== undefined).map(([k, v]) => ' ' + k + '="' + v + '"').join('');
    return '<' + node.type + attrs + '>' + node.children.map(html).join('') + '</' + node.type + '>';
  };
  const waitFor = async (query, what, options) => {
    const { scheduler, timeout = 1000, interval = 50 } = options || {};
    if (!scheduler) notFound('findBy needs an injected scheduler: { scheduler }');
    let waited = 0;
    for (;;) {
      const list = query();
      if (list.length === 1) return list[0];
      if (list.length > 1) notFound('Found multiple elements ' + what);
      if (waited >= timeout) notFound('Timed out after ' + timeout + 'ms: unable to find an element ' + what);
      await scheduler.advance(interval);
      waited += interval;
    }
  };
  return {
    getByRole: (role, opts) => one(byRole(role, opts), roleWhat(role, opts)),
    queryByRole: (role, opts) => maybe(byRole(role, opts), roleWhat(role, opts)),
    getAllByRole: (role, opts) => { const list = byRole(role, opts); if (!list.length) notFound('Unable to find an element ' + roleWhat(role, opts)); return list; },
    queryAllByRole: (role, opts) => byRole(role, opts),
    getByText: (m) => one(byText(m), 'with the text "' + m + '"'),
    queryByText: (m) => maybe(byText(m), 'with the text "' + m + '"'),
    queryAllByText: (m) => byText(m),
    queryAllByLabelText: (m) => byLabel(m),
    getAllByText: (m) => { const list = byText(m); if (!list.length) notFound('Unable to find an element with the text "' + m + '"'); return list; },
    getByLabelText: (m) => one(byLabel(m), 'with the label "' + m + '"'),
    queryByLabelText: (m) => maybe(byLabel(m), 'with the label "' + m + '"'),
    findByText: (m, options) => waitFor(() => byText(m), 'with the text "' + m + '"', options),
    findByRole: (role, opts, options) => waitFor(() => byRole(role, opts), roleWhat(role, opts), options),
    click(el) {
      const node = live(el);
      if (node.props.disabled) return;
      if (node.type === 'input' && node.props.type === 'checkbox') { if (node.props.onChange) node.props.onChange({ target: { checked: !node.props.checked } }); return; }
      const form = node.type === 'button' && node.props.type === 'submit' ? formOf(node) : null;
      if (node.props.onClick) node.props.onClick({ target: handle(node) });
      if (form && form.props.onSubmit) form.props.onSubmit({ preventDefault() {} });
    },
    type(el, text) {
      for (const ch of String(text)) {
        const node = live(el);
        if (node.props.disabled || node.props.readOnly) return;
        if (node.props.onChange) node.props.onChange({ target: { value: String(node.props.value === undefined ? '' : node.props.value) + ch } });
      }
    },
    html: () => html(root),
  };
}
function createScheduler() {
  let now = 0;
  let seq = 0;
  let timers = [];
  const flush = async () => { for (let k = 0; k < 20; k++) await null; };
  return {
    now: () => now,
    setTimeout(fn, ms) { timers.push({ at: now + ms, seq: seq++, fn }); },
    delay(ms, value) { return new Promise((resolve) => { timers.push({ at: now + ms, seq: seq++, fn: () => resolve(value) }); }); },
    fail(ms, message) { return new Promise((resolve, reject) => { timers.push({ at: now + ms, seq: seq++, fn: () => reject(new Error(message)) }); }); },
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at || a.seq - b.seq)[0];
        if (!due) break;
        timers = timers.filter((x) => x !== due);
        now = due.at;
        due.fn();
        await flush();
      }
      now = end;
      await flush();
    },
  };
}
`;

// ---------------------------------------------------------------- modelled browser page (Playwright-style locators)
/** Test prelude (needs UI first): openPage(Component, props) returns a page with locators. No auto-waiting. */
export const PAGE = UI + `
function openPage(Component, props) {
  const ui = render(Component, props);
  const locator = (find, findAll) => ({
    async click() { ui.click(find()); },
    async fill(value) { const el = find(); if (!el.disabled && el.props.onChange) el.props.onChange({ target: { value: String(value) } }); },
    async textContent() { return find().text; },
    async inputValue() { const el = find(); return String(el.value === undefined ? '' : el.value); },
    async isVisible() { return findAll().length > 0; },
    async isDisabled() { return find().disabled; },
    async count() { return findAll().length; },
    async allTextContents() { return findAll().map((el) => el.text); },
  });
  return {
    getByRole: (role, opts) => locator(() => ui.getByRole(role, opts), () => ui.queryAllByRole(role, opts)),
    getByLabel: (text) => locator(() => ui.getByLabelText(text), () => ui.queryAllByLabelText(text)),
    getByText: (text) => locator(() => ui.getByText(text), () => ui.queryAllByText(text)),
  };
}
`;

/** Build-time access to the simulations (for checked quizzes and self-tests). */
const AsyncFunction = (async () => {}).constructor;
export const runWith = (prelude, body) => new AsyncFunction('assert', `${prelude}\n${body}`);

// ---------------------------------------------------------------- "write the test" exercises
const GRADING =
  '\n\n**How this is graded.** Your suite is run against correct implementations, which it must accept (return or resolve normally), and against broken ones, which it must reject with a failing `node:assert/strict` assertion (an `AssertionError`; a crash such as a `TypeError` does not count). Assert on observable behaviour only. Each test below names the kind of implementation it supplies.';

/**
 * The learner exports an (async) test function; implementations are the test data.
 * candidates: [name, sourceExpression, isCorrect][]. `prelude` is pasted before each test;
 * `call` is the expression that runs the suite with `candidate` in scope.
 */
export function testEx({ slug, title, prompt, signature = 'verify(candidate)', call = 'mod.verify(candidate)', prelude = '', solution, candidates, difficulty = 2, skills, reviewOf, hints, explanation, note = '' }) {
  if (!candidates.some((c) => c[2]) || candidates.filter((c) => !c[2]).length < 2) throw new Error(`testEx ${slug}: need a correct candidate and 2+ broken ones`);
  const fn = signature.slice(0, signature.indexOf('('));
  return codeEx({
    slug, title, difficulty, format: 'test-writing', reviewOf,
    ...(skills ? { skills } : {}),
    prompt: prompt + (note ? `\n\n${note}` : '') + GRADING,
    starter: `import assert from 'node:assert/strict';\n\nexport async function ${signature} {\n  // arrange, act, assert\n}\n`,
    solution,
    tests: candidates.map(([name, source, correct]) => ({
      name,
      input: { expected: correct ? 'your suite passes' : 'your suite fails with an AssertionError' },
      code: `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\n${prelude}\nconst candidate = ${source};\n${
        correct
          ? `await ${call};`
          : `let failure = null;\ntry { await ${call}; } catch (error) { failure = error; }\nif (!failure) assert.fail('your suite passed for this broken implementation: add an assertion that tells it apart from a correct one');\nif (!failure || failure.name !== 'AssertionError') assert.fail('your suite crashed with ' + (failure && failure.name) + ' (' + (failure && failure.message) + ') instead of failing an assertion: assert on a value before you use it');`
      }`,
    })),
    hints,
    explanation,
  });
}

/** A quiz whose correct option equals what `run` (an async function) really returns at build time. */
export async function ranQuiz({ run, answer, options, ...rest }) {
  const got = String(await run());
  const want = typeof answer === 'number' ? options[answer] : answer;
  if (got !== want) throw new Error(`ranQuiz ${rest.slug}: correct option is ${JSON.stringify(want)} but the code produced ${JSON.stringify(got)}`);
  if (options.filter((o) => o === got).length !== 1) throw new Error(`ranQuiz ${rest.slug}: exactly one option must equal the real result`);
  return quiz({ answer, options, ...rest });
}

export const APP_NOTE =
  '*(Simulation: `createApp()` and `inject(app, { method, url, headers, body })` are the mini framework from this module, a simplified model of Express with supertest / light-my-request. `inject` resolves to `{ status, headers, body }`; no network port is opened.)*';
export const UI_NOTE =
  '*(Simulation: `render` is the mini renderer from this module, a simplified model of React Testing Library with user-event. Query results are snapshots: after an interaction, query again to read the new output.)*';
export const SQL_NOTE = '*(This runs real SQLite: `newDb()` opens a fresh in-memory `node:sqlite` database with foreign keys on.)*';
export const PAGE_NOTE =
  '*(Simulation: `openPage(App)` renders the app in the mini renderer from Module 4 and returns a `page` with Playwright-style locators: `page.getByRole(role, { name })`, `page.getByLabel(text)`, `page.getByText(text)`, each with async `click()`, `fill(value)`, `textContent()`, `inputValue()`, `isVisible()`, `isDisabled()`, `count()` and `allTextContents()`. It is a simplified model of a browser driven by Playwright: there is no real browser and no auto-waiting. An action on a missing element fails at once, like a failed assertion.)*';
