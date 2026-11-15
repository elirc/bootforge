import { lesson, module_, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { cx, ref } from './_h.mjs';
import systemsView from './systems-view.mjs';

const M = 'refactoring';

// ---------- Lesson: identify-patterns ----------

const identify = lesson(
  'identify-patterns',
  'Recognizing Patterns in Real Code',
  `
## Name it, then decide whether you need it

Patterns are vocabulary. Once you can say "that's an adapter" or "this wants a strategy", design discussions get shorter and code reviews get sharper. The skill this lesson drills is **recognition**: reading a requirement or a snippet and naming the pattern that fits, along with the cheapest version of it.

A quick field guide:

| You see... | Pattern | Cheapest JS form |
|---|---|---|
| "Make this third-party API look like ours" | Adapter | a function returning an object with our method names |
| "One call should do the five-step dance" | Facade | a function that orchestrates collaborators |
| "Add logging/retries/timing without touching it" | Decorator | a higher-order function |
| "Pick an algorithm at runtime" | Strategy | an object of functions |
| "Tell everyone who cares when X changes" | Observer | subscribe returning unsubscribe |
| "Undo that" | Command | objects with execute/undo |
| "Only these status changes are legal" | State machine | a transition table |
| "Hide where data lives" | Repository | an object with create/find/update |
| "Something should be there, but do nothing" | Null object | an object with no-op methods |

A worked example. Requirement: *"Charges go through Stripe for USD and through Adyen for EUR; every charge must be logged; the checkout code should not care which provider ran."* Read it phrase by phrase. "Stripe ... Adyen" with different APIs means one **adapter** per provider so both expose \`charge(amountCents, currency)\`. "For USD ... for EUR" is a runtime choice, so a **strategy** (a routing function) picks the adapter. "Every charge must be logged" without touching providers is a **decorator**, or a log call in the gateway itself. "Checkout should not care" is the payoff of the shared interface. Three small patterns, maybe 30 lines.

### Common mistakes

- **Pattern-first design.** Introducing a strategy table for two branches that never change adds indirection without benefit. Reach for a pattern when the variation is real.
- **Confusing adapter and facade.** Adapter: one thing, wrong shape. Facade: many things, too complex.
- **Confusing decorator and proxy.** Both wrap with the same interface; a proxy's purpose is controlling *access* (validation, permissions, laziness).
`,
  [
    quiz({
      slug: 'quiz-identify-retry',
      prompt: '"Every call to the inventory service should be retried up to 3 times, and we do not want to edit the service." Which pattern is this?',
      options: ['Decorator', 'Facade', 'Repository', 'State machine'],
      answer: 0,
      hints: ['Same interface, extra behavior, original untouched.'],
      skills: ['design-patterns'],
      explanation:
        'Adding behavior around an existing function while keeping its interface is a decorator, usually a higher-order function like withRetry(fn, 3). A facade simplifies several subsystems, a repository hides storage, and a state machine governs legal transitions.',
    }),
    quiz({
      slug: 'quiz-identify-observer',
      prompt: '"When a user changes their avatar, the header, the comment list and the profile page must all update, and new widgets will be added later." Which pattern fits?',
      options: ['Observer', 'Adapter', 'Command', 'Factory'],
      answer: 0,
      hints: ['One change, an open-ended set of interested parties.'],
      explanation:
        'An open-ended set of listeners reacting to one subject\'s changes is the observer pattern: widgets subscribe, and the avatar store notifies them without knowing who they are. New widgets just subscribe.',
    }),
    quiz({
      slug: 'quiz-identify-strategy',
      prompt: '"Tax is calculated differently for US, EU and UK customers, and we expand to a new region every quarter." Which design keeps the calculation code from growing a new branch each quarter?',
      options: [
        'Strategy: one tax function per region in a table keyed by region',
        'A longer if/else chain in calculateTax',
        'Observer: notify every region\'s tax module when an order is placed',
        'Singleton: one global TaxCalculator instance',
      ],
      answer: 0,
      hints: ['What changes each quarter, and where should that change land?'],
      skills: ['strategy-pattern'],
      explanation:
        'Each region is an interchangeable algorithm with the same signature, which is the definition of a strategy. A new region becomes a new table entry and the calculation code stays unchanged. Observers and singletons do not address the variation at all.',
    }),
    quiz({
      slug: 'quiz-identify-adapter-or-facade',
      difficulty: 2,
      prompt: 'A `createMailer()` module calls a template engine, a link shortener and an SMTP client, and exposes one method, `sendWelcome(user)`. What is it?',
      options: [
        'A facade: one simple entry point over several subsystems',
        'An adapter: it converts one interface into another that callers expect',
        'A proxy: it controls access to the SMTP client',
        'A repository: it stores emails',
      ],
      answer: 0,
      hints: ['Count how many subsystems sit behind it.'],
      explanation:
        'Coordinating several collaborators behind one use-case method is a facade. An adapter wraps a single interface to change its shape, and a proxy would expose the same interface as the SMTP client.',
    }),
    quiz({
      slug: 'quiz-identify-overkill',
      difficulty: 2,
      prompt: 'Which situation is the WEAKEST case for introducing a strategy table?',
      options: [
        'A function with two branches (`isAdmin ? fullView : limitedView`) that have not changed in two years',
        'Five payment providers chosen per merchant at checkout, with several more providers planned for next year',
        'Sort orders selected by a `?sort=` query parameter',
        'Discount rules that marketing changes weekly',
      ],
      answer: 0,
      hints: ['Patterns pay off when variation is real and growing.'],
      skills: ['design-patterns'],
      explanation:
        'A stable two-way branch is clearest as a plain conditional; a table adds indirection with no benefit. The other three have many variants that are added or changed often, which is exactly what a strategy table absorbs.',
    }),
    quiz({
      slug: 'quiz-identify-snippet',
      difficulty: 2,
      prompt: 'Which pattern does this code implement? `function lazy(load) { let real; return new Proxy({}, { get(_, key) { real ??= load(); return real[key]; } }); }`',
      options: [
        'A virtual proxy: it delays creating the real object until first use',
        'An observer: it notifies subscribed listeners whenever a property is read',
        'A command: it records property reads for undo',
        'An adapter: it renames the object\'s methods',
      ],
      answer: 0,
      hints: ['When does `load()` run?'],
      explanation:
        'The proxy stands in for the real object and calls load() only on the first property access, then forwards every read. That is the virtual (lazy) proxy, which is useful for expensive clients or large modules nobody may need.',
    }),
    outputEx({
      slug: 'output-null-object',
      code: code`
        const nullLogger = { info() {}, error() {} };
        const consoleLogger = { info: (m) => console.log('INFO ' + m), error: (m) => console.log('ERROR ' + m) };
        function processOrder(id, logger = nullLogger) {
          logger.info('processing ' + id);
          return 'done ' + id;
        }
        console.log(processOrder(1));
        console.log(processOrder(2, consoleLogger));
      `,
      hints: ['The null logger has the same methods but they do nothing.'],
      explanation:
        'The first call uses the null object: info runs but prints nothing, so only "done 1" appears. The second call logs INFO processing 2 before its result. A null object removes `if (logger)` checks from every call site.',
    }),
    cx({
      slug: 'lazy-proxy',
      title: 'A lazy (virtual) proxy',
      fn: 'lazy',
      sig: 'lazy(load)',
      prompt:
        'Export `lazy(load)` returning a Proxy that stands in for the object `load()` creates. `load` must not run until the first property READ, and must run at most once. Reads return the real object\'s property; functions are bound to the real object so methods using `this` work. Also make `in` checks (`has` trap) load and check the real object.',
      solution: code`
        export function lazy(load) {
          let real;
          let loaded = false;
          const get = () => {
            if (!loaded) { real = load(); loaded = true; }
            return real;
          };
          return new Proxy({}, {
            get(_, key) {
              const target = get();
              const value = target[key];
              return typeof value === 'function' ? value.bind(target) : value;
            },
            has(_, key) {
              return key in get();
            },
          });
        }
      `,
      tests: [
        ['load runs on first read only', "let loads = 0; const client = mod.lazy(() => { loads++; return { name: 'db', ping() { return 'pong'; } }; }); assert.equal(loads, 0); assert.equal(client.name, 'db'); assert.equal(client.ping(), 'pong'); assert.equal(loads, 1);"],
        ['methods keep this', "const p = mod.lazy(() => ({ n: 41, inc() { return this.n + 1; } })); const inc = p.inc; assert.equal(inc(), 42);"],
        ['in operator', "let loads = 0; const p = mod.lazy(() => { loads++; return { a: 1 }; }); assert.equal('a' in p, true); assert.equal('b' in p, false); assert.equal(loads, 1);"],
      ],
      nudge: "Write one helper that loads the real object the first time and returns the cached one afterwards.",
      hint: 'Cache the real object in a closure with a loaded flag; both traps call the same getter.',
      why: 'A virtual proxy defers an expensive construction (a database client, a parsed config file) until something actually needs it, while callers write ordinary property access. Binding methods to the real object prevents the proxy itself from becoming `this`, a subtle bug in naive proxies.',
      skills: ['design-patterns', 'closures'],
    }),
    cx({
      slug: 'null-object-logger',
      title: 'Null object instead of null checks',
      fn: 'createLogger',
      sig: 'createLogger(config)',
      prompt:
        "Export `createLogger(config)`. When `config.enabled` is true, return a logger whose `info(msg)` and `error(msg)` push `'INFO ' + msg` / `'ERROR ' + msg` into `config.sink` and whose `child(prefix)` returns a logger that prefixes messages with `prefix + ': '`. When disabled (or config is missing), return a NULL OBJECT with the same three methods that do nothing, where `child()` returns a null logger too. Callers must never need `if (logger)`.",
      solution: code`
        const NULL_LOGGER = { info() {}, error() {}, child: () => NULL_LOGGER };
        function make(sink, prefix) {
          return {
            info: (m) => { sink.push('INFO ' + prefix + m); },
            error: (m) => { sink.push('ERROR ' + prefix + m); },
            child: (p) => make(sink, prefix + p + ': '),
          };
        }
        export function createLogger(config) {
          return config && config.enabled ? make(config.sink, '') : NULL_LOGGER;
        }
      `,
      tests: [
        ['enabled logger and child', "const sink = []; const log = mod.createLogger({ enabled: true, sink }); log.info('start'); log.child('db').error('timeout'); log.child('api').child('v2').info('hit'); assert.deepStrictEqual(sink, ['INFO start', 'ERROR db: timeout', 'INFO api: v2: hit']);"],
        ['disabled logger is a safe no-op', "const sink = []; const log = mod.createLogger({ enabled: false, sink }); log.info('x'); log.child('a').child('b').error('y'); assert.deepStrictEqual(sink, []); assert.equal(typeof log.child('z').info, 'function');"],
        ['missing config', "const log = mod.createLogger(); assert.equal(typeof log.info, 'function'); log.info('ok'); log.child('c').error('fine');"],
      ],
      nudge: "The disabled case returns an object with the same methods as the real logger, each doing nothing.",
      hint: 'Define one shared null logger whose child() returns itself.',
      why: 'The null object pattern replaces scattered `if (logger) logger.info(...)` checks with polymorphism: every logger, real or not, answers the same methods. It is also a handy default for injected dependencies, so tests that do not care about logging can simply omit it.',
    }),
    cx({
      slug: 'payment-gateway-challenge',
      title: 'Challenge: identify and combine adapter, strategy and logging',
      difficulty: 3,
      fn: 'createGateway',
      sig: 'createGateway({ stripe, adyen, route, log })',
      prompt: code`
        Requirement: "Charges go through Stripe or Adyen depending on a routing rule; every attempt is logged; checkout calls one \`charge\` method and never sees provider details."
        Export \`createGateway({ stripe, adyen, route, log })\` returning \`{ charge(amountCents, currency) }\`:
        - Stripe client: \`stripe.createCharge({ amount, currency })\` (amount in cents, currency lowercase) returns \`{ id, paid: boolean, failure_message }\`
        - Adyen client: \`adyen.pay({ value, currencyCode })\` (value in cents, currency uppercase) returns \`{ pspReference, resultCode: 'Authorised' | 'Refused', refusalReason }\`
        - \`route(amountCents, currency)\` is the strategy and returns \`'stripe'\` or \`'adyen'\`; any other answer throws an Error \`'no adapter for ' + name\` (and logs nothing)
        - charge returns \`{ ok: true, provider, id }\` or \`{ ok: false, provider, reason }\`
        - after every attempt call \`log(provider + ' ' + amountCents + ' ' + CURRENCY + ' ' + ('ok' or 'declined'))\` with the currency uppercased
        - if a provider client THROWS, log \`provider + ' error: ' + err.message\` and return \`{ ok: false, provider, reason: 'provider error' }\`
      `,
      solution: code`
        export function createGateway({ stripe, adyen, route, log }) {
          const adapters = {
            stripe: (amount, currency) => {
              const r = stripe.createCharge({ amount, currency: currency.toLowerCase() });
              return r.paid ? { ok: true, id: r.id } : { ok: false, reason: r.failure_message };
            },
            adyen: (amount, currency) => {
              const r = adyen.pay({ value: amount, currencyCode: currency.toUpperCase() });
              return r.resultCode === 'Authorised' ? { ok: true, id: r.pspReference } : { ok: false, reason: r.refusalReason };
            },
          };
          return {
            charge(amountCents, currency) {
              const provider = route(amountCents, currency);
              if (!Object.hasOwn(adapters, provider)) throw new Error('no adapter for ' + provider);
              let result;
              try {
                result = adapters[provider](amountCents, currency);
              } catch (err) {
                log(provider + ' error: ' + err.message);
                return { ok: false, provider, reason: 'provider error' };
              }
              log(provider + ' ' + amountCents + ' ' + currency.toUpperCase() + ' ' + (result.ok ? 'ok' : 'declined'));
              return { provider, ...result };
            },
          };
        }
      `,
      tests: [
        [
          'routes and adapts both providers',
          "const calls = [], logs = []; const gw = mod.createGateway({ stripe: { createCharge: (req) => { calls.push(['stripe', req]); return { id: 'ch_1', paid: true }; } }, adyen: { pay: (req) => { calls.push(['adyen', req]); return { pspReference: 'PSP9', resultCode: 'Authorised' }; } }, route: (amt, cur) => (cur.toUpperCase() === 'EUR' ? 'adyen' : 'stripe'), log: (m) => logs.push(m) }); assert.deepStrictEqual(gw.charge(1000, 'USD'), { ok: true, provider: 'stripe', id: 'ch_1' }); assert.deepStrictEqual(gw.charge(2500, 'eur'), { ok: true, provider: 'adyen', id: 'PSP9' }); assert.deepStrictEqual(calls, [['stripe', { amount: 1000, currency: 'usd' }], ['adyen', { value: 2500, currencyCode: 'EUR' }]]); assert.deepStrictEqual(logs, ['stripe 1000 USD ok', 'adyen 2500 EUR ok']);",
        ],
        [
          'declines are mapped per provider',
          "const logs = []; const gw = mod.createGateway({ stripe: { createCharge: () => ({ id: 'x', paid: false, failure_message: 'card expired' }) }, adyen: { pay: () => ({ pspReference: 'y', resultCode: 'Refused', refusalReason: 'not enough balance' }) }, route: (amt) => (amt > 5000 ? 'adyen' : 'stripe'), log: (m) => logs.push(m) }); assert.deepStrictEqual(gw.charge(100, 'usd'), { ok: false, provider: 'stripe', reason: 'card expired' }); assert.deepStrictEqual(gw.charge(9000, 'usd'), { ok: false, provider: 'adyen', reason: 'not enough balance' }); assert.deepStrictEqual(logs, ['stripe 100 USD declined', 'adyen 9000 USD declined']);",
        ],
        [
          'provider exceptions become a declined result',
          "const logs = []; const gw = mod.createGateway({ stripe: { createCharge: () => { throw new Error('timeout'); } }, adyen: {}, route: () => 'stripe', log: (m) => logs.push(m) }); assert.deepStrictEqual(gw.charge(100, 'usd'), { ok: false, provider: 'stripe', reason: 'provider error' }); assert.deepStrictEqual(logs, ['stripe error: timeout']);",
        ],
        [
          'unknown route throws without logging',
          "const logs = []; const gw = mod.createGateway({ stripe: {}, adyen: {}, route: () => 'paypal', log: (m) => logs.push(m) }); assert.throws(() => gw.charge(1, 'usd'), { message: 'no adapter for paypal' }); const gw2 = mod.createGateway({ stripe: {}, adyen: {}, route: () => 'constructor', log: (m) => logs.push(m) }); assert.throws(() => gw2.charge(1, 'usd'), { message: 'no adapter for constructor' }); assert.deepStrictEqual(logs, []);",
        ],
      ],
      hints: [
        'Start by naming the parts: one adapter per provider, route as the strategy, logging around the call.',
        'Give both adapters the same signature `(amountCents, currency) => { ok, id } | { ok, reason }`.',
        'Look the adapter up with Object.hasOwn; wrap only the adapter call in try/catch.',
      ],
      explanation:
        'Breaking the requirement into named patterns makes the code almost write itself: adapters normalize two incompatible provider APIs into one shape, the injected route function is the strategy that picks between them, and the gateway adds logging uniformly around whichever adapter ran. Checkout depends only on `charge(amountCents, currency)`, so adding a third provider means one adapter entry and a routing change, with zero edits to callers.',
      skills: ['design-patterns', 'strategy-pattern'],
    }),
    cx({
      slug: 'report-exporter',
      title: 'Identify and combine: strategy formats plus progress observers',
      reviewOf: ref(M, 'identify-patterns', 'payment-gateway-challenge'),
      fn: 'createExporter',
      sig: 'createExporter()',
      prompt: code`
        Requirement: "Reports export as CSV or JSON (more formats later), and the UI shows a progress bar while rows are processed."
        Export \`createExporter()\` returning \`{ onProgress(fn), export(rows, format) }\`:
        - Formats are strategies in a table. \`'csv'\`: header line of the first row's keys joined by commas, then one line per row of its values (in that key order) joined by commas; lines joined with '\\n'. An empty rows array gives ''. \`'json'\`: \`JSON.stringify(rows)\`.
        - Unknown formats throw an Error \`'unsupported format: ' + format\` before any progress is reported.
        - \`onProgress(fn)\` subscribes an observer and returns an unsubscribe function. During export, after each row is processed, every current observer receives \`{ done, total }\`.
      `,
      solution: code`
        const FORMATS = {
          csv: (rows) => {
            if (!rows.length) return '';
            const keys = Object.keys(rows[0]);
            return [keys.join(','), ...rows.map((r) => keys.map((k) => r[k]).join(','))].join('\\n');
          },
          json: (rows) => JSON.stringify(rows),
        };
        export function createExporter() {
          const observers = new Set();
          return {
            onProgress(fn) {
              observers.add(fn);
              return () => { observers.delete(fn); };
            },
            export(rows, format) {
              if (!Object.hasOwn(FORMATS, format)) throw new Error('unsupported format: ' + format);
              rows.forEach((_, i) => {
                for (const fn of [...observers]) fn({ done: i + 1, total: rows.length });
              });
              return FORMATS[format](rows);
            },
          };
        }
      `,
      tests: [
        ['csv and json strategies', "const ex = mod.createExporter(); const rows = [{ id: 1, name: 'Ada' }, { id: 2, name: 'Bo' }]; assert.equal(ex.export(rows, 'csv'), 'id,name\\n1,Ada\\n2,Bo'); assert.equal(ex.export(rows, 'json'), '[{\"id\":1,\"name\":\"Ada\"},{\"id\":2,\"name\":\"Bo\"}]'); assert.equal(ex.export([], 'csv'), '');"],
        ['progress observers and unsubscribe', "const ex = mod.createExporter(); const a = [], b = []; const offA = ex.onProgress((p) => a.push(p.done + '/' + p.total)); ex.onProgress((p) => b.push(p.done)); ex.export([{ x: 1 }, { x: 2 }, { x: 3 }], 'json'); offA(); ex.export([{ x: 1 }], 'csv'); assert.deepStrictEqual(a, ['1/3', '2/3', '3/3']); assert.deepStrictEqual(b, [1, 2, 3, 1]);"],
        ['unknown format reports nothing', "const ex = mod.createExporter(); let calls = 0; ex.onProgress(() => calls++); assert.throws(() => ex.export([{ x: 1 }], 'xml'), { message: 'unsupported format: xml' }); assert.throws(() => ex.export([{ x: 1 }], 'toString')); assert.equal(calls, 0);"],
      ],
      hints: ['Name the parts first: a format table (strategy) and a listener set (observer).', 'Validate the format before notifying anyone.'],
      why: 'The same recognition skill as the payment gateway, applied to a different requirement: "more formats later" signals a strategy table, and "the UI shows progress" signals an observer with an unsubscribe handle so the progress bar can detach when the dialog closes.',
      skills: ['strategy-pattern', 'observer-pattern'],
    }),
  ]
);

// ---------- Lesson: refactor-conditionals ----------

const LEGACY_SHIPPING = code`
  export function shippingCost(method, kg) {
    switch (method) {
      case 'standard':
        if (kg <= 1) return 499;
        return 499 + Math.ceil(kg - 1) * 150;
      case 'express':
        return 1299 + Math.ceil(kg) * 200;
      case 'overnight':
        if (kg > 20) throw new Error('too heavy for overnight');
        return 2999;
      case 'pickup':
        return 0;
      default:
        throw new Error('unknown method: ' + method);
    }
  }
`;

const LEGACY_PREMIUM = code`
  export function quotePremium(p) {
    let amount = 500;
    if (p.age < 25) {
      amount += 300;
    } else if (p.age >= 70) {
      amount += 200;
    }
    if (p.smoker) {
      amount = amount * 1.5;
    }
    if (p.claims > 0) {
      if (p.claims >= 3) {
        amount += 400;
      } else {
        amount += p.claims * 100;
      }
    }
    if (p.vehicle === 'sports') {
      amount += 250;
    } else if (p.vehicle === 'electric') {
      amount -= 50;
    }
    if (p.claims === 0 && p.age >= 30) {
      amount = amount * 0.9;
    }
    return Math.round(amount);
  }
`;

const LEGACY_ROUTE = code`
  export function routeAlert(alert) {
    if (alert.type === 'security') {
      return alert.severity === 'critical' ? ['pager', 'email', 'slack'] : ['email', 'slack'];
    } else if (alert.type === 'billing') {
      if (alert.severity === 'critical') return ['email', 'slack'];
      return ['email'];
    } else if (alert.type === 'deploy') {
      return alert.severity === 'info' ? [] : ['slack'];
    } else {
      return alert.severity === 'critical' ? ['slack'] : [];
    }
  }
`;

const refactorConditionals = lesson(
  'refactor-conditionals',
  'Refactoring Conditionals Toward Patterns',
  `
## Change the shape, keep the behavior

A **refactor** changes structure without changing behavior. The classic payoff in web code is turning a sprawling \`switch\` or \`if/else\` chain into a **lookup table** (data), **polymorphism** (each variant knows how to do its job) or a **rule list** (a chain). The danger is just as classic: a "harmless cleanup" that changes an edge case.

The safe workflow:

1. **Pin current behavior** with characterization tests: run the legacy function over a grid of inputs and record its answers, including errors.
2. **Restructure** in small steps.
3. **Re-run the grid** after every step. Any difference is a bug in the refactor, even if the new answer looks "more correct".

\`\`\`js
// before
function statusLabel(s) {
  if (s === 'pending') return 'Awaiting payment';
  else if (s === 'paid') return 'Paid';
  else if (s === 'shipped') return 'On its way';
  else return 'Unknown';
}

// after
const LABELS = { pending: 'Awaiting payment', paid: 'Paid', shipped: 'On its way' };
const statusLabel = (s) => (Object.hasOwn(LABELS, s) ? LABELS[s] : 'Unknown');

// characterization check
for (const s of ['pending', 'paid', 'shipped', 'lost', '', 'constructor']) {
  if (legacyStatusLabel(s) !== statusLabel(s)) throw new Error('behavior changed for ' + s);
}
\`\`\`

Walk through it. The table holds the data that the branches used to hide, and the function shrinks to a lookup plus the old \`else\` fallback. The characterization loop compares old and new over normal values *and* awkward ones. \`'constructor'\` is there on purpose: a careless \`LABELS[s] ?? 'Unknown'\` returns \`Object\`'s constructor function, a behavior change the grid catches immediately.

When each branch carries *behavior* rather than a value, store functions in the table (a strategy table), or give each variant an object with the same methods (polymorphism), so callers call \`shape.area()\` instead of switching on \`shape.kind\` in five places.

### Common mistakes

- **Dropping the default branch** (the old code threw; the table returns undefined).
- **Using \`in\` or a bare \`obj[key]\`** on a plain object, which matches inherited keys.
- **"Fixing" a bug mid-refactor.** Fix bugs in a separate, deliberate change with its own test.
- **Reordering rules** whose order matters (a multiplier applied before or after an addition gives different totals).
`,
  [
    quiz({
      slug: 'quiz-characterization',
      prompt: 'Before refactoring a 200-line pricing function nobody fully understands, what should you do first?',
      options: [
        'Write characterization tests that record its current outputs over many inputs, including errors',
        'Rewrite it from the specification and delete the old one',
        'Fix the bugs you notice while reading it',
        'Convert it to TypeScript first, so the compiler proves the new version is equivalent to the old',
      ],
      answer: 0,
      hints: ['How will you know the new version behaves the same?'],
      skills: ['testing'],
      explanation:
        'Characterization tests capture what the code actually does today, so any behavior change during the refactor shows up as a failing comparison. Rewriting from a spec or fixing bugs changes behavior on purpose, which belongs in separate changes, and a type checker does not prove two functions return the same values.',
    }),
    quiz({
      slug: 'quiz-table-default',
      difficulty: 2,
      prompt: "A legacy `switch` ended with `default: throw new Error('unknown method')`. The refactor is `const cost = METHODS[method](kg);`. What changed for `method = 'drone'`?",
      options: [
        "It now throws a TypeError ('METHODS[method] is not a function') instead of the descriptive error",
        'Nothing; both throw the same error',
        'It now returns undefined silently',
        'It now returns 0',
      ],
      answer: 0,
      hints: ['What is METHODS["drone"], and what happens when you call it?'],
      explanation:
        'The lookup yields undefined, and calling undefined throws a TypeError with a confusing message, so callers that matched on the old error message break. The refactor must keep an explicit own-property check and rethrow the original error.',
    }),
    outputEx({
      slug: 'output-in-operator-trap',
      difficulty: 2,
      code: code`
        const LABELS = { pending: 'Awaiting payment', paid: 'Paid' };
        const viaIn = (s) => (s in LABELS ? String(LABELS[s]).slice(0, 15) : 'Unknown');
        const viaOwn = (s) => (Object.hasOwn(LABELS, s) ? LABELS[s] : 'Unknown');
        console.log(viaIn('paid'), '|', viaOwn('paid'));
        console.log(viaIn('toString'), '|', viaOwn('toString'));
      `,
      hints: ['`in` also checks the prototype chain, where Object.prototype.toString lives.'],
      explanation:
        'Both helpers agree for "paid". For "toString", the `in` operator finds the inherited method, so viaIn returns the start of that function source text instead of Unknown, while Object.hasOwn correctly reports Unknown. That inherited-key hole is the most common lookup-table refactoring bug.',
    }),
    cx({
      slug: 'status-label-table',
      title: 'Replace an if/else chain with a table',
      fn: 'statusLabel',
      sig: 'statusLabel(status)',
      starter: code`
        // Refactor this into a lookup table without changing behavior.
        export function statusLabel(status) {
          if (status === 'pending') return 'Awaiting payment';
          else if (status === 'paid') return 'Paid';
          else if (status === 'shipped') return 'On its way';
          else if (status === 'delivered') return 'Delivered';
          else if (status === 'cancelled') return 'Cancelled';
          else return 'Unknown';
        }
      `,
      prompt:
        "Refactor `statusLabel` (shown in the starter) into a lookup table. Export the table as `STATUS_LABELS` and make `statusLabel` read from it, so adding an entry to STATUS_LABELS changes statusLabel's behavior. Behavior for every existing input, including unknown and inherited names like `'constructor'`, must stay the same.",
      solution: code`
        export const STATUS_LABELS = {
          pending: 'Awaiting payment',
          paid: 'Paid',
          shipped: 'On its way',
          delivered: 'Delivered',
          cancelled: 'Cancelled',
        };
        export function statusLabel(status) {
          return Object.hasOwn(STATUS_LABELS, status) ? STATUS_LABELS[status] : 'Unknown';
        }
      `,
      tests: [
        ['same answers as the legacy chain', "const legacy = (s) => { if (s === 'pending') return 'Awaiting payment'; else if (s === 'paid') return 'Paid'; else if (s === 'shipped') return 'On its way'; else if (s === 'delivered') return 'Delivered'; else if (s === 'cancelled') return 'Cancelled'; else return 'Unknown'; }; for (const s of ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'lost', '', 'PAID', 'constructor', 'toString', '__proto__', undefined, null]) assert.equal(mod.statusLabel(s), legacy(s), 'input ' + String(s));"],
        ['the table drives behavior', "assert.equal(typeof mod.STATUS_LABELS, 'object', 'export STATUS_LABELS'); mod.STATUS_LABELS.refunded = 'Refunded'; try { assert.equal(mod.statusLabel('refunded'), 'Refunded'); } finally { delete mod.STATUS_LABELS.refunded; }"],
        ["the table holds the legacy labels and edits take effect", "assert.deepStrictEqual({ ...mod.STATUS_LABELS }, { pending: 'Awaiting payment', paid: 'Paid', shipped: 'On its way', delivered: 'Delivered', cancelled: 'Cancelled' }); mod.STATUS_LABELS.paid = 'Settled'; try { assert.equal(mod.statusLabel('paid'), 'Settled'); } finally { mod.STATUS_LABELS.paid = 'Paid'; }"],
      ],
      nudge: "Move each branch of the chain into one key of the exported table.",
      hint: "Object.hasOwn(STATUS_LABELS, status) keeps 'constructor' and '__proto__' mapped to Unknown.",
      why: 'The labels were data all along; the if/else chain just hid them in control flow. The characterization grid deliberately includes casing, empty, nullish and inherited names, because those are where table refactors silently diverge from the original.',
    }),
    cx({
      slug: 'shipping-strategy-table',
      title: 'Replace a switch with a strategy table',
      fn: 'shippingCost',
      sig: 'shippingCost(method, kg)',
      starter: '// Refactor into a METHODS strategy table without changing behavior.\n' + LEGACY_SHIPPING + '\n',
      prompt:
        'The starter holds the legacy `shippingCost(method, kg)`. Refactor it so each method is a function in an exported `METHODS` object (`METHODS.standard = (kg) => ...`, etc.) and shippingCost delegates to it. Behavior must be identical for every method and weight, including both error messages and the `\'unknown method: \'` error for inherited names. Adding a function to METHODS must make that method available.',
      solution: code`
        export const METHODS = {
          standard: (kg) => (kg <= 1 ? 499 : 499 + Math.ceil(kg - 1) * 150),
          express: (kg) => 1299 + Math.ceil(kg) * 200,
          overnight: (kg) => {
            if (kg > 20) throw new Error('too heavy for overnight');
            return 2999;
          },
          pickup: () => 0,
        };
        export function shippingCost(method, kg) {
          if (!Object.hasOwn(METHODS, method)) throw new Error('unknown method: ' + method);
          return METHODS[method](kg);
        }
      `,
      tests: [
        [
          'matches the legacy function over a grid',
          'const legacy = (method, kg) => { switch (method) { case "standard": if (kg <= 1) return 499; return 499 + Math.ceil(kg - 1) * 150; case "express": return 1299 + Math.ceil(kg) * 200; case "overnight": if (kg > 20) throw new Error("too heavy for overnight"); return 2999; case "pickup": return 0; default: throw new Error("unknown method: " + method); } }; const outcome = (f, m, kg) => { try { return f(m, kg); } catch (e) { return "throws " + e.message; } }; for (const m of ["standard", "express", "overnight", "pickup", "drone", "toString", ""]) for (const kg of [0, 0.5, 1, 1.01, 2, 7.5, 20, 20.5, 40]) assert.equal(outcome(mod.shippingCost, m, kg), outcome(legacy, m, kg), m + " " + kg);',
        ],
        ['METHODS drives behavior', "assert.equal(typeof mod.METHODS, 'object', 'export METHODS'); assert.equal(typeof mod.METHODS.express, 'function', 'METHODS.express must be a function'); mod.METHODS.drone = (kg) => 42 + kg; try { assert.equal(mod.shippingCost('drone', 1), 43); } finally { delete mod.METHODS.drone; } assert.throws(() => mod.shippingCost('drone', 1), { message: 'unknown method: drone' });"],
        ["each METHODS entry prices on its own", "assert.equal(mod.METHODS.standard(1), 499); assert.equal(mod.METHODS.standard(2.5), 799); assert.equal(mod.METHODS.express(1.5), 1699); assert.equal(mod.METHODS.pickup(100), 0); assert.throws(() => mod.METHODS.overnight(21), { message: 'too heavy for overnight' }); assert.deepStrictEqual(Object.keys(mod.METHODS).sort(), ['express', 'overnight', 'pickup', 'standard']);"],
      ],
      hints: ['Move each case body into its own function, keeping the early returns and the throw.', 'Keep the default branch as an explicit own-property check.'],
      why: 'Each case carried behavior, not just a value, so the table stores functions: a strategy table. The grid compares outcomes including thrown messages, across the awkward weights (exactly 1, just over 1, exactly 20, just over 20) where off-by-one rewrites usually slip.',
      skills: ['strategy-pattern'],
    }),
    cx({
      slug: 'polymorphic-shapes',
      title: 'Replace type switches with polymorphism',
      fn: 'toShape',
      sig: 'toShape(data)',
      prompt: code`
        Legacy code had two functions that both switched on \`shape.kind\`: \`area(shape)\` and \`describe(shape)\`. Replace them with polymorphism.
        Export \`toShape(data)\` that turns \`{ kind: 'rect', w, h }\`, \`{ kind: 'circle', r }\` or \`{ kind: 'triangle', base, height }\` into an object with methods \`area()\` (rect w*h, circle Math.PI*r*r, triangle base*height/2) and \`describe()\` (\`'rect 2x3'\`, \`'circle r=1'\`, \`'triangle 4/5'\`). Unknown kinds throw an Error \`'unknown kind: ' + kind\`.
        Export \`totalArea(shapes)\` that sums \`shape.area()\` over ANY objects with an area method (no switch on kind), rounded to 2 decimals.
      `,
      solution: code`
        const KINDS = {
          rect: ({ w, h }) => ({ area: () => w * h, describe: () => 'rect ' + w + 'x' + h }),
          circle: ({ r }) => ({ area: () => Math.PI * r * r, describe: () => 'circle r=' + r }),
          triangle: ({ base, height }) => ({ area: () => (base * height) / 2, describe: () => 'triangle ' + base + '/' + height }),
        };
        export function toShape(data) {
          if (!Object.hasOwn(KINDS, data.kind)) throw new Error('unknown kind: ' + data.kind);
          return KINDS[data.kind](data);
        }
        export function totalArea(shapes) {
          return Math.round(shapes.reduce((sum, s) => sum + s.area(), 0) * 100) / 100;
        }
      `,
      tests: [
        ['each kind answers area and describe', "const r = mod.toShape({ kind: 'rect', w: 2, h: 3 }); const c = mod.toShape({ kind: 'circle', r: 1 }); const t = mod.toShape({ kind: 'triangle', base: 4, height: 5 }); assert.equal(r.area(), 6); assert.equal(r.describe(), 'rect 2x3'); assert.equal(c.describe(), 'circle r=1'); assert.equal(t.area(), 10); assert.equal(t.describe(), 'triangle 4/5'); assert.throws(() => mod.toShape({ kind: 'hexagon' }), { message: 'unknown kind: hexagon' });"],
        ['totalArea works for any object with area()', "assert.equal(typeof mod.totalArea, 'function', 'export totalArea'); const shapes = [mod.toShape({ kind: 'rect', w: 2, h: 3 }), mod.toShape({ kind: 'circle', r: 1 }), { area: () => 0.5 }]; assert.equal(mod.totalArea(shapes), 9.64); assert.equal(mod.totalArea([]), 0);"],
        ["circle area, rounding the sum, inherited kinds", "const c = mod.toShape({ kind: 'circle', r: 2 }); assert.ok(Math.abs(c.area() - Math.PI * 4) < 1e-9); assert.equal(c.describe(), 'circle r=2'); assert.equal(mod.toShape({ kind: 'rect', w: 0, h: 9 }).area(), 0); assert.equal(mod.totalArea([c]), 12.57); assert.equal(mod.totalArea([{ area: () => 0.004 }, { area: () => 0.004 }]), 0.01, 'round the total, not each term'); assert.throws(() => mod.toShape({ kind: 'constructor' }), { message: 'unknown kind: constructor' });"],
      ],
      hints: ['Each kind becomes a small factory returning an object with both methods.', 'totalArea must only call s.area(); the plain `{ area }` object in the test proves it.'],
      why: 'With polymorphism, the "which kind?" decision happens once, at construction, instead of in every function that handles shapes. Adding a kind means adding one factory, and consumers like totalArea work with any object that honors the interface, which the test proves with a hand-made shape.',
      skills: ['design-patterns'],
    }),
    cx({
      slug: 'plan-table-ts',
      title: 'Plan rules as a typed record (TS)',
      language: 'ts',
      fn: 'canInvite',
      sig: 'canInvite(plan: Plan, seatsUsed: number): boolean',
      starter: code`
        export type Plan = 'free' | 'pro' | 'team';

        // Legacy: refactor into an exported PLANS: Record<Plan, PlanRules> table.
        export function canInvite(plan: Plan, seatsUsed: number): boolean {
          if (plan === 'free') return seatsUsed < 1;
          if (plan === 'pro') return seatsUsed < 5;
          return seatsUsed < 50;
        }
        export function hasSso(plan: Plan): boolean {
          return plan === 'team';
        }
        export function storageGb(plan: Plan): number {
          switch (plan) {
            case 'free': return 1;
            case 'pro': return 100;
            default: return 1000;
          }
        }
      `,
      prompt:
        "The starter scatters plan rules across three functions. Define `type PlanRules = { seats: number; sso: boolean; storageGb: number }` and an exported `PLANS: Record<Plan, PlanRules>` holding the same values, then rewrite `canInvite`, `hasSso` and `storageGb` as one-line reads of PLANS. Behavior for 'free', 'pro' and 'team' must not change, and editing PLANS must change all three functions.",
      solution: code`
        export type Plan = 'free' | 'pro' | 'team';
        export type PlanRules = { seats: number; sso: boolean; storageGb: number };

        export const PLANS: Record<Plan, PlanRules> = {
          free: { seats: 1, sso: false, storageGb: 1 },
          pro: { seats: 5, sso: false, storageGb: 100 },
          team: { seats: 50, sso: true, storageGb: 1000 },
        };

        export const canInvite = (plan: Plan, seatsUsed: number): boolean => seatsUsed < PLANS[plan].seats;
        export const hasSso = (plan: Plan): boolean => PLANS[plan].sso;
        export const storageGb = (plan: Plan): number => PLANS[plan].storageGb;
      `,
      tests: [
        ['same behavior for every plan', "const legacy = { canInvite: (p, n) => (p === 'free' ? n < 1 : p === 'pro' ? n < 5 : n < 50), hasSso: (p) => p === 'team', storageGb: (p) => (p === 'free' ? 1 : p === 'pro' ? 100 : 1000) }; for (const p of ['free', 'pro', 'team']) { for (const n of [0, 1, 4, 5, 49, 50]) assert.equal(mod.canInvite(p, n), legacy.canInvite(p, n), p + ' ' + n); assert.equal(mod.hasSso(p), legacy.hasSso(p)); assert.equal(mod.storageGb(p), legacy.storageGb(p)); }"],
        ['PLANS is the single source of truth', "assert.equal(typeof mod.PLANS, 'object', 'export PLANS'); const saved = { ...mod.PLANS.free }; mod.PLANS.free.seats = 3; mod.PLANS.free.sso = true; mod.PLANS.free.storageGb = 5; try { assert.equal(mod.canInvite('free', 2), true); assert.equal(mod.hasSso('free'), true); assert.equal(mod.storageGb('free'), 5); } finally { Object.assign(mod.PLANS.free, saved); }"],
        ["PLANS holds the legacy values", "assert.deepStrictEqual(JSON.parse(JSON.stringify(mod.PLANS)), { free: { seats: 1, sso: false, storageGb: 1 }, pro: { seats: 5, sso: false, storageGb: 100 }, team: { seats: 50, sso: true, storageGb: 1000 } }); const saved = mod.PLANS.team.seats; mod.PLANS.team.seats = 2; try { assert.equal(mod.canInvite('team', 2), false); assert.equal(mod.canInvite('team', 1), true); } finally { mod.PLANS.team.seats = saved; }"],
      ],
      nudge: "Put each plan's three values in one PLANS entry; then every function reads one property.",
      hint: 'Record<Plan, PlanRules> forces an entry for every plan; each function becomes a property read.',
      why: '`Record<Plan, PlanRules>` turns "did we remember every plan in every function?" into a compile error when a new plan is added without its row. At runtime the table becomes the single place product managers\' pricing changes land, and the tests prove all three functions now read from it.',
    }),
    writtenEx({
      slug: 'review-refactor-diff',
      title: 'Review a "behavior-preserving" refactor',
      format: 'pr-review',
      difficulty: 2,
      skills: ['design-patterns', 'testing'],
      prompt: code`
        A teammate opened a PR titled "Refactor discount switch into a lookup table (no behavior change)". Review it.

        \`\`\`diff
        -export function discountRate(tier, years) {
        -  switch (tier) {
        -    case 'gold':
        -      return years >= 5 ? 0.2 : 0.15;
        -    case 'silver':
        -      return 0.1;
        -    case 'bronze':
        -      return 0.05;
        -    default:
        -      throw new Error('unknown tier: ' + tier);
        -  }
        -}
        +const RATES = {
        +  gold: (years) => (years > 5 ? 0.2 : 0.15),
        +  silver: () => 0.1,
        +  bronze: () => 0.05,
        +};
        +
        +export function discountRate(tier, years) {
        +  return tier in RATES ? RATES[tier](years) : 0;
        +}
        \`\`\`

        The PR description says: "Tests pass." The only existing test checks discountRate('silver', 1) === 0.1.
        Write review findings: each behavior change with a concrete input that demonstrates it, what the code should be, and what tests should accompany the PR.
      `,
      starter: 'Findings:\n\nSuggested code:\n\nTests to add:\n',
      solution: code`
        Findings:
        1. Boundary change for gold: the old code gave 0.2 at years >= 5; the new code uses years > 5, so discountRate('gold', 5) drops from 0.2 to 0.15. Customers with exactly five years lose their discount.
        2. Unknown tiers no longer throw: discountRate('platinum', 1) used to throw 'unknown tier: platinum' and now silently returns 0. Typos or new tiers will under-discount without any error.
        3. The 'in' operator matches inherited keys: discountRate('toString', 1) calls the inherited Object.prototype.toString and returns the string '[object Object]' as a discount rate instead of throwing. Use Object.hasOwn.
        4. The PR claims no behavior change, but the single silver test cannot detect any of these; "tests pass" is not evidence here.

        Suggested code:
        const RATES = { gold: (y) => (y >= 5 ? 0.2 : 0.15), silver: () => 0.1, bronze: () => 0.05 };
        export function discountRate(tier, years) {
          if (!Object.hasOwn(RATES, tier)) throw new Error('unknown tier: ' + tier);
          return RATES[tier](years);
        }

        Tests to add: a characterization grid comparing the legacy function with the new one for tiers gold/silver/bronze/platinum/'toString'/'' and years 0, 4, 5, 6, including thrown messages; explicit tests for gold at 4, 5 and 6 years; a test that unknown tiers throw with the original message.
      `,
      rubric: [
        { id: 'gold-boundary', label: "Identifies the >= 5 to > 5 change with the concrete input discountRate('gold', 5) going from 0.2 to 0.15." },
        { id: 'unknown-tier', label: 'Identifies that unknown tiers now return 0 instead of throwing, with an example input, and explains why silently returning 0 is risky.' },
        { id: 'inherited-keys', label: "Flags the `in` operator matching inherited keys such as 'toString' and recommends Object.hasOwn." },
        { id: 'test-evidence', label: 'Points out that the single silver test cannot support the "no behavior change" claim.' },
        { id: 'characterization-grid', label: 'Proposes a characterization grid comparing legacy and new outputs (including thrown errors) across tiers and boundary years.' },
      ],
      hints: ['Compare each branch of the old switch with its table entry, character by character.', 'What does the old default branch do, and what does the new fallback do?'],
      explanation:
        'Refactors that claim "no behavior change" deserve the most skeptical review, because reviewers and authors both stop looking for behavior differences. Every finding here comes from comparing old and new branch by branch: a boundary operator, a dropped default, and a lookup that matches inherited keys. The durable fix is a characterization test that would have caught all three automatically.',
    }),
    cx({
      slug: 'premium-rules-challenge',
      title: 'Challenge: refactor a pricing function into an ordered rule list',
      difficulty: 3,
      fn: 'quotePremium',
      sig: 'quotePremium(p)',
      starter: '// Refactor into an exported PREMIUM_RULES list without changing behavior.\n' + LEGACY_PREMIUM + '\n',
      prompt: code`
        The starter holds the legacy \`quotePremium({ age, smoker, claims, vehicle })\`. Refactor it into a chain of rules:
        - export \`BASE_PREMIUM = 500\`
        - export \`PREMIUM_RULES\`, an ordered array of \`{ name, applies(p), adjust(amount, p) }\`. Names, in order: \`'young-driver'\`, \`'senior-driver'\`, \`'smoker'\`, \`'claims'\`, \`'sports-car'\`, \`'electric-car'\`, \`'loyalty'\`
        - \`quotePremium(p)\` starts from BASE_PREMIUM, applies each rule whose \`applies(p)\` is true (in order), and returns \`Math.round(amount)\`. It must read PREMIUM_RULES at call time, so inserting a rule changes quotes
        - export \`explainPremium(p)\` returning the names of the rules that applied, in order (a feature the refactor makes trivial)
        The results must be IDENTICAL to the legacy function for every input, including the rule ordering (the smoker multiplier applies before the claims surcharge, and the loyalty discount applies last).
      `,
      solution: code`
        export const BASE_PREMIUM = 500;

        export const PREMIUM_RULES = [
          { name: 'young-driver', applies: (p) => p.age < 25, adjust: (a) => a + 300 },
          { name: 'senior-driver', applies: (p) => p.age >= 70, adjust: (a) => a + 200 },
          { name: 'smoker', applies: (p) => Boolean(p.smoker), adjust: (a) => a * 1.5 },
          { name: 'claims', applies: (p) => p.claims > 0, adjust: (a, p) => a + (p.claims >= 3 ? 400 : p.claims * 100) },
          { name: 'sports-car', applies: (p) => p.vehicle === 'sports', adjust: (a) => a + 250 },
          { name: 'electric-car', applies: (p) => p.vehicle === 'electric', adjust: (a) => a - 50 },
          { name: 'loyalty', applies: (p) => p.claims === 0 && p.age >= 30, adjust: (a) => a * 0.9 },
        ];

        const applicable = (p) => PREMIUM_RULES.filter((rule) => rule.applies(p));

        export function quotePremium(p) {
          return Math.round(applicable(p).reduce((amount, rule) => rule.adjust(amount, p), BASE_PREMIUM));
        }

        export function explainPremium(p) {
          return applicable(p).map((rule) => rule.name);
        }
      `,
      tests: [
        [
          'identical to the legacy function over a large grid',
          'const legacy = (p) => { let amount = 500; if (p.age < 25) { amount += 300; } else if (p.age >= 70) { amount += 200; } if (p.smoker) { amount = amount * 1.5; } if (p.claims > 0) { if (p.claims >= 3) { amount += 400; } else { amount += p.claims * 100; } } if (p.vehicle === "sports") { amount += 250; } else if (p.vehicle === "electric") { amount -= 50; } if (p.claims === 0 && p.age >= 30) { amount = amount * 0.9; } return Math.round(amount); }; let checked = 0; for (const age of [18, 24, 25, 29, 30, 45, 69, 70, 85]) for (const smoker of [false, true]) for (const claims of [0, 1, 2, 3, 5]) for (const vehicle of ["sedan", "sports", "electric"]) { const p = { age, smoker, claims, vehicle }; assert.equal(mod.quotePremium(p), legacy(p), JSON.stringify(p)); checked++; } assert.equal(checked, 270);',
        ],
        ['rules are exported in order', "assert.ok(Array.isArray(mod.PREMIUM_RULES), 'export PREMIUM_RULES as an array'); assert.equal(mod.BASE_PREMIUM, 500); assert.deepStrictEqual(mod.PREMIUM_RULES.map((r) => r.name), ['young-driver', 'senior-driver', 'smoker', 'claims', 'sports-car', 'electric-car', 'loyalty']); for (const r of mod.PREMIUM_RULES) { assert.equal(typeof r.applies, 'function'); assert.equal(typeof r.adjust, 'function'); }"],
        ['explainPremium lists applied rules', "assert.equal(typeof mod.explainPremium, 'function', 'export explainPremium'); assert.deepStrictEqual(mod.explainPremium({ age: 22, smoker: true, claims: 1, vehicle: 'sports' }), ['young-driver', 'smoker', 'claims', 'sports-car']); assert.deepStrictEqual(mod.explainPremium({ age: 40, smoker: false, claims: 0, vehicle: 'electric' }), ['electric-car', 'loyalty']); assert.deepStrictEqual(mod.explainPremium({ age: 26, smoker: false, claims: 2, vehicle: 'sedan' }), ['claims']);"],
        ['the rule list drives quotes', "const p = { age: 40, smoker: false, claims: 0, vehicle: 'sedan' }; const before = mod.quotePremium(p); assert.equal(before, 450); mod.PREMIUM_RULES.splice(0, 0, { name: 'pilot-surcharge', applies: () => true, adjust: (a) => a + 100 }); try { assert.equal(mod.quotePremium(p), 540); assert.equal(mod.explainPremium(p)[0], 'pilot-surcharge'); } finally { mod.PREMIUM_RULES.splice(0, 1); } assert.equal(mod.quotePremium(p), 450);"],
      ],
      hints: [
        'Translate each `if` in the legacy code into one rule object, keeping the same order.',
        'The young/senior else-if is safe as two rules because the conditions cannot both be true; the claims branch becomes one rule whose adjust chooses 400 or claims * 100.',
        'quotePremium is a reduce over the applicable rules starting at BASE_PREMIUM; explainPremium maps the same filtered list to names.',
      ],
      explanation:
        'The legacy function interleaved conditions, arithmetic and ordering; the refactor makes each rule a named, independently testable object and makes the ORDER an explicit, visible property of the array. That order is behavior: applying the 0.9 loyalty multiplier before the electric-car discount gives different totals, which is why the 270-case grid compares against the legacy code. Once rules are data, new features such as explaining a quote fall out for free, and pricing changes become reviewable edits to a list.',
      skills: ['design-patterns', 'testing'],
    }),
    cx({
      slug: 'alert-routing-refactor',
      title: 'Refactor alert routing into a route table',
      reviewOf: ref(M, 'refactor-conditionals', 'premium-rules-challenge'),
      fn: 'routeAlert',
      sig: 'routeAlert(alert)',
      starter: '// Refactor into an exported ROUTES table without changing behavior.\n' + LEGACY_ROUTE + '\n',
      prompt: code`
        The starter holds the legacy \`routeAlert({ type, severity })\` returning a list of channels. Refactor it:
        - export \`ROUTES\`, an object keyed by type (\`security\`, \`billing\`, \`deploy\`) whose values map severity to a channel array, plus a \`'*'\` key inside each type for "any other severity"
        - export \`FALLBACK\`, the same kind of severity map used for types not in ROUTES
        - \`routeAlert\` looks up the type (own properties only, so 'constructor' uses FALLBACK), then the severity (falling back to that map's \`'*'\`), and returns a COPY of the array so callers cannot mutate the table
        Behavior must be identical to the legacy function for every type/severity combination.
      `,
      solution: code`
        export const ROUTES = {
          security: { critical: ['pager', 'email', 'slack'], '*': ['email', 'slack'] },
          billing: { critical: ['email', 'slack'], '*': ['email'] },
          deploy: { info: [], '*': ['slack'] },
        };
        export const FALLBACK = { critical: ['slack'], '*': [] };

        export function routeAlert(alert) {
          const bySeverity = Object.hasOwn(ROUTES, alert.type) ? ROUTES[alert.type] : FALLBACK;
          const channels = Object.hasOwn(bySeverity, alert.severity) ? bySeverity[alert.severity] : bySeverity['*'];
          return [...channels];
        }
      `,
      tests: [
        [
          'identical to the legacy routing',
          'const legacy = (alert) => { if (alert.type === "security") { return alert.severity === "critical" ? ["pager", "email", "slack"] : ["email", "slack"]; } else if (alert.type === "billing") { if (alert.severity === "critical") return ["email", "slack"]; return ["email"]; } else if (alert.type === "deploy") { return alert.severity === "info" ? [] : ["slack"]; } else { return alert.severity === "critical" ? ["slack"] : []; } }; for (const type of ["security", "billing", "deploy", "infra", "", "constructor", "toString"]) for (const severity of ["critical", "warning", "info", "debug", "toString"]) assert.deepStrictEqual(mod.routeAlert({ type, severity }), legacy({ type, severity }), type + "/" + severity);',
        ],
        ['tables drive behavior and are protected', "assert.equal(typeof mod.ROUTES, 'object', 'export ROUTES'); assert.equal(typeof mod.FALLBACK, 'object', 'export FALLBACK'); mod.ROUTES.db = { critical: ['pager'], '*': ['email'] }; try { assert.deepStrictEqual(mod.routeAlert({ type: 'db', severity: 'critical' }), ['pager']); assert.deepStrictEqual(mod.routeAlert({ type: 'db', severity: 'info' }), ['email']); } finally { delete mod.ROUTES.db; } const out = mod.routeAlert({ type: 'security', severity: 'critical' }); out.push('sms'); assert.deepStrictEqual(mod.routeAlert({ type: 'security', severity: 'critical' }), ['pager', 'email', 'slack']);"],
        ["table shape and FALLBACK drives unknown types", "assert.deepStrictEqual(Object.keys(mod.ROUTES).sort(), ['billing', 'deploy', 'security']); for (const t of Object.keys(mod.ROUTES)) assert.ok(Array.isArray(mod.ROUTES[t]['*']), t + ' needs a * entry'); assert.ok(Array.isArray(mod.FALLBACK['*'])); mod.FALLBACK.warning = ['email']; try { assert.deepStrictEqual(mod.routeAlert({ type: 'infra', severity: 'warning' }), ['email']); } finally { delete mod.FALLBACK.warning; }"],
      ],
      hints: ['Each legacy branch becomes one severity map; its "else" becomes the `*` entry.', 'Return [...channels] so callers never hold the table\'s arrays.'],
      why: 'This repeats the premium refactor on a different shape: a two-level decision tree instead of an ordered rule chain. The same discipline applies (pin the legacy behavior with a grid that includes hostile keys, move the decisions into data, keep the fallbacks explicit), and copying the arrays keeps the shared table immutable from the outside.',
      skills: ['design-patterns', 'immutability'],
    }),
  ]
);

export default module_(M, 'Refactoring Toward Patterns', [identify, refactorConditionals, systemsView]);
