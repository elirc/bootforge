import domTree from './34-dom-browser/dom-tree.mjs';
import events from './34-dom-browser/events.mjs';
import rendering from './34-dom-browser/rendering.mjs';
import storage from './34-dom-browser/storage.mjs';
import networkRouting from './34-dom-browser/network-routing.mjs';
import practiceLab from './34-dom-browser/practice-lab.mjs';
import { applyReinforcement } from './34-dom-browser/reinforce.mjs';

export default applyReinforcement({
  id: 'dom-browser',
  order: 34,
  track: 'frontend',
  title: 'Browser & DOM',
  description:
    'Browser code on a real DOM (jsdom, graded with Testing Library): reading and querying the tree, event bubbling and delegation, keyboard and focus, rendering user data safely by context, keyed list updates, localStorage and cross-tab sync, fetch with AbortController, file inputs with previews, upload progress and cancel, and History API routing. The deep-dive drills that rebuild the algorithms (dispatch, selector matching, storage) stay as extras.',
  modules: [domTree, events, rendering, storage, networkRouting, practiceLab],
});
