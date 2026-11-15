// Test prelude for wave-17 real-React exercises: a tiny fake DOM, just enough for react-dom/client 18 to mount,
// update, run effects and dispatch bubbling events in Node without jsdom. It is test infrastructure, not taught.
// After the prelude, tests have: `mount(element)` -> { container, text(), click(textOrNode), unmount() },
// `act` (React.act), `React`. Every state update and effect is flushed inside act().
export const DOM_PRELUDE = `
class FakeNode {
  constructor(nodeType, nodeName) { this.nodeType = nodeType; this.nodeName = nodeName; this.childNodes = []; this.parentNode = null; this.listeners = {}; this.attributes = {}; this.style = {}; this.ownerDocument = globalThis.document; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get lastChild() { return this.childNodes[this.childNodes.length - 1] ?? null; }
  get nextSibling() { const p = this.parentNode; if (!p) return null; return p.childNodes[p.childNodes.indexOf(this) + 1] ?? null; }
  appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); this.childNodes.push(c); c.parentNode = this; return c; }
  insertBefore(c, ref) { if (!ref) return this.appendChild(c); if (c.parentNode) c.parentNode.removeChild(c); this.childNodes.splice(this.childNodes.indexOf(ref), 0, c); c.parentNode = this; return c; }
  removeChild(c) { const i = this.childNodes.indexOf(c); if (i >= 0) this.childNodes.splice(i, 1); c.parentNode = null; return c; }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] ?? []).filter((f) => f !== fn); }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  removeAttribute(k) { delete this.attributes[k]; }
  getAttribute(k) { return this.attributes[k] ?? null; }
  get textContent() { return this.nodeType === 3 || this.nodeType === 8 ? (this.nodeType === 3 ? this.nodeValue : '') : this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(v) { if (this.nodeType === 3) { this.nodeValue = v; return; } this.childNodes = []; if (v !== '' && v != null) this.appendChild(globalThis.document.createTextNode(String(v))); }
  dispatchEvent(ev) {
    ev.target = ev.target ?? this;
    const path = [];
    for (let n = this; n; n = n.parentNode) path.push(n);
    for (const node of path) { ev.currentTarget = node; for (const fn of node.listeners[ev.type] ?? []) fn.call(node, ev); if (ev.cancelBubble) break; }
    return true;
  }
}
class FakeElement extends FakeNode {
  constructor(tag) { super(1, tag.toUpperCase()); this.tagName = tag.toUpperCase(); this.namespaceURI = 'http://www.w3.org/1999/xhtml'; }
}
if (!globalThis.document || !globalThis.document.__fake) {
  const doc = { __fake: true, nodeType: 9, addEventListener() {}, removeEventListener() {},
    createElement: (t) => new FakeElement(t),
    createTextNode: (t) => { const n = new FakeNode(3, '#text'); n.nodeValue = String(t); return n; },
    createComment: (t) => { const n = new FakeNode(8, '#comment'); n.nodeValue = String(t); return n; } };
  globalThis.document = doc;
  doc.documentElement = new FakeElement('html');
  doc.body = new FakeElement('body');
  globalThis.window = globalThis;
  globalThis.HTMLIFrameElement = class {};
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = (await import('react')).default;
const { createRoot } = await import('react-dom/client');
const act = React.act;
const findByText = (node, text) => {
  if (node.nodeType === 1 && node.textContent === text && !node.childNodes.some((c) => c.nodeType === 1 && c.textContent === text)) return node;
  for (const c of node.childNodes) { const hit = findByText(c, text); if (hit) return hit; }
  return null;
};
const mount = (element) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(element));
  return {
    container,
    text: () => container.textContent,
    rerender: (el) => act(() => root.render(el)),
    click: (target) => {
      const node = typeof target === 'string' ? findByText(container, target) : target;
      if (!node) throw new Error('nothing to click with the text ' + JSON.stringify(target) + '; the page shows ' + JSON.stringify(container.textContent));
      act(() => { node.dispatchEvent({ type: 'click', bubbles: true, cancelBubble: false, defaultPrevented: false, stopPropagation() { this.cancelBubble = true; }, preventDefault() { this.defaultPrevented = true; } }); });
    },
    unmount: () => act(() => root.unmount()),
  };
};
`;
