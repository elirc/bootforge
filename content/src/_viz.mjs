// Build-time visualizations for lesson and exercise markdown.
//
// Each helper returns a markdown fence:
//
//   ~~~viz
//   {"kind":"trace", ...one line of JSON...}
//   ~~~
//
// client/src/md.tsx splits these fences out and renders them with client/src/components/Viz.tsx.
// Everything a trace shows (lines, values, call stacks, output, timers, React renders) comes
// from actually running the snippet at build time, so the picture cannot drift from the code.
//
//   traceViz({ title, code, lang, probes, notes, marks, end, maxSteps, react })  — async; await it
//   annotateViz({ title, code, lang, regions })                                  — a map of a file
//   diffViz({ title, before, after, lang, note })                               — a fix, line by line
//
// Probes: `{ [line]: ['expr', ...] }` records a step just BEFORE that 1-based line runs, with the
// value of each expression (an expression not yet in scope, or one that throws, is left out).
// A probe line must start a statement; lines starting with `}`, `else`, `case`, `.`, `)` are rejected.
import { inspect, format } from 'node:util';
import { createRequire, SourceMap } from 'node:module';
import esbuild from 'esbuild';

const require = createRequire(import.meta.url);
const AsyncFunction = (async () => {}).constructor;
const HEADER_LINES = 2; // `async function anonymous(args\n) {\n`

export const fenceViz = (obj) => `\n~~~viz\n${JSON.stringify(obj)}\n~~~\n`;

const show = (v) => inspect(v, { depth: 3, breakLength: Infinity, maxArrayLength: 20, maxStringLength: 120, compact: 3, customInspect: false });

function rejectProbe(text, line, title) {
  if (/^\s*(\}|else\b|case\b|default\s*:|catch\b|finally\b|[.)\]:?]|&&|\|\|)/.test(text) || !text.trim())
    throw new Error(`traceViz "${title}": probe on line ${line} must start a statement (got: ${JSON.stringify(text.trim())})`);
}

/** Rewrite `import ... from 'x'` / `export` so the snippet runs as a function body; line count is preserved. */
function hostify(src) {
  return src.split('\n').map((line) => {
    let m = line.match(/^(\s*)import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+['"]([^'"]+)['"];?\s*$/);
    if (m) return `${m[1]}const {${m[2].replace(/\btype\s+\w+\s*,?/g, '').replace(/(\w+)\s+as\s+(\w+)/g, '$1: $2')}} = __req(${JSON.stringify(m[3])});`;
    m = line.match(/^(\s*)import\s+(\w+)(?:\s*,\s*\{([^}]*)\})?\s+from\s+['"]([^'"]+)['"];?\s*$/);
    if (m) return `${m[1]}const ${m[2]} = __req(${JSON.stringify(m[4])}, true);${m[3] ? ` const {${m[3].replace(/(\w+)\s+as\s+(\w+)/g, '$1: $2')}} = __req(${JSON.stringify(m[4])});` : ''}`;
    m = line.match(/^(\s*)import\s+\*\s+as\s+(\w+)\s+from\s+['"]([^'"]+)['"];?\s*$/);
    if (m) return `${m[1]}const ${m[2]} = __req(${JSON.stringify(m[3])});`;
    return line.replace(/^(\s*)export\s+default\s+(?=(async\s+)?function|class)/, '$1').replace(/^(\s*)export\s+(?!\{)/, '$1').replace(/^(\s*)export\s+\{[^}]*\};?\s*$/, '$1');
  }).join('\n');
}

// ---------- a tiny React-like runtime for render timelines (simulation, not React) ----------

