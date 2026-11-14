// The entry point in the browser. It is the only file that knows the real fetch and the real URL;
// App gets its client handed in, which is what lets the checks (and your tests) pass a fake one.
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import { createClient } from './api.js';

// '/api' goes to serve.mjs, which forwards it to task-api.
const client = createClient({ baseUrl: '/api' });
createRoot(document.getElementById('root')).render(<App client={client} />);
