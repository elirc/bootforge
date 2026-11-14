import { lesson, codeEx, quiz, spotEx, writtenEx, reviewEx, code } from '../_lib.mjs';
import { t, has, SA } from './_api.mjs';

// Sending webhooks to customer URLs (wave 15, c11, B-11 SSRF gap). The URL vetting itself (blocked ranges, resolve
// and check every address) is taught in auth-flows/web-attacks/ssrf (course 38); this lesson links it and adds the
// sender's side: pin the vetted address, never follow redirects, sign, time out, and disable failing endpoints.

const IS_PRIVATE = `// Provided (from the SSRF lesson in course 38): is this IPv4 address internal?
function isPrivateIPv4(ip) {
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}`;

const CLOCK_TS = 'const clock = { now: () => 1760000000123 };';

export const outboundWebhooks = lesson('outbound-webhooks', 'Sending webhooks safely', `
## Now you are the provider

Your app lets customers register a URL, and you POST an event to it whenever an order changes. Everything the previous lessons asked of providers now applies to you: sign every delivery, retry with backoff, let receivers dedupe by event id. One thing is new and dangerous: **your server makes requests to URLs that strangers choose.**

**Retrieve from course 38:** vetting a user-supplied URL means requiring https, resolving the hostname and refusing it if **any** address is internal (loopback, private ranges, link-local 169.254.169.254, the cloud metadata service), never trusting the name alone ([SSRF: webhooks and URL imports](/lesson/auth-flows/web-attacks/ssrf)). This lesson takes that check as given and adds what a **sender** must do so the check still holds at delivery time.

### Delivery rules

1. **Pin the vetted address.** DNS can answer differently a second later (*DNS rebinding*): the check resolves to a public IP, the delivery resolves to \`127.0.0.1\`. Resolve once, vet every address, then connect to the vetted IP and send the original hostname as \`Host\`/SNI.
2. **Never follow redirects.** A \`302 Location: http://169.254.169.254/\` from a vetted host walks straight past the check. Treat any 3xx as a failed delivery (\`redirect: 'manual'\`).
3. **Sign and identify.** Send \`webhook-signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.body">\` and a stable \`webhook-id\` (the event id), exactly the scheme receivers verify in [Verifying webhook signatures](/lesson/api-integrations/webhooks/signatures).
4. **Bound every attempt.** A short timeout per delivery, retries from a job queue (course 40), and an endpoint that fails many times in a row is **disabled** and its owner notified, instead of being retried forever.
5. **Keep the response out of your UI.** Store the status code, not the body: echoing a receiver's response turns your delivery log into a way to read internal pages.

### Common mistakes

- Checking the URL when it is saved and never again, so a later DNS change points it inside.
- Using a client that follows redirects by default.
- One shared timeout budget for all deliveries, so one slow customer delays everyone's webhooks.
- Showing the receiver's response body in the webhook log.
`, [
  quiz({
    slug: 'quiz-dns-rebinding',
    prompt: 'Your sender vets `https://hooks.customer.example/x` (it resolves to a public IP), then calls `fetch(url)`. The egress log shows the request went to `127.0.0.1`. What happened, and what is the fix?',
    options: [
      "DNS answered differently on the second lookup; connect to the vetted IP",
      "The customer edited the saved URL afterwards; re-run the URL check on every edit",
      "fetch prefers IPv6 for local names; disable IPv6 on all the delivery workers",
      "The certificate was invalid; turn on strict TLS checks for deliveries",
    ],
    answer: 0,
    hints: ['How many times was the hostname resolved?'],
    explanation: 'The check and the request each resolved the name, and an attacker-controlled DNS server answered "public" first and "127.0.0.1" second. Resolve once, vet the addresses, and make the connection to the address you vetted.',
    skills: ['webhooks', 'security'],
  }),
  quiz({
    slug: 'quiz-webhook-redirect',
    prompt: 'A vetted receiver answers your delivery with `302 Location: http://169.254.169.254/latest/meta-data/`. What should the sender do?',
    options: [
      'Record a failed delivery; never follow redirects for webhooks',
      'Follow it, because the original host already passed the checks',
      'Follow it only when the new location also uses plain http as before',
      'Retry the same URL at once, since a redirect is a transient error',
    ],
    answer: 0,
    hints: ['Which request has not been vetted?'],
    explanation: 'The redirect target was never checked, and here it is the cloud metadata service. Webhook senders treat 3xx as failure; receivers that move must update their registered URL.',
    skills: ['webhooks', 'security'],
  }),
  spotEx({
    slug: 'spot-follow-redirect',
    title: 'The delivery that read the metadata service',
    prompt: '`vetUrl` rejects internal addresses and every registered URL passes it. Still, the egress logs show deliveries reaching `169.254.169.254`. Click the buggy line.',
    code: code`
      async function deliver(endpoint, body, http) {
        const target = await vetUrl(endpoint.url);
        if (!target.ok) return { ok: false, reason: target.error };
        const res = await http.post(endpoint.url, body, { connectTo: target.ip, redirect: 'follow', timeoutMs: 5000 });
        return { ok: res.status >= 200 && res.status < 300 };
      }`,
    bugLines: [4],
    hints: ['What does the client do with a 302?'],
    explanation: 'Line 4 follows redirects, so a receiver can bounce the request to any address, including the metadata service, after the check. Use redirect: "manual" and count 3xx as a failed delivery.',
    skills: ['webhooks', 'security', 'debugging'],
  }),
  codeEx({
    slug: 'pin-webhook-target',
    title: 'Resolve once and pin the target',
    prompt:
      'Export `async pinTarget(rawUrl, resolve)`. `resolve(hostname)` is an injected DNS lookup resolving to an array of IPv4 strings (possibly empty). `isPrivateIPv4(ip)` is provided. Return `{ ok: false, error }` with the **first** problem, checked in this order:\n\n' +
      '- `new URL` throws: `"invalid url"`; protocol not `https:`: `"https only"`; a username or password: `"credentials in url"`; a port other than empty or `443`: `"port not allowed"`.\n' +
      '- Call `resolve` **exactly once**. No addresses: `"unresolvable"`; any private address: `"private address"`.\n\n' +
      'Otherwise return `{ ok: true, url: rawUrl, host: hostname, ip: <first address> }`; the delivery connects to `ip` and sends `host` as the Host header.',
    starter: SA('pinTarget(rawUrl, resolve)', IS_PRIVATE),
    solution: code`
      ${'__PRIVATE__'}

      export async function pinTarget(rawUrl, resolve) {
        let u;
        try {
          u = new URL(rawUrl);
        } catch {
          return { ok: false, error: 'invalid url' };
        }
        if (u.protocol !== 'https:') return { ok: false, error: 'https only' };
        if (u.username || u.password) return { ok: false, error: 'credentials in url' };
        if (u.port !== '' && u.port !== '443') return { ok: false, error: 'port not allowed' };
        const ips = await resolve(u.hostname);
        if (!ips.length) return { ok: false, error: 'unresolvable' };
        if (ips.some(isPrivateIPv4)) return { ok: false, error: 'private address' };
        return { ok: true, url: rawUrl, host: u.hostname, ip: ips[0] };
      }
    `.replace('__PRIVATE__', () => IS_PRIVATE),
    tests: [
      t('pins the first public address', `${has('pinTarget')}
        const lookups = [];
        const resolve = async (h) => { lookups.push(h); return { 'hooks.acme.example': ['203.0.113.7', '203.0.113.8'] }[h] ?? []; };
        assert.deepStrictEqual(await mod.pinTarget('https://hooks.acme.example/orders?k=1', resolve), { ok: true, url: 'https://hooks.acme.example/orders?k=1', host: 'hooks.acme.example', ip: '203.0.113.7' });
        assert.deepStrictEqual(await mod.pinTarget('https://hooks.acme.example:443/x', resolve), { ok: true, url: 'https://hooks.acme.example:443/x', host: 'hooks.acme.example', ip: '203.0.113.7' });
        assert.deepStrictEqual(lookups, ['hooks.acme.example', 'hooks.acme.example'], 'resolve exactly once per call');`),
      t('URL problems are found before any DNS lookup', `
        let lookups = 0;
        const resolve = async () => { lookups++; return ['203.0.113.7']; };
        assert.deepStrictEqual(await mod.pinTarget('not a url', resolve), { ok: false, error: 'invalid url' });
        assert.deepStrictEqual(await mod.pinTarget('http://hooks.acme.example/', resolve), { ok: false, error: 'https only' });
        assert.deepStrictEqual(await mod.pinTarget('https://user:pw@hooks.acme.example/', resolve), { ok: false, error: 'credentials in url' });
        assert.deepStrictEqual(await mod.pinTarget('https://hooks.acme.example:8443/', resolve), { ok: false, error: 'port not allowed' });
        assert.equal(lookups, 0);`),
      t('one private address is enough to refuse', `
        const dns = { 'mixed.example': ['203.0.113.9', '10.0.0.5'], 'meta.example': ['169.254.169.254'], 'gone.example': [] };
        const resolve = async (h) => dns[h] ?? [];
        assert.deepStrictEqual(await mod.pinTarget('https://mixed.example/', resolve), { ok: false, error: 'private address' });
        assert.deepStrictEqual(await mod.pinTarget('https://meta.example/', resolve), { ok: false, error: 'private address' });
        assert.deepStrictEqual(await mod.pinTarget('https://gone.example/', resolve), { ok: false, error: 'unresolvable' });`),
    ],
    hints: ['URL gives you protocol, username, password, port and hostname.', 'Store the resolved list in a variable and use it for both checks and the result.'],
    explanation: 'Returning the vetted IP is what makes the check stick: the delivery connects to exactly the address that was checked, so a second DNS answer never gets a chance to point inside your network.',
    skills: ['webhooks', 'security'],
  }),
  codeEx({
    slug: 'deliver-webhook',
    title: 'Deliver one signed webhook',
    prompt:
      'Export `async deliverWebhook(endpoint, event, { secret, transport, clock, timeoutMs = 5000 })`. `endpoint` is `{ url, host, ip, failures, disabled }` (already pinned). Never mutate it.\n\n' +
      '- If `endpoint.disabled`, return `{ delivered: false, reason: "disabled", endpoint }` without sending.\n' +
      '- `body = JSON.stringify(event)`, `ts = Math.floor(clock.now() / 1000)`, signature = hex HMAC-SHA256 of `ts + "." + body` with `secret` (`createHmac` from `node:crypto`).\n' +
      '- Call `await transport({ method: "POST", url, connectTo: ip, redirect: "manual", timeoutMs, headers: { host, "content-type": "application/json", "webhook-id": event.id, "webhook-signature": "t=" + ts + ",v1=" + signature }, body })`.\n' +
      '- A `2xx` status: `{ delivered: true, endpoint: { ...endpoint, failures: 0 } }`.\n' +
      '- Otherwise (a 3xx is never followed, any other status, or `transport` throws): `failures + 1`, and `disabled: true` once failures reach 5. Return `{ delivered: false, reason, endpoint: next }` with reason `"redirect"`, `"status <code>"` or `"error"`.',
    starter: SA('deliverWebhook(endpoint, event, { secret, transport, clock, timeoutMs = 5000 })', "import { createHmac } from 'node:crypto';"),
    solution: code`
      import { createHmac } from 'node:crypto';

      const failed = (endpoint, reason) => {
        const failures = endpoint.failures + 1;
        return { delivered: false, reason, endpoint: { ...endpoint, failures, disabled: endpoint.disabled || failures >= 5 } };
      };

      export async function deliverWebhook(endpoint, event, { secret, transport, clock, timeoutMs = 5000 }) {
        if (endpoint.disabled) return { delivered: false, reason: 'disabled', endpoint };
        const body = JSON.stringify(event);
        const ts = Math.floor(clock.now() / 1000);
        const signature = createHmac('sha256', secret).update(ts + '.' + body).digest('hex');
        let res;
        try {
          res = await transport({
            method: 'POST',
            url: endpoint.url,
            connectTo: endpoint.ip,
            redirect: 'manual',
            timeoutMs,
            headers: { host: endpoint.host, 'content-type': 'application/json', 'webhook-id': event.id, 'webhook-signature': 't=' + ts + ',v1=' + signature },
            body,
          });
        } catch {
          return failed(endpoint, 'error');
        }
        if (res.status >= 200 && res.status < 300) return { delivered: true, endpoint: { ...endpoint, failures: 0 } };
        return failed(endpoint, res.status >= 300 && res.status < 400 ? 'redirect' : 'status ' + res.status);
      }
    `,
    tests: [
      t('sends a pinned, signed, non-following request', `const { createHmac } = await import('node:crypto');\n${CLOCK_TS}\n${has('deliverWebhook')}
        const sent = [];
        const endpoint = Object.freeze({ url: 'https://hooks.acme.example/orders', host: 'hooks.acme.example', ip: '203.0.113.7', failures: 2, disabled: false });
        const event = { id: 'evt_1', type: 'order.paid', data: { orderId: 42 } };
        const r = await mod.deliverWebhook(endpoint, event, { secret: 'whsec_test', transport: async (req) => { sent.push(req); return { status: 204 }; }, clock });
        assert.deepStrictEqual(r, { delivered: true, endpoint: { ...endpoint, failures: 0 } });
        const body = JSON.stringify(event);
        const sig = createHmac('sha256', 'whsec_test').update('1760000000.' + body).digest('hex');
        assert.deepStrictEqual(sent, [{ method: 'POST', url: endpoint.url, connectTo: '203.0.113.7', redirect: 'manual', timeoutMs: 5000, headers: { host: 'hooks.acme.example', 'content-type': 'application/json', 'webhook-id': 'evt_1', 'webhook-signature': 't=1760000000,v1=' + sig }, body }]);`),
      t('redirects, errors and bad statuses count as failures', `${CLOCK_TS}
        const endpoint = Object.freeze({ url: 'https://h.example/', host: 'h.example', ip: '203.0.113.1', failures: 0, disabled: false });
        const run = (transport) => mod.deliverWebhook(endpoint, { id: 'e' }, { secret: 's', transport, clock, timeoutMs: 100 });
        assert.deepStrictEqual(await run(async () => ({ status: 302 })), { delivered: false, reason: 'redirect', endpoint: { ...endpoint, failures: 1, disabled: false } });
        assert.deepStrictEqual(await run(async () => ({ status: 500 })), { delivered: false, reason: 'status 500', endpoint: { ...endpoint, failures: 1, disabled: false } });
        assert.deepStrictEqual(await run(async () => ({ status: 199 })), { delivered: false, reason: 'status 199', endpoint: { ...endpoint, failures: 1, disabled: false } });
        assert.deepStrictEqual(await run(async () => ({ status: 400 })), { delivered: false, reason: 'status 400', endpoint: { ...endpoint, failures: 1, disabled: false } });
        assert.deepStrictEqual(await run(async () => { throw new Error('ETIMEDOUT'); }), { delivered: false, reason: 'error', endpoint: { ...endpoint, failures: 1, disabled: false } });
        assert.equal((await run(async () => ({ status: 299 }))).delivered, true);`),
      t('the fifth failure in a row disables the endpoint', `${CLOCK_TS}
        let calls = 0;
        const transport = async () => { calls++; return { status: 503 }; };
        const four = Object.freeze({ url: 'https://h.example/', host: 'h.example', ip: '203.0.113.1', failures: 4, disabled: false });
        const r = await mod.deliverWebhook(four, { id: 'e' }, { secret: 's', transport, clock });
        assert.deepStrictEqual(r.endpoint, { ...four, failures: 5, disabled: true });
        const three = Object.freeze({ ...four, failures: 3 });
        assert.equal((await mod.deliverWebhook(three, { id: 'e' }, { secret: 's', transport, clock })).endpoint.disabled, false);
        const again = await mod.deliverWebhook(r.endpoint, { id: 'e' }, { secret: 's', transport, clock });
        assert.deepStrictEqual(again, { delivered: false, reason: 'disabled', endpoint: r.endpoint });
        assert.equal(calls, 2, 'a disabled endpoint is not called');`),
    ],
    hints: ['Sign the exact body string you send.', 'One helper builds the failure result: failures + 1, disabled at 5.'],
    explanation: 'This is the receiving side of the module turned around: the same signature scheme, an event id for dedupe, and a status-only result. Pinning plus redirect: "manual" keeps the SSRF check true at delivery time, and auto-disable stops one dead endpoint from eating your delivery capacity forever.',
    skills: ['webhooks', 'security', 'hmac'],
  }),
  reviewEx({
    slug: 'review-webhook-sender',
    title: 'Review: the webhook sender',
    prompt: 'This PR adds customer webhooks. Flag the lines that open SSRF or break the delivery contract, and tag them.',
    code: code`
      export async function sendWebhook(endpoint, event, { http, secret, log }) {
        const check = await vetUrl(endpoint.url);
        if (!check.ok) return { ok: false };
        const body = JSON.stringify(event);
        const signature = sign(secret, Date.now(), JSON.stringify(event, null, 2));
        const res = await http.post(endpoint.url, body, { headers: { 'webhook-signature': signature } });
        log.save({ endpointId: endpoint.id, status: res.status, response: await res.text() });
        return { ok: res.ok };
      }
    `,
    issues: [
      { match: 'await http.post(endpoint.url', category: 'security', note: 'It re-resolves the hostname (DNS rebinding past the check), follows redirects by default and has no timeout. Connect to check.ip with redirect: "manual" and a short timeout.' },
      { match: 'JSON.stringify(event, null, 2)', category: 'bug', note: 'The signature covers a different string than the body sent, so every receiver rejects it. Sign exactly the bytes you send; the timestamp is in seconds, not Date.now() ms.' },
      { match: 'response: await res.text()', category: 'security', note: 'Storing and showing the receiver\'s body turns the webhook log into a way to read internal pages. Keep the status code only.' },
    ],
    tier: 'core',
    hints: ['Which request did vetUrl actually check?', 'Compare the string that is signed with the string that is sent.'],
    explanation: 'A sender is a request-forgery engine that customers aim. The check only protects you if the delivery goes to the checked address, does not follow redirects and does not hand back what it found; and the signature only works if it covers exactly the bytes sent.',
    skills: ['webhooks', 'security'],
  }),
  writtenEx({
    slug: 'explain-webhook-sender',
    title: 'Explain: sending webhooks to customer URLs',
    prompt: 'In 2–3 sentences, explain what a server must do when it delivers webhooks to URLs its customers registered, beyond checking the URL once when it is saved.',
    solution:
      'At delivery it resolves the host once, refuses any internal address and connects to that vetted IP, never follows redirects, and uses a short timeout. It signs the exact body with a timestamp and event id and keeps only the status, because DNS changes, redirects and echoed responses are how attackers reach inside.',
    rubric: [
      { id: 'pin', label: 'Resolves once, vets every address and connects to the vetted IP (no re-resolving).' },
      { id: 'no-redirects', label: 'Does not follow redirects and bounds each attempt with a timeout.' },
      { id: 'why', label: 'Explains that DNS changes, redirects or echoed responses bypass a save-time check (and signs what it sends).' },
    ],
    starter: '',
    difficulty: 2,
    tier: 'core',
    hints: ['What can change between saving the URL and the 500th delivery?'],
    explanation: 'A save-time check proves the URL was safe once. Safe delivery keeps it true on every request: same address, no detours, nothing echoed back.',
    skills: ['webhooks', 'security'],
  }),
]);
