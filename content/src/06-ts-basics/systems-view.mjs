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

All the services and health checks in this lesson are simulated with plain objects. The type modelling is exactly what real systems use.

### Common mistakes

- **Booleans for state.** \`{ healthy: boolean; degraded: boolean }\` allows \`healthy: true, degraded: true\`. Use one literal \`status\` field.
- **Trusting \`as\` at the boundary.** A cast is not validation. Check \`unknown\` input field by field.
- **Breaking changes to shared contracts.** Removing or renaming a field breaks every caller that has not deployed yet. Add new fields as **optional** first.
- **Treating "no data" as healthy.** If no health check has reported, you do not know the service is up.
`,
  [
    quiz({
      slug: 'quiz-health-union',
      title: 'Modelling health',
      prompt: 'Which type best models an instance that is up (with a latency), degraded (with a reason), or down (since a timestamp)?',
      options: [
        '{ healthy: boolean; degraded: boolean; latencyMs?: number; reason?: string; since?: number }',
        "{ status: 'up' | 'degraded' | 'down'; latencyMs: number | null; reason: string | null; downSince: number | null }",
        "{ status: 'up'; latencyMs: number } | { status: 'degraded'; reason: string } | { status: 'down'; since: number }",
        '{ status: string; info: unknown }',
      ],
      answer: 2,
      skills: [SD, 'type-narrowing'],
      hints: ['Which option makes "down with a latency" impossible to write?'],
      explanation:
        'The union ties each piece of data to the one state where it makes sense, and narrowing on `status` unlocks it. Two booleans allow nonsense combinations ("healthy and degraded"). One status with three nullable fields still lets you write "down with a latency" and forces null checks everywhere. A `string` status with an `unknown` payload checks nothing at all.',
    }),
    quiz({
      slug: 'quiz-optional-evolution',
      title: 'Evolving a contract safely',
      difficulty: 2,
      prompt:
        'Billing wants a new `currency` field on `ChargeRequest`. Orders instances deploy gradually, so for an hour some still send the old shape. What should billing do first?',
      options: [
        "Add `currency: string` as required and reject requests without it",
        "Add `currency?: string`, default it to 'USD', require it later",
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
        { args: [{ orderId: 'o-1', quantity: 1 }], expect: true },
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
          if (!('orderId' in x) || typeof x.orderId !== 'string' || x.orderId === '') return false;
          if (!('quantity' in x) || typeof x.quantity !== 'number' || !Number.isInteger(x.quantity) || x.quantity <= 0) return false;
          if ('express' in x && x.express !== undefined && typeof x.express !== 'boolean') return false;
          return true;
        }
      `,
      hints: [
        'Start with `typeof x === "object"`, then exclude `null` (the typeof trap) and arrays.',
        '`"orderId" in x` makes `x.orderId` readable without a cast; then check its type.',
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
  ]
);