function createReact(log, title) {
  const instances = new Map();
  let root = null;
  let tree = null;
  let current = null;
  let hookIndex = 0;
  let visited = null;
  let effects = [];
  let dirty = false;
  let scheduled = false;
  let inAct = 0;
  let renders = 0;

  const Fragment = Symbol('Fragment');
  const h = (type, props, ...children) => {
    const { key, ...rest } = props ?? {};
    return { $el: true, type, key: key ?? null, props: children.length ? { ...rest, children: children.length === 1 ? children[0] : children } : rest };
  };
  /** memo(Component): skip re-rendering when every prop is Object.is-equal to last time. */
  const memo = (component) => Object.assign((props) => component(props), { $memo: component, displayName: component.name });
  const nameOf = (type) => (typeof type === 'string' ? type : type === Fragment ? 'Fragment' : type.$memo ? `memo(${type.$memo.name || 'Anonymous'})` : type.name || 'Anonymous');
  const depsChanged = (a, b) => !a || !b || a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]));
  const shallowEqual = (a, b) => { const ka = Object.keys(a); return ka.length === Object.keys(b).length && ka.every((k) => Object.is(a[k], b[k])); };

  function hook(init) {
    const inst = current;
    if (!inst) throw new Error('hooks can only be called while a component renders');
    const i = hookIndex++;
    if (inst.hooks.length <= i) inst.hooks.push(init(inst));
    return inst.hooks[i];
  }
  function useState(initial) {
    const slot = hook((inst) => {
      const s = { value: typeof initial === 'function' ? initial() : initial };
      s.set = (next) => {
        // React re-renders straight away when state is set during render ("adjust state when a prop changes"),
        // which this simulator does not model; fail loudly instead of silently showing stale state.
        if (current) throw new Error(`traceViz "${title}": setState was called while ${current.name} renders; the simulator does not model render-phase updates. Move the update into an event handler or an effect, or derive the value during render.`);
        const value = typeof next === 'function' ? next(s.value) : next;
        if (Object.is(value, s.value)) return; // same value (or the same mutated object): React bails out
        s.value = value;
        inst.dirty = true;
        requestRender();
      };
      return s;
    });
    return [slot.value, slot.set];
  }
  const useReducer = (reducer, initial) => {
    const [state, set] = useState(initial);
    const slot = hook(() => ({}));
    slot.dispatch ??= (action) => set((s) => slot.reducer(s, action));
    slot.reducer = reducer;
    return [state, slot.dispatch];
  };
  const useRef = (initial) => hook(() => ({ current: initial }));
  function useMemo(make, deps) {
    const slot = hook(() => ({ deps: undefined, value: undefined, fresh: true }));
    if (slot.fresh || depsChanged(slot.deps, deps)) { slot.value = make(); slot.deps = deps; slot.fresh = false; }
    return slot.value;
  }
  const useCallback = (fn, deps) => useMemo(() => fn, deps);
  function useEffect(fn, deps) {
    const inst = current;
    const slot = hook(() => ({ deps: undefined, cleanup: null, fresh: true }));
    if (slot.fresh || depsChanged(slot.deps, deps)) {
      slot.fresh = false;
      slot.deps = deps;
      inst.pending.push({ inst, slot, fn });
    }
  }

  // Real React runs every layout effect before any passive effect; aliasing it to useEffect would interleave them.
  const useLayoutEffect = () => { throw new Error(`traceViz "${title}": useLayoutEffect is not simulated (React runs layout effects before passive effects); use useEffect in traced snippets.`); };

  function renderNode(node, path) {
    if (node === null || node === undefined || typeof node === 'boolean') return null;
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map((child, i) => renderNode(child, `${path}[${child?.$el && child.key !== null ? 'k:' + child.key : i}]`)).filter((x) => x !== null).flat();
    if (!node.$el) throw new Error(`cannot render ${show(node)} (objects are not valid as a React child)`);
    const { type, props } = node;
    // A key resets identity even on a lone child (`<Editor key={doc.id} />`), as in React, not only inside arrays.
    const here = `${path}/${nameOf(type)}${node.key !== null && node.key !== undefined ? `#${node.key}` : ''}`;
    if (type === Fragment) return renderNode(props.children, here);
    if (typeof type === 'function') {
      visited.add(here);
      let inst = instances.get(here);
      const fresh = !inst;
      if (fresh) { inst = { name: nameOf(type), hooks: [], pending: [], dirty: true }; instances.set(here, inst); log.push(`mount · ${inst.name}${node.key !== null ? ` (key ${node.key})` : ''}`); }
      // Bail out like React: same element object (the parent did not re-render) or memo with equal props.
      const same = !fresh && !inst.dirty && (inst.lastNode === node || (type.$memo && shallowEqual(inst.lastNode.props, props)));
      if (!same) {
        const prev = [current, hookIndex];
        current = inst;
        hookIndex = 0;
        if (!fresh) log.push(`render · ${inst.name}`);
        else log[log.length - 1] += ' → render';
        try { inst.out = (type.$memo ?? type)(props); } finally { [current, hookIndex] = prev; }
        inst.dirty = false;
      }
      inst.lastNode = node;
      const child = renderNode(inst.out, here);
      effects.push(...inst.pending.splice(0));
      return child;
    }
    const { children, ...attrs } = props;
    const kids = renderNode(children, here);
    return { tag: type, attrs, children: kids === null ? [] : [].concat(kids) };
  }

  function commit() {
    renders++;
    visited = new Set();
    effects = [];
    tree = renderNode(root, '');
    for (const [p, inst] of instances) {
      if (visited.has(p)) continue;
      log.push(`unmount · ${inst.name}`);
      for (const s of inst.hooks) if (typeof s?.cleanup === 'function') { log.push(`cleanup · ${inst.name}`); s.cleanup(); s.cleanup = null; }
      instances.delete(p);
    }
    // React's passive-effect phase: every cleanup for this commit runs before any effect body.
    const run = effects;
    effects = [];
    for (const { inst, slot } of run) if (typeof slot.cleanup === 'function') { log.push(`cleanup · ${inst.name}`); slot.cleanup(); slot.cleanup = null; }
    for (const { inst, slot, fn } of run) { log.push(`effect · ${inst.name}`); slot.cleanup = fn(); }
  }
  function flush() {
    let guard = 0;
    while (dirty) {
      if (++guard > 50) throw new Error('too many re-renders (an effect or render keeps setting state)');
      dirty = false;
      commit();
    }
  }
  function requestRender() {
    dirty = true;
    if (inAct || scheduled) return;
    scheduled = true;
    queueMicrotask(() => { scheduled = false; flush(); });
  }
  function render(element) { root = element; dirty = true; flush(); }
  function act(fn) {
    inAct++;
    let result;
    try { result = fn(); } finally { inAct--; }
    // Like a discrete browser event: updates made before the first await commit right away;
    // updates after an await are scheduled like any other async update.
    flush();
    if (result && typeof result.then === 'function') return result.then(() => flush());
    return undefined;
  }

  const textOf = (n) => (typeof n === 'string' ? n : n ? n.children.map(textOf).join('') : '');
  function find(pred, n = tree) {
    if (!n || typeof n === 'string') return null;
    if (Array.isArray(n)) { for (const c of n) { const r = find(pred, c); if (r) return r; } return null; }
    if (pred(n)) return n;
    return find(pred, n.children);
  }
  const need = (node, what) => { if (!node) throw new Error(`no element found for ${what}`); return node; };
  const event = (extra) => ({ preventDefault() {}, stopPropagation() {}, ...extra });
  function click(label) {
    const el = need(find((n) => (n.tag === 'button' || n.attrs.onClick) && textOf(n).includes(label)), `click(${JSON.stringify(label)})`);
    return act(() => el.attrs.onClick?.(event({ target: el.attrs })));
  }
  function type(label, value) {
    const el = need(find((n) => ['input', 'textarea', 'select'].includes(n.tag) && [n.attrs.placeholder, n.attrs['aria-label'], n.attrs.name].includes(label)), `type(${JSON.stringify(label)})`);
    return act(() => el.attrs.onChange?.(event({ target: { ...el.attrs, value } })));
  }
  function submit(label) {
    const el = need(find((n) => n.tag === 'form' && (n.attrs['aria-label'] === label || label === undefined)), 'submit()');
    return act(() => el.attrs.onSubmit?.(event({})));
  }

  const attrsOf = (n) => Object.entries(n.attrs).filter(([, v]) => typeof v !== 'function' && v !== undefined && v !== false && v !== null)
    .map(([k, v]) => (v === true ? ` ${k}` : ` ${k === 'className' ? 'class' : k}="${typeof v === 'object' ? JSON.stringify(v) : v}"`)).join('');
  const VOID = ['input', 'br', 'img', 'hr'];
  /** One-line markup for small subtrees, or null when it would not fit. */
  function flat(n) {
    if (typeof n === 'string') return n;
    const inner = n.children.map(flat);
    if (inner.some((x) => x === null)) return null;
    const s = VOID.includes(n.tag) && !n.children.length ? `<${n.tag}${attrsOf(n)}>` : `<${n.tag}${attrsOf(n)}>${inner.join('')}</${n.tag}>`;
    return s.length <= 72 ? s : null;
  }
  function html(n, depth = 0) {
    const pad = '  '.repeat(depth);
    if (n === null) return [];
    if (typeof n === 'string') return n.trim() ? [pad + n.trim()] : [];
    if (Array.isArray(n)) return n.flatMap((c) => html(c, depth));
    const one = flat(n);
    if (one !== null) return [pad + one];
    return [`${pad}<${n.tag}${attrsOf(n)}>`, ...n.children.flatMap((c) => html(c, depth + 1)), `${pad}</${n.tag}>`];
  }

  return {
    h,
    Fragment,
    hooks: { Fragment, memo, useState, useReducer, useRef, useMemo, useCallback, useEffect, useLayoutEffect },
    sim: { render, act, click, type, submit, text: () => textOf(Array.isArray(tree) ? { children: tree } : tree), commits: () => renders },
    panels: () => ({ Rendered: tree === null ? ['(nothing rendered)'] : html(tree) }),
  };
}

