// Usage: node shot.mjs <jobs.json>   jobs: [{name,url,w,h,full?,js?,wait?,mobile?,light?}]
import fs from 'node:fs';
import path from 'node:path';
const jobs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const out = path.dirname(process.argv[2]);
const PORT = 9333;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(list.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await send('Page.enable'); await send('Runtime.enable');
for (const j of jobs) {
  await send('Emulation.setDeviceMetricsOverride', { width: j.w ?? 1280, height: j.h ?? 800, deviceScaleFactor: 1, mobile: !!j.mobile });
  if (j.mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: j.light ? 'light' : 'dark' }] });
  if (j.url) { await send('Page.navigate', { url: j.url }); await sleep(j.wait ?? 1800); }
  if (j.js) {
    const r = await send('Runtime.evaluate', { expression: j.js, awaitPromise: true, returnByValue: true });
    const v = r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description;
    if (v !== undefined) console.log(`[${j.name}]`, typeof v === 'string' ? v : JSON.stringify(v));
    await sleep(j.after ?? 600);
  }
  if (j.noshot) continue;
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!j.full, ...(j.full ? { clip: await clip() } : {}) });
  fs.writeFileSync(path.join(out, `${j.name}.png`), Buffer.from(shot.result.data, 'base64'));
}
async function clip() {
  const r = await send('Runtime.evaluate', { expression: 'JSON.stringify({w: document.documentElement.scrollWidth, h: Math.min(document.documentElement.scrollHeight, 6000)})', returnByValue: true });
  const { w, h } = JSON.parse(r.result.result.value);
  return { x: 0, y: 0, width: w, height: h, scale: 1 };
}
await send('Page.close'); ws.close(); process.exit(0);
