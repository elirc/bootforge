// The development server. It compiles src/main.jsx with esbuild on every page load (no build step,
// no Vite) and forwards /api/* to your task-api, so the browser only ever talks to one origin and
// there is no CORS to configure.
//
//   npm start                      then open http://127.0.0.1:5173
//   TASK_API_URL=http://127.0.0.1:3000 (the default) says where task-api runs; PORT changes 5173.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const esbuild = createRequire(import.meta.url)('esbuild');
const api = new URL(process.env.TASK_API_URL || 'http://127.0.0.1:3000');
const port = Number(process.env.PORT || 5173);

async function bundle() {
  const result = await esbuild.build({
    entryPoints: [path.join(root, 'src', 'main.jsx')],
    bundle: true, write: false, format: 'esm', target: 'es2022', sourcemap: 'inline',
    jsx: 'automatic', loader: { '.js': 'jsx' }, logLevel: 'silent',
    define: { 'process.env.NODE_ENV': '"development"' },
  });
  return result.outputFiles[0].text;
}

function forward(req, res) {
  // /api/tasks?status=done → <TASK_API_URL>/tasks?status=done
  const target = new URL(req.url.slice('/api'.length) || '/', api);
  const upstream = http.request(target, { method: req.method, headers: { ...req.headers, host: target.host } }, (answer) => {
    res.writeHead(answer.statusCode ?? 502, answer.headers);
    answer.pipe(res);
  });
  upstream.on('error', () => {
    res.writeHead(502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: { code: 'bad_gateway', message: `task-api is not reachable at ${api.origin}. Start it with npm start in your task-api folder.` } }));
  });
  req.pipe(upstream);
}

const server = http.createServer(async (req, res) => {
  if (req.url === '/api' || req.url.startsWith('/api/') || req.url.startsWith('/api?')) return forward(req, res);
  if (req.url === '/app.js') {
    try {
      const code = await bundle();
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' });
      res.end(code);
    } catch (error) {
      const message = error.errors?.[0] ? `${error.errors[0].location?.file ?? ''}:${error.errors[0].location?.line ?? ''} ${error.errors[0].text}` : error.message;
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`document.body.textContent = ${JSON.stringify(`The app does not compile: ${message}`)};`);
    }
    return;
  }
  // Every other path is the page itself, so a reload of /?status=done still works.
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(fs.readFileSync(path.join(root, 'index.html')));
});

// 127.0.0.1 keeps the dev server off your local network.
server.listen(port, '127.0.0.1', () => {
  console.log(`task-web on http://127.0.0.1:${port} (forwarding /api to ${api.origin})`);
});