// ---------- traceViz ----------

/** Run a snippet and return { md (the viz fence), output (console lines), steps, error }. */
export async function trace({ title, code, lang = 'js', probes = {}, notes = {}, marks = {}, end, endNote, maxSteps = 80, react = false, caption, minSteps = 2 }) {
  if (!title || !code) throw new Error('traceViz needs title and code');
  const lines = code.split('\n');
  const probeLines = Object.keys(probes).map(Number);
  for (const n of probeLines) {
    if (!Number.isInteger(n) || n < 1 || n > lines.length) throw new Error(`traceViz "${title}": probe line ${n} out of range 1-${lines.length}`);
    rejectProbe(lines[n - 1], n, title);
  }
  for (const n of [...Object.keys(notes), ...Object.keys(marks)].map(Number))
    if (!Number.isInteger(n) || n < 1 || n > lines.length) throw new Error(`traceViz "${title}": note/mark line ${n} out of range`);

  const getters = (exprs) => `[${exprs.map((e) => `[${JSON.stringify(e)}, () => (${e})]`).join(', ')}]`;
  const instrumented = hostify(lines.map((text, i) => {
    const exprs = probes[i + 1];
    if (!exprs) return text;
    const indent = text.match(/^\s*/)[0];
    return `${indent}__p(${i + 1}, ${getters(exprs)}); ${text.slice(indent.length)}`;
  }).join('\n')) + (end ? `\n;__p(-1, ${getters(end)});` : '');

  let body = instrumented;
  let map = null;
  const loader = { js: null, ts: 'ts', jsx: 'jsx', tsx: 'tsx' }[lang];
  if (loader === undefined) throw new Error(`traceViz "${title}": unknown lang ${lang}`);
  if (loader) {
    const out = await esbuild.transform(instrumented, { loader, format: 'esm', target: 'es2022', jsx: 'transform', jsxFactory: '__h', jsxFragment: '__Frag', sourcemap: 'external', keepNames: true });
    body = out.code;
    map = new SourceMap(JSON.parse(out.map));
  }
  /** A stack frame's position → 1-based line in the shown source (NaN when unknown). */
  const srcLine = (frame) => {
    const m = String(frame ?? '').match(/<anonymous>:(\d+):(\d+)\)?$/m);
    if (!m) return NaN;
    const line = Number(m[1]) - HEADER_LINES;
    if (!map) return line;
    const e = map.findEntry(line - 1, Number(m[2]) - 1);
    return e && typeof e.originalLine === 'number' ? e.originalLine + 1 : NaN;
  };

  const output = [];
  const steps = [];
  const timers = [];
  let clock = 0;
  let seq = 0;
  let lastLine = null;
  const reactLog = [];
  const R = react ? createReact(reactLog, title) : null;

  const frames = () => {
    const stack = new Error().stack.split('\n').slice(2).filter((f) => f.includes('<anonymous>:') && f.includes('eval at'));
    return stack.map((f) => {
      const awaiting = /at async /.test(f);
      const name = f.match(/at (?:async )?(\S+) \(eval at/)?.[1] ?? 'eval';
      const label = name !== 'eval' ? name : /^\S/.test(lines[srcLine(f) - 1] ?? '') ? '(top level)' : '(anonymous)';
      return awaiting ? `${label} · awaiting` : label;
    });
  };
  const hits = {};
  const __p = (line, gets) => {
    if (steps.length >= maxSteps) throw new Error(`traceViz "${title}": more than ${maxSteps} steps; raise maxSteps or probe fewer lines`);
    const vars = [];
    for (const [name, get] of gets) {
      try { vars.push([name, show(get())]); } catch { /* not in scope yet */ }
    }
    const k = (hits[line] = (hits[line] ?? 0) + 1);
    const n = line === -1 ? endNote : Array.isArray(notes[line]) ? notes[line][Math.min(k, notes[line].length) - 1] : notes[line];
    const step = { line: line === -1 ? null : line, vars, stack: line === -1 ? [] : frames(), out: output.length };
    if (n) step.note = n;
    if (timers.length || clock) step.clock = clock;
    if (timers.length) step.timers = [...timers].sort((a, b) => a.due - b.due || a.seq - b.seq).map((t) => `${t.label} → t=${t.due}ms`);
    if (R) { step.panels = { ...R.panels(), 'React log': reactLog.slice(-12) }; }
    steps.push(step);
    if (line !== -1) lastLine = line;
  };
  const fakeConsole = Object.fromEntries(['log', 'info', 'warn', 'error', 'debug'].map((m) => [m, (...a) => { output.push(...format(...a).split('\n')); }]));
  fakeConsole.table = (v) => output.push(show(v));
  const callSite = () => {
    const ln = srcLine(new Error().stack.split('\n').find((x) => x.includes('<anonymous>:') && x.includes('eval at')));
    return Number.isInteger(ln) && ln >= 1 ? ` (line ${ln})` : '';
  };
  const schedule = (fn, ms = 0, args = [], every = null) => {
    const t = { id: ++seq, seq, due: clock + Math.max(0, Number(ms) || 0), fn, args, every, label: `${fn.name || 'callback'}${callSite()}` };
    timers.push(t);
    return t.id;
  };
  const clear = (id) => { const i = timers.findIndex((t) => t.id === id); if (i >= 0) timers.splice(i, 1); };
  const req = (name, isDefault) => {
    if (name === 'react') { if (!R) throw new Error(`traceViz "${title}": pass react: true to import react`); return R.hooks; }
    if (!name.startsWith('node:')) throw new Error(`traceViz "${title}": only node: builtins and react can be imported (got ${name})`);
    const m = require(name);
    return isDefault ? (m.default ?? m) : m;
  };
  const params = { __p, console: fakeConsole, setTimeout: (fn, ms, ...a) => schedule(fn, ms, a), clearTimeout: clear, setInterval: (fn, ms, ...a) => schedule(fn, ms, a, Math.max(1, Number(ms) || 1)), clearInterval: clear, setImmediate: (fn, ...a) => schedule(fn, 0, a), __req: req, ...(R ? { __h: R.h, __Frag: R.Fragment, React: R.hooks, sim: R.sim } : {}) };
  const settle = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); };

  let error = null;
  const onRejection = (e) => { output.push(`Uncaught (in promise) ${e?.name ?? 'Error'}: ${e?.message ?? e}`); };
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 60;
  process.on('unhandledRejection', onRejection);
  try {
    const fn = new AsyncFunction(...Object.keys(params), body);
    const main = fn(...Object.values(params));
    // Let timers run while the main body is awaiting them.
    let done = false;
    let firings = 0;
    main.then(() => { done = true; }, (e) => { done = true; error ??= e; });
    await settle();
    while (!error && (timers.length || !done)) {
      if (!timers.length) { for (let k = 0; k < 40 && !timers.length && !done; k++) await settle(); if (!timers.length && !done) throw new Error(`traceViz "${title}": the snippet is waiting on something that never resolves`); continue; }
      timers.sort((a, b) => a.due - b.due || a.seq - b.seq);
      const t = timers.shift();
      if (++firings > 500) throw new Error(`traceViz "${title}": more than 500 timer callbacks; clear intervals (or unmount with sim.render(null)) so the snippet ends`);
      clock = t.due;
      if (t.every) { t.due += t.every; t.seq = ++seq; timers.push(t); }
      try { t.fn(...t.args); } catch (e) { error = e; }
      await settle();
      if (steps.length > maxSteps) break;
    }
  } catch (e) {
    error = e;
  } finally {
    await settle();
    process.off('unhandledRejection', onRejection);
    Error.stackTraceLimit = limit;
  }
  if (error && /^traceViz /.test(String(error.message))) throw error;
  if (error) {
    const ln = srcLine(String(error?.stack ?? '').split('\n').find((x) => x.includes('<anonymous>:')));
    output.push(`Uncaught ${error.name ?? 'Error'}: ${error.message ?? error}`);
    steps.push({ line: Number.isInteger(ln) && ln >= 1 && ln <= lines.length ? ln : lastLine, vars: [], stack: [], out: output.length, error: true, note: endNote ?? `The program throws: ${error.message}`, ...(R ? { panels: { ...R.panels(), 'React log': reactLog.slice(-12) } } : {}) });
  } else if (!end) {
    steps.push({ line: null, vars: [], stack: [], out: output.length, note: endNote ?? 'The program has finished.', ...(clock ? { clock } : {}), ...(R ? { panels: { ...R.panels(), 'React log': reactLog.slice(-12) } } : {}) });
  }
  if (steps.length < minSteps) throw new Error(`traceViz "${title}": only ${steps.length} step(s); add probes`);
  return { md: fenceViz({ kind: 'trace', title, lang, code, ...(caption ? { caption } : {}), ...(Object.keys(marks).length ? { marks } : {}), steps, output, ...(react ? { react: true } : {}) }), output, steps, error };
}

