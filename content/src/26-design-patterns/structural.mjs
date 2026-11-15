import { lesson, module_, quiz, outputEx, code } from '../_lib.mjs';
import { cx, ref } from './_h.mjs';

const M = 'structural';

// ---------- Lesson: adapter-facade ----------

const adapterFacade = lesson(
  'adapter-facade',
  'Adapters & Facades',
  `
## Translating at the boundary

Web apps are full of interfaces you do not control: a legacy database returns \`user_id\` and \`'Y'\`/\`'N'\` flags, a payment provider calls it \`makeCharge\`, and a browser storage API only stores strings. Two structural patterns keep that mess at the edge of your code.

An **adapter** wraps one thing so it matches the interface your code expects. It changes the *shape*, not the behavior. A **facade** wraps *several* things behind one simpler interface, so callers make one call instead of orchestrating five subsystems.

\`\`\`js
// Adapter: provider B's API -> the { charge(amount, currency) } interface we use everywhere
function adaptProviderB(client) {
  return {
    async charge(amount, currency) {
      const res = await client.makeCharge({ amountCents: amount, currencyCode: currency });
      return { ok: res.status === 'OK', id: res.ref };
    },
  };
}

// Facade: one call hides three subsystems
function createQuoteFacade({ pricing, shipping, tax }) {
  return {
    quote(items, zip) {
      const subtotal = pricing.subtotal(items);
      const ship = shipping.cost(items, zip);
      return { subtotal, total: subtotal + ship + tax.forZip(zip, subtotal) };
    },
  };
}
\`\`\`

Walk through the adapter. Our app speaks \`charge(amount, currency)\` and expects \`{ ok, id }\`. Provider B wants a single options object and answers with \`status\` and \`ref\`. The adapter renames on the way in, translates on the way out, and exposes exactly our interface. Swapping providers later means writing a new adapter. Nothing else changes.

The facade does not translate anything. It sequences calls and combines results, so a route handler calls \`quote(items, zip)\` instead of knowing that tax depends on the subtotal.

### Common mistakes

- **Leaking the foreign shape.** Returning the provider's raw response "just this once" spreads \`status === 'OK'\` checks through the codebase.
- **Adding business rules to an adapter.** Adapters translate. If it starts deciding discounts, it has become a service.
- **God facades.** A facade with 40 methods is just the whole subsystem again; keep it focused on one use case.
`,
  [
    quiz({
      slug: 'quiz-adapter-vs-facade',
      prompt: 'Your app expects `storage.load(key)` but the only API available is `localStorage.getItem(key)` returning JSON strings. Which pattern fits best?',
      options: [
        'Adapter: wrap the existing API so it matches the interface your code expects',
        'Facade: combine several storage subsystems behind one simpler call for the app',
        'Observer: notify listeners when storage changes',
        'Singleton: make one global storage object',
      ],
      answer: 0,
      hints: ['Is the problem a wrong shape, or too many subsystems?'],
      skills: ['design-patterns'],
      explanation:
        'One existing interface has the wrong shape (names, string-only values), and an adapter translates it. A facade simplifies several collaborators at once, which is not the problem here.',
    }),
    quiz({
      slug: 'quiz-adapter-location',
      prompt: 'Where should the code that converts a third-party API response into your domain shape usually live?',
      options: [
        'In one adapter module at the boundary, so the rest of the app only sees your shape',
        'Inline in every component that needs the data, so each one can shape it as it likes',
        'In the database schema',
        'Nowhere; use the third-party shape everywhere',
      ],
      answer: 0,
      hints: ['How many places should change when the provider renames a field?'],
      explanation:
        'Concentrating translation at the boundary means a provider change touches exactly one module. Inline conversions duplicate the knowledge, and using the foreign shape everywhere couples the whole app to someone else\'s API.',
    }),
    outputEx({
      slug: 'output-adapter',
      code: code`
        const legacy = { user_id: 7, full_name: 'Ada Lovelace', is_active: 'N' };
        const adapt = (u) => ({ id: u.user_id, name: u.full_name, active: u.is_active === 'Y' });
        const user = adapt(legacy);
        console.log(user.id, user.name, user.active);
        console.log(Object.keys(user).join(','));
      `,
      hints: ["Compare 'N' with 'Y'."],
      explanation:
        'The adapter renames keys and converts the Y/N flag into a real boolean, so `active` is false for "N". Only the three domain keys exist on the result; the legacy names never leak past the adapter.',
    }),
    cx({
      slug: 'adapt-legacy-user',
      title: 'Adapt a legacy user row',
      fn: 'adaptLegacyUser',
      sig: 'adaptLegacyUser(row)',
      prompt:
        "Export `adaptLegacyUser(row)`. The legacy row is `{ user_id, full_name, email_addr, is_active, signup_ts }` where `is_active` is `'Y'` or `'N'` and `signup_ts` is epoch SECONDS. Return `{ id, name, email, active, signedUpAt }` with `email` trimmed and lowercased, `active` a boolean, and `signedUpAt` an ISO string (`new Date(seconds * 1000).toISOString()`).",
      solution: code`
        export function adaptLegacyUser(row) {
          return {
            id: row.user_id,
            name: row.full_name,
            email: row.email_addr.trim().toLowerCase(),
            active: row.is_active === 'Y',
            signedUpAt: new Date(row.signup_ts * 1000).toISOString(),
          };
        }
      `,
      tests: [
        ['active user', "assert.deepStrictEqual(mod.adaptLegacyUser({ user_id: 1, full_name: 'Ada', email_addr: ' ADA@X.IO ', is_active: 'Y', signup_ts: 0 }), { id: 1, name: 'Ada', email: 'ada@x.io', active: true, signedUpAt: '1970-01-01T00:00:00.000Z' });"],
        ['inactive user', "const u = mod.adaptLegacyUser({ user_id: 2, full_name: 'Bo', email_addr: 'bo@x.io', is_active: 'N', signup_ts: 1700000000 }); assert.equal(u.active, false); assert.equal(u.signedUpAt, '2023-11-14T22:13:20.000Z');"],
        ['no legacy keys leak', "const u = mod.adaptLegacyUser({ user_id: 3, full_name: 'C', email_addr: 'c@x', is_active: 'Y', signup_ts: 1, extra: 'x' }); assert.deepStrictEqual(Object.keys(u).sort(), ['active', 'email', 'id', 'name', 'signedUpAt']);"],
      ],
      nudge: "Map each legacy field to one domain field; only email and the two derived values need converting.",
      hint: 'Build a brand-new object literal with exactly the five domain keys.',
      why: 'Building the output explicitly (rather than spreading the row and deleting keys) guarantees that only domain fields exist downstream. Converting Y/N and seconds at the boundary means no other module ever has to remember the legacy encodings.',
    }),
    cx({
      slug: 'adapt-weather',
      title: 'Adapt a weather API payload',
      fn: 'adaptWeather',
      sig: 'adaptWeather(payload)',
      prompt:
        'Export `adaptWeather(payload)`. The API returns `{ name, main: { temp_k }, wind: { speed_mps }, weather: [{ description }] }`. Return `{ city, celsius, windKph, summary }` where celsius = temp_k - 273.15 rounded to 1 decimal, windKph = speed_mps * 3.6 rounded to the nearest integer, and summary is the first weather description, or `\'unknown\'` when the array is missing or empty.',
      solution: code`
        export function adaptWeather(payload) {
          return {
            city: payload.name,
            celsius: Math.round((payload.main.temp_k - 273.15) * 10) / 10,
            windKph: Math.round(payload.wind.speed_mps * 3.6),
            summary: payload.weather?.[0]?.description ?? 'unknown',
          };
        }
      `,
      tests: [
        ['converts units', "assert.deepStrictEqual(mod.adaptWeather({ name: 'Oslo', main: { temp_k: 283.15 }, wind: { speed_mps: 5 }, weather: [{ description: 'rain' }] }), { city: 'Oslo', celsius: 10, windKph: 18, summary: 'rain' });"],
        ['rounding', "const w = mod.adaptWeather({ name: 'X', main: { temp_k: 300 }, wind: { speed_mps: 2.5 }, weather: [{ description: 'sun' }, { description: 'haze' }] }); assert.equal(w.celsius, 26.9); assert.equal(w.windKph, 9); assert.equal(w.summary, 'sun');"],
        ['missing descriptions', "assert.equal(mod.adaptWeather({ name: 'Y', main: { temp_k: 273.15 }, wind: { speed_mps: 0 }, weather: [] }).summary, 'unknown'); assert.equal(mod.adaptWeather({ name: 'Y', main: { temp_k: 273.15 }, wind: { speed_mps: 0 } }).summary, 'unknown');"],
      ],
      nudge: "Convert each unit on its own: Kelvin minus 273.15 for Celsius, metres per second times 3.6 for km/h.",
      hint: 'Optional chaining plus `??` handles both a missing and an empty weather array.',
      why: 'Units and nesting are the two most common mismatches between an API and a UI. The adapter flattens the payload and converts units once, so components can render `celsius` without knowing Kelvin exists.',
    }),
    cx({
      slug: 'storage-adapter',
      title: 'Adapt a string-only storage API',
      fn: 'createStorageAdapter',
      sig: 'createStorageAdapter(raw)',
      prompt:
        'Export `createStorageAdapter(raw)`. `raw` behaves like localStorage: `getItem(key)` returns a string or null, `setItem(key, string)`, `removeItem(key)`. Return `{ load(key, fallback), save(key, value), remove(key) }`: save stores `JSON.stringify(value)`; load parses the stored JSON, returning `fallback` when the key is missing OR the stored text is not valid JSON.',
      solution: code`
        export function createStorageAdapter(raw) {
          return {
            load(key, fallback) {
              const text = raw.getItem(key);
              if (text === null) return fallback;
              try {
                return JSON.parse(text);
              } catch {
                return fallback;
              }
            },
            save(key, value) { raw.setItem(key, JSON.stringify(value)); },
            remove(key) { raw.removeItem(key); },
          };
        }
      `,
      tests: [
        ['round-trips structured values', "const m = new Map(); const raw = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; const s = mod.createStorageAdapter(raw); s.save('prefs', { theme: 'dark', n: [1, 2] }); assert.equal(m.get('prefs'), '{\"theme\":\"dark\",\"n\":[1,2]}'); assert.deepStrictEqual(s.load('prefs', null), { theme: 'dark', n: [1, 2] });"],
        ['missing key gives fallback', "const raw = { getItem: () => null, setItem() {}, removeItem() {} }; assert.deepStrictEqual(mod.createStorageAdapter(raw).load('x', { a: 1 }), { a: 1 });"],
        ['corrupt JSON gives fallback', "const raw = { getItem: () => '{not json', setItem() {}, removeItem() {} }; assert.equal(mod.createStorageAdapter(raw).load('x', 'dflt'), 'dflt');"],
        ['stored falsy values survive', "const m = new Map(); const raw = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; const s = mod.createStorageAdapter(raw); s.save('n', 0); s.save('f', false); assert.equal(s.load('n', 5), 0); assert.equal(s.load('f', true), false); s.remove('n'); assert.equal(s.load('n', 5), 5);"],
      ],
      nudge: "Two situations return the fallback: getItem gave null, or the stored text does not parse.",
      hint: 'Check for null first, then JSON.parse inside try/catch.',
      why: 'The adapter upgrades a strings-only API into a typed-value API and absorbs its failure modes (missing keys, corrupt data written by an older version). Checking `=== null` instead of truthiness is what keeps stored 0 and false from being mistaken for "missing".',
    }),
    cx({
      slug: 'promisify',
      title: 'Adapt a callback API to promises',
      fn: 'promisify',
      sig: 'promisify(fn)',
      prompt:
        'Export `promisify(fn)` that adapts a Node-style function (last argument is a callback `(err, value)`) into one returning a promise. The returned function forwards all its arguments, resolves with `value`, and rejects with `err` when err is truthy.',
      solution: code`
        export function promisify(fn) {
          return (...args) =>
            new Promise((resolve, reject) => {
              fn(...args, (err, value) => (err ? reject(err) : resolve(value)));
            });
        }
      `,
      tests: [
        ['resolves with the value', 'const add = (a, b, cb) => cb(null, a + b); assert.equal(await mod.promisify(add)(2, 3), 5);'],
        ['rejects with the error', "const fail = (cb) => cb(new Error('boom')); await assert.rejects(mod.promisify(fail)(), { message: 'boom' });"],
        ['falsy values resolve', 'const zero = (cb) => cb(null, 0); assert.equal(await mod.promisify(zero)(), 0);'],
      ],
      hint: 'Return a function that returns `new Promise(...)` and appends a callback to the forwarded args.',
      why: 'promisify is an adapter between two calling conventions: callers get the promise interface the rest of the app uses, while the wrapped function keeps its callback signature. It is also a higher-order function, which shows how often structural patterns in JS are just functions wrapping functions.',
      skills: ['higher-order-functions', 'design-patterns'],
    }),
    cx({
      slug: 'payment-adapter',
      title: 'Adapt a second payment provider',
      fn: 'adaptProviderB',
      sig: 'adaptProviderB(client)',
      prompt: code`
        Your app's payment interface is \`charge(amountCents, currency)\` resolving to \`{ ok: true, id }\` or \`{ ok: false, reason }\`.
        Provider B's client has \`async makeCharge({ amount, currencyCode })\` where amount is in WHOLE UNITS (dollars, as a number with 2 decimals) and currencyCode is uppercase.
        It resolves \`{ status: 'OK', ref }\` or \`{ status: 'DECLINED', message }\`.
        Export \`adaptProviderB(client)\` returning \`{ charge }\` that converts cents to units (\`amountCents / 100\`), uppercases the currency, and maps the response.
      `,
      solution: code`
        export function adaptProviderB(client) {
          return {
            async charge(amountCents, currency) {
              const res = await client.makeCharge({ amount: amountCents / 100, currencyCode: currency.toUpperCase() });
              return res.status === 'OK' ? { ok: true, id: res.ref } : { ok: false, reason: res.message };
            },
          };
        }
      `,
      tests: [
        ['translates request and success', "const calls = []; const client = { makeCharge: async (req) => { calls.push(req); return { status: 'OK', ref: 'b_42' }; } }; assert.deepStrictEqual(await mod.adaptProviderB(client).charge(1999, 'usd'), { ok: true, id: 'b_42' }); assert.deepStrictEqual(calls, [{ amount: 19.99, currencyCode: 'USD' }]);"],
        ['maps declines', "const client = { makeCharge: async () => ({ status: 'DECLINED', message: 'insufficient funds' }) }; assert.deepStrictEqual(await mod.adaptProviderB(client).charge(500, 'eur'), { ok: false, reason: 'insufficient funds' });"],
        ["small amounts and mixed-case currency", "const calls = []; const client = { makeCharge: async (req) => { calls.push(req); return { status: 'OK', ref: 'r' + calls.length }; } }; const p = mod.adaptProviderB(client); assert.deepStrictEqual(await p.charge(5, 'Gbp'), { ok: true, id: 'r1' }); assert.deepStrictEqual(await p.charge(120000, 'jpy'), { ok: true, id: 'r2' }); assert.deepStrictEqual(calls, [{ amount: 0.05, currencyCode: 'GBP' }, { amount: 1200, currencyCode: 'JPY' }]);"],
      ],
      nudge: "Translate in both directions: your cents and currency into provider B's request, then its status back into your result shape.",
      hint: 'await the provider call, then build your own result object from status/ref/message.',
      why: 'With this adapter in place, checkout code written against `charge(amountCents, currency)` works with provider B unchanged. Unit and casing conversions are classic adapter work; they belong here, not sprinkled through checkout code.',
    }),
    cx({
      slug: 'quote-facade',
      title: 'A checkout quote facade',
      fn: 'createQuoteFacade',
      sig: 'createQuoteFacade({ pricing, shipping, tax })',
      prompt: code`
        Export \`createQuoteFacade({ pricing, shipping, tax })\` returning \`{ quote(items, zip) }\`. Subsystems:
        - \`pricing.unitPrice(sku)\` returns cents
        - \`shipping.cost(totalQty, zip)\` returns cents
        - \`tax.rate(zip)\` returns a fraction like 0.08
        quote returns \`{ subtotal, shipping, tax, total }\` (all cents) where subtotal = sum of unitPrice * qty for \`items: [{ sku, qty }]\`, tax = Math.round(subtotal * rate) (shipping is not taxed), total = subtotal + shipping + tax.
      `,
      solution: code`
        export function createQuoteFacade({ pricing, shipping, tax }) {
          return {
            quote(items, zip) {
              const subtotal = items.reduce((sum, i) => sum + pricing.unitPrice(i.sku) * i.qty, 0);
              const totalQty = items.reduce((sum, i) => sum + i.qty, 0);
              const ship = shipping.cost(totalQty, zip);
              const taxCents = Math.round(subtotal * tax.rate(zip));
              return { subtotal, shipping: ship, tax: taxCents, total: subtotal + ship + taxCents };
            },
          };
        }
      `,
      tests: [
        ['combines three subsystems', "const f = mod.createQuoteFacade({ pricing: { unitPrice: (s) => ({ a: 1000, b: 250 })[s] }, shipping: { cost: (q, zip) => (zip === '10001' ? q * 100 : 0) }, tax: { rate: () => 0.08 } }); assert.deepStrictEqual(f.quote([{ sku: 'a', qty: 1 }, { sku: 'b', qty: 2 }], '10001'), { subtotal: 1500, shipping: 300, tax: 120, total: 1920 });"],
        ['tax rounds and ignores shipping', "const f = mod.createQuoteFacade({ pricing: { unitPrice: () => 333 }, shipping: { cost: () => 500 }, tax: { rate: () => 0.075 } }); assert.deepStrictEqual(f.quote([{ sku: 'x', qty: 1 }], '1'), { subtotal: 333, shipping: 500, tax: 25, total: 858 });"],
        ['passes total quantity and zip to shipping', "const seen = []; const f = mod.createQuoteFacade({ pricing: { unitPrice: () => 1 }, shipping: { cost: (q, z) => { seen.push([q, z]); return 0; } }, tax: { rate: () => 0 } }); f.quote([{ sku: 'a', qty: 2 }, { sku: 'b', qty: 3 }], '94110'); assert.deepStrictEqual(seen, [[5, '94110']]);"],
      ],
      nudge: "The facade only calls the three subsystems and adds up their answers; it holds no pricing rules of its own.",
      hint: 'Compute subtotal and total quantity with reduce, then call shipping and tax.',
      why: 'The facade owns the orchestration knowledge (shipping needs the total quantity, tax applies to the subtotal only) so route handlers and UI code make one call. Each subsystem stays independently testable, and the facade itself is tested with tiny fakes.',
      skills: ['design-patterns', 'dependency-injection'],
    }),
    cx({
      slug: 'unified-event-ts',
      title: 'Adapt two webhook shapes (TS)',
      language: 'ts',
      fn: 'toPaymentEvent',
      sig: 'toPaymentEvent(raw: RawWebhook): PaymentEvent',
      starter:
        "type StripeLike = { source: 'stripe'; data: { object: { id: string; amount: number; currency: string } } };\ntype PaypalLike = { source: 'paypal'; resource: { id: string; amount: { value: string; currency_code: string } } };\nexport type RawWebhook = StripeLike | PaypalLike;\nexport type PaymentEvent = { provider: 'stripe' | 'paypal'; id: string; amountCents: number; currency: string };\n\nexport function toPaymentEvent(raw: RawWebhook): PaymentEvent {\n  // your code here\n}\n",
      prompt: code`
        Two providers send webhooks of different shapes, discriminated by \`source\`:
        - stripe: \`{ source: 'stripe', data: { object: { id, amount, currency } } }\` with amount already in cents and currency lowercase
        - paypal: \`{ source: 'paypal', resource: { id, amount: { value: '12.34', currency_code: 'USD' } } }\` with value a decimal STRING
        Export \`toPaymentEvent(raw: RawWebhook): PaymentEvent\` returning \`{ provider, id, amountCents, currency }\` with currency uppercase and amountCents an integer (\`Math.round(Number(value) * 100)\`). Any other source throws an Error \`'unsupported source'\`.
      `,
      solution: code`
        type StripeLike = { source: 'stripe'; data: { object: { id: string; amount: number; currency: string } } };
        type PaypalLike = { source: 'paypal'; resource: { id: string; amount: { value: string; currency_code: string } } };
        export type RawWebhook = StripeLike | PaypalLike;
        export type PaymentEvent = { provider: 'stripe' | 'paypal'; id: string; amountCents: number; currency: string };

        export function toPaymentEvent(raw: RawWebhook): PaymentEvent {
          switch (raw.source) {
            case 'stripe': {
              const o = raw.data.object;
              return { provider: 'stripe', id: o.id, amountCents: o.amount, currency: o.currency.toUpperCase() };
            }
            case 'paypal': {
              const r = raw.resource;
              return { provider: 'paypal', id: r.id, amountCents: Math.round(Number(r.amount.value) * 100), currency: r.amount.currency_code.toUpperCase() };
            }
            default:
              throw new Error('unsupported source');
          }
        }
      `,
      tests: [
        ['stripe', "assert.deepStrictEqual(mod.toPaymentEvent({ source: 'stripe', data: { object: { id: 'pi_1', amount: 1250, currency: 'usd' } } }), { provider: 'stripe', id: 'pi_1', amountCents: 1250, currency: 'USD' });"],
        ['paypal decimal string', "assert.deepStrictEqual(mod.toPaymentEvent({ source: 'paypal', resource: { id: 'PAY-9', amount: { value: '19.99', currency_code: 'eur' } } }), { provider: 'paypal', id: 'PAY-9', amountCents: 1999, currency: 'EUR' });"],
        ['unknown source', "assert.throws(() => mod.toPaymentEvent({ source: 'square' }), { message: 'unsupported source' });"],
      ],
      nudge: "Write one branch per provider; each branch reads only that provider's fields.",
      hint: "Switch on `raw.source`; inside each case TypeScript narrows `raw` to that provider's shape.",
      why: 'The discriminant lets one adapter function accept both foreign shapes and return a single domain event. Converting the decimal string with Math.round avoids the classic `19.99 * 100 = 1998.9999` truncation bug. The runtime default branch protects against sources the type system never saw.',
      skills: ['discriminated-unions'],
    }),
    cx({
      slug: 'notification-facade-challenge',
      title: 'Challenge: notification facade over three adapters',
      difficulty: 3,
      fn: 'createNotifier',
      sig: 'createNotifier({ email, sms, push, contacts })',
      prompt: code`
        Export \`createNotifier({ email, sms, push, contacts })\` returning \`{ notify(userId, message) }\`. The channel clients all have DIFFERENT interfaces:
        - \`email.send({ to, subject, body })\`, where subject is the first 30 characters of message
        - \`sms.text(phone, body)\`
        - \`push.publish(deviceToken, { title: 'Update', body })\`
        \`contacts.get(userId)\` returns \`{ channels: ['email', 'sms', ...], email, phone, deviceToken }\` or null.
        notify must:
        - throw an Error \`'unknown user: ' + userId\` when contacts returns null
        - try each listed channel in order; a channel whose send throws, or that is not one of the three, goes in \`failed\`; others go in \`sent\`
        - return \`{ sent: [...], failed: [...] }\`. One failing channel must not stop the others.
      `,
      solution: code`
        export function createNotifier({ email, sms, push, contacts }) {
          const senders = {
            email: (c, message) => email.send({ to: c.email, subject: message.slice(0, 30), body: message }),
            sms: (c, message) => sms.text(c.phone, message),
            push: (c, message) => push.publish(c.deviceToken, { title: 'Update', body: message }),
          };
          return {
            notify(userId, message) {
              const contact = contacts.get(userId);
              if (!contact) throw new Error('unknown user: ' + userId);
              const sent = [];
              const failed = [];
              for (const channel of contact.channels) {
                const send = Object.hasOwn(senders, channel) ? senders[channel] : null;
                try {
                  if (!send) throw new Error('unsupported channel');
                  send(contact, message);
                  sent.push(channel);
                } catch {
                  failed.push(channel);
                }
              }
              return { sent, failed };
            },
          };
        }
      `,
      tests: [
        [
          'adapts each channel interface',
          "const log = []; const n = mod.createNotifier({ email: { send: (m) => log.push(['email', m]) }, sms: { text: (p, b) => log.push(['sms', p, b]) }, push: { publish: (t, p) => log.push(['push', t, p]) }, contacts: { get: () => ({ channels: ['email', 'sms', 'push'], email: 'a@x.io', phone: '+1555', deviceToken: 'dev1' }) } }); const msg = 'Your order has shipped and will arrive Tuesday'; assert.deepStrictEqual(n.notify('u1', msg), { sent: ['email', 'sms', 'push'], failed: [] }); assert.deepStrictEqual(log, [['email', { to: 'a@x.io', subject: 'Your order has shipped and wil', body: msg }], ['sms', '+1555', msg], ['push', 'dev1', { title: 'Update', body: msg }]]);",
        ],
        [
          'one failing channel does not stop the rest',
          "const log = []; const n = mod.createNotifier({ email: { send: () => { throw new Error('smtp down'); } }, sms: { text: () => log.push('sms') }, push: { publish: () => log.push('push') }, contacts: { get: () => ({ channels: ['email', 'sms', 'push'], email: 'a', phone: 'p', deviceToken: 't' }) } }); assert.deepStrictEqual(n.notify('u1', 'hi'), { sent: ['sms', 'push'], failed: ['email'] }); assert.deepStrictEqual(log, ['sms', 'push']);",
        ],
        [
          'unsupported channels fail without crashing',
          "const n = mod.createNotifier({ email: { send() {} }, sms: { text() {} }, push: { publish() {} }, contacts: { get: () => ({ channels: ['carrier-pigeon', 'sms', 'toString'], phone: 'p' }) } }); assert.deepStrictEqual(n.notify('u', 'x'), { sent: ['sms'], failed: ['carrier-pigeon', 'toString'] });",
        ],
        [
          'unknown user',
          "const n = mod.createNotifier({ email: {}, sms: {}, push: {}, contacts: { get: () => null } }); assert.throws(() => n.notify('ghost', 'x'), { message: 'unknown user: ghost' });",
        ],
        [
          'respects the user channel order and selection',
          "const log = []; const n = mod.createNotifier({ email: { send: () => log.push('email') }, sms: { text: () => log.push('sms') }, push: { publish: () => log.push('push') }, contacts: { get: () => ({ channels: ['push', 'email'], email: 'a', deviceToken: 't' }) } }); n.notify('u', 'x'); assert.deepStrictEqual(log, ['push', 'email']);",
        ],
      ],
      hints: [
        'Build a table of tiny adapter functions, one per channel, that all take (contact, message).',
        'Loop over contact.channels with a try/catch around each send.',
        "Use Object.hasOwn on the table so names like 'toString' count as unsupported.",
      ],
      explanation:
        'Inside the facade, each channel gets a small adapter with the same `(contact, message)` signature, which turns three incompatible client APIs into one uniform loop. The facade then adds the policy callers care about: honor the user\'s channel preferences, isolate failures per channel, and report a summary. Callers write `notify(userId, msg)` and never learn that SMS takes positional arguments while push wants a payload object.',
      skills: ['design-patterns', 'error-handling'],
    }),
    cx({
      slug: 'search-facade',
      title: 'Search facade over two differently shaped sources',
      reviewOf: ref(M, 'adapter-facade', 'notification-facade-challenge'),
      fn: 'createSearch',
      sig: 'createSearch({ books, movies })',
      prompt: code`
        Export \`createSearch({ books, movies })\` returning \`{ async search(term) }\`. Sources:
        - \`await books.query(term)\` resolves \`{ items: [{ volumeInfo: { title, publishedDate } }] }\` (publishedDate like '1999-05-01')
        - \`await movies.find({ q: term })\` resolves \`{ results: [{ name, year }] }\` (year a number)
        Adapt both into \`{ kind: 'book' | 'movie', title, year }\` (book year = Number of the first 4 chars of publishedDate).
        Query both sources; return \`{ results, errors }\` where results are ALL adapted items sorted by year ascending, then title (localeCompare); errors lists the names (\`'books'\`, \`'movies'\`) of sources that rejected. A failing source must not hide the other's results.
      `,
      solution: code`
        export function createSearch({ books, movies }) {
          const sources = [
            ['books', async (term) => (await books.query(term)).items.map((i) => ({ kind: 'book', title: i.volumeInfo.title, year: Number(i.volumeInfo.publishedDate.slice(0, 4)) }))],
            ['movies', async (term) => (await movies.find({ q: term })).results.map((r) => ({ kind: 'movie', title: r.name, year: r.year }))],
          ];
          return {
            async search(term) {
              const settled = await Promise.allSettled(sources.map(([, run]) => run(term)));
              const results = [];
              const errors = [];
              settled.forEach((s, i) => (s.status === 'fulfilled' ? results.push(...s.value) : errors.push(sources[i][0])));
              results.sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));
              return { results, errors };
            },
          };
        }
      `,
      tests: [
        [
          'merges and sorts both sources',
          "const s = mod.createSearch({ books: { query: async (t) => ({ items: [{ volumeInfo: { title: 'Dune', publishedDate: '1965-08-01' } }, { volumeInfo: { title: 'Dune Messiah', publishedDate: '1969' } }] }) }, movies: { find: async ({ q }) => ({ results: [{ name: 'Dune', year: 2021 }, { name: 'Dune', year: 1984 }] }) } }); assert.deepStrictEqual(await s.search('dune'), { results: [{ kind: 'book', title: 'Dune', year: 1965 }, { kind: 'book', title: 'Dune Messiah', year: 1969 }, { kind: 'movie', title: 'Dune', year: 1984 }, { kind: 'movie', title: 'Dune', year: 2021 }], errors: [] });",
        ],
        [
          'a failing source is reported, not fatal',
          "const s = mod.createSearch({ books: { query: async () => { throw new Error('quota'); } }, movies: { find: async () => ({ results: [{ name: 'Up', year: 2009 }] }) } }); assert.deepStrictEqual(await s.search('up'), { results: [{ kind: 'movie', title: 'Up', year: 2009 }], errors: ['books'] });",
        ],
        [
          'passes the term in each source shape, ties sort by title',
          "const seen = []; const s = mod.createSearch({ books: { query: async (t) => { seen.push(['b', t]); return { items: [{ volumeInfo: { title: 'Beta', publishedDate: '2000-01-01' } }] }; } }, movies: { find: async (o) => { seen.push(['m', o]); return { results: [{ name: 'Alpha', year: 2000 }] }; } } }); const r = await s.search('x'); assert.deepStrictEqual(seen, [['b', 'x'], ['m', { q: 'x' }]]); assert.deepStrictEqual(r.results.map((i) => i.title), ['Alpha', 'Beta']);",
        ],
      ],
      hints: ['Write one adapter per source that returns already-unified items.', 'Promise.allSettled keeps one rejection from losing the other source.'],
      why: 'This is the notification facade turned around: instead of fanning one message out to many adapters, it fans one query out and merges adapted results back. The same two ideas carry it: per-source adapters produce one uniform shape, and the facade isolates failures so partial results still reach the user.',
      skills: ['design-patterns', 'async-control-flow'],
    }),
  ]
);

