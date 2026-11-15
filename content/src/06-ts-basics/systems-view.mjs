import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';

// ---------- Lesson: systems-view ----------
// Final lesson: typed service contracts and health states. Services, instances,
// probes, and load balancers are SIMULATED as plain typed objects and functions.

const CHALLENGE = 'ts-basics/unions-narrowing/systems-view/ts-evaluate-probes-challenge';
const SD = 'system-design';

const HEALTH = code`
  type Status = 'up' | 'degraded' | 'down';
  type Health =
    | { status: 'up'; latencyMs: number }
    | { status: 'degraded'; reason: string }
    | { status: 'down'; since: number };
`;

const ts = (p) =>
  fnEx({
    language: 'ts',
    difficulty: 2,
    ...p,
  });

export default lesson(
  'systems-view',
  'Systems view: TypeScript basics at scale',
  `
## Types as the contract between services

Once an application grows past one process, its pieces talk over the network: an orders service calls billing, a load balancer asks each instance "are you healthy?", a dashboard collects reports from dozens of monitors. Every one of those conversations has a **contract**: the shape of the request and the shape of the reply. TypeScript is how a team writes that contract down once and has the compiler check both sides.

Two ideas from this course carry most of the weight:

1. **Interfaces describe the messages.** In *Interfaces & Object Types* you modelled a user and an invoice. A service contract is the same thing: \`interface ChargeRequest { orderId: string; amountCents: number }\`. In *type vs interface* you saw that shared types live in one module imported with \`import type\`. In a real system that module is shared by both services, so a renamed field breaks the build on both sides instead of breaking production.
2. **Unions with a literal status field describe states.** In *Literal Types & Enum Patterns* you replaced loose strings with literal unions, and in *Narrowing* you checked a field to learn which shape you held. Health checks are the classic use:

~~~ts
type Health =
  | { status: 'up'; latencyMs: number }
  | { status: 'degraded'; reason: string }
  | { status: 'down'; since: number };
~~~

A boolean \`isHealthy\` cannot say *why* an instance is unhealthy or *since when*. This union can, and it makes impossible combinations, such as "down with a latency", impossible to write.

### Worked example: a health-aware label

~~~ts
function label(h: Health): string {
  switch (h.status) {                       // 1. check the literal field
    case 'up':       return 'up (' + h.latencyMs + 'ms)'; // 2. latencyMs exists here
    case 'degraded': return 'degraded: ' + h.reason;      // 3. reason exists here
    case 'down':     return 'down since ' + h.since;      // 4. since exists here
  }
}
~~~

Line 1 narrows on \`status\`. Inside each \`case\`, TypeScript knows exactly which member you hold, so \`h.latencyMs\` compiles only in the \`'up'\` branch. If someone later adds \`{ status: 'draining' }\`, every switch like this one is flagged for review. That is the whole system finding the code that needs updating.

### The erasure warning

Types vanish when TypeScript compiles to JavaScript (you met this as *erasure* in the first lesson). Data that arrives over the network is just text: \`JSON.parse(body) as Order\` is a promise you make to the compiler, not a check. At every service boundary you still need a runtime guard that narrows \`unknown\`, as in *Narrowing*. Typed contracts and runtime checks work together.

All the services, probes, and load balancers in this lesson are simulated with plain objects. The type modelling is exactly what real systems use.

### Common mistakes

- **Booleans for state.** \`{ healthy: boolean; degraded: boolean }\` allows \`healthy: true, degraded: true\`. Use one literal \`status\` field.
- **Trusting \`as\` at the boundary.** A cast is not validation. Check \`unknown\` input field by field.
- **Breaking changes to shared contracts.** Removing or renaming a field breaks every caller that has not deployed yet. Add new fields as **optional** first.
- **Treating "no data" as healthy.** If no health check has reported, you do not know the service is up.
`,
  [
    quiz({
      slug: 'quiz-contract-erasure',
      title: 'Do types reach the network?',
      prompt:
        'Service A sends JSON to service B. B does `const req = JSON.parse(body) as ChargeRequest;`. What happens at runtime if A sends `amountCents` as the string `"500"`?',
      options: [
        'TypeScript throws a TypeError when the cast runs',
        'Nothing checks it: `req.amountCents` is the string "500" despite the type',
        'JSON.parse converts it to the number 500 because of the declared interface type',
        'The request is rejected with HTTP 400 automatically',
      ],
      answer: 1,
      skills: [SD, 'type-narrowing'],
      hints: ['What is left of `as ChargeRequest` after compilation?'],
      explanation:
        'Types are erased, so `as ChargeRequest` compiles to nothing. The string flows on, and code like `amountCents + 100` silently produces "500100". At every service boundary, narrow `unknown` input with real runtime checks before trusting the type.',
    }),
    quiz({
      slug: 'quiz-health-union',
      title: 'Modelling health',
      prompt: 'Which type best models an instance that is up (with a latency), degraded (with a reason), or down (since a timestamp)?',
      options: [
        '{ healthy: boolean; degraded: boolean; latencyMs?: number; reason?: string; since?: number }',
        "{ status: string; info: any }",
        "{ status: 'up'; latencyMs: number } | { status: 'degraded'; reason: string } | { status: 'down'; since: number }",
        'boolean',
      ],
      answer: 2,
      skills: [SD, 'type-narrowing'],
      hints: ['Which option makes "down with a latency" impossible to write?'],
      explanation:
        'The union ties each piece of data to the one state where it makes sense, and narrowing on `status` unlocks it. Two booleans allow nonsense combinations, `string`/`any` checks nothing, and a bare boolean loses the reason and the timestamp that on-call engineers need.',
    }),
    quiz({
      slug: 'quiz-shared-contract',
      title: 'Where does the contract live?',
      difficulty: 2,
      prompt:
        'The orders service and the billing service both need the `ChargeRequest` interface. Which approach catches a renamed field at build time on BOTH sides?',
      options: [
        'Each service declares its own copy of the interface, so the two can be deployed independently',
        'Use `any` for the request so neither side breaks',
        'Put the interface in one shared types module that both services import with `import type`',
        'Describe the fields in a README',
      ],
      answer: 2,
      skills: [SD, 'modules'],
      hints: ['Recall the shared-types quiz in "type vs interface".'],
      explanation:
        'One source of truth means one rename: both services recompile against the new shape, and the mismatch shows up as a type error, not a production incident. Copies drift apart silently. `import type` makes clear the import is erased and adds no runtime coupling.',
    }),
    quiz({
      slug: 'quiz-optional-evolution',
      title: 'Evolving a contract safely',
      difficulty: 2,
      prompt:
        'Billing wants a new `currency` field on `ChargeRequest`. Orders instances deploy gradually, so for an hour some still send the old shape. What should billing do first?',
      options: [
        "Add `currency: string` as required right away and reject every request that arrives without it, so senders update quickly",
        "Add `currency?: string` as optional, default to 'USD' when missing, and require it only after every sender is updated",
        'Rename the interface to `ChargeRequest2` and delete the old one',
        'Change `amountCents` to a string that includes the currency',
      ],
      answer: 1,
      skills: [SD],
      hints: ['During a rolling deploy, old and new senders run at the same time.'],
      explanation:
        'Services do not all deploy at the same moment. An optional field with a sensible default accepts both old and new senders, so the change is backward compatible. Once every sender includes the field, tightening it to required is safe. Making it required on day one rejects every request from the instances that have not updated yet.',
    }),
    outputEx({
      slug: 'output-fleet-summary',
      title: 'Summarize a fleet',
      language: 'ts',
      code: code`
        type Health = { status: 'up'; latencyMs: number } | { status: 'down'; since: number };

        const fleet: Health[] = [
          { status: 'up', latencyMs: 12 },
          { status: 'down', since: 100 },
          { status: 'up', latencyMs: 30 },
        ];
        const up = fleet.filter((h) => h.status === 'up').length;
        console.log(up + '/' + fleet.length + ' up');
        for (const h of fleet) console.log(h.status === 'up' ? h.latencyMs + 'ms' : 'down since ' + h.since);
      `,
      skills: [SD, 'type-narrowing'],
      hints: ['The ternary narrows: the true branch can read `latencyMs`, the false branch `since`.'],
      explanation:
        'Two of three instances are up, so the first line is "2/3 up". The loop narrows each entry on `status`: up entries print their latency, the down entry prints its timestamp. The union guarantees each branch reads a field that exists.',
    }),
    outputEx({
      slug: 'output-erased-contract',
      title: 'The cast that lied',
      language: 'ts',
      code: code`
        interface Order {
          id: string;
          qty: number;
        }

        const wire = '{"id":"o-1","qty":"3"}';
        const order = JSON.parse(wire) as Order;
        console.log(typeof order.qty);
        console.log(order.qty + 1);
      `,
      skills: [SD, 'type-narrowing'],
      hints: ['`as Order` is erased. What type does JSON give `"3"`?'],
      explanation:
        'The sender put quotes around 3, so `qty` is the string "3" at runtime and `"3" + 1` concatenates to "31". The interface promised a number, but casts are not checks. This is why every service boundary needs a runtime guard.',
    }),
    ts({
      slug: 'ts-health-label',
      title: 'Label a health state',
      skills: [SD, 'type-narrowing'],
      prompt: code`
        Using the \`Health\` union from the lesson, export \`healthLabel(h: Health): string\`:
        - up → \`'up (12ms)'\`
        - degraded → \`'degraded: <reason>'\`
        - down → \`'down since <since>'\`
      `,
      fn: 'healthLabel',
      cases: [
        { args: [{ status: 'up', latencyMs: 12 }], expect: 'up (12ms)' },
        { args: [{ status: 'degraded', reason: 'disk 91% full' }], expect: 'degraded: disk 91% full' },
        { args: [{ status: 'down', since: 1700 }], expect: 'down since 1700' },
      ],
      starter: HEALTH + '\n\nexport function healthLabel(h: Health): string {\n  // your code here\n}\n',
      solution:
        HEALTH +
        '\n\n' +
        code`

          export function healthLabel(h: Health): string {
            switch (h.status) {
              case 'up':
                return 'up (' + h.latencyMs + 'ms)';
              case 'degraded':
                return 'degraded: ' + h.reason;
              case 'down':
                return 'down since ' + h.since;
            }
          }
        `,
      hints: ['Switch on `h.status`. Each case can read only its own fields.'],
      explanation:
        'Switching on the literal field narrows `h` in each branch, so the compiler confirms you read `latencyMs` only when it exists. Status pages and alert messages are built from exactly this kind of function.',
    }),
    ts({
      slug: 'ts-overall-status',
      title: 'Worst status wins',
      skills: [SD, 'reliability'],
      prompt: code`
        A system's overall status is its worst component. Export \`overallStatus(checks: Health[]): Status\`:
        - any \`'down'\` → \`'down'\`;
        - otherwise any \`'degraded'\` → \`'degraded'\`;
        - otherwise \`'up'\`;
        - **an empty array → \`'down'\`**: no reports is no evidence of health.
      `,
      fn: 'overallStatus',
      cases: [
        { args: [[{ status: 'up', latencyMs: 5 }, { status: 'up', latencyMs: 9 }]], expect: 'up' },
        { args: [[{ status: 'up', latencyMs: 5 }, { status: 'degraded', reason: 'slow' }]], expect: 'degraded' },
        { args: [[{ status: 'degraded', reason: 'slow' }, { status: 'down', since: 3 }, { status: 'up', latencyMs: 1 }]], expect: 'down' },
        { args: [[]], expect: 'down' },
      ],
      starter: HEALTH + '\n\nexport function overallStatus(checks: Health[]): Status {\n  // your code here\n}\n',
      solution:
        HEALTH +
        '\n\n' +
        code`

          export function overallStatus(checks: Health[]): Status {
            if (checks.length === 0) return 'down';
            if (checks.some((c) => c.status === 'down')) return 'down';
            if (checks.some((c) => c.status === 'degraded')) return 'degraded';
            return 'up';
          }
        `,
      hints: ['`some` answers "is there at least one...?"', 'Check the empty case first, because `some` on `[]` is false and would fall through to up.'],
      explanation:
        'A chain of dependencies is only as healthy as its weakest link, so the worst status wins. The empty case is the subtle one: monitors that crashed send nothing, and a dashboard that shows green because nothing reported hides a real outage. The return type `Status` stops a typo like `"dwn"` at compile time.',
    }),
    ts({
      slug: 'ts-pick-instance',
      title: 'Health-aware load balancing',
      skills: [SD, 'scalability'],
      prompt: code`
        A (simulated) load balancer chooses where to send the next request. Export \`pickInstance(instances: Instance[]): string | null\`, where \`interface Instance { id: string; health: Health }\`:
        - prefer \`'up'\` instances, choosing the lowest \`latencyMs\` (first one on ties);
        - if none are up, the first \`'degraded'\` instance;
        - never a \`'down'\` instance. If nothing qualifies, return \`null\`.
      `,
      fn: 'pickInstance',
      cases: [
        {
          args: [[
            { id: 'a', health: { status: 'up', latencyMs: 40 } },
            { id: 'b', health: { status: 'up', latencyMs: 15 } },
            { id: 'c', health: { status: 'degraded', reason: 'gc pauses' } },
          ]],
          expect: 'b',
        },
        {
          args: [[
            { id: 'a', health: { status: 'down', since: 9 } },
            { id: 'b', health: { status: 'degraded', reason: 'x' } },
            { id: 'c', health: { status: 'degraded', reason: 'y' } },
          ]],
          expect: 'b',
        },
        {
          args: [[
            { id: 'a', health: { status: 'up', latencyMs: 20 } },
            { id: 'b', health: { status: 'up', latencyMs: 20 } },
          ]],
          expect: 'a',
        },
        { args: [[{ id: 'a', health: { status: 'down', since: 1 } }]], expect: null },
        { args: [[]], expect: null },
      ],
      starter: HEALTH + '\ninterface Instance { id: string; health: Health }\n\nexport function pickInstance(instances: Instance[]): string | null {\n  // your code here\n}\n',
      solution:
        HEALTH +
        '\n\n' +
        code`
          interface Instance { id: string; health: Health }

          export function pickInstance(instances: Instance[]): string | null {
            let best: string | null = null;
            let bestLatency = Infinity;
            for (const inst of instances) {
              const h = inst.health;
              if (h.status === 'up' && h.latencyMs < bestLatency) {
                best = inst.id;
                bestLatency = h.latencyMs;
              }
            }
            if (best !== null) return best;
            const degraded = instances.find((i) => i.health.status === 'degraded');
            return degraded ? degraded.id : null;
          }
        `,
      hints: [
        'Narrow `h.status === "up"` before reading `h.latencyMs`.',
        'Track the best up instance with strictly-less so the first wins ties. Fall back to `find` for degraded.',
      ],
      explanation:
        'Real load balancers do this every few milliseconds: skip instances that failed health checks, prefer the fastest healthy ones, and use degraded capacity only when nothing better exists. The `string | null` return type forces the caller to handle "no healthy instance", typically a fast 503 instead of a hang.',
    }),
    ts({
      slug: 'ts-is-order-request',
      title: 'Guard the service boundary',
      skills: [SD, 'type-narrowing'],
      prompt: code`
        The orders service receives \`unknown\` JSON. Export \`isOrderRequest(x: unknown): boolean\`, which returns \`true\` only if \`x\` matches:

        ~~~ts
        interface OrderRequest { orderId: string; quantity: number; express?: boolean }
        ~~~

        \`orderId\` must be a non-empty string, \`quantity\` a positive integer, and \`express\`, if present, a boolean. \`null\` and arrays are not orders.
      `,
      fn: 'isOrderRequest',
      cases: [
        { args: [{ orderId: 'o-1', quantity: 2 }], expect: true },
        { args: [{ orderId: 'o-1', quantity: 2, express: true }], expect: true },
        { args: [{ orderId: '', quantity: 2 }], expect: false },
        { args: [{ orderId: 'o-1', quantity: '2' }], expect: false },
        { args: [{ orderId: 'o-1', quantity: 1.5 }], expect: false },
        { args: [{ orderId: 'o-1', quantity: 0 }], expect: false },
        { args: [{ orderId: 'o-1', quantity: 1, express: 'yes' }], expect: false },
        { args: [null], expect: false },
        { args: [['o-1', 2]], expect: false },
      ],
      starter: 'export function isOrderRequest(x: unknown): boolean {\n  // your code here\n}\n',
      solution: code`
        export function isOrderRequest(x: unknown): boolean {
          if (typeof x !== 'object' || x === null || Array.isArray(x)) return false;
          const o = x as { orderId?: unknown; quantity?: unknown; express?: unknown };
          if (typeof o.orderId !== 'string' || o.orderId === '') return false;
          if (typeof o.quantity !== 'number' || !Number.isInteger(o.quantity) || o.quantity <= 0) return false;
          if (o.express !== undefined && typeof o.express !== 'boolean') return false;
          return true;
        }
      `,
      hints: [
        'Start with `typeof x === "object"`, then exclude `null` (the typeof trap) and arrays.',
        '`Number.isInteger` rejects 1.5 and also non-numbers.',
      ],
      explanation:
        'This guard is the runtime half of the contract: the interface says what valid looks like, and the guard proves it for data the compiler never saw. Each check rejects one real failure: a quoted number from a careless client, a fractional quantity, or a wrong type on an optional flag. Run this guard first in every handler, and the rest of the code can trust the type.',
    }),
    ts({
      slug: 'ts-to-http',
      title: 'Map a lookup result to HTTP',
      skills: [SD, 'http-semantics'],
      prompt: code`
        An internal lookup returns:

        ~~~ts
        type LookupResult =
          | { kind: 'found'; item: { id: string; name: string } }
          | { kind: 'missing'; id: string }
          | { kind: 'invalid'; reason: string };
        ~~~

        Export \`toHttp(r: LookupResult): { status: number; body: object }\`:
        found → \`{ status: 200, body: item }\`; missing → \`{ status: 404, body: { error: 'not found: <id>' } }\`; invalid → \`{ status: 400, body: { error: reason } }\`.
      `,
      fn: 'toHttp',
      cases: [
        { args: [{ kind: 'found', item: { id: 'p1', name: 'Lamp' } }], expect: { status: 200, body: { id: 'p1', name: 'Lamp' } } },
        { args: [{ kind: 'missing', id: 'p9' }], expect: { status: 404, body: { error: 'not found: p9' } } },
        { args: [{ kind: 'invalid', reason: 'id must start with p' }], expect: { status: 400, body: { error: 'id must start with p' } } },
      ],
      starter: "type LookupResult =\n  | { kind: 'found'; item: { id: string; name: string } }\n  | { kind: 'missing'; id: string }\n  | { kind: 'invalid'; reason: string };\n\nexport function toHttp(r: LookupResult): { status: number; body: object } {\n  // your code here\n}\n",
      solution: code`
        type LookupResult =
          | { kind: 'found'; item: { id: string; name: string } }
          | { kind: 'missing'; id: string }
          | { kind: 'invalid'; reason: string };

        export function toHttp(r: LookupResult): { status: number; body: object } {
          if (r.kind === 'found') return { status: 200, body: r.item };
          if (r.kind === 'missing') return { status: 404, body: { error: 'not found: ' + r.id } };
          return { status: 400, body: { error: r.reason } };
        }
      `,
      hints: ['Each `if` on `r.kind` narrows `r`. After two returns, only `invalid` is left.'],
      explanation:
        'Keeping the internal result separate from the HTTP response is a service boundary in miniature: the lookup knows nothing about status codes, and the edge decides how each outcome looks on the wire. Narrowing by elimination means the final line can read `r.reason` without a check.',
    }),
    ts({
      slug: 'ts-normalize-config',
      title: 'Normalize a service config',
      skills: [SD, 'crud-validation'],
      prompt: code`
        Deployment files are written by people, so a port may arrive as \`8080\` or \`"8080"\`. Export \`normalizeConfig(raw: RawConfig): ServiceConfig\` with

        ~~~ts
        type Region = 'us-east' | 'eu-west' | 'ap-south';
        interface RawConfig { name: string; port: string | number; replicas?: number; region?: Region }
        interface ServiceConfig { name: string; port: number; replicas: number; region: Region }
        ~~~

        Convert \`port\` to a number, default \`replicas\` to \`1\` and \`region\` to \`'us-east'\`.
      `,
      fn: 'normalizeConfig',
      cases: [
        { args: [{ name: 'orders', port: '8080' }], expect: { name: 'orders', port: 8080, replicas: 1, region: 'us-east' } },
        { args: [{ name: 'search', port: 9200, replicas: 3, region: 'eu-west' }], expect: { name: 'search', port: 9200, replicas: 3, region: 'eu-west' } },
        { args: [{ name: 'jobs', port: '7000', replicas: 0 }], expect: { name: 'jobs', port: 7000, replicas: 0, region: 'us-east' } },
      ],
      starter:
        "type Region = 'us-east' | 'eu-west' | 'ap-south';\ninterface RawConfig { name: string; port: string | number; replicas?: number; region?: Region }\ninterface ServiceConfig { name: string; port: number; replicas: number; region: Region }\n\nexport function normalizeConfig(raw: RawConfig): ServiceConfig {\n  // your code here\n}\n",
      solution: code`
        type Region = 'us-east' | 'eu-west' | 'ap-south';
        interface RawConfig { name: string; port: string | number; replicas?: number; region?: Region }
        interface ServiceConfig { name: string; port: number; replicas: number; region: Region }

        export function normalizeConfig(raw: RawConfig): ServiceConfig {
          return {
            name: raw.name,
            port: typeof raw.port === 'string' ? Number(raw.port) : raw.port,
            replicas: raw.replicas ?? 1,
            region: raw.region ?? 'us-east',
          };
        }
      `,
      hints: ['Narrow `port` with `typeof`.', 'Use `??`, not `||`: zero replicas (scaled to zero) is a real setting.'],
      explanation:
        'A loose input type (`RawConfig`) and a strict output type (`ServiceConfig`) mark the line where messy human input becomes trustworthy data. Everything downstream can rely on `port: number` and a required region. The `replicas: 0` case shows why `??` beats `||` for defaults: scaling a worker to zero is deliberate, not missing.',
    }),
    ts({
      slug: 'ts-latency-budget',
      title: 'Check a latency budget',
      skills: [SD, 'observability'],
      prompt: code`
        One user request calls several services in sequence. Export \`latencyBudget(calls: [string, number][], budgetMs: number): { total: number; over: boolean; slowest: string | null }\`. Each tuple is \`[serviceName, ms]\`. \`total\` is the sum, \`over\` is \`total > budgetMs\`, and \`slowest\` is the name with the largest ms (first on ties, \`null\` for no calls).
      `,
      fn: 'latencyBudget',
      cases: [
        { args: [[['auth', 20], ['catalog', 85], ['pricing', 40]], 200], expect: { total: 145, over: false, slowest: 'catalog' } },
        { args: [[['auth', 20], ['search', 300]], 250], expect: { total: 320, over: true, slowest: 'search' } },
        { args: [[['a', 50], ['b', 50]], 100], expect: { total: 100, over: false, slowest: 'a' } },
        { args: [[], 100], expect: { total: 0, over: false, slowest: null } },
      ],
      starter: 'export function latencyBudget(calls: [string, number][], budgetMs: number): { total: number; over: boolean; slowest: string | null } {\n  // your code here\n}\n',
      solution: code`
        export function latencyBudget(calls: [string, number][], budgetMs: number): { total: number; over: boolean; slowest: string | null } {
          let total = 0;
          let slowest: string | null = null;
          let max = -Infinity;
          for (const [name, ms] of calls) {
            total += ms;
            if (ms > max) {
              max = ms;
              slowest = name;
            }
          }
          return { total, over: total > budgetMs, slowest };
        }
      `,
      hints: ['Destructure each tuple in the loop: `for (const [name, ms] of calls)`.', 'Strictly-greater keeps the first on ties.'],
      explanation:
        'Sequential calls add up, so a page with a 200ms budget cannot afford a slow dependency in the chain. Naming the slowest call tells you where to add a cache or run calls in parallel. The tuple type `[string, number]`, from *Typed Arrays & Tuples*, documents the position of each field.',
    }),
    ts({
      slug: 'ts-route-region',
      title: 'Regional failover',
      skills: [SD, 'reliability'],
      prompt: code`
        Users are served from a home region, with failover. Export \`routeRegion(country: string, health: Record<Region, Status>): Region | null\`, where \`type Region = 'us-east' | 'eu-west' | 'ap-south'\`:
        - home region: \`'DE'\`, \`'FR'\`, \`'GB'\` → \`'eu-west'\`; \`'JP'\`, \`'IN'\`, \`'AU'\` → \`'ap-south'\`; any other country → \`'us-east'\`;
        - if the home region is \`'up'\` or \`'degraded'\`, use it;
        - if it is \`'down'\`, use the first region in the order \`['us-east', 'eu-west', 'ap-south']\` whose status is \`'up'\`;
        - if none is up, return \`null\`.
      `,
      fn: 'routeRegion',
      cases: [
        { args: ['DE', { 'us-east': 'up', 'eu-west': 'up', 'ap-south': 'up' }], expect: 'eu-west' },
        { args: ['DE', { 'us-east': 'up', 'eu-west': 'degraded', 'ap-south': 'up' }], expect: 'eu-west' },
        { args: ['JP', { 'us-east': 'down', 'eu-west': 'up', 'ap-south': 'down' }], expect: 'eu-west' },
        { args: ['BR', { 'us-east': 'down', 'eu-west': 'degraded', 'ap-south': 'up' }], expect: 'ap-south' },
        { args: ['GB', { 'us-east': 'degraded', 'eu-west': 'down', 'ap-south': 'down' }], expect: null },
      ],
      starter:
        "type Status = 'up' | 'degraded' | 'down';\ntype Region = 'us-east' | 'eu-west' | 'ap-south';\n\nexport function routeRegion(country: string, health: Record<Region, Status>): Region | null {\n  // your code here\n}\n",
      solution: code`
        type Status = 'up' | 'degraded' | 'down';
        type Region = 'us-east' | 'eu-west' | 'ap-south';

        const HOME: Record<string, Region> = { DE: 'eu-west', FR: 'eu-west', GB: 'eu-west', JP: 'ap-south', IN: 'ap-south', AU: 'ap-south' };
        const ORDER: Region[] = ['us-east', 'eu-west', 'ap-south'];

        export function routeRegion(country: string, health: Record<Region, Status>): Region | null {
          const home = HOME[country] ?? 'us-east';
          if (health[home] !== 'down') return home;
          return ORDER.find((r) => health[r] === 'up') ?? null;
        }
      `,
      hints: ['A `Record<string, Region>` lookup table with `?? "us-east"` gives the home region.', 'Failover only to regions that are fully up.'],
      explanation:
        'Staying in a degraded home region is usually better than moving users across an ocean, which costs latency and may break data-residency rules. Only a down region triggers failover, and only to a fully healthy one. The literal `Region` type means a typo in the table or the order list is a compile error, not a 3 a.m. surprise.',
    }),
    ts({
      slug: 'ts-is-compatible',
      title: 'Contract version compatibility',
      skills: [SD],
      prompt: code`
        Services advertise their contract version as a tuple \`[major, minor]\`. A client built against version \`client\` can talk to a server at \`server\` when the **majors are equal** and the server's minor is **at least** the client's (minor versions only add optional fields). Export \`isCompatible(client: [number, number], server: [number, number]): boolean\`.
      `,
      fn: 'isCompatible',
      cases: [
        { args: [[2, 1], [2, 3]], expect: true },
        { args: [[2, 3], [2, 3]], expect: true },
        { args: [[2, 4], [2, 3]], expect: false },
        { args: [[1, 9], [2, 0]], expect: false },
        { args: [[3, 0], [2, 9]], expect: false },
      ],
      starter: 'export function isCompatible(client: [number, number], server: [number, number]): boolean {\n  // your code here\n}\n',
      solution: code`
        export function isCompatible(client: [number, number], server: [number, number]): boolean {
          const [cMajor, cMinor] = client;
          const [sMajor, sMinor] = server;
          return cMajor === sMajor && sMinor >= cMinor;
        }
      `,
      hints: ["Compatibility needs two things: the same major version, and a server minor that is at least the client minor.", 'Destructure both tuples. Majors must match exactly.'],
      explanation:
        'This is semantic versioning applied to a contract: a minor bump only adds (optional fields, new endpoints), so an older client still works against a newer server. A client expecting minor 4 may send fields a minor-3 server does not understand, and a major bump means something was removed or changed. Typing versions as tuples makes the two numbers impossible to swap.',
    }),
    ts({
      slug: 'ts-merge-reports',
      title: 'Merge reports from many monitors',
      skills: [SD, 'observability'],
      prompt: code`
        Several monitors in different regions report on the same services, and they can disagree. Export \`mergeReports(reports: { service: string; status: Status }[]): Record<string, Status>\`, keeping the **worst** status seen per service (down is worse than degraded, which is worse than up).
      `,
      fn: 'mergeReports',
      cases: [
        {
          args: [[
            { service: 'api', status: 'up' },
            { service: 'db', status: 'degraded' },
            { service: 'api', status: 'down' },
            { service: 'db', status: 'up' },
          ]],
          expect: { api: 'down', db: 'degraded' },
        },
        { args: [[{ service: 'cache', status: 'up' }]], expect: { cache: 'up' } },
        { args: [[]], expect: {} },
      ],
      starter: "type Status = 'up' | 'degraded' | 'down';\n\nexport function mergeReports(reports: { service: string; status: Status }[]): Record<string, Status> {\n  // your code here\n}\n",
      solution: code`
        type Status = 'up' | 'degraded' | 'down';

        const RANK: Record<Status, number> = { up: 0, degraded: 1, down: 2 };

        export function mergeReports(reports: { service: string; status: Status }[]): Record<string, Status> {
          const out: Record<string, Status> = {};
          for (const { service, status } of reports) {
            const prev = out[service];
            if (prev === undefined || RANK[status] > RANK[prev]) out[service] = status;
          }
          return out;
        }
      `,
      hints: ['A `Record<Status, number>` ranking table turns "worse" into a number comparison.'],
      explanation:
        'Pessimistic merging is the safe default for alerts: if one region\'s monitor sees the API down, that is worth knowing even if the others see it up, because it may be a regional network split. The `Record<Status, number>` table must cover every status, so if a new status is added, TypeScript demands a rank for it.',
    }),
    ts({
      slug: 'ts-probe-to-health',
      title: 'One probe, one health state',
      reviewOf: CHALLENGE,
      skills: [SD, 'type-narrowing'],
      prompt: code`
        A health checker sends probes to instances. Each probe result is

        ~~~ts
        type Probe =
          | { instance: string; at: number; ok: true; latencyMs: number }
          | { instance: string; at: number; ok: false; error: string };
        ~~~

        Export \`probeToHealth(p: Probe, slowMs: number): Health\` (the lesson's \`Health\`), looking at this single probe only:
        - ok and \`latencyMs <= slowMs\` → \`{ status: 'up', latencyMs }\`;
        - ok but slower than \`slowMs\` → \`{ status: 'degraded', reason: 'slow: <latencyMs>ms' }\`;
        - failed → \`{ status: 'degraded', reason: error }\`. One failure alone is not enough to call an instance down.
      `,
      fn: 'probeToHealth',
      cases: [
        { args: [{ instance: 'a', at: 1, ok: true, latencyMs: 30 }, 100], expect: { status: 'up', latencyMs: 30 } },
        { args: [{ instance: 'a', at: 1, ok: true, latencyMs: 100 }, 100], expect: { status: 'up', latencyMs: 100 } },
        { args: [{ instance: 'a', at: 1, ok: true, latencyMs: 450 }, 100], expect: { status: 'degraded', reason: 'slow: 450ms' } },
        { args: [{ instance: 'a', at: 1, ok: false, error: 'connection refused' }, 100], expect: { status: 'degraded', reason: 'connection refused' } },
      ],
      starter:
        HEALTH +
        "\ntype Probe =\n  | { instance: string; at: number; ok: true; latencyMs: number }\n  | { instance: string; at: number; ok: false; error: string };\n\nexport function probeToHealth(p: Probe, slowMs: number): Health {\n  // your code here\n}\n",
      solution:
        HEALTH +
        '\n\n' +
        code`
          type Probe =
            | { instance: string; at: number; ok: true; latencyMs: number }
            | { instance: string; at: number; ok: false; error: string };

          export function probeToHealth(p: Probe, slowMs: number): Health {
            if (!p.ok) return { status: 'degraded', reason: p.error };
            if (p.latencyMs > slowMs) return { status: 'degraded', reason: 'slow: ' + p.latencyMs + 'ms' };
            return { status: 'up', latencyMs: p.latencyMs };
          }
        `,
      hints: ['`ok` is a literal `true | false` field, so checking it narrows the probe.', 'Exactly `slowMs` still counts as up.'],
      explanation:
        'The boolean literal `ok: true | false` works as a status field: after `if (!p.ok)`, TypeScript knows `p.error` exists. Treating one failed probe as degraded rather than down avoids *flapping*. Networks drop single packets, and pulling an instance out of rotation for one blip wastes capacity. The challenge adds the history that decides when an instance is really down.',
    }),
    writtenEx({
      slug: 'review-billing-contract',
      title: 'Design review: the billing contract',
      difficulty: 2,
      format: 'pr-review',
      skills: [SD, 'type-narrowing'],
      prompt: code`
        A pull request introduces the contract between the orders service and the billing service. Both teams will import it.

        ~~~ts
        export interface Charge {
          id: any;
          amount: number;        // dollars, e.g. 19.99
          isPending: boolean;
          isFailed: boolean;
          isRefunded: boolean;
          failureReason?: string;
          status: string;
        }

        // billing handler
        export function handle(body: string) {
          const charge = JSON.parse(body) as Charge;
          if (charge.isFailed) notify(charge.failureReason!.toUpperCase());
          // ...
        }
        ~~~

        Context: orders and billing deploy independently, several times a day. Last quarter an incident was caused by a client sending \`amount\` as a string.

        Review the contract and handler. Name each problem, the production failure it allows, and a better typed design using techniques from this course.
      `,
      starter: 'Problems:\n\nWhat can go wrong in production:\n\nImproved contract and handler:\n',
      solution: code`
        Problems:
        1. Three booleans plus a free-form status string allow contradictions: isPending and isFailed both true, or status "paid" while isFailed is true. Each consumer will interpret them differently.
        2. failureReason is optional and unrelated to isFailed, so the handler uses a non-null assertion (!) and will crash with a TypeError when a failed charge has no reason.
        3. id: any switches off checking for the most important field.
        4. amount in floating-point dollars: 19.99 cannot be represented exactly, and sums drift. Use integer cents.
        5. JSON.parse(...) as Charge is a cast, not validation. The string-amount incident will happen again because nothing checks the wire data.
        6. Independent deploys: there is no version or evolution plan, so removing or renaming a field will break whichever side deploys second.

        Improved design:
        type ChargeState =
          | { status: 'pending' }
          | { status: 'succeeded'; capturedAt: number }
          | { status: 'failed'; reason: string }
          | { status: 'refunded'; refundedAt: number };
        interface Charge { id: string; amountCents: number; currency: 'USD' | 'EUR'; state: ChargeState; version: 1 }

        The handler parses to unknown, runs an isCharge guard (typeof checks, Number.isInteger(amountCents), a known status), and returns 400 on failure. Then it switches on state.status: inside 'failed', reason is guaranteed, so no ! is needed. Keep the type in one shared module imported with import type, and add new fields as optional first so rolling deploys stay compatible.
      `,
      rubric: [
        { id: 'boolean-soup', label: 'Identifies that the booleans plus status string allow contradictory states and proposes one union with a literal status field.' },
        { id: 'reason-tied-to-state', label: 'Explains the crash risk of `failureReason!` and ties the reason to the failed state so narrowing guarantees it.' },
        { id: 'runtime-guard', label: 'States that `as Charge` does not validate and proposes a runtime guard on unknown input (recalling the string-amount incident).' },
        { id: 'money-and-any', label: 'Flags `id: any` and/or floating-point dollars, proposing `string` ids and integer cents.' },
        { id: 'evolution', label: 'Addresses independent deploys: a shared types module, optional-first additions, or an explicit version field.' },
      ],
      hints: ['List every combination of the three booleans, and ask which ones make sense.', 'What does `!` promise, and who checks that promise?'],
      explanation:
        'A shared contract is a promise between teams that deploy separately, so it must make illegal states unrepresentable and be checked at runtime where the data enters. The course tools do exactly that: literal unions for state, narrowing to unlock state-specific fields, guards on unknown input, and optional-first evolution.',
    }),
    ts({
      slug: 'ts-evaluate-probes-challenge',
      title: 'Challenge: health checker over time',
      difficulty: 3,
      skills: [SD, 'reliability'],
      prompt: code`
        Build the core of a (simulated) health checker. Using \`Probe\` from the previous exercise and the lesson's \`Health\`, export

        ~~~ts
        evaluateProbes(probes: Probe[], opts: { failThreshold: number; slowMs: number }): Record<string, Health>
        ~~~

        Process probes in array order, tracking each instance separately. Return the **final** health of every instance seen:
        - If the instance's latest run of consecutive failed probes has length \`>= failThreshold\` → \`{ status: 'down', since }\`, where \`since\` is the \`at\` of the **first** failure in that run.
        - Else if its latest probe failed (a run shorter than the threshold) → \`{ status: 'degraded', reason: <latest error> }\`.
        - Else (latest probe ok): \`latencyMs > slowMs\` → \`{ status: 'degraded', reason: 'slow: <latencyMs>ms' }\`, otherwise \`{ status: 'up', latencyMs }\`.

        Any successful probe ends a failure run.
      `,
      fn: 'evaluateProbes',
      cases: [
        {
          args: [
            [
              { instance: 'a', at: 1, ok: true, latencyMs: 20 },
              { instance: 'b', at: 1, ok: false, error: 'timeout' },
              { instance: 'b', at: 2, ok: false, error: 'timeout' },
              { instance: 'a', at: 2, ok: true, latencyMs: 25 },
              { instance: 'b', at: 3, ok: false, error: 'refused' },
            ],
            { failThreshold: 3, slowMs: 100 },
          ],
          expect: { a: { status: 'up', latencyMs: 25 }, b: { status: 'down', since: 1 } },
        },
        {
          args: [
            [
              { instance: 'a', at: 1, ok: false, error: 'timeout' },
              { instance: 'a', at: 2, ok: false, error: 'timeout' },
              { instance: 'a', at: 3, ok: true, latencyMs: 10 },
              { instance: 'a', at: 4, ok: false, error: 'reset' },
            ],
            { failThreshold: 2, slowMs: 100 },
          ],
          expect: { a: { status: 'degraded', reason: 'reset' } },
        },
        {
          args: [
            [
              { instance: 'a', at: 1, ok: false, error: 'x' },
              { instance: 'a', at: 2, ok: true, latencyMs: 300 },
              { instance: 'b', at: 2, ok: true, latencyMs: 100 },
            ],
            { failThreshold: 2, slowMs: 100 },
          ],
          expect: { a: { status: 'degraded', reason: 'slow: 300ms' }, b: { status: 'up', latencyMs: 100 } },
        },
        {
          args: [
            [
              { instance: 'c', at: 5, ok: true, latencyMs: 10 },
              { instance: 'c', at: 6, ok: false, error: 'oom' },
              { instance: 'c', at: 7, ok: false, error: 'oom' },
              { instance: 'c', at: 8, ok: false, error: 'oom' },
              { instance: 'c', at: 9, ok: false, error: 'oom' },
            ],
            { failThreshold: 2, slowMs: 50 },
          ],
          expect: { c: { status: 'down', since: 6 } },
        },
        { args: [[], { failThreshold: 3, slowMs: 100 }], expect: {} },
      ],
      starter:
        HEALTH +
        "\ntype Probe =\n  | { instance: string; at: number; ok: true; latencyMs: number }\n  | { instance: string; at: number; ok: false; error: string };\n\nexport function evaluateProbes(probes: Probe[], opts: { failThreshold: number; slowMs: number }): Record<string, Health> {\n  // track per instance: the failure run and the latest probe\n}\n",
      solution:
        HEALTH +
        '\n\n' +
        code`
          type Probe =
            | { instance: string; at: number; ok: true; latencyMs: number }
            | { instance: string; at: number; ok: false; error: string };

          interface Track { fails: number; firstFailAt: number; last: Probe }

          export function evaluateProbes(probes: Probe[], opts: { failThreshold: number; slowMs: number }): Record<string, Health> {
            const tracks: Record<string, Track> = {};
            for (const p of probes) {
              const t = tracks[p.instance] ?? { fails: 0, firstFailAt: 0, last: p };
              if (p.ok) t.fails = 0;
              else {
                if (t.fails === 0) t.firstFailAt = p.at;
                t.fails++;
              }
              t.last = p;
              tracks[p.instance] = t;
            }
            const out: Record<string, Health> = {};
            for (const id of Object.keys(tracks)) {
              const { fails, firstFailAt, last } = tracks[id];
              if (fails >= opts.failThreshold) out[id] = { status: 'down', since: firstFailAt };
              else if (!last.ok) out[id] = { status: 'degraded', reason: last.error };
              else if (last.latencyMs > opts.slowMs) out[id] = { status: 'degraded', reason: 'slow: ' + last.latencyMs + 'ms' };
              else out[id] = { status: 'up', latencyMs: last.latencyMs };
            }
            return out;
          }
        `,
      hints: [
        'Keep a small record per instance: the current failure count, when the run started, and the latest probe.',
        'Record `firstFailAt` only when a run begins (count was 0). A success resets the count.',
        'Decide each final state in order: down, failed-latest, slow, up. Narrow on `last.ok` before reading `error` or `latencyMs`.',
      ],
      explanation:
        'This is how real load balancers decide to pull an instance: not on one dropped probe, but on a run of consecutive failures. Remembering when the run started gives on-call an honest "down since". Every typed piece from the course works together here: a per-instance record keyed by id, the literal `ok` field narrowing each probe, and the `Health` union making the result impossible to get half-right, since a down state without `since` will not compile.',
    }),
  ]
);