export const traceViz = async (opts) => (await trace(opts)).md;

// ---------- annotateViz ----------

const KINDS = ['note', 'flow', 'io', 'state', 'bug', 'fix', 'risk'];

/** regions: [{ lines: [from, to] | n, kind, label, note }] — numbered callouts over a code listing. */
export function annotateViz({ title, code, lang = 'js', regions, caption }) {
  const total = code.split('\n').length;
  if (!title || !Array.isArray(regions) || !regions.length) throw new Error('annotateViz needs title and regions');
  const list = regions.map((r, i) => {
    const [from, to] = Array.isArray(r.lines) ? r.lines : [r.lines, r.lines];
    if (!(from >= 1 && to >= from && to <= total)) throw new Error(`annotateViz "${title}": region ${i + 1} lines ${from}-${to} out of range 1-${total}`);
    const kind = r.kind ?? 'note';
    if (!KINDS.includes(kind)) throw new Error(`annotateViz "${title}": unknown kind ${kind}`);
    if (!r.label) throw new Error(`annotateViz "${title}": region ${i + 1} needs a label`);
    return { from, to, kind, label: r.label, ...(r.note ? { note: r.note } : {}) };
  });
  return fenceViz({ kind: 'annotate', title, lang, code, ...(caption ? { caption } : {}), regions: list });
}

// ---------- diffViz ----------

function lineDiff(a, b) {
  const n = a.length;
  const m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const rows = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { rows.push([' ', a[i]]); i++; j++; }
    else if (i < n && (j === m || L[i + 1][j] >= L[i][j + 1])) { rows.push(['-', a[i]]); i++; }
    else { rows.push(['+', b[j]]); j++; }
  }
  return rows;
}

export function diffViz({ title, before, after, lang = 'js', caption }) {
  if (!title || before === undefined || after === undefined) throw new Error('diffViz needs title, before, after');
  const rows = lineDiff(before.split('\n'), after.split('\n'));
  if (!rows.some(([t]) => t !== ' ')) throw new Error(`diffViz "${title}": before and after are identical`);
  return fenceViz({ kind: 'diff', title, lang, ...(caption ? { caption } : {}), rows });
}

/** Strip viz fences (for search, word counts, and plain-text excerpts). */
export const stripViz = (md) => md.replace(/~~~viz\n[^\n]*\n~~~/g, ' ');
