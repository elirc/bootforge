import domTree from './34-dom-browser/dom-tree.mjs';
import events from './34-dom-browser/events.mjs';
import rendering from './34-dom-browser/rendering.mjs';
import storage from './34-dom-browser/storage.mjs';
import networkRouting from './34-dom-browser/network-routing.mjs';
import practiceLab from './34-dom-browser/practice-lab.mjs';

export default {
  id: 'dom-browser',
  order: 34,
  strict: true,
  track: 'frontend',
  title: 'DOM & Browser APIs',
  description:
    'How browser code really works: the DOM as a tree of nodes, selectors and traversal, event capture, bubbling and delegation, rendering lists safely with keyed updates, localStorage semantics and persistence patterns, fetch with AbortController, and URL/History routing. Node has no browser, so the DOM, event dispatch, storage, and history are honest plain-JS simulations; URL, URLSearchParams, AbortController, EventTarget, and Response are the real built-ins Node shares with browsers.',
  modules: [domTree, events, rendering, storage, networkRouting, practiceLab],
};
