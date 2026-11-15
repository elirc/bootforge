import { lesson, module_, codeEx, fnEx, quiz, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { typedFlashcard, estimateEx, diagramEx } from '../_formats.mjs';
import { ref, t, has, S, SA, FAKE } from './_local.mjs';

const M = 'cost-latency';

// ---------------------------------------------------------------- Lesson 1: tokens and budgets
const budgets = lesson('token-budgets', 'Tokens, Budgets and Truncation', `
## You pay per token, both ways

Providers bill by **tokens**: pieces of words produced by the model's tokenizer. A common rule of thumb for English is **about 4 characters per token**; code, other languages and unusual text tokenize differently, so use the provider's token counts (\`usage\` in every response) for billing and the rule of thumb only for estimates and budgets.

Each request costs

~~~text
cost = inputTokens × inputPrice + outputTokens × outputPrice
~~~

with prices quoted per **million** tokens, and output tokens usually several times dearer than input. Some providers bill repeated prompt prefixes (\`cachedInputTokens\`) at a discount, which rewards keeping the stable part of a prompt (instructions, tool descriptions) at the start.

### Worked example: what does the summary feature cost?

~~~js
const usage = { inputTokens: 1500, outputTokens: 300 };
const price = { inputPerMillion: 3, outputPerMillion: 15 };   // dollars per million tokens
const micros = usage.inputTokens * price.inputPerMillion + usage.outputTokens * price.outputPerMillion;
// 1500 × 3 + 300 × 15 = 4500 + 4500 = 9000 micro-dollars = $0.009 per summary
~~~

Line by line: tokens × dollars-per-million gives **micro-dollars** directly, which keeps money in integers. Input and output contribute equally here even though output is 5× the price, because the prompt is 5× longer. At 300,000 summaries a month that is \$2,700: worth knowing before launch, not after the invoice.

### Budgets and truncation

- **\`maxTokens\`** caps each reply's cost and latency.
- **History truncation**: a chat grows with every turn, and every turn re-sends the whole history. Keep the system instructions and the newest messages, drop the oldest (or replace them with a summary), and make sure the remaining history still starts with a user turn.
- **Per-user budgets**: reserve the estimated cost before calling, settle the actual cost after. Checking only what was already spent lets ten concurrent requests all pass the check.
- **Latency**: time to first token plus output tokens ÷ generation speed. A 300-token reply at 50 tokens per second takes 6 seconds of generation, which is why long generations stream, or run as background jobs.

### Common mistakes

- Estimating cost from input tokens only, when output is priced several times higher.
- Floating-point dollars (\`0.1 + 0.2\`) instead of integer micro-dollars or cents.
- Truncating history from the front of an array that starts with the system message.
- Budget checks that ignore in-flight requests, so bursts overspend.
- Making a 60-second generation a synchronous HTTP request.
`, [
  quiz({
    slug: 'quiz-cost-driver',
    prompt: 'A chat feature re-sends the full conversation on every turn. As conversations get longer, what grows fastest?',
    options: [
      'Output tokens per reply',
      'Input tokens per request',
      'The price per million tokens',
      'The number of API keys needed',
    ],
    answer: 1,
    hints: ['What is sent again with every new message?'],
    explanation: 'Every turn re-sends the history, so input tokens per request grow with the conversation (and total input across the chat grows roughly quadratically). Replies stay about the same length. That is why chat features truncate or summarise old turns.',
    skills: ['cost-modeling'],
  }),
  typedFlashcard({
    slug: 'card-chars-per-token',
    front: 'Rule of thumb: about how many characters of English text make one token?',
    back: 'About **4**. Use it for estimates and budgets; bill from the provider\'s reported `usage`.',
    accept: ['4', 'four', 'about 4', '~4', 'around 4'],
    explanation: 'Code, non-English text and unusual strings can tokenize very differently, so the rule is only for planning.',
  }),
  fillEx({
    slug: 'fill-billing',
    mode: 'text',
    prompt: 'Complete the sentence about how a request is billed.',
    template: 'A request is billed for its ___ tokens (the prompt you send) and its ___ tokens (the reply), and the reply\'s tokens usually cost ___ per token.',
    blanks: [['input', 'prompt'], ['output', 'completion'], ['more', 'several times more']],
    hints: ['Providers quote two prices per model.'],
    explanation: 'Input and output are priced separately, and output is typically the dearer of the two, so both must appear in any estimate.',
  }),
  fnEx({
    slug: 'estimate-tokens',
    title: 'Estimate tokens from characters',
    difficulty: 1,
    prompt: 'Export `estimateTokens(text)`: the rule-of-thumb estimate, `ceil(length / 4)`. An empty string is 0 tokens.',
    fn: 'estimateTokens',
    starter: S('estimateTokens(text)'),
    solution: `export function estimateTokens(text) {
  return Math.ceil(text.length / 4);
}`,
    cases: [
      { args: ['abcd'], expect: 1 },
      { args: ['abcde'], expect: 2 },
      { args: [''], expect: 0, label: 'edge: empty' },
      { args: ['a'], expect: 1, label: 'one character still costs a token' },
      { args: ['x'.repeat(400)], expect: 100, label: 'boundary: an exact multiple of 4' },
      { args: ['x'.repeat(401)], expect: 101, label: 'boundary: one over' },
    ],
    hints: ['Round **up**: a partial token is still a token.'],
    explanation: 'Rounding up keeps a budget conservative: an estimate that rounds down lets a request through that the real count would reject. The provider\'s own count is the truth; this estimate exists so you can decide before you call.',
    skills: ['cost-modeling'],
  }),
  fnEx({
    slug: 'cost-micros',
    title: 'Cost of one request, in micro-dollars',
    prompt: 'Export `costMicros(usage, price)`. Prices are dollars per million tokens, so tokens × price is micro-dollars.\n\n- `usage` is `{ inputTokens, outputTokens, cachedInputTokens? }`; cached tokens are **part of** `inputTokens`.\n- `price` is `{ inputPerMillion, outputPerMillion, cachedInputPerMillion? }`. Cached input tokens are billed at `cachedInputPerMillion` when it is given, otherwise at the normal input price.\n\nReturn the total rounded to the nearest whole micro-dollar.',
    fn: 'costMicros',
    starter: S('costMicros(usage, price)'),
    solution: `export function costMicros(usage, price) {
  const cached = usage.cachedInputTokens ?? 0;
  const fresh = usage.inputTokens - cached;
  const cachedPrice = price.cachedInputPerMillion ?? price.inputPerMillion;
  return Math.round(fresh * price.inputPerMillion + cached * cachedPrice + usage.outputTokens * price.outputPerMillion);
}`,
    cases: [
      { args: [{ inputTokens: 1500, outputTokens: 300 }, { inputPerMillion: 3, outputPerMillion: 15 }], expect: 9000 },
      { args: [{ inputTokens: 1000000, outputTokens: 0 }, { inputPerMillion: 3, outputPerMillion: 15 }], expect: 3000000 },
      { args: [{ inputTokens: 2000, cachedInputTokens: 1500, outputTokens: 100 }, { inputPerMillion: 3, outputPerMillion: 15, cachedInputPerMillion: 0.3 }], expect: 3450, label: 'cached tokens are part of the input' },
      { args: [{ inputTokens: 2000, cachedInputTokens: 1500, outputTokens: 100 }, { inputPerMillion: 3, outputPerMillion: 15 }], expect: 7500, label: 'no cached price means full price' },
      { args: [{ inputTokens: 1000, outputTokens: 0 }, { inputPerMillion: 3, outputPerMillion: 15, cachedInputPerMillion: 0.3 }], expect: 3000, label: 'no cached tokens: the discount does not apply' },
      { args: [{ inputTokens: 1, outputTokens: 1 }, { inputPerMillion: 0.15, outputPerMillion: 0.6 }], expect: 1, label: 'rounds to the nearest micro-dollar' },
      { args: [{ inputTokens: 0, outputTokens: 0 }, { inputPerMillion: 3, outputPerMillion: 15 }], expect: 0, label: 'edge: nothing used' },
    ],
    hints: ['Split the input into fresh and cached tokens first.', 'Use `??` so a missing cached price falls back to the input price, then `Math.round` once at the end.'],
    explanation: 'Working in micro-dollars keeps the arithmetic in whole numbers until a single rounding at the end. Subtracting cached tokens from the input before pricing is the detail that is easy to miss: billing cached tokens twice overstates the cost of exactly the prompts you optimised.',
    skills: ['cost-modeling'],
  }),
  estimateEx({
    slug: 'est-monthly-cost',
    title: 'Estimate the monthly bill',
    prompt: 'A CRM adds "summarise this account". **20,000** active users run it about **15 times a month** each. A request averages **1,500 input tokens** and **300 output tokens**. The model costs **$3 per million input tokens** and **$15 per million output tokens**. Estimate the monthly cost.',
    givens: ['Cost = input tokens × input price + output tokens × output price', 'Prices are per million tokens'],
    units: ['$/day', '$/month', '$/year'],
    answer: [2700, '$/month'],
    tolerance: 1.5,
    suggestedSeconds: 240,
    assumptionsPrompt: 'How many requests a month? How many input and output tokens in total?',
    solution: '20,000 × 15 = 300,000 requests a month. Input: 300,000 × 1,500 = 450M tokens × $3/M = $1,350. Output: 300,000 × 300 = 90M tokens × $15/M = $1,350. Total about **$2,700 a month** (about $0.009 per summary).',
    hints: ['Work out requests per month first, then input and output tokens separately.'],
    explanation: 'Splitting input and output matters because output is priced 5× higher: here a prompt 5× longer than the reply makes the two halves equal. An estimate like this, done before launch, tells you whether you need a smaller model, a cache or a per-user cap.',
    skills: ['cost-modeling', 'capacity-estimation'],
  }),
  estimateEx({
    slug: 'est-generation-time',
    title: 'Estimate the wait',
    difficulty: 1,
    prompt: 'A reply is about **300 output tokens**. The model generates about **50 tokens per second** after a **0.6 second** time to first token. How long until the whole reply has arrived?',
    units: ['ms', 's', 'min'],
    answer: [6.6, 's'],
    tolerance: 1.5,
    suggestedSeconds: 90,
    solution: '300 ÷ 50 = 6 s of generation, plus 0.6 s before the first token: about **6.6 seconds**. Streaming shows text after 0.6 s; without streaming the user waits all 6.6 s.',
    hints: ['Generation time is tokens divided by tokens per second.'],
    explanation: 'Generation time scales with output length, so long replies are slow even on a fast connection. That arithmetic is the argument for streaming short interactive replies and for moving long generations into background jobs.',
    skills: ['capacity-estimation'],
  }),
  fnEx({
    slug: 'fit-history',
    title: 'Fit chat history into a token budget',
    prompt: 'Export `fitHistory(messages, budgetTokens)`. Estimate each message as `ceil(content.length / 4)` tokens. Walk from the **newest** message backwards, keeping messages while the running total stays `<= budgetTokens`; the newest message is always kept, even if it alone is over budget. Then drop messages from the front of what you kept until the first one has role `"user"`. Return the kept messages in their original order. Do not modify the input.',
    fn: 'fitHistory',
    starter: S('fitHistory(messages, budgetTokens)'),
    solution: `export function fitHistory(messages, budgetTokens) {
  const kept = [];
  let total = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    const cost = Math.ceil(messages[i].content.length / 4);
    if (kept.length > 0 && total + cost > budgetTokens) break;
    kept.unshift(messages[i]);
    total += cost;
  }
  while (kept.length && kept[0].role !== 'user') kept.shift();
  return kept;
}`,
    cases: (() => {
      const m = (role, ch) => ({ role, content: ch.repeat(40) });
      const chat = [m('user', 'a'), m('assistant', 'b'), m('user', 'c'), m('assistant', 'd'), m('user', 'e')];
      return [
        { args: [chat, 30], expect: [m('user', 'c'), m('assistant', 'd'), m('user', 'e')] },
        { args: [chat, 100], expect: chat },
        { args: [chat, 25], expect: [m('user', 'e')], label: 'a leading assistant turn is dropped' },
        { args: [chat, 5], expect: [m('user', 'e')], label: 'the newest message is always kept' },
        { args: [chat, 29], expect: [m('user', 'e')], label: 'boundary: one token short of three messages' },
        { args: [[m('user', 'a'), { role: 'assistant', content: 'b'.repeat(400) }, m('user', 'c')], 50], expect: [m('user', 'c')], label: 'a huge message stops the walk' },
        { args: [[{ role: 'user', content: 'f'.repeat(42) }, { role: 'assistant', content: 'g'.repeat(42) }, { role: 'user', content: 'h'.repeat(42) }], 30], expect: [{ role: 'user', content: 'h'.repeat(42) }], label: 'token estimates round up' },
        { args: [[], 10], expect: [], label: 'edge: no messages' },
      ];
    })(),
    hints: ['Loop from the end with an index, and `break` as soon as the next older message would exceed the budget (unless nothing is kept yet).', 'After the loop, `shift` while the first kept message is not a user turn.'],
    explanation: 'Truncating from the newest end keeps the context that matters for the next reply, and stopping at the first message that does not fit avoids a history with holes in it. The final rule exists because many APIs expect the conversation to start with a user turn; a leading orphaned assistant reply also confuses the model.',
    skills: ['cost-modeling', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-truncate-system',
    title: 'The assistant forgets who it is',
    prompt: 'After long chats, the billing assistant stops answering in the required JSON format and starts discussing unrelated topics. Short chats are fine. Click the line that causes it.',
    code: code`
      function trimForModel(messages, maxTokens) {
        const all = [{ role: 'system', content: SYSTEM_INSTRUCTIONS }, ...messages];
        let total = all.reduce((sum, m) => sum + estimateTokens(m.content), 0);
        while (total > maxTokens && all.length > 1) {
          const dropped = all.shift();
          total -= estimateTokens(dropped.content);
        }
        return all;
      }
    `,
    bugLines: [5],
    hints: ['Which message is at index 0 of `all`?'],
    explanation: 'The system instructions are the first element, so the first thing trimmed away is the instructions themselves. Only long chats reach the trimming loop, which matches the symptom. Remove the oldest *conversation* message instead (`all.splice(1, 1)`), or keep the instructions out of the array that gets trimmed.',
    skills: ['debugging', 'cost-modeling'],
  }),
  diagramEx({
    slug: 'dia-slow-report',
    title: 'Design it: a 60-second generation',
    prompt: 'The "monthly account review" feature reads 2,000 activity rows and asks the model for a long report. It takes **40 to 90 seconds**. Design it so no HTTP request waits on the model: the request records a job, a worker calls the model and stores the report, and the browser polls the job.',
    palette: ['client', 'app', 'primary', 'queue', 'worker', { kind: 'external', label: 'Model provider' }],
    starter: { nodes: ['client', 'external'] },
    assertions: [
      { kind: 'onlyAsync', to: 'external', message: 'The model is only reached behind an asynchronous hop' },
      { kind: 'path', from: 'client', to: 'external', via: ['queue', 'worker'], message: 'Model calls go through a queue and a worker' },
      { kind: 'path', from: 'client', to: 'primary', mode: 'write', message: 'The request records a job in the database' },
      { kind: 'path', from: 'worker', to: 'primary', mode: 'write', message: 'The worker stores the finished report' },
      { kind: 'pathPasses', from: 'client', to: 'primary', through: 'app', mode: 'read', message: 'The browser polls the job through the app, never straight from the database' },
      { kind: 'maxNodes', n: 8, message: 'No more than 8 components' },
    ],
    reference: {
      nodes: ['client', 'app', 'primary', 'queue', 'worker', 'external'],
      edges: ['client -> app sync both', 'app -> primary sync both', 'app -> queue async write', 'queue -> worker async write', 'worker -> primary sync both', 'worker -> external sync read'],
    },
    hints: ['The browser talks only to the app, both to start the job and to poll it.', 'The worker is the only component that calls the provider.'],
    explanation: 'A request path that waits 90 seconds ties up connections, hits proxy timeouts and retries badly. Recording a job and returning at once makes the long call someone else\'s problem: the worker can retry with backoff, respect rate limits and store the result, while the browser polls (or listens on SSE) for the finished report.',
    skills: ['system-design', 'background-jobs'],
  }),
  stepsEx({
    slug: 'worked-cost-budget',
    title: 'Worked example: a per-user monthly budget',
    reviewOf: ref(M, 'token-budgets', 'budget-guard'),
    prompt: 'Each user may spend at most 10,000 micro-dollars a month on the drafting feature. Follow how a budget check has to work.',
    steps: [
      {
        text: 'A first version checks `spent(user) + estimate <= limit` before calling the model and adds the **actual** cost to `spent` when the reply arrives. The user has spent 4,000. Two requests with an estimate of 5,000 each arrive at the same moment.',
        question: 'What does the first version allow?',
        options: [
          'Only the first request',
          'Both requests',
          'Neither request',
          'Whichever finishes first',
        ],
        answer: 1,
      },
      {
        text: 'Both checks see `spent = 4,000`, so both pass, and the user ends at 14,000. The fix is to **reserve**: the check adds the estimate to a reserved total immediately, so the second request sees 9,000 and is refused.',
        question: 'The first reply arrives and actually cost 2,500, not 5,000. What should the ledger do?',
        options: [
          'Keep 5,000 reserved, since that was the estimate',
          'Replace the 5,000 reservation with 2,500 spent',
          'Add 2,500 on top of the 5,000 already reserved',
          'Refund the user 2,500 as a goodwill credit',
        ],
        answer: 1,
      },
      {
        text: 'Settling replaces the estimate with the actual cost, so the user\'s total is 6,500 and they can afford one more average request. The client then retries the settle call after a network blip.',
        question: 'What should a second settle for the same reservation do?',
        options: [
          'Subtract another 2,500 from the total',
          'Nothing; report that it was already settled',
          'Raise an error that takes the feature offline',
          'Settle it again at the latest cost reported',
        ],
        answer: 1,
      },
      {
        text: 'Settling is idempotent: a second settle changes nothing and returns `false`. A request that fails before reaching the model **cancels** its reservation, releasing the estimate. Reserve, settle, cancel, each once: the same shape as payment authorisations.',
      },
    ],
    hints: ['Concurrency is the reason the simple version fails.'],
    explanation: 'Budgets are a concurrency problem first and an arithmetic problem second. Reserving the estimate up front closes the race, settling corrects it to the real cost, and making settle and cancel idempotent keeps retries from double-counting.',
    skills: ['cost-modeling', 'idempotency'],
  }),
  codeEx({
    slug: 'budget-guard',
    title: 'Challenge: reserve, settle, cancel',
    difficulty: 3,
    prompt: 'Export `createBudget({ limitMicros })`, returning an object with:\n\n- `reserve(userId, month, estimateMicros)`: if the user\'s **used** amount for that month plus the estimate is `<= limitMicros`, record a reservation and return its id (a string, unique per budget); otherwise return `null`.\n- `settle(id, actualMicros)`: for an open reservation, replace its amount with the actual cost (even if higher), mark it settled and return `true`. Unknown, settled or cancelled ids return `false` and change nothing.\n- `cancel(id)`: for an open reservation, release it and return `true`; otherwise `false`.\n- `used(userId, month)`: settled amounts plus open reservations.\n\nUsers and months are independent, and user ids may contain any characters.',
    starter: S('createBudget({ limitMicros })'),
    solution: code`
      export function createBudget({ limitMicros }) {
        const totals = new Map();
        const reservations = new Map();
        let next = 1;
        const keyOf = (userId, month) => JSON.stringify([userId, month]);
        const usedBy = (key) => totals.get(key) ?? 0;
        return {
          reserve(userId, month, estimateMicros) {
            const key = keyOf(userId, month);
            if (usedBy(key) + estimateMicros > limitMicros) return null;
            const id = 'r' + next++;
            reservations.set(id, { key, amount: estimateMicros, open: true });
            totals.set(key, usedBy(key) + estimateMicros);
            return id;
          },
          settle(id, actualMicros) {
            const r = reservations.get(id);
            if (!r || !r.open) return false;
            totals.set(r.key, usedBy(r.key) - r.amount + actualMicros);
            r.amount = actualMicros;
            r.open = false;
            return true;
          },
          cancel(id) {
            const r = reservations.get(id);
            if (!r || !r.open) return false;
            totals.set(r.key, usedBy(r.key) - r.amount);
            r.amount = 0;
            r.open = false;
            return true;
          },
          used(userId, month) {
            return usedBy(keyOf(userId, month));
          },
        };
      }
    `,
    tests: [
      t('reserving counts towards used', has('createBudget') + "const b = mod.createBudget({ limitMicros: 10000 }); const id = b.reserve('u1', '2026-11', 4000); assert.equal(typeof id, 'string'); assert.equal(b.used('u1', '2026-11'), 4000);"),
      t('concurrent reservations cannot overspend', "const b = mod.createBudget({ limitMicros: 10000 }); assert.ok(b.reserve('u1', '2026-11', 6000)); assert.equal(b.reserve('u1', '2026-11', 6000), null, 'the open reservation must count'); assert.equal(b.used('u1', '2026-11'), 6000);"),
      t('settle replaces the estimate with the actual cost', "const b = mod.createBudget({ limitMicros: 10000 }); const id = b.reserve('u1', '2026-11', 6000); assert.equal(b.settle(id, 2500), true); assert.equal(b.used('u1', '2026-11'), 2500); assert.ok(b.reserve('u1', '2026-11', 7500), 'after settling, 7500 more fits exactly'); assert.equal(b.used('u1', '2026-11'), 10000);"),
      t('settle is idempotent', "const b = mod.createBudget({ limitMicros: 10000 }); const id = b.reserve('u1', 'm', 5000); b.settle(id, 3000); assert.equal(b.settle(id, 3000), false); assert.equal(b.settle(id, 9000), false); assert.equal(b.used('u1', 'm'), 3000); assert.equal(b.settle('nope', 1), false);"),
      t('cancel releases an open reservation only', "const b = mod.createBudget({ limitMicros: 10000 }); const a = b.reserve('u1', 'm', 5000); assert.equal(b.cancel(a), true); assert.equal(b.used('u1', 'm'), 0); assert.equal(b.cancel(a), false); const c = b.reserve('u1', 'm', 4000); b.settle(c, 4000); assert.equal(b.cancel(c), false); assert.equal(b.used('u1', 'm'), 4000); assert.equal(b.settle(a, 100), false, 'a cancelled reservation cannot be settled');"),
      t('an over-estimate is still recorded at its actual cost', "const b = mod.createBudget({ limitMicros: 10000 }); const id = b.reserve('u1', 'm', 2000); b.settle(id, 12000); assert.equal(b.used('u1', 'm'), 12000); assert.equal(b.reserve('u1', 'm', 1), null);"),
      t('users and months are independent', "const b = mod.createBudget({ limitMicros: 10000 }); b.reserve('u1', '2026-11', 10000); assert.ok(b.reserve('u2', '2026-11', 10000)); assert.ok(b.reserve('u1', '2026-12', 10000)); assert.ok(b.reserve('a', 'b|c', 10000)); assert.ok(b.reserve('a|b', 'c', 10000), 'a joined key like user + \"|\" + month collides here');"),
      t('the limit is inclusive', "const b = mod.createBudget({ limitMicros: 10000 }); assert.ok(b.reserve('u1', 'm', 10000)); assert.equal(b.reserve('u1', 'm', 1), null);"),
    ],
    hints: ['Keep two maps: running totals per (user, month), and reservations by id with their key, amount and state.', 'Build the (user, month) key so no two pairs can collide, for example `JSON.stringify([userId, month])`.', 'Settle adjusts the total by `actual - amount`; cancel subtracts `amount`; both only act on open reservations.'],
    explanation: 'Counting open reservations in `used` is what closes the race from the worked example. Making settle and cancel act only on open reservations makes them idempotent, so retried calls cannot double-count or double-release. Recording the real cost even when it exceeds the estimate keeps the ledger honest: the money was spent.',
    skills: ['cost-modeling', 'idempotency'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2: caching, rate limits, fallbacks
const caching = lesson('caching-limits', 'Caching, Rate Limits and Fallbacks', `
## Do less, do it once, and degrade gracefully

Three tools keep an LLM feature affordable and available:

1. **Response caching.** Many requests repeat: the same FAQ question, the same "summarise this unchanged ticket". Cache the reply under a key derived from **everything that affects the output** (tenant, model, instructions, messages, temperature, max tokens), normalised so trivial whitespace differences still hit. Only cache deterministic requests (\`temperature: 0\`) and complete replies, and never share a cache entry across tenants: an answer built from one tenant's documents must not be served to another.
2. **Rate limits per user** (and per tenant), so one script or one enthusiastic user cannot spend the whole account's provider quota. A **token bucket** allows short bursts and a steady rate; when it is empty, answer \`429\` with \`Retry-After\`.
3. **Fallbacks.** When the preferred model is overloaded, try a cheaper or older one; when every model fails, return a clear degraded response ("Summary unavailable, try again shortly") instead of an error page. A request error (\`400\`) is not fixed by a different model: fail fast.

Separately, some providers cache **prompt prefixes** on their side and bill those tokens at a discount. You do not control that cache directly, but you benefit by putting the stable part of the prompt first.

### Worked example: a cache key

~~~js
import { createHash } from 'node:crypto';
const norm = (s) => s.trim().replace(/\\s+/g, ' ');
function cacheKey(request, tenantId) {
  const material = {
    tenantId,                                   // never share across tenants
    model: request.model,
    system: request.system ?? '',
    messages: request.messages.map((m) => ({ role: m.role, content: norm(m.content) })),
    temperature: request.temperature ?? null,
    maxTokens: request.maxTokens ?? null,
  };
  return createHash('sha256').update(JSON.stringify(material)).digest('hex');
}
~~~

Line by line: the key material is built explicitly, field by field, in a fixed order, so the same request always produces the same string, whatever order its properties were created in, and per-request noise (trace ids, abort signals) is left out. Whitespace is normalised but **case is not**: lower-casing could merge two questions with different meanings. Hashing gives a fixed-length key that is safe to use in Redis or a database column.

### Common mistakes

- A cache key built from the question text alone, so tenants share answers.
- \`JSON.stringify(request)\` as the key: property order and per-request fields make every key unique.
- Caching errors or truncated replies, then serving them until the entry expires.
- One global rate limit, so a single user's script locks everyone out.
- Falling back to another model on a \`400\`, doubling the cost of a bug.
`, [
  quiz({
    slug: 'quiz-cache-candidate',
    prompt: 'Which request is the **poorest** candidate for response caching?',
    options: [
      'Summarising a ticket that has not changed since the last summary',
      'Answering a common FAQ for one tenant at temperature 0',
      'Writing a brainstorm of fresh ideas at temperature 0.9',
      'Classifying the same email again after a client retry',
    ],
    answer: 2,
    hints: ['For which request would the user be disappointed to get the same answer twice?'],
    explanation: 'A high-temperature brainstorm is meant to differ each time, so a cached reply defeats its purpose. The other three are deterministic requests where reuse saves cost and latency without changing what the user should see.',
    skills: ['caching'],
  }),
  typedFlashcard({
    slug: 'card-retry-after',
    front: 'Which HTTP response header tells a client how long to wait after a `429`?',
    back: '`Retry-After`, in seconds or as an HTTP date.',
    accept: ['Retry-After', 'Retry-After header'],
    explanation: 'Your own API should send it when a user hits their AI limit, just as providers send it to you.',
  }),
  stepsEx({
    slug: 'worked-cache-key',
    title: 'Worked example: designing the cache key',
    prompt: 'The FAQ assistant answers 40,000 questions a day, many of them repeats. Design its cache key.',
    steps: [
      {
        text: 'A first version uses the question text as the key: `"What is your refund policy?"`. The answer is built from the asking tenant\'s help-center articles.',
        question: 'What goes wrong when two tenants ask the same question?',
        options: [
          'The second tenant gets the first tenant\'s answer',
          'Both tenants miss the cache and pay twice',
          'The cache stores two entries under one key',
          'Nothing, since FAQ answers are the same everywhere',
        ],
        answer: 0,
      },
      {
        text: 'The answer depends on the tenant\'s documents, so the tenant must be part of the key. So must the model, the instructions, the messages, the temperature and the max tokens: change any of them and the reply can change. A second version uses `JSON.stringify(request)`.',
        question: 'Why does `JSON.stringify(request)` give a poor hit rate?',
        options: [
          'Hashing it is too slow for 40,000 requests a day',
          'Property order and per-request fields vary',
          'JSON cannot represent message arrays reliably',
          'It ignores the system instructions entirely',
        ],
        answer: 1,
      },
      {
        text: 'Two identical requests built in different code paths can list properties in a different order, and requests often carry a trace id or an abort signal that differs every time. Build the key material explicitly from the fields that matter, normalise whitespace, and hash it. Finally: should `"Refund policy?"` and `"refund policy?"` share an entry?',
        question: 'What is the safer default for letter case?',
        options: [
          'Lower-case everything to raise the hit rate',
          'Keep case as written; only fold whitespace',
          'Upper-case everything, as SQL keywords are',
          'Drop all punctuation and case before hashing',
        ],
        answer: 1,
      },
      {
        text: 'Keep case unless you have measured that folding it is safe for this feature: case can carry meaning (product names, codes, "US" versus "us"). Whitespace differences almost never do. The final key: `sha256(tenant, model, system, normalised messages, temperature, maxTokens)`.',
      },
    ],
    hints: ['A cache key must include everything that can change the answer, and nothing that changes on every request.'],
    explanation: 'A good key is complete (every input that affects the output) and stable (nothing that varies per request). Missing the tenant is a data leak; including per-request noise is a cache that never hits.',
    skills: ['caching', 'authorization'],
  }),
  fillEx({
    slug: 'fill-hash',
    prompt: 'Complete the hashing call that turns the key material into a 64-character hexadecimal cache key.',
    template: `import { createHash } from 'node:crypto';
const key = createHash('___').update(JSON.stringify(material)).digest('___');`,
    blanks: [["sha256"], ["hex"]],
    hints: ['A SHA-2 hash with a 256-bit output is 64 hex characters long.'],
    explanation: 'SHA-256 gives a fixed-length, collision-resistant key, and hex encoding makes it safe for any store. The hash is not a secret; it only shortens and normalises the key.',
  }),
  fnEx({
    slug: 'normalize-prompt',
    title: 'Normalise text for a cache key',
    difficulty: 1,
    prompt: 'Export `normalizePrompt(text)`: trim the text and collapse every run of whitespace (spaces, tabs, newlines) into a single space. Do not change letter case.',
    fn: 'normalizePrompt',
    starter: S('normalizePrompt(text)'),
    solution: `export function normalizePrompt(text) {
  return text.trim().replace(/\\s+/g, ' ');
}`,
    cases: [
      { args: ['  What is   your refund\npolicy?  '], expect: 'What is your refund policy?' },
      { args: ['Refund\t\tpolicy'], expect: 'Refund policy' },
      { args: ['Order US-42 for us'], expect: 'Order US-42 for us', label: 'case is kept' },
      { args: ['   '], expect: '', label: 'edge: only whitespace' },
      { args: ['a\r\n\r\nb'], expect: 'a b', label: 'CRLF and blank lines' },
    ],
    hints: ['`\\s+` matches any run of whitespace characters.'],
    explanation: 'Whitespace differences come from copy-paste and textareas and almost never change meaning, so folding them raises the hit rate safely. Case can carry meaning, so it is kept unless a feature proves otherwise.',
    skills: ['caching', 'text-parsing'],
  }),
  codeEx({
    slug: 'cache-key',
    title: 'A complete, stable cache key',
    prompt: 'Export `cacheKey(request, tenantId)`: the SHA-256 hex digest (from `node:crypto`) of a canonical description of `{ tenantId, model, system, messages, temperature, maxTokens }`, where `system` defaults to `""`, `temperature` and `maxTokens` default to `null`, and each message is reduced to `{ role, content }` with the content trimmed and whitespace runs collapsed to one space (case kept).\n\n- The same logical request gives the same key regardless of the order its properties were written in.\n- Any other request fields (trace ids, signals, metadata) do not affect the key.\n- A different tenant, model, system text, role, content (beyond whitespace), temperature or max tokens gives a different key.',
    starter: S('cacheKey(request, tenantId)'),
    solution: code`
      import { createHash } from 'node:crypto';

      const norm = (s) => s.trim().replace(/\\s+/g, ' ');

      export function cacheKey(request, tenantId) {
        const material = {
          tenantId,
          model: request.model,
          system: request.system ?? '',
          messages: request.messages.map((m) => ({ role: m.role, content: norm(m.content) })),
          temperature: request.temperature ?? null,
          maxTokens: request.maxTokens ?? null,
        };
        return createHash('sha256').update(JSON.stringify(material)).digest('hex');
      }
    `,
    tests: (() => {
      const P = "const base = () => ({ model: 'faq-small', system: 'Answer from the docs.', messages: [{ role: 'user', content: 'What is the refund policy?' }], temperature: 0, maxTokens: 300 });\nconst k = (r, tenant = 'acme') => mod.cacheKey(r, tenant);\n";
      return [
        t('a 64-character hex digest, stable across calls', P + has('cacheKey') + "const a = k(base()); assert.match(a, /^[0-9a-f]{64}$/); assert.equal(k(base()), a);"),
        t('property order does not matter', P + "const r = base(); const shuffled = { maxTokens: 300, messages: [{ content: 'What is the refund policy?', role: 'user' }], temperature: 0, system: 'Answer from the docs.', model: 'faq-small' }; assert.equal(k(shuffled), k(r));"),
        t('whitespace is normalised, case is not', P + "const spaced = base(); spaced.messages = [{ role: 'user', content: '  What is   the refund\\npolicy?  ' }]; assert.equal(k(spaced), k(base())); const upper = base(); upper.messages = [{ role: 'user', content: 'What is the REFUND policy?' }]; assert.notEqual(k(upper), k(base()));"),
        t('tenants never share a key', P + "assert.notEqual(k(base(), 'acme'), k(base(), 'globex'));"),
        t('every output-affecting field changes the key', P + "const variants = [{ model: 'faq-large' }, { system: 'Answer briefly.' }, { temperature: 0.2 }, { maxTokens: 301 }, { messages: [{ role: 'assistant', content: 'What is the refund policy?' }] }]; const seen = new Set([k(base())]); for (const change of variants) { const key = k({ ...base(), ...change }); assert.ok(!seen.has(key), 'changing ' + Object.keys(change)[0] + ' must change the key'); seen.add(key); }"),
        t('per-request fields are ignored, defaults are stable', P + "const noisy = { ...base(), metadata: { traceId: 'abc-123' }, signal: new AbortController().signal }; assert.equal(k(noisy), k(base())); const bare = { model: 'm', messages: [{ role: 'user', content: 'x' }] }; assert.equal(k(bare), k({ ...bare, system: '', temperature: null, maxTokens: null }));"),
      ];
    })(),
    hints: ['Build a new object with exactly the six fields, in a fixed order, instead of hashing the request itself.', 'Map messages to `{ role, content }` with normalised content, then `createHash("sha256").update(JSON.stringify(material)).digest("hex")`.'],
    explanation: 'Building the key material explicitly makes it complete (the tenant and every output-affecting field) and stable (no property-order or per-request noise). That is the difference between a cache that leaks across tenants or never hits, and one that saves real money.',
    skills: ['caching', 'hashing'],
  }),
  codeEx({
    slug: 'cached-client',
    title: 'A caching wrapper around the model client',
    prompt: 'Export `createCachedClient(client, { ttlMs, now, keyFor })`. It returns `{ complete(request, tenantId) }`:\n\n- If `request.temperature !== 0`, call `client.complete(request)` and return its result with `cached: false` (no caching at all).\n- Otherwise use `key = keyFor(request, tenantId)`. A stored entry younger than `ttlMs` (`now() - storedAt < ttlMs`) is returned as `{ ...result, cached: true }` without calling the client.\n- Concurrent calls with the same key share one client call.\n- Store a result only when its `stopReason` is `"end"`; never store errors (they propagate).\n- A miss returns `{ ...result, cached: false }`.',
    starter: S('createCachedClient(client, { ttlMs, now, keyFor })'),
    solution: code`
      export function createCachedClient(client, { ttlMs, now, keyFor }) {
        const entries = new Map();
        const inFlight = new Map();
        return {
          async complete(request, tenantId) {
            if (request.temperature !== 0) return { ...(await client.complete(request)), cached: false };
            const key = keyFor(request, tenantId);
            const entry = entries.get(key);
            if (entry && now() - entry.storedAt < ttlMs) return { ...entry.result, cached: true };
            if (inFlight.has(key)) return { ...(await inFlight.get(key)), cached: true };
            const pending = client.complete(request);
            inFlight.set(key, pending);
            try {
              const result = await pending;
              if (result.stopReason === 'end') entries.set(key, { result, storedAt: now() });
              return { ...result, cached: false };
            } finally {
              inFlight.delete(key);
            }
          },
        };
      }
    `,
    tests: (() => {
      const P = FAKE + "let clock = 1000; const now = () => clock; const keyFor = (r, tenant) => tenant + '|' + r.messages[0].content;\nconst req = (content, temperature = 0) => ({ model: 'm', temperature, messages: [{ role: 'user', content }] });\n";
      return [
        t('a repeat within the TTL is served from cache', P + has('createCachedClient') + "const client = fakeModel(['Answer A', 'Answer B']); const c = mod.createCachedClient(client, { ttlMs: 60000, now, keyFor }); const first = await c.complete(req('refunds?'), 'acme'); const second = await c.complete(req('refunds?'), 'acme'); assert.equal(first.cached, false); assert.equal(second.cached, true); assert.equal(second.text, 'Answer A'); assert.equal(client.calls.length, 1);"),
        t('different tenants do not share entries', P + "const client = fakeModel(['acme answer', 'globex answer']); const c = mod.createCachedClient(client, { ttlMs: 60000, now, keyFor }); await c.complete(req('refunds?'), 'acme'); const g = await c.complete(req('refunds?'), 'globex'); assert.equal(g.text, 'globex answer'); assert.equal(client.calls.length, 2);"),
        t('entries expire exactly at the TTL', P + "const client = fakeModel(['old', 'new']); const c = mod.createCachedClient(client, { ttlMs: 1000, now, keyFor }); await c.complete(req('q'), 'acme'); clock += 999; assert.equal((await c.complete(req('q'), 'acme')).text, 'old'); clock += 1; const fresh = await c.complete(req('q'), 'acme'); assert.equal(fresh.text, 'new'); assert.equal(fresh.cached, false);"),
        t('non-zero temperature bypasses the cache', P + "const client = fakeModel(['idea 1', 'idea 2']); const c = mod.createCachedClient(client, { ttlMs: 60000, now, keyFor }); await c.complete(req('brainstorm', 0.9), 'acme'); const again = await c.complete(req('brainstorm', 0.9), 'acme'); assert.equal(again.text, 'idea 2'); assert.equal(again.cached, false); assert.equal(client.calls.length, 2);"),
        t('errors and truncated replies are not stored', P + "const client = fakeModel([new ModelError(503), reply('half a', { stopReason: 'length' }), 'complete answer', 'unused']); const c = mod.createCachedClient(client, { ttlMs: 60000, now, keyFor }); await rejects(c.complete(req('q'), 'acme')); assert.equal((await c.complete(req('q'), 'acme')).text, 'half a'); assert.equal((await c.complete(req('q'), 'acme')).text, 'complete answer'); const hit = await c.complete(req('q'), 'acme'); assert.equal(hit.text, 'complete answer'); assert.equal(hit.cached, true); assert.equal(client.calls.length, 3);"),
        t('concurrent identical requests share one call', P + "let release; const gate = new Promise((r) => { release = r; }); const client = fakeModel([async () => { await gate; return 'shared'; }]); const c = mod.createCachedClient(client, { ttlMs: 60000, now, keyFor }); const both = Promise.all([c.complete(req('q'), 'acme'), c.complete(req('q'), 'acme')]); release(); const [a, b] = await both; assert.equal(client.calls.length, 1); assert.deepEqual([a.text, b.text], ['shared', 'shared']);"),
      ];
    })(),
    hints: ['Keep two maps: finished entries `{ result, storedAt }`, and in-flight promises by key.', 'Check the temperature first, then a fresh entry, then an in-flight promise, and only then call the client.', 'Store only when `stopReason === "end"`, and remove the in-flight entry in `finally` so errors are not remembered.'],
    explanation: 'The wrapper encodes the caching rules in one place: deterministic requests only, keys that include the tenant, an exact TTL boundary, no caching of failures or truncated replies, and in-flight sharing so a burst of identical requests costs one call. Injecting `now` makes expiry testable without waiting.',
    skills: ['caching', 'async-control-flow'],
  }),
  codeEx({
    slug: 'user-rate-limit',
    title: 'A token bucket per user',
    prompt: 'Export `createLimiter({ capacity, refillPerSecond, now })`, returning `{ take(userId, cost = 1) }`. Each user has a bucket that starts full (`capacity` tokens) and refills continuously at `refillPerSecond`, never above `capacity`. `now()` returns milliseconds.\n\n- If the bucket holds at least `cost` tokens: remove them and return `{ ok: true, remaining: floor(tokens left) }`.\n- Otherwise return `{ ok: false, retryAfterMs }`, the milliseconds until enough tokens exist, rounded **up**.\n- If `cost > capacity`, return `{ ok: false, retryAfterMs: null }` (it can never succeed).\n\nUsers have independent buckets.',
    starter: S('createLimiter({ capacity, refillPerSecond, now })'),
    solution: code`
      export function createLimiter({ capacity, refillPerSecond, now }) {
        const buckets = new Map();
        return {
          take(userId, cost = 1) {
            if (cost > capacity) return { ok: false, retryAfterMs: null };
            const t = now();
            const b = buckets.get(userId) ?? { tokens: capacity, at: t };
            b.tokens = Math.min(capacity, b.tokens + ((t - b.at) / 1000) * refillPerSecond);
            b.at = t;
            buckets.set(userId, b);
            if (b.tokens >= cost) {
              b.tokens -= cost;
              return { ok: true, remaining: Math.floor(b.tokens) };
            }
            return { ok: false, retryAfterMs: Math.ceil(((cost - b.tokens) / refillPerSecond) * 1000) };
          },
        };
      }
    `,
    tests: (() => {
      const P = "let clock = 0; const now = () => clock;\n";
      return [
        t('a full bucket allows a burst up to capacity', P + has('createLimiter') + "const l = mod.createLimiter({ capacity: 3, refillPerSecond: 1, now }); assert.deepEqual([l.take('u1'), l.take('u1'), l.take('u1')], [{ ok: true, remaining: 2 }, { ok: true, remaining: 1 }, { ok: true, remaining: 0 }]); assert.deepEqual(l.take('u1'), { ok: false, retryAfterMs: 1000 });"),
        t('users have separate buckets', P + "const l = mod.createLimiter({ capacity: 1, refillPerSecond: 1, now }); l.take('u1'); assert.deepEqual(l.take('u2'), { ok: true, remaining: 0 });"),
        t('tokens refill over time', P + "const l = mod.createLimiter({ capacity: 2, refillPerSecond: 2, now }); l.take('u1'); l.take('u1'); clock = 250; assert.deepEqual(l.take('u1'), { ok: false, retryAfterMs: 250 }); clock = 500; assert.deepEqual(l.take('u1'), { ok: true, remaining: 0 });"),
        t('the bucket never exceeds capacity', P + "const l = mod.createLimiter({ capacity: 2, refillPerSecond: 1, now }); l.take('u1'); clock = 3600000; assert.deepEqual(l.take('u1'), { ok: true, remaining: 1 });"),
        t('cost-weighted takes, rounded-up waits', P + "const l = mod.createLimiter({ capacity: 10, refillPerSecond: 3, now }); assert.deepEqual(l.take('u1', 9), { ok: true, remaining: 1 }); assert.deepEqual(l.take('u1', 5), { ok: false, retryAfterMs: 1334 }); assert.deepEqual(l.take('u1', 11), { ok: false, retryAfterMs: null });"),
        t('remaining rounds down partial tokens', P + "const l = mod.createLimiter({ capacity: 2, refillPerSecond: 1, now }); l.take('u1'); clock = 500; assert.deepEqual(l.take('u1'), { ok: true, remaining: 0 }, '0.5 tokens left is 0 whole tokens'); clock = 1250; assert.deepEqual(l.take('u1', 2), { ok: false, retryAfterMs: 750 });"),
      t('a refused take does not use tokens', P + "const l = mod.createLimiter({ capacity: 5, refillPerSecond: 1, now }); l.take('u1', 4); assert.equal(l.take('u1', 2).ok, false); assert.deepEqual(l.take('u1', 1), { ok: true, remaining: 0 });"),
      ];
    })(),
    hints: ['Store `{ tokens, at }` per user; on each call add `elapsed / 1000 * refillPerSecond`, capped at capacity.', 'The wait is `(cost - tokens) / refillPerSecond` seconds; convert to milliseconds and `Math.ceil`.'],
    explanation: 'A token bucket permits bursts (up to capacity) while bounding the long-run rate, which fits how people use AI features: a few quick tries, then a pause. Charging by `cost` lets you limit by estimated tokens instead of request count, and rounding the wait up means a client that obeys `Retry-After` never arrives early.',
    skills: ['rate-limiting'],
  }),
  spotEx({
    slug: 'spot-cache-tenant',
    title: 'Someone else\'s refund policy',
    prompt: 'A user at Globex asked "What is our refund policy?" and got Acme\'s policy, quoted from Acme\'s help center. Both companies use the same FAQ assistant. Click the line that causes it.',
    code: code`
      const cache = new Map();
      export async function answerFaq(client, user, question) {
        const key = question.trim().toLowerCase();
        if (cache.has(key)) return cache.get(key);
        const context = await loadTenantArticles(user.tenantId, question);
        const result = await client.complete(buildFaqRequest(context, question));
        cache.set(key, result.text);
        return result.text;
      }
    `,
    bugLines: [3],
    hints: ['What does the answer depend on that the key does not include?'],
    explanation: 'The answer is built from the tenant\'s own articles, but the key is the question alone, so whichever tenant asks first fills the entry for everyone. The key must include the tenant (and the model and instructions), for example `JSON.stringify([user.tenantId, question])`, or better a hash of every output-affecting field.',
    skills: ['caching', 'authorization'],
  }),
  matchEx({
    slug: 'match-fallbacks',
    reviewOf: ref(M, 'caching-limits', 'fallback-chain'),
    prompt: 'Match each failure of the summary feature with the right response.',
    pairs: [
      ['Preferred model returns `503` overloaded', 'Try the next model in the chain'],
      ['Every model in the chain is failing', 'Return a clear degraded message'],
      ['Request rejected with `400` invalid parameter', 'Fail fast; another model will not fix it'],
      ['One user sends 300 requests a minute', 'Rate-limit that user with a 429'],
      ['Same unchanged ticket summarised again', 'Serve the cached summary'],
    ],
    hints: ['Some failures are about the provider, some about the request, some about the user.'],
    explanation: 'Fallback models handle provider trouble, a degraded response handles total failure, a bad request needs a code fix, rate limits handle abusive volume, and caching handles repetition. Mixing these up either wastes money (falling back on a 400) or hurts everyone (one global limit).',
  }),
  codeEx({
    slug: 'fallback-chain',
    title: 'Challenge: a model fallback chain',
    difficulty: 3,
    prompt: 'Export `async completeWithFallback(client, models, request, { fallbackText } = {})`. Try each model name in `models`, in order, with `client.complete({ ...request, model })`.\n\n- On success return `{ text, model, degraded: false }`.\n- Move on to the next model only when the error has `code === "TIMEOUT"` or a `status` of `404`, `408`, `429` or `500`-`599`. Any other error (a `400`, a `TypeError` from your own code) is rethrown at once.\n- If every model failed that way: return `{ text: fallbackText, model: null, degraded: true }` when `fallbackText` is a string, otherwise rethrow the **last** error.\n\nDo not modify `request`.',
    starter: SA('completeWithFallback(client, models, request, { fallbackText } = {})'),
    solution: code`
      const canFallBack = (err) => err.code === 'TIMEOUT' || [404, 408, 429].includes(err.status) || (err.status >= 500 && err.status <= 599);

      export async function completeWithFallback(client, models, request, { fallbackText } = {}) {
        let lastError;
        for (const model of models) {
          try {
            const result = await client.complete({ ...request, model });
            return { text: result.text, model, degraded: false };
          } catch (err) {
            if (!canFallBack(err)) throw err;
            lastError = err;
          }
        }
        if (typeof fallbackText === 'string') return { text: fallbackText, model: null, degraded: true };
        throw lastError;
      }
    `,
    tests: (() => {
      const P = FAKE + "const req = () => ({ model: 'ignored', system: 'Summarize.', messages: [{ role: 'user', content: 'Ticket' }] });\nconst models = ['big-model', 'small-model'];\n";
      return [
        t('the preferred model answers', P + has('completeWithFallback') + "const client = fakeModel(['From big']); const r = await mod.completeWithFallback(client, models, req()); assert.deepEqual(r, { text: 'From big', model: 'big-model', degraded: false }); assert.equal(client.calls.length, 1); assert.equal(client.calls[0].model, 'big-model');"),
        t('an overloaded model falls through to the next', P + "const client = fakeModel([new ModelError(503), 'From small']); const r0 = req(); const r = await mod.completeWithFallback(client, models, r0); assert.deepEqual(r, { text: 'From small', model: 'small-model', degraded: false }); assert.deepEqual(client.calls.map((c) => c.model), ['big-model', 'small-model']); assert.equal(client.calls[1].system, 'Summarize.'); assert.equal(r0.model, 'ignored', 'do not modify the request');"),
        t('429, 404 and timeouts also fall through', P + "const timeout = Object.assign(new Error('slow'), { code: 'TIMEOUT' }); for (const err of [new ModelError(429), new ModelError(404, 'model retired'), timeout]) { const client = fakeModel([err, 'ok']); const r = await mod.completeWithFallback(client, models, req()); assert.equal(r.model, 'small-model'); }"),
        t('the 5xx range is 500 to 599', P + "for (const status of [500, 599]) { const client = fakeModel([new ModelError(status), 'ok']); assert.equal((await mod.completeWithFallback(client, models, req())).model, 'small-model', status + ' falls through'); } for (const status of [499, 600, 409]) { const client = fakeModel([new ModelError(status), 'ok']); const err = await rejects(mod.completeWithFallback(client, models, req())); assert.equal(err.status, status); }"),
      t('a 400 fails fast', P + "const client = fakeModel([new ModelError(400, 'bad parameter'), 'never']); const err = await rejects(mod.completeWithFallback(client, models, req(), { fallbackText: 'Unavailable' })); assert.equal(err.status, 400); assert.equal(client.calls.length, 1, 'another model cannot fix a bad request');"),
        t('a bug in your own code is not swallowed', P + "const client = fakeModel([() => { throw new TypeError('x is undefined'); }, 'never']); const err = await rejects(mod.completeWithFallback(client, models, req(), { fallbackText: 'Unavailable' })); assert.ok(err instanceof TypeError);"),
        t('everything down: degraded text, or the last error', P + "const c1 = fakeModel([new ModelError(503, 'first'), new ModelError(502, 'second')]); assert.deepEqual(await mod.completeWithFallback(c1, models, req(), { fallbackText: 'Summary unavailable, try again shortly.' }), { text: 'Summary unavailable, try again shortly.', model: null, degraded: true }); const c2 = fakeModel([new ModelError(503, 'first'), new ModelError(502, 'second')]); const err = await rejects(mod.completeWithFallback(c2, models, req())); assert.equal(err.message, 'second');"),
      ];
    })(),
    hints: ['Loop over the models; inside, `try` the call with `{ ...request, model }` and return on success.', 'In `catch`, rethrow unless the error is one that another model might not have; otherwise remember it and continue.', 'After the loop, choose between the degraded result and rethrowing the last error.'],
    explanation: 'A fallback chain is a retry policy across models, so it needs the same classification as a retry loop: provider-side trouble moves on, request-side errors and your own bugs surface immediately. The degraded result keeps the page working when everything is down, and returning which model answered lets you log and evaluate fallback quality separately.',
    skills: ['reliability', 'error-handling'],
  }),
]);

export default module_(M, 'Cost, Latency and Caching', [budgets, caching]);