// ---------- Lesson: decorator-proxy ----------

const decoratorProxy = lesson(
  'decorator-proxy',
  'Decorators & Proxies',
  `
## Same interface, extra behavior

A **decorator** wraps a function or object and returns something with the *same interface* plus extra behavior: logging, timing, retries, caching, validation. Callers cannot tell the difference, so decorators stack. A **proxy** is a decorator that stands in for an object and controls *access* to it. In JavaScript, the built-in \`Proxy\` lets you intercept property reads, writes and deletes.

\`\`\`js
function withTiming(fn, clock, report) {
  return function timed(...args) {
    const start = clock();
    try {
      return fn.apply(this, args);
    } finally {
      report(fn.name, clock() - start);
    }
  };
}

let t = 0;
const fakeClock = () => (t += 5);          // each read advances 5 ms
const timedSum = withTiming(function sum(a, b) { return a + b; }, fakeClock, (name, ms) => console.log(name, ms));
timedSum(2, 3);                            // logs "sum 5", returns 5
\`\`\`

Line by line: \`withTiming\` receives the function to decorate and its dependencies, the clock and a reporting callback. The returned \`timed\` function has the same parameters and the same return value as \`fn\`. It reads the clock, delegates with \`fn.apply(this, args)\` so \`this\` and every argument pass through, and reports in a \`finally\` block so the timing is recorded even when \`fn\` throws. Because the clock is injected, the test is exact: two reads, 5 ms apart.

A validation proxy looks like this:

\`\`\`js
const guarded = new Proxy(target, {
  set(obj, key, value) {
    if (key === 'age' && !Number.isInteger(value)) throw new TypeError('age must be an integer');
    obj[key] = value;
    return true;               // set traps must return true on success
  },
});
\`\`\`

### Common mistakes

- **Dropping arguments or \`this\`.** \`(x) => fn(x)\` silently breaks two-argument functions and methods. Use rest args and \`apply\`.
- **Swallowing errors.** A logging decorator that catches and forgets an error changes behavior; rethrow.
- **Forgetting \`return true\`** in a Proxy \`set\` trap, which makes assignments throw in strict mode.
- **Timing with a real clock in tests**, which makes tests flaky. Inject it.
`,
  [
    quiz({
      slug: 'quiz-decorator-interface',
      prompt: 'What property makes decorators stackable, as in `withRetry(withLogging(fetchUser))`?',
      options: [
        'Each decorator returns something with the same interface (same arguments, same kind of result) as what it wraps',
        'Each decorator must be a class',
        'Decorators share one global registry',
        'Decorators always make functions async',
      ],
      answer: 0,
      hints: ['What does the outer decorator need to know about what it wraps?'],
      skills: ['design-patterns'],
      explanation:
        'Because a decorated function is indistinguishable from the original at the call site, another decorator can wrap it again. Classes, registries and forced async are not required; changing the interface would actually break stacking.',
    }),
    quiz({
      slug: 'quiz-proxy-use',
      prompt: 'Which job is a good fit for a JavaScript `Proxy`?',
      options: [
        'Rejecting writes of invalid values to a settings object at the moment they happen',
        'Making a loop run faster',
        'Sorting an array in place',
        'Replacing all functions in a module with arrow functions, so that `this` always binds lexically',
      ],
      answer: 0,
      hints: ['A Proxy intercepts operations on an object: get, set, delete...'],
      explanation:
        'Proxy traps intercept fundamental operations like property get/set/delete, so they can validate, log, or block access at the moment it happens. They add overhead rather than speed, and have nothing to do with sorting or rewriting code.',
    }),
    outputEx({
      slug: 'output-decorator-order',
      code: code`
        const withLog = (label, fn) => (...args) => {
          console.log('enter ' + label);
          const out = fn(...args);
          console.log('exit ' + label);
          return out;
        };
        const double = (n) => n * 2;
        const wrapped = withLog('outer', withLog('inner', double));
        console.log(wrapped(4));
      `,
      skills: ['higher-order-functions'],
      hints: ['The outer wrapper runs first and finishes last.'],
      explanation:
        'Stacked decorators nest like function calls: outer enters, then calls inner, which enters, calls double, exits, and returns to outer, which exits. Only after both have exited does the final value 8 print.',
    }),
    outputEx({
      slug: 'output-proxy-default',
      difficulty: 2,
      code: code`
        const flags = new Proxy({ darkMode: true }, {
          get(target, key) {
            return key in target ? target[key] : false;
          },
        });
        console.log(flags.darkMode, flags.betaSearch);
        flags.betaSearch = true;
        console.log(flags.betaSearch, Object.keys(flags).length);
      `,
      hints: ['There is no set trap, so assignments go straight to the target.'],
      explanation:
        'The get trap returns false for unknown keys instead of undefined, so the first line prints `true false`. With no set trap, the assignment writes through to the target; afterwards `betaSearch` is a real key, giving `true 2`.',
    }),
    cx({
      slug: 'with-logging',
      title: 'Logging decorator',
      fn: 'withLogging',
      sig: 'withLogging(fn, log)',
      prompt:
        "Export `withLogging(fn, log)` returning a function with the same behavior as `fn`. Before calling it, push `'call ' + fn.name + '(' + args.map(a => JSON.stringify(a)).join(', ') + ')'` via `log(line)`. After it returns, log `'return ' + JSON.stringify(result)`. If fn throws, log `'throw ' + err.message` and rethrow the SAME error. Preserve `this`.",
      solution: code`
        export function withLogging(fn, log) {
          return function (...args) {
            log('call ' + fn.name + '(' + args.map((a) => JSON.stringify(a)).join(', ') + ')');
            try {
              const result = fn.apply(this, args);
              log('return ' + JSON.stringify(result));
              return result;
            } catch (err) {
              log('throw ' + err.message);
              throw err;
            }
          };
        }
      `,
      tests: [
        ['logs call and return', "const lines = []; const add = mod.withLogging(function add(a, b) { return a + b; }, (l) => lines.push(l)); assert.equal(add(2, 3), 5); assert.deepStrictEqual(lines, ['call add(2, 3)', 'return 5']);"],
        ['logs and rethrows the same error', "const lines = []; const err = new Error('nope'); const f = mod.withLogging(function boom() { throw err; }, (l) => lines.push(l)); assert.throws(() => f('x'), (e) => e === err); assert.deepStrictEqual(lines, ['call boom(\"x\")', 'throw nope']);"],
        ['preserves this for methods', "const lines = []; const obj = { base: 10, get: mod.withLogging(function get(n) { return this.base + n; }, (l) => lines.push(l)) }; assert.equal(obj.get(1), 11);"],
      ],
      hints: ["The wrapper logs, calls the original, logs again, and returns what the original returned.", 'Return a regular `function` (not an arrow) so it receives the caller\'s `this`, then use fn.apply(this, args).'],
      why: 'A decorator must be invisible to callers: same arguments, same result, same exception, same `this`. Rethrowing the original error object (rather than a new one) keeps stack traces and error types intact for code further up.',
      skills: ['higher-order-functions', 'design-patterns'],
    }),
    cx({
      slug: 'with-timing',
      title: 'Timing decorator with an injected clock',
      fn: 'withTiming',
      sig: 'withTiming(fn, clock, report)',
      prompt:
        'Export `withTiming(fn, clock, report)`. The returned function reads `clock()` before and after calling `fn`, then calls `report(fn.name, elapsed)`. It returns fn\'s result, and must report even when fn throws (then rethrow). Call the clock exactly twice per invocation.',
      solution: code`
        export function withTiming(fn, clock, report) {
          return function (...args) {
            const start = clock();
            try {
              return fn.apply(this, args);
            } finally {
              report(fn.name, clock() - start);
            }
          };
        }
      `,
      tests: [
        ['reports elapsed time from the fake clock', "let t = 100; const reports = []; const f = mod.withTiming(function work(x) { return x * 2; }, () => (t += 7), (n, ms) => reports.push([n, ms])); assert.equal(f(21), 42); assert.deepStrictEqual(reports, [['work', 7]]);"],
        ['reports on throw, then rethrows', "const times = [0, 30]; let i = 0; const reports = []; const f = mod.withTiming(function bad() { throw new Error('x'); }, () => times[i++], (n, ms) => reports.push([n, ms])); assert.throws(() => f(), { message: 'x' }); assert.deepStrictEqual(reports, [['bad', 30]]);"],
        ['exactly two clock reads per call', 'let reads = 0; const f = mod.withTiming(function noop() {}, () => { reads++; return 0; }, () => {}); f(); f(); assert.equal(reads, 4);'],
      ],
      nudge: "Read the clock once before and once after the call, whether fn returns or throws.",
      hint: 'try { return fn.apply(this, args) } finally { report(...) } runs the report on both paths.',
      why: '`finally` is what makes this decorator honest: slow failures are often the most important timings to record. The injected clock turns a nondeterministic measurement into an exact assertion (7 ms), and counting clock reads pins the contract.',
      skills: ['higher-order-functions', 'dependency-injection'],
    }),
    cx({
      slug: 'with-retry',
      title: 'Retry decorator for async functions',
      fn: 'withRetry',
      sig: 'withRetry(fn, attempts)',
      prompt:
        'Export `withRetry(fn, attempts)` where fn is async. The returned async function calls fn with the same arguments; if it rejects, try again, up to `attempts` calls in total. Resolve with the first success; if every attempt fails, reject with the LAST error. No delays.',
      solution: code`
        export function withRetry(fn, attempts) {
          return async function (...args) {
            let lastError;
            for (let i = 0; i < attempts; i++) {
              try {
                return await fn.apply(this, args);
              } catch (err) {
                lastError = err;
              }
            }
            throw lastError;
          };
        }
      `,
      tests: [
        ['succeeds after failures', "let calls = 0; const flaky = async (x) => { calls++; if (calls < 3) throw new Error('fail ' + calls); return x + '!'; }; assert.equal(await mod.withRetry(flaky, 3)('ok'), 'ok!'); assert.equal(calls, 3);"],
        ['rejects with the last error after all attempts', "let calls = 0; const bad = async () => { calls++; throw new Error('fail ' + calls); }; await assert.rejects(mod.withRetry(bad, 2)(), { message: 'fail 2' }); assert.equal(calls, 2);"],
        ['stops at the first success', 'let calls = 0; const good = async () => { calls++; return 1; }; assert.equal(await mod.withRetry(good, 5)(), 1); assert.equal(calls, 1);'],
      ],
      nudge: "Keep the most recent error in a variable so you can throw it after the last attempt.",
      hint: 'Loop up to attempts times; `return await fn(...)` inside try exits on the first success.',
      why: 'Note `return await` inside the try: without await, a rejected promise would escape the try/catch and skip the retry. Rejecting with the last error gives callers the most recent failure reason. Real retry decorators add backoff with an injected scheduler; the control flow stays identical.',
      skills: ['async-control-flow', 'error-handling'],
    }),
    cx({
      slug: 'with-validation',
      title: 'Validation decorator',
      fn: 'withValidation',
      sig: 'withValidation(fn, validate)',
      prompt:
        'Export `withValidation(fn, validate)`. Before calling fn, call `validate(...args)`. If it returns a non-empty string, throw a `TypeError` with that message and do NOT call fn. Otherwise return fn\'s result.',
      solution: code`
        export function withValidation(fn, validate) {
          return function (...args) {
            const problem = validate(...args);
            if (typeof problem === 'string' && problem.length > 0) throw new TypeError(problem);
            return fn.apply(this, args);
          };
        }
      `,
      tests: [
        ['valid input passes through', "const div = mod.withValidation((a, b) => a / b, (a, b) => (b === 0 ? 'divide by zero' : null)); assert.equal(div(10, 4), 2.5);"],
        ['invalid input throws TypeError without calling fn', "let called = false; const f = mod.withValidation(() => { called = true; }, () => 'bad input'); assert.throws(() => f(1), (e) => e instanceof TypeError && e.message === 'bad input'); assert.equal(called, false);"],
        ['empty string means valid', "const f = mod.withValidation((x) => x + 1, () => ''); assert.equal(f(1), 2);"],
      ],
      nudge: "Call validate first and look at what it returned before deciding whether to call fn.",
      hint: 'Only a non-empty string counts as a validation failure.',
      why: 'Separating validation from the core function keeps both small and lets the same validator guard several functions. Failing before the call matters: the wrapped function never sees inputs that violate its contract.',
      skills: ['crud-validation', 'higher-order-functions'],
    }),
    cx({
      slug: 'validating-proxy',
      title: 'Validating proxy for a settings object',
      fn: 'createSettings',
      sig: 'createSettings(schema, initial = {})',
      prompt: code`
        Export \`createSettings(schema, initial = {})\` returning a Proxy over a copy of \`initial\`. \`schema\` maps key to a typeof string, e.g. \`{ theme: 'string', fontSize: 'number' }\`.
        - setting a key not in the schema throws an Error \`'unknown setting: ' + key\`
        - setting a value whose typeof does not match throws a TypeError \`key + ' must be ' + type\`
        - deleting any key throws an Error \`'cannot delete ' + key\`
        - valid writes are stored; reads work normally
        Validate \`initial\` the same way at creation.
      `,
      solution: code`
        export function createSettings(schema, initial = {}) {
          const check = (key, value) => {
            if (!Object.hasOwn(schema, key)) throw new Error('unknown setting: ' + String(key));
            if (typeof value !== schema[key]) throw new TypeError(String(key) + ' must be ' + schema[key]);
          };
          const target = {};
          for (const [k, v] of Object.entries(initial)) {
            check(k, v);
            target[k] = v;
          }
          return new Proxy(target, {
            set(obj, key, value) {
              check(key, value);
              obj[key] = value;
              return true;
            },
            deleteProperty(obj, key) {
              throw new Error('cannot delete ' + String(key));
            },
          });
        }
      `,
      tests: [
        ['valid writes and reads', "const s = mod.createSettings({ theme: 'string', fontSize: 'number' }, { theme: 'light' }); s.fontSize = 14; s.theme = 'dark'; assert.equal(s.theme, 'dark'); assert.equal(s.fontSize, 14);"],
        ['wrong type', "const s = mod.createSettings({ fontSize: 'number' }); assert.throws(() => { s.fontSize = '14'; }, (e) => e instanceof TypeError && e.message === 'fontSize must be number');"],
        ['unknown key and delete', "const s = mod.createSettings({ theme: 'string' }, { theme: 'x' }); assert.throws(() => { s.colour = 'red'; }, { message: 'unknown setting: colour' }); assert.throws(() => { delete s.theme; }, { message: 'cannot delete theme' }); assert.equal(s.theme, 'x');"],
        ['initial values are validated and copied', "assert.throws(() => mod.createSettings({ n: 'number' }, { n: 'one' }), TypeError); const init = { n: 1 }; const s = mod.createSettings({ n: 'number' }, init); s.n = 2; assert.equal(init.n, 1);"],
      ],
      hints: ['Write one `check(key, value)` helper and use it for initial values and in the set trap.', 'Remember the set trap must return true.'],
      why: 'The proxy enforces the schema at the moment of assignment, so invalid settings can never exist, not even briefly, instead of being caught later during a save. Copying `initial` keeps the caller\'s object out of the proxy\'s control, and blocking delete keeps every schema key present once set.',
      skills: ['design-patterns', 'crud-validation'],
    }),
    cx({
      slug: 'access-proxy',
      title: 'Access-control proxy for a service',
      fn: 'withAccessControl',
      sig: 'withAccessControl(service, user, rules)',
      prompt:
        "Export `withAccessControl(service, user, rules)` returning a Proxy. `rules` maps method name to the list of roles allowed to call it, e.g. `{ deleteUser: ['admin'], listUsers: ['admin', 'support'] }`. When a method in `rules` is READ through the proxy and `user.role` is not allowed, the read throws an Error `'forbidden: ' + name`. Methods not in rules, and non-function properties, pass through. Allowed methods must still work with `this` bound to the original service.",
      solution: code`
        export function withAccessControl(service, user, rules) {
          return new Proxy(service, {
            get(target, key, receiver) {
              const value = Reflect.get(target, key, receiver);
              if (typeof value !== 'function') return value;
              if (Object.hasOwn(rules, key) && !rules[key].includes(user.role)) throw new Error('forbidden: ' + String(key));
              return value.bind(target);
            },
          });
        }
      `,
      tests: [
        ['allowed role can call', "const svc = { users: ['a', 'b'], listUsers() { return this.users.length; } }; const p = mod.withAccessControl(svc, { role: 'support' }, { listUsers: ['admin', 'support'] }); assert.equal(p.listUsers(), 2);"],
        ['forbidden role is blocked', "let deleted = false; const svc = { deleteUser() { deleted = true; } }; const p = mod.withAccessControl(svc, { role: 'support' }, { deleteUser: ['admin'] }); assert.throws(() => p.deleteUser('x'), { message: 'forbidden: deleteUser' }); assert.equal(deleted, false);"],
        ['unlisted methods and data pass through', "const svc = { name: 'users', ping() { return 'pong'; } }; const p = mod.withAccessControl(svc, { role: 'guest' }, { deleteUser: ['admin'] }); assert.equal(p.ping(), 'pong'); assert.equal(p.name, 'users');"],
      ],
      nudge: "The check belongs in the get trap, because reading a forbidden method is what must throw.",
      hint: 'In the get trap, look up the value, then check rules only when it is a function.',
      why: 'The proxy keeps authorization out of the service itself: the service stays a plain object, and the access policy is declared as data. Binding to the original target matters because the proxy, not the service, would otherwise be `this` inside methods. This mirrors how route-level guards wrap handlers in a real API.',
      skills: ['authorization', 'design-patterns'],
    }),
    cx({
      slug: 'with-fallback-ts',
      title: 'Generic fallback decorator (TS)',
      language: 'ts',
      fn: 'withFallback',
      sig: 'withFallback<A extends unknown[], R>(fn: (...args: A) => R, fallback: (err: unknown, ...args: A) => R): (...args: A) => R',
      prompt:
        'Export `withFallback<A extends unknown[], R>(fn: (...args: A) => R, fallback: (err: unknown, ...args: A) => R): (...args: A) => R`. The returned function calls fn; if fn throws, it returns `fallback(err, ...args)` instead. Generic parameters must carry fn\'s argument and return types through unchanged.',
      solution: code`
        export function withFallback<A extends unknown[], R>(fn: (...args: A) => R, fallback: (err: unknown, ...args: A) => R): (...args: A) => R {
          return (...args: A): R => {
            try {
              return fn(...args);
            } catch (err) {
              return fallback(err, ...args);
            }
          };
        }
      `,
      tests: [
        ['returns fn result when it succeeds', "const parse = mod.withFallback((s) => JSON.parse(s), () => null); assert.deepStrictEqual(parse('{\"a\":1}'), { a: 1 });"],
        ['uses fallback with error and args', "const parse = mod.withFallback((s) => JSON.parse(s), (err, s) => ({ bad: s, isSyntax: err instanceof SyntaxError })); assert.deepStrictEqual(parse('{oops'), { bad: '{oops', isSyntax: true });"],
        ["fallback only runs on failure and receives every argument", "let fb = 0; const add = mod.withFallback((a, b) => a + b, () => { fb++; return -1; }); assert.equal(add(2, 3), 5); assert.equal(fb, 0); const boom = mod.withFallback((a, b) => { throw new Error(a + b); }, (err, a, b) => err.message + ':' + a + ',' + b); assert.equal(boom('x', 'y'), 'xy:x,y');"],
      ],
      nudge: "Call fn inside try; in catch, call fallback with the error first and then the same arguments.",
      hint: 'The body is a try/catch; the generics only describe types.',
      why: '`A extends unknown[]` captures the whole parameter list as a tuple type, so the decorated function has exactly the original signature, which is what makes a typed decorator stackable. Passing the original args to the fallback lets it produce context-aware defaults.',
      skills: ['generics', 'error-handling'],
    }),
    cx({
      slug: 'circuit-breaker-challenge',
      title: 'Challenge: circuit breaker decorator',
      difficulty: 3,
      fn: 'withCircuitBreaker',
      sig: 'withCircuitBreaker(fn, { threshold, cooldownMs, clock })',
      prompt: code`
        Export \`withCircuitBreaker(fn, { threshold, cooldownMs, clock })\`. fn is async. The returned async function has a \`state()\` method returning \`'closed' | 'open' | 'half-open'\`.
        - closed: calls go through. Each failure increments a consecutive-failure count (a success resets it to 0). When the count reaches \`threshold\`, the circuit opens, recording \`openedAt = clock()\`, and that call still rejects with fn's error.
        - open: calls reject immediately with an Error \`'circuit open'\` WITHOUT calling fn, until \`clock() - openedAt >= cooldownMs\`; then the state is half-open.
        - half-open: the next call is a trial. Success closes the circuit (count 0) and resolves. Failure reopens it with a new openedAt and rejects with fn's error.
        \`state()\` must report half-open as soon as the cooldown has elapsed, even before a call.
      `,
      solution: code`
        export function withCircuitBreaker(fn, { threshold, cooldownMs, clock }) {
          let failures = 0;
          let openedAt = null;
          const state = () => (openedAt === null ? 'closed' : clock() - openedAt >= cooldownMs ? 'half-open' : 'open');
          async function guarded(...args) {
            const current = state();
            if (current === 'open') throw new Error('circuit open');
            try {
              const result = await fn.apply(this, args);
              failures = 0;
              openedAt = null;
              return result;
            } catch (err) {
              failures += 1;
              if (current === 'half-open' || failures >= threshold) openedAt = clock();
              throw err;
            }
          }
          guarded.state = state;
          return guarded;
        }
      `,
      tests: [
        [
          'opens after threshold consecutive failures',
          "let now = 0; let calls = 0; const f = mod.withCircuitBreaker(async () => { calls++; throw new Error('down'); }, { threshold: 2, cooldownMs: 100, clock: () => now }); await assert.rejects(f(), { message: 'down' }); assert.equal(f.state(), 'closed'); await assert.rejects(f(), { message: 'down' }); assert.equal(f.state(), 'open'); await assert.rejects(f(), { message: 'circuit open' }); assert.equal(calls, 2);",
        ],
        [
          'a success resets the failure count',
          "let fail = true; const f = mod.withCircuitBreaker(async () => { if (fail) throw new Error('x'); return 'ok'; }, { threshold: 2, cooldownMs: 10, clock: () => 0 }); await assert.rejects(f()); fail = false; assert.equal(await f(), 'ok'); fail = true; await assert.rejects(f(), { message: 'x' }); assert.equal(f.state(), 'closed');",
        ],
        [
          'half-open after cooldown, success closes',
          "let now = 0; let fail = true; const f = mod.withCircuitBreaker(async (v) => { if (fail) throw new Error('x'); return v; }, { threshold: 1, cooldownMs: 50, clock: () => now }); await assert.rejects(f(1)); now = 49; assert.equal(f.state(), 'open'); now = 50; assert.equal(f.state(), 'half-open'); fail = false; assert.equal(await f(7), 7); assert.equal(f.state(), 'closed');",
        ],
        [
          'half-open failure reopens with a new openedAt',
          "let now = 0; let calls = 0; const f = mod.withCircuitBreaker(async () => { calls++; throw new Error('still down'); }, { threshold: 3, cooldownMs: 100, clock: () => now }); for (let i = 0; i < 3; i++) await assert.rejects(f()); now = 100; await assert.rejects(f(), { message: 'still down' }); assert.equal(f.state(), 'open'); now = 150; await assert.rejects(f(), { message: 'circuit open' }); now = 200; assert.equal(f.state(), 'half-open'); assert.equal(calls, 4);",
        ],
        [
          'arguments pass through',
          "const f = mod.withCircuitBreaker(async (a, b) => a + b, { threshold: 1, cooldownMs: 1, clock: () => 0 }); assert.equal(await f(2, 3), 5);",
        ],
      ],
      hints: [
        'Store only `failures` and `openedAt`; derive the state from them and the clock.',
        'Decide the state once at the start of each call, before awaiting fn.',
        'In the catch block, reopen when the call was a half-open trial OR failures reached threshold.',
      ],
      explanation:
        'A circuit breaker is a stateful decorator: callers still see "an async function that resolves or rejects", but a struggling dependency stops receiving traffic it cannot handle, and callers fail fast instead of waiting on timeouts. Deriving the state from `openedAt` and the injected clock (instead of storing a state string and running a timer) keeps it deterministic and makes the cooldown boundary testable to the millisecond. The half-open trial is the subtle part: one failure there must reopen immediately, regardless of the threshold.',
      skills: ['design-patterns', 'error-handling'],
    }),
    cx({
      slug: 'rate-limit-decorator',
      title: 'Fixed-window rate limit decorator',
      reviewOf: ref(M, 'decorator-proxy', 'circuit-breaker-challenge'),
      fn: 'withRateLimit',
      sig: 'withRateLimit(fn, { limit, windowMs, clock })',
      prompt: code`
        Export \`withRateLimit(fn, { limit, windowMs, clock })\`. Time is divided into fixed windows: a call at time t belongs to window \`Math.floor(t / windowMs)\`.
        The returned function calls fn (passing args and \`this\` through) for at most \`limit\` calls per window; extra calls in the same window throw an Error \`'rate limited'\` WITHOUT calling fn. A new window resets the count. Add a \`remaining()\` method returning how many calls are left in the current window.
        Calls that reach fn count toward the limit even if fn throws.
      `,
      solution: code`
        export function withRateLimit(fn, { limit, windowMs, clock }) {
          let windowId = null;
          let used = 0;
          const sync = () => {
            const id = Math.floor(clock() / windowMs);
            if (id !== windowId) { windowId = id; used = 0; }
          };
          function limited(...args) {
            sync();
            if (used >= limit) throw new Error('rate limited');
            used += 1;
            return fn.apply(this, args);
          }
          limited.remaining = () => { sync(); return limit - used; };
          return limited;
        }
      `,
      tests: [
        ['blocks beyond the limit in one window', "let now = 0; let calls = 0; const f = mod.withRateLimit((x) => { calls++; return x; }, { limit: 2, windowMs: 1000, clock: () => now }); assert.equal(f('a'), 'a'); assert.equal(f('b'), 'b'); assert.throws(() => f('c'), { message: 'rate limited' }); assert.equal(calls, 2); assert.equal(f.remaining(), 0);"],
        ['new window resets', "let now = 999; const f = mod.withRateLimit(() => 1, { limit: 1, windowMs: 1000, clock: () => now }); f(); assert.throws(() => f()); now = 1000; assert.equal(f.remaining(), 1); assert.equal(f(), 1);"],
        ['failures still count', "const f = mod.withRateLimit(() => { throw new Error('x'); }, { limit: 1, windowMs: 10, clock: () => 0 }); assert.throws(() => f(), { message: 'x' }); assert.throws(() => f(), { message: 'rate limited' });"],
        ['this passes through', "const obj = { n: 3, get: mod.withRateLimit(function () { return this.n; }, { limit: 5, windowMs: 10, clock: () => 0 }) }; assert.equal(obj.get(), 3);"],
      ],
      nudge: "You need two pieces of state: which window you are in and how many calls it has used.",
      hint: 'Compute the window id from the clock on every call and reset the counter when it changes.',
      why: 'Like the circuit breaker, this is a stateful decorator whose state machine is driven by an injected clock: the window id is derived from time rather than reset by a timer. It differs in policy: it protects the callee from too many calls regardless of success, while the breaker reacts to failures.',
      skills: ['higher-order-functions', 'closures'],
    }),
  ]
);

export default module_(M, 'Structural Patterns', [adapterFacade, decoratorProxy]);
