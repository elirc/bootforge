import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, FAKE } from './_api.mjs';

const M = 'mapping-environments';

// ---------- Lesson 9: mapping external DTOs ----------

const dtoMapping = lesson('dto-mapping', 'Mapping external DTOs', `
## Do not let their model become your model

A provider's JSON is shaped for **their** product: \`snake_case\` keys, amounts in minor units, Unix timestamps, statuses with names like \`requires_capture\`. If those shapes spread through your codebase, every provider change (or a provider switch) becomes a rewrite.

The fix is a thin **anti-corruption layer**: one mapping function per external type that converts the provider's DTO (data transfer object) into **your** domain object at the edge, and back again when you send data.

\`\`\`js
// provider DTO                                  // your domain object
{ id: 'ch_1', amount: 1250, currency: 'usd',      { id: 'ch_1', amountCents: 1250, currency: 'USD',
  status: 'succeeded', created: 1760000000 }  =>    status: 'paid', createdAt: '2025-10-09T08:53:20.000Z' }
\`\`\`

## Be a tolerant reader

Providers add fields and new enum values without warning, and they consider that backward-compatible. Your mapper should:

- **ignore unknown fields** instead of failing on them;
- map **unknown enum values** to an explicit \`'unknown'\` instead of throwing or guessing;
- **validate the fields you actually use** and fail loudly when one of *those* is missing or the wrong type.

### Worked example: a charge mapper

\`\`\`js
const STATUS = { succeeded: 'paid', pending: 'pending', failed: 'failed' };

function mapCharge(dto) {
  return {
    id: dto.id,
    amountCents: dto.amount,
    currency: dto.currency.toUpperCase(),
    status: STATUS[dto.status] ?? 'unknown',
    createdAt: new Date(dto.created * 1000).toISOString(),
  };
}
\`\`\`

Each line converts one thing: the amount stays in integer minor units (never floats), the currency is normalized to uppercase ISO codes, the status goes through a lookup table with an explicit fallback, and the Unix **seconds** become an ISO string. Nothing else from the DTO leaks out.

### Common mistakes

- Using \`dto.amount || null\`, which turns a valid \`0\` into \`null\`.
- Throwing on an unknown status, so a provider's new enum value breaks your checkout.
- Treating Unix seconds as milliseconds (your dates land in January 1970).
- Parsing decimal money strings with \`parseFloat\` and multiplying by 100.
`, [
  quiz({
    slug: 'quiz-anti-corruption',
    prompt: 'Why map a provider\'s DTO into your own domain object at the edge instead of passing the provider\'s JSON around?',
    options: [
      'Provider changes and provider switches then touch one mapper instead of the whole codebase',
      'Mapped objects use less memory',
      'Providers forbid storing their JSON',
      'JSON from providers cannot be serialized again',
    ],
    answer: 0,
    hints: ['Think about what happens when the provider renames a field.'],
    explanation: 'The mapper is the only code that knows the provider\'s shapes. When they rename `state` to `status` or change units, you fix one function and your tests for it, and the rest of the app is untouched.',
  }),
  flashcard({
    slug: 'card-tolerant-reader',
    front: 'What does it mean for an API client to be a "tolerant reader"?',
    back: 'It ignores fields it does not use, maps unknown enum values to an explicit fallback such as `"unknown"`, and validates only the fields it depends on.',
    explanation: 'Providers add fields and enum values as "non-breaking" changes. A tolerant reader keeps working when they do.',
  }),
  outputEx({
    slug: 'output-unknown-enum',
    title: 'A new status appears',
    code: code`
      const STATUS = { succeeded: 'paid', pending: 'pending', failed: 'failed' };
      const strict = (s) => { if (!(s in STATUS)) throw new Error('bad status ' + s); return STATUS[s]; };
      const tolerant = (s) => STATUS[s] ?? 'unknown';
      for (const s of ['succeeded', 'requires_action']) {
        console.log(tolerant(s));
        try { console.log(strict(s)); } catch (e) { console.log('crash:', e.message); }
      }`,
    hints: ['`requires_action` is not in the table.'],
    explanation: 'Both mappers handle `succeeded`. For the new `requires_action` value, the tolerant mapper returns `unknown`, which your app can show as "processing", while the strict one throws and would break the page.',
  }),
  stepsEx({
    slug: 'worked-map-customer',
    title: 'Mapping a customer DTO',
    prompt: 'The provider returns `{ "id": "cus_9", "email": "ANA@X.COM", "created": 1760000000, "address": { "postal_code": "02139" }, "tax_exempt": "none", "preferred_locales": [] }`. Your domain wants `{ id, email, createdAt, postalCode }`.',
    steps: [
      { text: 'Start with the fields you need and ignore the rest (`tax_exempt`, `preferred_locales`). The tolerant reader does not care that they exist.',
        question: 'How should `email` be stored?', options: ['Lowercased: `ana@x.com`', 'As sent: `ANA@X.COM`', 'Dropped'], answer: 0 },
      { text: 'Normalize at the edge: `dto.email.toLowerCase()`, so lookups by email work everywhere else. Next, `created`.',
        question: 'Which expression converts `created` correctly?', options: ['`new Date(dto.created * 1000).toISOString()`', '`new Date(dto.created).toISOString().slice(0, 19)`', '`String(dto.created)`'], answer: 0 },
      { text: '`created` is Unix **seconds**, and `Date` expects milliseconds, so multiply by 1000. The address is nested, and the provider omits it for some customers.',
        question: 'Which expression reads the postal code safely?', options: ['`dto.address?.postal_code ?? null`', '`dto.address.postal_code`', '`dto.postal_code`'], answer: 0 },
      { text: 'Final mapper:\n\n```js\nconst mapCustomer = (dto) => ({\n  id: dto.id,\n  email: dto.email.toLowerCase(),\n  createdAt: new Date(dto.created * 1000).toISOString(),\n  postalCode: dto.address?.postal_code ?? null,\n});\n```\n\nFour fields out, every conversion explicit, and missing optional data becomes `null` instead of a crash.' },
    ],
    hints: ['Convert units and casing once, at the boundary.'],
    explanation: 'A mapper is a list of small, explicit conversions. Optional chaining handles sometimes-missing nested objects, and `?? null` gives your domain a consistent "absent" value.',
  }),
  fnEx({
    slug: 'snake-to-camel',
    title: 'Deep snake_case to camelCase',
    prompt: 'Export `camelizeKeys(value)`. Return a copy where every object key is converted from `snake_case` to `camelCase` (`address_line_1` → `addressLine1`), recursing into nested objects and arrays. Leave non-object values (strings, numbers, `null`) unchanged.',
    fn: 'camelizeKeys',
    cases: [
      { args: [{ customer_id: 'cus_1', amount_due: 500 }], expect: { customerId: 'cus_1', amountDue: 500 } },
      { args: [{ billing_address: { address_line_1: 'Main St 1', postal_code: '02139' }, tax_ids: [{ tax_type: 'vat', value_text: 'snake_case stays' }] }], expect: { billingAddress: { addressLine1: 'Main St 1', postalCode: '02139' }, taxIds: [{ taxType: 'vat', valueText: 'snake_case stays' }] } },
      { args: [[{ a_b: null }, 'x_y', 3]], expect: [{ aB: null }, 'x_y', 3] },
      { args: [null], expect: null },
    ],
    starter: S('camelizeKeys(value)'),
    solution: code`
      const camel = (key) => key.split('_').map((part, i) => (i === 0 ? part : part.charAt(0).toUpperCase() + part.slice(1))).join('');

      export function camelizeKeys(value) {
        if (Array.isArray(value)) return value.map(camelizeKeys);
        if (value === null || typeof value !== 'object') return value;
        const out = {};
        for (const [key, v] of Object.entries(value)) out[camel(key)] = camelizeKeys(v);
        return out;
      }
    `,
    hints: ['Handle arrays first, then plain objects, then everything else.', 'Split the key on `_` and capitalize every part after the first.'],
    explanation: 'Recursion handles any depth with three cases. Note that only **keys** change: the string `"x_y"` and the value `"snake_case stays"` are data and must not be rewritten. A generic camelizer is handy, but explicit mappers are still better for fields you depend on.',
    skills: ['data-transformation', 'recursion'],
  }),
  fnEx({
    slug: 'map-charge',
    title: 'Map a charge DTO',
    prompt:
      "Export `mapCharge(dto)` returning `{ id, amountCents, currency, status, createdAt, customerId, orderId }`:\n\n" +
      "- `amountCents` is `dto.amount` (already minor units); `currency` is uppercased.\n" +
      "- `status`: `succeeded` → `'paid'`, `pending` → `'pending'`, `failed` → `'failed'`, anything else → `'unknown'`.\n" +
      "- `createdAt` is `dto.created` (Unix seconds) as an ISO string.\n" +
      "- `customerId` is `dto.customer ?? null`; `orderId` is `dto.metadata?.order_id ?? null`.\n\nIgnore all other fields.",
    fn: 'mapCharge',
    cases: [
      { args: [{ id: 'ch_1', object: 'charge', amount: 1250, currency: 'usd', status: 'succeeded', created: 1760000000, customer: 'cus_1', metadata: { order_id: 'ord_7' }, livemode: false }], expect: { id: 'ch_1', amountCents: 1250, currency: 'USD', status: 'paid', createdAt: new Date(1760000000 * 1000).toISOString(), customerId: 'cus_1', orderId: 'ord_7' } },
      { args: [{ id: 'ch_2', amount: 0, currency: 'eur', status: 'requires_action', created: 0 }], expect: { id: 'ch_2', amountCents: 0, currency: 'EUR', status: 'unknown', createdAt: '1970-01-01T00:00:00.000Z', customerId: null, orderId: null } },
      { args: [{ id: 'ch_3', amount: 99, currency: 'jpy', status: 'failed', created: 1700000000, customer: null, metadata: {} }], expect: { id: 'ch_3', amountCents: 99, currency: 'JPY', status: 'failed', createdAt: new Date(1700000000 * 1000).toISOString(), customerId: null, orderId: null } },
    ],
    starter: S('mapCharge(dto)'),
    solution: code`
      const STATUS = { succeeded: 'paid', pending: 'pending', failed: 'failed' };

      export function mapCharge(dto) {
        return {
          id: dto.id,
          amountCents: dto.amount,
          currency: dto.currency.toUpperCase(),
          status: Object.hasOwn(STATUS, dto.status) ? STATUS[dto.status] : 'unknown',
          createdAt: new Date(dto.created * 1000).toISOString(),
          customerId: dto.customer ?? null,
          orderId: dto.metadata?.order_id ?? null,
        };
      }
    `,
    hints: ['Use a lookup table with a fallback for the status.', 'Multiply seconds by 1000 before creating the Date.'],
    explanation: 'The second case is the tolerant-reader test: `amount: 0` stays `0` (no `||`), the unknown status maps to `unknown`, and the missing customer and metadata become `null`. Using `Object.hasOwn` avoids surprises from status names like `constructor`.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'to-minor-units',
    title: 'Decimal strings to minor units',
    prompt: "Some providers send money as decimal strings (`\"12.30\"`). Export `toMinorUnits(amount, currency)` that converts without floating-point math. Minor-unit exponents: `JPY` 0, `KWD` 3, every other currency 2 (match currency case-insensitively). Accept an optional leading `-`, digits, and an optional `.` with 1 to exponent digits. Pad the fraction to the exponent and return an integer. Return `null` for anything else, including too many decimals.",
    fn: 'toMinorUnits',
    cases: [
      [['12.30', 'USD'], 1230], [['12.3', 'usd'], 1230], [['0.07', 'EUR'], 7], [['1500', 'JPY'], 1500], [['15.5', 'JPY'], null],
      [['1.234', 'KWD'], 1234], [['-4.5', 'USD'], -450], [['19.999', 'USD'], null], [['abc', 'USD'], null], [['1.', 'USD'], null],
    ].map(([args, expect]) => ({ args, expect })),
    starter: S('toMinorUnits(amount, currency)'),
    solution: code`
      const EXPONENT = { JPY: 0, KWD: 3 };

      export function toMinorUnits(amount, currency) {
        const exp = EXPONENT[currency.toUpperCase()] ?? 2;
        const match = /^(-?)([0-9]+)(?:[.]([0-9]+))?$/.exec(amount);
        if (!match) return null;
        const [, sign, whole, fraction = ''] = match;
        if (fraction.length > exp) return null;
        const minor = Number(whole + fraction.padEnd(exp, '0'));
        return sign === '-' ? -minor : minor;
      }
    `,
    hints: ['A regular expression can capture the sign, the whole part, and the fraction separately.', 'Concatenate the digit strings, then convert once with `Number`.'],
    explanation: '`parseFloat("19.99") * 100` is `1998.9999999999998`, so float conversion can lose a cent. Working on the digit strings avoids that entirely. Rejecting extra decimals (`19.999` dollars) surfaces a provider or input bug instead of silently rounding money.',
    skills: ['data-transformation', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-mapper',
    title: 'Assemble a subscription mapper',
    prompt: 'Arrange the lines into `mapSubscription(dto)`, which returns `{ id, plan, status, renewsAt }` and maps unknown statuses to `"unknown"`.',
    lines: [
      "const STATUS = { active: 'active', trialing: 'trial', past_due: 'overdue', canceled: 'canceled' };",
      'function mapSubscription(dto) {',
      "  if (!dto || typeof dto.id !== 'string') throw new Error('invalid subscription');",
      '  const periodEndMs = dto.current_period_end * 1000;',
      '  const renewsAt = new Date(periodEndMs).toISOString();',
      "  return { id: dto.id, plan: dto.items.data[0].price.lookup_key, status: STATUS[dto.status] ?? 'unknown', renewsAt };",
      '}',
    ],
    distractors: ['  const periodEndMs = dto.current_period_end;'],
    hints: ['Guard first, then build each value from the one before it.', 'What unit is a Unix timestamp from a provider usually in?'],
    explanation: 'The table is declared once at module level. The mapper rejects garbage first, converts the period end from seconds to milliseconds, builds the ISO date from it, and returns the domain object. The distractor treats Unix seconds as milliseconds, which would make every subscription "renew" in January 1970.',
    skills: ['data-transformation'],
  }),
  spotEx({
    slug: 'spot-zero-amount',
    title: 'Free orders break the dashboard',
    prompt: 'Orders paid entirely with a coupon show "amount missing" in the dashboard. The provider sends `amount: 0` for them. Click the buggy line.',
    code: code`
      function mapInvoice(dto) {
        return {
          id: dto.id,
          amountCents: dto.amount || null,
          currency: dto.currency.toUpperCase(),
          paid: dto.status === 'paid',
        };
      }`,
    bugLines: [4],
    hints: ['Which values does `||` treat as missing?'],
    explanation: 'Line 4 uses `||`, which replaces every falsy value, including a valid `0`, with `null`. Use `dto.amount ?? null` so only a truly missing amount becomes `null`.',
    skills: ['debugging', 'data-transformation'],
  }),
  fnEx({
    slug: 'validate-dto',
    title: 'Validate only what you use',
    prompt: "Export `validateDto(obj, schema)`. `schema` maps field names to `'string'`, `'number'`, or `'boolean'`, optionally ending in `?` for optional fields. Check fields in schema order and return a list of errors: `'missing <field>'` when a required field is `undefined` or `null`; `'<field> should be <type>'` when a present value has the wrong `typeof`. Optional fields may be `undefined` or `null`. Ignore fields not in the schema.",
    fn: 'validateDto',
    cases: [
      { args: [{ id: 'ch_1', amount: 100, livemode: false, extra: { a: 1 } }, { id: 'string', amount: 'number', livemode: 'boolean' }], expect: [] },
      { args: [{ id: 'ch_1', amount: '100' }, { id: 'string', amount: 'number', livemode: 'boolean' }], expect: ['amount should be number', 'missing livemode'] },
      { args: [{ id: null, description: null }, { id: 'string', description: 'string?' }], expect: ['missing id'] },
      { args: [{ id: 'x', description: 5 }, { id: 'string', description: 'string?' }], expect: ['description should be string'] },
    ],
    starter: S('validateDto(obj, schema)'),
    solution: code`
      export function validateDto(obj, schema) {
        const errors = [];
        for (const [field, spec] of Object.entries(schema)) {
          const optional = spec.endsWith('?');
          const type = optional ? spec.slice(0, -1) : spec;
          const value = obj[field];
          if (value === undefined || value === null) {
            if (!optional) errors.push('missing ' + field);
            continue;
          }
          if (typeof value !== type) errors.push(field + ' should be ' + type);
        }
        return errors;
      }
    `,
    hints: ['Loop over the schema, not over the object.', 'Strip the `?` to get the type name.'],
    explanation: 'Looping over the schema means extra provider fields are ignored automatically, which is the tolerant-reader rule. Returning every error at once (instead of throwing on the first) makes a broken provider response much faster to diagnose from a single log line.',
    skills: ['crud-validation', 'type-narrowing'],
  }),
  matchEx({
    slug: 'match-mapping-concerns',
    title: 'Mapping decisions',
    prompt: 'Match each provider quirk with the right mapping decision.',
    pairs: [
      ['`created: 1760000000`', 'Multiply by 1000 before new Date()'],
      ['`currency: "usd"`', 'Uppercase to the ISO code USD'],
      ['`status: "requires_action"` (new value)', 'Map to an explicit unknown status'],
      ['`amount: "12.30"` as a string', 'Convert digit strings to integer minor units'],
      ['Undocumented field `risk_score_v2`', 'Ignore it'],
    ],
    hints: ['Each quirk has exactly one sensible conversion.'],
    explanation: 'Each conversion happens once, at the boundary: units, casing, unknown enums, money representation, and unused fields. After the mapper, the rest of your code never sees the provider\'s conventions.',
  }),
  codeEx({
    slug: 'to-provider-patch',
    title: 'Map a domain update back to the provider',
    prompt: "Mapping goes both ways. Export `toProviderPatch(changes)` that converts a domain update object to the provider's update body: convert each top-level key from camelCase to snake_case (`postalCode` → `postal_code`), **drop** keys whose value is `undefined` (not being changed), and **keep** `null` values (they clear the field at the provider).",
    starter: S('toProviderPatch(changes)'),
    solution: code`
      const snake = (key) => key.replace(/[A-Z]/g, (ch) => '_' + ch.toLowerCase());

      export function toProviderPatch(changes) {
        const out = {};
        for (const [key, value] of Object.entries(changes)) {
          if (value === undefined) continue;
          out[snake(key)] = value;
        }
        return out;
      }
    `,
    tests: [
      t('converts keys and keeps nulls', `${has('toProviderPatch')}
        assert.deepStrictEqual(mod.toProviderPatch({ email: 'a@x.com', postalCode: null, preferredLocale: 'en-US' }), { email: 'a@x.com', postal_code: null, preferred_locale: 'en-US' });`),
      t('drops undefined values', `${has('toProviderPatch')}
        const out = mod.toProviderPatch({ name: undefined, taxExempt: false, phoneNumber: undefined });
        assert.deepStrictEqual(out, { tax_exempt: false });
        assert.equal(Object.hasOwn(out, 'name'), false);`),
      t('empty update', `${has('toProviderPatch')}
        assert.deepStrictEqual(mod.toProviderPatch({}), {});
        assert.deepStrictEqual(mod.toProviderPatch({ id: 'cus_1' }), { id: 'cus_1' });`),
    ],
    hints: ['A regex replace with a function can turn each capital letter into `_` plus its lowercase.', '`undefined` and `null` mean different things in a patch.'],
    explanation: 'In a partial update, "not mentioned" and "set to empty" are different requests. Dropping `undefined` and keeping `null` preserves that difference across the boundary. `false` is also kept because it is a real value.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'map-order-versions',
    title: 'Challenge: one mapper, two API versions',
    difficulty: 3,
    prompt:
      "A provider is migrating its order API, and you receive both versions. Export `mapOrder(payload)` returning `{ ok: true, order }` or `{ ok: false, errors }`. The domain order is `{ id, totalCents, currency, status, lines }` with `lines` as `[{ sku, quantity }]` and `status` one of `'open'`, `'completed'`, `'canceled'`, `'unknown'`.\n\n" +
      "- **v1** (`api_version: '2023-01'`): `{ id, total: '12.50', currency: 'usd', state, items: [{ sku, qty }] }`. `total` is a decimal string with up to 2 decimals. `state`: `open` → open, `complete` → completed, `cancelled` → canceled.\n" +
      "- **v2** (`api_version: '2025-06'`): `{ id, amount: { value: 1250, currency: 'USD' }, status, line_items: [{ sku, quantity }] }`. `status`: `open`, `completed`, `canceled` map to themselves.\n" +
      "- Unknown statuses become `'unknown'`. Currency is uppercased.\n" +
      "- Errors, in this order: any other `api_version` → only `['unsupported api_version <v>']`. Otherwise collect `'missing id'` (empty or absent id) and `'invalid total'` (v1 total not a decimal string with at most 2 decimals; v2 value not a non-negative integer).",
    fn: 'mapOrder',
    cases: [
      { args: [{ api_version: '2023-01', id: 'o_1', total: '12.5', currency: 'usd', state: 'complete', items: [{ sku: 'A', qty: 2 }] }], expect: { ok: true, order: { id: 'o_1', totalCents: 1250, currency: 'USD', status: 'completed', lines: [{ sku: 'A', quantity: 2 }] } } },
      { args: [{ api_version: '2025-06', id: 'o_1', amount: { value: 1250, currency: 'usd' }, status: 'completed', line_items: [{ sku: 'A', quantity: 2 }], new_field: true }], expect: { ok: true, order: { id: 'o_1', totalCents: 1250, currency: 'USD', status: 'completed', lines: [{ sku: 'A', quantity: 2 }] } } },
      { args: [{ api_version: '2023-01', id: 'o_2', total: '3', currency: 'eur', state: 'cancelled', items: [] }], expect: { ok: true, order: { id: 'o_2', totalCents: 300, currency: 'EUR', status: 'canceled', lines: [] } } },
      { args: [{ api_version: '2025-06', id: 'o_3', amount: { value: 0, currency: 'GBP' }, status: 'on_hold', line_items: [{ sku: 'B', quantity: 1 }, { sku: 'C', quantity: 4 }] }], expect: { ok: true, order: { id: 'o_3', totalCents: 0, currency: 'GBP', status: 'unknown', lines: [{ sku: 'B', quantity: 1 }, { sku: 'C', quantity: 4 }] } } },
      { args: [{ api_version: '2023-01', id: '', total: '12.505', currency: 'usd', state: 'open', items: [] }], expect: { ok: false, errors: ['missing id', 'invalid total'] } },
      { args: [{ api_version: '2025-06', id: 'o_4', amount: { value: 12.5, currency: 'USD' }, status: 'open', line_items: [] }], expect: { ok: false, errors: ['invalid total'] } },
      { args: [{ api_version: '2024-03', id: 'o_5' }], expect: { ok: false, errors: ['unsupported api_version 2024-03'] } },
    ],
    starter: S('mapOrder(payload)'),
    solution: code`
      const V1_STATUS = { open: 'open', complete: 'completed', cancelled: 'canceled' };
      const V2_STATUS = { open: 'open', completed: 'completed', canceled: 'canceled' };

      function v1Cents(total) {
        const m = /^([0-9]+)(?:[.]([0-9]{1,2}))?$/.exec(typeof total === 'string' ? total : '');
        if (!m) return null;
        return Number(m[1] + (m[2] ?? '').padEnd(2, '0'));
      }

      export function mapOrder(p) {
        let totalCents;
        let currency;
        let status;
        let lines;
        if (p.api_version === '2023-01') {
          totalCents = v1Cents(p.total);
          currency = p.currency;
          status = Object.hasOwn(V1_STATUS, p.state) ? V1_STATUS[p.state] : 'unknown';
          lines = (p.items ?? []).map((i) => ({ sku: i.sku, quantity: i.qty }));
        } else if (p.api_version === '2025-06') {
          const v = p.amount?.value;
          totalCents = Number.isInteger(v) && v >= 0 ? v : null;
          currency = p.amount?.currency;
          status = Object.hasOwn(V2_STATUS, p.status) ? V2_STATUS[p.status] : 'unknown';
          lines = (p.line_items ?? []).map((i) => ({ sku: i.sku, quantity: i.quantity }));
        } else {
          return { ok: false, errors: ['unsupported api_version ' + p.api_version] };
        }
        const errors = [];
        if (!p.id) errors.push('missing id');
        if (totalCents === null) errors.push('invalid total');
        if (errors.length) return { ok: false, errors };
        return { ok: true, order: { id: p.id, totalCents, currency: String(currency).toUpperCase(), status, lines } };
      }
    `,
    hints: ['Branch on `api_version` first and normalize each version into the same local variables.', 'Validate after normalizing, so the error checks are written once.', 'Convert the v1 decimal string with string operations, not floats.'],
    explanation: 'Each version gets its own small translation into common variables, and validation and output construction happen once. When the provider finally retires v1, you delete one branch. Rejecting unknown versions loudly is safer than guessing, because a silent mis-mapping of money is far worse than an alert.',
    skills: ['data-transformation', 'crud-validation'],
  }),
  fnEx({
    slug: 'map-event-type',
    title: 'Translate provider events into domain events',
    reviewOf: ref(M, 'dto-mapping', 'map-order-versions'),
    prompt:
      "Your billing code listens for your own events, not the provider's. Export `toDomainEvent(event)` where `event` is `{ id, type, created, data: { object: { id } } }`. Use this table:\n\n" +
      "`charge.succeeded` → `PaymentSucceeded`, `charge.failed` → `PaymentFailed`, `charge.refunded` → `PaymentRefunded`, `customer.subscription.deleted` → `SubscriptionEnded`.\n\n" +
      "Return `{ name, sourceEventId: event.id, subjectId: event.data.object.id, occurredAt }` with `occurredAt` the ISO string of `created` (Unix seconds), or `null` for any type not in the table.",
    fn: 'toDomainEvent',
    cases: [
      { args: [{ id: 'evt_1', type: 'charge.succeeded', created: 1760000000, data: { object: { id: 'ch_1', amount: 500 } } }], expect: { name: 'PaymentSucceeded', sourceEventId: 'evt_1', subjectId: 'ch_1', occurredAt: new Date(1760000000000).toISOString() } },
      { args: [{ id: 'evt_2', type: 'customer.subscription.deleted', created: 0, data: { object: { id: 'sub_1' } } }], expect: { name: 'SubscriptionEnded', sourceEventId: 'evt_2', subjectId: 'sub_1', occurredAt: '1970-01-01T00:00:00.000Z' } },
      { args: [{ id: 'evt_3', type: 'charge.dispute.created', created: 1, data: { object: { id: 'dp_1' } } }], expect: null },
      { args: [{ id: 'evt_4', type: 'toString', created: 1, data: { object: { id: 'x' } } }], expect: null },
    ],
    starter: S('toDomainEvent(event)'),
    solution: code`
      const NAMES = {
        'charge.succeeded': 'PaymentSucceeded',
        'charge.failed': 'PaymentFailed',
        'charge.refunded': 'PaymentRefunded',
        'customer.subscription.deleted': 'SubscriptionEnded',
      };

      export function toDomainEvent(event) {
        if (!Object.hasOwn(NAMES, event.type)) return null;
        return {
          name: NAMES[event.type],
          sourceEventId: event.id,
          subjectId: event.data.object.id,
          occurredAt: new Date(event.created * 1000).toISOString(),
        };
      }
    `,
    hints: ['`Object.hasOwn` avoids matching inherited names like `toString`.', "Look the type up in a table object; return `null` unless it is an own property, else build the result with `new Date(event.created * 1000).toISOString()`."],
    explanation: 'Translating events at the edge means your domain code subscribes to `PaymentSucceeded` whatever the provider calls it. Keeping `sourceEventId` lets you trace a domain event back to the delivery and dedupe on it. Unknown types return `null`, the tolerant-reader rule for events.',
    skills: ['data-transformation', 'event-driven'],
  }),
]);

// ---------- Lesson 10: sandbox, production, and contract tests ----------

const sandboxProduction = lesson('sandbox-production', 'Sandbox, production and contract tests', `
## Two worlds that must never mix

Most providers give you a **sandbox** (test mode) and **production** (live mode), often with different base URLs and always with different keys. Many encode the mode in the key prefix: \`sk_test_...\` versus \`sk_live_...\`. Webhook secrets differ per environment too.

The failures are expensive in both directions:

- A **live key in development** means a test run charges real cards or emails real customers.
- A **test key in production** means checkouts "succeed" without collecting money.

So make the configuration loader **refuse** dangerous combinations at startup, instead of discovering them in an incident review. Fail fast, with one error that lists everything wrong.

## Testing without the real provider

Unit tests use fakes (as this whole course has). Two more tools help you trust those fakes:

- **Recorded fixtures** (sometimes called cassettes): real responses captured once from the sandbox and replayed in tests, failing loudly when your code makes a request that was not recorded.
- **Contract checks**: compare a fresh sandbox response with your stored fixture and report fields that were added, removed, or changed type, so you notice provider drift before production does.

### Worked example: guarding the config

\`\`\`js
function loadConfig(env) {
  const errors = [];
  const appEnv = env.APP_ENV ?? 'development';
  const key = env.PAY_API_KEY ?? '';
  if (!key) errors.push('PAY_API_KEY is required');
  const live = key.startsWith('sk_live_');
  if (appEnv === 'production' && !live) errors.push('production requires a live key');
  if (appEnv !== 'production' && live) errors.push('live key outside production');
  if (errors.length) throw new Error('invalid config: ' + errors.join('; '));
  return Object.freeze({ appEnv, key, baseUrl: live ? 'https://api.pay.example' : 'https://sandbox.pay.example' });
}
\`\`\`

The loader reads a plain \`env\` object (so tests pass a literal instead of touching \`process.env\`), collects **every** problem before throwing, derives the base URL from the key's mode so the two cannot disagree, and freezes the result so nothing changes it at runtime.

### Common mistakes

- Defaulting the base URL to production when a variable is missing.
- Sharing one webhook secret across environments.
- Checking config lazily on the first payment instead of at startup.
- Tests that silently fall through to the real network when a fake has no matching response.
`, [
  quiz({
    slug: 'quiz-sandbox-key-prod',
    prompt: 'A deploy accidentally ships with `PAY_API_KEY=sk_test_...` in production. What is the best outcome you can design for?',
    options: [
      'The app refuses to start, with an error naming the bad key mode',
      'Checkouts keep working in test mode until someone notices',
      'The first payment fails with a provider error',
      'The app silently switches to the sandbox URL',
    ],
    answer: 0,
    hints: ['When is the cheapest moment to discover a config mistake?'],
    explanation: 'Failing at startup stops the deploy before a single customer is affected. Every other option lets "successful" test-mode checkouts collect no money, or fails in front of a customer.',
  }),
  flashcard({
    slug: 'card-test-mode',
    front: 'How can your app tell a sandbox key from a production key, and why check it?',
    back: 'Many providers prefix keys by mode (`sk_test_` vs `sk_live_`). Checking the prefix against the app environment at startup stops live charges from dev machines and fake charges in production.',
    explanation: 'The key prefix is a cheap, reliable signal. Checking it turns a silent, costly mistake into a startup error.',
  }),
  stepsEx({
    slug: 'worked-config-load',
    title: 'Loading provider config safely',
    prompt: 'Your loader receives `{ APP_ENV: "staging", PAY_API_KEY: "sk_live_abc" }`. Walk through what it should do.',
    steps: [
      { text: 'Read `APP_ENV` (staging) and the key. The key starts with `sk_live_`, so its mode is **live**.',
        question: 'Is a live key acceptable in staging?', options: ['No, live keys are only for production', 'Yes, staging is close enough to production', 'Only on weekends'], answer: 0 },
      { text: 'Staging should use the sandbox: it runs test data and automated tests. Record the error `live key outside production`. Next, the webhook secret is missing.',
        question: 'Should the loader throw now, on the first error?', options: ['No, collect all errors and throw once', 'Yes, stop at the first error'], answer: 0 },
      { text: 'Collecting every error means one failed deploy shows every problem, instead of one per redeploy. Add `PAY_WEBHOOK_SECRET is required`.',
        question: 'What does the loader do at the end?', options: ['Throws `invalid config: live key outside production; PAY_WEBHOOK_SECRET is required`', 'Returns a config with the sandbox URL, so the app starts and can still serve pages to users', 'Logs a warning and continues'], answer: 0 },
      { text: 'It throws one error listing both problems, and the process exits before serving traffic. With valid input it would return a **frozen** config whose base URL is derived from the key\'s mode, so the URL and key can never disagree.' },
    ],
    hints: ['A config loader is a validator that runs once, at startup.'],
    explanation: 'Mode checks, required variables, and derived values all live in one function that runs before the app accepts requests. Collecting errors keeps fix-and-redeploy cycles short.',
  }),
  fnEx({
    slug: 'key-mode',
    title: 'Detect the key mode',
    prompt: "Export `keyMode(key)`. Return `'test'` if the key starts with `sk_test_`, `pk_test_`, or `rk_test_`; `'live'` if it starts with `sk_live_`, `pk_live_`, or `rk_live_`; otherwise `'unknown'` (including for empty or missing keys).",
    fn: 'keyMode',
    cases: [
      ['sk_test_51abc', 'test'], ['pk_live_xyz', 'live'], ['rk_test_1', 'test'], ['sk_live_', 'live'], ['sk_tests_abc', 'unknown'], ['', 'unknown'], [null, 'unknown'], ['SK_LIVE_abc', 'unknown'],
    ].map(([k, e]) => ({ args: [k], expect: e })),
    starter: S('keyMode(key)'),
    solution: code`
      const PREFIXES = ['sk', 'pk', 'rk'];

      export function keyMode(key) {
        if (typeof key !== 'string') return 'unknown';
        for (const p of PREFIXES) {
          if (key.startsWith(p + '_test_')) return 'test';
          if (key.startsWith(p + '_live_')) return 'live';
        }
        return 'unknown';
      }
    `,
    hints: ['Check the full prefix including the trailing underscore.', "Check `typeof key === 'string'` first, then `['sk_test_', 'pk_test_', 'rk_test_'].some((p) => key.startsWith(p))`, and the same for the live prefixes."],
    explanation: 'Matching the full prefix with its trailing underscore avoids false positives like `sk_tests_`. Returning `unknown` instead of guessing lets the config loader treat unrecognized keys as an error.',
    skills: ['deployment'],
  }),
  codeEx({
    slug: 'load-provider-config',
    title: 'A config loader that refuses bad combinations',
    prompt:
      "Export `loadProviderConfig(env)` reading a plain object of strings.\n\n" +
      "- `APP_ENV` defaults to `'development'` and must be one of `development`, `test`, `staging`, `production` (error: `'APP_ENV must be one of development, test, staging, production'`).\n" +
      "- `PAY_API_KEY` and `PAY_WEBHOOK_SECRET` are required (errors: `'PAY_API_KEY is required'`, `'PAY_WEBHOOK_SECRET is required'`).\n" +
      "- If the key is present, its mode (`sk_test_` → test, `sk_live_` → live, else unknown) must be known (`'PAY_API_KEY has an unknown mode'`). In production it must be live (`'production requires a live key'`). Outside production it must be test, unless `ALLOW_LIVE_KEYS === 'true'` (`'live key outside production'`).\n" +
      "- Collect all errors in the order above and throw `new Error('invalid config: ' + errors.join('; '))`.\n" +
      "- Otherwise return a frozen `{ appEnv, mode, apiKey, webhookSecret, baseUrl }` where `baseUrl` is `PAY_BASE_URL` if set, else `https://api.pay.example` for live and `https://sandbox.pay.example` for test.",
    starter: S('loadProviderConfig(env)'),
    solution: code`
      const ENVS = ['development', 'test', 'staging', 'production'];

      export function loadProviderConfig(env) {
        const errors = [];
        const appEnv = env.APP_ENV ?? 'development';
        if (!ENVS.includes(appEnv)) errors.push('APP_ENV must be one of development, test, staging, production');
        const apiKey = env.PAY_API_KEY;
        const webhookSecret = env.PAY_WEBHOOK_SECRET;
        if (!apiKey) errors.push('PAY_API_KEY is required');
        if (!webhookSecret) errors.push('PAY_WEBHOOK_SECRET is required');
        let mode = 'unknown';
        if (apiKey) {
          mode = apiKey.startsWith('sk_test_') ? 'test' : apiKey.startsWith('sk_live_') ? 'live' : 'unknown';
          if (mode === 'unknown') errors.push('PAY_API_KEY has an unknown mode');
          else if (appEnv === 'production' && mode !== 'live') errors.push('production requires a live key');
          else if (appEnv !== 'production' && mode === 'live' && env.ALLOW_LIVE_KEYS !== 'true') errors.push('live key outside production');
        }
        if (errors.length) throw new Error('invalid config: ' + errors.join('; '));
        const baseUrl = env.PAY_BASE_URL || (mode === 'live' ? 'https://api.pay.example' : 'https://sandbox.pay.example');
        return Object.freeze({ appEnv, mode, apiKey, webhookSecret, baseUrl });
      }
    `,
    tests: [
      t('valid development and production configs', `${has('loadProviderConfig')}
        const dev = mod.loadProviderConfig({ PAY_API_KEY: 'sk_test_1', PAY_WEBHOOK_SECRET: 'whsec_d' });
        assert.deepStrictEqual({ ...dev }, { appEnv: 'development', mode: 'test', apiKey: 'sk_test_1', webhookSecret: 'whsec_d', baseUrl: 'https://sandbox.pay.example' });
        assert.ok(Object.isFrozen(dev));
        const prod = mod.loadProviderConfig({ APP_ENV: 'production', PAY_API_KEY: 'sk_live_9', PAY_WEBHOOK_SECRET: 'whsec_p' });
        assert.equal(prod.baseUrl, 'https://api.pay.example');
        assert.equal(prod.mode, 'live');
        const local = mod.loadProviderConfig({ APP_ENV: 'test', PAY_API_KEY: 'sk_test_1', PAY_WEBHOOK_SECRET: 'w', PAY_BASE_URL: 'http://localhost:4010' });
        assert.equal(local.baseUrl, 'http://localhost:4010');`),
      t('refuses mode mismatches', `${has('loadProviderConfig')}
        assert.throws(() => mod.loadProviderConfig({ APP_ENV: 'production', PAY_API_KEY: 'sk_test_1', PAY_WEBHOOK_SECRET: 'w' }), { message: 'invalid config: production requires a live key' });
        assert.throws(() => mod.loadProviderConfig({ APP_ENV: 'staging', PAY_API_KEY: 'sk_live_1', PAY_WEBHOOK_SECRET: 'w' }), { message: 'invalid config: live key outside production' });
        const ok = mod.loadProviderConfig({ APP_ENV: 'staging', PAY_API_KEY: 'sk_live_1', PAY_WEBHOOK_SECRET: 'w', ALLOW_LIVE_KEYS: 'true' });
        assert.equal(ok.mode, 'live');`),
      t('collects every error', `${has('loadProviderConfig')}
        assert.throws(() => mod.loadProviderConfig({ APP_ENV: 'prod' }), { message: 'invalid config: APP_ENV must be one of development, test, staging, production; PAY_API_KEY is required; PAY_WEBHOOK_SECRET is required' });
        assert.throws(() => mod.loadProviderConfig({ PAY_API_KEY: 'key_123', PAY_WEBHOOK_SECRET: '' }), { message: 'invalid config: PAY_WEBHOOK_SECRET is required; PAY_API_KEY has an unknown mode' });`),
    ],
    hints: ['Push each problem onto an `errors` array and throw once at the end.', 'Derive the base URL from the mode so key and URL always agree.', '`Object.freeze` the returned object.'],
    explanation: 'Taking `env` as a parameter makes the loader trivial to test with literals. Collecting errors means one failed boot shows every problem, and the mode checks make the two expensive mistakes (live keys in dev, test keys in prod) impossible to deploy by accident.',
    skills: ['deployment', 'crud-validation'],
  }),
  fnEx({
    slug: 'check-base-url',
    title: 'Sanity-check a base URL override',
    prompt:
      "Export `checkBaseUrl(url, appEnv)` returning an error string or `null`:\n\n" +
      "- not parseable by `new URL` → `'invalid url'`\n" +
      "- protocol `http:` is only allowed for hosts `localhost` and `127.0.0.1` → otherwise `'https required'`\n" +
      "- in `production`, a hostname containing `sandbox` → `'sandbox url in production'`\n" +
      "- outside production, the hostname `api.pay.example` → `'production url outside production'`",
    fn: 'checkBaseUrl',
    cases: [
      { args: ['https://api.pay.example', 'production'], expect: null },
      { args: ['https://sandbox.pay.example', 'development'], expect: null },
      { args: ['http://localhost:4010', 'test'], expect: null },
      { args: ['http://127.0.0.1:8080/v1', 'development'], expect: null },
      { args: ['not a url', 'development'], expect: 'invalid url' },
      { args: ['http://api.pay.example', 'production'], expect: 'https required' },
      { args: ['https://sandbox.pay.example', 'production'], expect: 'sandbox url in production' },
      { args: ['https://api.pay.example/v1', 'staging'], expect: 'production url outside production' },
    ],
    starter: S('checkBaseUrl(url, appEnv)'),
    solution: code`
      export function checkBaseUrl(url, appEnv) {
        let u;
        try {
          u = new URL(url);
        } catch {
          return 'invalid url';
        }
        const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
        if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return 'https required';
        if (appEnv === 'production' && u.hostname.includes('sandbox')) return 'sandbox url in production';
        if (appEnv !== 'production' && u.hostname === 'api.pay.example') return 'production url outside production';
        return null;
      }
    `,
    hints: ['`new URL` throws on invalid input; catch it.', 'Compare `hostname`, not the whole URL string, so ports and paths do not matter.'],
    explanation: 'Overrides exist for local mock servers, but they are also an easy way to point staging at production. Checking the parsed hostname (not string prefixes) catches those mistakes while still allowing `http://localhost` for local fakes.',
    skills: ['deployment'],
  }),
  parsonsEx({
    slug: 'parsons-config-guard',
    title: 'Guard the key mode',
    prompt: 'Arrange the lines of `assertKeyMatchesEnv(appEnv, key)`, which throws when a live key is used outside production or a test key in production.',
    lines: [
      'function assertKeyMatchesEnv(appEnv, key) {',
      "  const wantLive = appEnv === 'production';",
      "  if (key.startsWith('sk_live_') === wantLive) return;",
      "  throw new Error(wantLive ? 'production requires a live key' : 'live key outside production');",
      '}',
    ],
    distractors: ["  if (key.includes('live') === wantLive) return;"],
    hints: ['A test key could contain the letters "live" somewhere in its random part.'],
    explanation: 'The function works out which mode this environment needs, returns early when the key matches it, and otherwise throws a message for the direction that went wrong. The distractor uses `includes`, so a random test key like `sk_test_olive9` would be treated as live; checking the exact prefix avoids that.',
    skills: ['deployment'],
  }),
  spotEx({
    slug: 'spot-env-fallback',
    title: 'Developers charging real cards',
    prompt: 'A new developer forgot to set `PAY_BASE_URL` locally. Their test checkout created a real charge on a production account (their `.env` had a live key copied from a wiki page). Which line made the mistake possible without any warning? Click it.',
    code: code`
      function paymentsConfig(env) {
        const appEnv = env.APP_ENV ?? 'development';
        const apiKey = env.PAY_API_KEY;
        if (!apiKey) throw new Error('PAY_API_KEY is required');
        const baseUrl = env.PAY_BASE_URL ?? 'https://api.pay.example';
        return { appEnv, apiKey, baseUrl };
      }`,
    bugLines: [5],
    hints: ['What happens when a variable is missing?'],
    explanation: 'Line 5 silently falls back to the **production** URL when the override is missing. Defaults should be the safe choice: derive the URL from the key mode (sandbox for test keys) and refuse a live key outside production.',
    skills: ['debugging', 'deployment'],
  }),
  fnEx({
    slug: 'describe-config',
    title: 'A safe startup log line',
    prompt: "At startup you want to log which provider config is active without leaking secrets. Export `describeConfig(config)` for `{ appEnv, mode, apiKey, webhookSecret, baseUrl }` returning `{ appEnv, mode, baseUrl, apiKey, webhookSecret }` where `apiKey` keeps everything up to and including the second `_` plus `'...'` plus the last 4 characters (`sk_live_abcdef1234` → `sk_live_...1234`), or `'***'` if the key is shorter than 12 characters, and `webhookSecret` is `'set'` or `'missing'`.",
    fn: 'describeConfig',
    cases: [
      { args: [{ appEnv: 'production', mode: 'live', apiKey: 'sk_live_abcdef1234', webhookSecret: 'whsec_x', baseUrl: 'https://api.pay.example' }], expect: { appEnv: 'production', mode: 'live', baseUrl: 'https://api.pay.example', apiKey: 'sk_live_...1234', webhookSecret: 'set' } },
      { args: [{ appEnv: 'development', mode: 'test', apiKey: 'sk_test_51HxYz9876', webhookSecret: '', baseUrl: 'https://sandbox.pay.example' }], expect: { appEnv: 'development', mode: 'test', baseUrl: 'https://sandbox.pay.example', apiKey: 'sk_test_...9876', webhookSecret: 'missing' } },
      { args: [{ appEnv: 'test', mode: 'test', apiKey: 'sk_test_1', webhookSecret: 'w', baseUrl: 'http://localhost:4010' }], expect: { appEnv: 'test', mode: 'test', baseUrl: 'http://localhost:4010', apiKey: '***', webhookSecret: 'set' } },
    ],
    starter: S('describeConfig(config)'),
    solution: code`
      function maskKey(key) {
        if (key.length < 12) return '***';
        const second = key.indexOf('_', key.indexOf('_') + 1);
        return key.slice(0, second + 1) + '...' + key.slice(-4);
      }

      export function describeConfig({ appEnv, mode, apiKey, webhookSecret, baseUrl }) {
        return { appEnv, mode, baseUrl, apiKey: maskKey(apiKey), webhookSecret: webhookSecret ? 'set' : 'missing' };
      }
    `,
    hints: ['Find the second underscore with two `indexOf` calls.', 'A secret only needs to be reported as present or absent.'],
    explanation: 'The prefix shows the mode and the last four characters identify which key is deployed, which is all an operator needs when debugging. Short keys are fully hidden because a prefix plus four characters would reveal most of them.',
    skills: ['deployment', 'tokens'],
  }),
  codeEx({
    slug: 'replay-transport',
    title: 'A recorded-fixture transport',
    format: 'test-writing',
    prompt:
      "Export `createReplayTransport(cassette)`. `cassette` is an array of `{ request: { method, url, body? }, response }` recorded from the sandbox. The returned async transport finds the **first unused** interaction whose method, URL, and body (`undefined` and missing count as equal) match the incoming request, marks it used, and returns a copy of its response. If none matches, throw `new Error('unrecorded request: ' + method + ' ' + url)`. Expose `transport.unused()` returning the requests (`{ method, url }`) that were never played, in cassette order.",
    starter: S('createReplayTransport(cassette)'),
    solution: code`
      export function createReplayTransport(cassette) {
        const used = cassette.map(() => false);
        const transport = async (req) => {
          const i = cassette.findIndex((entry, idx) => !used[idx] && entry.request.method === req.method && entry.request.url === req.url && (entry.request.body ?? undefined) === (req.body ?? undefined));
          if (i === -1) throw new Error('unrecorded request: ' + req.method + ' ' + req.url);
          used[i] = true;
          const r = cassette[i].response;
          return { ...r, headers: { ...r.headers } };
        };
        transport.unused = () => cassette.filter((_, idx) => !used[idx]).map((e) => ({ method: e.request.method, url: e.request.url }));
        return transport;
      }
    `,
    tests: [
      t('plays matching interactions in order', `${has('createReplayTransport')}
        const cassette = [
          { request: { method: 'POST', url: 'https://sandbox.pay.example/v1/charges', body: '{"amount":500}' }, response: { status: 200, headers: { 'content-type': 'application/json' }, body: '{"id":"ch_1"}' } },
          { request: { method: 'GET', url: 'https://sandbox.pay.example/v1/charges/ch_1' }, response: { status: 200, headers: {}, body: '{"id":"ch_1","status":"succeeded"}' } },
          { request: { method: 'GET', url: 'https://sandbox.pay.example/v1/charges/ch_1' }, response: { status: 200, headers: {}, body: '{"id":"ch_1","status":"refunded"}' } },
        ];
        const tr = mod.createReplayTransport(cassette);
        assert.equal((await tr({ method: 'POST', url: 'https://sandbox.pay.example/v1/charges', headers: {}, body: '{"amount":500}' })).body, '{"id":"ch_1"}');
        assert.equal(JSON.parse((await tr({ method: 'GET', url: 'https://sandbox.pay.example/v1/charges/ch_1', headers: {} })).body).status, 'succeeded');
        assert.deepStrictEqual(tr.unused(), [{ method: 'GET', url: 'https://sandbox.pay.example/v1/charges/ch_1' }]);
        assert.equal(JSON.parse((await tr({ method: 'GET', url: 'https://sandbox.pay.example/v1/charges/ch_1', headers: {} })).body).status, 'refunded');
        assert.deepStrictEqual(tr.unused(), []);`),
      t('unrecorded requests fail loudly', `${has('createReplayTransport')}
        const tr = mod.createReplayTransport([{ request: { method: 'POST', url: 'https://x/v1/charges', body: '{"amount":500}' }, response: { status: 200, headers: {}, body: '{}' } }]);
        await assert.rejects(tr({ method: 'POST', url: 'https://x/v1/charges', headers: {}, body: '{"amount":501}' }), { message: 'unrecorded request: POST https://x/v1/charges' });
        await assert.rejects(tr({ method: 'GET', url: 'https://x/v1/charges', headers: {} }), /unrecorded request: GET/);
        await tr({ method: 'POST', url: 'https://x/v1/charges', headers: {}, body: '{"amount":500}' });
        await assert.rejects(tr({ method: 'POST', url: 'https://x/v1/charges', headers: {}, body: '{"amount":500}' }), /unrecorded/, 'each interaction plays once');`),
      t('returns copies', `${has('createReplayTransport')}
        const cassette = [{ request: { method: 'GET', url: 'u' }, response: { status: 200, headers: { a: '1' }, body: '' } }];
        const r = await mod.createReplayTransport(cassette)({ method: 'GET', url: 'u', headers: {} });
        r.headers.a = 'changed';
        assert.equal(cassette[0].response.headers.a, '1');`),
    ],
    hints: ['Track which interactions were used with a parallel array of booleans.', 'Normalize a missing body to `undefined` on both sides before comparing.'],
    explanation: 'Replaying real recorded responses keeps your fakes honest about the provider\'s actual shapes. Throwing on an unrecorded request (instead of falling back to the network) is the key safety property, and `unused()` catches tests that no longer exercise what they claim to.',
    skills: ['testing'],
  }),
  matchEx({
    slug: 'match-environments',
    title: 'Which tool for which job?',
    prompt: 'Match each testing or config tool with what it protects you from.',
    pairs: [
      ['Key-mode check at startup', 'Live charges from a developer laptop'],
      ['Fake transport in unit tests', 'Slow, flaky tests that depend on the network'],
      ['Recorded sandbox fixtures', 'Fakes that drift from real response shapes'],
      ['Contract diff against a fresh sandbox response', 'Unnoticed provider changes to fields you use'],
      ['Separate webhook secret per environment', 'Sandbox deliveries accepted by production'],
    ],
    hints: ['Some tools protect correctness, others protect money.'],
    explanation: 'Each layer covers a different gap: config checks stop expensive mistakes, fakes keep tests fast and deterministic, fixtures and contract diffs keep the fakes truthful, and per-environment secrets keep the two worlds apart.',
  }),
  fnEx({
    slug: 'diff-shapes',
    title: 'Contract drift detector',
    prompt:
      "Export `diffShapes(oldSample, newSample)` comparing two JSON objects by **shape**. Walk both recursively using dotted paths (`customer.address.city`). For arrays, compare the shape of their **first** element under the path `name[]` (an empty array contributes nothing below it). Return `{ added, removed, changed }`, each a sorted array of paths: `added` exist only in the new sample, `removed` only in the old, and `changed` exist in both with a different kind. Kinds are `'null'`, `'array'`, `'object'`, or the `typeof` result. Do not descend below a path whose kind changed.",
    fn: 'diffShapes',
    cases: [
      { args: [{ id: 'ch_1', amount: 100 }, { id: 'ch_2', amount: 250 }], expect: { added: [], removed: [], changed: [] } },
      { args: [{ id: 'ch_1', amount: 100, source: { brand: 'visa' } }, { id: 'ch_1', amount: '100', payment_method: { brand: 'visa' } }], expect: { added: ['payment_method', 'payment_method.brand'], removed: ['source', 'source.brand'], changed: ['amount'] } },
      { args: [{ items: [{ sku: 'A', qty: 1 }], refunded: null }, { items: [{ sku: 'B', quantity: 2 }], refunded: false }], expect: { added: ['items[].quantity'], removed: ['items[].qty'], changed: ['refunded'] } },
      { args: [{ meta: { a: 1 } }, { meta: [1] }], expect: { added: [], removed: [], changed: ['meta'] } },
    ],
    starter: S('diffShapes(oldSample, newSample)'),
    solution: code`
      const kind = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);

      function collect(value, path, out) {
        const k = kind(value);
        if (path) out.set(path, k);
        if (k === 'object') {
          for (const [key, v] of Object.entries(value)) collect(v, path ? path + '.' + key : key, out);
        } else if (k === 'array' && value.length) {
          collect(value[0], path + '[]', out);
        }
      }

      export function diffShapes(oldSample, newSample) {
        const a = new Map();
        const b = new Map();
        collect(oldSample, '', a);
        collect(newSample, '', b);
        const changedRoots = [...a.keys()].filter((p) => b.has(p) && a.get(p) !== b.get(p));
        const under = (p) => changedRoots.some((root) => p.startsWith(root + '.') || p.startsWith(root + '[]'));
        const added = [...b.keys()].filter((p) => !a.has(p) && !under(p)).sort();
        const removed = [...a.keys()].filter((p) => !b.has(p) && !under(p)).sort();
        const changed = changedRoots.filter((p) => !under(p)).sort();
        return { added, removed, changed };
      }
    `,
    hints: ['Flatten each sample into a Map of path to kind, then compare the two Maps.', 'Treat arrays specially: recurse into the first element with a `[]` suffix.', 'Filter out paths that sit below a path whose kind changed.'],
    explanation: 'Flattening shapes into path-to-kind maps turns "what changed in this big JSON?" into simple set differences. Run it in a scheduled job against a fresh sandbox response, and a provider renaming `source` to `payment_method` or turning `amount` into a string shows up as a failing check instead of a production incident.',
    skills: ['testing', 'recursion'],
  }),
  codeEx({
    slug: 'payments-client',
    title: 'Challenge: a production-ready payments client',
    difficulty: 3,
    prompt:
      'Put the course together. Export `createPaymentsClient({ config, transport, newKey })` where `config` is `{ baseUrl, apiKey, mode }` (`mode` is `test` or `live`). Return `{ createCharge(input), getCharge(id) }`, both async.\n\n' +
      "- `createCharge({ amountCents, currency, customerId, orderId })`: if `amountCents` is not a positive integer, throw `new Error('invalid amount')` **without** calling the transport. Otherwise POST to `baseUrl + '/v1/charges'` with headers `authorization: 'Bearer ' + apiKey`, `content-type: 'application/json'`, `idempotency-key: newKey()`, and body `JSON.stringify({ amount, currency: lowercased, customer, metadata: { order_id } })`.\n" +
      "- `getCharge(id)`: GET `baseUrl + '/v1/charges/' + encodeURIComponent(id)` with only the authorization header.\n" +
      "- **2xx**: if the body's `livemode` does not equal `config.mode === 'live'`, throw `new Error('environment mismatch')`. Otherwise return `{ ok: true, charge }` with `charge = { id, amountCents, currency (uppercased), status, customerId, orderId }`; status `succeeded` → `paid`, `pending` → `pending`, `failed` → `failed`, else `unknown`; `customerId` is `customer ?? null`, `orderId` is `metadata?.order_id ?? null`.\n" +
      "- **402**: `{ ok: false, error: { type: 'payment-declined', code } }` with `code` from `error.code` in the body.\n" +
      "- **401/403**: `{ ok: false, error: { type: 'integration-misconfigured' } }`. **429 or 5xx**: `{ ok: false, error: { type: 'provider-unavailable' } }`. **Anything else**: `{ ok: false, error: { type: 'unknown', status } }`.",
    starter: S('createPaymentsClient({ config, transport, newKey })'),
    solution: code`
      const STATUS = { succeeded: 'paid', pending: 'pending', failed: 'failed' };

      export function createPaymentsClient({ config, transport, newKey }) {
        const auth = { authorization: 'Bearer ' + config.apiKey };

        function mapCharge(dto) {
          return {
            id: dto.id,
            amountCents: dto.amount,
            currency: dto.currency.toUpperCase(),
            status: Object.hasOwn(STATUS, dto.status) ? STATUS[dto.status] : 'unknown',
            customerId: dto.customer ?? null,
            orderId: dto.metadata?.order_id ?? null,
          };
        }

        async function send(req) {
          const res = await transport(req);
          let body = null;
          try { body = res.body ? JSON.parse(res.body) : null; } catch { body = null; }
          if (res.status >= 200 && res.status <= 299) {
            if (body.livemode !== (config.mode === 'live')) throw new Error('environment mismatch');
            return { ok: true, charge: mapCharge(body) };
          }
          if (res.status === 402) return { ok: false, error: { type: 'payment-declined', code: body?.error?.code ?? null } };
          if (res.status === 401 || res.status === 403) return { ok: false, error: { type: 'integration-misconfigured' } };
          if (res.status === 429 || res.status >= 500) return { ok: false, error: { type: 'provider-unavailable' } };
          return { ok: false, error: { type: 'unknown', status: res.status } };
        }

        return {
          async createCharge({ amountCents, currency, customerId, orderId }) {
            if (!Number.isInteger(amountCents) || amountCents <= 0) throw new Error('invalid amount');
            return send({
              method: 'POST',
              url: config.baseUrl + '/v1/charges',
              headers: { ...auth, 'content-type': 'application/json', 'idempotency-key': newKey() },
              body: JSON.stringify({ amount: amountCents, currency: currency.toLowerCase(), customer: customerId, metadata: { order_id: orderId } }),
            });
          },
          async getCharge(id) {
            return send({ method: 'GET', url: config.baseUrl + '/v1/charges/' + encodeURIComponent(id), headers: { ...auth } });
          },
        };
      }
    `,
    tests: [
      t('creates a charge and maps the response', `${has('createPaymentsClient')}${FAKE}
        const tr = fakeTransport([res(200, { id: 'ch_1', object: 'charge', amount: 1250, currency: 'usd', status: 'succeeded', customer: 'cus_1', metadata: { order_id: 'ord_7' }, livemode: false, risk: { score: 12 } })]);
        const c = mod.createPaymentsClient({ config: { baseUrl: 'https://sandbox.pay.example', apiKey: 'sk_test_1', mode: 'test' }, transport: tr, newKey: () => 'idem-1' });
        const out = await c.createCharge({ amountCents: 1250, currency: 'USD', customerId: 'cus_1', orderId: 'ord_7' });
        assert.deepStrictEqual(out, { ok: true, charge: { id: 'ch_1', amountCents: 1250, currency: 'USD', status: 'paid', customerId: 'cus_1', orderId: 'ord_7' } });
        assert.deepStrictEqual(tr.calls[0], { method: 'POST', url: 'https://sandbox.pay.example/v1/charges', headers: { authorization: 'Bearer sk_test_1', 'content-type': 'application/json', 'idempotency-key': 'idem-1' }, body: '{"amount":1250,"currency":"usd","customer":"cus_1","metadata":{"order_id":"ord_7"}}' });`),
      t('validates the amount before calling the provider', `${has('createPaymentsClient')}${FAKE}
        const tr = fakeTransport([]);
        const c = mod.createPaymentsClient({ config: { baseUrl: 'https://x', apiKey: 'k', mode: 'test' }, transport: tr, newKey: () => 'k' });
        for (const amountCents of [0, -5, 12.5, '100']) await assert.rejects(c.createCharge({ amountCents, currency: 'USD', customerId: 'c', orderId: 'o' }), /invalid amount/);
        assert.equal(tr.calls.length, 0);`),
      t('maps provider errors to domain errors', `${has('createPaymentsClient')}${FAKE}
        const tr = fakeTransport([res(402, { error: { code: 'card_declined', message: 'Declined' } }), res(401, {}), res(503, {}), res(429, {}), res(404, { error: { code: 'resource_missing' } })]);
        const c = mod.createPaymentsClient({ config: { baseUrl: 'https://x', apiKey: 'k', mode: 'test' }, transport: tr, newKey: () => 'k' });
        const input = { amountCents: 100, currency: 'usd', customerId: 'c', orderId: 'o' };
        assert.deepStrictEqual(await c.createCharge(input), { ok: false, error: { type: 'payment-declined', code: 'card_declined' } });
        assert.deepStrictEqual(await c.createCharge(input), { ok: false, error: { type: 'integration-misconfigured' } });
        assert.deepStrictEqual(await c.createCharge(input), { ok: false, error: { type: 'provider-unavailable' } });
        assert.deepStrictEqual(await c.getCharge('ch_1'), { ok: false, error: { type: 'provider-unavailable' } });
        assert.deepStrictEqual(await c.getCharge('ch_x'), { ok: false, error: { type: 'unknown', status: 404 } });`),
      t('getCharge encodes the id and sends no key', `${has('createPaymentsClient')}${FAKE}
        const tr = fakeTransport([res(200, { id: 'ch/1', amount: 5, currency: 'eur', status: 'requires_action', livemode: true })]);
        const c = mod.createPaymentsClient({ config: { baseUrl: 'https://api.pay.example', apiKey: 'sk_live_1', mode: 'live' }, transport: tr, newKey: () => { throw new Error('no key for GET'); } });
        assert.deepStrictEqual(await c.getCharge('ch/1'), { ok: true, charge: { id: 'ch/1', amountCents: 5, currency: 'EUR', status: 'unknown', customerId: null, orderId: null } });
        assert.deepStrictEqual(tr.calls[0], { method: 'GET', url: 'https://api.pay.example/v1/charges/ch%2F1', headers: { authorization: 'Bearer sk_live_1' } });`),
      t('refuses data from the wrong environment', `${has('createPaymentsClient')}${FAKE}
        const tr = fakeTransport([res(200, { id: 'ch_1', amount: 5, currency: 'usd', status: 'succeeded', livemode: true })]);
        const c = mod.createPaymentsClient({ config: { baseUrl: 'https://sandbox.pay.example', apiKey: 'sk_test_1', mode: 'test' }, transport: tr, newKey: () => 'k' });
        await assert.rejects(c.getCharge('ch_1'), /environment mismatch/);`),
    ],
    hints: ['Share one private `send(request)` that maps every response for both methods.', 'Validate input before building the request, so a bad amount never reaches the provider.', 'Compare `livemode` with `config.mode === "live"` on every success.'],
    explanation: 'This client shows the course in one place: injected transport and key generation for testability, auth headers, idempotency keys on writes, input validation before any network call, a tolerant DTO mapper, provider errors translated into your own error types, and a guard that refuses data from the wrong environment. Every behavior is proven with a fake, with no sandbox account needed.',
    skills: ['error-contracts', 'data-transformation'],
  }),
  codeEx({
    slug: 'fake-provider',
    title: 'Build an in-memory fake provider',
    format: 'test-writing',
    reviewOf: ref(M, 'sandbox-production', 'payments-client'),
    prompt:
      "A good fake behaves like the sandbox, including its error cases. Export `createFakeProvider({ newId })` returning an async transport.\n\n" +
      "- Every request needs `authorization: 'Bearer sk_test_...'`, else `401` with `{ error: { code: 'invalid_api_key' } }`.\n" +
      "- `POST /v1/charges` (match on the URL's pathname): parse the JSON body. If `amount` is not a positive integer: `400` with `{ error: { code: 'parameter_invalid', param: 'amount' } }`. If `customer` is `'cus_declined'`: `402` with `{ error: { code: 'card_declined' } }`. Otherwise store and return `200` with `{ id: newId(), object: 'charge', amount, currency, status: 'succeeded', customer, livemode: false }`.\n" +
      "- **Idempotency**: when a POST has an `idempotency-key` header that was seen before: same body → return the **same** status and body as the first time (do not create anything); different body → `400` with `{ error: { code: 'idempotency_key_reused' } }`. Remember the first response for a key whatever its status.\n" +
      "- `GET /v1/charges/<id>`: `200` with the stored charge, or `404` with `{ error: { code: 'resource_missing' } }`.\n" +
      "- Anything else: `404` with `{ error: { code: 'not_found' } }`.\n\n" +
      "All responses have `headers: { 'content-type': 'application/json' }` and a JSON string body.",
    starter: S('createFakeProvider({ newId })'),
    solution: code`
      export function createFakeProvider({ newId }) {
        const charges = new Map();
        const keys = new Map();
        const reply = (status, data) => ({ status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });

        function createCharge(body) {
          let input;
          try { input = JSON.parse(body); } catch { input = {}; }
          if (!Number.isInteger(input.amount) || input.amount <= 0) return reply(400, { error: { code: 'parameter_invalid', param: 'amount' } });
          if (input.customer === 'cus_declined') return reply(402, { error: { code: 'card_declined' } });
          const charge = { id: newId(), object: 'charge', amount: input.amount, currency: input.currency, status: 'succeeded', customer: input.customer, livemode: false };
          charges.set(charge.id, charge);
          return reply(200, charge);
        }

        return async function transport(req) {
          const auth = req.headers?.authorization ?? '';
          if (!auth.startsWith('Bearer sk_test_')) return reply(401, { error: { code: 'invalid_api_key' } });
          const path = new URL(req.url).pathname;
          if (req.method === 'POST' && path === '/v1/charges') {
            const key = req.headers['idempotency-key'];
            if (key && keys.has(key)) {
              const prior = keys.get(key);
              if (prior.body !== req.body) return reply(400, { error: { code: 'idempotency_key_reused' } });
              return { ...prior.response, headers: { ...prior.response.headers } };
            }
            const response = createCharge(req.body);
            if (key) keys.set(key, { body: req.body, response });
            return response;
          }
          const prefix = '/v1/charges/';
          if (req.method === 'GET' && path.startsWith(prefix)) {
            const charge = charges.get(decodeURIComponent(path.slice(prefix.length)));
            return charge ? reply(200, charge) : reply(404, { error: { code: 'resource_missing' } });
          }
          return reply(404, { error: { code: 'not_found' } });
        };
      }
    `,
    tests: [
      t('creates and fetches charges', `${has('createFakeProvider')}
        let n = 0;
        const p = mod.createFakeProvider({ newId: () => 'ch_' + (++n) });
        const h = { authorization: 'Bearer sk_test_1', 'content-type': 'application/json' };
        const r = await p({ method: 'POST', url: 'https://sandbox.pay.example/v1/charges', headers: h, body: '{"amount":500,"currency":"usd","customer":"cus_1"}' });
        assert.equal(r.status, 200);
        assert.equal(r.headers['content-type'], 'application/json');
        assert.deepStrictEqual(JSON.parse(r.body), { id: 'ch_1', object: 'charge', amount: 500, currency: 'usd', status: 'succeeded', customer: 'cus_1', livemode: false });
        const g = await p({ method: 'GET', url: 'https://sandbox.pay.example/v1/charges/ch_1', headers: h });
        assert.equal(JSON.parse(g.body).id, 'ch_1');
        const missing = await p({ method: 'GET', url: 'https://sandbox.pay.example/v1/charges/ch_9', headers: h });
        assert.deepStrictEqual([missing.status, JSON.parse(missing.body)], [404, { error: { code: 'resource_missing' } }]);`),
      t('auth, validation, and declines', `${has('createFakeProvider')}
        const p = mod.createFakeProvider({ newId: () => 'ch_x' });
        const url = 'https://sandbox.pay.example/v1/charges';
        const live = await p({ method: 'POST', url, headers: { authorization: 'Bearer sk_live_1' }, body: '{"amount":1}' });
        assert.deepStrictEqual([live.status, JSON.parse(live.body)], [401, { error: { code: 'invalid_api_key' } }]);
        const h = { authorization: 'Bearer sk_test_1' };
        const bad = await p({ method: 'POST', url, headers: h, body: '{"amount":0}' });
        assert.deepStrictEqual([bad.status, JSON.parse(bad.body)], [400, { error: { code: 'parameter_invalid', param: 'amount' } }]);
        const declined = await p({ method: 'POST', url, headers: h, body: '{"amount":100,"customer":"cus_declined"}' });
        assert.deepStrictEqual([declined.status, JSON.parse(declined.body)], [402, { error: { code: 'card_declined' } }]);
        const other = await p({ method: 'DELETE', url, headers: h });
        assert.deepStrictEqual([other.status, JSON.parse(other.body)], [404, { error: { code: 'not_found' } }]);`),
      t('idempotency keys replay and detect reuse', `${has('createFakeProvider')}
        let n = 0;
        const p = mod.createFakeProvider({ newId: () => 'ch_' + (++n) });
        const url = 'https://sandbox.pay.example/v1/charges';
        const h = { authorization: 'Bearer sk_test_1', 'idempotency-key': 'k1' };
        const first = await p({ method: 'POST', url, headers: h, body: '{"amount":700,"currency":"usd"}' });
        const again = await p({ method: 'POST', url, headers: h, body: '{"amount":700,"currency":"usd"}' });
        assert.equal(again.status, 200);
        assert.equal(again.body, first.body);
        assert.equal(n, 1, 'no second charge created');
        const reused = await p({ method: 'POST', url, headers: h, body: '{"amount":701,"currency":"usd"}' });
        assert.deepStrictEqual([reused.status, JSON.parse(reused.body)], [400, { error: { code: 'idempotency_key_reused' } }]);
        const declinedKey = { authorization: 'Bearer sk_test_1', 'idempotency-key': 'k2' };
        await p({ method: 'POST', url, headers: declinedKey, body: '{"amount":5,"customer":"cus_declined"}' });
        const replayed = await p({ method: 'POST', url, headers: declinedKey, body: '{"amount":5,"customer":"cus_declined"}' });
        assert.equal(replayed.status, 402, 'error responses are replayed too');
        const noKey = await p({ method: 'POST', url, headers: { authorization: 'Bearer sk_test_1' }, body: '{"amount":700,"currency":"usd"}' });
        assert.equal(JSON.parse(noKey.body).id, 'ch_2', 'without a key, each POST creates a charge');`),
    ],
    hints: ['Keep two Maps: charges by id, and first responses by idempotency key.', 'Check auth first, then route on method and pathname.', 'Store the raw request body with each key so you can detect reuse with a different body.'],
    explanation: 'A fake that models idempotency, declines, and auth failures lets you test the hard paths of your client (retries that must not double-charge, declines that must reach the user) in milliseconds. Replaying the first response, errors included, is exactly how real providers behave, so your retry logic is tested against realistic rules.',
    skills: ['testing', 'idempotency'],
  }),
]);

export default module_(M, 'Mapping Data & Environments', [dtoMapping, sandboxProduction]);
