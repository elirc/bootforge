import renderModel from './68-read-react/render-model.mjs';
import identity from './68-read-react/identity.mjs';
import crudUi from './68-read-react/crud-ui.mjs';
import crudSearch from './68-read-react/crud-search.mjs';

export default {
  id: 'read-react',
  order: 68,
  strict: true,
  track: 'code-reading',
  title: 'Reading React: Renders, Effects & Keys',
  description:
    'Read React components the way React runs them: every render is a fresh call with its own snapshot, effects run after commits and clean up before re-running, and keys decide which state belongs to which row. Render timelines from a small React-like simulator show each render, effect, cleanup and the resulting markup, and every bug is checked by actually running it.',
  modules: [renderModel, crudUi, crudSearch, identity],
};
