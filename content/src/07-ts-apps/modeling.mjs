import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: discriminated-unions ----------

const discriminatedUnionsLesson = lesson(
  'discriminated-unions',
  'Discriminated Unions',
  `
## One field that tells you everything

A **discriminated union** models "this value is one of several shapes" with a shared literal field — the *discriminant* — that identifies which shape you hold:

\`\`\`ts
type Shape =
  | { kind: 'square'; size: number }
  | { kind: 'rect'; width: number; height: number }
  | { kind: 'triangle'; base: number; height: number };

function area(shape: Shape): number {
  switch (shape.kind) {
    case 'square':   return shape.size * shape.size;
    case 'rect':     return shape.width * shape.height;
    case 'triangle': return (shape.base * shape.height) / 2;
  }
}
\`\`\`

Line by line: each union member carries \`kind\` with a *different string literal type*. Inside \`case 'square'\`, the compiler **narrows** \`shape\` to the square member, so \`shape.size\` is legal there and nowhere else. If you later add a \`'circle'\` member, every switch that does not handle it stops compiling (with \`noImplicitReturns\`, or an explicit \`never\` check) — the compiler finds all the code you forgot to update.

The same pattern types fallible operations:

\`\`\`ts
type ApiResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };
\`\`\`

Checking \`result.ok\` narrows to the member that actually has \`value\` — you *cannot* touch \`value\` without checking first.

### Common mistakes

- Optional-field soup instead of a union: \`{ kind: string; size?: number; width?: number; ... }\` lets illegal combinations exist.
- Comparing the discriminant to a variable instead of a literal — narrowing only works with literal comparisons.
`,
  [
    quiz({
      slug: 'quiz-discriminant',
      prompt: 'What makes a field usable as a discriminant in a union?',
      options: [
        'It must be named `kind`, because the compiler only narrows on a property that has that exact name',
        'Each union member gives it a different literal type, such as `kind: "square"` and `kind: "rect"`',
        'It must be a number',
        'It must be optional',
      ],
      answer: 1,
      explanation:
        'Any shared field with distinct literal types per member works — kind, type, status, ok. The literal types are what let `switch (shape.kind)` prove which member you hold in each branch; the field name is just convention.',
    }),
    quiz({
      slug: 'quiz-narrowing',
      prompt:
        'Inside this code, why does `result.value` compile in the first branch but error in the second?\n```ts\nif (result.ok) {\n  use(result.value);\n} else {\n  use(result.value); // error\n}\n```',
      options: [
        'The `ok` check narrows the union: the true branch is `{ ok: true; value: T }`, the false one has no `value`',
        'The else branch runs before value is assigned, so the compiler cannot be sure that the property exists in it',
        '`value` is private in the error member',
        'It is a TypeScript bug',
      ],
      answer: 0,
      explanation:
        'The `ok` field is the discriminant: testing it splits the union, and each branch sees only the matching member. This is the whole point — the type system forces the error case to be handled (or at least consciously ignored) before the payload can be touched.',
    }),
    quiz({
      slug: 'quiz-exhaustive',
      prompt: 'You add a new member `{ kind: "circle"; radius: number }` to `Shape`. What does the `never` trick in a switch buy you?\n```ts\ndefault: {\n  const unreachable: never = shape;\n  return unreachable;\n}\n```',
      options: [
        'It silently ignores unknown shapes',
        'Every switch missing the new `circle` case becomes a compile error at the code to update',
        'It throws at runtime for circles',
        'Nothing — `never` is only documentation, so the switch keeps compiling and circles fall through quietly',
      ],
      answer: 1,
      explanation:
        'If all cases are handled, `shape` in the default branch has type `never` and the assignment type-checks. Add a member without a case and `shape` is now `{ kind: "circle"; ... }` there — not assignable to `never` — so the compiler lists every out-of-date switch. Exhaustiveness checking is the superpower of discriminated unions.',
    }),
    outputEx({
      slug: 'output-area-switch',
      language: 'ts',
      code: code`
        type Shape =
          | { kind: 'square'; size: number }
          | { kind: 'rect'; width: number; height: number };

        function area(shape: Shape): number {
          switch (shape.kind) {
            case 'square': return shape.size * shape.size;
            case 'rect': return shape.width * shape.height;
          }
        }
        const shapes: Shape[] = [
          { kind: 'square', size: 3 },
          { kind: 'rect', width: 2, height: 5 },
        ];
        for (const s of shapes) {
          console.log(s.kind + ': ' + area(s));
        }
        console.log(shapes.length);
      `,
      explanation:
        'The switch dispatches on the discriminant: the square computes 3 × 3 = 9, the rect 2 × 5 = 10, each line prefixed by its kind. Types are erased at runtime — what remains is an ordinary switch on a string property.',
    }),
    ...variants(
      [
        {
          slug: 'area',
          fn: 'area',
          desc: "computes the area of `{ kind: 'square'; size }` (size²), `{ kind: 'rect'; width; height }` (width × height), or `{ kind: 'triangle'; base; height }` (base × height ÷ 2). Switch on `shape.kind`",
          cases: [
            { args: [{ kind: 'square', size: 3 }], expect: 9 },
            { args: [{ kind: 'rect', width: 2, height: 5 }], expect: 10 },
            { args: [{ kind: 'triangle', base: 6, height: 4 }], expect: 12 },
          ],
          starter: code`
            type Shape =
              | { kind: 'square'; size: number }
              | { kind: 'rect'; width: number; height: number }
              | { kind: 'triangle'; base: number; height: number };

            export function area(shape: Shape): number {
              // switch on shape.kind
            }
          `,
          sol: code`
            type Shape =
              | { kind: 'square'; size: number }
              | { kind: 'rect'; width: number; height: number }
              | { kind: 'triangle'; base: number; height: number };

            export function area(shape: Shape): number {
              switch (shape.kind) {
                case 'square':
                  return shape.size * shape.size;
                case 'rect':
                  return shape.width * shape.height;
                case 'triangle':
                  return (shape.base * shape.height) / 2;
              }
            }
          `,
          nudge: "Switch on kind; each case uses only that shape own fields.",
          hint: 'One case per kind; each case may use only that member’s fields.',
          why: 'Each case body sees a narrowed shape: `shape.size` only exists in the square branch. The compiler verifies you used the right fields per kind — write `shape.width` under `case "square"` and it refuses, which is exactly the bug class this pattern eliminates.',
        },
        {
          slug: 'perimeter',
          fn: 'perimeter',
          desc: "computes the perimeter of `{ kind: 'square'; size }` (4 × size), `{ kind: 'rect'; width; height }` (2 × (width + height)), or `{ kind: 'triangle'; a; b; c }` (a + b + c)",
          cases: [
            { args: [{ kind: 'square', size: 3 }], expect: 12 },
            { args: [{ kind: 'rect', width: 2, height: 5 }], expect: 14 },
            { args: [{ kind: 'triangle', a: 3, b: 4, c: 5 }], expect: 12 },
          ],
          starter: code`
            type Shape =
              | { kind: 'square'; size: number }
              | { kind: 'rect'; width: number; height: number }
              | { kind: 'triangle'; a: number; b: number; c: number };

            export function perimeter(shape: Shape): number {
              // your code here
            }
          `,
          sol: code`
            type Shape =
              | { kind: 'square'; size: number }
              | { kind: 'rect'; width: number; height: number }
              | { kind: 'triangle'; a: number; b: number; c: number };

            export function perimeter(shape: Shape): number {
              switch (shape.kind) {
                case 'square':
                  return 4 * shape.size;
                case 'rect':
                  return 2 * (shape.width + shape.height);
                case 'triangle':
                  return shape.a + shape.b + shape.c;
              }
            }
          `,
          nudge: "Switch on kind again; only the formulas differ from area.",
          hint: 'Same switch skeleton as area, different formulas — note the triangle carries three sides here, not base/height.',
          why: 'Notice the triangle member has *different fields* than it did for area — the union definition lives with the function that needs it. Perimeter needs sides; area needed base and height. Modeling per use case keeps each union honest.',
        },
        {
          slug: 'describe-shape',
          fn: 'describeShape',
          desc: "returns a human label: square → `'square 3x3'`, rect → `'rect 2x5'`, triangle (base/height) → `'triangle base 6'` (numbers taken from the fields, built with string concatenation)",
          cases: [
            { args: [{ kind: 'square', size: 3 }], expect: 'square 3x3' },
            { args: [{ kind: 'rect', width: 2, height: 5 }], expect: 'rect 2x5' },
            { args: [{ kind: 'triangle', base: 6, height: 4 }], expect: 'triangle base 6' },
          ],
          starter: code`
            type Shape =
              | { kind: 'square'; size: number }
              | { kind: 'rect'; width: number; height: number }
              | { kind: 'triangle'; base: number; height: number };

            export function describeShape(shape: Shape): string {
              // your code here
            }
          `,
          sol: code`
            type Shape =
              | { kind: 'square'; size: number }
              | { kind: 'rect'; width: number; height: number }
              | { kind: 'triangle'; base: number; height: number };

            export function describeShape(shape: Shape): string {
              switch (shape.kind) {
                case 'square':
                  return 'square ' + shape.size + 'x' + shape.size;
                case 'rect':
                  return 'rect ' + shape.width + 'x' + shape.height;
                case 'triangle':
                  return 'triangle base ' + shape.base;
              }
            }
          `,
          nudge: "Switch on kind and build the label from that shape own fields.",
          hint: 'Each branch builds its own string from its own fields.',
          why: 'Rendering is the other common consumer of a union: one branch per kind, each reading only its member’s fields. When the same switch shape appears in area, perimeter, and describe, you are seeing why some codebases flip to a handlers-object pattern — this lesson’s challenge.',
        },
        {
          slug: 'scale-shape',
          fn: 'scaleShape',
          desc: 'returns a NEW shape of the same kind with every dimension multiplied by `factor` (square: size; rect: width and height; triangle: base and height). Do not mutate the input',
          cases: [
            { args: [{ kind: 'square', size: 3 }, 2], expect: { kind: 'square', size: 6 } },
            { args: [{ kind: 'rect', width: 2, height: 5 }, 3], expect: { kind: 'rect', width: 6, height: 15 } },
            { args: [{ kind: 'triangle', base: 6, height: 4 }, 0.5], expect: { kind: 'triangle', base: 3, height: 2 } },
          ],
          starter: code`
            type Shape =
              | { kind: 'square'; size: number }
              | { kind: 'rect'; width: number; height: number }
              | { kind: 'triangle'; base: number; height: number };

            export function scaleShape(shape: Shape, factor: number): Shape {
              // return a new object per kind
            }
          `,
          sol: code`
            type Shape =
              | { kind: 'square'; size: number }
              | { kind: 'rect'; width: number; height: number }
              | { kind: 'triangle'; base: number; height: number };

            export function scaleShape(shape: Shape, factor: number): Shape {
              switch (shape.kind) {
                case 'square':
                  return { kind: 'square', size: shape.size * factor };
                case 'rect':
                  return { kind: 'rect', width: shape.width * factor, height: shape.height * factor };
                case 'triangle':
                  return { kind: 'triangle', base: shape.base * factor, height: shape.height * factor };
              }
            }
          `,
          nudge: "Return a new shape of the same kind with every dimension multiplied.",
          hint: 'Return fresh object literals; spread also works: { ...shape, size: shape.size * factor }.',
          why: 'A union-in, union-out transformer: each branch constructs a new literal of the same member type, so the output is still a valid Shape and the input is untouched. Returning `Shape` (not the narrowed member) keeps the function composable with everything else that accepts shapes.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          language: 'ts',
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'api-message',
          fn: 'apiMessage',
          desc: "formats an API result for display. For `{ status: 'success'; data: string }` return `'OK: ' + data`; for `{ status: 'error'; code: number; message: string }` return `'Error ' + code + ': ' + message`; for `{ status: 'loading' }` return `'Loading...'`",
          cases: [
            { args: [{ status: 'success', data: 'saved' }], expect: 'OK: saved' },
            { args: [{ status: 'error', code: 404, message: 'not found' }], expect: 'Error 404: not found' },
            { args: [{ status: 'loading' }], expect: 'Loading...' },
          ],
          starter: code`
            type ApiState =
              | { status: 'success'; data: string }
              | { status: 'error'; code: number; message: string }
              | { status: 'loading' };

            export function apiMessage(state: ApiState): string {
              // your code here
            }
          `,
          sol: code`
            type ApiState =
              | { status: 'success'; data: string }
              | { status: 'error'; code: number; message: string }
              | { status: 'loading' };

            export function apiMessage(state: ApiState): string {
              switch (state.status) {
                case 'success':
                  return 'OK: ' + state.data;
                case 'error':
                  return 'Error ' + state.code + ': ' + state.message;
                case 'loading':
                  return 'Loading...';
              }
            }
          `,
          nudge: "The status field tells you which union member you have.",
          hint: 'The discriminant here is named status, not kind — the pattern is identical.',
          why: 'This is the UI-state union every frontend ends up with: loading has no payload, success has data, error has code and message — and no impossible combination (like loading-with-error) can even be constructed. The switch renders each state from exactly the fields that exist in it.',
        },
        {
          slug: 'unwrap-or',
          fn: 'unwrapOr',
          desc: "extracts the value from a result union: for `{ ok: true; value }` return the value; for `{ ok: false; error }` return `fallback`. Signature: `unwrapOr<T>(result: { ok: true; value: T } | { ok: false; error: string }, fallback: T): T`",
          cases: [
            { args: [{ ok: true, value: 42 }, 0], expect: 42 },
            { args: [{ ok: false, error: 'boom' }, 0], expect: 0 },
            { args: [{ ok: true, value: null }, 'x'], expect: null },
          ],
          starter: code`
            type Result<T> = { ok: true; value: T } | { ok: false; error: string };

            export function unwrapOr<T>(result: Result<T>, fallback: T): T {
              // your code here
            }
          `,
          sol: code`
            type Result<T> = { ok: true; value: T } | { ok: false; error: string };

            export function unwrapOr<T>(result: Result<T>, fallback: T): T {
              return result.ok ? result.value : fallback;
            }
          `,
          nudge: "When ok is true return value; otherwise return the fallback.",
          hint: 'A boolean discriminant narrows in a plain conditional — no switch needed.',
          why: 'With a boolean discriminant, `result.ok ?` is enough to narrow: the true arm sees the value member, the false arm the error member. The `{ ok: true, value: null }` case shows why unions beat null-checking: null can be a perfectly VALID value when success/failure is tracked separately.',
        },
        {
          slug: 'is-ok',
          fn: 'isOk',
          desc: "is a type guard for the result union: returns `true` exactly when `result.ok` is `true`. Signature: `isOk<T>(result: Result<T>): result is { ok: true; value: T }` — note the `result is ...` return type",
          cases: [
            { args: [{ ok: true, value: 1 }], expect: true },
            { args: [{ ok: false, error: 'x' }], expect: false },
            { args: [{ ok: true, value: null }], expect: true, label: 'a null value is still ok' },
          ],
          starter: code`
            type Result<T> = { ok: true; value: T } | { ok: false; error: string };

            export function isOk<T>(result: Result<T>): result is { ok: true; value: T } {
              // your code here
            }
          `,
          sol: code`
            type Result<T> = { ok: true; value: T } | { ok: false; error: string };

            export function isOk<T>(result: Result<T>): result is { ok: true; value: T } {
              return result.ok;
            }
          `,
          nudge: "The return type result is ... makes the function a type guard.",
          hint: 'The body is just `return result.ok` — the signature carries the meaning.',
          why: 'The `result is {...}` return type makes this a *user-defined type guard*: after `if (isOk(r))`, the compiler narrows `r` for you, including through `results.filter(isOk)` which yields an array of only the success members. A plain `boolean` return would check the same thing but teach the compiler nothing.',
        },
        {
          slug: 'event-label',
          fn: 'eventLabel',
          desc: "labels UI events: `{ type: 'click'; x: number; y: number }` → `'click@X,Y'`; `{ type: 'key'; key: string }` → `'key:K'`; `{ type: 'scroll'; delta: number }` → `'scroll:D'` (substitute the field values)",
          cases: [
            { args: [{ type: 'click', x: 3, y: 7 }], expect: 'click@3,7' },
            { args: [{ type: 'key', key: 'Enter' }], expect: 'key:Enter' },
            { args: [{ type: 'scroll', delta: -120 }], expect: 'scroll:-120' },
          ],
          starter: code`
            type UIEvent =
              | { type: 'click'; x: number; y: number }
              | { type: 'key'; key: string }
              | { type: 'scroll'; delta: number };

            export function eventLabel(event: UIEvent): string {
              // your code here
            }
          `,
          sol: code`
            type UIEvent =
              | { type: 'click'; x: number; y: number }
              | { type: 'key'; key: string }
              | { type: 'scroll'; delta: number };

            export function eventLabel(event: UIEvent): string {
              switch (event.type) {
                case 'click':
                  return 'click@' + event.x + ',' + event.y;
                case 'key':
                  return 'key:' + event.key;
                case 'scroll':
                  return 'scroll:' + event.delta;
              }
            }
          `,
          nudge: "The type field tells you which event you have and which fields it carries.",
          hint: 'Discriminant is `type` here. Build each label with concatenation.',
          why: 'Event systems are the natural home of discriminated unions: each event type carries different data, and `type` names which. The DOM itself works this way (`event.type`), just without the type-level guarantees you get by modeling it as a union.',
        },
        {
          slug: 'payment-fee',
          fn: 'paymentFee',
          desc: "computes the fee in cents for a payment: `{ method: 'card'; amountCents }` → 2% of the amount, rounded with `Math.round`; `{ method: 'paypal'; amountCents }` → 3% + 30 cents, rounded; `{ method: 'bank'; amountCents }` → flat 0",
          cases: [
            { args: [{ method: 'card', amountCents: 10000 }], expect: 200 },
            { args: [{ method: 'paypal', amountCents: 10000 }], expect: 330 },
            { args: [{ method: 'bank', amountCents: 99999 }], expect: 0 },
            { args: [{ method: 'card', amountCents: 333 }], expect: 7 },
          ],
          starter: code`
            type Payment =
              | { method: 'card'; amountCents: number }
              | { method: 'paypal'; amountCents: number }
              | { method: 'bank'; amountCents: number };

            export function paymentFee(payment: Payment): number {
              // your code here
            }
          `,
          sol: code`
            type Payment =
              | { method: 'card'; amountCents: number }
              | { method: 'paypal'; amountCents: number }
              | { method: 'bank'; amountCents: number };

            export function paymentFee(payment: Payment): number {
              switch (payment.method) {
                case 'card':
                  return Math.round(payment.amountCents * 0.02);
                case 'paypal':
                  return Math.round(payment.amountCents * 0.03 + 30);
                case 'bank':
                  return 0;
              }
            }
          `,
          nudge: "Each method has its own fee rule; round the fee to whole cents.",
          hint: 'Percentages of cents need Math.round — 333 × 0.02 is 6.66.',
          why: 'Even when members share the same fields (all have amountCents), the discriminant still earns its keep: the business rule differs per member, and adding a new method forces every fee/label/validation switch to acknowledge it. The rounding ties back to the money rule: compute in cents, round once.',
        },
        {
          slug: 'filter-kind',
          fn: 'filterKind',
          desc: "keeps only the members of a shape array whose `kind` matches: `filterKind(shapes, 'square')` → only the squares, in order. Signature: `filterKind(shapes: Shape[], kind: Shape['kind']): Shape[]` (Shape as in the area exercise)",
          cases: [
            {
              args: [[{ kind: 'square', size: 1 }, { kind: 'rect', width: 1, height: 2 }, { kind: 'square', size: 3 }], 'square'],
              expect: [{ kind: 'square', size: 1 }, { kind: 'square', size: 3 }],
            },
            { args: [[{ kind: 'square', size: 1 }], 'rect'], expect: [] },
            { args: [[{ kind: 'rect', width: 1, height: 1 }], 'triangle'], expect: [], label: 'no matches' },
          ],
          starter: code`
            type Shape =
              | { kind: 'square'; size: number }
              | { kind: 'rect'; width: number; height: number }
              | { kind: 'triangle'; base: number; height: number };

            export function filterKind(shapes: Shape[], kind: Shape['kind']): Shape[] {
              // your code here
            }
          `,
          sol: code`
            type Shape =
              | { kind: 'square'; size: number }
              | { kind: 'rect'; width: number; height: number }
              | { kind: 'triangle'; base: number; height: number };

            export function filterKind(shapes: Shape[], kind: Shape['kind']): Shape[] {
              return shapes.filter((s) => s.kind === kind);
            }
          `,
          nudge: "Keep the shapes whose kind equals the requested kind, in order.",
          hint: "Shape['kind'] is the union 'square' | 'rect' | 'triangle' — filter compares against it.",
          why: "The indexed access `Shape['kind']` extracts the discriminant union itself — pass 'circle' and the compiler objects, because it is not one of the three literals. Deriving parameter types from the union keeps them in sync automatically when the union grows.",
        },
        {
          slug: 'notification-text',
          fn: 'notificationText',
          desc: "renders a notification target: `{ channel: 'email'; address }` → `'mail to ADDRESS'`; `{ channel: 'sms'; phone }` → `'text to PHONE'`; `{ channel: 'push'; deviceId }` → `'push to DEVICEID'` (substituting the field values)",
          cases: [
            { args: [{ channel: 'email', address: 'a@x.io' }], expect: 'mail to a@x.io' },
            { args: [{ channel: 'sms', phone: '555-0101' }], expect: 'text to 555-0101' },
            { args: [{ channel: 'push', deviceId: 'dev-9' }], expect: 'push to dev-9' },
          ],
          starter: code`
            type Notification =
              | { channel: 'email'; address: string }
              | { channel: 'sms'; phone: string }
              | { channel: 'push'; deviceId: string };

            export function notificationText(n: Notification): string {
              // your code here
            }
          `,
          sol: code`
            type Notification =
              | { channel: 'email'; address: string }
              | { channel: 'sms'; phone: string }
              | { channel: 'push'; deviceId: string };

            export function notificationText(n: Notification): string {
              switch (n.channel) {
                case 'email':
                  return 'mail to ' + n.address;
                case 'sms':
                  return 'text to ' + n.phone;
                case 'push':
                  return 'push to ' + n.deviceId;
              }
            }
          `,
          nudge: "The channel field tells you which target field exists.",
          hint: 'Each channel carries a differently-named target field — the union keeps them straight.',
          why: 'Each member names its target field differently (address/phone/deviceId) on purpose: an optional-fields model would invite `n.address` on an SMS, returning undefined into a message a customer reads. The union makes that a compile error instead of a support ticket.',
        },
        {
          slug: 'result-to-http',
          fn: 'resultToHttp',
          desc: "maps an operation outcome to an HTTP status: `{ ok: true }` → `200`; `{ ok: false; reason: 'not-found' }` → `404`; `{ ok: false; reason: 'forbidden' }` → `403`; `{ ok: false; reason: 'crash' }` → `500`",
          cases: [
            { args: [{ ok: true }], expect: 200 },
            { args: [{ ok: false, reason: 'not-found' }], expect: 404 },
            { args: [{ ok: false, reason: 'forbidden' }], expect: 403 },
            { args: [{ ok: false, reason: 'crash' }], expect: 500 },
          ],
          starter: code`
            type Outcome = { ok: true } | { ok: false; reason: 'not-found' | 'forbidden' | 'crash' };

            export function resultToHttp(outcome: Outcome): number {
              // your code here
            }
          `,
          sol: code`
            type Outcome = { ok: true } | { ok: false; reason: 'not-found' | 'forbidden' | 'crash' };

            export function resultToHttp(outcome: Outcome): number {
              if (outcome.ok) return 200;
              switch (outcome.reason) {
                case 'not-found':
                  return 404;
                case 'forbidden':
                  return 403;
                case 'crash':
                  return 500;
              }
            }
          `,
          nudge: "Check ok first; only failures need the reason to pick the status code.",
          hint: 'Narrow on ok first; then the reason field (itself a literal union) drives a second dispatch.',
          why: 'Two levels of narrowing: the boolean discriminant splits success from failure, then the `reason` literal union dispatches among failures. Keeping domain reasons (`not-found`) separate from transport codes (404) and translating at the edge is what lets the core logic stay HTTP-agnostic — and testable without a server.',
        },
        {
          slug: 'count-kinds',
          fn: 'countKinds',
          desc: "tallies a mixed shape array by its discriminant: `countKinds([sq, sq, rect])` → `{ square: 2, rect: 1 }` (keys only for kinds that appear). Signature: `countKinds(shapes: Shape[]): Record<string, number>` (Shape as in the area exercise)",
          cases: [
            { args: [[{ kind: 'square', size: 1 }, { kind: 'square', size: 2 }, { kind: 'rect', width: 1, height: 1 }]], expect: { square: 2, rect: 1 } },
            { args: [[]], expect: {} },
            { args: [[]], expect: {}, label: 'edge: no shapes' },
          ],
          starter: code`
            type Shape =
              | { kind: 'square'; size: number }
              | { kind: 'rect'; width: number; height: number }
              | { kind: 'triangle'; base: number; height: number };

            export function countKinds(shapes: Shape[]): Record<string, number> {
              // your code here
            }
          `,
          sol: code`
            type Shape =
              | { kind: 'square'; size: number }
              | { kind: 'rect'; width: number; height: number }
              | { kind: 'triangle'; base: number; height: number };

            export function countKinds(shapes: Shape[]): Record<string, number> {
              const counts: Record<string, number> = {};
              for (const s of shapes) {
                counts[s.kind] = (counts[s.kind] ?? 0) + 1;
              }
              return counts;
            }
          `,
          nudge: "Count shapes per kind in an object; kinds that never appear get no key.",
          hint: 'The discriminant is just a string property — countBy from the previous module applies directly.',
          why: 'The discriminant doubles as a grouping key: because every member has `kind`, reading it needs no narrowing at all. Techniques stack across lessons — countBy from the generics module, pointed at a union’s discriminant, becomes an analytics function.',
        },
        {
          slug: 'largest-area',
          fn: 'largestArea',
          desc: "returns the shape with the greatest area from a mixed array (first wins ties), or `null` for an empty array — area formulas as in the `area` exercise. Signature: `largestArea(shapes: Shape[]): Shape | null`",
          cases: [
            { args: [[{ kind: 'square', size: 3 }, { kind: 'rect', width: 2, height: 5 }]], expect: { kind: 'rect', width: 2, height: 5 } },
            { args: [[{ kind: 'triangle', base: 6, height: 4 }]], expect: { kind: 'triangle', base: 6, height: 4 } },
            { args: [[]], expect: null },
            { args: [[{ kind: 'square', size: 2 }, { kind: 'rect', width: 2, height: 2 }]], expect: { kind: 'square', size: 2 } },
          ],
          starter: code`
            type Shape =
              | { kind: 'square'; size: number }
              | { kind: 'rect'; width: number; height: number }
              | { kind: 'triangle'; base: number; height: number };

            export function largestArea(shapes: Shape[]): Shape | null {
              // area switch + maxBy-style scan
            }
          `,
          sol: code`
            type Shape =
              | { kind: 'square'; size: number }
              | { kind: 'rect'; width: number; height: number }
              | { kind: 'triangle'; base: number; height: number };

            function area(shape: Shape): number {
              switch (shape.kind) {
                case 'square':
                  return shape.size * shape.size;
                case 'rect':
                  return shape.width * shape.height;
                case 'triangle':
                  return (shape.base * shape.height) / 2;
              }
            }

            export function largestArea(shapes: Shape[]): Shape | null {
              if (shapes.length === 0) return null;
              let best = shapes[0];
              for (const s of shapes) {
                if (area(s) > area(best)) best = s;
              }
              return best;
            }
          `,
          nudge: "Compute each shape area and keep the first shape with the largest one.",
          hint: 'Combine the area switch with the maxBy scan pattern (seed with the first, strict >).',
          why: 'maxBy compared a property; this compares a *computed* value, so the union switch runs inside the comparison. The tie case (square 4 vs rect 4) pins first-wins via strict `>` — the same deliberate tie-break rule as maxBy, now across different union members.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          language: 'ts',
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'total-area',
      title: 'totalArea',
      language: 'ts',
      prompt:
        "Export `totalArea(shapes: Shape[]): number` summing the areas of a mixed shape array (same Shape union and formulas as the `area` exercise: square size², rect width × height, triangle base × height ÷ 2). Empty array → 0.",
      fn: 'totalArea',
      cases: [
        { args: [[{ kind: 'square', size: 3 }, { kind: 'rect', width: 2, height: 5 }]], expect: 19 },
        { args: [[]], expect: 0 },
        { args: [[{ kind: 'triangle', base: 6, height: 4 }]], expect: 12 },
      ],
      difficulty: 2,
      starter: code`
        type Shape =
          | { kind: 'square'; size: number }
          | { kind: 'rect'; width: number; height: number }
          | { kind: 'triangle'; base: number; height: number };

        export function totalArea(shapes: Shape[]): number {
          // your code here (an inner area helper is fine)
        }
      `,
      solution: code`
        type Shape =
          | { kind: 'square'; size: number }
          | { kind: 'rect'; width: number; height: number }
          | { kind: 'triangle'; base: number; height: number };

        function area(shape: Shape): number {
          switch (shape.kind) {
            case 'square':
              return shape.size * shape.size;
            case 'rect':
              return shape.width * shape.height;
            case 'triangle':
              return (shape.base * shape.height) / 2;
          }
        }

        export function totalArea(shapes: Shape[]): number {
          let total = 0;
          for (const s of shapes) total += area(s);
          return total;
        }
      `,
      hints: ["Add up the area of every shape in the array.", 'Write (or reuse) the per-shape area switch, then sum over the array.'],
      explanation:
        'Mixed arrays are where unions shine: `Shape[]` can legally hold any combination of members, and the per-element switch handles each without casts or instanceof checks. Composing a per-item function with a fold (sum) is the standard two-layer structure — keep the switch in one place and the aggregation dumb.',
    }),
    codeEx({
      slug: 'map-result',
      title: 'mapResult',
      language: 'ts',
      prompt:
        'Export `mapResult<T, U>(result: Result<T>, fn: (value: T) => U): Result<U>` where `type Result<T> = { ok: true; value: T } | { ok: false; error: string }`. On success, apply `fn` to the value and wrap it back up; on failure, pass the error member through **unchanged** (same object is fine) without calling `fn`.',
      difficulty: 2,
      starter: code`
        type Result<T> = { ok: true; value: T } | { ok: false; error: string };

        export function mapResult<T, U>(result: Result<T>, fn: (value: T) => U): Result<U> {
          // your code here
        }
      `,
      solution: code`
        type Result<T> = { ok: true; value: T } | { ok: false; error: string };

        export function mapResult<T, U>(result: Result<T>, fn: (value: T) => U): Result<U> {
          if (result.ok) {
            return { ok: true, value: fn(result.value) };
          }
          return result;
        }
      `,
      tests: [
        { name: 'maps the success value', code: "assert.equal(typeof mod.mapResult, 'function', 'export mapResult'); assert.deepStrictEqual(mod.mapResult({ ok: true, value: 2 }, (v) => v * 10), { ok: true, value: 20 });" },
        { name: 'can change the value type', code: "assert.deepStrictEqual(mod.mapResult({ ok: true, value: 5 }, (v) => 'n' + v), { ok: true, value: 'n5' });" },
        { name: 'passes errors through untouched', code: "assert.deepStrictEqual(mod.mapResult({ ok: false, error: 'boom' }, (v) => v), { ok: false, error: 'boom' });" },
        { name: 'does not call fn on error', code: "let called = false; mod.mapResult({ ok: false, error: 'x' }, () => { called = true; return 1; }); assert.equal(called, false);" },
      ],
      hints: [
        'Narrow with if (result.ok) — the error branch needs no work at all.',
        'The error member contains no T, so it is already a valid Result<U>.',
      ],
      explanation:
        'mapResult lets you transform a success without unpacking the union — chain three maps and the first failure short-circuits past the rest, because the error member just flows through. The subtle type insight: `{ ok: false; error: string }` mentions no `T`, so the same object satisfies `Result<U>` — failure is type-independent. The not-called test pins the behavioral half of that contract.',
    }),
    codeEx({
      slug: 'summarize-results-challenge',
      title: 'Challenge: summarizeResults',
      language: 'ts',
      prompt:
        'Export `summarizeResults<T>(results: Result<T>[]): { succeeded: number; failed: number; values: T[]; firstError: string | null }` where `Result<T>` is the usual `{ ok: true; value: T } | { ok: false; error: string }`. One pass: count both kinds, collect the success values in order, and capture the FIRST error string (later errors only count).',
      difficulty: 3,
      starter: code`
        type Result<T> = { ok: true; value: T } | { ok: false; error: string };

        export function summarizeResults<T>(results: Result<T>[]): {
          succeeded: number;
          failed: number;
          values: T[];
          firstError: string | null;
        } {
          // your code here
        }
      `,
      solution: code`
        type Result<T> = { ok: true; value: T } | { ok: false; error: string };

        export function summarizeResults<T>(results: Result<T>[]): {
          succeeded: number;
          failed: number;
          values: T[];
          firstError: string | null;
        } {
          let succeeded = 0;
          let failed = 0;
          const values: T[] = [];
          let firstError: string | null = null;
          for (const r of results) {
            if (r.ok) {
              succeeded++;
              values.push(r.value);
            } else {
              failed++;
              if (firstError === null) firstError = r.error;
            }
          }
          return { succeeded, failed, values, firstError };
        }
      `,
      tests: [
        {
          name: 'mixed batch',
          code: "assert.equal(typeof mod.summarizeResults, 'function', 'export summarizeResults'); assert.deepStrictEqual(mod.summarizeResults([{ ok: true, value: 1 }, { ok: false, error: 'e1' }, { ok: true, value: 2 }, { ok: false, error: 'e2' }]), { succeeded: 2, failed: 2, values: [1, 2], firstError: 'e1' });",
        },
        { name: 'all successes', code: "assert.deepStrictEqual(mod.summarizeResults([{ ok: true, value: 'a' }]), { succeeded: 1, failed: 0, values: ['a'], firstError: null });" },
        { name: 'empty input', code: 'assert.deepStrictEqual(mod.summarizeResults([]), { succeeded: 0, failed: 0, values: [], firstError: null });' },
        { name: 'keeps only the FIRST error', code: "assert.equal(mod.summarizeResults([{ ok: false, error: 'first' }, { ok: false, error: 'second' }]).firstError, 'first');" },
      ],
      hints: [
        'Four accumulators, one loop, one ok-check per element.',
        'Guard the error capture: only assign firstError when it is still null.',
      ],
      explanation:
        'Batch-processing results is everyday backend work — import jobs, bulk updates, parallel fetches — and this shape (counts + payloads + first diagnostic) is what the report endpoint returns. The narrowing does the heavy lifting: inside `r.ok` you may push `r.value`, outside it you may read `r.error`, and the compiler verifies you never cross the streams. The null-guard on firstError implements first-wins without an extra flag.',
    }),
  ]
);

// ---------- Lesson: type-safe-state ----------

const typeSafeStateLesson = lesson(
  'type-safe-state',
  'Type-safe State Machines',
  `
## States, actions, reducers

A **reducer** is a pure function \`(state, action) => newState\`. Model both sides as discriminated unions and illegal transitions become unrepresentable — or at least loudly visible:

\`\`\`ts
type FetchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: string }
  | { status: 'error'; message: string };

type FetchAction =
  | { type: 'FETCH' }
  | { type: 'RESOLVE'; data: string }
  | { type: 'REJECT'; message: string };

function fetchReducer(state: FetchState, action: FetchAction): FetchState {
  switch (action.type) {
    case 'FETCH':
      return state.status === 'idle' || state.status === 'error'
        ? { status: 'loading' } : state;
    case 'RESOLVE':
      return state.status === 'loading'
        ? { status: 'success', data: action.data } : state;
    case 'REJECT':
      return state.status === 'loading'
        ? { status: 'error', message: action.message } : state;
  }
}
\`\`\`

Walk through RESOLVE: the action carries its payload (\`data\`), the guard says this transition is only legal *from loading*, and the return is a **brand-new state object** — reducers never mutate. An out-of-order action (RESOLVE while idle) returns the state unchanged: ignoring invalid transitions is the standard convention, and it is a *decision*, written down, not an accident.

Because the whole lifecycle is data in → data out, reducers are the most testable code in an app: feed a state and an action, assert the result. No mocks, no setup.

### Common mistakes

- Mutating: \`state.data = ...; return state\` — breaks change detection and time-travel debugging.
- Boolean soup (\`isLoading\`, \`hasError\`, \`isDone\`) instead of one status union — 2³ combinations, most meaningless.
`,
  [
    quiz({
      slug: 'quiz-reducer-pure',
      prompt: 'Why must a reducer return a NEW state object instead of mutating the one it received?',
      options: [
        'Mutation is slower',
        'Consumers detect change by reference (oldState !== newState), and mutation destroys undo history',
        'TypeScript forbids mutation',
        'Objects cannot be mutated once passed to a function, so changing state in place throws a TypeError',
      ],
      answer: 1,
      explanation:
        'React, Redux, and friends compare references to decide what changed; a mutated object is `===` its old self, so nothing re-renders. Fresh objects also mean every past state still exists unchanged — which is what makes undo stacks and time-travel debugging trivial.',
    }),
    quiz({
      slug: 'quiz-invalid-transition',
      prompt: 'A RESOLVE action arrives while the state is `{ status: "idle" }` (no fetch in flight). What does a well-behaved reducer do?',
      options: [
        'Throw an exception',
        'Transition to success anyway, because data that arrived is still data',
        'Return the state unchanged: invalid transitions are ignored by design',
        'Reset to loading',
      ],
      answer: 2,
      explanation:
        'Guarding transitions on the CURRENT state and returning it unchanged otherwise keeps the machine consistent even when events arrive late, duplicated, or out of order (races do this constantly). Jumping to success from idle would show data no one asked for; throwing turns a benign race into a crash.',
    }),
    quiz({
      slug: 'quiz-boolean-soup',
      prompt: 'What is the argument for `status: "idle" | "loading" | "success" | "error"` over three booleans (`isLoading`, `hasData`, `hasError`)?',
      options: [
        'Strings are faster than booleans',
        'Three booleans allow 8 combinations but only about 4 make sense; the union rules out the impossible ones',
        'Booleans cannot be stored in reducer state, so each flag has to be turned into a string anyway',
        'There is no difference',
      ],
      answer: 1,
      explanation:
        '`isLoading && hasError` — what does that render? With independent booleans someone will eventually produce it. A single union field has exactly the legal states and nothing else; "make illegal states unrepresentable" is the modeling motto this whole module builds toward.',
    }),
    outputEx({
      slug: 'output-reducer-run',
      language: 'ts',
      code: code`
        type CounterState = { count: number };
        type CounterAction = { type: 'INC' } | { type: 'ADD'; amount: number } | { type: 'RESET' };

        function counterReducer(state: CounterState, action: CounterAction): CounterState {
          switch (action.type) {
            case 'INC': return { count: state.count + 1 };
            case 'ADD': return { count: state.count + action.amount };
            case 'RESET': return { count: 0 };
          }
        }
        let state: CounterState = { count: 0 };
        const actions: CounterAction[] = [{ type: 'INC' }, { type: 'ADD', amount: 10 }, { type: 'INC' }];
        for (const action of actions) {
          state = counterReducer(state, action);
          console.log(state.count);
        }
      `,
      difficulty: 2,
      hints: ['Each dispatch REPLACES state with the reducer’s return value.'],
      explanation:
        'The loop threads state through the reducer: 0 → INC → 1, then ADD 10 → 11, then INC → 12. Printing after each dispatch shows the three intermediate states — note the original `{ count: 0 }` object was never modified, only replaced.',
    }),
    ...variants(
      [
        {
          slug: 'counter-reducer',
          fn: 'counterReducer',
          desc: "handles `{ type: 'INC' }` (+1), `{ type: 'DEC' }` (−1), `{ type: 'ADD'; amount }` (+amount), and `{ type: 'RESET' }` (count back to 0) over state `{ count: number }`, always returning a new object",
          cases: [
            { args: [{ count: 5 }, { type: 'INC' }], expect: { count: 6 } },
            { args: [{ count: 5 }, { type: 'DEC' }], expect: { count: 4 } },
            { args: [{ count: 5 }, { type: 'ADD', amount: 10 }], expect: { count: 15 } },
            { args: [{ count: 99 }, { type: 'RESET' }], expect: { count: 0 } },
          ],
          starter: code`
            type CounterState = { count: number };
            type CounterAction =
              | { type: 'INC' }
              | { type: 'DEC' }
              | { type: 'ADD'; amount: number }
              | { type: 'RESET' };

            export function counterReducer(state: CounterState, action: CounterAction): CounterState {
              // your code here
            }
          `,
          sol: code`
            type CounterState = { count: number };
            type CounterAction =
              | { type: 'INC' }
              | { type: 'DEC' }
              | { type: 'ADD'; amount: number }
              | { type: 'RESET' };

            export function counterReducer(state: CounterState, action: CounterAction): CounterState {
              switch (action.type) {
                case 'INC':
                  return { count: state.count + 1 };
                case 'DEC':
                  return { count: state.count - 1 };
                case 'ADD':
                  return { count: state.count + action.amount };
                case 'RESET':
                  return { count: 0 };
              }
            }
          `,
          nudge: "A reducer returns the next state from the current state and an action.",
          hint: 'Switch on action.type; only the ADD branch may read action.amount.',
          why: 'The action union narrows exactly like the shape union did: `action.amount` exists only inside the ADD case. Every branch returns a fresh literal — the reducer contract in its simplest form.',
        },
        {
          slug: 'toggle-reducer',
          fn: 'toggleReducer',
          desc: "handles `{ type: 'TOGGLE' }` (flip `on`), `{ type: 'SET'; value: boolean }`, over state `{ on: boolean }`. Unknown-to-this-machine action types (the union also includes `{ type: 'NOOP' }`) return the state unchanged",
          cases: [
            { args: [{ on: false }, { type: 'TOGGLE' }], expect: { on: true } },
            { args: [{ on: true }, { type: 'TOGGLE' }], expect: { on: false } },
            { args: [{ on: false }, { type: 'SET', value: true }], expect: { on: true } },
            { args: [{ on: true }, { type: 'NOOP' }], expect: { on: true } },
          ],
          starter: code`
            type ToggleState = { on: boolean };
            type ToggleAction = { type: 'TOGGLE' } | { type: 'SET'; value: boolean } | { type: 'NOOP' };

            export function toggleReducer(state: ToggleState, action: ToggleAction): ToggleState {
              // your code here
            }
          `,
          sol: code`
            type ToggleState = { on: boolean };
            type ToggleAction = { type: 'TOGGLE' } | { type: 'SET'; value: boolean } | { type: 'NOOP' };

            export function toggleReducer(state: ToggleState, action: ToggleAction): ToggleState {
              switch (action.type) {
                case 'TOGGLE':
                  return { on: !state.on };
                case 'SET':
                  return { on: action.value };
                default:
                  return state;
              }
            }
          `,
          nudge: "Actions this reducer does not know leave the state as it was.",
          hint: 'A default branch returning state handles the actions this reducer does not care about.',
          why: 'The `default: return state` branch is how reducers coexist: in real apps every reducer sees every dispatched action and must pass through the ones it does not own. Returning the SAME reference (not a copy) for no-ops also lets consumers skip re-rendering.',
        },
        {
          slug: 'traffic-next',
          fn: 'nextLight',
          desc: "advances a traffic light through the fixed cycle red → green → yellow → red. Signature: `nextLight(light: 'red' | 'green' | 'yellow'): 'red' | 'green' | 'yellow'`",
          cases: [
            { args: ['red'], expect: 'green' },
            { args: ['green'], expect: 'yellow' },
            { args: ['yellow'], expect: 'red' },
          ],
          starter: code`
            type Light = 'red' | 'green' | 'yellow';

            export function nextLight(light: Light): Light {
              // your code here
            }
          `,
          sol: code`
            type Light = 'red' | 'green' | 'yellow';

            export function nextLight(light: Light): Light {
              switch (light) {
                case 'red':
                  return 'green';
                case 'green':
                  return 'yellow';
                case 'yellow':
                  return 'red';
              }
            }
          `,
          nudge: "Each light has exactly one next light.",
          hint: 'A state machine with no payloads is just literal → literal. A lookup object also works.',
          why: 'The simplest possible machine: states are bare string literals, the transition function is total (every state has exactly one successor). A `Record<Light, Light>` table is the equivalent data-driven spelling — the next drills make that table explicit.',
        },
        {
          slug: 'can-transition',
          fn: 'canTransition',
          desc: "checks order-lifecycle legality. Legal moves: pending → paid or cancelled; paid → shipped or refunded; shipped → delivered. Nothing moves out of delivered, cancelled, or refunded. Signature: `canTransition(from: Status, to: Status): boolean` with `type Status = 'pending' | 'paid' | 'shipped' | 'delivered' | 'cancelled' | 'refunded'`",
          cases: [
            { args: ['pending', 'paid'], expect: true },
            { args: ['pending', 'shipped'], expect: false },
            { args: ['paid', 'refunded'], expect: true },
            { args: ['shipped', 'delivered'], expect: true },
            { args: ['delivered', 'pending'], expect: false },
            { args: ['cancelled', 'paid'], expect: false },
          ],
          starter: code`
            type Status = 'pending' | 'paid' | 'shipped' | 'delivered' | 'cancelled' | 'refunded';

            export function canTransition(from: Status, to: Status): boolean {
              // hint: a Record<Status, Status[]> of allowed targets
            }
          `,
          sol: code`
            type Status = 'pending' | 'paid' | 'shipped' | 'delivered' | 'cancelled' | 'refunded';

            const allowed: Record<Status, Status[]> = {
              pending: ['paid', 'cancelled'],
              paid: ['shipped', 'refunded'],
              shipped: ['delivered'],
              delivered: [],
              cancelled: [],
              refunded: [],
            };

            export function canTransition(from: Status, to: Status): boolean {
              return allowed[from].includes(to);
            }
          `,
          nudge: "List each status and the statuses it may move to.",
          hint: 'Encode the rules as data: a record mapping each status to its legal successors.',
          why: 'A transition *table* beats nested ifs: the rules read like the spec, terminal states are visibly empty arrays, and `Record<Status, Status[]>` forces an entry for every status — forget one and the compiler complains. Order lifecycles exactly like this guard every e-commerce backend.',
        },
        {
          slug: 'fetch-reducer',
          fn: 'fetchReducer',
          desc: "implements the fetch lifecycle from the lesson. States: `{ status: 'idle' }`, `{ status: 'loading' }`, `{ status: 'success'; data: string }`, `{ status: 'error'; message: string }`. Actions: `FETCH` (legal from idle or error → loading), `RESOLVE { data }` (only from loading → success), `REJECT { message }` (only from loading → error). Illegal transitions return the state unchanged",
          cases: [
            { args: [{ status: 'idle' }, { type: 'FETCH' }], expect: { status: 'loading' } },
            { args: [{ status: 'loading' }, { type: 'RESOLVE', data: 'rows' }], expect: { status: 'success', data: 'rows' } },
            { args: [{ status: 'loading' }, { type: 'REJECT', message: 'timeout' }], expect: { status: 'error', message: 'timeout' } },
            { args: [{ status: 'idle' }, { type: 'RESOLVE', data: 'late' }], expect: { status: 'idle' } },
            { args: [{ status: 'error', message: 'x' }, { type: 'FETCH' }], expect: { status: 'loading' } },
            { args: [{ status: 'success', data: 'old' }, { type: 'REJECT', message: 'y' }], expect: { status: 'success', data: 'old' } },
          ],
          starter: code`
            type FetchState =
              | { status: 'idle' }
              | { status: 'loading' }
              | { status: 'success'; data: string }
              | { status: 'error'; message: string };
            type FetchAction =
              | { type: 'FETCH' }
              | { type: 'RESOLVE'; data: string }
              | { type: 'REJECT'; message: string };

            export function fetchReducer(state: FetchState, action: FetchAction): FetchState {
              // guard every transition on the CURRENT status
            }
          `,
          sol: code`
            type FetchState =
              | { status: 'idle' }
              | { status: 'loading' }
              | { status: 'success'; data: string }
              | { status: 'error'; message: string };
            type FetchAction =
              | { type: 'FETCH' }
              | { type: 'RESOLVE'; data: string }
              | { type: 'REJECT'; message: string };

            export function fetchReducer(state: FetchState, action: FetchAction): FetchState {
              switch (action.type) {
                case 'FETCH':
                  return state.status === 'idle' || state.status === 'error' ? { status: 'loading' } : state;
                case 'RESOLVE':
                  return state.status === 'loading' ? { status: 'success', data: action.data } : state;
                case 'REJECT':
                  return state.status === 'loading' ? { status: 'error', message: action.message } : state;
              }
            }
          `,
          nudge: "An action only applies in some states; in every other state return the same state.",
          hint: 'Each case: check the current status, return either the new state object or `state`.',
          why: 'Both unions pull their weight here: the action narrows to expose its payload, and the state guard encodes which transitions exist. The late-RESOLVE test is the one that matters in production — responses from cancelled or stale requests arrive constantly, and this reducer shrugs them off by construction.',
        },
        {
          slug: 'wizard-reducer',
          fn: 'wizardReducer',
          desc: "drives a multi-step form over state `{ step: number; maxStep: number }` with actions `{ type: 'NEXT' }` (step +1, never past maxStep), `{ type: 'BACK' }` (step −1, never below 1), `{ type: 'JUMP'; to: number }` (only if 1 ≤ to ≤ maxStep, else unchanged)",
          cases: [
            { args: [{ step: 1, maxStep: 3 }, { type: 'NEXT' }], expect: { step: 2, maxStep: 3 } },
            { args: [{ step: 3, maxStep: 3 }, { type: 'NEXT' }], expect: { step: 3, maxStep: 3 } },
            { args: [{ step: 1, maxStep: 3 }, { type: 'BACK' }], expect: { step: 1, maxStep: 3 } },
            { args: [{ step: 2, maxStep: 3 }, { type: 'JUMP', to: 3 }], expect: { step: 3, maxStep: 3 } },
            { args: [{ step: 2, maxStep: 3 }, { type: 'JUMP', to: 9 }], expect: { step: 2, maxStep: 3 } },
          ],
          starter: code`
            type WizardState = { step: number; maxStep: number };
            type WizardAction = { type: 'NEXT' } | { type: 'BACK' } | { type: 'JUMP'; to: number };

            export function wizardReducer(state: WizardState, action: WizardAction): WizardState {
              // your code here
            }
          `,
          sol: code`
            type WizardState = { step: number; maxStep: number };
            type WizardAction = { type: 'NEXT' } | { type: 'BACK' } | { type: 'JUMP'; to: number };

            export function wizardReducer(state: WizardState, action: WizardAction): WizardState {
              switch (action.type) {
                case 'NEXT':
                  return { ...state, step: Math.min(state.step + 1, state.maxStep) };
                case 'BACK':
                  return { ...state, step: Math.max(state.step - 1, 1) };
                case 'JUMP':
                  return action.to >= 1 && action.to <= state.maxStep ? { ...state, step: action.to } : state;
              }
            }
          `,
          nudge: "The step must stay between 0 and maxStep whatever the action.",
          hint: 'Clamp NEXT with Math.min, BACK with Math.max; validate JUMP’s payload against both bounds.',
          why: 'Bounds live in the reducer, not in every button handler — the UI can dispatch NEXT forever and the state stays legal. Spreading `...state` keeps maxStep along for the ride; clamping instead of rejecting makes NEXT/BACK idempotent at the edges, which is friendlier than ignoring the click.',
        },
        {
          slug: 'volume-reducer',
          fn: 'volumeReducer',
          desc: "controls a volume `{ level: number; muted: boolean }` (level 0–100) with actions `{ type: 'UP'; by }` / `{ type: 'DOWN'; by }` (clamped to 0–100, and any UP unmutes), `{ type: 'MUTE' }` (muted true, level kept), `{ type: 'UNMUTE' }`",
          cases: [
            { args: [{ level: 50, muted: false }, { type: 'UP', by: 30 }], expect: { level: 80, muted: false } },
            { args: [{ level: 90, muted: false }, { type: 'UP', by: 30 }], expect: { level: 100, muted: false } },
            { args: [{ level: 10, muted: false }, { type: 'DOWN', by: 30 }], expect: { level: 0, muted: false } },
            { args: [{ level: 50, muted: true }, { type: 'UP', by: 5 }], expect: { level: 55, muted: false } },
            { args: [{ level: 70, muted: false }, { type: 'MUTE' }], expect: { level: 70, muted: true } },
          ],
          starter: code`
            type VolumeState = { level: number; muted: boolean };
            type VolumeAction =
              | { type: 'UP'; by: number }
              | { type: 'DOWN'; by: number }
              | { type: 'MUTE' }
              | { type: 'UNMUTE' };

            export function volumeReducer(state: VolumeState, action: VolumeAction): VolumeState {
              // your code here
            }
          `,
          sol: code`
            type VolumeState = { level: number; muted: boolean };
            type VolumeAction =
              | { type: 'UP'; by: number }
              | { type: 'DOWN'; by: number }
              | { type: 'MUTE' }
              | { type: 'UNMUTE' };

            export function volumeReducer(state: VolumeState, action: VolumeAction): VolumeState {
              switch (action.type) {
                case 'UP':
                  return { level: Math.min(100, state.level + action.by), muted: false };
                case 'DOWN':
                  return { ...state, level: Math.max(0, state.level - action.by) };
                case 'MUTE':
                  return { ...state, muted: true };
                case 'UNMUTE':
                  return { ...state, muted: false };
              }
            }
          `,
          nudge: "The level stays within 0 to 100, and UP also turns mute off.",
          hint: 'UP touches BOTH fields (clamp + unmute); the others change one and spread the rest.',
          why: 'Real reducers coordinate multiple fields: UP is the interesting case because one action updates two properties — the clamp and the unmute side-rule the spec called out. Encoding "turning it up implies you want to hear it" in the reducer means every caller gets the behavior for free.',
        },
        {
          slug: 'tabs-reducer',
          fn: 'tabsReducer',
          desc: "manages editor tabs over state `{ tabs: string[]; active: string }`. Actions: `{ type: 'SELECT'; tab }` (only if the tab exists, else unchanged); `{ type: 'ADD'; tab }` (append if not already present; active unchanged); `{ type: 'CLOSE'; tab }` (unchanged if absent OR if it is the only tab; otherwise remove it, and if it was active, the new active is the FIRST remaining tab)",
          cases: [
            { args: [{ tabs: ['a', 'b'], active: 'a' }, { type: 'SELECT', tab: 'b' }], expect: { tabs: ['a', 'b'], active: 'b' } },
            { args: [{ tabs: ['a', 'b'], active: 'a' }, { type: 'SELECT', tab: 'zzz' }], expect: { tabs: ['a', 'b'], active: 'a' } },
            { args: [{ tabs: ['a'], active: 'a' }, { type: 'ADD', tab: 'b' }], expect: { tabs: ['a', 'b'], active: 'a' } },
            { args: [{ tabs: ['a', 'b'], active: 'b' }, { type: 'CLOSE', tab: 'b' }], expect: { tabs: ['a'], active: 'a' } },
            { args: [{ tabs: ['a', 'b'], active: 'a' }, { type: 'CLOSE', tab: 'b' }], expect: { tabs: ['a'], active: 'a' } },
            { args: [{ tabs: ['a'], active: 'a' }, { type: 'CLOSE', tab: 'a' }], expect: { tabs: ['a'], active: 'a' } },
          ],
          starter: code`
            type TabsState = { tabs: string[]; active: string };
            type TabsAction =
              | { type: 'SELECT'; tab: string }
              | { type: 'ADD'; tab: string }
              | { type: 'CLOSE'; tab: string };

            export function tabsReducer(state: TabsState, action: TabsAction): TabsState {
              // your code here
            }
          `,
          sol: code`
            type TabsState = { tabs: string[]; active: string };
            type TabsAction =
              | { type: 'SELECT'; tab: string }
              | { type: 'ADD'; tab: string }
              | { type: 'CLOSE'; tab: string };

            export function tabsReducer(state: TabsState, action: TabsAction): TabsState {
              switch (action.type) {
                case 'SELECT':
                  return state.tabs.includes(action.tab) ? { ...state, active: action.tab } : state;
                case 'ADD':
                  return state.tabs.includes(action.tab) ? state : { ...state, tabs: [...state.tabs, action.tab] };
                case 'CLOSE': {
                  if (!state.tabs.includes(action.tab) || state.tabs.length === 1) return state;
                  const tabs = state.tabs.filter((t) => t !== action.tab);
                  const active = state.active === action.tab ? tabs[0] : state.active;
                  return { tabs, active };
                }
              }
            }
          `,
          nudge: "Closing the active tab means another tab has to become active.",
          hint: 'CLOSE is the hard case: guard absent-or-last first, filter a new array, then fix active only if it was the closed tab.',
          why: 'CLOSE shows invariant maintenance: removing a tab can invalidate `active`, so the reducer repairs it in the same transition — the two fields can never disagree because no code path updates one without considering the other. The cannot-close-the-last-tab rule is a guard exactly like wizard bounds: policy enforced at the single choke point.',
        },
        {
          slug: 'selection-reducer',
          fn: 'selectionReducer',
          desc: "tracks multi-select over state `{ selected: number[] }`. Actions: `{ type: 'TOGGLE'; id }` (remove if present, else append at the end); `{ type: 'CLEAR' }` (empty); `{ type: 'SET_ALL'; ids }` (replace with a copy of ids)",
          cases: [
            { args: [{ selected: [1, 2] }, { type: 'TOGGLE', id: 3 }], expect: { selected: [1, 2, 3] } },
            { args: [{ selected: [1, 2, 3] }, { type: 'TOGGLE', id: 2 }], expect: { selected: [1, 3] } },
            { args: [{ selected: [1, 2] }, { type: 'CLEAR' }], expect: { selected: [] } },
            { args: [{ selected: [9] }, { type: 'SET_ALL', ids: [4, 5] }], expect: { selected: [4, 5] } },
          ],
          starter: code`
            type SelectionState = { selected: number[] };
            type SelectionAction =
              | { type: 'TOGGLE'; id: number }
              | { type: 'CLEAR' }
              | { type: 'SET_ALL'; ids: number[] };

            export function selectionReducer(state: SelectionState, action: SelectionAction): SelectionState {
              // your code here
            }
          `,
          sol: code`
            type SelectionState = { selected: number[] };
            type SelectionAction =
              | { type: 'TOGGLE'; id: number }
              | { type: 'CLEAR' }
              | { type: 'SET_ALL'; ids: number[] };

            export function selectionReducer(state: SelectionState, action: SelectionAction): SelectionState {
              switch (action.type) {
                case 'TOGGLE':
                  return state.selected.includes(action.id)
                    ? { selected: state.selected.filter((id) => id !== action.id) }
                    : { selected: [...state.selected, action.id] };
                case 'CLEAR':
                  return { selected: [] };
                case 'SET_ALL':
                  return { selected: [...action.ids] };
              }
            }
          `,
          nudge: "Always return a new selected array; never change the old one.",
          hint: 'TOGGLE branches on includes: filter out, or spread-append. SET_ALL copies the payload array.',
          why: 'Toggle-in-a-list is the checkbox-column pattern of every admin table. Both TOGGLE branches build new arrays (filter copies; spread copies) — no push, no splice. SET_ALL copying `[...action.ids]` guards against the caller mutating the array it dispatched, a real aliasing bug.',
        },
        {
          slug: 'stopwatch-reducer',
          fn: 'stopwatchReducer',
          desc: "models a stopwatch over state `{ running: boolean; elapsedMs: number }`. Actions: `{ type: 'START' }` (running true); `{ type: 'STOP' }` (running false); `{ type: 'TICK'; ms }` (add ms to elapsedMs ONLY while running, else unchanged); `{ type: 'RESET' }` (stopped, elapsedMs 0)",
          cases: [
            { args: [{ running: false, elapsedMs: 0 }, { type: 'START' }], expect: { running: true, elapsedMs: 0 } },
            { args: [{ running: true, elapsedMs: 100 }, { type: 'TICK', ms: 16 }], expect: { running: true, elapsedMs: 116 } },
            { args: [{ running: false, elapsedMs: 100 }, { type: 'TICK', ms: 16 }], expect: { running: false, elapsedMs: 100 } },
            { args: [{ running: true, elapsedMs: 500 }, { type: 'STOP' }], expect: { running: false, elapsedMs: 500 } },
            { args: [{ running: true, elapsedMs: 500 }, { type: 'RESET' }], expect: { running: false, elapsedMs: 0 } },
          ],
          starter: code`
            type StopwatchState = { running: boolean; elapsedMs: number };
            type StopwatchAction =
              | { type: 'START' }
              | { type: 'STOP' }
              | { type: 'TICK'; ms: number }
              | { type: 'RESET' };

            export function stopwatchReducer(state: StopwatchState, action: StopwatchAction): StopwatchState {
              // your code here
            }
          `,
          sol: code`
            type StopwatchState = { running: boolean; elapsedMs: number };
            type StopwatchAction =
              | { type: 'START' }
              | { type: 'STOP' }
              | { type: 'TICK'; ms: number }
              | { type: 'RESET' };

            export function stopwatchReducer(state: StopwatchState, action: StopwatchAction): StopwatchState {
              switch (action.type) {
                case 'START':
                  return { ...state, running: true };
                case 'STOP':
                  return { ...state, running: false };
                case 'TICK':
                  return state.running ? { ...state, elapsedMs: state.elapsedMs + action.ms } : state;
                case 'RESET':
                  return { running: false, elapsedMs: 0 };
              }
            }
          `,
          nudge: "Time only accumulates while the stopwatch is running.",
          hint: 'TICK is the guarded transition: only running stopwatches accumulate time.',
          why: 'Time is the classic impurity, and this reducer shows the fix: the clock lives OUTSIDE (something dispatches TICK with a delta), while the reducer itself stays pure and testable. The guard on TICK means a timer that keeps firing after STOP — a real and common leak — cannot corrupt the elapsed time.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a reducer \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          language: 'ts',
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'run-machine',
          fn: 'runMachine',
          desc: "interprets a data-driven state machine. `table` maps each state name to its transitions (`{ idle: { start: 'running' }, running: { stop: 'idle' } }`), `start` is the initial state, `events` is the sequence to apply. Unknown events for the current state are ignored. Return the final state. Signature: `runMachine(table: Record<string, Record<string, string>>, start: string, events: string[]): string`",
          cases: [
            { args: [{ idle: { start: 'running' }, running: { stop: 'idle' } }, 'idle', ['start', 'stop', 'start']], expect: 'running' },
            { args: [{ idle: { start: 'running' }, running: {} }, 'idle', ['stop', 'stop']], expect: 'idle' },
            { args: [{ a: { go: 'b' }, b: { go: 'c' }, c: {} }, 'a', ['go', 'go']], expect: 'c' },
          ],
          starter: code`
            export function runMachine(
              table: Record<string, Record<string, string>>,
              start: string,
              events: string[]
            ): string {
              // your code here
            }
          `,
          sol: code`
            export function runMachine(
              table: Record<string, Record<string, string>>,
              start: string,
              events: string[]
            ): string {
              let state = start;
              for (const event of events) {
                const next = table[state] ? table[state][event] : undefined;
                if (next !== undefined) state = next;
              }
              return state;
            }
          `,
          nudge: "Move to the next state only when the table has a transition for this event.",
          hint: 'Look up table[state][event]; only move when it exists.',
          why: 'Once transitions are data, one interpreter runs EVERY machine — traffic lights, order lifecycles, UI wizards — and the tables can live in JSON, be diagrammed, or be validated. The `!== undefined` check implements ignore-invalid-events as a single line of policy.',
        },
        {
          slug: 'trace-path',
          fn: 'tracePath',
          desc: "is runMachine that records history: returns the array of states visited, STARTING with the initial state, appending a state only when a transition fires (ignored events add nothing). Signature: `tracePath(table: Record<string, Record<string, string>>, start: string, events: string[]): string[]`",
          cases: [
            { args: [{ idle: { start: 'running' }, running: { stop: 'idle' } }, 'idle', ['start', 'stop']], expect: ['idle', 'running', 'idle'] },
            { args: [{ a: { go: 'b' }, b: {} }, 'a', ['nope', 'go', 'nope']], expect: ['a', 'b'] },
            { args: [{ a: {} }, 'a', []], expect: ['a'] },
          ],
          starter: code`
            export function tracePath(
              table: Record<string, Record<string, string>>,
              start: string,
              events: string[]
            ): string[] {
              // your code here
            }
          `,
          sol: code`
            export function tracePath(
              table: Record<string, Record<string, string>>,
              start: string,
              events: string[]
            ): string[] {
              const path = [start];
              let state = start;
              for (const event of events) {
                const next = table[state] ? table[state][event] : undefined;
                if (next !== undefined) {
                  state = next;
                  path.push(state);
                }
              }
              return path;
            }
          `,
          nudge: "Record the starting state, then each state you move to.",
          hint: 'Seed the path with the start state; push only inside the "transition fired" branch.',
          why: 'An audit trail is the machine plus memory: seed with the initial state, append on every real transition. That ignored events leave no trace is a design decision the tests pin — the alternative (logging rejected events) is equally valid but must be chosen, not stumbled into.',
        },
        {
          slug: 'is-terminal',
          fn: 'isTerminal',
          desc: "reports whether a state is terminal in a transition table — it exists as a key and has no outgoing transitions (empty object). States missing from the table entirely also count as terminal. Signature: `isTerminal(table: Record<string, Record<string, string>>, state: string): boolean`",
          cases: [
            { args: [{ a: { go: 'b' }, b: {} }, 'b'], expect: true },
            { args: [{ a: { go: 'b' }, b: {} }, 'a'], expect: false },
            { args: [{ a: { go: 'b' } }, 'zzz'], expect: true },
          ],
          starter: code`
            export function isTerminal(table: Record<string, Record<string, string>>, state: string): boolean {
              // your code here
            }
          `,
          sol: code`
            export function isTerminal(table: Record<string, Record<string, string>>, state: string): boolean {
              const transitions = table[state];
              if (!transitions) return true;
              return Object.keys(transitions).length === 0;
            }
          `,
          nudge: "A terminal state is in the table but has no transitions out.",
          hint: 'Missing entry OR zero keys in the entry — both mean nowhere to go.',
          why: 'Terminal-state detection is how UIs decide to hide the Next button and how job runners decide a workflow is finished. Treating an absent entry as terminal (rather than crashing) matches the interpreter’s ignore-unknown philosophy — the two functions must agree or the machine lies.',
        },
        {
          slug: 'final-count',
          fn: 'finalCount',
          desc: "folds a list of counter actions into the final count, starting from 0: actions are `{ type: 'INC' }`, `{ type: 'ADD'; amount }`, `{ type: 'RESET' }` (same semantics as counterReducer). `finalCount([{ type: 'INC' }, { type: 'ADD', amount: 10 }])` → `11`. Signature: `finalCount(actions: CounterAction[]): number`",
          cases: [
            { args: [[{ type: 'INC' }, { type: 'ADD', amount: 10 }]], expect: 11 },
            { args: [[{ type: 'INC' }, { type: 'RESET' }, { type: 'INC' }]], expect: 1 },
            { args: [[]], expect: 0 },
          ],
          starter: code`
            type CounterAction = { type: 'INC' } | { type: 'ADD'; amount: number } | { type: 'RESET' };

            export function finalCount(actions: CounterAction[]): number {
              // thread a count through the actions
            }
          `,
          sol: code`
            type CounterAction = { type: 'INC' } | { type: 'ADD'; amount: number } | { type: 'RESET' };

            export function finalCount(actions: CounterAction[]): number {
              let count = 0;
              for (const action of actions) {
                if (action.type === 'INC') count += 1;
                else if (action.type === 'ADD') count += action.amount;
                else count = 0;
              }
              return count;
            }
          `,
          nudge: "Apply each action in turn to a running count that starts at 0.",
          hint: 'It is literally reduce: state threads through the loop, one action at a time.',
          why: 'Replaying actions from zero IS event sourcing in miniature: the action list is the source of truth and the count is derived. `actions.reduce(counterReducer, { count: 0 })` is the same computation phrased with the reducer — which is why reducers are named after reduce.',
        },
        {
          slug: 'can-submit',
          fn: 'canSubmit',
          desc: "derives whether a form may be submitted from state `{ values: Record<string, string>; required: string[]; submitted: boolean }`: true only when NOT yet submitted and every required field is present with a non-empty (after trim) string value. Signature: `canSubmit(state: FormView): boolean`",
          cases: [
            { args: [{ values: { email: 'a@x.io', name: 'Ada' }, required: ['email', 'name'], submitted: false }], expect: true },
            { args: [{ values: { email: '  ' }, required: ['email'], submitted: false }], expect: false },
            { args: [{ values: { email: 'a@x.io' }, required: ['email', 'name'], submitted: false }], expect: false },
            { args: [{ values: { email: 'a@x.io' }, required: ['email'], submitted: true }], expect: false },
            { args: [{ values: {}, required: [], submitted: false }], expect: true },
          ],
          starter: code`
            type FormView = { values: Record<string, string>; required: string[]; submitted: boolean };

            export function canSubmit(state: FormView): boolean {
              // your code here
            }
          `,
          sol: code`
            type FormView = { values: Record<string, string>; required: string[]; submitted: boolean };

            export function canSubmit(state: FormView): boolean {
              if (state.submitted) return false;
              return state.required.every((key) => {
                const value = state.values[key];
                return typeof value === 'string' && value.trim().length > 0;
              });
            }
          `,
          nudge: "A submitted form cannot be submitted again; otherwise every required field needs a non-blank value.",
          hint: 'Early-return on submitted, then every() over the required list with a trim check.',
          why: 'canSubmit is a *selector* — state goes in, a derived fact comes out, nothing is stored. Deriving instead of storing an `isValid` flag means the answer can never go stale when a field changes. The trim check reuses the isNonEmptyString rule; the empty required list returning true is every() being vacuously honest.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          language: 'ts',
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'form-reducer-challenge',
      title: 'Challenge: formReducer',
      language: 'ts',
      prompt: code`
        Export \`formReducer(state: FormState, action: FormAction): FormState\` for a form lifecycle.

        State: \`{ values: Record<string, string>; touched: string[]; submitted: boolean }\`
        Actions:
        - \`{ type: 'SET_FIELD'; field: string; value: string }\` — set \`values[field]\`, and append \`field\` to \`touched\` **if not already present**. Ignored entirely (state returned unchanged) once \`submitted\` is true.
        - \`{ type: 'SUBMIT' }\` — set \`submitted: true\` (keep values and touched).
        - \`{ type: 'RESET' }\` — back to \`{ values: {}, touched: [], submitted: false }\`.

        Never mutate: new state objects, new values object, new touched array.
      `,
      difficulty: 3,
      starter: code`
        type FormState = { values: Record<string, string>; touched: string[]; submitted: boolean };
        type FormAction =
          | { type: 'SET_FIELD'; field: string; value: string }
          | { type: 'SUBMIT' }
          | { type: 'RESET' };

        export function formReducer(state: FormState, action: FormAction): FormState {
          // your code here
        }
      `,
      solution: code`
        type FormState = { values: Record<string, string>; touched: string[]; submitted: boolean };
        type FormAction =
          | { type: 'SET_FIELD'; field: string; value: string }
          | { type: 'SUBMIT' }
          | { type: 'RESET' };

        export function formReducer(state: FormState, action: FormAction): FormState {
          switch (action.type) {
            case 'SET_FIELD': {
              if (state.submitted) return state;
              const touched = state.touched.includes(action.field)
                ? [...state.touched]
                : [...state.touched, action.field];
              return {
                values: { ...state.values, [action.field]: action.value },
                touched,
                submitted: false,
              };
            }
            case 'SUBMIT':
              return { ...state, submitted: true };
            case 'RESET':
              return { values: {}, touched: [], submitted: false };
          }
        }
      `,
      tests: [
        {
          name: 'SET_FIELD sets value and touches once',
          code: "assert.equal(typeof mod.formReducer, 'function', 'export formReducer'); const s0 = { values: {}, touched: [], submitted: false }; const s1 = mod.formReducer(s0, { type: 'SET_FIELD', field: 'email', value: 'a@x.io' }); assert.deepStrictEqual(s1, { values: { email: 'a@x.io' }, touched: ['email'], submitted: false });",
        },
        {
          name: 'editing the same field does not duplicate touched',
          code: "const s0 = { values: { email: 'a' }, touched: ['email'], submitted: false }; const s1 = mod.formReducer(s0, { type: 'SET_FIELD', field: 'email', value: 'b' }); assert.deepStrictEqual(s1.touched, ['email']); assert.equal(s1.values.email, 'b');",
        },
        {
          name: 'SET_FIELD after submit is ignored',
          code: "const s0 = { values: { email: 'a' }, touched: ['email'], submitted: true }; const s1 = mod.formReducer(s0, { type: 'SET_FIELD', field: 'email', value: 'HACKED' }); assert.deepStrictEqual(s1, s0);",
        },
        {
          name: 'SUBMIT flips the flag and keeps data',
          code: "const s0 = { values: { a: '1' }, touched: ['a'], submitted: false }; const s1 = mod.formReducer(s0, { type: 'SUBMIT' }); assert.deepStrictEqual(s1, { values: { a: '1' }, touched: ['a'], submitted: true });",
        },
        {
          name: 'RESET restores the empty form',
          code: "const s1 = mod.formReducer({ values: { a: '1' }, touched: ['a'], submitted: true }, { type: 'RESET' }); assert.deepStrictEqual(s1, { values: {}, touched: [], submitted: false });",
        },
        {
          name: 'no mutation of the previous state',
          code: "const s0 = { values: { a: '1' }, touched: ['a'], submitted: false }; mod.formReducer(s0, { type: 'SET_FIELD', field: 'b', value: '2' }); assert.deepStrictEqual(s0, { values: { a: '1' }, touched: ['a'], submitted: false });",
        },
      ],
      hints: [
        'SET_FIELD needs three things: the submitted guard, a spread-updated values object, and a conditionally-extended touched array.',
        'The includes check decides between copying touched and appending to it.',
        'The no-mutation test fails any solution that pushes into state.touched or assigns into state.values.',
      ],
      explanation:
        'This reducer combines every rule from the lesson: a guard that freezes the machine after submit (ignored transitions, again), nested immutable updates (`{ ...state.values, [field]: value }` — new object each level you change), and an idempotent touched-list built with an includes check. Forms are where reducer discipline pays off most visibly: validation ("show errors only for touched fields") and dirty-checking both fall straight out of this state shape.',
    }),
  ]
);

// ---------- Lesson: runtime-validation ----------

const runtimeValidationLesson = lesson(
  'runtime-validation',
  'Runtime Validation',
  `
## Types stop at the compiler; JSON doesn't care

Every type you have written so far is erased before the code runs. The JSON arriving from a request body, a file, or a third-party API has *whatever shape it has* — \`as User\` is a promise, not a check. The bridge between untyped input and typed code is a **runtime validator**:

\`\`\`ts
type User = { id: number; name: string };

function isUser(obj: unknown): obj is User {
  return (
    typeof obj === 'object' && obj !== null &&
    typeof (obj as Record<string, unknown>).id === 'number' &&
    typeof (obj as Record<string, unknown>).name === 'string'
  );
}
\`\`\`

Line by line: the parameter is \`unknown\` — the honest type for "we have no idea". The object check must come first (and must exclude \`null\`, which is \`typeof 'object'\`!). Each field check is a plain \`typeof\` comparison. The magic is the return type \`obj is User\`: when this returns true, the compiler narrows \`obj\` to \`User\` at the call site. **You wrote the proof; the compiler enforces its use.**

For richer feedback than true/false, return a result union instead:

\`\`\`ts
function parseUser(obj: unknown): { ok: true; value: User } | { ok: false; error: string }
\`\`\`

This is exactly what libraries like zod do — schemas, guards, and parse results. Hand-rolling small validators teaches you what those libraries automate.

### Common mistakes

- \`typeof obj === 'object'\` without the null check — \`typeof null\` is \`'object'\`.
- Trusting a cast: \`JSON.parse(s) as User\` validates nothing.
- Checking only the fields you remember — a validator is a *contract*, keep it next to the type.
`,
  [
    quiz({
      slug: 'quiz-why-runtime',
      prompt: 'Your endpoint declares `body: User` and the client sends `{ "id": "42" }` (a string id). What happens without runtime validation?',
      options: [
        'TypeScript throws a TypeError at the boundary, as soon as the JSON is parsed into the typed variable',
        'Nothing at the boundary: the string flows in as if it were a number and fails later, if at all',
        'JSON.parse rejects it',
        'The compiler refuses to build the client',
      ],
      answer: 1,
      explanation:
        'Type annotations are erased at compile time; at runtime `body` is whatever arrived. The string "42" happily travels until something does arithmetic (`"42" + 1 === "421"`) or hits the database. Validating at the boundary converts "weird data deep in the system" into "400 Bad Request with a clear message".',
    }),
    quiz({
      slug: 'quiz-guard-syntax',
      prompt: 'What does the return type `obj is User` (instead of `boolean`) change?',
      options: [
        'The function returns a User instead of a boolean, so the caller receives the parsed object',
        'After `if (isUser(x))`, the compiler narrows `x` to `User` inside the branch',
        'It makes the check recursive',
        'It throws when obj is not a User',
      ],
      answer: 1,
      explanation:
        'A type predicate connects the runtime check to the type system: the function still returns a boolean at runtime, but a true result teaches the compiler something. With plain `boolean`, `x` stays `unknown` after the check and you would need a cast anyway.',
    }),
    quiz({
      slug: 'quiz-null-object',
      prompt: 'Why must `isUser` check `obj !== null` in addition to `typeof obj === "object"`?',
      options: [
        'Style preference',
        "Because `typeof null === 'object'` — without the check, `(null).id` would throw",
        'Because null is a valid User',
        'Because JSON cannot contain null',
      ],
      answer: 1,
      explanation:
        "The oldest bug in JavaScript strikes again: `typeof null` reports 'object'. A validator that only checks typeof would proceed to read properties off null and crash — in the code whose whole job was preventing crashes. Null first, always.",
    }),
    outputEx({
      slug: 'output-guard-flow',
      language: 'ts',
      code: code`
        type User = { id: number; name: string };

        function isUser(obj: unknown): obj is User {
          if (typeof obj !== 'object' || obj === null) return false;
          const rec = obj as Record<string, unknown>;
          return typeof rec.id === 'number' && typeof rec.name === 'string';
        }

        const inputs: unknown[] = [
          { id: 1, name: 'Ada' },
          { id: '2', name: 'Bob' },
          null,
          { id: 3, name: 'Eve', extra: true },
        ];
        for (const input of inputs) {
          console.log(isUser(input));
        }
      `,
      difficulty: 2,
      hints: ['Check each candidate against the three conditions. Extra properties are fine.'],
      explanation:
        'The valid user passes (true). The string id "2" fails the typeof check (false). null is caught by the null guard (false). The last one passes (true) — structural validation accepts extra properties, matching how TypeScript itself treats object types.',
    }),
    ...variants(
      [
        {
          slug: 'is-nonempty-string',
          fn: 'isNonEmptyString',
          desc: "returns `true` only for strings with at least one non-whitespace character. Signature: `isNonEmptyString(v: unknown): v is string`",
          cases: [
            { args: ['hello'], expect: true },
            { args: ['   '], expect: false },
            { args: [''], expect: false },
            { args: [42], expect: false },
            { args: [null], expect: false },
          ],
          starter: 'export function isNonEmptyString(v: unknown): v is string {\n  // your code here\n}\n',
          sol: "export function isNonEmptyString(v: unknown): v is string {\n  return typeof v === 'string' && v.trim().length > 0;\n}",
          nudge: "Check the type first, then whether anything is left after trimming.",
          hint: 'typeof first, then trim and check the length.',
          why: 'Order matters: the typeof check must pass before `.trim()` is safe to call — in TS the && already narrows `v` to string for the second operand. Rejecting whitespace-only strings is the practical definition of "required field" in every form backend.',
        },
        {
          slug: 'is-positive-int',
          fn: 'isPositiveInt',
          desc: "returns `true` only for integers greater than 0 (reject floats, NaN, Infinity, strings). Signature: `isPositiveInt(v: unknown): v is number`",
          cases: [
            { args: [5], expect: true },
            { args: [0], expect: false },
            { args: [-3], expect: false },
            { args: [2.5], expect: false },
            { args: ['5'], expect: false },
          ],
          starter: 'export function isPositiveInt(v: unknown): v is number {\n  // your code here\n}\n',
          sol: "export function isPositiveInt(v: unknown): v is number {\n  return typeof v === 'number' && Number.isInteger(v) && v > 0;\n}",
          nudge: "It must be a number, a whole number, and greater than 0.",
          hint: 'Three checks chained with &&: typeof, Number.isInteger, > 0.',
          why: '`Number.isInteger` knocks out floats, NaN, and the infinities in one call (none of them are integers). This is the validator for ids, quantities, page numbers — anywhere "a number" actually means "a counting number".',
        },
        {
          slug: 'is-string-array',
          fn: 'isStringArray',
          desc: "returns `true` only for arrays in which EVERY element is a string (an empty array passes). Signature: `isStringArray(v: unknown): v is string[]`",
          cases: [
            { args: [['a', 'b']], expect: true },
            { args: [[]], expect: true },
            { args: [['a', 1]], expect: false },
            { args: ['not-array'], expect: false },
            { args: [null], expect: false },
          ],
          starter: 'export function isStringArray(v: unknown): v is string[] {\n  // your code here\n}\n',
          sol: "export function isStringArray(v: unknown): v is string[] {\n  return Array.isArray(v) && v.every((item) => typeof item === 'string');\n}",
          nudge: "It must be an array, and every element must be a string.",
          hint: 'Array.isArray, then .every with a typeof check.',
          why: '`every` on an empty array returns true (vacuous truth), which is the right call for "a possibly-empty list of tags". Array.isArray is the container check — typeof reports arrays as "object", as course 1 warned.',
        },
        {
          slug: 'is-user',
          fn: 'isUser',
          desc: "validates `{ id: number; name: string; email: string }`: object, non-null, correct typeof for all three fields. Extra fields are allowed. Signature: `isUser(obj: unknown): obj is User`",
          cases: [
            { args: [{ id: 1, name: 'Ada', email: 'a@x.io' }], expect: true },
            { args: [{ id: '1', name: 'Ada', email: 'a@x.io' }], expect: false },
            { args: [{ id: 1, name: 'Ada' }], expect: false },
            { args: [null], expect: false },
            { args: [{ id: 1, name: 'Ada', email: 'a@x.io', role: 'admin' }], expect: true },
          ],
          starter: code`
            type User = { id: number; name: string; email: string };

            export function isUser(obj: unknown): obj is User {
              // object check (null!), then one typeof per field
            }
          `,
          sol: code`
            type User = { id: number; name: string; email: string };

            export function isUser(obj: unknown): obj is User {
              if (typeof obj !== 'object' || obj === null) return false;
              const rec = obj as Record<string, unknown>;
              return (
                typeof rec.id === 'number' &&
                typeof rec.name === 'string' &&
                typeof rec.email === 'string'
              );
            }
          `,
          nudge: "Reject non-objects and null first, then check each field type.",
          hint: 'Guard-clause the non-object cases first, then cast ONCE to Record<string, unknown> and check fields.',
          why: 'The single local cast to `Record<string, unknown>` is the accepted idiom: it grants property *access* while every *value* stays unknown and must be typeof-checked. A missing field reads as undefined and fails its typeof — absence and wrong-type are rejected by the same line.',
        },
        {
          slug: 'is-product',
          fn: 'isProduct',
          desc: "validates `{ sku: string; priceCents: number; tags: string[] }` — including that `tags` is an array of strings. Signature: `isProduct(obj: unknown): obj is Product`",
          cases: [
            { args: [{ sku: 'A1', priceCents: 999, tags: ['new'] }], expect: true },
            { args: [{ sku: 'A1', priceCents: 999, tags: [] }], expect: true },
            { args: [{ sku: 'A1', priceCents: 999, tags: ['new', 7] }], expect: false },
            { args: [{ sku: 'A1', priceCents: '999', tags: [] }], expect: false },
            { args: [{ sku: 'A1', priceCents: 999 }], expect: false },
          ],
          starter: code`
            type Product = { sku: string; priceCents: number; tags: string[] };

            export function isProduct(obj: unknown): obj is Product {
              // your code here
            }
          `,
          sol: code`
            type Product = { sku: string; priceCents: number; tags: string[] };

            export function isProduct(obj: unknown): obj is Product {
              if (typeof obj !== 'object' || obj === null) return false;
              const rec = obj as Record<string, unknown>;
              return (
                typeof rec.sku === 'string' &&
                typeof rec.priceCents === 'number' &&
                Array.isArray(rec.tags) &&
                rec.tags.every((t) => typeof t === 'string')
              );
            }
          `,
          nudge: "Check each field type; tags must be an array of strings.",
          hint: 'Compose the isStringArray logic inline for the tags field.',
          why: 'Validators compose: the tags check is isStringArray embedded in a larger guard. Real schemas are trees of exactly these primitives — which is why schema libraries are combinator libraries, and why hand-rolling a few makes zod’s API instantly familiar.',
        },
        {
          slug: 'is-emailish',
          fn: 'isEmailish',
          desc: "does a pragmatic email shape check: a string containing exactly one `@`, with a non-empty part before it, and a part after it that contains a `.`. (Real email validation is famously impossible by regex — this is the useful 95%.) Signature: `isEmailish(v: unknown): v is string`",
          cases: [
            { args: ['ada@example.com'], expect: true },
            { args: ['ada@example'], expect: false },
            { args: ['@example.com'], expect: false },
            { args: ['a@@x.io'], expect: false },
            { args: [42], expect: false },
          ],
          starter: 'export function isEmailish(v: unknown): v is string {\n  // split on "@" and inspect the two parts\n}\n',
          sol: code`
            export function isEmailish(v: unknown): v is string {
              if (typeof v !== 'string') return false;
              const parts = v.split('@');
              if (parts.length !== 2) return false;
              return parts[0].length > 0 && parts[1].includes('.');
            }
          `,
          nudge: "Splitting on @ must give exactly two parts, and the rules apply to each part.",
          hint: 'split("@") must yield exactly 2 parts — that simultaneously rejects zero and multiple @s.',
          why: 'Splitting on `@` and checking for exactly two parts handles both "no @" and "two @s" in one comparison — cleaner than counting. The honest comment in the prompt is part of the lesson: for emails, shape-check cheaply and let the confirmation email be the real validator.',
        },
        {
          slug: 'is-percent',
          fn: 'isPercent',
          desc: "accepts only numbers from 0 to 100 inclusive (NaN and non-numbers rejected): `isPercent(50)` → `true`, `isPercent(100.5)` → `false`. Signature: `isPercent(v: unknown): v is number`",
          cases: [
            { args: [50], expect: true },
            { args: [0], expect: true },
            { args: [100], expect: true },
            { args: [100.5], expect: false },
            { args: ['50'], expect: false },
          ],
          starter: 'export function isPercent(v: unknown): v is number {\n  // your code here\n}\n',
          sol: "export function isPercent(v: unknown): v is number {\n  return typeof v === 'number' && v >= 0 && v <= 100;\n}",
          nudge: "It must be a number between 0 and 100 inclusive; NaN fails every comparison.",
          hint: 'typeof plus two range comparisons. What do those comparisons return for NaN?',
          why: 'NaN needs no special case here: every comparison with NaN is false, so `NaN >= 0` already rejects it — a rare case of NaN’s weirdness working FOR you. Range checks like this (percentages, ports, latitudes) are the second layer of validation after typeof.',
        },
        {
          slug: 'is-iso-date-string',
          fn: 'isIsoDateString',
          desc: "checks for a YYYY-MM-DD date string: exactly that shape (regex `/^\\d{4}-\\d{2}-\\d{2}$/`), with month 01–12 and day 01–31. `'2026-01-15'` → `true`; `'2026-13-01'`, `'20260115'`, `42` → `false`. Signature: `isIsoDateString(v: unknown): v is string`",
          cases: [
            { args: ['2026-01-15'], expect: true },
            { args: ['2026-13-01'], expect: false },
            { args: ['2026-01-32'], expect: false },
            { args: ['20260115'], expect: false },
            { args: [42], expect: false },
          ],
          starter: 'export function isIsoDateString(v: unknown): v is string {\n  // regex for the shape, then numeric range checks on month and day\n}\n',
          sol: code`
            export function isIsoDateString(v: unknown): v is string {
              if (typeof v !== 'string') return false;
              if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(v)) return false;
              const month = Number(v.slice(5, 7));
              const day = Number(v.slice(8, 10));
              return month >= 1 && month <= 12 && day >= 1 && day <= 31;
            }
          `,
          nudge: "Check the shape first, then that the month and day are in range.",
          hint: 'Three layers: typeof, regex shape, then slice out month/day and range-check them.',
          why: 'Layered validation mirrors how parsers think: cheap structural checks first (typeof, regex), semantic checks second (ranges). A full calendar check (no Feb 30) would use the Date object — but even this 80% version catches the transposed-field bugs (day 32, month 13) that plague date handling.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a type guard \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          language: 'ts',
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'parse-user',
          fn: 'parseUser',
          desc: "validates like isUser but reports WHAT failed: return `{ ok: true, value }` for a valid `{ id: number; name: string }`, else `{ ok: false, error }` with error `'not an object'`, `'invalid id'`, or `'invalid name'` — first failure wins, checked in that order",
          cases: [
            { args: [{ id: 1, name: 'Ada' }], expect: { ok: true, value: { id: 1, name: 'Ada' } } },
            { args: [null], expect: { ok: false, error: 'not an object' } },
            { args: [{ id: 'x', name: 'Ada' }], expect: { ok: false, error: 'invalid id' } },
            { args: [{ id: 1, name: 7 }], expect: { ok: false, error: 'invalid name' } },
          ],
          starter: code`
            type User = { id: number; name: string };
            type ParseResult = { ok: true; value: User } | { ok: false; error: string };

            export function parseUser(obj: unknown): ParseResult {
              // your code here
            }
          `,
          sol: code`
            type User = { id: number; name: string };
            type ParseResult = { ok: true; value: User } | { ok: false; error: string };

            export function parseUser(obj: unknown): ParseResult {
              if (typeof obj !== 'object' || obj === null) {
                return { ok: false, error: 'not an object' };
              }
              const rec = obj as Record<string, unknown>;
              if (typeof rec.id !== 'number') return { ok: false, error: 'invalid id' };
              if (typeof rec.name !== 'string') return { ok: false, error: 'invalid name' };
              return { ok: true, value: { id: rec.id, name: rec.name } };
            }
          `,
          nudge: "Check the fields in the order the prompt lists them and return the first error found.",
          hint: 'Guard clauses in the specified order, each returning its own error; success constructs a CLEAN object.',
          why: 'parse beats is when callers need to answer "why was this rejected?" — a 400 response with "invalid id" saves hours over a bare false. Building the success value as a fresh `{ id, name }` (instead of returning the input) also strips unknown extra fields: parse, don’t validate, as the slogan goes.',
        },
        {
          slug: 'parse-bool',
          fn: 'parseBool',
          desc: "parses the strings `'true'` and `'false'` (exactly, case-sensitive) into booleans: return `{ ok: true, value: boolean }`, anything else → `{ ok: false, error: 'expected \"true\" or \"false\"' }`",
          cases: [
            { args: ['true'], expect: { ok: true, value: true } },
            { args: ['false'], expect: { ok: true, value: false } },
            { args: ['TRUE'], expect: { ok: false, error: 'expected "true" or "false"' } },
            { args: ['1'], expect: { ok: false, error: 'expected "true" or "false"' } },
          ],
          starter: code`
            type ParseResult = { ok: true; value: boolean } | { ok: false; error: string };

            export function parseBool(s: string): ParseResult {
              // your code here
            }
          `,
          sol: code`
            type ParseResult = { ok: true; value: boolean } | { ok: false; error: string };

            export function parseBool(s: string): ParseResult {
              if (s === 'true') return { ok: true, value: true };
              if (s === 'false') return { ok: true, value: false };
              return { ok: false, error: 'expected "true" or "false"' };
            }
          `,
          nudge: "Only the exact strings true and false are valid.",
          hint: 'Two exact comparisons and a fallback error.',
          why: 'Boolean parsing is a minefield of implicit coercion — `Boolean("false")` is true! An explicit two-literal parser is boring and correct, and the result union keeps "could not parse" distinct from "parsed to false", which a `boolean` return type would conflate.',
        },
        {
          slug: 'parse-int-strict',
          fn: 'parseIntStrict',
          desc: "parses a string that is ENTIRELY an optionally-negative integer (regex `/^-?\\d+$/` is a good fit): `'42'` → `{ ok: true, value: 42 }`; `'42px'`, `'4.2'`, `''` → `{ ok: false, error: 'not an integer' }`. (Note `Number.parseInt('42px', 10)` would wrongly accept it)",
          cases: [
            { args: ['42'], expect: { ok: true, value: 42 } },
            { args: ['-7'], expect: { ok: true, value: -7 } },
            { args: ['42px'], expect: { ok: false, error: 'not an integer' } },
            { args: ['4.2'], expect: { ok: false, error: 'not an integer' } },
            { args: [''], expect: { ok: false, error: 'not an integer' } },
          ],
          starter: code`
            type ParseResult = { ok: true; value: number } | { ok: false; error: string };

            export function parseIntStrict(s: string): ParseResult {
              // your code here
            }
          `,
          sol: code`
            type ParseResult = { ok: true; value: number } | { ok: false; error: string };

            export function parseIntStrict(s: string): ParseResult {
              if (!/^-?\\d+$/.test(s)) {
                return { ok: false, error: 'not an integer' };
              }
              return { ok: true, value: Number(s) };
            }
          `,
          nudge: "The whole string must be an optional minus sign followed by digits.",
          hint: 'Test the WHOLE string with a regex first, then convert with Number().',
          why: "`parseInt` stops at the first non-digit ('42px' → 42), which silently accepts garbage — the regex anchors `^` and `$` demand the entire string be digits. Validate the raw string, then convert: separating those steps is what makes the parser strict.",
        },
        {
          slug: 'require-keys',
          fn: 'requireKeys',
          desc: "returns the sorted list of required keys MISSING from an object (not own properties): `requireKeys({ a: 1 }, ['a', 'b', 'c'])` → `['b', 'c']`. A complete object returns `[]`. Signature: `requireKeys(obj: Record<string, unknown>, required: string[]): string[]`",
          cases: [
            { args: [{ a: 1 }, ['a', 'b', 'c']], expect: ['b', 'c'] },
            { args: [{ a: 1, b: 2 }, ['a', 'b']], expect: [] },
            { args: [{}, ['x']], expect: ['x'] },
            { args: [{ a: null }, ['a']], expect: [] },
          ],
          starter: 'export function requireKeys(obj: Record<string, unknown>, required: string[]): string[] {\n  // your code here\n}\n',
          sol: code`
            export function requireKeys(obj: Record<string, unknown>, required: string[]): string[] {
              return required.filter((key) => !Object.hasOwn(obj, key)).sort();
            }
          `,
          nudge: "Keep the required keys that are not own properties, then sort them.",
          hint: 'filter the required list by !Object.hasOwn, then sort.',
          why: 'Reporting ALL missing keys at once beats failing on the first — a user fixing a form wants the complete list, not a fix-resubmit loop. The `{ a: null }` case pins a subtle choice: hasOwn says the key is present even when its value is null; presence and validity are separate questions for a validator.',
        },
        {
          slug: 'check-field-types',
          fn: 'checkFieldTypes',
          desc: "validates an object against a schema of expected typeofs (`{ name: 'string', age: 'number' }`): return a sorted array of error strings — `'<key>: missing'` for absent keys, `'<key>: expected <type>'` for wrong types. Valid object → `[]`. Signature: `checkFieldTypes(obj: Record<string, unknown>, schema: Record<string, string>): string[]`",
          cases: [
            { args: [{ name: 'Ada', age: 36 }, { name: 'string', age: 'number' }], expect: [] },
            { args: [{ name: 'Ada' }, { name: 'string', age: 'number' }], expect: ['age: missing'] },
            { args: [{ name: 7, age: 'x' }, { name: 'string', age: 'number' }], expect: ['age: expected number', 'name: expected string'] },
            { args: [{}, {}], expect: [] },
          ],
          starter: 'export function checkFieldTypes(obj: Record<string, unknown>, schema: Record<string, string>): string[] {\n  // your code here\n}\n',
          sol: code`
            export function checkFieldTypes(obj: Record<string, unknown>, schema: Record<string, string>): string[] {
              const errors: string[] = [];
              for (const key of Object.keys(schema)) {
                if (!Object.hasOwn(obj, key)) {
                  errors.push(key + ': missing');
                } else if (typeof obj[key] !== schema[key]) {
                  errors.push(key + ': expected ' + schema[key]);
                }
              }
              return errors.sort();
            }
          `,
          nudge: "Loop over the schema keys and record every problem instead of stopping at the first.",
          hint: 'Drive the loop from the SCHEMA keys; two failure modes per key, collected not thrown.',
          why: 'A schema as data means one validator serves every shape — this ten-line function is a seed-crystal zod. Driving iteration from the schema (not the object) makes extra input fields harmless and missing ones detectable. Collect-and-sort turns validation into a deterministic, testable pure function.',
        },
        {
          slug: 'clean-records',
          fn: 'cleanRecords',
          desc: "filters a raw array down to the elements that satisfy `{ id: number; name: string }` (object, non-null, correct field types), returning them in order and SKIPPING the rest. Signature: `cleanRecords(rows: unknown[]): { id: number; name: string }[]`",
          cases: [
            { args: [[{ id: 1, name: 'a' }, null, { id: 'x', name: 'b' }, { id: 2, name: 'c' }]], expect: [{ id: 1, name: 'a' }, { id: 2, name: 'c' }] },
            { args: [[]], expect: [] },
            { args: [['junk', 42]], expect: [] },
          ],
          starter: code`
            export function cleanRecords(rows: unknown[]): { id: number; name: string }[] {
              // an inner guard + filter, or a loop that validates and rebuilds
            }
          `,
          sol: code`
            type Row = { id: number; name: string };

            function isRow(obj: unknown): obj is Row {
              if (typeof obj !== 'object' || obj === null) return false;
              const rec = obj as Record<string, unknown>;
              return typeof rec.id === 'number' && typeof rec.name === 'string';
            }

            export function cleanRecords(rows: unknown[]): Row[] {
              const out: Row[] = [];
              for (const row of rows) {
                if (isRow(row)) out.push({ id: row.id, name: row.name });
              }
              return out;
            }
          `,
          nudge: "Keep only the elements that pass the shape check.",
          hint: 'Write the guard once, then loop-and-push (or rows.filter(isRow)).',
          why: 'Skip-the-bad-rows is the pragmatic policy for bulk data — one malformed record should not torpedo an import of thousands (though production code would also COUNT the skips). Rebuilding each accepted row strips stray fields; `rows.filter(isRow)` is the one-liner variant, with the guard’s type predicate making the output type come out right.',
        },
        {
          slug: 'parse-port',
          fn: 'parsePort',
          desc: "parses a TCP port from a string: the string must be entirely digits (regex `/^\\d+$/`) AND the number must be 1–65535. Return `{ ok: true, value }`, or `{ ok: false, error: 'not an integer' }` for non-digit strings, or `{ ok: false, error: 'out of range' }` for 0 or > 65535",
          cases: [
            { args: ['8080'], expect: { ok: true, value: 8080 } },
            { args: ['0'], expect: { ok: false, error: 'out of range' } },
            { args: ['65536'], expect: { ok: false, error: 'out of range' } },
            { args: ['80a'], expect: { ok: false, error: 'not an integer' } },
            { args: [''], expect: { ok: false, error: 'not an integer' } },
          ],
          starter: code`
            type ParseResult = { ok: true; value: number } | { ok: false; error: string };

            export function parsePort(s: string): ParseResult {
              // shape first (digits only), then range
            }
          `,
          sol: code`
            type ParseResult = { ok: true; value: number } | { ok: false; error: string };

            export function parsePort(s: string): ParseResult {
              if (!/^\\d+$/.test(s)) {
                return { ok: false, error: 'not an integer' };
              }
              const n = Number(s);
              if (n < 1 || n > 65535) {
                return { ok: false, error: 'out of range' };
              }
              return { ok: true, value: n };
            }
          `,
          nudge: "First check the string is all digits, then check the number is in the port range.",
          hint: 'Two distinct failure modes deserve two distinct error strings — shape check, then range check.',
          why: 'Distinguishing "not a number at all" from "a number, but not a legal port" is the difference between a user fixing a typo and a user hunting a config convention. The 1–65535 range is a real-world domain constraint — the kind of knowledge that belongs IN the parser, once, not sprinkled across callers. You will reuse exactly this in the Node course’s env parsing.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          language: 'ts',
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'is-array-of',
      title: 'isArrayOf',
      language: 'ts',
      prompt:
        'Export `isArrayOf<T>(guard: (v: unknown) => v is T, value: unknown): value is T[]` — a higher-order validator: it checks that `value` is an array AND that the supplied guard passes for every element. `isArrayOf(isNum, [1, 2])` → true; `isArrayOf(isNum, [1, "2"])` → false; non-arrays → false.',
      difficulty: 2,
      starter: 'export function isArrayOf<T>(guard: (v: unknown) => v is T, value: unknown): value is T[] {\n  // your code here\n}\n',
      solution: code`
        export function isArrayOf<T>(guard: (v: unknown) => v is T, value: unknown): value is T[] {
          return Array.isArray(value) && value.every(guard);
        }
      `,
      tests: [
        { name: 'all elements pass', code: "assert.equal(typeof mod.isArrayOf, 'function', 'export isArrayOf'); const isNum = (v) => typeof v === 'number'; assert.equal(mod.isArrayOf(isNum, [1, 2, 3]), true);" },
        { name: 'one bad element fails', code: "const isNum = (v) => typeof v === 'number'; assert.equal(mod.isArrayOf(isNum, [1, 'x', 3]), false);" },
        { name: 'non-array fails', code: "const isNum = (v) => typeof v === 'number'; assert.equal(mod.isArrayOf(isNum, 'nope'), false); assert.equal(mod.isArrayOf(isNum, null), false);" },
        { name: 'empty array passes', code: "assert.equal(mod.isArrayOf((v) => typeof v === 'string', []), true);" },
        { name: 'works with an object guard', code: "const isUser = (v) => typeof v === 'object' && v !== null && typeof v.id === 'number'; assert.equal(mod.isArrayOf(isUser, [{ id: 1 }, { id: 2 }]), true); assert.equal(mod.isArrayOf(isUser, [{ id: 'x' }]), false);" },
      ],
      hints: ["It must be an array, and guard must accept every element.", 'Array.isArray plus .every(guard) — the guard is already the right callback shape.'],
      explanation:
        'This is a validator *combinator*: it takes a guard and produces a new guard for arrays of that thing. Passing `guard` straight to `every` works because a type predicate IS a boolean function. One `isArrayOf`, combined with the element guards you wrote earlier, validates `User[]`, `Product[]`, `string[][]`... — composition is how ten small validators cover a hundred shapes.',
    }),
    codeEx({
      slug: 'parse-config-challenge',
      title: 'Challenge: parseSettings',
      language: 'ts',
      prompt: code`
        Export \`parseSettings(input: unknown)\` that validates and normalizes app settings. Rules:
        - If input is not a non-null object → \`{ ok: false, errors: ['not an object'] }\`.
        - Fields (all optional in the input, all present in the output):
          - \`theme\`: must be \`'light'\` or \`'dark'\` if present (default \`'light'\`)
          - \`fontSize\`: must be a number 8–32 if present (default 14)
          - \`autosave\`: must be a boolean if present (default \`true\`)
        - Collect ALL field errors as \`'<field>: invalid'\` in field order (theme, fontSize, autosave). Any errors → \`{ ok: false, errors }\`; otherwise → \`{ ok: true, value: { theme, fontSize, autosave } }\` with defaults applied for absent fields.
      `,
      difficulty: 3,
      starter: code`
        type Settings = { theme: 'light' | 'dark'; fontSize: number; autosave: boolean };
        type ParseOutcome = { ok: true; value: Settings } | { ok: false; errors: string[] };

        export function parseSettings(input: unknown): ParseOutcome {
          // your code here
        }
      `,
      solution: code`
        type Settings = { theme: 'light' | 'dark'; fontSize: number; autosave: boolean };
        type ParseOutcome = { ok: true; value: Settings } | { ok: false; errors: string[] };

        export function parseSettings(input: unknown): ParseOutcome {
          if (typeof input !== 'object' || input === null) {
            return { ok: false, errors: ['not an object'] };
          }
          const rec = input as Record<string, unknown>;
          const errors: string[] = [];

          let theme: 'light' | 'dark' = 'light';
          if (Object.hasOwn(rec, 'theme')) {
            if (rec.theme === 'light' || rec.theme === 'dark') theme = rec.theme;
            else errors.push('theme: invalid');
          }

          let fontSize = 14;
          if (Object.hasOwn(rec, 'fontSize')) {
            if (typeof rec.fontSize === 'number' && rec.fontSize >= 8 && rec.fontSize <= 32) {
              fontSize = rec.fontSize;
            } else {
              errors.push('fontSize: invalid');
            }
          }

          let autosave = true;
          if (Object.hasOwn(rec, 'autosave')) {
            if (typeof rec.autosave === 'boolean') autosave = rec.autosave;
            else errors.push('autosave: invalid');
          }

          if (errors.length) return { ok: false, errors };
          return { ok: true, value: { theme, fontSize, autosave } };
        }
      `,
      tests: [
        { name: 'empty object gets all defaults', code: "assert.equal(typeof mod.parseSettings, 'function', 'export parseSettings'); assert.deepStrictEqual(mod.parseSettings({}), { ok: true, value: { theme: 'light', fontSize: 14, autosave: true } });" },
        { name: 'valid overrides are kept', code: "assert.deepStrictEqual(mod.parseSettings({ theme: 'dark', fontSize: 20, autosave: false }), { ok: true, value: { theme: 'dark', fontSize: 20, autosave: false } });" },
        { name: 'non-object input', code: "assert.deepStrictEqual(mod.parseSettings('nope'), { ok: false, errors: ['not an object'] }); assert.deepStrictEqual(mod.parseSettings(null), { ok: false, errors: ['not an object'] });" },
        { name: 'bad theme reported', code: "assert.deepStrictEqual(mod.parseSettings({ theme: 'BLUE' }), { ok: false, errors: ['theme: invalid'] });" },
        { name: 'out-of-range fontSize reported', code: "assert.deepStrictEqual(mod.parseSettings({ fontSize: 99 }), { ok: false, errors: ['fontSize: invalid'] });" },
        { name: 'multiple errors collected in field order', code: "assert.deepStrictEqual(mod.parseSettings({ theme: 1, fontSize: 'big', autosave: 'yes' }), { ok: false, errors: ['theme: invalid', 'fontSize: invalid', 'autosave: invalid'] });" },
        { name: 'partial valid input mixes override and defaults', code: "assert.deepStrictEqual(mod.parseSettings({ fontSize: 8 }), { ok: true, value: { theme: 'light', fontSize: 8, autosave: true } });" },
      ],
      hints: [
        'Per field: hasOwn? → validate (collect error or accept); absent → default. Keep a mutable local per field.',
        'Absent and invalid are DIFFERENT: absent gets the default, invalid gets an error — never a silent default.',
        'Only build the success object after checking errors.length.',
      ],
      explanation:
        'This is the full boundary pattern: validate, collect (never throw-on-first), default, and normalize — the output type has no optional fields, so downstream code never re-checks. The crucial policy the tests enforce: an *invalid* provided value is an error, not a silent fallback to the default — silently "fixing" a typo like fontSize: 99 is how user settings get mysteriously lost. Every config loader you meet (and the next course writes one for env vars) is a variation of exactly this function.',
    }),
  ]
);

// ---------- Lesson: api-types ----------

const apiTypesLesson = lesson(
  'api-types',
  'API Types & DTO Mapping',
  `
## The three shapes of the same data

In a real backend one "user" exists in at least three shapes: the **database row** (\`snake_case\`, internal fields like \`password_hash\`), the **API DTO** (\`camelCase\`, safe fields only — DTO = Data Transfer Object), and sometimes a **request body** coming the other way. Keeping them as *separate types with explicit mappers* is what stops a password hash from leaking into a JSON response:

\`\`\`ts
type UserRow = { user_id: number; full_name: string; password_hash: string; created_at: string };
type UserDto = { id: number; name: string; createdAt: string };

function toUserDto(row: UserRow): UserDto {
  return { id: row.user_id, name: row.full_name, createdAt: row.created_at };
}
\`\`\`

Line by line: the mapper *constructs* the DTO — it never spreads the row, so new row columns (added by a future migration) stay private by default. Renames happen in exactly one place. The return type means forgetting a field is a compile error.

Case conversion is the mechanical half of this work:

\`\`\`ts
function snakeToCamel(s: string): string {
  return s.replace(/_([a-z])/g, (_, ch) => ch.toUpperCase());
}
\`\`\`

The regex finds each underscore-plus-letter; the replacer swaps the pair for the upper-cased letter: \`created_at\` → \`createdAt\`.

### Common mistakes

- \`return { ...row }\` in a mapper — today it works, next migration it leaks a column.
- Converting case at random layers. Pick the boundary (usually the DB adapter or the serializer) and convert exactly once.
`,
  [
    quiz({
      slug: 'quiz-dto',
      prompt: 'Why map a database row to a DTO instead of returning the row from the API directly?',
      options: [
        'JSON cannot serialize snake_case keys',
        'Explicit mapping controls which fields leave the system (no password_hash) and decouples the API from the schema',
        'DTOs are faster to serialize',
        'ORMs require it',
      ],
      answer: 1,
      explanation:
        'The mapper is a security boundary and a stability boundary at once: secrets stay in because only listed fields cross, and you can migrate the database without breaking API clients (or vice versa) because the two shapes are linked only through one function you control.',
    }),
    quiz({
      slug: 'quiz-spread-leak',
      prompt: 'What is wrong with `function toDto(row) { return { ...row, id: row.user_id }; }`?',
      options: [
        'Spread is not allowed on rows',
        'Every current AND future column is copied into the response, so a new `password_hash` column ships to clients',
        'It mutates the row',
        'Nothing — this is the recommended pattern, because spreading the row keeps the response in sync with the table',
      ],
      answer: 1,
      explanation:
        'Spreading makes the mapping *opt-out* (fields leak unless removed); constructing field-by-field makes it *opt-in* (fields private unless listed). For data crossing a trust boundary, opt-in is the only safe default — the leak arrives silently with a later migration, which is what makes this bug class nasty.',
    }),
    quiz({
      slug: 'quiz-case-boundary',
      prompt: 'Your database uses snake_case and your frontend camelCase. Where should the conversion happen?',
      options: [
        'Nowhere — mix freely',
        'At one chosen boundary (e.g. the row→DTO mappers), exactly once, consistently',
        'In every function that touches data, defensively',
        'In the frontend, per component',
      ],
      answer: 1,
      explanation:
        'Converting "defensively" everywhere means you can never tell which convention a given object is in — the bugs look like missing fields (`user.createdAt` undefined because this one came through as `created_at`). One boundary, one convention per side, and every layer knows what shape it holds.',
    }),
    outputEx({
      slug: 'output-dto-mapping',
      language: 'ts',
      code: code`
        type UserRow = { user_id: number; full_name: string; password_hash: string };
        type UserDto = { id: number; name: string };

        function toUserDto(row: UserRow): UserDto {
          return { id: row.user_id, name: row.full_name };
        }
        const row: UserRow = { user_id: 7, full_name: 'Ada Lovelace', password_hash: 'x9$secret' };
        const dto = toUserDto(row);
        console.log(JSON.stringify(dto));
        console.log('password_hash' in dto);
      `,
      explanation:
        'The DTO contains only the two listed fields — the JSON shows id and name, and the `in` check confirms password_hash never crossed the boundary. The mapper constructs rather than spreads; that is the entire security property.',
    }),
    ...variants(
      [
        {
          slug: 'snake-to-camel',
          fn: 'snakeToCamel',
          desc: "converts a snake_case identifier to camelCase: `'created_at'` → `'createdAt'`, `'a_b_c'` → `'aBC'`. Already-camel strings pass through unchanged",
          cases: [
            { args: ['created_at'], expect: 'createdAt' },
            { args: ['user_id'], expect: 'userId' },
            { args: ['a_b_c'], expect: 'aBC' },
            { args: ['plain'], expect: 'plain' },
          ],
          starter: 'export function snakeToCamel(s: string): string {\n  // regex replace with a function, or split/map/join\n}\n',
          sol: code`
            export function snakeToCamel(s: string): string {
              return s.replace(/_([a-z])/g, (_match, ch) => ch.toUpperCase());
            }
          `,
          nudge: "Each underscore followed by a letter becomes that letter in upper case.",
          hint: 'replace(/_([a-z])/g, fn) — the capture group is the letter after each underscore.',
          why: 'The replacer-function form of replace is the key tool: the regex captures the letter after each underscore, and the function returns its upper-cased form, consuming the underscore. The `g` flag handles multiple underscores in one pass.',
        },
        {
          slug: 'camel-to-snake',
          fn: 'camelToSnake',
          desc: "converts camelCase to snake_case: `'createdAt'` → `'created_at'`, `'aBC'` → `'a_b_c'`. Lower-case-only strings pass through",
          cases: [
            { args: ['createdAt'], expect: 'created_at' },
            { args: ['userId'], expect: 'user_id' },
            { args: ['aBC'], expect: 'a_b_c' },
            { args: ['plain'], expect: 'plain' },
          ],
          starter: 'export function camelToSnake(s: string): string {\n  // your code here\n}\n',
          sol: code`
            export function camelToSnake(s: string): string {
              return s.replace(/[A-Z]/g, (ch) => '_' + ch.toLowerCase());
            }
          `,
          nudge: "Each capital letter becomes an underscore plus the lower-case letter.",
          hint: 'Replace each capital letter with underscore + its lowercase form.',
          why: 'The inverse direction needs no capture group: each capital letter IS the match, replaced by underscore plus its lower-case self. Together with snakeToCamel you now own both directions of the API↔DB boundary.',
        },
        {
          slug: 'keys-to-camel',
          fn: 'keysToCamel',
          desc: "converts the TOP-LEVEL keys of an object from snake_case to camelCase (values untouched): `{ user_id: 1, full_name: 'Ada' }` → `{ userId: 1, fullName: 'Ada' }`. Signature: `keysToCamel(obj: Record<string, unknown>): Record<string, unknown>`",
          cases: [
            { args: [{ user_id: 1, full_name: 'Ada' }], expect: { userId: 1, fullName: 'Ada' } },
            { args: [{}], expect: {} },
            { args: [{ already: 1 }], expect: { already: 1 } },
            { args: [{ nested_obj: { stay_snake: 1 } }], expect: { nestedObj: { stay_snake: 1 } } },
          ],
          starter: code`
            export function keysToCamel(obj: Record<string, unknown>): Record<string, unknown> {
              // shallow: rename keys, copy values as-is
            }
          `,
          sol: code`
            function snakeToCamel(s: string): string {
              return s.replace(/_([a-z])/g, (_match, ch) => ch.toUpperCase());
            }

            export function keysToCamel(obj: Record<string, unknown>): Record<string, unknown> {
              const out: Record<string, unknown> = {};
              for (const key of Object.keys(obj)) {
                out[snakeToCamel(key)] = obj[key];
              }
              return out;
            }
          `,
          nudge: "Only the keys change; each value is copied as is under its new key.",
          hint: 'Loop the keys, write each value under the converted key.',
          why: 'Lifting the string converter to object keys is one loop. The nested case in the tests pins the "shallow" contract — inner objects keep their keys, which is the honest behavior until you deliberately write the recursive version (this lesson’s challenge).',
        },
        {
          slug: 'keys-to-snake',
          fn: 'keysToSnake',
          desc: "converts the top-level keys of an object from camelCase to snake_case (values untouched): `{ userId: 1 }` → `{ user_id: 1 }`. Signature: `keysToSnake(obj: Record<string, unknown>): Record<string, unknown>`",
          cases: [
            { args: [{ userId: 1, fullName: 'Ada' }], expect: { user_id: 1, full_name: 'Ada' } },
            { args: [{}], expect: {} },
            { args: [{ plain: true }], expect: { plain: true } },
          ],
          starter: code`
            export function keysToSnake(obj: Record<string, unknown>): Record<string, unknown> {
              // your code here
            }
          `,
          sol: code`
            function camelToSnake(s: string): string {
              return s.replace(/[A-Z]/g, (ch) => '_' + ch.toLowerCase());
            }

            export function keysToSnake(obj: Record<string, unknown>): Record<string, unknown> {
              const out: Record<string, unknown> = {};
              for (const key of Object.keys(obj)) {
                out[camelToSnake(key)] = obj[key];
              }
              return out;
            }
          `,
          nudge: "Only the keys change; each value is copied as is under its new key.",
          hint: 'Mirror of keysToCamel with the other string converter.',
          why: 'This is the write path: a camelCase request body becomes a snake_case row for an INSERT. Owning both directions as pure functions makes the boundary testable without a database in sight.',
        },
        {
          slug: 'kebab-to-camel',
          fn: 'kebabToCamel',
          desc: "converts kebab-case (CSS/URL style) to camelCase: `'font-size'` → `'fontSize'`, `'a-b-c'` → `'aBC'`",
          cases: [
            { args: ['font-size'], expect: 'fontSize' },
            { args: ['border-top-width'], expect: 'borderTopWidth' },
            { args: ['plain'], expect: 'plain' },
          ],
          starter: 'export function kebabToCamel(s: string): string {\n  // your code here\n}\n',
          sol: code`
            export function kebabToCamel(s: string): string {
              return s.replace(/-([a-z])/g, (_match, ch) => ch.toUpperCase());
            }
          `,
          hint: 'Identical to snakeToCamel with a dash in the regex instead of an underscore.',
          why: 'Same machine, different separator: once you own the replacer-function pattern, every casing convention is a one-character regex change. Kebab-case is what CSS properties and URL slugs use, so this converter sits at the DOM/style boundary the way snakeToCamel sits at the DB boundary.',
        },
        {
          slug: 'camel-to-kebab',
          fn: 'camelToKebab',
          desc: "converts camelCase to kebab-case: `'fontSize'` → `'font-size'`, `'borderTopWidth'` → `'border-top-width'`",
          cases: [
            { args: ['fontSize'], expect: 'font-size' },
            { args: ['borderTopWidth'], expect: 'border-top-width' },
            { args: ['plain'], expect: 'plain' },
          ],
          starter: 'export function camelToKebab(s: string): string {\n  // your code here\n}\n',
          sol: code`
            export function camelToKebab(s: string): string {
              return s.replace(/[A-Z]/g, (ch) => '-' + ch.toLowerCase());
            }
          `,
          hint: 'Each capital becomes dash + lowercase.',
          why: 'The fourth and final converter completes the toolkit: snake↔camel for the API/DB axis, kebab↔camel for the CSS/JS axis. All four are the same two regexes with different separators — recognizing that collapses what looks like four utilities into one idea.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          language: 'ts',
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'to-user-dto',
          fn: 'toUserDto',
          desc: "maps a `UserRow` (`{ user_id, full_name, email, password_hash, created_at }`) to a `UserDto` (`{ id, name, email, createdAt }`) — renamed fields, NO password_hash, constructed explicitly (no spread)",
          cases: [
            {
              args: [{ user_id: 1, full_name: 'Ada', email: 'a@x.io', password_hash: 'zz', created_at: '2026-01-01' }],
              expect: { id: 1, name: 'Ada', email: 'a@x.io', createdAt: '2026-01-01' },
            },
            {
              args: [{ user_id: 2, full_name: 'Bob', email: 'b@x.io', password_hash: 'yy', created_at: '2026-02-02' }],
              expect: { id: 2, name: 'Bob', email: 'b@x.io', createdAt: '2026-02-02' },
            },
            { args: [{ user_id: 3, full_name: '', email: 'c@x.io', password_hash: 'h', created_at: '2026-03-03' }], expect: { id: 3, name: '', email: 'c@x.io', createdAt: '2026-03-03' }, label: 'empty name' },
          ],
          starter: code`
            type UserRow = { user_id: number; full_name: string; email: string; password_hash: string; created_at: string };
            type UserDto = { id: number; name: string; email: string; createdAt: string };

            export function toUserDto(row: UserRow): UserDto {
              // construct explicitly — no spread
            }
          `,
          sol: code`
            type UserRow = { user_id: number; full_name: string; email: string; password_hash: string; created_at: string };
            type UserDto = { id: number; name: string; email: string; createdAt: string };

            export function toUserDto(row: UserRow): UserDto {
              return {
                id: row.user_id,
                name: row.full_name,
                email: row.email,
                createdAt: row.created_at,
              };
            }
          `,
          nudge: "Name each output field yourself; the password hash must never be copied.",
          hint: 'Four explicit assignments; password_hash simply never appears.',
          why: 'The archetypal mapper: rename (user_id → id), pass through (email), convert convention (created_at → createdAt), and omit the secret — all by construction. The declared return type is the safety net: drop a field and the compiler, not a client, tells you.',
        },
        {
          slug: 'to-product-dto',
          fn: 'toProductDto',
          desc: "maps a product row `{ product_id, display_name, price_cents, internal_cost_cents }` to `{ id, name, price }` where `price` is a display string from cents (e.g. 1999 → `'19.99'` via `(cents / 100).toFixed(2)`) and the internal cost is omitted",
          cases: [
            { args: [{ product_id: 1, display_name: 'Mug', price_cents: 1999, internal_cost_cents: 400 }], expect: { id: 1, name: 'Mug', price: '19.99' } },
            { args: [{ product_id: 2, display_name: 'Pen', price_cents: 5, internal_cost_cents: 1 }], expect: { id: 2, name: 'Pen', price: '0.05' } },
            { args: [{ product_id: 2, display_name: 'Pen', price_cents: 5, internal_cost_cents: 1 }], expect: { id: 2, name: 'Pen', price: '0.05' }, label: 'cents below one unit' },
          ],
          starter: code`
            type ProductRow = { product_id: number; display_name: string; price_cents: number; internal_cost_cents: number };
            type ProductDto = { id: number; name: string; price: string };

            export function toProductDto(row: ProductRow): ProductDto {
              // your code here
            }
          `,
          sol: code`
            type ProductRow = { product_id: number; display_name: string; price_cents: number; internal_cost_cents: number };
            type ProductDto = { id: number; name: string; price: string };

            export function toProductDto(row: ProductRow): ProductDto {
              return {
                id: row.product_id,
                name: row.display_name,
                price: (row.price_cents / 100).toFixed(2),
              };
            }
          `,
          nudge: "Rename the fields, format the price from cents, and leave out the internal cost.",
          hint: 'The mapper is also where unit/format conversion lives: cents → display string.',
          why: 'Mappers do more than rename — they are the place for representation changes (integer cents → display string) so the rest of the system keeps exact integers. And internal_cost_cents staying private is a business rule, enforced the same way as the password hash: by not writing it.',
        },
        {
          slug: 'map-rows',
          fn: 'mapUsers',
          desc: "applies the user mapping over a whole result set: `mapUsers(rows)` maps each `{ user_id, full_name }` to `{ id, name }`, preserving order. Signature: `mapUsers(rows: { user_id: number; full_name: string }[]): { id: number; name: string }[]`",
          cases: [
            { args: [[{ user_id: 1, full_name: 'Ada' }, { user_id: 2, full_name: 'Bob' }]], expect: [{ id: 1, name: 'Ada' }, { id: 2, name: 'Bob' }] },
            { args: [[]], expect: [] },
            { args: [[]], expect: [], label: 'edge: no rows' },
          ],
          starter: code`
            export function mapUsers(rows: { user_id: number; full_name: string }[]): { id: number; name: string }[] {
              // your code here
            }
          `,
          sol: code`
            export function mapUsers(rows: { user_id: number; full_name: string }[]): { id: number; name: string }[] {
              return rows.map((row) => ({ id: row.user_id, name: row.full_name }));
            }
          `,
          nudge: "Apply the same row mapping to every row, keeping the order.",
          hint: 'rows.map with the single-row mapping inline (note the parentheses around the returned object literal).',
          why: 'List endpoints are single-row mappers lifted with `map` — write the row mapper once, apply it everywhere. The `(row) => ({ ... })` parentheses are the syntax gotcha: without them the braces parse as a function body, not an object.',
        },
        {
          slug: 'list-response',
          fn: 'toListResponse',
          desc: "wraps items in the standard list envelope: `toListResponse(['a', 'b'], 1, 10, 42)` → `{ data: ['a', 'b'], meta: { page: 1, perPage: 10, total: 42, totalPages: 5 } }` where totalPages is `Math.ceil(total / perPage)` (0 when total is 0). Signature: `toListResponse<T>(items: T[], page: number, perPage: number, total: number)`",
          cases: [
            { args: [['a', 'b'], 1, 10, 42], expect: { data: ['a', 'b'], meta: { page: 1, perPage: 10, total: 42, totalPages: 5 } } },
            { args: [[], 1, 10, 0], expect: { data: [], meta: { page: 1, perPage: 10, total: 0, totalPages: 0 } } },
            { args: [[1, 2, 3], 2, 3, 7], expect: { data: [1, 2, 3], meta: { page: 2, perPage: 3, total: 7, totalPages: 3 } } },
          ],
          starter: code`
            type ListResponse<T> = { data: T[]; meta: { page: number; perPage: number; total: number; totalPages: number } };

            export function toListResponse<T>(items: T[], page: number, perPage: number, total: number): ListResponse<T> {
              // your code here
            }
          `,
          sol: code`
            type ListResponse<T> = { data: T[]; meta: { page: number; perPage: number; total: number; totalPages: number } };

            export function toListResponse<T>(items: T[], page: number, perPage: number, total: number): ListResponse<T> {
              return {
                data: items,
                meta: {
                  page,
                  perPage,
                  total,
                  totalPages: Math.ceil(total / perPage),
                },
              };
            }
          `,
          nudge: "The page count is the total divided by the page size, rounded up.",
          hint: 'Math.ceil(total / perPage) — check it gives 0 for total 0 and rounds 7/3 up to 3.',
          why: 'A consistent envelope (`data` + `meta`) means every client pagination component works against every endpoint. The generic `ListResponse<T>` types the envelope once for all resources; `Math.ceil` handles the final partial page (7 items at 3 per page = 3 pages).',
        },
        {
          slug: 'error-body',
          fn: 'errorBody',
          desc: "builds the standard error envelope: `errorBody(404, 'Not Found', '/users/9')` → `{ error: { code: 404, message: 'Not Found', path: '/users/9' } }`. Signature: `errorBody(code: number, message: string, path: string)`",
          cases: [
            { args: [404, 'Not Found', '/users/9'], expect: { error: { code: 404, message: 'Not Found', path: '/users/9' } } },
            { args: [400, 'invalid id', '/orders'], expect: { error: { code: 400, message: 'invalid id', path: '/orders' } } },
            { args: [500, '', '/'], expect: { error: { code: 500, message: '', path: '/' } } },
          ],
          starter: code`
            type ErrorBody = { error: { code: number; message: string; path: string } };

            export function errorBody(code: number, message: string, path: string): ErrorBody {
              // your code here
            }
          `,
          sol: code`
            type ErrorBody = { error: { code: number; message: string; path: string } };

            export function errorBody(code: number, message: string, path: string): ErrorBody {
              return { error: { code, message, path } };
            }
          `,
          nudge: "The three arguments go inside an object under the error key.",
          hint: 'Nest the three params under an error key — shorthand properties do the rest.',
          why: 'Trivial to write, valuable to standardize: when every failure returns the same shape, clients write ONE error handler. The nesting under `error` leaves room for the envelope to grow (requestId, details array) without breaking existing consumers.',
        },
        {
          slug: 'parse-sort-param',
          fn: 'parseSortParam',
          desc: "parses an API sort query value: `'name'` → `{ field: 'name', dir: 'asc' }`, `'-created_at'` (leading minus) → `{ field: 'created_at', dir: 'desc' }`, and empty string → `null`. Signature: `parseSortParam(raw: string): { field: string; dir: 'asc' | 'desc' } | null`",
          cases: [
            { args: ['name'], expect: { field: 'name', dir: 'asc' } },
            { args: ['-created_at'], expect: { field: 'created_at', dir: 'desc' } },
            { args: [''], expect: null },
            { args: ['-'], expect: null },
          ],
          starter: code`
            export function parseSortParam(raw: string): { field: string; dir: 'asc' | 'desc' } | null {
              // your code here
            }
          `,
          sol: code`
            export function parseSortParam(raw: string): { field: string; dir: 'asc' | 'desc' } | null {
              if (raw === '' || raw === '-') return null;
              if (raw.startsWith('-')) {
                return { field: raw.slice(1), dir: 'desc' };
              }
              return { field: raw, dir: 'asc' };
            }
          `,
          nudge: "A leading minus means descending; the rest of the string is the field.",
          hint: 'startsWith("-") decides the direction; slice(1) strips the prefix. Guard the degenerate inputs first.',
          why: 'The `-field` convention (borrowed from JSON:API) packs direction into one query param; parsing it into a typed `{ field, dir }` object at the boundary means the query-builder layer never string-matches again. The bare "-" guard is the kind of degenerate input fuzzers (and users) find immediately.',
        },
        {
          slug: 'to-order-dto',
          fn: 'toOrderDto',
          desc: "maps an order row `{ order_id, user_id, total_cents, status, internal_notes }` to `{ id, userId, total, status }` where `total` is the display string from cents (`(cents / 100).toFixed(2)`) and internal_notes never leaves",
          cases: [
            {
              args: [{ order_id: 7, user_id: 2, total_cents: 4850, status: 'paid', internal_notes: 'VIP' }],
              expect: { id: 7, userId: 2, total: '48.50', status: 'paid' },
            },
            {
              args: [{ order_id: 8, user_id: 3, total_cents: 5, status: 'pending', internal_notes: '' }],
              expect: { id: 8, userId: 3, total: '0.05', status: 'pending' },
            },
            { args: [{ order_id: 8, user_id: 3, total_cents: 0, status: 'pending', internal_notes: '' }], expect: { id: 8, userId: 3, total: '0.00', status: 'pending' }, label: 'zero total' },
          ],
          starter: code`
            type OrderRow = { order_id: number; user_id: number; total_cents: number; status: string; internal_notes: string };
            type OrderDto = { id: number; userId: number; total: string; status: string };

            export function toOrderDto(row: OrderRow): OrderDto {
              // your code here
            }
          `,
          sol: code`
            type OrderRow = { order_id: number; user_id: number; total_cents: number; status: string; internal_notes: string };
            type OrderDto = { id: number; userId: number; total: string; status: string };

            export function toOrderDto(row: OrderRow): OrderDto {
              return {
                id: row.order_id,
                userId: row.user_id,
                total: (row.total_cents / 100).toFixed(2),
                status: row.status,
              };
            }
          `,
          nudge: "Rename the fields, format the total from cents, and leave out the notes.",
          hint: 'Rename, convert the money representation, pass status through, omit the notes.',
          why: 'A second mapper to cement the moves: rename (order_id → id), case-convert (user_id → userId), represent (cents → display string), pass through (status), omit (internal_notes). Every mapper you ever write is some combination of these five verbs.',
        },
        {
          slug: 'api-ok',
          fn: 'apiOk',
          desc: "wraps a successful payload in the standard success envelope: `apiOk({ id: 1 })` → `{ data: { id: 1 }, error: null }`. Signature: `apiOk<T>(data: T): { data: T; error: null }`",
          cases: [
            { args: [{ id: 1 }], expect: { data: { id: 1 }, error: null } },
            { args: [[1, 2]], expect: { data: [1, 2], error: null } },
            { args: [null], expect: { data: null, error: null } },
          ],
          starter: 'export function apiOk<T>(data: T): { data: T; error: null } {\n  // your code here\n}\n',
          sol: 'export function apiOk<T>(data: T): { data: T; error: null } {\n  return { data, error: null };\n}',
          nudge: "The envelope always has data and error keys; on success error is null.",
          hint: 'One object literal; the generic keeps the payload typed.',
          why: 'The success twin of errorBody: `{ data, error: null }` and `{ data: null, error: {...} }` give clients one unconditional shape to destructure. The literal type `error: null` (not `string | null`) tells TypeScript consumers that checking `error` truly discriminates the two envelopes.',
        },
        {
          slug: 'build-patch',
          fn: 'buildPatch',
          desc: "sanitizes a PATCH request body: keep only the keys listed in `allowed` that are actually present on the input (own properties), dropping everything else — `buildPatch({ name: 'Ada', role: 'admin' }, ['name', 'email'])` → `{ name: 'Ada' }`. Signature: `buildPatch(input: Record<string, unknown>, allowed: string[]): Record<string, unknown>`",
          cases: [
            { args: [{ name: 'Ada', role: 'admin' }, ['name', 'email']], expect: { name: 'Ada' } },
            { args: [{}, ['name']], expect: {} },
            { args: [{ a: 1, b: 2 }, []], expect: {} },
            { args: [{ email: null }, ['email']], expect: { email: null } },
          ],
          starter: 'export function buildPatch(input: Record<string, unknown>, allowed: string[]): Record<string, unknown> {\n  // your code here\n}\n',
          sol: code`
            export function buildPatch(input: Record<string, unknown>, allowed: string[]): Record<string, unknown> {
              const out: Record<string, unknown> = {};
              for (const key of allowed) {
                if (Object.hasOwn(input, key)) {
                  out[key] = input[key];
                }
              }
              return out;
            }
          `,
          nudge: "Walk the allowed list and copy only the keys the body really has.",
          hint: 'It is pick, reframed: iterate the ALLOWLIST, copy only what exists.',
          why: 'This is `pick` wearing a security hat: an allowlist over a request body is what stops a client from PATCHing `role: "admin"` onto their own account (a mass-assignment vulnerability — the Rails world learned it the hard way). The `email: null` case matters: null is a legitimate "clear this field" patch and must survive, which is why the check is hasOwn, not truthiness.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          language: 'ts',
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'deep-keys-to-camel-challenge',
      title: 'Challenge: deepKeysToCamel',
      language: 'ts',
      prompt:
        'Export `deepKeysToCamel(value: unknown): unknown` — the recursive version of keysToCamel. Rules: plain objects get their keys converted from snake_case AND their values converted recursively; arrays are mapped element-by-element (recursively); everything else (strings, numbers, booleans, null) passes through unchanged. Example: `{ user_id: 1, past_orders: [{ order_id: 9 }] }` → `{ userId: 1, pastOrders: [{ orderId: 9 }] }`.',
      difficulty: 3,
      starter: code`
        export function deepKeysToCamel(value: unknown): unknown {
          // three cases: array → recurse per element, object → convert keys + recurse values, else → return as-is
        }
      `,
      solution: code`
        function snakeToCamel(s: string): string {
          return s.replace(/_([a-z])/g, (_match, ch) => ch.toUpperCase());
        }

        export function deepKeysToCamel(value: unknown): unknown {
          if (Array.isArray(value)) {
            return value.map((item) => deepKeysToCamel(item));
          }
          if (typeof value === 'object' && value !== null) {
            const rec = value as Record<string, unknown>;
            const out: Record<string, unknown> = {};
            for (const key of Object.keys(rec)) {
              out[snakeToCamel(key)] = deepKeysToCamel(rec[key]);
            }
            return out;
          }
          return value;
        }
      `,
      tests: [
        { name: 'flat object', code: "assert.equal(typeof mod.deepKeysToCamel, 'function', 'export deepKeysToCamel'); assert.deepStrictEqual(mod.deepKeysToCamel({ user_id: 1 }), { userId: 1 });" },
        { name: 'nested objects convert all the way down', code: "assert.deepStrictEqual(mod.deepKeysToCamel({ user_info: { home_address: { zip_code: '90210' } } }), { userInfo: { homeAddress: { zipCode: '90210' } } });" },
        { name: 'arrays of objects', code: "assert.deepStrictEqual(mod.deepKeysToCamel({ past_orders: [{ order_id: 9 }, { order_id: 10 }] }), { pastOrders: [{ orderId: 9 }, { orderId: 10 }] });" },
        { name: 'top-level array', code: "assert.deepStrictEqual(mod.deepKeysToCamel([{ a_b: 1 }]), [{ aB: 1 }]);" },
        { name: 'primitives and null pass through', code: "assert.equal(mod.deepKeysToCamel('still_snake'), 'still_snake'); assert.equal(mod.deepKeysToCamel(42), 42); assert.equal(mod.deepKeysToCamel(null), null);" },
        { name: 'does not mutate the input', code: "const src = { a_b: { c_d: 1 } }; mod.deepKeysToCamel(src); assert.deepStrictEqual(src, { a_b: { c_d: 1 } });" },
      ],
      hints: [
        'Order of checks matters: arrays ARE objects, so test Array.isArray first.',
        'The object branch does two jobs per key: convert the key, recurse on the value.',
        'The base case is "anything else": return it untouched — that includes null (which typeof calls object!).',
      ],
      explanation:
        'Recursive structure transformation has exactly three cases, and their ORDER is the exercise: arrays before objects (arrays pass the typeof-object test), null excluded from the object branch (the eternal `typeof null` trap), primitives as the base case. String values are deliberately untouched — only *keys* convert, which the `"still_snake"` test pins. This function, pointed at every API response, is how whole SDKs normalize third-party payloads in one place.',
    }),
  ]
);

export default module_('modeling', 'Modeling Data', [
  discriminatedUnionsLesson,
  typeSafeStateLesson,
  runtimeValidationLesson,
  apiTypesLesson,
]);
